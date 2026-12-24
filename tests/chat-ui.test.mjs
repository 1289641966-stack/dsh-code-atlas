// Conversation-first page: real built bundle, tiny hook renderer, fake same-origin routes.
// The renderer is intentionally small (no DOM): it verifies state wiring, model choice,
// default-on AI, both analysis flows, local-only mode, fallbacks and history persistence.
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { File } from 'node:buffer';
import assert from 'node:assert/strict';

const bundle = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const captured = {};
const win = { __ModuleLoader__: { load(def) { captured.def = def; } } };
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
const aiRequests = [];
const modelFailures = new Set();
let aiUp = true;
const MODEL_CATALOG = [
  { provider: 'fake-provider', providerName: 'Fake Lab', model: 'fake-chat', name: 'Fake Chat', description: 'Fast default', badge: 'Default', default: true },
  { provider: 'fake-provider', providerName: 'Fake Lab', model: 'fake-pro', name: 'Fake Pro', description: 'Deeper reading' },
  { provider: 'other-provider', providerName: 'Other Lab', model: 'other-model', name: 'Other Model', description: 'Another provider' },
];
async function fakeAi(body) {
  if (!aiUp) {
    return { ok: false, status: 502, json: async () => ({ ok: false, error: { code: 'AI_PROVIDER_ERROR', message: 'fake model unavailable' } }) };
  }
  if (modelFailures.has(body.model)) {
    return { ok: false, status: 409, json: async () => ({ ok: false, error: { code: 'AI_MODEL_UNAVAILABLE', message: '所选模型当前不可用，请重新选择模型后再试。' } }) };
  }
  const report = JSON.parse(JSON.stringify(body.report));
  const provider = body.provider || 'fake-provider';
  const model = body.model || 'fake-chat';
  if (body.kind === 'project') {
    report.analysisMode = 'ai';
    report.overview.headline = 'AI 蓝图：' + report.overview.headline;
    const firstPath = report.modules[0].path;
    report.aiMeta = {
      mode: 'ai', architecture: 'zread-inspired-1.0', provider, model, generatedAt: Date.now(),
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
      mode: 'ai', architecture: 'zread-inspired-1.0', provider, model, generatedAt: Date.now(),
      pipeline: '整段上下文 + 分批逐行精读', warnings: [],
      coverage: { totalLines: report.lines.length, linesByAi: report.lines.length, linesByLocal: 0, chunks: 1, submittedLines: report.lines.length },
      usage: { calls: 1, inputTokens: 10, outputTokens: 5, totalTokens: 15 },
    };
  }
  return { ok: true, status: 200, json: async () => ({ ok: true, report, model: { provider, model }, usage: report.aiMeta.usage }) };
}
async function fakeFetch(url, init = {}) {
  const method = init.method || 'GET';
  if (String(url).endsWith('/view-0b9e4e01-code-atlas/ai')) {
    if (method === 'GET') return { ok: true, status: 200, json: async () => ({ ok: true, available: true, provider: 'fake-provider', model: 'fake-chat', reason: null, models: MODEL_CATALOG }) };
    if (method === 'POST') {
      const body = JSON.parse(init.body);
      aiRequests.push(JSON.parse(JSON.stringify(body)));
      return fakeAi(body);
    }
    return { ok: false, status: 405 };
  }
  if (!String(url).includes('/view-0b9e4e01-code-atlas/analyses')) return { ok: false, status: 404 };
  const reply = payload => ({ ok: true, status: 200, json: async () => payload });
  if (method === 'GET') return reply({ ok: true, items: [...hostStore.values()] });
  if (method === 'POST') {
    const body = JSON.parse(init.body);
    hostStore.set(body.record.id, body.record);
    return reply({ ok: true, savedAt: Date.now(), count: hostStore.size });
  }
  if (method === 'DELETE') {
    hostStore.delete(new URL('http://test.invalid' + url).searchParams.get('id'));
    return reply({ ok: true });
  }
  return { ok: false, status: 405 };
}

