import { peaceMonth } from './envoys';
import { guardian, overlordOf, trample, vassalMonth, vassalsOf } from './vassal';
import { POWERS, topVillage } from './powers';
import { fiveMap, hasSystem } from '../realm';
import { arrearsAt, move, pension, splitPurse } from './treasury';
import { NATION_EDGE, nationEdge, provinceNature } from './nature';
import { occasion } from './life';
import { alliancesMonth, allianceProblem, allyOf, dropAlliance, formAlliance, reinforce, rulerChanged, ALLIANCE, BORROW_BP } from './alliances';
import type { Institution, KnowledgeState, Nation, Person, Settlement, Strategy, War } from '../types';
import { ADULT, combatXp, findPath, present, rankOf, type Sim } from '../sim';
import { byText, clamp, sum } from '../util';
import { GIVEN_NAMES } from '../content';
import { seatKage } from './kage';
import { releaseHomes, splitHomes } from './nationality';
import { prune as voidBounties } from './rogue';
import { dropStrays as leaveAnbu } from './anbu';
import { dropStrays as leaveRoots } from './root';
import { accessionDrop, CUSTOMS, customsFor, customsMonth, sway, upheaval } from './customs';
import { releaseCaptive } from './health';
import { campaign, fallenOf, MORALE, PLANS, strategyFor, toll } from './battle';
import { enlisted, reward } from './duty';
import { giveMonth, givesOf, guardOf, orderOf, studyOf, wants } from './gives';

export const LIMITS = { institutions: 30, villages: 4, settlementsPerProvince: 2, nations: 8, wars: 4, carriers: 8 } as const;
/** 世界里最多几个国家：五大国版图开局就有八国，多留几个给分裂与立国。 */
export const nationCap = (world: { provinces: readonly string[] }): number => (fiveMap(world) ? 12 : LIMITS.nations);
export const RESEARCH_MIN_XP = 60;
/** 全世界每月有这么大机会，某处闲着的学院由旁人立一个新题目（万分比）。调慢了，玩家才赶得上头一个发现。 */
export const NPC_RESEARCH_BP = 300;
/** 用得着、养得起的时候，主事每月有多大机会办起一种新制度。 */
const CRAFT_BP = 300;

// ---------- 制度 ----------

export const institutionAt = (sim: Sim, settlement: string, blueprint: string): Institution | undefined =>
  sim.w.institutions.find((item) => item.settlement === settlement && item.blueprint === blueprint);
const active = (sim: Sim, settlement: string, blueprint: string): boolean => institutionAt(sim, settlement, blueprint)?.status === 'active';
/** 一项学问眼下的数值作用：没人懂得为零，精研过的提高一半。 */
const amount = (sim: Sim, id: string): number => {
  if (!sim.knows(id)) return 0;
  const base = sim.c.get('knowledge', id).amount;
  return sim.w.knowledge.find((item) => item.id === id)?.refined === undefined ? base : base + Math.ceil(base / 2);
};

function roleCandidates(sim: Sim, institution: Institution): Person[] {
  const blueprint = sim.c.get('blueprints', institution.blueprint);
  const settlement = sim.settlement(institution.settlement);
  const busy = new Set(sim.w.institutions.flatMap((item) => item.roles));
  const rank = (person: Person): number => blueprint.id === 'academy' ? Math.max(rankOf(person, 'researcher'), rankOf(person, 'teacher')) : rankOf(person, blueprint.career);
  const skill = sim.c.careers.find((item) => item.id === blueprint.career)!.skills;
  const xp = (person: Person): number => Math.max(...skill.map((id) => person.skills[id]));
  return sim.living
    .filter((person) => present(person) && person.loc === settlement.province && sim.age(person) >= ADULT && !busy.has(person.id))
    .sort((a, b) => rank(b) - rank(a) || xp(b) - xp(a) || a.id - b.id);
}

function staff(sim: Sim, institution: Institution): void {
  const settlement = sim.settlement(institution.settlement);
  institution.roles = institution.roles.map((id) => {
    if (id === null) return null;
    const person = sim.person(id);
    // 短途旅行不失去职位，长期离开才失去。
    return person.died === null && person.captive === null && (person.loc === settlement.province || person.activity?.kind === 'travel') ? id : null;
  });
  institution.roles.forEach((id, slot) => {
    if (id !== null) return;
    const next = roleCandidates(sim, institution)[0];
    if (next === undefined) return;
    institution.roles[slot] = next.id;
    sim.emit('role_filled', [next.id], { blueprint: institution.blueprint, settlement: settlement.id, slot }, sim.isPlayer(next) ? 2 : 1);
  });
}

export function institutionProblem(sim: Sim, settlement: Settlement, blueprintId: string, founder: Person): string | null {
  if (arrearsAt(sim, settlement.id) > 0) return 'TREASURY_ARREARS';
  if (!sim.w.blueprints.includes(blueprintId)) return 'BLUEPRINT_ABSENT';
  const blueprint = sim.c.get('blueprints', blueprintId);
  if (blueprint.needs !== null && !sim.knows(blueprint.needs)) return 'BLUEPRINT_LOCKED';
  if (sim.w.institutions.length >= LIMITS.institutions) return 'INSTITUTION_CAP';
  if (institutionAt(sim, settlement.id, blueprintId) !== undefined) return 'INSTITUTION_EXISTS';
  if (settlement.stock.food < blueprint.food || settlement.stock.materials < materialCost(sim, blueprintId, founder)) return 'INSUFFICIENT_STOCK';
  return null;
}

export function materialCost(sim: Sim, blueprintId: string, founder: Person): number {
  const cost = sim.c.get('blueprints', blueprintId).materials;
  return cost === 0 ? 0 : Math.max(1, cost - rankOf(founder, 'artisan'));
}

export function foundInstitution(sim: Sim, settlement: Settlement, blueprintId: string, founder: Person): Institution {
  const blueprint = sim.c.get('blueprints', blueprintId);
  settlement.stock.food -= blueprint.food;
  settlement.stock.materials -= materialCost(sim, blueprintId, founder);
  const institution: Institution = {
    id: sim.nextId('i'), blueprint: blueprintId, settlement: settlement.id, status: 'active', founded: sim.w.month,
    roles: blueprint.slots.map(() => null), unpaid: 0, vacant: 0, declining: 0,
  };
  sim.w.institutions.push(institution);
  sim.emit('institution_founded', [founder.id], { blueprint: blueprintId, settlement: settlement.id }, 2);
  staff(sim, institution);
  return institution;
}

