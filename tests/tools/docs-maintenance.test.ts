import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const title = '交接文档维护';
const marker = '<!-- documentation-maintenance -->';
const noFindings = '未发现需要核对的条目。';
const finding = '交接中的路径找不到。';
const bodyFor = (note: string) => `${marker}\n每日检查的候选项。Hermes 处理明确修正，Codex 核对规则冲突。\n\n${note === noFindings ? note : `- ${note}`}`;

function report(findings: string[], issue?: { state: 'open' | 'closed'; body: string }) {
  const items = issue ? [{ ...issue, number: 42, title, html_url: 'https://example.test/issues/42' }] : [];
  const mock = `
    globalThis.fetch = async (url, options) => {
      if (new URL(url).pathname === '/search/issues' && options.method === 'GET') {
        return Response.json({ items: ${JSON.stringify(items)} });
      }
      console.log('WRITE ' + JSON.stringify({ path: new URL(url).pathname, method: options.method, body: JSON.parse(options.body) }));
      return Response.json(${JSON.stringify({ number: 42, html_url: 'https://example.test/issues/42' })});
    };
  `;
  const output = execFileSync(process.execPath, [
    '--import', `data:text/javascript;base64,${Buffer.from(mock).toString('base64')}`,
    'tools/docs-maintenance.mjs', 'report',
  ], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GITHUB_REPOSITORY: 'example/repo',
      GH_TOKEN: 'test-token',
      GITHUB_STEP_SUMMARY: '',
      DOC_FINDINGS: JSON.stringify(findings),
    },
  });
  return output.split(/\r?\n/).filter((line) => line.startsWith('WRITE ')).map((line) => JSON.parse(line.slice(6)));
}

describe('交接文档维护事项', () => {
  it.each([finding, noFindings])('发现归零时以已完成关闭事项（原正文包含「%s」）', (note) => {
    expect(report([], { state: 'open', body: bodyFor(note) })).toEqual([{
      path: '/repos/example/repo/issues/42',
      method: 'PATCH',
      body: { body: bodyFor(noFindings), state: 'closed', state_reason: 'completed' },
    }]);
  });

  it('有发现时重开同一个事项，即使正文没有变化', () => {
    expect(report([finding], { state: 'closed', body: bodyFor(finding) })).toEqual([{
      path: '/repos/example/repo/issues/42',
      method: 'PATCH',
      body: { body: bodyFor(finding), state: 'open' },
    }]);
  });

  it('正文和状态一致时不更新，没有发现时不新建事项', () => {
    expect(report([], { state: 'closed', body: bodyFor(noFindings) })).toEqual([]);
    expect(report([finding], { state: 'open', body: bodyFor(finding) })).toEqual([]);
    expect(report([])).toEqual([]);
  });

  it('首次发现问题时创建维护事项', () => {
    expect(report([finding])).toEqual([{
      path: '/repos/example/repo/issues',
      method: 'POST',
      body: { title, body: bodyFor(finding), labels: ['documentation'] },
    }]);
  });
});
