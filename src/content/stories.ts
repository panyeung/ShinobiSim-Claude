// 由 npm run content 从 content/ 生成，不要手改。
import type { StoryDef } from '../engine/story';

export const STORY_DATA: readonly StoryDef[] = [
  {
    "id": "borrowed-blade",
    "title": "借出去的刀",
    "opening": {
      "from": 216,
      "to": 660,
      "chance": 300
    },
    "roles": {
      "friend": {
        "cast": "friend",
        "gone": "relic"
      }
    },
    "first": "knock",
    "steps": {
      "knock": {
        "kind": "choice",
        "text": "{friend}深夜来敲门，想借你的刀，天亮以前就要。问起用处，只说不方便讲。",
        "months": 2,
        "late": {
          "past": "{friend}在门外站了很久，{me}没有应声。",
          "effects": {
            "theirs": {
              "trust": -400
            }
          },
          "next": "cold"
        },
        "options": [
          {
            "id": "lend",
            "label": "把刀递过去",
            "past": "{friend}深夜来借刀，{me}什么也没有问，把刀递了过去。",
            "effects": {
              "temper": {
                "loyalty": 150
              },
              "theirs": {
                "trust": 800,
                "obligation": 1000
              }
            },
            "next": "away"
          },
          {
            "id": "ask",
            "label": "不说清楚就不借",
            "past": "{friend}深夜来借刀，{me}要对方先把话说清楚。",
            "effects": {
              "theirs": {
                "trust": -200
              }
            },
            "next": "reason"
          },
          {
            "id": "refuse",
            "label": "说刀不在手边",
            "past": "{friend}深夜来借刀，{me}说刀不在手边。",
            "effects": {
              "theirs": {
                "trust": -600,
                "affection": -300
              },
              "stress": 60
            },
            "next": "cold"
          }
        ]
      },
      "reason": {
        "kind": "choice",
        "text": "{friend}低着头说，旧日的债主扣下了自己的徒弟，天一亮就要带走。去要人的话，多半说不通道理。",
        "months": 2,
        "options": [
          {
            "id": "together",
            "label": "提上刀，一起去",
            "past": "{me}提上刀，和{friend}一起出了门。",
            "effects": {
              "theirs": {
                "trust": 1000,
                "affection": 600
              }
            },
            "next": "bridge"
          },
          {
            "id": "lend",
            "label": "把刀借出去，自己留下",
            "past": "{me}听完缘由，把刀借给了{friend}，自己留在屋里。",
            "effects": {
              "theirs": {
                "obligation": 600
              },
              "stress": 60
            },
            "next": "away"
          },
          {
            "id": "coins",
            "label": "拿出两枚钱，劝对方去赎人",
            "past": "{me}拿出两枚钱，劝{friend}先去把人赎回来。",
            "effects": {
              "temper": {
                "caution": 150
              },
              "theirs": {
                "trust": 600,
                "obligation": 800
              },
              "coins": {
                "with": "other",
                "pay": 2
              }
            },
            "next": "ransom"
          }
        ]
      },
      "bridge": {
        "kind": "test",
        "text": "三个人守在桥头，徒弟被绑在桥栏上。河水很响，天快亮了。",
        "months": 2,
        "late": {
          "past": "{me}到了桥头，终究没有动手。天亮以后，人被带走了。",
          "effects": {
            "theirs": {
              "trust": -600
            },
            "stress": 100
          },
          "next": "cold"
        },
        "label": "从桥下摸过去",
        "use": "agi",
        "hard": "fair",
        "pass": {
          "past": "{me}和{friend}从桥下摸过去，趁着水声割断绳子，把人带了出来。",
          "effects": {
            "theirs": {
              "affection": 800,
              "obligation": 1000
            },
            "xp": {
              "skill": "taijutsu",
              "amount": 40
            }
          },
          "next": "years"
        },
        "fail": {
          "past": "{me}在桥下踩翻了石头，和{friend}一起挨了一顿打，才把人抢出来。",
          "effects": {
            "theirs": {
              "affection": 1000,
              "obligation": 1200
            },
            "hurt": 200
          },
          "next": "years"
        }
      },
      "away": {
        "kind": "wait",
        "text": "刀架空着。外面有什么动静，你都会先往那边看一眼。",
        "months": 1,
        "then": {
          "past": "{friend}把刀还给了{me}，刀刃上多了一道缺口。",
          "next": "notch"
        }
      },
      "notch": {
        "kind": "choice",
        "text": "缺口磨不平。几天以后有人上门打听：桥头伤了人，那一夜，你的刀在哪里？",
        "options": [
          {
            "id": "shield",
            "label": "说刀一直在自己手里",
            "past": "有人来查桥头伤人的事，{me}说那一夜刀一直在自己手里。",
            "effects": {
              "temper": {
                "loyalty": 250
              },
              "renown": -30,
              "theirs": {
                "trust": 1000,
                "affection": 800,
                "obligation": 1500
              }
            },
            "next": "years"
          },
          {
            "id": "tell",
            "label": "说借给了{friend}",
            "past": "有人来查桥头伤人的事，{me}说那一夜刀借给了{friend}。",
            "effects": {
              "renown": 15,
              "theirs": {
                "trust": -900,
                "affection": -900,
                "rivalry": 800
              },
              "stress": 80
            },
            "next": "exile"
          },
          {
            "id": "silent",
            "label": "什么也不说，关上门",
            "past": "有人来查桥头伤人的事，{me}一句话也没有说，关上了门。",
            "effects": {
              "renown": -10,
              "stress": 60
            },
            "next": "years"
          }
        ]
      },
      "exile": {
        "kind": "wait",
        "text": "{friend}赔光了家当，和你在路上遇见时，会先一步走到对面去。",
        "months": 14,
        "then": {
          "past": "过了一年多，{friend}登门来找{me}，手里拿着两把木刀。",
          "next": "wooden"
        }
      },
      "wooden": {
        "kind": "fight",
        "text": "{friend}把一把木刀放在你脚边，说打一场，打完就算清了。",
        "months": 8,
        "late": {
          "past": "木刀在{me}门口放了几个月，后来不见了。",
          "effects": {
            "stress": 80
          },
          "next": "apart"
        },
        "role": "friend",
        "mode": "sparring",
        "win": {
          "past": "{me}用木刀赢了{friend}。对方坐在地上，忽然笑了出来。",
          "effects": {
            "theirs": {
              "rivalry": -1500,
              "affection": 800,
              "trust": 600
            }
          },
          "next": "even"
        },
        "lose": {
          "past": "{me}被{friend}的木刀打倒在地。对方看了一会儿，伸手来扶。",
          "effects": {
            "theirs": {
              "rivalry": -2000,
              "affection": 1000,
              "trust": 800
            }
          },
          "next": "even"
        },
        "draw": {
          "past": "{me}和{friend}打到谁也抬不起手，木刀断了一把。",
          "effects": {
            "theirs": {
              "rivalry": -1800,
              "affection": 1000,
              "trust": 800
            }
          },
          "next": "even"
        }
      },
      "ransom": {
        "kind": "wait",
        "text": "徒弟赎回来了。{friend}开始替人搬货，说要一枚一枚地还你。",
        "months": 6,
        "then": {
          "past": "{friend}把钱还给了{me}，用旧布包着。",
          "effects": {
            "coins": {
              "with": "other",
              "pay": -2
            }
          },
          "next": "cloth"
        }
      },
      "years": {
        "kind": "wait",
        "text": "那一夜的事，你和{friend}谁也没有再提。",
        "months": 18,
        "then": {
          "past": "{friend}的徒弟出了师，头一件自己打的东西送到了{me}门上。",
          "next": "gift"
        }
      },
      "gift": {
        "kind": "choice",
        "text": "布里包着一把新刀，尺寸和你那把一样。{friend}站在院外，没有进来。",
        "options": [
          {
            "id": "swap",
            "label": "收下，把旧刀送给{friend}",
            "past": "{me}收下新刀，把有缺口的旧刀送给了{friend}。",
            "effects": {
              "mine": {
                "affection": 800,
                "trust": 800
              },
              "theirs": {
                "affection": 1000,
                "trust": 1000
              }
            },
            "next": "brothers"
          },
          {
            "id": "keep",
            "label": "退回去，说旧刀还能用",
            "past": "{me}把新刀退了回去，说旧刀还能用。",
            "effects": {
              "temper": {
                "ambition": -200
              },
              "theirs": {
                "obligation": 500
              }
            },
            "next": "old"
          }
        ]
      },
      "brothers": {
        "kind": "end",
        "title": "两把刀",
        "text": "{me}与{friend}各自挂着对方的一把刀，桥头那一夜的事从此不必再说。",
        "effects": {
          "renown": 10,
          "stress": -120
        },
        "epilogue": "两把刀都很少出鞘。"
      },
      "old": {
        "kind": "end",
        "title": "旧刀",
        "text": "{me}一直用着那把有缺口的刀，有人问起，只说是年轻时不小心。",
        "effects": {
          "stress": -60
        }
      },
      "even": {
        "kind": "end",
        "title": "清了",
        "text": "{me}与{friend}用木刀打了一场，把借刀的旧账算清了。",
        "effects": {
          "stress": -100
        }
      },
      "apart": {
        "kind": "end",
        "title": "对面的路",
        "text": "{me}说出了借刀的人，与{friend}从此各走路的一边。",
        "effects": {
          "theirs": {
            "affection": -500
          }
        }
      },
      "cloth": {
        "kind": "end",
        "title": "旧布",
        "text": "{me}用两枚钱替{friend}了结了一桩旧债，刀始终没有出门。",
        "effects": {
          "theirs": {
            "trust": 600
          },
          "stress": -60
        }
      },
      "cold": {
        "kind": "end",
        "title": "空出来的位子",
        "text": "{me}没有帮上那一夜的{friend}。后来常坐的那张桌子，对面总是空着。",
        "effects": {
          "theirs": {
            "affection": -600
          }
        }
      },
      "relic": {
        "kind": "end",
        "title": "缺了一个人",
        "text": "{friend}走了，那一夜借刀的缘由，从此只剩{me}还记得。",
        "effects": {
          "stress": 80
        }
      }
    }
  },
  {
    "id": "buried-jar",
    "title": "埋下的酒",
    "opening": {
      "from": 216,
      "to": 540,
      "when": {
        "season": {
          "from": 9,
          "to": 11
        }
      },
      "chance": 300
    },
    "roles": {
      "guest": {
        "cast": "neighbour",
        "gone": "alone"
      }
    },
    "heir": true,
    "first": "bury",
    "steps": {
      "bury": {
        "kind": "choice",
        "text": "新酿的酒剩下最后一坛。{guest}路过，帮你在院角挖了坑，两人在封泥上各按了一个手印。约在哪一年开？",
        "options": [
          {
            "id": "three",
            "label": "三年",
            "past": "{me}与{guest}在院角埋下一坛酒，约好三年后开封。",
            "effects": {
              "theirs": {
                "affection": 300,
                "trust": 200
              }
            },
            "next": "short"
          },
          {
            "id": "ten",
            "label": "十年",
            "past": "{me}与{guest}在院角埋下一坛酒，约好十年后开封。",
            "effects": {
              "theirs": {
                "affection": 500,
                "trust": 300
              }
            },
            "next": "long"
          },
          {
            "id": "now",
            "label": "不等了，今晚就喝掉",
            "past": "{me}与{guest}没有等，当晚就把酒喝完了。",
            "effects": {
              "mine": {
                "affection": 400
              },
              "theirs": {
                "affection": 600
              },
              "stress": -120
            },
            "next": "tonight"
          }
        ]
      },
      "short": {
        "kind": "wait",
        "text": "院角的土慢慢平了，长出一小片草。",
        "months": 36,
        "then": {
          "past": "三年到了，{me}挖开院角，封泥上的两个手印还在。",
          "next": "seal"
        }
      },
      "long": {
        "kind": "wait",
        "text": "院角长起一棵小树，根大概已经抱住了坛子。",
        "months": 120,
        "then": {
          "past": "十年到了，{me}挖开院角，树根把酒坛抱得很紧，两个手印还在。",
          "effects": {
            "stress": -40
          },
          "next": "seal"
        }
      },
      "seal": {
        "kind": "choice",
        "text": "酒坛擦干净了，摆在桌上。封泥上一大一小两个手印，另一个是{guest}的。",
        "options": [
          {
            "id": "seek",
            "label": "带上酒去找{guest}",
            "past": "{me}抱着酒坛，出门去找{guest}。",
            "next": "visit"
          },
          {
            "id": "sell",
            "label": "卖给镇上的酒肆",
            "past": "{me}把埋了多年的酒卖给了镇上的酒肆。",
            "effects": {
              "coins": {
                "with": "town",
                "pay": -3
              }
            },
            "next": "sold"
          },
          {
            "id": "rebury",
            "label": "再埋回去",
            "past": "{me}看了看两个手印，把酒坛又埋了回去。",
            "effects": {
              "temper": {
                "caution": 150
              }
            },
            "next": "under"
          }
        ]
      },
      "visit": {
        "kind": "travel",
        "text": "要当面开这坛酒，得先找到{guest}。",
        "months": 12,
        "late": {
          "past": "{me}抱着酒坛走了几趟，总没有遇上{guest}。",
          "next": "under"
        },
        "to": "{guest}",
        "arrive": {
          "past": "{me}把酒坛放在{guest}面前。对方看着封泥，过了一会儿才认出自己的手印。",
          "effects": {
            "theirs": {
              "affection": 800,
              "trust": 500
            }
          },
          "next": "cup"
        }
      },
      "cup": {
        "kind": "choice",
        "text": "酒倒出来只剩半坛，颜色很深。{guest}端起碗，问你这些年过得怎么样。",
        "options": [
          {
            "id": "well",
            "label": "说都好",
            "past": "{guest}问起这些年，{me}说都好。",
            "effects": {
              "stress": -60
            },
            "next": "drunk"
          },
          {
            "id": "all",
            "label": "从头说起",
            "past": "{guest}问起这些年，{me}从头说起，说到了天亮。",
            "effects": {
              "mine": {
                "trust": 800,
                "affection": 800
              },
              "theirs": {
                "trust": 800,
                "affection": 800
              },
              "stress": -200
            },
            "next": "drunk"
          }
        ]
      },
      "alone": {
        "kind": "choice",
        "text": "{guest}过世的消息传来，那坛酒的封泥上，还留着两个人的手印。",
        "options": [
          {
            "id": "pour",
            "label": "开坛，在坟前倒一半",
            "past": "{me}抱着那坛酒，在{guest}坟前倒了一半，自己喝了一半。",
            "effects": {
              "temper": {
                "empathy": 200
              },
              "stress": -80
            },
            "next": "half"
          },
          {
            "id": "leave",
            "label": "让它一直埋着",
            "past": "{me}没有动那坛酒。",
            "effects": {
              "stress": 60
            },
            "next": "under"
          }
        ]
      },
      "tonight": {
        "kind": "end",
        "title": "当晚",
        "text": "{me}与{guest}在院里喝光了最后一坛酒，第二天谁也想不起说过什么。"
      },
      "sold": {
        "kind": "end",
        "title": "三枚钱",
        "text": "{me}卖掉了与{guest}一起埋下的酒，封泥上的手印也跟着去了酒肆。",
        "effects": {
          "stress": 40
        }
      },
      "under": {
        "kind": "end",
        "title": "还在土里",
        "text": "{me}与{guest}埋下的那坛酒，至今还在院角的土里。",
        "epilogue": "后来住进这院子的人，都听说过它，谁也没有去挖。"
      },
      "drunk": {
        "kind": "end",
        "title": "半坛酒",
        "text": "{me}与{guest}喝完了埋下多年的酒，空坛子留着养了一枝花。",
        "effects": {
          "renown": 5
        }
      },
      "half": {
        "kind": "end",
        "title": "一人一半",
        "text": "{me}把与{guest}一起埋下的酒，分了一半给坟前的土。",
        "effects": {
          "stress": -40
        }
      }
    }
  },
  {
    "id": "late-letter",
    "title": "迟到的信",
    "opening": {
      "from": 192,
      "to": 720,
      "when": {
        "not": {
          "in_province": {
            "province": "p4"
          }
        }
      },
      "chance": 300
    },
    "roles": {},
    "first": "find",
    "steps": {
      "find": {
        "kind": "choice",
        "text": "旧货摊上买来的皮囊，夹层里缝着一封信。封口完好，上面写着送往霜岭，落款是三十年前的冬天。",
        "options": [
          {
            "id": "carry",
            "label": "替写信的人送到",
            "past": "{me}在旧皮囊里发现一封三十年前的信，决定替人送到。",
            "effects": {
              "temper": {
                "loyalty": 150
              }
            },
            "next": "road"
          },
          {
            "id": "open",
            "label": "拆开看看",
            "past": "{me}拆开了旧皮囊里那封不属于自己的信。",
            "effects": {
              "temper": {
                "curiosity": 150
              }
            },
            "next": "read"
          },
          {
            "id": "sew",
            "label": "缝回去，当没看见",
            "past": "{me}把一封旧信缝回了皮囊的夹层。",
            "effects": {
              "stress": 40
            },
            "next": "hang"
          }
        ]
      },
      "read": {
        "kind": "choice",
        "text": "信上只有四个字：不必等我。墨迹在最后一笔洇开，像是停了很久。",
        "options": [
          {
            "id": "carry",
            "label": "重新封好，送去霜岭",
            "past": "{me}重新封好那封信，往霜岭去。",
            "next": "road"
          },
          {
            "id": "burn",
            "label": "就着灯火烧掉",
            "past": "{me}把读过的信凑近了灯火。",
            "effects": {
              "stress": -40
            },
            "next": "burnt"
          }
        ]
      },
      "hang": {
        "kind": "wait",
        "text": "皮囊挂在门后。每次出门，手都会碰到夹层里那一点硬的地方。",
        "months": 7,
        "then": {
          "past": "皮囊开了线，那封旧信自己掉了出来，落在{me}脚边。",
          "next": "again"
        }
      },
      "again": {
        "kind": "choice",
        "text": "信封上的字被汗水洇掉了一半，再过一年，恐怕连地名也认不出了。",
        "options": [
          {
            "id": "carry",
            "label": "趁还认得，送到霜岭去",
            "past": "{me}捡起掉出来的旧信，决定送到霜岭去。",
            "next": "road"
          },
          {
            "id": "chest",
            "label": "压到箱底",
            "past": "{me}捡起掉出来的旧信，压到了箱底。",
            "effects": {
              "stress": 40
            },
            "next": "sewn"
          }
        ]
      },
      "road": {
        "kind": "travel",
        "text": "信要送到{place}。三十年过去，不知道那户人家还在不在。",
        "months": 18,
        "late": {
          "past": "{me}始终没有动身，那封信一直压在箱底。",
          "next": "sewn"
        },
        "to": "p4",
        "arrive": {
          "past": "{me}带着旧信走进{place}，逢人便问收信人的名字。",
          "next": "ask"
        }
      },
      "ask": {
        "kind": "test",
        "text": "没有人记得这个名字。主事的屋里堆着雪灾以前的旧户册，虫蛀了一半，字迹也淡了。",
        "label": "一页一页地找",
        "use": "foc",
        "hard": "fair",
        "pass": {
          "past": "{me}在虫蛀的旧户册里找到了收信人的名字。",
          "effects": {
            "xp": {
              "skill": "scholarship",
              "amount": 30
            }
          },
          "next": "lamp"
        },
        "fail": {
          "past": "{me}翻完了{place}的旧户册，没有找到收信人。",
          "effects": {
            "stress": 40
          },
          "next": "snow"
        }
      },
      "snow": {
        "kind": "choice",
        "text": "天气转坏，再不走就要被雪封在山里。有个孩子说，山背后还有一户人家，要等雪化才上得去。",
        "options": [
          {
            "id": "stay",
            "label": "等雪化了再找",
            "past": "{me}决定等到雪化。",
            "effects": {
              "temper": {
                "loyalty": 100
              }
            },
            "next": "thaw"
          },
          {
            "id": "cairn",
            "label": "把信压在村口的石堆下",
            "past": "{me}把信压在{place}村口的石堆下，下了山。",
            "next": "stone"
          }
        ]
      },
      "thaw": {
        "kind": "wait",
        "text": "雪一层一层地落，山背后那点灯火有时看得见，有时看不见。",
        "months": 4,
        "then": {
          "past": "雪化了，{me}沿着露出来的石阶上了山。",
          "next": "lamp"
        }
      },
      "lamp": {
        "kind": "choice",
        "text": "收信的老人还在，眼睛已经看不见了。檐下点着一盏灯，说是给一个人留的。老人把信贴在胸口，请你念出来。信上只有四个字：不必等我。",
        "options": [
          {
            "id": "truth",
            "label": "照着念",
            "past": "{me}把信上的四个字照着念了。",
            "effects": {
              "temper": {
                "loyalty": 100
              },
              "stress": 80
            },
            "next": "dark"
          },
          {
            "id": "lie",
            "label": "念成：等我回来",
            "past": "{me}看着那四个字，念成了另外四个字：等我回来。",
            "effects": {
              "temper": {
                "empathy": 200
              },
              "stress": 120
            },
            "next": "winter"
          },
          {
            "id": "mute",
            "label": "说自己不识字",
            "past": "{me}说自己不识字，把信放在了老人手边。",
            "effects": {
              "temper": {
                "caution": 150
              },
              "stress": 60
            },
            "next": "unread"
          }
        ]
      },
      "winter": {
        "kind": "wait",
        "text": "老人托你带些灯油上山，说今年冬天要把灯点得亮一些。",
        "months": 10,
        "then": {
          "past": "{place}有人捎来口信，说山上的老人过世了。",
          "next": "lit"
        }
      },
      "sewn": {
        "kind": "end",
        "title": "没有寄出的信",
        "text": "那封写给霜岭的信留在{me}手里，再也没有送到。"
      },
      "burnt": {
        "kind": "end",
        "title": "灯下的灰",
        "text": "{me}烧掉了一封别人等了三十年的信，没有对谁提起。",
        "effects": {
          "stress": 60
        }
      },
      "stone": {
        "kind": "end",
        "title": "石堆下",
        "text": "{me}把一封三十年前的信留在霜岭的石堆下，等认得名字的人路过。",
        "effects": {
          "renown": 5
        }
      },
      "dark": {
        "kind": "end",
        "title": "灯灭了",
        "text": "听{me}念完迟到三十年的信，霜岭的老人坐了很久，起身吹灭了檐下的灯。",
        "effects": {
          "renown": 20,
          "stress": -60
        },
        "epilogue": "开春以后，有人看见老人搬到山下，和别人住在了一起。"
      },
      "lit": {
        "kind": "end",
        "title": "灯还亮着",
        "text": "霜岭的老人守着{me}念错的那封信过了最后一个冬天，走的时候檐下的灯还亮着。",
        "effects": {
          "renown": 10,
          "stress": 60
        },
        "epilogue": "那四个字究竟是什么，只有{me}知道。"
      },
      "unread": {
        "kind": "end",
        "title": "不识字的人",
        "text": "{me}把迟到三十年的信送到了霜岭，没有说出信上写了什么。",
        "effects": {
          "renown": 15
        },
        "epilogue": "听说后来凡有过路的人，老人都会请人进屋坐一坐，却再也没有请谁念信。"
      }
    }
  },
  {
    "id": "black-scale",
    "title": "黑市的秤",
    "opening": {
      "from": 216,
      "to": 600,
      "when": {
        "has_gear": {
          "gear": "weapon"
        }
      },
      "chance": 250
    },
    "roles": {},
    "first": "buyer",
    "steps": {
      "buyer": {
        "kind": "choice",
        "text": "巷子深处有人拦住你，问那件兵器卖不卖，出的价比铺子高出一截。秤杆上挂着一块湿布。",
        "options": [
          {
            "id": "sell",
            "label": "卖掉，拿钱走人",
            "past": "{me}把兵器交给巷子里的人，拿到了一把钱。",
            "effects": {
              "coins": {
                "with": "town",
                "pay": -2
              }
            },
            "next": "sold"
          },
          {
            "id": "ask",
            "label": "先问清是谁的货",
            "past": "{me}没有松手，先问那人这件东西是从哪里来的。",
            "next": "ask"
          },
          {
            "id": "walk",
            "label": "转身就走",
            "past": "{me}转身走出巷子，没有回头。",
            "effects": {
              "temper": {
                "caution": 100
              }
            },
            "next": "walk"
          }
        ]
      },
      "sold": {
        "kind": "wait",
        "text": "钱还没花完，{me}已经开始留意街上的人，看谁的目光会在自己身上停留。",
        "months": 4,
        "then": {
          "past": "两个月后，同一条巷子里有人认出{me}手里的那件兵器，说它是被偷来的。",
          "next": "stolen"
        }
      },
      "stolen": {
        "kind": "end",
        "title": "刀上的旧名",
        "text": "{me}在巷口被人拦下，那件兵器被按着旧主的名字认领走。{me}只能看着它被抬上车。",
        "effects": {
          "renown": -30,
          "stress": 120
        }
      },
      "ask": {
        "kind": "test",
        "text": "那人笑了笑，只把秤杆朝你这边转了转。秤底有一处磨痕，像是刻过什么又被刮掉。",
        "label": "看秤，不看人",
        "use": "foc",
        "hard": "hard",
        "pass": {
          "past": "{me}在秤杆底下看见一枚旧印，和城里一家棺木铺的印一样。{me}记下了它，没有说出口。",
          "effects": {
            "temper": {
              "curiosity": 150
            }
          },
          "next": "mark"
        },
        "fail": {
          "past": "{me}看了半天，只看见一块湿布和一杆旧秤。",
          "next": "sold"
        }
      },
      "mark": {
        "kind": "end",
        "title": "秤底的印",
        "text": "{me}把那枚印记在心里，转身离开巷子。湿布被风吹得贴在秤杆上，一动不动。",
        "effects": {
          "temper": {
            "caution": 100
          }
        },
        "epilogue": "很久以后，{me}在别处又见过那枚印，只是那一次，没有人再拦住{me}。"
      },
      "walk": {
        "kind": "end",
        "title": "没有回头的巷子",
        "text": "{me}走出巷子，身后那块湿布很快被风吹干了。兵器还在身上，压得肩膀有些沉。",
        "effects": {
          "stress": -20
        }
      }
    }
  },
  {
    "id": "border-stone",
    "title": "界石背面",
    "opening": {
      "from": 216,
      "to": 600,
      "when": {
        "in_province": {
          "province": "p1"
        }
      },
      "chance": 250
    },
    "roles": {},
    "first": "stone",
    "steps": {
      "stone": {
        "kind": "choice",
        "text": "路边的界石歪在草里，上面的字被雨水冲去了一半。背面刻着一行小字，像是后来有人补上的。",
        "options": [
          {
            "id": "read",
            "label": "蹲下来辨认",
            "past": "{me}蹲下来，把界石背面的小字一个个认了出来。",
            "effects": {
              "xp": {
                "skill": "administration",
                "amount": 30
              }
            },
            "next": "rule"
          },
          {
            "id": "push",
            "label": "扶正界石，继续赶路",
            "past": "{me}把歪倒的界石扶正，继续赶路。",
            "effects": {
              "temper": {
                "loyalty": 100
              }
            },
            "next": "road"
          }
        ]
      },
      "rule": {
        "kind": "test",
        "text": "小字写的是过界的规矩：带刀者要先报名，过了三日再归还。字迹被虫蛀，有一处缺了一笔。",
        "label": "对着旧的户册核对",
        "use": "administration",
        "hard": "fair",
        "pass": {
          "past": "{me}对着旧户册核对，弄清了过界报名的规矩。",
          "effects": {
            "xp": {
              "skill": "administration",
              "amount": 40
            }
          },
          "next": "road"
        },
        "fail": {
          "past": "{me}对不上那一笔，只好按自己的理解过了界。",
          "effects": {
            "stress": 40
          },
          "next": "road"
        }
      },
      "road": {
        "kind": "end",
        "title": "界石旁的路",
        "text": "{me}走过界石，脚下的路变得平整了一些。身后的界石立在草里，背面的字渐渐看不清了。",
        "epilogue": "很久以后，{me}过关卡时，仍会习惯性地先报上自己带了什么。"
      }
    }
  },
  {
    "id": "chunin-lamp",
    "title": "考场外的灯",
    "opening": {
      "from": 216,
      "to": 480,
      "when": {
        "all": [
          {
            "ninja_rank": {
              "op": "eq",
              "value": 1
            }
          },
          {
            "near_institution": {
              "institution": "academy"
            }
          }
        ]
      },
      "chance": 300
    },
    "roles": {},
    "first": "gate",
    "steps": {
      "gate": {
        "kind": "choice",
        "text": "考场门口的灯笼一盏一盏亮起来。一个考生蹲在门槛边，手里的题签被汗浸皱了，嘴里念念有词。",
        "options": [
          {
            "id": "lend",
            "label": "把自己的灯借给对方",
            "past": "{me}把自己的灯递给了门槛边的考生。",
            "effects": {
              "temper": {
                "empathy": 200
              }
            },
            "next": "lent"
          },
          {
            "id": "enter",
            "label": "装作没看见，走进去",
            "past": "{me}从那个考生身边绕过，走进了考场。",
            "effects": {
              "stress": 40
            },
            "next": "inside"
          },
          {
            "id": "ask",
            "label": "问对方哪一科没背下来",
            "past": "{me}蹲下来，问那个考生哪一科没背下来。",
            "next": "quiz"
          }
        ]
      },
      "lent": {
        "kind": "wait",
        "text": "一整夜，{me}在黑里把签条默了一遍又一遍。灯是借来的，油也是借来的。",
        "months": 4,
        "then": {
          "past": "放榜那天，墙下有人叫住{me}，把一盏旧灯还了回来。",
          "next": "returned"
        }
      },
      "returned": {
        "kind": "end",
        "title": "还回来的灯",
        "text": "{me}接过那盏旧灯，灯芯还是热的。送灯的人已经走远了，连名字也没有留下。",
        "effects": {
          "temper": {
            "empathy": 100
          },
          "stress": -40
        },
        "epilogue": "之后每逢出题，{me}总会先替人留一盏灯。"
      },
      "inside": {
        "kind": "test",
        "text": "考卷一页页翻过来，字句有些眼熟，又像是头一回见。",
        "label": "静下心，逐题作答",
        "use": "foc",
        "hard": "fair",
        "pass": {
          "past": "{me}一题一题作答，最后一页交卷时，心里很平静。",
          "effects": {
            "xp": {
              "skill": "scholarship",
              "amount": 60
            }
          },
          "next": "done"
        },
        "fail": {
          "past": "{me}盯着一道题，脑子里空了一片，笔在纸上停了很久。",
          "effects": {
            "stress": 120
          },
          "next": "blank"
        }
      },
      "quiz": {
        "kind": "test",
        "text": "那个考生把题签递过来，念错的地方和漏掉的字都藏在纸边上。",
        "label": "替对方从头念一遍",
        "use": "scholarship",
        "hard": "easy",
        "pass": {
          "past": "{me}把题签一条条念给那个考生听，对方跟着念，念到天亮。",
          "effects": {
            "temper": {
              "empathy": 150
            },
            "xp": {
              "skill": "scholarship",
              "amount": 40
            }
          },
          "next": "shared"
        },
        "fail": {
          "past": "{me}念错了一个字，那个考生却记了下来，又小声念了一遍。",
          "next": "inside"
        }
      },
      "done": {
        "kind": "end",
        "title": "考完这一场",
        "text": "{me}交卷出门，外面的天已经亮了。门口的灯笼一盏盏灭下去，没有人再回头看。",
        "effects": {
          "renown": 10
        }
      },
      "blank": {
        "kind": "end",
        "title": "考题的空",
        "text": "{me}的答卷上留下了几处空白，交上去的时候，手还在抖。",
        "effects": {
          "renown": -10,
          "stress": 60
        }
      },
      "shared": {
        "kind": "end",
        "title": "两个人的签",
        "text": "{me}和那个考生并排坐着，把签条一条条对完。纸上的汗渍慢慢干了，字迹却留了下来。",
        "epilogue": "放榜时，那个人的名字排在{me}前面一行。"
      }
    }
  },
  {
    "id": "clan-table",
    "title": "族里的饭桌",
    "opening": {
      "from": 216,
      "to": 600,
      "when": {
        "has_child": {}
      },
      "chance": 250
    },
    "roles": {},
    "first": "table",
    "steps": {
      "table": {
        "kind": "choice",
        "text": "族里的人在院子里摆开饭桌，年长的人让出上位，孩子们挤在角落里抢最后一块饼。",
        "options": [
          {
            "id": "share",
            "label": "把自己的饼分给孩子",
            "past": "{me}把自己的饼掰开，分给了角落里的孩子。",
            "effects": {
              "temper": {
                "empathy": 150
              }
            },
            "next": "talk"
          },
          {
            "id": "sit",
            "label": "坐到上位，听族里说话",
            "past": "{me}坐到了上位，听族里的人说起旧年的事。",
            "effects": {
              "renown": 10
            },
            "next": "talk"
          }
        ]
      },
      "talk": {
        "kind": "wait",
        "text": "饭后，族里的人围着火堆说起谁家的田要重新分界，谁家的子弟要外出学艺。",
        "months": 3,
        "then": {
          "past": "分界的事没有说定，族里的人约好明年再议。",
          "next": "again"
        }
      },
      "again": {
        "kind": "end",
        "title": "明年再议",
        "text": "饭桌收了又摆。族里的话一年一年地说，田界的事一年一年地拖。{me}记得那晚的饼，已经没有人再提。",
        "epilogue": "孩子们长大以后，有的留在族里，有的出去做了别人的弟子。"
      }
    }
  },
  {
    "id": "clinic-night",
    "title": "夜里的诊所",
    "opening": {
      "from": 216,
      "to": 720,
      "chance": 250
    },
    "roles": {
      "patient": {
        "cast": "fallen",
        "gone": "lost"
      }
    },
    "first": "door",
    "steps": {
      "door": {
        "kind": "choice",
        "text": "深夜有人敲诊所的门，门外的人靠着门框，手按着肋下，嘴唇发白。",
        "options": [
          {
            "id": "open",
            "label": "开门让人进来",
            "past": "{me}开门，把受伤的人扶进了诊所。",
            "effects": {
              "temper": {
                "empathy": 150
              }
            },
            "next": "treat"
          },
          {
            "id": "send",
            "label": "让对方去镇上的药铺",
            "past": "{me}隔着门告诉对方去镇上的药铺。",
            "effects": {
              "stress": 30
            },
            "next": "road"
          }
        ]
      },
      "treat": {
        "kind": "test",
        "text": "{patient}的伤口已经发黑，血却止不住。针和线都在桌上，灯油只剩下一点。",
        "label": "按住伤口，一针一针缝合",
        "use": "medicine",
        "hard": "fair",
        "pass": {
          "past": "{me}一针一针缝好了{patient}的伤口，天亮时血终于止住了。",
          "effects": {
            "xp": {
              "skill": "medicine",
              "amount": 60
            }
          },
          "next": "mend"
        },
        "fail": {
          "past": "伤口缝得不稳，{patient}烧了整整一夜，{me}守在床边没有合眼。",
          "effects": {
            "stress": 100
          },
          "next": "mend"
        }
      },
      "road": {
        "kind": "wait",
        "text": "门外的脚步声很快就远了，夜里再也没有人来敲门。",
        "months": 2,
        "then": {
          "past": "几天后，镇上的人说，有个受伤的生人没走到药铺，倒在了路边。",
          "next": "lost"
        }
      },
      "mend": {
        "kind": "end",
        "title": "天亮的针线",
        "text": "{patient}醒过来，看见{me}坐在床边打盹。诊所里的油灯已经熄了，窗外是亮的。",
        "effects": {
          "renown": 10
        }
      },
      "lost": {
        "kind": "end",
        "title": "路边的人",
        "text": "{me}没有再见到那个敲门的人。夜里诊所的门，有时还会被风吹得轻轻响一下。",
        "effects": {
          "stress": 60
        }
      }
    }
  },
  {
    "id": "forbidden-scroll",
    "title": "没有封口的卷",
    "opening": {
      "from": 216,
      "to": 600,
      "when": {
        "has_path": {
          "path": "forbidden"
        }
      },
      "chance": 250
    },
    "roles": {},
    "first": "find",
    "steps": {
      "find": {
        "kind": "choice",
        "text": "书架最底层的木匣没有封口，里面的卷轴边角已经卷起。第一页上画着一只手，手心里压着一个小小的火印。",
        "options": [
          {
            "id": "read",
            "label": "展开卷轴细看",
            "past": "{me}展开那卷没有封口的卷轴，一页一页看下去。",
            "effects": {
              "temper": {
                "curiosity": 200
              }
            },
            "next": "study"
          },
          {
            "id": "shut",
            "label": "合上木匣，放回原处",
            "past": "{me}把木匣合上，放回书架最底层。",
            "effects": {
              "temper": {
                "caution": 150
              }
            },
            "next": "keep"
          }
        ]
      },
      "study": {
        "kind": "test",
        "text": "卷里的字迹很密，每一行都要反复对照才能读懂。页角写着，要用心念，不能用手抄。",
        "label": "逐行默念，记在心里",
        "use": "foc",
        "hard": "hard",
        "pass": {
          "past": "{me}把卷中的字句逐行记在心里，合上卷轴时，手心发烫。",
          "effects": {
            "stress": 60
          },
          "next": "keep"
        },
        "fail": {
          "past": "{me}念到一半，眼前的字开始乱动，只好把卷轴推开。",
          "effects": {
            "stress": 100
          },
          "next": "keep"
        }
      },
      "keep": {
        "kind": "wait",
        "text": "木匣放在书案一角，每到夜里，{me}总觉得那只手的印子又热了一些。",
        "months": 4,
        "then": {
          "past": "一天清早，木匣不见了，只留下一张压在书案上的纸条。",
          "next": "note"
        }
      },
      "note": {
        "kind": "end",
        "title": "压在案上的纸条",
        "text": "纸条上只有一行字：该看的，你已经看过了。{me}把纸条收进怀里，没有再去找那只木匣。",
        "effects": {
          "stress": 40
        },
        "epilogue": "之后{me}再听到禁术的传闻，总会先想起那只手心里的火印。"
      }
    }
  },
  {
    "id": "mask-shelf",
    "title": "架上的面具",
    "opening": {
      "from": 240,
      "to": 600,
      "when": {
        "ninja_rank": {
          "op": "gte",
          "value": 2
        }
      },
      "chance": 250
    },
    "roles": {},
    "first": "shelf",
    "steps": {
      "shelf": {
        "kind": "choice",
        "text": "库房的木架上摆着一排面具，每一张都没有名字。最靠边的那张缺了一角，像是有人急着取走过。",
        "options": [
          {
            "id": "take",
            "label": "取下一张戴上",
            "past": "{me}取下一张面具，贴在脸上试了试。",
            "effects": {
              "temper": {
                "ambition": 100
              }
            },
            "next": "watch"
          },
          {
            "id": "leave",
            "label": "原样放回，什么也不拿",
            "past": "{me}把面具原样放回木架，转身离开库房。",
            "effects": {
              "temper": {
                "caution": 100
              }
            },
            "next": "quiet"
          }
        ]
      },
      "watch": {
        "kind": "test",
        "text": "面具戴上以后，外面的脚步声都变得清楚起来，连巷子尽头的低语也能听见。",
        "label": "听清低语，记下说话的人",
        "use": "foc",
        "hard": "hard",
        "pass": {
          "past": "{me}听清了巷尾的低语，把说话的人记在心里。",
          "effects": {
            "xp": {
              "skill": "genjutsu",
              "amount": 40
            }
          },
          "next": "quiet"
        },
        "fail": {
          "past": "低语在耳边乱成一片，{me}摘下面具时，额头全是冷汗。",
          "effects": {
            "stress": 60
          },
          "next": "quiet"
        }
      },
      "quiet": {
        "kind": "end",
        "title": "架上少了一张",
        "text": "{me}离开库房，木架上的面具少了一张，没有人问起它去了哪里。",
        "epilogue": "此后很长一段时间，{me}在街上遇见戴面具的人，总会多看一眼。"
      }
    }
  },
  {
    "id": "name-on-board",
    "title": "榜上的名字",
    "opening": {
      "from": 240,
      "to": 720,
      "when": {
        "renown": {
          "op": "gte",
          "value": 100
        }
      },
      "chance": 250
    },
    "roles": {},
    "first": "board",
    "steps": {
      "board": {
        "kind": "choice",
        "text": "镇口的告示墙上新贴了一张榜，有人指着上面的名字念出声。念到一半，那人停住，回头看了看你。",
        "options": [
          {
            "id": "look",
            "label": "走过去看一眼",
            "past": "{me}走到告示墙前，看见自己的名字排在榜上。",
            "effects": {
              "renown": 20
            },
            "next": "crowd"
          },
          {
            "id": "leave",
            "label": "装作不认得字，走开",
            "past": "{me}转身走开，没有去看那张榜。",
            "effects": {
              "temper": {
                "ambition": -150
              }
            },
            "next": "quiet"
          }
        ]
      },
      "crowd": {
        "kind": "wait",
        "text": "几天里，有人在路上叫{me}的名字，有人远远地避开走。",
        "months": 3,
        "then": {
          "past": "榜又换了一张，{me}的名字从上面退下去一截。",
          "next": "fade"
        }
      },
      "fade": {
        "kind": "end",
        "title": "退下去的一截",
        "text": "新榜贴出来，{me}的名字退到了后面。告示墙前站着的，已经换成了别的人。",
        "effects": {
          "temper": {
            "ambition": 100
          },
          "renown": -20
        }
      },
      "quiet": {
        "kind": "end",
        "title": "不去看的榜",
        "text": "{me}走出镇口，那张榜被风吹得哗哗作响，没有人再念起名字。",
        "effects": {
          "temper": {
            "ambition": -100
          }
        }
      }
    }
  },
  {
    "id": "squad-wound",
    "title": "同行之伤",
    "opening": {
      "from": 216,
      "to": 540,
      "when": {
        "has_team": {}
      },
      "chance": 250
    },
    "roles": {
      "teammate": {
        "cast": "teammate"
      }
    },
    "first": "hurt",
    "steps": {
      "hurt": {
        "kind": "choice",
        "text": "{teammate}在碎石坡上摔了一跤，左臂被飞石划开，血顺着指缝往下滴。药箱还在你背后。",
        "months": 2,
        "late": {
          "past": "血已经止不住了，{teammate}靠着石头坐下，{me}才想起该做点什么。",
          "effects": {
            "stress": 60
          },
          "next": "fester"
        },
        "options": [
          {
            "id": "bandage",
            "label": "先替对方包扎",
            "past": "{me}替{teammate}按住伤口，用布条一圈圈缠紧。",
            "effects": {
              "theirs": {
                "trust": 400,
                "obligation": 300
              }
            },
            "next": "set"
          },
          {
            "id": "walk",
            "label": "让对方自己处理，继续赶路",
            "past": "{me}只说了一句跟上，没有停下来看{teammate}的伤。",
            "effects": {
              "theirs": {
                "trust": -300
              }
            },
            "next": "walk"
          },
          {
            "id": "carry",
            "label": "接过对方的行囊",
            "past": "{me}接过{teammate}的行囊，让对方空着手走。",
            "effects": {
              "theirs": {
                "obligation": 600
              },
              "stress": 40
            },
            "next": "carry"
          }
        ]
      },
      "set": {
        "kind": "test",
        "text": "布条一拉紧，{teammate}的骨头就往外错。骨节还是热的，要趁这时候一把对回去。",
        "label": "按住骨头，一把推回去",
        "use": "medicine",
        "hard": "fair",
        "pass": {
          "past": "{me}按住{teammate}的臂骨，一寸一寸对回原位。{teammate}咬着布条，没有出声。",
          "effects": {
            "theirs": {
              "trust": 500
            }
          },
          "next": "splint"
        },
        "fail": {
          "past": "骨头没有对上，{teammate}疼得直冒冷汗，{me}只能把它用木板草草固定。",
          "effects": {
            "hurt": 80,
            "stress": 60
          },
          "next": "splint"
        }
      },
      "splint": {
        "kind": "wait",
        "text": "夜里风大，{teammate}的手臂被木板固定着，每次翻身都会皱起眉头。",
        "months": 3,
        "then": {
          "past": "伤口慢慢收口，{teammate}的左手重新能握住刀柄了。",
          "next": "mend"
        }
      },
      "carry": {
        "kind": "end",
        "title": "分担的重量",
        "text": "{me}把{teammate}的行囊挂在自己肩上，两人的步子慢了一半，天黑前才走进镇子。",
        "effects": {
          "theirs": {
            "obligation": 800,
            "trust": 300
          }
        },
        "epilogue": "此后很久，{teammate}出门总会先替{me}把水囊灌满。"
      },
      "walk": {
        "kind": "wait",
        "text": "一路上{teammate}没有再抱怨，只是走路的时候，右脚总比左脚慢半步。",
        "months": 2,
        "then": {
          "past": "{teammate}的伤在路上化了脓，到镇上时已经发起高烧。",
          "next": "fester"
        }
      },
      "fester": {
        "kind": "end",
        "title": "路上的脓",
        "text": "{teammate}的伤在赶路时化了脓，进镇时已经高烧。{me}记得那一路上，对方没有再叫过一声疼。",
        "effects": {
          "theirs": {
            "trust": -800,
            "affection": 300
          },
          "stress": 60
        }
      },
      "mend": {
        "kind": "end",
        "title": "手重新握住刀",
        "text": "{teammate}的左手重新握住了刀柄。{me}在合练的时候，总觉得对方出手比从前慢了一点，却稳得多。",
        "effects": {
          "theirs": {
            "affection": 400
          },
          "xp": {
            "skill": "taijutsu",
            "amount": 30
          }
        }
      }
    }
  },
  {
    "id": "tailed-watch",
    "title": "夜里的吼声",
    "opening": {
      "from": 216,
      "to": 600,
      "when": {
        "at_war": {}
      },
      "chance": 250
    },
    "roles": {},
    "first": "howl",
    "steps": {
      "howl": {
        "kind": "choice",
        "text": "半夜传来一声低吼，震得窗纸发颤。山那头的火光一闪一闪，像有什么东西在翻身。",
        "options": [
          {
            "id": "stay",
            "label": "关上门，待在屋里",
            "past": "{me}吹灭灯，守在门后，没有出去。",
            "effects": {
              "stress": 40
            },
            "next": "dawn"
          },
          {
            "id": "look",
            "label": "爬上墙头去看",
            "past": "{me}爬上墙头，望向山那头的火光。",
            "effects": {
              "temper": {
                "curiosity": 150
              }
            },
            "next": "climb"
          }
        ]
      },
      "climb": {
        "kind": "test",
        "text": "黑影从山脊上缓缓爬过，身上缠着的锁链拖在地上，发出刺耳的响。",
        "label": "屏住气，数清锁链的数目",
        "use": "foc",
        "hard": "fair",
        "pass": {
          "past": "{me}数清了锁链的数目，又看清了黑影停下的方向。",
          "effects": {
            "xp": {
              "skill": "scholarship",
              "amount": 40
            }
          },
          "next": "dawn"
        },
        "fail": {
          "past": "{me}看得太久，手一滑，从墙头摔了下来。",
          "effects": {
            "hurt": 60
          },
          "next": "dawn"
        }
      },
      "dawn": {
        "kind": "end",
        "title": "天亮的山脊",
        "text": "天亮以后，山脊上只剩下烧焦的草。{me}站在门口，听见远处有人在喊人的名字。",
        "epilogue": "此后很久，{me}每逢夜里有吼声，总会先去看看门闩是否插好。"
      }
    }
  },
  {
    "id": "workshop-tally",
    "title": "工坊的账",
    "opening": {
      "from": 216,
      "to": 600,
      "when": {
        "near_institution": {
          "institution": "workshop"
        }
      },
      "chance": 250
    },
    "roles": {},
    "first": "tally",
    "steps": {
      "tally": {
        "kind": "choice",
        "text": "工坊的师傅把一摞单子推到你面前，说一把刀少了一截料，账上却记着全数。炉火在旁边哔哔地响。",
        "options": [
          {
            "id": "pay",
            "label": "自己垫上补齐的料钱",
            "past": "{me}从袖子里掏出钱，把少了的那截料补上。",
            "effects": {
              "coins": {
                "with": "town",
                "pay": 2
              }
            },
            "next": "wait"
          },
          {
            "id": "check",
            "label": "指出来，请师傅重算",
            "past": "{me}指着账本上重记的一笔，请师傅再算一遍。",
            "next": "check"
          },
          {
            "id": "silent",
            "label": "当没看见，接下单子",
            "past": "{me}接下了那摞单子，没有提起账上的数字。",
            "effects": {
              "renown": -20
            },
            "next": "silent"
          }
        ]
      },
      "wait": {
        "kind": "wait",
        "text": "几天后，工坊里的人见了你，话里话外都在问那截料的去向。",
        "months": 3,
        "then": {
          "past": "一个月后，工坊的人把{me}垫上的钱退了回来，说账错在别处。",
          "next": "refund"
        }
      },
      "refund": {
        "kind": "end",
        "title": "账错在别处",
        "text": "{me}拿回了那两枚钱。工坊里没有人再提起这件事，炉火照常烧着。",
        "effects": {
          "temper": {
            "caution": 100
          },
          "renown": 20
        }
      },
      "check": {
        "kind": "test",
        "text": "账本上有两处重记的刀背，数字挤在一起，要一笔笔对回去。",
        "label": "一笔笔对出料的去向",
        "use": "craft",
        "hard": "fair",
        "pass": {
          "past": "{me}一笔笔对出料的去向，找出了两次重记的刀背。师傅听完，没有说话，只把账本翻了个面。",
          "effects": {
            "renown": 30,
            "xp": {
              "skill": "craft",
              "amount": 40
            }
          },
          "next": "fixed"
        },
        "fail": {
          "past": "{me}对到一半，数字乱了，只好交上去一本说不清的账。",
          "next": "silent"
        }
      },
      "fixed": {
        "kind": "end",
        "title": "重算的账",
        "text": "账本重新订好，每一把刀的料都有了去处。{me}把它放回师傅的案上，师傅没有道谢。",
        "effects": {
          "renown": 10
        },
        "epilogue": "此后工坊接单，总会先把单子念给{me}听一遍。"
      },
      "silent": {
        "kind": "end",
        "title": "半本糊账",
        "text": "{me}接过单子，账上的数字就此算下去。没有人再问那截料去了哪里。",
        "effects": {
          "temper": {
            "caution": 150
          },
          "stress": 60
        }
      }
    }
  }
];