const staffable = (sim: Sim, settlement: Settlement, blueprint: string): boolean =>
  roleCandidates(sim, { id: '', blueprint, settlement: settlement.id, status: 'active', founded: 0, roles: [], unpaid: 0, vacant: 0, declining: 0 }).length > 0;

function wanted(sim: Sim, settlement: Settlement, blueprint: string): boolean {
  const nation = sim.nationOf(settlement.id);
  switch (blueprint) {
    case 'granary': return settlement.stock.food >= 40;
    case 'workshop': return settlement.stock.materials <= 2;
    case 'academy': return !nation?.members.some((id) => institutionAt(sim, id, 'academy') !== undefined) && sim.living.filter((person) => present(person) && person.loc === settlement.province && person.skills.scholarship >= RESEARCH_MIN_XP).length >= 2;
    case 'archive': return active(sim, settlement.id, 'academy') && sim.w.knowledge.some((item) => item.status === 'known' && item.carriers.length <= 2);
    case 'garrison': return nation !== undefined && (nation.legitimacy < 4000 || warOf(sim, nation.id) !== undefined);
    case 'council': return nation !== undefined && nation.capital === settlement.id && nation.legitimacy < 5000;
    default: return false;
  }
}

function institutionsMonth(sim: Sim): void {
  const { w, c } = sim;
  for (const institution of [...w.institutions]) {
    const settlement = sim.settlement(institution.settlement);
    const upkeep = c.get('blueprints', institution.blueprint).upkeep;
    const paid = settlement.stock.food >= upkeep;
    if (paid) settlement.stock.food -= upkeep;
    institution.unpaid = paid ? 0 : institution.unpaid + 1;
    staff(sim, institution);
    const empty = institution.roles.every((id) => id === null);
    institution.vacant = empty ? institution.vacant + 1 : 0;
    if (institution.status === 'active' && institution.unpaid >= c.rules.monthsToDecline) {
      institution.status = 'declining';
      institution.declining = 0;
      sim.emit('institution_declined', [], { blueprint: institution.blueprint, settlement: settlement.id }, 2);
    } else if (institution.status === 'declining') {
      institution.declining += 1;
      if (paid && !empty) {
        institution.status = 'active';
        sim.emit('institution_recovered', [], { blueprint: institution.blueprint, settlement: settlement.id }, 2);
      }
    }
    if (institution.vacant >= c.rules.monthsToVacant || (institution.status === 'declining' && institution.declining >= c.rules.monthsToDissolve)) {
      w.institutions.splice(w.institutions.indexOf(institution), 1);
      w.research = w.research.filter((item) => item.institution !== institution.id);
      for (const item of w.knowledge) if (item.archive === institution.id) item.archive = null;
      sim.emit('institution_dissolved', [], { blueprint: institution.blueprint, settlement: settlement.id, reason: institution.vacant >= c.rules.monthsToVacant ? 'vacant' : 'unpaid' }, 2);
      continue;
    }
    if (institution.status !== 'active' || empty) continue;
    if (institution.blueprint === 'granary') settlement.stock.food = Math.min(999, settlement.stock.food + 3 + amount(sim, 'k01') + amount(sim, 'k05'));
    if (institution.blueprint === 'workshop') settlement.stock.materials = Math.min(999, settlement.stock.materials + 2 + amount(sim, 'k02') + amount(sim, 'k06'));
    if (institution.blueprint === 'academy' && (w.month - institution.founded) % 6 === 5) teachKnowledge(sim, institution);
    giveMonth(sim, settlement, givesOf(sim, institution));
  }
  let founded = 0;
  for (const settlement of [...w.settlements].sort((a, b) => byText(a.id, b.id))) {
    const office = w.offices.find((item) => item.settlement === settlement.id);
    if (office === undefined || office.holder === null || w.player.id === office.holder) continue;
    const holder = sim.person(office.holder);
    for (const blueprint of c.blueprints) {
      if (founded >= 2) return;
      if (institutionProblem(sim, settlement, blueprint.id, holder) !== null || !wanted(sim, settlement, blueprint.id)) continue;
      // 没有人手或养不起一年就不建，避免反复建立又荒废。
      if (settlement.stock.food < blueprint.food + 12 * blueprint.upkeep || !staffable(sim, settlement, blueprint.id)) continue;
      if (!sim.chance('institution', c.rules.emergenceBP)) continue;
      foundInstitution(sim, settlement, blueprint.id, holder);
      founded += 1;
    }
  }
  craftsMonth(sim);
}

/**
 * 旁人办起由内容写成的制度：每月全世界至多一处，每个地方至多一种，各地因此长得不一样。
 * 给自带的机构留出名额。用自己的随机流，不搅动别的事。
 */
function craftsMonth(sim: Sim): void {
  const { w, c } = sim;
  const crafts = w.blueprints.map((id) => c.get('blueprints', id)).filter((item) => item.gives !== undefined);
  if (crafts.length === 0 || w.institutions.length >= LIMITS.institutions - 6) return;
  for (const settlement of [...w.settlements].sort((a, b) => byText(a.id, b.id))) {
    const holder = w.offices.find((item) => item.settlement === settlement.id)?.holder;
    if (holder === null || holder === undefined || holder === w.player.id || crafts.some((item) => institutionAt(sim, settlement.id, item.id) !== undefined)) continue;
    const fit = crafts.filter((item) => institutionProblem(sim, settlement, item.id, sim.person(holder)) === null && settlement.stock.food >= item.food + 12 * item.upkeep
      && wants(sim, settlement, item.gives!) && staffable(sim, settlement, item.id));
    if (fit.length === 0 || !sim.chance('crafts', CRAFT_BP)) continue;
    foundInstitution(sim, settlement, sim.pick('crafts', fit).id, sim.person(holder));
    return;
  }
}

// ---------- 知识 ----------

function carry(item: KnowledgeState, person: Person): void {
  if (item.carriers.length < LIMITS.carriers && !item.carriers.includes(person.id)) item.carriers.push(person.id);
}

function teachKnowledge(sim: Sim, institution: Institution): void {
  const province = sim.settlement(institution.settlement).province;
  const students = sim.living.filter((person) => present(person) && person.loc === province && person.skills.scholarship >= 30).sort((a, b) => b.skills.scholarship - a.skills.scholarship || a.id - b.id);
  const known = sim.w.knowledge.filter((item) => item.status === 'known' && item.carriers.length < LIMITS.carriers
    && (item.archive !== null || item.carriers.some((id) => institution.roles.includes(id) || sim.person(id).loc === province)));
  known.sort((a, b) => a.carriers.length - b.carriers.length || byText(a.id, b.id));
  for (const item of known) {
    const student = students.find((person) => !item.carriers.includes(person.id));
    if (student === undefined) continue;
    carry(item, student);
    sim.emit('knowledge_taught', [student.id], { knowledge: item.id, settlement: institution.settlement }, sim.isPlayer(student) ? 2 : 1);
    return;
  }
}

