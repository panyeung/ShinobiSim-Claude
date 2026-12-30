import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { fighterProblem } from '../../engine/systems/combat';
import { allyProblem } from '../../engine/commands';
import { power } from '../../engine/systems/supernatural';
import { BEASTS, beastName, hostedBy, hostEdge, huntOdds, huntScore, knowsSeal, sealerFor, TAILED, tameGain } from '../../engine/systems/tailed';
import { present } from '../../engine/sim';
import type { Beast } from '../../engine/types';
import type { Person } from '../model';
import { percent } from '../text';
import { set } from '../store';
import { beastPicture } from '../image-spec';
import { Picture } from '../picture';
import { Button, Check, Do, PersonLink, Section, Select, useWorld } from '../parts';

/** 这里能请得动、也能动手的人。 */
function useHands(me: Person): Person[] {
  const { sim } = useWorld();
  return sim.living.filter((person) => person.id !== me.id && person.loc === me.loc && present(person) && fighterProblem(sim, person, 'hostile') === null && allyProblem(sim, person, me) === null)
    // 会锁灵印的排前面，其余按本事排。
    .sort((a, b) => Number(knowsSeal(b)) - Number(knowsSeal(a)) || huntScore(b, power(sim, b)) - huntScore(a, power(sim, a)));
}

/** 可以承受封印的人。 */
function useHosts(me: Person): Person[] {
  const { sim } = useWorld();
  return sim.living.filter((person) => person.loc === me.loc && present(person) && sim.age(person) >= TAILED.hostAge && hostedBy(sim, person.id) === undefined
    && (person.id === me.id || sim.trusted(person.id, me) || (person.clan !== null && person.clan === me.clan)));
}

function Hunt({ me, beast }: { me: Person; beast: Beast }): JSX.Element {
  const { sim } = useWorld();
  const hands = useHands(me);
  const hosts = useHosts(me);
  const [picked, setPicked] = useState<readonly number[]>([]);
  const [host, setHost] = useState(me.id);
  const allies = picked.filter((id) => hands.some((person) => person.id === id));
  const party = [me, ...allies.map((id) => sim.person(id))];
  const chosen = hosts.some((person) => person.id === host) ? host : hosts[0]?.id ?? me.id;
  return (
    <div class="block">
      <h3>讨伐{beastName(beast.id)}</h3>
      <p class="muted">输了全队重伤，各人都可能丧命。最多带 {TAILED.huntParty - 1} 人，队里要有会锁灵印的人。{party.some(knowsSeal) ? '' : '眼下队里没有。'}</p>
      {hands.length === 0 ? <p class="muted">这里没有请得动的帮手。</p> : hands.slice(0, 12).map((person) => (
        <Check key={person.id} label={`${person.name}${knowsSeal(person) ? '（会锁灵印）' : ''}`} value={allies.includes(person.id)}
          onChange={(on) => setPicked(on ? [...allies, person.id].slice(0, TAILED.huntParty - 1) : allies.filter((id) => id !== person.id))} />
      ))}
      <Select label="封进谁体内" value={chosen} options={hosts.map((person) => [person.id, person.id === me.id ? `${person.name}（你自己）` : person.name] as const)} onChange={setHost} />
      <p>这一队打赢的把握约 {percent(huntOdds(beast, party, (person) => power(sim, person)))}。</p>
      <div class="actions"><Do command={{ type: 'huntBeast', beast: beast.id, allies: [...allies], host: chosen }} tone="bad" confirm={`去讨伐${beastName(beast.id)}？打输会重伤甚至丧命。`}>动手</Do></div>
    </div>
  );
}

function Extract({ me, captive }: { me: Person; captive: Person }): JSX.Element {
  const { sim } = useWorld();
  const hosts = useHosts(me).filter((person) => person.id !== captive.id);
  const [host, setHost] = useState(me.id);
  const chosen = hosts.some((person) => person.id === host) ? host : hosts[0]?.id ?? me.id;
  const sealer = sealerFor(sim, me);
  return (
    <div class="block">
      <h3>抽取{captive.name}体内的{beastName(hostedBy(sim, captive.id)!.id)}</h3>
      <p class="muted">抽出以后{captive.name}会死。{sealer === undefined ? '身边没有会锁灵印、又肯帮你的人。' : sealer.id === me.id ? '由你亲手施印。' : `由${sealer.name}施印。`}</p>
      <Select label="封进谁体内" value={chosen} options={hosts.map((person) => [person.id, person.name] as const)} onChange={setHost} />
      <div class="actions"><Do command={{ type: 'extractBeast', captive: captive.id, host: chosen }} tone="bad" confirm={`抽出尾兽？${captive.name}会因此死去。`}>抽取</Do></div>
    </div>
  );
}

