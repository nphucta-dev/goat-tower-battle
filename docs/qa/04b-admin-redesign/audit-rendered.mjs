import { execFile } from 'node:child_process';
import process from 'node:process';
import { URL } from 'node:url';
import console from 'node:console';
import { writeFile, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { startServer } from '../../../apps/server/src/server.ts';
const dir = new URL('./', import.meta.url);
const bin = process.env.IMPECCABLE_BIN ?? join(process.env.USERPROFILE, '.impeccable/bin/0.1.27/impeccable.exe');
const app = await startServer({ port: 0, databasePath: ':memory:' });
try {
  await copyFile(new URL('impeccable-rendered.json', dir), new URL('impeccable-rendered-before.json', dir));
  const runs = [];
  for (const viewport of ['1440x900', '390x844']) {
    const result = await new Promise((resolve) => execFile(bin, ['detect', '--json', '--viewport', viewport, `http://127.0.0.1:${app.address.port}/admin`], {
      timeout: 60000, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, IMPECCABLE_SKILL_DIR: join(process.env.USERPROFILE, '.agents/skills/impeccable') },
    }, (error, stdout, stderr) => resolve({ viewport, exitCode: error?.code ?? 0, stdout, stderr })));
    await writeFile(new URL(`impeccable-${viewport}.json`, dir), result.stdout);
    runs.push({ viewport, exitCode: result.exitCode, stderr: result.stderr, findings: JSON.parse(result.stdout) });
  }
  await writeFile(new URL('impeccable-audit-results.json', dir), JSON.stringify(runs, null, 2));
  console.log(JSON.stringify(runs.map((r) => ({ viewport: r.viewport, exitCode: r.exitCode, findings: r.findings.length }))));
} finally { await app.close(); }
