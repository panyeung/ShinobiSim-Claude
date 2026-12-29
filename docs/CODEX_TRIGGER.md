# Issue 归给 Codex 时自动启动

2026-12-29 由项目所有者在追问中定下。本文是架构设计，实施方案由 Codex 制定，Hermes 实现。

## 目标

Issue 带上 `for:codex` 后自动启动 Codex，用项目所有者的 ChatGPT Plus 登录。等待期间不调用模型。

## 结构

Hermes 的常开机器上跑一个定时脚本（建议每 5 分钟一次）：

1. 用 GitHub 接口列出带 `for:codex` 的未关闭 Issue。没有新事项就退出。
2. 有新事项时运行一次 `codex exec`。提示词固定，只带 Issue 编号。一次处理一个，用文件锁防止并发。

不用 GitHub Actions 运行 Codex：[OpenAI 的说明](https://learn.chatgpt.com/docs/auth/ci-cd-auth)不建议在公开仓库的自动化里使用 ChatGPT 登录。Codex 只在这台私有机器上登录一次，凭据不进仓库和日志。

## 什么算新事项

本机记录每个 Issue 最后处理过的「打上 `for:codex`」事件编号。事件编号变了才算新的，所以换回给 Codex 时会再次启动。

## 安全

仓库公开，Issue 和评论可能来自陌生人。脚本只处理作者是 `panyeung` 且没有其他账号评论的 Issue；不满足时改为 `for:owner`，不启动 Codex。Codex 限定在本仓库的工作目录里运行。

## 处理流程

第一次被叫起时只写实施计划，评论在 Issue 下，改为 `for:owner`。项目所有者同意后改回 `for:codex`，Codex 再派工。换手时标签和标题前缀一起改，按 [事项约定](agents/issue-tracker.md) 写交接评论。

## 失败处理

`codex exec` 失败时保留未处理记录，下次再试；连续三次失败则评论第一个可操作的错误并改为 `for:owner`。额度用完不计入这三次。

## 实现前先确认

- 这台机器不依赖项目所有者的电脑，能持续开机。
- 上面能安装 Codex CLI 并用 Plus 账号登录。

任何一项不成立就停下，交项目所有者决定。

## 实现

定时脚本在 `tools/codex-trigger.mjs`，每五分钟运行一次：

```sh
node tools/codex-trigger.mjs
```

或用仓库命令 `npm run codex:trigger`。脚本用 `gh` 读取未关闭的 `for:codex` Issue 和时间线，把每个 Issue 最后处理过的打标签事件编号记在 `~/.local/state/codex-trigger/state.json`（可用 `CODEX_TRIGGER_STATE` 改位置）。有新事件才在本仓库目录运行 `codex exec`，提示词只带 Issue 编号。同一时间只有一个实例，锁文件在状态文件旁边。失败时保留事件编号和连续失败次数；连续三次失败后评论第一个可操作的错误，并把标签和标题前缀改为 `for:owner`、`[Owner]`。额度用完不计数。陌生人开的或有其他账号评论的 Issue 也改为 `for:owner`，不运行 Codex。

`gh` 与 Codex CLI 默认从 `PATH` 和常见安装位置查找，也可用 `CODEX_TRIGGER_GH`、`CODEX_TRIGGER_CODEX` 指定。仓库与所有者默认是 `panyeung/ShinobiSim-Claude` 与 `panyeung`，可用 `CODEX_TRIGGER_REPO`、`CODEX_TRIGGER_OWNER` 调整。

## 验收

- 没有新事项时不运行 `codex exec`。
- 打标签后一个周期内启动一次，同一事件不重复启动。
- 陌生账号开的或评论过的 Issue 不启动。
