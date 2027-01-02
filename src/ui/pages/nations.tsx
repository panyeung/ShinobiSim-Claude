import { holds, SIGNATURES } from '../../engine/realm';
import { BLOOD } from '../../engine/systems/blood';
import { GOODS } from '../../engine/systems/supply';
import type { JSX } from 'preact';
import { DefectButton } from './rogue';
import { Loans } from './loans';
import { BeastBoard } from './tailed';
import { AnbuPanel } from './anbu';
import { RootPanel } from './root';
import { GangBoard } from './underground';
import { KinBanPanel } from './kinjutsu';
import { useMemo, useState } from 'preact/hooks';
import { governorEligible, institutionAt, materialCost, neighbours, researchPoints, strength, truceOf, warOf, warSupplyCost } from '../../engine/systems/civics';
import { isSmall, neutral, NEUTRAL, overlordOf, vassalProblem, vassalsOf } from '../../engine/systems/vassal';
import { treatyOf } from '../../engine/systems/envoys';
import { TermsForm } from './peace';
import { allianceOf, allianceProblem, allyOf } from '../../engine/systems/alliances';
import { backersOf, challengeProblem, challengeScore, reigningScore, RISE, villageFunding } from '../../engine/systems/rise';
import { KAGE, kageStanding, kageTitle } from '../../engine/systems/kage';
import type { Sim } from '../../engine/sim';
import type { Nation, Person } from '../../engine/types';
import { careerXp } from '../../engine/systems/careers';
import { ruledNation } from '../../engine/commands';
import { beliefOf } from '../../engine/systems/beliefs';
import { STUDY, studyNeed, studyPoints } from '../../engine/systems/study';
import { academyAt } from '../../engine/systems/supernatural';
import { confidenceText, customText, TREATMENT_TEXT, givesText, monthText, NATURE, NATURE_FOLK, TAX_NAME } from '../text';
import { TREASURY } from '../../engine/systems/treasury';
import { TAX_RATES } from '../../engine/types';
import { NATION_WAR, provinceNature } from '../../engine/systems/nature';
import { CUSTOM_KIND_NAME, CUSTOM_KINDS, CUSTOM_VALUES, CUSTOMS, offendedBy, treatment } from '../../engine/systems/customs';
import { BladeSection } from './blades';
import { Do, Explain, Facts, Fold, PersonLink, Section, Select, Tabs, usePageGroup, useWorld } from '../parts';
import { Picture } from '../picture';
import { PageHead } from '../page-head';
import { groupTodo, summarize } from '../todo';
import { nationCrest } from '../image-spec';
import { NINJA } from '../../engine/systems/ninja';

const GROUPS = [
  { id: 'nations', label: '诸国', sections: ['nations'] },
  { id: 'loans', label: '借贷', sections: ['loans'] },
  { id: 'org', label: '组织', sections: ['blades', 'anbu', 'root', 'underground', 'kinban', 'beasts'] },
  { id: 'study', label: '学问', sections: ['institutions', 'knowledge', 'blueprints'] },
] as const;
type Group = (typeof GROUPS)[number]['id'];

/** 宣战二次确认：写出目标国与本国国都每月要耗的粮料，数值与引擎同源。 */
export function declareWarConfirm(sim: Sim, mine: Nation, foe: Nation): string {
  const { food, materials } = warSupplyCost(sim, mine);
  return `向${foe.name}宣战？每月国都要耗粮食 ${food}、材料 ${materials}。`;
}

/** 一国的底色：国都所在地形利于哪一种属性。 */
function groundRow(sim: Sim, nation: Nation): [string, string][] {
  const nature = provinceNature(sim.c, sim.settlement(nation.capital).province);
  return nature === null ? [] : [['底色', `利${NATURE[nature]}遁，忍者称${NATURE_FOLK[nature]}。打仗${NATION_WAR[nature].good}，${NATION_WAR[nature].bad}。`]];
}

