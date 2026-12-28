// 瞳术能力的检查，供 content.ts 使用。一个能力一个文件，见 docs/EYES.md。
import { z } from 'zod';
import { AREAS } from '../src/engine/types';
import { EYE_SCHOOLS, type EyeArtDef } from '../src/engine/systems/eye-types';

export const eyeArt = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]{1,30}$/), name: z.string().min(2).max(6), school: z.enum(EYE_SCHOOLS), desc: z.string().min(8).max(40),
  skill: z.enum(['ninjutsu', 'taijutsu', 'genjutsu']), energy: z.int().min(20).max(100), hit: z.int().min(-300).max(600), power: z.int().min(-30).max(70),
  distances: z.array(z.int().min(0).max(2)).min(1).max(3), area: z.enum(AREAS), effect: z.enum(['guard', 'bind', 'close', 'withdraw']).optional(),
});

export function checkEyes(files: readonly { file: string; raw: unknown }[], style: (text: string) => string[]): { issues: { file: string; at: string; message: string }[]; arts: EyeArtDef[] } {
  const issues: { file: string; at: string; message: string }[] = [];
  const arts: EyeArtDef[] = [];
  const names = new Set<string>();
  for (const { file, raw } of files) {
    const parsed = eyeArt.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) issues.push({ file, at: issue.path.join('.'), message: issue.message });
      continue;
    }
    const art = parsed.data as EyeArtDef;
    if (file !== `content/eyes/${art.id}.json`) issues.push({ file, at: 'id', message: `文件名要与编号一致，应为 ${art.id}.json` });
    if (names.has(art.name)) issues.push({ file, at: 'name', message: '名字重复' });
    names.add(art.name);
    for (const at of ['name', 'desc'] as const) for (const message of style(art[at])) issues.push({ file, at, message });
    arts.push(art);
  }
  for (const school of EYE_SCHOOLS) if (!arts.some((art) => art.school === school)) issues.push({ file: 'content/eyes', at: school, message: '每个方向至少要有一个能力' });
  return { issues, arts: arts.sort((a, b) => (a.id < b.id ? -1 : 1)) };
}
