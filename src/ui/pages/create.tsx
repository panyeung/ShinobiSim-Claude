import type { ComponentChildren, JSX } from 'preact';
import { useState } from 'preact/hooks';
import { SKILLS, type Skill, type World } from '../../engine/types';
import { ageOf, ADULT, present } from '../../engine/sim';
import { CREATION_POINTS, creationCost, GRADE_COST, eligibleCouples, type Protagonist } from '../../engine/commands';
import { AVERAGE, TALENTS, TRAITS, type Trait } from '../../engine/systems/talent';
import { Portrait } from '../doll';
import { leave, set } from '../store';
import { ageText, ATTR, CHAKRA, SKILL } from '../text';
import { Button, Do, Fold, NumberField, Section, Select, TextField, useWorld } from '../parts';

/** 开局那个月还没定下主角时，先只显示选人这一屏。剧本自带主角，选了旁观则没有主角。 */
export const choosingStart = (world: World): boolean =>
  world.month === world.startMonth && !world.player.chosen && world.scenario === null && world.player.id !== null;

const WAYS = [
  ['pick', '选一个人', '接手世上一个已经成年的人。'],
  ['child', '从童年开始', '从六岁过起，十六岁行成年礼。'],
  ['random', '从出生开始', '做某一家刚出生的孩子。'],
  ['balanced', '平衡自定', `自己定天赋和经验，限 ${CREATION_POINTS} 点。`],
  ['unrestricted', '自由自定', '不限点数，存档会永久做标记。'],
] as const;
type Way = (typeof WAYS)[number][0];

