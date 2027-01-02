# 合仓 E1 · 重写基线真实浏览器验收证据包

- 运行日期：2027-01-01
- 工作树：仓库根（相对）
- 分支：`wt/b08-snapshot-read`
- 本轮 HEAD：`aff9ac2340e9b0469a8dee55f54b4a618a614aa0`
- 唯一引擎版本（`ENGINE_VERSION`）：`1.103.0`
- 上限口径（读取自 src/store/portable.ts）：MAX_FILE = 16777216 字节，MAX_TEXT = 67108864 字节
- 浏览器：`playwright chromium`
- Node：`v26.15.1`
- 运行命令：`CHROMIUM_PATH=… node tools/consolidation-evidence.mjs --out artifacts/b08-hardening-2027-01-01/full`
- 运行日志：`run.log`
- 总判定：**通过**（通过 9/9）

> 本文件由 `tools/consolidation-evidence.mjs` 生成，请勿手改结果字段。

## 汇总

| 项 | 判定 | 方式 | 截图 | 说明 |
|---|---|---|---|---|
| B01 | PASS | natural | 5 | 53 条断言通过 |
| B08 | PASS | natural | 4 | 28 条断言通过 |
| B11 | PASS | natural + staged（越权拒绝夹具） | 4 | 17 条断言通过 |
| B16 | PASS | natural | 5 | 19 条断言通过 |
| B18 | PASS | natural | 7 | 54 条断言通过 |
| B20 | PASS | staged（合成夹具：自带剧本包世界未内嵌导出） | 1 | 13 条断言通过 |
| B21 | PASS | natural | 3 | 108 条断言通过 |
| B25 | PASS | fault-injection | 10 | 26 条断言通过 |
| B26 | PASS | staged（合成超大档与拒收文件） | 4 | 18 条断言通过 |

## B01 新建生涯与天下，选定开局

- 判定：**PASS**
- 方式：natural
- 断言清单（对应驱动代码）：
  - [x] 创建页回显起始月、规模与「创建后选择主角」
  - [x] 创建页没有引擎代号或引擎选择器
  - [x] 创建页没有引擎选择器与初始职业下拉
  - [x] 选人屏 (choosingStart) 不给推进与换页（D146）
  - [x] 选人屏列出五种开局方式
  - [x] 选人屏没有引擎代号
  - [x] 选人屏没有引擎选择器与初始职业下拉
  - [x] 自定点数在限额内
  - [x] 选定开局方式后进入游戏主界面
  - [x] 人物页显示所选姓名
  - [x] 人物页显示所选家族
  - [x] 人物页显示所选血脉
  - [x] 人物页显示所选年龄（300 月 = 25 岁）
  - [x] 人物页显示所选天赋（忍术 A、体术 A）
  - [x] 人物页显示技能与境界
  - [x] world.engine === ENGINE_VERSION（1.103.0）
  - [x] world.player.chosen === true 且为所选人物
  - [x] 所选起始月落到 world.startMonth 与 world.month（60）
  - [x] 所选规模落到 world.scale（small）
  - [x] 所选家族与血脉落到人物
  - [x] 所选年龄落到人物（300 月）
  - [x] 所选天赋落到人物（A = 4）
  - [x] 所选技能经验落到人物
  - [x] 所选出生国落到主角国籍
  - [x] 所选模组落到 world.mods
  - [x] 选剧本后「从何时开始」改为只读
  - [x] 剧本下拉选中自带剧本
  - [x] 剧本开局摘要显示剧本、指定月份与按剧本进入故事
  - [x] 剧本落到 world.scenario
  - [x] 剧本指定起始月落到 world.startMonth（60）
  - [x] 剧本包落到 world.mods
  - [x] M10-02 普通开局 取到这次浏览器真实创建回包（直接用风见忍开始）
  - [x] M10-02 普通开局 同输入创建回包：起始月 0 落到回包 world.startMonth 与 world.month
  - [x] M10-02 普通开局 创建回包世界与历史深等独立引擎 createWorld（同输入 seed=m10-02-seed start=0 scale=small birth=s1，事件 1 条）
  - [x] M10-02 普通开局 创建回包同修订：revision=0、引擎 1.103.0、主角 id=9 与独立引擎一致
  - [x] M10-02 普通开局 创建回包记录一致：branch.events=1、events.length===nextEvent（1）、id 连续且主角为 风见忍
  - [x] M10-02 普通开局 取到这次浏览器真实选人回包（selectStart）
  - [x] M10-02 普通开局 同选人：浏览器 selectStart person=9 等于独立引擎预选主角
  - [x] M10-02 普通开局 选人同修订回包深等独立引擎 selectStart（revision 1，选人事件 1 条）
  - [x] M10-02 普通开局 选人后历史前缀一致（创建 1 + 选人 1 = 2 条 === nextEvent，chosen=true）
  - [x] M10-02 普通开局 独立 verify() 通过（同版世界与完整历史）
  - [x] M10-02 普通开局 选人后导出对独立引擎及 A3 全等（shinobi-world/1、engine 1.103.0、hash e09185dc5c、world/events 深等、事件 2 条且 id 连续）
  - [x] M10-02 60 月开局 取到这次浏览器真实创建回包（直接用川濑薰开始）
  - [x] M10-02 60 月开局 同输入创建回包：起始月 60 落到回包 world.startMonth 与 world.month
  - [x] M10-02 60 月开局 创建回包世界与历史深等独立引擎 createWorld（同输入 seed=m10-02-seed start=60 scale=small birth=s1，事件 3332 条）
  - [x] M10-02 60 月开局 创建回包同修订：revision=0、引擎 1.103.0、主角 id=15 与独立引擎一致
  - [x] M10-02 60 月开局 创建回包记录一致：branch.events=3332、events.length===nextEvent（3332）、id 连续且主角为 川濑薰
  - [x] M10-02 60 月开局 取到这次浏览器真实选人回包（selectStart）
  - [x] M10-02 60 月开局 同选人：浏览器 selectStart person=15 等于独立引擎预选主角
  - [x] M10-02 60 月开局 选人同修订回包深等独立引擎 selectStart（revision 1，选人事件 1 条）
  - [x] M10-02 60 月开局 选人后历史前缀一致（创建 3332 + 选人 1 = 3333 条 === nextEvent，chosen=true）
  - [x] M10-02 60 月开局 独立 verify() 通过（同版世界与完整历史）
  - [x] M10-02 60 月开局 选人后导出对独立引擎及 A3 全等（shinobi-world/1、engine 1.103.0、hash 1f76aa560c、world/events 深等、事件 3333 条且 id 连续）
