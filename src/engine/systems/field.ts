/**
 * 地形与天时：在哪里打、这个月什么天气，决定哪些招占便宜。规则见 docs/DUEL.md。
 * 只在受控角色在场的打斗里起作用。天气由种子、月份和地点算出来，不抽随机数，也不进存档。
 */
import type { Nature } from '../types';
import { hashOf } from '../util';
import { seasonOf } from './errands';
import type { Kind } from './duel';

export type Weather = 'clear' | 'rain' | 'fog' | 'gale' | 'storm' | 'snow' | 'heat';
export interface Scene { terrain: string; weather: Weather }

/** 命中按万分比加减，伤害按百分数加减；retreat 加在撤退成算上，sight 加在看起手的眼力上。 */
interface Effect {
  name: string;
  note: string;
  hit?: Partial<Record<Kind | 'ranged', number>>;
  power?: Partial<Record<Kind, number>>;
  nature?: Partial<Record<Nature, number>>;
  retreat?: number;
  sight?: number;
}

const MIRE: Effect = { name: '泥水', note: '脚下打滑，近身招难中；雷顺着水走；不好撤。', hit: { melee: -400 }, nature: { thunder: 10 }, retreat: -500 };
const HEIGHT: Effect = { name: '起伏', note: '居高临下，远处出手更准；坡坎多，容易走脱。', hit: { ranged: 300 }, retreat: 800 };
export const TERRAINS: Readonly<Record<string, Effect>> = {
  草原: { name: '开阔', note: '没有遮挡，远处出手更准；很难脱身。', hit: { ranged: 400 }, retreat: -1000 },
  河岸: MIRE, 沙洲: MIRE, 沼泽: MIRE,
  山谷: { name: '狭道', note: '两边是石壁，大招躲不开；不好撤。', hit: { burst: 400 }, retreat: -500 },
  雪山: { name: '深雪', note: '积雪陷脚，近身招难中；不好撤。', hit: { melee: -300 }, retreat: -500 },
  丘陵: HEIGHT, 荒山: HEIGHT,
  荒漠: { name: '蜃气', note: '热浪晃眼，幻术更容易得手。', hit: { illusion: 500 } },
  海崖: { name: '崖边', note: '脚边就是断崖，近身招打得更重；极难脱身。', power: { melee: 10 }, retreat: -1500 },
};

export const WEATHERS: Readonly<Record<Weather, Effect>> = {
  clear: { name: '晴', note: '天气不添乱。' },
  rain: { name: '雨', note: '火术减弱，水术雷术增强；起爆类和忍具难中。', nature: { fire: -15, water: 10, thunder: 10 }, hit: { ranged: -400 } },
  fog: { name: '浓雾', note: '起手难看清，远处难中，幻术更灵，容易走脱。', sight: -1500, hit: { ranged: -700, illusion: 400 }, retreat: 1000 },
  gale: { name: '大风', note: '风术火术借势，远处难中。', nature: { wind: 10, fire: 10 }, hit: { ranged: -600 } },
  storm: { name: '雷雨', note: '雷术大增，火术减弱，电光晃眼。', nature: { thunder: 15, fire: -15 }, sight: -500 },
  snow: { name: '大雪', note: '手脚僵冷，近身招难中；水术增强，火术减弱。', hit: { melee: -300 }, nature: { water: 10, fire: -10 } },
  heat: { name: '酷暑', note: '火术增强，水术减弱。', nature: { fire: 10, water: -10 } },
};

/** 各季的天气，十份里各占几份。 */
const SEASONS: Record<string, readonly Weather[]> = {
  spring: ['clear', 'clear', 'clear', 'clear', 'rain', 'rain', 'fog', 'fog', 'gale', 'storm'],
  summer: ['clear', 'clear', 'clear', 'rain', 'rain', 'storm', 'storm', 'heat', 'heat', 'fog'],
  autumn: ['clear', 'clear', 'clear', 'clear', 'clear', 'gale', 'gale', 'rain', 'fog', 'fog'],
  winter: ['clear', 'clear', 'clear', 'clear', 'snow', 'snow', 'snow', 'gale', 'gale', 'fog'],
};

/** 有些地方改天气：荒漠不下雨雪，雪山多雪，水边多雾，海崖多风。 */
function local(terrain: string, weather: Weather): Weather {
  if (terrain === '荒漠') return weather === 'rain' || weather === 'storm' ? 'heat' : weather === 'snow' || weather === 'fog' ? 'gale' : weather;
  if (terrain === '雪山') return weather === 'rain' || weather === 'storm' || weather === 'heat' ? 'snow' : weather;
  if (terrain === '沼泽' || terrain === '河岸') return weather === 'gale' ? 'fog' : weather;
  if (terrain === '海崖') return weather === 'fog' || weather === 'heat' ? 'gale' : weather;
  return weather;
}

export function sceneOf(world: { seed: string; month: number }, provinces: readonly { id: string; terrain: string }[], province: string): Scene {
  const terrain = provinces.find((item) => item.id === province)?.terrain ?? '';
  const roll = parseInt(hashOf(['weather', world.seed, world.month, province]).slice(0, 8), 16) % 10;
  return { terrain, weather: local(terrain, SEASONS[seasonOf(world.month % 12)][roll]) };
}

const both = (scene: Scene): Effect[] => [TERRAINS[scene.terrain], WEATHERS[scene.weather]].filter((item) => item !== undefined);
const sum = (scene: Scene, value: (effect: Effect) => number | undefined): number => both(scene).reduce((total, item) => total + (value(item) ?? 0), 0);

export const sceneHit = (scene: Scene, kind: Kind, ranged: boolean): number => sum(scene, (item) => (item.hit?.[kind] ?? 0) + (ranged ? item.hit?.ranged ?? 0 : 0));
/** 伤害的百分数，100 为不增不减。 */
export const scenePower = (scene: Scene, kind: Kind, nature: Nature | null): number => 100 + sum(scene, (item) => (item.power?.[kind] ?? 0) + (nature === null ? 0 : item.nature?.[nature] ?? 0));
export const sceneRetreat = (scene: Scene): number => sum(scene, (item) => item.retreat);
export const sceneSight = (scene: Scene): number => sum(scene, (item) => item.sight);

/** 画面上的说明：地形一句，天时一句。 */
export const sceneLines = (scene: Scene): string[] => {
  const ground = TERRAINS[scene.terrain];
  const sky = WEATHERS[scene.weather];
  return [...(ground === undefined ? [] : [`地形「${ground.name}」：${ground.note}`]), `天时「${sky.name}」：${sky.note}`];
};
