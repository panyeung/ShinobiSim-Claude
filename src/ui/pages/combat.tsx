import { POISON, usesPoison } from '../../engine/systems/health';
import { techniqueNature } from '../../engine/systems/nature';
import { NATURE } from '../text';
import type { JSX } from 'preact';
import { atLarge } from '../../engine/systems/rogue';
import { barterable, fundsFor, persuadeChance, ransomPrice } from '../../engine/systems/captivity';
import { useMemo, useState } from 'preact/hooks';
import { dossierOf, INTEL, scouted } from '../../engine/systems/dossier';
import { sceneLines, sceneOf, WEATHERS, type Weather } from '../../engine/systems/field';
import { DEFAULT_ORDERS, fighterProblem } from '../../engine/systems/combat';
import { GEAR, movesOf } from '../../engine/systems/gear';
import { bladeMoves } from '../../engine/systems/blades';
import { eyeMoves } from '../../engine/systems/eyes';
import { SpoilsSection } from './spoils';
import { power } from '../../engine/systems/supernatural';
import { comboDef } from '../../engine/systems/combo';
import { gradeOf } from '../../engine/systems/grade';
import { allyCost } from '../../engine/commands';
import { FEUD, prospect } from '../../engine/systems/feud';
import { ATTRS, type Person } from '../../engine/types';
import { effective } from '../../engine/sim';
import type { CombatMode, GameEvent, Objective, Order, OrderAction, OrderCondition } from '../model';
import { ACTION, ATTR, battleText, eventText, healthText, MODE, monthText, OBJECTIVE, percent, WHEN } from '../text';
import { reasonText } from '../../engine/reasons';
import { act } from '../store';
import { Button, Check, Do, Explain, Fold, NumberField, Observer, PersonLink, Section, Select, Sentence, Tabs, usePageGroup, useWorld } from '../parts';
import { PageHead } from '../page-head';
import { groupTodo, summarize } from '../todo';

const GROUPS = [
  { id: 'fight', label: '交锋', sections: ['fight', 'spoils', 'captives'] },
  { id: 'orders', label: '章法', sections: ['loot-defaults', 'orders'] },
  { id: 'log', label: '战报', sections: ['log'] },
] as const;
type Group = (typeof GROUPS)[number]['id'];

export const MAX_ALLIES = 2;
export const MAX_ENEMIES = 3;
export type PickSide = 'allies' | 'enemies';
export interface Picks { allies: number[]; enemies: number[] }
export interface PickOutcome { picks: Picks; reason: string | null }
export interface OptionState { disabled: boolean; reason: string | null }

/** 一侧最多能选几个人。同伴含雇员，另加本人；对手一至三人。 */
export const sideLimit = (side: PickSide): number => (side === 'allies' ? MAX_ALLIES : MAX_ENEMIES);
/** 满额时就地说明哪边已满以及上限。 */
export const sideFullReason = (side: PickSide): string => (side === 'allies' ? '同伴已满，最多两人' : '对手已满，最多三人');
/** 动手时付给雇来的人的钱。 */
export const hireFee = (hired: number): number => hired * FEUD.price;

/** 把一个人加到某一侧。满额时整次拒绝，原侧勾选保留；有空位时换边互斥。 */
export function addToSide(side: PickSide, current: Picks, id: number): PickOutcome {
  if (current[side].includes(id)) return { picks: current, reason: null };
  if (current[side].length >= sideLimit(side)) return { picks: current, reason: sideFullReason(side) };
  return {
    picks: side === 'allies'
      ? { allies: [...current.allies, id], enemies: current.enemies.filter((item) => item !== id) }
      : { allies: current.allies.filter((item) => item !== id), enemies: [...current.enemies, id] },
    reason: null,
  };
}

export function removeFromSide(side: PickSide, current: Picks, id: number): Picks {
  return side === 'allies'
    ? { allies: current.allies.filter((item) => item !== id), enemies: current.enemies }
    : { allies: current.allies, enemies: current.enemies.filter((item) => item !== id) };
}

