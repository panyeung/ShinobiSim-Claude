import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_FILE, MAX_TEXT } from '../../src/store/portable';
import { shareLimitText } from '../../src/ui/pages/saves-share';

describe('分享区的导出上限说明', () => {
  it('文字和导出的上限常量同源', () => {
    expect(shareLimitText).toBe(`压缩后的世界文件不超过 ${MAX_FILE / 1024 / 1024} MiB，解压后不超过 ${MAX_TEXT / 1024 / 1024} MiB。`);
    expect(shareLimitText).toContain('16 MiB');
    expect(shareLimitText).toContain('64 MiB');
  });

  it('存档页的分享区直接显示这段说明', () => {
    const source = readFileSync('src/ui/pages/saves.tsx', 'utf8');
    expect(source).toContain("from './saves-share'");
    const start = source.indexOf('<Section title="分享"');
    expect(start).toBeGreaterThan(-1);
    const end = source.indexOf('</Section>', start);
    const section = source.slice(start, end);
    expect(section).toContain('<Explain title="分享">');
    expect(section).toContain('<p class="muted">{shareLimitText}</p>');
    expect(section.indexOf('shareLimitText')).toBeLessThan(section.indexOf('导出世界文件'));
  });
});
