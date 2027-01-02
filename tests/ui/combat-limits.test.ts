import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { allyCost, check, execute, type Command } from '../../src/engine/commands';
import { Sim } from '../../src/engine/sim';
import type { CombatMode } from '../../src/engine/systems/combat';
import type { Person } from '../../src/engine/types';
import { hashOf } from '../../src/engine/util';
import { addToSide, hireFee, MAX_ALLIES, MAX_ENEMIES, optionState, sideFullReason, sideLimit, toggleSide, type Picks, type PickSide } from '../../src/ui/pages/combat';
import { content, idleAll, locals, newWorld, player } from '../engine/helpers';

const ALLY_FULL = '同伴已满，最多两人';
const ENEMY_FULL = '对手已满，最多三人';

const emptyPicks = (): Picks => ({ allies: [], enemies: [] });

function fixtures(seed = 'combat-limits') {
  const world = newWorld(seed);
  idleAll(world);
  const me = player(world);
  const sim = new Sim(world, content);
  const people = locals(world).filter((person) => person.captive === null && person.vitality >= 500).slice(0, 6);
  if (people.length < 6) throw new Error('需要至少六名可参战的人物');
  const ids = people.map((person) => person.id);
  for (const ally of people.slice(0, 2)) sim.relate(ally.id, me.id, { trust: 10000 });
  return { world, sim, me, people, ids };
}

const fixture = fixtures();

const feeOf = (sim: Sim, me: Person, picks: Picks, mode: CombatMode): number =>
  hireFee(picks.allies.filter((id) => allyCost(sim, me, sim.person(id), picks.enemies, mode) === true).length);

function validState(picks: Picks): void {
  expect(picks.allies.length).toBeLessThanOrEqual(MAX_ALLIES);
  expect(picks.enemies.length).toBeGreaterThanOrEqual(0);
  expect(picks.enemies.length).toBeLessThanOrEqual(MAX_ENEMIES);
  expect(new Set(picks.allies).size).toBe(picks.allies.length);
  expect(new Set(picks.enemies).size).toBe(picks.enemies.length);
  expect(picks.allies.filter((id) => picks.enemies.includes(id))).toEqual([]);
}

interface PickOp { side: PickSide; id: number; on: boolean }

const opArb = (ids: readonly number[]): fc.Arbitrary<PickOp> => fc.record({
  side: fc.constantFrom<PickSide>('allies', 'enemies'),
  id: fc.constantFrom(...ids),
  on: fc.boolean(),
});

const stateArb = (ids: readonly number[]): fc.Arbitrary<Picks> => fc.array(opArb(ids), { maxLength: 30 })
  .map((ops) => ops.reduce((picks, op) => toggleSide(op.side, picks, op.id, op.on).picks, emptyPicks()));

function engineWorld() {
  const world = newWorld('combat-limits-engine');
  idleAll(world);
  const me = player(world);
  const sim = new Sim(world, content);
  const people = locals(world).filter((person) => person.captive === null && person.vitality >= 500).slice(0, 5);
  if (people.length < 5) throw new Error('需要至少五名可参战的人物');
  for (const ally of people.slice(0, 2)) sim.relate(ally.id, me.id, { trust: 10000 });
  return { world, me, people };
}

