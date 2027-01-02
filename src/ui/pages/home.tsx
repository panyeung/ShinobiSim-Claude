import { BidSection } from './gear';
import { SpoilsSection } from './spoils';
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ageOf, ADULT, energyCap, traveling, vitalityCap } from '../../engine/sim';
import { chakraMax } from '../../engine/systems/chakra';
import { biography } from '../biography';
import { Portrait } from '../doll';
import { JobLine, SceneLine } from '../lines-view';
import { Picture } from '../picture';
import { imageUrl } from '../images';
import { fundsFor, ransomPrice, YIELD_RENOWN } from '../../engine/systems/captivity';
import { contractOf } from '../../engine/systems/contracts';
import { livingCost, PLAYER_KEEP, wage } from '../../engine/systems/economy';
import { nextStep } from '../../engine/systems/jobs';
import { heirsOf } from '../../engine/systems/death';
import { wishTarget } from '../../engine/systems/legacy';
import { lifeDef } from '../../engine/life';
import { moot, topSkill } from '../../engine/systems/life';
import { ahead, LESSONS } from '../guide';
import { advance, getState, type HomeTab, problem, savePrefs, set, useStore } from '../store';
import type { Person } from '../model';
import { Messages, handleDecision } from './messages';
import { ResumePractice } from './practice';
import { currentReport, news, readNews, saveNews, type Entry } from '../news';
import { waiting } from '../todo';
import { activityText, ageText, contractText, escapeOdds, fill, goalText, healthText, lifeHint, monthText, plain, realmOf, renownText, spanText, wishParts, payNote } from '../text';
import { StoryPanel } from './story';
import { ProjectHome } from './projects';
import { FestivalSection } from './festival';
import { Button, Do, Explain, Facts, Meter, Observer, PersonLink, Section, Sentence, Stitches, useWorld } from '../parts';
import { momentOf, packOf } from '../image-spec';
import { Council } from './branch';
import { Glossary } from './glossary';
import { Summons } from './duty';
import { Parleys } from './peace';
import { Challenged } from './feud';
import { ExamSection } from './exam';
import { BeastHome } from './tailed';
import { AnbuHome } from './anbu';
import { SpyHome } from './espionage';
import { RootHome } from './root';
import { BeastOffer, BlackMarket, MyGang } from './underground';
import { SquadCall } from './squad';
import { BreakthroughCall } from './mentor';
import { TrainingReport } from './training';
import { OfficeWarning } from './office';

function Guide(): JSX.Element | null {
  const { prefs, game } = useStore();
  // 只从本剧本的指引里略去选人，不改本机记下的学习进度。
  const lessons = game?.world.scenario && game.world.player.id !== null ? LESSONS.filter((item) => item.id !== 'who') : LESSONS;
  const next = ahead(prefs.learned, 3, lessons);
  if (!prefs.guide || next.length === 0) return null;
  return (
    <Section title="头几步" aside={<><Explain title="头几步"><p>不必按顺序，做过就算。</p></Explain><Button tone="plain" onClick={() => savePrefs({ guide: false })}>不再显示</Button></>}>
      <p class="muted">已经会了 {lessons.filter((item) => prefs.learned.includes(item.id)).length} 件，共 {lessons.length} 件。</p>
      <ul class="rows">{next.map((item) => (
        <li key={item.id}><span><strong>{item.title}</strong><small>{item.why}</small></span>{item.page === 'home' ? <small>{item.go}</small> : <Button onClick={() => set({ page: item.page, ...(item.focus === undefined ? {} : { focus: item.focus }) })}>{item.go}</Button>}</li>
      ))}</ul>
    </Section>
  );
}

