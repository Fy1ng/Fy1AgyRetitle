#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findAgyNode, PLUGIN_ID } from '../plugin/lib/paths.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN_SRC = path.join(REPO_ROOT, 'plugin');

function parseNodeVersion(v) {
  const [maj, min] = String(v || '').replace(/^v/, '').split('.').map(n => Number.parseInt(n, 10));
  return { maj: maj || 0, min: min || 0 };
}

function assertNodeSupported() {
  const { maj, min } = parseNodeVersion(process.versions.node);
  if (maj < 22 || (maj === 22 && min < 13)) {
    throw new Error(`Node.js >= 22.13.0 is required (current: v${process.versions.node})`);
  }
}

function hasGlobalNodeInPath() {
  try {
    const out = execFileSync(process.platform === 'win32' ? 'node.exe' : 'node', ['-v'], {
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    const { maj, min } = parseNodeVersion(out);
    return maj > 22 || (maj === 22 && min >= 13);
  } catch {
    return false;
  }
}

export function installPlugin({ targetDir = null, runtimeBin = null } = {}) {
  assertNodeSupported();
  const destDir = targetDir || path.join(os.homedir(), '.gemini', 'config', 'plugins', PLUGIN_ID);
  fs.mkdirSync(destDir, { recursive: true });
  // Overlay-copy in place so upgrading while the Sidecar holds its CWD on Windows never throws EBUSY.
  fs.cpSync(PLUGIN_SRC, destDir, { recursive: true, force: true });

  // If system PATH lacks Node >= 22.13, pin explicit runtime (current execPath or agy-node) in hooks.json & sidecar.json
  const resolvedRuntime = runtimeBin || (hasGlobalNodeInPath() ? 'node' : (findAgyNode() || process.execPath));
  if (resolvedRuntime !== 'node') {
    const hooksPath = path.join(destDir, 'hooks.json');
    const hooks = JSON.parse(fs.readFileSync(hooksPath, 'utf8'));
    for (const eventName of ['PreInvocation', 'Stop']) {
      if (Array.isArray(hooks[PLUGIN_ID]?.[eventName])) {
        for (const handler of hooks[PLUGIN_ID][eventName]) {
          if (handler?.command) {
            handler.command = `"${resolvedRuntime}" ./scripts/hook.mjs`;
          }
        }
      }
    }
    fs.writeFileSync(hooksPath, `${JSON.stringify(hooks, null, 2)}\n`, 'utf8');

    const sidecarPath = path.join(destDir, 'sidecars', 'retitle', 'sidecar.json');
    const sc = JSON.parse(fs.readFileSync(sidecarPath, 'utf8'));
    sc.command = resolvedRuntime;
    fs.writeFileSync(sidecarPath, `${JSON.stringify(sc, null, 2)}\n`, 'utf8');
  }

  return { installedDir: destDir, runtime: resolvedRuntime };
}

const isDirect = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirect) {
  const res = installPlugin();
  console.log(`[${PLUGIN_ID}] Installed to: ${res.installedDir}`);
  console.log(`[${PLUGIN_ID}] Runtime: ${res.runtime}`);
  console.log(`[${PLUGIN_ID}] Run doctor: "${res.runtime}" "${path.join(res.installedDir, 'skills', PLUGIN_ID, 'scripts', 'run.mjs')}" doctor`);
}