const sandbox = {
  window: win, console, setTimeout, clearTimeout, TextDecoder, TextEncoder, Blob, Response,
  DecompressionStream, URL, URLSearchParams, AbortController, fetch: fakeFetch, Buffer, process, globalThis: null,
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
const testBundle = bundle.replace('    return createClientPlugin();', '    return { plugin: createClientPlugin(), test: Object.assign({}, __clientTest, { analyzeProject: CodeAtlas.analyzeProject, analyzeSnippet: CodeAtlas.analyzeSnippet }) };');
assert.notEqual(testBundle, bundle, 'test hook replacement should hit the built bundle');
vm.runInContext(testBundle, sandbox, { filename: 'client.js' });

const FRAGMENT = Symbol('Fragment');
const rt = { ctx: null, effects: [], propsMap: new Map() };
const fakeReact = {
  Fragment: FRAGMENT,
  createElement(type, props, ...children) {
    const next = { ...(props || {}) };
    if (children.length === 1) next.children = children[0];
    else if (children.length > 1) next.children = children;
    return { type, props: next };
  },
  useState(fn) {
    const ctx = rt.ctx;
    const i = ctx.index++;
    if (!(i in ctx.slots)) ctx.slots[i] = typeof fn === 'function' ? fn() : fn;
    return [ctx.slots[i], value => { ctx.slots[i] = typeof value === 'function' ? value(ctx.slots[i]) : value; }];
  },
  useEffect(fn) { rt.ctx.index++; rt.effects.push(fn); },
  useMemo(fn) { rt.ctx.index++; return fn(); },
  useCallback(fn) { rt.ctx.index++; return fn; },
  useRef(initial) {
    const ctx = rt.ctx;
    const i = ctx.index++;
    if (!(i in ctx.slots)) ctx.slots[i] = { current: initial };
    return ctx.slots[i];
  },
};
const mod = captured.def.factory(id => {
  if (id === 'react') return fakeReact;
  throw new Error('unexpected module require: ' + id);
});
const { plugin, test } = mod;
assert.equal(captured.def.id, '@local/dsh-code-atlas');
assert.deepEqual(Array.from(plugin.inject), ['slots', 'locale', 'layout', 'sidebarRight', 'sidebarRightTabs']);

function expand(node, stack = [], reuseCtx = null) {
  if (node === null || node === undefined || typeof node === 'boolean') return null;
  if (typeof node === 'string' || typeof node === 'number') return node;
  if (Array.isArray(node)) return node.map(n => expand(n, stack, reuseCtx)).flat(Infinity).filter(n => n !== null && n !== undefined);
  if (typeof node !== 'object' || !('type' in node)) return node;
  const { type, props } = node;
  if (type === FRAGMENT) return expand(props.children, stack, reuseCtx);
  if (typeof type === 'function') {
    const prev = rt.ctx;
    const ctx = stack.length === 0 && reuseCtx ? reuseCtx : { slots: [], index: 0 };
    if (stack.length === 0) { ctx.index = 0; rt.topCtx = ctx; }
    rt.ctx = ctx;
    if (!rt.propsMap.has(type)) rt.propsMap.set(type, []);
    rt.propsMap.get(type).push({ props, ctx });
    let out;
    try { out = type(props); } catch (error) {
      error.message = `in ${type.name || 'anonymous'} (${stack.join(' > ')}): ${error.message}`;
      throw error;
    } finally { rt.ctx = prev; }
    return expand(out, [...stack, type.name || 'anonymous'], reuseCtx);
  }
  if (typeof type === 'string') return { type, props, children: expand(props.children, stack, reuseCtx) };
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
  rt.effects = []; rt.ctx = { slots: [], index: 0 }; rt.topCtx = null; rt.propsMap = new Map();
  const outs = expand({ type: fn, props });
  return { node: outs, text: textOf(outs), effects: rt.effects, topCtx: rt.topCtx, propsMap: rt.propsMap };
}
function rerender(fn, props, ctx) {
  rt.effects = []; rt.ctx = null; rt.topCtx = null; rt.propsMap = new Map();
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
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(check, label) {
  for (let i = 0; i < 500; i++) { if (check()) return; await sleep(10); }
  throw new Error('timed out waiting for ' + label);
}
const getProps = (view, component) => view.propsMap.get(component)?.at(-1)?.props;
const pageProps = { t, onBack() {} };
async function mountPage() {
  test.rememberLastReport('');
  const first = render(test.CodeAtlasPage, pageProps);
  flushEffects(first.effects);
  await sleep(35);
  return rerender(test.CodeAtlasPage, pageProps, first.topCtx);
}

// ── pure model-catalogue helpers: dedupe, default fallback, value round trip ──
assert.deepEqual({ ...test.parseAiModelKey(test.aiModelKey({ provider: 'a', model: 'm' })) }, { provider: 'a', model: 'm' });
assert.equal(test.parseAiModelKey('not json'), null);
assert.deepEqual(Array.from(test.aiModelChoices({ available: true, provider: 'p', model: 'm', models: [{ provider: 'p', model: 'm' }, { provider: 'p', model: 'm', name: 'M' }] })).filter(x => x.provider === 'p' && x.model === 'm').length, 1);
assert.equal(test.resolveAiModel({ available: true, provider: 'p', model: 'm', models: [{ provider: 'p', model: 'm' }, { provider: 'p', model: 'x' }] }, { provider: 'p', model: 'gone' }).model, 'm');
assert.deepEqual({ ...test.resolveAiModel({ available: true, provider: 'p', model: 'm', models: [] }, { provider: 'q', model: 'x' }) }, { provider: 'p', model: 'm' });
assert.equal(test.aiConnectionState(true, null), 'loading');
assert.equal(test.aiConnectionState(false, { available: true }), 'local');
assert.equal(test.aiConnectionState(true, { available: true }), 'ready');
assert.equal(test.aiConnectionState(true, { available: false }), 'unavailable');
let atom = render(test.ModelPicker, { t, status: null, selection: null, disabled: false, onSelect() {} });
assert.match(atom.text, /正在获取模型/);
// A selected alternate model is passed through onSelect as an exact provider/model pair.
let chosenFromUi = null;
atom = render(test.ModelPicker, { t, status: { available: true, provider: 'fake-provider', model: 'fake-chat', models: MODEL_CATALOG }, selection: { provider: 'fake-provider', model: 'fake-chat' }, disabled: false, onSelect(x) { chosenFromUi = x; } });
assert.match(atom.text, /Fake Chat/);
assert.match(atom.text, /Fake Chat \(默认\)/);
assert.match(atom.text, /Fake Pro/);
assert.match(atom.text, /Other Model/);
function findNode(node, predicate) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) { for (const n of node) { const hit = findNode(n, predicate); if (hit) return hit; } return null; }
  if (predicate(node)) return node;
  return node.children ? findNode(node.children, predicate) : null;
}
const pickerSelect = findNode(atom.node, n => n.type === 'select' && n.props['aria-label'] === zh['chat.modelAria']);
assert.ok(pickerSelect);
assert.equal(pickerSelect.props.value, test.aiModelKey({ provider: 'fake-provider', model: 'fake-chat' }));
pickerSelect.props.onChange({ target: { value: test.aiModelKey({ provider: 'fake-provider', model: 'fake-pro' }) } });
assert.deepEqual({ ...chosenFromUi }, { provider: 'fake-provider', model: 'fake-pro' });
atom = render(test.ModelPicker, { t, status: { available: false, reason: 'none' }, selection: null, disabled: false, onSelect() {} });
assert.match(atom.text, /暂无可用模型/);

