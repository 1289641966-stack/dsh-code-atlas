// Exercise the host half's private local-store route with real files and
// in-memory request/response objects. DSH is not installed in this test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'code-atlas-host-'));
process.env.DSH_HOME = tmpHome;
const host = await import('../index.js');

function makeReq(method, url, body, headers = {}) {
  const req = Readable.from(body ? [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))] : []);
  req.method = method;
  req.url = url;
  req.headers = { 'content-type': 'application/json', ...headers };
  return req;
}
function makeRes() {
  return {
    statusCode: 0, headers: null, body: '',
    writeHead(status, headers) { this.statusCode = status; this.headers = headers; },
    end(chunk) { if (chunk) this.body += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk); },
  };
}

const routes = [];
let effectDisposers = [];
host.apply({
  logger: { warn(...args) { console.warn('[logger]', ...args); } },
  webServer: { register(r) { routes.push(r); return () => {}; } },
  effect(fn, label) { const dispose = fn(); effectDisposers.push({ label, dispose }); return dispose; },
});

const route = routes.find(r => r.path === '/view-0b9e4e01-code-atlas/analyses');
const aiRoute = routes.find(r => r.path === '/view-0b9e4e01-code-atlas/ai');
assert.equal(route.kind, 'exact');
assert.equal(route.path, '/view-0b9e4e01-code-atlas/analyses');
assert.equal(route.auth, 'required');
assert.equal(typeof route.handler, 'function');
assert.equal(aiRoute.kind, 'exact');
assert.equal(aiRoute.auth, 'required');
assert.equal(typeof aiRoute.handler, 'function');
assert.ok(host.dataFile().startsWith(tmpHome), 'data file resolves under DSH_HOME');

const URL = route.path;
const owner = { principal: { kind: 'owner' } };
let res = makeRes();
await route.handler(makeReq('GET', URL), res, owner);
assert.equal(res.statusCode, 200);
assert.deepEqual(JSON.parse(res.body), { ok: true, items: [] });

const record = { id: 'p-abc123', kind: 'project', title: 'demo', updatedAt: Date.now(), stats: { codeFiles: 2 }, anything: [1, 2, 3] };
res = makeRes();
await route.handler(makeReq('POST', URL, { record }), res, owner);
assert.equal(res.statusCode, 200);
assert.equal(JSON.parse(res.body).ok, true);
const file = host.dataFile();
assert.ok(fs.existsSync(file), 'analysis data file is written');
const onDisk = JSON.parse(fs.readFileSync(file, 'utf8'));
assert.equal(onDisk.items.length, 1);
assert.equal(onDisk.items[0].anything[2], 3);

res = makeRes();
await route.handler(makeReq('GET', URL), res, owner);
assert.equal(JSON.parse(res.body).items[0].id, 'p-abc123');

// upsert the same id and keep only the newest
res = makeRes();
await route.handler(makeReq('POST', URL, { record: { ...record, title: 'demo v2', updatedAt: Date.now() + 100 } }), res, owner);
assert.equal(res.statusCode, 200);
res = makeRes();
await route.handler(makeReq('GET', URL), res, owner);
let items = JSON.parse(res.body).items;
assert.equal(items.length, 1);
assert.equal(items[0].title, 'demo v2');

// remove
res = makeRes();
await route.handler(makeReq('DELETE', URL + '?id=p-abc123'), res, owner);
assert.equal(res.statusCode, 200);
res = makeRes();
await route.handler(makeReq('GET', URL), res, owner);
assert.equal(JSON.parse(res.body).items.length, 0);

// bad requests
res = makeRes();
await route.handler(makeReq('POST', URL, { record: { id: '../bad', kind: 'project', title: 'x', updatedAt: 1 } }), res, owner);
assert.equal(res.statusCode, 400);
res = makeRes();
await route.handler(makeReq('POST', URL, '{not json'), res, owner);
assert.equal(res.statusCode, 400);
res = makeRes();
await route.handler(makeReq('POST', URL, { record }, { 'content-type': 'text/plain' }), res, owner);
assert.equal(res.statusCode, 415);
res = makeRes();
await route.handler(makeReq('GET', URL), res, { principal: { kind: 'viewer' } });
assert.equal(res.statusCode, 403);
res = makeRes();
await route.handler(makeReq('PATCH', URL, {}, {}), res, owner);
assert.equal(res.statusCode, 405);

// retention cap keeps the newest 24
for (let i = 0; i < 27; i++) {
  res = makeRes();
  await route.handler(makeReq('POST', URL, { record: { id: 'p-' + i, kind: 'snippet', title: 's' + i, updatedAt: 1000 + i } }), res, owner);
}
res = makeRes();
await route.handler(makeReq('GET', URL), res, owner);
items = JSON.parse(res.body).items;
assert.equal(items.length, 24);
assert.equal(items[0].id, 'p-26');
assert.equal(items[23].id, 'p-3');

// clean up the temporary home only (verify path first)
const target = path.resolve(tmpHome);
const expectedPrefix = path.resolve(os.tmpdir()) + path.sep;
assert.ok(target.startsWith(expectedPrefix), 'temp dir is inside os.tmpdir');
fs.rmSync(target, { recursive: true, force: true });

// registering through the loader-like route still works after cleanup simulation
assert.ok(effectDisposers.some(x => /analyses route/.test(x.label)));
assert.ok(effectDisposers.some(x => /AI interpretation route/.test(x.label)));
console.log('host store smoke OK');