- 关键实测值：
```json
{
  "createPageSummary": "自由开局，6 年 1 月，小规模世界。创建后选择主角。",
  "creationPoints": "已用 56 / 100 点",
  "exportBytes": 141381,
  "worldEngine": "1.103.0",
  "playerName": "B01测试者",
  "startMonth": 60,
  "scale": "small",
  "playerNation": "n1",
  "worldMods": [
    {
      "id": "mod-far-seasons",
      "version": "1.0.0",
      "hash": "sha256:f10ddd0e803de8929c2ba6eead381c36dd058869180555d5067eb7a87dbe2688"
    }
  ],
  "scenarioStartLabel": "五年之后",
  "scenarioSelected": "赤沙的最后一口井",
  "scenarioWorld": {
    "id": "mod-last-well:last-well",
    "startMonth": 60,
    "mods": [
      "mod-last-well"
    ]
  },
  "m10_02_0": {
    "start": 0,
    "events": 2,
    "revision": 1,
    "hash": "e09185dc5ced4244c184eb4eaf4e34feec85c7931dbd56be45404c09a6da30e5",
    "preset": "直接用风见忍开始",
    "player": "风见忍"
  },
  "m10_02_60": {
    "start": 60,
    "events": 3333,
    "revision": 1,
    "hash": "1f76aa560c46ff7192354fc2fabe715262ebdecba7b726b4650449174fac0812",
    "preset": "直接用川濑薰开始",
    "player": "川濑薰"
  }
}
```
- 截图：
  - [B01-01-new-form.png](./B01-01-new-form.png)
  - [B01-02-start-screen.png](./B01-02-start-screen.png)
  - [B01-03-person-sheet.png](./B01-03-person-sheet.png)
  - [B01-04-after-create.png](./B01-04-after-create.png)
  - [B01-05-scenario-form.png](./B01-05-scenario-form.png)
- 备注：
  - 无
- 未验证点：
  - 未在真手机上重走；剧本开局直接进入游戏，未在剧本世界里再走选人屏（裁定：剧本自带主角语义）

## B08 保存、刷新、继续、导出、新 profile 导入

- 判定：**PASS**
- 方式：natural
- 断言清单（对应驱动代码）：
  - [x] 界面过月成功（1 年 1 月 → 1 年 2 月）
  - [x] 保存快照后 IndexedDB points 里恰有一条名为「B08快照」的点（实际 1 条）
  - [x] B08 当前只有一条分支记录可作为当前分支身份（实际 1 条）
  - [x] 保存时捕获的快照身份属于当前分支（branch=30936c04-34a4-4090-984d-dd2fece36a97/main，kind=snapshot，key=30936c04-34a4-4090-984d-dd2fece36a97/main/db880a73-17f3-4d9e-ad60-af4ad241dabd）
  - [x] 快照身份的 month 与界面 monthIndexOf 一致（month=1，界面「1 年 2 月」monthIndexOf=1）
  - [x] 快照身份的 events/hash 等于当前分支头（events=46，hash=3032ac726b）
  - [x] 刷新整页后从菜单继续，月份保持（1 年 2 月）
  - [x] 继续后主角仍在位（雷藤碧）
  - [x] 刷新后 #snapshots 出现身份匹配行（快照「B08快照」，1 年 2 月）
  - [x] 刷新后存档页没有 #saves-error
  - [x] 刷新后回读 IndexedDB，points 里仍有保存时 key 的真实快照点（key=30936c04-34a4-4090-984d-dd2fece36a97/main/db880a73-17f3-4d9e-ad60-af4ad241dabd）
  - [x] 刷新后回读 IndexedDB，快照点的 branch/kind/name/month/events/hash 与保存时身份逐项一致（branch=30936c04-34a4-4090-984d-dd2fece36a97/main，month=1，events=46，hash=3032ac726b）
  - [x] 导出文件为 shinobi-world v1 gzip JSON
  - [x] 导出文件 hash === hashOf(world)
  - [x] 导出文件 engine 与 world.engine 都是唯一引擎版本
  - [x] events.length 与 world.nextEvent 相符
  - [x] B08 源导出包对 A3：原生 shinobi-world/1、当前引擎、独立重算 hashOf、events.length===nextEvent 且 id 按下标
  - [x] B08 元数据：导出 name 等于 branch.timeline 查到的世界名、branchName 等于 branch.name（B08世界／主线）
  - [x] 新 profile 导入后可打开，月份一致（1 年 2 月）
  - [x] 两份导出文件 hash 相等
  - [x] 两份导出文件 engine 相等且为 ENGINE_VERSION
  - [x] 两份导出文件 events.length 相等（46）
  - [x] 两份导出文件 events 数组 JSON 深相等
  - [x] 两份导出文件 events 序列化逐字节相同
  - [x] 两份导出文件 world 深相等
  - [x] B08 新 profile 再导出对 A3：原生 shinobi-world/1、当前引擎、独立重算 hashOf、events.length===nextEvent 且 id 按下标
  - [x] B08 新 profile 导入后时间线名与分支名一致，name 从 branch.timeline 查到（B08世界／主线）
  - [x] 新 profile 导入后可推进（1 年 2 月 → 1 年 3 月）
