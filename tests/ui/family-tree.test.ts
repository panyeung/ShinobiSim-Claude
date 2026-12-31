import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { heirsOf } from '../../src/engine/systems/death';
import type { GameEvent } from '../../src/engine/types';
import { upgrade } from '../../src/store/upgrade';
import { CARD, familyLayout, familyRegister, familyRoles, kinName, knownCloseKin, TREE_LIMIT } from '../../src/ui/family-tree';
import { content, newWorld } from '../engine/helpers';

const event = (type: string, who: number[], weight: 1 | 2 | 3 = 2): GameEvent => ({ id: 42, type, who, month: 10, weight, data: {} });
const couple = (a: number, b: number) => ({ a, b, since: 1, lastBirth: null, due: null });
function household() {
  const world = newWorld();
  world.player.id = 4;
  world.people = world.people.slice(0, 14);
  world.mentors = [];
  world.bonds = [];
  world.couples = [couple(1, 0), couple(2, 3), couple(6, 4)];
  const clan = world.clans[0];
  clan.leader = 1;
  for (const person of world.people) {
    Object.assign(person, { parents: [], guardians: [], clan: clan.id, died: null, beliefs: [], memories: [] });
  }
  const p = world.people;
  p[2].parents = [0, 1];
  p[4].parents = [2, 3];
  p[5].parents = [2, 7];
  p[7].died = 3;
  p[8].parents = [4, 6];
  p[9].guardians = [4];
  p[10].parents = [8];
  return world;
}

