/**
 * 借贷：村库、国库和个人都能借钱，见 docs/TREASURY.md。
 * 账户只用 { kind, id } 指代，新添一种库（例如族库）在 Account、purseOf、headOf 里各加一支就行。
 */
import { RANKINGS, rankTier } from './rankings';
import type { Account, Lender, Loan, Person, Pledge } from '../types';
import { ADULT, MARRIAGE_AGE, present, type Sim } from '../sim';
import { formCouple, partnerOf, closeKin } from './family';
import { declareWar, warProblem } from './civics';
import { mint, move, sink, type Purse } from './treasury';

export const LOANS = {
  /** 每季利率（百分比）的底价。 */
  base: { daimyo: 5, merchant: 8, nation: 6, person: 7 },
  atWar: 2,
  perLoan: 2,
  defaulted: 4,
  /** 放贷方手头紧或这一路钱借得多了，再加。 */
  tight: 2,
  ample: 1,
  trusted: 1,
  discount: { favor: 2, marriage: 3, land: 3 },
  min: 2,
  /** 可借的数额。 */
  amounts: [10, 30, 60],
  /** 同一账户最多几笔。 */
  most: 2,
  /** 全世界最多几笔。 */
  cap: 32,
  /** 每季至少还本金的几分之一；连欠几季算赖账，几季后销账。 */
  term: 8,
  defaultAt: 4,
  writeOff: 12,
  /** 账户里还本之后至少留下的钱。 */
  reserve: 10,
  legitimacy: 300,
  renown: 40,
} as const;

export const loansOf = (sim: Sim): Loan[] => sim.w.loans ?? [];
const same = (a: Account, b: Account): boolean => a.kind === b.kind && a.id === b.id;
export const loansTo = (sim: Sim, account: Account): Loan[] => loansOf(sim).filter((loan) => same(loan.borrower, account));
const marked = (sim: Sim, account: Account): boolean => (sim.w.defaulters ?? []).includes(`${account.kind}:${account.id}`);

export function purseOf(sim: Sim, account: Account): Purse | null {
  if (account.kind === 'village') return sim.w.settlements.find((item) => item.id === account.id)?.stock ?? null;
  if (account.kind === 'nation') return sim.w.nations.find((item) => item.id === account.id)?.purse ?? null;
  const person = sim.w.people[Number(account.id)];
  return person !== undefined && person.died === null ? person : null;
}

/** 管这个账户的人：主事、某影或本人。 */
export function headOf(sim: Sim, account: Account): Person | null {
  if (account.kind === 'person') return sim.w.people[Number(account.id)] ?? null;
  const id = account.kind === 'village'
    ? sim.w.offices.find((item) => item.settlement === account.id)?.holder
    : sim.w.nations.find((item) => item.id === account.id)?.ruler;
  return id === null || id === undefined ? null : sim.person(id);
}

const nationIdOf = (sim: Sim, account: Account): string | undefined => (account.kind === 'nation' ? account.id
  : account.kind === 'village' ? sim.nationOf(account.id)?.id : sim.person(Number(account.id)).nation ?? undefined);

const lenderAccount = (lender: Lender): Account | null => (lender.kind === 'nation' || lender.kind === 'person' ? lender : null);

/** 放得出这笔钱的人。世界之外的大名和商人总在。 */
export function lenders(sim: Sim, borrower: Account, amount: number): Lender[] {
  const out: Lender[] = [{ kind: 'daimyo' }, { kind: 'merchant' }];
  const own = nationIdOf(sim, borrower);
  for (const nation of sim.w.nations) {
    if (nation.id === own || nation.purse.coins < amount + LOANS.reserve) continue;
    if (sim.w.wars.some((war) => (war.aggressor === own && war.defender === nation.id) || (war.defender === own && war.aggressor === nation.id))) continue;
    out.push({ kind: 'nation', id: nation.id });
  }
  const rich = sim.living.filter((person) => !sim.isPlayer(person) && present(person) && sim.age(person) >= ADULT && person.coins >= amount + LOANS.reserve
    && !same({ kind: 'person', id: String(person.id) }, borrower)).sort((a, b) => b.coins - a.coins || a.id - b.id).slice(0, 3);
  for (const person of rich) out.push({ kind: 'person', id: String(person.id) });
  return out;
}

