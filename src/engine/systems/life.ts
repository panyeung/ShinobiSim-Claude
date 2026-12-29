import { SKILLS, type Axis, type Crossroad, type GameEvent, type GearId, type LifeMark, type Person, type Skill } from '../types';
import { LIFE, lifeDef, lifeOption, mourning, MAX_MARKS, type Cast, type LifeDef, type LifeEffects, type LifeOption, type Occasion } from '../life';
import { seasonOf } from './errands';
import { ADULT, inRealm, MARRIAGE_AGE, present, traveling, vitalityCap, type Sim } from '../sim';
import { clamp } from '../util';
import { abandonActivity } from './combat';
import { contractOf } from './contracts';
import { learn } from './beliefs';
import { GEAR } from './gear';
import { childrenOf, closeKin, formCouple, partnerOf, RELATION_START } from './family';
import { holds } from './rules';
import { grantArtifact, heldBy } from './supernatural';
import { bodyReady } from './grade';
import { shiftBond } from './summons';
import { shiftWear } from './eyes';
import { train as trainWay } from './ways';
import { shiftHeat, shiftSuspicion } from './espionage';
import { shiftProgress } from './projects';
import { memberOf, shiftExposure as shiftAnbuExposure } from './anbu';
import { rootOf, shiftExposure as shiftRootExposure } from './root';
import { shiftFund } from './underground';
import { hostedBy, TAILED } from './tailed';

/** 受控角色考虑的时间；过期后按性格自己决定。 */
export const LIFE_MONTHS = 3;
const GAP = 6;
const STAGE_BP = 800;
const VISIT_BP = 1500;
/** 赶路时每个月遇到途中见闻的可能。 */
export const ROAD_BP = 4000;
/** 这么多个月以上算长途，一趟可以遇到两件。 */
export const LONG_TRIP = 3;
/** 童年事件至少隔这么多月；成年礼之后就不再有。 */
export const CHILD_GAP = 6;
const CHILD_END = ADULT + 12;
/** 不到这个年纪不独自出远门。 */
export const ROAM_AGE = 144;

export const topSkill = (person: Person): Skill => SKILLS.reduce((a, b) => (person.skills[b] > person.skills[a] ? b : a));
const town = (sim: Sim, person: Person) => sim.mainSettlement(person.loc);

// ---------- 效果 ----------

/** 招式、文物与消息此刻能不能给；返回拒绝码。 */
export function givingProblem(sim: Sim, { learn: technique, artifact, news }: LifeEffects, person: Person): string | null {
  if (technique !== undefined && person.techniques.includes(technique)) return 'TECHNIQUE_KNOWN';
  if (technique !== undefined && !bodyReady(person, sim.c.techniques.find((item) => item.id === technique)!)) return 'TECHNIQUE_REQUIREMENTS';
  if (artifact !== undefined) {
    if (sim.w.artifacts.some((item) => item.id === artifact)) return 'ARTIFACT_TAKEN';
    if (heldBy(sim, person.id).length >= 3) return 'ARTIFACT_HOLDER_CAP';
  }
  return news !== undefined && !sim.w.ruins.some((item) => item.id === news) ? 'RUIN_ABSENT' : null;
}

/** 选项此刻能否执行；返回拒绝码。 */
export function lifeProblem(sim: Sim, option: Pick<LifeOption, 'effects'>, person: Person, other: Person | null = null): string | null {
  const { effects } = option;
  if (effects.detour === true && person.activity?.kind !== 'travel') return 'NOT_TRAVELING';
  if (effects.wed === true && (other === null || partnerOf(sim, person.id) !== null || partnerOf(sim, other.id) !== null)) return 'ALREADY_PARTNERED';
  if (person.energy < (effects.energy ?? 0)) return 'INSUFFICIENT_ENERGY';
  if (effects.coins !== undefined) {
    if (effects.coins.with === 'town' && town(sim, person) === undefined) return 'NO_TOWN';
    if (person.coins < effects.coins.pay) return 'INSUFFICIENT_COINS';
  }
  if (effects.mourn !== undefined) {
    if (person.captive !== null) return 'CAPTIVE';
    if (inRealm(person)) return 'IN_REALM';
  }
  return givingProblem(sim, effects, person);
}

/** 性情越极端越难再往那边走，免得几次选择就把人推到尽头。 */
function sway(sim: Sim, person: Person, change: Partial<Record<Axis, number>>): void {
  const eased = (Object.entries(change) as [Axis, number][]).map(([axis, value]) => {
    const room = value > 0 ? 10000 - person.temper[axis] : person.temper[axis];
    return [axis, Math.trunc((value * Math.min(5000, room)) / 5000)] as const;
  });
  sim.shape(person, Object.fromEntries(eased));
}

