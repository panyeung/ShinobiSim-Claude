import type { Json } from './util';

export const ENGINE_VERSION = '1.105.0';
export const EYE_KINDS = ['mirror', 'gale', 'ember'] as const;
export type EyeKind = (typeof EYE_KINDS)[number];
export const NATURES = ['fire', 'wind', 'thunder', 'earth', 'water'] as const;
export type Nature = (typeof NATURES)[number];
/** 合成属性（血继）：霜、熔、霖、霆、砂。 */
export const BLOODS = ['frost', 'magma', 'rain', 'bolt', 'sand'] as const;
export type Blood = (typeof BLOODS)[number];
/** 招式打出去之外的作用：守（自己架住）、缚（打中后对手露出破绽）、近（贴上去）、退（拉开）。 */
export const TECHNIQUE_EFFECTS = ['guard', 'bind', 'close', 'withdraw'] as const;
export type TechniqueEffect = (typeof TECHNIQUE_EFFECTS)[number];
/** 这条开发线的标记。另一条线的存档版本号相同而格式不同，靠它区分。 */
export const ENGINE_LINE = 'chakra';
export const CHAKRA_TRAITS = ['volume', 'control'] as const;
export type ChakraTrait = (typeof CHAKRA_TRAITS)[number];

export const ATTRS = ['str', 'agi', 'foc'] as const;
export type Attr = (typeof ATTRS)[number];
export const SKILLS = ['ninjutsu', 'taijutsu', 'genjutsu', 'medicine', 'craft', 'administration', 'scholarship'] as const;
export type Skill = (typeof SKILLS)[number];
export const COMBAT_SKILLS = ['ninjutsu', 'taijutsu', 'genjutsu'] as const;
/** 个人排行榜的七个领域。 */
export const BOARDS = ['overall', 'ninjutsu', 'taijutsu', 'genjutsu', 'medicine', 'craft', 'wealth'] as const;
export type Board = (typeof BOARDS)[number];
export type BoardLists = Record<Board, number[]>;
/** 上一次结榜：天下榜和各国榜的前十。见 docs/RANKINGS.md。 */
export interface Rankings {
  month: number; all: BoardLists; nations: Record<string, BoardLists>;
  /** 家族榜与忍村榜的名次，以及结榜时各家各村累计的实绩。 */
  houses?: string[]; villages?: string[]; tally?: Record<string, number>;
}
export const AXES = ['ambition', 'caution', 'loyalty', 'empathy', 'curiosity'] as const;
export type Axis = (typeof AXES)[number];
export const RELATION_DIMENSIONS = ['trust', 'affection', 'fear', 'obligation', 'rivalry'] as const;
export type RelationDimension = (typeof RELATION_DIMENSIONS)[number];
export type Relation = Record<RelationDimension, number>;
export const AREAS = ['head', 'torso', 'arm', 'leg'] as const;
export type Area = (typeof AREAS)[number];
export const RESOURCES = ['food', 'materials', 'coins'] as const;
export type Resource = (typeof RESOURCES)[number];
export const CAREERS = ['warrior', 'healer', 'teacher', 'researcher', 'artisan', 'administrator'] as const;
export type CareerId = (typeof CAREERS)[number];
export const CONDITIONS = ['fever', 'frailty', 'trauma', 'channel', 'poison', 'backlash', 'bane', 'incurable', 'rejection'] as const;
export type ConditionKind = (typeof CONDITIONS)[number];
export const CAPABILITIES = ['sealing', 'warding', 'insight', 'binding', 'sustaining'] as const;
export type Capability = (typeof CAPABILITIES)[number];

export const ARMS = ['blade', 'spear', 'bow', 'throw', 'puppet'] as const;
export type Arm = (typeof ARMS)[number];
export const GEAR_IDS = ['blade', 'spear', 'bow', 'brow', 'mail', 'bracer', 'greave', 'shuriken', 'tag', 'pill', 'snare', 'blast', 'striker', 'warder', 'wardscroll', 'drain'] as const;
/** 四门手艺。兵器护具的经验就是工艺技能，另外三门单独记。 */
export const CRAFT_LINES = ['arms', 'trap', 'puppet', 'scroll'] as const;
export type CraftLine = (typeof CRAFT_LINES)[number];
export type SideLine = Exclude<CraftLine, 'arms'>;
export type GearId = (typeof GEAR_IDS)[number];
/** worn 是身上的武器与护具（每个栏位一件），pouch 是忍具袋，spare 是存着备用的件数。 */
/** 有产地的货物。见 systems/supply.ts。 */
export const GOOD_IDS = ['iron', 'powder', 'wood', 'jade', 'silk', 'ginseng', 'sulfur', 'bluestone', 'bamboo', 'herbWound', 'herbAntidote', 'herbFever', 'herbPoison'] as const;
/** 照医术配得出的药和毒。 */
export const POTION_IDS = ['salve', 'antidote', 'febrifuge', 'venom', 'bane'] as const;
export type PotionId = (typeof POTION_IDS)[number];
export type GoodId = (typeof GOOD_IDS)[number];
export type Goods = Partial<Record<GoodId, number>>;

/** 开工时选的做法。fine 是名匠的精品，短处减半。见 docs/CRAFT.md。 */
export const EDGES = ['keen', 'light', 'sturdy'] as const;
export type Edge = (typeof EDGES)[number];
export interface Make { edge: Edge; fine?: true; /** 用了秘传，短处全免。 */ secret?: true }
export interface Workshop { owner: number; town: string; since: number; apprentices: number[] }
export interface Secret { id: string; name: string; item: GearId; inventor: number; holders: number[] }
/** make 记着身上这一类装备的做法；同类有几件，只认其中用着的那一件。 */
export interface Gear { worn: GearId[]; pouch: GearId[]; spare: Partial<Record<GearId, number>>; make?: Partial<Record<GearId, Make>> }
/** 受控角色打赢以后拿哪几类。 */
export interface LootChoice { gear: boolean; coins: boolean; artifacts: boolean }
/** from 记着 to 拿走过多少钱的东西。 */
/** 受控角色打赢后还没分的东西。owed 表示是寻仇拿回。 */
export interface Spoil { taker: number; from: number; killed: boolean; owed: boolean; gear: GearId[]; coins: number; artifacts: string[]; goods?: Goods; make?: Gear['make'] }
export interface Grudge { from: number; to: number; value: number }
/** 定做单。fee 是暂扣的料钱，wage 交货时付；town 是开工的镇子。 */
export interface Commission { crafter: number; client: number; item: GearId; fee: number; wage: number; town: string; /** 开工时镇库缺料，料是外头买的，作废时不退进镇库。 */ short?: true; make?: Make }
/** 旁人找受控角色定做，等答复。 */
export interface Bid { client: number; item: GearId; expires: number }
/** 打造出来的名器。namer 是还能给它起名的人，起过就删掉；deeds 是随它立过的功次数。 */
export interface Forged { item: GearId; name: string; maker: number; deeds: number; namer?: number; make?: Make }

