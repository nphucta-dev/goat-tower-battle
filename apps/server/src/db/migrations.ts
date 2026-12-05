export const migrations = [{ version: 1, sql: `
CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL) STRICT;
CREATE TABLE settings(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL CHECK(json_valid(data))) STRICT;
CREATE TABLE core_meta(id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0), current_round_id TEXT) STRICT;
CREATE TABLE gift_rules(
  id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data)), archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
  gift_id TEXT GENERATED ALWAYS AS (json_extract(data,'$.giftId')) VIRTUAL,
  enabled INTEGER GENERATED ALWAYS AS (json_extract(data,'$.enabled')) VIRTUAL,
  CHECK(json_extract(data,'$.id')=id)
) STRICT;
CREATE UNIQUE INDEX active_gift_id ON gift_rules(gift_id) WHERE archived=0 AND enabled=1 AND gift_id IS NOT NULL;
CREATE TABLE rounds(
  id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data)),
  source TEXT GENERATED ALWAYS AS (json_extract(data,'$.source')) VIRTUAL,
  status TEXT GENERATED ALWAYS AS (json_extract(data,'$.status')) VIRTUAL,
  winner TEXT GENERATED ALWAYS AS (json_extract(data,'$.winner')) VIRTUAL,
  CHECK(json_extract(data,'$.id')=id),
  CHECK(source IN ('mock','tikfinity')),
  CHECK(status IN ('RUNNING','PAUSED','FINISHED','STOPPED')),
  CHECK(json_extract(data,'$.targetBricks') BETWEEN 1 AND 1000000),
  CHECK(json_extract(data,'$.bricks.messi') BETWEEN 0 AND json_extract(data,'$.targetBricks')),
  CHECK(json_extract(data,'$.bricks.ronaldo') BETWEEN 0 AND json_extract(data,'$.targetBricks')),
  CHECK((status='FINISHED' AND winner IN ('messi','ronaldo')) OR (status!='FINISHED' AND winner IS NULL))
) STRICT;
CREATE TABLE event_ledger(
  sequence INTEGER PRIMARY KEY, source TEXT NOT NULL CHECK(source IN ('mock','tikfinity')), event_id TEXT NOT NULL,
  round_id TEXT REFERENCES rounds(id), status TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)),
  UNIQUE(source,event_id)
) STRICT;
CREATE INDEX events_round ON event_ledger(round_id,sequence);
CREATE TABLE streak_state(
  source TEXT NOT NULL, user_id TEXT NOT NULL, streak_key TEXT NOT NULL, round_id TEXT REFERENCES rounds(id),
  gift_identity TEXT NOT NULL, cumulative INTEGER NOT NULL CHECK(cumulative>=0), finalized INTEGER NOT NULL CHECK(finalized IN(0,1)),
  PRIMARY KEY(source,user_id,streak_key)
) STRICT;
CREATE TABLE session_stats(source TEXT PRIMARY KEY CHECK(source IN ('mock','tikfinity')), data TEXT NOT NULL CHECK(json_valid(data))) STRICT;
CREATE TABLE pending_streaks(
  source TEXT NOT NULL, user_id TEXT NOT NULL, gift_identity TEXT NOT NULL,
  round_id TEXT REFERENCES rounds(id), blocked INTEGER NOT NULL CHECK(blocked IN(0,1)),
  PRIMARY KEY(source,user_id,gift_identity)
) STRICT;
CREATE TABLE audit_log(sequence INTEGER PRIMARY KEY, timestamp TEXT NOT NULL, action TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data))) STRICT;
` }, { version: 2, sql: 'SELECT 1; -- Settings safety normalization is applied in the same transaction by GameStore.' },
{ version: 3, sql: `
CREATE TABLE provider_session_totals(
  session_id TEXT NOT NULL, team TEXT NOT NULL, gifts INTEGER NOT NULL, missing INTEGER NOT NULL, coins INTEGER NOT NULL,
  PRIMARY KEY(session_id,team)
) STRICT;
CREATE TABLE provider_gift_totals(
  gift_id TEXT PRIMARY KEY, gift_name TEXT, quantity INTEGER NOT NULL, last_received_at TEXT
) STRICT;
CREATE INDEX provider_gifts_recent ON provider_gift_totals(last_received_at DESC);
CREATE INDEX events_source_sequence ON event_ledger(source,sequence DESC);
CREATE INDEX rounds_source ON rounds(source);
CREATE INDEX provider_rejections_session ON audit_log(action,json_extract(data,'$.providerSessionId'));
CREATE INDEX current_gift_mapping ON gift_rules(gift_id) WHERE archived=0;

INSERT INTO provider_session_totals
SELECT COALESCE(json_extract(data,'$.event.providerSessionId'),''),
  CASE WHEN json_extract(data,'$.rule.enabled')=1 THEN COALESCE(json_extract(data,'$.rule.team'),'') ELSE '' END,
  SUM(json_extract(data,'$.quantityDelta')),
  SUM(CASE WHEN json_type(data,'$.event.coinValue') IS NULL THEN json_extract(data,'$.quantityDelta') ELSE 0 END),
  SUM(COALESCE(json_extract(data,'$.event.coinValue'),0)*json_extract(data,'$.quantityDelta'))
FROM event_ledger WHERE source='tikfinity' AND status NOT IN ('pending','quarantined') GROUP BY 1,2;
INSERT INTO provider_gift_totals
SELECT json_extract(data,'$.event.giftId'), MAX(json_extract(data,'$.event.giftName')),
  SUM(json_extract(data,'$.quantityDelta')), MAX(json_extract(data,'$.receivedAt'))
FROM event_ledger WHERE source='tikfinity' AND status NOT IN ('pending','quarantined')
  AND json_type(data,'$.event.giftId')='text' GROUP BY 1;

-- Ledger is append-only. Both projections are part of the inserting transaction,
-- including direct QA seeds; duplicate inserts and rollbacks cannot advance them.
CREATE TRIGGER provider_receipt_totals AFTER INSERT ON event_ledger
WHEN NEW.source='tikfinity' AND NEW.status NOT IN ('pending','quarantined')
BEGIN
  INSERT INTO provider_session_totals VALUES(
    COALESCE(json_extract(NEW.data,'$.event.providerSessionId'),''),
    CASE WHEN json_extract(NEW.data,'$.rule.enabled')=1 THEN COALESCE(json_extract(NEW.data,'$.rule.team'),'') ELSE '' END,
    json_extract(NEW.data,'$.quantityDelta'),
    CASE WHEN json_type(NEW.data,'$.event.coinValue') IS NULL THEN json_extract(NEW.data,'$.quantityDelta') ELSE 0 END,
    COALESCE(json_extract(NEW.data,'$.event.coinValue'),0)*json_extract(NEW.data,'$.quantityDelta'))
  ON CONFLICT(session_id,team) DO UPDATE SET gifts=gifts+excluded.gifts, missing=missing+excluded.missing, coins=coins+excluded.coins;
END;
CREATE TRIGGER provider_gift_catalog AFTER INSERT ON event_ledger
WHEN NEW.source='tikfinity' AND NEW.status NOT IN ('pending','quarantined') AND json_type(NEW.data,'$.event.giftId')='text'
BEGIN
  INSERT INTO provider_gift_totals VALUES(json_extract(NEW.data,'$.event.giftId'),json_extract(NEW.data,'$.event.giftName'),
    json_extract(NEW.data,'$.quantityDelta'),json_extract(NEW.data,'$.receivedAt'))
  ON CONFLICT(gift_id) DO UPDATE SET
    gift_name=CASE WHEN gift_name IS NULL OR excluded.gift_name>gift_name THEN excluded.gift_name ELSE gift_name END,
    quantity=quantity+excluded.quantity,
    last_received_at=CASE WHEN last_received_at IS NULL OR excluded.last_received_at>last_received_at THEN excluded.last_received_at ELSE last_received_at END;
END;
` }];