export function applyEffects(sim: Sim, effects: LifeEffects, person: Person, other: Person | null): void {
  const alive = other !== null && other.died === null ? other : null;
  if (effects.temper !== undefined) sway(sim, person, effects.temper);
  if (effects.renown !== undefined) sim.fame(person, effects.renown);
  if (effects.energy !== undefined) person.energy = Math.max(0, person.energy - effects.energy);
  if (effects.hurt !== undefined) sim.hurt(person, effects.hurt);
  if (effects.heal !== undefined) person.vitality = clamp(person.vitality + effects.heal, 1, vitalityCap(person));
  if (effects.stress !== undefined) sim.strain(person, effects.stress);
  if (effects.xp !== undefined) {
    const { skill, amount } = effects.xp;
    sim.addXp(person, skill === 'best' ? topSkill(person) : skill === 'theirs' ? topSkill(other ?? person) : skill, amount);
  }
  if (effects.coins !== undefined) {
    const purse = effects.coins.with === 'town' ? town(sim, person)?.stock : alive ?? undefined;
    if (purse !== undefined) {
      const paid = effects.coins.pay >= 0 ? Math.min(person.coins, effects.coins.pay) : -Math.min(purse.coins, -effects.coins.pay);
      person.coins -= paid;
      purse.coins += paid;
    }
  }
  if (effects.detour === true && person.activity?.kind === 'travel') {
    person.activity.left += 1;
    person.activity.legLeft += 1;
    person.activity.total += 1;
  }
  if (effects.mourn !== undefined) {
    abandonActivity(sim, person);
    person.activity = { kind: 'rest', left: effects.mourn, total: effects.mourn };
  }
  if (effects.reconcile === true) {
    for (const [key, relation] of Object.entries(sim.w.relations)) {
      if (relation.rivalry > 0 && key.split('>').includes(String(person.id))) relation.rivalry = Math.floor(relation.rivalry / 2);
    }
  }
  if (effects.learn !== undefined && !person.techniques.includes(effects.learn) && givingProblem(sim, { learn: effects.learn }, person) === null) {
    person.techniques.push(effects.learn);
    sim.emit('technique_learned', alive === null ? [person.id] : [person.id, alive.id], { technique: effects.learn, from: alive?.id ?? null }, 2);
  }
  if (effects.artifact !== undefined && givingProblem(sim, { artifact: effects.artifact }, person) === null) grantArtifact(sim, effects.artifact, person, 'gifted', { kind: 'none' }, 'given');
  // 这些后果只改对应的系统；回响时人已经不在那个系统里，就略过。
  if (effects.kin !== undefined) shiftBond(person, effects.kin);
  if (effects.sight !== undefined) shiftWear(sim, person, effects.sight);
  if (effects.mastery !== undefined && person.way !== undefined) trainWay(sim, person, effects.mastery);
  if (effects.heat !== undefined) shiftHeat(sim, person, effects.heat);
  if (effects.suspicion !== undefined) shiftSuspicion(sim, person, effects.suspicion);
  if (effects.tame !== undefined) {
    const beast = hostedBy(sim, person.id);
    if (beast !== undefined) beast.tame = clamp(beast.tame + effects.tame, 0, TAILED.tameMax);
  }
  if (effects.progress !== undefined) shiftProgress(sim, person, effects.progress);
  if (effects.cover !== undefined) {
    const member = memberOf(sim, person.id);
    if (member !== undefined) shiftAnbuExposure(sim, member, effects.cover);
    const root = rootOf(sim, person.id);
    if (root !== undefined) shiftRootExposure(sim, root, effects.cover);
  }
  if (effects.fund !== undefined) shiftFund(sim, person, effects.fund);
  if (alive === null) return;
  const ruin = sim.w.ruins.find((item) => item.id === effects.news);
  if (ruin !== undefined && learn(person, { topic: 'ruin', subject: ruin.id, value: ruin.status, confidence: 8000, source: alive.id, learned: sim.w.month }) && sim.isPlayer(person)) {
    sim.emit('rumor', [person.id, alive.id], { topic: 'ruin', subject: ruin.id, value: ruin.status });
  }
  if (effects.mine !== undefined) sim.relate(person.id, alive.id, effects.mine);
  if (effects.theirs !== undefined) sim.relate(alive.id, person.id, effects.theirs);
  if (effects.otherTemper !== undefined) sway(sim, alive, effects.otherTemper);
  if (effects.teach !== undefined) sim.addXp(alive, topSkill(person), effects.teach);
  if (effects.wed === true) formCouple(sim, person, alive);
  if (effects.care !== undefined) alive.vitality = clamp(alive.vitality + effects.care, 1, vitalityCap(alive));
  if (effects.bond !== undefined) {
    const link = effects.bond === 'master' ? `${alive.id}>${person.id}` : `${person.id}>${alive.id}`;
    if (!sim.w.mentors.includes(link)) sim.w.mentors.push(link);
  }
}

// ---------- 遇到、决定 ----------

const own = (person: Person, event: string): LifeMark[] => person.life.filter((mark) => mark.event === event && mark.from === null);

