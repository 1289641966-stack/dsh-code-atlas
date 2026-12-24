// Smoke-test the built browser bundle in a VM with a tiny hook renderer and a
// fake same-origin host route. This is not a DOM test; it catches broken wiring,
// missing text keys and runtime errors in the component functions.
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { File } from 'node:buffer';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const bundle = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8');

const captured = {};
const win = { __ModuleLoader__: { load(def) { captured.def = def; } } };

// Tiny localStorage + a fake host route store in the VM's outside world.
function makeLocalStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    _map: map,
  };
}
win.localStorage = makeLocalStorage();
const hostStore = new Map();
let hostEnabled = true;
let aiUp = true;
const aiCalls = [];
async function fakeAi(body) {
  if (!hostEnabled || !aiUp) return { ok: false, status: 502, json: async () => ({ ok: false, error: { code: 'AI_PROVIDER_ERROR', message: 'fake model unavailable' } }) };
  const report = JSON.parse(JSON.stringify(body.report));
  if (body.kind === 'project') {
    report.analysisMode = 'ai';
    report.overview.headline = 'AI 蓝图：' + report.overview.headline;
    const firstPath = report.modules[0].path;
    report.aiMeta = {
      mode: 'ai', architecture: 'zread-inspired-1.0', provider: 'fake-provider', model: 'fake-chat', generatedAt: Date.now(),
      pipeline: '三层本机索引 → AI 架构蓝图 → 并行分页深读',
      architectureLayers: [{ name: '入口层', role: '负责启动程序。', modules: report.modules.filter(m => m.isEntry).map(m => m.path) }],
      readingPath: [{ path: firstPath, reason: '先看这个文件。' }],
      pages: [{ id: 'aip1', title: '第一页精读', summary: 'AI 生成的分页导读。', sections: [{ heading: '怎么运转', body: '从入口进入，再调用其他模块。' }], evidence: [firstPath] }],
      warnings: [],
      coverage: { modules: report.modules.length, codeModules: report.stats.codeFiles, fullSourceFiles: report.stats.codeFiles, sampledSourceFiles: 0, reviewedSourceFiles: report.stats.codeFiles, wikiPages: 1 },
      usage: { calls: 2, inputTokens: 10, outputTokens: 5, totalTokens: 15 },
    };
  } else {
    report.analysisMode = 'ai';
    report.title = 'AI 解读：' + report.title;
    report.overview.headline = 'AI 总览：' + report.overview.headline;
    report.lines = report.lines.map(line => ({ ...line, explanation: 'AI 逐行：' + line.explanation, explanationSource: 'ai' }));
    report.aiMeta = {
      mode: 'ai', architecture: 'zread-inspired-1.0', provider: 'fake-provider', model: 'fake-chat', generatedAt: Date.now(),
      pipeline: '整段上下文 + 分批逐行精读', warnings: [],
      coverage: { totalLines: report.lines.length, linesByAi: report.lines.length, linesByLocal: 0, chunks: 1, submittedLines: report.lines.length },
      usage: { calls: 1, inputTokens: 10, outputTokens: 5, totalTokens: 15 },
    };
  }
  return { ok: true, status: 200, json: async () => ({ ok: true, report, model: { provider: 'fake-provider', model: 'fake-chat' }, usage: report.aiMeta.usage }) };
}
async function fakeFetch(url, init = {}) {
  if (!hostEnabled) throw new Error('host offline');
  const method = init.method || 'GET';
  if (String(url).endsWith('/view-0b9e4e01-code-atlas/ai')) {
    if (method === 'GET') return { ok: true, status: 200, json: async () => ({ ok: true, available: true, provider: 'fake-provider', model: 'fake-chat', reason: null }) };
    if (method === 'POST') {
      const body = JSON.parse(init.body);
      aiCalls.push(body.kind);
      return fakeAi(body);
    }
    return { ok: false, status: 405 };
  }
  if (!String(url).includes('/view-0b9e4e01-code-atlas/analyses')) return { ok: false, status: 404 };
  const reply = (payload) => ({ ok: true, status: 200, json: async () => payload });
  if (method === 'GET') return reply({ ok: true, items: [...hostStore.values()] });
  if (method === 'POST') {
    const body = JSON.parse(init.body);
    hostStore.set(body.record.id, body.record);
    return reply({ ok: true, count: hostStore.size });
  }
  if (method === 'DELETE') {
    const id = new URL('http://x' + url).searchParams.get('id');
    hostStore.delete(id);
    return reply({ ok: true });
  }
  return { ok: false, status: 405 };
}

