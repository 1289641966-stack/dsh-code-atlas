import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {after} from 'node:test'
const isolated=mkdtempSync(join(tmpdir(),'atlas-model-'))
process.env.DSH_HOME=isolated
after(()=>rmSync(isolated,{recursive:true,force:true}))
// Live model catalogue and per-request model override tests. No network or credentials.
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { analyzeSnippet } from '../src/analyzer.mjs';
import { AiError, createAiHandler, getAiStatus, interpretSnippetWithAi, __aiTest } from '../lib/ai.js';

function makeModelContext({ defaultProvider = 'alpha', defaultModel = 'alpha-chat', listedAlpha } = {}) {
  const calls = [];
  const alphaModels = listedAlpha || [
    { provider: 'alpha', id: 'alpha-chat', name: 'Alpha Chat', description: 'Fast default', inputModalities: ['text'], badge: { text: { zh: '推荐', en: 'Recommended' }, tone: 'info' } },
    { provider: 'alpha', id: 'alpha-pro', name: 'Alpha Pro', description: 'Deep reading', inputModalities: ['text', 'image'] },
    { provider: 'alpha', id: 'alpha-vision', name: 'Vision only', inputModalities: ['image'] },
  ];
  const llm = {
    listProviders() { return [{ id: 'alpha', name: 'Alpha Lab' }, { id: 'beta', name: 'Beta Lab' }]; },
    async listModels(provider) {
      if (provider === 'alpha') return alphaModels;
      throw new Error('beta catalog offline');
    },
    async isModelInCatalog(provider, model) {
      return provider === 'alpha' && alphaModels.some(item => item.id === model);
    },
    async resolveModelInfo(provider, model) {
      return { provider, model, reasoning: { efforts: [{ id: 'high', name: 'High' }, { id: 'medium', name: 'Medium' }] } };
    },
    async *stream(options) {
      calls.push({ ...options });
      const n = Number((options.messages[0].content[0].text.match(/^1 \| const x = (\d+);$/m) || [])[1] || 1);
      const text = JSON.stringify({
        title: '一行常量', headline: 'AI 总览：声明一个常量。', paragraphs: ['AI 介绍：只用一行声明常量。'], keyPoints: ['声明并赋值'],
        lines: [{ n: 1, explanation: `AI 第 1 行：声明值为 ${n} 的常量。` }],
      });
      yield { type: 'block-start', index: 0, blockType: 'text' };
      yield { type: 'text-delta', index: 0, text };
      yield { type: 'usage', usage: { inputTokens: 12, outputTokens: 7 } };
      yield { type: 'finish', reason: { kind: 'stop' } };
    },
  };
  const ctx = {
    get(name) {
      if (name === 'llm') return llm;
      if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: defaultProvider, model: defaultModel, reasoningEffort: 'max' }) };
      return undefined;
    },
  };
  return { ctx, llm, calls };
}

// Catalogue: provider names, text-only filtering, localized badges, partial provider failure.
{
  const { ctx, llm } = makeModelContext();
  const catalog = await __aiTest.readModelCatalog(llm);
  assert.deepEqual(catalog.providers.map(p => p.id), ['alpha', 'beta']);
  assert.equal(catalog.providers.find(p => p.id === 'beta').name, 'Beta Lab');
  assert.deepEqual(catalog.models.map(m => `${m.provider}/${m.model}`), ['alpha/alpha-chat', 'alpha/alpha-pro']);
  assert.equal(catalog.models[0].providerName, 'Alpha Lab');
  assert.equal(catalog.models[0].badge, '推荐');
  assert.equal(catalog.models[1].name, 'Alpha Pro');

  const status = await getAiStatus(ctx);
  assert.equal(status.available, true);
  assert.equal(status.provider, 'alpha');
  assert.equal(status.model, 'alpha-chat');
  assert.deepEqual(status.models.map(m => `${m.provider}/${m.model}`), ['alpha/alpha-chat', 'alpha/alpha-pro']);
  assert.deepEqual(status.models.map(m => Boolean(m.default)), [true, false]);
}

// A default already selected in DSH stays usable when the adapter cannot list models.
{
  const { ctx } = makeModelContext({ defaultProvider: 'manual', defaultModel: 'manual-1', listedAlpha: [] });
  const status = await getAiStatus(ctx);
  assert.equal(status.available, true);
  assert.equal(status.models.length, 1);
  assert.deepEqual({ ...status.models[0] }, { provider: 'manual', providerName: 'manual', model: 'manual-1', name: 'manual-1', description: '', badge: '', default: true });
}
assert.deepEqual({ ...(await getAiStatus({ get: () => undefined })) }, { available: false, provider: null, model: null, reason: '当前 DSH 没有可用的模型服务。', models: [] });
assert.deepEqual({ ...(await getAiStatus({ get: name => name === 'llm' ? { stream() {} } : undefined })) }, { available: false, provider: null, model: null, reason: 'DSH 还没有配置默认模型。', models: [] });

