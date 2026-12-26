/**
 * 忍校：定居点的建筑，主事聘老师、定主修，某影定全国方针。受控角色与旁人同一套规则，见 docs/SCHOOL.md。
 * 学生不另记名单：凡在当地、到了年纪、还没有忍者等级的孩子都算在读。
 */
import { ADULT, present, type Sim } from '../sim';
import { COMBAT_SKILLS, type Nation, type Person, type School, type SchoolSkill, type SchoolPolicy, SCHOOL_SKILLS } from '../types';
import { TOWN_RESERVE } from './economy';
import { monthlyXp } from './activity';
import { bondOf } from './mentor';
import { NINJA, ninjaPower } from './ninja';
import { joinProblem, joinSquad, willing } from './squad';

export const SCHOOL = {
  /** 入学年纪（月）：满 6 岁；平时满 12 岁、备战时满 11 岁毕业。 */
  enter: 72,
  graduate: 144,
  warGraduate: 132,
  /** 各拨款档位：席位、每名老师月俸、其中国都贴补多少。 */
  fund: { low: { seats: 1, salary: 1, grant: 0 }, mid: { seats: 2, salary: 2, grant: 1 }, high: { seats: 3, salary: 3, grant: 2 } },
  /** 任教要有一门本事到这个经验。 */
  teacherXp: 600,
  /** 每月学到的经验，按自己修习一个月的百分比：主修，和另一门最有天赋的。 */
  majorShare: 50,
  ownShare: 30,
  /** 老师每 60 经验让学生多学百分之一，最多这么多。 */
  teacherBonus: 50,
  /** 备战时战技学得更快（百分比），国家每月掉的合法性。 */
  warShare: 125,
  warCost: 15,
  /** 建校花费。 */
  food: 8,
  materials: 4,
  /** 旁人主事每月建校、补聘老师的机会（万分比）。一名老师也没有时直接补。 */
  buildBP: 100,
  hireBP: 2000,
} as const;

export const schoolsOf = (sim: Sim): School[] => sim.w.schools ?? [];
export const schoolAt = (sim: Sim, settlement: string): School | undefined => schoolsOf(sim).find((school) => school.settlement === settlement);
export const schoolTaughtBy = (sim: Sim, id: number): School | undefined => schoolsOf(sim).find((school) => school.teachers.includes(id));
export const chiefOf = (sim: Sim, settlement: string): Person | null => {
  const holder = sim.w.offices.find((item) => item.settlement === settlement)?.holder ?? null;
  return holder === null ? null : sim.person(holder);
};

/** 某影是受控角色时照其所定；旁人按战事与国库拿主意。 */
export function policyOf(sim: Sim, nation: Nation | undefined): SchoolPolicy {
  if (nation === undefined) return { fund: 'mid', war: false };
  const ruler = nation.ruler === null ? null : sim.person(nation.ruler);
  if (ruler === null || sim.isPlayer(ruler)) return nation.schooling ?? { fund: 'mid', war: false };
  const purse = sim.settlement(nation.capital).stock.coins;
  const fighting = sim.w.wars.some((war) => war.aggressor === nation.id || war.defender === nation.id);
  return { fund: purse >= 80 ? 'high' : purse < 20 ? 'low' : 'mid', war: fighting && ruler.temper.ambition >= 6000 };
}
export const schoolPolicy = (sim: Sim, school: School): SchoolPolicy => policyOf(sim, sim.nationOf(school.settlement));
export const seatsOf = (sim: Sim, school: School): number => SCHOOL.fund[schoolPolicy(sim, school).fund].seats;

const best = (person: Person, skills: readonly SchoolSkill[]): SchoolSkill =>
  skills.reduce((a, b) => (person.skills[b] > person.skills[a] ? b : a));
const teacherSkill = (person: Person): number => person.skills[best(person, SCHOOL_SKILLS)];

/** 这所学校现在教得了哪几门：要有老师的本事够。 */
export const taughtAt = (sim: Sim, school: School): SchoolSkill[] => SCHOOL_SKILLS.filter((skill) =>
  !(skill === 'medicine' && schoolPolicy(sim, school).war) && school.teachers.some((id) => sim.person(id).skills[skill] >= SCHOOL.teacherXp));

/** 一省有几所时，孩子进人口最多那个定居点的。 */
export function schoolFor(sim: Sim, province: string): School | undefined {
  const local = sim.local(province).sort((a, b) => b.population - a.population || (a.id < b.id ? -1 : 1));
  for (const settlement of local) {
    const school = schoolAt(sim, settlement.id);
    if (school !== undefined) return school;
  }
  return undefined;
}

const pupil = (sim: Sim, person: Person): boolean => {
  const age = sim.age(person);
  return age >= SCHOOL.enter && age <= SCHOOL.graduate && person.ninja === 0 && present(person);
};
export const pupilsOf = (sim: Sim, school: School): Person[] => sim.living.filter((person) =>
  pupil(sim, person) && sim.age(person) < SCHOOL.graduate && schoolFor(sim, person.loc) === school);