export function researchProblem(sim: Sim, person: Person, institution: Institution, knowledge: string): string | null {
  const item = sim.w.knowledge.find((entry) => entry.id === knowledge);
  if (item === undefined) return 'KNOWLEDGE_NOT_RESEARCHABLE';
  if (institution.blueprint !== 'academy' || institution.status !== 'active' || !institution.roles.includes(person.id)) return 'SCHOLAR_REQUIRED';
  if (person.skills.scholarship < RESEARCH_MIN_XP) return 'SKILL_TOO_LOW';
  const def = sim.c.get('knowledge', knowledge);
  if (def.points === 0 && item.status === 'known') return 'KNOWLEDGE_NOT_RESEARCHABLE';
  if (item.status === 'known' || def.needs.some((id) => !sim.knows(id)) || sim.w.research.some((project) => project.knowledge === knowledge)) return 'KNOWLEDGE_NOT_RESEARCHABLE';
  if (sim.w.research.some((project) => project.institution === institution.id)) return 'RESEARCH_SLOT_BUSY';
  if (sim.settlement(institution.settlement).stock.materials < Math.max(1, def.materials)) return 'INSUFFICIENT_STOCK';
  return null;
}

export function startResearch(sim: Sim, person: Person, institution: Institution, knowledge: string): void {
  sim.w.research.push({ id: sim.nextId('q'), institution: institution.id, knowledge, started: sim.w.month, points: 0, stalled: 0, overshoot: 0 });
  sim.emit('research_started', [person.id], { knowledge, settlement: institution.settlement }, 2);
}

export function researchPoints(sim: Sim, institution: Institution): number {
  const own = sum(institution.roles.map((id) => {
    if (id === null) return 0;
    const person = sim.person(id);
    return person.skills.scholarship < RESEARCH_MIN_XP ? 0 : Math.min(12, 4 + Math.floor(person.skills.scholarship / 100)) + rankOf(person, 'researcher');
  }));
  // 有人在做研究，旁的机构才帮得上。
  return own === 0 ? 0 : own + studyOf(sim, sim.settlement(institution.settlement).province);
}

function knowledgeMonth(sim: Sim): void {
  const { w, c } = sim;
  for (const project of [...w.research]) {
    const institution = w.institutions.find((item) => item.id === project.institution)!;
    const settlement = sim.settlement(institution.settlement);
    const def = c.get('knowledge', project.knowledge);
    const item = w.knowledge.find((entry) => entry.id === project.knowledge)!;
    const cost = Math.max(1, def.materials);
    const points = institution.status === 'active' ? researchPoints(sim, institution) : 0;
    if (settlement.stock.materials < cost || points === 0) {
      project.stalled += 1;
      if (project.stalled >= 3) {
        w.research.splice(w.research.indexOf(project), 1);
        sim.emit('research_cancelled', [], { knowledge: def.id, settlement: settlement.id }, 1);
      }
      continue;
    }
    project.stalled = 0;
    settlement.stock.materials -= cost;
    project.points += points;
    if (project.points < Math.max(24, def.points)) continue;
    if (!sim.chance('research', c.rules.researchBaseBP + c.rules.researchStepBP * project.overshoot)) {
      project.overshoot += 1;
      continue;
    }
    const scholars = institution.roles.filter((id): id is number => id !== null);
    const lead = scholars.map((id) => sim.person(id)).sort((a, b) => b.skills.scholarship - a.skills.scholarship || a.id - b.id)[0];
    const again = item.invented !== null || def.initial;
    item.status = 'known';
    item.invented = w.month;
    item.inventor = lead.id;
    for (const id of scholars) carry(item, sim.person(id));
    w.research.splice(w.research.indexOf(project), 1);
    for (const id of scholars) {
      sim.addXp(sim.person(id), 'scholarship', 40);
      sim.fame(sim.person(id), 60);
    }
    sim.remember(lead, sim.emit('knowledge_invented', scholars, { knowledge: def.id, again, settlement: settlement.id }, 3), 10000);
  }
  // 档案馆收存最濒危的知识。
  for (const institution of w.institutions) {
    if (institution.blueprint !== 'archive' || institution.status !== 'active') continue;
    const capacity = 4 + amount(sim, 'k11');
    if (w.knowledge.filter((item) => item.archive === institution.id).length >= capacity) continue;
    const next = w.knowledge.filter((item) => item.status === 'known' && item.archive === null).sort((a, b) => a.carriers.length - b.carriers.length || byText(a.id, b.id))[0];
    if (next === undefined) continue;
    next.archive = institution.id;
    sim.emit('knowledge_archived', [], { knowledge: next.id, settlement: institution.settlement });
  }
  for (const item of w.knowledge) {
    if (item.status !== 'known' || item.carriers.length > 0 || item.archive !== null) continue;
    item.status = 'lost';
    sim.emit('knowledge_lost', [], { knowledge: item.id }, 3);
  }
  npcResearch(sim);
}

/** 旁人学者自行立项：全世界每月至多一处。 */
function npcResearch(sim: Sim): void {
  const { w, c } = sim;
  const able = w.institutions.flatMap((institution) => {
    if (institution.blueprint !== 'academy' || institution.status !== 'active' || w.research.some((item) => item.institution === institution.id)) return [];
    const scholar = institution.roles.map((id) => (id === null ? null : sim.person(id))).find((person) => person !== null && !sim.isPlayer(person) && person.skills.scholarship >= RESEARCH_MIN_XP);
    if (scholar === null || scholar === undefined) return [];
    const topics = c.knowledge.filter((def) => researchProblem(sim, scholar, institution, def.id) === null);
    return topics.length === 0 ? [] : [{ institution, scholar, topics }];
  });
  if (able.length === 0 || !sim.chance('research', NPC_RESEARCH_BP)) return;
  const { institution, scholar, topics } = sim.pick('research', able);
  startResearch(sim, scholar, institution, sim.pick('research', topics).id);
}

// ---------- 建村 ----------

export function neighbours(sim: Sim, province: string): string[] {
  return sim.c.provinces.map((item) => item.id).filter((id) => sim.c.routes.some((route) => (route.a === province && route.b === id) || (route.b === province && route.a === id)));
}