/**
 * 以后还用得着的往事，记满时不能让出位置：
 * 一、还没有回响的；
 * 二、自己经历的每件事最近的一次，只要它还挡着这件事再来：一生一次的，挡到过了年纪上限为止（年纪只增不减，
 *     此后本来就不会再遇到，不必另外记下「经历过」）；可重复的，挡到隔够月数为止；
 * 三、管教每个孩子的最近一次，挡到这个孩子长大为止（见 own_child）。
 * 其余的都只是旧事：继承来而已了结的、后来又经历过的、不会再遇到的。编年史和小传另有记录，不靠它们。
 * 用得着的只会变成用不着，不会反过来，所以遇事时留好的位置，做决定时一定还在。
 */
function needed(sim: Sim, person: Person): Set<LifeMark> {
  const kept = new Set<LifeMark>();
  const seen = new Set<string>();
  const age = sim.age(person);
  for (const mark of [...person.life].reverse()) {
    if (mark.echo !== null) kept.add(mark);
    if (mark.from !== null) continue;
    const def = lifeDef(sim.c, mark.event)!;
    const blocks = !seen.has(mark.event) && age <= def.to && (def.every === null || sim.w.month - mark.month < def.every);
    const raising = mark.event === 'parent' && mark.other !== null && sim.person(mark.other).died === null && sim.age(sim.person(mark.other)) < 144;
    if (blocks || raising) kept.add(mark);
    seen.add(mark.event);
  }
  return kept;
}

/** 往事已经记满，也没有旧事可以让出位置。未决之事做完决定也要占一格，所以一并算上。 */
function full(sim: Sim, person: Person): boolean {
  const roads = sim.w.crossroads.filter((road) => road.person === person.id).length;
  return person.life.length + roads >= MAX_MARKS && needed(sim, person).size + roads >= MAX_MARKS;
}

/** 记下一件往事；记满时先忘掉最早的一件旧事。 */
function record(sim: Sim, person: Person, mark: LifeMark): void {
  if (person.life.length >= MAX_MARKS) {
    const kept = needed(sim, person);
    // 内置事件的数值改过之后，旧存档可能一件也让不出；那就放弃最早的一件，不超过上限。
    const spare = person.life.findIndex((item) => !kept.has(item) && lifeDef(sim.c, item.event)!.kind === 'road');
    person.life.splice(spare >= 0 ? spare : Math.max(0, person.life.findIndex((item) => !kept.has(item))), 1);
  }
  person.life.push(mark);
}

/** 一生一次的事是否已经历过；可重复的事是否隔得够久。 */
function due(sim: Sim, def: LifeDef, person: Person): boolean {
  const age = sim.age(person);
  if (age < def.from || age > def.to || full(sim, person)) return false;
  if (def.known !== undefined && Math.abs(person.renown) < def.known) return false;
  if (sim.w.crossroads.some((item) => item.person === person.id && item.event === def.id)) return false;
  const last = own(person, def.id).at(-1);
  if (last !== undefined && (def.every === null || sim.w.month - last.month < def.every)) return false;
  // 已经会的招式、有了主的文物，都没有可说的了。文物只有一件，留给受控角色，不让旁人在漫长的岁月里先拿走。
  if (def.options.some(({ effects }) => (effects.artifact !== undefined && !sim.isPlayer(person)) || givingProblem(sim, effects, person) !== null)) return false;
  return def.when === undefined || holds(sim, def.when, person);
}

/** 让某人面对一件事。旁人在当月的人生阶段里自己决定，受控角色有三个月时间。 */
export function meet(sim: Sim, id: string, person: Person, other: Person | null, about: string | null = null): void {
  const def = lifeDef(sim.c, id)!;
  if (person.died !== null || !due(sim, def, person)) return;
  sim.w.crossroads.push({ id: sim.nextId('h'), event: id, person: person.id, other: other?.id ?? null, about, expires: sim.w.month + LIFE_MONTHS });
}

const lucky = (sim: Sim, def: LifeDef): boolean => def.chance === undefined || sim.chance('life', def.chance);
const everything = (sim: Sim): readonly LifeDef[] => (sim.c.life.length === 0 ? LIFE : [...LIFE, ...sim.c.life]);

/** 某个时机到来：从写给它的事件里挑一件。没有合适的就什么也不发生。 */
export function occasion(sim: Sim, on: Occasion, person: Person, other: Person | null, of?: string): void {
  if (person.died !== null) return;
  const fit = everything(sim).filter((def) => def.on === on && (def.of === undefined || def.of === of) && due(sim, def, person) && lucky(sim, def));
  // 专写这一个的，比泛泛写这一类的优先。
  const exact = fit.filter((def) => def.of !== undefined);
  const open = exact.length > 0 ? exact : fit;
  if (open.length > 0) meet(sim, (open.length === 1 ? open[0] : sim.pick('life', open)).id, person, other, of);
}

