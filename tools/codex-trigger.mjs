#!/usr/bin/env node
import { accessSync, closeSync, constants, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const WORKDIR = resolve(process.env.CODEX_TRIGGER_WORKDIR || fileURLToPath(new URL('..', import.meta.url)));
const REPO = process.env.CODEX_TRIGGER_REPO || 'panyeung/ShinobiSim-Claude';
const OWNER = process.env.CODEX_TRIGGER_OWNER || 'panyeung';
const STATE_FILE = process.env.CODEX_TRIGGER_STATE || join(process.env.XDG_STATE_HOME || join(homedir(), '.local', 'state'), 'codex-trigger', 'state.json');
const LOCK_FILE = process.env.CODEX_TRIGGER_LOCK || `${STATE_FILE}.lock`;
const MAX_FAILURES = 3;
const CODEX_TIMEOUT_MS = Number(process.env.CODEX_TRIGGER_TIMEOUT_MS || 30 * 60 * 1000);
const PROMPT = (number) => `处理 GitHub Issue #${number}。先读 docs/CODEX_TRIGGER.md 与 docs/agents/issue-tracker.md，按其中的流程处理。\n`;

function executable(path) {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function onPath(name) {
  for (const directory of (process.env.PATH || '').split(':')) {
    if (!directory) continue;
    const candidate = join(directory, name);
    if (executable(candidate)) return candidate;
  }
  return '';
}

function findBinary(name, configured, candidates) {
  const choices = [configured, ...candidates].filter(Boolean);
  for (const candidate of choices) {
    if (executable(candidate)) return candidate;
  }
  const found = onPath(name);
  if (found) return found;
  throw new Error(`找不到 ${name}，可用 CODEX_TRIGGER_${name.toUpperCase()} 指定路径。`);
}

function gh(args) {
  const binary = findBinary('gh', process.env.CODEX_TRIGGER_GH, [join(homedir(), '.local', 'bin', 'gh')]);
  const result = spawnSync(binary, args, { encoding: 'utf8', timeout: 60_000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || '').trim().slice(0, 500);
    throw new Error(`gh ${args.slice(0, 2).join(' ')} 失败：${detail || `退出码 ${result.status}`}`);
  }
  return result.stdout || '';
}

function listIssues() {
  const output = gh([
    'issue', 'list', '--repo', REPO, '--state', 'open', '--label', 'for:codex', '--limit', '100',
    '--json', 'number,title,author,comments,labels,url',
  ]);
  const issues = JSON.parse(output || '[]');
  if (!Array.isArray(issues)) throw new Error('gh issue list 返回的不是数组。');
  return issues;
}

function timeline(number) {
  const output = gh([
    'api', '--paginate', '--slurp', `repos/${REPO}/issues/${number}/timeline?per_page=100`,
  ]);
  const pages = JSON.parse(output || '[]');
  if (!Array.isArray(pages)) return [];
  return pages.flatMap((page) => Array.isArray(page) ? page : []);
}

function latestCodexLabelEvent(events) {
  const labeled = events.filter((event) => (
    event && event.event === 'labeled' && event.label?.name === 'for:codex' && event.id !== undefined
  ));
  if (labeled.length === 0) return null;
  labeled.sort((a, b) => Number(a.id) - Number(b.id));
  return labeled[labeled.length - 1];
}

function loadState() {
  if (!existsSync(STATE_FILE)) return {};
  const parsed = JSON.parse(readFileSync(STATE_FILE, 'utf8'));
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('状态文件格式不对。');
  return parsed;
}

function saveState(state) {
  mkdirSync(dirname(STATE_FILE), { recursive: true });
  const temporary = `${STATE_FILE}.tmp-${process.pid}`;
  writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  renameSync(temporary, STATE_FILE);
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

function acquireLock() {
  mkdirSync(dirname(LOCK_FILE), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const fd = openSync(LOCK_FILE, 'wx', 0o600);
      writeFileSync(fd, String(process.pid));
      closeSync(fd);
      return () => {
        try {
          rmSync(LOCK_FILE, { force: true });
        } catch {
          // 另一个周期会重新创建。
        }
      };
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      let pid = NaN;
      try {
        pid = Number.parseInt(readFileSync(LOCK_FILE, 'utf8').trim(), 10);
      } catch {
        // 读不到编号时按无主锁处理。
      }
      if (pidAlive(pid)) return null;
      rmSync(LOCK_FILE, { force: true });
    }
  }
  return null;
}

function sameLogin(login) {
  return (login || '').toLowerCase() === OWNER.toLowerCase();
}

function trustProblem(issue) {
  if (!sameLogin(issue.author?.login)) {
    return `作者是 ${issue.author?.login || '未知账号'}，不是 ${OWNER}`;
  }
  const others = [...new Set((issue.comments || [])
    .map((comment) => comment.author?.login || '未知账号')
    .filter((login) => !sameLogin(login)))];
  if (others.length > 0) return `有其他账号评论：${others.join('、')}`;
  return '';
}

function ownerTitle(title) {
  const text = (title || '').trim();
  if (/^\[Owner\](?:\s|$)/u.test(text)) return text;
  if (/^\[Codex\]\s*/u.test(text)) return text.replace(/^\[Codex\]\s*/u, '[Owner] ');
  return `[Owner] ${text}`.trim();
}

function handoverToOwner(issue, body) {
  const title = ownerTitle(issue.title);
  gh([
    'issue', 'edit', String(issue.number), '--repo', REPO,
    '--remove-label', 'for:codex', '--add-label', 'for:owner', '--title', title,
  ]);
  gh(['issue', 'comment', String(issue.number), '--repo', REPO, '--body', body]);
}

function cleanOutput(text) {
  const ansi = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
  return (text || '').replace(ansi, '').trim();
}

function isQuotaExhausted(output) {
  return /(?:usage[_\s-]?limit|quota|rate[_\s-]?limit|too many requests|\b429\b|limit (?:reached|exceeded)|hit your limit|额度(?:用完|耗尽|不足))/iu.test(output);
}

function firstActionableError(result) {
  const text = [result.error?.message, result.stderr, result.stdout].filter(Boolean).join('\n');
  const lines = cleanOutput(text).split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  const errorLine = lines.find((line) => /(?:error|failed|failure|cannot|denied|unauthorized|not found|exception|traceback|错误|失败|异常)/iu.test(line));
  const picked = errorLine || lines[0] || '';
  if (picked) return picked.slice(0, 500);
  if (result.signal) return `codex exec 被信号 ${result.signal} 终止`;
  return `codex exec 退出码 ${result.status ?? '未知'}`;
}

function runCodex(number) {
  const codex = findBinary('codex', process.env.CODEX_TRIGGER_CODEX, [
    '/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex',
    '/Applications/Codex.app/Contents/Resources/codex',
    join(homedir(), '.local', 'bin', 'codex'),
  ]);
  return spawnSync(codex, [
    'exec', '--sandbox', 'workspace-write', '--color', 'never', '-C', WORKDIR, '-',
  ], {
    cwd: WORKDIR,
    input: PROMPT(number),
    encoding: 'utf8',
    timeout: CODEX_TIMEOUT_MS,
    maxBuffer: 32 * 1024 * 1024,
  });
}

function main() {
  const release = acquireLock();
  if (!release) {
    console.log('已有 codex-trigger 在运行，跳过本周期。');
    return 0;
  }
  try {
    const issues = listIssues().sort((a, b) => Number(a.number) - Number(b.number));
    if (issues.length === 0) {
      console.log('没有带 for:codex 的未关闭 Issue。');
      return 0;
    }
    const state = loadState();
    let exitCode = 0;
    for (const issue of issues) {
      const event = latestCodexLabelEvent(timeline(issue.number));
      if (!event) continue;
      const eventId = String(event.id);
      const key = `${REPO}#${issue.number}`;
      const previous = state[key] || {};
      if (previous.processedEvent === eventId) continue;
      const failures = previous.attemptedEvent === eventId ? Number(previous.failures || 0) : 0;
      const now = new Date().toISOString();

      const problem = trustProblem(issue);
      if (problem) {
        handoverToOwner(issue, `🤖 codex-trigger：按 docs/CODEX_TRIGGER.md 的安全规则不启动 Codex，已改为 for:owner。\n\n原因：${problem}`);
        state[key] = { processedEvent: eventId, attemptedEvent: eventId, failures: 0, updatedAt: now };
        saveState(state);
        console.log(`Issue #${issue.number} 不可信，已改为 for:owner：${problem}`);
        continue;
      }

      console.log(`启动 Codex：Issue #${issue.number}（事件 ${eventId}）。`);
      const result = runCodex(issue.number);
      if (result.error?.code === 'ETIMEDOUT') result.error.message = `codex exec 超时（${CODEX_TIMEOUT_MS} 毫秒）`;
      if (!result.error && result.status === 0) {
        state[key] = { processedEvent: eventId, attemptedEvent: eventId, failures: 0, updatedAt: now };
        saveState(state);
        return 0;
      }

      const output = [result.error?.message, result.stderr, result.stdout].filter(Boolean).join('\n');
      const errorLine = firstActionableError(result);
      if (isQuotaExhausted(output)) {
        state[key] = {
          processedEvent: previous.processedEvent,
          attemptedEvent: eventId,
          failures,
          lastError: errorLine,
          updatedAt: now,
        };
        saveState(state);
        console.error(`Issue #${issue.number} 额度用完，保留未处理记录，下次再试：${errorLine}`);
        exitCode = 1;
        break;
      }

      const nextFailures = failures + 1;
      if (nextFailures >= MAX_FAILURES) {
        handoverToOwner(issue, `🤖 codex-trigger：连续 3 次启动 Codex 失败，已改为 for:owner。\n\n第一个可操作的错误：${errorLine}`);
        state[key] = { processedEvent: eventId, attemptedEvent: eventId, failures: 0, escalated: true, updatedAt: now };
        saveState(state);
        console.error(`Issue #${issue.number} 连续 3 次失败，已改为 for:owner：${errorLine}`);
        exitCode = 1;
        break;
      }

      state[key] = {
        processedEvent: previous.processedEvent,
        attemptedEvent: eventId,
        failures: nextFailures,
        lastError: errorLine,
        updatedAt: now,
      };
      saveState(state);
      console.error(`Issue #${issue.number} 第 ${nextFailures} 次启动失败，已保留记录：${errorLine}`);
      exitCode = 1;
      break;
    }
    return exitCode;
  } finally {
    release();
  }
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(`codex-trigger 失败：${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
