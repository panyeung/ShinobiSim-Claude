/**
 * 长期项目：安排一次，跑很多个月，中途拿主意，做完有收获。规则见 docs/PROJECTS.md。
 * 随机只用 project 这一条流；只有受控角色会做。
 */
import { COMBAT_SKILLS, NATURES, type PendingProject, type Person, type ProjectId, type ProjectRun, type ProjectState, type SealedProject, type Skill } from '../types';
import { effective, idle, present, type Sim } from '../sim';
import type { TechniqueDef } from '../content';
import { clamp } from '../util';
import { addMerit } from './clan';
import { record } from './dossier';
import { bodyReady, needsTeacher } from './grade';
import { addInjury } from './health';
import { mayInherit } from './clan-art';
import { needXp } from './nature';
import { beastName } from './tailed';
import { move, mint } from './treasury';

export const SLOTS = { character: 1, background: 2 } as const;
export const PROJECT = {
  months: { short: 6, mid: 12, long: 36 },
  /** 中途事件：隔几个月一次，冒险的成算和成败带来的成数变化。 */
  gapLeast: 4, gapSpread: 3, boldBP: 6000, win: 30, lose: 20,
  qualityLeast: 40, qualityMost: 220,
  /** 放弃时按进度给一半；进度不到这个百分数什么也没有。 */
  abandonLeast: 25,
  shopIncome: 2, netEvery: 6, movesMost: 3,
} as const;

export type ProjectGroup = '闭关修炼' | '远游探险' | '经营培育';
export interface ProjectEvent { title: string; body: string; safe: string; bold: string }
export interface ProjectDef {
  id: ProjectId; name: string; group: ProjectGroup; months: number; cost: number; occupies: boolean;
  /** 冒险失手会不会受伤。 */
  hurts: boolean; gain: string; events: readonly ProjectEvent[];
}

const event = (title: string, body: string, safe: string, bold: string): ProjectEvent => ({ title, body, safe, bold });
const { short, mid, long } = PROJECT.months;
type Row = [ProjectId, string, number, number, boolean, string, ProjectEvent[]];
const group = (name: ProjectGroup, occupies: boolean, rows: Row[]): ProjectDef[] =>
  rows.map(([id, label, months, cost, hurts, gain, events]) => ({ id, name: label, group: name, months, cost, occupies, hurts, gain, events }));

