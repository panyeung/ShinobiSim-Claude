import type { KnowledgeState, Person, Study } from '../types';
import { present, rankOf, type Sim } from '../sim';
import { LIMITS, RESEARCH_MIN_XP } from './civics';
import { academyAt, SCROLL } from './supernatural';
import { studyOf } from './gives';

/** 自费钻研：每月交给学院的钱；离开或付不起超过 lapse 个月，攒下的就作废。 */
export const STUDY = { fee: 1, lapse: 6, least: 48 } as const;

const stateOf = (sim: Sim, knowledge: string): KnowledgeState | undefined => sim.w.knowledge.find((item) => item.id === knowledge);

/** 还不懂的要从头研成；已经有人懂的是精研，花的工夫多一倍。 */
export function studyNeed(sim: Sim, knowledge: string): number {
  const points = sim.c.get('knowledge', knowledge).points;
  return Math.max(STUDY.least, stateOf(sim, knowledge)?.status === 'known' ? points * 2 : points);
}

/** 一个人钻研每月能攒多少。 */
export const studyPoints = (sim: Sim, person: Person): number =>
  Math.min(12, 4 + Math.floor(person.skills.scholarship / 100)) + rankOf(person, 'researcher') + studyOf(sim, person.loc);

export function studyProblem(sim: Sim, person: Person, knowledge: string): string | null {
  const item = stateOf(sim, knowledge);
  if (item === undefined) return 'KNOWLEDGE_NOT_RESEARCHABLE';
  if (sim.w.study?.person === person.id && sim.w.study.knowledge === knowledge) return 'STUDY_UNDERWAY';
  if (!present(person)) return 'CHARACTER_UNAVAILABLE';
  if (person.skills.scholarship < RESEARCH_MIN_XP) return 'SKILL_TOO_LOW';
  if (academyAt(sim, person.loc) === undefined) return 'NO_ACADEMY';
  if (item.status === 'known') {
    if (item.refined !== undefined) return 'KNOWLEDGE_REFINED';
    // 禁卷没读过的人，谈不上精研。
    if (knowledge === SCROLL.knowledge && !item.carriers.includes(person.id)) return 'SCROLL_UNREAD';
  } else if (sim.c.get('knowledge', knowledge).needs.some((id) => !sim.knows(id))) return 'KNOWLEDGE_NOT_RESEARCHABLE';
  return person.coins < STUDY.fee ? 'INSUFFICIENT_COINS' : null;
}

export function beginStudy(sim: Sim, person: Person, knowledge: string): void {
  sim.w.study = { person: person.id, knowledge, points: 0, away: 0 };
  sim.emit('study_begun', [person.id], { knowledge, again: stateOf(sim, knowledge)!.status === 'known' }, 2);
}

function finish(sim: Sim, person: Person, item: KnowledgeState, study: Study): void {
  const def = sim.c.get('knowledge', study.knowledge);
  const settlement = academyAt(sim, person.loc)!.settlement;
  // 没有数值作用的学问，钻研出来的是名声。
  const plain = def.amount === 0 && def.helps === undefined;
  const refine = item.status === 'known';
  const again = item.invented !== null || def.initial;
  if (refine) item.refined = person.id;
  else Object.assign(item, { status: 'known', invented: sim.w.month, inventor: person.id });
  if (!item.carriers.includes(person.id)) {
    // 传承人满了：最后一位让出位置。
    if (item.carriers.length >= LIMITS.carriers) item.carriers.pop();
    item.carriers.push(person.id);
  }
  sim.addXp(person, 'scholarship', 120);
  sim.fame(person, plain ? 200 : 120);
  const event = refine
    ? sim.emit('knowledge_refined', [person.id], { knowledge: def.id, settlement }, 3)
    : sim.emit('knowledge_invented', [person.id], { knowledge: def.id, again, settlement }, 3);
  sim.remember(person, event, 10000);
}

/** 每月记一笔。只有受控角色会钻研，旁人从不精研。 */
export function studyMonth(sim: Sim): void {
  const study = sim.w.study;
  if (study === undefined) return;
  const person = sim.person(study.person);
  const item = stateOf(sim, study.knowledge)!;
  // 换了人、人不在了，或旁人抢先精研过：作罢。
  if (sim.w.player.id !== person.id || person.died !== null || item.refined !== undefined) {
    delete sim.w.study;
    return;
  }
  if (!present(person) || academyAt(sim, person.loc) === undefined || person.coins < STUDY.fee) {
    study.away += 1;
    if (study.away <= STUDY.lapse) return;
    delete sim.w.study;
    sim.emit('study_dropped', [person.id], { knowledge: study.knowledge }, 2);
    return;
  }
  study.away = 0;
  person.coins -= STUDY.fee;
  sim.settlement(academyAt(sim, person.loc)!.settlement).stock.coins += STUDY.fee;
  study.points += studyPoints(sim, person);
  if (study.points < studyNeed(sim, study.knowledge)) return;
  delete sim.w.study;
  finish(sim, person, item, study);
}
