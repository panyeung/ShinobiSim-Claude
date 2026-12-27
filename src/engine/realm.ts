/**
 * 五大国与三小国的版图（见 docs/FIVE_NATIONS.md）：在自带的八省之外添十二个省、十二个镇子和六个家族。
 * 不计入内容哈希，世界里列了这些省才算有，所以旧存档还是原来的两国。总转换换掉了全部名称，不带这一份。
 */
import type { BloodlineDef, ClanDef, Province, Route, SettlementDef, TechniqueDef } from './content';
import type { Area, Blood, GoodId, Nature, Skill } from './types';

const province = (id: string, name: string, terrain: string, x: number, y: number, desc: string): Province => ({ id, name, terrain, x, y, desc });
const road = (a: string, b: string, months: number): Route => ({ id: `rf-${a}-${b}`, a, b, months });
const town = (id: string, name: string, at: string, nation: string, clan: string, food: number, materials: number,
  foodMade: number, foodUsed: number, materialsMade: number, materialsUsed: number): SettlementDef =>
  ({ id, name, province: at, nation, clan, food, materials, coins: 40, foodMade, foodUsed, materialsMade, materialsUsed });
const clan = (id: string, name: string, home: string, bloodline: string, technique: string, desc: string): ClanDef =>
  ({ id, name, surname: name.slice(0, -1), home, bloodline, technique, desc });
const blood = (id: string, name: string, skill: Skill, desc: string): BloodlineDef => ({ id, name, skill, desc });
const art = (id: string, name: string, skill: Skill, nature: Nature, clanId: string, energy: number, hit: number, power: number, distances: number[], area: Area, desc: string): TechniqueDef =>
  ({ id, name, desc, skill, nature, minXp: 200, energy, hit, power, distances, area, clan: clanId });

/** 秘术不归某一族，归守着那座国都的国家：clan 写成「home:国都镇子」，别处按家族筛招式时自然把它排除在外。 */
const HOME = 'home:';
export const homeOf = (technique: Pick<TechniqueDef, 'clan'>): string | null => (technique.clan?.startsWith(HOME) === true ? technique.clan.slice(HOME.length) : null);
const secret = (id: string, name: string, skill: Skill, nature: Nature, town: string, energy: number, hit: number, power: number, distances: number[], area: Area, desc: string): TechniqueDef =>
  ({ id, name, desc, skill, nature, minXp: 400, energy, hit, power, distances, area, clan: HOME + town });

export type SystemId = 'post' | 'granary' | 'forge' | 'wall' | 'drill';
/**
 * 五大国的招牌：血继在开局传给国都那一族，秘术、特产和制度认国都，谁占了国都谁就拿到。
 */
export interface Signature { town: string; clan: string; blood: Blood; art: string; good: GoodId; system: { id: SystemId; name: string; desc: string } }
export const SIGNATURES: readonly Signature[] = [
  { town: 's1', clan: 'c1', blood: 'sand', art: 'tn1', good: 'silk', system: { id: 'post', name: '风信驿', desc: '打仗时国都每月少耗一份口粮。' } },
  { town: 's4', clan: 'c3', blood: 'frost', art: 'tn2', good: 'ginseng', system: { id: 'granary', name: '雪藏粮窖', desc: '国内各镇每月多产一份食物。' } },
  { town: 'sf1', clan: 'cf1', blood: 'bolt', art: 'tn3', good: 'sulfur', system: { id: 'forge', name: '百炉坊', desc: '国内各镇每月多产一份材料。' } },
  { town: 'se1', clan: 'ce1', blood: 'magma', art: 'tn4', good: 'bluestone', system: { id: 'wall', name: '石城法', desc: '守城时兵力多一成半。' } },
  { town: 'st1', clan: 'ct1', blood: 'rain', art: 'tn5', good: 'bamboo', system: { id: 'drill', name: '雷台演武', desc: '本国人修习忍术和体术时经验多一成。' } },
];

type Holders = { provinces: readonly string[]; nations: readonly { id: string; members: readonly string[] }[] };
/** 这一国如今是否握着那座国都。两国版图上一律没有。 */
export const holds = (world: Holders, nation: string | null | undefined, town: string): boolean =>
  nation !== null && nation !== undefined && fiveMap(world) && world.nations.some((item) => item.id === nation && item.members.includes(town));
export const hasSystem = (world: Holders, nation: string | null | undefined, id: SystemId): boolean =>
  SIGNATURES.some((item) => item.system.id === id && holds(world, nation, item.town));

