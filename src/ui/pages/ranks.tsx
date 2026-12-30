import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { placeOf, rankScore, RANKINGS, standings } from '../../engine/systems/rankings';
import { powerOf, type PowerKind, powerStandings } from '../../engine/systems/powers';
import { BOARDS, type Board } from '../../engine/types';
import { BOARD_NAME, monthText } from '../text';
import { MATCH, type MatchBoard, withinReach } from '../../engine/systems/rank-match';
import type { Person } from '../model';
import { Do, Explain, PersonLink, Section, Select, useFocus, useWorld } from '../parts';
import { PageHead } from '../page-head';

/** 上榜的对口好处。 */
const PERK: Record<Board, string> = {
  overall: '合约酬金加价，自荐主事更占优。',
  ninjutsu: '合约酬金加价，自荐主事更占优。',
  taijutsu: '合约酬金加价，自荐主事更占优。',
  genjutsu: '合约酬金加价，自荐主事更占优。',
  medicine: '诊金加价。',
  craft: '替人打造的工钱加价。',
  wealth: '借钱的利息低一些。',
};
/** 没上榜时说清差在哪一步。 */
const ENTRY: Record<Board, string> = {
  overall: '办成过委托或打过仗才上榜。',
  ninjutsu: '办成过委托或打过仗才上榜。',
  taijutsu: '办成过委托或打过仗才上榜。',
  genjutsu: '办成过委托或打过仗才上榜。',
  medicine: '治过病人才上榜。',
  craft: '打成过成品才上榜。',
  wealth: '成年、身上有钱就上榜。',
};

/** 排在你前面几位以内的人，当面就能比。 */
function Rivals({ me, board, nation }: { me: Person; board: MatchBoard; nation: string | undefined }): JSX.Element | null {
  const { sim, names } = useWorld();
  const ahead = withinReach(sim, me, board, nation);
  if (ahead.length === 0) return null;
  const how = board === 'medicine' ? '比救治' : board === 'craft' ? '比打造' : '切磋';
  return (
    <Section title="可以挑战" id="rivals" aside={<Explain title="可以挑战">
      <p>只能挑战眼下排在你前面 {MATCH.reach} 名以内、又在同一处的人，每月一场。赢了在这张榜上加分。</p>
    </Explain>}>
      <ul class="roads">
        {[...ahead].reverse().map((person) => (
          <li key={person.id}>
            <Do command={{ type: 'rankChallenge', target: person.id, board }}>{how}</Do>
            <span><PersonLink id={person.id} /> 在{names.place(person.loc)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** 家族榜与忍村榜：结过榜按结榜名次列，家底是眼下的。 */
function Powers(): JSX.Element {
  const { world, sim, me, names } = useWorld();
  const [kind, setKind] = useState<PowerKind>('clan');
  const posted = kind === 'clan' ? world.rankings?.houses : world.rankings?.villages;
  const list = posted === undefined ? powerStandings(sim, kind) : posted.flatMap((id) => powerOf(sim, kind, id) ?? []);
  const mine = me === null ? null : kind === 'clan' ? me.clan : me.nation;
  return (
    <Section title="势力榜" id="powers" aside={<Explain title="势力榜">
      <p>按最强的几名好手、库里的钱和当年实绩排，随个人榜每年一结。赏钱进族库或国库。</p>
      <p>{kind === 'clan' ? '前三名的家族产业进项更多。榜首招人眼红，别家交情变差，还会有人来挖走族人。' : '前三名的忍村接到的委托进项更多。榜首招人眼红，别国更想对它开战，还会有人来挖走忍者。'}</p>
    </Explain>}>
      <Select label="榜别" value={kind} options={[['clan', '家族榜'], ['village', '忍村榜']] as const} onChange={setKind} />
      {list.length === 0 ? <p class="muted">这张榜上还没有人。</p> : (
        <ol>
          {list.map((item, index) => (
            <li key={item.id}>
              {index + 1}. {item.id === mine ? <strong>{nameOf(item.id)}</strong> : nameOf(item.id)} <small>好手 {item.fighters}，库钱 {item.coins}，当年实绩 {item.deeds}</small>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
  function nameOf(id: string): string {
    return kind === 'clan' ? names.clan(id) : world.nations.find((item) => item.id === id)?.name ?? '';
  }
}

export function RanksPage(): JSX.Element {
  const { world, sim, me } = useWorld();
  const focus = useFocus();
  const [board, setBoard] = useState<Board>('overall');
  const [scope, setScope] = useState('');
  useEffect(() => {
    if (focus === undefined) return undefined;
    const anchor = focus.includes(':') ? focus.slice(0, focus.indexOf(':')) : focus;
    const timer = setTimeout(() => document.getElementById(anchor)?.scrollIntoView(), 50);
    return () => clearTimeout(timer);
  }, []);
  const posted = world.rankings;
  const nation = world.nations.find((item) => item.id === scope);
  // 头一次结榜之前列眼下的排名，不发赏。
  const list = posted === undefined ? standings(sim, board, nation?.id).slice(0, RANKINGS.size).map((item) => item.person.id)
    : (nation === undefined ? posted.all : posted.nations[nation.id])?.[board] ?? [];
  const prizes = nation === undefined ? RANKINGS.world : RANKINGS.nation;
  const now = me === null || me.died !== null || (nation !== undefined && me.nation !== nation.id) ? null
    : standings(sim, board, nation?.id).findIndex((item) => item.person.id === me.id) + 1;
  const last = me === null ? { world: 0, nation: 0 } : placeOf(sim, me, board);
  return (
    <>
      <PageHead page="ranks" />
      <Section title="排行榜" id="board" aside={<Explain title="排行榜">
        <p>每年结一次榜，前十按名次得赏钱。天下榜的好处比本国榜大。</p>
        <p>{PERK[board]}</p>
      </Explain>}>
        <Select label="领域" value={board} options={BOARDS.map((item) => [item, BOARD_NAME[item]] as const)} onChange={setBoard} />
        <Select label="范围" value={scope} options={[['', '天下'], ...world.nations.map((item) => [item.id, item.name] as const)]} onChange={setScope} />
        <p class="muted">{posted === undefined ? '还没有结过榜，下面是眼下的排名，年底结榜发赏。' : `${monthText(posted.month)}结榜。`}</p>
        {list.length === 0 ? <p class="muted">这张榜上还没有人。</p> : (
          <ol>
            {list.map((id, index) => <li key={id}>{index + 1}. <PersonLink id={id} /> <small>{world.people[id].died !== null ? '已故' : posted === undefined ? '' : `得赏 ${prizes[index]} 钱`}</small></li>)}
          </ol>
        )}
      </Section>
      {me !== null && me.died === null && board !== 'wealth' && <Rivals me={me} board={board} nation={nation?.id} />}
      <Powers />
      {me !== null && now !== null && (
        <Section title="你的名次" id="mine">
          <p>{rankScore(sim, me, board) === null ? ENTRY[board] : `按眼下的本事，你排第 ${now} 名。`}</p>
          {(nation === undefined ? last.world : me.nation === nation.id ? last.nation : 0) > 0 && <p class="muted">上一次结榜你列第 {nation === undefined ? last.world : last.nation}。</p>}
        </Section>
      )}
    </>
  );
}