/** 角色一块：头像、状态、当前安排。 */
function Me({ me }: { me: Person }): JSX.Element {
  const { world, content, sim, names } = useWorld();
  const contract = contractOf(sim, me.id);
  const step = contract === undefined ? null : nextStep(sim, me, contract);
  // 要捉拿的人就在眼前。
  const quarry = contract?.goal.kind === 'capture' && world.people[contract.goal.person].loc === me.loc && !traveling(world.people[contract.goal.person]) && !traveling(me) ? contract.goal.person : null;
  const ransomShort = me.captive === null ? 0 : ransomPrice(sim, me) - fundsFor(sim, me, me.captive.by);
  const captor = me.captive === null ? undefined : world.people[me.captive.by];
  const heirs = heirsOf(sim, me.id);
  const heir = heirs.find((person) => person.id === world.player.heir) ?? heirs[0];
  const { charge } = world.player;
  const next = me.activity?.kind === 'train' ? realmOf(me.skills[me.activity.skill]).next : undefined;
  return (
    <Section title={me.name} id="my-condition" aside={<>
      <Explain title="状态">
        <p>休养、与合得来的人相处能减轻压力，苦修、战乱和手头拮据会加重。满 700 修习变慢，连着三个月满 900 会落下心病。</p>
        {ageOf(world, me) >= ADULT && <p>开销每季一次：基本生活费 {content.rules.livingCost} 钱，积蓄超过 {PLAYER_KEEP} 钱的部分每满 5 钱再加 1 钱，付给所在的镇子；赶路时只付一半，被囚或身在灵界时不用付，这几种时候都领不到工钱。工钱由镇库发：积蓄不足 2 钱时打零工、有公职或职位、有一门过硬的本领，各得 1 钱。</p>}
      </Explain>
      <Button tone="plain" onClick={() => set({ person: me.id })}>详细资料</Button>
    </>}>
      <SceneLine />
      <div class="with-doll"><Portrait person={me} size={168} seen exact />
      <div class="split">
        <div>
          <Meter label="生命" value={me.vitality} max={vitalityCap(me)} warn={me.vitality < 400} />
          <Meter label="能量" value={me.energy} max={energyCap(me)} />
          <Meter label="查克拉" value={me.chakra} max={chakraMax(me)} />
          <Meter label="压力" value={me.stress} max={1000} warn={me.stress >= 700} />
        </div>
        <Facts items={[
          ['年龄', ageText(ageOf(world, me))], ['所在', names.place(me.loc)], ['家族', names.clan(me.clan)], ['钱币', me.coins], ['每季', ageOf(world, me) < ADULT ? '还不用自己养活自己' : `开销 ${livingCost(sim, me)}，工钱至多 ${wage(sim, me)}`], ['名声', `${renownText(me.renown)}（${me.renown}）`], ['伤病', healthText(me)],
          ['继承人', heir === undefined ? '没有' : <PersonLink id={heir.id} />],
          ...(charge === null ? [] : [['遗愿', <Sentence parts={wishParts(names, charge.wish.kind, wishTarget(charge.wish))} />] as [string, JSX.Element]]),
        ]} />
      </div></div>
      {ageOf(world, me) < ADULT && (
        <div class="now">
          <div><strong>还是个孩子</strong><span>没有要紧事时可以一路过下去，遇到要自己拿主意的事会停下。童年能打的底子有限，长大后再往深里练。</span></div>
          <div class="actions"><Button tone="main" onClick={() => void advance(12)}>过到下一件事</Button></div>
        </div>
      )}
      <div class="now">
        <div><strong>{me.captive !== null ? `被${names.person(me.captive.by)}囚禁` : activityText(names, me.activity)}</strong>{captor !== undefined && <span>逃脱的成算 {escapeOdds(me, captor, sim.isPlayer(captor))}。</span>}{me.activity !== null ? <>
          <span>还剩 {me.activity.left} 个月{next && '，下一境是' + next[0]}。</span>
          <Stitches left={me.activity.left} total={me.activity.total} />
        </> : me.captive === null && <span>{world.player.assist.enabled ? '没有安排时，会按你定的方针行动。' : '先给自己安排点事，再推进时间。也可以在设置里开启代为打理。'}</span>}</div>
        <div class="actions">
          <Button onClick={() => set({ page: 'family', focus: 'tree' })}>查看族谱</Button>
          {me.captive !== null && <>
            <Do command={{ type: 'escape' }} tone="main">尝试逃脱</Do>
            <Do command={{ type: 'buyFreedom' }} confirm={`付 ${ransomPrice(sim, me)} 钱赎身？`}>赎身（{ransomPrice(sim, me)} 钱{ransomShort > 0 && `，还差 ${ransomShort}`}）</Do>
            <Do command={{ type: 'surrender' }} confirm={`向${names.person(me.captive.by)}认输？名声会降 ${YIELD_RENOWN}，还欠下人情。`} tone="bad">低头认输</Do>
          </>}
          {me.activity !== null && <Do command={{ type: 'cancelActivity' }} confirm={me.activity.kind === 'exam' ? '退出这次中忍考试？' : '放下手头的事？'}>{me.activity.kind === 'exam' ? '退出考试' : '停下'}</Do>}
          {me.activity === null && me.captive === null && <><Button onClick={() => set({ page: 'skills', focus: 'train' })}>修行</Button><Button onClick={() => set({ page: 'map' })}>出行</Button><Button onClick={() => set({ page: 'contracts', focus: 'contracts' })}>找活干</Button><Do command={{ type: 'rest', months: 3 }}>休养三个月</Do></>}
        </div>
      </div>
      {contract !== undefined && (
        <div class="now">
          <div><strong>{names.settlement(contract.issuer)}的{goalText(names, contract.goal)}合约</strong><span><Sentence parts={contractText(names, contract)} />。酬金 {contract.reward}{payNote(sim, contract.issuer, contract.reward, me)}，期限 {monthText(contract.deadline)}</span><JobLine contract={contract} /></div>
          <div class="actions">{step !== null && <Do command={{ type: 'pursueContract' }} tone="main">{step !== 'work' ? `动身去${names.place(step)}` : contract.goal.kind === 'patrol' ? '开始巡逻' : contract.goal.kind === 'mediate' ? '坐下来调解' : contract.goal.kind === 'errand' ? `开始${names.errand(contract.goal.errand)}` : '开始潜伏'}</Do>}{quarry !== null && <Do command={{ type: 'fight', mode: 'hostile', objective: 'capture', allies: [], enemies: [quarry] }} confirm={`动手捉拿${names.person(quarry)}？对方会记恨你。`} tone="main">动手捉拿</Do>}<Do command={{ type: 'abandonContract' }} confirm="放弃会失去发布方的信任。" tone="bad">放弃</Do></div>
        </div>
      )}
    </Section>
  );
}