const LIST: ProjectDef[] = [
  ...group('闭关修炼', true, [
    ['seclusion', '深山闭关', mid, 0, true, '最拿手的战斗本领大涨', [
      event('瓶颈', '练到一处，怎么也过不去。', '退一步，把旧功夫打磨扎实', '硬冲过去'),
      event('山雨', '连下了几天暴雨，石洞外的山路塌了一段。', '留在洞里静坐', '冒雨对着瀑布练'),
    ]],
    ['create', '自创忍术', long, 6, true, '一个自己命名的招式', [
      event('走岔了气', '新的结印顺序让查克拉倒灌回来。', '换回稳当的顺序', '照着这个顺序再试'),
      event('别人的影子', '发现这一招和一门旧术很像。', '借旧术的底子补齐', '推倒重想'),
      event('试招', '招式已经成形，只差在实处试一试。', '对着木桩试', '找猛兽试'),
    ]],
    ['nature', '查克拉性质修行', mid, 3, true, '查克拉控制与同属性的招式', [
      event('性子相冲', '查克拉一聚起来就散。', '放慢，从细处练控制', '加大查克拉量强行成形'),
      event('天时', '天气正合自己的属性。', '照原样练', '趁机练到力竭'),
    ]],
    ['temper', '淬体', mid, 2, true, '力量与敏捷增长，去掉一处旧伤', [
      event('旧伤作痛', '练到一半，旧处又疼起来。', '减量调养', '咬牙照练'),
      event('药浴', '有人给了一张药浴方子，药性很猛。', '减半下药', '照方子下足'),
    ]],
    ['scrolls', '参悟残卷', short, 1, false, '有机会悟出一门要名师才教得会的招', [
      event('缺页', '要紧的一页被虫蛀了大半。', '照能认出的部分读', '凭猜测补全'),
    ]],
    ['mind', '心境修行', short, 0, false, '专注提升，压力清空，解开心结', [
      event('旧事', '静坐时，一件不愿想的事又浮上来。', '收回心神', '一直想到底'),
    ]],
  ]),
  ...group('远游探险', true, [
    ['wander', '周游诸国', long, 6, true, '名声、阅历和各地的人脉', [
      event('盘查', '关卡上的人要翻检行李。', '照章让人查', '绕小路过去'),
      event('地头蛇', '当地有人出面，说可以引见几位人物，只是要先帮一个忙。', '客气推掉', '应下这个忙'),
      event('路遇', '半路有一队人被山贼围住。', '绕开', '出手解围'),
    ]],
    ['master', '寻访名师', mid, 4, true, '向高人学一招', [
      event('考验', '对方说要先看看诚意。', '按规矩打杂', '当场请对方指教'),
      event('传言有误', '打听到的住处是空的。', '在镇上慢慢打听', '进山去找'),
    ]],
    ['ruins', '发掘遗迹', mid, 3, true, '装备与学问', [
      event('机关', '石门后面有翻板的痕迹。', '原路退回，另找入口', '照直闯过去'),
      event('塌方', '一段甬道松动了。', '先撑住再走', '抢在塌下前钻过去'),
    ]],
    ['rumor', '追查传闻', short, 1, true, '一件名器或一头尾兽的下落', [
      event('两种说法', '两个说法对不上。', '多问几个人', '直接去认定的那一处'),
    ]],
    ['caravan', '随商队远行', short, 0, true, '钱和稀有材料', [
      event('岔路', '走近路能早到几天，只是听说不太平。', '走大路', '走近路'),
    ]],
    ['warrior', '武者修行', mid, 0, true, '实战经验、兵器熟练和名声', [
      event('挑战', '有个成名的人肯比一场。', '只切磋点到为止', '全力分个高下'),
      event('道场踢门', '一家道场放话，外人别想站着出去。', '递帖拜访', '踢门进去'),
    ]],
  ]),
  ...group('经营培育', false, [
    ['shop', '开一间铺子', long, 10, false, '开成以后每季有进账', [
      event('进货', '有一批便宜货，来路说不清。', '照老货源进', '吃下这一批'),
      event('同行', '对街开了一家同样的铺子。', '守着老主顾', '压价抢生意'),
      event('扩张', '隔壁空出一间屋子。', '不租', '盘下来'),
    ]],
    ['dojo', '办道场', long, 8, false, '名声，并收下本地的后辈', [
      event('来历不明', '有个来历不明的少年要拜师。', '婉拒', '收下'),
      event('比试', '别家道场下了战书。', '客气回绝', '应战'),
      event('束脩', '几个弟子交不起钱。', '劝回家去', '照教不收钱'),
    ]],
    ['garden', '栽培药园', mid, 3, false, '四样药材', [
      event('虫害', '叶子上起了斑点。', '拔掉病株', '下重药保住全园'),
      event('异种', '园子里冒出一株没见过的苗。', '除掉', '留着细养'),
    ]],
    ['beast', '驯养通灵兽', mid, 3, false, '通灵契约更深', [
      event('闹脾气', '通灵兽怎么叫也不肯动。', '由着对方歇几天', '带去险处一起闯'),
      event('喂养', '有一味难得的吃食。', '照常喂', '花力气弄来'),
    ]],
    ['estate', '修缮族地', mid, 5, false, '族功和名声', [
      event('祠堂', '翻修时发现梁木朽得厉害。', '补一补', '整根换掉'),
      event('地界', '邻家说墙砌过了线。', '让一步', '争到底'),
    ]],
    ['network', '经营情报网', long, 8, false, '建成以后定期送来别人的底细', [
      event('线人', '一个线人开口要更多的钱。', '换一个人', '加价留住'),
      event('暗号', '有一封信像是被人拆过。', '全换一套暗号', '将计就计'),
      event('大鱼', '有门路接近一位要紧人物身边的人。', '不碰', '想法子搭上'),
    ]],
  ]),
];

export const PROJECTS = Object.fromEntries(LIST.map((item) => [item.id, item])) as Record<ProjectId, ProjectDef>;

export const projectsOf = (sim: Sim): ProjectState => sim.w.projects ?? { running: [], pending: [], sealed: [], shops: [], nets: [], moves: [] };
const state = (sim: Sim): ProjectState => (sim.w.projects ??= { running: [], pending: [], sealed: [], shops: [], nets: [], moves: [] });
export const runOf = (sim: Sim, person: number, id: ProjectId): ProjectRun | undefined => projectsOf(sim).running.find((item) => item.person === person && item.id === id);

/** 自创忍术的名字：两到八个汉字，不能撞上已有的招。 */
export function nameOk(sim: Sim, name: string): boolean {
  return /^\p{Script=Han}{2,8}$/u.test(name) && !sim.c.techniques.some((item) => item.name === name) && !projectsOf(sim).running.some((item) => item.name === name);
}

