import { describe, expect, it } from 'vitest';
import { findPath, Sim } from '../../src/engine/sim';
import { createContract } from '../../src/engine/systems/contracts';
import { lessonTerms } from '../../src/ui/pages/person-lessons';
import { deliveryRoute } from '../../src/ui/pages/contract-route';
import { codeOf, content, locals, must, newWorld, player } from '../engine/helpers';

describe('求教前核对课时与学费', () => {
  for (const kind of ['付费', '同队', '信任', '钱不够']) {
    it(`${kind}时的提示与实际授课一致`, () => {
      const start = newWorld('lesson-terms');
      const world = must(start, { type: 'selectStart', person: start.player.id! });
      const me = player(world);
      const teacher = locals(world)[0];
      const sim = new Sim(world, content);
      me.coins = kind === '钱不够' ? 2 : 3;
      me.renown = 0;
      me.skills.taijutsu = 0;
      teacher.skills.taijutsu = 2000;
      teacher.careers = [{ career: 'teacher', rank: 1, since: 0, issuer: 's1' }];
      sim.relate(teacher.id, me.id, { trust: kind === '信任' ? 10000 : -10000 });
      world.squads = kind === '同队' ? [{ leader: teacher.id, members: [{ id: me.id, since: 0, apart: 0 }], since: 0 }] : [];
      const before = teacher.coins;
      const cmd = { type: 'requestLesson', teacher: teacher.id, skill: 'taijutsu' } as const;
      const fee = kind === '同队' || kind === '信任' ? 0 : 3;
      const text = lessonTerms(sim, teacher, me);
      expect(text).toContain('10 个月');
      expect(text).toContain(fee === 0 ? '免学费' : '学费 3 钱');
      if (kind === '钱不够') {
        expect(text).toContain('还差 1 钱');
        expect(codeOf(world, cmd)).toBe('TEACHER_UNWILLING');
        return;
      }
      const after = must(world, cmd);
      expect(player(after).activity).toMatchObject({ kind: 'learn', total: 10 });
      expect(player(after).coins).toBe(3 - fee);
      expect(after.people[teacher.id].coins).toBe(before + fee);
    });
  }
});

it('空手接运货合约算取货再送达，已经在货源地或已装货只算送货', () => {
  const world = newWorld('delivery-route');
  const sim = new Sim(world, content);
  const [home, source] = world.settlements;
  const leg = findPath(sim.c, home.province, source.province)!.months;
  expect(leg).toBeGreaterThan(0);
  const contract = createContract(sim, home.id, { kind: 'deliver', from: source.id, resource: 'food', quantity: 2, price: 1, loaded: false }, 1, leg * 2);
  const text = deliveryRoute(sim, home.province, contract);
  expect(text).toContain(`取货 ${leg} 个月`);
  expect(text).toContain(`共 ${2 * leg} 个月`);
  expect(text).not.toContain('已过约定期限');
  expect(deliveryRoute(sim, home.province, { ...contract, deadline: contract.deadline - 1 })).toContain('预计送达时已过约定期限');
  source.stock.food = 0;
  expect(deliveryRoute(sim, home.province, contract)).toBe(text);
  expect(deliveryRoute(sim, source.province, contract)).toContain(`送货 ${leg} 个月`);
  expect(deliveryRoute(sim, source.province, contract)).not.toContain('共');
  if (contract.goal.kind !== 'deliver') throw new Error('合约种类不对');
  contract.goal.loaded = true;
  expect(deliveryRoute(sim, source.province, contract)).not.toContain('取货');
});
