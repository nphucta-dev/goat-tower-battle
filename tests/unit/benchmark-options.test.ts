import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { benchmarkOptions } from '../../scripts/benchmark/options.ts';

test('benchmark explicit output and selected modules preserve baseline destination and reject invalid input', () => {
  const options = benchmarkOptions(['--full', '--only=database,backend,websocket', '--output=docs/qa/05b-backend-optimization/after']);
  assert.equal(options.output, resolve('docs/qa/05b-backend-optimization/after'));
  assert.equal(options.full, true); assert.deepEqual(options.modules, ['database', 'backend', 'websocket']);
  assert.throws(() => benchmarkOptions(['--output=']), /output/i);
  assert.throws(() => benchmarkOptions(['--only=not-a-suite']), /module/i);
  assert.throws(() => benchmarkOptions(['--only=database,database']), /module/i);
  assert.equal(benchmarkOptions(['--full']).output, resolve('docs/qa/05b-backend-optimization/after'));
  assert.throws(() => benchmarkOptions(['--output=docs/qa/05a-performance-baseline']), /protected/i);
  assert.throws(() => benchmarkOptions(['--output=docs/qa/05a-performance-baseline/quick']), /protected/i);
});
