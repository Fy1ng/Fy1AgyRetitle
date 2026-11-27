import fs from 'node:fs';
import path from 'node:path';
import { getProjectRule, isIgnoredWorkspace, loadConfig, POLICY_VERSION } from './config.mjs';
import { isActiveAttention, splitAttentionPrefix } from './icons.mjs';
import { readIconMap, readRecentAudit, recordAudit, recordHistory, readHistory, updateIconMapSafe } from './ledger.mjs';
import { atomicWriteJson, readJsonFile, sleep, withFileLock, withWorkerSlot } from './lock.mjs';
import { buildSnapshot } from './transcript.mjs';
import { isFormattedTitle, validateCandidate } from './validator.mjs';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONFIRM_WORDS = new Set([
  '好', '好的', '可以', '收到', '谢谢', '继续', 'ok', 'okay', 'thanks', 'thank you', 'continue', '嗯', '行', '确认', '确定',
]);

export class ModelSkippedError extends Error {
  constructor(status) {
    super(status);
    this.status = status;
  }
}

export function assertValidConversationId(value) {
  const s = String(value || '').trim();
  if (!UUID_RE.test(s)) {
    throw new Error(`Invalid conversation UUID: ${JSON.stringify(value)}`);
  }
  return s.toLowerCase();
}

export function threadStatePath(dataDir, conversationId) {
  return path.join(dataDir, 'threads', `${conversationId}.json`);
}

function confirmationSkipCount(conversation, state, config, registry, appDir) {
  if (state.policy_version !== POLICY_VERSION || !state.last_fingerprint) return 0;
  const current = String(conversation.name || '').trim();
  // Never skip confirmation turns when the conversation currently has an active attention marker (❓/⏳),
  // because the user's confirmation ("好/确认") is exactly what resolves and marks it done!
  if (isActiveAttention(state.last_attention) || isActiveAttention(splitAttentionPrefix(current).attention)) {
    return 0;
  }
  if (!isFormattedTitle(current, registry, config.icons?.mode)) return 0;

  const turns = (conversation.turns || []).filter(t =>
    Array.isArray(t.messages) && t.messages.some(m => m.role === 'user')
  );
  const idx = turns.findIndex(t => t.id === state.last_turn_id);
  if (idx < 0) return 0;

  const pending = turns.slice(idx + 1);
  if (!pending.length || pending.length + (state.confirmation_skips || 0) > 2) return 0;

  const baseSnap = buildSnapshot({ ...conversation, turns: turns.slice(0, idx + 1) }, config, { appDir });
  if (baseSnap.fingerprint !== state.last_fingerprint) return 0;

  for (const turn of pending) {
    if (turn.has_attachments) return 0;
    const cleaned = String(turn.raw_user_text || '').replace(/^[\s.!。！]+|[\s.!。！]+$/g, '').toLowerCase();
    if (!CONFIRM_WORDS.has(cleaned)) return 0;
  }
  return pending.length;
}

async function findConflictingTitles(backend, dataDir, conversationId, candidateTitle, scopeKey, projectId) {
  const conflicts = new Set();
  for (const existing of await backend.listTitles(projectId, { excludeId: conversationId })) {
    if (existing === candidateTitle) conflicts.add(existing);
  }
  const threadsDir = path.join(dataDir, 'threads');
  if (fs.existsSync(threadsDir)) {
    for (const file of fs.readdirSync(threadsDir)) {
      if (!file.endsWith('.json') || file === `${conversationId}.json`) continue;
      try {
        const st = readJsonFile(path.join(threadsDir, file), {});
        if (scopeKey && st.scope_key && st.scope_key !== scopeKey) continue;
        if (st.last_seen_title === candidateTitle) conflicts.add(candidateTitle);
      } catch {}
    }
  }
  return [...conflicts].sort();
}

async function ensureActive(backend, conversationId, dataDir) {
  const freshCfg = loadConfig(dataDir);
  if (!freshCfg.enabled) throw new ModelSkippedError('disabled');
  const st = readJsonFile(threadStatePath(dataDir, conversationId), {});
  if (st.locked) throw new ModelSkippedError('locked');
  const conv = await backend.read(conversationId);
  if (conv.archived) throw new ModelSkippedError('archived');
}