/** 大国小国、宗主与附庸，以及中立地眼下的专长。只在五大国版图上有。 */
function standingRows(sim: Sim, nation: Nation): [string, string][] {
  if (nation.rank === undefined) return [];
  const lord = overlordOf(sim, nation);
  const vassals = vassalsOf(sim, nation.id).map((item) => item.name);
  const rank = isSmall(nation) ? '小国' : '大国';
  const rows: [string, string][] = [['名分', lord !== undefined ? `${rank}，${lord.name}的附庸` : vassals.length > 0 ? `${rank}，附庸有${vassals.join('、')}` : rank]];
  for (const item of NEUTRAL) {
    if (nation.members.includes(item.town)) rows.push([item.name, neutral(sim, nation) ? item.desc : '停办中。守着这里的国家要是中立小国才有。']);
  }
  return rows;
}

/** 某影对别国能做的宗主与附庸之事。 */
function VassalActions({ sim, mine, nation }: { sim: Sim; mine: Nation; nation: Nation }): JSX.Element | null {
  if (mine.rank === undefined || nation.rank === undefined) return null;
  if (nation.overlord === mine.id) {
    return <div class="actions">
      <Do command={{ type: 'annexVassal', target: nation.id }} tone="bad" confirm={`并吞${nation.name}？本国合法性会下降。`}>并吞</Do>
      <Do command={{ type: 'releaseVassal', target: nation.id }} confirm={`放归${nation.name}？两国休战一年。`}>放归</Do>
    </div>;
  }
  if (mine.overlord === nation.id) return <div class="actions"><Do command={{ type: 'breakVassal' }} tone="bad" confirm={treatyOf(sim, mine.id, nation.id) === undefined ? `脱离${nation.name}？对方从此可以向本国宣战。` : `脱离${nation.name}？和约还在期内，这算毁约：本国失人心，你的名声受损，各国几年内不再信你。`}>脱离宗主</Do></div>;
  if (!isSmall(mine) && isSmall(nation)) {
    return <div class="actions"><Do command={{ type: 'proposeVassal', target: nation.id }} confirm={`要${nation.name}称臣？成了之后每月收贡，也要替对方守城。`}>招为附庸</Do></div>;
  }
  if (isSmall(mine) && !isSmall(nation) && vassalProblem(sim, nation, mine) === null) {
    return <div class="actions"><Do command={{ type: 'seekProtector', target: nation.id }} confirm={`向${nation.name}称臣？每月纳贡，不能自行宣战和结盟，挨打时对方出兵。`}>称臣求庇护</Do></div>;
  }
  return null;
}

/** 五大国的招牌认国都：谁占着那座城，就列在谁名下。 */
function signatureRows(sim: Sim, nation: Nation): [string, string][] {
  return SIGNATURES.filter((item) => holds(sim.w, nation.id, item.town)).map((item) => ['招牌',
    `血继${BLOOD[item.blood].name}，秘术「${sim.c.get('techniques', item.art).name}」，特产${GOODS[item.good].name}，${item.system.name}：${item.system.desc}`]);
}

const customRows = (nation: Nation): [string, string][] => CUSTOM_KINDS.map((kind) => {
  const [name, desc] = customText(kind, nation.customs[kind]);
  return [CUSTOM_KIND_NAME[kind], `${name}。${desc}`];
});