/** funded：库房不够的部分有人出得起。 */
export function villageProblem(sim: Sim, parent: Settlement, province: string, governor: Person | null, funded = false): string | null {
  const rules = sim.c.rules;
  if (arrearsAt(sim, parent.id) > 0) return 'TREASURY_ARREARS';
  if (!neighbours(sim, parent.province).includes(province)) return 'FOUNDING_SITE_INVALID';
  if (sim.w.settlements.length >= sim.c.settlements.length + LIMITS.villages) return 'SETTLEMENT_CAP';
  if (sim.local(province).length >= LIMITS.settlementsPerProvince) return 'PROVINCE_SETTLEMENT_CAP';
  if (parent.population < 600) return 'FOUNDING_POPULATION_TOO_LOW';
  if ((sim.w.foundingCooldown[parent.id] ?? -1e6) > sim.w.month) return 'FOUNDING_COOLDOWN';
  if (!funded && (parent.stock.food < rules.villageCostFood || parent.stock.coins < rules.villageCostCoins)) return 'INSUFFICIENT_STOCK';
  if (governor === null || !governorEligible(sim, governor, [parent.province, province])) return 'NO_ELIGIBLE_GOVERNOR';
  return null;
}

export const governorEligible = (sim: Sim, person: Person, provinces: string[]): boolean =>
  person.died === null && person.captive === null && sim.age(person) >= ADULT && person.clan !== null && provinces.includes(person.loc)
  && !sim.w.rogues?.some((item) => item.person === person.id)
  && !sim.w.offices.some((office) => office.holder === person.id);

export function foundVillage(sim: Sim, parent: Settlement, province: string, governor: Person): Settlement {
  const rules = sim.c.rules;
  parent.stock.food -= rules.villageCostFood;
  parent.stock.coins -= rules.villageCostCoins;
  parent.population -= rules.villageMigrants;
  sim.w.foundingCooldown[parent.id] = sim.w.month + 12;
  const suffix = ['村', '里', '浜', '野'];
  const taken = new Set(sim.w.settlements.map((item) => item.name));
  const invent = (): string => GIVEN_NAMES[sim.int('names', GIVEN_NAMES.length)] + suffix[sim.int('names', suffix.length)];
  let name = invent();
  while (taken.has(name)) name = invent();
  const village: Settlement = {
    id: sim.nextId('v'), name, province, population: rules.villageMigrants,
    stock: { food: rules.villageCostFood, materials: 0, coins: rules.villageCostCoins }, parent: parent.id, founded: sim.w.month, short: false,
  };
  sim.w.settlements.push(village);
  sim.w.offices.push({ settlement: village.id, holder: governor.id });
  sim.nationOf(parent.id)?.members.push(village.id);
  sim.remember(governor, sim.emit('village_founded', [governor.id], { settlement: village.id, name, province, parent: parent.id }, 3), 10000);
  sim.fame(governor, 60);
  return village;
}

function villagesMonth(sim: Sim): void {
  const { w, c } = sim;
  for (const parent of [...w.settlements].sort((a, b) => byText(a.id, b.id))) {
    if (parent.population < 700 || parent.stock.coins < 14 || parent.stock.food < 30) continue;
    const holder = w.offices.find((item) => item.settlement === parent.id)?.holder;
    if (holder === null || holder === undefined || holder === w.player.id) continue;
    const site = neighbours(sim, parent.province).filter((id) => sim.local(id).length < LIMITS.settlementsPerProvince)
      .sort((a, b) => sim.local(a).length - sim.local(b).length || byText(a, b))[0];
    if (site === undefined) continue;
    const governor = sim.living.find((person) => !sim.isPlayer(person) && governorEligible(sim, person, [parent.province, site])) ?? null;
    if (villageProblem(sim, parent, site, governor) !== null || !sim.chance('village', c.rules.villageBP)) continue;
    foundVillage(sim, parent, site, governor!);
    return;
  }
}

// ---------- 国家与战争 ----------

export const warOf = (sim: Sim, nation: string): War | undefined => sim.w.wars.find((war) => war.aggressor === nation || war.defender === nation);
export const nationPair = (a: string, b: string): [string, string] => (byText(a, b) < 0 ? [a, b] : [b, a]);
export const truceOf = (sim: Sim, a: string, b: string) => {
  const [first, second] = nationPair(a, b);
  return sim.w.truces.find((item) => item.a === first && item.b === second && item.until > sim.w.month);
};
/** 两国从此休战到某月。还在期内、更长的和约照旧。 */
export function setTruce(sim: Sim, x: string, y: string, until: number): void {
  const kept = truceOf(sim, x, y);
  if (kept?.treaty === true && kept.until >= until) return;
  const [a, b] = nationPair(x, y);
  sim.w.truces = [...sim.w.truces.filter((item) => item.a !== a || item.b !== b), { a, b, until }];
}
export const nationById = (sim: Sim, id: string): Nation => sim.w.nations.find((item) => item.id === id)!;

export function adjacent(sim: Sim, a: Nation, b: Nation): boolean {
  const left = a.members.map((id) => sim.settlement(id).province);
  const right = b.members.map((id) => sim.settlement(id).province);
  return left.some((from) => right.some((to) => from === to || neighbours(sim, from).includes(to)));
}

export function strength(sim: Sim, nation: Nation, short: boolean, defending: boolean): number {
  const posts = nation.members.filter((id) => active(sim, id, 'garrison')).length;
  const base = Math.floor(sum(nation.members.map((id) => sim.settlement(id).population)) / 100) + posts * (5 + amount(sim, 'k04') + amount(sim, 'k08')) + guardOf(sim, nation);
  const fed = short ? Math.floor(base / 2) : base;
  const extra = (nation.customs.contracts === 'levy' ? CUSTOMS.levyStrength : 0) + CUSTOMS.muster[nation.customs.outsiders];
  const supplied = Math.floor((fed * (100 + extra)) / 100);
  return Math.max(1, defending ? Math.floor((supplied * (12000 + (sim.knows('k08') ? 500 : 0) + (hasSystem(sim.w, nation.id, 'wall') ? 1500 : 0))) / 10000) : supplied);
}