/** 只看项目和人本身，不看开工费与所在镇；接手旧铺子沿用这套资格校验。 */
function fitProblem(sim: Sim, actor: Person, id: ProjectId): string | null {
  const def = PROJECTS[id];
  if (def === undefined) return 'PROJECT_UNKNOWN';
  if (sim.minor(actor)) return 'TOO_YOUNG';
  if (!present(actor) && def.occupies) return 'CHARACTER_UNAVAILABLE';
  if (actor.captive !== null) return 'CHARACTER_UNAVAILABLE';
  const held = projectsOf(sim);
  const mine = held.running.filter((item) => item.person === actor.id);
  if (mine.some((item) => item.id === id)) return 'PROJECT_RUNNING';
  if (mine.filter((item) => PROJECTS[item.id].occupies === def.occupies).length >= (def.occupies ? SLOTS.character : SLOTS.background)) return 'PROJECT_SLOT_FULL';
  if (def.occupies && !idle(actor)) return 'CHARACTER_BUSY';
  if (id === 'shop' && held.shops.some((item) => item.owner === actor.id)) return 'PROJECT_OWNED';
  if (id === 'network' && held.nets.some((item) => item.owner === actor.id)) return 'PROJECT_OWNED';
  if (id === 'create' && held.moves.filter((item) => item.owner === actor.id).length >= PROJECT.movesMost) return 'PROJECT_MOVES_FULL';
  if (id === 'beast' && actor.summon === undefined) return 'PROJECT_NO_SUMMON';
  if (id === 'estate' && actor.clan === null) return 'PROJECT_NO_CLAN';
  return null;
}

/** 只看项目和人本身，不看名字；界面拿它写做不了的原因。 */
export function openProblem(sim: Sim, actor: Person, id: ProjectId): string | null {
  const fit = fitProblem(sim, actor, id);
  if (fit !== null) return fit;
  const held = projectsOf(sim);
  if (held.pending.some((item) => item.person === actor.id && item.id === id)) return 'PROJECT_RUNNING';
  if (id === 'shop' && sim.mainSettlement(actor.loc) === undefined) return 'PROJECT_OWNED';
  if (freeRunId(sim) === null) return 'PROJECT_NO_RUN_ID';
  return actor.coins < PROJECTS[id].cost ? 'INSUFFICIENT_COINS' : null;
}

export function startProblem(sim: Sim, actor: Person, id: ProjectId, name?: string): string | null {
  return openProblem(sim, actor, id) ?? (id === 'create' && !nameOk(sim, name ?? '') ? 'PROJECT_NAME' : null);
}

const gap = (sim: Sim, def: ProjectDef): number => (def.months <= short ? def.months / 2 : PROJECT.gapLeast + sim.int('project', PROJECT.gapSpread));

/** 从当前流水号之后，在安全整数范围内找下一个未被三张项目表占用的项目实例号；不改动世界，找不到返回 null。 */
function freeRunId(sim: Sim): number | null {
  const serial = sim.w.serial;
  if (!Number.isSafeInteger(serial) || serial >= Number.MAX_SAFE_INTEGER) return null;
  const held = projectsOf(sim);
  const used = new Set([...held.running, ...held.pending, ...held.sealed].map((item) => item.runId));
  // 每撞一次号都对应一个不同的已占用编号，循环至多检查已占用编号数加一次，必然退出。
  for (let n = serial + 1; n <= Number.MAX_SAFE_INTEGER; n += 1) {
    if (!used.has(`run${n}`)) return n;
  }
  return null;
}

export function startProject(sim: Sim, actor: Person, id: ProjectId, name?: string): void {
  const def = PROJECTS[id];
  const town = sim.mainSettlement(actor.loc);
  const next = freeRunId(sim);
  if (next === null) return;
  actor.coins -= def.cost;
  if (town === undefined) sim.w.money.out += def.cost;
  else town.stock.coins += def.cost;
  const held = state(sim);
  sim.w.serial = next;
  const runId = `run${next}`;
  held.running.push({
    runId, id, person: actor.id, owner: actor.id,
    town: town?.id ?? null, fee: def.cost, revision: 0,
    done: 0, quality: 100, next: gap(sim, def), asked: 0, ...(id === 'create' ? { name } : {}),
  });
  if (def.occupies) actor.activity = { kind: 'project', project: id, left: def.months, total: def.months };
  sim.emit('project_started', [actor.id], { project: id }, 2);
}

const drop = (sim: Sim, run: ProjectRun): void => {
  const held = state(sim);
  held.running = held.running.filter((item) => item !== run);
  const person = sim.person(run.person);
  if (person.activity?.kind === 'project' && person.activity.project === run.id) person.activity = null;
};

/** 收获的成数（百分数）乘上底数。 */
const of = (scale: number, base: number): number => Math.floor((base * scale) / 100);
const best = (person: Person): Skill => [...COMBAT_SKILLS].sort((a, b) => person.skills[b] - person.skills[a])[0];

function grow(person: Person, attr: 'str' | 'agi' | 'foc', amount: number): void {
  person.attr[attr] = Math.max(person.attr[attr], Math.min(person.genes[attr][1], person.attr[attr] + amount));
}

