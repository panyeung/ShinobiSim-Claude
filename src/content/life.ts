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
    "id": "academy-borrowed-notes",
    "title": "借来的笔记",
    "body": "{other}想借你的笔记抄一份，说明天就要考试。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": "pupil",
    "when": {
      "near_institution": {
        "institution": "academy"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "lend",
        "label": "借给对方",
        "past": "{me}把笔记借给了{other}。",
        "lean": {
          "loyalty": 1000
        },
        "effects": {
          "theirs": {
            "trust": 600,
            "affection": 400,
            "obligation": 800
          },
          "energy": 60
        }
      },
      {
        "id": "refuse",
        "label": "不借，说要复习",
        "past": "{me}说要复习，没有把笔记借给{other}。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "theirs": {
            "trust": -300
          }
        }
      },
      {
        "id": "study",
        "label": "一起温书",
        "past": "{me}和{other}一起温书，讲了一整晚。",
        "lean": {
          "curiosity": 800
        },
        "effects": {
          "theirs": {
            "trust": 500
          },
          "energy": 150,
          "teach": 120
        }
      }
    ]
  },
  {
    "id": "after-defeat-field",
    "title": "败下来的路上",
    "body": "队伍往回退，没有人说话。有人脚下一软坐在路边。",
    "from": 192,
    "to": 9999,
    "every": 60,
    "cast": null,
    "on": "battle_lost",
    "kind": "moment",
    "options": [
      {
        "id": "carry",
        "label": "架起那人一起走",
        "past": "{me}把那人的胳膊搭到肩上，慢慢往回挪。",
        "lean": {
          "empathy": 1200,
          "loyalty": 800
        },
        "effects": {
          "renown": 20,
          "energy": 220
        },
        "echo": {
          "after": 36,
          "spread": 72,
          "text": "那人提着一篓鱼上门，说这条腿还能走全靠{me}。",
          "effects": {
            "stress": -90
          },
          "aside": true
        }
      },
      {
        "id": "think",
        "label": "边走边想败在哪里",
        "past": "{me}一路想着方才哪一步错了。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "stress": 60,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        }
      },
      {
        "id": "ahead",
        "label": "自己先赶回去",
        "past": "{me}加快脚步，没有回头。",
        "lean": {
          "caution": 900,
          "empathy": -700
        },
        "effects": {
          "temper": {
            "empathy": -150
          },
          "stress": 50
        }
      }
    ]
  },
  {
    "id": "after-victory-field",
    "title": "收兵以后",
    "body": "这一仗打赢了。一起上阵的人蹲在地上分一张饼。",
    "from": 192,
    "to": 9999,
    "every": 60,
    "cast": null,
    "on": "battle_won",
    "kind": "moment",
    "options": [
      {
        "id": "share",
        "label": "把自己的那份让出去",
        "past": "{me}把饼掰给了带伤的人。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "temper": {
            "empathy": 150
          },
          "renown": 20
        },
        "echo": {
          "after": 48,
          "spread": 96,
          "text": "当年分饼的一个人认出{me}，非拉着进屋坐。",
          "effects": {
            "stress": -100
          },
          "aside": true
        }
      },
      {
        "id": "boast",
        "label": "讲自己方才那一下",
        "past": "{me}比划着讲起方才那一下。",
        "lean": {
          "ambition": 1200
        },
        "effects": {
          "renown": 30,
          "stress": -50
        }
      },
      {
        "id": "away",
        "label": "走开一个人坐着",
        "past": "{me}走到沟边，一个人坐了很久。",
        "lean": {
          "caution": 600
        },
        "effects": {
          "stress": -100
        }
      }
    ]
  },
  {
    "id": "after-win",
    "title": "手还在抖",
    "body": "打赢了。回到屋里，擦手的布换了三回，手还在抖。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "victory",
    "kind": "moment",
    "options": [
      {
        "id": "drink",
        "label": "去讨一碗酒",
        "past": "{me}去讨了一碗酒，喝完倒头就睡。",
        "lean": {
          "caution": -600
        },
        "effects": {
          "coins": {
            "with": "town",
            "pay": 1
          },
          "stress": -150
        }
      },
      {
        "id": "review",
        "label": "把招式从头过一遍",
        "past": "{me}把方才的招式从头比划了一遍。",
        "lean": {
          "curiosity": 1100
        },
        "effects": {
          "energy": 150,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        }
      },
      {
        "id": "sitstill",
        "label": "坐着等手停下",
        "past": "{me}坐在门槛上，等手自己停下来。",
        "lean": {
          "empathy": 600
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "stress": -60
        }
      }
    ]
  },
  {
    "id": "awaken-beast-scent",
    "title": "风里的气味",
    "body": "风从山那边来，你闻得出哪里有水，哪里有血，哪家的狗正盯着你看。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "awakened",
    "when": {
      "has_path": {
        "path": "beast"
      }
    },
    "kind": "moment",
    "options": [
      {
        "id": "run",
        "label": "顺着气味跑进山里",
        "past": "{me}顺着风里的气味在山里跑了一夜。",
        "lean": {
          "ambition": 800,
          "curiosity": 800
        },
        "effects": {
          "energy": 250,
          "hurt": 40,
          "xp": {
            "skill": "taijutsu",
            "amount": 140
          }
        }
      },
      {
        "id": "feed",
        "label": "带一份吃食去谢它",
        "past": "{me}带着吃食上山，谢过与自己立约的生灵。",
        "lean": {
          "loyalty": 900,
          "empathy": 600
        },
        "effects": {
          "temper": {
            "loyalty": 100
          },
          "stress": -60
        }
      },
      {
        "id": "hold",
        "label": "掩住口鼻，照常过日子",
        "past": "{me}掩住口鼻，硬让自己照常过日子。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "stress": 50
        }
      }
    ]
  },
  {
    "id": "awaken-first-night",
    "title": "醒着的一夜",
    "body": "{thing}之后的头一夜，你合上眼也能听见院外每一片叶子落地。天快亮了，你还坐着。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "awakened",
    "kind": "moment",
    "options": [
      {
        "id": "sit",
        "label": "坐到天亮，把这感觉记牢",
        "past": "{me}在{thing}之后坐到天亮，一点一点记下身上的变化。",
        "lean": {
          "caution": 900,
          "curiosity": 600
        },
        "effects": {
          "temper": {
            "caution": 100
          },
          "energy": 200,
          "xp": {
            "skill": "best",
            "amount": 100
          }
        }
      },
      {
        "id": "try",
        "label": "到院子里试一试手脚",
        "past": "{me}趁着天没亮，到院子里试了{thing}带来的力气。",
        "lean": {
          "ambition": 1200
        },
        "effects": {
          "temper": {
            "ambition": 150
          },
          "hurt": 50,
          "xp": {
            "skill": "best",
            "amount": 140
          }
        }
      },
      {
        "id": "sleep",
        "label": "蒙上被子睡一觉",
        "past": "{me}蒙头睡了一觉，醒来才肯相信{thing}是真的。",
        "lean": {
          "caution": 300
        },
        "effects": {
          "stress": -80
        }
      }
    ]
  },
  {
    "id": "awaken-forbidden-ink",
    "title": "擦不掉的墨",
    "body": "禁卷上的字合上眼还在。你洗了三回脸，那几行仍浮在黑里。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "awakened",
    "when": {
      "has_path": {
        "path": "forbidden"
      }
    },
    "kind": "moment",
    "options": [
      {
        "id": "read",
        "label": "索性从头默一遍",
        "past": "{me}索性把禁卷从头默了一遍。",
        "lean": {
          "curiosity": 1200,
          "ambition": 700
        },
        "effects": {
          "hurt": 60,
          "stress": 60,
          "xp": {
            "skill": "ninjutsu",
            "amount": 160
          }
        }
      },
      {
        "id": "burn",
        "label": "默在纸上，再烧掉",
        "past": "{me}把浮在眼前的字抄下来，当场烧成灰。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "energy": 150,
          "stress": -40
        }
      },
      {
        "id": "seek",
        "label": "找一位老人问问来历",
        "past": "{me}去找老人打听禁卷的来历。",
        "lean": {
          "loyalty": 600,
          "empathy": 600
        },
        "effects": {
          "renown": -10,
          "stress": -30,
          "xp": {
            "skill": "ninjutsu",
            "amount": 80
          }
        }
      }
    ]
  },
  {
    "id": "awaken-kept-quiet",
    "title": "要不要说",
    "body": "{thing}的事还没有人知道。邻人照常借盐，同伴照常喊你练功。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "awakened",
    "kind": "moment",
    "options": [
      {
        "id": "tell",
        "label": "告诉亲近的人",
        "past": "{me}把{thing}的事告诉了亲近的人。",
        "lean": {
          "empathy": 1000
        },
        "effects": {
          "temper": {
            "empathy": 100
          },
          "renown": 15,
          "stress": -60
        }
      },
      {
        "id": "hide",
        "label": "一个字也不提",
        "past": "{me}把{thing}的事藏得严严实实。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "stress": 60
        },
        "echo": {
          "after": 6,
          "spread": 30,
          "text": "{thing}的事还是漏了出去，有人说{me}藏着掖着，没把同伴当自己人。",
          "effects": {
            "renown": -20,
            "stress": 40
          }
        }
      },
      {
        "id": "show",
        "label": "当众露一手",
        "past": "{me}当众露了一手，让人都知道了{thing}。",
        "lean": {
          "ambition": 1300
        },
        "effects": {
          "temper": {
            "ambition": 150
          },
          "renown": 50,
          "energy": 150
        }
      }
    ]
  },
  {
    "id": "awaken-spirit-voices",
    "title": "器物里的动静",
    "body": "手边的旧物忽然有了分量，碗沿、门闩、磨刀石，摸上去像在说它们经过了谁的手。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "awakened",
    "when": {
      "has_path": {
        "path": "spirit"
      }
    },
    "kind": "moment",
    "options": [
      {
        "id": "listen",
        "label": "一件一件摸过去",
        "past": "{me}把屋里的旧物一件一件摸过去，听到天黑。",
        "lean": {
          "curiosity": 1400
        },
        "effects": {
          "energy": 150,
          "stress": 40,
          "xp": {
            "skill": "best",
            "amount": 100
          }
        }
      },
      {
        "id": "return",
        "label": "把不该留的东西送回原主",
        "past": "{me}把手里不该留的旧物送回了原主。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "temper": {
            "empathy": 150
          },
          "renown": 30
        }
      },
      {
        "id": "glove",
        "label": "缠上布条，先不去碰",
        "past": "{me}用布条缠住双手，先不去碰那些旧物。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "temper": {
            "caution": 100
          },
          "stress": -40
        }
      }
    ]
  },
  {
    "id": "back-in-hand",
    "title": "回到手里",
    "body": "从{other}手里拿回来的东西摆在桌上，有一处新的磕痕。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "reclaimed",
    "kind": "moment",
    "options": [
      {
        "id": "polish",
        "label": "把磕痕磨平",
        "past": "{me}磨了半夜，把新磕痕磨平了。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "energy": 100,
          "stress": -150
        }
      },
      {
        "id": "leave",
        "label": "留着这道痕",
        "past": "{me}没有动那道磕痕。",
        "lean": {
          "loyalty": 900
        },
        "effects": {
          "temper": {
            "loyalty": 150
          },
          "renown": 15
        },
        "echo": {
          "after": 60,
          "spread": 96,
          "text": "晚辈问起那道痕，{me}讲了很长一个故事。",
          "effects": {
            "stress": -90
          },
          "aside": true
        }
      },
      {
        "id": "peace",
        "label": "托话给对方到此为止",
        "past": "{me}托人带话给{other}，说两清了。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "mine": {
            "rivalry": -1500
          },
          "theirs": {
            "rivalry": -1500
          }
        }
      }
    ]
  },
  {
    "id": "back-to-back",
    "title": "背靠背的人",
    "body": "{other}说起上回背靠背的事：你有没有想过，对方要是先倒了怎么办。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": "friend",
    "when": {
      "any": [
        {
          "knows_technique": {
            "technique": "t04"
          }
        },
        {
          "knows_technique": {
            "technique": "t05"
          }
        },
        {
          "knows_technique": {
            "technique": "t06"
          }
        },
        {
          "knows_technique": {
            "technique": "t03"
          }
        },
        {
          "knows_technique": {
            "technique": "t09"
          }
        },
        {
          "knows_technique": {
            "technique": "t12"
          }
        }
      ]
    },
    "kind": "stage",
    "options": [
      {
        "id": "carry",
        "label": "说背着也要走",
        "past": "{me}说拖也会把{other}拖回来。",
        "lean": {
          "loyalty": 1500
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "theirs": {
            "trust": 1200
          }
        }
      },
      {
        "id": "retreat",
        "label": "说各自先活下来",
        "past": "{me}说到那时各跑各的，活着再见。",
        "lean": {
          "caution": 1300
        },
        "effects": {
          "mine": {
            "trust": 300
          },
          "theirs": {
            "trust": -300
          },
          "stress": -30
        }
      },
      {
        "id": "drill",
        "label": "当场练怎么扶人撤",
        "past": "{me}拉着{other}练了半天怎么架着人走。",
        "lean": {
          "curiosity": 700,
          "empathy": 700
        },
        "effects": {
          "theirs": {
            "obligation": 600
          },
          "energy": 180,
          "xp": {
            "skill": "best",
            "amount": 50
          }
        }
      }
    ]
  },
  {
    "id": "backers",
    "title": "跟过你的人",
    "body": "没争到位子，替你说过话的几个人等在门口，神色不安。",
    "from": 192,
    "to": 9999,
    "every": 12,
    "cast": null,
    "on": "challenge_lost",
    "kind": "moment",
    "options": [
      {
        "id": "shield",
        "label": "说事情由自己担",
        "past": "{me}说有什么事都算在自己头上。",
        "lean": {
          "loyalty": 1400
        },
        "effects": {
          "renown": 20,
          "stress": 120
        }
      },
      {
        "id": "disperse",
        "label": "劝大家各自小心",
        "past": "{me}劝众人这些日子少来往。",
        "lean": {
          "caution": 1300
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "renown": 5
        }
      },
      {
        "id": "again",
        "label": "说还有下一回",
        "past": "{me}拍着桌子说还有下一回。",
        "lean": {
          "ambition": 1400
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "stress": 60
        }
      }
    ]
  },
  {
    "id": "bamboo-lean",
    "title": "朝外歪的竹子",
    "body": "{other}说后山有片竹子全朝外歪，砍回来的也会慢慢弯过去。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": "neighbour",
    "when": {
      "near_ruin": {
        "ruin": "u-bamboo-hollow"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "ask",
        "label": "请{other}细说",
        "past": "{me}听{other}讲了竹根洞的事。",
        "lean": {
          "curiosity": 1400
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "theirs": {
            "affection": 500
          },
          "energy": 100,
          "news": "u-bamboo-hollow"
        }
      },
      {
        "id": "laugh",
        "label": "当作闲话听过",
        "past": "{me}把{other}说的当作闲话，没有放在心上。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "theirs": {
            "affection": -200
          }
        }
      },
      {
        "id": "cut",
        "label": "砍几根回来试试",
        "past": "{me}砍了几根歪竹回来做器具。",
        "lean": {
          "ambition": 700,
          "caution": -500
        },
        "effects": {
          "energy": 150,
          "xp": {
            "skill": "craft",
            "amount": 110
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}用歪竹做的器具慢慢弯回了山的方向。",
          "effects": {
            "stress": 60,
            "xp": {
              "skill": "craft",
              "amount": 60
            }
          }
        }
      }
    ]
  },
  {
    "id": "beast-gone",
    "title": "退进暮色",
    "body": "{thing}退走了。天快黑时，几户人家提着灯出来，围着问长问短。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "creature_driven",
    "kind": "moment",
    "options": [
      {
        "id": "plain",
        "label": "照实说，说完就走",
        "past": "{me}赶走{thing}以后，只照实说了几句。",
        "lean": {
          "loyalty": 900
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "renown": 10
        }
      },
      {
        "id": "tale",
        "label": "添几分惊险，讲给众人听",
        "past": "{me}把赶走{thing}的经过讲得很惊险。",
        "lean": {
          "ambition": 1400,
          "caution": -600
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "renown": 25,
          "stress": -80
        },
        "echo": {
          "after": 18,
          "spread": 30,
          "text": "有人拿别处的见闻一对，{me}当年讲的那一段露了虚处。",
          "effects": {
            "renown": -35
          }
        }
      },
      {
        "id": "tracks",
        "label": "回头去看脚印和爬痕",
        "past": "{me}赶走{thing}以后，独自回去看了半夜痕迹。",
        "lean": {
          "curiosity": 1500
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "energy": 150,
          "xp": {
            "skill": "scholarship",
            "amount": 90
          }
        }
      }
    ]
  },
  {
    "id": "beast-pact-doubt",
    "title": "靠得住吗",
    "body": "听说你和{thing}立了约，几个邻人堵在门口问：那东西靠得住吗？",
    "from": 144,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "creature_pact",
    "kind": "moment",
    "options": [
      {
        "id": "vouch",
        "label": "拿自己的名声作保",
        "past": "{me}当着邻人替{thing}作了保。",
        "lean": {
          "loyalty": 1300,
          "caution": -600
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "renown": 20,
          "stress": 60
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "这些年{thing}没有惹出事来，邻人提起{me}当初作保，都点头。",
          "effects": {
            "renown": 45
          }
        }
      },
      {
        "id": "show",
        "label": "领着人远远看一回",
        "past": "{me}领着邻人远远看了一回{thing}。",
        "lean": {
          "empathy": 800,
          "curiosity": 700
        },
        "effects": {
          "temper": {
            "curiosity": 100
          },
          "renown": 25,
          "energy": 200
        }
      },
      {
        "id": "mine",
        "label": "说这是自己的事",
        "past": "{me}告诉邻人，和{thing}的约是自己的事。",
        "lean": {
          "empathy": -900,
          "ambition": 600
        },
        "effects": {
          "temper": {
            "loyalty": -150
          },
          "renown": -25,
          "stress": -60
        }
      }
    ]
  },
  {
    "id": "beast-pact-night",
    "title": "约里的话",
    "body": "和{thing}立约回来，约里的每一句话都在耳边打转。",
    "from": 144,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "creature_pact",
    "kind": "moment",
    "options": [
      {
        "id": "carve",
        "label": "刻在木牌上挂起来",
        "past": "{me}把和{thing}立约的话刻在木牌上，挂在门后。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "energy": 100,
          "xp": {
            "skill": "craft",
            "amount": 40
          }
        },
        "echo": {
          "after": 8,
          "spread": 16,
          "text": "有人想哄{me}把约上的话改个说法，木牌一摘，当场对得清清楚楚。",
          "effects": {
            "renown": 25,
            "stress": -60
          }
        }
      },
      {
        "id": "proclaim",
        "label": "逢人便说这件事",
        "past": "{me}把和{thing}立约的事说得人人知道。",
        "lean": {
          "ambition": 1300,
          "caution": -700
        },
        "effects": {
          "temper": {
            "ambition": 150
          },
          "renown": 45
        },
        "echo": {
          "after": 12,
          "spread": 36,
          "text": "别处丢了东西，有人指着{me}，说是{thing}干的。",
          "effects": {
            "renown": -45,
            "stress": 80
          }
        }
      },
      {
        "id": "keep",
        "label": "谁也不告诉",
        "past": "和{thing}立约的事，{me}对谁也没有开口。",
        "lean": {
          "caution": 700,
          "ambition": -900
        },
        "effects": {
          "temper": {
            "loyalty": 150
          },
          "stress": 60
        }
      }
    ]
  },
  {
    "id": "beast-remains",
    "title": "剩下的东西",
    "body": "{thing}倒下以后，地上只剩一小块硬东西，拿在手里还有分量。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "creature_slain",
    "kind": "moment",
    "options": [
      {
        "id": "share",
        "label": "交给附近的人家处置",
        "past": "{me}把{thing}身上留下的东西交给了附近人家。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "renown": 30
        }
      },
      {
        "id": "keep",
        "label": "自己收着",
        "past": "{me}收着{thing}身上留下的东西。",
        "lean": {
          "ambition": 1100
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "stress": 40,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        }
      },
      {
        "id": "bury",
        "label": "挖个坑埋了",
        "past": "{me}把{thing}留下的东西埋了，又站了一会儿。",
        "lean": {
          "empathy": 600,
          "loyalty": 700
        },
        "effects": {
          "temper": {
            "empathy": 100,
            "loyalty": 100
          },
          "energy": 100,
          "stress": -80
        },
        "echo": {
          "after": 36,
          "spread": 48,
          "text": "埋东西的地方长出一丛草，路过的人说起{me}那天的举动。",
          "effects": {
            "renown": 25
          }
        }
      }
    ]
  },
  {
    "id": "beast-scar",
    "title": "夜里发紧",
    "body": "被{thing}伤过的地方，一到夜里就发紧。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "creature_mauled",
    "kind": "moment",
    "options": [
      {
        "id": "rest",
        "label": "歇到不疼为止",
        "past": "{me}被{thing}所伤后，老老实实歇了两个月。",
        "lean": {
          "caution": 1400
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": -100,
          "heal": 200,
          "mourn": 2
        }
      },
      {
        "id": "study",
        "label": "把那一下记下来，反复琢磨",
        "past": "{me}把{thing}扑来的那一下画在纸上，琢磨了很久。",
        "lean": {
          "curiosity": 1300
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "xp": {
            "skill": "scholarship",
            "amount": 80
          }
        },
        "echo": {
          "after": 24,
          "spread": 60,
          "text": "有人照着{me}画下的那一下躲过了爪子，特意来说一声。",
          "effects": {
            "renown": 30,
            "stress": -60
          }
        }
      },
      {
        "id": "train",
        "label": "裹紧伤处照旧练功",
        "past": "{me}裹着{thing}留下的伤照旧练功。",
        "lean": {
          "ambition": 1500,
          "caution": -800
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "energy": 300,
          "stress": 60,
          "xp": {
            "skill": "best",
            "amount": 120
          }
        }
      }
    ]
  },
  {
    "id": "beaten-night",
    "title": "躺着的这一晚",
    "body": "输给{other}的那一晚，你翻来覆去睡不着。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "defeat",
    "kind": "moment",
    "options": [
      {
        "id": "learn",
        "label": "天亮去请教对方",
        "past": "{me}天亮就去找{other}，问那一下是怎么出的。",
        "lean": {
          "curiosity": 1500
        },
        "effects": {
          "renown": -5,
          "theirs": {
            "affection": 600,
            "trust": 300
          },
          "xp": {
            "skill": "best",
            "amount": 90
          }
        }
      },
      {
        "id": "hide",
        "label": "几天不出门",
        "past": "{me}一连几天没有出门。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "temper": {
            "ambition": -200
          },
          "stress": -100
        }
      },
      {
        "id": "vow",
        "label": "起来在墙上刻一道",
        "past": "{me}在墙上刻了一道痕，说下回换过来。",
        "lean": {
          "ambition": 1500
        },
        "effects": {
          "temper": {
            "ambition": 250
          },
          "mine": {
            "rivalry": 900
          },
          "stress": 80,
          "xp": {
            "skill": "best",
            "amount": 50
          }
        }
      }
    ]
  },
  {
    "id": "black-scale-cheat",
    "title": "半两的差",
    "body": "黑市的秤不准，卖家一口咬定是你手上的钱不足。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": null,
    "when": {
      "coins": {
        "op": "gte",
        "value": 3
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "expose",
        "label": "大声揭穿",
        "past": "{me}大声揭穿了黑市里不准的秤。",
        "lean": {
          "ambition": 600
        },
        "effects": {
          "renown": 20,
          "stress": 60
        }
      },
      {
        "id": "lose",
        "label": "吃这个亏",
        "past": "{me}吃了这个亏，多付了两枚钱。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "coins": {
            "with": "town",
            "pay": 2
          }
        }
      },
      {
        "id": "leave",
        "label": "转身离开",
        "past": "{me}转身离开黑市，没有再争。",
        "lean": {
          "caution": 400
        },
        "effects": {
          "stress": 20
        }
      }
    ]
  },
  {
    "id": "blood-bolt-storm",
    "title": "雨夜电火",
    "body": "鸣雷的雨夜，你的指尖迸出电火，铁窗嗡嗡作响。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": null,
    "when": {
      "all": [
        {
          "has_blood": {
            "blood": "bolt"
          }
        },
        {
          "of_nation": {
            "capital": "st1"
          }
        }
      ]
    },
    "kind": "stage",
    "options": [
      {
        "id": "damp",
        "label": "压住电火，闭门不出",
        "past": "{me}在雨夜里压住指尖的电火，闭门一整夜。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "temper": {
            "caution": 100
          },
          "energy": 120,
          "stress": -60
        }
      },
      {
        "id": "range",
        "label": "去老靶场试放",
        "past": "{me}去老靶场试放电火，震倒了一排草靶。",
        "lean": {
          "ambition": 1200
        },
        "effects": {
          "renown": 30,
          "hurt": 60,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        }
      },
      {
        "id": "tell",
        "label": "说给师长听",
        "past": "{me}把指尖电火的事说给了师长。",
        "lean": {
          "loyalty": 800
        },
        "effects": {
          "temper": {
            "loyalty": 100
          },
          "renown": 10,
          "stress": 40
        }
      }
    ]
  },
  {
    "id": "blood-earth-slide",
    "title": "塌下的采石场",
    "body": "岩垣的采石场塌了，你脚下的地面先一步隆起，护住了身边的人。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": null,
    "when": {
      "all": [
        {
          "has_nature": {
            "nature": "earth"
          }
        },
        {
          "of_nation": {
            "capital": "se1"
          }
        }
      ]
    },
    "kind": "stage",
    "options": [
      {
        "id": "shield",
        "label": "护住身边的工匠",
        "past": "{me}用隆起的土护住身边的工匠，自己累得几乎站不住。",
        "lean": {
          "loyalty": 1000
        },
        "effects": {
          "renown": 30,
          "energy": 200,
          "stress": -20
        }
      },
      {
        "id": "dig",
        "label": "趁机开出一条路",
        "past": "{me}趁着塌方开出一条路，替城里收了一笔运费。",
        "lean": {
          "ambition": 1000
        },
        "effects": {
          "coins": {
            "with": "town",
            "pay": -2
          },
          "energy": 120
        }
      },
      {
        "id": "walk",
        "label": "悄悄走开",
        "past": "{me}在人群乱起来以前悄悄走开了。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "temper": {
            "ambition": -100
          },
          "renown": 15
        }
      }
    ]
  },
  {
    "id": "blood-frost-cough",
    "title": "霜咳",
    "body": "{other}的手心结着一层白霜，咳得直不起腰。你认得这种征兆，家里老人也有过。",
    "from": 84,
    "to": 9999,
    "every": 240,
    "cast": "child_nearby",
    "when": {
      "has_blood": {
        "blood": "frost"
      }
    },
    "chance": 3000,
    "kind": "stage",
    "options": [
      {
        "id": "warm",
        "label": "替孩子压下寒气",
        "past": "{me}替咳嗽的{other}压下手心的寒气，一直守到天亮。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "theirs": {
            "trust": 800,
            "affection": 500,
            "obligation": 1000
          },
          "energy": 150,
          "stress": 60,
          "care": 200
        }
      },
      {
        "id": "elder",
        "label": "送去族里长辈处",
        "past": "{me}把咳嗽的{other}送到了族里长辈那里。",
        "lean": {
          "loyalty": 800
        },
        "effects": {
          "renown": 10,
          "theirs": {
            "trust": 300
          }
        }
      },
      {
        "id": "pass",
        "label": "当作没看见",
        "past": "{me}没有理会咳嗽的{other}，径直走开了。",
        "lean": {
          "empathy": -1200
        },
        "effects": {
          "temper": {
            "empathy": -200
          },
          "theirs": {
            "trust": -300
          },
          "stress": 40
        }
      }
    ]
  },
  {
    "id": "blood-magma-blade",
    "title": "烫手的刀",
    "body": "刀柄在你手里烫起来，熔岩色的纹路顺着刀身爬。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": null,
    "when": {
      "all": [
        {
          "has_blood": {
            "blood": "magma"
          }
        },
        {
          "has_gear": {
            "gear": "weapon"
          }
        }
      ]
    },
    "kind": "stage",
    "options": [
      {
        "id": "reforge",
        "label": "送去工坊重打",
        "past": "{me}把烫手的刀送去工坊重打。",
        "lean": {
          "caution": 600
        },
        "effects": {
          "renown": 10,
          "coins": {
            "with": "town",
            "pay": 2
          }
        }
      },
      {
        "id": "use",
        "label": "拿它试一场",
        "past": "{me}握着烫手的刀试了一场，手心起了燎泡。",
        "lean": {
          "ambition": 1000
        },
        "effects": {
          "renown": 20,
          "hurt": 40,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        }
      },
      {
        "id": "shelve",
        "label": "收起来，不再用它",
        "past": "{me}把烫手的刀收进箱底，不再碰它。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "stress": 60
        }
      }
    ]
  },
  {
    "id": "blood-rain-wound",
    "title": "久不结痂",
    "body": "{other}的伤口久不结痂，你的手心有水的凉意，一碰就渗出湿气。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": "fallen",
    "when": {
      "has_blood": {
        "blood": "rain"
      }
    },
    "chance": 3500,
    "kind": "stage",
    "options": [
      {
        "id": "tend",
        "label": "用血继的水敷伤",
        "past": "{me}用血继的水为{other}敷伤，伤口慢慢收了口。",
        "lean": {
          "empathy": 1400
        },
        "effects": {
          "theirs": {
            "trust": 800,
            "affection": 600
          },
          "energy": 200,
          "care": 250
        }
      },
      {
        "id": "clinic",
        "label": "替{other}去找药房",
        "past": "{me}替{other}去找药房，付了诊钱。",
        "lean": {
          "caution": 600
        },
        "effects": {
          "coins": {
            "with": "other",
            "pay": 2
          },
          "care": 150
        }
      },
      {
        "id": "ignore",
        "label": "不管",
        "past": "{me}看着久不结痂的{other}，没有伸手。",
        "lean": {
          "empathy": -1400
        },
        "effects": {
          "theirs": {
            "trust": -300
          },
          "stress": 40
        }
      }
    ]
  },
  {
    "id": "blood-sand-wall",
    "title": "塌了的沙墙",
    "body": "{other}家的沙墙塌了，屋里只剩一个哭着的孩子，{other}的手被压住了。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": "neighbour",
    "when": {
      "has_blood": {
        "blood": "sand"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "dig",
        "label": "挖出孩子",
        "past": "{me}徒手挖开塌下来的沙墙，救出了哭着的孩子。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "renown": 20,
          "theirs": {
            "trust": 1200,
            "obligation": 1500
          },
          "energy": 150,
          "care": 200
        }
      },
      {
        "id": "path",
        "label": "只让出一条路",
        "past": "{me}只替{other}让出一条路，让人从旁边进去。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "theirs": {
            "trust": 300
          },
          "stress": 30
        }
      },
      {
        "id": "leave",
        "label": "这是邻里的事",
        "past": "{me}说这是{other}家的事，没有伸手。",
        "lean": {
          "empathy": -800
        },
        "effects": {
          "temper": {
            "empathy": -150
          },
          "theirs": {
            "trust": -400,
            "rivalry": 300
          }
        }
      }
    ]
  },
  {
    "id": "boat-rope",
    "title": "滩上的缆绳",
    "body": "{other}说滩上那半条船的缆绳，年年换了水位还是绷得直直的。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": "neighbour",
    "when": {
      "near_ruin": {
        "ruin": "u-beached-boat"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "ask",
        "label": "请{other}细说",
        "past": "{me}听{other}讲了搁滩船的来历。",
        "lean": {
          "curiosity": 1400
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "theirs": {
            "affection": 500
          },
          "energy": 100,
          "news": "u-beached-boat"
        }
      },
      {
        "id": "laugh",
        "label": "当作闲话听过",
        "past": "{me}把{other}说的当作闲话，没有放在心上。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "theirs": {
            "affection": -200
          }
        }
      },
      {
        "id": "knot",
        "label": "跟着学打那种结",
        "past": "{me}跟{other}学着打搁滩船上的那种绳结。",
        "lean": {
          "ambition": 600,
          "loyalty": 700
        },
        "effects": {
          "mine": {
            "trust": 500
          },
          "theirs": {
            "trust": 500
          },
          "energy": 150,
          "xp": {
            "skill": "craft",
            "amount": 100
          }
        }
      }
    ]
  },
  {
    "id": "broken-blade",
    "title": "断刀",
    "body": "交手过后，地上有半截断刀，是对面的人留下的。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "victory",
    "kind": "moment",
    "options": [
      {
        "id": "bury",
        "label": "挖个坑埋了",
        "past": "{me}把那半截刀埋在路旁。",
        "lean": {
          "empathy": 900
        },
        "effects": {
          "temper": {
            "empathy": 150
          },
          "energy": 80,
          "stress": -60
        }
      },
      {
        "id": "show",
        "label": "带回去挂在门上",
        "past": "{me}把断刀挂在门楣上。",
        "lean": {
          "ambition": 1300
        },
        "effects": {
          "renown": 25,
          "theirs": {
            "rivalry": 1000
          }
        },
        "echo": {
          "after": 30,
          "spread": 60,
          "text": "{other}听说了门上那半截刀，捎话说迟早来取。",
          "effects": {
            "stress": 120
          }
        }
      },
      {
        "id": "leave",
        "label": "看一眼就走",
        "past": "{me}看了一眼，没有弯腰。",
        "lean": {
          "caution": 700
        },
        "effects": {
          "stress": -20
        }
      }
    ]
  },
  {
    "id": "broken-guard",
    "title": "护身的东西没了",
    "body": "{other}连你身上的东西也解走了。衣裳上留着几道系带的印子。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "stripped",
    "kind": "moment",
    "options": [
      {
        "id": "repair",
        "label": "把旧衣改厚一层",
        "past": "{me}夜里把旧衣一针针缝厚了。",
        "lean": {
          "caution": 1100
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "energy": 140
        }
      },
      {
        "id": "oath",
        "label": "立誓下回不让人近身",
        "past": "{me}对着灯立了个誓。",
        "lean": {
          "ambition": 1300
        },
        "effects": {
          "mine": {
            "rivalry": 700
          },
          "stress": 80,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        }
      },
      {
        "id": "laugh",
        "label": "同人拿这事说笑",
        "past": "{me}把这事当笑话讲了出去。",
        "lean": {
          "empathy": 600,
          "caution": -700
        },
        "effects": {
          "renown": -10,
          "stress": -130
        }
      }
    ]
  },
  {
    "id": "ceasefire",
    "title": "不分胜负",
    "body": "说是罢兵了，谁也没赢。前头挖的沟还在。",
    "from": 192,
    "to": 9999,
    "every": 60,
    "cast": null,
    "on": "war_over",
    "kind": "moment",
    "options": [
      {
        "id": "fill",
        "label": "带人把沟填平",
        "past": "{me}带着人花了几天把沟填平，种上了菜。",
        "lean": {
          "empathy": 900
        },
        "effects": {
          "renown": 20,
          "energy": 220,
          "stress": -80
        }
      },
      {
        "id": "keep",
        "label": "留着沟以防再来",
        "past": "{me}叫人把沟留着，只搭了几块过路板。",
        "lean": {
          "caution": 1400
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "renown": 15
        }
      },
      {
        "id": "visit",
        "label": "去边上看看对面的人",
        "past": "{me}走到沟边，对面也有人蹲着抽烟。两下点了点头。",
        "lean": {
          "curiosity": 1400
        },
        "effects": {
          "temper": {
            "curiosity": 150
          },
          "stress": -60
        }
      }
    ]
  },
  {
    "id": "chunin-day",
    "title": "头一回带人",
    "body": "升了中忍，上头派给你两个下忍，两双眼睛等着你开口。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "promoted",
    "when": {
      "ninja_rank": {
        "op": "eq",
        "value": 2
      }
    },
    "kind": "moment",
    "options": [
      {
        "id": "teach",
        "label": "慢慢教",
        "past": "{me}把绑腿的缠法从头教起。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "renown": 10,
          "energy": 180
        },
        "echo": {
          "after": 60,
          "spread": 96,
          "text": "当年带过的下忍如今也带起了人，说话的口气像{me}。",
          "effects": {
            "stress": -120
          },
          "aside": true
        }
      },
      {
        "id": "strict",
        "label": "先立规矩",
        "past": "{me}头一句话先立了三条规矩。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "stress": -40
        }
      },
      {
        "id": "lead",
        "label": "走在前头做样子",
        "past": "{me}什么也没说，只管走在前头。",
        "lean": {
          "ambition": 900
        },
        "effects": {
          "renown": 15,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        }
      }
    ]
  },
  {
    "id": "clan-empty-seat",
    "title": "空着的位子",
    "body": "族里的饭桌空出一个位子，长辈说是留给你的，你却想先去外面看看。",
    "from": 240,
    "to": 9999,
    "every": 240,
    "cast": "successor",
    "when": {
      "in_clan": {
        "clan": "c1"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "sit",
        "label": "坐下来吃饭",
        "past": "{me}在族里的饭桌旁坐了下来。",
        "lean": {
          "loyalty": 800
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "renown": 20,
          "stress": -40
        }
      },
      {
        "id": "out",
        "label": "先去外面看看",
        "past": "{me}没有坐那个位子，先去了外面。",
        "lean": {
          "ambition": 1000
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "renown": 10,
          "energy": 150
        }
      },
      {
        "id": "give",
        "label": "让给后辈",
        "past": "{me}把那个位子让给了族里的后辈{other}。",
        "lean": {
          "loyalty": 600,
          "empathy": 600
        },
        "effects": {
          "renown": 15,
          "theirs": {
            "trust": 1000,
            "affection": 600
          }
        }
      }
    ]
  },
  {
    "id": "clan-field-quarrel",
    "title": "田界的吵闹",
    "body": "同族的{other}为分支的田界吵起来，两边都在等你开口。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": "enemy",
    "when": {
      "in_clan": {
        "clan": "c3"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "mediate",
        "label": "劝到双方让步",
        "past": "{me}在田头劝到两边各让一步。",
        "lean": {
          "empathy": 1000
        },
        "effects": {
          "renown": 30,
          "theirs": {
            "trust": 600,
            "affection": 300
          },
          "energy": 200
        }
      },
      {
        "id": "side",
        "label": "站到族长那边",
        "past": "{me}站到了族长那边，替对方说了几句话。",
        "lean": {
          "loyalty": 800
        },
        "effects": {
          "renown": 15,
          "theirs": {
            "trust": -200,
            "rivalry": 600
          }
        }
      },
      {
        "id": "watch",
        "label": "作壁上观",
        "past": "{me}站在田头看了一整天，什么也没说。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "temper": {
            "empathy": -150
          },
          "stress": 30
        }
      }
    ]
  },
  {
    "id": "clan-first-borrower",
    "title": "头一个来开口的",
    "body": "当上族长头一天，就有族人上门，说家里揭不开锅了。",
    "from": 144,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "clan_head",
    "kind": "moment",
    "options": [
      {
        "id": "own",
        "label": "从自己钱袋里贴补",
        "past": "{me}当上族长头一天，自掏腰包接济了族人。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "temper": {
            "empathy": 150
          },
          "renown": 30,
          "coins": {
            "with": "town",
            "pay": 3
          }
        },
        "echo": {
          "after": 60,
          "spread": 60,
          "text": "族里出了事，当年受过接济的那一家头一个站到{me}身后。",
          "effects": {
            "renown": 30,
            "stress": -100
          }
        }
      },
      {
        "id": "work",
        "label": "给对方找个活计做",
        "past": "{me}没有给钱，替上门的族人奔走找了个活计。",
        "lean": {
          "loyalty": 800,
          "caution": 600
        },
        "effects": {
          "renown": 20,
          "energy": 200
        }
      },
      {
        "id": "rule",
        "label": "说明规矩，这个口子不开",
        "past": "{me}当上族长头一天，回绝了上门借钱的族人。",
        "lean": {
          "caution": 1200,
          "empathy": -900
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "renown": -10,
          "stress": 60
        },
        "echo": {
          "after": 30,
          "spread": 48,
          "text": "族里人都晓得{me}说一不二，再没有人拿琐事来缠。",
          "effects": {
            "renown": 20,
            "stress": -80
          }
        }
      }
    ]
  },
  {
    "id": "clan-first-rite",
    "title": "祭祖的章程",
    "body": "做了族长，长辈捧来祭祖的旧章程，问今后照办还是改一改。",
    "from": 144,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "clan_head",
    "kind": "moment",
    "options": [
      {
        "id": "keep",
        "label": "一个字也不改",
        "past": "{me}做了族长，祭祖的章程一个字也没有改。",
        "lean": {
          "loyalty": 1200,
          "curiosity": -900
        },
        "effects": {
          "temper": {
            "loyalty": 200,
            "curiosity": -100
          },
          "renown": 20
        }
      },
      {
        "id": "trim",
        "label": "删掉费粮费力的几项",
        "past": "{me}把祭祖章程里费粮费力的几项划掉了。",
        "lean": {
          "curiosity": 900,
          "caution": -700
        },
        "effects": {
          "temper": {
            "curiosity": 150
          },
          "renown": -20,
          "stress": -80
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "族里年轻人说，自从{me}改了章程，祭祖那天总算人到得齐。",
          "effects": {
            "renown": 45
          }
        }
      },
      {
        "id": "hands",
        "label": "照旧办，样样亲手备",
        "past": "{me}照着旧章程，把祭祖用的东西样样亲手备齐。",
        "lean": {
          "ambition": 700,
          "loyalty": 600
        },
        "effects": {
          "renown": 40,
          "energy": 300
        }
      }
    ]
  },
  {
    "id": "combo-catch",
    "title": "不用喊了",
    "body": "这天还没出声，{other}已经站到了该站的位置上。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "kind": "chain",
    "options": [
      {
        "id": "name",
        "label": "给这一套起个名字",
        "past": "{me}和{other}给练熟的这一套起了个土名字。",
        "lean": {
          "curiosity": 800,
          "empathy": 500
        },
        "effects": {
          "mine": {
            "affection": 800
          },
          "theirs": {
            "affection": 800
          },
          "stress": -100
        },
        "echo": {
          "after": 120,
          "spread": 120,
          "text": "{me}对后辈讲起那个土名字，讲着讲着自己笑了。",
          "effects": {
            "stress": -80
          },
          "aside": true
        }
      },
      {
        "id": "hide",
        "label": "约好谁也不外传",
        "past": "{me}和{other}约好，这一套不叫旁人看见。",
        "lean": {
          "caution": 1300
        },
        "effects": {
          "mine": {
            "trust": 1000
          },
          "theirs": {
            "trust": 1000
          }
        }
      },
      {
        "id": "public",
        "label": "到场上练给人看",
        "past": "{me}和{other}在场上练了一回，围了一圈人。",
        "lean": {
          "ambition": 1300
        },
        "effects": {
          "renown": 35,
          "theirs": {
            "affection": 300
          }
        }
      }
    ]
  },
  {
    "id": "combo-try",
    "title": "对不上的拍子",
    "body": "{other}想和你合着出手。试了几回，总是差半步。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": "friend",
    "when": {
      "any": [
        {
          "knows_technique": {
            "technique": "t04"
          }
        },
        {
          "knows_technique": {
            "technique": "t05"
          }
        },
        {
          "knows_technique": {
            "technique": "t06"
          }
        },
        {
          "knows_technique": {
            "technique": "t03"
          }
        },
        {
          "knows_technique": {
            "technique": "t09"
          }
        },
        {
          "knows_technique": {
            "technique": "t12"
          }
        }
      ]
    },
    "kind": "stage",
    "options": [
      {
        "id": "count",
        "label": "定个口令从头练",
        "past": "{me}和{other}定下口令，一遍遍对拍子。",
        "lean": {
          "loyalty": 900,
          "caution": 500
        },
        "effects": {
          "mine": {
            "trust": 800
          },
          "theirs": {
            "trust": 800
          },
          "energy": 200,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        },
        "echo": {
          "after": 8,
          "spread": 18,
          "text": "",
          "effects": {},
          "next": "combo-catch",
          "alone": {
            "text": "{me}练功时还会下意识喊出和{other}定的口令。",
            "effects": {
              "stress": 80
            }
          }
        }
      },
      {
        "id": "follow",
        "label": "让对方迁就自己",
        "past": "{me}要{other}跟着自己的节奏来。",
        "lean": {
          "ambition": 1200
        },
        "effects": {
          "theirs": {
            "affection": -400
          },
          "energy": 150,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        }
      },
      {
        "id": "quit",
        "label": "说各打各的好",
        "past": "{me}说还是各打各的顺手。",
        "lean": {
          "caution": 700,
          "loyalty": -700
        },
        "effects": {
          "theirs": {
            "trust": -300
          },
          "stress": -30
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
    "id": "cracked-sheath",
    "title": "裂开的刀鞘",
    "body": "输了这一场，刀鞘裂了一道缝，走起路来咔咔响。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "defeat",
    "kind": "moment",
    "options": [
      {
        "id": "glue",
        "label": "自己熬胶补上",
        "past": "{me}熬了一小锅胶，把鞘缠紧晾干。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "energy": 120,
          "stress": -60
        }
      },
      {
        "id": "smith",
        "label": "找匠人换一只",
        "past": "{me}花钱换了一只新鞘。",
        "lean": {
          "ambition": 600
        },
        "effects": {
          "coins": {
            "with": "town",
            "pay": 2
          },
          "stress": -100
        }
      },
      {
        "id": "keepcrack",
        "label": "留着这道缝提醒自己",
        "past": "{me}没有修那道缝。",
        "lean": {
          "ambition": 900,
          "caution": -500
        },
        "effects": {
          "stress": 80,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        },
        "echo": {
          "after": 48,
          "spread": 72,
          "text": "{me}听惯了那一声响，再出手时稳了许多。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 60
            }
          },
          "aside": true
        }
      }
    ]
  },
  {
    "id": "craft-bad-furnace",
    "title": "总炸的炉子",
    "body": "{other}想让你替对方看看炉子为什么总是炸，说你的眼比对方的手准。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": "master",
    "when": {
      "has_gear": {
        "gear": "tool"
      }
    },
    "chance": 3000,
    "kind": "stage",
    "options": [
      {
        "id": "fix",
        "label": "帮对方改炉膛",
        "past": "{me}帮{other}改了炉膛，炉子再没有炸过。",
        "lean": {
          "curiosity": 1000
        },
        "effects": {
          "theirs": {
            "trust": 800,
            "obligation": 1000
          },
          "coins": {
            "with": "other",
            "pay": -2
          },
          "energy": 200
        }
      },
      {
        "id": "tip",
        "label": "只给个主意",
        "past": "{me}只给{other}说了个主意，就转身走了。",
        "lean": {
          "caution": 600
        },
        "effects": {
          "theirs": {
            "trust": 300
          },
          "energy": 40
        }
      },
      {
        "id": "busy",
        "label": "推说没空",
        "past": "{me}推说没空，没有去看{other}的炉子。",
        "lean": {
          "ambition": 600
        },
        "effects": {
          "theirs": {
            "trust": -200
          },
          "stress": 20
        }
      }
    ]
  },
  {
    "id": "cut-tassel",
    "title": "割断的刀穗",
    "body": "你输了。{other}顺手割走了你系了多年的那束穗子。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "defeat",
    "kind": "moment",
    "options": [
      {
        "id": "mark",
        "label": "记下这张脸",
        "past": "{me}一声没出，记住了{other}的脸。",
        "lean": {
          "ambition": 1200,
          "loyalty": 500
        },
        "effects": {
          "mine": {
            "rivalry": 1000
          },
          "stress": 100
        },
        "echo": {
          "after": 18,
          "spread": 36,
          "text": "",
          "effects": {},
          "next": "tassel-again",
          "alone": {
            "text": "{me}听说{other}不在了，那束穗子再也没处讨。",
            "effects": {
              "stress": 60
            }
          }
        }
      },
      {
        "id": "new",
        "label": "回去自己再编一束",
        "past": "{me}回家搓线，又编了一束新的。",
        "lean": {
          "caution": 700
        },
        "effects": {
          "energy": 100,
          "stress": -60
        }
      },
      {
        "id": "ask",
        "label": "当场开口讨回来",
        "past": "{me}当场开口要，{other}笑了笑没有给。",
        "lean": {
          "caution": -1100
        },
        "effects": {
          "renown": -10,
          "theirs": {
            "affection": 300
          },
          "hurt": 50
        }
      }
    ]
  },
  {
    "id": "deer-ice",
    "title": "暑天的冰",
    "body": "井边的蹄印里结着薄冰。孩子们蹲成一圈，拿手指去戳。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "near_creature": {
        "creature": "x-frost-deer"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "trail",
        "label": "顺着蹄印往山里找",
        "past": "{me}顺着结冰的蹄印找了两天霜蹄鹿。",
        "lean": {
          "curiosity": 1300,
          "ambition": 500
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "energy": 300,
          "xp": {
            "skill": "taijutsu",
            "amount": 100
          }
        }
      },
      {
        "id": "cool",
        "label": "刨些冰回去给病人退热",
        "past": "{me}刨了蹄印里的冰，送给发热的邻人。",
        "lean": {
          "empathy": 1500
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "renown": 15,
          "energy": 100,
          "xp": {
            "skill": "medicine",
            "amount": 90
          }
        },
        "echo": {
          "after": 12,
          "spread": 24,
          "text": "那户邻人提起{me}送冰的事，托人捎来一点心意。",
          "effects": {
            "renown": 15,
            "coins": {
              "with": "town",
              "pay": -2
            }
          }
        }
      },
      {
        "id": "shoo",
        "label": "叫孩子们离远些",
        "past": "{me}把孩子们赶回家，守了一夜。",
        "lean": {
          "caution": 1000,
          "loyalty": 600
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
    "id": "defeat-grain",
    "title": "交出去的粮",
    "body": "输了仗，要交粮。各家的口袋摆在路口，有的很瘪。",
    "from": 192,
    "to": 9999,
    "every": 60,
    "cast": null,
    "on": "war_lost",
    "kind": "moment",
    "options": [
      {
        "id": "fill",
        "label": "自己掏钱替瘪的补上",
        "past": "{me}掏钱替几户补足了数。",
        "lean": {
          "empathy": 1400
        },
        "effects": {
          "renown": 30,
          "coins": {
            "with": "town",
            "pay": 3
          }
        },
        "echo": {
          "after": 48,
          "spread": 96,
          "text": "当年被补过口袋的人家，记着{me}的好。",
          "effects": {
            "renown": 10,
            "stress": -100
          },
          "aside": true
        }
      },
      {
        "id": "count",
        "label": "按数收，一粒不让",
        "past": "{me}照着名册一袋袋过秤。",
        "lean": {
          "caution": 900,
          "empathy": -600
        },
        "effects": {
          "renown": -10,
          "stress": 60
        }
      },
      {
        "id": "bargain",
        "label": "同对面讨价还价",
        "past": "{me}同来收粮的人磨了半天嘴皮。",
        "lean": {
          "curiosity": 900
        },
        "effects": {
          "renown": 10,
          "energy": 160
        }
      }
    ]
  },
  {
    "id": "defeat-morning",
    "title": "败了的早上",
    "body": "仗打输了。街上的人低头走路，有人朝你这边看。",
    "from": 192,
    "to": 9999,
    "every": 60,
    "cast": null,
    "on": "war_lost",
    "kind": "moment",
    "options": [
      {
        "id": "face",
        "label": "走到街上去",
        "past": "{me}照常走上街，一个个打招呼。",
        "lean": {
          "loyalty": 1200
        },
        "effects": {
          "renown": 15,
          "stress": 100
        }
      },
      {
        "id": "pack",
        "label": "悄悄收拾细软",
        "past": "{me}夜里把要紧的东西打了个包袱。",
        "lean": {
          "caution": 1400
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": 40
        }
      },
      {
        "id": "vow",
        "label": "磨刀等下一回",
        "past": "{me}在灯下磨了半夜刀。",
        "lean": {
          "ambition": 1400
        },
        "effects": {
          "temper": {
            "ambition": 150
          },
          "energy": 120,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        }
      }
    ]
  },
  {
    "id": "disarmed-night",
    "title": "空手回家",
    "body": "跟了你多年的兵器被{other}拿走了。回家的路上，手不知往哪里放。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "disarmed",
    "kind": "moment",
    "options": [
      {
        "id": "remember",
        "label": "记住对方怎么拿走它",
        "past": "{me}一路上把{other}的动作想了又想。",
        "lean": {
          "ambition": 1200,
          "curiosity": 400
        },
        "effects": {
          "mine": {
            "rivalry": 900
          },
          "stress": 100
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "",
          "effects": {},
          "next": "seen-blade",
          "alone": {
            "text": "{me}听说{other}已经不在，那件兵器不知下落。",
            "effects": {
              "stress": 80
            }
          }
        }
      },
      {
        "id": "bare",
        "label": "从头练空手",
        "past": "{me}从那天起练起了空手功夫。",
        "lean": {
          "curiosity": 900
        },
        "effects": {
          "energy": 220,
          "xp": {
            "skill": "best",
            "amount": 100
          }
        }
      },
      {
        "id": "letgo",
        "label": "就当换了个主人",
        "past": "{me}对自己说，器物总有换手的时候。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "mine": {
            "rivalry": -500
          },
          "stress": -100
        }
      }
    ]
  },
  {
    "id": "dry-clothes",
    "title": "冬衣上的火花",
    "body": "脱冬衣时指尖蹦出一串细小的蓝光，吓着了旁边的人。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "any": [
        {
          "knows_technique": {
            "technique": "t-thunder-spark"
          }
        },
        {
          "knows_technique": {
            "technique": "t-thunder-net"
          }
        },
        {
          "knows_technique": {
            "technique": "t-thunder-step"
          }
        },
        {
          "knows_technique": {
            "technique": "t-thunder-spear"
          }
        },
        {
          "knows_technique": {
            "technique": "t-thunder-fall"
          }
        }
      ]
    },
    "kind": "stage",
    "options": [
      {
        "id": "laugh",
        "label": "逗大家再来一回",
        "past": "{me}又搓出一串蓝光，屋里的人笑成一团。",
        "lean": {
          "empathy": 700,
          "curiosity": 600
        },
        "effects": {
          "stress": -140
        }
      },
      {
        "id": "gather",
        "label": "试着把它攒起来",
        "past": "{me}关起门来，一点点攒指尖的那股麻。",
        "lean": {
          "curiosity": 900,
          "ambition": 700
        },
        "effects": {
          "energy": 150,
          "hurt": 40,
          "xp": {
            "skill": "best",
            "amount": 90
          }
        }
      },
      {
        "id": "gloves",
        "label": "缝一副布套戴着",
        "past": "{me}缝了布套，怕伤着人。",
        "lean": {
          "caution": 900,
          "empathy": 600
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "renown": 10
        }
      }
    ]
  },
  {
    "id": "dry-well",
    "title": "见底的井",
    "body": "邻里的井快见底了，有人听说你会用水，上门来问。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "any": [
        {
          "knows_technique": {
            "technique": "t-water-drop"
          }
        },
        {
          "knows_technique": {
            "technique": "t-water-rope"
          }
        },
        {
          "knows_technique": {
            "technique": "t-water-screen"
          }
        },
        {
          "knows_technique": {
            "technique": "t-water-wave"
          }
        },
        {
          "knows_technique": {
            "technique": "t-water-deep"
          }
        }
      ]
    },
    "kind": "stage",
    "options": [
      {
        "id": "try",
        "label": "下井试着引水",
        "past": "{me}下到井底，引了一夜的水。",
        "lean": {
          "empathy": 1400
        },
        "effects": {
          "renown": 35,
          "energy": 280
        },
        "echo": {
          "after": 48,
          "spread": 72,
          "text": "那口井一直没干，井沿上有人刻了{me}的名字。",
          "effects": {
            "renown": 20
          },
          "aside": true
        }
      },
      {
        "id": "honest",
        "label": "直说自己办不到",
        "past": "{me}直说这点本事引不动地下水。",
        "lean": {
          "loyalty": 700
        },
        "effects": {
          "renown": -5,
          "stress": -20
        }
      },
      {
        "id": "price",
        "label": "谈好工钱再动手",
        "past": "{me}讲定价钱，才下了井。",
        "lean": {
          "ambition": 900,
          "empathy": -600
        },
        "effects": {
          "renown": -5,
          "coins": {
            "with": "town",
            "pay": -3
          },
          "energy": 220
        }
      }
    ]
  },
  {
    "id": "eaves-rain",
    "title": "往上落的雨",
    "body": "{other}说那座倒檐的祠堂一到雨天，檐沟里的水是往上走的。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": "neighbour",
    "when": {
      "near_ruin": {
        "ruin": "u-eaves-shrine"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "ask",
        "label": "请{other}细说",
        "past": "{me}听{other}讲了倒檐祠的事。",
        "lean": {
          "curiosity": 1400
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "theirs": {
            "affection": 500
          },
          "energy": 100,
          "news": "u-eaves-shrine"
        }
      },
      {
        "id": "laugh",
        "label": "当作闲话听过",
        "past": "{me}把{other}说的当作闲话，没有放在心上。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "theirs": {
            "affection": -200
          }
        }
      },
      {
        "id": "sweep",
        "label": "带上扫帚去清一清门口",
        "past": "{me}把倒檐祠门口的落叶扫干净了。",
        "lean": {
          "loyalty": 1500
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "renown": 15,
          "energy": 200,
          "stress": -80
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "老人们说起{me}扫过祠门，凡是晚归的人都愿意让一让路。",
          "effects": {
            "renown": 20
          }
        }
      }
    ]
  },
  {
    "id": "empty-drum",
    "title": "半夜的锣鼓",
    "body": "{other}说荒台那边半夜有锣鼓声，点灯过去只看见帘子在晃。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": "neighbour",
    "when": {
      "near_ruin": {
        "ruin": "u-empty-stage"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "ask",
        "label": "请{other}细说",
        "past": "{me}听{other}讲了荒戏台的事。",
        "lean": {
          "curiosity": 1400
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "theirs": {
            "affection": 500
          },
          "energy": 100,
          "news": "u-empty-stage"
        }
      },
      {
        "id": "laugh",
        "label": "当作闲话听过",
        "past": "{me}把{other}说的当作闲话，没有放在心上。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "theirs": {
            "affection": -200
          }
        }
      },
      {
        "id": "watch",
        "label": "搬张凳子去台下坐一夜",
        "past": "{me}搬了张凳子在荒戏台下坐到天亮。",
        "lean": {
          "curiosity": 500,
          "caution": -700
        },
        "effects": {
          "energy": 200,
          "stress": -80,
          "xp": {
            "skill": "genjutsu",
            "amount": 80
          }
        }
      }
    ]
  },
  {
    "id": "empty-peg",
    "title": "空出来的钉子",
    "body": "东西送走或卖掉以后，墙上空出一枚钉子。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "lost_gear",
    "kind": "moment",
    "options": [
      {
        "id": "forget",
        "label": "拔了钉子",
        "past": "{me}把钉子拔了，墙上只剩一个小洞。",
        "lean": {
          "caution": -600
        },
        "effects": {
          "stress": -60
        }
      },
      {
        "id": "save",
        "label": "另攒一件更好的",
        "past": "{me}从这个月起另存一份钱。",
        "lean": {
          "ambition": 1100
        },
        "effects": {
          "temper": {
            "ambition": 150
          },
          "stress": 30
        },
        "echo": {
          "after": 18,
          "spread": 30,
          "text": "墙上那枚钉子又挂上了东西，{me}看了半天。",
          "effects": {
            "stress": -90
          },
          "aside": true
        }
      },
      {
        "id": "hang",
        "label": "挂上一把干草药",
        "past": "{me}在钉子上挂了一束干草药。",
        "lean": {
          "empathy": 800
        },
        "effects": {
          "renown": 5,
          "stress": -40
        }
      }
    ]
  },
  {
    "id": "fallen-foe",
    "title": "倒下的对手",
    "body": "{other}坐在地上喘气，手边够不着兵器，抬眼看你。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "victory",
    "kind": "moment",
    "options": [
      {
        "id": "water",
        "label": "递过去一壶水",
        "past": "{me}把水壶递给了{other}。",
        "lean": {
          "empathy": 1400
        },
        "effects": {
          "theirs": {
            "rivalry": -800,
            "obligation": 900
          },
          "care": 150
        },
        "echo": {
          "after": 48,
          "spread": 96,
          "text": "{other}在渡口替{me}付了一回船钱，没有多话。",
          "effects": {
            "stress": -80
          }
        }
      },
      {
        "id": "name",
        "label": "要对方记住自己名字",
        "past": "{me}对{other}报了一遍自己的名字。",
        "lean": {
          "ambition": 1400
        },
        "effects": {
          "renown": 30,
          "theirs": {
            "rivalry": 900,
            "fear": 500
          }
        }
      },
      {
        "id": "go",
        "label": "转身就走",
        "past": "{me}没有回头。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "theirs": {
            "rivalry": 200
          },
          "stress": -30
        }
      }
    ]
  },
  {
    "id": "feathers-first",
    "title": "头一回落羽",
    "body": "千羽头一回使全，收势以后院子里的树一片叶子也不剩。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "technique_learned",
    "of": "t15",
    "kind": "moment",
    "options": [
      {
        "id": "bury",
        "label": "把落下的刃一片片拾起来",
        "past": "{me}头一回使全千羽，事后蹲着拾了一下午。",
        "lean": {
          "empathy": 900,
          "caution": 900
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "energy": 150,
          "stress": -80
        }
      },
      {
        "id": "again",
        "label": "趁手热再使一回",
        "past": "{me}头一回使全千羽，当天又使了一回。",
        "lean": {
          "ambition": 1500,
          "caution": -700
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "energy": 350,
          "xp": {
            "skill": "ninjutsu",
            "amount": 150
          }
        }
      },
      {
        "id": "hide",
        "label": "往后只在僻静处练",
        "past": "{me}学成千羽后，只在僻静处练。",
        "lean": {
          "caution": 1400
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "xp": {
            "skill": "ninjutsu",
            "amount": 40
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}藏了许久的本事到底被人看见，传得比原样还厉害。",
          "effects": {
            "renown": 40
          }
        }
      }
    ]
  },
  {
    "id": "field-wind",
    "title": "草原上的风",
    "body": "原上风大，扔出去的东西总偏向一边。",
    "from": 168,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "in_province": {
        "province": "p1"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "train",
        "label": "迎着风练一整天",
        "past": "{me}迎着风练到太阳落山。",
        "lean": {
          "ambition": 900,
          "curiosity": 600
        },
        "effects": {
          "energy": 220,
          "xp": {
            "skill": "best",
            "amount": 100
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}出手时不觉间顺上了风势。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 60
            }
          },
          "aside": true
        }
      },
      {
        "id": "learnfrom",
        "label": "跟放牧的人学看草",
        "past": "{me}跟着放牧的人学看草倒向哪边。",
        "lean": {
          "empathy": 800,
          "curiosity": 500
        },
        "effects": {
          "renown": 10,
          "energy": 80,
          "stress": -50
        }
      },
      {
        "id": "rest",
        "label": "躺在石堆旁听风",
        "past": "{me}躺在旧石堆旁听了半天风。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "stress": -130
        }
      }
    ]
  },
  {
    "id": "first-element",
    "title": "指尖的动静",
    "body": "练功时指尖有点异样，说不清是热是麻。旁边的水碗起了细纹。",
    "from": 144,
    "to": 420,
    "every": null,
    "cast": null,
    "kind": "stage",
    "options": [
      {
        "id": "test",
        "label": "摆几样东西试一试",
        "past": "{me}在桌上摆了灯芯、细沙和一碗水，一样样试。",
        "lean": {
          "curiosity": 1500
        },
        "effects": {
          "energy": 150,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}终于弄清自己身上的气偏向哪一路，练起来顺手多了。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 100
            }
          },
          "aside": true
        }
      },
      {
        "id": "elder",
        "label": "请年长的人来看",
        "past": "{me}请人来看，对方只说慢慢会知道。",
        "lean": {
          "caution": 900,
          "loyalty": 500
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "stress": -60
        }
      },
      {
        "id": "ignore",
        "label": "甩甩手接着练",
        "past": "{me}甩了甩手，照旧练下去。",
        "lean": {
          "curiosity": -1000
        },
        "effects": {
          "xp": {
            "skill": "best",
            "amount": 40
          }
        }
      }
    ]
  },
  {
    "id": "first-gate",
    "title": "村口的第一根桩",
    "body": "新村还没有门。众人问第一根桩立在哪里，做什么样子。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "founded",
    "kind": "moment",
    "options": [
      {
        "id": "plain",
        "label": "就用山上的直木",
        "past": "{me}砍了一根直木立在村口，什么也没刻。",
        "lean": {
          "caution": 700
        },
        "effects": {
          "renown": 10
        }
      },
      {
        "id": "carve",
        "label": "刻上头一批人的名字",
        "past": "{me}把头一批落户人的名字刻在桩上。",
        "lean": {
          "empathy": 1300,
          "loyalty": 700
        },
        "effects": {
          "renown": 25,
          "energy": 200
        },
        "echo": {
          "after": 180,
          "spread": 120,
          "text": "{me}带着晚辈认桩上的名字，有几个已经摸得发亮。",
          "effects": {
            "stress": -100
          },
          "aside": true
        }
      },
      {
        "id": "tall",
        "label": "立一座高大的门",
        "past": "{me}花钱请匠人起了一座高门。",
        "lean": {
          "ambition": 1500
        },
        "effects": {
          "renown": 40,
          "coins": {
            "with": "town",
            "pay": 3
          }
        }
      }
    ]
  },
  {
    "id": "first-kage-night",
    "title": "头一夜的位子",
    "body": "坐上某影之位的头一夜，屋里只剩你一个人。那把椅子比看着硬。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "became_kage",
    "kind": "moment",
    "options": [
      {
        "id": "read",
        "label": "把旧卷宗看到天亮",
        "past": "{me}把前人留下的卷宗翻到天亮。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "renown": 15,
          "energy": 220
        }
      },
      {
        "id": "walk",
        "label": "换旧衣到街上走走",
        "past": "{me}换了旧衣，在街上听人怎么说。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "energy": 120,
          "stress": -60
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}记得那夜面摊上的一句抱怨，下令改了一条旧例。",
          "effects": {
            "renown": 30
          },
          "aside": true
        }
      },
      {
        "id": "sleep",
        "label": "什么也不想，睡一觉",
        "past": "{me}靠在椅背上睡着了。",
        "lean": {
          "caution": -500
        },
        "effects": {
          "stress": -150
        }
      }
    ]
  },
  {
    "id": "first-seal",
    "title": "头一件案子",
    "body": "做主事没几天，两家人为一棵树吵到你门口。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "office",
    "kind": "moment",
    "options": [
      {
        "id": "half",
        "label": "一家一半",
        "past": "{me}判果子两家对半分。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "renown": 5,
          "stress": 40
        }
      },
      {
        "id": "look",
        "label": "亲自去看树根",
        "past": "{me}到地头看了树根和旧界石，才开口。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "temper": {
            "curiosity": 150
          },
          "renown": 20,
          "energy": 180
        }
      },
      {
        "id": "elder",
        "label": "请老人来说旧事",
        "past": "{me}请了村里最老的人来认这棵树。",
        "lean": {
          "loyalty": 800,
          "empathy": 700
        },
        "effects": {
          "renown": 10,
          "stress": -30
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "后来遇到难断的事，老人总肯替{me}坐一坐。",
          "effects": {
            "renown": 15
          },
          "aside": true
        }
      }
    ]
  },
  {
    "id": "first-winter-seed",
    "title": "留种",
    "body": "新村的粮不多。有人主张全吃了，有人主张留一半做种。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "founded",
    "kind": "moment",
    "options": [
      {
        "id": "keep",
        "label": "留足种子，勒紧肚子",
        "past": "{me}封了种子缸，自己带头喝稀的。",
        "lean": {
          "caution": 1400
        },
        "effects": {
          "renown": 15,
          "hurt": 40,
          "stress": 120
        },
        "echo": {
          "after": 12,
          "spread": 18,
          "text": "地里出苗那天，没有人再提当初挨饿的事。",
          "effects": {
            "renown": 25
          },
          "aside": true
        }
      },
      {
        "id": "eat",
        "label": "先让大家吃饱",
        "past": "{me}开了缸，让人人吃了一顿饱饭。",
        "lean": {
          "empathy": 900,
          "caution": -900
        },
        "effects": {
          "renown": 20,
          "stress": -60
        },
        "echo": {
          "after": 10,
          "spread": 12,
          "text": "下种时种子不够，{me}挨家去凑。",
          "effects": {
            "energy": 200,
            "stress": 120
          },
          "aside": true
        }
      },
      {
        "id": "buy",
        "label": "自己掏钱去外头买",
        "past": "{me}掏出积蓄，到外头换了种子回来。",
        "lean": {
          "loyalty": 900
        },
        "effects": {
          "renown": 30,
          "coins": {
            "with": "town",
            "pay": 3
          }
        }
      }
    ]
  },
  {
    "id": "ford-water",
    "title": "大河的水声",
    "body": "河水在脚边打转，站久了觉得腿跟着水走。",
    "from": 168,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "any": [
        {
          "in_province": {
            "province": "p2"
          }
        },
        {
          "in_province": {
            "province": "p4"
          }
        },
        {
          "in_province": {
            "province": "p7"
          }
        },
        {
          "in_province": {
            "province": "p8"
          }
        }
      ]
    },
    "kind": "stage",
    "options": [
      {
        "id": "train",
        "label": "站进水里练步子",
        "past": "{me}站在齐膝的水里走了一下午步子。",
        "lean": {
          "ambition": 900,
          "curiosity": 600
        },
        "effects": {
          "energy": 220,
          "xp": {
            "skill": "best",
            "amount": 100
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}走起步来像顺着水，稳而不滞。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 60
            }
          },
          "aside": true
        }
      },
      {
        "id": "learnfrom",
        "label": "帮人撑一天船",
        "past": "{me}替人撑了一天船，手心起了泡。",
        "lean": {
          "empathy": 800,
          "curiosity": 500
        },
        "effects": {
          "renown": 10,
          "energy": 80,
          "stress": -50
        }
      },
      {
        "id": "rest",
        "label": "坐在岸边看水",
        "past": "{me}坐在岸边看水看到天黑。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "stress": -130
        }
      }
    ]
  },
  {
    "id": "freed-road",
    "title": "回来的路",
    "body": "你终于走在回去的路上。路边有个卖汤的摊子，闻着很香。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "freed",
    "kind": "moment",
    "options": [
      {
        "id": "soup",
        "label": "坐下慢慢喝完",
        "past": "{me}在路边坐下，把一碗汤喝得很慢。",
        "lean": {
          "caution": 600
        },
        "effects": {
          "coins": {
            "with": "town",
            "pay": 1
          },
          "stress": -160
        }
      },
      {
        "id": "rush",
        "label": "不停脚赶回去",
        "past": "{me}一口气赶了回去。",
        "lean": {
          "loyalty": 1200
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "renown": 10,
          "energy": 200
        }
      },
      {
        "id": "detour",
        "label": "绕远路不让人看见",
        "past": "{me}挑了没人的山路，夜里才进门。",
        "lean": {
          "caution": 1100
        },
        "effects": {
          "stress": 60
        }
      }
    ]
  },
  {
    "id": "freed-sleep",
    "title": "门闩",
    "body": "回到家以后，你夜里总要起来摸一摸门闩。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "freed",
    "kind": "moment",
    "options": [
      {
        "id": "talk",
        "label": "找人说一说被关的日子",
        "past": "{me}把关着的那些日子说给人听。",
        "lean": {
          "empathy": 700,
          "curiosity": 400
        },
        "effects": {
          "temper": {
            "empathy": 150
          },
          "stress": -150
        }
      },
      {
        "id": "train",
        "label": "起来练到天亮",
        "past": "{me}夜里睡不着，就在院里练到天亮。",
        "lean": {
          "ambition": 1300
        },
        "effects": {
          "energy": 220,
          "stress": 40,
          "xp": {
            "skill": "best",
            "amount": 100
          }
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "{me}说从那以后没有人能再轻易绑住自己。",
          "effects": {
            "renown": 15
          },
          "aside": true
        }
      },
      {
        "id": "lock",
        "label": "再钉一道门闩",
        "past": "{me}在门上又钉了一道闩。",
        "lean": {
          "caution": 1400
        },
        "effects": {
          "temper": {
            "caution": 300
          },
          "stress": -60
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "有一夜真有人来撬门，那道闩挡住了。",
          "effects": {
            "stress": -90
          },
          "aside": true
        }
      }
    ]
  },
  {
    "id": "grain-knock",
    "title": "量斗响",
    "body": "{other}说沙丘底下夜里有人量粮，一斗一斗数得很慢。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": "neighbour",
    "when": {
      "near_ruin": {
        "ruin": "u-sand-granary"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "ask",
        "label": "请{other}细说",
        "past": "{me}听{other}讲了沙下仓的事。",
        "lean": {
          "curiosity": 1400
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "theirs": {
            "affection": 500
          },
          "energy": 100,
          "news": "u-sand-granary"
        }
      },
      {
        "id": "laugh",
        "label": "当作闲话听过",
        "past": "{me}把{other}说的当作闲话，没有放在心上。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "theirs": {
            "affection": -200
          }
        }
      },
      {
        "id": "count",
        "label": "夜里去沙丘边数那响声",
        "past": "{me}在沙丘边守了一夜，数那一声声量斗。",
        "lean": {
          "curiosity": 600,
          "caution": -800
        },
        "effects": {
          "energy": 200,
          "xp": {
            "skill": "genjutsu",
            "amount": 100
          }
        }
      }
    ]
  },
  {
    "id": "hearth-fire",
    "title": "灶膛",
    "body": "灶里的火忽然蹿高一截，你手上的动作刚停。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "any": [
        {
          "knows_technique": {
            "technique": "t-fire-ember"
          }
        },
        {
          "knows_technique": {
            "technique": "t-fire-wall"
          }
        },
        {
          "knows_technique": {
            "technique": "t-fire-sky"
          }
        },
        {
          "knows_technique": {
            "technique": "t-spilled-lamp"
          }
        }
      ]
    },
    "kind": "stage",
    "options": [
      {
        "id": "control",
        "label": "学着把火压稳",
        "past": "{me}对着灶膛练到能让火苗稳住。",
        "lean": {
          "caution": 700,
          "curiosity": 700
        },
        "effects": {
          "energy": 150,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        }
      },
      {
        "id": "show",
        "label": "烧饭时露一手",
        "past": "{me}在众人面前把一锅水眨眼烧开。",
        "lean": {
          "ambition": 1200
        },
        "effects": {
          "temper": {
            "ambition": 150
          },
          "renown": 25
        },
        "echo": {
          "after": 30,
          "spread": 48,
          "text": "镇上办大灶的时候，总有人来请{me}帮忙。",
          "effects": {
            "renown": 10,
            "coins": {
              "with": "town",
              "pay": -2
            }
          },
          "aside": true
        }
      },
      {
        "id": "stop",
        "label": "往后做饭不用本事",
        "past": "{me}说定了，灶边只用柴火。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": -60
        }
      }
    ]
  },
  {
    "id": "higher-seat",
    "title": "有人劝进",
    "body": "饭桌上有人压低声音：凭你如今的名声，坐的位子不该只到这里。",
    "from": 240,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "all": [
        {
          "holds_office": {}
        },
        {
          "renown": {
            "op": "gte",
            "value": 60
          }
        }
      ]
    },
    "kind": "stage",
    "options": [
      {
        "id": "listen",
        "label": "让对方把话说完",
        "past": "{me}添了一碗酒，听到夜深。",
        "lean": {
          "ambition": 1500
        },
        "effects": {
          "temper": {
            "ambition": 300
          },
          "stress": 80
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "那晚的话在{me}心里生了根，做事开始往远处看。",
          "effects": {
            "renown": 20
          },
          "aside": true
        }
      },
      {
        "id": "refuse",
        "label": "当场把话截住",
        "past": "{me}放下筷子，说这话到此为止。",
        "lean": {
          "loyalty": 1400
        },
        "effects": {
          "temper": {
            "loyalty": 300,
            "ambition": -200
          },
          "renown": 15
        }
      },
      {
        "id": "vague",
        "label": "笑一笑换个话头",
        "past": "{me}笑了笑，问起今年的收成。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "stress": 30
        },
        "echo": {
          "after": 30,
          "spread": 60,
          "text": "那人又把话提起来时，{me}已经想好了怎么答。",
          "effects": {
            "renown": 10,
            "stress": -60
          },
          "aside": true
        }
      }
    ]
  },
  {
    "id": "hill-storm",
    "title": "云底下",
    "body": "梯田上头云压得很低，衣角噼啪作响。",
    "from": 168,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "in_province": {
        "province": "p5"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "train",
        "label": "趁着雷天练手",
        "past": "{me}趁雷声在田埂上练手。",
        "lean": {
          "ambition": 900,
          "curiosity": 600
        },
        "effects": {
          "energy": 220,
          "xp": {
            "skill": "best",
            "amount": 100
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}出手时快了半拍，连自己都吃惊。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 60
            }
          },
          "aside": true
        }
      },
      {
        "id": "learnfrom",
        "label": "帮着收晒的稻子",
        "past": "{me}抢在雨前帮人收了稻子。",
        "lean": {
          "empathy": 800,
          "curiosity": 500
        },
        "effects": {
          "renown": 10,
          "energy": 80,
          "stress": -50
        }
      },
      {
        "id": "rest",
        "label": "躲进竹棚看云",
        "past": "{me}坐在竹棚里看云压过来。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "stress": -130
        }
      }
    ]
  },
  {
    "id": "jonin-day",
    "title": "新的护臂",
    "body": "升了上忍，熟人凑钱打了一副护臂送来。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "promoted",
    "when": {
      "ninja_rank": {
        "op": "eq",
        "value": 3
      }
    },
    "kind": "moment",
    "options": [
      {
        "id": "wear",
        "label": "当场戴上",
        "past": "{me}当场戴上护臂，转了转手腕。",
        "lean": {
          "ambition": 900
        },
        "effects": {
          "renown": 25,
          "stress": -60
        }
      },
      {
        "id": "thank",
        "label": "挨个回礼",
        "past": "{me}记下名字，挨个回了礼。",
        "lean": {
          "loyalty": 1100
        },
        "effects": {
          "renown": 20,
          "coins": {
            "with": "town",
            "pay": 2
          }
        },
        "echo": {
          "after": 48,
          "spread": 96,
          "text": "危急时，当年凑钱的人一个不少地来了。",
          "effects": {
            "renown": 20,
            "stress": -80
          },
          "aside": true
        }
      },
      {
        "id": "save",
        "label": "收起来舍不得用",
        "past": "{me}把护臂包好放在枕边。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "stress": -90
        }
      }
    ]
  },
  {
    "id": "kage-gifts",
    "title": "门口堆的礼",
    "body": "新上任，门口堆起各家送来的东西。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "became_kage",
    "kind": "moment",
    "options": [
      {
        "id": "return",
        "label": "一件件退回去",
        "past": "{me}叫人按着名帖一件件送回。",
        "lean": {
          "loyalty": 900,
          "caution": 700
        },
        "effects": {
          "renown": 30,
          "stress": 40
        }
      },
      {
        "id": "share",
        "label": "转送给缺东西的人家",
        "past": "{me}把礼分给了缺东西的人家。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "renown": 20
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "送礼的人家里有人不高兴，也有人从此服气。",
          "effects": {
            "renown": 10
          },
          "aside": true
        }
      },
      {
        "id": "keep",
        "label": "收下，记在心里",
        "past": "{me}让人抬进库房。",
        "lean": {
          "ambition": 1100,
          "loyalty": -500
        },
        "effects": {
          "renown": -20,
          "coins": {
            "with": "town",
            "pay": -3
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
    "id": "kid-found-purse",
    "title": "拾到的钱袋",
    "body": "路上拾到一个钱袋，认得是{other}的。里头的钱够买好些东西。",
    "from": 84,
    "to": 143,
    "every": null,
    "cast": "neighbour",
    "kind": "stage",
    "options": [
      {
        "id": "return",
        "label": "原样送回去",
        "past": "{me}把拾到的钱袋原样送还给{other}。",
        "lean": {
          "loyalty": 1100
        },
        "effects": {
          "temper": {
            "loyalty": 250
          },
          "theirs": {
            "trust": 1200,
            "affection": 500
          }
        }
      },
      {
        "id": "reward",
        "label": "送回去，开口讨一枚",
        "past": "{me}送还钱袋时，向{other}讨了一枚钱。",
        "lean": {
          "ambition": 1000
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "theirs": {
            "affection": -300
          },
          "coins": {
            "with": "other",
            "pay": -1
          }
        }
      },
      {
        "id": "hide",
        "label": "塞进怀里不作声",
        "past": "{me}把拾到的钱袋塞进怀里，没有作声。",
        "lean": {
          "loyalty": -1300,
          "caution": -500
        },
        "effects": {
          "temper": {
            "loyalty": -200
          },
          "coins": {
            "with": "other",
            "pay": -3
          },
          "stress": 80
        },
        "echo": {
          "after": 18,
          "spread": 36,
          "text": "{other}认出了{me}手里那只旧钱袋，站在原地看了很久。",
          "effects": {
            "renown": -30,
            "theirs": {
              "trust": -1500,
              "rivalry": 500
            }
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
    "id": "kid-night-voices",
    "title": "隔墙的争声",
    "body": "夜里听见{other}压着嗓子同人争，话里好像带着你的名字。",
    "from": 84,
    "to": 143,
    "every": null,
    "cast": "parent",
    "kind": "stage",
    "options": [
      {
        "id": "out",
        "label": "推门出去问个明白",
        "past": "{me}半夜推门出去，问{other}在争什么。",
        "lean": {
          "caution": -900,
          "curiosity": 900
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "theirs": {
            "trust": 600,
            "affection": -300
          },
          "stress": -40
        }
      },
      {
        "id": "sleep",
        "label": "蒙上头装作睡着",
        "past": "{me}蒙上头，装作什么也没听见。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": 100
        },
        "echo": {
          "after": 96,
          "spread": 60,
          "text": "{me}长大后问起那一夜，{other}想了很久才说，当时是在为{me}的事求人。",
          "effects": {
            "mine": {
              "affection": 800,
              "trust": 600
            },
            "stress": -100
          }
        }
      },
      {
        "id": "help",
        "label": "第二天抢着多干活",
        "past": "{me}第二天早早起来，抢着替{other}干活。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "theirs": {
            "affection": 800
          },
          "energy": 150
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
    "id": "kid-spent-darts",
    "title": "散场后的木镖",
    "body": "练功场散了，草把上下插着好些掷偏的木镖，没人来收。",
    "from": 84,
    "to": 143,
    "every": null,
    "cast": null,
    "kind": "stage",
    "options": [
      {
        "id": "throw",
        "label": "拾起来自己掷到天黑",
        "past": "{me}拾起场上的木镖，一个人掷到天黑。",
        "lean": {
          "ambition": 1200
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "energy": 100,
          "xp": {
            "skill": "taijutsu",
            "amount": 60
          }
        }
      },
      {
        "id": "collect",
        "label": "拢齐了送回架上",
        "past": "{me}把散落的木镖拢齐，送回架上。",
        "lean": {
          "loyalty": 900,
          "caution": 600
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "renown": 10
        },
        "echo": {
          "after": 12,
          "spread": 36,
          "text": "管练功场的人记得{me}收过木镖，许{me}在边上跟着练。",
          "effects": {
            "xp": {
              "skill": "taijutsu",
              "amount": 60
            }
          }
        }
      },
      {
        "id": "whittle",
        "label": "挑两支削成小玩意",
        "past": "{me}拿两支掷偏的木镖削成了小玩意。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "stress": -80,
          "xp": {
            "skill": "craft",
            "amount": 40
          }
        }
      }
    ]
  },
  {
    "id": "kid-split-sword",
    "title": "裂开的木刀",
    "body": "你借{other}的木刀敲树干玩，刀身裂开一道长缝。",
    "from": 84,
    "to": 143,
    "every": null,
    "cast": "playmate",
    "kind": "stage",
    "options": [
      {
        "id": "confess",
        "label": "拿着裂刀去认错",
        "past": "{me}拿着敲裂的木刀去向{other}认错。",
        "lean": {
          "loyalty": 1100
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "theirs": {
            "trust": 1000,
            "affection": -200
          },
          "stress": -40
        }
      },
      {
        "id": "carve",
        "label": "削一把新的赔上",
        "past": "{me}削了好几天，赔给{other}一把歪歪扭扭的木刀。",
        "lean": {
          "empathy": 800,
          "curiosity": 600
        },
        "effects": {
          "theirs": {
            "affection": 800
          },
          "energy": 150,
          "xp": {
            "skill": "craft",
            "amount": 40
          }
        },
        "echo": {
          "after": 36,
          "spread": 48,
          "text": "{other}还留着{me}削的那把歪木刀，拿出来笑了半天。",
          "effects": {
            "theirs": {
              "affection": 600
            },
            "stress": -100
          }
        }
      },
      {
        "id": "wrap",
        "label": "缠上布条悄悄放回去",
        "past": "{me}用布条缠住裂缝，把木刀悄悄放回{other}门边。",
        "lean": {
          "caution": 900,
          "loyalty": -900
        },
        "effects": {
          "temper": {
            "loyalty": -200
          },
          "stress": 80
        },
        "echo": {
          "after": 3,
          "spread": 9,
          "text": "木刀在{other}手里断成两截，{other}一下子想起是谁借过。",
          "effects": {
            "theirs": {
              "trust": -900,
              "rivalry": 300
            }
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
  },
  {
    "id": "lamp-first",
    "title": "灯油账",
    "body": "泼灯练成时，墙根焦了一片，灯油钱也花得不少。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "technique_learned",
    "of": "t-spilled-lamp",
    "kind": "moment",
    "options": [
      {
        "id": "pay",
        "label": "照价赔给房主",
        "past": "{me}练成泼灯后，把熏坏的墙照价赔了。",
        "lean": {
          "loyalty": 1600,
          "empathy": 900
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "renown": 20,
          "coins": {
            "with": "town",
            "pay": 3
          }
        }
      },
      {
        "id": "patch",
        "label": "自己和泥补墙",
        "past": "{me}自己和泥补好了泼灯熏坏的墙。",
        "lean": {
          "empathy": 700,
          "caution": 700
        },
        "effects": {
          "energy": 250,
          "xp": {
            "skill": "craft",
            "amount": 90
          }
        }
      },
      {
        "id": "dark",
        "label": "换到河滩上接着练",
        "past": "{me}搬到河滩上接着练泼灯。",
        "lean": {
          "ambition": 1400
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "stress": 80,
          "xp": {
            "skill": "ninjutsu",
            "amount": 90
          }
        }
      }
    ]
  },
  {
    "id": "lesson-farewell",
    "title": "学到这里",
    "body": "{other}合上手里的东西，说这一段能教的都教完了。",
    "from": 96,
    "to": 9999,
    "every": 240,
    "cast": null,
    "on": "graduated",
    "kind": "moment",
    "options": [
      {
        "id": "gift",
        "label": "备一份谢礼送去",
        "past": "学完以后，{me}备了谢礼送到{other}手上。",
        "lean": {
          "loyalty": 1200
        },
        "effects": {
          "renown": 10,
          "theirs": {
            "affection": 1200,
            "trust": 800
          },
          "coins": {
            "with": "other",
            "pay": 2
          }
        },
        "echo": {
          "after": 60,
          "spread": 60,
          "text": "{other}听说{me}遇上难处，不等开口就上门指点了半天。",
          "effects": {
            "stress": -60,
            "xp": {
              "skill": "best",
              "amount": 60
            }
          }
        }
      },
      {
        "id": "ask",
        "label": "缠着再问一处难的",
        "past": "{me}缠着{other}把最难的一处又问了一遍。",
        "lean": {
          "curiosity": 1300,
          "caution": -400
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "theirs": {
            "affection": -300
          },
          "energy": 150,
          "xp": {
            "skill": "theirs",
            "amount": 60
          }
        }
      },
      {
        "id": "bow",
        "label": "道一声谢就走",
        "past": "{me}向{other}道了声谢，转身走了。",
        "lean": {
          "ambition": 800,
          "loyalty": -700
        },
        "effects": {
          "temper": {
            "loyalty": -100
          },
          "stress": -80
        }
      }
    ]
  },
  {
    "id": "lesson-show",
    "title": "露两手",
    "body": "从{other}那里学完回来，同伴围上来，非要看你露两手。",
    "from": 96,
    "to": 9999,
    "every": 240,
    "cast": null,
    "on": "graduated",
    "kind": "moment",
    "options": [
      {
        "id": "show",
        "label": "当场使出来",
        "past": "学成回来，{me}当着同伴使了一遍。",
        "lean": {
          "ambition": 1200,
          "caution": -700
        },
        "effects": {
          "renown": 30,
          "energy": 150
        },
        "echo": {
          "after": 12,
          "spread": 24,
          "text": "照着{me}那天的样子学的人扭伤了手，家里人找上门来。",
          "effects": {
            "renown": -25,
            "stress": 60
          }
        }
      },
      {
        "id": "wait",
        "label": "说还没练熟，回去再练",
        "past": "{me}推说还没练熟，回去又关起门练了许久。",
        "lean": {
          "caution": 1300
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "stress": 40,
          "xp": {
            "skill": "theirs",
            "amount": 50
          }
        }
      },
      {
        "id": "credit",
        "label": "说都是{other}的本事",
        "past": "{me}对同伴说，这点东西全靠{other}肯教。",
        "lean": {
          "loyalty": 900,
          "empathy": 700
        },
        "effects": {
          "temper": {
            "loyalty": 150
          },
          "theirs": {
            "affection": 800,
            "trust": 500
          }
        },
        "echo": {
          "after": 36,
          "spread": 36,
          "text": "{other}听见了{me}当初那句话，逢人便说没有白教。",
          "effects": {
            "renown": 30
          }
        }
      }
    ]
  },
  {
    "id": "master-flame-critique",
    "title": "火候差了一截",
    "body": "{other}看你使出流火，眉头一皱，说你的火候差了一截。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": "master",
    "when": {
      "knows_technique": {
        "technique": "t05"
      }
    },
    "chance": 3500,
    "kind": "stage",
    "options": [
      {
        "id": "redo",
        "label": "当场重练",
        "past": "{me}当场在{other}面前重练流火。",
        "lean": {
          "ambition": 800
        },
        "effects": {
          "renown": 10,
          "energy": 200,
          "xp": {
            "skill": "best",
            "amount": 100
          }
        }
      },
      {
        "id": "argue",
        "label": "顶嘴",
        "past": "{me}顶撞了{other}，两人不欢而散。",
        "lean": {
          "ambition": 600
        },
        "effects": {
          "temper": {
            "loyalty": -100
          },
          "theirs": {
            "trust": -200
          },
          "stress": 60
        }
      },
      {
        "id": "accept",
        "label": "收下批评",
        "past": "{me}收下{other}的批评，请对方指点火候。",
        "lean": {
          "loyalty": 1200
        },
        "effects": {
          "theirs": {
            "trust": 600,
            "affection": 300
          },
          "teach": 100
        }
      }
    ]
  },
  {
    "id": "mate-debt",
    "title": "队友的难处",
    "body": "{other}练完不走，吞吞吐吐说家里缺钱，问能不能先借一点。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": "teammate",
    "when": {
      "has_team": {}
    },
    "kind": "stage",
    "options": [
      {
        "id": "lend",
        "label": "把钱拿出来",
        "past": "{me}把钱塞给{other}，没有写字据。",
        "lean": {
          "loyalty": 1100
        },
        "effects": {
          "theirs": {
            "trust": 1500,
            "obligation": 1500
          },
          "coins": {
            "with": "other",
            "pay": 3
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{other}还钱时多带了一坛腌菜。",
          "effects": {
            "coins": {
              "with": "other",
              "pay": -3
            },
            "stress": -60
          },
          "alone": {
            "text": "{me}想起借给{other}的那笔钱，不打算再提。",
            "effects": {
              "stress": 40
            }
          }
        }
      },
      {
        "id": "work",
        "label": "帮对方找活干",
        "past": "{me}带着{other}跑了几处，揽了些活。",
        "lean": {
          "empathy": 900
        },
        "effects": {
          "theirs": {
            "trust": 900,
            "affection": 600
          },
          "energy": 200
        }
      },
      {
        "id": "no",
        "label": "说自己也紧",
        "past": "{me}摊开手，说自己也紧。",
        "lean": {
          "caution": 1100
        },
        "effects": {
          "theirs": {
            "trust": -700
          }
        }
      }
    ]
  },
  {
    "id": "mate-leave",
    "title": "队友要搬走",
    "body": "{other}说想去别处谋生，只是放不下这支队。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": "teammate",
    "when": {
      "has_team": {}
    },
    "kind": "stage",
    "options": [
      {
        "id": "go",
        "label": "劝对方放心去",
        "past": "{me}劝{other}放心去，说招式记在身上丢不了。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "theirs": {
            "affection": 900,
            "trust": 600
          },
          "stress": 60
        }
      },
      {
        "id": "stay",
        "label": "开口挽留",
        "past": "{me}说还差着火候，请{other}再留一阵。",
        "lean": {
          "loyalty": 1200
        },
        "effects": {
          "theirs": {
            "trust": 500,
            "obligation": 600
          }
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "{other}提起当年那句挽留，说幸好没走。",
          "effects": {
            "stress": -80
          }
        }
      },
      {
        "id": "split",
        "label": "干脆说散了也好",
        "past": "{me}说散了也好，各走各的。",
        "lean": {
          "caution": 700,
          "loyalty": -900
        },
        "effects": {
          "theirs": {
            "affection": -900
          },
          "stress": 30
        }
      }
    ]
  },
  {
    "id": "mate-slip",
    "title": "对拍子对错了",
    "body": "合练时你慢了半拍，{other}手背擦掉了一层皮。",
    "from": 192,
    "to": 9999,
    "every": 240,
    "cast": "teammate",
    "when": {
      "has_team": {}
    },
    "kind": "stage",
    "options": [
      {
        "id": "own",
        "label": "认是自己的错",
        "past": "{me}说是自己慢了，亲手给{other}上了药。",
        "lean": {
          "empathy": 900,
          "loyalty": 600
        },
        "effects": {
          "theirs": {
            "trust": 900
          },
          "care": 100
        }
      },
      {
        "id": "blame",
        "label": "说对方抢快了",
        "past": "{me}说是{other}抢得太快。",
        "lean": {
          "ambition": 900,
          "empathy": -700
        },
        "effects": {
          "theirs": {
            "affection": -800,
            "rivalry": 500
          },
          "stress": -60,
          "xp": {
            "skill": "best",
            "amount": 30
          }
        }
      },
      {
        "id": "again",
        "label": "什么也不说，再来",
        "past": "{me}只说再来一遍。",
        "lean": {
          "caution": -600
        },
        "effects": {
          "energy": 180,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        },
        "echo": {
          "after": 18,
          "spread": 36,
          "text": "{me}和{other}那一拍，后来闭着眼也不会错。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 60
            }
          }
        }
      }
    ]
  },
  {
    "id": "medicine-broken-leg",
    "title": "断骨的人",
    "body": "{other}的腿被夹断，骨头戳在外面，药房的人都走开了。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": "fallen",
    "when": {
      "ninja_rank": {
        "op": "gte",
        "value": 2
      }
    },
    "chance": 3500,
    "kind": "stage",
    "options": [
      {
        "id": "splint",
        "label": "用夹板固定",
        "past": "{me}用夹板把{other}的断骨固定住，守了一夜。",
        "lean": {
          "empathy": 1000
        },
        "effects": {
          "theirs": {
            "trust": 1000,
            "affection": 500
          },
          "energy": 180,
          "care": 250
        }
      },
      {
        "id": "bone",
        "label": "送去正骨馆",
        "past": "{me}把{other}送去了正骨馆，付了诊钱。",
        "lean": {
          "caution": 600
        },
        "effects": {
          "coins": {
            "with": "other",
            "pay": 3
          },
          "care": 200
        }
      },
      {
        "id": "lay",
        "label": "抬到路边不管",
        "past": "{me}把{other}抬到路边，就不再过问。",
        "lean": {
          "empathy": -1200
        },
        "effects": {
          "temper": {
            "empathy": -200
          },
          "theirs": {
            "trust": -400
          },
          "stress": 60
        }
      }
    ]
  },
  {
    "id": "medicine-fake-herb",
    "title": "假药材",
    "body": "{other}拿来一包药材，说是在山上采的，要你帮忙看看是不是假的。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": "neighbour",
    "when": {
      "near_institution": {
        "institution": "b-herb-smoke"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "expose",
        "label": "说破它是假的",
        "past": "{me}当众说破了{other}带来的药材是假的。",
        "lean": {
          "caution": 600
        },
        "effects": {
          "renown": 15,
          "theirs": {
            "rivalry": 300
          }
        }
      },
      {
        "id": "keep",
        "label": "看不出，收下",
        "past": "{me}收下了{other}的药材，付了一点钱。",
        "lean": {
          "ambition": 600
        },
        "effects": {
          "coins": {
            "with": "other",
            "pay": -2
          }
        }
      },
      {
        "id": "find",
        "label": "帮忙找真药",
        "past": "{me}帮{other}跑了一趟山，把真的药材找了回来。",
        "lean": {
          "loyalty": 600,
          "empathy": 600
        },
        "effects": {
          "theirs": {
            "trust": 800,
            "obligation": 500
          },
          "energy": 150,
          "care": 150
        }
      }
    ]
  },
  {
    "id": "mirror-first",
    "title": "镜里的脸",
    "body": "练镜渊的夜里，铜镜里的脸比自己慢眨了一下眼。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "technique_learned",
    "of": "t08",
    "kind": "moment",
    "options": [
      {
        "id": "cover",
        "label": "把镜子扣过去睡觉",
        "past": "{me}练成镜渊那夜，把铜镜扣了过去。",
        "lean": {
          "caution": 1500
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": -60
        }
      },
      {
        "id": "stare",
        "label": "盯回去，看谁先眨",
        "past": "{me}和镜里的自己对看到天亮。",
        "lean": {
          "ambition": 600,
          "curiosity": 900
        },
        "effects": {
          "energy": 200,
          "stress": 120,
          "xp": {
            "skill": "genjutsu",
            "amount": 140
          }
        }
      },
      {
        "id": "ask",
        "label": "请旁人坐在身边看着练",
        "past": "{me}练镜渊时总请人在旁看着。",
        "lean": {
          "loyalty": 900,
          "empathy": 700
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "energy": 100,
          "xp": {
            "skill": "genjutsu",
            "amount": 70
          }
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "当年坐在旁边看着的人还记得{me}那时的样子。",
          "effects": {
            "stress": -60
          }
        }
      }
    ]
  },
  {
    "id": "moth-window",
    "title": "窗上的字",
    "body": "一只纸翅蛾贴在窗纸上，翅上的细纹排得像几行字。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "near_creature": {
        "creature": "x-paper-moth"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "copy",
        "label": "照着描下来",
        "past": "{me}照着纸翅蛾翅上的纹样描了半夜。",
        "lean": {
          "curiosity": 1400
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "energy": 150,
          "xp": {
            "skill": "scholarship",
            "amount": 110
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}当年描下的纹样被人认出几个旧字。",
          "effects": {
            "renown": 30,
            "xp": {
              "skill": "scholarship",
              "amount": 60
            }
          }
        }
      },
      {
        "id": "shoo",
        "label": "轻轻赶走",
        "past": "{me}推开窗，把纸翅蛾赶进了夜里。",
        "lean": {
          "caution": 900,
          "empathy": 500
        },
        "effects": {
          "temper": {
            "caution": 100
          },
          "stress": -30
        }
      },
      {
        "id": "seal",
        "label": "拿手边的纸扣住",
        "past": "{me}用纸扣住纸翅蛾，天亮时底下只剩一层粉。",
        "lean": {
          "ambition": 1200,
          "caution": -500
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "stress": 60,
          "xp": {
            "skill": "genjutsu",
            "amount": 70
          }
        }
      }
    ]
  },
  {
    "id": "nation-hot-spring-cure",
    "title": "汤屋的角落",
    "body": "药泉的热汤旁，{other}蜷在角落，身上的旧伤又渗出了血。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": "fallen",
    "when": {
      "of_nation": {
        "capital": "ss3"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "bath",
        "label": "替{other}搬进汤屋",
        "past": "{me}替{other}付了钱，把人搬进了汤屋。",
        "lean": {
          "empathy": 1000
        },
        "effects": {
          "theirs": {
            "trust": 800
          },
          "coins": {
            "with": "other",
            "pay": 2
          },
          "care": 200
        }
      },
      {
        "id": "teach",
        "label": "教{other}自己泡汤",
        "past": "{me}教{other}怎样自己泡汤，直到伤口不再渗血。",
        "lean": {
          "caution": 600
        },
        "effects": {
          "theirs": {
            "trust": 300
          },
          "energy": 80,
          "teach": 100
        }
      },
      {
        "id": "pass",
        "label": "当作没看到",
        "past": "{me}没有理会蜷在角落的{other}。",
        "lean": {
          "empathy": -1000
        },
        "effects": {
          "theirs": {
            "trust": -200
          },
          "stress": 40
        }
      }
    ]
  },
  {
    "id": "nation-reed-bridge",
    "title": "断了一根绳",
    "body": "苇桥断了一根绳，过桥的{other}悬在半空，喊你去搭手。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": "wayfarer",
    "when": {
      "of_nation": {
        "capital": "ss1"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "rope",
        "label": "下去搭绳",
        "past": "{me}下去搭绳，把悬在半空的{other}拉了上来。",
        "lean": {
          "loyalty": 1000
        },
        "effects": {
          "renown": 20,
          "theirs": {
            "trust": 1000,
            "obligation": 1000
          },
          "energy": 200
        }
      },
      {
        "id": "call",
        "label": "去叫人来",
        "past": "{me}跑去村里叫人来帮忙。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "renown": 5,
          "energy": 80
        }
      },
      {
        "id": "wait",
        "label": "等它自己好",
        "past": "{me}站在岸边，等桥自己好起来。",
        "lean": {
          "empathy": -1000
        },
        "effects": {
          "temper": {
            "empathy": -150
          },
          "theirs": {
            "trust": -400
          },
          "stress": 60
        }
      }
    ]
  },
  {
    "id": "nation-snow-road",
    "title": "大雪里的同路",
    "body": "霜岭的雪路上，{other}一行被大雪困在半道，问你能不能同行过岭。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": "wayfarer",
    "when": {
      "of_nation": {
        "capital": "s4"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "walk",
        "label": "同行过岭",
        "past": "{me}和{other}一行同行过岭，两人在雪里互相扶着走。",
        "lean": {
          "loyalty": 800
        },
        "effects": {
          "renown": 15,
          "theirs": {
            "trust": 600,
            "obligation": 800
          },
          "energy": 200
        }
      },
      {
        "id": "guide",
        "label": "指个路就走",
        "past": "{me}给{other}指了路，自己先赶路下山。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "theirs": {
            "trust": 200
          },
          "energy": 40
        }
      },
      {
        "id": "ahead",
        "label": "自己先走",
        "past": "{me}丢下{other}一行，独自先走了。",
        "lean": {
          "ambition": 800
        },
        "effects": {
          "theirs": {
            "trust": -200
          },
          "stress": 40
        }
      }
    ]
  },
  {
    "id": "nation-thunder-drum",
    "title": "山那边的鼓",
    "body": "鸣雷的鼓声从山那边传来，是征召的鼓，还是庆祝的鼓？",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": null,
    "when": {
      "of_nation": {
        "capital": "st1"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "go",
        "label": "赶去看个究竟",
        "past": "{me}赶去山那边看鼓声从哪里来的。",
        "lean": {
          "curiosity": 1000
        },
        "effects": {
          "renown": 15,
          "energy": 150
        }
      },
      {
        "id": "stay",
        "label": "留在家里不动",
        "past": "{me}留在家里，把门闩上，听着鼓声远去。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "temper": {
            "curiosity": -100
          },
          "stress": 30
        }
      },
      {
        "id": "ask",
        "label": "问旁人",
        "past": "{me}向路过的人打听鼓声的来历。",
        "lean": {
          "curiosity": 600
        },
        "effects": {
          "renown": 5,
          "energy": 50
        }
      }
    ]
  },
  {
    "id": "new-banner",
    "title": "新国的旗",
    "body": "另立一国的头一天，有人抱来一匹布，问旗上画什么。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "independence",
    "kind": "moment",
    "options": [
      {
        "id": "old",
        "label": "画这地方的老样子",
        "past": "{me}让人画了村口那棵老树。",
        "lean": {
          "loyalty": 700,
          "empathy": 600
        },
        "effects": {
          "renown": 20
        }
      },
      {
        "id": "new",
        "label": "画一个从没有过的纹样",
        "past": "{me}画了一个谁也没见过的纹样。",
        "lean": {
          "curiosity": 1300,
          "ambition": 600
        },
        "effects": {
          "renown": 30
        },
        "echo": {
          "after": 120,
          "spread": 120,
          "text": "那个纹样已经缝在许多孩子的衣襟上。",
          "effects": {
            "renown": 20,
            "stress": -100
          },
          "aside": true
        }
      },
      {
        "id": "plain",
        "label": "先不画，挂素布",
        "past": "{me}说日子过稳了再画。",
        "lean": {
          "caution": 1300
        },
        "effects": {
          "stress": -40
        }
      }
    ]
  },
  {
    "id": "new-kit",
    "title": "上身的头一天",
    "body": "新到手的东西还带着别人的气味，你试了几下，总觉得哪里不顺。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "got_gear",
    "kind": "moment",
    "options": [
      {
        "id": "practice",
        "label": "在院里练到顺手",
        "past": "{me}拿着新到手的装备，在院里一遍遍练到顺手。",
        "lean": {
          "ambition": 800,
          "caution": 500
        },
        "effects": {
          "energy": 160,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        }
      },
      {
        "id": "adjust",
        "label": "自己动手改一改",
        "past": "{me}拆了绑绳重新缠过，改成自己的手型。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "stress": -60
        },
        "echo": {
          "after": 30,
          "spread": 60,
          "text": "旁人借{me}的装备试过，都说怎么改得这样服帖。",
          "effects": {
            "renown": 10
          },
          "aside": true
        }
      },
      {
        "id": "asis",
        "label": "能用就行，先收着",
        "past": "{me}把东西往墙上一挂，没有多看。",
        "lean": {
          "caution": -500,
          "curiosity": -800
        },
        "effects": {
          "stress": -20
        }
      }
    ]
  },
  {
    "id": "new-move",
    "title": "头一夜",
    "body": "{thing}总算练成了。手脚还记着那股劲，躺下了也睡不着。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "technique_learned",
    "chance": 1200,
    "kind": "moment",
    "options": [
      {
        "id": "drill",
        "label": "爬起来再练几遍",
        "past": "{me}学会{thing}的那夜，爬起来又练了几遍。",
        "lean": {
          "ambition": 1400
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "energy": 200,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        },
        "echo": {
          "after": 12,
          "spread": 24,
          "text": "{me}想起学成那夜练得太猛，肩上落下的酸至今阴天就犯。",
          "effects": {
            "stress": 80
          }
        }
      },
      {
        "id": "think",
        "label": "躺着把诀窍想一遍",
        "past": "{me}学会{thing}的那夜，躺着把诀窍想了一遍。",
        "lean": {
          "curiosity": 900,
          "caution": 600
        },
        "effects": {
          "temper": {
            "curiosity": 100
          },
          "xp": {
            "skill": "scholarship",
            "amount": 50
          }
        }
      },
      {
        "id": "celebrate",
        "label": "出门找人喝一碗",
        "past": "{me}学会{thing}的那夜，出门找人喝了一碗。",
        "lean": {
          "empathy": 900,
          "caution": -700
        },
        "effects": {
          "renown": 5,
          "stress": -150
        }
      }
    ]
  },
  {
    "id": "newborn-keepsake",
    "title": "留给孩子的",
    "body": "看着熟睡的{other}，你想留一样东西，等长大了交到对方手里。",
    "from": 192,
    "to": 9999,
    "every": 24,
    "cast": null,
    "on": "new_child",
    "kind": "moment",
    "options": [
      {
        "id": "write",
        "label": "记下这一天的事",
        "past": "{me}把{other}出生那天的事一笔一笔记了下来。",
        "lean": {
          "curiosity": 1000
        },
        "effects": {
          "temper": {
            "curiosity": 100
          },
          "xp": {
            "skill": "scholarship",
            "amount": 60
          }
        },
        "echo": {
          "after": 144,
          "spread": 48,
          "text": "{other}翻到{me}当年记的那几页，看了两遍，收进自己怀里。",
          "effects": {
            "theirs": {
              "affection": 1000,
              "trust": 600
            },
            "stress": -120
          }
        }
      },
      {
        "id": "carve",
        "label": "亲手削一个木偶",
        "past": "{me}给{other}削了一个木偶，手指划了好几道口子。",
        "lean": {
          "empathy": 900,
          "loyalty": 600
        },
        "effects": {
          "theirs": {
            "affection": 500
          },
          "energy": 150,
          "xp": {
            "skill": "craft",
            "amount": 60
          }
        },
        "echo": {
          "after": 96,
          "spread": 48,
          "text": "{other}的木偶缺了一条胳膊，仍旧天天带在身上。",
          "effects": {
            "theirs": {
              "affection": 600
            },
            "stress": -80
          }
        }
      },
      {
        "id": "tree",
        "label": "在门前栽一棵树",
        "past": "{other}出生后，{me}在门前栽了一棵树苗。",
        "lean": {
          "caution": 700,
          "ambition": -700
        },
        "effects": {
          "temper": {
            "loyalty": 150
          },
          "stress": -100
        },
        "echo": {
          "after": 120,
          "spread": 60,
          "text": "门前那棵树高过了屋檐，过路人都认得是{me}为孩子栽的。",
          "effects": {
            "renown": 20,
            "stress": -60
          }
        }
      }
    ]
  },
  {
    "id": "newborn-night",
    "title": "夜里的哭声",
    "body": "{other}落了地，夜里哭起来没完。手头的事却一件也没有停。",
    "from": 192,
    "to": 9999,
    "every": 24,
    "cast": null,
    "on": "new_child",
    "kind": "moment",
    "options": [
      {
        "id": "hold",
        "label": "抱着走到天亮",
        "past": "{me}抱着{other}在屋里走了一夜又一夜。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "mine": {
            "affection": 1500
          },
          "theirs": {
            "affection": 1000,
            "trust": 1000
          },
          "energy": 250
        },
        "echo": {
          "after": 72,
          "spread": 48,
          "text": "{other}睡不着的时候，仍要{me}在旁边走两圈才肯合眼。",
          "effects": {
            "theirs": {
              "affection": 800
            },
            "stress": -100
          }
        }
      },
      {
        "id": "neighbor",
        "label": "花钱请人帮着照看",
        "past": "{me}出钱请人夜里帮着照看{other}。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "coins": {
            "with": "town",
            "pay": 2
          },
          "stress": -100
        }
      },
      {
        "id": "work",
        "label": "塞上耳朵，明早照常出门",
        "past": "{other}夜里哭的时候，{me}塞上耳朵养足精神。",
        "lean": {
          "ambition": 1300,
          "empathy": -700
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "theirs": {
            "affection": -600
          },
          "xp": {
            "skill": "best",
            "amount": 70
          }
        },
        "echo": {
          "after": 84,
          "spread": 48,
          "text": "{other}摔疼了，哭着绕过{me}去找别人。",
          "effects": {
            "theirs": {
              "trust": -500
            },
            "stress": 100
          }
        }
      }
    ]
  },
  {
    "id": "office-blood-question",
    "title": "主事问血",
    "body": "主事的第一天，有人问起你身上的血继，话里带着试探。",
    "from": 216,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "office",
    "when": {
      "has_blood": {}
    },
    "kind": "moment",
    "options": [
      {
        "id": "plain",
        "label": "直说",
        "past": "{me}直说了自己身上的血继。",
        "lean": {
          "loyalty": 600
        },
        "effects": {
          "renown": 20,
          "stress": -20
        }
      },
      {
        "id": "vague",
        "label": "含糊过去",
        "past": "{me}含糊过去，没有说清血继的事。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "stress": 40
        }
      },
      {
        "id": "check",
        "label": "请人验一下",
        "past": "{me}请人替自己验了血继，花了一点钱。",
        "lean": {
          "caution": 600
        },
        "effects": {
          "coins": {
            "with": "town",
            "pay": 1
          },
          "energy": 60
        }
      }
    ]
  },
  {
    "id": "old-desk",
    "title": "前任的桌子",
    "body": "案桌抽屉里塞着前任没办完的事，纸角都卷了。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "office",
    "kind": "moment",
    "options": [
      {
        "id": "all",
        "label": "一件件办完",
        "past": "{me}熬了几夜，把旧事一件件办了。",
        "lean": {
          "loyalty": 1200
        },
        "effects": {
          "renown": 25,
          "energy": 260,
          "stress": 60
        }
      },
      {
        "id": "burn",
        "label": "一把火清干净",
        "past": "{me}把那叠纸塞进灶膛，从头开始。",
        "lean": {
          "caution": -900,
          "ambition": 600
        },
        "effects": {
          "renown": -10,
          "stress": -100
        },
        "echo": {
          "after": 30,
          "spread": 48,
          "text": "有人拿着当年的一张字据来找{me}，说事情还没了。",
          "effects": {
            "coins": {
              "with": "town",
              "pay": 2
            },
            "stress": 120
          },
          "aside": true
        }
      },
      {
        "id": "sort",
        "label": "挑要紧的先办",
        "past": "{me}把纸分成三堆，先办最急的。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "renown": 10,
          "energy": 120
        }
      }
    ]
  },
  {
    "id": "old-friends",
    "title": "旧国来的信",
    "body": "自立以后，旧识从那边托人捎来一封信，只问还认不认。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "independence",
    "kind": "moment",
    "options": [
      {
        "id": "reply",
        "label": "回一封长信",
        "past": "{me}点灯写了一封长信。",
        "lean": {
          "loyalty": 1200
        },
        "effects": {
          "energy": 120,
          "stress": -60
        },
        "echo": {
          "after": 36,
          "spread": 72,
          "text": "两边紧张的那阵子，靠着这条书信往来少流了血。",
          "effects": {
            "renown": 30
          },
          "aside": true
        }
      },
      {
        "id": "short",
        "label": "只回两个字",
        "past": "{me}只回了两个字：认得。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "stress": 20
        }
      },
      {
        "id": "burn",
        "label": "把信烧了",
        "past": "{me}看完就把信凑到灯上。",
        "lean": {
          "ambition": 900,
          "loyalty": -900
        },
        "effects": {
          "temper": {
            "loyalty": -200
          },
          "stress": -80
        }
      }
    ]
  },
  {
    "id": "old-owner",
    "title": "缝里的记号",
    "body": "擦拭的时候，发现内侧刻着一个小小的记号，不是你刻的。",
    "from": 192,
    "to": 9999,
    "every": 180,
    "cast": null,
    "on": "got_gear",
    "kind": "moment",
    "options": [
      {
        "id": "search",
        "label": "打听记号是谁家的",
        "past": "{me}描下记号，逢人就问。",
        "lean": {
          "curiosity": 1300,
          "empathy": 500
        },
        "effects": {
          "renown": 10,
          "energy": 180
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "一位白发老人认出了记号，拉着{me}说了半日旧事。",
          "effects": {
            "stress": -80
          },
          "aside": true
        }
      },
      {
        "id": "keep",
        "label": "留着记号照样用",
        "past": "{me}没有动那个记号。",
        "lean": {
          "loyalty": 600
        },
        "effects": {
          "temper": {
            "loyalty": 100
          },
          "stress": -30
        }
      },
      {
        "id": "scrape",
        "label": "磨掉刻上自己的",
        "past": "{me}把旧记号磨平，刻上了自己的。",
        "lean": {
          "ambition": 1200
        },
        "effects": {
          "temper": {
            "ambition": 150
          },
          "renown": 5,
          "energy": 80
        }
      }
    ]
  },
  {
    "id": "old-weapon",
    "title": "别人托修的枪",
    "body": "{other}拿来一杆旧枪，杆子虫蛀了，说是长辈用过的。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": "neighbour",
    "kind": "stage",
    "options": [
      {
        "id": "mend",
        "label": "帮着换一根杆",
        "past": "{me}上山砍了一根直木，替{other}换上。",
        "lean": {
          "empathy": 900,
          "curiosity": 500
        },
        "effects": {
          "theirs": {
            "trust": 900,
            "affection": 600
          },
          "energy": 220
        },
        "echo": {
          "after": 60,
          "spread": 96,
          "text": "{other}的孩子扛着那杆枪来给{me}看。",
          "effects": {
            "stress": -100
          },
          "alone": {
            "text": "{me}看见那杆修过的枪靠在别人家门后。",
            "effects": {
              "stress": 40
            }
          }
        }
      },
      {
        "id": "advise",
        "label": "劝对方供起来别用",
        "past": "{me}劝{other}把旧枪供在墙上。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "theirs": {
            "trust": 300
          },
          "stress": -20
        }
      },
      {
        "id": "charge",
        "label": "收工钱替人修",
        "past": "{me}讲好价钱，把枪修了。",
        "lean": {
          "ambition": 900,
          "empathy": -400
        },
        "effects": {
          "theirs": {
            "affection": -200
          },
          "coins": {
            "with": "other",
            "pay": -2
          },
          "energy": 180
        }
      }
    ]
  },
  {
    "id": "ox-night",
    "title": "提灯赶路的",
    "body": "夜里远处有两点灯火，一摇一摇地过来。同行的人说是赶路人，可那灯走得太稳了。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "near_creature": {
        "creature": "x-lantern-ox"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "follow",
        "label": "悄悄跟上去看",
        "past": "{me}夜里跟着两点灯火走了一程，认出是灯角牛。",
        "lean": {
          "curiosity": 1500,
          "caution": -900
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "energy": 200,
          "xp": {
            "skill": "taijutsu",
            "amount": 80
          }
        },
        "echo": {
          "after": 8,
          "spread": 16,
          "text": "{me}照着灯角牛走过的坡道找路，比旁人少绕了半天。",
          "effects": {
            "renown": 20,
            "stress": -60
          }
        }
      },
      {
        "id": "wait",
        "label": "熄了火等它过去",
        "past": "{me}熄了火，蹲在路边等灯角牛过去。",
        "lean": {
          "caution": 1500
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": -60
        }
      },
      {
        "id": "warn",
        "label": "回去叫村里人关好栏",
        "past": "{me}连夜回村，叫各家关好牲口栏。",
        "lean": {
          "empathy": 900,
          "loyalty": 600
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "renown": 20,
          "energy": 150
        }
      }
    ]
  },
  {
    "id": "pact-dues",
    "title": "要交的东西",
    "body": "{thing}立下了。按约要交的东西，不会自己长出来。",
    "from": 144,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "pact_made",
    "kind": "moment",
    "options": [
      {
        "id": "save",
        "label": "从今天起样样省着用",
        "past": "立下{thing}以后，{me}过起了精打细算的日子。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": 80
        },
        "echo": {
          "after": 6,
          "spread": 12,
          "text": "日子最紧的时候，{me}照{thing}的约该交的一样没短，旁人都看在眼里。",
          "effects": {
            "renown": 30,
            "stress": -60
          }
        }
      },
      {
        "id": "labor",
        "label": "多揽些活计攒底子",
        "past": "为了{thing}，{me}多揽了许多活计。",
        "lean": {
          "ambition": 900,
          "loyalty": 600
        },
        "effects": {
          "coins": {
            "with": "town",
            "pay": -2
          },
          "energy": 250
        }
      },
      {
        "id": "later",
        "label": "到了日子再说",
        "past": "立下{thing}以后，{me}没有为日后多作打算。",
        "lean": {
          "caution": -1300
        },
        "effects": {
          "temper": {
            "caution": -150
          },
          "stress": -100
        },
        "echo": {
          "after": 3,
          "spread": 12,
          "text": "为{thing}该交的东西，{me}到处开口周转，熟人见了绕着走。",
          "effects": {
            "renown": -30,
            "stress": 120
          }
        }
      }
    ]
  },
  {
    "id": "pact-record",
    "title": "空口还是白纸",
    "body": "{thing}立下了。往后日子长，约里的话靠什么记住？",
    "from": 144,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "pact_made",
    "kind": "moment",
    "options": [
      {
        "id": "write",
        "label": "写成两份收好",
        "past": "{me}把{thing}的条款抄成两份，分开收好。",
        "lean": {
          "caution": 800,
          "curiosity": 700
        },
        "effects": {
          "energy": 100,
          "xp": {
            "skill": "scholarship",
            "amount": 70
          }
        }
      },
      {
        "id": "heart",
        "label": "只记在心里",
        "past": "{thing}的条款，{me}只记在心里，不留一个字。",
        "lean": {
          "loyalty": 700,
          "ambition": -500
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "stress": -60
        },
        "echo": {
          "after": 8,
          "spread": 16,
          "text": "{me}把{thing}里的一句话记岔了，费了好大工夫才补救回来。",
          "effects": {
            "renown": -15,
            "stress": 120
          }
        }
      },
      {
        "id": "witness",
        "label": "花钱摆酒，请人作见证",
        "past": "{me}摆了一桌酒，请人给{thing}作见证。",
        "lean": {
          "ambition": 1100
        },
        "effects": {
          "renown": 40,
          "coins": {
            "with": "town",
            "pay": 2
          }
        }
      }
    ]
  },
  {
    "id": "papers-first-client",
    "title": "头一个上门的",
    "body": "资格刚到手，就有人上门请你做事，开的价很低。",
    "from": 144,
    "to": 9999,
    "every": 240,
    "cast": null,
    "on": "qualified",
    "kind": "moment",
    "options": [
      {
        "id": "take",
        "label": "接下，用心做完",
        "past": "{me}取得资格后，接下了头一桩价钱很低的活。",
        "lean": {
          "ambition": -600,
          "loyalty": 900
        },
        "effects": {
          "renown": 25,
          "coins": {
            "with": "town",
            "pay": -1
          },
          "energy": 200
        }
      },
      {
        "id": "decline",
        "label": "回绝，等价钱合适的",
        "past": "{me}回绝了头一个上门压价的人。",
        "lean": {
          "ambition": 1200,
          "caution": 500
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "renown": -10
        },
        "echo": {
          "after": 12,
          "spread": 24,
          "text": "有人听说{me}不肯贱卖本事，带着厚礼找上门来。",
          "effects": {
            "renown": 15,
            "coins": {
              "with": "town",
              "pay": -4
            }
          }
        }
      },
      {
        "id": "free",
        "label": "一文不收，只当练手",
        "past": "{me}替头一个上门的人白做了一回。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "temper": {
            "empathy": 150
          },
          "energy": 150,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        },
        "echo": {
          "after": 24,
          "spread": 36,
          "text": "往后上门求{me}白做事的人越来越多。",
          "effects": {
            "renown": 30,
            "stress": 100
          }
        }
      }
    ]
  },
  {
    "id": "papers-old-crowd",
    "title": "如今不一样了",
    "body": "拿到资格那天，熟人笑着说，你如今不一样了。",
    "from": 144,
    "to": 9999,
    "every": 240,
    "cast": null,
    "on": "qualified",
    "kind": "moment",
    "options": [
      {
        "id": "treat",
        "label": "掏钱请熟人吃一顿",
        "past": "取得资格那天，{me}请熟人吃了一顿。",
        "lean": {
          "loyalty": 1100
        },
        "effects": {
          "renown": 15,
          "coins": {
            "with": "town",
            "pay": 2
          },
          "stress": -120
        }
      },
      {
        "id": "same",
        "label": "笑一笑，还照老样子处",
        "past": "取得资格后，{me}待熟人还是老样子。",
        "lean": {
          "loyalty": 500,
          "ambition": -900
        },
        "effects": {
          "temper": {
            "ambition": -150,
            "loyalty": 150
          },
          "energy": 100
        },
        "echo": {
          "after": 48,
          "spread": 48,
          "text": "有个熟人遇到好差事，头一个想到叫上{me}。",
          "effects": {
            "coins": {
              "with": "town",
              "pay": -3
            },
            "stress": -60
          }
        }
      },
      {
        "id": "above",
        "label": "端起来，只谈正经事",
        "past": "取得资格后，{me}说话端了起来，不再一处说笑。",
        "lean": {
          "ambition": 1400,
          "empathy": -500
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "renown": 30
        },
        "echo": {
          "after": 36,
          "spread": 48,
          "text": "{me}难得想找人说话，发现熟人都客客气气。",
          "effects": {
            "stress": 120
          }
        }
      }
    ]
  },
  {
    "id": "parasol-drip",
    "title": "伞下的水声",
    "body": "雾里浮着一顶旧伞，伞下滴水声不断，正好挡在回去的路上。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "near_creature": {
        "creature": "x-mist-parasol"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "under",
        "label": "走到伞下避一避",
        "past": "{me}钻到雾伞底下站了一会儿，出来时衣裳全干着。",
        "lean": {
          "curiosity": 1300,
          "caution": -900
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "stress": -150
        },
        "echo": {
          "after": 6,
          "spread": 18,
          "text": "{me}总在起雾的早上听见滴水声。",
          "effects": {
            "stress": 100
          }
        }
      },
      {
        "id": "wait",
        "label": "坐等雾散",
        "past": "{me}坐到雾散，雾伞也不见了。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "energy": 100
        }
      },
      {
        "id": "sound",
        "label": "循着水声记下它的去向",
        "past": "{me}循着水声记下了雾伞常走的几处。",
        "lean": {
          "curiosity": 700,
          "empathy": 600
        },
        "effects": {
          "renown": 10,
          "energy": 200,
          "xp": {
            "skill": "scholarship",
            "amount": 90
          }
        }
      }
    ]
  },
  {
    "id": "parted-asking",
    "title": "熟人问起",
    "body": "和{other}分开以后，熟人见了面总要问一句：到底怎么了？",
    "from": 192,
    "to": 9999,
    "every": 60,
    "cast": null,
    "on": "separated",
    "kind": "moment",
    "options": [
      {
        "id": "plain",
        "label": "照实说一遍",
        "past": "{me}把和{other}分开的经过照实说给人听。",
        "lean": {
          "empathy": 500,
          "caution": -900
        },
        "effects": {
          "temper": {
            "caution": -100
          },
          "renown": -10,
          "stress": -120
        }
      },
      {
        "id": "silent",
        "label": "一句也不提",
        "past": "有人问起{other}，{me}只把话岔开。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "theirs": {
            "trust": 800
          },
          "stress": 80
        },
        "echo": {
          "after": 36,
          "spread": 48,
          "text": "{other}托人捎话给{me}，说这些年没听见一句闲话，记着这份情。",
          "effects": {
            "theirs": {
              "affection": 800,
              "trust": 600
            },
            "stress": -80
          }
        }
      },
      {
        "id": "blame",
        "label": "说自己受的委屈",
        "past": "{me}逢人说起和{other}过日子受的委屈。",
        "lean": {
          "ambition": 700,
          "empathy": -1200
        },
        "effects": {
          "temper": {
            "empathy": -200
          },
          "theirs": {
            "rivalry": 800,
            "trust": -600
          },
          "stress": -150
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "有人听过两边的说法，从此对{me}的话只信一半。",
          "effects": {
            "renown": -30
          }
        }
      }
    ]
  },
  {
    "id": "parted-evenings",
    "title": "空下来的晚上",
    "body": "和{other}分开以后，晚上忽然多出很长一段工夫。",
    "from": 192,
    "to": 9999,
    "every": 60,
    "cast": null,
    "on": "separated",
    "kind": "moment",
    "options": [
      {
        "id": "drill",
        "label": "点灯练到睡着",
        "past": "和{other}分开后，{me}每晚练到倒头就睡。",
        "lean": {
          "ambition": 1200
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "energy": 200,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        }
      },
      {
        "id": "company",
        "label": "出门找人坐坐",
        "past": "和{other}分开后，{me}常到别人家门口坐到很晚。",
        "lean": {
          "empathy": 900,
          "curiosity": 500
        },
        "effects": {
          "temper": {
            "empathy": 150
          },
          "stress": -150
        },
        "echo": {
          "after": 30,
          "spread": 40,
          "text": "有个常一起闲坐的人说，那阵子多亏{me}来，自己的难处才说得出口。",
          "effects": {
            "renown": 20,
            "stress": -60
          }
        }
      },
      {
        "id": "send",
        "label": "给{other}捎件过冬的东西",
        "past": "{me}给{other}捎去一件过冬的东西，没有附话。",
        "lean": {
          "loyalty": 1300,
          "ambition": -500
        },
        "effects": {
          "mine": {
            "affection": 600
          },
          "theirs": {
            "affection": 500,
            "trust": 500
          },
          "stress": 40
        },
        "echo": {
          "after": 48,
          "spread": 60,
          "text": "{other}路过{me}门口，放下一包自己晒的干菜就走了。",
          "effects": {
            "theirs": {
              "affection": 600
            },
            "stress": -100
          }
        }
      }
    ]
  },
  {
    "id": "promotion-visitor",
    "title": "门口的引荐",
    "body": "晋升的消息传来，门口有人等你，想讨要一封引荐。",
    "from": 216,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "promoted",
    "when": {
      "ninja_rank": {
        "op": "gte",
        "value": 2
      }
    },
    "kind": "moment",
    "options": [
      {
        "id": "vouch",
        "label": "替对方引荐",
        "past": "{me}替门口的人写了一封引荐。",
        "lean": {
          "loyalty": 1000
        },
        "effects": {
          "renown": 20,
          "stress": -20
        }
      },
      {
        "id": "decline",
        "label": "说自己也没有门路",
        "past": "{me}说自己也没有门路，把人打发走了。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "stress": 30
        }
      },
      {
        "id": "wait",
        "label": "让对方先等着",
        "past": "{me}让门口的人先等着，自己换了衣服。",
        "lean": {
          "ambition": 600
        },
        "effects": {
          "renown": 5,
          "energy": 40
        }
      }
    ]
  },
  {
    "id": "pupil-first-drill",
    "title": "合练的那一招",
    "body": "{other}想学你合练过的那一招，缠着要你再示范一遍。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": "pupil",
    "when": {
      "has_team": {}
    },
    "kind": "stage",
    "options": [
      {
        "id": "show",
        "label": "再示范一次",
        "past": "{me}又给{other}示范了一遍那一招。",
        "lean": {
          "loyalty": 600
        },
        "effects": {
          "theirs": {
            "trust": 400,
            "affection": 400
          },
          "energy": 120,
          "teach": 100
        }
      },
      {
        "id": "fee",
        "label": "说要收费",
        "past": "{me}说要收一笔钱，{other}才肯学。",
        "lean": {
          "ambition": 600
        },
        "effects": {
          "theirs": {
            "trust": -100
          },
          "coins": {
            "with": "other",
            "pay": 1
          }
        }
      },
      {
        "id": "no",
        "label": "说学不会",
        "past": "{me}说这一招学不会，把{other}打发走了。",
        "lean": {
          "caution": 600
        },
        "effects": {
          "theirs": {
            "trust": -200,
            "affection": -200
          },
          "stress": 20
        }
      }
    ]
  },
  {
    "id": "pupil-flaw",
    "title": "说不圆的一处",
    "body": "教{other}的时候，有一处你自己也说不圆。人已经学完走了。",
    "from": 192,
    "to": 9999,
    "every": 240,
    "cast": null,
    "on": "taught",
    "kind": "moment",
    "options": [
      {
        "id": "admit",
        "label": "追上去认下这处没底",
        "past": "{me}追上{other}，认下有一处自己也没弄明白。",
        "lean": {
          "empathy": 800,
          "loyalty": 800
        },
        "effects": {
          "renown": -10,
          "theirs": {
            "trust": 1200
          },
          "stress": -80
        },
        "echo": {
          "after": 48,
          "spread": 48,
          "text": "{other}把那一处想通了，回来讲给{me}听。",
          "effects": {
            "theirs": {
              "affection": 600
            },
            "xp": {
              "skill": "best",
              "amount": 80
            }
          }
        }
      },
      {
        "id": "study",
        "label": "关起门把它弄明白",
        "past": "{me}关起门，把教给{other}时说不圆的一处重新琢磨。",
        "lean": {
          "curiosity": 1300
        },
        "effects": {
          "temper": {
            "curiosity": 150
          },
          "energy": 200,
          "xp": {
            "skill": "best",
            "amount": 70
          }
        }
      },
      {
        "id": "leave",
        "label": "不提，用得上再说",
        "past": "{me}没有向{other}提起那处没说圆的地方。",
        "lean": {
          "caution": -600,
          "ambition": 800
        },
        "effects": {
          "stress": 60
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "{other}在那一处上吃了亏，回头问{me}当初怎么不说。",
          "effects": {
            "renown": -25,
            "theirs": {
              "trust": -1000,
              "rivalry": 500
            }
          }
        }
      }
    ]
  },
  {
    "id": "pupil-leaving",
    "title": "还能来问吗",
    "body": "{other}学完了。临走前问你，往后遇上难处还能不能来问。",
    "from": 192,
    "to": 9999,
    "every": 240,
    "cast": null,
    "on": "taught",
    "kind": "moment",
    "options": [
      {
        "id": "open",
        "label": "随时来，门开着",
        "past": "{me}对学完的{other}说，随时可以回来问。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "temper": {
            "empathy": 150
          },
          "theirs": {
            "trust": 1200,
            "affection": 800
          }
        },
        "echo": {
          "after": 30,
          "spread": 48,
          "text": "{other}半夜敲{me}的门，一问就问到天亮，走时眼睛是亮的。",
          "effects": {
            "renown": 15,
            "theirs": {
              "obligation": 800
            },
            "stress": 80
          }
        }
      },
      {
        "id": "alone",
        "label": "先自己想透了再来",
        "past": "{me}叫{other}遇事先自己想透，想不通再来。",
        "lean": {
          "caution": 700,
          "curiosity": 600
        },
        "effects": {
          "theirs": {
            "affection": -300
          },
          "otherTemper": {
            "curiosity": 200
          }
        },
        "echo": {
          "after": 72,
          "spread": 60,
          "text": "{other}自己琢磨出一套新的做法，特地来演给{me}看。",
          "effects": {
            "theirs": {
              "trust": 600
            },
            "xp": {
              "skill": "best",
              "amount": 60
            }
          }
        }
      },
      {
        "id": "owe",
        "label": "可以，但记着这份情",
        "past": "{me}答应{other}可以来问，也要对方记着这份情。",
        "lean": {
          "ambition": 1200,
          "empathy": -600
        },
        "effects": {
          "theirs": {
            "obligation": 2000,
            "affection": -500
          }
        }
      }
    ]
  },
  {
    "id": "realm-back",
    "title": "回到这边",
    "body": "从{thing}回来，听见寻常的鸡叫，一时分不清过了几天。",
    "from": 192,
    "to": 9999,
    "every": 60,
    "cast": null,
    "on": "realm_left",
    "kind": "moment",
    "options": [
      {
        "id": "sleep",
        "label": "倒头睡上几天",
        "past": "{me}从{thing}回来后睡了很久。",
        "lean": {
          "caution": 1100
        },
        "effects": {
          "temper": {
            "caution": 100
          },
          "stress": -200,
          "mourn": 1
        }
      },
      {
        "id": "write",
        "label": "把见过的全记下来",
        "past": "{me}把在{thing}见过的事全记了下来。",
        "lean": {
          "curiosity": 1500
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "energy": 200,
          "xp": {
            "skill": "scholarship",
            "amount": 140
          }
        },
        "echo": {
          "after": 60,
          "spread": 96,
          "text": "年轻人拿着{me}记下的{thing}见闻来请教。",
          "effects": {
            "renown": 35,
            "stress": -50
          }
        }
      },
      {
        "id": "work",
        "label": "当作什么也没发生，接着做事",
        "past": "{me}从{thing}回来，第二天就照常做事。",
        "lean": {
          "ambition": 900,
          "loyalty": 600
        },
        "effects": {
          "temper": {
            "ambition": 100
          },
          "stress": 80,
          "xp": {
            "skill": "best",
            "amount": 90
          }
        }
      }
    ]
  },
  {
    "id": "reclaim-feast",
    "title": "讨回来的那一晚",
    "body": "东西讨回来了，熟人嚷着要你请一顿。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "reclaimed",
    "kind": "moment",
    "options": [
      {
        "id": "treat",
        "label": "请大家吃一顿",
        "past": "{me}摆了两张桌子，请熟人吃喝。",
        "lean": {
          "empathy": 900,
          "caution": -500
        },
        "effects": {
          "renown": 20,
          "coins": {
            "with": "town",
            "pay": 2
          },
          "stress": -120
        }
      },
      {
        "id": "quiet",
        "label": "关门自己喝一碗",
        "past": "{me}关上门，对着那件东西喝了一碗。",
        "lean": {
          "caution": 700,
          "empathy": -400
        },
        "effects": {
          "stress": -90
        }
      },
      {
        "id": "warn",
        "label": "叫人知道惹不得",
        "past": "{me}带着东西在街上走了一圈。",
        "lean": {
          "ambition": 1400
        },
        "effects": {
          "temper": {
            "ambition": 150
          },
          "renown": 25,
          "stress": 40
        }
      }
    ]
  },
  {
    "id": "refused-walk",
    "title": "没争到",
    "body": "当着众人输给了{other}。下台阶时腿有些僵。",
    "from": 192,
    "to": 9999,
    "every": 12,
    "cast": null,
    "on": "challenge_lost",
    "kind": "moment",
    "options": [
      {
        "id": "bow",
        "label": "回身向对方行礼",
        "past": "{me}回身向{other}行了一礼。",
        "lean": {
          "loyalty": 1100
        },
        "effects": {
          "renown": 15,
          "theirs": {
            "rivalry": -900,
            "trust": 900
          }
        }
      },
      {
        "id": "train",
        "label": "闭门苦练",
        "past": "{me}关起门来练了许多日。",
        "lean": {
          "ambition": 1500
        },
        "effects": {
          "mine": {
            "rivalry": 700
          },
          "energy": 260,
          "xp": {
            "skill": "best",
            "amount": 120
          }
        },
        "echo": {
          "after": 18,
          "spread": 30,
          "text": "{me}再走过那道台阶，步子稳了。",
          "effects": {
            "stress": -90
          },
          "aside": true
        }
      },
      {
        "id": "drink",
        "label": "找个地方喝到打烊",
        "past": "{me}喝到摊子收了才回。",
        "lean": {
          "caution": -700
        },
        "effects": {
          "coins": {
            "with": "town",
            "pay": 1
          },
          "stress": -150
        }
      }
    ]
  },
  {
    "id": "relic-night",
    "title": "灯下的旧物",
    "body": "夜里把{thing}放在灯下，越看越觉得有些地方白天没有。",
    "from": 192,
    "to": 9999,
    "every": 60,
    "cast": null,
    "on": "artifact_found",
    "kind": "moment",
    "options": [
      {
        "id": "study",
        "label": "对着它琢磨到天亮",
        "past": "{me}对着{thing}琢磨到天亮。",
        "lean": {
          "curiosity": 1500
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "energy": 250,
          "xp": {
            "skill": "scholarship",
            "amount": 120
          }
        }
      },
      {
        "id": "wrap",
        "label": "包好压在箱底",
        "past": "{me}把{thing}包好压在箱底，轻易不拿出来。",
        "lean": {
          "caution": 1400
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": -60
        }
      },
      {
        "id": "show",
        "label": "请邻里来看个新鲜",
        "past": "{me}请邻里来看{thing}。",
        "lean": {
          "ambition": 700,
          "empathy": 600
        },
        "effects": {
          "renown": 25
        },
        "echo": {
          "after": 12,
          "spread": 48,
          "text": "外乡人打听{thing}打听到{me}门上，夜里院墙外总有脚步。",
          "effects": {
            "stress": 200
          }
        }
      }
    ]
  },
  {
    "id": "relic-weight",
    "title": "掂在手里",
    "body": "{thing}拿在手里比看着沉。回去的路上你一直在想它以前是谁的。",
    "from": 192,
    "to": 9999,
    "every": 60,
    "cast": null,
    "on": "artifact_found",
    "kind": "moment",
    "options": [
      {
        "id": "trace",
        "label": "四处打听来历",
        "past": "{me}四处打听{thing}从前的主人。",
        "lean": {
          "curiosity": 1500
        },
        "effects": {
          "energy": 200,
          "xp": {
            "skill": "best",
            "amount": 60
          }
        },
        "echo": {
          "after": 30,
          "spread": 60,
          "text": "一个老人听{me}描述过{thing}，沉默许久，说出了一个名字。",
          "effects": {
            "renown": 15
          },
          "aside": true
        }
      },
      {
        "id": "wrap",
        "label": "用布裹好收起来",
        "past": "{me}拿旧布把{thing}裹了几层。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": -60
        }
      },
      {
        "id": "wear",
        "label": "大方地带在身上",
        "past": "{me}带着{thing}走在街上。",
        "lean": {
          "ambition": 1400
        },
        "effects": {
          "renown": 30,
          "stress": 50
        }
      }
    ]
  },
  {
    "id": "road-bells",
    "title": "雾里的钟声",
    "body": "雾里传来两下钟声，方向偏在路的东面。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": null,
    "kind": "road",
    "terrain": [
      "沼泽"
    ],
    "options": [
      {
        "id": "detour",
        "label": "循着钟声走",
        "past": "{me}在雾里走了很久，摸到一口半沉在泥里的铜钟。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "detour": true,
          "xp": {
            "skill": "genjutsu",
            "amount": 90
          }
        }
      },
      {
        "id": "mark",
        "label": "记下地方，先赶路",
        "past": "{me}记下了那处地方，没有停步。",
        "lean": {
          "caution": 500
        },
        "effects": {
          "xp": {
            "skill": "scholarship",
            "amount": 15
          }
        }
      },
      {
        "id": "pass",
        "label": "只管走自己的路",
        "past": "{me}头也不回地走了过去。",
        "lean": {
          "ambition": 700,
          "curiosity": -600
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "stress": -20
        }
      }
    ]
  },
  {
    "id": "road-cart",
    "title": "陷住的车",
    "body": "雨后的路成了泥浆。一辆货车陷到轮轴，赶车人急得直跺脚。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": null,
    "kind": "road",
    "season": [
      "spring"
    ],
    "options": [
      {
        "id": "push",
        "label": "下去推车",
        "past": "{me}踩进泥里，帮着把车推了出来。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "renown": 15,
          "energy": 120
        }
      },
      {
        "id": "rig",
        "label": "垫石头想办法",
        "past": "{me}指点赶车人垫石撬轮，没费多少力气。",
        "lean": {
          "curiosity": 900
        },
        "effects": {
          "renown": 5,
          "energy": 50,
          "xp": {
            "skill": "craft",
            "amount": 40
          }
        }
      },
      {
        "id": "pass",
        "label": "绕过去赶路",
        "past": "{me}从车旁绕了过去。",
        "lean": {
          "ambition": 800,
          "empathy": -700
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
    "id": "road-companion",
    "title": "同路的人",
    "body": "{other}也走这条路。两人前后隔着十几步，已经走了半天。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": "wayfarer",
    "kind": "road",
    "options": [
      {
        "id": "join",
        "label": "结伴走到头",
        "past": "{me}和{other}结伴走完了这段路。",
        "lean": {
          "empathy": 900,
          "curiosity": 500
        },
        "effects": {
          "mine": {
            "affection": 500,
            "trust": 500
          },
          "theirs": {
            "affection": 500,
            "trust": 500
          },
          "stress": -60
        }
      },
      {
        "id": "nod",
        "label": "点头招呼一声",
        "past": "{me}朝{other}点了点头，仍旧各走各的。",
        "lean": {
          "caution": 300
        },
        "effects": {
          "theirs": {
            "affection": 200,
            "trust": 100
          }
        }
      },
      {
        "id": "alone",
        "label": "放慢脚步独自走",
        "past": "{me}落在后头，一个人把路走完。",
        "lean": {
          "caution": 900,
          "empathy": -500
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": -30
        }
      }
    ]
  },
  {
    "id": "road-craft",
    "title": "路上讨教",
    "body": "{other}一边走一边摆弄手里的家什，看得出是个熟手。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": "wayfarer",
    "kind": "road",
    "options": [
      {
        "id": "ask",
        "label": "开口请教",
        "past": "{me}一路向{other}请教手艺。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "mine": {
            "affection": 200,
            "trust": 200
          },
          "theirs": {
            "affection": 200,
            "trust": 200
          },
          "xp": {
            "skill": "theirs",
            "amount": 60
          }
        }
      },
      {
        "id": "trade",
        "label": "拿自己的本事换",
        "past": "{me}和{other}一路互相指点。",
        "lean": {
          "ambition": 700
        },
        "effects": {
          "mine": {
            "affection": 300,
            "trust": 300
          },
          "theirs": {
            "affection": 300,
            "trust": 300
          },
          "energy": 60,
          "xp": {
            "skill": "best",
            "amount": 30
          },
          "teach": 40
        }
      },
      {
        "id": "watch",
        "label": "只在旁边看",
        "past": "{me}悄悄看着{other}的手势，记在心里。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "xp": {
            "skill": "theirs",
            "amount": 25
          }
        }
      }
    ]
  },
  {
    "id": "road-ferry",
    "title": "同船过水",
    "body": "渡船要等人满才开。{other}也在船头等着。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": "wayfarer",
    "kind": "road",
    "terrain": [
      "河岸",
      "海崖"
    ],
    "options": [
      {
        "id": "help",
        "label": "帮着撑船",
        "past": "{me}替船家撑了一程，{other}在旁边搭手。",
        "lean": {
          "loyalty": 600
        },
        "effects": {
          "renown": 5,
          "mine": {
            "affection": 300,
            "trust": 500
          },
          "theirs": {
            "affection": 300,
            "trust": 500
          },
          "energy": 80
        }
      },
      {
        "id": "talk",
        "label": "打听对岸的事",
        "past": "{me}向{other}打听了许多对岸的事。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "mine": {
            "affection": 300,
            "trust": 200
          },
          "theirs": {
            "affection": 300,
            "trust": 200
          },
          "xp": {
            "skill": "administration",
            "amount": 30
          }
        }
      },
      {
        "id": "doze",
        "label": "靠着船帮打盹",
        "past": "{me}一路睡到了对岸。",
        "lean": {
          "caution": -300
        },
        "effects": {
          "stress": -100
        }
      }
    ]
  },
  {
    "id": "road-fire",
    "title": "路边的火堆",
    "body": "天黑得早。{other}在背风处生了一堆火，朝这边看了一眼。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": "wayfarer",
    "kind": "road",
    "season": [
      "winter"
    ],
    "options": [
      {
        "id": "sit",
        "label": "过去一起烤火",
        "past": "{me}和{other}围着火坐到半夜，说了许多话。",
        "lean": {
          "empathy": 900
        },
        "effects": {
          "mine": {
            "affection": 600,
            "trust": 300
          },
          "theirs": {
            "affection": 600,
            "trust": 300
          },
          "stress": -80
        }
      },
      {
        "id": "wood",
        "label": "拾一捆柴送过去",
        "past": "{me}抱了一捆柴放在{other}的火边。",
        "lean": {
          "loyalty": 700
        },
        "effects": {
          "theirs": {
            "affection": 400,
            "trust": 500
          },
          "energy": 60
        }
      },
      {
        "id": "apart",
        "label": "自己另生一堆",
        "past": "{me}在远处另生了一堆火。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "temper": {
            "caution": 200
          }
        }
      }
    ]
  },
  {
    "id": "road-flood",
    "title": "涨水的渡口",
    "body": "河水漫过了踏脚石，几个赶路人挤在岸边不敢下去。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": null,
    "kind": "road",
    "season": [
      "spring",
      "summer"
    ],
    "options": [
      {
        "id": "rope",
        "label": "先蹚过去拉绳子",
        "past": "{me}蹚过急流拉起一根绳子，让众人扶着过河。",
        "lean": {
          "loyalty": 900,
          "caution": -600
        },
        "effects": {
          "renown": 25,
          "energy": 150
        }
      },
      {
        "id": "wait",
        "label": "陪众人等水退",
        "past": "{me}和众人在岸边等到水落。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "stress": -60
        }
      },
      {
        "id": "leap",
        "label": "自己踩石头过去",
        "past": "{me}看准落脚处，几步跃过了河。",
        "lean": {
          "ambition": 900
        },
        "effects": {
          "energy": 60,
          "xp": {
            "skill": "taijutsu",
            "amount": 50
          }
        }
      }
    ]
  },
  {
    "id": "road-lost-child",
    "title": "走失的孩子",
    "body": "一个孩子蹲在路边哭，说不清家在哪个方向。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": null,
    "kind": "road",
    "options": [
      {
        "id": "seek",
        "label": "带着孩子找家人",
        "past": "{me}带着孩子一路问过去，找到了家里人。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "renown": 20,
          "energy": 120,
          "stress": -60
        }
      },
      {
        "id": "leave",
        "label": "托给路过的商队",
        "past": "{me}把孩子托给一队认得路的商人。",
        "lean": {
          "caution": 700
        },
        "effects": {
          "renown": 5
        }
      },
      {
        "id": "walk",
        "label": "装作没有看见",
        "past": "{me}低着头走了过去。",
        "lean": {
          "empathy": -1200
        },
        "effects": {
          "temper": {
            "empathy": -200
          },
          "stress": 60
        }
      }
    ]
  },
  {
    "id": "road-old-shrine",
    "title": "岔口的旧祠",
    "body": "岔路尽头露出半截屋脊，像是一座没人打理的旧祠。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": null,
    "kind": "road",
    "terrain": [
      "丘陵",
      "山谷"
    ],
    "options": [
      {
        "id": "detour",
        "label": "绕过去看看",
        "past": "{me}绕到旧祠里，看了半天壁上的画。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "detour": true,
          "stress": -80,
          "xp": {
            "skill": "scholarship",
            "amount": 80
          }
        }
      },
      {
        "id": "mark",
        "label": "记下地方，先赶路",
        "past": "{me}记下了那处地方，没有停步。",
        "lean": {
          "caution": 500
        },
        "effects": {
          "xp": {
            "skill": "scholarship",
            "amount": 15
          }
        }
      },
      {
        "id": "pass",
        "label": "只管走自己的路",
        "past": "{me}头也不回地走了过去。",
        "lean": {
          "ambition": 700,
          "curiosity": -600
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "stress": -20
        }
      }
    ]
  },
  {
    "id": "road-peak",
    "title": "雪里的脚印",
    "body": "雪没过脚面。{other}走在前头，踩出一串能落脚的坑。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": "wayfarer",
    "kind": "road",
    "terrain": [
      "雪山"
    ],
    "options": [
      {
        "id": "lead",
        "label": "上前换着开路",
        "past": "{me}和{other}轮流在前面开路。",
        "lean": {
          "loyalty": 900
        },
        "effects": {
          "mine": {
            "affection": 400,
            "trust": 700
          },
          "theirs": {
            "affection": 400,
            "trust": 700
          },
          "energy": 100
        }
      },
      {
        "id": "follow",
        "label": "踩着脚印跟着走",
        "past": "{me}踩着{other}的脚印过了山口。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "theirs": {
            "affection": 100,
            "trust": 100
          },
          "stress": -40
        }
      },
      {
        "id": "own",
        "label": "另找一条路",
        "past": "{me}自己在雪坡上蹚出一条路。",
        "lean": {
          "ambition": 900,
          "caution": -600
        },
        "effects": {
          "energy": 120,
          "xp": {
            "skill": "taijutsu",
            "amount": 50
          }
        }
      }
    ]
  },
  {
    "id": "road-peddler",
    "title": "挑夫的担子",
    "body": "一个老挑夫的扁担断了，两筐秋梨滚了一地。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": null,
    "kind": "road",
    "season": [
      "autumn"
    ],
    "options": [
      {
        "id": "mend",
        "label": "帮着捆好扁担",
        "past": "{me}用绳子和木片把扁担绑结实了。",
        "lean": {
          "curiosity": 600,
          "empathy": 600
        },
        "effects": {
          "renown": 5,
          "xp": {
            "skill": "craft",
            "amount": 40
          }
        }
      },
      {
        "id": "shoulder",
        "label": "替挑夫挑到下一个歇脚处",
        "past": "{me}挑着两筐梨走了一下午。",
        "lean": {
          "empathy": 900
        },
        "effects": {
          "renown": 15,
          "coins": {
            "with": "town",
            "pay": -1
          },
          "energy": 130
        }
      },
      {
        "id": "pick",
        "label": "拾起几个梨递过去就走",
        "past": "{me}捡了几个梨放回筐里，接着赶路。",
        "lean": {
          "caution": 500
        },
        "effects": {
          "renown": 2,
          "stress": -10
        }
      }
    ]
  },
  {
    "id": "road-refugees",
    "title": "逃难的一家",
    "body": "一家人推着堆满家当的小车往这边来，最小的孩子走不动了。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": null,
    "kind": "road",
    "options": [
      {
        "id": "carry",
        "label": "替这家人背一程",
        "past": "{me}背着孩子，把这一家送过了山口。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "renown": 20,
          "energy": 150,
          "stress": -40
        }
      },
      {
        "id": "give",
        "label": "留几个钱给这家人",
        "past": "{me}掏出钱塞给了那家的大人。",
        "lean": {
          "empathy": 700,
          "loyalty": 500
        },
        "effects": {
          "renown": 25,
          "coins": {
            "with": "town",
            "pay": 2
          }
        }
      },
      {
        "id": "point",
        "label": "指给对方好走的路",
        "past": "{me}把前面哪里能歇脚说给那家人听。",
        "lean": {
          "caution": 700
        },
        "effects": {
          "renown": 5
        }
      }
    ]
  },
  {
    "id": "road-sand",
    "title": "起风沙了",
    "body": "天边立起一道黄墙，同路的脚夫慌着找地方躲。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": null,
    "kind": "road",
    "terrain": [
      "荒漠"
    ],
    "options": [
      {
        "id": "shelter",
        "label": "帮着脚夫扎挡风的棚",
        "past": "{me}帮脚夫把货堆成墙，一起躲过了风沙。",
        "lean": {
          "loyalty": 800
        },
        "effects": {
          "renown": 10,
          "energy": 100,
          "xp": {
            "skill": "craft",
            "amount": 30
          }
        }
      },
      {
        "id": "lead",
        "label": "凭记忆带众人找石洞",
        "past": "{me}领着众人摸到一处石洞。",
        "lean": {
          "ambition": 800
        },
        "effects": {
          "renown": 10,
          "stress": 40,
          "xp": {
            "skill": "administration",
            "amount": 40
          }
        }
      },
      {
        "id": "wrap",
        "label": "裹住头脸自己蹲着",
        "past": "{me}裹紧头脸，等风沙过去。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "temper": {
            "caution": 200
          }
        }
      }
    ]
  },
  {
    "id": "road-shade",
    "title": "树荫下歇脚",
    "body": "日头正毒。整段路只有一棵大树，{other}已经坐在下面了。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": "wayfarer",
    "kind": "road",
    "season": [
      "summer"
    ],
    "options": [
      {
        "id": "water",
        "label": "分一半水给对方",
        "past": "{me}把水囊递给{other}。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "mine": {
            "affection": 400,
            "trust": 400
          },
          "theirs": {
            "affection": 400,
            "trust": 400
          },
          "energy": 50
        }
      },
      {
        "id": "chat",
        "label": "坐下闲谈",
        "past": "{me}和{other}在树下聊到日头偏西。",
        "lean": {
          "curiosity": 900
        },
        "effects": {
          "mine": {
            "affection": 400,
            "trust": 200
          },
          "theirs": {
            "affection": 400,
            "trust": 200
          },
          "stress": -60
        }
      },
      {
        "id": "go",
        "label": "不歇，接着赶路",
        "past": "{me}没有停步。",
        "lean": {
          "ambition": 900
        },
        "effects": {
          "energy": 60,
          "xp": {
            "skill": "taijutsu",
            "amount": 30
          }
        }
      }
    ]
  },
  {
    "id": "road-smoke",
    "title": "远处的炊烟",
    "body": "山那边升起一缕炊烟，地图上那里并没有村子。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": null,
    "kind": "road",
    "options": [
      {
        "id": "detour",
        "label": "绕路过去问问",
        "past": "{me}绕到炊烟下，帮那几户人家做了几天活。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "detour": true,
          "coins": {
            "with": "town",
            "pay": -3
          },
          "xp": {
            "skill": "craft",
            "amount": 40
          }
        }
      },
      {
        "id": "mark",
        "label": "记下地方，先赶路",
        "past": "{me}记下了那处地方，没有停步。",
        "lean": {
          "caution": 500
        },
        "effects": {
          "xp": {
            "skill": "scholarship",
            "amount": 15
          }
        }
      },
      {
        "id": "pass",
        "label": "只管走自己的路",
        "past": "{me}头也不回地走了过去。",
        "lean": {
          "ambition": 700,
          "curiosity": -600
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "stress": -20
        }
      }
    ]
  },
  {
    "id": "road-song",
    "title": "一路的小调",
    "body": "{other}哼着一支调子，翻来覆去只会前两句。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": "wayfarer",
    "kind": "road",
    "options": [
      {
        "id": "sing",
        "label": "接着哼下去",
        "past": "{me}替{other}把那支调子哼完了。",
        "lean": {
          "curiosity": 600,
          "empathy": 600
        },
        "effects": {
          "mine": {
            "affection": 500,
            "trust": 200
          },
          "theirs": {
            "affection": 500,
            "trust": 200
          },
          "stress": -80
        }
      },
      {
        "id": "ask",
        "label": "问这是哪里的歌",
        "past": "{me}听{other}讲了那支调子的来历。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "mine": {
            "affection": 200,
            "trust": 200
          },
          "theirs": {
            "affection": 200,
            "trust": 200
          },
          "xp": {
            "skill": "scholarship",
            "amount": 30
          }
        }
      },
      {
        "id": "hush",
        "label": "请对方小声些",
        "past": "{me}请{other}别再哼了。",
        "lean": {
          "caution": 600,
          "empathy": -700
        },
        "effects": {
          "theirs": {
            "affection": -200
          },
          "stress": -30
        }
      }
    ]
  },
  {
    "id": "road-spring",
    "title": "石缝里的水声",
    "body": "石缝下面有水声，周围的草比别处绿得多。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": null,
    "kind": "road",
    "terrain": [
      "荒漠",
      "草原"
    ],
    "options": [
      {
        "id": "detour",
        "label": "下去找水源",
        "past": "{me}找到了一眼泉水，回头告诉了附近的人。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "detour": true,
          "renown": 20,
          "stress": -60
        }
      },
      {
        "id": "mark",
        "label": "记下地方，先赶路",
        "past": "{me}记下了那处地方，没有停步。",
        "lean": {
          "caution": 500
        },
        "effects": {
          "xp": {
            "skill": "scholarship",
            "amount": 15
          }
        }
      },
      {
        "id": "pass",
        "label": "只管走自己的路",
        "past": "{me}头也不回地走了过去。",
        "lean": {
          "ambition": 700,
          "curiosity": -600
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "stress": -20
        }
      }
    ]
  },
  {
    "id": "road-stragglers",
    "title": "路上的溃兵",
    "body": "几个丢了旗号的兵坐在路中央，盯着过路人的包袱。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": null,
    "kind": "road",
    "options": [
      {
        "id": "talk",
        "label": "上前好言劝开",
        "past": "{me}陪着说了半天话，几个溃兵让开了路。",
        "lean": {
          "empathy": 800
        },
        "effects": {
          "renown": 15,
          "stress": 80,
          "xp": {
            "skill": "administration",
            "amount": 50
          }
        }
      },
      {
        "id": "sneak",
        "label": "钻进林子绕开",
        "past": "{me}从林子里绕了过去。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "energy": 80,
          "xp": {
            "skill": "genjutsu",
            "amount": 30
          }
        }
      },
      {
        "id": "stare",
        "label": "手按兵器走过去",
        "past": "{me}按着兵器从溃兵中间走过，没人敢拦。",
        "lean": {
          "ambition": 800,
          "caution": -800
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "stress": 50
        }
      }
    ]
  },
  {
    "id": "road-tracks",
    "title": "泥里的大脚印",
    "body": "路边的泥地上有一串脚印，比人的手掌大出几圈，朝林子里去了。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": null,
    "kind": "road",
    "options": [
      {
        "id": "detour",
        "label": "顺着脚印找一找",
        "past": "{me}循着脚印找到一处兽穴，远远看清了模样。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "detour": true,
          "renown": 10,
          "xp": {
            "skill": "genjutsu",
            "amount": 70
          }
        }
      },
      {
        "id": "mark",
        "label": "记下地方，先赶路",
        "past": "{me}记下了那处地方，没有停步。",
        "lean": {
          "caution": 500
        },
        "effects": {
          "xp": {
            "skill": "scholarship",
            "amount": 15
          }
        }
      },
      {
        "id": "pass",
        "label": "只管走自己的路",
        "past": "{me}头也不回地走了过去。",
        "lean": {
          "ambition": 700,
          "curiosity": -600
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "stress": -20
        }
      }
    ]
  },
  {
    "id": "road-wreck",
    "title": "搁浅的旧船",
    "body": "浅滩上歪着一条旧船，舱门半开。",
    "from": 144,
    "to": 9999,
    "every": 48,
    "cast": null,
    "kind": "road",
    "terrain": [
      "海崖",
      "河岸"
    ],
    "options": [
      {
        "id": "detour",
        "label": "过去翻一翻",
        "past": "{me}在旧船里翻出几样还能用的东西，换成了钱。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "detour": true,
          "coins": {
            "with": "town",
            "pay": -4
          },
          "energy": 60
        }
      },
      {
        "id": "mark",
        "label": "记下地方，先赶路",
        "past": "{me}记下了那处地方，没有停步。",
        "lean": {
          "caution": 500
        },
        "effects": {
          "xp": {
            "skill": "scholarship",
            "amount": 15
          }
        }
      },
      {
        "id": "pass",
        "label": "只管走自己的路",
        "past": "{me}头也不回地走了过去。",
        "lean": {
          "ambition": 700,
          "curiosity": -600
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "stress": -20
        }
      }
    ]
  },
  {
    "id": "ruin-after",
    "title": "从里面出来",
    "body": "从{thing}里出来，衣襟上还沾着那里的灰。门外有人问里面什么样。",
    "from": 192,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "ruin_explored",
    "chance": 5000,
    "kind": "moment",
    "options": [
      {
        "id": "tell",
        "label": "如实讲给问的人听",
        "past": "{me}把{thing}里面的样子照实讲了。",
        "lean": {
          "empathy": 1300,
          "loyalty": 900
        },
        "effects": {
          "temper": {
            "empathy": 100
          },
          "renown": 10
        },
        "echo": {
          "after": 24,
          "spread": 60,
          "text": "有人照着{me}当年的话找进去，平安回来后登门道了声谢。",
          "effects": {
            "renown": 20
          }
        }
      },
      {
        "id": "draw",
        "label": "趁记得清楚，先画下来",
        "past": "{me}趁记得清楚，把{thing}里面的路画了下来。",
        "lean": {
          "curiosity": 1500
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "energy": 150,
          "xp": {
            "skill": "scholarship",
            "amount": 100
          }
        }
      },
      {
        "id": "silent",
        "label": "只说什么也没看见",
        "past": "{me}对{thing}里面的事一个字也没提。",
        "lean": {
          "caution": 1400
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": 30
        }
      }
    ]
  },
  {
    "id": "ruler-plea",
    "title": "跪在阶下的人",
    "body": "有人跪在阶下，替犯了事的家人求情。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": null,
    "when": {
      "is_ruler": {}
    },
    "kind": "stage",
    "options": [
      {
        "id": "mercy",
        "label": "从轻发落",
        "past": "{me}改了判词，从轻发落。",
        "lean": {
          "empathy": 1400
        },
        "effects": {
          "renown": 10
        },
        "echo": {
          "after": 36,
          "spread": 72,
          "text": "当年从轻放过的人，在发大水时救了半条街。",
          "effects": {
            "renown": 30
          },
          "aside": true
        }
      },
      {
        "id": "law",
        "label": "照章办事",
        "past": "{me}说规矩对谁都一样。",
        "lean": {
          "caution": 1300
        },
        "effects": {
          "renown": 15,
          "stress": 80
        }
      },
      {
        "id": "hear",
        "label": "亲自再查一遍",
        "past": "{me}把案子从头查了一遍。",
        "lean": {
          "curiosity": 1300
        },
        "effects": {
          "renown": 20,
          "energy": 220
        }
      }
    ]
  },
  {
    "id": "ruler-sleepless",
    "title": "批不完的纸",
    "body": "三更了，案上的纸还有半尺高。",
    "from": 216,
    "to": 9999,
    "every": 240,
    "cast": null,
    "when": {
      "is_ruler": {}
    },
    "kind": "stage",
    "options": [
      {
        "id": "finish",
        "label": "熬到批完",
        "past": "{me}熬到鸡叫，批完了最后一张。",
        "lean": {
          "loyalty": 1200
        },
        "effects": {
          "renown": 20,
          "energy": 260,
          "stress": 80
        }
      },
      {
        "id": "delegate",
        "label": "分给信得过的人",
        "past": "{me}把一半纸分了出去。",
        "lean": {
          "empathy": 700,
          "caution": -500
        },
        "effects": {
          "stress": -120
        },
        "echo": {
          "after": 30,
          "spread": 60,
          "text": "分出去的那一摊里出了纰漏，{me}费了好些工夫补。",
          "effects": {
            "renown": -10,
            "energy": 150
          },
          "aside": true
        }
      },
      {
        "id": "sleep",
        "label": "明日再说",
        "past": "{me}吹灯睡下。",
        "lean": {
          "caution": -800
        },
        "effects": {
          "renown": -5,
          "stress": -90
        }
      }
    ]
  },
  {
    "id": "sand-heat",
    "title": "红沙地",
    "body": "地上烫脚，远处的空气在抖。",
    "from": 168,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "in_province": {
        "province": "p6"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "train",
        "label": "顶着日头练吐纳",
        "past": "{me}在红沙地上顶着日头练吐纳。",
        "lean": {
          "ambition": 900,
          "curiosity": 600
        },
        "effects": {
          "energy": 220,
          "xp": {
            "skill": "best",
            "amount": 100
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}吐纳时胸口像有一团稳稳的火。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 60
            }
          },
          "aside": true
        }
      },
      {
        "id": "learnfrom",
        "label": "跟挖井人找水脉",
        "past": "{me}跟挖井人走了几处沙地。",
        "lean": {
          "empathy": 800,
          "curiosity": 500
        },
        "effects": {
          "renown": 10,
          "energy": 80,
          "stress": -50
        }
      },
      {
        "id": "rest",
        "label": "找阴凉处歇着",
        "past": "{me}在土墙的阴影里歇到傍晚。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "stress": -130
        }
      }
    ]
  },
  {
    "id": "sand-line",
    "title": "身后的细痕",
    "body": "回头时，沙面上有一道细痕，停在十几步外。走一步，痕也近一步。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "near_creature": {
        "creature": "x-sand-tongue"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "stop",
        "label": "站住不动，等它走开",
        "past": "{me}在沙里站到日头偏西，等沙舌自己退走。",
        "lean": {
          "caution": 1500
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": 80,
          "xp": {
            "skill": "genjutsu",
            "amount": 80
          }
        }
      },
      {
        "id": "run",
        "label": "拔腿就跑",
        "past": "{me}丢下行李一口气跑回了镇上。",
        "lean": {
          "caution": 700,
          "ambition": -600
        },
        "effects": {
          "energy": 300,
          "xp": {
            "skill": "taijutsu",
            "amount": 100
          }
        }
      },
      {
        "id": "stamp",
        "label": "重重跺脚，朝它走过去",
        "past": "{me}跺着脚朝沙舌走过去，那道细痕缩了回去。",
        "lean": {
          "ambition": 900,
          "caution": -1400
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "renown": 20,
          "energy": 150
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "镇上传开了{me}跺脚吓退沙舌的事，走沙路的人都来问。",
          "effects": {
            "renown": 20
          }
        }
      }
    ]
  },
  {
    "id": "seal-open",
    "title": "开了的门",
    "body": "{thing}的封印开了。风从里面往外吹，带着很多年没动过的气味。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "ruin_opened",
    "kind": "moment",
    "options": [
      {
        "id": "report",
        "label": "回去告诉管事的人",
        "past": "{me}把{thing}开启的事告诉了管事的人。",
        "lean": {
          "loyalty": 1500
        },
        "effects": {
          "temper": {
            "loyalty": 200
          },
          "renown": 30,
          "stress": 40
        }
      },
      {
        "id": "first",
        "label": "先不声张，自己再看一遍",
        "past": "{me}没有声张，独自把{thing}里面又看了一遍。",
        "lean": {
          "ambition": 900,
          "curiosity": 800
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "energy": 250,
          "xp": {
            "skill": "best",
            "amount": 100
          }
        },
        "echo": {
          "after": 12,
          "spread": 36,
          "text": "有人发现{me}早就知道{thing}开了，话传得很难听。",
          "effects": {
            "renown": -30
          }
        }
      },
      {
        "id": "mark",
        "label": "在门口留下警示再走",
        "past": "{me}在{thing}门口垒石为记，提醒后来的人。",
        "lean": {
          "empathy": 1200,
          "caution": 700
        },
        "effects": {
          "temper": {
            "empathy": 100,
            "caution": 100
          },
          "renown": 15,
          "energy": 150
        }
      }
    ]
  },
  {
    "id": "seen-blade",
    "title": "别人腰间",
    "body": "几年以后，你在{other}身上又看见了那件兵器。缠柄的布还是你当年缠的。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "kind": "chain",
    "options": [
      {
        "id": "ask",
        "label": "上前开口讨",
        "past": "{me}上前说明来历，请{other}还回来。",
        "lean": {
          "caution": -900,
          "loyalty": 700
        },
        "effects": {
          "renown": 10,
          "theirs": {
            "rivalry": 600,
            "trust": 300
          }
        }
      },
      {
        "id": "buy",
        "label": "出钱买回来",
        "past": "{me}摸出钱，说想买下那件旧物。",
        "lean": {
          "empathy": 600
        },
        "effects": {
          "theirs": {
            "affection": 400
          },
          "coins": {
            "with": "other",
            "pay": 3
          },
          "stress": -120
        },
        "echo": {
          "after": 36,
          "spread": 72,
          "text": "{me}拆开缠柄的旧布，里面自己当年塞的字条还在。",
          "effects": {
            "stress": -80
          },
          "aside": true
        }
      },
      {
        "id": "look",
        "label": "看它过得好不好",
        "past": "{me}看了很久，见刃口保养得不错，就走开了。",
        "lean": {
          "empathy": 900,
          "ambition": -600
        },
        "effects": {
          "temper": {
            "ambition": -150
          },
          "mine": {
            "rivalry": -700
          },
          "stress": -60
        }
      }
    ]
  },
  {
    "id": "self-earth",
    "title": "脚下发沉",
    "body": "站久了，脚底像生了根，旁人推你一把纹丝不动。",
    "from": 168,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "has_nature": {
        "nature": "earth"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "train",
        "label": "赤脚练步法",
        "past": "{me}赤着脚在泥地里练步。",
        "lean": {
          "ambition": 900,
          "curiosity": 600
        },
        "effects": {
          "energy": 180,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}一脚踏下去，能觉出三步外有人走动。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 60
            }
          },
          "aside": true
        }
      },
      {
        "id": "use",
        "label": "帮人打地基",
        "past": "{me}替人家把地基踩得结结实实。",
        "lean": {
          "empathy": 1100
        },
        "effects": {
          "renown": 15,
          "stress": -40
        }
      },
      {
        "id": "hold",
        "label": "穿厚底鞋盖过去",
        "past": "{me}换了双厚底鞋，不再多想。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "temper": {
            "caution": 100
          },
          "stress": -80
        }
      }
    ]
  },
  {
    "id": "self-fire",
    "title": "手心发烫",
    "body": "一着急手心就发烫，方才把握着的竹筷熏黄了。",
    "from": 168,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "has_nature": {
        "nature": "fire"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "train",
        "label": "练着把热收放自如",
        "past": "{me}一遍遍练着收放手心的热。",
        "lean": {
          "ambition": 900,
          "curiosity": 600
        },
        "effects": {
          "energy": 180,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}如今再急，手心的热也听使唤了。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 60
            }
          },
          "aside": true
        }
      },
      {
        "id": "use",
        "label": "冬夜替人焐手",
        "past": "{me}替守夜的人焐热了冻僵的手。",
        "lean": {
          "empathy": 1100
        },
        "effects": {
          "renown": 15,
          "stress": -40
        }
      },
      {
        "id": "hold",
        "label": "揣进冷水里",
        "past": "{me}把手浸在冷水里，直到平静。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "temper": {
            "caution": 100
          },
          "stress": -80
        }
      }
    ]
  },
  {
    "id": "self-thunder",
    "title": "头发竖起",
    "body": "干爽的日子，一摸门环就噼啪作响。",
    "from": 168,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "has_nature": {
        "nature": "thunder"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "train",
        "label": "试着把劲道引到指尖",
        "past": "{me}把那一下麻劲慢慢引到指尖。",
        "lean": {
          "ambition": 900,
          "curiosity": 600
        },
        "effects": {
          "energy": 180,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}指尖的麻劲一触即发，快得自己都防不住。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 60
            }
          },
          "aside": true
        }
      },
      {
        "id": "use",
        "label": "给孩子们变戏法",
        "past": "{me}让一把碎纸跟着手指跳，孩子们围了一圈。",
        "lean": {
          "empathy": 1100
        },
        "effects": {
          "renown": 15,
          "stress": -40
        }
      },
      {
        "id": "hold",
        "label": "摸门前先用布垫着",
        "past": "{me}往后开门都垫一块布。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "temper": {
            "caution": 100
          },
          "stress": -80
        }
      }
    ]
  },
  {
    "id": "self-water",
    "title": "出门知雨",
    "body": "要落雨的日子，你比旁人早半天就知道。",
    "from": 168,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "has_nature": {
        "nature": "water"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "train",
        "label": "对着水缸练到起波",
        "past": "{me}对着水缸练到指尖一点就起波。",
        "lean": {
          "ambition": 900,
          "curiosity": 600
        },
        "effects": {
          "energy": 180,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}隔着墙也能听出井里水深几许。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 60
            }
          },
          "aside": true
        }
      },
      {
        "id": "use",
        "label": "告诉邻里收衣晒谷",
        "past": "{me}挨家喊了一声要下雨。",
        "lean": {
          "empathy": 1100
        },
        "effects": {
          "renown": 15,
          "stress": -40
        }
      },
      {
        "id": "hold",
        "label": "知道了也不说",
        "past": "{me}只把自家的东西收了。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "temper": {
            "caution": 100
          },
          "stress": -80
        }
      }
    ]
  },
  {
    "id": "self-wind",
    "title": "衣角先动",
    "body": "屋里没有风，你一凝神，衣角自己飘了起来。",
    "from": 168,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "has_nature": {
        "nature": "wind"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "train",
        "label": "练到能送出一缕",
        "past": "{me}练到能把一片叶子稳稳送过院子。",
        "lean": {
          "ambition": 900,
          "curiosity": 600
        },
        "effects": {
          "energy": 180,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}出手时带起的风，常叫对手眯了眼。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 60
            }
          },
          "aside": true
        }
      },
      {
        "id": "use",
        "label": "夏夜给病人送凉",
        "past": "{me}坐在病人床边，送了半夜的凉风。",
        "lean": {
          "empathy": 1100
        },
        "effects": {
          "renown": 15,
          "stress": -40
        }
      },
      {
        "id": "hold",
        "label": "压住不让人看见",
        "past": "{me}按住衣角，当作什么也没有。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "temper": {
            "caution": 100
          },
          "stress": -80
        }
      }
    ]
  },
  {
    "id": "shadow-first",
    "title": "影子先走一步",
    "body": "缚影练成了。走在路上，自己的影子偶尔还会抢先半步。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "technique_learned",
    "of": "t06",
    "kind": "moment",
    "options": [
      {
        "id": "steady",
        "label": "每天对着墙把影子收稳",
        "past": "{me}学会缚影后，天天对着墙收影子。",
        "lean": {
          "caution": 1300
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "energy": 150,
          "xp": {
            "skill": "ninjutsu",
            "amount": 80
          }
        }
      },
      {
        "id": "play",
        "label": "拿去逗邻家的狗",
        "past": "{me}拿缚影逗邻家的狗，满街的人都看笑了。",
        "lean": {
          "curiosity": 700,
          "empathy": 500,
          "caution": -600
        },
        "effects": {
          "stress": -150,
          "xp": {
            "skill": "ninjutsu",
            "amount": 40
          }
        }
      },
      {
        "id": "show",
        "label": "当众露一手",
        "past": "{me}当众露了一手缚影。",
        "lean": {
          "ambition": 1500
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "renown": 25
        },
        "echo": {
          "after": 18,
          "spread": 36,
          "text": "有人想讨教缚影，也有人记着当众那一手，处处提防{me}。",
          "effects": {
            "stress": 120
          }
        }
      }
    ]
  },
  {
    "id": "silence-first",
    "title": "世界安静下来",
    "body": "无声学成的那天，对面的人张着嘴喊了半天，谁也没听见。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "technique_learned",
    "of": "t16",
    "kind": "moment",
    "options": [
      {
        "id": "release",
        "label": "立刻收手赔个不是",
        "past": "{me}学成无声那天，赶紧向陪练赔了不是。",
        "lean": {
          "empathy": 1500
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "renown": 10,
          "stress": -60
        }
      },
      {
        "id": "listen",
        "label": "自己在那片静里多待一会儿",
        "past": "{me}在无声里独自坐了很久。",
        "lean": {
          "curiosity": 1400
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "energy": 200,
          "stress": 100,
          "xp": {
            "skill": "genjutsu",
            "amount": 140
          }
        }
      },
      {
        "id": "vow",
        "label": "立誓非到要紧时不用",
        "past": "{me}立誓不轻易使出无声。",
        "lean": {
          "loyalty": 1200,
          "caution": 600
        },
        "effects": {
          "temper": {
            "loyalty": 200,
            "caution": 100
          },
          "renown": 20
        },
        "echo": {
          "after": 60,
          "spread": 96,
          "text": "多年没见{me}使过无声，当年听说过的人反倒更敬几分。",
          "effects": {
            "renown": 30
          }
        }
      }
    ]
  },
  {
    "id": "stake-first",
    "title": "地上的坑",
    "body": "夯桩头一回落实，院里夯出一个坑，半边身子麻到晚上。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "technique_learned",
    "of": "t-ramming-stake",
    "kind": "moment",
    "options": [
      {
        "id": "fill",
        "label": "借锄头把坑填平",
        "past": "{me}练成夯桩后，先借锄头把院子填平。",
        "lean": {
          "empathy": 900,
          "caution": 600
        },
        "effects": {
          "temper": {
            "empathy": 100
          },
          "energy": 200,
          "stress": -60
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "邻人夸{me}做事收得干净，碰上难事也肯来找。",
          "effects": {
            "renown": 15
          }
        }
      },
      {
        "id": "repeat",
        "label": "接着夯，夯到不麻为止",
        "past": "{me}对着夯出的坑接着练夯桩。",
        "lean": {
          "ambition": 1500
        },
        "effects": {
          "temper": {
            "ambition": 200
          },
          "energy": 350,
          "xp": {
            "skill": "taijutsu",
            "amount": 160
          }
        }
      },
      {
        "id": "measure",
        "label": "记下脚步和肩的分寸",
        "past": "{me}把夯桩的脚步和肩的分寸记了下来。",
        "lean": {
          "curiosity": 1200
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "xp": {
            "skill": "scholarship",
            "amount": 80
          }
        }
      }
    ]
  },
  {
    "id": "tassel-again",
    "title": "又见那束穗子",
    "body": "{other}从对面走来，腰上系着的正是你那束穗子。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "kind": "chain",
    "options": [
      {
        "id": "duel",
        "label": "约一场空手较量",
        "past": "{me}约{other}空手比了一场，把穗子赢了回来。",
        "lean": {
          "ambition": 1300
        },
        "effects": {
          "renown": 30,
          "mine": {
            "rivalry": -800
          },
          "energy": 250,
          "hurt": 80
        }
      },
      {
        "id": "trade",
        "label": "请一顿饭换回来",
        "past": "{me}请{other}吃了一顿饭，穗子留在了桌上。",
        "lean": {
          "empathy": 1100
        },
        "effects": {
          "mine": {
            "rivalry": -900
          },
          "theirs": {
            "rivalry": -900,
            "affection": 600
          },
          "coins": {
            "with": "other",
            "pay": 2
          }
        },
        "echo": {
          "after": 36,
          "spread": 72,
          "text": "{other}路过时带了新染的线，说给{me}编穗子用。",
          "effects": {
            "stress": -60
          }
        }
      },
      {
        "id": "let",
        "label": "当作送出去了",
        "past": "{me}看了一眼，点点头走了过去。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "temper": {
            "ambition": -200
          },
          "mine": {
            "rivalry": -600
          },
          "stress": -120
        }
      }
    ]
  },
  {
    "id": "threshing-wind",
    "title": "扬场",
    "body": "打谷场上没有风，一堆谷子混着壳，众人看向你。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "any": [
        {
          "knows_technique": {
            "technique": "t-wind-leaf"
          }
        },
        {
          "knows_technique": {
            "technique": "t-wind-push"
          }
        },
        {
          "knows_technique": {
            "technique": "t-wind-blade"
          }
        },
        {
          "knows_technique": {
            "technique": "t-wind-ring"
          }
        }
      ]
    },
    "kind": "stage",
    "options": [
      {
        "id": "blow",
        "label": "给大家起一阵风",
        "past": "{me}掐着力道起了一阵风，谷壳飞得干干净净。",
        "lean": {
          "empathy": 1000
        },
        "effects": {
          "renown": 20,
          "energy": 180
        }
      },
      {
        "id": "toomuch",
        "label": "使足劲快些干完",
        "past": "{me}一阵大风下去，连谷子带帽子都上了天。",
        "lean": {
          "caution": -1200
        },
        "effects": {
          "renown": -15,
          "energy": 200,
          "stress": 40
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "每到打谷时节，还有人拿那阵风取笑{me}。",
          "effects": {
            "stress": -40
          },
          "aside": true
        }
      },
      {
        "id": "fan",
        "label": "拿木锨跟大家一起扬",
        "past": "{me}拿起木锨，跟大家一锨一锨地扬。",
        "lean": {
          "loyalty": 700,
          "curiosity": -400
        },
        "effects": {
          "stress": -100
        }
      }
    ]
  },
  {
    "id": "turtle-roof",
    "title": "路中间的瓦",
    "body": "路中间多出半间塌屋似的瓦堆，一夜之前还没有。瓦缝里有水汽一起一伏。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "near_creature": {
        "creature": "x-tile-turtle"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "detour",
        "label": "绕远路走",
        "past": "{me}绕开瓦背鼋，多走了半日。",
        "lean": {
          "caution": 1500
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "energy": 150
        }
      },
      {
        "id": "climb",
        "label": "踩着瓦片翻过去",
        "past": "{me}踩着瓦背鼋的背甲翻了过去。",
        "lean": {
          "ambition": 1100,
          "caution": -1300
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "stress": 80,
          "xp": {
            "skill": "taijutsu",
            "amount": 130
          }
        }
      },
      {
        "id": "post",
        "label": "在路口插上记号提醒旁人",
        "past": "{me}在瓦背鼋前后的路口插了记号。",
        "lean": {
          "empathy": 1400
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "renown": 20,
          "energy": 100
        },
        "echo": {
          "after": 12,
          "spread": 36,
          "text": "赶夜路的人说，多亏路口那些记号才没撞上去。",
          "effects": {
            "renown": 20,
            "stress": -40
          }
        }
      }
    ]
  },
  {
    "id": "valley-stone",
    "title": "谷底的石头",
    "body": "采石声停了，谷里只剩回音。一块大石挡在路中间。",
    "from": 168,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "in_province": {
        "province": "p3"
      }
    },
    "kind": "stage",
    "options": [
      {
        "id": "train",
        "label": "对着石头练发力",
        "past": "{me}对着大石练了几天发力，虎口震裂。",
        "lean": {
          "ambition": 900,
          "curiosity": 600
        },
        "effects": {
          "energy": 220,
          "xp": {
            "skill": "best",
            "amount": 100
          }
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "{me}脚下生根，别人推不动了。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 60
            }
          },
          "aside": true
        }
      },
      {
        "id": "learnfrom",
        "label": "跟石匠认纹路",
        "past": "{me}跟石匠学看石头的纹路。",
        "lean": {
          "empathy": 800,
          "curiosity": 500
        },
        "effects": {
          "renown": 10,
          "energy": 80,
          "stress": -50
        }
      },
      {
        "id": "rest",
        "label": "靠着石头打盹",
        "past": "{me}靠着晒热的石头睡了一觉。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "stress": -130
        }
      }
    ]
  },
  {
    "id": "victory-drums",
    "title": "街上敲鼓",
    "body": "仗打赢了，街上敲起鼓来，有人请你出来说两句。",
    "from": 192,
    "to": 9999,
    "every": 60,
    "cast": null,
    "on": "war_won",
    "kind": "moment",
    "options": [
      {
        "id": "speak",
        "label": "站出去说两句",
        "past": "{me}站在高处说了几句，台下叫好。",
        "lean": {
          "ambition": 1300
        },
        "effects": {
          "renown": 30,
          "stress": 40
        }
      },
      {
        "id": "dead",
        "label": "先念没回来的人名",
        "past": "{me}把没能回来的人名一个个念了一遍，鼓声停了很久。",
        "lean": {
          "empathy": 1200,
          "loyalty": 600
        },
        "effects": {
          "temper": {
            "empathy": 150
          },
          "renown": 20,
          "stress": 80
        },
        "echo": {
          "after": 60,
          "spread": 120,
          "text": "每年到了这个时候，有人把一碗酒放在{me}门口。",
          "effects": {
            "stress": -90
          },
          "aside": true
        }
      },
      {
        "id": "home",
        "label": "关门歇一天",
        "past": "{me}闩了门，睡了一整天。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "stress": -160
        }
      }
    ]
  },
  {
    "id": "victory-ledger",
    "title": "赢来的那笔账",
    "body": "仗赢了，仓里要添的、要赔的，账摊了一桌。",
    "from": 192,
    "to": 9999,
    "every": 60,
    "cast": null,
    "on": "war_won",
    "kind": "moment",
    "options": [
      {
        "id": "relief",
        "label": "先顾死伤人家",
        "past": "{me}把头一笔拨给了死伤的人家。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "renown": 20
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "受过接济的人家送来新收的豆子。",
          "effects": {
            "stress": -70
          },
          "aside": true
        }
      },
      {
        "id": "walls",
        "label": "先修城墙",
        "past": "{me}拍板先修墙，别的缓一缓。",
        "lean": {
          "caution": 1400
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "stress": 60
        }
      },
      {
        "id": "feast",
        "label": "先让大家热闹三天",
        "past": "{me}叫人开仓办了三天。",
        "lean": {
          "caution": -900
        },
        "effects": {
          "renown": 30,
          "coins": {
            "with": "town",
            "pay": 1
          }
        }
      }
    ]
  },
  {
    "id": "wall-meal",
    "title": "给墙上送饭",
    "body": "{other}在墙上守了三天。下面的人问你能不能送一趟饭上去。",
    "from": 192,
    "to": 9999,
    "every": 240,
    "cast": "neighbour",
    "when": {
      "at_war": {}
    },
    "kind": "stage",
    "options": [
      {
        "id": "carry",
        "label": "挑着担子上去",
        "past": "{me}挑着饭担爬上墙头，{other}接过去时手在抖。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "renown": 10,
          "theirs": {
            "affection": 900,
            "obligation": 700
          },
          "energy": 200
        }
      },
      {
        "id": "share",
        "label": "把自家口粮匀进去",
        "past": "{me}从自家米缸里匀出两升，一起送了上去。",
        "lean": {
          "loyalty": 900,
          "empathy": 600
        },
        "effects": {
          "renown": 20,
          "coins": {
            "with": "town",
            "pay": 2
          }
        },
        "echo": {
          "after": 30,
          "spread": 48,
          "text": "守过墙的人凑钱还了{me}那两升米。",
          "effects": {
            "coins": {
              "with": "town",
              "pay": -3
            }
          },
          "aside": true
        }
      },
      {
        "id": "pass",
        "label": "托别人捎去",
        "past": "{me}把饭篮交给了下一个上墙的人。",
        "lean": {
          "caution": 700
        },
        "effects": {
          "mine": {
            "affection": -200
          },
          "stress": -20
        }
      }
    ]
  },
  {
    "id": "wall-repair",
    "title": "塌了的院墙",
    "body": "雨后塌了一段院墙，主人知道你懂土里的门道。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "any": [
        {
          "knows_technique": {
            "technique": "t-earth-clod"
          }
        },
        {
          "knows_technique": {
            "technique": "t-earth-grip"
          }
        },
        {
          "knows_technique": {
            "technique": "t-earth-wall"
          }
        },
        {
          "knows_technique": {
            "technique": "t-earth-split"
          }
        },
        {
          "knows_technique": {
            "technique": "t-earth-armor"
          }
        }
      ]
    },
    "kind": "stage",
    "options": [
      {
        "id": "raise",
        "label": "用本事垒起来",
        "past": "{me}一掌按在地上，墙根重新立了起来。",
        "lean": {
          "ambition": 700,
          "empathy": 500
        },
        "effects": {
          "renown": 20,
          "energy": 200
        }
      },
      {
        "id": "byhand",
        "label": "和泥打坯一起干",
        "past": "{me}卷起袖子和泥打坯，干了三天。",
        "lean": {
          "loyalty": 900
        },
        "effects": {
          "renown": 10,
          "energy": 260,
          "stress": -90
        }
      },
      {
        "id": "teach",
        "label": "教人看土质",
        "past": "{me}教主人看哪处的土吃得住力。",
        "lean": {
          "curiosity": 800
        },
        "effects": {
          "renown": 5
        }
      }
    ]
  },
  {
    "id": "wall-watch",
    "title": "城头守夜",
    "body": "轮到你在墙上守后半夜。远处有一点火光，时明时灭。",
    "from": 192,
    "to": 720,
    "every": 180,
    "cast": null,
    "when": {
      "at_war": {}
    },
    "kind": "stage",
    "options": [
      {
        "id": "alarm",
        "label": "敲梆子叫醒众人",
        "past": "{me}看见火光，敲响了梆子。",
        "lean": {
          "caution": 1400
        },
        "effects": {
          "temper": {
            "caution": 200
          },
          "renown": 10,
          "stress": 60
        },
        "echo": {
          "after": 24,
          "spread": 36,
          "text": "那一夜的梆子声被人记住了，守墙的人有事都先来问{me}。",
          "effects": {
            "renown": 25
          },
          "aside": true
        }
      },
      {
        "id": "go",
        "label": "自己摸出去看看",
        "past": "{me}缒下墙去，摸黑看那火光。",
        "lean": {
          "caution": -1500,
          "curiosity": 600
        },
        "effects": {
          "temper": {
            "caution": -200
          },
          "energy": 200,
          "hurt": 60,
          "xp": {
            "skill": "best",
            "amount": 80
          }
        }
      },
      {
        "id": "watch",
        "label": "记下方位接着看",
        "past": "{me}在墙砖上划了一道记号，守到天明。",
        "lean": {
          "curiosity": 600
        },
        "effects": {
          "stress": 100,
          "xp": {
            "skill": "best",
            "amount": 30
          }
        }
      }
    ]
  },
  {
    "id": "war-bundle",
    "title": "捎回来的包袱",
    "body": "有人从前头捎回一个没署名的包袱，托你找到收的人。里面有半把梳子。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "at_war": {}
    },
    "kind": "stage",
    "options": [
      {
        "id": "search",
        "label": "一家一家去问",
        "past": "{me}拿着半把梳子问遍了巷子。",
        "lean": {
          "loyalty": 900,
          "empathy": 900
        },
        "effects": {
          "renown": 20,
          "energy": 240
        },
        "echo": {
          "after": 24,
          "spread": 48,
          "text": "另外半把梳子的主人找上门来，对着{me}行了一个大礼。",
          "effects": {
            "renown": 20,
            "stress": -80
          },
          "aside": true
        }
      },
      {
        "id": "post",
        "label": "挂在镇口等人认",
        "past": "{me}把梳子挂在镇口的木牌下。",
        "lean": {
          "caution": 700
        },
        "effects": {
          "renown": 5,
          "stress": 30
        }
      },
      {
        "id": "keep",
        "label": "先收在自己柜里",
        "past": "{me}把包袱收进柜子，打算日后再说。",
        "lean": {
          "caution": 600,
          "loyalty": -700
        },
        "effects": {
          "temper": {
            "loyalty": -150
          },
          "stress": -20
        },
        "echo": {
          "after": 60,
          "spread": 120,
          "text": "{me}开柜子时又看见那半把梳子，已经没处可送了。",
          "effects": {
            "stress": 120
          },
          "aside": true
        }
      }
    ]
  },
  {
    "id": "war-eve",
    "title": "出征前夜",
    "body": "{other}明早要跟队伍走，来你门口坐着，手里转着一只空碗。",
    "from": 192,
    "to": 9999,
    "every": 240,
    "cast": "friend",
    "when": {
      "at_war": {}
    },
    "kind": "stage",
    "options": [
      {
        "id": "rice",
        "label": "炒一袋米塞过去",
        "past": "{me}连夜炒了一袋米，塞进{other}的包袱。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "theirs": {
            "affection": 900,
            "obligation": 600
          },
          "energy": 120
        },
        "echo": {
          "after": 6,
          "spread": 14,
          "text": "",
          "effects": {},
          "next": "war-return",
          "alone": {
            "text": "{other}没能回来，{me}后来还在灶上炒过一回米。",
            "effects": {
              "stress": 120
            }
          }
        }
      },
      {
        "id": "sit",
        "label": "陪着坐到天亮",
        "past": "{me}陪{other}坐到天亮，两个人没说几句话。",
        "lean": {
          "loyalty": 1200
        },
        "effects": {
          "mine": {
            "affection": 600
          },
          "theirs": {
            "trust": 900
          },
          "stress": 60
        },
        "echo": {
          "after": 8,
          "spread": 20,
          "text": "",
          "effects": {},
          "next": "war-ransomed",
          "alone": {
            "text": "{other}的名字写在了回不来的那一列，{me}把门口的那只碗收了。",
            "effects": {
              "stress": 150
            }
          }
        }
      },
      {
        "id": "sleep",
        "label": "说几句早些睡",
        "past": "{me}劝{other}早些回去睡，自己关了门。",
        "lean": {
          "caution": 900,
          "empathy": -600
        },
        "effects": {
          "theirs": {
            "affection": -400
          },
          "stress": -40
        }
      }
    ]
  },
  {
    "id": "war-play",
    "title": "学打仗的孩子",
    "body": "{other}拿着竹竿在院里喊杀，问你打仗是不是这样。",
    "from": 216,
    "to": 9999,
    "every": null,
    "cast": "child_nearby",
    "when": {
      "at_war": {}
    },
    "kind": "stage",
    "options": [
      {
        "id": "teach",
        "label": "认真教两招",
        "past": "{me}纠正了{other}握竹竿的手。",
        "lean": {
          "ambition": 700,
          "caution": 600
        },
        "effects": {
          "theirs": {
            "trust": 700
          },
          "energy": 120,
          "teach": 60
        }
      },
      {
        "id": "truth",
        "label": "讲一讲倒下的人",
        "past": "{me}蹲下来，讲了倒在路边的人是什么样子。",
        "lean": {
          "empathy": 900
        },
        "effects": {
          "theirs": {
            "trust": 400
          },
          "stress": 70,
          "otherTemper": {
            "caution": 300,
            "empathy": 200
          }
        }
      },
      {
        "id": "break",
        "label": "把竹竿收走",
        "past": "{me}收走了竹竿，{other}哭了半晌。",
        "lean": {
          "caution": 1300
        },
        "effects": {
          "theirs": {
            "affection": -500
          },
          "stress": 30,
          "otherTemper": {
            "curiosity": -100
          }
        }
      }
    ]
  },
  {
    "id": "war-ransomed",
    "title": "换回来的人",
    "body": "两边换俘，{other}走在队尾。手腕上的绳印还没退。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "kind": "chain",
    "options": [
      {
        "id": "house",
        "label": "接到自己家住下",
        "past": "{me}把{other}接回家里住下。",
        "lean": {
          "empathy": 1400,
          "loyalty": 600
        },
        "effects": {
          "theirs": {
            "trust": 1400,
            "obligation": 1200
          },
          "coins": {
            "with": "town",
            "pay": 2
          }
        },
        "echo": {
          "after": 48,
          "spread": 60,
          "text": "{other}身子养好了，替{me}扛了整整一个月的重活。",
          "effects": {
            "stress": -160
          },
          "alone": {
            "text": "{me}收拾屋子时翻出{other}睡过的草席，坐了很久。",
            "effects": {
              "stress": 60
            }
          }
        }
      },
      {
        "id": "tell",
        "label": "替对方向旁人解释",
        "past": "有人说{other}是自己降的，{me}当街把话顶了回去。",
        "lean": {
          "loyalty": 1400
        },
        "effects": {
          "renown": -10,
          "theirs": {
            "trust": 1200,
            "affection": 600
          },
          "stress": 80
        }
      },
      {
        "id": "wait",
        "label": "等对方开口再说",
        "past": "{me}点了点头，没有迎上去。",
        "lean": {
          "caution": 1100
        },
        "effects": {
          "theirs": {
            "trust": -300
          },
          "stress": -30
        }
      }
    ]
  },
  {
    "id": "war-refugee",
    "title": "逃来的一家",
    "body": "傍晚有一家人敲门，说从前面逃下来，走了五天。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "when": {
      "at_war": {}
    },
    "kind": "stage",
    "options": [
      {
        "id": "room",
        "label": "让出一间屋",
        "past": "{me}让那家人在西屋住下。",
        "lean": {
          "empathy": 1500
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "renown": 25,
          "stress": 80
        },
        "echo": {
          "after": 96,
          "spread": 120,
          "text": "当年借宿的那个孩子长大了，认出{me}，帮着修了屋顶。",
          "effects": {
            "renown": 15,
            "stress": -150
          },
          "aside": true
        }
      },
      {
        "id": "food",
        "label": "给干粮，指下一处",
        "past": "{me}包了几块干粮，指了往镇上的路。",
        "lean": {
          "caution": 800
        },
        "effects": {
          "renown": 5,
          "energy": 60
        }
      },
      {
        "id": "shut",
        "label": "说屋里住不下",
        "past": "{me}隔着门说住不下。",
        "lean": {
          "caution": 1200,
          "empathy": -1200
        },
        "effects": {
          "temper": {
            "empathy": -200
          },
          "stress": 50
        },
        "echo": {
          "after": 60,
          "spread": 96,
          "text": "夜里又有人敲门，{me}开门前站了很久。",
          "effects": {
            "stress": 90
          },
          "aside": true
        }
      }
    ]
  },
  {
    "id": "war-return",
    "title": "归来的人",
    "body": "{other}回来了，瘦了一圈，站在门外不肯进屋。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "kind": "chain",
    "options": [
      {
        "id": "bath",
        "label": "烧一锅热水",
        "past": "{me}给{other}烧了一锅热水，什么也没问。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "theirs": {
            "affection": 1000,
            "trust": 600
          },
          "energy": 150
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "{other}说回来那晚的热水一直记着，提了一坛酒上门。",
          "effects": {
            "stress": -100
          }
        }
      },
      {
        "id": "ask",
        "label": "问前面到底怎样",
        "past": "{me}问起前头的事，{other}讲到一半停住了。",
        "lean": {
          "curiosity": 1300
        },
        "effects": {
          "theirs": {
            "trust": 300
          },
          "stress": 80,
          "xp": {
            "skill": "best",
            "amount": 40
          }
        }
      },
      {
        "id": "quiet",
        "label": "留一碗饭在门槛上",
        "past": "{me}盛了一碗饭放在门槛上，自己进了屋。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "temper": {
            "empathy": 100
          },
          "theirs": {
            "affection": 400
          }
        }
      }
    ]
  },
  {
    "id": "war-widow",
    "title": "没有回来的那家",
    "body": "{other}家里的人没能从前头回来。院里的柴还没劈完。",
    "from": 192,
    "to": 9999,
    "every": 240,
    "cast": "neighbour",
    "when": {
      "at_war": {}
    },
    "kind": "stage",
    "options": [
      {
        "id": "chop",
        "label": "进去把柴劈完",
        "past": "{me}一声不响，把{other}院里的柴劈完了。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "theirs": {
            "trust": 900,
            "affection": 700
          },
          "energy": 220
        },
        "echo": {
          "after": 48,
          "spread": 72,
          "text": "{other}送来一双纳好的鞋底，说那年的柴烧了整个冬天。",
          "effects": {
            "stress": -100
          }
        }
      },
      {
        "id": "coin",
        "label": "放下一点钱就走",
        "past": "{me}在桌上放了钱，没有坐。",
        "lean": {
          "loyalty": 700,
          "empathy": 400
        },
        "effects": {
          "theirs": {
            "obligation": 900
          },
          "coins": {
            "with": "other",
            "pay": 2
          }
        }
      },
      {
        "id": "avoid",
        "label": "绕另一条路回家",
        "past": "{me}绕了远路，没从那扇门前过。",
        "lean": {
          "caution": 900,
          "empathy": -900
        },
        "effects": {
          "theirs": {
            "trust": -500
          },
          "stress": 40
        }
      }
    ]
  },
  {
    "id": "warm-door",
    "title": "冒热气的门",
    "body": "{other}说雪地里有扇门，走失的人靠着门缝的热气熬过了一夜。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": "neighbour",
    "when": {
      "near_ruin": {
        "ruin": "u-snow-cellar"
      }
    },
    "chance": 4000,
    "kind": "stage",
    "options": [
      {
        "id": "ask",
        "label": "请{other}细说",
        "past": "{me}听{other}讲了雪下门的事。",
        "lean": {
          "curiosity": 1400
        },
        "effects": {
          "temper": {
            "curiosity": 200
          },
          "theirs": {
            "affection": 500
          },
          "energy": 100,
          "news": "u-snow-cellar"
        }
      },
      {
        "id": "laugh",
        "label": "当作闲话听过",
        "past": "{me}把{other}说的当作闲话，没有放在心上。",
        "lean": {
          "caution": 1000
        },
        "effects": {
          "theirs": {
            "affection": -200
          }
        }
      },
      {
        "id": "wood",
        "label": "背一捆柴放到门边",
        "past": "{me}背了一捆柴放在雪下门边。",
        "lean": {
          "empathy": 1500
        },
        "effects": {
          "temper": {
            "empathy": 200
          },
          "renown": 20,
          "energy": 250
        },
        "echo": {
          "after": 24,
          "spread": 60,
          "text": "那年在雪里靠着柴火捱过来的人，托人给{me}带来一声谢。",
          "effects": {
            "renown": 30,
            "stress": -60
          }
        }
      }
    ]
  },
  {
    "id": "well-again-asked",
    "title": "问病的人",
    "body": "病好了，街坊见面都问一句，也有人打听这病是怎么得的。",
    "from": 144,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "recovered",
    "kind": "moment",
    "options": [
      {
        "id": "tell",
        "label": "细细讲给对方防着",
        "past": "{me}把得病前后的事细细讲给街坊听。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "temper": {
            "empathy": 150
          },
          "renown": 20,
          "stress": -60
        },
        "echo": {
          "after": 24,
          "spread": 36,
          "text": "有个街坊照着{me}说的早早留了心，提着一篮果子来道谢。",
          "effects": {
            "renown": 20,
            "stress": -60
          }
        }
      },
      {
        "id": "brief",
        "label": "只说好了，不多讲",
        "past": "有人问起病情，{me}只说已经好了。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "stress": 40
        }
      },
      {
        "id": "boast",
        "label": "拍着胸口说没什么",
        "past": "{me}拍着胸口对街坊说，那点病算不得什么。",
        "lean": {
          "ambition": 1000,
          "caution": -900
        },
        "effects": {
          "renown": 30,
          "energy": 150
        },
        "echo": {
          "after": 6,
          "spread": 18,
          "text": "{me}逞强干重活，当着众人眼前一黑坐到地上。",
          "effects": {
            "renown": -20,
            "hurt": 100
          }
        }
      }
    ]
  },
  {
    "id": "well-again-backlog",
    "title": "病后头一天",
    "body": "病总算过去了。推开门，日头晃眼，落下的事堆了一大堆。",
    "from": 144,
    "to": 9999,
    "every": 120,
    "cast": null,
    "on": "recovered",
    "kind": "moment",
    "options": [
      {
        "id": "catch",
        "label": "一件一件补回来",
        "past": "病好以后，{me}一口气把落下的事补了回来。",
        "lean": {
          "ambition": 900,
          "loyalty": 500
        },
        "effects": {
          "renown": 15,
          "energy": 250,
          "stress": 40
        }
      },
      {
        "id": "walk",
        "label": "什么也不管，出去走一天",
        "past": "病好那天，{me}撇下一堆事，出门走到天黑。",
        "lean": {
          "curiosity": 1200,
          "caution": -600
        },
        "effects": {
          "temper": {
            "curiosity": 150
          },
          "stress": -200
        },
        "echo": {
          "after": 12,
          "spread": 24,
          "text": "{me}病后那天认识的一条近路，后来在急事上省下半天脚程。",
          "effects": {
            "renown": 20,
            "stress": -40
          }
        }
      },
      {
        "id": "slow",
        "label": "从扎马步重新练起",
        "past": "病好以后，{me}从扎马步开始一点点把身子练回来。",
        "lean": {
          "caution": 1300
        },
        "effects": {
          "temper": {
            "caution": 150
          },
          "hurt": 40,
          "xp": {
            "skill": "taijutsu",
            "amount": 70
          }
        }
      }
    ]
  },
  {
    "id": "whetstone",
    "title": "磨刀石",
    "body": "旧磨刀石中间凹下去一块，是用了两代人的东西。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "kind": "stage",
    "options": [
      {
        "id": "grind",
        "label": "磨一整个下午",
        "past": "{me}磨了一下午刀，水换了好几回。",
        "lean": {
          "caution": 700
        },
        "effects": {
          "energy": 100,
          "stress": -120
        }
      },
      {
        "id": "replace",
        "label": "换一块新的",
        "past": "{me}换了一块新石，旧的垫了桌脚。",
        "lean": {
          "ambition": 700
        },
        "effects": {
          "coins": {
            "with": "town",
            "pay": 1
          },
          "stress": -30,
          "xp": {
            "skill": "best",
            "amount": 30
          }
        }
      },
      {
        "id": "lend",
        "label": "搬到门口任人使用",
        "past": "{me}把磨石搬到门口，谁都可以来用。",
        "lean": {
          "empathy": 1200
        },
        "effects": {
          "renown": 15
        },
        "echo": {
          "after": 36,
          "spread": 72,
          "text": "常来磨刀的人里，有人顺手教了{me}一个握法。",
          "effects": {
            "xp": {
              "skill": "best",
              "amount": 80
            }
          },
          "aside": true
        }
      }
    ]
  },
  {
    "id": "who-has-it",
    "title": "现在在谁手里",
    "body": "夜里忽然想起，那件送走的东西现在不知在谁手里。",
    "from": 192,
    "to": 9999,
    "every": 180,
    "cast": null,
    "on": "lost_gear",
    "kind": "moment",
    "options": [
      {
        "id": "visit",
        "label": "顺路去看看",
        "past": "{me}绕路去看了一眼，见东西被擦得很亮。",
        "lean": {
          "empathy": 900,
          "curiosity": 600
        },
        "effects": {
          "energy": 100,
          "stress": -100
        }
      },
      {
        "id": "let",
        "label": "给出去的就不问",
        "past": "{me}翻了个身，睡了。",
        "lean": {
          "caution": 700
        },
        "effects": {
          "temper": {
            "caution": 100
          },
          "stress": -30
        }
      },
      {
        "id": "tally",
        "label": "把账记清楚",
        "past": "{me}点起灯，把进出的东西记了一笔。",
        "lean": {
          "caution": 1200
        },
        "effects": {
          "stress": 30
        },
        "echo": {
          "after": 36,
          "spread": 60,
          "text": "{me}翻旧账时，发现当年记下的那一笔还帮上了忙。",
          "effects": {
            "coins": {
              "with": "town",
              "pay": -2
            }
          },
          "aside": true
        }
      }
    ]
  },
  {
    "id": "yield-seat",
    "title": "让位以后的那个人",
    "body": "你赢了。{other}收拾东西时把一只旧茶盏忘在案上。",
    "from": 192,
    "to": 9999,
    "every": null,
    "cast": null,
    "on": "challenge_won",
    "kind": "moment",
    "options": [
      {
        "id": "send",
        "label": "亲自送过去",
        "past": "{me}捧着茶盏上{other}门上，坐了一会儿。",
        "lean": {
          "empathy": 1300
        },
        "effects": {
          "theirs": {
            "rivalry": -1500,
            "trust": 600
          },
          "energy": 100
        },
        "echo": {
          "after": 36,
          "spread": 72,
          "text": "遇到难事时，{other}递来一张字条，写着从前是怎么办的。",
          "effects": {
            "renown": 20
          },
          "alone": {
            "text": "{me}看着那只旧茶盏，想起从前的主人。",
            "effects": {
              "stress": 50
            }
          }
        }
      },
      {
        "id": "use",
        "label": "留下自己用",
        "past": "{me}拿那只茶盏喝了茶。",
        "lean": {
          "ambition": 1200
        },
        "effects": {
          "renown": 10,
          "theirs": {
            "rivalry": 800
          }
        }
      },
      {
        "id": "store",
        "label": "收进柜子",
        "past": "{me}把茶盏包好收进了柜子。",
        "lean": {
          "caution": 900
        },
        "effects": {
          "stress": -20
        }
      }
    ]
  }
];
