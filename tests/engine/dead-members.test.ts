import { describe, expect, it } from 'vitest';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { resolveDeaths } from '../../src/engine/systems/death';
import { codeOf, content, must, newWorld, player, run } from './helpers';

/** 月中身故的人，当场就从名单上除去，不等到下个月。 */
describe('身故者离开名单', () => {
  it('下一条命令之后，暗部、根与地下组织里都没有身故者', () => {
    const world = run(newWorld('dead-members'), 1);
    const me = player(world);
    const nation = world.nations.find((item) => item.id === me.nation)!;
    nation.ruler = me.id;
    const [dead, ...mates] = world.people.filter((person) => person.died === null && person.id !== me.id && person.nation === nation.id && world.month - person.born >= 240).slice(0, 3);
    world.anbu = { members: [{ person: dead.id, nation: nation.id, since: world.month, exposure: 0, refusals: [] }], exposed: [], captains: { [nation.id]: dead.id } };
    world.roots = [{ nation: nation.id, leader: mates[0].id, aim: 'guard', members: [mates[0].id, dead.id], since: world.month, exposure: 0 }];
    world.underground!.gangs = [{ id: 90, name: '赤蝎组', leader: dead.id, members: [dead.id, ...mates.map((item) => item.id)], base: dead.loc, founded: world.month, coins: 0 }];
    resolveDeaths(new Sim(world, content), [{ person: dead, cause: 'illness' }]);

    const after = must(world, { type: 'anbuDirect', on: true });
    expect(after.anbu!.members).toEqual([]);
    expect(after.anbu!.captains).toEqual({});
    expect(after.roots!.flatMap((root) => root.members)).not.toContain(dead.id);
    expect(after.underground!.gangs.flatMap((gang) => [gang.leader, ...gang.members])).not.toContain(dead.id);
    expect(codeOf(after, { type: 'anbuCaptain', person: dead.id })).toBe('ANBU_NOT_MEMBER');
    expect(problems(after, content)).toEqual([]);
  });
});
