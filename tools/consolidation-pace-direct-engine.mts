// M10-03 直接引擎对照入口：由 tools/consolidation-smoke-pace.mjs 用 node_modules/.bin/tsx 调用。
// replay：用与浏览器真实开局相同的种子、内容（无模组）、开局参数走 createWorld 与 execute(selectStart)，
// 先给出推进前世界与历史，再克隆独立基准逐月 advanceMonth，给出每步期望世界、增量事件与哈希。
// hash：独立重算传入世界的 hashOf。
import { readFileSync } from 'node:fs';
import { advanceMonth } from '../src/engine/advance';
import { execute } from '../src/engine/commands';
import { ENGINE_VERSION, type GameEvent, type Scale, type World } from '../src/engine/types';
import { hashOf } from '../src/engine/util';
import { createWorld, type WorldOptions } from '../src/engine/worldgen';
import { buildContent } from '../src/mods/load';

interface OpeningInput {
  seed: string;
  start: number;
  scenario: string | null;
  scale?: Scale;
  map?: 'five';
  birth?: string;
}

interface ReplayInput {
  opening: OpeningInput;
  months: number;
}

interface StepResult {
  index: number;
  month: number;
  revision: number;
  hash: string;
  added: GameEvent[];
  reasons: string[];
  historyLength: number;
  world: World;
}

const raw = readFileSync(0, 'utf8');
const mode = process.argv[2];
const payload = JSON.parse(raw) as unknown;

if (mode === 'hash') {
  const { worlds } = payload as { worlds: unknown[] };
  if (!Array.isArray(worlds)) throw new Error('hash 模式需要 worlds 数组');
  console.log(JSON.stringify({ hashes: worlds.map((world) => hashOf(world)) }));
} else if (mode === 'replay') {
  const { opening, months } = payload as ReplayInput;
  if (!Number.isInteger(months) || months < 1) throw new Error('months 必须是正整数');
  const content = buildContent([]).content;
  if (content.mods.length !== 0) throw new Error('直接引擎对照只跑无模组内容');
  const options: WorldOptions = {
    seed: opening.seed,
    start: opening.start,
    scenario: opening.scenario,
    ...(opening.scale === undefined ? {} : { scale: opening.scale }),
    ...(opening.map === undefined ? {} : { map: opening.map }),
    ...(opening.birth === undefined ? {} : { birth: opening.birth }),
  };
  const created = createWorld(content, options);
  if (created === null) throw new Error('createWorld 返回空');
  const preset = created.world.player.id;
  if (preset === null) throw new Error('开局没有预选人物');
  const started = execute(created.world, content, { type: 'selectStart', person: preset });
  if (!started.ok) throw new Error(`selectStart 被拒绝：${started.code}`);
  const preWorld = started.world;
  const preEvents = [...created.events, ...started.events];
  const baseline = structuredClone(preWorld);
  const history = [...preEvents];
  const steps: StepResult[] = [];
  for (let index = 1; index <= months; index += 1) {
    const step = advanceMonth(baseline, content, { choices: [], used: 0 }, null);
    history.push(...step.events);
    steps.push({
      index,
      month: baseline.month,
      revision: baseline.revision,
      hash: hashOf(baseline),
      added: step.events,
      reasons: step.reasons,
      historyLength: history.length,
      world: structuredClone(baseline),
    });
  }
  console.log(JSON.stringify({
    engine: ENGINE_VERSION,
    contentHash: content.hash,
    pre: {
      world: preWorld,
      events: preEvents,
      hash: hashOf(preWorld),
      month: preWorld.month,
      revision: preWorld.revision,
      player: preWorld.player.id === null ? null : { id: preset, name: preWorld.people[preset].name },
      eventCount: preEvents.length,
    },
    steps,
    final: {
      world: baseline,
      events: history,
      hash: hashOf(baseline),
      month: baseline.month,
      revision: baseline.revision,
      eventCount: history.length,
    },
  }));
} else {
  throw new Error(`未知模式：${String(mode)}`);
}
