'use strict';

const { app, BrowserWindow, ipcMain, dialog, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const { ConfigStore } = require('./configStore');
const { HistoryStore } = require('./historyStore');
const { AIClient } = require('./aiClient');
const { GameEngine } = require('./gameEngine');
const {
  ROLES,
  COGNITIVE_PROFILES,
  FACILITY_ROOMS,
  TIME_SLOTS,
  PROVIDER_PRESETS,
  createDefaultPlayers
} = require('../shared/constants');

let personaLoader = null;
try {
  personaLoader = require('./personaLoader');
} catch (err) {
  console.error('[Main] Failed to load personaLoader:', err.message);
}

let mainWindow = null;
const publicView = require('./publicView');
let audience = null;

function openAudience() {
  if (audience) return audience.show();
  const win = new BrowserWindow({
    width: 1280, height: 720, useContentSize: true, autoHideMenuBar: true,
    backgroundColor: '#090e19',
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      preload: path.join(__dirname, 'audiencePreload.js')
    }
  });
  audience = win;
  win.on('closed', () => { audience = null; });
  win.webContents.on('did-finish-load', () => {
    win.webContents.send('audience:view', publicView(engine.getSnapshot()));
  });
  win.loadFile(path.join(__dirname, '../renderer/audience.html'));
}
let configStore = null;
let historyStore = null;
let aiClient = null;
let engine = null;

// Auto-discussion controller
let autoChatRunning = false;
let readingDialogue = false;
let autoLoopId = 0;
let currentAbortController = null;
let busyGenerating = false;
let interruptedForGm = false;
let activeRoomFilter = null;
let activeParallelRooms = true;

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function getSurvivorsFilePath() {
  return path.join(app.getPath('userData'), 'ai-ma-soi-survivors.json');
}

function saveSurvivorsList(survivors) {
  try {
    if (!Array.isArray(survivors) || survivors.length === 0) return;
    fs.writeFileSync(getSurvivorsFilePath(), JSON.stringify(survivors, null, 2), 'utf8');
  } catch (err) {
    console.error('[Survivors] Failed to save:', err.message);
  }
}