/** 这个人此刻学得会、还没学的招，按经验门槛从低到高。 */
function within(sim: Sim, person: Person, fits: (item: TechniqueDef) => boolean): TechniqueDef[] {
  return sim.c.techniques
    .filter((item) => !item.own && item.clan === null && !person.techniques.includes(item.id) && needXp(person, item) <= person.skills[item.skill] && bodyReady(person, item) && mayInherit(sim, person, item) && fits(item))
    .sort((a, b) => a.minXp - b.minXp || (a.id < b.id ? -1 : 1));
}

function teach(sim: Sim, person: Person, technique: TechniqueDef, from: number | null): string {
  person.techniques.push(technique.id);
  sim.emit('technique_learned', [person.id, ...(from === null ? [] : [from])], { technique: technique.id, from }, 2);
  return `学会了「${technique.name}」。`;
}

const xp = (sim: Sim, person: Person, skill: Skill, amount: number): void => sim.addXp(person, skill, Math.max(1, amount));

/** 按收获的成数结算；full 是做完了整个项目。返回写进编年史的一句话。 */
function reward(sim: Sim, me: Person, run: ProjectRun, scale: number, full: boolean): string {
  switch (run.id) {
    case 'seclusion': xp(sim, me, best(me), of(scale, 400)); return '本领长进了一大截。';
    case 'create': {
      if (!full) { xp(sim, me, best(me), of(scale, 200)); return '招没有做成，功夫倒是长了些。'; }
      const skill = best(me) as 'ninjutsu' | 'taijutsu' | 'genjutsu';
      const made = { id: sim.nextId('own'), name: run.name!, owner: me.id, skill, power: clamp(of(scale, 260), 160, 420), hit: clamp(6500 + scale * 8, 6500, 8200) };
      state(sim).moves.push(made);
      me.techniques.push(made.id);
      sim.fame(me, of(scale, 60));
      return `创出了「${made.name}」。`;
    }
    case 'nature': {
      me.control = Math.max(me.control, Math.min(me.genes.control[1], me.control + of(scale, 500)));
      xp(sim, me, 'ninjutsu', of(scale, 120));
      const found = full ? within(sim, me, (item) => item.nature !== undefined && NATURES.includes(item.nature) && me.natures.includes(item.nature))[0] : undefined;
      return found === undefined ? '对查克拉的掌握细了许多。' : teach(sim, me, found, null);
    }
    case 'temper': {
      grow(me, 'str', of(scale, 400));
      grow(me, 'agi', of(scale, 400));
      if (full && me.scars !== undefined && me.scars.length > 0) {
        me.scars.shift();
        if (me.scars.length === 0) delete me.scars;
        return '筋骨强了一层，一处旧伤也好了。';
      }
      return '筋骨强了一层。';
    }
    case 'scrolls': {
      const found = full && sim.chance('project', clamp(scale * 50, 0, 9000)) ? within(sim, me, needsTeacher)[0] : undefined;
      xp(sim, me, best(me), of(scale, 80));
      xp(sim, me, 'scholarship', of(scale, 60));
      return found === undefined ? '残卷里的道理记下了一些。' : teach(sim, me, found, null);
    }
    case 'mind': {
      grow(me, 'foc', of(scale, 300));
      sim.strain(me, -of(scale, 600));
      if (full) me.conditions = me.conditions.filter((item) => item.kind !== 'trauma');
      return '心里静了下来。';
    }
    case 'wander': {
      sim.fame(me, of(scale, 80));
      xp(sim, me, best(me), of(scale, 200));
      const met = sim.living.filter((other) => other.id !== me.id && other.nation !== me.nation && !sim.minor(other)).sort((a, b) => b.renown - a.renown || a.id - b.id).slice(0, full ? 6 : 2);
      for (const other of met) {
        sim.relate(me.id, other.id, { trust: of(scale, 1500), affection: of(scale, 500) });
        sim.relate(other.id, me.id, { trust: of(scale, 1500), affection: of(scale, 500) });
      }
      return `走遍了诸国，结识了 ${met.length} 位人物。`;
    }
    case 'master': {
      const skill = best(me);
      const teachers = sim.living.filter((other) => other.id !== me.id && other.captive === null && other.skills[skill] > me.skills[skill]).sort((a, b) => b.skills[skill] - a.skills[skill] || a.id - b.id);
      xp(sim, me, skill, of(scale, 180));
      for (const teacher of full ? teachers : []) {
        const found = within(sim, me, (item) => teacher.techniques.includes(item.id))[0];
        if (found === undefined) continue;
        const link = `${teacher.id}>${me.id}`;
        if (!sim.w.mentors.includes(link)) sim.w.mentors.push(link);
        sim.relate(me.id, teacher.id, { trust: 1000, obligation: 1000 });
        return teach(sim, me, found, teacher.id);
      }
      return '没能拜到能教新招的人，路上的指点倒记下不少。';
    }
    case 'ruins': {
      xp(sim, me, 'scholarship', of(scale, 100));
      if (!full) return '带回了几页抄本。';
      const item = sim.pick('project', ['blade', 'spear', 'bow', 'mail', 'bracer', 'greave'] as const);
      const count = scale >= 130 ? 2 : 1;
      me.gear.spare[item] = (me.gear.spare[item] ?? 0) + count;
      return `从遗迹里带出了 ${count} 件还能用的家伙。`;
    }
    case 'rumor': {
      sim.fame(me, of(scale, 20));
      if (!full) return '只打听到些零碎。';
      const beast = (sim.w.beasts ?? []).find((item) => item.host === null && item.province !== null);
      const relic = sim.w.artifacts.find((item) => item.status === 'intact' && item.holder.kind === 'ruin');
      if (beast !== undefined && (relic === undefined || sim.chance('project', 5000))) return `打听到${beastName(beast.id)}如今在${sim.c.get('provinces', beast.province!).name}一带。`;
      if (relic !== undefined && relic.holder.kind === 'ruin') return `打听到「${relic.forged?.name ?? sim.c.get('artifacts', relic.id).name}」埋在${sim.c.get('ruins', relic.holder.id).name}。`;
      return '传闻查到头，是一场空。';
    }
    case 'caravan': {
      const coins = of(scale, full ? 8 : 3);
      mint(sim, me, coins);
      const goods = (me.goods ??= {});
      if (full) for (const good of ['iron', 'silk'] as const) goods[good] = (goods[good] ?? 0) + of(scale, 2);
      return full ? `带回 ${coins} 钱，还有些铁料和丝料。` : `分到 ${coins} 钱。`;
    }
    case 'warrior': {
      xp(sim, me, best(me), of(scale, 260));
      me.arms.blade += of(scale, 120);
      sim.fame(me, of(scale, 60));
      return '打过的场次多了，名字也传开了些。';
    }
    case 'shop': {
      const place = run.town ?? (run.revision === 0 ? sim.mainSettlement(me.loc)?.id ?? null : null);
      if (!full || place === null || !sim.w.settlements.some((item) => item.id === place)) return '铺子没有开成。';
      state(sim).shops.push({ owner: me.id, town: place, income: PROJECT.shopIncome + (scale >= 130 ? 1 : 0) });
      return '铺子开张了，往后每季有进账。';
    }
    case 'dojo': {
      sim.fame(me, of(scale, 100));
      const skill = best(me);
      const pupils = sim.living.filter((other) => other.id !== me.id && other.loc === me.loc && sim.age(other) >= 96 && sim.age(other) < 216).sort((a, b) => a.id - b.id).slice(0, full ? (scale >= 130 ? 3 : 2) : 0);
      for (const pupil of pupils) {
        xp(sim, pupil, skill, of(scale, 150));
        sim.relate(pupil.id, me.id, { trust: 2000, obligation: 1500 });
        const link = `${me.id}>${pupil.id}`;
        if (!sim.w.mentors.includes(link)) sim.w.mentors.push(link);
      }
      return pupils.length === 0 ? '道场的名声传开了一些。' : `道场带出了 ${pupils.length} 名弟子。`;
    }
    case 'garden': {
      const goods = (me.goods ??= {});
      for (const herb of ['herbWound', 'herbAntidote', 'herbFever', 'herbPoison'] as const) goods[herb] = (goods[herb] ?? 0) + of(scale, 3);
      xp(sim, me, 'medicine', of(scale, 60));
      return '收了一批药材。';
    }
    case 'beast': {
      if (me.summon === undefined) return '契约已经不在了。';
      me.summon.bond = Math.min(1000, me.summon.bond + of(scale, 250));
      return '和通灵兽处得更熟了。';
    }
    case 'estate': {
      addMerit(sim, me, of(scale, 60));
      sim.fame(me, of(scale, 30));
      return '族地修整一新，族里记下了这一笔。';
    }
    case 'network': {
      if (!full) return '网没有织成。';
      state(sim).nets.push({ owner: me.id, income: PROJECT.netEvery - (scale >= 130 ? 2 : 0) });
      return '情报网铺开了，往后会有消息送来。';
    }
  }
}

