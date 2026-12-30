import { ageOf, ADULT } from '../engine/sim';
import { AXES, SKILLS, type GameEvent, type Person } from '../engine/types';
import { lifeDef, lifeOption } from '../engine/life';
import type { PhraseKey } from './phrases';
import { AXIS, epilogueText, eventText, fill, monthText, people, plain, say, SKILL, type Names, type Part } from './text';

/** 一生的一年。做过选择、有过回响的年份在线上缝得长一些。 */
export type Stitch = 'plain' | 'choice' | 'echo';
/** 大事年表的一年；age 是这一年里的年纪。 */
export interface Annal { year: number; age: number; lines: Part[][] }
/** verdict：去世后按经历写的几句评语，在世者为空。 */
export interface Biography { name: string; years: string; paragraphs: Part[][]; annals: Annal[]; verdict: Part[]; thread: Stitch[] }

const DIGITS = '零一二三四五六七八九';
/** 0 至 999 的中文数字。寿命可以调长，年纪会过二百。 */
export function han(value: number): string {
  if (value >= 100) {
    const rest = value % 100;
    return `${DIGITS[Math.floor(value / 100)]}百${rest === 0 ? '' : rest < 10 ? `零${DIGITS[rest]}` : `${rest < 20 ? '一' : ''}${han(rest)}`}`;
  }
  const [tens, ones] = [Math.floor(value / 10), value % 10];
  return tens === 0 ? DIGITS[ones] : `${tens === 1 ? '' : DIGITS[tens]}十${ones === 0 ? '' : DIGITS[ones]}`;
}
const count = (value: number, unit: string): string => `${value === 2 ? '两' : han(Math.min(999, value))}${unit}`;

/** 由此人主导的事件各有多值得写。没有列出的不写，留在编年史里。 */
const WORTH: Record<string, number> = {
  nation_formed: 100, village_founded: 96, creature_slain: 94, knowledge_invented: 92, knowledge_refined: 88, ruin_opened: 92, awakening: 90, kage_named: 98, kage_taken: 98, peace_signed: 80, treaty_torn: 84, peace_mission: 52, vassal_made: 86, vassal_ended: 85, nation_rose: 90, nation_fell: 90, alliance_formed: 86, alliance_ended: 85, clan_leader: 84, branch_founded: 82, branch_mark: 66, clan_elder: 68, clan_challenge: 56, clan_forced: 82, clan_vote: 80, clan_guest: 58, clan_founded: 96, clan_war: 74, clan_clash: 40, clan_peace: 66, clan_allied: 56, office_filled: 80, office_taken: 84, couple_formed: 82,
  institution_founded: 78, artifact_found: 76, captured: 74, realm_entered: 66, pact_made: 64, life_echo: 62, technique_learned: 54, combo_learned: 56, accompany_started: 28, heir_pupil: 68, legacy_passed: 74, pupil_honor: 58, breakthrough_open: 36, breakthrough_made: 60, breakthrough_missed: 34, school_founded: 66, school_hired: 44, school_left: 30, school_graduated: 56, school_policy: 58, squad_joined: 52, squad_left: 50, exam_champion: 72, exam_snatch: 46, life_choice: 52, story_ended: 70,
  anbu_joined: 70, anbu_exposed: 80, root_founded: 82, rogue_declared: 82, beast_sealed: 86, kin_learned: 62, kin_exposed: 78, medical_fame: 72, masterwork: 80, craft_rank: 58, ranking_prize: 66, gang_formed: 72, war_summons: 58, qualified: 40, promoted: 56, talent_raised: 48, blood_awakened: 89, blood_revealed: 70, teaching_finished: 38, escape_succeeded: 60,
  sentenced: 78, wish_fulfilled: 68, person_found: 56, mediated: 56, infiltrated: 58, road_ambush: 48,
};
/** 由旁人主导、但属于此人一生的事件：此人在 who 中的位置。 */
const SECOND = new Set(['couple_formed', 'teaching_finished', 'captured', 'sentenced']);

/** away：最后说到的是旁人，下一句要重新点明主语。 */
interface Moment { event: GameEvent; score: number; parts: Part[]; away?: boolean }
const same = (part: Part | undefined, id: number): boolean => typeof part === 'object' && part.person === id;