/** 某影改制，或本国主事进言。改之前写明会得罪谁。 */
function Reform({ sim, nation, me }: { sim: Sim; nation: Nation; me: Person }): JSX.Element | null {
  const { names } = useWorld();
  const own = nation.ruler === me.id;
  if (!own && !sim.w.offices.some((item) => item.holder === me.id && nation.members.includes(item.settlement))) return null;
  return (
    <Fold id={`reform-${nation.id}`} title={own ? '改规矩' : '请某影改规矩'}>
      <p class="muted">{own ? `改一条扣合法性 ${CUSTOMS.decreeCost}，${CUSTOMS.decreeCooldown} 个月一次。`
        : `进言要名声满 ${CUSTOMS.petitionRenown}，另有 ${CUSTOMS.petitionBackers} 名本国主事支持你，够了某影就准，扣本国合法性 ${CUSTOMS.decreeCost}，${CUSTOMS.petitionCooldown} 个月一次。`}</p>
      {CUSTOM_KINDS.map((kind) => (
        <div key={kind} class="actions">
          <span>{CUSTOM_KIND_NAME[kind]}</span>
          {CUSTOM_VALUES[kind].filter((value) => value !== nation.customs[kind]).map((value) => {
            const [name] = customText(kind, value);
            const angry = offendedBy(sim, nation, kind, value).map((person) => names.person(person.id));
            const command = own ? { type: 'decreeCustom' as const, kind, to: value } : { type: 'petitionCustom' as const, nation: nation.id, kind, to: value };
            return <Do key={value} command={command} confirm={`${CUSTOM_KIND_NAME[kind]}改为${name}？${customText(kind, value)[1]}${angry.length === 0 ? '' : `会得罪${angry.join('、')}，对某影的信任下降。`}`}>{name}</Do>;
          })}
        </div>
      ))}
    </Fold>
  );
}

/** 国库与税率；某影在这里定税。 */
function Finance({ nation, own }: { nation: Nation; own: boolean }): JSX.Element | null {
  if (!own) return null;
  return (
    <>
      <div class="actions">
        <span>定税</span>
        {TAX_RATES.filter((rate) => rate !== nation.tax).map((rate) => (
          <Do key={rate} command={{ type: 'setTax', rate }} confirm={`改为${TAX_NAME[rate]}？居民超过免征额的积蓄每季收 ${TREASURY.tax[rate]}%，村库余钱上缴 ${TREASURY.remit[rate]}%。`}>{TAX_NAME[rate]}</Do>
        ))}
      </div>
    </>
  );
}

/** 玩家离本国的某影还差什么。 */
function KageHint({ sim, nation, me }: { sim: Sim; nation: Nation; me: Person }): JSX.Element {
  const { heir, eligible, renown, skill } = kageStanding(sim, nation, me);
  const title = kageTitle(sim, nation);
  const { world, names } = useWorld();
  if (nation.ruler !== null && world.offices.some((item) => item.holder === me.id && nation.members.includes(item.settlement))) {
    const problem = challengeProblem(sim, me, nation);
    const score = challengeScore(sim, nation, me);
    const theirs = reigningScore(sim, nation);
    const backers = backersOf(sim, nation, me).length;
    return (
      <details class="office">
        <summary>争{title}</summary>
        {me.ninja < NINJA.jonin && <p>挑战先要是上忍。还差什么，看自己的人物页：<PersonLink id={me.id} /></p>}
        <p>你是本国主事，可以向现任{names.person(nation.ruler)}挑战。支持你的本国主事 {backers} 人，每人加 {RISE.backer} 分。</p>
        <p>你的评分 {score}，现任 {theirs}。{problem === 'KAGE_NOT_ELIGIBLE' ? `还要成年、住在本国、名声满 ${KAGE.renown}，战技合计或行政满 ${KAGE.skill}。` : score > theirs ? '现在挑战能即位。' : `现在挑战会落败，还差 ${theirs - score + 1} 分。`}</p>
        <p class="muted">评分看名声、本领和出身。现任另占 {RISE.incumbent} 分，国内越安稳守得越牢。即位后合法性下降，落败一方会记恨，{RISE.cooldown} 个月内不能再试。</p>
        <Do command={{ type: 'seekKage', nation: nation.id }} tone={score > theirs ? 'main' : 'plain'}
          confirm={score > theirs ? `取代${names.person(nation.ruler)}，做${title}？合法性会下降。` : '这次会落败，仍要挑战？'}>争{title}</Do>
      </details>
    );
  }
  if (heir) return <p class="muted">你是掌国家族的族长，{title}空缺时在人选之内。</p>;
  return <p class="muted">{eligible ? `${title}空缺时你在人选之内，与其他人比名声、本领和出身。` : `要被推举为${title}，须成年、住在本国、名声满 ${KAGE.renown}，战技合计或行政满 ${KAGE.skill}。你现在名声 ${renown}，本领 ${skill}。`}{me.ninja < NINJA.jonin && '当上主事后想挑战现任，还要先是上忍。'}</p>;
}

