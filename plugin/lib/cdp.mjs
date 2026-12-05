import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { devToolsPortFile } from './paths.mjs';

const BRIDGE_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'page-bridge.js');

export function isAntigravityHubTarget(target) {
  try {
    const url = new URL(target.url);
    return (
      target.type === 'page' &&
      /(?:^| - |\(\d+\) )Antigravity(?:\s*(?:\([^)]+\)|\[[^\]]+\]))?$/.test(target.title || '') &&
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

export function connectCdpSocket(wsUrl, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(wsUrl);
    const pending = new Map();
    let seq = 0;
    const openTimer = setTimeout(() => {
      try { socket.close(); } catch {}
      reject(new Error('CDP connection timed out'));
    }, timeoutMs);

    const failAll = () => {
      for (const item of pending.values()) {
        clearTimeout(item.timer);
        item.reject(new Error('CDP socket closed'));
      }
      pending.clear();
    };

    socket.addEventListener('error', () => {
      clearTimeout(openTimer);
      reject(new Error('CDP socket error'));
    });
    socket.addEventListener('close', failAll);
    const eventListeners = new Set();
    socket.addEventListener('message', ev => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.method && !msg.id) {
        for (const fn of eventListeners) {
          try { fn(msg); } catch {}
        }
        return;
      }
      const item = pending.get(msg.id);
      if (!item) return;
      clearTimeout(item.timer);
      pending.delete(msg.id);
      if (msg.error) item.reject(new Error(msg.error.message || 'CDP error'));
      else item.resolve(msg.result);
    });
    socket.addEventListener('open', () => {
      clearTimeout(openTimer);
      resolve({
        socket,
        onEvent(fn) {
          eventListeners.add(fn);
          return () => eventListeners.delete(fn);
        },
        send(method, params = {}, callTimeout = 5000) {
          if (socket.readyState !== WebSocket.OPEN) {
            return Promise.reject(new Error('CDP socket not open'));
          }
          return new Promise((res, rej) => {
            const id = ++seq;
            const timer = setTimeout(() => {
              pending.delete(id);
              rej(new Error(`CDP call timed out: ${method}`));
            }, callTimeout);
            pending.set(id, { resolve: res, reject: rej, timer });
            socket.send(JSON.stringify({ id, method, params }));
          });
        },
        close() {
          try { socket.close(); } catch {}
        },
      });
    });
  });
}

export function readDebugPort(portFile = devToolsPortFile()) {
  if (!fs.existsSync(portFile)) return null;
  const firstLine = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)[0];
  const port = Number(firstLine);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : null;
}

