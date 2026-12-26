/**
 * 中忍考试：各国轮流承办，下忍按小队参加，分笔试、野外、擂台三个月三关。见 docs/EXAM.md。
 * 电脑与受控角色同一套规则；随机只用 exam 这一条流。
 */
import { masteryBP, present, type Sim } from '../sim';
import { COMBAT_SKILLS, type ExamState, type ExamSession, type ExamTeam, type Nation, type Person } from '../types';
import { clamp } from '../util';
import { interruptible } from './activity';
import { nationById, warOf } from './civics';
import { fighterProblem, runCombat } from './combat';
import { contractOf } from './contracts';
import { NINJA, ninjaPower } from './ninja';
import { squadJoined, squadLedBy, squadsOf, SQUAD } from './squad';

export const EXAM = {
  /** 两年一届；头一届在世界开始记考试之后一年。 */
  every: 24,
  first: 12,
  /** 承办国打仗最多顺延这么久，再不行就换下一国。 */
  wait: 12,
  teamSize: 3,
  teamsPerNation: 2,
  minVitality: 600,
  /** 过了关中途低于这个体力算弃权。 */
  quitVitality: 300,
  /** 笔试取几成队伍（分子，分母 12）。 */
  pass: { strict: 6, normal: 8, lenient: 9 },
  /** 擂台赢过一场、实力到这个数就升中忍。下忍实力多在 750 到 1300，现行门槛是 2200。 */
  power: 1200,
  /** 只有一国有考生时，够这么多人就办国内考试。 */
  domestic: 4,
  renown: { champion: 50, win: 10 },
  host: { renown: 10, legitimacy: 300, examiner: 5 },
  /** 抢名额的基础把握（万分比）。 */
  snatch: 4000,
} as const;

const craft = (person: Person): number => masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill])));
const total = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0);

export function nationAt(sim: Sim, province: string): string | undefined {
  const town = sim.mainSettlement(province);
  return town === undefined ? undefined : sim.nationOf(town.id)?.id;
}

const hurtBadly = (person: Person): boolean => person.conditions.some((item) => item.severity >= 3) || person.injuries.some((item) => item.level >= 3);

/** 与承办国正在打仗（含援军）的国家不派人。 */
export function shunned(sim: Sim, host: string, nation: string): boolean {
  if (host === nation) return false;
  return sim.w.wars.some((war) => [war.aggressor, war.defender, war.aid].includes(host) && [war.aggressor, war.defender, war.aid].includes(nation));
}

/** 此刻够不够格报名。 */
export function eligible(sim: Sim, person: Person): boolean {
  return person.died === null && person.ninja === NINJA.genin && sim.age(person) >= SQUAD.minAge && sim.age(person) < SQUAD.maxAge
    && present(person) && interruptible(person) && person.vitality >= EXAM.minVitality && !hurtBadly(person)
    && contractOf(sim, person.id) === undefined && fighterProblem(sim, person, 'sparring') === null;
}

function enroll(person: Person): void {
  person.activity = { kind: 'exam', left: 3, total: 3 };
}

function release(person: Person): void {
  if (person.activity?.kind === 'exam') person.activity = null;
}

/** 这一届问受控角色的话：以什么身份。 */
export function liveAsk(sim: Sim): { session: ExamSession; role: 'entrant' | 'leader' | 'examiner'; person: Person } | null {
  const session = sim.w.exam?.session;
  const ask = session?.ask;
  if (session === undefined || session === null || ask === undefined || ask.person !== sim.w.player.id) return null;
  const person = sim.person(ask.person);
  return person.died !== null || person.captive !== null ? null : { session, role: ask.role, person };
}

export function teamOf(session: ExamSession, id: number): ExamTeam | undefined {
  return session.teams.find((team) => team.members.includes(id));
}

export interface ExamAnswer { join?: boolean; show?: boolean; keep?: boolean; judge?: ExamSession['judge'] }

