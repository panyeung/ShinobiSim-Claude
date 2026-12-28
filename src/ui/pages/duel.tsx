import type { ComponentChildren, JSX, RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { DODGE, type DuelFighter, type DuelOption, type DuelView, type Kind, type Telegraph } from '../../engine/systems/duel';
import { summonMoveName } from '../../engine/systems/summons';
import { puppetMoveName } from '../../engine/systems/ways';
import { swordMoveName } from '../../engine/systems/blades';
import { eyeMoveName } from '../../engine/systems/eyes';
import { comboDef } from '../../engine/systems/combo';
import { GEAR, moveById } from '../../engine/systems/gear';
import { gradeOf } from '../../engine/systems/grade';
import { techniqueNature } from '../../engine/systems/nature';
import { energyCap, vitalityCap } from '../../engine/sim';
import type { DuelChoice, DuelMove, DuelStance, GearId, Person } from '../../engine/types';
import { dossierOf, isTrump, scouted } from '../../engine/systems/dossier';
import { sceneLines } from '../../engine/systems/field';
import { Portrait } from '../doll';
import type { GameEvent } from '../model';
import { Button, Meter, Modal, Sentence, Tabs, useWorld } from '../parts';
import { choose, closeDuel, leave, loadDuel, useStore } from '../store';
import { battleText, NATURE } from '../text';
import { CombatLog } from './combat';

const KIND: Record<Kind, string> = { burst: '忍术大招', melee: '近身招式', illusion: '幻术' };
const GAP = ['近身', '中距', '远处'];
const STATE = { up: '', down: '倒地', captured: '被擒', dead: '身亡', gone: '脱身' } as const;
const STANCE: Record<DuelStance, string> = { free: '随意', focus: '集火', cover: '掩护我', retreat: '撤退' };
const MOVE: Record<Exclude<DuelMove, 'strike' | 'tool'>, [string, string]> = {
  guard: ['格挡', '架开近身招，对方露出破绽；挡不住幻术'],
  dodge: ['闪避', `躲大招最灵，费 ${DODGE.energy} 体力`],
  feint: ['佯攻', '骗开对方的格挡，让对方露出破绽'],
  advance: ['靠近', '向对手逼近一段'],
  retreat: ['撤退', '看身法能不能走脱'],
  assist: ['扶起同伴', '费 100 体力'],
  restrain: ['制服', '擒住倒地的对手'],
  finish: ['处决', '取倒地对手的性命'],
  summon: ['通灵', '叫出通灵兽，花这一回合和一半查克拉'],
  sage: ['仙人模式', '蓄力一回合，之后数回合大幅变强，过后虚弱'],
  puppet: ['放傀儡', '放出傀儡代打，自己躲在后面'],
};

function useTechnique() {
  const { content } = useWorld();
  return (id: string): { name: string; note: string; nature: string } => {
    const summoned = summonMoveName(id);
    if (summoned !== undefined) return { name: summoned, note: '通灵兽', nature: '' };
    const puppet = puppetMoveName(id);
    if (puppet !== undefined) return { name: puppet, note: '傀儡', nature: '' };
    const sword = swordMoveName(id);
    if (sword !== undefined) return { name: sword, note: '名刀', nature: '' };
    const gaze = eyeMoveName(id);
    if (gaze !== undefined) return { name: gaze, note: '瞳术', nature: '' };
    const gear = GEAR[id as GearId];
    if (gear !== undefined) return { name: gear.name, note: '忍具', nature: '' };
    const combo = comboDef(id);
    if (combo !== undefined) return { name: `组合「${combo.name}」`, note: '组合忍术', nature: '' };
    const move = moveById(id);
    if (move !== undefined) return { name: move.name, note: '兵器', nature: '' };
    const technique = content.techniques.find((item) => item.id === id);
    if (technique === undefined) return { name: id, note: '', nature: '' };
    const nature = techniqueNature(technique);
    return { name: technique.name, note: `${gradeOf(technique)} ${{ ninjutsu: '忍术', taijutsu: '体术', genjutsu: '幻术' }[technique.skill as 'ninjutsu' | 'taijutsu' | 'genjutsu'] ?? ''}`, nature: nature === null ? '' : NATURE[nature] };
  };
}

/** 打探或交手中知道的底细。 */
function Known({ id }: { id: number }): JSX.Element | null {
  const { sim, world } = useWorld();
  const technique = useTechnique();
  const found = dossierOf(sim, id);
  if (found === undefined) return null;
  const natures = scouted(sim, id) ? world.people[id].natures.map((item) => NATURE[item]).join('、') : '';
  return <p class="muted">{natures !== '' && `属性${natures}。`}{found.arts.length > 0 && `见识过：${found.arts.map((art) => technique(art).name).join('、')}。`}</p>;
}

/** 场上这个编号叫什么：通灵兽不在人物表里。 */
const nameIn = (view: DuelView, people: readonly Person[], id: number): string => view.fighters.find((item) => item.id === id)?.beast?.name ?? people[id].name;

/** 起手征兆的一句话。看得不清时也照实写“似乎”。 */
function Omen({ seen, view }: { seen: Telegraph; view: DuelView }): JSX.Element {
  const { world } = useWorld();
  const technique = useTechnique();
  const aimed = seen.target === null ? '' : seen.target === world.player.id ? '冲着你' : `冲着${nameIn(view, world.people, seen.target)}`;
  const doing = seen.move === 'guard' ? '摆出守势' : seen.move === 'advance' ? '正要逼近' : seen.move === 'retreat' ? '想要脱身' : seen.move === 'summon' ? '正在结通灵印' : seen.move === 'sage' ? '在凝神蓄力' : seen.move === 'puppet' ? '正在抖开丝线' : seen.move === 'feint' ? '在找空当佯攻'
    : seen.move === 'combo' ? '在同伴间对眼色，像要合力出招' : seen.kind === null ? '要动手' : `要使${KIND[seen.kind]}`;
  const nature = seen.nature === null ? '' : `（${NATURE[seen.nature]}）`;
  if (seen.clarity === 3) {
    return <p class={`omen clear${seen.target === world.player.id ? ' aimed' : ''}`}>{seen.technique !== null && seen.move !== 'combo' ? `起手是「${technique(seen.technique).name}」${nature}` : doing}{aimed && `，${aimed}`}</p>;
  }
  return <p class="omen">{seen.clarity === 2 ? `看得出${doing}${nature}` : `看不太清，似乎${doing}`}{aimed && `，${aimed}`}</p>;
}

function Card({ fighter, view, hit, picked, onPick }: { fighter: DuelFighter; view: DuelView; hit: boolean; picked: boolean; onPick: (() => void) | null }): JSX.Element {
  const { world } = useWorld();
  // 通灵兽的头像用主人的，名字和生命上限另记。
  const person = world.people[fighter.id < 0 ? -fighter.id - 1 : fighter.id];
  const seen = view.telegraphs.find((item) => item.id === fighter.id);
  const mine = fighter.id === view.hero;
  return (
    <li class={`fighter${picked ? ' picked' : ''}${hit ? ' hit' : ''}${fighter.state === 'up' ? '' : ' out'}${mine ? ' me' : ''}`}>
      {fighter.beast === undefined && <Portrait person={person} size={72} seen exact={mine} />}
      <div>
        <h3>{fighter.beast?.name ?? person.name}{mine && '（你）'}</h3>
        <p class="muted">{[STATE[fighter.state], fighter.gap === null ? '' : GAP[fighter.gap], fighter.exposed ? '露出破绽' : '', fighter.guard ? '守势' : ''].filter(Boolean).join('，') || '同阵'}</p>
        <Meter label="生命" value={fighter.vitality} max={fighter.beast?.max ?? vitalityCap(person)} warn={fighter.vitality < 300} />
        {mine && <Meter label="体力" value={fighter.energy} max={energyCap(person)} />}
        {mine && <p class="muted">查克拉 {fighter.chakra}</p>}
        {seen !== undefined && <Omen seen={seen} view={view} />}
        {!mine && fighter.beast === undefined && fighter.side !== view.fighters.find((item) => item.id === view.hero)!.side && <Known id={fighter.id} />}
        {onPick !== null && <Button tone={picked ? 'main' : 'plain'} onClick={onPick}>{picked ? '目标' : '选作目标'}</Button>}
      </div>
    </li>
  );
}

const flash = (view: DuelView, nature: (id: string) => string): string => {
  const last = [...view.log].reverse().find((line) => line.damage !== null && line.technique !== null);
  return last === undefined || last.technique === null ? '' : nature(last.technique);
};

function Turn({ view, heading }: { view: DuelView; heading: RefObject<HTMLHeadingElement | null> }): JSX.Element {
  const { world, content, names, me: self } = useWorld();
  const { busy } = useStore();
  const technique = useTechnique();
  const trumpOf = (person: Person, id: string): boolean => {
    const found = content.techniques.find((item) => item.id === id);
    return found !== undefined && isTrump(person, found);
  };
  const me = view.fighters.find((item) => item.id === view.hero)!;
  const foes = view.fighters.filter((item) => item.side !== me.side);
  const mates = view.fighters.filter((item) => item.side === me.side && item.id !== view.hero);
  const [target, setTarget] = useState<number>(foes.find((item) => item.state === 'up')?.id ?? foes[0].id);
  const [stance, setStance] = useState<DuelStance>('free');
  const chosen = foes.some((item) => item.id === target && item.state !== 'gone') ? target : foes.find((item) => item.state === 'up')?.id ?? foes[0].id;
  // 同一回合里被打过的人闪一下。
  const hurt = new Set(view.log.filter((line) => line.round === view.round - 1 && line.damage !== null && line.target !== null).map((line) => line.target!));
  const send = (move: DuelChoice['move'], id: string | null = null, on: number | null = null): void => void choose({ move, technique: id, target: on, stance, focus: stance === 'focus' ? chosen : null });
  const button = (option: DuelOption): JSX.Element => {
    const aimed = option.targets.length === 0 ? null : option.targets.includes(chosen) ? chosen : option.move === 'assist' ? option.targets[0] : null;
    const off = busy !== null || (option.targets.length > 0 && aimed === null);
    const info = option.technique !== null ? technique(option.technique) : null;
    const [label, hint] = option.move === 'strike' || option.move === 'tool'
      ? [info!.name, [info!.note, info!.nature, self !== null && option.technique !== null && trumpOf(self, option.technique) ? '底牌' : '', off && option.targets.length > 0 ? '够不到选中的目标' : ''].filter(Boolean).join('，')]
      : MOVE[option.move];
    return (
      <button key={`${option.move}:${option.technique ?? ''}`} type="button" class={`move${option.move === 'finish' ? ' bad' : ''}`} disabled={off} onClick={() => send(option.move, option.technique, aimed)}>
        <strong>{label}</strong><small>{hint}</small>
      </button>
    );
  };
  const attacks = view.options.filter((item) => item.move === 'strike' || item.move === 'tool');
  const answers = view.options.filter((item) => item.move === 'guard' || item.move === 'dodge' || item.move === 'feint');
  const rest = view.options.filter((item) => !attacks.includes(item) && !answers.includes(item));
  const lines = battleText(names, { id: view.round, data: { log: view.log.map((line) => [line.round, line.actor, line.action, line.target, line.technique, line.damage]), combos: view.combos, summons: view.fighters.filter((item) => item.beast !== undefined).map((item) => [item.id, item.beast!.owner, '', item.beast!.name]) } } as unknown as GameEvent);
  const rounds = [...new Set(lines.map((line) => line.round))].reverse();
  const color = flash(view, (id) => technique(id).nature);
  return (
    <div class={`duel-body${color === '' ? '' : ' lit'}`} data-nature={color}>
      <header class="duel-head">
        <h2 ref={heading} tabIndex={-1}>{view.cause === 'ambush' ? '遭伏击' : view.cause === 'mission' ? '路上遇敌' : view.mode === 'sparring' ? '切磋' : view.place === 'war' ? '战场' : '交锋'}，第 {view.round} 回合</h2>
        <p class="muted">{content.provinces.find((item) => item.id === view.province)?.name}，看清对手的起手再动手。</p>
        {sceneLines(view.scene).map((line) => <p key={line} class="muted">{line}</p>)}
      </header>
      <div class="standoff">
        <ul class="side">{view.fighters.filter((item) => item.side === me.side).map((item) => <Card key={item.id} fighter={item} view={view} hit={hurt.has(item.id)} picked={false} onPick={null} />)}</ul>
        <ul class="side foe">{foes.map((item) => <Card key={item.id} fighter={item} view={view} hit={hurt.has(item.id)} picked={item.id === chosen} onPick={foes.length > 1 && (item.state === 'up' || item.state === 'down') ? () => setTarget(item.id) : null} />)}</ul>
      </div>
      {mates.length > 0 && <div class="stance"><Tabs label="给同伴的方针" value={stance} options={Object.entries(STANCE) as [DuelStance, string][]} onChange={setStance} /><small>{stance === 'focus' ? `同伴盯住${nameIn(view, world.people, chosen)}` : stance === 'cover' ? '同伴先打冲着你来的人' : stance === 'retreat' ? '同伴各自撤走' : '同伴照各自的章法打'}</small></div>}
      <div class="moves" role="group" aria-label="出招">
        <h3>出招</h3>{attacks.length === 0 ? <p class="muted">{view.fighters.some((item) => item.id < -1_000_000 && item.beast?.owner === view.hero && item.state === 'up') ? '傀儡在替你出手，你只管操线和应对。' : '现在够不到对手。'}</p> : <div class="grid">{attacks.map(button)}</div>}
        <h3>应对</h3><div class="grid">{answers.map(button)}</div>
        <h3>走位</h3><div class="grid">{rest.map(button)}</div>
      </div>
      <p class="muted">没在人前使过的厉害招是底牌，头一次亮出来对方拆不了。体术抢中正在结印的对手能打断结印；忍术属性克住冲你来的忍术，两招对冲，你受的伤减半。</p>
      <div class="actions"><Button disabled={busy !== null} onClick={() => send('auto')}>{view.opening ? '这场照章法打' : '剩下的照章法打'}</Button><Button tone="plain" disabled={busy !== null} onClick={leave}>先退回主菜单</Button></div>
      {rounds.length > 0 && <section class="story-log" aria-label="战报">{rounds.map((round) => <div key={round}><h4>第 {round} 回合</h4><ol class="plain">{lines.filter((line) => line.round === round).map((line, index) => <li key={index}><Sentence parts={line.parts} /></li>)}</ol></div>)}</section>}
    </div>
  );
}

/** 打到一半时盖在整个游戏上面；打完留一页结果。 */
export function DuelScreen({ feedback }: { feedback: ComponentChildren }): JSX.Element {
  const { duel, game } = useStore();
  const heading = useRef<HTMLHeadingElement>(null);
  const round = duel !== null && 'view' in duel ? duel.view.round : null;
  const finished = duel !== null && 'events' in duel;
  useEffect(() => {
    if (duel === null) void loadDuel();
  }, [duel === null]);
  useEffect(() => { heading.current?.focus(); }, [round, finished]);
  return (
    <Modal className="duel" title="亲自指挥" onCancel={finished ? closeDuel : undefined}>
      {duel === null ? <p class="muted">正在摆开架势。</p> : 'view' in duel ? <Turn key={duel.view.round} view={duel.view} heading={heading} /> : (
        <div class="duel-body">
          <h2 ref={heading} tabIndex={-1}>这一场打完了</h2>
          {duel.events.filter((event) => event.type === 'combat' && event.who.includes(game!.world.player.id ?? -1)).map((event) => <CombatLog key={event.id} event={event} open />)}
          <div class="actions"><Button tone="main" onClick={closeDuel}>收场</Button></div>
        </div>
      )}
      {feedback}
    </Modal>
  );
}