const sandbox = {
  window: win, console, setTimeout, clearTimeout, TextDecoder, TextEncoder, Blob, Response,
  DecompressionStream, URL, URLSearchParams, AbortController, fetch: fakeFetch, Buffer,
  process, globalThis: null,
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
const testBundle = bundle.replace('    return createClientPlugin();', '    return { plugin: createClientPlugin(), test: Object.assign({}, __clientTest, { analyzeProject: CodeAtlas.analyzeProject, analyzeSnippet: CodeAtlas.analyzeSnippet }) };');
assert.notEqual(testBundle, bundle, 'test hook replacement should hit');
vm.runInContext(testBundle, sandbox, { filename: 'client.js' });

const FRAGMENT = Symbol('Fragment');
const rt = { ctx: null, effects: [], warnings: [] };

function createFakeReact() {
  const hook = (fn) => (...args) => fn(rt.ctx, ...args);
  return {
    Fragment: FRAGMENT,
    createElement(type, props, ...children) {
      const next = { ...(props || {}) };
      if (children.length === 1) next.children = children[0];
      else if (children.length > 1) next.children = children;
      return { type, props: next };
    },
    useState: hook((ctx, initial) => {
      const i = ctx.index++;
      if (!(i in ctx.slots)) ctx.slots[i] = typeof initial === 'function' ? initial() : initial;
      return [ctx.slots[i], (value) => { ctx.slots[i] = typeof value === 'function' ? value(ctx.slots[i]) : value; }];
    }),
    useEffect: hook((ctx, effect) => { ctx.index++; rt.effects.push(effect); }),
    useMemo: hook((ctx, factory) => { ctx.index++; return factory(); }),
    useCallback: hook((ctx, fn) => { ctx.index++; return fn; }),
    useRef: hook((ctx, initial) => {
      const i = ctx.index++;
      if (!(i in ctx.slots)) ctx.slots[i] = { current: initial };
      return ctx.slots[i];
    }),
  };
}
const fakeReact = createFakeReact();

let mod;
try {
  mod = captured.def.factory((id) => {
    if (id === 'react') return fakeReact;
    throw new Error('unexpected module require: ' + id);
  });
} catch (error) {
  console.error('factory failed:', error);
  throw error;
}
assert.equal(captured.def.id, '@local/dsh-code-atlas');
const { plugin, test } = mod;
assert.deepEqual(Array.from(plugin.inject), ['slots', 'locale', 'layout', 'sidebarRight', 'sidebarRightTabs']);

// ── tiny hook renderer ──
function expand(node, stack = [], reuseCtx = null) {
  if (node === null || node === undefined || typeof node === 'boolean') return null;
  if (typeof node === 'string' || typeof node === 'number') return node;
  if (Array.isArray(node)) return node.map(n => expand(n, stack, reuseCtx)).flat(Infinity).filter(n => n !== null && n !== undefined);
  if (typeof node !== 'object' || !('type' in node)) return node;
  const { type, props } = node;
  if (type === FRAGMENT) return expand(props.children, stack, reuseCtx);
  if (typeof type === 'function') {
    const name = type.name || 'anonymous';
    const prev = rt.ctx;
    const ctx = stack.length === 0 && reuseCtx ? reuseCtx : { slots: [], index: 0 };
    if (stack.length === 0) {
      ctx.index = 0;
      rt.topCtx = ctx;
    }
    rt.ctx = ctx;
    if (!rt.propsMap.has(type)) rt.propsMap.set(type, []);
    rt.propsMap.get(type).push({ props, ctx });
    let out;
    try {
      out = type(props);
    } catch (error) {
      error.message = `in component ${name} (${stack.join(' > ')}): ${error.message}`;
      throw error;
    } finally {
      rt.ctx = prev;
    }
    return expand(out, [...stack, name], reuseCtx);
  }
  if (typeof type === 'string') {
    return { type, children: expand(props.children, stack, reuseCtx) };
  }
  return node;
}
function textOf(node) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  if (typeof node === 'object') return textOf(node.children);
  return '';
}
function render(fn, props) {
  rt.effects = [];
  rt.ctx = { slots: [], index: 0 };
  rt.topCtx = null;
  rt.propsMap = new Map();
  const outs = expand({ type: fn, props });
  return { node: outs, text: textOf(outs), effects: rt.effects, topCtx: rt.topCtx, propsMap: rt.propsMap };
}
function rerender(fn, props, ctx) {
  rt.effects = [];
  rt.ctx = null;
  rt.topCtx = null;
  rt.propsMap = new Map();
  const outs = expand({ type: fn, props }, [], ctx);
  return { node: outs, text: textOf(outs), effects: rt.effects, topCtx: rt.topCtx, propsMap: rt.propsMap };
}
function flushEffects(effects) {
  const cleanups = [];
  for (const effect of effects) {
    const out = effect();
    if (typeof out === 'function') cleanups.push(out);
  }
  return cleanups;
}
const zh = test.DICT.zh;
const t = (key, params = {}) => {
  const template = zh[key];
  if (template === undefined) throw new Error('missing zh key: ' + key);
  return template.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? ''));
};
function assertNoJunk(text) {
  const hit = String(text).match(/.{0,30}(?:undefined|NaN|\[object Object\]|\{[a-z]+\}).{0,30}/i);
  if (hit) throw new Error('unexpected template residue in rendered text: ' + hit[0]);
}

