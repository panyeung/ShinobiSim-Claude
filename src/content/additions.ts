// 由 npm run content 从 content/ 生成，不要手改。
import type { Additions } from '../engine/additions';

export const ADDITION_DATA: Additions = {
  "techniques": [
    {
      "id": "beast-seal",
      "name": "锁灵印",
      "desc": "五指一按，一圈圈印纹扣住对方的气脉。能把尾兽封进人身的，只有这一门。",
      "skill": "ninjutsu",
      "minXp": 800,
      "energy": 80,
      "hit": 200,
      "power": 0,
      "distances": [
        0,
        1
      ],
      "area": "torso",
      "clan": null,
      "effect": "bind"
    },
    {
      "id": "bolt-drum",
      "name": "霆遁赤霄裂鼓",
      "desc": "像有人在头顶擂破一面大鼓，火与雷一起砸下来。",
      "skill": "ninjutsu",
      "minXp": 1400,
      "energy": 98,
      "hit": 100,
      "power": 72,
      "distances": [
        1,
        2
      ],
      "area": "head",
      "clan": null,
      "blood": "bolt"
    },
    {
      "id": "bolt-step",
      "name": "霆遁赤步",
      "desc": "脚下炸开一团火光，人已经到了面前。",
      "skill": "ninjutsu",
      "minXp": 900,
      "energy": 82,
      "hit": 300,
      "power": 45,
      "distances": [
        0,
        1,
        2
      ],
      "area": "torso",
      "clan": null,
      "effect": "close",
      "blood": "bolt"
    },
    {
      "id": "door-knock",
      "name": "叩门",
      "desc": "背后响起三下敲门声，忍不住要回头。",
      "skill": "genjutsu",
      "minXp": 280,
      "energy": 40,
      "hit": 400,
      "power": -10,
      "distances": [
        0,
        1,
        2
      ],
      "area": "torso",
      "clan": null
    },
    {
      "id": "earth-armor",
      "name": "土遁岩铠",
      "desc": "泥石裹住全身，拳脚带上石头的分量。",
      "skill": "ninjutsu",
      "minXp": 900,
      "energy": 76,
      "hit": 0,
      "power": 70,
      "distances": [
        0
      ],
      "area": "torso",
      "clan": null,
      "nature": "earth",
      "effect": "guard"
    },
    {
      "id": "earth-clod",
      "name": "土遁掷石",
      "desc": "掌心拍地，碎石从土里弹起打向对手。",
      "skill": "ninjutsu",
      "minXp": 100,
      "energy": 35,
      "hit": 0,
      "power": 15,
      "distances": [
        1,
        2
      ],
      "area": "leg",
      "clan": null,
      "nature": "earth"
    },
    {
      "id": "earth-grip",
      "name": "土遁地缚",
      "desc": "脚下的地变软又合拢，把小腿死死咬住。",
      "skill": "ninjutsu",
      "minXp": 500,
      "energy": 65,
      "hit": 250,
      "power": 27,
      "distances": [
        0,
        1
      ],
      "area": "leg",
      "clan": null,
      "nature": "earth",
      "effect": "bind"
    },
    {
      "id": "earth-split",
      "name": "土遁裂地",
      "desc": "地面从脚下裂开，站着的人都往缝里掉。",
      "skill": "ninjutsu",
      "minXp": 1400,
      "energy": 92,
      "hit": 300,
      "power": 55,
      "distances": [
        0,
        1,
        2
      ],
      "area": "leg",
      "clan": null,
      "nature": "earth",
      "effect": "bind"
    },
    {
      "id": "earth-wall",
      "name": "土遁壁起",
      "desc": "身前拱起一面土墙，挡住来势再从墙后出手。",
      "skill": "ninjutsu",
      "minXp": 250,
      "energy": 48,
      "hit": 0,
      "power": 38,
      "distances": [
        0,
        1
      ],
      "area": "torso",
      "clan": null,
      "nature": "earth",
      "effect": "guard"
    },
    {
      "id": "falling-tile",
      "name": "落瓦",
      "desc": "先响在屋檐上，人已经到了背后。",
      "skill": "taijutsu",
      "minXp": 420,
      "energy": 46,
      "hit": -200,
      "power": 48,
      "distances": [
        1
      ],
      "area": "head",
      "clan": null
    },
    {
      "id": "fire-ember",
      "name": "火遁火鸦",
      "desc": "几团火扑着翅膀撞过去，落点处留下焦痕。",
      "skill": "ninjutsu",
      "minXp": 250,
      "energy": 48,
      "hit": 100,
      "power": 30,
      "distances": [
        1,
        2
      ],
      "area": "arm",
      "clan": null,
      "nature": "fire"
    },
    {
      "id": "fire-sky",
      "name": "火遁焚野",
      "desc": "一口气吐出的火铺满整片原野，躲无可躲。",
      "skill": "ninjutsu",
      "minXp": 1400,
      "energy": 92,
      "hit": 100,
      "power": 75,
      "distances": [
        1,
        2
      ],
      "area": "torso",
      "clan": null,
      "nature": "fire"
    },
    {
      "id": "fire-wall",
      "name": "火遁炎垣",
      "desc": "脚前拔起一道火墙，进可灼人，退可挡身。",
      "skill": "ninjutsu",
      "minXp": 500,
      "energy": 65,
      "hit": 0,
      "power": 45,
      "distances": [
        0,
        1
      ],
      "area": "torso",
      "clan": null,
      "nature": "fire",
      "effect": "guard"
    },
    {
      "id": "frost-ferry",
      "name": "霜遁封渡",
      "desc": "脚下的水汽一瞬冻住，对手拔不出脚。",
      "skill": "ninjutsu",
      "minXp": 900,
      "energy": 80,
      "hit": 450,
      "power": 25,
      "distances": [
        0,
        1,
        2
      ],
      "area": "leg",
      "clan": null,
      "effect": "bind",
      "blood": "frost"
    },
    {
      "id": "frost-shoal",
      "name": "霜遁寒汀",
      "desc": "四周白成一片，听不见脚步，只剩冰棱落下。",
      "skill": "ninjutsu",
      "minXp": 1400,
      "energy": 96,
      "hit": 300,
      "power": 62,
      "distances": [
        1,
        2
      ],
      "area": "torso",
      "clan": null,
      "blood": "frost"
    },
    {
      "id": "magma-furnace",
      "name": "熔遁地肺开炉",
      "desc": "整块地皮鼓起翻开，热浪里尽是赤红的石浆。",
      "skill": "ninjutsu",
      "minXp": 1400,
      "energy": 98,
      "hit": 0,
      "power": 78,
      "distances": [
        0,
        1
      ],
      "area": "torso",
      "clan": null,
      "blood": "magma"
    },
    {
      "id": "magma-gutter",
      "name": "熔遁赤渠",
      "desc": "地上裂开一道通红的沟，贴着脚边追过去。",
      "skill": "ninjutsu",
      "minXp": 900,
      "energy": 82,
      "hit": 200,
      "power": 50,
      "distances": [
        1,
        2
      ],
      "area": "leg",
      "clan": null,
      "blood": "magma"
    },
    {
      "id": "rain-curtain",
      "name": "霖遁万线垂帘",
      "desc": "雨线密得看不见人，每一条都通着雷。",
      "skill": "ninjutsu",
      "minXp": 1400,
      "energy": 96,
      "hit": 300,
      "power": 58,
      "distances": [
        0,
        1,
        2
      ],
      "area": "torso",
      "clan": null,
      "blood": "rain"
    },
    {
      "id": "rain-thread",
      "name": "霖遁缠丝雨",
      "desc": "雨丝落在身上就黏住，带电地收紧。",
      "skill": "ninjutsu",
      "minXp": 900,
      "energy": 80,
      "hit": 350,
      "power": 38,
      "distances": [
        1,
        2
      ],
      "area": "arm",
      "clan": null,
      "effect": "bind",
      "blood": "rain"
    },
    {
      "id": "ramming-stake",
      "name": "夯桩",
      "desc": "肩先沉下去，整个人像夯锤一样落下。",
      "skill": "taijutsu",
      "minXp": 850,
      "energy": 68,
      "hit": -200,
      "power": 68,
      "distances": [
        0
      ],
      "area": "torso",
      "clan": null
    },
    {
      "id": "sand-dunes",
      "name": "砂遁风蚀千丘",
      "desc": "地上的砂丘一座座活过来，从四面合拢。",
      "skill": "ninjutsu",
      "minXp": 1400,
      "energy": 96,
      "hit": 400,
      "power": 55,
      "distances": [
        0,
        1,
        2
      ],
      "area": "leg",
      "clan": null,
      "effect": "bind",
      "blood": "sand"
    },
    {
      "id": "sand-veil",
      "name": "砂遁扬幕",
      "desc": "卷起一道砂墙，自己藏在后面出手。",
      "skill": "ninjutsu",
      "minXp": 900,
      "energy": 80,
      "hit": 300,
      "power": 38,
      "distances": [
        0,
        1,
        2
      ],
      "area": "head",
      "clan": null,
      "effect": "guard",
      "blood": "sand"
    },
    {
      "id": "spilled-lamp",
      "name": "泼灯",
      "desc": "灯油泼成一道弧，火星紧追着落下。",
      "skill": "ninjutsu",
      "minXp": 850,
      "energy": 72,
      "hit": 100,
      "power": 40,
      "distances": [
        1,
        2
      ],
      "area": "arm",
      "clan": null,
      "nature": "fire"
    },
    {
      "id": "thunder-fall",
      "name": "雷遁天落",
      "desc": "引云中的雷劈下，周围一丈都是焦土。",
      "skill": "ninjutsu",
      "minXp": 1400,
      "energy": 92,
      "hit": 200,
      "power": 70,
      "distances": [
        0,
        1,
        2
      ],
      "area": "head",
      "clan": null,
      "nature": "thunder"
    },
    {
      "id": "thunder-net",
      "name": "雷遁缚网",
      "desc": "细密的电丝铺开，沾上的人半身发僵。",
      "skill": "ninjutsu",
      "minXp": 500,
      "energy": 65,
      "hit": 350,
      "power": 20,
      "distances": [
        0,
        1,
        2
      ],
      "area": "leg",
      "clan": null,
      "nature": "thunder",
      "effect": "bind"
    },
    {
      "id": "thunder-spark",
      "name": "雷遁指电",
      "desc": "指尖弹出一点电光，打得对方手臂一麻。",
      "skill": "ninjutsu",
      "minXp": 100,
      "energy": 35,
      "hit": 300,
      "power": 0,
      "distances": [
        1
      ],
      "area": "arm",
      "clan": null,
      "nature": "thunder",
      "effect": "bind"
    },
    {
      "id": "thunder-spear",
      "name": "雷遁雷枪",
      "desc": "聚成一线的雷直刺出去，快得来不及抬手。",
      "skill": "ninjutsu",
      "minXp": 900,
      "energy": 76,
      "hit": 250,
      "power": 45,
      "distances": [
        1,
        2
      ],
      "area": "torso",
      "clan": null,
      "nature": "thunder"
    },
    {
      "id": "thunder-step",
      "name": "雷遁瞬步",
      "desc": "电光在脚下一闪，人已到了对手跟前。",
      "skill": "ninjutsu",
      "minXp": 250,
      "energy": 48,
      "hit": 200,
      "power": 22,
      "distances": [
        1,
        2
      ],
      "area": "leg",
      "clan": null,
      "nature": "thunder",
      "effect": "close"
    },
    {
      "id": "water-deep",
      "name": "水遁沉渊",
      "desc": "大水从四面合拢，对手像沉进深潭。",
      "skill": "ninjutsu",
      "minXp": 1400,
      "energy": 92,
      "hit": 300,
      "power": 55,
      "distances": [
        0,
        1,
        2
      ],
      "area": "head",
      "clan": null,
      "nature": "water",
      "effect": "bind"
    },
    {
      "id": "water-drop",
      "name": "水遁水弹",
      "desc": "凝起一团水打出去，沉得像一块石头。",
      "skill": "ninjutsu",
      "minXp": 100,
      "energy": 35,
      "hit": 100,
      "power": 5,
      "distances": [
        1,
        2
      ],
      "area": "torso",
      "clan": null,
      "nature": "water"
    },
    {
      "id": "water-rope",
      "name": "水遁水索",
      "desc": "水聚成索缠住手脚，越挣越紧。",
      "skill": "ninjutsu",
      "minXp": 500,
      "energy": 65,
      "hit": 350,
      "power": 20,
      "distances": [
        1,
        2
      ],
      "area": "arm",
      "clan": null,
      "nature": "water",
      "effect": "bind"
    },
    {
      "id": "water-screen",
      "name": "水遁水幕",
      "desc": "一道水帘立在身前，借着遮挡退到远处。",
      "skill": "ninjutsu",
      "minXp": 250,
      "energy": 48,
      "hit": 100,
      "power": 28,
      "distances": [
        0,
        1
      ],
      "area": "head",
      "clan": null,
      "nature": "water",
      "effect": "withdraw"
    },
    {
      "id": "water-wave",
      "name": "水遁叠浪",
      "desc": "一浪接一浪压过去，站稳的人也会被推倒。",
      "skill": "ninjutsu",
      "minXp": 900,
      "energy": 76,
      "hit": 200,
      "power": 52,
      "distances": [
        1,
        2
      ],
      "area": "torso",
      "clan": null,
      "nature": "water",
      "effect": "withdraw"
    },
    {
      "id": "wet-straw",
      "name": "湿草烟",
      "desc": "点着一把湿草，白烟贴着地面漫过去。",
      "skill": "ninjutsu",
      "minXp": 260,
      "energy": 42,
      "hit": 350,
      "power": 5,
      "distances": [
        1,
        2
      ],
      "area": "torso",
      "clan": null
    },
    {
      "id": "wind-blade",
      "name": "风遁裂空",
      "desc": "看不见的风刃横着扫过，听到响声时衣袖已断。",
      "skill": "ninjutsu",
      "minXp": 500,
      "energy": 65,
      "hit": 200,
      "power": 30,
      "distances": [
        0,
        1,
        2
      ],
      "area": "arm",
      "clan": null,
      "nature": "wind"
    },
    {
      "id": "wind-leaf",
      "name": "风遁旋叶",
      "desc": "卷起的叶片打在脸上，趁对方眨眼抽身退开。",
      "skill": "ninjutsu",
      "minXp": 100,
      "energy": 35,
      "hit": 100,
      "power": 10,
      "distances": [
        0,
        1
      ],
      "area": "head",
      "clan": null,
      "nature": "wind",
      "effect": "withdraw"
    },
    {
      "id": "wind-push",
      "name": "风遁突风",
      "desc": "背后起一阵急风，人跟着风贴到对手面前。",
      "skill": "ninjutsu",
      "minXp": 250,
      "energy": 48,
      "hit": 200,
      "power": 20,
      "distances": [
        1,
        2
      ],
      "area": "torso",
      "clan": null,
      "nature": "wind",
      "effect": "close"
    },
    {
      "id": "wind-ring",
      "name": "风遁回风阵",
      "desc": "风绕身成圈，来招被带偏，近身的人被割伤。",
      "skill": "ninjutsu",
      "minXp": 900,
      "energy": 76,
      "hit": 100,
      "power": 58,
      "distances": [
        0,
        1
      ],
      "area": "torso",
      "clan": null,
      "nature": "wind",
      "effect": "guard"
    }
  ],
  "creatures": [
    {
      "id": "frost-deer",
      "name": "霜蹄鹿",
      "desc": "踩过的蹄印里结着冰，暑天也化得很慢。",
      "provinces": [
        "p4",
        "p5"
      ],
      "might": 5400
    },
    {
      "id": "lantern-ox",
      "name": "灯角牛",
      "desc": "两只角尖各亮着一点火，夜里远看像有人提灯赶路。",
      "provinces": [
        "p1",
        "p5",
        "p7"
      ],
      "might": 5200
    },
    {
      "id": "mist-parasol",
      "name": "雾伞",
      "desc": "像一顶浮在雾里的旧伞，伞下总在滴水。",
      "provinces": [
        "p7",
        "p8"
      ],
      "might": 4600
    },
    {
      "id": "paper-moth",
      "name": "纸翅蛾",
      "desc": "翅上像写过小字，夜里贴着窗纸不走。",
      "provinces": [
        "p2",
        "p3",
        "p5"
      ],
      "might": 4200
    },
    {
      "id": "sand-tongue",
      "name": "沙舌",
      "desc": "沙面上拖着一道细痕，专绕着落单的行人。",
      "provinces": [
        "p6"
      ],
      "might": 5800
    },
    {
      "id": "tile-turtle",
      "name": "瓦背鼋",
      "desc": "背甲叠着旧瓦，伏下来像半间塌屋。",
      "provinces": [
        "p2",
        "p7"
      ],
      "might": 6200
    }
  ],
  "sites": [
    {
      "id": "bamboo-hollow",
      "name": "竹根洞",
      "desc": "竹林里陷着一口洞，四围的竹子都朝外歪。",
      "provinces": [
        "p5",
        "p1"
      ],
      "ward": 3200,
      "held": {
        "name": "无孔笛",
        "desc": "吹不出声，远处的鸟却停了叫。",
        "capability": "binding"
      },
      "relic": {
        "name": "空心杖",
        "desc": "敲在地上像敲在门上。",
        "capability": "warding"
      },
      "realm": {
        "name": "节中界",
        "desc": "四面是青色的圆壁，说话只听得见后半句。",
        "relic": {
          "name": "节里米",
          "desc": "一粒米煮出半碗饭。",
          "capability": "sustaining"
        }
      }
    },
    {
      "id": "beached-boat",
      "name": "搁滩船",
      "desc": "半截旧船插在滩上，缆绳还系得好好的。",
      "provinces": [
        "p2",
        "p8"
      ],
      "ward": 3600,
      "held": {
        "name": "死结缆",
        "desc": "谁也解不开，泡水反而更松。",
        "capability": "binding"
      },
      "relic": {
        "name": "短橹",
        "desc": "划在地上也留下水痕。",
        "capability": "sustaining"
      },
      "realm": {
        "name": "浅滩界",
        "desc": "水只没过脚踝，远处的船总也靠不了岸。",
        "relic": {
          "name": "不沉瓢",
          "desc": "装满石头照样浮着。",
          "capability": "warding"
        }
      }
    },
    {
      "id": "eaves-shrine",
      "name": "倒檐祠",
      "desc": "屋檐朝下长进土里，门槛要抬头才看得见。",
      "provinces": [
        "p3",
        "p5"
      ],
      "ward": 4200,
      "held": {
        "name": "空香炉",
        "desc": "没有香，灰却一天比一天满。",
        "capability": "warding"
      },
      "relic": null,
      "realm": {
        "name": "檐下界",
        "desc": "雨从地上往屋檐里落，脚步声总比人先到。",
        "relic": {
          "name": "旧门闩",
          "desc": "插在哪里，哪里就像有一扇门。",
          "capability": "sealing"
        }
      }
    },
    {
      "id": "empty-stage",
      "name": "荒戏台",
      "desc": "台上旧帘还挂着，风一掀像有人要出场。",
      "provinces": [
        "p1",
        "p2",
        "p3"
      ],
      "ward": 4400,
      "held": {
        "name": "缺角面",
        "desc": "戴上去能听见台下的咳嗽。",
        "capability": "insight"
      },
      "relic": null,
      "realm": {
        "name": "幕后界",
        "desc": "灯笼一排排点着，台前的掌声隔着布传来。",
        "relic": {
          "name": "收场锣",
          "desc": "敲一下，周围的人都忘了正要说的话。",
          "capability": "sealing"
        }
      }
    },
    {
      "id": "sand-granary",
      "name": "沙下仓",
      "desc": "沙丘塌出一道仓门，里面偶尔响一声量斗。",
      "provinces": [
        "p6",
        "p3"
      ],
      "ward": 5200,
      "held": {
        "name": "旧量斗",
        "desc": "量什么都差一勺。",
        "capability": "insight"
      },
      "relic": {
        "name": "半截钥",
        "desc": "插不进任何锁，却总是温的。",
        "capability": "sealing"
      },
      "realm": {
        "name": "积沙界",
        "desc": "沙从头顶细细落下，脚印很快就满了。",
        "relic": null
      }
    },
    {
      "id": "snow-cellar",
      "name": "雪下门",
      "desc": "积雪里露出一扇木门，门缝往外冒热气。",
      "provinces": [
        "p4",
        "p5"
      ],
      "ward": 4800,
      "held": {
        "name": "不灭炭",
        "desc": "压在灰里，隔年拨开还是红的。",
        "capability": "sustaining"
      },
      "relic": null,
      "realm": {
        "name": "长冬界",
        "desc": "炉火一直烧着，添柴的人从来不见。",
        "relic": {
          "name": "记日绳",
          "desc": "结的数目总比过去的日子多一个。",
          "capability": "insight"
        }
      }
    }
  ],
  "institutions": [
    {
      "id": "bath-house",
      "name": "汤屋",
      "desc": "竹管把山里的热水引到村口，门帘总是湿的。",
      "posts": [
        "汤主"
      ],
      "career": "healer",
      "food": 10,
      "materials": 3,
      "upkeep": 1,
      "needs": "k-hot-pipe",
      "gives": {
        "vigor": 40,
        "calm": 20
      }
    },
    {
      "id": "bone-hall",
      "name": "正骨馆",
      "desc": "地上铺着草席，梁上吊着拉腿用的绳子，叫声传得很远。",
      "posts": [
        "正骨师"
      ],
      "career": "healer",
      "food": 8,
      "materials": 3,
      "upkeep": 1,
      "needs": null,
      "gives": {
        "mend": 40
      }
    },
    {
      "id": "copy-room",
      "name": "抄书房",
      "desc": "几张矮桌挨着窗，抄书人把学院要用的旧卷一页页誊清。",
      "posts": [
        "抄书头"
      ],
      "career": "researcher",
      "food": 11,
      "materials": 3,
      "upkeep": 2,
      "needs": null,
      "gives": {
        "study": 3
      }
    },
    {
      "id": "herb-smoke",
      "name": "熏房",
      "desc": "村口一间小屋终日冒着药草烟，进出村子的人都要在里面站一会儿。",
      "posts": [
        "熏药人"
      ],
      "career": "healer",
      "food": 9,
      "materials": 3,
      "upkeep": 1,
      "needs": null,
      "gives": {
        "ward": 50
      }
    },
    {
      "id": "night-watch",
      "name": "更楼",
      "desc": "一座木楼立在村口，每更敲一下，听见的人翻个身接着睡。",
      "posts": [
        "更夫"
      ],
      "career": "warrior",
      "food": 8,
      "materials": 2,
      "upkeep": 1,
      "needs": null,
      "gives": {
        "guard": 3,
        "calm": 20
      }
    },
    {
      "id": "tea-shed",
      "name": "茶棚",
      "desc": "大槐树下搭了个棚子，歇脚的人喝着喝着就聊到了天黑。",
      "posts": [
        "茶娘"
      ],
      "career": "teacher",
      "food": 8,
      "materials": 2,
      "upkeep": 1,
      "needs": null,
      "gives": {
        "bond": 150
      }
    }
  ],
  "knowledge": [
    {
      "id": "burnt-soil",
      "name": "焙土",
      "desc": "冬天把田里的土堆起来烧过，开春再撒回去，虫子就少了。",
      "needs": [
        "k01"
      ],
      "points": 40,
      "materials": 1,
      "helps": {
        "at": "granary",
        "gives": {
          "food": 1
        }
      }
    },
    {
      "id": "clean-well",
      "name": "净井",
      "desc": "井口砌高一圈，井底铺炭和细沙，每年开春淘一次。",
      "needs": [
        "k01"
      ],
      "points": 40,
      "materials": 1,
      "helps": {
        "at": "granary",
        "gives": {
          "ward": 30
        }
      }
    },
    {
      "id": "harvest-song",
      "name": "秋社歌",
      "desc": "收完稻子全村围着仓前唱一夜，接不上词的要罚一碗酒。",
      "needs": [
        "k03"
      ],
      "points": 40,
      "materials": 1,
      "helps": {
        "at": "granary",
        "gives": {
          "bond": 100
        }
      }
    },
    {
      "id": "hot-pipe",
      "name": "引汤",
      "desc": "竹节打通，外面裹三层稻草，热水走三里地还烫手。",
      "needs": [
        "k05"
      ],
      "points": 36,
      "materials": 2,
      "helps": null
    },
    {
      "id": "index-slips",
      "name": "题签",
      "desc": "每卷书脊上系一条写了字的竹片，找书不用再一卷卷打开。",
      "needs": [
        "k05"
      ],
      "points": 48,
      "materials": 1,
      "helps": {
        "at": "academy",
        "gives": {
          "study": 2
        }
      }
    },
    {
      "id": "splint",
      "name": "夹板",
      "desc": "两片削平的竹子垫上旧布，捆得不松不紧，骨头就长得直。",
      "needs": [
        "k02"
      ],
      "points": 40,
      "materials": 1,
      "helps": {
        "at": "workshop",
        "gives": {
          "mend": 20
        }
      }
    }
  ],
  "places": [
    {
      "id": "bald-ridge",
      "name": "秃岭",
      "desc": "山上的树砍光了，只剩一地树桩，下雨时整面坡往下淌泥。",
      "terrain": "荒山",
      "roads": [
        {
          "to": "p1",
          "months": 2
        },
        {
          "to": "p4",
          "months": 2
        }
      ],
      "town": null
    },
    {
      "id": "reed-isle",
      "name": "苇洲",
      "desc": "江心一片沙洲，芦苇高过人头，涨水时只剩屋顶。",
      "terrain": "沙洲",
      "roads": [
        {
          "to": "p2",
          "months": 1
        },
        {
          "to": "p8",
          "months": 3
        }
      ],
      "town": {
        "name": "苇洲渡",
        "nation": "own",
        "clan": "c-reed",
        "food": 36,
        "materials": 10,
        "foodMade": 9,
        "foodUsed": 7,
        "materialsMade": 3,
        "materialsUsed": 3
      }
    }
  ],
  "clans": [
    {
      "id": "reed",
      "name": "苇原氏",
      "desc": "撑船为生，小孩先会游水，后会走路。",
      "home": "s-reed-isle",
      "bloodline": {
        "name": "潮息",
        "desc": "能在水下闭气一炷香。训练幻术时经验多一成。",
        "skill": "genjutsu"
      },
      "art": {
        "name": "没篙",
        "desc": "竹篙没进水里，再从对手脚边冒出来。",
        "skill": "taijutsu",
        "minXp": 400,
        "energy": 50,
        "hit": 200,
        "power": 35,
        "distances": [
          1
        ],
        "area": "leg"
      }
    }
  ],
  "pacts": [
    {
      "id": "night-bowl",
      "name": "守夜约",
      "desc": "入夜前把一碗热饭放在村口的石头上，天亮时碗空了，那一夜就没有东西进过村。",
      "patron": "creature",
      "with": null,
      "resource": "food",
      "tithe": 2,
      "term": 18,
      "power": 200,
      "gives": {
        "guard": 4
      }
    }
  ],
  "paths": [
    {
      "id": "unmelted-snow",
      "name": "不化雪",
      "desc": "雪落在肩上不化，赤脚走过冰河，脚趾也不红。",
      "asks": [
        {
          "holds": "warding"
        },
        {
          "skill": {
            "skill": "taijutsu",
            "xp": 600
          }
        }
      ],
      "grants": {
        "power": 300,
        "vigor": 40
      },
      "prime": 84
    }
  ]
};
