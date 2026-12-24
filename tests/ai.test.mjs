import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {after} from 'node:test'
const isolated=mkdtempSync(join(tmpdir(),'atlas-model-'))
process.env.DSH_HOME=isolated
after(()=>rmSync(isolated,{recursive:true,force:true}))
// AI orchestration tests with a deterministic fake model. No network, no keys.
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { analyzeProject, analyzeSnippet } from '../src/analyzer.mjs';
import {
  AiError, AI_VERSION, getAiStatus, normalizeBlueprint, buildRepoContext,
  interpretProjectWithAi, interpretSnippetWithAi, createAiHandler, parseModelJson, __aiTest,
} from '../lib/ai.js';

const files = [
  { path: 'src/server.js', text: "import { addTask } from './tasks.js';\nexport function main(title) {\n  if (!title) throw new Error('empty');\n  return addTask(title);\n}\nmain('读代码');\n" },
  { path: 'src/tasks.js', text: "export function addTask(title) {\n  return { title, done: false };\n}\nexport function listTasks(items) {\n  return items.filter(Boolean);\n}\n" },
  { path: 'package.json', text: JSON.stringify({ name: 'tiny-demo', main: 'src/server.js', dependencies: {} }, null, 2) },
  { path: 'README.md', text: '# 小项目\n\n一个用于测试的迷你任务项目。\n' },
];
const localProject = analyzeProject({ files, title: '小项目', sourceLabel: 'demo.zip' });

const blueprint = {
  headline: 'AI 眼中的小项目：把一条待办交给 tasks.js 保存。',
  overview: ['这是 AI 写的项目总览。', '程序从入口出发，把任务交给数据处理模块。'],
  projectType: '教学用的迷你任务程序',
  architecture: [
    { name: '入口层', role: '接收输入并启动流程。', modules: ['src/server.js'] },
    { name: '数据层', role: '创建和整理任务。', modules: ['src/tasks.js', 'ghost.js'] },
  ],
  readingPath: [{ path: 'src/server.js', reason: '先看程序从哪里开始。' }, { path: 'ghost.js', reason: '应该被过滤' }],
  moduleNotes: [
    { path: 'src/server.js', summary: 'AI：入口负责校验标题并调用新增任务。' },
    { path: 'src/tasks.js', summary: 'AI：任务模块负责新增和列出任务。' },
    { path: 'ghost.js', summary: '应该被过滤。' },
  ],
  functionNotes: [
    { path: 'src/tasks.js', name: 'addTask', summary: 'AI：把标题变成一条未完成任务。', why: 'AI：这是新增流程的核心。' },
    { path: 'src/tasks.js', name: 'ghost', summary: '应该被过滤。', why: '不存在。' },
  ],
  designDecisions: [{ title: '为什么先校验标题', insight: 'AI：避免空任务进入数据列表。', evidence: ['src/tasks.js'], confidence: 'high' }],
  deepDiveTargets: [
    { title: '新增任务怎样走完全程', focus: '从入口到数据模块的调用链是什么？', paths: ['src/server.js', 'src/tasks.js'] },
    { title: '会失败的分页', focus: '这个分页不会被模型返回。', paths: ['src/tasks.js'] },
  ],
};
const divePage = {
  title: '新增任务怎样走完全程',
  summary: '这一页讲新增任务从入口到数据模块的旅程。',
  sections: [
    { heading: '先看入口', body: '`main` 先检查标题是否为空，再把标题交给 `addTask`。' },
    { heading: '再看数据模块', body: '`addTask` 把标题包装成任务对象并返回。' },
  ],
  evidence: ['src/server.js', 'src/tasks.js', 'ghost.js'],
};

function makeAiContext(handler) {
  let calls = 0;
  const initial = { provider: 'fake-provider', model: 'fake-chat', effort: null };
  const llm = {
    async resolveModelInfo(provider, model) { return { provider, model, reasoning: { efforts: [{ id: 'low' }, { id: 'high' }] } }; },
    async *stream(options) {
      const index = calls++;
      initial.effort = options.reasoningEffort || null;
      const data = await handler(options, index);
      if (typeof data !== 'string') {
        yield { type: 'text-delta', text: JSON.stringify(data) };
      } else yield { type: 'text-delta', text: data };
      yield { type: 'usage', usage: { inputTokens: 10, outputTokens: 4 } };
      yield { type: 'finish', reason: { kind: 'stop' } };
    },
  };
  const ctx = {
    get(name) {
      if (name === 'llm') return llm;
      if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'fake-provider', model: 'fake-chat', reasoningEffort: 'max' }) };
      return undefined;
    },
  };
  return { ctx, calls: () => calls, initial };
}

// Context builder reports real coverage and never needs the entire repo to fit.
const ctxMap = buildRepoContext(localProject, files);
assert.match(ctxMap.text, /CODE_ATLAS_REPO_MAP_V1/);
assert.match(ctxMap.text, /第 1 层：目录与角色/);
assert.match(ctxMap.text, /第 3 层：按需深读/);
assert.ok(ctxMap.meta.fullFiles.includes('src/tasks.js'));
assert.equal(ctxMap.meta.codeModules, 2);

