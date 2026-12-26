import type { ClanState, Permission, Person } from '../types';
import { ADULT, present, type Sim } from '../sim';
import { BRANCH, branchMonth, branchOf, hasSay, mainHeir, propose, rivals, takeOver } from './branch';

/** 在世、成年、未担任办公室。 */
const eligible = (sim: Sim, person: Person): boolean =>
  person.died === null && person.captive === null && sim.age(person) >= ADULT && !sim.w.offices.some((office) => office.holder === person.id);

/** 宗家继承人优先；支系家督名声高出一截就入主宗家。受控角色当家督时先问本人。 */
function clanSuccession(sim: Sim, clan: ClanState): void {
  const { w } = sim;
  if (clan.leader !== null) {
    clan.vacant = 0;
    return;
  }
  const last = [...w.people].filter((person) => person.clan === clan.id && person.died === w.month).at(-1);
  const heir = mainHeir(sim, clan.id, last?.id ?? null);
  // 位子刚空出来时，名声够的支系家督可以入主。
  const offered = clan.vacant === 0 ? rivals(sim, clan.id, heir) : [];
  const [top] = offered;
  if (top !== undefined) {
    const me = heir === undefined || sim.isPlayer(top.head) ? null : hasSay(sim, clan.id);
    if (sim.isPlayer(top.head)) {
      top.branch.claim = w.month + BRANCH.claimMonths;
      sim.emit('branch_offer', [top.head.id], { name: top.branch.name, clan: clan.id }, 3);
    } else if (me !== null) {
      // 受控角色能说上话：宗家继承人先代行族长，等族议见分晓。
      propose(sim, me, 'claim', clan.id, top.head.id, top.branch.id);
    } else {
      takeOver(sim, top.branch);
      return;
    }
  }
  let leader = heir;
  if (leader === undefined) {
    // 宗家没有成年人了，从支系里找，受控角色当家督的那一支除外。
    leader = sim.living.filter((person) => person.clan === clan.id && sim.age(person) >= ADULT && !(sim.isPlayer(person) && branchOf(sim, person)?.head === person.id))
      .sort((a, b) => Number(branchOf(sim, b)?.head === b.id) - Number(branchOf(sim, a)?.head === a.id) || a.born - b.born || a.id - b.id)[0];
    if (leader !== undefined) {
      const branch = branchOf(sim, leader);
      if (branch?.head === leader.id) {
        takeOver(sim, branch);
        return;
      }
      leader.branch = null;
    }
  }
  if (leader === undefined) {
    clan.vacant += 1;
    return;
  }
  clan.leader = leader.id;
  clan.vacant = 0;
  sim.emit('clan_leader', [leader.id], { clan: clan.id }, 2);
}

export function politicsMonth(sim: Sim): void {
  const { w } = sim;
  w.delegations = w.delegations.filter((item) => item.until >= w.month && w.offices.some((office) => office.settlement === item.settlement && office.holder === item.from));
  branchMonth(sim);
  // 家族首领：见 clanSuccession。
  for (const clan of w.clans) clanSuccession(sim, clan);
  // 办公室：先看统治家族，再看本地成年人，按行政、资历与名声选人。
  for (const office of w.offices) {
    if (office.holder !== null) continue;
    const settlement = sim.settlement(office.settlement);
    const clan = sim.nationOf(settlement.id)?.clan ?? null;
    const local = sim.living.filter((person) => eligible(sim, person) && present(person) && person.loc === settlement.province);
    const pool = local.length > 0 ? local : sim.living.filter((person) => eligible(sim, person) && present(person) && person.clan === clan);
    const score = (person: Person): number => person.skills.administration * 2 + (person.careers.some((item) => item.career === 'administrator') ? 500 : 0)
      + (person.clan === clan ? 100 : 0) + Math.min(400, Math.floor(sim.age(person) / 2)) + Math.floor(person.temper.ambition / 20) + Math.trunc(person.renown / 2);
    const [next, loser] = [...pool].sort((a, b) => score(b) - score(a) || a.id - b.id);
    if (next === undefined) continue;
    // 落选的有心人会记恨。
    if (loser !== undefined && loser.temper.ambition >= 5500) sim.relate(loser.id, next.id, { rivalry: 2500, trust: -500 });
    office.holder = next.id;
    sim.emit('office_filled', [next.id], { settlement: settlement.id }, 2);
  }
}

export function delegate(sim: Sim, from: Person, to: Person, settlement: string, permissions: Permission[], months: number): void {
  sim.w.delegations.push({ id: sim.nextId('d'), settlement, from: from.id, to: to.id, permissions: [...permissions].sort(), until: sim.w.month + months });
  sim.emit('delegated', [from.id, to.id], { settlement, permissions: [...permissions].sort() });
}
