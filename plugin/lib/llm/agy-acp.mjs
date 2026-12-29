import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { buildCliPrompt, findAgyBinary, isolatedWorkerEnv } from './agy-cli.mjs';
import { extractJsonObject } from './openai.mjs';
import {
  cleanupSessionArtifacts,
  DEFAULT_RETRY_DELAYS_MS,
  sweepCliSessionArtifacts,
} from './session-cleanup.mjs';

export function normalizeAcpUsage(raw = {}) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  const pairs = [
    ['inputTokens', 'input_tokens'],
    ['outputTokens', 'output_tokens'],
    ['cachedReadTokens', 'cache_read_tokens'],
    ['thoughtTokens', 'thinking_tokens'],
    ['totalTokens', 'total_tokens'],
  ];
  for (const [src, dst] of pairs) {
    if (Number.isInteger(raw[src]) && raw[src] >= 0) {
      out[dst] = raw[src];
    }
  }
  return out;
}

/**
 * Persistent warm `agy acp` stdio JSON-RPC client.
 * Eliminates ~6s per-call process + CLI Language Server cold boot while keeping
 * every naming/attention request isolated in its own fresh `session/new` -> `session/close`.
 */
export class AgyAcpClient {
  constructor({
    dataDir,
    binary = null,
    spawnFn = spawn,
    maxSessionsBeforeRecycle = 200,
    cleanupRetryDelaysMs = DEFAULT_RETRY_DELAYS_MS,
    cleanupFsOps = fs,
    sleepFn = undefined,
    closeWaitMs = 2000,
  } = {}) {
    this.dataDir = dataDir;
    this.explicitBinary = binary;
    this.spawnFn = spawnFn;
    this.maxSessionsBeforeRecycle = maxSessionsBeforeRecycle;
    this.cleanupRetryDelaysMs = cleanupRetryDelaysMs;
    this.cleanupFsOps = cleanupFsOps;
    this.sleepFn = sleepFn;
    this.closeWaitMs = closeWaitMs;

    this.child = null;
    this.resolvedBinary = null;
    this.ready = false;
    this.startPromise = null;
    this.seq = 0;
    this.pending = new Map();       // rpcId -> { resolve, reject, timer }
    this.textBySession = new Map(); // sessionId -> accumulated assistant chunks
    this.activeSessionIds = new Set();
    this._hasStarted = false;
    this.stdoutBuf = '';
    this.stderrTail = '';
    this.inFlight = 0;
    this.sessionsHandled = 0;
    this.lastError = '';
  }

  _requireDataDir() {
    if (typeof this.dataDir !== 'string' || !this.dataDir.trim()) {
      throw new Error('AgyAcpClient requires a non-empty dataDir');
    }
    return this.dataDir;
  }

