import { useRef, useState } from 'preact/hooks';
import { REALMS } from '../text';
import type { JSX } from 'preact';
import { set, type Page } from '../store';
import { Button, Fold, Section } from '../parts';

/** 东西在哪一页的哪一段。没到能看见它的时候，就停在页面开头。 */
const PLACES: readonly (readonly [string, Page, string?])[] = [
  ['连续修习', 'skills', 'train'], ['家族树', 'family', 'tree'], ['修习与招式', 'skills', 'techniques'], ['长期项目', 'projects', 'doing'], ['禁术', 'skills', 'kinjutsu'], ['职业资格（行医等）', 'skills', 'careers'], ['武器与护具', 'skills', 'gear'], ['打造与定做', 'skills', 'forge'], ['材料与药材', 'skills', 'goods'],
  ['家族与继承', 'family', 'legacy'], ['节庆（过节的月份才有）', 'home', 'festival'], ['各国与某影', 'nations', 'nations'], ['借贷', 'nations', 'loans'], ['和谈与和约', 'nations', 'nations'], ['专长路线', 'skills', 'ways'], ['名刀众', 'nations', 'blades'], ['暗部', 'nations', 'anbu'], ['潜入与反间', 'intel', 'infiltrate'], ['地下组织与黑市', 'nations', 'underground'], ['尾兽', 'nations', 'beasts'], ['机构与知识', 'nations', 'institutions'],
  ['医院', 'map'], ['人物', 'people'], ['排行榜', 'ranks', 'board'], ['合约与悬赏', 'contracts', 'contracts'], ['编年史', 'chronicle'], ['风物志', 'lore'], ['遗迹与异兽', 'mystery', 'ruins'], ['灵界', 'mystery', 'realms'], ['文物', 'mystery', 'artifacts'], ['停顿与代为打理', 'settings', 'interrupts'], ['存档、分支与导出', 'saves', 'saves'],
];

function goTo(page: Page, id?: string): void {
  set({ page, ...(id === undefined ? {} : { focus: id }) });
  // 换页后会先滚到顶上，等它画完再跳。分组页面也会按 focus 切到所在的组。
  if (id !== undefined) setTimeout(() => document.getElementById(id)?.scrollIntoView(), 50);
}

