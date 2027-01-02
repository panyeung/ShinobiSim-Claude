import { describe, expect, it } from 'vitest';
import { createContent } from '../../src/engine/registry';
import type { GameEvent } from '../../src/engine/types';
import { createWorld } from '../../src/engine/worldgen';
import { encodeWorld, MAX_FILE, MAX_TEXT } from '../../src/store/portable';

const options = { seed: 'portable', start: 0, scenario: null };

describe('导出世界文件', () => {
  it('小世界导出成功，体积不超过文件上限', async () => {
    const { world, events } = createWorld(createContent(), options)!;
    const file = await encodeWorld('小世界', world, events, [], false);
    expect(file.length).toBeGreaterThan(0);
    expect(file.length).toBeLessThanOrEqual(MAX_FILE);
  });

  it('文本超限时以 FILE_TOO_LARGE 拒绝，不改动传入的世界与事件', async () => {
    const { world, events } = createWorld(createContent(), options)!;
    const big = 'x'.repeat(MAX_TEXT);
    const note: GameEvent = { id: world.nextEvent, month: world.month, type: 'note', who: [], data: { text: big }, weight: 1 };
    const bigEvents = [...events, note];
    const worldBefore = structuredClone(world);
    const eventsBefore = structuredClone(events);
    const noteBefore = { ...note, who: [...note.who], data: { text: big } };
    let failure: unknown = null;
    try {
      await encodeWorld('大世界', world, bigEvents, [], false);
    } catch (error) {
      failure = error;
    }
    expect(failure).toMatchObject({ code: 'FILE_TOO_LARGE' });
    expect(world).toEqual(worldBefore);
    expect(events).toEqual(eventsBefore);
    expect(bigEvents).toHaveLength(events.length + 1);
    expect(bigEvents.slice(0, events.length)).toEqual(eventsBefore);
    expect(bigEvents.at(-1)).toEqual(noteBefore);
    expect((bigEvents.at(-1)!.data as { text: string }).text).toBe(big);
  });
});
