import { readFileSync, writeFileSync } from 'node:fs';
import { addTags } from './tags.mjs';

const [{ results: [{ revision, document }] }] = JSON.parse(readFileSync(process.argv[2], 'utf8'));
if (!Number.isSafeInteger(revision)) throw new Error('Missing revision');
const config = JSON.parse(document);
addTags(config);
config.updated_at = new Date().toISOString();
const data = JSON.stringify(config);
if (Buffer.byteLength(data) > 1_990_000) throw new Error('Document too large');
const chunks = data.match(/[\s\S]{1,16000}/gu);
const sql = [
  'CREATE TABLE tag_chunks (position INTEGER PRIMARY KEY, chunk TEXT NOT NULL);',
  ...chunks.map((s, i) => `INSERT INTO tag_chunks VALUES (${i}, '${s.replaceAll("'", "''")}');`),
  `UPDATE dashboard_state SET document = (SELECT group_concat(chunk, '') FROM
    (SELECT chunk FROM tag_chunks ORDER BY position)), revision = revision + 1
    WHERE id = 1 AND revision = ${revision};`,
  'DROP TABLE tag_chunks;',
].join('\n');
writeFileSync('.migration/tags.sql', sql);
console.log('Prepared update for revision', revision, 'with', Object.keys(config.problems).length, 'problems');