/** tended：医师治过，不易落下旧伤；worn：带伤又伤在同处，更易落下。 */
export interface Injury { area: Area; level: number; months: number; tended?: true; worn?: true }
/** 诊金的开价：义诊、平价、高价；closed 是不开诊。 */
export const CLINIC_PRICES = ['free', 'fair', 'dear', 'closed'] as const;
export type ClinicPrice = (typeof CLINIC_PRICES)[number];
export interface Condition { kind: ConditionKind; severity: number; since: number; until: number; calm: number }
export interface Qualification { career: CareerId; rank: number; since: number; issuer: string }
export interface Memory { event: number; month: number; salience: number }
export const TOPICS = ['location', 'alive', 'office', 'ruin', 'war'] as const;
export type Topic = (typeof TOPICS)[number];
/** 只记当事人取得的消息。来自同一个人的重复转述沿用同一条线索。 */
export interface SeekLead {
  doctor: number;
  place: string;
  source: Belief['source'];
  learned: number;
}

export type SeekDelay = 'busy' | 'contract' | 'fever';
export type SeekPlan = { tried: SeekLead[]; review: number } & (
  | { phase: 'travel'; lead: SeekLead }
  | { phase: 'deferred'; reason: SeekDelay }
  | { phase: 'waiting'; reason: 'no-lead' | 'missed' | 'local' | 'no-route' | 'outscored' }
);

export interface Belief {
  topic: Topic;
  subject: string;
  value: string;
  confidence: number;
  source: 'witness' | number;
  learned: number;
}

/** 转述一位医师位置时依据的原消息版本：地点、来源与首次获知月。 */
export interface RelayEvidence {
  value: string;
  source: Belief['source'];
  learned: number;
}

/** 已经把某位医师的位置消息当面说给了谁。不含对方是否采信。 */
export interface RelayReceipt extends RelayEvidence {
  recipient: number;
  healer: number;
}

/** 人生中做过的一次选择。from 是把这段往事留下来的先人，about 是当时说的那一招、那只异兽等的编号，echo 是回响到来的月份。 */
export interface LifeMark { event: string; option: string; month: number; other: number | null; from: number | null; about: string | null; echo: number | null }
/** 有人正站在岔路口，还没有决定。 */
export interface Crossroad { id: string; event: string; person: number; other: number | null; about: string | null; expires: number }

/** 正在经历的连环故事。expires 是这一步的期限，place 是最近一次要去的省份，lost 是已经去世并交代过的人物。 */
export interface StoryState { story: string; person: number; roles: Record<string, number>; step: string; begun: number; since: number; expires: number; place: string | null; lost: string[] }
/** 谁经历过哪个故事：month 是最近一次变化的月份，end 是走到的结局，没有走完则为 null。 */
export interface StoryRecord { story: string; person: number; month: number; end: string | null }

export type Activity =
  | { kind: 'train'; skill: Skill; left: number; total: number; intense: boolean; squad?: true }
  | { kind: 'travel'; path: string[]; leg: number; legLeft: number; left: number; total: number; contract: string | null }
  | { kind: 'teach'; student: number; skill: Skill; left: number; total: number }
  /** technique 是授课时指名要传的那一招。 */
  | { kind: 'learn'; teacher: number; skill: Skill; left: number; total: number; technique?: string; /** 陪练：一个月，不算正式授课。 */ nurture?: true; /** 学的是哪门医术。 */ art?: string }
  /** 照医书研习一门医术。 */
  | { kind: 'study'; art: string; left: number; total: number }
  | { kind: 'patrol'; contract: string; left: number; total: number }
  | { kind: 'task'; contract: string; left: number; total: number }
  | { kind: 'rest'; left: number; total: number }
  /** 练一样兵器。 */
  | { kind: 'drill'; arm: Arm; left: number; total: number }
  /** 在产地采稀有材料。 */
  | { kind: 'gather'; good: GoodId; left: number; total: number }
  /** 打造一件装备；定做的另记在 commissions 里。 */
  | { kind: 'forge'; item: GearId; left: number; total: number; make?: Make }
  /** 合练组合忍术，mates 是其余队员。 */
  | { kind: 'rehearse'; combo: string; mates: number[]; left: number; total: number }
  /** 在中忍考试的考场上。 */
  | { kind: 'exam'; left: number; total: number }
  /** 在通灵兽的圣地修仙术。 */
  | { kind: 'sage'; left: number; total: number }
  /** 占着人的长期项目，进度记在 world.projects。 */
  | { kind: 'project'; project: ProjectId; left: number; total: number };

/** 长期项目，见 docs/PROJECTS.md。前六个是闭关修炼，中间六个是远游探险，后六个是经营培育。 */
export const PROJECT_IDS = [
  'seclusion', 'create', 'nature', 'temper', 'scrolls', 'mind',
  'wander', 'master', 'ruins', 'rumor', 'caravan', 'warrior',
  'shop', 'dojo', 'garden', 'beast', 'estate', 'network',
] as const;
export type ProjectId = (typeof PROJECT_IDS)[number];
/** quality 是收获的成数（百分数）；next 是做到第几个月起事；ask 等受控角色拿主意。
 * runId 是这一件项目的稳定编号；owner 是最初开工的人；person 是当前经营者；
 * previous 是上一次交接前的人；town 是开工镇，旧档没记下的为空；fee 是开工时已付的钱；
 * revision 是交接序号，开工时为 0，每交接一次加一。 */
