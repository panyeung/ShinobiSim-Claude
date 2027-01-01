import { errandOffers } from '../../src/engine/systems/errands';
import { postings } from '../../src/engine/systems/jobs';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { readFileSync, readdirSync } from 'node:fs';
import { check, creationCost, execute, type Command } from '../../src/engine/commands';
import { advanceMonth } from '../../src/engine/advance';
import { problems } from '../../src/engine/invariants';
import { REASONS } from '../../src/engine/reasons';
import { hashOf } from '../../src/engine/util';
import { ageOf, Sim } from '../../src/engine/sim';
import { resolveDeaths } from '../../src/engine/systems/death';
import { AREAS, CAREERS, SKILLS, type GameEvent, type World } from '../../src/engine/types';
import { DEFAULT_ASSIST } from '../../src/engine/registry';
import { draw } from '../../src/engine/rng';
import { codeOf, content, idleAll, locals, must, newWorld, player, run } from './helpers';

/** 真实 explore 执行并取回结果（固定种子由调用方选择，不改随机流名）。 */
function exploreAt(world: World, ruinId: string, seed: string, bold = false): { before: World; world: World; events: GameEvent[] } {
  const prepared = structuredClone(world);
  const actor = player(prepared);
  Object.assign(actor, { energy: 1000, vitality: 1000, activity: null });
  const ruin = prepared.ruins.find((item) => item.id === ruinId)!;
  ruin.lastExplored = null;
  prepared.acted = {};
  const before = structuredClone(prepared);
  const result = execute({ ...prepared, seed, rng: {} }, content, { type: 'explore', ruin: ruinId, bold });
  if (!result.ok) throw new Error(result.code);
  return { before, world: result.world, events: result.events };
}

const exploreOutcome = (events: readonly GameEvent[]): string => String(events.find((event) => event.type === 'ruin_explored')?.data.outcome);

/** 探索结果与遗迹状态逐一对应：得宝只取遗物、破封留下原物、转交原物才清 held 并记 recovered。 */
function expectExploreConsistent(before: World, run: { world: World; events: GameEvent[] }, ruinId: string): string {
  const meId = before.player.id!;
  const pre = before.ruins.find((item) => item.id === ruinId)!;
  const post = run.world.ruins.find((item) => item.id === ruinId)!;
  const actorBefore = before.people[meId];
  const actorAfter = run.world.people[meId];
  const outcome = exploreOutcome(run.events);
  const holderOf = (world: World, id: string | null) => world.artifacts.find((item) => item.id === id)?.holder;
  const moved = run.events.filter((event) => event.type === 'artifact_moved');
  expect(post.explorations).toBe(pre.explorations + 1);
  expect(run.events.some((event) => event.type === 'ruin_explored' && event.data.ruin === ruinId && event.who.includes(meId))).toBe(true);
  if (outcome === 'loot') {
    expect(pre.relic).not.toBeNull();
    expect(before.artifacts.some((item) => item.id === pre.relic)).toBe(false);
    expect(post.relic).toBeNull();
    const relic = run.world.artifacts.find((item) => item.id === pre.relic);
    expect(relic?.holder).toEqual({ kind: 'person', id: meId });
    expect(relic?.provenance.at(-1)).toMatchObject({ kind: 'recorded', from: { kind: 'ruin', id: ruinId }, to: { kind: 'person', id: meId } });
    expect(run.events.some((event) => event.type === 'artifact_found' && event.data.artifact === pre.relic && event.data.origin === 'ruin')).toBe(true);
    // 得宝只取遗物：原物 held 留在遗迹（未破封时尤其不得取走）。
    expect(post.held).toBe(pre.held);
    if (pre.held !== null) expect(holderOf(run.world, pre.held)).toEqual({ kind: 'ruin', id: ruinId });
    expect(moved).toEqual([]);
    expect(post.broken).toBe(pre.broken);
  } else if (outcome === 'open') {
    expect(pre.broken).toBe(false);
    expect(post.broken).toBe(true);
    expect(post.status).toBe('open');
    expect(post.held).toBe(pre.held);
    if (pre.held !== null) expect(holderOf(run.world, pre.held)).toEqual({ kind: 'ruin', id: ruinId });
    expect(post.relic).toBe(pre.relic);
    const realmId = content.get('ruins', ruinId).realm;
    expect(run.world.realms.find((item) => item.id === realmId)?.open).toBe(true);
    expect(run.events.some((event) => event.type === 'ruin_opened' && event.data.ruin === ruinId && event.data.realm === realmId)).toBe(true);
    expect(moved).toEqual([]);
  } else if (outcome === 'recover') {
    expect(pre.broken).toBe(true);
    expect(pre.held).not.toBeNull();
    expect(post.held).toBeNull();
    const artifact = run.world.artifacts.find((item) => item.id === pre.held);
    expect(artifact?.holder).toEqual({ kind: 'person', id: meId });
    expect(artifact?.provenance.at(-1)).toMatchObject({
      month: run.world.month, kind: 'recovered', from: { kind: 'ruin', id: ruinId }, to: { kind: 'person', id: meId },
    });
    expect(moved.some((event) => event.data.artifact === pre.held && event.data.reason === 'recovered' && event.who.includes(meId))).toBe(true);
  } else if (outcome === 'lore') {
    expect(actorAfter.skills.scholarship).toBeGreaterThan(actorBefore.skills.scholarship);
    expect(post.held).toBe(pre.held);
    expect(post.relic).toBe(pre.relic);
    expect(moved).toEqual([]);
  } else if (outcome === 'wound') {
    expect(actorAfter.vitality).toBe(Math.max(1, actorBefore.vitality - 250));
    expect(actorAfter.stress).toBe(Math.min(1000, actorBefore.stress + 100));
    expect(post.held).toBe(pre.held);
    expect(post.relic).toBe(pre.relic);
    expect(moved).toEqual([]);
  } else {
    throw new Error(`未知探索结果：${outcome}`);
  }
  expect(problems(run.world, content)).toEqual([]);
  return outcome;
}

