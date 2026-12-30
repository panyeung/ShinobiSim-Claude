import type { JSX } from 'preact';
import { signProblem, beastOf, callCost, FAMILIES, familyOf, holders, KIN_BEAST, SAGE, sageNeeds, sageOdds, sages, sanctuary, seekOdds } from '../../engine/systems/summons';
import type { Person } from '../model';
import { percent } from '../text';
import { Do, Explain, PersonLink, Section, useWorld } from '../parts';
import { Picture } from '../picture';

const NATURE_NAME = { fire: '火', wind: '风', thunder: '雷', earth: '土', water: '水' } as const;

function Mine({ me }: { me: Person }): JSX.Element {
  const { world, sim, names } = useWorld();
  const held = me.summon!;
  const family = familyOf(held.family);
  const wait = (held.rest ?? 0) - world.month;
  const need = sageNeeds(sim, me);
  return (
    <div class="block">
      <Picture kind="summons" id={held.family} />
      <p>你与{family.name}一族立了契，应召的是{beastOf(held.family, held.heir)}。交情 {held.bond} / {KIN_BEAST.bondMax}。{wait > 0 ? `它带着伤，还要养 ${wait} 个月。` : ''}</p>
      <p class="muted">真打时花一回合叫它出来，耗查克拉 {callCost(me)}、体力 {KIN_BEAST.callEnergy}。照章法打时，把“通灵”写进章法它才会出手。打到它倒下，或你撑不住，它就回去。</p>
      {held.sage !== undefined && <p>你已悟得仙术。章法里的“仙人模式”蓄力一回合，此后 {SAGE.rounds} 回合打出的伤害多 {SAGE.dealt}%、挨的少 {SAGE.taken}%，过后很虚弱。</p>}
      {held.sage === undefined && family.sage && <p class="muted">这一族传仙术：交情满 {SAGE.bond}、中忍以上、查克拉量满 {SAGE.volume}、控制满 {SAGE.control}，到{names.place(sanctuary(world, held.family))}修行 {SAGE.months} 个月。可能失败受伤。当世仙人 {sages(sim).length} / {SAGE.cap}。{need === null ? `眼下的成算约 ${percent(sageOdds(me))}。` : ''}</p>}
      <div class="actions">
        <Do command={{ type: 'summonTend' }} tone="main">陪它相处（交情加 {KIN_BEAST.tend}，耗体力 {KIN_BEAST.tendEnergy}）</Do>
        {held.sage === undefined && family.sage && need === null && <Do command={{ type: 'sageTrain' }} confirm={`在圣地修行 ${SAGE.months} 个月？失败会重伤。`}>修仙术</Do>}
      </div>
    </div>
  );
}

/** 秘境页：自己的契约、身边肯引荐的契主、各族圣地。 */
export function SummonSection({ me }: { me: Person | null }): JSX.Element {
  const { world, sim, names } = useWorld();
  const masters = me === null || me.summon !== undefined ? [] : sim.living.filter((person) => person.summon !== undefined && person.loc === me.loc && person.id !== me.id);
  return (
    <Section title="通灵兽" id="summons" aside={<Explain title="通灵兽">
      <p>一人只能与一族立契。可以请契主引荐，也可以自己到圣地去寻，寻不着可能受伤。</p>
    </Explain>}>
      {me !== null && me.summon !== undefined && <Mine me={me} />}
      {masters.length > 0 && <ul class="rows">{masters.map((master) => {
        const problem = signProblem(sim, me!, master);
        return (
          <li key={master.id}>
            <span><PersonLink id={master.id} />，{familyOf(master.summon!.family).name}的契主<small>{problem === null ? '肯引荐你。' : '要是父母、师父，或对你的信任满 2000。'}</small></span>
            <Do command={{ type: 'summonApprentice', master: master.id }}>请对方引荐</Do>
          </li>
        );
      })}</ul>}
      <ul class="rows">{FAMILIES.map((family) => {
        const place = sanctuary(world, family.id);
        const held = holders(sim, family.id);
        return (
          <li key={family.id}>
            <Picture kind="summons" id={family.id} />
            <span><strong>{family.name}</strong>，{NATURE_NAME[family.nature]}属性{family.sage ? '，传仙术' : ''}<small>{family.desc}招式是{family.moves.map((move) => move.name).join('、')}。圣地在{names.place(place)}。{held.length === 0 ? '眼下没有传人。' : `在世的契主 ${held.length} 人。`}</small></span>
            {me !== null && me.summon === undefined && me.loc === place && <Do command={{ type: 'summonSeek', family: family.id }} confirm={`去寻${family.name}？成算约 ${percent(seekOdds(me))}，失手可能受伤。`}>寻访</Do>}
          </li>
        );
      })}</ul>
    </Section>
  );
}
