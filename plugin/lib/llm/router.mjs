import fs from 'node:fs';
import path from 'node:path';
import { startUsageAttempt } from '../ledger.mjs';
import { pluginRootDir } from '../paths.mjs';
import { callAgyCli } from './agy-cli.mjs';
import { callCodexCli } from './codex-cli.mjs';
import { callOpenAiCompatible } from './openai.mjs';

const TRIVIAL_SET = new Set([
  '', '你好', '您好', 'hi', 'hello', '嗨', '谢谢', '好的', '好', 'ok', 'okay', '收到', '继续', '嗯', '行',
]);

export function isTrivialContext(context) {
  if (Array.isArray(context?.artifact_hints) && context.artifact_hints.length > 0) {
    return false;
  }
  const userTexts = [
    context?.original_goal || '',
    ...(context?.recent_turns || []).flatMap(t => (t.messages || []).filter(m => m.role === 'user').map(m => m.text || '')),
  ];
  return userTexts.every(text => TRIVIAL_SET.has(String(text).replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase()));
}

function activeModelName(config) {
  if (config.provider === 'openai') return config.openai?.model || 'gpt-4o-mini';
  if (config.provider === 'codex') return config.codex?.model || 'gpt-5.3-codex-spark';
  return config.agy?.model || 'gemini-4-hydrogen-low';
}

function mergeUsage(a = {}, b = {}) {
  const out = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const va = Number.isInteger(a[key]) ? a[key] : 0;
    const vb = Number.isInteger(b[key]) ? b[key] : 0;
    if (Number.isInteger(a[key]) || Number.isInteger(b[key])) out[key] = va + vb;
  }
  return out;
}

async function callAgyWithFallback({ dataDir, config, instructions, payload, timeoutMs, acpClient = null }) {
  const transport = config.agy?.transport || 'auto';
  if (acpClient && transport !== 'print') {
    try {
      return await acpClient.call({ config, instructions, payload, timeoutMs });
    } catch (err) {
      if (transport === 'acp') throw err;
      // Graceful fallback to `agy -p` on any older CLI or transient ACP failure
    }
  }
  return callAgyCli({ dataDir, config, instructions, payload, timeoutMs });
}

export async function generateCandidate({
  dataDir,
  conversationId,
  config,
  context,
  registry,
  pluginRoot = pluginRootDir(),
  beforeModel = null,
  acpClient = null,
}) {
  if (isTrivialContext(context)) {
    return {
      candidate: {
        action: 'keep',
        category: 'chat',
        icon: '',
        title: context.current_title || '',
        reason: '只有问候或简单确认，缺少命名依据',
      },
      usage: {},
    };
  }

  const instructions = fs.readFileSync(path.join(pluginRoot, 'prompts', 'naming.md'), 'utf8');
  const enrichedPayload = {
    ...context,
    available_categories: registry.categoryIds,
    available_tech_icons: registry.techIds,
  };

  const deadline = Date.now() + (config.timeoutSeconds || 45) * 1000;

  async function invokeOnce(payload) {
    if (beforeModel) await beforeModel();
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 1000) throw new Error('Naming time budget exhausted before model call');

    const model = activeModelName(config);
    const attempt = startUsageAttempt(dataDir, {
      purpose: 'naming',
      conversationId,
      provider: config.provider,
      model,
    });
    let status = 'error';
    let usage = {};
    try {
      let resp;
      if (config.provider === 'openai') {
        resp = await callOpenAiCompatible({ config, instructions, payload, timeoutMs: remainingMs });
      } else if (config.provider === 'codex') {
        resp = await callCodexCli({ dataDir, config, instructions, payload, timeoutMs: remainingMs });
      } else {
        resp = await callAgyWithFallback({ dataDir, config, instructions, payload, timeoutMs: remainingMs, acpClient });
      }
      usage = resp.usage || {};
      status = 'completed';
      return { candidate: resp.result, usage };
    } catch (err) {
      status = /timeout|timed out|abort/i.test(String(err?.message)) ? 'timeout' : 'error';
      throw err;
    } finally {
      attempt.finish(status, usage);
    }
  }

  let { candidate, usage } = await invokeOnce(enrichedPayload);

  // Retry once if legacy title (missing ｜) was mistakenly kept
  const current = String(context.current_title || '');
  const isLegacy = current.split('｜').length !== 2;
  const remaining = deadline - Date.now();
  if (candidate?.action === 'keep' && isLegacy && remaining > 8000) {
    const retry = await invokeOnce({
      ...enrichedPayload,
      naming_feedback:
        'The current title does not follow "<Object>｜<Goal>". If the transcript shows a concrete object and goal, migrate it cleanly while preserving the main line; only keep if evidence is genuinely insufficient.',
    });
    candidate = retry.candidate;
    usage = mergeUsage(usage, retry.usage);
  }

  return { candidate, usage };
}

export async function generateAttentionAssessment({
  dataDir,
  conversationId,
  config,
  payload,
  pluginRoot = pluginRootDir(),
  beforeModel = null,
  acpClient = null,
}) {
  const instructions = fs.readFileSync(path.join(pluginRoot, 'prompts', 'attention.md'), 'utf8');
  const enriched = {
    strictness: config.attention?.strictness || 'strict',
    ...payload,
  };
  const timeoutMs = (config.timeoutSeconds || 45) * 1000;
  if (beforeModel) await beforeModel();

  const model = activeModelName(config);
  const attempt = startUsageAttempt(dataDir, {
    purpose: 'attention',
    conversationId,
    provider: config.provider,
    model,
  });
  let status = 'error';
  let usage = {};
  try {
    let resp;
    if (config.provider === 'openai') {
      resp = await callOpenAiCompatible({ config, instructions, payload: enriched, timeoutMs });
    } else if (config.provider === 'codex') {
      resp = await callCodexCli({ dataDir, config, instructions, payload: enriched, timeoutMs });
    } else {
      resp = await callAgyWithFallback({ dataDir, config, instructions, payload: enriched, timeoutMs, acpClient });
    }
    usage = resp.usage || {};
    status = 'completed';
    return { assessment: resp.result || {}, usage };
  } catch (err) {
    status = /timeout|timed out|abort/i.test(String(err?.message)) ? 'timeout' : 'error';
    throw err;
  } finally {
    attempt.finish(status, usage);
  }
}
