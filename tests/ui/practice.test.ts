import { ERRANDS } from '../../src/engine/errand';
import { createContract } from '../../src/engine/systems/contracts';
import { practiceTerms } from '../../src/store/practice';
import { expect, it } from 'vitest';
import { advanceMonth } from '../../src/engine/advance';
import { Sim } from '../../src/engine/sim';
import { afterPractice, carryPlan, newPlan, nextPractice, planDraft, readPlan } from '../../src/ui/practice';
import { content, must, newWorld, player } from '../engine/helpers';

it('能量为零先休养，再重查资格。训练月和休养月分开计数', () => {
  const w = newWorld();
  const me = player(w);
  me.energy = 0;
  const sim = new Sim(w, content);
  const plan = newPlan('taijutsu', 1);
  expect(nextPractice(sim, { ...plan, rest: false })).toMatch(/授权休养/);
  expect(nextPractice(sim, { ...plan, train: false })).toMatch(/授权修习/);
  const rest = nextPractice(sim, plan);
  if (typeof rest === 'string') throw Error(rest);
  expect(rest.command.type).toBe('rest');
  const world = must(w, rest.command);
  const done = afterPractice(plan, rest.command, sim, { world, ...advanceMonth(world, content), months: 1, cancelled: false });
  expect(done.plan).toMatchObject({ elapsed: 1, rested: 1, trained: 0 });
  const recovered = new Sim(world, content);
  const practice = nextPractice(recovered, done.plan);
  if (typeof practice === 'string') throw Error(practice);
  expect(practice.command.type).toBe('train');
  const last = must(world, practice.command);
  const result = afterPractice(done.plan, practice.command, recovered, { world: last, ...advanceMonth(last, content), months: 1, cancelled: false });
  expect(result.plan).toMatchObject({ elapsed: 2, rested: 1, trained: 1 });
  expect(result.message).toBeTruthy();
  expect(nextPractice(new Sim(last, content), result.plan)).toMatch(/目标/);
});

it('苦修既要有钱也要授权。受年龄或能量上限所限时不能空耗月份', () => {
  const w = newWorld(), sim = new Sim(w, content), me = player(w);
  const plan = { ...newPlan('taijutsu', 2), intense: true };
  expect(nextPractice(sim, plan)).toMatch(/手头/);
  me.coins = 1;
  expect(nextPractice(sim, plan)).toMatch(/预算/);
  plan.budget = 1;
  expect(nextPractice(sim, plan)).toMatchObject({ cost: 1 });
  me.waning = 405;
  expect(nextPractice(sim, plan)).toMatch(/能量上限/);
  delete me.waning;
  me.born = w.month - 120;
  expect(nextPractice(sim, { ...plan, realm: 5 })).toMatch(/成年/);
});

it('发现待办、已有安排、代为打理或换人时不发出新的请求', () => {
  const w = newWorld(), sim = new Sim(w, content), me = player(w);
  const plan = newPlan('medicine', 6);
  w.player.assist.enabled = true;
  expect(nextPractice(sim, plan)).toMatch(/代为打理/);
  w.player.assist.enabled = false;
  me.activity = { kind: 'rest', total: 2, left: 2 };
  expect(nextPractice(sim, plan)).toMatch(/手头还有/);
  me.activity = null;
  w.pending.push({ person: me.id } as typeof w.pending[number]);
  expect(nextPractice(sim, plan)).toMatch(/决定/);
  const world = structuredClone(w);
  world.player.id = null;
  const result = afterPractice(plan, { type: 'rest', months: 1 }, sim, { world, reasons: ['succession'], events: [], cancelled: false, months: 1 });
  expect(result.message).toMatch(/换人/);
});