/** 由编年史里刚发生的事引出的时机。已有未决之事的人不再添一件；对方已死也就无从再有牵涉。 */
export function occasions(sim: Sim, events: readonly GameEvent[]): void {
  const come = (on: Occasion, id: number | undefined, other?: number, of?: string): void => {
    if (id === undefined || sim.w.crossroads.some((road) => road.person === id && !wayside(sim, road)) || (other !== undefined && sim.person(other).died !== null)) return;
    occasion(sim, on, sim.person(id), other === undefined ? null : sim.person(other), of);
  };
  /** 探遗迹的结果写在后面的消息里，先让位给打开封印和得到文物。 */
  const later: (() => void)[] = [];
  for (const { type, who, data } of events) {
    if (type === 'couple_ended') who.forEach((id, index) => come('separated', id, who[1 - index]));
    else if (type === 'birth') who.slice(1).forEach((id) => come('new_child', id, who[0]));
    else if (type === 'teaching_finished') {
      come('taught', who[0], who[1]);
      come('graduated', who[1], who[0]);
    } else if (type === 'combat' && data.mode === 'hostile' && (data.result === 'win' || data.result === 'lose')) {
      const [ours, theirs] = data.sides as number[][];
      const [won, lost] = data.result === 'win' ? [ours, theirs] : [theirs, ours];
      come('victory', won[0], lost[0]);
      come('defeat', lost[0], won[0]);
    } else if (type === 'escape_succeeded' || type === 'captive_released') come('freed', who[0], who[1]);
    else if (type === 'illness_ended') come('recovered', who[0]);
    else if (type === 'qualified') come('qualified', who[0]);
    else if (type === 'office_filled' || type === 'office_taken') come('office', who[0]);
    else if (type === 'clan_leader') come('clan_head', who[0]);
    else if (type === 'village_founded') come('founded', who[0]);
    else if (type === 'awakening') come('awakened', who[0], undefined, String(data.path));
    else if (type === 'technique_learned') come('technique_learned', who[0], undefined, String(data.technique));
    else if (type === 'creature_encounter') come(data.outcome === 'mauled' ? 'creature_mauled' : 'creature_driven', who[0], undefined, String(data.creature));
    else if (type === 'creature_slain') come('creature_slain', who[0], undefined, String(data.creature));
    else if (type === 'pact_made') {
      if (sim.w.creatures.some((item) => item.id === data.patron)) come('creature_pact', who[0], undefined, String(data.patron));
      come('pact_made', who[0], undefined, String(data.kind));
    }
    else if (type === 'ruin_opened') come('ruin_opened', who[0], undefined, String(data.ruin));
    else if (type === 'realm_left') come('realm_left', who[0], undefined, String(data.realm));
    else if (type === 'artifact_found') come('artifact_found', who[0], undefined, String(data.artifact));
    else if (type === 'artifact_moved' && data.reason === 'recovered') come('artifact_found', who[0], undefined, String(data.artifact));
    else if (type === 'gear_bought') come('got_gear', who[0]);
    else if (type === 'gear_given') {
      come('lost_gear', who[0]);
      come('got_gear', who[1]);
    } else if (type === 'gear_sold') come('lost_gear', who[0]);
    else if (type === 'looted') {
      const items = data.items as GearId[];
      if (data.reclaimed === true) come('reclaimed', who[0], who[1]);
      else if (items.length > 0) come('got_gear', who[0]);
      if (items.some((id) => GEAR[id].kind === 'weapon')) come('disarmed', who[1], who[0]);
      else if (items.length > 0 || (data.artifacts as string[]).length > 0) come('stripped', who[1], who[0]);
    } else if (type === 'war_return') come(data.won === true ? 'battle_won' : 'battle_lost', who[0]);
    else if (type === 'nation_formed') come('independence', who[0]);
    else if (type === 'kage_named') come('became_kage', who[0]);
    else if (type === 'kage_taken') come('challenge_won', who[0], who[1]);
    else if (type === 'kage_refused') come('challenge_lost', who[0], who[1]);
    else if (type === 'promoted') come('promoted', who[0]);
    else if (type === 'ruin_explored') later.push(() => come('ruin_explored', who[0], undefined, String(data.ruin)));
    else if (type === 'summon_contract') come('summon_signed', who[0]);
    else if (type === 'summon_died') come('summon_died', who[0]);
    else if (type === 'sage_made') come('sage_made', who[0]);
    else if (type === 'eye_awakened') come('eye_awakened', who[0]);
    else if (type === 'eye_advanced') come('eye_advanced', who[0]);
    else if (type === 'graft_done' && data.eye !== undefined) come('eye_graft', who[0], who[1]);
    else if (type === 'secret_exposed') come('secret_exposed', who[0]);
    else if (type === 'way_joined') come('way_joined', who[0], who[1]);
    else if (type === 'way_rank') come('way_rank', who[0]);
    else if (type === 'blade_won' || type === 'blade_found') come('blade_got', who[0]);
    else if (type === 'blade_seized') {
      if (data.gained === true) come('blade_got', who[0]);
      come('blade_lost', who[1], who[0]);
    } else if (type === 'spy_done' || type === 'spy_escaped' || type === 'spy_aborted') come('spy_exit', who[0]);
    else if (type === 'infiltrated' && data.outcome === 'done') come('spy_exit', who[0]);
    else if (type === 'spy_blown') come('spy_blown', who[0]);
    else if (type === 'spy_caught') {
      const captor = typeof data.captor === 'number' ? data.captor : who[1];
      come('spy_caught', captor, who[0]);
    } else if (type === 'turn_accepted') come('turn_accepted', who[0], who[1]);
    else if (type === 'beast_sealed') come('beast_sealed', who[0]);
    else if (type === 'beast_rampage') come('beast_rampage', who[0]);
    else if (type === 'beast_taken') come('beast_survived', who[0]);
    else if (type === 'project_started') come('project_started', who[0]);
    else if (type === 'project_done') come('project_done', who[0]);
    else if (type === 'project_paused' || type === 'project_abandoned') come('project_stopped', who[0]);
    else if (type === 'anbu_joined') come('anbu_joined', who[0]);
    else if (type === 'root_joined' || type === 'root_founded') come('root_joined', who[0]);
    else if (type === 'anbu_mission') come('anbu_mission', who[0]);
    else if (type === 'anbu_exposed') come('cover_blown', who[0]);
    else if (type === 'root_exposed') for (const id of who) come('cover_blown', id);
    else if (type === 'gang_joined') come('gang_joined', who[0], who[1]);
    else if (type === 'gang_head' || type === 'gang_formed') come('gang_head', who[0]);
    else if (type === 'gang_crime') {
      if (who[0] !== undefined) come('gang_case', who[0]);
      for (const id of who.slice(2)) come('gang_case', id);
    } else if (type === 'gang_disbanded') for (const id of who) come('gang_disbanded', id);
    else if (type === 'gang_suppressed' && data.success === true) come('gang_disbanded', who[0]);
  }
  for (const run of later) run();
}

