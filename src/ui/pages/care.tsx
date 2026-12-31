import { POTIONS, potionsHeld, useProblem } from '../../engine/systems/apothecary';
import { held } from '../../engine/systems/supply';
import { POTION_IDS } from '../../engine/types';
import type { JSX } from 'preact';
import { SCAR, INJURY_PENALTY, AREA_ATTR, present, rankOf, type Sim } from '../../engine/sim';
import { CLINIC_PRICES, type Area, type ClinicPrice, type Person, type World } from '../../engine/types';
import { BLOOD } from '../../engine/systems/blood';
import { EYES } from '../../engine/systems/eyes';
import { canGraft, donorsFor, GRAFT, graftChance } from '../../engine/systems/transplant';
import { charge, listFee, treatmentChance, treatmentOptions, type TreatTarget } from '../../engine/systems/health';
import { artsOf, casesOf, FAME_TITLE, fameTier, MED_ARTS, medicalFame, MEDICAL, tierOf } from '../../engine/systems/medicine';
import { MED_FIELDS, type MedField } from '../../engine/types';
import { expectedSpan, LIFE, TONICS } from '../../engine/systems/lifespan';
import { GOODS } from '../../engine/systems/supply';
import { doctorLeads, nearbyHealers } from '../sight';
import { confidenceText, monthText, LIFE_CAUSE, AREA, ATTR, CONDITION, INJURY, percent } from '../text';
import { Do, PersonLink, Section, Select, useWorld } from '../parts';
import { act } from '../store';
import type { ConditionKind } from '../model';

export const ailmentText = (target: string): string => target.startsWith('injury:') ? `${AREA[target.slice(7) as Area]}伤势`
  : target.startsWith('scar:') ? `${AREA[target.slice(5) as Area]}旧伤` : CONDITION[target as ConditionKind];

const SCAR_EFFECT: Record<Area, string> = {
  head: `幻术命中降低`, torso: `生命上限少 ${SCAR.vitality}`, arm: `招式耗费多一成`, leg: `撤退更难脱身`,
};
const CONDITION_EFFECT: Record<ConditionKind, string> = {
  fever: '每月掉生命，会传给旁人', frailty: '生命上限降低', trauma: '修习收获减少', channel: '能量上限降低', poison: '每月掉生命，不致死；不医治拖几个月也会好', bane: '每月掉生命，期限内找会抽毒术的医师解，过期送命', backlash: '禁术反噬留下的绝症，日子有限；上级以上医师能续命，顶级医师或神医有机会根治', incurable: '没来由的重病，日子有限；上级以上医师能续命，顶级医师或神医有机会根治', rejection: '移植的眼还没服帖，每月掉生命；一年内要请上级以上医师压住，否则眼会废掉',
};
const FIELD_NAME: Record<MedField, string> = { surgery: '外科', antidote: '解毒', meridian: '经络', epidemic: '疫病' };

const years = (months: number): string => `${Math.floor(months / 12)} 岁`;

/** 预计寿命和它的来历：天生多少，经历增减了多少个月。 */
export function lifespanText(world: World, person: Person): string {
  const span = person.span;
  const changes = (['wounds', 'poison', 'illness', 'forbidden'] as const).filter((cause) => span[cause] !== undefined).map((cause) => `${LIFE_CAUSE[cause]} −${span[cause]} 个月`);
  if (span.care !== undefined) changes.push(`${LIFE_CAUSE.care} +${span.care} 个月`);
  const scale = world.settings.lifespanBP === 10000 ? '' : `；沙盒倍率 ${world.settings.lifespanBP / 10000}`;
  return `${years(expectedSpan(world, person))}（天生 ${years(span.born)}${changes.length === 0 ? '' : `；${changes.join('、')}`}${scale}）${person.waning === undefined ? '' : '，气血已衰'}`;
}

/** 行医的长进：医名、各科医术与病例，还能照医书学什么。 */
function CareerSection({ me }: { me: Person }): JSX.Element {
  const tier = fameTier(me);
  const next = MEDICAL.fame[tier + 1];
  return (
    <>
      <p>医名 {medicalFame(me)}，{FAME_TITLE[tier]}{next === undefined ? '' : `，到 ${next} 称${FAME_TITLE[tier + 1]}`}。</p>
      <ul class="rows">
        {MED_FIELDS.map((field) => {
          const level = tierOf(me, field);
          const need = MEDICAL.cases[level + 1];
          return (
            <li key={field}>
              <span>{FIELD_NAME[field]}<small> {level === 0 ? '未入门' : MED_ARTS.filter((item) => item.field === field && artsOf(me).includes(item.id)).map((item) => `${item.name}（${item.desc.slice(0, -1)}）`).join('、')}。看过 {casesOf(me, field)} 例{level > 0 && need !== undefined ? `，到 ${need} 例悟出下一层` : ''}</small></span>
              {level === 0 && <Do command={{ type: 'studyArt', art: `${field}1`, master: null }}>照医书研习（{MEDICAL.bookFee} 钱，{MEDICAL.bookMonths} 个月）</Do>}
            </li>
          );
        })}
      </ul>
      <p class="muted">每层医术让本科治疗的成算多半成。照医书要在有学院的地方；也可以在会的人那一页拜师，只要 {MEDICAL.masterMonths} 个月。医名高了，诊金和人情更重，大人物会专程上门；重症或大人物治坏了会掉医名。</p>
    </>
  );
}

