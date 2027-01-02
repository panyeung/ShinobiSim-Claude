import { trainingData } from './training';
import { PROJECTS } from '../engine/systems/projects';
import type { ProjectId } from '../engine/types';
import { SPY_AIMS } from '../engine/systems/espionage';
import type { SpyAim } from '../engine/types';
import { summonMoveName } from '../engine/systems/summons';
import { puppetMoveName, WAYS } from '../engine/systems/ways';
import { swordMoveName } from '../engine/systems/blades';
import { eyeArtOf, eyeMoveName, EYES } from '../engine/systems/eyes';
import type { EyeKind, WayKind } from '../engine/types';
import { POTIONS } from '../engine/systems/apothecary';
import type { PotionId } from '../engine/types';
import type { Board } from '../engine/types';
import type { AnbuKind, LifeCause, IndustryKind } from '../engine/types';
import { ANBU_KIND } from '../engine/systems/anbu';
import { JOB_TEXT } from '../engine/systems/underground';
import type { GangJob } from '../engine/types';
import { KIN_ARTS } from '../engine/systems/kinjutsu';
import type { KinId } from '../engine/types';
import { comboDef } from '../engine/systems/combo';
import type { SchoolFund, BreakthroughKind, Nature } from '../engine/types';
import type { Content } from '../engine/registry';
import type { Gives, PathAsk, PathGrants } from '../engine/content';
import type {
  Activity, Area, Axis, Belief, CombatMode, ConditionKind, CreatureGoal, GameEvent, OrderAction, OrderCondition, Permission, Person, RelationDimension, Resource, Skill, World,
} from './model';
import type { PauseReason } from '../engine/advance';
import { demandOf } from '../engine/systems/contracts';
import { escapeChance } from '../engine/systems/health';
import type { Contract, ContractGoal , Wish } from '../engine/types';
import { ARM_NAME, GEAR, moveById } from '../engine/systems/gear';
import { GEAR_IDS, type Arm, type CraftLine, type GearId, type GoodId } from '../engine/types';
import { GOODS } from '../engine/systems/supply';
import { RANK_NAMES, LINE_NAME } from '../engine/systems/crafting';
import { phrase, spaced, variant, type PhraseKey } from './phrases';
import { errandDef } from '../engine/errand';
import { storyDef, turnOf, type StoryStep } from '../engine/story';
import type { Json } from '../engine/util';
import { lifeDef, lifeOption, type LifeEffects } from '../engine/life';
import { DUTY } from '../engine/systems/duty';
import { CUSTOMS, CUSTOM_KIND_NAME, CUSTOM_TEXT, payTerms, type CustomReason, type Treatment } from '../engine/systems/customs';
import type { Sim } from '../engine/sim';
import type { CustomKind, TaxRate } from '../engine/types';
import { artOf, FAME_TITLE } from '../engine/systems/medicine';
import { TALENTS } from '../engine/systems/talent';
import { BLOOD } from '../engine/systems/blood';
import type { Blood } from '../engine/types';

/** 缺钱的四级，下标是级别减一。 */
const projectName = (id: unknown): string => PROJECTS[id as ProjectId].name;

export const BOARD_NAME: Record<Board, string> = { overall: '综合实力', ninjutsu: '忍术', taijutsu: '体术', genjutsu: '幻术', medicine: '医术', craft: '工艺', wealth: '财富' };

export const ARREARS_NAME = ['发不出俸禄，停了营造', '一再欠俸，忍者怨声渐起', '久拖不付，机构衰败、人心浮动', '空到有人出走'] as const;
export const TAX_NAME: Record<TaxRate, string> = { low: '轻税', mid: '常税', high: '重税' };

export const SKILL: Record<Skill, string> = { ninjutsu: '忍术', taijutsu: '体术', genjutsu: '幻术', medicine: '医术', craft: '工艺', administration: '行政', scholarship: '学问' };
export const CHAKRA = { volume: '查克拉量', control: '查克拉控制' } as const;
export const ATTR = { str: '力量', agi: '敏捷', foc: '专注' } as const;
export const RESOURCE: Record<Resource, string> = { food: '粮食', materials: '材料', coins: '钱币' };
export const NATURE: Record<Nature, string> = { fire: '火', wind: '风', thunder: '雷', earth: '土', water: '水' };
/** 一国忍者的称呼，看国都所在地形利于哪一种属性。 */
export const NATURE_FOLK: Record<Nature, string> = { fire: '炎众', wind: '风行众', thunder: '鸣雷众', earth: '磐众', water: '水守众' };
export const naturesText = (natures: readonly Nature[]): string => natures.map((item) => NATURE[item]).join('、');
export const AREA: Record<Area, string> = { head: '头部', torso: '躯干', arm: '手臂', leg: '腿部' };
export const INJURY = ['', '轻伤', '重伤', '危重伤'];
export const LIFE_CAUSE: Record<LifeCause, string> = { wounds: '伤势', poison: '中毒', illness: '重病', forbidden: '禁术', care: '调养' };

export const CONDITION: Record<ConditionKind, string> = { fever: '热病', frailty: '体衰', trauma: '心创', channel: '经络损伤', poison: '中毒', bane: '奇毒', backlash: '反噬绝症', incurable: '不治之症', rejection: '排异' };
export const gapText = ({ affection, trust }: { affection: number; trust: number }): string =>
  affection === 0 && trust === 0 ? '交情够结为伴侣了' : `结为伴侣还差${[affection > 0 ? `好感 ${affection}` : '', trust > 0 ? `信任 ${trust}` : ''].filter(Boolean).join('、')}`;
export const RELATION: Record<RelationDimension, string> = { trust: '信任', affection: '好感', fear: '畏惧', obligation: '亏欠', rivalry: '怨怼' };
export const PERMISSION: Record<Permission, string> = { spend: '动用存量', contract: '发布合约，撤回未接的合约', command: '看管俘虏' };
export const AXIS: Record<Axis, [low: string, high: string, name: string]> = {
  ambition: ['安于现状', '志在四方', '野心'], caution: ['敢于冒险', '步步为营', '谨慎'], loyalty: ['独来独往', '重情守诺', '忠诚'], empathy: ['冷淡疏离', '体恤他人', '共情'], curiosity: ['墨守成规', '凡事好奇', '好奇'],
};
export const RANK = ['', '一级', '二级', '三级'];
export const OBJECTIVE = { defeat: '击败对方', escape: '脱身', capture: '俘获对方' } as const;
export const MODE: Record<CombatMode, string> = { sparring: '切磋', hostile: '敌对' };
export const ACTION: Record<OrderAction, string> = { advance: '逼近', strike: '攻击', guard: '防守', feint: '佯攻', restrain: '制服倒地者', assist: '扶起同伴', retreat: '撤退', tool: '用忍具', finish: '处决倒地者', aid: '救治倒地对手（需医师）', summon: '通灵', sage: '仙人模式', puppet: '放傀儡' };
export const WHEN: Record<OrderCondition, string> = { always: '任何时候', energy_below: '能量低于', vitality_below: '生命低于', ally_down: '有同伴倒下', enemy_exposed: '敌人露出破绽' };
export const RUIN_STATUS: Record<string, string> = { sealed: '封闭', open: '已开启', depleted: '已搬空', collapsed: '已坍塌' };
export const CREATURE_GOAL: Record<CreatureGoal, string> = { guard: '守着此地', hoard: '囤积宝物', seek_pact: '寻找立约之人', hunt: '追踪仇敌', wander: '四处游荡' };
export const CAPABILITY: Record<string, string> = { sealing: '封印', warding: '守护', insight: '洞见', binding: '缚灵', sustaining: '滋养' };
export const PAUSE: Record<PauseReason, string> = {
  succession: '受控角色去世', scenario: '剧本目标全部达成', rule: '世界规则要求暂停', watched: '你关注的人去世了',
  injury: '你受了伤', illness: '你病了', captured: '你被俘了', contract: '合约还剩两个月',
  duel: '打起来了，等你下指令', family: '家中有新消息', qualification: '可以申请新的资格', choice: '有事等你决定', done: '手头的事做完了',
};
export const START_NAMES = ['第一代', '五年之后', '十年之后', '十五年之后', '二十年之后'];

export const monthText = (month: number): string => `${Math.floor(month / 12) + 1} 年 ${(month % 12) + 1} 月`;
export const spanText = (months: number): string => {
  const [years, rest] = [Math.floor(months / 12), months % 12];
  return years === 0 ? `${rest} 个月` : rest === 0 ? `${years} 年` : `${years} 年 ${rest} 个月`;
};
export const ageText = (months: number): string => (months < 24 ? `${months} 个月` : `${Math.floor(months / 12)} 岁`);
/** 名声：众人怎样谈论一个人。 */
export const renownText = (value: number): string =>
  (value >= 400 ? '名动四方' : value >= 200 ? '颇有声望' : value >= 60 ? '小有名气' : value > -60 ? '默默无闻' : value > -200 ? '风评不佳' : value > -400 ? '声名狼藉' : '人人避之');
export const percent = (bp: number): string => `${(bp / 100).toFixed(bp % 100 === 0 ? 0 : 1)}%`;
/** 试着逃脱的成算，与引擎判定同源。 */
export const escapeOdds = (captive: Person, captor: Person, watched: boolean): string => percent(escapeChance(captive, captor, watched));
/** 技能经验的六档境界，从低到高。 */
export const REALMS = [['未入门', 0], ['入门', 100], ['熟练', 250], ['精通', 500], ['大成', 900], ['化境', 1400]] as const;
/** 经验所在的境界，以及到下一境走了百分之几；化境之后算满。 */
export function realmOf(xp: number) {
  const at = REALMS.findLastIndex(([, need]) => xp >= need);
  const [name, from] = REALMS[at];
  const next = REALMS[at + 1];
  return { name, from, next, progress: next === undefined ? 100 : Math.floor(((xp - from) / (next[1] - from)) * 100) };
}
export const confidenceText = (belief: Belief): string => (belief.confidence < 4000 ? '传闻' : belief.confidence < 8000 ? '较可信' : '可信');
export const level = (value: number): string => (value >= 7000 ? '极高' : value >= 4000 ? '高' : value >= 1500 ? '有一些' : value > -1500 ? '平平' : value > -4000 ? '低' : '极低');

/** 句子片段：普通文字，或可以点开的人物。界面只以文本渲染，从不拼接 HTML。 */
export type Part = string | { person: number };
export const INDUSTRY_NAME: Record<IndustryKind, string> = { herbs: '药田', forge: '锻造坊', dojo: '道场', caravan: '商队', clinic: '医馆' };
const who = (id: number | undefined): Part => (id === undefined ? '某人' : { person: id });
const crew = (ids: readonly number[]): Part[] => ids.flatMap((id, index) => (index === 0 ? [who(id)] : ['、', who(id)]));
export const plain = (world: World, parts: readonly Part[]): string => parts.map((part) => (typeof part === 'string' ? part : world.people[part.person]?.name ?? '某人')).join('');

/** 槽位的值：一段文字、一个人，或几个人连成的片段。 */
export type Slot = Part | readonly Part[];
/** 把模板里的 {槽位} 换成文字或可以点开的人物，并在数字与汉字之间补上空格。 */
export const fill = (template: string, cast: Record<string, Slot | undefined>): Part[] => {
  const out: Part[] = [];
  template.split(/\{(\w+)\}/).forEach((text, index) => {
    const slot = index % 2 === 0 ? text : cast[text] ?? '某人';
    for (const part of Array.isArray(slot) ? slot as readonly Part[] : [slot as Part]) {
      if (part === '') continue;
      const before = out.at(-1);
      // 人名当作汉字处理。
      const gap = before === undefined ? '' : spaced(typeof before === 'string' ? before : '人', typeof part === 'string' ? part : '人');
      if (gap !== '' && typeof part === 'string') out.push(gap + part);
      else if (gap !== '' && typeof before === 'string') out.splice(-1, 1, before + gap, part);
      else out.push(part);
    }
  });
  return out;
};
/** 从同一件事的多种说法里取一句。 */
export const say = (key: PhraseKey, seed: number, cast: Record<string, Slot>, turn = 0): Part[] => fill(phrase(key, seed, turn), cast);
/** 几个人的名字，用顿号隔开。 */
export const people = (ids: readonly number[]): Part[] => ids.flatMap((id, index): Part[] => (index === 0 ? [who(id)] : ['、', who(id)]));
const coinsText = (value: unknown): string => `${String(value)} 枚钱币`;

