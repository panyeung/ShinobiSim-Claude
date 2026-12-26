import { describe, expect, it } from 'vitest';
import { createContent } from '../../src/engine/registry';
import { inSource, report } from '../../tools/autoplay';
import { PERSONAS, playGame, type Game } from '../../tools/autoplay-bot';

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
  }, 60_000);

  it('读得出引擎里的命令与事件', () => {
    const { commands, events } = inSource();
    expect(commands).toEqual(expect.arrayContaining(['train', 'acceptContract', 'createProtagonist']));
    expect(events).toEqual(expect.arrayContaining(['death', 'contract_completed', 'wish_received']));
  });
});
