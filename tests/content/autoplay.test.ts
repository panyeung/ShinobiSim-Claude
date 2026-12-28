import { describe, expect, it } from 'vitest';
import { createContent } from '../../src/engine/registry';
import { FESTIVALS } from '../../src/engine/systems/festival';
import { inSource, report } from '../../tools/autoplay';
import { MAKERS, NOT_YET, TURN, PERSONAS, playGame, SETUP_COMMANDS, type Game } from '../../tools/autoplay-bot';

const content = createContent();
const plain = (game: Game) => ({ ...game, world: [...game.world], player: [...game.player] });

describe('自动试玩', () => {
  it('同样的种子玩出同样的一局，每种玩家都走得下去', () => {
    const games = PERSONAS.map((persona) => plain(playGame(content, persona, 'autoplay-test', 24)));
    expect(games.map((game) => game.error)).toEqual(PERSONAS.map(() => null));
    expect(games.every((game) => game.months === 24 && Object.keys(game.used).length > 0)).toBe(true);
    expect(plain(playGame(content, PERSONAS[0], 'autoplay-test', 24))).toEqual(games[0]);
    const text = report(games, content, 24);
    expect(text).toContain('## 空等');
    expect(text).toContain('## 内容');
    expect(text).toContain('五大国版图，中等规模');
    expect(text).toContain('## 节庆');
    const national = FESTIVALS.filter((item) => item.town !== undefined);
    expect(games.some((game) => national.some((item) => (game.tally[`festival:joined:${item.name}`] ?? 0) > 0))).toBe(true);
    expect(games.every((game) => (game.used.festival ?? 0) === (game.tally['mine:festival_joined'] ?? 0))).toBe(true);
  }, 60_000);

  it('旧版图仍可试玩，但没有五大国特有的节庆', () => {
    const persona = { ...PERSONAS[0], habits: { ...PERSONAS[0].habits, festival: 1 } };
    const game = plain(playGame(content, persona, 'autoplay-test', 24, 'legacy'));
    expect(game.error).toBeNull();
    expect(game.used.festival).toBeGreaterThan(0);
    for (const item of FESTIVALS.filter((entry) => entry.town !== undefined)) {
      expect(game.tally[`festival:available:${item.name}`]).toBeUndefined();
    }
    expect(report([game], content, 24, 'legacy')).toContain('两国旧版图，原有开局规模');
  });

  it('引擎里的每个命令要么有候选写法，要么在还不会的名单里', () => {
    const { commands } = inSource();
    const known = [...Object.keys(MAKERS), ...SETUP_COMMANDS, ...NOT_YET];
    expect(commands.filter((type) => !known.includes(type))).toEqual([]);
    expect(known.filter((type) => !commands.includes(type))).toEqual([]);
    expect(NOT_YET.filter((type) => type in MAKERS)).toEqual([]);
    // 登记了写法的命令都得排进每月的顺序里，不然从来不会试。
    expect(Object.keys(MAKERS).filter((type) => !(TURN as readonly string[]).includes(type))).toEqual([]);
    expect(new Set(TURN).size).toBe(TURN.length);
  });

  it('读得出引擎里的命令与事件', () => {
    const { commands, events } = inSource();
    expect(commands).toEqual(expect.arrayContaining(['train', 'acceptContract', 'createProtagonist']));
    expect(events).toEqual(expect.arrayContaining(['death', 'contract_completed', 'wish_received']));
  });
});
