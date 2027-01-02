# Changelog

## 决策观察，引擎 1.104.0

- 设置里新增「开启决策观察」开发开关，默认关闭。打开后，情报页多出「诊断」页签，可挑一位人物，查看每次决定的目标、手头步骤、下次复查、候选行动与分数、不可用原因、实际选择和线索依据，以及真正发生过的随机抽取。
- 记录只在原决策和成功提交时收集，不重算、不抽取、不写世界、存档、事件或导出包；每位被观察人物最近保留三十二次。切换分支、换人、清除、重开、回退或导入都会清空旧记录。
- 旧存档照常打开。

## 当面转告，引擎 1.103.0

- 在情报页的「所知」里，可以把你记下的医师去向当面说给同在一地、都在场的人。只说自己知道的，地点照你记下的原样说，对方按自己的消息取舍。
- 转告的把握是原消息的八折，不是亲眼所见；已说过的同一版本不重复记录，也不刷新你听说的月份。
- 原消息换版、淡去或人去世后，转告回执随之清理。旧存档照常打开。

## 使节与和谈，引擎 1.102.0

- 交战两国可以议和：赔款、割地、称附庸、交还俘虏、停战若干年。见 [和谈](docs/PEACE.md)。
- 本国可能派你出使或护送使节，途中可能遇袭；当某影时由你开条件，或答复对方的条件。
- 撕毁和约或盟约会失人心、伤名声，各国几年内都记着。和约期内脱离宗主也算毁约。
- 和议或差事递来时，时间会停下来等你答复。
- 旧存档保留已有的寻医计划，普通休战照旧。

## 跨月寻医，引擎 1.101.0

- 伤者会记住找过的医师、地点和消息来源。扑空后再听同一人提起旧事，不会为此来回奔走。听到新去处、另有消息来源或后来亲眼见到，才会重新考虑。
- 在途收到消息会先走完当前行程。差事、紧急休息和名医召诊仍按原来的次序处理。身边的医师被俘或已在路上，不再耽误伤者外出求医。
- 同一开发线的旧档可直接打开。已有行程照旧，从下一次决策开始记录寻医计划。

## 八个系统配故事（引擎），引擎 1.100.0

- 人生事件与连环故事多了八个系统的条件：通灵契、仙人、瞳术、专长路线、名刀、潜入、双面间谍、人柱力、长期项目、暗部、根、地下组织与头目。见 [八个系统配故事](docs/SYSTEM_STORIES.md)。
- 人生事件多了二十九个时机，以及只给内置内容用的九种系统后果：交情、视力、熟练度、暴露度、疑心、驯服度、项目进度、暴露值和公账。
- 受控角色被抽走尾兽后会活下来，只是失去尾兽；旁人照旧死去。
- 旧存档照常打开，不补发过去时机的人生事件。

## 长期项目，引擎 1.99.0

- 新增“项目”页，在“自己”一类下：十八个长期项目，分闭关修炼、远游探险、经营培育。
- 安排一次跑半年到三年，中途遇事停下来问你，做完有收获；闭关和远游占着人，经营在后台。见 [长期项目](docs/PROJECTS.md)。
- 旧存档照常打开。

## 情报与潜入，引擎 1.98.0

- 分步潜入别国镇子：混入、取信、下手、撤离，带暴露度；败露了打、逃或束手。可以偷情报或烧粮仓，潜入合约也走这四步。
- 各国互派间谍；结界和感知能发现，本国人可以查探后拿下或上报。拿住的间谍关押、交换、赎回或处死。
- 玩家可能被策反当双面间谍，可以递情报、收手或反水。见 [情报与潜入](docs/ESPIONAGE.md)。
- 旧存档照常打开。

## 忍者流派与名刀众，引擎 1.97.0

- 三条专长路线：傀儡师、封印结界师、感知忍者。拜师入门，按熟练度升层，一人主修一条。见 [专长路线](docs/WAYS.md)。
- 傀儡师放傀儡代打；封印师布结界守村、锁尾兽、封禁术；感知忍者识破伏击、追踪叛忍。
- 名刀众：一个大国的七席刀手。考选入席，叛逃带刀，打赢持刀者可夺刀，会残缺、解散，也能重开。见 [名刀众](docs/BLADES.md)。
- 旧存档照常打开，补上传人和名刀众。

## 瞳术与秘传忍术，引擎 1.96.0

- 三种瞳术各归一族，在生死关头或至亲过世时开眼，打得多了进阶；每双开了的眼另有独有能力，当世不重复。见 [瞳术](docs/EYES.md)。
- 用能力伤眼，第三阶折寿且极少有人能到；血继移植现在也能换眼。
- 秘传忍术限本族：嫁娶或收养进门要族长点头，也可以偷卷轴，败露了会被追究。见 [秘传](docs/SECRETS.md)。
- 旧存档照常打开，三族补上瞳术。

## 通灵兽与仙术，引擎 1.95.0

- 通灵兽十族：请契主引荐，或到圣地自己寻访，一人只结一族。见 [通灵兽与仙术](docs/SUMMONS.md)。
- 真打时花一回合叫出来，独立参战，会受伤，也会战死换后辈。
- 其中三族传仙术：圣地修行四个月，战斗中蓄力进入仙人模式。当世仙人至多三个。
- 旧存档照常打开，各族补上传人。

## 节庆，引擎 1.94.0

- 各地每年 1 月过新年、8 月过慰灵祭；五大国另各有一个本国节庆。见 [节庆](docs/FESTIVALS.md)。
- 过节的当月可以做一件事：陪家人、和队友同游、比武、摆摊、祭奠故人或看热闹。
- 打仗时停办，缺粮或闹疫病时从简。
- 旧存档照常打开。

## 族库借贷，引擎 1.93.0

- 族库能借钱了：族人可向本家族库借，族长或长老会点头；你当族长时由你批。
- 族库可向交好的家族借，也能借给别家和本村村库；赖账伤交情和名声。见 [族中地位](docs/CLAN.md)。
- 旧存档照常打开。

## 国亡与叛逃的收尾，引擎 1.92.0

- 国家没了，当地的叛忍榜、暗部和根当场散掉，不再等到下个月。此前这段时间里下命令会出错。
- 叛逃、换国籍或所在地分出去自立时，当场离开原来的暗部和根。
- 旧存档照常打开。

## 血继与五大国的故事，引擎 1.91.0

- 新增七个连环故事：血继两个（未觉醒、已觉醒各一），五大国每国一个。
- 故事和模组的条件多了两种：身负血继、身在或属于某国。
- 旧存档照常打开；两国版图上不会出现国家故事。

## 延寿禁术，引擎 1.90.0

- 多了三门延寿禁术：枯荣术（耗功力换寿）、移寿术（夺人年月）、替命术（把绝症过给别人）。见 [禁术](docs/KINJUTSU.md)。
- 旧存档照常打开。

## 排行榜第三期：家族榜与忍村榜，引擎 1.89.0

- 榜单页多了势力榜，每年结榜时给族库和国库发赏钱，前三名进项更多。
- 树大招风：榜首会被别家记恨、被别国盯上、被第二名挖人。见 [排行榜](docs/RANKINGS.md)。
- 旧存档照常打开，下一次结榜时出现新榜。

## 医疗第四期：伤病大事，引擎 1.88.0

- 血继可以移植：找能主刀的医师，取同地遗体或扣着的俘虏的眼。成算低，成了要过一年排异，原主的族人记仇，还有猎眼人。
- 多了不治之症；垂危时可以寻访顶级医师和神医根治，旁人也会去。见 [医术](docs/MEDICINE.md)。
- 旧存档照常打开。

## 地形与天时，引擎 1.87.0

- 在哪里打、什么天气，会改变哪些招占便宜：地形随省份，天时随季节、地点和月份。打斗页和打斗画面写明眼下的情形，战报记下天气。见 [亲自指挥](docs/DUEL.md)。
- 只影响受控角色在场的打斗。旧存档照常读取。

## 排行榜第二期：挑战，引擎 1.86.0

- 榜单页可以向排在前面几位的人挑战：切磋、比救治、比打造，赢了在榜上加分。
- 旁人也会为名次互相较劲，偶尔找上门来。见 [排行榜](docs/RANKINGS.md)。
- 旧存档照常打开。

## 禁术第三期，引擎 1.85.0

- 尸傀术让死去不久的人重新站起来随你打斗，越用越朽。
- 唤魂术凭遗物和一条人命唤回死者：问话、传一招或代打一场。亲友知道了结仇。见 [禁术](docs/KINJUTSU.md)。

## 村子人口涨落，引擎 1.84.0

- 每个村子的人口每季按粮食、战争、疫病涨落，地图上看得到增减和缘由。
- 人多则村库物产和国家兵力高，吃的粮也多。见 [人口](docs/POPULATION.md)。

## 改了什么，引擎 1.83.0

- 打斗页可以花钱打探一个人的底细：探到了能看到对方的属性和会的招，对阵时起手征兆看得更准，出手也更准。交手中见识过的招也会记下。
- 要名师才教得会、又没在人前使过的招是底牌：头一次亮出来对方拆不了，命中和伤害都更高，对方亮底牌时你认不出是什么招。亮过一次就不再是底牌。
- 只影响受控角色在场的打斗。旧存档照常读取。

## 药与毒，引擎 1.82.0

- 新增四种药材：疗伤草、解毒藤、退热花、断肠草，各地出产不同，可以买卖、去采，主事能开药园。
- 重伤重病、热病和中毒要有对应药材才治得了；小伤小病缺药照治，只是诊金贵一层。
- 学了医术的可以配伤药、解毒丸、退热散、毒药和奇毒，自己用、给人用、下毒或卖掉。
- 奇毒六个月内找不到会抽毒术的医师解就会送命。见 [医疗忍者与伤病](docs/MEDICINE.md)。

## 地下组织第三期：猎尾兽，引擎 1.81.0

- 求财或野心大的组织会盯上野外尾兽：野心大的封给自己人做人柱力，其余卖给出价最高的国家。队里没人会锁灵印时公账出钱从黑市弄残卷。
- 受控角色当头目可以带人猎兽、决定卖掉还是封给谁；当手下可以随队；当某影时组织会先来开价。正在猎兽的组织更招清剿，也能提前打上门。见 [地下组织](docs/UNDERGROUND.md)。

## 小国玩法，引擎 1.80.0

- 五大国版图上分大国和小国：镇子到三处算大国，只剩一处算小国。
- 大国可以招邻近的小国为附庸，小国也可以称臣求庇护。附庸纳贡、不能自行宣战和结盟，挨打时宗主出兵。满五年可以并吞。
- 仗打到夹在中间的小国地界上，会踏坏庄稼。大国可以借附庸的道远征。
- 苇桥、荻关、药泉三处中立地各有专长：市集、过关税、汤泉。

## 架会找上门，引擎 1.79.0

- 结了仇的人同在一地可能半路伏击；办着差事可能撞上叛忍或别国忍者；出了点名气会有人慕名来请切磋。
- 打赢强敌涨名声，欺负弱的、真刀输了掉名声；有时能从对手身上悟到一招。
- 每月只打一场的限制取消。主动动手一次费 100 体力，重伤时不能动手；同一个对手每月只有头一场长本事。见 [亲自指挥](docs/DUEL.md)。

## 禁术第二期，引擎 1.78.0

- 夺元术拿一条人命换寿命和查克拉；血祭阵拿三条人命蓄起一击。对象是俘虏、镇民或自己人。
- 用禁术被撞见、告发或从尸身查出来，就成叛忍挂悬赏，死者亲友结仇。解禁的术不算罪。见 [禁术](docs/KINJUTSU.md)。

## 亲自指挥与见招拆招，引擎 1.77.0

- 自己参加的打斗可以逐回合指挥，每场开打前可改成照章法打。
- 对手先露起手征兆，看得准不准靠专注和历练；闪避、格挡、抢攻、对冲、佯攻各克一类来招。
- 有同伴时可以下方针：集火、掩护我、撤退。
- 新的对峙画面。打到一半关掉游戏，回来接着打。见 [亲自指挥](docs/DUEL.md)。