export function createCdpBridge({
  portFile = devToolsPortFile(),
  getOverlayPayload = null,
  onStatus = null,
  onUserAction = null,
  disposeOnStop = true,
} = {}) {
  const bridgeSource = fs.readFileSync(BRIDGE_PATH, 'utf8');
  const clients = new Map(); // targetId -> client
  let stopped = false;
  let syncing = false;
  let lastStatus = '';

  const logStatus = msg => {
    if (msg !== lastStatus) {
      lastStatus = msg;
      onStatus?.(msg);
    }
  };

  async function ensureClient(target) {
    let client = clients.get(target.id);
    if (client && client.socket.readyState === WebSocket.OPEN) return client;
    if (client) {
      client.close();
      clients.delete(target.id);
    }
    client = await connectCdpSocket(target.webSocketDebuggerUrl);
    client.socket.addEventListener('close', () => {
      if (clients.get(target.id) === client) clients.delete(target.id);
    });
    await client.send('Runtime.enable');
    await client.send('Page.enable');
    if (onUserAction) {
      try {
        await client.send('Runtime.addBinding', { name: '__fy1RetitleReportAction' });
        client.onEvent(msg => {
          if (msg.method === 'Runtime.bindingCalled' && msg.params?.name === '__fy1RetitleReportAction') {
            try {
              const payload = JSON.parse(msg.params.payload || '{}');
              onUserAction(payload);
            } catch {}
          }
        });
      } catch {}
    }
    const added = await client.send('Page.addScriptToEvaluateOnNewDocument', { source: bridgeSource });
    client.scriptId = added?.identifier || null;
    await client.send('Runtime.evaluate', { expression: bridgeSource });
    clients.set(target.id, client);
    logStatus(`Connected to Antigravity window (${clients.size})`);
    return client;
  }

  async function pushOverlayToClient(client, payload) {
    const expr = `(() => { if (!globalThis.__fy1AgyRetitleBridge) { ${bridgeSource} } return globalThis.__fy1AgyRetitleBridge?.syncOverlay?.(${JSON.stringify(payload)}); })()`;
    await client.send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (onUserAction) {
      try {
        const res = await client.send('Runtime.evaluate', {
          expression: 'globalThis.__fy1AgyRetitleBridge?.drainPendingActions?.() || []',
          returnByValue: true,
        });
        const queued = Array.isArray(res?.result?.value) ? res.result.value : [];
        for (const ev of queued) {
          try { onUserAction(ev); } catch {}
        }
      } catch {}
    }
  }

  async function pollOnce() {
    if (stopped || syncing) return;
    syncing = true;
    try {
      const port = readDebugPort(portFile);
      if (!port) {
        logStatus('Waiting for DevToolsActivePort');
        return;
      }
      const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) return;
      const targets = await res.json();
      const hubs = targets.filter(isAntigravityHubTarget);
      const activeIds = new Set(hubs.map(t => t.id));
      for (const [id, client] of clients) {
        if (!activeIds.has(id)) {
          client.close();
          clients.delete(id);
        }
      }
      if (!hubs.length) {
        logStatus('Waiting for Antigravity window');
        return;
      }
      const overlay = getOverlayPayload ? getOverlayPayload() : null;
      for (const target of hubs) {
        try {
          const client = await ensureClient(target);
          if (overlay) await pushOverlayToClient(client, overlay);
        } catch (err) {
          const existing = clients.get(target.id);
          if (existing) {
            existing.close();
            clients.delete(target.id);
          }
          logStatus(err?.message || 'CDP window sync error');
        }
      }
    } catch {
      logStatus('CDP unavailable');
    } finally {
      syncing = false;
    }
  }

  function primaryClient() {
    for (const client of clients.values()) {
      if (client.socket.readyState === WebSocket.OPEN) return client;
    }
    return null;
  }

  async function evalOnPrimary(expr, { awaitPromise = false, throwOnException = false } = {}) {
    let client = primaryClient();
    if (!client) {
      await pollOnce();
      client = primaryClient();
    }
    if (!client) return null;
    const wrapped = `(() => { if (!globalThis.__fy1AgyRetitleBridge) { ${bridgeSource} } return ${expr}; })()`;
    const res = await client.send('Runtime.evaluate', {
      expression: wrapped,
      awaitPromise,
      returnByValue: true,
    });
    if (res?.exceptionDetails && throwOnException) {
      const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'CDP evaluation failed';
      throw new Error(String(desc));
    }
    return res?.result?.value ?? null;
  }

  return {
    pollOnce,
    async pushOverlayState(payload) {
      if (!clients.size) await pollOnce();
      for (const client of clients.values()) {
        if (client.socket.readyState === WebSocket.OPEN) {
          try { await pushOverlayToClient(client, payload); } catch {}
        }
      }
    },
    async applyTitle(conversationId, title) {
      const val = await evalOnPrimary(
        `globalThis.__fy1AgyRetitleBridge?.applyTitle(${JSON.stringify(conversationId)}, ${JSON.stringify(title)})`,
        { awaitPromise: true },
      );
      return val === true;
    },
    async getConversationSummary(conversationId) {
      return evalOnPrimary(`globalThis.__fy1AgyRetitleBridge?.getConversationSummary(${JSON.stringify(conversationId)})`);
    },
    async listSummaries() {
      return evalOnPrimary('globalThis.__fy1AgyRetitleBridge?.listSummaries()');
    },
    async listProjectUnread(configOverride = null) {
      let client = primaryClient();
      if (!client) {
        await pollOnce();
        client = primaryClient();
      }
      if (!client) return { ok: false, reason: 'cdp_disconnected' };
      try {
        const arg = configOverride ? JSON.stringify(configOverride) : 'null';
        const val = await evalOnPrimary(`globalThis.__fy1AgyRetitleBridge?.listProjectUnread?.(${arg})`, { throwOnException: true });
        if (!val || typeof val !== 'object') {
          return { ok: false, reason: 'bridge_unavailable' };
        }
        return val;
      } catch (err) {
        return { ok: false, reason: 'eval_failed', message: String(err?.message || err).slice(0, 300) };
      }
    },
    async markProjectRead(projectRef) {
      let client = primaryClient();
      if (!client) {
        await pollOnce();
        client = primaryClient();
      }
      if (!client) return { ok: false, reason: 'cdp_disconnected' };
      try {
        const val = await evalOnPrimary(
          `globalThis.__fy1AgyRetitleBridge?.markProjectRead?.(${JSON.stringify(String(projectRef || ''))})`,
          { awaitPromise: true, throwOnException: true },
        );
        if (!val || typeof val !== 'object') {
          return { ok: false, reason: 'bridge_unavailable' };
        }
        return val;
      } catch (err) {
        return { ok: false, reason: 'eval_failed', message: String(err?.message || err).slice(0, 300) };
      }
    },
    health() {
      const openWindows = [...clients.values()].filter(c => c.socket.readyState === WebSocket.OPEN).length;
      return { connected: openWindows > 0, windows: openWindows, portFile };
    },
    async stop() {
      stopped = true;
      for (const client of clients.values()) {
        try {
          if (disposeOnStop) {
            if (client.scriptId) {
              await client.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: client.scriptId });
            }
            await client.send('Runtime.evaluate', {
              expression: 'globalThis.__fy1AgyRetitleBridge?.dispose?.(); delete globalThis.__fy1AgyRetitleBridge;',
            });
          }
        } catch {}
        client.close();
      }
      clients.clear();
    },
  };
}
