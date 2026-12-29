import { z } from 'zod';
import { AXES, SKILLS } from '../engine/types';
import { CASTS, OCCASION_OF, OCCASIONS, type LifeDef, type LifeEffects, type Occasion, SEASONS } from '../engine/life';
import type { Condition } from '../engine/systems/rules';
import { conditionSchema } from './condition';
import { ID_MAX, existing, giftsIn, missingGifts, missingThings, NO_THINGS, thingName, type ThingKind, type Things } from './things';

/**
 * 人生事件的格式。内置事件（content/life/）与模组用同一套，内置的多几种后果和登门的事。
 */
const text = (max: number) => z.string().min(1).max(max);
const localName = z.string().regex(/^[a-z0-9-]{1,48}$/);
export const amount = (max: number) => z.int().min(-max).max(max);
const optional = <T extends z.ZodType>(shape: T) => shape.optional();
const axes = (max: number) => z.partialRecord(z.enum(AXES), amount(max));
const bond = z.partialRecord(z.enum(['trust', 'affection', 'fear', 'obligation', 'rivalry']), amount(3000));

const effectShape = {
  temper: optional(axes(400)), renown: optional(amount(100)), mine: optional(bond), theirs: optional(bond),
  coins: optional(z.strictObject({ with: z.enum(['other', 'town']), pay: amount(5) })), energy: optional(z.int().min(1).max(400)), hurt: optional(z.int().min(1).max(200)), stress: optional(amount(300)),
  xp: optional(z.strictObject({ skill: z.enum([...SKILLS, 'best', 'theirs']), amount: z.int().min(1).max(200) })), teach: optional(z.int().min(1).max(240)), care: optional(z.int().min(1).max(300)),
  learn: optional(z.string().min(1).max(ID_MAX)), artifact: optional(z.string().min(1).max(ID_MAX)), news: optional(z.string().min(1).max(ID_MAX)),
};
export const fullShape = {
  detour: optional(z.literal(true)),
  ...effectShape, hurt: optional(z.int().min(1).max(400)), renown: optional(amount(200)), otherTemper: optional(axes(400)), bond: optional(z.enum(['master', 'pupil'])), heal: optional(z.int().min(1).max(300)),
  wed: optional(z.literal(true)), mourn: optional(z.int().min(1).max(6)), reconcile: optional(z.literal(true)),
  kin: optional(amount(50)), sight: optional(amount(10)), mastery: optional(amount(50)), heat: optional(amount(20)), suspicion: optional(amount(20)),
  tame: optional(amount(60)), progress: optional(amount(2)), cover: optional(amount(10)), fund: optional(amount(5)),
};
const echoOf = <T extends z.ZodType>(effects: T) => ({
  after: z.int().min(1).max(240), spread: z.int().min(0).max(240), text: z.string().max(300), effects, next: optional(localName),
  alone: optional(z.strictObject({ text: text(300), effects })), legacy: optional(text(300)), aside: optional(z.literal(true)),
});
const optionOf = <T extends z.ZodType>(effects: T) => ({ id: localName, label: text(40), past: text(200), lean: axes(1600), effects });
const eventShape = {
  id: localName, title: text(40), body: text(500),
  from: z.int().min(0).max(1200), to: z.int().min(0).max(9999), every: z.int().min(12).max(1200).nullable(), cast: z.enum(CASTS).nullable(),
  on: optional(z.enum(Object.keys(OCCASIONS) as [Occasion, ...Occasion[]])), of: optional(z.string().min(1).max(ID_MAX)), when: optional(conditionSchema), chance: optional(z.int().min(1).max(10000)), dead: optional(z.literal(true)),
};

const modEffects = z.strictObject(effectShape);
export const modLife = z.strictObject({
  type: z.literal('life'), ...eventShape, kind: z.enum(['stage', 'moment', 'chain']),
  options: z.array(z.strictObject({ ...optionOf(modEffects), echo: optional(z.strictObject(echoOf(modEffects))) })).min(2).max(4),
});

