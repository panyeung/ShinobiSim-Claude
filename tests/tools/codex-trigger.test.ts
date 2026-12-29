import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const repoRoot = resolve(import.meta.dirname, '..', '..');
const stateKey = 'panyeung/ShinobiSim-Claude#42';

const issue = (overrides: Record<string, unknown> = {}) => ({
  number: 42,
  title: '[Codex] 测试事项',
  author: { login: 'panyeung' },
  comments: [],
  labels: [{ name: 'for:codex' }],
  url: 'https://github.com/panyeung/ShinobiSim-Claude/issues/42',
  ...overrides,
});

const labeled = (ids: number[]) => ids.map((id) => ({
  id,
  event: 'labeled',
  label: { name: 'for:codex' },
  created_at: `2026-12-29T00:00:${String(id % 60).padStart(2, '0')}Z`,
}));

interface Fixture {
  issues: unknown[];
  timelines: Record<string, unknown[]>;
}

interface Context {
  directory: string;
  workdir: string;
  stateFile: string;
  lockFile: string;
  fixtureFile: string;
  ghLog: string;
  codexLog: string;
  ghCalls: () => string[][];
  codexCalls: () => { args: string[]; cwd: string; input: string }[];
  setFixture: (fixture: Fixture) => void;
  run: (env?: Record<string, string>) => ReturnType<typeof spawnSync>;
  readState: () => Record<string, Record<string, unknown>>;
}

function writeExecutable(path: string, body: string) {
  writeFileSync(path, body, { mode: 0o755 });
  chmodSync(path, 0o755);
}

function context(): Context {
  const directory = mkdtempSync(join(tmpdir(), 'codex-trigger-'));
  const workdir = join(directory, 'repo');
  mkdirSync(workdir, { recursive: true });
  const fakeGhScript = join(directory, 'fake-gh.cjs');
  const fakeCodexScript = join(directory, 'fake-codex.cjs');
  const fakeGh = join(directory, 'gh');
  const fakeCodex = join(directory, 'codex');
  const fixtureFile = join(directory, 'fixture.json');
  const ghLog = join(directory, 'gh.jsonl');
  const codexLog = join(directory, 'codex.jsonl');
  const stateFile = join(directory, 'state', 'state.json');

  writeFileSync(fakeGhScript, `
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.FAKE_GH_LOG, JSON.stringify(args) + '\\n');
const fixture = JSON.parse(fs.readFileSync(process.env.FAKE_GH_FIXTURE, 'utf8'));
if (args[0] === 'issue' && args[1] === 'list') {
  console.log(JSON.stringify(fixture.issues));
  process.exit(0);
}
if (args[0] === 'api') {
  const url = args.find((item) => item.includes('/timeline')) || '';
  const match = url.match(/issues\\/(\\d+)\\/timeline/);
  const number = match ? match[1] : '';
  console.log(JSON.stringify([fixture.timelines[number] || []]));
  process.exit(0);
}
if ((args[0] === 'issue' && (args[1] === 'edit' || args[1] === 'comment'))) {
  console.log('');
  process.exit(0);
}
process.exit(1);
`);
  writeFileSync(fakeCodexScript, `
const fs = require('node:fs');
const args = process.argv.slice(2);
const input = fs.readFileSync(0, 'utf8');
fs.appendFileSync(process.env.FAKE_CODEX_LOG, JSON.stringify({ args, cwd: process.cwd(), input }) + '\\n');
if (process.env.FAKE_CODEX_STDERR) process.stderr.write(process.env.FAKE_CODEX_STDERR);
if (process.env.FAKE_CODEX_STDOUT) process.stdout.write(process.env.FAKE_CODEX_STDOUT);
process.exit(Number(process.env.FAKE_CODEX_EXIT || 0));
`);
  writeExecutable(fakeGh, `#!/bin/sh\nexec "${process.execPath}" "${fakeGhScript}" "$@"\n`);
  writeExecutable(fakeCodex, `#!/bin/sh\nexec "${process.execPath}" "${fakeCodexScript}" "$@"\n`);

  const ctx: Context = {
    directory,
    workdir,
    stateFile,
    lockFile: `${stateFile}.lock`,
    fixtureFile,
    ghLog,
    codexLog,
    setFixture(fixture) {
      writeFileSync(fixtureFile, JSON.stringify(fixture));
    },
    ghCalls() {
      return existsSync(ghLog)
        ? readFileSync(ghLog, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line) as string[])
        : [];
    },
    codexCalls() {
      return existsSync(codexLog)
        ? readFileSync(codexLog, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line) as { args: string[]; cwd: string; input: string })
        : [];
    },
    run(env = {}) {
      return spawnSync(process.execPath, ['tools/codex-trigger.mjs'], {
        cwd: repoRoot,
        encoding: 'utf8',
        env: {
          ...process.env,
          CODEX_TRIGGER_GH: fakeGh,
          CODEX_TRIGGER_CODEX: fakeCodex,
          CODEX_TRIGGER_WORKDIR: workdir,
          CODEX_TRIGGER_STATE: stateFile,
          CODEX_TRIGGER_LOCK: `${stateFile}.lock`,
          FAKE_GH_FIXTURE: fixtureFile,
          FAKE_GH_LOG: ghLog,
          FAKE_CODEX_LOG: codexLog,
          ...env,
        },
      });
    },
    readState() {
      return JSON.parse(readFileSync(stateFile, 'utf8')) as Record<string, Record<string, unknown>>;
    },
  };
  return ctx;
}