export function abandonProblem(sim: Sim, actor: Person, id: ProjectId): string | null {
  return runOf(sim, actor.id, id) === undefined ? 'PROJECT_NOT_RUNNING' : null;
}

/** 人生事件改项目进度（月）；不把项目直接做完，最后一步仍按项目自己的结算。 */
export function shiftProgress(sim: Sim, person: Person, months: number): void {
  if (months === 0) return;
  for (const run of projectsOf(sim).running) {
    if (run.person !== person.id) continue;
    const def = PROJECTS[run.id];
    run.done = clamp(run.done + months, 0, def.months - 1);
    if (person.activity?.kind === 'project' && person.activity.project === run.id) person.activity.left = def.months - run.done;
  }
}

export function abandonProject(sim: Sim, actor: Person, id: ProjectId): void {
  const run = runOf(sim, actor.id, id)!;
  const share = Math.floor((run.done * 100) / PROJECTS[id].months);
  drop(sim, run);
  const gain = share < PROJECT.abandonLeast ? '时日太短，没有什么收获。' : reward(sim, actor, run, Math.floor((run.quality * share) / 200), false);
  sim.emit('project_abandoned', [actor.id], { project: id, gain }, 2);
}

export const answerProblem = (sim: Sim, actor: Person, id: ProjectId): string | null => {
  const run = runOf(sim, actor.id, id);
  return run === undefined ? 'PROJECT_NOT_RUNNING' : run.ask === undefined ? 'PROJECT_NO_EVENT' : null;
};