// ── The previous tabbed page remains as a regression fixture; the shipped
// conversation-first page is exercised in tests/chat-ui.test.mjs. ──
let view = render(test.LegacyCodeAtlasPage, { t, onBack() {} });
assert.match(view.text, /代码全貌解读/);
assert.match(view.text, /把 ZIP 拖到这里/);
assertNoJunk(view.text);
flushEffects(view.effects);
await new Promise(resolve => setTimeout(resolve, 10));

// ── analyzer inside the bundle works ──
const files = [
  { path: 'demo-main/package.json', text: JSON.stringify({ name: 'demo', main: 'src/index.js', dependencies: { express: '^4' } }) },
  { path: 'demo-main/README.md', text: '# Demo\n\nA tiny demo project for reading code.' },
  { path: 'demo-main/src/index.js', text: "import { greet } from './greet.js';\n\nfunction main() {\n  console.log(greet('小明'));\n}\n\nmain();\n" },
  { path: 'demo-main/src/greet.js', text: "export function greet(name) {\n  const message = '你好，' + name;\n  return message;\n}\n" },
  { path: 'demo-main/node_modules/x/index.js', text: 'module.exports = 1;' },
];
const report = test.analyzeProject({ files, title: 'demo-main', sourceLabel: 'demo-main.zip' });
assert.equal(report.kind, 'project');
assert.equal(report.overview.entryPoints[0].path, 'src/index.js');
assert.ok(report.diagram && report.diagram.nodes.length > 0);
assert.ok(report.modules.some(m => m.path === 'src/greet.js'));
assert.ok(report.keyFunctions.length > 0);
assert.ok(report.callPaths.length > 0);
assert.ok(report.intent.statements.length > 0);

// ── report view (project) ──
view = render(test.ProjectReportView, { report, t, save: { id: report.id, where: 'host' }, onReset() {} });
assert.match(view.text, /项目全貌图/);
assert.match(view.text, /模块清单及关系/);
assert.match(view.text, /关键函数/);
assert.match(view.text, /调用路径/);
assert.match(view.text, /设计意图/);
assert.match(view.text, /已保存在本机/);
assert.match(view.text, /src\/greet\.js/);
assertNoJunk(view.text);
flushEffects(view.effects);