- 关键实测值：
```json
{
  "engineVersion": "1.103.0",
  "b08SnapshotPointsByName": 1,
  "b08IdentityKey": "30936c04-34a4-4090-984d-dd2fece36a97/main/db880a73-17f3-4d9e-ad60-af4ad241dabd",
  "b08IdentityBranch": "30936c04-34a4-4090-984d-dd2fece36a97/main",
  "b08IdentityKind": "snapshot",
  "b08IdentityName": "B08快照",
  "b08IdentityMonth": 1,
  "b08IdentityEvents": 46,
  "b08IdentityHash": "3032ac726be56457445e5d9712ea466f9011ca0c447332e63e8a47dc65fbc349",
  "b08ContainerMs": 168,
  "b08FirstLiMs": 380,
  "b08FirstRowMs": 380,
  "b08ErrorSeenMs": null,
  "b08RowWaitMs": 391,
  "b08OldAssertionAtContainer": false,
  "b08OldAssertionFalseNegative": true,
  "b08SavesErrorShown": false,
  "b08MatchedRows": 1,
  "b08MatchedRow": "B08快照 1 年 2 月，保存于 2027年1月1日 17:14 由此另开分支 回到此刻 删除",
  "exportABytes": 38400,
  "exportAEvents": 46,
  "exportAHash": "3032ac726be56457445e5d9712ea466f9011ca0c447332e63e8a47dc65fbc349",
  "exportAEngine": "1.103.0",
  "exportAFilename": "B08世界-主线-1.shinobi",
  "exportBBytes": 38639,
  "exportBEvents": 46,
  "exportBHash": "3032ac726be56457445e5d9712ea466f9011ca0c447332e63e8a47dc65fbc349",
  "exportBEngine": "1.103.0"
}
```
- 截图：
  - [B08-01-saves-before-reload.png](./B08-01-saves-before-reload.png)
  - [B08-02-saves-after-reload-snapshot-row.png](./B08-02-saves-after-reload-snapshot-row.png)
  - [B08-03-fresh-profile-menu.png](./B08-03-fresh-profile-menu.png)
  - [B08-04-imported-profile.png](./B08-04-imported-profile.png)
- 备注：
  - 无
- 未验证点：
  - 未在不同浏览器内核或跨设备上验证；未验证旧版存档导入（不承诺兼容）

## B11 授权与撤销

- 判定：**PASS**
- 方式：natural + staged（越权拒绝夹具）
- 断言清单（对应驱动代码）：
  - [x] 选人屏可选到现任官职持有者（江口勇）：江口勇，25 岁，无家族，风见原
  - [x] 以官职持有者身份进入游戏
  - [x] 合约页有「治理」区
  - [x] 治理区有可托付的成年人（35 人）
  - [x] 列表出现「风见砚 代理黄坳里：发布合约，撤回未接的合约、动用存量，到6 年 2 月」
  - [x] 委任记录权限排序去重且 until = 当月 + 月数
  - [x] 「收回」后委托立即从列表消失
  - [x] 收回后 world.delegations 为空
  - [x] 到到期月（6 年 2 月）委托仍有效
  - [x] 到期月列表仍显示原到期月
  - [x] 到期次月（6 年 3 月）委托消失
  - [x] 到期次月 world.delegations 为空
  - [x] 夹具可找到其他现任官职持有者
  - [x] 无官职者点「委托」被拒并给中文原因「你没有这项权限」（NO_AUTHORITY）
  - [x] 只有发布合约权限时「调拨」被拒并给中文原因「你没有这项权限」（NO_AUTHORITY）
  - [x] 有发布合约权限时「发布」不报无权
  - [x] 入权夹具导入后世界哈希与夹具一致（世界未被替换）
- 关键实测值：
```json
{
  "engineVersion": "1.103.0",
  "governanceSettlement": "黄坳里",
  "permissionOptions": [
    "动用存量",
    "发布合约，撤回未接的合约",
    "看管俘虏"
  ],
  "delegateMonths": 1,
  "delegationRow": "风见砚 代理黄坳里：发布合约，撤回未接的合约、动用存量，到6 年 2 月\n收回",
  "delegationSaved": [
    {
      "id": "d895",
      "settlement": "se3",
      "from": 120,
      "to": 0,
      "permissions": [
        "contract",
        "spend"
      ],
      "until": 61
    }
  ],
  "stagedGovernanceSettlement": "风见城",
  "stagedDoStates": [
    {
      "button": "发布",
      "disabled": false,
      "reason": ""
    },
    {
      "button": "调拨",
      "disabled": true,
      "reason": "你没有这项权限"
    },
    {
      "button": "委托 12 个月",
      "disabled": true,
      "reason": "你没有这项权限"
    }
  ]
}
```
- 截图：
  - [B11-01-governance-natural.png](./B11-01-governance-natural.png)
  - [B11-02-delegation-active.png](./B11-02-delegation-active.png)
  - [B11-03-delegation-expiring.png](./B11-03-delegation-expiring.png)
  - [B11-04-no-authority-reasons.png](./B11-04-no-authority-reasons.png)
- 备注：
  - natural 部分：在选人屏选现任官职持有者（江口勇，se3 主事）走委托→列表→收回→到期次月；staged 部分：导入只带「发布合约」委托的夹具，主角无官职，验证无权拒绝（NO_AUTHORITY）。
- 未验证点：
  - 越权拒绝用 staged 夹具（导入只带「发布合约」委托的世界）；未从自然路径造出仅持委托的主角；未测到期后辞职/死亡引起的委托删除

## B16 历史起点新建、中途取消、再完成

