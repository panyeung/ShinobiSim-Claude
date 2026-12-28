# 分工规则的机器强制

2026-12-28 由项目所有者在追问中定下。本文是架构设计，实施方案由 Codex 制定，Hermes 实现。

## 目标

能机械判断的分工规则由 GitHub Actions 强制，检查时不调用模型。需要判断的事情（设计是否被遵守、改动算不算重大）不在本次范围。

主分支规则集已经要求走 PR、通过 `Typecheck, lint, test, build, smoke`、基于最新主线和压缩合并。本设计只补分工规则。

## 三条规则

| 编号 | 规则 | 判定 |
|---|---|---|
| 1 | Claude 只出设计 | 头分支以 `claude/` 开头时，改动的文件（含删除和改名前的路径）必须全是 `.md` |
| 2 | PR 关联事项 | 正文含 `Closes`、`Fixes` 或 `Refs` 加本仓库未关闭或本 PR 将关闭的 Issue 编号。只改一个文件的修复和只含 `.md` 的 PR 豁免 |
| 3 | 存档改动要所有者批准 | 改到 `src/store/schema.ts`、`src/store/upgrade.ts`，或改了 `ENGINE_VERSION` 那一行时，PR 必须带 `owner-approved` 标签 |

## 结构

- 单独的工作流 `rules.yml`，检查名 `Workflow rules`，判定逻辑放 `tools/check-rules.mjs`，配单元测试。
- 用 `pull_request_target` 触发，事件含 `opened`、`synchronize`、`reopened`、`edited`、`labeled`、`unlabeled`。脚本从主线检出，只经 GitHub 接口读 PR 的文件列表、正文和标签，不检出也不执行 PR 的代码，这样 PR 改不了检查它的脚本。
- 头提交更新时移除 `owner-approved`，批准只对应当时的提交。移除标签需要 `pull-requests: write`，不给其他写权限。
- 失败信息写明违反了哪一条和怎么改。
- 合入后由项目所有者把 `Workflow rules` 加进规则集的必需检查。

## 已知限制

所有代理都用项目所有者的 GitHub 账号，只能靠分支名分辨执行者，代理理论上也能自己打 `owner-approved`。这套检查防的是忘记规则，不防故意绕过。项目所有者决定暂不建机器人账号。

`AGENTS.md` 应补一句：`owner-approved` 只能由项目所有者本人添加。

## 上线顺序

启用规则 1 之前，先确认 `claude/` 分支上在做的代码 PR 都已合并或交接。

## 验收

- 四种 PR 按预期失败：`claude/` 分支改代码、多文件改动没有关联事项、改存档没有标签、打标签后又推新提交。
- 对应的合规 PR 通过。
- `npm run check` 通过。