export interface ProjectRun {
  runId: string;
  id: ProjectId;
  person: number;
  owner: number;
  previous?: number;
  town: string | null;
  fee: number;
  revision: number;
  done: number; quality: number; next: number; asked: number;
  ask?: { event: number; month: number };
  /** 自创忍术开工时起的名字。 */
  name?: string;
}
/** 换人时移出运行列表、等当前接手人处理的铺子；未决事件已在交接时按稳妥办法办过。 */
export type PendingProject = Omit<ProjectRun, 'ask' | 'id'> & { id: 'shop'; previous: number };
/** 没有合法接手人、封存起来的铺子，只剩记录。 */
export type SealedProject = Omit<ProjectRun, 'person' | 'ask' | 'id'> & { id: 'shop'; previous: number };
export interface OwnMove { id: string; name: string; owner: number; skill: 'ninjutsu' | 'taijutsu' | 'genjutsu'; power: number; hit: number }
export interface ProjectState {
  running: ProjectRun[];
  pending: PendingProject[];
  sealed: SealedProject[];
  shops: { owner: number; town: string; income: number }[];
  nets: { owner: number; income: number }[];
  moves: OwnMove[];
}

/** 忍校能教的四门。 */
export const SCHOOL_SKILLS = ['ninjutsu', 'taijutsu', 'genjutsu', 'medicine'] as const;
export type SchoolSkill = (typeof SCHOOL_SKILLS)[number];
export const SCHOOL_FUNDS = ['low', 'mid', 'high'] as const;
export type SchoolFund = (typeof SCHOOL_FUNDS)[number];
/** 全国方针：拨款档位，以及是否备战。 */
export interface SchoolPolicy { fund: SchoolFund; war: boolean }
/** 指点与被指点。heir 是嫡传弟子；last 是上一次突破时刻的月份；honored 是师父已经沾过光。 */
export interface Bond { pupil: number; mentor: number; skill: Skill; heir?: true; last?: number; honored?: true }
export type BreakthroughKind = 'fight' | 'setback' | 'heart';
export type BreakthroughChoice = 'push' | 'talk' | 'wait';
export interface Breakthrough { pupil: number; mentor: number; kind: BreakthroughKind; expires: number }
export interface School { settlement: string; major: SchoolSkill; teachers: number[] }
/** 练成组合忍术的一队人，members 按招式要求的位置排。 */
/** 一名队长带几名下忍。 */
export interface Squad { /** 随队的医忍。 */
  medic?: number;
  leader: number; members: { id: number; since: number; apart: number }[]; since: number; /** 遇险时先撤。 */ cautious?: boolean }
/** 等受控角色答复的师徒之约：from 是队长，to 是下忍。invite 是队长来收，ask 是下忍来拜。 */
export interface SquadOffer { from: number; to: number; kind: 'invite' | 'ask'; expires: number }
export interface ExamTeam { nation: string; members: number[]; /** 照小队组的，记队长。 */ squad?: number }
/** 正在办的这一届中忍考试。show、keep、joined 是受控角色这一届的打算。 */
export interface ExamSession {
  host: string; stage: 1 | 2 | 3; teams: ExamTeam[]; judge: 'strict' | 'normal' | 'lenient';
  show: boolean; keep: boolean; joined: boolean;
  /** 只有一国有考生时办的国内考试，不给名声。 */
  domestic?: true;
  /** 擂台赢过几场。 */
  wins: Record<string, number>;
  ask?: { person: number; role: 'entrant' | 'leader' | 'examiner' };
}
/** next 是下一届应开的月份，turn 轮到第几国；seen 是考场上亮过招、底细被人看清的人。 */
export interface ExamState { next: number; turn: number; session: ExamSession | null; seen: number[] }
export interface Team { combo: string; members: number[]; since: number }

/** 托给后人的一件事：学会一招、探一处遗迹、胜过一个人。 */
export type Wish = { kind: 'technique'; technique: string } | { kind: 'ruin'; ruin: string } | { kind: 'defeat'; person: number };

/** 天生寿元与经历带来的增减，按月记；折损记正数。nourished 是上一次服补方的月份。 */
export interface Lifespan { born: number; wounds?: number; poison?: number; illness?: number; forbidden?: number; care?: number; /** 延寿禁术添的月数。 */ stolen?: number; nourished?: number }
export type LifeCause = 'wounds' | 'poison' | 'illness' | 'forbidden' | 'care';
export const SCALE_IDS = ['small', 'mid', 'large'] as const;
export type Scale = (typeof SCALE_IDS)[number];
export const POP_CAUSES = ['fed', 'hunger', 'war', 'fever'] as const;
export type PopCause = (typeof POP_CAUSES)[number];
export type DeathCause = 'age' | 'combat' | 'illness' | 'executed';

export const MED_FIELDS = ['surgery', 'antidote', 'meridian', 'epidemic'] as const;
export type MedField = (typeof MED_FIELDS)[number];
/** 医生生涯：学会的医术、各科看过的病例、医名。 */
export interface Doctor { arts: string[]; cases: Partial<Record<MedField, number>>; fame: number }

/** 医院；owner 是私人医馆的馆主，没有 owner 的是公立医院。 */
export interface Hospital { settlement: string; staff: number[]; owner?: number }