function leaning(person: Person, option: LifeOption): number {
  let total = 0;
  for (const [axis, weight] of Object.entries(option.lean) as [Axis, number][]) total += Math.floor(((person.temper[axis] - 5000) * weight) / 5000);
  return total;
}

function decide(sim: Sim, road: Crossroad, prehistory: boolean): void {
  const def = lifeDef(sim.c, road.event)!;
  const person = sim.person(road.person);
  const other = road.other === null ? null : sim.person(road.other);
  let pick: LifeOption | null = null;
  let top = -Infinity;
  for (const option of def.options) {
    // 终身大事不能由旁人代为决定；绕路要耽误行程，也得本人点头。
    if (option.effects.wed === true || option.effects.detour === true || lifeProblem(sim, option, person, other) !== null) continue;
    const score = leaning(person, option) + sim.int('life-choice', 600);
    if (score > top) {
      top = score;
      pick = option;
    }
  }
  // 每件事都至少有一个不需要条件的选项，由测试保证。
  if (pick === null) return;
  if (prehistory || def.cast === null || other === null || !sim.isPlayer(other)) return settle(sim, road, pick, true);
  // 旁人打定了主意，而对象是受控角色：不替玩家承受后果，改为请玩家回应。
  if (pick.quiet === true) {
    if (!pick.past.includes('{other}')) road.other = null;
    return settle(sim, road, pick, true);
  }
  sim.w.crossroads.splice(sim.w.crossroads.indexOf(road), 1);
  if (pick.reply !== undefined) meet(sim, pick.reply, other, person);
}

export function settle(sim: Sim, road: Crossroad, option: LifeOption, alone = false): void {
  const person = sim.person(road.person);
  const other = road.other === null ? null : sim.person(road.other);
  sim.w.crossroads.splice(sim.w.crossroads.indexOf(road), 1);
  applyEffects(sim, option.effects, person, other);
  record(sim, person, {
    event: road.event, option: option.id, month: sim.w.month, other: road.other, from: null, about: road.about,
    echo: option.echo === undefined ? null : sim.w.month + option.echo.after + sim.int('life-echo', option.echo.spread + 1),
  });
  const player = sim.isPlayer(person);
  const event = sim.emit('life_choice', other === null ? [person.id] : [person.id, other.id], { event: road.event, option: option.id, late: player && alone, ...(road.about === null ? {} : { about: road.about }) }, player ? 2 : 1);
  sim.remember(person, event, 5000);
}

/** 牵涉的人已经不在，这件事也就无从决定。 */
export const moot = (sim: Sim, road: Crossroad): boolean => road.other !== null && sim.person(road.other).died !== null && !mourning(sim.c, road.event);

// ---------- 回响 ----------

