import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseUsers } from '../src/users.js';

let users;
try {
  users = parseUsers(readFileSync('.env.dashboard-users.json', 'utf8'));
} catch {
  throw new Error('Expected a valid .env.dashboard-users.json with usernames, passwords, and roles.');
}

mkdirSync('.wrangler', { recursive: true });
const directory = mkdtempSync(join('.wrangler', 'users-'));
const secretsFile = join(directory, 'secrets.json');

try {
  writeFileSync(secretsFile, JSON.stringify({ DASHBOARD_USERS: JSON.stringify(users) }), { mode: 0o600 });
  const deployment = spawnSync(process.execPath, [
    'node_modules/wrangler/bin/wrangler.js', 'deploy', '--secrets-file', secretsFile,
  ], { stdio: 'inherit' });
  if (deployment.error) throw deployment.error;
  process.exitCode = deployment.status ?? 1;
} finally {
  try {
    unlinkSync(secretsFile);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  rmdirSync(directory);
}
