import { cpus, freemem, totalmem, platform, release, arch } from 'node:os';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
export async function environment(output: string) {
  let windows: unknown = { status: 'unavailable', reason: 'Run the Windows collection command in methodology.md; CIM may need read permission.' };
  try { windows = JSON.parse((await readFile(`${output}/windows-environment.json`, 'utf8')).replace(/^\uFEFF/, '')); } catch { /* Hardware collection is optional; Node observations remain measured. */ }
  if (process.platform === 'win32') {
    try { windows = JSON.parse((await exec('powershell.exe', ['-NoProfile', '-File', 'scripts/benchmark/environment.ps1'], { timeout: 20000 })).stdout.replace(/^\uFEFF/, '')); } catch { /* Keep the explicitly supplied hardware snapshot when Windows disallows CIM. */ }
  }
  const baseline = (await exec('git', ['rev-parse', 'HEAD'])).stdout.trim();
  const npm = (await exec(process.platform === 'win32' ? 'cmd.exe' : 'npm', process.platform === 'win32' ? ['/d', '/c', 'npm.cmd --version'] : ['--version'])).stdout.trim();
  return { status: 'measured', capturedAt: new Date().toISOString(), baseline, node: process.version, npm, platform: platform(), release: release(), arch: arch(), cpuModel: cpus()[0]?.model.trim(), logicalProcessors: cpus().length, memoryBytes: { total: totalmem(), availableAtStart: freemem() }, windows,
    conditions: { build: 'Emitted production server/web assets for end-to-end suites; separate source-TS Node24 in-process core/database microbenchmarks', databases: 'isolated memory and temporary file WAL/FULL', gpuVram: { status: 'unavailable', reason: 'No reliable per-process VRAM counter collected' }, obs: 'not tested', tikTokLive: 'not tested', powerSettingsChanged: false, clock: 'durations use monotonic clocks; wall time only for metadata' } };
}