export function answerExam(sim: Sim, answer: ExamAnswer): void {
  const live = liveAsk(sim);
  if (live === null) return;
  const { session, role, person } = live;
  delete session.ask;
  if (role === 'examiner') {
    session.judge = answer.judge ?? 'normal';
    sim.fame(person, EXAM.host.examiner);
    return;
  }
  if (role === 'leader') {
    if (answer.join === false) {
      const squad = session.teams.find((team) => team.squad === person.id);
      for (const id of squad?.members ?? []) release(sim.person(id));
      session.teams = session.teams.filter((team) => team !== squad);
    }
    return;
  }
  if (answer.join === false) {
    quit(sim, session, person, 'quit');
    return;
  }
  session.show = answer.show === true;
  session.keep = answer.keep !== false;
  session.joined = true;
  enroll(person);
}

function quit(sim: Sim, session: ExamSession, person: Person, reason: string): void {
  for (const team of session.teams) team.members = team.members.filter((id) => id !== person.id);
  session.teams = session.teams.filter((team) => team.members.length > 0);
  release(person);
  if (sim.isPlayer(person)) sim.emit('exam_out', [person.id], { reason }, 2);
}

/** 每一关开考前：倒下、被俘、离了本国或自己走开的人按弃权算，不结怨。 */
function roll(sim: Sim, session: ExamSession): void {
  for (const team of [...session.teams]) {
    for (const id of [...team.members]) {
      const person = sim.person(id);
      // 受控角色第一关没应声，算没报名。
      const skipped = sim.isPlayer(person) && !session.joined;
      const fit = person.died === null && person.captive === null && person.activity?.kind === 'exam' && person.vitality >= EXAM.quitVitality
        && !hurtBadly(person) && nationAt(sim, person.loc) === team.nation && !shunned(sim, session.host, team.nation);
      if (skipped || !fit) quit(sim, session, person, skipped ? 'absent' : 'forfeit');
    }
  }
}

function ask(sim: Sim, session: ExamSession, person: Person, role: 'entrant' | 'leader' | 'examiner'): void {
  session.ask = { person: person.id, role };
  sim.emit('exam_call', [person.id], { role, stage: session.stage, nation: nationById(sim, session.host).name }, 3);
}

/** 凑队：先照小队，散人按本事三个一队；每国两队，受控角色所在的队一定在内。 */
function formTeams(sim: Sim, host: string): ExamTeam[] {
  const me = sim.w.player.id === null ? null : sim.person(sim.w.player.id);
  const teams: ExamTeam[] = [];
  const living = sim.living.filter((person) => !sim.isPlayer(person) && eligible(sim, person));
  for (const nation of sim.w.nations) {
    if (shunned(sim, host, nation.id)) continue;
    const pool = living.filter((person) => nationAt(sim, person.loc) === nation.id);
    const taken = new Set<number>();
    const formed: ExamTeam[] = [];
    for (const squad of squadsOf(sim)) {
      const members = squad.members.map((member) => member.id).filter((id) => pool.some((person) => person.id === id)).slice(0, EXAM.teamSize);
      if (members.length === 0) continue;
      for (const id of members) taken.add(id);
      formed.push({ nation: nation.id, members, squad: squad.leader });
    }
    let mine: ExamTeam | undefined;
    if (me !== null && eligible(sim, me) && nationAt(sim, me.loc) === nation.id) {
      mine = formed.find((team) => team.squad === squadJoined(sim, me.id)?.leader);
      if (mine === undefined) {
        const mates = pool.filter((person) => !taken.has(person.id)).sort((a, b) => sim.relation(me.id, b.id).trust - sim.relation(me.id, a.id).trust || craft(b) - craft(a) || a.id - b.id).slice(0, EXAM.teamSize - 1);
        for (const person of mates) taken.add(person.id);
        mine = { nation: nation.id, members: [me.id, ...mates.map((person) => person.id)] };
        formed.push(mine);
      } else mine.members = [me.id, ...mine.members].slice(0, EXAM.teamSize);
    }
    const loose = pool.filter((person) => !taken.has(person.id)).sort((a, b) => craft(b) - craft(a) || a.id - b.id);
    for (let at = 0; at < loose.length; at += EXAM.teamSize) formed.push({ nation: nation.id, members: loose.slice(at, at + EXAM.teamSize).map((person) => person.id) });
    const led = me === null ? undefined : formed.find((team) => team.squad === me.id);
    const weight = (team: ExamTeam): number => (team === mine || team === led ? 1_000_000 : 0) + total(team.members.map((id) => craft(sim.person(id))));
    teams.push(...formed.sort((a, b) => weight(b) - weight(a) || a.members[0] - b.members[0]).slice(0, EXAM.teamsPerNation));
  }
  return teams;
}