// Request overrides are accepted only as one explicit, trimmed and bounded pair.
const requested = __aiTest.requestedModelSelection;
assert.equal(requested({ kind: 'snippet', report: {} }), null);
assert.deepEqual({ ...requested({ provider: ' alpha ', model: ' alpha-pro ' }) }, { provider: 'alpha', model: 'alpha-pro' });
for (const bad of [
  { provider: 'alpha' }, { provider: 'alpha', model: undefined }, { model: 'alpha-pro' }, { provider: null, model: 'alpha-pro' },
  { provider: 'alpha', model: 42 }, { provider: '', model: 'alpha-pro' }, { provider: 'alpha', model: '   ' },
  { provider: 'p'.repeat(241), model: 'm' }, { provider: 'p', model: 'm'.repeat(401) },
]) {
  assert.throws(() => requested(bad), error => error instanceof AiError && error.code === 'AI_MODEL_INVALID' && error.status === 400);
}

const local = analyzeSnippet('const x = 7;', 'javascript');
const baseBody = { kind: 'snippet', code: 'const x = 7;', language: 'javascript', report: local };

// An explicit listed non-default model reaches llm.stream and is recorded in the AI report.
{
  const { ctx, calls } = makeModelContext();
  const status = await getAiStatus(ctx);
  assert.equal(status.available, true);
  const result = await interpretSnippetWithAi(ctx, { ...baseBody, provider: 'alpha', model: 'alpha-pro' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].provider, 'alpha');
  assert.equal(calls[0].model, 'alpha-pro');
  assert.equal(calls[0].reasoningEffort, 'medium');
  assert.equal(result.model.provider, 'alpha');
  assert.equal(result.model.model, 'alpha-pro');
  assert.equal(result.report.aiMeta.provider, 'alpha');
  assert.equal(result.report.aiMeta.model, 'alpha-pro');
  assert.equal(result.report.lines[0].explanationSource, 'ai');
  assert.equal(result.report.lines[0].explanation, 'AI 第 1 行：声明值为 7 的常量。');
}

// Choosing the current host default through the UI still works without a catalog lookup rejection.
{
  const { ctx, calls } = makeModelContext();
  ctx.get('llm').isModelInCatalog = async () => false;
  const result = await interpretSnippetWithAi(ctx, { ...baseBody, provider: 'alpha', model: 'alpha-chat' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].model, 'alpha-chat');
  assert.equal(result.report.aiMeta.model, 'alpha-chat');
}

// An unlisted override is rejected before any provider call; a catalogue error is also a clear 409.
for (const catalogFailure of [false, true]) {
  const { ctx, calls } = makeModelContext();
  ctx.get('llm').isModelInCatalog = async () => { if (catalogFailure) throw new Error('catalog offline'); return false; };
  await assert.rejects(
    () => interpretSnippetWithAi(ctx, { ...baseBody, provider: 'alpha', model: 'ghost-model' }),
    error => error instanceof AiError && error.code === 'AI_MODEL_UNAVAILABLE' && error.status === 409 && /所选模型当前不可用/.test(error.message),
  );
  assert.equal(calls.length, 0, 'invalid override never reaches llm.stream');
}

// Malformed model fields reject as 400 before streaming.
{
  const { ctx, calls } = makeModelContext();
  await assert.rejects(
    () => interpretSnippetWithAi(ctx, { ...baseBody, provider: 'alpha', model: 99 }),
    error => error instanceof AiError && error.code === 'AI_MODEL_INVALID' && error.status === 400,
  );
  assert.equal(calls.length, 0);
}

// HTTP route: GET advertises the catalogue; POST honours the override and reports structured errors.
function makeReq(method, body) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  req.method = method;
  req.headers = { 'content-type': 'application/json' };
  return req;
}
function makeRes() {
  return {
    statusCode: 0, body: '', writableEnded: false,
    writeHead(status) { this.statusCode = status; }, end(chunk) { if (chunk) this.body += String(chunk); this.writableEnded = true; },
  };
}
{
  const { ctx, calls } = makeModelContext();
  const handler = createAiHandler(ctx, { warn() {} });
  let res = makeRes();
  await handler(makeReq('GET'), res, { principal: { kind: 'owner' } });
  assert.equal(res.statusCode, 200);
  const status = JSON.parse(res.body);
  assert.equal(status.available, true);
  assert.deepEqual(status.models.map(m => m.model), ['alpha-chat', 'alpha-pro']);
  assert.equal(status.models[0].default, true);

  res = makeRes();
  await handler(makeReq('POST', { ...baseBody, provider: 'alpha', model: 'alpha-pro' }), res, { principal: { kind: 'owner' } });
  assert.equal(res.statusCode, 200);
  assert.equal(JSON.parse(res.body).model.model, 'alpha-pro');
  assert.equal(calls[0].model, 'alpha-pro');

  res = makeRes();
  await handler(makeReq('POST', { ...baseBody, provider: 'alpha', model: 'ghost-model' }), res, { principal: { kind: 'owner' } });
  assert.equal(res.statusCode, 409);
  assert.equal(JSON.parse(res.body).error.code, 'AI_MODEL_UNAVAILABLE');

  res = makeRes();
  await handler(makeReq('POST', { ...baseBody, provider: 99, model: 'alpha-pro' }), res, { principal: { kind: 'owner' } });
  assert.equal(res.statusCode, 400);
  assert.equal(JSON.parse(res.body).error.code, 'AI_MODEL_INVALID');
  assert.equal(calls.length, 1, 'rejected requests made no model calls');
}

console.log('model selection OK: live catalogue, default fallback, listed override, invalid model 409/400, no stray calls');