describe('交锋选人上限（B07）', () => {
  it('上限常量与专属中文原因', () => {
    expect(MAX_ALLIES).toBe(2);
    expect(MAX_ENEMIES).toBe(3);
    expect(sideLimit('allies')).toBe(2);
    expect(sideLimit('enemies')).toBe(3);
    expect(sideFullReason('allies')).toBe(ALLY_FULL);
    expect(sideFullReason('enemies')).toBe(ENEMY_FULL);
    expect([ALLY_FULL, ENEMY_FULL].join('')).not.toMatch(/[→·-]/);
  });

  it('第 3 名同伴被拒绝且计数、名单、费用不变', () => {
    const [first, second, third] = fixture.ids;
    let picks = addToSide('allies', emptyPicks(), first).picks;
    picks = addToSide('allies', picks, second).picks;
    const before = { allies: [...picks.allies], enemies: [...picks.enemies] };
    const feeBefore = feeOf(fixture.sim, fixture.me, picks, 'sparring');
    const outcome = addToSide('allies', picks, third);
    expect(outcome.reason).toBe(ALLY_FULL);
    expect(outcome.picks).toEqual(before);
    expect(outcome.picks.allies).toHaveLength(2);
    expect(outcome.picks.enemies).toHaveLength(0);
    expect(feeOf(fixture.sim, fixture.me, outcome.picks, 'sparring')).toBe(feeBefore);
    expect(picks.allies).toEqual([first, second]);
  });

  it('第 4 名对手被拒绝且计数、名单、费用不变', () => {
    const [e1, e2, e3, e4] = fixture.ids;
    let picks = emptyPicks();
    for (const id of [e1, e2, e3]) picks = addToSide('enemies', picks, id).picks;
    const before = { allies: [...picks.allies], enemies: [...picks.enemies] };
    const feeBefore = feeOf(fixture.sim, fixture.me, picks, 'sparring');
    const outcome = addToSide('enemies', picks, e4);
    expect(outcome.reason).toBe(ENEMY_FULL);
    expect(outcome.picks).toEqual(before);
    expect(outcome.picks.enemies).toHaveLength(3);
    expect(feeOf(fixture.sim, fixture.me, outcome.picks, 'sparring')).toBe(feeBefore);
    expect(picks.enemies).toEqual([e1, e2, e3]);
  });

  it('向满侧改选整次拒绝：原对手勾选保留、同伴不增加', () => {
    const [a1, a2, e1] = fixture.ids;
    const picks: Picks = { allies: [a1, a2], enemies: [e1] };
    const outcome = addToSide('allies', picks, e1);
    expect(outcome.reason).toBe(ALLY_FULL);
    expect(outcome.picks).toEqual(picks);
    expect(outcome.picks.enemies).toEqual([e1]);
    expect(outcome.picks.allies).toEqual([a1, a2]);
    // 界面层把这一项视为不可操作，并就地写明原因。
    expect(optionState('allies', picks, e1)).toEqual({ disabled: true, reason: ALLY_FULL });
  });

  it('有空位时换边互斥，取消勾选后可以再补入', () => {
    const [a1, a2, e1] = fixture.ids;
    const picks: Picks = { allies: [a1], enemies: [e1] };
    const moved = addToSide('enemies', picks, a1);
    expect(moved.reason).toBeNull();
    expect(moved.picks).toEqual({ allies: [], enemies: [e1, a1] });
    validState(moved.picks);
    const back = addToSide('allies', moved.picks, a1);
    expect(back.reason).toBeNull();
    expect(back.picks).toEqual({ allies: [a1], enemies: [e1] });
    validState(back.picks);
    // 取消勾选后重新补入同一侧。
    const cleared = toggleSide('allies', back.picks, a1, false);
    expect(cleared.reason).toBeNull();
    expect(cleared.picks.allies).toEqual([]);
    const refilled = toggleSide('allies', cleared.picks, a1, true);
    expect(refilled.reason).toBeNull();
    expect(refilled.picks.allies).toEqual([a1]);
    // 未满的一侧可以换边，已选中的项始终可以取消。
    expect(optionState('allies', picks, e1)).toEqual({ disabled: false, reason: null });
    expect(optionState('allies', back.picks, a1)).toEqual({ disabled: false, reason: null });
    expect(optionState('allies', { allies: [a1, a2], enemies: [] }, a1)).toEqual({ disabled: false, reason: null });
    expect(optionState('allies', { allies: [], enemies: [] }, a2)).toEqual({ disabled: false, reason: null });
  });

  it('不可操作项给出具体中文原因，未满与已选项仍可操作', () => {
    const [a1, a2, a3, e1, e2, e3, e4] = [...fixture.ids, ...fixture.ids];
    const full: Picks = { allies: [a1, a2], enemies: [e1, e2, e3] };
    expect(optionState('allies', full, a3)).toEqual({ disabled: true, reason: ALLY_FULL });
    expect(optionState('enemies', full, e4)).toEqual({ disabled: true, reason: ENEMY_FULL });
    expect(optionState('allies', full, a1)).toEqual({ disabled: false, reason: null });
    expect(optionState('enemies', full, e1)).toEqual({ disabled: false, reason: null });
    expect(optionState('allies', emptyPicks(), a3)).toEqual({ disabled: false, reason: null });
    expect(optionState('enemies', emptyPicks(), e4)).toEqual({ disabled: false, reason: null });
  });

  it('合法满队（三对三）仍能开战，交锋事件里六人身份与页面所选一致', () => {
    const { world, me, people } = engineWorld();
    const [a1, a2, e1, e2, e3] = people;
    let picks = emptyPicks();
    for (const id of [a1.id, a2.id, e1.id, e2.id, e3.id]) {
      const side: PickSide = id === a1.id || id === a2.id ? 'allies' : 'enemies';
      const outcome = toggleSide(side, picks, id, true);
      expect(outcome.reason).toBeNull();
      picks = outcome.picks;
    }
    expect(picks).toEqual({ allies: [a1.id, a2.id], enemies: [e1.id, e2.id, e3.id] });
    validState(picks);
    const command: Command = { type: 'fight', mode: 'sparring', objective: 'defeat', allies: picks.allies, enemies: picks.enemies };
    expect(check(world, content, command)).toBeNull();
    const result = execute(world, content, command);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const event = result.events.find((item) => item.type === 'combat');
    expect(event).toBeDefined();
    expect(event!.data.sides).toEqual([[me.id, a1.id, a2.id], [e1.id, e2.id, e3.id]]);
  });

  it('伪造超限、重复、跨侧重叠的交锋命令被引擎拒绝且无所消耗', () => {
    const { world, me, people } = engineWorld();
    const [p1, p2, p3, p4, p5] = people;
    const beforeHash = hashOf(world);
    const beforeEnergy = me.energy;
    const beforeCoins = me.coins;
    const invalid: Command[] = [
      { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [p1.id, p2.id, p3.id], enemies: [p4.id] },
      { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [], enemies: [p1.id, p2.id, p3.id, p4.id] },
      { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [p1.id, p1.id], enemies: [p4.id] },
      { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [p1.id, p2.id], enemies: [p2.id] },
      { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [me.id], enemies: [p1.id] },
      { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [p1.id], enemies: [p2.id, p3.id, p4.id, p5.id] },
    ];
    for (const command of invalid) {
      expect(check(world, content, command)).toBe('INVALID_VALUE');
      const result = execute(world, content, command);
      expect(result).toEqual({ ok: false, code: 'INVALID_VALUE' });
    }
    expect(hashOf(world)).toBe(beforeHash);
    expect(me.energy).toBe(beforeEnergy);
    expect(me.coins).toBe(beforeCoins);
  });

  it('任意选人操作序列都保持人数上限、无重复且两侧不重叠', () => {
    fc.assert(fc.property(fc.array(opArb(fixture.ids), { maxLength: 40 }), (ops) => {
      let picks = emptyPicks();
      for (const op of ops) {
        const outcome = toggleSide(op.side, picks, op.id, op.on);
        if (outcome.reason !== null) {
          expect(outcome.reason).toBe(sideFullReason(op.side));
          expect(outcome.picks).toEqual(picks);
        }
        picks = outcome.picks;
        validState(picks);
      }
    }));
  });

  it('满额侧加入被拒绝时两侧名单、计数与费用逐项不变，且原因写明该侧上限', () => {
    fc.assert(fc.property(
      stateArb(fixture.ids),
      fc.constantFrom<PickSide>('allies', 'enemies'),
      fc.constantFrom(...fixture.ids),
      (picks, side, id) => {
        fc.pre(picks[side].length >= sideLimit(side) && !picks[side].includes(id));
        const other: PickSide = side === 'allies' ? 'enemies' : 'allies';
        const outcome = addToSide(side, picks, id);
        expect(outcome.reason).toBe(side === 'allies' ? ALLY_FULL : ENEMY_FULL);
        expect(outcome.picks).toEqual(picks);
        expect(outcome.picks.allies).toEqual(picks.allies);
        expect(outcome.picks.enemies).toEqual(picks.enemies);
        expect(outcome.picks[side].length).toBe(picks[side].length);
        expect(outcome.picks[other].length).toBe(picks[other].length);
        if (picks[other].includes(id)) expect(outcome.picks[other]).toContain(id);
        expect(feeOf(fixture.sim, fixture.me, outcome.picks, 'sparring')).toBe(feeOf(fixture.sim, fixture.me, picks, 'sparring'));
        validState(outcome.picks);
      },
    ));
  });

  it('有空位换边时原侧被取消、目标侧新增，仍满足全部不变量', () => {
    fc.assert(fc.property(stateArb(fixture.ids), fc.constantFrom<PickSide>('allies', 'enemies'), (picks, side) => {
      const other: PickSide = side === 'allies' ? 'enemies' : 'allies';
      fc.pre(picks[other].length > 0);
      const id = picks[other][0];
      const room = picks[side].length >= sideLimit(side) ? toggleSide(side, picks, picks[side][0], false).picks : picks;
      const outcome = addToSide(side, room, id);
      expect(outcome.reason).toBeNull();
      expect(outcome.picks[side]).toContain(id);
      expect(outcome.picks[other]).not.toContain(id);
      expect(outcome.picks[side].length).toBe(room[side].length + 1);
      expect(outcome.picks[other].length).toBe(room[other].length - 1);
      validState(outcome.picks);
    }));
  });

  it('取消勾选后可重新加入，人数回到取消前且两侧仍不重叠', () => {
    fc.assert(fc.property(
      stateArb(fixture.ids),
      fc.constantFrom<PickSide>('allies', 'enemies'),
      fc.constantFrom(...fixture.ids),
      (picks, side, id) => {
        fc.pre(picks[side].includes(id));
        const removed = toggleSide(side, picks, id, false);
        expect(removed.reason).toBeNull();
        expect(removed.picks[side]).not.toContain(id);
        expect(removed.picks[side].length).toBe(picks[side].length - 1);
        validState(removed.picks);
        const readded = toggleSide(side, removed.picks, id, true);
        expect(readded.reason).toBeNull();
        expect(readded.picks[side]).toContain(id);
        expect(readded.picks[side].length).toBe(picks[side].length);
        validState(readded.picks);
      },
    ));
  });

  it('满额侧未选中的项不可操作并带专属原因，已选中与未满项可操作', () => {
    fc.assert(fc.property(
      stateArb(fixture.ids),
      fc.constantFrom<PickSide>('allies', 'enemies'),
      fc.constantFrom(...fixture.ids),
      (picks, side, id) => {
        const state = optionState(side, picks, id);
        if (picks[side].includes(id)) expect(state).toEqual({ disabled: false, reason: null });
        else if (picks[side].length >= sideLimit(side)) expect(state).toEqual({ disabled: true, reason: sideFullReason(side) });
        else expect(state).toEqual({ disabled: false, reason: null });
      },
    ));
  });
});
