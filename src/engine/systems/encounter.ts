/**
 * 找上受控角色的架：仇家伏击、办差路上的冲突、慕名来请切磋。规则见 docs/DUEL.md。
 */
import type { Order, Person } from '../types';
import { present, type Sim } from '../sim';
import { BOUT, worth } from './bout';
import { senseOdds, wardIn } from './ways';
import { fighterProblem, HOSTILE_AGE, runCombat } from './combat';

export const ENCOUNTER = {
  /** 每月找上门的几率（万分比）。 */
  ambushBP: 1200, missionBP: 1000, visitBP: 600,
  grudge: 3000,
  /** 有点名气或办过些事，才有人慕名来。 */
  renown: 50, deeds: 5,
  ambition: 4000,
  vitality: 500,
};

/** 伏击和路上的冲突：打伤为止，有血仇的才会擒人、下死手。 */
const BRAWL: Order[] = [
  { when: 'vitality_below', action: 'retreat', threshold: 300, technique: null },
  { when: 'always', action: 'strike', threshold: 0, technique: null },
  { when: 'always', action: 'advance', threshold: 0, technique: null },
  { when: 'always', action: 'guard', threshold: 0, technique: null },
];

const hurt = (person: Person): boolean => person.injuries.some((injury) => injury.level >= 2);

export function encounterMonth(sim: Sim, power: (person: Person) => number): void {
  const id = sim.w.player.id;
  if (id === null || sim.w.challenge !== undefined) return;
  const me = sim.person(id);
  if (sim.age(me) < HOSTILE_AGE || me.vitality < ENCOUNTER.vitality || hurt(me) || !present(me) || fighterProblem(sim, me, 'hostile') !== null) return;
  const here = sim.living.filter((person) => person.id !== id && person.loc === me.loc && present(person) && sim.age(person) >= HOSTILE_AGE
    && person.vitality >= 700 && !hurt(person) && fighterProblem(sim, person, 'hostile') === null);
  if (here.length === 0) return;
  const grudge = (person: Person): number => sim.relation(person.id, id).rivalry;
  const fight = (foe: Person, cause: 'ambush' | 'mission'): void => {
    sim.emit('encounter', [id, foe.id], { cause }, 3);
    const orders: Record<number, Order[]> = { [id]: sim.w.player.orders };
    if (grudge(foe) < BOUT.blood) orders[foe.id] = BRAWL;
    runCombat(sim, { mode: 'hostile', objective: 'defeat', sides: [[foe.id], [id]], orders, cause }, power);
  };

  const enemies = here.filter((person) => grudge(person) >= ENCOUNTER.grudge).sort((a, b) => grudge(b) - grudge(a) || a.id - b.id);
  // 本国结界护着的地方，伏击少一半。
  const warded = wardIn(sim, me.loc) > 0 ? 2 : 1;
  if (enemies.length > 0 && sim.chance('encounter', Math.floor(ENCOUNTER.ambushBP / warded))) {
    const sensed = senseOdds(me);
    if (sensed > 0 && sim.chance('way', sensed)) return void sim.emit('ambush_sensed', [id, enemies[0].id], {}, 3);
    return fight(enemies[0], 'ambush');
  }

  if (sim.w.contracts.some((item) => item.taker === id)) {
    // 办着差事时容易撞上叛忍和别国的忍者。
    const outlaws = new Set((sim.w.rogues ?? []).map((item) => item.person));
    const strangers = here.filter((person) => outlaws.has(person.id) || (person.ninja >= 1 && me.nation !== null && person.nation !== null && person.nation !== me.nation));
    if (strangers.length > 0 && sim.chance('encounter', ENCOUNTER.missionBP)) return fight(sim.pick('encounter', strangers), 'mission');
  }

  if (me.renown < ENCOUNTER.renown && me.deeds < ENCOUNTER.deeds) return;
  const admirers = here.filter((person) => person.ninja >= 1 && person.temper.ambition >= ENCOUNTER.ambition && grudge(person) < ENCOUNTER.grudge
    && sim.relation(person.id, id).trust > -1000 && Math.abs(worth(person) - worth(me)) <= 2000);
  if (admirers.length === 0 || !sim.chance('encounter', ENCOUNTER.visitBP)) return;
  const guest = sim.pick('encounter', admirers);
  sim.w.challenge = { from: guest.id, to: id, player: id, side: 1, mode: 'sparring', ours: [], theirs: [], hired: [], expires: sim.w.month + 1 };
  sim.emit('duel_challenge', [id, guest.id, id], { target: true, friendly: true }, 3);
}