/** 选项的直接后果，由规则数据写成文字，不会与实际不符。日后的回响不在此透露。 */
export function lifeHint(effects: LifeEffects, best: Skill, otherBest: Skill | null, thing: (id: string) => string): string {
  const out: string[] = [];
  const add = (when: boolean, text: string): void => void (when && out.push(text));
  const { coins, energy, hurt, stress = 0, renown = 0, xp, theirs, mine } = effects;
  if (coins !== undefined) out.push(coins.pay > 0 ? `花 ${coins.pay} 枚钱币` : `至多得 ${-coins.pay} 枚钱币`);
  add(energy !== undefined, `耗 ${energy ?? 0} 能量`);
  add(effects.wed === true, '结为伴侣');
  add(effects.detour === true, '这一趟晚到一个月');
  if (effects.learn !== undefined) out.push(`学会「${thing(effects.learn)}」`);
  if (effects.artifact !== undefined) out.push(`得到${thing(effects.artifact)}`);
  if (effects.news !== undefined) out.push(`得知${thing(effects.news)}眼下的状况`);
  add(hurt !== undefined, `伤 ${hurt ?? 0} 生命`);
  add(effects.heal !== undefined, `恢复 ${effects.heal ?? 0} 生命`);
  add(effects.mourn !== undefined, `放下手头的事 ${effects.mourn ?? 0} 个月`);
  add(stress > 0, '压力加重');
  add(stress < 0, '压力减轻');
  if (xp !== undefined) out.push(`${SKILL[xp.skill === 'best' ? best : xp.skill === 'theirs' ? otherBest ?? best : xp.skill]}有长进`);
  if (effects.kin !== undefined && effects.kin !== 0) out.push(effects.kin > 0 ? '通灵兽与你更亲近' : '通灵兽与你生分');
  if (effects.sight !== undefined && effects.sight !== 0) out.push(effects.sight > 0 ? '眼力受损' : '眼力好转');
  if (effects.mastery !== undefined && effects.mastery !== 0) out.push(effects.mastery > 0 ? '专长更熟练' : '专长生疏');
  if (effects.heat !== undefined && effects.heat !== 0) out.push(effects.heat > 0 ? '更容易暴露' : '行事更隐蔽');
  if (effects.suspicion !== undefined && effects.suspicion !== 0) out.push(effects.suspicion > 0 ? '对方疑心加重' : '对方疑心减轻');
  if (effects.tame !== undefined && effects.tame !== 0) out.push(effects.tame > 0 ? '尾兽更驯服' : '尾兽更难管');
  if (effects.progress !== undefined && effects.progress !== 0) out.push(effects.progress > 0 ? '项目进度加快' : '项目进度拖慢');
  if (effects.cover !== undefined && effects.cover !== 0) out.push(effects.cover > 0 ? '身份更容易暴露' : '身份更隐蔽');
  if (effects.fund !== undefined && effects.fund !== 0) out.push(effects.fund > 0 ? '公账多了一笔钱' : '公账少了一笔钱');
  add(renown > 0, '名声变好');
  add(renown < 0, '名声受损');
  add(effects.teach !== undefined, `对方的${SKILL[best]}有长进`);
  add((theirs?.trust ?? 0) + (theirs?.affection ?? 0) > 0, '对方与你更亲近');
  add((theirs?.trust ?? 0) + (theirs?.affection ?? 0) < 0, '对方与你疏远');
  add((theirs?.rivalry ?? 0) > 0, '对方会记恨');
  add((theirs?.fear ?? 0) > 0, '对方会怕你');
  add((theirs?.rivalry ?? 0) < 0 || (mine?.rivalry ?? 0) < 0 || effects.reconcile === true, '旧怨减轻');
  add((mine?.obligation ?? 0) > 0, '你欠下人情');
  add((mine?.obligation ?? 0) < 0, '还掉人情');
  const drift = (Object.entries(effects.temper ?? {}) as [Axis, number][]).filter(([, change]) => Math.abs(change) >= 200).map(([axis, change]) => AXIS[axis][change > 0 ? 1 : 0]);
  add(drift.length > 0, `性情更${drift.join('、')}`);
  return out.join('，');
}

/** 由内容写成的制度与学问每月给当地什么，一样一句。 */
export function givesText({ food, materials, guard, order, vigor, calm, teach, ward, mend, study, bond }: Gives): string {
  const out: string[] = [];
  if (food !== undefined) out.push(`每月多产粮食 ${food}`);
  if (materials !== undefined) out.push(`每月多产材料 ${materials}`);
  if (guard !== undefined) out.push(`打仗时兵力多 ${guard}`);
  if (order !== undefined) out.push(`设在国都时每月合法性多 ${order}`);
  if (vigor !== undefined) out.push(`同省的人每月多恢复生命 ${vigor}`);
  if (calm !== undefined) out.push(`同省的人每月减轻压力 ${calm}`);
  if (teach !== undefined) out.push(`同省的人每月多长${SKILL[teach.skill]}经验 ${teach.xp}，只教到入门`);
  if (ward !== undefined) out.push(`同省热病发作与传染少 ${ward}%`);
  if (mend !== undefined) out.push(`同省带伤的人每月有 ${mend}% 的机会多好一个月`);
  if (study !== undefined) out.push(`同省学院每月研究多 ${study} 点`);
  if (bond !== undefined) out.push(`同省每月有两个成人彼此更亲近（信任与好感各多 ${bond}）`);
  return out.join('，');
}

/** 觉醒要的一样东西。nameOf 按编号找名字。 */
export function askText(ask: PathAsk, nameOf: (id: string) => string): string {
  if ('holds' in ask) return `持有${CAPABILITY[ask.holds]}之力的文物`;
  if ('artifact' in ask) return `持有${nameOf(ask.artifact)}`;
  if ('pact' in ask) return `立有${nameOf(ask.pact)}`;
  if ('knowledge' in ask) return `自己懂得${nameOf(ask.knowledge)}`;
  if ('technique' in ask) return `会「${nameOf(ask.technique)}」`;
  if ('bloodline' in ask) return `身负${nameOf(ask.bloodline)}血脉`;
  return 'realm' in ask ? `身在${nameOf(ask.realm)}` : `${SKILL[ask.skill.skill]}经验满 ${ask.skill.xp}`;
}
/** 觉醒之后给什么。 */
export function grantsText({ power, vigor, calm, learn }: PathGrants): string {
  const out: string[] = [];
  if (power !== undefined) out.push(`加成 ${percent(power)}`);
  if (vigor !== undefined) out.push(`每月多恢复生命 ${vigor}`);
  if (calm !== undefined) out.push(`每月减轻压力 ${calm}`);
  if (learn !== undefined) out.push(`每月多长${SKILL[learn.skill]}经验 ${learn.xp}`);
  return out.join('，');
}
/** 新添的契约守约时回报什么；自带的都是给立约者一样多的加成。 */
export const pactText = ({ power, gives }: { power?: number; gives?: Gives }): string => [...(power === 0 ? [] : [`立约的人加成 ${percent(power ?? 400)}`]), ...(gives === undefined ? [] : [`供奉之地${givesText(gives)}`])].join('，');

/** 所有名称查找都允许目标不存在，历史事件可能提到已经消失的事物。 */
export class Names {
  constructor(readonly world: World, readonly content: Content, readonly all = false) {}

  private of(kind: 'provinces' | 'ruins' | 'artifacts' | 'creatures' | 'pacts' | 'realms' | 'paths' | 'careers' | 'techniques' | 'blueprints' | 'knowledge' | 'clans' | 'bloodlines', id: unknown): string {
    const list = this.content[kind] as readonly { id: string; name: string }[];
    return list.find((item) => item.id === id)?.name ?? '未知';
  }
  place = (id: unknown): string => (String(id).startsWith('e') ? this.of('realms', id) : this.of('provinces', id));
  settlement = (id: unknown): string => this.world.settlements.find((item) => item.id === id)?.name ?? '未知定居点';
  person = (id: number | null | undefined): string => (id === null || id === undefined ? '无人' : this.world.people[id]?.name ?? '某人');
  ruin = (id: unknown): string => this.of('ruins', id);
  artifact = (id: unknown): string => {
    const made = this.world.artifacts.find((item) => item.id === id)?.forged;
    return made === undefined ? this.of('artifacts', id) : `「${made.name}」${GEAR[made.item].name}`;
  };
  creature = (id: unknown): string => this.of('creatures', id);
  pact = (id: unknown): string => this.of('pacts', id);
  realm = (id: unknown): string => this.of('realms', id);
  path = (id: unknown): string => this.of('paths', id);
  career = (id: unknown): string => this.of('careers', id);
  technique = (id: unknown): string => this.world.projects?.moves.find((item) => item.id === id)?.name ?? summonMoveName(String(id)) ?? puppetMoveName(String(id)) ?? swordMoveName(String(id)) ?? eyeMoveName(String(id)) ?? comboDef(String(id))?.name ?? moveById(String(id))?.name ?? (GEAR_IDS.includes(id as GearId) ? GEAR[id as GearId].name : this.of('techniques', id));
  blueprint = (id: unknown): string => this.of('blueprints', id);
  knowledge = (id: unknown): string => this.of('knowledge', id);
  clan = (id: unknown): string => (id === null ? '无家族' : this.world.clans.find((item) => item.id === id)?.house?.name ?? this.of('clans', id));
  bloodline = (id: unknown): string => this.of('bloodlines', id);
  /** 招式、异兽、遗迹、灵界、文物、制度、学问、血脉、契约或觉醒之路，不论是哪一类。 */
  thing = (id: unknown): string => {
    const { techniques, creatures, ruins, realms, artifacts, blueprints, knowledge, bloodlines, pacts, paths } = this.content;
    return [techniques, creatures, ruins, realms, artifacts, blueprints, knowledge, bloodlines, pacts, paths].flatMap((list) => (list as readonly { id: string; name: string }[]).find((item) => item.id === id)?.name ?? []).at(0) ?? '某样东西';
  };
  patron = (id: unknown): string => { const text = String(id); return text.startsWith('x') ? this.creature(id) : text.startsWith('u') ? this.ruin(id) : this.realm(id); };
  rule = (id: unknown): string => this.content.modRules.find((item) => item.id === id)?.title ?? '一条规则';
  errand = (id: unknown): string => errandDef(this.content, String(id))?.title ?? '差事';
}

export function activityText(names: Names, activity: Activity | null): string {
  if (activity === null) return '空闲';
  const { world } = names;
  switch (activity.kind) {
    case 'train': return `${activity.intense ? '苦修' : '修习'}${SKILL[activity.skill]}`;
    case 'travel': return `前往${names.place(activity.path.at(-1))}`;
    case 'teach': return `教${world.people[activity.student].name}${SKILL[activity.skill]}`;
    case 'learn': return `随${world.people[activity.teacher].name}学${SKILL[activity.skill]}`;
    case 'patrol': return '巡逻';
    case 'task': {
      const goal = world.contracts.find((item) => item.id === activity.contract)?.goal;
      return goal?.kind === 'errand' ? `忙着${names.errand(goal.errand)}` : goal?.kind === 'mediate' ? '居中调解' : '暗中潜伏';
    }
    case 'rest': return '休养';
    case 'exam': return '参加中忍考试';
    case 'drill': return `操练${ARM_NAME[activity.arm]}`;
    case 'study': return `研习${artOf(activity.art)?.name}`;
    case 'gather': return `采${GOODS[activity.good].name}`;
    case 'forge': return `打造${GEAR[activity.item].name}`;
    case 'sage': return '在圣地修仙术';
    case 'project': return PROJECTS[activity.project].name;
    case 'rehearse': return `与${activity.mates.map((id) => world.people[id].name).join('、')}合练${names.technique(activity.combo)}`;
  }
}

const GOAL: Record<Exclude<ContractGoal['kind'], 'errand'>, string> = { courier: '送信', patrol: '巡逻', deliver: '运送', escort: '护送', search: '寻人', mediate: '调解', capture: '追捕', infiltrate: '潜入' };
/** 合约的叫法。goal 可以是合约的目标，也可以是事件里记下的种类。 */
export const goalText = (names: Names, goal: { kind?: unknown; errand?: unknown }): string => (goal.kind === 'errand' ? names.errand(goal.errand) : GOAL[goal.kind as keyof typeof GOAL] ?? '');

/** 一份合约要做什么。 */
export function contractText(names: Names, contract: Contract): Part[] {
  const { goal } = contract;
  switch (goal.kind) {
    case 'courier': return [`送信到${names.place(goal.province)}`];
    case 'patrol': return [`在${names.place(goal.province)}巡逻一个月`];
    case 'deliver': return [`从${names.settlement(goal.from)}运来 ${goal.quantity} 份${RESOURCE[goal.resource]}`];
    case 'escort': return [`护送 ${goal.quantity} 份${RESOURCE[goal.resource]}到${names.settlement(goal.to)}`];
    case 'search': return ['替', who(goal.by), '找到失去音信的', who(goal.person), goal.found ? '（已找到，回去报信）' : `，最近一次听说是在${names.place(goal.seen)}`];
    case 'mediate': return ['调解', who(goal.a), '与', who(goal.b), '的积怨'];
    case 'capture': return ['活捉', who(goal.person), `，最近一次听说是在${names.place(goal.seen)}`];
    case 'infiltrate': return [goal.done ? `带着${names.settlement(goal.settlement)}的底细回去` : `潜入${names.settlement(goal.settlement)}摸清底细`];
    case 'errand': return fill(errandDef(names.content, goal.errand)?.task ?? '办一件差事', { place: names.place(goal.province), town: names.settlement(contract.issuer) });
  }
}

/** 接下它需要什么；人人都能接的返回空字符串。 */
export function demandText(names: Names, goal: ContractGoal): string {
  const { skills, xp, renown } = demandOf(names.content, goal);
  const out: string[] = [];
  if (xp > 0) out.push(`${skills.map((skill) => SKILL[skill]).join('、')}${skills.length > 1 ? '合计' : ''}满 ${xp}`);
  if (renown !== null) out.push(renown < 0 ? '名声不能太差' : `名声不低于 ${renown}`);
  return out.join('，');
}

export function beliefText(names: Names, topic: unknown, subject: unknown, value: unknown): Part[] {
  switch (topic) {
    case 'location': return [who(Number(subject)), `在${names.place(value)}`];
    case 'alive': return [who(Number(subject)), value === 'no' ? '已经去世' : '尚在人世'];
    case 'office': return value === '' ? [`${names.settlement(subject)}无人主事`] : [`${names.settlement(subject)}由`, who(Number(value)), '主事'];
    case 'ruin': return [`${names.ruin(subject)}${RUIN_STATUS[String(value)] ?? ''}`];
    default: {
      const nation = names.world.nations.find((item) => item.id === subject)?.name;
      // 消亡的国家不再留在世界里，名字也就无从查起。
      if (nation === undefined) return [`一个后来消亡的国家${value === 'yes' ? '在打仗' : '没有打仗'}`];
      return [value === 'yes' ? `${nation}正在打仗` : `${nation}眼下太平`];
    }
  }
}

