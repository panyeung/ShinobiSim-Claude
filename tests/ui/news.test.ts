import { LIFE } from '../../src/engine/life';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { advanceMonth } from '../../src/engine/advance';
import { Sim } from '../../src/engine/sim';
import type { GameEvent } from '../../src/engine/types';
import { batches, clearNews, currentReport, familyOrigin, familyReply, news, pauseSources, practiceReport, readNews, saveNews, type NewsReport } from '../../src/ui/news';
import { afterPractice, newPlan } from '../../src/ui/practice';
import { waiting } from '../../src/ui/todo';
import { content, must, newWorld, player } from '../engine/helpers';

const event = (id: number, month: number, who: number, type = 'activity_done', weight: GameEvent['weight'] = 1): GameEvent =>
  ({ id, month, who: [who], type, weight, data: {} });

describe('分级消息与待办', () => {
  it('合并相邻普通月结，明细倒序，风险与突破分开，筛选不漏出旁人的私事', () => {
    const world = newWorld(), me = player(world);
    const records = Array.from({ length: 12 }, (_, i) => event(i, i, me.id));
    records.push(event(12, 12, me.id, 'captured'), event(13, 13, me.id, 'talent_raised'), event(14, 13, me.id + 1, 'death'), event(15, 13, me.id + 2, 'war', 3));
    const list = news(new Sim(world, content), records, null);
    const all = batches(list, new Set(), '全部');
    expect(all.map(row => row.level)).toEqual(['大事', '突破', '风险', '日常']);
    expect(all[3].entries.map(item => item.event)).toEqual(records.slice(0, 12).reverse());
    expect(batches(list, new Set(), '风险').map(batch => batch.entries[0].event)).toEqual([records[12]]);
    expect(batches(list, new Set(['event-12']), '未读').map(row => row.level)).toEqual(['大事', '突破', '日常']);
    expect(list.some(item => item.event?.id === 14)).toBe(false);
  });

  it('同月普通奖励不会顶替真正请求暂停的规则', () => {
    const world = newWorld(), me = player(world);
    const events: GameEvent[] = [
      { ...event(1, world.month, me.id, 'rule_fired'), data: { effects: [{ request_pause: {} }] } },
      { ...event(2, world.month, me.id, 'rule_fired'), data: { effects: [{ adjust_energy: { amount: 100 } }] } },
      { ...event(3, world.month, me.id + 1, 'rule_fired'), data: { effects: [{ request_pause: {} }] } },
    ];
    const report: NewsReport = { world, events, reasons: ['rule'], months: 1, cancelled: false };
    expect(pauseSources(report)).toMatchObject([{ key: 'event-1' }]);
    const rows = news(new Sim(world, content), events, report);
    expect(rows.filter(row => row.pauses.length)).toMatchObject([{ key: 'event-1', level: '大事' }]);
    expect(rows.find(row => row.key === 'event-2')?.level).toBe('日常');
  });

  it.each([false, true])('缴获关联本月制住或击杀的对手，跳过随后切磋和其他战斗（击杀 %s）', killed => {
    const world = newWorld(), me = player(world);
    const from = me.id + 1;
    world.spoils.push({ taker: me.id, from, killed, owed: false, coins: 1, gear: [], artifacts: [] });
    const combat: GameEvent = { ...event(1, world.month, me.id, 'combat'), who: [me.id, from],
      data: { mode: 'hostile', captured: killed ? [] : [from], killed: killed ? [from] : [] } };
    const later: GameEvent[] = [
      { ...combat, id: 2, data: { mode: 'hostile', killed: killed ? [] : [from], captured: killed ? [from] : [] } },
      { ...combat, id: 3, who: [me.id, from + 1], data: { mode: 'hostile', captured: [from + 1], killed: [] } },
      { ...combat, id: 4, data: { mode: 'sparring', captured: [], killed: [] } },
    ];
    const pending = (events: GameEvent[]) => news(new Sim(world, content), events, null).filter(row => row.jump);
    expect(pending([combat, ...later])).toMatchObject([{ key: 'event-1', jump: 'decision-spoils' }]);
    expect(pending(later)[0].event).toBeUndefined();
  });

  it('主动交锋同月换人后，不带走前任的月报和暂停缘由', () => {
    const world = newWorld(), me = player(world);
    const report: NewsReport = { world, events: [], reasons: ['qualification'], months: 1, cancelled: false };
    expect(currentReport(report, world)).toBe(report);
    const next = { ...world, player: { ...world.player, id: me.id + 1 } };
    expect(currentReport(report, next)).toBeNull();
    expect(news(new Sim(next, content), [], report)).toHaveLength(0);
    expect(currentReport(report, { ...world, id: 'another' })).toBeNull();
  });

  it('限时选择与暂停共用事件，已读不替玩家作答，处理后的记录不再提供过期按钮', () => {
    const world = newWorld(), me = player(world);
    const offer = { ...event(1, world.month, me.id, 'rule_offered', 3), data: { rule: 'market' } };
    world.pending.push({ id: 'h15', person: me.id, rule: 'market', expires: 3 });
    const report: NewsReport = { world, events: [offer], reasons: ['choice'], months: 1, cancelled: false };
    const sim = new Sim(world, content);
    const before = JSON.stringify(world);
    const list = news(sim, [offer], report);
    const [pause] = pauseSources(report);
    expect(list).toMatchObject([{ key: pause.key, level: '待办', jump: 'choice-h15', event: offer }]);
    expect(batches(list, new Set([pause.key]), '未读')).toEqual([]);
    expect(batches(list, new Set([pause.key]), '待办')).toHaveLength(1);
    expect(waiting(sim, content, me)).toBe(1);
    expect(JSON.stringify(world)).toBe(before);
    world.pending.length = 0;
    const later = news(sim, [offer], report);
    expect(later).toHaveLength(1);
    expect(later[0].jump).toBeUndefined();
    expect(later[0].key).toBe(pause.key);
  });

  it('没有事件的岔路用自己的编号，分开同月两道选择，不因读档再加一条', () => {
    const world = newWorld(), me = player(world);
    for (const id of ['h2', 'h3']) world.crossroads.push({ id, event: LIFE[0].id, person: me.id, other: null, about: null, expires: 3 });
    const report: NewsReport = { world, events: [], reasons: ['choice'], months: 1, cancelled: false };
    const sim = new Sim(world, content);
    const list = news(sim, [], report);
    expect(pauseSources(report)[0].key).toBe('choice-h3');
    expect(list.map(item => item.key)).toEqual(['choice-h2', 'choice-h3']);
    expect(news(sim, [], null).map(item => item.key)).toEqual(list.map(item => item.key));
  });

  it('上门定做与差事邀约分开，按客人和物件定位订单', () => {
    const world = newWorld(), me = player(world);
    const client = world.people.find(p => p.id !== me.id && p.died === null && p.loc === me.loc)!;
    world.bid = { client: client.id, item: 'tag', expires: world.month + 3 };
    const order: GameEvent = { ...event(2, world.month, me.id, 'order_offered'), who: [me.id, client.id], data: { item: 'tag' } };
    const records = [event(1, world.month, me.id, 'work_offered'), order,
      { ...order, id: 3, data: { item: 'blade' } }, { ...order, id: 4, who: [me.id, client.id + 1] }];
    const result: NewsReport = { world, events: records, reasons: ['done'], months: 1, cancelled: false };
    const sim = new Sim(world, content);
    const outcome = afterPractice(newPlan('taijutsu', 6), { type: 'rest', months: 1 }, sim, result);
    const report = practiceReport(result, outcome, content);
    const list = news(sim, records, report);
    expect(pauseSources(report)).toMatchObject([{ key: 'event-2' }]);
    expect(list).toHaveLength(records.length);
    expect(list.filter(row => row.jump)).toMatchObject([{ key: 'event-2', jump: 'decision-bid', event: order }]);
  });

  it('家督答复和长老投票列入待办，参选后尚未投票仍可定位', () => {
    const world = newWorld('clan'), clan = world.clans[0];
    world.player.id = clan.elders![0];
    const me = player(world);
    const sim = new Sim(world, content);
    const branch = { id: 'a', clan: clan.id, name: '分家', founder: me.id, head: me.id, seat: world.settlements[0].id, founded: 0, marks: [], claim: 3 };
    world.branches.push(branch);
    const offer = event(3, world.month, me.id, 'branch_offer');
    const report: NewsReport = { world, events: [offer], reasons: ['choice'], months: 1, cancelled: false };
    expect(waiting(sim, content, me)).toBe(1);
    expect(news(sim, [offer], report)).toMatchObject([{ key: 'event-3', jump: 'branch', pauses: ['choice'] }]);
    const claim = familyOrigin('branch:decision', 'a', world);
    expect(familyReply(claim, 'a', sim)).toBe('wait');
    world.branches.length = 0;
    expect(familyReply(claim, 'a', sim)).toBe('return');
    clan.contest = { until: 6, stand: true };
    const contest = familyOrigin('clan-contest:decision', 'a', world);
    expect(familyReply(contest, 'a', sim)).toBe('wait');
    expect(waiting(sim, content, me)).toBe(1);
    expect(news(sim, [], null)).toMatchObject([{ title: '推举族长', jump: 'clan-contest' }]);
    clan.contest.vote = clan.leader!;
    expect(familyReply(contest, 'a', sim)).toBe('return');
    expect(waiting(sim, content, me)).toBe(0);
  });

  it('族长只得到一条借钱请求，跨月仍沿用已读编号，不展开借方私事', () => {
    const world = newWorld('clan'), clan = world.clans[0];
    world.player.id = clan.leader!;
    const person = clan.elders![0];
    clan.loanAsk = { person, amount: 10, until: world.month + 3 };
    const events = [event(7, world.month, person, 'clan_loan_ask', 2)];
    const load = () => news(new Sim(world, content), events, null);
    const first = load();
    expect(first).toMatchObject([{ jump: 'clan-loan' }]);
    expect(first[0].event).toBeUndefined();
    world.month++;
    expect(batches(load(), new Set([first[0].key]), '未读')).toHaveLength(0);
    world.month += 2;
    expect(load()).toHaveLength(0);
  });

  it('只在原分支、原人物同月答复借贷后返回，不干扰普通家族浏览', () => {
    const world = newWorld('clan'), clan = world.clans[0];
    world.player.id = clan.leader!;
    clan.loanAsk = { person: clan.elders![0], amount: 10, until: world.month + 3 };
    expect(familyOrigin('branch', 'a', world)).toBeNull();
    expect(familyOrigin('clan-loan', 'a', world)).toBeNull();
    const origin = familyOrigin('clan-loan:decision', 'a', world);
    expect(familyReply(origin, 'a', new Sim(world, content))).toBe('wait');
    const answered = must(world, { type: 'clanLoanAnswer', grant: false });
    expect(answered.month).toBe(world.month);
    expect(familyReply(origin, 'a', new Sim(answered, content))).toBe('return');
    expect(familyReply(origin, 'b', new Sim(answered, content))).toBe('leave');
    answered.player.id = clan.elders![0];
    expect(familyReply(origin, 'a', new Sim(answered, content))).toBe('leave');
    answered.player.id = clan.leader!;
    answered.month++;
    expect(familyReply(origin, 'a', new Sim(answered, content))).toBe('leave');
  });

  it('单月修习真正跨境时回到同一条修习记录，继续推进的普通月份不冒充停顿', () => {
    const w = newWorld(), me = player(w);
    me.skills.taijutsu = 249;
    const train = { type: 'train', skill: 'taijutsu', months: 1, intense: false } as const;
    const plan = newPlan('taijutsu', 12);
    const world = must(w, train);
    const result: NewsReport = { world, ...advanceMonth(world, content), reasons: ['done'], months: 1, cancelled: false };
    const run = (onRealm: boolean) => practiceReport(result, afterPractice({ ...plan, onRealm }, train, new Sim(w, content), result), content);
    const report = run(true);
    const [pause] = pauseSources(report);
    expect(pause.text).toContain('新境界');
    const list = news(new Sim(world, content), result.events, report);
    expect(list.filter(row => row.key === pause.key)).toMatchObject([{ level: '突破', event: { type: 'training_month' } }]);
    expect(pauseSources(run(false))).toEqual([]);
  });

  it('修习最后一月遇到节庆，达成目标仍只提示一次真实待办', () => {
    const w = newWorld();
    w.month = 6;
    const train = { type: 'train', skill: 'taijutsu', months: 1, intense: false } as const;
    const world = must(w, train);
    const result: NewsReport = { world, ...advanceMonth(world, content), months: 1, cancelled: false };
    const festival = result.events.find(e => e.type === 'festival_here');
    expect(festival?.data.pause).toBe(true);
    const outcome = afterPractice(newPlan('taijutsu', 1), train, new Sim(w, content), result);
    expect(outcome.plan.trained).toBe(1);
    const report = practiceReport(result, outcome, content);
    const key = 'event-' + festival!.id;
    expect(pauseSources(report)).toMatchObject([{ reason: 'choice', key }]);
    expect(news(new Sim(world, content), result.events, report).filter(row => row.key === key))
      .toMatchObject([{ level: '待办', jump: 'decision-festival' }]);
  });

  it('只有本月本人的风险事件可以成为中断来源，普通推进不重复写进消息', () => {
    const world = newWorld(), me = player(world);
    const events = [event(8, world.month - 1, me.id, 'illness'), event(9, world.month, me.id, 'illness'), event(11, world.month, me.id + 1, 'illness', 3)];
    const report: NewsReport = { world, events, reasons: ['illness'], months: 2, cancelled: false };
    expect(pauseSources(report)).toMatchObject([{ key: 'event-9' }]);
    const feed = news(new Sim(world, content), events, report);
    expect(feed).toHaveLength(events.length);
    expect(feed.filter(row => row.pauses.includes('illness'))).toMatchObject([{ key: 'event-9', level: '风险' }]);
    expect(news(new Sim(world, content), events, report)).toEqual(feed);
  });

  it('同月多次交锋或得病，指向真正造成中断的那一次', () => {
    const world = newWorld(), me = player(world);
    const events: GameEvent[] = [
      { ...event(1, world.month, me.id, 'combat'), data: { injured: [me.id] } },
      { ...event(2, world.month, me.id, 'combat'), data: { injured: [me.id + 1] } },
      { ...event(3, world.month, me.id, 'illness'), data: { kind: 'fever', severity: 2 } },
      { ...event(4, world.month, me.id, 'illness'), data: { kind: 'fever', severity: 1 } },
    ];
    const report: NewsReport = { world, events, reasons: ['injury', 'illness'], months: 1, cancelled: false };
    expect(pauseSources(report)).toMatchObject([{ key: 'event-1' }, { key: 'event-3' }]);
  });

  it('不是当事人的隐秘亲属事件不进入公开消息或本地阅读记录', () => {
    const world = newWorld(), me = player(world);
    const source = event(88, world.month, me.id + 1, 'death', 2);
    const report = practiceReport({ world, events: [source], months: 1, cancelled: false, reasons: ['done'] },
      { plan: newPlan('taijutsu', 6), message: '家中有人离世，请亲自查看。', source }, content);
    const list = news(new Sim(world, content), report.events, report);
    expect(list).toHaveLength(1);
    expect(list[0].key).toBe(pauseSources(report)[0].key);
    expect(list[0].key).not.toContain('88');
    expect(list[0].event).toBeUndefined();
  });

  it('长期记录只截取可见的近二百条，旁观者没有待办按钮', () => {
    const world = newWorld();
    world.player.id = null;
    const events = Array.from({ length: 420 }, (_, i) => event(i, i, 4, 'activity_done', i % 2 ? 1 : 2));
    const list = news(new Sim(world, content), events, null);
    expect(list).toHaveLength(200);
    expect(list[0].key).toBe('event-418');
    expect(list.at(-1)?.key).toBe('event-20');
    expect(list.some(item => item.jump)).toBe(false);
  });
});

describe('本机已读偏好', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('同号事件在不同分支、角色和旁观视角独立，回退与删除后清空', () => {
    const db = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: db.get.bind(db), setItem: db.set.bind(db), removeItem: db.delete.bind(db) });
    saveNews('a', 0, new Set(['event-11']));
    expect(readNews('a', 0)).toEqual(new Set(['event-11']));
    expect(readNews('b', 0).size).toBe(0);
    expect(readNews('a', null).size).toBe(0);
    expect(readNews('a', 2).size).toBe(0);
    saveNews('b', 0, new Set(['event-11']));
    clearNews('a');
    expect(readNews('a', 0).size).toBe(0);
    expect(readNews('b', 0).size).toBe(1);
  });

  it('存储空间已满或内容损坏也能打开消息', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{', setItem: () => { throw new Error('空间不足'); } });
    expect(readNews('a', 1)).toEqual(new Set());
    expect(() => saveNews('a', 1, new Set(['event-1']))).not.toThrow();
    expect(() => clearNews('a')).not.toThrow();
  });
});