- 判定：**PASS**
- 方式：natural
- 断言清单（对应驱动代码）：
  - [x] 菜单已建立后台线程
  - [x] 进度显示 已完成 / 总月数（世界正在成形，5 / 60 个月 中止）
  - [x] 进度条上限 60，已完成数在 1..60 之间
  - [x] 点中止后提示「已取消创建。」
  - [x] 取消后菜单无新世界（timelines/branches/chunks 零残留）
  - [x] 完成 60 月前史后进入游戏，月 = 60（6 年 1 月）
  - [x] 主角在位（顶栏显示选定主角）
  - [x] world.startMonth === 60 且 world.month === 60
  - [x] 主角已选定在位（player.chosen === true）
  - [x] 前史事件首月为 0
  - [x] 前史事件末月为 60
  - [x] 事件 id 连续（0..n-1）
  - [x] engines 为唯一 ENGINE_VERSION
  - [x] 角色所知只显示相关事件（66 条，全量 3310）
  - [x] 编年史说明写明可切全知视角看全部
  - [x] 全知视角可见全部事件（3310 条）
  - [x] 编年史从最早读起首屏 150 条，首事件 1 年 1 月（month 0）
  - [x] 全知视角翻完 0..60 全部事件，不重不漏（3310 / 3310，每页 150）
  - [x] 末屏最后一条为 6 年 1 月（month 60）
- 关键实测值：
```json
{
  "progressBusyText": "世界正在成形，5 / 60 个月 中止",
  "progressValue": {
    "value": 5,
    "max": 60
  },
  "afterCancel": {
    "timelines": 0,
    "branches": 0,
    "chunks": 0
  },
  "protagonist": "村濑柊",
  "worldStartMonth": 60,
  "worldMonth": 60,
  "eventsCount": 3310,
  "firstEventMonth": 0,
  "lastEventMonth": 60,
  "eventIdsContinuous": true,
  "exportBytes": 142257,
  "knownCount": 66,
  "expectedKnown": 66,
  "chronicleFirstPage": {
    "count": 150,
    "first": "1 年 1 月",
    "last": "1 年 5 月"
  },
  "chroniclePages": 23,
  "chronicleLastPage": {
    "count": 3310,
    "first": "1 年 1 月",
    "last": "6 年 1 月"
  }
}
```
- 截图：
  - [B16-01-creating-progress.png](./B16-01-creating-progress.png)
  - [B16-02-cancelled-menu-empty.png](./B16-02-cancelled-menu-empty.png)
  - [B16-03-game-month-60.png](./B16-03-game-month-60.png)
  - [B16-04-chronicle-known.png](./B16-04-chronicle-known.png)
  - [B16-05-chronicle-all-paged.png](./B16-05-chronicle-all-paged.png)
- 备注：
  - 无
- 未验证点：
  - 取消依赖按住后台线程让出处，不依赖机器速度；未在手机尺寸重走

## B18 Legends 六类只读入口

- 判定：**PASS**
- 方式：natural
- 断言清单（对应驱动代码）：
  - [x] 人物页说明写明角色所知与全知视角差别
  - [x] 角色所知下人物分组只有三个
  - [x] 角色所知下别家家族显示「外人不知内情」
  - [x] 本家家族显示族长
  - [x] 角色所知下文物只列本人持有（0 / 0）
  - [x] 没有文物时显示「没有文物。」
  - [x] 文物说明写明只清楚手中之物
  - [x] 风物志看不到的段落给出解锁条件（含「会知道得更多。」）
  - [x] 已切到全知视角
  - [x] 全知视角下人物分组含所有在世者与逝者（5 组）
  - [x] 所有在世者超过一页（154 人）
  - [x] 人物 100/页分页状态正确（第 1 至 100 人，共 154 人）
  - [x] 人物翻页不重不漏（154 人与世界顺序一致）
  - [x] 按姓名筛选（「风见铃」）命中 1 人
  - [x] 人物可进详情（风见铃）
  - [x] 人物说明仍可读
  - [x] 家族页家族树显示当前人物
  - [x] 家族树名单可列出人物
  - [x] 各大家族列出全部 11 个家族
  - [x] 全知视角下各大家族可见内情
  - [x] 各大家族显示族长
  - [x] 各大家族显示在世人数
  - [x] 各大家族可进族长详情
  - [x] 地图省页列出自省定居点（1 处）
  - [x] 全知视角下定居点显示人口与近况
  - [x] 地图列出本省遗迹 0 处
  - [x] 地图可点选别的省份并切换明细
  - [x] 从地图可翻到风物志对应篇并展开正文
  - [x] 风物志显示篇数
  - [x] 风物志可列举目录
  - [x] 全知视角下风物志所有段落可见
  - [x] 风物志说明写明全知视角可见全部
  - [x] 风物志切到「风俗」类别后仍有篇目
  - [x] 风物志篇目可展开正文
  - [x] 技法「已领会」列出全部 9 招
  - [x] 技法列出「尚未领会（33 招）」
  - [x] 尚未领会有条目
  - [x] 尚未领会每招写明经验门槛
  - [x] 尚未领会写明属性或控制或传承门槛
  - [x] 修行页技能表列出全部 7 项技能
  - [x] 全知视角下文物列出全部 6 件
  - [x] 文物详情列出来历
  - [x] 文物说明可读
  - [x] 编年史全知视角共 2964 条
  - [x] 编年史全知说明写明记着世界上发生过的一切
  - [x] 编年史主题筛选可选（生死、人生、人情 等）并恢复
  - [x] 只看与我有关命中 27 条
  - [x] 查找文字「石动百合」有命中
  - [x] 编年史默认 150/页，首条为最新事件 6 年 1 月
  - [x] 编年史翻页按 150 条累加（150 → 300 → 450）
  - [x] 年份筛选列出 0..5 共 6 年
  - [x] 按年份筛选第 1 年命中 442 条
  - [x] 恢复默认后略去日常琐事命中 169 条
  - [x] 六类页面文本无内部编号（p1/o0/a0/shinobi-m\d/character_xxxxxx）：[]