function echo(sim: Sim, person: Person, mark: LifeMark): void {
  const wave = lifeOption(sim.c, mark.event, mark.option)!.echo!;
  mark.echo = null;
  const other = mark.other === null || wave.aside === true ? null : sim.person(mark.other);
  const gone = other !== null && other.died !== null && !mourning(sim.c, mark.event);
  if (wave.partner === true && (other === null || partnerOf(sim, person.id) !== other.id)) return;
  // 留给后人的那一段写的是对方找上门来；对方也不在了，就没有人记得这件事了。
  if (gone && (wave.alone === undefined || mark.from !== null)) return;
  if (!gone && wave.next !== undefined) {
    if (lucky(sim, lifeDef(sim.c, wave.next)!)) meet(sim, wave.next, person, other, mark.about);
    return;
  }
  const { effects } = gone ? wave.alone! : wave;
  applyEffects(sim, effects, person, other);
  const who = [person.id, ...(other === null ? [] : [other.id]), ...(mark.from === null ? [] : [mark.from])];
  const event = sim.emit('life_echo', who, { event: mark.event, option: mark.option, other: other !== null, alone: gone, legacy: mark.from !== null, ...(mark.about === null ? {} : { about: mark.about }) }, sim.isPlayer(person) ? 2 : 1);
  sim.remember(person, event, 5000);
}

/** 去世时把还没有回响的往事交给继承人，其余就此了结。 */
export function bequeath(sim: Sim, person: Person, heir: Person | null): void {
  for (const mark of person.life) {
    if (mark.echo === null) continue;
    const wave = lifeOption(sim.c, mark.event, mark.option)!.echo!;
    if (heir !== null && wave.legacy !== undefined && mark.from === null && !full(sim, heir) && (wave.aside === true || mark.other !== heir.id)) {
      record(sim, heir, { ...mark, from: person.id });
    }
    mark.echo = null;
  }
}

// ---------- 每月 ----------

const suitable: Record<Cast, (sim: Sim, me: Person, other: Person) => boolean> = {
  child_nearby: (sim, _me, other) => sim.age(other) >= 72 && sim.age(other) < 168,
  master: (sim, me, other) => sim.age(other) >= ADULT + 48 && !me.parents.includes(other.id) && other.skills[topSkill(other)] >= 200 && other.skills[topSkill(other)] > 2 * me.skills[topSkill(other)],
  own_child: (sim, me, other) => (other.parents.includes(me.id) || other.guardians.includes(me.id)) && sim.age(other) >= 60 && sim.age(other) < 144 && !own(me, 'parent').some((mark) => mark.other === other.id),
  fallen: (sim, me, other) => sim.relation(me.id, other.id).trust < 1000 && (other.vitality < 500 || other.injuries.some((item) => item.level >= 2) || other.conditions.some((item) => item.severity >= 2)),
  enemy: (sim, me, other) => sim.age(other) >= ADULT && sim.relation(me.id, other.id).rivalry >= 1500,
  pupil: (sim, me, other) => sim.age(other) >= 120 && sim.age(other) < 240 && me.skills[topSkill(me)] >= 300 && other.skills[topSkill(me)] * 2 < me.skills[topSkill(me)] && !sim.w.mentors.includes(`${me.id}>${other.id}`),
  neighbour: (sim, _me, other) => sim.age(other) >= ADULT,
  teammate: (sim, me, other) => (sim.w.teams ?? []).some((team) => team.members.includes(me.id) && team.members.includes(other.id)),
  friend: (sim, me, other) => sim.age(other) >= ADULT && sim.relation(me.id, other.id).trust >= 500,
  parent: (_sim, me, other) => me.parents.includes(other.id) || me.guardians.includes(other.id),
  playmate: (sim, me, other) => sim.age(other) >= 60 && sim.age(other) < ADULT + 48 && Math.abs(other.born - me.born) <= 60,
  wayfarer: (sim, me, other) => sim.age(other) >= ADULT && partnerOf(sim, me.id) !== other.id && !closeKin(sim, me, other),
  successor: (sim, me, other) => sim.age(other) >= 120 && sim.age(other) < 480 && (childrenOf(sim, me.id).includes(other) || sim.w.mentors.includes(`${me.id}>${other.id}`) || (other.clan !== null && other.clan === me.clan)),
};

/** 旁人此刻能否把这件事带给受控角色：手头没有未决之事，且每一种回应都到了时候。 */
function reachable(sim: Sim, def: LifeDef, player: Person): boolean {
  const replies = def.options.flatMap((option) => option.reply ?? []);
  return replies.length > 0 && !sim.w.crossroads.some((road) => road.person === player.id) && replies.every((id) => due(sim, lifeDef(sim.c, id)!, player));
}

/** 从同省在场的人里找合适的人；关系最近的优先。 */
function castFor(sim: Sim, def: LifeDef, me: Person, prehistory: boolean): Person | null {
  return castFrom(sim, def.cast!, me, sim.living.filter((other) => other.id !== me.id && (!sim.isPlayer(other) || (!prehistory && reachable(sim, def, other))) && other.loc === me.loc && present(other)), 'life');
}

