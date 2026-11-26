import crypto from 'node:crypto';
import path from 'node:path';
import { scanHistoricalCandidates } from './batch.mjs';
import { assertValidConversationId, threadStatePath } from './engine.mjs';
import {
  applyAttentionToTitle,
  inferSpecFromTitle,
  normalizeAttention,
  resolveIconSpec,
  splitAttentionPrefix,
} from './icons.mjs';
import { readIconMap, recordAudit, recordHistory, updateIconMapSafe } from './ledger.mjs';
import { atomicWriteJson, readJsonFile, sleep, withFileLock, withWorkerSlot } from './lock.mjs';
import { buildSnapshot } from './transcript.mjs';

function hasNotableSignals(sig) {
  return Boolean(
    sig && (
      sig.ended_with_error ||
      sig.has_feedback_artifact ||
      sig.has_unanswered_user ||
      (Array.isArray(sig.pending_tool_names) && sig.pending_tool_names.length > 0)
    )
  );
}

export async function setConversationAttention({
  backend,
  dataDir,
  config,
  registry,
  conversationId,
  attention = 'none',
  reason = '更新待办状态标记',
  batchId = null,
  apply = true,
  expectedTitle = null,
  expectedFingerprint = null,
  onIconUpdated = null,
}) {
  const cid = assertValidConversationId(conversationId);
  const nextAtt = normalizeAttention(attention);
  const lockPath = path.join(dataDir, 'locks', `${cid}.lock`);

  const locked = await withFileLock(lockPath, async () => {
    const conv = await backend.read(cid);
    if (conv.archived) return { status: 'archived', conversation_id: cid };

    const snap = buildSnapshot(conv, config, { appDir: backend.appDir });
    const currentTitle = String(conv.name || '').trim();
    if (!currentTitle) {
      return { status: 'skipped_empty_title', conversation_id: cid };
    }

    if (expectedTitle !== null && currentTitle !== expectedTitle) {
      return { status: 'stale_result', conversation_id: cid, title: currentTitle };
    }
    if (expectedFingerprint !== null && snap.fingerprint !== expectedFingerprint) {
      return { status: 'stale_result', conversation_id: cid, title: currentTitle };
    }

    const prevAtt = splitAttentionPrefix(currentTitle).attention;
    const nextTitle = applyAttentionToTitle(currentTitle, nextAtt);

    if (nextTitle === currentTitle) {
      if (apply) {
        const stateFile = threadStatePath(dataDir, cid);
        const state = readJsonFile(stateFile, {});
        state.last_attention = nextAtt;
        state.last_assistant_step_index = snap.lastAssistantStepIndex;
        atomicWriteJson(stateFile, state);
      }
      return {
        status: 'unchanged',
        conversation_id: cid,
        title: currentTitle,
        previous_attention: prevAtt,
        attention: nextAtt,
        reason,
      };
    }

    if (!apply) {
      return {
        status: 'preview',
        conversation_id: cid,
        previous_title: currentTitle,
        title: nextTitle,
        previous_attention: prevAtt,
        attention: nextAtt,
        reason,
      };
    }

    const stateFile = threadStatePath(dataDir, cid);
    const state = readJsonFile(stateFile, {});
    const prevIcon = readIconMap(dataDir)[cid] || null;
    state.pending_title = nextTitle;
    atomicWriteJson(stateFile, state);

    const writeBackend = await backend.rename(cid, nextTitle, {
      allowDiskFallback: config.allowDiskFallback !== false,
    });

    state.last_seen_title = nextTitle;
    if (state.last_generated_title === currentTitle) {
      state.last_generated_title = nextTitle;
    }
    state.last_attention = nextAtt;
    state.last_assistant_step_index = snap.lastAssistantStepIndex;
    state.updated_at = Math.floor(Date.now() / 1000);
    delete state.pending_title;
    atomicWriteJson(stateFile, state);

    const inferred = prevIcon
      ? null
      : (inferSpecFromTitle(registry, nextTitle, config.icons) || resolveIconSpec(registry, { category: 'chat' }));
    const nextIconEntry = prevIcon
      ? { ...prevIcon, attention: nextAtt }
      : {
          category: inferred.category,
          iconId: inferred.iconId,
          emoji: inferred.emoji,
          color: inferred.color,
          attention: nextAtt,
        };
    const iconMap = await updateIconMapSafe(dataDir, cid, nextIconEntry);
    if (onIconUpdated) {
      try { await onIconUpdated(iconMap); } catch {}
    }

    recordHistory(dataDir, {
      type: 'rename',
      conversation_id: cid,
      batch_id: batchId,
      previous_title: currentTitle,
      new_title: nextTitle,
      previous_icon: prevIcon,
      new_icon: iconMap[cid],
      write_backend: writeBackend,
      reason,
    });

    const out = {
      status: nextAtt === 'none' ? 'cleared' : 'marked',
      conversation_id: cid,
      previous_title: currentTitle,
      title: nextTitle,
      previous_attention: prevAtt,
      attention: nextAtt,
      write_backend: writeBackend,
      reason,
    };
    recordAudit(dataDir, cid, out);
    return out;
  }, { waitMs: 5000 });

  if (!locked.acquired) return { status: 'busy', conversation_id: cid };
  return locked.value;
}

