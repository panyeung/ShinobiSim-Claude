import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { content } from '../engine/helpers';
import { newWorld } from '../engine/helpers';
import { draw } from '../../src/engine/rng';
import { SKILLS } from '../../src/engine/types';
import { Names, SKILL } from '../../src/ui/text';
import {
  decisionActionText, decisionBlockedText, decisionEvidenceText, decisionGateText, decisionPlanText, decisionStepText, decisionStopText,
} from '../../src/ui/decision-text';
import type { DecisionAction, DecisionBlocked, DecisionEvidence, DecisionStop } from '../../src/engine/trace';

const world = newWorld('text');
const names = new Names(world, content);
const clean = (text: string): void => {
  expect(text).not.toMatch(/[A-Za-z]/);
  expect(text).not.toContain('undefined');
  expect(text).not.toContain('·');
};

describe('决策观察文案', () => {
  it('行动、中断、受阻、计划、步骤、依据与抽取都只有中文说明', () => {
    const actions: DecisionAction[] = [
      { kind: 'train', skill: 'taijutsu', intense: false },
      { kind: 'train', skill: 'ninjutsu', intense: true },
      { kind: 'seek', to: 'p1', doctor: 0 },
      { kind: 'travel', to: 'p2', contract: null },
      { kind: 'travel', to: 'p2', contract: 'c1' },
      { kind: 'rest', reason: 'need' }, { kind: 'rest', reason: 'policy' }, { kind: 'rest', reason: 'fever' }, { kind: 'rest', reason: 'fallback' },
      { kind: 'teach', student: 1, skill: 'craft', technique: null },
      { kind: 'teach', student: 1, skill: 'craft', technique: content.techniques[0].id },
      { kind: 'rehearse', combo: 'basic', partners: [1, 2] },
      { kind: 'work', contract: 'c1' },
    ];
    for (const action of actions) clean(decisionActionText(names, action));

    const stops: DecisionStop[] = [
      { kind: 'young', detail: null },
      { kind: 'busy', detail: 'travel' }, { kind: 'busy', detail: 'captive' }, { kind: 'busy', detail: 'realm' }, { kind: 'busy', detail: 'busy' },
      { kind: 'assist-off', detail: null }, { kind: 'rest-below', detail: null },
      { kind: 'contract', detail: 'work' }, { kind: 'contract', detail: 'travel' }, { kind: 'fever', detail: null },
    ];
    for (const stop of stops) clean(decisionStopText(stop));

    const blocked: DecisionBlocked[] = [
      { kind: 'train', reason: 'energy', detail: null }, { kind: 'train', reason: 'policy-focus', detail: 'taijutsu' },
      { kind: 'rest', reason: 'need-low', detail: null }, { kind: 'seek', reason: 'no-need', detail: null },
      { kind: 'seek', reason: 'too-young', detail: null }, { kind: 'seek', reason: 'assist-off', detail: null },
      { kind: 'seek', reason: 'assist-seek-off', detail: null }, { kind: 'seek', reason: 'assist-travel-off', detail: null },
      { kind: 'seek', reason: 'minor', detail: null }, { kind: 'seek', reason: 'travel-active', detail: null },
      { kind: 'seek', reason: 'deferred-known', detail: null }, { kind: 'seek', reason: 'none', detail: null },
      { kind: 'seek', reason: 'deferred:busy', detail: null }, { kind: 'seek', reason: 'deferred:contract', detail: null }, { kind: 'seek', reason: 'deferred:fever', detail: null },
      { kind: 'seek', reason: 'waiting:no-lead', detail: null }, { kind: 'seek', reason: 'waiting:missed', detail: null },
      { kind: 'seek', reason: 'waiting:local', detail: null }, { kind: 'seek', reason: 'waiting:no-route', detail: null }, { kind: 'seek', reason: 'waiting:outscored', detail: null },
      { kind: 'travel', reason: 'policy-travel', detail: null }, { kind: 'travel', reason: 'holds', detail: null },
      { kind: 'travel', reason: 'age', detail: null }, { kind: 'travel', reason: 'no-route', detail: null },
      { kind: 'teach', reason: 'policy-focus', detail: 'craft' }, { kind: 'teach', reason: 'skill-low', detail: 'craft' },
      { kind: 'teach', reason: 'no-student', detail: 'craft' }, { kind: 'teach', reason: 'pass-gate', detail: null }, { kind: 'teach', reason: 'no-heirloom', detail: null },
      { kind: 'rehearse', reason: 'player', detail: null }, { kind: 'rehearse', reason: 'age', detail: null },
      { kind: 'rehearse', reason: 'skill-low', detail: null }, { kind: 'rehearse', reason: 'in-team', detail: null },
      { kind: 'rehearse', reason: 'combo-gate', detail: null }, { kind: 'rehearse', reason: 'no-partners', detail: null },
    ];
    for (const item of blocked) clean(decisionBlockedText(item));

    const plans = [
      { phase: 'travel' as const, reason: null, lead: { doctor: 0, place: 'p1', source: 'witness' as const, learned: 0 }, tried: [], review: 3 },
      { phase: 'deferred' as const, reason: 'busy', lead: null, tried: [], review: 3 },
      { phase: 'waiting' as const, reason: 'no-lead', lead: null, tried: [], review: 3 },
      null,
    ];
    for (const plan of plans) clean(decisionPlanText(names, plan));

    clean(decisionStepText({ activity: null, left: null, total: null }));
    clean(decisionStepText({ activity: 'travel', left: 2, total: 3 }));

    const notes: DecisionEvidence[] = [
      { doctor: 0, place: 'p1', source: 'witness', learned: 0, confidence: 6000, status: 'chosen' },
      { doctor: 1, place: 'p2', source: 0, learned: 1, confidence: null, status: 'outranked' },
      { doctor: 2, place: 'p3', source: 1, learned: 2, confidence: 500, status: 'weak' },
    ];
    for (const note of notes) clean(decisionEvidenceText(names, note));

    clean(decisionGateText({ kind: 'decide', bound: 1500, value: 700 }));
    clean(decisionGateText({ kind: 'pass', bound: 800, passed: true }));
    clean(decisionGateText({ kind: 'combo', bound: 800, passed: false }));
  });

  it('方针受阻写明 detail 是被排除、不修习的技能（属性测试）', () => {
    fc.assert(fc.property(fc.constantFrom(...SKILLS), (skill) => {
      const text = decisionBlockedText({ kind: 'train', reason: 'policy-focus', detail: skill });
      const name = SKILL[skill];
      expect(text).toContain(name);
      expect(text).not.toContain(`只练${name}`);
      expect(text).not.toMatch(new RegExp(`(?:允许|只练)[^，。；]*${name}`));
      expect(text).toMatch(/不修习|不练/);
      clean(text);
      return true;
    }), { numRuns: SKILLS.length * 3 });
    const generic = decisionBlockedText({ kind: 'train', reason: 'policy-focus', detail: null });
    expect(generic).not.toContain('undefined');
    clean(generic);
  });

  it('抽取门百分比保真到 0.01% 且 decide 上界为可达最大值（属性测试）', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 10000 }), (bound) => {
      for (const kind of ['combo', 'pass'] as const) {
        const text = decisionGateText({ kind, bound, passed: true });
        const found = text.match(/（([0-9]+(?:\.[0-9]+)?)%）/);
        expect(found).not.toBeNull();
        const chance = Number(found![1]);
        expect(chance).not.toBe(0);
        expect(Math.abs(chance - bound / 100)).toBeLessThanOrEqual(0.01);
        expect(text).not.toMatch(/(^|[^0-9.])0(?:\.0+)?%/);
        clean(text);
      }
      const value = draw('gate-prop', {}, 'decide', bound);
      const text = decisionGateText({ kind: 'decide', bound, value });
      const upper = text.match(/范围 0 到 (\d+)/);
      expect(upper).not.toBeNull();
      const max = Number(upper![1]);
      expect(max).toBe(bound - 1);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(max);
      expect(text).toContain(`抽取：${value}（范围 0 到 ${max}）`);
      clean(text);
      return true;
    }), { numRuns: 300 });
  });
});