// ── initial page: real active CodeAtlasPage, default-on AI, live catalogue ──
assert.equal(test.readAiEnabled(), true, 'fresh module defaults to AI enabled');
let page = await mountPage();
let ctx = page.topCtx;
assert.equal(ctx.slots[0], 'snippet');
assert.equal(ctx.slots[1], true);
assert.equal(ctx.slots[2], null);
assert.equal(ctx.slots[14], true, 'AI switch starts on');
assert.equal(ctx.slots[15].provider, 'fake-provider');
assert.equal(ctx.slots[15].models.length, 3);
assert.equal(ctx.slots[16], null, 'no stored override: host default is used');
assert.match(page.text, /AI 已连接/);
assert.match(page.text, /AI 已就绪 · 默认开启/);
assert.match(page.text, /读懂代码，从一次对话开始。/);
assert.match(page.text, /解读一个项目/);
assert.match(page.text, /逐行解释代码/);
assert.ok(getProps(page, test.ModelPicker), 'model picker is visible in the composer');
assert.match(page.text, /提交后，所选代码会经 DSH 发送给模型提供方/);
assertNoJunk(page.text);
let pickerProps = getProps(page, test.ModelPicker);
assert.deepEqual({ ...pickerProps.selection }, { provider: 'fake-provider', model: 'fake-chat' });
assert.match(getProps(page, test.ChatTopBar).state, /^ready$/);