## 五大国的招牌，引擎 1.76.0

- 五大国各有招牌：一种血继、一招秘术、一样特产和一项制度。风见砂与风信驿，霜岭霜与雪藏粮窖，炎阳霆与百炉坊，岩垣熔与石城法，鸣雷霖与雷台演武。
- 血继开局传给国都那一族；秘术、特产和制度认国都，打下别国国都就一并拿到。见 [版图](docs/FIVE_NATIONS.md)。
- 天下页和开始新世界页列出招牌。两国的旧世界没有变化。

## 根，引擎 1.75.0

- 每国可能暗中结起一个根。失意的上忍能自己拉起，别人的根也会来招你。
- 入伙、回绝或告发；首领能招人、暗杀、发动政变，或除掉某影后靠推举上位。败露全员通缉。
- 当某影时能让暗部查根。见 [根](docs/ROOT.md)。

## 五大国与三小国，引擎 1.74.0

- 新开的世界有五个大国和三个小国：风见、霜岭之外，添了炎阳、岩垣、鸣雷和苇桥、荻关、药泉，连同十二个省、十二个镇子和六个家族。见 [版图](docs/FIVE_NATIONS.md)。
- 开始新世界时可以挑出生国，也可以随机。开局那一页能按国家找人和父母。
- 地图变大，窄屏上左右滑动查看。
- 大国各封一头尾兽，世界里最多十二国。
- 旧存档和总转换模组还是原来的版图。

## 家族系统（三）立家、结盟与族战，引擎 1.73.0

- 没有家族的人可以自立门户，定家传、收人，和老家族走同一套规则。
- 两族可以结盟，也可以开族战，盟家出人相助。见 [族中地位](docs/CLAN.md)。
- 旧存档照常打开。

## 地下组织第二期：入伙、自立与官府，引擎 1.72.0

- 受控角色可以入伙：首页有任务簿，头目偶尔下命令，推掉三次逐出，每月分账。可以退伙，或向头目动手夺位。
- 可以自立组织当头目：招人、逐人、定宗旨、分账比例和老巢、派手下办事。
- 可以打上别的组织的门，或向官府告发。
- 各国某影能清剿、暗中雇组织对付别国的人、或收钱放任；暗中雇人败露要丢名声，两国结怨。见 [地下组织](docs/UNDERGROUND.md)。

## 三档规模，引擎 1.71.0

- 开始新世界时选规模：小、中、大三档，在世最多 200、400、800 人，开局约 140、280、560 人。多出来的是按国家轮着分的人家。
- 成家、添丁和新人冒头的速度随规模走。旧存档按小档算，不凭空加人，靠生育和新人慢慢长。见 [规模](docs/SCALE.md)。

## 排行榜第一期，引擎 1.70.0

- 新页面“榜单”：综合实力、忍术、体术、幻术、医术、工艺、财富七张榜，分天下前十和本国前十。
- 每年结榜，前十按名次得赏钱。合约酬金、诊金、打造工钱、自荐主事和借钱利息按上榜领域给好处。见 [排行榜](docs/RANKINGS.md)。
- 旧存档照常打开，下一次逢年结榜时出现。

## 医院与医疗班，引擎 1.69.0

- 各国国都开局有一所公立医院，主事能办院、聘医师，某影定拨款。名医可以自己开医馆，家族多了一种产业「医馆」。
- 在院医师每月多看一个病人，同院的跟同事学医术。小队可以带医忍；打仗时各院派医疗班，会医术的受控角色可以应征随军行医。见 [医疗](docs/MEDICINE.md)。

## 地下组织与黑市，引擎 1.68.0

- 叛忍和浪人会结成小组织。目标随头目的性子：求财、记仇或争地盘，做大靠打赢或出钱吞并。
- 组织抢劫、绑架，作案被认出的人上悬赏簿。找上受控角色时可以应战或避开。
- 固定三个黑市城镇：销赃、买走私材料、打听行踪、买禁术卷轴、下暗杀和绑架单。见 [地下组织](docs/UNDERGROUND.md)。

## 机关、傀儡与封印卷轴，引擎 1.67.0

- 新成品六样：绊索阵、爆炸阵（机关），攻击傀儡、护身傀儡（占兵器栏，傀儡熟练单独练），结界卷、封术卷。铺子里不卖，要自己打或请匠人打。
- 手艺分四门各练各的：兵器护具、机关、傀儡、卷轴。爆炸阵和封术卷要本门匠人以上，外加一份本门稀有材料。见 [匠阶与做法](docs/CRAFT.md)。
- 旧存档照常打开，傀儡熟练从零算起。

## 禁术第一期，引擎 1.66.0

- 本国国都有封印书库：求某影准许或潜进去，读通禁卷后照卷轴学；也可以拜会的人私传。
- 燃命术折寿换力量；同归印倒下时引爆，带走对手。修炼和动用可能反噬，重的落下绝症。
- 各村默认全禁，某影可以解禁。见 [禁术](docs/KINJUTSU.md)。

## 浮动物价，引擎 1.65.0

- 粮食、材料、装备忍具、打造料钱和工钱、诊金、合约酬金、委托抽成、赎金和生活费随当地供需和战事涨跌。
- 地图页能看到各地行情。见 [物价](docs/PRICES.md)。

## 暗部，引擎 1.64.0

- 每国某影有一支面具部队。中忍可以报名考核，上忍可能受邀。
- 接密令或从密令簿里挑：暗杀、追捕叛忍、护卫、刺探。身份保密，暴露值满了就公开。
- 当某影时可以招人、任命队长、亲自派任务。见 [暗部](docs/ANBU.md)。

## 稀有材料的新来源，引擎 1.63.0

- 族长能在本国控制的产地开矿场、林场，每季添货，货款归族库。
- 在产地办成合约，有时另得一份当地的稀有材料。见 [供需](docs/SUPPLY.md)。

## 匠阶、工坊与秘传，引擎 1.62.0

- 匠人分学徒、匠人、名匠、宗匠，看手艺经验和打成件数；宗匠全世界至多三位。
- 开工和下单能选锋利、轻便或结实，各有得失。名匠用一份玄铁可做精品。
- 匠人以上可以开工坊收徒，人数不限；帮手多了工期缩短，铺子接活更多，工钱向村库交税。旁人匠人也开坊、拜师、接班。
- 名匠能用稀有材料创秘传，只传徒弟和孩子，没传下去就失传。见 [匠阶与做法](docs/CRAFT.md)。

## 寿命与衰老，引擎 1.61.0

- 每个人有自己的寿元，人物页直接显示预计寿命和增减的来历。
- 重伤、旧伤、剧毒、重病、禁术折寿；医治补回一些，四十岁后休息和珍贵药材补方能添寿。
- 快到寿终时生命、能量和查克拉上限逐渐下降。旧存档在世的人至少还有六年好活。见 [寿命](docs/LIFESPAN.md)。

## 医生生涯，引擎 1.60.0

- 外科、解毒、经络、疫病四科医术，每科三层。入门照医书研习或拜师，往后靠看过的病例悟出；嫡传弟子能得师父的医术。
- 治好病人长医名。医名高了诊金和人情更重，大人物专程上门求医；重症或大人物治坏了掉医名、家属记恨。见 [医疗](docs/MEDICINE.md)。

## 稀有材料与供需，引擎 1.59.0

- 玄铁、火硝、灵木、寒玉各有产地，按季出货，商队运往缺货处，路上可能被劫。存货少、打仗、禁运时涨价。
- 可以买卖囤货、亲自去产地采；主事能扩矿场，某影能禁运。打名器要用一份玄铁。
- 镇库缺普通材料不再开不了工，只是多花钱、多一个月。旧存档打开后各产地先有 3 份。见 [供需](docs/SUPPLY.md)。

## 家族系统（二）族库与产业，引擎 1.58.0

- 每家有族库，可建药田、锻造坊、道场、商队，每季进账纳税。
- 族库发月例、供后辈修行、请医、配刀；族长定开支和人手，长老可以提议。
- 四大家族有了好恶：抢生意、联姻、接济、使绊子。见 [族中地位](docs/CLAN.md)。
- 旧存档照常打开。

## 借贷与缺钱，引擎 1.57.0

- 村库、国库和个人能向大名、商人、别国或富人借钱。利率看债主、战事、旧账和对方手头松紧，可以欠人情、联姻或押地换低息。
- 旁人管的库缺钱时自己去借。赖账丢名声和合法性，押的地会被收走，野心大的债主国会开战。
- 库房连着欠账会一级级恶化：停营造、忍者生怨、机构衰败，最后出走或自立。阵亡忍者的家人领抚恤。

## 家族系统（一）族中地位，引擎 1.56.0

- 族人、骨干、长老、族长四级。做合约、带本族后辈记族功。
- 每族三席长老：有空位就推举，骨干也能挑战在任长老。
- 族长换代时继承人先接任，有人要争就由长老会推举；失了人心的族长会被逼位。
- 没有家族的人可以投靠做客卿。旧存档保留现任族长，长老自动补齐。见 [族中地位](docs/CLAN.md)。
- 旧存档照常打开。

## 村库与国库，引擎 1.55.0

- 每国有了国库和税率。村里按季收委托抽成、物产和居民税，发忍者俸禄、付机构维护，余钱上缴国库。
- 某影能定轻税、常税或重税。重税进账多，居民压力大。
- 悬赏、军功赏钱和雇佣兵改由国库出钱。钱的总数不再固定。
- 旧存档打开后各国库先有 40 钱。见 [村库与国库](docs/TREASURY.md)。

## 忍者人才培养（二）师徒与孩子，引擎 1.54.0

- 可以给孩子、队员和弟子定培养方向，花一个月陪练。
- 收一名嫡传弟子传衣钵；师父去世后弟子承其心得与招式，受控角色可以接着扮演弟子。
- 突破时刻：按弟子的性情选对回应，可能让天赋升一档。见 [培养](docs/MENTOR.md)。


## 忍者人才培养（一）忍校，引擎 1.53.0

- 各国国都开局有忍校，主事可以在别处建。本地孩子 6 岁起都能上，老师决定教什么，主事定主修，孩子按天赋各有侧重。
- 12 岁毕业成下忍，由本地中忍、上忍带进小队。受控角色可以应聘任教。
- 某影定拨款档位，以及平时或备战。见 [忍校](docs/SCHOOL.md)。

## 尾兽与人柱力，引擎 1.52.0

- 世上有九头尾兽，一尾到九尾。开局两国各封着两头，另外五头在野外出没。旧存档打开后也会有，受控角色不会突然变成人柱力。
- 结伴打赢野外尾兽，队里有会锁灵印的人，就能把它封进选定的人体内；打输会重伤甚至丧命。
- 人柱力真打时打得重、挨得轻，驯得越深越强；驯服不深时重伤或压力过大可能暴走，伤到身边的人。
- 擒住别国的人柱力可以抽出尾兽封给别人，原宿主死亡。别国看守手里的人柱力也可能被这样处置。
- 某影会派人收服野外尾兽，可能问到受控角色头上；也可以主动请缨，极少数人生来就是人柱力。见 [尾兽与人柱力](docs/TAILED.md)。

## 各国怎样对待外来人，引擎 1.51.0

- 每国多一条对外来人的规矩：开门迎客、收税放行或闭门排外，影响合约、酬金、拜师、入籍和收留叛忍。交战国的人再严一档。
- 天下和地图页写明当地怎么待你。某影能改，主事能进言。
- 旧存档按国都地形补上这一条。见 [各国的规矩](docs/CUSTOMS.md)。

## 用毒和救敌由自己定，引擎 1.50.0

- 受控角色用不用毒在临阵章法里选，默认不用。
- 章法里多了“救治倒地对手”：打赢后由自己或同伴里的医师治伤，对方记人情。

## 医疗忍者与伤病（二），引擎 1.49.0

- 会医术又心硬的对手真打时可能下毒；中毒只伤不致死，可请医师解，拖几个月也会好。
- 同队有医师时倒下的人更容易抬回；打完医师给重伤者急救，仁厚的也救对面。
- 热病时治好病人长名声。