/** 故事里各人的名字：who 依次是主角和故事定义里的人物。 */
export const storyCast = (story: string, who: readonly number[], place: Json, names: Names): Record<string, Part | undefined> => ({
  me: { person: who[0] }, ...(place === null || place === undefined ? {} : { place: names.place(place) }),
  ...Object.fromEntries(Object.keys(storyDef(names.content, story)?.roles ?? {}).map((name, index) => [name, who[index + 1] === undefined ? undefined : { person: who[index + 1] }])),
});
const storyParts = (event: GameEvent, template: string, names: Names): Part[] => fill(template, storyCast(String(event.data.story), event.who, event.data.place, names));
export const storyEnd = (event: GameEvent, names: Names): Extract<StoryStep, { kind: 'end' }> | undefined => {
  const step = storyDef(names.content, String(event.data.story))?.steps[String(event.data.step)];
  return step?.kind === 'end' ? step : undefined;
};
/** 结局之后的一段，小传和近况页用。 */
export const epilogueText = (event: GameEvent, names: Names): Part[] => storyParts(event, storyEnd(event, names)?.epilogue ?? '', names);

/** 一件托付的事怎么说。 */
export const wishParts = (names: Names, kind: Wish['kind'], target: string | number): Part[] =>
  kind === 'technique' ? [`学会「${names.technique(target)}」`] : kind === 'ruin' ? [`探一探${names.thing(String(target))}`] : ['胜过', { person: Number(target) }];

/** 记录的是单练那一步，不把同月其他行动的消耗和经验算进来。 */
export function trainingText(event: GameEvent): string {
  const data = trainingData(event);
  if (data === null) return '修习记录不全。';
  const { skill, intense, trained, total, stopped, energyStart, recovered, energyBefore, energyAfter, energyEnd, spent, xpBefore, xpAfter } = data;
  const reason = { energy: '能量不足', coins: '钱币不足', town: '当地没有可付费的村镇' };
  const state = stopped !== null ? `因${reason[stopped]}中断` : trained === total ? '完成' : '进行中';
  const realm = realmOf(xpAfter).name;
  const raised = realmOf(xpBefore).name === realm ? '' : `，突破至${realm}`;
  const capped = energyStart + recovered > energyBefore ? `，受上限影响降至 ${energyBefore}` : '';
  const other = energyEnd === energyAfter ? '' : `，月末余 ${energyEnd}`;
  return `${SKILL[skill]}${intense ? '苦修' : '修习'}${state}，已练 ${trained}/${total} 个月。经验 +${xpAfter - xpBefore}${raised}。月初能量 ${energyStart}，自然恢复 ${recovered}${capped}。修习消耗 ${energyBefore - energyAfter} 能量（${energyBefore} 至 ${energyAfter}）${other}，花费 ${spent} 钱。`;
}

export function dutyRewardHint(post: keyof typeof DUTY.pay, merit: boolean): string {
  const base = DUTY.renown[post];
  const renown = merit ? Math.floor(base * CUSTOMS.meritRenown / 100) : base;
  const task = post === 'medic' ? '随军行医，救治重伤员长病例和医名，不必厮杀' : '亲自出战';
  return `下个月须${task}。名声最多增加 ${renown}${merit ? `（${CUSTOM_TEXT.succession.merit[0]}）` : ''}，赏钱最多 ${DUTY.pay[post]} 钱。`;
}