// The two starter cards and the composer tabs switch the same dialog mode.
let composer = getProps(page, test.ChatComposer);
composer.setMode('project');
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.equal(ctx.slots[0], 'project');
assert.match(page.text, /拖入一个项目，或点击选择 ZIP/);
assert.match(page.text, /选择文件夹/);
assert.match(page.text, /选择代码文件/);
assert.match(page.text, /提交后，所选代码会经 DSH 发送给模型提供方/);
getProps(page, test.ChatComposer).setMode('snippet');
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.match(page.text, /粘贴一段代码|逐行告诉你它在做什么/);

// Optional local mode still works, stays in memory for this page session, and can be restored.
getProps(page, test.ChatComposer).onToggleAi();
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.equal(ctx.slots[14], false);
assert.equal(test.readAiEnabled(), false);
assert.match(page.text, /本机模式 · 隐私优先/);
assert.match(page.text, /本机模式：代码不会发送给模型，只使用本机规则分析/);
assert.match(page.text, /已关闭 AI 深度解读/);
assertNoJunk(page.text);
getProps(page, test.ChatComposer).onToggleAi();
await sleep(20);
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.equal(ctx.slots[14], true);
assert.equal(test.readAiEnabled(), true);
assert.match(page.text, /AI 已连接/);

// Choose a non-default model from a provider group.
getProps(page, test.ChatComposer).onSelectModel({ provider: 'fake-provider', model: 'fake-pro' });
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.deepEqual({ ...ctx.slots[16] }, { provider: 'fake-provider', model: 'fake-pro' });
assert.deepEqual({ ...getProps(page, test.ModelPicker).selection }, { provider: 'fake-provider', model: 'fake-pro' });
assert.equal(getProps(page, test.ModelPicker).disabled, false);

// ── snippet dialog → pending conversation turn → AI answer with chosen model ──
getProps(page, test.ChatComposer).setCode(test.SAMPLE_JS);
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.equal(ctx.slots[12], test.SAMPLE_JS);
assert.doesNotMatch(getProps(page, test.ChatComposer).busy, /ai/);
const beforeSnippet = aiRequests.length;
const snippetRun = getProps(page, test.ChatComposer).onSubmit();
await waitFor(() => ctx.slots[9] === 'ai' && ctx.slots[3], 'pending AI snippet turn');
let pendingView = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.match(pendingView.text, /请逐行解释这段代码，并告诉我它在做什么。/);
assert.match(pendingView.text, /JavaScript · 10 行/);
assert.match(pendingView.text, /AI 正在阅读代码并逐行解读/);
assert.match(pendingView.text, /Fake Pro/);
assertNoJunk(pendingView.text);
await snippetRun;
assert.equal(aiRequests.length, beforeSnippet + 1);
assert.equal(aiRequests.at(-1).kind, 'snippet');
assert.equal(aiRequests.at(-1).provider, 'fake-provider');
assert.equal(aiRequests.at(-1).model, 'fake-pro');
assert.equal(aiRequests.at(-1).code, test.SAMPLE_JS);
const aiSnippet = ctx.slots[6];
assert.equal(aiSnippet.aiMeta.mode, 'ai');
assert.equal(aiSnippet.aiMeta.provider, 'fake-provider');
assert.equal(aiSnippet.aiMeta.model, 'fake-pro');
assert.ok(aiSnippet.lines.every(line => line.explanationSource === 'ai'));
assert.equal(ctx.slots[2], 'snippet');
assert.equal(ctx.slots[1], false, 'composer collapses after an answer');
assert.equal(ctx.slots[3], null);
assert.equal(ctx.slots[9], '');
assert.equal(ctx.slots[11].id, aiSnippet.id);
assert.equal(ctx.slots[11].where, 'host');
assert.ok(hostStore.has(aiSnippet.id));
assert.equal(hostStore.get(aiSnippet.id).aiMeta.model, 'fake-pro');
assert.equal(win.localStorage._map.size, 0);
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.match(page.text, /请逐行解释这段代码，并告诉我它在做什么。/);
assert.match(page.text, /AI 逐行解读/);
assert.match(page.text, /Fake Pro/);
assert.match(page.text, /AI 逐行：/);
assert.match(page.text, /继续解读/);
assert.match(page.text, /已保存在本机/);
assertNoJunk(page.text);
let dock = getProps(page, test.ContinueDock);
assert.equal(dock.state, 'ready');
assert.deepEqual({ ...dock.selection }, { provider: 'fake-provider', model: 'fake-pro' });