export interface Person {
  span: Lifespan;
  /** 快到寿终时的衰退程度，1 到 100；没有就不记。 */
  waning?: number;
  id: number;
  name: string;
  surname: string;
  born: number;
  died: number | null;
  cause: DeathCause | null;
  parents: number[];
  guardians: number[];
  clan: string | null;
  /** 归属的国家；没有归属为 null。见 docs/NATIONALITY.md。 */
  nation: string | null;
  /** 正住在别国时记下是哪一国、从哪个月起。 */
  settling?: { nation: string; since: number };
  /** 本族里分出去的哪一支；宗家和没有家族的人是 null。 */
  branch: string | null;
  loc: string;
  /** 七项技能的天赋档位，0（F）至 7（SSS），见 systems/talent.ts。 */
  talent: Record<Skill, number>;
  /** 力量、敏捷、专注的当前值；上限在基因里。 */
  attr: Record<Attr, number>;
  genes: Record<Attr | ChakraTrait, [number, number]>;
  /** 忍者等级：0 没有，1 下忍，2 中忍，3 上忍。 */
  ninja: number;
  /** 实绩：办成的委托与打过的仗。 */
  deeds: number;
  /** 查克拉量与查克拉控制的当前值，0 至 10000；上限在基因里。chakra 是此刻存着的查克拉。 */
  volume: number;
  control: number;
  chakra: number;
  bloodline: string | null;
  skills: Record<Skill, number>;
  lastTrained: Record<Skill, number>;
  techniques: string[];
  /** 练成过的组合忍术。队伍散了也还记得。 */
  drilled?: string[];
  /** 天生的查克拉属性，一种，少数两种。 */
  natures: Nature[];
  /** 血里带的合成属性；fused 是觉醒的月份，omen 是已经察觉到哪一步，unveiled 是当众使过了。 */
  blood: Blood | null;
  fused: number | null;
  omen: number;
  unveiled: boolean;
  /** 移植来的血继：眼的原主、哪个月、自己原来的属性。 */
  graft?: { donor: number; month: number; natures: Nature[]; /** 这次只换了瞳术，没带来血继。 */ noBlood?: true; /** 换上了瞳术；prior 是原来那双眼。 */ eye?: true; prior?: Eye };
  /** 瞳术，见 docs/EYES.md。stage 0 是带着还没开；wear 是视力损耗；foreign 是换来的外族眼。 */
  eye?: Eye;
  /** 偷学来的秘传：哪一族、哪一招、哪个月偷的，exposed 是败露的月份。见 docs/SECRETS.md。 */
  stolen?: { clan: string; art: string; month: number; exposed?: number }[];
  /** 眼已经被取走。 */
  harvested?: true;
  vitality: number;
  energy: number;
  injuries: Injury[];
  /** 旧伤，每个部位最多一处。 */
  scars?: Area[];
  /** 受控角色行医时的开价；电脑医师看性情。 */
  clinic?: ClinicPrice;
  /** 受控角色自己决定要不要淬毒；电脑角色看性情。 */
  venom?: true;
  /** 在受控角色在场的打斗里当众使过的招，使过就不再是底牌。 */
  shown?: string[];
  doctor?: Doctor;
  /** 为名次比赢过几场，按榜记。 */
  honors?: Partial<Record<Board, number>>;
  potions?: Partial<Record<PotionId, number>>;
  kin?: KinState;
  /** 通灵契约。heir 是战死换过几代，rest 是养伤到哪个月，sage 是悟得仙术的月份。见 docs/SUMMONS.md。 */
  summon?: { family: string; bond: number; heir: number; rest?: number; sage?: number };
  /** 主修的专长路线和熟练度；傀儡师另有一具傀儡。 */
  way?: { kind: WayKind; xp: number; puppet?: { wear: number } };
  captive: { by: number; since: number; asked?: number; /** 阵上被俘的那场仗，罢兵时放还。 */ war?: string } | null;
  /** 上一次被人索赎是哪个月。 */
  ransomed?: number;
  /** 以招式换过一次自由。 */
  bartered?: true;
  escapeTried: number | null;
  freed: number | null;
  temper: Record<Axis, number>;
  temperDrift: Record<Axis, number>;
  stress: number;
  stressHigh: number;
  conditions: Condition[];
  immuneUntil: number;
  treated: number | null;
  beliefs: Belief[];
  seekPlan?: SeekPlan;
  /** 亲手转述出去的位置消息回执，随原消息失效清理。 */
  relayReceipts?: RelayReceipt[];
  careers: Qualification[];
  taught: number;
  coins: number;
  gear: Gear;
  /** 身上存着的稀有材料。 */
  goods?: Goods;
  /** 打成交出去的件数，匠阶看它。 */
  works?: number;
  /** 机关、傀儡、卷轴三门的经验与件数。 */
  lines?: Partial<Record<SideLine, { xp: number; works: number }>>;
  /** 四样兵器的熟练度。 */
  arms: Record<Arm, number>;
  activity: Activity | null;
  goal: Skill | null;
  memories: Memory[];
  mingled: number | null;
  traits: string[];
  willing: boolean;
  /** 名声，-1000 至 1000，去世后保留。 */
  renown: number;
  life: LifeMark[];
}

export const TAX_RATES = ['low', 'mid', 'high'] as const;
export type TaxRate = (typeof TAX_RATES)[number];
/** 村库上一季的账。 */
export interface Books { commission: number; industry: number; tax: number; stipend: number; upkeep: number; remit: number; grant: number }

/** 一个能借能还的账户。 */
export interface Account { kind: 'village' | 'nation' | 'clan' | 'person'; id: string }
export type Lender = { kind: 'daimyo' | 'merchant' } | { kind: 'nation' | 'clan' | 'person'; id: string };
export const PLEDGES = ['favor', 'marriage', 'land'] as const;
export type Pledge = (typeof PLEDGES)[number];
export interface Loan {
  id: string; borrower: Account; lender: Lender; principal: number; owed: number; rate: number; since: number; missed: number;
  pledge?: Pledge; land?: string;
}

export interface Settlement {
  id: string;
  name: string;
  province: string;
  population: number;
  /** 上一季人口的增减和缘由。 */
  trend?: { delta: number; causes: PopCause[] };
  stock: Record<Resource, number>;
  /** 市面上的稀有材料，和产地扩过几级矿场、林场。 */
  goods?: Goods;
  mines?: Goods;
  parent: string | null;
  founded: number;
  short: boolean;
  books?: Books;
  /** 连着几季付不出该付的钱。 */
  arrears?: number;
}

