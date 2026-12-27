/**
 * 村子人口：每季按粮食、战争、疫病涨落。收入（村库物产）与兵力本来就按人口算。见 docs/POPULATION.md。
 */
import type { Sim } from '../sim';
import type { PopCause, Settlement } from '../types';

/** 每季的增减（万分比）与上下限。 */
export const POPULATION = {
  grow: 50, plenty: 25, plentyFood: 100,
  hunger: 100, war: 25,
  /** 省里每个热病病人减这么多，最多减到 fever.most。 */
  fever: 30, feverMost: 150,
  /** 长到这么多就不再长；少到这么多就不再掉。 */
  most: 3000, least: 100,
  /** 比一千人每多这么多，每月多吃一份粮；少了则少吃。 */
  headsPerFood: 500,
} as const;

/** 人口带来的每月口粮增减。 */
export const extraFood = (town: Settlement): number => Math.trunc((town.population - 1000) / POPULATION.headsPerFood);

function quarter(sim: Sim, town: Settlement): void {
  const nation = sim.nationOf(town.id)?.id;
  const sick = sim.living.filter((person) => person.loc === town.province && person.conditions.some((item) => item.kind === 'fever')).length;
  const causes: PopCause[] = [];
  let bp = 0;
  if (town.short) {
    bp -= POPULATION.hunger;
    causes.push('hunger');
  } else {
    bp += POPULATION.grow + (town.stock.food > POPULATION.plentyFood ? POPULATION.plenty : 0);
    causes.push('fed');
  }
  if (nation !== undefined && sim.w.wars.some((war) => war.aggressor === nation || war.defender === nation)) {
    bp -= POPULATION.war;
    causes.push('war');
  }
  if (sick > 0) {
    bp -= Math.min(POPULATION.feverMost, POPULATION.fever * sick);
    causes.push('fever');
  }
  const raw = Math.trunc((town.population * bp) / 10000);
  const next = raw > 0 ? Math.max(town.population, Math.min(POPULATION.most, town.population + raw)) : Math.min(town.population, Math.max(POPULATION.least, town.population + raw));
  const delta = next - town.population;
  town.population = next;
  town.trend = { delta, causes };
  if (delta !== 0) sim.w.popChange = (sim.w.popChange ?? 0) + delta;
}

export function populationMonth(sim: Sim): void {
  if (sim.w.month % 3 !== 0) return;
  for (const town of sim.w.settlements) quarter(sim, town);
}
