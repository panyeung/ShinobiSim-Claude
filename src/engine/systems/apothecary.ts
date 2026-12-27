/**
 * 药与毒：用药材照医术里的方子配药配毒，服用、下毒和出售，以及囤药。药材本身走 supply.ts。见 docs/MEDICINE.md。
 */
import { present, type Sim } from '../sim';
import { POTION_IDS, type GoodId, type Person, type PotionId } from '../types';
import { clamp } from '../util';
import { artsOf } from './medicine';
import { conditionOf, poison } from './health';
import { adjust, held, priceAt, stockOf, SUPPLY } from './supply';

export interface Potion { name: string; desc: string; herb: GoodId; need: number; art: string; skill: number; price: number; harm?: true }

export const POTIONS: Record<PotionId, Potion> = {
  salve: { name: '伤药', desc: '敷上以后伤少养两个月。', herb: 'herbWound', need: 1, art: 'surgery1', skill: 0, price: 3 },
  antidote: { name: '解毒丸', desc: '解寻常的毒，解不了奇毒。', herb: 'herbAntidote', need: 1, art: 'antidote1', skill: 0, price: 4 },
  febrifuge: { name: '退热散', desc: '八成能退热病。', herb: 'herbFever', need: 1, art: 'epidemic1', skill: 0, price: 3 },
  venom: { name: '毒药', desc: '下在同地的人身上，叫对方中毒。', herb: 'herbPoison', need: 1, art: 'antidote1', skill: 400, price: 5, harm: true },
  bane: { name: '奇毒', desc: '六个月内解不了会送命，只有抽毒术解得了。', herb: 'herbPoison', need: 3, art: 'antidote2', skill: 800, price: 15, harm: true },
};

export const APOTHECARY = {
  energy: 100,
  hold: 9,
  febrifugeBP: 8000,
  /** 下毒得手不被发觉的基本把握。 */
  stealthBP: 5000,
  /** 奇毒发作到送命的月数。 */
  baneMonths: 6,
  /** 旁人下奇毒：心够狠、仇够深的医师每月的机会（万分比）。 */
  assassinBP: 20,
  rivalry: 6000,
  empathy: 3000,
  /** 野心大的人闹病时囤药的机会。 */
  hoardBP: 200,
  hoardCoins: 20,
} as const;

export const potionsHeld = (person: Person, id: PotionId): number => person.potions?.[id] ?? 0;

function change(person: Person, id: PotionId, amount: number): void {
  const next = potionsHeld(person, id) + amount;
  if (next > 0) (person.potions ??= {})[id] = next;
  else if (person.potions !== undefined) {
    delete person.potions[id];
    if (Object.keys(person.potions).length === 0) delete person.potions;
  }
}

export function brewProblem(_sim: Sim, actor: Person, id: PotionId): string | null {
  if (!POTION_IDS.includes(id)) return 'INVALID_VALUE';
  const potion = POTIONS[id];
  if (!artsOf(actor).includes(potion.art)) return 'POTION_RECIPE';
  if (actor.skills.medicine < potion.skill) return 'SKILL_TOO_LOW';
  if (held(actor, potion.herb) < potion.need) return 'GOODS_NOT_HELD';
  if (potionsHeld(actor, id) >= APOTHECARY.hold) return 'GOODS_FULL';
  return actor.energy < APOTHECARY.energy ? 'INSUFFICIENT_ENERGY' : null;
}

export function brew(sim: Sim, actor: Person, id: PotionId): void {
  const potion = POTIONS[id];
  adjust(actor, potion.herb, -potion.need);
  actor.energy -= APOTHECARY.energy;
  change(actor, id, 1);
  sim.addXp(actor, 'medicine', 10);
  sim.emit('brewed', [actor.id], { potion: id }, sim.isPlayer(actor) ? 2 : 1);
}

export function useProblem(_sim: Sim, actor: Person, id: PotionId, target: Person): string | null {
  if (!POTION_IDS.includes(id)) return 'INVALID_VALUE';
  if (potionsHeld(actor, id) < 1) return 'POTION_NONE';
  if (!present(actor) || target.died !== null || target.loc !== actor.loc) return 'PARTNER_UNAVAILABLE';
  if (POTIONS[id].harm) {
    if (target.id === actor.id || !present(target)) return 'PARTNER_UNAVAILABLE';
    return conditionOf(target, id === 'bane' ? 'bane' : 'poison') === undefined ? null : 'ALREADY_ACTED';
  }
  const needed = id === 'salve' ? target.injuries.length > 0 : conditionOf(target, id === 'antidote' ? 'poison' : 'fever') !== undefined;
  return needed ? null : 'TREATMENT_NOT_NEEDED';
}

