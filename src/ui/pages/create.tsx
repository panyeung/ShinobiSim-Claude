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
  const candidates = sim.living.filter((person) => present(person) && inNation(person.id) && grown(person.id)).slice(0, 60);
  const [person, setPerson] = useState(preset);
  const [couple, setCouple] = useState<number>(-1);
  const [made, setMade] = useState({ name: '', clan: world.people[preset].clan ?? content.clans[0].id, age: 216, talent: Object.fromEntries([...SKILLS, ...TRAITS].map((key) => [key, AVERAGE])) as Record<Skill | Trait, number>, skills: {} as Partial<Record<Skill, number>>, bloodline: null as string | null });
  const free = way === 'unrestricted';
  const custom: Extract<Protagonist, { mode: 'balanced' | 'unrestricted' }> = { mode: free ? 'unrestricted' : 'balanced', ...made };

  const birthNation = (): JSX.Element => (
    <Select label="出生国" value={nation} options={[['', '不限'] as const, ...world.nations.map((item) => [item.id, item.name] as const)]}
      onChange={(value) => {
        setNation(value);
        setCouple(-1);
        const first = sim.living.find((item) => present(item) && item.nation === value && grown(item.id));
        if (value !== '' && first !== undefined) setPerson(first.id);
      }} />
  );

  const family = (mode: 'child' | 'random'): JSX.Element => (
    <>
      {birthNation()}
      <Select label="父母" value={couple} options={[[-1, '交给命运'] as const, ...couples.map((item) => [item.a, `${names.person(item.a)}与${names.person(item.b)}`] as const)]} onChange={setCouple} />
      <Do command={{ type: 'createProtagonist', protagonist: { mode, couple: couple !== -1 ? couple : nation === '' || couples.length === 0 ? null : couples[world.people.length % couples.length].a } }} tone="main">{mode === 'child' ? '从六岁开始' : '出生'}</Do>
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
        <Select label="人物" value={person} options={candidates.map((item) => [item.id, `${item.name}，${ageText(ageOf(world, item))}，${names.clan(item.clan)}，${names.place(item.loc)}`] as const)} onChange={setPerson} />
        {world.people[person] !== undefined && <Portrait person={world.people[person]} size={96} seen={all} exact={all} />}
        <div class="actions">
          <Do command={{ type: 'selectStart', person }} tone="main">成为此人</Do>
          <Button tone="plain" onClick={() => set({ person })}>查看此人</Button>
        </div>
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
        <p>只能在开局决定一次。不想挑的话，系统预选了{names.person(preset)}。</p>
        <Do command={{ type: 'selectStart', person: preset }} tone="main">直接用{names.person(preset)}开始</Do>
      </Section>
      {WAYS.map(([key, title, note]) => (
        <section key={key} class="section way">
          <h2><button type="button" aria-expanded={way === key} onClick={() => setWay(way === key ? null : key)}><strong>{title}</strong><small>{note}</small></button></h2>
          {way === key && body[key]()}
        </section>
      ))}
      <div class="actions"><Do command={{ type: 'observe' }} tone="plain">不扮演任何人，只做旁观者</Do></div>
    </main>
  );
}