export function NationsPage(): JSX.Element {
  const { world, content, sim, me, names, all } = useWorld();
  const mine = me === null ? undefined : ruledNation(sim, me);
  const home = me === null ? undefined : sim.local(me.loc).map((item) => sim.nationOf(item.id)).find((item) => item !== undefined);
  const spend = me === null ? [] : world.settlements.filter((item) => sim.can(me, 'spend', item.id));
  const [site, setSite] = useState('');
  const [blueprint, setBlueprint] = useState(content.blueprints[0].id);
  const plan = content.get('blueprints', blueprint);
  const studies = content.knowledge.filter((item) => world.knowledge.some((entry) => entry.id === item.id));
  const [parent, setParent] = useState('');
  const [province, setProvince] = useState('');
  const [governor, setGovernor] = useState(-1);
  const at = spend.some((item) => item.id === site) ? site : spend[0]?.id ?? '';
  const from = spend.some((item) => item.id === parent) ? parent : spend[0]?.id ?? '';
  const topUp = me === null || from === '' ? null : villageFunding(sim, sim.settlement(from), me);
  const near = from === '' ? [] : [sim.settlement(from).province, ...neighbours(sim, sim.settlement(from).province)];
  const goal = near.includes(province) ? province : near[0] ?? '';
  const governors = from === '' ? [] : sim.living.filter((person) => governorEligible(sim, person, [sim.settlement(from).province, goal]));
  const governorId = governors.some((item) => item.id === governor) ? governor : governors[0]?.id ?? -1;
  const visible = (settlement: string): boolean => all || me === null || sim.settlement(settlement).province === me.loc || sim.can(me, 'spend', settlement);
  const institutions = world.institutions.filter((item) => visible(item.settlement));
  const seat = me === null ? undefined : world.institutions.find((item) => item.roles.includes(me.id));
  const summary = useMemo(() => summarize(sim, content, me), [sim, content, me]);
  const { group, select } = usePageGroup('nations', GROUPS, 'nations', { blueprints: 'institutions' });
  const counts: Partial<Record<Group, number>> = { org: groupTodo(summary, 'nations', 'org') };
  const knows = (def: (typeof content.knowledge)[number]): boolean => {
    const item = world.knowledge.find((entry) => entry.id === def.id)!;
    return all || (me !== null && (item.carriers.includes(me.id) || def.initial || item.status !== 'unknown'));
  };
  const knownStudies = studies.filter(knows);
  const hiddenStudies = studies.filter((def) => !knows(def));
  const studyTable = (rows: typeof studies): JSX.Element => (
    <div class="scroll"><table class="table wide"><thead><tr><th>知识</th><th>现状</th><th>作用</th><th>掌握者</th><th>档案</th>{me !== null && academyAt(sim, me.loc) !== undefined && <th>钻研</th>}</tr></thead>
      <tbody>{rows.map((def) => {
        const item = world.knowledge.find((entry) => entry.id === def.id)!;
        const known = knows(def);
        return <tr key={def.id}><td>{def.name}</td><td>{known ? { known: '流传', unknown: '无人知晓', lost: '失传' }[item.status] : '没有听说过'}</td><td>{def.desc}{def.helps !== undefined && `${names.blueprint(def.helps.at)}：${givesText(def.helps.gives)}。`}{item.refined !== undefined && `经${names.person(item.refined)}精研，作用提高一半。`}{def.needs.length > 0 && `需先有${def.needs.map(names.knowledge).join('、')}。`}</td>
          <td>{all ? <span class="people">{item.carriers.map((id) => <PersonLink key={id} id={id} />)}</span> : me !== null && item.carriers.includes(me.id) ? '包括你' : `${item.carriers.length} 人`}</td><td>{item.archive === null ? '无' : names.settlement(world.institutions.find((entry) => entry.id === item.archive)?.settlement)}</td>{me !== null && academyAt(sim, me.loc) !== undefined && <td>{item.refined === undefined && <Do command={{ type: 'study', knowledge: def.id }} confirm={world.study?.person === me.id ? '改钻研这一项？先前攒下的作废。' : undefined}>{item.status === 'known' ? '精研' : '钻研'}，{studyNeed(sim, def.id)} 点</Do>}</td>}</tr>;
      })}</tbody></table></div>
  );
  return (
    <>
      <PageHead page="nations" />
      <div class="subtabs group-tabs"><Tabs label="天下分组" value={group} options={GROUPS.map((item) => [item.id, item.label] as const)} onChange={select} counts={counts} /></div>
      {group === 'nations' && (
        <Section title="诸国" id="nations" aside={<Explain title="诸国">
          <p>国库与税率只在本国或全知视角看得见。税重，村里上缴多、国库宽；居民要交的也多，重税让人压力大。</p>
        </Explain>}>
          {world.nations.map((nation) => {
            const war = warOf(sim, nation.id);
            const inside = all || nation === home || nation === mine;
            const belief = me === null ? undefined : beliefOf(me, 'war', nation.id);
            const ally = allyOf(sim, nation.id);
            const willing = mine !== undefined && mine.id !== nation.id && allianceProblem(sim, mine, nation) === null;
            const aid = war?.aid === undefined ? '' : `，${world.nations.find((item) => item.id === war.aid)?.name ?? '盟国'}曾出兵助守`;
            const march = war?.via === undefined ? '' : `，远征军借道${world.nations.find((item) => item.id === war.via)?.name ?? '盟国'}`;
            const foe = war === undefined ? null : world.nations.find((item) => item.id === (war.aggressor === nation.id ? war.defender : war.aggressor))!;
            const crest = nationCrest(nation.name);
            return (
              <div key={nation.id} class="block">
                {crest !== null && <Picture kind="nations" id={crest} />}
                <h3>{nation.name}<small>掌国家族：{names.clan(nation.clan)}</small></h3>
                <Facts items={[
                  ['国都', names.settlement(nation.capital)],
                  ...(me === null ? [] : [['待你', TREATMENT_TEXT[treatment(sim, nation, me)]] as const]),
                  ...(inside ? [['国库', `${nation.purse.coins} 钱`] as const, ['税', TAX_NAME[nation.tax]] as const, [kageTitle(sim, nation), nation.ruler === null ? '空位' : <PersonLink id={nation.ruler} />] as const, ['合法性', `${nation.legitimacy} / 10000`] as const, ['兵力', String(strength(sim, nation, false, false))] as const] : []),
                  ['战事', inside ? (foe === null ? '太平' : `与${foe.name}交战，自${monthText(war!.declared)}起，${war!.score === 0 ? '僵持' : (war!.score > 0) === (war!.aggressor === nation.id) ? '占优' : '处于下风'}${march}${aid}`) : belief === undefined ? '不清楚' : `据说${belief.value === 'yes' ? '正在打仗' : '太平'}（${confidenceText(belief)}）`],
                  ['盟约', ally === undefined ? '无' : `与${ally.name}结盟，至${monthText(allianceOf(sim, nation.id)!.until)}`],
                ]} />
                <Fold id={`nation-${nation.id}`} title="疆域、招牌与规矩">
                  <Facts items={[['疆域', nation.members.map(names.settlement).join('、')], ...standingRows(sim, nation), ...groundRow(sim, nation), ...signatureRows(sim, nation), ...customRows(nation)]} />
                </Fold>
                {me !== null && me.nation === nation.id && <><p class="muted">你是这一国的人。</p><DefectButton me={me} /></>}
                {me !== null && nation === home && me.nation !== nation.id && <div class="actions"><Do command={{ type: 'naturalize' }} confirm={`入籍${nation.name}？原来的归属就此放下。${nation.customs.outsiders === 'tax' ? `要交 ${CUSTOMS.entryFee} 文。` : ''}`}>入籍{nation.name}</Do></div>}
                {me !== null && nation === home && mine === undefined && <KageHint sim={sim} nation={nation} me={me} />}
                {mine !== undefined && mine.id !== nation.id && (() => {
                  const truce = truceOf(sim, mine.id, nation.id);
                  return <div class="actions">{ally?.id === mine.id
                    ? <Do command={{ type: 'breakAlliance' }} tone="bad" confirm={`撕毁与${nation.name}的盟约？本国合法性会下降，你的名声受损，各国几年内不再信你；两国半年内不能开战。`}>撕毁盟约</Do>
                    : <><Do command={{ type: 'proposeAlliance', target: nation.id }}>提议结盟</Do>{willing && <span class="muted">对方现在愿意结盟</span>}</>}<Do command={{ type: 'declareWar', target: nation.id }} tone="bad" confirm={declareWarConfirm(sim, mine, nation)}>宣战</Do>{truce !== undefined && <span class="muted">{truce.treaty ? '和约至' : '休战至'}{monthText(truce.until)}</span>}</div>;
                })()}
                {mine !== undefined && mine.id !== nation.id && <VassalActions sim={sim} mine={mine} nation={nation} />}
                <Finance nation={nation} own={me !== null && nation.ruler === me.id} />
                {me !== null && <Reform sim={sim} nation={nation} me={me} />}
                {mine?.id === nation.id && war !== undefined && <div class="actions"><Do command={{ type: 'proposePeace' }}>提议罢兵</Do></div>}
                {mine?.id === nation.id && <TermsForm own={mine} />}
                {mine !== undefined && treatyOf(sim, mine.id, nation.id) !== undefined && <div class="actions"><Do command={{ type: 'tearTreaty', target: nation.id }} tone="bad" confirm={`撕毁与${nation.name}的和约？本国失人心，你的名声受损，各国几年内不再信你。`}>撕毁和约</Do></div>}
              </div>
            );
          })}
        </Section>
      )}
      {group === 'loans' && (me !== null ? <Loans sim={sim} me={me} /> : <Section title="借贷" id="loans"><p class="muted">旁观时不能借贷。</p></Section>)}
      {group === 'org' && <>
        <BladeSection me={me} />
        <AnbuPanel me={me} />
        <RootPanel me={me} />
        <GangBoard />
        <KinBanPanel me={me} />
        <BeastBoard me={me} />
      </>}
      {group === 'study' && <>
        <Section title="机构" id="institutions" aside={<Explain title="机构">
          <p>这里只列出你眼前或管辖的机构。</p>
        </Explain>}>
          {institutions.length === 0 ? <p class="muted">没有机构。</p> : (
            <ul class="rows">{institutions.map((item) => {
              const def = content.get('blueprints', item.blueprint);
              const project = world.research.find((entry) => entry.institution === item.id);
              return (
                <li key={item.id}><Picture kind="blueprints" id={item.blueprint} /><span><strong>{names.settlement(item.settlement)}的{def.name}</strong><small>{def.desc}{def.gives !== undefined && `${givesText(def.gives)}。`}每月维护粮食 {def.upkeep}{item.status === 'declining' && '。正在衰落'}</small>
                  {project !== undefined && <small>正在研究{names.knowledge(project.knowledge)}，{project.points} / {content.get('knowledge', project.knowledge).points} 点，每月约 {researchPoints(sim, item)} 点</small>}
                  <span class="people">{item.roles.map((holder, slot) => <span key={slot}>{def.slots[slot]}：{holder === null ? '空缺' : <PersonLink id={holder} />}</span>)}</span></span>
                  {me !== null && <span class="actions">{item.roles.map((holder, slot) => holder !== me.id && <Do key={slot} command={{ type: 'takeRole', institution: item.id, slot }}>{holder === null ? '出任' : '竞任'}{def.slots[slot]}</Do>)}</span>}
                </li>
              );
            })}</ul>
          )}
          {me !== null && (seat !== undefined || world.offices.some((item) => item.holder === me.id)) && <Do command={{ type: 'resign' }} confirm="辞去所有职务？">辞去职务</Do>}
          {seat?.blueprint === 'academy' && <><h3>开始研究</h3><div class="actions">{studies.filter((item) => world.knowledge.find((entry) => entry.id === item.id)!.status !== 'known').map((item) => <Do key={item.id} command={{ type: 'research', institution: seat.id, knowledge: item.id }}>{item.name}，{item.points} 点</Do>)}</div></>}
          {me !== null && spend.length > 0 && (
            <>
              <h3>建立机构</h3>
              <div class="row">
                <Select label="地点" value={at} options={spend.map((item) => [item.id, item.name] as const)} onChange={setSite} />
                <Select label="种类" value={blueprint} options={content.blueprints.filter((item) => world.blueprints.includes(item.id)).map((item) => [item.id, `${item.name}${institutionAt(sim, at, item.id) === undefined ? '' : '（已有）'}`] as const)} onChange={setBlueprint} hint={`${plan.desc}${plan.gives === undefined ? '' : `${givesText(plan.gives)}。`}需要粮食 ${plan.food}、材料 ${materialCost(sim, blueprint, me)}${plan.needs === null ? '' : `，要有人懂得${names.knowledge(plan.needs)}`}`} />
                <Do command={{ type: 'foundInstitution', settlement: at, blueprint }}>建立</Do>
              </div>
              <h3>开辟新村</h3>
              <p class="muted">花费粮食 {content.rules.villageCostFood}、钱币 {content.rules.villageCostCoins}，迁出 {content.rules.villageMigrants} 人。</p>
              <p class="muted">出资地库房不够的钱由你自己补，缺的粮按卖方的行情向本国存粮多的地方买。{topUp === null ? '眼下补不上差额。' : topUp.cost > 0 ? `眼下你要掏 ${topUp.cost} 文。` : ''}</p>
              <div class="row">
                <Select label="由谁出资" value={from} options={spend.map((item) => [item.id, item.name] as const)} onChange={setParent} />
                <Select label="建在" value={goal} options={near.map((id) => [id, names.place(id)] as const)} onChange={setProvince} />
                <Select label="村长" value={governorId} options={governors.map((item) => [item.id, `${item.name}，行政 ${careerXp(sim, item, 'administrator')}`] as const)} onChange={setGovernor} hint={governors.length === 0 ? '需要一名在两地之一的空闲成年人' : undefined} />
                <Do command={{ type: 'foundVillage', parent: from, province: goal, governor: governorId }} confirm={topUp !== null && topUp.cost > 0 ? `开辟新村？你要自己掏 ${topUp.cost} 文。` : '开辟新村？'}>开辟</Do>
              </div>
            </>
          )}
        </Section>
        <Section title="知识" id="knowledge" aside={<Explain title="知识">
          <p>身在有学院的地方，学问经验够了可以自掏钱钻研，不必任职。没人懂的研成了算你发现的；已经流传的可以精研，作用提高一半，没有数值作用的换来名声。</p>
        </Explain>}>
          {me !== null && academyAt(sim, me.loc) !== undefined && (
            <>
              <p class="muted">每月 {STUDY.fee} 文，离开超过 {STUDY.lapse} 个月作罢，同时只能钻研一项。</p>
              {world.study?.person === me.id && <div class="now"><div><strong>正在钻研{names.knowledge(world.study.knowledge)}</strong><span>{world.study.points} / {studyNeed(sim, world.study.knowledge)} 点，每月约 {studyPoints(sim, me)} 点{world.study.away > 0 && `，已经搁下 ${world.study.away} 个月`}</span></div><Do command={{ type: 'dropStudy' }} confirm="放下之后，攒下的工夫作废。">放下</Do></div>}
            </>
          )}
          {knownStudies.length === 0 ? <p class="muted">还没有听说过的学问。</p> : studyTable(knownStudies)}
          {hiddenStudies.length > 0 && <Fold id="knowledge-unknown" title={`还没听说的（${hiddenStudies.length} 项）`}>{studyTable(hiddenStudies)}</Fold>}
        </Section>
      </>}
    </>
  );
}