  get workerCwd() {
    const dir = path.resolve(this._requireDataDir(), 'worker-cwd');
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  get acpGeminiDir() {
    const dir = path.resolve(this._requireDataDir(), 'acp-gemini-dir');
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  _acpCliDataDirIfConfigured() {
    if (typeof this.dataDir !== 'string' || !this.dataDir.trim()) return null;
    return path.join(path.resolve(this.dataDir, 'acp-gemini-dir'), 'antigravity-cli');
  }

  async cleanupSessionFiles(sessionId) {
    const cliDir = this._acpCliDataDirIfConfigured();
    if (!cliDir) return { skipped: true, reason: 'invalid_cli_dir', removed: [], failed: [] };
    return cleanupSessionArtifacts(cliDir, sessionId, {
      retryDelaysMs: this.cleanupRetryDelaysMs,
      fsOps: this.cleanupFsOps,
      sleepFn: this.sleepFn,
    });
  }

  async sweepStaleSessions() {
    const cliDir = this._acpCliDataDirIfConfigured();
    if (!cliDir) return { removed: [], failed: [] };
    return sweepCliSessionArtifacts(cliDir, {
      excludeSessionIds: this.activeSessionIds,
      retryDelaysMs: this.cleanupRetryDelaysMs,
      fsOps: this.cleanupFsOps,
      sleepFn: this.sleepFn,
    });
  }

  isReady() {
    return Boolean(this.child && !this.child.killed && this.child.exitCode === null && this.ready);
  }

  health() {
    const running = Boolean(this.child && !this.child.killed && this.child.exitCode === null);
    return {
      running,
      ready: this.isReady(),
      pid: running ? this.child.pid : null,
      sessionsHandled: this.sessionsHandled,
      inFlight: this.inFlight,
      ...(this.lastError ? { lastError: this.lastError } : {}),
    };
  }

  _failPending(err) {
    for (const item of this.pending.values()) {
      clearTimeout(item.timer);
      item.reject(err);
    }
    this.pending.clear();
  }

  _handleLine(line) {
    if (!line.trim()) return;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }

    // Response to one of our outgoing JSON-RPC requests
    if (msg.id != null && !msg.method && this.pending.has(msg.id)) {
      const item = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      clearTimeout(item.timer);
      if (msg.error) {
        const detail = typeof msg.error === 'object' ? (msg.error.message || JSON.stringify(msg.error)) : String(msg.error);
        item.reject(new Error(`ACP RPC error: ${detail}`));
      } else {
        item.resolve(msg.result);
      }
      return;
    }

    // Server -> Client request (e.g. unexpected tool permission prompt): deny/cancel immediately so naming never executes tools or hangs
    if (msg.id != null && msg.method) {
      try {
        this.child?.stdin?.write(JSON.stringify({
          jsonrpc: '2.0',
          id: msg.id,
          result: { outcome: { outcome: 'cancelled' } },
        }) + '\n');
      } catch {}
      return;
    }

    // Notification: collect assistant text chunks keyed by sessionId
    if (msg.method === 'session/update') {
      const sid = msg.params?.sessionId;
      const upd = msg.params?.update;
      if (sid && upd?.sessionUpdate === 'agent_message_chunk' && typeof upd?.content?.text === 'string') {
        if (this.textBySession.has(sid)) {
          this.textBySession.set(sid, this.textBySession.get(sid) + upd.content.text);
        }
      }
    }
  }

  _rpc(method, params = {}, timeoutMs = 20000) {
    if (!this.child || this.child.killed || this.child.exitCode !== null || !this.child.stdin?.writable) {
      return Promise.reject(new Error('ACP process is not running'));
    }
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`ACP RPC timed out: ${method}`));
      }, Math.max(2000, timeoutMs));
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  async ensureStarted({ binary = null, timeoutMs = 20000 } = {}) {
    if (this.isReady()) return;
    if (this.startPromise) return this.startPromise;

    this.startPromise = (async () => {
      const bin = binary || this.explicitBinary || this.resolvedBinary || findAgyBinary(null);
      this.resolvedBinary = bin;
      const cwd = this.workerCwd;
      const acpGeminiDir = this.acpGeminiDir;

      // Sweep any stale ephemeral sessions left over from a previous crash or delayed Windows handle release
      await this.sweepStaleSessions().catch(() => {});

      const child = this.spawnFn(bin, [
        'acp',
        '--gemini-dir',
        acpGeminiDir,
        '--include-default-customizations=false',
      ], {
        cwd,
        env: isolatedWorkerEnv(),
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });

      this._hasStarted = true;
      this.child = child;
      this.ready = false;
      this.stdoutBuf = '';
      this.stderrTail = '';
      this.lastError = '';

      child.stdout?.on('data', chunk => {
        this.stdoutBuf += chunk.toString('utf8');
        const lines = this.stdoutBuf.split(/\r?\n/);
        this.stdoutBuf = lines.pop();
        for (const l of lines) this._handleLine(l);
      });

      child.stderr?.on('data', chunk => {
        this.stderrTail = (this.stderrTail + chunk.toString('utf8')).slice(-600);
      });

      const onDrop = errMsg => {
        if (this.child === child) {
          this.child = null;
          this.ready = false;
          this.lastError = errMsg;
          this._failPending(new Error(errMsg));
          this.textBySession.clear();
        }
      };
      child.on('error', err => onDrop(`ACP spawn error: ${err?.message || err}`));
      child.on('exit', (code, signal) => onDrop(`ACP exited (${code ?? signal ?? 'unknown'})${this.stderrTail ? `: ${this.stderrTail.trim().slice(0, 140)}` : ''}`));

      try {
        await this._rpc('initialize', { protocolVersion: 1, clientCapabilities: {} }, Math.min(timeoutMs, 15000));
        // Zero-token warmup: open, close, and physically delete 1 empty session to warm the internal CLI LS
        const warm = await this._rpc('session/new', { cwd, mcpServers: [] }, Math.min(timeoutMs, 15000));
        if (warm?.sessionId) {
          this.activeSessionIds.add(warm.sessionId);
          try {
            await this._rpc('session/close', { sessionId: warm.sessionId }, 5000).catch(() => {});
          } finally {
            this.activeSessionIds.delete(warm.sessionId);
            await this.cleanupSessionFiles(warm.sessionId).catch(() => {});
          }
        }
        this.ready = true;
      } catch (err) {
        this.lastError = String(err?.message || err).slice(0, 200);
        await this.close();
        throw err;
      }
    })().finally(() => {
      this.startPromise = null;
    });

    return this.startPromise;
  }

  async call({ config, instructions, payload, timeoutMs = 45000 }) {
    if (this.inFlight === 0 && this.sessionsHandled >= this.maxSessionsBeforeRecycle && this.child) {
      await this.close();
      this.sessionsHandled = 0;
    }

    const bin = config?.agy?.bin ? findAgyBinary(config.agy.bin) : null;
    await this.ensureStarted({ binary: bin, timeoutMs: Math.min(timeoutMs, 20000) });

    const model = String(config?.agy?.model || 'gemini-4-hydrogen-low');
    const prompt = buildCliPrompt(instructions, payload, { maxPromptChars: 0 });
    const cwd = this.workerCwd;

    this.inFlight++;
    let sessionId = null;
    try {
      const created = await this._rpc('session/new', { cwd, mcpServers: [] }, Math.min(timeoutMs, 15000));
      sessionId = created?.sessionId;
      if (!sessionId) throw new Error('ACP session/new returned empty sessionId');

      this.activeSessionIds.add(sessionId);
      this.textBySession.set(sessionId, '');
      await this._rpc('session/set_model', { sessionId, modelId: model }, 10000);

      const promptResult = await this._rpc(
        'session/prompt',
        { sessionId, prompt: [{ type: 'text', text: prompt }] },
        timeoutMs,
      );

      const rawText = this.textBySession.get(sessionId) || '';
      const result = extractJsonObject(rawText);
      const usage = normalizeAcpUsage(promptResult?.usage);
      this.sessionsHandled++;
      return { result, usage, model, transport: 'acp' };
    } finally {
      this.inFlight = Math.max(0, this.inFlight - 1);
      if (sessionId) {
        this.textBySession.delete(sessionId);
        this.activeSessionIds.delete(sessionId);
        await this._rpc('session/close', { sessionId }, 4000).catch(() => {});
        await this.cleanupSessionFiles(sessionId).catch(() => {});
      }
    }
  }

  _terminateChild(child) {
    return new Promise(resolve => {
      if (!child || child.exitCode !== null || child.signalCode != null) {
        resolve();
        return;
      }
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        child.removeListener?.('exit', finish);
        child.removeListener?.('close', finish);
        resolve();
      };
      const timer = setTimeout(finish, Math.max(50, this.closeWaitMs));
      timer.unref?.();
      child.once?.('exit', finish);
      child.once?.('close', finish);
      try { child.stdin?.end(); } catch {}
      try { child.kill(); } catch { finish(); }
      if (child.exitCode !== null || child.signalCode != null) {
        finish();
      }
    });
  }

  async close() {
    this.ready = false;
    this.startPromise = null;
    const child = this.child;
    const shouldSweep = Boolean(child || this._hasStarted);
    this.child = null;
    this.sessionsHandled = 0;
    this._failPending(new Error('ACP client closed'));
    this.textBySession.clear();
    this.activeSessionIds.clear();
    this.stdoutBuf = '';
    this.stderrTail = '';
    if (child && !child.killed && child.exitCode === null) {
      await this._terminateChild(child);
    }
    if (shouldSweep) {
      this._hasStarted = false;
      await this.sweepStaleSessions().catch(() => {});
    }
  }
}