/** 把一条事件写成一句话。 */
export function eventText(names: Names, event: GameEvent): Part[] {
  const { data } = event;
  const [a, b] = event.who;
  const [me, other] = [who(a), who(b)];
  const settlement = (): string => names.settlement(data.settlement);
  const goods = (): string => `${String(data.amount ?? data.quantity)} 份${RESOURCE[data.resource as Resource]}`;
  switch (event.type) {
    case 'world_created': return ['世界由此开始。'];
    case 'protagonist': return say('event.protagonist', event.id, { me });
    case 'taken_in': return say('event.taken_in', event.id, { me, other });
    case 'control_changed': return data.observer === true ? say(data.reason === 'retire' ? 'event.control_retired' : 'event.control_ended', event.id, { me }) : say('event.control_inherited', event.id, { me, other });
    case 'death': return data.cause === 'executed' ? [me, '被处死。'] : say(data.cause === 'combat' ? 'event.death_combat' : data.cause === 'illness' ? 'event.death_illness' : 'event.death_age', event.id, { me, age: ageText(Number(data.age)) });
    case 'omen': return data.path === 'beast' ? say('event.omen_creature', event.id, { me, creature: names.patron(data.thing) }) : data.path === 'spirit' ? say('event.omen_ruin', event.id, { me, place: names.ruin(data.thing) }) : say('event.omen_scroll', event.id, { me, town: names.settlement(data.thing) });
    case 'scroll_studied': return say(event.who.length > 1 ? 'event.scroll_passed' : 'event.scroll_studied', event.id, { me, other, town: settlement() });
    case 'pact_renewed': return say('event.pact_renewed', event.id, { me, patron: names.patron(data.patron) });
    case 'study_begun': return say(data.again === true ? 'event.refine_begun' : 'event.study_begun', event.id, { me, knowledge: names.knowledge(data.knowledge) });
    case 'project_started': return [me, `开始了长期项目「${projectName(data.project)}」。`];
    case 'project_event': return [me, `的「${projectName(data.project)}」遇到一件要拿主意的事。`];
    case 'project_choice': return [me, data.bold !== true ? '照稳妥的办法办了。' : data.won === true ? '冒了一次险，成了。' : '冒了一次险，落了空。'];
    case 'project_paused': return [me, `的「${projectName(data.project)}」停下了，缓过来再接着做。`];
    case 'project_done': return [me, `做完了「${projectName(data.project)}」。${String(data.gain)}`];
    case 'project_abandoned': return [me, `放下了「${projectName(data.project)}」。${String(data.gain)}`];
    case 'project_income': return [me, `的铺子进账 ${Number(data.coins)} 钱。`];
    case 'project_report': return [me, '的情报网送来消息，说起', other, '的底细。'];
    case 'study_dropped': return say('event.study_dropped', event.id, { me, knowledge: names.knowledge(data.knowledge) });
    case 'knowledge_refined': return say('event.knowledge_refined', event.id, { me, town: settlement(), knowledge: names.knowledge(data.knowledge) });
    case 'offering_made': return say('event.offering_made', event.id, { me, patron: names.patron(data.patron) });
    case 'scroll_backlash': return say('event.scroll_backlash', event.id, { me });
    case 'awakening': return say('event.awakening', event.id, { me, path: names.path(data.path) });
    case 'awakening_weakened': return say('event.awakening_weakened', event.id, { me, path: names.path(data.path) });
    case 'awakening_ended': return say(data.reason === 'deceased' ? 'event.awakening_buried' : 'event.awakening_ended', event.id, { me, path: names.path(data.path) });
    case 'artifact_moved': {
      const key = ({ inherited: 'event.artifact_inherited', gifted: 'event.artifact_gifted', recovered: 'event.artifact_recovered' } as const)[String(data.reason)] ?? 'event.artifact_lost';
      return say(key, event.id, { me, other, artifact: names.artifact(data.artifact) });
    }
    case 'artifact_found': return data.origin === 'given' ? say('event.artifact_given', event.id, { me, artifact: names.artifact(data.artifact) }) : say('event.artifact_found', event.id, { me, where: data.origin === 'ruin' ? '遗迹' : '灵界', artifact: names.artifact(data.artifact) });
    case 'artifact_destroyed': return say('event.artifact_destroyed', event.id, { artifact: names.artifact(data.artifact) });
    case 'captured': return say('event.captured', event.id, { me, other });
    case 'captive_released': return say(variant('event.captive_released', data.reason), event.id, { me });
    case 'ransom_paid': return say('event.ransom_paid', event.id, { me, coins: coinsText(data.coins) });
    case 'persuade_failed': return say('event.persuade_failed', event.id, { me });
    case 'escape_succeeded': return say('event.escape_succeeded', event.id, { me, other });
    case 'escape_failed': return say('event.escape_failed', event.id, { me, chance: percent(Number(data.chance)) });
    case 'injury_healed': return say('event.injury_healed', event.id, { me, areas: (data.areas as Area[]).map((area) => AREA[area]).join('、') });
    case 'illness': return data.kind === 'poison' ? [me, '中了毒。'] : say(Number(data.severity) >= 3 ? 'event.illness_grave' : Number(data.severity) === 2 ? 'event.illness_bad' : 'event.illness', event.id, { me, illness: CONDITION[data.kind as ConditionKind] });
    case 'illness_ended': return say('event.illness_ended', event.id, { me, illness: CONDITION[data.kind as ConditionKind] });
    case 'outbreak': return say('event.outbreak', event.id, { me, place: names.place(data.province) });
    case 'treatment': {
      const target = String(data.target);
      const what = target.startsWith('injury:') ? `${AREA[target.slice(7) as Area]}伤势` : target.startsWith('scar:') ? `${AREA[target.slice(5) as Area]}旧伤` : CONDITION[target as ConditionKind];
      const success = data.success === true;
      return say(a === b ? (success ? 'event.treatment_self_better' : 'event.treatment_self_same') : success ? 'event.treatment_better' : 'event.treatment_same', event.id, { me, other, ailment: what });
    }
    case 'art_learned': return b === undefined ? [me, `学会了${artOf(String(data.art))?.name}。`] : [me, '跟', other, `学会了${artOf(String(data.art))?.name}。`];
    case 'medical_fame': return [me, `行医有了声望，人称${FAME_TITLE[Number(data.tier)]}。`];
    case 'botched': return [me, '没能治好', other, '，医名受损。'];
    case 'patient_coming': return [me, '专程赶来找', other, '求医。'];
    case 'hospital_founded': return data.private === true ? [me, '在', settlement(), '开了一间医馆。'] : [settlement(), '办起了医院。'];
    case 'hospital_hired': return [me, '到', settlement(), '坐诊。'];
    case 'hospital_left': return [me, '不再在', settlement(), '坐诊。'];
    case 'hospital_policy': return [me, `把医院拨款定为${SCHOOL_FUND[data.fund as SchoolFund]}。`];
    case 'squad_medic': return [me, '进了', other, '的小队当医忍。'];
    case 'brewed': return [me, `配出一份${POTIONS[data.potion as PotionId].name}。`];
    case 'potion_used': return a === b ? [me, `用了${POTIONS[data.potion as PotionId].name}${data.worked === true ? '' : '，没见效'}。`] : [me, '给', other, `用了${POTIONS[data.potion as PotionId].name}${data.worked === true ? '' : '，没见效'}。`];
    case 'potion_sold': return [me, `卖掉一份${POTIONS[data.potion as PotionId].name}，得 ${String(data.paid)} 钱。`];
    case 'poison_slipped': return [me, '悄悄给', other, '下了毒。'];
    case 'poison_caught': return [me, '给', other, '下毒时被当场发觉。'];
    case 'first_aid': return [me, '在场上给', other, '做了急救。'];
    case 'lifespan_changed': {
      const months = Number(data.months);
      return [me, `${LIFE_CAUSE[data.cause as LifeCause]}，寿元${months < 0 ? '折损' : '增加'}了 ${Math.abs(months)} 个月。`];
    }
    case 'waning': return [me, '觉得气血一日不如一日，大限不远了。'];
    case 'scarred': return [me, `的${AREA[data.area as Area]}伤好了，却落下旧伤。`];
    case 'food_shortage': return say('event.food_shortage', event.id, { town: settlement() });
    case 'realm_entered': return say('event.realm_entered', event.id, { me, realm: names.realm(data.realm) });
    case 'realm_left': return say(variant('event.realm_left', data.reason), event.id, { me, realm: names.realm(data.realm) });
    case 'realm_trapped': return say('event.realm_trapped', event.id, { me, realm: names.realm(data.realm), span: spanText(Number(data.months)) });
    case 'realm_trial': return say(data.passed === true ? 'event.realm_trial_passed' : 'event.realm_trial_failed', event.id, { me, realm: names.realm(data.realm) });
    case 'exam_opened': return data.domestic === true ? [`各国只有${String(data.nation)}凑得出考生，办一场国内中忍考试，${Number(data.teams)}支小队应考。`] : [`中忍考试开场，${String(data.nation)}承办，${Number(data.teams)}支小队赴考。`];
    case 'exam_cancelled': return [data.reason === 'war' ? '各国都在打仗，这一届中忍考试停办了。' : data.reason === 'few' ? '凑不齐两国的考生，这一届中忍考试停办了。' : '承办国没了，这一届中忍考试半途作罢。'];
    case 'exam_call': return data.role === 'examiner' ? [me, '受邀担任', `${String(data.nation)}中忍考试的考官。`]
      : data.role === 'leader' ? [me, '要决定是否派小队赴', `${String(data.nation)}应考。`]
      : [me, Number(data.stage) === 1 ? '可以报名' : Number(data.stage) === 2 ? '要进' : '要登', Number(data.stage) === 1 ? `${String(data.nation)}的中忍考试。` : Number(data.stage) === 2 ? '野外考场了。' : '擂台了。'];
    case 'exam_stage': return [`中忍考试进入${Number(data.stage) === 2 ? '野外' : '擂台'}关。`];
    case 'exam_out':
      return data.reason === 'written' ? [me, '所在的小队没过笔试。']
        : data.reason === 'field' ? [me, '止步野外考场。']
        : data.reason === 'arena' ? [me, '在擂台上结束了这次考试。']
        : data.reason === 'forfeit' ? [me, '没能撑到下一关，按弃权算。']
        : data.reason === 'absent' ? [me, '没有报名这次中忍考试。']
        : [me, '退出了中忍考试。'];
    case 'exam_snatch': return data.got === true ? [me, '丢下队友抢到了过关名额。'] : [me, '丢下队友抢名额，结果两头落空。'];
    case 'exam_champion': return [me, '拿下', `${String(data.nation)}中忍考试的擂台第一。`];
    case 'promoted': if (data.exam === true) return [me, '凭中忍考试上的表现升为中忍。'];
      return say('event.promoted', event.id, { me, rank: NINJA_RANK[Number(data.rank)] });
    case 'talent_raised': return say('event.talent_raised', event.id, { me, skill: SKILL[data.skill as Skill], grade: TALENTS[Number(data.grade)] });
    case 'blood_omen': return say(Number(data.stage) === 1 ? 'event.blood_omen_elder' : Number(data.stage) === 2 ? 'event.blood_omen_sign' : 'event.blood_omen_near', event.id, { me, sign: BLOOD[data.blood as Blood].omen });
    case 'blood_awakened': return say('event.blood_awakened', event.id, { me, blood: BLOOD[data.blood as Blood].name });
    case 'blood_revealed': return say('event.blood_revealed', event.id, { me, blood: BLOOD[data.blood as Blood].name });
    case 'blood_lost': return say('event.blood_lost', event.id, { blood: BLOOD[data.blood as Blood].name });
    case 'qualified': return say('event.qualified', event.id, { me, rank: RANK[Number(data.rank)], career: names.career(data.career) });
    case 'pact_made': return say('event.pact_made', event.id, { me, patron: names.patron(data.patron), pact: names.pact(data.kind) });
    case 'pact_breached': return say('event.pact_breached', event.id, { me, patron: names.patron(data.patron), times: `第 ${String(data.breaches)} 次` });
    case 'pact_ended': return say(variant('event.pact_ended', data.reason), event.id, { me, patron: names.patron(data.patron), pact: names.pact(data.kind) });
    case 'travel_started': return say('event.travel_started', event.id, { me, place: names.place(data.to), span: spanText(Number(data.months)) });
    case 'arrived': return say('event.arrived', event.id, { me, place: names.place(data.province) });
    case 'teaching_started': return say('event.teaching_started', event.id, { me, other, skill: SKILL[data.skill as Skill] });
    case 'teaching_finished': return say('event.teaching_finished', event.id, { me: other, other: me, skill: SKILL[data.skill as Skill] });
    case 'rehearsal_started': return [...crew(event.who), `开始合练「${names.technique(data.combo)}」。`];
    case 'rehearsal_broken': return [...crew(event.who), `合练「${names.technique(data.combo)}」半途而废。`];
    case 'combo_learned': return [...crew(event.who), `练成了组合忍术「${names.technique(data.combo)}」。`];
    case 'accompany_started': return [me, '陪', other, `练起了${SKILL[data.skill as Skill]}。`];
    case 'heir_pupil': return [me, '收', other, '为嫡传弟子。'];
    case 'legacy_passed': return [me, '承了', other, '的衣钵。'];
    case 'pupil_honor': return [other, '成了上忍，', me, '脸上有光。'];
    case 'breakthrough_open': return [me, `${BREAKTHROUGH[data.kind as BreakthroughKind]}，正是能更进一层的时候。`];
    case 'breakthrough_made': return [me, '在', other, `的点拨下，${SKILL[data.skill as Skill]}有了突破。`];
    case 'breakthrough_missed': return [other, '的法子没对上', me, '的脾气，这一回错过了。'];
    case 'school_founded': return [me, `在${settlement()}办起了忍校。`];
    case 'school_hired': return [me, `到${settlement()}的忍校任教。`];
    case 'school_left':
      return data.reason === 'quit' ? [me, `辞去了${settlement()}忍校的教职。`]
        : data.reason === 'dismissed' ? [me, `不再担任${settlement()}忍校的老师。`]
        : data.reason === 'unpaid' ? [`${settlement()}发不出月俸，`, me, '离开了忍校。']
        : data.reason === 'war' ? ['两国开战，', me, `离开了${settlement()}的忍校。`]
        : data.reason === 'closed' ? [`${settlement()}的忍校关了门，`, me, '另谋生计。']
        : [me, `离开了当地，${settlement()}忍校的课停了一席。`];
    case 'school_graduated': return [me, `从${settlement()}的忍校毕业，成了下忍。`];
    case 'school_policy': return [me, `定下忍校方针：${SCHOOL_FUND[data.fund as SchoolFund]}拨款，${data.war === true ? '备战' : '平时'}。`];
    case 'squad_joined': return [me, '拜入', other, '的小队。'];
    case 'squad_left':
      return data.reason === 'graduated' ? [me, '升为中忍，从', other, '门下出师。']
        : data.reason === 'grown' ? [me, '年满二十，和和气气地离开了', other, '的小队。']
        : data.reason === 'betrayed' ? [me, '与', other, '反目，离队而去。']
        : data.reason === 'war' ? ['两国开战，', me, '离开了', other, '的小队。']
        : data.reason === 'apart' ? [me, '与', other, '分开太久，小队散了伙。']
        : data.reason === 'quit' ? [me, '退出了', other, '的小队。']
        : [other, '让', me, '离队了。'];
    case 'squad_offer': return data.kind === 'invite' ? [other, '想收', me, '进自己的小队。'] : [other, '来向', me, '拜师，想进小队。'];
    case 'squad_hurt': return [me, '随', other, '出任务时受了伤。'];
    case 'squad_retreat': return [me, '带着队员撤了下来，这份合约没有办成。'];
    case 'technique_learned': return say(data.from === null ? 'event.technique_learned' : 'event.technique_taught', event.id, { me, other, technique: names.technique(data.technique) });
    case 'training_month': return [me, '的', trainingText(event)];
    case 'training_stopped': return data.reason === 'town' ? [me, '在当地找不到村镇，停下了苦修。'] : say(data.reason === 'coins' ? 'event.training_stopped_coins' : 'event.training_stopped_tired', event.id, { me });
    case 'goods_bought': return [me, `花 ${String(data.paid)} 钱买下一份${GOODS[data.good as GoodId].name}。`];
    case 'goods_sold': return [me, `卖掉一份${GOODS[data.good as GoodId].name}，得 ${String(data.paid)} 钱。`];
    case 'goods_rewarded': return [me, `办完事，${names.settlement(data.settlement)}另送了一份${GOODS[data.good as GoodId].name}。`];
    case 'gathered': return [me, `采回 ${String(data.found)} 份${GOODS[data.good as GoodId].name}${data.hurt === true ? '，路上受了伤' : ''}。`];
    case 'mine_opened': return [names.settlement(data.settlement), `扩了${GOODS[data.good as GoodId].name}的产场。`];
    case 'caravan_robbed': return [names.settlement(data.from), '运往', names.settlement(data.to), `的一批${GOODS[data.good as GoodId].name}在路上被劫了。`];
    case 'embargo_set': return [me, data.on === true ? '下令禁运，稀有材料不再运往' : '解除了禁运，货路重新通向', names.world.nations.find((item) => item.id === data.target)?.name ?? '别国', '。'];
    case 'workshop_opened': return [me, `在${names.settlement(data.settlement)}开了一间工坊。`];
    case 'apprentice_joined': return [me, '拜在', other, '的工坊门下。'];
    case 'workshop_inherited': return [me, '接下了', other, '留下的工坊。'];
    case 'secret_devised': return [me, `琢磨出打${GEAR[data.item as GearId].name}的秘传「${String(data.name)}」。`];
    case 'secret_passed': return [me, `把秘传「${String(data.name)}」传给了`, other, '。'];
    case 'secret_lost': return [`秘传「${String(data.name)}」随`, me, '一起失传了。'];
    case 'craft_rank': return [me, `的手艺传开了，如今称得上${data.line === undefined ? '' : LINE_NAME[data.line as CraftLine]}${RANK_NAMES[Number(data.rank)]}。`];
    case 'gear_bought': return say('event.gear_bought', event.id, { me, item: GEAR[data.item as GearId].name });
    case 'gear_sold': return say('event.gear_sold', event.id, { me, item: GEAR[data.item as GearId].name, paid: `${String(data.paid)} 钱` });
    case 'commissioned': return say('event.commissioned', event.id, { me, other, item: GEAR[data.item as GearId].name });
    case 'forge_done': return say(data.delivered === true ? 'event.forge_done' : 'event.forge_unpaid', event.id, { me, item: GEAR[data.item as GearId].name });
    case 'commission_void': return say('event.commission_void', event.id, { me, other, item: GEAR[data.item as GearId].name });
    case 'order_offered': return say('event.order_offered', event.id, { me, other, item: GEAR[data.item as GearId].name });
    case 'masterwork': return say('event.masterwork', event.id, { me, work: names.artifact(data.artifact) });
    case 'gear_given': return say('event.gear_given', event.id, { me, other, item: GEAR[data.item as GearId].name });
    case 'looted': return say('event.looted', event.id, { me, other, loot: [...(data.items as GearId[]).map((id) => GEAR[id].name), ...(Number(data.coins) > 0 ? [`${String(data.coins)} 钱`] : []), ...(data.artifacts as string[]).map((id) => names.artifact(id))].join('、') });
    case 'activity_done': return data.kind === 'drill' ? say('event.drill_done', event.id, { me, arm: ARM_NAME[data.arm as Arm] }) : data.kind === 'train' ? say('event.training_done', event.id, { me, skill: SKILL[data.skill as Skill] }) : say('event.rest_done', event.id, { me });
    case 'couple_formed': return say('event.couple_formed', event.id, { me, other });
    case 'couple_ended': return say('event.couple_ended', event.id, { me, other });
    case 'birth': return event.who.length >= 3 ? say('event.birth', event.id, { me: other, other: who(event.who[2]), child: me }) : say('event.birth_alone', event.id, { me });
    case 'expecting': return say('event.expecting', event.id, { me, other });
    case 'newcomer': return say('event.newcomer', event.id, { me, town: settlement(), skill: SKILL[data.skill as Skill] });
    case 'combat': {
      const sides = data.sides as number[][];
      const killed = data.killed as number[];
      const result = ({ win: 'win', lose: 'lose', escaped: 'escaped' } as const)[String(data.result)] ?? 'draw';
      const cast = { me: people(sides[0]), other: people(sides[1]), lead: who(sides[0][0]), place: names.place(data.province) };
      return [...say(`event.combat_${data.mode === 'sparring' ? 'spar' : 'fight'}_${result}`, event.id, cast), ...(killed.length > 0 ? ['，', ...say('event.combat_deaths', event.id, { dead: people(killed) })] : []), '。'];
    }
    case 'contract_created': return say('event.contract_created', event.id, { town: names.settlement(data.issuer), kind: goalText(names, data), pay: coinsText(data.reward) });
    case 'work_offered': return say('event.work_offered', event.id, { me, town: names.settlement(data.issuer), kind: goalText(names, data) });
    case 'contract_accepted': return say('event.contract_accepted', event.id, { me, town: names.settlement(data.issuer), kind: goalText(names, data) });
    case 'contract_loaded': return say('event.contract_loaded', event.id, { me, town: names.settlement(data.from), goods: goods() });
    case 'contract_completed': return say('event.contract_completed', event.id, { me, town: names.settlement(data.issuer), kind: goalText(names, data), pay: coinsText(data.reward) });
    case 'contract_ended': return say(variant('event.contract_ended', data.reason), event.id, { town: names.settlement(data.issuer), kind: goalText(names, data) });
    case 'patrol_injury': return say('event.patrol_injury', event.id, { me, area: AREA[data.area as Area] });
    case 'road_ambush': return say(data.repelled === true ? 'event.ambush_repelled' : 'event.ambush_robbed', event.id, { me });
    case 'person_found': return say('event.person_found', event.id, { me, other, place: names.place(data.province) });
    case 'lead_found': return say('event.lead_found', event.id, { me, other, place: names.place(data.province) });
    case 'mediated': return say(data.done === true ? 'event.mediated' : 'event.mediated_failed', event.id, { me, other, third: who(event.who[2]) });
    case 'sentenced': return say('event.sentenced', event.id, { me, other, town: settlement() });
    case 'infiltrated': return say(data.outcome === 'done' ? 'event.infiltrated_done' : data.outcome === 'hurt' ? 'event.infiltrated_hurt' : 'event.infiltrated_caught', event.id, { me, town: settlement() });
    case 'errand_done': {
      const def = errandDef(names.content, String(data.errand));
      return def === undefined ? [me, '办了一件差事。'] : fill((data.done === true ? def.done : def.failed).text, { me, place: names.place(data.province), town: names.settlement(data.issuer) });
    }
    case 'rumor': return say('event.rumor', event.id, { other, news: beliefText(names, data.topic, data.subject, data.value) });
    case 'healer_relayed': return [me, '把', ...beliefText(names, 'location', String(data.subject), String(data.value)), '的事告诉了', other, '。'];
    case 'bounty': {
      if (data.town === undefined) return say('event.bounty_nobody', event.id, { me });
      const town = names.settlement(data.town);
      if (data.paid === 0) return say('event.bounty_none', event.id, { me, town });
      return say(data.paid === data.due ? 'event.bounty' : 'event.bounty_short', event.id, { me, town, pay: coinsText(data.paid) });
    }
    case 'ruin_explored': return say(variant('event.ruin_explored', data.outcome), event.id, { me, ruin: names.ruin(data.ruin) });
    case 'ruin_opened': return say('event.ruin_opened', event.id, { me, ruin: names.ruin(data.ruin), realm: names.realm(data.realm) });
    case 'ruin_collapsed': return say('event.ruin_collapsed', event.id, { ruin: names.ruin(data.ruin) });
    case 'creature_slain': return say('event.creature_slain', event.id, { me, creature: names.creature(data.creature) });
    case 'creature_encounter': return b === undefined ? say(data.outcome === 'mauled' ? 'event.creature_mauled' : 'event.creature_repelled', event.id, { me, creature: names.creature(data.creature) }) : say('event.creature_saved', event.id, { me, other, creature: names.creature(data.creature) });
    case 'branch_founded': return say(data.amicable === true ? 'event.branch_founded' : 'event.branch_split', event.id, { me, name: String(data.name) });
    case 'branch_joined': return say('event.branch_joined', event.id, { me, name: String(data.name) });
    case 'branch_head': return say('event.branch_head', event.id, { me, name: String(data.name) });
    case 'clan_industry': return [`${names.clan(data.clan)}的${INDUSTRY_NAME[data.kind as IndustryKind]}${data.level === 1 ? '建起来了。' : `扩到了 ${String(data.level)} 级。`}`];
    case 'clan_gift': return [`${names.clan(data.clan)}给${names.clan(data.other)}送了礼。`];
    case 'clan_sabotage': return [data.won === true ? `${names.clan(data.clan)}暗地里坏了${names.clan(data.other)}一笔生意。` : `${names.clan(data.clan)}给${names.clan(data.other)}使绊子，被当场撞破。`];
    case 'clan_founded': return [me, `带着 ${String(data.count)} 人自立门户，立起了${names.clan(data.clan)}。`];
    case 'clan_allied': return [`${names.clan(data.clan)}与${names.clan(data.other)}结为盟好。`];
    case 'clan_ally_ended': return [`${names.clan(data.clan)}与${names.clan(data.other)}的盟约作废。`];
    case 'clan_war': return [`${names.clan(data.clan)}向${names.clan(data.other)}开了族战。`];
    case 'clan_clash': return [`族战一阵，${names.clan(data.clan)}胜了${names.clan(data.other)}。`];
    case 'clan_peace': return [data.won === true ? `族战收场，${names.clan(data.clan)}赢了${names.clan(data.other)}。` : `${names.clan(data.clan)}与${names.clan(data.other)}罢兵。`];
    case 'clan_elder': return [me, `进了${names.clan(data.clan)}的长老席。`];
    case 'clan_challenge': return data.won === true ? [me, '比试胜过', names.person(event.who[1]) as never, '，取而代之坐上长老席。'] : [me, '挑战长老没有胜。'];
    case 'clan_forced': return data.won === true ? [me, `在${names.clan(data.clan)}逼下族长，自己坐了上去。`] : [me, `逼${names.clan(data.clan)}族长让位不成，丢了长老之位。`];
    case 'clan_contest': return [`${names.clan(data.clan)}有人要争族长，半年后长老会推举。`];
    case 'clan_vote': return data.kept === true ? [me, `经长老会推举，保住了${names.clan(data.clan)}族长之位。`] : [me, `经长老会推举，做了${names.clan(data.clan)}族长。`];
    case 'clan_guest': return [me, `投到${names.clan(data.clan)}门下做客卿。`];
    case 'branch_mark': return say(data.mark === 'people' ? 'event.branch_people' : 'event.branch_generations', event.id, { me, name: String(data.name) });
    case 'branch_offer': return say('event.branch_offer', event.id, { me, clan: names.clan(data.clan) });
    case 'branch_council': {
      const slots = { me, other: names.person(event.who[1]), name: String(data.name), clan: names.clan(data.clan) };
      if (data.kind === 'split') return say(data.leader === true ? 'event.council_split_leader' : 'event.council_split', event.id, slots);
      return say(data.kind === 'return' ? 'event.council_return' : 'event.council_claim', event.id, slots);
    }
    case 'branch_answer': return say(`event.council_${String(data.result)}` as Parameters<typeof say>[0], event.id, { me, other: names.person(event.who[1]), name: String(data.name) });
    case 'branch_merged': return say(data.reason === 'takeover' ? 'event.branch_takeover' : data.reason === 'extinct' ? 'event.branch_extinct' : 'event.branch_dissolved', event.id, { name: String(data.name) });
    case 'war_summons': {
      const slots = { me, from: String(data.from), to: String(data.to) };
      if (data.ruler === true) return say(data.role === 'defend' ? 'event.summons_guard' : 'event.summons_lead', event.id, slots);
      return say(`event.summons_${String(data.role)}` as Parameters<typeof say>[0], event.id, slots);
    }
    case 'war_duty': {
      const ruler = data.ruler === true;
      if (data.choice === 'medic') return [me, '报名随军行医。'];
      if (data.choice === 'stay') return say(data.blamed === true ? 'event.duty_blamed' : 'event.duty_stay', event.id, { me });
      if (data.choice === 'escort') return say(data.won === true ? 'event.duty_escort' : 'event.duty_escortHurt', event.id, { me, from: names.settlement(data.from), to: names.settlement(data.to) });
      return say(`event.duty_${data.choice === 'front' ? (ruler ? 'lead' : 'front') : ruler ? 'guard' : 'hold'}` as Parameters<typeof say>[0], event.id, { me });
    }
    case 'war_backed': return [`${String(data.from)}自知兵力不足，`, ...(data.ally === null ? [] : [`请动盟国${String(data.ally)}助阵${Number(data.hired) > 0 ? '，' : ''}`]), ...(Number(data.hired) > 0 ? [`又花钱请来${String(data.hired)}名好手`] : []), '。'];
    case 'duel_helpers': return [me, '自忖敌不过', other, '，请来', ...people(event.who.slice(1)), '助阵', Number(data.hired) > 0 ? `（其中${String(data.hired)}人是花钱请的）。` : '。'];
    case 'encounter': return data.cause === 'ambush' ? [other, '记着旧账，在半路截住了', me, '。'] : [me, '办差路上撞见', other, '，一言不合动了手。'];
    case 'duel_aftermath': return [me, ...(Number(data.renown) > 0 ? ['这一仗传开了，名声涨了。'] : Number(data.renown) < 0 ? ['这一仗传开了，名声受损。'] : ['打完细细回想。']),
      ...(data.technique === null ? [] : [`从对手那里悟到了「${names.technique(String(data.technique))}」。`])];
    case 'scouted': return data.done === true ? [me, '打探清了', other, '的底细。'] : data.noticed === true ? [me, '打探', other, '时露了行迹，对方记下了。'] : [me, '打探', other, '，什么也没问出来。'];
    case 'duel_avoided': return [me, '掂量了一下，不愿同', other, '硬拼，避开了。'];
    case 'rank_match': {
      const name = BOARD_NAME[data.board as Board];
      const how = data.board === 'medicine' ? '比救治' : data.board === 'craft' ? '比打造' : '切磋';
      return [me, `为${name}榜的名次同`, other, `${how}，`, ...(data.outcome === 'draw' ? ['不分高下。'] : data.outcome === 'win' ? ['赢了。'] : ['输了。'])];
    }
    case 'duel_challenge': return data.board !== undefined ? [other, `为${BOARD_NAME[data.board as Board]}榜的名次，要同`, me, '比一场。'] : data.friendly === true ? [other, '慕名而来，想同', me, '切磋一场。'] : data.target === true ? [other, '找上门来，要同', me, '决斗。'] : [me, '接到口信：', other, '与', who(event.who[2]), '要动手，有人请你助阵。'];
    case 'assassination':
      if (data.noticed === true) return [other, '趁夜暗算', me, '，被当场察觉。'];
      if (data.exposed !== true) return [me, '遭人暗算身亡，下手的是谁无人知晓。'];
      return [other, '暗算', me, data.killed === true ? '得手，事后败露。' : '失手，只伤了人，事情传开了。'];
    case 'war_battle': return say('event.battle', event.id, { winner: String(data.from), loser: String(data.to) });
    case 'war_return': {
      const report = say(`event.return_${data.ruler === true ? 'lead_' : ''}${data.won === true ? 'won' : 'lost'}` as Parameters<typeof say>[0], event.id, { me });
      // 战果是世界大事，赏钱只给本人和全知视角看。旧战报可能没有实付记录。
      if (data.won === true && (a === names.world.player.id || names.all) && typeof data.paid === 'number' && Number.isSafeInteger(data.paid) && data.paid >= 0) {
        report.push(`赏钱实领 ${data.paid} 钱。`);
      }
      return report;
    }
    case 'clan_leader': return say('event.clan_leader', event.id, { me, clan: names.clan(data.clan) });
    case 'kage_named': return say('event.kage_named', event.id, { me, title: String(data.title), nation: String(data.nation) });
    case 'kage_taken': return say('event.kage_taken', event.id, { me, other, title: String(data.title), nation: String(data.nation) });
    case 'kage_refused': return say('event.kage_refused', event.id, { me, other, title: String(data.title) });
    case 'office_filled': return say('event.office_filled', event.id, { me, town: settlement() });
    case 'office_taken': return say('event.office_taken', event.id, { me, other, town: settlement() });
    case 'office_refused': return say('event.office_refused', event.id, { me, other, town: settlement() });
    case 'office_threatened': return say('event.office_threatened', event.id, { me, other, town: settlement() });
    case 'delegated': return say('event.delegated', event.id, { me, other, town: settlement() });
    case 'resigned': return say('event.resigned', event.id, { me });
    case 'role_filled': return say('event.role_filled', event.id, { me, town: settlement(), place: names.blueprint(data.blueprint), role: names.content.blueprints.find((item) => item.id === data.blueprint)?.slots[Number(data.slot)] ?? '职位' });
    case 'institution_founded': return say('event.institution_founded', event.id, { me, town: settlement(), place: names.blueprint(data.blueprint) });
    case 'institution_declined': return say('event.institution_declined', event.id, { town: settlement(), place: names.blueprint(data.blueprint) });
    case 'institution_recovered': return say('event.institution_recovered', event.id, { town: settlement(), place: names.blueprint(data.blueprint) });
    case 'institution_dissolved': return say(data.reason === 'vacant' ? 'event.institution_vacant' : 'event.institution_unpaid', event.id, { town: settlement(), place: names.blueprint(data.blueprint) });
    case 'knowledge_taught': return say('event.knowledge_taught', event.id, { me, town: settlement(), knowledge: names.knowledge(data.knowledge) });
    case 'research_started': return say('event.research_started', event.id, { me, town: settlement(), knowledge: names.knowledge(data.knowledge) });
    case 'research_cancelled': return say('event.research_cancelled', event.id, { town: settlement(), knowledge: names.knowledge(data.knowledge) });
    case 'knowledge_invented': return say(data.again === true ? 'event.knowledge_rediscovered' : 'event.knowledge_invented', event.id, { me, town: settlement(), knowledge: names.knowledge(data.knowledge) });
    case 'knowledge_archived': return say('event.knowledge_archived', event.id, { town: settlement(), knowledge: names.knowledge(data.knowledge) });
    case 'knowledge_lost': return say('event.knowledge_lost', event.id, { knowledge: names.knowledge(data.knowledge) });
    case 'village_founded': return say('event.village_founded', event.id, { me, place: names.place(data.province), name: String(data.name) });
    case 'war_declared': return say('event.war_declared', event.id, { from: String(data.from), to: String(data.to) });
    case 'war_campaign': return say(data.casualties === 0 ? 'event.war_standoff' : 'event.war_campaign', event.id, { winner: String(data.winner), town: names.settlement(data.at), loser: String(data.loser), toll: `${String(data.casualties)} 人` });
    case 'war_shortage': return say('event.war_shortage', event.id, { name: String(data.name) });
    case 'war_ended': return say(data.winner === null ? 'event.war_ended' : 'event.war_won', event.id, { from: String(data.from), to: String(data.to), span: spanText(Number(data.months)), winner: String(data.winner), toll: `${String(data.casualties)} 人` });
    case 'alliance_formed': return say('event.alliance_formed', event.id, { from: String(data.from), to: String(data.to) });
    case 'alliance_ended': return say(data.reason === 'broken' ? 'event.alliance_broken' : 'event.alliance_lapsed', event.id, { from: String(data.from), to: String(data.to) });
    case 'alliance_aid': return say('event.alliance_aid', event.id, { from: String(data.from), to: String(data.to) });
    case 'arrears': return [`${data.settlement === undefined ? String(data.nation) : settlement()}的公库${ARREARS_NAME[Number(data.stage) - 1]}。`];
    case 'arrears_cleared': return [`${data.settlement === undefined ? String(data.nation) : settlement()}的欠账还清了。`];
    case 'clan_loan_ask': return [`${names.clan(data.clan)}有族人想向族库借 ${String(data.amount)} 钱，等族长拿主意。`];
    case 'loan_taken': return [`${String(data.borrower)}向${String(data.lender)}借了 ${String(data.amount)} 钱，每季利息 ${String(data.rate)}%。`];
    case 'loan_repaid': return [`${String(data.borrower)}还清了欠${String(data.lender)}的账。`];
    case 'loan_defaulted': return [`${String(data.borrower)}赖了${String(data.lender)}的账。`];
    case 'loan_written_off': return [`${String(data.lender)}勾销了${String(data.borrower)}的欠账。`];
    case 'tax_set': return [me, `把${String(data.nation)}的税定为${TAX_NAME[data.rate as TaxRate]}。`];
    case 'custom_changed': return say('event.custom_changed', event.id, { nation: String(data.nation), rule: `${CUSTOM_KIND_NAME[data.kind as CustomKind]}改为${customText(data.kind as CustomKind, data.to as string)[0]}`, why: CUSTOM_REASON[data.reason as CustomReason] });
    case 'vassal_made': return [`${String(data.to)}认${String(data.from)}为宗主，从此年年纳贡。`];
    case 'vassal_ended': return [data.reason === 'released' ? `${String(data.from)}放归了附庸${String(data.to)}。` : data.reason === 'broke' ? `${String(data.to)}不再向${String(data.from)}称臣。` : data.reason === 'risen' ? `${String(data.to)}已成大国，与${String(data.from)}平起平坐。` : `${String(data.from)}衰落，${String(data.to)}自立门户。`];
    case 'peace_offer': return [`${String(data.from)}遣使送来和议，等你答复。`];
    case 'peace_refused': return [`${String(data.from)}回绝了${String(data.to)}的和议。`];
    case 'treaty_torn': return [`${String(data.from)}撕毁了与${String(data.to)}的和约。`];
    case 'peace_signed': {
      const items = [
        ...(Number(data.coins) > 0 ? [`赔款 ${String(data.coins)} 钱`] : []),
        ...(typeof data.settlement === 'string' ? [`割让${names.settlement(data.settlement)}`] : []),
        ...(data.vassal === true ? ['称附庸'] : []),
      ];
      return [`${String(data.from)}与${String(data.to)}议和，${items.length === 0 ? '双方不赔不割' : `${String(data.from)}${items.join('、')}`}${data.captives === true ? '，互还俘虏' : ''}，停战 ${String(data.years)} 年。`];
    }
    case 'peace_mission': {
      const job = data.role === 'envoy' ? '出使' : '护送使节前往';
      const to = String(data.to);
      if (data.outcome === 'called') return [me, `奉命${job}${to}议和。`];
      if (data.outcome === 'declined') return [me, `推掉了${job}${to}的差事。`];
      if (data.outcome === 'ambushed') return [me, `${job}${to}途中遇袭负伤，和谈没能办成。`];
      return [me, `${job}${to}，${data.ambushed === true ? '途中打退了伏击，' : ''}${data.outcome === 'agreed' ? '和议谈成了。' : '对方没有点头。'}`];
    }
    case 'festival_here': {
      const town = names.settlement(data.town);
      return [data.state === 'cancelled' ? `${town}正在打仗，今年的${String(data.festival)}停办了。` : data.state === 'plain' ? `${town}${data.why === 'fever' ? '闹着疫病' : '缺粮'}，今年的${String(data.festival)}从简。` : `${town}办起了${String(data.festival)}。`];
    }
    case 'festival_joined': {
      const name = String(data.festival);
      switch (data.choice) {
        case 'family': return [me, `陪家里人过了${name}。`];
        case 'team': return [me, `和队友一起逛了${name}。`];
        case 'contest': return [me, `在${name}上同`, other, data.won === true ? '比试了一场，赢了。' : '比试了一场，输了。'];
        case 'stall': return [me, `在${name}上摆摊，挣了 ${String(data.coins)} 钱。`];
        case 'mourn': return [me, `在${name}上祭奠了`, other, '。'];
        default: return [me, `独自看了看${name}的热闹。`];
      }
    }
    case 'vassal_guard': return [`宗主${String(data.from)}出兵替${String(data.to)}守城。`];
    case 'war_trampled': return [`${String(data.from)}与${String(data.to)}的仗打到了${String(data.name)}地界上，田里的粮被踏坏不少。`];
    case 'nation_rose': return [`${String(data.name)}疆土日广，从此算作大国。`];
    case 'nation_fell': return [`${String(data.name)}丢城失地，沦为小国。`];
    case 'war_passage': return say('event.war_passage', event.id, { from: String(data.from), via: String(data.via), to: String(data.to) });
    case 'settlement_taken': return say('event.settlement_taken', event.id, { town: settlement(), from: String(data.from), to: String(data.to) });
    case 'gang_formed': return [me, `在${names.place(String(data.province))}拉起了${String(data.name)}，一共 ${String(data.size)} 人。`];
    case 'gang_disbanded': return [`${String(data.name)}${data.why === 'leaderless' ? '没人接头目，' : '人手不够，'}散了伙。`];
    case 'gang_head': return [me, `接手做了${String(data.name)}的头目。`];
    case 'gang_market': return [`${String(data.name)}管起了${settlement()}的黑市。`];
    case 'gang_absorbed': return [`${String(data.winner)}吞并了${String(data.loser)}，收下 ${String(data.joined)} 人。`];
    case 'gang_target': return [other, data.job === 'suppress' ? `奉${String(data.name)}之命带人来剿` : `带着${String(data.name)}的人找上`, me, data.job === 'suppress' ? '。' : data.job === 'takeover' ? '，要抢地盘。' : `，要${JOB_TEXT[data.job as GangJob]}。`];
    case 'gang_joined': return [me, `入了${String(data.name)}。`];
    case 'gang_left': return [me, data.why === 'expelled' ? `被${String(data.name)}逐了出去。` : `退出了${String(data.name)}。`];
    case 'gang_order': return [`${String(data.name)}的头目命`, me, '对', other, `动手${JOB_TEXT[data.job as GangJob]}，限 ${String(data.months)} 个月。`];
    case 'gang_refused': return [me, `推掉了${String(data.name)}头目的命令，一年里第 ${String(data.count)} 次。`];
    case 'gang_attacked': return [me, `打上${String(data.name)}的门，向`, other, data.success === true ? '动手，赢了。' : '动手，没能打赢。'];
    case 'gang_suppressed': return [`${String(data.nation)}出兵清剿${String(data.name)}，`, me, data.success === true ? '没能守住，组织覆灭。' : '带人挡了下来。'];
    case 'gang_hired': return [me, `暗中出钱，雇${String(data.name)}对`, other, `动手${JOB_TEXT[data.job as GangJob]}。`];
    case 'gang_tolerated': return [me, data.on === true ? `收下${String(data.name)}的钱，不再过问。` : `不再收${String(data.name)}的钱。`];
    case 'gang_leak': return [me, `代表${String(data.nation)}雇${String(data.name)}对`, other, '下手的事败露了。'];
    case 'gang_hunt': return [me, `带着${String(data.name)}盯上了${names.place(String(data.province))}的${String(data.beast)}。`];
    case 'gang_beast_sold': return [`${String(data.name)}把${String(data.beast)}卖给了${String(data.nation)}，得 ${String(data.price)} 钱。`];
    case 'gang_beast_offer': return [`${String(data.name)}擒下了${String(data.beast)}，向`, me, `开价 ${String(data.price)} 钱。`];
    case 'gang_beast_freed': return [`${String(data.name)}擒下了${String(data.beast)}却找不到买主，只好放了。`];
    case 'gang_crime': return [`${String(data.name)}的`, me, '对', other, `动手${JOB_TEXT[data.job as GangJob]}，${data.success === true ? '得手了' : '没有得手'}${Number(data.coins) > 0 ? `，抢走 ${String(data.coins)} 钱` : ''}。`];
    case 'market_fenced': return [me, `在黑市出手了${GEAR[data.item as GearId].name}，得 ${String(data.paid)} 钱。`];
    case 'market_goods': return [me, `花 ${String(data.paid)} 钱从黑市买到${GOODS[data.good as GoodId].name}。`];
    case 'market_intel': return [me, '打听到', other, data.captive === true ? '被人扣着，人在' : '眼下在', `${names.place(String(data.province))}。`];
    case 'market_order': return [me, `向${String(data.name)}下单${JOB_TEXT[data.job as GangJob]}`, other, `，付了 ${String(data.coins)} 钱。`];
    case 'market_order_done': return [`${String(data.name)}办成了`, me, '下的单子：', other, data.job === 'kill' ? '已经没命。' : '被绑来交给了下单人。'];
    case 'market_order_void': return [me, '对', other, `下的${JOB_TEXT[data.job as GangJob]}单没有办成，退回 ${String(data.coins)} 钱。`];
    case 'kin_permit': return [me, `得到某影准许，${String(data.months)} 个月内可以进封印书库。`];
    case 'kin_break_in': return [me, data.success === true ? '趁夜潜进了封印书库。' : '潜入封印书库时被守卫拿住，带伤逃开，名声扫地。'];
    case 'kin_primer': return [me, '在封印书库读通了那卷禁书，看得懂禁术卷轴了。'];
    case 'kin_learned': return event.who.length > 1 ? [other, '把', `${KIN_ARTS[data.art as KinId].name}私下传给了`, me, '。'] : [me, `学会了${KIN_ARTS[data.art as KinId].name}。`];
    case 'kin_practiced': return [me, `闭门修炼${KIN_ARTS[data.art as KinId].name}。`];
    case 'graft_done': return [me, `换眼成了，得了${[...(data.blood === undefined ? [] : [`${BLOOD[data.blood as Blood].name}的血继`]), ...(data.eye === undefined ? [] : [EYES[data.eye as EyeKind].name])].join('和')}。`];
    case 'eye_awakened': return [me, data.why === 'grief' ? '悲痛之下，' : '生死一线间，', `开了${EYES[data.eye as EyeKind].name}。`];
    case 'eye_advanced': return [me, `的${EYES[data.eye as EyeKind].name}进到了第 ${String(data.stage)} 阶${data.stage === 2 ? `，使得出「${eyeArtOf(String(data.art))?.name ?? '无名'}」了` : '，寿数也折了一截'}。`];
    case 'eye_blind': return [me, `的${EYES[data.eye as EyeKind].name}耗尽了，眼前一片模糊。`];
    case 'graft_failed': return [me, '换眼没有成，头部受了重伤。'];
    case 'graft_lost': return [me, data.reason === 'taken' ? '移植来的眼被人夺走了。' : '排异没压住，移植来的眼废了。'];
    case 'graft_reprisal': return [me, '换来的眼惊动了原主的族人和亲人，结下了仇。'];
    case 'eye_hunt': return [me, '盯上一双移植来的眼，动了手。'];
    case 'kin_backlash': return [me, `遭${KIN_ARTS[data.art as KinId].name}反噬，${data.tier === 1 ? '伤了身子' : data.tier === 3 ? '落下绝症，日子不多了' : '留下了好不了的损伤'}。`];
    case 'kin_mutual': return [me, '引爆同归印，', ...(data.success === true ? ['带着', other, '一起死了。'] : ['没能带走', other, '。'])];
    case 'kin_drain': return event.who.length > 1 ? [me, '以夺元术夺走了', other, `的性命，添寿 ${String(data.months)} 个月。`] : [me, `掳走一名镇民施了夺元术，添寿 ${String(data.months)} 个月。`];
    case 'kin_wither': return [me, `以枯荣术耗功力换寿，添寿 ${String(data.months)} 个月。`];
    case 'kin_transfer': return event.who.length > 1 ? [me, '以移寿术挪走了', other, `的年月，添寿 ${String(data.months)} 个月。`] : [me, `掳走一名镇民施了移寿术，添寿 ${String(data.months)} 个月。`];
    case 'kin_substitute': return event.who.length > 1 ? [me, '以替命术把绝症过给了', other, '。'] : [me, '以替命术把绝症过给了一名掳来的镇民。'];
    case 'kin_ritual': return [me, '以三条人命布下血祭阵，蓄起一击。'];
    case 'kin_blast': return [me, '放出血祭阵蓄起的一击。'];
    case 'kin_exposed': return [me, `动用${KIN_ARTS[data.art as KinId].name}的事败露了。`];
    case 'kin_raise': return [me, '以尸傀术让', other, '的遗体重新站了起来。'];
    case 'kin_puppet_gone': return [me, '的尸傀朽坏散去了。'];
    case 'kin_summon': return [me, '唤回', other, data.boon === 'teach' ? `的魂，学到了${names.technique(String(data.technique))}。` : data.boon === 'fight' ? '的魂，请对方代打下一场。' : '的魂，说了一阵话。'];
    case 'kin_ban': return [`${String(data.nation)}${data.allow === true ? '解禁了' : '重新封禁了'}${KIN_ARTS[data.art as KinId].name}。`];
    case 'root_founded': return [me, `暗中拉起了根，${data.aim === 'seize' ? '图谋影位' : '只为护村'}。`];
    case 'root_joined': return [me, '入了', other, '的根。'];
    case 'root_offer': return [other, '暗中来问', me, '愿不愿入根。'];
    case 'root_refused': return [me, '回绝了', other, '的招揽。'];
    case 'root_left': return [me, '退出了根。'];
    case 'root_disbanded': return [me, '的根散了。'];
    case 'root_informed': return [me, `向${String(data.nation)}的某影告发了根。`];
    case 'root_exposed': return [...event.who.flatMap((id, index): Part[] => (index === 0 ? [{ person: id }] : ['、', { person: id }])), `在${String(data.nation)}结党的事败露了，全数通缉。`];
    case 'root_coup': return [me, `起兵夺${String(data.title)}之位，`, data.success === true ? '成了。' : '败了。'];
    case 'root_probe': return [me, data.found === true ? `查到了根的踪迹，根的暴露到了 ${String(data.exposure)}。` : '查了一圈，没有查到什么。'];
    case 'anbu_joined': return [me, `进了${String(data.nation)}的暗部。`];
    case 'anbu_left': return [me, data.why === 'expelled' ? '屡次抗命，被逐出暗部。' : data.why === 'dismissed' ? '被撤出暗部。' : '离开了暗部。'];
    case 'anbu_trial': return [me, data.passed === true ? '撑过了暗部的考核。' : '没撑过暗部的考核。'];
    case 'anbu_invited': return [String(data.nation), '的某影派人来问', me, '愿不愿进暗部。'];
    case 'anbu_order': return ['密令到了：', me, `须在 ${String(data.months)} 个月内${ANBU_KIND[data.kind as AnbuKind]}，目标是`, other, '。'];
    case 'anbu_refused': return [me, `推掉了密令，一年内第 ${String(data.count)} 次。`];
    case 'anbu_mission': return [me, `奉命${ANBU_KIND[data.kind as AnbuKind]}，目标`, other, data.success === true ? `，事成，领到 ${String(data.paid)} 钱。` : '，失了手。'];
    case 'anbu_strike': return [me, '遭人暗杀身亡，下手的人没有留下姓名。'];
    case 'anbu_suspected': return [me, '的行踪开始有人起疑。'];
    case 'anbu_exposed': return [me, `是${String(data.nation)}暗部的身份公开了。`];
    case 'rogue_declared': return [me, `${data.cause === 'chose' ? '叛逃离开' : data.cause === 'grudge' ? '与某影结怨，出走' : data.cause === 'unpaid' ? '久领不到俸禄，出走' : data.cause === 'forbidden' ? '动用禁术败露，逃离' : data.cause === 'plot' ? '结党谋逆败露，逃离' : '恶名在外，被逐出'}${String(data.from)}，悬赏 ${String(data.bounty)} 钱。`];
    case 'ranking_prize': return [me, `${data.nation === undefined ? '天下' : String(data.nation)}${BOARD_NAME[data.board as Board]}榜列第 ${String(data.place)}，得赏 ${String(data.coins)} 钱。`];
    case 'power_prize_clan': return [me, `所在的${names.clan(data.clan)}列家族榜第 ${String(data.place)}，族库得赏 ${String(data.coins)} 钱。`];
    case 'power_prize_village': return [`${String(data.name)}列忍村榜第 ${String(data.place)}，国库得赏 ${String(data.coins)} 钱。`];
    case 'power_poached_clan': return [me, `被${names.clan(data.other)}许了安家钱，离开${names.clan(data.clan)}去做客卿。`];
    case 'power_poached_village': return [me, `被${String(data.to)}许了安家钱，离开${String(data.from)}。`];
    case 'powers_posted': return [`家族榜与忍村榜放出，家族第一是${names.clan(data.clan)}，忍村第一是${String(data.name)}。`];
    case 'rankings_posted': return ['各榜放出，天下综合实力第一是', me, '。'];
    case 'rogue_warning': return [me, `名声太坏，${String(data.months)} 个月后还不挽回，本国就要发榜通缉。`];
    case 'rogue_hunted': return [other, '接了榜，找上了', me, '。'];
    case 'rogue_jailed': return [me, `被交给${String(data.from)}，服刑 ${String(data.months)} 个月。`];
    case 'rogue_refuge': return [me, `投靠了${String(data.name)}。`];
    case 'rogue_cleared': return [me, data.coins === 0 ? `刑满，重新算作${String(data.from)}的人。` : `交了 ${String(data.coins)} 钱赎罪金，重归${String(data.from)}。`];
    case 'bounty_claimed': return [me, `凭`, other, `的榜向${String(data.from)}领到 ${String(data.paid)} 钱${data.paid === data.due ? '' : '（库钱不够，没给足）'}。`];
    case 'bounty_void': return [me, '榜上的发榜国已经不在，悬赏作废。'];
    case 'band_joined': return [me, '与', other, '结成一伙。'];
    case 'band_left': return [me, '离开了同伙。'];
    case 'shadow_work': return data.done === true ? [me, `在${settlement()}做了一桩黑活，到手 ${String(data.paid)} 钱。`] : [me, `在${settlement()}做黑活失了手，带伤脱身。`];
    case 'beast_sealed': return [me, data.how === 'birth' ? `生来体内就封着${String(data.beast)}。` : `体内封入了${String(data.beast)}，成为${String(data.nation)}的人柱力。`];
    case 'beast_loose': return [me, `身故，体内的${String(data.beast)}散去，过些时候会回到野外。`];
    case 'beast_fought': return [...event.who.flatMap((id, index): Part[] => (index === 0 ? [{ person: id }] : ['、', { person: id }])), data.won === true ? `打赢了${String(data.beast)}。` : `败给了${String(data.beast)}。`];
    case 'beast_taken': return [me, `体内的${String(data.beast)}被抽出，封给了`, other, data.survived === true ? '，人活了下来。' : '。'];
    case 'beast_tamed': return [me, `与体内的${String(data.beast)}又熟了一分。`];
    case 'beast_rampage': return [me, `体内的${String(data.beast)}暴走，${data.hurt === 0 ? '所幸身边没有人。' : `伤了身边 ${String(data.hurt)} 个人。`}`];
    case 'beast_volunteer': return [me, `向${String(data.nation)}的某影请缨，愿做人柱力。`];
    case 'beast_offer': return [String(data.nation), '收服了', String(data.beast), '，某影想封进', me, '体内，等一个答复。'];
    case 'beast_refused': return [me, `回绝了做${String(data.beast)}人柱力的事。`];
    case 'beast_threat': return [me, '落在', other, `手里，对方想抽走${String(data.beast)}。拖过 ${String(data.months)} 个月就危险了，得想法子脱身。`];
    case 'beast_wild': return [`${String(data.beast)}又在${names.place(data.province)}出没了。`];
    case 'nationality_changed': return [me, `从此算作${String(data.name)}的人。`];
    case 'nation_formed': return say('event.nation_formed', event.id, { me, town: settlement(), from: String(data.from), name: String(data.name) });
    case 'nation_joined': return say('event.nation_joined', event.id, { name: String(data.name), to: String(data.to) });
    case 'nation_dissolved': return say('event.nation_dissolved', event.id, { name: String(data.name) });
    case 'gift_given': return say('event.gift_given', event.id, { me, other });
    case 'trained_together': return say('event.trained_together', event.id, { me, other });
    case 'match_arrived': return say('event.match_arrived', event.id, { me, other });
    case 'match_left': return say('event.match_left', event.id, { me, other });
    case 'spent_time': return say(data.good === true ? 'event.good_time' : 'event.bad_time', event.id, { me, other });
    case 'transfer': return say('event.transfer', event.id, { me, goods: goods(), from: names.settlement(data.from), to: names.settlement(data.to) });
    case 'wish_received': case 'wish_fulfilled': case 'wish_lapsed':
      return say(`event.${event.type}` as PhraseKey, event.id, { me, other, wish: wishParts(names, data.kind as Wish['kind'], data.target as string | number) });
    case 'retired': return say('event.retired', event.id, { me });
    case 'story_begun': return say('event.story_begun', event.id, { me, title: storyDef(names.content, String(data.story))?.title ?? '' });
    case 'story_step': return storyParts(event, turnOf(storyDef(names.content, String(data.story))!.steps[String(data.step)], String(data.branch))?.past ?? '', names);
    case 'story_ended': return storyParts(event, storyEnd(event, names)?.text ?? '', names);
    case 'story_passed': return say('event.story_passed', event.id, { me, title: storyDef(names.content, String(data.story))?.title ?? '' });
    case 'story_lapsed': return say(variant('event.story_lapsed', data.reason), event.id, { me, title: storyDef(names.content, String(data.story))?.title ?? '' });
    case 'life_lapsed': return say('event.life_lapsed', event.id, { title: lifeDef(names.content, String(data.event))?.title ?? '', other });
    case 'life_choice': return [...(data.late === true ? [...say('event.life_late', event.id, {}), '：'] : []), ...fill(lifeOption(names.content, String(data.event), String(data.option))?.past ?? '', { me: who(a), other: who(b), thing: names.thing(data.about) })];
    case 'life_echo': {
      const echo = lifeOption(names.content, String(data.event), String(data.option))?.echo;
      const text = data.legacy === true ? echo?.legacy : data.alone === true ? echo?.alone?.text : echo?.text;
      return fill(text ?? '', { me: who(a), other: data.other === true ? who(b) : undefined, from: data.legacy === true ? who(event.who.at(-1)) : undefined, thing: names.thing(data.about) });
    }
    case 'sandbox': return ['世界的法则被改动了。'];
    case 'spy_op_started': return [me, `动身潜入${names.settlement(data.settlement)}，打算${SPY_AIMS[data.aim as SpyAim]}。`];
    case 'spy_step': return [me, `${String(data.approach)}，${data.success === true ? '成了' : '没成'}，暴露度 ${String(data.exposure)}。`];
    case 'spy_blown': return [me, `在${names.settlement(data.settlement)}败露了。`];
    case 'spy_escaped': return [me, `从${names.settlement(data.settlement)}脱身了。`];
    case 'spy_aborted': return [me, `放弃了${names.settlement(data.settlement)}的潜入。`];
    case 'spy_done': return [me, `在${names.settlement(data.settlement)}${data.aim === 'sabotage' ? '烧了粮仓' : '偷到了情报'}，全身而退，领到 ${String(data.paid)} 钱。`];
    case 'spy_caught': return [me, `是${String(data.from)}的间谍，被${String(data.nation)}拿住关了起来。`];
    case 'spy_swept': return data.count === 0 ? [me, '在本地查了一遍，没查出什么。'] : [me, `在本地查了一遍，查出 ${String(data.count)} 个别国的人。`];
    case 'spy_fled': return [me, '脱身跑了。'];
    case 'spy_leak': return [String(data.nation), '有情报走漏了。'];
    case 'spy_exchanged': return ['两国换俘，', me, '和', other, '各自回国。'];
    case 'spy_ransomed': return [`${String(data.nation)}出 ${String(data.coins)} 钱赎回了`, me, '。'];
    case 'spy_doomed': return [String(data.nation), '判了', me, '死罪，下个月行刑。'];
    case 'spy_executed': return [me, `以间谍罪被${String(data.nation)}处死。`];
    case 'turn_offer': return [other, `私下找到`, me, `，要对方替${String(data.nation)}递消息。`];
    case 'turn_accepted': return [me, `答应暗地里替${String(data.nation)}做事。`];
    case 'turn_refused': return [me, `回绝了${String(data.nation)}的拉拢。`];
    case 'turn_passed': return [me, `向${String(data.nation)}递了一回情报，收下 ${String(data.paid)} 钱。`];
    case 'turn_quit': return [me, `和${String(data.nation)}断了往来。`];
    case 'turn_confessed': return [me, `向本国坦白了${String(data.nation)}的拉拢。`];
    case 'turn_exposed': return [me, `通敌的事在${String(data.nation)}败露。`];
    case 'way_joined': return [me, '拜', other, `为师，走上了${WAYS[data.way as WayKind].name}的路。`];
    case 'way_rank': return [me, `的${WAYS[data.way as WayKind].name}本事到了「${String(data.rank)}」。`];
    case 'way_practiced': return [me, `下功夫练${WAYS[data.way as WayKind].name}的手艺，熟练到了 ${String(data.xp)}。`];
    case 'puppet_made': return [me, `造出了${String(data.puppet)}。`];
    case 'puppet_repaired': return [me, `把${String(data.puppet)}修好了。`];
    case 'puppet_broken': return [me, `的${String(data.puppet)}散了架，要修过才能再用。`];
    case 'ward_raised': return [me, `在${names.settlement(data.settlement)}布下了结界。`];
    case 'kin_sealed': return [me, '封住了', other, '身上的禁术。'];
    case 'rogue_tracked': return [me, '凝神追索，感知到', other, `眼下在${names.place(data.province)}。`];
    case 'ambush_sensed': return [me, '早早察觉', other, '埋伏在前，绕开了。'];
    case 'blade_won': return [me, `通过考选，接过了名刀「${String(data.blade)}」，入了名刀众。`];
    case 'blade_missed': return event.who.length > 1 ? [me, `输给了`, other, `，没能拿到「${String(data.blade)}」。`] : [me, `去寻「${String(data.blade)}」，没寻着。`];
    case 'blade_returned': return [me, data.member === true ? `交回了「${String(data.blade)}」，离开了名刀众。` : `把「${String(data.blade)}」送回了刀库。`];
    case 'blade_deserted': return [me, `带着名刀「${String(data.blade)}」走了。`];
    case 'blade_seized': return [me, '从', other, data.stored === true ? `手里夺回「${String(data.blade)}」，交还刀库。` : `手里夺走了名刀「${String(data.blade)}」。`];
    case 'blade_lost': return [`名刀「${String(data.blade)}」流落在${names.place(data.province)}一带。`];
    case 'blade_found': return [me, `寻得了流落的名刀「${String(data.blade)}」。`];
    case 'blade_hunt': return [me, '奉名刀众之命，向', other, `讨还「${String(data.blade)}」。`];
    case 'blades_disbanded': return [`${String(data.nation)}的名刀众散了。`];
    case 'blades_founded': return [me, `在${String(data.nation)}重开了名刀众。`];
    case 'summon_contract': return data.how === 'taught' ? [me, '经', other, `引荐，与${String(data.family)}一族立了契。`] : [me, `寻到圣地，与${String(data.family)}一族立了契。`];
    case 'summon_missed': return [me, `去寻${String(data.family)}一族，没寻着${data.hurt === true ? '，还带了一身伤回来。' : '。'}`];
    case 'summon_tended': return [me, `陪${String(data.beast)}待了些日子，交情到了 ${String(data.bond)}。`];
    case 'summon_hurt': return [me, `的${String(data.beast)}受了伤，要养 ${String(data.months)} 个月。`];
    case 'summon_died': return [me, `的${String(data.beast)}战死了，往后应召的是${String(data.heir)}。`];
    case 'scroll_stolen': return [me, `摸走了${names.clan(String(data.clan))}的卷轴，学会了${names.technique(String(data.technique))}。`];
    case 'scroll_caught': return [me, `偷看${names.clan(String(data.clan))}的卷轴时被撞见了。`];
    case 'secret_exposed': return [me, `偷学${names.clan(String(data.clan))}秘传的事败露了。`];
    case 'secret_hunt': return [me, `奉${names.clan(String(data.clan))}的意思，找上`, other, '讨还秘传。'];
    case 'secret_reclaimed': return [me, `被废去了偷来的${names.technique(String(data.technique))}。`];
    case 'sage_started': return [me, '进了圣地，开始修仙术。'];
    case 'sage_made': return [me, ...(data.family === undefined ? [] : [`得${String(data.family)}一族传授，`]), '悟得仙术。'];
    case 'sage_failed': return [me, data.hurt === true ? '修仙术没能成，受了重伤。' : '修仙术的时机错过了。'];
    case 'rule_fired': return a === undefined ? [`${names.rule(data.rule)}。`] : [`${names.rule(data.rule)}：`, who(a), '。'];
    case 'rule_offered': return [`${names.rule(data.rule)}：`, who(a), '需要做出决定。'];
    case 'rule_expired': return [`${names.rule(data.rule)}：`, who(a), '错过了决定的时机。'];
    case 'objective_done': return [`达成目标：${names.content.scenarios.find((item) => item.id === data.scenario)?.objectives.find((item) => item.id === data.objective)?.label ?? ''}。`];
    default: return ['发生了一些事。'];
  }
}

