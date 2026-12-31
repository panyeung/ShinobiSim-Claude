import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { reward } from '../../src/engine/systems/duty';
import type { Enlistment, GameEvent } from '../../src/engine/types';
import { visibleYears } from '../../src/ui/chronicle';
import { dutyRewardHint, eventText, Names, plain } from '../../src/ui/text';
import { content, newWorld, player } from '../engine/helpers';

function award(post: Enlistment['post'], coins: number, { merit = false, ruler = false, won = true, fought = post !== 'medic' } = {}) {
  const world = newWorld('duty-pay');
  const person = player(world);
  const nation = world.nations[0];
  nation.purse.coins = coins;
  nation.ruler = ruler ? person.id : null;
  nation.customs.succession = merit ? 'merit' : 'plain';
  world.duty = { call: null, join: { war: 'w', person: person.id, post }, war: 'w' };
  const sim = new Sim(world, content);
  const before = person.renown;
  reward(sim, { person, nation, side: 'A', post, formation: null }, won, fought);
  const describe = (event: GameEvent, all = false): string => plain(world, eventText(new Names(world, content, all), event));
  return { world, event: sim.events.find((item) => item.type === 'war_return')!, describe, gained: person.renown - before };
}

describe('军令赏钱', () => {
  it.each(['front', 'hold', 'medic'] as const)('%s 的胜利预告与实发一致，能者居之只加名声', (post) => {
    for (const merit of [false, true]) {
      const { event, gained } = award(post, 10, { merit });
      const hint = dutyRewardHint(post, merit);
      expect(hint).toContain('名声最多增加 ' + gained);
      expect(hint).toContain('赏钱最多 ' + String(event.data.paid) + ' 钱');
      expect(hint).toContain(post === 'medic' ? '须随军行医' : '须亲自出战');
      expect(hint.includes('能者居之')).toBe(merit);
    }
  });

  it.each([0, 2, 5])('国库有 %i 钱，只按事件记下的数目显示，重读不改变账目', (coins) => {
    const { world, event, describe } = award('front', coins);
    expect(event.data.paid).toBe(coins);
    const before = [world.nations[0].purse.coins, player(world).coins, player(world).renown];
    for (let i = 0; i < 2; i++) expect(describe(event)).toContain('赏钱实领 ' + coins + ' 钱');
    expect([world.nations[0].purse.coins, player(world).coins, player(world).renown]).toEqual(before);
  });

  it('亲征保留国主的战果原句，缺少实付记录时不补金额', () => {
    const { event, describe } = award('hold', 2, { ruler: true });
    const old = { ...event, data: { won: true, ruler: true } };
    expect(describe(old)).toMatch(/亲征|大军|亲自督战/);
    expect(describe(old)).not.toContain('钱');
    for (const paid of [null, -1, 1.5, '2']) expect(describe({ ...old, data: { ...old.data, paid } })).toBe(describe(old));
    expect(describe(event)).toBe(describe(old) + '赏钱实领 2 钱。');
  });

  it('医师报名记作随军行医，不误记为守城', () => {
    const { event, describe } = award('medic', 2);
    expect(describe({ ...event, type: 'war_duty', data: { choice: 'medic' } })).toContain('随军行医');
  });

  it('落败只记败绩，未出战没有得胜记录', () => {
    const { event, describe } = award('front', 5, { won: false });
    expect(describe(event)).not.toContain('钱');
    expect(award('hold', 5, { fought: false }).event).toBeUndefined();
  });

  it('换代后普通视角仍能看见大事，只有全知视角能查到前人的实领', () => {
    const { world, event, describe } = award('front', 2);
    const original = describe(event);
    world.player.id = world.people.find((item) => item.id !== world.player.id)!.id;
    expect(visibleYears([event], world.player.id, false).size).toBe(1);
    expect(describe(event)).not.toContain('钱');
    expect(describe(event, true)).toBe(original);
  });
});
