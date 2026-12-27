/**
 * 工坊、徒弟与秘传。受控角色和旁人走同一套规则。见 docs/CRAFT.md。
 * 家族的锻造坊当作归家族所有的工坊：坊里打理的人互相帮工。
 */
import { present, type Sim } from '../sim';
import { GEAR_IDS, type GearId, type GoodId, type Person, type Secret, type Workshop } from '../types';
import { byText } from '../util';
import { addLine, craftRank, lineRank, lineStats, RECIPES, WORK_NAMES } from './crafting';
import { GEAR } from './gear';
import { adjust, held , RARE_IDS } from './supply';
import { move, sink, TREASURY } from './treasury';

export const WORKSHOP = {
  coins: 30,
  materials: 8,
  /** 徒弟的年纪下限。 */
  apprenticeAge: 144,
  /** 每几个帮手省一个月，工期最短一个月。 */
  helpers: 2,
  /** 徒弟每月跟着长的手艺经验。 */
  xp: 4,
  /** 旁人每月开坊、收徒、传秘传的机会（万分比）。 */
  openBP: 200,
  joinBP: 150,
  passBP: 150,
  deviseBP: 30,
  deviseEnergy: 200,
  /** 一个人至多创几种秘传。 */
  secrets: 3,
  holders: 12,
} as const;

export const workshops = (sim: Sim): Workshop[] => sim.w.workshops ?? [];
export const workshopOf = (sim: Sim, owner: number): Workshop | undefined => workshops(sim).find((item) => item.owner === owner);
export const masterOf = (sim: Sim, apprentice: number): Workshop | undefined => workshops(sim).find((item) => item.apprentices.includes(apprentice));

/** 此人开工时手边的帮手：自己铺里的徒弟，加上同在家族锻造坊打理的人。 */
export function helpersOf(sim: Sim, crafter: Person): Person[] {
  const own = workshopOf(sim, crafter.id)?.apprentices ?? [];
  const forge = sim.w.clans.find((clan) => clan.id === crafter.clan)?.industries?.find((item) => item.kind === 'forge');
  const kin = forge !== undefined && forge.staff.includes(crafter.id) ? forge.staff : [];
  return [...new Set([...own, ...kin])].filter((id) => id !== crafter.id).map((id) => sim.person(id)).filter((person) => present(person) && person.loc === crafter.loc);
}

export const monthsSaved = (sim: Sim, crafter: Person): number => Math.floor(helpersOf(sim, crafter).length / WORKSHOP.helpers);

/** 开着铺子的人挣到工钱，按当地税率交一份给村库。 */
export function shopTax(sim: Sim, crafter: Person, earned: number): void {
  if (workshopOf(sim, crafter.id) === undefined) return;
  const town = sim.mainSettlement(crafter.loc);
  if (town === undefined) return;
  move(crafter, town.stock, Math.floor((earned * TREASURY.tax[sim.nationOf(town.id)?.tax ?? 'mid']) / 100));
}

const shown = (sim: Sim, ...ids: number[]): 1 | 2 => (ids.some((id) => id === sim.w.player.id) ? 2 : 1);

export function openProblem(sim: Sim, actor: Person): string | null {
  if (workshopOf(sim, actor.id) !== undefined) return 'SHOP_ALREADY';
  if (craftRank(sim, actor) < 1) return 'CRAFT_RANK_LOW';
  const town = present(actor) ? sim.mainSettlement(actor.loc) : undefined;
  if (town === undefined) return 'GEAR_NO_SHOP';
  if (actor.coins < WORKSHOP.coins) return 'INSUFFICIENT_COINS';
  return town.stock.materials < WORKSHOP.materials ? 'INSUFFICIENT_STOCK' : null;
}

export function openShop(sim: Sim, actor: Person): void {
  const town = sim.mainSettlement(actor.loc)!;
  // 做过别人徒弟的，自立门户就算出师。
  leave(sim, actor.id);
  sink(sim, actor, WORKSHOP.coins);
  town.stock.materials -= WORKSHOP.materials;
  (sim.w.workshops ??= []).push({ owner: actor.id, town: town.id, since: sim.w.month, apprentices: [] });
  sim.emit('workshop_opened', [actor.id], { settlement: town.id }, shown(sim, actor.id));
}

export function closeShop(sim: Sim, owner: number): void {
  sim.w.workshops = workshops(sim).filter((item) => item.owner !== owner);
}

