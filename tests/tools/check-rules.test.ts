import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

type ChangedFile = { filename: string; previous_filename?: string; status?: string };
type Issue = { state: 'open' | 'closed'; pull_request?: Record<string, unknown> };

function run(input: {
  headRef?: string;
  body?: string;
  files: ChangedFile[];
  issues?: Record<string, Issue>;
  repo?: string;
}) {
  const repo = input.repo ?? 'example/repo';
  const issues = input.issues ?? {};
  const mock = `
    const files = ${JSON.stringify(input.files)};
    const issues = ${JSON.stringify(issues)};
    globalThis.fetch = async (url) => {
      const target = new URL(url);
      if (target.pathname === '/repos/${repo}/pulls/42') {
        return Response.json({ number: 42, body: ${JSON.stringify(input.body ?? '')}, head: { ref: ${JSON.stringify(input.headRef ?? 'feature/test')} } });
      }
      if (target.pathname === '/repos/${repo}/pulls/42/files') {
        const perPage = Number(target.searchParams.get('per_page'));
        const page = Number(target.searchParams.get('page'));
        return Response.json(files.slice((page - 1) * perPage, page * perPage));
      }
      if (target.pathname.startsWith('/repos/${repo}/issues/')) {
        const issue = issues[target.pathname.split('/').pop()];
        if (issue === undefined) return new Response('{}', { status: 404 });
        return Response.json(issue);
      }
      return new Response('{}', { status: 500 });
    };
  `;
  const result = spawnSync(process.execPath, [
    '--import', `data:text/javascript;base64,${Buffer.from(mock).toString('base64')}`,
    'tools/check-rules.mjs',
  ], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GITHUB_REPOSITORY: repo,
      GH_TOKEN: 'test-token',
      PR_NUMBER: '42',
    },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

const codeFile: ChangedFile = { filename: 'src/engine/core.ts', status: 'modified' };
const docsFile: ChangedFile = { filename: 'docs/DESIGN.md', status: 'modified' };
const openIssue: Issue = { state: 'open' };

describe('分工规则检查', () => {
  it('claude/ 分支只改 .md 时通过', () => {
    const result = run({ headRef: 'claude/design-rule', files: [docsFile, { filename: 'docs/OTHER.md', status: 'added' }] });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('通过');
  });

  it('claude/ 分支改代码时按规则 1 失败并指出路径', () => {
    const result = run({ headRef: 'claude/design-rule', files: [codeFile] });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('规则 1');
    expect(result.stderr).toContain('src/engine/core.ts');
    expect(result.stderr).toContain('.md');
  });

  it('claude/ 分支删除或从代码改名为 .md 也按规则 1 失败', () => {
    const removed = run({ headRef: 'claude/design-rule', files: [{ filename: 'tools/old.ts', status: 'removed' }] });
    expect(removed.status).toBe(1);
    expect(removed.stderr).toContain('规则 1');
    const renamed = run({
      headRef: 'claude/design-rule',
      files: [{ filename: 'docs/new.md', previous_filename: 'src/old.ts', status: 'renamed' }],
    });
    expect(renamed.status).toBe(1);
    expect(renamed.stderr).toContain('src/old.ts');
  });

  it('多文件改动没有关联事项时按规则 2 失败', () => {
    const result = run({ files: [codeFile, { filename: 'src/ui/page.ts', status: 'modified' }] });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('规则 2');
    expect(result.stderr).toContain('Closes #');
    expect(result.stderr).toContain('Refs #');
  });

  it('多文件改动关联本仓库未关闭的 Issue 时通过', () => {
    for (const body of [
      'Closes #7',
      'Fixes: #7',
      'refs #7',
      'Closes example/repo#7',
      'Refs https://github.com/example/repo/issues/7',
    ]) {
      const result = run({
        body: `说明。\n\n${body}`,
        files: [codeFile, { filename: 'src/ui/page.ts' }],
        issues: { 7: openIssue },
      });
      expect(result.status, body).toBe(0);
    }
  });

  it('只改一个文件或只含 .md 的 PR 豁免规则 2', () => {
    expect(run({ files: [codeFile] }).status).toBe(0);
    expect(run({ files: [docsFile, { filename: 'README.md' }], body: '没有关联事项' }).status).toBe(0);
  });

  it('关联事项已关闭、不存在、指向 PR 或别的仓库时按规则 2 失败', () => {
    const closed = run({ body: 'Closes #7', files: [codeFile, docsFile], issues: { 7: { state: 'closed' } } });
    expect(closed.status).toBe(1);
    expect(closed.stderr).toContain('规则 2');
    expect(closed.stderr).toContain('Issue 已关闭');
    const missing = run({ body: 'Refs #8', files: [codeFile, docsFile] });
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('找不到这个 Issue');
    const pull = run({ body: 'Fixes #9', files: [codeFile, docsFile], issues: { 9: { state: 'open', pull_request: {} } } });
    expect(pull.status).toBe(1);
    expect(pull.stderr).toContain('是 PR，不是 Issue');
    const foreign = run({ body: 'Closes other/repo#7', files: [codeFile, docsFile] });
    expect(foreign.status).toBe(1);
    expect(foreign.stderr).toContain('不在本仓库');
  });

  it('文件列表超过一页时继续读取，并按完整列表判断规则', () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({ filename: `docs/${index}.md` }));
    const result = run({
      headRef: 'claude/design-rule',
      files: [...firstPage, { filename: 'src/engine/core.ts' }],
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('src/engine/core.ts');
  });
});
