import { readFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { advanceMonth } from '../../../src/engine/advance';
import { problems } from '../../../src/engine/invariants';
import { createContent } from '../../../src/engine/registry';
import { hashOf } from '../../../src/engine/util';
import { ENGINE_VERSION, type GameEvent, type World } from '../../../src/engine/types';
import { decodeWorld, encodeWorld } from '../../../src/store/portable';
import { danglingPeople, worldSchema } from '../../../src/store/schema';
import { content } from '../helpers';
import { assertSoundWorld, simulationSummary } from './fixtures';

interface RawPortable {
  format: string;
  formatVersion: number;
  engine: string;
  hash: string;
  world: World;
  events: GameEvent[];
}

const fixture = (name: string): Buffer => readFileSync(new URL(`../../fixtures/expansion/${name}.gz`, import.meta.url));
const rawOf = (bytes: Buffer): RawPortable => JSON.parse(gunzipSync(bytes).toString('utf8')) as RawPortable;

const CASES = [
  { name: 'pre-project', engine: '1.98.0', month: 0, player: 32, done: null, afterDone: null, afterMonth: 1 },
  { name: 'work', engine: '1.99.0', month: 78, player: 0, done: 18, afterDone: 19, afterMonth: 79 },
  { name: 'between', engine: '1.99.0', month: 78, player: 12, done: 18, afterDone: null, afterMonth: 79 },
  { name: 'after', engine: '1.99.0', month: 79, player: 12, done: null, afterDone: null, afterMonth: 80 },
] as const;

describe('同线旧版本存档样本（T02 基线）', () => {
  it.each(CASES)('$name：$engine 样本可升级并重载、再导出与续推', async (item) => {
    const bytes = fixture(item.name);
    const raw = rawOf(bytes);
    expect([raw.format, raw.formatVersion, raw.world.engine, raw.world.line]).toEqual(['shinobi-world', 1, item.engine, 'chakra']);
    const whole = item.name === 'pre-project' ? createContent() : content;

    const loaded = await decodeWorld(bytes, new Map());
    expect(loaded.world.engine).toBe(ENGINE_VERSION);
    expect(loaded.world.month).toBe(item.month);
    expect(loaded.world.player.id).toBe(item.player);
    const run = loaded.world.projects?.running[0];
    expect(run?.done ?? null).toBe(item.done);
    if (item.name === 'pre-project') expect(loaded.world.projects).toBeUndefined();
    if (item.name === 'between') expect(run).toMatchObject({ id: 'shop', person: 0, done: 18, quality: 100, next: 20, asked: 3 });
    expect(loaded.world.rng).toEqual(raw.world.rng);
    expect(loaded.world.people.map((person) => person.coins)).toEqual(raw.world.people.map((person) => person.coins));
    expect(loaded.world.settlements.map((settlement) => settlement.stock)).toEqual(raw.world.settlements.map((settlement) => settlement.stock));
    expect(hashOf(loaded.events)).toBe(hashOf(raw.events));
    expect(worldSchema.safeParse(loaded.world).success).toBe(true);
    expect(danglingPeople(loaded.world)).toBe(false);
    expect(problems(loaded.world, whole)).toEqual([]);

    const reexport = await encodeWorld(item.name, loaded.world, loaded.events, [], false);
    const reloaded = await decodeWorld(reexport, new Map());
    expect(hashOf(reloaded.world)).toBe(hashOf(loaded.world));
    expect(hashOf(reloaded.events)).toBe(hashOf(loaded.events));

    const first = { world: structuredClone(loaded.world), events: [...loaded.events] };
    const second = { world: structuredClone(reloaded.world), events: [...reloaded.events] };
    const before = simulationSummary(first.world, first.events);
    expect(before).toEqual(simulationSummary(second.world, second.events));
    const a = advanceMonth(first.world, whole);
    const b = advanceMonth(second.world, whole);
    expect(a.events).toEqual(b.events);
    expect(hashOf(first.world)).toBe(hashOf(second.world));
    expect(first.world.month).toBe(item.afterMonth);
    expect(first.world.projects?.running[0]?.done ?? null).toBe(item.afterDone);
    expect(problems(first.world, whole)).toEqual([]);
    assertSoundWorld(first.world, whole);
  });

  it('异线、截断、篡改与结构损坏的文件分别被拒绝', async () => {
    const bytes = fixture('between');
    const raw = rawOf(bytes);

    const wrongLine = structuredClone(raw);
    wrongLine.world.line = 'outside' as typeof wrongLine.world.line;
    await expect(decodeWorld(gzipSync(JSON.stringify(wrongLine)), new Map())).rejects.toMatchObject({ code: 'ENGINE_MISMATCH' });

    await expect(decodeWorld(bytes.subarray(0, 24), new Map())).rejects.toMatchObject({ code: 'FILE_INVALID' });

    const badHash = structuredClone(raw);
    badHash.hash = '0'.repeat(badHash.hash.length);
    await expect(decodeWorld(gzipSync(JSON.stringify(badHash)), new Map())).rejects.toMatchObject({ code: 'HASH_MISMATCH' });

    const badShape = structuredClone(raw);
    (badShape.world as unknown as Record<string, unknown>).month = 'bad';
    await expect(decodeWorld(gzipSync(JSON.stringify(badShape)), new Map())).rejects.toMatchObject({ code: 'FILE_INVALID' });
  });

  it('退隐后尚未月结的旧档保留了仍在原主名下的进度，下一次月结后被丢弃且不会恢复', async () => {
    // 基线现状：旧档进度 18 留在原主 0 名下，下一月推进即丢失；后续迁移卡应只把有权限证据的交接交给当前接手人。
    const between = await decodeWorld(fixture('between'), new Map());
    expect(between.world.month).toBe(78);
    expect(between.world.player.id).toBe(12);
    expect(between.world.projects?.running).toEqual([{ id: 'shop', person: 0, done: 18, quality: 100, next: 20, asked: 3 }]);
    const progress = advanceMonth(between.world, content);
    expect(progress.events.some((event) => event.type === 'project_started')).toBe(false);
    expect(between.world.month).toBe(79);
    expect(between.world.projects?.running).toEqual([]);
    assertSoundWorld(between.world);
  });
});
