# 生成任务的分类

给 Hermes 批量生成文字和图像用。项目所有者在追问中定下（2026-12-29）。本页是设计，标签和事项还没有改。

## 原则

按生成流程分类。一张 Issue 只做一个种类，走同一套命令、格式和检查。种类写在标题里，标签只用来批量挑任务。

## 标签和种类

文字用 `文字生成` 加下表的一个组标签。图像沿用 `图像生成` 加一个类标签。现有的 `文本` 标签用在开发事项上，不拿来表示生成任务。

| 组标签 | 种类（`content:prompt` 的参数） | 执行者 |
|---|---|---|
| `文字:事件故事` | `life`、`stories`、`errands` | Hermes 文字 |
| `文字:图鉴设定` | `lore`、`techniques`、`creatures`、`sites`、`institutions`、`knowledge`、`places`、`clans`、`pacts`、`paths` | Hermes 文字 |
| `文字:短句` | `talk`、`scenes`、`jobs`、`phrases` | Hermes 文字 |
| `文字:剧本包` | `packs` | Hermes 文字 |
| `图像:人物` | `images people` | Hermes 图片 profile |
| `图像:场景` | 事件、故事、时节与大事、风物志、剧本包的图 | Hermes 图片 profile |
| `图像:图标物件` | 家族、职业、机构、秘境各类的图 | Hermes 图片 profile |
| `图像:待接图位` | 游戏里还没有位置的图 | Codex 先接图位 |

`图像:待接图位` 的事项（#146 至 #153）标 `for:codex`。图位接好后改为上面三类之一，再交给图片 profile。

## 一张事项多大

- 图像最多 8 张。文字最多 10 条，故事和剧本包这类长内容可以更少。
- 标题写法：`[Hermes] 文字生成：人生事件 10 条（冬天）`，`[Hermes] 图像生成：人物画像第 1 批（8 张）`。
- 正文列出这一批的主题或编号、命令和验收条件。
- 现有的大清单按批拆开。每个种类同时只开一批，做完再开下一批，避免一次开出几十张。

## 怎样做

文字：按 [写内容](CONTENT.md) 生成、收入、检查，再请另一个模型审稿。

图像：按 [图像](IMAGES.md) 取提示词，由 Hermes 的图片专用 profile 调用项目所有者电脑上已登录的 ChatGPT（`codex exec`）来画，再用 `images add` 收入。人物的其余年纪要附参考图。

## 验收

1. 机器检查通过：`npm run check`。
2. 文字附 `content:view` 页面，图像附 `images view` 页面，写进 PR 供查看。
3. 项目所有者在 PR 中批准后合并。`content:lock` 仍由项目所有者决定。

## 实施时要改

- 建上表的 `文字生成` 和四个 `文字:` 标签。
- #133 至 #145 改为 `for:hermes`，标题改为 `[Hermes]`，按批拆分。
- [AGENTS.md](../AGENTS.md) 写着代理不画图，要改为图片 profile 可以画，仍须项目所有者验收。
- [事项跟踪](agents/issue-tracker.md) 补上这些标签。
- 先用一批 8 张确认 Hermes 所在的机器能调用已登录的 `codex`。这一点还没有验证。