export type Permission = 'spend' | 'contract' | 'command';
/** threat：受控角色的位子从哪个月起受到旁人威胁。 */
export interface Office { settlement: string; holder: number | null; threat?: number }
export interface Delegation { id: string; settlement: string; from: number; to: number; permissions: Permission[]; until: number }
/** calm 之前本族不再有人提分家、归宗。 */
export const INDUSTRIES = ['herbs', 'forge', 'dojo', 'caravan', 'clinic'] as const;
export type IndustryKind = (typeof INDUSTRIES)[number];
export interface ClanBudget { stipend: boolean; training: boolean; healing: boolean; gear: boolean }
/** 族战：a 是开战一方，score 是 a 的胜阵数减负阵数；joined 是受控角色出阵。 */
export interface ClanWar { a: string; b: string; since: number; score: number; rounds: number; joined?: true }
/** 自立的家族。自带的四家写在内容里，没有这一项。 */
export interface Eye { kind: EyeKind; stage: number; art?: string; wear: number; fights: number; foreign?: true }
export interface House { name: string; surname: string; home: string; bloodline: string; technique: string; founded: number }
export interface ClanState {
  /** 等受控族长拍板的借钱请求。 */
  loanAsk?: { person: number; amount: number; until: number };
  house?: House;
  /** 族里在产地开的矿场、林场，按级数。 */
  mines?: Goods;
  id: string; leader: number | null; vacant: number; calm: number;
  /** 长老席；见 docs/CLAN.md。 */
  elders?: number[];
  /** 受控角色身为长老力荐的人。 */
  backed?: number;
  /** 族长之争：until 到了由长老会推举。 */
  contest?: { until: number; stand?: true; vote?: number };
  /** 族库与产业；staff 是打理的人。 */
  purse?: { coins: number };
  industries?: { kind: IndustryKind; level: number; staff: number[] }[];
  budget?: ClanBudget;
}
export const MOTION_KINDS = ['split', 'return', 'claim'] as const;
export const STANDS = ['backHeir', 'backHead', 'neutral'] as const;
/** 摆到受控角色面前的族议。person 是想分家的人或支系家督；stand 是争宗家时已经表过的态。 */
export interface Motion { kind: (typeof MOTION_KINDS)[number]; clan: string; person: number; player: number; branch: string | null; expires: number; stand: (typeof STANDS)[number] | null }
export const BRANCH_MARKS = ['people', 'generations'] as const;
/** 一族里分出去的一支。seat 是本家地；claim 是问过受控角色是否入主宗家后，答复的期限。 */
export interface Branch { id: string; clan: string; name: string; founder: number; head: number; seat: string; founded: number; marks: (typeof BRANCH_MARKS)[number][]; claim: number | null }

export type ContractGoal =
  | { kind: 'courier'; province: string }
  | { kind: 'deliver'; resource: 'food' | 'materials'; quantity: number; from: string; price: number; loaded: boolean }
  | { kind: 'patrol'; province: string }
  /** 把本地的货送到另一处。货物在发布时就从存量中取出。 */
  | { kind: 'escort'; to: string; resource: 'food' | 'materials'; quantity: number }
  /** by 是托人寻找的亲人，seen 是最近一次听说此人的地方。 */
  | { kind: 'search'; person: number; by: number; seen: string; found: boolean }
  | { kind: 'mediate'; a: number; b: number }
  | { kind: 'capture'; person: number; seen: string }
  | { kind: 'infiltrate'; settlement: string; done: boolean }
  /** 由内容写成的差事，见 errand.ts；province 是办事的地方。 */
  | { kind: 'errand'; errand: string; province: string };
export interface Contract {
  id: string;
  issuer: string;
  goal: ContractGoal;
  reward: number;
  escrow: number;
  created: number;
  deadline: number;
  taker: number | null;
}

