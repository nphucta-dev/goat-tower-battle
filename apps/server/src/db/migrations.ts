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
` }, { version: 2, sql: 'SELECT 1; -- Settings safety normalization is applied in the same transaction by GameStore.' }];