- 关键实测值：
```json
{
  "world": {
    "people": 155,
    "living": 155,
    "events": 2964,
    "player": "石动百合",
    "playerLoc": "pe1"
  },
  "artifactsKnownRows": {
    "heldByMe": 0,
    "rendered": 0
  },
  "loreLockedCount": 26,
  "firstLockedHint": "去一趟风见原，会知道得更多。",
  "expectedLiving": 154,
  "peopleFirstStatus": "第 1 至 100 人，共 154 人",
  "peoplePages": 2,
  "mapProvince": {
    "settlements": 1,
    "ruins": 0
  },
  "loreHeader": "风物志\n28 篇，101 段，都知道了\n说明",
  "techniquesKnown": {
    "expected": 9,
    "rendered": 9
  },
  "techniquesAhead": {
    "count": 33,
    "sample": [
      "扫腿（D 级）：体术经验达到 100",
      "土遁壁起（C 级，土遁）：忍术经验达到 250，专注与敏捷达到 1800"
    ]
  },
  "skillTableRows": 7,
  "artifactsAll": {
    "expected": 6,
    "rendered": 6
  },
  "searchMineNameCount": 27,
  "pagesScanned": [
    "people-known",
    "family-known",
    "mystery-known",
    "people-all",
    "family-all",
    "map-all",
    "lore-all",
    "skills-all",
    "mystery-all",
    "chronicle-all"
  ]
}
```
- 截图：
  - [B18-01-people-all.png](./B18-01-people-all.png)
  - [B18-02-family-all.png](./B18-02-family-all.png)
  - [B18-03-map-all.png](./B18-03-map-all.png)
  - [B18-04-lore-all.png](./B18-04-lore-all.png)
  - [B18-05-skills-all.png](./B18-05-skills-all.png)
  - [B18-06-mystery-artifacts-all.png](./B18-06-mystery-artifacts-all.png)
  - [B18-07-chronicle-all.png](./B18-07-chronicle-all.png)
- 备注：
  - 事件 id 未在页面文本出现：通过逐页文本扫描内部编号模式检查；纯数字事件编号无法从文本穷举区分，未逐个比对
- 未验证点：
  - 事件 id 为纯数字，文本扫描无法区分普通数字，未逐个比对；页面文本内部编号按命中模式检查

## B20 缺模组导入、装包重试

- 判定：**PASS**
- 方式：staged（合成夹具：自带剧本包世界未内嵌导出）
- 断言清单（对应驱动代码）：
  - [x] 有模组的世界导出默认附带模组
  - [x] 导出文件含模组引用但未内嵌模组包
  - [x] B20 裸包对 A3：原生 shinobi-world/1、当前引擎、独立重算 hashOf、events.length===nextEvent 且 id 按下标，package 逐项 null
  - [x] 未内嵌模组被拒并写明缺哪个模组（缺少模组：mod-far-seasons 1.0.0）
  - [x] 拒绝导入后 list() 与模组列表不变（零写入）
  - [x] 模组页装回同一个包
  - [x] 装回模组后同一文件导入成功并进入世界
  - [x] 导入后时间线 +1（恰好一个新世界）
  - [x] 导入后的世界 hash 与事件与源文件一致
  - [x] B20 装回模组并导入后再导出对 A3：原生 shinobi-world/1、当前引擎、独立重算 hashOf、events.length===nextEvent 且 id 按下标
  - [x] B20 元数据：再导出 name 从 branch.timeline 查到时间线、branchName 对 branch.name，嵌入包逐项深等且 ref 与分支 modKey 一致（mod-far-seasons@1.0.0#f10ddd0e803de8929c2ba6eead381c36dd058869180555d5067eb7a87dbe2688）
  - [x] B20 导入后再导出默认仍勾选附带所用模组
  - [x] B20 安装依赖后再取消附带导出，逐项 package 回归 null，世界、事件与元数据不变
- 关键实测值：
```json
{
  "bareFile": {
    "bytes": 32311,
    "mods": [
      {
        "ref": {
          "id": "mod-far-seasons",
          "version": "1.0.0",
          "hash": "sha256:f10ddd0e803de8929c2ba6eead381c36dd058869180555d5067eb7a87dbe2688"
        },
        "package": null
      }
    ],
    "worldMods": [
      {
        "id": "mod-far-seasons",
        "version": "1.0.0",
        "hash": "sha256:f10ddd0e803de8929c2ba6eead381c36dd058869180555d5067eb7a87dbe2688"
      }
    ]
  },
  "modPackage": {
    "name": "mod-far-seasons-1.0.0.shinobimod.json",
    "bytes": 13914
  },
  "missingToast": "缺少模组：mod-far-seasons 1.0.0",
  "afterReject": {
    "timelines": 0,
    "branches": 0,
    "mods": 0
  },
  "timelineBranches": 1
}
```
- 截图：
  - [B20-01-imported-after-install.png](./B20-01-imported-after-install.png)
- 备注：
  - staged：夹具为自带剧本包世界的未内嵌导出（取消「附带所用模组」后导出，mods[0].package === null），新 profile 先被拒，再从模组页导出同一个包安装后重导。
- 未验证点：
  - 夹具为自带剧本包世界未内嵌导出；未测第三方外置模组包与嵌入模组自动安装

## B21 单引擎页面与旁观、越权

