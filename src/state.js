const DEFAULT_REDO_INTERVALS = [1, 3, 7];
const MAX_DOCUMENT_BYTES = 1_990_000;
const textEncoder = new TextEncoder();


class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

function ensureRedoSchedule(config) {
  const schedule = (config.redo_schedule ??= {});
  const intervals = schedule.intervals?.length ? schedule.intervals : DEFAULT_REDO_INTERVALS;
  schedule.intervals = intervals.map(Number);
  schedule.tasks ??= [];
  schedule.deleted_task_ids ??= [];
  return schedule;
}

function reproject(config, timestamp) {
  const schedule = config.redo_schedule;
  const previousTasks = new Map(schedule.tasks.map(task => [task.id, task]));
  const deletedTasks = new Set(schedule.deleted_task_ids);
  const tasks = [];

  for (const day of config.days) {
    const sourceDay = Number(day.learning_day);
    for (const item of day.items) {
      if (!item.redo) continue;
      for (const interval of schedule.intervals) {
        const id = `redo-${item.id}-plus-${interval}`;
        if (deletedTasks.has(id)) continue;
        const previousTask = previousTasks.get(id);
        tasks.push({
          id,
          source_item_id: item.id,
          problem_id: item.problem_id ?? null,
          title: item.title ?? null,
          difficulty: item.difficulty || '',
          source_day: sourceDay,
          source_topic: day.topic ?? '',
          interval,
          target_day: sourceDay + interval,
          done: Boolean(previousTask?.done),
          notes: previousTask?.notes ?? '',
        });
      }
    }
  }

  tasks.sort((a, b) => (
    a.target_day - b.target_day || a.source_day - b.source_day ||
    (a.title < b.title ? -1 : a.title > b.title ? 1 : 0) || a.interval - b.interval
  ));
  schedule.tasks = tasks;
  schedule.last_projected_at = timestamp;
}

async function readState(db) {
  const row = await db.prepare('SELECT document, revision FROM dashboard_state WHERE id = 1').first();
  if (!row) throw new RequestError(503, 'Dashboard data has not been imported.');

  const config = JSON.parse(row.document);
  ensureRedoSchedule(config);
  return { config, revision: row.revision };
}

async function changeState(db, change) {
  // Retry against the latest document if another request has already saved a change.
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const { config, revision } = await readState(db);
    const timestamp = new Date().toISOString();
    change(config, timestamp);
    config.updated_at = timestamp;

    const document = JSON.stringify(config);
    if (textEncoder.encode(document).byteLength > MAX_DOCUMENT_BYTES) {
      throw new RequestError(413, 'The dashboard has reached its storage limit.');
    }
    const result = await db.prepare(`
      UPDATE dashboard_state SET document = ?1, revision = revision + 1
      WHERE id = 1 AND revision = ?2
    `).bind(document, revision).run();
    if (result.meta.changes === 1) return json(config);
  }

  throw new RequestError(409, 'The dashboard is busy. Try saving again.');
}

export { RequestError, json, readState, changeState, reproject };
