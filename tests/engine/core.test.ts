import { SCALES } from '../../src/engine/sim';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { draw } from '../../src/engine/rng';
import { canonical, hashOf } from '../../src/engine/util';
import { problems, netCoins, totalPopulation } from '../../src/engine/invariants';
import { findPath, trainingXp, masteryBP } from '../../src/engine/sim';
import { createWorld } from '../../src/engine/worldgen';
import { content, newWorld, run } from './helpers';
import { SEAL_ART } from '../../src/engine/systems/tailed';

describe('随机流', () => {
  it('结果在范围内且各流互不影响', () => {
    fc.assert(fc.property(fc.string(), fc.integer({ min: 1, max: 1_000_000 }), (seed, bound) => {
      const a: Record<string, number> = {};
      const b: Record<string, number> = {};
      const plain = [draw(seed, a, 'x', bound), draw(seed, a, 'x', bound)];
      const mixed = [draw(seed, b, 'x', bound), (draw(seed, b, 'y', bound), draw(seed, b, 'x', bound))];
      return plain.every((value) => value >= 0 && value < bound) && plain.join() === mixed.join();
    }));
  });
  it('大致均匀', () => {
    const counters = {};
    const bins = new Array<number>(10).fill(0);
    for (let i = 0; i < 20000; i += 1) bins[draw('uniform', counters, 's', 10)] += 1;
    for (const count of bins) expect(Math.abs(count - 2000)).toBeLessThan(220);
  });
});

describe('规范 JSON', () => {
  it('键顺序不影响结果，拒绝小数与 undefined', () => {
    expect(canonical({ b: 1, a: [2, null] })).toBe('{"a":[2,null],"b":1}');
    expect(() => canonical(1.5)).toThrow();
    expect(() => canonical({ a: undefined })).toThrow();
  });
});

describe('公式', () => {
  it('掌握度随经验递增且低于 10000', () => {
    expect([0, 1000, 9000].map(masteryBP)).toEqual([0, 5000, 9000]);
  });
  it('训练经验随年龄变化，最少为 1', () => {
    const first = newWorld().people[0];
    const person = { ...first, talent: { ...first.talent, ninjutsu: 3 } };
    expect([100, 200, 400, 800, 1300].map((age) => trainingXp(content, person, age, 'ninjutsu'))).toEqual([10, 15, 20, 15, 10]);
    expect(trainingXp({ ...content, rules: { ...content.rules, trainingXp: 1 } }, person, 400, 'ninjutsu')).toBe(1);
  });
  it('最短路线与 M3 路网一致且双向相同', () => {
    expect(findPath(content, 'p1', 'p3')).toEqual({ path: ['p1', 'p2', 'p3'], months: 3 });
    for (const a of content.provinces) for (const b of content.provinces) {
      expect(findPath(content, a.id, b.id)!.months).toBe(findPath(content, b.id, a.id)!.months);
    }
  });
});

describe('世界生成', () => {
  it('同种子结果相同，不同种子不同', () => {
    expect(hashOf(newWorld('a'))).toBe(hashOf(newWorld('a')));
    expect(hashOf(newWorld('a'))).not.toBe(hashOf(newWorld('b')));
  });
  it('初始规模与守恒量符合设计', () => {
    const world = newWorld();
    expect(world.people).toHaveLength(68);
    expect(world.nations.map((nation) => nation.members.length)).toEqual([3, 3]);
    expect(netCoins(world)).toBe(240);
    expect(totalPopulation(world)).toBe(6000);
    expect(world.offices.every((office) => office.holder !== null)).toBe(true);
    // 四处自带的遗迹各封存一件，抽中的新秘境也各有一件。
    expect(world.artifacts).toHaveLength(world.ruins.length);
    expect(world.ruins.length).toBeGreaterThanOrEqual(4);
    expect(problems(world, content)).toEqual([]);
  });
  it('历史起点等于从头推进同样月数', () => {
    const late = createWorld(content, { seed: 'h', start: 60, scenario: null })!;
    const early = createWorld(content, { seed: 'h', start: 0, scenario: null })!;
    run(early.world, 60);
    // 尾兽、通灵传人、瞳术和谍报在开局那一刻才摆下，不属于史前，比较时两边都拿掉。
    const strip = ({ beasts: _beasts, sealing: _sealing, blades: _blades, wards: _wards, spying: _spying, ...world }: typeof late.world) => ({ ...world, id: '', startMonth: 0, player: null, rng: { ...world.rng, tailed: 0, summon: 0, 'kin-haunt': 0, eye: 0, way: 0, blade: 0 },
      people: world.people.map(({ summon: _summon, eye: _eye, way: _way, ...person }) => ({ ...person, willing: true, techniques: person.techniques.filter((id) => id !== SEAL_ART) })) });
    // 前史中默认主角按 NPC 行动，因此推进前先移除主角。
    const free = createWorld(content, { seed: 'h', start: 0, scenario: null })!;
    free.world.player.id = null;
    delete free.world.beasts;
    for (const person of free.world.people) person.techniques = person.techniques.filter((id) => id !== SEAL_ART);
    for (const person of free.world.people) person.willing = true;
    for (const person of free.world.people) { delete person.summon; delete person.eye; delete person.way; }
    delete free.world.blades;
    delete free.world.spying;
    run(free.world, 60);
    expect(hashOf(strip(late.world))).toBe(hashOf(strip(free.world)));
    expect(late.events.length).toBeGreaterThan(50);
  });
  it('取消创建返回 null', () => {
    expect(createWorld(content, { seed: 'h', start: 60, scenario: null }, (done) => done < 10)).toBeNull();
  });
});

describe('长程推进', () => {
  it.each(['s1', 's2', 's3', 's4'])('种子 %s 推进 360 个月，每月都满足不变量', (seed) => {
    const world = newWorld(seed);
    world.player.id = null;
    for (let i = 0; i < 360; i += 1) {
      run(world, 1);
      expect(problems(world, content)).toEqual([]);
    }
    const living = world.people.filter((person) => person.died === null).length;
    expect(living).toBeGreaterThan(40);
    expect(living).toBeLessThanOrEqual(SCALES.small.cap);
  });
  it('分段推进与一次推进结果相同', () => {
    const whole = run(newWorld('split'), 48);
    let part = newWorld('split');
    for (const months of [1, 12, 30, 5]) part = run(JSON.parse(JSON.stringify(part)) as typeof part, months);
    expect(hashOf(part)).toBe(hashOf(whole));
  });
});
