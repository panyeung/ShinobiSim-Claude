// 分工规则检查。只读取 GitHub 接口里的 PR 信息，不检出也不执行 PR 的代码。
const repo = process.env.GITHUB_REPOSITORY;
const token = process.env.GH_TOKEN;
const prNumber = process.env.PR_NUMBER;

async function api(path) {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'workflow-rules',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const error = new Error(`GitHub API GET ${path}：${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function pullFiles() {
  const files = [];
  for (let page = 1; ; page += 1) {
    const batch = await api(`/repos/${repo}/pulls/${prNumber}/files?per_page=100&page=${page}`);
    files.push(...batch);
    if (batch.length < 100) return files;
  }
}

function changedPaths(files) {
  return [...new Set(files.flatMap((file) => [file.filename, file.previous_filename].filter((path) => typeof path === 'string' && path !== '')))];
}

function isMarkdown(path) {
  return path.toLowerCase().endsWith('.md');
}

function claudeRuleFailure(headRef, files) {
  if (!headRef.startsWith('claude/')) return [];
  const offending = changedPaths(files).filter((path) => !isMarkdown(path));
  if (offending.length === 0) return [];
  return [`规则 1（Claude 只出设计）：${headRef} 只能改动 .md 文件，发现非 .md 路径：${offending.join('、')}。请把代码改动交给实现者，或从该分支移除这些文件。`];
}

function parseReferences(body) {
  const references = [];
  const pattern = /\b(Closes|Fixes|Refs)\b\s*:?\s*(?:(?:([\w.-]+)\/([\w.-]+))?#([1-9]\d*)|https?:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/issues\/([1-9]\d*))/gi;
  for (const match of body.matchAll(pattern)) {
    const keyword = match[1];
    const owner = match[2] ?? match[5];
    const name = match[3] ?? match[6];
    const number = match[4] ?? match[7];
    references.push({
      keyword,
      number: Number(number),
      repo: owner === undefined || name === undefined ? null : `${owner}/${name}`.toLowerCase(),
    });
  }
  return references;
}

async function issueFailure(references) {
  const own = references.filter((reference) => reference.repo === null || reference.repo === repo.toLowerCase());
  const foreign = references.filter((reference) => reference.repo !== null && reference.repo !== repo.toLowerCase());
  const numbers = [...new Set(own.map((reference) => reference.number))];
  const problems = new Map();
  await Promise.all(numbers.map(async (number) => {
    try {
      const issue = await api(`/repos/${repo}/issues/${number}`);
      if (issue.pull_request !== undefined) problems.set(number, '是 PR，不是 Issue');
      else if (issue.state !== 'open') problems.set(number, 'Issue 已关闭');
    } catch (error) {
      if (error.status === 404 || error.status === 410) problems.set(number, '找不到这个 Issue');
      else throw error;
    }
  }));
  if (own.some((reference) => !problems.has(reference.number))) return null;
  return [
    ...foreign.map((reference) => `${reference.keyword} ${reference.repo}#${reference.number}（不在本仓库）`),
    ...own.map((reference) => `${reference.keyword} #${reference.number}（${problems.get(reference.number)}）`),
  ];
}

async function ruleTwoFailures(files, body) {
  if (files.length <= 1) return [];
  if (changedPaths(files).every(isMarkdown)) return [];
  const references = parseReferences(body);
  if (references.length === 0) {
    return [`规则 2（PR 关联事项）：这个 PR 改动了 ${files.length} 个文件，正文没有关联本仓库的 Issue。请在正文写 Closes #编号 或 Refs #编号；只改一个文件或只改 .md 的 PR 不用关联。`];
  }
  const invalid = await issueFailure(references);
  if (invalid === null) return [];
  return [`规则 2（PR 关联事项）：正文里的关联事项不符合要求：${invalid.join('；')}。请改成 Closes #编号 或 Refs #编号，指向本仓库未关闭的 Issue。`];
}

async function main() {
  if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('缺少或无法识别 GITHUB_REPOSITORY。');
  if (!token) throw new Error('缺少 GH_TOKEN。');
  if (!prNumber || !/^[1-9]\d*$/.test(prNumber)) throw new Error('缺少或无法识别 PR_NUMBER。');
  const pull = await api(`/repos/${repo}/pulls/${prNumber}`);
  const headRef = pull.head?.ref;
  if (typeof headRef !== 'string' || headRef === '') throw new Error('GitHub 接口返回的 PR 缺少头分支。');
  const files = await pullFiles();
  const failures = [
    ...claudeRuleFailure(headRef, files),
    ...(await ruleTwoFailures(files, pull.body ?? '')),
  ];
  if (failures.length > 0) {
    console.error(failures.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('分工规则检查通过。');
  }
}

await main();