// ── snippet editor + report ──
view = render(test.SnippetEditor, {
  t, code: test.SAMPLE_JS, setCode() {}, language: 'auto', setLanguage() {}, busy: '',
  onSubmit() {}, onClear() {}, onSample() {},
});
assert.match(view.text, /逐行解读/);
const snippet = test.analyzeSnippet(test.SAMPLE_JS, 'auto');
assert.equal(snippet.language, 'javascript');
assert.equal(snippet.lines.length, 10);
assert.ok(snippet.lines.every(l => l.explanation && l.explanation.length > 2));
view = render(test.SnippetReportView, { report: snippet, t, save: { id: snippet.id, where: 'browser' }, onReset() {} });
assert.match(view.text, /逐行解释/);
assert.match(view.text, /逐行解读/);
assert.match(view.text, /已保存在浏览器（本机）/);
assertNoJunk(view.text);

const py = test.analyzeSnippet('def add(a, b):\n    return a + b\n\nprint(add(1, 2))\n', 'auto');
assert.equal(py.language, 'python');
assert.ok(py.lines.some(l => /定义一个名叫 `add` 的函数/.test(l.explanation)));
view = render(test.SnippetReportView, { report: py, t, save: null, onReset() {} });
assert.match(view.text, /逐行解释/);
assertNoJunk(view.text);

// ── saved panel states ──
view = render(test.SavedPanel, { t, saved: [], ready: false, onOpen() {}, onDelete() {}, onGoProject() {}, onGoSnippet() {} });
assert.match(view.text, /正在读取已保存的分析/);
view = render(test.SavedPanel, { t, saved: [], ready: true, onOpen() {}, onDelete() {}, onGoProject() {}, onGoSnippet() {} });
assert.match(view.text, /还没有保存的分析/);
assertNoJunk(view.text);
view = render(test.SavedPanel, { t, saved: [report, snippet], ready: true, onOpen() {}, onDelete() {}, onGoProject() {}, onGoSnippet() {} });
assert.match(view.text, /解读历史/);
assert.match(view.text, /demo-main/);
assertNoJunk(view.text);

// ── import view busy state ──
view = render(test.ProjectImport, { t, busy: 'analyzing', onFiles() {}, onGoSnippet() {} });
assert.match(view.text, /正在本机分析/);
flushEffects(view.effects);