## 医疗忍者与伤病（一），引擎 1.48.0

- 重伤好全时可能落下旧伤，长久扣一点本事；要二级医师且查克拉控制够才治得好。
- 求医要付诊金；家人不收，危重的付不起也照救。电脑医师不治仇人和交战国的人，仁厚的例外。
- 自己的人物页写明有什么伤病、碍着什么、附近谁能治、要多少钱；行医的可以开诊。见 [医疗](docs/MEDICINE.md)。

## 叛忍与悬赏，引擎 1.47.0

- 忍者可能因恶名、与某影结怨或自己叛逃上榜；悬赏簿按忍者等级和名声定价，谁打赢谁领，擒住交人领全额，格杀领七成。见 [叛忍与悬赏](docs/ROGUE.md)。
- 受控角色可以叛逃、做黑活、隐匿、投靠别国、交赎罪金、结伙，也可以去拿榜上的人或放走对方。
- 名声快到通缉线会先提醒，过六个月仍不挽回才发榜。
- 叛忍不被征召，也不能任职、应考、入小队或接本国的合约。

## 人物归属，引擎 1.46.0

- 每个人物有归属的国家：开局按所在省，出生随父母，地方分离或国家消亡时跟着变。见 [归属](docs/NATIONALITY.md)。
- 在别国连住五年改属当地；受控角色也可以直接入籍。
- 旧存档按所在省补上归属。

## 中忍考试门槛与国内考试，引擎 1.45.0

- 考试升中忍的实力门槛降到 1200，仍要赢一场擂台。
- 只有一国凑得出考生时，够 4 人就办国内考试，不加名声。

## 各国的规矩，引擎 1.44.0

- 每个国家按国都地形有两条自己的规矩：怎样推举某影、怎样待俘虏、合约怎样付酬，各有一长一短。见 [各国的规矩](docs/CUSTOMS.md)。
- 打输丢地、连年太平、阵上死伤太惨、分离与乱世换君会让规矩改变。
- 当上某影可以改本国的规矩，当主事可以联名进言；改之前写明会得罪谁。
- 旧存档按国都地形补上规矩。

## 中忍考试，引擎 1.43.0

- 两年一届，各国轮流承办；下忍按小队参加，三个月过笔试、野外、擂台三关，全程切磋，不出人命。
- 受控角色可以报名应考、藏招或亮招、保队友或抢名额；当队长决定派不派队，在承办国当考官定宽严。
- 擂台赢过一场且实力够的下忍当场升中忍，原有按实绩和实力晋升不变。
- 亮过招的人，之后旁人对其本事估得准。

## 小队与师徒，引擎 1.42.0

- 中忍带两名、上忍带三名下忍组成小队，受控角色可以收徒，也可以在年少时拜入别人门下。
- 队员跟着队长赶路，一起合练，护送、巡逻、追捕时同去分酬金、记实绩；队内授课免费，决斗时互相帮忙。
- 升中忍即出师；满二十岁、反目、两国开战或分开太久会离队。
- 护送和巡逻遇险时，队长可以选择先撤护住队员。

## 血继合成属性，引擎 1.41.0

- 五种合成属性：霜（水风）、熔（火土）、霖（雷水）、霆（火雷）、砂（风土），各两招（A、S 级）。
- 血继藏在血里，开局两个家族各有一支带着，可传给子女，也可能断绝。
- 带血继、两种属性齐备、练忍术到一定火候的人可能觉醒；自己和子女会先察觉征兆。
- 旧存档按种子给两个家族补上血继。

## 主动动手也能雇帮手，引擎 1.40.0

- 真刀真枪动手时，不愿白帮忙的人可以花 6 钱雇来，至多两人。
- 交锋页和应战时写出工钱，以及按你估计己方分量占几成。
- 旧存档照常打开。

## 决斗和开战先掂量强弱，引擎 1.39.0

- 想找人决斗的会先估对方的分量。不熟的只能看忍者等级、名声和办过的事，可能看走眼。
- 打不过就找帮手：先叫师徒、同族、组合忍术搭档和好友，不够再花钱雇，每边最多三人；对方也一样叫人。还是打不过就避开。
- 心狠又结仇的人打不过时可能暗杀。目标叫不了帮手，事情败露会名声扫地。
- 有人找受控角色决斗，或请受控角色助阵时，先停下来问。
- 首领开战前比两国兵力，不够就请盟国助阵或雇人，再不够就不打；野心极大的照打。
- 旧存档照常打开。

## 修正：风物志「到过的省份」

- 行程半途而废时停过的省份，下次起程以后不再从「到过」里消失。以前已经记下的旧行程不受影响。

## 途中见闻，引擎 1.38.0

- 赶路时偶尔遇到同路的人、岔路和路上的难处，当场拿主意。见 [途中见闻](docs/ROAD.md)。
- 绕路会晚到一个月，合约会因此逾期时提醒。

## 内容：装备、战事与某影的故事

- 多了 35 件用到它们的人生事件，例如被夺走的兵器，几年后在别人身上又看见。

## 匠人打造装备，引擎 1.37.0

- 有手艺的人可以自己打造兵器、护具和忍具，也可以请匠人定做；有人会上门请受控角色打。
- 旁人添置装备时，当地有匠人就从匠人那里买。
- 极少数兵器和护具成为名器，记着打造者，可以起名，能继承、赠送和缴获。

## 故事能接上装备、战事和某影，引擎 1.36.0

- 人生事件多了这些时机：得到或送走装备、兵器被夺、夺回东西、上阵归来、本国打赢打输或罢兵、自立、当上某影、挑战某影的成败、忍者晋升。
- 多了这些条件：装备、属性、组合队友、身为国主、忍者等级。队友可以在事件里出场。
- 旧存档照常打开。

## 内容：战争、兵器、属性与合练的故事

- 多了 40 件人生事件，写出征前夜、守城、归乡、战俘与战死者家里，兵器与交手前后，属性和各地的修行，搭档合练，建村与主事。
- 多了 6 篇风物志，以及打仗时的情景和短句。

## 界面：升忍者等级还差什么

- 自己的人物页写明离下一级忍者还差什么；争某影处写明挑战现任先要是上忍；当上主事时提示一次。

## 天赋与忍者等级，引擎 1.35.0

- 人有十二项天赋，从 F 到 SSS：七项技能天赋管学得快慢，力量、敏捷、专注、查克拉量和控制的天赋管能练到多高。子女大致随父母，练过一阵才看得出来。
- 忍者分下忍、中忍、上忍，按实力和实绩晋升。追捕、潜入的合约要中忍，争当某影要上忍。
- 招式除了技能经验，还要求力量、敏捷或专注。A、S 级忍术和幻术控制不够就使不出；控制超过要求会省查克拉。
- 旧存档照常打开，原来的资质换算成天赋。见 [天赋](docs/TALENT.md)。

## 钻研学问与兽契续约，引擎 1.34.0