export function warProblem(sim: Sim, from: Nation, to: Nation): string | null {
  if (from.id === to.id) return 'WAR_TARGET_INVALID';
  if (sim.w.wars.length >= LIMITS.wars || warOf(sim, from.id) !== undefined || warOf(sim, to.id) !== undefined) return 'NATION_AT_WAR';
  if (truceOf(sim, from.id, to.id) !== undefined) return 'WAR_TRUCE_ACTIVE';
  if (allyOf(sim, from.id)?.id === to.id) return 'WAR_ALLIED';
  if (from.overlord !== undefined) return 'WAR_VASSAL';
  if (to.overlord === from.id) return 'WAR_OWN_VASSAL';
  if (!adjacent(sim, from, to) && passage(sim, from, to) === undefined) return 'NATIONS_NOT_ADJACENT';
  const { stock } = sim.settlement(from.capital);
  if (stock.food < 16 || stock.materials < 4) return 'INSUFFICIENT_STOCK';
  return null;
}

/** 打不着的国家，可以借与它接壤的盟国或附庸的道。 */
export function passage(sim: Sim, from: Nation, to: Nation): Nation | undefined {
  if (adjacent(sim, from, to)) return undefined;
  const ally = allyOf(sim, from.id);
  return [...(ally === undefined ? [] : [ally]), ...vassalsOf(sim, from.id)].find((item) => item.id !== to.id && adjacent(sim, item, to));
}

export function declareWar(sim: Sim, from: Nation, to: Nation): void {
  const via = passage(sim, from, to);
  sim.w.wars.push({
    ...(via === undefined ? {} : { via: via.id }),
    id: sim.nextId('w'), aggressor: from.id, defender: to.id, declared: sim.w.month, score: 0, foodA: 0, foodD: 0, materialsA: 0, materialsD: 0,
    casualtiesA: 0, casualtiesD: 0, vacantA: 0, vacantD: 0,
  });
  sim.emit('war_declared', [from.ruler, to.ruler].filter((id): id is number => id !== null), { from: from.name, to: to.name }, 3);
  const lord = overlordOf(sim, to);
  if (lord !== undefined && lord.id !== from.id) sim.emit('vassal_guard', [lord.ruler, to.ruler].filter((id): id is number => id !== null), { from: lord.name, to: to.name }, 2);
  if (via !== undefined) sim.emit('war_passage', [from.ruler, via.ruler].filter((id): id is number => id !== null), { from: from.name, via: via.name, to: to.name }, 2);
}

export const acceptsPeace = (sim: Sim, war: War, side: 'A' | 'D', short: boolean): boolean => {
  const own = side === 'A' ? war.score : -war.score;
  return own <= 0 || short || sim.w.month - war.declared >= 6;
};

/** 仗没了，撤回和谈事项，阵上俘去的人一并放还。 */
function repatriate(sim: Sim, war: War): void {
  const { parley } = sim.w;
  if (parley?.offer?.war === war.id) delete parley.offer;
  if (parley?.mission?.war === war.id) delete parley.mission;
  for (const person of sim.living) if (person.captive?.war === war.id) releaseCaptive(sim, person, 'truce');
}

export function endWar(sim: Sim, war: War, reason: string): void {
  sim.w.wars.splice(sim.w.wars.indexOf(war), 1);
  repatriate(sim, war);
  const [a, d] = [nationById(sim, war.aggressor), nationById(sim, war.defender)];
  const victory = reason === 'victory';
  const [first, second] = nationPair(a.id, d.id);
  sim.w.truces = sim.w.truces.filter((item) => item.a !== first || item.b !== second);
  sim.w.truces.push({ a: first, b: second, until: sim.w.month + (victory ? 24 : 12) + CUSTOMS.truce[a.customs.captives] + CUSTOMS.truce[d.customs.captives] });
  const winner = war.score > 0 ? a : d;
  sim.emit('war_ended', [a.ruler, d.ruler].filter((id): id is number => id !== null), {
    from: a.name, to: d.name, reason, winner: victory ? winner.name : null, months: sim.w.month - war.declared,
    food: war.foodA + war.foodD, materials: war.materialsA + war.materialsD, casualties: war.casualtiesA + war.casualtiesD,
  }, 3);
  aftermath(sim, a, victory ? winner : null);
  aftermath(sim, d, victory ? winner : null);
}

/** 罢兵时这件事落到谁头上：国主、本国的主事，以及身在本国的受控角色。普通百姓不逐个问。 */
function aftermath(sim: Sim, nation: Nation, winner: Nation | null): void {
  const { w } = sim;
  const ids = new Set<number>();
  if (nation.ruler !== null) ids.add(nation.ruler);
  for (const office of w.offices) if (office.holder !== null && nation.members.includes(office.settlement)) ids.add(office.holder);
  if (w.player.id !== null) {
    const home = sim.mainSettlement(sim.person(w.player.id).loc);
    if (home !== undefined && nation.members.includes(home.id)) ids.add(w.player.id);
  }
  const on = winner === null ? 'war_over' : winner === nation ? 'war_won' : 'war_lost';
  for (const id of ids) if (!w.crossroads.some((road) => road.person === id)) occasion(sim, on, sim.person(id), null);
}

export function dissolve(sim: Sim, nation: Nation, reason: string): void {
  const { w } = sim;
  dropAlliance(sim, nation);
  w.nations.splice(w.nations.indexOf(nation), 1);
  // 国库的钱留在旧国都。
  move(nation.purse, sim.settlement(nation.capital).stock, nation.purse.coins);
  w.truces = w.truces.filter((item) => item.a !== nation.id && item.b !== nation.id);
  if (w.distrust !== undefined) w.distrust = w.distrust.filter((item) => item.nation !== nation.id);
  releaseHomes(sim, nation.id);
  // 没了的国家：叛忍榜作废，暗部和根当场散掉，不等下个月。
  voidBounties(sim);
  leaveAnbu(sim);
  leaveRoots(sim);
  for (const other of w.nations) if (other.overlord === nation.id) { delete other.overlord; delete other.bound; }
  const war = warOf(sim, nation.id);
  if (war !== undefined) {
    w.wars.splice(w.wars.indexOf(war), 1);
    repatriate(sim, war);
  }
  sim.emit('nation_dissolved', [], { name: nation.name, reason }, 3);
}

export function frontline(sim: Sim, nation: Nation): Settlement {
  const members = nation.members.map((id) => sim.settlement(id));
  return members.filter((item) => item.id !== nation.capital).sort((a, b) => b.population - a.population || byText(a.id, b.id))[0] ?? sim.settlement(nation.capital);
}