/** 到期的这一届能不能开、由谁承办。返回 undefined 表示再等一个月，null 表示停办。 */
function pickHost(sim: Sim, state: ExamState): Nation | null | undefined {
  const { nations } = sim.w;
  if (nations.length === 0) return null;
  const first = nations[state.turn % nations.length];
  if (warOf(sim, first.id) === undefined) return first;
  if (sim.w.month - state.next < EXAM.wait) return undefined;
  for (let step = 1; step < nations.length; step += 1) {
    const nation = nations[(state.turn + step) % nations.length];
    if (warOf(sim, nation.id) === undefined) {
      state.turn += step;
      return nation;
    }
  }
  return null;
}

function reschedule(sim: Sim, state: ExamState): void {
  state.turn += 1;
  do state.next += EXAM.every; while (state.next <= sim.w.month);
}

function open(sim: Sim, state: ExamState): void {
  const host = pickHost(sim, state);
  if (host === undefined) return;
  let at = host;
  let teams = at === null ? [] : formTeams(sim, at.id);
  const nations = new Set(teams.map((team) => team.nation));
  const domestic = nations.size === 1;
  // 只有一国有考生：由该国自己办国内考试。
  if (at !== null && domestic) {
    const only = nationById(sim, [...nations][0]);
    at = warOf(sim, only.id) === undefined ? only : null;
    teams = at === null ? [] : formTeams(sim, at.id).filter((team) => team.nation === only.id);
  }
  const enough = domestic ? total(teams.map((team) => team.members.length)) >= EXAM.domestic : nations.size >= 2;
  if (at === null || !enough) {
    sim.emit('exam_cancelled', [], { reason: at === null ? 'war' : 'few' }, 1);
    reschedule(sim, state);
    return;
  }
  const session: ExamSession = { host: at.id, stage: 1, teams, judge: 'normal', show: false, keep: true, joined: false, wins: {}, ...(domestic ? { domestic: true as const } : {}) };
  state.session = session;
  const me = sim.w.player.id === null ? null : sim.person(sim.w.player.id);
  for (const team of teams) for (const id of team.members) if (id !== me?.id) enroll(sim.person(id));
  sim.emit('exam_opened', at.ruler === null ? [] : [at.ruler], { nation: at.name, teams: teams.length, ...(domestic ? { domestic: true } : {}) }, 2);
  if (me === null) return;
  if (teamOf(session, me.id) !== undefined) ask(sim, session, me, 'entrant');
  else if (squadLedBy(sim, me.id) !== undefined && teams.some((team) => team.squad === me.id)) ask(sim, session, me, 'leader');
  else if (present(me) && nationAt(sim, me.loc) === at.id && (me.ninja >= NINJA.jonin || sim.w.offices.some((office) => office.holder === me.id && sim.nationOf(office.settlement)?.id === at.id))) ask(sim, session, me, 'examiner');
}

/** 亮招的人被看清了底细，之后对手的估计按真实本事算，见 feud.ts 的 estimate。 */
function reveal(state: ExamState, id: number): void {
  if (!state.seen.includes(id)) state.seen.push(id);
}

const shows = (sim: Sim, session: ExamSession, person: Person): boolean => (sim.isPlayer(person) ? session.show : person.temper.ambition >= 6000);

/** 打一场切磋，返回赢的那一边。打满回合分不出时看谁伤得轻。 */
function bout(sim: Sim, state: ExamState, session: ExamSession, sides: [number[], number[]], power: (person: Person) => number): 0 | 1 {
  const all = [...sides[0], ...sides[1]].map((id) => sim.person(id));
  const before = new Map(all.map((person) => [person.id, person.vitality]));
  const held = all.filter((person) => !shows(sim, session, person)).map((person) => person.id);
  for (const person of all) if (shows(sim, session, person)) reveal(state, person.id);
  const player = sim.w.player.id;
  const orders = player !== null && before.has(player) ? { [player]: sim.w.player.orders } : {};
  const capital = sim.settlement(nationById(sim, session.host).capital).province;
  const { result } = runCombat(sim, { mode: 'sparring', objective: 'defeat', sides, orders, exam: { held, province: capital } }, power);
  const lost = (side: number[]): number => total(side.map((id) => before.get(id)! - sim.person(id).vitality));
  const winner: 0 | 1 = result === 'win' ? 0 : result === 'lose' ? 1
    : lost(sides[0]) !== lost(sides[1]) ? (lost(sides[0]) < lost(sides[1]) ? 0 : 1)
      : total(sides[0].map((id) => craft(sim.person(id)))) >= total(sides[1].map((id) => craft(sim.person(id)))) ? 0 : 1;
  // 场边有医师，打完一场体力回到原样，伤还在。
  for (const person of all) person.vitality = before.get(person.id)!;
  return winner;
}

