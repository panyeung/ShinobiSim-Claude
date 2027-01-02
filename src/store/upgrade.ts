import { BASE } from '../engine/content';
import { placeIds } from '../engine/additions';
import { draw } from '../engine/rng';
import { emptyArms, emptyGear, startingKit } from '../engine/systems/gear';
import { settleChakra } from '../engine/systems/chakra';
import { bornNatures, terrainNature } from '../engine/systems/nature';
import { customsFor } from '../engine/systems/customs';
import { ADDITION_DATA } from '../content/additions';
import { BLOODS, ENGINE_LINE, ENGINE_VERSION, SKILLS, type Blood, type ChakraTrait, type Crossroad, type LifeMark, type Person, type World } from '../engine/types';

import { seedRanks, settleDeeds } from '../engine/systems/ninja';
import { settleBody, TALENTS } from '../engine/systems/talent';
import { BLOOD_RATE } from '../engine/systems/blood';
import { seatElders } from '../engine/systems/clan';
import { seatEstates } from '../engine/systems/estate';
import { TREASURY } from '../engine/systems/treasury';
import { seedGoods, seedHerbs } from '../engine/systems/supply';
import { initBeasts } from '../engine/systems/tailed';
import { initSummons } from '../engine/systems/summons';
import { spyState } from '../engine/systems/espionage';
import { initWays } from '../engine/systems/ways';
import { initBlades } from '../engine/systems/blades';
import { initEyes } from '../engine/systems/eyes';
import { bornSpan, graced } from '../engine/systems/lifespan';
import { withProjectInstances } from '../engine/systems/projects';
import { legacyProjectsFileValid, legacyProjectsValid } from './schema';
import { clamp } from '../engine/util';

export const OLD = ['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.5.0', '1.6.0', '1.7.0', '1.8.0', '1.9.0', '1.10.0', '1.11.0', '1.12.0', '1.13.0', '1.14.0', '1.15.0', '1.16.0', '1.17.0', '1.18.0', '1.19.0', '1.20.0', '1.21.0', '1.22.0', '1.23.0', '1.24.0', '1.25.0', '1.26.0', '1.27.0', '1.28.0', '1.29.0', '1.30.0', '1.31.0', '1.32.0', '1.32.1', '1.33.0', '1.34.0', '1.35.0', '1.36.0', '1.37.0', '1.38.0', '1.39.0', '1.40.0', '1.41.0', '1.42.0', '1.43.0', '1.44.0', '1.45.0', '1.46.0', '1.47.0', '1.48.0', '1.49.0', '1.50.0', '1.51.0', '1.52.0', '1.53.0', '1.54.0', '1.55.0', '1.56.0', '1.57.0', '1.58.0', '1.59.0', '1.60.0', '1.61.0', '1.62.0', '1.63.0', '1.64.0', '1.65.0', '1.66.0', '1.67.0', '1.68.0', '1.69.0', '1.70.0', '1.71.0', '1.72.0', '1.73.0', '1.74.0', '1.75.0', '1.76.0', '1.77.0', '1.78.0', '1.79.0', '1.80.0', '1.81.0', '1.82.0', '1.83.0', '1.84.0', '1.85.0', '1.86.0', '1.87.0', '1.88.0', '1.89.0', '1.90.0', '1.91.0', '1.92.0', '1.93.0', '1.94.0', '1.95.0', '1.96.0', '1.97.0', '1.98.0', '1.99.0', '1.100.0', '1.101.0', '1.102.0', '1.103.0', '1.104.0'];
/** 1.13.0 起写下的世界带本线标记；在那之前的两条线格式相同。 */
const UNMARKED = OLD.slice(0, OLD.indexOf('1.13.0'));

/**
 * 1.13.0 起两条开发线各自升版本号，同号的格式并不相同。没有本线标记的新版本世界一律不认，
 * 包括 OLD 里 1.13.0 及以后的号。
 */
export function otherLine(world: unknown): boolean {
  const item = world as { engine?: unknown; line?: unknown } | null;
  return typeof item?.engine === 'string' && !UNMARKED.includes(item.engine) && item.line !== ENGINE_LINE;
}