describe('命令', () => {
  it('拒绝时不改动世界，成功时返回新对象', () => {
    const world = newWorld();
    const before = hashOf(world);
    expect(codeOf(world, { type: 'travel', to: player(world).loc })).toBe('ALREADY_HERE');
    const next = must(world, { type: 'train', skill: 'medicine', months: 3, intense: false });
    expect(hashOf(world)).toBe(before);
    expect(next.revision).toBe(world.revision + 1);
  });

  it('训练按月获得经验并在期满后停下', () => {
    let world = must(newWorld(), { type: 'train', skill: 'medicine', months: 2, intense: false });
    const start = player(world).skills.medicine;
    world = run(world, 2);
    expect(player(world).skills.medicine).toBeGreaterThan(start + 10);
    expect(player(world).activity).toBeNull();
  });

  it('旅行按路线逐段到达', () => {
    let world = newWorld();
    const from = player(world).loc;
    const to = from === 'p2' ? 'p3' : 'p2';
    world = must(world, { type: 'travel', to });
    expect(codeOf(world, { type: 'spendTime', target: 0 })).toBe('TRAVELING');
    const activity = player(world).activity!;
    world = run(world, activity.total);
    expect(player(world).loc).toBe(to);
  });

  it('战斗不会直接打死人，记录完整且双方至少有一人受影响', () => {
    let world = newWorld();
    const foe = locals(world)[0];
    world = must(world, { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [], enemies: [foe.id] });
    expect(world.people[foe.id].died).toBeNull();
    expect(world.people[foe.id].vitality).toBeGreaterThanOrEqual(1);
    expect(player(world).injuries.every((injury) => injury.level === 1)).toBe(true);
    // 次数不限，拦得住的只有体力和伤势。
    const again = { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [] as number[], enemies: [foe.id] as number[] } as const;
    for (const person of [player(world), world.people[foe.id]]) Object.assign(person, { vitality: 1000, energy: 1000 });
    expect(codeOf(world, again)).toBeNull();
    player(world).energy = 50;
    expect(codeOf(world, again)).toBe('INSUFFICIENT_ENERGY');
  });

  it('未成年人不能参加敌对战斗', () => {
    const world = newWorld();
    const child = world.people.find((person) => ageOf(world, person) < 190)!;
    child.loc = player(world).loc;
    child.activity = null;
    expect(codeOf(world, { type: 'fight', mode: 'hostile', objective: 'defeat', allies: [], enemies: [child.id] })).toBe('PARTICIPANT_TOO_YOUNG');
  });

  it('处决触发死亡清理：文物、契约、官职全部转移或清空', () => {
    let world = newWorld();
    idleAll(world);
    const holder = world.people[world.offices[0].holder!];
    const me = player(world);
    me.loc = holder.loc;
    holder.vitality = 200;
    holder.coins = 0;
    Object.assign(me.attr, { str: 9000, agi: 9000, foc: 9000 });
    me.skills.taijutsu = 5000;
    world.artifacts[0].holder = { kind: 'person', id: holder.id };
    world.ruins[0].held = null;
    world.awakenings.push({ person: holder.id, path: 'spirit', achieved: 0, wear: 0, active: true });
    world.pacts.push({ id: 't999', kind: 'spirit_covenant', patron: 'u1', partner: holder.id, settlement: world.offices[0].settlement, started: 0, until: 12, breaches: 0 });
    world = must(world, { type: 'setOrders', orders: [{ when: 'always', threshold: 0, action: 'finish', technique: null }, { when: 'always', threshold: 0, action: 'strike', technique: null }, { when: 'always', threshold: 0, action: 'advance', technique: null }, { when: 'always', threshold: 0, action: 'guard', technique: null }] });
    world = must(world, { type: 'fight', mode: 'hostile', objective: 'defeat', allies: [], enemies: [holder.id] });
    expect(world.people[holder.id].cause).toBe('combat');
    expect(problems(world, content)).toEqual([]);
    expect(world.pacts).toHaveLength(0);
    expect(world.awakenings[0].active).toBe(false);
    const item = world.artifacts[0];
    expect(item.holder).not.toEqual({ kind: 'person', id: holder.id });
    // 至亲会记恨凶手。
    const child = world.people.find((person) => person.died === null && person.parents.includes(holder.id));
    if (child !== undefined) expect(world.relations[`${child.id}>${me.id}`].rivalry).toBeGreaterThanOrEqual(5000);
  });

  it('受控角色死亡后由继承人接替，没有继承人则成为观察者', () => {
    const world = newWorld();
    const me = player(world);
    me.born = -1300;
    for (const person of world.people) if (person.parents.includes(me.id)) person.parents = [];
    world.settings.lifespanBP = 5000;
    for (let i = 0; i < 400 && world.player.id === me.id; i += 1) advanceMonth(world, content);
    expect(me.died).not.toBeNull();
    expect(world.player.id === null || world.people[world.player.id].died === null).toBe(true);
  });

  it('起点只能选择一次，平衡自定义有点数上限', () => {
    const world = newWorld();
    const average = { ninjutsu: 3, taijutsu: 3, genjutsu: 3, medicine: 3, craft: 3, administration: 3, scholarship: 3, str: 3, agi: 3, foc: 3, volume: 3, control: 3 };
    const base = { mode: 'balanced' as const, name: '试作员', clan: 'c1', age: 216, talent: average, skills: {}, bloodline: null };
    expect(creationCost({ ...base, talent: { ...average, str: 4, agi: 1 }, bloodline: 'b1' })).toBe(28);
    expect(codeOf(world, { type: 'createProtagonist', protagonist: { ...base, talent: { ...average, str: 7, agi: 7, foc: 7, ninjutsu: 7 } } })).toBe('CREATION_POINTS_EXCEEDED');
    expect(codeOf(world, { type: 'createProtagonist', protagonist: { ...base, talent: { ...average, str: 8 } } })).toBe('INVALID_VALUE');
    expect(codeOf(world, { type: 'createProtagonist', protagonist: { ...base, name: 'a\u202eb' } })).toBe('INVALID_NAME');
    const made = must(world, { type: 'createProtagonist', protagonist: base });
    expect(player(made).name).toBe('试作员');
    expect(codeOf(made, { type: 'selectStart', person: 1 })).toBe('START_CLOSED');
    const born = must(world, { type: 'createProtagonist', protagonist: { mode: 'random', couple: null } });
    expect(player(born).parents).toHaveLength(2);
    expect(ageOf(born, player(born))).toBe(0);
  });

  it('退隐转移控制权但保留原角色', () => {
    let world = newWorld();
    const parent = world.people.find((person) => person.parents.length > 0 && world.people.some((child) => child.parents.includes(person.id)))!;
    world = must(world, { type: 'selectStart', person: parent.id });
    world.people[parent.id].born = -500;
    const heir = world.people.find((person) => person.parents.includes(parent.id) && ageOf(world, person) >= 144)!;
    expect(codeOf(world, { type: 'retire', successor: world.people.find((person) => person.clan !== parent.clan && person.surname !== parent.surname)!.id })).toBe('SUCCESSOR_NOT_ELIGIBLE');
    world = must(world, { type: 'retire', successor: heir.id });
    expect(world.player.id).toBe(heir.id);
    expect(world.people[parent.id].died).toBeNull();
    expect(world.player.former).toEqual([parent.id]);
    // 退隐的人后来去世，认得过谁仍然留着；旁人的照旧清掉。
    const [friend, stranger] = world.people.filter((person) => person.died === null && person.id !== parent.id && person.id !== heir.id);
    for (const id of [parent.id, stranger.id]) world.relations[`${id}>${friend.id}`] = { trust: 100, affection: 100, fear: 0, obligation: 0, rivalry: 0 };
    resolveDeaths(new Sim(world, content), [{ person: world.people[parent.id], cause: 'illness' }, { person: stranger, cause: 'illness' }]);
    expect(world.relations[`${parent.id}>${friend.id}`]).toBeDefined();
    expect(world.relations[`${stranger.id}>${friend.id}`]).toBeUndefined();
    expect(problems(world, content)).toEqual([]);
  });

  it('遗迹先破封再取出文物', () => {
    let world = newWorld();
    const ruin = world.ruins[2];
    player(world).loc = ruin.province;
    idleAll(world);
    const outcomes: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      // 逐个种子寻找能成功的分支，验证次序。
      const run = exploreAt(world, ruin.id, `ruin-${i}`);
      outcomes.push(expectExploreConsistent(run.before, run, ruin.id));
      world = { ...run.world, seed: world.seed };
    }
    expect(outcomes).toContain('open');
    expect(outcomes).toContain('recover');
    expect(outcomes.indexOf('open')).toBeLessThan(outcomes.indexOf('recover'));
    expect(codeOf(world, { type: 'explore', ruin: ruin.id, bold: false })).toBe('RUIN_EXPLORATION_LIMIT');
    expect(problems(world, content)).toEqual([]);
  });

  it('探索得宝只取遗物，未破封不取原物；破封仍留原物，合格月份才转交并记 recovered', () => {
    const start = newWorld('ruin-branches');
    const ruinId = 'u1';
    const ruin = start.ruins.find((item) => item.id === ruinId)!;
    expect(ruin.held).toBe('a1');
    expect(ruin.relic).toBe('a5');
    player(start).loc = ruin.province;
    idleAll(start);
    const pickBranch = (from: World, wanted: string): { before: World; world: World; events: GameEvent[] } => {
      for (let i = 0; i < 64; i += 1) {
        const run = exploreAt(from, ruinId, `${wanted}-${i}`);
        if (exploreOutcome(run.events) !== wanted) continue;
        expectExploreConsistent(run.before, run, ruinId);
        return run;
      }
      throw new Error(`固定种子中找不到探索分支：${wanted}`);
    };
    // 固定种子命中 loot：只取 relic，未破封时原物 held 与封印都不动。
    const loot = pickBranch(start, 'loot');
    expect(exploreOutcome(loot.events)).toBe('loot');
    const afterLoot = { ...loot.world, seed: start.seed };
    expect(afterLoot.ruins.find((item) => item.id === ruinId)).toMatchObject({ broken: false, held: 'a1', relic: null });
    expect(afterLoot.people[afterLoot.player.id!].skills.scholarship).toBe(loot.before.people[loot.before.player.id!].skills.scholarship);
    expect(afterLoot.artifacts.find((item) => item.id === 'a5')?.holder).toEqual({ kind: 'person', id: loot.before.player.id });
    expect(afterLoot.artifacts.find((item) => item.id === 'a1')?.holder).toEqual({ kind: 'ruin', id: ruinId });
    // 同一遗迹下一合格月份命中 open：破封但原物继续留在遗迹，当月不转交。
    const open = pickBranch(afterLoot, 'open');
    expect(exploreOutcome(open.events)).toBe('open');
    const afterOpen = { ...open.world, seed: start.seed };
    expect(afterOpen.ruins.find((item) => item.id === ruinId)).toMatchObject({ broken: true, status: 'open', held: 'a1', relic: null });
    expect(afterOpen.artifacts.find((item) => item.id === 'a1')?.holder).toEqual({ kind: 'ruin', id: ruinId });
    expect(open.events.some((event) => event.type === 'artifact_moved')).toBe(false);
    // 再下一合格月份命中 recover：转交原物、清 held、补 recovered 来历并记 artifact_moved。
    const recover = pickBranch(afterOpen, 'recover');
    expect(exploreOutcome(recover.events)).toBe('recover');
    const afterRecover = { ...recover.world, seed: start.seed };
    expect(afterRecover.ruins.find((item) => item.id === ruinId)).toMatchObject({ broken: true, held: null });
    const moved = afterRecover.artifacts.find((item) => item.id === 'a1')!;
    expect(moved.holder).toEqual({ kind: 'person', id: recover.before.player.id });
    expect(moved.provenance.at(-1)).toMatchObject({
      month: recover.before.month, kind: 'recovered', from: { kind: 'ruin', id: ruinId }, to: { kind: 'person', id: recover.before.player.id },
    });
    expect(recover.events.some((event) => event.type === 'artifact_moved'
      && event.data.artifact === 'a1' && event.data.reason === 'recovered' && event.who.includes(recover.before.player.id!))).toBe(true);
    expect(problems(afterRecover, content)).toEqual([]);
  });

  it('属性：任意固定种子下探索结果始终与遗迹状态一致（fast-check）', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 2000 }), (trial) => {
      const start = newWorld(`explore-prop-${trial}`);
      const ruinId = 'u1';
      const ruin = start.ruins.find((item) => item.id === ruinId)!;
      player(start).loc = ruin.province;
      idleAll(start);
      let world = start;
      for (let step = 0; step < 4; step += 1) {
        const run = exploreAt(world, ruinId, `explore-prop-${trial}-${step}`, step % 2 === 1);
        expectExploreConsistent(run.before, run, ruinId);
        world = { ...run.world, seed: start.seed };
      }
    }), { numRuns: 30 });
  });

  it('战争有真实消耗，结束后休战', () => {
    let world = newWorld('war');
    const [a, b] = world.nations;
    world.player.id = a.ruler;
    idleAll(world);
    for (const nation of [a, b]) Object.assign(world.settlements.find((item) => item.id === nation.capital)!.stock, { food: 200, materials: 100 });
    world = must(world, { type: 'declareWar', target: b.id });
    expect(codeOf(world, { type: 'declareWar', target: b.id })).toBe('NATION_AT_WAR');
    for (let i = 0; i < 30 && world.wars.length > 0; i += 1) advanceMonth(world, content);
    expect(world.wars).toHaveLength(0);
    expect(world.casualties).toBeGreaterThan(0);
    expect(world.truces.length).toBeGreaterThan(0);
    expect(problems(world, content)).toEqual([]);
  });

  it('知识在没有载体与档案时失传', () => {
    const world = newWorld();
    const item = world.knowledge[0];
    item.carriers = [];
    run(world, 1);
    expect(item.status).toBe('lost');
  });
});