/** 把一条事件改写成以此人为主语的句子；不值得写的返回 null。 */
function moment(names: Names, person: Person, event: GameEvent): Moment | null {
  const { type, who, data } = event;
  const me: Part = { person: person.id };
  const at = who.indexOf(person.id);
  if (type === 'combat') {
    const sides = data.sides as number[][];
    if (data.mode !== 'hostile' || at < 0) return null;
    const mine = sides[0].includes(person.id) ? 0 : 1;
    const won = data.result === 'draw' ? 0 : (data.result === 'win') === (mine === 0) ? 1 : -1;
    const killed = (data.killed as number[]).filter((id) => sides[1 - mine].includes(id));
    const key = data.result === 'escaped' ? 'story.fight_escaped' : won === 0 ? 'story.fight_draw' : won > 0 ? 'story.fight_win' : 'story.fight_lose';
    const foes: Part[] = [{ person: sides[1 - mine][0] }, sides[1 - mine].length > 1 ? '等人' : ''];
    const deaths = killed.length > 0 ? ['，', ...say('event.combat_deaths', event.id, { dead: { person: killed[0] } })] : [];
    return { event, score: 72 + killed.length * 12, parts: [...say(key, event.id, { me, place: names.place(data.province), other: foes }), ...deaths, '。'], away: killed.length > 0 };
  }
  const score = WORTH[type];
  if (score === undefined || at < 0 || (at > 0 && !(at === 1 && SECOND.has(type)))) return null;
  if (type === 'captured' && at === 1) return { event, score, parts: say('story.captor', event.id, { me, other: { person: who[0] } }) };
  if (type === 'sentenced' && at === 1) return { event, score, parts: say('story.arrest', event.id, { me, other: { person: who[0] }, town: names.settlement(data.settlement) }) };
  if (type === 'mediated' && data.done !== true) return null;
  if (type === 'couple_formed') return { event, score, parts: say('event.couple_formed', event.id, { me, other: { person: who[1 - at] } }) };
  if (type === 'teaching_finished') return at === 0 ? null : { event, score, parts: say('story.learned', event.id, { me, other: { person: who[0] }, skill: SKILL[data.skill as keyof typeof SKILL] }) };
  if (type === 'life_choice' && lifeDef(names.content, String(data.event))?.kind === 'road') return null;
  if (type === 'life_choice') return { event, score, parts: fill(lifeOption(names.content, String(data.event), String(data.option))?.past ?? '', { me, other: who[1] === undefined ? undefined : { person: who[1] }, thing: names.thing(data.about) }) };
  if (type === 'kage_taken' && at !== 0) return null;
  if (type === 'office_taken') return at === 0 ? { event, score, parts: say('story.office', event.id, { me, town: names.settlement(data.settlement) }) } : null;
  if (type === 'office_filled') return { event, score, parts: say('story.office', event.id, { me, town: names.settlement(data.settlement) }) };
  if (type === 'qualified') {
    // 只写每个行当里走到的最高一级。
    const top = person.careers.find((item) => item.career === data.career)?.rank ?? 0;
    return Number(data.rank) < top ? null : { event, score: score + 8 * Number(data.rank), parts: eventText(names, event) };
  }
  if (type === 'story_ended') {
    const epilogue = epilogueText(event, names);
    return { event, score, parts: [...eventText(names, event), ...epilogue], away: epilogue.length > 0 };
  }
  // 自己领会的招式人人都有，秘传才值得写。
  return { event, score: type === 'technique_learned' && data.from === null ? 26 : score, parts: eventText(names, event) };
}

/** 每个阶段挑出最值得写的几件，同类的事越多越不稀奇。 */
function select(moments: readonly Moment[], limit: number): Moment[] {
  const seen: Record<string, number> = {};
  const ranked = [...moments].sort((a, b) => b.score - a.score || a.event.id - b.event.id)
    .map((item) => {
      const times = (seen[item.event.type] = (seen[item.event.type] ?? 0) + 1);
      return { item, score: item.score - (times - 1) * (item.event.type.startsWith('life_') ? 5 : 16) };
    });
  return ranked.filter(({ score }) => score > 24).sort((a, b) => b.score - a.score || a.item.event.id - b.item.event.id).slice(0, limit).map(({ item }) => item).sort((a, b) => a.event.id - b.event.id);
}