export const REALM = {
  provinces: [
    // 火之国在东北
    province('pf1', '炎阳', '荒漠', 900, 110, '日头毒辣的盆地，地下有温泉，铁器晒得烫手。'),
    province('pf2', '硫谷', '山谷', 850, 260, '黄烟从石缝里冒出来，采硫的人都蒙着口鼻。'),
    province('pf3', '焦原', '草原', 1030, 210, '年年野火烧过的草场，新草长得最快。'),
    // 土之国在西南
    province('pe1', '岩垣', '山谷', 190, 600, '层层石墙沿山而筑，城门要八个人合力才推得开。'),
    province('pe2', '磐丘', '荒山', 380, 650, '裸露的青石绵延几十里，石匠世代在此开料。'),
    province('pe3', '黄土坳', '山谷', 90, 500, '黄土层厚得能挖出整条街的窑洞。'),
    // 雷之国在东南
    province('pt1', '鸣雷', '丘陵', 870, 475, '入夏几乎天天打雷，屋顶都插着引雷的铁杆。'),
    province('pt2', '紫电岭', '丘陵', 720, 620, '岭上的松树多半焦了半边。'),
    province('pt3', '听潮崖', '海崖', 1030, 420, '浪打在崖下，雷声和潮声分不清。'),
    // 三个小国
    province('ps1', '苇桥', '河岸', 270, 505, '几条河在此交汇，一座老木桥连着两岸的市集。'),
    province('ps2', '荻关', '山谷', 710, 75, '两山夹一道关口，过路的都得在这里歇脚。'),
    province('ps3', '药泉', '沼泽', 560, 500, '热气蒸着药草香，各国的伤员常被送来。'),
  ],
  routes: [
    road('p6', 'ps2', 1), road('ps2', 'pf1', 2), road('p7', 'pf2', 2), road('pf1', 'pf2', 1), road('pf1', 'pf3', 1), road('pf2', 'pf3', 1),
    road('p6', 'pf1', 4), road('pf3', 'pt3', 3),
    road('pt1', 'pt2', 1), road('pt1', 'pt3', 1), road('pt2', 'pt3', 2), road('p8', 'pt3', 3), road('pt2', 'pe2', 4),
    road('p2', 'ps1', 1), road('ps1', 'pe1', 1), road('pe1', 'pe2', 1), road('pe1', 'pe3', 1), road('p1', 'pe3', 2),
    road('p8', 'ps3', 2), road('ps3', 'pt2', 2), road('ps3', 'pe2', 2),
  ],
  settlements: [
    town('sf1', '炎阳城', 'pf1', 'fire', 'cf1', 40, 14, 9, 8, 5, 5),
    town('sf2', '硫谷町', 'pf2', 'fire', 'cf1', 40, 15, 8, 7, 6, 4),
    town('sf3', '焦原寨', 'pf3', 'fire', 'cf1', 60, 8, 14, 9, 1, 2),
    town('se1', '岩垣城', 'pe1', 'earth', 'ce1', 45, 18, 10, 9, 7, 5),
    town('se2', '磐丘堡', 'pe2', 'earth', 'ce1', 32, 20, 6, 6, 9, 5),
    town('se3', '黄坳里', 'pe3', 'earth', 'ce1', 56, 8, 13, 10, 2, 3),
    town('st1', '鸣雷城', 'pt1', 'thunder', 'ct1', 48, 14, 11, 9, 5, 5),
    town('st2', '紫电町', 'pt2', 'thunder', 'ct1', 42, 12, 10, 8, 4, 4),
    town('st3', '听潮寨', 'pt3', 'thunder', 'ct1', 44, 10, 11, 9, 3, 3),
    town('ss1', '苇桥町', 'ps1', 'reed', 'cs1', 50, 10, 11, 8, 3, 3),
    town('ss2', '荻关寨', 'ps2', 'pass', 'cs2', 36, 14, 8, 7, 5, 4),
    town('ss3', '药泉里', 'ps3', 'spring', 'cs3', 46, 10, 10, 8, 3, 3),
  ],
  clans: [
    clan('cf1', '焰部氏', 'sf1', 'bf1', 'tf1', '守着温泉锻炉的火术家族。'),
    clan('ce1', '石动氏', 'se1', 'be1', 'te1', '筑墙起家，认定一步也不能退。'),
    clan('ct1', '雷藤氏', 'st1', 'bt1', 'tt1', '在雷雨里练身手，出手快得看不清。'),
    clan('cs1', '浅井氏', 'ss1', 'bs1', 'ts1', '守桥摆渡，两岸的话都听得到。'),
    clan('cs2', '荻野氏', 'ss2', 'bs2', 'ts2', '世代把守关口，认得每一张过路的脸。'),
    clan('cs3', '药师氏', 'ss3', 'bs3', 'ts3', '采药熬汤，谁来求医都接。'),
  ],
  bloodlines: [
    blood('bf1', '赤炉', 'ninjutsu', '气息灼热。训练忍术时经验多一成。'),
    blood('be1', '石肤', 'craft', '皮肉坚实。训练工艺时经验多一成。'),
    blood('bt1', '迅雷', 'taijutsu', '筋脉反应极快。训练体术时经验多一成。'),
    blood('bs1', '苇声', 'genjutsu', '说话让人不自觉地听进去。训练幻术时经验多一成。'),
    blood('bs2', '关眼', 'taijutsu', '目力过人。训练体术时经验多一成。'),
    blood('bs3', '百草', 'medicine', '尝得出药性。训练医术时经验多一成。'),
  ],
  techniques: [
    art('tf1', '熔轮', 'ninjutsu', 'fire', 'cf1', 55, -100, 50, [1, 2], 'torso', '焰部氏秘传。一圈火轮贴地滚过去。'),
    art('te1', '崩垣', 'ninjutsu', 'earth', 'ce1', 55, -100, 45, [0, 1], 'leg', '石动氏秘传。脚下的地翻起一道石墙，再整面压下。'),
    art('tt1', '惊蛰', 'taijutsu', 'thunder', 'ct1', 50, 300, 30, [0, 1], 'arm', '雷藤氏秘传。麻意比拳头先到。'),
    art('ts1', '苇影', 'genjutsu', 'water', 'cs1', 45, 400, 0, [0, 1, 2], 'head', '浅井氏秘传。四面都是摇动的苇叶。'),
    art('ts2', '闭关', 'taijutsu', 'earth', 'cs2', 50, 100, 35, [0], 'torso', '荻野氏秘传。肩一沉，对方便过不去。'),
    art('ts3', '倒药', 'medicine', 'water', 'cs3', 40, 200, 10, [0], 'arm', '药师氏秘传。一指点下去，手臂先麻了。'),
    secret('tn1', '千帆风', 'ninjutsu', 'wind', 's1', 60, 200, 45, [1, 2], 'torso', '风见国秘术。一阵接一阵的风刃，像船队压过来。'),
    secret('tn2', '雪下藏针', 'ninjutsu', 'water', 's4', 55, 400, 30, [1, 2], 'leg', '霜岭国秘术。雪地里看不见的冰针从脚下起来。'),
    secret('tn3', '焚天柱', 'ninjutsu', 'fire', 'sf1', 70, -200, 65, [1, 2], 'torso', '炎阳国秘术。一根火柱直冲上去，躲得开的人不多。'),
    secret('tn4', '不动城', 'taijutsu', 'earth', 'se1', 55, 100, 45, [0], 'torso', '岩垣国秘术。扎住脚步，整个人像一截城墙撞出去。'),
    secret('tn5', '连霆步', 'taijutsu', 'thunder', 'st1', 55, 400, 35, [0, 1], 'leg', '鸣雷国秘术。一步一声雷，眨眼到了背后。'),
  ],
};

