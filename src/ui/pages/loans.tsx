import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { headOf, lenders, loanProblem, LOANS, loansOf, purseOf, rateFor } from '../../engine/systems/loans';
import type { Sim } from '../../engine/sim';
import { PLEDGES, type Account, type Lender, type Person, type Pledge } from '../../engine/types';
import { Do, Section, Select, useWorld } from '../parts';

const PLEDGE_NAME: Record<Pledge, string> = { favor: '欠个人情', marriage: '两家联姻', land: '押一处地' };
const key = (account: Account | Lender): string => `${account.kind}:${'id' in account ? account.id : ''}`;

/** 账户与债主的叫法。 */
function useLabel(sim: Sim): (account: Account | Lender) => string {
  const { world, names } = useWorld();
  return (account) => {
    if (account.kind === 'daimyo') return '大名';
    if (account.kind === 'merchant') return '商人';
    if (!('id' in account)) return '';
    if (account.kind === 'clan') return `${sim.c.get('clans', account.id).name}族库`;
    if (account.kind === 'village') return `${names.settlement(account.id)}村库`;
    if (account.kind === 'nation') return `${world.nations.find((item) => item.id === account.id)?.name ?? '故国'}国库`;
    return sim.person(Number(account.id)).id === world.player.id ? '你自己' : names.person(Number(account.id));
  };
}

/** 借钱、还钱和放贷。 */
export function Loans({ sim, me }: { sim: Sim; me: Person }): JSX.Element {
  const { world } = useWorld();
  const label = useLabel(sim);
  const self: Account = { kind: 'person', id: String(me.id) };
  const home = sim.mainSettlement(me.loc);
  const managed: Account[] = [
    ...world.nations.filter((item) => item.ruler === me.id).map((item): Account => ({ kind: 'nation', id: item.id })),
    ...world.offices.filter((item) => item.holder === me.id).map((item): Account => ({ kind: 'village', id: item.settlement })),
    ...world.clans.filter((item) => item.leader === me.id).map((item): Account => ({ kind: 'clan', id: item.id })),
    self,
  ];
  // 放贷只能放给自己眼前的库：所在的村子和自己的国家。
  const near: Account[] = [
    ...(home === undefined ? [] : [{ kind: 'village', id: home.id } as const]),
    ...(me.nation === null ? [] : [{ kind: 'nation', id: me.nation } as const]),
  ].filter((account) => headOf(sim, account)?.id !== me.id);
  const [from, setFrom] = useState(key(managed[0]));
  const [amount, setAmount] = useState(String(LOANS.amounts[0]));
  const [pledge, setPledge] = useState('');
  const account = managed.find((item) => key(item) === from) ?? managed[0];
  const sum = Number(amount);
  const chosen = pledge === '' ? undefined : pledge as Pledge;
  const offers = lenders(sim, account, sum).filter((lender) => loanProblem(sim, account, lender, sum, chosen) === null);
  const shown = loansOf(sim).filter((loan) => managed.some((item) => key(item) === key(loan.borrower)) || key(loan.lender) === key(self) || (loan.lender.kind === 'clan' && managed.some((item) => item.kind === 'clan' && item.id === (loan.lender as Account).id)));
  return (
    <Section title="借贷" id="loans">
      {shown.length === 0 ? <p class="muted">眼下没有要你过问的账。</p> : (
        <ul class="rows">{shown.map((loan) => (
          <li key={loan.id}>
            <span>{label(loan.borrower)}欠{label(loan.lender)} {loan.owed} 钱<small>每季利息 {loan.rate}%{loan.pledge !== undefined && `，${PLEDGE_NAME[loan.pledge]}`}{loan.missed > 0 && `，已欠息 ${loan.missed} 季`}</small></span>
            {headOf(sim, loan.borrower)?.id === me.id && <span class="actions">
              {(purseOf(sim, loan.borrower)?.coins ?? 0) >= loan.owed
                ? <Do command={{ type: 'repay', loan: loan.id, amount: loan.owed }}>还清</Do>
                : (purseOf(sim, loan.borrower)?.coins ?? 0) > 0 && <Do command={{ type: 'repay', loan: loan.id, amount: purseOf(sim, loan.borrower)!.coins }}>能还多少还多少</Do>}
            </span>}
          </li>
        ))}</ul>
      )}
      <Select label="以谁的名义借" value={key(account)} options={managed.map((item) => [key(item), label(item)] as const)} onChange={setFrom} hint={`账上 ${purseOf(sim, account)?.coins ?? 0} 钱`} />
      <Select label="借多少" value={amount} options={LOANS.amounts.filter((item) => account.kind !== 'person' || item <= LOANS.amounts[1]).map((item) => [String(item), `${item} 钱`] as const)} onChange={setAmount} />
      <Select label="拿什么换低息" value={pledge} options={[['', '不押东西'] as const, ...PLEDGES.map((item) => [item, PLEDGE_NAME[item]] as const)]} onChange={setPledge} />
      {offers.length === 0 ? <p class="muted">没有人肯照这个条件借。</p> : (
        <div class="actions">{offers.map((lender) => {
          const rate = rateFor(sim, account, lender, sum, chosen);
          return <Do key={key(lender)} command={{ type: 'borrow', account, lender, amount: sum, ...(chosen === undefined ? {} : { pledge: chosen }) }} confirm={`向${label(lender)}借 ${sum} 钱，每季利息 ${rate}%？连着四季付不出利息就算赖账。`}>{label(lender)}，{rate}%</Do>;
        })}</div>
      )}
      {near.length > 0 && <div class="actions">
        <span>放贷</span>
        {near.filter((item) => loanProblem(sim, item, { kind: 'person', id: String(me.id) }, LOANS.amounts[0]) === null && me.coins >= LOANS.amounts[0]).map((item) => (
          <Do key={key(item)} command={{ type: 'lend', account: item, amount: LOANS.amounts[0] }} confirm={`借给${label(item)} ${LOANS.amounts[0]} 钱，每季收息 ${rateFor(sim, item, { kind: 'person', id: String(me.id) }, LOANS.amounts[0])}%？对方赖账就拿不回来。`}>借给{label(item)} {LOANS.amounts[0]} 钱</Do>
        ))}
        {me.coins < LOANS.amounts[0] && <span class="muted">手上要有 {LOANS.amounts[0]} 钱</span>}
      </div>}
    </Section>
  );
}