/** 一国国都每月打仗要的粮料：按当前知识与本国握着风信驿来算，不改世界。 */
export function warSupplyCost(sim: Sim, nation: Nation): { food: number; materials: number } {
  const { rules } = sim.c;
  return {
    food: Math.max(1, rules.warFood - amount(sim, 'k07') - Number(hasSystem(sim.w, nation.id, 'post'))),
    materials: rules.warMaterials,
  };
}

function warMonth(sim: Sim, war: War): void {
  const rules = sim.c.rules;
  const [a, d] = [nationById(sim, war.aggressor), nationById(sim, war.defender)];
  // 让路的盟约没了，远征军只能撤回。
  if (war.via !== undefined && allyOf(sim, a.id)?.id !== war.via && !vassalsOf(sim, a.id).some((item) => item.id === war.via)) return endWar(sim, war, 'white_peace');
  const supply = (nation: Nation): boolean => {
    const { stock } = sim.settlement(nation.capital);
    const { food, materials } = warSupplyCost(sim, nation);
    if (stock.food < food || stock.materials < materials) {
      nation.legitimacy = clamp(nation.legitimacy + rules.legitimacyShortage, 0, 10000);
      sim.emit('war_shortage', [], { name: nation.name }, 1);
      return true;
    }
    stock.food -= food;
    stock.materials -= materials;
    if (nation === a) [war.foodA, war.materialsA] = [war.foodA + food, war.materialsA + materials];
    else [war.foodD, war.materialsD] = [war.foodD + food, war.materialsD + materials];
    return false;
  };
  const [shortA, shortD] = [supply(a), supply(d)];
  war.vacantA = a.ruler === null ? war.vacantA + 1 : 0;
  war.vacantD = d.ruler === null ? war.vacantD + 1 : 0;
  const helper = reinforce(sim, war, a, d) ?? guardian(sim, a, d);
  const volunteer = enlisted(sim, war);
  const marching = strength(sim, a, shortA, false) + backing(sim, war);
  const power = war.via === undefined ? marching : Math.max(1, Math.floor((marching * BORROW_BP) / 10000));
  const guard = strength(sim, d, shortD, true) + (helper?.strength ?? 0);
  const share = Math.floor((10000 * power) / (power + guard));
  const morale: [number, number] = war.morale ?? [MORALE.start, MORALE.start];
  const choose = (nation: Nation, chance: number, left: number): Strategy =>
    nation.ruler !== null && nation.ruler === sim.w.player.id ? sim.w.duty?.strategy ?? 'hold' : strategyFor(sim, nation, chance, left);
  const plans: [Strategy, Strategy] = [choose(a, share, morale[0]), choose(d, 10000 - share, morale[1])];
  const front = frontline(sim, d);
  // 两国各凭国都地形的长短处，占便宜的兵力和功力多一分。仗在守方前线打，属性加成按那里算。
  const edges = ([[a, plans[0], true], [d, plans[1], false]] as const).map(([nation, plan, attacking]) =>
    nationEdge(provinceNature(sim.c, sim.settlement(nation.capital).province), { attacking, plan, months: sim.w.month - war.declared })) as [number, number];
  const weigh = (value: number, edge: number): number => Math.floor((value * (100 + edge * NATION_EDGE.strength)) / 100);
  const odds = Math.floor((10000 * weigh(power, edges[0])) / Math.max(1, weigh(power, edges[0]) + weigh(guard, edges[1])));
  const { won, reports, fought } = campaign(sim, war, a, d, plans, odds, volunteer, { province: front.province, edges });
  war.score += won ? 1 : -1;
  trample(sim, war);
  const [winner, loser] = won ? [a, d] : [d, a];
  // 战意：败仗、倒下的人、缺粮和对方的方略都在消磨。撤退的一方只掉战意，不死人。
  ([['A', 0, shortA], ['D', 1, shortD]] as const).forEach(([side, index, short]) => {
    const dread = [a, d][1 - index].customs.captives === 'noquarter' ? CUSTOMS.dread : 0;
    morale[index] -= toll(plans[index], plans[1 - index], (side === 'A') === won, fallenOf(reports, side), short) + dread * fallenOf(reports, side);
  });
  // 围困耗守方的粮，袭扰耗对方的料。
  ([[a, plans[1]], [d, plans[0]]] as const).forEach(([nation, foe]) => {
    const { stock } = sim.settlement(nation.capital);
    if (foe === 'siege') stock.food = Math.max(0, stock.food - 2);
    if (foe === 'harass') stock.materials = Math.max(0, stock.materials - 1);
  });
  // 死伤看两边的方略：强攻伤亡大，固守、围困和袭扰小，撤退不死人。
  const heat = plans.includes('withdraw') ? 0 : Math.floor((PLANS[plans[0]].losses + PLANS[plans[1]].losses) / 2);
  const lose = (settlement: Settlement, rate: number): number => {
    if (heat === 0) return 0;
    const bp = Math.floor((rate * heat) / 10000);
    const lost = Math.min(settlement.population, Math.max(1, Math.floor((settlement.population * bp) / 10000)));
    settlement.population -= lost;
    sim.w.casualties += lost;
    return lost;
  };
  const biggest = (nation: Nation): Settlement => nation.members.map((id) => sim.settlement(id)).sort((x, y) => y.population - x.population || byText(x.id, y.id))[0];
  // 有援军时，守方的死伤由两国各担一半。
  const bear = (nation: Nation, settlement: Settlement, bp: number): number =>
    nation === d && helper !== null ? lose(settlement, bp / 2) + lose(biggest(helper.nation), bp / 2) : lose(settlement, bp);
  const lostLoser = bear(loser, loser === d ? front : biggest(loser), rules.warLoserLossBP);
  const lostWinner = bear(winner, biggest(winner), rules.warWinnerLossBP);
  if (won) [war.casualtiesA, war.casualtiesD] = [war.casualtiesA + lostWinner, war.casualtiesD + lostLoser];
  else [war.casualtiesA, war.casualtiesD] = [war.casualtiesA + lostLoser, war.casualtiesD + lostWinner];
  loser.legitimacy = clamp(loser.legitimacy + rules.legitimacyDefeat, 0, 10000);
  winner.legitimacy = clamp(winner.legitimacy + rules.legitimacyVictory, 0, 10000);
  sim.emit('war_campaign', fought.slice(0, 2), { winner: winner.name, loser: loser.name, at: front.id, casualties: lostLoser + lostWinner, plans: [...plans], battles: reports.length }, 2);
  if (volunteer !== null) reward(sim, volunteer, winner === (volunteer.side === 'A' ? a : d), fought.includes(volunteer.person.id));
  // 一场战役里自己人被补刀太多，从此以血还血。
  ([['A', a], ['D', d]] as const).forEach(([side, nation]) => {
    const slain = reports.reduce((total, report) => total + report.killed.filter((id) => (report.winner === side ? report.winners : report.losers).includes(id)).length, 0);
    if (slain >= CUSTOMS.massacre && nation.ruler !== sim.w.player.id) sway(sim, nation, 'captives', 'noquarter', 'massacre');
  });
  for (const report of reports) for (const id of report.killed) pension(sim, sim.person(id));
  const broken = morale[0] <= 0 || morale[1] <= 0;
  war.morale = [Math.max(1, morale[0]), Math.max(1, morale[1])];
  if (broken) {
    // 两边同时扣光时，本月打输的一方算败。
    const beatenSide = morale[0] <= 0 && morale[1] <= 0 ? loser : morale[0] <= 0 ? a : d;
    const [victor, beaten] = beatenSide === d ? [a, d] : [d, a];
    war.score = victor === a ? 1 : -1;
    const prize = frontline(sim, beaten);
    // 赔款先出国库，不够由国都补。
    const owed = 30 - move(beaten.purse, victor.purse, 30);
    move(sim.settlement(beaten.capital).stock, victor.purse, Math.min(6, owed));
    endWar(sim, war, 'victory');
    beaten.members = beaten.members.filter((id) => id !== prize.id);
    victor.members.push(prize.id);
    sim.emit('settlement_taken', [], { settlement: prize.id, from: beaten.name, to: victor.name }, 3);
    if (beaten.members.length === 0) dissolve(sim, beaten, 'annexed');
    else sway(sim, beaten, 'contracts', 'levy', 'defeat');
    return;
  }
  if (war.vacantA >= 3 || war.vacantD >= 3) return endWar(sim, war, 'collapse');
  if (sim.w.month - war.declared >= 24) return endWar(sim, war, 'exhaustion');
  // 双方都由 NPC 统治且都愿意停战。
  if (a.ruler !== sim.w.player.id && d.ruler !== sim.w.player.id && sim.w.month - war.declared >= 6 && acceptsPeace(sim, war, 'A', shortA) && acceptsPeace(sim, war, 'D', shortD) && sim.chance('war', 2000)) endWar(sim, war, 'white_peace');
}

