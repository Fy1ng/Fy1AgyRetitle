#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  backfillDonePrefix,
  clearAllAttention,
  runBatchAttentionScan,
  setConversationAttention,
} from '../lib/attention.mjs';
import { runBatchRetitle, scanHistoricalCandidates } from '../lib/batch.mjs';
import { createCdpBridge, readDebugPort } from '../lib/cdp.mjs';
import { loadConfig, redactConfig, resolveOpenAiApiKey, saveConfigPatch } from '../lib/config.mjs';
import {
  assertValidConversationId,
  buildStatusSummary,
  processConversation,
  threadStatePath,
  undoRename,
} from '../lib/engine.mjs';
import { loadIconRegistry } from '../lib/icons.mjs';
import { buildUsageReport, readHistory } from '../lib/ledger.mjs';
import { AgyAcpClient } from '../lib/llm/agy-acp.mjs';
import { findAgyBinary } from '../lib/llm/agy-cli.mjs';
import { findCodexBinary } from '../lib/llm/codex-cli.mjs';
import { generateAttentionAssessment, generateCandidate } from '../lib/llm/router.mjs';
import { atomicWriteJson, readJsonFile } from '../lib/lock.mjs';
import { devToolsPortFile, findAgyNode, layoutPaths, pluginRootDir } from '../lib/paths.mjs';
import { AntigravityStorage } from '../lib/storage.mjs';
import { buildSnapshot } from '../lib/transcript.mjs';

const PLUGIN_ROOT = pluginRootDir(new URL('../lib/paths.mjs', import.meta.url).href);

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const positional = [];
  const flags = {};
  for (let i = 0; i < rest.length; i++) {
    const tok = rest[i];
    if (tok.startsWith('--')) {
      const key = tok.slice(2);
      const next = rest[i + 1];
      if (!next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      positional.push(tok);
    }
  }
  return { command, positional, flags };
}

function outJson(obj) {
  process.stdout.write(`${JSON.stringify(obj, null, 2)}\n`);
}

async function createLiveBackend(paths, { connectCdp = false } = {}) {
  let cdp = null;
  if (connectCdp) {
    cdp = createCdpBridge({ disposeOnStop: false });
    try { await cdp.pollOnce(); } catch {}
    if (!cdp.health().connected) {
      await cdp.stop();
      cdp = null;
    }
  }
  const backend = new AntigravityStorage({ dataRoot: paths.appDir, cdpBridge: cdp });
  return {
    backend,
    async close() {
      if (cdp) await cdp.stop();
    },
  };
}

async function cmdDoctor(paths, config, registry, flags) {
  let agyBin = null;
  let agyOk = false;
  try {
    agyBin = findAgyBinary(config.agy?.bin || null);
    agyOk = true;
  } catch {}

  let codexBin = null;
  try { codexBin = findCodexBinary(config.codex?.bin || null); } catch {}

  const portFile = devToolsPortFile();
  const cdpPort = readDebugPort(portFile);
  const { backend, close } = await createLiveBackend(paths, { connectCdp: Boolean(cdpPort) });
  try {
    const status = buildStatusSummary(paths.dataDir, config, { sidecarHeartbeatPath: paths.sidecarHeartbeatPath });
    const report = {
      platform: process.platform,
      node: process.version,
      agy_node: findAgyNode(),
      plugin_root: PLUGIN_ROOT,
      data_dir: paths.dataDir,
      app_data_dir: paths.appDir,
      hooks_file_exists: fs.existsSync(path.join(PLUGIN_ROOT, 'hooks.json')),
      sidecar_file_exists: fs.existsSync(path.join(PLUGIN_ROOT, 'sidecars', 'retitle', 'sidecar.json')),
      db_exists: fs.existsSync(paths.summariesDbPath),
      rpc_env_present: backend.rpc.available,
      cdp_port_file: portFile,
      cdp_port_detected: cdpPort,
      cdp_connected: Boolean(backend.cdp?.health().connected),
      sidecar_running: Boolean(status.sidecar?.running),
      sidecar_acp_ready: Boolean(status.sidecar?.acp?.ready),
      agy_bin: agyBin,
      agy_ok: agyOk,
      agy_transport: config.agy?.transport || 'auto',
      codex_bin: codexBin,
      openai_api_key_present: Boolean(resolveOpenAiApiKey(config)),
      icon_catalog: {
        categories: registry.categoryIds.length,
        tech: registry.techIds.length,
        mode: config.icons?.mode,
      },
      config: redactConfig(config),
    };

    const targetId = flags.conversation || process.env.ANTIGRAVITY_CONVERSATION_ID || null;
    if (targetId) {
      const cid = assertValidConversationId(targetId);
      const conv = await backend.read(cid);
      const snap = buildSnapshot(conv, config, { appDir: paths.appDir });
      report.conversation = {
        id: cid,
        title: conv.name,
        archived: conv.archived,
        is_subagent: conv.is_subagent,
        read_backend: conv.read_backend,
        turn_count: snap.turnCount,
        has_messages: snap.hasMessages,
        project_hint: snap.projectHint,
      };
    }
    outJson(report);
  } finally {
    await close();
  }
}