/** 按身份从一群人里选一个；连环故事也用它。 */
export function castFrom(sim: Sim, cast: Cast, me: Person, pool: readonly Person[], stream: string): Person | null {
  const found = pool.filter((other) => suitable[cast](sim, me, other));
  if (found.length === 0) return null;
  if (cast === 'child_nearby' || cast === 'playmate' || cast === 'fallen' || cast === 'neighbour' || cast === 'pupil') return sim.pick(stream, found);
  const close = (other: Person): number => {
    const relation = sim.relation(me.id, other.id);
    return cast === 'enemy' ? relation.rivalry : relation.trust + relation.affection;
  };
  return found.reduce((a, b) => (close(b) > close(a) ? b : a));
}

const childish = (sim: Sim, mark: LifeMark): boolean => lifeDef(sim.c, mark.event)?.kind === 'childhood';
/** 途中见闻：路上的小事，不挡着别的事。 */
export const wayside = (sim: Sim, item: { event: string }): boolean => lifeDef(sim.c, item.event)?.kind === 'road';

/** 受控角色赶路时偶尔遇到一件事，当月或下个月拿主意。用自己的随机流，旁人的历史不受影响。 */
export function roadMonth(sim: Sim, person: Person): void {
  const { activity } = person;
  if (activity?.kind !== 'travel' || person.captive !== null || sim.age(person) < ROAM_AGE) return;
  if (sim.w.crossroads.some((road) => road.person === person.id)) return;
  const start = sim.w.month - (activity.total - activity.left);
  if (person.life.filter((mark) => mark.month > start && wayside(sim, mark)).length >= (activity.total >= LONG_TRIP ? 2 : 1)) return;
  if (!sim.chance('road', ROAD_BP)) return;
  const ends = [activity.path[activity.leg - 1], activity.path[activity.leg]].map((id) => sim.c.provinces.find((item) => item.id === id)?.terrain);
  const season = seasonOf(sim.w.month % 12);
  const near = sim.living.filter((other) => other.id !== person.id && other.loc === person.loc && other.captive === null && !inRealm(other));
  const open: { def: LifeDef; other: Person | null }[] = [];
  for (const def of LIFE) {
    if (def.kind !== 'road' || !due(sim, def, person)) continue;
    if (def.terrain !== undefined && !def.terrain.some((item) => ends.includes(item))) continue;
    if (def.season !== undefined && !(def.season as string[]).includes(season)) continue;
    // 要从镇库里拿钱或付给镇上的，路上没有镇子时不遇。
    if (town(sim, person) === undefined && def.options.some((option) => option.effects.coins !== undefined)) continue;
    const other = def.cast === null ? null : castFrom(sim, def.cast, person, near, 'road');
    if (def.cast === null || other !== null) open.push({ def, other });
  }
  if (open.length === 0) return;
  const { def, other } = sim.pick('road', open);
  meet(sim, def.id, person, other);
  const road = sim.w.crossroads.at(-1)!;
  road.expires = sim.w.month + 1;
}

/** 孩子跟着家里走：身边一个长辈也没有、而别处有时，搬过去。 */
export function follow(sim: Sim, child: Person): void {
  if (!sim.minor(child) || !present(child) || (child.activity !== null && child.activity.kind !== 'rest' && child.activity.kind !== 'train') || contractOf(sim, child.id) !== undefined) return;
  const elders = [...child.parents, ...child.guardians].map((id) => sim.person(id)).filter((elder) => elder.died === null && present(elder));
  if (elders.length > 0 && !elders.some((elder) => elder.loc === child.loc)) child.loc = elders[0].loc;
}

/** 父母与监护人都不在了的孩子由亲属接走，不会没人管。先找近亲，再找族长，最后找同省信得过的成年人。 */
export function takeIn(sim: Sim, child: Person): void {
  if (!sim.minor(child) || child.captive !== null || [...child.parents, ...child.guardians].some((id) => sim.person(id).died === null)) return;
  const adults = sim.living.filter((other) => other.id !== child.id && sim.age(other) >= ADULT && other.captive === null && !inRealm(other));
  if (adults.length === 0) return;
  const leader = sim.w.clans.find((item) => item.id === child.clan)?.leader;
  const rank = (other: Person): number => (closeKin(sim, child, other) ? 4 : other.id === leader ? 3 : other.clan !== null && other.clan === child.clan ? 2 : other.loc === child.loc ? 1 : 0);
  const keeper = adults.reduce((a, b) => (rank(b) > rank(a) || (rank(b) === rank(a) && sim.relation(b.id, child.id).trust > sim.relation(a.id, child.id).trust) ? b : a));
  child.guardians.push(keeper.id);
  if (!traveling(keeper)) child.loc = keeper.loc;
  if (child.activity?.kind === 'travel') child.activity = null;
  sim.relate(child.id, keeper.id, RELATION_START.parent);
  sim.relate(keeper.id, child.id, RELATION_START.child);
  sim.emit('taken_in', [child.id, keeper.id], {}, 3);
}

