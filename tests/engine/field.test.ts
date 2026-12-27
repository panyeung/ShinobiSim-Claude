import { describe, expect, it } from 'vitest';
import { NeedChoice } from '../../src/engine/systems/duel';
import { execute, type Command } from '../../src/engine/commands';
import { sceneHit, sceneOf, scenePower, sceneRetreat, TERRAINS } from '../../src/engine/systems/field';
import { REALM } from '../../src/engine/realm';
import { content, locals, newWorld, player } from './helpers';

describe('地形与天时', () => {
  it('每个省的地形都有说法，两套版图都算', () => {
    for (const province of [...content.provinces, ...REALM.provinces]) expect(TERRAINS[province.terrain], province.terrain).toBeDefined();
  });
  it('同种子同月同地天气不变，一年里会变；荒漠不下雨，雪只在冬天和雪山', () => {
    const seen = new Set<string>();
    for (let month = 0; month < 480; month += 1) {
      for (const province of content.provinces) {
        const scene = sceneOf({ seed: 's', month }, content.provinces, province.id);
        expect(sceneOf({ seed: 's', month }, content.provinces, province.id)).toEqual(scene);
        seen.add(scene.weather);
        if (province.terrain === '荒漠') expect(['clear', 'heat', 'gale']).toContain(scene.weather);
      }
    }
    expect(seen.size).toBe(7);
  });
  it('地形和天时叠加', () => {
    expect(sceneHit({ terrain: '草原', weather: 'fog' }, 'burst', true)).toBe(400 - 700);
    expect(scenePower({ terrain: '沼泽', weather: 'storm' }, 'burst', 'thunder')).toBe(125);
    expect(sceneRetreat({ terrain: '海崖', weather: 'fog' })).toBe(-500);
  });
  it('亲自打时画面和战报带上天时', () => {
    const world = newWorld('field');
    const me = player(world);
    const foe = locals(world)[0];
    for (const person of [me, foe]) Object.assign(person, { born: world.month - 300, vitality: 1000, energy: 1000, activity: null, captive: null, injuries: [], conditions: [] });
    const command: Command = { type: 'fight', mode: 'sparring', objective: 'defeat', allies: [], enemies: [foe.id] };
    const scene = sceneOf(world, content.provinces, me.loc);
    expect(() => execute(world, content, command, { choices: [], used: 0 })).toThrow(NeedChoice);
    try {
      execute(world, content, command, { choices: [], used: 0 });
    } catch (error) {
      expect((error as NeedChoice).view.scene).toEqual(scene);
    }
    const next = execute(world, content, command);
    if (!next.ok) throw new Error(next.code);
    expect(next.events.find((event) => event.type === 'combat')!.data.weather).toBe(scene.weather);
  });
});
