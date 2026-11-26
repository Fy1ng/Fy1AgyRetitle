(() => {
  const VERSION = '0.3.0';
  if (globalThis.__fy1AgyRetitleBridge?.version === VERSION) return;
  try { globalThis.__fy1AgyRetitleBridge?.dispose?.(); } catch {}

  const STYLE_ATTR = 'data-fy1-retitle-style';
  const ICON_CLASS = 'fy1-rt-icon';
  const ATT_CLASS = 'fy1-rt-att';
  const MENU_CLASS = 'fy1-rt-att-menu';
  const MASK_ATTR = 'data-fy1-retitle-masked';

  const ATTENTION_META = {
    done: {
      id: 'done',
      emoji: '✅',
      label: '✓',
      menuLabel: '已完成',
      cls: 'fy1-rt-att-done',
      tooltip: '已完成 · 左键标为待确认 · 右键切换状态',
    },
    awaiting_confirmation: {
      id: 'awaiting_confirmation',
      emoji: '❓',
      label: '待确认',
      menuLabel: '待确认',
      cls: 'fy1-rt-att-confirm',
      tooltip: '待确认 · 左键标记完成 · 右键切换状态',
    },
    incomplete: {
      id: 'incomplete',
      emoji: '⏳',
      label: '未完',
      menuLabel: '未完结',
      cls: 'fy1-rt-att-incomplete',
      tooltip: '未完结 · 左键标记完成 · 右键切换状态',
    },
  };

  let state = {
    enabled: true,
    mode: 'svg_overlay', // 'svg_overlay' | 'emoji_only' | 'svg_only'
    attentionEnabled: true,
    iconMap: {},         // conversationId -> { iconId, svg, color, fill, emoji, attention }
    emojiSpecs: {},      // emoji -> { iconId, svg, color, fill }
  };

  let observer = null;
  let rafId = 0;
  let disposed = false;
  let activeMenu = null;
  const measureCache = new Map();
  let measureCtx = null;
  const pendingActions = [];
  let actionSeq = 0;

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

  function isDarkSurface() {
    try {
      const el = document.querySelector('[role="navigation"][aria-label="Sidebar"]') || document.body;
      const bg = getComputedStyle(el).backgroundColor || '';
      const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (!m) return false;
      const lum = (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255;
      return lum < 0.5;
    } catch {
      return false;
    }
  }

  function ensureStyle() {
    let style = document.querySelector(`style[${STYLE_ATTR}]`);
    if (!style) {
      style = document.createElement('style');
      style.setAttribute(STYLE_ATTR, VERSION);
      (document.head || document.documentElement).appendChild(style);
    }
    const dark = isDarkSurface();
    const doneStyle = dark
      ? 'background:rgba(34,197,94,0.16);color:#86EFAC;border:1px solid rgba(74,222,128,0.34);'
      : 'background:#ECFDF5;color:#15803D;border:1px solid #86EFAC;';
    const doneHover = dark
      ? 'background:rgba(249,115,22,0.24);color:#FDBA74;border-color:rgba(251,146,60,0.55);'
      : 'background:#FFF7ED;color:#C2410C;border-color:#FDBA74;';
    const confirmStyle = dark
      ? 'background:rgba(249,115,22,0.22);color:#FDBA74;border:1px solid rgba(251,146,60,0.48);'
      : 'background:#FFF7ED;color:#C2410C;border:1px solid #FDBA74;';
    const incompleteStyle = dark
      ? 'background:rgba(239,68,68,0.22);color:#FCA5A5;border:1px solid rgba(248,113,113,0.48);'
      : 'background:#FEF2F2;color:#B91C1C;border:1px solid #FCA5A5;';
    const pendingHover = dark
      ? 'background:rgba(34,197,94,0.26);color:#86EFAC;border-color:rgba(74,222,128,0.55);'
      : 'background:#DCFCE7;color:#15803D;border-color:#4ADE80;';
    const menuBg = dark
      ? 'background:#1F2024;color:#F4F4F5;border:1px solid rgba(255,255,255,0.12);box-shadow:0 8px 24px rgba(0,0,0,0.45);'
      : 'background:#FFFFFF;color:#18181B;border:1px solid #E4E4E7;box-shadow:0 8px 24px rgba(15,23,42,0.14);';
    const menuHover = dark ? 'rgba(255,255,255,0.08)' : '#F4F4F5';

    style.textContent = `
      .${ATT_CLASS} {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 15px;
        padding: 0 4px;
        margin-right: 4px;
        border-radius: 4px;
        font-size: 10px;
        font-weight: 600;
        line-height: 1;
        letter-spacing: 0.01em;
        white-space: nowrap;
        flex: 0 0 auto;
        vertical-align: middle;
        pointer-events: auto;
        position: relative;
        z-index: 5;
        cursor: pointer;
        user-select: none;
        box-sizing: border-box;
        transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease, transform 90ms ease;
      }
      .${ATT_CLASS}:active {
        transform: scale(0.94);
      }
      .${ATT_CLASS}.fy1-rt-att-done {
        width: 16px;
        padding: 0;
        font-size: 10px;
        font-weight: 700;
        ${doneStyle}
      }
      .${ATT_CLASS}.fy1-rt-att-done:hover {
        ${doneHover}
      }
      .${ATT_CLASS}.fy1-rt-att-confirm {
        ${confirmStyle}
      }
      .${ATT_CLASS}.fy1-rt-att-incomplete {
        ${incompleteStyle}
      }
      .${ATT_CLASS}.fy1-rt-att-confirm:hover,
      .${ATT_CLASS}.fy1-rt-att-incomplete:hover {
        ${pendingHover}
      }
      .${MENU_CLASS} {
        position: fixed;
        z-index: 99999;
        min-width: 112px;
        padding: 4px;
        border-radius: 8px;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 12px;
        ${menuBg}
      }
      .${MENU_CLASS}-item {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 100%;
        padding: 5px 8px;
        border: none;
        border-radius: 5px;
        background: transparent;
        color: inherit;
        font-size: 12px;
        line-height: 1.25;
        text-align: left;
        cursor: pointer;
      }
      .${MENU_CLASS}-item:hover {
        background: ${menuHover};
      }
      .${MENU_CLASS}-dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        flex: 0 0 7px;
      }
      .${MENU_CLASS}-check {
        margin-left: auto;
        font-size: 11px;
        opacity: 0.75;
      }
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

  function leadingPrefixes(text) {
    const s = String(text || '');
    let rest = s;
    let attention = 'none';
    let attentionFull = '';
    const am = rest.match(/^(✅|❓|⏳)\uFE0F?\s+/u);
    if (am) {
      attention = am[1] === '✅'
        ? 'done'
        : (am[1] === '❓' ? 'awaiting_confirmation' : 'incomplete');
      attentionFull = am[0];
      rest = rest.slice(am[0].length);
    }
    const em = rest.match(/^([\p{Extended_Pictographic}\p{Emoji_Presentation}](?:\uFE0F|\u200D[\p{Extended_Pictographic}\p{Emoji_Presentation}])*)\s+/u);
    const emojiFull = em ? em[0] : '';
    const emoji = em ? em[1] : '';
    return {
      attention,
      attentionFull,
      emoji,
      emojiFull,
      restWithoutAttention: rest,
    };
  }

  function applyAttentionPrefix(title, nextState) {
    const trimmed = String(title || '').trim();
    if (!trimmed) return '';
    const { restWithoutAttention } = leadingPrefixes(trimmed);
    const body = restWithoutAttention.trim();
    if (!body) return trimmed;
    const meta = ATTENTION_META[nextState];
    return meta?.emoji ? `${meta.emoji} ${body}` : body;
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
        if (w > 4 && w < 96) {
          measureCache.set(key, w);
          return w;
        }
      }
    } catch {}
    const fs = parseFloat(cs.fontSize || '14') || 14;
    return Math.round(fs * 1.48 * Math.max(1, [...prefixStr.trim()].length) * 10) / 10;
  }

  function clearRow(container, titleSpan) {
    const existingAtt = container?.querySelector?.(`:scope > .${ATT_CLASS}`);
    if (existingAtt) existingAtt.remove();
    const existingIcon = container?.querySelector?.(`:scope > .${ICON_CLASS}`);
    if (existingIcon) existingIcon.remove();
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

  function resolveSpecForRow(conversationId, lead) {
    if (conversationId && state.iconMap?.[conversationId]?.svg) {
      return state.iconMap[conversationId];
    }
    if (!lead.emoji) return null;
    const normalized = lead.emoji.replace(/\uFE0F/g, '');
    return state.emojiSpecs?.[lead.emoji] || state.emojiSpecs?.[normalized] || null;
  }

  function closeMenu() {
    if (activeMenu) {
      try { activeMenu.remove(); } catch {}
      activeMenu = null;
    }
  }

  async function setRowAttention(cid, currentText, nextState) {
    if (!cid || !currentText) return false;
    const nextTitle = applyAttentionPrefix(currentText, nextState);
    if (!nextTitle || nextTitle === currentText) return false;

    const svc = getService();
    if (!svc) return false;
    await svc.updateConversationAnnotations([cid], { title: nextTitle }, true);

    if (state.iconMap?.[cid]) {
      state.iconMap[cid] = { ...state.iconMap[cid], attention: nextState };
    }

    const ev = {
      actionId: `${Date.now()}-${++actionSeq}`,
      type: 'set_attention',
      conversationId: cid,
      previousTitle: currentText,
      newTitle: nextTitle,
      attention: nextState,
      timestamp: Date.now(),
    };
    let sentViaBinding = false;
    try {
      if (typeof globalThis.__fy1RetitleReportAction === 'function') {
        globalThis.__fy1RetitleReportAction(JSON.stringify(ev));
        sentViaBinding = true;
      }
    } catch {}
    if (!sentViaBinding) {
      pendingActions.push(ev);
      if (pendingActions.length > 100) pendingActions.shift();
    }
    scheduleRender();
    return true;
  }

  function openStateMenu(anchorEl, cid, currentText, currentState) {
    closeMenu();
    ensureStyle();
    const menu = document.createElement('div');
    menu.className = MENU_CLASS;
    menu.setAttribute('role', 'menu');

    const choices = [
      { id: 'done', label: '已完成', dot: '#22C55E' },
      { id: 'awaiting_confirmation', label: '待确认', dot: '#F97316' },
      { id: 'incomplete', label: '未完结', dot: '#EF4444' },
    ];

    for (const ch of choices) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `${MENU_CLASS}-item`;
      btn.innerHTML = `<span class="${MENU_CLASS}-dot" style="background:${ch.dot}"></span><span>${ch.label}</span>${currentState === ch.id ? `<span class="${MENU_CLASS}-check">✓</span>` : ''}`;
      btn.addEventListener('mousedown', e => {
        e.preventDefault();
        e.stopPropagation();
      });
      btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        closeMenu();
        void setRowAttention(cid, currentText, ch.id);
      });
      menu.appendChild(btn);
    }

    document.body.appendChild(menu);
    const rect = anchorEl.getBoundingClientRect();
    const mw = menu.offsetWidth || 116;
    const mh = menu.offsetHeight || 96;
    const left = Math.min(Math.max(6, rect.left), Math.max(6, window.innerWidth - mw - 6));
    const top = rect.bottom + mh + 6 <= window.innerHeight
      ? rect.bottom + 4
      : Math.max(6, rect.top - mh - 4);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    activeMenu = menu;
  }

  function onGlobalPointerDown(e) {
    if (activeMenu && !activeMenu.contains(e.target)) {
      closeMenu();
    }
  }

  function onGlobalKeyDown(e) {
    if (e.key === 'Escape') closeMenu();
  }

  function onGlobalScroll() {
    if (activeMenu) closeMenu();
  }

  function bindPillInteractions(attPill) {
    if (attPill.dataset.fy1Bound === '1') return;
    attPill.dataset.fy1Bound = '1';

    const swallow = e => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };
    attPill.addEventListener('pointerdown', swallow, true);
    attPill.addEventListener('mousedown', swallow, true);
    attPill.addEventListener('mouseup', swallow, true);

    attPill.addEventListener('click', e => {
      swallow(e);
      closeMenu();
      const cid = attPill.getAttribute('data-fy1-cid') || '';
      const curState = attPill.getAttribute('data-fy1-att') || 'done';
      const titleSpan = attPill.parentElement?.querySelector?.('span.truncate, .pt-run-title');
      const currentText = (titleSpan?.textContent || '').trim();
      if (!cid || !currentText) return;
      // Left-click: pending -> done; done -> awaiting_confirmation
      const nextState = curState === 'done' ? 'awaiting_confirmation' : 'done';
      void setRowAttention(cid, currentText, nextState);
    }, true);

    attPill.addEventListener('contextmenu', e => {
      swallow(e);
      const cid = attPill.getAttribute('data-fy1-cid') || '';
      const curState = attPill.getAttribute('data-fy1-att') || 'done';
      const titleSpan = attPill.parentElement?.querySelector?.('span.truncate, .pt-run-title');
      const currentText = (titleSpan?.textContent || '').trim();
      if (!cid || !currentText) return;
      openStateMenu(attPill, cid, currentText, curState);
    }, true);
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
      closeMenu();
      for (const { container, titleSpan } of targets) clearRow(container, titleSpan);
      return;
    }

    ensureStyle();
    for (const { cid, container, titleSpan } of targets) {
      const text = titleSpan.textContent || '';
      const lead = leadingPrefixes(text);
      const spec = resolveSpecForRow(cid, lead);
      const attMeta = (state.attentionEnabled !== false && lead.attention !== 'none')
        ? ATTENTION_META[lead.attention]
        : null;

      if (!spec?.svg && !attMeta) {
        clearRow(container, titleSpan);
        continue;
      }

      // 1. Clickable attention pill (leftmost before icon)
      let attPill = container.querySelector(`:scope > .${ATT_CLASS}`);
      if (attMeta) {
        if (!attPill) {
          attPill = document.createElement('span');
          attPill.setAttribute('role', 'button');
          container.insertBefore(attPill, container.querySelector(`:scope > .${ICON_CLASS}`) || titleSpan);
        }
        bindPillInteractions(attPill);
        const nextClass = `${ATT_CLASS} ${attMeta.cls}`;
        if (attPill.className !== nextClass) attPill.className = nextClass;
        if (attPill.textContent !== attMeta.label) attPill.textContent = attMeta.label;
        if (attPill.getAttribute('data-fy1-cid') !== cid) attPill.setAttribute('data-fy1-cid', cid);
        if (attPill.getAttribute('data-fy1-att') !== attMeta.id) attPill.setAttribute('data-fy1-att', attMeta.id);
        if (attPill.getAttribute('title') !== attMeta.tooltip) attPill.setAttribute('title', attMeta.tooltip);
      } else if (attPill) {
        attPill.remove();
      }

      // 2. Category / Tech SVG icon
      let badge = container.querySelector(`:scope > .${ICON_CLASS}`);
      if (spec?.svg) {
        const iconKey = `${spec.iconId || ''}|${spec.color || ''}`;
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
      } else if (badge) {
        badge.remove();
      }

      // 3. Mask underlying prefix cleanly without mutating React's TextNode
      let maskPrefix = '';
      if (attMeta && lead.attentionFull) maskPrefix += lead.attentionFull;
      if (state.mode === 'svg_overlay' && spec?.svg && lead.emojiFull) maskPrefix += lead.emojiFull;

      if (maskPrefix) {
        const px = measurePrefixPx(titleSpan, maskPrefix);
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
        if (
          m.target?.classList?.contains?.(ICON_CLASS) ||
          m.target?.classList?.contains?.(ATT_CLASS) ||
          m.target?.classList?.contains?.(MENU_CLASS)
        ) continue;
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
        attentionEnabled: nextState.attentionEnabled !== false,
        iconMap: nextState.iconMap || {},
        emojiSpecs: nextState.emojiSpecs || {},
      };
    }
    startObserver();
    renderAll();
    return { rendered: findRowTargets().length, mode: state.mode, enabled: state.enabled, version: VERSION };
  }

  function drainPendingActions() {
    if (!pendingActions.length) return [];
    return pendingActions.splice(0, pendingActions.length);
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

  document.addEventListener('pointerdown', onGlobalPointerDown, true);
  document.addEventListener('keydown', onGlobalKeyDown, true);
  window.addEventListener('scroll', onGlobalScroll, true);

  function dispose() {
    disposed = true;
    closeMenu();
    document.removeEventListener('pointerdown', onGlobalPointerDown, true);
    document.removeEventListener('keydown', onGlobalKeyDown, true);
    window.removeEventListener('scroll', onGlobalScroll, true);
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    try { observer?.disconnect(); } catch {}
    observer = null;
    for (const el of document.querySelectorAll(`.${ATT_CLASS}`)) el.remove();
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
    drainPendingActions,
    listSummaries,
    getConversationSummary,
    applyTitle,
    dispose,
  };
})();
