import { beliefOf, learn, pruneRelayReceipts, relayConfidence } from './beliefs';
import { present, type Sim } from '../sim';
import type { Belief, Person, RelayEvidence } from '../types';

export const MAX_RELAY_RECEIPTS = 4096;

export interface RelayInput {
  recipientId: number;
  healerId: number;
  expectedEvidence: RelayEvidence;
}

const evidenceOf = (belief: Belief): RelayEvidence => ({ value: belief.value, source: belief.source, learned: belief.learned });

const sameEvidence = (belief: Belief, evidence: RelayEvidence): boolean =>
  belief.value === evidence.value && belief.source === evidence.source && belief.learned === evidence.learned;

const sameReceiptVersion = (receipt: { value: string; source: Belief['source']; learned: number }, evidence: RelayEvidence): boolean =>
  receipt.value === evidence.value && receipt.source === evidence.source && receipt.learned === evidence.learned;

const validSource = (source: unknown, size: number): source is Belief['source'] =>
  source === 'witness' || (Number.isInteger(source) && (source as number) >= 0 && (source as number) < size);

/** 命令只带人物引用和来源版本；字段不全或夹带别的东西一律按无效处理。 */
function evidenceProblem(raw: unknown, size: number): string | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return 'INVALID_VALUE';
  const keys = Object.keys(raw);
  if (keys.length !== 3 || !('value' in raw) || !('source' in raw) || !('learned' in raw)) return 'INVALID_VALUE';
  const { value, source, learned } = raw as Partial<RelayEvidence>;
  if (typeof value !== 'string' || value.length > 200) return 'INVALID_VALUE';
  if (!validSource(source, size)) return 'INVALID_VALUE';
  if (!Number.isInteger(learned)) return 'INVALID_VALUE';
  return null;
}

/** 可当面转告的记录：自己知道、来源可查、地点有效且折成八折后仍不低于一千。 */
export function withRelayEvidence(belief: Belief): boolean {
  return relayConfidence(belief.confidence) >= 1000;
}

export function relayProblem(sim: Sim, actor: Person, input: RelayInput): string | null {
  const { recipientId, healerId, expectedEvidence } = input;
  const size = sim.w.people.length;
  if (!Number.isInteger(recipientId) || !Number.isInteger(healerId) || recipientId < 0 || recipientId >= size || healerId < 0 || healerId >= size) return 'INVALID_VALUE';
  const shape = evidenceProblem(expectedEvidence, size);
  if (shape !== null) return shape;
  if (recipientId === actor.id) return 'RELAY_SELF';
  const recipient = sim.person(recipientId);
  if (!present(actor) || !present(recipient) || recipient.loc !== actor.loc) return 'CHARACTER_UNAVAILABLE';
  const belief = beliefOf(actor, 'location', String(healerId));
  if (belief === undefined) return 'RELAY_NO_EVIDENCE';
  if (!sameEvidence(belief, expectedEvidence)) return 'RELAY_EVIDENCE_CHANGED';
  if (!sim.w.provinces.includes(belief.value)) return 'RELAY_BAD_PLACE';
  if (beliefOf(actor, 'alive', String(healerId))?.value === 'no') return 'RELAY_TARGET_GONE';
  if (!withRelayEvidence(belief)) return 'RELAY_TOO_FAINT';
  if (actor.relayReceipts?.some((receipt) => receipt.recipient === recipientId && receipt.healer === healerId && sameReceiptVersion(receipt, expectedEvidence))) return 'RELAY_ALREADY';
  if ((actor.relayReceipts?.length ?? 0) >= MAX_RELAY_RECEIPTS) return 'RELAY_LIMIT';
  return null;
}

/** 情报页列出自己已知、可以当面转告的位置记录；不读远方人物的真实生死与位置。 */
export function relayableEvidence(sim: Sim, person: Person): { healer: number; evidence: RelayEvidence }[] {
  const out: { healer: number; evidence: RelayEvidence }[] = [];
  for (const belief of person.beliefs) {
    if (belief.topic !== 'location') continue;
    const healer = Number(belief.subject);
    if (!Number.isInteger(healer) || String(healer) !== belief.subject || healer < 0 || healer >= sim.w.people.length) continue;
    if (!sim.w.provinces.includes(belief.value)) continue;
    if (beliefOf(person, 'alive', belief.subject)?.value === 'no') continue;
    if (!withRelayEvidence(belief)) continue;
    out.push({ healer, evidence: evidenceOf(belief) });
  }
  return out;
}

/**
 * 当面忠实转述：地点照发送人记下的原样说，来源记为发送人，置信度取八折，获知月用当月。
 * 不调用失真函数，也不消耗传闻随机流。写后核对实际留存值，但采信结果不进入回执和事件。
 */
export function relayHealerLocation(sim: Sim, actor: Person, input: RelayInput): boolean {
  const { recipientId, healerId } = input;
  const recipient = sim.person(recipientId);
  const original = beliefOf(actor, 'location', String(healerId))!;
  const confidence = relayConfidence(original.confidence);
  const message: Belief = {
    topic: 'location', subject: String(healerId), value: original.value, confidence, source: actor.id, learned: sim.w.month,
  };
  learn(recipient, message);
  const kept = beliefOf(recipient, 'location', String(healerId));
  const accepted = kept !== undefined && kept.value === message.value && kept.source === actor.id
    && kept.confidence === confidence && kept.learned === sim.w.month;
  pruneRelayReceipts(actor);
  const receipts = actor.relayReceipts ?? (actor.relayReceipts = []);
  receipts.push({ recipient: recipientId, healer: healerId, ...evidenceOf(original) });
  sim.emit('healer_relayed', [actor.id, recipient.id], { subject: String(healerId), value: original.value }, 1);
  return accepted;
}

export function validRelayReceipts(person: Person, size: number, provinces: readonly string[]): boolean {
  const receipts = person.relayReceipts;
  if (receipts === undefined) return true;
  if (person.died !== null || receipts.length > MAX_RELAY_RECEIPTS) return false;
  const personId = (id: number): boolean => Number.isInteger(id) && id >= 0 && id < size;
  return receipts.every((receipt) => {
    if (!personId(receipt.recipient) || !personId(receipt.healer)) return false;
    if (receipt.recipient === person.id) return false;
    if (!provinces.includes(receipt.value)) return false;
    if (!validSource(receipt.source, size)) return false;
    if (!Number.isInteger(receipt.learned)) return false;
    const belief = beliefOf(person, 'location', String(receipt.healer));
    return belief !== undefined && sameReceiptVersion(belief, receipt) && withRelayEvidence(belief);
  });
}
