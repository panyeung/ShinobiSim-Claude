# 交接说明

先读 [AGENTS.md](../AGENTS.md) 了解仓库规则。任务认领、代理分工和发布步骤见[开发工作流](agents/development-workflow.md)。

## 当前交接

引擎版本以 [ENGINE_VERSION 的定义](../src/engine/types.ts) 为准。内容缺口运行 `npm run content:status` 查看。任务进度记在 [GitHub Issues](https://github.com/panyeung/ShinobiSim-Claude/issues) 和 [PR](https://github.com/panyeung/ShinobiSim-Claude/pulls)。只有会阻塞下一位接手者的任务才放在下面。

<!-- current-work:start -->
<!-- current-work:end -->

## 在自己的电脑上开始

需要 Git 与 Node 22.12 以上。

```bash
git clone https://github.com/panyeung/ShinobiSim-Claude.git
```

```bash
cd ShinobiSim-Claude && npm ci
```

```bash
npm run dev
```

打开终端里显示的网址，通常是 `http://localhost:5173`。游戏不用账号，也不连服务器，不需要任何密钥；只有用模型接口自动写内容或画图时才要，见 [写内容](CONTENT.md) 与 [图像](IMAGES.md)。

以前克隆过的，先确认没有未提交的改动，再切到最新的主分支：

```bash
git switch main && git pull --ff-only
```

按[开发工作流](agents/development-workflow.md)从最新的 `main` 开功能分支，例如：

```bash
git switch -c feature/early-years
```

提交之前跑完整检查：

```bash
npm run check
```

改了界面、存档或后台线程，再跑浏览器检查。第一次要先装浏览器：

```bash
npx playwright-core install chromium
```

```bash
npm run smoke:browser
```

想用已经装好的 Chrome，就把它的位置写进环境变量 `CHROMIUM_PATH`。

### 要知道的几件事

- **存档在浏览器里，不在仓库里**。换浏览器、换网址或换端口，看到的都是另一套存档。要带走就在游戏的「存档」页导出，再到新的地方导入。清除网站数据会把存档一起删掉。
- **云端的会话不会跟到本地**。通过任务关联的分支和 PR 接续工作，开工前核对上一次交接留下的检查结果。
- **推送后 GitHub 会自己检查**。`feature/` 开头的分支一推送就检查，别的分支开了 PR 才检查。

## 并行改动容易冲突的文件

各代理从最新的 `main` 开独立功能分支，经 PR 合并。分工、审查权限和发布流程见[开发工作流](agents/development-workflow.md)。

开工前先 `git fetch origin main`，确认自己的分支含有 `src/engine/`。没有的话，那是旧实现的分支，要从新的 `main` 重开。

| 容易撞上的地方 | 怎么办 |
|---|---|
| `src/content/*.ts` | 是生成的。冲突时随便留一边，再运行 `npm run content` |
| `content/*.lock.json` | 只有 `npm run content:lock` 会改它，由项目所有者决定何时运行。平时不要提交它的改动 |
| `ENGINE_VERSION` 与 `store/upgrade.ts` | 后合并的一方改用再下一个版本号，并确认两边的升级步骤都在 |
| `DECISIONS.md` 的编号 | 后合并的一方改自己的编号，检查会指出重复 |
| `CHANGELOG.md` | 各写各的一节，冲突时两节都留 |
| `content/` 下的 JSON 与图像 | 一条内容一个文件，不会冲突，只要编号不同 |

最省事的分工：一边写内容、试玩、修错，一边改框架。要动引擎的存档格式时，先在 PR 里说一声。

## 历史：切换到重写版

项目所有者已选定重写版。[PR 11](https://github.com/panyeung/ShinobiSim/pull/11) 已于 2026-12-25 合并，`main` 现在就是重写版，代码在 `src/engine/` 等处。旧实现（`src/simulation/`）的最后一个提交是 `f254e5b`，要参考时从那里看。两者的存档不通用。

M8、M9 的看板和定时任务属于旧流程。[PR 12](https://github.com/panyeung/ShinobiSim/pull/12) 随后合入人生事件、连环故事和内容工具。[PR 13](https://github.com/panyeung/ShinobiSim/pull/13) 属于旧实现，已经关闭。`wt/` 开头的旧分支留作参考，其清理由项目所有者决定。

### 旧流程里哪些不能用了

重写版删去了旧线的合并闸门。看板的技能或提示词里若还写着下面这些，要改掉：

| 旧流程 | 现在 |
|---|---|
| `npm run gate:merge`、`npm run evidence:manifest`、里程碑清单 | 没有了。以 CI 通过为准，CI 运行 `npm run check` 与 `npm run smoke:browser` |
| `nightly.yml`、`golden:run`、`mutation:report` | 没有了。平衡用 `npm run sim:report` 看 |
| `smoke:m4` 至 `smoke:m8`、`CHROME_PATH` | 只有 `smoke:browser`，变量名是 `CHROMIUM_PATH` |
| 完整检查约四十五分钟 | 约两分钟，每次提交都可以跑 |
| `main-revert.yml` | 仍在：`main` 的 CI 失败时会开回退 PR。它需要的密钥没有在重写后验证过 |

## 重写版怎样搭起来

世界是一个可以存成 JSON 的对象，每回合一个月。同一个种子加同样的操作，总得到同样的世界。

1. `src/engine/`：规则。入口是 `createWorld`、`advanceMonth`、`check`、`execute`。
2. `src/mods/`：模组的格式、检查与合并。
3. `src/store/`：浏览器里的存档、分支、导入导出、旧存档升级。
4. `src/worker/`：在后台线程运行以上三层。
5. `src/ui/`：Preact 界面，持有世界的副本。

主要文件见 [架构](../ARCHITECTURE.md)，与原设计不同之处和原因见 [重做说明](REBUILD.md)。

## 内容框架

思路是程序和内容分开：代码定下格式和检查，内容是 `content/` 下的 JSON，由便宜的模型批量写。各类用同一套命令。

| 种类 | 目录 | 说明 |
|---|---|---|
| 人生事件 | `content/life/` | [人生事件](LIFE_EVENTS.md) |
| 连环故事 | `content/stories/` | [连环故事](STORIES.md) |
| 差事 | `content/errands/` | [差事](ERRANDS.md) |
| 招式、异兽、秘境 | `content/techniques/`、`content/creatures/`、`content/sites/` | [招式、异兽与秘境](WONDERS.md)，三类共用一套代码 |
| 制度、学问 | `content/institutions/`、`content/knowledge/` | [制度与学问](CIVICS.md)，作用在 `src/engine/systems/gives.ts` |
| 地方、家族 | `content/places/`、`content/clans/` | [地方与家族](PLACES.md)，地图位置在 `src/ui/map-layout.ts` |
| 契约、觉醒之路 | `content/pacts/`、`content/paths/` | [契约与觉醒之路](PACTS.md)，作用在 `src/engine/systems/pacts.ts` 与 `supernatural.ts` |
| 句子 | `content/phrases/` | [写内容](CONTENT.md) |
| 人物说的话、此时此地、委托缘由 | `content/talk/`、`content/scenes/`、`content/jobs/` | [短句](LINES.md) |
| 风物志 | `content/lore/` | [风物志](LORE.md) |
| 剧本包 | `content/packs/` | [剧本包](PACKS.md) |
| 声音 | `content/sounds/` | [声音](SOUNDS.md) |
| 声音文件 | `content/audio/` | [声音](SOUNDS.md)，由外面提供，没有时用合成的 |
| 图像 | `content/images/` | [图像](IMAGES.md) |
| 木偶像零件 | `content/portraits/` | [木偶像](PORTRAITS.md)，没有图时的替代 |

一批内容的做法，以人生事件为例：

1. `npm run -s content:prompt -- life 5 冬天` 输出写作说明，把它整段交给写作的子代理或任何模型。
2. 把回答存成文件，`npm run content:add -- life 回答.json` 收进来。
3. `npm run content` 检查。有错时 `npm run -s content:prompt -- fix` 给出改稿说明。
4. `npm run content:try` 试跑，`npm run -s content:prompt -- review` 请一个更好的模型审稿。
5. 人读一遍 `npm run content:view` 生成的页面，再提交。

有模型接口时，`npm run content:auto` 可以自动做完前三步，设置见 [写内容](CONTENT.md)。交给子代理时不必让它读代码，说明本身就够用：试过让小模型只凭说明写六类内容，格式几乎全对，毛病多在情理上，例如前后矛盾、给配角起名、替玩家编过去，所以审稿不能省。

### 增加一种新的内容

照着风物志做，它最简单。要进到世界里的，照着招式做，看 `src/engine/additions.ts`、`src/mods/additions.ts` 和 `tools/additions.ts`。

1. 类型与计算放 `src/ui/lore.ts` 或 `src/engine/`。
2. 检查放 `tools/lore.ts`，一次列出全部问题，写明文件与位置。
3. 在 `tools/content.ts` 的 `SOURCES` 里登记一行。
4. 在 `content-prompt.ts`、`content-add.ts`、`content-status.ts`、`content-auto.ts` 里各加一支。
5. 写测试和一页说明。

## 内容、试玩与核对

- 用 `npm run autoplay` 看玩家空等、功能使用和内容触发情况。默认使用和网页新世界一样的五大国版图与中等规模。要复跑两国旧版图，附加 `-- --map legacy`。报告也统计前十年的空等，以及各个节庆能参加的月份和实际参加的次数。现有 [合约邀请](CONTRACTS.md) 能让符合条件的主角收到差事。
- 用 `npm run content:status` 查内容缺口。图像与录音的提示和收稿方法见[图像](IMAGES.md)与[声音](SOUNDS.md)。
- 本仓库的浏览器冒烟检查使用 Chromium。真人试玩、其他浏览器和辅助技术的核对以各任务的验证记录为准。

## 内容实现提示

- 模组可以指名它直接依赖的模组里的东西，写法见 [MODDING.md](../MODDING.md#指名别的模组里的东西)，代码在 `src/mods/borrow.ts`。镇子与家族除外，它们要彼此指名，只能在同一个模组里。
- 制度与学问新增作用时参考 `src/engine/systems/gives.ts` 与 `src/mods/additions.ts`。
- `world.provinces` 记着这个世界有哪些省。引擎与界面读内容要用 `sim.c`，它已经收窄到这个世界。契约与觉醒之路同样如此，分别记在 `world.vows` 与 `world.paths`。
- 人生事件指名招式、异兽与秘境的写法见[招式、异兽与秘境](WONDERS.md#让别的内容提到它们)。
