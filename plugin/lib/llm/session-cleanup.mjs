import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const SAFE_SESSION_ID_RE = /^[0-9a-f-]{8,64}$/i;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const PLUGIN_PROMPT_FINGERPRINTS = [
  'Fy1 AGY Retitle',
  '会话标题编辑器',
];
export const DEFAULT_RETRY_DELAYS_MS = [80, 120, 150];

const CONVERSATION_FILE_RE = /^([0-9a-f-]{8,64})\.db(?:-(?:wal|shm))?$/i;
const CONVERSATION_DB_RE = /^([0-9a-f-]{8,64})\.db$/i;
const ANNOTATION_FILE_RE = /^([0-9a-f-]{8,64})\.pbtxt$/i;
const RETRYABLE_FS_CODES = new Set(['EBUSY', 'EPERM', 'ENOTEMPTY']);

function defaultSleep(ms) {
  return new Promise(resolve => {
    setTimeout(resolve, ms);
  });
}

export function isValidSessionId(sessionId) {
  return typeof sessionId === 'string' && SAFE_SESSION_ID_RE.test(sessionId);
}

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

function isInsideDir(parentDir, targetPath) {
  const rel = path.relative(parentDir, targetPath);
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel);
}

export async function removePathWithRetry(
  targetPath,
  {
    recursive = false,
    retryDelaysMs = DEFAULT_RETRY_DELAYS_MS,
    fsOps = fs,
    sleepFn = defaultSleep,
  } = {},
) {
  const delays = Array.isArray(retryDelaysMs) ? retryDelaysMs : DEFAULT_RETRY_DELAYS_MS;
  let attempts = 0;

  while (true) {
    attempts++;
    try {
      const checkExists = typeof fsOps.lstatSync === 'function'
        ? () => {
            try {
              fsOps.lstatSync(targetPath);
              return true;
            } catch (e) {
              if (e?.code === 'ENOENT') return false;
              return true;
            }
          }
        : (typeof fsOps.existsSync === 'function' ? () => fsOps.existsSync(targetPath) : () => true);

      if (!checkExists()) {
        return { ok: true, existed: false, attempts, errorCode: null };
      }
      if (recursive) {
        await Promise.resolve(fsOps.rmSync(targetPath, { recursive: true, force: true }));
      } else {
        await Promise.resolve(fsOps.unlinkSync(targetPath));
      }
      return { ok: true, existed: true, attempts, errorCode: null };
    } catch (err) {
      const code = err?.code || '';
      if (code === 'ENOENT') {
        return { ok: true, existed: false, attempts, errorCode: null };
      }
      if (RETRYABLE_FS_CODES.has(code) && attempts <= delays.length) {
        const delayMs = delays[attempts - 1];
        if (delayMs > 0) {
          await sleepFn(delayMs);
        }
        continue;
      }
      return { ok: false, existed: true, attempts, errorCode: code || 'ERR_UNKNOWN' };
    }
  }
}

export async function cleanupSessionArtifacts(
  cliDataDir,
  sessionId,
  {
    retryDelaysMs = DEFAULT_RETRY_DELAYS_MS,
    fsOps = fs,
    sleepFn = defaultSleep,
  } = {},
) {
  if (!isValidSessionId(sessionId)) {
    return { skipped: true, reason: 'invalid_session_id', removed: [], failed: [] };
  }
  if (typeof cliDataDir !== 'string' || !cliDataDir.trim()) {
    return { skipped: true, reason: 'invalid_cli_dir', removed: [], failed: [] };
  }

  const root = path.resolve(cliDataDir);
  const convDir = path.join(root, 'conversations');
  const brainDir = path.join(root, 'brain');
  const annDir = path.join(root, 'annotations');

  const targets = [
    { parent: convDir, target: path.join(convDir, `${sessionId}.db`), recursive: false },
    { parent: convDir, target: path.join(convDir, `${sessionId}.db-wal`), recursive: false },
    { parent: convDir, target: path.join(convDir, `${sessionId}.db-shm`), recursive: false },
    { parent: brainDir, target: path.join(brainDir, sessionId), recursive: true },
    { parent: annDir, target: path.join(annDir, `${sessionId}.pbtxt`), recursive: false },
  ];

  const removed = [];
  const failed = [];

  for (const item of targets) {
    if (!isInsideDir(item.parent, item.target)) {
      failed.push({ path: item.target, errorCode: 'PATH_TRAVERSAL_BLOCKED', attempts: 0 });
      continue;
    }
    const res = await removePathWithRetry(item.target, {
      recursive: item.recursive,
      retryDelaysMs,
      fsOps,
      sleepFn,
    });
    if (res.ok) {
      if (res.existed) removed.push(item.target);
    } else {
      failed.push({ path: item.target, errorCode: res.errorCode, attempts: res.attempts });
    }
  }

  return { skipped: false, sessionId, removed, failed };
}