export function nationName(sim: Sim, settlement: string): string {
  const base = `${settlement.slice(0, -1)}之国`;
  return sim.w.nations.some((item) => item.name === base) ? `新${base}` : base;
}

/** 开战前掂量两国强弱，见 docs/FEUD.md。 */
export const RECKON = {
  /** 野心到这个地步的首领，打不过也敢赌。 */
  gamble: 7000,
  /** 本方兵力至少是对面的几成（百分数）。 */
  enough: 70,
  /** 一个雇来的人抵多少兵力，工钱多少，至多几个。 */
  mercenary: 3,
  price: 6,
  hired: 3,
  /** 雇人之后国都镇库至少留这么多钱。 */
  floor: 4,
} as const;

/** 进攻方在本国之外借到的力量：助阵的盟国出一半兵力，雇来的人各算一份。 */
export function backing(sim: Sim, war: Pick<War, 'aggressor' | 'defender' | 'backer' | 'mercs'>): number {
  const ally = war.backer !== undefined && allyOf(sim, war.aggressor)?.id === war.backer && warOf(sim, war.backer) === undefined ? nationById(sim, war.backer) : null;
  return (ally === null ? 0 : Math.floor(strength(sim, ally, false, false) / 2))
    + RECKON.mercenary * (war.mercs ?? []).filter((id) => sim.person(id).died === null).length;
}

/**
 * 首领决定要打之后的最后一关：打不过就先找盟友，再雇人，还是不够就不打。
 * 没有盟友的先去结盟，结成了下回再说。
 */
function muster(sim: Sim, from: Nation, to: Nation): void {
  const ruler = sim.person(from.ruler!);
  if (ruler.temper.ambition >= RECKON.gamble) return declareWar(sim, from, to);
  const own = strength(sim, from, false, false);
  const ours = passage(sim, from, to) === undefined ? own : Math.floor((own * BORROW_BP) / 10000);
  const shield = allyOf(sim, to.id) ?? overlordOf(sim, to);
  const theirs = strength(sim, to, false, true) + (shield === undefined ? 0 : Math.floor(strength(sim, shield, false, false) / 2));
  const enough = (bonus: number): boolean => (ours + bonus) * 100 >= theirs * RECKON.enough;
  if (enough(0)) return declareWar(sim, from, to);
  const ally = allyOf(sim, from.id);
  if (ally === undefined) {
    const friend = sim.w.nations.find((other) => other !== to && allianceProblem(sim, from, other) === null);
    if (friend !== undefined) return formAlliance(sim, from, friend);
  }
  const backer = ally !== undefined && warOf(sim, ally.id) === undefined ? ally.id : undefined;
  const help = backing(sim, { aggressor: from.id, defender: to.id, backer });
  const stock = from.purse;
  const enemy = new Set(to.members.map((id) => sim.settlement(id).province));
  const count = Math.min(RECKON.hired, Math.ceil((theirs * RECKON.enough - (ours + help) * 100) / (RECKON.mercenary * 100)), Math.floor((stock.coins - RECKON.floor) / RECKON.price));
  if (count <= 0 && !enough(help)) return;
  const home = new Set(from.members.map((id) => sim.settlement(id).province));
  // 本国的人本来就要出阵，雇的是外头的好手。
  const mercs = enough(help) ? [] : sim.living
    .filter((person) => !sim.isPlayer(person) && present(person) && sim.age(person) >= ADULT && person.vitality >= 500 && !home.has(person.loc) && !enemy.has(person.loc) && sim.w.nations.every((nation) => nation.ruler !== person.id) && combatXp(person) >= 200)
    .sort((a, b) => combatXp(b) - combatXp(a) || a.id - b.id)
    .slice(0, count).map((person) => person.id);
  if (!enough(help + RECKON.mercenary * mercs.length)) return;
  for (const id of mercs) {
    stock.coins -= RECKON.price;
    sim.person(id).coins += RECKON.price;
  }
  declareWar(sim, from, to);
  const war = sim.w.wars.at(-1)!;
  if (backer !== undefined) war.backer = backer;
  if (mercs.length > 0) war.mercs = mercs;
  sim.emit('war_backed', [from.ruler!, ...mercs], { from: from.name, ally: backer === undefined ? null : nationById(sim, backer).name, hired: mercs.length }, 2);
}

