#!/usr/bin/env bash
# 用历史引擎重建测试档。仅在仓库根目录运行，需要两个历史提交。
set -eu -o pipefail
mkdir -p .tmp
dir=$(mktemp -d .tmp/legacy.XXXXXXXX)
echo "样本目录 $dir"
mkdir "$dir/v198" "$dir/v199"
git archive 06d24e4b5a405eb4a1872c35da6ff5ea645d0bc9 src | tar -x -C "$dir/v198"
git archive b8a7a134fd7e266c2885c0892da68d72c17a5b7f src tests/engine/helpers.ts | tar -x -C "$dir/v199"
cd "$dir"
cat >generate.ts <<'TS'
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { content, newWorld } from './v199/tests/engine/helpers';
import { execute, type Command } from './v199/src/engine/commands';
import { advanceMonth } from './v199/src/engine/advance';
import { encodeWorld, decodeWorld } from './v199/src/store/portable';
import { createWorld } from './v198/src/engine/worldgen';
import { createContent } from './v198/src/engine/registry';
import { encodeWorld as encode98 } from './v198/src/store/portable';
import type { GameEvent } from './v199/src/engine/types';
const legacy = createWorld(createContent(), { seed: 't01-prev', start: 0, scenario: null })!;
writeFileSync('pre-project.gz', await encode98('无长期项目', legacy.world, legacy.events, [], false));
let world = newWorld('legacy-0', 60);
const events: GameEvent[] = [];
function act(command: Command) {
  const outcome = execute(world, content, command);
  if (!outcome.ok) throw new Error(outcome.code);
  world = outcome.world;
  events.push(...outcome.events);
}
async function save(name: string) {
  assert.equal(world.engine, '1.99.0');
  const bytes = await encodeWorld(name, world, events, [], false);
  const loaded = await decodeWorld(bytes, new Map());
  assert.equal(loaded.world.engine, world.engine);
  console.log(name, world.month, world.player.id, bytes.length, world.projects?.running);
  writeFileSync(name + '.gz', bytes);
}
act({type: 'selectStart', person: 0});
act({type: 'startProject', project: 'shop'});
for (let i = 0; i < 18; i++) events.push(...advanceMonth(world, content).events);
await save('work');
act({type: 'retire', successor: 12});
await save('between');
events.push(...advanceMonth(world, content).events);
await save('after');
TS
cat >verify.ts <<'TS'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { decodeWorld, encodeWorld } from '../../src/store/portable';
import { advanceMonth } from '../../src/engine/advance';
import { createContent } from '../../src/engine/registry';
import { problems } from '../../src/engine/invariants';
import { hashOf } from '../../src/engine/util';
import { ENGINE_VERSION } from '../../src/engine/types';
import { content } from '../../tests/engine/helpers';

for (const name of ['pre-project', 'work', 'between', 'after']) {
  const data = readFileSync(name + '.gz');
  const raw = JSON.parse(gunzipSync(data).toString('utf8'));
  assert.equal(raw.world.engine, name === 'pre-project' ? '1.98.0' : '1.99.0');
  const { world, events } = await decodeWorld(data, new Map());
  assert.equal(world.engine, ENGINE_VERSION);
  assert.deepEqual(world.projects ?? null, raw.world.projects ?? null);
  assert.deepEqual(world.rng, raw.world.rng);
  assert.deepEqual(world.people.map(p => p.coins), raw.world.people.map((p: {coins: number}) => p.coins));
  assert.deepEqual(world.settlements.map(t => t.stock), raw.world.settlements.map((t: {stock: unknown}) => t.stock));
  assert.equal(hashOf(events), hashOf(raw.events));
  const bytes = await encodeWorld(name, world, events, [], false);
  const copy = await decodeWorld(bytes, new Map());
  assert.equal(hashOf(copy.world), hashOf(world));
  assert.equal(hashOf(copy.events), hashOf(events));
  const before = [world.month, world.player.id, world.projects?.running[0]?.done ?? null];
  const c = name === 'pre-project' ? createContent() : content;
  const a = advanceMonth(world, c), b = advanceMonth(copy.world, c);
  assert.deepEqual(a.events, b.events);
  assert.equal(hashOf(copy.world), hashOf(world));
  assert.deepEqual(problems(world, c), []);
  console.log(name, raw.world.engine, ENGINE_VERSION, before, world.month, world.projects?.running[0]?.done ?? null);
  const wrongLine = structuredClone(raw);
  wrongLine.world.line = 'outside';
  await assert.rejects(decodeWorld(gzipSync(JSON.stringify(wrongLine)), new Map()), { code: 'ENGINE_MISMATCH' });
  await assert.rejects(decodeWorld(data.subarray(0, 24), new Map()), { code: 'FILE_INVALID' });
}
TS
node --import tsx generate.ts
node --import tsx verify.ts
