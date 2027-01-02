import type { Activity, Belief } from '../engine/types';
import type { DecisionAction, DecisionBlocked, DecisionEvidence, DecisionGate, DecisionPlanView, DecisionStepView, DecisionStop } from '../engine/trace';
import { monthText, SKILL, type Names } from './text';

const ACTIVITY: Record<Activity['kind'], string> = {
  train: '修习', travel: '赶路', teach: '授课', learn: '随师学艺', study: '研习医术', patrol: '巡逻', task: '办差事', rest: '休养',
  drill: '操练兵器', gather: '采原料', forge: '打造', rehearse: '合练', exam: '参加中忍考试', sage: '修仙术', project: '做长期项目',
};

const BLOCKED_KIND: Record<DecisionBlocked['kind'], string> = {
  train: '修习', rest: '休养', seek: '寻医', travel: '出行', teach: '传艺', rehearse: '合练',
};

const SEEK_EARLY: Record<string, string> = {
  'no-need': '眼下不需要治疗',
  'too-young': '年纪还小',
  'assist-off': '没有开启代为打理',
  'assist-seek-off': '代为打理没有开启求医',
  'assist-travel-off': '代为打理不许离开所在省份',
  minor: '未成年不自行寻医',
  'travel-active': '已经在路上，照原计划前往',
  'deferred-known': '正在忙别的事，寻医延后',
  none: '没有可用的消息',
};

const SEEK_DELAY: Record<string, string> = { busy: '忙碌', contract: '合约', fever: '热病' };
const SEEK_WAIT: Record<string, string> = { 'no-lead': '没有可用的医师消息', missed: '可用的线索都试过了', local: '当地有医师可以接诊', 'no-route': '有线索但眼下没有路', outscored: '别的行动分数更高' };
const EVIDENCE_STATUS: Record<DecisionEvidence['status'], string> = {
  chosen: '本次首选', outranked: '排在后面，没有采用', tried: '这一版本已经试过', weak: '可信度不足一千', local: '医师就在当地',
  unreachable: '眼下没有路', deceased: '已知对方去世', self: '是本人', 'not-healer': '对方不是医师', active: '沿用中的计划线索',
};

const sourceText = (names: Names, source: Belief['source']): string => (source === 'witness' ? '亲眼所见' : `听${names.person(source)}说的`);

export function decisionActionText(names: Names, action: DecisionAction): string {
  switch (action.kind) {
    case 'train': return `${action.intense ? '苦修' : '修习'}${SKILL[action.skill]}`;
    case 'seek': return `前往${names.place(action.to)}寻医，目标是${names.person(action.doctor)}`;
    case 'travel': return action.contract === null ? `前往${names.place(action.to)}` : `按合约前往${names.place(action.to)}`;
    case 'rest': return action.reason === 'need' ? '休养身心' : action.reason === 'policy' ? '按代为打理方针先休养' : action.reason === 'fever' ? '因热病休养' : '没有可选行动，休养一个月';
    case 'teach': return action.technique === null ? `教${names.person(action.student)}${SKILL[action.skill]}` : `把「${names.technique(action.technique)}」传给${names.person(action.student)}`;
    case 'rehearse': return `与${action.partners.map((id) => names.person(id)).join('、')}合练「${names.technique(action.combo)}」`;
    case 'work': return '办理手头合约的步骤';
  }
}

export function decisionStopText(stop: DecisionStop): string {
  switch (stop.kind) {
    case 'young': return '年纪还小，暂不自行决定';
    case 'busy': {
      const detail = stop.detail === null ? '忙碌' : stop.detail === 'captive' ? '被俘' : stop.detail === 'realm' ? '身在灵界'
        : stop.detail === 'busy' ? '忙碌' : (ACTIVITY[stop.detail as Activity['kind']] ?? '忙碌');
      return `手头有事，暂不另作决定（${detail}）`;
    }
    case 'assist-off': return '没有开启代为打理，由玩家自行决定';
    case 'rest-below': return '身心低于休养线，先休养一个月';
    case 'contract': return stop.detail === 'work' ? '手头合约的步骤要办，先办合约' : '手头合约要赶路，先照合约走';
    case 'fever': return '热病未退，先休养一个月';
  }
}

