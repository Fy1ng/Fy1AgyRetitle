(() => {
  const VERSION = '0.7.2';
  if (globalThis.__fy1AgyRetitleBridge?.version === VERSION) return;
  try { globalThis.__fy1AgyRetitleBridge?.dispose?.(); } catch {}

  const STYLE_ATTR = 'data-fy1-retitle-style';
  const ICON_CLASS = 'fy1-rt-icon';
  const ATT_CLASS = 'fy1-rt-att';
  const MENU_CLASS = 'fy1-rt-att-menu';
  const TIP_CLASS = 'fy1-rt-tooltip';
  const RENAME_CLASS = 'fy1-rt-rename-pop';
  const PROJ_ACTIONS_CLASS = 'fy1-rt-proj-actions';
  const PROJ_BTN_CLASS = 'fy1-rt-proj-btn';
  const PROJ_MUTED_BADGE_CLASS = 'fy1-rt-proj-muted-badge';
  const MUTED_DOT_ATTR = 'data-fy1-muted-dot';
  const MASK_ATTR = 'data-fy1-retitle-masked';
  const INBOX_HOST_ATTR = 'data-fy1-retitle-inbox-host';
  const UNIFIED_SCROLL_ATTR = 'data-fy1-unified-scroll';
  const SB_TRACK_CLASS = 'fy1-rt-sb-track';
  const SB_THUMB_CLASS = 'fy1-rt-sb-thumb';
  const LS_COLLAPSED = 'fy1_retitle_inbox_collapsed';
  const LS_FILTER = 'fy1_retitle_inbox_filter';
  const STANDALONE_PROJECT_ID = 'outside-of-project';
  const STANDALONE_ALIASES = new Set([
    'outside-of-project',
    'outside of project',
    'standalone',
    '未分组会话',
    'not in project',
    '未关联项目',
  ]);
  const INBOX_PREVIEW_LIMIT = 6;
  const TOOLTIP_DELAY_MS = 300;
  const TOOLTIP_WARM_WINDOW_MS = 200;
  const BTN_TIP_WARM_WINDOW_MS = 400;
  const SB_HIDE_DELAY_MS = 700;
  const AUTO_MUTE_DEBOUNCE_MS = 400;
  const AUTO_MUTE_COOLDOWN_MS = 15000;
  const AUTO_MUTE_MAX_ATTEMPTS = 3;
  const OPTIMISTIC_READ_TTL_MS = 10000;

  // Exact Antigravity native Material Symbols SVG paths (extracted 1:1 from main.js, viewBox 0 -960 960 960)
  const NATIVE_ICON_PATHS = {
    archive: 'M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92ZM480-421.92Z',
    keep: 'M620-471.54L691.54-400v60H510v220L480-90l-30-30V-340H268.46v-60L340-471.54V-760H300v-60H660v60H620v288.46ZM354-400H606l-46-46V-760H400v314l-46,46Zm126,0Z',
    keep_off: 'M660-820v60H620v307l-60-60V-760H400v87l-64.31-64.31l-20.31-43H300V-820H660ZM480-90l-30-30V-340H268.46v-60L340-471.54v-62.92l-254.77-256l42.15-42.15L817.23-142.77l-43.38,42.15L534.46-340H510v220L480-90ZM354-400H475.23l-74-73.23L400-446l-46,46ZM480-593ZM401.23-473.23Z',
    more_vert: 'M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z',
    edit: 'M200-200h50.46L659.92-609.46l-50.46-50.46L200-250.46V-200Zm-60,60V-275.38L667.62-802.77q9.07-8.24 20.04-12.74T710.65-820t23.31,4.27t19.97,13.58l48.85,49.46q9.31,8.69 13.27,20T820-710.07q0,12.07-4.12,23.03T802.77-667L275.38-140H140ZM760.38-710.15l-50.23-50.23l50.23,50.23Zm-126.13,75.9l-24.79-25.67l50.46,50.46l-25.67-24.79Z',
    mark_chat_read: 'M694-174.23L567.23-302L609-343.77l85,85l170-170L905.77-386L694-174.23ZM100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31V-510H800V-787.69q0-4.62-3.85-8.46T787.69-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320H490v60H241.54L100-118.46ZM160-320v27.69V-800v480Z',
    mark_chat_unread: 'M100-118.46V-787.69Q100-818 121-839t51.31-21H574q-3.23,15-3.42,29.81T572.46-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-635.15Q817.23-639 832.04-645T860-660.77v328.46Q860-302 839-281t-51.31,21H241.54L100-118.46Zm60-669.23v455.38q0,5.39 0,8.85t0,3.46v27.69V-787.69q0-5.39 0-8.85t0-3.46q0,9.23 0,10.77t0,1.54Zm522.12,44.81Q650-775 650-820.77t32.12-77.88T760-930.77t77.88,32.12T870-820.77t-32.12,77.88T760-710.77t-77.88-32.12Z',
    content_copy: 'M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31ZM350-320q0,0 0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z',
    fork_left: 'M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z',
    stop_circle: 'M330-330H630V-630H330v300ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z',
    delete: 'M292.31-140q-29.92,0-51.11-21.19T220-212.31V-720H180v-60H360v-35.38H600V-780H780v60H740v507.69Q740-182 719-161t-51.31,21H292.31ZM680-720H280v507.69q0,5.39 3.46,8.85t8.85,3.46H667.69q4.62,0 8.46-3.85t3.85-8.46V-720ZM376.16-280h60V-640h-60v360Zm147.69,0h60V-640h-60v360ZM280-720v507.69q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-720Z',
    check: 'M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z',
    folder: 'M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H391.92l80,80H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-80-80H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46v80q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z',
    cloud: 'M260-180q-82.92,0-141.46-57.61T60-378.15q0-73.38 47-130.54t119.92-67.61Q246.15-666 317.12-723T480-780q108.54,0 184.27,75.73T740-520v20h12.31q63.23,4.92 105.46,50.85T900-340q0,66.92-46.54,113.46T740-180H260Zm0-60H740q42,0 71-29t29-71t-29-71t-71-29H680v-80q0-83-58.5-141.5T480-720T338.5-661.5T280-520H260q-58,0-99,41t-41,99t41,99t99,41ZM480-480Z',
    schedule: 'M618.92-298.92l42.15-42.15L510-492.16V-680H450v212.15L618.92-298.92ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-480Zm0,320q133,0 226.5-93.5T800-480T706.5-706.5T480-800T253.5-706.5T160-480t93.5,226.5T480-160Z',
    chevron_right: 'M517.85-480l-184-184L376-706.15L602.15-480L376-253.85L333.85-296l184-184Z',
    splitscreen_vertical_add: 'M760-760h-0.62q-73.62,0-122.96,0t-49.35,0t0.92,0t2.15,0h-2.46q0,0 3.46,0t8.85,0H747.69q5.39,0 8.85,0t3.46,0ZM527.69-747.69q0-30.31 21-51.31T600-820H747.69Q778-820 799-799t21,51.31v375.38q-8.08,0-16.15,0t-16.15,0q-7.54,0-14.46,0t-13.23,0V-747.69q0-5.39-3.46-8.85T747.69-760H600q-5.39,0-8.85,3.46t-3.46,8.85v604.61q-25.69-3.08-42.85-22.73t-17.15-46.5V-747.69ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H360.38q30.31,0 51.31,21t21,51.31v535.38q0,30.31-21,51.31t-51.31,21H212.31ZM372.69-747.69q0-5.39-3.46-8.85T360.38-760H212.31q-5.39,0-8.85,3.46T200-747.69v535.38q0,5.39 3.46,8.85t8.85,3.46H360.38q5.39,0 8.85-3.46t3.46-8.85V-747.69Zm0-12.31q0,0-3.46,0t-8.85,0H212.31q-5.39,0-8.85,0T200-760t3.46,0t8.85,0H360.38q5.39,0 8.85,0t3.46,0ZM760-55.39V-140H675.38v-60H760v-84.62h60V-200h84.62v60H820v84.62H760Z',
    visibility_off: 'M630.92-441.08L586-486q9-49.69-28.35-89.35T466-606l-44.92-44.92q13.54-6.08 27.77-9.12T480-663.08q68.08,0 115.58,47.5T643.08-500q0,16.92-3.04,31.54t-9.12,27.38ZM758.15-316.62L714-358q38-29 67.5-63.5T832-500Q782-601 688.5-660.5T480-720q-29,0-57,4t-55,12l-46.61-46.61q37.92-15.08 77.46-22.23T480-780q140.61,0 253.61,77.54T898.46-500q-22.23,53.61-57.42,100.08t-82.88,83.31ZM790.46-85.23L628.62-245.85q-30.77,11.38-68.19,18.62T480-220q-141,0-253.61-77.54T61.54-500q22.15-53 57.23-98.88T196-678.46l-110.77-112l42.15-42.15L832.61-127.39L790.46-85.23ZM238.16-636.31q-31.69,25.23-61.65,60.65T128-500q50,101 143.5,160.5T480-280q27.31,0 54.39-4.62t45.92-9.54L529.69-346q-10.23,4.15-23.69,6.62t-26,2.46q-68.08,0-115.58-47.5T316.92-500q0-12.15 2.46-25.42T326-549.69l-87.85-86.62ZM541-531ZM409.23-465.23Z',
    visibility: 'M595.58-384.51q47.5-47.59 47.5-115.58T595.49-615.58t-115.58-47.5T364.42-615.49t-47.5,115.58t47.59,115.49t115.58,47.5t115.49-47.59ZM403.5-423.5Q372-455 372-500t31.5-76.5T480-608t76.5,31.5T588-500t-31.5,76.5T480-392t-76.5-31.5ZM228.62-296.12Q115.16-372.23 61.54-500q53.62-127.77 167.02-203.88T479.95-780t251.44,76.11T898.46-500Q844.84-372.23 731.44-296.12T480.05-220T228.62-296.12ZM480-500ZM687.5-339.5Q782-399 832-500Q782-601 687.5-660.5T480-720T272.5-660.5T128-500q50,101 144.5,160.5T480-280t207.5-59.5Z',
  };

  function nativeIconSvg(name, size = 16, cls = 'shrink-0') {
    const d = NATIVE_ICON_PATHS[name];
    if (!d) return '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="${cls}"><path d="${d}"/></svg>`;
  }

  function nativeUnreadDotHtml(size = 16) {
    const haloCls = size <= 14 ? 'absolute h-3 w-3 bg-primary rounded-full opacity-10' : 'absolute h-3.5 w-3.5 bg-primary rounded-full opacity-10';
    return `<div data-testid="status-unread-dot" class="relative flex items-center justify-center shrink-0" style="width:${size}px;height:${size}px;"><div class="${haloCls}"></div><div class="h-1.5 w-1.5 bg-primary rounded-full"></div></div>`;
  }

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
      label: '未完成',
      menuLabel: '未完成',
      cls: 'fy1-rt-att-incomplete',
      tooltip: '未完成 · 左键标记完成 · 右键切换状态',
    },
    unread: {
      id: 'unread',
      emoji: '',
      label: '待查看',
      menuLabel: '标为已读',
      cls: 'fy1-rt-att-unread',
      tooltip: '未读 · 右键标为已读或忽略项目',
    },
  };

  let state = {
    enabled: true,
    mode: 'svg_overlay',
    attentionEnabled: true,
    sidebarInbox: {
      enabled: true,
      includeUnread: true,
      sortMode: 'recent',
      ignoredProjects: [],
      maxHeightPx: 220,
    },
    projectUnread: {
      mutedProjects: [],
      muteMode: 'auto_read',
      respectManualUnread: true,
    },
    iconMap: {},
    emojiSpecs: {},
  };

  let observer = null;
  let titlebarObserver = null;
  let titlebarRoot = null;
  let bodyObserver = null;
  let hoverCardObserver = null;
  let hoverCardRoot = null;
  const portalSubObservers = new Map();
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
  let smoothScrollAnim = null;
  let lastTrackpadWheelAt = 0;
  let storeUnsub = null;
  let storeTimer = null;
  let routerUnsub = null;
  let rafId = 0;
  let disposed = false;
  let activeMenu = null;
  let activeSubmenu = null;
  let activeMenuRow = null;
  let activeMenuAnchor = null;
  let suppressAnchorClick = null;
  let pendingBackdropMoreBtn = null;
  let nativeMenuGuardObs = null;
  let dismissingNativeMenu = false;
  let activeRenamePop = null;
  let activeTooltipEl = null;
  let tooltipTargetEl = null;
  let tooltipCid = '';
  let tooltipKind = '';
  let tooltipTimer = null;
  let tooltipLastClosedAt = 0;
  let tooltipLastClosedKind = '';
  let lastInboxSig = '';
  let lastStyleKey = '';
  let markAllArmedUntil = 0;
  let markAllTimer = null;
  const measureCache = new Map();
  let measureCtx = null;
  const pendingActions = [];
  const optimisticReadAt = new Map();
  const autoMutedVersion = new Map();
  const inFlightAutoMute = new Set();
  const autoMuteCooldown = new Map();
  const lastSeenMarkedUnread = new Map();
  let autoMuteTimer = null;
  let autoMuteEpoch = 0;
  let actionSeq = 0;

  let inboxCollapsed = false;
  let inboxFilter = 'all';
  let inboxShowAll = false;
  let retainedUnreadCid = '';
  let retainedUnreadEntered = false;
  let retainedUnreadPendingUntil = 0;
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
        z-index: 8000;
        min-width: 180px;
        max-width: 260px;
      }
      .${MENU_CLASS}-item[data-danger="1"] {
        color: var(--error, ${dangerColor});
      }
      .${MENU_CLASS}-item[data-danger="1"]:hover {
        background: ${dangerBg} !important;
        color: var(--error, ${dangerColor}) !important;
      }
      .${MENU_CLASS}-item[data-sub-open="1"] {
        background: var(--secondary, ${menuHover});
        color: var(--foreground, inherit);
      }
      .${MENU_CLASS}-item[data-armed="1"] {
        background: ${dangerBg} !important;
        color: var(--error, ${dangerColor}) !important;
        font-weight: 600;
      }
      .${MENU_CLASS}-dot {
        width: 8px;
        height: 8px;
        border-radius: 999px;
        flex: 0 0 8px;
        margin: 0 4px;
      }
      .${RENAME_CLASS} {
        position: fixed;
        z-index: 8000;
        width: 288px;
        max-width: calc(100vw - 16px);
        padding: 12px;
      }
      .${RENAME_CLASS}-title {
        font-size: 12px;
        font-weight: 500;
        color: var(--muted-foreground, ${typo.mutedColor});
        margin-bottom: 8px;
      }
      .${RENAME_CLASS}-input {
        width: 100%;
        padding: 6px 8px;
        border-radius: 7px;
        border: 1px solid var(--border, ${sepColor});
        background: var(--background, ${dark ? '#141417' : '#FAFAFA'});
        color: var(--foreground, inherit);
        font: inherit;
        font-size: 13px;
        box-sizing: border-box;
        outline: none;
      }
      .${RENAME_CLASS}-input:focus {
        border-color: var(--primary, #2F75C3);
      }
      .${RENAME_CLASS}-btns {
        display: flex;
        justify-content: flex-end;
        gap: 6px;
        margin-top: 10px;
      }
      .${RENAME_CLASS}-btn {
        border: 1px solid var(--border, ${sepColor});
        border-radius: 7px;
        padding: 4px 10px;
        font-size: 12px;
        cursor: pointer;
        background: transparent;
        color: var(--foreground, inherit);
      }
      .${RENAME_CLASS}-btn:hover {
        background: var(--secondary, ${menuHover});
      }
      .${RENAME_CLASS}-btn-ok {
        border-color: var(--primary, #2F75C3);
        background: var(--primary, #2F75C3);
        color: var(--primary-foreground, #FFFFFF);
      }
      .${RENAME_CLASS}-btn-ok:hover {
        opacity: 0.92;
      }
      .${TIP_CLASS} {
        position: fixed;
        z-index: 8000;
        pointer-events: none;
      }
      .${TIP_CLASS} .${ICON_CLASS} {
        margin-top: 2px;
        margin-right: 0;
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
      /* Prevent third-party running-row spinner hiders (e.g. agy-powertools matching 4+ rect/circle/ellipse SVGs) from hiding our icon */
      html[data-agy-sb-hide-spinner] .agy-sidebar-row[data-agy-sb-running] span.${ICON_CLASS} > svg[data-agy-sb-native-spinner],
      html[data-agy-sb-hide-spinner] [data-agy-sb-subtask-active] span.${ICON_CLASS} > svg[data-agy-sb-native-spinner],
      html span.${ICON_CLASS} > svg[data-agy-sb-native-spinner] {
        display: block !important;
      }
      [data-testid="breadcrumb-segment"] > .${ATT_CLASS} {
        margin-right: 5px;
      }
      [data-testid="breadcrumb-segment"] > .${ICON_CLASS} {
        margin-right: 4px;
      }
      .${ATT_CLASS}.fy1-rt-att-readonly {
        pointer-events: none;
        margin-right: 0;
        cursor: inherit;
      }
      [data-fy1-palette-icon-hidden="1"] {
        display: none !important;
      }
      .${ICON_CLASS}.fy1-rt-palette-icon {
        margin-right: 0;
      }
      [data-fy1-palette-right="1"] {
        position: relative;
      }
      .fy1-rt-palette-more {
        position: absolute;
        right: -2px;
        top: 50%;
        transform: translateY(-50%);
        opacity: 0;
        pointer-events: none;
        transition: opacity 120ms ease, background-color 120ms ease, color 120ms ease;
        z-index: 2;
      }
      .fy1-rt-palette-more:hover,
      [role="option"][data-menu-open="1"] .fy1-rt-palette-more {
        background: ${dark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)'} !important;
        color: var(--foreground, ${typo.color}) !important;
      }
      [role="option"]:hover .fy1-rt-palette-more,
      [role="option"][data-highlighted] .fy1-rt-palette-more,
      [role="option"][data-menu-open="1"] .fy1-rt-palette-more,
      [role="option"]:focus-within .fy1-rt-palette-more {
        opacity: 1;
        pointer-events: auto;
      }
      [role="option"]:hover [data-fy1-palette-right="1"] > [data-screenshot-volatile],
      [role="option"][data-highlighted] [data-fy1-palette-right="1"] > [data-screenshot-volatile],
      [role="option"][data-menu-open="1"] [data-fy1-palette-right="1"] > [data-screenshot-volatile],
      [role="option"]:focus-within [data-fy1-palette-right="1"] > [data-screenshot-volatile] {
        opacity: 0 !important;
      }
      .pt-run-hc-title[data-fy1-hc-styled="1"] {
        display: flex !important;
        align-items: flex-start;
        gap: 6px;
        -webkit-line-clamp: unset !important;
        overflow: visible !important;
      }
      .pt-run-hc-title[data-fy1-hc-styled="1"] > .${ICON_CLASS} {
        margin-top: 1px;
        margin-right: 0;
      }
      .pt-run-hc-title[data-fy1-hc-styled="1"] > .fy1-rt-hc-text {
        min-width: 0;
        flex: 1;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
      }
      [data-fy1-hc-native-title="1"] {
        margin-left: 21px;
      }
      .${ICON_CLASS}.fy1-rt-native-hc-icon {
        position: absolute;
        left: 12px;
        top: 14px;
        margin-right: 0;
      }
      [${MASK_ATTR}="1"] {
        text-indent: var(--fy1-rt-indent, -1.55em) !important;
      }

      /* Unified outer scroll container coordination: preserve Chromium native smooth scrolling, suppress duplicate Xfc scrollbars */
      [${UNIFIED_SCROLL_ATTR}="1"],
      [${UNIFIED_SCROLL_ATTR}="1"] [data-testid="conversation-list-sidebar"],
      [${UNIFIED_SCROLL_ATTR}="1"] [data-sidebar-scroll-container="true"] {
        scrollbar-width: none !important;
      }
      [${UNIFIED_SCROLL_ATTR}="1"] [data-testid="conversation-list-sidebar"],
      [${UNIFIED_SCROLL_ATTR}="1"] [data-sidebar-scroll-container="true"] {
        overscroll-behavior-y: auto !important;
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
        width: 10px;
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
        gap: 2px;
        padding: 0;
        width: 100%;
        min-width: 0;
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
        background: var(--sidebar-secondary, ${tabActiveBg});
        color: inherit;
        font-size: 11px;
        font-weight: ${typo.secFontWeight};
        line-height: 1;
        font-variant-numeric: tabular-nums;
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
        background: var(--sidebar-muted, ${tabHoverBg});
        color: var(--foreground, ${typo.color});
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
        border-radius: 6px;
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
        background: var(--sidebar-muted, ${tabHoverBg});
        color: var(--foreground, ${typo.color});
      }
      .fy1-rt-inbox-tab[aria-pressed="true"] {
        background: var(--sidebar-secondary, ${tabActiveBg});
        color: var(--foreground, ${typo.color});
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
      /* 1:1 native agy-sidebar-row & agy-row-actions hover fade */
      .fy1-rt-inbox-item {
        --row-bg: var(--sidebar, ${dark ? '#18181B' : '#FAFAFA'});
      }
      .fy1-rt-inbox-item:hover {
        --row-bg: var(--sidebar-muted, ${tabHoverBg});
      }
      .fy1-rt-inbox-item[data-selected="true"] {
        --row-bg: var(--sidebar-secondary, ${tabActiveBg});
      }
      .fy1-rt-inbox-item .fy1-rt-inbox-hover-actions {
        background:
          linear-gradient(to right, transparent 0%, var(--row-bg) 25%),
          linear-gradient(to right, transparent 0%, var(--sidebar, ${dark ? '#18181B' : '#FAFAFA'}) 25%) !important;
      }
      .fy1-rt-inbox-item[data-menu-open="1"] .fy1-rt-inbox-hover-actions {
        opacity: 1 !important;
      }
      .fy1-rt-inbox-item[data-menu-open="1"] .agy-row-status {
        opacity: 0 !important;
      }
      .fy1-rt-inbox-item .${ATT_CLASS} {
        margin-right: 0;
      }
      .fy1-rt-inbox-item .${ICON_CLASS} {
        margin-right: 0;
      }
      [data-testid="conversation-row-sidebar"][${MUTED_DOT_ATTR}="1"] [data-testid="status-unread-dot"] {
        display: none !important;
      }
      .${PROJ_MUTED_BADGE_CLASS} {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 18px;
        height: 18px;
        margin-left: 4px;
        border-radius: var(--nux-radius-pill, 9999px);
        flex: 0 0 auto;
        color: var(--muted-foreground, ${typo.mutedColor});
        opacity: 0.65;
        cursor: pointer;
        pointer-events: auto;
        transition: opacity 120ms ease, background-color 120ms ease, color 120ms ease;
      }
      .${PROJ_MUTED_BADGE_CLASS}:hover,
      .${PROJ_MUTED_BADGE_CLASS}:focus-visible {
        opacity: 1;
        background: var(--sidebar-secondary, ${tabActiveBg});
        color: var(--foreground, ${typo.color});
        outline: none;
      }
      .${PROJ_ACTIONS_CLASS} {
        position: absolute;
        top: 0;
        bottom: 0;
        right: var(--fy1-proj-hover-right, 60px);
        display: flex;
        align-items: center;
        gap: var(--fy1-proj-gap, 4px);
        opacity: 0;
        pointer-events: none;
        z-index: 2;
      }
      .${PROJ_ACTIONS_CLASS}[data-fy1-pill-rail="1"] {
        transition: opacity 150ms cubic-bezier(0.4, 0, 0.2, 1);
      }
      [data-testid="project-header-container"]:hover > .${PROJ_ACTIONS_CLASS},
      [data-testid="project-header-container"]:focus-within > .${PROJ_ACTIONS_CLASS},
      [data-testid="project-header-container"]:has(> [data-testid="project-header-actions"].opacity-100) > .${PROJ_ACTIONS_CLASS} {
        opacity: 1;
        pointer-events: auto;
      }
      [data-testid="project-header-container"][data-fy1-proj-slots]:hover [data-testid="project-header"],
      [data-testid="project-header-container"][data-fy1-proj-slots]:focus-within [data-testid="project-header"],
      [data-testid="project-header-container"][data-fy1-proj-slots]:has(> [data-testid="project-header-actions"].opacity-100) [data-testid="project-header"] {
        padding-right: var(--fy1-proj-pr, 88px) !important;
      }
      .${PROJ_ACTIONS_CLASS}[data-fy1-standalone="1"] {
        position: static;
        right: auto;
        top: auto;
        bottom: auto;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        opacity: 0;
        pointer-events: none;
      }
      [data-testid="section-header"]:hover .${PROJ_ACTIONS_CLASS}[data-fy1-standalone="1"],
      [data-testid="section-header"]:focus-within .${PROJ_ACTIONS_CLASS}[data-fy1-standalone="1"] {
        opacity: 1;
        pointer-events: auto;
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
        return `更新于 ${hm}`;
      }
      if (d.getFullYear() === now.getFullYear()) {
        return `更新于 ${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
      }
      return `更新于 ${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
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
    const style = `color:${spec.color || 'currentColor'};display:block!important`;
    if (spec.fill) {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" style="${style}">${spec.svg}</svg>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="${style}">${spec.svg}</svg>`;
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

  function hasOpenNativeMenu() {
    if (!hasDom()) return false;
    return Boolean(document.querySelector(`[role="menu"]:not(.${MENU_CLASS})`));
  }

  function hasAnyOpenMenu() {
    return Boolean(activeMenu || hasOpenNativeMenu());
  }

  function dismissNativeMenus() {
    if (!hasDom() || !hasOpenNativeMenu()) return;
    dismissingNativeMenu = true;
    try {
      document.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        keyCode: 27,
        which: 27,
        bubbles: true,
        cancelable: true,
      }));
    } catch {} finally {
      dismissingNativeMenu = false;
    }
  }

  function stopNativeMenuGuard() {
    if (nativeMenuGuardObs) {
      try { nativeMenuGuardObs.disconnect(); } catch {}
      nativeMenuGuardObs = null;
    }
  }

  function startNativeMenuGuard() {
    stopNativeMenuGuard();
    if (disposed || !hasDom() || !document.body || typeof MutationObserver !== 'function') return;
    nativeMenuGuardObs = new MutationObserver(mutations => {
      if (!activeMenu) {
        stopNativeMenuGuard();
        return;
      }
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (
            (node.getAttribute?.('role') === 'menu' && !node.classList?.contains?.(MENU_CLASS)) ||
            node.querySelector?.(`[role="menu"]:not(.${MENU_CLASS})`)
          ) {
            closeMenu();
            return;
          }
        }
      }
    });
    nativeMenuGuardObs.observe(document.body, { childList: true, subtree: true });
  }

  function closeSubmenu() {
    if (activeSubmenu) {
      try { activeSubmenu.remove(); } catch {}
      activeSubmenu = null;
    }
    if (activeMenu) {
      for (const el of activeMenu.querySelectorAll('[data-sub-open="1"]')) {
        el.removeAttribute('data-sub-open');
      }
    }
  }

  function closeMenu() {
    stopNativeMenuGuard();
    closeSubmenu();
    activeMenuAnchor = null;
    if (activeMenuRow) {
      try { activeMenuRow.removeAttribute('data-menu-open'); } catch {}
      activeMenuRow = null;
    }
    if (activeMenu) {
      try { activeMenu.remove(); } catch {}
      activeMenu = null;
    }
  }

  function closeRenamePop() {
    if (activeRenamePop) {
      const host = activeRenamePop.parentElement;
      const parentDlg = host?.closest?.('[role="dialog"]')
        || host?.querySelector?.('[role="dialog"]:not(.fy1-rt-rename-pop)');
      try { activeRenamePop.remove(); } catch {}
      activeRenamePop = null;
      if (parentDlg && parentDlg.isConnected) {
        const searchInput = parentDlg.querySelector('input');
        if (searchInput) {
          try { searchInput.focus({ preventScroll: true }); } catch {}
        }
      }
    }
  }

  function hideTooltip(recordClose = true) {
    clearTimeout(tooltipTimer);
    tooltipTimer = null;
    tooltipTargetEl = null;
    tooltipCid = '';
    const prevKind = tooltipKind;
    tooltipKind = '';
    if (activeTooltipEl) {
      try { activeTooltipEl.remove(); } catch {}
      activeTooltipEl = null;
      if (recordClose) {
        tooltipLastClosedAt = Date.now();
        tooltipLastClosedKind = prevKind;
      }
    }
  }

  function appendTooltipMetaRow(parent, iconHtml, labelText) {
    const row = document.createElement('div');
    row.className = 'flex items-center gap-1 text-sm text-muted-foreground';
    const ico = document.createElement('span');
    ico.className = 'shrink-0 flex items-center';
    ico.innerHTML = iconHtml;
    const txt = document.createElement('span');
    txt.className = 'truncate';
    txt.textContent = labelText;
    row.appendChild(ico);
    row.appendChild(txt);
    parent.appendChild(row);
  }

  function showTooltipForRow(rowEl) {
    if (disposed || !hasDom() || !rowEl || !rowEl.isConnected || hasAnyOpenMenu() || activeRenamePop) return;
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
    tooltipKind = 'row';
    ensureStyle();

    // 1:1 native Antigravity oK + wed + ved hover card
    const tip = document.createElement('div');
    tip.className = `${TIP_CLASS} agy-overlay surface-glass bg-card text-foreground border border-border flex flex-col gap-1.5 w-72 outline-none p-3 rounded-2xl animate-slideIn`;
    tip.setAttribute('role', 'tooltip');
    tip.setAttribute('data-hover-card-popup', '');
    tip.setAttribute('data-side', 'right');
    tip.setAttribute('data-starting-style', '');

    const titleRow = document.createElement('div');
    titleRow.className = 'text-foreground line-clamp-3 leading-snug break-words flex items-start gap-1.5';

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
    titleTxt.className = 'min-w-0';
    titleTxt.textContent = (spec?.svg && state.mode !== 'emoji_only')
      ? (lead.cleanBody || lead.restWithoutAttention || meta.rawTitle)
      : (lead.restWithoutAttention || meta.rawTitle);
    titleRow.appendChild(titleTxt);
    tip.appendChild(titleRow);

    const metaList = document.createElement('div');
    metaList.className = 'flex flex-col gap-1.5';

    if (meta.projectName) {
      appendTooltipMetaRow(metaList, nativeIconSvg(meta.isCloud ? 'cloud' : 'folder', 14), meta.projectName);
    }

    const updatedStr = formatExactTime(meta.modMs);
    if (updatedStr) {
      appendTooltipMetaRow(metaList, nativeIconSvg('schedule', 14), updatedStr);
    }

    if (meta.isRunning) {
      appendTooltipMetaRow(
        metaList,
        '<span class="relative flex items-center justify-center shrink-0" style="width:14px;height:14px;"><span class="h-2 w-2 rounded-full bg-primary"></span></span>',
        '进行中',
      );
    } else if (meta.attention === 'awaiting_confirmation') {
      appendTooltipMetaRow(
        metaList,
        '<span class="relative flex items-center justify-center shrink-0" style="width:14px;height:14px;"><span class="h-2 w-2 rounded-full" style="background:#F97316;"></span></span>',
        meta.isUnread ? '待确认 · 未读' : '待确认',
      );
    } else if (meta.attention === 'incomplete') {
      appendTooltipMetaRow(
        metaList,
        '<span class="relative flex items-center justify-center shrink-0" style="width:14px;height:14px;"><span class="h-2 w-2 rounded-full" style="background:#EF4444;"></span></span>',
        meta.isUnread ? '未完成 · 未读' : '未完成',
      );
    } else if (meta.isUnread) {
      appendTooltipMetaRow(metaList, nativeUnreadDotHtml(14), '未读');
    }

    if (metaList.childElementCount > 0) {
      tip.appendChild(metaList);
    }

    document.body.appendChild(tip);
    const nav = document.querySelector('[role="navigation"][aria-label="Sidebar"]');
    const rowRect = rowEl.getBoundingClientRect();
    const navRect = nav?.getBoundingClientRect();
    const tw = tip.offsetWidth || 288;
    const th = tip.offsetHeight || 96;
    const baseLeft = navRect ? navRect.right + 8 : rowRect.right + 8;
    const left = Math.min(Math.max(8, baseLeft), Math.max(8, window.innerWidth - tw - 8));
    // 1:1 native wed: side="right", align="start", alignOffset=-6
    const idealTop = rowRect.top - 6;
    const top = Math.min(Math.max(8, idealTop), Math.max(8, window.innerHeight - th - 8));
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
    activeTooltipEl = tip;
    requestAnimationFrame(() => {
      if (activeTooltipEl === tip) tip.removeAttribute('data-starting-style');
    });
  }

  function scheduleTooltip(rowEl) {
    if (!rowEl) return;
    const cid = rowEl.getAttribute('data-conversation-id') || '';
    if (tooltipTargetEl === rowEl && tooltipKind === 'row') return;
    if (cid && tooltipCid === cid && tooltipKind === 'row' && (activeTooltipEl || tooltipTimer)) {
      tooltipTargetEl = rowEl;
      return;
    }
    clearTimeout(tooltipTimer);
    tooltipTimer = null;
    if (activeTooltipEl && tooltipKind !== 'row') {
      try { activeTooltipEl.remove(); } catch {}
      activeTooltipEl = null;
    }
    const isWarm = (Boolean(activeTooltipEl) && tooltipKind === 'row') ||
      (tooltipLastClosedKind === 'row' && Date.now() - tooltipLastClosedAt <= TOOLTIP_WARM_WINDOW_MS);
    tooltipTargetEl = rowEl;
    tooltipCid = cid;
    tooltipKind = 'row';
    if (isWarm) {
      showTooltipForRow(rowEl);
      return;
    }
    tooltipTimer = setTimeout(() => {
      tooltipTimer = null;
      const target = (cid && tooltipCid === cid && tooltipKind === 'row' && tooltipTargetEl?.isConnected)
        ? tooltipTargetEl
        : (tooltipTargetEl === rowEl && tooltipKind === 'row' ? rowEl : null);
      if (target) showTooltipForRow(target);
    }, TOOLTIP_DELAY_MS);
  }

  function showBtnTooltip(targetEl) {
    if (disposed || !hasDom() || !targetEl || !targetEl.isConnected || hasAnyOpenMenu() || activeRenamePop) return;
    const text = String(targetEl.getAttribute('data-fy1-tip') || '').trim();
    if (!text) {
      hideTooltip(false);
      return;
    }
    hideTooltip(false);
    tooltipTargetEl = targetEl;
    tooltipKind = 'btn';
    ensureStyle();

    // 1:1 native Antigravity TI / CompactTooltipBaseUi styling (place="top", sideOffset=6)
    const tip = document.createElement('div');
    tip.className = `${TIP_CLASS} fy1-rt-btn-tip compact-tooltip surface-glass bg-card text-secondary-foreground border border-border rounded-md px-2 py-1 text-sm leading-[1.4] select-none max-w-[320px] break-words [overflow-wrap:anywhere] pointer-events-none`;
    tip.setAttribute('role', 'tooltip');
    tip.textContent = text;
    document.body.appendChild(tip);

    const rect = targetEl.getBoundingClientRect();
    const tw = tip.offsetWidth || 120;
    const th = tip.offsetHeight || 28;
    const left = Math.min(
      Math.max(8, Math.round(rect.left + rect.width / 2 - tw / 2)),
      Math.max(8, window.innerWidth - tw - 8),
    );
    let top = Math.round(rect.top - th - 6);
    if (top < 8) {
      top = Math.min(Math.round(rect.bottom + 6), Math.max(8, window.innerHeight - th - 8));
    }
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
    activeTooltipEl = tip;
  }

  function scheduleBtnTooltip(targetEl) {
    if (!targetEl) return;
    if (tooltipTargetEl === targetEl && tooltipKind === 'btn') return;
    clearTimeout(tooltipTimer);
    tooltipTimer = null;
    if (activeTooltipEl && tooltipKind !== 'btn') {
      try { activeTooltipEl.remove(); } catch {}
      activeTooltipEl = null;
    }
    const isWarm = (Boolean(activeTooltipEl) && tooltipKind === 'btn') ||
      (tooltipLastClosedKind === 'btn' && Date.now() - tooltipLastClosedAt <= BTN_TIP_WARM_WINDOW_MS);
    tooltipTargetEl = targetEl;
    tooltipCid = '';
    tooltipKind = 'btn';
    if (isWarm) {
      showBtnTooltip(targetEl);
      return;
    }
    tooltipTimer = setTimeout(() => {
      tooltipTimer = null;
      if (tooltipTargetEl === targetEl && tooltipKind === 'btn' && targetEl.isConnected) {
        showBtnTooltip(targetEl);
      }
    }, TOOLTIP_DELAY_MS);
  }

  function makeTimestampProto(ms) {
    const sec = BigInt(Math.floor(ms / 1000));
    const nanos = Math.floor((ms % 1000) * 1e6);
    return { $typeName: 'google.protobuf.Timestamp', seconds: sec, nanos };
  }

  function clearRetainedUnread() {
    retainedUnreadCid = '';
    retainedUnreadEntered = false;
    retainedUnreadPendingUntil = 0;
  }

  function removeOwnEl(el) {
    if (!el) return;
    if (tooltipTargetEl && (tooltipTargetEl === el || el.contains?.(tooltipTargetEl))) {
      hideTooltip(false);
    }
    try { el.setAttribute('data-fy1-removing', '1'); } catch {}
    try { el.remove(); } catch {}
  }

  function canonicalizeProjectKey(raw) {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) return '';
    if (STANDALONE_ALIASES.has(trimmed.toLowerCase())) {
      return STANDALONE_PROJECT_ID;
    }
    return trimmed;
  }

  function normalizeProjectId(summary) {
    const raw = String(summary?.trajectoryMetadata?.projectId || summary?.projectId || '').trim();
    return canonicalizeProjectKey(raw) || STANDALONE_PROJECT_ID;
  }

  function isTopLevelVisibleSummary(s) {
    if (!s) return false;
    if (s.parentConversationId || s.trajectoryMetadata?.parentConversationId) return false;
    if (Number(s.trajectoryMetadata?.nestingDepth || 0) > 0) return false;
    if (s.trajectoryMetadata?.sourceMetadata?.hideFromConversationList) return false;
    return true;
  }

  function isSummarySelfActiveOrWaiting(s) {
    if (!s || s.killed) return false;
    const st = Number(s.status || 0);
    if (st === 2 || st === 3 || st === 4) return true;
    if (Boolean(s.hasActivity) || Boolean(s.notFullyIdle)) return true;
    if (Boolean(s.hasRunningSubagents) || Boolean(s.hasActiveChildren)) return true;
    if (Array.isArray(s.waitingSteps) && s.waitingSteps.length > 0) return true;
    return false;
  }

  function collectActiveRootIds(summaries) {
    const activeRoots = new Set();
    if (!summaries || typeof summaries !== 'object') return activeRoots;
    const parentOf = entry => String(entry?.trajectoryMetadata?.parentConversationId || entry?.parentConversationId || '').trim();
    const rootOf = startId => {
      let cur = startId;
      const visited = new Set();
      for (let depth = 0; depth < 8 && cur && !visited.has(cur); depth++) {
        visited.add(cur);
        const item = summaries[cur];
        if (!item) break;
        const explicitRoot = String(item?.trajectoryMetadata?.rootConversationId || item?.rootConversationId || '').trim();
        if (explicitRoot && explicitRoot !== cur) return explicitRoot;
        const parent = parentOf(item);
        if (!parent || parent === cur) return cur;
        cur = parent;
      }
      return cur;
    };
    for (const [id, entry] of Object.entries(summaries)) {
      if (!entry || entry.killed) continue;
      const isChild = Boolean(parentOf(entry) || Number(entry?.trajectoryMetadata?.nestingDepth || 0) > 0);
      if (!isChild) continue;
      if (!isSummarySelfActiveOrWaiting(entry)) continue;
      const rootId = rootOf(id);
      if (rootId && rootId !== id) activeRoots.add(rootId);
    }
    return activeRoots;
  }

  function isConversationRunningOrWaiting(s, cid = '', activeRootIds = null) {
    if (isSummarySelfActiveOrWaiting(s)) return true;
    return Boolean(cid && activeRootIds?.has?.(cid));
  }

  function resolveReadOverride(readOverrides, cid) {
    if (!readOverrides || !cid) return { tsMs: 0, clearManual: false, setAt: 0 };
    const raw = readOverrides.get ? readOverrides.get(cid) : readOverrides[cid];
    if (!raw) return { tsMs: 0, clearManual: false, setAt: 0 };
    if (typeof raw === 'number') {
      const tsMs = Number.isFinite(raw) ? raw : 0;
      return { tsMs, clearManual: tsMs > 0, setAt: 0 };
    }
    const tsMs = Number(raw.tsMs || 0);
    return {
      tsMs: Number.isFinite(tsMs) ? tsMs : 0,
      clearManual: Boolean(raw.clearManual),
      setAt: Number(raw.setAt || 0),
    };
  }

  function reconcileOptimisticRead(summaries, now = Date.now()) {
    if (!summaries || typeof summaries !== 'object') return;
    for (const [cid, s] of Object.entries(summaries)) {
      const curManual = Boolean(s?.annotations?.markedAsUnread);
      const prevManual = lastSeenMarkedUnread.get(cid);
      if (prevManual === false && curManual === true) {
        optimisticReadAt.delete(cid);
        autoMutedVersion.delete(cid);
        autoMuteCooldown.delete(cid);
      }
      lastSeenMarkedUnread.set(cid, curManual);
    }
    for (const cid of lastSeenMarkedUnread.keys()) {
      if (!Object.prototype.hasOwnProperty.call(summaries, cid)) {
        lastSeenMarkedUnread.delete(cid);
      }
    }
    for (const [cid, raw] of optimisticReadAt.entries()) {
      const s = summaries[cid];
      if (!s) {
        optimisticReadAt.delete(cid);
        continue;
      }
      const entry = resolveReadOverride(optimisticReadAt, cid);
      const serverViewMs = tsToMs(s.annotations?.lastUserViewTime);
      const serverManual = Boolean(s.annotations?.markedAsUnread);
      const serverCaughtUp = serverViewMs >= entry.tsMs - 1000 && (!entry.clearManual || !serverManual);
      const expired = entry.setAt > 0 && (now - entry.setAt > OPTIMISTIC_READ_TTL_MS);
      if (serverCaughtUp || expired) {
        optimisticReadAt.delete(cid);
      }
    }
  }

  function buildNormalizedMuteSet(projectUnreadCfg = state.projectUnread) {
    const out = new Set();
    const list = Array.isArray(projectUnreadCfg?.mutedProjects) ? projectUnreadCfg.mutedProjects : [];
    for (const raw of list) {
      const canon = canonicalizeProjectKey(raw);
      if (canon) out.add(canon.toLowerCase());
    }
    return out;
  }

  function isProjectMuted(projectId, projectName = '', projectUnreadCfg = state.projectUnread) {
    const mutedSet = buildNormalizedMuteSet(projectUnreadCfg);
    if (!mutedSet.size) return false;
    const canonId = canonicalizeProjectKey(projectId);
    const canonName = canonicalizeProjectKey(projectName);
    return Boolean(
      (canonId && mutedSet.has(canonId.toLowerCase())) ||
      (canonName && mutedSet.has(canonName.toLowerCase())),
    );
  }

  function updateLocalMuteList(currentList, { projectId = '', projectName = '', muted = true } = {}) {
    const cur = Array.isArray(currentList) ? currentList : [];
    const canonId = canonicalizeProjectKey(projectId);
    const canonName = canonicalizeProjectKey(projectName);
    const target = canonId || canonName;
    if (!target) return [...cur];
    const keys = new Set();
    if (canonId) keys.add(canonId.toLowerCase());
    if (canonName) keys.add(canonName.toLowerCase());
    const filtered = cur.filter(item => {
      const canonItem = canonicalizeProjectKey(item);
      return canonItem && !keys.has(canonItem.toLowerCase());
    });
    return muted ? [...filtered, target] : filtered;
  }

  function invalidateAutoMute() {
    autoMuteEpoch++;
    clearTimeout(autoMuteTimer);
    autoMuteTimer = null;
  }

  function collectProjectUnreadEntries({
    summaries = {},
    projects = [],
    projectId = '',
    activeId = '',
    readOverrides = optimisticReadAt,
    includeManualUnread = true,
  } = {}) {
    const rawTarget = String(projectId || '').trim();
    if (!rawTarget) return [];
    let targetCanon = canonicalizeProjectKey(rawTarget);
    const projectList = Array.isArray(projects) ? projects : [];
    const byId = new Map();
    for (const p of projectList) {
      if (p?.id) byId.set(String(p.id).toLowerCase(), String(p.id));
    }
    if (byId.has(targetCanon.toLowerCase())) {
      targetCanon = byId.get(targetCanon.toLowerCase());
    } else if (targetCanon !== STANDALONE_PROJECT_ID) {
      const byName = projectList.filter(p => p?.name && String(p.name).trim().toLowerCase() === targetCanon.toLowerCase());
      if (byName.length === 1 && byName[0]?.id) {
        targetCanon = String(byName[0].id);
      }
    }

    const activeRootIds = collectActiveRootIds(summaries);
    const targetLower = targetCanon.toLowerCase();
    const entries = [];
    for (const [cid, s] of Object.entries(summaries || {})) {
      if (!cid || !s) continue;
      if (!isTopLevelVisibleSummary(s)) continue;
      if (s.annotations?.archived || s.killed) continue;
      if (isConversationRunningOrWaiting(s, cid, activeRootIds)) continue;

      const entryPid = normalizeProjectId(s);
      if (entryPid.toLowerCase() !== targetLower) continue;

      const override = resolveReadOverride(readOverrides, cid);
      const modMs = tsToMs(s.lastModifiedTime);
      const viewMs = Math.max(tsToMs(s.annotations?.lastUserViewTime), override.tsMs);
      const markedUnread = Boolean(s.annotations?.markedAsUnread) && !override.clearManual;
      const isCurrent = Boolean(activeId && cid === activeId);

      if (markedUnread) {
        if (!includeManualUnread) continue;
        entries.push({ cid, modMs, markedUnread: true, projectId: entryPid });
        continue;
      }
      if (!isCurrent && modMs > 0 && modMs > viewMs) {
        entries.push({ cid, modMs, markedUnread: false, projectId: entryPid });
      }
    }
    return entries;
  }

  function computeAutoMuteTargets({
    summaries = {},
    projects = [],
    activeId = '',
    projectUnreadCfg = state.projectUnread,
    readOverrides = optimisticReadAt,
    processedVersions = autoMutedVersion,
    inFlightIds = inFlightAutoMute,
    failedCooldowns = autoMuteCooldown,
    now = Date.now(),
  } = {}) {
    if (!projectUnreadCfg || projectUnreadCfg.muteMode === 'hide_dot') return [];
    const mutedSet = buildNormalizedMuteSet(projectUnreadCfg);
    if (!mutedSet.size) return [];

    const includeManualUnread = projectUnreadCfg.respectManualUnread === false;
    const projectNameById = {};
    for (const p of Array.isArray(projects) ? projects : []) {
      if (p?.id) projectNameById[String(p.id)] = String(p.name || '');
    }
    const activeRootIds = collectActiveRootIds(summaries);
    const targets = [];

    for (const [cid, s] of Object.entries(summaries || {})) {
      if (!cid || !s) continue;
      if (!isTopLevelVisibleSummary(s)) continue;
      if (s.annotations?.archived || s.killed) continue;
      if (isConversationRunningOrWaiting(s, cid, activeRootIds)) continue;

      const pid = normalizeProjectId(s);
      const pname = projectNameById[pid] || '';
      const canonPid = canonicalizeProjectKey(pid);
      const canonName = canonicalizeProjectKey(pname);
      const muted = Boolean(
        (canonPid && mutedSet.has(canonPid.toLowerCase())) ||
        (canonName && mutedSet.has(canonName.toLowerCase())),
      );
      if (!muted) continue;

      const override = resolveReadOverride(readOverrides, cid);
      const modMs = tsToMs(s.lastModifiedTime);
      const viewMs = Math.max(tsToMs(s.annotations?.lastUserViewTime), override.tsMs);
      const markedUnread = Boolean(s.annotations?.markedAsUnread) && !override.clearManual;
      const isCurrent = Boolean(activeId && cid === activeId);

      if (markedUnread) {
        if (!includeManualUnread) continue;
      } else if (isCurrent || !(modMs > 0 && modMs > viewMs)) {
        continue;
      }

      const version = markedUnread ? `manual:${modMs}` : String(modMs);
      if (processedVersions?.get?.(cid) === version) continue;
      if (inFlightIds?.has?.(cid)) continue;
      const cd = failedCooldowns?.get?.(cid);
      if (cd && cd.version === version && (cd.until > now || cd.attempts >= AUTO_MUTE_MAX_ATTEMPTS)) {
        continue;
      }
      targets.push({ cid, modMs, markedUnread, version, projectId: pid });
    }
    return targets;
  }

  async function markConversationsRead(entries, { clearManual = true } = {}) {
    const list = (Array.isArray(entries) ? entries : [entries]).filter(e => e?.cid);
    if (!list.length) return false;
    const svc = getService();
    if (!svc) return false;

    const maxMod = list.reduce((m, e) => Math.max(m, Number(e.modMs || 0)), 0);
    const tsMs = Math.max(Date.now(), maxMod + 1000);
    const setAt = Date.now();
    const cids = list.map(e => e.cid);
    if (retainedUnreadCid && cids.includes(retainedUnreadCid)) {
      clearRetainedUnread();
    }
    for (const cid of cids) {
      optimisticReadAt.set(cid, { tsMs, clearManual: Boolean(clearManual), setAt });
    }
    scheduleRender();

    const patch = { lastUserViewTime: makeTimestampProto(tsMs) };
    if (clearManual) patch.markedAsUnread = false;

    try {
      await svc.updateConversationAnnotations(cids, patch, true);
      return true;
    } catch {
      for (const cid of cids) {
        const cur = optimisticReadAt.get(cid);
        if (cur && cur.setAt === setAt) optimisticReadAt.delete(cid);
      }
      scheduleRender();
      return false;
    }
  }

  async function markConversationUnread(cid) {
    if (!cid) return false;
    const svc = getService();
    if (!svc) return false;
    optimisticReadAt.delete(cid);
    autoMutedVersion.delete(cid);
    autoMuteCooldown.delete(cid);
    try {
      await svc.updateConversationAnnotations([cid], { markedAsUnread: true }, true);
      scheduleRender();
      return true;
    } catch {
      return false;
    }
  }

  async function runAutoMutePass() {
    if (disposed || !state.enabled) return false;
    const puCfg = state.projectUnread || {};
    if (puCfg.muteMode === 'hide_dot' || !Array.isArray(puCfg.mutedProjects) || !puCfg.mutedProjects.length) {
      return false;
    }
    const st = getStore()?.getState?.();
    const summaries = st?.trajectorySummaries?.summaries;
    if (!summaries) return false;

    reconcileOptimisticRead(summaries);
    const targets = computeAutoMuteTargets({
      summaries,
      projects: st.sidebarProjects?.projects || [],
      activeId: currentConversationId(),
      projectUnreadCfg: puCfg,
      readOverrides: optimisticReadAt,
      processedVersions: autoMutedVersion,
      inFlightIds: inFlightAutoMute,
      failedCooldowns: autoMuteCooldown,
    });
    if (!targets.length) return false;

    const runEpoch = autoMuteEpoch;
    const clearManual = puCfg.respectManualUnread === false;
    if (disposed || !state.enabled || runEpoch !== autoMuteEpoch) return false;

    for (const t of targets) inFlightAutoMute.add(t.cid);
    let ok = false;
    try {
      ok = await markConversationsRead(targets, { clearManual });
    } finally {
      for (const t of targets) inFlightAutoMute.delete(t.cid);
    }

    if (disposed || !state.enabled || runEpoch !== autoMuteEpoch) return ok;

    if (ok) {
      for (const t of targets) {
        autoMutedVersion.set(t.cid, t.version);
        autoMuteCooldown.delete(t.cid);
      }
      if (autoMutedVersion.size > 2000) {
        const excess = autoMutedVersion.size - 1500;
        let dropped = 0;
        for (const k of autoMutedVersion.keys()) {
          autoMutedVersion.delete(k);
          if (++dropped >= excess) break;
        }
      }
    } else {
      const now = Date.now();
      for (const t of targets) {
        const prev = autoMuteCooldown.get(t.cid);
        const attempts = prev && prev.version === t.version ? prev.attempts + 1 : 1;
        autoMuteCooldown.set(t.cid, { version: t.version, attempts, until: now + AUTO_MUTE_COOLDOWN_MS });
      }
    }
    return ok;
  }

  function scheduleAutoMute(delayMs = AUTO_MUTE_DEBOUNCE_MS) {
    if (disposed || !state.enabled) return;
    const puCfg = state.projectUnread || {};
    if (puCfg.muteMode === 'hide_dot' || !Array.isArray(puCfg.mutedProjects) || !puCfg.mutedProjects.length) {
      return;
    }
    clearTimeout(autoMuteTimer);
    autoMuteTimer = setTimeout(() => {
      autoMuteTimer = null;
      if (!disposed && state.enabled) void runAutoMutePass();
    }, Math.max(0, Number(delayMs) || 0));
  }

  function toggleProjectUnreadMute(projectId, projectName, muted) {
    const canonId = canonicalizeProjectKey(projectId);
    const cleanName = String(projectName || '').trim();
    if (!canonId && !cleanName) return;

    const prevCfg = state.projectUnread || { mutedProjects: [], muteMode: 'auto_read', respectManualUnread: true };
    const nextList = updateLocalMuteList(prevCfg.mutedProjects, {
      projectId: canonId,
      projectName: cleanName,
      muted: Boolean(muted),
    });
    invalidateAutoMute();
    state.projectUnread = { ...prevCfg, mutedProjects: nextList };

    if (muted && retainedUnreadCid) {
      const summaries = getStore()?.getState?.()?.trajectorySummaries?.summaries || {};
      const rs = summaries[retainedUnreadCid];
      if (rs && normalizeProjectId(rs).toLowerCase() === (canonId || canonicalizeProjectKey(cleanName)).toLowerCase()) {
        const keepManual = prevCfg.respectManualUnread !== false && Boolean(rs.annotations?.markedAsUnread);
        if (!keepManual) clearRetainedUnread();
      }
    }

    reportAction({
      type: muted ? 'mute_project_unread' : 'unmute_project_unread',
      projectId: canonId || canonicalizeProjectKey(cleanName),
      projectName: cleanName,
    });
    scheduleRender();
    if (muted && state.enabled && state.projectUnread.muteMode !== 'hide_dot') {
      scheduleAutoMute(0);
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
    const setAt = Date.now();
    if (alsoMarkRead && nextState === 'done') {
      tsMs = Math.max(Date.now(), Number(modMs || 0) + 1000);
      patch.lastUserViewTime = makeTimestampProto(tsMs);
      patch.markedAsUnread = false;
      optimisticReadAt.set(cid, { tsMs, clearManual: true, setAt });
    }

    try {
      await svc.updateConversationAnnotations([cid], patch, true);
    } catch {
      if (tsMs && optimisticReadAt.get(cid)?.setAt === setAt) optimisticReadAt.delete(cid);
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
    if (retainedUnreadCid === cid) clearRetainedUnread();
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
    if (retainedUnreadCid === cid) clearRetainedUnread();
    try {
      await svc.deleteCascadeTrajectory(cid);
      scheduleRender();
      return true;
    } catch {
      return false;
    }
  }

  function getPopupMountHost(anchorOrRow) {
    const dlg = anchorOrRow?.closest?.('[role="dialog"]');
    if (dlg && dlg.isConnected) {
      // Mount on the outer [data-base-ui-portal] (z-index: auto, no stacking context) rather than
      // inside [role="dialog"] (trapped in fast-pick-viewport's z-4800 stacking context), so our
      // z-index: 8000 menu paints above Antigravity's body-portaled overlay scrollbar (z-4801).
      const portal = dlg.closest('[data-base-ui-portal]');
      if (portal && portal.isConnected) return portal;
      return dlg;
    }
    return document.body;
  }

  function isolateDialogOverlay(el) {
    const stop = e => { e.stopPropagation(); };
    for (const evt of ['pointerdown', 'mousedown', 'mouseup', 'click', 'contextmenu']) {
      el.addEventListener(evt, stop);
    }
  }

  function openRenamePopover(anchorOrPoint, cid, currentRawTitle, ownerRow = null) {
    dismissNativeMenus();
    closeMenu();
    closeRenamePop();
    hideTooltip(false);
    ensureStyle();

    const pop = document.createElement('div');
    pop.className = `${RENAME_CLASS} agy-overlay bg-card text-foreground rounded-[12px] border border-border shadow-md outline-none animate-slideIn`;
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', '重命名会话');
    pop.setAttribute('data-starting-style', '');
    isolateDialogOverlay(pop);
    pop.addEventListener('keydown', e => { e.stopPropagation(); });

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
      e.stopPropagation();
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

    const mountHost = getPopupMountHost(ownerRow || anchorOrPoint);
    mountHost.appendChild(pop);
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
    setTimeout(() => {
      if (activeRenamePop === pop && input.isConnected) {
        input.focus();
        input.select();
      }
    }, 0);
    requestAnimationFrame(() => {
      if (activeRenamePop === pop) pop.removeAttribute('data-starting-style');
    });
  }

  function copyTextToClipboard(text) {
    const val = String(text || '').trim();
    if (!val) return;
    try { void navigator.clipboard?.writeText?.(val); } catch {}
  }

  function getSplitPaneInfo(cid) {
    const layout = getStore()?.getState?.()?.multiConvoLayout;
    const root = layout?.rootNode;
    const focusedPaneId = layout?.focusedPaneId || 'pane-1';
    let paneCount = 0;
    let foundPaneId = '';
    const walk = node => {
      if (!node) return;
      if (node.type === 'pane') {
        paneCount++;
        if (node.cascadeId === cid && !foundPaneId) foundPaneId = node.id;
      } else if (Array.isArray(node.children)) {
        for (const ch of node.children) walk(ch);
      }
    };
    walk(root);
    return { paneId: foundPaneId, paneCount, focusedPaneId };
  }

  function dispatchSplitPane(targetPaneId, cascadeId, direction) {
    const store = getStore();
    if (!store?.dispatch) return false;
    try {
      store.dispatch({
        type: 'multiConvoLayout/splitPane',
        payload: { targetPaneId, cascadeId, direction },
      });
      return true;
    } catch {
      return false;
    }
  }

  function dispatchClosePane(paneId) {
    const store = getStore();
    if (!store?.dispatch || !paneId) return false;
    try {
      store.dispatch({
        type: 'multiConvoLayout/closePane',
        payload: paneId,
      });
      return true;
    } catch {
      return false;
    }
  }

  function buildConversationMenuMeta(cid, fallbackTitle = '') {
    const st = getStore()?.getState?.() || {};
    const summaries = st.trajectorySummaries?.summaries || {};
    const s = cid ? summaries[cid] : null;
    const rawTitle = String(s?.annotations?.title || s?.summary || fallbackTitle || '').trim();
    const lead = leadingPrefixes(rawTitle);
    const modMs = tsToMs(s?.lastModifiedTime);
    const override = resolveReadOverride(optimisticReadAt, cid);
    const viewMs = Math.max(tsToMs(s?.annotations?.lastUserViewTime), override.tsMs);
    const activeRootIds = collectActiveRootIds(summaries);
    const isRunning = isConversationRunningOrWaiting(s, cid, activeRootIds);
    const isCurrent = Boolean(cid && cid === currentConversationId());
    const projectId = normalizeProjectId(s);
    const projEntry = (st.sidebarProjects?.projects || []).find(p => p?.id === projectId);
    const projectName = projEntry?.name || '';
    const displayProject = (!projectName || projectId === STANDALONE_PROJECT_ID) ? '' : projectName;
    const projectKey = displayProject || (projectId || '');
    const projectLabel = displayProject || (projectId === STANDALONE_PROJECT_ID ? '未分组会话' : projectId);
    const ignoredSet = new Set(
      (Array.isArray(state.sidebarInbox?.ignoredProjects) ? state.sidebarInbox.ignoredProjects : [])
        .map(x => canonicalizeProjectKey(x).toLowerCase())
        .filter(Boolean),
    );
    const isProjectIgnored = Boolean(
      (projectId && ignoredSet.has(projectId.toLowerCase())) ||
      (projectName && ignoredSet.has(canonicalizeProjectKey(projectName).toLowerCase())),
    );
    const isMutedProject = isProjectMuted(projectId, projectName, state.projectUnread);
    const markedUnread = Boolean(s?.annotations?.markedAsUnread) && !override.clearManual;
    const isUnread = Boolean(
      state.sidebarInbox?.includeUnread !== false &&
      !s?.killed &&
      !isRunning &&
      (markedUnread || (!isCurrent && modMs > 0 && modMs > viewMs)),
    );
    return {
      rawTitle,
      attention: lead.attention,
      isPinned: Boolean(s?.annotations?.pinned),
      isCloud: Boolean(s?.cloud),
      isCurrent,
      isRunning,
      isUnread,
      modMs,
      projectId,
      projectName: displayProject,
      projectKey,
      projectLabel,
      isProjectIgnored,
      isMutedProject,
    };
  }

  function createMenuPopupEl(minWidthClass = 'min-w-[180px]') {
    const menu = document.createElement('div');
    menu.className = `${MENU_CLASS} agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring ${minWidthClass} p-1 flex flex-col gap-px scrollbar-none animate-slideIn`;
    menu.setAttribute('role', 'menu');
    menu.setAttribute('data-starting-style', '');
    isolateDialogOverlay(menu);
    return menu;
  }

  function positionMenu(menu, anchorOrPoint, ownerRow = null) {
    const mountHost = getPopupMountHost(ownerRow || anchorOrPoint);
    mountHost.appendChild(menu);
    const mw = menu.offsetWidth || 180;
    const mh = menu.offsetHeight || 160;
    let left;
    let top;
    const isElAnchor = Boolean(anchorOrPoint && typeof anchorOrPoint.getBoundingClientRect === 'function');
    if (isElAnchor) {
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
        ? y + 4
        : Math.max(6, y - mh - 4);
    }
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    activeMenu = menu;
    activeMenuAnchor = isElAnchor ? anchorOrPoint : null;
    if (ownerRow && ownerRow.isConnected) {
      activeMenuRow = ownerRow;
      ownerRow.setAttribute('data-menu-open', '1');
    }
    startNativeMenuGuard();
    requestAnimationFrame(() => {
      if (activeMenu === menu) menu.removeAttribute('data-starting-style');
    });
  }

  function createMenuItem({ label, iconName = '', dotColor = '', accelerator = '', checked = false, danger = false, keepOpen = false, onClick }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const hasLeadingIcon = Boolean(iconName);
    btn.className = `${MENU_CLASS}-item agy-overlay-item group w-full ${hasLeadingIcon ? 'pl-1.5' : 'pl-2'} pr-2 py-1 text-left text-compact cursor-pointer outline-none no-focus-ring transition-colors select-none flex items-center gap-1.5 rounded-md ${
      danger
        ? 'text-destructive hover:bg-destructive/10 hover:text-destructive'
        : 'text-secondary-foreground hover:bg-secondary hover:text-foreground'
    }`;
    if (danger) btn.setAttribute('data-danger', '1');
    if (iconName) {
      const ico = document.createElement('span');
      ico.className = 'shrink-0 flex items-center text-secondary-foreground';
      ico.innerHTML = nativeIconSvg(iconName, 16);
      btn.appendChild(ico);
    } else if (dotColor) {
      const dot = document.createElement('span');
      dot.className = `${MENU_CLASS}-dot`;
      dot.style.background = dotColor;
      btn.appendChild(dot);
    }
    const text = document.createElement('span');
    text.className = 'truncate';
    text.textContent = label;
    btn.appendChild(text);
    if (accelerator || checked) {
      const trail = document.createElement('span');
      trail.className = 'ml-auto flex shrink-0 items-center gap-2 pl-4';
      if (accelerator) {
        const acc = document.createElement('span');
        acc.className = 'text-sm text-muted-foreground';
        acc.textContent = accelerator;
        trail.appendChild(acc);
      }
      if (checked) {
        const chk = document.createElement('span');
        chk.className = 'shrink-0 flex items-center';
        chk.innerHTML = nativeIconSvg('check', 14);
        trail.appendChild(chk);
      }
      btn.appendChild(trail);
    }
    btn.addEventListener('pointerenter', () => {
      if (activeSubmenu && !activeSubmenu.contains(btn)) closeSubmenu();
    });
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

  function createSubmenuItem({ label, iconName = '', subItems = [] }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `${MENU_CLASS}-item agy-overlay-item group w-full pl-1.5 pr-2 py-1 text-left text-compact cursor-pointer outline-none no-focus-ring transition-colors select-none flex items-center justify-between gap-1.5 rounded-md text-secondary-foreground hover:bg-secondary hover:text-foreground`;
    btn.setAttribute('aria-haspopup', 'menu');

    const left = document.createElement('span');
    left.className = 'flex items-center gap-1.5 min-w-0';
    if (iconName) {
      const ico = document.createElement('span');
      ico.className = 'shrink-0 flex items-center text-secondary-foreground';
      ico.innerHTML = nativeIconSvg(iconName, 16);
      left.appendChild(ico);
    }
    const text = document.createElement('span');
    text.className = 'truncate';
    text.textContent = label;
    left.appendChild(text);
    btn.appendChild(left);

    const chev = document.createElement('span');
    chev.className = 'shrink-0 flex items-center text-muted-foreground ml-auto pl-2';
    chev.innerHTML = nativeIconSvg('chevron_right', 14);
    btn.appendChild(chev);

    const openSub = () => {
      if (!activeMenu || !subItems.length) return;
      closeSubmenu();
      btn.setAttribute('data-sub-open', '1');
      const sub = createMenuPopupEl('min-w-[160px]');
      sub.setAttribute('data-side', 'right');
      for (const spec of subItems) {
        if (spec.type === 'separator') addMenuSep(sub);
        else sub.appendChild(createMenuItem(spec));
      }
      (activeMenu.parentElement || document.body).appendChild(sub);
      const pr = btn.getBoundingClientRect();
      const sw = sub.offsetWidth || 160;
      const sh = sub.offsetHeight || 80;
      const rightLeft = pr.right + 4;
      const leftPos = rightLeft + sw + 6 <= window.innerWidth
        ? rightLeft
        : Math.max(6, pr.left - sw - 4);
      const topPos = Math.min(Math.max(6, pr.top - 4), Math.max(6, window.innerHeight - sh - 6));
      sub.style.left = `${leftPos}px`;
      sub.style.top = `${topPos}px`;
      activeSubmenu = sub;
      requestAnimationFrame(() => {
        if (activeSubmenu === sub) sub.removeAttribute('data-starting-style');
      });
    };

    btn.addEventListener('pointerenter', openSub);
    btn.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
    });
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      openSub();
    });
    return btn;
  }

  function addMenuSep(menu) {
    const sep = document.createElement('div');
    sep.className = 'h-px bg-border my-1 -mx-1';
    menu.appendChild(sep);
  }

  /**
   * 1:1 native Antigravity sidebar conversation menu (right-click row or ⋮ button).
   * Strictly mirrors native items with zero extra plugin entries.
   */
  function openConversationMenu(anchorOrPoint, cid, meta, ownerRow = null) {
    dismissNativeMenus();
    closeMenu();
    closeRenamePop();
    hideTooltip(false);
    ensureStyle();

    const inDialog = Boolean((ownerRow || anchorOrPoint)?.closest?.('[role="dialog"]'));
    const dismissParentDialog = () => {
      if (!inDialog) return;
      setTimeout(() => {
        try {
          document.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Escape',
            code: 'Escape',
            keyCode: 27,
            which: 27,
            bubbles: true,
            cancelable: true,
          }));
        } catch {}
      }, 0);
    };

    const menu = createMenuPopupEl('min-w-[180px]');
    const cleanTitle = leadingPrefixes(meta.rawTitle).cleanBody
      || leadingPrefixes(meta.rawTitle).restWithoutAttention
      || String(meta.rawTitle || '').trim();

    menu.appendChild(createMenuItem({
      label: '重命名',
      iconName: 'edit',
      onClick: () => { openRenamePopover(anchorOrPoint, cid, meta.rawTitle, ownerRow); },
    }));
    menu.appendChild(createMenuItem({
      label: meta.isPinned ? '取消置顶' : '置顶',
      iconName: meta.isPinned ? 'keep_off' : 'keep',
      accelerator: meta.isCurrent ? 'Alt+Shift+P' : '',
      onClick: () => { void toggleConversationPinned(cid, !meta.isPinned); },
    }));
    menu.appendChild(createMenuItem({
      label: meta.isUnread ? '标为已读' : '标为未读',
      iconName: meta.isUnread ? 'mark_chat_read' : 'mark_chat_unread',
      onClick: () => {
        if (meta.isUnread) void markConversationsRead({ cid, modMs: meta.modMs || 0 });
        else void markConversationUnread(cid);
      },
    }));

    addMenuSep(menu);

    // 复制 > (1:1 native ped submenu)
    const copySub = [];
    if (cleanTitle) {
      copySub.push({ label: '会话名称', onClick: () => { copyTextToClipboard(cleanTitle); } });
    }
    copySub.push({ label: '会话 ID', onClick: () => { copyTextToClipboard(cid); } });
    if (meta.projectName) {
      copySub.push({ label: '项目名称', onClick: () => { copyTextToClipboard(meta.projectName); } });
    }
    menu.appendChild(createSubmenuItem({
      label: '复制',
      iconName: 'content_copy',
      subItems: copySub,
    }));

    // 分支会话
    menu.appendChild(createMenuItem({
      label: '分支会话',
      iconName: 'fork_left',
      onClick: () => {
        dismissParentDialog();
        void forkConversationAction(cid, meta.projectId || '');
      },
    }));

    // 拆分视图 > (1:1 native oed submenu)
    const splitInfo = getSplitPaneInfo(cid);
    const splitSub = splitInfo.paneId
      ? [
          { label: '向右拆分', onClick: () => { dispatchSplitPane(splitInfo.paneId, '_new', 'horizontal'); dismissParentDialog(); } },
          { label: '向下拆分', onClick: () => { dispatchSplitPane(splitInfo.paneId, '_new', 'vertical'); dismissParentDialog(); } },
          ...(splitInfo.paneCount > 1 ? [{ label: '移出拆分视图', onClick: () => { dispatchClosePane(splitInfo.paneId); dismissParentDialog(); } }] : []),
        ]
      : [
          { label: '向右拆分', onClick: () => { dispatchSplitPane(splitInfo.focusedPaneId, cid, 'horizontal'); dismissParentDialog(); } },
          { label: '向下拆分', onClick: () => { dispatchSplitPane(splitInfo.focusedPaneId, cid, 'vertical'); dismissParentDialog(); } },
        ];
    menu.appendChild(createSubmenuItem({
      label: '拆分视图',
      iconName: 'splitscreen_vertical_add',
      subItems: splitSub,
    }));

    addMenuSep(menu);

    if (meta.isRunning) {
      menu.appendChild(createMenuItem({
        label: '停止',
        iconName: 'stop_circle',
        onClick: () => { void stopConversation(cid); },
      }));
    }
    menu.appendChild(createMenuItem({
      label: '归档',
      iconName: 'archive',
      accelerator: meta.isCurrent ? 'Ctrl+Alt+A' : '',
      onClick: () => { void archiveConversation(cid); },
    }));

    let deleteArmed = false;
    menu.appendChild(createMenuItem({
      label: '删除',
      iconName: 'delete',
      keepOpen: true,
      onClick: (btn, labelEl) => {
        if (!deleteArmed) {
          deleteArmed = true;
          btn.setAttribute('data-armed', '1');
          labelEl.textContent = '确认删除？';
          return;
        }
        closeMenu();
        void deleteConversationAction(cid);
      },
    }));

    positionMenu(menu, anchorOrPoint, ownerRow);
  }

  /**
   * Plugin attention-pill right-click menu (only opened from .fy1-rt-att status pills).
   */
  function openStateMenu(anchorOrPoint, cid, currentText, currentState, extra = {}) {
    dismissNativeMenus();
    closeMenu();
    closeRenamePop();
    hideTooltip(false);
    ensureStyle();

    const menu = createMenuPopupEl('min-w-[160px]');

    const choices = [
      { id: 'done', label: '已完成', dot: '#22C55E' },
      { id: 'awaiting_confirmation', label: '待确认', dot: '#F97316' },
      { id: 'incomplete', label: '未完成', dot: '#EF4444' },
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
        iconName: 'mark_chat_read',
        onClick: () => { void markConversationsRead({ cid, modMs: extra.modMs || 0 }); },
      }));
    }

    if (extra.projectKey) {
      addMenuSep(menu);
      const disp = extra.projectLabel || extra.projectKey;
      menu.appendChild(createMenuItem({
        label: extra.isProjectIgnored ? `恢复「${disp}」未读` : `忽略「${disp}」未读`,
        iconName: extra.isProjectIgnored ? 'visibility' : 'visibility_off',
        onClick: () => { toggleIgnoredUnreadProject(extra.projectKey, !extra.isProjectIgnored); },
      }));
    }

    positionMenu(menu, anchorOrPoint, extra.ownerRow || null);
  }

  function openIgnoredProjectsMenu(anchorEl) {
    dismissNativeMenus();
    closeMenu();
    closeRenamePop();
    hideTooltip(false);
    ensureStyle();
    const list = Array.isArray(state.sidebarInbox?.ignoredProjects) ? state.sidebarInbox.ignoredProjects : [];
    if (!list.length) return;
    const menu = createMenuPopupEl('min-w-[180px]');
    for (const proj of list) {
      menu.appendChild(createMenuItem({
        label: `恢复「${proj}」`,
        iconName: 'visibility',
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

  function resolveRealTarget(e) {
    const tgt = e.target;
    if (
      tgt &&
      tgt !== document.body &&
      tgt !== document.documentElement &&
      !tgt.hasAttribute?.('data-base-ui-inert')
    ) {
      return tgt;
    }
    if (typeof document.elementsFromPoint === 'function' && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) {
      const stack = document.elementsFromPoint(e.clientX, e.clientY);
      for (const el of stack) {
        if (el && !el.hasAttribute?.('data-base-ui-inert') && el !== document.body && el !== document.documentElement) {
          return el;
        }
      }
    }
    return tgt;
  }

  function onWindowPointerCapture(e) {
    if (e.type === 'pointerdown') {
      hideTooltip(false);
      pendingBackdropMoreBtn = null;
      const inMenu = Boolean(activeMenu?.contains?.(e.target) || activeSubmenu?.contains?.(e.target));
      if (activeMenu && !inMenu) {
        if (activeMenuAnchor && activeMenuAnchor.contains(e.target)) {
          suppressAnchorClick = activeMenuAnchor;
        }
        closeMenu();
      }
      if (activeRenamePop && !activeRenamePop.contains(e.target)) closeRenamePop();
      if (e.button === 0 && e.target?.hasAttribute?.('data-base-ui-inert')) {
        const under = resolveRealTarget(e);
        const underMore = under?.closest?.('.fy1-rt-row-btn[data-fy1-act="more"]');
        if (underMore) pendingBackdropMoreBtn = underMore;
        return;
      }
    } else if (e.type === 'mouseup') {
      if (suppressAnchorClick && !suppressAnchorClick.contains(e.target)) {
        suppressAnchorClick = null;
      }
      if (e.button === 0 && pendingBackdropMoreBtn) {
        const btn = pendingBackdropMoreBtn;
        pendingBackdropMoreBtn = null;
        const under = resolveRealTarget(e);
        if (btn.isConnected && (under?.closest?.('.fy1-rt-row-btn[data-fy1-act="more"]') === btn)) {
          const cid = btn.getAttribute('data-fy1-cid') || '';
          setTimeout(() => {
            if (disposed || !btn.isConnected || !cid) return;
            const meta = buildConversationMenuMeta(cid, '');
            if (!meta.rawTitle) return;
            const ownerRow = btn.closest('[data-testid="fy1-retitle-pending-item"]');
            openConversationMenu(btn, cid, meta, ownerRow);
          }, 0);
        }
      }
    }
    const attTarget = e.target?.closest?.(`.${ATT_CLASS}:not([data-fy1-readonly="1"])`);
    if (
      attTarget ||
      e.target?.closest?.('.fy1-rt-row-btn') ||
      e.target?.closest?.(`.${PROJ_BTN_CLASS}`) ||
      e.target?.closest?.(`.${PROJ_MUTED_BADGE_CLASS}`)
    ) {
      if (e.type === 'pointerdown') dismissNativeMenus();
      swallowEvent(e);
    }
  }

  function handleProjectControlActivation(el) {
    if (!el) return;
    hideTooltip(false);
    closeMenu();
    suppressAnchorClick = null;
    const pid = el.getAttribute('data-fy1-proj-id') || '';
    const pname = el.getAttribute('data-fy1-proj-name') || '';
    const act = el.getAttribute('data-fy1-proj-act') || '';
    if (!pid || !act) return;
    if (act === 'read') {
      void markProjectRead(pid);
    } else if (act === 'mute') {
      toggleProjectUnreadMute(pid, pname, true);
    } else if (act === 'unmute') {
      toggleProjectUnreadMute(pid, pname, false);
    }
  }

  function onWindowClickCapture(e) {
    const projCtrl = e.target?.closest?.(`.${PROJ_BTN_CLASS},.${PROJ_MUTED_BADGE_CLASS}`);
    if (projCtrl) {
      swallowEvent(e);
      handleProjectControlActivation(projCtrl);
      return;
    }

    const rowBtn = e.target?.closest?.('.fy1-rt-row-btn');
    if (rowBtn) {
      swallowEvent(e);
      hideTooltip(false);
      const cid = rowBtn.getAttribute('data-fy1-cid') || '';
      const act = rowBtn.getAttribute('data-fy1-act') || '';
      if (!cid || !act) return;
      if (act === 'more') {
        if (suppressAnchorClick === rowBtn) {
          suppressAnchorClick = null;
          return;
        }
        suppressAnchorClick = null;
        const meta = buildConversationMenuMeta(cid, '');
        if (!meta.rawTitle) return;
        const ownerRow = rowBtn.closest('[data-testid="fy1-retitle-pending-item"],[role="option"][data-item-id]');
        openConversationMenu(rowBtn, cid, meta, ownerRow);
        return;
      }
      suppressAnchorClick = null;
      const meta = buildConversationMenuMeta(cid, '');
      if (act === 'archive') {
        closeMenu();
        void archiveConversation(cid);
      } else if (act === 'pin') {
        closeMenu();
        void toggleConversationPinned(cid, !meta.isPinned);
      }
      return;
    }

    const pill = e.target?.closest?.(`.${ATT_CLASS}:not([data-fy1-readonly="1"])`);
    if (!pill) return;
    swallowEvent(e);
    suppressAnchorClick = null;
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
    const inOwnMenu = Boolean(activeMenu?.contains?.(e.target) || activeSubmenu?.contains?.(e.target));
    if (activeMenu && !inOwnMenu) closeMenu();
    if (activeRenamePop && !activeRenamePop.contains(e.target)) closeRenamePop();

    const realTarget = resolveRealTarget(e);
    const pill = realTarget?.closest?.(`.${ATT_CLASS}:not([data-fy1-readonly="1"])`);
    if (pill) {
      // Runs on window capture phase BEFORE React #root's onContextMenuCapture on native sidebar rows!
      swallowEvent(e);
      const cid = pill.getAttribute('data-fy1-cid') || '';
      if (!cid) return;
      const meta = buildConversationMenuMeta(cid, fallbackTitleForPill(pill));
      if (!meta.rawTitle) return;
      openStateMenu({ x: e.clientX, y: e.clientY }, cid, meta.rawTitle, meta.attention, {
        isUnread: meta.isUnread,
        modMs: meta.modMs,
        projectKey: meta.projectKey,
        projectLabel: meta.projectLabel,
        isProjectIgnored: meta.isProjectIgnored,
      });
      return;
    }

    const customRow = realTarget?.closest?.('[data-testid="fy1-retitle-pending-item"],[data-testid="agy-sidebar-running-item"]');
    if (customRow) {
      const cid = customRow.getAttribute('data-conversation-id') || '';
      if (!cid || cid === '__preview__') return;
      swallowEvent(e);
      const titleEl = customRow.querySelector('.fy1-rt-inbox-title, .pt-run-title');
      const meta = buildConversationMenuMeta(cid, (titleEl?.textContent || '').trim());
      if (!meta.rawTitle) return;
      const moreBtn = customRow.querySelector('[data-fy1-act="more"]');
      let anchor = moreBtn;
      if (!anchor) {
        const rr = customRow.getBoundingClientRect();
        anchor = { x: Math.max(8, rr.right - 28), y: Math.max(8, rr.bottom - 4) };
      }
      openConversationMenu(anchor, cid, meta, customRow);
      return;
    }

    const paletteRow = realTarget?.closest?.('[role="dialog"] [role="option"][data-item-id]');
    if (paletteRow && paletteRow.querySelector('svg[data-testid="palette-conversation-icon"]')) {
      const cid = paletteRow.getAttribute('data-item-id') || '';
      if (!cid) return;
      swallowEvent(e);
      const titleEl = paletteRow.querySelector('.flex.flex-row.gap-2.items-center span.min-w-0.truncate');
      const meta = buildConversationMenuMeta(cid, (titleEl?.textContent || '').trim());
      if (!meta.rawTitle) return;
      const moreBtn = paletteRow.querySelector('[data-fy1-act="more"]');
      let anchor = moreBtn;
      if (!anchor) {
        const rr = paletteRow.getBoundingClientRect();
        anchor = { x: Math.max(8, rr.right - 28), y: Math.max(8, rr.bottom - 4) };
      }
      openConversationMenu(anchor, cid, meta, paletteRow);
    }
  }

  function onGlobalPointerOver(e) {
    if (hasAnyOpenMenu() || activeRenamePop) {
      if (activeTooltipEl || tooltipTimer) hideTooltip(false);
      return;
    }
    const tgt = e.target;
    const tipCtrl = tgt?.closest?.('[data-fy1-tip]');
    if (tipCtrl) {
      scheduleBtnTooltip(tipCtrl);
      return;
    }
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

  function onGlobalFocusIn(e) {
    if (hasAnyOpenMenu() || activeRenamePop) return;
    const tipCtrl = e.target?.closest?.('[data-fy1-tip]');
    if (tipCtrl && tipCtrl.matches?.(':focus-visible')) {
      scheduleBtnTooltip(tipCtrl);
    }
  }

  function onGlobalFocusOut(e) {
    if (tooltipKind === 'btn' && tooltipTargetEl && (e.target === tooltipTargetEl || tooltipTargetEl.contains?.(e.target))) {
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
    if (e.key === 'Enter' || e.key === ' ') {
      const projCtrl = e.target?.closest?.(`.${PROJ_MUTED_BADGE_CLASS},.${PROJ_BTN_CLASS}`);
      if (projCtrl) {
        swallowEvent(e);
        handleProjectControlActivation(projCtrl);
        return;
      }
    }
    if (e.key === 'Escape' && !dismissingNativeMenu) {
      if (activeMenu || activeRenamePop) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closeMenu();
        closeRenamePop();
        hideTooltip(false);
        return;
      }
      hideTooltip(false);
    } else if (
      smoothScrollAnim &&
      (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'PageUp' || e.key === 'PageDown' || e.key === 'Home' || e.key === 'End')
    ) {
      cancelSmoothScroll();
    }
  }

  function onGlobalScroll(e) {
    if (
      e?.target &&
      (activeMenu?.contains?.(e.target) || activeSubmenu?.contains?.(e.target) || activeRenamePop?.contains?.(e.target))
    ) {
      return;
    }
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

  function cancelSmoothScroll() {
    if (smoothScrollAnim?.raf) {
      cancelAnimationFrame(smoothScrollAnim.raf);
    }
    smoothScrollAnim = null;
  }

  function animateCombinedScrollBy(outer, dy) {
    if (!outer || !dy) return;
    const m = getUnifiedScrollMetrics(outer);
    if (m.totalMax <= 1) return;

    if (smoothScrollAnim && smoothScrollAnim.outer === outer) {
      const nextTarget = Math.max(0, Math.min(m.totalMax, smoothScrollAnim.target + dy));
      smoothScrollAnim.target = nextTarget;
      smoothScrollAnim.pos = Math.max(0, Math.min(m.totalMax, smoothScrollAnim.pos));
      scheduleUnifiedScrollbarSync(true);
      return;
    }

    const startPos = m.combinedTop;
    const nextTarget = Math.max(0, Math.min(m.totalMax, startPos + dy));
    if (Math.abs(nextTarget - startPos) < 0.5) {
      cancelSmoothScroll();
      return;
    }

    // Closed-form critically-damped spring (omega=30 rad/s, ~210ms settle, C1 velocity-continuous
    // across multi-notch spins, direction reversals, and outer<->inner boundary crossings, zero overshoot).
    const omega = 30;
    const anim = {
      outer,
      pos: startPos,
      vel: 0,
      target: nextTarget,
      lastWrittenPos: startPos,
      lastTs: 0,
      raf: 0,
    };
    smoothScrollAnim = anim;

    const step = ts => {
      if (disposed || smoothScrollAnim !== anim || !outer.isConnected) {
        if (smoothScrollAnim === anim) smoothScrollAnim = null;
        return;
      }
      const cur = getUnifiedScrollMetrics(outer);
      if (cur.totalMax <= 1) {
        smoothScrollAnim = null;
        return;
      }
      if (Math.abs(cur.combinedTop - anim.lastWrittenPos) > 32) {
        // Programmatic scroll (e.g. scrollToIndex) moved the container externally; yield cleanly.
        smoothScrollAnim = null;
        return;
      }
      anim.target = Math.max(0, Math.min(cur.totalMax, anim.target));
      const dtSec = anim.lastTs === 0
        ? (1 / 60)
        : Math.min(0.05, Math.max(0.001, (ts - anim.lastTs) / 1000));
      anim.lastTs = ts;

      const x = anim.pos - anim.target;
      const exp = Math.exp(-omega * dtSec);
      const nextX = (x + (anim.vel + omega * x) * dtSec) * exp;
      const nextVel = (anim.vel - (anim.vel + omega * x) * omega * dtSec) * exp;
      anim.pos = Math.max(0, Math.min(cur.totalMax, anim.target + nextX));
      anim.vel = nextVel;

      if (Math.abs(anim.pos - anim.target) < 0.4 && Math.abs(anim.vel) < 12) {
        setCombinedScrollTop(outer, anim.target);
        anim.lastWrittenPos = anim.target;
        scheduleUnifiedScrollbarSync(true);
        smoothScrollAnim = null;
        return;
      }

      setCombinedScrollTop(outer, anim.pos);
      anim.lastWrittenPos = anim.pos;
      scheduleUnifiedScrollbarSync(true);
      anim.raf = requestAnimationFrame(step);
    };
    anim.raf = requestAnimationFrame(step);
  }

  function syncScrollbarNoneClasses(outer) {
    if (!outer) return;
    if (!outer.classList.contains('scrollbar-none')) outer.classList.add('scrollbar-none');
    const inner = getUnifiedInner(outer);
    if (inner && !inner.classList.contains('scrollbar-none')) inner.classList.add('scrollbar-none');
  }

  function scheduleUnifiedScrollbarHide(delayMs = SB_HIDE_DELAY_MS) {
    clearTimeout(unifiedSbHideTimer);
    unifiedSbHideTimer = setTimeout(() => {
      unifiedSbHideTimer = null;
      if (!disposed) updateUnifiedScrollbar(false);
    }, delayMs);
  }

  function updateUnifiedScrollbar(markActivity = false) {
    if (disposed || !hasDom() || !unifiedScrollEl || !unifiedSbTrack || !unifiedSbThumb) return;
    if (markActivity) {
      unifiedSbShowUntil = Date.now() + SB_HIDE_DELAY_MS;
      scheduleUnifiedScrollbarHide(SB_HIDE_DELAY_MS + 20);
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
      unifiedSbShowUntil = Date.now() + SB_HIDE_DELAY_MS;
      scheduleUnifiedScrollbarHide(SB_HIDE_DELAY_MS + 20);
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
    cancelSmoothScroll();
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

  function isTrackpadWheelEvent(e, dy) {
    if (e.deltaMode !== 0) return false;
    const absY = Math.abs(dy);
    const now = performance.now();
    const isSmallOrFractional = !Number.isInteger(e.deltaY) || absY < 40 || Math.abs(e.deltaX || 0) > 0;
    const isRecentTrackpadStream = now - lastTrackpadWheelAt < 140 && absY < 96 && absY % 100 !== 0 && absY % 120 !== 0;
    if (isSmallOrFractional || isRecentTrackpadStream) {
      lastTrackpadWheelAt = now;
      return true;
    }
    return false;
  }

  function hasNestedScrollableBetween(target, outer, inner) {
    let el = target?.nodeType === 1 ? target : target?.parentElement;
    while (el && el !== outer) {
      if (el !== inner && el.scrollHeight > el.clientHeight + 1) {
        const oy = getComputedStyle(el).overflowY;
        if (oy === 'auto' || oy === 'scroll') return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  function applyCrossBoundaryWheel(outer, dy, isDiscrete) {
    if (isDiscrete) {
      animateCombinedScrollBy(outer, dy);
    } else {
      cancelSmoothScroll();
      const m = getUnifiedScrollMetrics(outer);
      setCombinedScrollTop(outer, m.combinedTop + dy);
      scheduleUnifiedScrollbarSync(true);
    }
  }

  function onUnifiedSbTrackWheel(e) {
    const outer = unifiedScrollEl;
    if (!outer || outer.getAttribute(UNIFIED_SCROLL_ATTR) !== '1') return;
    if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
    const m = getUnifiedScrollMetrics(outer);
    if (m.totalMax <= 1) return;
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 32;
    else if (e.deltaMode === 2) dy *= m.viewportH;
    if (!dy) return;
    e.preventDefault();
    applyCrossBoundaryWheel(outer, dy, !isTrackpadWheelEvent(e, dy));
  }

  function onUnifiedScrollWheel(e) {
    const outer = unifiedScrollEl;
    if (!outer || outer.getAttribute(UNIFIED_SCROLL_ATTR) !== '1') return;
    if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;

    const m = getUnifiedScrollMetrics(outer);
    if (m.totalMax <= 1) return;
    // When 待处理 has no overflow above inner, inner is the sole scroller; let Chromium handle it natively.
    if (m.outerMax <= 0.5) {
      cancelSmoothScroll();
      scheduleUnifiedScrollbarSync(true);
      return;
    }
    if (hasNestedScrollableBetween(e.target, outer, m.inner)) return;

    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 32;
    else if (e.deltaMode === 2) dy *= m.viewportH;
    if (!dy) return;

    // Route ALL vertical wheel input along the single unified combinedTop axis so scrolling up from
    // 置顶会话 -> 待处理 (or down from 待处理 -> 置顶会话) transitions seamlessly in one single gesture
    // without hitting Chromium's scroll-latching wall at inner.scrollTop === 0 or outer.scrollTop === outerMax.
    e.preventDefault();
    applyCrossBoundaryWheel(outer, dy, !isTrackpadWheelEvent(e, dy));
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
    track.addEventListener('wheel', onUnifiedSbTrackWheel, { passive: false });

    document.body.appendChild(track);
    unifiedSbTrack = track;
    unifiedSbThumb = thumb;
  }

  function detachUnifiedScroll() {
    cancelSmoothScroll();
    lastTrackpadWheelAt = 0;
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
        const inner = getUnifiedInner(unifiedScrollEl);
        inner?.classList?.remove?.('scrollbar-none');
        unifiedScrollEl.classList?.remove?.('scrollbar-none');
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
      syncScrollbarNoneClasses(scrollArea);
      if (!unifiedSbTrack) mountUnifiedScrollbar();
      return;
    }
    detachUnifiedScroll();
    unifiedScrollEl = scrollArea;
    scrollArea.setAttribute(UNIFIED_SCROLL_ATTR, '1');
    syncScrollbarNoneClasses(scrollArea);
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
    projectUnreadConfig = state.projectUnread,
    attentionEnabled = state.attentionEnabled,
    readOverrides = optimisticReadAt,
    retainedUnreadId = '',
  } = {}) {
    const cfg = inboxConfig || {};
    const puCfg = projectUnreadConfig || {};
    const includeUnread = cfg.includeUnread !== false;
    const sortMode = cfg.sortMode || 'recent';
    const respectManualUnread = puCfg.respectManualUnread !== false;
    const ignoredSet = new Set(
      (Array.isArray(cfg.ignoredProjects) ? cfg.ignoredProjects : [])
        .map(x => canonicalizeProjectKey(x).toLowerCase())
        .filter(Boolean),
    );
    const mutedSet = buildNormalizedMuteSet(puCfg);
    const projectNameById = {};
    for (const p of Array.isArray(projects) ? projects : []) {
      if (p?.id) projectNameById[String(p.id)] = String(p.name || '');
    }
    const activeRootIds = collectActiveRootIds(summaries);

    const items = [];
    for (const [cid, s] of Object.entries(summaries || {})) {
      if (!cid || !s) continue;
      if (!isTopLevelVisibleSummary(s)) continue;
      if (s.annotations?.archived || s.killed) continue;

      const rawTitle = String(s.annotations?.title || s.summary || '').trim();
      if (!rawTitle) continue;

      const lead = leadingPrefixes(rawTitle);
      const isPendingAttention = attentionEnabled !== false &&
        (lead.attention === 'awaiting_confirmation' || lead.attention === 'incomplete');

      const projectId = normalizeProjectId(s);
      const projectName = projectNameById[projectId] || '';
      const displayProject = (!projectName || projectId === STANDALONE_PROJECT_ID) ? '' : projectName;
      const projectKey = displayProject || (projectId && projectId !== STANDALONE_PROJECT_ID ? projectId : '');

      const isRunning = isConversationRunningOrWaiting(s, cid, activeRootIds);
      const isCurrent = Boolean(activeId && cid === activeId);
      const modMs = tsToMs(s.lastModifiedTime);
      const override = resolveReadOverride(readOverrides, cid);
      const viewMs = Math.max(tsToMs(s.annotations?.lastUserViewTime), override.tsMs);
      const canonPidLower = canonicalizeProjectKey(projectId).toLowerCase();
      const canonNameLower = canonicalizeProjectKey(projectName).toLowerCase();
      const isIgnoredProject = Boolean(
        (canonPidLower && ignoredSet.has(canonPidLower)) ||
        (canonNameLower && ignoredSet.has(canonNameLower)),
      );
      const isMutedProject = Boolean(
        (canonPidLower && mutedSet.has(canonPidLower)) ||
        (canonNameLower && mutedSet.has(canonNameLower)),
      );
      const markedUnread = Boolean(s.annotations?.markedAsUnread) && !override.clearManual;
      const suppressedByMute = Boolean(isMutedProject && !(respectManualUnread && markedUnread));
      const suppressedUnread = isIgnoredProject || suppressedByMute;
      const isUnread = Boolean(
        includeUnread &&
        !isRunning &&
        !suppressedUnread &&
        (markedUnread || (!isCurrent && modMs > 0 && modMs > viewMs)),
      );
      const isRetainedUnread = Boolean(
        includeUnread &&
        !isPendingAttention &&
        !isUnread &&
        !suppressedUnread &&
        retainedUnreadId &&
        cid === retainedUnreadId &&
        isCurrent,
      );

      if (!isPendingAttention && !isUnread && !isRetainedUnread) continue;

      const kind = isPendingAttention ? lead.attention : 'unread';
      items.push({
        cid,
        kind,
        attention: lead.attention,
        isPendingAttention,
        isUnread,
        isRetainedUnread,
        isPinned: Boolean(s.annotations?.pinned),
        isCloud: Boolean(s.cloud),
        isRunning,
        isCurrent,
        rawTitle,
        lead,
        modMs,
        projectId,
        projectName: displayProject,
        projectKey: projectKey || (projectId === STANDALONE_PROJECT_ID ? STANDALONE_PROJECT_ID : ''),
        projectLabel: displayProject || (projectId === STANDALONE_PROJECT_ID ? '未分组会话' : projectId),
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
    let retainedUnreadCount = 0;
    for (const it of items) {
      if (it.kind === 'awaiting_confirmation') confirm++;
      else if (it.kind === 'incomplete') incomplete++;
      else if (it.isRetainedUnread) retainedUnreadCount++;
      else unread++;
    }

    return {
      items,
      counts: {
        all: confirm + incomplete + unread,
        awaiting_confirmation: confirm,
        incomplete,
        unread,
      },
      retainedUnreadCount,
    };
  }

  function removeInboxHost() {
    if (!hasDom()) return;
    for (const el of document.querySelectorAll(`[${INBOX_HOST_ATTR}]`)) {
      el.remove();
    }
    detachUnifiedScroll();
    clearRetainedUnread();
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
    if (retainedUnreadCid) {
      if (activeId === retainedUnreadCid) {
        retainedUnreadEntered = true;
      } else if (retainedUnreadEntered || Date.now() > retainedUnreadPendingUntil) {
        clearRetainedUnread();
      }
    }

    const { items, counts, retainedUnreadCount } = computeInboxData({
      summaries: st.trajectorySummaries.summaries,
      projects: st.sidebarProjects?.projects || [],
      activeId,
      inboxConfig: inboxCfg,
      projectUnreadConfig: state.projectUnread,
      attentionEnabled: state.attentionEnabled,
      readOverrides: optimisticReadAt,
      retainedUnreadId: retainedUnreadCid,
    });

    const ignoredCount = Array.isArray(inboxCfg.ignoredProjects) ? inboxCfg.ignoredProjects.length : 0;
    if (items.length === 0 && ignoredCount === 0) {
      removeInboxHost();
      return;
    }

    const hasUnreadTab = counts.unread > 0 || retainedUnreadCount > 0;
    if (inboxFilter !== 'all') {
      const activeTabHasItems = inboxFilter === 'unread' ? hasUnreadTab : counts[inboxFilter] > 0;
      if (!activeTabHasItems) inboxFilter = 'all';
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
      retainedUnreadCid,
      retainedUnreadCount,
      ignoredCount,
      (inboxCfg.ignoredProjects || []).join(','),
      (state.projectUnread?.mutedProjects || []).join(','),
      state.projectUnread?.muteMode || 'auto_read',
      state.projectUnread?.respectManualUnread === false ? '0' : '1',
      armed ? 'A' : 'N',
      counts.all,
      counts.awaiting_confirmation,
      counts.incomplete,
      counts.unread,
      filteredItems.length,
      visibleItems.map(it => `${it.cid}:${it.kind}:${it.isUnread ? 1 : 0}:${it.isRetainedUnread ? 1 : 0}:${it.isPinned ? 1 : 0}:${it.isRunning ? 1 : 0}:${it.rawTitle}:${it.projectName}:${formatRelTime(it.modMs, now)}:${state.iconMap?.[it.cid]?.iconId || ''}`).join('|'),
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

    // Header (1:1 native Antigravity B5 section-header: collapsed chevron always visible; expanded chevron fades in on hover)
    const head = document.createElement('div');
    head.className = 'group/section-header flex items-center justify-between pl-2 py-1 pr-1.5 select-none bg-sidebar';

    const h2 = document.createElement('h2');
    h2.className = 'text-sm opacity-50 font-medium select-none m-0 min-w-0 flex-1 flex items-center';

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring gap-0.5';
    toggle.setAttribute('aria-expanded', String(!inboxCollapsed));
    toggle.setAttribute('data-testid', 'fy1-retitle-pending-toggle');
    const chevCls = inboxCollapsed
      ? 'shrink-0 transition-[opacity,transform] duration-150 opacity-50'
      : 'shrink-0 transition-[opacity,transform] duration-150 rotate-90 opacity-0 group-hover/section-header:opacity-50 group-focus-within/section-header:opacity-50';
    toggle.innerHTML =
      '<span class="truncate">待处理</span>' +
      `<span class="fy1-rt-inbox-count">${counts.all}</span>` +
      nativeIconSvg('chevron_right', 14, chevCls);
    toggle.addEventListener('click', () => {
      inboxCollapsed = !inboxCollapsed;
      hideTooltip(false);
      try { globalThis.localStorage?.setItem(LS_COLLAPSED, inboxCollapsed ? '1' : '0'); } catch {}
      lastInboxSig = '';
      renderInbox();
    });
    h2.appendChild(toggle);
    head.appendChild(h2);

    const headActions = document.createElement('div');
    headActions.className = 'flex items-center justify-end gap-1 shrink-0 -my-1';

    if (ignoredCount > 0) {
      const ignBtn = document.createElement('button');
      ignBtn.type = 'button';
      ignBtn.className = 'fy1-rt-inbox-action';
      ignBtn.textContent = `已忽略 ${ignoredCount}`;
      ignBtn.title = '点击管理或恢复已忽略未读的项目';
      ignBtn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        if (suppressAnchorClick === ignBtn) {
          suppressAnchorClick = null;
          return;
        }
        suppressAnchorClick = null;
        openIgnoredProjectsMenu(ignBtn);
      });
      headActions.appendChild(ignBtn);
    }

    const unreadItems = items.filter(it => it.kind === 'unread' && it.isUnread);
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

    if (!inboxCollapsed && items.length > 0) {
      const nonZeroKinds = [
        counts.awaiting_confirmation > 0 ? 'awaiting_confirmation' : null,
        counts.incomplete > 0 ? 'incomplete' : null,
        hasUnreadTab ? 'unread' : null,
      ].filter(Boolean);

      if (nonZeroKinds.length >= 2) {
        const tabs = document.createElement('div');
        tabs.className = 'fy1-rt-inbox-tabs';
        const defs = [
          { id: 'all', label: '全部', count: counts.all },
          { id: 'awaiting_confirmation', label: '待确认', count: counts.awaiting_confirmation },
          { id: 'incomplete', label: '未完成', count: counts.incomplete },
          { id: 'unread', label: '待查看', count: counts.unread },
        ];
        for (const d of defs) {
          if (d.id !== 'all' && d.count === 0 && !(d.id === 'unread' && hasUnreadTab)) continue;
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

      const btnBaseCls = 'fy1-rt-row-btn agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 rounded-md';

      for (const item of visibleItems) {
        const hasSubtitle = Boolean(item.projectName);
        // 1:1 native Antigravity Ued sidebar row structure
        const row = document.createElement('div');
        row.setAttribute('role', 'listitem');
        row.setAttribute('data-testid', 'fy1-retitle-pending-item');
        row.setAttribute('data-conversation-id', item.cid);
        row.setAttribute('data-selected', item.isCurrent ? 'true' : 'false');
        row.className = `fy1-rt-inbox-item relative w-full select-none [-webkit-touch-callout:none] cursor-pointer rounded-lg flex flex-row justify-between agy-sidebar-row group px-2 py-1.5 ${
          hasSubtitle ? 'items-start' : 'items-center'
        } ${
          item.isCurrent ? 'bg-sidebar-secondary' : 'hover:bg-sidebar-muted hover:![--row-bg:var(--sidebar-muted)]'
        }`;

        const a = document.createElement('a');
        a.href = `/c/${encodeURIComponent(item.cid)}`;
        a.draggable = false;
        a.setAttribute('aria-label', item.rawTitle);
        if (item.isCurrent) a.setAttribute('aria-current', 'page');
        a.className = 'agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 absolute inset-0 rounded-lg no-underline focus-visible:![--tw-ring-inset:inset]';
        a.addEventListener('click', e => {
          if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.button === 0) {
            e.preventDefault();
            closeMenu();
            hideTooltip(false);
            if (item.kind === 'unread') {
              retainedUnreadCid = item.cid;
              retainedUnreadEntered = currentConversationId() === item.cid;
              retainedUnreadPendingUntil = Date.now() + 1500;
            } else {
              clearRetainedUnread();
            }
            void navigateToConversation(item.cid, item.projectId);
          }
        });
        row.appendChild(a);

        // Left column: line 1 ([optional 待确认/未完成 pill] + [16px icon] + [title]) + optional line 2 (14px folder/cloud + project)
        const leftOuter = document.createElement('div');
        leftOuter.className = 'relative flex gap-2 grow min-w-0 items-center pointer-events-none';

        const leftCol = document.createElement('div');
        leftCol.className = `flex flex-col items-start min-w-0 transition-opacity w-full ${
          item.isCurrent ? 'text-foreground' : 'text-secondary-foreground group-hover:text-foreground'
        }`;

        const top = document.createElement('div');
        top.className = 'flex items-center gap-1.5 min-w-0 w-full';

        // Only pending attention states (待确认 / 未完成) show clickable pill; pure unread uses native blue dot on right!
        if (item.isPendingAttention) {
          const meta = ATTENTION_META[item.kind];
          if (meta) {
            const pill = document.createElement('span');
            pill.setAttribute('role', 'button');
            pill.className = `${ATT_CLASS} ${meta.cls}`;
            pill.textContent = meta.label;
            pill.title = meta.tooltip;
            pill.setAttribute('data-fy1-cid', item.cid);
            pill.setAttribute('data-fy1-att', meta.id);
            top.appendChild(pill);
          }
        }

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
        titleEl.className = 'fy1-rt-inbox-title truncate text-left w-full';
        titleEl.textContent = (spec?.svg && state.mode !== 'emoji_only')
          ? (item.lead.cleanBody || item.lead.restWithoutAttention || item.rawTitle)
          : (item.lead.restWithoutAttention || item.rawTitle);
        top.appendChild(titleEl);
        leftCol.appendChild(top);

        if (hasSubtitle) {
          const metaRow = document.createElement('span');
          metaRow.className = 'fy1-rt-inbox-meta flex items-center gap-1 w-full min-w-0 text-sm text-left text-muted-foreground select-none';
          metaRow.innerHTML = nativeIconSvg(item.isCloud ? 'cloud' : 'folder', 14, 'shrink-0');
          const projSpan = document.createElement('span');
          projSpan.className = 'fy1-rt-inbox-proj truncate';
          projSpan.textContent = item.projectName;
          metaRow.appendChild(projSpan);
          leftCol.appendChild(metaRow);
        }

        leftOuter.appendChild(leftCol);
        row.appendChild(leftOuter);

        // Right column: 1:1 native agy-row-actions (absolute gradient overlay, 24x24 circular icon buttons) + agy-row-status
        const rightWrap = document.createElement('div');
        rightWrap.className = `relative flex items-center shrink-0 ml-2 pointer-events-none ${hasSubtitle ? 'h-[1lh]' : ''}`;

        const rightInner = document.createElement('div');
        rightInner.className = 'relative flex items-center min-h-[1lh]';

        const hoverActions = document.createElement('div');
        hoverActions.className = 'agy-row-actions fy1-rt-inbox-hover-actions absolute top-0 bottom-0 -right-1 pl-6 flex items-center justify-end gap-0.5 z-10 [&>*]:pointer-events-auto opacity-0 group-hover:opacity-100 group-focus-within:opacity-100';

        if (!item.isRunning) {
          const archiveBtn = document.createElement('button');
          archiveBtn.type = 'button';
          archiveBtn.className = btnBaseCls;
          archiveBtn.setAttribute('data-fy1-cid', item.cid);
          archiveBtn.setAttribute('data-fy1-act', 'archive');
          archiveBtn.setAttribute('aria-label', '归档会话');
          archiveBtn.title = '归档会话';
          archiveBtn.innerHTML = nativeIconSvg('archive', 16);
          hoverActions.appendChild(archiveBtn);
        }

        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = btnBaseCls;
        pinBtn.setAttribute('data-fy1-cid', item.cid);
        pinBtn.setAttribute('data-fy1-act', 'pin');
        pinBtn.setAttribute('aria-label', item.isPinned ? '取消置顶' : '置顶会话');
        pinBtn.title = item.isPinned ? '取消置顶' : '置顶会话';
        pinBtn.innerHTML = nativeIconSvg(item.isPinned ? 'keep_off' : 'keep', 16);
        hoverActions.appendChild(pinBtn);

        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = btnBaseCls;
        moreBtn.setAttribute('data-fy1-cid', item.cid);
        moreBtn.setAttribute('data-fy1-act', 'more');
        moreBtn.setAttribute('aria-label', '更多操作');
        moreBtn.title = '更多操作';
        moreBtn.innerHTML = nativeIconSvg('more_vert', 16);
        hoverActions.appendChild(moreBtn);

        rightInner.appendChild(hoverActions);

        // 1:1 native DGc/A1/B1 status slot: native unread blue dot OR native relative time
        const statusWrap = document.createElement('div');
        statusWrap.className = 'agy-row-status flex items-center gap-1.5 group-hover:opacity-0 group-focus-within:opacity-0';
        if (item.isUnread) {
          statusWrap.innerHTML = nativeUnreadDotHtml(16);
        } else {
          const rel = formatRelTime(item.modMs, now);
          if (rel) {
            const timeEl = document.createElement('span');
            timeEl.setAttribute('data-screenshot-volatile', 'true');
            timeEl.className = 'text-sm text-foreground opacity-60 min-w-4 shrink-0 text-right tabular-nums';
            timeEl.textContent = rel;
            statusWrap.appendChild(timeEl);
          }
        }
        rightInner.appendChild(statusWrap);
        rightWrap.appendChild(rightInner);
        row.appendChild(rightWrap);

        listEl.appendChild(row);
      }

      section.appendChild(listEl);

      if (hasMore) {
        // 1:1 native Zed show-more button
        const moreWrap = document.createElement('div');
        moreWrap.className = 'w-full group';
        const moreToggle = document.createElement('button');
        moreToggle.type = 'button';
        moreToggle.className = 'w-full select-none text-muted-foreground opacity-75 hover:opacity-100 cursor-pointer py-1.5 pl-2 rounded-lg hover:bg-muted flex items-center border-none bg-transparent text-left';
        moreToggle.setAttribute('data-testid', 'fy1-retitle-pending-showall');
        moreToggle.textContent = inboxShowAll ? '收起' : `查看全部 (${filteredItems.length})`;
        moreToggle.addEventListener('click', () => {
          inboxShowAll = !inboxShowAll;
          hideTooltip(false);
          lastInboxSig = '';
          renderInbox();
        });
        moreWrap.appendChild(moreToggle);
        section.appendChild(moreWrap);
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

  function findConversationIdByTitle(rawTitle, preferredCid = '') {
    const clean = String(rawTitle || '').trim();
    if (!clean) return preferredCid || '';
    const summaries = getStore()?.getState?.()?.trajectorySummaries?.summaries || {};
    if (preferredCid && summaries[preferredCid]) {
      const s = summaries[preferredCid];
      const t = String(s?.annotations?.title || s?.summary || '').trim();
      if (!t || t === clean) return preferredCid;
    }
    for (const [id, entry] of Object.entries(summaries)) {
      if (!entry || entry.parentConversationId || entry.trajectoryMetadata?.parentConversationId) continue;
      const t = String(entry.annotations?.title || entry.summary || '').trim();
      if (t === clean) return id;
    }
    return preferredCid || '';
  }

  function findFiberCascadeId(el) {
    try {
      for (let f = fiberOf(el), d = 0; f && d < 24; f = f.return, d++) {
        const p = f.memoizedProps;
        if (p?.cascadeId) return String(p.cascadeId);
        if (p?.conversationId) return String(p.conversationId);
      }
    } catch {}
    return '';
  }

  function renderHoverCards() {
    if (disposed || !hasDom()) return;
    const active = state.enabled && state.mode !== 'emoji_only';

    // 1. agy-powertools enhanced sidebar hover card (.pt-run-hover-card) — vanilla DOM recreated on each show
    const hoveredSidebarRow = document.querySelector('[data-testid="conversation-row-sidebar"]:hover,[data-testid="agy-sidebar-running-item"]:hover');
    const hoveredCid = hoveredSidebarRow?.getAttribute('data-cascade-id') || hoveredSidebarRow?.getAttribute('data-conversation-id') || '';

    for (const titleEl of document.querySelectorAll('.pt-run-hover-card .pt-run-hc-title,[data-testid="agy-sidebar-hover-card"] .pt-run-hc-title')) {
      const rawTitle = titleEl.getAttribute('data-fy1-raw-title') || (titleEl.textContent || '').trim();
      if (!rawTitle) continue;
      if (!active) {
        if (titleEl.getAttribute('data-fy1-hc-styled') === '1') {
          titleEl.textContent = rawTitle;
          titleEl.removeAttribute('data-fy1-hc-styled');
          titleEl.removeAttribute('data-fy1-raw-title');
          titleEl.removeAttribute('data-fy1-hc-sig');
        }
        continue;
      }
      const lead = leadingPrefixes(rawTitle);
      const cid = findConversationIdByTitle(rawTitle, hoveredCid);
      const spec = resolveSpecForRow(cid, lead);
      const shouldCleanStatus = Boolean(state.attentionEnabled !== false && lead.attentionFull);
      if (!spec?.svg && !shouldCleanStatus) continue;

      const displayTitle = spec?.svg
        ? (lead.cleanBody || lead.restWithoutAttention || rawTitle)
        : (lead.restWithoutAttention || rawTitle);
      const sig = `${spec?.iconId || ''}|${spec?.color || ''}|${displayTitle}`;
      if (titleEl.getAttribute('data-fy1-hc-styled') === '1' && titleEl.getAttribute('data-fy1-hc-sig') === sig) {
        continue;
      }

      titleEl.setAttribute('data-fy1-raw-title', rawTitle);
      titleEl.setAttribute('data-fy1-hc-styled', '1');
      titleEl.setAttribute('data-fy1-hc-sig', sig);

      const frag = document.createDocumentFragment();
      if (spec?.svg) {
        const iconSpan = document.createElement('span');
        iconSpan.className = ICON_CLASS;
        iconSpan.setAttribute('aria-hidden', 'true');
        iconSpan.innerHTML = buildSvgHtml(spec);
        frag.appendChild(iconSpan);
      }
      const textSpan = document.createElement('span');
      textSpan.className = 'fy1-rt-hc-text';
      textSpan.textContent = displayTitle;
      frag.appendChild(textSpan);
      titleEl.replaceChildren(frag);
    }

    // 2. Antigravity native sidebar hover card ([data-hover-card-popup]) — React-owned, non-destructive CSS mask + sibling icon
    for (const popup of document.querySelectorAll(`[data-hover-card-popup]:not(.${TIP_CLASS})`)) {
      const titleEl = popup.querySelector('.line-clamp-3') || popup.firstElementChild;
      if (!titleEl) continue;
      const existingIcon = popup.querySelector(`:scope > .fy1-rt-native-hc-icon`);
      if (!active) {
        if (existingIcon) existingIcon.remove();
        titleEl.removeAttribute('data-fy1-hc-native-title');
        titleEl.removeAttribute(MASK_ATTR);
        titleEl.style.removeProperty('--fy1-rt-indent');
        continue;
      }
      const rawTitle = (titleEl.textContent || '').trim();
      if (!rawTitle) continue;
      const lead = leadingPrefixes(rawTitle);
      const cid = findConversationIdByTitle(rawTitle, findFiberCascadeId(popup) || hoveredCid);
      const spec = resolveSpecForRow(cid, lead);
      const shouldMaskStatus = Boolean(state.attentionEnabled !== false && lead.attentionFull);

      let maskPrefix = '';
      if (shouldMaskStatus) maskPrefix += lead.attentionFull;
      if (state.mode === 'svg_overlay' && spec?.svg && lead.emojiFull) maskPrefix += lead.emojiFull;

      if (spec?.svg) {
        const iconKey = `${spec.iconId || ''}|${spec.color || ''}`;
        let badge = existingIcon;
        if (!badge) {
          badge = document.createElement('span');
          badge.className = `${ICON_CLASS} fy1-rt-native-hc-icon`;
          badge.setAttribute('aria-hidden', 'true');
          popup.appendChild(badge);
        }
        if (badge.getAttribute('data-fy1-retitle-icon') !== iconKey) {
          badge.setAttribute('data-fy1-retitle-icon', iconKey);
          badge.innerHTML = buildSvgHtml(spec);
        }
        titleEl.setAttribute('data-fy1-hc-native-title', '1');
      } else {
        if (existingIcon) existingIcon.remove();
        titleEl.removeAttribute('data-fy1-hc-native-title');
      }

      if (maskPrefix) {
        const px = measurePrefixPx(titleEl, maskPrefix);
        titleEl.style.setProperty('--fy1-rt-indent', `-${px}px`);
        titleEl.setAttribute(MASK_ATTR, '1');
      } else {
        titleEl.removeAttribute(MASK_ATTR);
        titleEl.style.removeProperty('--fy1-rt-indent');
      }
    }
  }

  function renderPaletteItems() {
    if (disposed || !hasDom()) return;
    const svgActive = state.enabled && state.mode !== 'emoji_only';
    const options = document.querySelectorAll('[role="dialog"] [role="option"][data-item-id]');
    if (!options.length) return;

    const moreBtnCls = 'fy1-rt-row-btn fy1-rt-palette-more agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground h-6 w-6 shrink-0 rounded-md';

    for (const row of options) {
      const nativeIcon = row.querySelector('svg[data-testid="palette-conversation-icon"]');
      if (!nativeIcon) continue;
      const cid = row.getAttribute('data-item-id') || '';
      const leftWrap = nativeIcon.parentElement;
      const titleRow = row.querySelector('.flex.flex-row.gap-2.items-center');
      const titleOuter = titleRow?.firstElementChild;
      const titleSpan = titleOuter?.querySelector(':scope > span.min-w-0.truncate') || titleOuter?.querySelector('span.truncate');
      if (!leftWrap || !titleOuter || !titleSpan) continue;

      const existingIcon = leftWrap.querySelector(':scope > .fy1-rt-palette-icon');
      const existingAtt = titleOuter.querySelector(`:scope > .${ATT_CLASS}`);
      const rightSlot = row.lastElementChild && row.lastElementChild !== leftWrap ? row.lastElementChild : null;
      const existingMore = rightSlot?.querySelector(':scope > .fy1-rt-palette-more') || null;

      // 0. Hover / highlighted "More" (⋮) button on the right of Ctrl+K conversation rows
      if (state.enabled && rightSlot && cid) {
        if (rightSlot.getAttribute('data-fy1-palette-right') !== '1') {
          rightSlot.setAttribute('data-fy1-palette-right', '1');
        }
        let moreBtn = existingMore;
        if (!moreBtn) {
          moreBtn = document.createElement('button');
          moreBtn.type = 'button';
          moreBtn.className = moreBtnCls;
          moreBtn.setAttribute('data-fy1-act', 'more');
          moreBtn.setAttribute('data-fy1-palette-more', '1');
          moreBtn.setAttribute('aria-label', '更多操作');
          moreBtn.title = '更多操作';
          moreBtn.innerHTML = nativeIconSvg('more_vert', 16);
          rightSlot.appendChild(moreBtn);
        }
        if (moreBtn.getAttribute('data-fy1-cid') !== cid) {
          moreBtn.setAttribute('data-fy1-cid', cid);
        }
      } else {
        if (existingMore) existingMore.remove();
        if (rightSlot) rightSlot.removeAttribute('data-fy1-palette-right');
      }

      if (!svgActive) {
        if (existingIcon) existingIcon.remove();
        nativeIcon.removeAttribute('data-fy1-palette-icon-hidden');
        if (existingAtt) existingAtt.remove();
        titleSpan.removeAttribute(MASK_ATTR);
        titleSpan.style.removeProperty('--fy1-rt-indent');
        continue;
      }

      const text = titleSpan.textContent || '';
      const lead = leadingPrefixes(text);
      const spec = resolveSpecForRow(cid, lead);
      const attMeta = (state.attentionEnabled !== false && lead.attention !== 'none')
        ? ATTENTION_META[lead.attention]
        : null;

      // 1. Replace left native chat bubble with colorful category/tech SVG icon (non-destructively)
      if (spec?.svg) {
        const iconKey = `${spec.iconId || ''}|${spec.color || ''}`;
        nativeIcon.setAttribute('data-fy1-palette-icon-hidden', '1');
        let badge = existingIcon;
        if (!badge) {
          badge = document.createElement('span');
          badge.className = `${ICON_CLASS} fy1-rt-palette-icon`;
          badge.setAttribute('aria-hidden', 'true');
          leftWrap.insertBefore(badge, nativeIcon);
        }
        if (badge.getAttribute('data-fy1-retitle-icon') !== iconKey) {
          badge.setAttribute('data-fy1-retitle-icon', iconKey);
          badge.innerHTML = buildSvgHtml(spec);
        }
      } else {
        nativeIcon.removeAttribute('data-fy1-palette-icon-hidden');
        if (existingIcon) existingIcon.remove();
      }

      // 2. Read-only attention status badge (✓ / 待确认 / 未完成) before title text
      if (attMeta) {
        let attPill = existingAtt;
        if (!attPill) {
          attPill = document.createElement('span');
          attPill.setAttribute('aria-hidden', 'true');
          attPill.setAttribute('data-fy1-readonly', '1');
          titleOuter.insertBefore(attPill, titleSpan);
        }
        const nextClass = `${ATT_CLASS} ${attMeta.cls} fy1-rt-att-readonly`;
        if (attPill.className !== nextClass) attPill.className = nextClass;
        if (attPill.textContent !== attMeta.label) attPill.textContent = attMeta.label;
      } else if (existingAtt) {
        existingAtt.remove();
      }

      // 3. Mask leading emojis cleanly without mutating React's TextNode or fuzzy-match highlights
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

  function resolveProjectIdFromContainer(container) {
    const dropId = container?.parentElement?.getAttribute?.('data-sidebar-section-drop-id') || '';
    if (dropId && dropId !== 'pinned' && dropId !== 'main-section-header') {
      return canonicalizeProjectKey(dropId);
    }
    const newChatLink = container?.querySelector?.('[data-testid="project-header-actions"] a[href]');
    if (newChatLink) {
      const href = newChatLink.getAttribute('href') || '';
      const m = href.match(/[?&]project=([^&#]+)/);
      if (m) return canonicalizeProjectKey(decodeURIComponent(m[1]));
    }
    try {
      for (let f = fiberOf(container), d = 0; f && d < 12; f = f.return, d++) {
        const p = f.memoizedProps;
        if (p?.projectId) return canonicalizeProjectKey(p.projectId);
        if (p?.brandedProjectId) return canonicalizeProjectKey(p.brandedProjectId);
      }
    } catch {}
    return '';
  }

  function clearProjectHeaderUi(container) {
    if (!container) return;
    for (const el of container.querySelectorAll(`.${PROJ_ACTIONS_CLASS},.${PROJ_MUTED_BADGE_CLASS}`)) {
      removeOwnEl(el);
    }
    container.removeAttribute('data-fy1-proj-sig');
    container.removeAttribute('data-fy1-proj-slots');
    container.style.removeProperty('--fy1-proj-hover-right');
    container.style.removeProperty('--fy1-proj-pr');
    container.style.removeProperty('--fy1-proj-gap');
  }

  function projBtnClassName({ compact = false, pillRail = false } = {}) {
    const sizeCls = compact ? 'agy-button-icon-sm h-5 w-5' : 'agy-button-icon h-6 w-6';
    const hoverCls = pillRail && !compact
      ? 'rounded-full hover:bg-foreground/10'
      : 'rounded-md hover:bg-sidebar-secondary';
    return `${PROJ_BTN_CLASS} agy-button ${sizeCls} inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary shrink-0 flex items-center justify-center ${hoverCls}`;
  }

  function syncBtnTooltipText(el, label) {
    if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
    if (el.getAttribute('data-fy1-tip') !== label) el.setAttribute('data-fy1-tip', label);
    if (el.hasAttribute?.('title')) el.removeAttribute('title');
    if (tooltipTargetEl === el && activeTooltipEl && tooltipKind === 'btn') {
      activeTooltipEl.textContent = label;
    }
  }

  function buildProjBtn({ act, projectId, projectName, iconName, label, muted = false, compact = false, pillRail = false }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = projBtnClassName({ compact, pillRail });
    btn.setAttribute('data-no-drag', '');
    btn.setAttribute('data-fy1-proj-act', act);
    btn.setAttribute('data-fy1-proj-id', projectId);
    btn.setAttribute('data-fy1-proj-name', projectName);
    if (muted) btn.setAttribute('data-muted', '1');
    syncBtnTooltipText(btn, label);
    btn.innerHTML = nativeIconSvg(iconName, compact ? 13 : 14);
    return btn;
  }

  function syncProjectMutedBadge(parent, { muted, projectId, projectName }) {
    if (!parent) return;
    let badge = parent.querySelector(`:scope > .${PROJ_MUTED_BADGE_CLASS}`);
    if (!muted) {
      if (badge) removeOwnEl(badge);
      return;
    }
    const label = `已开启「${projectName || '未分组会话'}」未读免打扰 · 点击恢复`;
    if (!badge) {
      badge = document.createElement('span');
      badge.className = PROJ_MUTED_BADGE_CLASS;
      badge.setAttribute('role', 'button');
      badge.setAttribute('tabindex', '0');
      badge.setAttribute('data-no-drag', '');
      badge.setAttribute('data-fy1-proj-act', 'unmute');
      badge.innerHTML = nativeIconSvg('visibility_off', 13);
      parent.appendChild(badge);
    }
    if (badge.getAttribute('data-fy1-proj-id') !== projectId) badge.setAttribute('data-fy1-proj-id', projectId);
    if (badge.getAttribute('data-fy1-proj-name') !== projectName) badge.setAttribute('data-fy1-proj-name', projectName);
    syncBtnTooltipText(badge, label);
  }

  function syncProjectActionStrip(strip, { projectId, projectName, unreadCount, muted, compact = false, pillRail = false }) {
    const wantRead = unreadCount > 0;
    const readLabel = `标为已读 (${unreadCount} 条未读)`;
    const muteLabel = muted
      ? `恢复「${projectName || '未分组会话'}」未读提醒`
      : `关闭「${projectName || '未分组会话'}」未读提醒（免打扰）`;
    const btnCls = projBtnClassName({ compact, pillRail });

    let readBtn = strip.querySelector(`:scope > .${PROJ_BTN_CLASS}[data-fy1-proj-act="read"]`);
    let muteBtn = strip.querySelector(`:scope > .${PROJ_BTN_CLASS}[data-fy1-proj-act="mute"], :scope > .${PROJ_BTN_CLASS}[data-fy1-proj-act="unmute"]`);

    if (wantRead) {
      if (!readBtn) {
        readBtn = buildProjBtn({ act: 'read', projectId, projectName, iconName: 'mark_chat_read', label: readLabel, compact, pillRail });
        strip.insertBefore(readBtn, muteBtn || null);
      } else {
        if (readBtn.className !== btnCls) readBtn.className = btnCls;
        if (readBtn.getAttribute('data-fy1-proj-id') !== projectId) readBtn.setAttribute('data-fy1-proj-id', projectId);
        if (readBtn.getAttribute('data-fy1-proj-name') !== projectName) readBtn.setAttribute('data-fy1-proj-name', projectName);
        syncBtnTooltipText(readBtn, readLabel);
      }
    } else if (readBtn) {
      removeOwnEl(readBtn);
    }

    const nextAct = muted ? 'unmute' : 'mute';
    const nextIcon = muted ? 'visibility' : 'visibility_off';
    if (!muteBtn) {
      muteBtn = buildProjBtn({ act: nextAct, projectId, projectName, iconName: nextIcon, label: muteLabel, muted, compact, pillRail });
      strip.appendChild(muteBtn);
    } else {
      if (muteBtn.className !== btnCls) muteBtn.className = btnCls;
      if (muteBtn.getAttribute('data-fy1-proj-act') !== nextAct) {
        muteBtn.setAttribute('data-fy1-proj-act', nextAct);
        muteBtn.innerHTML = nativeIconSvg(nextIcon, compact ? 13 : 14);
      }
      if (muteBtn.getAttribute('data-fy1-proj-id') !== projectId) muteBtn.setAttribute('data-fy1-proj-id', projectId);
      if (muteBtn.getAttribute('data-fy1-proj-name') !== projectName) muteBtn.setAttribute('data-fy1-proj-name', projectName);
      if (muted) muteBtn.setAttribute('data-muted', '1');
      else muteBtn.removeAttribute('data-muted');
      syncBtnTooltipText(muteBtn, muteLabel);
    }
  }

  function isActionStripIntact(strip, { unreadCount, muted }) {
    if (!strip || !strip.isConnected) return false;
    const readBtn = strip.querySelector(`:scope > .${PROJ_BTN_CLASS}[data-fy1-proj-act="read"]`);
    if (unreadCount > 0 ? !readBtn : Boolean(readBtn)) return false;
    const expectedMuteAct = muted ? 'unmute' : 'mute';
    const muteBtn = strip.querySelector(`:scope > .${PROJ_BTN_CLASS}[data-fy1-proj-act="${expectedMuteAct}"]`);
    return Boolean(muteBtn);
  }

  function renderProjectHeaders(st) {
    if (disposed || !hasDom()) return;
    const nav = document.querySelector('[role="navigation"][aria-label="Sidebar"]');
    if (!nav) return;

    const regularContainers = [...nav.querySelectorAll('[data-testid="project-header-container"]')];
    const standaloneHeaders = [...nav.querySelectorAll('[data-testid="section-header"][data-section-id="standalone"],[data-sidebar-section-drop-id="standalone"] > [data-testid="section-header"]')];
    const uniqueStandalone = [...new Set(standaloneHeaders)];

    if (!state.enabled) {
      for (const c of regularContainers) clearProjectHeaderUi(c);
      for (const sh of uniqueStandalone) clearProjectHeaderUi(sh);
      return;
    }

    const summaries = st?.trajectorySummaries?.summaries;
    if (!summaries) return;
    const projects = st.sidebarProjects?.projects || [];
    const activeId = currentConversationId();
    const projectNameById = {};
    for (const p of projects) {
      if (p?.id) projectNameById[String(p.id)] = String(p.name || '');
    }

    // Precompute per-project unread counts once in O(N)
    const activeRootIds = collectActiveRootIds(summaries);
    const unreadByProject = new Map();
    for (const [cid, s] of Object.entries(summaries)) {
      if (!cid || !s) continue;
      if (!isTopLevelVisibleSummary(s)) continue;
      if (s.annotations?.archived || s.killed) continue;
      if (isConversationRunningOrWaiting(s, cid, activeRootIds)) continue;
      const override = resolveReadOverride(optimisticReadAt, cid);
      const modMs = tsToMs(s.lastModifiedTime);
      const viewMs = Math.max(tsToMs(s.annotations?.lastUserViewTime), override.tsMs);
      const markedUnread = Boolean(s.annotations?.markedAsUnread) && !override.clearManual;
      const isCurrent = Boolean(activeId && cid === activeId);
      if (markedUnread || (!isCurrent && modMs > 0 && modMs > viewMs)) {
        const pid = normalizeProjectId(s).toLowerCase();
        unreadByProject.set(pid, (unreadByProject.get(pid) || 0) + 1);
      }
    }

    // 1. Regular project headers
    for (const container of regularContainers) {
      const projectId = resolveProjectIdFromContainer(container);
      if (!projectId) {
        clearProjectHeaderUi(container);
        continue;
      }
      const headerBtn = container.querySelector('[data-testid="project-header"]');
      const titleRow = headerBtn?.querySelector('span.truncate')?.parentElement || null;
      const nativeActions = container.querySelector('[data-testid="project-header-actions"]');
      const nativeBtnCount = nativeActions ? nativeActions.querySelectorAll('button, a').length : 0;
      const isPillRail = Boolean(nativeActions?.classList?.contains?.('gap-0.5'));
      const gapPx = isPillRail ? 2 : 4;
      const projectName = projectNameById[projectId] || headerBtn?.getAttribute('data-project-label') || '';
      const unreadCount = unreadByProject.get(projectId.toLowerCase()) || 0;
      const muted = isProjectMuted(projectId, projectName, state.projectUnread);
      const slots = unreadCount > 0 ? 2 : 1;
      const hoverRightPx = nativeBtnCount > 0 ? (4 + nativeBtnCount * 24 + nativeBtnCount * gapPx) : 4;
      const hoverPrPx = hoverRightPx + slots * 24 + (slots - 1) * gapPx + 8;

      const sig = `${projectId}|${projectName}|${muted ? 1 : 0}|${unreadCount}|${nativeBtnCount}|${isPillRail ? 1 : 0}`;
      const existingStrip = container.querySelector(`:scope > .${PROJ_ACTIONS_CLASS}`);
      const existingBadge = titleRow?.querySelector(`:scope > .${PROJ_MUTED_BADGE_CLASS}`) || null;
      const domIntact = Boolean(
        isActionStripIntact(existingStrip, { unreadCount, muted }) &&
        (muted ? Boolean(existingBadge && existingBadge.isConnected) : !existingBadge),
      );
      if (container.getAttribute('data-fy1-proj-sig') === sig && domIntact) continue;

      container.setAttribute('data-fy1-proj-sig', sig);
      container.setAttribute('data-fy1-proj-slots', String(slots));
      container.style.setProperty('--fy1-proj-hover-right', `${hoverRightPx}px`);
      container.style.setProperty('--fy1-proj-pr', `${hoverPrPx}px`);
      container.style.setProperty('--fy1-proj-gap', `${gapPx}px`);

      if (titleRow) {
        syncProjectMutedBadge(titleRow, { muted, projectId, projectName });
      }
      let strip = existingStrip;
      if (!strip) {
        strip = document.createElement('div');
        strip.className = PROJ_ACTIONS_CLASS;
        container.appendChild(strip);
      }
      if (isPillRail) strip.setAttribute('data-fy1-pill-rail', '1');
      else strip.removeAttribute('data-fy1-pill-rail');
      syncProjectActionStrip(strip, { projectId, projectName, unreadCount, muted, compact: false, pillRail: isPillRail });
    }

    // 2. Standalone (outside-of-project) section header
    for (const sh of uniqueStandalone) {
      const inner = sh.querySelector('[class*="group/section-header"]') || sh.firstElementChild;
      if (!inner) continue;
      const h2 = inner.querySelector('h2');
      const projectId = STANDALONE_PROJECT_ID;
      const projectName = '未分组会话';
      const unreadCount = unreadByProject.get(projectId) || 0;
      const muted = isProjectMuted(projectId, projectName, state.projectUnread);

      const sig = `standalone|${muted ? 1 : 0}|${unreadCount}`;
      const rightHost = [...inner.children].find(
        ch => ch !== h2 && ch.tagName === 'DIV' && !ch.classList?.contains?.(PROJ_ACTIONS_CLASS),
      ) || null;
      const mountParent = rightHost || inner;
      const existingStrip = mountParent.querySelector(`:scope > .${PROJ_ACTIONS_CLASS}[data-fy1-standalone="1"]`);
      const existingBadge = h2?.querySelector(`:scope > .${PROJ_MUTED_BADGE_CLASS}`) || null;
      const domIntact = Boolean(
        isActionStripIntact(existingStrip, { unreadCount, muted }) &&
        (muted ? Boolean(existingBadge && existingBadge.isConnected) : !existingBadge),
      );
      if (sh.getAttribute('data-fy1-proj-sig') === sig && domIntact) continue;

      sh.setAttribute('data-fy1-proj-sig', sig);
      if (h2) {
        syncProjectMutedBadge(h2, { muted, projectId, projectName });
      }
      let strip = existingStrip;
      if (!strip) {
        strip = document.createElement('div');
        strip.className = PROJ_ACTIONS_CLASS;
        strip.setAttribute('data-fy1-standalone', '1');
        if (rightHost) {
          rightHost.insertBefore(strip, rightHost.firstChild);
        } else {
          inner.appendChild(strip);
        }
      }
      syncProjectActionStrip(strip, { projectId, projectName, unreadCount, muted, compact: true });
    }
  }

  function renderMutedDots(st) {
    if (disposed || !hasDom()) return;
    const nav = document.querySelector('[role="navigation"][aria-label="Sidebar"]');
    if (!nav) return;
    const rows = nav.querySelectorAll('[data-testid="conversation-row-sidebar"][data-cascade-id]');
    const puCfg = state.projectUnread || {};
    const hideDotActive = Boolean(
      state.enabled &&
      puCfg.muteMode === 'hide_dot' &&
      Array.isArray(puCfg.mutedProjects) &&
      puCfg.mutedProjects.length > 0,
    );
    if (!hideDotActive) {
      for (const row of rows) {
        if (row.hasAttribute(MUTED_DOT_ATTR)) row.removeAttribute(MUTED_DOT_ATTR);
      }
      return;
    }
    const summaries = st?.trajectorySummaries?.summaries || {};
    const projects = st?.sidebarProjects?.projects || [];
    const projectNameById = {};
    for (const p of projects) {
      if (p?.id) projectNameById[String(p.id)] = String(p.name || '');
    }
    const respectManual = puCfg.respectManualUnread !== false;
    for (const row of rows) {
      const cid = row.getAttribute('data-cascade-id') || '';
      const s = cid ? summaries[cid] : null;
      if (!s) {
        if (row.hasAttribute(MUTED_DOT_ATTR)) row.removeAttribute(MUTED_DOT_ATTR);
        continue;
      }
      const pid = normalizeProjectId(s);
      const pname = projectNameById[pid] || '';
      const override = resolveReadOverride(optimisticReadAt, cid);
      const markedUnread = Boolean(s.annotations?.markedAsUnread) && !override.clearManual;
      const shouldHide = isProjectMuted(pid, pname, puCfg) && !(respectManual && markedUnread);
      if (shouldHide) {
        if (row.getAttribute(MUTED_DOT_ATTR) !== '1') row.setAttribute(MUTED_DOT_ATTR, '1');
      } else if (row.hasAttribute(MUTED_DOT_ATTR)) {
        row.removeAttribute(MUTED_DOT_ATTR);
      }
    }
  }

  function renderAll() {
    if (disposed || !hasDom()) return;
    const st = getStore()?.getState?.() || null;
    if (st?.trajectorySummaries?.summaries) {
      reconcileOptimisticRead(st.trajectorySummaries.summaries);
    }
    const active = state.enabled && state.mode !== 'emoji_only';
    const targets = findRowTargets();

    if (state.enabled) {
      ensureStyle();
      ensureTitlebarObserver();
      ensurePortalObservers();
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

    renderHoverCards();
    renderPaletteItems();
    renderInbox();
    renderProjectHeaders(st);
    renderMutedDots(st);
    if (unifiedScrollEl) syncScrollbarNoneClasses(unifiedScrollEl);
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
            if (!disposed) {
              scheduleRender();
              scheduleAutoMute();
            }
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

  function attachHoverCardObserver(card) {
    if (disposed || !card || (hoverCardObserver && hoverCardRoot === card && card.isConnected)) return;
    try { hoverCardObserver?.disconnect(); } catch {}
    hoverCardRoot = card;
    hoverCardObserver = new MutationObserver(mutations => {
      for (const m of mutations) {
        const tgt = m.target;
        if (
          tgt?.classList?.contains?.(ICON_CLASS) ||
          tgt?.classList?.contains?.('fy1-rt-hc-text') ||
          tgt?.closest?.('.pt-run-hc-title[data-fy1-hc-styled="1"]')
        ) continue;
        renderHoverCards();
        break;
      }
    });
    hoverCardObserver.observe(card, { childList: true, attributes: true, attributeFilter: ['data-open', 'aria-hidden'] });
  }

  function attachPortalSubObserver(portal) {
    if (disposed || !portal || portalSubObservers.has(portal)) return;
    const isOwnNode = n => Boolean(
      n?.nodeType === 1 && (
        n.classList?.contains?.(ICON_CLASS) ||
        n.classList?.contains?.(ATT_CLASS) ||
        n.classList?.contains?.(MENU_CLASS) ||
        n.classList?.contains?.(RENAME_CLASS) ||
        n.classList?.contains?.('fy1-rt-palette-more')
      ),
    );
    const obs = new MutationObserver(mutations => {
      let needHover = false;
      let needPalette = false;
      for (const m of mutations) {
        const tgt = m.target;
        if (
          tgt?.classList?.contains?.(ICON_CLASS) ||
          tgt?.classList?.contains?.(ATT_CLASS) ||
          tgt?.classList?.contains?.(MENU_CLASS) ||
          tgt?.classList?.contains?.(RENAME_CLASS) ||
          tgt?.classList?.contains?.('fy1-rt-palette-more') ||
          tgt?.closest?.(`.${MENU_CLASS},.${RENAME_CLASS}`)
        ) continue;
        if (
          m.type === 'childList' &&
          (m.addedNodes.length > 0 || m.removedNodes.length > 0) &&
          [...m.addedNodes].every(isOwnNode) &&
          [...m.removedNodes].every(isOwnNode)
        ) continue;
        if (portal.querySelector?.('[role="dialog"] [role="option"][data-item-id]')) needPalette = true;
        if (portal.querySelector?.(`[data-hover-card-popup]:not(.${TIP_CLASS})`)) needHover = true;
        if (needPalette && needHover) break;
      }
      if (needHover) renderHoverCards();
      if (needPalette) renderPaletteItems();
    });
    obs.observe(portal, { childList: true, subtree: true, characterData: true });
    portalSubObservers.set(portal, obs);
  }

  function detachPortalSubObserver(portal) {
    const obs = portalSubObservers.get(portal);
    if (!obs) return;
    try { obs.disconnect(); } catch {}
    portalSubObservers.delete(portal);
  }

  function ensurePortalObservers() {
    if (disposed || !hasDom() || !document.body) return;
    const existingCard = document.querySelector('.pt-run-hover-card,[data-testid="agy-sidebar-hover-card"]');
    if (existingCard) attachHoverCardObserver(existingCard);
    for (const portal of document.body.querySelectorAll(':scope > [data-base-ui-portal]')) {
      attachPortalSubObserver(portal);
    }
    if (bodyObserver) return;
    // Observe ONLY direct children of document.body (zero overhead during normal chat streaming inside #root)
    bodyObserver = new MutationObserver(mutations => {
      let needHover = false;
      let needPalette = false;
      for (const m of mutations) {
        for (const node of m.removedNodes) {
          if (node.nodeType !== 1) continue;
          if (node === hoverCardRoot) {
            try { hoverCardObserver?.disconnect(); } catch {}
            hoverCardObserver = null;
            hoverCardRoot = null;
          }
          if (portalSubObservers.has(node)) {
            detachPortalSubObserver(node);
            if (activeMenu && !activeMenu.isConnected) closeMenu();
            if (activeRenamePop && !activeRenamePop.isConnected) closeRenamePop();
          }
        }
        for (const node of m.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.matches?.('.pt-run-hover-card,[data-testid="agy-sidebar-hover-card"]')) {
            attachHoverCardObserver(node);
            needHover = true;
          } else if (node.hasAttribute?.('data-base-ui-portal')) {
            attachPortalSubObserver(node);
            if (node.querySelector?.(`[data-hover-card-popup]:not(.${TIP_CLASS})`)) needHover = true;
            if (node.querySelector?.('[role="dialog"] [role="option"][data-item-id]')) needPalette = true;
          }
        }
      }
      if (needHover) renderHoverCards();
      if (needPalette) renderPaletteItems();
    });
    bodyObserver.observe(document.body, { childList: true, subtree: false });
  }

  function startObserver() {
    if (disposed || !hasDom()) return;
    ensureTitlebarObserver();
    ensurePortalObservers();
    if (observer) return;
    const root = document.querySelector('[role="navigation"][aria-label="Sidebar"]') || document.body;
    if (!root) return;
    const isOwnSidebarNode = n => Boolean(
      n?.nodeType === 1 && (
        n.classList?.contains?.(ICON_CLASS) ||
        n.classList?.contains?.(ATT_CLASS) ||
        n.classList?.contains?.(MENU_CLASS) ||
        n.classList?.contains?.(PROJ_ACTIONS_CLASS) ||
        n.classList?.contains?.(PROJ_BTN_CLASS) ||
        n.classList?.contains?.(PROJ_MUTED_BADGE_CLASS) ||
        n.hasAttribute?.(INBOX_HOST_ATTR)
      ),
    );
    observer = new MutationObserver(mutations => {
      for (const m of mutations) {
        const tgt = m.target;
        if (
          tgt?.classList?.contains?.(ICON_CLASS) ||
          tgt?.classList?.contains?.(ATT_CLASS) ||
          tgt?.classList?.contains?.(MENU_CLASS) ||
          tgt?.closest?.(`.${PROJ_BTN_CLASS},.${PROJ_MUTED_BADGE_CLASS},[${INBOX_HOST_ATTR}]`) ||
          tgt?.parentElement?.closest?.(`[${INBOX_HOST_ATTR}]`)
        ) continue;
        if (m.type !== 'childList' && tgt?.closest?.(`.${PROJ_ACTIONS_CLASS}`)) {
          continue;
        }
        if (
          m.type === 'childList' &&
          (m.addedNodes.length > 0 || m.removedNodes.length > 0) &&
          [...m.addedNodes].every(isOwnSidebarNode) &&
          [...m.removedNodes].every(n => n?.nodeType === 1 && n.getAttribute?.('data-fy1-removing') === '1')
        ) continue;
        scheduleRender();
        break;
      }
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
  }

  function syncOverlay(nextState) {
    if (nextState && typeof nextState === 'object') {
      const prevPu = state.projectUnread || { mutedProjects: [], muteMode: 'auto_read', respectManualUnread: true };
      const nextPu = nextState.projectUnread && typeof nextState.projectUnread === 'object'
        ? {
            mutedProjects: Array.isArray(nextState.projectUnread.mutedProjects) ? nextState.projectUnread.mutedProjects : [],
            muteMode: nextState.projectUnread.muteMode === 'hide_dot' ? 'hide_dot' : 'auto_read',
            respectManualUnread: nextState.projectUnread.respectManualUnread !== false,
          }
        : { mutedProjects: [], muteMode: 'auto_read', respectManualUnread: true };
      const nextEnabled = nextState.enabled !== false;
      const puChanged =
        nextEnabled !== state.enabled ||
        nextPu.muteMode !== prevPu.muteMode ||
        nextPu.respectManualUnread !== prevPu.respectManualUnread ||
        nextPu.mutedProjects.join('|') !== (prevPu.mutedProjects || []).join('|');
      if (puChanged || !nextEnabled || nextPu.muteMode === 'hide_dot' || !nextPu.mutedProjects.length) {
        invalidateAutoMute();
      }
      state = {
        enabled: nextEnabled,
        mode: nextState.mode || 'svg_overlay',
        attentionEnabled: nextState.attentionEnabled !== false,
        sidebarInbox: {
          enabled: nextState.sidebarInbox?.enabled !== false,
          includeUnread: nextState.sidebarInbox?.includeUnread !== false,
          sortMode: nextState.sidebarInbox?.sortMode || 'recent',
          ignoredProjects: Array.isArray(nextState.sidebarInbox?.ignoredProjects) ? nextState.sidebarInbox.ignoredProjects : [],
          maxHeightPx: Number(nextState.sidebarInbox?.maxHeightPx || 220),
        },
        projectUnread: nextPu,
        iconMap: nextState.iconMap || {},
        emojiSpecs: nextState.emojiSpecs || {},
      };
    }
    if (hasDom()) {
      startObserver();
      ensureStoreSubscription();
      renderAll();
      if (state.enabled && state.projectUnread?.muteMode !== 'hide_dot' && state.projectUnread?.mutedProjects?.length) {
        scheduleAutoMute();
      }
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

  function buildProjectDirectory(st) {
    const summaries = st?.trajectorySummaries?.summaries || {};
    const rawProjects = Array.isArray(st?.sidebarProjects?.projects) ? st.sidebarProjects.projects : [];
    const byId = new Map();
    for (const p of rawProjects) {
      if (!p?.id) continue;
      const pid = canonicalizeProjectKey(p.id);
      if (!pid) continue;
      byId.set(pid.toLowerCase(), {
        projectId: pid,
        name: pid === STANDALONE_PROJECT_ID ? (String(p.name || '').trim() || 'Outside of Project') : String(p.name || '').trim(),
      });
    }
    if (!byId.has(STANDALONE_PROJECT_ID)) {
      byId.set(STANDALONE_PROJECT_ID, { projectId: STANDALONE_PROJECT_ID, name: 'Outside of Project' });
    }
    for (const s of Object.values(summaries)) {
      if (!s || !isTopLevelVisibleSummary(s) || s.annotations?.archived || s.killed) continue;
      const pid = normalizeProjectId(s);
      if (!byId.has(pid.toLowerCase())) {
        byId.set(pid.toLowerCase(), { projectId: pid, name: pid === STANDALONE_PROJECT_ID ? 'Outside of Project' : '' });
      }
    }
    return [...byId.values()];
  }

  function listProjectUnread(configOverride = null) {
    const st = getStore()?.getState?.();
    const summaries = st?.trajectorySummaries?.summaries;
    if (!summaries || typeof summaries !== 'object') {
      return { ok: false, reason: 'store_unavailable' };
    }
    reconcileOptimisticRead(summaries);
    const activeId = currentConversationId();
    const dir = buildProjectDirectory(st);
    const activeRootIds = collectActiveRootIds(summaries);
    const effEnabled = configOverride && typeof configOverride.enabled === 'boolean'
      ? configOverride.enabled
      : state.enabled;
    const effInbox = configOverride?.sidebarInbox && typeof configOverride.sidebarInbox === 'object'
      ? configOverride.sidebarInbox
      : state.sidebarInbox;
    const effProjectUnread = configOverride?.projectUnread && typeof configOverride.projectUnread === 'object'
      ? {
          mutedProjects: Array.isArray(configOverride.projectUnread.mutedProjects) ? configOverride.projectUnread.mutedProjects : [],
          muteMode: configOverride.projectUnread.muteMode === 'hide_dot' ? 'hide_dot' : 'auto_read',
          respectManualUnread: configOverride.projectUnread.respectManualUnread !== false,
        }
      : state.projectUnread;
    const ignoredSet = new Set(
      (Array.isArray(effInbox?.ignoredProjects) ? effInbox.ignoredProjects : [])
        .map(x => canonicalizeProjectKey(x).toLowerCase())
        .filter(Boolean),
    );
    const totals = new Map();
    for (const s of Object.values(summaries)) {
      if (!s || !isTopLevelVisibleSummary(s) || s.annotations?.archived || s.killed) continue;
      const pid = normalizeProjectId(s).toLowerCase();
      totals.set(pid, (totals.get(pid) || 0) + 1);
    }

    const projects = dir.map(p => {
      const entries = collectProjectUnreadEntries({
        summaries,
        projects: st.sidebarProjects?.projects || [],
        projectId: p.projectId,
        activeId,
        readOverrides: optimisticReadAt,
        includeManualUnread: true,
      });
      const manualUnreadCount = entries.filter(e => e.markedUnread).length;
      const canonPidLower = p.projectId.toLowerCase();
      const canonNameLower = canonicalizeProjectKey(p.name).toLowerCase();
      return {
        projectId: p.projectId,
        name: p.name,
        totalCount: totals.get(canonPidLower) || 0,
        unreadCount: entries.length,
        manualUnreadCount,
        muted: isProjectMuted(p.projectId, p.name, effProjectUnread),
        ignoredInInbox: Boolean(
          (canonPidLower && ignoredSet.has(canonPidLower)) ||
          (canonNameLower && ignoredSet.has(canonNameLower)),
        ),
      };
    });

    return {
      ok: true,
      enabled: effEnabled,
      muteMode: effProjectUnread?.muteMode || 'auto_read',
      respectManualUnread: effProjectUnread?.respectManualUnread !== false,
      activeRootCount: activeRootIds.size,
      projects,
    };
  }

  async function markProjectRead(projectRef) {
    const rawRef = String(projectRef ?? '').trim();
    if (!rawRef) return { ok: false, reason: 'project_not_found', projectRef: rawRef };
    const st = getStore()?.getState?.();
    const summaries = st?.trajectorySummaries?.summaries;
    if (!summaries || typeof summaries !== 'object') {
      return { ok: false, reason: 'store_unavailable' };
    }
    const svc = getService();
    if (!svc) return { ok: false, reason: 'service_unavailable' };

    const dir = buildProjectDirectory(st);
    const canonRef = canonicalizeProjectKey(rawRef);
    const refLower = canonRef.toLowerCase();

    let resolved = dir.find(p => p.projectId.toLowerCase() === refLower) || null;
    if (!resolved) {
      const byName = dir.filter(p => p.name && canonicalizeProjectKey(p.name).toLowerCase() === refLower);
      if (byName.length > 1) {
        return {
          ok: false,
          reason: 'ambiguous_project_name',
          projectRef: rawRef,
          matches: byName.map(m => ({ projectId: m.projectId, name: m.name })),
        };
      }
      if (byName.length === 1) resolved = byName[0];
    }
    if (!resolved) {
      return { ok: false, reason: 'project_not_found', projectRef: rawRef };
    }

    reconcileOptimisticRead(summaries);
    const entries = collectProjectUnreadEntries({
      summaries,
      projects: st.sidebarProjects?.projects || [],
      projectId: resolved.projectId,
      activeId: currentConversationId(),
      readOverrides: optimisticReadAt,
      includeManualUnread: true,
    });
    if (!entries.length) {
      return {
        ok: true,
        projectId: resolved.projectId,
        projectName: resolved.name,
        markedCount: 0,
        conversationIds: [],
      };
    }

    const ok = await markConversationsRead(entries, { clearManual: true });
    if (!ok) {
      return {
        ok: false,
        reason: 'write_failed',
        projectId: resolved.projectId,
        projectName: resolved.name,
        attemptedCount: entries.length,
      };
    }
    return {
      ok: true,
      projectId: resolved.projectId,
      projectName: resolved.name,
      markedCount: entries.length,
      conversationIds: entries.map(e => e.cid),
    };
  }

  if (hasDom()) {
    window.addEventListener('pointerdown', onWindowPointerCapture, true);
    window.addEventListener('mousedown', onWindowPointerCapture, true);
    window.addEventListener('mouseup', onWindowPointerCapture, true);
    window.addEventListener('click', onWindowClickCapture, true);
    window.addEventListener('contextmenu', onWindowContextMenuCapture, true);
    document.addEventListener('pointerover', onGlobalPointerOver, true);
    document.addEventListener('focusin', onGlobalFocusIn, true);
    document.addEventListener('focusout', onGlobalFocusOut, true);
    document.documentElement?.addEventListener?.('pointerleave', onDocumentPointerLeave);
    window.addEventListener('keydown', onGlobalKeyDown, true);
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
    invalidateAutoMute();
    if (storeUnsub) { try { storeUnsub(); } catch {} storeUnsub = null; }
    if (routerUnsub) { try { routerUnsub(); } catch {} routerUnsub = null; }
    if (hasDom()) {
      window.removeEventListener('pointerdown', onWindowPointerCapture, true);
      window.removeEventListener('mousedown', onWindowPointerCapture, true);
      window.removeEventListener('mouseup', onWindowPointerCapture, true);
      window.removeEventListener('click', onWindowClickCapture, true);
      window.removeEventListener('contextmenu', onWindowContextMenuCapture, true);
      document.removeEventListener('pointerover', onGlobalPointerOver, true);
      document.removeEventListener('focusin', onGlobalFocusIn, true);
      document.removeEventListener('focusout', onGlobalFocusOut, true);
      document.documentElement?.removeEventListener?.('pointerleave', onDocumentPointerLeave);
      window.removeEventListener('keydown', onGlobalKeyDown, true);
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
      try { bodyObserver?.disconnect(); } catch {}
      bodyObserver = null;
      try { hoverCardObserver?.disconnect(); } catch {}
      hoverCardObserver = null;
      hoverCardRoot = null;
      for (const obs of portalSubObservers.values()) {
        try { obs.disconnect(); } catch {}
      }
      portalSubObservers.clear();
      removeInboxHost();
      for (const el of document.querySelectorAll('.pt-run-hc-title[data-fy1-hc-styled="1"]')) {
        const raw = el.getAttribute('data-fy1-raw-title');
        if (raw) el.textContent = raw;
        el.removeAttribute('data-fy1-hc-styled');
        el.removeAttribute('data-fy1-raw-title');
        el.removeAttribute('data-fy1-hc-sig');
      }
      for (const el of document.querySelectorAll('[data-fy1-palette-icon-hidden="1"]')) {
        el.removeAttribute('data-fy1-palette-icon-hidden');
      }
      for (const el of document.querySelectorAll('.fy1-rt-palette-more')) el.remove();
      for (const el of document.querySelectorAll('[data-fy1-palette-right="1"]')) {
        el.removeAttribute('data-fy1-palette-right');
      }
      for (const el of document.querySelectorAll('[data-fy1-hc-native-title="1"]')) {
        el.removeAttribute('data-fy1-hc-native-title');
      }
      for (const el of document.querySelectorAll('[data-testid="project-header-container"],[data-testid="section-header"]')) {
        clearProjectHeaderUi(el);
      }
      for (const el of document.querySelectorAll(`.${PROJ_ACTIONS_CLASS},.${PROJ_MUTED_BADGE_CLASS}`)) {
        removeOwnEl(el);
      }
      for (const el of document.querySelectorAll(`[${MUTED_DOT_ATTR}]`)) {
        el.removeAttribute(MUTED_DOT_ATTR);
      }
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
    autoMutedVersion.clear();
    inFlightAutoMute.clear();
    autoMuteCooldown.clear();
    lastSeenMarkedUnread.clear();
  }

  globalThis.__fy1AgyRetitleBridge = {
    version: VERSION,
    syncOverlay,
    drainPendingActions,
    listSummaries,
    getConversationSummary,
    applyTitle,
    computeInboxData,
    canonicalizeProjectKey,
    collectActiveRootIds,
    isConversationRunningOrWaiting,
    isProjectMuted,
    collectProjectUnreadEntries,
    computeAutoMuteTargets,
    reconcileOptimisticRead,
    listProjectUnread,
    markProjectRead,
    runAutoMutePass,
    renderProjectHeaders,
    dispose,
  };
})();
