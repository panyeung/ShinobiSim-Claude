import { describe, expect, it } from 'vitest';
import { check, execute } from '../../src/engine/commands';
import { problems } from '../../src/engine/invariants';
import { ADULT, Sim } from '../../src/engine/sim';
import { LIMITS } from '../../src/engine/systems/civics';
import { KAGE } from '../../src/engine/systems/kage';
import { challengeScore, reigningScore, RISE, villageFunding } from '../../src/engine/systems/rise';
import { ENGINE_VERSION, type Nation, type Person, type World } from '../../src/engine/types';
import { worldSchema } from '../../src/store/schema';
import { upgrade } from '../../src/store/upgrade';
import { content, newWorld } from './helpers';

/** 一个至少有两处定居点的国家、其中一处非国都，和当地一个与国主异族、没有职务的成年人（受控角色，当上那里的主事）。 */
function town(): { world: World; nation: Nation; settlement: string; me: Person } {
  const world = newWorld('rise');
  const sim = new Sim(world, content);
  for (const nation of world.nations) {
    for (const settlement of nation.members.filter((id) => id !== nation.capital)) {
      const { province } = sim.settlement(settlement);
      const me = sim.living.find((person) => person.loc === province && sim.age(person) >= ADULT && person.clan !== null && person.clan !== nation.clan
        && !world.offices.some((item) => item.holder === person.id) && !world.nations.some((item) => item.ruler === person.id));
      if (me === undefined) continue;
      world.player.id = me.id;
      me.ninja = 3;
      world.offices.find((item) => item.settlement === settlement)!.holder = me.id;
      return { world, nation, settlement, me };
    }
  }
  throw new Error('没有合适的开局');
}

/** 让同省的人都信得过受控角色。 */
function backed(world: World, me: Person): void {
  const sim = new Sim(world, content);
  for (const other of world.people) sim.relate(other.id, me.id, { trust: 20000, affection: 20000 });
}

describe('争某影', () => {
  it('没当主事、不够格、现任在位时各说各的原因', () => {
    const { world, nation, me } = town();
    const command = { type: 'seekKage', nation: nation.id } as const;
    me.renown = KAGE.renown - 1;
    expect(check(world, content, command)).toBe('KAGE_NOT_ELIGIBLE');
    for (const office of world.offices) if (office.holder === me.id) office.holder = null;
    expect(check(world, content, command)).toBe('KAGE_NO_OFFICE');
    nation.ruler = null;
    expect(check(world, content, command)).toBe('KAGE_VACANT');
  });

  it('评分高过现任就即位，合法性下降，旧某影记恨', () => {
    const { world, nation, me } = town();
    me.renown = 100_000;
    me.skills.administration = KAGE.skill;
    const old = nation.ruler!;
    nation.legitimacy = 8000;
    const outcome = execute(world, content, { type: 'seekKage', nation: nation.id });
    if (!outcome.ok) throw new Error(outcome.code);
    const after = outcome.world.nations.find((item) => item.id === nation.id)!;
    expect(after.ruler).toBe(me.id);
    expect(after.legitimacy).toBeLessThan(8000);
    expect(outcome.events.map((event) => event.type)).toContain('kage_taken');
    expect(new Sim(outcome.world, content).relation(old, me.id).rivalry).toBeGreaterThan(0);
    expect(outcome.world.people[old].died).toBeNull();
    expect(problems(outcome.world, content)).toEqual([]);
    worldSchema.parse(outcome.world);
  });

  it('不够分就落败，十二个月内不能再试', () => {
    const { world, nation, me } = town();
    me.renown = KAGE.renown;
    me.skills.administration = KAGE.skill;
    world.people[nation.ruler!].renown = 100_000;
    const sim = new Sim(world, content);
    expect(challengeScore(sim, nation, me)).toBeLessThanOrEqual(reigningScore(sim, nation));
    const outcome = execute(world, content, { type: 'seekKage', nation: nation.id });
    if (!outcome.ok) throw new Error(outcome.code);
    expect(outcome.world.nations.find((item) => item.id === nation.id)!.ruler).toBe(nation.ruler);
    expect(check(outcome.world, content, { type: 'seekKage', nation: nation.id })).toBe('OFFICE_COOLDOWN');
  });
});

