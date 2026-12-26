// 由 npm run content 从 content/ 生成，不要手改。
import type { LifeDef } from '../engine/life';

export const LIFE_DATA: readonly LifeDef[] = [
  {
    "id": "cornered",
    "title": "被围住的孩子",
    "body": "{other}被几个大孩子堵在墙角。旁边的人都看见了，没有人出声。",
    "from": 84,
    "to": 143,
    "every": null,
    "cast": "child_nearby",
    "kind": "stage",
    "options": [
      {
        "id": "stand",
        "label": "站出去",
        "past": "{me}站了出去，替{other}挨了几下。",
        "lean": {
          "empathy": 1500,
          "caution": -1500
        },
        "effects": {
          "temper": {
            "empathy": 300,
            "caution": -300
          },
          "renown": 15,
          "mine": {
            "affection": 500
          },
          "theirs": {
            "trust": 1500,
            "affection": 1200,
            "obligation": 1500
          },
          "hurt": 200
        },
        "reply": "rescued",
        "echo": {
          "after": 120,
          "spread": 120,
          "text": "{other}还记得小时候墙角那件事，带着谢礼来看{me}。",
          "effects": {
            "renown": 25,
            "mine": {
              "trust": 1500,
              "affection": 800
            },
            "theirs": {
              "trust": 500,
              "affection": 500
            },
            "coins": {
              "with": "other",
              "pay": -4
            }
          },
          "legacy": "{other}带着谢礼来看{me}，说小时候欠{from}一份情。"
        }
      },
      {
        "id": "fetch",
        "label": "去叫大人",
        "past": "{me}跑去叫来大人，替{other}解了围。",
        "lean": {
          "caution": 1500,
          "loyalty": 500
        },
        "effects": {
          "temper": {
            "caution": 300
          },
          "theirs": {
            "trust": 500,
            "affection": -200
          }
        },
        "quiet": true
      },
      {
        "id": "leave",
        "label": "装作没看见",
        "past": "{me}低头走开，没有理会被围住的{other}。",
        "lean": {
          "empathy": -1500,
          "caution": 500
        },
        "effects": {
          "temper": {
            "empathy": -300
          },
          "theirs": {
            "trust": -800,
            "rivalry": 800
          },
          "stress": 60
        },
        "quiet": true,
        "echo": {
          "after": 120,
          "spread": 120,
          "text": "酒席上，{other}当众说起{me}小时候袖手旁观的事。",
          "effects": {
            "renown": -40,
            "theirs": {
              "rivalry": 800
            },
            "stress": 80
          }
        }
      }
    ]
  },
  {
    "id": "calling",
    "title": "长大想做什么",
    "body": "大人们闲谈时问起你：长大想做什么？问的人未必当真，你却想了一夜。",
    "from": 96,
    "to": 167,
    "every": null,
    "cast": null,
    "kind": "stage",
    "options": [
      {
        "id": "strength",
        "label": "做练武场上最强的人",
        "past": "{me}说长大要做练武场上最强的人。",
        "lean": {
          "ambition": 1200,
          "caution": -600
        },
        "effects": {
          "temper": {
            "ambition": 300
          },
          "xp": {
            "skill": "taijutsu",
            "amount": 80
          }
        },
        "echo": {
          "after": 120,
          "spread": 60,
          "text": "{me}想起小时候说过要做最强的人，重新拾起当年的早课。",
          "effects": {
            "stress": 40,
            "xp": {
              "skill": "taijutsu",
              "amount": 150
            }
          }
        }
      },
      {
        "id": "books",
        "label": "把天下的书读完",
        "past": "{me}说长大要把天下的书读完。",
        "lean": {
          "curiosity": 1300
        },
        "effects": {
          "temper": {
            "curiosity": 300
          },
          "xp": {
            "skill": "scholarship",
            "amount": 80
          }
        },
        "echo": {
          "after": 120,
          "spread": 60,
          "text": "{me}翻出小时候抄过的书页，又读了下去。",
          "effects": {
            "stress": -40,
            "xp": {
              "skill": "scholarship",
              "amount": 150
            }
          }
        }
      },
      {
        "id": "healing",
        "label": "让生病的人好起来",
        "past": "{me}说长大要让生病的人好起来。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "temper": {
            "empathy": 300
          },
          "xp": {
            "skill": "medicine",
            "amount": 80
          }
        },
        "echo": {
          "after": 120,
          "spread": 60,
          "text": "{me}又开始辨认草药，和小时候说过的一样。",
          "effects": {
            "stress": -40,
            "xp": {
              "skill": "medicine",
              "amount": 150
            }
          }
        }
      },
      {
        "id": "trade",
        "label": "学一门养家的手艺",
        "past": "{me}说长大要学一门养家的手艺。",
        "lean": {
          "caution": 1000,
          "loyalty": 600
        },
        "effects": {
          "temper": {
            "loyalty": 200,
            "caution": 200
          },
          "xp": {
            "skill": "craft",
            "amount": 80
          }
        },
        "echo": {
          "after": 120,
          "spread": 60,
          "text": "{me}修好了家里的旧物件，手艺比小时候想的还要好。",
          "effects": {
            "stress": -40,
            "xp": {
              "skill": "craft",
              "amount": 150
            }
          }
        }
      }
    ]
  },
  {
    "id": "apprentice",
    "title": "拜师",
    "body": "{other}看你练了几天，开口说愿意教你。条件是行拜师礼：日后师门有难处，你不能推辞。",
    "from": 132,
    "to": 239,
    "every": null,
    "cast": "master",
    "kind": "stage",
    "options": [
      {
        "id": "bow",
        "label": "行拜师礼",
        "past": "{me}向{other}行了拜师礼。",
        "lean": {
          "loyalty": 1500
        },
        "effects": {
          "temper": {
            "loyalty": 300
          },
          "mine": {
            "trust": 1500,
            "affection": 500,
            "obligation": 3000
          },
          "theirs": {
            "trust": 1500,
            "affection": 1000
          },
          "xp": {
            "skill": "theirs",
            "amount": 160
          },
          "bond": "master"
        },
        "reply": "pupil",
        "echo": {
          "after": 96,
          "spread": 96,
          "text": "",
          "effects": {},
          "next": "summons",
          "alone": {
            "text": "{me}发觉自己说话的口气越来越像师父{other}，愣了很久。",
            "effects": {
              "temper": {
                "loyalty": 200
              },
              "stress": -60
            }
          }
        }
      },
      {
        "id": "fee",
        "label": "帮工抵学费，只学不拜",
        "past": "{me}在{other}那里帮工学艺，没有行拜师礼。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "theirs": {
            "trust": 200
          },
          "energy": 300,
          "xp": {
            "skill": "theirs",
            "amount": 100
          }
        }
      },
      {
        "id": "alone",
        "label": "谢绝，自己摸索",
        "past": "{me}谢绝了{other}，打算自己摸索。",
        "lean": {
          "ambition": 700,
          "curiosity": 900,
          "loyalty": -900
        },
        "effects": {
          "temper": {
            "curiosity": 300,
            "loyalty": -200
          },
          "theirs": {
            "trust": -500
          },
          "xp": {
            "skill": "best",
            "amount": 60
          }
        },
        "echo": {
          "after": 120,
          "spread": 60,
          "text": "{me}独自琢磨出的路数渐渐成形，有人开始打听师承。",
          "effects": {
            "renown": 30,
            "xp": {
              "skill": "best",
              "amount": 120
            }
          },
          "aside": true
        }
      }
    ]
  },
  {
    "id": "summons",
    "title": "师门来信",
    "body": "师父{other}托人带话来：身子大不如前，手头也紧，问你能不能帮一把。当年你行过拜师礼。",
    "from": 0,
    "to": 9999,
    "every": null,
    "cast": null,
    "kind": "chain",
    "options": [
      {
        "id": "go",
        "label": "放下手头的事去照应",
        "past": "{me}去照应师父{other}，了却当年的承诺。",
        "lean": {
          "loyalty": 1500,
          "empathy": 800
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "renown": 40,
          "mine": {
            "obligation": -3000
          },
          "theirs": {
            "trust": 1000,
            "affection": 1500
          },
          "energy": 350,
          "care": 200
        }
      },
      {
        "id": "send",
        "label": "托人捎两枚钱过去",
        "past": "{me}托人给师父{other}捎去了钱。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "renown": 10,
          "mine": {
            "obligation": -1500
          },
          "theirs": {
            "trust": 300
          },
          "coins": {
            "with": "other",
            "pay": 2
          }
        }
      },
      {
        "id": "refuse",
        "label": "推说抽不开身",
        "past": "{me}推说抽不开身，没有去看师父{other}。",
        "lean": {
          "ambition": 900,
          "loyalty": -1500
        },
        "effects": {
          "temper": {
            "loyalty": -300,
            "ambition": 200
          },
          "renown": -40,
          "theirs": {
            "trust": -3000,
            "affection": -1500
          },
          "stress": 60,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        },
        "echo": {
          "after": 36,
          "spread": 48,
          "text": "有人替{other}抱不平，说{me}学成之后就忘了师门。",
          "effects": {
            "renown": -40,
            "stress": 60
          },
          "alone": {
            "text": "{me}听说师父{other}临终前还提起过自己。",
            "effects": {
              "temper": {
                "empathy": 200
              },
              "stress": 200
            }
          }
        }
      }
    ]
  },
  {
    "id": "overpaid",
    "title": "多付的酬金",
    "body": "合约交了差。临走时你数了数，账房多付了三枚钱币，对方还没有发觉。",
    "from": 144,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "contract_done",
    "kind": "moment",
    "options": [
      {
        "id": "return",
        "label": "当场退回去",
        "past": "{me}把账房多付的钱退了回去。",
        "lean": {
          "loyalty": 1300
        },
        "effects": {
          "temper": {
            "loyalty": 300
          },
          "renown": 20
        },
        "echo": {
          "after": 36,
          "spread": 48,
          "text": "那位账房还记得{me}退回过多付的钱，托人送来一份谢礼。",
          "effects": {
            "renown": 20,
            "coins": {
              "with": "town",
              "pay": -4
            }
          }
        }
      },
      {
        "id": "keep",
        "label": "悄悄收下",
        "past": "{me}收下了账房多付的钱，没有声张。",
        "lean": {
          "loyalty": -1500,
          "ambition": 600
        },
        "effects": {
          "temper": {
            "loyalty": -200,
            "ambition": 100
          },
          "coins": {
            "with": "town",
            "pay": -3
          }
        },
        "echo": {
          "after": 24,
          "spread": 60,
          "text": "旧账翻了出来，人们知道了{me}当年多拿过钱。",
          "effects": {
            "renown": -60,
            "coins": {
              "with": "town",
              "pay": 3
            }
          }
        }
      },
      {
        "id": "treat",
        "label": "拿去请同行喝一顿",
        "past": "{me}用多得的钱请同行喝了一顿。",
        "lean": {
          "empathy": 500,
          "caution": -1100
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "renown": 5,
          "stress": -120
        }
      }
    ]
  },
  {
    "id": "bereaved",
    "title": "丧亲",
    "body": "{other}走了。用过的东西还摆在原处，来吊唁的人渐渐散了。",
    "from": 72,
    "to": 9999,
    "every": 24,
    "cast": null,
    "on": "bereaved",
    "dead": true,
    "kind": "moment",
    "options": [
      {
        "id": "mourn",
        "label": "守丧三个月",
        "past": "{me}为{other}守丧三个月。",
        "lean": {
          "loyalty": 700,
          "empathy": 900
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "renown": 10,
          "stress": -250,
          "mourn": 3
        }
      },
      {
        "id": "work",
        "label": "照常做事",
        "past": "{me}没有停下手里的事，像是什么也没有发生。",
        "lean": {
          "ambition": 1200,
          "empathy": -600
        },
        "effects": {
          "temper": {
            "ambition": 200,
            "empathy": -200
          },
          "stress": 120,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        },
        "echo": {
          "after": 12,
          "spread": 36,
          "text": "{me}在路上看见一个像{other}的背影，在原地站了很久。",
          "effects": {
            "temper": {
              "empathy": 200
            },
            "stress": 200
          }
        }
      },
      {
        "id": "carry",
        "label": "接过没做完的事",
        "past": "{me}接过了{other}没做完的事。",
        "lean": {
          "loyalty": 1400,
          "caution": -300
        },
        "effects": {
          "temper": {
            "loyalty": 300
          },
          "renown": 15,
          "energy": 250,
          "stress": 40
        },
        "echo": {
          "after": 48,
          "spread": 72,
          "text": "人们说，{me}做事的样子越来越像{other}。",
          "effects": {
            "renown": 40,
            "stress": -150
          }
        }
      }
    ]
  },
  {
    "id": "newlywed",
    "title": "新婚",
    "body": "婚事办完，客人散尽。{other}问：往后的日子，你想怎么过？",
    "from": 216,
    "to": 9999,
    "every": 12,
    "cast": null,
    "on": "newlywed",
    "kind": "moment",
    "options": [
      {
        "id": "home",
        "label": "守在一处",
        "past": "{me}答应{other}，往后守在一处。",
        "lean": {
          "loyalty": 1200,
          "ambition": -500
        },
        "effects": {
          "temper": {
            "loyalty": 300,
            "ambition": -300
          },
          "mine": {
            "affection": 800
          },
          "theirs": {
            "affection": 1200,
            "trust": 800
          },
          "stress": -150
        },
        "echo": {
          "after": 96,
          "spread": 48,
          "text": "{me}和{other}相伴多年，不必开口也知道对方要说什么。",
          "effects": {
            "mine": {
              "affection": 800,
              "trust": 800
            },
            "theirs": {
              "affection": 800,
              "trust": 800
            },
            "stress": -150
          },
          "partner": true
        }
      },
      {
        "id": "road",
        "label": "一起出去闯",
        "past": "{me}和{other}说好，要一起出去闯。",
        "lean": {
          "curiosity": 1300,
          "caution": -700
        },
        "effects": {
          "temper": {
            "curiosity": 300,
            "caution": -200
          },
          "mine": {
            "trust": 800
          },
          "theirs": {
            "trust": 1200,
            "affection": 400
          },
          "energy": 300
        },
        "echo": {
          "after": 72,
          "spread": 60,
          "text": "{me}和{other}说起早年一同闯荡的日子，笑得停不下来。",
          "effects": {
            "renown": 20,
            "mine": {
              "affection": 600
            },
            "theirs": {
              "affection": 800
            },
            "stress": -120
          },
          "partner": true
        }
      },
      {
        "id": "apart",
        "label": "各忙各的，互不拖累",
        "past": "{me}和{other}约定各忙各的。",
        "lean": {
          "ambition": 1300,
          "loyalty": -600
        },
        "effects": {
          "temper": {
            "ambition": 300
          },
          "theirs": {
            "affection": -800
          },
          "xp": {
            "skill": "best",
            "amount": 80
          }
        },
        "echo": {
          "after": 60,
          "spread": 60,
          "text": "{other}对{me}说，这些年像是一个人过来的。",
          "effects": {
            "theirs": {
              "affection": -1200,
              "trust": -500
            },
            "stress": 80
          },
          "partner": true
        }
      }
    ]
  },
  {
    "id": "parent",
    "title": "学你说话的孩子",
    "body": "{other}到了学大人说话的年纪，一举一动都像你。该怎么教？",
    "from": 216,
    "to": 9999,
    "every": 72,
    "cast": "own_child",
    "kind": "stage",
    "options": [
      {
        "id": "strict",
        "label": "从严管教",
        "past": "{me}对{other}管教很严。",
        "lean": {
          "ambition": 1200,
          "empathy": -600
        },
        "effects": {
          "theirs": {
            "trust": 300,
            "affection": -1200,
            "fear": 800
          },
          "teach": 80,
          "otherTemper": {
            "ambition": 300
          }
        },
        "reply": "scolded",
        "echo": {
          "after": 120,
          "spread": 60,
          "text": "{other}说，当年的严格没有白费，只是那时很怕{me}。",
          "effects": {
            "theirs": {
              "trust": 1500,
              "fear": -400
            },
            "stress": 40
          }
        }
      },
      {
        "id": "free",
        "label": "由着性子来",
        "past": "{me}由着{other}的性子来。",
        "lean": {
          "curiosity": 1200,
          "ambition": -300
        },
        "effects": {
          "theirs": {
            "affection": 1000
          },
          "otherTemper": {
            "curiosity": 400,
            "loyalty": -200
          }
        },
        "echo": {
          "after": 120,
          "spread": 60,
          "text": "{other}做了一件出格的事，回头对{me}说：是你教我不要怕的。",
          "effects": {
            "renown": -15,
            "theirs": {
              "affection": 800,
              "trust": 800
            },
            "stress": -60
          }
        }
      },
      {
        "id": "time",
        "label": "推掉别的事多陪陪",
        "past": "{me}推掉别的事，常陪着{other}。",
        "lean": {
          "empathy": 1400
        },
        "effects": {
          "mine": {
            "affection": 500
          },
          "theirs": {
            "affection": 1800,
            "trust": 1500
          },
          "energy": 300,
          "stress": -80,
          "otherTemper": {
            "empathy": 300
          }
        },
        "reply": "outing",
        "echo": {
          "after": 120,
          "spread": 60,
          "text": "{other}长大后仍常来看{me}，一坐就是半天。",
          "effects": {
            "theirs": {
              "affection": 500
            },
            "stress": -150
          }
        }
      }
    ]
  },
  {
    "id": "roadside",
    "title": "路边的人",
    "body": "{other}倒在路边，情形不妙。你们素无来往，天色也不早了。",
    "from": 192,
    "to": 9999,
    "every": 144,
    "cast": "fallen",
    "kind": "stage",
    "options": [
      {
        "id": "tend",
        "label": "停下来照料",
        "past": "{me}在路边照料了素不相识的{other}。",
        "lean": {
          "empathy": 1600
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "renown": 20,
          "theirs": {
            "trust": 1500,
            "affection": 800,
            "obligation": 2500
          },
          "energy": 250,
          "care": 250
        },
        "reply": "tended",
        "echo": {
          "after": 60,
          "spread": 120,
          "text": "{other}登门道谢，说这条命是{me}捡回来的。",
          "effects": {
            "renown": 30,
            "mine": {
              "trust": 1500
            },
            "theirs": {
              "trust": 1000,
              "affection": 500
            },
            "coins": {
              "with": "other",
              "pay": -5
            }
          },
          "legacy": "{other}登门向{me}道谢，说{from}当年在路边救过自己。"
        }
      },
      {
        "id": "coins",
        "label": "留下两枚钱",
        "past": "{me}给倒在路边的{other}留下两枚钱，继续赶路。",
        "lean": {
          "caution": 800,
          "empathy": 300
        },
        "effects": {
          "theirs": {
            "trust": 400,
            "obligation": 800
          },
          "coins": {
            "with": "other",
            "pay": 2
          }
        },
        "quiet": true
      },
      {
        "id": "pass",
        "label": "当作没看见",
        "past": "{me}从倒在路边的{other}身旁走了过去。",
        "lean": {
          "empathy": -1600
        },
        "effects": {
          "temper": {
            "empathy": -200
          },
          "theirs": {
            "trust": -300
          },
          "stress": 40
        },
        "quiet": true,
        "echo": {
          "after": 24,
          "spread": 60,
          "text": "{other}认出{me}就是那天从身旁走过去的人。",
          "effects": {
            "renown": -25,
            "theirs": {
              "trust": -1500,
              "rivalry": 800
            }
          }
        }
      }
    ]
  },
  {
    "id": "crossing",
    "title": "冤家路窄",
    "body": "{other}就在前面，身边没有别人。你们之间的旧怨，谁也没有忘。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": "enemy",
    "kind": "stage",
    "options": [
      {
        "id": "talk",
        "label": "上前把话说开",
        "past": "{me}上前和{other}把旧怨说开了。",
        "lean": {
          "empathy": 1300,
          "caution": 300
        },
        "effects": {
          "temper": {
            "empathy": 200,
            "ambition": -100
          },
          "renown": 10,
          "mine": {
            "rivalry": -3000,
            "trust": 800
          },
          "theirs": {
            "rivalry": -2000,
            "trust": 800
          },
          "stress": 60
        },
        "reply": "olive",
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "{me}和{other}再见面时，已经能坐下来喝一杯。",
          "effects": {
            "mine": {
              "rivalry": -2000,
              "affection": 1000
            },
            "theirs": {
              "rivalry": -2000,
              "affection": 1000
            },
            "stress": -80
          }
        }
      },
      {
        "id": "shame",
        "label": "引来众人，当面羞辱",
        "past": "{me}引来众人，当面羞辱了{other}。",
        "lean": {
          "ambition": 1200,
          "empathy": -1200
        },
        "effects": {
          "temper": {
            "ambition": 300,
            "empathy": -200
          },
          "renown": 25,
          "mine": {
            "rivalry": -1000
          },
          "theirs": {
            "rivalry": 2500,
            "fear": 1000,
            "trust": -1500
          },
          "stress": -120
        },
        "reply": "shamed",
        "echo": {
          "after": 24,
          "spread": 60,
          "text": "{other}带人堵住{me}，把当年的羞辱还了回来。",
          "effects": {
            "renown": -50,
            "theirs": {
              "rivalry": -1500,
              "fear": -500
            },
            "hurt": 250
          }
        }
      },
      {
        "id": "avoid",
        "label": "忍下来，绕道走",
        "past": "{me}远远看见{other}，绕道走了。",
        "lean": {
          "caution": 1500
        },
        "effects": {
          "temper": {
            "caution": 300
          },
          "stress": 100
        },
        "quiet": true
      }
    ]
  },
  {
    "id": "gossip",
    "title": "街谈巷议",
    "body": "街上的人在说你的事，有几分真，更多是添油加醋。",
    "from": 192,
    "to": 9999,
    "every": 216,
    "cast": null,
    "kind": "stage",
    "known": 60,
    "options": [
      {
        "id": "plain",
        "label": "一五一十说明白",
        "past": "{me}把街上传的事一五一十说明白了。",
        "lean": {
          "loyalty": 1200
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "renown": 5,
          "energy": 120
        },
        "echo": {
          "after": 36,
          "spread": 48,
          "text": "人们说，{me}从不夸口，说出的话信得过。",
          "effects": {
            "renown": 45
          }
        }
      },
      {
        "id": "boast",
        "label": "顺着说得更玄",
        "past": "{me}把街上传的事说得更玄了。",
        "lean": {
          "ambition": 1400,
          "loyalty": -700
        },
        "effects": {
          "temper": {
            "ambition": 200,
            "loyalty": -200
          },
          "renown": 70
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}当年夸下的口，被人当面拆穿。",
          "effects": {
            "renown": -130,
            "stress": 120
          }
        }
      },
      {
        "id": "silent",
        "label": "由着别人说",
        "past": "{me}听见街上的议论，没有作声。",
        "lean": {
          "caution": 1100
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": 40
        }
      }
    ]
  },
  {
    "id": "pupil",
    "title": "门外的人",
    "body": "{other}在门外站了一整天，想跟你学艺。",
    "from": 300,
    "to": 9999,
    "every": 240,
    "cast": "pupil",
    "kind": "stage",
    "options": [
      {
        "id": "accept",
        "label": "收作弟子",
        "past": "{me}收了{other}作弟子。",
        "lean": {
          "empathy": 800,
          "loyalty": 900
        },
        "effects": {
          "theirs": {
            "trust": 1500,
            "affection": 800,
            "obligation": 2000
          },
          "energy": 300,
          "teach": 160,
          "bond": "pupil"
        },
        "echo": {
          "after": 96,
          "spread": 96,
          "text": "{other}出了师，逢人就说是{me}教出来的。",
          "effects": {
            "renown": 45,
            "stress": -80
          },
          "legacy": "{other}出了师，来看望{me}，说一身本事都是{from}教的。"
        }
      },
      {
        "id": "chores",
        "label": "先让对方干杂活看看",
        "past": "{me}让{other}先干杂活，只偶尔指点几句。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "theirs": {
            "trust": 200,
            "affection": -500
          },
          "stress": -60,
          "teach": 40,
          "otherTemper": {
            "caution": 200
          }
        }
      },
      {
        "id": "refuse",
        "label": "不收",
        "past": "{me}没有收下{other}。",
        "lean": {
          "ambition": 1200,
          "empathy": -700
        },
        "effects": {
          "theirs": {
            "trust": -500,
            "rivalry": 300
          },
          "xp": {
            "skill": "best",
            "amount": 60
          }
        },
        "echo": {
          "after": 96,
          "spread": 96,
          "text": "{other}在别处学成，当众说起{me}当年没有看上自己。",
          "effects": {
            "renown": -30,
            "theirs": {
              "rivalry": 500
            }
          }
        }
      }
    ]
  },
  {
    "id": "overheard",
    "title": "窗下听见的话",
    "body": "你路过窗下，听见{other}正说着一件见不得人的事。屋里的人不知道你在外面。",
    "from": 192,
    "to": 9999,
    "every": 300,
    "cast": "neighbour",
    "kind": "stage",
    "options": [
      {
        "id": "keep",
        "label": "当没听见",
        "past": "{me}无意中听见{other}的私事，没有对任何人说。",
        "lean": {
          "caution": 900,
          "loyalty": 700
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": 60
        },
        "echo": {
          "after": 48,
          "spread": 72,
          "text": "{other}后来得知{me}早就知情，却从没有说出去。",
          "effects": {
            "renown": 10,
            "theirs": {
              "trust": 2000,
              "affection": 800
            }
          }
        }
      },
      {
        "id": "tell",
        "label": "说出去",
        "past": "{me}把{other}的私事说了出去。",
        "lean": {
          "ambition": 300,
          "loyalty": -1400
        },
        "effects": {
          "temper": {
            "loyalty": -200
          },
          "renown": 25,
          "theirs": {
            "trust": -2500,
            "rivalry": 2000
          },
          "stress": -40
        },
        "reply": "exposed",
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "人们还记得{me}怎样把别人的私事说出去，说话时都留了心。",
          "effects": {
            "renown": -60
          },
          "aside": true
        }
      },
      {
        "id": "press",
        "label": "拿来要好处",
        "past": "{me}拿听来的私事向{other}要好处。",
        "lean": {
          "ambition": 1000,
          "empathy": -1200
        },
        "effects": {
          "temper": {
            "ambition": 200,
            "empathy": -200
          },
          "theirs": {
            "trust": -2000,
            "fear": 1500,
            "rivalry": 1000
          },
          "coins": {
            "with": "other",
            "pay": -3
          }
        },
        "reply": "pressed",
        "echo": {
          "after": 24,
          "spread": 60,
          "text": "{other}不再忍让，把{me}要挟过自己的事抖了出来。",
          "effects": {
            "renown": -80,
            "theirs": {
              "fear": -1000
            }
          }
        }
      }
    ]
  },
  {
    "id": "favour",
    "title": "朋友开口",
    "body": "{other}很少求人，这回却开了口：有件急事，想请你搭把手。你手头也正忙。",
    "from": 204,
    "to": 9999,
    "every": 240,
    "cast": "friend",
    "kind": "stage",
    "options": [
      {
        "id": "help",
        "label": "答应下来",
        "past": "{me}放下自己的事，帮了{other}一把。",
        "lean": {
          "loyalty": 1200,
          "empathy": 500
        },
        "effects": {
          "theirs": {
            "trust": 1000,
            "affection": 800,
            "obligation": 2000
          },
          "energy": 300
        },
        "echo": {
          "after": 48,
          "spread": 72,
          "text": "{me}碰上难处时，{other}二话不说赶了过来。",
          "effects": {
            "renown": 10,
            "mine": {
              "trust": 1500,
              "affection": 800
            },
            "theirs": {
              "obligation": -1500
            },
            "stress": -200
          }
        }
      },
      {
        "id": "later",
        "label": "说明难处，改天再帮",
        "past": "{me}对{other}说明难处，答应改天再帮。",
        "lean": {
          "caution": 1100
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "theirs": {
            "trust": 200
          },
          "energy": 100
        }
      },
      {
        "id": "excuse",
        "label": "找个借口推掉",
        "past": "{me}找了个借口，没有帮{other}。",
        "lean": {
          "ambition": 900,
          "loyalty": -900
        },
        "effects": {
          "theirs": {
            "trust": -800,
            "affection": -500
          },
          "stress": 40,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        },
        "echo": {
          "after": 48,
          "spread": 72,
          "text": "{me}碰上难处时想起{other}，终究没好意思开口。",
          "effects": {
            "stress": 150
          }
        }
      }
    ]
  },
  {
    "id": "midlife",
    "title": "半生",
    "body": "鬓边有了白发。前半生想做的事，有的做到了，有的再不做就来不及。",
    "from": 432,
    "to": 599,
    "every": null,
    "cast": null,
    "kind": "stage",
    "options": [
      {
        "id": "strive",
        "label": "再搏一次",
        "past": "{me}人到中年，决定再搏一次。",
        "lean": {
          "ambition": 1500
        },
        "effects": {
          "temper": {
            "ambition": 300
          },
          "hurt": 120,
          "stress": 120,
          "xp": {
            "skill": "best",
            "amount": 160
          }
        },
        "echo": {
          "after": 48,
          "spread": 48,
          "text": "{me}中年时拼出来的本事，成了旁人口中的榜样。",
          "effects": {
            "renown": 45,
            "xp": {
              "skill": "best",
              "amount": 80
            }
          }
        }
      },
      {
        "id": "steady",
        "label": "把日子过稳",
        "past": "{me}人到中年，只想把日子过稳。",
        "lean": {
          "caution": 1300
        },
        "effects": {
          "temper": {
            "caution": 300,
            "ambition": -300
          },
          "stress": -300
        }
      },
      {
        "id": "give",
        "label": "替乡里修桥铺路",
        "past": "{me}人到中年，替乡里修桥铺路。",
        "lean": {
          "empathy": 1200,
          "loyalty": 500
        },
        "effects": {
          "temper": {
            "empathy": 300
          },
          "renown": 50,
          "energy": 350
        },
        "echo": {
          "after": 96,
          "spread": 120,
          "text": "乡里人还记得{me}当年修过的桥。",
          "effects": {
            "renown": 40,
            "stress": -80
          },
          "legacy": "乡里人说起{from}当年修过的桥，对{me}格外客气。"
        }
      }
    ]
  },
  {
    "id": "twilight",
    "title": "留下什么",
    "body": "年纪大了，夜里醒得早。{other}在院子里练功，你开始想，自己能留下什么。",
    "from": 660,
    "to": 9999,
    "every": null,
    "cast": "successor",
    "kind": "stage",
    "options": [
      {
        "id": "teach",
        "label": "把看家本领传下去",
        "past": "{me}把看家本领传给了{other}。",
        "lean": {
          "empathy": 700,
          "loyalty": 1000
        },
        "effects": {
          "theirs": {
            "trust": 1500,
            "affection": 1000,
            "obligation": 1500
          },
          "energy": 350,
          "teach": 240
        },
        "reply": "heirloom"
      },
      {
        "id": "write",
        "label": "把一生写下来",
        "past": "{me}开始把自己的一生写下来。",
        "lean": {
          "curiosity": 1300
        },
        "effects": {
          "renown": 25,
          "energy": 200,
          "xp": {
            "skill": "scholarship",
            "amount": 60
          }
        },
        "quiet": true,
        "echo": {
          "after": 60,
          "spread": 120,
          "text": "有人慕名而来，想抄一份{me}写下的手记。",
          "effects": {
            "renown": 25,
            "stress": -100,
            "xp": {
              "skill": "best",
              "amount": 100
            }
          },
          "legacy": "{me}翻开{from}留下的手记，有些话像是写给自己的。",
          "aside": true
        }
      },
      {
        "id": "forgive",
        "label": "找旧日的冤家和解",
        "past": "{me}逐一去见旧日的冤家，把话说开。",
        "lean": {
          "empathy": 800,
          "ambition": -900
        },
        "effects": {
          "temper": {
            "empathy": 200,
            "ambition": -300
          },
          "renown": -15,
          "stress": -250,
          "reconcile": true
        },
        "quiet": true
      }
    ]
  },
  {
    "id": "proposal",
    "title": "登门求亲",
    "body": "{other}换了一身干净衣裳登门，说想和你共度余生，问你愿不愿意。",
    "from": 216,
    "to": 9999,
    "every": 36,
    "cast": null,
    "kind": "visit",
    "options": [
      {
        "id": "yes",
        "label": "答应",
        "past": "{other}登门求亲，{me}答应了。",
        "lean": {
          "loyalty": 900,
          "empathy": 700
        },
        "effects": {
          "mine": {
            "affection": 1500,
            "trust": 1000
          },
          "theirs": {
            "affection": 1000
          },
          "stress": -150,
          "wed": true
        }
      },
      {
        "id": "wait",
        "label": "请对方再等等",
        "past": "{other}登门求亲，{me}请对方再等等。",
        "lean": {
          "caution": 1300
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "mine": {
            "affection": 400
          },
          "theirs": {
            "affection": -300
          }
        }
      },
      {
        "id": "no",
        "label": "婉言谢绝",
        "past": "{other}登门求亲，{me}婉言谢绝了。",
        "lean": {
          "ambition": 1100,
          "loyalty": -500
        },
        "effects": {
          "theirs": {
            "affection": -2000,
            "trust": -300
          },
          "stress": 60
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "{me}听说{other}已经放下了当年求亲的事，心里松了一口气。",
          "effects": {
            "theirs": {
              "affection": 600,
              "trust": 800
            },
            "stress": -120
          }
        }
      }
    ]
  },
  {
    "id": "oath",
    "title": "一碗酒",
    "body": "{other}斟满两碗酒，说这些年最信得过的人就是你，想和你结拜。",
    "from": 180,
    "to": 9999,
    "every": 240,
    "cast": null,
    "kind": "visit",
    "options": [
      {
        "id": "swear",
        "label": "喝下去，结为异姓手足",
        "past": "{me}与{other}喝下一碗酒，结为异姓手足。",
        "lean": {
          "loyalty": 1400,
          "caution": -300
        },
        "effects": {
          "temper": {
            "loyalty": 300
          },
          "mine": {
            "trust": 2000,
            "affection": 1500,
            "obligation": 2500
          },
          "theirs": {
            "trust": 2000,
            "affection": 1500,
            "obligation": 2500
          }
        },
        "echo": {
          "after": 60,
          "spread": 120,
          "text": "{other}听说{me}日子难过，连夜赶来，说当年那碗酒不是白喝的。",
          "effects": {
            "renown": 20,
            "mine": {
              "trust": 1000,
              "affection": 800
            },
            "coins": {
              "with": "other",
              "pay": -4
            },
            "stress": -250
          },
          "alone": {
            "text": "{me}在{other}的墓前放了两碗酒。",
            "effects": {
              "temper": {
                "loyalty": 200
              },
              "renown": 15,
              "stress": 100
            }
          },
          "legacy": "{other}来看望{me}，说{from}是自己的手足，手足的后人就是自己的家人。"
        }
      },
      {
        "id": "drink",
        "label": "喝酒，不提结拜",
        "past": "{me}陪{other}喝了那碗酒，没有接结拜的话。",
        "lean": {
          "caution": 1100
        },
        "effects": {
          "theirs": {
            "affection": -300
          },
          "stress": -80
        }
      },
      {
        "id": "decline",
        "label": "说自己担不起",
        "past": "{me}对{other}说，自己担不起这份情义。",
        "lean": {
          "ambition": 700,
          "loyalty": -900
        },
        "effects": {
          "temper": {
            "loyalty": -200
          },
          "theirs": {
            "trust": -1000,
            "affection": -1000
          }
        }
      }
    ]
  },
  {
    "id": "shamed",
    "title": "当众受辱",
    "body": "{other}在人最多的地方拦住你，把旧事一件件翻出来，说得很难听。众人都看着你。",
    "from": 144,
    "to": 9999,
    "every": 96,
    "cast": null,
    "kind": "visit",
    "options": [
      {
        "id": "bear",
        "label": "忍下来，转身走开",
        "past": "{other}当众羞辱{me}，{me}忍下来走开了。",
        "lean": {
          "caution": 1400
        },
        "effects": {
          "temper": {
            "caution": 300
          },
          "renown": -20,
          "mine": {
            "rivalry": 1000
          },
          "theirs": {
            "rivalry": -800
          },
          "stress": 160
        },
        "echo": {
          "after": 24,
          "spread": 60,
          "text": "人们再说起那天的事，都说{me}有气量，{other}反倒落了不是。",
          "effects": {
            "renown": 50,
            "stress": -120
          }
        }
      },
      {
        "id": "answer",
        "label": "一句一句顶回去",
        "past": "{other}当众羞辱{me}，{me}一句一句顶了回去。",
        "lean": {
          "ambition": 1200,
          "caution": -900
        },
        "effects": {
          "temper": {
            "ambition": 200,
            "caution": -200
          },
          "renown": 20,
          "mine": {
            "rivalry": 1500
          },
          "theirs": {
            "rivalry": 1500
          },
          "stress": -40
        },
        "echo": {
          "after": 24,
          "spread": 60,
          "text": "{me}与{other}在街上又吵了起来，旁人已经懒得劝。",
          "effects": {
            "renown": -25,
            "stress": 100
          }
        }
      },
      {
        "id": "admit",
        "label": "错的地方当面认下",
        "past": "{other}当众羞辱{me}，{me}把错的地方当面认下了。",
        "lean": {
          "empathy": 1100,
          "loyalty": 700
        },
        "effects": {
          "temper": {
            "empathy": 300,
            "ambition": -200
          },
          "mine": {
            "rivalry": -1500
          },
          "theirs": {
            "rivalry": -2500,
            "trust": 800
          },
          "stress": 100
        }
      }
    ]
  },
  {
    "id": "olive",
    "title": "冤家登门",
    "body": "{other}一个人来见你，没有带兵器，说想把从前的事说开。",
    "from": 144,
    "to": 9999,
    "every": 96,
    "cast": null,
    "kind": "visit",
    "options": [
      {
        "id": "accept",
        "label": "请进来，把话说开",
        "past": "{other}登门求和，{me}请进屋里，把话说开了。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "renown": 10,
          "mine": {
            "rivalry": -3000,
            "trust": 800
          },
          "theirs": {
            "rivalry": -3000,
            "trust": 1200
          },
          "stress": -100
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "{me}家里有事，头一个来帮忙的竟是{other}。",
          "effects": {
            "mine": {
              "trust": 1500,
              "affection": 1000
            },
            "stress": -120
          }
        }
      },
      {
        "id": "terms",
        "label": "要对方先赔礼",
        "past": "{other}登门求和，{me}要对方先赔礼。",
        "lean": {
          "ambition": 1100,
          "caution": 500
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "renown": 10,
          "mine": {
            "rivalry": -2000
          },
          "theirs": {
            "rivalry": -500,
            "trust": -300
          },
          "coins": {
            "with": "other",
            "pay": -3
          }
        }
      },
      {
        "id": "shut",
        "label": "关上门",
        "past": "{other}登门求和，{me}关上了门。",
        "lean": {
          "empathy": -1300,
          "loyalty": -300
        },
        "effects": {
          "temper": {
            "empathy": -300
          },
          "theirs": {
            "rivalry": 1500,
            "trust": -1000
          },
          "stress": 40
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "{other}再没有来过。{me}偶尔会想，那天要是开了门会怎样。",
          "effects": {
            "temper": {
              "empathy": 200
            },
            "stress": 150
          }
        }
      }
    ]
  },
  {
    "id": "tended",
    "title": "陌生人的手",
    "body": "你撑不住倒在路边。醒来时{other}正在替你包扎，你们素无来往。",
    "from": 84,
    "to": 9999,
    "every": 96,
    "cast": null,
    "kind": "visit",
    "options": [
      {
        "id": "thank",
        "label": "记下这份恩情",
        "past": "{other}在路边救了{me}，{me}把这份恩情记在心里。",
        "lean": {
          "loyalty": 1200,
          "empathy": 500
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "mine": {
            "trust": 2000,
            "affection": 800,
            "obligation": 2500
          },
          "theirs": {
            "trust": 800,
            "affection": 800
          },
          "heal": 250
        },
        "echo": {
          "after": 60,
          "spread": 120,
          "text": "{me}备了礼去看{other}，说当年若不是遇上，早就没命了。",
          "effects": {
            "renown": 25,
            "mine": {
              "obligation": -2500
            },
            "theirs": {
              "trust": 1500,
              "affection": 1000
            },
            "stress": -100
          },
          "alone": {
            "text": "{me}去道谢时才知道{other}已经不在了，把礼物留给了家里人。",
            "effects": {
              "temper": {
                "empathy": 200
              },
              "stress": 120
            }
          }
        }
      },
      {
        "id": "pay",
        "label": "付三枚钱，两不相欠",
        "past": "{other}在路边救了{me}，{me}付了三枚钱，两不相欠。",
        "lean": {
          "caution": 700,
          "ambition": 700
        },
        "effects": {
          "mine": {
            "trust": 300
          },
          "theirs": {
            "trust": 200
          },
          "coins": {
            "with": "other",
            "pay": 3
          },
          "heal": 250
        }
      },
      {
        "id": "push",
        "label": "推开对方，自己走",
        "past": "{other}想在路边救{me}，{me}推开对方自己走了。",
        "lean": {
          "ambition": 600,
          "empathy": -1100
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "theirs": {
            "trust": -500,
            "affection": -300
          },
          "stress": 60,
          "heal": 50
        }
      }
    ]
  },
  {
    "id": "exposed",
    "title": "传开的私事",
    "body": "你最不愿人知道的那件事，一夜之间传遍了街巷。说出去的是{other}。",
    "from": 144,
    "to": 9999,
    "every": 144,
    "cast": null,
    "kind": "visit",
    "options": [
      {
        "id": "own",
        "label": "坦然承认",
        "past": "{other}说出{me}的私事，{me}坦然承认了。",
        "lean": {
          "loyalty": 900,
          "caution": -700
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "renown": -15,
          "mine": {
            "trust": -2000,
            "rivalry": 800
          },
          "stress": 60
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "那件事早已没人再提，人们只记得{me}当时没有躲。",
          "effects": {
            "renown": 45,
            "stress": -100
          }
        }
      },
      {
        "id": "confront",
        "label": "找{other}当面理论",
        "past": "{other}说出{me}的私事，{me}找上门去理论。",
        "lean": {
          "ambition": 1000,
          "caution": -400
        },
        "effects": {
          "renown": -20,
          "mine": {
            "trust": -2500,
            "rivalry": 2000
          },
          "theirs": {
            "fear": 1200,
            "rivalry": 500
          },
          "stress": -40
        }
      },
      {
        "id": "hide",
        "label": "闭门不出，等风头过去",
        "past": "{other}说出{me}的私事，{me}闭门不出，等风头过去。",
        "lean": {
          "caution": 1300
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "renown": -25,
          "mine": {
            "trust": -2500,
            "rivalry": 1000
          },
          "stress": 40,
          "mourn": 2
        }
      }
    ]
  },
  {
    "id": "pressed",
    "title": "要挟",
    "body": "{other}把你拉到僻静处，说出一件你以为没人知道的事，然后伸出手来。",
    "from": 144,
    "to": 9999,
    "every": 144,
    "cast": null,
    "kind": "visit",
    "options": [
      {
        "id": "pay",
        "label": "给三枚钱",
        "past": "{other}拿私事要挟{me}，{me}给了钱。",
        "lean": {
          "caution": 1300
        },
        "effects": {
          "mine": {
            "rivalry": 1500,
            "fear": 800,
            "trust": -2000
          },
          "theirs": {
            "fear": -300
          },
          "coins": {
            "with": "other",
            "pay": 3
          },
          "stress": 100
        }
      },
      {
        "id": "tell",
        "label": "自己先把事情说出去",
        "past": "{other}拿私事要挟{me}，{me}索性自己把事情说了出去。",
        "lean": {
          "loyalty": 900,
          "caution": -800
        },
        "effects": {
          "temper": {
            "caution": -300
          },
          "renown": -25,
          "mine": {
            "trust": -2000,
            "rivalry": 1000
          },
          "stress": -60
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{other}要挟过{me}的事也传了出来，人们都站在{me}这边。",
          "effects": {
            "renown": 50
          }
        }
      },
      {
        "id": "threaten",
        "label": "反过来吓住对方",
        "past": "{other}拿私事要挟{me}，反被{me}吓住了。",
        "lean": {
          "ambition": 1100,
          "empathy": -700
        },
        "effects": {
          "temper": {
            "empathy": -200,
            "ambition": 200
          },
          "mine": {
            "rivalry": 1000,
            "trust": -2000
          },
          "theirs": {
            "fear": 2500,
            "rivalry": 1500
          },
          "energy": 150
        },
        "echo": {
          "after": 24,
          "spread": 60,
          "text": "{other}缓过劲来，把{me}的私事连同那天的威吓一起抖了出来。",
          "effects": {
            "renown": -60,
            "stress": 80
          }
        }
      }
    ]
  },
  {
    "id": "heirloom",
    "title": "看家本领",
    "body": "{other}年事已高，关上门对你说，想把一辈子的本领传给你，只是要你立誓，日后也要传下去。",
    "from": 120,
    "to": 479,
    "every": 120,
    "cast": null,
    "kind": "visit",
    "options": [
      {
        "id": "vow",
        "label": "跪下立誓",
        "past": "{me}在{other}面前立誓，接下了看家本领。",
        "lean": {
          "loyalty": 1500
        },
        "effects": {
          "temper": {
            "loyalty": 300
          },
          "mine": {
            "trust": 1500,
            "affection": 1000,
            "obligation": 2000
          },
          "theirs": {
            "trust": 1500,
            "affection": 1000
          },
          "energy": 250,
          "xp": {
            "skill": "theirs",
            "amount": 200
          },
          "bond": "master"
        },
        "echo": {
          "after": 60,
          "spread": 60,
          "text": "{other}看{me}练完一遍，点了点头，说可以放心了。",
          "effects": {
            "renown": 30,
            "stress": -120
          },
          "alone": {
            "text": "{me}练到一半忽然停下。这一招，{other}当年也总在这里停一停。",
            "effects": {
              "stress": -60,
              "xp": {
                "skill": "best",
                "amount": 100
              }
            }
          }
        }
      },
      {
        "id": "learn",
        "label": "愿意学，不肯立誓",
        "past": "{me}随{other}学了几手，没有立誓。",
        "lean": {
          "curiosity": 1100
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "theirs": {
            "trust": -300
          },
          "energy": 200,
          "xp": {
            "skill": "theirs",
            "amount": 100
          }
        }
      },
      {
        "id": "refuse",
        "label": "说自己另有打算",
        "past": "{me}对{other}说自己另有打算，没有接下看家本领。",
        "lean": {
          "ambition": 1000,
          "loyalty": -800
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "theirs": {
            "trust": -800,
            "affection": -500
          },
          "xp": {
            "skill": "best",
            "amount": 60
          }
        },
        "echo": {
          "after": 60,
          "spread": 60,
          "text": "{other}把本领传给了别人，见到{me}时笑了笑，没有再提。",
          "effects": {
            "stress": 80
          },
          "alone": {
            "text": "{other}的看家本领没有人接着练。{me}后来才明白那天推掉的是什么。",
            "effects": {
              "temper": {
                "loyalty": 200
              },
              "stress": 200
            }
          }
        }
      }
    ]
  },
  {
    "id": "scolded",
    "title": "挨训",
    "body": "{other}板着脸，说你这阵子太不像话，罚你把功课从头做一遍。",
    "from": 60,
    "to": 155,
    "every": 48,
    "cast": null,
    "kind": "visit",
    "options": [
      {
        "id": "obey",
        "label": "老老实实重做",
        "past": "{me}挨了{other}的训，老老实实把功课重做一遍。",
        "lean": {
          "caution": 900,
          "loyalty": 900
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "mine": {
            "fear": 400
          },
          "theirs": {
            "trust": 500
          },
          "energy": 150,
          "xp": {
            "skill": "theirs",
            "amount": 80
          }
        }
      },
      {
        "id": "argue",
        "label": "顶嘴",
        "past": "{me}挨了{other}的训，当场顶了嘴。",
        "lean": {
          "ambition": 1100,
          "caution": -900
        },
        "effects": {
          "temper": {
            "ambition": 300,
            "caution": -200
          },
          "theirs": {
            "trust": -400
          },
          "stress": 60
        },
        "echo": {
          "after": 120,
          "spread": 60,
          "text": "{other}笑着对人说，{me}小时候就敢跟自己顶嘴。",
          "effects": {
            "mine": {
              "affection": 800
            },
            "theirs": {
              "affection": 500
            },
            "stress": -80
          }
        }
      },
      {
        "id": "sneak",
        "label": "翻墙溜出去玩",
        "past": "{me}挨了{other}的训，翻墙溜出去玩了一天。",
        "lean": {
          "curiosity": 1300
        },
        "effects": {
          "temper": {
            "curiosity": 300
          },
          "theirs": {
            "trust": -500
          },
          "hurt": 60,
          "stress": -150
        }
      }
    ]
  },
  {
    "id": "outing",
    "title": "难得的一天",
    "body": "{other}推掉了别的事，说今天一整天都归你，想去哪里都行。",
    "from": 60,
    "to": 155,
    "every": 48,
    "cast": null,
    "kind": "visit",
    "options": [
      {
        "id": "match",
        "label": "去看人比武",
        "past": "{other}带{me}去看了一天比武。",
        "lean": {
          "ambition": 1000
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "mine": {
            "affection": 800
          },
          "theirs": {
            "affection": 500
          },
          "xp": {
            "skill": "taijutsu",
            "amount": 80
          }
        }
      },
      {
        "id": "market",
        "label": "去集市，什么都看看",
        "past": "{other}带{me}逛了一天集市。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "temper": {
            "curiosity": 300
          },
          "mine": {
            "affection": 1000
          },
          "theirs": {
            "affection": 500
          },
          "stress": -200
        }
      },
      {
        "id": "stories",
        "label": "哪儿也不去，听{other}讲从前",
        "past": "{me}缠着{other}讲了一天从前的事。",
        "lean": {
          "empathy": 900,
          "loyalty": 600
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "mine": {
            "affection": 1500,
            "trust": 500
          },
          "theirs": {
            "affection": 800
          },
          "xp": {
            "skill": "scholarship",
            "amount": 60
          }
        },
        "echo": {
          "after": 180,
          "spread": 120,
          "text": "{me}把小时候听{other}讲过的事，又讲给了别人听。",
          "effects": {
            "temper": {
              "loyalty": 200
            },
            "stress": -120
          },
          "alone": {
            "text": "{me}把小时候听{other}讲过的事，又讲给了别人听，讲到一半停了很久。",
            "effects": {
              "temper": {
                "empathy": 200
              },
              "stress": 60
            }
          }
        }
      }
    ]
  },
  {
    "id": "rescued",
    "title": "替你出头的人",
    "body": "几个大孩子把你堵在墙角。{other}冲进来挡在你前面，挨了几下，回头问你有没有事。",
    "from": 60,
    "to": 167,
    "every": null,
    "cast": null,
    "kind": "visit",
    "options": [
      {
        "id": "join",
        "label": "站到{other}身边一起打",
        "past": "{other}替{me}出头，{me}也站上前去，两人都挂了彩。",
        "lean": {
          "ambition": 600,
          "caution": -1100
        },
        "effects": {
          "temper": {
            "caution": -300
          },
          "renown": 10,
          "mine": {
            "trust": 1500,
            "affection": 1500
          },
          "theirs": {
            "trust": 2000,
            "affection": 1500
          },
          "hurt": 120
        }
      },
      {
        "id": "thank",
        "label": "道谢，说以后会还",
        "past": "{other}替{me}出头，{me}说以后一定会还。",
        "lean": {
          "loyalty": 1300
        },
        "effects": {
          "temper": {
            "loyalty": 300
          },
          "mine": {
            "trust": 1500,
            "affection": 1200,
            "obligation": 2000
          },
          "theirs": {
            "trust": 800,
            "affection": 800
          }
        },
        "echo": {
          "after": 120,
          "spread": 120,
          "text": "{me}找到{other}，把小时候欠下的那份情还上了。",
          "effects": {
            "renown": 25,
            "mine": {
              "obligation": -2000
            },
            "theirs": {
              "trust": 1500,
              "affection": 1200
            },
            "stress": -100
          }
        }
      },
      {
        "id": "deny",
        "label": "嘴硬，说不用帮",
        "past": "{other}替{me}出头，{me}却说自己不用帮。",
        "lean": {
          "ambition": 1000,
          "empathy": -700
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "theirs": {
            "trust": -500,
            "rivalry": 300
          },
          "stress": 60
        }
      }
    ]
  },
  {
    "id": "coming-of-age",
    "title": "成年礼",
    "body": "十六岁这天，长辈们让你在众人面前说一句自己的志向。",
    "from": 192,
    "to": 203,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "arms",
        "label": "愿以本领护住家里",
        "past": "{me}在成年礼上说，愿以本领护住家里人。",
        "lean": {
          "ambition": 600,
          "loyalty": 600
        },
        "effects": {
          "temper": {
            "loyalty": 300
          },
          "renown": 20,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "heal",
        "label": "愿学会救人",
        "past": "{me}在成年礼上说，愿学会救人。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "temper": {
            "empathy": 400
          },
          "renown": 20,
          "xp": {
            "skill": "medicine",
            "amount": 10
          }
        }
      },
      {
        "id": "make",
        "label": "愿学成一门手艺与学问",
        "past": "{me}在成年礼上说，愿学成一门手艺与学问。",
        "lean": {
          "curiosity": 1300
        },
        "effects": {
          "temper": {
            "curiosity": 400
          },
          "renown": 20,
          "xp": {
            "skill": "scholarship",
            "amount": 10
          }
        }
      },
      {
        "id": "far",
        "label": "想出去走一走看看",
        "past": "{me}在成年礼上说，想出去走一走看看。",
        "lean": {
          "curiosity": 600,
          "caution": -900
        },
        "effects": {
          "temper": {
            "ambition": 300,
            "caution": -200
          },
          "renown": 20,
          "xp": {
            "skill": "administration",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-ambition-talk",
    "title": "长大以后",
    "body": "躺在草坡上，{other}问你将来想做什么样的人。",
    "from": 144,
    "to": 191,
    "every": null,
    "cast": "playmate",
    "kind": "childhood",
    "options": [
      {
        "id": "strong",
        "label": "做没人敢欺负的人",
        "past": "{me}对{other}说，将来要做没人敢欺负的人。",
        "lean": {
          "ambition": 1200
        },
        "effects": {
          "temper": {
            "ambition": 300
          },
          "theirs": {
            "trust": 300
          },
          "stress": -60
        },
        "echo": {
          "after": 120,
          "spread": 60,
          "text": "{me}还记得草坡上对{other}说的话，不肯认输。",
          "effects": {
            "temper": {
              "ambition": 200
            }
          }
        }
      },
      {
        "id": "help",
        "label": "做能帮上人的人",
        "past": "{me}对{other}说，将来想帮得上人。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "temper": {
            "empathy": 300
          },
          "theirs": {
            "affection": 500
          },
          "stress": -60
        },
        "echo": {
          "after": 120,
          "spread": 60,
          "text": "{me}还记得草坡上对{other}说的话，停下来帮了人一把。",
          "effects": {
            "temper": {
              "empathy": 200
            },
            "renown": 15
          }
        }
      },
      {
        "id": "unsure",
        "label": "说还没想好",
        "past": "{me}对{other}说还没想好，两个人看了半天云。",
        "lean": {
          "caution": 600
        },
        "effects": {
          "temper": {
            "curiosity": 150
          },
          "theirs": {
            "affection": 300
          },
          "stress": -150
        }
      }
    ]
  },
  {
    "id": "kid-ant-road",
    "title": "蚂蚁搬家",
    "body": "墙根下的蚂蚁排成长长一队。",
    "from": 72,
    "to": 119,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "watch",
        "label": "趴着看一下午",
        "past": "{me}趴在墙根看蚂蚁搬了一下午家。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "temper": {
            "curiosity": 300
          },
          "xp": {
            "skill": "scholarship",
            "amount": 10
          }
        }
      },
      {
        "id": "block",
        "label": "放块石头看它们怎么绕",
        "past": "{me}放了块石头，看蚂蚁怎么绕过去。",
        "lean": {
          "ambition": 800
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "xp": {
            "skill": "administration",
            "amount": 10
          }
        }
      },
      {
        "id": "crumb",
        "label": "掰点饼渣给它们",
        "past": "{me}掰了饼渣放在蚂蚁队边上。",
        "lean": {
          "empathy": 1100
        },
        "effects": {
          "temper": {
            "empathy": 250
          },
          "stress": -60,
          "xp": {
            "skill": "medicine",
            "amount": 5
          }
        }
      }
    ]
  },
  {
    "id": "kid-barter",
    "title": "拿旧东西换新东西",
    "body": "走村的货郎放下担子，说可以拿旧东西换。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "haggle",
        "label": "讨价还价半天",
        "past": "{me}同货郎讨价还价，换回一截好墨。",
        "lean": {
          "ambition": 900
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "xp": {
            "skill": "administration",
            "amount": 15
          }
        }
      },
      {
        "id": "tools",
        "label": "换一把小刻刀",
        "past": "{me}用攒下的铜片换了一把小刻刀。",
        "lean": {
          "curiosity": 600,
          "caution": 500
        },
        "effects": {
          "xp": {
            "skill": "craft",
            "amount": 15
          }
        }
      },
      {
        "id": "give",
        "label": "帮货郎看着担子",
        "past": "{me}帮货郎看了半天担子，什么也没换。",
        "lean": {
          "empathy": 1000
        },
        "effects": {
          "temper": {
            "empathy": 250
          },
          "renown": 10
        }
      }
    ]
  },
  {
    "id": "kid-bee-sting",
    "title": "撞上蜂窝",
    "body": "摘果子时，头顶的蜂窝晃了一下。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "still",
        "label": "一动不动等蜂散开",
        "past": "{me}屏住气一动不动，等蜂群散开。",
        "lean": {
          "caution": 1100
        },
        "effects": {
          "temper": {
            "caution": 300
          },
          "xp": {
            "skill": "genjutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "dash",
        "label": "拔腿就跑",
        "past": "{me}跑得飞快，只挨了一下蜇。",
        "lean": {
          "caution": -500
        },
        "effects": {
          "hurt": 40,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "mud",
        "label": "挖湿泥敷在蜇处",
        "past": "{me}挖了把湿泥敷在蜇处，回去问清了该用什么药草。",
        "lean": {
          "curiosity": 900
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "hurt": 40,
          "xp": {
            "skill": "medicine",
            "amount": 15
          }
        }
      }
    ]
  },
  {
    "id": "kid-bigger-kid",
    "title": "大孩子来占地方",
    "body": "几个大孩子要占你们常玩的空地，{other}看着你。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": "playmate",
    "kind": "childhood",
    "options": [
      {
        "id": "stand",
        "label": "站出来讲理",
        "past": "{me}站在{other}前面和大孩子们讲理，分出一半地方。",
        "lean": {
          "ambition": 700,
          "empathy": 600
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "renown": 15,
          "theirs": {
            "trust": 600
          },
          "xp": {
            "skill": "administration",
            "amount": 15
          }
        }
      },
      {
        "id": "leave",
        "label": "拉着{other}换个地方",
        "past": "{me}拉着{other}换了个地方玩。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "temper": {
            "caution": 300
          },
          "theirs": {
            "trust": 200
          }
        }
      },
      {
        "id": "tell",
        "label": "回去叫大人",
        "past": "{me}跑回去叫了大人来。",
        "lean": {
          "loyalty": 800
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "theirs": {
            "affection": 200
          },
          "xp": {
            "skill": "administration",
            "amount": 5
          }
        }
      }
    ]
  },
  {
    "id": "kid-bigger-task",
    "title": "头一回独自跑腿",
    "body": "{other}把一包东西交给你，让你送到村子另一头。",
    "from": 144,
    "to": 191,
    "every": null,
    "cast": "parent",
    "kind": "childhood",
    "options": [
      {
        "id": "careful",
        "label": "走大路，仔细送到",
        "past": "{me}头一回独自跑腿，把东西稳稳送到。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "temper": {
            "caution": 300
          },
          "theirs": {
            "trust": 800
          },
          "xp": {
            "skill": "administration",
            "amount": 10
          }
        }
      },
      {
        "id": "short",
        "label": "抄小路试试脚力",
        "past": "{me}抄小路翻墙过沟，早早送到，衣服划了个口子。",
        "lean": {
          "caution": -1000
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "theirs": {
            "trust": 300
          },
          "hurt": 40,
          "xp": {
            "skill": "taijutsu",
            "amount": 15
          }
        }
      },
      {
        "id": "chat",
        "label": "顺路和沿途的人聊天",
        "past": "{me}送东西时一路和人聊天，天黑才回来。",
        "lean": {
          "empathy": 900
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "renown": 10,
          "theirs": {
            "trust": -200
          },
          "xp": {
            "skill": "scholarship",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-broken-jar",
    "title": "打破了瓦罐",
    "body": "你追蜻蜓时撞倒了瓦罐。{other}还没有回来。",
    "from": 72,
    "to": 119,
    "every": null,
    "cast": "parent",
    "kind": "childhood",
    "options": [
      {
        "id": "own",
        "label": "等{other}回来自己说",
        "past": "{me}守着碎片，等{other}回来认了错。",
        "lean": {
          "loyalty": 1100
        },
        "effects": {
          "temper": {
            "loyalty": 300
          },
          "theirs": {
            "trust": 700
          },
          "stress": 60
        }
      },
      {
        "id": "glue",
        "label": "试着把碎片拼起来",
        "past": "{me}用米浆把瓦罐拼了半天。",
        "lean": {
          "curiosity": 900
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "xp": {
            "skill": "craft",
            "amount": 10
          }
        }
      },
      {
        "id": "blame",
        "label": "说是野猫撞的",
        "past": "{me}说瓦罐是野猫撞的。",
        "lean": {
          "loyalty": -1100,
          "caution": 700
        },
        "effects": {
          "temper": {
            "loyalty": -300
          },
          "theirs": {
            "trust": -200
          }
        }
      }
    ]
  },
  {
    "id": "kid-chores",
    "title": "帮家里做事",
    "body": "{other}忙得顾不上吃饭，问你能不能搭把手。",
    "from": 72,
    "to": 119,
    "every": null,
    "cast": "parent",
    "kind": "childhood",
    "options": [
      {
        "id": "water",
        "label": "抢着去挑水",
        "past": "{me}帮{other}挑了一下午的水。",
        "lean": {
          "empathy": 900,
          "loyalty": 700
        },
        "effects": {
          "temper": {
            "loyalty": 250
          },
          "theirs": {
            "trust": 500
          },
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "sort",
        "label": "蹲在旁边分拣草药",
        "past": "{me}帮{other}分了一筐草药。",
        "lean": {
          "curiosity": 900
        },
        "effects": {
          "temper": {
            "curiosity": 150
          },
          "theirs": {
            "affection": 300
          },
          "xp": {
            "skill": "medicine",
            "amount": 10
          }
        }
      },
      {
        "id": "slip",
        "label": "做一半就溜去玩",
        "past": "{me}帮{other}做了一半就溜走了。",
        "lean": {
          "curiosity": 700,
          "loyalty": -900
        },
        "effects": {
          "temper": {
            "loyalty": -200
          },
          "theirs": {
            "trust": -300
          },
          "stress": -100
        }
      }
    ]
  },
  {
    "id": "kid-compare",
    "title": "和同龄人比本事",
    "body": "{other}这阵子长进很快，练功时总压你一头。",
    "from": 144,
    "to": 191,
    "every": null,
    "cast": "playmate",
    "kind": "childhood",
    "options": [
      {
        "id": "grind",
        "label": "早晚加练",
        "past": "{me}不服{other}，早晚各加练一回。",
        "lean": {
          "ambition": 1300
        },
        "effects": {
          "temper": {
            "ambition": 400
          },
          "theirs": {
            "trust": 200
          },
          "energy": 200,
          "stress": 100,
          "xp": {
            "skill": "best",
            "amount": 15
          }
        }
      },
      {
        "id": "ask",
        "label": "直接请{other}指点",
        "past": "{me}开口请{other}指点，两个人对练了一下午。",
        "lean": {
          "empathy": 700,
          "curiosity": 700
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "theirs": {
            "affection": 600,
            "trust": 500
          },
          "xp": {
            "skill": "theirs",
            "amount": 10
          }
        }
      },
      {
        "id": "own",
        "label": "去练自己拿手的别样",
        "past": "{me}不和{other}争，另练起自己拿手的。",
        "lean": {
          "caution": 700,
          "ambition": -500
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": -80,
          "xp": {
            "skill": "scholarship",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-count-coins",
    "title": "数铜钱",
    "body": "桌上散着几枚铜钱，是家里这个月要用的。",
    "from": 72,
    "to": 119,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "count",
        "label": "一枚一枚数清楚",
        "past": "{me}把铜钱数了三遍，记下数目。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "temper": {
            "caution": 250
          },
          "xp": {
            "skill": "administration",
            "amount": 10
          }
        }
      },
      {
        "id": "stack",
        "label": "码成高塔",
        "past": "{me}把铜钱码成一座小塔。",
        "lean": {
          "curiosity": 700
        },
        "effects": {
          "stress": -60,
          "xp": {
            "skill": "craft",
            "amount": 10
          }
        }
      },
      {
        "id": "leave",
        "label": "不去碰",
        "past": "{me}看了看铜钱，没有伸手。",
        "lean": {
          "loyalty": 900
        },
        "effects": {
          "temper": {
            "loyalty": 250
          },
          "xp": {
            "skill": "scholarship",
            "amount": 5
          }
        }
      }
    ]
  },
  {
    "id": "kid-craft-shop",
    "title": "匠人铺子招帮手",
    "body": "村里的匠人问你要不要下午来铺子里打打下手。",
    "from": 144,
    "to": 191,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "stay",
        "label": "日日去打下手",
        "past": "{me}在匠人铺子里打了一季下手。",
        "lean": {
          "caution": 600,
          "curiosity": 700
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "energy": 150,
          "xp": {
            "skill": "craft",
            "amount": 25
          }
        }
      },
      {
        "id": "once",
        "label": "去看几天就好",
        "past": "{me}去匠人铺子看了几天热闹。",
        "lean": {
          "curiosity": 600
        },
        "effects": {
          "temper": {
            "curiosity": 150
          },
          "stress": -60,
          "xp": {
            "skill": "scholarship",
            "amount": 10
          }
        }
      },
      {
        "id": "train",
        "label": "还是去练功场",
        "past": "{me}谢过匠人，把下午都留给练功。",
        "lean": {
          "ambition": 1100
        },
        "effects": {
          "temper": {
            "ambition": 300
          },
          "energy": 150,
          "xp": {
            "skill": "best",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-dare",
    "title": "玩伴打赌",
    "body": "{other}指着村口最高的那棵树，说谁先摸到顶谁做头儿。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": "playmate",
    "kind": "childhood",
    "options": [
      {
        "id": "climb",
        "label": "爬上去",
        "past": "{me}和{other}比爬树，手脚并用摸到了顶。",
        "lean": {
          "ambition": 1000,
          "caution": -900
        },
        "effects": {
          "temper": {
            "ambition": 300
          },
          "renown": 10,
          "theirs": {
            "affection": 300
          },
          "hurt": 40,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "judge",
        "label": "提议改比别的",
        "past": "{me}说服{other}改比谁认得的树多。",
        "lean": {
          "curiosity": 900,
          "caution": 700
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "theirs": {
            "trust": 300
          },
          "xp": {
            "skill": "scholarship",
            "amount": 10
          }
        }
      },
      {
        "id": "cheer",
        "label": "让{other}去爬，自己在下面接应",
        "past": "{me}在树下给{other}指落脚的地方。",
        "lean": {
          "empathy": 900
        },
        "effects": {
          "temper": {
            "empathy": 250
          },
          "theirs": {
            "trust": 700
          },
          "xp": {
            "skill": "administration",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-first-knife",
    "title": "第一次削东西",
    "body": "{other}递给你一把小刀和一截软木，说可以试试，但要慢。",
    "from": 72,
    "to": 119,
    "every": null,
    "cast": "parent",
    "kind": "childhood",
    "options": [
      {
        "id": "toy",
        "label": "削一个小木偶",
        "past": "{me}在{other}看着下削出一个歪脸的小木偶。",
        "lean": {
          "curiosity": 800
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "mine": {
            "affection": 400
          },
          "xp": {
            "skill": "craft",
            "amount": 10
          }
        }
      },
      {
        "id": "pin",
        "label": "照样子削几根木钉",
        "past": "{me}照着样子削出一把粗细不齐的木钉。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "temper": {
            "caution": 250
          },
          "xp": {
            "skill": "craft",
            "amount": 15
          }
        }
      },
      {
        "id": "swing",
        "label": "拿着刀比划招式",
        "past": "{me}拿着小刀比划招式，被{other}收走了刀。",
        "lean": {
          "ambition": 900,
          "caution": -1000
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "theirs": {
            "trust": -200
          },
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-first-medicine",
    "title": "有人扭了脚",
    "body": "{other}练功时扭了脚，一时找不到大人。",
    "from": 144,
    "to": 191,
    "every": null,
    "cast": "playmate",
    "kind": "childhood",
    "options": [
      {
        "id": "bind",
        "label": "照记得的样子缠好",
        "past": "{me}照记得的样子替{other}缠好脚踝。",
        "lean": {
          "empathy": 800,
          "curiosity": 600
        },
        "effects": {
          "temper": {
            "empathy": 250
          },
          "theirs": {
            "trust": 700,
            "affection": 400
          },
          "xp": {
            "skill": "medicine",
            "amount": 20
          }
        }
      },
      {
        "id": "carry",
        "label": "背{other}回去",
        "past": "{me}把{other}一路背回了家。",
        "lean": {
          "loyalty": 1100
        },
        "effects": {
          "temper": {
            "loyalty": 300
          },
          "theirs": {
            "affection": 800
          },
          "energy": 150,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "run",
        "label": "跑去找会治的人",
        "past": "{me}跑去请来了会治跌打的人。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "mine": {
            "trust": 200
          },
          "theirs": {
            "trust": 400
          }
        }
      }
    ]
  },
  {
    "id": "kid-hard-talk",
    "title": "和长辈顶撞",
    "body": "{other}说你年纪不小了，该收收心。你觉得这话不公道。",
    "from": 144,
    "to": 191,
    "every": null,
    "cast": "parent",
    "kind": "childhood",
    "options": [
      {
        "id": "listen",
        "label": "先听完再回话",
        "past": "{me}听完{other}的话，才说出自己的想法。",
        "lean": {
          "caution": 800,
          "empathy": 600
        },
        "effects": {
          "temper": {
            "caution": 200,
            "empathy": 200
          },
          "mine": {
            "trust": 300
          },
          "theirs": {
            "trust": 700
          }
        }
      },
      {
        "id": "slam",
        "label": "摔门出去",
        "past": "{me}和{other}吵了一场，摔门出去。",
        "lean": {
          "ambition": 900,
          "caution": -900
        },
        "effects": {
          "temper": {
            "ambition": 300
          },
          "mine": {
            "affection": -300
          },
          "theirs": {
            "trust": -600
          },
          "stress": 80
        },
        "echo": {
          "after": 60,
          "spread": 48,
          "text": "{me}想起当年摔过的那扇门，回去向{other}认了错。",
          "effects": {
            "theirs": {
              "trust": 700,
              "affection": 500
            },
            "stress": -100
          }
        }
      },
      {
        "id": "yield",
        "label": "低头答应下来",
        "past": "{me}低头应了{other}的话。",
        "lean": {
          "loyalty": 1200
        },
        "effects": {
          "temper": {
            "loyalty": 300
          },
          "theirs": {
            "trust": 400
          },
          "stress": 60
        }
      }
    ]
  },
  {
    "id": "kid-herbs",
    "title": "上山认草药",
    "body": "{other}要进山采药，问你跟不跟。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": "parent",
    "kind": "childhood",
    "options": [
      {
        "id": "name",
        "label": "一样样记住名字",
        "past": "{me}跟{other}进山，认下了一篮草药。",
        "lean": {
          "curiosity": 800,
          "empathy": 600
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "theirs": {
            "affection": 300
          },
          "xp": {
            "skill": "medicine",
            "amount": 15
          }
        }
      },
      {
        "id": "carry",
        "label": "抢着背篓子",
        "past": "{me}背着药篓走了一整天山路。",
        "lean": {
          "loyalty": 1000
        },
        "effects": {
          "temper": {
            "loyalty": 250
          },
          "theirs": {
            "trust": 600
          },
          "energy": 150,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "stay",
        "label": "留下看家",
        "past": "{me}留在家里看门，把院子扫了一遍。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "xp": {
            "skill": "craft",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-hide-seek",
    "title": "捉迷藏",
    "body": "{other}喊你玩捉迷藏，输的人要去井边打水。",
    "from": 72,
    "to": 119,
    "every": null,
    "cast": "playmate",
    "kind": "childhood",
    "options": [
      {
        "id": "hide",
        "label": "钻进柴堆屏住气",
        "past": "{me}在柴堆里屏气躲了很久，{other}怎么也找不到。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "theirs": {
            "affection": 400
          },
          "xp": {
            "skill": "genjutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "run",
        "label": "不躲，绕着跑给{other}追",
        "past": "{me}绕着院子跑，让{other}追得满头是汗。",
        "lean": {
          "caution": -900
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "theirs": {
            "affection": 500
          },
          "stress": -100,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "yield",
        "label": "故意让{other}赢",
        "past": "{me}故意让{other}赢了一回，自己去打水。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "temper": {
            "empathy": 300
          },
          "theirs": {
            "affection": 600,
            "trust": 400
          }
        }
      }
    ]
  },
  {
    "id": "kid-kite",
    "title": "做一只风筝",
    "body": "春风起了，{other}说可以一起扎只风筝。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": "parent",
    "kind": "childhood",
    "options": [
      {
        "id": "frame",
        "label": "自己削竹骨",
        "past": "{me}削竹骨扎了一只能飞的风筝。",
        "lean": {
          "curiosity": 700
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "mine": {
            "affection": 500
          },
          "xp": {
            "skill": "craft",
            "amount": 20
          }
        }
      },
      {
        "id": "paint",
        "label": "在纸上画一张大脸",
        "past": "{me}在风筝上画了一张瞪眼的大脸。",
        "lean": {
          "curiosity": 500,
          "ambition": 400
        },
        "effects": {
          "mine": {
            "affection": 600
          },
          "theirs": {
            "affection": 400
          },
          "xp": {
            "skill": "genjutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "fly",
        "label": "只管拉着线跑",
        "past": "{me}拉着风筝线跑遍了田埂。",
        "lean": {
          "caution": -800
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "theirs": {
            "affection": 300
          },
          "stress": -150,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-lantern-night",
    "title": "灯节夜里",
    "body": "灯节这晚，街上的人挤到看不见脚。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "show",
        "label": "挤到前面看耍把式",
        "past": "{me}挤到最前面看人耍把式，回家学了两下。",
        "lean": {
          "ambition": 600,
          "caution": -500
        },
        "effects": {
          "temper": {
            "ambition": 150
          },
          "stress": -100,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "riddle",
        "label": "猜灯谜",
        "past": "{me}猜中了几条灯谜。",
        "lean": {
          "curiosity": 1100
        },
        "effects": {
          "temper": {
            "curiosity": 250
          },
          "renown": 5,
          "xp": {
            "skill": "scholarship",
            "amount": 15
          }
        }
      },
      {
        "id": "small",
        "label": "领着走丢的小孩找家人",
        "past": "{me}牵着一个走丢的小孩找到了家里人。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "temper": {
            "empathy": 300
          },
          "renown": 15
        }
      }
    ]
  },
  {
    "id": "kid-letters",
    "title": "认字",
    "body": "{other}翻出一本旧账簿，说想学认字可以从这上头学起。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": "parent",
    "kind": "childhood",
    "options": [
      {
        "id": "learn",
        "label": "每天认几个",
        "past": "{me}跟着{other}对着旧账簿认字。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "temper": {
            "curiosity": 300
          },
          "theirs": {
            "trust": 400
          },
          "energy": 100,
          "xp": {
            "skill": "scholarship",
            "amount": 20
          }
        }
      },
      {
        "id": "sums",
        "label": "只学记账算数",
        "past": "{me}跟着{other}学了记账。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "xp": {
            "skill": "administration",
            "amount": 15
          }
        }
      },
      {
        "id": "draw",
        "label": "在页边画小人",
        "past": "{me}在账簿页边画满了小人。",
        "lean": {
          "curiosity": 400,
          "loyalty": -600
        },
        "effects": {
          "theirs": {
            "trust": -200
          },
          "stress": -80,
          "xp": {
            "skill": "genjutsu",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-long-walk",
    "title": "跟着走一趟远路",
    "body": "{other}要去邻近的镇子办事，愿意带上你。",
    "from": 144,
    "to": 191,
    "every": null,
    "cast": "parent",
    "kind": "childhood",
    "options": [
      {
        "id": "road",
        "label": "记路认地形",
        "past": "{me}跟{other}走了一趟远路，把地形记在心里。",
        "lean": {
          "curiosity": 1000
        },
        "effects": {
          "temper": {
            "curiosity": 300
          },
          "mine": {
            "affection": 500
          },
          "theirs": {
            "trust": 300
          },
          "xp": {
            "skill": "scholarship",
            "amount": 15
          }
        }
      },
      {
        "id": "deal",
        "label": "看{other}怎么同人打交道",
        "past": "{me}看着{other}和镇上的人打交道，学了几分。",
        "lean": {
          "ambition": 800
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "theirs": {
            "trust": 300
          },
          "xp": {
            "skill": "administration",
            "amount": 20
          }
        }
      },
      {
        "id": "pack",
        "label": "一路替{other}背行李",
        "past": "{me}一路替{other}背着行李。",
        "lean": {
          "loyalty": 1000
        },
        "effects": {
          "temper": {
            "loyalty": 300
          },
          "theirs": {
            "affection": 700,
            "trust": 500
          },
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-lost-goat",
    "title": "邻家的羊跑了",
    "body": "邻家的羊挣开绳子往后山跑，主人腿脚不好。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "chase",
        "label": "追上山去",
        "past": "{me}追着羊跑了半座山，拽着绳子牵回来。",
        "lean": {
          "caution": -700,
          "loyalty": 600
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "renown": 15,
          "energy": 150,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "lure",
        "label": "拿菜叶慢慢引",
        "past": "{me}拿着菜叶蹲了很久，把羊引了回来。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "renown": 10,
          "xp": {
            "skill": "genjutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "call",
        "label": "去喊别人来帮忙",
        "past": "{me}跑去喊来几个大人围羊。",
        "lean": {
          "empathy": 600
        },
        "effects": {
          "temper": {
            "empathy": 150
          },
          "renown": 5,
          "xp": {
            "skill": "administration",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-market-lost",
    "title": "集市上走散",
    "body": "集市人多，你一回头找不到{other}了。",
    "from": 72,
    "to": 119,
    "every": null,
    "cast": "parent",
    "kind": "childhood",
    "options": [
      {
        "id": "stay",
        "label": "站在原地等",
        "past": "{me}在集市走散后站在原地，等到{other}找回来。",
        "lean": {
          "caution": 1100
        },
        "effects": {
          "temper": {
            "caution": 300
          },
          "mine": {
            "trust": 500
          }
        }
      },
      {
        "id": "ask",
        "label": "向摊主打听",
        "past": "{me}一个个摊主问过去，找到了{other}。",
        "lean": {
          "empathy": 500,
          "ambition": 600
        },
        "effects": {
          "temper": {
            "ambition": 150
          },
          "renown": 5,
          "xp": {
            "skill": "administration",
            "amount": 10
          }
        }
      },
      {
        "id": "wander",
        "label": "趁机自己逛一圈",
        "past": "{me}趁走散自己逛了一圈，把{other}急坏了。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "temper": {
            "curiosity": 300
          },
          "theirs": {
            "trust": -400
          },
          "stress": -100
        }
      }
    ]
  },
  {
    "id": "kid-night-dark",
    "title": "夜里怕黑",
    "body": "半夜你醒来，听见屋外有响动。",
    "from": 72,
    "to": 119,
    "every": null,
    "cast": "parent",
    "kind": "childhood",
    "options": [
      {
        "id": "call",
        "label": "叫醒{other}",
        "past": "{me}夜里叫醒{other}，两个人一起出去看，原来是风吹倒了扫帚。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "mine": {
            "trust": 600
          },
          "theirs": {
            "affection": 300
          }
        }
      },
      {
        "id": "look",
        "label": "自己提灯出去看",
        "past": "{me}自己提着灯出去看，原来是风吹倒了扫帚。",
        "lean": {
          "caution": -1200
        },
        "effects": {
          "temper": {
            "caution": -300
          },
          "renown": 5,
          "xp": {
            "skill": "genjutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "count",
        "label": "蒙在被子里数数",
        "past": "{me}蒙在被子里数数，数着数着睡着了。",
        "lean": {
          "curiosity": -300
        },
        "effects": {
          "stress": 40,
          "xp": {
            "skill": "scholarship",
            "amount": 5
          }
        }
      }
    ]
  },
  {
    "id": "kid-night-watch",
    "title": "第一次守夜",
    "body": "大人们让几个半大孩子跟着守一夜村口。",
    "from": 144,
    "to": 191,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "alert",
        "label": "整夜不合眼",
        "past": "{me}头一次守夜，整夜盯着村口的路。",
        "lean": {
          "caution": 1100
        },
        "effects": {
          "temper": {
            "caution": 300
          },
          "renown": 10,
          "energy": 150,
          "xp": {
            "skill": "genjutsu",
            "amount": 15
          }
        }
      },
      {
        "id": "ask",
        "label": "缠着老守夜人问东问西",
        "past": "{me}守夜时向老守夜人问了一夜旧事。",
        "lean": {
          "curiosity": 1100
        },
        "effects": {
          "temper": {
            "curiosity": 300
          },
          "xp": {
            "skill": "scholarship",
            "amount": 15
          }
        }
      },
      {
        "id": "doze",
        "label": "靠着墙打盹",
        "past": "{me}守夜时靠墙打了个盹，醒来被笑了一早上。",
        "lean": {
          "ambition": -800
        },
        "effects": {
          "temper": {
            "ambition": -150
          },
          "stress": 40
        }
      }
    ]
  },
  {
    "id": "kid-old-scroll",
    "title": "翻出一卷旧图",
    "body": "收拾屋子时，你翻出一卷画着步法的旧图。",
    "from": 144,
    "to": 191,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "practice",
        "label": "照着图一步步练",
        "past": "{me}照着旧图把步法练熟了。",
        "lean": {
          "ambition": 900
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "energy": 150,
          "xp": {
            "skill": "taijutsu",
            "amount": 15
          }
        }
      },
      {
        "id": "copy",
        "label": "临摹一份留着",
        "past": "{me}把旧图临了一份，顺手认了不少字。",
        "lean": {
          "curiosity": 900
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "xp": {
            "skill": "scholarship",
            "amount": 15
          }
        }
      },
      {
        "id": "return",
        "label": "原样收回去",
        "past": "{me}把旧图原样卷好收了回去。",
        "lean": {
          "caution": 800,
          "loyalty": 700
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "xp": {
            "skill": "genjutsu",
            "amount": 5
          }
        }
      }
    ]
  },
  {
    "id": "kid-old-well",
    "title": "井边的传闻",
    "body": "井边洗衣的人说，村后的老树洞里夜里会发亮。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "look",
        "label": "天黑前去看一看",
        "past": "{me}赶在天黑前去看老树洞，看见一窝发亮的菌子。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "temper": {
            "curiosity": 300
          },
          "stress": -60,
          "xp": {
            "skill": "scholarship",
            "amount": 10
          }
        }
      },
      {
        "id": "ask",
        "label": "向老人打听来历",
        "past": "{me}缠着村里的老人问清了树洞的来历。",
        "lean": {
          "empathy": 700,
          "caution": 600
        },
        "effects": {
          "temper": {
            "empathy": 150
          },
          "xp": {
            "skill": "administration",
            "amount": 10
          }
        }
      },
      {
        "id": "skip",
        "label": "不当一回事",
        "past": "{me}听过就算，照旧去玩。",
        "lean": {
          "curiosity": -800
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "stress": -80
        }
      }
    ]
  },
  {
    "id": "kid-puddle",
    "title": "雨后的水洼",
    "body": "雨刚停，门前积了一大片水。",
    "from": 72,
    "to": 119,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "leap",
        "label": "一口气跳过去",
        "past": "{me}退后几步，一口气跳过了水洼。",
        "lean": {
          "caution": -900
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "stress": -80,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "boat",
        "label": "折草叶当船",
        "past": "{me}折了几片草叶当船，看哪只漂得远。",
        "lean": {
          "curiosity": 900
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "xp": {
            "skill": "craft",
            "amount": 10
          }
        }
      },
      {
        "id": "mirror",
        "label": "蹲下来看水里的倒影",
        "past": "{me}对着水里的倒影试着不眨眼。",
        "lean": {
          "caution": 600
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "xp": {
            "skill": "genjutsu",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-quarrel",
    "title": "和玩伴拌嘴",
    "body": "{other}说你昨天耍赖，越说越大声。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": "playmate",
    "kind": "childhood",
    "options": [
      {
        "id": "talk",
        "label": "把事情说清楚",
        "past": "{me}和{other}一件件对清楚，末了笑了起来。",
        "lean": {
          "empathy": 900,
          "caution": 500
        },
        "effects": {
          "temper": {
            "empathy": 250
          },
          "theirs": {
            "trust": 600
          },
          "xp": {
            "skill": "administration",
            "amount": 10
          }
        }
      },
      {
        "id": "wrestle",
        "label": "摔一跤定输赢",
        "past": "{me}和{other}摔了一跤，两个人都沾了一身泥。",
        "lean": {
          "caution": -1000,
          "ambition": 600
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "theirs": {
            "affection": 200
          },
          "hurt": 40,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "cold",
        "label": "不理{other}",
        "past": "{me}好几天不理{other}。",
        "lean": {
          "empathy": -900
        },
        "effects": {
          "temper": {
            "empathy": -200
          },
          "theirs": {
            "affection": -500
          },
          "stress": 60
        }
      }
    ]
  },
  {
    "id": "kid-rain-day",
    "title": "一整天的雨",
    "body": "雨下了一整天，哪里也去不了。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "seals",
        "label": "在屋里练手印",
        "past": "{me}在屋里把手印翻来覆去练了一整天。",
        "lean": {
          "ambition": 1000
        },
        "effects": {
          "temper": {
            "ambition": 250
          },
          "energy": 100,
          "xp": {
            "skill": "ninjutsu",
            "amount": 15
          }
        }
      },
      {
        "id": "mend",
        "label": "翻出旧物件修一修",
        "past": "{me}翻出几样旧物件，一样样修好。",
        "lean": {
          "caution": 600,
          "curiosity": 500
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "xp": {
            "skill": "craft",
            "amount": 20
          }
        }
      },
      {
        "id": "dream",
        "label": "对着屋檐的水发呆",
        "past": "{me}对着屋檐滴下的水发了一天呆。",
        "lean": {
          "ambition": -700
        },
        "effects": {
          "stress": -120,
          "xp": {
            "skill": "genjutsu",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-secret-base",
    "title": "秘密据点",
    "body": "{other}带你看河湾后面一个废弃的窝棚，说从此是两个人的地方。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": "playmate",
    "kind": "childhood",
    "options": [
      {
        "id": "build",
        "label": "动手修屋顶",
        "past": "{me}和{other}搬了几天草把，把窝棚的屋顶补好了。",
        "lean": {
          "loyalty": 800
        },
        "effects": {
          "temper": {
            "loyalty": 250
          },
          "theirs": {
            "affection": 600,
            "trust": 500
          },
          "xp": {
            "skill": "craft",
            "amount": 15
          }
        }
      },
      {
        "id": "rules",
        "label": "立几条规矩",
        "past": "{me}替窝棚定了暗号和规矩。",
        "lean": {
          "ambition": 800
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "theirs": {
            "trust": 300
          },
          "xp": {
            "skill": "administration",
            "amount": 10
          }
        }
      },
      {
        "id": "share",
        "label": "叫上别的孩子一起",
        "past": "{me}把窝棚的事告诉了别的孩子，{other}气了两天。",
        "lean": {
          "empathy": 700,
          "loyalty": -900
        },
        "effects": {
          "temper": {
            "empathy": 200,
            "loyalty": -200
          },
          "theirs": {
            "trust": -500
          }
        }
      }
    ]
  },
  {
    "id": "kid-sick-friend",
    "title": "玩伴病了",
    "body": "{other}发热躺了好几天，出不来玩。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": "playmate",
    "kind": "childhood",
    "options": [
      {
        "id": "visit",
        "label": "天天去陪着",
        "past": "{me}天天去陪{other}说话，替换额上的布巾。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "temper": {
            "empathy": 300
          },
          "theirs": {
            "affection": 900,
            "trust": 600
          },
          "xp": {
            "skill": "medicine",
            "amount": 10
          }
        }
      },
      {
        "id": "pick",
        "label": "去摘一把野果送去",
        "past": "{me}翻过坡摘了一把野果送给{other}。",
        "lean": {
          "caution": -600,
          "loyalty": 600
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "theirs": {
            "affection": 600
          },
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "wait",
        "label": "等病好了再说",
        "past": "{me}等{other}病好了才去找人玩。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "theirs": {
            "affection": -200
          }
        }
      }
    ]
  },
  {
    "id": "kid-stories",
    "title": "睡前的旧事",
    "body": "油灯快灭了。{other}问你今晚想听什么。",
    "from": 72,
    "to": 119,
    "every": null,
    "cast": "parent",
    "kind": "childhood",
    "options": [
      {
        "id": "war",
        "label": "听从前打仗的事",
        "past": "{me}缠着{other}讲从前打仗的事。",
        "lean": {
          "ambition": 900,
          "caution": -500
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "mine": {
            "affection": 500
          }
        },
        "echo": {
          "after": 96,
          "spread": 60,
          "text": "{me}想起{other}讲过的旧事，练功时多撑了一会儿。",
          "effects": {
            "stress": -60
          }
        }
      },
      {
        "id": "people",
        "label": "听村里的人和事",
        "past": "{me}听{other}讲村里人的长短。",
        "lean": {
          "empathy": 1100
        },
        "effects": {
          "temper": {
            "empathy": 250
          },
          "mine": {
            "affection": 500
          },
          "xp": {
            "skill": "administration",
            "amount": 10
          }
        }
      },
      {
        "id": "stars",
        "label": "问天上的星星叫什么",
        "past": "{me}问了{other}一晚上星星的名字。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "temper": {
            "curiosity": 300
          },
          "mine": {
            "affection": 400
          },
          "xp": {
            "skill": "scholarship",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-storm-roof",
    "title": "大风掀了屋顶",
    "body": "夜里起了大风，屋顶的草被掀开一角。",
    "from": 144,
    "to": 191,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "climb",
        "label": "爬上去压住",
        "past": "{me}顶着风爬上屋顶，把草压住。",
        "lean": {
          "caution": -900,
          "loyalty": 700
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "renown": 10,
          "hurt": 40,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "brace",
        "label": "在屋里撑住梁",
        "past": "{me}找来木头在屋里撑住。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "xp": {
            "skill": "craft",
            "amount": 15
          }
        }
      },
      {
        "id": "help",
        "label": "先去帮邻家收东西",
        "past": "{me}先冒雨去帮邻家收东西。",
        "lean": {
          "empathy": 1100
        },
        "effects": {
          "temper": {
            "empathy": 300
          },
          "renown": 20,
          "stress": 60
        }
      }
    ]
  },
  {
    "id": "kid-stray-bird",
    "title": "捡到一只雏鸟",
    "body": "雨后路边躺着一只还不会飞的雏鸟。",
    "from": 72,
    "to": 119,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "keep",
        "label": "带回去喂养",
        "past": "{me}把雏鸟带回去，一口一口喂到它能飞。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "temper": {
            "empathy": 300
          },
          "stress": -80,
          "xp": {
            "skill": "medicine",
            "amount": 10
          }
        }
      },
      {
        "id": "watch",
        "label": "放回树下远远看着",
        "past": "{me}把雏鸟放回树下，蹲着看大鸟飞回来。",
        "lean": {
          "caution": 900,
          "curiosity": 500
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "xp": {
            "skill": "scholarship",
            "amount": 10
          }
        }
      },
      {
        "id": "pass",
        "label": "看一眼就走开",
        "past": "{me}看了一眼雏鸟，走开了。",
        "lean": {
          "empathy": -900
        },
        "effects": {
          "temper": {
            "empathy": -200
          }
        }
      }
    ]
  },
  {
    "id": "kid-stretch",
    "title": "早起扎马步",
    "body": "天刚亮，{other}在院子里叫你起来扎马步。",
    "from": 72,
    "to": 119,
    "every": null,
    "cast": "parent",
    "kind": "childhood",
    "options": [
      {
        "id": "hold",
        "label": "咬着牙站到最后",
        "past": "{me}陪{other}扎马步，一直站到腿发抖。",
        "lean": {
          "ambition": 1100
        },
        "effects": {
          "temper": {
            "ambition": 300
          },
          "theirs": {
            "trust": 500
          },
          "energy": 150,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "breathe",
        "label": "学{other}调匀呼吸",
        "past": "{me}跟着{other}学调匀呼吸。",
        "lean": {
          "caution": 800,
          "curiosity": 500
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "mine": {
            "affection": 300
          },
          "xp": {
            "skill": "ninjutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "sleep",
        "label": "赖在被窝里",
        "past": "{me}赖在被窝里没有起来。",
        "lean": {
          "ambition": -1000
        },
        "effects": {
          "temper": {
            "ambition": -200
          },
          "theirs": {
            "trust": -200
          },
          "stress": -100
        }
      }
    ]
  },
  {
    "id": "kid-sweets",
    "title": "一块糖糕",
    "body": "你手里只剩一块糖糕，{other}盯着看了很久。",
    "from": 72,
    "to": 119,
    "every": null,
    "cast": "playmate",
    "kind": "childhood",
    "options": [
      {
        "id": "half",
        "label": "掰一半给{other}",
        "past": "{me}把糖糕掰了一半给{other}。",
        "lean": {
          "empathy": 1000
        },
        "effects": {
          "temper": {
            "empathy": 250
          },
          "mine": {
            "affection": 300
          },
          "theirs": {
            "affection": 700,
            "trust": 300
          }
        }
      },
      {
        "id": "trade",
        "label": "换{other}的弹弓玩一天",
        "past": "{me}用糖糕换了{other}的弹弓玩了一天。",
        "lean": {
          "ambition": 900
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "theirs": {
            "affection": 200
          },
          "xp": {
            "skill": "administration",
            "amount": 10
          }
        }
      },
      {
        "id": "eat",
        "label": "赶紧自己吃掉",
        "past": "{me}赶在{other}开口前把糖糕吃完了。",
        "lean": {
          "empathy": -1000
        },
        "effects": {
          "temper": {
            "empathy": -200
          },
          "theirs": {
            "affection": -300
          },
          "stress": -60
        }
      }
    ]
  },
  {
    "id": "kid-village-job",
    "title": "村里要人搭把手",
    "body": "秋收赶上下雨，各家都缺人手。",
    "from": 144,
    "to": 191,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "field",
        "label": "下田抢收",
        "past": "{me}在雨里抢收了三天。",
        "lean": {
          "loyalty": 900
        },
        "effects": {
          "temper": {
            "loyalty": 250
          },
          "renown": 25,
          "energy": 200,
          "xp": {
            "skill": "taijutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "count",
        "label": "帮着记各家的账",
        "past": "{me}替几家记清了谁借了谁的工。",
        "lean": {
          "caution": 700,
          "ambition": 500
        },
        "effects": {
          "temper": {
            "ambition": 150
          },
          "renown": 15,
          "xp": {
            "skill": "administration",
            "amount": 20
          }
        }
      },
      {
        "id": "fix",
        "label": "修漏雨的屋顶",
        "past": "{me}跟着匠人补了两家漏雨的屋顶。",
        "lean": {
          "curiosity": 800
        },
        "effects": {
          "temper": {
            "curiosity": 150
          },
          "renown": 15,
          "xp": {
            "skill": "craft",
            "amount": 20
          }
        }
      }
    ]
  },
  {
    "id": "kid-watch-drill",
    "title": "看大人练忍术",
    "body": "练功场边围着几个孩子，场里有人正在结印。",
    "from": 96,
    "to": 155,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "imitate",
        "label": "偷偷跟着比划",
        "past": "{me}在场边偷偷学着结印。",
        "lean": {
          "ambition": 1000
        },
        "effects": {
          "temper": {
            "ambition": 300
          },
          "energy": 100,
          "xp": {
            "skill": "ninjutsu",
            "amount": 15
          }
        }
      },
      {
        "id": "study",
        "label": "记下步法和时机",
        "past": "{me}看着场里的人，记下步法和出手的时机。",
        "lean": {
          "caution": 900,
          "curiosity": 600
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "xp": {
            "skill": "genjutsu",
            "amount": 15
          }
        }
      },
      {
        "id": "help",
        "label": "帮着捡回散落的器具",
        "past": "{me}帮场里的人把散落的器具一件件捡回来。",
        "lean": {
          "empathy": 700,
          "loyalty": 700
        },
        "effects": {
          "temper": {
            "loyalty": 250
          },
          "renown": 10,
          "xp": {
            "skill": "craft",
            "amount": 10
          }
        }
      }
    ]
  },
  {
    "id": "kid-younger",
    "title": "照看小一些的孩子",
    "body": "几家大人都下地了，几个更小的孩子交给你看一下午。",
    "from": 144,
    "to": 191,
    "every": null,
    "cast": null,
    "kind": "childhood",
    "options": [
      {
        "id": "teach",
        "label": "教几个简单的手印",
        "past": "{me}带着小孩子们学结手印，自己也练熟了。",
        "lean": {
          "empathy": 700,
          "ambition": 500
        },
        "effects": {
          "temper": {
            "ambition": 150
          },
          "renown": 10,
          "xp": {
            "skill": "ninjutsu",
            "amount": 15
          }
        }
      },
      {
        "id": "tales",
        "label": "编故事给小孩子听",
        "past": "{me}编了一下午故事，把小孩子们哄得不哭不闹。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "temper": {
            "empathy": 350
          },
          "xp": {
            "skill": "genjutsu",
            "amount": 10
          }
        }
      },
      {
        "id": "strict",
        "label": "立规矩，谁都不许乱跑",
        "past": "{me}给小孩子们立了规矩，一个都没跑丢。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "temper": {
            "caution": 250
          },
          "renown": 10,
          "xp": {
            "skill": "administration",
            "amount": 10
          }
        }
      }
    ]
  }
];
