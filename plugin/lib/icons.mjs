import fs from 'node:fs';
import path from 'node:path';
import { pluginRootDir } from './paths.mjs';

let cachedRegistry = null;

export function loadIconRegistry(rootDir = pluginRootDir()) {
  if (cachedRegistry && cachedRegistry._rootDir === rootDir) return cachedRegistry;
  const filePath = path.join(rootDir, 'data', 'icons.json');
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const categories = raw.categories || {};
  const tech = raw.tech || {};
  const emojiToCategory = new Map();
  for (const [catId, meta] of Object.entries(categories)) {
    if (meta.emoji) {
      emojiToCategory.set(meta.emoji, catId);
      const stripped = meta.emoji.replace(/\uFE0F/g, '');
      if (stripped) emojiToCategory.set(stripped, catId);
    }
  }
  // Legacy compatibility with oil-agy-title 🧩 / 🛠️
  if (!emojiToCategory.has('🧩')) emojiToCategory.set('🧩', 'plugin');

  const registry = {
    _rootDir: rootDir,
    version: raw.version || '1.0.0',
    categories,
    tech,
    categoryIds: Object.keys(categories),
    techIds: Object.keys(tech),
    emojiToCategory,
  };
  cachedRegistry = registry;
  return registry;
}

export function resolveIconSpec(registry, { category = 'chat', icon = '', customEmojis = {}, customSvgMap = {} } = {}) {
  const cleanCat = registry.categories[category] ? category : 'chat';
  const catMeta = registry.categories[cleanCat] || registry.categories.chat;
  const cleanIcon = typeof icon === 'string' && icon.trim() ? icon.trim() : '';

  let iconId = `cat:${cleanCat}`;
  let svg = catMeta.svg;
  let color = catMeta.color || '#6B7280';
  let fill = Boolean(catMeta.fill);

  if (cleanIcon && registry.tech[cleanIcon]) {
    const t = registry.tech[cleanIcon];
    iconId = cleanIcon;
    svg = t.svg;
    color = t.color || color;
    fill = Boolean(t.fill);
  } else if (cleanIcon && customSvgMap[cleanIcon]) {
    const custom = customSvgMap[cleanIcon];
    iconId = cleanIcon;
    svg = typeof custom === 'string' ? custom : custom.svg || svg;
    color = (typeof custom === 'object' && custom.color) || color;
    fill = Boolean(typeof custom === 'object' && custom.fill);
  } else if (customSvgMap[cleanCat]) {
    const custom = customSvgMap[cleanCat];
    svg = typeof custom === 'string' ? custom : custom.svg || svg;
    color = (typeof custom === 'object' && custom.color) || color;
    fill = Boolean(typeof custom === 'object' && custom.fill);
  }

  const emoji = (typeof customEmojis[cleanCat] === 'string' && customEmojis[cleanCat].trim())
    ? customEmojis[cleanCat].trim()
    : catMeta.emoji;

  return {
    category: cleanCat,
    iconId,
    emoji,
    color,
    fill,
    svg,
    label: catMeta.label || cleanCat,
  };
}

export const ATTENTION_STATES = Object.freeze({
  none: {
    id: 'none',
    emoji: '',
    label: '',
  },
  done: {
    id: 'done',
    emoji: '✅',
    label: '✓',
  },
  awaiting_confirmation: {
    id: 'awaiting_confirmation',
    emoji: '❓',
    label: '待确认',
  },
  incomplete: {
    id: 'incomplete',
    emoji: '⏳',
    label: '未完成',
  },
});

export function isActiveAttention(state) {
  return state === 'awaiting_confirmation' || state === 'incomplete';
}