/** 随机尝试各种命令，验证任何被接受的命令都不会破坏不变量。 */
function randomCommand(world: World, pick: (bound: number) => number): Command {
  const any = <T>(items: readonly T[]): T => items[pick(items.length)];
  const person = (): number => pick(world.people.length);
  const nearby = (): number => (world.player.id === null ? person() : any([...locals(world).map((item) => item.id), person()]));
  const place = (): string => any(world.settlements).id;
  const province = (): string => any(content.provinces).id;
  const list: (() => Command)[] = [
    () => ({ type: 'train', skill: any(SKILLS), months: 1 + pick(6), intense: pick(2) === 0 }),
    () => ({ type: 'travel', to: province() }), () => ({ type: 'rest', months: 1 + pick(3) }),
    () => ({ type: 'teach', student: nearby(), skill: any(SKILLS) }), () => ({ type: 'requestLesson', teacher: nearby(), skill: any(SKILLS) }),
    () => ({ type: 'cancelActivity' }), () => ({ type: 'spendTime', target: nearby() }), () => ({ type: 'proposePartner', target: nearby() }), () => ({ type: 'endPartner' }),
    () => ({ type: 'setWilling', willing: pick(2) === 0 }), () => ({ type: 'acceptContract', contract: world.contracts.length === 0 ? 'o0' : any(world.contracts).id }),
    () => ({ type: 'pursueContract' }), () => ({ type: 'abandonContract' }),
    () => ({ type: 'createContract', settlement: place(), goal: { kind: 'deliver', resource: 'food', quantity: 6, from: place() }, reward: 2, months: 6 }),
    () => { const offers = errandOffers(new Sim(world, content), any(world.settlements)); const goal = offers.length === 0 ? { kind: 'errand' as const, errand: 'none', province: province() } : any(offers).goal; return { type: 'createContract', settlement: place(), goal, reward: 1 + pick(8), months: 4 + pick(16) }; },
    () => { const at = place(); const offers = postings(new Sim(world, content), world.settlements.find((item) => item.id === at)!); return { type: 'createContract', settlement: at, goal: offers.length === 0 ? { kind: 'capture', person: person(), seen: 'p1' } : any(offers).goal, reward: 3 + pick(6), months: 4 + pick(16) } as Command; },
    () => ({ type: 'transfer', from: place(), to: place(), resource: any(['food', 'materials', 'coins'] as const), amount: 1 + pick(10) }),
    () => ({ type: 'delegate', to: person(), settlement: place(), permissions: ['spend', 'contract', 'command'], months: 12 }), () => ({ type: 'resign' }),
    () => ({ type: 'takeRole', institution: world.institutions.length === 0 ? 'i0' : any(world.institutions).id, slot: pick(2) }),
    () => ({ type: 'fight', mode: any(['sparring', 'hostile'] as const), objective: any(['defeat', 'escape', 'capture'] as const), allies: pick(3) === 0 ? [nearby()] : [], enemies: pick(3) === 0 ? [nearby(), nearby()] : [nearby()] }),
    () => ({ type: 'escape' }), () => ({ type: 'release', captive: nearby() }), () => ({ type: 'treat', patient: nearby(), target: any(['fever', 'frailty', 'trauma', 'channel', `injury:${any(AREAS)}`] as const) }),
    () => ({ type: 'qualify', career: any(CAREERS) }), () => ({ type: 'foundVillage', parent: place(), province: province(), governor: person() }),
    () => ({ type: 'foundInstitution', settlement: place(), blueprint: any(content.blueprints).id }),
    () => ({ type: 'research', institution: world.institutions.length === 0 ? 'i0' : any(world.institutions).id, knowledge: any(content.knowledge).id }),
    () => ({ type: 'declareWar', target: any(world.nations).id }), () => ({ type: 'proposePeace' }),
    () => ({ type: 'proposeAlliance', target: any(world.nations).id }), () => ({ type: 'breakAlliance' }),
    () => ({ type: 'explore', ruin: any(world.ruins).id, bold: pick(2) === 0 }), () => ({ type: 'confront', creature: any(world.creatures).id, slay: pick(2) === 0 }),
    () => ({ type: 'offerPact', kind: any(content.pacts).id, patron: any([...world.creatures, ...world.ruins, ...world.realms]).id, settlement: place() }), () => ({ type: 'breakPact' }), () => ({ type: 'studyScroll' }), () => ({ type: 'offering', patron: any([...world.creatures, ...world.ruins, ...world.realms]).id }),
    () => ({ type: 'giveArtifact', artifact: any(world.artifacts).id, to: nearby() }), () => ({ type: 'enterRealm', realm: any(world.realms).id }), () => ({ type: 'leaveRealm' }),
    () => ({ type: 'retire', successor: pick(4) === 0 ? null : person() }), () => ({ type: 'assist', policy: { ...DEFAULT_ASSIST, enabled: pick(2) === 0, allowTravel: true } }),
    () => ({ type: 'sandbox', lifespanBP: 5000 + pick(15001), manualBirth: pick(2) === 0 }), () => ({ type: 'sandboxBirth', parents: [person(), person()] }),
    () => ({ type: 'selectStart', person: person() }), () => ({ type: 'observe' }),
  ];
  return any(list)();
}