/** 能不能在这里任教，不问愿不愿意、有没有空位。 */
export function teacherProblem(sim: Sim, settlement: string, teacher: Person): string | null {
  const school = schoolAt(sim, settlement);
  if (school === undefined) return 'SCHOOL_GONE';
  if (!present(teacher)) return 'CHARACTER_UNAVAILABLE';
  if (sim.age(teacher) < ADULT) return 'TOO_YOUNG';
  if (teacher.loc !== sim.settlement(settlement).province) return 'NOT_HERE';
  if (sim.w.rogues.some((item) => item.person === teacher.id)) return 'WANTED_HERE';
  if (schoolTaughtBy(sim, teacher.id) !== undefined) return 'SCHOOL_TEACHING';
  return teacherSkill(teacher) >= SCHOOL.teacherXp ? null : 'SKILL_TOO_LOW';
}

export function hireProblem(sim: Sim, settlement: string, teacher: Person, by: Person | null): string | null {
  const problem = teacherProblem(sim, settlement, teacher);
  if (problem !== null) return problem;
  if (schoolAt(sim, settlement)!.teachers.length >= seatsOf(sim, schoolAt(sim, settlement)!)) return 'SCHOOL_FULL';
  return by === null || by.id === teacher.id || willing(sim, teacher, by) ? null : 'SCHOOL_UNWILLING';
}

export function hire(sim: Sim, school: School, teacher: Person): void {
  school.teachers.push(teacher.id);
  sim.emit('school_hired', [teacher.id], { settlement: school.settlement }, sim.isPlayer(teacher) ? 2 : 1);
}

export type SchoolLeave = 'quit' | 'dismissed' | 'away' | 'war' | 'unpaid' | 'closed';

export function release(sim: Sim, school: School, id: number, reason: SchoolLeave): void {
  school.teachers = school.teachers.filter((item) => item !== id);
  const player = sim.w.player.id;
  const mine = id === player || chiefOf(sim, school.settlement)?.id === player;
  sim.emit('school_left', [id], { settlement: school.settlement, reason }, mine ? 2 : 1);
}

export function foundProblem(sim: Sim, settlement: string): string | null {
  if (schoolAt(sim, settlement) !== undefined) return 'SCHOOL_EXISTS';
  const { stock } = sim.settlement(settlement);
  return stock.food >= SCHOOL.food && stock.materials >= SCHOOL.materials ? null : 'INSUFFICIENT_STOCK';
}

export function found(sim: Sim, settlement: string, by: Person): void {
  const { stock } = sim.settlement(settlement);
  stock.food -= SCHOOL.food;
  stock.materials -= SCHOOL.materials;
  (sim.w.schools ??= []).push({ settlement, major: 'taijutsu', teachers: [] });
  sim.emit('school_founded', [by.id], { settlement }, 2);
}

export function close(sim: Sim, school: School): void {
  for (const id of [...school.teachers]) release(sim, school, id, 'closed');
  sim.w.schools = schoolsOf(sim).filter((item) => item !== school);
}

export function dropFromSchools(sim: Sim, dead: ReadonlySet<number>): void {
  for (const school of schoolsOf(sim)) school.teachers = school.teachers.filter((id) => !dead.has(id));
}

const enemyOfSchool = (sim: Sim, school: School, teacher: Person): boolean => {
  const own = sim.nationOf(school.settlement)?.id;
  return own !== undefined && teacher.nation !== null && sim.w.wars.some((war) =>
    (war.aggressor === own && war.defender === teacher.nation) || (war.defender === own && war.aggressor === teacher.nation));
};

/** 老师走开、被俘或成了敌国人就离校；发不出月俸也留不住。 */
function staff(sim: Sim, school: School): void {
  const town = sim.settlement(school.settlement);
  for (const id of [...school.teachers]) {
    const teacher = sim.person(id);
    if (teacher.captive !== null || teacher.loc !== town.province) release(sim, school, id, 'away');
    else if (enemyOfSchool(sim, school, teacher)) release(sim, school, id, 'war');
  }
  const terms = SCHOOL.fund[schoolPolicy(sim, school).fund];
  while (school.teachers.length > terms.seats) release(sim, school, school.teachers[school.teachers.length - 1], 'dismissed');
  const capital = sim.nationOf(town.id)?.capital;
  for (const id of [...school.teachers]) {
    if (capital !== undefined && capital !== town.id) {
      const purse = sim.settlement(capital).stock;
      const grant = Math.min(terms.grant, Math.max(0, purse.coins - TOWN_RESERVE));
      purse.coins -= grant;
      town.stock.coins += grant;
    }
    if (town.stock.coins < terms.salary) {
      release(sim, school, id, 'unpaid');
      continue;
    }
    town.stock.coins -= terms.salary;
    sim.person(id).coins += terms.salary;
  }
}

