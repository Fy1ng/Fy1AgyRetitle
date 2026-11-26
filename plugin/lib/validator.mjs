import { formatDisplayTitle, resolveIconSpec, splitLeadingEmoji } from './icons.mjs';

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;
const WIN_PATH_RE = /[A-Za-z]:[\\/]|\\\\/;
const POSIX_HOME_PATH_RE = /(?:^|[\s｜])(?:\/Users\/|\/home\/|\/private\/|\/var\/)/;
const SECRET_RE = /\b(?:sk-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,})\b/;
const EXTRA_EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F-\u009F]/;

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeProjectPrefix(body, projectHint) {
  const hint = String(projectHint || '').replace(/[\W_]+/g, '');
  if (!hint || !body) return body;
  const pattern = new RegExp(
    `^${[...hint].map(escapeRegex).join('[\\s._-]*')}\\s+(.+)$`,
    'i',
  );
  const m = body.match(pattern);
  if (!m) return body;
  const remaining = m[1].trim();
  if (remaining.length < 3 || /^(与|和|到|及|→|->|vs\b|to\b)/i.test(remaining)) {
    return body;
  }
  if (!remaining.includes('｜')) return body;
  const [obj] = remaining.split('｜');
  if (!obj || !obj.trim()) return body;
  return remaining;
}

export function validateTitleBody(body) {
  const clean = String(body || '').trim();
  if (clean !== String(body || '')) {
    throw new Error('Title body must not have leading/trailing whitespace');
  }
  const chars = [...clean];
  if (chars.length < 4 || chars.length > 44) {
    throw new Error(`Title body length out of range (4..44): ${chars.length}`);
  }
  const bars = clean.split('｜');
  if (bars.length !== 2 || clean.includes('|')) {
    throw new Error('Title must use exactly one full-width separator "｜" and no ASCII "|"');
  }
  const [obj, goal] = bars;
  if (!obj || !goal || obj !== obj.trim() || goal !== goal.trim()) {
    throw new Error('Title object and goal must be non-empty without edge spaces');
  }
  if (EXTRA_EMOJI_RE.test(clean)) {
    throw new Error('Title body must not contain embedded emojis');
  }
  if (CONTROL_CHAR_RE.test(clean) || /[\r\n`]/.test(clean)) {
    throw new Error('Title contains control characters or disallowed markdown');
  }
  if (WIN_PATH_RE.test(clean) || POSIX_HOME_PATH_RE.test(clean)) {
    throw new Error('Title must not contain absolute filesystem paths');
  }
  if (/https?:\/\//i.test(clean) || EMAIL_RE.test(clean) || SECRET_RE.test(clean)) {
    throw new Error('Title contains disallowed URL, email, or secret token');
  }
  return clean;
}

export function isFormattedTitle(title, registry, iconMode = 'svg_overlay') {
  const text = String(title || '').trim();
  if (!text) return false;
  const { emoji, body } = splitLeadingEmoji(text);
  if (iconMode === 'svg_only') {
    if (emoji) return false;
    try {
      validateTitleBody(text);
      return true;
    } catch {
      return false;
    }
  }
  if (!emoji) return false;
  try {
    validateTitleBody(body);
    return true;
  } catch {
    return false;
  }
}

export function validateCandidate(rawCandidate, { currentTitle = '', registry, config, projectHint = '', projectRule = null } = {}) {
  if (!rawCandidate || typeof rawCandidate !== 'object' || Array.isArray(rawCandidate)) {
    throw new Error('Model output must be a JSON object');
  }
  const action = rawCandidate.action;
  if (action !== 'keep' && action !== 'rename') {
    throw new Error(`Invalid action: ${String(action)}`);
  }
  const reason = String(rawCandidate.reason || '').trim().slice(0, 300);

  if (action === 'keep') {
    const existingSplit = splitLeadingEmoji(currentTitle);
    const cat = registry.categories[rawCandidate.category] ? rawCandidate.category : 'chat';
    const spec = resolveIconSpec(registry, {
      category: cat,
      icon: typeof rawCandidate.icon === 'string' ? rawCandidate.icon : '',
      customEmojis: config.icons?.customEmojis,
      customSvgMap: config.icons?.customSvgMap,
    });
    return {
      action: 'keep',
      title: currentTitle,
      body: existingSplit.body || currentTitle,
      category: spec.category,
      iconId: spec.iconId,
      emoji: existingSplit.emoji || spec.emoji,
      color: spec.color,
      reason,
    };
  }

  let rawTitle = String(rawCandidate.title || '').trim();
  // Strip any leading emoji if model ignored instructions and prepended one
  const stripped = splitLeadingEmoji(rawTitle);
  let body = stripped.emoji ? stripped.body.trim() : rawTitle;

  if (!projectRule?.keepProjectPrefix) {
    body = normalizeProjectPrefix(body, projectHint);
  }
  body = validateTitleBody(body);

  const chosenCategory = projectRule?.category || rawCandidate.category || 'chat';
  const chosenIcon = projectRule?.icon || (typeof rawCandidate.icon === 'string' ? rawCandidate.icon.trim() : '');
  const spec = resolveIconSpec(registry, {
    category: chosenCategory,
    icon: chosenIcon,
    customEmojis: config.icons?.customEmojis,
    customSvgMap: config.icons?.customSvgMap,
  });

  const displayTitle = formatDisplayTitle({
    body,
    emoji: spec.emoji,
    mode: config.icons?.mode || 'svg_overlay',
  });

  if ([...displayTitle].length > 48) {
    throw new Error(`Final title exceeds 48 characters: ${[...displayTitle].length}`);
  }

  return {
    action: 'rename',
    title: displayTitle,
    body,
    category: spec.category,
    iconId: spec.iconId,
    emoji: spec.emoji,
    color: spec.color,
    reason,
  };
}
