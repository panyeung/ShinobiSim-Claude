# 合仓 E1 · 重写基线真实浏览器验收证据包

- 运行日期：2027-01-01
- 工作树：仓库根（相对）
- 分支：`wt/b08-snapshot-read`
- 本轮 HEAD：`aff9ac2340e9b0469a8dee55f54b4a618a614aa0`
- 唯一引擎版本（`ENGINE_VERSION`）：`1.103.0`
- 上限口径（读取自 src/store/portable.ts）：MAX_FILE = 16777216 字节，MAX_TEXT = 67108864 字节
- 浏览器：`playwright chromium`
- Node：`v26.15.1`
- 运行命令：`CHROMIUM_PATH=… node tools/consolidation-evidence.mjs --only B08 --b08-delay-points=800 --out artifacts/b08-hardening-2027-01-01/delay-800`
- 运行日志：`run.log`
- 总判定：**通过**（通过 1/1）

> 本文件由 `tools/consolidation-evidence.mjs` 生成，请勿手改结果字段。

## 汇总

| 项 | 判定 | 方式 | 截图 | 说明 |
|---|---|---|---|---|
| B08 | PASS | natural | 4 | 28 条断言通过 |

## B08 保存、刷新、继续、导出、新 profile 导入

- 判定：**PASS**
- 方式：natural
- 断言清单（对应驱动代码）：
  - [x] 界面过月成功（1 年 1 月 → 1 年 2 月）
  - [x] 保存快照后 IndexedDB points 里恰有一条名为「B08快照」的点（实际 1 条）
  - [x] B08 当前只有一条分支记录可作为当前分支身份（实际 1 条）
  - [x] 保存时捕获的快照身份属于当前分支（branch=07204021-7605-4109-a3f1-8c1b7ce65f9b/main，kind=snapshot，key=07204021-7605-4109-a3f1-8c1b7ce65f9b/main/06de2c6d-5771-4e2a-9ef9-037f41d51622）
  - [x] 快照身份的 month 与界面 monthIndexOf 一致（month=1，界面「1 年 2 月」monthIndexOf=1）
  - [x] 快照身份的 events/hash 等于当前分支头（events=46，hash=3032ac726b）
  - [x] 刷新整页后从菜单继续，月份保持（1 年 2 月）
  - [x] 继续后主角仍在位（雷藤碧）
  - [x] 刷新后 #snapshots 出现身份匹配行（快照「B08快照」，1 年 2 月）
  - [x] 刷新后存档页没有 #saves-error
  - [x] 刷新后回读 IndexedDB，points 里仍有保存时 key 的真实快照点（key=07204021-7605-4109-a3f1-8c1b7ce65f9b/main/06de2c6d-5771-4e2a-9ef9-037f41d51622）
  - [x] 刷新后回读 IndexedDB，快照点的 branch/kind/name/month/events/hash 与保存时身份逐项一致（branch=07204021-7605-4109-a3f1-8c1b7ce65f9b/main，month=1，events=46，hash=3032ac726b）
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
  "b08IdentityKey": "07204021-7605-4109-a3f1-8c1b7ce65f9b/main/06de2c6d-5771-4e2a-9ef9-037f41d51622",
  "b08IdentityBranch": "07204021-7605-4109-a3f1-8c1b7ce65f9b/main",
  "b08IdentityKind": "snapshot",
  "b08IdentityName": "B08快照",
  "b08IdentityMonth": 1,
  "b08IdentityEvents": 46,
  "b08IdentityHash": "3032ac726be56457445e5d9712ea466f9011ca0c447332e63e8a47dc65fbc349",
  "b08ContainerMs": 183,
  "b08FirstLiMs": 1137,
  "b08FirstRowMs": 1137,
  "b08ErrorSeenMs": null,
  "b08RowWaitMs": 1186,
  "b08OldAssertionAtContainer": false,
  "b08OldAssertionFalseNegative": true,
  "b08SavesErrorShown": false,
  "b08MatchedRows": 1,
  "b08MatchedRow": "B08快照 1 年 2 月，保存于 2027年1月1日 17:13 由此另开分支 回到此刻 删除",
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
  - B08 控制臂：--b08-delay-points=800，后台线程 points 的只读 getAll 结果延迟 800 ms 再落。
- 未验证点：
  - 未在不同浏览器内核或跨设备上验证；未验证旧版存档导入（不承诺兼容）

## 说明

- 所有截图均为本次真实浏览器运行（Chromium/Chrome for Testing + playwright-core + vite preview）产出，每张 PNG 文件 >0 字节。
- 断言失败时工具以非 0 退出码结束，并在该项 99-fail 截图与本节记录失败信息；不会跳过断言或把失败写成通过。
- 本证据包不含 Node 探针数或旧仓证据；旧仓资料只作验收含义来源。