// JSON extraction tolerates fences and surrounding prose.
assert.equal(parseModelJson('```json\n{"a":1}\n```').a, 1);
assert.equal(parseModelJson('说明文字 {"a":{"b":"}"}} 后记').a.b, '}');
assert.throws(() => parseModelJson('not json'), AiError);

// Blueprint normalisation rejects invented paths/functions and accepts real ones.
const normalized = normalizeBlueprint(blueprint, localProject);
assert.equal(normalized.moduleNotes.length, 2);
assert.equal(normalized.functionNotes.length, 1);
assert.equal(normalized.functionNotes[0].name, 'addTask');
assert.deepEqual(normalized.architecture[1].modules, ['src/tasks.js']);
assert.equal(normalized.readingPath.length, 1);
assert.deepEqual(normalized.deepDiveTargets[1].paths, ['src/tasks.js']);
assert.ok(__aiTest.fallbackTargets(localProject).every(t => t.paths.every(p => localProject.modules.some(m => m.path === p))));

// Status is available with the fake default model and unavailable without one.
const projectCtx = makeAiContext((options) => {
  if (options.system.includes('[CODE_ATLAS_ARCHITECT_V1]')) return blueprint;
  if (options.system.includes('[CODE_ATLAS_DEEP_DIVE_V1]')) {
    if (options.messages[0].content[0].text.includes('会失败的分页')) throw new Error('simulated page failure');
    return divePage;
  }
  throw new Error('unexpected prompt');
});
const status = await getAiStatus(projectCtx.ctx);
assert.deepEqual({ available: status.available, provider: status.provider, model: status.model }, { available: true, provider: 'fake-provider', model: 'fake-chat' });
assert.equal((await getAiStatus({ get: () => undefined })).available, false);

const projectResult = await interpretProjectWithAi(projectCtx.ctx, { kind: 'project', files, report: localProject });
const aiReport = projectResult.report;
assert.equal(aiReport.analysisMode, 'ai');
assert.equal(aiReport.aiMeta.mode, 'ai');
assert.equal(aiReport.aiMeta.architecture, AI_VERSION);
assert.equal(aiReport.aiMeta.provider, 'fake-provider');
assert.equal(aiReport.aiMeta.model, 'fake-chat');
assert.equal(aiReport.overview.headline, blueprint.headline);
assert.deepEqual(aiReport.overview.paragraphs, blueprint.overview);
assert.equal(aiReport.modules.find(m => m.path === 'src/tasks.js').summary, 'AI：任务模块负责新增和列出任务。');
assert.equal(aiReport.keyFunctions.find(f => f.name === 'addTask').summary, 'AI：把标题变成一条未完成任务。');
assert.equal(aiReport.keyFunctions.find(f => f.name === 'addTask').whyKey, 'AI：这是新增流程的核心。');
assert.equal(aiReport.intent.statements[0].title, '为什么先校验标题');
assert.equal(aiReport.intent.statements[0].evidence[0], 'src/tasks.js');
assert.equal(aiReport.aiMeta.pages.length, 1);
assert.equal(aiReport.aiMeta.pages[0].evidence.length, 2, 'invented evidence path is filtered');
assert.equal(aiReport.aiMeta.pages[0].sections.length, 2);
assert.ok(aiReport.aiMeta.warnings.some(w => w.includes('会失败的分页')));
assert.deepEqual(aiReport.aiMeta.coverage, { modules: 4, codeModules: 2, fullSourceFiles: 2, sampledSourceFiles: 0, reviewedSourceFiles: 2, wikiPages: 1 });
assert.equal(aiReport.aiMeta.usage.calls, 2);
assert.equal(aiReport.aiMeta.usage.inputTokens, 20);
assert.equal(projectCtx.calls(), 3, 'one architect + two attempted deep dives');
assert.equal(projectCtx.initial.effort, 'low');
assert.equal(localProject.analysisMode, undefined, 'input scaffold is not mutated');

// Invalid or missing deep-dive citations are never replaced with invented ones.
const noEvidenceCtx = makeAiContext((options) => {
  if (options.system.includes('[CODE_ATLAS_ARCHITECT_V1]')) return { ...blueprint, deepDiveTargets: [{ title: '没有有效引用的分页', focus: '检查引用校验。', paths: ['src/server.js'] }] };
  if (options.system.includes('[CODE_ATLAS_DEEP_DIVE_V1]')) return { ...divePage, evidence: ['ghost.js'] };
  throw new Error('unexpected prompt');
});
const noEvidence = await interpretProjectWithAi(noEvidenceCtx.ctx, { kind: 'project', files, report: localProject });
assert.deepEqual(noEvidence.report.aiMeta.pages[0].evidence, []);
assert.ok(noEvidence.report.aiMeta.warnings.some(w => w.includes('没有给出可核验的来源文件')));

