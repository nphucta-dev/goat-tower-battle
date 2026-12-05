import { resolve, sep } from 'node:path';

export const benchmarkModules = ['database', 'backend', 'websocket', 'renderer'] as const;
export function benchmarkOptions(args: string[]) {
  const full = args.includes('--full'); const headed = args.includes('--headed');
  const outputArg = args.find((arg) => arg.startsWith('--output='));
  if (outputArg === '--output=') throw new Error('Benchmark output directory is required.');
  const output = resolve(outputArg?.slice('--output='.length) ?? `docs/qa/05b-backend-optimization/${full ? 'after' : 'quick'}`);
  const protectedRoot = resolve('docs/qa/05a-performance-baseline').toLowerCase();
  const comparisonPath = output.toLowerCase();
  if (comparisonPath === protectedRoot || comparisonPath.startsWith(protectedRoot + sep)) throw new Error('QA05A baseline is protected; choose a separate output directory.');
  const only = args.find((arg) => arg.startsWith('--only='))?.slice('--only='.length);
  const modules = only === undefined ? [...benchmarkModules] : only.split(',');
  if (!modules.length || new Set(modules).size !== modules.length || modules.some((name) => !benchmarkModules.includes(name as typeof benchmarkModules[number]))) throw new Error('Unknown or duplicate benchmark module.');
  return { full, headed, output, modules: modules as (typeof benchmarkModules[number])[] };
}