- 判定：**PASS**
- 方式：natural
- 断言清单（对应驱动代码）：
  - [x] 近况页没有渲染失败
  - [x] 近况页无「专属页/换引擎/另开世界」提示或控件
  - [x] 近况页无引擎选择器
  - [x] 地图页没有渲染失败
  - [x] 地图页无「专属页/换引擎/另开世界」提示或控件
  - [x] 地图页无引擎选择器
  - [x] 人物页没有渲染失败
  - [x] 人物页无「专属页/换引擎/另开世界」提示或控件
  - [x] 人物页无引擎选择器
  - [x] 修行页没有渲染失败
  - [x] 修行页无「专属页/换引擎/另开世界」提示或控件
  - [x] 修行页无引擎选择器
  - [x] 项目页没有渲染失败
  - [x] 项目页无「专属页/换引擎/另开世界」提示或控件
  - [x] 项目页无引擎选择器
  - [x] 合约页没有渲染失败
  - [x] 合约页无「专属页/换引擎/另开世界」提示或控件
  - [x] 合约页无引擎选择器
  - [x] 交锋页没有渲染失败
  - [x] 交锋页无「专属页/换引擎/另开世界」提示或控件
  - [x] 交锋页无引擎选择器
  - [x] 家族页没有渲染失败
  - [x] 家族页无「专属页/换引擎/另开世界」提示或控件
  - [x] 家族页无引擎选择器
  - [x] 天下页没有渲染失败
  - [x] 天下页无「专属页/换引擎/另开世界」提示或控件
  - [x] 天下页无引擎选择器
  - [x] 榜单页没有渲染失败
  - [x] 榜单页无「专属页/换引擎/另开世界」提示或控件
  - [x] 榜单页无引擎选择器
  - [x] 秘境页没有渲染失败
  - [x] 秘境页无「专属页/换引擎/另开世界」提示或控件
  - [x] 秘境页无引擎选择器
  - [x] 情报页没有渲染失败
  - [x] 情报页无「专属页/换引擎/另开世界」提示或控件
  - [x] 情报页无引擎选择器
  - [x] 编年史页没有渲染失败
  - [x] 编年史页无「专属页/换引擎/另开世界」提示或控件
  - [x] 编年史页无引擎选择器
  - [x] 风物志页没有渲染失败
  - [x] 风物志页无「专属页/换引擎/另开世界」提示或控件
  - [x] 风物志页无引擎选择器
  - [x] 存档页没有渲染失败
  - [x] 存档页无「专属页/换引擎/另开世界」提示或控件
  - [x] 存档页无引擎选择器
  - [x] 设置页没有渲染失败
  - [x] 设置页无「专属页/换引擎/另开世界」提示或控件
  - [x] 设置页无引擎选择器
  - [x] 逐一打开全部 16 页
  - [x] 无资格「自荐主事」按钮禁用并给中文原因（所需技能经验不足）
  - [x] 浏览全部页面与查看禁用按钮不写世界（hash/updated/month 不变）
  - [x] 旁观世界顶栏显示旁观
  - [x] 旁观世界 player.id === null
  - [x] 旁观世界近况页不崩
  - [x] 旁观世界近况页无专属页/换引擎/另开世界提示
  - [x] 旁观世界地图页不崩
  - [x] 旁观世界地图页无专属页/换引擎/另开世界提示
  - [x] 旁观世界人物页不崩
  - [x] 旁观世界人物页无专属页/换引擎/另开世界提示
  - [x] 旁观世界修行页不崩
  - [x] 旁观世界修行页无专属页/换引擎/另开世界提示
  - [x] 旁观世界项目页不崩
  - [x] 旁观世界项目页无专属页/换引擎/另开世界提示
  - [x] 旁观世界合约页不崩
  - [x] 旁观世界合约页无专属页/换引擎/另开世界提示
  - [x] 旁观世界交锋页不崩
  - [x] 旁观世界交锋页无专属页/换引擎/另开世界提示
  - [x] 旁观世界家族页不崩
  - [x] 旁观世界家族页无专属页/换引擎/另开世界提示
  - [x] 旁观世界天下页不崩
  - [x] 旁观世界天下页无专属页/换引擎/另开世界提示
  - [x] 旁观世界榜单页不崩
  - [x] 旁观世界榜单页无专属页/换引擎/另开世界提示
  - [x] 旁观世界秘境页不崩
  - [x] 旁观世界秘境页无专属页/换引擎/另开世界提示
  - [x] 旁观世界情报页不崩
  - [x] 旁观世界情报页无专属页/换引擎/另开世界提示
  - [x] 旁观世界编年史页不崩
  - [x] 旁观世界编年史页无专属页/换引擎/另开世界提示
  - [x] 旁观世界风物志页不崩
  - [x] 旁观世界风物志页无专属页/换引擎/另开世界提示
  - [x] 旁观世界存档页不崩
  - [x] 旁观世界存档页无专属页/换引擎/另开世界提示
  - [x] 旁观世界设置页不崩
  - [x] 旁观世界设置页无专属页/换引擎/另开世界提示
  - [x] 无主角时显示旁观说明
  - [x] 无主角家族页显示旁观说明
  - [x] 旁观世界可从存档页返回主菜单，菜单仍列两个世界
  - [x] 旁观世界未被替换（哈希不变）
  - [x] M10-01 冷启附旧片段 #/game/home 只见主菜单、无游戏操作、不自动开档
  - [x] M10-01 冷启附旧片段 #/game/home 能列档、导入、新建（2 个世界）
  - [x] M10-01 冷启附旧片段 #/game/home 不重定向、不造旧路由无效地址提示（落地片段 #/game/home）
  - [x] M10-01 冷启附旧片段 #/game/people 只见主菜单、无游戏操作、不自动开档
  - [x] M10-01 冷启附旧片段 #/game/people 能列档、导入、新建（2 个世界）
  - [x] M10-01 冷启附旧片段 #/game/people 不重定向、不造旧路由无效地址提示（落地片段 #/game/people）
  - [x] M10-01 冷启附旧片段 #/game/map 只见主菜单、无游戏操作、不自动开档
  - [x] M10-01 冷启附旧片段 #/game/map 能列档、导入、新建（2 个世界）
  - [x] M10-01 冷启附旧片段 #/game/map 不重定向、不造旧路由无效地址提示（落地片段 #/game/map）
  - [x] M10-01 冷启附旧片段 #/game/legacy 只见主菜单、无游戏操作、不自动开档
  - [x] M10-01 冷启附旧片段 #/game/legacy 能列档、导入、新建（2 个世界）
  - [x] M10-01 冷启附旧片段 #/game/legacy 不重定向、不造旧路由无效地址提示（落地片段 #/game/legacy）
  - [x] M10-01 冷启附旧片段 #/game/saves 只见主菜单、无游戏操作、不自动开档
  - [x] M10-01 冷启附旧片段 #/game/saves 能列档、导入、新建（2 个世界）
  - [x] M10-01 冷启附旧片段 #/game/saves 不重定向、不造旧路由无效地址提示（落地片段 #/game/saves）
  - [x] M10-01 冷启附旧片段 #/game/person/3 只见主菜单、无游戏操作、不自动开档
  - [x] M10-01 冷启附旧片段 #/game/person/3 能列档、导入、新建（2 个世界）
  - [x] M10-01 冷启附旧片段 #/game/person/3 不重定向、不造旧路由无效地址提示（落地片段 #/game/person/3）
  - [x] M10-01 附旧片段冷启后显式打开成功才进游戏（进入主界面与推进控件）
