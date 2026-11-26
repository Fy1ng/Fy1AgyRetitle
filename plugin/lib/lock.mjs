import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function sleepSync(ms) {
  if (ms <= 0) return;
  const buf = new SharedArrayBuffer(4);
  const arr = new Int32Array(buf);
  Atomics.wait(arr, 0, 0, ms);
}

export function renameWithRetrySync(src, dst, retries = 8) {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      fs.renameSync(src, dst);
      return;
    } catch (err) {
      const code = err?.code;
      const retryable = process.platform === 'win32' && (code === 'EPERM' || code === 'EACCES' || code === 'EBUSY');
      if (!retryable || attempt === retries - 1) throw err;
      sleepSync(40 * (attempt + 1));
    }
  }
}

export function atomicWriteText(targetPath, content) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpName = `.${path.basename(targetPath)}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const tmpPath = path.join(dir, tmpName);
  try {
    const fd = fs.openSync(tmpPath, 'w', 0o600);
    try {
      fs.writeFileSync(fd, content, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    renameWithRetrySync(tmpPath, targetPath);
  } finally {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
  }
}

export function atomicWriteJson(targetPath, value) {
  atomicWriteText(targetPath, `${JSON.stringify(value, null, 2)}\n`);
}

export function readJsonFile(filePath, fallback = {}) {
  if (!fs.existsSync(filePath)) return fallback;
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw) return fallback;
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Expected JSON object in ${filePath}`);
  }
  return parsed;
}

export function appendJsonl(filePath, entry, { maxBytes = 512 * 1024 } = {}) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  try {
    if (fs.existsSync(filePath) && fs.statSync(filePath).size > maxBytes) {
      const prev = filePath.replace(/\.jsonl$/i, '.previous.jsonl');
      renameWithRetrySync(filePath, prev);
    }
  } catch {}
  fs.appendFileSync(filePath, `${JSON.stringify(entry)}\n`, 'utf8');
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function tryReclaimStaleLock(lockPath, staleMs) {
  try {
    const stat = fs.statSync(lockPath);
    const raw = fs.readFileSync(lockPath, 'utf8').trim();
    let ownerPid = 0;
    try {
      ownerPid = Number(JSON.parse(raw)?.pid || 0);
    } catch {}
    const ageMs = Date.now() - stat.mtimeMs;
    const dead = ownerPid > 0 ? !isPidAlive(ownerPid) : ageMs > staleMs;
    if (dead || ageMs > staleMs) {
      fs.unlinkSync(lockPath);
      return true;
    }
  } catch {}
  return false;
}

/**
 * Cross-platform exclusive file lock using O_CREAT | O_EXCL (`wx`) with PID liveness stale recovery.
 */
export async function withFileLock(lockPath, fn, { waitMs = 0, staleMs = 180_000 } = {}) {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  const deadline = Date.now() + waitMs;
  let acquired = false;
  const payload = JSON.stringify({ pid: process.pid, ts: Date.now() });

  while (true) {
    try {
      const fd = fs.openSync(lockPath, 'wx', 0o600);
      try {
        fs.writeFileSync(fd, payload, 'utf8');
      } finally {
        fs.closeSync(fd);
      }
      acquired = true;
      break;
    } catch (err) {
      if (err?.code !== 'EEXIST') throw err;
      if (tryReclaimStaleLock(lockPath, staleMs)) continue;
      if (Date.now() >= deadline) {
        return { acquired: false, value: null };
      }
      await sleep(Math.min(150, Math.max(20, deadline - Date.now())));
    }
  }

  try {
    const value = await fn();
    return { acquired: true, value };
  } finally {
    if (acquired) {
      try {
        const cur = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
        if (cur?.pid === process.pid) fs.unlinkSync(lockPath);
      } catch {
        try { fs.unlinkSync(lockPath); } catch {}
      }
    }
  }
}

export async function withWorkerSlot(poolDir, limit, waitMs, fn) {
  const deadline = Date.now() + waitMs;
  while (true) {
    for (let i = 0; i < limit; i++) {
      const slotPath = path.join(poolDir, `slot-${i}.lock`);
      const attempt = await withFileLock(slotPath, fn, { waitMs: 0 });
      if (attempt.acquired) return attempt;
    }
    if (Date.now() >= deadline) return { acquired: false, value: null };
    await sleep(Math.min(150, Math.max(25, deadline - Date.now())));
  }
}