// Continue with another project from the answer dock, then return to the editor.
dock.onOpen('project');
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.equal(ctx.slots[0], 'project');
assert.equal(ctx.slots[1], true);
assert.equal(ctx.slots[2], 'snippet', 'the previous answer stays visible while composing a new request');
assert.match(page.text, /拖入一个项目，或点击选择 ZIP/);
getProps(page, test.SnippetReportView).onReset();
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.equal(ctx.slots[2], null);
assert.equal(ctx.slots[6], null);
assert.equal(ctx.slots[1], true);
assert.equal(ctx.slots[0], 'snippet');
assert.match(page.text, /读懂代码，从一次对话开始。/);
getProps(page, test.ChatComposer).onClear();
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.equal(ctx.slots[12], '');
assert.equal(getProps(page, test.ChatComposer).busy, '');

// ── model from a second provider + project ZIP through the same dialog ──
getProps(page, test.ChatComposer).onSelectModel({ provider: 'other-provider', model: 'other-model' });
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.deepEqual({ ...ctx.slots[16] }, { provider: 'other-provider', model: 'other-model' });
getProps(page, test.ChatComposer).setMode('project');
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.equal(ctx.slots[0], 'project');
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1); crcTable[i] = c >>> 0; }
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function makeZip(entries) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = Buffer.from(entry.data);
    const body = zlib.deflateRawSync(data);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
    locals.push(local, name, body);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x800, 8); central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(body.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + body.length;
  }
  const cdSize = centrals.reduce((a, b) => a + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10); eocd.writeUInt32LE(cdSize, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, eocd]);
}
const zip = makeZip([
  { name: 'demo-main/package.json', data: JSON.stringify({ name: 'demo', main: 'src/index.js' }) },
  { name: 'demo-main/src/index.js', data: "import { greet } from './greet.js';\nmain();\nfunction main() { console.log(greet('小明')); }\n" },
  { name: 'demo-main/src/greet.js', data: "export function greet(name) {\n  return '你好，' + name;\n}\n" },
  { name: 'demo-main/node_modules/x/index.js', data: 'ignored();' },
]);
const zipFile = new File([zip], 'demo-main.zip', { type: 'application/zip' });
const beforeProject = aiRequests.length;
const projectRun = getProps(page, test.ChatComposer).onFiles([zipFile]);
await waitFor(() => ctx.slots[9] === 'ai' && ctx.slots[3] && ctx.slots[3].kind === 'project', 'pending AI project turn');
pendingView = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.match(pendingView.text, /请帮我读懂这个项目：demo-main/);
assert.match(pendingView.text, /demo-main\.zip/);
assert.match(pendingView.text, /AI 正在生成架构蓝图和分页精读/);
assert.match(pendingView.text, /Other Model/);
assertNoJunk(pendingView.text);
await projectRun;
assert.equal(aiRequests.length, beforeProject + 1);
assert.equal(aiRequests.at(-1).kind, 'project');
assert.equal(aiRequests.at(-1).provider, 'other-provider');
assert.equal(aiRequests.at(-1).model, 'other-model');
assert.ok(aiRequests.at(-1).files.some(f => f.path.endsWith('src/greet.js')));
assert.ok(!aiRequests.at(-1).files.some(f => f.path.includes('node_modules')));
const aiProject = ctx.slots[5];
assert.equal(aiProject.aiMeta.mode, 'ai');
assert.equal(aiProject.aiMeta.provider, 'other-provider');
assert.equal(aiProject.aiMeta.model, 'other-model');
assert.equal(ctx.slots[2], 'project');
assert.equal(ctx.slots[1], false);
assert.equal(ctx.slots[11].where, 'host');
assert.equal(hostStore.get(aiProject.id).aiMeta.model, 'other-model');
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.match(page.text, /请帮我读懂这个项目：demo-main/);
assert.match(page.text, /AI 深度解读报告/);
assert.match(page.text, /Other Model/);
assert.match(page.text, /AI 架构蓝图与分页精读/);
assert.match(page.text, /项目全貌图/);
assert.match(page.text, /模块清单及关系/);
assert.match(page.text, /关键函数/);
assert.match(page.text, /调用路径/);
assert.match(page.text, /设计意图/);
assert.match(page.text, /已保存在本机/);
assertNoJunk(page.text);

