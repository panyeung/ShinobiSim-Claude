/**
 * 自动试玩后来补上的命令：一张表登记每种命令叫什么、什么时候考虑、可以试哪些写法。
 * 写法只从当前世界里取候选对象，不改世界；拿不准能不能做的交给 check 去答。
 */
import type { Command, CommandType } from '../src/engine/commands';
import { present, type Sim } from '../src/engine/sim';
import { gearPrice, GEAR } from '../src/engine/systems/gear';
import { treatmentOptions } from '../src/engine/systems/health';
import { corpsesFor, captivesFor, ownFor, shadesFor } from '../src/engine/systems/kinjutsu';
import { LOANS, loansOf } from '../src/engine/systems/loans';
import { MED_ARTS } from '../src/engine/systems/medicine';
import { FAMILIES } from '../src/engine/systems/summons';
import { MATCH_BOARDS } from '../src/engine/systems/rank-match';
import { donorsFor } from '../src/engine/systems/transplant';
import { gangsOf } from '../src/engine/systems/underground';
import {
  ARMS, CLINIC_PRICES, GEAR_IDS, GOOD_IDS, INDUSTRIES, KIN_BOONS, KIN_IDS, POTION_IDS,
  SCHOOL_FUNDS, SCHOOL_SKILLS, SKILLS, SPY_AIMS_IDS, SPY_APPROACHES, STRATEGIES, TAX_RATES, type Account, type Lender, type Person,
} from '../src/engine/types';
import { TONICS } from '../src/engine/systems/lifespan';

export interface Ctx { sim: Sim; me: ReturnType<Sim['person']>; roll: <T>(items: readonly T[]) => T[] }

const neighbours = new WeakMap<Ctx, number[]>();
/** 同一处的人，熟的在前。一个月里很多写法都要用，记下来免得反复排序。 */
export function nearby(ctx: Ctx): number[] {
  let found = neighbours.get(ctx);
  if (found === undefined) {
    const { sim, me } = ctx;
    found = sim.living.filter((other) => other.id !== me.id && other.loc === me.loc && present(other))
      .map((other) => ({ id: other.id, warmth: (sim.w.relations[`${other.id}>${me.id}`]?.affection ?? 0) + (sim.w.relations[`${me.id}>${other.id}`]?.affection ?? 0) }))
      .sort((a, b) => b.warmth - a.warmth || a.id - b.id).map((item) => item.id);
    neighbours.set(ctx, found);
  }
  return found;
}
/** 熟人优先，再随手挑几个别的，免得每次都问同样的人。 */
export const some = (ctx: Ctx, limit = 8): number[] => {
  const all = nearby(ctx);
  return [...ctx.roll(all.slice(0, limit)), ...ctx.roll(all.slice(limit)).slice(0, 4)];
};

/** 不限在哪的人，随手挑几个。打听、下单、密令这些够得着远处。 */
const anyone = ({ sim, me, roll }: Ctx, limit = 6): number[] => roll(sim.living.filter((other) => other.id !== me.id)).slice(0, limit).map((item) => item.id);
const clanmates = ({ sim, me, roll }: Ctx, limit = 10): number[] =>
  (me.clan === null ? [] : roll(sim.living.filter((other) => other.id !== me.id && other.clan === me.clan)).slice(0, limit).map((item) => item.id));
const offices = ({ sim, me }: Ctx): string[] => sim.w.offices.filter((item) => item.holder === me.id).map((item) => item.settlement);
/** 主事才能办的事：有职务就拿自己的镇子试，没有就拿脚下的镇子试一下，好记下为什么不行。 */
const seats = (ctx: Ctx): string[] => {
  const own = offices(ctx);
  const here = ctx.sim.mainSettlement(ctx.me.loc);
  return own.length > 0 ? own : here === undefined ? [] : [here.id];
};
const nations = ({ sim, roll }: Ctx): string[] => roll(sim.w.nations).map((item) => item.id);
const clans = ({ sim, me, roll }: Ctx): string[] => roll(sim.w.clans).filter((item) => item.id !== me.clan).map((item) => item.id);
const goods = ({ roll }: Ctx) => roll(GOOD_IDS);
const gear = ({ roll }: Ctx) => roll(GEAR_IDS);
/** 学得来、教得出的只有入门那一级，高级的要靠行医攒。 */
const starterArts = ({ roll }: Ctx) => roll(MED_ARTS.filter((art) => art.tier === 1));
/** 个人能借的上限比村、族、国低。 */
const loanSizes = (borrower: Account): readonly number[] => (borrower.kind === 'person' ? LOANS.amounts.slice(0, 2) : LOANS.amounts);
const held = ({ me }: Ctx) => [...new Set([...me.gear.worn, ...me.gear.pouch, ...GEAR_IDS.filter((id) => (me.gear.spare[id] ?? 0) > 0)])];
const gangs = ({ sim, roll }: Ctx): number[] => roll(gangsOf(sim)).map((item) => item.id);
const schools = ({ sim, roll }: Ctx): string[] => roll(sim.w.schools ?? []).map((item) => item.settlement);
const hospitals = ({ sim, roll }: Ctx) => roll(sim.w.hospitals ?? []).map((item) => ({ settlement: item.settlement, owner: item.owner ?? null }));
const pupils = ({ sim, me }: Ctx): number[] => [...new Set([
  ...(sim.w.bonds ?? []).filter((item) => item.mentor === me.id).map((item) => item.pupil),
  ...(sim.w.squads ?? []).filter((item) => item.leader === me.id).flatMap((item) => item.members.map((member) => member.id)),
])];
const members = ({ sim, me }: Ctx): number[] => (sim.w.squads ?? []).find((item) => item.leader === me.id)?.members.map((member) => member.id) ?? [];
const captives = ({ sim, me }: Ctx): number[] => sim.living.filter((item) => item.captive?.by === me.id).map((item) => item.id);
/** 血继禁术拿谁下手：俘虏和自己人各挑几个，null 是掳镇民。 */
const victims = (ctx: Ctx): (number | null)[] => [
  ...ctx.roll([...captivesFor(ctx.sim, ctx.me), ...ownFor(ctx.sim, ctx.me)]).slice(0, 4).map((item) => item.id), null,
];
const bodies = (people: readonly Person[], ctx: Ctx): number[] => ctx.roll(people).slice(0, 4).map((item) => item.id);

