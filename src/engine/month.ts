import type { DeathCause, Person } from './types';
import type { Sim } from './sim';
import { diseaseMonth, escapeMonth, healersMonth, mortalityRisk, recoverMonth } from './systems/health';
import { heirsOf, resolveDeaths } from './systems/death';
import { escort } from './systems/captivity';
import { economyMonth } from './systems/economy';
import { treasuryMonth } from './systems/treasury';
import { activitiesMonth } from './systems/activity';
import { contractsMonth, pursuitMonth } from './systems/jobs';
import { clanMonth } from './systems/clan';
import { estateMonth } from './systems/estate';
import { politicsMonth } from './systems/politics';
import { careersMonth } from './systems/careers';
import { ninjaMonth } from './systems/ninja';
import { mature } from './systems/talent';
import { civicsMonth } from './systems/civics';
import { rogueMonth } from './systems/rogue';
import { homeMonth } from './systems/nationality';
import { studyMonth } from './systems/study';
import { dutyMonth } from './systems/duty';
import { npcConfront, npcExplore, power, supernaturalMonth } from './systems/supernatural';
import { duelsMonth } from './systems/feud';
import { examMonth } from './systems/exam';
import { schoolMonth } from './systems/school';
import { mentorMonth } from './systems/mentor';
import { squadMonth } from './systems/squad-month';
import { tailedMonth } from './systems/tailed';
import { decisionsMonth } from './systems/decide';
import { courtshipMonth } from './systems/courtship';
import { armsMonth, claim, defaultPick } from './systems/gear';
import { craftMonth, purchase } from './systems/crafting';
import { familyMonth } from './systems/family';
import { lifeMonth } from './systems/life';
import { storyMonth } from './systems/story';
import { bloodMonth } from './systems/blood';
import { settleCharge } from './systems/legacy';
import { beliefsMonth } from './systems/beliefs';
import { rulesMonth, scenarioMonth } from './systems/rules';

export interface MonthOutcome { rulePause: boolean; scenarioDone: boolean }

/** 推进一个月。阶段顺序是规则的一部分，改动会改变所有结果。 */
export function runMonth(sim: Sim, prehistory = false): MonthOutcome {
  sim.w.month += 1;
  sim.w.acted = {};
  // 上个月没挑的缴获，照事先勾好的拿。
  for (const spoil of [...sim.w.spoils]) claim(sim, spoil, defaultPick(sim, spoil), heirsOf(sim, spoil.from));
  recoverMonth(sim);
  diseaseMonth(sim);
  activitiesMonth(sim);
  escapeMonth(sim);
  economyMonth(sim);
  treasuryMonth(sim);
  const dying: { person: Person; cause: DeathCause }[] = [];
  for (const person of sim.living) {
    const risk = mortalityRisk(sim, person);
    if (sim.chance('mortality', risk.age)) dying.push({ person, cause: 'age' });
    else if (sim.chance('mortality', risk.illness)) dying.push({ person, cause: 'illness' });
  }
  resolveDeaths(sim, dying);
  politicsMonth(sim);
  clanMonth(sim);
  estateMonth(sim);
  healersMonth(sim);
  contractsMonth(sim);
  pursuitMonth(sim, (person) => power(sim, person));
  rogueMonth(sim, (person) => power(sim, person));
  duelsMonth(sim, (person) => power(sim, person));
  examMonth(sim, (person) => power(sim, person));
  schoolMonth(sim);
  squadMonth(sim);
  if (!prehistory) tailedMonth(sim, (person) => power(sim, person));
  npcExplore(sim);
  npcConfront(sim, prehistory);
  decisionsMonth(sim);
  careersMonth(sim);
  for (const person of sim.living) mature(person, sim.age(person));
  ninjaMonth(sim);
  civicsMonth(sim);
  homeMonth(sim);
  studyMonth(sim);
  if (!prehistory) dutyMonth(sim);
  supernaturalMonth(sim);
  familyMonth(sim);
  bloodMonth(sim);
  if (!prehistory) courtshipMonth(sim);
  craftMonth(sim);
  armsMonth(sim, purchase);
  lifeMonth(sim, prehistory);
  if (!prehistory) storyMonth(sim);
  beliefsMonth(sim);
  mentorMonth(sim);
  const rulePause = rulesMonth(sim, prehistory);
  const scenarioDone = prehistory ? false : scenarioMonth(sim);
  settleCharge(sim);
  escort(sim);
  return { rulePause, scenarioDone };
}