/** 1.104.0 及以前的旧档不该有交接数组；带这种数组的旧档直接拒收，不当作有效旧档升级。 */
export function legacyHandover(world: unknown): boolean {
  const item = world as { engine?: unknown; projects?: unknown } | null;
  if (typeof item?.engine !== 'string' || !OLD.includes(item.engine)) return false;
  const projects = item.projects;
  if (projects === null || typeof projects !== 'object') return false;
  return Object.prototype.hasOwnProperty.call(projects, 'pending') || Object.prototype.hasOwnProperty.call(projects, 'sealed');
}

/**
 * 旧档的项目记录必须严格符合 1.104.0 的旧形状；形状不对就是损坏，不进入迁移，也不清洗坏字段。
 * 只对 OLD 里的引擎版本生效，新格式的 projects 由 worldSchema 校验。
 * 本地分支、恢复点与升级链只用 A（无文件数组长度上限），不把旧引擎写出的合法状态误判为损坏。
 */
export function legacyProjectsInvalid(world: unknown): boolean {
  const item = world as { engine?: unknown; projects?: unknown } | null;
  if (typeof item?.engine !== 'string' || !OLD.includes(item.engine)) return false;
  return item.projects !== undefined && !legacyProjectsValid(item.projects);
}

/** 外部文件的旧档项目记录守卫：严格形状之外还要守住 1.104.0 的数组限额（B）。 */
export function legacyProjectsFileInvalid(world: unknown): boolean {
  const item = world as { engine?: unknown; projects?: unknown } | null;
  if (typeof item?.engine !== 'string' || !OLD.includes(item.engine)) return false;
  return item.projects !== undefined && !legacyProjectsFileValid(item.projects);
}

/** 旧存档的人物补上查克拉。只由种子与人物编号决定，同一份存档每次补出来都一样。 */
function withChakra(seed: string, people: Person[]): Person[] {
  const done: Person[] = [];
  for (const old of people) {
    const counters: Record<string, number> = {};
    const roll = (bound: number): number => draw(seed, counters, `chakra-upgrade:${old.id}`, bound);
    const parents = old.parents.map((id) => done[id]).filter((item) => item !== undefined);
    const gene = (trait: ChakraTrait): [number, number] => {
      const slot = (parent: Person | undefined): number => (parent === undefined ? 3000 + roll(4001) : parent.genes[trait][roll(2)]);
      return [slot(parents[0]), slot(parents[1] ?? parents[0])];
    };
    // 只补缺少的字段：已经有查克拉的人原样保留。
    if (typeof old.volume === 'number') {
      done[old.id] = old;
      continue;
    }
    const person: Person = { ...old, genes: { ...old.genes, volume: gene('volume'), control: gene('control') }, volume: 0, control: 0, chakra: 0 };
    settleChakra(person);
    if (person.died !== null) person.chakra = 0;
    done[person.id] = person;
  }
  return done;
}

/** 旧存档的人物补上属性。同样只由种子与人物编号决定；出生地没有记下，按现在住的地方算。 */
function withNatures(seed: string, people: Person[]): Person[] {
  const places = [...BASE.provinces, ...ADDITION_DATA.places.map((item) => ({ id: placeIds(item.id).province, terrain: item.terrain }))];
  const done: Person[] = [];
  for (const old of people) {
    const counters: Record<string, number> = {};
    const parents = old.parents.map((id) => done[id]).filter((item) => item !== undefined);
    const place = terrainNature(places.find((item) => item.id === old.loc)?.terrain ?? '');
    done[old.id] = Array.isArray(old.natures) ? old : { ...old, natures: bornNatures((bound) => draw(seed, counters, `nature-upgrade:${old.id}`, bound), parents, place) };
  }
  return done;
}

/** 旧存档的国家按国都地形补上规矩。 */
function withCustoms(old: Partial<World>, month: number): World['nations'] {
  const places = [...BASE.provinces, ...ADDITION_DATA.places.map((item) => ({ id: placeIds(item.id).province, terrain: item.terrain }))];
  return (old.nations ?? []).map((nation) => {
    const fresh = customsFor({ provinces: places as typeof BASE.provinces }, old.settlements?.find((item) => item.id === nation.capital)?.province ?? '', month);
    if (nation.customs === undefined) return { ...nation, customs: fresh };
    // 有规矩而没有对外来人这一条的，按地形补上，别的不动。
    return nation.customs.outsiders === undefined ? { ...nation, customs: { ...nation.customs, outsiders: fresh.outsiders } } : nation;
  });
}