// ── apply registration and teardown ──
const calls = { registered: [], effects: [] };
const ctx = {
  effect(fn, label) { calls.effects.push(label); const dispose = fn(); return dispose; },
  locale: { register(ns, dict) { calls.locale = { ns, dict }; return () => {}; }, bind() { return t; } },
  slots: {
    inject(key, cb) { calls.registered.push({ via: 'inject', key }); return cb(); },
    register(options, component) { calls.registered.push({ via: 'register', options, component }); return () => {}; },
  },
  layout: { selected: 'x', closedRightbar: 0, selectPanel(id) { this.selected = id; }, closeRightbar() { this.closedRightbar++; } },
  sidebarRight: { hiddenTab: null, hide(tabId) { this.hiddenTab = tabId; } },
  sidebarRightTabs: { register(definition) { calls.rightbarType = definition; return () => {}; } },
};
plugin.apply(ctx);
assert.ok(calls.locale && calls.locale.ns === 'code-atlas.0b9e4e01');
assert.ok(Object.keys(calls.locale.dict).includes('zh') && Object.keys(calls.locale.dict).includes('en'));
const mainReg = calls.registered.find(x => x.options && x.options.name === 'main');
const sideReg = calls.registered.find(x => x.options && x.options.name === 'sidebar.panellist');
assert.ok(mainReg && mainReg.options.key === 'code-atlas-0b9e4e01');
assert.ok(sideReg && sideReg.options.id === 'code-atlas-0b9e4e01' && typeof sideReg.options.label === 'function');
assert.equal(sideReg.options.label(), '代码全貌解读');
// Right-sidebar start screen: a real guide entry backed by a registered page type.
assert.ok(calls.rightbarType, 'tab type registered');
assert.equal(calls.rightbarType.id, test.RIGHTBAR_TYPE_ID);
assert.equal(calls.rightbarType.kind, 'code-atlas-0b9e4e01');
assert.equal(calls.rightbarType.title(), '代码全貌解读');
assert.equal(calls.rightbarType.guide.length, 1);
assert.equal(calls.rightbarType.guide[0].id, 'open');
assert.equal(calls.rightbarType.guide[0].title(), '代码全貌解读');
assert.equal(calls.rightbarType.guide[0].description(), '看懂项目全貌，逐行解释代码');
assert.equal(calls.rightbarType.guide[0].icon, test.CodeAtlasIcon);
const rightReg = calls.registered.find(x => x.options && x.options.name === 'sidebar.right.pane.tab');
assert.ok(rightReg && rightReg.options.key === test.RIGHTBAR_TYPE_ID);
const rightView = render(rightReg.component, { t, useTabInfo: () => ({ tab: { id: 'right-tab-1' } }) });
assert.match(rightView.text, /代码全貌解读/);
assert.match(rightView.text, /选择解读方式/);
assert.match(rightView.text, /逐行解释代码/);
const rightPageProps = rightView.propsMap.get(test.CodeAtlasPage).at(-1).props;
assert.equal(rightPageProps.inRightbar, true);
rightPageProps.onBack();
assert.equal(ctx.sidebarRight.hiddenTab, 'right-tab-1');
flushEffects(rightView.effects);
assert.equal(typeof mainReg.component, 'function');
const pageInSlot = render(mainReg.component, { t });
assert.match(pageInSlot.text, /代码全貌解读/);
pageInSlot.node; // after this render `node.props.onBack` should exist — read before expansion is hard, so just call a plain element:
// invoke the wrapper's onBack through a small hack: the wrapper returns CodeAtlasPage element with onBack prop
// (we cannot see it here through expand, so check the real component is mounted by slot registration only)
flushEffects(pageInSlot.effects);

// sidebar icon renders an svg at the requested size
const iconEl = test.CodeAtlasIcon({ size: 20 });
assert.equal(iconEl.type, 'svg');
assert.equal(iconEl.props.width, 20);

// ── persistence: Host is the only store; no browser copy is written ──
win.localStorage = makeLocalStorage();
hostStore.clear();
const stored = await test.saveReportRecord(report);
assert.equal(stored, 'host');
let loaded = await test.loadSavedRecords();
assert.equal(loaded.length, 1);
assert.equal(loaded[0].id, report.id);
await test.deleteReportRecord(report.id);
loaded = await test.loadSavedRecords();
assert.equal(loaded.length, 0);

hostEnabled = false;
const storedOffline = await test.saveReportRecord(report);
assert.equal(storedOffline, 'none');
loaded = await test.loadSavedRecords();
assert.equal(loaded.length, 0);
assert.equal(win.localStorage._map.size, 0, 'failed Host save must not fall back to browser storage');
hostEnabled = true;

// Old browser-only copies and tombstones move to the Host, then disappear.
win.localStorage = makeLocalStorage();
hostStore.clear();
win.localStorage.setItem('dsh.code-atlas.0b9e4e01.analyses.v1', JSON.stringify([report]));
win.localStorage.setItem('dsh.code-atlas.0b9e4e01.deleted.v1', JSON.stringify(['gone']));
hostStore.set('gone', { ...report, id: 'gone' });
win.localStorage.setItem('dsh.code-atlas.0b9e4e01.ai.v1', '0');
win.localStorage.setItem('dsh.code-atlas.0b9e4e01.last.v1', report.id);
loaded = await test.loadSavedRecords();
assert.equal(hostStore.has(report.id), true, 'legacy browser report was migrated');
assert.equal(hostStore.has('gone'), false, 'legacy browser tombstones were migrated');
assert.equal(win.localStorage._map.size, 0, 'legacy keys are erased after migration');
assert.ok(loaded.some(item => item.id === report.id));
hostStore.clear();

