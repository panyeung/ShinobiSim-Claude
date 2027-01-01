import { afterEach, describe, expect, it, vi } from 'vitest';
import { present } from '../../src/engine/sim';
import type { Person, World } from '../../src/engine/types';
import { clearWatched, readWatched, saveWatched, watchedCandidates, watchedLabel, watchedOf } from '../../src/ui/watched';
import { newWorld, player } from '../engine/helpers';

interface Staged {
  world: World;
  me: Person;
  here: Person[];
  living: Person[];
}

/** 以主角所在地为舞台，取若干在世、在场、同地的人做受试者。 */
function stage(): Staged {
  const world = newWorld('watched-entry');
  const me = player(world);
  me.activity = null;
  const living = world.people.filter((person) => person.id !== me.id && person.died === null && present(person));
  const here = living.slice(0, 6);
  for (const person of here) {
    person.loc = me.loc;
    person.activity = null;
  }
  return { world, me, here, living };
}

describe('关注候选与本地偏好', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('只返回当前视角可见的在世人物：不含已故、不在场、隐藏与当前主角', () => {
    const { world, me, here, living } = stage();
    const [control, dead, realm, jailed, walker] = here;
    dead.died = world.month;
    realm.loc = 'e1';
    jailed.captive = { by: me.id, since: world.month };
    walker.activity = { kind: 'travel', path: [], leg: 0, legLeft: 1, left: 1, total: 1, contract: null };
    const other = world.provinces.find((province) => province !== me.loc)!;
    const away = living.find((person) => !here.includes(person))!;
    away.loc = other;
    away.activity = null;

    const known = watchedCandidates(world, me, false).map((person) => person.id);
    expect(known).toContain(control.id);
    for (const hidden of [dead, realm, jailed, walker, away]) expect(known).not.toContain(hidden.id);
    expect(known).not.toContain(me.id);

    const all = watchedCandidates(world, me, true).map((person) => person.id);
    expect(all).toContain(control.id);
    expect(all).toContain(away.id);
    for (const hidden of [dead, realm, jailed, walker]) expect(all).not.toContain(hidden.id);
    expect(all).not.toContain(me.id);
  });

  it('同名两人按身份各自保留，显示名可读区分且不写内部编号', () => {
    const { world, me, here } = stage();
    const [a, b, unique] = here;
    a.name = '重名';
    b.name = '重名';
    a.born = world.month - 300;
    b.born = world.month - 120;
    unique.name = '独名';
    expect(a.id).not.toBe(b.id);
    const list = watchedCandidates(world, me, true);
    expect(list.map((person) => person.id)).toEqual(expect.arrayContaining([a.id, b.id]));
    const place = (person: Person) => (person.id === a.id ? '甲地' : person.id === b.id ? '乙地' : '别处');
    const labelA = watchedLabel(world, a, list, place);
    const labelB = watchedLabel(world, b, list, place);
    expect(labelA).toBe('重名（25 岁，甲地）');
    expect(labelB).toBe('重名（10 岁，乙地）');
    expect(labelA).not.toBe(labelB);
    expect(labelA).not.toContain(`#${a.id}`);
    expect(watchedLabel(world, unique, list, place)).toBe('独名');
  });

  it('存储的编号要重新核对：不存在、已故、看不见或就是主角都视为未关注', () => {
    const { world, me, here, living } = stage();
    const [alias, dead] = here;
    dead.died = world.month;
    const other = world.provinces.find((province) => province !== me.loc)!;
    const away = living.find((person) => !here.includes(person))!;
    away.loc = other;
    away.activity = null;
    expect(watchedOf(world, me, false, alias.id)).toBe(alias.id);
    expect(watchedOf(world, me, true, away.id)).toBe(away.id);
    expect(watchedOf(world, me, false, away.id)).toBeNull();
    expect(watchedOf(world, me, true, dead.id)).toBeNull();
    expect(watchedOf(world, me, true, me.id)).toBeNull();
    expect(watchedOf(world, me, true, 999999)).toBeNull();
    expect(watchedOf(world, me, true, null)).toBeNull();
  });

  it('本机关注偏好按分支隔离，损坏或不存在时读作未关注', () => {
    const db = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => db.get(key) ?? null,
      setItem: (key: string, value: string) => void db.set(key, value),
      removeItem: (key: string) => void db.delete(key),
    });
    expect(readWatched('branch-a')).toBeNull();
    saveWatched('branch-a', 7);
    expect(readWatched('branch-a')).toBe(7);
    expect(readWatched('branch-b')).toBeNull();
    saveWatched('branch-b', 9);
    expect(readWatched('branch-a')).toBe(7);
    expect(readWatched('branch-b')).toBe(9);
    saveWatched('branch-a', null);
    expect(readWatched('branch-a')).toBeNull();
    expect(readWatched('branch-b')).toBe(9);
    saveWatched('branch-a', 5);
    expect(db.size).toBe(2);
    const stored = [...db.keys()].find((key) => key.includes('branch-a'))!;
    db.set(stored, '{');
    expect(readWatched('branch-a')).toBeNull();
    clearWatched('branch-b');
    expect(readWatched('branch-b')).toBeNull();
  });
});
