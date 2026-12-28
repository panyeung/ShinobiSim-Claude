import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';

const documents = ['AGENTS.md', 'docs/HANDOFF.md', 'docs/agents/development-workflow.md'];
const repo = process.env.GITHUB_REPOSITORY;
const token = process.env.GH_TOKEN;
const issueTitle = '交接文档维护';
const marker = '<!-- documentation-maintenance -->';

async function api(path, method = 'GET', body) {
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'documentation-maintenance',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`GitHub API ${method} ${path}：${response.status}`);
  return response.json();
}

function summary(heading, findings) {
  const lines = [`## ${heading}`, '', ...findings.map((item) => `- ${item}`), ''];
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n'));
  else console.log(lines.join('\n'));
}

async function scan() {
  const findings = new Set();
  const tickets = new Set();
  const engineVersion = readFileSync('src/engine/types.ts', 'utf8').match(/export const ENGINE_VERSION = ['"]([^'"]+)/)?.[1];
  if (engineVersion === undefined) throw new Error('找不到引擎版本定义。');

  for (const file of documents) {
    const text = readFileSync(file, 'utf8').replace(/^\s*```[^\n]*\n[\s\S]*?^\s*```[^\n]*/gm, '');
    for (const match of text.matchAll(/\[[^\]\n]+\]\((<[^>]+>|[^)\n]+)\)/g)) {
      const target = match[1].trim().replace(/^<|>$/g, '').split('#', 1)[0];
      if (target === '' || /^([a-z][a-z\d+.-]*:|\/\/)/i.test(target)) continue;
      const path = resolve(dirname(file), decodeURIComponent(target));
      const local = relative(process.cwd(), path);
      if (isAbsolute(local) || /^\.\.(?:[\\/]|$)/.test(local) || !existsSync(path)) {
        findings.add(`${file} 中的路径 ${target} 无法在仓库内找到。`);
      }
    }
    for (const match of text.matchAll(/(?:`?main`?\s*是引擎|当前引擎版本)\s*[:：为是]?\s*`?(\d+\.\d+\.\d+)/g)) {
      if (match[1] !== engineVersion) findings.add(`${file} 记录的引擎版本为 ${match[1]}，源码为 ${engineVersion}。`);
    }
    const current = text.match(/<!-- current-work:start -->([\s\S]*?)<!-- current-work:end -->/)?.[1] ?? '';
    for (const match of current.matchAll(/https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:issues|pull)\/(\d+)/g)) {
      if (match[1].toLowerCase() === repo?.toLowerCase()) tickets.add(match[2]);
    }
  }
  if (tickets.size > 0 && !token) throw new Error('核对待办需要 GitHub 授权。');
  for (const number of tickets) {
    const item = await api(`/repos/${repo}/issues/${number}`);
    if (item.state === 'closed') findings.add(`待办 [#${number}](${item.html_url}) 已关闭，请核对是否仍需留在当前交接。`);
  }
  const result = [...findings].sort();
  summary('本次交接文档检查', result.length > 0 ? result : ['未发现需要核对的条目。']);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `findings=${JSON.stringify(result)}\n`);
}

async function report() {
  if (!repo || !token) throw new Error('更新维护事项需要仓库名称和 GitHub 授权。');
  const findings = JSON.parse(process.env.DOC_FINDINGS ?? '[]');
  const query = encodeURIComponent(`repo:${repo} is:issue in:title "${issueTitle}"`);
  const search = await api(`/search/issues?q=${query}`);
  if (search.incomplete_results) throw new Error('维护事项搜索结果不完整。');
  const reports = search.items.filter((item) => item.title === issueTitle && item.body?.startsWith(marker));
  if (reports.length > 1) throw new Error('发现多个维护事项，请先确定保留哪一个。');
  const [issue] = reports;
  const hasFindings = findings.length > 0;
  if (issue === undefined && !hasFindings) return;

  const notes = hasFindings ? findings.map((item) => `- ${item}`) : ['未发现需要核对的条目。'];
  const body = [marker, '每日检查的候选项。Hermes 处理明确修正，Codex 核对规则冲突。', '', ...notes].join('\n');
  const state = hasFindings ? 'open' : 'closed';
  if (issue?.body === body && issue.state === state) {
    summary('维护事项', ['结果没有变化。']);
    return;
  }
  if (issue === undefined) {
    const created = await api(`/repos/${repo}/issues`, 'POST', { title: issueTitle, body, labels: ['documentation'] });
    summary('维护事项', [`[已创建 #${created.number}](${created.html_url})。`]);
    return;
  }
  await api(`/repos/${repo}/issues/${issue.number}`, 'PATCH', hasFindings
    ? { body, state }
    : { body, state, state_reason: 'completed' });
  summary('维护事项', [`[已更新 #${issue.number}](${issue.html_url})。`]);
}

if (process.argv[2] === 'scan') await scan();
else if (process.argv[2] === 'report') await report();
else throw new Error('用法：node tools/docs-maintenance.mjs scan 或 report');