export async function sweepCliSessionArtifacts(
  cliDataDir,
  {
    excludeSessionIds = null,
    retryDelaysMs = DEFAULT_RETRY_DELAYS_MS,
    fsOps = fs,
    sleepFn = defaultSleep,
  } = {},
) {
  const removed = [];
  const failed = [];
  if (typeof cliDataDir !== 'string' || !cliDataDir.trim()) {
    return { removed, failed };
  }

  const root = path.resolve(cliDataDir);
  try {
    if (!fsOps.existsSync(root) || !fsOps.statSync(root).isDirectory()) {
      return { removed, failed };
    }
  } catch {
    return { removed, failed };
  }

  const excluded = new Set();
  if (excludeSessionIds) {
    for (const id of excludeSessionIds) {
      if (typeof id === 'string') excluded.add(id.toLowerCase());
    }
  }

  const buckets = [
    { dir: path.join(root, 'conversations'), pattern: CONVERSATION_FILE_RE, recursive: false },
    { dir: path.join(root, 'brain'), pattern: SAFE_SESSION_ID_RE, recursive: true },
    { dir: path.join(root, 'annotations'), pattern: ANNOTATION_FILE_RE, recursive: false },
  ];

  for (const bucket of buckets) {
    let entries;
    try {
      if (!fsOps.existsSync(bucket.dir) || !fsOps.statSync(bucket.dir).isDirectory()) continue;
      entries = fsOps.readdirSync(bucket.dir);
    } catch {
      continue;
    }

    for (const name of entries) {
      const m = bucket.pattern.exec(name);
      if (!m) continue;
      const sid = (m[1] || name).toLowerCase();
      if (excluded.has(sid)) continue;

      const target = path.join(bucket.dir, name);
      if (!isInsideDir(bucket.dir, target)) continue;

      const res = await removePathWithRetry(target, {
        recursive: bucket.recursive,
        retryDelaysMs,
        fsOps,
        sleepFn,
      });
      if (res.ok) {
        if (res.existed) removed.push(target);
      } else {
        failed.push({ path: target, errorCode: res.errorCode, attempts: res.attempts });
      }
    }
  }

  return { removed, failed };
}

export function extractEnvelopeSessionId(envelope) {
  if (!envelope || typeof envelope !== 'object') return null;
  const containers = [envelope, envelope.metadata, envelope.session, envelope.result].filter(
    obj => obj && typeof obj === 'object',
  );
  const keys = ['session_id', 'sessionId', 'conversation_id', 'conversationId', 'trajectory_id', 'trajectoryId'];
  for (const container of containers) {
    for (const key of keys) {
      const val = container[key];
      if (isValidUuid(val)) {
        return val.trim();
      }
    }
  }
  return null;
}

export function snapshotConversationDbIds(cliDataDir, fsOps = fs) {
  const ids = new Set();
  if (typeof cliDataDir !== 'string' || !cliDataDir.trim()) return ids;
  const convDir = path.join(path.resolve(cliDataDir), 'conversations');
  let entries;
  try {
    if (!fsOps.existsSync(convDir) || !fsOps.statSync(convDir).isDirectory()) return ids;
    entries = fsOps.readdirSync(convDir);
  } catch {
    return ids;
  }
  for (const name of entries) {
    const m = CONVERSATION_DB_RE.exec(name);
    if (m) ids.add(m[1].toLowerCase());
  }
  return ids;
}

export function inspectFirstStepText(dbPath) {
  let db = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    try { db.exec('PRAGMA busy_timeout = 300'); } catch {}
    let row = null;
    try {
      row = db.prepare('SELECT * FROM steps ORDER BY idx ASC LIMIT 1').get();
    } catch {
      row = db.prepare('SELECT * FROM steps LIMIT 1').get();
    }
    if (!row || typeof row !== 'object') return '';
    const chunks = [];
    for (const value of Object.values(row)) {
      if (value instanceof Uint8Array) {
        chunks.push(Buffer.from(value).toString('utf8'));
      } else if (typeof value === 'string') {
        chunks.push(value);
      }
    }
    return chunks.join('\n');
  } catch {
    return '';
  } finally {
    try { db?.close(); } catch {}
  }
}

export function dbMatchesPluginFingerprint(dbPath, { fingerprints = PLUGIN_PROMPT_FINGERPRINTS } = {}) {
  const text = inspectFirstStepText(dbPath);
  if (!text) return { matched: false, text: '' };
  const matched = fingerprints.some(fp => fp && text.includes(fp));
  return { matched, text };
}

export function findNewlyCreatedPluginSessionId({
  cliDataDir,
  beforeDbIds = new Set(),
  fingerprints = PLUGIN_PROMPT_FINGERPRINTS,
  payloadHintTokens = [],
  fsOps = fs,
} = {}) {
  if (typeof cliDataDir !== 'string' || !cliDataDir.trim()) return null;
  const convDir = path.join(path.resolve(cliDataDir), 'conversations');
  let entries;
  try {
    if (!fsOps.existsSync(convDir) || !fsOps.statSync(convDir).isDirectory()) return null;
    entries = fsOps.readdirSync(convDir);
  } catch {
    return null;
  }

  const candidates = [];
  for (const name of entries) {
    const m = CONVERSATION_DB_RE.exec(name);
    if (!m) continue;
    const rawId = m[1];
    if (beforeDbIds.has(rawId.toLowerCase())) continue;
    const dbPath = path.join(convDir, name);
    let mtimeMs = 0;
    try {
      mtimeMs = fsOps.statSync(dbPath).mtimeMs || 0;
    } catch {
      continue;
    }
    candidates.push({ id: rawId, dbPath, mtimeMs });
  }

  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);

  const hints = payloadHintTokens.filter(t => typeof t === 'string' && t.trim().length >= 4);
  const matched = [];
  for (const cand of candidates) {
    const check = dbMatchesPluginFingerprint(cand.dbPath, { fingerprints });
    if (!check.matched) continue;
    let hintScore = 0;
    for (const token of hints) {
      if (check.text.includes(token)) hintScore++;
    }
    matched.push({ id: cand.id, mtimeMs: cand.mtimeMs, hintScore });
  }

  if (matched.length === 0) return null;
  if (matched.length === 1) return matched[0].id;
  matched.sort((a, b) => (b.hintScore - a.hintScore) || (b.mtimeMs - a.mtimeMs));
  return matched[0].id;
}