- 关键实测值：
```json
{
  "pagesVisited": [
    "home",
    "map",
    "people",
    "skills",
    "projects",
    "contracts",
    "combat",
    "family",
    "nations",
    "ranks",
    "mystery",
    "intel",
    "chronicle",
    "lore",
    "saves",
    "settings"
  ],
  "officeBid": {
    "button": "自荐主事",
    "disabled": true,
    "reason": "所需技能经验不足"
  },
  "m10_01ColdStarts": [
    {
      "fragment": "#/game/home",
      "landedHash": "#/game/home",
      "blocks": 2,
      "shellCount": 0
    },
    {
      "fragment": "#/game/people",
      "landedHash": "#/game/people",
      "blocks": 2,
      "shellCount": 0
    },
    {
      "fragment": "#/game/map",
      "landedHash": "#/game/map",
      "blocks": 2,
      "shellCount": 0
    },
    {
      "fragment": "#/game/legacy",
      "landedHash": "#/game/legacy",
      "blocks": 2,
      "shellCount": 0
    },
    {
      "fragment": "#/game/saves",
      "landedHash": "#/game/saves",
      "blocks": 2,
      "shellCount": 0
    },
    {
      "fragment": "#/game/person/3",
      "landedHash": "#/game/person/3",
      "blocks": 2,
      "shellCount": 0
    }
  ]
}
```
- 截图：
  - [B21-01-office-bid-disabled.png](./B21-01-office-bid-disabled.png)
  - [B21-02-observer-skills.png](./B21-02-observer-skills.png)
  - [B21-03-m10-01-explicit-open.png](./B21-03-m10-01-explicit-open.png)
- 备注：
  - 按裁定不要求旧版对向页，未测试或断言该内容
- 未验证点：
  - 按裁定不要求旧版对向页，未测试该内容；未测手机 390px 布局

## B25 两标签页锁、旧写入拦截、worker 崩溃、懒块加载失败

- 判定：**PASS**
- 方式：fault-injection
- 断言清单（对应驱动代码）：
  - [x] 第二标签页打开同分支被拒并给中文提示
  - [x] 第二标签页没有进入世界
  - [x] 第一标签页照常可写（推进并保存）
  - [x] 旧会话推进被 BRANCH_CHANGED 拒绝并给中文提示
  - [x] 被拒绝后界面月份不变（迟到响应未落盘）
  - [x] 被拒绝后存档未变（旧响应没有写入）
  - [x] 按提示重新打开历史存档，月份一致
  - [x] 重开后推进成功
  - [x] worker 脚本加载失败时菜单显示读取失败与固定提示「后台线程中断了，请重试。」
  - [x] worker 脚本加载失败时菜单提供「重试读取」
  - [x] worker 脚本加载失败时操作处于忙碌态
  - [x] worker 脚本加载失败时界面出现固定提示「后台线程中断了，请重试。」
  - [x] 失败后 busy 解除、按钮恢复可用
  - [x] 解除拦截后重试创建成功（新建 worker 并进入选人屏）
  - [x] 重试成功后世界已落盘
  - [x] 进行中的操作有 worker
  - [x] 进行中的操作处于忙碌态
  - [x] worker 进行中崩溃时界面出现固定提示「后台线程中断了，请重试。」
  - [x] 崩溃后 busy 解除
  - [x] 崩溃后留在创建页且可重试
  - [x] 崩溃后重试创建成功（新建 worker、重新推演并落盘）
  - [x] 编辑器懒块加载失败显示「编辑器没有载入成功…」
  - [x] 失败页提供「再试一次」与「返回」
  - [x] 拦截仍在时「再试一次」仍显示失败
  - [x] 解除拦截后「再试一次」载入编辑器
  - [x] 编辑器「返回」回到模组页