/** 天下页：九头尾兽各在哪里，以及能对它们做的事。 */
export function BeastBoard({ me }: { me: Person | null }): JSX.Element | null {
  const { world, sim, names } = useWorld();
  if (world.beasts === undefined) return null;
  const captives = me === null ? [] : world.beasts.flatMap((beast) => (beast.host !== null && world.people[beast.host].captive?.by === me.id ? [world.people[beast.host]] : []));
  const nearby = me === null ? [] : world.beasts.filter((beast) => beast.host === null && beast.province === me.loc);
  return (
    <Section title="尾兽" id="beasts">
      <p class="muted">打赢野外的尾兽，用锁灵印封进人身，那人就是人柱力。尾数越多越强。</p>
      <ul class="rows">{world.beasts.map((beast) => {
        const host = beast.host === null ? null : world.people[beast.host];
        return (
          <li key={beast.id}>
            <Picture kind="beasts" id={beastPicture(beast.id)} />
            <span>
              {beastName(beast.id)}{host !== null && <>：<PersonLink id={host.id} /></>}
              <small>{host !== null ? `封在人身，${world.nations.find((item) => item.id === host.nation)?.name ?? '无所属'}的人柱力。` : beast.province !== null ? `在${names.place(beast.province)}一带出没。` : '行踪不明。'}{BEASTS[beast.id - 1].look}</small>
            </span>
          </li>
        );
      })}</ul>
      {me !== null && nearby.map((beast) => <Hunt key={beast.id} me={me} beast={beast} />)}
      {me !== null && captives.map((captive) => <Extract key={captive.id} me={me} captive={captive} />)}
      {me !== null && hostedBy(sim, me.id) === undefined && me.nation !== null && <div class="actions"><Do command={{ type: 'volunteerHost' }} confirm="向本国某影请缨做人柱力？暴走时会伤到身边的人。">请缨做人柱力</Do>{world.sealing?.wish?.person === me.id && <span class="muted">已经请过缨。</span>}</div>}
    </Section>
  );
}

/** 近况页：某影的询问、自己体内的尾兽、身边出没的尾兽。 */
export function BeastHome({ me }: { me: Person }): JSX.Element | null {
  const { world, sim } = useWorld();
  const offer = world.sealing?.offer?.person === me.id ? world.sealing.offer : undefined;
  const mine = hostedBy(sim, me.id);
  const nearby = (world.beasts ?? []).filter((beast) => beast.host === null && beast.province === me.loc);
  if (offer === undefined && mine === undefined && nearby.length === 0) return null;
  const edge = mine === undefined ? null : hostEdge(mine);
  return (
    <Section title="尾兽">
      {offer !== undefined && <>
        <Picture kind="beasts" id={beastPicture(offer.beast)} />
        <p class="banner">{world.nations.find((item) => item.id === offer.nation)?.name}收服了{beastName(offer.beast)}，某影想封进你体内。</p>
        <div class="actions">
          <Do command={{ type: 'answerSeal', accept: true }} tone="main" confirm="答应做人柱力？打起来强得多，压力过大或重伤时可能暴走。">答应</Do>
          <Do command={{ type: 'answerSeal', accept: false }}>回绝</Do>
        </div>
      </>}
      {mine !== undefined && edge !== null && <>
        <Picture kind="beasts" id={beastPicture(mine.id)} />
        <p>你是{beastName(mine.id)}的人柱力。驯服度 {mine.tame} / {TAILED.tameMax}。真打时打出的伤害多 {edge.dealt}%，挨的伤害少 {edge.taken}%。</p>
        <p class="muted">重伤或压力过大时可能暴走，驯得越深越少。</p>
        <div class="actions"><Do command={{ type: 'tameBeast' }} tone="main">与尾兽相处（驯服度加 {tameGain(me)}，耗能量 {TAILED.tameEnergy}）</Do></div>
      </>}
      {nearby.length > 0 && <><p>{nearby.map((beast) => beastName(beast.id)).join('、')}就在这一带出没。</p><div class="actions"><Button onClick={() => set({ page: 'nations', focus: 'beasts' })}>去天下页看看</Button></div></>}
    </Section>
  );
}