export function decisionBlockedText(item: DecisionBlocked): string {
  const detail = item.detail;
  let reason: string;
  if (item.kind === 'train' && item.reason === 'energy') reason = '精力不足，不能修习';
  else if (item.kind === 'train' && item.reason === 'policy-focus') {
    const skill = detail === null ? null : SKILL[detail as keyof typeof SKILL] ?? null;
    reason = skill === null ? '代为打理只练一门，不修习其余技能' : `代为打理只练一门，不修习${skill}`;
  }
  else if (item.kind === 'rest' && item.reason === 'need-low') reason = '身心尚可，不必休养';
  else if (item.kind === 'seek') {
    if (item.reason.startsWith('deferred:')) reason = `${SEEK_DELAY[item.reason.slice(9)] ?? '忙碌'}中，寻医延后`;
    else if (item.reason.startsWith('waiting:')) reason = SEEK_WAIT[item.reason.slice(8)] ?? '还在等待';
    else reason = SEEK_EARLY[item.reason] ?? '暂时无法寻医';
  } else if (item.kind === 'travel' && item.reason === 'policy-travel') reason = '代为打理不许离开所在省份';
  else if (item.kind === 'travel' && item.reason === 'holds') reason = '担任职务或教职，不自行远行';
  else if (item.kind === 'travel' && item.reason === 'age') reason = '年纪还小，不独自远行';
  else if (item.kind === 'travel' && item.reason === 'no-route') reason = '眼下没有可走的路';
  else if (item.kind === 'teach' && item.reason === 'policy-focus') reason = '代为打理只练一门，不传艺';
  else if (item.kind === 'teach' && item.reason === 'skill-low') reason = `最好的一门（${detail === null ? '技能' : SKILL[detail as keyof typeof SKILL] ?? '技能'}）还没练到可教的程度`;
  else if (item.kind === 'teach' && item.reason === 'no-student') reason = `没有合适的传人（${detail === null ? '技能' : SKILL[detail as keyof typeof SKILL] ?? '技能'}）`;
  else if (item.kind === 'teach' && item.reason === 'pass-gate') reason = '这次没想起要传高级招式';
  else if (item.kind === 'teach' && item.reason === 'no-heirloom') reason = '没有可传的高级招式或合适的人';
  else if (item.kind === 'rehearse' && item.reason === 'player') reason = '受控角色是否合练由玩家决定';
  else if (item.kind === 'rehearse' && item.reason === 'age') reason = '年纪还小，不合练';
  else if (item.kind === 'rehearse' && item.reason === 'skill-low') reason = '战技还没练到可合练';
  else if (item.kind === 'rehearse' && item.reason === 'in-team') reason = '已经在合练';
  else if (item.kind === 'rehearse' && item.reason === 'combo-gate') reason = '这次没想起要结队合练';
  else if (item.kind === 'rehearse' && item.reason === 'no-partners') reason = '附近没有合适的合练同伴';
  else reason = '另有原因';
  return `${BLOCKED_KIND[item.kind]}：${reason}`;
}

export function decisionPlanText(names: Names, plan: DecisionPlanView | null): string {
  if (plan === null) return '没有寻医计划';
  const tried = plan.tried.length === 0 ? '' : `，已试过 ${plan.tried.length} 处`;
  if (plan.phase === 'travel') {
    const lead = plan.lead;
    return `前往${names.place(lead.place)}找${names.person(lead.doctor)}（${sourceText(names, lead.source)}，${monthText(lead.learned)}得知），${monthText(plan.review)}复查${tried}`;
  }
  if (plan.phase === 'deferred') return `寻医延后（${SEEK_DELAY[plan.reason] ?? '忙碌'}），${monthText(plan.review)}复查${tried}`;
  return `等待（${SEEK_WAIT[plan.reason] ?? '暂无新消息'}），${monthText(plan.review)}复查${tried}`;
}

export function decisionStepText(step: DecisionStepView): string {
  if (step.activity === null) return '眼下空闲';
  const progress = step.left !== null && step.total !== null ? `，还剩 ${step.left} 个月，共 ${step.total} 个月` : '';
  return `${ACTIVITY[step.activity]}${progress}`;
}

export function decisionEvidenceText(names: Names, note: DecisionEvidence): string {
  const confidence = note.confidence === null ? '可信度不明' : `可信度 ${note.confidence}`;
  return `${names.person(note.doctor)}在${names.place(note.place)}，${sourceText(names, note.source)}，${monthText(note.learned)}得知，${confidence}，${EVIDENCE_STATUS[note.status]}`;
}

export function decisionGateText(gate: DecisionGate): string {
  if (gate.kind === 'decide') return `出行倾向抽取：${gate.value}（范围 0 到 ${gate.bound - 1}）`;
  const chance = `${(gate.bound / 100).toFixed(2).replace(/\.?0+$/, '')}%`;
  if (gate.kind === 'pass') return `传授高级招式抽取（${chance}）：${gate.passed ? '中了' : '没中'}`;
  return `结队合练抽取（${chance}）：${gate.passed ? '中了' : '没中'}`;
}
