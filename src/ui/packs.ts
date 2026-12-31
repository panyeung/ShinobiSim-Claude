import type { Mod } from '../mods/schema';

export const modText = (mod: Mod): string => `${JSON.stringify(mod, null, 2)}\n`;
/** 与导出的模组文件逐字节相同，因此安装、存档和导出都走同一条路。 */
export const packBytes = (mod: Mod): Uint8Array => new TextEncoder().encode(modText(mod));