it('目标已到、零恢复和取消都停止。跨境、袭击与限时决定能中断', () => {
  const w = newWorld(), sim = new Sim(w, content), me = player(w);
  const plan = newPlan('taijutsu', 6);
  const command = { type: 'rest', months: 1 } as const;
  me.skills.taijutsu = 100;
  expect(nextPractice(sim, { ...plan, realm: 1 })).toMatch(/已达到/);
  const result = { world: structuredClone(w), reasons: [], events: [], cancelled: false, months: 1 };
  expect(afterPractice(plan, command, sim, result).message).toMatch(/未能恢复/);
  expect(afterPractice(plan, command, sim, { ...result, reasons: ['choice'] }).message).toMatch(/决定/);
  expect(afterPractice(plan, command, sim, { ...result, events: [{ id: 1, month: 1, type: 'ambush_sensed', who: [me.id], weight: 1, data: {} }] }).message).toMatch(/袭击/);
  expect(afterPractice(plan, command, sim, { ...result, cancelled: true, months: 0 }).plan).toEqual(plan);
  me.skills.taijutsu = 249;
  const train = { type: 'train', skill: 'taijutsu', months: 1, intense: false } as const;
  const world = must(w, train);
  const step = { ...result, world, ...advanceMonth(world, content), reasons: [] };
  expect(afterPractice(plan, train, sim, step).message).toMatch(/新境界/);
  expect(afterPractice({ ...plan, onRealm: false }, train, sim, step).message).toBeNull();
});

it('重开只读目标和进度，丢弃残留的代办与花费授权，换人或过月不恢复', () => {
  const w = newWorld();
  const plan = { ...newPlan('medicine', 12), trained: 4, elapsed: 5, spent: 4, budget: 10, work: true, intense: true };
  const saved = JSON.stringify({ ...planDraft(plan, w), budget: 100, work: true, running: true });
  expect(readPlan(saved, w)).toEqual({ ...newPlan('medicine', 12), trained: 4, elapsed: 5, spent: 4, intense: true });
  expect(readPlan('bad', w)).toBeNull();
  expect(readPlan(saved, { ...w, month: w.month + 1 })).toBeNull();
  w.player.id = 2;
  expect(readPlan(saved, w)).toBeNull();
});

it('出招期间不重复计数。战后以最后一次保存的月结为准，原月旧修订不沿用草稿', () => {
  const w = newWorld(), p = player(w);
  p.coins = 2;
  const plan = { ...newPlan('taijutsu', 2), intense: true };
  const train = must(w, { type: 'train', skill: plan.skill, months: 1, intense: true });
  const duel = structuredClone(train);
  duel.player.duel = { command: null, choices: [] };
  const saved = JSON.stringify(planDraft(plan, duel));
  expect(readPlan(saved, { ...duel, revision: duel.revision - 1 })).toBeNull();
  expect(carryPlan(plan, duel, { world: duel, events: [] })).toEqual(plan);
  const { events } = advanceMonth(train, content);
  const done = carryPlan(plan, duel, { world: train, events });
  expect(done).toMatchObject({ trained: 1, elapsed: 1, spent: 1 });
  expect(done!.xp).toBeGreaterThan(0);
  expect(carryPlan(plan, w, { world: train, events })).toBeNull();
});

it('工作仅代办已接下的本地单月安全差事，未授权或超过失败率上限不会推进', () => {
  const w = newWorld(), sim = new Sim(w, content), me = player(w);
  const job = ERRANDS.find(item => item.months === 1 && item.skill !== 'combat' && !item.done.effects.hurt && !item.failed.effects.hurt && !item.when?.creature && item.odds < 10000)!;
  const contract = createContract(sim, sim.mainSettlement(me.loc)!.id, { kind: 'errand', errand: job.id, province: me.loc }, 1, 5);
  contract.taker = me.id;
  const before = structuredClone(w);
  const plan = newPlan('taijutsu', 4);
  expect(nextPractice(sim, plan)).toMatch(/合约/);
  expect(nextPractice(sim, { ...plan, work: true })).toMatch(/风险/);
  expect(nextPractice(sim, { ...plan, work: true, risk: 10000 })).toMatchObject({ command: { type: 'pursueContract' }, cost: 0 });
  expect(w).toEqual(before);
  contract.goal = { kind: 'patrol', province: me.loc };
  expect(nextPractice(sim, { ...plan, work: true, risk: 10000 })).toMatch(/本地/);
});

it('陪练必须指定弟子，可能传招的嫡传弟子须手动安排', () => {
  const w = newWorld(), sim = new Sim(w, content), me = player(w);
  const pupil = w.people.find(p => p.id !== me.id && p.died === null)!;
  Object.assign(pupil, { loc: me.loc, activity: null, born: w.month - 140 });
  me.skills.taijutsu = 400;
  pupil.skills.taijutsu = 1;
  w.bonds = [{ pupil: pupil.id, mentor: me.id, skill: 'taijutsu' }];
  const plan = newPlan('taijutsu', 4);
  expect(nextPractice(sim, plan)).toMatchObject({ command: { type: 'train' } });
  expect(nextPractice(sim, { ...plan, pupil: pupil.id })).toMatchObject({ command: { type: 'accompany', pupil: pupil.id } });
  w.bonds[0].heir = true;
  expect(nextPractice(sim, { ...plan, pupil: pupil.id })).toMatch(/嫡传/);
});

