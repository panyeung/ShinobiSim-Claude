# Issue tracker: GitHub

本仓库的问题与规格记录在 `panyeung/ShinobiSim-Claude` 的 GitHub Issues。使用 `gh` CLI 操作，并先确认当前仓库：

```sh
gh repo view --json nameWithOwner
```

## 常用操作

- 新建：`gh issue create --title "..." --body-file <file>`
- 查看：`gh issue view <number>`
- 列出未关闭事项：`gh issue list --state open`
- 评论：`gh issue comment <number> --body "..."`
- 添加或移除标签：`gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- 关闭：先评论说明结果，再运行 `gh issue close <number>`

复杂任务用一个父 issue 记录目标和决策，再用关联的子 issue 拆分工作；若当前 GitHub CLI 不支持子 issue，就在子 issue 正文首行写 `Part of #<number>`。阻塞关系优先使用 GitHub 原生依赖；不可用时，在正文写 `Blocked by: #<number>`。

只在 `panyeung/ShinobiSim-Claude` 创建 issue。PR 不作为需求分流入口。

## Issue 归谁

每个未关闭的 Issue 同时带归属标签和标题前缀，两者一致，且只有一个：

| 归属 | 标签 | 标题前缀 |
| --- | --- | --- |
| Codex | `for:codex` | `[Codex]` |
| Hermes | `for:hermes` | `[Hermes]` |
| 项目所有者 | `for:owner` | `[Owner]` |

新的设计事项先归 Codex。换手的人同时改标签和标题。没有归属的 Issue 视为待 Codex 分流，代理不自行认领。

## 标签分配

每个未关闭的 Issue 必须带一个归属标签和一个类型标签（自动任务），按需加子类、状态或辅助标签。归属标签和标题前缀必须一致；没有归属的 Issue 视为待分流。图像汇总页可以没有归属。`issue-coder` 已废弃，不再使用。

### 归属（必填，只能 1 个）

| 标签 | 标题前缀 | 去向 |
|---|---|---|
| `for:codex` | `[Codex]` | 自动监控，只接 `文本`（含接图位），走 issue-text。Codex 不接画图任务 |
| `for:hermes` | `[Hermes]` | Hermes 看板流水线。图像生成只走这里，图像 worker 是 issue-image |
| `for:owner` | `[Owner]` | 需要 owner 决策、批准或人工动作 |

### 类型（自动任务必填，只能 1 个）

- `文本`：代码、设计、文字实现，也包括文字生成。
- `图像`：生成图像素材。

### 子类（可选）

- 配 `图像`：`图像:人物`、`图像:场景`、`图像:图标物件`。
- 配 `文本`：`接图位`（写代码把图片接进游戏），不和 `图像` 同挂。

### 状态（人工流转）

- `待owner批准`：开始生成前等 owner 批准，例如人物画像。批准方式是在 issue 评论“批准”或 `approve`，或移除这个标签。issue 保持打开。
- 关闭 issue 表示批次完成、图已收入，不表示批准。
- `待owner看图`：已删除，不要使用。

### 派发（自动维护）

`dispatched:codex`、`dispatched:hermes` 只由监控和看板添加，不手填。issue 关闭后应清理。

### 辅助（可选）

`needs-triage`、`needs-info`、`ready-for-agent`、`ready-for-human`、`wontfix` 只用于人工分流或明确不做。`bug` 可另外加，不算类型标签。

### 不要使用

`图像生成`、`图像:待接图位`、`文字生成`、`文字:事件故事`、`文字:剧本包`、`文字:图鉴设定`、`文字:短句`、`accessibility`、`good first issue`、`help wanted`、`invalid`、`question`、`duplicate`、`documentation`、`enhancement`。

## 任务卡和交接评论

用 `.github/ISSUE_TEMPLATE/task.md` 建事项；用接口建事项时照抄同样的小节。接手者先读任务卡和最后一条交接评论，只在不够时再扩大阅读范围。公共规则引用 `AGENTS.md`，不抄进事项。长日志留在工作树 `.tmp/`，事项里只写失败项、第一个可操作的错误和日志路径。

每次停手或换手，在事项下评论四项，每项几行：

- 已确认事实
- 改动（分支和提交号）
- 检查（命令和结果）
- 下一步