/** 配药与手上的药毒。 */
function PotionSection({ me }: { me: Person }): JSX.Element | null {
  const { sim } = useWorld();
  const list = POTION_IDS.filter((id) => potionsHeld(me, id) > 0 || artsOf(me).includes(POTIONS[id].art));
  if (list.length === 0) return null;
  return (
    <Section title="药与毒">
      <ul class="rows">{list.map((id) => {
        const potion = POTIONS[id];
        return (
          <li key={id}>
            <span>{potion.name}<small> 身上 {potionsHeld(me, id)} 份。{potion.desc}配一份要{GOODS[potion.herb].name} {potion.need} 份（身上 {held(me, potion.herb)}）。</small></span>
            {artsOf(me).includes(potion.art) && <Do command={{ type: 'brew', potion: id }}>配一份</Do>}
            {potionsHeld(me, id) > 0 && !potion.harm && useProblem(sim, me, id, me) === null && <Do command={{ type: 'usePotion', potion: id, target: me.id }}>自己用</Do>}
            {potionsHeld(me, id) > 0 && <Do command={{ type: 'sellPotion', potion: id }}>卖一份</Do>}
          </li>
        );
      })}</ul>
      <p class="muted">药材在装备页的材料一栏买、采。药和毒给别人用，在对方的人物页。</p>
    </Section>
  );
}

const PRICE_TEXT: Record<ClinicPrice, string> = { free: '开诊，义诊', fair: '开诊，平价', dear: '开诊，高价', closed: '不开诊' };

/** 身上有什么伤病、碍着什么。 */
function effects(person: Person): [string, string][] {
  return [
    ...person.injuries.map((item): [string, string] => [`${AREA[item.area]}${INJURY[item.level]}`, `${ATTR[AREA_ATTR[item.area]]}减 ${INJURY_PENALTY[item.level]}，约 ${item.months} 个月自己养好`]),
    ...(person.scars ?? []).map((area): [string, string] => [`${AREA[area]}旧伤`, `${ATTR[AREA_ATTR[area]]}减 ${SCAR.attr}，${SCAR_EFFECT[area]}；不医治不会好`]),
    ...person.conditions.map((item): [string, string] => [CONDITION[item.kind], CONDITION_EFFECT[item.kind]]),
  ];
}

/** 绝症在身时，动身的目的地和眼前这条消息始终一致。 */
function SeekSection({ me }: { me: Person }): JSX.Element | null {
  const { sim, names, all } = useWorld();
  const fatal = me.conditions.filter((item) => item.kind === 'backlash' || item.kind === 'incurable');
  if (fatal.length === 0) return null;
  const doctors = doctorLeads(sim, me, all);
  const left = Math.max(0, Math.min(...fatal.map((item) => item.until)) - sim.w.month);
  return (
    <Section title="寻访名医">
      <p>{left > 0 ? `大约还有 ${left} 个月，过了以后随时可能身故。` : '大限已过，随时可能身故。'}顶级医师和神医有机会根治。</p>
      {doctors.map(({ id, rank, place, evidence }) => (
        <div key={id} class="row">
          <span><PersonLink id={id} />（{rank} 级医师）<br />
            {evidence ? <>
              {monthText(evidence.learned)}{evidence.source === 'witness' ? '亲眼见到' : <>听<PersonLink id={evidence.source} />说</>}在{names.place(place)}，{confidenceText(evidence)}。
              {place === me.loc ? '消息指向此地，眼下没有碰面。' : '消息可能已经过时。'}
            </> : all ? <>在{names.place(place)}。</> : <>就在{names.place(place)}，眼下能见到。</>}
          </span>
          {place !== me.loc && <Do command={{ type: 'travel', to: place }}>动身寻访</Do>}
        </div>
      ))}
      {doctors.length === 0 && <p class="muted">眼下没有名医的行踪可循。可以先请上级医师续命。</p>}
    </Section>
  );
}