/** 每季利率。 */
export function rateFor(sim: Sim, borrower: Account, lender: Lender, amount: number, pledge?: Pledge): number {
  let rate: number = LOANS.base[lender.kind];
  const nation = nationIdOf(sim, borrower);
  if (sim.w.wars.some((war) => war.aggressor === nation || war.defender === nation)) rate += LOANS.atWar;
  rate += LOANS.perLoan * loansTo(sim, borrower).length;
  if (marked(sim, borrower)) rate += LOANS.defaulted;
  const account = lenderAccount(lender);
  if (account === null) {
    if (loansOf(sim).filter((loan) => loan.lender.kind === lender.kind).length >= 3) rate += LOANS.tight;
  } else {
    const coins = purseOf(sim, account)?.coins ?? 0;
    if (amount * 2 > coins) rate += LOANS.tight;
    else if (amount * 4 <= coins) rate -= LOANS.ample;
  }
  const head = headOf(sim, borrower);
  if (lender.kind === 'person' && head !== null && sim.relation(Number(lender.id), head.id).trust > 3000) rate -= LOANS.trusted;
  if (pledge !== undefined) rate -= LOANS.discount[pledge];
  if (borrower.kind === 'person' && head !== null && rankTier(sim, head, ['wealth']) > 0) rate -= RANKINGS.loanCut;
  return Math.max(LOANS.min, rate);
}

/** 两家里可以结亲的一对：借方管账人的子女和放贷方的子女。 */
function match(sim: Sim, borrower: Account, lender: Lender): [Person, Person] | null {
  const account = lenderAccount(lender);
  const ours = headOf(sim, borrower);
  const theirs = account === null ? null : headOf(sim, account);
  if (ours === null || theirs === null) return null;
  const free = (parent: Person): Person[] => sim.living.filter((child) => child.parents.includes(parent.id) && !sim.isPlayer(child) && present(child)
    && sim.age(child) >= MARRIAGE_AGE && partnerOf(sim, child.id) === null);
  for (const a of free(ours)) for (const b of free(theirs)) if (a.id !== b.id && !closeKin(sim, a, b)) return [a, b];
  return null;
}

/** 可以押出去的地：本国国都以外、最小的那个镇子。 */
const collateral = (sim: Sim, borrower: Account): string | null => {
  if (borrower.kind !== 'nation') return null;
  const nation = sim.w.nations.find((item) => item.id === borrower.id)!;
  return nation.members.filter((id) => id !== nation.capital && !loansOf(sim).some((loan) => loan.land === id))
    .sort((a, b) => sim.settlement(a).population - sim.settlement(b).population || (a < b ? -1 : 1))[0] ?? null;
};

export function loanProblem(sim: Sim, borrower: Account, lender: Lender, amount: number, pledge?: Pledge): string | null {
  const most = borrower.kind === 'person' ? LOANS.amounts[1] : LOANS.amounts.at(-1)!;
  if (purseOf(sim, borrower) === null || !Number.isInteger(amount) || amount <= 0 || amount > most) return 'INVALID_VALUE';
  if (loansTo(sim, borrower).length >= LOANS.most || loansOf(sim).length >= LOANS.cap) return 'LOAN_LIMIT';
  const account = lenderAccount(lender);
  if (account !== null) {
    if (same(account, borrower)) return 'INVALID_VALUE';
    const purse = purseOf(sim, account);
    if (purse === null || purse.coins < amount) return 'LENDER_SHORT';
  }
  // 抵押只对拿得出手、收得回的债主有用。
  if (pledge === 'land' && (lender.kind !== 'nation' || collateral(sim, borrower) === null)) return 'PLEDGE_REFUSED';
  if (pledge === 'marriage' && match(sim, borrower, lender) === null) return 'PLEDGE_REFUSED';
  if (pledge === 'favor' && lender.kind !== 'person' && lender.kind !== 'nation') return 'PLEDGE_REFUSED';
  return null;
}