export function apprenticeProblem(sim: Sim, master: Person, pupil: Person): string | null {
  if (workshopOf(sim, master.id) === undefined) return 'SHOP_NONE';
  if (master.id === pupil.id || !present(master) || !present(pupil) || master.loc !== pupil.loc) return 'PARTNER_UNAVAILABLE';
  if (sim.age(pupil) < WORKSHOP.apprenticeAge) return 'TOO_YOUNG';
  if (masterOf(sim, pupil.id) !== undefined || workshopOf(sim, pupil.id) !== undefined) return 'SHOP_TAKEN';
  return pupil.skills.craft >= master.skills.craft ? 'SKILL_TOO_LOW' : null;
}

/** 旁人肯不肯进这个铺子：信得过，或者自己手艺天赋不差。 */
export const wouldJoin = (sim: Sim, pupil: Person, master: Person): boolean =>
  sim.relation(pupil.id, master.id).trust >= 0 && (pupil.talent.craft >= 3 || sim.relation(pupil.id, master.id).trust >= 2000);

export function takeApprentice(sim: Sim, master: Person, pupil: Person): void {
  workshopOf(sim, master.id)!.apprentices.push(pupil.id);
  // 记成师徒，培养方向和陪练照样能用。
  const link = `${master.id}>${pupil.id}`;
  if (!sim.w.mentors.includes(link)) sim.w.mentors.push(link);
  sim.emit('apprentice_joined', [pupil.id, master.id], {}, shown(sim, pupil.id, master.id));
}

export function leave(sim: Sim, apprentice: number): void {
  const shop = masterOf(sim, apprentice);
  if (shop !== undefined) shop.apprentices = shop.apprentices.filter((id) => id !== apprentice);
}

// ---------- 秘传 ----------

export const secrets = (sim: Sim): Secret[] => sim.w.secrets ?? [];
export const secretFor = (sim: Sim, person: number, item: GearId): Secret | undefined => secrets(sim).find((entry) => entry.item === item && entry.holders.includes(person));
/** 身上第一样够创秘传用的稀有材料。 */
export const rareHeld = (person: Person): GoodId | undefined => RARE_IDS().find((good) => held(person, good) > 0);

export function deviseProblem(sim: Sim, actor: Person, item: GearId): string | null {
  if (!GEAR_IDS.includes(item) || GEAR[item].kind === 'tool') return 'INVALID_VALUE';
  if (lineRank(sim, actor, RECIPES[item].line) < 2) return 'CRAFT_RANK_LOW';
  if (secretFor(sim, actor.id, item) !== undefined || secrets(sim).filter((entry) => entry.inventor === actor.id).length >= WORKSHOP.secrets) return 'SECRET_HAVE';
  if (rareHeld(actor) === undefined) return 'GOODS_NOT_HELD';
  return actor.energy < WORKSHOP.deviseEnergy ? 'INSUFFICIENT_ENERGY' : null;
}

export function devise(sim: Sim, actor: Person, item: GearId): void {
  adjust(actor, rareHeld(actor)!, -1);
  actor.energy -= WORKSHOP.deviseEnergy;
  const free = WORK_NAMES.filter((name) => !secrets(sim).some((entry) => entry.name === name));
  const name = sim.pick('workshop', free.length > 0 ? free : WORK_NAMES);
  const id = sim.nextId('x');
  (sim.w.secrets ??= []).push({ id, name, item, inventor: actor.id, holders: [actor.id] });
  sim.fame(actor, 30);
  sim.emit('secret_devised', [actor.id], { name, item }, 2);
}

/** 只传徒弟和自己的孩子。 */
export function passProblem(sim: Sim, actor: Person, secret: string, pupil: Person): string | null {
  const found = secrets(sim).find((entry) => entry.id === secret);
  if (found === undefined || !found.holders.includes(actor.id)) return 'SECRET_NONE';
  if (found.holders.includes(pupil.id)) return 'SECRET_HAVE';
  if (!present(actor) || !present(pupil) || actor.loc !== pupil.loc) return 'PARTNER_UNAVAILABLE';
  if (workshopOf(sim, actor.id)?.apprentices.includes(pupil.id) !== true && !pupil.parents.includes(actor.id)) return 'SECRET_OUTSIDER';
  if (sim.age(pupil) < WORKSHOP.apprenticeAge) return 'TOO_YOUNG';
  return found.holders.length >= WORKSHOP.holders ? 'SECRET_FULL' : null;
}