export async function processConversation({
  backend,
  generator,
  conversationId,
  dataDir,
  config,
  registry,
  apply = false,
  fromHook = false,
  early = false,
  lastUserInput = '',
  batchId = null,
  force = false,
  reclassify = false,
  transcriptPath = null,
  workspacePaths = null,
  cwd = null,
  onIconUpdated = null,
}) {
  const cid = assertValidConversationId(conversationId);
  if (!config.enabled && !force) return { status: 'disabled', conversation_id: cid };

  const lockPath = path.join(dataDir, 'locks', `${cid}.lock`);
  const waitMs = early ? 0 : (fromHook ? (config.timeoutSeconds * 2 + 15) * 1000 : 0);

  const locked = await withFileLock(lockPath, async () => {
    if (fromHook && !early) await sleep(1000);

    const stateFile = threadStatePath(dataDir, cid);
    const state = readJsonFile(stateFile, {});
    if (early && !force && (state.early_named || state.last_generated_title || state.locked)) {
      return { status: 'already_established', conversation_id: cid };
    }

    let conv = await backend.read(cid, { transcriptPath, workspacePaths, cwd });

    if (conv.is_subagent) return { status: 'subagent_skipped', conversation_id: cid };
    if (conv.archived) return { status: 'archived', conversation_id: cid };
    if (isIgnoredWorkspace(config, conv.cwd, conv.workspaces)) {
      return { status: 'workspace_ignored', conversation_id: cid, cwd: conv.cwd };
    }

    if (fromHook && !early && !conv.name && (conv.turns || []).length <= 1) {
      await sleep(1200);
      conv = await backend.read(cid, { transcriptPath, workspacePaths, cwd });
    }

    // During PreInvocation (early first-turn pass), transcript.jsonl may not be flushed yet:
    // synthesize turn 0 directly from the hook's lastUserInput so we can race ahead of native naming.
    const hasUserTurn = Array.isArray(conv.turns) && conv.turns.some(t =>
      Array.isArray(t.messages) && t.messages.some(m => m.role === 'user' && m.text)
    );
    if (early && !hasUserTurn && String(lastUserInput || '').trim()) {
      const cleanInput = String(lastUserInput).trim();
      conv = {
        ...conv,
        turns: [{
          id: '0',
          step_index: 0,
          last_step_index: 0,
          status: 'DONE',
          raw_user_text: cleanInput,
          has_attachments: false,
          messages: [{ role: 'user', text: cleanInput }],
          last_assistant_full: '',
          tail_signals: {
            ended_with_error: false,
            pending_tool_names: [],
            has_feedback_artifact: false,
            has_unanswered_user: true,
          },
        }],
      };
    }

    const before = buildSnapshot(conv, config, { appDir: backend.appDir });
    if (!before.hasMessages) return { status: 'empty', conversation_id: cid };

    if (early && !force) {
      if (conv.has_annotation_title && before.title && before.title !== conv.raw_auto_summary) {
        return { status: 'manual_title', conversation_id: cid, title: before.title };
      }
      if (isFormattedTitle(before.title, registry, config.icons?.mode)) {
        return { status: 'already_established', conversation_id: cid, title: before.title };
      }
    }

    if (state.pending_title && state.pending_title === before.title) {
      state.last_seen_title = before.title;
      state.last_generated_title = before.title;
      delete state.pending_title;
      if (apply) atomicWriteJson(stateFile, state);
    }

    const established = Boolean(state.last_fingerprint || state.last_generated_title);
    if (state.locked && state.lock_reason === '检测到外部改名' && !established) {
      state.locked = false;
      state.lock_reason = '首次标题尚未建立稳定基线';
      if (apply) {
        atomicWriteJson(stateFile, state);
        recordAudit(dataDir, cid, { status: 'initial_baseline_recovered' });
      }
    }

    if (state.locked && !force) {
      return { status: 'locked', conversation_id: cid, title: before.title };
    }

    if (!force && established && 'last_seen_title' in state && state.last_seen_title !== before.title) {
      const prevBody = splitAttentionPrefix(state.last_seen_title).rest.trim();
      const currSplit = splitAttentionPrefix(before.title);
      if (prevBody && prevBody === currSplit.rest.trim()) {
        // User toggled ONLY the attention prefix (✅ / ❓ / ⏳) via sidebar pill or manual rename:
        // sync baseline instead of falsely locking as manual_title.
        // Only pin manual_attention_override if no newer assistant reply has arrived yet.
        state.last_seen_title = before.title;
        if (state.last_generated_title && splitAttentionPrefix(state.last_generated_title).rest.trim() === prevBody) {
          state.last_generated_title = before.title;
        }
        state.last_attention = currSplit.attention;
        if (before.lastAssistantStepIndex === state.last_assistant_step_index) {
          state.manual_attention_override = {
            state: currSplit.attention,
            assistant_step_index: before.lastAssistantStepIndex,
            fingerprint: before.fingerprint,
            at: Date.now(),
          };
        } else {
          delete state.manual_attention_override;
        }
        if (apply) atomicWriteJson(stateFile, state);
      } else {
        if (apply) {
          state.locked = true;
          state.lock_reason = '检测到外部改名';
          state.last_seen_title = before.title;
          atomicWriteJson(stateFile, state);
        }
        return { status: 'manual_title', conversation_id: cid, title: before.title };
      }
    }

    // Expire manual attention override once a newer assistant reply arrives
    const hasSameStepManualOverride = Boolean(
      !force &&
      state.manual_attention_override &&
      state.manual_attention_override.assistant_step_index === before.lastAssistantStepIndex
    );
    if (state.manual_attention_override && !hasSameStepManualOverride) {
      delete state.manual_attention_override;
    }

    if (!force && !reclassify && state.last_fingerprint === before.fingerprint && isFormattedTitle(before.title, registry, config.icons?.mode)) {
      return { status: 'unchanged', conversation_id: cid, title: before.title };
    }

    // Same user turn triggered repeatedly by background sub-tasks (only skip if assistant reply didn't advance)
    if (
      fromHook &&
      !force &&
      !reclassify &&
      state.policy_version === POLICY_VERSION &&
      state.last_turn_id === before.latestId &&
      state.last_assistant_step_index === before.lastAssistantStepIndex &&
      isFormattedTitle(before.title, registry, config.icons?.mode)
    ) {
      state.last_fingerprint = before.fingerprint;
      if (apply) atomicWriteJson(stateFile, state);
      return { status: 'unchanged', conversation_id: cid, title: before.title, skip_reason: 'same_user_turn' };
    }

    const skippedTurns = (force || reclassify) ? 0 : confirmationSkipCount(conv, state, config, registry, backend.appDir);
    const projectRule = getProjectRule(config, conv.cwd, before.projectHint);

    let rawCandidate;
    let usage = {};

    const invokeModel = async ctx => {
      const poolDir = path.join(dataDir, 'worker-pool');
      const slot = await withWorkerSlot(
        poolDir,
        config.maxParallelWorkers || 2,
        (config.timeoutSeconds || 45) * 1000,
        async () => generator(ctx, { conversationId: cid, beforeModel: () => ensureActive(backend, cid, dataDir) }),
      );
      if (!slot.acquired) {
        throw new Error('Background naming concurrency pool is full; keeping existing title');
      }
      return slot.value;
    };

    try {
      if (!force) await ensureActive(backend, cid, dataDir);
      if (skippedTurns > 0) {
        rawCandidate = {
          action: 'keep',
          category: state.last_category || 'chat',
          icon: state.last_icon_id || '',
          attention: config.attention?.enabled !== false ? 'done' : 'none',
          title: before.title,
          reason: '新增内容仅为确认，保留稳定标题',
        };
      } else {
        const modelCtx = early
          ? {
              ...before.context,
              naming_feedback:
                'Early first-turn naming pass (assistant has not replied yet): generate an accurate initial "<Object>｜<Goal>" title, category, and icon from the user request to immediately replace the native auto-title.',
            }
          : reclassify
          ? {
              ...before.context,
              naming_feedback:
                'Full icon/category upgrade pass: pick the most accurate fine-grained category from available_categories and a specific tech:* icon from available_tech_icons when central. If the current title uses a generic legacy prefix (like 🧩) or lacks "｜", return action: "rename" with the upgraded category/icon (you may keep accurate "<Object>｜<Goal>" wording).',
            }
          : before.context;
        const genRes = await invokeModel(modelCtx);
        rawCandidate = genRes.candidate;
        usage = genRes.usage || {};
      }
    } catch (err) {
      if (err instanceof ModelSkippedError) return { status: err.status, conversation_id: cid };
      throw err;
    }

    if (hasSameStepManualOverride && rawCandidate && typeof rawCandidate === 'object') {
      rawCandidate = { ...rawCandidate, attention: state.manual_attention_override.state };
    }

    // Early pass must NOT attach premature ✅/❓/⏳ before the assistant finishes its reply;
    // Stop Hook will finalize the true status right after the turn ends.
    const validationConfig = early
      ? { ...config, attention: { ...(config.attention || {}), enabled: false } }
      : config;

    let validated = validateCandidate(rawCandidate, {
      currentTitle: before.title,
      registry,
      config: validationConfig,
      projectHint: before.projectHint,
      projectRule,
      reclassify,
    });

    const conflicts = validated.action === 'rename'
      ? await findConflictingTitles(backend, dataDir, cid, validated.title, before.scopeKey, conv.project_id)
      : [];

    if (validated.action === 'rename' && conflicts.length > 0) {
      try {
        if (!force) await ensureActive(backend, cid, dataDir);
        const retryRes = await invokeModel({
          ...before.context,
          conflicting_titles: conflicts,
          naming_feedback: 'Candidate duplicates an existing session title. Pick a concrete module or goal detail from the transcript to distinguish it, or keep if impossible.',
        });
        validated = validateCandidate(retryRes.candidate, {
          currentTitle: before.title,
          registry,
          config: validationConfig,
          projectHint: before.projectHint,
          projectRule,
          reclassify,
        });
        const retryUsage = retryRes.usage || {};
        for (const key of new Set([...Object.keys(usage), ...Object.keys(retryUsage)])) {
          if (Number.isInteger(usage[key]) || Number.isInteger(retryUsage[key])) {
            usage[key] = (usage[key] || 0) + (retryUsage[key] || 0);
          }
        }
      } catch (err) {
        if (err instanceof ModelSkippedError) return { status: err.status, conversation_id: cid, usage };
        throw err;
      }

      const secondConflicts = validated.action === 'rename'
        ? await findConflictingTitles(backend, dataDir, cid, validated.title, before.scopeKey, conv.project_id)
        : [];
      if (validated.action === 'rename' && secondConflicts.length > 0) {
        return { status: 'ambiguous_title', conversation_id: cid, title: before.title, usage };
      }
    }

    const result = {
      status: 'preview',
      conversation_id: cid,
      action: validated.action,
      title: validated.title,
      body: validated.body,
      category: validated.category,
      icon_id: validated.iconId,
      emoji: validated.emoji,
      color: validated.color,
      attention: validated.attention,
      reason: validated.reason,
      previous_title: before.title,
      read_backend: conv.read_backend || '',
      usage,
      ...(skippedTurns > 0 ? { skip_reason: 'confirmation_only' } : {}),
    };

    if (!apply) return result;

    // Optimistic lock re-check before writing
    if (!force) {
      if (!loadConfig(dataDir).enabled) return { status: 'disabled', conversation_id: cid };
      const freshState = readJsonFile(stateFile, {});
      if (freshState.locked) return { status: 'locked', conversation_id: cid };
      if (early && (freshState.early_named || freshState.last_generated_title)) {
        return { status: 'stale_result', conversation_id: cid, title: freshState.last_seen_title || '' };
      }
    }
    const afterConv = await backend.read(cid, { transcriptPath, workspacePaths, cwd });
    if (afterConv.archived) return { status: 'archived', conversation_id: cid };
    if (afterConv.is_subagent) return { status: 'subagent_skipped', conversation_id: cid };
    const after = buildSnapshot(afterConv, config, { appDir: backend.appDir });
    if (early) {
      // In early mode, native auto-summary arriving or transcript advancing is expected;
      // only abort if the user manually wrote annotations.title or Stop already formatted it.
      if (!force) {
        if (afterConv.has_annotation_title && after.title && after.title !== afterConv.raw_auto_summary) {
          return { status: 'manual_title', conversation_id: cid, title: after.title };
        }
        if (isFormattedTitle(after.title, registry, config.icons?.mode)) {
          return { status: 'stale_result', conversation_id: cid, title: after.title };
        }
      }
    } else if (!force && (after.title !== before.title || after.fingerprint !== before.fingerprint)) {
      return { status: 'stale_result', conversation_id: cid, title: after.title };
    }

    Object.assign(state, {
      last_seen_title: early ? after.title : before.title,
      last_turn_id: early ? null : before.latestId,
      last_assistant_step_index: early ? null : before.lastAssistantStepIndex,
      scope_key: before.scopeKey,
      updated_at: Math.floor(Date.now() / 1000),
      policy_version: POLICY_VERSION,
      confirmation_skips: skippedTurns > 0 ? (state.confirmation_skips || 0) + skippedTurns : 0,
      ...(early ? { early_named: true } : {}),
    });

    const baselineTitle = early ? after.title : before.title;
    if (validated.action === 'rename' && validated.title !== baselineTitle) {
      const prevIcon = readIconMap(dataDir)[cid] || null;
      state.pending_title = validated.title;
      atomicWriteJson(stateFile, state);

      const writeBackend = await backend.rename(cid, validated.title, {
        allowDiskFallback: config.allowDiskFallback !== false,
      });

      state.last_seen_title = validated.title;
      state.last_generated_title = validated.title;
      state.last_category = validated.category;
      state.last_icon_id = validated.iconId;
      state.last_attention = validated.attention;
      delete state.pending_title;

      const iconMap = await updateIconMapSafe(dataDir, cid, {
        category: validated.category,
        iconId: validated.iconId,
        emoji: validated.emoji,
        color: validated.color,
        attention: validated.attention,
      });
      if (onIconUpdated) {
        try { await onIconUpdated(iconMap); } catch {}
      }

      recordHistory(dataDir, {
        type: 'rename',
        conversation_id: cid,
        batch_id: batchId,
        previous_title: baselineTitle,
        new_title: validated.title,
        previous_icon: prevIcon,
        new_icon: iconMap[cid],
        write_backend: writeBackend,
        reason: early ? `[首轮抢跑] ${validated.reason}` : validated.reason,
      });

      result.status = 'renamed';
      result.write_backend = writeBackend;
      if (early) result.phase = 'early';
    } else {
      result.status = 'kept';
      state.last_attention = validated.attention;
      if (reclassify || !readIconMap(dataDir)[cid]) {
        state.last_category = validated.category;
        state.last_icon_id = validated.iconId;
        const iconMap = await updateIconMapSafe(dataDir, cid, {
          category: validated.category,
          iconId: validated.iconId,
          emoji: validated.emoji,
          color: validated.color,
          attention: validated.attention,
        });
        if (onIconUpdated) {
          try { await onIconUpdated(iconMap); } catch {}
        }
      }
    }

    if (!early) {
      state.last_fingerprint = before.fingerprint;
    }
    atomicWriteJson(stateFile, state);
    recordAudit(dataDir, cid, result);
    return result;
  }, { waitMs });

  if (!locked.acquired) return { status: 'busy', conversation_id: cid };
  return locked.value;
}