it('日常采购仅限指定物品，按成交价扣剩余预算，不能重复购买', () => {
  const w = newWorld(), sim = new Sim(w, content), me = player(w);
  me.coins = 90;
  sim.mainSettlement(me.loc)!.goods = { wood: 2 };
  const plan = { ...newPlan('taijutsu', 1), good: 'wood' as const };
  expect(practiceTerms(sim, { type: 'buyGood', good: 'herbPoison' })).toMatch(/日常用品/);
  expect(nextPractice(sim, plan)).toMatch(/预算/);
  plan.budget = 80;
  const step = nextPractice(sim, plan);
  if (typeof step === 'string') throw Error(step);
  const world = must(w, step.command);
  const events = [{ id: 0, month: 0, type: 'goods_bought', who: [me.id], weight: 1 as const, data: { paid: step.cost } }];
  const result = afterPractice(plan, step.command, sim, { world, events, months: 0, reasons: [], cancelled: false });
  expect(result.plan).toMatchObject({ budget: 80 - step.cost, spent: step.cost, good: null, elapsed: 0 });
  expect(nextPractice(new Sim(world, content), result.plan)).toMatchObject({ command: { type: 'train' } });
});

it('轻伤只在明确授权时求医，重伤停止。治疗失败仍计费', () => {
  const w = newWorld(), sim = new Sim(w, content), me = player(w);
  const healer = w.people.find(p => p.id !== me.id && p.died === null)!;
  Object.assign(healer, { loc: me.loc, activity: null, energy: 1000, careers: [{ career: 'healer', rank: 2, since: 0, issuer: sim.mainSettlement(me.loc)!.id }] });
  healer.temper.empathy = 8000;
  me.injuries = [{ area: 'arm', level: 1, months: 4 }];
  me.coins = 30;
  const plan = newPlan('taijutsu', 1);
  expect(nextPractice(sim, plan)).toMatchObject({ command: { type: 'train' } });
  plan.care = true;
  plan.budget = 20;
  plan.risk = 10000;
  const step = nextPractice(sim, plan);
  if (typeof step === 'string') throw Error(step);
  expect(step.command.type).toBe('seekCare');
  const result = afterPractice(plan, step.command, sim, { world: w, events: [{ id: 0, month: 0, type: 'treatment', who: [healer.id, me.id], weight: 2,
    data: { fee: 1, success: false } }], months: 0, reasons: [], cancelled: false });
  expect(result.plan).toMatchObject({ spent: 1, budget: 19, care: false, elapsed: 0 });
  expect(result.message).toMatch(/诊治未成/);
  me.injuries[0].level = 2;
  expect(nextPractice(sim, plan)).toMatch(/伤病/);
});

it('首位默认接手人变更、伴侣离世和天赋顿悟会停下', () => {
  const w = newWorld(), me = player(w);
  const [first, partner] = w.people.filter(p => p.id !== me.id && p.died === null);
  w.couples = [{ a: me.id, b: partner.id, since: 0, lastBirth: null, due: null }];
  for (const person of w.people) person.parents = [];
  first.parents = [me.id];
  const sim = new Sim(w, content);
  const plan = newPlan('taijutsu', 6);
  const command = { type: 'rest', months: 1 } as const;
  const result = { world: structuredClone(w), reasons: [], events: [], cancelled: false, months: 1 };
  result.world.people[first.id].died = 1;
  expect(afterPractice(plan, command, sim, result).message).toMatch(/接手人/);
  result.world.people[first.id].died = null;
  const event = { id: 1, month: 1, type: 'death', who: [partner.id], weight: 2, data: {} } as const;
  expect(afterPractice(plan, command, sim, { ...result, events: [{ ...event, who: [partner.id] }] }).message).toMatch(/离世/);
  expect(afterPractice(plan, command, sim, { ...result, events: [{ ...event, type: 'talent_raised', who: [me.id] }] }).message).toMatch(/领悟/);
});