export type SuccessionRule = 'plain' | 'heir' | 'merit';
export type CaptiveRule = 'plain' | 'mercy' | 'ransom' | 'noquarter';
export type PayRule = 'plain' | 'generous' | 'levy';
export type OutsiderRule = 'open' | 'tax' | 'closed';
export type CustomKind = 'succession' | 'captives' | 'contracts' | 'outsiders';
/** 一国的规矩。changed 记各类上次改动的月份；peace 是最近一次打仗（或立国）的月份。 */
export interface Customs {
  succession: SuccessionRule;
  captives: CaptiveRule;
  contracts: PayRule;
  outsiders: OutsiderRule;
  changed: Partial<Record<CustomKind, number>>;
  peace: number;
  /** 上次某影改制、上次主事进言的月份。 */
  decreed?: number;
  petitioned?: number;
}
export interface Nation {
  customs: Customs;
  /** 受控角色当某影时定下的忍校方针。 */
  schooling?: SchoolPolicy;
  /** 受控角色当某影时定下的医院拨款。 */
  healthFund?: SchoolFund;
  id: string;
  name: string;
  capital: string;
  members: string[];
  clan: string;
  legitimacy: number;
  ruler: number | null;
  vacant: number;
  founded: number;
  lastSecession: number | null;
  /** 国库与税率。 */
  purse: { coins: number };
  tax: TaxRate;
  /** 不许把稀有材料运去的国家。 */
  embargo?: string[];
  /** 本国解禁的禁术；没有就是全禁。 */
  allowed?: KinId[];
  arrears?: number;
  /** 五大国版图上的名分；两国版图上没有。 */
  rank?: 'great' | 'small';
  /** 认了哪一国做宗主，从哪个月起。 */
  overlord?: string;
  bound?: number;
}
export type InstitutionStatus = 'active' | 'declining';
export interface Institution {
  id: string;
  blueprint: string;
  settlement: string;
  status: InstitutionStatus;
  founded: number;
  roles: (number | null)[];
  unpaid: number;
  vacant: number;
  declining: number;
}
export interface KnowledgeState {
  id: string;
  status: 'known' | 'unknown' | 'lost';
  invented: number | null;
  inventor: number | null;
  carriers: number[];
  archive: string | null;
  /** 精研过它的人；精研过的学问作用提高一半。 */
  refined?: number;
}
/** 受控角色自费钻研的一项学问。away 是离开学院或付不起的连续月数。 */
export interface Study { person: number; knowledge: string; points: number; away: number }
export interface Research { id: string; institution: string; knowledge: string; started: number; points: number; stalled: number; overshoot: number }
export interface War {
  id: string;
  aggressor: string;
  defender: string;
  declared: number;
  score: number;
  foodA: number; foodD: number;
  materialsA: number; materialsD: number;
  casualtiesA: number; casualtiesD: number;
  vacantA: number; vacantD: number;
  /** 借道远征时让路的盟国。 */
  via?: string;
  /** 两边的战意，进攻方在前。扣光的一方落败；没有记录时按满算。 */
  morale?: [number, number];
  /** 这场仗殃及过的缓冲小国。 */
  trampled?: string[];
  /** 出过援军的守方盟国。 */
  aid?: string;
  /** 开战时答应助阵的进攻方盟国。 */
  backer?: string;
  /** 进攻方花钱请来的人。 */
  mercs?: number[];
}
/** 问到受控角色的一场决斗：player 被找上（to），或被 side 那一边请去帮忙。hired 是要付钱的帮手。 */
export interface Challenge { from: number; to: number; player: number; side: 0 | 1; mode: 'sparring' | 'hostile'; ours: number[]; theirs: number[]; hired: number[]; expires: number; /** 来拿榜上的人：避开要看运气。 */ hunt?: true; /** 地下组织找上门。 */ raid?: { gang: number; job: RaidJob }; /** 为榜上名次来的，比赢了记一胜。 */ board?: Board }
/** 地下组织与黑市，见 docs/UNDERGROUND.md。coins 是公账。 */
export type GangJob = 'rob' | 'kidnap' | 'kill';
export type RaidJob = GangJob | 'suppress' | 'takeover';
export type GangAim = 'money' | 'grudge' | 'ambition' | 'idle';
/** aim 与 split 由受控角色当头目时定；patron 是收钱放任它的国家。 */
export interface Gang { id: number; name: string; leader: number; members: number[]; base: string; founded: number; coins: number; /** 正在猎的尾兽，以及多久之内不再起意。 */ hunt?: { beast: number; since: number }; huntAfter?: number; aim?: GangAim; split?: number; patron?: string }
/** 受控角色在组织里的活：头目下的命令、可挑的单子、推掉的月份。 */
export interface GangDuty { board: { kind: GangJob; target: number }[]; order?: { kind: GangJob; target: number; expires: number }; refusals: number[] }
/** 黑市上下的单子，price 押着，办成归接单的组织。 */
/** 组织把尾兽卖给受控角色执掌的国家，等答复。 */
export interface BeastSale { beast: number; gang: number; nation: string; price: number; expires: number }
export interface GangOrder { kind: GangJob; client: number; target: number; gang: number; price: number; expires: number; /** 官府暗中下的单，钱出自国库。 */ nation?: string }
export interface Underground { gangs: Gang[]; markets: { settlement: string; gang: number | null }[]; orders: GangOrder[]; next?: number; duty?: GangDuty; sale?: BeastSale }
/** 叛忍与悬赏，见 docs/ROGUE.md。 */
export type RogueCause = 'infamy' | 'grudge' | 'chose' | 'unpaid' | 'crime' | 'plot' | 'forbidden';
export interface Rogue { person: number; from: string; since: number; cause: RogueCause; lying?: true; band?: number; jailed?: number }
/** 暗部，见 docs/ANBU.md。exposure 是暴露值 0 至 100；victims 是暗杀掉的人。 */
export type AnbuKind = 'kill' | 'hunt' | 'guard' | 'spy';
export interface AnbuMember { person: number; nation: string; since: number; exposure: number; refusals: number[]; victims?: number[] }
export interface AnbuMission { kind: AnbuKind; target: number }
/** order 是下给受控角色的密令，board 是可挑的密令簿，direct 为真时受控的某影亲自下令。 */
export interface AnbuState {
  members: AnbuMember[]; exposed: number[]; captains: Record<string, number>; direct?: true;
  offer?: { person: number; nation: string; expires: number };
  order?: AnbuMission & { person: number; expires: number };
  board?: { person: number; missions: AnbuMission[] };
  retry?: { person: number; month: number };
}
/** 禁术，见 docs/KINJUTSU.md。arts 是会的禁术与熟练度（0 至 100），armed 是受控角色打开的，permit 是书库准入的到期月份。 */
/** 情报与潜入，见 docs/ESPIONAGE.md。 */
export const SPY_AIMS_IDS = ['intel', 'sabotage'] as const;
export type SpyAim = (typeof SPY_AIMS_IDS)[number];
export const SPY_APPROACHES = ['merchant', 'climb', 'veil', 'labor', 'bribe', 'charm', 'quiet', 'force', 'farewell', 'night'] as const;
export type SpyApproach = (typeof SPY_APPROACHES)[number];
export interface SpyOp { person: number; settlement: string; aim: SpyAim; stage: number; exposure: number; contract?: string; blown?: true }
/** 别国潜伏在 at 镇的人。 */
export interface SpyPlant { person: number; by: string; at: string; since: number }
/** 在押的间谍：nation 扣着，from 派来的。doomed 是判死的月份。 */
export interface SpyCase { person: number; nation: string; from: string; since: number; doomed?: number }
export interface SpyState {
  op?: SpyOp; plants: SpyPlant[]; cases: SpyCase[]; found: number[]; cooldown?: Record<string, number>;
  offer?: { person: number; nation: string; expires: number };
  turned?: { person: number; nation: string; handler: number; since: number; exposure: number };
}

export const WAY_KINDS = ['puppet', 'seal', 'sense'] as const;
export type WayKind = (typeof WAY_KINDS)[number];
/** 名刀众：七把刀各在谁手里。holder 为空且没有 lost 是收在刀库里。 */
export interface BladeState { nation: string; swords: { holder: number | null; member: boolean; lost?: string }[]; disbanded?: number; lonely?: number }
export const KIN_IDS = ['burn', 'mutual', 'drain', 'ritual', 'puppet', 'summon', 'wither', 'transfer', 'substitute'] as const;
export type KinId = (typeof KIN_IDS)[number];
export interface KinState { arts: Partial<Record<KinId, number>>; primed?: true; armed?: KinId[]; permit?: number; caught?: number; charge?: number; puppet?: KinPuppet; shade?: KinShade; /** 禁术被封印师封住了。 */ sealed?: true; /** 这人的遗体做过尸傀。 */ corpse?: true }
/** 唤魂术能求什么：问话、传一招、代打一场。 */
export const KIN_BOONS = ['talk', 'teach', 'fight'] as const;
export type KinBoon = (typeof KIN_BOONS)[number];
/** 尸傀与唤来的魂：body 是死者，dealt 与 taken 是借给主人的加成。 */
export interface KinPuppet { body: number; wear: number; dealt: number; taken: number }
export interface KinShade { body: number; until: number; dealt: number; taken: number }
/** 还没查出是谁干的害人术。 */
export interface KinCase { person: number; art: KinId; month: number; victims: number[]; own?: true }
/** 「根」，见 docs/ROOT.md。一国至多一个；members 含首领；exposure 到 100 就被查实。 */
export type RootAim = 'seize' | 'guard';
export interface Root { nation: string; leader: number; aim: RootAim; members: number[]; since: number; exposure: number }
/** 尾兽，见 docs/TAILED.md。host 为空且 province 为空时是消散中或正押着等封印，back 月回到野外。 */
export interface Beast { id: number; host: number | null; province: string | null; tame: number; since: number; back?: number; rampaged?: number }
/** 各国下次派人收服尾兽的月份；offer 是等受控角色答复的封印，wish 是受控角色的请缨。 */
export interface Sealing { after: Record<string, number>; offer?: { beast: number; person: number; nation: string; expires: number }; wish?: { person: number; until: number } }
/** treaty 记着这段休战是议和定下的和约，撕毁要付代价。 */
export interface Truce { a: string; b: string; until: number; treaty?: true }
/** 和约里的条件：payer 是出让的一方。 */
export interface PeaceTerms { payer: string; coins: number; town: boolean; vassal: boolean; captives: boolean; years: number }
/** 等受控角色答复的和谈事项；nation 是受控角色这一方的国家。 */
export interface Parley {
  offer?: { war: string; nation: string; terms: PeaceTerms; expires: number };
  mission?: { war: string; nation: string; person: number; role: 'envoy' | 'escort'; terms: PeaceTerms; expires: number };
}
export interface Alliance { a: string; b: string; since: number; until: number }