// ── local-only submission: no model request at all; report saved with local provenance ──
getProps(page, test.ProjectReportView).onReset();
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.equal(ctx.slots[2], null);
getProps(page, test.ChatComposer).onToggleAi();
await sleep(20);
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.equal(ctx.slots[14], false);
assert.match(page.text, /本机模式：代码不会发送给模型/);
getProps(page, test.ChatComposer).setMode('snippet');
page = rerender(test.CodeAtlasPage, pageProps, ctx);
getProps(page, test.ChatComposer).setCode('const localOnly = 1;');
page = rerender(test.CodeAtlasPage, pageProps, ctx);
const beforeLocal = aiRequests.length;
await getProps(page, test.ChatComposer).onSubmit();
await waitFor(() => ctx.slots[6] && ctx.slots[6].code === 'const localOnly = 1;', 'local snippet result');
assert.equal(aiRequests.length, beforeLocal, 'local mode never calls the AI route');
const localReport = ctx.slots[6];
assert.equal(localReport.aiMeta, undefined);
assert.equal(localReport.aiFallback, undefined);
assert.equal(ctx.slots[11].where, 'host');
assert.ok(hostStore.has(localReport.id));
page = rerender(test.CodeAtlasPage, pageProps, ctx);
assert.match(page.text, /本机规则/);
assert.match(page.text, /代码逐行解读/);
assert.doesNotMatch(page.text, /AI 逐行解读/);
assertNoJunk(page.text);

// ── fresh mount brings AI back on; a failed model call falls back and saves its cause ──
test.writeAiEnabled(true);
let page2 = await mountPage();
let ctx2 = page2.topCtx;
assert.equal(ctx2.slots[14], true);
getProps(page2, test.ChatComposer).onSelectModel(null);
page2 = rerender(test.CodeAtlasPage, pageProps, ctx2);
assert.equal(ctx2.slots[16], null);
assert.equal(getProps(page2, test.ModelPicker).selection.model, 'fake-chat');
getProps(page2, test.ChatComposer).setCode('const fallbackValue = 1;');
page2 = rerender(test.CodeAtlasPage, pageProps, ctx2);
aiUp = false;
await getProps(page2, test.ChatComposer).onSubmit();
await waitFor(() => ctx2.slots[6] && ctx2.slots[6].code === 'const fallbackValue = 1;', 'fallback snippet result');
const fallbackReport = ctx2.slots[6];
assert.equal(fallbackReport.aiMeta, undefined);
assert.match(fallbackReport.aiFallback.message, /fake model unavailable/);
assert.equal(ctx2.slots[10].kind, 'error');
assert.match(ctx2.slots[10].text, /AI 解读没有成功/);
assert.equal(ctx2.slots[11].where, 'host');
assert.match(hostStore.get(fallbackReport.id).aiFallback.message, /fake model unavailable/);
page2 = rerender(test.CodeAtlasPage, pageProps, ctx2);
assert.match(page2.text, /本机回退/);
assert.match(page2.text, /这次 AI 解读没有成功/);
assert.match(page2.text, /代码逐行解读/);
assert.match(page2.text, /本机规则/);
assertNoJunk(page2.text);
aiUp = true;

