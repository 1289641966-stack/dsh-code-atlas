import {measured,withTask} from './lib/resources.js'
import { registerEnvironment } from './lib/environment.js'
/**
 * Host half of Code atlas.
 *
 * The browser half does all reading and analysis locally. This half only owns a
 * small, plugin-private JSON file for analysis results and a same-origin,
 * authenticated route (owner-only) that lets the page list, save and delete
 * those results. It never receives source archives and never touches user
 * source files.
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AI_ROUTE, createAiHandler } from './lib/ai.js';
import { trackNativeUninstall, removeOwnedPath } from './lib/uninstall.js';

export const inject = ['webServer'];

const ROUTE = '/view-0b9e4e01-code-atlas/analyses';
const MAX_BODY_BYTES = 12 * 1024 * 1024;
const MAX_RECORDS = 24;
const RECORD_ID = /^[A-Za-z0-9_-]{1,120}$/;

/** Directory owned by this plugin under DSH_HOME for its local analyses file. */
export function dataDirectory() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
  return path.join(home, 'view-0b9e4e01-code-atlas');
}

export function dataFile() {
  return path.join(dataDirectory(), 'analyses.json');
}

/** Serialize every access so concurrent requests cannot clobber the file. */
let queue = Promise.resolve();
function enqueue(task) {
  const run = queue.then(task, task);
  queue = run.then(() => undefined, () => undefined);
  return run;
}

async function flushPendingWrites() {
  await queue;
}

function validRecord(record) {
  return Boolean(record) && typeof record === 'object'
    && typeof record.id === 'string' && RECORD_ID.test(record.id)
    && (record.kind === 'project' || record.kind === 'snippet')
    && typeof record.title === 'string' && record.title.length <= 500
    && typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt);
}

async function readDataset() {
  const file = dataFile();
  let raw;
  try {
    raw = await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return { version: 1, items: [] };
    throw error;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) throw new Error('bad dataset shape');
    return { version: 1, items: parsed.items.filter(validRecord) };
  } catch {
    // Never discard unreadable user data silently: move the damaged file aside.
    const backup = `${file}.broken-${Date.now()}.json`;
    try { await fs.rename(file, backup); } catch { /* the next write can still replace it */ }
    return { version: 1, items: [] };
  }
}

async function writeDataset(dataset) {
  const file = dataFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const text = JSON.stringify({ version: 1, items: dataset.items });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    await fs.writeFile(temp, text, 'utf8');
    await fs.rename(temp, file);
  } catch (error) {
    // Windows can refuse a rename over an existing file that another program holds open.
    try { await fs.writeFile(file, text, 'utf8'); } catch { throw error; }
    try { await fs.unlink(temp); } catch { /* ignore */ }
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error('body too large');
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text.trim()) {
    const error = new Error('empty body');
    error.status = 400;
    throw error;
  }
  try {
    return JSON.parse(text);
  } catch {
    const error = new Error('invalid JSON');
    error.status = 400;
    throw error;
  }
}

function createRouteHandler(logger) {
  return async function handleAnalyses(req, res, peer) {
    // This is the local owner's reading data; other principals never see it.
    if (peer && peer.principal && peer.principal.kind !== 'owner') {
      sendJson(res, 403, { ok: false, error: 'owner-required' });
      return;
    }
    try {
      const url = new URL(String(req.url || '/'), 'http://code-atlas.invalid');
      if (req.method === 'GET') {
        const dataset = await enqueue(() => readDataset());
        sendJson(res, 200, { ok: true, items: dataset.items });
        return;
      }
      if (req.method === 'POST') {
        const contentType = String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase();
        if (contentType !== 'application/json') {
          sendJson(res, 415, { ok: false, error: 'application/json required' });
          return;
        }
        const body = await readJsonBody(req);
        const record = body && body.record;
        if (!validRecord(record)) {
          sendJson(res, 400, { ok: false, error: 'invalid-record' });
          return;
        }
        const count = await enqueue(async () => {
          const dataset = await readDataset();
          const items = dataset.items.filter(item => item.id !== record.id);
          items.push(record);
          items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          const kept = items.slice(0, MAX_RECORDS);
          await writeDataset({ version: 1, items: kept });
          return kept.length;
        });
        sendJson(res, 200, { ok: true, savedAt: Date.now(), count });
        return;
      }
      if (req.method === 'DELETE') {
        const id = url.searchParams.get('id') || '';
        if (!RECORD_ID.test(id)) {
          sendJson(res, 400, { ok: false, error: 'invalid-id' });
          return;
        }
        await enqueue(async () => {
          const dataset = await readDataset();
          const items = dataset.items.filter(item => item.id !== id);
          await writeDataset({ version: 1, items });
        });
        sendJson(res, 200, { ok: true });
        return;
      }
      res.writeHead(405, {
        allow: 'GET, POST, DELETE',
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      });
      res.end(JSON.stringify({ ok: false, error: 'method-not-allowed' }));
    } catch (error) {
      const status = error && error.status === 413 ? 413 : error && error.status === 400 ? 400 : 500;
      try {
        sendJson(res, status, { ok: false, error: status === 413 ? 'body-too-large' : status === 400 ? 'invalid-request' : 'storage-unavailable' });
      } catch { /* headers may already be sent */ }
      if (status === 500 && logger && typeof logger.warn === 'function') logger.warn('code-atlas local store failed:', error);
    }
  };
}

/**
 * Register this bundle's private local analyses route. Normal unload (disable,
 * reload or update) keeps saved analyses. A native plugin-detail uninstall is
 * recognised from the plugin-manager events and removes the data directory
 * after pending writes have settled.
 */
export function apply(ctx) {
  const cleanupOnUninstall = trackNativeUninstall(ctx, '@local/dsh-code-atlas');
  const handle = createRouteHandler(ctx.logger);
  registerEnvironment(ctx,undefined,()=>({analyses:dataFile()}))
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE,
    auth: 'required',
    handler: handle,
  }), 'code-atlas: local analyses route');
  const handleAi = createAiHandler(ctx, ctx.logger);
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: AI_ROUTE,
    auth: 'required',
    handler: (req,...args)=>withTask(req,()=>handleAi(req,...args)),
  }), 'code-atlas: AI interpretation route');

  ctx.effect(() => async () => {
    if (!cleanupOnUninstall()) return;
    await flushPendingWrites();
    await removeOwnedPath(dataDirectory());
  }, 'code-atlas: remove local analyses on native uninstall');
}

export const __test = { ROUTE, AI_ROUTE, MAX_RECORDS, validRecord, readDataset, writeDataset, enqueue, flushPendingWrites };