export function normalizeAttention(value, { defaultDone = false } = {}) {
  const s = String(value || '').trim().toLowerCase();
  if (s === 'awaiting_confirmation' || s === 'confirm' || s === 'pending_confirmation' || s === '❓') {
    return 'awaiting_confirmation';
  }
  if (s === 'incomplete' || s === 'unfinished' || s === 'pending' || s === '⏳') {
    return 'incomplete';
  }
  if (s === 'done' || s === 'completed' || s === 'finished' || s === 'ok' || s === '✅' || s === '✓') {
    return 'done';
  }
  if (s === 'none' || s === 'off' || s === 'strip' || s === '') {
    return defaultDone ? 'done' : 'none';
  }
  return defaultDone ? 'done' : 'none';
}

export function splitAttentionPrefix(title) {
  const text = String(title || '');
  const m = text.match(/^(✅|❓|⏳)\uFE0F?\s+([\s\S]*)$/u);
  if (!m) {
    return { attention: 'none', attentionEmoji: '', attentionRaw: '', rest: text };
  }
  const attention = m[1] === '✅'
    ? 'done'
    : (m[1] === '❓' ? 'awaiting_confirmation' : 'incomplete');
  return {
    attention,
    attentionEmoji: m[1],
    attentionRaw: text.slice(0, text.length - m[2].length),
    rest: m[2],
  };
}

/**
 * Detect whether a title begins with a single emoji prefix followed by a space (e.g. "🐛 对象｜目标").
 */
export function splitLeadingEmoji(title) {
  const text = String(title || '');
  const match = text.match(/^([\p{Extended_Pictographic}\p{Emoji_Presentation}](?:\uFE0F|\u200D[\p{Extended_Pictographic}\p{Emoji_Presentation}])*)\s+(.+)$/u);
  if (!match) return { emoji: '', body: text };
  return { emoji: match[1], body: match[2] };
}

/**
 * Split optional attention prefix ("❓ " / "⏳ ") and optional category emoji prefix ("🐛 ").
 */
export function splitTitlePrefixes(title) {
  const att = splitAttentionPrefix(title);
  const cat = splitLeadingEmoji(att.rest);
  return {
    attention: att.attention,
    attentionEmoji: att.attentionEmoji,
    emoji: cat.emoji,
    body: cat.body,
  };
}

export function applyAttentionToTitle(title, attention = 'none') {
  const att = normalizeAttention(attention);
  const { rest } = splitAttentionPrefix(String(title || '').trim());
  const cleanRest = rest.trim();
  if (!cleanRest) return '';
  const meta = ATTENTION_STATES[att];
  return meta?.emoji ? `${meta.emoji} ${cleanRest}` : cleanRest;
}

export function formatDisplayTitle({ body, emoji, mode = 'svg_overlay', attention = 'none' }) {
  const cleanBody = String(body || '').trim();
  const base = mode === 'svg_only'
    ? cleanBody
    : (emoji ? `${emoji} ${cleanBody}` : cleanBody);
  return applyAttentionToTitle(base, attention);
}

export function buildSvgMarkup(spec, size = 15) {
  if (!spec?.svg) return '';
  if (spec.fill) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" style="color:${spec.color}">${spec.svg}</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:${spec.color}">${spec.svg}</svg>`;
}

export function inferSpecFromTitle(registry, title, configIcons = {}) {
  const { emoji } = splitTitlePrefixes(title);
  if (!emoji) return null;
  const customEmojis = configIcons.customEmojis || {};
  for (const [catId, customEmoji] of Object.entries(customEmojis)) {
    if (customEmoji === emoji || customEmoji.replace(/\uFE0F/g, '') === emoji.replace(/\uFE0F/g, '')) {
      return resolveIconSpec(registry, { category: catId, customEmojis, customSvgMap: configIcons.customSvgMap });
    }
  }
  const catId = registry.emojiToCategory.get(emoji) || registry.emojiToCategory.get(emoji.replace(/\uFE0F/g, ''));
  if (!catId) return null;
  return resolveIconSpec(registry, { category: catId, customEmojis, customSvgMap: configIcons.customSvgMap });
}