// Pasted code: chunked line reading, per-line coverage and AI overview.
const longCode = Array.from({ length: 120 }, (_, i) => `const value${i + 1} = ${i + 1};`).join('\n');
const localSnippet = analyzeSnippet(longCode, 'javascript');
function snippetHandler(options) {
  const text = options.messages[0].content[0].text;
  const block = text.match(/<lines>\n([\s\S]*?)\n<\/lines>/);
  assert.ok(block, 'numbered lines are present');
  const lines = block[1].split('\n').map(row => {
    const m = row.match(/^(\d+) \| (.*)$/);
    return { n: Number(m[1]), explanation: `AI 第${m[1]}行：创建一个装数字的变量。` };
  });
  return {
    title: '一组编号变量', headline: 'AI 总览：这段代码创建了一百二十个变量。',
    paragraphs: ['AI 第一段：整体在准备数据。', 'AI 第二段：一行一个变量。'],
    keyPoints: ['AI 重点：逐行创建变量'], lines,
  };
}
const snippetCtx = makeAiContext(snippetHandler);
const snippetResult = await interpretSnippetWithAi(snippetCtx.ctx, { kind: 'snippet', code: longCode, language: 'javascript', report: localSnippet });
const snippet = snippetResult.report;
assert.equal(snippet.aiMeta.mode, 'ai');
assert.equal(snippet.lines.length, 120);
assert.ok(snippet.lines.every(line => line.explanationSource === 'ai' && line.explanation.startsWith('AI 第')));
assert.equal(snippet.overview.headline, 'AI 总览：这段代码创建了一百二十个变量。');
assert.equal(snippet.overview.writtenBy, 'ai');
assert.equal(snippet.title, '一组编号变量');
assert.equal(snippet.aiMeta.coverage.linesByAi, 120);
assert.equal(snippet.aiMeta.coverage.chunks, 3);
assert.equal(snippet.aiMeta.usage.calls, 3);
assert.equal(snippetCtx.calls(), 3);
assert.ok(!localSnippet.lines[0].explanation.startsWith('AI '), 'local report is not mutated');

// Malformed JSON gets one repair attempt, then succeeds.
let retryCalls = 0;
const retryCtx = makeAiContext((options) => {
  retryCalls++;
  if (retryCalls === 1) return 'not valid json at all';
  const text = options.messages[0].content[0].text;
  const m = text.match(/^1 \| /m);
  assert.ok(m);
  return { title: '单行', headline: 'AI 重试成功', paragraphs: ['AI 重试后的总览'], keyPoints: ['一行'], lines: [{ n: 1, explanation: 'AI 第一行：声明一个常量。' }] };
});
const oneLine = analyzeSnippet('const answer = 42;', 'javascript');
const retryResult = await interpretSnippetWithAi(retryCtx.ctx, { kind: 'snippet', code: 'const answer = 42;', language: 'javascript', report: oneLine });
assert.equal(retryResult.report.aiMeta.coverage.linesByAi, 1);
assert.equal(retryResult.report.overview.headline, 'AI 重试成功');
assert.equal(retryCalls, 2);

// Provider failure becomes an explicit error (the browser then falls back locally).
const brokenCtx = makeAiContext(() => { throw new Error('fake provider down'); });
await assert.rejects(() => interpretSnippetWithAi(brokenCtx.ctx, { kind: 'snippet', code: 'x = 1', language: 'python', report: analyzeSnippet('x = 1', 'python') }), error => error instanceof AiError && error.code === 'AI_PROVIDER_ERROR' && error.status === 502);
await assert.rejects(() => interpretProjectWithAi({ get: () => undefined }, { kind: 'project', files, report: localProject }), error => error instanceof AiError && error.code === 'AI_UNAVAILABLE' && error.status === 503);

// Route-level checks: owner-only, GET availability, invalid input shape, bad method.
function makeReq(method, body, headers = {}) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]);
  req.method = method;
  req.headers = { 'content-type': 'application/json', ...headers };
  return req;
}
function makeRes() {
  return {
    statusCode: 0, headers: null, body: '', writableEnded: false,
    writeHead(status, headers) { this.statusCode = status; this.headers = headers; },
    end(chunk) { if (chunk) this.body += String(chunk); this.writableEnded = true; },
  };
}
const handler = createAiHandler(projectCtx.ctx, { warn() {} });
let res = makeRes();
await handler(makeReq('GET'), res, { principal: { kind: 'owner' } });
assert.equal(res.statusCode, 200);
assert.equal(JSON.parse(res.body).available, true);
res = makeRes();
await handler(makeReq('GET'), res, { principal: { kind: 'viewer' } });
assert.equal(res.statusCode, 403);
res = makeRes();
await handler(makeReq('POST', { kind: 'unknown' }), res, { principal: { kind: 'owner' } });
assert.equal(res.statusCode, 400);
res = makeRes();
await handler(makeReq('POST', { kind: 'project', files, report: localProject }), res, { principal: { kind: 'owner' } });
assert.equal(res.statusCode, 200);
assert.equal(JSON.parse(res.body).report.aiMeta.mode, 'ai');
res = makeRes();
await handler(makeReq('PATCH'), res, { principal: { kind: 'owner' } });
assert.equal(res.statusCode, 405);

console.log('AI architecture OK: blueprint + deep dives + chunked lines + fallback + route');