const TABS: readonly (readonly [HomeTab, string])[] = [['todo', '待办'], ['news', '消息'], ['goals', '目标']];
/** 看过的那次推进结果。新的结果出来时先回到待办。 */
let seen: unknown = null;

function focusAfterAnswer(): void {
  const resume = document.querySelector<HTMLElement>('.decision-links button')
    ?? document.querySelector<HTMLElement>('.practice-next button') ?? document.getElementById('my-condition');
  if (resume) {
    if (resume.tagName !== 'BUTTON') resume.tabIndex = -1;
    resume.focus({ preventScroll: true });
    resume.scrollIntoView({ block: resume.tagName === 'BUTTON' ? 'center' : 'start' });
  }
}

export function HomePage(): JSX.Element {
  const { prefs, report: latest, focus } = useStore();
  const { game, world, content, sim, me, names, events } = useWorld();
  const report = currentReport(latest, world);
  const viewer = world.player.id;
  const items = useMemo(() => news(sim, events, report), [sim, events, report]);
  const [read, setRead] = useState(() => readNews(game.branch.key, viewer));
  const unread = items.filter(item => !read.has(item.key)).length;
  const mark = (entries: Entry[]) => {
    const next = new Set([...read, ...entries.map(item => item.key)]);
    setRead(next);
    saveNews(game.branch.key, viewer, next);
  };
  const scenario = content.scenarios.find((item) => item.id === world.scenario?.id);
  const pending = world.pending.filter((item) => item.person === me?.id);
  const roads = world.crossroads.filter((item) => item.person === me?.id && !moot(sim, item));
  const contract = me === null ? undefined : contractOf(sim, me.id);
  const tab = prefs.homeTab;
  const todo = me === null ? 0 : waiting(sim, content, me);
  // 只在普通开局的第一个月引路，决策、剧本与已经安排好的活动优先。
  const firstMonth = prefs.guide && !prefs.learned.includes('train') && world.month === world.startMonth
    && world.scenario === null && me !== null && todo === 0 && ageOf(world, me) >= ADULT
    && me.activity === null && contract === undefined && !world.player.assist.enabled
    && problem(game, { type: 'train', skill: 'taijutsu', months: 6, intense: false }) === null;
  useEffect(() => {
    if (report !== null && report !== seen && getState().prefs.homeTab !== 'todo') savePrefs({ homeTab: 'todo' });
    seen = report;
  }, [report]);
  const resolving = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (tab !== 'todo') resolving.current = null;
    if (!focus) return;
    if (tab !== 'todo') { savePrefs({ homeTab: 'todo' }); return; }
    resolving.current = items.find(item => item.jump === focus)?.key ?? null;
    if (focus === 'answered') focusAfterAnswer();
    const target = document.getElementById(focus);
    if (target) {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    }
    set({ focus: null });
  }, [tab, focus]);
  // 处理完从消息跳来的决定，接着办下一件，或回到原计划、当前人物。
  useLayoutEffect(() => {
    if (!resolving.current || items.some(item => item.key === resolving.current && item.jump)) return;
    resolving.current = null;
    focusAfterAnswer();
  }, [items]);
  const season = momentOf([], world.month, (id) => imageUrl('moments', id) !== null);
  // 上一位主角去世后的一年里，提醒玩家可以读到其一生。
  const handed = events.findLast((event) => event.type === 'control_changed');
  const gone = handed === undefined || world.month - handed.month > 12 ? undefined : world.people[handed.who[0]];
  return (
    <>
      {season !== null && <div class="masthead"><Picture kind="moments" id={season} /></div>}
      <div id="decisions" class="subtabs" role="group" aria-label="近况">
        {TABS.map(([id, label]) => <button key={id} type="button" aria-pressed={id === tab} onClick={() => savePrefs({ homeTab: id })}>{label}{id === 'news' && unread > 0 && <span class="count" aria-label={unread + ' 条未读'}>{unread}</span>}{id === 'todo' && todo > 0 && <span class="count" aria-label={`${todo} 件`}>{todo}</span>}</button>)}
      </div>
      {tab === 'todo' && <>
        {report !== null && <TrainingReport />}
        {me && <ResumePractice key={game.branch.key + '/' + me.id} />}
        {todo > 0 && <div class="decision-links" aria-label="待办快捷入口" role="group">
          {items.filter(item => item.jump).map(item => <Button key={item.key} onClick={() => { mark([item]); handleDecision(item.jump!); }}>处理{item.title}</Button>)}
        </div>}
        {firstMonth ? (
          <div class="first-month">
            <div>
              <strong>第一个月，想学点什么？</strong>
              <p>选一门本领和修习时长，再按「过一个月」看进展。</p>
            </div>
            <Button tone="main" onClick={() => set({ page: 'skills', focus: 'train' })}>安排一次修习</Button>
          </div>
        ) : me !== null && todo === 0 && <p class="calm">本月无事</p>}
        <div id="decision-warning"><OfficeWarning /></div>
        {gone !== undefined && gone.died !== null && (
          <Section title={`${gone.name}的一生`} aside={<Button onClick={() => set({ person: gone.id })}>读小传</Button>}>
            {((bio) => <><p class="prose"><Sentence parts={bio.paragraphs.at(-1)!} /></p><p class="prose"><Sentence parts={bio.verdict} /></p></>)(biography(names, events, gone))}
          </Section>
        )}
        {pending.map((item) => {
          const rule = content.modRules.find((entry) => entry.id === item.rule)!;
          return (
            <Section key={item.id} id={'choice-' + item.id} title={rule.title}>
              <p class="prose">{rule.body}</p>
              <div class="actions">{rule.choices!.map((option) => <Do key={option.id} command={{ type: 'ruleChoice', choice: item.id, option: option.id }} tone="main">{option.label}</Do>)}</div>
              <p class="muted">{monthText(item.expires)}前没有决定，这件事就过去了。</p>
            </Section>
          );
        })}
        <div id="decision-challenge">{me !== null && <Challenged me={me} />}</div>
        <div id="decision-exam">{me !== null && <ExamSection me={me} />}</div>
        <div id="decision-squad">{me !== null && <SquadCall me={me} />}</div>
        <div id="decision-breakthrough">{me !== null && <BreakthroughCall me={me} />}</div>
        <div id="decision-summons">{me !== null && <Summons me={me} />}</div>
        <div id="decision-peace">{me !== null && <Parleys me={me} />}</div>
        <div id="decision-motion">{me !== null && <Council me={me} />}</div>
        <div id="decision-sealing">{me !== null && <BeastHome me={me} />}</div>
        <div id="decision-anbu">{me !== null && <AnbuHome me={me} />}</div>
        <div id="decision-spy">{me !== null && <SpyHome me={me} />}</div>
        <div id="decision-root">{me !== null && <RootHome me={me} />}</div>
        <div id="decision-sale">{me !== null && <BeastOffer me={me} />}</div>
        <div id="decision-duty">{me !== null && <MyGang me={me} />}</div>
        {roads.map((road) => {
          const def = lifeDef(content, road.event)!;
          const other = road.other === null ? null : world.people[road.other];
          const cast = { me: { person: me!.id }, other: other === null ? undefined : { person: other.id }, thing: names.thing(road.about) };
          const overdue = contract !== undefined && me!.activity?.kind === 'travel' && world.month + me!.activity.left + 1 >= contract.deadline;
          return (
            <Section key={road.id} id={'choice-' + road.id} title={def.title}>
              <Picture kind="events" id={road.event} />
              <p class="prose"><Sentence parts={fill(def.body, cast)} /></p>
              <ul class="roads">{def.options.map((option) => (
                <li key={option.id}>
                  <Do command={{ type: 'lifeChoice', choice: road.id, option: option.id }}>{plain(world, fill(option.label, cast))}</Do>
                  <span>{lifeHint(option.effects, topSkill(me!), other === null ? null : topSkill(other), names.thing)}{option.effects.detour === true && overdue && <strong>。手上的合约会因此逾期</strong>}</span>
                </li>
              ))}</ul>
              <p class="muted">到 {monthText(road.expires)}还没有决定，{me!.name}会按自己的性情去做。有些后果要过很多年才看得到。</p>
            </Section>
          );
        })}
        <div id="decision-story"><StoryPanel /></div>
        <div id="decision-projects">{me !== null && <ProjectHome me={me} />}</div>
        <div id="decision-festival"><FestivalSection /></div>
        <div id="decision-spoils"><SpoilsSection /></div>
        <div id="decision-bid"><BidSection /></div>
        {report !== null && <p class="banner">过去了 {spanText(report.months)}。<Button tone="plain" onClick={() => savePrefs({ homeTab: 'news' })}>看看发生了什么</Button></p>}
        {me === null ? <Section title="旁观"><Observer /></Section> : <><Me me={me} /><BlackMarket me={me} /></>}
      </>}
      {tab === 'news' && <>
        <Messages items={items} read={read} mark={mark} />
      </>}
      {tab === 'goals' && <>
        {scenario !== undefined && (
          <Section title={scenario.title}>
            <Picture kind="packs" id={packOf(scenario.id)} />
            <p class="prose">{scenario.intro}</p>
            <ul class="goals">{scenario.objectives.map((goal, index) => {
              const at = world.scenario!.done[index];
              return <li key={goal.id} class={at === null ? '' : 'done'}>{goal.label}<small>{at === null ? '未达成' : `${monthText(at)}达成`}</small></li>;
            })}</ul>
          </Section>
        )}
        <Guide />
        {prefs.guide ? <Glossary /> : scenario === undefined && <p class="muted">这一局没有剧本目标。新手指引已经关掉，可以在设置里打开。</p>}
      </>}
    </>
  );
}