function eliminate(sim: Sim, team: ExamTeam, stage: number): void {
  for (const id of team.members) {
    const person = sim.person(id);
    release(person);
    if (sim.isPlayer(person)) sim.emit('exam_out', [id], { reason: stage === 1 ? 'written' : 'field' }, 2);
  }
}

function shuffle<T>(sim: Sim, items: readonly T[]): T[] {
  const list = [...items];
  for (let at = list.length - 1; at > 0; at -= 1) {
    const other = sim.int('exam', at + 1);
    [list[at], list[other]] = [list[other], list[at]];
  }
  return list;
}

/** 第一关笔试：看学问与专注，整队算平均。 */
function written(sim: Sim, session: ExamSession): void {
  const scores = new Map(session.teams.map((team) => [team, Math.floor(total(team.members.map((id) => {
    const person = sim.person(id);
    return Math.min(3000, person.skills.scholarship) + Math.floor(person.attr.foc / 2);
  })) / team.members.length) + sim.int('exam', 1500)]));
  const count = Math.max(2, Math.ceil((session.teams.length * EXAM.pass[session.judge]) / 12));
  const ranked = [...session.teams].sort((a, b) => scores.get(b)! - scores.get(a)! || a.members[0] - b.members[0]);
  for (const team of ranked.slice(count)) eliminate(sim, team, 1);
  session.teams = ranked.slice(0, count);
}

/** 抢名额的把握：比对面平均本事强就高些。 */
export function snatchOdds(sim: Sim, person: Person, foes: readonly number[]): number {
  const other = foes.length === 0 ? 0 : Math.floor(total(foes.map((id) => craft(sim.person(id)))) / foes.length);
  return clamp(EXAM.snatch + Math.floor((craft(person) - other) / 2), 1000, 8500);
}

/** 第二关野外：队对队，赢的过关。丢下队友的人自己抢名额。 */
function field(sim: Sim, state: ExamState, session: ExamSession, power: (person: Person) => number): void {
  const order = shuffle(sim, session.teams);
  const passed: ExamTeam[] = [];
  for (let at = 0; at < order.length; at += 2) {
    const pair = order.slice(at, at + 2);
    if (pair.length === 1) {
      passed.push(pair[0]);
      continue;
    }
    const grabbers: [Person, ExamTeam, ExamTeam][] = [];
    for (const [index, team] of pair.entries()) {
      if (team.members.length < 2) continue;
      for (const id of team.members) {
        const person = sim.person(id);
        const grabs = sim.isPlayer(person) ? !session.keep : person.temper.empathy < 2500 && person.temper.ambition >= 7000;
        if (grabs && grabbers.every(([, mine]) => mine !== team)) grabbers.push([person, team, pair[1 - index]]);
      }
    }
    const fighting = pair.map((team) => team.members.filter((id) => !grabbers.some(([person]) => person.id === id))) as [number[], number[]];
    const winner = fighting[0].length === 0 ? 1 : fighting[1].length === 0 ? 0 : bout(sim, state, session, [fighting[0], fighting[1]], power);
    for (const [person, team, foe] of grabbers) {
      const mates = team.members.filter((id) => id !== person.id);
      team.members = mates;
      for (const id of mates) sim.relate(id, person.id, { trust: -1500, rivalry: 1500 });
      const got = sim.chance('exam', snatchOdds(sim, person, foe.members));
      if (got) passed.push({ nation: team.nation, members: [person.id] });
      else release(person);
      sim.emit('exam_snatch', [person.id, ...mates], { got }, sim.isPlayer(person) || mates.includes(sim.w.player.id ?? -1) ? 2 : 1);
    }
    for (const [index, team] of pair.entries()) {
      if (index !== winner) eliminate(sim, team, 2);
      else {
        for (const id of team.members) for (const other of team.members) sim.relate(id, other, { trust: 200 });
        passed.push(team);
      }
    }
  }
  session.teams = passed.filter((team) => team.members.length > 0);
}

