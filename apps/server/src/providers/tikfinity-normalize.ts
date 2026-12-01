import { createHash } from 'node:crypto';
import { normalizedEventSchema } from '@goat/shared';
import type { NormalizedEvent } from '@goat/shared';

type Outcome = { kind: 'gift'; event: NormalizedEvent } | { kind: 'rejected'; reason: string } | { kind: 'unsupported'; reason: string };
const record = (value: unknown): Record<string, unknown> | null => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const identity = (value: unknown) => typeof value === 'string' && /^[\w:-]{1,80}$/.test(value) ? value : null;
const numericId = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? String(value)
  : typeof value === 'string' && /^\d{1,80}$/.test(value) ? value : null;
const name = (value: unknown, length: number) => typeof value === 'string' ? [...value].filter((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127).join('').slice(0, length) : undefined;

/** Documented connector v1.1.9 flat gift profile; NOT a claim about the installed TikFinity version. */
export function normalizeTikfinity(input: unknown, { fixtures = false, trustCoins = false } = {}): Outcome {
  const envelope = record(input);
  if (!envelope || typeof envelope['event'] !== 'string') return { kind: 'rejected', reason: 'invalid_envelope' };
  if (envelope['fixture'] === true && !fixtures) return { kind: 'rejected', reason: 'fixture_refused' };
  if (envelope['event'] !== 'gift') return { kind: 'unsupported', reason: 'unsupported_event' };
  const d = record(envelope['data']);
  if (!d) return { kind: 'rejected', reason: 'invalid_gift' };
  const id = identity(d['msgId']); // Never stringify unsafe numeric message IDs or fabricate missing IDs.
  const userId = identity(d['userId']); const giftId = numericId(d['giftId']);
  if (!id || !userId || !giftId) return { kind: 'rejected', reason: 'missing_reliable_identity' };
  const rawTime = d['timestamp'] ?? d['createTime'];
  const time = typeof rawTime === 'number' ? rawTime : typeof rawTime === 'string' && /^\d{13}$/.test(rawTime) ? Number(rawTime) : NaN;
  if (!Number.isSafeInteger(time) || time < 946684800000 || time > Date.now() + 300000) return { kind: 'rejected', reason: 'invalid_timestamp' };
  if (d['timestamp'] !== undefined && d['createTime'] !== undefined && Number(d['createTime']) !== time) return { kind: 'rejected', reason: 'conflicting_timestamp' };
  const quantity = d['repeatCount']; const type = d['giftType'];
  if (!Number.isSafeInteger(quantity) || Number(quantity) < 1 || Number(quantity) > 1000000
    || !Number.isSafeInteger(type) || Number(type) < 0 || Number(type) > 100) return { kind: 'rejected', reason: 'invalid_quantity_or_gift_type' };
  const group = identity(d['groupId']);
  if (type === 1 && (typeof d['repeatEnd'] !== 'boolean' || !group)) return { kind: 'rejected', reason: 'missing_reliable_streak' };
  const giftName = name(d['giftName'], 120); const username = name(d['uniqueId'], 80);
  const coins = d['diamondCount'];
  const event = normalizedEventSchema.safeParse({ source: 'tikfinity', id, giftId,
    userId: createHash('sha256').update(userId).digest('hex'), timestamp: new Date(time).toISOString(), quantity,
    ...(giftName === undefined ? {} : { giftName }), ...(username === undefined ? {} : { username }),
    ...(type === 1 ? { streak: { key: `${giftId}:${group}`, cumulative: quantity, final: d['repeatEnd'] } } : {}),
    ...(trustCoins && typeof coins === 'number' && Number.isSafeInteger(coins) && coins >= 0 && coins <= 1000000 ? { coinValue: coins } : {}),
  });
  return event.success ? { kind: 'gift', event: event.data } : { kind: 'rejected', reason: 'invalid_normalized_event' };
}
