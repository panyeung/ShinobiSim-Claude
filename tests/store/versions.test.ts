import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION } from '../../src/engine/types';
import { OLD } from '../../src/store/upgrade';

/** 更新记录每一节的标题都写着引擎版本，新的在前。合并分支时各节都会留下，拿它对照 OLD。 */
const released = [...readFileSync('CHANGELOG.md', 'utf8').matchAll(/^## .*引擎 (\d+\.\d+\.\d+)/gm)].map((match) => match[1]);

describe('旧引擎版本列表', () => {
  it('当前版本在更新记录最上面有一节', () => {
    expect(released[0], `CHANGELOG.md 最上面要加一节「## 改了什么，引擎 ${ENGINE_VERSION}」`).toBe(ENGINE_VERSION);
  });

  it('更新记录里的旧版本都在 OLD 里，否则那一版的存档打不开', () => {
    const missing = released.filter((version) => version !== ENGINE_VERSION && !OLD.includes(version)).reverse();
    expect(missing, `在 src/store/upgrade.ts 的 OLD 里按版本顺序加上：${missing.map((version) => `'${version}'`).join(', ')}`).toEqual([]);
    expect(OLD, 'OLD 只列旧版本，不含当前版本').not.toContain(ENGINE_VERSION);
  });
});
