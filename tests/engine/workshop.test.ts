import { describe, expect, it } from 'vitest';
import { RANKS, RECIPES } from '../../src/engine/systems/crafting';
import { MAKE, namedEdge } from '../../src/engine/systems/gear';
import { secrets, shopDeath, WORKSHOP, workshopOf } from '../../src/engine/systems/workshop';
import { problems } from '../../src/engine/invariants';
import { Sim } from '../../src/engine/sim';
import { codeOf, content, idleAll, locals, must, newWorld, player, run } from './helpers';

function shop() {
  const world = newWorld('forge');
  idleAll(world);
  const me = player(world);
  me.born = Math.min(me.born, world.month - 240);
  me.gear = { worn: [], pouch: [], spare: {} };
  me.energy = 1000;
  me.skills.craft = 900;
  me.works = RANKS[2].works;
  me.coins += 80;
  world.money.in += 80;
  new Sim(world, content).mainSettlement(me.loc)!.stock.materials = 60;
  const pupils = locals(world).slice(0, 2);
  for (const pupil of pupils) {
    pupil.skills.craft = 100;
    pupil.talent.craft = 5;
  }
  return { world, me, pupils };
}

describe('工坊与秘传', () => {
  it('开坊收徒，帮手让工期变短', () => {
    const { world, pupils } = shop();
    expect(codeOf(world, { type: 'takeApprentice', target: pupils[0].id })).toBe('SHOP_NONE');
    let next = must(world, { type: 'openWorkshop' });
    for (const pupil of pupils) next = must(next, { type: 'takeApprentice', target: pupil.id });
    expect(workshopOf(new Sim(next, content), next.player.id!)!.apprentices).toHaveLength(WORKSHOP.helpers);
    const working = must(next, { type: 'forge', item: 'blade' });
    expect(player(working).activity).toMatchObject({ total: RECIPES.blade.months - 1 });
    expect(problems(working, content)).toEqual([]);
    expect(run(next, 3).workshops!.length).toBeGreaterThan(0);
  });

  it('秘传只传徒弟和孩子，打出来没有短处', () => {
    const { world, me, pupils } = shop();
    me.goods = { jade: 1 };
    let next = must(world, { type: 'deviseSecret', item: 'blade' });
    const [secret] = secrets(new Sim(next, content));
    expect(player(next).goods).toBeUndefined();
    expect(codeOf(next, { type: 'passSecret', secret: secret.id, target: pupils[0].id })).toBe('SECRET_OUTSIDER');
    const done = run(must(next, { type: 'forge', item: 'blade', make: { edge: 'keen' } }), RECIPES.blade.months);
    expect(namedEdge(new Sim(done, content), player(done), 'blade')).toBeGreaterThanOrEqual(0);
    expect(player(done).gear.make!.blade).toMatchObject({ edge: 'keen', secret: true });
    expect(MAKE.keen.hit).toBeLessThan(0);
    next = must(next, { type: 'openWorkshop' });
    next = must(next, { type: 'takeApprentice', target: pupils[0].id });
    next = must(next, { type: 'passSecret', secret: secret.id, target: pupils[0].id });
    expect(secrets(new Sim(next, content))[0].holders).toContain(pupils[0].id);
  });

  it('师父去世：铺子和秘传传下去，没人会就失传', () => {
    const { world, me, pupils } = shop();
    me.goods = { iron: 1 };
    let next = must(must(world, { type: 'deviseSecret', item: 'mail' }), { type: 'openWorkshop' });
    next = must(next, { type: 'takeApprentice', target: pupils[0].id });
    const sim = new Sim(next, content);
    const master = player(next);
    master.died = next.month;
    shopDeath(sim, master);
    expect(next.workshops![0].owner).toBe(pupils[0].id);
    expect(next.secrets ?? []).toHaveLength(0);
  });
});