/** 第三关擂台：个人淘汰。 */
function arena(sim: Sim, state: ExamState, session: ExamSession, power: (person: Person) => number): void {
  const entrants = session.teams.flatMap((team) => team.members);
  let left = shuffle(sim, entrants);
  while (left.length > 1) {
    const next: number[] = [];
    for (let at = 0; at < left.length; at += 2) {
      if (at + 1 >= left.length) {
        next.push(left[at]);
        continue;
      }
      const winner = bout(sim, state, session, [[left[at]], [left[at + 1]]], power);
      const [won, lost] = winner === 0 ? [left[at], left[at + 1]] : [left[at + 1], left[at]];
      next.push(won);
      session.wins[String(won)] = (session.wins[String(won)] ?? 0) + 1;
      // 国内考试不扬名于各国。
      if (session.domestic !== true) sim.fame(sim.person(won), EXAM.renown.win);
      // 好胜的人输了记着。
      if (sim.person(lost).temper.ambition >= 6500) sim.relate(lost, won, { rivalry: 1500 });
    }
    left = next;
  }
  const host = nationById(sim, session.host);
  const champion = left[0];
  if (champion !== undefined) {
    if (session.domestic !== true) sim.fame(sim.person(champion), EXAM.renown.champion);
    sim.emit('exam_champion', [champion], { nation: host.name }, champion === sim.w.player.id ? 3 : 2);
  }
  for (const id of entrants) {
    const person = sim.person(id);
    if (person.ninja === NINJA.genin && (session.wins[String(id)] ?? 0) > 0 && ninjaPower(person) >= EXAM.power) {
      person.ninja = NINJA.chunin;
      sim.emit('promoted', [id], { rank: NINJA.chunin, exam: true }, sim.isPlayer(person) ? 3 : 1);
    }
    release(person);
  }
  if (sim.w.player.id !== null && entrants.includes(sim.w.player.id) && sim.w.player.id !== champion) sim.emit('exam_out', [sim.w.player.id], { reason: 'arena' }, 2);
  if (session.domestic === true) return;
  if (host.ruler !== null) sim.fame(sim.person(host.ruler), EXAM.host.renown);
  host.legitimacy = Math.min(10000, host.legitimacy + EXAM.host.legitimacy);
}

function finish(sim: Sim, state: ExamState): void {
  for (const team of state.session!.teams) for (const id of team.members) release(sim.person(id));
  state.session = null;
  reschedule(sim, state);
}

export function examMonth(sim: Sim, power: (person: Person) => number): void {
  const state = (sim.w.exam ??= { next: sim.w.month + EXAM.first, turn: 0, session: null, seen: [] });
  const { session } = state;
  if (session === null) {
    if (sim.w.month >= state.next) open(sim, state);
    return;
  }
  delete session.ask;
  if (!sim.w.nations.some((item) => item.id === session.host)) {
    sim.emit('exam_cancelled', [], { reason: 'host' }, 1);
    finish(sim, state);
    return;
  }
  roll(sim, session);
  if (session.stage === 1) written(sim, session);
  else if (session.stage === 2) field(sim, state, session, power);
  else arena(sim, state, session, power);
  if (session.stage === 3 || session.teams.length === 0) {
    finish(sim, state);
    return;
  }
  session.stage = session.stage === 1 ? 2 : 3;
  for (const team of session.teams) {
    for (const id of team.members) {
      const { activity } = sim.person(id);
      if (activity?.kind === 'exam') activity.left = 4 - session.stage;
    }
  }
  sim.emit('exam_stage', session.teams.flatMap((team) => team.members).sort((a, b) => a - b), { stage: session.stage, nation: nationById(sim, session.host).name }, 1);
  const me = sim.w.player.id === null ? null : sim.person(sim.w.player.id);
  if (me !== null && teamOf(session, me.id) !== undefined) ask(sim, session, me, 'entrant');
}
