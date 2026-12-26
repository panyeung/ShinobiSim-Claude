import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { problems } from '../../src/engine/invariants';
import { resolveDeaths } from '../../src/engine/systems/death';
import { civicsMonth } from '../../src/engine/systems/civics';
import { KAGE, kageStanding, kageTitle } from '../../src/engine/systems/kage';
import { ENGINE_VERSION, type Person, type World } from '../../src/engine/types';
import { upgrade } from '../../src/store/upgrade';
import { worldSchema } from '../../src/store/schema';
import { content, newWorld, run } from './helpers';

/** 第一个国家，它的族长国主，和一个住在国内、与族长家没有关系的普通成年人。 */
function court(): { world: World; nationId: string; lord: Person; commoner: Person } {
  const world = newWorld('kage');
  const sim = new Sim(world, content);
  const nation = world.nations[0];
  const provinces = nation.members.map((id) => sim.settlement(id).province);
  const lord = world.people[nation.ruler!];
  const commoner = world.people.find((person) => person.died === null && person.id !== lord.id && provinces.includes(person.loc) && sim.age(person) >= 300 && !world.clans.some((clan) => clan.leader === person.id))!;
  commoner.bloodline = null;
  commoner.parents = [];
  commoner.clan = null;
  return { world, nationId: nation.id, lord, commoner };
}
/** 把国内其他人的名声清零，免得别人抢先够格。 */
const quiet = (world: World): void => {
  for (const person of world.people) person.renown = 0;
};
const distinguish = (person: Person, renown: number, taijutsu: number = KAGE.skill): void => {
  person.renown = renown;
  person.skills.taijutsu = taijutsu;
};
/** 国主去世，族长由别人接任，然后到推举的那个月。 */
function succeed(world: World, nationId: string, lord: Person, heir?: Person): number | null {
  const sim = new Sim(world, content);
  resolveDeaths(sim, [{ person: lord, cause: 'age' }]);
  const nation = world.nations.find((item) => item.id === nationId)!;
  if (heir !== undefined) world.clans.find((clan) => clan.id === nation.clan)!.leader = heir.id;
  world.institutions.length = 0;
  civicsMonth(sim);
  return nation.ruler;
}
const heirOf = (world: World, lord: Person, not: Person): Person =>
  world.people.find((person) => person.died === null && person.clan === lord.clan && person.id !== lord.id && person.id !== not.id && person.born < world.month - 240 && !world.clans.some((clan) => clan.leader === person.id))!;

describe('某影的推举', () => {
  it('称号取国都名的前两个字', () => {
    const { world } = court();
    const nation = world.nations[0];
    expect(kageTitle(new Sim(world, content), nation)).toBe(`${world.settlements.find((item) => item.id === nation.capital)!.name.slice(0, 2)}影`);
  });

  it('够格的普通人名声和本领足够高，胜过平平的族长', () => {
    const { world, nationId, lord, commoner } = court();
    quiet(world);
    const heir = heirOf(world, lord, commoner);
    distinguish(commoner, KAGE.heirBonus + 50, 4000);
    heir.skills.taijutsu = 0;
    expect(succeed(world, nationId, lord, heir)).toBe(commoner.id);
    expect(problems(world, content)).toEqual([]);
  });

  it('名声与本领相同时族长胜出', () => {
    const { world, nationId, lord, commoner } = court();
    world.nations[0].customs.succession = 'plain';
    quiet(world);
    const heir = heirOf(world, lord, commoner);
    heir.bloodline = null;
    heir.skills = { ...commoner.skills };
    distinguish(commoner, 200);
    distinguish(heir, 200);
    expect(succeed(world, nationId, lord, heir)).toBe(heir.id);
  });

  it('没有人够格时仍由掌国家族的族长接任', () => {
    const { world, nationId, lord, commoner } = court();
    quiet(world);
    const heir = heirOf(world, lord, commoner);
    distinguish(commoner, KAGE.renown - 1, 9000);
    expect(succeed(world, nationId, lord, heir)).toBe(heir.id);
  });

  it('在任到死，不因族长另有其人或名声更高者出现而换人', () => {
    const { world, nationId, lord, commoner } = court();
    quiet(world);
    distinguish(commoner, 900);
    world.institutions.length = 0;
    civicsMonth(new Sim(world, content));
    expect(world.nations.find((item) => item.id === nationId)!.ruler).toBe(lord.id);
  });

  it('被俘或不住在本国的人不能被推举', () => {
    const { world, nationId, lord, commoner } = court();
    quiet(world);
    distinguish(commoner, 900);
    commoner.captive = { by: lord.id === 0 ? 1 : 0, since: world.month };
    const sim = new Sim(world, content);
    expect(kageStanding(sim, world.nations.find((item) => item.id === nationId)!, commoner).eligible).toBe(false);
  });

  it('普通人当上以后长程运行仍然自洽，存档能通过格式检查', () => {
    const { world, nationId, lord, commoner } = court();
    quiet(world);
    distinguish(commoner, 900, 5000);
    succeed(world, nationId, lord);
    run(world, 120);
    expect(problems(world, content)).toEqual([]);
    expect(worldSchema.safeParse(world).success).toBe(true);
  });

  it('1.15.0 的存档升级后身后事和现任国主都保留', () => {
    const world = newWorld('kage-old');
    world.player.heir = world.player.id;
    const old = { ...structuredClone(world), engine: '1.15.0' } as World;
    expect(upgrade(old)).toEqual({ ...world, engine: ENGINE_VERSION });
  });
});
