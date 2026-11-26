(() => {
  const VERSION = '0.1.0';
  if (globalThis.__fy1AgyRetitleBridge?.version === VERSION) return;
  try { globalThis.__fy1AgyRetitleBridge?.dispose?.(); } catch {}

  const STYLE_ATTR = 'data-fy1-retitle-style';
  const ICON_CLASS = 'fy1-rt-icon';
  const MASK_ATTR = 'data-fy1-retitle-masked';

  let state = {
    enabled: true,
    mode: 'svg_overlay', // 'svg_overlay' | 'emoji_only' | 'svg_only'
    iconMap: {},         // conversationId -> { iconId, svg, color, fill, emoji }
    emojiSpecs: {},      // emoji -> { iconId, svg, color, fill }
  };

  let observer = null;
  let rafId = 0;
  let disposed = false;
  const measureCache = new Map();
  let measureCtx = null;

  const fiberOf = el => {
    if (!el) return null;
    const key = Object.keys(el).find(k => k.startsWith('__reactFiber$'));
    return key ? el[key] : null;
  };

  const providersOf = el => {
    const out = [];
    for (let node = fiberOf(el); node; node = node.return) {
      if (node.tag === 10 && node.memoizedProps?.value !== undefined) {
        out.push(node.memoizedProps.value);
      }
    }
    return out;
  };

  const pageAnchor = () =>
    document.querySelector('[aria-label="Message input"],[data-agy-original-aria-label="Message input"]') ||
    document.querySelector('a[href="/customizations"]') ||
    document.querySelector('[role="navigation"][aria-label="Sidebar"]') ||
    document.querySelector('#root')?.firstElementChild ||
    document.body?.firstElementChild;

  const getStore = () => providersOf(pageAnchor()).map(v => v?.store).find(s => s?.getState && s?.dispatch) || null;
  const getService = () => providersOf(pageAnchor()).find(v => typeof v?.updateConversationAnnotations === 'function') || null;

  function ensureStyle() {
    let style = document.querySelector(`style[${STYLE_ATTR}]`);
    if (!style) {
      style = document.createElement('style');
      style.setAttribute(STYLE_ATTR, VERSION);
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent = `
      .${ICON_CLASS} {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 15px;
        height: 15px;
        flex: 0 0 15px;
        margin-right: 1px;
        vertical-align: middle;
        pointer-events: none;
        line-height: 1;
      }
      .${ICON_CLASS} > svg {
        width: 14px;
        height: 14px;
        display: block;
      }
      [${MASK_ATTR}="1"] {
        text-indent: var(--fy1-rt-indent, -1.55em) !important;
      }
    `;
  }

  function leadingEmojiPrefix(text) {
    const s = String(text || '');
    const m = s.match(/^([\p{Extended_Pictographic}\p{Emoji_Presentation}](?:\uFE0F|\u200D[\p{Extended_Pictographic}\p{Emoji_Presentation}])*)\s+/u);
    return m ? { full: m[0], emoji: m[1] } : null;
  }

  function measurePrefixPx(titleSpan, prefixStr) {
    const cs = getComputedStyle(titleSpan);
    const font = cs.font || `${cs.fontWeight || '400'} ${cs.fontSize || '14px'} ${cs.fontFamily || 'sans-serif'}`;
    const key = `${font}|${prefixStr}`;
    if (measureCache.has(key)) return measureCache.get(key);
    try {
      if (!measureCtx) {
        const canvas = document.createElement('canvas');
        measureCtx = canvas.getContext('2d');
      }
      if (measureCtx) {
        measureCtx.font = font;
        const w = Math.ceil(measureCtx.measureText(prefixStr).width * 10) / 10;
        if (w > 4 && w < 48) {
          measureCache.set(key, w);
          return w;
        }
      }
    } catch {}
    const fs = parseFloat(cs.fontSize || '14') || 14;
    return Math.round(fs * 1.48 * 10) / 10;
  }

  function clearRow(container, titleSpan) {
    const existing = container?.querySelector?.(`:scope > .${ICON_CLASS}`);
    if (existing) existing.remove();
    if (titleSpan) {
      titleSpan.removeAttribute(MASK_ATTR);
      titleSpan.style.removeProperty('--fy1-rt-indent');
    }
  }

  function buildSvgHtml(spec) {
    if (!spec?.svg) return '';
    if (spec.fill) {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" style="color:${spec.color || 'currentColor'}">${spec.svg}</svg>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:${spec.color || 'currentColor'}">${spec.svg}</svg>`;
  }

  function resolveSpecForRow(conversationId, text) {
    if (conversationId && state.iconMap?.[conversationId]) {
      return state.iconMap[conversationId];
    }
    const lead = leadingEmojiPrefix(text);
    if (!lead) return null;
    const normalized = lead.emoji.replace(/\uFE0F/g, '');
    return state.emojiSpecs?.[lead.emoji] || state.emojiSpecs?.[normalized] || null;
  }

  function findRowTargets() {
    const nav = document.querySelector('[role="navigation"][aria-label="Sidebar"]') || document;
    const targets = [];

    // 1. Native Antigravity sidebar rows
    for (const row of nav.querySelectorAll('[data-testid="conversation-row-sidebar"][data-cascade-id]')) {
      const cid = row.getAttribute('data-cascade-id') || '';
      const titleSpan = row.querySelector('span.truncate');
      const container = titleSpan?.parentElement;
      if (cid && titleSpan && container) {
        targets.push({ cid, container, titleSpan });
      }
    }

    // 2. agy-powertools running group rows (coexistence support)
    for (const item of nav.querySelectorAll('[data-testid="agy-sidebar-running-item"][data-conversation-id]')) {
      const cid = item.getAttribute('data-conversation-id') || '';
      const titleSpan = item.querySelector('.pt-run-title');
      const container = titleSpan?.parentElement;
      if (cid && titleSpan && container) {
        targets.push({ cid, container, titleSpan });
      }
    }

    return targets;
  }

  function renderAll() {
    if (disposed) return;
    const active = state.enabled && state.mode !== 'emoji_only';
    const targets = findRowTargets();

    if (!active) {
      for (const { container, titleSpan } of targets) clearRow(container, titleSpan);
      return;
    }

    ensureStyle();
    for (const { cid, container, titleSpan } of targets) {
      const text = titleSpan.textContent || '';
      const spec = resolveSpecForRow(cid, text);
      if (!spec?.svg) {
        clearRow(container, titleSpan);
        continue;
      }

      const iconKey = `${spec.iconId || ''}|${spec.color || ''}`;
      let badge = container.querySelector(`:scope > .${ICON_CLASS}`);
      if (!badge) {
        badge = document.createElement('span');
        badge.className = ICON_CLASS;
        badge.setAttribute('aria-hidden', 'true');
        container.insertBefore(badge, titleSpan);
      }
      if (badge.getAttribute('data-fy1-retitle-icon') !== iconKey) {
        badge.setAttribute('data-fy1-retitle-icon', iconKey);
        badge.innerHTML = buildSvgHtml(spec);
      }

      const lead = leadingEmojiPrefix(text);
      if (state.mode === 'svg_overlay' && lead) {
        const px = measurePrefixPx(titleSpan, lead.full);
        titleSpan.style.setProperty('--fy1-rt-indent', `-${px}px`);
        titleSpan.setAttribute(MASK_ATTR, '1');
      } else {
        titleSpan.removeAttribute(MASK_ATTR);
        titleSpan.style.removeProperty('--fy1-rt-indent');
      }
    }
  }

  function scheduleRender() {
    if (disposed || rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      renderAll();
    });
  }

  function startObserver() {
    if (observer || disposed) return;
    const root = document.querySelector('[role="navigation"][aria-label="Sidebar"]') || document.body;
    if (!root) return;
    observer = new MutationObserver(mutations => {
      for (const m of mutations) {
        if (m.target?.classList?.contains?.(ICON_CLASS)) continue;
        scheduleRender();
        break;
      }
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
  }

  function syncOverlay(nextState) {
    if (nextState && typeof nextState === 'object') {
      state = {
        enabled: nextState.enabled !== false,
        mode: nextState.mode || 'svg_overlay',
        iconMap: nextState.iconMap || {},
        emojiSpecs: nextState.emojiSpecs || {},
      };
    }
    startObserver();
    renderAll();
    return { rendered: findRowTargets().length, mode: state.mode, enabled: state.enabled };
  }

  function listSummaries() {
    const map = getStore()?.getState?.()?.trajectorySummaries?.summaries;
    if (!map || typeof map !== 'object') return {};
    const out = {};
    for (const [id, entry] of Object.entries(map)) {
      if (!entry) continue;
      out[id] = {
        id,
        summary: String(entry.summary || '').trim(),
        annotationTitle: String(entry.annotations?.title || '').trim(),
        archived: Boolean(entry.annotations?.archived),
        pinned: Boolean(entry.annotations?.pinned),
        parentConversationId: String(entry.parentConversationId || ''),
        projectId: String(entry.projectId || ''),
      };
    }
    return out;
  }

  function getConversationSummary(conversationId) {
    const entry = getStore()?.getState?.()?.trajectorySummaries?.summaries?.[conversationId];
    if (!entry) return null;
    return {
      id: conversationId,
      summary: String(entry.summary || '').trim(),
      annotationTitle: String(entry.annotations?.title || '').trim(),
      archived: Boolean(entry.annotations?.archived),
      pinned: Boolean(entry.annotations?.pinned),
      parentConversationId: String(entry.parentConversationId || ''),
      projectId: String(entry.projectId || ''),
    };
  }

  async function applyTitle(conversationId, title) {
    const clean = String(title || '').trim();
    if (!conversationId || !clean) return false;
    const svc = getService();
    if (!svc) return false;
    await svc.updateConversationAnnotations([conversationId], { title: clean }, true);
    scheduleRender();
    return true;
  }

  function dispose() {
    disposed = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    try { observer?.disconnect(); } catch {}
    observer = null;
    for (const el of document.querySelectorAll(`.${ICON_CLASS}`)) el.remove();
    for (const el of document.querySelectorAll(`[${MASK_ATTR}]`)) {
      el.removeAttribute(MASK_ATTR);
      el.style.removeProperty('--fy1-rt-indent');
    }
    for (const st of document.querySelectorAll(`style[${STYLE_ATTR}]`)) st.remove();
    measureCache.clear();
  }

  globalThis.__fy1AgyRetitleBridge = {
    version: VERSION,
    syncOverlay,
    listSummaries,
    getConversationSummary,
    applyTitle,
    dispose,
  };
})();