// A model that became unavailable resets the picker to the host default, reports why, and keeps the local answer.
getProps(page2, test.SnippetReportView).onReset();
page2 = rerender(test.CodeAtlasPage, pageProps, ctx2);
assert.equal(ctx2.slots[2], null);
getProps(page2, test.ChatComposer).onSelectModel({ provider: 'other-provider', model: 'other-model' });
page2 = rerender(test.CodeAtlasPage, pageProps, ctx2);
assert.equal(ctx2.slots[16].model, 'other-model');
getProps(page2, test.ChatComposer).setCode('const missingModel = 1;');
page2 = rerender(test.CodeAtlasPage, pageProps, ctx2);
modelFailures.add('other-model');
await getProps(page2, test.ChatComposer).onSubmit();
await waitFor(() => ctx2.slots[6] && ctx2.slots[6].code === 'const missingModel = 1;', 'unavailable-model fallback');
await waitFor(() => ctx2.slots[16] === null, 'picker returns to default');
const resetReport = ctx2.slots[6];
assert.equal(aiRequests.at(-1).provider, 'other-provider');
assert.equal(aiRequests.at(-1).model, 'other-model');
assert.equal(resetReport.aiMeta, undefined);
assert.match(resetReport.aiFallback.message, /所选模型当前不可用/);
assert.equal(ctx2.slots[10].kind, 'error');
assert.match(ctx2.slots[10].text, /所选模型当前不可用/);
assert.ok(hostStore.has(resetReport.id));
await sleep(20);
page2 = rerender(test.CodeAtlasPage, pageProps, ctx2);
assert.match(page2.text, /本机回退/);
assert.match(page2.text, /所选模型当前不可用/);
assert.equal(getProps(page2, test.ContinueDock).selection, null);
assert.match(page2.text, /Fake Chat/);
getProps(page2, test.ContinueDock).onOpen('snippet');
page2 = rerender(test.CodeAtlasPage, pageProps, ctx2);
assert.equal(getProps(page2, test.ModelPicker).selection.model, 'fake-chat');
assertNoJunk(page2.text);
modelFailures.delete('other-model');

// ── history drawer: view saved reading turns, reopen, delete, all via the host store ──
getProps(page2, test.ChatTopBar).onOpenHistory();
page2 = rerender(test.CodeAtlasPage, pageProps, ctx2);
assert.equal(ctx2.slots[4], true);
let drawer = getProps(page2, test.HistoryDrawer);
assert.ok(drawer);
assert.equal(drawer.savedReady, true);
assert.equal(drawer.saved.length, hostStore.size);
assert.match(page2.text, /解读历史/);
assert.match(page2.text, /这些结果保存在这台电脑上/);
assert.match(page2.text, /已保存的结果只在这台电脑上/);
assertNoJunk(page2.text);
const savedProject = drawer.saved.find(item => item.id === aiProject.id);
assert.ok(savedProject);
drawer.onOpen(savedProject);
page2 = rerender(test.CodeAtlasPage, pageProps, ctx2);
assert.equal(ctx2.slots[4], false);
assert.equal(ctx2.slots[2], 'project');
assert.equal(ctx2.slots[5].id, aiProject.id);
assert.equal(ctx2.slots[1], false);
assert.match(page2.text, /AI 架构蓝图与分页精读/);
assert.match(page2.text, /Other Model/);
getProps(page2, test.ChatTopBar).onOpenHistory();
page2 = rerender(test.CodeAtlasPage, pageProps, ctx2);
const deletingId = resetReport.id;
await getProps(page2, test.HistoryDrawer).onDelete(deletingId);
assert.equal(hostStore.has(deletingId), false);
page2 = rerender(test.CodeAtlasPage, pageProps, ctx2);
drawer = getProps(page2, test.HistoryDrawer);
assert.ok(!drawer.saved.some(item => item.id === deletingId));
assert.ok(drawer.saved.some(item => item.id === aiProject.id));
assert.ok(drawer.saved.some(item => item.id === aiSnippet.id));

console.log('chat UI OK: default-on AI, model override, pending turns, snippet + ZIP answers, local mode, fallbacks, history');
