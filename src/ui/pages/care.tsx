import type { JSX } from 'preact';
import { SCAR, INJURY_PENALTY, AREA_ATTR, present, rankOf, type Sim } from '../../engine/sim';
import { CLINIC_PRICES, type Area, type ClinicPrice, type Person } from '../../engine/types';
import { careProblem, listFee, treatmentChance, treatmentOptions, type TreatTarget } from '../../engine/systems/health';
import { AREA, ATTR, CONDITION, INJURY, percent } from '../text';
import { Do, PersonLink, Section, Select } from '../parts';
import { act } from '../store';
import type { ConditionKind } from '../model';

export const ailmentText = (target: string): string => target.startsWith('injury:') ? `${AREA[target.slice(7) as Area]}伤势`
  : target.startsWith('scar:') ? `${AREA[target.slice(5) as Area]}旧伤` : CONDITION[target as ConditionKind];

const SCAR_EFFECT: Record<Area, string> = {
  head: `幻术命中降低`, torso: `生命上限少 ${SCAR.vitality}`, arm: `招式耗费多一成`, leg: `撤退更难脱身`,
};
const CONDITION_EFFECT: Record<ConditionKind, string> = {
  fever: '每月掉生命，会传给旁人', frailty: '生命上限降低', trauma: '修习收获减少', channel: '能量上限降低',
};
const PRICE_TEXT: Record<ClinicPrice, string> = { free: '开诊，义诊', fair: '开诊，平价', dear: '开诊，高价', closed: '不开诊' };

/** 身上有什么伤病、碍着什么。 */
function effects(person: Person): [string, string][] {
  return [
    ...person.injuries.map((item): [string, string] => [`${AREA[item.area]}${INJURY[item.level]}`, `${ATTR[AREA_ATTR[item.area]]}减 ${INJURY_PENALTY[item.level]}，约 ${item.months} 个月自己养好`]),
    ...(person.scars ?? []).map((area): [string, string] => [`${AREA[area]}旧伤`, `${ATTR[AREA_ATTR[area]]}减 ${SCAR.attr}，${SCAR_EFFECT[area]}；不医治不会好`]),
    ...person.conditions.map((item): [string, string] => [CONDITION[item.kind], CONDITION_EFFECT[item.kind]]),
  ];
}

/** 受控角色自己的伤病：影响什么、附近谁能治、要多少钱；行医的另有开诊。 */
export function CareSection({ sim, me }: { sim: Sim; me: Person }): JSX.Element | null {
  const list = effects(me);
  const healer = rankOf(me, 'healer') > 0;
  if (list.length === 0 && !healer) return null;
  const targets = treatmentOptions(me).map((item) => item.target);
  const near = sim.living.filter((other) => other.id !== me.id && other.loc === me.loc && present(other) && rankOf(other, 'healer') > 0)
    .sort((a, b) => rankOf(b, 'healer') - rankOf(a, 'healer') || a.id - b.id).slice(0, 4);
  // 治不了的病症也列出缘由，让人知道要找什么样的医师。
  const offer = (other: Person, target: TreatTarget): JSX.Element => {
    const free = careProblem(sim, me, other, target) === null;
    return (
      <Do key={target} command={{ type: 'seekCare', healer: other.id, target }}>
        {ailmentText(target)}{free ? `（${listFee(sim, other, me, target) > me.coins ? '不收钱' : `诊金 ${listFee(sim, other, me, target)} 钱`}，成算 ${percent(treatmentChance(other, me, target))}）` : ''}
      </Do>
    );
  };
  return (
    <Section title="伤病">
      {list.map(([name, text]) => <p key={name}>{name}：{text}。</p>)}
      {list.length > 0 && near.map((other) => (
        <div key={other.id} class="row">
          <span><PersonLink id={other.id} />（{rankOf(other, 'healer')} 级医师）</span>
          <div class="actions">{targets.map((target) => offer(other, target))}</div>
        </div>
      ))}
      {list.length > 0 && near.length === 0 && <p class="muted">此地没有能看病的医师。可以去别处求医，或歇着硬撑。</p>}
      {list.length > 0 && <p class="muted">重伤和危重伤好全时可能落下旧伤；请医师治过、这个月休息，落下的机会小得多。</p>}
      {healer && (
        <>
          <Select label="诊所" value={me.clinic ?? 'closed'} options={CLINIC_PRICES.map((price) => [price, PRICE_TEXT[price]] as const)} onChange={(price) => void act({ type: 'clinic', price })} />
          <p class="muted">开诊后，你闲着或休息的月份自动接诊当地病人，最多两人。付不起的危重病人照救不收钱。</p>
        </>
      )}
    </Section>
  );
}
