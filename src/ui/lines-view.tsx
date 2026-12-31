import type { JSX } from 'preact';
import { JOB_DATA } from '../content/jobs';
import { SCENE_DATA } from '../content/scenes';
import { TALK_DATA } from '../content/talk';
import type { Contract, Person } from '../engine/types';
import { jobLine, sceneLine, talkLine, withMods } from './lines';
import { useWorld } from './parts';

export function TalkLine({ person }: { person: Person }): JSX.Element | null {
  const { sim, names, events, me, game } = useWorld();
  const text = talkLine(sim, names, events, withMods('talk', TALK_DATA, game.mods), me, person);
  return text === null ? null : <blockquote class="talk">「{text}」</blockquote>;
}

export function SceneLine(): JSX.Element | null {
  const { sim, names, events, me, game } = useWorld();
  if (me === null) return null;
  const text = sceneLine(sim, names, events, withMods('scenes', SCENE_DATA, game.mods), me);
  return text === null ? null : <p class="scene">{text}</p>;
}

/** 这份合约为什么发出来。没有写到的就不显示，合约本身照样看得懂。 */
export function JobLine({ contract }: { contract: Contract }): JSX.Element | null {
  const { sim, names, game } = useWorld();
  const text = jobLine(sim, names, withMods('jobs', JOB_DATA, game.mods), contract);
  return text === null ? null : <small class="cause">{text}</small>;
}
