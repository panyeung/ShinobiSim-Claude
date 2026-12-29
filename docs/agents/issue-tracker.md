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

## 生成任务的标签

文字用 `文字生成` 加一个组标签（`文字:事件故事`、`文字:图鉴设定`、`文字:短句`、`文字:剧本包`）。图像用 `图像生成` 加一个类标签（`图像:人物`、`图像:场景`、`图像:图标物件`、`图像:待接图位`）。分组、批次大小和验收见 [生成任务的分类](../GENERATION_ISSUES.md)。`图像:待接图位` 只用于 Codex 接图位的事项，不带 `图像生成`；Codex 不接画图任务。标题含「总清单」的事项归 Hermes，只用来开子批次，不直接画。

## 任务卡和交接评论

用 `.github/ISSUE_TEMPLATE/task.md` 建事项；用接口建事项时照抄同样的小节。接手者先读任务卡和最后一条交接评论，只在不够时再扩大阅读范围。公共规则引用 `AGENTS.md`，不抄进事项。长日志留在工作树 `.tmp/`，事项里只写失败项、第一个可操作的错误和日志路径。

每次停手或换手，在事项下评论四项，每项几行：

- 已确认事实
- 改动（分支和提交号）
- 检查（命令和结果）
- 下一步