export async function runBatchAttentionScan({
  backend,
  assessor,
  dataDir,
  config,
  registry,
  apply = false,
  limit = 500,
  includeManual = true,
  projectId = '',
  concurrency = 4,
  delayMs = 100,
  onIconUpdated = null,
  onProgress = null,
}) {
  const scan = await scanHistoricalCandidates({
    backend,
    dataDir,
    config,
    registry,
    limit,
    unformattedOnly: false,
    includeManual,
    projectId,
  });

  const batchId = `attn-${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomBytes(2).toString('hex')}`;
  let backupDir = null;
  if (apply && scan.candidates.length > 0) {
    backupDir = backend.createBackupSnapshot(path.join(dataDir, 'backups'), batchId);
  }

  const workerCount = Math.max(1, Math.min(6, Number.isInteger(concurrency) ? concurrency : 4));
  const poolDir = path.join(dataDir, 'worker-pool');
  const items = new Array(scan.candidates.length);
  const counts = {
    awaiting_confirmation: 0,
    incomplete: 0,
    cleared: 0,
    unchanged: 0,
    preview: 0,
    skipped: 0,
    errors: 0,
  };
  let nextIdx = 0;
  let doneCount = 0;

  async function runWorker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= scan.candidates.length) return;
      const cand = scan.candidates[idx];
      let res;
      try {
        const conv = await backend.read(cand.id, { cwd: cand.cwd });
        if (conv.archived) {
          res = { status: 'archived', conversation_id: cand.id };
          counts.skipped++;
        } else {
          const snap = buildSnapshot(conv, config, { appDir: backend.appDir });
          const lastTurn = conv.turns?.[conv.turns.length - 1];
          const lastUserReq = String(lastTurn?.raw_user_text || snap.context.original_goal || '').slice(0, 400);
          if (!snap.lastAssistantReply && !hasNotableSignals(snap.tailSignals)) {
            res = { status: 'skipped_no_reply', conversation_id: cand.id, title: snap.title };
            counts.skipped++;
          } else {
            const payload = {
              current_title: snap.title,
              last_user_request: lastUserReq,
              last_assistant_reply: snap.lastAssistantReply,
              ...(hasNotableSignals(snap.tailSignals) ? { last_turn_signals: snap.tailSignals } : {}),
            };
            const slot = await withWorkerSlot(
              poolDir,
              Math.max(config.maxParallelWorkers || 2, workerCount),
              (config.timeoutSeconds || 45) * 1000,
              async () => assessor(payload, { conversationId: cand.id }),
            );
            if (!slot.acquired) throw new Error('Worker concurrency pool full');

            const assessment = slot.value?.assessment || {};
            const nextAtt = normalizeAttention(assessment.attention);
            const reason = String(assessment.reason || '').trim().slice(0, 200);

            res = await setConversationAttention({
              backend,
              dataDir,
              config,
              registry,
              conversationId: cand.id,
              attention: nextAtt,
              reason,
              batchId,
              apply,
              expectedTitle: snap.title,
              expectedFingerprint: snap.fingerprint,
              onIconUpdated,
            });
            res.usage = slot.value?.usage || {};

            if (res.status === 'marked') {
              if (res.attention === 'awaiting_confirmation') counts.awaiting_confirmation++;
              else if (res.attention === 'incomplete') counts.incomplete++;
            } else if (res.status === 'cleared') {
              counts.cleared++;
            } else if (res.status === 'preview') {
              counts.preview++;
              if (res.attention === 'awaiting_confirmation') counts.awaiting_confirmation++;
              else if (res.attention === 'incomplete') counts.incomplete++;
            } else if (res.status === 'unchanged') {
              counts.unchanged++;
            } else {
              counts.skipped++;
            }
          }
        }
      } catch (err) {
        counts.errors++;
        res = {
          status: 'error',
          conversation_id: cand.id,
          previous_title: cand.current_title,
          message: String(err?.message || err).slice(0, 300),
        };
      }
      items[idx] = res;
      doneCount++;
      if (onProgress) {
        try { onProgress({ done: doneCount, total: scan.candidates.length, result: res }); } catch {}
      }
      if (delayMs > 0 && nextIdx < scan.candidates.length) {
        await sleep(delayMs);
      }
    }
  }

  const workers = Array.from({ length: Math.min(workerCount, Math.max(1, scan.candidates.length)) }, () => runWorker());
  await Promise.all(workers);

  return {
    batch_id: batchId,
    mode: apply ? 'apply' : 'dry_run',
    strictness: config.attention?.strictness || 'strict',
    backup_dir: backupDir,
    scan: {
      total_scanned: scan.total_scanned,
      eligible: scan.eligible,
      skipped: scan.skipped,
    },
    counts,
    items,
  };
}

export async function clearAllAttention({
  backend,
  dataDir,
  config,
  registry,
  apply = true,
  limit = 500,
  onIconUpdated = null,
}) {
  const rows = backend.listTopLevelConversations({ limit });
  const targets = rows.filter(r => splitAttentionPrefix(r.title).attention !== 'none');
  const batchId = `attn-clear-${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomBytes(2).toString('hex')}`;
  let backupDir = null;
  if (apply && targets.length > 0) {
    backupDir = backend.createBackupSnapshot(path.join(dataDir, 'backups'), batchId);
  }
  const items = [];
  for (const row of targets) {
    items.push(await setConversationAttention({
      backend,
      dataDir,
      config,
      registry,
      conversationId: row.id,
      attention: 'none',
      reason: '批量清除待办标记',
      batchId,
      apply,
      onIconUpdated,
    }));
  }
  return {
    batch_id: batchId,
    mode: apply ? 'apply' : 'dry_run',
    backup_dir: backupDir,
    cleared: items.filter(i => i.status === 'cleared').length,
    preview: items.filter(i => i.status === 'preview').length,
    items,
  };
}
