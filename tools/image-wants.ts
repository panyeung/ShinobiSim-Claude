import { existsSync, readFileSync } from 'node:fs';
import { EYE_ARTS } from '../src/content/eyes';
import { LORE_DATA } from '../src/content/lore';
import { PACKS } from '../src/content/packs';
import { ADDITIONS, expand, type Additions } from '../src/engine/additions';
import { BASE } from '../src/engine/content';
import { LIFE } from '../src/engine/life';
import { REALM } from '../src/engine/realm';
import { STORIES } from '../src/engine/story';
import { BEASTS, beastName } from '../src/engine/systems/tailed';
import { SWORDS } from '../src/engine/systems/blades';
import { EYES } from '../src/engine/systems/eyes';
import { GEAR } from '../src/engine/systems/gear';
import { FAMILIES } from '../src/engine/systems/summons';
import { WAYS } from '../src/engine/systems/ways';
import { EYE_KINDS, type EyeKind, GEAR_IDS, type GearId, WAY_KINDS, type WayKind } from '../src/engine/types';
import type { Mod } from '../src/mods/schema';
import { beastPicture, fileId, IMAGE_KINDS, type ImageKindId, MOMENTS, NATION_CRESTS, type NationCrest, ORGANIZATION_CRESTS, type OrganizationCrest, STAGES, swordPicture } from '../src/ui/image-spec';

export const HOME = 'content/images';
/** 画风写在这份文件里，每段提示词都以它结尾。改它不用改代码。 */
export const LOOK = `${HOME}/look.txt`;

/** 一张要画的图。refer 是要附上的参考图，同一个人的几张才有。 */
export interface Want { file: string; kind: ImageKindId; width: number; height: number; prompt: string; refer?: string }

/** 一套画像里的长相。逐项错开取用，前几十套不会重样。 */
const FACES = {
  hair: ['黑色短发', '长发束在脑后', '齐眉的直发', '灰褐色的乱发', '发髻，插一支木簪', '剃短的两鬓', '微卷的及肩发', '遮住一只眼的长刘海', '编成一股的长辫'],
  face: ['圆脸，眼角下垂', '瘦长的脸，颧骨高', '方脸，眉毛浓', '尖下巴，眼神锐利', '脸上有雀斑', '左颊一道旧疤', '鼻梁高，嘴唇薄'],
  wear: ['靛青短褂，麻叶纹', '生成色麻衣，外罩蓝背心', '深蓝长衣，青海波纹', '补丁叠补丁的褴褛衣', '药师的围裙', '工匠的束袖衣', '旅人的蓑衣和斗笠', '守卫的护额和护臂'],
  mood: ['神情平静', '像是刚要开口说话', '略带笑意', '警觉', '疲倦而温和'],
} as const;

type Def<T> = Extract<Mod['definitions'][number], { type: T }>;
/** 剧本包里某一类条目，编号与游戏里一致。 */
function packed<T extends 'life' | 'story' | 'lore'>(type: T): Def<T>[] {
  return PACKS.flatMap((mod) => mod.definitions.flatMap((item) => (item.type === type ? [{ ...(item as Def<'life'>), id: `${mod.manifest.id}:${(item as Def<'life'>).id}` } as unknown as Def<T>] : [])));
}
/** 游戏自带的在前，剧本包里的在后。 */
export const events = [...LIFE, ...packed('life')];
export const stories = [...STORIES, ...packed('story')];
export const lore = [...LORE_DATA, ...packed('lore')];

/** 五大国纹章的样子。 */
const NATION_CREST_TEXT: Readonly<Record<NationCrest, string>> = {
  fire: '炎阳之国：荒漠盆地上一轮烈日，日下三道交叠的火纹，底下是山形与锻炉的剪影',
  wind: '风见之国：三道回卷的风纹围着风车与飞雁，下方是起伏的草原',
  water: '霜岭之国：雪山的山脊上叠着一朵六角霜花，两侧各一道冰棱',
  earth: '岩垣之国：层层石墙围着一座山城，中间一块青石',
  thunder: '鸣雷之国：雷云下三道折电，两侧各一根引雷铁杆',
};