/** 五大国的国都，再是三小国。开局可以挑在哪一国出生。 */
export const BIRTHPLACES: readonly { town: string; name: string; great: boolean; nature: Nature; note: string }[] = [
  { town: 's1', name: '风见之国', great: true, nature: 'wind', note: '草原上的国家，风见氏当家。' },
  { town: 's4', name: '霜岭之国', great: true, nature: 'water', note: '雪山上的国家，霜月氏当家。' },
  { town: 'sf1', name: '炎阳之国', great: true, nature: 'fire', note: '荒漠盆地里的国家，焰部氏当家。' },
  { town: 'se1', name: '岩垣之国', great: true, nature: 'earth', note: '依山筑城的国家，石动氏当家。' },
  { town: 'st1', name: '鸣雷之国', great: true, nature: 'thunder', note: '雷雨丘陵上的国家，雷藤氏当家。' },
  { town: 'ss1', name: '苇桥之国', great: false, nature: 'water', note: '夹在风与土之间的河口小国。' },
  { town: 'ss2', name: '荻关之国', great: false, nature: 'earth', note: '把着水与火之间关口的小国。' },
  { town: 'ss3', name: '药泉之国', great: false, nature: 'water', note: '靠药泉立国的小地方。' },
];

/** 这个世界是不是五大国版图。只看世界里的省。 */
export function fiveMap(world: { provinces: readonly string[] }): boolean {
  return world.provinces.includes(REALM.provinces[0].id);
}
