/** 各国自己的规矩：推举、战俘与合约。见 docs/CUSTOMS.md。系数都在这里。 */
import type { Content } from '../registry';
import type { Sim } from '../sim';
import type { CaptiveRule, CustomKind, Customs, Nation, PayRule, Person, SuccessionRule } from '../types';
import { provinceNature } from './nature';

export const CUSTOMS = {
  /** 世袭为重时掌国族长的出身加分（寻常是一百）；能者居之时本领除以的数（寻常是五十）。 */
  heirBonus: 200,
  meritDivisor: 25,
  /** 新君即位时合法性下降是平常的百分之几。 */
  accession: { heir: 50, merit: 150, plain: 100 },
  /** 能者居之：上阵赢了，名声是平常的百分之几。 */
  meritRenown: 150,
  /** 阵上处置倒下的敌人：共情低于 finish 的人补刀，否则野心到 restrain 的人擒走。 */
  fate: {
    plain: { finish: 2600, restrain: 6000 },
    mercy: { finish: 2300, restrain: 6000 },
    ransom: { finish: 2200, restrain: 3000 },
    noquarter: { finish: 5000, restrain: 8000 },
  },
  /** 违背本国处置俘虏的规矩：某影对此人少多少信任；受控角色另掉名声。 */
  breachTrust: 500,
  breachRenown: 20,
  /** 罢兵后的休战多几个月。 */
  truce: { mercy: 12, ransom: -6, plain: 0, noquarter: 0 },
  /** 赎金是平常的百分之几。 */
  ransomRate: { mercy: 50, ransom: 150, plain: 100, noquarter: 100 },
  /** 不留活口的国打仗：对面每倒一人多掉几点战意。 */
  dread: 1,
  /** 厚酬：每单多给几文，出钱的镇子库钱不足这个数就不给。 */
  bonus: 1,
  bonusFloor: 10,
  /** 抽成：酬金抽走百分之几（至少一文），兵力多百分之几。 */
  levyCut: 20,
  levyStrength: 5,
  /** 经历改变规矩：同一类隔多少个月才能再变；多久没打仗算太平。 */
  settle: 120,
  peace: 120,
  /** 一场战役里本国被补刀几人以上，改为不留活口。 */
  massacre: 3,
  /** 换君时合法性低于这个数，推举的规矩跟着换。 */
  shaken: 3000,
  /** 某影改制：扣多少合法性，多少个月一次。主事进言：名声、支持的主事人数（不算自己）、多少个月一次。 */
  decreeCost: 800,
  decreeCooldown: 24,
  petitionRenown: 40,
  petitionBackers: 1,
  petitionCooldown: 12,
  /** 改制得罪的人对某影少多少信任。 */
  offence: 1500,
} as const;

export const CUSTOM_KINDS = ['succession', 'captives', 'contracts'] as const;
export const CUSTOM_VALUES = {
  succession: ['plain', 'heir', 'merit'],
  captives: ['plain', 'mercy', 'ransom', 'noquarter'],
  contracts: ['plain', 'generous', 'levy'],
} as const;

export const CUSTOM_KIND_NAME: Record<CustomKind, string> = { succession: '推举', captives: '战俘', contracts: '合约' };
export const CUSTOM_TEXT: { succession: Record<SuccessionRule, [string, string]>; captives: Record<CaptiveRule, [string, string]>; contracts: Record<PayRule, [string, string]> } = {
  succession: {
    plain: ['寻常推举', '名声、本领和出身都算。'],
    heir: ['世袭为重', '掌国族长的出身分加倍；新君即位时合法性只降一半。'],
    merit: ['能者居之', '出身不加分，本领分加倍；上阵打赢名声多一半；新君即位时合法性多降五成。'],
  },
  captives: {
    plain: ['各凭性情', '阵上倒下的敌人，杀、擒、放看各人。'],
    mercy: ['厚待俘虏', '阵上少有人补刀，罢兵后休战多一年；赎金只有一半。'],
    ransom: ['以俘换财', '阵上多擒少杀，赎金加五成；罢兵后休战少半年。'],
    noquarter: ['不留活口', '阵上多半补刀，敌人每倒一人多掉一点战意；别国不愿与之结盟。'],
  },
  contracts: {
    plain: ['照价付酬', '合约酬金照价付。'],
    generous: ['厚酬', '每办成一单多给一文，由镇库出；库钱见底时停发。'],
    levy: ['抽成', '酬金抽两成（至少一文）归镇库；本国兵力多百分之五。'],
  },
};

/** 国都的地形给一国定下两条起初的规矩。 */
export function customsFor(content: Pick<Content, 'provinces'>, province: string, month: number): Customs {
  const plain: Customs = { succession: 'plain', captives: 'plain', contracts: 'plain', changed: {}, peace: month };
  switch (provinceNature(content, province)) {
    case 'wind': return { ...plain, succession: 'merit', contracts: 'generous' };
    case 'water': return { ...plain, succession: 'heir', captives: 'mercy' };
    case 'fire': return { ...plain, succession: 'merit', captives: 'noquarter' };
    case 'earth': return { ...plain, succession: 'heir', contracts: 'levy' };
    case 'thunder': return { ...plain, captives: 'ransom', contracts: 'generous' };
    default: return plain;
  }
}

