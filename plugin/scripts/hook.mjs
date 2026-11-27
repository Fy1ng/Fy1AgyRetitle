#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../lib/config.mjs';
import { assertValidConversationId, threadStatePath } from '../lib/engine.mjs';
import { recordAudit } from '../lib/ledger.mjs';
import { isTrivialContext } from '../lib/llm/router.mjs';
import { atomicWriteJson, readJsonFile } from '../lib/lock.mjs';
import { layoutPaths } from '../lib/paths.mjs';
import { extractUserText } from '../lib/transcript.mjs';

export function isDesktopHookEvent(event, appDir) {
  for (const key of ['transcriptPath', 'artifactDirectoryPath']) {
    const val = String(event?.[key] || '');
    if (val.includes('antigravity-cli') || val.includes('antigravity-ide')) return false;
    if (val.replace(/\\/g, '/').includes('/.gemini/antigravity/')) return true;
  }
  const cid = String(event?.conversationId || '').trim();
  if (cid) {
    return fs.existsSync(path.join(appDir, 'brain', cid));
  }
  return false;
}

function isSidecarAlive(heartbeatPath) {
  if (!fs.existsSync(heartbeatPath)) return false;
  try {
    const hb = readJsonFile(heartbeatPath, {});
    if (Date.now() - Number(hb.heartbeatAt || 0) > 20_000) return false;
    const pid = Number(hb.pid || 0);
    if (!Number.isInteger(pid) || pid <= 0) return false;
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

export function dispatchHookEvent(rawInput, { env = process.env, spawnFn = spawn } = {}) {
  if (env.FY1_AGY_RETITLE_WORKER === '1') return { dispatched: false, reason: 'worker_recursion' };
  const paths = layoutPaths();
  const config = loadConfig(paths.dataDir);
  if (!config.enabled) return { dispatched: false, reason: 'disabled' };

  const text = String(rawInput || '').trim();
  if (!text) return { dispatched: false, reason: 'empty_stdin' };

  const event = JSON.parse(text);
  const eventName = String(event.hookEventName || 'Stop');
  const isPreInvocation = eventName === 'PreInvocation';
  if (!isPreInvocation && eventName !== 'Stop') {
    return { dispatched: false, reason: 'unsupported_event' };
  }

  let reason = '';
  let lastUserInput = '';

  if (isPreInvocation) {
    if (!config.earlyNaming) return { dispatched: false, reason: 'early_naming_disabled' };
    if (Number.isInteger(event.invocationNum) && event.invocationNum > 1) {
      return { dispatched: false, reason: 'not_first_invocation' };
    }
    if (Number.isInteger(event.initialNumSteps) && event.initialNumSteps > 2) {
      return { dispatched: false, reason: 'not_first_turn' };
    }
    if (!isDesktopHookEvent(event, paths.appDir)) {
      return { dispatched: false, reason: 'non_desktop' };
    }
    lastUserInput = extractUserText(String(event.lastUserInput || '')).slice(0, 1200);
    if (!lastUserInput || isTrivialContext({ original_goal: lastUserInput, recent_turns: [] })) {
      return { dispatched: false, reason: 'trivial_early_input' };
    }
  } else {
    if (event.continuationActive) return { dispatched: false, reason: 'continuation_active' };
    if (event.fullyIdle === false) return { dispatched: false, reason: 'not_fully_idle' };
    reason = String(event.terminationReason || '');
    if (['USER_CANCELED', 'ERROR', 'TERMINAL_CUSTOM_HOOK'].includes(reason)) {
      return { dispatched: false, reason: `termination_${reason}` };
    }
    if (!isDesktopHookEvent(event, paths.appDir)) {
      return { dispatched: false, reason: 'non_desktop' };
    }
  }

  const cid = assertValidConversationId(event.conversationId);

  if (isPreInvocation) {
    const st = readJsonFile(threadStatePath(paths.dataDir, cid), {});
    if (st.early_named || st.last_generated_title || st.locked) {
      return { dispatched: false, reason: 'already_established' };
    }
  }

  const payload = {
    conversationId: cid,
    phase: isPreInvocation ? 'early' : 'stop',
    transcriptPath: event.transcriptPath || '',
    workspacePaths: Array.isArray(event.workspacePaths) ? event.workspacePaths : [],
    cwd: event.cwd || '',
    terminationReason: reason,
    ...(lastUserInput ? { lastUserInput } : {}),
    enqueuedAt: Date.now(),
  };

  if (isSidecarAlive(paths.sidecarHeartbeatPath)) {
    const queueFile = path.join(paths.queueDir, `${cid}.json`);
    // Never let an early job overwrite an already-queued Stop finalization job
    if (isPreInvocation && fs.existsSync(queueFile)) {
      const existing = readJsonFile(queueFile, null);
      if (existing?.phase === 'stop') {
        return { dispatched: false, reason: 'stop_already_queued' };
      }
    }
    atomicWriteJson(queueFile, payload);
    return { dispatched: true, mode: 'sidecar_queue', phase: payload.phase, conversationId: cid };
  }

  const workerPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'worker.mjs');
  const childEnv = { ...env, FY1_AGY_RETITLE_WORKER: '1' };
  const child = spawnFn(
    process.execPath,
    [workerPath, '--payload-json', JSON.stringify(payload)],
    {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env: childEnv,
    },
  );
  child.unref?.();
  return { dispatched: true, mode: 'detached_worker', phase: payload.phase, conversationId: cid };
}

async function readStdin(maxBytes = 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of process.stdin) {
    total += chunk.length;
    if (total > maxBytes) break;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

const isDirect = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirect) {
  const paths = layoutPaths();
  try {
    const raw = await readStdin();
    dispatchHookEvent(raw);
  } catch (err) {
    try {
      recordAudit(paths.dataDir, 'hook', {
        status: 'error',
        message: String(err?.message || err).slice(0, 300),
      });
    } catch {}
  } finally {
    process.stdout.write('{}\n');
  }
}
