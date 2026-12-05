import fs from 'node:fs';
import path from 'node:path';
import { atomicWriteJson, readJsonFile } from './lock.mjs';

export const POLICY_VERSION = 2;

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  provider: 'agy', // 'agy' | 'openai' | 'codex'
  agy: {
    model: 'gemini-4-hydrogen-low',
    bin: null,
    transport: 'auto', // 'auto' (warm ACP with agy -p fallback) | 'acp' | 'print'
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    apiKeyEnv: 'OPENAI_API_KEY',
    model: 'gpt-4o-mini',
  },
  codex: {
    model: 'gpt-5.3-codex-spark',
    bin: null,
  },
  icons: {
    mode: 'svg_overlay', // 'svg_overlay' | 'emoji_only' | 'svg_only'
    customEmojis: {},
    customSvgMap: {},
  },
  attention: {
    enabled: true,
    strictness: 'strict', // 'strict' | 'relaxed'
  },
  sidebarInbox: {
    enabled: true,
    includeUnread: true,
    sortMode: 'recent', // 'recent' | 'attention_first' | 'status_group'
    ignoredProjects: [],
    maxHeightPx: 220,
  },
  projectUnread: {
    mutedProjects: [],
    muteMode: 'auto_read', // 'auto_read' | 'hide_dot'
    respectManualUnread: true,
  },
  earlyNaming: true,
  projects: {
    ignorePaths: [],
    rules: {},
  },
  autoBackfill: {
    enabled: false,
    intervalSeconds: 60,
    dailyLimit: 20,
  },
  recentTurns: 5,
  maxContextChars: 12000,
  maxParallelWorkers: 2,
  timeoutSeconds: 45,
  allowDiskFallback: true,
  cdpPollIntervalMs: 2500,
});

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function deepMerge(base, override) {
  if (!isPlainObject(base)) return override === undefined ? base : override;
  const out = { ...base };
  if (!isPlainObject(override)) return out;
  for (const [key, val] of Object.entries(override)) {
    if (isPlainObject(base[key]) && isPlainObject(val)) {
      out[key] = deepMerge(base[key], val);
    } else if (val !== undefined) {
      out[key] = val;
    }
  }
  return out;
}

