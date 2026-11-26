import {
  applyAttentionToTitle,
  formatDisplayTitle,
  inferSpecFromTitle,
  isActiveAttention,
  normalizeAttention,
  resolveIconSpec,
  splitTitlePrefixes,
} from './icons.mjs';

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
  const hint = String(projectHint || '').replace(/[^\p{L}\p{N}]+/gu, '');
  if (!hint || !body) return body;
  const pattern = new RegExp(
    `^${[...hint].map(escapeRegex).join('[\\s._-]*')}\\s+(.+)$`,
    'iu',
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
  const { emoji, body } = splitTitlePrefixes(text);
  if (iconMode === 'svg_only') {
    if (emoji) return false;
    try {
      validateTitleBody(body);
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

export function validateCandidate(rawCandidate, { currentTitle = '', registry, config, projectHint = '', projectRule = null, reclassify = false } = {}) {
  if (!rawCandidate || typeof rawCandidate !== 'object' || Array.isArray(rawCandidate)) {
    throw new Error('Model output must be a JSON object');
  }
  const action = rawCandidate.action;
  if (action !== 'keep' && action !== 'rename') {
    throw new Error(`Invalid action: ${String(action)}`);
  }
  const reason = String(rawCandidate.reason || '').trim().slice(0, 300);
  const mode = config.icons?.mode || 'svg_overlay';
  const attentionEnabled = config.attention?.enabled !== false;
  const nextAttention = attentionEnabled
    ? normalizeAttention(rawCandidate.attention, { defaultDone: true })
    : 'none';

  if (action === 'keep') {
    const existingSplit = splitTitlePrefixes(currentTitle);
    const isLegacyPuzzle = existingSplit.emoji === '🧩';
    const existingSpec = (!isLegacyPuzzle && existingSplit.emoji)
      ? inferSpecFromTitle(registry, currentTitle, config.icons)
      : null;

    let validExistingBody = '';
    if (existingSplit.body) {
      try {
        validExistingBody = validateTitleBody(existingSplit.body);
      } catch {
        validExistingBody = '';
      }
    }

    const candidateCat = projectRule?.category || (registry.categories[rawCandidate.category] ? rawCandidate.category : 'chat');
    const candidateIcon = projectRule?.icon || (typeof rawCandidate.icon === 'string' ? rawCandidate.icon.trim() : '');
    const attentionChanged = nextAttention !== existingSplit.attention;

    // When reclassifying (or upgrading a legacy 🧩 prefix), promote keep -> rename if the
    // new category's emoji differs from the existing title's emoji OR attention changed.
    if ((reclassify || isLegacyPuzzle) && mode !== 'svg_only' && validExistingBody) {
      const upgradedSpec = resolveIconSpec(registry, {
        category: candidateCat,
        icon: candidateIcon,
        customEmojis: config.icons?.customEmojis,
        customSvgMap: config.icons?.customSvgMap,
      });
      const existingNorm = (existingSplit.emoji || '').replace(/\uFE0F/g, '');
      const targetNorm = (upgradedSpec.emoji || '').replace(/\uFE0F/g, '');
      if (existingNorm !== targetNorm || attentionChanged) {
        const displayTitle = formatDisplayTitle({
          body: validExistingBody,
          emoji: upgradedSpec.emoji,
          mode,
          attention: nextAttention,
        });
        if ([...displayTitle].length <= 52) {
          return {
            action: 'rename',
            title: displayTitle,
            body: validExistingBody,
            category: upgradedSpec.category,
            iconId: upgradedSpec.iconId,
            emoji: upgradedSpec.emoji,
            color: upgradedSpec.color,
            attention: nextAttention,
            reason,
          };
        }
      }
      return {
        action: 'keep',
        title: currentTitle,
        body: validExistingBody,
        category: upgradedSpec.category,
        iconId: upgradedSpec.iconId,
        emoji: existingSplit.emoji || upgradedSpec.emoji,
        color: upgradedSpec.color,
        attention: existingSplit.attention,
        reason,
      };
    }

    // Normal keep: align stored category with the kept title's actual leading emoji to prevent split-brain.
    const alignedCat = existingSpec ? existingSpec.category : candidateCat;
    const spec = resolveIconSpec(registry, {
      category: alignedCat,
      icon: candidateIcon,
      customEmojis: config.icons?.customEmojis,
      customSvgMap: config.icons?.customSvgMap,
    });

    // Promote keep -> rename when attention prefix changed, avoiding stamping ✅ onto unformatted trivial stubs.
    const shouldSyncAttention = attentionChanged && currentTitle.trim() && (
      isActiveAttention(nextAttention) ||
      existingSplit.attention !== 'none' ||
      Boolean(validExistingBody)
    );
    if (shouldSyncAttention) {
      const nextTitle = applyAttentionToTitle(currentTitle, nextAttention);
      if (nextTitle && nextTitle !== currentTitle && [...nextTitle].length <= 52) {
        return {
          action: 'rename',
          title: nextTitle,
          body: existingSplit.body || currentTitle,
          category: spec.category,
          iconId: spec.iconId,
          emoji: existingSplit.emoji || spec.emoji,
          color: spec.color,
          attention: nextAttention,
          reason,
        };
      }
    }

    return {
      action: 'keep',
      title: currentTitle,
      body: existingSplit.body || currentTitle,
      category: spec.category,
      iconId: spec.iconId,
      emoji: existingSplit.emoji || spec.emoji,
      color: spec.color,
      attention: existingSplit.attention,
      reason,
    };
  }

  let rawTitle = String(rawCandidate.title || '').trim();
  // Strip any leading attention or category emoji if model ignored instructions and prepended one
  const stripped = splitTitlePrefixes(rawTitle);
  let body = (stripped.attention !== 'none' || stripped.emoji) ? stripped.body.trim() : rawTitle;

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
    mode,
    attention: nextAttention,
  });

  if ([...displayTitle].length > 52) {
    throw new Error(`Final title exceeds 52 characters: ${[...displayTitle].length}`);
  }

  return {
    action: 'rename',
    title: displayTitle,
    body,
    category: spec.category,
    iconId: spec.iconId,
    emoji: spec.emoji,
    color: spec.color,
    attention: nextAttention,
    reason,
  };
}
