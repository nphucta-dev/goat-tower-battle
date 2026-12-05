/* global console */
// Derived evidence only. Raw module results are never edited.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const root = 'docs/qa/05b-backend-optimization';
const baseline = 'docs/qa/05a-performance-baseline/raw-supervised-run';
const read = (path) => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const save = (name, data) => writeFileSync(join(root, name), JSON.stringify(data, null, 2));
const reduction = (before, after) => before > 0 ? (before - after) / before * 100 : null;
assert.equal(reduction(100, 25), 75); assert.equal(reduction(0, 0), null);
const metrics = [];
const compare = (metric, before, after, condition) => {
  assert.ok(Number.isFinite(before) && Number.isFinite(after), `Missing numeric evidence: ${metric}`);
  metrics.push({ metric, status: 'measured', before, after, improvementPercent: reduction(before, after), condition });
};
const beforeDb = read(join(baseline, 'database-results.json'));
const afterDb = read(join(root, 'after/database-results.json'));
for (const size of [1000, 10000, 100000]) {
  const pick = (data) => data.runs.find((r) => r.mode === 'disk-WAL-FULL' && r.size === size);
  const before = pick(beforeDb); const after = pick(afterDb); assert.ok(before && after);
  for (const query of ['providerStats', 'unmapped', 'historySource']) {
    assert.equal(before.queries[query].count, after.queries[query].count);
    compare(`${query} mean ${size}`, before.queries[query].mean, after.queries[query].mean, 'ms; identical 05A seed/distribution, WAL/FULL, 30 warmed production wrapper reads; not HTTP');
  }
  compare(`engineIngest P95 ${size}`, before.ingest.timings.engineIngest.p95, after.ingest.timings.engineIngest.p95, 'ms; 300 actual combo messages, WAL/FULL, in-process engine. Negative improvement is a write-cost regression.');
}
const beforeRp = read(join(root, 'before-readpressure/dashboard-readpressure.json'));
const afterRp = read(join(root, 'after-readpressure/dashboard-readpressure.json'));
assert.equal(afterRp.results.length, 18); assert.equal(beforeRp.results.length, 18);
const conditions = ['overlay-only', 'overview', 'statistics', 'history', 'mapping'];
const requests = (r) => r.admin ? Object.values(r.admin.requests).reduce((a, b) => a + b, 0) : 0;
const paired = [];
for (const condition of conditions) {
  const before = beforeRp.results.filter((r) => r.condition === condition);
  const after = afterRp.results.filter((r) => r.condition === condition);
  assert.equal(before.length, 3); assert.equal(after.length, 3);
  assert.ok(after.every((r) => r.counts.sent === 300 && r.counts.committed === 300 && r.counts.received === 300 && r.counts.lost === 0 && r.correctness.pass));
  const avg = (rs, fn) => rs.reduce((sum, r) => sum + fn(r), 0) / rs.length;
  compare(`Admin requests ${condition}`, avg(before, requests), avg(after, requests), 'count/30s window, mean across 3 runs; target10MOCK/s, achieved rates differ and are recorded');
  compare(`HTTP ingest window-max P95 ${condition}`, Math.max(...before.map((r) => r.httpMockIngestMs.p95)), Math.max(...after.map((r) => r.httpMockIngestMs.p95)), 'ms; max of 3 per-window P95 values, not pooled P95; loopback HTTP+WAL/FULL+WS+harness, same target rate');
  paired.push({ condition, beforeRunId: beforeRp.runId, afterRunId: afterRp.runId, before, after });
}
for (const path of Object.keys(beforeRp.queries)) compare(`API ${path} warm mean`, beforeRp.queries[path].warmMs.mean, afterRp.queries[path].warmMs.mean, 'ms; 10 warmed HTTP reads on 100k file ledger, same seed; not isolated SQL');
const availability = {};
for (const module of ['database', 'backend', 'websocket']) {
  const file = join(root, `after/${module}-results.json`);
  availability[module] = existsSync(file) ? 'measured' : 'pending';
  if (existsSync(file)) copyFileSync(file, join(root, `${module}-results.json`));
}
let backend; let websocket;
if (availability.backend === 'measured') {
  backend = read(join(root, 'after/backend-results.json'));
  const before = read(join(baseline, 'backend-results.json'));
  const worst = (data) => Math.max(...data.runs.filter((r) => r.mode === 'disk-WAL-FULL' && r.timings.engineIngest).map((r) => r.timings.engineIngest.p95));
  compare('Core file maximum per-case ingest P95', worst(before), worst(backend), 'ms; full42same rate/storage/repetition cases, max per-case P95 not pooled; engine includes trigger/index costs');
}
if (availability.websocket === 'measured') {
  websocket = read(join(root, 'after/websocket-results.json'));
  const before = read(join(baseline, 'websocket-results.json'));
  for (const key of ['backendToNodeQaProtocolPingPongMs', 'fixtureToProviderProtocolPingPongMs']) compare(`WebSocket ${key} P95`, before.rtt[key].p95, websocket.rtt[key].p95, 'ms; same full protocol ping/pong scope; not physical viewer/display latency');
}
const ready = Object.values(availability).every((value) => value === 'measured');
save('before-after.json', { status: ready ? 'measured-comparison' : 'partial-awaiting-full-modules', baselineCommit: '5df5b65446305f38e0ec86fb1f891a3eff3ccdbc', rawBefore: baseline, modules: availability, provenance: { database: afterDb.provenance, backend: backend?.provenance ?? null, websocket: websocket?.provenance ?? null, beforeReadpressure: beforeRp.runId, afterReadpressure: afterRp.runId }, metrics });
save('dashboard-readpressure.json', { status: 'measured-comparison', before: 'before-readpressure/dashboard-readpressure.json', after: 'after-readpressure/dashboard-readpressure.json', paired, note: 'Target load is equal, achieved throughput is not: before synchronous reads blocked sends. Unsent slots are not lost committed gifts. After visibility recorded visible for both pages.' });
save('event-loop-analysis.json', { status: 'measured-comparison', noIdleSubtraction: true, osSettingsChanged: false, clock: 'Node monotonic; identical monitor resolutions1and10ms in every readpressure window',
  idleTimerCalibration: existsSync(join(root, 'event-loop-calibration.json')) ? read(join(root, 'event-loop-calibration.json')) : { status: 'not tested' },
  before: beforeRp.results.map((r) => ({ condition: r.condition, repetition: r.repetition, eventLoop: r.eventLoop, utilization: r.eventLoopUtilization, counts: r.counts })),
  after: afterRp.results.map((r) => ({ condition: r.condition, repetition: r.repetition, eventLoop: r.eventLoop, utilization: r.eventLoopUtilization, counts: r.counts })),
  conclusion: 'Idle P95 near16ms persists at both monitor resolutions; effective timer/scheduling floor is inferred, exact Windows timer configuration is unverified. Long blocking must be assessed with P99/max and ELU, not hidden by P95 or subtracted idle quantiles.' });
const fmt = (value) => value === null ? 'unavailable' : Number(value).toFixed(3);
writeFileSync(join(root, 'comparison.md'), `# Before / after 05B\n\nStatus: ${ready ? 'measured comparison' : 'partial: full modules still running'}. Raw evidence is immutable; improvement = (Before − After) / Before ×100%. Negative values are regressions.\n\n| Metric | Before | After | Improvement % | Điều kiện đo |\n| --- | ---: | ---: | ---: | --- |\n${metrics.map((r) => `| ${r.metric} | ${fmt(r.before)} | ${fmt(r.after)} | ${fmt(r.improvementPercent)} | ${r.condition} |`).join('\n')}\n\nCounts, tails, samples, query plans, cache conditions and provenance remain in each raw JSON. Do not compare SQL durations with HTTP or cross clocks. Low-sample P99 is descriptive. Overall correctness is reported separately after all selected modules complete.\n`);
console.log(JSON.stringify({ status: ready ? 'measured-comparison' : 'partial', metrics: metrics.length, availability }));