describe('族谱的已知事实与世系', () => {
  it('同父异母、再婚、孤儿和监护分清来源，不从孩子推定伴侣', () => {
    const world = household();
    const { register } = familyRegister(world, [event('couple_ended', [2, 7])], true, () => true);
    const { positions, links, strands } = familyLayout(register, 4, 'family', new Set());
    expect(positions.get(0)?.generation).toBe(-2);
    expect(positions.get(5)?.relation).toBe('手足');
    expect(positions.get(10)?.generation).toBe(2);
    expect(Math.abs(positions.get(6)!.x - positions.get(4)!.x)).toBe(CARD.step);
    expect(links.some((link) => link.kind === 'partner' && [link.from, link.to].includes(7))).toBe(false);
    expect(strands.filter((link) => link.to === 8)).toMatchObject([{ joint: (positions.get(4)!.x + positions.get(6)!.x) / 2 }]);
    expect(strands.filter((link) => link.to === 5)).toHaveLength(2);
    const ward = links.find((link) => link.kind === 'guardian')!;
    expect([kinName(ward, 4), kinName(ward, 9)]).toEqual(['受监护人', '监护人']);
    const blood = familyLayout(register, 4, 'blood', new Set());
    expect(blood.positions.has(9)).toBe(false);
    expect(blood.links.every((link) => link.kind === 'parent')).toBe(true);
    for (const view of ['family', 'power', 'relations', 'blood'] as const) {
      const folded = familyLayout(register, 4, view, new Set([4]));
      expect(folded.positions.has(4)).toBe(true);
      expect(folded.positions.has(8)).toBe(false);
      expect(folded.positions.has(10)).toBe(false);
    }
  });

  it('双亲与共同的祖辈并排，堂表手足按房次分组', () => {
    const world = household();
    world.people[7].parents = [0, 1];
    world.people[5].parents = [7, 11];
    world.people[12].parents = [2, 3];
    world.people[13].parents = [7, 11];
    world.couples.push(couple(7, 11));
    const { register } = familyRegister(world, [], true, () => true);
    const { positions } = familyLayout(register, 4, 'family', new Set());
    for (const id of [0, 1]) expect(positions.get(id)?.relation).toBe('祖辈');
    const x = (id: number) => positions.get(id)!.x;
    expect(Math.sign(x(4) - x(5))).toBe(Math.sign(x(2) - x(7)));
    expect(Math.sign(x(12) - x(13))).toBe(Math.sign(x(2) - x(7)));
  });

  it('依次聚焦同排人物时，手足和伴侣的左右顺序保持稳定', () => {
    const world = household();
    for (const id of [2, 4, 5, 7, 8, 9, 10]) world.people[id].parents = [0, 1];
    const { register } = familyRegister(world, [], true, () => true);
    const row = (id: number) => [...familyLayout(register, id, 'family', new Set()).positions.values()]
      .filter((node) => node.generation === 0).sort((a, b) => a.x - b.x).map((node) => node.id);
    const order = row(2);
    expect(order.length).toBeGreaterThan(7);
    for (const id of order) expect(row(id)).toEqual(order);
  });

  it('从多个方向遇到同一祖先只画一次，重复记录和回环不会无限展开', () => {
    const world = household();
    world.people[3].parents = [0];
    world.people[0].parents = [4];
    const { register } = familyRegister(world, [event('birth', [4, 2, 3])], true, () => true);
    const { positions, links } = familyLayout(register, 4, 'family', new Set());
    expect([...positions.values()].filter((node) => node.id === 0)).toHaveLength(1);
    expect(new Set([...positions.values()].map((node) => [node.x, node.y].join())).size).toBe(positions.size);
    expect(links.filter((link) => link.kind === 'parent' && link.from === 0)).toHaveLength(2);
    expect(links.filter((link) => link.from === 2 && link.to === 4)).toHaveLength(1);
  });

  it('外族配偶本人可查，听过名字也不暴露外族婚姻、支系、亲子、隐秘记事和接手资格', () => {
    const world = household();
    const foreign = world.clans[1];
    for (const id of [6, 11, 12, 13]) world.people[id].clan = foreign.id;
    foreign.leader = 11;
    world.people[6].parents = [11, 12];
    world.people[13].parents = [11, 12];
    world.couples.push(couple(11, 12));
    world.people[4].beliefs.push({ topic: 'location', subject: '11', confidence: 9000, source: 6, learned: 0, value: 'p1' });
    const events = [event('couple_formed', [11, 12]), event('birth', [13, 11, 12]), event('couple_formed', [4, 6])];
    const book = familyRegister(world, events, false, (person) => person.id === 12);
    expect(book.register.get(6)?.links).toEqual([{ kind: 'partner', from: 6, to: 4 }]);
    expect(book.register.get(11)).toMatchObject({ insider: false, dated: false, links: [] });
    expect(book.register.get(12)?.links).toEqual([]);
    expect(book.register.has(13)).toBe(false);
    expect(book.history).toEqual([events[2]]);
    const { roles, order } = familyRoles(world, book, heirsOf(new Sim(world, content), 4));
    expect(roles.has(11)).toBe(false);
    expect(order.has(12)).toBe(false);
    const all = familyRegister(world, events, true, () => false);
    expect(all.register.get(11)?.links).toHaveLength(3);
    world.player.id = null;
    expect(familyRegister(world, events, false, () => false)).toEqual(all);
  });

  it('外族只有所在地传闻时，不能连出与本族的婚姻，旧婚讯也不证明再婚', () => {
    const world = household();
    world.people[12].clan = world.clans[1].id;
    world.people[4].beliefs.push({ topic: 'location', subject: '12', confidence: 9000, source: 6, learned: 0, value: 'p1' });
    world.couples.push(couple(11, 12));
    const links = (events: GameEvent[]) => familyRegister(world, events, false, () => false).register.get(12)?.links;
    const wedding = event('couple_formed', [12, 11], 3);
    expect(links([])).toEqual([]);
    expect(links([wedding])).toEqual([]);
    expect(links([{ ...wedding, month: 1 }])).toEqual([{ from: 11, to: 12, kind: 'partner' }]);
  });

  it('祖辈监护孙辈不改变世系，异地子女和受监护人保留已知接手顺位', () => {
    const world = household();
    world.people[10].guardians = [4];
    for (const id of [8, 9]) world.people[id].clan = world.clans[1].id;
    world.player.heir = 9;
    const book = familyRegister(world, [], false, () => false);
    const { roles, order } = familyRoles(world, book, heirsOf(new Sim(world, content), 4));
    expect(order.has(8)).toBe(true);
    expect(roles.get(9)).toContain('接手人');
    expect(book.register.get(9)?.dated).toBe(false);
    expect(familyLayout(book.register, 4, 'family', new Set()).positions.get(10)?.generation).toBe(2);
  });

  it('可查的讣告、收养和出生记载只开放所述事实，传闻不自动当真', () => {
    const world = household();
    for (const id of [11, 12, 13]) world.people[id].clan = null;
    world.people[11].parents = [12];
    world.people[11].guardians = [13];
    world.people[12].died = 10;
    const events = [event('birth', [11, 12], 3), event('taken_in', [11, 13], 3), event('death', [12], 3)];
    const { register } = familyRegister(world, events, false, () => false);
    expect(register.get(11)?.links.map((link) => kinName(link, 11))).toEqual(['父母', '监护人']);
    expect(register.get(12)?.dated).toBe(true);
    expect(register.get(13)?.dated).toBe(false);
  });

  it('区分指定的接手人、现任与历任族长、分家家督，保留引擎顺位', () => {
    const world = household();
    const clan = world.clans[0].id;
    world.branches = [{ id: 'b', clan, name: '山中一支', founder: 2, head: 2, seat: 's1', founded: 3, marks: [], claim: null }];
    world.player.heir = 9;
    const heirs = heirsOf(new Sim(world, content), 4);
    const book = familyRegister(world, [{ ...event('clan_leader', [7], 2), data: { clan } }], false, () => false);
    const { roles, order } = familyRoles(world, book, heirs);
    expect(roles.get(9)).toContain('接手人');
    expect(order.get(9)).toBe(heirs.findIndex((p) => p.id === 9) + 1);
    expect(roles.get(1)).toContain('族长');
    expect(roles.get(2)).toContain('家督');
    expect(roles.get(7)).toContain('曾任族长');
    expect(order.has(7)).toBe(false);
  });

  it('不凭同族身份或普通陪练反推未公开的外族近亲', () => {
    const world = household();
    world.people[11].parents = [12];
    world.people[12].clan = null;
    world.people[12].parents = [0];
    world.bonds = [{ mentor: 4, pupil: 11, skill: 'taijutsu' }];
    const book = familyRegister(world, [], false, () => false);
    const heirs = heirsOf(new Sim(world, content), 4);
    expect(book.register.get(11)?.insider).toBe(true);
    expect(book.pupils.has(11)).toBe(true);
    expect(heirs.some(p => p.id === 11)).toBe(true);
    expect(familyRoles(world, book, heirs).order.has(11)).toBe(false);
    expect(knownCloseKin(book.register, 4, 11)).toBe(false);
    expect(knownCloseKin(book.register, 4, 9)).toBe(true);
    const all = familyRegister(world, [], true, () => true);
    expect(knownCloseKin(all.register, 4, 11)).toBe(true);
    expect(familyRoles(world, all, heirs).order.has(11)).toBe(true);
  });

  it('换任时认得卸任的创世族长，不把失败的挑战者当族长', () => {
    const world = household();
    const clan = world.clans[0].id;
    const book = familyRegister(world, [
      { ...event('clan_vote', [1, 2], 1), data: { clan, kept: false } },
      { ...event('clan_forced', [1, 3], 1), data: { clan, won: true } },
      { ...event('clan_forced', [5, 1], 3), data: { clan, won: false } },
    ], false, () => false);
    const { roles } = familyRoles(world, book, []);
    expect(roles.get(2)).toContain('曾任族长');
    expect(roles.get(3)).toContain('曾任族长');
    expect(roles.get(1)).not.toContain('曾任族长');
    expect(roles.get(5) ?? []).not.toContain('曾任族长');
  });

  it('无家族、无子女的旧档可独立查看，不把无家族者互列为同族', () => {
    const old = household();
    old.engine = '1.14.0';
    old.player.id = 13;
    for (const p of old.people) p.clan = null;
    const world = upgrade(old);
    const { register } = familyRegister(world, [], false, () => false);
    expect([...register.keys()]).toEqual([13]);
    expect(familyLayout(register, 13, 'family', new Set()).positions.size).toBe(1);
  });

  it('大谱只限制画布，图外的人仍可定位，查询不改世界', () => {
    const world = household();
    for (let i = world.people.length; i < 3000; i++) world.people.push({ ...world.people[8], id: i });
    const before = JSON.stringify(world);
    const { register } = familyRegister(world, [], false, () => false);
    expect(register.size).toBe(3000);
    const last = familyLayout(register, 2999, 'family', new Set());
    expect(last.positions.has(2999)).toBe(true);
    expect(last.positions.size).toBe(TREE_LIMIT);
    expect(JSON.stringify(world)).toBe(before);
  });
});