/** 此地归哪一国。无人定居的地方不归任何一国。 */
export function nationAt(sim: Sim, province: string): Nation | undefined {
  const town = sim.mainSettlement(province);
  return town === undefined ? undefined : sim.nationOf(town.id);
}

export const accessionDrop = (nation: Nation, base: number): number => Math.floor((base * CUSTOMS.accession[nation.customs.succession]) / 100);

/** 一单酬金按发布地那一国的规矩：抽走多少，另加多少。 */
export function payTerms(sim: Sim, issuer: string, reward: number): { cut: number; bonus: number } {
  const rule = sim.nationOf(issuer)?.customs.contracts ?? 'plain';
  const cut = rule === 'levy' ? Math.min(reward, Math.max(1, Math.floor((reward * CUSTOMS.levyCut) / 100))) : 0;
  // 托管的酬金已经付出去了，这里看的是镇库剩下的钱。
  const bonus = rule === 'generous' && sim.settlement(issuer).stock.coins - CUSTOMS.bonus >= CUSTOMS.bonusFloor ? CUSTOMS.bonus : 0;
  return { cut, bonus };
}

/** 改这一条会得罪谁：靠旧规矩得利、或新规矩下吃亏的本国主事与族长。 */
export function offendedBy(sim: Sim, nation: Nation, kind: CustomKind, to: Customs[CustomKind]): Person[] {
  const from = nation.customs[kind];
  if (from === to) return [];
  const heads = sim.w.offices.filter((office) => office.holder !== null && nation.members.includes(office.settlement)).map((office) => sim.person(office.holder!));
  const provinces = new Set(nation.members.map((id) => sim.settlement(id).province));
  const leaders = sim.w.clans.flatMap((clan) => (clan.leader === null ? [] : [sim.person(clan.leader)])).filter((person) => provinces.has(person.loc));
  const ruling = (person: Person): boolean => person.clan === nation.clan;
  let hurt: Person[];
  if (kind === 'succession') {
    hurt = to === 'heir' || from === 'merit' ? [...heads, ...leaders].filter((person) => !ruling(person)) : [...heads, ...leaders].filter(ruling);
  } else if (kind === 'contracts') {
    hurt = from === 'levy' || to === 'generous' ? heads : leaders.filter((person) => !ruling(person));
  } else {
    const soft = to === 'noquarter' || from === 'mercy';
    hurt = heads.filter((person) => (person.temper.empathy >= 5000) === soft);
  }
  return [...new Set(hurt)].filter((person) => person.id !== nation.ruler && person.died === null).sort((a, b) => a.id - b.id);
}

export type CustomReason = 'defeat' | 'peace' | 'massacre' | 'split' | 'shaken' | 'decree' | 'petition';

/** 改一条规矩：记下月份，得罪的人对某影少了信任，写进编年史。 */
export function setCustom(sim: Sim, nation: Nation, kind: CustomKind, to: Customs[CustomKind], reason: CustomReason, by: number | null = null): void {
  if (nation.customs[kind] === to) return;
  const offended = offendedBy(sim, nation, kind, to);
  if (nation.ruler !== null) for (const person of offended) sim.relate(person.id, nation.ruler, { trust: -CUSTOMS.offence });
  Object.assign(nation.customs, { [kind]: to });
  nation.customs.changed[kind] = sim.w.month;
  const who = [by ?? nation.ruler].filter((id): id is number => id !== null);
  sim.emit('custom_changed', who, { nation: nation.name, kind, to, reason }, 3);
}

/** 经历带来的变化：同一类规矩十年内变过就不再动。 */
export function sway(sim: Sim, nation: Nation, kind: CustomKind, to: Customs[CustomKind], reason: CustomReason): void {
  const last = nation.customs.changed[kind];
  if (last !== undefined && sim.w.month - last < CUSTOMS.settle) return;
  setCustom(sim, nation, kind, to, reason);
}

/** 国内出了大乱子，推举的规矩换一种。 */
export const upheaval = (sim: Sim, nation: Nation, reason: 'split' | 'shaken'): void =>
  sway(sim, nation, 'succession', nation.customs.succession === 'heir' ? 'merit' : 'heir', reason);

/** 每月：打仗的国家太平日子重新算起；太平久了，酬金放宽，狠规矩也收起来。 */
export function customsMonth(sim: Sim): void {
  for (const nation of sim.w.nations) {
    if (sim.w.wars.some((war) => war.aggressor === nation.id || war.defender === nation.id)) nation.customs.peace = sim.w.month;
    else if (sim.w.month - nation.customs.peace >= CUSTOMS.peace) {
      // 玩家当某影时，本国的规矩由玩家定。
      if (nation.ruler !== null && nation.ruler === sim.w.player.id) continue;
      if (nation.customs.captives === 'noquarter') sway(sim, nation, 'captives', 'mercy', 'peace');
      else sway(sim, nation, 'contracts', 'generous', 'peace');
    }
  }
}