describe('自立', () => {
  /** 原国补到三处定居点，好让分出一处后还剩两处。 */
  function ready(): ReturnType<typeof town> {
    const made = town();
    const { world, nation, me } = made;
    const spare = world.nations.find((item) => item !== nation && item.members.length > 1)!;
    while (nation.members.length < RISE.remain + 1) nation.members.push(spare.members.splice(spare.members.findIndex((id) => id !== spare.capital), 1)[0]);
    nation.legitimacy = RISE.legitimacy - 1;
    me.renown = RISE.renown;
    backed(world, me);
    return made;
  }

  it('缺什么说什么', () => {
    const { world, nation, settlement, me } = ready();
    const command = { type: 'declareIndependence', settlement } as const;
    expect(check(world, content, command)).toBeNull();
    nation.legitimacy = RISE.legitimacy;
    expect(check(world, content, command)).toBe('SPLIT_LEGITIMACY');
    nation.legitimacy -= 1;
    me.renown -= 1;
    expect(check(world, content, command)).toBe('OFFICE_RENOWN');
    me.renown += 1;
    expect(check(world, content, { type: 'declareIndependence', settlement: nation.capital })).not.toBeNull();
    nation.members = nation.members.slice(0, RISE.remain).includes(settlement) ? nation.members.slice(0, RISE.remain) : [nation.capital, settlement];
    expect(check(world, content, command)).toBe('SPLIT_NATION_SMALL');
    expect(world.nations.length).toBeLessThan(LIMITS.nations);
  });

  it('带着这一地另立一国，自己做某影，两国休战', () => {
    const { world, nation, settlement, me } = ready();
    const ruler = nation.ruler!;
    const outcome = execute(world, content, { type: 'declareIndependence', settlement });
    if (!outcome.ok) throw new Error(outcome.code);
    const created = outcome.world.nations.at(-1)!;
    expect(created).toMatchObject({ capital: settlement, members: [settlement], ruler: me.id, clan: me.clan });
    expect(outcome.world.nations.find((item) => item.id === nation.id)!.members).not.toContain(settlement);
    expect(outcome.world.truces.some((item) => [item.a, item.b].includes(created.id) && [item.a, item.b].includes(nation.id))).toBe(true);
    expect(new Sim(outcome.world, content).relation(ruler, me.id).rivalry).toBeGreaterThan(0);
    worldSchema.parse(outcome.world);
  });
});

describe('自掏腰包建村', () => {
  it('库房缺的钱由本人补，缺的粮从本国别处买，钱币总数不变', () => {
    const { world, nation, settlement, me } = town();
    const own = world.settlements.find((item) => item.id === settlement)!;
    const rich = world.settlements.find((item) => item.id === nation.capital)!;
    const kept = own.stock.coins;
    own.stock.coins = 0;
    own.stock.food = 0;
    rich.stock.food = 500;
    // 把本地库房和几个旁人的钱挪到受控角色身上，总数不变。
    let purse = me.coins + kept;
    for (const other of world.people) {
      if (purse >= 40 || other.id === me.id || other.died !== null) continue;
      purse += other.coins;
      other.coins = 0;
    }
    me.coins = purse;
    expect(problems(world, content)).toEqual([]);
    const sim = new Sim(world, content);
    const funding = villageFunding(sim, sim.settlement(settlement), sim.person(me.id))!;
    expect(funding.cost).toBe(content.rules.villageCostCoins + content.rules.villageCostFood * RISE.foodPrice);
    expect(funding.seller!.id).toBe(rich.id);
    world.settlements.find((item) => item.id !== own.id && item.population > 800)!.population -= 700 - own.population;
    own.population = 700;
    const governor = sim.living.find((person) => person.id !== me.id && person.loc === own.province && sim.age(person) >= ADULT && person.clan !== null && !world.offices.some((item) => item.holder === person.id))!;
    const command = content.provinces.map((province) => ({ type: 'foundVillage', parent: settlement, province: province.id, governor: governor.id }) as const)
      .find((item) => check(world, content, item) === null)!;
    const outcome = execute(world, content, command);
    if (!outcome.ok) throw new Error(outcome.code);
    expect(outcome.world.people[me.id].coins).toBe(purse - funding.cost);
    expect(outcome.world.settlements.find((item) => item.id === rich.id)!.stock.food).toBe(500 - content.rules.villageCostFood);
    expect(problems(outcome.world, content)).toEqual([]);
  });

  it('钱不够就还是库房不足', () => {
    const { world, settlement, me } = town();
    const own = world.settlements.find((item) => item.id === settlement)!;
    own.stock.coins = 0;
    me.coins = 0;
    const sim = new Sim(world, content);
    expect(villageFunding(sim, sim.settlement(settlement), sim.person(me.id))).toBeNull();
  });
});

describe('旧存档', () => {
  it('1.27.0 的存档升级后照常打开', () => {
    const world = newWorld('rise-old');
    const old = { ...world, engine: '1.27.0' };
    const upgraded = upgrade(old as World);
    expect(upgraded.engine).toBe(ENGINE_VERSION);
    worldSchema.parse(upgraded);
  });
});
