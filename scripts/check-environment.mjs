import assert from 'node:assert/strict';
import { log } from 'node:console';
import { readFileSync } from 'node:fs';
import { arch, platform, versions } from 'node:process';
import { DatabaseSync } from 'node:sqlite';
import { URL } from 'node:url';

assert.equal(versions.node.split('.')[0], '24', 'Cần Node.js 24.x');
const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
assert.equal(lock.packages['node_modules/phaser'].version, '3.90.0');
const database = new DatabaseSync(':memory:');
try {
  const { version: sqlite } = database.prepare('SELECT sqlite_version() AS version').get();
  log(JSON.stringify({ node: versions.node, platform, arch, sqlite, phaser: '3.90.0' }, null, 2));
} finally {
  database.close();
}