export function answerProject(sim: Sim, actor: Person, id: ProjectId, bold: boolean): void {
  const run = runOf(sim, actor.id, id)!;
  delete run.ask;
  if (!bold) {
    sim.emit('project_choice', [actor.id], { project: id, bold: false });
    return;
  }
  const won = sim.chance('project', PROJECT.boldBP);
  run.quality = clamp(run.quality + (won ? PROJECT.win : -PROJECT.lose), PROJECT.qualityLeast, PROJECT.qualityMost);
  if (!won && PROJECTS[id].hurts) addInjury(sim, actor, { area: sim.pick('project', ['arm', 'leg', 'torso'] as const), level: 1, months: 3 });
  sim.emit('project_choice', [actor.id], { project: id, bold: true, won }, 2);
}

/**
 * 正式换人路径的启用点。T06 只交付可单测的交接、接手与放弃接口，独立测试直接调用它们；
 * 等 T07（#214）的处理命令和项目页都就绪，把这里改为 true，takeControl 才会在换人时调用 handoverShop，
 * 中间版本不会留下玩家无法处置的待接手铺子。
 */
export const SHOP_HANDOVER_ENABLED: boolean = false;

export type HandoverOutcome = 'handed' | 'sealed' | 'none';

/** 交接时原样保留的进度与账目字段；ask 不带走，已在交接时按稳妥办法办过。调用处只传铺子。 */
function kept(run: ProjectRun | PendingProject | SealedProject) {
  return {
    runId: run.runId, id: run.id as 'shop', owner: run.owner, town: run.town, fee: run.fee,
    revision: run.revision + 1, done: run.done, quality: run.quality, next: run.next, asked: run.asked,
    ...(run.name === undefined ? {} : { name: run.name }),
  };
}

/**
 * 换人时唯一的铺子交接入口：前任与实际接手人都已由换人流程定下，这里不重新挑继承人。
 * 把前任名下未完工的铺子与已经在待接手的铺子一起改绑给接手人；没有合法接手人就封存。
 * 交接只搬记录：不扣钱、不退钱，也不复制前任的关系、记忆或技能。返回转交、封存或无事发生。
 */
export function handoverShop(sim: Sim, previous: number | null, next: Person | null): HandoverOutcome {
  const held = sim.w.projects;
  if (held === undefined || previous === null) return 'none';
  if (next !== null && next.id === previous) return 'none';
  // 死人与前任本人都不算法定接手人；没有接手人就封存。
  const receiver = next !== null && next.died === null ? next.id : null;
  const pending: PendingProject[] = [];
  const sealed: SealedProject[] = [...held.sealed];
  let moved = false;
  for (const item of held.pending) {
    if (item.person !== previous || (item as { id: string }).id !== 'shop') {
      pending.push(item);
      continue;
    }
    moved = true;
    const base = kept(item);
    if (receiver === null) sealed.push({ ...base, previous });
    else pending.push({ ...base, person: receiver, previous });
  }
  const running: ProjectRun[] = [];
  for (const item of held.running) {
    if (item.person !== previous || item.id !== 'shop' || item.done >= PROJECTS.shop.months) {
      running.push(item);
      continue;
    }
    moved = true;
    const base = kept(item);
    if (receiver === null) sealed.push({ ...base, previous });
    else pending.push({ ...base, person: receiver, previous });
    const holder = sim.person(previous);
    if (holder.activity?.kind === 'project' && holder.activity.project === item.id) holder.activity = null;
  }
  if (!moved) return 'none';
  held.running = running;
  held.pending = pending;
  held.sealed = sealed;
  return receiver === null ? 'sealed' : 'handed';
}

export type ShopAction = 'claim' | 'abandon';