function loadSurvivorsList() {
  try {
    const p = getSurvivorsFilePath();
    if (!fs.existsSync(p)) return [];
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function broadcastState() {
  const snap = engine.getSnapshot();
  if (historyStore) {
    if (snap.phase === 'PRE_GAME' || snap.phase === 'DAY' || snap.phase === 'NIGHT') {
      historyStore.saveAutoSave(engine.serializeState());
    } else if (snap.phase === 'ENDED') {
      historyStore.recordMatch(snap);
      historyStore.clearAutoSave();
    }
  }
  if (snap.phase === 'ENDED') {
    saveSurvivorsList(engine.getSurvivorsForNextSeason());
  }
  sendToRenderer('game:state', snap);
  audience?.webContents.send('audience:view', publicView(snap));
}

function setAutoChat(running) {
  autoChatRunning = running;
  sendToRenderer('game:autoChatStatus', { running: autoChatRunning, busy: busyGenerating });
}

function cancelInFlight() {
  if (currentAbortController) {
    try {
      currentAbortController.abort();
    } catch (_) {}
    currentAbortController = null;
  }
}

function normalizeRoomFilter(roomIdFilter) {
  if (!engine) return null;
  if (engine.phase === 'PRE_GAME' || engine.timeSlot === 'PRE_GAME' || engine.timeSlot === 'EVENING') {
    return null;
  }
  return roomIdFilter || null;
}

async function runAutoChatLoop(initialRoomFilter = undefined) {
  const loopId = ++autoLoopId;
  if (initialRoomFilter !== undefined) {
    activeRoomFilter = initialRoomFilter;
  }
  while (loopId === autoLoopId && autoChatRunning && (engine.phase === 'DAY' || engine.phase === 'PRE_GAME')) {
    if (busyGenerating || readingDialogue) {
      await new Promise((r) => setTimeout(r, 200));
      continue;
    }

    const isParallelExplore =
      engine.phase === 'DAY' &&
      ['MORNING', 'NOON', 'AFTERNOON'].includes(engine.timeSlot) &&
      activeParallelRooms === true;

    if (isParallelExplore) {
      let activeRoomIds = engine.getActiveMultiPlayerRooms();
      if (activeRoomIds.length === 0) {
        const alive = engine.getAlivePlayers();
        activeRoomIds = Object.keys(FACILITY_ROOMS).filter((rid) =>
          alive.some((p) => (FACILITY_ROOMS[p.roomId] ? p.roomId : 'HALL') === rid)
        );
      }
      const assignments = activeRoomIds
        .map((roomId) => ({ roomId, speaker: engine.pickNextSpeaker(null, roomId) }))
        .filter((a) => Boolean(a.speaker));

      if (assignments.length === 0) {
        setAutoChat(false);
        break;
      }

      busyGenerating = true;
      interruptedForGm = false;
      currentAbortController = new AbortController();
      sendToRenderer('game:typing', {
        playerId: null,
        playerIds: assignments.map((a) => a.speaker.id),
        playerName: `⚡ Đang diễn ra song song tại ${assignments.length} phòng...`,
        roomIds: assignments.map((a) => a.roomId)
      });
      sendToRenderer('game:autoChatStatus', { running: autoChatRunning, busy: true });

      try {
        await engine.generateParallelRoomTurns(currentAbortController.signal, assignments);
        broadcastState();
      } catch (err) {
        if (err && err.name === 'AbortError') {
          if (interruptedForGm) {
            interruptedForGm = false;
            continue;
          }
        } else {
          setAutoChat(false);
          sendToRenderer('game:error', { message: err.message || String(err) });
          break;
        }
      } finally {
        busyGenerating = false;
        currentAbortController = null;
        sendToRenderer('game:typing', null);
        sendToRenderer('game:autoChatStatus', { running: autoChatRunning, busy: false });
      }
    } else {
      const effectiveRoomFilter = normalizeRoomFilter(activeRoomFilter);
      const nextSpeaker = engine.pickNextSpeaker(null, effectiveRoomFilter);
      if (!nextSpeaker) {
        setAutoChat(false);
        break;
      }

      busyGenerating = true;
      interruptedForGm = false;
      currentAbortController = new AbortController();
      sendToRenderer('game:typing', { playerId: nextSpeaker.id, playerName: nextSpeaker.name });
      sendToRenderer('game:autoChatStatus', { running: autoChatRunning, busy: true });

      try {
        await engine.generateDayTurn(nextSpeaker.id, currentAbortController.signal, effectiveRoomFilter);
        broadcastState();
      } catch (err) {
        if (err && err.name === 'AbortError') {
          if (interruptedForGm) {
            // Immediately loop again so the next speaker reacts to GM!
            interruptedForGm = false;
            continue;
          }
        } else {
          setAutoChat(false);
          sendToRenderer('game:error', { message: err.message || String(err) });
          break;
        }
      } finally {
        busyGenerating = false;
        currentAbortController = null;
        sendToRenderer('game:typing', null);
        sendToRenderer('game:autoChatStatus', { running: autoChatRunning, busy: false });
      }
    }

    if (!autoChatRunning || (engine.phase !== 'DAY' && engine.phase !== 'PRE_GAME')) break;

    const delay = Math.max(500, Number(configStore.get().turnDelayMs) || 2200);
    await new Promise((r) => setTimeout(r, delay));
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    title: 'AI Ma Sói v6.0.1 — Pixel World',
    backgroundColor: '#0f172a',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.webContents.on('did-start-loading', () => { readingDialogue = false; });
  mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  if (process.env.AIMASOI_SMOKE_TEST === '1') {
    const errors = [];
    mainWindow.webContents.on('console-message', (details) => {
      if (details && details.level === 'error') errors.push(details.message);
    });
    mainWindow.webContents.on('did-finish-load', async () => {
      try {
        await new Promise((r) => setTimeout(r, 500));
        const result = await mainWindow.webContents.executeJavaScript(
          '({ title: document.title, hasApi: typeof window.api === "object", lobbyRows: document.querySelectorAll("#lobbyPlayersBody tr").length, hasTokenPill: Boolean(document.getElementById("tokenPill")) })'
        );
        console.log('SMOKE_RESULT:', JSON.stringify({ ...result, errors }));
        app.exit(errors.length === 0 && result.hasApi && result.lobbyRows === 10 && result.hasTokenPill ? 0 : 1);
      } catch (e) {
        console.error('SMOKE_ERROR:', e);
        app.exit(1);
      }
    });
  }

  mainWindow.on('closed', () => {
    setAutoChat(false);
    cancelInFlight();
    audience?.close();
    mainWindow = null;
  });
}

function registerIpcHandlers() {
  ipcMain.handle('audience:open', event => {
    if (event.sender === mainWindow.webContents) openAudience();
  });
  ipcMain.on('game:readingDialogue', (event, value) => {
    if (event.sender === mainWindow?.webContents) readingDialogue = value === true;
  });
  ipcMain.handle('meta:get', () => {
    let personas = {};
    try {
      if (personaLoader && typeof personaLoader.loadPersonaPacks === 'function') {
        personas = personaLoader.loadPersonaPacks() || {};
      }
    } catch (err) {
      console.error('[Main] Failed to load persona packs:', err.message);
    }
    return {
      roles: ROLES,
      cognitiveProfiles: COGNITIVE_PROFILES,
      rooms: FACILITY_ROOMS || {},
      timeSlots: TIME_SLOTS || {},
      personas,
      providerPresets: PROVIDER_PRESETS
    };
  });

  ipcMain.handle('config:get', () => configStore.get());

  ipcMain.handle('config:save', (_ev, partial) => {
    return configStore.save(partial);
  });

  ipcMain.handle('config:test', async (_ev, overrideConfig) => {
    try {
      return await aiClient.testConnection(overrideConfig);
    } catch (err) {
      return { ok: false, message: err.message || String(err) };
    }
  });

  ipcMain.handle('config:listModels', async (_ev, overrideConfig) => {
    try {
      return await aiClient.listModels(overrideConfig);
    } catch (err) {
      return { ok: false, message: err.message || String(err), models: [] };
    }
  });

  ipcMain.handle('game:getState', () => engine.getSnapshot());

  ipcMain.handle('game:randomizeLobby', (_ev, playerCount = 10) => {
    setAutoChat(false);
    cancelInFlight();
    const count = Math.max(10, Math.min(13, Number(playerCount) || 10));
    return engine.resetToLobby(createDefaultPlayers([], count));
  });

  ipcMain.handle('game:resetToLobby', (_ev, players) => {
    setAutoChat(false);
    cancelInFlight();
    return engine.resetToLobby(players || createDefaultPlayers());
  });

  ipcMain.handle('game:start', (_ev, customPlayers) => {
    setAutoChat(false);
    cancelInFlight();
    const snap = engine.startGame(customPlayers);
    broadcastState();
    return snap;
  });

  ipcMain.handle('game:announceRules', (_ev, customAnnouncement = null) => {
    // Cancel any in-flight PRE_GAME message so players immediately react to the rules!
    if (busyGenerating && autoChatRunning) {
      interruptedForGm = true;
    }
    cancelInFlight();
    const snap = engine.announceRulesAndStartDay1(customAnnouncement);
    broadcastState();
    return snap;
  });

  ipcMain.handle('game:gmPublicMessage', (_ev, text) => {
    // Cancel any stale in-flight generation so the next AI responds directly to the GM!
    if (busyGenerating) {
      if (autoChatRunning) {
        interruptedForGm = true;
      }
      cancelInFlight();
    }
    engine.gmSendPublicMessage(text);
    const snap = engine.getSnapshot();
    broadcastState();
    return snap;
  });

  ipcMain.handle('game:gmPrivateDm', (_ev, { roleId, text }) => {
    engine.gmSendPrivateDm(roleId, text);
    const snap = engine.getSnapshot();
    broadcastState();
    return snap;
  });

  ipcMain.handle('game:startAutoChat', (_ev, opts = null) => {
    if (engine.phase !== 'DAY' && engine.phase !== 'PRE_GAME') {
      return { ok: false, message: 'Chỉ có thể thảo luận tự động trong giai đoạn Mở màn hoặc Ban Ngày.' };
    }
    if (opts && typeof opts === 'object') {
      activeRoomFilter = opts.roomIdFilter ?? opts.roomId ?? null;
      activeParallelRooms = opts.parallelAllRooms !== undefined ? Boolean(opts.parallelAllRooms) : true;
    } else {
      activeRoomFilter = opts || null;
      activeParallelRooms = !(typeof opts === 'string' && opts.trim().length > 0);
    }
    if (!autoChatRunning) {
      setAutoChat(true);
      runAutoChatLoop();
    }
    return { ok: true, running: true, parallelAllRooms: activeParallelRooms, roomIdFilter: activeRoomFilter };
  });

  ipcMain.handle('game:pauseAutoChat', () => {
    setAutoChat(false);
    cancelInFlight();
    return { ok: true, running: false };
  });

  ipcMain.handle('game:nextTurn', async (_ev, specificPlayerId = null, roomIdFilter = null, parallelAllRooms = false) => {
    if (busyGenerating) {
      return { ok: false, message: 'Một AI khác đang suy nghĩ, vui lòng chờ giây lát...' };
    }
    if (engine.phase !== 'DAY' && engine.phase !== 'PRE_GAME') {
      return { ok: false, message: 'Chỉ có thể gọi phát biểu trong giai đoạn Mở màn hoặc Ban Ngày.' };
    }

    let targetPlayerId = specificPlayerId;
    let requestedRoom = roomIdFilter;
    let requestedParallel = Boolean(parallelAllRooms);
    if (specificPlayerId && typeof specificPlayerId === 'object') {
      targetPlayerId = specificPlayerId.specificPlayerId ?? specificPlayerId.playerId ?? null;
      requestedRoom = specificPlayerId.roomIdFilter ?? specificPlayerId.roomId ?? roomIdFilter;
      requestedParallel = Boolean(specificPlayerId.parallelAllRooms);
    }

    const isParallelExplore =
      !targetPlayerId &&
      requestedParallel &&
      engine.phase === 'DAY' &&
      ['MORNING', 'NOON', 'AFTERNOON'].includes(engine.timeSlot);

    if (isParallelExplore) {
      let activeRoomIds = engine.getActiveMultiPlayerRooms();
      if (activeRoomIds.length === 0) {
        const alive = engine.getAlivePlayers();
        activeRoomIds = Object.keys(FACILITY_ROOMS).filter((rid) =>
          alive.some((p) => (FACILITY_ROOMS[p.roomId] ? p.roomId : 'HALL') === rid)
        );
      }
      const assignments = activeRoomIds
        .map((roomId) => ({ roomId, speaker: engine.pickNextSpeaker(null, roomId) }))
        .filter((a) => Boolean(a.speaker));

      if (assignments.length === 0) {
        return { ok: false, message: 'Không còn người chơi nào còn sống.' };
      }

      busyGenerating = true;
      currentAbortController = new AbortController();
      sendToRenderer('game:typing', {
        playerId: null,
        playerIds: assignments.map((a) => a.speaker.id),
        playerName: `⚡ Đang diễn ra song song tại ${assignments.length} phòng...`,
        roomIds: assignments.map((a) => a.roomId)
      });
      sendToRenderer('game:autoChatStatus', { running: autoChatRunning, busy: true });

      try {
        await engine.generateParallelRoomTurns(currentAbortController.signal, assignments);
        broadcastState();
        return { ok: true, state: engine.getSnapshot() };
      } catch (err) {
        if (err && err.name !== 'AbortError') {
          sendToRenderer('game:error', { message: err.message || String(err) });
        }
        return { ok: false, message: err.message || String(err) };
      } finally {
        busyGenerating = false;
        currentAbortController = null;
        sendToRenderer('game:typing', null);
        sendToRenderer('game:autoChatStatus', { running: autoChatRunning, busy: false });
      }
    }

    const effectiveRoomFilter = normalizeRoomFilter(requestedRoom);
    const speaker = engine.pickNextSpeaker(targetPlayerId, effectiveRoomFilter);
    if (!speaker) {
      return {
        ok: false,
        message: effectiveRoomFilter
          ? 'Không còn người chơi nào còn sống trong phòng này.'
          : 'Không còn người chơi nào còn sống.'
      };
    }

    busyGenerating = true;
    currentAbortController = new AbortController();
    sendToRenderer('game:typing', { playerId: speaker.id, playerName: speaker.name });
    sendToRenderer('game:autoChatStatus', { running: autoChatRunning, busy: true });

    try {
      await engine.generateDayTurn(speaker.id, currentAbortController.signal, effectiveRoomFilter);
      broadcastState();
      return { ok: true, state: engine.getSnapshot() };
    } catch (err) {
      if (err && err.name !== 'AbortError') {
        sendToRenderer('game:error', { message: err.message || String(err) });
      }
      return { ok: false, message: err.message || String(err) };
    } finally {
      busyGenerating = false;
      currentAbortController = null;
      sendToRenderer('game:typing', null);
      sendToRenderer('game:autoChatStatus', { running: autoChatRunning, busy: false });
    }
  });

  ipcMain.handle('game:advanceTimeSlot', (_ev, nextSlot = null) => {
    setAutoChat(false);
    cancelInFlight();
    const snap = engine.advanceTimeSlot(nextSlot);
    broadcastState();
    return snap;
  });

  ipcMain.handle('game:injectSubconscious', (_ev, { playerId, text } = {}) => {
    const snap = engine.injectSubconsciousThought(playerId, text);
    broadcastState();
    return snap;
  });

  ipcMain.handle('game:runHunterShot', async () => {
    setAutoChat(false);
    cancelInFlight();
    if (busyGenerating) {
      return { ok: false, message: 'Đang bận xử lý lượt khác...' };
    }
    busyGenerating = true;
    currentAbortController = new AbortController();
    const hunterName = engine.pendingHunterShot?.hunterName || 'Thợ săn';
    sendToRenderer('game:typing', {
      playerId: engine.pendingHunterShot?.hunterId || null,
      playerName: `🔫 ${hunterName} đang ngắm bắn phát súng cuối cùng...`
    });
    try {
      const res = await engine.runHunterShot(currentAbortController.signal);
      broadcastState();
      return { ok: true, ...res, state: engine.getSnapshot() };
    } catch (err) {
      if (err && err.name !== 'AbortError') {
        sendToRenderer('game:error', { message: err.message || String(err) });
      }
      return { ok: false, message: err.message || String(err) };
    } finally {
      busyGenerating = false;
      currentAbortController = null;
      sendToRenderer('game:typing', null);
    }
  });

  ipcMain.handle('game:getPersonaIdentity', (_ev, personaId) => {
    try {
      if (personaLoader && typeof personaLoader.getPersonaIdentityPatch === 'function') {
        return personaLoader.getPersonaIdentityPatch(personaId);
      }
    } catch (err) {
      console.error('[Main] Failed to get persona identity:', err.message);
    }
    return null;
  });

  ipcMain.handle('game:runVote', async () => {
    setAutoChat(false);
    cancelInFlight();
    if (busyGenerating) {
      return { ok: false, message: 'Đang bận xử lý lượt trước, hãy thử lại sau 1 giây.' };
    }
    busyGenerating = true;
    currentAbortController = new AbortController();
    try {
      const result = await engine.runDayVoteRound((progress) => {
        sendToRenderer('game:typing', {
          playerId: null,
          playerName: `Đang thu phiếu song song (${progress.current}/${progress.total}): ${progress.voterName}`
        });
      }, currentAbortController.signal);
      broadcastState();
      return { ok: true, result, state: engine.getSnapshot() };
    } catch (err) {
      sendToRenderer('game:error', { message: err.message || String(err) });
      return { ok: false, message: err.message || String(err) };
    } finally {
      busyGenerating = false;
      currentAbortController = null;
      sendToRenderer('game:typing', null);
    }
  });

  ipcMain.handle('game:runDefense', async (_ev, playerIds) => {
    setAutoChat(false);
    cancelInFlight();
    if (busyGenerating) {
      return { ok: false, message: 'Đang bận xử lý lượt khác...' };
    }
    const ids = Array.isArray(playerIds) ? playerIds : [playerIds].filter(Boolean);
    if (ids.length === 0) return { ok: false, message: 'Không có người chơi nào để biện hộ.' };

    busyGenerating = true;
    currentAbortController = new AbortController();
    try {
      for (const id of ids) {
        const p = engine.getPlayerById(id);
        if (!p || !p.alive) continue;
        sendToRenderer('game:typing', { playerId: p.id, playerName: `${p.name} đang biện hộ sinh tử...` });
        await engine.runDefenseSpeech(p.id, currentAbortController.signal);
        broadcastState();
      }
      return { ok: true, state: engine.getSnapshot() };
    } catch (err) {
      sendToRenderer('game:error', { message: err.message || String(err) });
      return { ok: false, message: err.message || String(err) };
    } finally {
      busyGenerating = false;
      currentAbortController = null;
      sendToRenderer('game:typing', null);
    }
  });

  ipcMain.handle('game:executeLynch', async (_ev, payload) => {
    setAutoChat(false);
    cancelInFlight();
    const playerId = (payload && typeof payload === 'object') ? payload.playerId : payload;
    const withLastWords = (payload && typeof payload === 'object') ? Boolean(payload.withLastWords) : false;

    if (withLastWords && playerId) {
      const p = engine.getPlayerById(playerId);
      if (p && p.alive) {
        busyGenerating = true;
        currentAbortController = new AbortController();
        sendToRenderer('game:typing', { playerId: p.id, playerName: `${p.name} đang nói lời trăng trối...` });
        try {
          const snap = await engine.executeLynch(playerId, { withLastWords: true }, currentAbortController.signal);
          broadcastState();
          return snap;
        } finally {
          busyGenerating = false;
          currentAbortController = null;
          sendToRenderer('game:typing', null);
        }
      }
    }

    const snap = await engine.executeLynch(playerId || null, { withLastWords: false });
    broadcastState();
    return snap;
  });

  ipcMain.handle('game:startNight', () => {
    setAutoChat(false);
    cancelInFlight();
    const snap = engine.startNight();
    broadcastState();
    return snap;
  });

  ipcMain.handle('game:runNightRole', async (_ev, { roleId, gmCustomPrompt = null }) => {
    if (busyGenerating) {
      return { ok: false, message: 'Đang chờ phản hồi của role khác...' };
    }
    busyGenerating = true;
    currentAbortController = new AbortController();
    const roleName = ROLES[roleId]?.name || roleId;
    sendToRenderer('game:typing', { playerId: null, playerName: `${roleName} đang suy nghĩ (DM Đêm)` });
    try {
      const res = await engine.runNightRoleAction(roleId, gmCustomPrompt, currentAbortController.signal);
      broadcastState();
      return { ok: true, ...res };
    } catch (err) {
      sendToRenderer('game:error', { message: err.message || String(err) });
      return { ok: false, message: err.message || String(err) };
    } finally {
      busyGenerating = false;
      currentAbortController = null;
      sendToRenderer('game:typing', null);
    }
  });

  ipcMain.handle('game:runAllNightRoles', async () => {
    if (busyGenerating) {
      return { ok: false, message: 'Đang bận xử lý hành động đêm...' };
    }
    busyGenerating = true;
    currentAbortController = new AbortController();
    const order = ['GUARD', 'SEER', 'WEREWOLF', 'WITCH'];
    try {
      for (const roleId of order) {
        const doneFlag = roleId === 'GUARD'
          ? engine.currentNight.guardDone
          : roleId === 'SEER'
            ? engine.currentNight.seerDone
            : roleId === 'WEREWOLF'
              ? engine.currentNight.wolfDone
              : engine.currentNight.witchDone;
        if (doneFlag) continue;

        const roleName = ROLES[roleId]?.name || roleId;
        sendToRenderer('game:typing', { playerId: null, playerName: `${roleName} đang nhắn riêng cho Quản trò...` });
        await engine.runNightRoleAction(roleId, null, currentAbortController.signal);
        broadcastState();
      }
      return { ok: true, state: engine.getSnapshot() };
    } catch (err) {
      sendToRenderer('game:error', { message: err.message || String(err) });
      return { ok: false, message: err.message || String(err) };
    } finally {
      busyGenerating = false;
      currentAbortController = null;
      sendToRenderer('game:typing', null);
    }
  });

  ipcMain.handle('game:resolveNight', (_ev, { customDeathIds = null, customAnnouncement = null } = {}) => {
    setAutoChat(false);
    const snap = engine.resolveNightAndStartDay(customDeathIds, customAnnouncement);
    broadcastState();
    return snap;
  });

  ipcMain.handle('game:toggleAlive', (_ev, { playerId, reason }) => {
    const snap = engine.togglePlayerAlive(playerId, reason);
    broadcastState();
    return snap;
  });

  ipcMain.handle('game:setGmNote', (_ev, { playerId, note }) => {
    const snap = engine.setPlayerGmNote(playerId, note);
    broadcastState();
    return snap;
  });

  ipcMain.handle('game:setGmStamp', (_ev, { playerId, stamp }) => {
    const snap = engine.setPlayerGmStamp(playerId, stamp);
    broadcastState();
    return snap;
  });

  ipcMain.handle('game:runDuel', async (_ev, { playerAId, playerBId, topic = null } = {}) => {
    setAutoChat(false);
    cancelInFlight();
    if (busyGenerating) {
      return { ok: false, message: 'Đang bận xử lý lượt khác...' };
    }
    busyGenerating = true;
    currentAbortController = new AbortController();
    const pA = engine.getPlayerById(playerAId);
    const pB = engine.getPlayerById(playerBId);
    sendToRenderer('game:typing', {
      playerId: playerAId,
      playerName: `⚔️ Đối chất 1v1: ${pA?.name || 'A'} vs ${pB?.name || 'B'}...`
    });
    try {
      await engine.runCrossExamination(
        playerAId,
        playerBId,
        topic,
        () => broadcastState(),
        currentAbortController.signal
      );
      broadcastState();
      return { ok: true, state: engine.getSnapshot() };
    } catch (err) {
      if (err && err.name !== 'AbortError') {
        sendToRenderer('game:error', { message: err.message || String(err) });
      }
      return { ok: false, message: err.message || String(err) };
    } finally {
      busyGenerating = false;
      currentAbortController = null;
      sendToRenderer('game:typing', null);
    }
  });

  ipcMain.handle('game:getSavedSurvivors', () => {
    return loadSurvivorsList();
  });

  ipcMain.handle('game:startNextSeason', (_ev, customSurvivors = null) => {
    setAutoChat(false);
    cancelInFlight();
    const survivors = (Array.isArray(customSurvivors) && customSurvivors.length > 0)
      ? customSurvivors
      : (engine.phase === 'ENDED' ? engine.getSurvivorsForNextSeason() : loadSurvivorsList());
    if (survivors.length > 0) {
      saveSurvivorsList(survivors);
    }
    const nextCast = createDefaultPlayers(survivors);
    const snap = engine.resetToLobby(nextCast);
    broadcastState();
    return snap;
  });

  ipcMain.handle('game:runWhisper', async (_ev, { fromId, toId, gmHint = null }) => {
    setAutoChat(false);
    cancelInFlight();
    if (busyGenerating) {
      return { ok: false, message: 'Đang bận xử lý lượt khác...' };
    }
    busyGenerating = true;
    currentAbortController = new AbortController();
    const pFrom = engine.getPlayerById(fromId);
    const pTo = engine.getPlayerById(toId);
    sendToRenderer('game:typing', {
      playerId: fromId,
      playerName: `🤫 ${pFrom?.name || 'AI'} đang thì thầm riêng với ${pTo?.name || 'AI'}...`
    });
    try {
      const res = await engine.runSecretWhisper(fromId, toId, gmHint, currentAbortController.signal);
      broadcastState();
      return { ok: true, ...res };
    } catch (err) {
      sendToRenderer('game:error', { message: err.message || String(err) });
      return { ok: false, message: err.message || String(err) };
    } finally {
      busyGenerating = false;
      currentAbortController = null;
      sendToRenderer('game:typing', null);
    }
  });

  ipcMain.handle('game:runInterview', async (_ev, { playerId, gmQuestion = null }) => {
    if (busyGenerating) {
      return { ok: false, message: 'Đang bận xử lý lượt phỏng vấn khác...' };
    }
    busyGenerating = true;
    currentAbortController = new AbortController();
    const p = engine.getPlayerById(playerId);
    sendToRenderer('game:typing', {
      playerId,
      playerName: `🎙️ Đang phỏng vấn ${p?.name || 'AI'} sau ván đấu...`
    });
    try {
      const res = await engine.runPostGameInterview(playerId, gmQuestion, currentAbortController.signal);
      broadcastState();
      return { ok: true, ...res };
    } catch (err) {
      sendToRenderer('game:error', { message: err.message || String(err) });
      return { ok: false, message: err.message || String(err) };
    } finally {
      busyGenerating = false;
      currentAbortController = null;
      sendToRenderer('game:typing', null);
    }
  });

  ipcMain.handle('game:saveFile', async () => {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Lưu ván AI Ma Sói (.json)',
      defaultPath: `ai-ma-soi-save-ngay-${engine.dayNumber}.json`,
      filters: [{ name: 'AI Ma Sói Save', extensions: ['json'] }]
    });
    if (canceled || !filePath) return { ok: false, canceled: true };
    fs.writeFileSync(filePath, JSON.stringify(engine.serializeState(), null, 2), 'utf8');
    return { ok: true, filePath };
  });

  ipcMain.handle('game:loadFile', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Tải lại ván AI Ma Sói (.json)',
      filters: [{ name: 'AI Ma Sói Save', extensions: ['json'] }],
      properties: ['openFile']
    });
    if (canceled || !filePaths || filePaths.length === 0) return { ok: false, canceled: true };
    try {
      setAutoChat(false);
      cancelInFlight();
      const raw = fs.readFileSync(filePaths[0], 'utf8');
      const parsed = JSON.parse(raw);
      const snap = engine.loadState(parsed);
      broadcastState();
      return { ok: true, state: snap, filePath: filePaths[0] };
    } catch (err) {
      return { ok: false, message: `Không thể đọc file lưu: ${err.message}` };
    }
  });

  ipcMain.handle('game:exportMarkdown', async () => {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Xuất biên bản ván đấu (.md)',
      defaultPath: `bien-ban-ai-ma-soi-ngay-${engine.dayNumber}.md`,
      filters: [{ name: 'Markdown Document', extensions: ['md'] }]
    });
    if (canceled || !filePath) return { ok: false, canceled: true };
    fs.writeFileSync(filePath, engine.exportMarkdown(), 'utf8');
    return { ok: true, filePath };
  });

  ipcMain.handle('game:getAutoSaveMeta', () => {
    return historyStore ? historyStore.getAutoSaveMeta() : null;
  });

  ipcMain.handle('game:resumeAutoSave', () => {
    try {
      const saved = historyStore ? historyStore.loadAutoSave() : null;
      if (!saved) {
        return { ok: false, message: 'Không tìm thấy bản lưu tự động hợp lệ.' };
      }
      setAutoChat(false);
      cancelInFlight();
      const state = engine.loadState(saved);
      broadcastState();
      return { ok: true, state };
    } catch (err) {
      return { ok: false, message: `Không thể khôi phục bản lưu tự động: ${err.message}` };
    }
  });

  ipcMain.handle('game:clearAutoSave', () => {
    if (historyStore) historyStore.clearAutoSave();
    return { ok: true };
  });

  ipcMain.handle('game:getHallOfFame', () => {
    return historyStore ? historyStore.getHallOfFame() : null;
  });

  ipcMain.handle('game:clearHallOfFame', () => {
    return historyStore ? historyStore.clearHallOfFame() : null;
  });
}

app.whenReady().then(() => {
  const userDataDir = app.getPath('userData');
  configStore = new ConfigStore(userDataDir, safeStorage);
  historyStore = new HistoryStore(userDataDir);
  aiClient = new AIClient(() => configStore.get());
  engine = new GameEngine(aiClient);

  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