/** 进年表的事：只写此人领头的。 */
const ANNAL = new Set(('newcomer death nation_formed village_founded creature_slain knowledge_invented awakening blood_awakened blood_revealed kage_named kage_taken kage_refused nation_rose nation_fell '
  + 'clan_leader clan_founded branch_founded office_filled office_taken resigned promoted qualified talent_raised exam_champion school_graduated squad_joined heir_pupil legacy_passed '
  + 'peace_signed peace_mission treaty_torn anbu_joined anbu_left anbu_exposed root_founded root_joined root_left rogue_declared rogue_cleared nationality_changed kin_learned kin_exposed art_learned medical_fame craft_rank masterwork workshop_opened secret_devised '
  + 'ranking_prize beast_sealed beast_loose war_summons war_return gang_formed gang_head gang_joined artifact_found pact_made wish_fulfilled escape_succeeded').split(' '));
/** 此人不领头也算自己的大事。 */
const SHARED = new Set(['birth', 'couple_formed', 'root_exposed', 'beast_fought', 'beast_taken', 'war_battle']);

/** 按年份列出一生的大事。只从记下的事件里取，所以密事只有记给玩家的那些。 */
function annals(names: Names, person: Person, own: readonly GameEvent[]): Annal[] {
  const out: Annal[] = [];
  const said = new Set<string>();
  const teachers = new Set<number>();
  // 每个榜只在头一回上榜和名次进步时记。
  const best = new Map<string, number>();
  let named = false;
  for (const event of own) {
    const { type, who } = event;
    const at = who.indexOf(person.id);
    let parts: Part[] | null = null;
    if (type === 'combat') {
      // 只记出了人命的交手。
      if ((event.data.killed as number[]).length > 0) parts = moment(names, person, event)?.parts ?? null;
    } else if (type === 'teaching_finished') {
      // 同一位师父只记头一回。
      if (at === 1 && !teachers.has(who[0])) parts = moment(names, person, event)?.parts ?? null;
      if (at === 1) teachers.add(who[0]);
    } else if (type === 'captured' || type === 'sentenced' || type === 'qualified' || type === 'office_taken' || type === 'kage_taken') {
      parts = moment(names, person, event)?.parts ?? null;
    } else if (type === 'ranking_prize') {
      const board = `${String(event.data.board)} ${String(event.data.nation ?? '')}`;
      const place = Number(event.data.place);
      if (at === 0 && place < (best.get(board) ?? Infinity)) {
        best.set(board, place);
        parts = eventText(names, event);
      }
    } else if (type === 'war_battle') parts = ['阵中亲历：', ...eventText(names, event)];
    else if (SHARED.has(type) || (at === 0 && ANNAL.has(type))) parts = eventText(names, event);
    if (parts === null || parts.length === 0) continue;
    const text = plain(names.world, parts);
    if (said.has(text)) continue;
    said.add(text);
    const year = Math.floor(event.month / 12) + 1;
    if (out.at(-1)?.year !== year) out.push({ year, age: Math.max(0, Math.floor((event.month - person.born) / 12)), lines: [] });
    const { lines } = out.at(-1)!;
    // 同一年里接连说自己时，省去主语。
    const about = same(parts[0], person.id);
    lines.push(about && named && lines.length > 0 ? parts.slice(1) : parts);
    named = about;
  }
  return out;
}

/** 评语最多几句。 */
const VERDICTS = 3;
function judge(person: Person, own: readonly GameEvent[], children: number, pupils: number): Part[] {
  const did = (...types: string[]): boolean => own.some((event) => event.who[0] === person.id && types.includes(event.type));
  const kills = own.reduce((sum, event) => {
    if (event.type !== 'combat' || event.data.mode !== 'hostile') return sum;
    const sides = event.data.sides as number[][];
    const foes = sides[sides[0].includes(person.id) ? 1 : 0];
    return sum + (event.data.killed as number[]).filter((id) => foes.includes(id)).length;
  }, 0);
  const marks: [boolean, PhraseKey][] = [
    [did('kage_named', 'kage_taken'), 'story.verdict_kage'],
    [did('beast_sealed'), 'story.verdict_beast'],
    [did('kin_learned', 'kin_exposed'), 'story.verdict_kinjutsu'],
    [did('anbu_joined', 'root_joined', 'root_founded'), 'story.verdict_shadow'],
    [did('rogue_declared'), 'story.verdict_rogue'],
    [did('medical_fame'), 'story.verdict_healer'],
    [did('masterwork'), 'story.verdict_smith'],
    [kills >= 3, 'story.verdict_fighter'],
    [did('war_summons', 'war_return'), 'story.verdict_war'],
    [pupils >= 2, 'story.verdict_teacher'],
    [children >= 2, 'story.verdict_family'],
  ];
  const keys = marks.filter(([met]) => met).map(([, key]) => key).slice(0, VERDICTS);
  return (keys.length === 0 ? ['story.verdict_quiet' as const] : keys).flatMap((key) => say(key, person.id, { me: { person: person.id } }));
}