/** 组织纹章的样子。 */
const ORGANIZATION_CREST_TEXT: Readonly<Record<OrganizationCrest, string>> = {
  anbu: '暗部：左右两把短刀交叉，中间一张素面面具，面具下露出一弯月',
  root: '根：从石缝里伸出的老树根须，盘结成一团，根下藏着几粒种子',
  blades: '名刀众：七把长短不一的刀围成一圈，刀柄朝外，刀尖朝里',
  gangs: '地下组织：两把交叉的短刀压着一串铜钱，背后是暗巷的砖墙纹',
  'black-market': '黑市：一盏蒙着布的灯悬在正中，左右各一只木匣与一串铜钱',
};

/** 装备与忍具的样子。 */
const GEAR_TEXT: Readonly<Record<GearId, string>> = {
  blade: '一把短刀，刃短而略弯，布缠刀柄，刀鞘搁在一旁',
  spear: '一杆长枪，木杆笔直，枪头系着一缕红缨',
  bow: '一张长弓斜放着，弓弦绷紧，旁边排着三支箭',
  brow: '一条布制护额，正中一块素面铁片，没有任何标记',
  mail: '一件锁甲短褂，细铁环编成，领口和袖口用皮绳收边',
  bracer: '一对缠在小臂上的皮护臂，绑带整齐',
  greave: '一对护住小腿的胫甲，绑带绕过后面',
  shuriken: '几枚铁制手里剑散放在布上，尖角磨得发亮',
  tag: '一叠折好的符纸，纸面只画朱红符纹，没有可认的字，一角压着火绳',
  pill: '一个敞口小布袋，倒出几颗深褐色药丸',
  snare: '一副绊索阵，细绳结成的网连着几只木钉，摊开在地上',
  blast: '一枚埋在地里的阵法，土面上露出引线、火绳和几块压石',
  striker: '一具木制攻击傀儡，关节处系着细线，手臂前端带着短刃',
  warder: '一具木制护身傀儡，双臂挡在身前，身上包着护板',
  wardscroll: '一卷半展的卷轴，卷面画着淡青色的环形符纹',
  drain: '一卷半展的深色卷轴，卷面画着朱红的封纹',
};

/** 专长路线的样子。 */
const WAY_TEXT: Readonly<Record<WayKind, string>> = {
  puppet: '一具木制人形傀儡立在架上，关节处系着细线，线牵向画外的一双手；旁边放着刻刀、木屑和线轴',
  seal: '案上摊开一卷符卷，旁边摆着朱砂、毛笔和几方印，半空中浮着一圈淡青色的符纹，像合拢的结界',
  sense: '薄雾的林中，一位忍者闭目静坐，面前悬着一片叶子，四周荡开细微的涟漪纹路，远处有几只飞鸟',
};

/** 七把名刀的样子，顺序与 SWORDS 一致。 */
const SWORD_TEXT: readonly string[] = [
  '一把门板宽的大刀斜放在布上，刀身厚重，刃口泛着冷光，刀柄缠着深蓝布条，旁边压着一截劈开的木桩',
  '一把双叉刀，两股刀身微微分叉，刃上绕着几缕细小的电光，刀柄缠着红绳',
  '一根细长如针的银刃，尖端系着长而细的线，线在布上绕了几圈，旁边放着一只线轴',
  '一把厚背刀与铁槌连成一体，刀背嵌着方形铁块，握柄粗壮，立在裂开的岩石前',
  '一把刀，刀身缠着几张符纸，纸角微卷，纸面只画朱红符纹，没有可认的字，旁边散着几点火星',
  '一对短刃并排斜放，刃身短而窄，刀柄缠着相同的布条，布上落着两道弧形的划痕',
  '一把没有开锋的钝刃，刀身宽厚，颜色深暗，刃上刻着旋涡状的纹路，周围缠着一缕淡青色的气',
];

/** 三种瞳术眼纹的样子。 */
const EYE_LOOK: Readonly<Record<EyeKind, string>> = {
  mirror: '一双眼睛的近景，瞳仁透亮如水镜，眼底映着淡淡的银白反光，眼尾有细细的水波纹',
  gale: '一双眼睛的近景，瞳中青气流转，眼底映着几缕细风与沙尘，眼角细纹像风的走线',
  ember: '一双眼睛的近景，深色瞳底透出暗红的炭火，瞳心有一点没灭的火星，眼周映着暖红的光',
};