/** 旧存档的人物按现在所在的省定归属。 */
function withHomes(old: Partial<World>, people: Person[]): Person[] {
  const local = (province: string): string | null => {
    const [town] = (old.settlements ?? []).filter((item) => item.province === province).sort((a, b) => b.population - a.population || (a.id < b.id ? -1 : 1));
    return (old.nations ?? []).find((nation) => nation.members.includes(town?.id ?? ''))?.id ?? null;
  };
  return people.map((person) => (person.nation !== undefined ? person : { ...person, nation: local(person.loc) }));
}

/**
 * 旧引擎写下的世界补上空白的初值即可继续，过去的历史不变。
 * 1.0.0 没有名声与人生事件；1.3.0 及以前都没有连环故事；1.4.0 及以前没有记下谁退隐过；
 * 1.8.0 及以前没有记下往事说的是哪一招、哪只异兽；1.9.0 及以前没有列出能办哪些制度，都是自带的六种；1.10.0 及以前没有列出有哪些省，都是自带的八省；1.11.0 及以前没有列出有哪些契约与觉醒之路；1.14.0 及以前不能交代后事。1.15.0 及以前国主就是掌国家族的族长，现任原样保留。1.17.0 及以前高级招式练到门槛就会，已经会的照旧。1.19.0 以前没有盟约。1.16.0 及以前家族不能分家。1.21.0 及以前不能自荐主事。1.22.0 及以前没有说媒。1.25.0 及以前没有族议。1.27.0 以前没有童年事件。1.28.0 及以前俘虏只能逃或放；看守走开时俘虏留在原地，下个月起跟上。1.30.0 以前战争没有战意和军令。1.30.0 及以前没有武器装备，成年的习武之人按本领配上。1.32.0 及以前说媒要现钱。1.33.0 以前没有组合忍术。1.33.0 及以前没有自费钻研。1.34.0 及以前只有一个总资质，属性一生不变，没有忍者等级。1.36.0 及以前不能打造装备。1.37.0 及以前路上没有见闻。1.40.0 及以前没有血继，按种子给两家在世的人补上。1.43.0 及以前各国没有自己的规矩。1.45.0 及以前人物没有归属。1.46.0 及以前没有叛忍榜。
 * 1.50.0 及以前没有对外来人的规矩。
 * 1.52.0 及以前没有忍校，给每国国都补一所。
 * 1.67.0 及以前没有地下组织和黑市，下个月起出现。
 * 1.69.0 及以前没有排行榜，下一次逢年结榜时出现。
 * 1.71.0 及以前组织没有入伙和官府往来，旧组织照旧运转。
 * 1.85.0 及以前没有为名次的比试。1.88.0 及以前没有家族榜和忍村榜，下一次结榜时出现。
 * 1.104.0 及以前的长期项目没有实例号、原主、原址、已付费用与交接序号，按原列表顺序补齐，缺址留空。
 * 其余版本只是少几类内容与条件，格式不变。
 * 只补缺少的字段，不改动其他内容；认不出的数据原样返回，由后面的格式检查拒绝。
 */
/** 旧的总资质换成七项技能天赋：按资质定档，各项上下浮动一档。只由种子与人物编号决定。 */
function withTalent(world: World, people: (Person & { aptitude?: number; genes: Person['genes'] & { aptitude?: unknown } })[]): Person[] {
  const fresh = people.some((person) => person.talent === undefined);
  const next = people.map((old) => {
    if (old.talent !== undefined) return old;
    const counters: Record<string, number> = {};
    const { aptitude = 10000, genes, ...rest } = old;
    const base = APTITUDE_FROM.filter((from) => aptitude >= from).length;
    const talent = Object.fromEntries(SKILLS.map((skill) => [skill, clamp(base + [-1, 0, 0, 1][draw(world.seed, counters, `talent-upgrade:${old.id}`, 4)], 0, TALENTS.length - 1)])) as Person['talent'];
    const { aptitude: _gone, ...kept } = genes;
    const person: Person = { ...rest, talent, genes: kept, attr: { ...rest.attr }, ninja: 0, deeds: 0 };
    const age = (person.died ?? world.month) - person.born;
    // 成年人的当前属性保持原值；没长成的按年纪折算。
    if (age < 192) settleBody(person, age);
    settleDeeds(person, age);
    return person;
  });
  if (fresh) seedRanks(next.filter((person) => person.died === null), (person) => world.month - person.born);
  return next;
}
/** 旧存档的人补上寿元：只由种子与人物编号决定。在世的人至少还有几年好活，不追记过去的折损。 */
function withSpan(seed: string, month: number, people: Person[]): Person[] {
  const done: Person[] = [];
  for (const old of people) {
    if (old.span !== undefined) {
      done[old.id] = old;
      continue;
    }
    const counters: Record<string, number> = {};
    const roll = (bound: number): number => draw(seed, counters, `span-upgrade:${old.id}`, bound);
    const parents = old.parents.map((id) => done[id]).filter((item) => item !== undefined);
    const born = bornSpan(roll, parents.map((parent) => parent.span.born), old);
    const age = (old.died ?? month) - old.born;
    done[old.id] = { ...old, span: { born: old.died === null ? graced(roll, born, age) : Math.max(born, age) } };
  }
  return done;
}