// ── zip reader: build a ZIP with deflate + unicode name + skipped files ──
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makeZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = Buffer.from(entry.data);
    const method = entry.store ? 0 : 8;
    const body = method === 8 ? zlib.deflateRawSync(data) : data;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6); local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    locals.push(local, name, body);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x800, 8); central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(body.length, 20); central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28); central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + body.length;
  }
  const cdSize = centrals.reduce((a, b) => a + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdSize, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, eocd]);
}
const zip = makeZip([
  ...files.map(f => ({ name: f.path, data: f.text })),
  { name: 'demo-main/src/你好.js', data: 'export const 你好 = true;\n' },
  { name: 'demo-main/logo.png', data: 'not really a png' },
  { name: 'demo-main/empty.txt', data: '', store: true },
]);
const zipResult = await test.readZipArchive(zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength), 'demo-main.zip');
assert.equal(zipResult.sourceLabel, 'demo-main.zip');
assert.ok(zipResult.files.some(f => f.path === 'demo-main/src/你好.js'), 'unicode path decodes');
assert.ok(!zipResult.files.some(f => f.path.includes('node_modules')), 'node_modules skipped');
assert.ok(zipResult.warnings.some(w => /node_modules/.test(w)));
const zipReport = test.analyzeProject({ files: zipResult.files, title: zipResult.title, sourceLabel: zipResult.sourceLabel, warnings: zipResult.warnings });
assert.equal(zipReport.overview.entryPoints[0].path, 'src/index.js');
assert.ok(zipReport.modules.some(m => m.path === 'src/你好.js'));
assert.ok(zipReport.stats.codeFiles >= 3);

// ── generated zip JSON round trips through JSON (no Map/undefined in report) ──
const roundTrip = JSON.parse(JSON.stringify(zipReport));
assert.equal(roundTrip.stats.codeFiles, zipReport.stats.codeFiles);
assert.equal(roundTrip.diagram.nodes.length, zipReport.diagram.nodes.length);

// ── page flow: ZIP import through the UI state, then snippet flow and saved tab ──
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(check, label) {
  for (let i = 0; i < 250; i++) { if (check()) return; await sleep(20); }
  throw new Error('timed out waiting for ' + label);
}
win.localStorage = makeLocalStorage();
test.writeAiEnabled(false);
hostStore.clear();
hostEnabled = true;
let flow = render(test.LegacyCodeAtlasPage, { t, onBack() {} });
const pageCtx = flow.topCtx;
assert.ok(flow.propsMap.get(test.ProjectImport)?.length > 0, 'page shows ProjectImport');
flushEffects(flow.effects);
await sleep(20);
const importProps = flow.propsMap.get(test.ProjectImport).at(-1).props;
assert.ok(importProps && typeof importProps.onFiles === 'function');
const zipFile = new File([zip], 'demo-main.zip', { type: 'application/zip' });
await importProps.onFiles([zipFile]);
await waitFor(() => pageCtx.slots[1] && pageCtx.slots[1].kind === 'project', 'project state after ZIP import');
assert.equal(pageCtx.slots[0], 'project');
await waitFor(() => pageCtx.slots[7] && pageCtx.slots[7].where === 'host', 'host save after ZIP import');
assert.equal(pageCtx.slots[1].overview.entryPoints[0].path, 'src/index.js');
assert.ok(pageCtx.slots[3].some(r => r.kind === 'project'));
assert.ok(hostStore.has(pageCtx.slots[1].id), 'report was stored through the fake host route');
assert.equal(test.readLastReportId(), pageCtx.slots[1].id);
flow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, pageCtx);
assert.match(flow.text, /项目全貌图/);

