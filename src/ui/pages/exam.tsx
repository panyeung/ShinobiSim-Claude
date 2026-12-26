import type { JSX } from 'preact';
import { EXAM, liveAsk, snatchOdds, teamOf } from '../../engine/systems/exam';
import { ninjaPower } from '../../engine/systems/ninja';
import { prospect } from '../../engine/systems/feud';
import type { Person } from '../model';
import { Do, PersonLink, Section, useWorld } from '../parts';

const STAGE = { 1: '笔试', 2: '野外', 3: '擂台' } as const;

/** 近况页：正在办的中忍考试，以及等受控角色拿的主意。没有参与时只是观战。 */
export function ExamSection({ me }: { me: Person }): JSX.Element | null {
  const { world, sim } = useWorld();
  const session = world.exam?.session;
  if (session === undefined || session === null) return null;
  const host = world.nations.find((item) => item.id === session.host)?.name ?? '';
  const live = liveAsk(sim);
  const ask = live !== null && live.person.id === me.id ? live : null;
  const team = teamOf(session, me.id);
  const roster = (ids: readonly number[]): JSX.Element[] => ids.map((id, index) => <span key={id}>{index > 0 ? '、' : ''}<PersonLink id={id} /></span>);
  const rivals = session.teams.filter((item) => item !== team).flatMap((item) => item.members);
  const strongest = [...rivals].sort((a, b) => ninjaPower(sim.person(b)) - ninjaPower(sim.person(a)) || a - b).slice(0, 3);
  const share = team === undefined || strongest.length === 0 ? null : prospect(sim, me, [me], [sim.person(strongest[0])]);
  return (
    <Section title={`中忍考试：${host}${session.domestic === true ? '（国内）' : ''}，下一关是${STAGE[session.stage]}`} id="exam">
      <p>{session.teams.length} 支小队、{session.teams.reduce((sum, item) => sum + item.members.length, 0)} 人在场。{team !== undefined && <>你这一队：{roster(team.members)}。</>}</p>
      {ask?.role === 'entrant' && (
        <>
          {session.stage === 1 && <p class="muted">笔试看全队的学问与专注。报名后三个月不能接合约、上阵或远行。到下个月不报名算缺席。</p>}
          {session.stage === 2 && <p class="muted">队对队切磋，赢的过关，不会出人命。丢下队友自己抢名额，把握约 {Math.round(snatchOdds(sim, me, rivals) / 100)}%，队友会记恨。</p>}
          {session.stage === 3 && <p class="muted">个人淘汰。赢过一场且实力到 {EXAM.power}（你现在 {ninjaPower(me)}）就升中忍。</p>}
          {share !== null && session.stage > 1 && <p>场上最强的对手有{roster(strongest)}。按你的估计，对上其中最强者你约占 {share}%。</p>}
          {session.stage === 1 ? (
            <div class="actions">
              <Do command={{ type: 'examAnswer', join: true }} tone="main">报名</Do>
              <Do command={{ type: 'examAnswer', join: false }}>不参加</Do>
            </div>
          ) : (
            <>
              <p class="muted">藏招：命中和伤害打些折扣，别人仍摸不清你的底。亮招：全力出手，此后旁人对你的本事估得准。</p>
              <div class="actions">
                <Do command={{ type: 'examAnswer', show: false, keep: true }} tone="main">{session.stage === 2 ? '藏招，保队友' : '藏招上台'}</Do>
                <Do command={{ type: 'examAnswer', show: true, keep: true }}>{session.stage === 2 ? '亮招，保队友' : '亮招上台'}</Do>
                {session.stage === 2 && team !== undefined && team.members.length > 1 && <>
                  <Do command={{ type: 'examAnswer', show: false, keep: false }} confirm="丢下队友自己抢名额？">藏招，抢名额</Do>
                  <Do command={{ type: 'examAnswer', show: true, keep: false }} confirm="丢下队友自己抢名额？">亮招，抢名额</Do>
                </>}
                <Do command={{ type: 'examAnswer', join: false }} confirm="退出这次考试？">弃权</Do>
              </div>
              <p class="muted">不答复就照上一关的打算。</p>
            </>
          )}
        </>
      )}
      {ask?.role === 'leader' && (
        <>
          <p>你的小队被选中赴考。不答复按派去算。</p>
          <div class="actions">
            <Do command={{ type: 'examAnswer', join: true }} tone="main">派小队应考</Do>
            <Do command={{ type: 'examAnswer', join: false }}>这次不去</Do>
          </div>
        </>
      )}
      {ask?.role === 'examiner' && (
        <>
          <p>请你担任考官，定笔试的宽严。</p>
          <div class="actions">
            <Do command={{ type: 'examAnswer', judge: 'strict' }}>从严（过一半）</Do>
            <Do command={{ type: 'examAnswer', judge: 'normal' }} tone="main">照常（过三分之二）</Do>
            <Do command={{ type: 'examAnswer', judge: 'lenient' }}>从宽（过四分之三）</Do>
          </div>
        </>
      )}
      {session.domestic === true && <p class="muted">这次只有一国凑得出考生，赢了不加名声。</p>}
      {ask === null && team !== undefined && me.activity?.kind === 'exam' && session.joined && (
        <p>已经定下：{session.stage === 1 ? '报名应考' : `${session.show ? '亮招' : '藏招'}${session.stage === 2 ? `，${session.keep ? '保队友' : '抢名额'}` : ''}`}。过一个月见分晓。</p>
      )}
      {ask === null && team === undefined && <p class="muted">你这次只是观战，结果会记进纪事。</p>}
    </Section>
  );
}
