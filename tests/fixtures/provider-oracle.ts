import type { GameStore } from '../../apps/server/src/db/store.ts';

// Frozen pre-05B SQL: independent oracle, never used by production reads.
export function legacyProviderRows(store: GameStore, sessionId: string) {
  return store.db.prepare(`SELECT CASE WHEN json_extract(data,'$.rule.enabled')=1 THEN json_extract(data,'$.rule.team') ELSE NULL END AS team,
    SUM(json_extract(data,'$.quantityDelta')) AS gifts,
    SUM(CASE WHEN json_type(data,'$.event.coinValue') IS NULL THEN json_extract(data,'$.quantityDelta') ELSE 0 END) AS missing,
    SUM(COALESCE(json_extract(data,'$.event.coinValue'),0)*json_extract(data,'$.quantityDelta')) AS coins
    FROM event_ledger WHERE source='tikfinity' AND status NOT IN ('pending','quarantined')
    AND json_extract(data,'$.event.providerSessionId')=? GROUP BY team`).all(sessionId);
}
export function legacyCatalog(store: GameStore, limit = 50, offset = 0) {
  return store.db.prepare(`SELECT json_extract(e.data,'$.event.giftId') AS giftId,
    MAX(json_extract(e.data,'$.event.giftName')) AS giftName, SUM(json_extract(e.data,'$.quantityDelta')) AS quantity,
    MAX(json_extract(e.data,'$.receivedAt')) AS lastReceivedAt FROM event_ledger e
    WHERE e.source='tikfinity' AND e.status NOT IN ('pending','quarantined')
    AND json_type(e.data,'$.event.giftId')='text'
    AND NOT EXISTS (SELECT 1 FROM gift_rules r WHERE r.archived=0
      AND json_extract(r.data,'$.giftId')=json_extract(e.data,'$.event.giftId'))
    GROUP BY json_extract(e.data,'$.event.giftId') ORDER BY lastReceivedAt DESC LIMIT ? OFFSET ?`).all(limit, offset);
}