export type HolderRef = { kind: 'person'; id: number } | { kind: 'ruin'; id: string } | { kind: 'spoils' } | { kind: 'none' };
export interface Artifact {
  id: string;
  status: 'intact' | 'lost' | 'destroyed';
  holder: HolderRef;
  /** 有这一项的是打造出来的名器，不在内容表里。 */
  forged?: Forged;
  provenance: { month: number; kind: 'forged' | 'recorded' | 'recovered' | 'granted' | 'inherited' | 'gifted' | 'taken' | 'lost' | 'destroyed'; from: HolderRef; to: HolderRef }[];
}
export interface Ruin {
  id: string;
  province: string;
  status: 'sealed' | 'open' | 'depleted' | 'collapsed';
  broken: boolean;
  held: string | null;
  relic: string | null;
  explorations: number;
  erosion: number;
  lastExplored: number | null;
}
export type CreatureGoal = 'guard' | 'hoard' | 'seek_pact' | 'hunt' | 'wander';
export interface Creature {
  id: string;
  province: string;
  alive: boolean;
  goal: CreatureGoal;
  target: number | null;
  goalUntil: number;
  huntCooldown: number;
  memory: { month: number; kind: 'attacked' | 'pacted' | 'broken' | 'driven_off' | 'sighted'; person: number | null }[];
}
export interface Pact { id: string; kind: string; patron: string; partner: number; settlement: string; started: number; until: number; breaches: number; /** 立约者无权动用公中存量，自己掏钱供奉。 */ own?: true; /** 到期不要自动续约。 */ lapses?: true }
export interface Realm { id: string; open: boolean; visitor: number | null; inside: number; trap: number; passes: number; fails: number }
export interface Awakening { person: number; path: string; achieved: number; wear: number; active: boolean; /** 受控角色觉醒的，占玩家那一个名额。 */ own?: true }
export interface Couple { a: number; b: number; since: number; lastBirth: number | null; due: number | null }

export interface AssistPolicy {
  enabled: boolean;
  focus: Skill | null;
  allowTravel: boolean;
  restBelow: number;
  seekTreatment: boolean;
  requestQualifications: boolean;
}
export type OrderCondition = 'always' | 'energy_below' | 'vitality_below' | 'ally_down' | 'enemy_exposed';
export type OrderAction = 'advance' | 'strike' | 'guard' | 'feint' | 'restrain' | 'assist' | 'retreat' | 'finish' | 'tool' | 'aid' | 'summon' | 'sage' | 'puppet';
export interface Order { when: OrderCondition; threshold: number; action: OrderAction; technique: string | null }

/** 亲自打时一回合的动作，以及给同伴的方针。 */
export const DUEL_MOVES = ['strike', 'guard', 'dodge', 'feint', 'advance', 'retreat', 'assist', 'restrain', 'finish', 'tool', 'summon', 'sage', 'puppet'] as const;
export type DuelMove = (typeof DUEL_MOVES)[number];
export const DUEL_STANCES = ['free', 'focus', 'cover', 'retreat'] as const;
export type DuelStance = (typeof DUEL_STANCES)[number];
/** move 为 auto 表示这一场剩下的照章法打。focus 是集火的对象。 */
export interface DuelChoice { move: DuelMove | 'auto'; technique: string | null; target: number | null; stance: DuelStance; focus: number | null }
/** 打到一半停下的事：command 为 null 表示是在过月时打起来的。choices 是已经下过的指令。 */
/** arts 是知道对方会的招；full 表示打探过全份，month 是打探的月份。 */
export interface Dossier { person: number; month: number; arts: string[]; full?: true }
export interface PendingDuel { command: Record<string, unknown> | null; choices: DuelChoice[] }

export interface RuleState { rule: string; subject: string; last: number; count: number }
export const DUTY_ROLES = ['attack', 'defend', 'aid'] as const;
export const DUTY_POSTS = ['front', 'hold', 'medic'] as const;
export const STRATEGIES = ['assault', 'hold', 'siege', 'harass', 'withdraw'] as const;
export type Strategy = (typeof STRATEGIES)[number];
export const FORMATIONS = ['duel', 'gang', 'ambush', 'guard'] as const;
export type Formation = (typeof FORMATIONS)[number];
export const DUTY_CHOICES = ['front', 'hold', 'medic', 'escort', 'stay'] as const;
export type DutyChoice = (typeof DUTY_CHOICES)[number];
export interface DutyCall { war: string; person: number; role: (typeof DUTY_ROLES)[number]; expires: number }
export interface Enlistment { war: string; person: number; post: (typeof DUTY_POSTS)[number]; formation?: Formation }
/** 军令。call 是等答复的一道；join 是报了名、等下一场战役的；war 是最近问过的那场仗。 */
export interface Duty { call: DutyCall | null; join: Enlistment | null; war: string | null;
  /** 受控角色当某影时定下的方略。 */
  strategy?: Strategy }

export interface PendingChoice { id: string; rule: string; person: number; expires: number }
export interface ScenarioState { id: string; done: (number | null)[]; finished: boolean }
export interface ModRef { id: string; version: string; hash: string }

