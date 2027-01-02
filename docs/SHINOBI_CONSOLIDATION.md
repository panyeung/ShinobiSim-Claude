# ShinobiSim 合仓验收对照

**状态：已开始隔离集成，未验收合仓。** `panyeung/ShinobiSim-Claude` 作为唯一未来开发仓，继续用重写引擎。旧仓、旧 Pages 和各自浏览器存档不动。两个仓的 `main`、原 PR、分支权限和发布设置保持原样。

- 集成分支：`integration/consolidate-shinobi`。基线：`d40d275922ba671bae493c95de60f6e926e84a81`。
- 对照源：[旧仓 M11 验收计划](https://github.com/panyeung/ShinobiSim/blob/9400fa782dbb15cc12774b96c1d09900f94a69de/docs/M11_TEST_PLAN.md)。来源是旧仓未合入的 PR，不作新版通过证据。
- 真实基线：原样 `npm run check` 退出 0，139 个测试文件、1,251 个测试通过并构建。原样浏览器冒烟在 Brave 和 Chrome for Testing 都复现模组引用撤销断言红。最小探针测得失焦输入框第一次 `End` 把光标留在开头；先聚焦再按 `End` 后，撤销、重做及重开草稿均实测通过。完整冒烟继续到另一个模组编辑器场景，等待点击「中止」时按钮被移除，仍退出 1。不能发版，不跳过该断言。
- 旧线同一提交的 PR CI 为红，原验收报告里的旧证据不能覆盖现行红灯。新版候选入口也不能计为验收通过。

## M11 可玩场景逐项对照

「部分实测」只指表里写明的命中子项。原验收含旧引擎内部编号或机制时，先保留用户能观察到的结果，重写版内部表示由 architect 裁定。凡有数据丢失、授权扩大或概率语义变化，一律不自行宣告等价。

下表「新版证据起点／差异或下一项验证」已按 2027-01-01 实跑结果逐行改写（各条断言首次落成于精确头 `e470333cb403e528e6f139f0fbef6d443f12f7da`；合仓 R5 在补回测试后的精确头 `303d313326ec36ad329fc0a163c7de2a02768b06` 重跑同一套脚本，条目与断言文本未变）。脚本断言以实跑日志原文为准；本轮精确头上九项证据（9/9 PASS、328 条断言）与八支 smoke 脚本全部退出 0，明细见「最终浏览器证据（2027-01-01）」。

| 场景 | 旧线验收 | 新版证据起点 | 差异或下一项验证 |
|---|---|---|---|
| B01 新建生涯与天下，选职业 | 两种玩法差异可见；引擎为 M6；职业生效 | `tools/consolidation-evidence.mjs` B01（53 条，含本轮 M10-02 普通与 60 月开局真实创建回包） | 实测通过：如「world.engine === ENGINE_VERSION（1.102.0）」「剧本包落到 world.mods」「选人屏 (choosingStart) 不给推进与换页（D146）」「M10-02 60 月开局 选人后导出对独立引擎及 A3 全等（shinobi-world/1、engine 1.102.0、hash 71ee42e7da、world/events 深等、事件 3333 条且 id 连续）」；双玩法与初始职业按裁定不照搬（#1341 逐项裁定） |
| B02 修行一次并推进到完成 | 确认前显示用时；进行中禁止再开；经验与引擎一致 | `tools/consolidation-smoke-pace.mjs` B02（27 条） | 实测通过（#1373 B02 等价）：如「B02 自然安排前先见月数与预计收益」「B02 三个月累计经验 +51 等于直接推进差额 51，能耗 330、钱 0」「B02 界面百分比与读屏进度条（36%）由本境经验与下一境换算」 |
| B03 地图选目的地并旅行到达 | 地图与列表选择同步；键盘可完成；到达后地点改变 | `tools/consolidation-smoke-career.mjs` B03（25 条） | 实测通过（#1373 B03 等价）：如「B03 实际 Tab 后按 Enter 选省：唯一 aria-pressed=true、标题「渡津」、.route.on 路段、途经次序与月数对应 findPath（风见原→渡津）」「B03 空格换选不同省：唯一 aria-pressed=true、标题「砺石谷」」「B03 动身只发一次 command travel.to=p2（线程 1，请求 #9）」「B03 途中另选（砺石谷）只换查看对象，不改实际余程、不再发命令（余 2/2）」「B03 新增 arrived 记下主角与 data.province=p2」 |
| B04 接受合约并到终态 | 期限、酬劳、保证金与引擎一致；完成或失败如实显示 | `tools/consolidation-smoke-career.mjs` B04（15 条） | 实测通过：「B04 列表显示的酬劳与到期月（3 钱，2 年 1 月）与导出档合约一致」「B04 接约后推进 2 个月到达终态（合约从进行中列表消失）」「B04 合约终态事件带明确结果（完成或失败原因）」「B04 接约到终态前后货币净额守恒（netCoins 不变）」 |
| B05 发合约再撤销；转移资源 | 账目前后守恒；无权限时有原因 | `tools/consolidation-smoke-career.mjs` B05（49 条）；单测 `tests/engine/withdraw-contract.test.ts:113,234` | 已修并有断言：发布方撤回未接合约在 `ea69fd0d`（GAPFIX-UI，按 #1378 补裁）；实测如「B05 发布后发行方镇库扣去全部托管，托管额记在合约上」「B05 撤回前要求确认并说明退还托管……（撤回黄坳里发布的这份合约？托管的钱币与货物会原样退回。 确定 算了）」「B05 撤回后发布地退回全部托管（含运送价款，共 8）」「B05 发布与撤回前后货币净额守恒（netCoins 不变）」「B05 无发布权限时「发布」被禁并给出中文原因（你没有这项权限）」「B05 调拨超出现有存量时预检被禁并给出中文原因（定居点存量不足）」 |
| B06 第 0 月看交锋；之后切磋一次 | 第 0 月禁因可读；交锋后结果与伤势一致；不出现胜率 | `tools/consolidation-smoke-career.mjs` B06（26 条） | 实测通过（#1373 B06 等价）：如「B06 第 0 月（1 年 1 月）合资格对手的「照章法切磋」真的可用」「B06 切磋造成的伤势不超过轻伤（重写版切磋封顶规则）」「B06 敌对方式只选对手时己方分量按 prospect 估算（页面 60%，推算 60%，含援手提示）」「B06 敌对方式页面不标胜率」「B06 敌对确认文案不标胜率或百分数」 |
| B07 小队交锋 | 盟友与对手不重叠；超限有原因 | `tools/consolidation-smoke-career.mjs` B07（22 条） | 已修并有断言：选人处超限拒绝与中文原因在 `d378d52d`（GAPFIX-B07，按 #1378 补裁）；实测如「B07 有空位时同一人从对手改选为同伴，对手勾选自动取消（双方互斥）」「B07 满额侧未选项就地显示具体中文原因」「B07 点击满额侧禁用项不改变两侧名单、勾选、计数与费用」「B07 导出档中己方 3 人、对方 3 人且双方名单不重叠」 |
| B08 保存 → 刷新 → 继续 → 导出 → 新 profile 导入 | 状态哈希、历史校验和、事件数逐项相等 | `tools/consolidation-evidence.mjs` B08（20 条，含 EVID-B 新增的 A3 断言） | 实测通过，历史校验和按裁定等价（#1373 M10-02/M10-06，共用比对 A3）：如「导出文件 hash === hashOf(world)」「两份导出文件 events 数组 JSON 深相等」「B08 源导出包对 A3：原生 shinobi-world/1、当前引擎、独立重算 hashOf、events.length===nextEvent 且 id 按下标」「B08 元数据：导出 name 等于 branch.timeline 查到的世界名、branchName 等于 branch.name……（B08世界／主线）」；A3 规定不新增独立 history checksum |
| B09 主角死亡 | 推进暂停；显示继任者或旁观；之后可继续 | `tools/consolidation-smoke-career.mjs` B09（12 条）与 M10-12（25 条） | 实测通过（#1373 M10-12 等价）：如「B09 推进 12 次「过一年」后主角身故并停在该月」「B09 暂停显示引擎给出的真实原因而非空泛「暂停」（当时停下的缘由 受控角色去世 有事等你决定）」「B09 继承人接手后能继续推进 1 个月（2 年 12 月 → 3 年 1 月）」；M10-12 真实回包 reasons 含 succession（见 M10 表） |
| B10 传授；俘虏的逃脱与释放 | 三个成功路径各至少一次；逃脱率与引擎事件一致 | `tools/consolidation-smoke-career.mjs` B10 段（40 条断言）；单测 `tests/engine/escape-chance.test.ts:33,69,85` | 已修并有实测证据：修复在 H1 `ea69fd0d`（GAPFIX-UI，发布方撤回与逃脱成算同源，review `t_2880b44a` APPROVE）；实测如「B10 主角被俘后点击前按 escapeChance 显示成算（success：被户川冬马囚禁 逃脱的成算 45%……）」「B10 成功逃脱事件 chance 与页面显示的成算精确同源（45%，4500 基点）」「B10 失败逃脱事件 chance 与页面显示的成算精确同源（45%，4500 基点）」「B10 逃脱失败后同月不能重试并给出中文原因（本月已经做过了）」「B10 授课按 teachingMonths 满 12 个月结课（实过 12 个月）」「B10 释放后导出档中该人已不是俘虏且记下 captive_released」 |
| B11 授权与撤销 | 权限变化与到期如实显示 | `tools/consolidation-evidence.mjs` B11（17 条）；单测 `tests/engine/delegation.test.ts:41,190,247,281,310` | 实测通过（A1 既有等价）：如「列表出现「风见砚 代理黄坳里：发布合约，撤回未接的合约、动用存量，到6 年 2 月」」「「收回」后委托立即从列表消失」「到到期月（6 年 2 月）委托仍有效」「到期次月（6 年 3 月）委托消失」「无官职者点「委托」被拒并给中文原因「你没有这项权限」（NO_AUTHORITY）」。载体说明：`tools/consolidation-evidence.mjs:671` 的期望标签随 `ea69fd0d`（`src/ui/text.ts:73`）更新，改动在载体提交 `844a502f`，不是未修改的父版脚本 |
| B12 建机构、研究、建村 | 成本、槽位、条件与引擎一致；拒绝时保留输入 | `tools/consolidation-smoke-world.mjs` B12（35 条） | 实测通过：「B12 建立机构显示成本（粮食 8、材料 4）」「B12 重复建立同类机构被拒并给中文原因（这里已有同类制度）」「B12 建立机构被拒后保留地点与种类输入」「B12 冷却期拒绝建村并给中文原因（母城一年内刚建过村）」「B12 建村被拒后保留出资地与目标省份输入」 |
| B13 宣战到议和 | 二次确认；休战期禁因；人口与物资变化一致 | `tools/consolidation-smoke-world.mjs` B13（49 条） | 已修并有断言：宣战月耗同源与二次确认说明在 `4e88a63f`、`706a8baf`（按 #1378 补裁）；实测如「B13 宣战二次确认按资源标签显示本方每月军粮 3、材料 1（此夹具风信驿在、k07 未流传）」「B13 一月实扣的本方军需增量与确认框所写一致（粮食 3、材料 1）」「B13 停战期内宣战禁用并给中文原因（休战尚未到期）」「B13 霜岭堡粮食前后变化与导出档一致」 |
| B14 标准世界起点月选人并探索遗迹 | 选人后窗口关闭；概率先于确认；不暗示能取得封存文物 | `tools/consolidation-smoke-world.mjs` B14（18 条）；单测 `tests/engine/commands.test.ts:224,243,290` | 实测通过（#1373 B14 等价）：如「B14 开局关闭后再选返回 START_CLOSED（回包 START_CLOSED）」「B14 探索前显示谨慎与大胆的得手、负伤概率（谨慎：得手 70%，负伤 20%。大胆：得手 75%，负伤 15%，且伤势更重）」「B14 同人同遗迹消耗 200 精力、次数加一（精力 1000 → 800，次数 0 → 1）」「B14 同月再试真实 check(explore) 为 ALREADY_ACTED」「B14 新事件 outcome=loot 与状态一致」；`commands.test.ts:243`「探索得宝只取遗物，未破封不取原物……记 recovered」 |
| B15 其余六种秘境操作 | 每种至少一次成功和一次有原因的禁用 | `tools/consolidation-smoke-mystery.mjs`（143 条：B15-1 15、B15-2 27、B15-3 37、B15-4 27、B15-5 21、B15-6 16） | 实测通过（#1373 B15 等价，六动作不按四标签计数）：B15-1 驱赶「驱赶钮显示与 confrontChance 同源的成算（驱赶（成算 27.4%））」；B15-2 立约「未备供奉时立约禁用并给中文原因（供奉还不够，要先在这里连着供几个月）」；B15-3 毁约「身在灵界时毁约禁用并给中文原因（身在灵界，只能选择离开）」「B15-3 被俘负例真实 check(breakPact) 为 CAPTIVE（CAPTIVE）」；B15-4 赠送「受赠者持有已满时赠送禁用并给中文原因（每人最多持有三件文物）」；B15-5 进入「当地未开启时进入禁用并给中文原因（入口尚未开启）」；B15-6 离开「被困时离开禁用并给中文原因（你被困住了，暂时无法离开）」 |
| B16 历史起点新建，中途取消，再完成一次 | 逐月进度；取消后无残留；完成后 Legends 可读 | `tools/consolidation-evidence.mjs` B16（19 条） | 实测通过（A2 既有等价）：如「进度显示 已完成 / 总月数（世界正在成形，4 / 60 个月 中止）」（进度回调时机决定当时数值，本轮 manifest/run.log/B16-01 均为 4 / 60）「取消后菜单无新世界（timelines/branches/chunks 零残留）」「完成 60 月前史后进入游戏，月 = 60（6 年 1 月）」「全知视角翻完 0..60 全部事件，不重不漏（3310 / 3310，每页 150）」 |
| B17 快照与分支全流程 | 恢复开新分支，源分支不变；主线与有子分支拒删；上限有原因 | `tools/consolidation-smoke-saves.mjs` B17（40 条：原 17 + 本轮历史点另开与满额禁因 23）、`tools/consolidation-smoke-branches.mjs` B17（11 条）；单测 `tests/store/branch-protect.test.ts:138,157,181,197,224` | 已修并有断言：根父删保护在 `bfe4cb50`（GAPFIX-STORE）；本轮新增历史点另开断言如「B17 从历史点另开的新支键与来源：新键不同于源分支，from 指向源分支与历史点月」「B17 历史点新支导出对点 A3 全等：hash、world 深等、events 深等（146 条）、length===nextEvent 且 id 连续」「B17 从历史点另开并推进新支后，源分支世界与历史逐项不变」「B17 分支满额时「由此另开分支」给出中文原因：每条时间线最多 4 条分支，请先删除一条」「B17 满额「由此另开分支」被拒后零写入（分支、时间线、存档点均不变）」「B17 快照满额时「保存快照」禁用」；原断言如「B17 另开分支并推进后源分支内容不变（导出档世界与历史一致）」「B17 分支被另一标签页占用时拒删并给出中文原因：这条分支正在另一个标签页中打开」「B17 分支在别处新增快照后旧确认被拒并给出中文原因：分支存档已有变动，未删除。请核对最新列表。」「B17 主线不是当前分支时删除入口禁用并显示「主线分支不能删除」」「B17 有子分支的父分支删除入口禁用并显示「这条分支还有子分支，不能删除」」「B17 根改名后仍按 from 判根，显示「主线分支不能删除」」 |
| B18 Legends 六类 | 分页、详情、缺档说明；无原始编号 | `tools/consolidation-evidence.mjs` B18（54 条） | 实测通过（A2 等价入口重映射）：如「人物 100/页分页状态正确（第 1 至 100 人，共 154 人）」「人物翻页不重不漏（154 人与世界顺序一致）」「全知视角下文物列出全部 6 件」「编年史翻页按 150 条累加（150 → 300 → 450）」「六类页面文本无内部编号（p1/o0/a0/shinobi-m\d/character_xxxxxx）：[]」 |
| B19 模组：坏包拒绝、安装、场景新建、推进、存读 | 被固定时点击前即禁用；旧错误被清除；规则触发可见 | `tools/consolidation-smoke-saves.mjs` B19（26 条）、`tools/consolidation-smoke-branches.mjs` B19（6 条）；单测 `tests/store/mod-reference.test.ts:97,131,180` | 已修并有断言：模组引用卸载禁用与事务内复核在 `87778119`（GAPFIX-STORE）；本轮补齐安装后规则触发：如「B19 规则编辑器设成每月必定触发（每个月，对受控角色，必定：能量增加 50。最多触发 1000 次。…）」「B19 安装后真实规则触发落在同档事件：月 61、触发次数 1、对象主角、规则定义「存档簇灯祭」」「B19 规则触发事件与模组引用精确对应：world.mods 与嵌入包 ref 相等、data.rule=mod-gap-saves:rule-1」「B19 安装后推进到 6 年 2 月，编年史可见真实规则触发「存档簇灯祭」（1 条：…）」「B19 刷新重开后同档规则触发事件仍与嵌入模组规则引用一致（mod-gap-saves:rule-1）」；原断言如「B19 模组固定项点击前禁用：剧本固定种子已填入且不可编辑、不能换种子」「B19 试运行失败中止后不显示旧报告或残缺报告」「B19 校验错误用中文说明原因」「B19 修正后旧错误不再显示」「B19 本分支引用模组时卸载入口禁用」「B19 禁用处列出占用世界与分支名并给出中文原因」「B19 点击禁用的卸载入口不发任何请求」「B19 删掉引用世界后卸载入口恢复可用」 |
| B20 缺模组的新 profile 导入，再装包重试 | 先拒绝且零写入，装包后成功 | `tools/consolidation-evidence.mjs` B20（13 条，含 EVID-B 新增 A3 断言） | 实测通过（A3 既有等价）：如「未内嵌模组被拒并写明缺哪个模组（缺少模组：mod-far-seasons 1.0.0）」「拒绝导入后 list() 与模组列表不变（零写入）」「B20 裸包对 A3：原生 shinobi-world/1、当前引擎、独立重算 hashOf、events.length===nextEvent 且 id 按下标，package 逐项 null」「B20 元数据：再导出 name 从 branch.timeline 查到时间线、branchName 对 branch.name，嵌入包逐项深等且 ref 与分支 modKey 一致……（mod-far-seasons@1.0.0#f10ddd0e803de8929c2ba6eead381c36dd058869180555d5067eb7a87dbe2688）」 |
| B21 在每种玩法打开对方专属页 | 说明缺什么；只能经确认另开世界；不静默换引擎 | `tools/consolidation-evidence.mjs` B21（108 条） | 裁定范围外（旧引擎专属不照搬，单引擎无专属页与换引擎，#1341 与 #1373 B21 沿用）；保留的安全与旁观断言实测通过，本轮补齐 M10-01 冷启旧片段：如「M10-01 冷启附旧片段 #/game/home 只见主菜单、无游戏操作、不自动开档」「M10-01 冷启附旧片段 #/game/saves 能列档、导入、新建（2 个世界）」「M10-01 冷启附旧片段 #/game/legacy 不重定向、不造旧路由无效地址提示（落地片段 #/game/legacy）」「M10-01 附旧片段冷启后显式打开成功才进游戏（进入主界面与推进控件）」；原断言如「逐一打开全部 16 页」「近况页无「专属页/换引擎/另开世界」提示或控件」「浏览全部页面与查看禁用按钮不写世界（hash/updated/month 不变）」「旁观世界 player.id === null」「旁观世界未被替换（哈希不变）」 |
| B22 传记、编年史筛选翻页、情报、风物志 | 翻页不重不漏；内容与 worker 一致 | `tools/consolidation-smoke-saves.mjs` B22（12 条）与 M10-05 段（17 条） | 实测通过：「B22 人物列表行与详情基本档案逐字段一致（风见透）」「B22 编年史每次翻页都在原有记录后接续，不重不漏（累计前缀一致）」「B22 编年史逐页展开后共 375 条，与导出档 events 一致且每次只多一百五十条」「M10-05 编年史按人物筛选（只看与我有关的）结果与导出档一致（3 条）」 |
| B23 开发者页：出生、焦点、寿命 | 默认隐藏；开启后有影响提示；关闭后立即隐藏 | `tools/consolidation-smoke-sandbox.mjs`（50 条，其中 B23 49 条）；单测 `tests/ui/sandbox-entry.test.ts:31,55,76,93`、`tests/engine/watched-pause.test.ts:22,48,77,92` | 已修并有实测证据：修复在 `ccb074f8`、`a5be3473`（GAPFIX-B23）；实测如「B23 设置「沙盒」区有本地展示开关且默认关闭」「B23 默认关闭时不渲染寿命输入」「B23 开启后显示固定的永久沙盒与不撤销提示」「B23 关闭开关立即隐藏操作控件并卸载挂起的「确定」「算了」」「B23 未启用允许手动添加新生儿时添加被拒并显示中文原因（请先在设置中开启手动出生）」「B23 推进中出现「你关注的人去世了」暂停」「B23 暂停缘由定位到该人当月真实 death 事件（event-154）」「B23 同一输入下 A 与 B 的世界逐字段一致（hash、事件、主角相同），关注只影响暂停原因」 |
| B24 长推进 | 进度逐月更新；总时长超过 120 秒仍不误判超时；取消保留已提交月 | `tools/consolidation-smoke-pace.mjs` B24（27 条）；单测 `tests/ui/worker-protocol-long.test.ts:47,80,111,139`、`tests/store/service.test.ts:187` | 实测通过（#1373 B24 等价，不强制单独跑满 120 秒墙钟）：如「B24 界面多次递增的 done/total（10/600 → … → 33/600）」「B24 取消结果回包 cancelled=true」「B24 实际完成 36 个月，满足 0 < 实际完成月 < 请求 600 月」「B24 刷新重开导出档与取消时 A3 全等」；协议回归「未完成请求跨过 120 秒仍持续收到进度并正常 resolve，协议不装总时长定时器」（`worker-protocol-long.test.ts:47`） |
| B25 两标签页锁；换引擎；worker 崩溃；块加载失败 | 只读标签禁写；旧响应不落入；三段错误正确 | `tools/consolidation-evidence.mjs` B25（26 条）、`tools/browser-smoke.mjs`（383 条）；单测 `tests/ui/worker-fault.test.ts:93,142,163,216` | 实测通过（A1/裁定：两标签页锁与编辑器懒块等价，换引擎与路由懒块不照搬）：如「第二标签页打开同分支被拒并给中文提示」「旧会话推进被 BRANCH_CHANGED 拒绝并给中文提示」「被拒绝后存档未变（旧响应没有写入）」「worker 脚本加载失败时菜单显示读取失败与固定提示「后台线程中断了，请重试。」」「worker 脚本加载失败时菜单提供「重试读取」」「崩溃后重试创建成功（新建 worker、重新推演并落盘）」。载体说明：`tools/consolidation-evidence.mjs:1445-1450` 的菜单失败路径断言随 `b7224209` 改为行内 `.stale-read p.error[role="alert"]` 与「重试读取」，改动在载体提交 `844a502f`，不是未修改的父版脚本 |
| B26 M6 导出超限 | 超限前提醒；拒绝后本地存档仍可读写 | `tools/consolidation-evidence.mjs` B26（18 条）；单测 `tests/store/portable.test.ts:17`、`tests/ui/saves-share.test.ts:7,13` | 实测通过（A3 上限改判重写版 16 MiB 与 64 MiB，截图与本轮 manifest 对齐）：如「（a）存档页「分享」区直接可见上限说明（含指定句子）」「（a）截图前分享区上限说明在视口内（B26-01 拍入分享区）」「（b）超限导出失败给中文原因（世界过大，无法导出）」「（b）截图时分享区两条上限说明与失败提示同时在视口内（B26-02）」「（b）超限导出是纯读：失败后存档 hash/events/updated/revision 不变」「（c）失败后本地可存快照（快照 hash/events 与失败前一致）」「（d）被拒导入零写入（timelines/branches/chunks/mods 均为 0）」；截图对应：`B26-01-share-limit.png` 为分享区两条上限说明，`B26-02-export-too-large.png` 为分享区两上限与「世界过大，无法导出」失败提示 |

## 最终浏览器证据（2027-01-01）

- 起点与实跑头：合仓 R5 起点即本轮实跑头 `303d313326ec36ad329fc0a163c7de2a02768b06`（父卡 `t_f95e236e`（R5-T-INT）将 `wt/consolidation-r5-tests` 补回的测试 `cd738265991a95ab3751ead6dcdab589358b292e` 并入 `integration/consolidate-shinobi` 后的头，`ENGINE_VERSION=1.102.0`，分支 `wt/consolidation-r5-ev`）；实跑头 = `303d3133`，承载头 = 在 `303d3133` 之上仅含证据提交 `139a8e6b` 与本文件文档摘录提交的分支头（不改代码、测试与工具；精确 SHA 见卡 `t_7bd07ac5` 交接 metadata）。本轮 `02cfd898..303d3133` 只改 `tests/ui/saves-retry.test.ts`（+81 行），产品与工具代码相对 `033e6bcc` 未变；上一轮跑头 `9e95f705` 的旧包不再沿用（其 `manifest.md`/`run.log` 记的是旧头）。
- 门禁方式（过渡期手工等价，M5.5 未落地）：目标仓 `panyeung/ShinobiSim-Claude` 没有 `gate:merge`/`evidence:manifest`；本轮仍按过渡期手工等价方式收集证据——精确头 `npm run check`、实跑九项证据与八支专项脚本、目标仓 CI 必需检查 `Typecheck, lint, test, build, smoke`（strict，PR #428）。旧手工等价裁定（architect checkpoint #1438 对旧 head `9e95f705`）不继承至新头 `303d3133`，需 architect 在 `303d3133` 重新裁定；本卡只提供新头实跑证据，不声明门禁已通过。
- 证据目录：`artifacts/consolidation-playtest-2027-01-01/`（`manifest.md`、`run.log`、42 张 PNG）。`manifest.md` 与 `run.log` 由脚本生成或由实跑日志汇入，本表只摘录其结果。本轮重生成后 `manifest.md` 与 `run.log` 的头（`303d3133`）、分支（`wt/consolidation-r5-ev`）与动态实测值随新头更新；42 张文件名不变（`git diff --name-status 4a1de25a..303d3133 -- 'artifacts/consolidation-playtest-2027-01-01/'` 无 A/D/R）。PNG 差异两组口径：相对 `4a1de25a` 的历史变化共 10 张（`B08-01`、`B16-01`、`B25-01`、`B25-02`、`B25-04`、`B25-05`、`B25-06`、`B25-08`、`B26-02`、`B26-03`）；相对上一承载头 `02cfd898` 本轮重跑变化 10 张（`B01-03`、`B08-01`、`B20-01`、`B21-01`、`B25-01`、`B25-04`、`B25-05`、`B25-06`、`B26-02`、`B26-03`）。本轮重拍后 `B01-03`、`B20-01`、`B21-01` 与 `4a1de25a` 逐字节相同（不再计入历史差异），`B26-03` 本轮首次异于 `4a1de25a`；`B16-01`、`B25-02`、`B25-08` 本轮与 `02cfd898` 逐字节相同。
- 实跑命令与结果（均 `CHROMIUM_PATH` 指向本机 Chrome for Testing；不设 `EVIDENCE_URL`）：

| 命令 | 退出码 | 结果 |
|---|---|---|
| `npm run build` | 0 | `✓ built in 503ms` |
| `EVIDENCE_PORT=4391 node tools/consolidation-evidence.mjs --out artifacts/consolidation-playtest-2027-01-01` | 0 | 9/9 PASS，328 条断言（B01 53 / B08 20 / B11 17 / B16 19 / B18 54 / B20 13 / B21 108 / B25 26 / B26 18） |
| `EVIDENCE_PORT=4392 node tools/consolidation-smoke-saves.mjs` | 0 | 202 条断言，通过 202，失败 0 |
| `EVIDENCE_PORT=4393 node tools/consolidation-smoke-pace.mjs` | 0 | 97 条断言，通过 97，失败 0 |
| `EVIDENCE_PORT=4394 node tools/consolidation-smoke-branches.mjs` | 0 | 30 条断言，通过 30，失败 0 |
| `EVIDENCE_PORT=4395 node tools/consolidation-smoke-import.mjs` | 0 | 50 条断言，通过 50，失败 0 |
| `EVIDENCE_PORT=4396 node tools/consolidation-smoke-career.mjs` | 0 | 214 条断言，失败 0 |
| `EVIDENCE_PORT=4397 node tools/consolidation-smoke-world.mjs` | 0 | 102 条断言，失败 0 |
| `EVIDENCE_PORT=4398 node tools/consolidation-smoke-mystery.mjs` | 0 | 143 条断言，通过 143，失败 0 |
| `EVIDENCE_PORT=4399 node tools/consolidation-smoke-sandbox.mjs` | 0 | 50 条断言，通过 50，失败 0 |
| `npm run check` | 0 | 父卡 `t_f95e236e`（R5-T-INT）在同一精确头 `303d3133` 实跑（本卡未重跑整条）：`docs:check passed (139 Markdown files, 163 decisions, local links, README scripts)`；内容检查通过；图像检查通过，共 527 张；声音文件检查通过，共 22 个；typecheck、lint 无输出（退出 0）；`Test Files 159 passed (159)` / `Tests 1381 passed (1381)`；build 通过 |

- 端口说明：本轮使用卡面端口 4391–4399，无占用顺延，九项均首轮一次通过（无重试）。父卡 `t_f95e236e`（R5-T-INT）在同一精确头 `303d3133` 实跑 `npm run check` 退出 0（159 文件、1381 测试）与 `SMOKE_PORT=4590 npm run smoke:browser` 退出 0（383 条，一次通过）；本卡未改 `src/**` 与 `tools/browser-smoke.mjs`，未重跑 `smoke:browser`（见未验证）。
- #1438 补证清单（脚本提交 `e470333c`，不改产品代码、不删除或弱化既有断言）：
  - M10-01 带旧片段的冷启：`tools/consolidation-evidence.mjs` B21（89 → 108 条）对 `#/game/home`、`#/game/people`、`#/game/map`、`#/game/legacy`、`#/game/saves`、`#/game/person/3` 六个旧片段在已有两档时冷启，断言只见主菜单、2 个世界可列、可导入、可新建、无推进或换页控件、不自动开档、不重定向也不造旧路由无效地址提示，并断言显式打开后才进入主界面（截图 `B21-03-m10-01-explicit-open.png`）。
  - M10-02 同修订创建回包：`tools/consolidation-evidence.mjs` B01（31 → 53 条）用普通开局（第一代、start=0）与 60 月开局（五年之后、start=60）各自的真实 worker `create` 回包与同次 `command selectStart` 回包，按捕获到的同输入（同种子、小规模、同出生国）和同选人修订（revision 1）对独立引擎 `createWorld` / `execute(selectStart)` 逐项深等并跑 `verify()`，再把选人后导出按 A3 对齐（B01 实测 60 月 3333 条事件）。
  - M10-06 同一分支保存点刷新前后 A3 与非修复回退：`tools/consolidation-smoke-saves.mjs` 新增 M10-06 段 14 条，断言保存点记录分支/月/hash/事件，刷新前导出与保存点世界、历史逐项相等且符合 A3；刷新并显式打开同一分支后若未推进则再导出 A3 全等、分支头（月、修订、hash、事件、更新时刻）与全部分块及存档点未变、无「存档受损」自动恢复；随后推进并从「回到此刻」确认回退，断言分支头、历史和分块精确回到保存点、后续点被抹去且再导出 A3 全等。
  - B17 历史点「由此另开分支」：`tools/consolidation-smoke-saves.mjs` 新增 B17 段 23 条，先存历史点再推进并存后续点，随后由历史点另开新支，断言新支键不同于源分支、`from` 指向源分支与历史点月、新支停在点时的月/事件/hash、导出对点时 A3 全等；推进并重开源分支后断言源分支导出、头记录与历史分块、历史点与后续点均不变；补齐分支上限 4 的禁用与中文原因（「每条时间线最多 4 条分支，请先删除一条」）及被拒零写入，并补齐快照上限 4 的禁用与零写入。
  - B19 安装后真实规则可见：`tools/consolidation-smoke-saves.mjs` B19（19 → 26 条）把新建规则改名为「存档簇灯祭」并设每月必定触发，安装并建世界推进到 6 年 2 月后断言同档导出含 `rule_fired`（月 61、对象主角、`data.rule=mod-gap-saves:rule-1`），`world.mods[0]` 与嵌入包 `ref` 逐项相等、嵌入模组含该规则定义，编年史按文字「存档簇灯祭」筛得 1 条可见记录，刷新重开后再导出 A3 全等且规则触发事件仍与嵌入模组规则引用一致。
  - 文档摘录与截图：B16 进度摘录改为补证轮 manifest/run.log/B16-01 的「5 / 60 个月」（合仓 R4 与合仓 R5 复跑均为「4 / 60 个月」，见上文 B16 行）；B26 两条截图断言把分享区与失败提示纳入视口后再截图，`B26-01-share-limit.png` 对应分享区两条上限、`B26-02-export-too-large.png` 对应两上限与「世界过大，无法导出」提示；并补标「手工」等价门禁与实跑头。
- 证据脚本归属：补证轮脚本提交 `e470333c` 只改 `tools/consolidation-evidence.mjs` 与 `tools/consolidation-smoke-saves.mjs`（共 +532 行断言/夹具，未删旧断言）；`tools/consolidation-smoke-pace.mjs`、`consolidation-smoke-branches.mjs`、`consolidation-smoke-import.mjs` 未改。更早的载体提交（`844a502f` 对 B11/B25 断言、EVID-B `d8a38827` 对 B08/B20 A3 断言）仍在本线内。合仓 R3 轮未改任何 `tools/consolidation-*.mjs`：新头存档页重试、会话切换互斥与预期分支键行为下，saves（202 条）与 evidence B08（20 条）/B25（26 条）断言文本与条数保持原样通过，无需观察性适配；B25-04/05/06（worker 脚本加载失败忙碌、失败解除、重试成功）截图按新头行为重拍。合仓 R4 轮亦未改任何 `tools/consolidation-*.mjs`，产品与工具代码与 `033e6bcc` 相同（`4559cf4c..9e95f705` 仅 `tests/ui/saves-retry.test.ts`）；在补回测试的新头重跑后，saves（202 条）与 evidence 各项断言条数不变；本轮重拍使 `B08-01`、`B16-01`、`B20-01`、`B21-01`、`B25-01`、`B25-04`、`B25-05`、`B25-06`、`B26-02` 字节变化，上一轮已变的 `B01-03`、`B25-02`、`B25-08` 本轮与 `4559cf4c` 逐字节相同（相对 `4a1de25a` 仍为变化，合计 12 张）。合仓 R5 轮亦未改任何 `tools/consolidation-*.mjs`，产品与工具代码与 `033e6bcc` 相同（`02cfd898..303d3133` 仅 `tests/ui/saves-retry.test.ts`，+81 行）；在补回测试的新头重跑后，saves（202 条）与 evidence 各项断言条数不变；相对 `02cfd898` 本轮重拍使 10 张 PNG 字节变化（`B01-03`、`B08-01`、`B20-01`、`B21-01`、`B25-01`、`B25-04`、`B25-05`、`B25-06`、`B26-02`、`B26-03`），其中 `B01-03`、`B20-01`、`B21-01` 与 `4a1de25a` 逐字节相同、`B26-03` 首次异于 `4a1de25a`。
- 注入路径与真实浏览器点击的区分：`tests/ui/saves-retry.test.ts` 与 `tests/ui/worker-fault.test.ts` 用 `vi.stubGlobal('Worker', StubWorker)` 注入假 worker，再直接调用页面视图处理入口（如 `page.view.retry(当前渲染来源)`），**不是真实浏览器点击**，不能作为点击证据；`tools/consolidation-evidence.mjs` 的 B25/B26 故障与合成断言同样走注入路径（第二标签直写 IndexedDB `updated` 模拟另一处更新、`context.route` 延迟后中止 worker 脚本、worker 内 throw 模拟崩溃、合成超大档与拒收文件塞入文件输入），其「方式」列为 `fault-injection` 或 `staged`。真浏览器 DOM 交互断言来自 `tools/browser-smoke.mjs`（383 条，父卡 `t_f95e236e` 在同一精确头 `303d3133` 实跑 exit 0）与各 `tools/consolidation-smoke-*.mjs`（本轮实跑：saves 202、pace 97、branches 30、import 50、career 214、world 102、mystery 143、sandbox 50 条，均为真实点击、键盘与页面读写；其中 `consolidation-smoke-branches.mjs` 点击「重试读取」走菜单目录故障重试，与存档页 `page.view.retry` 不是同一分支）。
- 卫生：提交前对证据目录与脚本按卡面实跑本机绝对路径 grep，无输出；`run.log` 按 #1421 脱敏后已由 Git 跟踪（`.gitignore` 的 `*.log` 规则未改）。
- 未验证：只在指定 Chromium（chromium-1255）上跑，未测其它浏览器或真手机；`tests/ui/saves-retry.test.ts` 与 `tools/consolidation-evidence.mjs` B25/B26 的故障路径为 StubWorker 注入或页面层/线程入口层模拟（直写 IndexedDB、路由拦截、worker 内抛错），不声称真实浏览器点击、真机或真实断网；本卡未重跑 `smoke:browser`（父卡 `t_f95e236e`（R5-T-INT）在精确头 `303d3133` 实跑 383 条 exit 0；本轮 `02cfd898..303d3133` 只改 `tests/ui/saves-retry.test.ts`，未改 `src/**` 或 `tools/browser-smoke.mjs`，故未重跑）；未重跑整条 `npm run check`（父卡在同一精确头实跑 exit 0，见上表）；`docs/SHINOBI_CONSOLIDATION.md` 中「裁定等价」是验收判据，不是旧引擎行为逐条复刻。

## 旧计划 M10 §4 逐项结果（#1373）

来源为看板 `t_0abd71bc` 的裁定评论 #1373（登记即批准）。每行为该项唯一结论加真实证据：脚本断言原文，或单测 file:line。

| 项 | 结论 | 证据或裁定来源 |
|---|---|---|
| M10-01 | 范围外（旧引擎专属不照搬） | #1373 M10-01：无寻址会话页，免四个 hash 重定向；保留的安全检查沿用 B21 并由本轮补证，见 `artifacts/consolidation-playtest-2027-01-01/manifest.md` B21（108 条：逐一打开全部 16 页、无「专属页/换引擎/另开世界」控件、浏览不写世界；本轮新增六个旧片段 `#/game/home`、`#/game/people`、`#/game/map`、`#/game/legacy`、`#/game/saves`、`#/game/person/3` 冷启只见主菜单、列档/导入/新建、不自动开档、不重定向且不造无效地址提示、显式打开才进游戏） |
| M10-02 | 裁定等价（实测通过） | #1373 M10-02（按 A2/A3）：本轮补齐普通开局与 60 月开局各自真实创建回包（`tools/consolidation-evidence.mjs` B01（53 条，M10-02 段 22 条）与 B08（20 条））：断言原文「M10-02 普通开局 创建回包世界与历史深等独立引擎 createWorld（同输入 seed=m10-02-seed start=0 scale=small birth=s1，事件 1 条）」「M10-02 普通开局 同选人：浏览器 selectStart person=9 等于独立引擎预选主角」「M10-02 普通开局 选人同修订回包深等独立引擎 selectStart（revision 1，选人事件 1 条）」「M10-02 60 月开局 创建回包世界与历史深等独立引擎 createWorld（同输入 seed=m10-02-seed start=60 scale=small birth=s1，事件 3332 条）」「M10-02 60 月开局 选人后导出对独立引擎及 A3 全等（shinobi-world/1、engine 1.102.0、hash 71ee42e7da、world/events 深等、事件 3333 条且 id 连续）」；原断言「所选起始月落到 world.startMonth 与 world.month（60）」「B08 源导出包对 A3：原生 shinobi-world/1、当前引擎、独立重算 hashOf、events.length===nextEvent 且 id 按下标」 |
| M10-03 | 裁定等价（实测通过） | #1373 M10-03 与 #1421：`tools/consolidation-smoke-pace.mjs` M10-03（9 条）、`tools/consolidation-pace-direct-engine.mts`。断言原文「M10-03 推进前世界与历史同直接引擎对齐：同种子与开局参数 createWorld 后 selectStart（风见玄），独立重算 hash 与持久分支一致，事件 2 条」「M10-03 3 步均独立重算 hashOf(result.world) 并等于持久分支 hash」「M10-03 末月导出档与直接引擎 A3 全等：引擎 1.102.0、hash、world 深等、events 深等、原历史前缀加 3 步增量共 137 条」；修习路径直接对照 `tests/store/practice.test.ts:34-46` |
| M10-04 | 裁定等价（实测通过） | #1373 M10-04：`tools/consolidation-smoke-saves.mjs` M10-04（68 条）。断言原文「M10-04 角色所知已亲见人物 打开即查焦点在弹窗内（竹内昏）」「M10-04 角色所知已亲见人物 详情字段与同版世界锁定人物一致（竹内昏，年龄、家族、所在、正在、职业、伤病、归属）」「M10-04 点关闭后焦点回到原触发节点」「M10-04 按退出键后焦点回到原触发节点」「M10-04 角色所知未亲见人物不泄漏所在、活动与伤病（大庭小满：据说在炎阳（较可信，19 年 7 月），正在不清楚，伤病不清楚）」「M10-04 逝者行与详情的生死语义正确（相泽椿：已故／69 岁（已故））」「M10-04 查询缩页后仍在非默认分组、页段回到第 1 页且只列匹配人物（「风见冴」，1 人）」 |
| M10-05 | 确认缺失已修并有断言 | 修复 `4a1baed2`（GAPFIX-M05，编年史按可见人物身份筛选与有序分页）；单测 `tests/ui/chronicle-person.test.ts:68,79,89,120,128,156`；实测 `tools/consolidation-smoke-saves.mjs` M10-05（17 条）：「M10-05 人物选项为全部加 201 名当前视角可见人物」「M10-05 人物选项只写姓名（同名附中文区分），不显示内部编号」「M10-05 改选年份后分页重置，首批回到一百五十条（第 1 年，375 条）」「M10-05 改回全部后翻页有序前缀不重不漏，共 375 条（2 次翻页）」「M10-05 人物页每页一百条，翻页累计 279 人、不重不漏」 |
| M10-06 | 裁定等价（实测通过） | #1373 M10-06（按 A3/B08）：`tools/consolidation-evidence.mjs` B08（20 条）、本轮 `tools/consolidation-smoke-saves.mjs` M10-06（14 条）与 `tests/store/service.test.ts:128,225`。断言原文「刷新整页后从菜单继续，月份保持（1 年 2 月）」「刷新后本地快照仍在」「两份导出文件 world 深相等」；本轮补证「M10-06 刷新前导出与保存点逐项相等且符合 A3（world/events 深等、141 条、id 连续）」「M10-06 刷新后同一分支再导出与刷新前 A3 全等（hash/world/events 深等、141 条且 id 连续、engine 1.102.0）」「M10-06 刷新重开不是修复回退：分支月、修订、哈希、事件、更新时刻与历史分块均保持原样」「M10-06 非修复回退后再导出与保存点 A3 全等（world/events 深等、事件数与 nextEvent 一致、id 连续）」 |
| M10-07 | 裁定等价（实测通过） | #1373 M10-07（按 A3/B08）：`tools/consolidation-smoke-import.mjs` M10-07（24 条）与 evidence B08、B20 的 A3 断言。断言原文「M10-07 源导出 name 从 branch.timeline 查到时间线、branchName 对 branch.name（元数据世界甲／元数据支线）」「M10-07 源包、importWorld 的 Opened 与同选项再导出对 A3 全等（独立 hashOf、world/events 逐项深等、events.length===nextEvent 且 id 按下标、真实模组闭包 verify）」「M10-07 嵌入包逐项深等：再导出各 package 与源包逐项相等，ref 的 id/version/hash、world.mods 与分支 modKey 顺序一致」「M10-07 非空库新增 1 条时间线，旧时间线、分支、存档点、模组与历史分块键和记录逐项不变」「M10-07 裸包在未安装依赖的新库被拒并写明缺两个模组（缺少模组：mod-far-seasons 1.0.0、mod-last-well 1.0.0）」 |
| M10-08 | 确认缺失已修并有断言 | 修复 `ac30a0a4`（导入校验强制事件完整序列并拒绝零写入）、`9a277703`（新增测试与真浏览器导入冒烟）、`64e09893`（夹具适配完整事件序列）；单测 `tests/store/portable-events.test.ts:209,225,237`（含 fast-check 属性）；实测 `tools/consolidation-smoke-import.mjs`（50 条）：「截尾缺末条 显示中文原因含「历史记录不完整」」「删中间条 显示中文原因含「历史记录不完整」」「重复事件 显示中文原因含「历史记录不完整」」「乱序事件 显示中文原因含「历史记录不完整」」「篡改校验和 显示中文原因含「校验和不符」」「1 拒绝后既有世界可重开，导出档与导入前逐项相等（hash、engine、world、events、事件数 54）」「合法档导入后再次导出，世界与事件逐项相等（未因收紧被误拒或改写）」 |
| M10-09 | 裁定等价（实测通过） | #1373 M10-09：`tools/consolidation-smoke-saves.mjs` M10-09（9 条）。断言原文「M10-09 三百九十像素视口出现「更多」入口」「M10-09 触控点击「关闭」后「更多页面」弹窗立即消失」「M10-09 触控关闭「更多页面」后当前页导航、标题与页面状态不变」「M10-09 再次触控同一入口确实重开具名弹窗「更多页面」（触控模拟）」。键盘回焦另见 M10-04「按退出键后焦点回到原触发节点」；触控是模拟，不写成真机测试 |
| M10-10 | 范围外（旧引擎专属不照搬） | #1373 M10-10：单引擎无 legacy.html 切引擎；真正离档后另一标签可取得同分支锁由 M10-13 与 B25 断言覆盖 |
| M10-11 | 确认缺失已修并有断言 | 修复 `894932c7`（预览空白标题兜底与对话框读屏名）；单测 `tests/ui/life-editor-name.test.ts:9,19`；实测 `tools/consolidation-smoke-saves.mjs` M10-11（16 条）：「M10-11 清空标题后预览对话框读屏名为「人生事件预览」」「M10-11 全角与半角空白标题同样回退到「人生事件预览」」「M10-11 正常标题的预览对话框读屏名为该标题」「M10-11 删除分支的确认区读屏名为「确认」」「M10-11 人物详情弹窗读屏名为人物姓名「风见透」」「M10-11 「更多页面」弹窗读屏名为「更多页面」」；`tools/consolidation-smoke-sandbox.mjs`「M10-11 沙盒应用为行内确认组：group 名为「确认」，写明存档会永久标记为沙盒，含确定与算了且不是模态」；`tools/browser-smoke.mjs`「M10-11 交锋弹窗以计算可访问名「亲自指挥」唯一可见」「M10-11 粘贴连环故事弹窗以计算可访问名唯一可见」「M10-11 修改连环故事弹窗以计算可访问名唯一可见」 |
| M10-12 | 裁定等价（实测通过） | #1373 M10-12：`tools/consolidation-smoke-career.mjs` M10-12（25 条，并入 B09 段）。断言原文「M10-12 设置里关闭全部可选中断、亲自指挥并保持不关注（勾选 0，manual false，watched「不关注」）」「M10-12 真实 advance 请求参数为 interrupts:[]、manual:false、watched:null、months:600」「M10-12 触发交接那一笔从真实服务回包早停：0 < 23 < 600，未取消，reasons=["succession"]」「M10-12 同快照同请求引擎复核与真实服务回包一致（months 23/23，reasons ["succession"]/["succession"]）」「M10-12 近况报告写过去了 1 年 11 个月」「M10-12 负例（布置）走满 12 月且无 succession 或早停、无其他强停（reasons=[]，同快照引擎复核一致）」 |
| M10-13 | 裁定等价（实测通过） | #1373 M10-13 与 #1421：`tools/consolidation-smoke-pace.mjs` M10-13（34 条）、`tests/store/session.test.ts:31,48,72,108,128,142`、`tests/ui/worker-fault.test.ts:93`。断言原文「M10-13 持有者占用时旧页打开被拒并给中文原因：这个世界正在另一个标签页中打开」「M10-13 旧页陈旧删除确认被拒并给中文原因：世界存档已有变动，未删除。请核对最新列表。」「M10-13 旧页刷新重开导出档与持有者最新档 A3 全等（hash/world/events 深等、事件 95 条且 id 连续）」「M10-13 在真实线程 1 的原 onmessage 入口扣住 A 推进终包：请求号 9、方法 advance、参数月数 1……」「M10-13 旧包交回前后 B 界面不变：月 2、人物与分支行「1 年 3 月江口星野，主线」、报告标题「过去的 1 个月」与事件内容（消息区 282 字）一致，忙态 0、推进控件可用」「M10-13 旧包未覆盖库中 B 分支（键 3b5a245f-1377-4537-9034-995df4f93a89/main、hash 98d60b431e、月 2、revision 3）与 A 分支，交回瞬间桥接回包数 23→23 无新增」「M10-13 活 B 真包正常更新：界面月 2→3、持久分支月 3、revision 3→4、hash 98d60b431e→550dc043c8、回包 1 月未取消」 |
| M10-14 | 确认缺失已修并有断言 | 修复 `b7224209`（目录故障恢复与重试）；单测 `tests/store/directory-fault.test.ts:144,183`（含 fast-check 属性）；实测 `tools/consolidation-smoke-branches.mjs` M10-14（12 条）：「M10-14 首次读取失败显示失败对象与影响：读取世界列表失败：读取世界列表失败（注入）。列表可能不是最新。」「M10-14 首次读取失败不冒充空库也不停在正在读取」「M10-14 首次读取失败时开始新世界、导入世界文件与模组仍可用」「M10-14 点击重试读取后世界列表恢复且错误消失」「M10-14 删除失败在通知区显示中文原因」「M10-14 读取世界列表失败保留上次列表并标已过期」「M10-14 删除事务中止时显示中文原因：删除事务失败（注入）」「M10-14 删除事务中止后原项与数据仍在」「M10-14 重试删除后只删目标，另一世界保留」 |

## 八个确认缺失项的修复记录

下列提交均已在当前候选线内（起点 `63074b39` 及其后的本卡证据提交 `e470333c`；由 `git log --oneline --no-merges 46b4736e..HEAD` 与 `git merge-base --is-ancestor` 核对）。每项都能指到真实断言。

| 项 | 修复提交 | 对应断言与证据 |
|---|---|---|
| M10-05 | `4a1baed2`（GAPFIX-M05：编年史按可见人物身份筛选与有序分页） | 单测 `tests/ui/chronicle-person.test.ts:68,89,128`；`tools/consolidation-smoke-saves.mjs` M10-05 17 条，如「M10-05 选定主题「人生」后条数为 1 条」「M10-05 叠加查找文字后所有显示记录都含查找文字且都在所选年份（交集）」 |
| M10-08 | `ac30a0a4`、`9a277703`、`64e09893`（GAPFIX-M08：导入强制事件完整序列、拒绝零写入、夹具适配） | 单测 `tests/store/portable-events.test.ts:209,225,237`（属性测试覆盖任意违反完整序列或引用的组合被拒且零写入）；`tools/consolidation-smoke-import.mjs` 50 条，如「1 拒绝后既有世界可重开，导出档与导入前逐项相等（hash、engine、world、events、事件数 54）」「合法档导入成功并打开，月份与导出时一致（1 年 2 月）」 |
| M10-11 | `894932c7`（GAPFIX-M11：预览空白标题兜底与对话框读屏名） | 单测 `tests/ui/life-editor-name.test.ts:9,19`；`tools/consolidation-smoke-saves.mjs` M10-11 16 条，如「M10-11 清空标题后预览对话框读屏名为「人生事件预览」」；`tools/consolidation-smoke-sandbox.mjs`「M10-11 沙盒应用为行内确认组：group 名为「确认」」；`tools/browser-smoke.mjs`「M10-11 交锋弹窗以计算可访问名「亲自指挥」唯一可见」 |
| M10-14 | `b7224209`（GAPFIX-STORE：目录故障恢复与重试） | 单测 `tests/store/directory-fault.test.ts:144,183`；`tools/consolidation-smoke-branches.mjs` M10-14 12 条，如「M10-14 首次读取失败时开始新世界、导入世界文件与模组仍可用」「M10-14 重试删除后只删目标，另一世界保留」 |
| B10 | `ea69fd0d`（GAPFIX-UI：发布方撤回与逃脱成算同源，review `t_2880b44a` APPROVE） | 单测 `tests/engine/escape-chance.test.ts:33,69,85`、`tests/engine/withdraw-contract.test.ts:113,234`；`tools/consolidation-smoke-career.mjs` B10 段 40 条，如「B10 成功逃脱事件 chance 与页面显示的成算精确同源（45%，4500 基点）」「B10 逃脱失败后同月不能重试并给出中文原因（本月已经做过了）」 |
| B17 | `bfe4cb50`（GAPFIX-STORE：分支根父删保护） | 单测 `tests/store/branch-protect.test.ts:138,157,181,197,224`；`tools/consolidation-smoke-branches.mjs` B17 11 条，如「B17 根改名后仍按 from 判根，显示「主线分支不能删除」」；`tools/consolidation-smoke-saves.mjs` B17 17 条，如「B17 分支被另一标签页占用时拒删并给出中文原因：这条分支正在另一个标签页中打开」 |
| B19 | `87778119`（GAPFIX-STORE：模组引用卸载禁用与事务内复核） | 单测 `tests/store/mod-reference.test.ts:97,131,180`；`tools/consolidation-smoke-branches.mjs` B19 6 条，如「B19 点击禁用的卸载入口不发任何请求」「B19 删掉引用世界后卸载入口恢复可用」；`tools/consolidation-smoke-saves.mjs` B19 19 条，如「B19 模组固定项点击前禁用：剧本固定种子已填入且不可编辑、不能换种子」 |
| B23 | `ccb074f8`、`a5be3473`（GAPFIX-B23：设置页沙盒入口默认隐藏、影响提示、关注身故暂停） | 单测 `tests/engine/watched-pause.test.ts:22,48,77,92`、`tests/ui/sandbox-entry.test.ts:31,55,76,93`；`tools/consolidation-smoke-sandbox.mjs` 50 条，如「B23 关闭开关立即隐藏操作控件并卸载挂起的「确定」「算了」」「B23 暂停缘由定位到该人当月真实 death 事件（event-154）」 |

## 独立工作包与切换顺序

1. **基线浏览器阻塞**：单独复现模组引用撤销差异。优先对比 macOS 输入事件与 CI 路径，写最小失败测试，不跳过断言。和下面的只读功能对照可并行。
2. **公共契约裁定**：先决定单引擎下历史起点、Legends 目录、授权和存档的等价要求。为 B01、B08、B11、B16、B18、B20、B21、B25、B26 落明确验收，不另引入旧引擎。其余可独立验证的模块不等裁定。
3. **并行验收与移植**：分别为「生涯与交锋」「天下与秘境」「存档、模组与恢复」建立只改本模块的 worktree。已有实现先补精确测试，不重复造功能；确认缺口再移植。共享接口先定再派下游。
4. **单队列合入**：工作包逐个进隔离集成分支，更新基线后重验。继续保留 M11 之外的 Claude 内容、图像、Issue 和 PR。旧 M10 遗留验收（旧计划 §4）另逐条映射：路由回退、原生保存证据、人物与编年史、触控与无障碍、锁释放、真正暂停理由、迟到消息、目录错误恢复。旧版专属架构的条款须有等价裁决。
5. **门禁与切换**：在当前精确候选提交重新跑全量和浏览器验收。关键差异清零或获得裁定后，保留架构终审与 Astra `high` 二审，再通过受保护 PR 合入。合并不是交付：核对 Pages 线上版本和关键流程后才切工作入口。旧仓和旧站继续作为退路，不删分支、不关 PR。旧存档兼容没有通过就继续提供旧版入口。

## 裁定记录（architect t_c3634634，基线 e44da86c）

本节只摘要 architect 卡 `t_c3634634` 评论 #1341 的必裁三项与逐项裁定，基线为重写版 `e44da86c`（唯一引擎 `ENGINE_VERSION=1.102.0`）。表中末尾指向本节的行以本节裁定为准；本记录写的是裁定与不变式，不代表浏览器验收已通过。

### A1 授权（B11）

- 重写版「授权」是官职委托（`Delegation`），不是旧 M6 的 office-scoped 权限清单弹窗。
- 条目形状：`{id, settlement, from, to, permissions(sorted), until}`；`permissions` 为非空子集 `{spend, contract, command}`（分别为动用存量、发布合约、看管俘虏），落库时排序去重。
- 委托资格：只有该定居点现任官职持有者（`office(sim, actor).settlement === settlement`）可委托；受托人须是另一名在世成年人；时长整数 1 到 60 月。
- 数量与期限：同一 `(to, settlement)` 只允许一条，全局最多 32 条；`until = 委托当月 + months`。
- 到期与失效：每月政治阶段保留 `until >= 当月` 且 `from` 仍持有该定居点官职的条目，到期月仍有效、次月消除；失去官职、辞职，或 `from`、受托人死亡即删除。
- 权限生效：`sim.can(person, permission, settlement)` 对官职持有者恒真；否则须存在 `to === person`、`settlement` 相符且 `permissions` 含该权限的委托；`can()` 不读界面偏好。
- 界面落点：合约页「治理」区（不照搬旧 `family.tsx` 归属）。委托后列表出现「代理人 代理 定居点：权限中文，到 月」，收回后立即消失，过月到到期次月消失，辞职或失去官职后消失；无权操作被拒并给中文原因（`NO_AUTHORITY`）；页面只用人物和地名，不显示 `id` 或原始编号。
- 裁定：既有等价。行为级单测与浏览器证据缺口见下文工作包（补测 W3、浏览器证据 E1）。

### A2 历史起点与 Legends（B16/B18）

- 历史起点：`START_MONTHS = [0, 60, 120, 180, 240]`，由月 0 真实引擎逐月推演到 N，进度回调 `onProgress(done, total=N)`；界面可节流（超过 60ms 或最后一个月才回调，不保证每月一帧），须显示已完成与总月数且可取消。
- 取消：丢弃内存推演，不写 timeline、branch、chunk（零写入）；重试结果与同步 `createWorld` 逐字一致。
- 剧本自带 `start` 时由剧本决定并在菜单只读显示，不报互斥错误。
- Legends：不照搬旧「六类单索引页 + 缺档说明」；等价验收是六类各有只读浏览（目录、详情、说明，无内部编号，全知视角下可看全）：
  - 人物：`people`（100/页分页加筛选）加 `person` 详情
  - 家族：`family`（各大家族加家族树）
  - 地点：`map`（省份、定居点、遗迹明细）加 `lore` 风物志
  - 技法：`skills`（已会加本族、本国、血脉可及的「尚未领会」加门槛说明）
  - 器物：`mystery`（全知视角列全部文物，默认只清楚手中物）
  - 事件：`chronicle`（年份、主题、文字、只看与我有关、略去琐事，150/页「再往前读、再往后翻」）
- 「缺档说明」判旧引擎专属不适用：重写版自第 0 月保存完整历史（无地板、不截断）；替代表达已有编年史与人物页 `Explain`、风物志锁定段 `hint`、文物 `Explain`。
- 世界全部技法目录明确不照搬：技法有族、国、血脉秘传门槛，全知视角也不全列；不新增全知技法清单。
- 数据不变式：六类入口全为只读派生视图，不写世界、不写存档、不加世界字段、不改引擎版本；页面文本不出现 `p1`、`o0`、`a0`、事件 id、`shinobi-m\d`、`character_[0-9a-f]{6}` 等内部编号。
- 裁定：既有等价（统一 Legends 页、缺档说明与世界全部技法目录判旧引擎专属不照搬）。

### A3 可携存档与上限（B08/B20/B26）

- 格式：`shinobi-world` + `formatVersion: 1` + gzip 单文件，载荷 `{format, formatVersion, engine, name, branchName, hash: hashOf(world), world, events, mods}`，`mods` 条目为 `{ref, package|null}`。
- 导入校验顺序：压缩大小不超过 16 MiB → 解压途中计数不超过 64 MiB → JSON 与格式 → `otherLine` 拒绝另一条线 → schema（`events <= 500000`、文件内 `mods <= 16`）→ `engine === ENGINE_VERSION`（否则 `ENGINE_MISMATCH`）→ `hash === hashOf(world)`（否则 `HASH_MISMATCH`）→ 模组闭包（缺包 `MISSING_MODS`，`modKey = id@version#hash.slice(7)`）→ `verify()`（dangling people、不变量、事件 id 连续、月份与引用）。
- 全部通过才写入，导入总是新增时间线、不覆盖既有；导出是纯读，不写库、不改会话。
- 不新增独立 history checksum 字段；历史等价用「事件数 + `events` 深度相等 + 事件 id 连续 + `verify()`」表达。
- 上限冻结：压缩文件 16 MiB（`MAX_FILE`）、解压文本 64 MiB（`MAX_TEXT`）、导入事件 500,000、文件内模组 16。不沿用旧 M6 的 8 MiB 上限。
- 不迁移、不读取旧存档，不宣布旧存档兼容；`upgrade()` 只处理重写版引擎档。
- 裁定：既有等价；B26「超限前提醒、上限说明」确认缺失（见下文工作包）。

### 逐项裁定摘要

| 场景 | 裁定 | 说明 |
|---|---|---|
| B01 新建生涯与天下，选职业 | 既有等价（两项判旧引擎专属不照搬） | 双玩法与双引擎、初始职业不照搬；职业改为后天职业资格 |
| B08 保存、刷新、继续、导出、新 profile 导入 | 既有等价（独立 history checksum 不照搬） | 状态、事件序列、事件数按重写版原生字段比对；见 A3 |
| B11 授权与撤销 | 既有等价 | 见 A1；缺行为级单测与浏览器证据 |
| B16 历史起点新建，中途取消，再完成一次 | 既有等价 | 见 A2；「完成后 Legends 可读」按 B18 重映射 |
| B18 Legends 六类 | 等价入口重映射（统一 Legends 页与缺档说明判旧引擎专属不照搬） | 见 A2；世界全部技法目录不照搬；`chronicle` 按 A2 映射后可用 |
| B20 缺模组的新 profile 导入，再装包重试 | 既有等价 | 缺包拒绝先于写入；缺浏览器 staged 证据 |
| B21 在每种玩法打开对方专属页 | 旧引擎专属不照搬 | 单引擎无专属页与换引擎；保留「缺前提给说明、不静默换世界」 |
| B25 两标签页锁、换引擎、worker 崩溃、块加载失败 | 两项既有等价、两项判旧引擎专属不照搬、一项确认缺失 | 两标签页锁与编辑器懒块等价；换引擎与路由懒块不照搬；worker 崩溃确认缺失 |
| B26 M6 导出超限 | 上限改判重写版，超限提醒确认缺失，拒绝后仍可存读既有等价 | 见 A3；上限说明缺失见下文工作包 |

两处确认缺失：B25 worker 崩溃错误传播与重试，B26 存档页上限说明。

四组补测（B11、B20、B26、B16）已拆为后续独立工作包。见看板 work package：W0 浏览器冒烟补丁审查 `t_07270d33`，W1 worker 崩溃与重试 `t_64b85960`，W2 存档页上限说明 `t_c2a3fdf1`，W3 补测 `t_868b28db`，W4 本文档 `t_cf90ed9c`，INT-1 单写入者合并 `t_e70938ca`，E1 真实浏览器证据包 `t_b59d907b`（九项 B 的真浏览器证据见「最终浏览器证据（2027-01-01）」）。裁定来源：architect 卡 `t_c3634634`（评论 #1341）。
