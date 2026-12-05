import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setConversationAttention } from '../../lib/attention.mjs';
import { scanHistoricalCandidates } from '../../lib/batch.mjs';
import { createCdpBridge } from '../../lib/cdp.mjs';
import { loadConfig, saveConfigPatch, updateProjectMuteList } from '../../lib/config.mjs';
import { processConversation } from '../../lib/engine.mjs';
import { loadIconRegistry, resolveIconSpec } from '../../lib/icons.mjs';
import { readIconMap, recordAudit } from '../../lib/ledger.mjs';
import { AgyAcpClient } from '../../lib/llm/agy-acp.mjs';
import { generateCandidate } from '../../lib/llm/router.mjs';
import { atomicWriteJson, readJsonFile } from '../../lib/lock.mjs';
import { layoutPaths, pluginRootDir } from '../../lib/paths.mjs';
import { AntigravityStorage } from '../../lib/storage.mjs';

const PLUGIN_ROOT = pluginRootDir(new URL('../../lib/paths.mjs', import.meta.url).href);
const VERSION = process.env.FY1_AGY_RETITLE_VERSION || '0.4.0';

export function buildOverlayPayload(dataDir, registry) {
  const config = loadConfig(dataDir);
  const rawMap = readIconMap(dataDir);
  const resolvedMap = {};
  for (const [cid, entry] of Object.entries(rawMap)) {
    const spec = resolveIconSpec(registry, {
      category: entry?.category || 'chat',
      icon: entry?.iconId || '',
      customEmojis: config.icons?.customEmojis,
      customSvgMap: config.icons?.customSvgMap,
    });
    resolvedMap[cid] = {
      iconId: spec.iconId,
      svg: spec.svg,
      color: entry?.color || spec.color,
      fill: spec.fill,
      emoji: spec.emoji,
      attention: entry?.attention || 'none',
    };
  }
  const emojiSpecs = {};
  for (const [catId, meta] of Object.entries(registry.categories)) {
    const spec = resolveIconSpec(registry, {
      category: catId,
      customEmojis: config.icons?.customEmojis,
      customSvgMap: config.icons?.customSvgMap,
    });
    const entry = { iconId: spec.iconId, svg: spec.svg, color: spec.color, fill: spec.fill };
    if (spec.emoji) {
      emojiSpecs[spec.emoji] = entry;
      emojiSpecs[spec.emoji.replace(/\uFE0F/g, '')] = entry;
    }
    if (meta.emoji) {
      emojiSpecs[meta.emoji] = entry;
      emojiSpecs[meta.emoji.replace(/\uFE0F/g, '')] = entry;
    }
  }
  // Also map legacy oil-agy-title 🧩 to plugin vector icon
  if (!emojiSpecs['🧩']) {
    const plug = resolveIconSpec(registry, { category: 'plugin' });
    emojiSpecs['🧩'] = { iconId: plug.iconId, svg: plug.svg, color: plug.color, fill: plug.fill };
  }
  return {
    enabled: config.enabled,
    mode: config.icons?.mode || 'svg_overlay',
    attentionEnabled: config.attention?.enabled !== false,
    sidebarInbox: {
      enabled: config.sidebarInbox?.enabled !== false,
      includeUnread: config.sidebarInbox?.includeUnread !== false,
      sortMode: config.sidebarInbox?.sortMode || 'recent',
      ignoredProjects: Array.isArray(config.sidebarInbox?.ignoredProjects) ? config.sidebarInbox.ignoredProjects : [],
      maxHeightPx: config.sidebarInbox?.maxHeightPx || 220,
    },
    projectUnread: {
      mutedProjects: Array.isArray(config.projectUnread?.mutedProjects) ? config.projectUnread.mutedProjects : [],
      muteMode: config.projectUnread?.muteMode === 'hide_dot' ? 'hide_dot' : 'auto_read',
      respectManualUnread: config.projectUnread?.respectManualUnread !== false,
    },
    iconMap: resolvedMap,
    emojiSpecs,
  };
}

export function applyProjectMuteAction(dataDir, ev) {
  if (!ev || (ev.type !== 'mute_project_unread' && ev.type !== 'unmute_project_unread')) {
    return null;
  }
  const projectId = String(ev.projectId || '').trim();
  const projectName = String(ev.projectName || ev.project || '').trim();
  if (!projectId && !projectName) return null;
  const config = loadConfig(dataDir);
  const nextList = updateProjectMuteList(config.projectUnread?.mutedProjects, {
    projectId,
    projectName,
    muted: ev.type === 'mute_project_unread',
  });
  return saveConfigPatch(dataDir, { projectUnread: { mutedProjects: nextList } });
}