importProps.onGoSnippet();
assert.equal(pageCtx.slots[0], 'snippet');
flow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, pageCtx);
assert.match(flow.text, /粘贴一段代码/);
const editorProps = flow.propsMap.get(test.SnippetEditor).at(-1).props;
editorProps.setCode(test.SAMPLE_JS);
flow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, pageCtx);
const editorProps2 = flow.propsMap.get(test.SnippetEditor).at(-1).props;
await editorProps2.onSubmit();
await waitFor(() => pageCtx.slots[2] && pageCtx.slots[2].kind === 'snippet', 'snippet state after submit');
await waitFor(() => pageCtx.slots[7] && pageCtx.slots[7].id === pageCtx.slots[2].id && pageCtx.slots[7].where === 'host', 'host save after snippet submit');
flow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, pageCtx);
assert.match(flow.text, /逐行解释/);
assert.match(flow.text, /已保存在本机/);
assert.ok(hostStore.has(pageCtx.slots[2].id));
assert.equal(win.localStorage._map.size, 0, 'successful page saves leave no browser-stored data');
const snippetId = pageCtx.slots[2].id;

pageCtx.slots[0] = 'saved';
flow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, pageCtx);
let savedProps = flow.propsMap.get(test.SavedPanel).at(-1).props;
assert.ok(savedProps.saved.length >= 2);
const stillThere = savedProps.saved.find(x => x.kind === 'project');
await savedProps.onDelete(snippetId);
await sleep(30);
assert.ok(!hostStore.has(snippetId), 'delete removes the host record');
flow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, pageCtx);
savedProps = flow.propsMap.get(test.SavedPanel).at(-1).props;
assert.ok(!savedProps.saved.some(x => x.id === snippetId));
assert.ok(savedProps.saved.some(x => x.id === stillThere.id));
savedProps.onOpen(stillThere);
flow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, pageCtx);
assert.equal(pageCtx.slots[0], 'project');
assert.match(flow.text, /项目全貌图/);

// ── AI mode: on by default, visible control, AI project + AI snippets persisted ──
let barView = render(test.AiModeBar, { t, enabled: true, status: { available: true, provider: 'fake-provider', model: 'fake-chat' }, busy: '', onToggle() {} });
assert.match(barView.text, /AI 深度解读/);
assert.match(barView.text, /fake-chat/);
assert.match(barView.text, /已开启/);
barView = render(test.AiModeBar, { t, enabled: false, status: { available: false, reason: '测试不可用' }, busy: '', onToggle() {} });
assert.match(barView.text, /已关闭/);
assert.match(barView.text, /测试不可用/);
assert.match(barView.text, /不会把代码发送给模型/);

win.localStorage = makeLocalStorage();
assert.equal(test.readAiEnabled(), false);
test.writeAiEnabled(true);
assert.equal(test.readAiEnabled(), true, 'AI can be enabled again');
test.writeAiEnabled(false);
assert.equal(test.readAiEnabled(), false);
test.writeAiEnabled(true);
assert.equal(test.readAiEnabled(), true);

hostStore.clear();
hostEnabled = true;
aiCalls.length = 0;
let aiFlow = render(test.LegacyCodeAtlasPage, { t, onBack() {} });
let aiPageCtx = aiFlow.topCtx;
flushEffects(aiFlow.effects);
await sleep(30);
aiFlow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, aiPageCtx);
assert.match(aiFlow.text, /AI 深度解读/);
assert.match(aiFlow.text, /AI 精读/);
assert.match(aiFlow.text, /fake-chat/);
const aiImport = aiFlow.propsMap.get(test.ProjectImport).at(-1).props;
assert.equal(aiImport.aiEnabled, true);
assert.match(aiFlow.text, /发送给模型提供方/);
await aiImport.onFiles([zipFile]);
await waitFor(() => aiPageCtx.slots[1] && aiPageCtx.slots[1].aiMeta && aiPageCtx.slots[1].aiMeta.mode === 'ai', 'AI project result');
await waitFor(() => aiPageCtx.slots[7] && aiPageCtx.slots[7].where === 'host', 'AI project persisted');
assert.ok(aiCalls.includes('project'));
assert.match(aiPageCtx.slots[1].overview.headline, /^AI 蓝图：/);
assert.equal(hostStore.get(aiPageCtx.slots[1].id).aiMeta.mode, 'ai');
aiFlow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, aiPageCtx);
assert.match(aiFlow.text, /AI 深度解读报告/);
assert.match(aiFlow.text, /AI 架构蓝图与分页精读/);
assert.match(aiFlow.text, /入口层/);
assert.match(aiFlow.text, /建议阅读路线/);
assert.match(aiFlow.text, /第一页精读/);
assert.match(aiFlow.text, /本报告由本地三层结构索引/);