/** 旁人主事补聘老师、改主修。 */
function recruit(sim: Sim, school: School): void {
  const chief = chiefOf(sim, school.settlement);
  if (chief !== null && sim.isPlayer(chief)) return;
  if (school.teachers.length < seatsOf(sim, school) && (school.teachers.length === 0 || sim.chance('school', SCHOOL.hireBP))) {
    const found = sim.living.filter((person) => !sim.isPlayer(person) && hireProblem(sim, school.settlement, person, chief) === null)
      .sort((a, b) => teacherSkill(b) - teacherSkill(a) || a.id - b.id)[0];
    if (found !== undefined) hire(sim, school, found);
  }
  const war = schoolPolicy(sim, school).war;
  const subjects = taughtAt(sim, school).filter((skill) => !war || skill !== 'medicine');
  if (subjects.length > 0) school.major = subjects.reduce((a, b) =>
    (Math.max(...school.teachers.map((id) => sim.person(id).skills[b])) > Math.max(...school.teachers.map((id) => sim.person(id).skills[a])) ? b : a));
}

/** 上一个月的课：主修一份，另按天赋挑一门；主修没人教得了就只剩后一份。 */
function lessons(sim: Sim, school: School, person: Person, subjects: readonly SchoolSkill[], war: boolean): void {
  if (subjects.length === 0) return;
  // 有人定了培养方向、学校又开得了这门课时照方向教，否则按天赋。
  const focus = bondOf(sim, person.id)?.skill;
  const own = subjects.find((skill) => skill === focus) ?? subjects.reduce((a, b) => (person.talent[b] > person.talent[a] ? b : a));
  const plan: [SchoolSkill, number][] = [[own, SCHOOL.ownShare]];
  if (subjects.includes(school.major)) plan.unshift([school.major, SCHOOL.majorShare]);
  for (const [skill, share] of plan) {
    const master = Math.max(...school.teachers.map((id) => sim.person(id).skills[skill]));
    const bonus = 100 + Math.min(SCHOOL.teacherBonus, Math.floor(master / 60));
    const rush = war && (COMBAT_SKILLS as readonly string[]).includes(skill) ? SCHOOL.warShare : 100;
    sim.addXp(person, skill, Math.max(1, Math.floor((monthlyXp(sim, person, skill) * share * bonus * rush) / 1_000_000)));
    person.lastTrained[skill] = sim.w.month;
  }
}

/** 毕业即成下忍，按成绩由本地的中忍、上忍带；受控角色收到的是邀请。 */
function graduate(sim: Sim, school: School, graduates: Person[]): void {
  graduates.sort((a, b) => ninjaPower(b) - ninjaPower(a) || a.id - b.id);
  for (const person of graduates) {
    person.ninja = NINJA.genin;
    const mine = sim.isPlayer(person);
    sim.emit('school_graduated', [person.id], { settlement: school.settlement }, mine ? 2 : 1);
    const leader = sim.living.filter((other) => !sim.isPlayer(other) && other.ninja >= NINJA.chunin && other.loc === person.loc
      && joinProblem(sim, other, person) === null && willing(sim, other, person) && willing(sim, person, other))
      .sort((a, b) => ninjaPower(b) - ninjaPower(a) || a.id - b.id)[0];
    if (leader === undefined) continue;
    if (!mine) joinSquad(sim, leader, person);
    else if (sim.w.squadOffer === undefined) {
      sim.w.squadOffer = { from: leader.id, to: person.id, kind: 'invite', expires: sim.w.month + 1 };
      sim.emit('squad_offer', [person.id, leader.id], { kind: 'invite' }, 3);
    }
  }
}

export function schoolMonth(sim: Sim): void {
  for (const nation of sim.w.nations) {
    if (policyOf(sim, nation).war) nation.legitimacy = Math.max(0, nation.legitimacy - SCHOOL.warCost);
  }
  for (const school of schoolsOf(sim)) {
    staff(sim, school);
    recruit(sim, school);
  }
  const classes = new Map<School, Person[]>();
  for (const person of sim.living) {
    if (!pupil(sim, person)) continue;
    const school = schoolFor(sim, person.loc);
    if (school !== undefined && school.teachers.length > 0) classes.set(school, [...(classes.get(school) ?? []), person]);
  }
  for (const [school, children] of classes) {
    const { war } = schoolPolicy(sim, school);
    const subjects = taughtAt(sim, school);
    for (const person of children) if (sim.age(person) < SCHOOL.graduate) lessons(sim, school, person, subjects, war);
    graduate(sim, school, children.filter((person) => sim.age(person) >= (war ? SCHOOL.warGraduate : SCHOOL.graduate)));
  }
  // 旁人主事有余粮、身边孩子多时自己建校。
  for (const office of sim.w.offices) {
    if (office.holder === null || office.holder === sim.w.player.id || schoolAt(sim, office.settlement) !== undefined) continue;
    const town = sim.settlement(office.settlement);
    if (town.stock.food < 30 || foundProblem(sim, town.id) !== null) continue;
    if (sim.living.filter((person) => person.loc === town.province && sim.age(person) < SCHOOL.graduate && sim.age(person) >= SCHOOL.enter).length < 3) continue;
    if (sim.chance('school', SCHOOL.buildBP)) found(sim, town.id, sim.person(office.holder));
  }
}