export function borrow(sim: Sim, borrower: Account, lender: Lender, amount: number, pledge?: Pledge): void {
  const rate = rateFor(sim, borrower, lender, amount, pledge);
  const purse = purseOf(sim, borrower)!;
  const account = lenderAccount(lender);
  const loan: Loan = { id: sim.nextId('l'), borrower, lender, principal: amount, owed: amount, rate, since: sim.w.month, missed: 0 };
  if (pledge !== undefined) loan.pledge = pledge;
  if (pledge === 'land') loan.land = collateral(sim, borrower)!;
  if (pledge === 'marriage') formCouple(sim, ...match(sim, borrower, lender)!);
  if (account === null) mint(sim, purse, amount);
  else move(purseOf(sim, account)!, purse, amount);
  (sim.w.loans ??= []).push(loan);
  const head = headOf(sim, borrower);
  sim.emit('loan_taken', head === null ? [] : [head.id], { ...names(sim, loan), amount, rate }, 2);
}

/** 事件里记下双方的名字，库没了以后编年史仍读得通。 */
function names(sim: Sim, loan: Loan): { borrower: string; lender: string } {
  const name = (account: Account): string => account.kind === 'village' ? `${sim.settlement(account.id).name}村库`
    : account.kind === 'nation' ? `${sim.w.nations.find((item) => item.id === account.id)?.name ?? '故国'}国库` : sim.person(Number(account.id)).name;
  const lender = loan.lender.kind === 'daimyo' ? '大名' : loan.lender.kind === 'merchant' ? '商人' : name(loan.lender as Account);
  return { borrower: name(loan.borrower), lender };
}

/** 还钱给债主；世界之外的和已经不在的债主，钱花出世界。 */
function payTo(sim: Sim, loan: Loan, from: Purse, amount: number): number {
  const account = lenderAccount(loan.lender);
  const to = account === null ? null : purseOf(sim, account);
  return to === null ? sink(sim, from, amount) : move(from, to, amount);
}

function close(sim: Sim, loan: Loan, type: 'loan_repaid' | 'loan_written_off'): void {
  sim.w.loans = loansOf(sim).filter((item) => item !== loan);
  const head = headOf(sim, loan.borrower);
  sim.emit(type, head === null ? [] : [head.id], names(sim, loan), 2);
}

export function repayProblem(sim: Sim, id: string, amount: number): string | null {
  const loan = loansOf(sim).find((item) => item.id === id);
  if (loan === undefined || !Number.isInteger(amount) || amount <= 0 || amount > loan.owed) return 'INVALID_VALUE';
  return (purseOf(sim, loan.borrower)?.coins ?? 0) >= amount ? null : 'INSUFFICIENT_COINS';
}

export function repay(sim: Sim, id: string, amount: number): void {
  const loan = loansOf(sim).find((item) => item.id === id)!;
  loan.owed -= payTo(sim, loan, purseOf(sim, loan.borrower)!, amount);
  if (loan.owed <= 0) close(sim, loan, 'loan_repaid');
}

/** 人死账不烂：分遗产之前先拿现钱还债，不够的债主认赔。 */
export function settleEstate(sim: Sim, person: Person): void {
  const account: Account = { kind: 'person', id: String(person.id) };
  for (const loan of loansTo(sim, account)) {
    loan.owed -= payTo(sim, loan, person, loan.owed);
    close(sim, loan, loan.owed <= 0 ? 'loan_repaid' : 'loan_written_off');
  }
}

