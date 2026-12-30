import { ADULT, ageOf, type Sim } from '../engine/sim';
import { bidOpen } from '../engine/systems/crafting';
import { RESEARCH_MIN_XP } from '../engine/systems/civics';
import { academyAt } from '../engine/systems/supernatural';
import { memberOf } from '../engine/systems/anbu';
import { gangOf } from '../engine/systems/underground';
import { combosOf } from '../engine/systems/combo';
import { squadJoined, squadLedBy } from '../engine/systems/squad';
import { festivalFor } from '../engine/systems/festival';
import { liveMission, liveOffer } from '../engine/systems/envoys';
import { liveCall } from '../engine/systems/duty';
import { wayside } from '../engine/systems/life';
import { NINJA } from '../engine/systems/ninja';
import type { Person } from './model';
import type { Page } from './store';

/**
 * 第一次碰上某样东西时的一两句话。一次只出排在最前面的一条，点「知道了」以后不再出。
 * 新系统要加提示，在这里添一条就行：编号不要改，写清在哪一页、什么情形下出。
 */
export interface Hint { id: string; pages: readonly Page[]; when?: (sim: Sim, me: Person) => boolean; text: string; go?: { page: Page; focus?: string; label: string } }

export const HINTS: readonly Hint[] = [
  { id: 'warned', pages: ['home'], when: (sim) => sim.w.warned !== undefined, text: '名声太坏，本国快要发榜通缉你了。办成合约能挽回名声，合约页上写着还剩几个月。' },
  { id: 'rogue', pages: ['home', 'contracts'], when: (sim, me) => sim.w.rogues.some((item) => item.person === me.id), text: '你现在是叛忍。黑活、隐匿、投靠别国和赎罪金都在合约页最上面。' },
  { id: 'black', pages: ['home'], when: (sim, me) => sim.w.underground?.markets.some((item) => sim.settlement(item.settlement).province === me.loc) === true, text: '这一带有黑市。首页下面能销赃、买走私材料、打听行踪，有组织管着时还能下单。' },
  { id: 'anbu', pages: ['home'], when: (sim, me) => sim.w.anbu?.offer?.person === me.id || memberOf(sim, me.id) !== undefined, text: '暗部是某影的面具部队。邀请和密令在本页；队里有谁、要不要退出，看本页的“暗部”一栏和天下页的“组织”一栏。办事会涨暴露值。', go: { page: 'nations', focus: 'anbu', label: '去天下页' } },
  { id: 'gang', pages: ['home'], when: (sim, me) => gangOf(sim, me.id) !== undefined, text: '你入了地下组织。本页有任务簿，当头目的也在这里经营。别的组织和黑市在天下页的“组织”一栏。', go: { page: 'nations', focus: 'underground', label: '去天下页' } },
  { id: 'ranks', pages: ['ranks'], text: '办成委托、打过仗、治过病人、打成过成品，才能上对应的榜。每年结榜发一次赏钱。想往上爬，可以向排在前面几位的人挑战。' },
  { id: 'bounty', pages: ['contracts'], when: (sim) => sim.w.rogues.length > 0, text: '合约页下面有悬赏簿。榜上的人谁打赢谁领赏，擒住要带回发榜国交给某影。' },
  { id: 'care', pages: ['home'], when: (_, me) => me.injuries.length > 0 || (me.scars ?? []).length > 0, text: '受了伤可以歇着养、找当地医师治，或硬撑。重伤没人治，好了也可能落下旧伤。在自己的人物页看附近谁能治、要多少钱。' },
  { id: 'exam', pages: ['home'], when: (sim) => (sim.w.exam?.session ?? null) !== null, text: '中忍考试两年一届，由各国轮流承办：笔试、野外、擂台各占一个月。擂台上赢过一场、实力够的下忍当场升中忍。' },
  { id: 'squad', pages: ['home', 'skills'], when: (sim, me) => sim.w.squadOffer !== undefined || squadLedBy(sim, me.id) !== undefined || squadJoined(sim, me.id) !== undefined, text: '中忍、上忍能带下忍组成小队：一起合练、出合约，决斗时彼此相帮。徒弟升了中忍就出师。小队在“修行”页的“修炼”一栏。', go: { page: 'skills', focus: 'squad', label: '去小队' } },
  { id: 'captive', pages: ['home'], when: (_, me) => me.captive !== null, text: '你被抓住了。可以试着逃、花钱赎身，或低头认输。关着的时候领不到工钱，也出不了门。' },
  { id: 'duty', pages: ['home'], when: (sim) => liveCall(sim) !== null, text: '这是军令。打仗分许多场战役，每次只问你下个月去不去。上阵可能负伤、被俘或丧命，过了期限按留下不去算。' },
  { id: 'parley', pages: ['home'], when: (sim, me) => liveOffer(sim)?.own.ruler === me.id || liveMission(sim)?.person.id === me.id, text: '这是和谈的事。出使或护送当场办完，路上可能遇袭；当某影时由你决定应不应对方的条件。过了下个月作罢。' },
  { id: 'spoils', pages: ['home', 'combat'], when: (sim, me) => sim.w.spoils.some((item) => item.taker === me.id), text: '打赢了可以挑对方身上的东西。拿得越值钱，仇结得越深。' },
  { id: 'captor', pages: ['combat'], when: (sim, me) => sim.living.some((person) => person.captive?.by === me.id), text: '你手里有俘虏。可以放走、索赎、劝降，或让对方教一招换自由。' },
  { id: 'festival', pages: ['home'], when: (sim, me) => festivalFor(sim, me) !== undefined, text: '当地正在过节。本页「节庆」里挑一件事做，过了这个月就没了。打仗时停办，缺粮和闹疫病时从简。' },
  { id: 'council', pages: ['home'], when: (sim, me) => sim.w.council.motion?.player === me.id, text: '这是族议。家族里分家、归宗和争宗家的事，会来问你的意思。' },
  { id: 'child', pages: ['home'], when: (sim, me) => ageOf(sim.w, me) < ADULT, text: '童年不用自己养活自己。一路过月就好，遇到要拿主意的事会停下。' },
  { id: 'nature', pages: ['skills'], text: '每个人天生有自己的查克拉属性，属性相合的忍术学得快、打得重。属性之间还有相克。' },
  { id: 'gear', pages: ['skills'], text: '武器、护具和忍具在“装备”一栏。只有真打才用得上，切磋用不着。', go: { page: 'skills', focus: 'gear', label: '去装备' } },
  { id: 'forge', pages: ['skills'], when: (_, me) => me.skills.craft >= 100, text: '你的手艺够打东西了。到“打造”一栏可以自己打，也会有人上门请你做。极少数成品会成为名器。', go: { page: 'skills', focus: 'forge', label: '去打造' } },
  { id: 'bid', pages: ['home'], when: (sim) => bidOpen(sim), text: '有人来请你打东西。应下以后扣对方料钱、用镇上的材料，交货时再收工钱；也可以回绝。' },
  { id: 'combo', pages: ['skills'], when: (sim, me) => combosOf(sim).some((combo) => combo.roles.some((role) => me.techniques.includes(role))), text: '你会的招里有能和别人合使的。组合忍术在“招式”一栏，要和信得过的人合练；练成后在交锋页的“章法”里选它。', go: { page: 'skills', focus: 'combos', label: '去招式' } },
  { id: 'road', pages: ['home'], when: (sim, me) => sim.w.crossroads.some((road) => road.person === me.id && wayside(sim, road)), text: '这是途中见闻。赶路时只有这类事可以当场回应；绕路会晚到一个月，不理会就照性情了结。' },
  { id: 'projects', pages: ['projects'], text: '长期项目安排一次就能跑很久。闭关和远游占着人，经营在后台做；中途遇事会停下来问你。' },
  { id: 'talent', pages: ['skills'], text: '天赋用字母表示，从 F 到 SSS，要练过一阵才看得出来。实力和实绩够了会从下忍升到中忍、上忍。' },
  { id: 'kage', pages: ['nations'], text: '某影是一国之首。成年、住在本国、名声和本领够高，位子空出来时就可能被推举；当上主事以后还能直接挑战。' },
  { id: 'custom', pages: ['nations'], text: '各国有自己的规矩：怎样推举某影、怎样待俘虏、合约怎样付酬。规矩会随大事改变，当上某影或主事还能推动改。' },
  { id: 'study', pages: ['nations'], when: (sim, me) => me.skills.scholarship >= RESEARCH_MIN_XP && academyAt(sim, me.loc) !== undefined, text: '你学问够了，这里又有学院，不任职也能自掏钱钻研一项学问，在本页“学问”一栏的“知识”里挑。', go: { page: 'nations', focus: 'knowledge', label: '去知识' } },
  { id: 'holder', pages: ['home', 'map', 'nations'], when: (sim, me) => me.ninja < NINJA.jonin && sim.w.offices.some((item) => item.holder === me.id), text: '你是主事了。想向现任某影挑战，先要是上忍。点自己的名字打开人物页，能看到还差什么。' },
  { id: 'office', pages: ['map'], text: '每个镇子有一位主事。点开你所在的省份，可以看到怎样争取这个位子。' },
  { id: 'clanLoan', pages: ['family'], text: '族库能放账：族人、交好的家族和本村都借得到，你当族长时由你批。族库在“族中”一栏。', go: { page: 'family', focus: 'clan', label: '去族中' } },
  { id: 'clanRank', pages: ['family'], text: '族里论功行赏：做合约、带本族后辈都记族功，够了就能当骨干，进长老推举。族中事务在“族中”一栏。', go: { page: 'family', focus: 'clan', label: '去族中' } },
  { id: 'branch', pages: ['family'], text: '人丁兴旺的家族可以分家，分出去的一支另有家督。继承顺序决定你之后由谁接着走。分家在“族中”一栏。', go: { page: 'family', focus: 'branch', label: '去支系' } },
  { id: 'beast', pages: ['home', 'nations'], when: (sim, me) => sim.w.sealing?.offer?.person === me.id || (sim.w.beasts ?? []).some((item) => item.host === me.id || (item.host === null && item.province === me.loc)), text: '尾兽分一尾到九尾。打赢后用锁灵印封进人身，就是人柱力：打起来强得多，驯服不深时会暴走。九头的去向在天下页的“组织”一栏。', go: { page: 'nations', focus: 'beasts', label: '去尾兽' } },
  { id: 'spy', pages: ['home', 'intel'], when: (sim, me) => sim.w.spying?.op?.person === me.id || sim.w.spying?.offer !== undefined, text: '潜入一步一步走，暴露度满了就败露，只能打、逃或束手。反间和在押间谍在情报页的“谍报”一栏。', go: { page: 'intel', focus: 'infiltrate', label: '去情报' } },
  { id: 'way', pages: ['skills'], when: (sim, me) => me.way === undefined && me.ninja >= 1 && sim.living.some((person) => person.way !== undefined && person.loc === me.loc), text: '身边有走专长路线的人。到“招式”一栏的“专长路线”可以拜师：傀儡、封印结界、感知，三选一。', go: { page: 'skills', focus: 'ways', label: '去专长路线' } },
];

export const pickHint = (sim: Sim, me: Person | null, page: Page, dismissed: readonly string[]): Hint | undefined =>
  me === null ? undefined : HINTS.find((hint) => hint.pages.includes(page) && !dismissed.includes(hint.id) && (hint.when?.(sim, me) ?? true));
