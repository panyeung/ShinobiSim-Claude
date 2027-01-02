import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { advanceMonth, type PauseReason } from '../../src/engine/advance';
import type { World } from '../../src/engine/types';
import { content, newWorld, player } from './helpers';

/** 当月到期的奇毒：本月必定真实死亡，用来构造「死亡月份」的输入。 */
function doomed(world: World, id: number): void {
  world.people[id].conditions.push({ kind: 'bane', severity: 3, since: world.month, until: world.month, calm: 0 });
}

const beforeWatched = new Set<PauseReason>(['succession', 'scenario', 'rule']);
/** 关注只会在 succession/scenario/rule 之后插入一个 watched，其它原因的顺序不变。 */
function expectedReasons(baseline: readonly PauseReason[], watch: boolean): PauseReason[] {
  if (!watch) return [...baseline];
  const head = baseline.filter((reason) => beforeWatched.has(reason));
  const tail = baseline.filter((reason) => !beforeWatched.has(reason));
  return [...head, 'watched', ...tail];
}

describe('关注的人身故时暂停', () => {
  it('关注一名本月死亡的非主角：世界逐字段不变，只在原因里多一个 watched', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 20000 }),
      fc.integer({ min: 0, max: 1000 }),
      (n, pick) => {
        const base = newWorld(`watched-${n}`);
        const victims = base.people.filter((person) => person.died === null && person.id !== base.player.id);
        expect(victims.length).toBeGreaterThan(0);
        const victim = victims[pick % victims.length];
        const plainWorld = structuredClone(base);
        const watchedWorld = structuredClone(base);
        doomed(plainWorld, victim.id);
        doomed(watchedWorld, victim.id);
        const plain = advanceMonth(plainWorld, content);
        const watched = advanceMonth(watchedWorld, content, undefined, victim.id);
        expect(plain.events.some((event) => event.type === 'death' && event.who[0] === victim.id)).toBe(true);
        expect(watchedWorld).toEqual(plainWorld);
        expect(watched.events).toEqual(plain.events);
        expect(watchedWorld.player.id).toBe(plainWorld.player.id);
        expect(watched.reasons).toEqual(expectedReasons(plain.reasons, true));
        expect(watched.reasons.filter((reason) => reason === 'watched')).toHaveLength(1);
        expect(plain.reasons).not.toContain('watched');
      },
    ), { numRuns: 30 });
  });

  it('关注谁与是否额外暂停一一对应：死亡月份多看一个 watched，其余原因逐项相同', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 20000 }),
      fc.integer({ min: 0, max: 1000 }),
      fc.integer({ min: 0, max: 3 }),
      fc.integer({ min: 0, max: 1000 }),
      (n, pick, mode, otherPick) => {
        const base = newWorld(`watched-${n}`);
        const others = base.people.filter((person) => person.died === null && person.id !== base.player.id);
        const victim = others[pick % others.length];
        const other = others[otherPick % others.length];
        const target = mode === 0 ? null : mode === 1 ? victim.id : mode === 2 ? base.player.id : other.id;
        const plainWorld = structuredClone(base);
        const watchedWorld = structuredClone(base);
        doomed(plainWorld, victim.id);
        doomed(watchedWorld, victim.id);
        const plain = advanceMonth(plainWorld, content);
        const watched = advanceMonth(watchedWorld, content, undefined, target);
        const died = target !== null && target !== base.player.id
          && plain.events.some((event) => event.type === 'death' && event.who[0] === target);
        expect(watchedWorld).toEqual(plainWorld);
        expect(watched.events).toEqual(plain.events);
        expect(watched.reasons).toEqual(expectedReasons(plain.reasons, died));
        expect(watched.reasons.filter((reason) => reason === 'watched')).toHaveLength(died ? 1 : 0);
        expect(plain.reasons).not.toContain('watched');
      },
    ), { numRuns: 30 });
  });

  it('关注的人当月没有死亡就不额外暂停', () => {
    const base = newWorld('watched-none');
    const victim = base.people.find((person) => person.died === null && person.id !== base.player.id)!;
    const watcher = base.people.find((person) => person.died === null && person.id !== base.player.id && person.id !== victim.id)!;
    const plainWorld = structuredClone(base);
    const watchedWorld = structuredClone(base);
    doomed(plainWorld, victim.id);
    doomed(watchedWorld, victim.id);
    const plain = advanceMonth(plainWorld, content);
    const watched = advanceMonth(watchedWorld, content, undefined, watcher.id);
    expect(plain.events.some((event) => event.type === 'death' && event.who[0] === watcher.id)).toBe(false);
    expect(watched.reasons).toEqual(plain.reasons);
    expect(watched.reasons).not.toContain('watched');
  });

  it('关注当前主角不额外加 watched，仍由 succession 表达；主角去世时也如此', () => {
    const base = newWorld('watched-player');
    const me = player(base);
    const plainWorld = structuredClone(base);
    const watchedWorld = structuredClone(base);
    doomed(plainWorld, me.id);
    doomed(watchedWorld, me.id);
    const plain = advanceMonth(plainWorld, content);
    const watched = advanceMonth(watchedWorld, content, undefined, me.id);
    expect(plain.reasons).toContain('succession');
    expect(watched.reasons).not.toContain('watched');
    expect(watched.reasons).toEqual(plain.reasons);
    expect(watchedWorld).toEqual(plainWorld);
    expect(watched.events).toEqual(plain.events);
  });
});
