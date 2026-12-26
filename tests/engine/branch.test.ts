import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { problems } from '../../src/engine/invariants';
import { heirsOf, resolveDeaths } from '../../src/engine/systems/death';
import { politicsMonth } from '../../src/engine/systems/politics';
import { BRANCH, followers, foundProblem, mainHeir } from '../../src/engine/systems/branch';
import { ENGINE_VERSION, type Branch, type World } from '../../src/engine/types';
import { upgrade } from '../../src/store/upgrade';
import { worldSchema } from '../../src/store/schema';
import { codeOf, content, idleAll, must, newWorld, player, run } from './helpers';

const sim = (world: World): Sim => new Sim(world, content);
const sound = (world: World): void => {
  expect(problems(world, content)).toEqual([]);
  expect(worldSchema.safeParse(world).success).toBe(true);
};
const mine = (world: World): Branch => world.branches.find((item) => item.id === player(world).branch)!;
const clanOf = (world: World): World['clans'][number] => world.clans.find((item) => item.id === player(world).clan)!;
/** 当月的政务。 */
const govern = (world: World): Sim => {
  const next = sim(world);
  politicsMonth(next);
  return next;
};
const die = (world: World, id: number): void => resolveDeaths(sim(world), [{ person: world.people[id], cause: 'age' }]);

/** 一个能分家的受控角色，已经站在镇子上、带够钱。 */
function ready(): World {
  for (let seed = 0; seed < 60; seed += 1) {
    const world = newWorld(`branch-${seed}`);
    const person = world.people.find((item) => item.died === null && item.clan !== null && foundProblem(sim(world), { ...item, coins: 100 }) === null);
    if (person === undefined) continue;
    const chosen = must(world, { type: 'selectStart', person: person.id });
    idleAll(chosen);
    // 钱从本地的存量里取，总数不变。
    const town = sim(chosen).mainSettlement(player(chosen).loc)!;
    const give = BRANCH.cost - player(chosen).coins;
    if (give > 0) {
      if (town.stock.coins < give) continue;
      town.stock.coins -= give;
      player(chosen).coins += give;
    }
    return chosen;
  }
  throw new Error('找不到合适的种子');
}
const founded = (): World => must(ready(), { type: 'foundBranch' });

