import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { problems } from '../../src/engine/invariants';
import { teachable } from '../../src/engine/systems/activity';
import { needsTeacher } from '../../src/engine/systems/grade';
import { settleCharge } from '../../src/engine/systems/legacy';
import { ENGINE_VERSION, type World } from '../../src/engine/types';
import { upgrade } from '../../src/store/upgrade';
import { codeOf, content, idleAll, locals, must, newWorld, player, run } from './helpers';

const high = content.techniques.find((item) => item.id === 't06')!;
const low = content.techniques.find((item) => item.id === 't05')!;

/** 一个忍术经验够学缚影、还不会的主角，同地有一位会这一招的人。 */
function scene(seed = 'teachers'): { world: World; master: number } {
  const start = newWorld(seed);
  const me = start.people.find((item) => item.died === null && new Sim(start, content).age(item) >= 240)!;
  const world = must(start, { type: 'selectStart', person: me.id });
  idleAll(world);
  const master = locals(world)[0];
  for (const person of world.people) person.techniques = [];
  master.techniques = [high.id];
  master.captive = null;
  master.skills.ninjutsu = 100;
  player(world).skills.ninjutsu = high.minXp;
  new Sim(world, content).relate(master.id, me.id, { trust: 2000 });
  return { world, master: master.id };
}

describe('拜师', () => {
  it('高级招式练到门槛不会自己学会，低级照旧', () => {
    const { world } = scene();
    const me = player(world);
    new Sim(world, content).addXp(me, 'ninjutsu', 100);
    expect(needsTeacher(high)).toBe(true);
    expect(needsTeacher(low)).toBe(false);
    expect(me.techniques).toContain(low.id);
    expect(me.techniques).not.toContain(high.id);
  });

  it('本族的秘传照旧家传', () => {
    const world = newWorld('teachers');
    const art = content.techniques.find((item) => item.id === 't09')!;
    const sim = new Sim(world, content);
    const child = world.people.find((item) => item.died === null && item.clan === art.clan)!;
    child.techniques = [];
    sim.addXp(child, art.skill, art.minXp);
    expect(child.techniques).toContain(art.id);
  });

  it('指名传授与求教都按学艺者的家族筛选风切', () => {
    const world = newWorld('teachers');
    const sim = new Sim(world, content);
    const teacher = player(world);
    const student = world.people.find(p => p.id !== teacher.id && p.clan === 'c1' && p.bloodline === content.clans.find(c => c.id === 'c1')!.bloodline)!;
    teacher.techniques = ['t09'];
    student.techniques = [];
    student.skills.taijutsu = 900;
    expect(teachable(sim, teacher, student, 'taijutsu', 't09')).toBe(true);
    expect(teachable(sim, teacher, { ...student, clan: null }, 'taijutsu', 't09')).toBe(false);
  });

  it('可以指名求教，不要求师父经验更高', () => {
    const { world, master } = scene();
    expect(codeOf(world, { type: 'requestLesson', teacher: master, skill: 'ninjutsu' })).toBe('NOTHING_TO_TEACH');
    let next = must(world, { type: 'requestLesson', teacher: master, skill: 'ninjutsu', technique: high.id });
    next = run(next, 12);
    expect(player(next).techniques).toContain(high.id);
    expect(problems(next, content)).toEqual([]);
  });

  it('学会某招的遗愿靠求教办成', () => {
    const { world, master } = scene();
    world.player.charge = { wish: { kind: 'technique', technique: high.id }, from: master, month: world.month };
    const next = run(must(world, { type: 'requestLesson', teacher: master, skill: 'ninjutsu', technique: high.id }), 12);
    settleCharge(new Sim(next, content), []);
    expect(next.player.charge).toBeNull();
    expect(player(next).techniques).toContain(high.id);
  });

  it('没有师父时，久练能自悟', () => {
    let { world } = scene();
    for (const person of world.people) person.techniques = [];
    let months = 0;
    for (; months < 600 && !player(world).techniques.includes(high.id); months += 1) {
      const me = player(world);
      me.energy = 1000;
      me.vitality = 1000;
      me.activity = { kind: 'train', skill: 'ninjutsu', left: 2, total: 2, intense: false };
      world = run(world, 1);
    }
    expect(player(world).techniques).toContain(high.id);
  });

  it('1.16.0 的存档照常打开，会的招式保留', () => {
    const world = newWorld('teachers');
    const fresh = upgrade({ ...structuredClone(world), engine: '1.16.0' });
    expect(fresh.engine).toBe(ENGINE_VERSION);
    expect(fresh.people.map((item) => item.techniques)).toEqual(world.people.map((item) => item.techniques));
  });
});