export function passSecret(sim: Sim, actor: Person, secret: string, pupil: Person): void {
  const found = secrets(sim).find((entry) => entry.id === secret)!;
  found.holders.push(pupil.id);
  sim.emit('secret_passed', [actor.id, pupil.id], { name: found.name, item: found.item }, shown(sim, actor.id, pupil.id));
}

/** 人死了：铺子传给手艺最好的徒弟或孩子，没有就关张；没传下去的秘传就此失传。 */
export function shopDeath(sim: Sim, dead: Person): void {
  leave(sim, dead.id);
  const shop = workshopOf(sim, dead.id);
  if (shop !== undefined) {
    const next = [...shop.apprentices.map((id) => sim.person(id)), ...sim.living.filter((person) => person.parents.includes(dead.id))]
      .filter((person) => person.died === null && sim.age(person) >= 192 && workshopOf(sim, person.id) === undefined && person.skills.craft >= 100)
      .sort((a, b) => b.skills.craft - a.skills.craft || a.id - b.id)[0];
    if (next === undefined) closeShop(sim, dead.id);
    else {
      leave(sim, next.id);
      shop.apprentices = shop.apprentices.filter((id) => id !== next.id);
      shop.owner = next.id;
      sim.emit('workshop_inherited', [next.id, dead.id], {}, shown(sim, next.id, dead.id));
    }
  }
  for (const secret of [...secrets(sim)]) {
    if (!secret.holders.includes(dead.id)) continue;
    secret.holders = secret.holders.filter((id) => id !== dead.id);
    if (secret.holders.length > 0) continue;
    sim.w.secrets = secrets(sim).filter((entry) => entry !== secret);
    sim.emit('secret_lost', [dead.id], { name: secret.name, item: secret.item }, 2);
  }
}

/** 每月：徒弟长手艺；旁人开坊、拜师、琢磨和传授秘传。 */
export function workshopMonth(sim: Sim): void {
  for (const shop of [...workshops(sim)].sort((a, b) => a.owner - b.owner)) {
    const master = sim.person(shop.owner);
    for (const id of shop.apprentices) {
      const pupil = sim.person(id);
      if (!present(pupil) || pupil.loc !== master.loc) continue;
      if (pupil.skills.craft < master.skills.craft) sim.addXp(pupil, 'craft', WORKSHOP.xp);
      for (const line of ['trap', 'puppet', 'scroll'] as const) if (lineStats(pupil, line).xp < lineStats(master, line).xp) addLine(pupil, line, WORKSHOP.xp);
    }
  }
  const adults = sim.living.filter((person) => !sim.isPlayer(person) && sim.age(person) >= 192 && present(person));
  for (const person of adults) {
    if (person.skills.craft < 300 || craftRank(sim, person) < 1) continue;
    if (openProblem(sim, person) === null && person.coins >= WORKSHOP.coins + 10 && sim.chance('workshop', WORKSHOP.openBP)) openShop(sim, person);
    const shop = workshopOf(sim, person.id);
    if (shop !== undefined && sim.chance('workshop', WORKSHOP.joinBP)) {
      const pupil = sim.living.filter((other) => !sim.isPlayer(other) && apprenticeProblem(sim, person, other) === null && sim.age(other) < 300 && wouldJoin(sim, other, person))
        .sort((a, b) => b.talent.craft - a.talent.craft || a.id - b.id)[0];
      if (pupil !== undefined) takeApprentice(sim, person, pupil);
    }
    const item = (['blade', 'spear', 'bow', 'mail'] as const)[person.id % 4];
    if (deviseProblem(sim, person, item) === null && sim.chance('workshop', WORKSHOP.deviseBP)) devise(sim, person, item);
    for (const secret of secrets(sim).filter((entry) => entry.holders.includes(person.id)).sort((a, b) => byText(a.id, b.id))) {
      if (!sim.chance('workshop', WORKSHOP.passBP)) continue;
      const pupil = sim.living.filter((other) => passProblem(sim, person, secret.id, other) === null)
        .sort((a, b) => b.skills.craft - a.skills.craft || a.id - b.id)[0];
      if (pupil !== undefined) passSecret(sim, person, secret.id, pupil);
    }
  }
}