describe('分家', () => {
  it('分出去的人跟着走，钱付给本地，宗家继承与支系无涉', () => {
    const before = ready();
    const coins = player(before).coins;
    const followed = followers(sim(before), player(before)).map((item) => item.id);
    const world = must(before, { type: 'foundBranch' });
    const branch = mine(world);
    expect(branch.head).toBe(world.player.id);
    expect(player(world).coins).toBe(coins - BRANCH.cost);
    expect(world.people.filter((item) => item.branch === branch.id).map((item) => item.id)).toEqual(followed);
    expect(followed.length).toBeGreaterThanOrEqual(BRANCH.playerFollowers);
    expect(followed).not.toContain(clanOf(world).leader);
    expect(mainHeir(sim(world), branch.clan, clanOf(world).leader)!.branch).toBeNull();
    expect(codeOf(world, { type: 'foundBranch' })).toBe('BRANCH_ALREADY');
    sound(world);
  });

  it('每族两支，受控角色也不能超；全世界的名额不拦受控角色', () => {
    const world = ready();
    const clan = player(world).clan!;
    const stub = (id: string, of: string): Branch => ({ id, clan: of, name: id, founder: 0, head: 0, seat: world.settlements[0].id, founded: 0, marks: [], claim: null });
    world.branches = world.clans.filter((item) => item.id !== clan).flatMap((item) => [stub(`x-${item.id}`, item.id), stub(`y-${item.id}`, item.id)]);
    expect(world.branches.length).toBeGreaterThanOrEqual(BRANCH.npcWorld);
    expect(codeOf(world, { type: 'foundBranch' })).toBeNull();
    world.branches.push(stub('a', clan), stub('b', clan));
    expect(codeOf(world, { type: 'foundBranch' })).toBe('BRANCH_CLAN_FULL');
  });

  it('支系里生的孩子、家督的继承、没有成年人时归宗', () => {
    const world = founded();
    const branch = mine(world);
    const head = world.player.id!;
    const next = heirsOf(sim(world), head).find((item) => item.branch === branch.id && sim(world).age(item) >= 192);
    die(world, head);
    govern(world);
    const left = world.branches.find((item) => item.id === branch.id);
    if (next !== undefined) expect(left!.head).toBe(next.id);
    for (const person of world.people) if (person.branch === branch.id && sim(world).age(person) >= 192) die(world, person.id);
    govern(world);
    expect(world.branches).toEqual([]);
    expect(world.people.every((item) => item.branch === null)).toBe(true);
    sound(world);
  });

  it('指定的继承人先接家督之位', () => {
    const world = founded();
    const branch = mine(world);
    const me = player(world);
    me.born = world.month - 600;
    const heirs = heirsOf(sim(world), me.id);
    // 挑一个默认顺序排在后面的。
    const heir = heirs.filter((item) => item.clan === branch.clan && item.id !== clanOf(world).leader).at(-1)!;
    heir.branch = null;
    const named = must(world, { type: 'setHeir', heir: heir.id });
    die(named, me.id);
    govern(named);
    expect(named.player.id).toBe(heir.id);
    expect(named.branches[0].head).toBe(heir.id);
    expect(named.people[heir.id].branch).toBe(branch.id);
    sound(named);
  });

  it('归宗后人回宗家，名声、钱、恩怨与人际都留着', () => {
    const world = founded();
    const me = player(world);
    me.renown = 70;
    const leader = clanOf(world).leader!;
    const relation = sim(world).relation(leader, me.id);
    const coins = me.coins;
    const after = must(world, { type: 'dissolveBranch' });
    expect(after.branches).toEqual([]);
    expect(after.people.every((item) => item.branch === null)).toBe(true);
    expect([player(after).renown, player(after).coins]).toEqual([70, coins]);
    expect(sim(after).relation(leader, me.id)).toEqual(relation);
    sound(after);
  });

  it('受控角色当家督时先问：可以入主，也可以推辞', () => {
    const offered = (): World => {
      const world = founded();
      player(world).renown = 500;
      die(world, clanOf(world).leader!);
      govern(world);
      expect(mine(world).claim).toBe(world.month + BRANCH.claimMonths);
      expect(clanOf(world).leader).not.toBeNull();
      expect(clanOf(world).leader).not.toBe(world.player.id);
      sound(world);
      return world;
    };
    const no = must(offered(), { type: 'claimClan', accept: false });
    expect(mine(no).claim).toBeNull();
    expect(codeOf(no, { type: 'claimClan', accept: true })).toBe('BRANCH_NO_CLAIM');
    const yes = must(offered(), { type: 'claimClan', accept: true });
    expect(clanOf(yes).leader).toBe(yes.player.id);
    expect(yes.branches).toEqual([]);
    expect(player(yes).renown).toBe(500);
    sound(yes);
  });

  it('旁人当家督时名声够高就直接入主，不够则由宗家继承', () => {
    for (const [renown, taken] of [[500, true], [0, false]] as const) {
      const world = founded();
      const head = mine(world).head;
      world.player.id = null;
      world.people[head].renown = renown;
      const clan = world.clans.find((item) => item.id === world.people[head].clan)!;
      for (const person of world.people) if (person.branch === null) person.renown = 0;
      die(world, clan.leader!);
      govern(world);
      expect(clan.leader === head).toBe(taken);
      expect(world.branches.length).toBe(taken ? 0 : 1);
      sound(world);
    }
  });

  it('长跑不超上限、结果确定，旧存档补上空白', () => {
    const [a, b] = [run(newWorld('branch-long'), 600), run(newWorld('branch-long'), 600)];
    expect(a).toEqual(b);
    sound(a);
    const old = structuredClone(newWorld('branch-old')) as unknown as Record<string, unknown> & { people: Record<string, unknown>[] };
    old.engine = '1.16.0';
    delete old.branches;
    for (const person of old.people) delete person.branch;
    const up = upgrade(old as unknown as World);
    expect(up.engine).toBe(ENGINE_VERSION);
    expect(up.branches).toEqual([]);
    sound(up);
  });
});