/** 界面上常见的词。新系统带来新词时在这里添一行。 */
const TERMS: readonly (readonly [string, string])[] = [
  ['消息中心', '在近况里打开消息。日常记录可以展开，待办要亲自处理。标为已读不会替你答复，换分支也不会带走已读记录。'],
  ['生命', '受伤会掉。掉得太低时打不动，也可能丧命。'],
  ['能量', '干活、修习、打斗都要耗能量，歇着会回来。它和查克拉是两回事。'],
  ['查克拉', '使忍术和幻术时另外要耗的东西。查克拉量决定存得多不多，查克拉控制决定费不费、打不打得中。'],
  ['属性', '火、风、雷、土、水五种。学和自己属性相合的忍术更省力。'],
  ['血继', '藏在血里的合成属性：霜、熔、霖、霆、砂。要带着血继、两种属性齐备，练忍术到一定火候才可能觉醒。哪两家带着，风物志里有传闻。'],
  ['压力', '苦修、战乱和手头紧会加重。太高时修习变慢，久了会落下心病。'],
  ['境界与经验', `技能经验越高，本领越熟。境界按经验分档：${REALMS.map(([name, from]) => `${name} ${from} 起`).join('，')}。按钮和门槛上写的经验数字照这个对照。`],
  ['级别', '招式从 D 到 S。级别越高，要求的属性和查克拉控制越高；A、S 级的忍术和幻术，控制不够就使不出。'],
  ['天赋', '从 F 到 SSS。技能天赋管学得快慢；力量、敏捷、专注和查克拉的天赋管能练到多高。'],
  ['下忍、中忍、上忍', '忍者等级，按实力和实绩晋升。追捕、潜入要中忍，争当某影要上忍。'],
  ['村子人口', '每季涨落一次：粮足就慢慢长，存粮多长得快些；缺粮、打仗、疫病会掉。人多则物产收入和兵力高，也吃掉更多粮食。'],
  ['世界规模', '开局时选小、中、大三档，在世的忍者最多 200、400、800 人，开局约有七成。除了各大家族，还有许多没有族名的人家。旧存档按小档算。'],
  ['寿元、衰老', '每个人天生的寿元不同，看父母、体质和运气，多在六十到九十岁。重伤、旧伤、剧毒、重病和禁术会折寿，医治能补回一些，四十岁后休息和补方能添几年。离寿终不到五年开始衰退，生命、能量和查克拉的上限逐渐降低。'],
  ['旧伤、诊金', '重伤以上好全时可能落下旧伤，长久扣一点本事，要二级医师且查克拉控制够才治得好。求医按伤病轻重付诊金；家人不收钱，危重的付不起也照救。'],
  ['医名', '行医的声望，和名声分开算。治好病人上涨，重症或大人物治坏了下跌。四科医术照医书或拜师入门，看的病例多了悟出更深的一层。'],
  ['中毒', '会医术又心硬的对手真打时可能下毒，交锋页会标出“会用毒”；你用不用毒在临阵章法里定。中毒每月掉生命但不致死，查克拉控制够的医师能解，拖几个月也会好。'],
  ['急救', '同队有医师，倒下的人更容易抬回；打完还站着的医师给受重伤的自己人降一级伤，仁厚的也救对面。'],
  ['中忍考试', '两年一届，各国轮流承办。下忍按小队参加，过笔试、野外、擂台三关；擂台上赢过一场且实力够，不必攒实绩就能升中忍。藏招打得吃亏些，亮招则从此底细被人看清。'],
  ['小队、出师', '中忍带两名、上忍带三名十二到十九岁的下忍。队员升中忍即出师；满二十岁仍是下忍就和气离队。'],
  ['钻研与精研', '自掏钱在有学院的地方琢磨学问。没人懂的研出来算你发现的；已经流传的可以精研一次，作用提高一半。'],
  ['名声', '办成合约、打胜仗会涨。争主事、当某影都要看它。'],
  ['主事', '一个镇子里说话算数的人。'],
  ['某影', '一国之首，由族人或本国能人担任。'],
  ['叛忍', '离开本国、被发榜通缉的忍者。名声太坏、与某影结怨或自己叛逃都会上榜。'],
  ['悬赏', '捉拿叛忍的赏金，按忍者等级和名声定价，擒住交人领全额，格杀领七成。'],
  ['排行榜', '每年结一次的天下榜和本国榜，分七个领域，没露过手的人不上榜。前十得赏钱和对口的好处。'],
  ['暴露度', '潜入途中露出了多少，零到一百。失手和逗留会涨，到一百败露。'],
  ['双面间谍', '明里在本国当差，暗里给别国递消息的人。本国疑心越重越容易败露。'],
  ['暗部', '某影直属的面具部队，接暗杀、追叛忍、护卫和刺探的密令，成员身份保密。'],
  ['地下组织', '几个人结成的团伙，目标随头目的性子，做大靠吞并。可以入伙、自立或打上门去，某影能清剿、暗中雇用或收钱放任。胆大的会猎尾兽，卖给国家或留作人柱力。作案被认出的人上悬赏簿。'],
  ['黑市', '固定几个镇子里的买卖处，人到了就能销赃、买走私货、打听行踪和下单，买卖本身不犯法。'],
  ['暴露值', '暗部队员的身份露出了多少，零到一百。办事和失手会涨，每月回落；到一百身份公开。'],
  ['禁术', '各村封禁的术法，代价是寿命、身体或性命。要先读通禁卷才看得懂卷轴。'],
  ['反噬', '修炼或动用禁术时可能反过来伤自己，越熟练越少，但不会没有；轻则受伤，重则绝症。'],
  ['封印书库', '藏禁术卷轴的地方，在本国国都。要某影准许，不然只能潜进去偷看。'],
  ['根', '暗中结成的一伙人，一国至多一个。首领野心大的图谋影位，忠心重的只做护村的脏事。'],
  ['尾兽', '九头带尾巴的大兽，尾数越多越强。和遗迹里的异兽是两回事。'],
  ['人柱力', '体内封着尾兽的人。真打时打得重、挨得轻。被抽走尾兽会死。'],
  ['锁灵印', '能把尾兽封进人身的忍术，A 级，要拜师学，会的人很少。'],
  ['归属', '人物算哪一国的人。随父母或出生地而定，在别国久住会改属当地，也可以入籍，要看当地对外来人的规矩。'],
  ['规矩', '各国自己的推举、战俘与合约做法，国都地形定下起初的两条，大事会让它改变。某影能改，主事能进言。'],
  ['合法性', '一国上下服不服当权的人。太低时容易有镇子脱离。'],
  ['宿怨', '伤过人、拿过人家东西就会结下。积得深了，对方会来寻仇。'],
  ['途中见闻', '赶路时偶尔遇到的小事。当月或下个月拿主意。'],
];

export function Glossary(): JSX.Element {
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const keyword = query.trim().toLowerCase();
  const matches = (value: string): boolean => value.toLowerCase().includes(keyword);
  const terms = TERMS.filter(([term, meaning]) => matches(term) || matches(meaning));
  const places = PLACES.filter(([label]) => matches(label));
  const definitions = <dl class="terms">{terms.map(([term, meaning]) => <div key={term}><dt>{term}</dt><dd>{meaning}</dd></div>)}</dl>;
  const links = <div class="jumps">{places.map(([label, page, id]) => <Button key={label} tone="plain" onClick={() => goTo(page, id)}>{label}</Button>)}</div>;
  return (
    <Section title="名词解释">
      <div class="row">
        <label class="field">查名词、释义或页面
          <input ref={input} type="search" placeholder="例如，查克拉" value={query} onInput={(event) => setQuery(event.currentTarget.value)} />
        </label>
        {query && <Button tone="plain" onClick={() => { setQuery(''); input.current?.focus(); }}>清空</Button>}
      </div>
      <div role="status" class="muted">
        {keyword && (terms.length + places.length === 0
          ? '没有找到，试试更短的词。'
          : `找到 ${terms.length} 个名词，${places.length} 个页面入口。`)}
      </div>
      {keyword ? (
        <>
          {places.length > 0 && links}
          {terms.length > 0 && definitions}
        </>
      ) : (
        <>
          <Fold id="glossary" title={`常见的 ${TERMS.length} 个词`}>{definitions}</Fold>
          <Fold id="places" title="东西在哪一页">{links}</Fold>
        </>
      )}
    </Section>
  );
}