/** 受控角色自己能出面借钱、放钱的账户。 */
function ownAccounts(ctx: Ctx): Account[] {
  const { sim, me } = ctx;
  return [
    { kind: 'person' as const, id: String(me.id) },
    ...offices(ctx).map((id) => ({ kind: 'village' as const, id })),
    ...sim.w.clans.filter((item) => item.leader === me.id).map((item) => ({ kind: 'clan' as const, id: item.id })),
    ...sim.w.nations.filter((item) => item.ruler === me.id).map((item) => ({ kind: 'nation' as const, id: item.id })),
  ];
}
const others = (ctx: Ctx): Account[] => [
  ...ctx.roll(ctx.sim.w.settlements).slice(0, 3).map((item) => ({ kind: 'village' as const, id: item.id })),
  ...ctx.roll(ctx.sim.w.clans).slice(0, 3).map((item) => ({ kind: 'clan' as const, id: item.id })),
  ...ctx.roll(ctx.sim.w.nations).slice(0, 3).map((item) => ({ kind: 'nation' as const, id: item.id })),
  ...some(ctx).slice(0, 3).map((id) => ({ kind: 'person' as const, id: String(id) })),
];
const lenders = (ctx: Ctx): Lender[] => ctx.roll<Lender>([
  { kind: 'daimyo' }, { kind: 'merchant' },
  ...ctx.sim.w.nations.map((item) => ({ kind: 'nation' as const, id: item.id })),
  ...ctx.sim.w.clans.map((item) => ({ kind: 'clan' as const, id: item.id })),
]);

/** reply 是等着答复的事，最先考虑；deed 是随手就办的；work 占身子，排在合约之后。 */
type Slot = 'reply' | 'deed' | 'work';
type Entry<T extends CommandType> = [label: string, slot: Slot, make: (ctx: Ctx) => Extract<Command, { type: T }>[]];
type Table = { [T in CommandType]?: Entry<T> };

/** 不带参数的命令。 */
const plain = <T extends CommandType>(type: T, label: string, slot: Slot = 'deed'): Entry<T> => [label, slot, () => [{ type } as Extract<Command, { type: T }>]];