function nationsMonth(sim: Sim): void {
  const { w, c } = sim;
  const rules = c.rules;
  for (const nation of [...w.nations]) {
    // 某影在任到死，空缺时才推举。新君即位时人心不稳，疆域越大越严重。
    if (nation.ruler === null) {
      seatKage(sim, nation);
      if (nation.ruler !== null) rulerChanged(sim, nation);
      if (nation.ruler !== null) {
        const shaken = nation.legitimacy < CUSTOMS.shaken;
        nation.legitimacy = Math.max(0, nation.legitimacy - accessionDrop(nation, 2000 + 400 * nation.members.length));
        if (shaken) upheaval(sim, nation, 'shaken');
      }
    }
    nation.vacant = nation.ruler === null ? nation.vacant + 1 : 0;
    if (!nation.members.includes(nation.capital)) nation.capital = nation.members.map((id) => sim.settlement(id)).sort((a, b) => b.population - a.population || byText(a.id, b.id))[0].id;
    let change = nation.ruler === null ? rules.legitimacyVacant : rules.legitimacyRuler;
    const council = institutionAt(sim, nation.capital, 'council');
    if (council?.status === 'active') {
      const speaker = council.roles[0];
      change += rules.legitimacyCouncil + amount(sim, 'k09') + (speaker === null ? 0 : 10 * rankOf(sim.person(speaker), 'administrator'));
    }
    change += orderOf(sim, nation) + CUSTOMS.unrest[nation.customs.outsiders];
    change += Math.trunc((rules.legitimacyShortage * nation.members.filter((id) => sim.settlement(id).short).length) / nation.members.length);
    // 疆域越大越难治理；合法性偏离 6000 越远，回落或回升越快。
    change -= 20 * Math.max(0, nation.members.length - 3) + Math.trunc((nation.legitimacy - 6000) / 60);
    nation.legitimacy = clamp(nation.legitimacy + change, 0, 10000);
  }
  const threshold = 3000 - amount(sim, 'k10');
  for (const nation of [...w.nations]) {
    if (nation.members.length < 2 || nation.legitimacy >= threshold + 300 * Math.max(0, nation.members.length - 5) || w.nations.length >= nationCap(w)) continue;
    if (nation.lastSecession !== null && w.month - nation.lastSecession < 24) continue;
    const target = nation.members.filter((id) => id !== nation.capital).sort(byText).find((id) => {
      const holder = w.offices.find((item) => item.settlement === id)?.holder;
      if (holder === null || holder === undefined || holder === w.player.id) return false;
      const clan = sim.person(holder).clan;
      return clan !== null && clan !== nation.clan && w.clans.some((item) => item.id === clan && item.leader !== null);
    });
    if (target === undefined || !sim.chance('secession', rules.secessionBP)) continue;
    const holder = sim.person(w.offices.find((item) => item.settlement === target)!.holder!);
    nation.members = nation.members.filter((id) => id !== target);
    nation.lastSecession = w.month;
    const settlement = sim.settlement(target);
    const created: Nation = {
      id: sim.nextId('n'), name: nationName(sim, settlement.name), capital: target, members: [target], clan: holder.clan!, legitimacy: 5000, customs: customsFor(sim.c, settlement.province, w.month),
      ruler: null, vacant: 0, founded: w.month, lastSecession: null, purse: { coins: 0 }, tax: 'mid',
    };
    w.nations.push(created);
    splitPurse(nation, created);
    splitHomes(sim, nation.id, created.id);
    seatKage(sim, created);
    const [first, second] = nationPair(created.id, nation.id);
    w.truces.push({ a: first, b: second, until: w.month + 24 });
    sim.emit('nation_formed', [holder.id], { name: created.name, from: nation.name, settlement: target }, 3);
    upheaval(sim, nation, 'split');
    break;
  }
  // 归附：难以为继的单城小国并入稳固的邻国。
  for (const nation of [...w.nations]) {
    if (nation.members.length !== 1 || nation.legitimacy >= 1500 || nation.ruler === w.player.id || warOf(sim, nation.id) !== undefined || w.month - nation.founded < 24) continue;
    const host = w.nations.filter((other) => other !== nation && other.legitimacy >= 5000 && warOf(sim, other.id) === undefined && adjacent(sim, nation, other)).sort((a, b) => b.legitimacy - a.legitimacy || byText(a.id, b.id))[0];
    if (host === undefined || !sim.chance('secession', 500)) continue;
    host.members.push(...nation.members);
    sim.emit('nation_joined', [], { name: nation.name, to: host.name, settlement: nation.capital }, 3);
    nation.members = [];
    dissolve(sim, nation, 'joined');
    break;
  }
  w.truces = w.truces.filter((item) => item.until > w.month);
  alliancesMonth(sim);
  vassalMonth(sim);
  customsMonth(sim);
  for (const war of [...w.wars]) if (w.wars.includes(war)) warMonth(sim, war);
  peaceMonth(sim);
  for (const nation of [...w.nations]) {
    if (nation.ruler === null || nation.ruler === w.player.id || warOf(sim, nation.id) !== undefined) continue;
    const capital = sim.settlement(nation.capital);
    const envied = topVillage(sim);
    // 榜首忍村树大招风：有理由开战时先打它的主意，劲头也更大。
    const target = [...w.nations].sort((a, b) => Number(b.id === envied) - Number(a.id === envied)).find((other) => warProblem(sim, nation, other) === null && (
      nation.legitimacy < 4000 || sim.person(nation.ruler!).temper.ambition >= 6500
      || other.members.some((id) => {
        const holder = w.offices.find((item) => item.settlement === id)?.holder;
        return holder !== null && holder !== undefined && sim.person(holder).clan === nation.clan;
      })
      || (capital.stock.food < 6 && sim.settlement(other.capital).stock.food >= capital.stock.food * 3)));
    // 首领的野心越大越容易开战。
    if (target === undefined) continue;
    const zeal = (passage(sim, nation, target) === undefined ? 1 : ALLIANCE.passageZeal) * (target.id === envied ? POWERS.zeal : 1);
    if (sim.chance('war', Math.floor((zeal * rules.warBP * (5000 + sim.person(nation.ruler).temper.ambition)) / 10000))) muster(sim, nation, target);
  }
}

export function civicsMonth(sim: Sim): void {
  institutionsMonth(sim);
  knowledgeMonth(sim);
  villagesMonth(sim);
  nationsMonth(sim);
}

export const routeMonths = (sim: Sim, from: string, to: string): number => findPath(sim.c, from, to)?.months ?? 99;
