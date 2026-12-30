import type { JSX } from 'preact';
import { apprenticeProblem, holdersOf, puppetName, repairCost, sealKinProblem, tierOf, trackProblem, wardOf, wayFee, WAY, WAYS } from '../../engine/systems/ways';
import { atLarge } from '../../engine/systems/rogue';
import { WAY_KINDS, type WayKind } from '../../engine/types';
import type { Person } from '../model';
import { Do, Explain, PersonLink, Section, useWorld } from '../parts';
import { Picture } from '../picture';

function Mine({ me }: { me: Person }): JSX.Element {
  const { world, sim, names } = useWorld();
  const { kind, xp, puppet } = me.way!;
  const path = WAYS[kind];
  const tier = tierOf(me);
  const town = sim.mainSettlement(me.loc);
  const rogues = kind === 'sense' && tier >= 1 ? sim.living.filter((person) => atLarge(sim, person.id) && person.id !== me.id) : [];
  const bound = kind === 'seal' && tier >= 2 ? sim.living.filter((person) => person.loc === me.loc && person.kin !== undefined && sealKinProblem(sim, me, person) === null) : [];
  return (
    <div class="block">
      <Picture kind="ways" id={kind} />
      <p>你主修<strong>{path.name}</strong>，现在是「{path.tiers[tier]}」，熟练度 {xp}。{tier < 3 ? `到 ${WAY.tiers[tier + 1]} 升下一层。` : '已到顶层。'}</p>
      <p class="muted">{path.does[tier]}。</p>
      <div class="actions">
        <Do command={{ type: 'wayPractice' }} tone="main">下功夫练（耗体力 {WAY.practiceEnergy}）</Do>
        {kind === 'puppet' && puppet === undefined && <Do command={{ type: 'puppetBuild' }}>造傀儡（{WAY.build} 钱）</Do>}
        {kind === 'puppet' && puppet !== undefined && puppet.wear < 100 && <Do command={{ type: 'puppetRepair' }}>修傀儡（{repairCost(me)} 钱，耗体力 {WAY.repairEnergy}）</Do>}
        {kind === 'seal' && tier >= 1 && <Do command={{ type: 'wardRaise' }}>布结界（耗体力 {WAY.wardEnergy}）</Do>}
      </div>
      {puppet !== undefined && <p class="muted">{puppetName(me)}，完好 {puppet.wear} / 100。打斗里花一回合放出去代打；它立着的时候对手打不到你，你也只能操线。</p>}
      {kind === 'seal' && town !== undefined && wardOf(world, town.id) > 0 && <p class="muted">{names.settlement(town.id)}的结界还撑着。</p>}
      {bound.length > 0 && <ul class="rows">{bound.map((person) => (
        <li key={person.id}><span><PersonLink id={person.id} />会禁术</span><Do command={{ type: 'kinSeal', target: person.id }} confirm="封住对方所有的禁术？">封住</Do></li>
      ))}</ul>}
      {rogues.length > 0 && <ul class="rows">{rogues.map((person) => (
        <li key={person.id}><span><PersonLink id={person.id} />在逃<small>{trackProblem(sim, me, person) === 'WAY_TOO_FAR' ? '离得太远，现在感知不到。' : '可以试着追踪。'}</small></span><Do command={{ type: 'rogueTrack', target: person.id }}>追踪</Do></li>
      ))}</ul>}
    </div>
  );
}

/** 修行页：主修的专长路线，或身边肯收徒的师父。 */
export function WaySection({ me }: { me: Person }): JSX.Element {
  const { sim, names } = useWorld();
  const masters = me.way !== undefined ? [] : sim.living.filter((person) => person.way !== undefined && person.loc === me.loc && person.id !== me.id && tierOf(person) >= 1);
  return (
    <Section title="专长路线" id="ways" aside={<Explain title="专长路线">
      <p>一人只能主修一条。拜师入门，再靠熟练度升层。</p>
    </Explain>}>
      {me.way !== undefined && <Mine me={me} />}
      {masters.length > 0 && <ul class="rows">{masters.map((master) => {
        const problem = apprenticeProblem(sim, me, master);
        const fee = wayFee(sim, me, master);
        return (
          <li key={master.id}>
            <span><PersonLink id={master.id} />，{WAYS[master.way!.kind].name}<small>{problem === null ? `肯收徒${fee > 0 ? `，束脩 ${fee} 钱` : ''}。` : '眼下收不了你。'}</small></span>
            <Do command={{ type: 'wayApprentice', master: master.id }}>拜师</Do>
          </li>
        );
      })}</ul>}
      {me.way === undefined && <ul class="rows">{WAY_KINDS.map((kind: WayKind) => {
        const where = [...new Set(holdersOf(sim, kind).filter((person) => tierOf(person) >= 1).map((person) => names.place(person.loc)))];
        return <li key={kind}><Picture kind="ways" id={kind} /><span><strong>{WAYS[kind].name}</strong><small>{WAYS[kind].desc}{where.length > 0 ? `会收徒的人眼下在${where.join('、')}。` : '眼下没有能收徒的人。'}</small></span></li>;
      })}</ul>}
    </Section>
  );
}
