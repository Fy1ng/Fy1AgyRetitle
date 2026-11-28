(() => {
  const VERSION = '0.5.3';
  if (globalThis.__fy1AgyRetitleBridge?.version === VERSION) return;
  try { globalThis.__fy1AgyRetitleBridge?.dispose?.(); } catch {}

  const STYLE_ATTR = 'data-fy1-retitle-style';
  const ICON_CLASS = 'fy1-rt-icon';
  const ATT_CLASS = 'fy1-rt-att';
  const MENU_CLASS = 'fy1-rt-att-menu';
  const TIP_CLASS = 'fy1-rt-tooltip';
  const RENAME_CLASS = 'fy1-rt-rename-pop';
  const MASK_ATTR = 'data-fy1-retitle-masked';
  const INBOX_HOST_ATTR = 'data-fy1-retitle-inbox-host';
  const UNIFIED_SCROLL_ATTR = 'data-fy1-unified-scroll';
  const SB_TRACK_CLASS = 'fy1-rt-sb-track';
  const SB_THUMB_CLASS = 'fy1-rt-sb-thumb';
  const LS_COLLAPSED = 'fy1_retitle_inbox_collapsed';
  const LS_FILTER = 'fy1_retitle_inbox_filter';
  const INBOX_PREVIEW_LIMIT = 6;
  const TOOLTIP_DELAY_MS = 300;
  const TOOLTIP_WARM_WINDOW_MS = 200;

  // Exact Antigravity native Material Symbols SVGs (16x16, viewBox 0 -960 960 960)
  const SVG_ARCHIVE = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92Z"/></svg>';
  const SVG_STOP = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M320-320h320v-320H320v320ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Z"/></svg>';
  const SVG_PIN = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M620-471.54L691.54-400v60H510v220L480-90l-30-30V-340H268.46v-60L340-471.54V-760H300v-60H660v60H620v288.46ZM354-400H606l-46-46V-760H400v314l-46,46Z"/></svg>';
  const SVG_PIN_FILLED = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M620-471.54L691.54-400v60H510v220L480-90l-30-30V-340H268.46v-60L340-471.54V-760H300v-60H660v60H620v288.46Z"/></svg>';
  const SVG_MORE = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"/></svg>';
  const SVG_FOLDER_SM = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>';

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
    unread: {
      id: 'unread',
      emoji: '',
      label: '待查看',
      menuLabel: '标为已读',
      cls: 'fy1-rt-att-unread',
      tooltip: '待查看 · 左键标为已读 · 右键切换状态或忽略项目',
    },
  };

  let state = {
    enabled: true,
    mode: 'svg_overlay',
    attentionEnabled: true,
    sidebarInbox: {
      enabled: true,
      includeUnread: true,
      sortMode: 'attention_first',
      ignoredProjects: [],
      maxHeightPx: 220,
    },
    iconMap: {},
    emojiSpecs: {},
  };

  let observer = null;
  let titlebarObserver = null;
  let titlebarRoot = null;
  let unifiedScrollEl = null;
  let unifiedSbTrack = null;
  let unifiedSbThumb = null;
  let unifiedSbResizeObs = null;
  let unifiedSbRaf = 0;
  let unifiedSbHideTimer = null;
  let unifiedSbShowUntil = 0;
  let unifiedSbHoverOuter = false;
  let unifiedSbHoverTrack = false;
  let unifiedSbDrag = null;
  let storeUnsub = null;
  let storeTimer = null;
  let routerUnsub = null;
  let rafId = 0;
  let disposed = false;
  let activeMenu = null;
  let activeRenamePop = null;
  let activeTooltipEl = null;
  let tooltipTargetEl = null;
  let tooltipCid = '';
  let tooltipTimer = null;
  let tooltipLastClosedAt = 0;
  let lastInboxSig = '';
  let lastStyleKey = '';
  let markAllArmedUntil = 0;
  let markAllTimer = null;
  const measureCache = new Map();
  let measureCtx = null;
  const pendingActions = [];
  const optimisticReadAt = new Map();
  let actionSeq = 0;

  let inboxCollapsed = false;
  let inboxFilter = 'all';
  let inboxShowAll = false;
  try {
    inboxCollapsed = globalThis.localStorage?.getItem(LS_COLLAPSED) === '1';
    const savedFilter = globalThis.localStorage?.getItem(LS_FILTER) || 'all';
    if (['all', 'awaiting_confirmation', 'incomplete', 'unread'].includes(savedFilter)) {
      inboxFilter = savedFilter;
    }
  } catch {}

  const hasDom = () => typeof document !== 'undefined' && Boolean(document?.querySelector);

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

  const pageAnchor = () => {
    if (!hasDom()) return null;
    return (
      document.querySelector('[aria-label="Message input"],[data-agy-original-aria-label="Message input"]') ||
      document.querySelector('a[href="/customizations"]') ||
      document.querySelector('[role="navigation"][aria-label="Sidebar"]') ||
      document.querySelector('#root')?.firstElementChild ||
      document.body?.firstElementChild
    );
  };

  const getStore = () => providersOf(pageAnchor()).map(v => v?.store).find(s => s?.getState && s?.dispatch) || null;
  const getService = () => providersOf(pageAnchor()).find(v => typeof v?.updateConversationAnnotations === 'function') || null;
  const getRouter = () => {
    for (const v of providersOf(pageAnchor())) {
      if (!v || typeof v !== 'object') continue;
      if (typeof v.navigate === 'function' && v.state?.location) return v;
      if (v.router && typeof v.router.navigate === 'function') return v.router;
    }
    return null;
  };

  function currentConversationId() {
    const router = getRouter();
    const pathname = String(router?.state?.location?.pathname || (typeof location !== 'undefined' ? location.pathname : '') || '');
    const m = pathname.match(/^\/c\/([^/?#]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  function isDarkSurface() {
    if (!hasDom()) return false;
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

  function sampleNativeTypography(dark) {
    const out = {
      fontSize: '14px',
      fontWeight: '350',
      lineHeight: '20px',
      color: dark ? '#E4E4E7' : '#3F3F46',
      mutedColor: dark ? '#A1A1AA' : '#71717A',
      secFontSize: '12px',
      secFontWeight: '450',
      secLineHeight: '16px',
      secColor: dark ? '#F4F4F5' : 'rgb(10, 10, 12)',
      secOpacity: '0.5',
    };
    if (!hasDom()) return out;
    try {
      const nav = document.querySelector('[role="navigation"][aria-label="Sidebar"]');
      const nativeTitle = nav?.querySelector('[data-testid="conversation-row-sidebar"] span.truncate');
      if (nativeTitle) {
        const cs = getComputedStyle(nativeTitle);
        out.fontSize = cs.fontSize || out.fontSize;
        out.fontWeight = cs.fontWeight || out.fontWeight;
        out.lineHeight = cs.lineHeight || out.lineHeight;
        out.color = cs.color || out.color;
      }
      const secHeading = nav?.querySelector('[data-testid="section-header"] h2');
      if (secHeading) {
        const scs = getComputedStyle(secHeading);
        out.secFontSize = scs.fontSize || out.secFontSize;
        out.secFontWeight = scs.fontWeight || out.secFontWeight;
        out.secLineHeight = scs.lineHeight || out.secLineHeight;
        out.secColor = scs.color || out.secColor;
        out.secOpacity = scs.opacity || out.secOpacity;
      }
    } catch {}
    return out;
  }

  function ensureStyle() {
    if (!hasDom()) return;
    const dark = isDarkSurface();
    const typo = sampleNativeTypography(dark);
    const styleKey = `${dark ? 'D' : 'L'}|${typo.fontSize}|${typo.fontWeight}|${typo.lineHeight}|${typo.color}|${typo.secFontSize}|${typo.secFontWeight}|${typo.secColor}|${typo.secOpacity}`;
    let style = document.querySelector(`style[${STYLE_ATTR}]`);
    if (style && lastStyleKey === styleKey) return;
    lastStyleKey = styleKey;
    if (!style) {
      style = document.createElement('style');
      style.setAttribute(STYLE_ATTR, VERSION);
      (document.head || document.documentElement).appendChild(style);
    }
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
    const unreadStyle = dark
      ? 'background:rgba(59,130,246,0.22);color:#93C5FD;border:1px solid rgba(96,165,250,0.48);'
      : 'background:#EFF6FF;color:#1D4ED8;border:1px solid #93C5FD;';
    const pendingHover = dark
      ? 'background:rgba(34,197,94,0.26);color:#86EFAC;border-color:rgba(74,222,128,0.55);'
      : 'background:#DCFCE7;color:#15803D;border-color:#4ADE80;';
    const menuBg = dark
      ? 'background:#1F2024;color:#F4F4F5;border:1px solid rgba(255,255,255,0.12);box-shadow:0 8px 24px rgba(0,0,0,0.45);'
      : 'background:#FFFFFF;color:#18181B;border:1px solid #E4E4E7;box-shadow:0 8px 24px rgba(15,23,42,0.14);';
    const menuHover = dark ? 'rgba(255,255,255,0.08)' : '#F4F4F5';
    const sepColor = dark ? 'rgba(255,255,255,0.1)' : '#E4E4E7';
    const tabActiveBg = dark ? 'rgba(255,255,255,0.11)' : 'rgba(15,23,42,0.075)';
    const tabHoverBg = dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.045)';
    const dangerColor = dark ? '#FCA5A5' : '#DC2626';
    const dangerBg = dark ? 'rgba(239,68,68,0.18)' : '#FEE2E2';

    style.textContent = `
      .${ATT_CLASS} {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        height: 16px;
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
      .${ATT_CLASS}.fy1-rt-att-unread {
        ${unreadStyle}
      }
      .${ATT_CLASS}.fy1-rt-att-confirm:hover,
      .${ATT_CLASS}.fy1-rt-att-incomplete:hover,
      .${ATT_CLASS}.fy1-rt-att-unread:hover {
        ${pendingHover}
      }
      .${MENU_CLASS} {
        position: fixed;
        z-index: 99999;
        min-width: 152px;
        max-width: 248px;
        padding: 4px;
        border-radius: 8px;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 12px;
        ${menuBg}
      }
      .${MENU_CLASS}-sep {
        height: 1px;
        margin: 4px 6px;
        background: ${sepColor};
      }
      .${MENU_CLASS}-item {
        display: flex;
        align-items: center;
        gap: 7px;
        width: 100%;
        padding: 5px 8px;
        border: none;
        border-radius: 5px;
        background: transparent;
        color: inherit;
        font-size: 12px;
        line-height: 1.3;
        text-align: left;
        cursor: pointer;
        box-sizing: border-box;
      }
      .${MENU_CLASS}-item:hover {
        background: ${menuHover};
      }
      .${MENU_CLASS}-item[data-danger="1"] {
        color: ${dangerColor};
      }
      .${MENU_CLASS}-item[data-armed="1"] {
        background: ${dangerBg};
        color: ${dangerColor};
        font-weight: 600;
      }
      .${MENU_CLASS}-label {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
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
      .${RENAME_CLASS} {
        position: fixed;
        z-index: 99999;
        width: 280px;
        max-width: calc(100vw - 16px);
        padding: 10px;
        border-radius: 10px;
        font-family: system-ui, -apple-system, sans-serif;
        ${menuBg}
      }
      .${RENAME_CLASS}-title {
        font-size: 12px;
        font-weight: 500;
        color: var(--muted-foreground, ${typo.mutedColor});
        margin-bottom: 6px;
      }
      .${RENAME_CLASS}-input {
        width: 100%;
        padding: 6px 8px;
        border-radius: 6px;
        border: 1px solid ${sepColor};
        background: var(--background, ${dark ? '#141417' : '#FAFAFA'});
        color: inherit;
        font: inherit;
        font-size: 13px;
        box-sizing: border-box;
        outline: none;
      }
      .${RENAME_CLASS}-input:focus {
        border-color: var(--primary, #3B82F6);
      }
      .${RENAME_CLASS}-btns {
        display: flex;
        justify-content: flex-end;
        gap: 6px;
        margin-top: 8px;
      }
      .${RENAME_CLASS}-btn {
        border: 1px solid ${sepColor};
        border-radius: 6px;
        padding: 4px 10px;
        font-size: 12px;
        cursor: pointer;
        background: transparent;
        color: inherit;
      }
      .${RENAME_CLASS}-btn-ok {
        border-color: var(--primary, #3B82F6);
        background: var(--primary, #3B82F6);
        color: var(--primary-foreground, #FFFFFF);
      }
      .${TIP_CLASS} {
        position: fixed;
        z-index: 99998;
        max-width: 320px;
        padding: 8px 10px;
        border-radius: 8px;
        pointer-events: none;
        font-family: inherit;
        opacity: 0;
        transform: translate3d(-2px, 0, 0) scale(0.985);
        transition: opacity 110ms ease, transform 110ms cubic-bezier(0.16, 1, 0.3, 1);
        ${menuBg}
      }
      .${TIP_CLASS}[data-open="1"] {
        opacity: 1;
        transform: translate3d(0, 0, 0) scale(1);
      }
      .${TIP_CLASS}-title {
        display: flex;
        align-items: flex-start;
        gap: 5px;
        font-size: 13px;
        font-weight: 450;
        line-height: 1.4;
        color: var(--foreground, ${typo.color});
        word-break: break-word;
      }
      .${TIP_CLASS}-title > .${ICON_CLASS} {
        margin-top: 2px;
      }
      .${TIP_CLASS}-meta {
        display: flex;
        align-items: center;
        gap: 5px;
        margin-top: 4px;
        font-size: 11.5px;
        line-height: 1.35;
        color: var(--muted-foreground, ${typo.mutedColor});
      }
      .${ICON_CLASS} {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 16px;
        height: 16px;
        flex: 0 0 16px;
        margin-right: 1px;
        vertical-align: middle;
        pointer-events: none;
        line-height: 1;
      }
      .${ICON_CLASS} > svg {
        width: 16px;
        height: 16px;
        display: block;
      }
      [data-testid="breadcrumb-segment"] > .${ATT_CLASS} {
        margin-right: 5px;
      }
      [data-testid="breadcrumb-segment"] > .${ICON_CLASS} {
        margin-right: 4px;
      }
      [${MASK_ATTR}="1"] {
        text-indent: var(--fy1-rt-indent, -1.55em) !important;
      }

      /* Unified outer scroll container coordination (zero React node reparenting) */
      [${UNIFIED_SCROLL_ATTR}="1"],
      [${UNIFIED_SCROLL_ATTR}="1"] [data-testid="conversation-list-sidebar"],
      [${UNIFIED_SCROLL_ATTR}="1"] [data-sidebar-scroll-container="true"] {
        overflow-y: hidden !important;
        scrollbar-width: none !important;
      }
      [${UNIFIED_SCROLL_ATTR}="1"]::-webkit-scrollbar,
      [${UNIFIED_SCROLL_ATTR}="1"] [data-testid="conversation-list-sidebar"]::-webkit-scrollbar,
      [${UNIFIED_SCROLL_ATTR}="1"] [data-sidebar-scroll-container="true"]::-webkit-scrollbar {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
      }
      [${UNIFIED_SCROLL_ATTR}="1"] > :not([${INBOX_HOST_ATTR}]) {
        flex: 0 0 100% !important;
        height: 100% !important;
        min-height: 100% !important;
      }
      .${SB_TRACK_CLASS} {
        position: fixed;
        z-index: 51;
        width: 12px;
        display: flex;
        justify-content: flex-end;
        align-items: flex-start;
        user-select: none;
        touch-action: none;
        opacity: 0;
        pointer-events: none;
        transition: opacity 150ms ease-out;
      }
      .${SB_TRACK_CLASS}[data-visible="true"] {
        opacity: 1;
        pointer-events: auto;
      }
      .${SB_THUMB_CLASS} {
        width: 6px;
        border-radius: 9999px;
        background-color: rgba(128, 128, 128, 0.38);
        transition: width 150ms ease-out, background-color 150ms ease-out;
        will-change: transform, height;
      }
      .${SB_TRACK_CLASS}[data-expanded="true"] .${SB_THUMB_CLASS} {
        width: 9px;
        background-color: rgba(128, 128, 128, 0.62);
      }

      /* Top sidebar pending & unread inbox group (inside scrollArea; outer already provides 16px row-gap) */
      .fy1-rt-inbox-host {
        padding: 0 8px 0;
        flex-shrink: 0;
        width: 100%;
        min-width: 0;
        box-sizing: border-box;
      }
      .fy1-rt-inbox {
        display: flex;
        flex-direction: column;
        gap: 3px;
        padding: 0;
        width: 100%;
        min-width: 0;
      }
      .fy1-rt-inbox-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        padding: 4px 6px 4px 8px;
        min-height: 24px;
        box-sizing: border-box;
      }
      .fy1-rt-inbox-toggle {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        min-width: 0;
        flex: 0 1 auto;
        padding: 0;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: ${typo.secColor};
        opacity: ${typo.secOpacity};
        font: inherit;
        font-size: ${typo.secFontSize};
        font-weight: ${typo.secFontWeight};
        line-height: ${typo.secLineHeight};
        cursor: pointer;
        text-align: left;
        user-select: none;
        transition: opacity 140ms ease;
      }
      .fy1-rt-inbox-toggle:hover {
        opacity: 0.78;
      }
      .fy1-rt-inbox-chev {
        width: 14px;
        height: 14px;
        flex: 0 0 14px;
        opacity: 0.5;
        transition: opacity 150ms ease, transform 150ms ease;
      }
      .fy1-rt-inbox-toggle:hover .fy1-rt-inbox-chev {
        opacity: 0.85;
      }
      .fy1-rt-inbox-toggle[aria-expanded="true"] .fy1-rt-inbox-chev {
        transform: rotate(90deg);
      }
      .fy1-rt-inbox-count {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin-left: 4px;
        min-width: 16px;
        height: 15px;
        padding: 0 5px;
        border-radius: 9999px;
        background: ${tabActiveBg};
        color: ${typo.secColor};
        font-size: 11px;
        font-weight: ${typo.secFontWeight};
        line-height: 1;
        font-variant-numeric: tabular-nums;
      }
      .fy1-rt-inbox-head-actions {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        margin-left: auto;
        flex: 0 0 auto;
      }
      .fy1-rt-inbox-action {
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: var(--muted-foreground, ${typo.mutedColor});
        font: inherit;
        font-size: 11.5px;
        font-weight: ${typo.fontWeight};
        line-height: 1;
        padding: 3px 6px;
        cursor: pointer;
        white-space: nowrap;
        flex: 0 0 auto;
        transition: background-color 120ms ease, color 120ms ease;
      }
      .fy1-rt-inbox-action:hover {
        background: ${tabHoverBg};
        color: ${typo.color};
      }
      .fy1-rt-inbox-action[data-armed="1"] {
        background: ${dark ? 'rgba(59,130,246,0.22)' : '#DBEAFE'};
        color: ${dark ? '#93C5FD' : '#1D4ED8'};
        font-weight: 500;
      }
      .fy1-rt-inbox-tabs {
        display: flex;
        align-items: center;
        gap: 3px;
        padding: 0 4px 2px;
        flex-wrap: wrap;
      }
      .fy1-rt-inbox-tab {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: var(--muted-foreground, ${typo.mutedColor});
        font: inherit;
        font-size: 12px;
        font-weight: ${typo.fontWeight};
        line-height: 1.25;
        padding: 2px 6px;
        cursor: pointer;
        white-space: nowrap;
        transition: background-color 120ms ease, color 120ms ease;
      }
      .fy1-rt-inbox-tab:hover {
        background: ${tabHoverBg};
        color: ${typo.color};
      }
      .fy1-rt-inbox-tab[aria-pressed="true"] {
        background: ${tabActiveBg};
        color: ${typo.color};
        font-weight: 500;
      }
      .fy1-rt-inbox-tab-n {
        font-size: 11px;
        font-weight: ${typo.fontWeight};
        opacity: 0.78;
        font-variant-numeric: tabular-nums;
      }
      .fy1-rt-inbox-list {
        display: flex;
        flex-direction: column;
        gap: 1px;
        padding: 1px 0;
      }
      .fy1-rt-inbox-item {
        display: flex;
        flex-direction: column;
        gap: 1px;
        width: 100%;
        min-width: 0;
        padding: 5px 6px;
        border-radius: 7px;
        text-decoration: none;
        color: ${typo.color};
        background: transparent;
        cursor: pointer;
        box-sizing: border-box;
        transition: background-color 120ms ease;
      }
      .fy1-rt-inbox-item:hover {
        background: var(--sidebar-muted, var(--secondary, ${tabHoverBg}));
      }
      .fy1-rt-inbox-item[aria-current="page"] {
        background: var(--sidebar-muted, var(--secondary, ${tabActiveBg}));
      }
      .fy1-rt-inbox-item[aria-current="page"] .fy1-rt-inbox-title {
        font-weight: ${typo.fontWeight};
        color: var(--foreground, ${typo.color});
      }
      .fy1-rt-inbox-top {
        display: flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
      }
      .fy1-rt-inbox-top > .${ATT_CLASS} {
        margin-right: 1px;
      }
      .fy1-rt-inbox-top > .${ICON_CLASS} {
        margin-right: 0;
      }
      .fy1-rt-inbox-title {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: ${typo.fontSize};
        font-weight: ${typo.fontWeight};
        line-height: ${typo.lineHeight};
        color: ${typo.color};
      }
      .fy1-rt-inbox-tail {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex: 0 0 auto;
        margin-left: 4px;
      }
      .fy1-rt-inbox-hover-actions {
        display: none;
        align-items: center;
        gap: 1px;
        flex: 0 0 auto;
        margin-left: 2px;
      }
      .fy1-rt-inbox-item:hover .fy1-rt-inbox-tail,
      .fy1-rt-inbox-item:focus-within .fy1-rt-inbox-tail {
        display: none;
      }
      .fy1-rt-inbox-item:hover .fy1-rt-inbox-hover-actions,
      .fy1-rt-inbox-item:focus-within .fy1-rt-inbox-hover-actions {
        display: inline-flex;
      }
      .fy1-rt-row-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
        padding: 0;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: var(--muted-foreground, ${typo.mutedColor});
        cursor: pointer;
        transition: background-color 110ms ease, color 110ms ease;
      }
      .fy1-rt-row-btn:hover {
        background: ${tabActiveBg};
        color: var(--foreground, ${typo.color});
      }
      .fy1-rt-row-btn[data-active="1"] {
        color: var(--primary, #3B82F6);
      }
      .fy1-rt-row-btn[data-stop="1"]:hover {
        color: ${dangerColor};
        background: ${dangerBg};
      }
      .fy1-rt-inbox-dot {
        width: 6px;
        height: 6px;
        border-radius: 999px;
        background: var(--primary, #3B82F6);
        flex: 0 0 6px;
      }
      .fy1-rt-inbox-time {
        font-size: 12px;
        font-weight: ${typo.fontWeight};
        line-height: 1;
        color: var(--muted-foreground, ${typo.mutedColor});
        font-variant-numeric: tabular-nums;
        opacity: 0.85;
      }
      .fy1-rt-inbox-meta {
        display: flex;
        align-items: center;
        gap: 4px;
        padding-left: 2px;
        font-size: 11.5px;
        font-weight: ${typo.fontWeight};
        line-height: 1.25;
        color: var(--muted-foreground, ${typo.mutedColor});
        opacity: 0.82;
        min-width: 0;
      }
      .fy1-rt-inbox-proj {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
      }
      .fy1-rt-inbox-more {
        display: inline-flex;
        align-items: center;
        padding: 4px 8px;
        margin-top: 2px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--muted-foreground, ${typo.mutedColor});
        font: inherit;
        font-size: 12px;
        font-weight: ${typo.fontWeight};
        cursor: pointer;
        text-align: left;
        transition: background-color 120ms ease, color 120ms ease;
      }
      .fy1-rt-inbox-more:hover {
        background: ${tabHoverBg};
        color: ${typo.color};
      }
    `;
  }

  function tsToMs(ts) {
    if (!ts) return 0;
    if (typeof ts === 'number') return Number.isFinite(ts) ? ts : 0;
    if (typeof ts === 'string') {
      const p = Date.parse(ts);
      return Number.isFinite(p) ? p : 0;
    }
    const sec = Number(ts.seconds ?? 0);
    const nanos = Number(ts.nanos ?? 0);
    if (!Number.isFinite(sec)) return 0;
    return sec * 1000 + Math.floor((Number.isFinite(nanos) ? nanos : 0) / 1e6);
  }

  function formatRelTime(ms, now = Date.now()) {
    if (!ms || ms <= 0) return '';
    const diffSec = Math.max(0, Math.floor((now - ms) / 1000));
    if (diffSec < 60) return '刚刚';
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d`;
    return `${Math.floor(days / 30)}mo`;
  }

  function formatExactTime(ms) {
    if (!ms || ms <= 0) return '';
    try {
      const d = new Date(ms);
      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
      if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) {
        return `今天 ${hm}`;
      }
      return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hm}`;
    } catch {
      return '';
    }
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
      cleanBody: em ? rest.slice(em[0].length) : rest,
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

  function reportAction(ev) {
    const payload = {
      actionId: `${Date.now()}-${++actionSeq}`,
      timestamp: Date.now(),
      ...ev,
    };
    let sentViaBinding = false;
    try {
      if (typeof globalThis.__fy1RetitleReportAction === 'function') {
        globalThis.__fy1RetitleReportAction(JSON.stringify(payload));
        sentViaBinding = true;
      }
    } catch {}
    if (!sentViaBinding) {
      pendingActions.push(payload);
      if (pendingActions.length > 100) pendingActions.shift();
    }
  }

  function closeMenu() {
    if (activeMenu) {
      try { activeMenu.remove(); } catch {}
      activeMenu = null;
    }
  }

  function closeRenamePop() {
    if (activeRenamePop) {
      try { activeRenamePop.remove(); } catch {}
      activeRenamePop = null;
    }
  }

  function hideTooltip(recordClose = true) {
    clearTimeout(tooltipTimer);
    tooltipTimer = null;
    tooltipTargetEl = null;
    tooltipCid = '';
    if (activeTooltipEl) {
      try { activeTooltipEl.remove(); } catch {}
      activeTooltipEl = null;
      if (recordClose) tooltipLastClosedAt = Date.now();
    }
  }

  function showTooltipForRow(rowEl) {
    if (disposed || !hasDom() || !rowEl || !rowEl.isConnected || activeMenu || activeRenamePop) return;
    const cid = rowEl.getAttribute('data-conversation-id') || '';
    if (!cid) {
      hideTooltip(false);
      return;
    }
    const meta = buildConversationMenuMeta(cid, '');
    if (!meta.rawTitle) {
      hideTooltip(false);
      return;
    }

    hideTooltip(false);
    tooltipTargetEl = rowEl;
    tooltipCid = cid;
    ensureStyle();

    const tip = document.createElement('div');
    tip.className = TIP_CLASS;
    tip.setAttribute('role', 'tooltip');

    const titleRow = document.createElement('div');
    titleRow.className = `${TIP_CLASS}-title`;

    const lead = leadingPrefixes(meta.rawTitle);
    const spec = state.mode !== 'emoji_only' ? resolveSpecForRow(cid, lead) : null;
    if (spec?.svg) {
      const iconSpan = document.createElement('span');
      iconSpan.className = ICON_CLASS;
      iconSpan.setAttribute('aria-hidden', 'true');
      iconSpan.innerHTML = buildSvgHtml(spec);
      titleRow.appendChild(iconSpan);
    }

    const titleTxt = document.createElement('span');
    titleTxt.textContent = (spec?.svg && state.mode !== 'emoji_only')
      ? (lead.cleanBody || lead.restWithoutAttention || meta.rawTitle)
      : (lead.restWithoutAttention || meta.rawTitle);
    titleRow.appendChild(titleTxt);
    tip.appendChild(titleRow);

    if (meta.projectName) {
      const projRow = document.createElement('div');
      projRow.className = `${TIP_CLASS}-meta`;
      projRow.innerHTML = SVG_FOLDER_SM;
      const pSpan = document.createElement('span');
      pSpan.textContent = meta.projectName;
      projRow.appendChild(pSpan);
      tip.appendChild(projRow);
    }

    const statusLabel = meta.attention === 'awaiting_confirmation'
      ? '待确认'
      : (meta.attention === 'incomplete' ? '未完结' : (meta.isUnread ? '待查看' : '已完成'));
    const rel = formatRelTime(meta.modMs);
    const exact = formatExactTime(meta.modMs);
    const timeStr = [statusLabel, rel ? `${rel}前` : '', exact].filter(Boolean).join(' · ');
    if (timeStr) {
      const metaRow = document.createElement('div');
      metaRow.className = `${TIP_CLASS}-meta`;
      metaRow.textContent = timeStr;
      tip.appendChild(metaRow);
    }

    document.body.appendChild(tip);
    const nav = document.querySelector('[role="navigation"][aria-label="Sidebar"]');
    const rowRect = rowEl.getBoundingClientRect();
    const navRect = nav?.getBoundingClientRect();
    const tw = tip.offsetWidth || 240;
    const th = tip.offsetHeight || 60;
    const baseLeft = navRect ? navRect.right + 8 : rowRect.right + 8;
    const left = Math.min(Math.max(8, baseLeft), Math.max(8, window.innerWidth - tw - 8));
    const idealTop = rowRect.top + (rowRect.height - th) / 2;
    const top = Math.min(Math.max(8, idealTop), Math.max(8, window.innerHeight - th - 8));
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
    activeTooltipEl = tip;
    requestAnimationFrame(() => {
      if (activeTooltipEl === tip) tip.setAttribute('data-open', '1');
    });
  }

  function scheduleTooltip(rowEl) {
    if (!rowEl) return;
    const cid = rowEl.getAttribute('data-conversation-id') || '';
    if (tooltipTargetEl === rowEl) return;
    if (cid && tooltipCid === cid && (activeTooltipEl || tooltipTimer)) {
      tooltipTargetEl = rowEl;
      return;
    }
    clearTimeout(tooltipTimer);
    tooltipTimer = null;
    tooltipTargetEl = rowEl;
    tooltipCid = cid;
    const isWarm = Boolean(activeTooltipEl) || (Date.now() - tooltipLastClosedAt <= TOOLTIP_WARM_WINDOW_MS);
    if (isWarm) {
      showTooltipForRow(rowEl);
      return;
    }
    tooltipTimer = setTimeout(() => {
      tooltipTimer = null;
      const target = (cid && tooltipCid === cid && tooltipTargetEl?.isConnected)
        ? tooltipTargetEl
        : (tooltipTargetEl === rowEl ? rowEl : null);
      if (target) showTooltipForRow(target);
    }, TOOLTIP_DELAY_MS);
  }

  function makeTimestampProto(ms) {
    const sec = BigInt(Math.floor(ms / 1000));
    const nanos = Math.floor((ms % 1000) * 1e6);
    return { $typeName: 'google.protobuf.Timestamp', seconds: sec, nanos };
  }

  async function markConversationsRead(entries) {
    const list = (Array.isArray(entries) ? entries : [entries]).filter(e => e?.cid);
    if (!list.length) return false;
    const svc = getService();
    if (!svc) return false;

    const maxMod = list.reduce((m, e) => Math.max(m, Number(e.modMs || 0)), 0);
    const tsMs = Math.max(Date.now(), maxMod + 1000);
    const cids = list.map(e => e.cid);
    for (const cid of cids) optimisticReadAt.set(cid, tsMs);
    scheduleRender();

    try {
      await svc.updateConversationAnnotations(cids, {
        lastUserViewTime: makeTimestampProto(tsMs),
      }, true);
      return true;
    } catch {
      for (const cid of cids) optimisticReadAt.delete(cid);
      scheduleRender();
      return false;
    }
  }

  async function setRowAttention(cid, currentText, nextState, { alsoMarkRead = false, modMs = 0 } = {}) {
    if (!cid || !currentText) return false;
    const nextTitle = applyAttentionPrefix(currentText, nextState);
    if (!nextTitle || nextTitle === currentText) return false;

    const svc = getService();
    if (!svc) return false;

    const patch = { title: nextTitle };
    let tsMs = 0;
    if (alsoMarkRead && nextState === 'done') {
      tsMs = Math.max(Date.now(), Number(modMs || 0) + 1000);
      patch.lastUserViewTime = makeTimestampProto(tsMs);
      optimisticReadAt.set(cid, tsMs);
    }

    try {
      await svc.updateConversationAnnotations([cid], patch, true);
    } catch {
      if (tsMs) optimisticReadAt.delete(cid);
      scheduleRender();
      return false;
    }

    if (state.iconMap?.[cid]) {
      state.iconMap[cid] = { ...state.iconMap[cid], attention: nextState };
    }

    reportAction({
      type: 'set_attention',
      conversationId: cid,
      previousTitle: currentText,
      newTitle: nextTitle,
      attention: nextState,
    });
    scheduleRender();
    return true;
  }

  function toggleIgnoredUnreadProject(project, ignore) {
    const target = String(project || '').trim();
    if (!target) return;
    const norm = s => String(s || '').trim().toLowerCase();
    const cur = Array.isArray(state.sidebarInbox?.ignoredProjects) ? state.sidebarInbox.ignoredProjects : [];
    const nextList = ignore
      ? (cur.some(x => norm(x) === norm(target)) ? cur : [...cur, target])
      : cur.filter(x => norm(x) !== norm(target));
    state.sidebarInbox = { ...state.sidebarInbox, ignoredProjects: nextList };
    reportAction({
      type: ignore ? 'ignore_unread_project' : 'unignore_unread_project',
      project: target,
    });
    scheduleRender();
  }

  async function navigateToConversation(cid, projectId = '') {
    if (!cid) return;
    const router = getRouter();
    if (typeof router?.navigate === 'function') {
      try {
        await router.navigate({
          to: '/c/$cascadeId',
          params: { cascadeId: cid },
          ...(projectId ? { search: { project: projectId } } : {}),
        });
        scheduleRender();
        return;
      } catch {}
    }
    const existingLink = document.querySelector(`[data-testid="conversation-row-sidebar"][data-cascade-id="${cid}"] a[href]`);
    if (existingLink) {
      existingLink.click();
      return;
    }
    if (typeof location !== 'undefined') {
      location.href = `/c/${encodeURIComponent(cid)}`;
    }
  }

  async function toggleConversationPinned(cid, nextPinned) {
    if (!cid) return false;
    const svc = getService();
    if (!svc) return false;
    try {
      await svc.updateConversationAnnotations([cid], { pinned: Boolean(nextPinned) }, true);
      scheduleRender();
      return true;
    } catch {
      return false;
    }
  }

  async function archiveConversation(cid) {
    if (!cid) return false;
    const svc = getService();
    if (!svc) return false;
    try {
      await svc.updateConversationAnnotations([cid], { archived: true }, true);
      scheduleRender();
      return true;
    } catch {
      return false;
    }
  }

  async function stopConversation(cid) {
    if (!cid) return false;
    const svc = getService();
    if (!svc || typeof svc.cancelCascadeInvocation !== 'function') return false;
    try {
      await svc.cancelCascadeInvocation({ cascadeId: cid });
      scheduleRender();
      return true;
    } catch {
      return false;
    }
  }

  async function forkConversationAction(cid, projectId = '') {
    if (!cid) return false;
    const svc = getService();
    if (!svc || typeof svc.forkConversation !== 'function') return false;
    try {
      const res = await svc.forkConversation({
        sourceCascadeId: cid,
        forkAtStepIndex: -1,
        targetForkWorkspace: 1,
      });
      const nextId = res?.cascadeId || res?.conversationId || '';
      if (nextId) await navigateToConversation(nextId, projectId);
      return Boolean(nextId);
    } catch {
      return false;
    }
  }

  async function deleteConversationAction(cid) {
    if (!cid) return false;
    const svc = getService();
    if (!svc || typeof svc.deleteCascadeTrajectory !== 'function') return false;
    try {
      await svc.deleteCascadeTrajectory(cid);
      scheduleRender();
      return true;
    } catch {
      return false;
    }
  }

  function openRenamePopover(anchorOrPoint, cid, currentRawTitle) {
    closeMenu();
    closeRenamePop();
    hideTooltip(false);
    ensureStyle();

    const pop = document.createElement('div');
    pop.className = RENAME_CLASS;
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', '重命名会话');

    const heading = document.createElement('div');
    heading.className = `${RENAME_CLASS}-title`;
    heading.textContent = '重命名会话';
    pop.appendChild(heading);

    const input = document.createElement('input');
    input.type = 'text';
    input.className = `${RENAME_CLASS}-input`;
    input.value = String(currentRawTitle || '').trim();
    pop.appendChild(input);

    const btns = document.createElement('div');
    btns.className = `${RENAME_CLASS}-btns`;

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = `${RENAME_CLASS}-btn`;
    cancelBtn.textContent = '取消';
    cancelBtn.addEventListener('click', () => closeRenamePop());

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = `${RENAME_CLASS}-btn ${RENAME_CLASS}-btn-ok`;
    saveBtn.textContent = '保存';

    const commit = async () => {
      const next = input.value.trim();
      closeRenamePop();
      if (!next || next === String(currentRawTitle || '').trim()) return;
      await applyTitle(cid, next);
    };

    saveBtn.addEventListener('click', () => { void commit(); });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void commit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeRenamePop();
      }
    });

    btns.appendChild(cancelBtn);
    btns.appendChild(saveBtn);
    pop.appendChild(btns);

    document.body.appendChild(pop);
    const pw = pop.offsetWidth || 280;
    const ph = pop.offsetHeight || 110;
    let x = 24;
    let y = 80;
    if (anchorOrPoint && typeof anchorOrPoint.getBoundingClientRect === 'function') {
      const r = anchorOrPoint.getBoundingClientRect();
      x = r.left;
      y = r.bottom + 6;
    } else if (anchorOrPoint) {
      x = Number(anchorOrPoint.x ?? 24);
      y = Number(anchorOrPoint.y ?? 80);
    }
    pop.style.left = `${Math.min(Math.max(8, x), Math.max(8, window.innerWidth - pw - 8))}px`;
    pop.style.top = `${Math.min(Math.max(8, y), Math.max(8, window.innerHeight - ph - 8))}px`;
    activeRenamePop = pop;
    requestAnimationFrame(() => {
      input.focus();
      input.select();
    });
  }

  function copyTitleToClipboard(rawTitle) {
    const clean = leadingPrefixes(rawTitle).cleanBody || leadingPrefixes(rawTitle).restWithoutAttention || String(rawTitle || '').trim();
    if (!clean) return;
    try { void navigator.clipboard?.writeText?.(clean); } catch {}
  }

  function buildConversationMenuMeta(cid, fallbackTitle = '') {
    const st = getStore()?.getState?.() || {};
    const summaries = st.trajectorySummaries?.summaries || {};
    const s = cid ? summaries[cid] : null;
    const rawTitle = String(s?.annotations?.title || s?.summary || fallbackTitle || '').trim();
    const lead = leadingPrefixes(rawTitle);
    const modMs = tsToMs(s?.lastModifiedTime);
    const viewMs = Math.max(tsToMs(s?.annotations?.lastUserViewTime), optimisticReadAt.get(cid) || 0);
    const isRunning = Number(s?.status) === 2 || Boolean(s?.hasActivity);
    const isCurrent = Boolean(cid && cid === currentConversationId());
    const projectId = String(s?.trajectoryMetadata?.projectId || s?.projectId || '');
    const projEntry = (st.sidebarProjects?.projects || []).find(p => p?.id === projectId);
    const projectName = projEntry?.name || '';
    const displayProject = (!projectName || projectId === 'outside-of-project') ? '' : projectName;
    const projectKey = displayProject || (projectId || '');
    const projectLabel = displayProject || (projectId === 'outside-of-project' ? '未分组会话' : projectId);
    const ignoredSet = new Set(
      (Array.isArray(state.sidebarInbox?.ignoredProjects) ? state.sidebarInbox.ignoredProjects : [])
        .map(x => String(x || '').trim().toLowerCase())
        .filter(Boolean),
    );
    const isProjectIgnored = Boolean(
      (projectId && ignoredSet.has(projectId.toLowerCase())) ||
      (projectName && ignoredSet.has(projectName.toLowerCase())),
    );
    const isUnread = Boolean(
      state.sidebarInbox?.includeUnread !== false &&
      !isRunning &&
      !isCurrent &&
      modMs > 0 &&
      modMs > viewMs,
    );
    return {
      rawTitle,
      attention: lead.attention,
      isPinned: Boolean(s?.annotations?.pinned),
      isRunning,
      isUnread,
      modMs,
      projectId,
      projectName: displayProject,
      projectKey,
      projectLabel,
      isProjectIgnored,
    };
  }

  function positionMenu(menu, anchorOrPoint) {
    document.body.appendChild(menu);
    const mw = menu.offsetWidth || 168;
    const mh = menu.offsetHeight || 160;
    let left;
    let top;
    if (anchorOrPoint && typeof anchorOrPoint.getBoundingClientRect === 'function') {
      const rect = anchorOrPoint.getBoundingClientRect();
      left = Math.min(Math.max(6, rect.left), Math.max(6, window.innerWidth - mw - 6));
      top = rect.bottom + mh + 6 <= window.innerHeight
        ? rect.bottom + 4
        : Math.max(6, rect.top - mh - 4);
    } else {
      const x = Number(anchorOrPoint?.x ?? 12);
      const y = Number(anchorOrPoint?.y ?? 12);
      left = Math.min(Math.max(6, x), Math.max(6, window.innerWidth - mw - 6));
      top = y + mh + 8 <= window.innerHeight
        ? y + 2
        : Math.max(6, y - mh - 2);
    }
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    activeMenu = menu;
  }

  function createMenuItem({ label, dotColor = '', checked = false, danger = false, keepOpen = false, onClick }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `${MENU_CLASS}-item`;
    if (danger) btn.setAttribute('data-danger', '1');
    if (dotColor) {
      const dot = document.createElement('span');
      dot.className = `${MENU_CLASS}-dot`;
      dot.style.background = dotColor;
      btn.appendChild(dot);
    }
    const text = document.createElement('span');
    text.className = `${MENU_CLASS}-label`;
    text.textContent = label;
    btn.appendChild(text);
    if (checked) {
      const chk = document.createElement('span');
      chk.className = `${MENU_CLASS}-check`;
      chk.textContent = '✓';
      btn.appendChild(chk);
    }
    btn.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
    });
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      if (!keepOpen) closeMenu();
      onClick?.(btn, text);
    });
    return btn;
  }

  function addMenuSep(menu) {
    const sep = document.createElement('div');
    sep.className = `${MENU_CLASS}-sep`;
    menu.appendChild(sep);
  }

  function openStateMenu(anchorOrPoint, cid, currentText, currentState, extra = {}) {
    closeMenu();
    closeRenamePop();
    hideTooltip(false);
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
      menu.appendChild(createMenuItem({
        label: ch.label,
        dotColor: ch.dot,
        checked: currentState === ch.id,
        onClick: () => {
          void setRowAttention(cid, currentText, ch.id, {
            alsoMarkRead: Boolean(extra.isUnread && ch.id === 'done'),
            modMs: extra.modMs || 0,
          });
        },
      }));
    }

    if (extra.isUnread) {
      addMenuSep(menu);
      menu.appendChild(createMenuItem({
        label: '标为已读',
        dotColor: '#3B82F6',
        onClick: () => { void markConversationsRead({ cid, modMs: extra.modMs || 0 }); },
      }));
    }

    if (extra.showConvActions) {
      addMenuSep(menu);
      if (extra.isRunning) {
        menu.appendChild(createMenuItem({
          label: '停止会话',
          danger: true,
          onClick: () => { void stopConversation(cid); },
        }));
      }
      menu.appendChild(createMenuItem({
        label: '重命名',
        onClick: () => { openRenamePopover(anchorOrPoint, cid, currentText); },
      }));
      menu.appendChild(createMenuItem({
        label: extra.isPinned ? '取消置顶' : '置顶会话',
        onClick: () => { void toggleConversationPinned(cid, !extra.isPinned); },
      }));
      menu.appendChild(createMenuItem({
        label: '归档会话',
        onClick: () => { void archiveConversation(cid); },
      }));
      menu.appendChild(createMenuItem({
        label: '分支会话',
        onClick: () => { void forkConversationAction(cid, extra.projectId || ''); },
      }));
      menu.appendChild(createMenuItem({
        label: '复制标题',
        onClick: () => { copyTitleToClipboard(currentText); },
      }));

      let deleteArmed = false;
      menu.appendChild(createMenuItem({
        label: '删除会话',
        danger: true,
        keepOpen: true,
        onClick: (btn, labelEl) => {
          if (!deleteArmed) {
            deleteArmed = true;
            btn.setAttribute('data-armed', '1');
            labelEl.textContent = '确认永久删除？';
            return;
          }
          closeMenu();
          void deleteConversationAction(cid);
        },
      }));
    }

    if (extra.projectKey) {
      addMenuSep(menu);
      const disp = extra.projectLabel || extra.projectKey;
      menu.appendChild(createMenuItem({
        label: extra.isProjectIgnored ? `恢复「${disp}」未读` : `忽略「${disp}」未读`,
        onClick: () => { toggleIgnoredUnreadProject(extra.projectKey, !extra.isProjectIgnored); },
      }));
    }

    positionMenu(menu, anchorOrPoint);
  }

  function openIgnoredProjectsMenu(anchorEl) {
    closeMenu();
    closeRenamePop();
    hideTooltip(false);
    ensureStyle();
    const list = Array.isArray(state.sidebarInbox?.ignoredProjects) ? state.sidebarInbox.ignoredProjects : [];
    if (!list.length) return;
    const menu = document.createElement('div');
    menu.className = MENU_CLASS;
    menu.setAttribute('role', 'menu');
    for (const proj of list) {
      menu.appendChild(createMenuItem({
        label: `恢复「${proj}」`,
        dotColor: '#3B82F6',
        onClick: () => { toggleIgnoredUnreadProject(proj, false); },
      }));
    }
    positionMenu(menu, anchorEl);
  }

  function fallbackTitleForPill(pill) {
    const titleSpan = pill?.parentElement?.querySelector?.('span.truncate, .pt-run-title, .fy1-rt-inbox-title');
    return (titleSpan?.textContent || '').trim();
  }

  function swallowEvent(e) {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  }

  function onWindowPointerCapture(e) {
    if (e.type === 'pointerdown') {
      hideTooltip(false);
      if (activeMenu && !activeMenu.contains(e.target)) closeMenu();
      if (activeRenamePop && !activeRenamePop.contains(e.target)) closeRenamePop();
    }
    if (e.target?.closest?.(`.${ATT_CLASS}`) || e.target?.closest?.('.fy1-rt-row-btn')) {
      swallowEvent(e);
    }
  }

  function onWindowClickCapture(e) {
    const rowBtn = e.target?.closest?.('.fy1-rt-row-btn');
    if (rowBtn) {
      swallowEvent(e);
      hideTooltip(false);
      const cid = rowBtn.getAttribute('data-fy1-cid') || '';
      const act = rowBtn.getAttribute('data-fy1-act') || '';
      if (!cid || !act) return;
      const meta = buildConversationMenuMeta(cid, '');
      if (act === 'archive') {
        closeMenu();
        void archiveConversation(cid);
      } else if (act === 'stop') {
        closeMenu();
        void stopConversation(cid);
      } else if (act === 'pin') {
        closeMenu();
        void toggleConversationPinned(cid, !meta.isPinned);
      } else if (act === 'more') {
        openStateMenu(rowBtn, cid, meta.rawTitle, meta.attention, {
          isUnread: meta.isUnread,
          modMs: meta.modMs,
          projectId: meta.projectId,
          projectKey: meta.projectKey,
          projectLabel: meta.projectLabel,
          isProjectIgnored: meta.isProjectIgnored,
          showConvActions: true,
          isPinned: meta.isPinned,
          isRunning: meta.isRunning,
        });
      }
      return;
    }

    const pill = e.target?.closest?.(`.${ATT_CLASS}`);
    if (!pill) return;
    swallowEvent(e);
    closeMenu();
    hideTooltip(false);
    const cid = pill.getAttribute('data-fy1-cid') || '';
    const curState = pill.getAttribute('data-fy1-att') || 'done';
    if (!cid) return;
    const meta = buildConversationMenuMeta(cid, fallbackTitleForPill(pill));
    if (!meta.rawTitle) return;
    if (curState === 'unread') {
      void markConversationsRead({ cid, modMs: meta.modMs });
      return;
    }
    const nextState = curState === 'done' ? 'awaiting_confirmation' : 'done';
    void setRowAttention(cid, meta.rawTitle, nextState, {
      alsoMarkRead: Boolean(nextState === 'done' && meta.isUnread),
      modMs: meta.modMs,
    });
  }

  function onWindowContextMenuCapture(e) {
    const pill = e.target?.closest?.(`.${ATT_CLASS}`);
    if (pill) {
      // Runs on window capture phase BEFORE React #root's onContextMenuCapture on native sidebar rows!
      swallowEvent(e);
      const cid = pill.getAttribute('data-fy1-cid') || '';
      if (!cid) return;
      const meta = buildConversationMenuMeta(cid, fallbackTitleForPill(pill));
      if (!meta.rawTitle) return;
      const inManagedGroup = Boolean(pill.closest?.('[data-testid="fy1-retitle-pending-item"],[data-testid="agy-sidebar-running-item"]'));
      openStateMenu({ x: e.clientX, y: e.clientY }, cid, meta.rawTitle, meta.attention, {
        isUnread: meta.isUnread,
        modMs: meta.modMs,
        projectId: meta.projectId,
        projectKey: meta.projectKey,
        projectLabel: meta.projectLabel,
        isProjectIgnored: meta.isProjectIgnored,
        showConvActions: inManagedGroup,
        isPinned: meta.isPinned,
        isRunning: meta.isRunning,
      });
      return;
    }

    const customRow = e.target?.closest?.('[data-testid="fy1-retitle-pending-item"],[data-testid="agy-sidebar-running-item"]');
    if (customRow) {
      const cid = customRow.getAttribute('data-conversation-id') || '';
      if (!cid || cid === '__preview__') return;
      swallowEvent(e);
      const titleEl = customRow.querySelector('.fy1-rt-inbox-title, .pt-run-title');
      const meta = buildConversationMenuMeta(cid, (titleEl?.textContent || '').trim());
      if (!meta.rawTitle) return;
      openStateMenu({ x: e.clientX, y: e.clientY }, cid, meta.rawTitle, meta.attention, {
        isUnread: meta.isUnread,
        modMs: meta.modMs,
        projectId: meta.projectId,
        projectKey: meta.projectKey,
        projectLabel: meta.projectLabel,
        isProjectIgnored: meta.isProjectIgnored,
        showConvActions: true,
        isPinned: meta.isPinned,
        isRunning: meta.isRunning,
      });
    }
  }

  function onGlobalPointerOver(e) {
    if (activeMenu || activeRenamePop) return;
    const tgt = e.target;
    if (tgt?.closest?.(`.${ATT_CLASS}`) || tgt?.closest?.('.fy1-rt-inbox-hover-actions')) {
      hideTooltip(false);
      return;
    }
    const row = tgt?.closest?.('[data-testid="fy1-retitle-pending-item"]');
    if (row) {
      scheduleTooltip(row);
    } else if (tooltipTargetEl || activeTooltipEl || tooltipTimer) {
      hideTooltip(true);
    }
  }

  function onDocumentPointerLeave() {
    if (tooltipTargetEl || activeTooltipEl || tooltipTimer) {
      hideTooltip(true);
    }
    if (!unifiedSbDrag && (unifiedSbHoverOuter || unifiedSbHoverTrack)) {
      unifiedSbHoverOuter = false;
      unifiedSbHoverTrack = false;
      scheduleUnifiedScrollbarHide(150);
    }
  }

  function onGlobalKeyDown(e) {
    if (e.key === 'Escape') {
      closeMenu();
      closeRenamePop();
      hideTooltip(false);
    }
  }

  function onGlobalScroll() {
    if (activeMenu) closeMenu();
    if (activeTooltipEl || tooltipTimer) hideTooltip(false);
  }

  /**
   * Unified single-axis scroll relay + single native-matching overlay scrollbar
   * coordinating outer scrollArea (containing 待处理) and inner virtualizer scroll.
   * Suppresses duplicate native overlay scrollbars while preserving virtualizer scrollMargin=0.
   */
  function getUnifiedInner(outer) {
    if (!outer) return null;
    return outer.querySelector('[data-testid="conversation-list-sidebar"]')
      || outer.querySelector('[data-sidebar-scroll-container="true"]')
      || outer.querySelector('.overflow-y-auto');
  }

  function getUnifiedScrollMetrics(outer) {
    const inner = getUnifiedInner(outer);
    const outerMax = Math.max(0, (outer?.scrollHeight || 0) - (outer?.clientHeight || 0));
    const innerMax = inner ? Math.max(0, inner.scrollHeight - inner.clientHeight) : 0;
    const totalMax = outerMax + innerMax;
    const viewportH = outer?.clientHeight || 0;
    const combinedTop = Math.max(0, Math.min(totalMax, (outer?.scrollTop || 0) + (inner?.scrollTop || 0)));
    return {
      inner,
      outerMax,
      innerMax,
      totalMax,
      viewportH,
      totalContentH: viewportH + totalMax,
      combinedTop,
    };
  }

  function setCombinedScrollTop(outer, target) {
    if (!outer) return;
    const { inner, outerMax, totalMax } = getUnifiedScrollMetrics(outer);
    const clamped = Math.max(0, Math.min(totalMax, target));
    if (clamped <= outerMax) {
      outer.scrollTop = clamped;
      if (inner && inner.scrollTop !== 0) inner.scrollTop = 0;
    } else {
      outer.scrollTop = outerMax;
      if (inner) inner.scrollTop = clamped - outerMax;
    }
  }

  function scheduleUnifiedScrollbarHide(delayMs = 900) {
    clearTimeout(unifiedSbHideTimer);
    unifiedSbHideTimer = setTimeout(() => {
      unifiedSbHideTimer = null;
      if (!disposed) updateUnifiedScrollbar(false);
    }, delayMs);
  }

  function updateUnifiedScrollbar(markActivity = false) {
    if (disposed || !hasDom() || !unifiedScrollEl || !unifiedSbTrack || !unifiedSbThumb) return;
    if (markActivity) {
      unifiedSbShowUntil = Date.now() + 900;
      scheduleUnifiedScrollbarHide(920);
    }
    const outer = unifiedScrollEl;
    if (!outer.isConnected || outer.getAttribute(UNIFIED_SCROLL_ATTR) !== '1') {
      unifiedSbTrack.setAttribute('data-visible', 'false');
      return;
    }
    const rect = outer.getBoundingClientRect();
    const m = getUnifiedScrollMetrics(outer);
    if (m.totalMax <= 1 || rect.width < 150 || rect.height < 40) {
      unifiedSbTrack.setAttribute('data-visible', 'false');
      unifiedSbTrack.setAttribute('data-expanded', 'false');
      return;
    }
    const trackTop = rect.top + 2;
    const trackH = Math.max(1, rect.height - 4);
    const trackLeft = Math.max(0, rect.right - 14);
    unifiedSbTrack.style.top = `${trackTop}px`;
    unifiedSbTrack.style.left = `${trackLeft}px`;
    unifiedSbTrack.style.height = `${trackH}px`;

    const thumbH = Math.min(trackH, Math.max(28, Math.round((m.viewportH / Math.max(1, m.totalContentH)) * trackH)));
    const travel = Math.max(0, trackH - thumbH);
    const thumbY = m.totalMax > 0 ? Math.round((m.combinedTop / m.totalMax) * travel) : 0;
    unifiedSbThumb.style.height = `${thumbH}px`;
    unifiedSbThumb.style.transform = `translate3d(0, ${thumbY}px, 0)`;

    const visible = Boolean(
      unifiedSbDrag ||
      unifiedSbHoverOuter ||
      unifiedSbHoverTrack ||
      Date.now() < unifiedSbShowUntil,
    );
    const expanded = Boolean(unifiedSbDrag || unifiedSbHoverTrack);
    unifiedSbTrack.setAttribute('data-visible', visible ? 'true' : 'false');
    unifiedSbTrack.setAttribute('data-expanded', expanded ? 'true' : 'false');
  }

  function scheduleUnifiedScrollbarSync(markActivity = false) {
    if (disposed || !hasDom() || !unifiedScrollEl) return;
    if (markActivity) {
      unifiedSbShowUntil = Date.now() + 900;
      scheduleUnifiedScrollbarHide(920);
    }
    if (unifiedSbRaf) return;
    unifiedSbRaf = requestAnimationFrame(() => {
      unifiedSbRaf = 0;
      updateUnifiedScrollbar(false);
    });
  }

  function onUnifiedScrollEvent() {
    scheduleUnifiedScrollbarSync(true);
  }

  function onUnifiedOuterEnter() {
    unifiedSbHoverOuter = true;
    scheduleUnifiedScrollbarSync(false);
  }

  function onUnifiedOuterLeave() {
    unifiedSbHoverOuter = false;
    scheduleUnifiedScrollbarHide(120);
  }

  function onUnifiedWindowResize() {
    scheduleUnifiedScrollbarSync(false);
  }

  function onUnifiedSbPointerDown(e) {
    if (e.button !== 0 || !unifiedScrollEl || !unifiedSbTrack || !unifiedSbThumb) return;
    e.preventDefault();
    e.stopPropagation();
    const m = getUnifiedScrollMetrics(unifiedScrollEl);
    if (m.totalMax <= 1) return;
    const trackRect = unifiedSbTrack.getBoundingClientRect();
    const trackH = Math.max(1, trackRect.height);
    const thumbH = Math.min(trackH, Math.max(28, Math.round((m.viewportH / Math.max(1, m.totalContentH)) * trackH)));
    const travel = Math.max(1, trackH - thumbH);

    const onThumb = e.target === unifiedSbThumb || unifiedSbThumb.contains(e.target);
    let startCombined = m.combinedTop;
    if (!onThumb) {
      const desiredY = Math.max(0, Math.min(travel, e.clientY - trackRect.top - thumbH / 2));
      startCombined = (desiredY / travel) * m.totalMax;
      setCombinedScrollTop(unifiedScrollEl, startCombined);
    }
    unifiedSbDrag = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startCombined,
      travel,
      totalMax: m.totalMax,
    };
    try { unifiedSbTrack.setPointerCapture(e.pointerId); } catch {}
    updateUnifiedScrollbar(true);
  }

  function onUnifiedSbPointerMove(e) {
    if (!unifiedSbDrag || !unifiedScrollEl) return;
    const dy = e.clientY - unifiedSbDrag.startY;
    const nextCombined = unifiedSbDrag.startCombined + (dy / unifiedSbDrag.travel) * unifiedSbDrag.totalMax;
    setCombinedScrollTop(unifiedScrollEl, nextCombined);
    updateUnifiedScrollbar(true);
  }

  function onUnifiedSbPointerUp() {
    if (!unifiedSbDrag) return;
    try { unifiedSbTrack?.releasePointerCapture?.(unifiedSbDrag.pointerId); } catch {}
    unifiedSbDrag = null;
    updateUnifiedScrollbar(false);
    if (!unifiedSbHoverOuter && !unifiedSbHoverTrack) scheduleUnifiedScrollbarHide(350);
  }

  function onUnifiedScrollWheel(e) {
    const outer = unifiedScrollEl;
    if (!outer || outer.getAttribute(UNIFIED_SCROLL_ATTR) !== '1') return;
    if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;

    const m = getUnifiedScrollMetrics(outer);
    if (m.totalMax <= 1) return;

    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 32;
    else if (e.deltaMode === 2) dy *= m.viewportH;

    e.preventDefault();
    setCombinedScrollTop(outer, m.combinedTop + dy);
    scheduleUnifiedScrollbarSync(true);
  }

  function mountUnifiedScrollbar() {
    if (!hasDom() || unifiedSbTrack) return;
    const track = document.createElement('div');
    track.className = SB_TRACK_CLASS;
    track.setAttribute('data-testid', 'fy1-retitle-unified-scrollbar');
    track.setAttribute('data-overlay-scrollbar-track', '');
    track.setAttribute('data-orientation', 'vertical');
    track.setAttribute('data-visible', 'false');
    track.setAttribute('data-expanded', 'false');
    track.setAttribute('aria-hidden', 'true');

    const thumb = document.createElement('div');
    thumb.className = SB_THUMB_CLASS;
    thumb.setAttribute('data-testid', 'fy1-retitle-unified-scrollbar-thumb');
    track.appendChild(thumb);

    track.addEventListener('pointerenter', () => {
      unifiedSbHoverTrack = true;
      updateUnifiedScrollbar(false);
    });
    track.addEventListener('pointerleave', () => {
      unifiedSbHoverTrack = false;
      updateUnifiedScrollbar(false);
      if (!unifiedSbHoverOuter && !unifiedSbDrag) scheduleUnifiedScrollbarHide(350);
    });
    track.addEventListener('pointerdown', onUnifiedSbPointerDown);
    track.addEventListener('pointermove', onUnifiedSbPointerMove);
    track.addEventListener('pointerup', onUnifiedSbPointerUp);
    track.addEventListener('pointercancel', onUnifiedSbPointerUp);
    track.addEventListener('wheel', onUnifiedScrollWheel, { passive: false });

    document.body.appendChild(track);
    unifiedSbTrack = track;
    unifiedSbThumb = thumb;
  }

  function detachUnifiedScroll() {
    clearTimeout(unifiedSbHideTimer);
    unifiedSbHideTimer = null;
    if (unifiedSbRaf) {
      cancelAnimationFrame(unifiedSbRaf);
      unifiedSbRaf = 0;
    }
    unifiedSbDrag = null;
    unifiedSbHoverOuter = false;
    unifiedSbHoverTrack = false;
    unifiedSbShowUntil = 0;
    try { unifiedSbResizeObs?.disconnect(); } catch {}
    unifiedSbResizeObs = null;
    if (unifiedSbTrack) {
      try { unifiedSbTrack.remove(); } catch {}
      unifiedSbTrack = null;
      unifiedSbThumb = null;
    }
    if (hasDom()) {
      window.removeEventListener('resize', onUnifiedWindowResize);
    }
    if (unifiedScrollEl) {
      try {
        unifiedScrollEl.removeEventListener('wheel', onUnifiedScrollWheel);
        unifiedScrollEl.removeEventListener('scroll', onUnifiedScrollEvent, true);
        unifiedScrollEl.removeEventListener('pointerenter', onUnifiedOuterEnter);
        unifiedScrollEl.removeEventListener('pointerleave', onUnifiedOuterLeave);
        unifiedScrollEl.removeAttribute(UNIFIED_SCROLL_ATTR);
      } catch {}
      unifiedScrollEl = null;
    }
  }

  function ensureUnifiedScroll(scrollArea) {
    if (!scrollArea) return;
    if (unifiedScrollEl === scrollArea && scrollArea.getAttribute(UNIFIED_SCROLL_ATTR) === '1') {
      if (!unifiedSbTrack) mountUnifiedScrollbar();
      return;
    }
    detachUnifiedScroll();
    unifiedScrollEl = scrollArea;
    scrollArea.setAttribute(UNIFIED_SCROLL_ATTR, '1');
    scrollArea.addEventListener('wheel', onUnifiedScrollWheel, { passive: false });
    scrollArea.addEventListener('scroll', onUnifiedScrollEvent, true);
    scrollArea.addEventListener('pointerenter', onUnifiedOuterEnter);
    scrollArea.addEventListener('pointerleave', onUnifiedOuterLeave);
    window.addEventListener('resize', onUnifiedWindowResize);
    if (typeof ResizeObserver === 'function') {
      try {
        unifiedSbResizeObs = new ResizeObserver(() => scheduleUnifiedScrollbarSync(false));
        unifiedSbResizeObs.observe(scrollArea);
      } catch {}
    }
    mountUnifiedScrollbar();
    scheduleUnifiedScrollbarSync(false);
  }

  function findRowTargets() {
    const nav = document.querySelector('[role="navigation"][aria-label="Sidebar"]') || document;
    const targets = [];

    for (const row of nav.querySelectorAll('[data-testid="conversation-row-sidebar"][data-cascade-id]')) {
      const cid = row.getAttribute('data-cascade-id') || '';
      const titleSpan = row.querySelector('span.truncate');
      const container = titleSpan?.parentElement;
      if (cid && titleSpan && container) {
        targets.push({ cid, container, titleSpan });
      }
    }

    for (const item of nav.querySelectorAll('[data-testid="agy-sidebar-running-item"][data-conversation-id]')) {
      const cid = item.getAttribute('data-conversation-id') || '';
      const titleSpan = item.querySelector('.pt-run-title');
      const container = titleSpan?.parentElement;
      if (cid && titleSpan && container) {
        targets.push({ cid, container, titleSpan });
      }
    }

    // Top conversation breadcrumb title bar
    const activeCid = currentConversationId();
    const summaries = getStore()?.getState?.()?.trajectorySummaries?.summaries || {};
    for (const seg of document.querySelectorAll('[data-testid="breadcrumb-segment"][aria-label^="Conversation:"]')) {
      const titleSpan = seg.querySelector(':scope > span.truncate') || seg.querySelector('span.truncate');
      if (!titleSpan || seg.querySelector('input, textarea')) {
        clearRow(seg, titleSpan);
        continue;
      }
      const segText = (titleSpan.textContent || '').trim();
      let cid = '';
      if (activeCid) {
        const activeEntry = summaries[activeCid];
        const activeTitle = String(activeEntry?.annotations?.title || activeEntry?.summary || '').trim();
        if (!activeTitle || activeTitle === segText) {
          cid = activeCid;
        }
      }
      if (!cid && segText) {
        for (const [id, entry] of Object.entries(summaries)) {
          if (entry?.parentConversationId || entry?.trajectoryMetadata?.parentConversationId) continue;
          const t = String(entry?.annotations?.title || entry?.summary || '').trim();
          if (t === segText) {
            cid = id;
            break;
          }
        }
      }
      targets.push({ cid, container: seg, titleSpan });
    }

    return targets;
  }

  /**
   * Pure data computation for the top sidebar pending & unread inbox panel.
   * Exposed on __fy1AgyRetitleBridge for unit testing.
   */
  function computeInboxData({
    summaries = {},
    projects = [],
    activeId = '',
    inboxConfig = state.sidebarInbox,
    attentionEnabled = state.attentionEnabled,
    readOverrides = optimisticReadAt,
  } = {}) {
    const cfg = inboxConfig || {};
    const includeUnread = cfg.includeUnread !== false;
    const sortMode = cfg.sortMode || 'attention_first';
    const ignoredSet = new Set(
      (Array.isArray(cfg.ignoredProjects) ? cfg.ignoredProjects : [])
        .map(x => String(x || '').trim().toLowerCase())
        .filter(Boolean),
    );
    const projectNameById = {};
    for (const p of Array.isArray(projects) ? projects : []) {
      if (p?.id) projectNameById[String(p.id)] = String(p.name || '');
    }

    const items = [];
    for (const [cid, s] of Object.entries(summaries || {})) {
      if (!cid || !s) continue;
      if (s.parentConversationId || s.trajectoryMetadata?.parentConversationId) continue;
      if (Number(s.trajectoryMetadata?.nestingDepth || 0) > 0) continue;
      if (s.annotations?.archived) continue;

      const rawTitle = String(s.annotations?.title || s.summary || '').trim();
      if (!rawTitle) continue;

      const lead = leadingPrefixes(rawTitle);
      const isPendingAttention = attentionEnabled !== false &&
        (lead.attention === 'awaiting_confirmation' || lead.attention === 'incomplete');

      const projectId = String(s.trajectoryMetadata?.projectId || s.projectId || '');
      const projectName = projectNameById[projectId] || '';
      const displayProject = (!projectName || projectId === 'outside-of-project') ? '' : projectName;
      const projectKey = displayProject || (projectId && projectId !== 'outside-of-project' ? projectId : '');

      const isRunning = Number(s.status) === 2 || Boolean(s.hasActivity);
      const isCurrent = Boolean(activeId && cid === activeId);
      const modMs = tsToMs(s.lastModifiedTime);
      const overrideMs = readOverrides?.get ? (readOverrides.get(cid) || 0) : Number(readOverrides?.[cid] || 0);
      const viewMs = Math.max(tsToMs(s.annotations?.lastUserViewTime), overrideMs);
      const isIgnoredProject = Boolean(
        (projectId && ignoredSet.has(projectId.toLowerCase())) ||
        (projectName && ignoredSet.has(projectName.toLowerCase())),
      );
      const isUnread = Boolean(
        includeUnread &&
        !isRunning &&
        !isCurrent &&
        modMs > 0 &&
        modMs > viewMs &&
        !isIgnoredProject,
      );

      if (!isPendingAttention && !isUnread) continue;

      const kind = isPendingAttention ? lead.attention : 'unread';
      items.push({
        cid,
        kind,
        attention: lead.attention,
        isPendingAttention,
        isUnread,
        isPinned: Boolean(s.annotations?.pinned),
        isRunning,
        isCurrent,
        rawTitle,
        lead,
        modMs,
        projectId,
        projectName: displayProject,
        projectKey: projectKey || (projectId === 'outside-of-project' ? 'outside-of-project' : ''),
        projectLabel: displayProject || (projectId === 'outside-of-project' ? '未分组会话' : projectId),
      });
    }

    const rankOf = item => {
      if (sortMode === 'recent') return 0;
      if (sortMode === 'status_group') {
        if (item.kind === 'incomplete') return 0;
        if (item.kind === 'awaiting_confirmation') return 1;
        return 2;
      }
      return item.kind === 'unread' ? 1 : 0;
    };

    items.sort((a, b) => {
      const ra = rankOf(a);
      const rb = rankOf(b);
      if (ra !== rb) return ra - rb;
      if (b.modMs !== a.modMs) return b.modMs - a.modMs;
      return a.cid.localeCompare(b.cid);
    });

    let confirm = 0;
    let incomplete = 0;
    let unread = 0;
    for (const it of items) {
      if (it.kind === 'awaiting_confirmation') confirm++;
      else if (it.kind === 'incomplete') incomplete++;
      else unread++;
    }

    return {
      items,
      counts: {
        all: items.length,
        awaiting_confirmation: confirm,
        incomplete,
        unread,
      },
    };
  }

  function removeInboxHost() {
    if (!hasDom()) return;
    for (const el of document.querySelectorAll(`[${INBOX_HOST_ATTR}]`)) {
      el.remove();
    }
    detachUnifiedScroll();
    lastInboxSig = '';
  }

  function ensureInboxHost(nav) {
    const scrollArea = [...nav.children].find(ch => ch.classList?.contains('overflow-y-auto'));
    if (!scrollArea) return null;
    // Remove any legacy sibling host left directly under nav from older bridge versions
    for (const old of nav.querySelectorAll(`:scope > [${INBOX_HOST_ATTR}]`)) old.remove();

    ensureUnifiedScroll(scrollArea);
    let host = scrollArea.querySelector(`:scope > [${INBOX_HOST_ATTR}]`);
    if (!host) {
      host = document.createElement('div');
      host.className = 'fy1-rt-inbox-host';
      host.setAttribute(INBOX_HOST_ATTR, '1');
      scrollArea.insertBefore(host, scrollArea.firstChild);
    } else if (host !== scrollArea.firstElementChild) {
      scrollArea.insertBefore(host, scrollArea.firstChild);
    }
    return host;
  }

  function renderInbox() {
    if (disposed || !hasDom()) return;
    const nav = document.querySelector('[role="navigation"][aria-label="Sidebar"]');
    const inboxCfg = state.sidebarInbox || {};
    if (!nav || !state.enabled || inboxCfg.enabled === false) {
      removeInboxHost();
      return;
    }

    const navWidth = nav.getBoundingClientRect?.().width || 0;
    if (navWidth > 0 && navWidth < 150) {
      const existing = nav.querySelector(`[${INBOX_HOST_ATTR}]`);
      if (existing) existing.style.display = 'none';
      scheduleUnifiedScrollbarSync(false);
      return;
    }

    const store = getStore();
    const st = store?.getState?.();
    if (!st?.trajectorySummaries?.summaries) return;

    const activeId = currentConversationId();
    const { items, counts } = computeInboxData({
      summaries: st.trajectorySummaries.summaries,
      projects: st.sidebarProjects?.projects || [],
      activeId,
      inboxConfig: inboxCfg,
      attentionEnabled: state.attentionEnabled,
      readOverrides: optimisticReadAt,
    });

    const ignoredCount = Array.isArray(inboxCfg.ignoredProjects) ? inboxCfg.ignoredProjects.length : 0;
    if (counts.all === 0 && ignoredCount === 0) {
      removeInboxHost();
      return;
    }

    if (inboxFilter !== 'all' && counts[inboxFilter] === 0) {
      inboxFilter = 'all';
    }

    const filteredItems = inboxFilter === 'all'
      ? items
      : items.filter(it => it.kind === inboxFilter);
    const hasMore = filteredItems.length > INBOX_PREVIEW_LIMIT;
    const visibleItems = (hasMore && !inboxShowAll)
      ? filteredItems.slice(0, INBOX_PREVIEW_LIMIT)
      : filteredItems;

    const now = Date.now();
    const armed = markAllArmedUntil > now;
    const sig = [
      inboxCollapsed ? 'C' : 'O',
      inboxShowAll ? 'ALL' : 'LIM',
      inboxFilter,
      state.mode,
      activeId,
      ignoredCount,
      (inboxCfg.ignoredProjects || []).join(','),
      armed ? 'A' : 'N',
      counts.all,
      counts.awaiting_confirmation,
      counts.incomplete,
      counts.unread,
      filteredItems.length,
      visibleItems.map(it => `${it.cid}:${it.kind}:${it.isUnread ? 1 : 0}:${it.isPinned ? 1 : 0}:${it.isRunning ? 1 : 0}:${it.rawTitle}:${it.projectName}:${formatRelTime(it.modMs, now)}:${state.iconMap?.[it.cid]?.iconId || ''}`).join('|'),
    ].join('##');

    const host = ensureInboxHost(nav);
    if (!host) return;
    host.style.display = '';
    if (sig === lastInboxSig && host.firstElementChild) return;
    lastInboxSig = sig;

    const section = document.createElement('section');
    section.className = 'fy1-rt-inbox';
    section.setAttribute('data-testid', 'fy1-retitle-pending-group');
    section.setAttribute('aria-label', '待处理会话');

    // Header (1:1 aligned to native section-header)
    const head = document.createElement('div');
    head.className = 'fy1-rt-inbox-head';

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'fy1-rt-inbox-toggle';
    toggle.setAttribute('aria-expanded', String(!inboxCollapsed));
    toggle.setAttribute('data-testid', 'fy1-retitle-pending-toggle');
    toggle.innerHTML =
      '<span class="truncate">待处理</span>' +
      '<svg class="fy1-rt-inbox-chev" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M517.85-480l-184-184L376-706.15L602.15-480L376-253.85L333.85-296l184-184Z"/></svg>' +
      `<span class="fy1-rt-inbox-count">${counts.all}</span>`;
    toggle.addEventListener('click', () => {
      inboxCollapsed = !inboxCollapsed;
      hideTooltip(false);
      try { globalThis.localStorage?.setItem(LS_COLLAPSED, inboxCollapsed ? '1' : '0'); } catch {}
      lastInboxSig = '';
      renderInbox();
    });
    head.appendChild(toggle);

    const headActions = document.createElement('div');
    headActions.className = 'fy1-rt-inbox-head-actions';

    if (ignoredCount > 0) {
      const ignBtn = document.createElement('button');
      ignBtn.type = 'button';
      ignBtn.className = 'fy1-rt-inbox-action';
      ignBtn.textContent = `已忽略 ${ignoredCount}`;
      ignBtn.title = '点击管理或恢复已忽略未读的项目';
      ignBtn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        openIgnoredProjectsMenu(ignBtn);
      });
      headActions.appendChild(ignBtn);
    }

    const unreadItems = items.filter(it => it.kind === 'unread');
    if (!inboxCollapsed && unreadItems.length > 0 && (inboxFilter === 'unread' || (inboxFilter === 'all' && counts.awaiting_confirmation === 0 && counts.incomplete === 0))) {
      const readAllBtn = document.createElement('button');
      readAllBtn.type = 'button';
      readAllBtn.className = 'fy1-rt-inbox-action';
      readAllBtn.textContent = armed ? `确认(${unreadItems.length})` : '全部已读';
      readAllBtn.title = armed ? '再次点击将全部待查看标为已读' : '将所有待查看会话标为已读';
      if (armed) readAllBtn.setAttribute('data-armed', '1');
      readAllBtn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        if (markAllArmedUntil > Date.now()) {
          markAllArmedUntil = 0;
          clearTimeout(markAllTimer);
          void markConversationsRead(unreadItems);
        } else {
          markAllArmedUntil = Date.now() + 3500;
          clearTimeout(markAllTimer);
          markAllTimer = setTimeout(() => {
            markAllArmedUntil = 0;
            lastInboxSig = '';
            if (!disposed) renderInbox();
          }, 3600);
          lastInboxSig = '';
          renderInbox();
        }
      });
      headActions.appendChild(readAllBtn);
    }

    if (headActions.childElementCount > 0) {
      head.appendChild(headActions);
    }

    section.appendChild(head);

    if (!inboxCollapsed && counts.all > 0) {
      const nonZeroKinds = [
        counts.awaiting_confirmation > 0 ? 'awaiting_confirmation' : null,
        counts.incomplete > 0 ? 'incomplete' : null,
        counts.unread > 0 ? 'unread' : null,
      ].filter(Boolean);

      if (nonZeroKinds.length >= 2) {
        const tabs = document.createElement('div');
        tabs.className = 'fy1-rt-inbox-tabs';
        const defs = [
          { id: 'all', label: '全部', count: counts.all },
          { id: 'awaiting_confirmation', label: '待确认', count: counts.awaiting_confirmation },
          { id: 'incomplete', label: '未完', count: counts.incomplete },
          { id: 'unread', label: '待查看', count: counts.unread },
        ];
        for (const d of defs) {
          if (d.id !== 'all' && d.count === 0) continue;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'fy1-rt-inbox-tab';
          btn.setAttribute('aria-pressed', String(inboxFilter === d.id));
          btn.innerHTML = `<span>${d.label}</span><span class="fy1-rt-inbox-tab-n">${d.count}</span>`;
          btn.addEventListener('click', () => {
            inboxFilter = d.id;
            inboxShowAll = false;
            markAllArmedUntil = 0;
            hideTooltip(false);
            try { globalThis.localStorage?.setItem(LS_FILTER, inboxFilter); } catch {}
            lastInboxSig = '';
            renderInbox();
          });
          tabs.appendChild(btn);
        }
        section.appendChild(tabs);
      }

      const listEl = document.createElement('div');
      listEl.className = 'fy1-rt-inbox-list';
      listEl.setAttribute('role', 'list');

      for (const item of visibleItems) {
        const a = document.createElement('a');
        a.className = 'fy1-rt-inbox-item';
        a.setAttribute('role', 'listitem');
        a.setAttribute('href', `/c/${encodeURIComponent(item.cid)}`);
        a.setAttribute('data-testid', 'fy1-retitle-pending-item');
        a.setAttribute('data-conversation-id', item.cid);
        if (item.isCurrent) a.setAttribute('aria-current', 'page');

        a.addEventListener('click', e => {
          if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
            e.preventDefault();
            closeMenu();
            hideTooltip(false);
            void navigateToConversation(item.cid, item.projectId);
          }
        });

        const top = document.createElement('div');
        top.className = 'fy1-rt-inbox-top';

        // Leftmost clickable status pill (handled via window capture listener)
        const meta = ATTENTION_META[item.kind] || ATTENTION_META.unread;
        const pill = document.createElement('span');
        pill.setAttribute('role', 'button');
        pill.className = `${ATT_CLASS} ${meta.cls}`;
        pill.textContent = meta.label;
        pill.title = meta.tooltip;
        pill.setAttribute('data-fy1-cid', item.cid);
        pill.setAttribute('data-fy1-att', meta.id);
        top.appendChild(pill);

        // Category / Tech vector icon
        const spec = state.mode !== 'emoji_only' ? resolveSpecForRow(item.cid, item.lead) : null;
        if (spec?.svg) {
          const iconSpan = document.createElement('span');
          iconSpan.className = ICON_CLASS;
          iconSpan.setAttribute('aria-hidden', 'true');
          iconSpan.innerHTML = buildSvgHtml(spec);
          top.appendChild(iconSpan);
        }

        const titleEl = document.createElement('span');
        titleEl.className = 'fy1-rt-inbox-title';
        titleEl.textContent = (spec?.svg && state.mode !== 'emoji_only')
          ? (item.lead.cleanBody || item.lead.restWithoutAttention || item.rawTitle)
          : (item.lead.restWithoutAttention || item.rawTitle);
        top.appendChild(titleEl);

        // Static right tail (unread dot + relative time, swapped for native hover actions on hover)
        const tail = document.createElement('span');
        tail.className = 'fy1-rt-inbox-tail';
        if (item.isPendingAttention && item.isUnread) {
          const dot = document.createElement('span');
          dot.className = 'fy1-rt-inbox-dot';
          tail.appendChild(dot);
        }
        const rel = formatRelTime(item.modMs, now);
        if (rel) {
          const timeEl = document.createElement('span');
          timeEl.className = 'fy1-rt-inbox-time';
          timeEl.textContent = rel;
          tail.appendChild(timeEl);
        }
        top.appendChild(tail);

        // Native-matching hover action buttons (Archive or Stop / Pin / More)
        const hoverActions = document.createElement('span');
        hoverActions.className = 'fy1-rt-inbox-hover-actions';

        const primaryBtn = document.createElement('button');
        primaryBtn.type = 'button';
        primaryBtn.className = 'fy1-rt-row-btn';
        primaryBtn.setAttribute('data-fy1-cid', item.cid);
        if (item.isRunning) {
          primaryBtn.setAttribute('data-fy1-act', 'stop');
          primaryBtn.setAttribute('data-stop', '1');
          primaryBtn.setAttribute('aria-label', '停止会话');
          primaryBtn.title = '停止会话';
          primaryBtn.innerHTML = SVG_STOP;
        } else {
          primaryBtn.setAttribute('data-fy1-act', 'archive');
          primaryBtn.setAttribute('aria-label', '归档会话');
          primaryBtn.title = '归档会话';
          primaryBtn.innerHTML = SVG_ARCHIVE;
        }
        hoverActions.appendChild(primaryBtn);

        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = 'fy1-rt-row-btn';
        pinBtn.setAttribute('data-fy1-cid', item.cid);
        pinBtn.setAttribute('data-fy1-act', 'pin');
        if (item.isPinned) pinBtn.setAttribute('data-active', '1');
        pinBtn.setAttribute('aria-label', item.isPinned ? '取消置顶' : '置顶会话');
        pinBtn.title = item.isPinned ? '取消置顶' : '置顶会话';
        pinBtn.innerHTML = item.isPinned ? SVG_PIN_FILLED : SVG_PIN;
        hoverActions.appendChild(pinBtn);

        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'fy1-rt-row-btn';
        moreBtn.setAttribute('data-fy1-cid', item.cid);
        moreBtn.setAttribute('data-fy1-act', 'more');
        moreBtn.setAttribute('aria-label', '更多操作');
        moreBtn.title = '更多操作';
        moreBtn.innerHTML = SVG_MORE;
        hoverActions.appendChild(moreBtn);

        top.appendChild(hoverActions);
        a.appendChild(top);

        if (item.projectName) {
          const metaRow = document.createElement('div');
          metaRow.className = 'fy1-rt-inbox-meta';
          const projSpan = document.createElement('span');
          projSpan.className = 'fy1-rt-inbox-proj';
          projSpan.textContent = item.projectName;
          metaRow.appendChild(projSpan);
          a.appendChild(metaRow);
        }

        listEl.appendChild(a);
      }

      section.appendChild(listEl);

      if (hasMore) {
        const moreToggle = document.createElement('button');
        moreToggle.type = 'button';
        moreToggle.className = 'fy1-rt-inbox-more';
        moreToggle.setAttribute('data-testid', 'fy1-retitle-pending-showall');
        moreToggle.textContent = inboxShowAll ? '收起' : `查看全部 (${filteredItems.length})`;
        moreToggle.addEventListener('click', () => {
          inboxShowAll = !inboxShowAll;
          hideTooltip(false);
          lastInboxSig = '';
          renderInbox();
        });
        section.appendChild(moreToggle);
      }
    }

    host.replaceChildren(section);
    if (tooltipCid && (activeTooltipEl || tooltipTimer || tooltipTargetEl)) {
      let freshRow = null;
      for (const candidate of host.querySelectorAll('[data-testid="fy1-retitle-pending-item"]')) {
        if (candidate.getAttribute('data-conversation-id') === tooltipCid) {
          freshRow = candidate;
          break;
        }
      }
      if (freshRow) {
        tooltipTargetEl = freshRow;
      } else {
        hideTooltip(false);
      }
    }
    scheduleUnifiedScrollbarSync(false);
  }

  function renderAll() {
    if (disposed || !hasDom()) return;
    const active = state.enabled && state.mode !== 'emoji_only';
    const targets = findRowTargets();

    if (state.enabled) {
      ensureStyle();
      ensureTitlebarObserver();
    }

    if (!active) {
      closeMenu();
      for (const { container, titleSpan } of targets) clearRow(container, titleSpan);
    } else {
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

        // 1. Clickable attention pill (leftmost before icon; handled via window capture listener)
        let attPill = container.querySelector(`:scope > .${ATT_CLASS}`);
        if (attMeta) {
          if (!attPill) {
            attPill = document.createElement('span');
            attPill.setAttribute('role', 'button');
            container.insertBefore(attPill, container.querySelector(`:scope > .${ICON_CLASS}`) || titleSpan);
          }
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

    renderInbox();
    scheduleUnifiedScrollbarSync(false);
  }

  function scheduleRender() {
    if (disposed || !hasDom() || rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      renderAll();
    });
  }

  function ensureStoreSubscription() {
    if (disposed || storeUnsub || !hasDom()) return;
    const store = getStore();
    if (typeof store?.subscribe === 'function') {
      try {
        storeUnsub = store.subscribe(() => {
          if (disposed || storeTimer) return;
          storeTimer = setTimeout(() => {
            storeTimer = null;
            if (!disposed) scheduleRender();
          }, 80);
        });
      } catch {}
    }
    if (!routerUnsub) {
      const router = getRouter();
      if (typeof router?.subscribe === 'function') {
        try {
          routerUnsub = router.subscribe('onResolved', () => {
            if (!disposed) scheduleRender();
          });
        } catch {}
      }
    }
  }

  function ensureTitlebarObserver() {
    if (disposed || !hasDom()) return;
    const tb = document.querySelector('[class*="titlebar"]')?.parentElement
      || document.querySelector('[data-testid="breadcrumb-segment"]')?.closest?.('.shrink-0')
      || null;
    if (!tb) return;
    if (titlebarObserver && titlebarRoot === tb && tb.isConnected) return;
    try { titlebarObserver?.disconnect(); } catch {}
    titlebarRoot = tb;
    titlebarObserver = new MutationObserver(mutations => {
      for (const m of mutations) {
        const tgt = m.target;
        if (
          tgt?.classList?.contains?.(ICON_CLASS) ||
          tgt?.classList?.contains?.(ATT_CLASS) ||
          tgt?.classList?.contains?.(MENU_CLASS)
        ) continue;
        scheduleRender();
        break;
      }
    });
    titlebarObserver.observe(tb, { childList: true, subtree: true, characterData: true });
  }

  function startObserver() {
    if (disposed || !hasDom()) return;
    ensureTitlebarObserver();
    if (observer) return;
    const root = document.querySelector('[role="navigation"][aria-label="Sidebar"]') || document.body;
    if (!root) return;
    observer = new MutationObserver(mutations => {
      for (const m of mutations) {
        const tgt = m.target;
        if (
          tgt?.classList?.contains?.(ICON_CLASS) ||
          tgt?.classList?.contains?.(ATT_CLASS) ||
          tgt?.classList?.contains?.(MENU_CLASS) ||
          tgt?.closest?.(`[${INBOX_HOST_ATTR}]`) ||
          tgt?.parentElement?.closest?.(`[${INBOX_HOST_ATTR}]`)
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
        sidebarInbox: {
          enabled: nextState.sidebarInbox?.enabled !== false,
          includeUnread: nextState.sidebarInbox?.includeUnread !== false,
          sortMode: nextState.sidebarInbox?.sortMode || 'attention_first',
          ignoredProjects: Array.isArray(nextState.sidebarInbox?.ignoredProjects) ? nextState.sidebarInbox.ignoredProjects : [],
          maxHeightPx: Number(nextState.sidebarInbox?.maxHeightPx || 220),
        },
        iconMap: nextState.iconMap || {},
        emojiSpecs: nextState.emojiSpecs || {},
      };
    }
    if (hasDom()) {
      startObserver();
      ensureStoreSubscription();
      renderAll();
    }
    return {
      rendered: hasDom() ? findRowTargets().length : 0,
      inboxRendered: hasDom() ? document.querySelectorAll('[data-testid="fy1-retitle-pending-item"]').length : 0,
      mode: state.mode,
      enabled: state.enabled,
      version: VERSION,
    };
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

  if (hasDom()) {
    window.addEventListener('pointerdown', onWindowPointerCapture, true);
    window.addEventListener('mousedown', onWindowPointerCapture, true);
    window.addEventListener('mouseup', onWindowPointerCapture, true);
    window.addEventListener('click', onWindowClickCapture, true);
    window.addEventListener('contextmenu', onWindowContextMenuCapture, true);
    document.addEventListener('pointerover', onGlobalPointerOver, true);
    document.documentElement?.addEventListener?.('pointerleave', onDocumentPointerLeave);
    document.addEventListener('keydown', onGlobalKeyDown, true);
    window.addEventListener('scroll', onGlobalScroll, true);
    window.addEventListener('blur', onGlobalScroll);
  }

  function dispose() {
    disposed = true;
    closeMenu();
    closeRenamePop();
    hideTooltip(false);
    clearTimeout(storeTimer);
    storeTimer = null;
    clearTimeout(markAllTimer);
    markAllTimer = null;
    if (storeUnsub) { try { storeUnsub(); } catch {} storeUnsub = null; }
    if (routerUnsub) { try { routerUnsub(); } catch {} routerUnsub = null; }
    if (hasDom()) {
      window.removeEventListener('pointerdown', onWindowPointerCapture, true);
      window.removeEventListener('mousedown', onWindowPointerCapture, true);
      window.removeEventListener('mouseup', onWindowPointerCapture, true);
      window.removeEventListener('click', onWindowClickCapture, true);
      window.removeEventListener('contextmenu', onWindowContextMenuCapture, true);
      document.removeEventListener('pointerover', onGlobalPointerOver, true);
      document.documentElement?.removeEventListener?.('pointerleave', onDocumentPointerLeave);
      document.removeEventListener('keydown', onGlobalKeyDown, true);
      window.removeEventListener('scroll', onGlobalScroll, true);
      window.removeEventListener('blur', onGlobalScroll);
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      try { observer?.disconnect(); } catch {}
      observer = null;
      try { titlebarObserver?.disconnect(); } catch {}
      titlebarObserver = null;
      titlebarRoot = null;
      removeInboxHost();
      for (const el of document.querySelectorAll(`.${ATT_CLASS}`)) el.remove();
      for (const el of document.querySelectorAll(`.${ICON_CLASS}`)) el.remove();
      for (const el of document.querySelectorAll(`[${MASK_ATTR}]`)) {
        el.removeAttribute(MASK_ATTR);
        el.style.removeProperty('--fy1-rt-indent');
      }
      for (const st of document.querySelectorAll(`style[${STYLE_ATTR}]`)) st.remove();
    }
    measureCache.clear();
    optimisticReadAt.clear();
  }

  globalThis.__fy1AgyRetitleBridge = {
    version: VERSION,
    syncOverlay,
    drainPendingActions,
    listSummaries,
    getConversationSummary,
    applyTitle,
    computeInboxData,
    dispose,
  };
})();