async function main() {
  const { command, positional, flags } = parseArgs(process.argv.slice(2));
  const paths = layoutPaths();
  const registry = loadIconRegistry(PLUGIN_ROOT);

  if (!command || command === 'help' || command === '--help') {
    outJson({
      usage: 'node cli.mjs <command> [options]',
      commands: [
        'doctor [--conversation <uuid>]',
        'status',
        'usage [--days 30]',
        'icons',
        'history [--limit 20]',
        'scan [--limit 50] [--all] [--include-manual]',
        'rename [uuid] [--apply] [--force]',
        'batch [--apply] [--limit 20] [--all] [--include-manual] [--project <id>]',
        'attention [--apply] [--limit 500] [--concurrency 4] [--skip-manual] [--project <id>] | attention --backfill-done [--dry-run] | attention --done <uuid> | attention --clear <uuid> [--strip] | attention --clear-all [--strip] | attention --set <uuid> <done|awaiting_confirmation|incomplete|none>',
        'undo [uuid] [--batch <batchId>]',
        'lock [uuid] | unlock [uuid]',
        'pause | resume',
        'configure [--provider agy|openai|codex] [--model <m>] [--base-url <url>] [--api-key-env <ENV>] [--icon-mode svg_overlay|emoji_only|svg_only] [--early-naming on|off] [--agy-transport auto|acp|print] [--attention on|off] [--attention-strictness strict|relaxed] [--sidebar-inbox on|off] [--include-unread on|off] [--inbox-sort attention_first|recent|status_group] [--ignore-unread-project <name>] [--unignore-unread-project <name>] [--auto-backfill on|off] [--agy-bin <path>]',
      ],
    });
    return;
  }

  let config = loadConfig(paths.dataDir);

  if (command === 'doctor') {
    await cmdDoctor(paths, config, registry, flags);
    return;
  }

  if (command === 'status') {
    outJson({
      config: redactConfig(config),
      ...buildStatusSummary(paths.dataDir, config, { sidecarHeartbeatPath: paths.sidecarHeartbeatPath }),
    });
    return;
  }

  if (command === 'usage') {
    const days = Number(flags.days || 30);
    outJson(buildUsageReport(paths.dataDir, Number.isFinite(days) ? days : 30));
    return;
  }

  if (command === 'icons') {
    outJson({
      mode: config.icons?.mode,
      categories: Object.entries(registry.categories).map(([id, m]) => ({ id, emoji: m.emoji, label: m.label, color: m.color })),
      tech: Object.entries(registry.tech).map(([id, m]) => ({ id, category: m.category, color: m.color })),
    });
    return;
  }

  if (command === 'history') {
    const limit = Number(flags.limit || 20);
    outJson({ items: readHistory(paths.dataDir, { limit: Number.isFinite(limit) ? limit : 20 }) });
    return;
  }

  if (command === 'pause' || command === 'resume') {
    const next = saveConfigPatch(paths.dataDir, { enabled: command === 'resume' });
    outJson(redactConfig(next));
    return;
  }

  if (command === 'configure') {
    const patch = {};
    if (flags.provider) patch.provider = String(flags.provider);
    if (flags.model) {
      const targetProvider = String(flags.provider || config.provider);
      patch[targetProvider] = { ...(patch[targetProvider] || {}), model: String(flags.model) };
    }
    if (flags['base-url']) {
      patch.openai = { ...(patch.openai || {}), baseUrl: String(flags['base-url']) };
    }
    if (flags['api-key-env']) {
      patch.openai = { ...(patch.openai || {}), apiKeyEnv: String(flags['api-key-env']) };
    }
    if (flags['agy-bin']) {
      const resolved = findAgyBinary(String(flags['agy-bin']));
      patch.agy = { ...(patch.agy || {}), bin: resolved };
    }
    if (flags['agy-transport']) {
      patch.agy = { ...(patch.agy || {}), transport: String(flags['agy-transport']) };
    }
    if (flags['icon-mode']) {
      patch.icons = { ...(patch.icons || {}), mode: String(flags['icon-mode']) };
    }
    if (flags.attention !== undefined) {
      const on = ['on', 'true', '1', true].includes(flags.attention);
      patch.attention = { ...(patch.attention || {}), enabled: on };
    }
    if (flags['attention-strictness']) {
      patch.attention = { ...(patch.attention || {}), strictness: String(flags['attention-strictness']) };
    }
    if (flags['sidebar-inbox'] !== undefined) {
      const on = ['on', 'true', '1', true].includes(flags['sidebar-inbox']);
      patch.sidebarInbox = { ...(patch.sidebarInbox || {}), enabled: on };
    }
    if (flags['include-unread'] !== undefined) {
      const on = ['on', 'true', '1', true].includes(flags['include-unread']);
      patch.sidebarInbox = { ...(patch.sidebarInbox || {}), includeUnread: on };
    }
    if (flags['inbox-sort']) {
      patch.sidebarInbox = { ...(patch.sidebarInbox || {}), sortMode: String(flags['inbox-sort']) };
    }
    if (flags['ignore-unread-project'] || flags['unignore-unread-project']) {
      const norm = s => String(s || '').trim().toLowerCase();
      let list = Array.isArray(config.sidebarInbox?.ignoredProjects) ? [...config.sidebarInbox.ignoredProjects] : [];
      if (flags['ignore-unread-project']) {
        const add = String(flags['ignore-unread-project']).trim();
        if (add && !list.some(x => norm(x) === norm(add))) list.push(add);
      }
      if (flags['unignore-unread-project']) {
        const rem = norm(flags['unignore-unread-project']);
        list = list.filter(x => norm(x) !== rem);
      }
      patch.sidebarInbox = { ...(patch.sidebarInbox || {}), ignoredProjects: list };
    }
    if (flags['early-naming'] !== undefined) {
      patch.earlyNaming = ['on', 'true', '1', true].includes(flags['early-naming']);
    }
    if (flags['auto-backfill'] !== undefined) {
      const on = ['on', 'true', '1', true].includes(flags['auto-backfill']);
      patch.autoBackfill = { enabled: on };
    }
    if (flags['daily-limit']) {
      patch.autoBackfill = { ...(patch.autoBackfill || {}), dailyLimit: Number(flags['daily-limit']) };
    }
    const next = saveConfigPatch(paths.dataDir, patch);
    outJson(redactConfig(next));
    return;
  }

  const { backend, close } = await createLiveBackend(paths, { connectCdp: true });
  const useBatchAcp =
    (command === 'batch' || (command === 'attention' && !flags['backfill-done'] && !flags['clear-all'] && !flags.done && !flags.clear && !flags.set)) &&
    config.provider === 'agy' &&
    (config.agy?.transport || 'auto') !== 'print';
  const acpClient = useBatchAcp ? new AgyAcpClient({ dataDir: paths.dataDir }) : null;
  try {
    const generator = (ctx, opts) => generateCandidate({
      dataDir: paths.dataDir,
      conversationId: opts?.conversationId || 'batch',
      config,
      context: ctx,
      registry,
      pluginRoot: PLUGIN_ROOT,
      beforeModel: opts?.beforeModel,
      acpClient,
    });

    if (command === 'scan') {
      const scan = await scanHistoricalCandidates({
        backend,
        dataDir: paths.dataDir,
        config,
        registry,
        limit: Number(flags.limit || 50),
        unformattedOnly: !flags.all,
        includeManual: Boolean(flags['include-manual']),
        projectId: String(flags.project || ''),
      });
      outJson(scan);
      return;
    }

    if (command === 'batch') {
      const defaultLimit = flags.all ? 500 : 20;
      const concurrency = Number(flags.concurrency || 3);
      const res = await runBatchRetitle({
        backend,
        generator,
        dataDir: paths.dataDir,
        config,
        registry,
        apply: Boolean(flags.apply),
        limit: Number(flags.limit || defaultLimit),
        unformattedOnly: !flags.all,
        includeManual: Boolean(flags['include-manual']),
        projectId: String(flags.project || ''),
        concurrency: Number.isFinite(concurrency) ? concurrency : 3,
        onProgress: flags.quiet ? null : ({ done, total, result }) => {
          const tag = result.status === 'renamed'
            ? `${result.previous_title} => ${result.title} [${result.icon_id}]`
            : `${result.status}${result.title ? `: ${result.title}` : ''}${result.message ? `: ${result.message}` : ''}`;
          process.stderr.write(`[${done}/${total}] ${tag}\n`);
        },
      });
      outJson(res);
      return;
    }

    if (command === 'attention') {
      if (flags['backfill-done']) {
        const res = await backfillDonePrefix({
          backend,
          dataDir: paths.dataDir,
          config,
          registry,
          apply: !flags['dry-run'],
          limit: Number(flags.limit || 500),
          includeUnformatted: Boolean(flags['include-unformatted']),
        });
        outJson(res);
        return;
      }
      if (flags['clear-all']) {
        const res = await clearAllAttention({
          backend,
          dataDir: paths.dataDir,
          config,
          registry,
          apply: !flags['dry-run'],
          strip: Boolean(flags.strip),
          limit: Number(flags.limit || 500),
        });
        outJson(res);
        return;
      }
      if (flags.done) {
        const targetId = typeof flags.done === 'string'
          ? flags.done
          : (positional[0] || process.env.ANTIGRAVITY_CONVERSATION_ID || '');
        const res = await setConversationAttention({
          backend,
          dataDir: paths.dataDir,
          config,
          registry,
          conversationId: targetId,
          attention: 'done',
          reason: '手动标记为已完成',
          apply: !flags['dry-run'],
          isManual: true,
        });
        outJson(res);
        return;
      }
      if (flags.clear) {
        const targetId = typeof flags.clear === 'string'
          ? flags.clear
          : (positional[0] || process.env.ANTIGRAVITY_CONVERSATION_ID || '');
        const targetState = flags.strip ? 'none' : (config.attention?.enabled !== false ? 'done' : 'none');
        const res = await setConversationAttention({
          backend,
          dataDir: paths.dataDir,
          config,
          registry,
          conversationId: targetId,
          attention: targetState,
          reason: flags.strip ? '手动移除状态前缀' : '手动标记为已完成',
          apply: !flags['dry-run'],
          isManual: true,
        });
        outJson(res);
        return;
      }
      if (flags.set) {
        const targetId = typeof flags.set === 'string' && positional.length >= 1
          ? flags.set
          : (positional[0] || process.env.ANTIGRAVITY_CONVERSATION_ID || '');
        const targetState = typeof flags.set === 'string' && positional.length >= 1
          ? positional[0]
          : (positional[1] || String(flags.set));
        const res = await setConversationAttention({
          backend,
          dataDir: paths.dataDir,
          config,
          registry,
          conversationId: targetId,
          attention: targetState,
          reason: '手动设置待办标记',
          apply: !flags['dry-run'],
          isManual: true,
        });
        outJson(res);
        return;
      }
      const concurrency = Number(flags.concurrency || 4);
      const res = await runBatchAttentionScan({
        backend,
        assessor: (payload, opts) => generateAttentionAssessment({
          dataDir: paths.dataDir,
          conversationId: opts?.conversationId || 'attention',
          config,
          payload,
          pluginRoot: PLUGIN_ROOT,
          acpClient,
        }),
        dataDir: paths.dataDir,
        config,
        registry,
        apply: Boolean(flags.apply),
        limit: Number(flags.limit || 500),
        includeManual: flags['skip-manual'] ? false : true,
        projectId: String(flags.project || ''),
        concurrency: Number.isFinite(concurrency) ? concurrency : 4,
        onProgress: flags.quiet ? null : ({ done, total, result }) => {
          const tag = (result.status === 'marked' || result.status === 'cleared' || result.status === 'preview')
            ? `[${result.attention}] ${result.previous_title || ''} => ${result.title}`
            : `${result.status}${result.attention ? ` (${result.attention})` : ''}${result.message ? `: ${result.message}` : ''}`;
          process.stderr.write(`[${done}/${total}] ${tag}\n`);
        },
      });
      outJson(res);
      return;
    }

    if (command === 'undo') {
      const targetCid = positional[0] || null;
      const batchId = flags.batch ? String(flags.batch) : null;
      const res = await undoRename({
        backend,
        dataDir: paths.dataDir,
        config,
        conversationId: targetCid,
        batchId,
      });
      outJson(res);
      return;
    }

    const cid = assertValidConversationId(positional[0] || process.env.ANTIGRAVITY_CONVERSATION_ID || '');

    if (command === 'lock' || command === 'unlock') {
      const stPath = threadStatePath(paths.dataDir, cid);
      const st = readJsonFile(stPath, {});
      const conv = await backend.read(cid);
      st.locked = command === 'lock';
      st.lock_reason = '用户设置';
      st.last_seen_title = conv.name || '';
      delete st.last_fingerprint;
      delete st.pending_title;
      atomicWriteJson(stPath, st);
      outJson({ status: command, conversation_id: cid, title: st.last_seen_title });
      return;
    }

    if (command === 'rename') {
      const res = await processConversation({
        backend,
        generator: (ctx, opts) => generateCandidate({
          dataDir: paths.dataDir,
          conversationId: cid,
          config,
          context: ctx,
          registry,
          pluginRoot: PLUGIN_ROOT,
          beforeModel: opts?.beforeModel,
        }),
        conversationId: cid,
        dataDir: paths.dataDir,
        config,
        registry,
        apply: Boolean(flags.apply),
        fromHook: false,
        force: Boolean(flags.force),
      });
      outJson(res);
      return;
    }

    throw new Error(`Unknown command: ${command}`);
  } finally {
    if (acpClient) {
      try { await acpClient.close(); } catch {}
    }
    await close();
  }
}

main().catch(err => {
  outJson({
    status: 'error',
    error_type: err?.name || 'Error',
    message: String(err?.message || err).slice(0, 400),
  });
  process.exitCode = 1;
});