export function validateConfig(cfg) {
  if (typeof cfg.enabled !== 'boolean') throw new Error('config.enabled must be boolean');
  if (!['agy', 'openai', 'codex'].includes(cfg.provider)) {
    throw new Error(`Unsupported provider: ${cfg.provider}`);
  }
  if (!['svg_overlay', 'emoji_only', 'svg_only'].includes(cfg.icons?.mode)) {
    throw new Error(`Unsupported icons.mode: ${cfg.icons?.mode}`);
  }
  if (typeof cfg.attention?.enabled !== 'boolean') {
    throw new Error('config.attention.enabled must be boolean');
  }
  if (!['strict', 'relaxed'].includes(cfg.attention?.strictness)) {
    throw new Error(`Unsupported attention.strictness: ${cfg.attention?.strictness}`);
  }
  if (typeof cfg.sidebarInbox?.enabled !== 'boolean') {
    throw new Error('config.sidebarInbox.enabled must be boolean');
  }
  if (typeof cfg.sidebarInbox?.includeUnread !== 'boolean') {
    throw new Error('config.sidebarInbox.includeUnread must be boolean');
  }
  if (!['attention_first', 'recent', 'status_group'].includes(cfg.sidebarInbox?.sortMode)) {
    throw new Error(`Unsupported sidebarInbox.sortMode: ${cfg.sidebarInbox?.sortMode}`);
  }
  if (!Array.isArray(cfg.sidebarInbox?.ignoredProjects)) {
    throw new Error('config.sidebarInbox.ignoredProjects must be an array');
  }
  if (!Number.isInteger(cfg.sidebarInbox?.maxHeightPx) || cfg.sidebarInbox.maxHeightPx < 80 || cfg.sidebarInbox.maxHeightPx > 800) {
    throw new Error('config.sidebarInbox.maxHeightPx must be an integer between 80 and 800');
  }
  if (!Array.isArray(cfg.projectUnread?.mutedProjects)) {
    throw new Error('config.projectUnread.mutedProjects must be an array');
  }
  for (const entry of cfg.projectUnread.mutedProjects) {
    if (typeof entry !== 'string' || !entry.trim()) {
      throw new Error('config.projectUnread.mutedProjects entries must be non-empty strings');
    }
  }
  if (!['auto_read', 'hide_dot'].includes(cfg.projectUnread?.muteMode)) {
    throw new Error(`Unsupported projectUnread.muteMode: ${cfg.projectUnread?.muteMode}`);
  }
  if (typeof cfg.projectUnread?.respectManualUnread !== 'boolean') {
    throw new Error('config.projectUnread.respectManualUnread must be boolean');
  }
  if (typeof cfg.earlyNaming !== 'boolean') {
    throw new Error('config.earlyNaming must be boolean');
  }
  const ranges = [
    ['recentTurns', 3, 10],
    ['maxContextChars', 3000, 20000],
    ['maxParallelWorkers', 1, 8],
    ['timeoutSeconds', 10, 180],
    ['cdpPollIntervalMs', 1000, 30000],
  ];
  for (const [k, min, max] of ranges) {
    if (!Number.isInteger(cfg[k]) || cfg[k] < min || cfg[k] > max) {
      throw new Error(`config.${k} must be an integer between ${min} and ${max}`);
    }
  }
  if (!Number.isInteger(cfg.autoBackfill?.intervalSeconds) || cfg.autoBackfill.intervalSeconds < 15) {
    throw new Error('config.autoBackfill.intervalSeconds must be >= 15');
  }
  if (!Number.isInteger(cfg.autoBackfill?.dailyLimit) || cfg.autoBackfill.dailyLimit < 1 || cfg.autoBackfill.dailyLimit > 500) {
    throw new Error('config.autoBackfill.dailyLimit must be between 1 and 500');
  }
  if (!cfg.agy?.model || typeof cfg.agy.model !== 'string') {
    throw new Error('config.agy.model must be a non-empty string');
  }
  if (!['auto', 'acp', 'print'].includes(cfg.agy?.transport || 'auto')) {
    throw new Error(`Unsupported agy.transport: ${cfg.agy?.transport}`);
  }
  return cfg;
}

export function loadConfig(dataDir) {
  const cfgPath = path.join(dataDir, 'config.json');
  const user = fs.existsSync(cfgPath) ? readJsonFile(cfgPath, {}) : {};
  const merged = deepMerge(DEFAULT_CONFIG, user);
  return validateConfig(merged);
}

export function saveConfigPatch(dataDir, patch) {
  const cfgPath = path.join(dataDir, 'config.json');
  const existing = fs.existsSync(cfgPath) ? readJsonFile(cfgPath, {}) : {};
  const nextRaw = deepMerge(existing, patch);
  const validated = validateConfig(deepMerge(DEFAULT_CONFIG, nextRaw));
  atomicWriteJson(cfgPath, nextRaw);
  return validated;
}

export function resolveOpenAiApiKey(config, env = process.env) {
  const direct = String(config.openai?.apiKey || '').trim();
  if (direct) {
    const envRef = direct.match(/^\$\{([A-Za-z_][A-Za-z0-9_]*)\}$/);
    if (envRef) return String(env[envRef[1]] || '').trim();
    return direct;
  }
  const envName = String(config.openai?.apiKeyEnv || 'OPENAI_API_KEY').trim();
  return envName ? String(env[envName] || '').trim() : '';
}

