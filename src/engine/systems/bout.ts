/**
 * 受控角色打完一场之后的后果，以及打斗对体力的要求。规则见 docs/DUEL.md。
 * 只管受控角色在场的野外交手；电脑之间、战场和考场照旧。
 */
import type { Person } from '../types';
import { COMBAT_SKILLS } from '../types';
import { masteryBP, type Sim } from '../sim';
import { needXp } from './nature';
import { bodyReady } from './grade';
import { SEAL_ART } from './tailed';

export const BOUT = {
  /** 主动动手一次费的体力。 */
  energy: 100,
  /** 分量高出或低出这么多算强敌、欺弱。 */
  stronger: 500, weaker: 2500,
  renown: { sparring: 10, hostile: 15, upset: 25, villain: 10, loss: 10, bully: 10 },
  /** 从对手的招里悟到一手的几率（万分比）。 */
  learnBP: { upset: 2500, brink: 1500, plain: 300 },
  /** 动手的电脑把受控角色当死敌的仇怨：到了才会下死手。 */
  blood: 6000,
};

/** 一个人在江湖上的分量：最拿手的本事、忍者等级和名声。 */
export const worth = (person: Person): number =>
  masteryBP(Math.max(...COMBAT_SKILLS.map((skill) => person.skills[skill]))) + person.ninja * 1000 + Math.abs(person.renown) * 3;

/** 这一场长不长本事：同一个对手一个月里只有头一场算。 */
export const stale = (sim: Sim, foes: readonly Person[]): boolean => foes.every((foe) => sim.acted(`bout/${foe.id}`));

export interface Bout { hero: Person; foes: Person[]; hostile: boolean; won: boolean; lost: boolean; /** 对手使出过的招。 */ seen: string[]; /** 打完时受控角色只剩一口气。 */ brink: boolean }

/** 记下输赢：名声增减，也可能从对手身上悟到一招。 */
export function aftermath(sim: Sim, bout: Bout): void {
  const { hero, foes } = bout;
  for (const foe of foes) sim.markActed(`bout/${foe.id}`);
  if (hero.died !== null) return;
  const best = Math.max(...foes.map(worth));
  const upset = bout.won && best > worth(hero) + BOUT.stronger;
  const bully = bout.won && bout.hostile && worth(hero) > best + BOUT.weaker;
  const gain = BOUT.renown;
  let renown = 0;
  if (bully) renown = -gain.bully;
  else if (bout.won && bout.hostile) renown = gain.hostile + (upset ? gain.upset : 0) + (foes.some((foe) => foe.renown < 0) ? gain.villain : 0);
  else if (upset) renown = gain.sparring;
  else if (bout.lost && bout.hostile) renown = -gain.loss;
  if (renown !== 0) sim.fame(hero, renown);
  let learned: string | null = null;
  const bp = upset ? BOUT.learnBP.upset : bout.brink ? BOUT.learnBP.brink : BOUT.learnBP.plain;
  const open = hero.captive !== null ? [] : bout.seen.filter((id) => {
    const technique = sim.c.techniques.find((item) => item.id === id);
    return technique !== undefined && technique.clan === null && technique.blood === undefined && id !== SEAL_ART && !hero.techniques.includes(id)
      && needXp(hero, technique) <= hero.skills[technique.skill] && bodyReady(hero, technique);
  });
  if (open.length > 0 && sim.chance('aftermath', bp)) {
    learned = sim.pick('aftermath', [...new Set(open)].sort());
    hero.techniques.push(learned);
  }
  if (renown !== 0 || learned !== null) sim.emit('duel_aftermath', [hero.id], { renown, technique: learned }, learned === null ? 2 : 3);
}