const FAME = (value: number): PhraseKey =>
  (value >= 200 ? 'story.fame_high' : value >= 60 ? 'story.fame_good' : value > -60 ? 'story.fame_none' : value > -200 ? 'story.fame_bad' : 'story.fame_worst');
const list = (ids: readonly number[], max = 5): Part[] => [...people(ids.slice(0, max)), ...(ids.length > max ? ['等人'] : [])];

/** 由编年史和人生选择写成的一篇小传。同样的历史总是写出同样的文字。 */
export function biography(names: Names, events: readonly GameEvent[], person: Person): Biography {
  const { world } = names;
  const { id } = person;
  const me: Part = { person: id };
  const own = events.filter((event) => event.who.includes(id));
  const years = (month: number): number => Math.max(0, Math.floor((month - person.born) / 12));
  const paragraphs: Part[][] = [];

  // 出身
  const birth = own.find((event) => event.type === 'birth' && event.who[0] === id);
  const arrival = own.find((event) => event.type === 'newcomer');
  const clan = person.clan === null ? '' : `，是${names.clan(person.clan)}的人`;
  const opening: Part[] = birth !== undefined ? say('story.born_here', id, { me, when: monthText(person.born), place: names.place(birth.data.province), clan }) : say('story.born_before', id, { me, clan });
  if (person.parents.length > 0) opening.push(...say('story.parents', id, { parents: person.parents.flatMap((item, index): Part[] => (index === 0 ? [{ person: item }] : ['与', { person: item }])) }));
  if (arrival !== undefined) opening.push(...say('story.arrival', id, { when: monthText(arrival.month), town: names.settlement(arrival.data.settlement) }));
  if (person.bloodline !== null) opening.push(...say('story.bloodline', id, { blood: names.bloodline(person.bloodline) }));
  paragraphs.push(opening);

  // 少年、壮年、晚年各一段
  const moments = own.map((event) => moment(names, person, event)).filter((item): item is Moment => item !== null && item.parts.length > 0);
  const stages = [[0, ADULT, 3], [ADULT, 600, 7], [600, Infinity, 4]].map(([from, to, limit]) => {
    const inside = moments.filter((item) => item.event.month - person.born >= from && item.event.month - person.born < to);
    return { inside, chosen: select(inside, limit) };
  });
  // 写到回响时，一定也写当年的那次选择，否则读不懂。
  const causes = new Set(stages.flatMap(({ chosen }) => chosen).filter(({ event }) => event.type === 'life_echo').map(({ event }) =>
    moments.findLast((item) => item.event.type === 'life_choice' && item.event.id < event.id && item.event.data.event === event.data.event && item.event.data.option === event.data.option && (event.data.other !== true || item.event.who[1] === event.who[1]))));
  let last = -1;
  let step = 0;
  for (const { inside, chosen: picked } of stages) {
    const chosen = inside.filter((item) => picked.includes(item) || causes.has(item));
    const text: Part[] = [];
    let named = false;
    for (const { event, parts, away } of chosen) {
      const age = years(event.month);
      const gap = age - last;
      const lead = gap === 0 && last >= 0 ? say('story.same_year', event.id, {}) : gap === 1 && last >= 0 ? say('story.next_year', event.id, {})
        : last < 0 || gap > 12 || step % 2 === 0 ? say('story.age', event.id, { age: han(age) }) : say('story.later', event.id, { gap: count(gap, '年') });
      step += 1;
      last = age;
      const about = same(parts[0], id);
      text.push(...lead, '，', ...(about && named ? parts.slice(1) : parts));
      // 上一句说的是旁人时，下一句重新点明主语。
      named = about && away !== true;
    }
    if (text.length > 0) paragraphs.push(text);
  }

  // 一生的账
  const partners = own.filter((event) => event.type === 'couple_formed').map((event) => event.who.find((item) => item !== id)!);
  const children = world.people.filter((item) => item.parents.includes(id)).map((item) => item.id);
  const pupils = world.mentors.filter((link) => link.startsWith(`${id}>`)).map((link) => Number(link.split('>')[1])).filter((item) => !children.includes(item));
  const contracts = own.filter((event) => event.type === 'contract_completed').length;
  const best = SKILLS.reduce((a, b) => (person.skills[b] > person.skills[a] ? b : a));
  const sum: Part[] = [];
  const tell = (...parts: Part[]): void => void sum.push(...(sum.length === 0 ? [me as Part] : []), ...parts);
  if (person.skills[best] >= 100) tell(...say('story.best_skill', id, { skill: SKILL[best] }));
  if (contracts > 0) tell(...say('story.contracts', id, { count: count(contracts, '份') }));
  if (children.length > 0) tell(...say('story.children', id, { count: count(children.length, '个'), names: list(children) }));
  else if (partners.length > 0) tell(...say('story.childless', id, {}));
  if (pupils.length > 0) tell(...say('story.pupils', id, { count: count(pupils.length, '名'), names: list(pupils) }));
  const traits = AXES.map((axis) => ({ axis, lean: person.temper[axis] - 5000 })).filter((item) => Math.abs(item.lean) >= 1500).sort((a, b) => Math.abs(b.lean) - Math.abs(a.lean)).slice(0, 2);
  if (traits.length > 0) tell(...say('story.nature', id, { traits: traits.map((item) => AXIS[item.axis][item.lean > 0 ? 1 : 0]).join('，又') }));
  if (sum.length > 0) paragraphs.push(sum);

  // 结尾
  const age = ageOf(world, person);
  if (person.died === null) paragraphs.push(say('story.unfinished', id, { me, age: han(Math.floor(age / 12)) }));
  else {
    const when = monthText(person.died);
    const closing = age < 12 ? say('story.end_infant', id, { when, me, cause: person.cause === 'executed' ? '被处死' : person.cause === 'combat' ? '死于战斗' : person.cause === 'illness' ? '因病去世' : '寿终' })
      : person.cause === 'executed' ? [`${when}，`, me, `以间谍罪被处死，年${han(Math.floor(age / 12))}岁。`] : say(person.cause === 'combat' ? 'story.end_combat' : person.cause === 'illness' ? 'story.end_illness' : 'story.end_age', id, { when, me, age: han(Math.floor(age / 12)) });
    const end: Part[] = [...closing, ...say('story.remembered', id, { fame: say(FAME(person.renown), id, {}) })];
    const next = own.find((event) => event.type === 'control_changed' && event.who[0] === id && event.who.length > 1);
    if (next !== undefined) end.push(...say('story.handed', id, { other: { person: next.who[1] } }));
    paragraphs.push(end);
  }

  const thread = Array.from({ length: Math.max(1, Math.floor(age / 12) + 1) }, (): Stitch => 'plain');
  for (const event of own) {
    if (event.who[0] !== id || (event.type !== 'life_choice' && event.type !== 'life_echo')) continue;
    const at = years(event.month);
    if (at < thread.length && thread[at] !== 'choice') thread[at] = event.type === 'life_choice' ? 'choice' : 'echo';
  }
  const born = birth === undefined ? '编年史之前' : monthText(person.born);
  const verdict = person.died === null ? [] : judge(person, own, children.length, pupils.length);
  return { name: person.name, years: person.died === null ? `${born}出生` : `${born}至 ${monthText(person.died)}`, paragraphs, annals: annals(names, person, own), verdict, thread };
}

export const biographyText = (names: Names, bio: Biography): string => [bio.name, bio.years, '', ...[...bio.paragraphs, ...(bio.verdict.length > 0 ? [bio.verdict] : [])].map((parts) => plain(names.world, parts))].join('\n');
export const annalsText = (names: Names, bio: Biography): string =>
  bio.annals.map(({ year, age, lines }) => `${year} 年（${age} 岁）${lines.map((parts) => plain(names.world, parts)).join('')}`).join('\n');

/** 受控过的先人：他们的一生你都知道。 */
export const lived = (events: readonly GameEvent[]): Set<number> =>
  new Set(events.filter((event) => event.type === 'protagonist' || event.type === 'control_changed').flatMap((event) => event.who));