/** 赖账的后果只发生一次。 */
function defaulted(sim: Sim, loan: Loan): void {
  const key = `${loan.borrower.kind}:${loan.borrower.id}`;
  sim.w.defaulters = [...new Set([...(sim.w.defaulters ?? []), key])].slice(-32);
  const head = headOf(sim, loan.borrower);
  sim.emit('loan_defaulted', head === null ? [] : [head.id], names(sim, loan), 3);
  const nation = sim.w.nations.find((item) => item.id === nationIdOf(sim, loan.borrower));
  if (nation !== undefined && loan.borrower.kind !== 'person') nation.legitimacy = Math.max(0, nation.legitimacy - LOANS.legitimacy);
  if (head !== null) sim.fame(head, -LOANS.renown);
  if (loan.lender.kind === 'person' && head !== null) sim.relate(Number(loan.lender.id), head.id, { trust: -3000 });
  const { lender } = loan;
  const creditor = lender.kind === 'nation' ? sim.w.nations.find((item) => item.id === lender.id) : undefined;
  if (creditor === undefined || nation === undefined) return;
  if (loan.land !== undefined && nation.members.includes(loan.land) && nation.capital !== loan.land) {
    nation.members = nation.members.filter((id) => id !== loan.land);
    creditor.members.push(loan.land);
    sim.emit('settlement_taken', [], { settlement: loan.land, from: nation.name, to: creditor.name }, 3);
    close(sim, loan, 'loan_written_off');
    return;
  }
  const ruler = creditor.ruler === null ? null : sim.person(creditor.ruler);
  if (ruler !== null && !sim.isPlayer(ruler) && ruler.temper.ambition >= 6000 && warProblem(sim, creditor, nation) === null) declareWar(sim, creditor, nation);
}

/** 旁人管的库缺钱时自己找最便宜的债主；受控角色管的账自己拿主意。 */
export function cover(sim: Sim, account: Account, shortfall: number): boolean {
  const head = headOf(sim, account);
  if ((head !== null && sim.isPlayer(head)) || loansTo(sim, account).some((loan) => loan.missed > 0)) return false;
  const amount = LOANS.amounts.find((item) => item >= shortfall * 4) ?? LOANS.amounts.at(-1)!;
  const best = lenders(sim, account, amount).filter((lender) => loanProblem(sim, account, lender, amount) === null)
    .map((lender) => ({ lender, rate: rateFor(sim, account, lender, amount) }))
    .sort((a, b) => a.rate - b.rate)[0];
  if (best === undefined) return false;
  borrow(sim, account, best.lender, amount);
  return true;
}

/** 每季付息还本。 */
export function loansMonth(sim: Sim): void {
  if (sim.w.month % 3 !== 0) return;
  for (const loan of [...loansOf(sim)]) {
    const purse = purseOf(sim, loan.borrower);
    if (purse === null) {
      // 借钱的人死了或国家没了，这笔账收不回来。
      close(sim, loan, 'loan_written_off');
      continue;
    }
    const interest = Math.ceil((loan.owed * loan.rate) / 100);
    loan.owed += interest;
    const spare = Math.max(0, purse.coins - LOANS.reserve);
    // 赖过账的，库里有多少扣多少。
    const want = loan.missed >= LOANS.defaultAt ? Math.floor(purse.coins / 2) : Math.max(interest, Math.min(spare, interest + Math.ceil(loan.principal / LOANS.term)));
    const paid = payTo(sim, loan, purse, Math.min(want, loan.owed));
    loan.owed -= paid;
    if (loan.owed <= 0) {
      close(sim, loan, 'loan_repaid');
      continue;
    }
    if (paid >= interest) {
      if (loan.missed < LOANS.defaultAt) loan.missed = 0;
      continue;
    }
    loan.missed += 1;
    if (loan.missed === LOANS.defaultAt) defaulted(sim, loan);
    // 欠到本金两倍以上或拖得太久，债主只好认赔。
    if (loansOf(sim).includes(loan) && (loan.missed >= LOANS.writeOff || loan.owed > loan.principal * 3)) close(sim, loan, 'loan_written_off');
  }
}