export async function undoRename({ backend, dataDir, config, conversationId = null, batchId = null, onIconUpdated = null }) {
  const history = readHistory(dataDir, { conversationId: conversationId ? assertValidConversationId(conversationId) : null, batchId, limit: 500 });
  const targets = [];

  if (batchId) {
    const seen = new Set();
    for (let i = history.length - 1; i >= 0; i--) {
      const item = history[i];
      if (item.type === 'rename' && item.batch_id === batchId && !seen.has(item.conversation_id)) {
        seen.add(item.conversation_id);
        targets.push(item);
      }
    }
  } else if (conversationId) {
    const cid = assertValidConversationId(conversationId);
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].type === 'rename' && history[i].conversation_id === cid) {
        targets.push(history[i]);
        break;
      }
    }
  } else {
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].type === 'rename') {
        targets.push(history[i]);
        break;
      }
    }
  }

  if (!targets.length) {
    return { status: 'nothing_to_undo', restored: 0, items: [] };
  }

  const restored = [];
  for (const entry of targets) {
    const cid = entry.conversation_id;
    const prevTitle = String(entry.previous_title || '');
    const writeBackend = await backend.rename(cid, prevTitle, {
      allowDiskFallback: config.allowDiskFallback !== false,
    });
    const stateFile = threadStatePath(dataDir, cid);
    const st = readJsonFile(stateFile, {});
    st.last_seen_title = prevTitle;
    delete st.last_fingerprint;
    delete st.pending_title;
    atomicWriteJson(stateFile, st);

    const iconMap = await updateIconMapSafe(dataDir, cid, entry.previous_icon || null);
    if (onIconUpdated) {
      try { await onIconUpdated(iconMap); } catch {}
    }

    recordHistory(dataDir, {
      type: 'undo',
      conversation_id: cid,
      reverted_from: entry.new_title,
      restored_title: prevTitle,
      batch_id: batchId,
      write_backend: writeBackend,
    });
    restored.push({ conversation_id: cid, restored_title: prevTitle, write_backend: writeBackend });
  }

  return {
    status: 'undone',
    restored: restored.length,
    items: restored,
  };
}

export function buildStatusSummary(dataDir, config, { sidecarHeartbeatPath = null } = {}) {
  const threadsDir = path.join(dataDir, 'threads');
  const tracked = fs.existsSync(threadsDir)
    ? fs.readdirSync(threadsDir).filter(f => f.endsWith('.json')).length
    : 0;
  const iconCount = Object.keys(readIconMap(dataDir)).length;
  let sidecar = { running: false };
  if (sidecarHeartbeatPath && fs.existsSync(sidecarHeartbeatPath)) {
    try {
      const hb = readJsonFile(sidecarHeartbeatPath, {});
      const fresh = Date.now() - Number(hb.heartbeatAt || 0) < 20_000;
      sidecar = { running: fresh, ...hb };
    } catch {}
  }
  return {
    data_dir: dataDir,
    tracked_conversations: tracked,
    icon_mappings: iconCount,
    sidecar,
    recent_events: readRecentAudit(dataDir, 8),
  };
}