describe('随机命令', () => {
  const covered = new Set<string>();
  it.each(['f1', 'f2', 'f3', 'f4', 'f5'])('种子 %s：任意命令序列都保持不变量，且检查与执行一致', (seed) => {
    let world = newWorld(seed);
    const counters: Record<string, number> = {};
    const pick = (bound: number): number => draw(seed, counters, 'fuzz', bound);
    const accepted = new Set<string>();
    for (let i = 0; i < 500; i += 1) {
      // 观察者无事可做：重新交给一位在世者，避免测试空转。
      if (world.player.id === null) world.player.id = world.people.find((person) => person.died === null && person.loc.startsWith('p'))!.id;
      // 给主角一些资本，让更多命令走到成功分支。
      if (i % 50 === 0 && world.player.id !== null) {
        const me = player(world);
        world.offices.forEach((office) => { if (office.holder === me.id) office.holder = null; });
        if (me.captive === null && me.loc.startsWith('p')) world.offices[pick(world.offices.length)].holder = me.id;
        Object.assign(me, { energy: 1000 });
      }
      const command = randomCommand(world, pick);
      const wanted = check(world, content, command);
      const result = execute(world, content, command);
      expect(result.ok ? null : result.code).toBe(wanted);
      if (!result.ok) expect(REASONS).toHaveProperty(result.code);
      else {
        world = result.world;
        accepted.add(command.type);
      }
      if (i % 4 === 3) advanceMonth(world, content);
      expect(problems(world, content), `${i} ${JSON.stringify(command)}`).toEqual([]);
    }
    accepted.forEach((type) => covered.add(type));
    expect(accepted.size).toBeGreaterThan(8);
  });
  // 单个种子走到哪里会随内容增减而晃动，合起来看才说明问题。
  it('五个种子合起来，走到了大多数命令的成功分支', () => { expect(covered.size).toBeGreaterThan(22); });
});

it('源码中的每个拒绝码都有中文说明', () => {
  const files = ['src/engine/commands.ts', ...readdirSync('src/engine/systems').map((name) => `src/engine/systems/${name}`)];
  const codes = new Set(files.flatMap((file) => readFileSync(file, 'utf8').match(/'[A-Z]+(?:_[A-Z]+)+'/g) ?? []).map((code) => code.slice(1, -1)));
  expect([...codes].filter((code) => !(code in REASONS))).toEqual([]);
});

it('一国之主死去时王位立即空出，世界仍然一致', () => {
  const world = newWorld('ruler');
  const ruler = world.people[world.nations.find((nation) => nation.ruler !== null && nation.ruler !== world.player.id)!.ruler!];
  resolveDeaths(new Sim(world, content), [{ person: ruler, cause: 'combat' }]);
  expect(world.nations.some((nation) => nation.ruler === ruler.id)).toBe(false);
  expect(problems(world, content)).toEqual([]);
});
