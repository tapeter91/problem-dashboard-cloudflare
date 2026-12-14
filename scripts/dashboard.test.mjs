import test from 'node:test';
import assert from 'node:assert/strict';
import { timingSafeEqual } from 'node:crypto';
import worker from '../src/worker.js';
import { addTags } from '../scripts/tags.mjs';

test('tag import keeps existing progress and can be repeated after edits', () => {
  const config = { problems: { old: {} }, days: [1,2,4,5].map(learning_day => ({ learning_day, items: [] })) };
  addTags(config);
  assert.equal(config.problems.old.tag, 'STANDARD');
  assert.deepEqual(config.days.map(d => d.items.length), [6,8,10,6]);
  assert.deepEqual(config.days[3].items.slice(-2).map(i => i.problem_id),
    ['linked-list-cycle-ii', 'copy-list-with-random-pointer']);
  assert.equal(config.days[3].items.find(i => i.problem_id === 'swap-nodes-in-pairs').done, true);
  const reverse = config.days[3].items.find(i => i.problem_id === 'reverse-linked-list-ii');
  assert.equal(reverse.done, false);
  assert.equal(reverse.difficulty, 'Medium');
  const items = config.days.flatMap(d => d.items);
  assert.equal(items.filter(i => i.done).length, 28);
  const intersection = config.days[3].items.find(i => i.problem_id === 'intersection-of-two-linked-lists');
  assert.equal(intersection.done, false);
  assert.ok(items.every(i => !i.redo && config.problems[i.problem_id].tag === 'EXTRA'));
  intersection.done = true;
  config.days[0].items[0].done = false;
  const before = structuredClone(config);
  addTags(config);
  assert.deepEqual(config, before);
});

test('each checkbox projects in the same write and preserves existing redo progress and deletions', async () => {
  crypto.subtle.timingSafeEqual ??= timingSafeEqual;
  let revision = 0;
  let document = JSON.stringify({ days: [{ learning_day: 1, items: [{ id: 'a', title: 'A' }] }] });
  const env = {
    DASHBOARD_USERS: JSON.stringify({ test: { role: 'admin', password: 'local' } }),
    DB: { prepare: () => ({
      first: () => ({ document, revision }),
      bind: (next, expected) => ({ run() {
        assert.equal(expected, revision);
        document = next;
        revision++;
        return { meta: { changes: 1 } };
      } }),
    }) },
  };
  async function patch(path, data) {
    const before = revision;
    const response = await worker.fetch(new Request('https://test.local/api/' + path, {
      method: data ? 'PATCH' : 'DELETE', headers: { Authorization: 'Basic ' + btoa('test:local') },
      body: JSON.stringify(data),
    }), env);
    assert.equal(response.status, 200);
    assert.equal(revision, before + 1);
    const config = await response.json();
    if (data) assert.equal(config.redo_schedule.last_projected_at, config.updated_at);
    return config.redo_schedule.tasks;
  }
  const tasks = await patch('item/a', { redo: true });
  assert.deepEqual(tasks.map(t => t.target_day), [2,4,8]);
  const first = 'redo-task/' + tasks[0].id;
  await patch(first, { done: true, notes: 'keep' });
  await patch('redo-task/' + tasks[1].id);
  for (const done of [true,false]) {
    const updated = await patch('item/a', { done });
    assert.equal(updated.length, 2);
    assert.equal(updated[0].done, true);
    assert.equal(updated[0].notes, 'keep');
  }
  assert.equal((await patch(first, { done: false }))[0].done, false);
  assert.equal((await patch('item/a', { redo: false })).length, 0);
  assert.equal((await patch('item/a', { redo: true })).length, 2);
});

import { progress } from '../public/progress.js';

test('export groups by due day and separates redo flags from completed reviews', () => {
  const item = { title: 'A', problem_id: 'a', section: 'optional', done: true, redo: true };
  const data = {
    days: [1,2,3].map(learning_day => ({ learning_day, items: learning_day === 1 ? [item] : [] })),
    problems: { a: { tag: 'EXTRA' } },
    redo_schedule: { tasks: [{ title: 'A', source_day: 1, target_day: 2, done: false }] },
  };
  const { days } = progress(data, 1, 2);
  assert.deepEqual(Object.keys(days), ['D1', 'D2']);
  assert.deepEqual(days.D1.optional, [{ title: 'A', tag: 'EXTRA', done: true, redo: true }]);
  assert.deepEqual(days.D1.task_redos, []);
  assert.deepEqual(progress(data, 2, 2).days.D2.task_redos, [{ title: 'A', source_day: 'D1', done: false }]);
});
