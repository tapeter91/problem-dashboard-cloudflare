import { addTags } from './tags.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const source = new URL('../../problem-dashboard/problem-dashboard-config.json', import.meta.url);
const directory = new URL('../.migration/', import.meta.url);
const output = new URL('problem-dashboard.seed.sql', directory);
const config = JSON.parse(readFileSync(source, 'utf8'));

if (!Array.isArray(config.days) || !config.days.every(day => Array.isArray(day.items))) {
  throw new Error('The source JSON does not contain a dashboard schedule.');
}

addTags(config);
const document = JSON.stringify(config);
if (Buffer.byteLength(document) > 1_990_000) {
  throw new Error('The dashboard is too large to import as a single D1 row.');
}

// Keep literals below D1's per-statement size limit, including UTF-8 and SQL escaping.
const chunks = document.match(/[\s\S]{1,16000}/gu);
const inserts = chunks.map((chunk, index) => {
  const literal = chunk.replaceAll("'", "''");
  return `INSERT INTO dashboard_seed_chunks VALUES (${index}, '${literal}');`;
});

const sql = [
  'CREATE TABLE dashboard_seed_chunks (position INTEGER PRIMARY KEY, chunk TEXT NOT NULL);',
  ...inserts,
  `INSERT INTO dashboard_state (id, document)
SELECT 1, group_concat(chunk, '')
FROM (SELECT chunk FROM dashboard_seed_chunks ORDER BY position)
WHERE true
ON CONFLICT(id) DO NOTHING;`,
  'DROP TABLE dashboard_seed_chunks;',
  '',
].join('\n');

mkdirSync(directory, { recursive: true });
writeFileSync(output, sql, { mode: 0o600 });
const itemCount = config.days.reduce((total, day) => total + day.items.length, 0);
const taskCount = config.redo_schedule?.tasks?.length ?? 0;
console.log(`Prepared .migration/problem-dashboard.seed.sql with ${itemCount} items and ${taskCount} redo tasks.`);