/** 十族通灵兽的样子，按编号取用。 */
const SUMMON_TEXT: Readonly<Record<string, string>> = {
  toad: '一只蹲在深沼浅水里的巨大蟾蜍，背皮厚而粗糙，布满疙瘩与青苔，喉囊鼓着，嘴边垂着水草，眼神沉稳',
  serpent: '一条盘在雪岭洞窟里的白蟒，鳞片泛着淡青寒光，身子绕在冰棱之间，头微微抬起，吐出细舌',
  deer: '一只山林深处的老鹿，鹿角上生着厚厚的青苔与小蕨，四蹄细长，立在薄雾的林间，身姿安静',
  hound: '一群灰毛猎犬守在旧猎道边，耳朵竖着，牙齿雪白，身形精瘦，领头的一只低头嗅着地面',
  falcon: '一只崖顶筑巢的大隼，羽色深褐带白斑，翅膀展开，双爪收起，从高崖上俯冲而下',
  tortoise: '一只背着石壳的老龟，壳上裂纹像岩石，四足粗壮，缓缓爬在碎石坡上',
  bear: '一只北坡的大熊，毛色深黑，脊背上一道铁灰色的硬毛，前掌粗厚，立在雪松下',
  fox: '一只荒丘上的红狐，毛色赤红，尾巴蓬松，眼睛细长带笑，立在枯草坡上回头',
  shark: '一条近海的黑鳍鲛，背鳍漆黑，牙齿尖利，身边绕着淡淡的海雾，身子半浮在半空',
  weasel: '一只风口上的鼬，身形细长，尾巴像一柄弯镰，在崖边的风里只留下一道残影',
};

/** 十二个瞳术独有能力的样子，按编号取用。 */
const EYE_ART_TEXT: Readonly<Record<string, string>> = {
  'back-glance': '一双眼睛映出对手挥来的招式，那道招式的影子像倒影一样原样折回去，身旁的布帘被气流掀动',
  'cut-thread': '一把短刀顺着半空中一根绷紧的细线切下去，线头断开，散出几缕细丝，地上落着几枚碎屑',
  'ember-sting': '一块木桩被目光盯住，表面先冒起细烟，随即腾起一簇橙红的火苗',
  'far-push': '两个相对的人影之间忽然拉开长长的空当，地上的落叶被风扫开，远处的人影小了一截',
  'folded-reach': '一只拳头从半空一个环形缺口里伸出来，另一处的人影被击中后退，缺口边缘泛着淡青的光',
  'heavy-gaze': '一个低头的人影像背上压着一口石井，肩背下沉，脚下的地面裂开下陷，四周尘土扬起',
  'long-night': '两道视线相对，四周景物忽然沉入深黑的夜色，只余天边一线残光，一个人影在暗中摸索',
  'near-step': '一道人影眨眼间已站到另一道人影跟前，原先站的位置还留着一团未散的尘烟',
  'old-voice': '空屋里一个人影侧身停住，像是听见了旧人的呼唤，旁边一盏旧灯微晃，墙上影子拉长',
  'root-sight': '一个人影脚下生出盘结的根须，根须顺着地脉向四周蔓延，袭来的身影被根须掀翻',
  'still-wall': '一道目光掠过半空，扑来的枯叶与尘土都慢下半拍，悬在一层淡淡的透明壁前',
  'upside-down': '一个人影眼中天地翻了个个儿，屋脊在下，水井在上，衣摆和尘屑都朝上飘起',
};

/** 新添的异兽、秘境、制度、地方与家族，游戏自带的在前，剧本包里的在后。 */
const added = [ADDITIONS, ...PACKS.map((mod): Additions => {
  const of = (type: 'creature' | 'site' | 'institution' | 'place' | 'clan') => mod.definitions.flatMap((item) => (item.type === type ? [{ ...item, id: `${mod.manifest.id}:${item.id}` }] : []));
  return { techniques: [], creatures: of('creature') as unknown as Additions['creatures'], sites: of('site') as unknown as Additions['sites'], institutions: of('institution') as unknown as Additions['institutions'], knowledge: [], places: of('place') as unknown as Additions['places'], clans: of('clan') as unknown as Additions['clans'], pacts: [], paths: [] };
})].map(expand);
/** 自带的与新添的合在一起，这几种都有图。 */
export const wonders = {
  ruins: [...BASE.ruins, ...added.flatMap((item) => item.ruins)], creatures: [...BASE.creatures, ...added.flatMap((item) => item.creatures)],
  realms: [...BASE.realms, ...added.flatMap((item) => item.realms)], artifacts: [...BASE.artifacts, ...added.flatMap((item) => item.artifacts)],
};

