import { describe, expect, it } from 'vitest';
import { createContent } from '../../src/engine/registry';
import { Sim } from '../../src/engine/sim';
import { createWorld } from '../../src/engine/worldgen';
import { groupTodo, pageTodo, summarize, waiting } from '../../src/ui/todo';

describe('近况上的待办数', () => {
  it('开局没有待办，缴获等人挑时算一件', () => {
    const content = createContent();
    const { world } = createWorld(content, { seed: 'todo', start: 0, scenario: null })!;
    const me = world.people[0];
    expect(waiting(new Sim(world, content), content, me)).toBe(0);
    world.spoils.push({ taker: me.id, from: 1, killed: false, gear: [], coins: 1, artifacts: [], owed: false });
    expect(waiting(new Sim(world, content), content, me)).toBe(1);
    const summary = summarize(new Sim(world, content), content, me);
    expect(summary.all).toBe(1);
    expect(pageTodo(summary, 'home')).toBe(1);
    expect(pageTodo(summary, 'combat')).toBe(1);
    expect(groupTodo(summary, 'combat', 'fight')).toBe(1);
  });
});
