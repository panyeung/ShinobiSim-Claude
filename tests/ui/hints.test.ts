import { describe, expect, it } from 'vitest';
import { createContent } from '../../src/engine/registry';
import { Sim } from '../../src/engine/sim';
import { createWorld } from '../../src/engine/worldgen';
import { HINTS, pickHint } from '../../src/ui/hints';

describe('首次提示', () => {
  const content = createContent();
  const { world } = createWorld(content, { seed: 'hint', start: 0, scenario: null })!;
  const sim = new Sim(world, content);
  const me = world.people.find((person) => world.month - person.born >= 18 * 12)!;

  it('编号不重复', () => {
    expect(new Set(HINTS.map((hint) => hint.id)).size).toBe(HINTS.length);
  });

  it('一次一条，看过的不再出，旁观时不出', () => {
    expect(pickHint(sim, me, 'skills', [])?.id).toBe('nature');
    expect(pickHint(sim, me, 'skills', ['nature'])?.id).toBe('gear');
    expect(pickHint(sim, me, 'skills', ['nature', 'gear', 'combo', 'way', 'talent'])).toBeUndefined();
    expect(pickHint(sim, null, 'skills', [])).toBeUndefined();
  });

  it('当上主事而还不是上忍时提一次', () => {
    const own = structuredClone(world);
    const holder = own.people[me.id];
    holder.ninja = 1;
    own.offices[0].holder = holder.id;
    const pick = () => pickHint(new Sim(own, content), holder, 'home', ['captive', 'duty', 'spoils', 'council', 'child'])?.id;
    expect(pick()).toBe('holder');
    holder.ninja = 3;
    expect(pick()).not.toBe('holder');
  });
});
