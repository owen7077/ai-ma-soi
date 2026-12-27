'use strict';

(async function initApp() {
  const meta = await window.api.getMeta();
  let config = await window.api.getConfig();
  let state = await window.api.getState();
  let lobbyDraft = state.players.map((p) => ({ ...p }));
  let activeDmFilter = 'ALL';
  let activeNightCenterTab = 'ALL'; // 'ALL' | 'GUARD' | 'SEER' | 'WEREWOLF' | 'WITCH' | 'DAY_CHAT'
  let autoChatStatus = { running: false, busy: false };
  let typingInfo = null;
  let lastPublicMsgCount = 0;
  let lastDmCount = 0;
  let prevPhase = state.phase;
  let prevDayNumber = state.dayNumber;
  let prevTimeSlot = state.timeSlot || 'PRE_GAME';
  let phaseOverlayTimer = null;
  let spotlightTimer = null;

  // Track already-rendered message IDs so only brand-new messages animate with .msg-new
  const seenMsgIds = new Set((state.publicMessages || []).map((m) => m.id));

  // Keep user-opened inner thought boxes open across re-renders!
  const expandedThoughtIds = new Set();

  // Trust Graph UI state
  let trustFilter = 'ALL'; // 'ALL' | 'SUSPECT' | 'TRUST'
  let trustFocusedPlayerId = null;

  // Chat player filter, view mode, active room camera, parallel rooms, unread badges, dossier, CCTV & GM Note state
  const isMapFirstLayout = Boolean(
    (document.body && document.body.dataset.layout === 'map-first') ||
    document.getElementById('worldStage')
  );
  let chatFilterPlayerId = 'ALL';
  let activeChatView = isMapFirstLayout ? 'MAP' : 'CHAT'; // 'MAP' | 'CHAT' | 'TABLE'
  let activeRoomId = 'HALL';
  let parallelRoomsMode = true;
  const roomReadCounts = {};
  let pixelMapMounted = false;
  let editingGmNotePlayerId = null;
  let activeDossierPlayerId = null;
  let cctvTimer = null;
  let cctvSeconds = 0;
  let savedSurvivors = await window.api.getSavedSurvivors();

  const SPECIAL_PERSONA_IDS = new Set(['L_STYLE', 'SENKU_STYLE', 'FANG_YUAN', 'ZHUO_FAN']);
  const TIME_SLOT_ORDER = ['MORNING', 'NOON', 'AFTERNOON', 'EVENING'];
  const TIME_SLOT_LABELS = {
    MORNING: '🌅 Sáng',
    NOON: '☀️ Trưa',
    AFTERNOON: '🌤️ Chiều',
    EVENING: '🌇 Tối (Họp Sảnh)'
  };
  const FACILITY_ROOMS_FALLBACK = [
    { id: 'HALL', name: 'Phòng Sảnh', shortName: 'Sảnh', emoji: '🏛️', color: '#38bdf8' },
    { id: 'MEDBAY', name: 'Phòng Y tế', shortName: 'Y tế', emoji: '🏥', color: '#10b981' },
    { id: 'CAFETERIA', name: 'Phòng Ăn', shortName: 'Phòng Ăn', emoji: '🍽️', color: '#f59e0b' },
    { id: 'ARCHIVE', name: 'Phòng Hồ sơ', shortName: 'Hồ sơ', emoji: '📚', color: '#a855f7' },
    { id: 'STORAGE', name: 'Phòng Kho', shortName: 'Kho', emoji: '📦', color: '#f97316' },
    { id: 'GENERATOR', name: 'Phòng Máy phát', shortName: 'Máy phát', emoji: '⚡', color: '#eab308' }
  ];

  function getFacilityRooms() {
    if (meta && meta.rooms) {
      const list = Array.isArray(meta.rooms) ? meta.rooms : Object.values(meta.rooms);
      if (list.length > 0) {
        return list.map((r) => ({
          id: r.id,
          name: r.name || r.shortName || r.id,
          shortName: r.shortName || (r.name ? r.name.replace(/^Phòng\s+/i, '') : r.id),
          emoji: r.emoji || '🚪',
          color: r.color || '#38bdf8'
        }));
      }
    }
    return FACILITY_ROOMS_FALLBACK;
  }

  function getRoomById(roomId) {
    const rooms = getFacilityRooms();
    return rooms.find((r) => r.id === roomId) || rooms[0];
  }

  function isSplitRoomTime() {
    return state.phase === 'DAY' && ['MORNING', 'NOON', 'AFTERNOON'].includes(state.timeSlot);
  }

  function getActiveRoomFilter() {
    return isSplitRoomTime() ? activeRoomId : null;
  }

  function getTypingPlayerIds() {
    if (!typingInfo) return [];
    if (Array.isArray(typingInfo.playerIds) && typingInfo.playerIds.length > 0) {
      return typingInfo.playerIds;
    }
    return typingInfo.playerId ? [typingInfo.playerId] : [];
  }

  function isPlayerTyping(playerId) {
    return getTypingPlayerIds().includes(playerId);
  }

  function getRoomMessageCount(roomId) {
    const msgs = state.publicMessages || [];
    let count = 0;
    for (const m of msgs) {
      if (m.roomId === roomId) count += 1;
    }
    return count;
  }

  function markRoomRead(roomId) {
    if (!roomId) return;
    roomReadCounts[roomId] = getRoomMessageCount(roomId);
  }

  function resetRoomReadCounts() {
    dialogue.close();
    previousView = null;
    cameraBack.hidden = true;
    setPin(null);
    for (const r of getFacilityRooms()) {
      roomReadCounts[r.id] = getRoomMessageCount(r.id);
    }
  }

  function computeUnreadByRoom() {
    const unreadByRoom = {};
    const split = isSplitRoomTime();
    for (const r of getFacilityRooms()) {
      if (!split) {
        unreadByRoom[r.id] = 0;
        continue;
      }
      const total = getRoomMessageCount(r.id);
      if (r.id === activeRoomId) {
        roomReadCounts[r.id] = total;
        unreadByRoom[r.id] = 0;
      } else {
        const read = roomReadCounts[r.id] || 0;
        unreadByRoom[r.id] = Math.max(0, total - read);
      }
    }
    return unreadByRoom;
  }

  const STAMP_CYCLE = ['', 'TARGET', 'SUSPECT', 'ALLY', 'DANGER'];
  const STAMP_META = {
    TARGET: { emoji: '🎯', label: 'Mục tiêu' },
    SUSPECT: { emoji: '❓', label: 'Nghi vấn' },
    ALLY: { emoji: '🤝', label: 'Đồng minh' },
    DANGER: { emoji: '⚠️', label: 'Nguy hiểm' }
  };

  const els = {
    phaseBadge: document.getElementById('phaseBadge'),
    tokenPill: document.getElementById('tokenPill'),
    tokenPillText: document.getElementById('tokenPillText'),
    providerPill: document.getElementById('providerPill'),
    providerPillText: document.getElementById('providerPillText'),
    toggleRevealRoles: document.getElementById('toggleRevealRoles'),
    toggleInnerThoughts: document.getElementById('toggleInnerThoughts'),
    compactDialogue: document.getElementById('compactDialogue'),
    dialoguePortrait: document.getElementById('dialoguePortrait'),
    dialogueName: document.getElementById('dialogueName'),
    dialoguePage: document.getElementById('dialoguePage'),
    dialogueText: document.getElementById('dialogueText'),
    btnCloseDialogue: document.getElementById('btnCloseDialogue'),
    btnTrustGraph: document.getElementById('btnTrustGraph'),
    btnCaseTimeline: document.getElementById('btnCaseTimeline'),
    btnHallOfFame: document.getElementById('btnHallOfFame'),
    btnLoadGame: document.getElementById('btnLoadGame'),
    btnSaveGame: document.getElementById('btnSaveGame'),
    btnExportMd: document.getElementById('btnExportMd'),
    btnSettings: document.getElementById('btnSettings'),
    btnBackToLobby: document.getElementById('btnBackToLobby'),
    btnAppearance: document.getElementById('btnAppearance'),
    appearancePopover: document.getElementById('appearancePopover'),
    btnToggleFocusMode: document.getElementById('btnToggleFocusMode'),
    btnToggleCctvMode: document.getElementById('btnToggleCctvMode'),
    cctvHud: document.getElementById('cctvHud'),
    cctvRecTime: document.getElementById('cctvRecTime'),
    phaseOverlay: document.getElementById('phaseOverlay'),
    phaseOverlayTitle: document.getElementById('phaseOverlayTitle'),
    phaseOverlaySub: document.getElementById('phaseOverlaySub'),
    spotlightOverlay: document.getElementById('spotlightOverlay'),
    spotlightBadge: document.getElementById('spotlightBadge'),
    spotlightAvatar: document.getElementById('spotlightAvatar'),
    spotlightTitle: document.getElementById('spotlightTitle'),
    spotlightSub: document.getElementById('spotlightSub'),
    toast: document.getElementById('toast'),

    lobbyView: document.getElementById('lobbyView'),
    lobbyCountTitle: document.getElementById('lobbyCountTitle'),
    lobbyPlayerCount: document.getElementById('lobbyPlayerCount'),
    autoSaveBanner: document.getElementById('autoSaveBanner'),
    autoSaveInfo: document.getElementById('autoSaveInfo'),
    btnResumeAutoSave: document.getElementById('btnResumeAutoSave'),
    btnDismissAutoSave: document.getElementById('btnDismissAutoSave'),
    lobbySummaryBar: document.getElementById('lobbySummaryBar'),
    lobbyPlayersBody: document.getElementById('lobbyPlayersBody'),
    btnLoadSurvivors: document.getElementById('btnLoadSurvivors'),
    btnRandomizeLobby: document.getElementById('btnRandomizeLobby'),
    btnStartGame: document.getElementById('btnStartGame'),

    gameView: document.getElementById('gameView'),
    worldStage: document.getElementById('worldStage'),
    drawerPlayersToggle: document.getElementById('drawerPlayersToggle'),
    drawerChatToggle: document.getElementById('drawerChatToggle'),
    drawerGmToggle: document.getElementById('drawerGmToggle'),
    playersDrawer: document.getElementById('playersDrawer'),
    chatDrawer: document.getElementById('chatDrawer'),
    gmDrawer: document.getElementById('gmDrawer'),
    btnDrawerPlayers: document.getElementById('btnDrawerPlayers'),
    btnDrawerChat: document.getElementById('btnDrawerChat'),
    btnDrawerGm: document.getElementById('btnDrawerGm'),
    aliveCount: document.getElementById('aliveCount'),
    totalPlayersCount: document.getElementById('totalPlayersCount'),
    playersList: document.getElementById('playersList'),
    chatRoomTitle: document.getElementById('chatRoomTitle'),
    chatRoomSubtitle: document.getElementById('chatRoomSubtitle'),
    nightBannerPill: document.getElementById('nightBannerPill'),
    centerNightTabs: document.getElementById('centerNightTabs'),
    roomTabsBar: document.getElementById('roomTabsBar'),
    eveningHallBanner: document.getElementById('eveningHallBanner'),
    miniStage: document.getElementById('miniStage'),
    chatFilterBar: document.getElementById('chatFilterBar'),
    chatPlayerFilter: document.getElementById('chatPlayerFilter'),
    btnClearChatFilter: document.getElementById('btnClearChatFilter'),
    chatFilterCount: document.getElementById('chatFilterCount'),
    chatViewToggle: document.getElementById('chatViewToggle'),
    publicChatFeed: document.getElementById('publicChatFeed'),
    facilityMapView: document.getElementById('facilityMapView'),
    pixelMapCanvas: document.getElementById('pixelMapCanvas'),
    roundTableView: document.getElementById('roundTableView'),
    centerDmFeed: document.getElementById('centerDmFeed'),
    typingBar: document.getElementById('typingBar'),
    typingText: document.getElementById('typingText'),
    gmPublicForm: document.getElementById('gmPublicForm'),
    gmPublicInput: document.getElementById('gmPublicInput'),
    centerGmDmForm: document.getElementById('centerGmDmForm'),
    centerGmDmRoleSelect: document.getElementById('centerGmDmRoleSelect'),
    centerGmDmInput: document.getElementById('centerGmDmInput'),

    hunterShotBanner: document.getElementById('hunterShotBanner'),
    hunterShotInfo: document.getElementById('hunterShotInfo'),
    btnRunHunterShot: document.getElementById('btnRunHunterShot'),

    preGameControls: document.getElementById('preGameControls'),
    btnPreAutoChat: document.getElementById('btnPreAutoChat'),
    btnPrePauseChat: document.getElementById('btnPrePauseChat'),
    btnPreNextTurn: document.getElementById('btnPreNextTurn'),
    btnPreOpenInception: document.getElementById('btnPreOpenInception'),
    btnOpenAnnounceModal: document.getElementById('btnOpenAnnounceModal'),

    dayControls: document.getElementById('dayControls'),
    timeSlotBar: document.getElementById('timeSlotBar'),
    btnAdvanceTimeSlot: document.getElementById('btnAdvanceTimeSlot'),
    btnParallelRooms: document.getElementById('btnParallelRooms'),
    btnAutoChat: document.getElementById('btnAutoChat'),
    btnPauseChat: document.getElementById('btnPauseChat'),
    btnNextTurn: document.getElementById('btnNextTurn'),
    btnOpenInception: document.getElementById('btnOpenInception'),
    btnRunVote: document.getElementById('btnRunVote'),
    btnStartNight: document.getElementById('btnStartNight'),

    nightControls: document.getElementById('nightControls'),
    btnCallGuard: document.getElementById('btnCallGuard'),
    btnCallWolf: document.getElementById('btnCallWolf'),
    btnCallWitch: document.getElementById('btnCallWitch'),
    btnCallSeer: document.getElementById('btnCallSeer'),
    statusGuard: document.getElementById('statusGuard'),
    statusWolf: document.getElementById('statusWolf'),
    statusWitch: document.getElementById('statusWitch'),
    statusSeer: document.getElementById('statusSeer'),
    btnRunAllNight: document.getElementById('btnRunAllNight'),
    nightSummaryCard: document.getElementById('nightSummaryCard'),
    btnOpenResolveNight: document.getElementById('btnOpenResolveNight'),

    endedControls: document.getElementById('endedControls'),
    winnerBanner: document.getElementById('winnerBanner'),
    btnOpenDebrief: document.getElementById('btnOpenDebrief'),
    btnStartNextSeason: document.getElementById('btnStartNextSeason'),
    btnEndedLobby: document.getElementById('btnEndedLobby'),

    sidebarDmSection: document.getElementById('sidebarDmSection'),
    dmTabs: document.getElementById('dmTabs'),
    dmFeed: document.getElementById('dmFeed'),
    gmDmForm: document.getElementById('gmDmForm'),
    gmDmRoleSelect: document.getElementById('gmDmRoleSelect'),
    gmDmInput: document.getElementById('gmDmInput'),

    settingsModal: document.getElementById('settingsModal'),
    cfgProvider: document.getElementById('cfgProvider'),
    cfgGeminiFields: document.getElementById('cfgGeminiFields'),
    cfgGeminiKey: document.getElementById('cfgGeminiKey'),
    cfgGeminiModel: document.getElementById('cfgGeminiModel'),
    cfgGeminiGeniusModel: document.getElementById('cfgGeminiGeniusModel'),
    btnLoadGeminiModels: document.getElementById('btnLoadGeminiModels'),
    geminiModelsList: document.getElementById('geminiModelsList'),
    cfgOpenRouterFields: document.getElementById('cfgOpenRouterFields'),
    cfgOpenRouterKey: document.getElementById('cfgOpenRouterKey'),
    cfgOpenRouterModel: document.getElementById('cfgOpenRouterModel'),
    cfgOpenRouterGeniusModel: document.getElementById('cfgOpenRouterGeniusModel'),
    cfgOpenRouterBaseUrl: document.getElementById('cfgOpenRouterBaseUrl'),
    btnLoadOpenRouterModels: document.getElementById('btnLoadOpenRouterModels'),
    openRouterModelsList: document.getElementById('openRouterModelsList'),
    cfgDemoNotice: document.getElementById('cfgDemoNotice'),
    cfgTurnDelay: document.getElementById('cfgTurnDelay'),
    cfgDelayLabel: document.getElementById('cfgDelayLabel'),
    testResultBox: document.getElementById('testResultBox'),
    btnTestConn: document.getElementById('btnTestConn'),
    btnSaveSettings: document.getElementById('btnSaveSettings'),

    trustModal: document.getElementById('trustModal'),
    trustSvgWrap: document.getElementById('trustSvgWrap'),
    trustDetailBar: document.getElementById('trustDetailBar'),
    btnTrustClearFocus: document.getElementById('btnTrustClearFocus'),

    whisperModal: document.getElementById('whisperModal'),
    whisperFromSelect: document.getElementById('whisperFromSelect'),
    whisperToSelect: document.getElementById('whisperToSelect'),
    whisperHintInput: document.getElementById('whisperHintInput'),
    btnWhisperRandomPair: document.getElementById('btnWhisperRandomPair'),
    btnConfirmWhisper: document.getElementById('btnConfirmWhisper'),

    debriefModal: document.getElementById('debriefModal'),
    debriefSummary: document.getElementById('debriefSummary'),
    debriefRoster: document.getElementById('debriefRoster'),
    debriefPlayerSelect: document.getElementById('debriefPlayerSelect'),
    debriefQuestionInput: document.getElementById('debriefQuestionInput'),
    btnRunInterview: document.getElementById('btnRunInterview'),
    debriefInterviewsFeed: document.getElementById('debriefInterviewsFeed'),
    btnDebriefExportMd: document.getElementById('btnDebriefExportMd'),

    announceModal: document.getElementById('announceModal'),
    announceCustomInput: document.getElementById('announceCustomInput'),
    btnConfirmAnnounce: document.getElementById('btnConfirmAnnounce'),

    voteModal: document.getElementById('voteModal'),
    voteTallyList: document.getElementById('voteTallyList'),
    btnRunDefense: document.getElementById('btnRunDefense'),
    voteLynchSelect: document.getElementById('voteLynchSelect'),
    voteLastWordsCheck: document.getElementById('voteLastWordsCheck'),
    btnConfirmLynch: document.getElementById('btnConfirmLynch'),

    resolveNightModal: document.getElementById('resolveNightModal'),
    resolveNightDetails: document.getElementById('resolveNightDetails'),
    resolveDeathCheckboxes: document.getElementById('resolveDeathCheckboxes'),
    resolveAnnouncementInput: document.getElementById('resolveAnnouncementInput'),
    btnConfirmResolveNight: document.getElementById('btnConfirmResolveNight'),

    gmNoteModal: document.getElementById('gmNoteModal'),
    gmNoteModalTitle: document.getElementById('gmNoteModalTitle'),
    gmNoteInput: document.getElementById('gmNoteInput'),
    btnClearGmNote: document.getElementById('btnClearGmNote'),
    btnSaveGmNote: document.getElementById('btnSaveGmNote'),

    duelModal: document.getElementById('duelModal'),
    duelFighterASelect: document.getElementById('duelFighterASelect'),
    duelFighterBSelect: document.getElementById('duelFighterBSelect'),
    duelTopicInput: document.getElementById('duelTopicInput'),
    btnStartDuel: document.getElementById('btnStartDuel'),
    duelArena: document.getElementById('duelArena'),
    duelTurnsFeed: document.getElementById('duelTurnsFeed'),

    dossierModal: document.getElementById('dossierModal'),
    dossierModalTitle: document.getElementById('dossierModalTitle'),
    dossierModalBody: document.getElementById('dossierModalBody'),

    timelineModal: document.getElementById('timelineModal'),
    timelineBoard: document.getElementById('timelineBoard'),

    inceptionModal: document.getElementById('inceptionModal'),
    inceptionPlayerSelect: document.getElementById('inceptionPlayerSelect'),
    inceptionTextInput: document.getElementById('inceptionTextInput'),
    btnConfirmInception: document.getElementById('btnConfirmInception'),

    hallOfFameModal: document.getElementById('hallOfFameModal'),
    hofContent: document.getElementById('hofContent'),
    btnClearHof: document.getElementById('btnClearHof')
  };

  let toastTimer = null;
  function showToast(message, isInfo = false) {
    els.toast.textContent = message;
    els.toast.classList.toggle('info', isInfo);
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 5000);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderAvatar(name, occupation, opts = {}) {
    if (window.Avatars && typeof window.Avatars.renderAvatarSvg === 'function') {
      return window.Avatars.renderAvatarSvg(name, occupation, opts);
    }
    return '';
  }

  function formatCctvTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function syncCctvTimer(enabled) {
    if (enabled) {
      if (!cctvTimer) {
        if (els.cctvRecTime) els.cctvRecTime.textContent = formatCctvTime(cctvSeconds);
        cctvTimer = setInterval(() => {
          cctvSeconds += 1;
          if (els.cctvRecTime) els.cctvRecTime.textContent = formatCctvTime(cctvSeconds);
        }, 1000);
      }
    } else if (cctvTimer) {
      clearInterval(cctvTimer);
      cctvTimer = null;
    }
  }

  function getDrawerPair(name) {
    if (name === 'players') {
      return { input: els.drawerPlayersToggle, drawer: els.playersDrawer, trigger: els.btnDrawerPlayers };
    }
    if (name === 'chat') {
      return { input: els.drawerChatToggle, drawer: els.chatDrawer, trigger: els.btnDrawerChat };
    }
    if (name === 'gm') {
      return { input: els.drawerGmToggle, drawer: els.gmDrawer, trigger: els.btnDrawerGm };
    }
    return null;
  }

  function isDrawerOpen(name) {
    const pair = getDrawerPair(name);
    if (!pair) return false;
    if (pair.input) return Boolean(pair.input.checked);
    return Boolean(pair.drawer && pair.drawer.classList.contains('is-open'));
  }

  function scrollActiveChatFeedToBottom() {
    requestAnimationFrame(() => {
      if (state.phase === 'NIGHT' && activeNightCenterTab !== 'DAY_CHAT') {
        if (els.centerDmFeed) els.centerDmFeed.scrollTop = els.centerDmFeed.scrollHeight;
      } else if (els.publicChatFeed) {
        els.publicChatFeed.scrollTop = els.publicChatFeed.scrollHeight;
      }
    });
  }

  const deckPlay = document.getElementById('deckPlay');
  const deckNext = document.getElementById('deckNext');
  const deckPhase = document.getElementById('deckPhase');
  const deckNews = document.getElementById('deckNews');

  const recentEvents = document.getElementById('recentEvents');
  const cameraBack = document.getElementById('cameraBack');
  const pinRoom = document.getElementById('pinRoom');
  let previousView = null;
  let pinnedRoom = null;

  function setPin(roomId) {
    pinnedRoom = roomId;
    pinRoom.setAttribute('aria-pressed', String(Boolean(roomId)));
    pinRoom.textContent = roomId ? 'Bỏ ghim' : 'Ghim phòng';
    if (roomId) window.PixelMap.focusRoom(roomId);
  }

  pinRoom.addEventListener('click', () => {
    activeChatView = 'MAP';
    syncCenterNightView();
    renderFacilityMapView();
    setPin(pinnedRoom ? null : activeRoomId);
  });

  cameraBack.addEventListener('click', () => {
    if (!previousView) return;
    const { camera, roomId, drawer, view, nightTab, filter, pin } = previousView;
    previousView = null;
    cameraBack.hidden = true;
    closeAllDrawers();
    activeRoomId = roomId;
    activeChatView = view;
    activeNightCenterTab = nightTab;
    chatFilterPlayerId = filter;
    if (drawer) setDrawerOpen(drawer, true);
    renderAll();
    setPin(pin);
    const map = window.PixelMap;
    const opts = { zoom: camera.targetZoom };
    if (camera.followEnabled) map.setFollowMode(true);
    else if (camera.focusedRoomId) map.focusRoom(camera.focusedRoomId, opts);
    else if (camera.focusedPlayerId) map.focusPlayer(camera.focusedPlayerId, opts);
    else if (camera.mode === 'overview') map.resetCamera();
    else map.panTo(camera.targetX, camera.targetY, opts);
  });

  function renderCommandDeck() {
    const preGame = state.phase === 'PRE_GAME';
    const day = state.phase === 'DAY';
    const running = autoChatStatus.running;
    let phaseTarget = 'btnOpenAnnounceModal';
    if (day) {
      phaseTarget = state.timeSlot === 'EVENING' ? 'btnRunVote' : 'btnAdvanceTimeSlot';
      if (state.pendingHunterShot) phaseTarget = 'btnRunHunterShot';
    } else if (state.phase === 'NIGHT') {
      const night = state.currentNight;
      phaseTarget = night.guardDone && night.seerDone && night.wolfDone && night.witchDone
        ? 'btnOpenResolveNight' : 'btnRunAllNight';
    }
    const controls = [
      [deckPlay, preGame || day, preGame
        ? (running ? 'btnPrePauseChat' : 'btnPreAutoChat')
        : (running ? 'btnPauseChat' : 'btnAutoChat')],
      [deckNext, preGame || day, preGame ? 'btnPreNextTurn' : 'btnNextTurn'],
      [deckPhase, preGame || day || state.phase === 'NIGHT', phaseTarget]
    ];
    for (const [button, visible, targetId] of controls) {
      const target = document.getElementById(targetId);
      button.hidden = !visible;
      button.dataset.target = targetId;
      button.disabled = target.disabled;
      button.textContent = target.textContent;
      if (button === deckPlay) button.textContent = running ? 'Ⅱ Dừng' : '▶ Chạy';
      if (button === deckNext) button.textContent = 'Lượt tiếp';
      if (targetId === 'btnOpenAnnounceModal') button.textContent = 'Công bố luật';
      if (targetId === 'btnAdvanceTimeSlot') button.textContent = 'Sang ' + ({ MORNING: 'trưa', NOON: 'chiều', AFTERNOON: 'tối' }[state.timeSlot] || 'tối');
    }
    const events = (state.caseTimeline || []).slice(-8).reverse();
    const news = document.getElementById('newsToggle');
    news.textContent = 'Tin mới' + (events.length ? ' · ' + events.length : '');
    news.title = events[0]?.title || 'Chưa có sự kiện';
    if (recentEvents.dataset.latest === (events[0]?.id || 'empty')) return;
    recentEvents.dataset.latest = events[0]?.id || 'empty';
    recentEvents.replaceChildren();
    if (!events.length) recentEvents.textContent = 'Chưa có sự kiện';
    for (const item of events) {
      const button = document.createElement('button');
      button.textContent = [item.title, item.detail].filter(Boolean).join(' · ');
      button.title = [item.title, item.detail].filter(Boolean).join(' · ');
      button.addEventListener('click', () => {
        if (item.msgId) jumpToPublicMessage(item.msgId);
        else els.btnCaseTimeline.click();
      });
      recentEvents.append(button);
    }
  }

  for (const button of [deckPlay, deckNext, deckPhase]) {
    button.addEventListener('click', () => document.getElementById(button.dataset.target)?.click());
  }
  deckNews.addEventListener('click', () => els.btnCaseTimeline.click());

  function syncDrawerVisualState(name) {
    const pair = getDrawerPair(name);
    if (!pair) return;
    const open = isDrawerOpen(name);
    if (open) {
      for (const other of ['players', 'chat', 'gm']) {
        if (other !== name && isDrawerOpen(other)) setDrawerOpen(other, false);
      }
    }
    if (pair.drawer) pair.drawer.classList.toggle('is-open', open);
    if (pair.trigger) {
      pair.trigger.classList.toggle('active', open);
      pair.trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    document.body.classList.toggle(`drawer-${name}-open`, open);
  }

  function syncAllDrawers() {
    syncDrawerVisualState('players');
    syncDrawerVisualState('chat');
    syncDrawerVisualState('gm');
  }

  function setDrawerOpen(name, open) {
    const pair = getDrawerPair(name);
    if (!pair) return;
    const next = Boolean(open);
    if (pair.input) pair.input.checked = next;
    else if (pair.drawer) pair.drawer.classList.toggle('is-open', next);
    syncDrawerVisualState(name);
    if (name === 'chat' && next) {
      scrollActiveChatFeedToBottom();
    } else if (name === 'chat' && !next && isMapFirstLayout && activeChatView === 'CHAT') {
      activeChatView = 'MAP';
      syncCenterNightView();
    }
  }

  function closeAllDrawers() {
    setDrawerOpen('players', false);
    setDrawerOpen('chat', false);
    setDrawerOpen('gm', false);
  }

  function hasAnyOpenDrawer() {
    return isDrawerOpen('players') || isDrawerOpen('chat') || isDrawerOpen('gm');
  }

  function applyAppearance() {
    const theme = config.uiTheme || 'noir';
    const font = config.uiFontSize || 'md';
    const focus = Boolean(config.focusMode);
    const cctv = Boolean(config.cctvMode);
    document.body.dataset.theme = theme;
    document.body.dataset.font = font;
    document.body.classList.toggle('focus-mode', focus);
    document.body.classList.toggle('cctv-mode', cctv);
    if (els.cctvHud) els.cctvHud.classList.toggle('hidden', !cctv);
    syncCctvTimer(cctv);

    if (els.appearancePopover) {
      els.appearancePopover.querySelectorAll('[data-set-theme]').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-set-theme') === theme);
      });
      els.appearancePopover.querySelectorAll('[data-set-font]').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-set-font') === font);
      });
    }
    if (els.btnToggleFocusMode) {
      els.btnToggleFocusMode.classList.toggle('active', focus);
      els.btnToggleFocusMode.textContent = isMapFirstLayout
        ? (focus ? '⤡ Hiện lại HUD & Ngăn kéo' : '⤢ Tập trung bản đồ')
        : (focus ? '⤡ Thoát chế độ tập trung' : '⤢ Tập trung khung chat');
    }
    if (els.btnToggleCctvMode) {
      els.btnToggleCctvMode.classList.toggle('active', cctv);
      els.btnToggleCctvMode.textContent = cctv ? '📹 Tắt chế độ CCTV' : '📹 Chế độ CCTV';
    }
  }

  let transitionSequenceTimer = null;
  let transitionSequenceId = 0;

  function hidePhaseOverlay() {
    transitionSequenceId += 1;
    clearTimeout(transitionSequenceTimer);
    transitionSequenceTimer = null;
    clearTimeout(phaseOverlayTimer);
    phaseOverlayTimer = null;
    if (!els.phaseOverlay) return;
    els.phaseOverlay.classList.remove('show');
    els.phaseOverlay.style.pointerEvents = 'none';
    els.phaseOverlay.style.cursor = '';
    els.phaseOverlay.style.animationDuration = '';
  }

  function renderPhaseOverlayFrame(title, sub, duration, seqId) {
    if (!els.phaseOverlay || seqId !== transitionSequenceId) return;
    els.phaseOverlayTitle.textContent = title || '';
    els.phaseOverlaySub.textContent = sub || '';
    els.phaseOverlay.style.pointerEvents = 'auto';
    els.phaseOverlay.style.cursor = 'pointer';
    els.phaseOverlay.style.animationDuration = `${duration}ms`;
    els.phaseOverlay.classList.remove('show');
    void els.phaseOverlay.offsetWidth;
    els.phaseOverlay.classList.add('show');
    clearTimeout(phaseOverlayTimer);
    phaseOverlayTimer = setTimeout(() => {
      if (seqId !== transitionSequenceId) return;
      els.phaseOverlay.classList.remove('show');
      els.phaseOverlay.style.pointerEvents = 'none';
      els.phaseOverlay.style.cursor = '';
      els.phaseOverlay.style.animationDuration = '';
    }, duration);
  }

  function showPhaseOverlay(title, sub = '', duration = 1600) {
    hidePhaseOverlay();
    if (!els.phaseOverlay) return;
    const seqId = transitionSequenceId;
    renderPhaseOverlayFrame(title, sub, duration, seqId);
  }

  function playTransitionSequence(stages, stageDuration = 2000) {
    hidePhaseOverlay();
    if (!els.phaseOverlay || !Array.isArray(stages) || stages.length === 0) return;
    const seqId = transitionSequenceId;
    const capturedStages = stages.map(([title, sub, duration]) => ({
      title: String(title || ''),
      sub: String(sub || ''),
      duration: Number(duration) || stageDuration
    }));
    let index = 0;
    const next = () => {
      if (seqId !== transitionSequenceId || index >= capturedStages.length) return;
      const stage = capturedStages[index++];
      const subText = stage.sub ? `${stage.sub} · Bấm để bỏ qua` : 'Bấm để bỏ qua';
      renderPhaseOverlayFrame(stage.title, subText, stage.duration, seqId);
      if (index < capturedStages.length) {
        transitionSequenceTimer = setTimeout(next, stage.duration);
      }
    };
    next();
  }

  if (els.phaseOverlay) {
    els.phaseOverlay.addEventListener('click', () => {
      hidePhaseOverlay();
    });
  }

  function hideSpotlight() {
    if (!els.spotlightOverlay) return;
    els.spotlightOverlay.classList.remove('show');
    els.spotlightOverlay.classList.add('hidden');
    clearTimeout(spotlightTimer);
    spotlightTimer = null;
  }

  function showSpotlight({ badge = '', title = '', sub = '', avatarHtml = '', kind = 'defense' }) {
    if (!els.spotlightOverlay) return;
    els.spotlightOverlay.dataset.kind = kind;
    els.spotlightBadge.textContent = badge;
    els.spotlightAvatar.innerHTML = avatarHtml || '';
    els.spotlightAvatar.classList.toggle('hidden', !avatarHtml);
    els.spotlightTitle.textContent = title;
    els.spotlightSub.textContent = sub;
    els.spotlightOverlay.classList.remove('hidden');
    requestAnimationFrame(() => {
      els.spotlightOverlay.classList.add('show');
    });
    clearTimeout(spotlightTimer);
    spotlightTimer = setTimeout(hideSpotlight, 3200);
  }

  function renderThoughtToggleBtn(itemId, thought, thoughtDetail) {
    if (!thoughtDetail && !thought) return '';
    const isOpen = els.toggleInnerThoughts.checked || expandedThoughtIds.has(itemId);
    return `<button type="button" class="thought-icon-btn ${isOpen ? 'active' : ''}" data-toggle-thought="${escapeHtml(itemId)}" title="${isOpen ? 'Ẩn nội tâm' : 'Xem nội tâm (Cảm xúc · Phân tích · Mục đích)'}">🧠</button>`;
  }

  function renderThoughtBox(itemId, thought, thoughtDetail) {
    if (!thoughtDetail && !thought) return '';
    const isOpen = els.toggleInnerThoughts.checked || expandedThoughtIds.has(itemId);
    if (!isOpen) return '';

    let innerHtml = '';
    if (thoughtDetail && (thoughtDetail.emotion || thoughtDetail.analysis || thoughtDetail.intent)) {
      const rows = [];
      if (thoughtDetail.emotion) {
        rows.push(`<div class="thought-row"><span class="thought-label emotion">💓 Cảm xúc:</span>${escapeHtml(thoughtDetail.emotion)}</div>`);
      }
      if (thoughtDetail.analysis) {
        rows.push(`<div class="thought-row"><span class="thought-label analysis">🔍 Phân tích:</span>${escapeHtml(thoughtDetail.analysis)}</div>`);
      }
      if (thoughtDetail.intent) {
        rows.push(`<div class="thought-row"><span class="thought-label intent">🎯 Mục đích:</span>${escapeHtml(thoughtDetail.intent)}</div>`);
      }
      innerHtml = `<div class="thought-grid">${rows.join('')}</div>`;
    } else {
      innerHtml = `<p>${escapeHtml(thought)}</p>`;
    }

    return `<div class="thought-panel" data-thought-panel="${escapeHtml(itemId)}">${innerHtml}</div>`;
  }

  // Click handler for compact 🧠 icon button on any message/DM/interview
  function attachThoughtToggleTracker(container) {
    container.addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('[data-toggle-thought]');
      if (!btn) return;
      const id = btn.getAttribute('data-toggle-thought');
      if (!id) return;
      if (expandedThoughtIds.has(id)) {
        expandedThoughtIds.delete(id);
      } else {
        expandedThoughtIds.add(id);
      }
      if (container === els.publicChatFeed) renderPublicChat();
      else if (container === els.centerDmFeed || container === els.dmFeed) renderDmFeeds();
      else if (container === els.debriefInterviewsFeed) renderDebriefModal();
      else if (container === els.duelTurnsFeed) renderDuelModal();
      else if (container === els.roundTableView) renderRoundTableView();
    });
  }
  attachThoughtToggleTracker(els.publicChatFeed);
  attachThoughtToggleTracker(els.centerDmFeed);
  attachThoughtToggleTracker(els.dmFeed);
  attachThoughtToggleTracker(els.debriefInterviewsFeed);
  if (els.duelTurnsFeed) attachThoughtToggleTracker(els.duelTurnsFeed);
  if (els.roundTableView) attachThoughtToggleTracker(els.roundTableView);

  function updateProviderPill() {
    if (config.provider === 'demo') {
      els.providerPillText.textContent = 'Demo Offline v6.5';
      els.providerPill.classList.remove('warn');
      return;
    }
    if (config.provider === 'gemini') {
      const hasKey = Boolean((config.geminiApiKey || '').trim());
      const genius = (config.geminiGeniusModel || '').trim();
      els.providerPillText.textContent = hasKey
        ? `Gemini · ${config.geminiModel}${genius ? ` / ${genius}` : ''}`
        : 'Gemini · Chưa nhập Key';
      els.providerPill.classList.toggle('warn', !hasKey);
      return;
    }
    const hasKey = Boolean((config.openrouterApiKey || '').trim());
    const genius = (config.openrouterGeniusModel || '').trim();
    els.providerPillText.textContent = hasKey
      ? `API · ${config.openrouterModel}${genius ? ` / ${genius}` : ''}`
      : 'Custom API · Chưa nhập Key';
    els.providerPill.classList.toggle('warn', !hasKey);
  }

  function updateTokenPill() {
    const u = state.tokenUsage || { promptTokens: 0, completionTokens: 0, totalTokens: 0, requests: 0 };
    const isLobby = state.phase === 'LOBBY';
    els.tokenPill.classList.toggle('hidden', isLobby);
    els.tokenPillText.textContent = `${u.totalTokens.toLocaleString('en-US')} tok`;
    els.tokenPill.title = `Prompt: ${u.promptTokens.toLocaleString('en-US')} · Completion: ${u.completionTokens.toLocaleString('en-US')} · ${u.requests} lượt gọi`;
  }

  function renderLobby() {
    els.btnLoadSurvivors.classList.toggle('hidden', !savedSurvivors || savedSurvivors.length === 0);
    if (els.lobbyCountTitle) els.lobbyCountTitle.textContent = String(lobbyDraft.length);
    if (els.lobbyPlayerCount && [10, 11, 12, 13].includes(lobbyDraft.length)) {
      els.lobbyPlayerCount.value = String(lobbyDraft.length);
    }

    const counts = { WEREWOLF: 0, GUARD: 0, SEER: 0, WITCH: 0, HUNTER: 0, JESTER: 0, VILLAGER: 0 };
    lobbyDraft.forEach((p) => {
      counts[p.role] = (counts[p.role] || 0) + 1;
    });

    const vetCount = lobbyDraft.filter((p) => (p.survivedSeasons || 0) > 0).length;
    const secretCount = lobbyDraft.filter((p) => (p.personalSecret || '').trim()).length;

    els.lobbySummaryBar.innerHTML = `
      <span class="summary-chip ${counts.WEREWOLF === 0 ? 'warn' : ''}">🐺 Ma Sói: ${counts.WEREWOLF}</span>
      <span class="summary-chip">🛡️ Bảo vệ: ${counts.GUARD}</span>
      <span class="summary-chip">🔮 Tiên tri: ${counts.SEER}</span>
      <span class="summary-chip">🧪 Phù thủy: ${counts.WITCH}</span>
      <span class="summary-chip">🔫 Thợ săn: ${counts.HUNTER}</span>
      <span class="summary-chip">🃏 Jester: ${counts.JESTER}</span>
      <span class="summary-chip">🧑 Dân thường: ${counts.VILLAGER}</span>
      <span class="summary-chip">🔒 Có bí mật riêng: ${secretCount}</span>
      ${vetCount > 0 ? `<span class="summary-chip badge-vet">🏅 Cựu binh mùa trước: ${vetCount}</span>` : ''}
    `;

    els.lobbyPlayersBody.innerHTML = lobbyDraft.map((p, idx) => {
      const roleOptions = Object.values(meta.roles).map((r) =>
        `<option value="${r.id}" ${p.role === r.id ? 'selected' : ''}>${r.emoji} ${r.name}</option>`
      ).join('');
      const cogOptions = Object.values(meta.cognitiveProfiles).map((c) =>
        `<option value="${c.id}" ${p.cognitiveProfile === c.id ? 'selected' : ''}>${c.emoji} ${c.name}</option>`
      ).join('');

      return `
        <tr>
          <td>
            <div class="lobby-seat-cell">
              ${renderAvatar(p.name, p.occupation || '', { alive: true, size: 32, stress: 0, mentalState: p.mentalState })}
              <strong>#${idx + 1}</strong>
            </div>
            ${p.survivedSeasons > 0 ? `<div class="badge badge-vet" style="margin-top:3px; font-size:10px;">🏅 M${p.survivedSeasons}</div>` : ''}
          </td>
          <td>
            <input type="text" data-lobby-name="${idx}" value="${escapeHtml(p.name)}" style="margin-bottom:4px; font-weight:700;" />
            <input type="text" class="lobby-bio-input" data-lobby-occ="${idx}" value="${escapeHtml(p.occupation || '')}" placeholder="Nghề nghiệp / Tuổi" />
          </td>
          <td><select data-lobby-role="${idx}">${roleOptions}</select></td>
          <td><select data-lobby-cog="${idx}">${cogOptions}</select></td>
          <td>
            <input type="text" class="lobby-bio-input" data-lobby-backstory="${idx}" value="${escapeHtml(p.backstory || '')}" placeholder="Quá khứ..." style="margin-bottom:4px;" />
            <input type="text" class="lobby-bio-input" data-lobby-personality="${idx}" value="${escapeHtml(p.personality || '')}" placeholder="Tính cách..." style="margin-bottom:4px;" />
            <input type="text" class="lobby-bio-input" data-lobby-secret="${idx}" value="${escapeHtml(p.personalSecret || '')}" placeholder="🔒 Bí mật đời tư (tùy chọn — để trống nếu không có)..." />
          </td>
        </tr>
      `;
    }).join('');
  }

  function getStressColor(stress) {
    if (stress >= 75) return '#ef4444';
    if (stress >= 45) return '#f59e0b';
    return '#10b981';
  }

  function renderPlayersList() {
    const reveal = els.toggleRevealRoles.checked;
    const total = (state.players || []).length;
    const alive = (state.players || []).filter((p) => p.alive).length;
    els.aliveCount.textContent = String(alive);
    if (els.totalPlayersCount) els.totalPlayersCount.textContent = String(total);
    const canSpeak = state.phase === 'DAY' || state.phase === 'PRE_GAME';
    const splitRoom = isSplitRoomTime();

    els.playersList.innerHTML = state.players.map((p) => {
      const role = meta.roles[p.role] || { emoji: '❓', shortName: p.role, color: '#94a3b8' };
      const cog = meta.cognitiveProfiles[p.cognitiveProfile] || meta.cognitiveProfiles.NORMAL;
      const isSpeaking = isPlayerTyping(p.id);
      const isFiltered = chatFilterPlayerId === p.id;
      const stress = Number(p.stress) || 0;
      const stressColor = getStressColor(stress);
      const mentalCls = p.alive && p.mentalState === 'BREAKDOWN'
        ? 'mental-breakdown'
        : (p.alive && p.mentalState === 'AWAKENED' ? 'mental-awakened' : '');
      const room = p.roomId ? getRoomById(p.roomId) : null;
      const subQueueCount = Array.isArray(p.subconsciousQueue) ? p.subconsciousQueue.length : 0;

      const tooltip = [
        p.occupation,
        p.backstory,
        `Tính cách: ${p.personality}`,
        p.personalSecret ? `🔒 Bí mật đời tư: ${p.personalSecret}` : '',
        p.survivedSeasons > 0 ? `🏅 Cựu binh: Sống sót ${p.survivedSeasons} mùa` : ''
      ].filter(Boolean).join('\n');

      const stressHigh = p.alive && stress >= 75;
      const avatarHtml = renderAvatar(p.name, p.occupation || '', {
        alive: p.alive,
        size: 36,
        stress,
        mentalState: p.mentalState
      });
      const stampInfo = p.gmStamp ? STAMP_META[p.gmStamp] : null;
      const mind = state.playerMinds && state.playerMinds[p.id];
      const claimedRole = p.claimedRole || (mind && mind.claimedRole) || '';

      return `
        <div class="player-card ${p.alive ? '' : 'dead'} ${isSpeaking ? 'speaking' : ''} ${stressHigh ? 'stress-high' : ''} ${mentalCls} ${isFiltered ? 'filtered-active' : ''}" title="${escapeHtml(tooltip)}">
          <div class="player-top">
            <div class="player-name-wrap">
              <div class="avatar-wrap ${isSpeaking ? 'speaking-ring' : ''}" data-dossier-id="${p.id}" role="button" tabindex="0" title="Bấm xem Hồ sơ mật của ${escapeHtml(p.name)}">
                ${avatarHtml}
                ${stampInfo ? `<span class="avatar-stamp-badge" title="Nhãn: ${escapeHtml(stampInfo.label)}">${stampInfo.emoji}</span>` : ''}
              </div>
              <span class="seat-num">${p.seat}</span>
              <button class="player-name-btn" data-filter-player="${p.id}" title="Bấm để lọc riêng lời nói & phiếu bầu của ${escapeHtml(p.name)}">${escapeHtml(p.name)}${p.personalSecret ? ' 🔒' : ''}</button>
            </div>
            <div class="player-card-actions">
              <button class="stamp-picker" data-stamp-id="${p.id}" title="Đổi nhãn dán Quản trò (${stampInfo ? stampInfo.label : 'Trống'} → bấm để chuyển)">${stampInfo ? stampInfo.emoji : '🏷️'}</button>
              <button class="mini-btn" data-note-id="${p.id}" title="Ghi chú riêng của Quản trò">📝</button>
              ${p.alive && canSpeak ? `<button class="mini-btn" data-inception-id="${p.id}" title="Gieo ý nghĩ tiềm thức vào ${escapeHtml(p.name)}">💭</button>` : ''}
              ${p.alive && canSpeak ? `<button class="mini-btn" data-speak-id="${p.id}" title="Gọi AI này phát biểu ngay">🎤</button>` : ''}
              <button class="mini-btn" data-toggle-alive="${p.id}" title="${p.alive ? 'Đánh dấu chết' : 'Hồi sinh'}">${p.alive ? '💀' : '✨'}</button>
            </div>
          </div>
          <div class="player-occ">${escapeHtml(p.occupation || '')}</div>
          ${p.alive ? `
            <div class="stress-row" title="Áp lực tâm lý hiện tại: ${stress}%">
              <span>💓</span>
              <div class="stress-bar-track"><div class="stress-bar-fill" style="width:${stress}%; background:${stressColor};"></div></div>
              <span style="color:${stressColor}; font-weight:600;">${stress}%</span>
            </div>
          ` : ''}
          <div class="player-badges">
            ${reveal ? `<span class="badge" style="color:${role.color}; border:1px solid ${role.color}55">${role.emoji} ${role.shortName}</span>` : ''}
            <span class="badge" style="color:${cog.color}; border:1px solid ${cog.color}55">${cog.emoji} ${cog.badge}</span>
            ${p.alive && splitRoom && room ? `<span class="badge badge-room" style="color:${room.color}; border:1px solid ${room.color}55" title="Đang ở ${escapeHtml(room.name)}">${room.emoji} ${escapeHtml(room.shortName)}</span>` : ''}
            ${p.alive && p.mentalState === 'BREAKDOWN' ? `<span class="badge badge-breakdown">💥 Suy sụp</span>` : ''}
            ${p.alive && p.mentalState === 'AWAKENED' ? `<span class="badge badge-awakened">⚡ Thức tỉnh</span>` : ''}
            ${p.alive && subQueueCount > 0 ? `<span class="badge badge-inception" title="${subQueueCount} ý nghĩ tiềm thức đang chờ kích hoạt">💭 ${subQueueCount}</span>` : ''}
            ${claimedRole ? `<span class="claim-badge" title="Vai trò nhân vật tự nhận công khai">🎭 Tự nhận: ${escapeHtml(claimedRole)}</span>` : ''}
            ${p.survivedSeasons > 0 ? `<span class="badge badge-vet">🏅 M${p.survivedSeasons}</span>` : ''}
            ${!p.alive ? `<span class="badge" style="color:#fca5a5;">☠️ ${escapeHtml(p.deathReason || 'Đã chết')}</span>` : ''}
          </div>
          ${p.gmNote ? `<div class="gm-sticky-note" title="${escapeHtml(p.gmNote)}">📝 ${escapeHtml(p.gmNote)}</div>` : ''}
        </div>
      `;
    }).join('');
  }

  function renderRoomTabsBar() {
    if (!els.roomTabsBar) return;
    const split = isSplitRoomTime();
    const isEvening = state.phase === 'DAY' && state.timeSlot === 'EVENING';
    els.roomTabsBar.classList.toggle('hidden', !split);
    if (els.eveningHallBanner) {
      els.eveningHallBanner.classList.toggle('hidden', !isEvening);
    }
    if (!split) return;

    const rooms = getFacilityRooms();
    const alivePlayers = (state.players || []).filter((p) => p.alive);
    const crimeRoomId = state.activeCrimeScene && state.activeCrimeScene.roomId;
    const unreadByRoom = computeUnreadByRoom();

    els.roomTabsBar.innerHTML = rooms.map((r) => {
      const count = alivePlayers.filter((p) => (p.roomId || 'HALL') === r.id).length;
      const isActive = activeRoomId === r.id;
      const hasCrime = crimeRoomId === r.id;
      const unread = unreadByRoom[r.id] || 0;
      return `
        <button type="button" class="room-tab ${isActive ? 'active' : ''} ${hasCrime ? 'has-crime' : ''}" data-room-tab="${r.id}" title="Chuyển camera sang ${escapeHtml(r.name)} (${count} người)">
          <span>${r.emoji} ${escapeHtml(r.shortName)}</span>
          <span class="room-tab-count">${count}</span>
          ${unread > 0 ? `<span class="room-unread-badge">+${unread}</span>` : ''}
          ${hasCrime ? '<span title="Hiện trường vụ án">🩸</span>' : ''}
        </button>
      `;
    }).join('');
  }

  function ensurePixelMapMounted() {
    if (pixelMapMounted || !els.pixelMapCanvas) return;
    if (!window.PixelMap || typeof window.PixelMap.mount !== 'function') return;
    window.PixelMap.mount(els.pixelMapCanvas, {
      onCameraChange(camera) {
        if (pinnedRoom && camera.focusedRoomId !== pinnedRoom) setPin(null);
      },
      onSelectRoom(roomId) {
        if (!roomId) return;
        const alreadyActive = activeRoomId === roomId;
        activeRoomId = roomId;
        if (pinnedRoom) setPin(roomId);
        markRoomRead(roomId);
        const roomObj = getRoomById(roomId);
        if (alreadyActive) {
          activeChatView = 'CHAT';
          if (isMapFirstLayout) {
            setDrawerOpen('chat', true);
            renderAll();
            scrollActiveChatFeedToBottom();
          } else {
            renderAll();
            els.publicChatFeed.scrollTop = els.publicChatFeed.scrollHeight;
          }
        } else {
          renderAll();
          if (roomObj) {
            showToast(`📹 Camera: ${roomObj.emoji} ${roomObj.name} (bấm lại lần nữa để mở Chat)`, true);
          }
        }
        if (autoChatStatus.running && state.phase === 'DAY' && !parallelRoomsMode) {
          window.api.startAutoChat({ roomIdFilter: getActiveRoomFilter(), parallelAllRooms: false });
        }
      },
      onSelectPlayer(playerId) {
        if (playerId) openDossierModal(playerId);
      }
    });
    pixelMapMounted = true;
  }

  function renderFacilityMapView() {
    if (!els.facilityMapView || els.facilityMapView.classList.contains('hidden')) return;
    ensurePixelMapMounted();
    if (window.PixelMap && typeof window.PixelMap.update === 'function') {
      window.PixelMap.update(state, {
        activeRoomId,
        typingPlayerIds: getTypingPlayerIds(),
        unreadByRoom: computeUnreadByRoom(),
        revealRoles: Boolean(els.toggleRevealRoles && els.toggleRevealRoles.checked)
      });
    }
  }

  function renderMiniStage() {
    if (!els.miniStage) return;
    const hideStage = state.phase === 'LOBBY' || (state.phase === 'NIGHT' && activeNightCenterTab !== 'DAY_CHAT');
    els.miniStage.classList.toggle('hidden', hideStage);
    if (hideStage) return;

    const mentionedSet = new Set(state.lastMentionedIds || []);
    els.miniStage.innerHTML = (state.players || []).map((p) => {
      const isSpeaking = isPlayerTyping(p.id);
      const isMentioned = p.alive && mentionedSet.has(p.id);
      const isFiltered = chatFilterPlayerId === p.id;
      const cls = [
        'mini-stage-item',
        isSpeaking ? 'speaking' : '',
        isMentioned ? 'mentioned' : '',
        p.alive ? '' : 'dead',
        isFiltered ? 'filtered' : ''
      ].filter(Boolean).join(' ');
      const avatarHtml = renderAvatar(p.name, p.occupation || '', {
        alive: p.alive,
        size: 30,
        stress: p.stress,
        mentalState: p.mentalState
      });
      const title = `${p.name} (#${p.seat})${!p.alive ? ' — Đã chết' : isSpeaking ? ' — Đang phát biểu' : isMentioned ? ' — Vừa bị nhắc tên' : ''} · Bấm để lọc chat`;
      return `
        <button type="button" class="${cls}" data-stage-player="${p.id}" title="${escapeHtml(title)}">
          <span class="mini-stage-avatar">${avatarHtml}</span>
        </button>
      `;
    }).join('');
  }

  function syncChatFilterDropdown() {
    const opts = ['<option value="ALL">👥 Tất cả mọi người</option>'];
    for (const p of state.players || []) {
      const sel = chatFilterPlayerId === p.id ? 'selected' : '';
      opts.push(`<option value="${p.id}" ${sel}>#${p.seat} ${escapeHtml(p.name)}${p.alive ? '' : ' ☠️'}</option>`);
    }
    els.chatPlayerFilter.innerHTML = opts.join('');
    els.btnClearChatFilter.classList.toggle('hidden', chatFilterPlayerId === 'ALL');
  }

  const dialogue = window.createDialogue(
    els, renderAvatar, id => state.players.find(p => p.id === id), () => autoChatStatus.running
  );

  function renderPublicChat() {
    const reveal = els.toggleRevealRoles.checked;
    syncChatFilterDropdown();

    dialogue.changeRoom(activeRoomId);
    const splitRoom = isSplitRoomTime();
    const isPlayerFiltered = chatFilterPlayerId !== 'ALL';

    let filteredMessages = state.publicMessages || [];
    if (splitRoom) {
      filteredMessages = filteredMessages.filter((m) =>
        m.type === 'SYSTEM' ||
        m.type === 'CRIME_SCENE' ||
        m.type === 'ELIMINATION' ||
        m.type === 'GM' ||
        !m.roomId ||
        m.roomId === activeRoomId
      );
    }
    if (isPlayerFiltered) {
      filteredMessages = filteredMessages.filter((m) =>
        m.type === 'GM' ||
        m.type === 'ELIMINATION' ||
        m.type === 'CRIME_SCENE' ||
        m.playerId === chatFilterPlayerId ||
        m.targetId === chatFilterPlayerId
      );
    }

    const activeRoomObj = splitRoom ? getRoomById(activeRoomId) : null;
    if (isPlayerFiltered) {
      els.chatFilterCount.textContent = `Đang lọc: ${filteredMessages.length} tin`;
    } else if (splitRoom && activeRoomObj) {
      els.chatFilterCount.textContent = `📹 ${activeRoomObj.emoji} ${activeRoomObj.shortName}: ${filteredMessages.length} tin`;
    } else {
      els.chatFilterCount.textContent = `${state.publicMessages.length} tin`;
    }

    const shouldAutoScroll =
      !isPlayerFiltered && (
        state.publicMessages.length !== lastPublicMsgCount ||
        (els.publicChatFeed.scrollHeight - els.publicChatFeed.scrollTop - els.publicChatFeed.clientHeight < 120)
      );

    // Trigger #6 Spotlight Stage for brand-new Crime Scene / Hunter Shot / Defense messages
    const brandNewMessages = (state.publicMessages || []).filter((m) => !seenMsgIds.has(m.id));
    for (const m of brandNewMessages) {
      if (m.type === 'CRIME_SCENE') {
        const roomLabel = m.roomName || (m.roomId ? getRoomById(m.roomId).name : 'Cơ sở');
        showSpotlight({
          kind: 'crime',
          badge: '🩸 PHÁT HIỆN HIỆN TRƯỜNG VỤ ÁN',
          title: `${m.victimName || 'Nạn nhân'} — ${roomLabel}`,
          sub: [m.realClue, m.plantedClue].filter(Boolean).join(' · ') || m.content || '',
          avatarHtml: m.victimName ? renderAvatar(m.victimName, '', { alive: false, size: 72, stress: 100 }) : ''
        });
      } else if (m.type === 'HUNTER_SHOT') {
        const shooter = (state.players || []).find((x) => x.id === m.playerId);
        showSpotlight({
          kind: 'hunter',
          badge: '🔫 PHÁT SÚNG CUỐI CÙNG CỦA THỢ SĂN',
          title: m.playerName || 'Thợ săn',
          sub: m.content || '',
          avatarHtml: shooter ? renderAvatar(shooter.name, shooter.occupation || '', { alive: false, size: 72, stress: 100, mentalState: shooter.mentalState }) : ''
        });
      } else if (m.type === 'DEFENSE') {
        const speaker = (state.players || []).find((x) => x.id === m.playerId);
        showSpotlight({
          kind: 'defense',
          badge: '🎤 BIỆN HỘ SINH TỬ',
          title: m.playerName || 'Bị cáo',
          sub: m.content || '',
          avatarHtml: speaker ? renderAvatar(speaker.name, speaker.occupation || '', { alive: speaker.alive, size: 72, stress: speaker.stress, mentalState: speaker.mentalState }) : ''
        });
      }
    }

    if (filteredMessages.length === 0) {
      els.publicChatFeed.innerHTML = isPlayerFiltered
        ? `<div class="muted small" style="text-align:center; margin-top:28px;">Nhân vật này chưa có phát ngôn hay phiếu bầu nào.</div>`
        : (splitRoom && activeRoomObj
          ? `<div class="muted small" style="text-align:center; margin-top:28px;">📹 Camera ${activeRoomObj.emoji} <strong>${escapeHtml(activeRoomObj.name)}</strong> chưa có hội thoại nào. Bấm <strong>▶️ Tự động thảo luận</strong> hoặc <strong>💬 1 lượt tiếp</strong>!</div>`
          : '');
      for (const m of state.publicMessages) seenMsgIds.add(m.id);
      lastPublicMsgCount = state.publicMessages.length;
      return;
    }

    els.publicChatFeed.innerHTML = filteredMessages.map((m) => {
      const isNew = !seenMsgIds.has(m.id);
      const newCls = isNew ? ' msg-new' : '';
      if (isNew && ['PLAYER', 'AI', 'VOTE', 'DEFENSE', 'LAST_WORDS', 'HUNTER_SHOT', 'DUEL'].includes(m.type)) dialogue.open(m, activeRoomId);

      if (m.type === 'SYSTEM') {
        return `<div class="msg-system${newCls}" data-msg-id="${escapeHtml(m.id)}">${escapeHtml(m.content)}</div>`;
      }
      if (m.type === 'CRIME_SCENE') {
        const csRoom = m.roomId ? getRoomById(m.roomId) : null;
        const roomDisplay = m.roomName || (csRoom ? `${csRoom.emoji} ${csRoom.name}` : 'Hiện trường');
        const clues = [m.realClue, m.plantedClue].filter((c) => Boolean(c && String(c).trim()));
        return `
          <div class="msg-crime-scene${newCls}" data-msg-id="${escapeHtml(m.id)}">
            <div class="crime-scene-header">
              <span class="crime-scene-badge">🩸 HIỆN TRƯỜNG VỤ ÁN</span>
              <span class="crime-scene-room">${escapeHtml(roomDisplay)}</span>
              <span class="msg-time" style="margin-left:auto;">${escapeHtml(m.timestamp || '')}</span>
            </div>
            <div class="crime-scene-victim">
              Nạn nhân: <strong>${escapeHtml(m.victimName || 'Không rõ')}</strong>
            </div>
            ${m.content ? `<div class="crime-scene-desc">${escapeHtml(m.content)}</div>` : ''}
            ${clues.length > 0 ? `
              <div style="display:flex; flex-direction:column; gap:6px;">
                ${clues.map((clue, idx) => `
                  <div class="crime-clue-row">
                    <span class="crime-clue-tag">🔎 Manh mối #${idx + 1}</span>
                    <span>${escapeHtml(clue)}</span>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>
        `;
      }
      if (m.type === 'ELIMINATION') {
        const role = m.role ? meta.roles[m.role] : null;
        const avatarHtml = renderAvatar(m.playerName, m.occupation || '', { alive: false, size: 48, stress: 100 });
        return `
          <div class="msg-elimination${newCls}" data-msg-id="${escapeHtml(m.id)}">
            <div class="elim-avatar">${avatarHtml}</div>
            <div class="elim-info">
              <div class="elim-title">☠️ ${escapeHtml(m.playerName || 'Người chơi')} <span class="elim-seat">#${escapeHtml(m.seat || '?')}</span></div>
              <div class="elim-meta">
                <span>${escapeHtml(m.deathReason || 'Đã bị loại')}</span>
                ${m.diedOnDay ? `<span>· Ngày/Đêm ${escapeHtml(m.diedOnDay)}</span>` : ''}
                ${reveal && role ? `<span class="badge" style="color:${role.color}; border:1px solid ${role.color}55">${role.emoji} ${role.shortName}</span>` : ''}
                <span class="msg-time">${escapeHtml(m.timestamp)}</span>
              </div>
              <div class="elim-desc">${escapeHtml(m.content)}</div>
            </div>
          </div>
        `;
      }
      if (m.type === 'GM') {
        return `
          <div class="msg-gm${newCls}" data-msg-id="${escapeHtml(m.id)}">
            <div class="msg-meta">
              <span class="gm-tag">👑 Quản trò</span>
              <span class="msg-time">${escapeHtml(m.timestamp)}</span>
            </div>
            <div class="msg-content" style="margin-top:6px;">${escapeHtml(m.content)}</div>
          </div>
        `;
      }

      const role = m.role ? meta.roles[m.role] : null;
      const cog = m.cognitiveProfile ? meta.cognitiveProfiles[m.cognitiveProfile] : null;
      const msgRoom = m.roomId ? getRoomById(m.roomId) : null;
      const thoughtBtnHtml = renderThoughtToggleBtn(m.id, m.thought, m.thoughtDetail);
      const thoughtHtml = renderThoughtBox(m.id, m.thought, m.thoughtDetail);

      let cls = 'msg-player';
      let authorHtml = escapeHtml(m.playerName || 'Người chơi');
      if (m.type === 'VOTE') {
        cls = 'msg-vote';
        authorHtml = `🗳️ ${authorHtml}`;
      } else if (m.type === 'DEFENSE') {
        cls = 'msg-defense';
        authorHtml = `🛡️ [BIỆN HỘ] ${authorHtml}`;
      } else if (m.type === 'LAST_WORDS') {
        cls = 'msg-lastwords';
        authorHtml = `💀 [TRĂNG TRỐI] ${authorHtml}`;
      } else if (m.type === 'HUNTER_SHOT') {
        cls = 'msg-lastwords msg-hunter-shot';
        authorHtml = `🔫 [THỢ SĂN BẮN] ${authorHtml}`;
      } else if (m.type === 'WHISPER') {
        cls = 'msg-whisper';
        authorHtml = `🤫 [THÌ THẦM] ${authorHtml} → ${escapeHtml(m.targetName || '')}`;
      } else if (m.type === 'DUEL') {
        cls = 'msg-duel';
        authorHtml = `⚔️ [ĐỐI CHẤT] ${authorHtml}`;
      }

      const replyHtml = (m.replyToName && m.replyToSnippet)
        ? `<div class="reply-quote" data-jump-msg="${escapeHtml(m.replyToId || '')}" title="Bấm để nhảy tới tin gốc">
             <span>↩️</span>
             <strong>${escapeHtml(m.replyToName)}:</strong>
             <span>"${escapeHtml(m.replyToSnippet)}"</span>
           </div>`
        : '';

      const timeTitle = m.modelUsed ? `Model: ${m.modelUsed}` : '';
      return `
        <div class="${cls}${newCls}" data-msg-id="${escapeHtml(m.id)}">
          <div class="msg-meta">
            <span class="msg-author">${authorHtml}</span>
            ${reveal && role ? `<span class="badge" style="color:${role.color}">${role.emoji} ${role.shortName}</span>` : ''}
            ${cog ? `<span class="badge" style="color:${cog.color}">${cog.emoji} ${cog.badge}</span>` : ''}
            ${msgRoom ? `<span class="badge" style="color:${msgRoom.color}; opacity:0.85;">${msgRoom.emoji} ${escapeHtml(msgRoom.shortName)}</span>` : ''}
            <span class="msg-time" title="${escapeHtml(timeTitle)}">${escapeHtml(m.timestamp)}</span>
            ${thoughtBtnHtml}
          </div>
          ${replyHtml}
          <div class="msg-content">${escapeHtml(m.content)}</div>
          ${thoughtHtml}
        </div>
      `;
    }).join('');

    for (const m of state.publicMessages) {
      seenMsgIds.add(m.id);
    }

    if (shouldAutoScroll) {
      els.publicChatFeed.scrollTop = els.publicChatFeed.scrollHeight;
      requestAnimationFrame(() => {
        els.publicChatFeed.scrollTop = els.publicChatFeed.scrollHeight;
      });
    }
    lastPublicMsgCount = state.publicMessages.length;
  }

  function renderDmListHtml(filterRole) {
    const filtered = filterRole === 'ALL'
      ? state.privateDms
      : state.privateDms.filter((d) => d.role === filterRole);

    if (filtered.length === 0) {
      return `<div class="muted small" style="text-align:center; margin-top:28px;">Chưa có tin nhắn riêng ban đêm. Hãy bấm gọi <strong>Bảo vệ → Ma Sói → Phù thủy</strong> ở cột bên phải.</div>`;
    }

    return filtered.map((d) => {
      const role = meta.roles[d.role];
      const isGm = d.direction === 'GM_TO_AI';
      const thoughtBtnHtml = !isGm ? renderThoughtToggleBtn(d.id, d.thought, d.thoughtDetail) : '';
      const thoughtHtml = !isGm ? renderThoughtBox(d.id, d.thought, d.thoughtDetail) : '';
      return `
        <div class="dm-bubble ${isGm ? 'dm-gm' : 'dm-ai'}">
          <div class="msg-meta" style="margin-bottom:4px;">
            <strong>${isGm ? `👑 Quản trò → ${role ? role.emoji + ' ' + escapeHtml(d.playerName) : ''}` : `${role ? role.emoji : ''} ${escapeHtml(d.playerName)}`}</strong>
            <span class="msg-time">Đêm ${d.dayNumber} · ${escapeHtml(d.timestamp)}</span>
            ${thoughtBtnHtml}
          </div>
          <div class="msg-content">${escapeHtml(d.content)}</div>
          ${thoughtHtml}
        </div>
      `;
    }).join('');
  }

  function renderDmFeeds() {
    const shouldScroll = state.privateDms.length !== lastDmCount;

    // Render sidebar DM feed (Day view)
    els.dmFeed.innerHTML = renderDmListHtml(activeDmFilter);
    if (shouldScroll) els.dmFeed.scrollTop = els.dmFeed.scrollHeight;

    // Render spacious Center DM feed (Night view)
    if (state.phase === 'NIGHT' && activeNightCenterTab !== 'DAY_CHAT') {
      els.centerDmFeed.innerHTML = renderDmListHtml(activeNightCenterTab);
      if (shouldScroll) els.centerDmFeed.scrollTop = els.centerDmFeed.scrollHeight;
    }

    lastDmCount = state.privateDms.length;
  }

  function renderNightPanel() {
    const n = state.currentNight || {};
    els.statusGuard.textContent = n.guardDone ? '✓ Xong' : 'Chờ';
    els.statusGuard.classList.toggle('done', Boolean(n.guardDone));
    els.statusWolf.textContent = n.wolfDone ? '✓ Xong' : 'Chờ';
    els.statusWolf.classList.toggle('done', Boolean(n.wolfDone));
    els.statusWitch.textContent = n.witchDone ? '✓ Xong' : 'Chờ';
    els.statusWitch.classList.toggle('done', Boolean(n.witchDone));
    if (els.statusSeer) {
      els.statusSeer.textContent = n.seerDone ? '✓ Xong' : 'Chờ';
      els.statusSeer.classList.toggle('done', Boolean(n.seerDone));
    }

    const preview = state.nightPreview;
    if (preview) {
      const deathsText = preview.deaths.length > 0
        ? preview.deaths.map((d) => `<strong>${escapeHtml(d.playerName)}</strong> (${escapeHtml(d.reason)})`).join(', ')
        : '<strong style="color:#6ee7b7">Không có ai chết</strong>';

      els.nightSummaryCard.innerHTML = `
        <div>🛡️ Bảo vệ chọn: <strong>${escapeHtml(preview.guardTargetName || 'Chưa gọi')}</strong></div>
        <div>🔮 Tiên tri soi: <strong>${escapeHtml(preview.seerTargetName || 'Chưa gọi')}</strong>${preview.seerResult ? ` → <span>${escapeHtml(preview.seerResult)}</span>` : ''}</div>
        <div>🐺 Ma Sói cắn: <strong>${escapeHtml(preview.wolfTargetName || 'Chưa gọi')}</strong> ${preview.savedByGuard ? '(Được Bảo vệ chặn!)' : ''}</div>
        <div>🧪 Phù thủy: <strong>${preview.witchHealUsed ? 'Dùng bình Cứu' : 'Không cứu'}</strong>${preview.poisonTargetName ? ` · Độc <strong>${escapeHtml(preview.poisonTargetName)}</strong>` : ''}</div>
        <div style="margin-top:5px; padding-top:5px; border-top:1px solid var(--border);">
          📌 Dự kiến sáng mai tử vong: ${deathsText}
        </div>
      `;
    }
  }

  function renderDayControls() {
    const slot = state.timeSlot || 'MORNING';
    const slotIdx = TIME_SLOT_ORDER.indexOf(slot);
    if (els.timeSlotBar) {
      els.timeSlotBar.querySelectorAll('.time-slot-pill').forEach((pill) => {
        const pSlot = pill.getAttribute('data-slot');
        const pIdx = TIME_SLOT_ORDER.indexOf(pSlot);
        pill.classList.toggle('active', pSlot === slot);
        pill.classList.toggle('passed', slotIdx > -1 && pIdx > -1 && pIdx < slotIdx);
      });
    }
    if (els.btnAdvanceTimeSlot) {
      if (slot === 'MORNING') {
        els.btnAdvanceTimeSlot.disabled = false;
        els.btnAdvanceTimeSlot.textContent = '⏭️ Chuyển sang ☀️ Trưa';
      } else if (slot === 'NOON') {
        els.btnAdvanceTimeSlot.disabled = false;
        els.btnAdvanceTimeSlot.textContent = '⏭️ Chuyển sang 🌤️ Chiều';
      } else if (slot === 'AFTERNOON') {
        els.btnAdvanceTimeSlot.disabled = false;
        els.btnAdvanceTimeSlot.textContent = '⏭️ Chuyển sang 🌇 Tối (Họp Sảnh)';
      } else {
        els.btnAdvanceTimeSlot.disabled = true;
        els.btnAdvanceTimeSlot.textContent = '🌇 Đã đến Tối — Họp Sảnh';
      }
    }
    const isEvening = slot === 'EVENING';
    if (els.btnRunVote) els.btnRunVote.classList.toggle('slot-ready', isEvening);
    if (els.btnStartNight) els.btnStartNight.classList.toggle('slot-ready', isEvening);
    syncParallelRoomsBtn();
  }

  function syncParallelRoomsBtn() {
    if (!els.btnParallelRooms) return;
    els.btnParallelRooms.classList.toggle('active', parallelRoomsMode);
    els.btnParallelRooms.textContent = parallelRoomsMode
      ? '⚡ Song song tất cả phòng'
      : '🎯 Chỉ phòng đang xem';
  }

  function renderHunterBanner() {
    if (!els.hunterShotBanner) return;
    const pending = state.pendingHunterShot;
    els.hunterShotBanner.classList.toggle('hidden', !pending);
    if (pending && els.hunterShotInfo) {
      els.hunterShotInfo.innerHTML = `🔫 <strong>${escapeHtml(pending.hunterName || 'Thợ săn')}</strong> bị loại (${escapeHtml(pending.triggerReason || 'tử vong')}) — sẵn sàng nổ phát súng cuối cùng!`;
    }
  }

  function syncCenterNightView() {
    const isNight = state.phase === 'NIGHT';
    els.centerNightTabs.classList.toggle('hidden', !isNight);
    els.sidebarDmSection.classList.toggle('hidden', isNight);

    if (isMapFirstLayout) {
      const canAltView = state.phase === 'PRE_GAME' || state.phase === 'DAY' || state.phase === 'ENDED';
      const showTable = !isNight && canAltView && activeChatView === 'TABLE';
      const showMap = !showTable; // Keep pixel map mounted & visible on #worldStage across PRE_GAME, DAY, NIGHT, ENDED!

      if (els.facilityMapView) els.facilityMapView.classList.toggle('hidden', !showMap);
      if (els.roundTableView) els.roundTableView.classList.toggle('hidden', !showTable);
      if (els.chatViewToggle) {
        els.chatViewToggle.classList.toggle('hidden', isNight || !canAltView);
        els.chatViewToggle.querySelectorAll('[data-chat-view]').forEach((btn) => {
          btn.classList.toggle('active', btn.getAttribute('data-chat-view') === activeChatView);
        });
      }

      if (isNight) {
        const peekingDay = activeNightCenterTab === 'DAY_CHAT';
        els.chatFilterBar.classList.toggle('hidden', !peekingDay);
        if (els.roomTabsBar) els.roomTabsBar.classList.add('hidden');
        if (els.eveningHallBanner) els.eveningHallBanner.classList.add('hidden');
        els.publicChatFeed.classList.toggle('hidden', !peekingDay);
        els.centerDmFeed.classList.toggle('hidden', peekingDay);
        els.gmPublicForm.classList.toggle('hidden', true);
        els.centerGmDmForm.classList.toggle('hidden', peekingDay);
        els.centerNightTabs.querySelectorAll('.center-tab').forEach((btn) => {
          btn.classList.toggle('active', btn.getAttribute('data-night-view') === activeNightCenterTab);
        });
      } else {
        els.chatFilterBar.classList.remove('hidden');
        // #publicChatFeed lives inside #chatDrawer, separate from #worldStage, so never hide it when MAP/TABLE is shown!
        els.publicChatFeed.classList.remove('hidden');
        els.centerDmFeed.classList.add('hidden');
        els.gmPublicForm.classList.remove('hidden');
        els.centerGmDmForm.classList.add('hidden');
      }
      return;
    }

    if (isNight) {
      const peekingDay = activeNightCenterTab === 'DAY_CHAT';
      els.chatFilterBar.classList.toggle('hidden', !peekingDay);
      if (els.chatViewToggle) els.chatViewToggle.classList.add('hidden');
      if (els.roomTabsBar) els.roomTabsBar.classList.add('hidden');
      if (els.eveningHallBanner) els.eveningHallBanner.classList.add('hidden');
      els.publicChatFeed.classList.toggle('hidden', !peekingDay);
      if (els.facilityMapView) els.facilityMapView.classList.add('hidden');
      if (els.roundTableView) els.roundTableView.classList.add('hidden');
      els.centerDmFeed.classList.toggle('hidden', peekingDay);
      els.gmPublicForm.classList.toggle('hidden', true);
      els.centerGmDmForm.classList.toggle('hidden', peekingDay);
      els.centerNightTabs.querySelectorAll('.center-tab').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-night-view') === activeNightCenterTab);
      });
    } else {
      const canAltView = state.phase === 'PRE_GAME' || state.phase === 'DAY' || state.phase === 'ENDED';
      const showMap = canAltView && activeChatView === 'MAP';
      const showTable = canAltView && activeChatView === 'TABLE';
      els.chatFilterBar.classList.remove('hidden');
      if (els.chatViewToggle) {
        els.chatViewToggle.classList.toggle('hidden', !canAltView);
        els.chatViewToggle.querySelectorAll('[data-chat-view]').forEach((btn) => {
          btn.classList.toggle('active', btn.getAttribute('data-chat-view') === activeChatView);
        });
      }
      els.publicChatFeed.classList.toggle('hidden', showMap || showTable);
      if (els.facilityMapView) els.facilityMapView.classList.toggle('hidden', !showMap);
      if (els.roundTableView) els.roundTableView.classList.toggle('hidden', !showTable);
      els.centerDmFeed.classList.add('hidden');
      els.gmPublicForm.classList.remove('hidden');
      els.centerGmDmForm.classList.add('hidden');
    }
  }

  function renderAll() {
    const prevPhaseSnapshot = prevPhase;
    const prevDaySnapshot = prevDayNumber;
    const prevSlotSnapshot = prevTimeSlot;
    const nextPhase = state.phase;
    const nextDayNumber = state.dayNumber;
    const nextTimeSlot = state.timeSlot || (nextPhase === 'DAY' ? 'MORNING' : 'PRE_GAME');

    const phaseChanged = nextPhase !== prevPhaseSnapshot;
    if (phaseChanged || nextDayNumber !== prevDaySnapshot || nextTimeSlot !== prevSlotSnapshot) {
      dialogue.close();
      previousView = null;
      cameraBack.hidden = true;
      setPin(null);
      if (prevPhaseSnapshot && nextPhase !== 'LOBBY') window.gameSound.cue(nextPhase);
    }
    const dayChanged = nextPhase === 'DAY' && nextDayNumber !== prevDaySnapshot;
    const slotChanged = nextPhase === 'DAY' && nextTimeSlot !== prevSlotSnapshot;

    if (prevPhaseSnapshot === 'LOBBY' && nextPhase !== 'LOBBY' && isMapFirstLayout) {
      activeChatView = 'MAP';
      closeAllDrawers();
    }
    if (nextPhase === 'NIGHT' && prevPhaseSnapshot !== 'NIGHT') {
      activeNightCenterTab = 'ALL';
      if (isMapFirstLayout) {
        setDrawerOpen('chat', true);
      }
    }
    if (nextPhase === 'DAY' && nextTimeSlot === 'EVENING' && prevSlotSnapshot !== 'EVENING') {
      activeRoomId = 'HALL';
    }

    if (phaseChanged || dayChanged) {
      if (nextPhase === 'LOBBY') {
        hidePhaseOverlay();
      } else if (nextPhase === 'PRE_GAME') {
        showPhaseOverlay('🔒 CƠ SỞ ĐÃ KHÓA KÍN', `${(state.players || []).length} người xa lạ vừa tỉnh dậy · Chưa công bố luật chơi`);
      } else if (prevPhaseSnapshot === 'PRE_GAME' && nextPhase === 'DAY' && nextDayNumber === 1) {
        showPhaseOverlay(
          '📢 NGÀY 1 — LUẬT SINH TỬ & CHÌA KHÓA',
          'Vai trò bí mật và chìa khóa phòng ngủ riêng đã được phát tại Phòng Sảnh',
          2200
        );
      } else if (prevPhaseSnapshot === 'NIGHT' && nextPhase === 'DAY') {
        showPhaseOverlay(
          `🌅 BÌNH MINH — NGÀY ${nextDayNumber}`,
          'Mọi người thức dậy, rời phòng ngủ và trở lại khu cơ sở',
          2000
        );
      } else if (nextPhase === 'DAY' && nextDayNumber === 1) {
        showPhaseOverlay(
          '📢 NGÀY 1 — LUẬT SINH TỬ & CHÌA KHÓA',
          'Vai trò bí mật và chìa khóa phòng ngủ riêng đã được phát tại Phòng Sảnh',
          2200
        );
      } else if (nextPhase === 'DAY' && nextDayNumber > 1) {
        showPhaseOverlay(`☀️ TRỜI SÁNG — NGÀY ${nextDayNumber}`, 'Kiểm tra hiện trường, phân phòng điều tra và truy tìm Ma Sói', 1800);
      } else if (phaseChanged && nextPhase === 'NIGHT') {
        const nightNum = nextDayNumber;
        playTransitionSequence([
          [`🌆 HOÀNG HÔN — NGÀY ${nightNum}`, 'Mọi người rời sảnh về phòng ngủ riêng'],
          [`🌙 ĐÊM ${nightNum} BUÔNG XUỐNG`, 'Các vai trò bắt đầu hành động']
        ]);
      } else if (nextPhase === 'ENDED') {
        const winTitle = state.winner === 'JESTER'
          ? '🃏 JESTER CHIẾN THẮNG'
          : (state.winner === 'WOLF' ? '🐺 MA SÓI CHIẾN THẮNG' : '🏆 PHE DÂN CHIẾN THẮNG');
        showPhaseOverlay(winTitle, state.winReason || 'Ván đấu đã kết thúc');
      }
    } else if (slotChanged) {
      const slotName = TIME_SLOT_LABELS[nextTimeSlot] || nextTimeSlot;
      showPhaseOverlay(`${slotName} — NGÀY ${nextDayNumber}`, nextTimeSlot === 'EVENING'
        ? 'Tất cả người chơi tụ tập tại Phòng Sảnh để họp & bỏ phiếu!'
        : 'Các người chơi đã tản ra 6 phòng trong cơ sở.');
    }

    prevPhase = nextPhase;
    prevDayNumber = nextDayNumber;
    prevTimeSlot = nextTimeSlot;

    updateProviderPill();
    updateTokenPill();

    const isLobby = state.phase === 'LOBBY';
    els.lobbyView.classList.toggle('hidden', !isLobby);
    els.gameView.classList.toggle('hidden', isLobby);
    document.body.classList.toggle('playing', !isLobby);
    if (isLobby) document.body.classList.remove('hide-ui');
    const info = document.getElementById('gameInfo');
    if (isLobby) {
      els.phaseBadge.after(els.tokenPill);
      document.querySelector('.topbar-right').prepend(els.providerPill);
    } else if (!info.contains(els.tokenPill)) {
      info.append(els.tokenPill, els.providerPill);
    }
    els.btnBackToLobby.classList.toggle('hidden', isLobby);
    els.btnSaveGame.classList.toggle('hidden', isLobby);
    els.btnExportMd.classList.toggle('hidden', isLobby);
    els.btnTrustGraph.classList.toggle('hidden', isLobby);
    if (els.btnCaseTimeline) els.btnCaseTimeline.classList.toggle('hidden', isLobby);

    document.body.classList.toggle('theme-pregame', state.phase === 'PRE_GAME');
    document.body.classList.toggle('theme-night', state.phase === 'NIGHT');
    document.body.classList.toggle('theme-day', state.phase !== 'NIGHT' && state.phase !== 'PRE_GAME');

    els.phaseBadge.className = 'phase-badge';
    if (state.phase === 'LOBBY') {
      els.phaseBadge.classList.add('phase-lobby');
      els.phaseBadge.textContent = '🏠 LOBBY';
    } else if (state.phase === 'PRE_GAME') {
      els.phaseBadge.classList.add('phase-pregame');
      els.phaseBadge.textContent = 'Mở màn';
    } else if (state.phase === 'DAY') {
      els.phaseBadge.classList.add('phase-day');
      const slotShort = TIME_SLOT_LABELS[state.timeSlot] || '☀️ Ban Ngày';
      els.phaseBadge.textContent = `NGÀY ${state.dayNumber} · ${slotShort}`;
    } else if (state.phase === 'NIGHT') {
      els.phaseBadge.classList.add('phase-night');
      els.phaseBadge.textContent = `🌙 ĐÊM ${state.dayNumber}`;
    } else {
      els.phaseBadge.classList.add('phase-ended');
      els.phaseBadge.textContent = '🏆 KẾT THÚC';
    }

    if (isLobby) {
      renderLobby();
      return;
    }

    if (state.phase === 'PRE_GAME') {
      els.chatRoomTitle.textContent = '🔒 Phòng Sảnh — Mở màn (Chưa công bố luật)';
      els.chatRoomSubtitle.textContent = `${(state.players || []).length} người xa lạ vừa tỉnh dậy. Bấm "🧠" trên tin nhắn nào bạn muốn đọc nội tâm.`;
      els.nightBannerPill.classList.add('hidden');
    } else if (state.phase === 'DAY') {
      const slotLabel = TIME_SLOT_LABELS[state.timeSlot] || '☀️ Ban Ngày';
      const curRoom = isSplitRoomTime() ? getRoomById(activeRoomId) : getRoomById('HALL');
      els.chatRoomTitle.textContent = isSplitRoomTime()
        ? `${curRoom.emoji} ${curRoom.name} — Ngày ${state.dayNumber} (${slotLabel})`
        : `🏛️ Phòng Sảnh — Ngày ${state.dayNumber} (${slotLabel})`;
      els.chatRoomSubtitle.textContent = isSplitRoomTime()
        ? 'Camera đang theo dõi phòng này. Chọn tab phòng hoặc mở Bản đồ 6 Phòng để đổi camera.'
        : 'Họp toàn sảnh. Phím tắt: Space (dừng/chạy) · N (1 lượt) · G (nhắn GM) · T (sơ đồ nghi ngờ).';
      els.nightBannerPill.classList.add('hidden');
    } else if (state.phase === 'NIGHT') {
      els.chatRoomTitle.textContent = `🌙 Hộp thư Ban Đêm — Đêm ${state.dayNumber}`;
      els.chatRoomSubtitle.textContent = 'Không gian rộng để đọc DM và nội tâm của Bảo vệ / Tiên tri / Ma Sói / Phù thủy.';
      els.nightBannerPill.classList.remove('hidden');
    } else {
      els.chatRoomTitle.textContent = `🏆 Ván đấu đã kết thúc (Ngày ${state.dayNumber})`;
      els.chatRoomSubtitle.textContent = state.winReason || '';
      els.nightBannerPill.classList.add('hidden');
    }

    els.preGameControls.classList.toggle('hidden', state.phase !== 'PRE_GAME');
    els.dayControls.classList.toggle('hidden', state.phase !== 'DAY');
    els.nightControls.classList.toggle('hidden', state.phase !== 'NIGHT');
    els.endedControls.classList.toggle('hidden', state.phase !== 'ENDED');

    if (state.phase === 'ENDED') {
      els.winnerBanner.textContent = state.winReason || 'Ván đấu đã kết thúc!';
    }

    els.btnPreAutoChat.classList.toggle('hidden', autoChatStatus.running);
    els.btnPrePauseChat.classList.toggle('hidden', !autoChatStatus.running);
    els.btnAutoChat.classList.toggle('hidden', autoChatStatus.running);
    els.btnPauseChat.classList.toggle('hidden', !autoChatStatus.running);

    renderHunterBanner();
    if (state.phase === 'DAY') renderDayControls();
    syncCenterNightView();
    renderCommandDeck();
    renderRoomTabsBar();
    renderMiniStage();
    renderPlayersList();
    renderPublicChat();
    renderFacilityMapView();
    renderRoundTableView();
    if (state.phase === 'NIGHT') renderNightPanel();
    renderDmFeeds();
    if (!els.trustModal.classList.contains('hidden')) renderTrustGraph();
    if (!els.debriefModal.classList.contains('hidden')) renderDebriefModal();
    if (els.duelModal && !els.duelModal.classList.contains('hidden')) renderDuelModal();
    if (els.dossierModal && !els.dossierModal.classList.contains('hidden')) renderDossierModal();
    if (els.timelineModal && !els.timelineModal.classList.contains('hidden')) renderTimelineModal();
  }

  // --- INTERACTIVE ROUND TABLE VIEW ---
  function renderRoundTableView() {
    if (!els.roundTableView || els.roundTableView.classList.contains('hidden')) return;
    const players = state.players || [];
    const reveal = els.toggleRevealRoles.checked;
    const W = 520;
    const H = 400;
    const cx = W / 2;
    const cy = H / 2;
    const rx = 192;
    const ry = 148;

    const pos = {};
    players.forEach((p, i) => {
      const angle = (2 * Math.PI * i) / Math.max(1, players.length) - Math.PI / 2;
      pos[p.id] = {
        x: cx + rx * Math.cos(angle),
        y: cy + ry * Math.sin(angle),
        player: p
      };
    });

    const msgs = state.publicMessages || [];
    const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
    const lastPlayerMsg = [...msgs].reverse().find((m) => m.playerId && pos[m.playerId]);

    const typingIds = getTypingPlayerIds();
    const activeSpeakerId = typingIds[0] || (lastPlayerMsg && lastPlayerMsg.playerId) || null;
    let replyTargetId = null;
    if (lastPlayerMsg && (!typingInfo || typingInfo.playerId === lastPlayerMsg.playerId)) {
      if (lastPlayerMsg.replyToId) {
        const refMsg = msgs.find((m) => m.id === lastPlayerMsg.replyToId);
        if (refMsg && refMsg.playerId && pos[refMsg.playerId]) replyTargetId = refMsg.playerId;
      }
      if (!replyTargetId && lastPlayerMsg.replyToName) {
        const refP = players.find((x) => x.name === lastPlayerMsg.replyToName);
        if (refP) replyTargetId = refP.id;
      }
    }

    let beamSvg = '';
    if (activeSpeakerId && replyTargetId && activeSpeakerId !== replyTargetId && pos[activeSpeakerId] && pos[replyTargetId]) {
      const a = pos[activeSpeakerId];
      const b = pos[replyTargetId];
      const mx = (a.x + b.x) / 2 + (cy - (a.y + b.y) / 2) * 0.14;
      const my = (a.y + b.y) / 2 + (cx - (a.x + b.x) / 2) * 0.14;
      beamSvg = `
        <path class="rt-reply-line" d="M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}" fill="none" marker-end="url(#rtArrow)" />
      `;
    }

    let whisperBeamSvg = '';
    const recentWhisper = [...msgs.slice(-3)].reverse().find(
      (m) => m.type === 'WHISPER' && m.playerId && m.targetId && pos[m.playerId] && pos[m.targetId] && m.playerId !== m.targetId
    );
    if (recentWhisper) {
      const wa = pos[recentWhisper.playerId];
      const wb = pos[recentWhisper.targetId];
      const wmx = (wa.x + wb.x) / 2 + (cx - (wa.x + wb.x) / 2) * 0.22;
      const wmy = (wa.y + wb.y) / 2 + (cy - (wa.y + wb.y) / 2) * 0.22;
      whisperBeamSvg = `
        <path class="rt-whisper-line" d="M ${wa.x.toFixed(1)} ${wa.y.toFixed(1)} Q ${wmx.toFixed(1)} ${wmy.toFixed(1)} ${wb.x.toFixed(1)} ${wb.y.toFixed(1)}" fill="none" />
      `;
    }

    const MOOD_EMOJI = {
      angry: '💢',
      panic: '😰',
      thinking: '🤔',
      whisper: '🤫'
    };

    const svgNodes = players.map((p) => {
      const pt = pos[p.id];
      const isSpeaking = typingIds.length > 0 ? typingIds.includes(p.id) : activeSpeakerId === p.id;
      const isTarget = replyTargetId === p.id;
      const stampInfo = p.gmStamp ? STAMP_META[p.gmStamp] : null;
      const moodEmoji = p.alive && p.mood ? (MOOD_EMOJI[p.mood] || '') : '';
      const role = meta.roles[p.role];
      const ringStroke = isSpeaking ? '#38bdf8' : (isTarget ? '#f43f5e' : (reveal && role ? role.color : '#475569'));
      const avatarHtml = renderAvatar(p.name, p.occupation || '', { alive: p.alive, size: 42, stress: p.stress, mentalState: p.mentalState });
      return `
        <g class="rt-node ${p.alive ? '' : 'is-dead'}" data-dossier-id="${p.id}">
          <title>${escapeHtml(p.name)} (#${p.seat}) · Áp lực ${p.stress || 0}% · Bấm xem Hồ sơ mật</title>
          <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="25" fill="#0f172a" stroke="${ringStroke}" stroke-width="${isSpeaking ? 3.2 : 2}" />
          <foreignObject x="${(pt.x - 21).toFixed(1)}" y="${(pt.y - 21).toFixed(1)}" width="42" height="42">
            <div xmlns="http://www.w3.org/1999/xhtml" style="width:42px;height:42px;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;">${avatarHtml}</div>
          </foreignObject>
          ${moodEmoji ? `<text class="rt-mood-badge" x="${(pt.x + 20).toFixed(1)}" y="${(pt.y - 16).toFixed(1)}" text-anchor="middle" font-size="14">${moodEmoji}</text>` : ''}
          ${stampInfo ? `<text x="${(pt.x + 17).toFixed(1)}" y="${(pt.y + 18).toFixed(1)}" text-anchor="middle" font-size="13">${stampInfo.emoji}</text>` : ''}
          <rect x="${(pt.x - 36).toFixed(1)}" y="${(pt.y + 26).toFixed(1)}" width="72" height="16" rx="8" fill="rgba(15,23,42,0.88)" stroke="rgba(148,163,184,0.28)" stroke-width="0.8" />
          <text x="${pt.x.toFixed(1)}" y="${(pt.y + 37).toFixed(1)}" text-anchor="middle" fill="#f1f5f9" font-size="10" font-weight="700">${escapeHtml(p.name)}${reveal && role ? ` ${role.emoji}` : ''}</text>
        </g>
      `;
    }).join('');

    let speechCardHtml = '<div class="rt-speech-bubble muted small" style="text-align:center;">Chưa có phát ngôn nào trên bàn tròn. Hãy bấm "1 lượt tiếp" hoặc "Tự động thảo luận".</div>';
    if (lastMsg) {
      const sp = lastMsg.playerId ? players.find((x) => x.id === lastMsg.playerId) : null;
      const role = lastMsg.role ? meta.roles[lastMsg.role] : null;
      const thoughtBtn = renderThoughtToggleBtn(lastMsg.id, lastMsg.thought, lastMsg.thoughtDetail);
      const thoughtPanel = renderThoughtBox(lastMsg.id, lastMsg.thought, lastMsg.thoughtDetail);
      const speakerAvatar = sp
        ? renderAvatar(sp.name, sp.occupation || '', { alive: sp.alive, size: 32, stress: sp.stress, mentalState: sp.mentalState })
        : (lastMsg.type === 'GM' ? '<span class="gm-tag">👑</span>' : '<span class="badge">📢</span>');
      const authorLabel = lastMsg.type === 'GM'
        ? '👑 Quản trò'
        : (lastMsg.type === 'SYSTEM' ? '📢 Hệ thống' : escapeHtml(lastMsg.playerName || 'Người chơi'));
      const replyQuote = (lastMsg.replyToName && lastMsg.replyToSnippet)
        ? `<div class="muted small">↩️ Đáp lại <strong>${escapeHtml(lastMsg.replyToName)}</strong>: "${escapeHtml(lastMsg.replyToSnippet)}"</div>`
        : '';

      speechCardHtml = `
        <div class="rt-speech-bubble">
          <div class="rt-speech-header">
            ${speakerAvatar}
            <span>${authorLabel}</span>
            ${reveal && role ? `<span class="badge" style="color:${role.color}">${role.emoji} ${role.shortName}</span>` : ''}
            <span class="msg-time">${escapeHtml(lastMsg.timestamp || '')}</span>
            ${thoughtBtn}
          </div>
          ${replyQuote}
          <div class="rt-speech-text">${escapeHtml(lastMsg.content)}</div>
          ${thoughtPanel}
        </div>
      `;
    }

    els.roundTableView.innerHTML = `
      <svg class="round-table-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="rtTableGrad" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stop-color="rgba(30, 41, 59, 0.92)" />
            <stop offset="100%" stop-color="rgba(15, 23, 42, 0.96)" />
          </radialGradient>
          <marker id="rtArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
          </marker>
        </defs>
        <ellipse cx="${cx}" cy="${cy}" rx="${rx - 44}" ry="${ry - 34}" fill="url(#rtTableGrad)" stroke="rgba(148, 163, 184, 0.28)" stroke-width="2" />
        <ellipse cx="${cx}" cy="${cy}" rx="${rx - 60}" ry="${ry - 48}" fill="none" stroke="rgba(148, 163, 184, 0.14)" stroke-width="1" stroke-dasharray="4 4" />
        <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="rgba(148,163,184,0.48)" font-size="11" font-weight="800" letter-spacing="2">BÀN TRÒN SINH TỬ</text>
        <text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="rgba(148,163,184,0.36)" font-size="10">${state.phase === 'PRE_GAME' ? 'MỞ MÀN' : `NGÀY ${state.dayNumber}`}</text>
        ${beamSvg}
        ${whisperBeamSvg}
        ${svgNodes}
      </svg>
      <div class="rt-table-hint">💡 Bấm vào bất kỳ ghế nào để mở Hồ sơ mật · Đường tím đứt nét biểu thị thì thầm gần đây</div>
      ${speechCardHtml}
    `;
  }

  // --- CONFIDENTIAL DOSSIER MODAL ---
  function renderStressSparklineSvg(history, currentStress) {
    const raw = Array.isArray(history) && history.length > 0
      ? history.map((v) => Math.max(0, Math.min(100, Number(v) || 0)))
      : [Math.max(0, Math.min(100, Number(currentStress) || 0))];
    const ptsData = raw.length === 1 ? [raw[0], raw[0]] : raw;
    const W = 320;
    const H = 74;
    const padX = 12;
    const padY = 10;
    const innerW = W - padX * 2;
    const innerH = H - padY * 2;

    const coords = ptsData.map((val, i) => {
      const x = padX + (i / (ptsData.length - 1)) * innerW;
      const y = padY + (1 - val / 100) * innerH;
      return { x, y, val };
    });
    const polylinePts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const lastVal = ptsData[ptsData.length - 1];
    const strokeColor = getStressColor(lastVal);

    const dots = coords.map((c, i) => `
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${i === coords.length - 1 ? 3.5 : 2.2}" fill="${strokeColor}">
        <title>Mốc #${i + 1}: ${c.val}% áp lực</title>
      </circle>
    `).join('');

    return `
      <svg class="dossier-sparkline-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        <line x1="${padX}" y1="${padY}" x2="${W - padX}" y2="${padY}" stroke="rgba(239,68,68,0.22)" stroke-dasharray="3 3" />
        <line x1="${padX}" y1="${padY + innerH / 2}" x2="${W - padX}" y2="${padY + innerH / 2}" stroke="rgba(148,163,184,0.18)" stroke-dasharray="3 3" />
        <line x1="${padX}" y1="${H - padY}" x2="${W - padX}" y2="${H - padY}" stroke="rgba(148,163,184,0.2)" />
        <polyline fill="none" stroke="${strokeColor}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points="${polylinePts}" />
        ${dots}
      </svg>
    `;
  }

  function openDossierModal(playerId) {
    activeDossierPlayerId = playerId;
    renderDossierModal();
    if (els.dossierModal) els.dossierModal.classList.remove('hidden');
  }

  function renderDossierModal() {
    if (!els.dossierModalBody || !activeDossierPlayerId) return;
    const p = (state.players || []).find((x) => x.id === activeDossierPlayerId);
    if (!p) return;

    const reveal = els.toggleRevealRoles.checked;
    const role = meta.roles[p.role];
    const cog = meta.cognitiveProfiles[p.cognitiveProfile] || meta.cognitiveProfiles.NORMAL;
    const stampInfo = p.gmStamp ? STAMP_META[p.gmStamp] : null;
    const mind = (state.playerMinds && state.playerMinds[p.id]) || null;
    const claimedRole = p.claimedRole || (mind && mind.claimedRole) || '';
    const stress = Number(p.stress) || 0;
    const stressColor = getStressColor(stress);

    els.dossierModalTitle.textContent = `🗂️ Hồ sơ mật — #${p.seat} ${p.name}`;

    const framePlan = state.wolfFramePlan;
    const showWolfPlan = reveal && p.role === 'WEREWOLF' && framePlan;

    const mindNotes = (mind && Array.isArray(mind.notes)) ? mind.notes : [];
    const ownStrategy = (mind && mind.ownStrategy) ? mind.ownStrategy : '';

    const votes = (state.voteHistory || []).filter((v) => v.voterId === p.id);
    const playerGrudges = (state.grudges && Array.isArray(state.grudges[p.id])) ? state.grudges[p.id] : [];
    const MOOD_LABELS = {
      angry: '💢 Tức giận',
      panic: '😰 Hoảng loạn',
      thinking: '🤔 Đang suy tính',
      whisper: '🤫 Vừa thì thầm'
    };
    const moodLabel = p.alive && p.mood && MOOD_LABELS[p.mood] ? MOOD_LABELS[p.mood] : '';

    const mentalCls = p.alive && p.mentalState === 'BREAKDOWN'
      ? 'mental-breakdown'
      : (p.alive && p.mentalState === 'AWAKENED' ? 'mental-awakened' : '');
    const pRoom = p.roomId ? getRoomById(p.roomId) : null;
    const subQueue = Array.isArray(p.subconsciousQueue) ? p.subconsciousQueue : [];

    els.dossierModalBody.innerHTML = `
      <div class="dossier-top ${mentalCls}">
        <div class="dossier-portrait" style="position:relative;">
          ${renderAvatar(p.name, p.occupation || '', { alive: p.alive, size: 78, stress, mentalState: p.mentalState })}
          ${stampInfo ? `<span class="avatar-stamp-badge" title="${escapeHtml(stampInfo.label)}">${stampInfo.emoji}</span>` : ''}
        </div>
        <div class="dossier-meta">
          <div class="dossier-name">#${p.seat} ${escapeHtml(p.name)}</div>
          <div class="muted small">${escapeHtml(p.occupation || 'Chưa rõ nghề nghiệp')}</div>
          <div class="dossier-badges">
            <span class="badge" style="color:${p.alive ? '#6ee7b7' : '#fca5a5'}">${p.alive ? '✅ Còn sống' : `☠️ ${escapeHtml(p.deathReason || 'Đã chết')}`}</span>
            ${reveal && role ? `<span class="badge" style="color:${role.color}; border:1px solid ${role.color}55">${role.emoji} ${role.name}</span>` : ''}
            <span class="badge" style="color:${cog.color}; border:1px solid ${cog.color}55">${cog.emoji} ${cog.badge}</span>
            ${p.alive && pRoom ? `<span class="badge" style="color:${pRoom.color}; border:1px solid ${pRoom.color}55">${pRoom.emoji} ${escapeHtml(pRoom.name)}</span>` : ''}
            ${p.alive && p.mentalState === 'BREAKDOWN' ? `<span class="badge badge-breakdown">💥 Suy sụp tâm lý</span>` : ''}
            ${p.alive && p.mentalState === 'AWAKENED' ? `<span class="badge badge-awakened">⚡ Thức tỉnh</span>` : ''}
            ${moodLabel ? `<span class="badge">${moodLabel}</span>` : ''}
            ${claimedRole ? `<span class="claim-badge">🎭 Tự nhận: ${escapeHtml(claimedRole)}</span>` : ''}
            ${stampInfo ? `<span class="badge">Nhãn GM: ${stampInfo.emoji} ${escapeHtml(stampInfo.label)}</span>` : ''}
            ${p.survivedSeasons > 0 ? `<span class="badge badge-vet">🏅 Cựu binh M${p.survivedSeasons}</span>` : ''}
          </div>
        </div>
      </div>

      ${subQueue.length > 0 ? `
        <div class="dossier-section">
          <div class="dossier-section-title">💭 Ý nghĩ tiềm thức đang chờ (${subQueue.length})</div>
          <ul class="dossier-mind-list">${subQueue.map((s) => `<li>${escapeHtml(typeof s === 'string' ? s : (s.text || ''))}</li>`).join('')}</ul>
        </div>
      ` : ''}

      <div class="dossier-section">
        <div class="dossier-section-title">📋 Lý lịch &amp; Bí mật</div>
        <div class="small"><strong>Quá khứ:</strong> ${escapeHtml(p.backstory || 'Không rõ')}</div>
        <div class="small"><strong>Tính cách:</strong> ${escapeHtml(p.personality || 'Không rõ')}</div>
        <div class="dossier-secret"><strong>🔒 Bí mật đời tư:</strong> ${escapeHtml(p.personalSecret || 'Không có bí mật ẩn')}</div>
        <div class="small"><strong>📝 Ghi chú Quản trò:</strong> ${escapeHtml(p.gmNote || 'Chưa có ghi chú')}</div>
        ${showWolfPlan ? `
          <div class="dossier-wolf-plan">
            <strong>🐺 Kế hoạch đổ tội Ma Sói (Đêm ${escapeHtml(framePlan.nightNumber || '?')}):</strong>
            <div>Mục tiêu đổ tội: <strong>${escapeHtml(framePlan.targetName || '?')}</strong></div>
            <div>${escapeHtml(framePlan.plan || '')}</div>
          </div>
        ` : ''}
      </div>

      <div class="dossier-section">
        <div class="dossier-section-title">🧠 Tâm trí Tự chủ (Autonomous Mind)</div>
        <div class="dossier-strategy"><strong>Chiến lược riêng:</strong> ${escapeHtml(ownStrategy || 'AI chưa định hình chiến lược riêng.')}</div>
        ${mindNotes.length > 0
          ? `<ul class="dossier-mind-list">${mindNotes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>`
          : '<div class="muted small">Chưa có ghi chép cá nhân nào.</div>'}
      </div>

      <div class="dossier-section">
        <div class="dossier-section-title">💓 Biểu đồ Áp lực Tâm lý (<span style="color:${stressColor}">${stress}%</span>)</div>
        <div class="dossier-sparkline">${renderStressSparklineSvg(p.stressHistory, stress)}</div>
      </div>

      ${playerGrudges.length > 0 ? `
        <div class="dossier-section">
          <div class="dossier-section-title">💢 Mối thù / Bị nhắm bỏ phiếu (${playerGrudges.length})</div>
          <div class="small">Từng bị bỏ phiếu bởi: <strong>${playerGrudges.map((g) => escapeHtml(g)).join(', ')}</strong></div>
        </div>
      ` : ''}

      <div class="dossier-section">
        <div class="dossier-section-title">🗳️ Lịch sử Bỏ phiếu (${votes.length})</div>
        ${votes.length > 0
          ? `<div class="dossier-vote-list">${votes.map((v) => `
              <div class="dossier-vote-item">
                <span class="badge">Ngày ${escapeHtml(v.dayNumber)}</span>
                <span>Bỏ phiếu cho <strong>${escapeHtml(v.targetName || 'Bỏ qua')}</strong></span>
                ${v.reason ? `<span class="muted"> — ${escapeHtml(v.reason)}</span>` : ''}
              </div>
            `).join('')}</div>`
          : '<div class="muted small">Chưa có phiếu bầu nào được ghi nhận.</div>'}
      </div>
    `;
  }

  // --- SPLIT-SCREEN DUEL ARENA MODAL ---
  function openDuelModal() {
    const alive = (state.players || []).filter((p) => p.alive);
    if (alive.length < 2) {
      showToast('Cần ít nhất 2 người chơi còn sống để mở Đối chất 1v1.');
      return;
    }
    const prevA = els.duelFighterASelect.value;
    const prevB = els.duelFighterBSelect.value;
    const opts = alive.map((p) => `<option value="${p.id}">#${p.seat} ${escapeHtml(p.name)}</option>`).join('');
    els.duelFighterASelect.innerHTML = opts;
    els.duelFighterBSelect.innerHTML = opts;

    if (state.activeDuel) {
      if (alive.some((p) => p.id === state.activeDuel.playerAId)) els.duelFighterASelect.value = state.activeDuel.playerAId;
      if (alive.some((p) => p.id === state.activeDuel.playerBId)) els.duelFighterBSelect.value = state.activeDuel.playerBId;
    } else if (prevA && prevB && alive.some((p) => p.id === prevA) && alive.some((p) => p.id === prevB) && prevA !== prevB) {
      els.duelFighterASelect.value = prevA;
      els.duelFighterBSelect.value = prevB;
    } else if (alive.length >= 2) {
      els.duelFighterBSelect.selectedIndex = 1;
    }

    renderDuelModal();
    els.duelModal.classList.remove('hidden');
  }

  function renderDuelModal() {
    if (!els.duelArena || !els.duelTurnsFeed) return;
    const duel = state.activeDuel;
    const reveal = els.toggleRevealRoles.checked;
    const idA = (duel && duel.playerAId) || els.duelFighterASelect.value;
    const idB = (duel && duel.playerBId) || els.duelFighterBSelect.value;
    const pA = (state.players || []).find((x) => x.id === idA);
    const pB = (state.players || []).find((x) => x.id === idB);

    function renderFighterCard(p, sideCls, label, supportCount) {
      if (!p) return `<div class="duel-fighter ${sideCls} muted small">Chọn đấu thủ ${label}</div>`;
      const role = meta.roles[p.role];
      const stress = Number(p.stress) || 0;
      const stressColor = getStressColor(stress);
      return `
        <div class="duel-fighter ${sideCls}">
          <div>${renderAvatar(p.name, p.occupation || '', { alive: p.alive, size: 72, stress })}</div>
          <div class="duel-fighter-name">#${p.seat} ${escapeHtml(p.name)}</div>
          <div class="duel-fighter-occ">${escapeHtml(p.occupation || '')}</div>
          <div class="duel-fighter-score">Ủng hộ: ${supportCount}</div>
          <div class="player-badges" style="justify-content:center;">
            ${reveal && role ? `<span class="badge" style="color:${role.color}">${role.emoji} ${role.shortName}</span>` : ''}
            <span class="badge" style="color:${stressColor}">💓 ${stress}%</span>
          </div>
        </div>
      `;
    }

    const supportA = duel ? (Number(duel.supportA) || 0) : 0;
    const supportB = duel ? (Number(duel.supportB) || 0) : 0;
    const totalSup = supportA + supportB;
    const pctA = totalSup > 0 ? Math.round((supportA / totalSup) * 100) : 50;
    const pctB = 100 - pctA;

    els.duelArena.innerHTML = `
      <div class="duel-header-grid">
        ${renderFighterCard(pA, 'duel-fighter-a', 'A', supportA)}
        <div class="duel-vs">⚡VS</div>
        ${renderFighterCard(pB, 'duel-fighter-b', 'B', supportB)}
      </div>
      ${duel && duel.topic ? `<div class="duel-topic">🎯 Chủ đề: <strong>${escapeHtml(duel.topic)}</strong></div>` : ''}
      <div>
        <div class="duel-meter-bar">
          <div class="duel-meter-a" style="width:${pctA}%;"></div>
          <div class="duel-meter-b" style="width:${pctB}%;"></div>
        </div>
        <div class="duel-meter-labels">
          <span>${pA ? escapeHtml(pA.name) : 'A'} (${pctA}%)</span>
          <span>Độ nghiêng đám đông</span>
          <span>(${pctB}%) ${pB ? escapeHtml(pB.name) : 'B'}</span>
        </div>
      </div>
    `;

    const turns = (duel && Array.isArray(duel.turns)) ? duel.turns : [];
    if (turns.length === 0) {
      els.duelTurnsFeed.innerHTML = '<div class="muted small" style="text-align:center; padding:14px;">Chọn 2 đấu thủ ở trên và bấm <strong>⚔️ Bắt đầu Đối chất 1v1</strong> để kích hoạt tranh luận trực diện!</div>';
      return;
    }

    els.duelTurnsFeed.innerHTML = turns.map((t, idx) => {
      const turnId = `duel-turn-${duel.playerAId}-${duel.playerBId}-${idx}`;
      const isSideA = t.speakerId === duel.playerAId;
      const thoughtBtn = renderThoughtToggleBtn(turnId, t.thought, t.thoughtDetail);
      const thoughtPanel = renderThoughtBox(turnId, t.thought, t.thoughtDetail);
      return `
        <div class="msg-duel ${isSideA ? 'side-a' : 'side-b'}">
          <div class="msg-meta">
            <span class="msg-author">${isSideA ? '🔵' : '🔴'} ${escapeHtml(t.speakerName || 'Đấu thủ')}</span>
            <span class="msg-time">Lượt ${idx + 1}</span>
            ${thoughtBtn}
          </div>
          <div class="msg-content">${escapeHtml(t.content)}</div>
          ${thoughtPanel}
        </div>
      `;
    }).join('');
  }

  // --- TRUST GRAPH SVG RENDERER ---
  function renderTrustGraph() {
    const players = state.players || [];
    const matrix = state.trustMatrix || {};
    const reveal = els.toggleRevealRoles.checked;
    const W = 560;
    const H = 430;
    const cx = W / 2;
    const cy = H / 2;
    const R = 165;

    const pos = {};
    players.forEach((p, i) => {
      const angle = (2 * Math.PI * i) / players.length - Math.PI / 2;
      pos[p.id] = {
        x: cx + R * Math.cos(angle),
        y: cy + R * Math.sin(angle),
        player: p
      };
    });

    const edges = [];
    for (const [fromId, row] of Object.entries(matrix)) {
      if (!pos[fromId] || !row) continue;
      for (const [toId, score] of Object.entries(row)) {
        if (!pos[toId] || fromId === toId) continue;
        const val = Number(score) || 0;
        if (Math.abs(val) < 15) continue;
        if (trustFilter === 'SUSPECT' && val >= 0) continue;
        if (trustFilter === 'TRUST' && val <= 0) continue;
        if (trustFocusedPlayerId && fromId !== trustFocusedPlayerId && toId !== trustFocusedPlayerId) continue;
        edges.push({ fromId, toId, val });
      }
    }

    const edgePaths = edges.map((e) => {
      const a = pos[e.fromId];
      const b = pos[e.toId];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const pad = 28;
      const x1 = a.x + (dx / dist) * pad;
      const y1 = a.y + (dy / dist) * pad;
      const x2 = b.x - (dx / dist) * pad;
      const y2 = b.y - (dy / dist) * pad;
      // Curve slightly toward center to separate bidirectional arrows
      const mx = (x1 + x2) / 2 + (cy - (y1 + y2) / 2) * 0.14 - (dy / dist) * 14;
      const my = (y1 + y2) / 2 + (cx - (x1 + x2) / 2) * 0.14 + (dx / dist) * 14;
      const isTrust = e.val > 0;
      const color = isTrust ? '#10b981' : '#ef4444';
      const width = 1.2 + (Math.min(100, Math.abs(e.val)) / 100) * 2.8;
      const opacity = 0.35 + (Math.min(100, Math.abs(e.val)) / 100) * 0.55;
      return `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${width.toFixed(1)}" stroke-opacity="${opacity.toFixed(2)}" marker-end="url(#${isTrust ? 'arrowTrust' : 'arrowSuspect'})" />`;
    }).join('');

    const nodeEls = players.map((p) => {
      const pt = pos[p.id];
      const role = meta.roles[p.role];
      const isFocused = trustFocusedPlayerId === p.id;
      const stroke = isFocused ? '#fbbf24' : (reveal && role ? role.color : '#64748b');
      const fill = p.alive ? '#1e293b' : '#0f172a';
      const opacity = p.alive ? 1 : 0.45;
      return `
        <g class="trust-node" data-trust-node="${p.id}" opacity="${opacity}">
          <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="24" fill="${fill}" stroke="${stroke}" stroke-width="${isFocused ? 3 : 2}" />
          <text x="${pt.x.toFixed(1)}" y="${(pt.y - 2).toFixed(1)}" text-anchor="middle" fill="#f8fafc" font-size="11.5" font-weight="700">${escapeHtml(p.name)}</text>
          <text x="${pt.x.toFixed(1)}" y="${(pt.y + 12).toFixed(1)}" text-anchor="middle" fill="#94a3b8" font-size="9.5">${reveal && role ? role.emoji : `#${p.seat}`}${p.alive ? '' : '☠️'}</text>
        </g>
      `;
    }).join('');

    els.trustSvgWrap.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="arrowSuspect" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#ef4444" />
          </marker>
          <marker id="arrowTrust" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#10b981" />
          </marker>
        </defs>
        ${edgePaths}
        ${nodeEls}
      </svg>
    `;

    els.btnTrustClearFocus.classList.toggle('hidden', !trustFocusedPlayerId);

    if (trustFocusedPlayerId) {
      const p = players.find((x) => x.id === trustFocusedPlayerId);
      const outRow = matrix[trustFocusedPlayerId] || {};
      const outList = Object.entries(outRow)
        .filter(([, v]) => Math.abs(v) >= 15)
        .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
        .map(([id, v]) => {
          const name = players.find((x) => x.id === id)?.name || id;
          return v > 0 ? `<span style="color:#6ee7b7">Tin ${escapeHtml(name)} (+${v})</span>` : `<span style="color:#fca5a5">Nghi ${escapeHtml(name)} (${v})</span>`;
        });
      els.trustDetailBar.innerHTML = `<strong>${escapeHtml(p?.name || '')}</strong> đánh giá: ${outList.length > 0 ? outList.join(' · ') : 'Chưa có đánh giá nổi bật.'}`;
    } else {
      els.trustDetailBar.textContent = edges.length > 0
        ? `Đang hiển thị ${edges.length} mũi tên quan hệ. Bấm vào 1 nhân vật để lọc riêng.`
        : 'Chưa có dữ liệu Tin tưởng / Nghi ngờ (sẽ tự cập nhật sau các lượt thảo luận & bỏ phiếu Ban Ngày).';
    }
  }

  // --- WHISPER MODAL ---
  function openWhisperModal() {
    const alive = state.players.filter((p) => p.alive);
    if (alive.length < 2) {
      showToast('Cần ít nhất 2 người chơi còn sống để thì thầm.');
      return;
    }
    const opts = alive.map((p) => `<option value="${p.id}">#${p.seat} ${escapeHtml(p.name)}</option>`).join('');
    els.whisperFromSelect.innerHTML = opts;
    els.whisperToSelect.innerHTML = opts;
    if (alive.length >= 2) els.whisperToSelect.selectedIndex = 1;
    els.whisperHintInput.value = '';
    els.whisperModal.classList.remove('hidden');
  }

  // --- DEBRIEF MODAL ---
  function renderDebriefModal() {
    const u = state.tokenUsage || { totalTokens: 0, requests: 0 };
    els.debriefSummary.innerHTML = `
      <div><strong>${escapeHtml(state.winReason || 'Ván đấu đã kết thúc')}</strong></div>
      <div class="muted small" style="margin-top:4px;">Tổng số ngày: ${state.dayNumber} · Tổng Token: ${u.totalTokens.toLocaleString('en-US')} (${u.requests} lượt gọi)</div>
    `;

    els.debriefRoster.innerHTML = state.players.map((p) => {
      const r = meta.roles[p.role];
      const cog = meta.cognitiveProfiles[p.cognitiveProfile];
      return `
        <div class="debrief-roster-item">
          <span><strong>#${p.seat} ${escapeHtml(p.name)}</strong> <span class="muted">(${cog ? cog.badge : ''})</span></span>
          <span>
            <span class="badge" style="color:${r.color}">${r.emoji} ${r.shortName}</span>
            <span class="muted">${p.alive ? '✅' : `☠️ N${p.diedOnDay || '?'}`}</span>
          </span>
        </div>
      `;
    }).join('');

    if (els.debriefPlayerSelect.options.length === 0) {
      els.debriefPlayerSelect.innerHTML = state.players.map((p) => {
        const r = meta.roles[p.role];
        return `<option value="${p.id}">#${p.seat} ${escapeHtml(p.name)} (${r.emoji} ${r.shortName})</option>`;
      }).join('');
      const wolf = state.players.find((p) => p.role === 'WEREWOLF');
      if (wolf) els.debriefPlayerSelect.value = wolf.id;
    }

    const interviews = state.postGameInterviews || [];
    els.debriefInterviewsFeed.innerHTML = interviews.length === 0
      ? '<div class="muted small" style="text-align:center; padding:12px;">Chọn 1 nhân vật ở trên (VD: Ma Sói hoặc Thiên tài L) rồi bấm Phỏng vấn!</div>'
      : interviews.map((it) => {
          const r = meta.roles[it.role];
          const thoughtBtnHtml = renderThoughtToggleBtn(it.id, it.thought, it.thoughtDetail);
          const thoughtHtml = renderThoughtBox(it.id, it.thought, it.thoughtDetail);
          return `
            <div class="msg-player">
              <div class="msg-meta">
                <span class="msg-author">🎙️ ${escapeHtml(it.playerName)}</span>
                <span class="badge" style="color:${r.color}">${r.emoji} ${r.shortName}</span>
                <span class="msg-time">${escapeHtml(it.timestamp)}</span>
                ${thoughtBtnHtml}
              </div>
              <div class="msg-content">${escapeHtml(it.content)}</div>
              ${thoughtHtml}
            </div>
          `;
        }).join('');
  }

  // --- SETTINGS MODAL ---
  function openSettingsModal() {
    els.cfgProvider.value = config.provider || 'gemini';
    els.cfgGeminiKey.value = config.geminiApiKey || '';
    els.cfgGeminiModel.value = config.geminiModel || 'gemini-2.5-flash';
    els.cfgGeminiGeniusModel.value = config.geminiGeniusModel || '';
    els.cfgOpenRouterKey.value = config.openrouterApiKey || '';
    els.cfgOpenRouterModel.value = config.openrouterModel || 'google/gemini-2.5-flash';
    els.cfgOpenRouterGeniusModel.value = config.openrouterGeniusModel || '';
    els.cfgOpenRouterBaseUrl.value = config.openrouterBaseUrl || 'https://openrouter.ai/api/v1';
    document.getElementById('allowSelfHeal').checked = config.allowWitchSelfHeal !== false;
    document.getElementById('sessionKeys').classList.toggle('hidden', Boolean(config.secureStorageAvailable));
    els.cfgTurnDelay.value = String(config.turnDelayMs || 2200);
    els.cfgDelayLabel.textContent = `${els.cfgTurnDelay.value} ms`;
    els.testResultBox.classList.add('hidden');
    syncSettingsProviderFields();
    els.settingsModal.classList.remove('hidden');
  }

  function syncSettingsProviderFields() {
    const p = els.cfgProvider.value;
    els.cfgGeminiFields.classList.toggle('hidden', p !== 'gemini');
    els.cfgOpenRouterFields.classList.toggle('hidden', p !== 'openrouter');
    els.cfgDemoNotice.classList.toggle('hidden', p !== 'demo');
  }

  function readSettingsForm() {
    return {
      provider: els.cfgProvider.value,
      geminiApiKey: els.cfgGeminiKey.value.trim(),
      geminiModel: els.cfgGeminiModel.value.trim() || 'gemini-2.5-flash',
      geminiGeniusModel: els.cfgGeminiGeniusModel.value.trim(),
      openrouterApiKey: els.cfgOpenRouterKey.value.trim(),
      openrouterModel: els.cfgOpenRouterModel.value.trim() || 'google/gemini-2.5-flash',
      openrouterGeniusModel: els.cfgOpenRouterGeniusModel.value.trim(),
      openrouterBaseUrl: els.cfgOpenRouterBaseUrl.value.trim() || 'https://openrouter.ai/api/v1',
      allowWitchSelfHeal: document.getElementById("allowSelfHeal").checked,
      turnDelayMs: Number(els.cfgTurnDelay.value) || 2200
    };
  }

  async function handleLoadModels(targetDatalistEl) {
    const formCfg = readSettingsForm();
    els.testResultBox.className = 'test-result';
    els.testResultBox.textContent = 'Đang tải danh sách model từ API...';
    els.testResultBox.classList.remove('hidden');
    const res = await window.api.listModels(formCfg);
    if (res.ok && res.models && res.models.length > 0) {
      targetDatalistEl.innerHTML = res.models.map((m) => `<option value="${escapeHtml(m)}"></option>`).join('');
      els.testResultBox.classList.add('ok');
      els.testResultBox.textContent = `✅ Đã tải ${res.models.length} models! Bấm vào ô Model để chọn.`;
    } else {
      els.testResultBox.classList.add('err');
      els.testResultBox.textContent = `❌ ${res.message || 'Không tìm thấy model nào.'}`;
    }
  }

  // --- VOTE & NIGHT RESOLVE MODALS ---
  function resolveVotersForTarget(result, targetId) {
    const players = state.players || [];
    const byId = new Map(players.map((p) => [p.id, p]));
    const out = [];

    if (result && Array.isArray(result.ranked)) {
      const entry = result.ranked.find((r) => r.playerId === targetId);
      if (entry && Array.isArray(entry.voters) && entry.voters.length > 0) {
        for (const v of entry.voters) {
          if (typeof v === 'string') {
            const vp = byId.get(v);
            out.push({ voterId: v, voterName: vp ? vp.name : v, reason: '' });
          } else if (v && v.voterId) {
            out.push({ voterId: v.voterId, voterName: v.voterName || (byId.get(v.voterId)?.name || v.voterId), reason: v.reason || '' });
          }
        }
        return out;
      }
    }

    if (result && Array.isArray(result.votes) && result.votes.length > 0) {
      for (const v of result.votes) {
        if ((targetId === null && !v.targetId) || (targetId !== null && v.targetId === targetId)) {
          out.push({
            voterId: v.voterId,
            voterName: v.voterName || (byId.get(v.voterId)?.name || v.voterId),
            reason: v.reason || ''
          });
        }
      }
      if (out.length > 0) return out;
    }

    const hist = (state.voteHistory || []).filter((v) => v.dayNumber === state.dayNumber);
    for (const v of hist) {
      if ((targetId === null && !v.targetId) || (targetId !== null && v.targetId === targetId)) {
        out.push({
          voterId: v.voterId,
          voterName: v.voterName || (byId.get(v.voterId)?.name || v.voterId),
          reason: v.reason || ''
        });
      }
    }
    return out;
  }

  function openVoteModal(result) {
    if (!result) return;
    const players = state.players || [];
    const byId = new Map(players.map((p) => [p.id, p]));
    const topSet = new Set(result.topSuspectIds || []);

    const cards = (result.ranked || []).map((r) => {
      const targetP = byId.get(r.playerId);
      const voters = resolveVotersForTarget(result, r.playerId);
      const isTop = topSet.has(r.playerId);
      const targetAvatar = targetP
        ? renderAvatar(targetP.name, targetP.occupation || '', { alive: targetP.alive, size: 44, stress: targetP.stress, mentalState: targetP.mentalState })
        : '';
      const voterChips = voters.map((v) => {
        const vp = byId.get(v.voterId);
        const vAvatar = vp
          ? renderAvatar(vp.name, vp.occupation || '', { alive: vp.alive, size: 22, stress: vp.stress, mentalState: vp.mentalState })
          : '';
        return `
          <span class="ballot-voter-chip" title="${escapeHtml(v.voterName)}${v.reason ? `: ${escapeHtml(v.reason)}` : ''}">
            ${vAvatar}
            <span>${escapeHtml(v.voterName)}</span>
          </span>
        `;
      }).join('');

      return `
        <div class="ballot-card ${isTop ? 'top-voted' : ''}">
          <div class="ballot-target">
            ${targetAvatar}
            <div class="ballot-target-info">
              <div class="ballot-target-name">${escapeHtml(r.playerName)}${targetP ? ` <span class="muted small">#${targetP.seat}</span>` : ''}</div>
              <div class="muted small">${targetP ? escapeHtml(targetP.occupation || '') : ''}</div>
            </div>
            <span class="ballot-count">${r.count} phiếu</span>
          </div>
          <div class="ballot-voters">
            ${voterChips || '<span class="muted small">Không rõ người bỏ phiếu</span>'}
          </div>
        </div>
      `;
    });

    if (result.skipCount > 0) {
      const skipVoters = resolveVotersForTarget(result, null);
      const skipChips = skipVoters.map((v) => {
        const vp = byId.get(v.voterId);
        const vAvatar = vp
          ? renderAvatar(vp.name, vp.occupation || '', { alive: vp.alive, size: 22, stress: vp.stress })
          : '';
        return `
          <span class="ballot-voter-chip" title="${escapeHtml(v.voterName)}${v.reason ? `: ${escapeHtml(v.reason)}` : ''}">
            ${vAvatar}
            <span>${escapeHtml(v.voterName)}</span>
          </span>
        `;
      }).join('');
      cards.push(`
        <div class="ballot-card">
          <div class="ballot-target">
            <div class="ballot-target-info">
              <div class="ballot-target-name muted">⏭️ Bỏ qua / Không treo</div>
            </div>
            <span class="ballot-count">${result.skipCount} phiếu</span>
          </div>
          ${skipChips ? `<div class="ballot-voters">${skipChips}</div>` : ''}
        </div>
      `);
    }

    els.voteTallyList.innerHTML = cards.length > 0
      ? `<div class="ballot-grid">${cards.join('')}</div>`
      : '<div class="muted">Không có phiếu nào.</div>';

    const alive = state.players.filter((p) => p.alive);
    const opts = [`<option value="">— Không xử tử ai hôm nay —</option>`];
    alive.forEach((p) => {
      const selected = result.recommendedLynchId === p.id ? 'selected' : '';
      opts.push(`<option value="${p.id}" ${selected}>Xử tử: ${escapeHtml(p.name)} (Ghế ${p.seat})</option>`);
    });
    els.voteLynchSelect.innerHTML = opts.join('');
    els.btnRunDefense.disabled = !result.topSuspectIds || result.topSuspectIds.length === 0;
    els.voteModal.classList.remove('hidden');
  }

  function openResolveNightModal() {
    const preview = state.nightPreview || { deaths: [] };
    els.resolveNightDetails.innerHTML = `
      <div>🛡️ <strong>Bảo vệ:</strong> ${escapeHtml(preview.guardTargetName || 'Chưa chọn')}</div>
      <div>🔮 <strong>Tiên tri:</strong> ${escapeHtml(preview.seerTargetName || 'Chưa chọn')}${preview.seerResult ? ` → <span>${escapeHtml(preview.seerResult)}</span>` : ''}</div>
      <div>🐺 <strong>Ma Sói cắn:</strong> ${escapeHtml(preview.wolfTargetName || 'Chưa chọn')} ${preview.savedByGuard ? '<span style="color:#6ee7b7">(Đã được Bảo vệ chặn!)</span>' : ''}</div>
      <div>🧪 <strong>Phù thủy:</strong> ${preview.witchHealUsed ? 'Đã dùng bình Cứu' : 'Không dùng bình Cứu'}${preview.poisonTargetName ? ` · Đã dùng bình Độc lên <strong>${escapeHtml(preview.poisonTargetName)}</strong>` : ''}</div>
    `;

    const predictedIds = new Set((preview.deaths || []).map((d) => d.playerId));
    const alive = state.players.filter((p) => p.alive);
    els.resolveDeathCheckboxes.innerHTML = alive.map((p) => `
      <label class="death-checkbox-item">
        <input type="checkbox" value="${p.id}" ${predictedIds.has(p.id) ? 'checked' : ''} />
        <span>${escapeHtml(p.name)} (#${p.seat})</span>
      </label>
    `).join('');
    els.resolveAnnouncementInput.value = '';
    els.resolveNightModal.classList.remove('hidden');
  }

  // --- EVENT LISTENERS ---
  els.cfgProvider.addEventListener('change', syncSettingsProviderFields);
  els.cfgTurnDelay.addEventListener('input', () => {
    els.cfgDelayLabel.textContent = `${els.cfgTurnDelay.value} ms`;
  });

  els.btnSettings.addEventListener('click', openSettingsModal);
  els.providerPill.addEventListener('click', openSettingsModal);
  els.btnLoadGeminiModels.addEventListener('click', () => handleLoadModels(els.geminiModelsList));
  els.btnLoadOpenRouterModels.addEventListener('click', () => handleLoadModels(els.openRouterModelsList));

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-close-modal');
      document.getElementById(id).classList.add('hidden');
    });
  });

  els.btnTestConn.addEventListener('click', async () => {
    const formCfg = readSettingsForm();
    els.testResultBox.className = 'test-result';
    els.testResultBox.textContent = 'Đang kiểm tra kết nối...';
    els.testResultBox.classList.remove('hidden');
    const res = await window.api.testConnection(formCfg);
    els.testResultBox.classList.add(res.ok ? 'ok' : 'err');
    els.testResultBox.textContent = res.ok
      ? `✅ ${res.message}${res.sample ? ` — "${res.sample}"` : ''}`
      : `❌ ${res.message}`;
  });

  els.btnSaveSettings.addEventListener('click', async () => {
    try {
      config = await window.api.saveConfig(readSettingsForm());
    } catch {
      showToast('Không thể lưu cài đặt. Kiểm tra kho khóa và quyền ghi tệp.');
      return;
    }
    els.settingsModal.classList.add('hidden');
    updateProviderPill();
    showToast('Đã lưu cài đặt AI v6.5!', true);
  });

  // #6 Spotlight Stage click-to-dismiss
  if (els.spotlightOverlay) {
    els.spotlightOverlay.addEventListener('click', hideSpotlight);
  }

  for (const name of ['players', 'chat', 'gm']) {
    const { trigger, drawer } = getDrawerPair(name);
    trigger.addEventListener('click', () => {
      if (config.focusMode) els.btnToggleFocusMode.click();
      setDrawerOpen(name, !isDrawerOpen(name));
    });
    drawer.querySelector('.drawer-close-btn').addEventListener('click', () => {
      setDrawerOpen(name, false);
      trigger.focus();
    });
  }

  // v5 Map-First Drawer checkbox listeners (keep .is-open, aria-expanded, and view toggle in sync)
  if (els.drawerPlayersToggle) {
    els.drawerPlayersToggle.addEventListener('change', () => syncDrawerVisualState('players'));
  }
  if (els.drawerChatToggle) {
    els.drawerChatToggle.addEventListener('change', () => {
      syncDrawerVisualState('chat');
      if (els.drawerChatToggle.checked) {
        scrollActiveChatFeedToBottom();
      } else if (isMapFirstLayout && activeChatView === 'CHAT') {
        activeChatView = 'MAP';
        syncCenterNightView();
      }
    });
  }
  if (els.drawerGmToggle) {
    els.drawerGmToggle.addEventListener('change', () => syncDrawerVisualState('gm'));
  }

  // Appearance Popover (Theme / Font Size / Focus Mode / CCTV Mode)
  if (els.btnAppearance && els.appearancePopover) {
    els.btnAppearance.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = els.appearancePopover.classList.toggle('hidden') === false;
      els.btnAppearance.setAttribute('aria-expanded', String(isOpen));
    });
    els.appearancePopover.addEventListener('click', (e) => {
      e.stopPropagation();
      const themeBtn = e.target.closest && e.target.closest('[data-set-theme]');
      if (themeBtn) {
        const uiTheme = themeBtn.getAttribute('data-set-theme');
        config = { ...config, uiTheme };
        applyAppearance();
        window.api.saveConfig({ uiTheme });
        return;
      }
      const fontBtn = e.target.closest && e.target.closest('[data-set-font]');
      if (fontBtn) {
        const uiFontSize = fontBtn.getAttribute('data-set-font');
        config = { ...config, uiFontSize };
        applyAppearance();
        window.api.saveConfig({ uiFontSize });
        return;
      }
      if (e.target.closest && e.target.closest('#btnToggleFocusMode')) {
        const focusMode = !Boolean(config.focusMode);
        config = { ...config, focusMode };
        if (isMapFirstLayout && focusMode) closeAllDrawers();
        applyAppearance();
        window.api.saveConfig({ focusMode });
        return;
      }
      if (e.target.closest && e.target.closest('#btnToggleCctvMode')) {
        const cctvMode = !Boolean(config.cctvMode);
        config = { ...config, cctvMode };
        applyAppearance();
        window.api.saveConfig({ cctvMode });
      }
    });
    document.addEventListener('click', () => {
      els.appearancePopover.classList.add('hidden');
      els.btnAppearance.setAttribute('aria-expanded', 'false');
    });
  }

  // Chat vs 6-Room Facility Map vs Round Table View toggle
  if (els.chatViewToggle) {
    els.chatViewToggle.addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('[data-chat-view]');
      if (!btn) return;
      const view = btn.getAttribute('data-chat-view');
      if (!view) return;
      if (isMapFirstLayout) {
        activeChatView = view;
        if (view === 'MAP') {
          setDrawerOpen('chat', false);
          syncCenterNightView();
          renderFacilityMapView();
        } else if (view === 'CHAT') {
          syncCenterNightView();
          setDrawerOpen('chat', true);
          renderFacilityMapView();
          scrollActiveChatFeedToBottom();
        } else if (view === 'TABLE') {
          syncCenterNightView();
          renderRoundTableView();
        }
        return;
      }
      if (view === activeChatView) return;
      activeChatView = view;
      syncCenterNightView();
      if (activeChatView === 'MAP') renderFacilityMapView();
      else if (activeChatView === 'TABLE') renderRoundTableView();
      else els.publicChatFeed.scrollTop = els.publicChatFeed.scrollHeight;
    });
  }

  // Multi-Room Camera Tabs click handler
  if (els.roomTabsBar) {
    els.roomTabsBar.addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('[data-room-tab]');
      if (!btn) return;
      const roomId = btn.getAttribute('data-room-tab');
      if (!roomId) return;
      activeRoomId = roomId;
      if (pinnedRoom) setPin(roomId);
      markRoomRead(roomId);
      renderAll();
      if (autoChatStatus.running && state.phase === 'DAY' && !parallelRoomsMode) {
        window.api.startAutoChat({ roomIdFilter: getActiveRoomFilter(), parallelAllRooms: false });
      }
    });
  }

  // Parallel All-Rooms toggle button
  if (els.btnParallelRooms) {
    els.btnParallelRooms.addEventListener('click', async () => {
      parallelRoomsMode = !parallelRoomsMode;
      syncParallelRoomsBtn();
      showToast(
        parallelRoomsMode
          ? '⚡ Đã bật chế độ Song song tất cả phòng!'
          : '🎯 Đã chuyển sang chế độ Chỉ phòng đang xem.',
        true
      );
      if (autoChatStatus.running && state.phase === 'DAY') {
        await window.api.startAutoChat({
          roomIdFilter: getActiveRoomFilter(),
          parallelAllRooms: parallelRoomsMode
        });
      }
    });
  }

  // Subconscious Inception modal helpers & events
  function openInceptionModal(preselectPlayerId = null) {
    const alive = (state.players || []).filter((p) => p.alive);
    if (alive.length === 0) {
      showToast('Không còn nhân vật nào còn sống để gieo ý nghĩ tiềm thức.');
      return;
    }
    els.inceptionPlayerSelect.innerHTML = alive
      .map((p) => `<option value="${p.id}">#${p.seat} ${escapeHtml(p.name)}${p.roomId ? ` (${getRoomById(p.roomId).emoji} ${escapeHtml(getRoomById(p.roomId).shortName)})` : ''}</option>`)
      .join('');
    if (preselectPlayerId && alive.some((p) => p.id === preselectPlayerId)) {
      els.inceptionPlayerSelect.value = preselectPlayerId;
    }
    els.inceptionTextInput.value = '';
    els.inceptionModal.classList.remove('hidden');
    els.inceptionTextInput.focus();
  }

  if (els.btnOpenInception) {
    els.btnOpenInception.addEventListener('click', () => openInceptionModal(null));
  }
  if (els.btnPreOpenInception) {
    els.btnPreOpenInception.addEventListener('click', () => openInceptionModal(null));
  }
  if (els.inceptionModal) {
    els.inceptionModal.addEventListener('click', (e) => {
      const presetBtn = e.target.closest && e.target.closest('[data-inception-preset]');
      if (!presetBtn) return;
      els.inceptionTextInput.value = presetBtn.getAttribute('data-inception-preset') || '';
      els.inceptionTextInput.focus();
    });
  }
  if (els.btnConfirmInception) {
    els.btnConfirmInception.addEventListener('click', async () => {
      const playerId = els.inceptionPlayerSelect.value;
      const text = els.inceptionTextInput.value.trim();
      if (!playerId || !text) {
        showToast('Hãy chọn nhân vật và nhập nội dung ý nghĩ tiềm thức.');
        return;
      }
      if (typeof window.api.injectSubconscious !== 'function') {
        showToast('API injectSubconscious chưa sẵn sàng.');
        return;
      }
      els.btnConfirmInception.disabled = true;
      try {
        const res = await window.api.injectSubconscious({ playerId, text });
        if (res && res.state) state = res.state;
        else if (res && res.players) state = res;
        els.inceptionModal.classList.add('hidden');
        renderAll();
        const target = (state.players || []).find((p) => p.id === playerId);
        showToast(`💭 Đã gieo ý nghĩ tiềm thức vào ${target ? target.name : 'AI'}!`, true);
      } catch (err) {
        showToast(err.message || 'Lỗi khi gieo ý nghĩ tiềm thức.');
      } finally {
        els.btnConfirmInception.disabled = false;
      }
    });
  }

  // Pending Hunter Shot activation
  if (els.btnRunHunterShot) {
    els.btnRunHunterShot.addEventListener('click', async () => {
      if (typeof window.api.runHunterShot !== 'function') {
        showToast('API runHunterShot chưa sẵn sàng.');
        return;
      }
      const pending = state.pendingHunterShot;
      els.btnRunHunterShot.disabled = true;
      els.btnRunHunterShot.textContent = '🔫 Thợ săn đang ngắm bắn...';
      try {
        const res = await window.api.runHunterShot();
        if (res && res.ok === false && res.message) {
          showToast(res.message);
        } else {
          if (res && res.state) state = res.state;
          else if (res && res.snapshot) state = res.snapshot;
          else if (res && res.players) state = res;
          renderAll();
          const hunterP = pending && (state.players || []).find((x) => x.id === pending.hunterId);
          const victimName = (res && (res.targetName || (res.result && res.result.targetName))) || '';
          showSpotlight({
            kind: 'hunter',
            badge: '🔫 PHÁT SÚNG CUỐI CÙNG CỦA THỢ SĂN',
            title: `${(pending && pending.hunterName) || 'Thợ săn'} nổ súng!`,
            sub: victimName ? `Kéo theo mục tiêu: ${victimName}` : 'Phát súng sinh tử đã vang lên!',
            avatarHtml: hunterP ? renderAvatar(hunterP.name, hunterP.occupation || '', { alive: false, size: 72, stress: 100, mentalState: hunterP.mentalState }) : ''
          });
        }
      } catch (err) {
        showToast(err.message || 'Lỗi khi kích hoạt phát súng Thợ săn.');
      } finally {
        els.btnRunHunterShot.disabled = false;
        els.btnRunHunterShot.textContent = '🔫 Kích hoạt phát súng Thợ săn';
      }
    });
  }

  // Round Table click-to-open-dossier
  if (els.roundTableView) {
    els.roundTableView.addEventListener('click', (e) => {
      const node = e.target.closest && e.target.closest('[data-dossier-id]');
      if (!node) return;
      const id = node.getAttribute('data-dossier-id');
      if (id) openDossierModal(id);
    });
  }

  // Duel Arena modal listeners (kept for modal compatibility)
  if (els.duelFighterASelect) {
    els.duelFighterASelect.addEventListener('change', renderDuelModal);
  }
  if (els.duelFighterBSelect) {
    els.duelFighterBSelect.addEventListener('change', renderDuelModal);
  }
  if (els.btnStartDuel) {
    els.btnStartDuel.addEventListener('click', async () => {
      const playerAId = els.duelFighterASelect.value;
      const playerBId = els.duelFighterBSelect.value;
      if (!playerAId || !playerBId || playerAId === playerBId) {
        showToast('Hãy chọn 2 đấu thủ khác nhau để mở Đối chất 1v1.');
        return;
      }
      const topic = els.duelTopicInput.value.trim() || null;
      els.btnStartDuel.disabled = true;
      els.btnStartDuel.textContent = '⚔️ Đang đối chất...';
      try {
        const res = await window.api.runDuel({ playerAId, playerBId, topic });
        if (res && res.ok) {
          if (res.state) state = res.state;
          renderAll();
          renderDuelModal();
        } else if (res && res.message) {
          showToast(res.message);
        }
      } catch (err) {
        showToast(err.message || 'Lỗi khi chạy Đối chất 1v1.');
      } finally {
        els.btnStartDuel.disabled = false;
        els.btnStartDuel.textContent = '⚔️ Bắt đầu Đối chất 1v1';
      }
    });
  }

  // Mini Live Stage click-to-filter
  if (els.miniStage) {
    els.miniStage.addEventListener('click', (e) => {
      const btn = e.target.closest && e.target.closest('[data-stage-player]');
      if (!btn) return;
      const id = btn.getAttribute('data-stage-player');
      if (!id) return;
      chatFilterPlayerId = chatFilterPlayerId === id ? 'ALL' : id;
      if (isMapFirstLayout && chatFilterPlayerId !== 'ALL') {
        setDrawerOpen('chat', true);
      }
      renderPlayersList();
      renderMiniStage();
      renderPublicChat();
    });
  }

  els.toggleRevealRoles.addEventListener('change', () => {
    window.api.saveConfig({ revealRolesToGm: els.toggleRevealRoles.checked });
    renderAll();
  });

  els.toggleInnerThoughts.addEventListener('change', () => {
    if (!els.toggleInnerThoughts.checked) {
      expandedThoughtIds.clear();
    }
    window.api.saveConfig({ showInnerThoughts: els.toggleInnerThoughts.checked });
    renderAll();
  });

  // --- #7 AUTO-SAVE RECOVERY BANNER ---
  async function refreshAutoSaveBanner() {
    if (!els.autoSaveBanner || typeof window.api.getAutoSaveMeta !== 'function') return;
    if (state.phase !== 'LOBBY') {
      els.autoSaveBanner.classList.add('hidden');
      return;
    }
    try {
      const metaInfo = await window.api.getAutoSaveMeta();
      if (window.MainMenu) {
        window.MainMenu.syncResumeState({ activePhase: state.phase, dayNumber: state.dayNumber, autoSaveMeta: metaInfo });
      }
      if (!metaInfo) {
        els.autoSaveBanner.classList.add('hidden');
        return;
      }
      const phaseLabel = metaInfo.phase === 'PRE_GAME'
        ? 'Mở màn'
        : (metaInfo.phase === 'NIGHT' ? `Đêm ${metaInfo.dayNumber || 1}` : `Ngày ${metaInfo.dayNumber || 1}`);
      const timeStr = metaInfo.savedAt ? new Date(metaInfo.savedAt).toLocaleString('vi-VN') : '';
      const aliveStr = typeof metaInfo.aliveCount === 'number' ? ` · ${metaInfo.aliveCount} người còn sống` : '';
      els.autoSaveInfo.innerHTML = `Phát hiện ván dang dở: <strong>${escapeHtml(phaseLabel)}</strong>${aliveStr} · <strong>${metaInfo.messageCount || 0}</strong> tin nhắn${timeStr ? ` <span class="muted small">(${escapeHtml(timeStr)})</span>` : ''}`;
      els.autoSaveBanner.classList.remove('hidden');
    } catch (_err) {
      els.autoSaveBanner.classList.add('hidden');
    }
  }

  if (els.btnResumeAutoSave) {
    els.btnResumeAutoSave.addEventListener('click', async () => {
      if (typeof window.api.resumeAutoSave !== 'function') return;
      const res = await window.api.resumeAutoSave();
      if (res && res.ok && res.state) {
        state = res.state;
        prevPhase = state.phase;
        prevDayNumber = state.dayNumber;
        prevTimeSlot = state.timeSlot || 'PRE_GAME';
        hidePhaseOverlay();
        seenMsgIds.clear();
        (state.publicMessages || []).forEach((m) => seenMsgIds.add(m.id));
        resetRoomReadCounts();
        lobbyDraft = state.players.map((p) => ({ ...p }));
        els.autoSaveBanner.classList.add('hidden');
        if (isMapFirstLayout) {
          activeChatView = 'MAP';
          closeAllDrawers();
          if (state.phase === 'NIGHT') setDrawerOpen('chat', true);
        }
        renderAll();
        if (window.MainMenu) window.MainMenu.close();
        showToast('Đã khôi phục ván đấu dang dở!', true);
      } else {
        showToast((res && res.message) || 'Không thể khôi phục ván đấu.');
      }
    });
  }

  if (els.btnDismissAutoSave) {
    els.btnDismissAutoSave.addEventListener('click', async () => {
      if (typeof window.api.clearAutoSave === 'function') {
        await window.api.clearAutoSave();
      }
      els.autoSaveBanner.classList.add('hidden');
      showToast('Đã xóa bản tự lưu.', true);
    });
  }

  // --- #5 CASE TIMELINE / EVIDENCE BOARD ---
  const TIMELINE_KIND_CLASS = {
    RULES: 'kind-rules',
    CLAIM: 'kind-claim',
    DUEL: 'kind-duel',
    WHISPER: 'kind-whisper',
    VOTE: 'kind-vote',
    LYNCH: 'kind-lynch',
    NIGHT_DEATH: 'kind-death',
    PEACEFUL_NIGHT: 'kind-peaceful',
    END: 'kind-end'
  };

  function jumpToPublicMessage(msgId) {
    if (!msgId) return;
    const message = state.publicMessages.find(m => m.id === msgId);
    if (!message) {
      showToast('Tin gốc không còn trong lịch sử.');
      return;
    }
    if (els.timelineModal) els.timelineModal.classList.add('hidden');
    if (config.focusMode) els.btnToggleFocusMode.click();
    if (!previousView) {
      previousView = {
        camera: window.PixelMap.getCameraState(), roomId: activeRoomId,
        drawer: ['players', 'chat', 'gm'].find(isDrawerOpen), view: activeChatView,
        nightTab: activeNightCenterTab, filter: chatFilterPlayerId, pin: pinnedRoom
      };
    }
    cameraBack.hidden = false;
    setPin(null);
    const room = message.crimeScene?.roomId || message.roomId;
    if (window.PixelMap.ROOMS[room]) activeRoomId = room;
    if (state.phase === 'NIGHT') {
      activeNightCenterTab = 'DAY_CHAT';
    } else {
      activeChatView = 'CHAT';
    }
    chatFilterPlayerId = 'ALL';
    if (isMapFirstLayout) {
      setDrawerOpen('chat', true);
    }
    renderAll();
    window.PixelMap.focusRoom(activeRoomId);
    const targetEl = els.publicChatFeed.querySelector(`[data-msg-id="${CSS.escape(msgId)}"]`);
    if (targetEl) {
      requestAnimationFrame(() => targetEl.scrollIntoView({ block: 'center' }));
      targetEl.classList.remove('msg-flash');
      void targetEl.offsetWidth;
      targetEl.classList.add('msg-flash');
    }
  }

  function renderTimelineModal() {
    if (!els.timelineBoard) return;
    const items = Array.isArray(state.caseTimeline) ? state.caseTimeline : [];
    if (items.length === 0) {
      els.timelineBoard.innerHTML = '<div class="muted small" style="text-align:center; padding:24px;">Chưa có chứng cứ hay sự kiện quan trọng nào được ghi nhận trong vụ án này.</div>';
      return;
    }

    const groups = new Map();
    for (const item of items) {
      const dayNum = Number(item.dayNumber) || 0;
      const key = dayNum === 0 ? 'Mở màn' : `Ngày ${dayNum}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }

    let html = '';
    for (const [dayLabel, list] of groups.entries()) {
      const nodesHtml = list.map((item) => {
        const kindCls = TIMELINE_KIND_CLASS[item.kind] || 'kind-rules';
        const hasJump = Boolean(item.msgId);
        return `
          <div class="timeline-node ${kindCls}" ${hasJump ? `data-timeline-msg="${escapeHtml(item.msgId)}" role="button" tabindex="0"` : ''}>
            <div class="timeline-node-title">${escapeHtml(item.title || item.kind || 'Sự kiện')}</div>
            ${item.detail ? `<div class="timeline-node-detail">${escapeHtml(item.detail)}</div>` : ''}
            ${hasJump ? '<span class="timeline-jump-tag">↗ Xem đoạn chat</span>' : ''}
          </div>
        `;
      }).join('');

      html += `
        <div class="timeline-day-group">
          <div class="timeline-day-header">${escapeHtml(dayLabel)}</div>
          ${nodesHtml}
        </div>
      `;
    }
    els.timelineBoard.innerHTML = html;
  }

  if (els.btnCaseTimeline) {
    els.btnCaseTimeline.addEventListener('click', () => {
      renderTimelineModal();
      els.timelineModal.classList.remove('hidden');
    });
  }

  if (els.timelineBoard) {
    els.timelineBoard.addEventListener('click', (e) => {
      const node = e.target.closest && e.target.closest('[data-timeline-msg]');
      if (!node) return;
      const msgId = node.getAttribute('data-timeline-msg');
      if (msgId) jumpToPublicMessage(msgId);
    });
  }

  // --- #6 HALL OF FAME & MULTI-SEASON ANALYTICS ---
  async function renderHallOfFameModal() {
    if (!els.hofContent || typeof window.api.getHallOfFame !== 'function') return;
    els.hofContent.innerHTML = '<div class="muted small" style="text-align:center; padding:20px;">Đang tải thống kê...</div>';
    try {
      const hof = (await window.api.getHallOfFame()) || {};
      const totalGames = Number(hof.totalGames) || 0;
      const villagerWins = Number(hof.villagerWins) || 0;
      const wolfWins = Number(hof.wolfWins) || 0;
      const avgTokens = Number(hof.avgTokens) || 0;
      const villagerPct = totalGames > 0 ? Math.round((villagerWins / totalGames) * 100) : 50;
      const wolfPct = totalGames > 0 ? (100 - villagerPct) : 50;

      const statsArr = Object.values(hof.playerStats || {}).sort((a, b) => {
        if ((b.wins || 0) !== (a.wins || 0)) return (b.wins || 0) - (a.wins || 0);
        if ((b.survivals || 0) !== (a.survivals || 0)) return (b.survivals || 0) - (a.survivals || 0);
        return (b.games || 0) - (a.games || 0);
      });

      const tableHtml = statsArr.length > 0
        ? `
          <table class="hof-table">
            <thead>
              <tr>
                <th>Nhân vật</th>
                <th>Số ván</th>
                <th>Thắng</th>
                <th>Tỉ lệ</th>
                <th>Sống sót</th>
                <th>Sói (W/G)</th>
                <th>Thiên tài (W/G)</th>
              </tr>
            </thead>
            <tbody>
              ${statsArr.slice(0, 15).map((s) => {
                const winRate = s.games > 0 ? Math.round((s.wins / s.games) * 100) : 0;
                return `
                  <tr>
                    <td><strong>${escapeHtml(s.name)}</strong></td>
                    <td>${s.games || 0}</td>
                    <td>${s.wins || 0}</td>
                    <td>${winRate}%</td>
                    <td>${s.survivals || 0}</td>
                    <td>${s.wolfWins || 0}/${s.wolfGames || 0}</td>
                    <td>${s.geniusWins || 0}/${s.geniusGames || 0}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        `
        : '<div class="muted small" style="margin:12px 0;">Chưa có dữ liệu nhân vật nào. Hãy hoàn thành ít nhất 1 ván đấu!</div>';

      const recent = Array.isArray(hof.recentMatches) ? hof.recentMatches : [];
      const recentHtml = recent.length > 0
        ? `
          <div class="hof-recent-list">
            ${recent.map((m) => {
              const isWolf = m.winner === 'WOLF';
              const endedStr = m.endedAt ? new Date(m.endedAt).toLocaleString('vi-VN') : '';
              const survStr = Array.isArray(m.survivorNames) && m.survivorNames.length > 0
                ? m.survivorNames.join(', ')
                : 'Không ai sống sót';
              return `
                <div class="hof-recent-item">
                  <div>
                    <strong style="color:${isWolf ? '#fca5a5' : '#6ee7b7'}">${isWolf ? '🐺 Ma Sói thắng' : '🏆 Phe Dân thắng'}</strong>
                    <span class="muted small"> · ${m.days || 1} ngày · Sói: ${escapeHtml(m.wolfName || '?')} · ${(m.totalTokens || 0).toLocaleString('en-US')} tok</span>
                  </div>
                  <div class="muted small">${escapeHtml(m.winReason || '')}</div>
                  <div class="muted small">Sống sót: ${escapeHtml(survStr)}${endedStr ? ` · ${escapeHtml(endedStr)}` : ''}</div>
                </div>
              `;
            }).join('')}
          </div>
        `
        : '<div class="muted small">Chưa có ván đấu nào được ghi nhận.</div>';

      els.hofContent.innerHTML = `
        <div class="hof-kpi-grid">
          <div class="hof-kpi-card">
            <div class="hof-kpi-value">${totalGames}</div>
            <div class="hof-kpi-label">Tổng số ván</div>
          </div>
          <div class="hof-kpi-card">
            <div class="hof-kpi-value" style="color:#6ee7b7">${villagerWins}</div>
            <div class="hof-kpi-label">Phe Dân thắng</div>
          </div>
          <div class="hof-kpi-card">
            <div class="hof-kpi-value" style="color:#fca5a5">${wolfWins}</div>
            <div class="hof-kpi-label">Ma Sói thắng</div>
          </div>
          <div class="hof-kpi-card">
            <div class="hof-kpi-value">${avgTokens.toLocaleString('en-US')}</div>
            <div class="hof-kpi-label">Token TB / ván</div>
          </div>
        </div>

        <div style="margin:14px 0;">
          <div class="muted small" style="display:flex; justify-content:space-between; margin-bottom:5px;">
            <span>🏆 Phe Dân: ${villagerPct}%</span>
            <span>🐺 Ma Sói: ${wolfPct}%</span>
          </div>
          <div class="hof-win-bar">
            <div class="hof-win-villager" style="width:${villagerPct}%"></div>
            <div class="hof-win-wolf" style="width:${wolfPct}%"></div>
          </div>
        </div>

        <h3 style="margin:14px 0 8px; font-size:13.5px;">🏅 Bảng xếp hạng Nhân vật</h3>
        ${tableHtml}

        <h3 style="margin:16px 0 8px; font-size:13.5px;">📜 Lịch sử các ván gần nhất</h3>
        ${recentHtml}
      `;
    } catch (err) {
      els.hofContent.innerHTML = `<div class="muted small">Không thể tải thống kê: ${escapeHtml(err.message)}</div>`;
    }
  }

  if (els.btnHallOfFame) {
    els.btnHallOfFame.addEventListener('click', () => {
      els.hallOfFameModal.classList.remove('hidden');
      renderHallOfFameModal();
    });
  }

  if (els.btnClearHof) {
    els.btnClearHof.addEventListener('click', async () => {
      if (typeof window.api.clearHallOfFame === 'function') {
        await window.api.clearHallOfFame();
        await renderHallOfFameModal();
        showToast('Đã xóa lịch sử Bảng vàng!', true);
      }
    });
  }

  // Trust Graph events
  els.btnTrustGraph.addEventListener('click', () => {
    renderTrustGraph();
    els.trustModal.classList.remove('hidden');
  });
  els.trustModal.addEventListener('click', (e) => {
    const f = e.target.getAttribute('data-trust-filter');
    if (f) {
      trustFilter = f;
      els.trustModal.querySelectorAll('[data-trust-filter]').forEach((b) => b.classList.toggle('active', b === e.target));
      renderTrustGraph();
      return;
    }
    const node = e.target.closest && e.target.closest('[data-trust-node]');
    if (node) {
      const id = node.getAttribute('data-trust-node');
      trustFocusedPlayerId = trustFocusedPlayerId === id ? null : id;
      renderTrustGraph();
    }
  });
  els.btnTrustClearFocus.addEventListener('click', () => {
    trustFocusedPlayerId = null;
    renderTrustGraph();
  });

  // Whisper modal listeners (manual button removed from #dayControls in v4.0)
  els.btnWhisperRandomPair.addEventListener('click', () => {
    const alive = state.players.filter((p) => p.alive);
    if (alive.length < 2) return;
    const interesting = alive.filter((p) => p.role === 'WEREWOLF' || p.cognitiveProfile !== 'NORMAL');
    const first = interesting.length > 0
      ? interesting[Math.floor(Math.random() * interesting.length)]
      : alive[Math.floor(Math.random() * alive.length)];
    const others = alive.filter((p) => p.id !== first.id);
    const second = others[Math.floor(Math.random() * others.length)];
    els.whisperFromSelect.value = first.id;
    els.whisperToSelect.value = second.id;
  });
  els.btnConfirmWhisper.addEventListener('click', async () => {
    const fromId = els.whisperFromSelect.value;
    const toId = els.whisperToSelect.value;
    if (fromId === toId) {
      showToast('Hãy chọn 2 người chơi khác nhau để thì thầm.');
      return;
    }
    const gmHint = els.whisperHintInput.value.trim() || null;
    els.whisperModal.classList.add('hidden');
    const res = await window.api.runWhisper({ fromId, toId, gmHint });
    if (!res.ok && res.message) showToast(res.message);
  });

  // Debrief & Interview events
  els.btnOpenDebrief.addEventListener('click', () => {
    els.debriefPlayerSelect.innerHTML = '';
    renderDebriefModal();
    els.debriefModal.classList.remove('hidden');
  });
  els.btnRunInterview.addEventListener('click', async () => {
    const playerId = els.debriefPlayerSelect.value;
    const gmQuestion = els.debriefQuestionInput.value.trim() || null;
    if (!playerId) return;
    els.btnRunInterview.disabled = true;
    const res = await window.api.runInterview({ playerId, gmQuestion });
    els.btnRunInterview.disabled = false;
    if (res.ok) {
      els.debriefQuestionInput.value = '';
      state = res.snapshot;
      renderDebriefModal();
    } else if (res.message) {
      showToast(res.message);
    }
  });
  els.btnDebriefExportMd.addEventListener('click', async () => {
    const res = await window.api.exportMarkdown();
    if (res.ok) showToast('Đã xuất biên bản ván đấu (.md)!', true);
  });

  // Save / Load / Export
  els.btnSaveGame.addEventListener('click', async () => {
    const res = await window.api.saveGameFile();
    if (res.ok) showToast('Đã lưu ván đấu!', true);
  });

  els.btnLoadGame.addEventListener('click', async () => {
    const res = await window.api.loadGameFile();
    if (res.ok) {
      state = res.state;
      prevPhase = state.phase;
      prevDayNumber = state.dayNumber;
      prevTimeSlot = state.timeSlot || 'PRE_GAME';
      hidePhaseOverlay();
      seenMsgIds.clear();
      (state.publicMessages || []).forEach((m) => seenMsgIds.add(m.id));
      resetRoomReadCounts();
      lobbyDraft = state.players.map((p) => ({ ...p }));
      if (isMapFirstLayout) {
        activeChatView = 'MAP';
        closeAllDrawers();
        if (state.phase === 'NIGHT') setDrawerOpen('chat', true);
      }
      renderAll();
      if (window.MainMenu) window.MainMenu.close();
      showToast('Đã tải lại ván đấu thành công!', true);
    } else if (!res.canceled && res.message) {
      showToast(res.message);
    }
  });

  els.btnExportMd.addEventListener('click', async () => {
    const res = await window.api.exportMarkdown();
    if (res.ok) showToast('Đã xuất biên bản ván đấu (.md)!', true);
  });

  // Center Night Tabs
  els.centerNightTabs.addEventListener('click', (e) => {
    const view = e.target.getAttribute('data-night-view');
    if (!view) return;
    activeNightCenterTab = view;
    if (view === 'GUARD' || view === 'SEER' || view === 'WEREWOLF' || view === 'WITCH') {
      els.centerGmDmRoleSelect.value = view;
    }
    syncCenterNightView();
    renderMiniStage();
    renderDmFeeds();
  });

  els.centerGmDmForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const roleId = els.centerGmDmRoleSelect.value;
    const text = els.centerGmDmInput.value.trim();
    if (!text) return;
    els.centerGmDmInput.value = '';
    const res = await window.api.runNightRole(roleId, text);
    if (!res.ok && res.message) showToast(res.message);
  });

  // Lobby edits
  els.lobbyPlayersBody.addEventListener('input', (e) => {
    const nameIdx = e.target.getAttribute('data-lobby-name');
    if (nameIdx !== null) { lobbyDraft[Number(nameIdx)].name = e.target.value; return; }
    const occIdx = e.target.getAttribute('data-lobby-occ');
    if (occIdx !== null) { lobbyDraft[Number(occIdx)].occupation = e.target.value; return; }
    const bsIdx = e.target.getAttribute('data-lobby-backstory');
    if (bsIdx !== null) { lobbyDraft[Number(bsIdx)].backstory = e.target.value; return; }
    const perIdx = e.target.getAttribute('data-lobby-personality');
    if (perIdx !== null) { lobbyDraft[Number(perIdx)].personality = e.target.value; return; }
    const secIdx = e.target.getAttribute('data-lobby-secret');
    if (secIdx !== null) { lobbyDraft[Number(secIdx)].personalSecret = e.target.value; }
  });

  els.lobbyPlayersBody.addEventListener('change', async (e) => {
    const roleIdx = e.target.getAttribute('data-lobby-role');
    if (roleIdx !== null) {
      lobbyDraft[Number(roleIdx)].role = e.target.value;
      renderLobby();
      return;
    }
    const cogIdx = e.target.getAttribute('data-lobby-cog');
    if (cogIdx !== null) {
      const idx = Number(cogIdx);
      const profileId = e.target.value;
      lobbyDraft[idx].cognitiveProfile = profileId;

      if (SPECIAL_PERSONA_IDS.has(profileId)) {
        let identity = null;
        if (typeof window.api.getPersonaIdentity === 'function') {
          try {
            identity = await window.api.getPersonaIdentity(profileId);
          } catch (_err) {
            identity = null;
          }
        }
        if (!identity && meta && meta.personas && meta.personas[profileId]) {
          identity = meta.personas[profileId];
        }
        if (identity) {
          if (identity.name) lobbyDraft[idx].name = identity.name;
          if (identity.occupation) lobbyDraft[idx].occupation = identity.occupation;
          if (identity.backstory) lobbyDraft[idx].backstory = identity.backstory;
          if (identity.personality) lobbyDraft[idx].personality = identity.personality;
          if (identity.speechStyle) lobbyDraft[idx].speechStyle = identity.speechStyle;
          showToast(`✨ Đã tự động điền nhân vật ${identity.name || profileId}!`, true);
        }
      }
      renderLobby();
    }
  });

  if (els.lobbyPlayerCount) {
    els.lobbyPlayerCount.addEventListener('change', async () => {
      const count = Number(els.lobbyPlayerCount.value) || 10;
      state = await window.api.randomizeLobby(count);
      lobbyDraft = state.players.map((p) => ({ ...p }));
      renderAll();
    });
  }

  els.btnLoadSurvivors.addEventListener('click', async () => {
    state = await window.api.startNextSeason(savedSurvivors);
    lobbyDraft = state.players.map((p) => ({ ...p }));
    renderAll();
    showToast(`Đã đưa ${savedSurvivors.length} Cựu binh mùa trước vào Lobby!`, true);
  });

  els.btnStartNextSeason.addEventListener('click', async () => {
    expandedThoughtIds.clear();
    chatFilterPlayerId = 'ALL';
    state = await window.api.startNextSeason();
    savedSurvivors = await window.api.getSavedSurvivors();
    lobbyDraft = state.players.map((p) => ({ ...p }));
    renderAll();
    showToast('Đã tạo Mùa tiếp theo với các Người Sống Sót từ ván vừa rồi!', true);
  });

  els.btnRandomizeLobby.addEventListener('click', async () => {
    const count = (els.lobbyPlayerCount && Number(els.lobbyPlayerCount.value)) || lobbyDraft.length || 10;
    state = await window.api.randomizeLobby(count);
    lobbyDraft = state.players.map((p) => ({ ...p }));
    renderAll();
  });

  els.btnStartGame.addEventListener('click', async () => {
    const wolves = lobbyDraft.filter((p) => p.role === 'WEREWOLF').length;
    if (wolves === 0) {
      showToast('Cần ít nhất 1 Ma Sói trong ván đấu!');
      return;
    }
    if (config.provider !== 'demo') {
      const hasKey = config.provider === 'gemini'
        ? Boolean((config.geminiApiKey || '').trim())
        : Boolean((config.openrouterApiKey || '').trim());
      if (!hasKey) {
        showToast('Bạn chưa nhập API Key! Hãy mở Cài đặt nhập Key hoặc chuyển sang Chế độ Demo Offline.');
        openSettingsModal();
        return;
      }
    }
    expandedThoughtIds.clear();
    seenMsgIds.clear();
    if (els.autoSaveBanner) els.autoSaveBanner.classList.add('hidden');
    state = await window.api.startGame(lobbyDraft);
    resetRoomReadCounts();
    renderAll();
  });

  async function backToLobby() {
    expandedThoughtIds.clear();
    seenMsgIds.clear();
    chatFilterPlayerId = 'ALL';
    activeChatView = isMapFirstLayout ? 'MAP' : 'CHAT';
    activeRoomId = 'HALL';
    if (isMapFirstLayout) closeAllDrawers();
    const count = (els.lobbyPlayerCount && Number(els.lobbyPlayerCount.value)) || 10;
    state = await window.api.randomizeLobby(count);
    resetRoomReadCounts();
    lobbyDraft = state.players.map((p) => ({ ...p }));
    renderAll();
    refreshAutoSaveBanner();
  }
  els.btnBackToLobby.addEventListener('click', backToLobby);
  els.btnEndedLobby.addEventListener('click', backToLobby);

  // Player list actions (dossier / stamp / filter / GM note / speak / toggle alive)
  els.playersList.addEventListener('click', async (e) => {
    const dossierEl = e.target.closest && e.target.closest('[data-dossier-id]');
    if (dossierEl) {
      const dossierId = dossierEl.getAttribute('data-dossier-id');
      if (dossierId) openDossierModal(dossierId);
      return;
    }
    const stampEl = e.target.closest && e.target.closest('[data-stamp-id]');
    if (stampEl) {
      const stampId = stampEl.getAttribute('data-stamp-id');
      const p = state.players.find((x) => x.id === stampId);
      if (!p) return;
      const curIdx = STAMP_CYCLE.indexOf(p.gmStamp || '');
      const nextStamp = STAMP_CYCLE[(curIdx + 1) % STAMP_CYCLE.length];
      if (typeof window.api.setGmStamp === 'function') {
        state = await window.api.setGmStamp(stampId, nextStamp);
        renderAll();
      }
      return;
    }
    const filterEl = e.target.closest && e.target.closest('[data-filter-player]');
    const filterId = filterEl && filterEl.getAttribute('data-filter-player');
    if (filterId) {
      chatFilterPlayerId = chatFilterPlayerId === filterId ? 'ALL' : filterId;
      if (isMapFirstLayout && chatFilterPlayerId !== 'ALL') {
        setDrawerOpen('chat', true);
      }
      renderPlayersList();
      renderMiniStage();
      renderPublicChat();
      return;
    }
    const noteEl = e.target.closest && e.target.closest('[data-note-id]');
    const noteId = noteEl && noteEl.getAttribute('data-note-id');
    if (noteId) {
      const p = state.players.find((x) => x.id === noteId);
      if (!p) return;
      editingGmNotePlayerId = noteId;
      els.gmNoteModalTitle.textContent = `📝 Ghi chú Quản trò — ${p.name}`;
      els.gmNoteInput.value = p.gmNote || '';
      els.gmNoteModal.classList.remove('hidden');
      els.gmNoteInput.focus();
      return;
    }
    const inceptionEl = e.target.closest && e.target.closest('[data-inception-id]');
    const inceptionId = inceptionEl && inceptionEl.getAttribute('data-inception-id');
    if (inceptionId) {
      openInceptionModal(inceptionId);
      return;
    }
    const speakEl = e.target.closest && e.target.closest('[data-speak-id]');
    const speakId = speakEl && speakEl.getAttribute('data-speak-id');
    if (speakId) {
      const res = await window.api.nextTurn(speakId, getActiveRoomFilter(), false);
      if (!res.ok && res.message) showToast(res.message);
      return;
    }
    const toggleEl = e.target.closest && e.target.closest('[data-toggle-alive]');
    const toggleId = toggleEl && toggleEl.getAttribute('data-toggle-alive');
    if (toggleId) {
      state = await window.api.toggleAlive(toggleId, 'Quản trò điều chỉnh');
      renderAll();
    }
  });

  // Chat Filter dropdown & Reply Quote jump-to-message
  els.chatPlayerFilter.addEventListener('change', () => {
    chatFilterPlayerId = els.chatPlayerFilter.value || 'ALL';
    renderPlayersList();
    renderMiniStage();
    renderPublicChat();
  });
  els.btnClearChatFilter.addEventListener('click', () => {
    chatFilterPlayerId = 'ALL';
    renderPlayersList();
    renderMiniStage();
    renderPublicChat();
  });
  els.publicChatFeed.addEventListener('click', (e) => {
    const quote = e.target.closest && e.target.closest('[data-jump-msg]');
    if (!quote) return;
    const msgId = quote.getAttribute('data-jump-msg');
    if (!msgId) return;
    if (chatFilterPlayerId !== 'ALL') {
      chatFilterPlayerId = 'ALL';
      renderPlayersList();
      renderPublicChat();
    }
    const targetEl = els.publicChatFeed.querySelector(`[data-msg-id="${CSS.escape(msgId)}"]`);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetEl.classList.remove('msg-flash');
      void targetEl.offsetWidth;
      targetEl.classList.add('msg-flash');
    }
  });

  // GM Sticky Note modal actions
  els.btnSaveGmNote.addEventListener('click', async () => {
    if (!editingGmNotePlayerId) return;
    state = await window.api.setGmNote(editingGmNotePlayerId, els.gmNoteInput.value);
    els.gmNoteModal.classList.add('hidden');
    editingGmNotePlayerId = null;
    renderAll();
  });
  els.btnClearGmNote.addEventListener('click', async () => {
    if (!editingGmNotePlayerId) return;
    state = await window.api.setGmNote(editingGmNotePlayerId, '');
    els.gmNoteModal.classList.add('hidden');
    editingGmNotePlayerId = null;
    renderAll();
  });

  // GM Public chat input
  els.gmPublicForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = els.gmPublicInput.value.trim();
    if (!text) return;
    els.gmPublicInput.value = '';
    state = await window.api.gmPublicMessage(text);
    renderAll();
    els.publicChatFeed.scrollTop = els.publicChatFeed.scrollHeight;
    if (!autoChatStatus.running && (state.phase === 'DAY' || state.phase === 'PRE_GAME')) {
      const res = await window.api.nextTurn(
        null,
        getActiveRoomFilter(),
        state.phase === 'DAY' ? parallelRoomsMode : false
      );
      if (!res.ok && res.message) showToast(res.message);
    }
  });

  // Pre-game controls
  els.btnPreAutoChat.addEventListener('click', async () => {
    const res = await window.api.startAutoChat({ roomIdFilter: null, parallelAllRooms: false });
    if (!res.ok && res.message) showToast(res.message);
  });
  els.btnPrePauseChat.addEventListener('click', async () => {
    await window.api.pauseAutoChat();
  });
  els.btnPreNextTurn.addEventListener('click', async () => {
    const res = await window.api.nextTurn(null, null, false);
    if (!res.ok && res.message) showToast(res.message);
  });
  els.btnOpenAnnounceModal.addEventListener('click', () => {
    els.announceCustomInput.value = '';
    els.announceModal.classList.remove('hidden');
  });
  els.btnConfirmAnnounce.addEventListener('click', async () => {
    const customText = els.announceCustomInput.value.trim() || null;
    els.announceModal.classList.add('hidden');
    state = await window.api.announceRules(customText);
    renderAll();
    showToast('Đã công bố luật Death Game & phát vai trò bí mật! Vòng 1 bắt đầu!', true);
  });

  // Day controls
  if (els.btnAdvanceTimeSlot) {
    els.btnAdvanceTimeSlot.addEventListener('click', async () => {
      const curSlot = state.timeSlot || 'MORNING';
      const idx = TIME_SLOT_ORDER.indexOf(curSlot);
      if (idx === -1 || idx >= TIME_SLOT_ORDER.length - 1) return;
      const nextSlot = TIME_SLOT_ORDER[idx + 1];
      if (typeof window.api.advanceTimeSlot !== 'function') {
        showToast('API advanceTimeSlot chưa sẵn sàng.');
        return;
      }
      els.btnAdvanceTimeSlot.disabled = true;
      try {
        const res = await window.api.advanceTimeSlot(nextSlot);
        if (res && res.state) state = res.state;
        else if (res && res.players) state = res;
        if (nextSlot === 'EVENING') activeRoomId = 'HALL';
        renderAll();
      } catch (err) {
        showToast(err.message || 'Lỗi khi chuyển khung giờ.');
      } finally {
        renderDayControls();
      }
    });
  }
  els.btnAutoChat.addEventListener('click', async () => {
    const res = await window.api.startAutoChat({
      roomIdFilter: getActiveRoomFilter(),
      parallelAllRooms: parallelRoomsMode
    });
    if (!res.ok && res.message) showToast(res.message);
  });
  els.btnPauseChat.addEventListener('click', async () => {
    await window.api.pauseAutoChat();
  });
  els.btnNextTurn.addEventListener('click', async () => {
    const res = await window.api.nextTurn(null, getActiveRoomFilter(), parallelRoomsMode);
    if (!res.ok && res.message) showToast(res.message);
  });
  els.btnRunVote.addEventListener('click', async () => {
    els.btnRunVote.disabled = true;
    const res = await window.api.runVote();
    els.btnRunVote.disabled = false;
    if (res.ok) {
      state = res.state;
      renderAll();
      openVoteModal(res.result);
    } else if (res.message) {
      showToast(res.message);
    }
  });
  els.btnRunDefense.addEventListener('click', async () => {
    const topIds = (state.lastVoteResult && state.lastVoteResult.topSuspectIds) || [];
    if (topIds.length === 0) return;
    els.voteModal.classList.add('hidden');
    const res = await window.api.runDefense(topIds.slice(0, 2));
    if (res.ok) {
      state = res.state;
      renderAll();
      openVoteModal(state.lastVoteResult);
    } else if (res.message) {
      showToast(res.message);
    }
  });
  els.btnConfirmLynch.addEventListener('click', async () => {
    const targetId = els.voteLynchSelect.value || null;
    const withLastWords = Boolean(els.voteLastWordsCheck.checked);
    els.voteModal.classList.add('hidden');
    state = await window.api.executeLynch({ playerId: targetId, withLastWords });
    renderAll();
  });
  els.btnStartNight.addEventListener('click', async () => {
    state = await window.api.startNight();
    renderAll();
  });

  // Night controls
  els.btnCallGuard.addEventListener('click', async () => {
    const res = await window.api.runNightRole('GUARD', null);
    if (!res.ok && res.message) showToast(res.message);
  });
  els.btnCallWolf.addEventListener('click', async () => {
    const res = await window.api.runNightRole('WEREWOLF', null);
    if (!res.ok && res.message) showToast(res.message);
  });
  els.btnCallWitch.addEventListener('click', async () => {
    const res = await window.api.runNightRole('WITCH', null);
    if (!res.ok && res.message) showToast(res.message);
  });
  if (els.btnCallSeer) {
    els.btnCallSeer.addEventListener('click', async () => {
      const res = await window.api.runNightRole('SEER', null);
      if (!res.ok && res.message) showToast(res.message);
    });
  }
  els.btnRunAllNight.addEventListener('click', async () => {
    els.btnRunAllNight.disabled = true;
    const res = await window.api.runAllNightRoles();
    els.btnRunAllNight.disabled = false;
    if (!res.ok && res.message) showToast(res.message);
  });
  els.btnOpenResolveNight.addEventListener('click', openResolveNightModal);
  els.btnConfirmResolveNight.addEventListener('click', async () => {
    const checked = Array.from(els.resolveDeathCheckboxes.querySelectorAll('input[type="checkbox"]:checked'))
      .map((cb) => cb.value);
    const customAnnouncement = els.resolveAnnouncementInput.value.trim() || null;
    els.resolveNightModal.classList.add('hidden');
    state = await window.api.resolveNight({ customDeathIds: checked, customAnnouncement });
    renderAll();
  });

  // Sidebar DM Tabs & input
  els.dmTabs.addEventListener('click', (e) => {
    const role = e.target.getAttribute('data-role');
    if (!role) return;
    activeDmFilter = role;
    els.dmTabs.querySelectorAll('.dm-tab').forEach((t) => t.classList.toggle('active', t === e.target));
    renderDmFeeds();
  });
  els.gmDmForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const roleId = els.gmDmRoleSelect.value;
    const text = els.gmDmInput.value.trim();
    if (!text) return;
    els.gmDmInput.value = '';
    state = await window.api.gmPrivateDm(roleId, text);
    renderAll();
  });

  // Global Keyboard Shortcuts for GM
  document.addEventListener('keydown', async (e) => {
    if (e.key === 'Escape') {
      const overlayOpen = Boolean(els.phaseOverlay && els.phaseOverlay.classList.contains('show'));
      const spotlightOpen = Boolean(els.spotlightOverlay && !els.spotlightOverlay.classList.contains('hidden'));
      const openModals = document.querySelectorAll('.modal-backdrop:not(.hidden)');
      const popoverOpen = Boolean(els.appearancePopover && !els.appearancePopover.classList.contains('hidden'));
      hidePhaseOverlay();
      hideSpotlight();
      openModals.forEach((m) => m.classList.add('hidden'));
      if (els.appearancePopover) {
        els.appearancePopover.classList.add('hidden');
        els.btnAppearance.setAttribute('aria-expanded', 'false');
      }
      if (isMapFirstLayout && !overlayOpen && !spotlightOpen && openModals.length === 0 && !popoverOpen && hasAnyOpenDrawer()) {
        closeAllDrawers();
      }
      return;
    }

    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (state.phase === 'LOBBY') return;

    const anyModalOpen = Boolean(document.querySelector('.modal-backdrop:not(.hidden)'));

    if (e.code === 'Space' && !anyModalOpen && (state.phase === 'DAY' || state.phase === 'PRE_GAME')) {
      e.preventDefault();
      if (autoChatStatus.running) {
        await window.api.pauseAutoChat();
      } else {
        await window.api.startAutoChat({
          roomIdFilter: getActiveRoomFilter(),
          parallelAllRooms: state.phase === 'DAY' ? parallelRoomsMode : false
        });
      }
      return;
    }

    if ((e.key === 'n' || e.key === 'N') && !anyModalOpen && (state.phase === 'DAY' || state.phase === 'PRE_GAME')) {
      e.preventDefault();
      const res = await window.api.nextTurn(
        null,
        getActiveRoomFilter(),
        state.phase === 'DAY' ? parallelRoomsMode : false
      );
      if (!res.ok && res.message) showToast(res.message);
      return;
    }

    if ((e.key === 'g' || e.key === 'G') && !anyModalOpen && (state.phase === 'DAY' || state.phase === 'PRE_GAME')) {
      e.preventDefault();
      if (isMapFirstLayout) {
        setDrawerOpen('chat', true);
      }
      els.gmPublicInput.focus();
      return;
    }

    if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      if (els.trustModal.classList.contains('hidden')) {
        if (!anyModalOpen) {
          renderTrustGraph();
          els.trustModal.classList.remove('hidden');
        }
      } else {
        els.trustModal.classList.add('hidden');
      }
    }
  });

  // Main-process push events
  window.api.onState((newState) => {
    state = newState;
    renderAll();
  });
  window.api.onTyping((info) => {
    typingInfo = info;
    if (info) {
      const rooms = info.roomIds?.map(id => getRoomById(id).name).join(', ');
      const label = rooms ? `Đang xử lý song song · ${rooms}` : info.playerName || 'AI';
      els.typingText.textContent = label.includes('song song') || label.endsWith('...')
        ? label
        : `${label} đang suy nghĩ...`;
      els.typingBar.classList.remove('hidden');
    } else {
      els.typingBar.classList.add('hidden');
    }
    if (state.phase !== 'LOBBY') {
      renderPlayersList();
      renderMiniStage();
      renderFacilityMapView();
      renderRoundTableView();
    }
  });
  window.api.onAutoChatStatus((status) => {
    const changed = autoChatStatus.running !== status.running;
    autoChatStatus = status;
    if (changed) dialogue.reschedule();
    renderCommandDeck();
    els.btnPreAutoChat.classList.toggle('hidden', autoChatStatus.running);
    els.btnPrePauseChat.classList.toggle('hidden', !autoChatStatus.running);
    els.btnAutoChat.classList.toggle('hidden', autoChatStatus.running);
    els.btnPauseChat.classList.toggle('hidden', !autoChatStatus.running);
  });
  window.api.onError(({ message }) => {
    showToast(message || 'Đã xảy ra lỗi khi gọi AI.');
  });

  els.toggleRevealRoles.checked = config.revealRolesToGm !== false;
  els.toggleInnerThoughts.checked = Boolean(config.showInnerThoughts);
  resetRoomReadCounts();
  syncAllDrawers();
  applyAppearance();
  renderAll();
  if (window.MainMenu) {
    window.MainMenu.mount({
      onPlayNew: () => {
        if (state.phase !== 'LOBBY') {
          backToLobby();
        }
      },
      onResumeAutoSave: () => {
        if (els.btnResumeAutoSave) els.btnResumeAutoSave.click();
      },
      onOpenMenu: () => {
        if (state.phase !== 'LOBBY') {
          window.MainMenu.syncResumeState({ activePhase: state.phase, dayNumber: state.dayNumber, autoSaveMeta: null });
        } else {
          refreshAutoSaveBanner();
        }
      }
    });
  }
  refreshAutoSaveBanner();
})();
