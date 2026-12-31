import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { BATTLE, battleCount, PLANS } from '../../engine/systems/battle';
import { blamedFor, commands, DUTY, dutyChoices, escortOdds, forecast, liveCall, refuge } from '../../engine/systems/duty';
import { FORMATIONS, STRATEGIES, type DutyChoice, type Formation, type Strategy } from '../../engine/types';
import type { Person } from '../model';
import { dutyRewardHint, monthText } from '../text';
import { Do, PersonLink, Section, Select, useWorld } from '../parts';

const FORMATION: Record<Formation, [string, string]> = {
  duel: ['对阵', '一个盯一个。不占便宜，也不冒险。'],
  gang: ['围攻', '多派两人，合力打对面最强的。挤在一起会误伤自己人，人用多了后面的仗就薄。'],
  ambush: ['伏击', '凭侦察和本领抢先手。被识破就反过来挨打。'],
  guard: ['固守', '彼此掩护，挨打轻，出手也轻。'],
};
const STRATEGY: Record<Strategy, [string, string]> = {
  assault: ['速攻', '接战多，胜负和伤亡都大。克围困，怕袭扰。'],
  hold: ['固守', '接战少，伤亡小。克袭扰，怕围困。'],
  siege: ['围困', '耗对方的粮。克固守，怕速攻。'],
  harass: ['袭扰', '小股出击，耗对方的料。克速攻，怕固守。'],
  withdraw: ['撤退', '这个月不打，不死人，但战意大跌。'],
};

/** 某影定方略。改了就一直照办。 */
function Strategies(): JSX.Element {
  const { world } = useWorld();
  const now = world.duty?.strategy ?? 'hold';
  return (
    <Section title="用兵方略">
      <p class="muted">现在照{STRATEGY[now][0]}打。下一场战役起生效。</p>
      <ul class="roads">{STRATEGIES.map((strategy) => (
        <li key={strategy}>
          <Do command={{ type: 'warStrategy', strategy }}>{STRATEGY[strategy][0]}</Do>
          <span>{STRATEGY[strategy][1]}{strategy !== 'withdraw' && `同对面固守相遇时约打 ${battleCount(strategy, 'hold')} 场，每场约派 ${PLANS[strategy].fighters} 人。`}</span>
        </li>
      ))}</ul>
    </Section>
  );
}

/** 等受控角色答复的军令；国主在打仗时另有用兵方略。 */
export function Summons({ me }: { me: Person }): JSX.Element | null {
  const { world, sim, names } = useWorld();
  const [formation, setFormation] = useState<Formation | ''>('');
  const nation = world.nations.find((item) => item.ruler === me.id);
  const atWar = nation !== undefined && world.wars.some((war) => war.aggressor === nation.id || war.defender === nation.id);
  const strategies = atWar ? <Strategies /> : null;
  const live = liveCall(sim);
  if (live === null || live.person.id !== me.id) {
    const join = world.duty?.join;
    if (join === undefined || join === null || join.person !== me.id) return strategies;
    return <>{strategies}<Section title="军令"><p>你已经报名{join.post === 'front' ? '上阵' : join.post === 'hold' ? '守城' : '随军行医'}，下个月的战役里{join.post === 'medic' ? '跟着医疗班救人。' : <>出战。体力低于 {BATTLE.withdraw} 会自己撤下。</>}</p></Section></>;
  }
  const { call, war } = live;
  const name = (id: string): string => world.nations.find((item) => item.id === id)!.name;
  const [from, to] = [name(war.aggressor), name(war.defender)];
  const side = call.role === 'attack' ? war.aggressor : call.role === 'defend' ? war.defender : war.aid;
  const merit = world.nations.find((item) => item.id === side)?.customs.succession === 'merit';
  const ruler = nation !== undefined;
  const lead = commands(sim, me);
  const move = call.role === 'defend' ? refuge(sim, war) : null;
  const label: Record<DutyChoice, string> = { front: ruler ? '亲征' : '应征上阵', hold: ruler ? '亲自守城' : '守城', medic: '随军行医', escort: '护送难民', stay: '留下不去' };
  const { share, ours, theirs } = forecast(sim, war, call.role);
  const hint = (choice: DutyChoice): string => {
    if (choice === 'stay') return blamedFor(sim, me, war, call.role) && world.duty?.war !== war.id ? '你担着主事，不去会掉一点名声，当地人也少信你几分。' : '没有惩罚。';
    if (choice === 'escort') return `把握约 ${Math.round(escortOdds(me) / 100)}%。费 ${DUTY.energy.escort} 能量。把${names.settlement(move!.from)}约一成人口迁到${names.settlement(move!.to)}，得名声和当地人的信任；不顺时受轻伤。`;
    const pay = `费 ${DUTY.energy[choice]} 能量。${dutyRewardHint(choice, merit)}`;
    return choice === 'medic' ? pay : pay + '可能负伤、被俘或丧命。倒下后，对面心狠的会下杀手。';
  };
  const roster = (people: Person[]): JSX.Element[] => people.map((person, index) => <span key={person.id}>{index > 0 ? '、' : ''}<PersonLink id={person.id} /></span>);
  return (
    <>
      {strategies}
      <Section title={ruler ? '军情：要不要亲自出马' : '军令'}>
        <p>{call.role === 'attack' ? `${from}向${to}开战。` : call.role === 'defend' ? `${from}正在进攻${to}。` : `盟国${to}遭${from}进攻，本国出兵相助。`}{ruler ? '众人等你决定。' : '征召的人在门外等你回话。'}</p>
        <p>按兵力算，本方胜算约 {Math.round(share / 100)}%。{theirs.length > 0 ? <>对面能出阵的好手有{roster(theirs)}。</> : '对面眼下派不出有名的人。'}{ours.length > 0 && <>本方有{roster(ours)}。</>}</p>
        {lead && (
          <p>
            <Select label="阵法" value={formation} onChange={(value) => setFormation(value as Formation | '')} options={[['', '照将领的意思'], ...FORMATIONS.map((item): [string, string] => [item, FORMATION[item][0]])]} />
            <span class="muted">{formation === '' ? '' : FORMATION[formation][1]}</span>
          </p>
        )}
        <p>本方打赢这场战役、你也生还，才计军功。赏钱从国库出，战后库钱不够就少发，空了就不发。</p>
        <ul class="roads">{dutyChoices(sim, call, war).map((choice) => (
          <li key={choice}>
            <Do command={{ type: 'warDuty', choice, ...(lead && formation !== '' ? { formation } : {}) }}>{label[choice]}</Do>
            <span>{hint(choice)}</span>
          </li>
        ))}</ul>
        <p class="muted">到 {monthText(call.expires)}还没有答复，按留下不去算。</p>
      </Section>
    </>
  );
}
