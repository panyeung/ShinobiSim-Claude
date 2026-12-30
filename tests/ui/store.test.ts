import { afterAll, expect, it, vi } from 'vitest';

vi.stubGlobal('Worker', class { addEventListener(): void {} postMessage(): void {} });
afterAll(() => vi.unstubAllGlobals());
const { getState, set } = await import('../../src/ui/store');

it('换页时没有带目标，就不留着上一页没有取走的目标', () => {
  set({ page: 'family', focus: 'clans:c3' });
  expect(getState().focus).toBe('clans:c3');
  set({ person: 1 });
  expect(getState().focus).toBe('clans:c3');
  set({ page: 'lore' });
  expect(getState().focus).toBeNull();
});

it('中止只影响当前操作，重复点击和旧按钮都不能中止下一次操作', async () => {
  const { attempt, progress } = await import('../../src/ui/store');
  const first = attempt('准备', async (signal) => {
    await Promise.resolve();
    return signal.aborted;
  }, true);
  const cancel = getState().busy!.cancel!;
  progress(1, 3);
  cancel();
  expect(getState().busy).toMatchObject({ label: '正在中止', cancel: null, done: 1 });
  cancel();
  expect(await first).toBe(true);
  expect(getState().busy).toBeNull();
  await attempt('重试', async (signal) => {
    cancel();
    expect(signal.aborted).toBe(false);
    expect(getState().busy?.cancel).toBeTypeOf('function');
  }, true);
});
