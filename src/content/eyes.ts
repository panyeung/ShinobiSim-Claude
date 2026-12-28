// 由 npm run content 从 content/ 生成，不要手改。
import type { EyeArtDef } from '../engine/systems/eye-types';

export const EYE_ARTS: readonly EyeArtDef[] = [
  {
    "id": "back-glance",
    "name": "回照",
    "school": "guard",
    "desc": "对手的招式映在眼里，原样推回去。",
    "skill": "genjutsu",
    "energy": 60,
    "hit": 200,
    "power": 25,
    "distances": [
      0,
      1,
      2
    ],
    "area": "head",
    "effect": "guard"
  },
  {
    "id": "cut-thread",
    "name": "断线",
    "school": "attack",
    "desc": "看得见对手发力的那根线，顺着一刀切过去。",
    "skill": "taijutsu",
    "energy": 55,
    "hit": 400,
    "power": 30,
    "distances": [
      0,
      1
    ],
    "area": "arm"
  },
  {
    "id": "ember-sting",
    "name": "灼视",
    "school": "attack",
    "desc": "盯住的地方先冒烟，再起火。",
    "skill": "ninjutsu",
    "energy": 60,
    "hit": 100,
    "power": 45,
    "distances": [
      1,
      2
    ],
    "area": "torso"
  },
  {
    "id": "far-push",
    "name": "推远",
    "school": "space",
    "desc": "看着对手一推，两人之间凭空多出十丈。",
    "skill": "ninjutsu",
    "energy": 55,
    "hit": 200,
    "power": 25,
    "distances": [
      0,
      1
    ],
    "area": "torso",
    "effect": "withdraw"
  },
  {
    "id": "folded-reach",
    "name": "折距",
    "school": "space",
    "desc": "拳头从看得见的另一处伸出来。",
    "skill": "taijutsu",
    "energy": 65,
    "hit": 600,
    "power": 35,
    "distances": [
      0,
      1,
      2
    ],
    "area": "head"
  },
  {
    "id": "heavy-gaze",
    "name": "压顶之视",
    "school": "attack",
    "desc": "被看住的人像背上了一口井。",
    "skill": "genjutsu",
    "energy": 70,
    "hit": -100,
    "power": 60,
    "distances": [
      0,
      1,
      2
    ],
    "area": "head"
  },
  {
    "id": "long-night",
    "name": "长夜",
    "school": "illusion",
    "desc": "对上视线的人，眼前的天忽然黑了很久。",
    "skill": "genjutsu",
    "energy": 75,
    "hit": 300,
    "power": 30,
    "distances": [
      0,
      1,
      2
    ],
    "area": "head",
    "effect": "bind"
  },
  {
    "id": "near-step",
    "name": "缩步",
    "school": "space",
    "desc": "眨一下眼，人已经到了跟前。",
    "skill": "taijutsu",
    "energy": 55,
    "hit": 500,
    "power": 20,
    "distances": [
      1,
      2
    ],
    "area": "torso",
    "effect": "close"
  },
  {
    "id": "old-voice",
    "name": "旧声",
    "school": "illusion",
    "desc": "让对手听见早已不在的人在叫自己。",
    "skill": "genjutsu",
    "energy": 60,
    "hit": 600,
    "power": 10,
    "distances": [
      0,
      1,
      2
    ],
    "area": "head",
    "effect": "bind"
  },
  {
    "id": "root-sight",
    "name": "扎根之眼",
    "school": "guard",
    "desc": "看清地脉的走向，脚下生根，顺手把来人掀翻。",
    "skill": "taijutsu",
    "energy": 50,
    "hit": 200,
    "power": 20,
    "distances": [
      0
    ],
    "area": "leg",
    "effect": "guard"
  },
  {
    "id": "still-wall",
    "name": "定尘壁",
    "school": "guard",
    "desc": "目光所及，扑来的东西慢下半拍。",
    "skill": "ninjutsu",
    "energy": 55,
    "hit": 300,
    "power": 0,
    "distances": [
      0,
      1,
      2
    ],
    "area": "torso",
    "effect": "guard"
  },
  {
    "id": "upside-down",
    "name": "倒悬",
    "school": "illusion",
    "desc": "天地在对手眼里翻了个个儿。",
    "skill": "genjutsu",
    "energy": 65,
    "hit": 400,
    "power": 20,
    "distances": [
      1,
      2
    ],
    "area": "leg",
    "effect": "bind"
  }
];