- 受控角色不任学院职务也能自费钻研：发现没人懂的学问，或把已知的精研到更强。见 [制度与学问](docs/CIVICS.md#自费钻研)。
- 旁人研究学问慢了很多：20 年时约还有四分之一到三分之一无人知晓。
- 自己供奉的兽契到期自动续上，可以关掉。见 [契约与觉醒之路](docs/PACTS.md#有心追求的玩家)。
- 风物志：故去的人认得受控角色的那段关系不再丢掉。
- 旧存档照常打开。

## 界面：新手提示与名词解释

- 第一次碰上军令、缴获、俘虏、族议、装备、组合忍术这些东西时出一两句提示，一次一条，可以关掉，设置里能再看一遍。
- 近况和设置里有名词解释。手机「更多」按自己、天下、存取分组。界面上的「精力」统一写成「能量」。

## 界面：手机排版与长页面

- 手机上交锋页一人一块，对手和同伴的勾选框不用横着滑。
- 修行页可以跳到各段，招式清单、装备铺和职业资格默认收起；章法和缴获默认勾选也收起。里面有能做的事时标题上写着数目。
- 近况页先给能做的事；导航上写着有几件事等你决定；合约页空着时可以直接过月或看地图。

## 组合忍术，引擎 1.33.0

- 两三个人各出一招，信得过彼此就能合练成队。四招：合火雨、缚影重锤、双焰潮、三叠风。见 [组合忍术](docs/COMBOS.md)。
- 在章法里把“出手”的技法选成组合招即可施放，全队一回合一起出手，打强敌最管用。旁人也会结队使用。
- 旧存档照常打开。

## 成家快一些，引擎 1.32.1

- 和可以结伴、性情相投的人往来或练功，好感从 100 长到 175。
- 钱不够也能托人说媒，算欠媒人情：来人生分些，下一次要等两年。
- 自动试玩报告把赶路、教人受教的月份和空月分开记。

## 五种属性与各国底色，引擎 1.32.0

- 查克拉分火、风、雷、土、水五种属性，相克依次为火克风、风克雷、雷克土、土克水、水克火。每人天生一种，少数两种。
- 二十多招带属性的新忍术，从 D 级到 S 级。忍术伤害受地点、相克和是否本属性影响，在利于自身属性的地方修忍术更快。
- 每个国家按国都所在地形有自己的底色、忍者称呼和短句。见 [属性](docs/NATURES.md)。
- 旧存档照常打开，人物按固定规则补上属性。

## 武器与装备，引擎 1.31.0

- 短刀、长枪、弓，四件护具和三种忍具；四项兵器熟练度与四族家传招式。见 [武器与装备](docs/EQUIPMENT.md)。
- 真打赢了可以缴获装备、钱和名器，对方会记仇，也可能来寻仇。
- 旧存档照常打开，成年的习武之人按本领配上装备。

## 战役、战术与军令，引擎 1.30.0

- 战争分三层：每月一场战役，战役里几场战斗，由有名有姓的人对打。两边各挑速攻、固守、围困、袭扰或撤退，战斗里有对阵、围攻、伏击、固守四种阵法。见 [战争](docs/WAR.md)。
- 胜负看战意，不再以净胜三场收场。阵上可能负伤、被杀、被俘，罢兵时俘虏放还。
- 受控角色会接到军令：应征上阵、守城、护送难民或留下不去；当某影时定方略。
- 旧存档照常打开。

## 俘虏与追捕，引擎 1.29.0

- 修好：交手目的选「俘获对方」现在真能拿住人，追捕合约做得成了。
- 抓到人可以释放、索赎、劝降，或换学对方一招；自己被俘可以赎身或低头认输；亲友被扣可以出钱赎人。见 [俘虏与追捕](docs/CAPTIVITY.md)。
- 俘虏跟着看守走。旧存档照常打开。

## 掌权之路，引擎 1.28.0

- 本国主事够格时可以向现任某影挑战，评分高过就即位。
- 非国都的主事在本国人心不稳时可以带着这一地自立。
- 建村时库房缺的钱粮可以自己掏钱补上。见 [掌权之路](docs/RISE.md)。
- 旧存档照常打开。

## 从童年开局，引擎 1.27.0

- 开局可以从六岁过起：约半年一件童年事，选择影响性情与本领，十六岁行成年礼。见 [童年开局](docs/CHILDHOOD.md)。
- 未成年的主角只接差事，不探遗迹、不独自出远门；没了父母由亲属照看。
- 旧存档照常打开。

## 族议，引擎 1.26.0

- 本族有人要分家、归宗或争宗家时，受控角色会被问到：可以劝、担保、跟着走、站队或让位，各有后果。见 [分家](docs/BRANCHES.md#族议)。
- 人丁单薄的老支系可能自己归宗。
- 旧存档照常打开。

## 契约与觉醒，引擎 1.25.0

- 旁人不再占满觉醒名额：每条路在世的旁人最多一人，受控角色另有一个名额；旁人觉醒慢得多。
- 没有主事之权的受控角色也能立约，自己每月出 1 文供奉。立约前要连着供奉 3 个月，异兽才肯来找人。
- 受控角色的兽魂与禁知觉醒越守越近：守住条件的月份越多机会越大，断了慢慢回落，兽魂最长 5 年、禁知最长 10 年见分晓；禁卷认下读者和反噬各半。
- 可以在学院研读禁卷。秘境一页写明三条自带的路要什么、去哪找；编年史偶尔记下苗头。见 [契约与觉醒之路](docs/PACTS.md#有心追求的玩家)。
- 旧存档照常打开，已经觉醒的人保留力量。

## 玩家的钱够用，引擎 1.24.0

- 受控角色 30 钱以内的积蓄不再加开销，赶路时开销减半、被囚或身在灵界时不付，首页写明开销与工钱怎么算。见 [生计](docs/LIVELIHOOD.md)。
- 探遗迹有收获、赶走或猎杀异兽，当地镇子给赏钱；镇库不够时少给或不给。
- 分家从 30 钱降到 20 钱。
- 旧存档照常打开。

## 成家有路可走，引擎 1.23.0

- 除了往来，还能送礼、结伴练功；没有可相看的人时能托人说媒。见 [追求与说媒](docs/COURTSHIP.md)。
- 人物页和家族页写明离结为伴侣还差多少好感与信任。
- 旧存档照常打开。

## 争取当主事，引擎 1.22.0

- 主事不再只能等人去世或辞职：行政、名声和当地支持者够了可以自荐，高过现任就接任。旁人按同样的规则来争。见 [主事](docs/OFFICE.md)。
- 旧存档照常打开。

## 家族分家，引擎 1.20.0

- 大家族能分出支系：受控角色可以主动分家，人多的家族里旁人也会分出去。见 [分家](docs/BRANCHES.md)。
- 支系有家督、家业，名声够高时能入主宗家。

## 结盟与借道，引擎 1.19.0

- 受强国压着的两国会结盟：盟友被打时出粮出兵助守，也能借盟国的道远征。盟约会到期、作废或被撕毁。见 [盟约](docs/ALLIANCES.md)。
- 当上某影后可以提议结盟、撕毁盟约。

## 拜师，引擎 1.18.0

- B 级以上的招式不再练到门槛就会，要师父传授，或在修习中偶尔自悟。本族秘传照旧家传。见 [拜师](docs/TEACHERS.md)。
- 授课和求教都可以指名招式；会高级招式的人会主动传给信得过的人。
- 旧存档照常打开，已经会的招式保留。

## 闲着时有人找上门，引擎 1.17.0

- 各地不再因为镇库发完工钱就停发合约：门槛从 12 枚降到 4 枚。追捕和潜入仍要 12 枚。
- 主角闲着、当地没有接得下的事时，会有人找上门。空等满半年的那一次会让推进停下。见 [合约](docs/CONTRACTS.md#有人找上门)。
- 旧存档照常打开。

## 某影，引擎 1.16.0

- 一国之首称某影。位子空出来时推举，名声和本领够格的普通人也能当上，族长仍占优。见 [某影](docs/KAGE.md)。
- 某影在任到死，不再随族长更替。
- 旧存档照常打开，现任国主不变。

## 晚年交代后事，引擎 1.15.0

- 年满四十岁或重病时，可以指定继承人、立一条遗愿。见 [交代后事](docs/LEGACY.md)。
- 晚年授课只要一半时间，授课时可以指名传一招。
- 旧存档照常打开。

## 招式分级，引擎 1.14.0

- 招式分 D、C、B、A、S 五级。忍术和幻术控制不到级别要求时更费查克拉，也更难打中。见 [查克拉](docs/CHAKRA.md#招式分级)。

## 查克拉量与查克拉控制，引擎 1.13.0

- 每个人多了两项数值，能遗传，靠修习和实战长到天生的上限。见 [查克拉](docs/CHAKRA.md)。
- 忍术和幻术除能量外还要耗查克拉。
- 旧存档打开时自动补上。

## 契约与觉醒之路，引擎 1.12.0（2026-12-25）

- 契约与觉醒之路可以由内容和模组写成。新契约让供奉之地每月得一点好处，也给立约的人异力；新的路写明要凑齐什么、给什么、鼎盛多久。先有守夜约、不化雪两份样例。
- 每个新世界多一种契约、一条路，只抽在那里立得成、走得通的。各地主事用得着时会去立约，旁人凑齐了也会觉醒。
- 秘境一页写明每条路要什么、自己还差什么、觉醒后得什么，立约之前写明守约时的回报。
- 人生事件多了「立下契约」的时机，觉醒与立约都能说出是哪一种；条件与风物志能指名契约与觉醒之路。
- 旧存档照常打开，仍是自带的四种契约与三条路。
- 模组可以指名它依赖的模组里的东西，例如给别人的异兽写契约、差事和风物志。编辑器的下拉里也选得到。
- 装不上的模组用中文说明是第几项、哪个字段、错在哪里；不是 JSON 的说出第几行。
- 修正：模组新添的镇子，风物志里「去地图看」会定位到那里；依赖的模组自己还有依赖时，编辑器不再误报缺少依赖；同一个依赖装了几版的，挑合用的那版。

## 地方与家族，引擎 1.11.0（2026-12-25）

- 地方与家族可以由内容和模组写成。地方是地图上新的省，可以有镇子，归入旧国或自成一国；家族带着自己的血脉与秘传。先有苇洲、秃岭、苇原氏三份样例。
- 每个新世界多一两处地方，至多一个家族，彼此所需的一起来。界面只列这个世界有的，地图自动替新省找位置。
- 风物志、短句、差事、剧本、异兽与秘境，以及人生事件、故事和规则的条件，都能指名新添的省与家族。
- 模组编辑器能放进地方与家族，一次粘贴可以混着写几种。
- 手机上地图的国名不再压住省名。
- 旧存档照常打开，仍是自带的八省与四族。

## 主事能发布更多合约（2026-12-25）

- 主事和受托代理可以发布护送、寻人、调解、追捕与潜入。当地此刻有实情的才列出来，能挑是哪一桩、哪个人。
- 酬金不低于市价，期限够来回；同一个人、同一处地方，同时只有一份。

## 制度与学问，引擎 1.10.0（2026-12-25）

- 制度与学问可以由内容和模组写成。制度每月给当地粮食、材料、兵力、合法性，或让人恢复、安心、长本事；学问让某种机构多给一份，或开出新的制度。先有更楼、汤屋、引汤、焙土四份样例。
- 每个新世界抽几样，连同所需的一起，界面只列这个世界有的。各地主事用得着时会办，每个地方至多一种。
- 条件多了「同一省里有某种机构」，风物志、人生事件、故事、规则与剧本目标都能指名新添的制度与学问。
- 模组编辑器能放进制度与学问，一次粘贴的一组可以彼此指名。
- 办机构时说明里写出要先懂得哪项学问。
- 旧存档照常打开，仍是自带的六种制度与十二项学问。

## 旁人也会对付异兽（2026-12-25）

- 异兽追人时，同省有本领的人可能出面把它赶走，被它伤过的人会去寻仇。被救下的人记得这份情，也可能就是你。
- 你赶走正在追人的异兽，同样得名声，被追的人同样感激。传说生物一栏会提示何时能护住人。
- 赶走异兽的把握算上了最好的一门武艺。从前练多久都一样。
- 没能赶走异兽时，它下个月才追来。

## 说得出是哪一样，也给得出实在的东西，引擎 1.9.0（2026-12-25）

- 由招式、异兽与秘境引出的人生事件，文字里可以用 `{thing}` 说出当时是哪一样。一件事配得上全部招式，多年后的回响与后续也记得。
- 人生事件和连环故事的选项可以教会一招、给一件文物、说起一处遗迹的状况。给不出的时候不会遇到，中途被别人先得了会说明。
- 模组编辑器能选这三种后果，试一试里用真名字演示。
- 旧存档照常打开；以往的旧事没有记下是哪一样，读起来与从前相同。

## 由招式、异兽与秘境引出的事，引擎 1.8.0（2026-12-25）

- 人生事件、连环故事、规则和剧本目标的条件可以指名某一招、某只异兽、某处遗迹、灵界或文物；差事可以写成只在某只异兽出没的省发布。
- 人生事件多了九种时机：学会一招，赶走、杀死异兽，被异兽所伤，与异兽立约，探过遗迹，打开封印，从灵界出来，得到文物。可以指名是哪一个。
- 模组编辑器能选这些条件和时机，也列出模组自己添加的。
- 世界的格式没有变，旧存档照常打开。

## 指名新添的东西，主事发布差事（2026-12-25）

- 风物志与此时此地的短句可以指名由内容或模组新添的招式、异兽与秘境。这个世界里没有的，不会列出来让人白等。
- 主事可以发布此刻合适的差事，酬金不低于市价。
- `npm run content` 先查招式、异兽与秘境，再查提到它们的内容，可以同一批收进来。

## 招式、异兽与秘境，引擎 1.7.0（2026-12-25）

- 新的招式、传说生物和秘境可以用内容写成，在 `content/techniques/`、`content/creatures/`、`content/sites/`。
- 每个新世界抽两只异兽、两处秘境，各局不同。旧存档照常打开，能领会新招式。
- 模组和剧本包可以添加这三类，新权限是 `add-things`。编辑器里可以粘贴。
- 进入灵界的按钮写明由公中出材料还是自己出钱，以前一律写材料。
- 地图上一省有几处遗迹或几只异兽时，全部列出，以前只列第一处。

## 差事，引擎 1.6.0（2026-12-25）

- 新的合约可以用内容写成：修桥、采药、守仓，一件一个文件，在 `content/errands/`。旁人也会接，办成或办砸都写进编年史。
- 模组和剧本包可以添加自己的差事。旧存档照常打开。
- `npm run -s content:prompt -- errands 6` 取得写作说明，`npm run content:try -- errands` 看多久发布一次、办成几成。

## 委托缘由（2026-12-25）

- 每份合约下面有一两句话说明为什么要托人去办，写在 `content/jobs/`，用 `npm run -s content:prompt -- jobs 10` 取得写作说明。
- 模组和剧本包也可以写自己的委托缘由。
- 收图时，坏文件只略过那一张，太花的图会继续压缩，系统文件不再报错；图像服务只给出路径也能下载；两张图占同一个位置会指出来。
- 编辑器里修改故事、风物志或短句时换了编号，不再留下旧的那一个。
- 剧本包里同一处境的短句超过十六句时自动另起一组。
- 没有下载完整的 MP3 会提醒。

## 引擎 1.5.0（2026-12-25）

- 退隐的主角后来去世，生前结识的人仍算在风物志的见闻里。旧存档照常打开；升级之前已经退隐的人不补记。

## 素材的位置与工具（2026-12-25）

- 新的配图位置：封面、十二种时节与大事、职业、机构、剧本包，以及剧本包里的事件、故事和风物志。
- `npm run images -- list` 输出待画清单，`auto` 请图像模型画，`view` 写出验收页。
- 画风移到 `content/images/look.txt`，改它不用改代码。
- 模组和剧本包可以带自己的短句：人物说的话，和此时此地的情景。

## 声音文件与背景音乐（2026-12-25）

- `content/audio/` 可以放进外面做好的提示声和背景音乐，没有文件时与原来一样。用 `npm run audio -- add 文件夹` 收进来，见 `docs/SOUNDS.md`。
- 音乐随季节与处境更换，默认关闭；有音乐文件时，设置页才出现音乐的开关和音量。
- `npm run -s content:prompt -- audio` 输出给声音模型的说明。

## 模组里的连环故事（2026-12-25）

- 模组和剧本包可以带自己的连环故事，编辑器可以粘贴、检查和修改。见 `MODDING.md`。
- 模组和剧本包可以写自己的风物志，也可以换掉内置的条目。
- 故事、事件和风物志可以用 `content:add` 直接收进指定的剧本包。
- 连环故事有配图位置 `content/images/stories/`。
- 审稿说明与审稿页包括连环故事和短句；检查会提醒给配角起名、替玩家编过去的写法。
- 一个人记满 80 次选择后，用不着的旧事让出位置，不再从此遇不到人生事件。
- 当地没有人能接的合约，附近缺钱又够本领的人会赶来。护送不再大半白白过期。
- 修正：有人记着四十次以上的选择时，导出的存档无法再导入。
- 满 12 岁才能领职业资格。
- 换代之后，上一代结识的人仍算在风物志的见闻里。
- 修正五处界面差错：小传里后一句的主语、已消亡国家的消息、风物志跳回旧条目、粘贴事件时文字里带括号、手机菜单被提示盖住。
- 三百年的世界，每年推进约快两成。逝者不再参与每月的整理，结果不变。
- 已发布回响的 `alone` 文字记进锁文件，删去会被检查拦住。
- 编辑器打开时才载入，进入游戏少下载约三分之一。

## 连环故事（2026-12-25）

- 新增分好几步、有分支的故事，在「近况」页一步一步经历。先有三个，见 `docs/STORIES.md`。
- 故事全部写在 `content/stories/`，有检查、写作说明、收稿和试跑命令。
- 引擎版本升为 1.4.0。1.0.0 至 1.3.0 的世界可以继续使用。

## 短句（2026-12-25）

- 与人同在一处时，会听到对方说一句话；「近况」有一两句此时此地的情景。都随处境而变，写法见 `docs/LINES.md`。

## 风物志（2026-12-25）

- 新增「风物志」一页：条目分段，去过、做过、见过才读得到；先人知道的不会忘。写法见 `docs/LORE.md`。

## 旁人的选择、新手指引、生计与模组人生事件（2026-12-25；分支 `claude/charming-meitner-8ra0nb`）

- 旁人会主动找上你：求亲、结义、致谢、求助、问罪等十二件，见 `docs/LIFE_EVENTS.md`。
- 「近况」新增「头几步」，每页初次打开有一句说明；导航分组。可在设置里关闭。
- 定居点每季度从富余中发工钱，积蓄越多开销越大；压力停在与处境相称的高低，见 `docs/LIVELIHOOD.md`。D53 记录这项决定。
- 模组可以添加人生事件，编辑器新增一页，见 `MODDING.md`。
- 人生事件与反复出现的句子移到 `content/` 下的 JSON，配有检查、写作说明和试跑命令，见 `docs/CONTENT.md`。D54 记录这项决定。
- 模组编辑器可以写由时机引出的事件与后续事件，设条件和概率，试看、复制，以及粘贴整批 JSON。
- 修正：往事记满时存档可能再也推进不了；留给后人的往事，对方去世后仍会「找上门」；模组调高酬金后推进会出错；二百岁以上的年纪写错；已发布的「留给后人」文字可以被删掉而检查不报。
- 修正：由丧亲引出的后续事件会立刻作废；后续事件的概率不起作用；人生事件的条件引用没有定义的特征时仍能载入。
- 可以放进画好的图：人物画像、风景、事件插图、家族纹章、遗迹、生物、灵界、文物。命令给出每张图的提示词，并把画稿裁好压好。没有图时照旧。见 `docs/IMAGES.md`。
- 每个人都有自己的木偶像，由 `content/portraits/` 里的零件拼成：子女像父母，同族穿同一种衣纹，会长大、变老，受伤和觉醒看得出来。见 `docs/PORTRAITS.md`。
- 增加十二种提示声，全部当场合成，默认关闭，在设置里打开和试听。声音写在 `content/sounds/`，见 `docs/SOUNDS.md`。
- 游戏自带剧本包，新建世界时可以直接选，写在 `content/packs/`，见 `docs/PACKS.md`。先有两个：《赤沙的最后一口井》与《四方岁时》。
- 人生事件可以由更多时机引出（孩子出生、学成、得胜、脱险等），也可以附加条件与概率；没遇过的事优先。
- 引擎版本升为 1.3.0。1.0.0 至 1.2.0 的世界可以继续使用。

## 更多合约（2026-12-25；分支 `claude/charming-meitner-8ra0nb`）

- 新增护送、寻人、调解、追捕、潜入五种合约，见 `docs/CONTRACTS.md`。D52 记录这项决定。
- 接合约要看本领与名声，合约页写明门槛与把握。
- 引擎版本升为 1.2.0。1.0.0 与 1.1.0 的世界可以继续使用。

## 人物小传（2026-12-25；分支 `claude/charming-meitner-8ra0nb`）

- 人物资料新增「小传」，可以复制文字或保存成图片。主角去世后，「近况」页提示去读。
- 扮演过的先人，去世后仍能查看完整资料。

## 人生事件（2026-12-25；分支 `claude/charming-meitner-8ra0nb`）

- 新增十六件人生事件、回响、名声与「走过的岔路」，见 `docs/LIFE_EVENTS.md`。D51 记录这项决定。
- 名声影响授课、助战与主事人选。
- 引擎版本升为 1.1.0。1.0.0 的世界和导出文件可以继续使用。
- 修正：一国之主死去时王位立即空出。此前玩家在战斗中杀死国主，整场战斗会被判为无效。

## 重写整个游戏（2026-12-25；分支 `claude/rebuild-game`）

- 从零重写引擎、存档、模组和界面，覆盖 M0–M10 的设计。旧实现留在 `main`。
- 新增 `docs/REBUILD.md`，记录结构、与设计不同之处和原因。D50 记录这项决定。
- 不再包含旧版存档的迁移。
- CI 改为运行 `npm run check` 和浏览器冒烟；原先引用的证据清单脚本已随旧代码移除。

## 设计审计与 M9、M10 设计（2026-12-25；仅设计，未实现）

- 新增 `docs/DESIGN_AUDIT.md`、`docs/M9_DESIGN.md`、`docs/M9_TEST_PLAN.md`、`docs/M10_DESIGN.md`。
- `DECISIONS.md` 新增 D46–D49：D46 修订 D40，D47 修订 D37 与 D38，D48 落实 D28，D49 落实 D12、D14、D15、D16、D20、D21。`tools/check-docs.ts` 与 `tests/tools/docsInventory.test.ts` 的行数同步为 49。
- 顶层设计文档补充现状的逐步流程和阶段对照。
- 更正 M7、M8 设计中与代码不一致的条目，以及 README、ROADMAP、OPEN_QUESTIONS、DATA_SCHEMA、WORLD_GENERATION 的过时状态。

## M8 模块启动与设计记录（2026-12-22 HST；实现未开始，非验收）

- architect 设计卡 `t_c7372780`（基线 main `1ab1563`，M7 已合并 PR #8）新增 `docs/M8_DESIGN.md` 与 `docs/M8_TEST_PLAN.md`：M8 在未改动的 M0–M7 世界上增加历史起点（真实引擎前史封闭菜单 0/60/120/180/240 月，确定性派生前史命令 id，`origin` `historical:<N>`）、唯一新命令 `select_start_character`（起始月一次、1 条 `historical_start_selected`；`HISTORICAL_SELECTION_CLOSED`/`CHARACTER_UNAVAILABLE`）、同 `worldId` 新 `branchId` 的时间线分支与命名快照（分支 ≤4/世界、快照 ≤4/分支、每分支 3 份自动恢复 checkpoint、无 merge、恢复=新分支）、只读按需 Legends Mode 查询（6 类 200/50/200，不持久化，`historyGap` 披露）、本地分享（outer envelope v2，gzip 或明文 JSON，无网络/云/账号/同步）、导出压缩修复 M7 R3。明确不做：云端/远程归档、分支合并/rebase、多人、AI 散文与信仰/神话模拟、永生/高级灵界、可玩生物、M4 战斗解析器改动。冻结版本 engine `0.10.0` / schema `10`（状态形状与 schema 9 键集合相同，无新切片） / event format `8` / content pack `shinobi-m8@1.0.0` / durable+portable history `7` / outer envelope `2` / IndexedDB `shinobi-chronicles-m8` v1（`m8Worlds`、`m8Checkpoints`、`m8Quarantine`、`m8Snapshots`、`m8Branches`，`worldKey` = `<worldId>#<branchId>`）；D32 容量 512/128 不变；预算/月度阶段零变化（仅月 0 = 531/851、迁移 = 56 事件），无新 RNG 流；D33 性能沿用，M8 门 = 同机同日对照 M7 基线月 tick p50 ≤ 1.5×，> 2.0× 失败。
- docs-sync 卡 `t_c51bf854`：`DECISIONS.md` 表末逐字追加 D41（M8 版本/分支/快照上限）、D42（历史起点/历史选择/回放兼容）、D43（快照/分支/隔离边界）、D44（Legends Mode 只读查询边界）与 D45（本地分享/压缩归档/导出恢复），决定行计数 40→45；表行校验句更新为 45 行；`tools/check-docs.ts`（两处 `!== 45`、错误消息与通过输出）与 `tests/tools/docsInventory.test.ts`（fixture 长度与断言）同步改为 45；`OPEN_QUESTIONS.md` Historical fast mode 与 Archives 行按设计关闭并链接 `docs/M8_DESIGN.md`，Archives 后新增 Awakening access backlog 行；`DATA_SCHEMA.md` 追加简短「M8 schema 10」段并链接 `docs/M8_DESIGN.md`/`docs/M8_TEST_PLAN.md`；`ROADMAP.md` M7 行标注已合并 2026-12-22 (PR #8) 并链接 M7 design/test plan/QA report、M8 行标注进行中并链接 `docs/M8_DESIGN.md`；`STATUS.md` 追加同日条目。
- 本条目只记录 M8 启动与设计冻结；design frozen, implementation not started（M8 实现与验收证据尚不存在，不表示 M8 验收通过）。

## M7 模块启动与设计记录（2026-12-18 HST；实现未开始，非验收）

- architect 设计卡 `t_9adaa072` @ `9f83320`（基线 main `ca1fcc8`，M6 已合并 PR #7）新增 `docs/M7_DESIGN.md` 与 `docs/M7_TEST_PLAN.md`：M7 在未改动的 M0–M6 世界上新增严格状态切片 `supernatural`（4 处遗迹、≤8 个唯一文物实例带 provenance 追加链、4 只 AI-only 自主生物、≤8 份活跃超自然契约 `pact`、4 个灵界、3 条稀有突破路径与有界 awakened 层）；明确不做：永生/无限超越、高级灵界、可玩生物、生物繁衍、锻造/复制、M4 战斗解析器改动、超自然医术。R1：不重写冻结 `m5Engine.ts`/`m6Engine.ts`，M6 装配层提升进 `src/simulation/core/monthCore.ts` 并以前缀对照 ≥4 月守住等价。冻结版本 engine `0.9.0` / schema `9` / event format `7` / content pack `shinobi-m7@1.0.0` / durable+portable history `6` / outer envelope `1` / IndexedDB `shinobi-chronicles-m7`；D32 容量 512/128 不变；D33 性能沿用，M7 门 = 同机同日对照 M6 基线月 tick p50 ≤ 1.5×，> 2.0× 失败。
- docs-sync 卡 `t_37e92360`（本 worktree 合并 `wt/t_9adaa072`）：`DECISIONS.md` 表末逐字追加 D36（M7 版本/容量/切片上限 + pact 命名）、D37（超自然范围/provenance/守恒/延期边界）与 D38（有界力量升级与稀有突破），决定行计数 35→38；`DECISIONS.md:45` 校验句更新为 38 行；`tools/check-docs.ts`（两处 `!== 35`、错误消息与通过输出）与 `tests/tools/docsInventory.test.ts`（fixture 长度与断言）同步改为 38；`OPEN_QUESTIONS.md` Supernatural 行按设计 §8 关闭并链接 `docs/M7_DESIGN.md`；`DATA_SCHEMA.md` 追加简短「M7 schema 9」段并链接 `docs/M7_DESIGN.md`/`docs/M7_TEST_PLAN.md`；`ROADMAP.md` M7 行标注进行中；`STATUS.md` 追加同日条目。
- 本条目只记录 M7 启动与设计冻结；M7 实现与验收证据尚不存在，不表示 M7 验收通过。

## M6 模块启动与设计记录（2026-12-17 HST；实现未开始，非验收）

- architect 设计卡 `t_435ec611` @ `521f64a`（基线 main `303db85`）新增 `docs/M6_DESIGN.md` 与 `docs/M6_TEST_PLAN.md`：M6 在 M5 世界上增加确定性文明层 `civics`（6 个制度蓝图、建村 ≤4 且总定居点 ≤10/每省 ≤2、初始 2 国、抽象月度战争且不调用 M4 战斗解析器、12 项知识及发明/失传/再发明）；明确不做：战术战斗、占领状态、外交/联盟、新资源/制造，并披露全历史导出 >8 MiB 缺口不在 M6 修复。冻结版本 engine `0.8.0` / schema `8` / event format `6` / content pack `shinobi-m6@1.0.0` / durable+portable history `5` / outer envelope `1` / IndexedDB `shinobi-chronicles-m6`；D32 容量 512/128 不变；D33 性能沿用，M6 门 = 同机同日 civics 活跃月 tick p50 ≤ 1.5 × M5 基线，> 2.0 × 失败。
- docs-sync 卡 `t_02a83e03`（本 worktree 合并 `wt/t_435ec611`）：`DECISIONS.md` 表末追加 D34（M6 版本/容量/定居点上限）与 D35（M6 战争范围与守恒），决定行计数 33→35；`DECISIONS.md:43` 校验句更新为 35 行；`tools/check-docs.ts` 与 `tests/tools/docsInventory.test.ts` 的 33 硬编码同步改为 35（TDD 先红后绿）；`DATA_SCHEMA.md` 追加简短「M6 schema 8」段并链接 `docs/M6_DESIGN.md`；`ROADMAP.md` M6 行标注进行中；`OPEN_QUESTIONS.md` Performance 行更新为 M6 性能门槛；`STATUS.md` 追加同日条目。
- 本条目只记录 M6 启动与设计冻结；M6 实现与验收证据尚不存在，不表示 M6 验收通过。

## M5-91R Claude PR #5 审查处置与证据（2026-12-16 HST；自动化/脚本证据，人工/总监验收待定）

- 总监指令（PR #5 comment `issuecomment-7794473608`）：D33 已确认（`DECISIONS.md` 未改，33 条决定）；F7 收紧（`tools/m4-browser-smoke.mts` `chooseByKeyboard` `selectOption` 回退仅限 `darwin`，非 macOS 保留严格键盘断言）；F2/F3 不记为总监接受的缺口（① headed `smoke:m5`、② reviewer 真实浏览器 UI QA（含经 UI 到达弟子继承第 1→2 代与 390×844 移动截图）、③ 新 SHA 上重跑 Claude 计划试玩审查；合并前 ①②③ PASS，PR #5 保持 OPEN/未合并；当前均待定）；完整历史导出约第 70–100 月后 >8 MiB 仍为已披露缺口等待总监决定。
- F1 `6b43a8a`（`wt/t_66d1f5d3`，设计 `ad95db2`）：全新 M5 世界创建时由非受控官职 NPC 发行 1 份 `reach_province` 创世合约；`smoke:m5` 步骤 8–9 正常 UI 无导入/无 staging/无发行方改写接受（`contract_f733e09f90f1`，月 0 rev 1；19/19 步、524/524 断言、0 pageErrors）；属性测试 `tests/integration/m5GenesisOffer.test.ts`（seed 20261216，25 runs；基线 RED `["!", null]`）；定向 Vitest 9 文件/162 测试；`npm run check` 102 文件 / 1183 测试通过。
- F4 `54a31d9`（`wt/t_c1dd7c72`）：390×844 截图取景修复（仅步骤 6/7/8/9/10/11/16；50 张 PNG 刷新），历史结果表/人物传记/战斗面板/合约选择器实际可见；`smoke:m5` 19/19 步、523/523 断言、0 pageErrors；headed `playtest.mts` 与 `campaign-browser-shots.mts` 通过；`docs/M5_PLAYTEST.md` §6 引用更新。
- F5 `2514f60`（`wt/t_571f19cf`）：重名角色表现层消歧（`凌风（30f576）`/`凌风（ca7c47）`，唯一名不变）；属性测试 `tests/app/m5CharacterNames.test.ts`（seed 20261216，200 runs）；UI 回归 `tests/app/m5HistoryUi.test.ts`；`npm test` 102 文件 / 1180 测试；`smoke:m5` 观察到 `凌风（70c345）`。
- F7 `6d3bb4a`（`wt/t_7d15a56c`）：`chooseByKeyboard` `selectOption` 回退仅限 `darwin`，直接键盘路径断言不变；`smoke:m4`（darwin）exit 0（六条 PASS 行）；`npm test` 101 文件 / 1176 测试；属性测试不适用（OS/原生 `<select>` 自动化工具怪癖）；PR 正文披露由 Manager 负责。
- F8 `0369a48`（`wt/t_19c07ec0`）：列表序号 gutter `padding-left` 2.25rem；原始标识符本地化（`lifespanScaleBp`→寿命倍率、`set_sandbox_settings`→沙盒设置命令、contract/cmd/world 原始 id 移除并保留 `data-*`、返回主菜单）；新世界迁移行渲染 世界创建（真实迁移保留 世界升级 + 来源世界已迁移）；`ageMonths < 12` 六动作禁用 + `m5.reason.infant`（Orchestrator 决定；属性测试 `tests/unit/m5InfantAvailability.property.test.ts`，seed 20261216，300 runs；引擎层无拒绝为有意）；重复下带判定为无头 Chromium 采集伪影（非 CSS 重叠）；评审者 `npm test` 102 文件 / 1182 测试、`smoke:m5` 523/523。
- 文档：`docs/M5_PLAYTEST.md` §6/§9/§12、`docs/M5_TEST_PLAN.md` 受影响结果行 + 新增 M5-91R 处置记录、`STATUS.md`、`CHANGELOG.md`；未改 `DECISIONS.md`/`DATA_SCHEMA.md`/`OPEN_QUESTIONS.md`/`ROADMAP.md`/`TESTING.md`；`docs:check` 37 Markdown / 33 decisions。**M5-T-18 人工/总监试玩验收仍为未验证，M5 尚未被接受。**

## M5-91F1-C 受控角色继承修复（2026-12-16 HST）

- 修复 `327b2dc` 上手动试玩 F1：纯 UI 自然世界受控角色死亡后无继承人进入观察者模式。根因经真实复现为 (b) 原默认弟子苏晴在缩寿下先死亡 + 引擎缺陷（战斗 `applyDeath` 静默清空 focus/controlled；月度 focus 事件先于控制事件；focus 未镜像同一继承人）+ 检查器/UI 仅显示子女。
- `src/simulation/politics/succession.ts` 新增 `rankPoliticsSuccessionHeirs` 有序候选导出（同一冻结比较器，`selectPoliticsSuccessionHeir` 取首位）；`src/simulation/core/m5Engine.ts` 月度/战斗死亡路径统一复用，同月写入 `politics.controlledCharacterId` 与 focus，`controlled_character_changed` 在 `character_died` 后、`legacy_focus_changed` 前恰好一次（`politics_monthly`，无新 schema/事件类型），无继承人时观察者模式 + `no_eligible_heir`；`src/simulation/characters/monthly.ts` 增加可选默认关闭的 focus 覆盖，M2/M3/M4 流不变。
- `character_inspector.succession.successors`（worker/protocol）与「继承与控制」面板 `m5-successor-ranking` 显示有序候选、层级 后代/血亲/社会子女/弟子、首选继承人与明确无继承人原因；新增 zh-CN 键；保留既有子女行/`noChildren`；未新增出生控件、未改寿命/死亡/教学/内容规则。
- 测试：新增 `tests/unit/m5Succession.test.ts`（fast-check 月度 32 runs seed 20261217 独立 oracle 覆盖 disciples-only/descendants/blood/social/mixed/no-heir/同月/已故排除计数均 >0；战斗 focus 24 runs seed 20261218；确定性；F1/无继承人聚焦回归，均 30 s 超时）；`politicsMonthly.test.ts` 有序候选；worker inspector/roster 切换；`m5Ui.test.ts` 标签/首选/无继承人渲染。先红后绿：基线 stash `src` 后 4 文件 7 failed/1 passed（仅既有确定性测试基线通过）；修复后精确合并 Vitest 12 文件 / 115 通过（202.44 s）；`npm run check` exit 0（docs:check 37 md/33 decisions、typecheck、lint、Vitest 101 文件 / 1176 测试 470.91 s、build 146 模块已知 chunk 警告、smoke:headless、smoke:m4 全部通过）。
- 证据：`npm run smoke:m5` exit 0（19/19 步、523/523 断言、0 失败、0 pageErrors、36 截图；步骤 18–19 纯 UI 选择马遥教学 → 死亡后弟子马遥继承、面板/事件/顺位刷新、继承人训练，无 staged import/`create_birth`；既有 staged 合约/子女继承人步骤保留）；`artifacts/m5-manual-playtest-2026-12-16/` headed 复测（第 5 月教马遥完成并显示 `继承顺位：1. 马遥（弟子，首选继承人）`，第 6 月受控死亡 → 马遥继承（rev 12，事件 #1070 → #1071），继承人训练成功，保存 rev 13，历史 1,078 条，20 张桌面/390×844 截图，`errors=[]`）；详见 `docs/M5_PLAYTEST.md` 第 11 节。
- 未修复缺口（out of scope）：F2 界面逐月推进成本（本次 1.6/2.9/4.3/5.9/7.5/9.1 s）；F3 纯 UI 契约不可创建/接受；缩寿 UI 复测仅第 2 代（1 次继承）；标准寿命三代 harness 引用既有 `campaign-m5-campaign-{1,2,3}.json` 证据（未在修复后重跑）；战斗路径受控死亡在冻结 M4 命令面不可触发；人工/总监验收仍待定。更新 `docs/M5_PLAYTEST.md`、`docs/M5_TEST_PLAN.md`（M5-AC-01/M5-AC-19 与补充记录）、`STATUS.md`、`CHANGELOG.md`、`tools/m5-browser-smoke.mts` 与 artifacts；未改 `DECISIONS.md`/`DATA_SCHEMA.md`/`ROADMAP.md`/`TESTING.md`。

## M5 验收证据更新（2026-12-16 HST，自动化；总监验收待定）

- 在整合基线 `e548068`（`wt/t_c7eecd41`：M5-22 `1a78696`、F1 `c36aa10`、F2 `f9e322e`、F3 `ad31473`、F4 `cd7cfd7`、D33 `4d67b71`、F5 `e548068` docsInventory 32→33 修复）上完整重跑并更新 `docs/M5_PLAYTEST.md` 与 `artifacts/m5-playtest-2026-12-16/`（新日期目录；既有 `artifacts/m5-playtest-2026-12-15/` 保留不改）。
- `npm run check` 通过（exit 0，7:02.3）：`docs:check`（37 Markdown / 33 决定）、typecheck、lint、Vitest 99 文件 / 1153 测试、build（146 模块；已知 `index-C_bLx5T4.js` 957.25 kB >500 kB 警告已记录）、`smoke:headless`、F1 修复后的 `smoke:m4` 全部通过。
- `npm run smoke:m5` 通过（17/17 步、506/506 断言、0 pageErrors；`world_be595bbdd948` 月 16 / revision 25；起始职业 学者 选择并持久化；步骤 17 同世界第二标签页只读锁 25→25、第一标签页推进 25→26；32 张桌面/390×844 截图）；`smoke:browser` M0–M3 回归通过。
- `npm run baseline:m5` exit 0（70.4 s）：72 在世 36 样本 tick p50 1026.74 ms / p95 1723.91 ms / p99 1726.76 ms；128 在世高负载 p50 1225.52 ms；生成 p50 56.27 ms；内存/存储/设备记录；`invariantFailures=0`。**D33** 以实测基线取代 200 ms 暂定月 tick 目标（记录值 p50 1007.22 / p95 1697.71 / p99 1700.27 ms；128 高负载 p50 1279.39 ms；生成 p50 58.27 ms），tick 优化推迟到下一里程碑并作为残留风险记录。
- `npm run report:m5:longrun` 全量 150 年 3 种子通过（exit 0，墙钟 10605.9 s / 2h 56m 46s；3 种子各 1800/1800 月；invariant/command 错误 0；completed 3/3；出生/死亡/寿命/家族/首领变更/tick/完整历史分布写入 `m5-longrun-150y.json` 与日志）。
- 三个固定种子 `m5-campaign-1/2/3` 三代标准寿命战役（起始职业 忍者/教师/匠人；`lifespanScaleBp=10000`）各完成 3 代与 3 次继承至第 4 位不同受控角色（第1席位持有者 → 凌风 → 何夕 → 严霜；月份/ revision 分别为 1388/1418、1622/1653、1656/1686），含训练/教学/导师/关系/避免/战斗伤势/合约完成+死亡失败结算/旅行/家族领导权（34/26/22 次）/保存重开导出导入往返/完整历史校验；`m5-short-1` 缩短场景（沙盒 `lifespanScaleBp=2500`，起始职业 学者）完成 455 月、3 次继承、16 次家族领导权变更，默认规则回归 19/19 通过；`campaign-browser-shots` 38 张额外截图 0 错误；逐代 JSON/Markdown、比较汇总与 70 张截图均已提交。
- `docs/M5_TEST_PLAN.md` 记录 2026-12-16 最终结果（`M5-AC-01..27`、`M5-T-01..23`、`M5-P-01..10` 逐行）并更新测试矩阵“记录状态”列（M5-T-01/15/16 通过；M5-T-17 按 D33 以实测基线记录）；`STATUS.md` 新增同日条目。本轮同时记录第二轮阻塞处置：F5 `e548068` 更新 `tests/tools/docsInventory.test.ts` fixture/断言 32→33；F1–F4 与 D33 修复路径记录于报告 §7.1。
- 范围：本卡仅新增证据目录与更新 `docs/M5_PLAYTEST.md`、`STATUS.md`、`CHANGELOG.md`、`docs/M5_TEST_PLAN.md`（记录结果）；未改动 `src/**`、`tests/**`、`tools/**`、`package.json`、`DECISIONS.md`、`ROADMAP.md`、`TESTING.md`、`docs/M4_TEST_PLAN.md` 或既有 artifacts。未验证项与 D33 性能债务见 `docs/M5_PLAYTEST.md` §7.2；人工/总监试玩验收尚未发生，本记录不声称总监接受 M5。

## M5 实现与验收证据（2026-12-15，自动化；总监验收待定）

- M5 里程碑实现已位于证据基线提交 `1a78696`：冻结 M5 共享契约（schema 7 / engine 0.7.0 / event format 5 / durable format 4 / 18 类命令 / 13 预算类 / 512 记录、128 在世）、生产内容包 `shinobi-m5@1.0.0`（72 名在世具名角色、4 家族、4 血脉、15 技术、4 初始职业，保留 6 定居点/8 省）、沙盒寿命缩放与审计设置（`lifespanScaleBp` 1000–10000）、家族领导权继任/空缺与受控继承、M5 行动（训练/旅行/避免冲突/教学）、M5 engine + 归档/迁移/存储 + worker + 正常入口 UI（玩家循环、家族领导权、沙盒设置、历史视图/传记、响应式布局）、性能基线/150 年长跑工具与 `smoke:m5` 浏览器 smoke。
- M5-90 验收证据新增 `docs/M5_PLAYTEST.md` 与 `artifacts/m5-playtest-2026-12-15/`：真实引擎三代战役 harness（`campaign-m5-campaign-1/2/3.json/.md`、`campaign-m5-short-1.json/.md`、`campaign-comparison-summary.json`）、真实 Chromium 浏览器 smoke 与额外跨种子截图（70 张桌面/390×844 PNG）、`smoke:m5`/`smoke:browser`/`baseline:m5`/`report:m5:longrun`/默认寿命回归日志与 JSON；`docs/M5_TEST_PLAN.md` 填入 23 条测试矩阵记录状态并追加 2026-12-15 验收执行记录（验收标准/测试/持久化逐行结果）；`STATUS.md` 追加同日证据条目。
- 自动化结果：`npm run smoke:m5` 通过（16/16 步、466/466 断言、0 页面错误，`world_be595bbdd948` 月 16 revision 25）；`smoke:browser` M0–M3 回归通过；`baseline:m5` exit 0（月 tick p50 ≈1.0 s、p95 ≈1.7 s）；标准寿命三个种子各完成 3 代（1388/1622/1656 月，各 3 次继承至第 4 位受控角色，契约完成+死亡失败结算、教学/关系/战斗/避免/旅行记录齐全，最终不变量与完整历史校验通过）；`m5-short-1` 以沙盒 `lifespanScaleBp=2500` 完成 3 代（455 月，3 次继承）并附默认规则回归 19/19。**未通过/缺口**：完整 `npm run check` 在本机失败于冻结的 `smoke:m4` macOS Chromium 键盘选择（其余 docs:check/typecheck/lint/Vitest 95 文件 1130 测试/build/chunk 警告记录/smoke:headless 均通过）；`npm run report:m5:longrun` 三个种子均完成 1800 月且 `commandErrors=0`，但最终完整历史校验抛出 `Maximum call stack size exceeded`（3/3 种子 `status=error`、exit 1），不计为通过；M5-AC-10 职业选择/获得未实现、M5-P-07 M5 多标签单写锁未接入、第 2/3 代战役状态未在浏览器重放。以上作为阻塞项记录在 `docs/M5_PLAYTEST.md` §§7–8 与验收交接，未声称 M5 通过或总监接受。
- 范围：本卡仅新增证据目录与 `docs/M5_PLAYTEST.md`，并修改 `STATUS.md`、`CHANGELOG.md`、`docs/M5_TEST_PLAN.md`；未改动 `src/**`、`tests/**`、`tools/**`、`package.json`、`DECISIONS.md`、`ROADMAP.md`、`TESTING.md`、`docs/M4_TEST_PLAN.md` 或既有工件（`smoke:m5` 重跑覆盖的既有截图已恢复提交版本）。

## M4 开发授权与集成试玩更新（2026-12-05–07）

- 新增有界单挑/小队战斗、条件命令、伤势、恢复、俘获和死亡的设计与验收提案。
- 冻结共享状态/事件字段、v3/v4 历史门控、省级委托权限、死亡级联、月度预算类与验收边界；M2/M3 schema 和内容包保持冻结，M4 使用独立扩展。
- 总监已授权 M4 开发；OpenCode2 于 2026-12-05 独立复核并通过共享契约。事件、schema-6 状态、预算、健康、战斗、engine、durable/portable persistence、worker 和应用 UI 已集成；全量自动检查及 headed Edge 新建 duel、自然2v2、导入3v3 smoke 通过。实际最大 producer 组合、自然新建3v3形成、平衡阈值和总监接受仍待完成；8 MiB 拒绝边界已测试，但最坏合法归档组合尚未测量。
- Documentation audit added `docs:check` for local links, unique Markdown content, the 31 decision rows, and README script names; CI runs it. Agent guidance and current status now have single concise entry points.
- M4 archive import now verifies one monthly advance and six distinct settlement events for each post-migration month, along with per-execution event and execution-ID limits. Full Vitest passed 72 files / 852 tests; production build, full lint, M0 headless smoke, and headed Edge plus headless M4 browser smoke passed. A 50-seed staged 3v3 producer sample measured 33 combat-month events and 23 following-month events at its maxima; this does not prove the 1,169 budget envelope or natural 3v3 formation.
- Provisional M4 combat damage base changed from 75 to 200 after paired 40,000-match comparisons. At 200, sampled 1v1 defeat stalemates fell to 1.1% and 3v3 defeat stalemates to 33.0%; base 250 added little and more often hit the 250 damage cap. The 72-file/854-test suite and headed Edge M4 smoke passed; human balance acceptance remains open. Raw comparisons are under `artifacts/m4-playtest-2026-12-07/matched-roster-damage-base-*.json`.
- A disjoint 10-seed holdout compared bases 75/175/190/195/200/210/250 at 40,000 matches each. Base 200 remained decisively better than 75, while 3v3 stalemates were materially higher than in the tuning sample; 210/250 improved those rates but saturated more attacks. The paired sampler now accepts `--seed-offset` for repeatable holdout runs. Full table and raw files are in `artifacts/m4-playtest-2026-12-07/matched-roster-damage-holdout-analysis.md` and its JSON inputs.

## M0 foundation (accepted 2026-11-28; unreleased)

- Added strict TypeScript/Vite project, Vitest suite and ESLint gate.
- Added seeded RNG streams, integer clock, stable IDs, canonical state hashing,
  typed commands/queries and atomic ticks.
- Added Web Worker service/client with progress and safe cancellation.
- Added IndexedDB saves with checkpoints, quarantine recovery and portable
  checksum-bound export/import.
- Added diagnostic browser UI, headless smoke, browser smoke and CI.
- Added `docs/M0.md` task ledger and `docs/DEPENDENCIES.md` baseline.

### M0 correction pass

- UI command IDs are deterministic per world, revision, requested months and
  month index, so the same seed and actions produce the same state hash in a
  fresh session with a different wall clock.
- Recovery reinstalls a validated checkpoint as the head in the same transaction
  as quarantine, so the recovered world stays listed and loadable.
- Saves accept an expected previous revision and reject a stale write with
  `SAVE_CONFLICT`, preventing silent cross-tab overwrites.
- Each committed month is autosaved before its progress is published; the
  diagnostic page requests `navigator.storage.persist()` and logs the outcome.
- The command log is bounded at 1000 entries while recent IDs remain idempotent.
- Imports also verify that `worldId` and `controllerId` derive from the engine
  version, content hash and seed.
- Browser smoke now serves the production `dist/` bundle through `vite preview`.
- A second same-origin tab opens a timeline read-only using exclusive Web Locks
  ownership; ownership is released on world switch and app disposal. The
  persistent-storage grant notice now says eviction remains possible.
- Documented deferred PERSISTENCE.md items (replayable command journal) and the
  keyboard/offline coverage gap.
- Director accepted M0 on 2026-11-28. The accepted foundation was merged into
  `main` at `cb68838`.

## v1.0 — design baseline

Consolidated 31 approved interview decisions, proposed technical contracts, M0–M9 roadmap, QA gates and agent prompts. No code implementation or measured test results.

## M1 character simulation — accepted 2026-11-29

- Added deterministic M1 roster/content, versioned character/goal/activity
  schemas, named RNG streams, goal/action evidence, aging, training and travel.
- Added saved-world roster/inspector UI and event-level M1 month history.
- Added frozen M0 validation, IndexedDB v1→v2 backup store, atomic M0→M1
  migration, source export, target-collision handling and compatibility UI.
- Added M1 simulation, migration, browser, performance and multi-seed QA
  harnesses. Codex and OpenCode2 QA passed; the director completed observer-mode
  play review and accepted M1 on 2026-11-29. The director accepted the documented
  mobile, non-Chromium, offline-after-caching and screen-reader gaps.

## M2 delivery and acceptance (2026-11-29 onward)

- Director authorized M2 with subsystem-first work and integration at the end.
- Director selected explicit deterministic birth commands, deferred
  fertility/pregnancy to M5, observer focus of any living NPC with succession
  and observer-mode fallback, and export refusal above 8 MiB without compression.
- Director approved the numeric rules/caps baseline and the fast-check 4.11.0
  MIT dev dependency. Installed fast-check for property tests.
- OpenCode2 read-only design reviews passed. Codex authors tests before each
  OpenCode2 production slice; M2 remains unaccepted.
- Orders 0–3 now include versioned rules content, M0/M1 migration and durable
  objective archive, parentage/genetics, relationship/memory state, and teaching.
- Teaching applies the approved XP and goal-cycle rules, relationship effects,
  mentor-link cap behavior and event-linked memory retention. Progress events
  retain a causal reference to the teaching start event after rolling-window
  eviction. The monthly reducer stages progress for all active characters
  before it emits completion and relationship effects.
- Codex reran `npm run check` (27 files / 218 tests, production build and
  headless smoke) and production Chromium `npm run smoke:browser`; all passed.
  At that checkpoint, the independent review and full M2 acceptance remained
  pending; later evidence is recorded below.
- Added full portable objective history, atomic import, UTF-8 size-boundary
  checks and conflict-safe idempotent restore. Import reconstructs a local
  bootstrap batch; later month commits append normally.
- Added reproducible 1,800-month save/resume determinism and 10-seed reports,
  plus production Chromium dual-context clock-independence coverage.
- Added an M2 1,800-month performance harness with monthly p50/p95, generation
  time, heap/RSS, event-stream size and exact portable-export size; linked
  objective projections are now checked against durable history on import/load.
- Persistence failures now publish a typed `PERSISTENCE_FAILED` result with the
  last durable revision, while `SaveStore.save` validates state projections
  against the complete durable event history before any write or identical-save
  return. Fast-check properties cover monthly and non-month failures plus
  dangling references on new and idempotent saves.
- A failure to refresh the saved-world list after a successful save is a
  warning; it no longer hides already committed progress or reports a false
  persistence failure. Its fast-check property caught the mismatch before the
  fix.
- Only a rejected `SaveStore.save` transaction now reports `PERSISTENCE_FAILED`.
- Portable imports acquire the target world's writer lock before installing the
  head and objective archive. A locked target is refused without writing, and
  the previously active world lock is restored when possible; a fast-check
  property covers generated import archives.
- Import refusal status now distinguishes the imported timeline from the
  restored active world, so it does not claim the current tab is read-only when
  its prior writer lock was reacquired. Fast-check properties cover both
  previous-world branches and both restore-failure states.
- Snapshot-query errors remain operation errors, and manual-save failures
  publish the structured result with a null command ID. Fast-check properties
  cover both paths.
- Failed durable-head verification now blocks the active world and reports
  `RECOVERY_FAILED`; it never replaces an unreadable, corrupt or incompatible
  save with a fresh in-memory world. A fast-check property covers all three
  load-failure outcomes.
- Checkpoint recovery now refuses a current M2 head when its required archive
  header is missing. A generated property covers missing-header, missing-batch
  and fully missing archive shapes and verifies the damaged head/checkpoints
  remain untouched with no quarantine record.
- Current full regression passes 33 test files / 274 tests. Production
  Chromium and headless smoke pass; the keyboard-focus smoke uses real Tab
  navigation with a seeded property check instead of programmatic focus. The
  independent source re-review passed. The production-browser Playtest is
  recorded in `docs/M2_PLAYTEST.md`, including final same-world and
  cross-world import-lock checks with direct screenshots. `npm run check`
  passed on the tested source, and `npm run smoke:browser` passed including
  dual-context determinism. The director accepted M2 on 2026-12-01; PR #1 was
  merged to `main` as `4641804`. The
  1,800-month performance report
  records a 13,173,755-byte portable envelope, refused under the approved
  8 MiB limit.

## M3 design decisions and integration history (updated 2026-12-04)

- Added shared pure rules for deterministic birth-affiliation selection and month-aligned ledger compaction, with generated parent selection/balance reconciliation properties and exact suffix-boundary regressions. Cross-slice birth rollback and persistence round trips remain integration work; this does not freeze the M3 contract.
- Schema 5 now checks parentage references, goal/activity cross-references and activity ownership, unique child records, biological acyclicity, history month bounds and the per-character memory cap, as well as cross-slice office holders and active memberships, settlement-office mappings, unique directed relationships and mentor links, unique membership and delegation keys, one active clan per character, living delegation parties, and settlement-scoped permissions. M3 portable validation also checks memory references against typed character participants while schema-4 M2 keeps string participants. Generated regressions cover parentage and history bounds, duplicate relation records, contract facts created after a month marker, invalid memory ownership, politics inconsistencies, birth-affiliation selection and ledger checkpoint compaction; five focused M3 shared-layer suites cover the schema, archive, map, rules and budget seams. Engine/store/app integration remains unverified.
- The schema-5 draft now checks stable account identity and uniqueness, active-contract escrow correspondence and funding amount, and settlement-account resource references for issuer, reward and delivery destination. Fast-check coverage includes missing and underfunded escrow, orphan escrow, forged account IDs and duplicate accounts. A pure participant resolver now indexes M3 state, pinned province IDs and validated historical contract/delegation creation events, including deleted escrow accounts by derived ID.
- The shared registry now includes the approved M3 P1-P8/S1-S6 map pack without changing the M1 pack. Unit coverage checks exact route IDs and durations, all-pairs connectivity, the seven-month shortest-path diameter and unchanged legacy shortest routes.
- The M3 versioned content pack now carries the approved map, settlement economy, population 1,000 at each settlement, two three-holder clans, six settlement-scoped offices and six complete holder templates. Profiles reuse M1 age/attribute/aptitude ranges, use train-only goals and localization keys, and start without family links. `createM3World` reads the approved versioned aggregate population of 1,000 at each settlement and builds holders, offices, clans, starting accounts and six month-0 initialization events; population is separate from named characters and does not drive production or consumption. The normal worker/app creation path remains M2-only.
- The shared command module now exports strict schema-5 payloads for M3 travel, contracts, resource transfers and delegation as a separate union; existing schema-4 dispatch remains unchanged. Tests cover all seven command kinds, transfer ID pairing, quantity bounds, duplicate delegation permissions, unknown fields, revision-independent fingerprints and the unchanged M2 fingerprint shape.
- Added M3 portable archive create, serialize and parse functions. They use outer format 1 and nested history format 2, validate the fact boundary, contiguous monthly history and budget, resolve typed participants against the supplied pinned registry, reconcile current-month counters, and keep the 8 MiB refusal. `SaveStore`, worker and app entry points remain M2-only.

- Director approved the abstract P1–P8/S1–S6 map baseline: preserve all six M2 edges, place S1–S6 at P1–P6, and add the six bidirectional links listed in `OPEN_QUESTIONS.md`; its shortest-path diameter is seven months and legacy shortest routes remain unchanged. The six initial office holders are assigned to two content-defined clans of three (S1–S3 and S4–S6). M2 imports remain clanless.
- Later births select the lowest-stable-ID living biological/social parent and copy that parent's active settlement-office memberships and active clan, if any. Membership alone grants no office permission; an appointed heir receives office membership atomically. M2 imports leave every character clanless because M2 has no clan relation; preserve source parentage. The selected ledger policy folds whole months into balance checkpoints, retains the current and preceding month, up to 936 entries at 468 per month, makes compacted transaction rows unavailable, and keeps the 8 MiB export refusal.
- M3 work is authorized; shared contracts freeze before parallel subsystem implementation and integration.
- Selected 256 total records/64 living, content-designated control for new worlds, observer-mode M2 imports, no controlled-character autonomy, contract-only travel, eight mutually reachable provinces and six initial settlements, deterministic NPC travel/delivery acceptance with goal-slot feasibility, no diplomacy, same-province co-location, partial shortages, immediate office/delegation cleanup before vacancy, origin-separated full-history migration identity, and Three.js rendering (Blender assets only if needed).
- Selected initial settlement production/consumption rates and stocks, settlement-owned accounts with permission-gated spending, issuer-named delivery destination accounts, public settlement-to-settlement transfers, state-only ledger entries with one aggregate monthly settlement event, M2 succession ranking for office vacancies with ascending office-ID sequential resolution, settlement-scoped `account.spend` and `contract.issue` permissions on designated authority offices, NPC no-account skipping and atomic public rejection, atomic single terminal settlement, and a `CONTROLLED_CHARACTER_DIED` pause under `important-events` while preserving M2's focused-character pause; `none` continues without either pause; if focus and control both die, the controlled-death reason and event ID take precedence. Recurring currency production and consumption are zero by selection and resource losses are deferred, so treasury plus escrow remains 144. NPC rewards go to the recipient's lowest-ID currently authorized settlement account. On 2026-12-02, the director selected a 1,000-event ordinary-month cap for the pinned six-settlement scenario, 64 event-producing command-month executions, 48 simultaneous active contracts, five events per non-advance command, five monthly events per active contract and at most 64 active delegations for the politics budget. Exact event bundles and exclusive budget classes are specified in docs/M3_DESIGN.md. The pure budget guard passes 54 generated/boundary tests; M3-CORE-17 derives at most 3,072 NPC candidate checks and 111 ordinary-month delivery receipts from the approved limits. Producer-to-archive integration remains pending, so 960 and these receipt bounds are not runtime claims. The six distinct living office holders, one per settlement, with the S1 holder controlled, one initialization event per starting character and state-only bootstrap are selected. M2 imports create six settlements with the standard economy. In the migration transaction, sort living imported characters by stable character ID and assign the first min(6, livingCount) one-to-one to authority offices sorted by office ID, set each assigned office's holderId to that character, and create active membership in the office's settlement authority in the same transaction. Unassigned offices retain holderId:null and no permissions. Death-created vacancies use M2 succession ranking; unmatched offices remain permissionless. The floor-aware migration marker/init rule is selected. On 2026-12-02 the director selected engine 0.5.0/schema 5, exactly six initial settlements per new world, approved outer portable format 1 with separate durable-header and nested portable-history format 2, and approved the M2 progress/arrival → settlement economy → contract expiry/response/objectives → mortality/failure → office/delegation cleanup/vacancy → M2 decision phase order; the universal settlement-count cap and exact versioned content records remain open; the M2-import six-settlement/economy bootstrap is selected; imported M2 characters remain clanless and retain their parentage because M2 has no clan relation. The initial roster is explicit versioned content with six required distinct living office holders and any additional characters individually defined. Remaining entity-schema decisions and counter integration/assertions remain pending; the pure generated catalog/schema and budget proofs passed the scoped regression, while producer-to-archive proof is post-freeze work. Delegation expiry is inclusive through its named month; balances/stocks/monthly rates cap at 1,000,000,000, contract quantities are 1..1,000,000,000, zero is valid and overflow rejects atomically. `WorldState` stores active contracts only; terminal settlement/delivery idempotency reads the complete validated archive from its pinned M3 fact-start sequence, with the durable head rechecked in the commit transaction. M3 behavior is not implemented by this decision record.
- Pre-freeze M3 contract corrections (2026-12-03 checkpoint): generated counterexamples protected the resource enum at command boundaries, living recipients in active contracts, exact M2 source versions in v3 migration facts, and pinned office/clan IDs during portable import. At that checkpoint, M3 runtime emitters and the normal app path were not yet wired.
- Shared M3 contract frozen for implementation on 2026-12-03 after the recorded director-approved decisions, independent static review and 129/129 scoped regression. Producer/archive/store/migration wiring and browser evidence were still pending at this checkpoint; later integration and acceptance evidence is recorded in docs/M3_TEST_PLAN.md.
- Started isolated economy (`task_bb119a42fdd9`), politics (`task_6c6045da3537`) and persistence (`task_650940c989ad`) implementation worktrees. Added a stable immutable M3 map projection and pinned Three.js 0.187.0 with matching TypeScript declarations for the upcoming renderer task.
- M3 contract travel goals are one-shot. At-target acceptance and route arrival complete the bound goal without `goal_cycle_completed` or a successor goal; `contract_completed` records terminal completion. Ordinary M2 goal cycles remain unchanged.

## M3 integrated implementation checkpoint (2026-12-04)

- Integrated the approved M3 engine phases, worker service, normal application entry, persistence, economy, politics, contract/UI and map paths. Full automation passed 56 files / 626 tests, including the durable-content-manifest property. `npm run lint`, build, headless smoke and the M2 normal-entry browser smoke passed.
- Automated Google Chrome 158.0.8127.107 Playwright run exercised a normal-entry M3 world, issuer self-acceptance denial, NPC delivery, contract travel and settlement, resource changes, currency conservation and save/reopen. Screenshots and exact replay steps are in `manual test/`; this is not director/human acceptance.
- At this checkpoint, before later director acceptance, the remaining gates were a ten-seed 1,800-month run, performance measurements, browser verification of unauthorized office debit, keyboard-only/mobile/other-browser coverage, and hardware WebGL2 testing. Vite reported the main JS chunk above its 500 kB advisory threshold.