/** 旧资质到 D、C、B、A、S、SS、SSS 各档的起点。 */
const APTITUDE_FROM = [7000, 8200, 9400, 10600, 11800, 13000, 14000];

/** 旧存档没有血继：两个家族里子女最多的在世成人各带一脉，子女按承继的机会跟着带。只由种子决定。 */
function withBlood(seed: string, people: Person[]): { people: Person[]; bloods: Blood[] } {
  if (people.every((person) => person.blood !== undefined)) return { people, bloods: BLOODS.filter((blood) => people.some((person) => person.died === null && person.blood === blood)) };
  const counters: Record<string, number> = {};
  const roll = (bound: number): number => draw(seed, counters, 'blood-upgrade', bound);
  const next = people.map((person): Person => ({ ...person, blood: null, fused: null, omen: 0, unveiled: false }));
  const living = next.filter((person) => person.died === null);
  const kids = (id: number): Person[] => living.filter((person) => person.parents.includes(id));
  const clans = [...new Set(living.map((person) => person.clan).filter((clan): clan is string => clan !== null))].sort();
  const lines: Blood[] = [...BLOODS];
  for (let house = 0; house < 2 && clans.length > 0; house += 1) {
    const [clan] = clans.splice(roll(clans.length), 1);
    const [blood] = lines.splice(roll(lines.length), 1);
    const head = living.filter((person) => person.clan === clan && person.blood === null).sort((a, b) => kids(b.id).length - kids(a.id).length || a.id - b.id)[0];
    if (head === undefined) continue;
    head.blood = blood;
    for (const child of kids(head.id)) if (roll(100) < BLOOD_RATE.one) child.blood = blood;
  }
  return { people: next, bloods: BLOODS.filter((blood) => living.some((person) => person.blood === blood)) };
}

