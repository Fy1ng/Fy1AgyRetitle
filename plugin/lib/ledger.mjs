import fs from 'node:fs';
import path from 'node:path';
import { appendJsonl, atomicWriteJson, readJsonFile, withFileLock } from './lock.mjs';

export function startUsageAttempt(dataDir, { purpose, conversationId, provider, model }) {
  const startedAt = Date.now();
  let finished = false;
  return {
    finish(status, usage = {}) {
      if (finished) return;
      finished = true;
      const now = new Date();
      const day = now.toISOString().slice(0, 10);
      const usagePath = path.join(dataDir, 'usage', `${day}.jsonl`);
      appendJsonl(usagePath, {
        time: now.toISOString(),
        purpose,
        conversation_id: conversationId,
        provider: String(provider || 'agy'),
        model: String(model || ''),
        status,
        duration_ms: Date.now() - startedAt,
        usage: usage || {},
      });
    },
  };
}

export function buildUsageReport(dataDir, days = 30) {
  const usageDir = path.join(dataDir, 'usage');
  if (!fs.existsSync(usageDir)) {
    return { days: [], totals: {}, by_model: {} };
  }
  const files = fs.readdirSync(usageDir)
    .filter(f => f.endsWith('.jsonl') && !f.endsWith('.previous.jsonl'))
    .sort()
    .slice(-Math.max(1, days));

  const totals = {
    attempts: 0,
    completed: 0,
    failed: 0,
    input_tokens: 0,
    cache_read_tokens: 0,
    output_tokens: 0,
    thinking_tokens: 0,
    total_tokens: 0,
    unknown_usage_attempts: 0,
  };
  const byModel = {};

  for (const file of files) {
    let lines;
    try {
      lines = fs.readFileSync(path.join(usageDir, file), 'utf8').split(/\r?\n/);
    } catch {
      continue;
    }
    for (const line of lines) {
      if (!line.trim()) continue;
      let item;
      try {
        item = JSON.parse(line);
      } catch {
        continue;
      }
      const key = `${item.provider || 'agy'}:${item.model || 'unknown'}`;
      if (!byModel[key]) {
        byModel[key] = {
          attempts: 0,
          completed: 0,
          failed: 0,
          input_tokens: 0,
          cache_read_tokens: 0,
          output_tokens: 0,
          thinking_tokens: 0,
          total_tokens: 0,
        };
      }
      const bucket = byModel[key];
      for (const target of [totals, bucket]) {
        target.attempts += 1;
        if (item.status === 'completed') target.completed += 1;
        else target.failed += 1;
      }
      const u = item.usage || {};
      const hasKnown = ['input_tokens', 'output_tokens', 'total_tokens'].some(k => Number.isInteger(u[k]));
      if (!hasKnown) {
        totals.unknown_usage_attempts += 1;
        continue;
      }
      for (const field of ['input_tokens', 'cache_read_tokens', 'output_tokens', 'thinking_tokens', 'total_tokens']) {
        const val = u[field];
        if (Number.isInteger(val) && val >= 0) {
          totals[field] += val;
          bucket[field] += val;
        }
      }
    }
  }

  return {
    days: files.map(f => f.replace(/\.jsonl$/, '')),
    totals,
    by_model: byModel,
  };
}

export function recordHistory(dataDir, entry) {
  const historyPath = path.join(dataDir, 'history.jsonl');
  appendJsonl(historyPath, {
    time: new Date().toISOString(),
    ...entry,
  }, { maxBytes: 2 * 1024 * 1024 });
}

export function readHistory(dataDir, { conversationId = null, batchId = null, limit = 50 } = {}) {
  const historyPath = path.join(dataDir, 'history.jsonl');
  if (!fs.existsSync(historyPath)) return [];
  const entries = [];
  for (const line of fs.readFileSync(historyPath, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const item = JSON.parse(line);
      if (conversationId && item.conversation_id !== conversationId) continue;
      if (batchId && item.batch_id !== batchId) continue;
      entries.push(item);
    } catch {}
  }
  return entries.slice(-limit);
}

export function readIconMap(dataDir) {
  const mapPath = path.join(dataDir, 'icon-map.json');
  try {
    return readJsonFile(mapPath, {});
  } catch {
    return {};
  }
}

export function updateIconMap(dataDir, conversationId, entry) {
  const mapPath = path.join(dataDir, 'icon-map.json');
  const current = readIconMap(dataDir);
  if (!entry) {
    delete current[conversationId];
  } else {
    current[conversationId] = {
      category: entry.category,
      iconId: entry.iconId,
      emoji: entry.emoji,
      color: entry.color,
      attention: entry.attention || 'none',
      updatedAt: Date.now(),
    };
  }
  atomicWriteJson(mapPath, current);
  return current;
}

export async function updateIconMapSafe(dataDir, conversationId, entry) {
  const lockPath = path.join(dataDir, 'locks', 'icon-map.lock');
  const res = await withFileLock(lockPath, async () => updateIconMap(dataDir, conversationId, entry), { waitMs: 8000 });
  if (res.acquired) return res.value;
  return updateIconMap(dataDir, conversationId, entry);
}

export function recordAudit(dataDir, conversationId, result) {
  const logPath = path.join(dataDir, 'logs', `${conversationId}.jsonl`);
  appendJsonl(logPath, { time: Math.floor(Date.now() / 1000), ...result }, { maxBytes: 256 * 1024 });
}

export function readRecentAudit(dataDir, limit = 5) {
  const logsDir = path.join(dataDir, 'logs');
  if (!fs.existsSync(logsDir)) return [];
  const files = fs.readdirSync(logsDir)
    .filter(f => f.endsWith('.jsonl') && !f.endsWith('.previous.jsonl'))
    .map(f => {
      const full = path.join(logsDir, f);
      return { name: f, full, mtime: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, limit);

  const recent = [];
  for (const f of files) {
    try {
      const lines = fs.readFileSync(f.full, 'utf8').split(/\r?\n/).filter(l => l.trim());
      if (lines.length) {
        recent.push({ conversation_id: f.name.replace(/\.jsonl$/, ''), ...JSON.parse(lines[lines.length - 1]) });
      }
    } catch {}
  }
  return recent;
}