const fullEffects = z.strictObject(fullShape);
export const builtinLife = z.strictObject({
  ...eventShape, kind: z.enum(['stage', 'moment', 'chain', 'visit', 'childhood', 'road']), known: optional(z.int().min(1).max(1000)),
  terrain: optional(z.array(z.string().min(1).max(8)).min(1)), season: optional(z.array(z.enum(SEASONS)).min(1)),
  options: z.array(z.strictObject({
    ...optionOf(fullEffects), reply: optional(localName), quiet: optional(z.literal(true)),
    echo: optional(z.strictObject({ ...echoOf(fullEffects), partner: optional(z.literal(true)) })),
  })).min(2).max(4),
});

type Known = readonly LifeDef[];
/** 登门的事总有登门的人；时机看它牵涉谁；后续事件看引出它的事。 */
export function involving(events: Known, event: LifeDef, path: readonly string[] = []): boolean {
  if (event.kind === 'visit') return true;
  if (event.kind === 'moment') return event.on !== undefined && OCCASIONS[event.on].other !== null;
  if (event.kind === 'stage' || event.kind === 'childhood' || event.kind === 'road') return event.cast !== null;
  const sources = events.filter((item) => item.options.some((option) => option.echo?.next === event.id));
  return sources.length > 0 && sources.every((item) => path.includes(item.id) || involving(events, item, [...path, event.id]));
}
/** {thing} 说的是哪一类东西；说不出是哪一样时为 null。后续事件说的就是引出它的那件事所说的。 */
export function naming(events: Known, event: LifeDef, path: readonly string[] = []): ThingKind | null {
  if (event.kind === 'moment') return event.on === undefined ? null : OCCASION_OF[event.on] ?? null;
  if (event.kind !== 'chain') return null;
  const sources = events.filter((item) => !path.includes(item.id) && item.id !== event.id && item.options.some((option) => option.echo?.next === event.id));
  const kinds = sources.map((item) => naming(events, item, [...path, event.id]));
  return kinds.length === 0 || kinds.includes(null) ? null : kinds[0];
}
/** 给作者看的例子里，{thing} 用哪个名字：写了 of 就是那一个，否则取同类里的第一个。 */
export function sampleThing(events: Known, event: LifeDef, own: Things = NO_THINGS): string | undefined {
  const kind = naming(events, event);
  return kind === null ? undefined : event.of === undefined ? existing(kind, own)[0].name : thingName(event.of, own);
}
export const reaching = (effects: LifeEffects): boolean =>
  effects.mine !== undefined || effects.theirs !== undefined || effects.teach !== undefined || effects.care !== undefined || effects.otherTemper !== undefined || effects.bond !== undefined || effects.wed === true || effects.coins?.with === 'other' || effects.xp?.skill === 'theirs' || effects.news !== undefined;