/** 血继移植：眼从哪里来、谁能主刀。 */
function GraftSection({ me }: { me: Person }): JSX.Element | null {
  const { sim, all } = useWorld();
  if (me.graft !== undefined) return <Section title="移植的眼"><p>眼里带着{[...(me.graft.noBlood === true ? [] : [`${BLOOD[me.blood!].name}的血继`]), ...(me.graft.eye === true ? [EYES[me.eye!.kind].name] : [])].join('和')}。同地心硬的忍者可能盯上这双眼，换来的本事也传不给子女。</p></Section>;
  if (!all && !present(me)) return null;
  const donors = donorsFor(sim, me).filter((donor) => (me.blood === null && donor.fused !== null) || (donor.eye !== undefined && donor.eye.stage > 0 && (me.eye === undefined || me.eye.stage === 0 || me.eye.kind === donor.eye.kind)));
  if (donors.length === 0) return null;
  const surgeons = sim.living.filter((other) => other.id !== me.id && other.loc === me.loc && present(other) && canGraft(other)).slice(0, 3);
  return (
    <Section title="换眼移植">
      <p class="muted">诊金 {GRAFT.fee} 钱，疗伤草 {GRAFT.herbs} 份。成算低，失败会重伤折寿；成了还有一年排异，原主的族人和亲人会记仇。</p>
      {surgeons.length === 0 && <p class="muted">此地没有能主刀的医师，要外科第三层，或三级医师加外科第二层。</p>}
      {donors.map((donor) => (
        <div key={donor.id} class="row">
          <span><PersonLink id={donor.id} />（{[...(donor.fused !== null && donor.blood !== null ? [BLOOD[donor.blood].name] : []), ...(donor.eye !== undefined && donor.eye.stage > 0 ? [EYES[donor.eye.kind].name] : [])].join('、')}，{donor.died === null ? '扣着的俘虏' : '遗体'}）</span>
          <div class="actions">{surgeons.filter((other) => other.id !== donor.id).map((other) => (
            <Do key={other.id} command={{ type: 'graft', surgeon: other.id, donor: donor.id }}>请 {other.name} 主刀（成算 {percent(graftChance(other, me, donor))}）</Do>
          ))}</div>
        </div>
      ))}
    </Section>
  );
}

/** 受控角色自己的伤病：影响什么、附近谁能治、要多少钱；行医的另有开诊。 */
export function CareSection({ sim, me }: { sim: Sim; me: Person }): JSX.Element | null {
  const { all } = useWorld();
  const list = effects(me);
  const healer = rankOf(me, 'healer') > 0;
  const elder = sim.age(me) >= LIFE.careAge;
  const potions = <><PotionSection me={me} /><SeekSection me={me} /><GraftSection me={me} /></>;
  if (list.length === 0 && !healer && !elder) return potions;
  const targets = treatmentOptions(me).map((item) => item.target);
  const near = nearbyHealers(sim, me, all);
  // 治不了的病症也列出缘由，让人知道要找什么样的医师。
  const offer = (other: Person, target: TreatTarget): JSX.Element => (
    <Do key={target} command={{ type: 'seekCare', healer: other.id, target }}>
      {ailmentText(target)}（{charge(sim, other, me, target) === 0 ? '不收钱' : `诊金 ${listFee(sim, other, me, target)} 钱`}，成算 {percent(treatmentChance(other, me, target))}）
    </Do>
  );
  return (
    <>
    {potions}
    <Section title={elder && list.length === 0 && !healer ? '养生' : '伤病'}>
      {elder && (
        <>
          <p>上了年纪，休息每满 {LIFE.restPer} 个月能补回一个月寿元。也可以用珍贵药材配补方，添 {LIFE.nourishMonths} 个月，一年一次；两样合计最多添 {LIFE.careMost} 个月。</p>
          <div class="actions">{TONICS.map((good) => <Do key={good} command={{ type: 'nourish', good }}>用{GOODS[good].name}配补方（{LIFE.nourishFee} 钱）</Do>)}</div>
        </>
      )}
      {list.map(([name, text]) => <p key={name}>{name}：{text}。</p>)}
      {list.length > 0 && near?.map((other) => (
        <div key={other.id} class="row">
          <span><PersonLink id={other.id} />（{rankOf(other, 'healer')} 级医师）</span>
          <div class="actions">{targets.map((target) => offer(other, target))}</div>
        </div>
      ))}
      {list.length > 0 && near === null && <p class="muted">暂时无法当面求医，安顿下来再找当地的医师。</p>}
      {list.length > 0 && near?.length === 0 && <p class="muted">此地没有能看病的医师。可以去别处求医，或歇着硬撑。</p>}
      {list.length > 0 && <p class="muted">重伤和危重伤好全时可能落下旧伤；请医师治过、这个月休息，落下的机会小得多。</p>}
      {healer && (
        <>
          <CareerSection me={me} />
          <Select label="诊所" value={me.clinic ?? 'closed'} options={CLINIC_PRICES.map((price) => [price, PRICE_TEXT[price]] as const)} onChange={(price) => void act({ type: 'clinic', price })} />
          <p class="muted">开诊后，你闲着或休息的月份自动接诊当地病人，最多两人。付不起的危重病人照救不收钱。</p>
        </>
      )}
    </Section>
    </>
  );
}