/** 处理待接手铺子前的复核：返回拒绝码或空（可以处理）。不修改世界。 */
export function resolveShopProblem(sim: Sim, actor: Person, runId: string, revision: number, action: ShopAction, town?: string): string | null {
  const run = projectsOf(sim).pending.find((item) => item.runId === runId);
  if (run === undefined || (run as { id: string }).id !== 'shop') return 'PROJECT_HANDOVER_GONE';
  if (sim.w.player.id !== actor.id || run.person !== actor.id) return 'PROJECT_NOT_YOURS';
  if (run.revision !== revision) return 'PROJECT_HANDOVER_STALE';
  if (action === 'abandon') return null;
  const fit = fitProblem(sim, actor, run.id);
  if (fit !== null) return fit;
  if (run.id === 'shop') {
    if (run.town === null) {
      if (town === undefined) return 'PROJECT_TOWN_NEEDED';
      if (!sim.w.settlements.some((item) => item.id === town)) return 'PROJECT_TOWN_INVALID';
    } else {
      if (!sim.w.settlements.some((item) => item.id === run.town)) return 'PROJECT_TOWN_INVALID';
      if (town !== undefined) return 'PROJECT_TOWN_SET';
    }
  }
  return null;
}

/**
 * 处理一件待接手的铺子：接手沿用进度、质量、下一事件与原址（旧档缺址时由合法接手人补选一次），
 * 不再扣开工费；放弃沿用未完工铺子的结清规则一次，不开店、不退款。
 * 写前复用 resolveShopProblem：缺号、旧序号、错人或不可操作时返回拒绝码，不改状态、事件与存档。
 */
export function resolveShop(sim: Sim, actor: Person, runId: string, revision: number, action: ShopAction, town?: string): string | null {
  const problem = resolveShopProblem(sim, actor, runId, revision, action, town);
  if (problem !== null) return problem;
  const held = state(sim);
  const index = held.pending.findIndex((item) => item.runId === runId);
  const item = held.pending[index];
  held.pending.splice(index, 1);
  if (action === 'abandon') {
    const def = PROJECTS[item.id];
    const share = Math.floor((item.done * 100) / def.months);
    const gain = share < PROJECT.abandonLeast ? '时日太短，没有什么收获。' : reward(sim, actor, { ...item, person: actor.id }, Math.floor((item.quality * share) / 200), false);
    sim.emit('project_abandoned', [actor.id], { project: item.id, gain }, 2);
    return null;
  }
  const def = PROJECTS[item.id];
  const placed = item.town ?? town ?? null;
  held.running.push({ ...item, person: actor.id, town: placed });
  if (def.occupies) actor.activity = { kind: 'project', project: item.id, left: def.months - item.done, total: def.months };
  return null;
}

/**
 * 给旧档的项目补齐实例号、原主、已付费用、开工镇与交接序号，只补这些新增字段；
 * 旧的必填字段与未知键原样保留，交给严格结构拒收。缺编号的按原列表固定顺序补，
 * 同一份存档每次补出来都一样；缺址保留空值，不拿前任当下的位置冒充原址。
 * 传入 controller 时（旧引擎存档），记在别人名下的旧铺是换人后、下次月结前的孤立记录：
 * 无法确认合法接手，也不为玩家制造无法处置的待办，连同未决事件一起封存。
 */
