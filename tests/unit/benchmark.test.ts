import test from 'node:test';
import assert from 'node:assert/strict';
import { Samples } from '../../scripts/benchmark/backend.ts';

test('benchmark summaries preserve unavailable empty data, exact moments and bounded samples', () => {
  const samples = new Samples();
  assert.equal(samples.result().p95, null);
  assert.equal(samples.result().mean, null);
  for (let n = 1; n <= 100; n++) samples.add(n);
  assert.equal(samples.result().p50, 50);
  assert.equal(samples.result().p95, 95);
  assert.equal(samples.result().p99, 99);
  assert.equal(samples.result().mean, 50.5);
  for (let n = 101; n <= 40000; n++) samples.add(n);
  const result = samples.result();
  assert.equal(result.count, 40000); assert.equal(result.sampledCount, 30000);
  assert.equal(result.min, 1); assert.equal(result.max, 40000);
  assert.throws(() => samples.add(NaN));
  assert.throws(() => samples.add(-1));
});
import { createBrowserBenchmark, benchmarkEnabled } from '../../apps/web/src/benchmark.ts';
test('browser benchmark is off by default and bounded opt-in probe correlates postrender without timers', () => {
  assert.equal(benchmarkEnabled, false);
  const sample = { objects: 193, activeObjects: 40, particles: 0, tweens: 0, textures: 10, animating: false, effectsActive: false };
  const off = createBrowserBenchmark(false); off.mark({ sessionId: 'qa', revision: 1 }, 'rendererApplied', 1); off.postRender(sample, 2);
  assert.equal(off.read().marks.length, 0); assert.equal(off.read().frames.length, 0);
  const on = createBrowserBenchmark(true);
  on.mark({ sessionId: 'qa', revision: 1, eventId: 'synthetic' }, 'rendererPresented', 1);
  on.mark({ sessionId: 'qa', revision: 1 }, 'rendererPresented', 99);
  on.postRender(sample, 2);
  assert.equal(on.read().marks[0]!.stages['rendererPresented'], 1);
  assert.equal(on.read().marks[0]!.stages['firstPresentationPostRender'], 2);
  for (let i = 2; i < 4000; i++) on.mark({ sessionId: 'qa', revision: i }, 'rendererApplied', i);
  for (let i = 3; i < 14000; i++) on.postRender(sample, i);
  assert.equal(on.read().marks.length, 2048); assert.ok(on.read().droppedMarks > 0);
  assert.equal(on.read().frames.length, 12000); assert.ok(on.read().droppedFrames > 0);
  on.reset(); assert.equal(on.read().marks.length, 0); assert.equal(on.read().frames.length, 0); assert.equal(on.read().droppedFrames, 0);
});
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep, basename } from 'node:path';
import { generateReports } from '../../scripts/benchmark/report.ts';
test('benchmark report rejects mixed runs, absent overload protection and zero-send subscriber pass', async () => {
  const path = await mkdtemp(join(tmpdir(), 'goat-report-test-'));
  try {
    const provenance = { runId: 'synthetic-unit-run' };
    const datasets = {
      backend: { provenance, runs: Array.from({ length: 42 }, () => ({ correctness: { pass: true } })) },
      database: { provenance, runs: Array.from({ length: 6 }, () => ({ correctness: { pass: true } })) },
      websocket: { provenance, correctness: { pass: true }, load: Array.from({ length: 21 }, () => ({ targetMessagesPerSecond: 125, protection: { rateLimitObserved: true }, correctness: { pass: true } })), clientScenarios: Array.from({ length: 5 }, () => ({ healthyClientsReceivedAllPresentations: true, sent: 1, expected: 1 })) },
      renderer: { provenance, results: Array.from({ length: 35 }, () => ({ correctness: { valid: true } })), dashboard: Array.from({ length: 6 }, () => ({})) },
    };
    const save = async () => { for (const [name, value] of Object.entries(datasets)) await writeFile(join(path, `${name}-results.json`), JSON.stringify(value)); await generateReports(path); return JSON.parse(await readFile(join(path, 'correctness-results.json'), 'utf8')) as { status: string; consistentProvenance: boolean }; };
    assert.equal((await save()).status, 'measured-pass');
    datasets.websocket.load[0]!.protection.rateLimitObserved = false;
    assert.notEqual((await save()).status, 'measured-pass');
    datasets.websocket.load[0]!.protection.rateLimitObserved = true;
    datasets.websocket.clientScenarios[0]!.sent = 0;
    assert.notEqual((await save()).status, 'measured-pass');
    datasets.websocket.clientScenarios[0]!.sent = 1;
    datasets.backend.provenance = { runId: 'different-synthetic-run' };
    assert.equal((await save()).consistentProvenance, false);
    // Explicit module scope must ignore stale excluded files but match its own manifest.
    await writeFile(join(path, 'run.json'), JSON.stringify({ runId: provenance.runId, mode: 'full', modules: ['database'] }));
    assert.equal((await save()).status, 'measured-pass');
    const scoped = JSON.parse(await readFile(join(path, 'correctness-results.json'), 'utf8')) as { modules: string[]; excludedModules: string[]; cases: unknown[] };
    assert.deepEqual(scoped.modules, ['database']); assert.equal(scoped.cases.length, 6);
    assert.deepEqual(scoped.excludedModules, ['backend', 'websocket', 'renderer']);
    await writeFile(join(path, 'run.json'), JSON.stringify({ runId: 'stale-manifest', mode: 'full', modules: ['database'] }));
    assert.equal((await save()).consistentProvenance, false);
  } finally {
    assert.ok(resolve(path).startsWith(resolve(tmpdir()) + sep)); assert.ok(basename(path).startsWith('goat-report-test-'));
    await rm(path, { recursive: true, force: true });
  }
});