export const ADDED: Table = {
  // 小队与带徒。
  squadAnswer: ['答复师徒之约', 'reply', ({ sim, roll }) => (sim.w.squadOffer === undefined ? [] : roll([true, false]).map((accept) => ({ type: 'squadAnswer', accept })))],
  breakthrough: ['应对突破时刻', 'reply', ({ roll }) => roll(['push', 'talk', 'wait'] as const).map((choice) => ({ type: 'breakthrough', choice }))],
  examAnswer: ['应对中忍考试', 'reply', ({ sim, roll }) => (sim.w.exam?.session?.ask === undefined ? [] : roll([true, false]).map((yes) => (
    { type: 'examAnswer', join: yes, show: yes, keep: yes, judge: roll(['strict', 'normal', 'lenient'] as const)[0] })))],
  claimSpoils: ['分战利品', 'reply', ({ sim, me }) => sim.w.spoils.filter((item) => item.taker === me.id)
    .map((item) => ({ type: 'claimSpoils', from: item.from, gear: item.gear, coins: true, artifacts: item.artifacts }))],
  squadInvite: ['收人入小队', 'deed', (ctx) => some(ctx).map((target) => ({ type: 'squadInvite', target }))],
  squadAsk: ['拜入小队', 'deed', (ctx) => some(ctx).map((leader) => ({ type: 'squadAsk', leader }))],
  squadLeave: plain('squadLeave', '离队'),
  squadDismiss: ['请队员离队', 'deed', (ctx) => members(ctx).map((member) => ({ type: 'squadDismiss', member }))],
  squadDrill: ['小队合练', 'work', ({ roll }) => roll(SKILLS).map((skill) => ({ type: 'squadDrill', skill }))],
  squadCaution: ['小队遇险先撤', 'deed', ({ sim, me }) => [{ type: 'squadCaution', on: (sim.w.squads ?? []).find((item) => item.leader === me.id)?.cautious !== true }]],
  squadMedic: ['配医忍', 'deed', (ctx) => [...some(ctx).map((medic) => ({ type: 'squadMedic' as const, medic })), { type: 'squadMedic', medic: null }]],
  setFocus: ['定指点方向', 'deed', (ctx) => [...pupils(ctx), ...some(ctx)].flatMap((pupil) => ctx.roll(SKILLS).slice(0, 2).map((skill) => ({ type: 'setFocus', pupil, skill })))],
  accompany: ['陪弟子', 'deed', (ctx) => pupils(ctx).map((pupil) => ({ type: 'accompany', pupil }))],
  takeHeir: ['立嫡传弟子', 'deed', (ctx) => pupils(ctx).map((pupil) => ({ type: 'takeHeir', pupil }))],
  dropPupil: ['不再指点', 'deed', (ctx) => pupils(ctx).map((pupil) => ({ type: 'dropPupil', pupil }))],
  drill: ['练器械', 'work', ({ roll }) => roll(ARMS).map((arm) => ({ type: 'drill', arm, months: roll([3, 6, 12])[0] }))],
  rankChallenge: ['向榜上人挑战', 'deed', (ctx) => some(ctx).flatMap((target) => ctx.roll(MATCH_BOARDS).slice(0, 3).map((board) => ({ type: 'rankChallenge', target, board })))],
  scout: ['打探底细', 'deed', (ctx) => some(ctx).map((target) => ({ type: 'scout', target }))],
  setLoot: ['定战利品取法', 'deed', ({ roll }) => [{ type: 'setLoot', loot: { gear: roll([true, false])[0], coins: true, artifacts: roll([true, false])[0] } }]],

  // 工坊、装备与买卖。
  answerBid: ['答复定做', 'reply', ({ sim, roll }) => (sim.w.bid === undefined ? [] : roll([true, false]).map((accept) => ({ type: 'answerBid', accept })))],
  nameWork: ['给名器起名', 'reply', ({ sim, me }) => sim.w.artifacts.filter((item) => item.forged?.namer === me.id).map((item) => ({ type: 'nameWork', artifact: item.id, name: '试作' }))],
  openWorkshop: plain('openWorkshop', '开工坊'),
  closeWorkshop: plain('closeWorkshop', '关工坊'),
  takeApprentice: ['收学徒', 'deed', (ctx) => some(ctx).map((target) => ({ type: 'takeApprentice', target }))],
  dismissApprentice: ['辞退学徒', 'deed', ({ sim, me }) => (sim.w.workshops?.find((item) => item.owner === me.id)?.apprentices ?? []).map((target) => ({ type: 'dismissApprentice', target }))],
  joinWorkshop: ['进工坊当学徒', 'deed', (ctx) => {
    const owners = new Set((ctx.sim.w.workshops ?? []).map((item) => item.owner));
    return nearby(ctx).filter((id) => owners.has(id)).map((master) => ({ type: 'joinWorkshop', master }));
  }],
  leaveWorkshop: plain('leaveWorkshop', '离开工坊'),
  deviseSecret: ['琢磨秘传做法', 'deed', (ctx) => gear(ctx).filter((item) => GEAR[item].kind !== 'tool').map((item) => ({ type: 'deviseSecret', item }))],
  passSecret: ['传秘传', 'deed', (ctx) => (ctx.sim.w.secrets ?? []).filter((entry) => entry.holders.includes(ctx.me.id))
    .flatMap((entry) => some(ctx).map((target) => ({ type: 'passSecret', secret: entry.id, target })))],
  buyGood: ['买货', 'deed', (ctx) => goods(ctx).map((good) => ({ type: 'buyGood', good }))],
  sellGood: ['卖货', 'deed', (ctx) => goods(ctx).filter((good) => (ctx.me.goods?.[good] ?? 0) > 0).map((good) => ({ type: 'sellGood', good }))],
  gather: ['采集', 'work', (ctx) => goods(ctx).map((good) => ({ type: 'gather', good }))],
  nourish: ['服补品', 'deed', ({ roll }) => roll(TONICS).map((good) => ({ type: 'nourish', good }))],
  forge: ['打造', 'work', (ctx) => gear(ctx).map((item) => ({ type: 'forge', item }))],
  commission: ['定做装备', 'deed', (ctx) => gear(ctx).slice(0, 6).flatMap((item) => some(ctx).map((crafter) => ({ type: 'commission', item, crafter })))],
  buyGear: ['买装备', 'deed', (ctx) => gear(ctx).filter((item) => !GEAR[item].craftOnly && ctx.me.coins >= gearPrice(ctx.sim, ctx.me, item)).concat(gear(ctx).slice(0, 2)).map((item) => ({ type: 'buyGear', item }))],
  sellGear: ['卖装备', 'deed', (ctx) => ctx.roll(held(ctx)).map((item) => ({ type: 'sellGear', item }))],
  giveGear: ['赠装备', 'deed', (ctx) => ctx.roll(held(ctx)).flatMap((item) => some(ctx).map((to) => ({ type: 'giveGear', item, to })))],
  equip: ['换上装备', 'deed', (ctx) => ctx.roll(GEAR_IDS.filter((id) => (ctx.me.gear.spare[id] ?? 0) > 0)).map((item) => ({ type: 'equip', item }))],
  unequip: ['卸下装备', 'deed', (ctx) => ctx.roll([...ctx.me.gear.worn, ...ctx.me.gear.pouch]).map((item) => ({ type: 'unequip', item }))],
  openMine: ['开矿场', 'deed', (ctx) => seats(ctx).flatMap((settlement) => goods(ctx).map((good) => ({ type: 'openMine', settlement, good })))],
  embargo: ['禁运', 'deed', (ctx) => nations(ctx).flatMap((nation) => ctx.roll([true, false]).map((on) => ({ type: 'embargo', nation, on })))],

  // 学校与医院。
  schoolFound: ['办学校', 'deed', (ctx) => seats(ctx).map((settlement) => ({ type: 'schoolFound', settlement }))],
  schoolClose: ['停办学校', 'deed', (ctx) => schools(ctx).map((settlement) => ({ type: 'schoolClose', settlement }))],
  schoolMajor: ['定学校专长', 'deed', (ctx) => schools(ctx).flatMap((settlement) => ctx.roll(SCHOOL_SKILLS).slice(0, 2).map((skill) => ({ type: 'schoolMajor', settlement, skill })))],
  schoolHire: ['聘教员', 'deed', (ctx) => schools(ctx).flatMap((settlement) => some(ctx).map((teacher) => ({ type: 'schoolHire', settlement, teacher })))],
  schoolDismiss: ['辞退教员', 'deed', (ctx) => (ctx.sim.w.schools ?? []).flatMap((item) => item.teachers.map((teacher) => ({ type: 'schoolDismiss', settlement: item.settlement, teacher })))],
  schoolApply: ['应聘教员', 'deed', (ctx) => schools(ctx).map((settlement) => ({ type: 'schoolApply', settlement }))],
  schoolQuit: plain('schoolQuit', '辞教职'),
  schoolPolicy: ['定学政', 'deed', ({ roll }) => [{ type: 'schoolPolicy', policy: { fund: roll(SCHOOL_FUNDS)[0], war: roll([true, false])[0] } }]],
  hospitalFound: ['办公立医院', 'deed', (ctx) => seats(ctx).map((settlement) => ({ type: 'hospitalFound', settlement }))],
  hospitalOpen: plain('hospitalOpen', '开私人医馆'),
  hospitalClose: ['关医院', 'deed', (ctx) => hospitals(ctx).map((item) => ({ type: 'hospitalClose', ...item }))],
  hospitalHire: ['聘医师', 'deed', (ctx) => hospitals(ctx).flatMap((item) => some(ctx).map((doctor) => ({ type: 'hospitalHire', ...item, doctor })))],
  hospitalDismiss: ['辞退医师', 'deed', ({ sim }) => (sim.w.hospitals ?? []).flatMap((item) => item.staff.map((doctor) => ({ type: 'hospitalDismiss', settlement: item.settlement, owner: item.owner ?? null, doctor })))],
  hospitalApply: ['应聘医师', 'deed', (ctx) => hospitals(ctx).map((item) => ({ type: 'hospitalApply', ...item }))],
  hospitalQuit: plain('hospitalQuit', '辞医职'),
  hospitalFund: ['定医政拨款', 'deed', ({ roll }) => roll(SCHOOL_FUNDS).map((fund) => ({ type: 'hospitalFund', fund }))],
  seekCare: ['求医', 'deed', (ctx) => treatmentOptions(ctx.me).flatMap(({ target }) => some(ctx).map((healer) => ({ type: 'seekCare', healer, target })))],
  clinic: ['开诊定价', 'deed', ({ roll }) => roll(CLINIC_PRICES).map((price) => ({ type: 'clinic', price }))],
  graft: ['移植血继', 'deed', (ctx) => ctx.roll(donorsFor(ctx.sim, ctx.me)).slice(0, 3).flatMap((donor) => some(ctx).map((surgeon) => ({ type: 'graft', surgeon, donor: donor.id })))],
  venom: ['手术刀淬毒', 'deed', ({ me }) => [{ type: 'venom', on: me.venom !== true }]],
  studyArt: ['研习医术', 'work', (ctx) => starterArts(ctx).flatMap((art) => [null, ...some(ctx).slice(0, 4)].map((master) => ({ type: 'studyArt', art: art.id, master })))],
  teachArt: ['传授医术', 'work', (ctx) => starterArts(ctx).flatMap((art) => some(ctx).map((student) => ({ type: 'teachArt', student, art: art.id })))],
  brew: ['制药', 'work', ({ roll }) => roll(POTION_IDS).map((potion) => ({ type: 'brew', potion }))],
  usePotion: ['用药', 'deed', (ctx) => ctx.roll(POTION_IDS).filter((potion) => (ctx.me.potions?.[potion] ?? 0) > 0)
    .flatMap((potion) => [ctx.me.id, ...some(ctx)].map((target) => ({ type: 'usePotion', potion, target })))],
  sellPotion: ['卖药', 'deed', (ctx) => ctx.roll(POTION_IDS).filter((potion) => (ctx.me.potions?.[potion] ?? 0) > 0).map((potion) => ({ type: 'sellPotion', potion }))],

  // 家族经营。
  clanLoanAnswer: ['答复族人借钱', 'reply', ({ sim, me, roll }) => (sim.w.clans.some((item) => item.leader === me.id && item.loanAsk !== undefined) ? roll([true, false]).map((grant) => ({ type: 'clanLoanAnswer', grant })) : [])],
  joinClanGuest: ['投靠为客卿', 'deed', (ctx) => clans(ctx).map((clan) => ({ type: 'joinClanGuest', clan }))],
  leaveClanGuest: plain('leaveClanGuest', '辞别客卿'),
  challengeElder: ['挑战长老', 'deed', (ctx) => clanmates(ctx).map((target) => ({ type: 'challengeElder', target }))],
  backElder: ['举荐长老', 'deed', (ctx) => clanmates(ctx).map((target) => ({ type: 'backElder', target }))],
  forceLeader: plain('forceLeader', '逼位'),
  standLeader: plain('standLeader', '参选族长', 'reply'),
  voteLeader: ['推举族长', 'reply', (ctx) => clanmates(ctx).map((target) => ({ type: 'voteLeader', target }))],
  askClanArt: plain('askClanArt', '求传族术'),
  foundClan: ['自立家族', 'deed', ({ me, roll }) => roll(me.techniques).map((technique) => ({ type: 'foundClan', technique }))],
  clanAlly: ['两族结盟', 'deed', (ctx) => clans(ctx).map((clan) => ({ type: 'clanAlly', clan }))],
  clanAllyEnd: plain('clanAllyEnd', '解除族盟'),
  clanWar: ['向别族开战', 'deed', (ctx) => clans(ctx).map((clan) => ({ type: 'clanWar', clan }))],
  clanPeace: plain('clanPeace', '两族讲和'),
  clanFight: plain('clanFight', '族战出阵'),
  buildIndustry: ['建产业', 'deed', ({ roll }) => roll(INDUSTRIES).map((kind) => ({ type: 'buildIndustry', kind }))],
  staffIndustry: ['派人管产业', 'deed', (ctx) => ctx.roll(INDUSTRIES).slice(0, 3).flatMap((kind) => [ctx.me.id, ...clanmates(ctx, 6)].map((target) => ({ type: 'staffIndustry', kind, target })))],
  setClanBudget: ['定族中开支', 'deed', ({ roll }) => roll([true, false]).map((yes) => ({ type: 'setClanBudget', budget: { stipend: yes, training: roll([true, false])[0], healing: roll([true, false])[0], gear: roll([true, false])[0] } }))],
  donateClan: ['捐给族库', 'deed', ({ roll }) => roll([5, 10, 30]).map((amount) => ({ type: 'donateClan', amount }))],
  clanMine: ['族里开矿', 'deed', (ctx) => goods(ctx).map((good) => ({ type: 'clanMine', good }))],
  clanGift: ['给别族送礼', 'deed', (ctx) => clans(ctx).map((clan) => ({ type: 'clanGift', clan }))],
  clanSabotage: ['暗害别族产业', 'deed', (ctx) => clans(ctx).map((clan) => ({ type: 'clanSabotage', clan }))],
  clanLend: ['族库放贷', 'deed', (ctx) => others(ctx).flatMap((account) => ctx.roll(loanSizes(account)).slice(0, 2).map((amount) => ({ type: 'clanLend', account, amount })))],

  // 国政与借贷。
  warStrategy: ['定战略', 'deed', ({ roll }) => roll(STRATEGIES).map((strategy) => ({ type: 'warStrategy', strategy }))],
  setTax: ['定税率', 'deed', ({ roll }) => roll(TAX_RATES).map((rate) => ({ type: 'setTax', rate }))],
  borrow: ['借钱', 'deed', (ctx) => ownAccounts(ctx).flatMap((account) => lenders(ctx).slice(0, 4).map((lender) => ({ type: 'borrow', account, lender, amount: ctx.roll(loanSizes(account))[0] })))],
  repay: ['还钱', 'deed', (ctx) => ctx.roll(loansOf(ctx.sim)).filter((loan) => ownAccounts(ctx).some((item) => item.kind === loan.borrower.kind && item.id === loan.borrower.id))
    .map((loan) => ({ type: 'repay', loan: loan.id, amount: Math.min(loan.owed, Math.max(1, ctx.me.coins)) }))],
  lend: ['放贷', 'deed', (ctx) => others(ctx).map((account) => ({ type: 'lend', account, amount: LOANS.amounts[0] }))],
  proposeVassal: ['招附庸', 'deed', (ctx) => nations(ctx).map((target) => ({ type: 'proposeVassal', target }))],
  seekProtector: ['投靠宗主', 'deed', (ctx) => nations(ctx).map((target) => ({ type: 'seekProtector', target }))],
  annexVassal: ['吞并附庸', 'deed', (ctx) => nations(ctx).map((target) => ({ type: 'annexVassal', target }))],
  releaseVassal: ['放还附庸', 'deed', (ctx) => nations(ctx).map((target) => ({ type: 'releaseVassal', target }))],
  breakVassal: plain('breakVassal', '脱离宗主'),
  naturalize: plain('naturalize', '入籍'),
  defect: plain('defect', '叛离'),

  // 尾兽。
  answerSeal: ['答复封印', 'reply', ({ sim, roll }) => (sim.w.sealing?.offer === undefined ? [] : roll([true, false]).map((accept) => ({ type: 'answerSeal', accept })))],
  huntBeast: ['猎尾兽', 'deed', (ctx) => ctx.roll(ctx.sim.w.beasts ?? []).flatMap((beast) => [ctx.me.id, ...some(ctx).slice(0, 3)].map((host) => (
    { type: 'huntBeast', beast: beast.id, host, allies: some(ctx).slice(0, ctx.roll([0, 2])[0]).filter((id) => id !== host) })))],
  extractBeast: ['抽出尾兽', 'deed', (ctx) => captives(ctx).flatMap((captive) => some(ctx).slice(0, 4).map((host) => ({ type: 'extractBeast', captive, host })))],
  tameBeast: plain('tameBeast', '驯服尾兽', 'work'),
  volunteerHost: plain('volunteerHost', '请缨做容器'),

  // 暗部。
  anbuAnswer: ['答复暗部招募', 'reply', ({ sim, roll }) => (sim.w.anbu?.offer === undefined ? [] : roll([true, false]).map((accept) => ({ type: 'anbuAnswer', accept })))],
  anbuApply: plain('anbuApply', '报考暗部'),
  anbuExecute: ['执行密令', 'deed', ({ roll }) => roll([0, 1, 2]).map((slot) => ({ type: 'anbuExecute', slot }))],
  anbuRefuse: plain('anbuRefuse', '推掉密令'),
  anbuQuit: plain('anbuQuit', '退出暗部'),
  anbuRecruit: ['招暗部', 'deed', (ctx) => [...some(ctx), ...anyone(ctx)].map((person) => ({ type: 'anbuRecruit', person }))],
  anbuDismiss: ['撤暗部', 'deed', ({ sim }) => (sim.w.anbu?.members ?? []).map((item) => ({ type: 'anbuDismiss', person: item.person }))],
  anbuCaptain: ['任命暗部队长', 'deed', ({ sim }) => (sim.w.anbu?.members ?? []).map((item) => ({ type: 'anbuCaptain', person: item.person }))],
  anbuDirect: ['亲自下暗部命令', 'deed', ({ sim }) => [{ type: 'anbuDirect', on: sim.w.anbu?.direct !== true }]],
  anbuSend: ['派暗部', 'deed', (ctx) => (ctx.sim.w.anbu?.members ?? []).slice(0, 4).flatMap((item) => anyone(ctx, 3).flatMap((target) => ctx.roll(['kill', 'hunt', 'guard', 'spy'] as const).slice(0, 2)
    .map((kind) => ({ type: 'anbuSend', person: item.person, kind, target }))))],

  // 根。
  rootAnswer: ['答复根的招揽', 'reply', ({ sim, roll }) => (sim.w.rootOffer === undefined ? [] : roll(['join', 'refuse', 'inform'] as const).map((reply) => ({ type: 'rootAnswer', reply })))],
  rootFound: ['另立根', 'deed', ({ roll }) => roll(['seize', 'guard'] as const).map((aim) => ({ type: 'rootFound', aim }))],
  rootRecruit: ['为根招人', 'deed', (ctx) => some(ctx).map((person) => ({ type: 'rootRecruit', person }))],
  rootAssassinate: ['根的暗杀', 'deed', (ctx) => [...some(ctx), ...anyone(ctx)].map((target) => ({ type: 'rootAssassinate', target }))],
  rootCoup: plain('rootCoup', '根的政变'),
  rootInform: plain('rootInform', '告发根'),
  rootQuit: plain('rootQuit', '退出根'),
  rootProbe: ['查根的底细', 'deed', (ctx) => [...some(ctx), ...anyone(ctx)].map((person) => ({ type: 'rootProbe', person }))],

  // 叛忍。
  shadowWork: plain('shadowWork', '接黑活', 'work'),
  lieLow: ['藏匿', 'deed', ({ roll }) => roll([true, false]).map((on) => ({ type: 'lieLow', on }))],
  seekRefuge: plain('seekRefuge', '投奔别国'),
  atone: plain('atone', '赎罪归国'),
  joinBand: ['结伙', 'deed', (ctx) => some(ctx).map((other) => ({ type: 'joinBand', other }))],
  leaveBand: plain('leaveBand', '散伙'),
  handOver: ['交出俘虏', 'deed', (ctx) => captives(ctx).map((captive) => ({ type: 'handOver', captive }))],

  // 帮派。
  gangBuyBeast: ['答复尾兽买卖', 'reply', ({ sim, roll }) => (sim.w.underground?.sale === undefined ? [] : roll([true, false]).map((accept) => ({ type: 'gangBuyBeast', accept })))],
  gangHunt: ['率帮猎尾兽', 'deed', (ctx) => ctx.roll(ctx.sim.w.beasts ?? []).flatMap((beast) => [null, ctx.me.id].map((keep) => ({ type: 'gangHunt', beast: beast.id, keep })))],
  gangJoin: ['入帮', 'deed', (ctx) => gangs(ctx).map((gang) => ({ type: 'gangJoin', gang }))],
  gangLeave: plain('gangLeave', '退帮'),
  gangFound: plain('gangFound', '立帮'),
  gangRecruit: ['拉人入帮', 'deed', (ctx) => some(ctx).map((person) => ({ type: 'gangRecruit', person }))],
  gangExpel: ['逐出帮众', 'deed', (ctx) => gangsOf(ctx.sim).filter((item) => item.leader === ctx.me.id).flatMap((item) => item.members.map((person) => ({ type: 'gangExpel', person })))],
  gangManage: ['定帮规', 'deed', ({ sim, roll }) => [{ type: 'gangManage', aim: roll(['money', 'grudge', 'ambition', 'idle'] as const)[0], split: roll([0, 50, 100])[0], base: roll(sim.w.provinces)[0] }]],
  gangSend: ['派帮众办事', 'deed', (ctx) => anyone(ctx).flatMap((target) => ctx.roll(['rob', 'kidnap', 'kill'] as const).map((job) => ({ type: 'gangSend', job, target })))],
  gangJob: ['做帮里的活', 'deed', ({ roll }) => roll([0, 1, 2]).map((slot) => ({ type: 'gangJob', slot }))],
  gangRefuse: plain('gangRefuse', '推掉帮里的活'),
  gangAttack: ['打别的帮', 'deed', (ctx) => gangs(ctx).map((gang) => ({ type: 'gangAttack', gang }))],
  gangReport: ['举报帮派', 'deed', (ctx) => gangs(ctx).map((gang) => ({ type: 'gangReport', gang }))],
  gangSuppress: ['清剿帮派', 'deed', (ctx) => gangs(ctx).map((gang) => ({ type: 'gangSuppress', gang }))],
  gangTolerate: ['收钱放任帮派', 'deed', (ctx) => gangs(ctx).flatMap((gang) => ctx.roll([true, false]).map((on) => ({ type: 'gangTolerate', gang, on })))],
  gangHire: ['雇帮派办事', 'deed', (ctx) => gangs(ctx).slice(0, 3).flatMap((gang) => anyone(ctx, 3).map((target) => ({ type: 'gangHire', gang, job: ctx.roll(['rob', 'kidnap', 'kill'] as const)[0], target })))],

  // 黑市。
  blackSell: ['黑市销赃', 'deed', (ctx) => ctx.roll(held(ctx)).map((item) => ({ type: 'blackSell', item }))],
  blackBuy: ['黑市买货', 'deed', (ctx) => goods(ctx).map((good) => ({ type: 'blackBuy', good }))],
  blackIntel: ['黑市买消息', 'deed', (ctx) => anyone(ctx).map((target) => ({ type: 'blackIntel', target }))],
  blackScroll: ['黑市买禁卷', 'deed', ({ roll }) => roll(KIN_IDS).map((art) => ({ type: 'blackScroll', art }))],
  blackOrder: ['黑市下单', 'deed', (ctx) => anyone(ctx).flatMap((target) => ctx.roll(['kill', 'kidnap'] as const).map((job) => ({ type: 'blackOrder', job, target })))],

  // 血继禁术。
  kinRequest: plain('kinRequest', '申请禁卷'),
  kinSteal: plain('kinSteal', '偷禁卷'),
  kinRead: plain('kinRead', '翻阅禁卷'),
  kinStudy: ['学禁术', 'work', ({ roll }) => roll(KIN_IDS).map((art) => ({ type: 'kinStudy', art }))],
  kinMaster: ['拜师学禁术', 'work', (ctx) => ctx.roll(KIN_IDS).flatMap((art) => some(ctx).slice(0, 4).map((master) => ({ type: 'kinMaster', art, master })))],
  kinPractice: ['练禁术', 'work', ({ roll }) => roll(KIN_IDS).map((art) => ({ type: 'kinPractice', art }))],
  kinArm: ['备用禁术', 'deed', ({ me, roll }) => roll(KIN_IDS).map((art) => ({ type: 'kinArm', art, on: me.kin?.armed?.includes(art) !== true }))],
  kinBan: ['禁令开禁', 'deed', ({ roll }) => roll(KIN_IDS).flatMap((art) => roll([true, false]).map((allow) => ({ type: 'kinBan', art, allow })))],
  kinDrain: ['吸取查克拉', 'deed', (ctx) => victims(ctx).map((victim) => ({ type: 'kinDrain', victim }))],
  kinRitual: ['血祭阵', 'deed', ({ roll }) => roll([true, false]).map((own) => ({ type: 'kinRitual', own }))],
  kinWither: plain('kinWither', '枯荣术'),
  kinTransfer: ['夺寿', 'deed', (ctx) => victims(ctx).map((victim) => ({ type: 'kinTransfer', victim }))],
  kinSubstitute: ['替身咒', 'deed', (ctx) => victims(ctx).map((victim) => ({ type: 'kinSubstitute', victim }))],
  kinRaise: ['做尸傀', 'deed', (ctx) => bodies(corpsesFor(ctx.sim, ctx.me), ctx).map((body) => ({ type: 'kinRaise', body }))],
  kinSummon: ['唤魂', 'deed', (ctx) => bodies(shadesFor(ctx.sim, ctx.me), ctx).flatMap((body) => ctx.roll(KIN_BOONS).flatMap((boon) => victims(ctx).slice(0, 2).map((victim) => ({ type: 'kinSummon', body, boon, victim }))))],

  // 通灵兽、仙术与流派。
  summonApprentice: ['拜师立通灵约', 'deed', (ctx) => some(ctx).map((master) => ({ type: 'summonApprentice', master }))],
  summonSeek: ['寻访通灵兽', 'deed', ({ roll }) => roll(FAMILIES).map((family) => ({ type: 'summonSeek', family: family.id }))],
  summonTend: plain('summonTend', '照料通灵兽'),
  sageTrain: plain('sageTrain', '修仙术', 'work'),
  wayApprentice: ['拜入流派', 'deed', (ctx) => some(ctx).map((master) => ({ type: 'wayApprentice', master }))],
  wayPractice: plain('wayPractice', '修习流派', 'work'),
  puppetBuild: plain('puppetBuild', '造傀儡', 'work'),
  puppetRepair: plain('puppetRepair', '修傀儡', 'work'),
  wardRaise: plain('wardRaise', '布结界', 'work'),
  kinSeal: ['封印他人血继', 'deed', (ctx) => [...captives(ctx), ...some(ctx)].map((target) => ({ type: 'kinSeal', target }))],
  rogueTrack: ['追踪叛忍', 'deed', ({ sim, roll }) => roll(sim.w.rogues).slice(0, 8).map((item) => ({ type: 'rogueTrack', target: item.person }))],

  // 名刀众与别族秘传。
  bladeApply: plain('bladeApply', '求入名刀众'),
  bladeReturn: plain('bladeReturn', '交还名刀'),
  bladeSeek: plain('bladeSeek', '寻访失刀'),
  bladeRebuild: plain('bladeRebuild', '重铸名刀', 'work'),
  clanSecretAsk: ['求教别族秘传', 'deed', (ctx) => clans(ctx).map((clan) => ({ type: 'clanSecretAsk', clan }))],
  clanScrollSteal: ['偷别族秘卷', 'deed', (ctx) => clans(ctx).map((clan) => ({ type: 'clanScrollSteal', clan }))],

  // 情报与潜入。已经潜进去的事当作手上的事，接着做完。
  spyStep: ['推进潜入', 'reply', ({ sim, roll }) => (sim.w.spying?.op === undefined ? [] : roll(SPY_APPROACHES).map((approach) => ({ type: 'spyStep', approach })))],
  spyBlown: ['潜入败露后脱身', 'reply', ({ sim, roll }) => (sim.w.spying?.op?.blown === true ? roll(['fight', 'flee', 'yield'] as const).map((how) => ({ type: 'spyBlown', how })) : [])],
  turnAnswer: ['答复策反', 'reply', ({ sim, roll }) => (sim.w.spying?.offer === undefined ? [] : roll([true, false]).map((accept) => ({ type: 'turnAnswer', accept })))],
  spyStart: ['动手潜入', 'deed', ({ sim, me, roll }) => roll(sim.w.settlements.filter((item) => item.province === me.loc))
    .flatMap((item) => roll(SPY_AIMS_IDS).map((aim) => ({ type: 'spyStart', settlement: item.id, aim })))],
  spyAbort: plain('spyAbort', '放弃潜入'),
  spySweep: plain('spySweep', '清查奸细'),
  spySuspect: ['处置嫌疑人', 'deed', ({ sim, roll }) => (sim.w.spying?.found ?? []).flatMap((target) => roll(['arrest', 'report'] as const).map((how) => ({ type: 'spySuspect', target, how })))],
  spyVerdict: ['发落间谍', 'deed', ({ sim, roll }) => (sim.w.spying?.cases ?? []).flatMap((item) => roll(['exchange', 'execute'] as const).map((how) => ({ type: 'spyVerdict', target: item.person, how })))],
  turnPass: plain('turnPass', '给对方传情报'),
  turnLeave: ['脱离双面身份', 'deed', ({ roll }) => roll([true, false]).map((confess) => ({ type: 'turnLeave', confess }))],
};