export function withProjectInstances(projects: ProjectState, controller?: number | null, valid?: (projects: unknown) => boolean): ProjectState {
  if (valid !== undefined && !valid(projects)) return projects;
  const raw = projects as unknown as { running?: unknown; pending?: unknown; sealed?: unknown };
  const runningList = Array.isArray(raw.running) ? (raw.running as (ProjectRun & Record<string, unknown>)[]) : [];
  const pendingList = Array.isArray(raw.pending) ? (raw.pending as (PendingProject & Record<string, unknown>)[]) : [];
  const sealedList = Array.isArray(raw.sealed) ? (raw.sealed as (SealedProject & Record<string, unknown>)[]) : [];
  const used = new Set<string>();
  for (const list of [runningList, pendingList, sealedList]) {
    for (const item of list) if (typeof item.runId === 'string' && item.runId !== '') used.add(item.runId);
  }
  const nextId = (): string => {
    let n = 1;
    while (used.has(`r${n}`)) n += 1;
    const id = `r${n}`;
    used.add(id);
    return id;
  };
  type Raw = Record<string, unknown> & { id?: unknown; person?: unknown; previous?: unknown; owner?: unknown };
  const fill = (item: Raw, defaults: { owner?: unknown; previous?: unknown; revision: number }): Raw => {
    const out: Raw = { ...item };
    if (out.runId === undefined) out.runId = nextId();
    if (out.owner === undefined && defaults.owner !== undefined) out.owner = defaults.owner;
    if (out.town === undefined) out.town = null;
    if (out.fee === undefined) {
      const def = typeof out.id === 'string' ? PROJECTS[out.id as ProjectId] : undefined;
      out.fee = def?.cost ?? 0;
    }
    if (out.revision === undefined) out.revision = defaults.revision;
    if (out.previous === undefined && defaults.previous !== undefined) out.previous = defaults.previous;
    return out;
  };
  const validPerson = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
  const pending: PendingProject[] = [];
  for (const item of pendingList) {
    const source = item as unknown as Raw;
    pending.push(fill(source, { owner: source.previous, previous: source.previous, revision: 1 }) as unknown as PendingProject);
  }
  const sealed: SealedProject[] = [];
  for (const item of sealedList) {
    const source = item as unknown as Raw;
    sealed.push(fill(source, { owner: source.previous, previous: source.previous, revision: 1 }) as unknown as SealedProject);
  }
  const running: ProjectRun[] = [];
  for (const item of runningList) {
    const source = item as unknown as Raw;
    const orphan = controller !== undefined && source.id === 'shop' && validPerson(source.person) && source.person !== controller;
    if (!orphan) {
      running.push(fill(source, { owner: source.person, revision: 0 }) as unknown as ProjectRun);
      continue;
    }
    const moved = fill(source, { owner: source.person, previous: source.person, revision: 1 });
    delete moved.person;
    delete moved.ask;
    sealed.push(moved as unknown as SealedProject);
  }
  const out: Record<string, unknown> = { ...(projects as unknown as Record<string, unknown>) };
  if (Array.isArray(raw.running)) out.running = running;
  if (raw.pending === undefined || Array.isArray(raw.pending)) out.pending = pending;
  if (raw.sealed === undefined || Array.isArray(raw.sealed)) out.sealed = sealed;
  return out as unknown as ProjectState;
}

/** 占着人的项目这个月能不能做：重伤、应了军令、手上另有别的事，都要停一停。 */
function held(sim: Sim, me: Person): boolean {
  if (!present(me) || me.injuries.some((item) => item.level >= 2) || sim.w.duty?.join?.person === me.id) return true;
  return me.activity !== null && me.activity.kind !== 'project';
}

function advanceRun(sim: Sim, run: ProjectRun): void {
  const me = sim.person(run.person);
  const def = PROJECTS[run.id];
  if (me.died !== null || sim.w.player.id !== me.id) {
    drop(sim, run);
    return;
  }
  // 上个月没拿主意的事，照稳妥的办法办。
  if (run.ask !== undefined && sim.w.month > run.ask.month) delete run.ask;
  if (me.captive !== null) return;
  if (def.occupies) {
    if (held(sim, me)) {
      if (me.activity?.kind === 'project') {
        me.activity = null;
        sim.emit('project_paused', [me.id], { project: run.id }, 2);
      }
      return;
    }
    me.activity = { kind: 'project', project: run.id, left: def.months - run.done - 1, total: def.months };
  }
  run.done += 1;
  if (run.done >= def.months) {
    drop(sim, run);
    const gain = reward(sim, me, run, run.quality, true);
    sim.emit('project_done', [me.id], { project: run.id, gain }, 2);
    return;
  }
  if (run.done >= run.next) {
    run.ask = { event: run.asked % def.events.length, month: sim.w.month };
    run.asked += 1;
    run.next = run.done + gap(sim, def);
    sim.emit('project_event', [me.id], { project: run.id }, 2);
  }
}

/** 开成的铺子和情报网。主人不再受控就停下。 */
function holdings(sim: Sim): void {
  const all = state(sim);
  const player = sim.w.player.id;
  all.shops = all.shops.filter((item) => sim.person(item.owner).died === null);
  all.nets = all.nets.filter((item) => sim.person(item.owner).died === null);
  for (const shop of all.shops) {
    if (shop.owner !== player || sim.w.month % 3 !== 0) continue;
    const coins = move(sim.settlement(shop.town).stock, sim.person(shop.owner), shop.income);
    if (coins > 0) sim.emit('project_income', [shop.owner], { coins });
  }
  for (const net of all.nets) {
    if (net.owner !== player || sim.w.month % net.income !== 0) continue;
    const me = sim.person(net.owner);
    const others = sim.living.filter((item) => item.id !== me.id && !sim.minor(item)).sort((a, b) => effective(b, 'foc') - effective(a, 'foc') || a.id - b.id).slice(0, 20);
    if (others.length === 0) continue;
    const target = sim.pick('project', others);
    record(sim, target.id, target.techniques, true);
    sim.emit('project_report', [me.id, target.id], {}, 2);
  }
}

export function projectsMonth(sim: Sim): void {
  if (sim.w.projects === undefined) return;
  for (const run of [...sim.w.projects.running]) advanceRun(sim, run);
  holdings(sim);
}