export function StartScreen(): JSX.Element {
  const { world, sim, content, names, all } = useWorld();
  const preset = world.player.id!;
  const [way, setWay] = useState<Way | null>(null);
  const [nation, setNation] = useState(world.people[preset].nation ?? '');
  const inNation = (id: number): boolean => nation === '' || world.people[id].nation === nation;
  const grown = (id: number): boolean => ageOf(world, world.people[id]) >= ADULT && ageOf(world, world.people[id]) <= 420;
  const couples = eligibleCouples(sim).filter((item) => inNation(item.a));
  const candidates = sim.living.filter((person) => present(person) && inNation(person.id) && grown(person.id));
  const [picked, setPicked] = useState(preset);
  // 只能接手筛选结果里实际显示的人。空列表时不沿用上次选中的人。
  const candidate = candidates.find((item) => item.id === picked) ?? candidates[0];
  const [couple, setCouple] = useState<number>(-1);
  // 两种方式的年龄和经验上限不同，切换时各自保留本页的输入。
  const draft = () => ({ name: '', clan: world.people[preset].clan ?? content.clans[0].id, age: 216, talent: Object.fromEntries([...SKILLS, ...TRAITS].map((key) => [key, AVERAGE])) as Record<Skill | Trait, number>, skills: {} as Partial<Record<Skill, number>>, bloodline: null as string | null });
  const balanced = useState(draft);
  const unrestricted = useState(draft);
  const free = way === 'unrestricted';
  const [made, setMade] = free ? unrestricted : balanced;
  const custom: Extract<Protagonist, { mode: 'balanced' | 'unrestricted' }> = { mode: free ? 'unrestricted' : 'balanced', ...made };

  const changeNation = (value: string): void => {
    setNation(value);
    setCouple(-1);
  };
  const birthNation = (): JSX.Element => (
    <Select label="出生国" value={nation} options={[['', '不限'] as const, ...world.nations.map((item) => [item.id, item.name] as const)]} onChange={changeNation} />
  );
  const empty = (what: string): JSX.Element => (
    <div class="actions">
      <p role="status">这里没有{what}。</p>
      {nation !== '' && <Button onClick={() => changeNation('')}>不限出生国</Button>}
    </div>
  );
  const preview = (id: number): JSX.Element => {
    const person = world.people[id];
    return (
      <div class="start-preview">
        <Portrait person={person} size={84} seen={all} exact={all} />
        <div>
          <strong>{person.name}</strong>
          <p>{ageText(ageOf(world, person))}，{names.clan(person.clan)}</p>
          <p>{names.place(person.loc)}</p>
        </div>
      </div>
    );
  };
  const family = (mode: 'child' | 'random'): JSX.Element => (
    <>
      {birthNation()}
      {couples.length === 0 ? empty('可选的父母') : <>
        <Select label="父母" value={couple} options={[[-1, '交给命运'] as const, ...couples.map((item) => [item.a, `${names.person(item.a)}与${names.person(item.b)}`] as const)]} onChange={setCouple} />
        <Do command={{ type: 'createProtagonist', protagonist: { mode, couple: couple !== -1 ? couple : nation === '' ? null : couples[world.people.length % couples.length].a } }} tone="main">{mode === 'child' ? '从六岁开始' : '出生'}</Do>
      </>}
    </>
  );

  const form = (): JSX.Element => (
    <>
      {free ? <p class="muted">不受点数限制，存档会永久标记为「自由自定」。</p> : <>
        <p class="points" role="status">已用 {creationCost(custom)} / {CREATION_POINTS} 点</p>
        <p class="muted">天赋每高出 B 一档花 {GRADE_COST} 点，低于 B 不返点；技能经验与血脉也要花费点数。</p>
      </>}
      <div class="grid">
        <TextField label="姓名" value={made.name} max={20} onChange={(name) => setMade({ ...made, name })} />
        <Select label="家族" value={made.clan} options={content.clans.map((item) => [item.id, item.name] as const)} onChange={(clan) => setMade({ ...made, clan })} />
        <Select label="血脉" value={made.bloodline ?? ''} options={[['', '无'] as const, ...content.bloodlines.map((item) => [item.id, item.name] as const)]} onChange={(value) => setMade({ ...made, bloodline: value === '' ? null : value })} />
        <NumberField label="年龄（月）" value={made.age} min={free ? 72 : 216} max={free ? 720 : 360} hint={ageText(made.age)} onChange={(age) => setMade({ ...made, age })} />
      </div>
      <Fold id="create-talent" title="天赋（不改就都是 B）">
        <div class="grid">
          {[...SKILLS, ...TRAITS].map((key) => <Select key={key} label={`${{ ...SKILL, ...ATTR, ...CHAKRA }[key]}天赋`} value={made.talent[key]} options={TALENTS.map((letter, grade) => [grade, letter] as const)} onChange={(grade) => setMade({ ...made, talent: { ...made.talent, [key]: grade } })} />)}
        </div>
      </Fold>
      <Fold id="create-skills" title="技能经验（不填就是零）">
        <div class="grid">
          {SKILLS.map((skill) => <NumberField key={skill} label={`${SKILL[skill]}经验`} value={made.skills[skill] ?? 0} min={0} max={free ? 10000 : 300} step={10} onChange={(value) => setMade({ ...made, skills: { ...made.skills, [skill]: value } })} />)}
        </div>
      </Fold>
      <Do command={{ type: 'createProtagonist', protagonist: custom }} tone="main">创造此人</Do>
    </>
  );

  const body: Record<Way, () => ComponentChildren> = {
    pick: () => (
      <>
        {birthNation()}
        {candidate === undefined ? empty('可接手的成年人') : <>
          <Select label="人物" value={candidate.id} options={candidates.map((item) => [item.id, `${item.name}，${ageText(ageOf(world, item))}，${names.clan(item.clan)}，${names.place(item.loc)}`] as const)} onChange={setPicked} />
          {preview(candidate.id)}
          <div class="actions">
            <Do command={{ type: 'selectStart', person: candidate.id }} tone="main">成为此人</Do>
            <Button tone="plain" onClick={() => set({ person: candidate.id })}>查看此人</Button>
          </div>
        </>}
      </>
    ),
    child: () => <><p class="muted">大约每半年有一件自己拿主意的事。未成年时只接干活的差事。</p>{family('child')}</>,
    random: () => family('random'),
    balanced: form,
    unrestricted: form,
  };

  return (
    <main class="page narrow start">
      <Section title="你是谁？" aside={<Button tone="plain" onClick={leave}>回到主菜单</Button>}>
        <p class="muted">只能在开局决定一次。可以用预选人物，也可以在下方另选。</p>
        {preview(preset)}
        <Do command={{ type: 'selectStart', person: preset }} tone={way === null ? 'main' : 'plain'}>直接用{names.person(preset)}开始</Do>
      </Section>
      {WAYS.map(([key, title, note]) => (
        <section key={key} class="section way">
          <h2><button type="button" aria-expanded={way === key} onClick={() => setWay(way === key ? null : key)}><strong>{title}</strong><small>{note}</small><span aria-hidden="true">{way === key ? '收起' : '展开'}</span></button></h2>
          {way === key && body[key]()}
        </section>
      ))}
      <div class="actions"><Do command={{ type: 'observe' }} tone="plain">不扮演任何人，只做旁观者</Do></div>
    </main>
  );
}
