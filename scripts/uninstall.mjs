#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLUGIN_ID, pluginDataDir } from '../plugin/lib/paths.mjs';

export function uninstallPlugin({ targetDir = null, keepData = true } = {}) {
  const destDir = targetDir || path.join(os.homedir(), '.gemini', 'config', 'plugins', PLUGIN_ID);
  const removedPlugin = fs.existsSync(destDir);
  if (removedPlugin) {
    fs.rmSync(destDir, { recursive: true, force: true });
  }
  const dataDir = pluginDataDir();
  let removedData = false;
  if (!keepData && fs.existsSync(dataDir)) {
    fs.rmSync(dataDir, { recursive: true, force: true });
    removedData = true;
  }
  return { destDir, removedPlugin, dataDir, removedData };
}

const isDirect = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirect) {
  const args = new Set(process.argv.slice(2));
  const res = uninstallPlugin({ keepData: !args.has('--purge-data') });
  console.log(JSON.stringify(res, null, 2));
}