/** 八个系统的新后果只给内置内容用。每一项要写在哪一类事件里，lifeIssues 与 storyIssues 都会检查。 */
export type StorySystem = 'summon' | 'eye' | 'way' | 'spy' | 'tailed' | 'project' | 'cover' | 'gang';
const EFFECT_SYSTEM: Partial<Record<keyof LifeEffects, StorySystem>> = {
  kin: 'summon', sight: 'eye', mastery: 'way', heat: 'spy', suspicion: 'spy', tame: 'tailed', progress: 'project', cover: 'cover', fund: 'gang',
};
export const SYSTEM_NAMES: Record<StorySystem, string> = {
  summon: '通灵与仙术', eye: '瞳术与秘传', way: '专长路线与名刀众', spy: '情报与潜入', tailed: '尾兽', project: '长期项目', cover: '暗部与根', gang: '地下组织',
};
const SYSTEM_CONDITIONS: Record<StorySystem, readonly string[]> = {
  summon: ['has_summon', 'is_sage'], eye: ['has_eye'], way: ['has_way', 'has_blade'], spy: ['on_op', 'is_turned'], tailed: ['is_host'], project: ['has_project'], cover: ['in_anbu', 'in_root'], gang: ['in_gang', 'is_gang_head'],
};
const SYSTEM_OCCASIONS: Record<StorySystem, readonly Occasion[]> = {
  summon: ['summon_signed', 'summon_died', 'sage_made'],
  eye: ['eye_awakened', 'eye_advanced', 'eye_graft', 'secret_exposed'],
  way: ['way_joined', 'way_rank', 'blade_got', 'blade_lost'],
  spy: ['spy_exit', 'spy_blown', 'spy_caught', 'turn_accepted'],
  tailed: ['beast_sealed', 'beast_rampage', 'beast_survived'],
  project: ['project_started', 'project_done', 'project_stopped'],
  cover: ['anbu_joined', 'root_joined', 'anbu_mission', 'cover_blown'],
  gang: ['gang_joined', 'gang_head', 'gang_case', 'gang_disbanded'],
};
/** 条件树处处成立时，是否保证身在这个系统里。 */
export function conditionGuarantees(condition: Condition | undefined, system: StorySystem): boolean {
  if (condition === undefined) return false;
  if ('all' in condition) return condition.all.some((item) => conditionGuarantees(item, system));
  if ('any' in condition) return condition.any.every((item) => conditionGuarantees(item, system));
  if ('not' in condition) return false;
  return SYSTEM_CONDITIONS[system].some((key) => key in condition);
}
/** 这份后果用了哪些系统的新后果。 */
export function effectsSystems(effects: LifeEffects | undefined): StorySystem[] {
  if (effects === undefined) return [];
  const fields = Object.keys(EFFECT_SYSTEM) as (keyof LifeEffects)[];
  return [...new Set(fields.filter((field) => effects[field] !== undefined).map((field) => EFFECT_SYSTEM[field]!))];
}
function guarantees(item: LifeDef, system: StorySystem, events: Known, seen: ReadonlySet<string>): boolean {
  if (item.on !== undefined && SYSTEM_OCCASIONS[system].includes(item.on)) return true;
  if (conditionGuarantees(item.when, system)) return true;
  if (item.kind !== 'chain' || seen.has(item.id)) return false;
  const next = new Set(seen).add(item.id);
  const sources = events.filter((other) => other.options.some((option) => option.echo?.next === item.id));
  return sources.length > 0 && sources.every((other) => guarantees(other, system, events, next));
}

