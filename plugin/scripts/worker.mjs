#!/usr/bin/env node
import path from 'node:path';
import { createCdpBridge } from '../lib/cdp.mjs';
import { loadConfig } from '../lib/config.mjs';
import { assertValidConversationId, processConversation } from '../lib/engine.mjs';
import { loadIconRegistry } from '../lib/icons.mjs';
import { recordAudit } from '../lib/ledger.mjs';
import { AgyAcpClient } from '../lib/llm/agy-acp.mjs';
import { generateCandidate } from '../lib/llm/router.mjs';
import { layoutPaths, pluginRootDir } from '../lib/paths.mjs';
import { AntigravityStorage } from '../lib/storage.mjs';

const PLUGIN_ROOT = pluginRootDir(new URL('../lib/paths.mjs', import.meta.url).href);

function parsePayloadArg(argv) {
  const idx = argv.indexOf('--payload-json');
  if (idx < 0 || !argv[idx + 1]) throw new Error('Missing --payload-json argument');
  return JSON.parse(argv[idx + 1]);
}

async function main() {
  const paths = layoutPaths();
  let cid = 'worker';
  const cdp = createCdpBridge({ disposeOnStop: false });
  let acpClient = null;
  try {
    const payload = parsePayloadArg(process.argv.slice(2));
    cid = assertValidConversationId(payload.conversationId);
    const config = loadConfig(paths.dataDir);
    const registry = loadIconRegistry(PLUGIN_ROOT);
    const useAcp = config.provider === 'agy' && (config.agy?.transport || 'auto') !== 'print';
    if (useAcp) {
      acpClient = new AgyAcpClient({ dataDir: paths.dataDir });
    }

    // Quick opportunistic CDP probe for hot-refresh even if sidecar was not running
    try { await cdp.pollOnce(); } catch {}
    const hasCdp = cdp.health().connected;
    const backend = new AntigravityStorage({
      dataRoot: paths.appDir,
      cdpBridge: hasCdp ? cdp : null,
    });

    const result = await processConversation({
      backend,
      generator: (ctx, opts) => generateCandidate({
        dataDir: paths.dataDir,
        conversationId: cid,
        config,
        context: ctx,
        registry,
        pluginRoot: PLUGIN_ROOT,
        beforeModel: opts?.beforeModel,
        acpClient,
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
    });

    if (result.status !== 'renamed' && result.status !== 'kept') {
      recordAudit(paths.dataDir, cid, { ...result, via: 'detached_worker' });
    }
  } catch (err) {
    try {
      recordAudit(paths.dataDir, cid, {
        status: 'error',
        via: 'detached_worker',
        message: String(err?.message || err).slice(0, 300),
      });
    } catch {}
  } finally {
    if (acpClient) {
      try { await acpClient.close(); } catch {}
    }
    try { await cdp.stop(); } catch {}
  }
}

void main();