type LogEntry = [round: number, actor: number, action: OrderAction | 'dodge' | 'broken' | 'trump' | 'unsummon', target: number | null, technique: string | null, damage: number | null];
const SCHOOL: Partial<Record<Skill, 'taijutsu' | 'ninjutsu' | 'genjutsu'>> = { taijutsu: 'taijutsu', ninjutsu: 'ninjutsu', genjutsu: 'genjutsu' };

/** 战报的一行属于哪一种：攻击按技法的门类和伤害的轻重分开。伤害在 50 至 250 之间。 */
export function logKey(names: Names, [, , action, , technique, damage]: LogEntry): PhraseKey {
  if (action === 'retreat') return damage === null ? 'combat.retreat_failed' : 'combat.retreat';
  if (action === 'tool') return technique === 'pill' ? 'combat.tool_pill' : technique === 'wardscroll' ? 'combat.tool_ward' : damage === null ? 'combat.tool_miss' : 'combat.tool_hit';
  if (action !== 'strike') return `combat.${action as Exclude<OrderAction, 'strike' | 'retreat' | 'tool' | 'aid' | 'summon' | 'sage' | 'puppet'>}`;
  const skill = names.content.techniques.find((item) => item.id === technique)?.skill ?? (technique !== null && (summonMoveName(technique) ?? puppetMoveName(technique) ?? swordMoveName(technique)) !== undefined ? 'taijutsu' : technique !== null && technique.startsWith('eye-') ? eyeArtOf(technique.slice(4))?.skill : undefined);
  return `combat.${(skill && SCHOOL[skill]) ?? 'other'}_${damage === null ? 'miss' : damage < 150 ? 'light' : damage < 220 ? 'medium' : 'heavy'}`;
}
export function logText(names: Names, line: LogEntry, seed = 0, turn = 0): { round: number; parts: Part[] } {
  const [round, actor, action, target, technique, damage] = line;
  if (action === 'summon') return { round, parts: [who(actor), '结印按地，叫出了通灵兽。'] };
  if (action === 'sage') return { round, parts: [who(actor), '凝神蓄力，引自然之气入体。'] };
  if (action === 'puppet') return { round, parts: [who(actor), '抖开丝线，放出了傀儡。'] };
  if (action === 'unsummon') return { round, parts: [who(actor), '退出了场。'] };
  if (action === 'trump') return { round, parts: [who(actor), `亮出了从没在人前使过的「${names.technique(technique)}」，`, who(target ?? undefined), '毫无防备。'] };
  return { round, parts: say(logKey(names, line), seed, { me: who(actor), other: who(target ?? undefined), technique: names.technique(technique), damage: `${damage} 点伤害` }, turn) };
}
/** 一场交锋的战报。同一种动作在一场里轮流用不同的说法，重看时不变。 */
export function battleText(names: Names, event: GameEvent): { round: number; parts: Part[] }[] {
  const used = new Map<PhraseKey, number>();
  // 通灵兽不在人物表里，名字记在事件上。
  const beasts = new Map(((event.data.summons ?? []) as unknown as [number, number, string, string][]).map(([id, owner, , name]) => [id, { owner, name }]));
  const named = (line: { round: number; parts: Part[] }): { round: number; parts: Part[] } => ({
    round: line.round, parts: line.parts.map((part) => (typeof part === 'object' && 'person' in part ? beasts.get(part.person)?.name ?? part : part)),
  });
  const combos = (event.data.combos ?? []) as unknown as [string, number[]][];
  return (event.data.log as unknown as LogEntry[]).map((line) => {
    const [round, actor, action, target, technique, damage] = line;
    if (action === 'summon') {
      const beast = [...beasts.entries()].find(([id, item]) => item.owner === actor && id > -1_000_000)?.[1];
      return { round, parts: [who(actor), `结印按地，叫出了${beast?.name ?? '通灵兽'}。`] };
    }
    if (action === 'dodge') return { round, parts: [who(actor), '沉下身子，专等着闪开来招。'] };
    if (action === 'broken') return { round, parts: [who(actor), '抢在结印之前贴了上去，', who(target ?? undefined), '这一手没能使出来。'] };
    const members = combos.find(([id, ids]) => id === technique && ids.includes(actor))?.[1];
    if (members !== undefined) {
      return named({ round, parts: [...crew(members), `合力使出「${names.technique(technique)}」，`, ...(damage === null ? [who(target ?? undefined), '闪开了。'] : [who(target ?? undefined), `受了 ${damage} 点伤害。`])] });
    }
    const key = logKey(names, line);
    const turn = used.get(key) ?? 0;
    used.set(key, turn + 1);
    return named(logText(names, line, event.id, turn));
  });
}