aiPageCtx.slots[0] = 'snippet';
aiFlow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, aiPageCtx);
const aiEditor = aiFlow.propsMap.get(test.SnippetEditor).at(-1).props;
assert.equal(aiEditor.aiEnabled, true);
assert.match(aiFlow.text, /发送给模型提供方/);
aiEditor.setCode(test.SAMPLE_JS);
aiFlow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, aiPageCtx);
await aiFlow.propsMap.get(test.SnippetEditor).at(-1).props.onSubmit();
await waitFor(() => aiPageCtx.slots[2] && aiPageCtx.slots[2].aiMeta && aiPageCtx.slots[2].aiMeta.mode === 'ai', 'AI snippet result');
await waitFor(() => aiPageCtx.slots[7] && aiPageCtx.slots[7].where === 'host', 'AI snippet persisted');
assert.ok(aiCalls.includes('snippet'));
assert.equal(aiPageCtx.slots[2].lines.every(l => l.explanationSource === 'ai'), true);
aiFlow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, aiPageCtx);
assert.match(aiFlow.text, /AI 逐行解读/);
assert.match(aiFlow.text, /AI 解释/);
assert.match(aiFlow.text, /AI 总览：/);
assert.match(aiFlow.text, /AI 逐行：/);
assert.match(aiFlow.text, /fake-chat/);

// Re-opening an AI report after switching AI off must not show local-only privacy chrome.
test.writeAiEnabled(false);
aiPageCtx.slots[10] = false;
aiFlow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, aiPageCtx);
assert.match(aiFlow.text, /AI 已开启 · 经 DSH 模型 · 不改源码/);
assert.ok(!aiFlow.text.includes('本机处理 · 不上传 · 不改源码'), 'AI report keeps AI provenance chrome');
test.writeAiEnabled(true);
aiPageCtx.slots[10] = true;

// AI failure is surfaced immediately and its fallback provenance survives saving/reopening.
aiUp = false;
hostStore.clear();
win.localStorage = makeLocalStorage();
let fallbackFlow = render(test.LegacyCodeAtlasPage, { t, onBack() {} });
let fallbackCtx = fallbackFlow.topCtx;
flushEffects(fallbackFlow.effects);
await sleep(25);
fallbackCtx.slots[0] = 'snippet';
fallbackFlow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, fallbackCtx);
fallbackFlow.propsMap.get(test.SnippetEditor).at(-1).props.setCode('const fallbackValue = 1;');
fallbackFlow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, fallbackCtx);
await fallbackFlow.propsMap.get(test.SnippetEditor).at(-1).props.onSubmit();
await waitFor(() => fallbackCtx.slots[2] && fallbackCtx.slots[2].kind === 'snippet', 'fallback snippet');
await waitFor(() => fallbackCtx.slots[7] && fallbackCtx.slots[7].where === 'host', 'fallback saved');
assert.equal(fallbackCtx.slots[2].aiMeta, undefined);
assert.match(fallbackCtx.slots[2].aiFallback.message, /fake model unavailable/);
assert.match(hostStore.get(fallbackCtx.slots[2].id).aiFallback.message, /fake model unavailable/);
fallbackFlow = rerender(test.LegacyCodeAtlasPage, { t, onBack() {} }, fallbackCtx);
assert.match(fallbackFlow.text, /本机回退/);
assert.match(fallbackFlow.text, /这次 AI 解读没有成功/);
assert.match(fallbackFlow.text, /代码逐行解读/, 'fallback report keeps the local badge');
aiUp = true;

console.log('client smoke OK: page, report, snippet, saved, apply, zip, AI default/AI flows/fallback provenance', zipReport.stats, 'diagram nodes', zipReport.diagram.nodes.length);