/** 下毒：得手与否看身手；被发觉时结仇、坏名声。 */
function slip(sim: Sim, actor: Person, id: PotionId, target: Person): void {
  const quiet = sim.chance('medical', clamp(APOTHECARY.stealthBP + Math.floor((actor.attr.agi - target.attr.foc) / 2), 1000, 9000));
  if (!quiet) {
    sim.relate(target.id, actor.id, { rivalry: 3000, trust: -3000 });
    sim.fame(actor, -50);
    sim.emit('poison_caught', [actor.id, target.id], {}, sim.isPlayer(actor) || sim.isPlayer(target) ? 3 : 2);
    return;
  }
  if (id === 'bane') {
    target.conditions.push({ kind: 'bane', severity: 3, since: sim.w.month, until: sim.w.month + APOTHECARY.baneMonths, calm: 0 });
    sim.emit('illness', [target.id], { kind: 'bane', severity: 3 }, sim.isPlayer(target) ? 3 : 2);
  } else poison(sim, target, 2);
  if (sim.isPlayer(actor)) sim.emit('poison_slipped', [actor.id, target.id], {}, 2);
}

export function use(sim: Sim, actor: Person, id: PotionId, target: Person): void {
  change(actor, id, -1);
  if (POTIONS[id].harm) return slip(sim, actor, id, target);
  let worked = true;
  if (id === 'salve') {
    for (const injury of target.injuries) {
      injury.months = Math.max(1, injury.months - 2);
      injury.tended = true;
    }
  } else {
    const kind = id === 'antidote' ? 'poison' : 'fever';
    worked = id === 'antidote' || sim.chance('medical', APOTHECARY.febrifugeBP);
    if (worked) target.conditions = target.conditions.filter((item) => item.kind !== kind);
  }
  if (actor.id !== target.id && worked) sim.relate(target.id, actor.id, { trust: 200, obligation: 200 });
  sim.emit('potion_used', [actor.id, target.id], { potion: id, worked }, sim.isPlayer(actor) || sim.isPlayer(target) ? 2 : 1);
}

export const potionPrice = (id: PotionId): number => POTIONS[id].price;

/** 药卖给当地市面，医院用得上；毒只有黑市收。 */
export function sellPotionProblem(sim: Sim, actor: Person, id: PotionId): string | null {
  if (!POTION_IDS.includes(id)) return 'INVALID_VALUE';
  if (potionsHeld(actor, id) < 1) return 'POTION_NONE';
  const town = present(actor) ? sim.mainSettlement(actor.loc) : undefined;
  if (town === undefined) return 'GEAR_NO_SHOP';
  if (POTIONS[id].harm && !sim.w.underground?.markets.some((item) => item.settlement === town.id)) return 'POTION_NO_BUYER';
  return town.stock.coins < potionPrice(id) ? 'GOODS_UNWANTED' : null;
}

export function sellPotion(sim: Sim, actor: Person, id: PotionId): void {
  const town = sim.mainSettlement(actor.loc)!;
  town.stock.coins -= potionPrice(id);
  actor.coins += potionPrice(id);
  change(actor, id, -1);
  // 供给公立医院的好药也长一点医名。
  if (!POTIONS[id].harm && sim.w.hospitals?.some((item) => item.settlement === town.id && item.owner === undefined) && actor.doctor !== undefined) actor.doctor.fame = Math.min(1000, actor.doctor.fame + 1);
  sim.emit('potion_sold', [actor.id], { potion: id, paid: potionPrice(id) }, 1);
}

/** 每月：心狠的医师对仇人下奇毒；野心大的趁闹病囤药，断货时抛出。 */
export function apothecaryMonth(sim: Sim): void {
  for (const person of sim.living) {
    if (sim.isPlayer(person) || !present(person)) continue;
    if (person.temper.empathy < APOTHECARY.empathy && person.skills.medicine >= POTIONS.bane.skill && artsOf(person).includes(POTIONS.bane.art)) {
      const town = sim.mainSettlement(person.loc);
      const foe = sim.living.find((other) => other.id !== person.id && other.loc === person.loc && present(other) && conditionOf(other, 'bane') === undefined && sim.relation(person.id, other.id).rivalry >= APOTHECARY.rivalry);
      if (town !== undefined && foe !== undefined && stockOf(town, 'herbPoison') >= POTIONS.bane.need && sim.chance('medical', APOTHECARY.assassinBP)) {
        adjust(town, 'herbPoison', -POTIONS.bane.need);
        slip(sim, person, 'bane', foe);
      }
    }
    if (person.temper.ambition >= 7000) hoard(sim, person);
  }
}

function hoard(sim: Sim, person: Person): void {
  const town = sim.mainSettlement(person.loc);
  if (town === undefined) return;
  if (held(person, 'herbFever') > 0 && stockOf(town, 'herbFever') === 0) {
    const price = priceAt(sim, town, 'herbFever');
    if (town.stock.coins >= price) {
      town.stock.coins -= price;
      person.coins += price;
      adjust(person, 'herbFever', -1);
      adjust(town, 'herbFever', 1);
    }
    return;
  }
  if (person.coins < APOTHECARY.hoardCoins || held(person, 'herbFever') >= SUPPLY.hold / 4 || stockOf(town, 'herbFever') < 2) return;
  if (!sim.living.some((other) => other.loc === person.loc && conditionOf(other, 'fever') !== undefined) || !sim.chance('medical', APOTHECARY.hoardBP)) return;
  const price = priceAt(sim, town, 'herbFever');
  person.coins -= price;
  town.stock.coins += price;
  adjust(town, 'herbFever', -1);
  adjust(person, 'herbFever', 1);
}