export function toggleSide(side: PickSide, current: Picks, id: number, on: boolean): PickOutcome {
  return on ? addToSide(side, current, id) : { picks: removeFromSide(side, current, id), reason: null };
}

/** 这一项现在能不能勾。已选中的可以取消；满额侧未选中的不可操作并带原因。 */
export function optionState(side: PickSide, current: Picks, id: number): OptionState {
  if (current[side].includes(id)) return { disabled: false, reason: null };
  if (current[side].length >= sideLimit(side)) return { disabled: true, reason: sideFullReason(side) };
  return { disabled: false, reason: null };
}

export function CombatLog({ event, open = false }: { event: GameEvent; open?: boolean }): JSX.Element {
  const { names } = useWorld();
  const lines = battleText(names, event);
  const rounds = [...new Set(lines.map((line) => line.round))];
  return (
    <details class="log" open={open}>
      <summary><time>{monthText(event.month)}</time> <Sentence parts={eventText(names, event)} /></summary>
      {typeof event.data.weather === 'string' && <p class="muted">天时：{WEATHERS[event.data.weather as Weather].name}</p>}
      {rounds.map((round) => <div key={round}><h4>第 {round} 回合</h4><ol class="plain">{lines.filter((line) => line.round === round).map((line, index) => <li key={index}><Sentence parts={line.parts} /></li>)}</ol></div>)}
    </details>
  );
}

/** 知道多少写多少；还没打探清的给一个打探的按钮。 */
function Intel({ person }: { person: Person }): JSX.Element {
  const { sim, content, me } = useWorld();
  const found = dossierOf(sim, person.id);
  const full = scouted(sim, person.id);
  const arts = found?.arts.map((id) => content.techniques.find((item) => item.id === id)?.name ?? id).join('、') ?? '';
  return (
    <div>
      {found !== undefined && <small class="muted">{full && person.natures.length > 0 && `属性${person.natures.map((item) => NATURE[item]).join('、')}。`}{arts !== '' && `会：${arts}。`}</small>}
      {!full && me !== null && me.coins >= INTEL.price && <Do command={{ type: 'scout', target: person.id }} tone="plain">打探（{INTEL.price} 钱）</Do>}
    </div>
  );
}

function Spoils(): JSX.Element {
  const { world } = useWorld();
  const { loot } = world.player;
  const [gear, coins, artifacts] = [loot.gear, loot.coins, loot.artifacts];
  return (
    <Section title="缴获的默认勾选" id="loot-defaults" aside={<Explain title="缴获的默认勾选">
      <p>打赢以后可以逐件挑。这里定的是挑的时候先勾上哪几类；没挑就推进时间，也照这里拿。</p>
    </Explain>}>
      <Fold id="loot" title="改默认勾选">
      <Check label="装备与忍具" value={gear} onChange={(on) => void act({ type: 'setLoot', loot: { gear: on, coins, artifacts } })} />
      <Check label="钱" value={coins} onChange={(on) => void act({ type: 'setLoot', loot: { gear, coins: on, artifacts } })} />
      <Check label="名器" value={artifacts} onChange={(on) => void act({ type: 'setLoot', loot: { gear, coins, artifacts: on } })} />
      </Fold>
    </Section>
  );
}