/** 每类事件归入一个主题，供编年史筛选。 */
export const TOPIC: Record<string, string> = {};
const topics: Record<string, string> = {
  生死: 'lifespan_changed waning blood_lost death birth newcomer illness illness_ended outbreak treatment injury_healed scarred first_aid potion_used poison_slipped poison_caught botched patient_coming expecting',
  人生: 'life_lapsed life_choice life_echo story_begun story_step story_ended story_lapsed story_passed',
  人情: 'festival_here festival_joined blood_revealed couple_formed couple_ended spent_time gift_given trained_together match_arrived match_left rumor healer_relayed control_changed retired protagonist taken_in wish_received wish_fulfilled wish_lapsed branch_founded branch_joined branch_head branch_mark branch_merged branch_council branch_answer clan_elder clan_challenge clan_forced clan_contest clan_vote clan_guest clan_founded clan_allied clan_ally_ended clan_war clan_clash clan_peace clan_industry clan_gift clan_sabotage clan_loan_ask',
  修行: 'ranking_prize rankings_posted power_prize_clan power_prize_village power_poached_clan power_poached_village powers_posted kin_permit kin_break_in kin_primer kin_learned kin_practiced kin_backlash eye_awakened eye_advanced eye_blind scroll_stolen scroll_caught secret_exposed secret_hunt secret_reclaimed graft_done graft_failed graft_lost graft_reprisal eye_hunt kin_mutual kin_raise kin_puppet_gone kin_summon spy_op_started spy_step spy_blown spy_escaped spy_aborted spy_done spy_caught spy_swept spy_fled way_joined way_rank way_practiced puppet_made puppet_repaired puppet_broken summon_contract summon_missed summon_tended summon_hurt summon_died sage_started sage_made sage_failed kin_drain kin_wither kin_transfer kin_substitute kin_ritual kin_blast kin_exposed exam_opened exam_cancelled exam_call exam_stage exam_out exam_snatch exam_champion rehearsal_started rehearsal_broken combo_learned teaching_started teaching_finished technique_learned squad_joined squad_left squad_offer squad_hurt squad_medic hospital_hired hospital_left art_learned medical_fame school_hired school_left school_graduated accompany_started heir_pupil legacy_passed pupil_honor breakthrough_open breakthrough_made breakthrough_missed training_month training_stopped activity_done qualified promoted talent_raised blood_omen blood_awakened travel_started arrived',
  合约: 'contract_created work_offered contract_accepted contract_loaded contract_completed contract_ended squad_retreat patrol_injury road_ambush person_found lead_found mediated sentenced infiltrated errand_done',
  交锋: 'ambush_sensed blade_hunt blade_seized rogue_tracked scouted encounter duel_aftermath combat gang_target gang_crime gang_attacked market_fenced market_goods market_intel market_order market_order_done market_order_void brewed potion_sold goods_bought goods_sold goods_rewarded gathered mine_opened caravan_robbed embargo_set craft_rank workshop_opened apprentice_joined workshop_inherited secret_devised secret_passed secret_lost gear_bought gear_sold gear_given commissioned forge_done commission_void order_offered masterwork looted captured captive_released ransom_paid duel_helpers duel_avoided duel_challenge rank_match assassination persuade_failed escape_succeeded escape_failed',
  邦国: 'spy_leak spy_exchanged spy_ransomed spy_doomed spy_executed turn_offer turn_accepted turn_refused turn_passed turn_quit turn_confessed turn_exposed ward_raised kin_sealed blade_won blade_missed blade_returned blade_deserted blade_lost blade_found blades_disbanded blades_founded school_policy hospital_policy hospital_founded gang_formed gang_disbanded gang_head gang_market gang_absorbed gang_joined gang_left gang_order gang_refused gang_suppressed gang_hired gang_tolerated gang_leak alliance_formed alliance_ended alliance_aid peace_signed peace_offer peace_refused peace_mission treaty_torn vassal_made vassal_ended vassal_guard war_trampled nation_rose nation_fell war_passage war_backed war_declared war_campaign war_shortage war_ended war_summons war_duty war_battle war_return settlement_taken nation_formed nationality_changed rogue_declared rogue_warning rogue_hunted rogue_jailed kin_ban anbu_joined anbu_left anbu_trial anbu_invited anbu_order anbu_refused anbu_mission anbu_strike anbu_suspected anbu_exposed root_founded root_joined root_offer root_refused root_left root_disbanded root_informed root_exposed root_coup root_probe beast_sealed beast_loose beast_fought beast_taken beast_volunteer beast_refused beast_offer beast_threat beast_wild rogue_refuge rogue_cleared bounty_claimed bounty_void band_joined band_left shadow_work nation_joined nation_dissolved kage_named kage_taken kage_refused custom_changed tax_set arrears arrears_cleared loan_taken loan_repaid loan_defaulted loan_written_off clan_leader branch_offer office_filled office_taken office_refused office_threatened delegated resigned transfer food_shortage village_founded gang_hunt gang_beast_sold gang_beast_offer gang_beast_freed',
  学问: 'school_founded institution_founded institution_declined institution_recovered institution_dissolved role_filled knowledge_taught research_started research_cancelled knowledge_invented knowledge_archived knowledge_lost study_begun study_dropped knowledge_refined',
  项目: 'project_started project_event project_choice project_paused project_done project_abandoned project_income project_report',
  秘境: 'offering_made omen scroll_studied scroll_backlash awakening awakening_weakened awakening_ended artifact_moved artifact_found artifact_destroyed realm_entered realm_left realm_trapped realm_trial pact_made pact_renewed pact_breached pact_ended ruin_explored ruin_opened ruin_collapsed creature_slain creature_encounter bounty beast_tamed beast_rampage',
};
for (const [topic, types] of Object.entries(topics)) for (const type of types.split(' ')) TOPIC[type] = topic;
export const TOPICS = [...Object.keys(topics), '其他'];

