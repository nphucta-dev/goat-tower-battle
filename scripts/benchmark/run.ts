import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { environment } from './environment.ts';
import { generateReports } from './report.ts';
const full = process.argv.includes('--full');
const headed = process.argv.includes('--headed');
const only = process.argv.find((arg) => arg.startsWith('--only='))?.split('=')[1];
if (only && !['backend','database','websocket','renderer'].includes(only)) throw new Error('Unknown benchmark module');
const base = resolve('docs/qa/05a-performance-baseline');
const output = full ? base : resolve(base, 'quick');
await mkdir(output, { recursive: true });
process.env['GOAT_BENCHMARK'] = '1';
const env = await environment(base);
await writeFile(`${output}/environment.json`, JSON.stringify(env, null, 2));
const runId = randomUUID();
const options = { full, output, headed };
let stopping = false;
process.once('SIGINT', () => { stopping = true; console.error('Stop requested: finishing the current bounded module to preserve cleanup.'); });
const started = performance.now();
for (const name of ['database','backend','websocket','renderer'] as const) {
  if (stopping) break;
  if (only && only !== name) continue;
  console.log(`Benchmark ${name}: ${full ? 'full' : 'quick'} started (isolated QA)`);
  const module = await import(`./${name}.ts`) as Record<string, (input: typeof options) => Promise<unknown>>;
  const fn = module[`run${name[0]!.toUpperCase()}${name.slice(1)}`]!;
  let result: unknown;
  try { result = await fn(options); } catch (error) { await writeFile(`${output}/failure.json`, JSON.stringify({ runId, module: name, error: String(error), failedAt: new Date().toISOString() }, null, 2)); throw error; }
  result = { ...(result as Record<string, unknown>), provenance: { runId, baseline: env.baseline, mode: full ? 'full' : 'quick', recordedAt: new Date().toISOString() } };
  await writeFile(`${output}/${name}-results.json`, JSON.stringify(result, null, 2));
  console.log(`Benchmark ${name}: finished`);
}
const results: Record<string, unknown> = {};
for (const name of ['backend','database','websocket','renderer']) {
  try { results[name] = JSON.parse(await readFile(`${output}/${name}-results.json`, 'utf8')); } catch { results[name] = { status: 'not tested' }; }
}
await writeFile(`${output}/run.json`, JSON.stringify({ runId, mode: full ? 'full' : 'quick', only: only ?? 'all', durationMs: performance.now() - started, completedAt: new Date().toISOString(), environment: env, modules: Object.keys(results) }, null, 2));
await generateReports(output);
console.log(`Results: docs/qa/05a-performance-baseline${full ? '' : '/quick'}`);