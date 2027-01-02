import type { Activity, Belief, SeekLead, Skill } from './types';

/** 每位被观察人物在内存里保留的最近决定数。只供开发诊断，不写进世界、存档、事件或导出包。 */
export const MAX_DECISION_TRACES = 32;

/** 一次决定实际做的事。候选行动也用同一套值，便于直接比对。 */
export type DecisionAction =
  | { kind: 'train'; skill: Skill; intense: boolean }
  | { kind: 'seek'; to: string; doctor: number }
  | { kind: 'travel'; to: string; contract: string | null }
  | { kind: 'rest'; reason: 'need' | 'policy' | 'fever' | 'fallback' }
  | { kind: 'teach'; student: number; skill: Skill; technique: string | null }
  | { kind: 'rehearse'; combo: string; partners: number[] }
  | { kind: 'work'; contract: string };

export type DecisionBlockedKind = 'train' | 'rest' | 'seek' | 'travel' | 'teach' | 'rehearse';

/** 没有进入候选的行动和原因代码。 */
export interface DecisionBlocked {
  kind: DecisionBlockedKind;
  reason: string;
  detail: string | null;
}

export interface DecisionChoice {
  action: DecisionAction;
  score: number;
  chosen: boolean;
}

/** 人物自己知道的线索在本次评估里的去向。 */
export type DecisionLeadStatus =
  | 'chosen'
  | 'outranked'
  | 'tried'
  | 'weak'
  | 'local'
  | 'unreachable'
  | 'deceased'
  | 'self'
  | 'not-healer'
  | 'active';

export interface DecisionEvidence {
  doctor: number;
  place: string;
  source: Belief['source'];
  learned: number;
  confidence: number | null;
  status: DecisionLeadStatus;
}

/** 评分或提前返回时真正发生过的随机抽取。只记录结果，不重新抽取。 */
export type DecisionGate =
  | { kind: 'decide'; bound: number; value: number }
  | { kind: 'pass'; bound: number; passed: boolean }
  | { kind: 'combo'; bound: number; passed: boolean };

/** 提前返回或中途停下的原因。 */
export interface DecisionStop {
  kind: 'young' | 'busy' | 'assist-off' | 'rest-below' | 'contract' | 'fever';
  detail: string | null;
}

/** 寻医计划的纯值副本。 */
export type DecisionPlanView = { tried: SeekLead[]; review: number } & (
  | { phase: 'travel'; lead: SeekLead; reason: null }
  | { phase: 'deferred'; lead: null; reason: string }
  | { phase: 'waiting'; lead: null; reason: string }
);

/** 决定当时手头的事。 */
export interface DecisionStepView {
  activity: Activity['kind'] | null;
  left: number | null;
  total: number | null;
}

/** 一次决定的只读记录。所有字段都是纯值，不含世界引用。 */
export interface DecisionTrace {
  month: number;
  person: number;
  previousPlan: DecisionPlanView | null;
  plan: DecisionPlanView | null;
  review: number | null;
  previousStep: DecisionStepView;
  step: DecisionStepView;
  stop: DecisionStop | null;
  choices: DecisionChoice[];
  blocked: DecisionBlocked[];
  evidence: DecisionEvidence[];
  gates: DecisionGate[];
  action: DecisionAction | null;
}

/** 引擎内的只读收集口。只在原决策循环里写入，不触发任何随机或事件。 */
export interface DecisionTraceSink {
  person: number;
  push: (trace: DecisionTrace) => void;
}

/** 寻医评估同时留下的说明：提前返回原因与人物自己知道的线索。 */
export interface SeekAudit {
  reason: string | null;
  notes: DecisionEvidence[];
}