export interface World {
  /** 开局选的规模；没有的按小档算。 */
  scale?: Scale;
  /** 从世界之外进来和花出去的钱的总账。 */
  money: { in: number; out: number };
  loans?: Loan[];
  /** 赖过账的账户，再借利息高。 */
  defaulters?: string[];
  /** 世上还有人带着的血继。 */
  bloods: Blood[];
  format: 1;
  engine: string;
  line: typeof ENGINE_LINE;
  id: string;
  seed: string;
  contentHash: string;
  mods: ModRef[];
  startMonth: number;
  month: number;
  revision: number;
  nextEvent: number;
  serial: number;
  rng: Record<string, number>;
  people: Person[];
  relations: Record<string, Relation>;
  mentors: string[];
  player: {
    id: number | null;
    chosen: boolean;
    unrestricted: boolean;
    sandboxed: boolean;
    retired: number | null;
    /** 玩家扮演过、后来退隐的人。去世后仍留着其人脉，风物志要用。 */
    former: number[];
    /** 指定的继承人；没有指定就按继承顺序。 */
    heir: number | null;
    /** 为接手者立下的遗愿。 */
    will: Wish | null;
    /** 从前一位那里接下、还没办完的遗愿。 */
    charge: { wish: Wish; from: number; month: number } | null;
    /** 最近一次说媒：托人的月份、请来的人（已经安顿或回去后为空）、原籍和最近一次来往。 */
    match: { month: number; person: number | null; home: string; seen: number; credit?: true } | null;
    assist: AssistPolicy;
    orders: Order[];
    loot: LootChoice;
    /** 打到一半、等玩家下指令的架。 */
    duel?: PendingDuel;
  /** 打探或交手中知道的旁人底细。 */
  dossiers?: Dossier[];
  };
  settings: { lifespanBP: number; manualBirth: boolean };
  /** 这个世界有哪些省。由内容写成的每个世界只抽一两处，clans 同样只列这个世界有的家族。 */
  provinces: string[];
  settlements: Settlement[];
  offices: Office[];
  delegations: Delegation[];
  clans: ClanState[];
  /** 族功，按人物编号记。 */
  clanMerit?: Record<string, number>;
  /** 两族之间的好恶，-100 至 100，键是「甲|乙」。 */
  clanTies?: Record<string, number>;
  clanAllies?: { a: string; b: string; since: number }[];
  clanWars?: ClanWar[];
  /** 停战到哪个月，键同 clanTies。 */
  clanTruces?: Record<string, number>;
  /** 投靠某一族的客卿。 */
  guests?: { person: number; clan: string }[];
  /** 挑战、逼位之后要等到哪个月，按人物编号记。 */
  clanCooldown?: Record<string, number>;
  branches: Branch[];
  /** 同一时间至多一件族议；after 之前不再有新的。 */
  council: { motion: Motion | null; after: number };
  contracts: Contract[];
  /** 练成组合忍术的小队。 */
  teams?: Team[];
  squads?: Squad[];
  squadOffer?: SquadOffer;
  schools?: School[];
  hospitals?: Hospital[];
  bonds?: Bond[];
  breakthrough?: Breakthrough;
  exam?: ExamState;
  lastEncounter: number;
  acted: Record<string, number>;
  nations: Nation[];
  anbu?: AnbuState;
  spying?: SpyState;
  roots?: Root[];
  /** 根散掉之后，这一国多久内不再起。 */
  rootCooldown?: Record<string, number>;
  /** 有根上门招受控角色，等一个答复。 */
  rootOffer?: { person: number; nation: string; expires: number };
  underground?: Underground;
  /** 排行榜，头一次结榜之前没有。 */
  rankings?: Rankings;
  /** 榜上的叛忍。 */
  rogues: Rogue[];
  kinCases?: KinCase[];
  /** 受控角色被提醒将要发榜的月份。 */
  warned?: number;
  beasts?: Beast[];
  sealing?: Sealing;
  blades?: BladeState;
  /** 各镇的守村结界。 */
  wards?: { settlement: string; level: number; until: number }[];
  /** 这个世界能办的制度。由内容写成的每个世界只抽几种。knowledge 同样只列这个世界有的学问。 */
  blueprints: string[];
  institutions: Institution[];
  knowledge: KnowledgeState[];
  research: Research[];
  wars: War[];
  truces: Truce[];
  alliances: Alliance[];
  /** 毁过约的国家，记到哪个月。 */
  distrust?: { nation: string; until: number }[];
  parley?: Parley;
  casualties: number;
  /** 生老病饿带来的人口净增减，不含战死。 */
  popChange?: number;
  foundingCooldown: Record<string, number>;
  /** 落选或被取代的人，到哪个月才能再自荐主事。 */
  bidCooldown: Record<string, number>;
  ruins: Ruin[];
  artifacts: Artifact[];
  creatures: Creature[];
  /** 这个世界能立哪些契约、有哪些觉醒之路。由内容写成的每个世界只抽一种。 */
  vows: string[];
  paths: string[];
  pacts: Pact[];
  realms: Realm[];
  awakenings: Awakening[];
  couples: Couple[];
  grudges: Grudge[];
  spoils: Spoil[];
  commissions?: Commission[];
  workshops?: Workshop[];
  secrets?: Secret[];
  bid?: Bid;
  counters: Record<string, number>;
  ruleStates: RuleState[];
  pending: PendingChoice[];
  scenario: ScenarioState | null;
  duty?: Duty;
  challenge?: Challenge;
  crossroads: Crossroad[];
  story: StoryState | null;
  told: StoryRecord[];
  /** 玩家已经见过的苗头：「人物:路」。 */
  omens?: string[];
  /** 无权者立约前的私下供奉：连着供了几个月，上一次是哪个月。 */
  offerings?: { patron: string; person: number; streak: number; last: number }[];
  /** 受控角色凑齐兽魂或禁知的条件后熬了多少个月。 */
  study?: Study;
  projects?: ProjectState;
  kindling?: { person: number; path: string; months: number; /** 禁卷反噬过，此生不会再有结果。 */ spent?: true }[];
}

/** 重要度：1 日常，2 值得一看，3 世界大事。 */
export interface GameEvent {
  id: number;
  month: number;
  type: string;
  who: number[];
  data: Record<string, Json>;
  weight: 1 | 2 | 3;
}