let ctx: Context;

beforeEach(() => {
  ctx = context();
});

afterEach(() => {
  if (ctx) rmSync(ctx.directory, { recursive: true, force: true });
});

describe('Issue 归给 Codex 时自动启动', () => {
  it('没有新事项时不运行 codex exec', () => {
    ctx.setFixture({ issues: [], timelines: {} });
    expect(ctx.run().status).toBe(0);
    expect(ctx.codexCalls()).toEqual([]);

    ctx.setFixture({ issues: [issue()], timelines: { 42: labeled([100]) } });
    mkdirSync(join(ctx.directory, 'state'), { recursive: true });
    writeFileSync(ctx.stateFile, JSON.stringify({ [stateKey]: { processedEvent: '100', attemptedEvent: '100', failures: 0 } }));
    expect(ctx.run().status).toBe(0);
    expect(ctx.codexCalls()).toEqual([]);
  });

  it('打标签后启动一次，同一事件不重复启动，换回时再次启动', () => {
    ctx.setFixture({ issues: [issue()], timelines: { 42: labeled([100]) } });
    expect(ctx.run().status).toBe(0);

    const calls = ctx.codexCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.cwd).toBe(realpathSync(ctx.workdir));
    expect(calls[0]!.args).toContain('exec');
    expect(calls[0]!.args).toContain(ctx.workdir);
    expect(calls[0]!.input).toContain('#42');
    expect(calls[0]!.input).not.toContain('测试事项');
    expect(ctx.readState()[stateKey]!.processedEvent).toBe('100');

    expect(ctx.run().status).toBe(0);
    expect(ctx.codexCalls()).toHaveLength(1);

    ctx.setFixture({ issues: [issue()], timelines: { 42: labeled([100, 200]) } });
    expect(ctx.run().status).toBe(0);
    expect(ctx.codexCalls()).toHaveLength(2);
    expect(ctx.readState()[stateKey]!.processedEvent).toBe('200');
  });

  it('陌生账号开的 Issue 不启动，改为 for:owner 并改标题前缀', () => {
    ctx.setFixture({ issues: [issue({ author: { login: 'stranger' } })], timelines: { 42: labeled([100]) } });
    expect(ctx.run().status).toBe(0);

    expect(ctx.codexCalls()).toEqual([]);
    const calls = ctx.ghCalls();
    const edit = calls.find((args) => args[0] === 'issue' && args[1] === 'edit');
    expect(edit).toBeDefined();
    expect(edit).toContain('for:owner');
    expect(edit).toContain('--remove-label');
    expect(edit).toContain('for:codex');
    expect(edit).toContain('[Owner] 测试事项');
    const comment = calls.find((args) => args[0] === 'issue' && args[1] === 'comment');
    expect(comment?.join(' ')).toContain('不启动 Codex');
    expect(ctx.readState()[stateKey]!.processedEvent).toBe('100');

    const after = ctx.run();
    expect(after.status).toBe(0);
    expect(ctx.ghCalls().filter((args) => args[0] === 'issue' && (args[1] === 'edit' || args[1] === 'comment'))).toHaveLength(2);
  });

  it('有其他账号评论过的 Issue 不启动', () => {
    ctx.setFixture({
      issues: [issue({ comments: [{ author: { login: 'panyeung' } }, { author: { login: 'stranger' } }] })],
      timelines: { 42: labeled([100]) },
    });
    expect(ctx.run().status).toBe(0);

    expect(ctx.codexCalls()).toEqual([]);
    const comment = ctx.ghCalls().find((args) => args[0] === 'issue' && args[1] === 'comment');
    expect(comment?.join(' ')).toContain('stranger');
  });

  it('失败保留未处理记录，连续三次失败后评论错误并改为 for:owner', () => {
    ctx.setFixture({ issues: [issue()], timelines: { 42: labeled([100]) } });
    const failing = { FAKE_CODEX_EXIT: '1', FAKE_CODEX_STDERR: 'Error: first actionable problem\nmore output\n' };

    expect(ctx.run(failing).status).toBe(1);
    expect(ctx.readState()[stateKey]).toMatchObject({ attemptedEvent: '100', failures: 1 });
    expect(ctx.readState()[stateKey]!.processedEvent).toBeUndefined();

    expect(ctx.run(failing).status).toBe(1);
    expect(ctx.readState()[stateKey]).toMatchObject({ attemptedEvent: '100', failures: 2 });
    expect(ctx.ghCalls().filter((args) => args[0] === 'issue' && args[1] === 'comment')).toHaveLength(0);

    expect(ctx.run(failing).status).toBe(1);
    expect(ctx.codexCalls()).toHaveLength(3);
    const comment = ctx.ghCalls().find((args) => args[0] === 'issue' && args[1] === 'comment');
    expect(comment?.join(' ')).toContain('第一个可操作的错误：Error: first actionable problem');
    const edit = ctx.ghCalls().find((args) => args[0] === 'issue' && args[1] === 'edit');
    expect(edit).toContain('for:owner');
    expect(edit).toContain('[Owner] 测试事项');
    expect(ctx.readState()[stateKey]).toMatchObject({ processedEvent: '100', escalated: true, failures: 0 });

    expect(ctx.run(failing).status).toBe(0);
    expect(ctx.codexCalls()).toHaveLength(3);
  });

  it('额度用完不计入三次失败', () => {
    ctx.setFixture({ issues: [issue()], timelines: { 42: labeled([100]) } });
    const quota = { FAKE_CODEX_EXIT: '1', FAKE_CODEX_STDERR: "ERROR: You've hit your usage limit.\n" };

    for (let round = 1; round <= 4; round += 1) {
      expect(ctx.run(quota).status).toBe(1);
      expect(ctx.readState()[stateKey]).toMatchObject({ attemptedEvent: '100', failures: 0 });
      expect(ctx.readState()[stateKey]!.processedEvent).toBeUndefined();
    }
    expect(ctx.codexCalls()).toHaveLength(4);
    expect(ctx.ghCalls().filter((args) => args[0] === 'issue' && (args[1] === 'edit' || args[1] === 'comment'))).toHaveLength(0);
  });

  it('已有实例持锁时跳过，不查询也不启动', () => {
    ctx.setFixture({ issues: [issue()], timelines: { 42: labeled([100]) } });
    mkdirSync(join(ctx.directory, 'state'), { recursive: true });
    writeFileSync(ctx.lockFile, String(process.pid));
    expect(ctx.run().status).toBe(0);
    expect(ctx.ghCalls()).toEqual([]);
    expect(ctx.codexCalls()).toEqual([]);
  });
});