function Orders(): JSX.Element {
  const { sim, world, content, me } = useWorld();
  const [orders, setOrders] = useState<Order[]>(() => world.player.orders.map((item) => ({ ...item })));
  const edit = (index: number, patch: Partial<Order>): void => setOrders(orders.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const move = (index: number, by: number): void => {
    const next = [...orders];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    setOrders(next);
  };
  const last = orders.length - 1;
  return (
    <Section title="临阵章法" id="orders" aside={<Explain title="临阵章法">
      <p>交锋时每回合自上而下，执行第一条做得到的。最后一条固定为防守。倒地的对手，可写“制服”擒住、“处决”，或“救治”（打赢后由你或同伴里的医师治伤，对方记你的人情）；都不写就放过。</p>
    </Explain>}>
      {me!.skills.medicine >= POISON.medicine
        ? <Check label="兵刃淬毒（真打时可能让对手中毒）" value={me!.venom === true} onChange={(on) => void act({ type: 'venom', on })} />
        : <p class="muted">医术到 {POISON.medicine} 可以淬毒。</p>}
      <Fold id="orders-list" title={`改章法（现在 ${orders.length} 条）`}>
      <ol class="orders">{orders.map((item, index) => (
        <li key={index}>
          {index === last ? <span>其余时候防守</span> : (
            <>
              <Select label="当" value={item.when} options={Object.entries(WHEN) as [OrderCondition, string][]} onChange={(when) => edit(index, { when })} />
              {(item.when === 'energy_below' || item.when === 'vitality_below') && <NumberField label="数值" value={item.threshold} min={0} max={1000} onChange={(threshold) => edit(index, { threshold })} />}
              <Select label="就" value={item.action} options={Object.entries(ACTION) as [OrderAction, string][]} onChange={(action) => edit(index, { action, technique: null })} />
              {item.action === 'strike' && <Select label="技法" value={item.technique ?? ''} options={[['', '自动选择'] as const, ...content.techniques.filter((entry) => me!.techniques.includes(entry.id)).map((entry) => [entry.id, `${entry.name}（${gradeOf(entry)}${techniqueNature(entry) === null ? '' : `，${NATURE[techniqueNature(entry)!]}`}）`] as const), ...[...movesOf(sim, me!), ...eyeMoves(me!), ...bladeMoves(world, me!)].map((entry) => [entry.id, entry.name] as const), ...(world.teams ?? []).filter((team) => team.members.includes(me!.id)).map((team) => [team.combo, `组合忍术「${comboDef(team.combo)!.name}」`] as const)]} onChange={(value) => edit(index, { technique: value === '' ? null : value })} />}
              {item.action === 'tool' && <Select label="忍具" value={item.technique ?? ''} options={[['', '自动选择'] as const, ...(['shuriken', 'tag', 'pill', 'snare', 'blast', 'wardscroll', 'drain'] as const).map((id) => [id, GEAR[id].name] as const)]} onChange={(value) => edit(index, { technique: value === '' ? null : value })} />}
              <span class="tools"><Button tone="plain" disabled={index === 0} label="上移" onClick={() => move(index, -1)}>↑</Button><Button tone="plain" disabled={index >= last - 1} label="下移" onClick={() => move(index, 1)}>↓</Button><Button tone="plain" onClick={() => setOrders(orders.filter((_, i) => i !== index))}>删除</Button></span>
            </>
          )}
        </li>
      ))}</ol>
      <div class="actions">
        <Button disabled={orders.length >= 8} onClick={() => setOrders([{ when: 'vitality_below', threshold: 300, action: 'retreat', technique: null }, ...orders])}>加一条</Button>
        <Button tone="plain" onClick={() => setOrders(DEFAULT_ORDERS.map((item) => ({ ...item })))}>恢复默认</Button>
        <Do command={{ type: 'setOrders', orders }} done="章法已定。">存下章法</Do>
      </div>
      </Fold>
    </Section>
  );
}

function Captive({ person }: { person: Person }): JSX.Element {
  const { sim, me, content } = useWorld();
  const price = ransomPrice(sim, person);
  const short = price - fundsFor(sim, person, me!.id);
  const lessons = barterable(sim, me!, person);
  return (
    <li><PersonLink id={person.id} />
      <div class="actions">
        <Do command={{ type: 'release', captive: person.id }}>释放</Do>
        {atLarge(sim, person.id) && <Do command={{ type: 'handOver', captive: person.id }}>交人领赏</Do>}
        <Do command={{ type: 'ransom', captive: person.id }}>索赎（{price} 钱{short > 0 && `，对方还差 ${short}`}）</Do>
        <Do command={{ type: 'persuade', captive: person.id }}>劝降（成算 {percent(persuadeChance(sim, me!, person))}）</Do>
        {person.bartered !== true && lessons.map((item) => <Do key={item.id} command={{ type: 'barter', captive: person.id, technique: item.id }} confirm={`让对方传你${content.techniques.find((def) => def.id === item.id)!.name}，然后放人？`}>换学{item.name}</Do>)}
      </div>
    </li>
  );
}

export function CombatPage(): JSX.Element {
  const { sim, content, world, me, events } = useWorld();
  const [mode, setMode] = useState<CombatMode>('sparring');
  const [objective, setObjective] = useState<Objective>('defeat');
  const [picks, setPicks] = useState<Picks>(() => ({ allies: [], enemies: [] }));
  const summary = useMemo(() => summarize(sim, content, me), [sim, content, me]);
  const { group, select } = usePageGroup('combat', GROUPS, 'fight');
  if (me === null) return <><PageHead page="combat" /><Section title="交锋"><Observer /></Section></>;
  const around = sim.living.filter((person) => person.id !== me.id && person.loc === me.loc && person.captive === null && person.activity?.kind !== 'travel');
  const here = new Set(around.map((person) => person.id));
  const theirs = picks.enemies.filter((id) => here.has(id));
  const cost = (id: number): boolean | null => allyCost(sim, me, sim.person(id), theirs, mode);
  const ours = picks.allies.filter((id) => here.has(id) && cost(id) !== null);
  const current: Picks = { allies: ours, enemies: theirs };
  const hired = ours.filter((id) => cost(id) === true);
  const fee = hireFee(hired.length);
  const share = (ids: readonly number[]): number => prospect(sim, me, [me, ...ids.map((id) => sim.person(id))], theirs.map((id) => sim.person(id)));
  const choose = (side: PickSide, id: number, on: boolean): void => {
    const outcome = toggleSide(side, current, id, on);
    if (outcome.reason === null) setPicks(outcome.picks);
  };
  const gap = (id: number): string => ATTRS.map((attr) => `${ATTR[attr]} ${Math.round(effective(sim.person(id), attr) / 1000)}`).join('，');
  const captives = sim.living.filter((person) => person.captive?.by === me.id);
  const fights = events.filter((event) => event.type === 'combat' && event.who.includes(me.id)).slice(-10).reverse();
  const counts: Partial<Record<Group, number>> = { fight: groupTodo(summary, 'combat', 'fight') };
  return (
    <>
      <PageHead page="combat" />
      <div class="subtabs group-tabs"><Tabs label="交锋分组" value={group} options={GROUPS.map((item) => [item.id, item.label] as const)} onChange={select} counts={counts} /></div>
      {group === 'fight' && <>
      <SpoilsSection />
      <Section title="交锋" id="fight" aside={<Explain title="交锋">
        <p>{mode === 'sparring' ? '切磋点到为止，最多留下轻伤，彼此会更熟悉。' : '真刀真枪。会结仇，可能重伤、被俘；只有「处决」才会致死。'}</p>
      </Explain>}>
        <Tabs label="方式" value={mode} options={Object.entries(MODE) as [CombatMode, string][]} onChange={(value) => { setMode(value); if (value === 'sparring') setObjective('defeat'); }} />
        <p class="muted">次数不限，动手一次费 100 体力；同一个对手每月只有头一场长本事。打探底细一次 {INTEL.price} 钱。</p>
        {mode === 'hostile' && <Select label="目的" value={objective} options={Object.entries(OBJECTIVE) as [Objective, string][]} onChange={setObjective} />}
        {sceneLines(sceneOf(world, content.provinces, me.loc)).map((line) => <p key={line} class="muted">{line}</p>)}
        <p>你：{gap(me.id)}，生命 {me.vitality}{power(sim, me) > 0 && `，超自然加成 ${percent(power(sim, me))}`}</p>
        {around.length === 0 ? <p class="muted">此地没有别人。</p> : (
          <div class="scroll"><table class="table wide fighters"><thead><tr><th>人物</th><th>大致实力（满分 10）</th><th>伤势</th><th>对手</th><th>同伴</th></tr></thead>
            <tbody>{around.map((person) => {
              const problem = fighterProblem(sim, person, mode);
              const foe = optionState('enemies', current, person.id);
              const ally = optionState('allies', current, person.id);
              return (
                <tr key={person.id}><td><PersonLink id={person.id} />{usesPoison(person) && <span class="muted">（会用毒）</span>}<Intel person={person} /></td><td>{gap(person.id)}</td><td>{healthText(person)}</td>
                  {problem !== null ? <td colSpan={2} class="muted">{reasonText(problem)}</td> : (
                    <>
                      <td>
                        <Check label="对手" value={theirs.includes(person.id)} disabled={foe.disabled} onChange={(on) => choose('enemies', person.id, on)} />
                        {foe.reason !== null && <small class="muted">{foe.reason}</small>}
                      </td>
                      <td>{cost(person.id) !== null ? (
                        <>
                          <Check label={cost(person.id) === true ? `雇（${FEUD.price} 钱）` : '同伴'} value={ours.includes(person.id)} disabled={ally.disabled} onChange={(on) => choose('allies', person.id, on)} />
                          {ally.reason !== null && <small class="muted">{ally.reason}</small>}
                        </>
                      ) : <span class="muted">不愿相助</span>}</td>
                    </>
                  )}</tr>
              );
            })}</tbody></table></div>
        )}
        <p>最多三名对手、两名同伴。已选对手 {theirs.length}，同伴 {ours.length}。</p>
        {fee > 0 && <p>雇 {hired.length} 人，动手时付 {fee} 钱，你现有 {me.coins} 钱。</p>}
        {mode === 'hostile' && theirs.length > 0 && <p>按你的估计，己方分量占 {share(ours)}%{ours.length > 0 && `，独自上是 ${share([])}%`}。对面打不过还可能叫人。</p>}
        {theirs.length === 0 ? <p class="muted">先在表中选出对手。</p> : <div class="actions">{([true, false] as const).map((manual) => <Do key={String(manual)} manual={manual} command={{ type: 'fight', mode, objective, allies: ours, enemies: theirs }} tone={mode === 'hostile' ? 'bad' : manual ? 'main' : 'plain'} {...(mode === 'hostile' ? { confirm: fee > 0 ? `付 ${fee} 钱雇人动手，这会结下仇怨，确定？` : '这会结下仇怨，确定动手？' } : {})}>{manual ? (mode === 'hostile' ? '亲自动手' : '亲自切磋') : (mode === 'hostile' ? '照章法打' : '照章法切磋')}</Do>)}</div>}
      </Section>
      {captives.length > 0 && <Section title="你囚禁的人" id="captives" aside={<Explain title="你囚禁的人">
        <p>可以放走，也可以向家里人索赎、劝对方放下敌意，或用一招本事换自由。不满十六岁的只能放走。</p>
      </Explain>}><ul class="rows">{captives.map((person) => <Captive key={person.id} person={person} />)}</ul></Section>}
      </>}
      {group === 'orders' && <>
      <Spoils />
      <Orders />
      </>}
      {group === 'log' && <Section title="战报" id="log">
        {fights.length === 0 ? <p class="muted">你还没有与人交过手。</p> : (
          <>
            {fights.slice(0, 3).map((event) => <CombatLog key={event.id} event={event} />)}
            {fights.length > 3 && <Fold id="combat-log-more" title={`更早的战报（${fights.length - 3} 次）`}>
              {fights.slice(3).map((event) => <CombatLog key={event.id} event={event} />)}
            </Fold>}
          </>
        )}
      </Section>}
    </>
  );
}