/** 一件人生事件的全部问题：文字里的人物要有着落，后果不能指向不存在的人，且总有一个不需要条件的选项。 */
export function lifeIssues(item: LifeDef, events: Known, own: Things = NO_THINGS): string[] {
  const out: string[] = [];
  const bad = (when: boolean, message: string): void => void (when && out.push(message));
  bad(item.from > item.to, '的最小年龄大于最大年龄');
  bad(item.kind === 'stage' && item.from < 84, '的最小年龄不能小于 84 个月，七岁以前不会遇到岔路');
  bad((item.kind === 'moment') !== (item.on !== undefined), item.kind === 'moment' ? '是由时机引出的（moment），要用 on 写明哪个时机' : '不是由时机引出的，不能写 on');
  const about = item.on === undefined ? undefined : OCCASION_OF[item.on];
  bad(item.of !== undefined && about === undefined, `的 of 只能与这些时机合用：${Object.keys(OCCASION_OF).join('、')}`);
  bad(item.of !== undefined && about !== undefined && !existing(about, own).some((entry) => entry.id === item.of), `的 of 写错了，没有「${item.of}」这样东西`);
  for (const issue of missingThings(item.when, own)) bad(true, `的 when 写错了，${issue}`);
  bad((item.dead === true) !== (item.on === 'bereaved'), item.on === 'bereaved' ? '牵涉的人已经去世，要写上 "dead": true' : '牵涉的人在世，不能写 dead');
  if (item.kind !== 'stage' && item.kind !== 'childhood' && item.kind !== 'road') bad(item.cast !== null, '的人物由前情决定，cast 要写 null');
  if (item.kind === 'chain') bad(!events.some((other) => other.options.some((option) => option.echo?.next === item.id)), '没有任何回响会引到它');
  const other = involving(events, item);
  const words = (value: string, where: string, allowed: readonly string[]): void => {
    for (const [, name] of value.matchAll(/\{([^{}]*)\}/g)) bad(!allowed.includes(name), `的${where}里不能用 {${name}}${name === 'other' ? '，因为没有牵涉别人' : name === 'thing' ? '，因为说不出是哪一样东西' : ''}`);
    bad(/[{}]/.test(value.replace(/\{[^{}]*\}/g, '')), `的${where}里有不成对的花括号`);
  };
  const reach = (effects: LifeEffects, where: string, involved: boolean): void => bad(!involved && reaching(effects), `的${where}影响另一个人，却没有牵涉别人`);
  const systemed = (effects: LifeEffects, where: string): void => {
    for (const [field, system] of Object.entries(EFFECT_SYSTEM) as [keyof LifeEffects, StorySystem][]) {
      if (effects[field] === undefined || guarantees(item, system, events, new Set())) continue;
      bad(true, `的${where}用了 ${field}，只能写在与「${SYSTEM_NAMES[system]}」有关的时机或条件已保证角色身在该系统的事件里`);
    }
  };
  const thing = naming(events, item) === null ? [] : ['thing'];
  const cast = other ? ['me', 'other', ...thing] : ['me', ...thing];
  words(item.body, '正文', cast);
  bad(new Set(item.options.map((option) => option.id)).size !== item.options.length, '的选项编号重复');
  bad(!item.options.some(({ effects }) => effects.energy === undefined && effects.coins === undefined && effects.mourn === undefined && effects.wed === undefined && giftsIn(effects).length === 0), '至少要有一个不耗能量、不涉及钱币、也不给招式文物的选项，否则可能没有路可选');
  for (const option of item.options) {
    const where = `选项「${option.label}」`;
    words(option.label, where, cast.slice(1));
    words(option.past, where, cast);
    reach(option.effects, where, other);
    systemed(option.effects, where);
    for (const issue of missingGifts(option.effects, own)) bad(true, `的${where}的 ${issue}`);
    if (option.reply !== undefined) bad(!events.some((entry) => entry.id === option.reply && (entry.kind === 'visit' || (entry.kind === 'stage' && entry.cast !== null))), `的${where}要由 ${option.reply} 回应，但没有这件登门的事`);
    const { echo } = option;
    if (echo === undefined) continue;
    bad(giftsIn(echo.effects).length + giftsIn(echo.alone?.effects).length > 0, `的${where}的回响不能给招式、文物或消息，要用 next 引出另一件事，写在那件事的选项里`);
    const involved = other && echo.aside !== true;
    // 旁人对玩家这样做时，没有点名的一方不会被记下，回响也就找不到人。
    bad(option.quiet === true && involved && !option.past.includes('{other}') && (echo.next !== undefined || echo.text.includes('{other}') || reaching(echo.effects)), `的${where}写了 quiet，past 又没有提到 {other}，回响就不能牵涉 {other}`);
    if (echo.next !== undefined) {
      bad(echo.aside === true, `的${where}的回响引出另一件事时，不能标为与对方无关`);
      bad(!events.some((entry) => entry.kind === 'chain' && entry.id === echo.next), `的${where}的回响引到了不存在的后续事件 ${echo.next}`);
    } else bad(echo.text === '', `的${where}的回响没有文字`);
    words(echo.text, `${where}的回响`, [...(involved ? ['me', 'other'] : ['me']), ...thing]);
    reach(echo.effects, `${where}的回响`, involved);
    systemed(echo.effects, `${where}的回响`);
    if (echo.legacy !== undefined) words(echo.legacy, `${where}留给后人的回响`, [...(involved ? ['me', 'other', 'from'] : ['me', 'from']), ...thing]);
    if (echo.alone !== undefined) {
      bad(!involved, `的${where}的回响与对方无关，不必另写对方已故的情形`);
      words(echo.alone.text, `${where}的回响`, ['me', 'other', ...thing]);
      systemed(echo.alone.effects, `${where}的回响`);
    }
  }
  return out;
}
