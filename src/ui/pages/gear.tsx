import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { ARM_NAME, GEAR, movesOf, owned } from '../../engine/systems/gear';
import { masteryBP } from '../../engine/sim';
import { ARMS, GEAR_IDS, type GearId } from '../../engine/types';
import { percent } from '../text';
import { Do, Fold, NumberField, Section, Select, useWorld } from '../parts';
import { problem } from '../store';

const names = (ids: readonly GearId[]): string => ids.map((id) => GEAR[id].name).join('、') || '无';

export function GearSection(): JSX.Element | null {
  const { game, sim, me } = useWorld();
  const [months, setMonths] = useState(6);
  const [to, setTo] = useState('');
  if (me === null) return null;
  const spare = owned({ ...me, gear: { worn: [], pouch: [], spare: me.gear.spare } });
  const kinds = [...new Set(owned(me))];
  const around = sim.living.filter((person) => person.id !== me.id && person.loc === me.loc);
  const buyable = GEAR_IDS.filter((id) => problem(game, { type: 'buyGear', item: id }) === null).length;
  return (
    <>
      <Section title="武器与护具" id="gear">
        <p>身上：{names(me.gear.worn)}。忍具袋：{names(me.gear.pouch)}。备用：{names(spare)}。</p>
        <p class="muted">只有真打才用得上。带弓的一方让交手从远处开始；护具只挡自己护住的部位。</p>
        {kinds.length === 0 ? <p class="muted">手上还没有装备。</p> : (
          <>
            <Select label="送给" value={to} options={[['', '先选人'] as const, ...around.map((person) => [String(person.id), person.name] as const)]} onChange={setTo} />
            <ul class="rows">{kinds.map((id) => (
              <li key={id}>
                <span>{GEAR[id].name}</span>
                {(me.gear.spare[id] ?? 0) > 0 && <Do command={{ type: 'equip', item: id }}>换上</Do>}
                {(me.gear.worn.includes(id) || me.gear.pouch.includes(id)) && <Do command={{ type: 'unequip', item: id }}>取下</Do>}
                <Do command={{ type: 'sellGear', item: id }}>卖掉（{Math.floor(GEAR[id].price / 2)} 钱）</Do>
                {to !== '' && <Do command={{ type: 'giveGear', item: id, to: Number(to) }}>送出</Do>}
              </li>
            ))}</ul>
          </>
        )}
        <Fold id="shop" title="买装备" ready={buyable}>
        <ul class="rows">{GEAR_IDS.map((id) => <li key={id}><span>{GEAR[id].name}<small> {GEAR[id].desc}</small></span><Do command={{ type: 'buyGear', item: id }}>{GEAR[id].price} 钱</Do></li>)}</ul>
        </Fold>
      </Section>
      <Section title="兵器熟练" id="drill">
        <NumberField label="月数" value={months} min={1} max={24} onChange={setMonths} />
        <ul class="rows">{ARMS.map((arm) => <li key={arm}><span>{ARM_NAME[arm]}<small> 熟练 {percent(masteryBP(me.arms[arm]))}</small></span><Do command={{ type: 'drill', arm, months }}>操练</Do></li>)}</ul>
        <p>眼下使得出：{movesOf(me).map((item) => item.name).join('、') || '没有兵器招式'}。</p>
      </Section>
    </>
  );
}
