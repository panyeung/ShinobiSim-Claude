# 合仓 E1 · 重写基线真实浏览器验收证据包

- 运行日期：2027-01-01
- 工作树：仓库根（相对）
- 分支：`wt/b08-snapshot-read`
- 本轮 HEAD：`aff9ac2340e9b0469a8dee55f54b4a618a614aa0`
- 唯一引擎版本（`ENGINE_VERSION`）：`1.103.0`
- 上限口径（读取自 src/store/portable.ts）：MAX_FILE = 16777216 字节，MAX_TEXT = 67108864 字节
- 浏览器：`playwright chromium`
- Node：`v26.15.1`
- 运行命令：`CHROMIUM_PATH=… node tools/consolidation-evidence.mjs --only B08 --b08-negative=wrong-branch --out artifacts/b08-hardening-2027-01-01/neg-wrong-branch`
- 运行日志：`run.log`
- 总判定：**失败 1 项**（通过 0/1）

> 本文件由 `tools/consolidation-evidence.mjs` 生成，请勿手改结果字段。

## 汇总

| 项 | 判定 | 方式 | 截图 | 说明 |
|---|---|---|---|---|
| B08 | FAIL | natural | 2 | 失败：刷新后缺身份匹配行：快照「B08快照」（1 年 2 月）在 15000 ms 内未出现在 #snapshots（matched=false，匹配行 0，等待期间 #saves-error 未出现） |

## B08 保存、刷新、继续、导出、新 profile 导入

- 判定：**FAIL**（失败：刷新后缺身份匹配行：快照「B08快照」（1 年 2 月）在 15000 ms 内未出现在 #snapshots（matched=false，匹配行 0，等待期间 #saves-error 未出现））
- 方式：natural
- 断言清单（对应驱动代码）：
  - [x] 界面过月成功（1 年 1 月 → 1 年 2 月）
  - [x] 保存快照后 IndexedDB points 里恰有一条名为「B08快照」的点（实际 1 条）
  - [x] B08 当前只有一条分支记录可作为当前分支身份（实际 1 条）
  - [x] 保存时捕获的快照身份属于当前分支（branch=31a0ea17-807b-48f7-93b1-2756ec92da8c/main，kind=snapshot，key=31a0ea17-807b-48f7-93b1-2756ec92da8c/main/20e6fa81-6af8-49f1-9eb9-4fbc1db581d1）
  - [x] 快照身份的 month 与界面 monthIndexOf 一致（month=1，界面「1 年 2 月」monthIndexOf=1）
  - [x] 快照身份的 events/hash 等于当前分支头（events=46，hash=3032ac726b）
  - [x] 刷新整页后从菜单继续，月份保持（1 年 2 月）
  - [x] 继续后主角仍在位（雷藤碧）
  - [ ] 刷新后缺身份匹配行：快照「B08快照」（1 年 2 月）在 15000 ms 内未出现在 #snapshots（matched=false，匹配行 0，等待期间 #saves-error 未出现）
- 关键实测值：
```json
{
  "engineVersion": "1.103.0",
  "b08SnapshotPointsByName": 1,
  "b08IdentityKey": "31a0ea17-807b-48f7-93b1-2756ec92da8c/main/20e6fa81-6af8-49f1-9eb9-4fbc1db581d1",
  "b08IdentityBranch": "31a0ea17-807b-48f7-93b1-2756ec92da8c/main",
  "b08IdentityKind": "snapshot",
  "b08IdentityName": "B08快照",
  "b08IdentityMonth": 1,
  "b08IdentityEvents": 46,
  "b08IdentityHash": "3032ac726be56457445e5d9712ea466f9011ca0c447332e63e8a47dc65fbc349",
  "b08NegativeOtherBranch": "31a0ea17-807b-48f7-93b1-2756ec92da8c/main-other",
  "b08ContainerMs": 197,
  "b08FirstLiMs": null,
  "b08FirstRowMs": null,
  "b08ErrorSeenMs": null,
  "b08RowWaitMs": 15366,
  "b08OldAssertionAtContainer": false,
  "b08OldAssertionFalseNegative": true,
  "b08SavesErrorShown": false,
  "b08MatchedRows": 0
}
```
- 截图：
  - [B08-01-saves-before-reload.png](./B08-01-saves-before-reload.png)
  - [B08-99-fail.png](./B08-99-fail.png)
- 备注：
  - B08 负例（wrong-branch）：reload 前在页面里改 points 的身份点（key=31a0ea17-807b-48f7-93b1-2756ec92da8c/main/20e6fa81-6af8-49f1-9eb9-4fbc1db581d1，branch 改为 31a0ea17-807b-48f7-93b1-2756ec92da8c/main-other）。
- 未验证点：
  - 未在不同浏览器内核或跨设备上验证；未验证旧版存档导入（不承诺兼容）

## 说明

- 所有截图均为本次真实浏览器运行（Chromium/Chrome for Testing + playwright-core + vite preview）产出，每张 PNG 文件 >0 字节。
- 断言失败时工具以非 0 退出码结束，并在该项 99-fail 截图与本节记录失败信息；不会跳过断言或把失败写成通过。
- 本证据包不含 Node 探针数或旧仓证据；旧仓资料只作验收含义来源。