- 关键实测值：
```json
{
  "alreadyOpenToast": "这个世界正在另一个标签页中打开",
  "injectedUpdated": {
    "before": 1798859741331,
    "bumped": 1798859746331
  },
  "branchChangedToast": "另一处已更新存档，本次未写入。请重新打开存档后再试。",
  "menuLoadFailText": "读取世界列表失败：后台线程中断了，请重试。。列表可能不是最新。",
  "workerLoadFailBusy": "世界正在成形\n中止",
  "crashPendingBusy": "世界正在成形，2 / 60 个月\n中止",
  "crashRetryCreated": {
    "timelines": 1,
    "branches": 1
  }
}
```
- 截图：
  - [B25-01-second-tab-already-open.png](./B25-01-second-tab-already-open.png)
  - [B25-02-first-tab-can-write.png](./B25-02-first-tab-can-write.png)
  - [B25-03-branch-changed-toast.png](./B25-03-branch-changed-toast.png)
  - [B25-04-worker-load-fail-busy.png](./B25-04-worker-load-fail-busy.png)
  - [B25-05-worker-load-fail-cleared.png](./B25-05-worker-load-fail-cleared.png)
  - [B25-06-worker-retry-success.png](./B25-06-worker-retry-success.png)
  - [B25-07-worker-crash-toast.png](./B25-07-worker-crash-toast.png)
  - [B25-08-worker-crash-retried.png](./B25-08-worker-crash-retried.png)
  - [B25-09-editor-load-failed.png](./B25-09-editor-load-failed.png)
  - [B25-10-editor-loaded.png](./B25-10-editor-loaded.png)
- 备注：
  - fault-injection：(1) 同 context 第二标签页打开同分支；(2) 第二标签页直写 IDB updated 模拟另一处更新；(3a) context.route 延迟 1200ms 后 abort worker 脚本；(3b) 按住创建 60 月让出处后 worker 内 throw 模拟崩溃；(4) context.route abort editor 懒块。
- 未验证点：
  - 故障注入为页面层模拟（脚本拦截、worker 内抛错、直写 IDB 模拟另一处更新），不是真实断网或第二台设备；未测 Firefox/Safari 的 navigator.locks 差异
- 页面错误/控制台错误：
  - `Failed to load resource: net::ERR_FAILED`
  - `Failed to load resource: net::ERR_FAILED`

## B26 导出上限、超限失败、拒收与零写入

- 判定：**PASS**
- 方式：staged（合成超大档与拒收文件）
- 断言清单（对应驱动代码）：
  - [x] （a）存档页「分享」区直接可见上限说明（含指定句子）
  - [x] （a）截图前分享区上限说明在视口内（B26-01 拍入分享区）
  - [x] 正常世界导出 32108 字节，远小于 16 MiB
  - [x] （夹具说明）导入时导出长度尚在上限内，需推进后越限
  - [x] 合成大档导入成功（解压文本恰达 64 MiB 上限内，事件数与哈希一致）
  - [x] 推进后事件增长足以让导出文本越过 64 MiB 上限
  - [x] （b）超限导出不产出文件（没有触发下载）
  - [x] （b）超限导出失败给中文原因（世界过大，无法导出）
  - [x] （b）超限导出是纯读：失败后存档 hash/events/updated/revision 不变
  - [x] （b）截图时分享区两条上限说明与失败提示同时在视口内（B26-02）
  - [x] （b）导出失败后界面可继续操作
  - [x] （c）失败后本地可存快照（快照 hash/events 与失败前一致）
  - [x] （c）失败后可继续推进（月 +1、事件增加）
  - [x] （c）刷新后可继续读（hash/events 与推进结果一致，未受失败影响）
  - [x] （d）导入 >16 MiB 被拒并给中文原因
  - [x] （d）压缩炸弹在解压途中被拒并给中文原因
  - [x] （d）被拒导入零写入（timelines/branches/chunks/mods 均为 0）
  - [x] （d）被拒导入后菜单仍无世界
- 关键实测值：
```json
{
  "limits": {
    "MAX_FILE": 16777216,
    "MAX_TEXT": 67108864,
    "engine": "1.103.0"
  },
  "shareLimitText": "压缩后的世界文件不超过 16 MiB，解压后不超过 64 MiB。",
  "baseExport": {
    "bytes": 32108,
    "events": 2
  },
  "oversizeFixture": {
    "events": 33432,
    "fileChars": 67107178,
    "extraBytes": 1686,
    "exportLen": 67107211,
    "neededGrowth": 1654,
    "gzipBytes": 254872
  },
  "oversizeImportMs": 796,
  "oversizeAfterImport": {
    "branches": 1,
    "hash": "c8d47efbf5ee011dd5102bf7dbe193c3157e2f8a9c386cb2e78f1575aec4f80c",
    "events": 33432,
    "chunks": 131
  },
  "growthRounds": 2,
  "afterGrowth": {
    "month": 5,
    "events": 33596,
    "added": 164
  },
  "overLimitToast": "世界过大，无法导出",
  "hugeFileToast": "文件超过 16 MiB",
  "bombBytes": 81558,
  "bombToast": "文件内容过大",
  "rejectedZeroWrite": {
    "timelines": 0,
    "branches": 0,
    "chunks": 0,
    "mods": 0
  }
}
```
- 截图：
  - [B26-01-share-limit.png](./B26-01-share-limit.png)
  - [B26-02-export-too-large.png](./B26-02-export-too-large.png)
  - [B26-03-after-reload-big-world.png](./B26-03-after-reload-big-world.png)
  - [B26-04-rejected-import-zero-write.png](./B26-04-rejected-import-zero-write.png)
- 备注：
  - staged：合成超大档 33,432 事件，解压文本恰达 64 MiB 字节上限内（fileChars 67,107,178）；推进 5 个月后导出文本越限；>16 MiB 与 80 MiB 压缩炸弹为合成文件。
- 未验证点：
  - 超大档与压缩炸弹为合成夹具；未验证导出 >16 MiB 压缩分支（本夹具走文本超 64 MiB 分支）；未测低内存手机

## 说明

- 所有截图均为本次真实浏览器运行（Chromium/Chrome for Testing + playwright-core + vite preview）产出，每张 PNG 文件 >0 字节。
- 断言失败时工具以非 0 退出码结束，并在该项 99-fail 截图与本节记录失败信息；不会跳过断言或把失败写成通过。
- 本证据包不含 Node 探针数或旧仓证据；旧仓资料只作验收含义来源。
