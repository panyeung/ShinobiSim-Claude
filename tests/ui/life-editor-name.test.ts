import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { previewTitle } from '../../src/ui/pages/life-editor';

const FALLBACK = '人生事件预览';
const blanks = fc.array(fc.constantFrom(' ', '\u3000', '\t', '\n', '\r'), { maxLength: 8 }).map((chars) => chars.join(''));

describe('M10-11 人生事件预览标题兜底', () => {
  it('标题为空或全是空白时回退到「人生事件预览」', () => {
    expect(previewTitle('', (text) => text)).toBe(FALLBACK);
    for (const text of [' ', '   ', '\u3000', '\u3000\t\n', ' \u3000\t\r\n ']) expect(previewTitle(text, (value) => value)).toBe(FALLBACK);
    expect(previewTitle('\u3000 ', () => '不该出现')).toBe(FALLBACK);
    fc.assert(fc.property(blanks, (text) => {
      expect(previewTitle(text, (value) => value)).toBe(FALLBACK);
      expect(previewTitle(text, () => '不该渲染')).toBe(FALLBACK);
    }));
  });

  it('正常标题保持原有渲染，不被通用名称替换', () => {
    expect(previewTitle('河灯', (text) => text)).toBe('河灯');
    expect(previewTitle('{me}的河灯', (text) => text.replace('{me}', '佐仓千寻'))).toBe('佐仓千寻的河灯');
    fc.assert(fc.property(fc.string(), (title) => {
      fc.pre(title.trim() !== '');
      const render = (text: string): string => `〈${text}〉`;
      expect(previewTitle(title, render)).toBe(render(title));
    }));
  });
});