const plain = (text: string): string => text.replace(/\{\w+\}/gu, '另一个人');

/** 还缺的图。kind 只要一种；people 是人物准备画几套；all 连已经有的也列出。 */
export function wants(kind?: string, people = 12, all = false): Want[] {
  if (kind !== undefined && !Object.hasOwn(IMAGE_KINDS, kind)) throw new Error(`没有「${kind}」，只能是 ${Object.keys(IMAGE_KINDS).join('、')}`);
  const look = readFileSync(LOOK, 'utf8').trim();
  const out: Want[] = [];
  const want = (of: ImageKindId, id: string, text: string, refer?: string): void => {
    const name = `${of}/${fileId(id)}`;
    if ((kind !== undefined && kind !== of) || (!all && existsSync(`${HOME}/${name}.webp`))) return;
    out.push({ file: `${name}.png`, kind: of, width: IMAGE_KINDS[of].width, height: IMAGE_KINDS[of].height, prompt: `${text}${look}`, ...(refer === undefined ? {} : { refer }) });
  };
  want('cover', 'menu', '竖幅，游戏的封面。清晨，一个忍者的背影站在山口，看着山谷里的村子。主体在画面正中，四周可以裁掉。整体偏深，上面要压白字。');
  const headers: readonly (readonly [string, string])[] = [
    ['map', '地图页：摊开的布面地图，上面有山、河、道路与镇子的记号'],
    ['people', '人物页：几个人物的背影聚在一处，看不清脸'],
    ['skills', '修行页：夜里院子里练招，木桩和地面的脚印，人物只是剪影'],
    ['projects', '项目页：远处的山道与一间安静的屋子，行人很小'],
    ['contracts', '合约页：告示板上的纸条与一串铜钱，没有清楚的字'],
    ['combat', '交锋页：起风的山坡，两道人影相对，兵器微光'],
    ['family', '家族页：老屋前的族谱卷轴与一盏灯，不画清楚的脸'],
    ['nations', '天下页：远山下的城池与旗幡，人物极小'],
    ['ranks', '榜单页：木牌架上的榜文与悬赏单，没有清楚的字'],
    ['mystery', '秘境页：雾气里的古洞与石阶，藤蔓垂下来'],
    ['intel', '情报页：暗处的窗缝与一封折好的密信'],
    ['chronicle', '编年史页：成排的卷轴与笔墨，灯光偏暖'],
    ['lore', '风物志页：路边的旧碑与荒草，远处有山'],
    ['saves', '存档页：几本叠放的册子与一枚印，没有清楚的字'],
    ['settings', '设置页：几支笔、木尺与茶盏放在案上'],
  ];
  for (const [id, text] of headers) want('headers', id, `横幅插图，${text}。画物件和地方，人物只画背影或剪影，不画清楚的脸。`);
  for (const [id, text] of Object.entries(MOMENTS)) want('moments', id, `横幅插图，${text}。画物件和地方，不画人脸。`);
  for (const item of [...BASE.provinces, ...REALM.provinces, ...added.flatMap((entry) => entry.provinces)]) want('places', item.id, `横幅风景，${item.terrain}。${item.name}：${item.desc}远景为主，人物极小或没有。主体放在画面中间一带，上下会被裁掉一些。`);
  for (const item of PACKS) want('packs', item.manifest.id, `横幅插图，剧本包题为${item.manifest.title}：${item.manifest.summary}画一处地方或一件物件，不画清楚的脸。`);
  for (const item of events) want('events', item.id, `横幅插图，表现这一刻：${plain(item.body)}人物只画背影、侧影或手，看不清脸，也看不出性别。`);
  for (const item of stories) want('stories', item.id, `横幅插图，故事题为${item.title}，开头是：${plain(item.steps[item.first].text)}整个故事只用这一张，画故事里反复出现的物件或地方，不画结局。人物只画背影、侧影或手，看不清脸。`);
  for (const item of lore) want('lore', item.id, `横幅插图，${item.group}，题为${item.title}：${item.parts[0].text}画物件、地方或手上的活，不画清楚的脸。`);
  for (const item of [...BASE.clans, ...added.flatMap((entry) => entry.clans)]) want('clans', item.id, `正方形的家族纹章，${item.name}：${item.desc}单一图形，左右对称，靛青底上的白线，像刺子绣。`);
  for (const id of NATION_CRESTS) want('nations', id, `正方形的国家纹章，${NATION_CREST_TEXT[id]}。单一图形，左右对称，靛青底上的白线，像刺子绣。`);
  for (const id of ORGANIZATION_CRESTS) want('organizations', id, `正方形的组织纹章，${ORGANIZATION_CREST_TEXT[id]}。单一图形，左右对称，靛青底上的白线，像刺子绣。`);
  for (let index = 0; index < SWORDS.length; index += 1) want('swords', swordPicture(index), `正方形插图，一把名刀「${SWORDS[index].name}」：${SWORD_TEXT[index]}。${SWORDS[index].desc}单独放在素色布上，斜侧着看。`);
  for (const item of BASE.careers) want('careers', item.id, `正方形插图，职业${item.name}：${item.desc}画这一行的工具，单独放在素色布上，不画人。`);
  for (const id of WAY_KINDS) want('ways', id, `正方形插图，专长路线${WAYS[id].name}：${WAY_TEXT[id]}。${WAYS[id].desc}画物件、地方或人的剪影，不画清楚的脸。`);
  for (const item of FAMILIES) want('summons', item.id, `正方形插图，通灵兽${item.name}：${SUMMON_TEXT[item.id]}。${item.desc}全身，不画人。`);
  for (const id of EYE_KINDS) want('eyes', id, `正方形插图，瞳术「${EYES[id].name}」的眼纹：${EYE_LOOK[id]}。${EYES[id].desc}只画一双眼睛的近景，不画整张脸。`);
  for (const art of EYE_ARTS) want('eye-arts', art.id, `正方形插图，瞳术独有能力「${art.name}」：${EYE_ART_TEXT[art.id]}。${art.desc}画招式与情景，人物只画背影或剪影，不画清楚的脸。`);
  for (const item of [...BASE.blueprints, ...added.flatMap((entry) => entry.blueprints)]) want('blueprints', item.id, `正方形插图，村里的${item.name}：${item.desc}木造房屋的外观，从斜上方看。`);
  for (const item of wonders.ruins) want('ruins', item.id, `正方形插图，遗迹${item.name}：${item.desc}`);
  for (const item of wonders.creatures) want('creatures', item.id, `正方形插图，传说生物${item.name}：${item.desc}全身，体型巨大。`);
  for (const item of BEASTS) want('beasts', beastPicture(item.id), `正方形插图，尾兽${beastName(item.id)}：${item.look}全身，体型巨大。`);
  for (const item of wonders.realms) want('realms', item.id, `正方形插图，灵界${item.name}：${item.desc}`);
  for (const item of wonders.artifacts) want('artifacts', item.id, `正方形插图，一件器物${item.name}：${item.desc}单独放在素色布上，正面。`);
  for (const id of GEAR_IDS) want('gear', id, `正方形插图，一件装备「${GEAR[id].name}」：${GEAR_TEXT[id]}。单独放在素色布上，斜侧着看。`);
  for (let index = 0; index < people; index += 1) {
    const set = `person-${String(index + 1).padStart(2, '0')}`;
    const face = `${FACES.hair[index % 9]}，${FACES.face[index % 7]}，${FACES.wear[index % 8]}，${FACES.mood[index % 5]}`;
    // 先画成年的，其余四张拿它作参考。
    for (const stage of ['adult', 'child', 'youth', 'middle', 'elder'] as const) want('people', `${set}/${stage}`, `竖幅半身像，${STAGES[stage]}。${face}。${stage === 'adult' ? '' : `与 ${set}/adult 是同一个人，请附上那张作参考；${stage === 'elder' ? '头发花白，脸上有皱纹。' : stage === 'middle' ? '两鬓微白，眼角有细纹。' : '衣服可以朴素些。'}`}正面，头在画面上半部正中，头顶留一点空。长相中性，看不出性别。素色背景。`, stage === 'adult' ? undefined : `people/${set}/adult`);
  }
  return out;
}
