// 由 npm run content 从 content/ 生成，不要手改。
import type { Additions } from '../engine/additions';

export const ADDITION_DATA: Additions = {
  "techniques": [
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
      "clan": null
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