export const added = (slot: Slot): CommandType[] => (Object.entries(ADDED) as [CommandType, Entry<CommandType>][]).filter(([, entry]) => entry[1] === slot).map(([type]) => type);

export const LATER: ReadonlySet<string> = new Set(Object.keys(ADDED));
/** 退出、解散、毁约、伤人和卖掉家当这类事越难反悔，越少随手做。 */
export const RARE_ADDED: readonly CommandType[] = [
  'squadLeave', 'squadDismiss', 'dropPupil', 'setLoot', 'closeWorkshop', 'dismissApprentice', 'leaveWorkshop', 'sellGear', 'giveGear', 'unequip', 'schoolClose', 'schoolDismiss', 'schoolQuit', 'hospitalClose', 'hospitalDismiss', 'hospitalQuit', 'venom',
  'leaveClanGuest', 'forceLeader', 'foundClan', 'clanAllyEnd', 'clanWar', 'clanSabotage', 'releaseVassal', 'breakVassal', 'seekProtector', 'defect', 'anbuQuit', 'anbuDismiss', 'rootFound', 'rootCoup', 'rootInform', 'rootQuit', 'leaveBand', 'gangLeave', 'gangFound', 'gangExpel',
  'bladeReturn', 'clanScrollSteal', 'kinSeal', 'spyAbort', 'turnLeave', 'kinSteal', 'kinDrain', 'kinRitual', 'kinWither', 'kinTransfer', 'kinSubstitute', 'kinArm',
];
/** 性情里没提到时的好奇心。答复类是眼前等着回话的事，多半会答；其余有一百多种，压到原有命令的一半，免得原有性情的日子被它们占满。 */
export const curiosity = (type: CommandType): number => (ADDED[type]?.[1] === 'reply' ? 0.8 : RARE_ADDED.includes(type) ? 0.001 : 0.01);