/** 受控角色的童年：手头没有未决之事、距上一件童年事满半年，就给一件没经历过的。满十六岁时行成年礼，只给过过童年的人。 */
export function childhoodMonth(sim: Sim, person: Person): void {
  const age = sim.age(person);
  if (!sim.isPlayer(person) || age >= CHILD_END || !present(person) || sim.w.crossroads.some((road) => road.person === person.id)) return;
  const past = person.life.filter((mark) => mark.from === null && childish(sim, mark));
  const grown = age >= ADULT;
  if (grown ? past.length === 0 : sim.w.month - (past.at(-1)?.month ?? -CHILD_GAP) < CHILD_GAP) return;
  const near = sim.living.filter((other) => other.id !== person.id && other.loc === person.loc && present(other));
  const open: { def: LifeDef; other: Person | null }[] = [];
  for (const def of LIFE) {
    if (def.kind !== 'childhood' || !due(sim, def, person)) continue;
    const other = def.cast === null ? null : castFrom(sim, def.cast, person, near, 'childhood');
    if (def.cast === null || other !== null) open.push({ def, other });
  }
  if (open.length === 0) return;
  const { def, other } = sim.pick('childhood', open);
  meet(sim, def.id, person, other);
}

/** 对受控角色有深情厚谊的人会登门：单身的求亲，信得过的结拜。 */
function visitsMonth(sim: Sim): void {
  const { id } = sim.w.player;
  const me = id === null ? null : sim.person(id);
  if (me === null || !present(me) || sim.minor(me) || sim.w.crossroads.some((road) => road.person === me.id) || !sim.chance('visits', VISIT_BP)) return;
  const near = sim.living.filter((other) => other.id !== me.id && other.loc === me.loc && present(other));
  const best = (list: Person[]): Person | undefined => list.sort((a, b) => sim.relation(b.id, me.id).affection - sim.relation(a.id, me.id).affection || a.id - b.id)[0];
  const suitor = partnerOf(sim, me.id) !== null ? undefined : best(near.filter((other) => {
    const { affection, trust } = sim.relation(other.id, me.id);
    return affection >= 3000 && trust >= 2000 && sim.age(other) >= MARRIAGE_AGE && Math.abs(other.born - me.born) <= 180 && partnerOf(sim, other.id) === null && !closeKin(sim, me, other);
  }));
  if (suitor !== undefined && due(sim, lifeDef(sim.c, 'proposal')!, me)) return meet(sim, 'proposal', me, suitor);
  const friend = best(near.filter((other) => sim.age(other) >= 180 && sim.relation(other.id, me.id).trust >= 3500 && partnerOf(sim, me.id) !== other.id && !closeKin(sim, me, other)));
  if (friend !== undefined) meet(sim, 'oath', me, friend);
}

export function lifeMonth(sim: Sim, prehistory: boolean): void {
  const { w } = sim;
  // 名声每年淡去一成。
  if (w.month % 12 === 0) for (const person of sim.living) person.renown -= Math.trunc(person.renown / 10);
  for (const person of sim.living) {
    for (const mark of [...person.life]) if (mark.echo !== null && mark.echo <= w.month) echo(sim, person, mark);
  }
  const self = w.player.id === null || prehistory ? null : sim.person(w.player.id);
  if (self !== null && self.died === null) {
    takeIn(sim, self);
    follow(sim, self);
    childhoodMonth(sim, self);
    roadMonth(sim, self);
  }
  for (const person of sim.living) {
    // 童年事件另有自己的节奏，不挡着别的事。
    const last = sim.isPlayer(person) ? person.life.findLast((mark) => !childish(sim, mark) && !wayside(sim, mark)) : person.life.at(-1);
    if (!present(person) || sim.age(person) < 84 || w.month - (last?.month ?? -GAP) < GAP) continue;
    if (w.crossroads.some((item) => item.person === person.id) || !sim.chance('life', STAGE_BP)) continue;
    const open: { def: LifeDef; other: Person | null }[] = [];
    for (const def of everything(sim)) {
      if (def.kind !== 'stage' || !due(sim, def, person)) continue;
      const other = def.cast === null ? null : castFor(sim, def, person, prehistory);
      if ((def.cast === null || other !== null) && lucky(sim, def)) open.push({ def, other });
    }
    if (open.length === 0) continue;
    // 没有经历过的事优先，内容再多也不会被几件反复的事占满。
    const fresh = open.filter((item) => own(person, item.def.id).length === 0);
    const { def, other } = sim.pick('life', fresh.length > 0 ? fresh : open);
    meet(sim, def.id, person, other);
  }
  occasions(sim, sim.events.filter((event) => event.month === w.month));
  if (!prehistory) visitsMonth(sim);
  for (const road of [...w.crossroads]) {
    const person = sim.person(road.person);
    const player = sim.isPlayer(person) && !prehistory;
    if (moot(sim, road)) {
      w.crossroads.splice(w.crossroads.indexOf(road), 1);
      if (player) sim.emit('life_lapsed', [road.person, road.other!], { event: road.event }, 2);
    } else if (!player || road.expires <= w.month) decide(sim, road, prehistory);
  }
}