export function isIgnoredWorkspace(config, cwd = '', workspaces = []) {
  const ignores = Array.isArray(config.projects?.ignorePaths) ? config.projects.ignorePaths : [];
  if (!ignores.length) return false;
  const targets = [cwd, ...(Array.isArray(workspaces) ? workspaces : [])]
    .filter(Boolean)
    .map(p => path.resolve(p).replace(/\\/g, '/').toLowerCase());
  const basenames = targets.map(t => path.posix.basename(t));
  for (const rawRule of ignores) {
    const rule = String(rawRule || '').trim().replace(/\\/g, '/').toLowerCase();
    if (!rule) continue;
    if (basenames.includes(rule)) return true;
    if (targets.some(t => t === rule || t.startsWith(`${rule.replace(/\/+$/, '')}/`))) return true;
  }
  return false;
}

export function getProjectRule(config, cwd = '', projectHint = '') {
  const rules = config.projects?.rules;
  if (!isPlainObject(rules)) return null;
  const normalizedCwd = cwd ? path.resolve(cwd).replace(/\\/g, '/').toLowerCase() : '';
  const hintLower = String(projectHint || '').toLowerCase();
  for (const [pattern, rule] of Object.entries(rules)) {
    if (!isPlainObject(rule)) continue;
    const p = pattern.replace(/\\/g, '/').toLowerCase();
    if ((hintLower && p === hintLower) || (normalizedCwd && (normalizedCwd === p || normalizedCwd.endsWith(`/${p}`)))) {
      return rule;
    }
  }
  return null;
}

export const STANDALONE_PROJECT_ID = 'outside-of-project';

const STANDALONE_PROJECT_ALIASES = new Set([
  'outside-of-project',
  'outside of project',
  'standalone',
  '未分组会话',
  'not in project',
  '未关联项目',
]);

export function normalizeProjectIdentifier(value) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return '';
  if (STANDALONE_PROJECT_ALIASES.has(trimmed.toLowerCase())) {
    return STANDALONE_PROJECT_ID;
  }
  return trimmed;
}

export function updateProjectMuteList(currentList, { projectId = '', projectName = '', muted = true } = {}) {
  const cur = Array.isArray(currentList) ? currentList : [];
  const canonId = normalizeProjectIdentifier(projectId);
  const canonName = normalizeProjectIdentifier(projectName);
  const target = canonId || canonName;
  if (!target) return [...cur];

  const matchKeys = new Set();
  if (canonId) matchKeys.add(canonId.toLowerCase());
  if (canonName) matchKeys.add(canonName.toLowerCase());

  const filtered = cur.filter(item => {
    const canonItem = normalizeProjectIdentifier(item);
    return canonItem && !matchKeys.has(canonItem.toLowerCase());
  });
  return muted ? [...filtered, target] : filtered;
}

export function resolveProjectRefFromDirectory(rawRef, projectEntries = []) {
  const canon = normalizeProjectIdentifier(rawRef);
  if (!canon) return { projectId: '', projectName: '' };
  const lower = canon.toLowerCase();
  const list = Array.isArray(projectEntries) ? projectEntries : [];
  const byId = list.find(p => normalizeProjectIdentifier(p?.projectId || p?.id || '').toLowerCase() === lower);
  if (byId) {
    return {
      projectId: normalizeProjectIdentifier(byId.projectId || byId.id || ''),
      projectName: String(byId.name || '').trim(),
    };
  }
  const byName = list.filter(p => p?.name && normalizeProjectIdentifier(p.name).toLowerCase() === lower);
  if (byName.length > 1) {
    const ids = byName.map(p => `${p.name} (${p.projectId || p.id})`).join(', ');
    throw new Error(`Ambiguous project name "${rawRef}"; please pass exact projectId. Matches: ${ids}`);
  }
  if (byName.length === 1) {
    return {
      projectId: normalizeProjectIdentifier(byName[0].projectId || byName[0].id || ''),
      projectName: String(byName[0].name || '').trim(),
    };
  }
  return { projectId: canon, projectName: '' };
}

export function redactConfig(config) {
  const clone = structuredClone(config);
  if (clone.openai?.apiKey && !/^\$\{/.test(clone.openai.apiKey)) {
    clone.openai.apiKey = '***redacted***';
  }
  return clone;
}
