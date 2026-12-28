import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN_ID = 'fy1-agy-retitle';

export function pluginRootDir(fromUrl = import.meta.url) {
  return path.resolve(path.dirname(fileURLToPath(fromUrl)), '..');
}

export function expandHome(value, home = os.homedir()) {
  if (!value) return value;
  if (value === '~') return home;
  if (value.startsWith('~/') || value.startsWith('~\\')) {
    return path.join(home, value.slice(2));
  }
  return value;
}

export function appDataDir(env = process.env, home = os.homedir()) {
  const override = (env.FY1_AGY_APP_DATA_DIR || '').trim();
  if (override) return path.resolve(expandHome(override, home));
  return path.join(home, '.gemini', 'antigravity');
}

export function pluginDataDir(env = process.env, home = os.homedir()) {
  const override = (env.FY1_AGY_RETITLE_DATA || '').trim();
  if (override) return path.resolve(expandHome(override, home));
  return path.join(appDataDir(env, home), 'plugin_data', PLUGIN_ID);
}

export function antigravityUserDataDir({
  platform = process.platform,
  env = process.env,
  home = os.homedir(),
} = {}) {
  if (env.ANTIGRAVITY_USER_DATA_DIR) return env.ANTIGRAVITY_USER_DATA_DIR;
  if (platform === 'win32') {
    return path.win32.join(env.APPDATA || path.win32.join(home, 'AppData', 'Roaming'), 'Antigravity');
  }
  if (platform === 'darwin') {
    return path.posix.join(home, 'Library', 'Application Support', 'Antigravity');
  }
  return path.posix.join(env.XDG_CONFIG_HOME || path.posix.join(home, '.config'), 'Antigravity');
}

export function devToolsPortFile(options = {}) {
  const env = options.env || process.env;
  const platform = options.platform || process.platform;
  const p = platform === 'win32' ? path.win32 : path.posix;
  return (
    options.portFile ||
    env.FY1_AGY_CDP_PORT_FILE ||
    env.ANTIGRAVITY_CDP_PORT_FILE ||
    env.AGY_BROWSER_ACTIVE_PORT_FILE ||
    p.join(antigravityUserDataDir(options), 'DevToolsActivePort')
  );
}

export function findAgyNode({ platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  const candidates = [];
  if (platform === 'win32') {
    const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming');
    const localAppData = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    candidates.push(
      path.join(appData, 'Antigravity', 'bin', 'agy-node.cmd'),
      path.join(localAppData, 'Programs', 'Antigravity', 'resources', 'app', 'bin', 'agy-node.cmd'),
    );
  } else if (platform === 'darwin') {
    candidates.push(
      path.join(home, 'Library', 'Application Support', 'Antigravity', 'bin', 'agy-node'),
      '/Applications/Antigravity.app/Contents/Resources/app/bin/agy-node',
    );
  } else {
    const xdg = env.XDG_CONFIG_HOME || path.join(home, '.config');
    candidates.push(path.join(xdg, 'Antigravity', 'bin', 'agy-node'));
  }
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export function fileUriToPath(uri) {
  if (!uri || typeof uri !== 'string') return '';
  if (!uri.startsWith('file://')) return uri;
  try {
    return fileURLToPath(uri);
  } catch {
    const stripped = uri.replace(/^file:\/\//i, '');
    if (/^\/[A-Za-z]:/.test(stripped)) return stripped.slice(1);
    return decodeURIComponent(stripped);
  }
}

export function layoutPaths(root = pluginDataDir(), appDir = appDataDir()) {
  return {
    appDir,
    dataDir: root,
    configPath: path.join(root, 'config.json'),
    threadsDir: path.join(root, 'threads'),
    locksDir: path.join(root, 'locks'),
    workerPoolDir: path.join(root, 'worker-pool'),
    workerCwdDir: path.join(root, 'worker-cwd'),
    acpGeminiDir: path.join(root, 'acp-gemini-dir'),
    queueDir: path.join(root, 'queue'),
    logsDir: path.join(root, 'logs'),
    usageDir: path.join(root, 'usage'),
    historyPath: path.join(root, 'history.jsonl'),
    iconMapPath: path.join(root, 'icon-map.json'),
    backupsDir: path.join(root, 'backups'),
    runtimeDir: path.join(root, 'runtime'),
    sidecarHeartbeatPath: path.join(root, 'runtime', 'sidecar.json'),
    summariesDbPath: path.join(appDir, 'conversation_summaries.db'),
    annotationsDir: path.join(appDir, 'annotations'),
    brainDir: path.join(appDir, 'brain'),
  };
}
