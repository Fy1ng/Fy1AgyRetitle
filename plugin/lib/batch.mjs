import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isIgnoredWorkspace } from './config.mjs';
import { processConversation, threadStatePath } from './engine.mjs';
import { readJsonFile, sleep } from './lock.mjs';
import { readTranscriptTurns } from './transcript.mjs';
import { isFormattedTitle } from './validator.mjs';

/**
 * Scan historical top-level conversations and identify safe retitling candidates.
 * Uses CDP Redux summaries (summary vs annotations.title) when online, and disk heuristics when offline,
 * so manually renamed conversations are protected by default.
 */
export async function scanHistoricalCandidates({
  backend,
  dataDir,
  config,
  registry,
  limit = 50,
  unformattedOnly = true,
  includeManual = false,
  projectId = '',
}) {
  const dbRows = backend.listTopLevelConversations({ limit: Math.max(limit * 4, 200), projectId });
  let cdpMap = null;
  if (backend.cdp?.listSummaries) {
    try {
      cdpMap = await backend.cdp.listSummaries();
    } catch {
      cdpMap = null;
    }
  }

  const candidates = [];
  const skipped = {
    archived: 0,
    locked: 0,
    manual: 0,
    already_formatted: 0,
    ignored_workspace: 0,
    empty_transcript: 0,
  };

  for (const row of dbRows) {
    if (candidates.length >= limit) break;
    const cdpEntry = cdpMap?.[row.id] || null;
    const archived = Boolean(row.archived || cdpEntry?.archived);
    if (archived) {
      skipped.archived++;
      continue;
    }
    if (isIgnoredWorkspace(config, row.cwd, row.workspaces)) {
      skipped.ignored_workspace++;
      continue;
    }

    const state = readJsonFile(threadStatePath(dataDir, row.id), {});
    if (state.locked) {
      skipped.locked++;
      continue;
    }

    const currentTitle = (cdpEntry?.annotationTitle || cdpEntry?.summary || row.title || '').trim();
    const formatted = isFormattedTitle(currentTitle, registry, config.icons?.mode);
    if (unformattedOnly && formatted) {
      skipped.already_formatted++;
      continue;
    }

    // Manual rename detection for untouched historical chats:
    // If CDP shows annotations.title differs from auto-generated summary AND we never generated it,
    // treat as user-authored manual title unless includeManual is explicitly true.
    const pluginOwned = Boolean(state.last_generated_title && state.last_generated_title === currentTitle);
    const hasManualOnline = Boolean(
      cdpEntry?.annotationTitle &&
      cdpEntry?.summary &&
      cdpEntry.annotationTitle !== cdpEntry.summary &&
      !pluginOwned
    );
    const hasManualOffline = Boolean(
      !cdpEntry &&
      row.hasPbtxtTitle &&
      row.dbTitle &&
      row.pbtxtTitle &&
      row.pbtxtTitle !== row.dbTitle &&
      !pluginOwned
    );
    if (!includeManual && (hasManualOnline || hasManualOffline)) {
      skipped.manual++;
      continue;
    }

    const tpath = backend.transcriptPath(row.id);
    if (!fs.existsSync(tpath)) {
      skipped.empty_transcript++;
      continue;
    }
    const turns = readTranscriptTurns(tpath);
    const hasUserMsg = turns.some(t => (t.messages || []).some(m => m.role === 'user' && m.text));
    if (!hasUserMsg) {
      skipped.empty_transcript++;
      continue;
    }

    candidates.push({
      id: row.id,
      current_title: currentTitle,
      cwd: row.cwd,
      project_id: row.projectId,
      last_modified_time: row.lastModifiedTime,
      turn_count: turns.length,
      formatted,
    });
  }

  return {
    total_scanned: dbRows.length,
    eligible: candidates.length,
    skipped,
    candidates,
  };
}

export async function runBatchRetitle({
  backend,
  generator,
  dataDir,
  config,
  registry,
  apply = false,
  limit = 20,
  unformattedOnly = true,
  includeManual = false,
  projectId = '',
  concurrency = 3,
  delayMs = 150,
  onIconUpdated = null,
  onProgress = null,
}) {
  const scan = await scanHistoricalCandidates({
    backend,
    dataDir,
    config,
    registry,
    limit,
    unformattedOnly,
    includeManual,
    projectId,
  });

  const batchId = `batch-${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomBytes(2).toString('hex')}`;
  let backupDir = null;
  if (apply && scan.candidates.length > 0) {
    backupDir = backend.createBackupSnapshot(path.join(dataDir, 'backups'), batchId);
  }

  const workerCount = Math.max(1, Math.min(6, Number.isInteger(concurrency) ? concurrency : 3));
  const batchConfig = {
    ...config,
    maxParallelWorkers: Math.max(config.maxParallelWorkers || 2, workerCount),
  };

  const items = new Array(scan.candidates.length);
  const counts = { renamed: 0, preview: 0, kept: 0, skipped: 0, errors: 0 };
  let nextIdx = 0;
  let doneCount = 0;

  async function runWorker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= scan.candidates.length) return;
      const cand = scan.candidates[idx];
      let res;
      try {
        res = await processConversation({
          backend,
          generator,
          conversationId: cand.id,
          dataDir,
          config: batchConfig,
          registry,
          apply,
          fromHook: false,
          batchId,
          force: false,
          reclassify: !unformattedOnly,
          cwd: cand.cwd,
          onIconUpdated,
        });
        if (res.status === 'renamed') counts.renamed++;
        else if (res.status === 'preview') counts.preview++;
        else if (res.status === 'kept' || res.status === 'unchanged') counts.kept++;
        else counts.skipped++;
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