export async function startSidecar() {
  const paths = layoutPaths();
  const registry = loadIconRegistry(PLUGIN_ROOT);
  fs.mkdirSync(paths.queueDir, { recursive: true });
  fs.mkdirSync(paths.runtimeDir, { recursive: true });

  const seenActions = new Set();
  let backend = null;
  let pushIcons = async () => {};

  const handleUserAction = async ev => {
    if (!ev || !ev.type) return;
    if (ev.actionId) {
      if (seenActions.has(ev.actionId)) return;
      seenActions.add(ev.actionId);
      if (seenActions.size > 300) {
        const first = seenActions.values().next().value;
        seenActions.delete(first);
      }
    }
    try {
      const config = loadConfig(paths.dataDir);
      if (ev.type === 'mute_project_unread' || ev.type === 'unmute_project_unread') {
        const updated = applyProjectMuteAction(paths.dataDir, ev);
        if (updated) await pushIcons();
        return;
      }
      if (ev.type === 'ignore_unread_project' || ev.type === 'unignore_unread_project') {
        const target = String(ev.project || '').trim();
        if (!target) return;
        const current = Array.isArray(config.sidebarInbox?.ignoredProjects) ? config.sidebarInbox.ignoredProjects : [];
        const norm = s => String(s || '').trim().toLowerCase();
        const key = norm(target);
        const nextList = ev.type === 'ignore_unread_project'
          ? (current.some(x => norm(x) === key) ? current : [...current, target])
          : current.filter(x => norm(x) !== key);
        saveConfigPatch(paths.dataDir, { sidebarInbox: { ignoredProjects: nextList } });
        await pushIcons();
        return;
      }
      if (ev.type !== 'set_attention' || !ev.conversationId) return;
      await setConversationAttention({
        backend,
        dataDir: paths.dataDir,
        config,
        registry,
        conversationId: ev.conversationId,
        attention: ev.attention,
        reason: '侧边栏手动切换状态',
        apply: true,
        isManual: true,
        alreadyAppliedTitle: {
          previousTitle: ev.previousTitle,
          newTitle: ev.newTitle,
        },
        writeBackendOverride: 'sidebar_click',
        onIconUpdated: pushIcons,
      });
    } catch (err) {
      recordAudit(paths.dataDir, String(ev.conversationId || 'sidebar'), {
        status: 'error',
        via: 'sidebar_click',
        message: String(err?.message || err).slice(0, 300),
      });
    }
  };

  const cdp = createCdpBridge({
    getOverlayPayload: () => buildOverlayPayload(paths.dataDir, registry),
    onUserAction: ev => { void handleUserAction(ev); },
  });
  backend = new AntigravityStorage({ dataRoot: paths.appDir, cdpBridge: cdp });
  const acpClient = new AgyAcpClient({ dataDir: paths.dataDir });

  const activeJobs = new Set();
  let stopped = false;
  let backfillDay = new Date().toISOString().slice(0, 10);
  let backfillCountToday = 0;
  let lastBackfillAt = 0;

  function shouldKeepAcpWarm(cfg) {
    return Boolean(cfg.enabled && cfg.provider === 'agy' && (cfg.agy?.transport || 'auto') !== 'print');
  }

  function writeHeartbeat() {
    try {
      const health = cdp.health();
      atomicWriteJson(paths.sidecarHeartbeatPath, {
        pid: process.pid,
        version: VERSION,
        heartbeatAt: Date.now(),
        cdpConnected: health.connected,
        windows: health.windows,
        activeJobs: activeJobs.size,
        acp: acpClient.health(),
      });
    } catch {}
  }

  pushIcons = async () => {
    try {
      await cdp.pushOverlayState(buildOverlayPayload(paths.dataDir, registry));
    } catch {}
  };

  async function processQueueFile(fileName) {
    const fullPath = path.join(paths.queueDir, fileName);
    let payload;
    try {
      payload = readJsonFile(fullPath, null);
    } catch {
      try { fs.unlinkSync(fullPath); } catch {}
      return;
    }
    if (!payload?.conversationId) {
      try { fs.unlinkSync(fullPath); } catch {}
      return;
    }

    const cid = String(payload.conversationId).toLowerCase();
    // Leave newer Stop/early queue file intact until current job finishes, then drainQueue picks it up!
    if (activeJobs.has(cid)) return;
    try { fs.unlinkSync(fullPath); } catch {}
    activeJobs.add(cid);
    try {
      const config = loadConfig(paths.dataDir);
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
          acpClient: shouldKeepAcpWarm(config) ? acpClient : null,
        }),
        conversationId: cid,
        dataDir: paths.dataDir,
        config,
        registry,
        apply: true,
        fromHook: true,
        early: payload.phase === 'early',
        lastUserInput: payload.lastUserInput || '',
        transcriptPath: payload.transcriptPath || null,
        workspacePaths: payload.workspacePaths || null,
        cwd: payload.cwd || null,
        onIconUpdated: pushIcons,
      });
      if (res.status !== 'renamed' && res.status !== 'kept') {
        recordAudit(paths.dataDir, cid, { ...res, via: 'sidecar', phase: payload.phase || 'stop' });
      }
    } catch (err) {
      recordAudit(paths.dataDir, cid, {
        status: 'error',
        via: 'sidecar',
        phase: payload.phase || 'stop',
        message: String(err?.message || err).slice(0, 300),
      });
    } finally {
      activeJobs.delete(cid);
      void drainQueue();
    }
  }

  async function drainQueue() {
    if (stopped || !fs.existsSync(paths.queueDir)) return;
    let files;
    try {
      files = fs.readdirSync(paths.queueDir).filter(f => f.endsWith('.json')).sort();
    } catch {
      return;
    }
    const config = loadConfig(paths.dataDir);
    const maxParallel = config.maxParallelWorkers || 2;
    for (const f of files) {
      if (activeJobs.size >= maxParallel) break;
      void processQueueFile(f);
    }
  }

  async function maybeRunAutoBackfill() {
    if (stopped || activeJobs.size > 0) return;
    const config = loadConfig(paths.dataDir);
    if (!config.enabled || !config.autoBackfill?.enabled) return;

    const today = new Date().toISOString().slice(0, 10);
    if (today !== backfillDay) {
      backfillDay = today;
      backfillCountToday = 0;
    }
    if (backfillCountToday >= (config.autoBackfill.dailyLimit || 20)) return;
    if (Date.now() - lastBackfillAt < (config.autoBackfill.intervalSeconds || 60) * 1000) return;

    lastBackfillAt = Date.now();
    try {
      const scan = await scanHistoricalCandidates({
        backend,
        dataDir: paths.dataDir,
        config,
        registry,
        limit: 1,
        unformattedOnly: true,
        includeManual: false,
      });
      const target = scan.candidates[0];
      if (!target) return;

      activeJobs.add(target.id);
      try {
        const res = await processConversation({
          backend,
          generator: (ctx, opts) => generateCandidate({
            dataDir: paths.dataDir,
            conversationId: target.id,
            config,
            context: ctx,
            registry,
            pluginRoot: PLUGIN_ROOT,
            beforeModel: opts?.beforeModel,
            acpClient: shouldKeepAcpWarm(config) ? acpClient : null,
          }),
          conversationId: target.id,
          dataDir: paths.dataDir,
          config,
          registry,
          apply: true,
          fromHook: false,
          cwd: target.cwd,
          onIconUpdated: pushIcons,
        });
        if (res.status === 'renamed' || res.status === 'kept') {
          backfillCountToday++;
        }
      } finally {
        activeJobs.delete(target.id);
      }
    } catch {}
  }

  let queueWatcher = null;
  try {
    queueWatcher = fs.watch(paths.queueDir, () => { void drainQueue(); });
  } catch {}

  let lastIconMtime = 0;
  let lastConfigMtime = 0;
  const tick = async () => {
    if (stopped) return;
    await cdp.pollOnce();
    await drainQueue();
    try {
      const im = fs.existsSync(paths.iconMapPath) ? fs.statSync(paths.iconMapPath).mtimeMs : 0;
      const cm = fs.existsSync(paths.configPath) ? fs.statSync(paths.configPath).mtimeMs : 0;
      if (im !== lastIconMtime || cm !== lastConfigMtime) {
        lastIconMtime = im;
        lastConfigMtime = cm;
        await pushIcons();
      }
    } catch {}
    await maybeRunAutoBackfill();
    try {
      const cfg = loadConfig(paths.dataDir);
      if (!shouldKeepAcpWarm(cfg) && acpClient.health().running && acpClient.health().inFlight === 0) {
        await acpClient.close();
      }
    } catch {}
    writeHeartbeat();
  };

  writeHeartbeat();
  void tick();
  // Background zero-token ACP warmup 2s after sidecar launch when provider=agy
  const warmupTimer = setTimeout(() => {
    if (stopped) return;
    try {
      const cfg = loadConfig(paths.dataDir);
      if (shouldKeepAcpWarm(cfg)) {
        acpClient.ensureStarted({ binary: cfg.agy?.bin || null }).then(writeHeartbeat).catch(() => {});
      }
    } catch {}
  }, 2000);
  warmupTimer.unref?.();

  const timer = setInterval(() => { void tick(); }, Math.max(1500, loadConfig(paths.dataDir).cdpPollIntervalMs || 2500));

  async function shutdown() {
    if (stopped) return;
    stopped = true;
    clearTimeout(warmupTimer);
    clearInterval(timer);
    try { queueWatcher?.close(); } catch {}
    try { await acpClient.close(); } catch {}
    try { await cdp.stop(); } catch {}
    try {
      if (fs.existsSync(paths.sidecarHeartbeatPath)) fs.unlinkSync(paths.sidecarHeartbeatPath);
    } catch {}
    process.exit(0);
  }

  process.on('SIGINT', () => { void shutdown(); });
  process.on('SIGTERM', () => { void shutdown(); });

  return { shutdown };
}

const isDirect = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirect) {
  void startSidecar();
}