export function upgrade(world: World): World {
  const old = world as Partial<World> | null;
  if (old === null || typeof old !== 'object' || !Array.isArray(old.people)) return world;
  const since = OLD.indexOf(old.engine ?? '');
  if (since < 0 || otherLine(world)) return world;
  if (legacyHandover(world)) return world;
  if (legacyProjectsInvalid(world)) return world;
  const before = (engine: string): boolean => since < OLD.indexOf(engine);
  const about = <T extends LifeMark | Crossroad>(list: T[] | undefined): T[] => (before('1.9.0') && Array.isArray(list) ? list.map((item) => ({ ...item, about: null })) : list!);
  const people = old.people.map((person) => (before('1.1.0') ? { ...person, renown: 0, life: [] } : { ...person, life: about(person.life) }));
  // 1.101.0 之前没有寻医计划。不从正在进行的普通旅行反推意图。
  if (before('1.101.0')) for (const person of people) delete person.seekPlan;
  // 1.103.0 之前没有亲手转述的回执。旧档原本不该有，也不从别处补写。
  if (since <= OLD.indexOf('1.102.0')) for (const person of people) delete person.relayReceipts;
  const upgraded: World = {
    ...world, engine: ENGINE_VERSION, line: ENGINE_LINE, ...(before('1.12.0') ? { vows: BASE.pacts.map((item) => item.id), paths: BASE.paths.map((item) => item.id) } : {}),
    ...(before('1.11.0') ? { provinces: BASE.provinces.map((item) => item.id) } : {}),
    ...(before('1.10.0') ? { blueprints: BASE.blueprints.map((item) => item.id) } : {}),
    ...(old.projects === undefined || old.projects === null || typeof old.projects !== 'object' ? {} : { projects: withProjectInstances(old.projects, old.player?.id ?? null, legacyProjectsValid) }),
    distrust: old.distrust ?? [], parley: old.parley ?? {},
    grudges: old.grudges ?? [],
    spoils: old.spoils ?? [],
    player: { ...world.player, loot: world.player.loot ?? { gear: false, coins: false, artifacts: false }, ...(before('1.5.0') ? { former: [] } : {}), ...(before('1.15.0') ? { heir: null, will: null, charge: null } : {}), match: world.player.match ?? null },
    ...(before('1.4.0') ? { story: null, told: [] } : {}),
    ...(old.alliances === undefined ? { alliances: [] } : {}),
    crossroads: before('1.1.0') ? [] : about(old.crossroads),
    branches: old.branches ?? [],
    council: old.council ?? { motion: null, after: 0 },
    clans: (old.clans ?? []).map((clan) => ({ ...clan, calm: clan.calm ?? 0 })),
    bidCooldown: old.bidCooldown ?? {},
    money: old.money ?? { in: TREASURY.seed * (old.nations ?? []).filter((nation) => nation.purse === undefined).length, out: 0 },
    nations: withCustoms(old, world.month).map((nation) => ({ ...nation, purse: nation.purse ?? { coins: TREASURY.seed }, tax: nation.tax ?? 'mid' })),
    rogues: old.rogues ?? [],
    hospitals: old.hospitals ?? (old.nations ?? []).map((nation) => ({ settlement: nation.capital, staff: [] })),
    schools: old.schools ?? (old.nations ?? []).map((nation) => ({ settlement: nation.capital, major: 'taijutsu' as const, teachers: [] })),
    people: withTalent(world, withNatures(world.seed, withChakra(world.seed, people)).map((person) => {
      if (person.gear !== undefined) return { ...person, branch: person.branch ?? null, arms: { ...emptyArms(), ...person.arms } };
      const armed: Person = { ...person, branch: person.branch ?? null, gear: emptyGear(), arms: emptyArms() };
      if (armed.died === null) startingKit(armed, world.month - armed.born);
      return armed;
    })),
  };
  const blood = withBlood(world.seed, upgraded.people);
  const done: World = { ...upgraded, people: withSpan(world.seed, world.month, withHomes(old, blood.people)), bloods: blood.bloods };
  if (done.beasts === undefined && done.provinces.some((id) => BASE.provinces.some((item) => item.id === id))) {
    // 名单与锁灵印是改在原对象上的，先复制一份人物。
    done.people = done.people.map((person) => ({ ...person, techniques: [...person.techniques] }));
    const counters: Record<string, number> = {};
    initBeasts(done, (bound) => draw(world.seed, counters, 'tailed-upgrade', bound));
  }
  if (since <= OLD.indexOf('1.94.0') && done.people.every((person) => person.summon === undefined)) {
    done.people = done.people.map((person) => ({ ...person }));
    const counters: Record<string, number> = {};
    initSummons(done, (bound) => draw(world.seed, counters, 'summon-upgrade', bound));
  }
  if (since <= OLD.indexOf('1.95.0') && done.people.every((person) => person.eye === undefined)) {
    done.people = done.people.map((person) => ({ ...person }));
    const counters: Record<string, number> = {};
    initEyes(done, (bound) => draw(world.seed, counters, 'eye-upgrade', bound));
  }
  if (since <= OLD.indexOf('1.96.0') && done.people.every((person) => person.way === undefined) && done.blades === undefined) {
    done.people = done.people.map((person) => ({ ...person }));
    const counters: Record<string, number> = {};
    initWays(done, (bound) => draw(world.seed, counters, 'way-upgrade', bound));
    initBlades(done, (bound) => draw(world.seed, counters, 'blade-upgrade', bound));
  }
  // 1.97.0 及以前没有谍报账本。
  if (done.spying === undefined) spyState(done);
  // 现任族长保留，长老按忍阶、名声和年资补上。
  done.clans = done.clans.map((clan) => ({ ...clan }));
  seatElders(done);
  seatEstates(done.clans);
  if (before('1.59.0')) {
    done.settlements = done.settlements.map((town) => ({ ...town }));
    seedGoods(done.settlements);
  }
  if (done.settlements.every((town) => town.goods?.herbWound === undefined) && done.people.every((person) => person.goods?.herbWound === undefined)) {
    done.settlements = done.settlements.map((town) => ({ ...town }));
    seedHerbs(done.settlements);
  }
  return done;
}