export const BREAKTHROUGH: Record<BreakthroughKind, string> = { fight: '刚打过一场，还在回想招式', setback: '受了挫，正憋着一口气', heart: '同师父说起了心里话' };
export const SCHOOL_FUND: Record<SchoolFund, string> = { low: '低档', mid: '中档', high: '高档' };
export const NINJA_RANK = ['', '下忍', '中忍', '上忍'];

export const healthText = (person: Person): string => [
  ...person.injuries.map((item) => `${AREA[item.area]}${INJURY[item.level]}`), ...(person.scars ?? []).map((area) => `${AREA[area]}旧伤`), ...person.conditions.map((item) => `${CONDITION[item.kind]}（${['', '轻', '中', '重'][item.severity]}）`),
].join('、') || '无伤病';

export const CUSTOM_REASON: Record<CustomReason, string> = {
  defeat: '打输丢了地方', peace: '太平了十年', massacre: '阵上死伤太惨', split: '有地方分了出去', shaken: '换君时人心不稳', decree: '某影下令', petition: '主事们进言',
};
export const customText = (kind: CustomKind, value: string): [string, string] => (CUSTOM_TEXT[kind] as Record<string, [string, string]>)[value];
/** 这单酬金另外要扣多少、加多少。 */
export function payNote(sim: Sim, issuer: string, reward: number, taker: Person | null): string {
  const { cut, bonus } = payTerms(sim, issuer, reward, taker);
  return cut > 0 ? `（抽成后到手 ${reward - cut}）` : bonus > 0 ? `（另有厚酬 ${bonus}）` : '';
}
/** 到了这一国，当地怎么待你。 */
export const TREATMENT_TEXT: Record<Treatment, string> = {
  native: '本国人。',
  open: '外来人，做事拜师和国人一样，可以入籍，也肯收叛忍。',
  tax: '外来人，酬金抽两成；入籍和投靠各交十文。',
  closed: '外来人，只能接送信和收购的活，当地人不收你做弟子，不能入籍或投靠。',
  enemy: '敌国人，合约和拜师一概不给，不能入籍或投靠。',
};
