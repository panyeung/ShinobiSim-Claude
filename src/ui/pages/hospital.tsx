/** 医院和医馆：地图页每个定居点里的一栏。规则见 docs/MEDICINE.md。 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { doctorProblem, HOSPITAL, healthFundOf, hospitalsOf, staffSalary, staffSeats, worksAt } from '../../engine/systems/hospital';
import { chiefOf, SCHOOL } from '../../engine/systems/school';
import { SCHOOL_FUNDS, type Hospital, type SchoolFund } from '../../engine/types';
import { rankOf } from '../../engine/sim';
import { Do, PersonLink, Select, useWorld } from '../parts';
import { SCHOOL_FUND } from '../text';

function One({ hospital, here }: { hospital: Hospital; here: boolean }): JSX.Element {
  const { sim, me, names } = useWorld();
  const { settlement } = hospital;
  const owner = hospital.owner ?? null;
  const boss = me !== null && (owner === null ? chiefOf(sim, settlement)?.id === me.id : owner === me.id);
  const mine = me !== null && hospital.staff.includes(me.id);
  const [pick, setPick] = useState(0);
  const candidates = boss ? sim.living.filter((person) => person.id !== me!.id && doctorProblem(sim, settlement, person) === null) : [];
  const chosen = candidates.find((person) => person.id === pick) ?? candidates[0];
  return (
    <div>
      <p>{owner === null ? '公立医院' : <><PersonLink id={owner} />的医馆</>}：医师 {hospital.staff.length} / {staffSeats(sim, hospital)}（月俸 {staffSalary(sim, hospital)}）{hospital.staff.length === 0 ? <span class="muted">，还没有人坐诊</span> : <span class="people">{hospital.staff.map((id) => <PersonLink key={id} id={id} />)}</span>}</p>
      {mine && <Do command={{ type: 'hospitalQuit' }} confirm="辞去坐诊？">辞去坐诊</Do>}
      {!mine && !boss && here && rankOf(me!, 'healer') > 0 && worksAt(sim, me!.id) === undefined && <Do command={{ type: 'hospitalApply', settlement, owner }}>应聘坐诊</Do>}
      {boss && <>
        <ul class="rows">{hospital.staff.map((id) => <li key={id}><PersonLink id={id} /><Do command={{ type: 'hospitalDismiss', settlement, owner, doctor: id }} confirm={`辞退${names.person(id)}？`}>辞退</Do></li>)}</ul>
        {chosen !== undefined && <div class="row">
          <Select label="医师" value={String(chosen.id)} options={candidates.map((person) => [String(person.id), names.person(person.id)] as const)} onChange={(id: string) => setPick(Number(id))} />
          <Do command={{ type: 'hospitalHire', settlement, owner, doctor: chosen.id }}>聘请</Do>
        </div>}
        {owner === null && !mine && rankOf(me!, 'healer') > 0 && <Do command={{ type: 'hospitalApply', settlement, owner }}>自己坐诊</Do>}
        <Do command={{ type: 'hospitalClose', settlement, owner }} tone="bad" confirm="关掉以后医师都散去。确定？">关掉</Do>
      </>}
    </div>
  );
}

export function HospitalPanel({ settlement, here }: { settlement: string; here: boolean }): JSX.Element | null {
  const { sim, me, all } = useWorld();
  const chief = me !== null && chiefOf(sim, settlement)?.id === me.id;
  const nation = sim.nationOf(settlement);
  const ruler = me !== null && nation !== undefined && nation.ruler === me.id && nation.capital === settlement;
  // 异地只列本人有权管理或正在坐诊的院馆，不能借自己的医馆查同镇别家的名册。
  const list = hospitalsOf(sim).filter((item) => item.settlement === settlement && (
    all || here || (me !== null && (item.staff.includes(me.id) || (item.owner === undefined ? chief || ruler : item.owner === me.id)))
  ));
  const canFound = chief && !list.some((item) => item.owner === undefined);
  const canOpen = here && me !== null && rankOf(me, 'healer') > 0 && sim.mainSettlement(me.loc)?.id === settlement && worksAt(sim, me.id) === undefined;
  if (list.length === 0 && !canFound && !canOpen && !ruler) return null;
  const fund = healthFundOf(sim, nation);
  return (
    <details class="office">
      <summary>医院</summary>
      {list.map((hospital) => <One key={hospital.owner ?? -1} hospital={hospital} here={here} />)}
      <p class="muted">在院的医师每月多看一个病人，资历浅的跟同事学医术；打仗时各院派医疗班随军，人越多伤亡越少。</p>
      {canFound && <><p class="muted">办公立医院花粮食 {HOSPITAL.food}、材料 {HOSPITAL.materials}，月俸从本地钱库出。</p><Do command={{ type: 'hospitalFound', settlement }}>建医院</Do></>}
      {canOpen && <><p class="muted">名医可以花 {HOSPITAL.privateCost} 钱开自己的医馆，月俸自己出，坐诊医师的诊金分一半给你。</p><Do command={{ type: 'hospitalOpen' }}>开医馆</Do></>}
      {ruler && <>
        <h4>医院拨款</h4>
        <p class="muted">拨款越高，公立医院的名额和月俸越多；中、高档由国都钱库给外地医院贴钱。每院最多 {SCHOOL.fund.high.seats} 名。</p>
        <div class="actions">{SCHOOL_FUNDS.map((item: SchoolFund) => <Do key={item} command={{ type: 'hospitalFund', fund: item }} tone={item === fund ? 'main' : 'plain'}>{SCHOOL_FUND[item]}拨款</Do>)}</div>
      </>}
    </details>
  );
}
