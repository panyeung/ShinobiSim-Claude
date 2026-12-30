import { describe, expect, it } from 'vitest';
import { imageIds } from '../../tools/image-ids';
import { wants } from '../../tools/image-wants';
import { SWORDS } from '../../src/engine/systems/blades';
import { EYES } from '../../src/engine/systems/eyes';
import { GEAR } from '../../src/engine/systems/gear';
import { FAMILIES } from '../../src/engine/systems/summons';
import { WAYS } from '../../src/engine/systems/ways';
import { EYE_KINDS, GEAR_IDS, WAY_KINDS } from '../../src/engine/types';
import { EYE_ARTS } from '../../src/content/eyes';
import { assignFaces, faceOf, fileId, IMAGE_KINDS, imageIssues, momentOf, nationCrest, nearestStage, STAGES, stageOf, swordPicture } from '../../src/ui/image-spec';
import { createContent } from '../../src/engine/registry';
import { createWorld } from '../../src/engine/worldgen';

const person = (id: number, born: number, died: number | null = null) => ({ id, born, died });

describe('图像', () => {
  it('在世的人不共用一张脸，去世后才让给之后出生的人', () => {
    const people = [person(0, -300, 10), person(1, -200), person(2, 5), person(3, 20), person(4, 30)];
    const faces = assignFaces({ seed: 'x', people }, ['a', 'b']);
    expect(new Set([faces.get(0), faces.get(1)])).toEqual(new Set(['a', 'b']));
    expect(faces.has(2)).toBe(false);
    expect(faces.get(3)).toBe(faces.get(0));
    expect(faces.has(4)).toBe(false);
  });

  it('一个人的脸一生不变：后来的生死不改变先前的分配', () => {
    const sets = Array.from({ length: 6 }, (_, index) => `set-${index}`);
    const early = [person(0, -300), person(1, -200), person(2, -100), person(3, 5)];
    const late = [person(0, -300, 40), person(1, -200, 6), person(2, -100), person(3, 5, 90), person(4, 41), person(5, 95)];
    const before = assignFaces({ seed: 's', people: early }, sets);
    const after = assignFaces({ seed: 's', people: late }, sets);
    for (const [id, face] of before) expect(after.get(id)).toBe(face);
  });

  it('按年纪换图，五档分界为 13、20、40、55 岁，缺中年沿用成年图；没有画像时为空', () => {
    expect(Object.keys(STAGES)).toEqual(['child', 'youth', 'adult', 'middle', 'elder']);
    expect([0, 12 * 12, 13 * 12 - 1, 13 * 12, 20 * 12 - 1, 20 * 12, 40 * 12 - 1, 40 * 12, 55 * 12 - 1, 55 * 12].map(stageOf))
      .toEqual(['child', 'child', 'child', 'youth', 'youth', 'adult', 'adult', 'middle', 'middle', 'elder']);
    expect(nearestStage('middle', ['adult', 'elder'])).toBe('adult');
    expect(nearestStage('middle', ['child', 'youth', 'adult', 'elder'])).toBe('adult');
    expect(nearestStage('middle', ['middle', 'adult', 'elder'])).toBe('middle');
    expect(nearestStage('middle', ['elder'])).toBe('elder');
    expect(nearestStage('child', ['adult', 'elder'])).toBe('adult');
    expect(nearestStage('elder', ['child', 'youth', 'adult'])).toBe('adult');
    expect(nearestStage('child', [])).toBeNull();
    const { world } = createWorld(createContent(), { seed: 'faces', start: 0, scenario: null })!;
    expect(faceOf(world, world.people[0], {})).toBeNull();
    const again = createWorld(createContent(), { seed: 'faces', start: 0, scenario: null })!.world;
    expect(again.people.filter((item) => faceOf(again, item, { one: ['adult'], two: ['adult', 'elder'] }) !== null)).toHaveLength(2);
  });

  it('只有旧四幅画像时，中年人物沿用成年图', () => {
    const { world } = createWorld(createContent(), { seed: 'legacy', start: 0, scenario: null })!;
    const person = world.people.find((item) => item.died === null)!;
    person.born = world.month - 45 * 12;
    const legacy = Object.fromEntries(Array.from({ length: 200 }, (_, index) => [`set-${index}`, ['child', 'youth', 'adult', 'elder']]));
    expect(faceOf(world, person, legacy)).toMatch(/\/adult$/u);
  });

  it('横幅先画要紧的事，没有图或没有大事就画时节', () => {
    expect(momentOf(['choice', 'war', 'coin'], 0, () => true)).toBe('war');
    expect(momentOf(['war', 'coin'], 0, (id) => id !== 'war')).toBe('coin');
    expect([0, 1, 2, 5, 8, 11, 14].map((month) => momentOf([], month, () => true))).toEqual(['winter', 'winter', 'spring', 'summer', 'autumn', 'winter', 'spring']);
    expect(momentOf(['war'], 3, () => false)).toBeNull();
  });

  it('九头尾兽各有图位，清单写了名字和样子', () => {
    expect(imageIds.beasts).toEqual(['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9']);
    const list = wants('beasts', 0, true);
    expect(list).toHaveLength(9);
    expect(list[0].file).toBe('beasts/b1.png');
    expect(list[0].prompt).toContain('一尾盐蜥');
    expect(list[8].prompt).toContain('九尾玄鳞虎');
    expect(list[8].prompt).toContain('通体黑鳞，九尾各自摆动，低吼时鸟兽都伏在地上。');
  });

  it('五大国与国家组织各有纹章图位，清单写了名字和样子', () => {
    expect(imageIds.nations).toEqual(['fire', 'wind', 'water', 'earth', 'thunder']);
    expect(imageIds.organizations).toEqual(['anbu', 'root', 'blades', 'gangs', 'black-market']);
    expect(nationCrest('炎阳之国')).toBe('fire');
    expect(nationCrest('风见之国')).toBe('wind');
    expect(nationCrest('霜岭之国')).toBe('water');
    expect(nationCrest('岩垣之国')).toBe('earth');
    expect(nationCrest('鸣雷之国')).toBe('thunder');
    expect(nationCrest('新炎阳之国')).toBe('fire');
    expect(nationCrest('苇桥之国')).toBeNull();
    const nations = wants('nations', 0, true);
    expect(nations).toHaveLength(5);
    expect(nations.map((item) => item.file)).toEqual(['nations/fire.png', 'nations/wind.png', 'nations/water.png', 'nations/earth.png', 'nations/thunder.png']);
    expect(nations[0].prompt).toContain('炎阳之国');
    expect(nations[0].prompt).toContain('烈日');
    const organizations = wants('organizations', 0, true);
    expect(organizations).toHaveLength(5);
    expect(organizations.map((item) => item.file)).toEqual(['organizations/anbu.png', 'organizations/root.png', 'organizations/blades.png', 'organizations/gangs.png', 'organizations/black-market.png']);
    expect(organizations[0].prompt).toContain('暗部');
    expect(organizations[4].prompt).toContain('黑市');
  });

  it('五大国版图的十二个省各有风景图位，清单写了名字和样子', () => {
    const ids = ['pf1', 'pf2', 'pf3', 'pe1', 'pe2', 'pe3', 'pt1', 'pt2', 'pt3', 'ps1', 'ps2', 'ps3'];
    expect(ids.every((id) => imageIds.places.includes(id))).toBe(true);
    const list = wants('places', 0, true);
    const found = ids.map((id) => list.find((item) => item.file === `places/${id}.png`));
    expect(found.every((item) => item !== undefined)).toBe(true);
    expect(found[0]!.width).toBe(1200);
    expect(found[0]!.height).toBe(500);
    expect(found[0]!.prompt).toContain('炎阳');
    expect(found[0]!.prompt).toContain('日头毒辣的盆地，地下有温泉，铁器晒得烫手。');
    expect(found[11]!.prompt).toContain('药泉');
    expect(found[11]!.prompt).toContain('热气蒸着药草香，各国的伤员常被送来。');
  });

  it('七把名刀各有图位，清单写了名字和样子', () => {
    expect(imageIds.swords).toEqual(['s1', 's2', 's3', 's4', 's5', 's6', 's7']);
    expect(SWORDS.map((_, index) => swordPicture(index))).toEqual(imageIds.swords);
    const list = wants('swords', 0, true);
    expect(list).toHaveLength(7);
    expect(list.map((item) => item.file)).toEqual(imageIds.swords.map((id) => `swords/${id}.png`));
    expect(list[0].width).toBe(480);
    expect(list[0].height).toBe(480);
    expect(list[0].prompt).toContain('断潮');
    expect(list[4].prompt).toContain('焚札');
    expect(list[6].prompt).toContain('噬气');
    expect(SWORDS.every((sword, index) => list[index].prompt.includes(sword.name) && list[index].prompt.includes(sword.desc))).toBe(true);
  });

  it('装备与忍具各有图位，清单写了名字和样子', () => {
    expect(imageIds.gear).toEqual([...GEAR_IDS]);
    const list = wants('gear', 0, true);
    expect(list).toHaveLength(16);
    expect(list.map((item) => item.file)).toEqual(GEAR_IDS.map((id) => `gear/${id}.png`));
    expect(list[0].width).toBe(480);
    expect(list[0].height).toBe(480);
    expect(list[0].prompt).toContain('短刀');
    expect(list[7].prompt).toContain('手里剑');
    expect(list[15].prompt).toContain('封术卷');
    expect(GEAR_IDS.every((id) => list.find((item) => item.file === `gear/${id}.png`)!.prompt.includes(GEAR[id].name))).toBe(true);
  });

  it('三条专长路线各有图位，清单写了名字和样子', () => {
    expect(imageIds.ways).toEqual([...WAY_KINDS]);
    const list = wants('ways', 0, true);
    expect(list).toHaveLength(3);
    expect(list.map((item) => item.file)).toEqual(WAY_KINDS.map((id) => `ways/${id}.png`));
    expect(list[0].width).toBe(480);
    expect(list[0].height).toBe(480);
    expect(list[0].prompt).toContain('傀儡师');
    expect(list[1].prompt).toContain('封印结界师');
    expect(list[2].prompt).toContain('感知忍者');
    expect(WAY_KINDS.every((id) => list.find((item) => item.file === `ways/${id}.png`)!.prompt.includes(WAYS[id].name))).toBe(true);
  });

  it('十族通灵兽各有图位，清单写了名字和样子', () => {
    expect(imageIds.summons).toEqual(FAMILIES.map((family) => family.id));
    const list = wants('summons', 0, true);
    expect(list).toHaveLength(10);
    expect(list.map((item) => item.file)).toEqual(FAMILIES.map((family) => `summons/${family.id}.png`));
    expect(list[0].width).toBe(480);
    expect(list[0].height).toBe(480);
    expect(list[0].prompt).toContain('鸣泽蟾');
    expect(list[9].prompt).toContain('镰尾鼬');
    expect(FAMILIES.every((family) => { const prompt = list.find((item) => item.file === `summons/${family.id}.png`)!.prompt; return prompt.includes(family.name) && prompt.includes(family.desc); })).toBe(true);
  });

  it('三种瞳术眼纹与十二个独有能力各有图位，清单写了名字和样子', () => {
    expect(imageIds.eyes).toEqual([...EYE_KINDS]);
    expect(imageIds['eye-arts']).toEqual(EYE_ARTS.map((art) => art.id));
    const eyes = wants('eyes', 0, true);
    expect(eyes).toHaveLength(3);
    expect(eyes.map((item) => item.file)).toEqual(EYE_KINDS.map((id) => `eyes/${id}.png`));
    expect(eyes[0].width).toBe(480);
    expect(eyes[0].height).toBe(480);
    expect(eyes[0].prompt).toContain('澄镜瞳');
    expect(eyes[1].prompt).toContain('追风瞳');
    expect(eyes[2].prompt).toContain('余烬瞳');
    expect(EYE_KINDS.every((id) => eyes.find((item) => item.file === `eyes/${id}.png`)!.prompt.includes(EYES[id].name) && eyes.find((item) => item.file === `eyes/${id}.png`)!.prompt.includes(EYES[id].desc))).toBe(true);
    const arts = wants('eye-arts', 0, true);
    expect(arts).toHaveLength(12);
    expect(arts.map((item) => item.file)).toEqual(EYE_ARTS.map((art) => `eye-arts/${art.id}.png`));
    expect(arts[0].prompt).toContain('回照');
    expect(arts[11].prompt).toContain('倒悬');
    expect(EYE_ARTS.every((art) => { const prompt = arts.find((item) => item.file === `eye-arts/${art.id}.png`)!.prompt; return prompt.includes(art.name) && prompt.includes(art.desc); })).toBe(true);
  });

  it('剧本包里的条目也有位置，文件名不带冒号', () => {
    expect(imageIds.packs).toContain('mod-last-well');
    expect(imageIds.events.some((id) => id.startsWith('mod-far-seasons.'))).toBe(true);
    expect(Object.values(imageIds).flat().every((id) => /^[a-z0-9.-]+$/i.test(id))).toBe(true);
    expect(fileId('mod-a:b')).toBe('mod-a.b');
    expect(imageIds.headers).toEqual(expect.arrayContaining(['map', 'nations', 'mystery', 'intel', 'people', 'ranks', 'chronicle', 'lore', 'skills', 'projects', 'contracts', 'combat', 'family', 'saves', 'settings']));
  });

  it('待画清单不重样，人物先画成年再画其余四幅，都以成年像作参考', () => {
    const stages = ['adult', 'child', 'youth', 'middle', 'elder'] as const;
    const list = wants('people', 2, true);
    expect(list.map((item) => item.file.split('/')[2])).toEqual([...stages, ...stages].map((stage) => `${stage}.png`));
    const first = list.slice(0, stages.length);
    expect(first[0].refer).toBeUndefined();
    expect(first.slice(1).map((item) => item.refer)).toEqual(Array(4).fill('people/person-01/adult'));
    stages.forEach((stage, index) => expect(first[index].prompt).toContain(STAGES[stage]));
    const all = wants(undefined, 2, true);
    expect(new Set(all.map((item) => item.file)).size).toBe(all.length);
    expect(() => wants('cats')).toThrow('没有「cats」');
  });

  it('指出放错地方、尺寸不对和过大的图', () => {
    const ids = { ...Object.fromEntries(Object.keys(IMAGE_KINDS).map((kind) => [kind, [] as string[]])), places: ['p1'] } as unknown as Parameters<typeof imageIssues>[1];
    const good = { ...IMAGE_KINDS.places, path: 'places/p1.webp', bytes: 1000 };
    expect(imageIssues(good, ids)).toEqual([]);
    expect(imageIssues({ ...good, path: 'places/p9.png', width: 5, bytes: 999_999 }, ids)).toHaveLength(4);
    expect(imageIssues({ ...good, path: 'cats/p1.webp' }, ids)).toHaveLength(1);
    const face = { ...IMAGE_KINDS.people, bytes: 1 };
    expect(imageIssues({ ...face, path: 'people/person-01/adult.webp' }, ids)).toEqual([]);
    expect(imageIssues({ ...face, path: 'people/person-01/middle.webp' }, ids)).toEqual([]);
    expect(imageIssues({ ...face, path: 'people/person-01/old.webp' }, ids)).toHaveLength(1);
    expect(imageIssues({ ...face, path: 'people/adult.webp' }, ids)).toHaveLength(1);
  });
});
