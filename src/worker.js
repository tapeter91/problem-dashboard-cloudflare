import { parseUsers } from './users.js';

const DEFAULT_REDO_INTERVALS = [1, 3, 7];
const MAX_DOCUMENT_BYTES = 1_990_000;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

async function authenticate(request, users) {
  const match = /^Basic ([A-Za-z0-9+/]+=*)$/i.exec(request.headers.get('Authorization') ?? '');
  if (!match) return null;

  let credentials;
  try {
    credentials = Uint8Array.from(atob(match[1]), char => char.charCodeAt(0));
  } catch {
    return null;
  }

  const separator = credentials.indexOf(58);
  if (separator < 1) return null;
  const name = textDecoder.decode(credentials.subarray(0, separator));
  if (!Object.hasOwn(users, name)) return null;
  const account = users[name];

  const [actual, expected] = await Promise.all([
    crypto.subtle.digest('SHA-256', credentials),
    crypto.subtle.digest('SHA-256', textEncoder.encode(`${name}:${account.password}`)),
  ]);
  return crypto.subtle.timingSafeEqual(actual, expected) ? account.role : null;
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

async function readPatch(request, fields) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    throw new RequestError(400, 'Expected a JSON object.');
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new RequestError(400, 'Expected a JSON object.');
  }

  const patch = {};
  for (const [field, type] of Object.entries(fields)) {
    if (!Object.hasOwn(payload, field)) continue;
    if (typeof payload[field] !== type) {
      throw new RequestError(400, `${field} must be a ${type}.`);
    }
    patch[field] = payload[field];
  }
  return patch;
}

function decodeId(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new RequestError(400, 'Invalid ID encoding.');
  }
}

async function handleApi(request, url, db, role) {
  const { method } = request;
  const { origin, pathname } = url;
  if (method === 'GET' && pathname === '/api/config') {
    const { config } = await readState(db);
    return json(config, 200, { 'X-Dashboard-Role': role });
  }

  if (role !== 'admin') throw new RequestError(403, 'This account has read-only access.');

  const requestOrigin = request.headers.get('Origin');
  if ((requestOrigin && requestOrigin !== origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    throw new RequestError(403, 'Cross-origin requests are forbidden.');
  }

  if (method === 'POST' && pathname === '/api/redo/reproject') {
    return changeState(db, reproject);
  }

  const itemMatch = /^\/api\/item\/([^/]+)$/.exec(pathname);
  if (method === 'PATCH' && itemMatch) {
    const id = decodeId(itemMatch[1]);
    const patch = await readPatch(request, { done: 'boolean', redo: 'boolean' });
    return changeState(db, (config, timestamp) => {
      for (const day of config.days) {
        const item = day.items.find(candidate => candidate.id === id);
        if (item) {
          Object.assign(item, patch);
          if ('done' in patch || 'redo' in patch) reproject(config, timestamp);
          return;
        }
      }
      throw new RequestError(404, `Unknown item id: ${id}`);
    });
  }

  const taskMatch = /^\/api\/redo-task\/([^/]+)$/.exec(pathname);
  if (taskMatch && (method === 'PATCH' || method === 'DELETE')) {
    const id = decodeId(taskMatch[1]);
    const patch = method === 'PATCH' ? await readPatch(request, { done: 'boolean', notes: 'string' }) : null;
    return changeState(db, (config, timestamp) => {
      const schedule = config.redo_schedule;
      const index = schedule.tasks.findIndex(task => task.id === id);
      if (index === -1) throw new RequestError(404, `Unknown redo task id: ${id}`);

      if (patch) {
        Object.assign(schedule.tasks[index], patch);
        if ('done' in patch) reproject(config, timestamp);
        return;
      }
      schedule.tasks.splice(index, 1);
      schedule.deleted_task_ids = [...new Set([...schedule.deleted_task_ids, id])].sort();
    });
  }

  throw new RequestError(404, 'Not found.');
}

export default {
  async fetch(request, env) {
    try {
      let users;
      try {
        users = parseUsers(env.DASHBOARD_USERS);
      } catch {
        throw new RequestError(503, 'Dashboard accounts are not configured.');
      }

      const role = await authenticate(request, users);
      if (!role) {
        return new Response('Dashboard sign-in required.', {
          status: 401,
          headers: {
            'Cache-Control': 'no-store',
            'WWW-Authenticate': 'Basic realm="Problem Dashboard", charset="UTF-8"',
          },
        });
      }

      const url = new URL(request.url);
      if (url.pathname.startsWith('/api/')) return await handleApi(request, url, env.DB, role);

      if (url.pathname === '/' || url.pathname === '/dashboard') url.pathname = '/problem-dashboard.html';
      const asset = await env.ASSETS.fetch(new Request(url, { method: request.method }));
      const response = new Response(asset.body, asset);
      response.headers.set('Cache-Control', 'private, no-store');
      return response;
    } catch (error) {
      if (error instanceof RequestError) return json({ error: error.message }, error.status);
      console.error('Dashboard request failed:', error.name);
      return json({ error: 'Dashboard request failed.' }, 500);
    }
  },
};
