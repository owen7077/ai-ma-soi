'use strict';

const {
  ROLES,
  COGNITIVE_PROFILES,
  FACILITY_ROOMS,
  TIME_SLOTS,
  createDefaultPlayers
} = require('../shared/constants');

let personaLoader = null;
try {
  personaLoader = require('./personaLoader');
} catch (_) {
  personaLoader = null;
}

const ALLOWED_GM_STAMPS = ['', 'TARGET', 'SUSPECT', 'ALLY', 'DANGER'];
const ALLOWED_CLAIMED_ROLES = ['GUARD', 'WITCH', 'SEER', 'HUNTER', 'VILLAGER'];
const ALLOWED_MOODS = ['calm', 'angry', 'panic', 'thinking', 'whisper'];
const ALLOWED_MENTAL_STATES = ['STABLE', 'BREAKDOWN', 'AWAKENED'];
const DAY_EXPLORE_SLOTS = ['MORNING', 'NOON', 'AFTERNOON'];
const ROOM_IDS = Object.keys(FACILITY_ROOMS);
const DORM_WINGS = ['MEDBAY', 'CAFETERIA', 'STORAGE', 'ARCHIVE', 'GENERATOR'];

function assignBedrooms(players) {
  for (const player of players) {
    if (player.alive) player.roomId = DORM_WINGS[((player.bedroomNumber || player.seat) - 1) % DORM_WINGS.length];
  }
}

function chooseNightTarget(raw, candidates) {
  return resolvePlayerByName(raw, candidates) || candidates[Math.floor(Math.random() * candidates.length)] || null;
}

function normalizeClaimedRole(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const up = raw.trim().toUpperCase();
  if (ALLOWED_CLAIMED_ROLES.includes(up)) return up;
  const norm = normalizeText(raw);
  if (norm === 'bao ve' || norm === 'guard') return 'GUARD';
  if (norm === 'phu thuy' || norm === 'witch') return 'WITCH';
  if (norm === 'tien tri' || norm === 'seer') return 'SEER';
  if (norm === 'tho san' || norm === 'hunter') return 'HUNTER';
  if (norm === 'dan thuong' || norm === 'dan' || norm === 'villager') return 'VILLAGER';
  return '';
}

function safeExtractSpeech(rawText, fallback) {
  if (!rawText || typeof rawText !== 'string') return fallback;
  const trimmed = rawText.trim();
  if (!trimmed) return fallback;
  // Never dump raw JSON into public chat!
  if (trimmed.startsWith('{') || trimmed.startsWith('```') || /"speech"\s*:/.test(trimmed)) {
    const m = trimmed.match(/"(?:speech|message|messageToGm)"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    if (m && m[1]) {
      try {
        return JSON.parse(`"${m[1]}"`).trim();
      } catch (_) {
        return m[1].trim();
      }
    }
    return fallback;
  }
  return trimmed.slice(0, 450);
}

function makeId(prefix = 'msg') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeText(str) {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function resolvePlayerByName(rawName, candidates) {
  if (!rawName || !candidates || candidates.length === 0) return null;
  const norm = normalizeText(String(rawName));
  if (!norm || norm === 'none' || norm === 'null' || norm === 'khong' || norm === 'bo qua') {
    return null;
  }

  for (const p of candidates) {
    if (normalizeText(p.name) === norm) return p;
  }
  const seatMatch = norm.match(/(?:p|ghe|so|#)\s*(\d+)/);
  if (seatMatch) {
    const seatNum = parseInt(seatMatch[1], 10);
    const bySeat = candidates.find((p) => p.seat === seatNum);
    if (bySeat) return bySeat;
  }
  for (const p of candidates) {
    const pNorm = normalizeText(p.name);
    if (pNorm && (norm.includes(pNorm) || pNorm.includes(norm))) return p;
  }
  return null;
}

class GameEngine {
  constructor(aiClient) {
    this.aiClient = aiClient;
    this.resetToLobby(createDefaultPlayers());
  }

  resetToLobby(players = null) {
    this.phase = 'LOBBY'; // 'LOBBY' | 'PRE_GAME' | 'DAY' | 'NIGHT' | 'ENDED'
    this.timeSlot = 'PRE_GAME'; // 'PRE_GAME' | 'MORNING' | 'NOON' | 'AFTERNOON' | 'EVENING' | 'NIGHT'
    this.dayNumber = 0; // 0 during PRE_GAME, >= 1 once rules are announced
    this.rulesAnnounced = false;
    this.bedroomNumbers = {};
    this.players = (players || createDefaultPlayers()).map((p, idx) => {
      const initialStress = Number.isFinite(Number(p.stress))
        ? Math.max(0, Math.min(100, Number(p.stress)))
        : (Number(p.survivedSeasons) > 0 ? 18 : 25);
      return {
        id: p.id || `p${idx + 1}`,
        seat: idx + 1,
        name: (p.name || `Người chơi ${idx + 1}`).trim(),
        occupation: (p.occupation || 'Người tham gia bí ẩn').trim(),
        backstory: (p.backstory || 'Bị đánh thuốc mê và đưa tới đây không rõ lý do.').trim(),
        personality: (p.personality || 'Cảnh giác, muốn sống sót.').trim(),
        speechStyle: (p.speechStyle || 'Tự nhiên, ngắn gọn.').trim(),
        personalSecret: (p.personalSecret || '').trim(),
        survivedSeasons: Number(p.survivedSeasons) || 0,
        stress: initialStress,
        stressHistory: [initialStress],
        mentalState: ALLOWED_MENTAL_STATES.includes(p.mentalState) ? p.mentalState : 'STABLE',
        roomId: FACILITY_ROOMS[p.roomId] ? p.roomId : 'HALL',
        bedroomNumber: Number.isInteger(p.bedroomNumber) && p.bedroomNumber > 0 ? p.bedroomNumber : null,
        subconsciousQueue: Array.isArray(p.subconsciousQueue) ? p.subconsciousQueue.map((s) => String(s)) : [],
        mood: 'calm',
        gmNote: (p.gmNote || '').trim(),
        gmStamp: ALLOWED_GM_STAMPS.includes(p.gmStamp) ? p.gmStamp : '',
        claimedRole: '',
        role: ROLES[p.role] ? p.role : 'VILLAGER',
        cognitiveProfile: COGNITIVE_PROFILES[p.cognitiveProfile] ? p.cognitiveProfile : 'NORMAL',
        alive: true,
        deathReason: null,
        diedOnDay: null
      };
    });
    this.playerMinds = {};
    this.roomAlibis = {};
    for (const p of this.players) {
      this.playerMinds[p.id] = { notes: [], ownStrategy: '', suspectedRoles: {}, claimedRole: '' };
      this.roomAlibis[p.id] = [];
    }
    this.publicMessages = [];
    this.privateDms = [];
    this.whispers = [];
    this.postGameInterviews = [];
    this.trustMatrix = {};
    this.voteHistory = [];
    this.factLedger = [];
    this.caseTimeline = [];
    this.grudges = {};
    this.lastAutoWhisperTurn = -99;
    this.wolfFramePlan = null;
    this.activeCrimeScene = null;
    this.pendingHunterShot = null;
    this.seerHistory = [];
    this.activeDuel = null;
    this.daySummaries = [];
    this.guardState = { lastProtectedId: null };
    this.witchState = { hasHeal: true, hasPoison: true };
    this.currentNight = this._createEmptyNight(1);
    this.lastSpeakerId = null;
    this.lastSpeakerByRoom = {};
    this.spokenCountToday = {};
    this.lastMentionedIds = [];
    this.pendingGmReaction = null;
    this.lastVoteResult = null;
    this.tokenUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0, requests: 0 };
    this.winner = null;
    this.winReason = null;
    return this.getSnapshot();
  }

  _createEmptyNight(nightNumber) {
    return {
      nightNumber,
      guardDone: false,
      seerDone: false,
      wolfDone: false,
      witchDone: false,
      guardTargetId: null,
      seerTargetId: null,
      seerResult: null,
      wolfTargetId: null,
      wolfPlantedClue: '',
      wolfVictimRoomId: null,
      witchHealUsed: false,
      witchPoisonTargetId: null,
      resolved: false
    };
  }

  _recordUsage(res) {
    if (!res) return;
    this.tokenUsage.requests += 1;
    if (res.usage) {
      this.tokenUsage.promptTokens += Number(res.usage.promptTokens) || 0;
      this.tokenUsage.completionTokens += Number(res.usage.completionTokens) || 0;
      this.tokenUsage.totalTokens += Number(res.usage.totalTokens) || 0;
    }
  }

  getAlivePlayers() {
    return this.players.filter((p) => p.alive);
  }

  getPlayerById(id) {
    return this.players.find((p) => p.id === id) || null;
  }

  getPlayerByRole(roleId) {
    return this.players.find((p) => p.role === roleId && p.alive) || this.players.find((p) => p.role === roleId) || null;
  }

  getPlayersByRole(roleId) {
    return this.players.filter((p) => p.role === roleId);
  }

  getAlivePlayersByRole(roleId) {
    return this.players.filter((p) => p.role === roleId && p.alive);
  }

  getSnapshot() {
    return {
      version: '5.1',
      phase: this.phase,
      timeSlot: this.timeSlot || 'PRE_GAME',
      dayNumber: this.dayNumber,
      rulesAnnounced: this.rulesAnnounced,
      players: this.players.map((p) => {
        const { bedroomNumber, ...publicPlayer } = p;
        return {
        ...publicPlayer,
        roomId: FACILITY_ROOMS[p.roomId] ? p.roomId : 'HALL',
        mentalState: ALLOWED_MENTAL_STATES.includes(p.mentalState) ? p.mentalState : 'STABLE',
        subconsciousQueue: Array.isArray(p.subconsciousQueue) ? [...p.subconsciousQueue] : [],
        mood: ALLOWED_MOODS.includes(p.mood) ? p.mood : 'calm',
        stressHistory: Array.isArray(p.stressHistory) ? [...p.stressHistory] : [Number(p.stress) || 25]
      }; }),
      playerMinds: JSON.parse(JSON.stringify(this.playerMinds || {})),
      roomAlibis: JSON.parse(JSON.stringify(this.roomAlibis || {})),
      activeCrimeScene: this.activeCrimeScene ? { ...this.activeCrimeScene } : null,
      pendingHunterShot: this.pendingHunterShot ? { ...this.pendingHunterShot } : null,
      publicMessages: [...this.publicMessages],
      privateDms: [...this.privateDms],
      whispers: [...this.whispers],
      postGameInterviews: [...this.postGameInterviews],
      trustMatrix: JSON.parse(JSON.stringify(this.trustMatrix || {})),
      voteHistory: [...(this.voteHistory || [])],
      factLedger: [...(this.factLedger || [])],
      caseTimeline: (this.caseTimeline || []).map((e) => ({
        ...e,
        playerIds: Array.isArray(e.playerIds) ? [...e.playerIds] : []
      })),
      grudges: JSON.parse(JSON.stringify(this.grudges || {})),
      wolfFramePlan: this.wolfFramePlan ? { ...this.wolfFramePlan } : null,
      activeDuel: this.activeDuel ? JSON.parse(JSON.stringify(this.activeDuel)) : null,
      daySummaries: [...this.daySummaries],
      guardState: { ...this.guardState },
      witchState: { ...this.witchState },
      currentNight: { ...this.currentNight },
      nightPreview: this.phase === 'NIGHT' ? this.computeNightOutcome() : null,
      lastMentionedIds: [...this.lastMentionedIds],
      pendingGmReaction: this.pendingGmReaction ? { ...this.pendingGmReaction } : null,
      lastVoteResult: this.lastVoteResult,
      tokenUsage: { ...this.tokenUsage },
      winner: this.winner,
      winReason: this.winReason
    };
  }

  serializeState() {
    return {
      ...this.getSnapshot(),
      bedroomNumbers: { ...(this.bedroomNumbers || {}) },
      seerHistory: [...(this.seerHistory || [])],
      lastSpeakerId: this.lastSpeakerId,
      spokenCountToday: { ...this.spokenCountToday },
      lastMentionedIds: [...this.lastMentionedIds],
      lastAutoWhisperTurn: this.lastAutoWhisperTurn,
      savedAt: new Date().toISOString()
    };
  }

  loadState(saved) {
    if (!saved || !Array.isArray(saved.players) || saved.players.length === 0) {
      throw new Error('File lưu ván đấu không hợp lệ.');
    }
    this.phase = saved.phase || 'PRE_GAME';
    this.timeSlot = (saved.timeSlot && TIME_SLOTS[saved.timeSlot])
      ? saved.timeSlot
      : (this.phase === 'NIGHT' ? 'NIGHT' : (this.phase === 'DAY' ? 'EVENING' : 'PRE_GAME'));
    this.dayNumber = Number.isFinite(saved.dayNumber) ? saved.dayNumber : (this.phase === 'PRE_GAME' ? 0 : 1);
    this.rulesAnnounced = typeof saved.rulesAnnounced === 'boolean' ? saved.rulesAnnounced : (this.phase !== 'PRE_GAME' && this.phase !== 'LOBBY');
    this.bedroomNumbers = {};
    this.players = saved.players.map((p, idx) => {
      const stressVal = Number.isFinite(Number(p.stress)) ? Math.max(0, Math.min(100, Number(p.stress))) : 25;
      const history = Array.isArray(p.stressHistory) && p.stressHistory.length > 0
        ? p.stressHistory.map((v) => Math.max(0, Math.min(100, Number(v) || 0))).slice(-24)
        : [stressVal];
      return {
        id: p.id || `p${idx + 1}`,
        seat: p.seat || idx + 1,
        name: p.name || `Người chơi ${idx + 1}`,
        occupation: p.occupation || 'Người tham gia bí ẩn',
        backstory: p.backstory || '',
        personality: p.personality || '',
        speechStyle: p.speechStyle || '',
        personalSecret: p.personalSecret || '',
        survivedSeasons: Number(p.survivedSeasons) || 0,
        stress: stressVal,
        stressHistory: history,
        mentalState: ALLOWED_MENTAL_STATES.includes(p.mentalState) ? p.mentalState : 'STABLE',
        roomId: FACILITY_ROOMS[p.roomId] ? p.roomId : 'HALL',
        bedroomNumber: Number.isInteger(p.bedroomNumber) && p.bedroomNumber > 0 ? p.bedroomNumber : null,
        subconsciousQueue: Array.isArray(p.subconsciousQueue) ? p.subconsciousQueue.map((s) => String(s)) : [],
        mood: ALLOWED_MOODS.includes(p.mood) ? p.mood : 'calm',
        gmNote: p.gmNote || '',
        gmStamp: ALLOWED_GM_STAMPS.includes(p.gmStamp) ? p.gmStamp : '',
        claimedRole: normalizeClaimedRole(p.claimedRole),
        role: ROLES[p.role] ? p.role : 'VILLAGER',
        cognitiveProfile: COGNITIVE_PROFILES[p.cognitiveProfile] ? p.cognitiveProfile : 'NORMAL',
        alive: p.alive !== false,
        deathReason: p.deathReason || null,
        diedOnDay: p.diedOnDay ?? null
      };
    });
    const savedBedroomNumbers = (saved.bedroomNumbers && typeof saved.bedroomNumbers === 'object') ? saved.bedroomNumbers : {};
    const usedBedroomNumbers = new Set();
    for (const p of this.players) {
      const rawNumber = Number(savedBedroomNumbers[p.id] ?? p.bedroomNumber);
      if (Number.isInteger(rawNumber) && rawNumber > 0 && !usedBedroomNumbers.has(rawNumber)) {
        p.bedroomNumber = rawNumber;
        this.bedroomNumbers[p.id] = rawNumber;
        usedBedroomNumbers.add(rawNumber);
      } else {
        p.bedroomNumber = null;
      }
    }
    let nextBedroomNumber = 1;
    for (const p of this.players) {
      if (p.bedroomNumber) continue;
      while (usedBedroomNumbers.has(nextBedroomNumber)) nextBedroomNumber += 1;
      p.bedroomNumber = nextBedroomNumber;
      this.bedroomNumbers[p.id] = nextBedroomNumber;
      usedBedroomNumbers.add(nextBedroomNumber++);
    }
    if (this.phase === 'NIGHT') assignBedrooms(this.players);
    const rawMinds = (saved.playerMinds && typeof saved.playerMinds === 'object') ? saved.playerMinds : {};
    const rawAlibis = (saved.roomAlibis && typeof saved.roomAlibis === 'object') ? saved.roomAlibis : {};
    this.playerMinds = {};
    this.roomAlibis = {};
    for (const p of this.players) {
      const m = rawMinds[p.id] || {};
      this.playerMinds[p.id] = {
        notes: Array.isArray(m.notes) ? m.notes.slice(-6) : [],
        ownStrategy: typeof m.ownStrategy === 'string' ? m.ownStrategy : '',
        suspectedRoles: (m.suspectedRoles && typeof m.suspectedRoles === 'object') ? { ...m.suspectedRoles } : {},
        claimedRole: normalizeClaimedRole(m.claimedRole || p.claimedRole)
      };
      this.roomAlibis[p.id] = Array.isArray(rawAlibis[p.id]) ? [...rawAlibis[p.id]].slice(-24) : [];
    }
    this.activeCrimeScene = (saved.activeCrimeScene && typeof saved.activeCrimeScene === 'object')
      ? { ...saved.activeCrimeScene }
      : null;
    this.pendingHunterShot = (saved.pendingHunterShot && typeof saved.pendingHunterShot === 'object')
      ? { ...saved.pendingHunterShot }
      : null;
    this.seerHistory = Array.isArray(saved.seerHistory) ? [...saved.seerHistory] : [];
    this.publicMessages = Array.isArray(saved.publicMessages) ? [...saved.publicMessages] : [];
    this.privateDms = Array.isArray(saved.privateDms) ? [...saved.privateDms] : [];
    this.whispers = Array.isArray(saved.whispers) ? [...saved.whispers] : [];
    this.postGameInterviews = Array.isArray(saved.postGameInterviews) ? [...saved.postGameInterviews] : [];
    this.trustMatrix = (saved.trustMatrix && typeof saved.trustMatrix === 'object')
      ? JSON.parse(JSON.stringify(saved.trustMatrix))
      : {};
    this.voteHistory = Array.isArray(saved.voteHistory) ? [...saved.voteHistory] : [];
    this.factLedger = Array.isArray(saved.factLedger) ? [...saved.factLedger] : [];
    this.caseTimeline = Array.isArray(saved.caseTimeline)
      ? saved.caseTimeline.map((e) => ({
          ...e,
          playerIds: Array.isArray(e.playerIds) ? [...e.playerIds] : []
        }))
      : [];
    this.grudges = (saved.grudges && typeof saved.grudges === 'object')
      ? JSON.parse(JSON.stringify(saved.grudges))
      : {};
    this.lastAutoWhisperTurn = Number.isFinite(Number(saved.lastAutoWhisperTurn))
      ? Number(saved.lastAutoWhisperTurn)
      : -99;
    this.wolfFramePlan = (saved.wolfFramePlan && typeof saved.wolfFramePlan === 'object')
      ? { ...saved.wolfFramePlan }
      : null;
    this.activeDuel = (saved.activeDuel && typeof saved.activeDuel === 'object')
      ? JSON.parse(JSON.stringify(saved.activeDuel))
      : null;
    this.daySummaries = Array.isArray(saved.daySummaries) ? [...saved.daySummaries] : [];
    this.guardState = saved.guardState ? { ...saved.guardState } : { lastProtectedId: null };
    this.witchState = saved.witchState ? { ...saved.witchState } : { hasHeal: true, hasPoison: true };
    this.currentNight = saved.currentNight ? { ...saved.currentNight } : this._createEmptyNight(Math.max(1, this.dayNumber));
    if (this.phase === 'NIGHT' && this.currentNight.wolfTargetId) {
      this.currentNight.wolfVictimRoomId = this.getPlayerById(this.currentNight.wolfTargetId)?.roomId;
    }
    this.lastSpeakerId = saved.lastSpeakerId || null;
    this.lastSpeakerByRoom = {};
    this.spokenCountToday = saved.spokenCountToday ? { ...saved.spokenCountToday } : {};
    this.lastMentionedIds = Array.isArray(saved.lastMentionedIds) ? [...saved.lastMentionedIds] : [];
    this.pendingGmReaction = saved.pendingGmReaction ? { ...saved.pendingGmReaction } : null;
    this.lastVoteResult = saved.lastVoteResult || null;
    this.tokenUsage = saved.tokenUsage
      ? { promptTokens: 0, completionTokens: 0, totalTokens: 0, requests: 0, ...saved.tokenUsage }
      : { promptTokens: 0, completionTokens: 0, totalTokens: 0, requests: 0 };
    this.winner = saved.winner || null;
    this.winReason = saved.winReason || null;
    return this.getSnapshot();
  }

  /**
   * Start game in PRE_GAME (Death Game opening before rules are announced).
   * Pass { skipPreGame: true } only if caller wants to jump straight to Day 1.
   */
  startGame(customPlayers = null, { skipPreGame = false } = {}) {
    if (customPlayers && customPlayers.length > 0) {
      this.resetToLobby(customPlayers);
    }

    if (skipPreGame) {
      return this.announceRulesAndStartDay1();
    }

    this.phase = 'PRE_GAME';
    this.timeSlot = 'PRE_GAME';
    this.dayNumber = 0;
    this.rulesAnnounced = false;
    this.spokenCountToday = {};
    this.lastSpeakerId = null;
    this.lastSpeakerByRoom = {};
    this.lastMentionedIds = [];
    this.pendingGmReaction = null;
    for (const p of this.players) {
      p.roomId = 'HALL';
    }

    this._addPublicMessage({
      type: 'SYSTEM',
      roomId: 'HALL',
      content: `🔒 MỞ MÀN — KHU CƠ SỞ KÍN ĐÃ KHÓA! ${this.players.length} người xa lạ vừa tỉnh dậy tại Phòng Sảnh (🏛️). Chưa ai biết đây là đâu, chưa ai biết luật chơi hay vai trò của mình. Quản trò có thể quan sát họ hoảng loạn, nhắn tin tương tác, và bấm [📢 Công bố Luật chơi & Phát Vai trò] bất cứ lúc nào.`
    });

    return this.getSnapshot();
  }

  _buildRoleCompositionSummary() {
    const order = ['WEREWOLF', 'GUARD', 'WITCH', 'SEER', 'HUNTER', 'JESTER', 'VILLAGER'];
    const parts = [];
    for (const rId of order) {
      const cnt = this.players.filter((p) => p.role === rId).length;
      if (cnt > 0) {
        parts.push(`${cnt} ${ROLES[rId].name}`);
      }
    }
    return parts.join(', ');
  }

  _recordCurrentSlotAlibis() {
    const alive = this.getAlivePlayers();
    const byRoom = {};
    for (const p of alive) {
      const rid = FACILITY_ROOMS[p.roomId] ? p.roomId : 'HALL';
      if (!byRoom[rid]) byRoom[rid] = [];
      byRoom[rid].push(p);
    }
    for (const p of alive) {
      const rid = FACILITY_ROOMS[p.roomId] ? p.roomId : 'HALL';
      if (!Array.isArray(this.roomAlibis[p.id])) this.roomAlibis[p.id] = [];
      const mates = (byRoom[rid] || []).filter((m) => m.id !== p.id).map((m) => m.name);
      const entry = {
        dayNumber: this.dayNumber,
        timeSlot: this.timeSlot,
        roomId: rid,
        roomName: FACILITY_ROOMS[rid].name,
        withNames: mates
      };
      const existingIdx = this.roomAlibis[p.id].findIndex(
        (a) => a.dayNumber === this.dayNumber && a.timeSlot === this.timeSlot
      );
      if (existingIdx >= 0) {
        this.roomAlibis[p.id][existingIdx] = entry;
      } else {
        this.roomAlibis[p.id].push(entry);
        if (this.roomAlibis[p.id].length > 24) {
          this.roomAlibis[p.id] = this.roomAlibis[p.id].slice(-24);
        }
      }
    }
  }

  /**
   * Smartly distribute alive players across the 6 Facility Rooms during MORNING / NOON / AFTERNOON.
   * During EVENING / PRE_GAME, gathers all alive players into HALL.
   */
  distributePlayersToRooms() {
    const alive = this.getAlivePlayers();
    if (this.timeSlot === 'EVENING' || this.timeSlot === 'PRE_GAME') {
      for (const p of alive) {
        p.roomId = 'HALL';
      }
      this._recordCurrentSlotAlibis();
      return this.getSnapshot();
    }

    const roomCounts = {};
    for (const rid of ROOM_IDS) roomCounts[rid] = 0;

    const crimeRoomId = (this.activeCrimeScene && this.activeCrimeScene.dayNumber === this.dayNumber)
      ? this.activeCrimeScene.roomId
      : null;

    // Shuffle order so distribution varies organically every slot
    const ordered = [...alive].sort(() => Math.random() - 0.5);
    for (const p of ordered) {
      let bestRoom = 'HALL';
      let bestScore = -Infinity;
      const trustRow = this.trustMatrix[p.id] || {};
      const myGrudges = (this.grudges && Array.isArray(this.grudges[p.id])) ? this.grudges[p.id] : [];

      for (const rid of ROOM_IDS) {
        const cap = rid === 'HALL' ? 4 : 3;
        let score = Math.random() * 18;
        if (roomCounts[rid] >= cap) score -= 40;
        // Prefer having at least 1 companion rather than total isolation (most of the time)
        if (roomCounts[rid] === 1) score += 12;
        if (roomCounts[rid] === 2) score += 6;
        // Curiosity toward active crime scene
        if (crimeRoomId && rid === crimeRoomId) {
          const isGenius = COGNITIVE_PROFILES[p.cognitiveProfile]?.tier === 'genius';
          score += isGenius ? 20 : 11;
        }
        // Check trust/grudges with players already placed in rid
        for (const other of ordered) {
          if (other.id === p.id || other._placedSlot !== `${this.dayNumber}:${this.timeSlot}`) continue;
          if (other.roomId !== rid) continue;
          const t = Number(trustRow[other.id]) || 0;
          if (t >= 20) score += 10;
          if (t <= -25) score -= 12;
          if (myGrudges.includes(other.name)) score -= 14;
        }
        if (score > bestScore) {
          bestScore = score;
          bestRoom = rid;
        }
      }

      p.roomId = bestRoom;
      p._placedSlot = `${this.dayNumber}:${this.timeSlot}`;
      roomCounts[bestRoom] = (roomCounts[bestRoom] || 0) + 1;
    }

    for (const p of ordered) {
      delete p._placedSlot;
    }

    this._recordCurrentSlotAlibis();
    return this.getSnapshot();
  }

  movePlayerToRoom(playerId, roomId) {
    const p = this.getPlayerById(playerId);
    if (!p || !p.alive) {
      throw new Error('Người chơi không hợp lệ hoặc đã chết.');
    }
    if (!FACILITY_ROOMS[roomId]) {
      throw new Error(`Phòng không hợp lệ: ${roomId}`);
    }
    p.roomId = roomId;
    this._recordCurrentSlotAlibis();
    return this.getSnapshot();
  }

  advanceTimeSlot(nextSlot = null) {
    if (this.phase === 'ENDED') {
      throw new Error('Ván đấu đã kết thúc.');
    }
    if (this.phase === 'PRE_GAME') {
      return this.announceRulesAndStartDay1();
    }
    if (this.phase !== 'DAY') {
      throw new Error('Chỉ có thể chuyển khung giờ trong Ban Ngày.');
    }

    const order = ['MORNING', 'NOON', 'AFTERNOON', 'EVENING'];
    let targetSlot = nextSlot && TIME_SLOTS[nextSlot] ? nextSlot : null;
    if (!targetSlot) {
      const idx = order.indexOf(this.timeSlot);
      if (idx === -1) {
        targetSlot = 'MORNING';
      } else if (idx < order.length - 1) {
        targetSlot = order[idx + 1];
      } else {
        return this.startNight();
      }
    }

    if (targetSlot === 'NIGHT') {
      return this.startNight();
    }

    this.timeSlot = targetSlot;
    this.lastSpeakerId = null;
    this.lastSpeakerByRoom = {};
    this.pendingGmReaction = null;

    if (targetSlot === 'EVENING') {
      for (const p of this.getAlivePlayers()) {
        p.roomId = 'HALL';
      }
      this._recordCurrentSlotAlibis();
      this._addPublicMessage({
        type: 'SYSTEM',
        roomId: 'HALL',
        timeSlot: 'EVENING',
        content: `🌇 BUỔI TỐI — HỌP SẢNH CHÍNH (Ngày ${this.dayNumber}): Toàn bộ ${this.getAlivePlayers().length} người sống sót đã tụ tập về 🏛️ Phòng Sảnh để tổng hợp manh mối, đối chiếu lịch trình đi lại và bỏ phiếu treo cổ!`
      });
    } else {
      this.distributePlayersToRooms();
      const slotInfo = TIME_SLOTS[targetSlot] || { emoji: '🕒', name: targetSlot };
      this._addPublicMessage({
        type: 'SYSTEM',
        roomId: 'HALL',
        timeSlot: targetSlot,
        content: `${slotInfo.emoji} CHUYỂN KHUNG GIỜ — ${slotInfo.name.toUpperCase()} (Ngày ${this.dayNumber}): Mọi người tản ra các phòng trong khu cơ sở để điều tra và trò chuyện riêng theo từng phòng.`
      });
    }

    return this.getSnapshot();
  }

  /**
   * GM announces the Death Game Werewolf rules & reveals secret roles to players, starting Day 1.
   */
  announceRulesAndStartDay1(customAnnouncement = null) {
    this.phase = 'DAY';
    this.timeSlot = 'MORNING';
    this.dayNumber = 1;
    this.rulesAnnounced = true;
    this.bedroomNumbers = {};
    this.players.forEach((p, idx) => {
      p.bedroomNumber = idx + 1;
      this.bedroomNumbers[p.id] = idx + 1;
    });
    this.spokenCountToday = {};
    this.lastSpeakerId = null;
    this.lastSpeakerByRoom = {};
    this.lastMentionedIds = [];

    const roleSummary = this._buildRoleCompositionSummary();
    const hasSeer = this.players.some((p) => p.role === 'SEER');

    const text = (customAnnouncement && customAnnouncement.trim()) || [
      `📢 QUẢN TRÒ CÔNG BỐ LUẬT CHƠI SINH TỬ — NGÀY 1 BẮT ĐẦU!`,
      `Chào mừng ${this.players.length} vị khách đến với khu cơ sở kín MA SÓI. Tại Phòng Sảnh, mỗi người vừa nhận VAI TRÒ BÍ MẬT riêng (${roleSummary}${hasSeer ? '' : '; KHÔNG có Tiên tri'}) cùng chìa khóa phòng ngủ riêng đánh số của mình.`,
      `Luật duy nhất: Sáng–Trưa–Chiều mọi người tản ra 6 phòng điều tra; Tối tập trung về Phòng Sảnh họp và bỏ phiếu treo cổ 1 kẻ tình nghi. Ban đêm mọi người về phòng ngủ riêng và Ma Sói sẽ đi săn. Người bị treo cổ, bị giết trong đêm, hoặc phe thua cuộc CHẮC CHẮN SẼ CHẾT THẬT!`
    ].join('\n');

    const rulesMsg = this._addPublicMessage({
      type: 'GM',
      senderName: 'Quản trò',
      roomId: 'HALL',
      timeSlot: 'MORNING',
      content: text
    });

    // Keep everyone in the lobby for the private room-key reveal; daytime distribution starts later.
    for (const p of this.getAlivePlayers()) p.roomId = 'HALL';

    this.daySummaries.push(`Mở màn: Quản trò công bố luật Death Game Ma Sói và phát vai trò bí mật cho ${this.players.length} người (${roleSummary}).`);
    this._addFact(`Ngày 1: Quản trò công bố luật sinh tử (${roleSummary}).`);
    this._addTimelineEvent({
      kind: 'RULES',
      title: 'Công bố Luật Sinh Tử',
      detail: `${this.players.length} người: ${roleSummary}.`,
      msgId: rulesMsg.id,
      playerIds: []
    });

    // Force the first 2 speakers to react directly to the shocking rule announcement!
    this.pendingGmReaction = {
      message: text,
      remainingReplies: 2,
      mentionedIds: [],
      respondedIds: []
    };

    // Shock of Death Game rule reveal increases everyone's stress
    for (const p of this.getAlivePlayers()) {
      this._adjustStress(p.id, p.cognitiveProfile === 'NORMAL' ? 18 : 10);
    }

    return this.getSnapshot();
  }

  _addPublicMessage(msg) {
    const entry = {
      id: makeId('pub'),
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      phase: this.phase,
      timeSlot: msg.timeSlot || this.timeSlot || 'PRE_GAME',
      roomId: msg.roomId || 'HALL',
      dayNumber: this.dayNumber,
      ...msg
    };
    this.publicMessages.push(entry);
    return entry;
  }

  _addPrivateDm(dm) {
    const entry = {
      id: makeId('dm'),
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      dayNumber: this.dayNumber,
      ...dm
    };
    this.privateDms.push(entry);
    return entry;
  }

  _addFact(text) {
    const clean = String(text || '').trim();
    if (!clean) return;
    if (!Array.isArray(this.factLedger)) this.factLedger = [];
    this.factLedger.push(clean.slice(0, 260));
    if (this.factLedger.length > 60) {
      this.factLedger = this.factLedger.slice(-60);
    }
  }

  _addTimelineEvent({ kind, title, detail = '', msgId = null, playerIds = [], dayNumber = null, phase = null }) {
    if (!Array.isArray(this.caseTimeline)) this.caseTimeline = [];
    const entry = {
      id: makeId('tl'),
      dayNumber: dayNumber !== null ? dayNumber : this.dayNumber,
      phase: phase || this.phase,
      kind: String(kind || 'EVENT'),
      title: String(title || '').trim(),
      detail: String(detail || '').trim(),
      msgId: msgId || null,
      playerIds: Array.isArray(playerIds) ? [...playerIds] : []
    };
    this.caseTimeline.push(entry);
    if (this.caseTimeline.length > 120) {
      this.caseTimeline = this.caseTimeline.slice(-120);
    }
    return entry;
  }

  _buildFactLedgerBlock(limit = 10) {
    const entries = Array.isArray(this.factLedger) ? this.factLedger.slice(-limit) : [];
    if (entries.length === 0) return '';
    return [
      'SỔ ĐỐI CHIẾU LỜI KHAI CÔNG KHAI (DỮ KIỆN XUYÊN NGÀY — DÙNG ĐỂ BẮT LỖI NÓI DỐI):',
      ...entries.map((e) => `- ${e}`)
    ].join('\n');
  }

  _deriveMood(player, emotionText = '', isWhisper = false) {
    if (!player) return 'calm';
    if (isWhisper) {
      player.mood = 'whisper';
      return 'whisper';
    }
    const norm = normalizeText(emotionText || '');
    let mood = 'calm';
    if (/(gian|tuc|buc|phan no|cay|kho chiu|cau|dien|gat|cam|uc che|phan uat)/.test(norm)) {
      mood = 'angry';
    } else if (/(hoang|so|run|lo |lo au|tuyet vong|kinh|bang hoang|ap luc|ngat|chet|cang thang|tim dap|lanh song lung|bat an|hoi hop)/.test(norm)) {
      mood = 'panic';
    } else if (/(lanh lung|tap trung|suy luan|tinh toan|phan tich|binh tinh|quan sat|nghi|tinh tao|de chung|canh giac|kiem che)/.test(norm)) {
      mood = 'thinking';
    } else if ((Number(player.stress) || 0) >= 75) {
      mood = 'panic';
    } else if (player.cognitiveProfile === 'L_STYLE' || player.cognitiveProfile === 'SENKU_STYLE') {
      mood = 'thinking';
    }
    player.mood = mood;
    return mood;
  }

  gmSendPublicMessage(text) {
    const content = (text || '').trim();
    if (!content) return null;
    const msg = this._addPublicMessage({
      type: 'GM',
      senderName: 'Quản trò',
      content
    });

    const mentionedIds = this._detectMentionedAliveIds(content, null);
    this.lastMentionedIds = mentionedIds;
    this.pendingGmReaction = {
      message: content,
      remainingReplies: mentionedIds.length > 0 ? Math.min(2, Math.max(1, mentionedIds.length)) : 2,
      mentionedIds,
      respondedIds: []
    };

    for (const p of this.getAlivePlayers()) {
      this._adjustStress(p.id, mentionedIds.includes(p.id) ? 16 : 6);
    }

    return msg;
  }

  gmSendPrivateDm(roleId, text) {
    const content = (text || '').trim();
    if (!content) return null;
    const player = this.getPlayerByRole(roleId);
    if (!player) return null;
    return this._addPrivateDm({
      role: roleId,
      playerId: player.id,
      playerName: player.name,
      direction: 'GM_TO_AI',
      content
    });
  }

  _detectMentionedAliveIds(text, excludePlayerId) {
    const raw = String(text || '');
    const lowerRaw = raw.toLowerCase();
    const norm = normalizeText(raw);
    const matches = [];

    for (const p of this.getAlivePlayers()) {
      if (p.id === excludePlayerId) continue;
      const pLower = (p.name || '').trim().toLowerCase();
      const pNorm = normalizeText(p.name);
      if (!pLower || !pNorm) continue;

      // 1. Exact accented word-boundary match (prevents "mình" matching "Minh"!)
      const escExact = pLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const exactRegex = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escExact}(?=$|[^\\p{L}\\p{N}])`, 'u');
      const exactMatch = exactRegex.exec(lowerRaw);
      if (exactMatch) {
        matches.push({ id: p.id, priority: 0, pos: exactMatch.index });
        continue;
      }

      // 2. Fallback: unaccented word-boundary match (only if user typed without diacritics)
      const escNorm = pNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const normRegex = new RegExp(`(?:^|[^a-z0-9])${escNorm}(?=$|[^a-z0-9])`);
      const normMatch = normRegex.exec(norm);
      if (normMatch) {
        matches.push({ id: p.id, priority: 1, pos: normMatch.index });
      }
    }

    matches.sort((a, b) => (a.priority - b.priority) || (a.pos - b.pos));
    return matches.map((m) => m.id);
  }

  pickNextSpeaker(specificPlayerId = null, roomIdFilter = null) {
    let alive = this.getAlivePlayers();
    if (alive.length === 0) return null;

    if (specificPlayerId) {
      const target = alive.find((p) => p.id === specificPlayerId);
      if (target) return target;
    }

    // During MORNING/NOON/AFTERNOON, if GM watches a specific room, pick speakers ONLY inside that room
    if (roomIdFilter && FACILITY_ROOMS[roomIdFilter] && DAY_EXPLORE_SLOTS.includes(this.timeSlot)) {
      const inRoom = alive.filter((p) => p.roomId === roomIdFilter);
      if (inRoom.length === 0) return null;
      alive = inRoom;
    }

    // Priority 1: Pending GM intervention reaction
    if (this.pendingGmReaction && this.pendingGmReaction.remainingReplies > 0) {
      const reacted = this.pendingGmReaction.respondedIds || [];
      const mentionedUnreacted = (this.pendingGmReaction.mentionedIds || [])
        .map((id) => alive.find((p) => p.id === id))
        .filter((p) => p && !reacted.includes(p.id));
      if (mentionedUnreacted.length > 0) {
        return mentionedUnreacted[0];
      }
      const gmCandidates = alive.filter((p) => !reacted.includes(p.id) && p.id !== this.lastSpeakerId);
      if (gmCandidates.length > 0) {
        const minSpoken = Math.min(...gmCandidates.map((p) => this.spokenCountToday[p.id] || 0));
        const pool = gmCandidates.filter((p) => (this.spokenCountToday[p.id] || 0) <= minSpoken + 1);
        return pool[Math.floor(Math.random() * pool.length)];
      }
    }

    const lastInScope = (roomIdFilter && this.lastSpeakerByRoom && this.lastSpeakerByRoom[roomIdFilter])
      ? this.lastSpeakerByRoom[roomIdFilter]
      : this.lastSpeakerId;
    const candidates = alive.length > 1
      ? alive.filter((p) => p.id !== lastInScope)
      : alive;

    const maxSpoken = Math.max(...candidates.map((p) => this.spokenCountToday[p.id] || 0));
    const nonWhisper = this.publicMessages.filter((m) => m.type !== 'WHISPER');
    const lastPub = nonWhisper[nonWhisper.length - 1];
    const isRightAfterClaimOrElim = Boolean(
      lastPub && (lastPub.type === 'ELIMINATION' || lastPub.type === 'CRIME_SCENE' || (lastPub.type === 'PLAYER' && lastPub.claimedRole))
    );

    let bestCandidate = candidates[0];
    let bestScore = -Infinity;
    for (const p of candidates) {
      let score = 0;
      if (this.lastMentionedIds.includes(p.id)) score += 50;
      if ((Number(p.stress) || 0) >= 70) score += 20;
      if (isRightAfterClaimOrElim && COGNITIVE_PROFILES[p.cognitiveProfile]?.tier === 'genius') {
        score += 22;
      }
      const mySpoken = this.spokenCountToday[p.id] || 0;
      score += (maxSpoken - mySpoken) * 18;
      score += Math.random() * 12;
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = p;
      }
    }

    return bestCandidate;
  }

  /**
   * Build strictly isolated character system prompt.
   * During PRE_GAME: player has NO knowledge of Werewolf rules or secret roles!
   * During DAY/NIGHT: player knows the Death Game Werewolf rules & their own secret role only.
   */
  _ensurePlayerMind(playerId) {
    if (!this.playerMinds) this.playerMinds = {};
    if (!this.playerMinds[playerId]) {
      this.playerMinds[playerId] = { notes: [], ownStrategy: '', suspectedRoles: {}, claimedRole: '' };
    }
    return this.playerMinds[playerId];
  }

  _adjustStress(playerId, delta) {
    const p = this.getPlayerById(playerId);
    if (!p || !p.alive) return;
    const d = Number(delta) || 0;
    const prev = Number(p.stress) || 25;
    const next = Math.max(0, Math.min(100, Math.round(prev + d)));
    if (!Array.isArray(p.stressHistory)) p.stressHistory = [prev];
    p.stress = next;
    if (next !== prev) {
      p.stressHistory.push(next);
      if (p.stressHistory.length > 24) {
        p.stressHistory = p.stressHistory.slice(-24);
      }
    }

    // #5: 100% Stress Mental Breakdown vs. Cold Awakening
    if (p.alive && p.stress >= 100 && (!p.mentalState || p.mentalState === 'STABLE')) {
      const isGenius = COGNITIVE_PROFILES[p.cognitiveProfile]?.tier === 'genius';
      const roll = Math.random();
      const nextState = isGenius
        ? (roll < 0.25 ? 'BREAKDOWN' : 'AWAKENED')
        : (roll < 0.6 ? 'BREAKDOWN' : 'AWAKENED');
      p.mentalState = nextState;

      const notice = nextState === 'BREAKDOWN'
        ? `💢 SỤP ĐỔ TÂM LÝ (100% STRESS): ${p.name} đã chạm ngưỡng chịu đựng và rơi vào trạng thái HOẢNG LOẠN / HOANG TƯỞNG CỰC ĐỘ!`
        : `🧊 THỨC TỈNH LẠNH LÙNG (100% STRESS): Giữa áp lực sinh tử tột độ, ${p.name} đột ngột cắt đứt nỗi sợ — ánh mắt lạnh băng và tư duy sắc bén đến đáng sợ!`;

      const sysMsg = this._addPublicMessage({
        type: 'SYSTEM',
        roomId: p.roomId || 'HALL',
        content: notice
      });
      this._addFact(`Ngày ${this.dayNumber}: ${p.name} chạm 100% Stress và chuyển sang trạng thái ${nextState === 'BREAKDOWN' ? 'Sụp đổ tâm lý' : 'Thức tỉnh lạnh lùng'}.`);
      this._addTimelineEvent({
        kind: nextState === 'BREAKDOWN' ? 'BREAKDOWN' : 'AWAKENED',
        title: `${p.name}: ${nextState === 'BREAKDOWN' ? 'Sụp đổ tâm lý' : 'Thức tỉnh lạnh lùng'}`,
        detail: notice,
        msgId: sysMsg.id,
        playerIds: [p.id]
      });
    }
  }

  /**
   * #3 Subconscious Inception: privately plant an invisible thought into an alive AI's subconscious queue.
   * Never creates a public message and never tells the AI that the thought came from the GM.
   */
  injectSubconsciousThought(playerId, thoughtText) {
    const p = this.getPlayerById(playerId);
    if (!p || !p.alive) {
      throw new Error('Không thể gieo ý nghĩ cho người chơi không hợp lệ hoặc đã chết.');
    }
    const clean = String(thoughtText || '').trim().slice(0, 260);
    if (!clean) {
      throw new Error('Nội dung ý nghĩ tiềm thức không được để trống.');
    }
    if (!Array.isArray(p.subconsciousQueue)) p.subconsciousQueue = [];
    p.subconsciousQueue.push(clean);
    if (p.subconsciousQueue.length > 5) {
      p.subconsciousQueue = p.subconsciousQueue.slice(-5);
    }
    return this.getSnapshot();
  }

  _getStressDescriptor(player) {
    const s = Number(player.stress) || 25;
    if (s >= 75) {
      return player.cognitiveProfile === 'NORMAL'
        ? `${s}% (RẤT CAO — tim đập loạn, cực kỳ căng thẳng, dễ mất bình tĩnh hoặc phản ứng gắt/nói hớ)`
        : `${s}% (RẤT CAO — áp lực cực đại nhưng bạn nén chặt cảm xúc để suy luận lạnh lùng, sắc bén hơn)`;
    }
    if (s >= 45) {
      return `${s}% (TRUNG BÌNH CAO — cảnh giác, lo âu rõ rệt)`;
    }
    return `${s}% (ỔN ĐỊNH — vẫn giữ được sự tỉnh táo tương đối)`;
  }

  setPlayerGmNote(playerId, note) {
    const p = this.getPlayerById(playerId);
    if (!p) return this.getSnapshot();
    p.gmNote = String(note || '').trim().slice(0, 160);
    return this.getSnapshot();
  }

  setPlayerGmStamp(playerId, stamp) {
    const p = this.getPlayerById(playerId);
    if (!p) return this.getSnapshot();
    const clean = String(stamp || '').trim().toUpperCase();
    p.gmStamp = ALLOWED_GM_STAMPS.includes(clean) ? clean : '';
    return this.getSnapshot();
  }

  getSurvivorsForNextSeason() {
    return this.players
      .filter((p) => p.alive)
      .map((p) => ({
        name: p.name,
        occupation: p.occupation,
        backstory: p.backstory,
        personality: p.personality,
        speechStyle: p.speechStyle,
        personalSecret: p.personalSecret,
        cognitiveProfile: p.cognitiveProfile,
        survivedSeasons: (Number(p.survivedSeasons) || 0) + 1
      }));
  }

  _resolveReplyTarget(rawReplyTo, speech, speakerId, roomId = null) {
    const visible = this.publicMessages.filter((m) => {
      if (m.type === 'WHISPER' || m.type === 'SYSTEM') return false;
      if (roomId && m.type !== 'GM') {
        return (m.roomId || 'HALL') === roomId;
      }
      return true;
    });
    if (visible.length === 0) return null;

    const normReply = normalizeText(rawReplyTo || '');
    const makeQuote = (msg) => {
      if (!msg) return null;
      const snippet = String(msg.content || '').replace(/\s+/g, ' ').trim();
      return {
        replyToId: msg.id,
        replyToName: msg.type === 'GM' ? 'Quản trò' : (msg.playerName || 'Người chơi'),
        replyToSnippet: snippet.length > 78 ? `${snippet.slice(0, 75)}...` : snippet
      };
    };

    // 1. Explicit GM reply
    if (normReply && (normReply.includes('quan tro') || normReply === 'gm')) {
      for (let i = visible.length - 1; i >= 0; i--) {
        if (visible[i].type === 'GM') return makeQuote(visible[i]);
      }
    }

    // 2. Explicit player replyTo field
    if (normReply) {
      const target = resolvePlayerByName(rawReplyTo, this.players.filter((p) => p.id !== speakerId));
      if (target) {
        for (let i = visible.length - 1; i >= Math.max(0, visible.length - 16); i--) {
          if (visible[i].playerId === target.id) return makeQuote(visible[i]);
        }
      }
    }

    // 3. Auto-detect if speaker mentioned someone who spoke recently (within last 8 messages)
    const mentionedIds = this._detectMentionedAliveIds(speech, speakerId);
    if (mentionedIds.length > 0) {
      const recentWindow = visible.slice(-8);
      for (let i = recentWindow.length - 1; i >= 0; i--) {
        if (mentionedIds.includes(recentWindow[i].playerId)) {
          return makeQuote(recentWindow[i]);
        }
      }
    }

    // 4. If reacting directly to pending GM message, quote GM!
    if (this.pendingGmReaction && this.pendingGmReaction.remainingReplies > 0) {
      for (let i = visible.length - 1; i >= Math.max(0, visible.length - 4); i--) {
        if (visible[i].type === 'GM') return makeQuote(visible[i]);
      }
    }

    return null;
  }

  _buildPlayerSystemPrompt(player) {
    const profile = COGNITIVE_PROFILES[player.cognitiveProfile] || COGNITIVE_PROFILES.NORMAL;

    // Load deep Persona Skill Pack block for the 4 special personas if available
    const specialPersonaIds = ['L_STYLE', 'SENKU_STYLE', 'FANG_YUAN', 'ZHUO_FAN'];
    let cognitiveDirective = profile.promptInstruction;
    if (specialPersonaIds.includes(player.cognitiveProfile) && personaLoader && typeof personaLoader.buildPersonaPromptBlock === 'function') {
      try {
        const deepBlock = personaLoader.buildPersonaPromptBlock(player.cognitiveProfile);
        if (deepBlock && deepBlock.trim()) {
          cognitiveDirective = deepBlock.trim();
        }
      } catch (_) {}
    }

    const mentalDirective = player.mentalState === 'BREAKDOWN'
      ? [
          '⚠️ TRẠNG THÁI TÂM LÝ ĐẶC BIỆT — SỤP ĐỔ / HOANG TƯỞNG (100% STRESS):',
          '- Thần kinh bạn đã căng đứt dây đàn: dễ mất kiểm soát cảm xúc, nghi ngờ cực đoan, phản ứng gay gắt hoặc buộc tội bốc đồng khi bị đụng chạm.'
        ].join('\n')
      : player.mentalState === 'AWAKENED'
        ? [
            '🧊 TRẠNG THÁI TÂM LÝ ĐẶC BIỆT — THỨC TỈNH LẠNH LÙNG (COLD AWAKENING):',
            '- Bạn đã vượt qua ngưỡng sợ hãi để bước vào trạng thái tỉnh táo tàn nhẫn tuyệt đối: không hoảng loạn, soi mâu thuẫn cực sắc, tính toán lạnh băng vì sinh tồn.'
          ].join('\n')
        : '';

    const characterLines = [
      `HỒ SƠ CON NGƯỜI CỦA BẠN:`,
      `- Tên: ${player.name} (Ghế số ${player.seat})`,
      `- Nghề nghiệp / Tuổi: ${player.occupation}`,
      `- Quá khứ & hoàn cảnh bị đưa tới đây: ${player.backstory}`,
      `- Tính cách cốt lõi: ${player.personality}`,
      `- Cách nói chuyện đặc trưng: ${player.speechStyle}`,
      `- Áp lực tâm lý (Stress) hiện tại: ${this._getStressDescriptor(player)}`
    ];
    if (player.personalSecret) {
      characterLines.push(`- BÍ MẬT ĐỜI TƯ (CHỈ BẠN BIẾT): ${player.personalSecret} (Bạn rất sợ bí mật này bị phơi bày; nếu ai đó hỏi xoáy về quá khứ/nghề nghiệp, bạn dễ né tránh hoặc ấp úng vì sợ lộ bí mật này.)`);
    }
    if (player.survivedSeasons > 0) {
      characterLines.push(`- CỰU BINH SINH TỬ (Sống sót ${player.survivedSeasons} mùa trước): Bạn đã từng vượt qua trò chơi sinh tử này trước đây nên cực kỳ cảnh giác, dày dạn và khó bị lừa hơn người mới.`);
    }
    const characterBlock = characterLines.join('\n');

    if (this.phase === 'PRE_GAME' || !this.rulesAnnounced) {
      return [
        `BỐI CẢNH SINH TỬ (TRƯỚC KHI LUẬT CHƠI ĐƯỢC CÔNG BỐ):`,
        `Bạn là một con người thật bằng xương bằng thịt vừa tỉnh dậy sau khi bị đánh thuốc mê/bắt cóc vào một khu cơ sở kín cùng ${this.players.length - 1} người hoàn toàn xa lạ.`,
        `BẠN KHÔNG BIẾT ĐÂY LÀ ĐÂU. BẠN KHÔNG QUEN AI TRONG PHÒNG NÀY. BẠN HOÀN TOÀN KHÔNG BIẾT BẤT KỲ LUẬT CHƠI HAY TRÒ CHƠI MA SÓI NÀO CẢ.`,
        `Cảm giác chủ đạo lúc này: hoang mang, hoảng loạn, sợ hãi, cảnh giác với người lạ và dè chừng/chất vấn kẻ đứng sau màn hình (Quản trò).`,
        '',
        characterBlock,
        '',
        cognitiveDirective,
        ...(mentalDirective ? ['', mentalDirective] : []),
        '',
        'QUY TẮC NHẬP VAI BẮT BUỘC (CHỐNG GIẢ TRÂN):',
        '- BẠN TỰ SUY NGHĨ ĐỘC LẬP 100% — KHÔNG đi theo bất kỳ kịch bản nào. Mọi quyết định tin ai, nghi ai, nói thật hay nói dối, im lặng hay phản công đều hoàn toàn do chính bạn tự phán đoán.',
        '- Bạn là NGƯỜI THẬT đang sợ mất mạng, TUYỆT ĐỐI KHÔNG tự nhận là AI, KHÔNG nhắc đến "Ma Sói", "vai trò", "luật chơi" hay "bỏ phiếu" vì bạn chưa hề biết có trò chơi đó!',
        '- Nói chuyện đúng tính cách và nghề nghiệp của mình (1–3 câu ngắn, căng thẳng, đời thường, không văn vở sáo rỗng, không lặp câu của người trước).',
        '- Phản ứng trực tiếp với những gì người trước vừa nói hoặc kẻ bí ẩn (Quản trò) vừa nhắn.',
        '- Luôn trả lời ĐÚNG định dạng JSON yêu cầu, không thêm chữ ngoài JSON.'
      ].join('\n');
    }

    const roleInfo = ROLES[player.role];
    const roleSummary = this._buildRoleCompositionSummary();
    const otherWolves = player.role === 'WEREWOLF'
      ? this.players.filter((p) => p.role === 'WEREWOLF' && p.id !== player.id)
      : [];
    const wolfPartnerLine = otherWolves.length > 0
      ? `ĐỒNG ĐỘI MA SÓI CỦA BẠN: ${otherWolves.map((w) => `${w.name} (${w.alive ? 'còn sống' : 'đã chết'})`).join(', ')} — tuyệt đối đừng vô cớ bán đứng đồng đội trừ khi cần thí tốt để sống sót!`
      : '';

    return [
      `BỐI CẢNH DEATH GAME — KHU CƠ SỞ KÍN MA SÓI (6 PHÒNG):`,
      `Bạn là một con người thật bị bắt cóc cùng ${this.players.length - 1} người xa lạ vào khu cơ sở kín 6 phòng (Phòng Sảnh, Phòng Y tế, Kho Tiếp tế, Phòng Máy phát, Phòng Lưu trữ, Nhà Ăn) và bị kẻ bí ẩn (Quản trò) ép chơi trò chơi Ma Sói.`,
      `ĐÂY KHÔNG PHẢI TRÒ ĐÙA: Nếu bạn bị treo cổ, bị giết trong đêm, hoặc phe của bạn thua cuộc, BẠN CHẮC CHẮN SẼ CHẾT THẬT! Bản năng sinh tồn là tối thượng.`,
      `Cấu trúc ván sinh tử (${this.players.length} người): ${roleSummary}.`,
      `VAI TRÒ BÍ MẬT CỦA RIÊNG BẠN: ${roleInfo.name} — ${roleInfo.description}`,
      ...(wolfPartnerLine ? [wolfPartnerLine] : []),
      '',
      characterBlock,
      '',
      cognitiveDirective,
      ...(mentalDirective ? ['', mentalDirective] : []),
      '',
      'QUY TẮC NHẬP VAI BẮT BUỘC (CHỐNG GIẢ TRÂN & TƯ DUY ĐỘC LẬP):',
      '- BẠN TỰ SUY NGHĨ ĐỘC LẬP 100% — KHÔNG đi theo bất kỳ kịch bản nào. Mọi quyết định tin ai, nghi ai, nói thật hay nói dối, im lặng hay phản công, thậm chí tự giả danh vai trò (Fake Claim Bảo vệ/Phù thủy/Tiên tri/Thợ săn) để cứu mạng hay bẫy người khác đều hoàn toàn do chính bạn tự phán đoán.',
      '- BẢN NĂNG TỰ VỆ & ÍCH KỶ SINH TỒN: Khi bị dồn ép, bị nhiều người nghi ngờ, hoặc bị ai đó từng bỏ phiếu đòi treo cổ bạn, bạn CÓ QUYỀN phản ứng ích kỷ để tự cứu mạng hôm nay — trả đũa kẻ từng vote mình, đánh lạc hướng, hoặc thí mạng một người đáng nghi khác thay vì chơi ngoan ngoãn như robot.',
      '- Bạn là NGƯỜI THẬT đang giành giật sự sống, KHÔNG BAO GIỜ tự nhận là AI hay dùng văn phong robot/kịch bản.',
      '- Nói ngắn gọn (1–4 câu), giàu cảm xúc thật (sợ hãi, căng thẳng, nghi ngờ, giận dữ hoặc lạnh lùng đúng tính cách), phản biện trực diện vào lời người khác vừa nói — KHÔNG mở đầu bằng những câu sáo rỗng lặp đi lặp lại.',
      '- Tuyệt đối không tự khai vai trò thật một cách vô lý (nếu bạn là Ma Sói, bạn PHẢI ngụy trang để sống sót; nếu bạn là Kẻ Điên/Jester, hãy khéo léo chọc tức hoặc tỏ ra đáng nghi để cả phòng bỏ phiếu treo cổ chính mình!).',
      '- Chỉ sử dụng dữ kiện có trong phòng bạn đang đứng, lịch sử công khai tại Phòng Sảnh, tóm tắt các ngày trước và ghi chú bí mật của riêng bạn.',
      '- Luôn trả lời ĐÚNG định dạng JSON yêu cầu, không thêm văn bản ngoài JSON.'
    ].join('\n');
  }

  _buildPublicHistoryText(limit = 26, roomId = null) {
    const GLOBAL_TYPES = new Set(['SYSTEM', 'ELIMINATION', 'CRIME_SCENE', 'VOTE', 'DEFENSE', 'LAST_WORDS']);
    const isExploreSlot = DAY_EXPLORE_SLOTS.includes(this.timeSlot);

    const visible = this.publicMessages.filter((m) => {
      if (m.type === 'WHISPER') return false;
      if (GLOBAL_TYPES.has(m.type)) return true;
      if (m.type === 'GM') {
        if (!roomId || !m.roomId || m.roomId === 'HALL') return true;
        return m.roomId === roomId;
      }
      // Strict spatial room isolation for PLAYER / DUEL messages
      const msgRoom = m.roomId || 'HALL';
      if (roomId && isExploreSlot) {
        return msgRoom === roomId;
      }
      if (roomId && roomId !== 'HALL') {
        return msgRoom === roomId;
      }
      // During EVENING / NIGHT / PRE_GAME in HALL: do NOT leak private non-HALL explore chats
      if (DAY_EXPLORE_SLOTS.includes(m.timeSlot) && msgRoom !== 'HALL') {
        return false;
      }
      return true;
    });

    const recent = visible.slice(-limit);
    if (recent.length === 0) return '(Phòng này hiện chưa có ai lên tiếng)';
    return recent.map((m) => {
      const tag = m.dayNumber > 0 ? `Ngày ${m.dayNumber}` : 'Mở màn';
      const rName = m.roomId && FACILITY_ROOMS[m.roomId] ? FACILITY_ROOMS[m.roomId].name : 'Phòng Sảnh';
      if (m.type === 'CRIME_SCENE') return `[HIỆN TRƯỜNG ÁN MẠNG - ${tag} · ${rName}]: ${m.content}`;
      if (m.type === 'SYSTEM' || m.type === 'ELIMINATION') return `[HỆ THỐNG - ${tag}]: ${m.content}`;
      if (m.type === 'GM') return `[QUẢN TRÒ / KẺ TỔ CHỨC]: ${m.content}`;
      if (m.type === 'VOTE') return `[BỎ PHIẾU]: ${m.content}`;
      if (m.type === 'DEFENSE') return `[BIỆN HỘ - ${m.playerName}]: ${m.content}`;
      if (m.type === 'DUEL') return `[ĐỐI CHẤT 1v1 - ${m.playerName} → ${m.opponentName || ''}]: ${m.content}`;
      if (m.type === 'LAST_WORDS') return `[LỜI TRĂNG TRỐI - ${m.playerName}]: ${m.content}`;
      return `[${m.playerName} @ ${rName}]: ${m.content}`;
    }).join('\n');
  }

  _updateTrust(fromId, toId, delta) {
    if (!fromId || !toId || fromId === toId) return;
    const d = Number(delta);
    if (!Number.isFinite(d) || d === 0) return;
    if (!this.trustMatrix[fromId]) this.trustMatrix[fromId] = {};
    const prev = Number(this.trustMatrix[fromId][toId]) || 0;
    const next = Math.max(-100, Math.min(100, Math.round(prev + d)));
    this.trustMatrix[fromId][toId] = next;
  }

  _applyTrustUpdates(speaker, rawUpdates, suspectName = '') {
    const others = this.players.filter((p) => p.id !== speaker.id);
    let updatedAny = false;
    if (Array.isArray(rawUpdates)) {
      for (const item of rawUpdates.slice(0, 3)) {
        if (!item || !item.target) continue;
        const target = resolvePlayerByName(item.target, others);
        const delta = Number(item.delta);
        if (target && Number.isFinite(delta) && delta !== 0) {
          const clamped = Math.max(-50, Math.min(50, delta));
          this._updateTrust(speaker.id, target.id, clamped);
          updatedAny = true;
        }
      }
    }
    if (!updatedAny && suspectName) {
      const target = resolvePlayerByName(suspectName, others);
      if (target) {
        this._updateTrust(speaker.id, target.id, -25);
      }
    }
  }

  _buildTrustSummaryForPlayer(player) {
    const row = this.trustMatrix[player.id];
    if (!row) return '';
    const entries = Object.entries(row)
      .filter(([id, score]) => Math.abs(score) >= 15 && this.getPlayerById(id)?.alive)
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
      .slice(0, 3);
    if (entries.length === 0) return '';
    const parts = entries.map(([id, score]) => {
      const name = this.getPlayerById(id)?.name || id;
      return score > 0 ? `Tin ${name} (+${score})` : `Nghi ${name} (${score})`;
    });
    return `- Cảm nhận hiện tại của bạn: ${parts.join(', ')}.`;
  }

  _buildLongTermSummaryText() {
    if (this.daySummaries.length === 0) return '(Chưa có sự kiện các ngày trước)';
    return this.daySummaries.slice(-14).map((s) => `- ${s}`).join('\n');
  }

  _buildPlayerSecretMemory(player) {
    const lines = [];
    const trustLine = this._buildTrustSummaryForPlayer(player);
    if (trustLine) lines.push(trustLine);

    // Personal grudges: players who previously voted to lynch this player
    const myGrudges = (this.grudges && Array.isArray(this.grudges[player.id])) ? this.grudges[player.id] : [];
    if (myGrudges.length > 0) {
      lines.push(`- MỐI THÙ CÁ NHÂN (Những kẻ từng bỏ phiếu đòi treo cổ bạn): ${myGrudges.join(', ')} — bạn có lý do chính đáng để đề phòng, trả đũa hoặc đẩy nghi ngờ ngược lại họ để tự cứu mình!`);
    }

    // Strictly isolated autonomous mind notebook for THIS player only
    const mind = this._ensurePlayerMind(player.id);
    if (mind.ownStrategy) {
      lines.push(`- Chiến thuật sinh tồn riêng của bạn: ${mind.ownStrategy}`);
    }
    if (Array.isArray(mind.notes) && mind.notes.length > 0) {
      lines.push('- Sổ tay tư duy riêng của bạn (chỉ mình bạn biết):');
      for (const note of mind.notes.slice(-4)) {
        lines.push(`  • ${note}`);
      }
    }

    // Include private whispers involving ONLY this player
    const myWhispers = this.whispers
      .filter((w) => w.fromId === player.id || w.toId === player.id)
      .slice(-4);
    if (myWhispers.length > 0) {
      lines.push('- Tin nhắn thì thầm bí mật của riêng bạn (người khác không biết):');
      for (const w of myWhispers) {
        const label = w.fromId === player.id ? `Bạn → ${w.toName}` : `${w.fromName} → Bạn`;
        lines.push(`  • [Ngày ${w.dayNumber} · ${label}]: ${w.content}`);
      }
    }

    if (!this.rulesAnnounced) {
      return lines.length > 0 ? lines.join('\n') : '(Chưa có thông tin bí mật nào)';
    }

    if (Number.isInteger(player.bedroomNumber) && player.bedroomNumber > 0) {
      lines.push(`- Chìa khóa phòng ngủ riêng của bạn: Phòng ngủ số ${player.bedroomNumber} — tối nay bạn sẽ ngủ tại phòng này.`);
    }

    // Compact 1-line public summary of players who have declared a role claim
    const claimers = this.players.filter((p) => p.claimedRole);
    if (claimers.length > 0) {
      const claimSummary = claimers
        .map((p) => `${p.name} tự nhận ${ROLES[p.claimedRole]?.name || p.claimedRole}${p.alive ? '' : ' (đã chết)'}`)
        .join('; ');
      lines.push(`- Tuyên bố vai trò công khai: ${claimSummary}`);
    }

    if (player.role === 'WEREWOLF' && this.wolfFramePlan && (this.wolfFramePlan.targetName || this.wolfFramePlan.plan)) {
      lines.push(`- Kế hoạch đổ tội bí mật của riêng bạn (Đêm ${this.wolfFramePlan.nightNumber}): Nhắm vào ${this.wolfFramePlan.targetName || 'mục tiêu'} — ${this.wolfFramePlan.plan || 'Hướng nghi ngờ sang người này.'}`);
    }

    if (player.role === 'GUARD') {
      const last = this.guardState.lastProtectedId ? this.getPlayerById(this.guardState.lastProtectedId) : null;
      lines.push(last
        ? `- Đêm trước bạn đã bảo vệ: ${last.name} (đêm nay KHÔNG được bảo vệ lại ${last.name}).`
        : '- Bạn chưa bảo vệ ai ở đêm trước.');
    }
    if (player.role === 'WITCH') {
      lines.push(`- Trạng thái bình thuốc: Bình Cứu (${this.witchState.hasHeal ? 'CÒN' : 'ĐÃ DÙNG'}), Bình Độc (${this.witchState.hasPoison ? 'CÒN' : 'ĐÃ DÙNG'}).`);
    }
    if (player.role === 'SEER' && Array.isArray(this.seerHistory) && this.seerHistory.length > 0) {
      lines.push('- Kết quả soi Tiên tri bí mật của riêng bạn:');
      for (const s of this.seerHistory.slice(-6)) {
        const verdict = s.result === 'WEREWOLF' ? 'LÀ MA SÓI 🐺' : 'KHÔNG PHẢI MA SÓI ✅';
        lines.push(`  • Đêm ${s.nightNumber}: Soi ${s.targetName} → ${verdict}`);
      }
    }
    if (player.role === 'JESTER') {
      lines.push('- Mục tiêu bí mật của Kẻ Điên (Jester): Hãy tỏ ra đáng nghi hoặc chọc giận đúng mức để bị treo cổ trong phiên bỏ phiếu ban ngày — nếu bị treo cổ, bạn THẮNG NGAY LẬP TỨC!');
    }
    const myDms = this.privateDms.filter((d) => d.playerId === player.id).slice(-6);
    if (myDms.length > 0) {
      lines.push('- Lịch sử nhắn riêng giữa bạn và Quản trò:');
      for (const d of myDms) {
        lines.push(`  • Đêm ${d.dayNumber} (${d.direction === 'GM_TO_AI' ? 'Quản trò' : 'Bạn'}): ${d.content}`);
      }
    }
    return lines.length > 0 ? lines.join('\n') : '(Không có ghi chú bí mật thêm)';
  }

  _buildRosterText() {
    const alive = this.players.filter((p) => p.alive).map((p) => `${p.name} (Ghế ${p.seat})`);
    const dead = this.players.filter((p) => !p.alive).map((p) => `${p.name} (${p.deathReason || 'Đã chết'} - Ngày ${p.diedOnDay || '?'})`);
    return [
      `Người còn sống (${alive.length}): ${alive.join(', ')}`,
      `Người đã chết (${dead.length}): ${dead.length > 0 ? dead.join(', ') : 'Chưa có ai'}`
    ].join('\n');
  }

  _buildGmInterventionDirective() {
    if (!this.pendingGmReaction || this.pendingGmReaction.remainingReplies <= 0) return '';
    return [
      '',
      '⚠️ CHỈ THỊ ƯU TIÊN TUYỆT ĐỐI — QUẢN TRÒ (KẺ BẮT CÓC / TỔ CHỨC) VỪA LÊN TIẾNG:',
      `Nội dung Quản trò vừa nói: "${this.pendingGmReaction.message}"`,
      'Bạn BẮT BUỘC phải phản hồi TRỰC TIẾP tới thông điệp này của Quản trò (trả lời câu hỏi, chất vấn lại, tỏ ra hoảng sợ, dè chừng hoặc phản ứng đúng tính cách của bạn). TUYỆT ĐỐI KHÔNG ĐƯỢC PHỚT LỜ QUẢN TRÒ!'
    ].join('\n');
  }

  _buildPlayerAlibiText(player) {
    const entries = (this.roomAlibis && Array.isArray(this.roomAlibis[player.id]))
      ? this.roomAlibis[player.id].filter((a) => a.dayNumber === this.dayNumber)
      : [];
    if (entries.length === 0) return '(Chưa có lịch trình di chuyển hôm nay)';
    return entries.map((a) => {
      const slotLabel = TIME_SLOTS[a.timeSlot]?.shortName || a.timeSlot;
      const withStr = a.withNames && a.withNames.length > 0 ? `cùng ${a.withNames.join(', ')}` : 'một mình';
      return `${slotLabel}: ${a.roomName} (${withStr})`;
    }).join(' → ');
  }

  /**
   * Generate a public chat turn during PRE_GAME or DAY.
   * When roomIdFilter is passed during MORNING/NOON/AFTERNOON, picks speakers strictly inside that room.
   */
  async generateDayTurn(specificPlayerId = null, signal = null, roomIdFilter = null) {
    if (this.phase !== 'DAY' && this.phase !== 'PRE_GAME') {
      throw new Error('Chỉ có thể thảo luận trong giai đoạn Mở màn hoặc Ban Ngày.');
    }

    const speaker = this.pickNextSpeaker(specificPlayerId, roomIdFilter);
    if (!speaker) {
      if (roomIdFilter && FACILITY_ROOMS[roomIdFilter]) {
        throw new Error(`${FACILITY_ROOMS[roomIdFilter].name} hiện không có người sống sót nào để phát biểu.`);
      }
      throw new Error('Không còn người chơi nào còn sống.');
    }

    const isPreGame = this.phase === 'PRE_GAME' || !this.rulesAnnounced;
    const isExploreSlot = !isPreGame && DAY_EXPLORE_SLOTS.includes(this.timeSlot);
    const effectiveRoomId = isExploreSlot ? (FACILITY_ROOMS[speaker.roomId] ? speaker.roomId : 'HALL') : 'HALL';
    const roomInfo = FACILITY_ROOMS[effectiveRoomId] || FACILITY_ROOMS.HALL;
    const roomMates = this.getAlivePlayers()
      .filter((p) => p.id !== speaker.id && (isExploreSlot ? p.roomId === effectiveRoomId : true));

    const gmDirective = this._buildGmInterventionDirective();
    const gmMessageText = this.pendingGmReaction && this.pendingGmReaction.remainingReplies > 0
      ? this.pendingGmReaction.message
      : null;

    // #3 Subconscious Inception: inject queued thoughts naturally as speaker's own sudden intuition (NEVER mention GM!)
    const queuedThoughts = Array.isArray(speaker.subconsciousQueue) ? [...speaker.subconsciousQueue] : [];
    const subconsciousBlock = queuedThoughts.length > 0
      ? [
          '',
          `Ý nghĩ thoáng qua tự nảy ra trong đầu bạn (trực giác của chính bạn): ${queuedThoughts.join(' | ')}`
        ].join('\n')
      : '';

    const crimeSceneBlock = (!isPreGame && this.activeCrimeScene && this.activeCrimeScene.dayNumber === this.dayNumber)
      ? [
          '',
          `HIỆN TRƯỜNG ÁN MẠNG HÔM NAY (${this.activeCrimeScene.roomName} — Nạn nhân: ${this.activeCrimeScene.victimName}):`,
          `- Manh mối 1: ${this.activeCrimeScene.realClue}`,
          ...(this.activeCrimeScene.plantedClue ? [`- Manh mối 2: ${this.activeCrimeScene.plantedClue}`] : []),
          '(Lưu ý: Hung thủ có thể đã cố tình gài manh mối giả tại hiện trường để đánh lạc hướng!)'
        ].join('\n')
      : '';

    const slotInfo = TIME_SLOTS[this.timeSlot] || TIME_SLOTS.MORNING;
    const systemPrompt = this._buildPlayerSystemPrompt(speaker);
    const userPrompt = isPreGame
      ? [
          `Hiện tại là: GIAI ĐOẠN MỞ MÀN (CHƯA CÔNG BỐ LUẬT CHƠI) tại ${roomInfo.name}.`,
          `Những người đang có mặt trong phòng: ${this.getAlivePlayers().map((p) => `${p.name} (Ghế ${p.seat})`).join(', ')}`,
          '',
          'DIỄN BIẾN PHÒNG CHAT VỪA RỒI:',
          this._buildPublicHistoryText(22, 'HALL'),
          subconsciousBlock,
          gmDirective,
          '',
          `Đến lượt bạn (${speaker.name}) lên tiếng. Nhớ: bạn CHƯA biết luật chơi hay vai trò gì cả, chỉ biết mình bị bắt cóc cùng người lạ.`,
          'Trả về JSON với cấu trúc sau:',
          '{',
          '  "thought": {',
          '    "emotion": "Trạng thái cảm xúc thật lúc này (VD: hoảng loạn, tim đập nhanh, nghi hoặc...)",',
          '    "analysis": "Suy nghĩ/quan sát bên trong đầu bạn về tình huống và thái độ những người xung quanh",',
          '    "intent": "Mục đích thật sự của câu bạn sắp nói (thăm dò ai, che giấu điều gì, hay phản ứng với Quản trò)"',
          '  },',
          '  "speech": "Câu nói công khai tự nhiên, kịch tính, ngắn gọn (1–3 câu)",',
          '  "replyTo": "Tên người (hoặc Quản trò) bạn đang đáp lời trực tiếp, hoặc chuỗi rỗng",',
          '  "suspect": ""',
          '}'
        ].join('\n')
      : [
          `Hiện tại là: BAN NGÀY — NGÀY ${this.dayNumber} · ${slotInfo.emoji} ${slotInfo.name}.`,
          `Vị trí hiện tại của bạn: ${roomInfo.emoji} ${roomInfo.name}.`,
          `Những người đang ở cùng phòng với bạn: ${roomMates.length > 0 ? roomMates.map((p) => p.name).join(', ') : '(Bạn đang ở một mình trong phòng này)'}`,
          `Lịch trình đi lại của bạn hôm nay: ${this._buildPlayerAlibiText(speaker)}`,
          this._buildRosterText(),
          crimeSceneBlock,
          '',
          'TÓM TẮT SỰ KIỆN CÁC NGÀY TRƯỚC:',
          this._buildLongTermSummaryText(),
          ...(this._buildFactLedgerBlock(10) ? ['', this._buildFactLedgerBlock(10)] : []),
          '',
          'GHI CHÚ BÍ MẬT CỦA RIÊNG BẠN:',
          this._buildPlayerSecretMemory(speaker),
          subconsciousBlock,
          '',
          `LỊCH SỬ TRÒ CHUYỆN TẠI ${roomInfo.name.toUpperCase()} (CHỈ NGƯỜI TRONG PHÒNG NÀY NGHE THẤY):`,
          this._buildPublicHistoryText(26, effectiveRoomId),
          gmDirective,
          '',
          `Đến lượt bạn (${speaker.name}) phát biểu tại ${roomInfo.name}.`,
          'Trả về JSON với cấu trúc sau:',
          '{',
          '  "thought": {',
          '    "emotion": "Cảm xúc / áp lực tâm lý thật lúc này",',
          '    "analysis": "Suy luận, đối chiếu lịch trình đi lại/lời khai và manh mối, soi mâu thuẫn, đánh giá ai đáng nghi nhất và vì sao",',
          '    "intent": "Mục đích ẩn sau câu nói sắp tới (đánh lạc hướng, gài bẫy, tự vệ, hay trả lời Quản trò)"',
          '  },',
          '  "speech": "Câu nói công khai trong phòng hiện tại (tự nhiên, kịch tính, 1–4 câu, không lặp lại kiểu robot)",',
          '  "replyTo": "Tên người (hoặc Quản trò) bạn đang phản biện/đáp lời trực tiếp, hoặc chuỗi rỗng",',
          '  "suspect": "Tên 1 người còn sống bạn đang nghi ngờ nhất hoặc chuỗi rỗng nếu chưa nghi ai",',
          '  "trustUpdates": [{"target": "Tên người chơi", "delta": -30}], // Tùy chọn tối đa 2 người: âm là nghi thêm, dương là tin thêm',
          '  "mindNote": "1 câu ngắn bạn tự ghi vào sổ tay riêng (người khác không thấy) để nhớ cho lượt sau (tùy chọn)",',
          '  "ownStrategy": "Chiến thuật sinh tồn riêng của bạn nếu muốn cập nhật (tùy chọn, hoặc chuỗi rỗng)",',
          '  "claimedRole": "", // TÙY CHỌN: chỉ điền "GUARD", "WITCH", "SEER", "HUNTER", hoặc "VILLAGER" NẾU trong câu nói trên bạn thực sự công khai nhận hoặc giả danh vai trò đó; bình thường để ""',
          '  "autoWhisperTo": "", // TÙY CHỌN: Chỉ điền tên 1 người còn sống cùng phòng nếu bạn THỰC SỰ muốn lén kéo 1 người ra thì thầm riêng 1 câu ngắn',
          '  "autoWhisperMsg": "" // TÙY CHỌN: 1 câu thì thầm ngắn (1–2 câu) gửi riêng cho autoWhisperTo; bình thường để ""',
          '}'
        ].join('\n');

    const res = await this.aiClient.generateJSON({
      systemPrompt,
      userPrompt,
      cognitiveProfileId: speaker.cognitiveProfile,
      overrideThinkingBudget: speaker.mentalState === 'AWAKENED' ? 2048 : null,
      mockContext: {
        type: isPreGame ? 'PRE_GAME_SPEECH' : 'DAY_SPEECH',
        playerName: speaker.name,
        role: speaker.role,
        alivePlayers: this.getAlivePlayers(),
        roomId: effectiveRoomId,
        roomName: roomInfo.name,
        roomMates: roomMates.map((p) => p.name),
        timeSlot: this.timeSlot,
        dayNumber: this.dayNumber,
        gmIntervention: gmMessageText
      },
      signal
    });

    // Consume subconscious queue after the turn completes
    speaker.subconsciousQueue = [];

    this._recordUsage(res);

    const speech = (res.data && res.data.speech)
      ? String(res.data.speech).trim()
      : safeExtractSpeech(res.rawText, 'Tôi... tôi cần bình tĩnh nghe thêm đã.');
    const thought = (res.thought || '').trim();
    const thoughtDetail = res.thoughtDetail || null;
    const suspect = (!isPreGame && res.data && res.data.suspect) ? String(res.data.suspect).trim() : '';

    // Persist autonomous mind updates strictly for speaker
    const speakerMind = this._ensurePlayerMind(speaker.id);
    if (res.data && typeof res.data.mindNote === 'string' && res.data.mindNote.trim()) {
      speakerMind.notes.push(res.data.mindNote.trim().slice(0, 200));
      if (speakerMind.notes.length > 6) {
        speakerMind.notes = speakerMind.notes.slice(-6);
      }
    }
    if (res.data && typeof res.data.ownStrategy === 'string' && res.data.ownStrategy.trim()) {
      speakerMind.ownStrategy = res.data.ownStrategy.trim().slice(0, 220);
    }
    let declaredClaim = '';
    if (!isPreGame && res.data && typeof res.data.claimedRole === 'string' && res.data.claimedRole.trim()) {
      declaredClaim = normalizeClaimedRole(res.data.claimedRole);
      if (declaredClaim) {
        speakerMind.claimedRole = declaredClaim;
        speaker.claimedRole = declaredClaim;
      }
    }

    if (!isPreGame) {
      this._applyTrustUpdates(speaker, res.data && res.data.trustUpdates, suspect);
    }

    const replyQuote = this._resolveReplyTarget(
      res.data && res.data.replyTo,
      speech,
      speaker.id,
      isExploreSlot ? effectiveRoomId : null
    );

    this.lastSpeakerId = speaker.id;
    if (!this.lastSpeakerByRoom) this.lastSpeakerByRoom = {};
    this.lastSpeakerByRoom[effectiveRoomId] = speaker.id;
    this.spokenCountToday[speaker.id] = (this.spokenCountToday[speaker.id] || 0) + 1;
    this.lastMentionedIds = this._detectMentionedAliveIds(`${speech} ${suspect}`, speaker.id);

    // Accused/mentioned players experience stress spike
    for (const targetId of this.lastMentionedIds) {
      this._adjustStress(targetId, isPreGame ? 5 : 10);
    }

    // Update pending GM reaction tracker
    if (this.pendingGmReaction && this.pendingGmReaction.remainingReplies > 0) {
      this.pendingGmReaction.remainingReplies -= 1;
      this.pendingGmReaction.respondedIds.push(speaker.id);
      if (this.pendingGmReaction.remainingReplies <= 0) {
        this.pendingGmReaction = null;
      }
    }

    // Update speaker mood from emotion text (0 extra tokens)
    this._deriveMood(speaker, (thoughtDetail && thoughtDetail.emotion) || thought, false);

    const msg = this._addPublicMessage({
      type: 'PLAYER',
      roomId: effectiveRoomId,
      timeSlot: this.timeSlot,
      playerId: speaker.id,
      playerName: speaker.name,
      seat: speaker.seat,
      role: speaker.role,
      cognitiveProfile: speaker.cognitiveProfile,
      modelUsed: res.modelUsed || '',
      content: speech,
      thought,
      thoughtDetail,
      suspect,
      claimedRole: declaredClaim || '',
      replyToId: replyQuote ? replyQuote.replyToId : null,
      replyToName: replyQuote ? replyQuote.replyToName : null,
      replyToSnippet: replyQuote ? replyQuote.replyToSnippet : null
    });

    // Record public role claim / fake claim into factLedger & caseTimeline
    if (!isPreGame && declaredClaim) {
      const roleLabel = ROLES[declaredClaim]?.name || declaredClaim;
      this._addFact(`Ngày ${this.dayNumber}: ${speaker.name} công khai tự nhận là ${roleLabel}.`);
      this._addTimelineEvent({
        kind: 'CLAIM',
        title: `${speaker.name} nhận vai ${roleLabel}`,
        detail: speech.slice(0, 140),
        msgId: msg.id,
        playerIds: [speaker.id]
      });
    }

    // Autonomous Whisper: if AI voluntarily initiates a secret whisper and cooldown (>= 4 public player turns) has passed
    if (!isPreGame && res.data && res.data.autoWhisperTo && res.data.autoWhisperMsg) {
      const rawWTo = String(res.data.autoWhisperTo).trim();
      const rawWMsg = String(res.data.autoWhisperMsg).trim().slice(0, 260);
      const currentPublicTurn = this.publicMessages.filter((m) => m.type === 'PLAYER').length;
      if (rawWTo && rawWMsg && (currentPublicTurn - this.lastAutoWhisperTurn) >= 4) {
        const recipient = resolvePlayerByName(rawWTo, this.getAlivePlayers().filter((p) => p.id !== speaker.id));
        if (recipient) {
          const wEntry = {
            id: makeId('wsp'),
            timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            dayNumber: this.dayNumber,
            fromId: speaker.id,
            fromName: speaker.name,
            toId: recipient.id,
            toName: recipient.name,
            role: speaker.role,
            cognitiveProfile: speaker.cognitiveProfile,
            autonomous: true,
            content: rawWMsg,
            thought,
            thoughtDetail
          };
          this.whispers.push(wEntry);
          const wPubMsg = this._addPublicMessage({
            type: 'WHISPER',
            autonomous: true,
            playerId: speaker.id,
            playerName: speaker.name,
            targetId: recipient.id,
            targetName: recipient.name,
            role: speaker.role,
            cognitiveProfile: speaker.cognitiveProfile,
            modelUsed: res.modelUsed || '',
            content: rawWMsg,
            thought,
            thoughtDetail
          });
          this._addTimelineEvent({
            kind: 'WHISPER',
            title: `Thì thầm tự chủ: ${speaker.name} → ${recipient.name}`,
            detail: rawWMsg.slice(0, 140),
            msgId: wPubMsg.id,
            playerIds: [speaker.id, recipient.id]
          });
          this._deriveMood(speaker, '', true);
          this._deriveMood(recipient, '', true);
          this.lastAutoWhisperTurn = currentPublicTurn;
        }
      }
    }

    return { message: msg, speaker };
  }

  /**
   * Returns array of roomIds (from FACILITY_ROOMS) that currently have >= 2 alive players
   * during MORNING / NOON / AFTERNOON, or ['HALL'] during PRE_GAME / EVENING.
   */
  getActiveMultiPlayerRooms() {
    if (this.phase === 'PRE_GAME' || !this.rulesAnnounced || !DAY_EXPLORE_SLOTS.includes(this.timeSlot)) {
      return ['HALL'];
    }
    const counts = {};
    for (const p of this.getAlivePlayers()) {
      const rid = FACILITY_ROOMS[p.roomId] ? p.roomId : 'HALL';
      counts[rid] = (counts[rid] || 0) + 1;
    }
    return ROOM_IDS.filter((rid) => (counts[rid] || 0) >= 2);
  }

  /**
   * Real-Time Parallel Multi-Room Simulation (v4.1):
   * - During PRE_GAME or EVENING: generates 1 normal HALL turn.
   * - During MORNING / NOON / AFTERNOON: picks 1 speaker per active room (>= 2 alive players,
   *   falling back to >= 1 alive player if none have >= 2) and runs all active rooms in parallel.
   */
  async generateParallelRoomTurns(signal = null, prepickedAssignments = null) {
    if (this.phase !== 'DAY' && this.phase !== 'PRE_GAME') {
      throw new Error('Chỉ có thể thảo luận trong giai đoạn Mở màn hoặc Ban Ngày.');
    }

    const isPreGame = this.phase === 'PRE_GAME' || !this.rulesAnnounced;
    if (isPreGame || !DAY_EXPLORE_SLOTS.includes(this.timeSlot)) {
      const turn = await this.generateDayTurn(null, signal, null);
      return {
        turns: [turn],
        activeRoomIds: ['HALL'],
        snapshot: this.getSnapshot()
      };
    }

    let assignments = [];
    if (Array.isArray(prepickedAssignments) && prepickedAssignments.length > 0) {
      assignments = prepickedAssignments.filter((a) => a && a.roomId && a.speaker && a.speaker.alive);
    }

    if (assignments.length === 0) {
      let activeRoomIds = this.getActiveMultiPlayerRooms();
      if (activeRoomIds.length === 0) {
        const alive = this.getAlivePlayers();
        activeRoomIds = ROOM_IDS.filter((rid) =>
          alive.some((p) => (FACILITY_ROOMS[p.roomId] ? p.roomId : 'HALL') === rid)
        );
      }
      if (activeRoomIds.length === 0) {
        throw new Error('Không còn người chơi nào còn sống.');
      }

      for (const roomId of activeRoomIds) {
        const speaker = this.pickNextSpeaker(null, roomId);
        if (speaker) {
          assignments.push({ roomId, speaker });
        }
      }
    }

    if (assignments.length === 0) {
      throw new Error('Không còn người chơi nào còn sống.');
    }

    const settled = [];
    for (let i = 0; i < assignments.length && !signal?.aborted; i += 2) {
      const batch = assignments.slice(i, i + 2);
      settled.push(...await Promise.allSettled(
        batch.map(({ roomId, speaker }) => this.generateDayTurn(speaker.id, signal, roomId))
      ));
    }

    if (signal && signal.aborted) {
      const abortErr = new Error('Parallel room turns aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }

    const turns = [];
    let firstError = null;
    for (const item of settled) {
      if (item.status === 'fulfilled') {
        turns.push(item.value);
      } else if (!firstError) {
        firstError = item.reason;
      }
    }

    if (turns.length === 0 && firstError) {
      throw firstError;
    }

    return {
      turns,
      activeRoomIds: assignments.map((a) => a.roomId),
      snapshot: this.getSnapshot()
    };
  }

  /**
   * Collect votes from all alive players during Day phase using parallel batches (concurrency = 3).
   */
  async runDayVoteRound(onProgress = null, signal = null, finalists = null) {
    if (this.phase !== 'DAY') {
      throw new Error('Chỉ có thể mở bỏ phiếu vào ban Ngày.');
    }

    const alive = this.getAlivePlayers();
    const candidates = finalists ? alive.filter(p => finalists.includes(p.id)) : alive;
    const votes = new Array(alive.length);
    const tally = {};

    const voteStartMsg = this._addPublicMessage({
      type: 'SYSTEM',
      content: finalists ? `🗳️ Bỏ phiếu phụ giữa ${candidates.map(p => p.name).join(", ")}.` : `🗳️ Quản trò đã mở phiên BỎ PHIẾU TREO CỔ Ngày ${this.dayNumber}! Đang thu phiếu song song từ ${alive.length} người còn sống...`
    });

    const summaryText = this._buildLongTermSummaryText();
    const factLedgerBlock = this._buildFactLedgerBlock(10);
    const rosterText = this._buildRosterText();
    const historyText = this._buildPublicHistoryText(28, 'HALL');

    let completedCount = 0;
    const CONCURRENCY = 2;
    let nextIdx = 0;

    const runWorker = async () => {
      while (nextIdx < alive.length) {
        if (signal && signal.aborted) {
          const err = new Error('Vote aborted');
          err.name = 'AbortError';
          throw err;
        }
        const idx = nextIdx++;
        const voter = alive[idx];
        const otherAlive = candidates.filter((p) => p.id !== voter.id);
        const systemPrompt = this._buildPlayerSystemPrompt(voter);
        const userPrompt = [
          `Hiện tại là: PHIÊN BỎ PHIẾU TREO CỔ — NGÀY ${this.dayNumber}. Ai nhận nhiều phiếu nhất sẽ bị xử tử chết thật.`,
          rosterText,
          '',
          'TÓM TẮT SỰ KIỆN CÁC NGÀY TRƯỚC:',
          summaryText,
          ...(factLedgerBlock ? ['', factLedgerBlock] : []),
          '',
          'GHI CHÚ BÍ MẬT CỦA RIÊNG BẠN:',
          this._buildPlayerSecretMemory(voter),
          '',
          'LỊCH SỬ PHÒNG CHAT HÔM NAY:',
          historyText,
          'ĐỐI THOẠI BẠN TRỰC TIẾP CHỨNG KIẾN Ở PHÒNG PHỤ:',
          ...this.publicMessages.filter(m => m.dayNumber === this.dayNumber &&
            m.roomId !== 'HALL' && ['PLAYER', 'AI', 'DUEL'].includes(m.type) && m.playerName && (this.roomAlibis[voter.id] || []).some(a =>
              a.dayNumber === m.dayNumber && a.timeSlot === m.timeSlot && a.roomId === m.roomId
            )).slice(-12).map(m => `[${m.roomId}] ${m.playerName}: ${m.content}`),
          '',
          `Hãy chọn 1 người để bỏ phiếu treo cổ từ danh sách: ${otherAlive.map((p) => p.name).join(', ')} (hoặc "Bỏ qua" nếu không muốn treo ai).`,
          'Trả về JSON:',
          '{',
          '  "thought": {',
          '    "emotion": "Cảm xúc lúc viết tên lên lá phiếu tử thần",',
          '    "analysis": "Lý do sâu xa khiến bạn chọn mục tiêu này",',
          '    "intent": "Mục tiêu chiến thuật của lá phiếu này"',
          '  },',
          '  "target": "Tên chính xác của 1 người còn sống hoặc Bỏ qua",',
          '  "reason": "Lý do công khai ngắn gọn (1 câu)"',
          '}'
        ].join('\n');

        const res = await this.aiClient.generateJSON({
          systemPrompt,
          userPrompt,
          cognitiveProfileId: voter.cognitiveProfile,
          mockContext: {
            type: 'DAY_VOTE',
            playerName: voter.name,
            role: voter.role,
            alivePlayers: candidates,
            dayNumber: this.dayNumber
          },
          signal
        });

        this._recordUsage(res);

        const rawTarget = res.data && res.data.target ? String(res.data.target) : '';
        const resolved = resolvePlayerByName(rawTarget, otherAlive);
        const targetId = resolved ? resolved.id : null;
        const targetName = resolved ? resolved.name : 'Bỏ qua';
        const reason = (res.data && res.data.reason) ? String(res.data.reason).trim() : 'Nghi ngờ nhất hôm nay.';
        const thought = (res.thought || '').trim();
        const thoughtDetail = res.thoughtDetail || null;

        votes[idx] = {
          voterId: voter.id,
          voterName: voter.name,
          role: voter.role,
          cognitiveProfile: voter.cognitiveProfile,
          modelUsed: res.modelUsed || '',
          targetId,
          targetName,
          reason,
          thought,
          thoughtDetail
        };

        completedCount += 1;
        if (onProgress) {
          onProgress({ current: completedCount, total: alive.length, voterName: voter.name });
        }
      }
    };

    const workers = [];
    for (let w = 0; w < Math.min(CONCURRENCY, alive.length); w++) {
      workers.push(runWorker());
    }
    await Promise.all(workers);

    for (const v of votes) {
      const key = v.targetId || 'SKIP';
      tally[key] = (tally[key] || 0) + 1;
      this.voteHistory.push({
        dayNumber: this.dayNumber,
        voterId: v.voterId,
        voterName: v.voterName,
        targetId: v.targetId,
        targetName: v.targetName,
        reason: v.reason
      });
      if (v.targetId) {
        this._updateTrust(v.voterId, v.targetId, -35);
        this._adjustStress(v.targetId, 12);
        if (!this.grudges) this.grudges = {};
        if (!Array.isArray(this.grudges[v.targetId])) this.grudges[v.targetId] = [];
        if (!this.grudges[v.targetId].includes(v.voterName)) {
          this.grudges[v.targetId].push(v.voterName);
        }
      }
      const voterObj = this.getPlayerById(v.voterId);
      if (voterObj) {
        this._deriveMood(voterObj, (v.thoughtDetail && v.thoughtDetail.emotion) || v.thought, false);
      }
      this._addPublicMessage({
        type: 'VOTE',
        playerId: v.voterId,
        playerName: v.voterName,
        role: v.role,
        cognitiveProfile: v.cognitiveProfile,
        modelUsed: v.modelUsed,
        content: `${v.voterName} bỏ phiếu cho ${v.targetName} — "${v.reason}"`,
        thought: v.thought,
        thoughtDetail: v.thoughtDetail
      });
    }

    const ranked = Object.entries(tally)
      .filter(([k]) => k !== 'SKIP')
      .map(([playerId, count]) => ({
        playerId,
        playerName: this.getPlayerById(playerId)?.name || playerId,
        count
      }))
      .sort((a, b) => b.count - a.count);

    const topCount = ranked.length > 0 ? ranked[0].count : 0;
    const tiedTop = ranked.filter((r) => r.count === topCount && topCount > 0);
    const skipCount = tally.SKIP || 0;

    let recommendedLynchId = null;
    if (tiedTop.length === 1 && topCount > skipCount) {
      recommendedLynchId = tiedTop[0].playerId;
    }

    const topSummary = ranked.slice(0, 3).map((r) => `${r.playerName} (${r.count})`).join(', ');
    const voteBreakdown = votes.map((v) => `${v.voterName}→${v.targetName}`).join(', ');
    this.daySummaries.push(`Ngày ${this.dayNumber} — Bỏ phiếu: ${topSummary || 'Không có'}${skipCount ? `, Bỏ qua (${skipCount})` : ''}.`);
    this._addFact(`Ngày ${this.dayNumber} Bỏ phiếu: ${topSummary || 'Không có'}${skipCount ? `, Bỏ qua (${skipCount})` : ''} [${voteBreakdown}].`);
    this._addTimelineEvent({
      kind: 'VOTE',
      title: `Bỏ phiếu${finalists ? " phụ" : ""} Ngày ${this.dayNumber}`,
      detail: `${topSummary || 'Hòa / Bỏ qua'}${skipCount ? ` · Bỏ qua (${skipCount})` : ''}`,
      msgId: voteStartMsg.id,
      playerIds: ranked.slice(0, 2).map((r) => r.playerId)
    });

    this.lastVoteResult = {
      dayNumber: this.dayNumber,
      votes,
      ranked,
      topSuspectIds: tiedTop.length > 0 ? tiedTop.map((r) => r.playerId) : (ranked[0] ? [ranked[0].playerId] : []),
      skipCount,
      isTie: tiedTop.length > 1,
      recommendedLynchId
    };

    if (!finalists && tiedTop.length > 1 && topCount > skipCount) {
      return this.runDayVoteRound(onProgress, signal, tiedTop.map(row => row.playerId));
    }
    return this.lastVoteResult;
  }

  /**
   * Let top-voted suspect(s) deliver a desperate final defense speech before lynch confirmation.
   */
  async runDefenseSpeech(playerId, signal = null) {
    if (this.phase !== 'DAY') {
      throw new Error('Chỉ có thể biện hộ vào ban Ngày.');
    }
    const speaker = this.getPlayerById(playerId);
    if (!speaker || !speaker.alive) {
      throw new Error('Người chơi không hợp lệ hoặc đã chết.');
    }

    const systemPrompt = this._buildPlayerSystemPrompt(speaker);
    const userPrompt = [
      `KHẨN CẤP — LƯỢT BIỆN HỘ SINH TỬ TRƯỚC GIÁ TREO CỔ (NGÀY ${this.dayNumber}):`,
      `Bạn (${speaker.name}) đang nằm trong nhóm bị bỏ phiếu cao nhất và sắp bị xử tử CHẾT THẬT nếu không thuyết phục được mọi người!`,
      this._buildRosterText(),
      '',
      'GHI CHÚ BÍ MẬT CỦA RIÊNG BẠN:',
      this._buildPlayerSecretMemory(speaker),
      '',
      'LỊCH SỬ BỎ PHIẾU & CHAT GẦN ĐÂY:',
      this._buildPublicHistoryText(20),
      '',
      'Hãy nói 1 lượt biện hộ cuối cùng (2–4 câu) thật kịch tính để cứu mạng mình!',
      'Trả về JSON:',
      '{',
      '  "thought": {',
      '    "emotion": "Cảm giác cận kề cái chết lúc này",',
      '    "analysis": "Đánh giá cơ hội sống sót và ai đang đẩy mình vào chỗ chết",',
      '    "intent": "Chiến thuật thuyết phục cuối cùng"',
      '  },',
      '  "speech": "Lời biện hộ sinh tử của bạn (2–4 câu)"',
      '}'
    ].join('\n');

    const res = await this.aiClient.generateJSON({
      systemPrompt,
      userPrompt,
      cognitiveProfileId: speaker.cognitiveProfile,
      mockContext: {
        type: 'DEFENSE_SPEECH',
        playerName: speaker.name,
        role: speaker.role,
        alivePlayers: this.getAlivePlayers(),
        dayNumber: this.dayNumber
      },
      signal
    });

    this._recordUsage(res);

    const speech = (res.data && res.data.speech)
      ? String(res.data.speech).trim()
      : safeExtractSpeech(res.rawText, 'Đừng treo cổ tôi! Các người đang mắc bẫy của Ma Sói rồi!');

    this._deriveMood(speaker, (res.thoughtDetail && res.thoughtDetail.emotion) || res.thought || '', false);

    const msg = this._addPublicMessage({
      type: 'DEFENSE',
      playerId: speaker.id,
      playerName: speaker.name,
      seat: speaker.seat,
      role: speaker.role,
      cognitiveProfile: speaker.cognitiveProfile,
      modelUsed: res.modelUsed || '',
      content: speech,
      thought: (res.thought || '').trim(),
      thoughtDetail: res.thoughtDetail || null
    });

    return { message: msg, snapshot: this.getSnapshot() };
  }

  /**
   * Generate final last words right before a condemned player is executed.
   */
  async generateLastWords(playerId, signal = null) {
    const speaker = this.getPlayerById(playerId);
    if (!speaker) return null;

    const systemPrompt = this._buildPlayerSystemPrompt(speaker);
    const userPrompt = [
      `LỜI TRĂNG TRỐI CUỐI CÙNG — NGÀY ${this.dayNumber}:`,
      `Quản trò đã chốt quyết định xử tử bạn (${speaker.name}). Bạn không còn cơ hội sống sót nữa và chỉ được nói 1 câu trăng trối cuối cùng trước khi chết.`,
      this._buildRosterText(),
      '',
      'LỊCH SỬ GẦN ĐÂY:',
      this._buildPublicHistoryText(16),
      '',
      'Trả về JSON:',
      '{',
      '  "thought": {',
      '    "emotion": "Cảm xúc cuối cùng trước khi chết",',
      '    "analysis": "Nhìn lại ván đấu và ai là kẻ đáng ngờ nhất",',
      '    "intent": "Điều bạn muốn để lại cho những người còn sống"',
      '  },',
      '  "speech": "Lời trăng trối cuối cùng (1–3 câu)"',
      '}'
    ].join('\n');

    const res = await this.aiClient.generateJSON({
      systemPrompt,
      userPrompt,
      cognitiveProfileId: speaker.cognitiveProfile,
      mockContext: {
        type: 'LAST_WORDS',
        playerName: speaker.name,
        role: speaker.role,
        alivePlayers: this.getAlivePlayers(),
        dayNumber: this.dayNumber
      },
      signal
    });

    this._recordUsage(res);

    const speech = (res.data && res.data.speech)
      ? String(res.data.speech).trim()
      : safeExtractSpeech(res.rawText, 'Các người sẽ phải hối hận vì quyết định hôm nay...');

    this._deriveMood(speaker, (res.thoughtDetail && res.thoughtDetail.emotion) || res.thought || '', false);

    return this._addPublicMessage({
      type: 'LAST_WORDS',
      playerId: speaker.id,
      playerName: speaker.name,
      seat: speaker.seat,
      role: speaker.role,
      cognitiveProfile: speaker.cognitiveProfile,
      modelUsed: res.modelUsed || '',
      content: speech,
      thought: (res.thought || '').trim(),
      thoughtDetail: res.thoughtDetail || null
    });
  }

  async executeLynch(playerId, { withLastWords = false } = {}, signal = null) {
    if (!playerId) {
      const noLynchMsg = this._addPublicMessage({
        type: 'SYSTEM',
        content: `⚖️ Kết thúc bỏ phiếu Ngày ${this.dayNumber}: Không có ai bị xử tử hôm nay.`
      });
      this.daySummaries.push(`Ngày ${this.dayNumber} — Không ai bị treo cổ.`);
      this._addFact(`Ngày ${this.dayNumber}: Không ai bị treo cổ.`);
      this._addTimelineEvent({
        kind: 'LYNCH',
        title: `Không ai bị treo cổ (Ngày ${this.dayNumber})`,
        detail: 'Phiên bỏ phiếu không có án tử.',
        msgId: noLynchMsg.id,
        playerIds: []
      });
      this.lastVoteResult = null;
      return this.getSnapshot();
    }

    const player = this.getPlayerById(playerId);
    if (!player || !player.alive) {
      throw new Error('Người chơi không hợp lệ hoặc đã chết.');
    }

    if (withLastWords) {
      await this.generateLastWords(player.id, signal);
    }

    player.alive = false;
    player.deathReason = 'Bị treo cổ';
    player.diedOnDay = this.dayNumber;

    const elimMsg = this._addPublicMessage({
      type: 'ELIMINATION',
      playerId: player.id,
      playerName: player.name,
      seat: player.seat,
      role: player.role,
      occupation: player.occupation,
      deathReason: player.deathReason,
      diedOnDay: player.diedOnDay,
      content: `⚖️ Án tử đã thi hành: ${player.name} (Ghế ${player.seat}) bị xử tử vào cuối Ngày ${this.dayNumber}!`
    });
    this.daySummaries.push(`Ngày ${this.dayNumber} — Treo cổ: ${player.name} bị xử tử.`);
    this._addFact(`Ngày ${this.dayNumber}: ${player.name} bị treo cổ.`);
    this._addTimelineEvent({
      kind: 'LYNCH',
      title: `${player.name} bị treo cổ`,
      detail: `Án tử Ngày ${this.dayNumber} (Ghế ${player.seat}).`,
      msgId: elimMsg.id,
      playerIds: [player.id]
    });
    this.lastVoteResult = null;

    // JESTER immediate solo victory on lynch!
    if (player.role === 'JESTER') {
      this.phase = 'ENDED';
      this.winner = 'JESTER';
      this.winReason = `🃏 Kẻ Điên (${player.name}) đã lừa được cả phòng treo cổ mình và giành chiến thắng độc lập!`;
      const winMsg = this._addPublicMessage({
        type: 'SYSTEM',
        roomId: 'HALL',
        content: `🏆 KẾT THÚC VÁN ĐẤU: ${this.winReason}`
      });
      this._addFact(`Kết thúc: ${this.winReason}`);
      this._addTimelineEvent({
        kind: 'END',
        title: `Kẻ Điên (${player.name}) chiến thắng độc lập!`,
        detail: this.winReason,
        msgId: winMsg.id,
        playerIds: [player.id]
      });
      return this.getSnapshot();
    }

    // HUNTER revenge shot trigger when lynched!
    if (player.role === 'HUNTER' && this.getAlivePlayers().length > 0) {
      this.pendingHunterShot = {
        hunterId: player.id,
        hunterName: player.name,
        triggerReason: 'Bị treo cổ'
      };
      this._addPublicMessage({
        type: 'SYSTEM',
        roomId: 'HALL',
        content: `🔫 THỢ SĂN CẬN TỬ: ${player.name} chính là Thợ săn! Trước khi ngã xuống, họ có quyền nổ 1 phát súng kéo theo 1 người còn sống chết cùng!`
      });
    }

    this._checkWinCondition();
    return this.getSnapshot();
  }

  startNight() {
    if (this.phase === 'ENDED') {
      throw new Error('Ván đấu đã kết thúc.');
    }
    if (this.phase === 'PRE_GAME') {
      throw new Error('Hãy công bố luật chơi trước khi chuyển sang Ban Đêm.');
    }
    this.phase = 'NIGHT';
    this.timeSlot = 'NIGHT';
    assignBedrooms(this.players);
    this.currentNight = this._createEmptyNight(this.dayNumber);
    this.lastVoteResult = null;
    this.pendingGmReaction = null;

    const hasSeer = this.players.some((p) => p.role === 'SEER');
    const nightOrderText = hasSeer
      ? 'Bảo vệ → Tiên tri → Ma Sói → Phù thủy'
      : 'Bảo vệ → Ma Sói → Phù thủy';

    this._addPublicMessage({
      type: 'SYSTEM',
      roomId: 'HALL',
      timeSlot: 'NIGHT',
      content: `🌙 MÀN ĐÊM BUÔNG XUỐNG — ĐÊM ${this.dayNumber}. Khu cơ sở chìm vào bóng tối. Các vai trò đặc biệt (${nightOrderText}) sẽ nhắn riêng với Quản trò.`
    });

    return this.getSnapshot();
  }

  async runNightRoleAction(roleId, gmCustomPrompt = null, signal = null) {
    if (this.phase !== 'NIGHT') {
      throw new Error('Chỉ gọi hành động vai trò vào ban Đêm.');
    }

    const alive = this.getAlivePlayers();
    if (roleId === 'WEREWOLF' && alive.some(p => p.role === 'WEREWOLF')) {
      return this._runWolfNight(alive, gmCustomPrompt, signal);
    }
    const player = this.getPlayerByRole(roleId);

    if (!player || !player.alive) {
      const roleName = ROLES[roleId]?.name || roleId;
      this._addPrivateDm({
        role: roleId,
        playerId: player ? player.id : null,
        playerName: player ? player.name : roleName,
        direction: 'GM_TO_AI',
        content: `[Hệ thống] ${roleName} đã chết hoặc không có mặt trong ván — tự động bỏ qua lượt đêm nay.`
      });
      if (roleId === 'GUARD') this.currentNight.guardDone = true;
      if (roleId === 'SEER') this.currentNight.seerDone = true;
      if (roleId === 'WEREWOLF') this.currentNight.wolfDone = true;
      if (roleId === 'WITCH') this.currentNight.witchDone = true;
      return { skipped: true, snapshot: this.getSnapshot() };
    }

    if (roleId === 'GUARD') return this._runGuardNight(player, alive, gmCustomPrompt, signal);
    if (roleId === 'SEER') return this._runSeerNight(player, alive, gmCustomPrompt, signal);
    if (roleId === 'WITCH') return this._runWitchNight(player, alive, gmCustomPrompt, signal);
    throw new Error(`Role ban đêm không hợp lệ: ${roleId}`);
  }

  async _runSeerNight(player, alive, gmCustomPrompt, signal) {
    const validTargets = alive.filter((p) => p.id !== player.id);
    const gmMessage = (gmCustomPrompt && gmCustomPrompt.trim()) ||
      `Đêm ${this.dayNumber} rồi ${player.name} (Tiên tri). Đêm nay bạn muốn soi thân phận thật của ai?`;

    this._addPrivateDm({
      role: 'SEER',
      playerId: player.id,
      playerName: player.name,
      direction: 'GM_TO_AI',
      content: gmMessage
    });

    const systemPrompt = this._buildPlayerSystemPrompt(player);
    const userPrompt = [
      `Hiện tại là: BAN ĐÊM — ĐÊM ${this.dayNumber}. Đây là kênh NHẮN RIÊNG giữa bạn (Tiên tri) và Quản trò.`,
      this._buildRosterText(),
      '',
      'GHI CHÚ BÍ MẬT CỦA RIÊNG BẠN:',
      this._buildPlayerSecretMemory(player),
      '',
      'TÓM TẮT CÁC NGÀY TRƯỚC:',
      this._buildLongTermSummaryText(),
      '',
      'LỊCH SỬ BAN NGÀY GẦN ĐÂY:',
      this._buildPublicHistoryText(18, 'HALL'),
      '',
      `TIN NHẮN QUẢN TRÒ: "${gmMessage}"`,
      `Danh sách người còn sống có thể soi đêm nay: ${validTargets.map((p) => p.name).join(', ')}`,
      'Trả về JSON:',
      '{',
      '  "thought": {',
      '    "emotion": "Cảm xúc khi dùng năng lực soi chiếu trong bóng tối",',
      '    "analysis": "Ai đáng ngờ nhất hoặc ai cần xác minh thân phận nhất để xoay chuyển cục diện ngày mai",',
      '    "intent": "Mục tiêu chiến thuật của lượt soi đêm nay"',
      '  },',
      '  "target": "Tên chính xác 1 người trong danh sách",',
      '  "messageToGm": "Câu nhắn riêng ngắn gọn gửi Quản trò (1-2 câu)"',
      '}'
    ].join('\n');

    const res = await this.aiClient.generateJSON({
      systemPrompt,
      userPrompt,
      cognitiveProfileId: player.cognitiveProfile,
      overrideThinkingBudget: player.mentalState === 'AWAKENED' ? 2048 : null,
      mockContext: {
        type: 'NIGHT_SEER',
        playerName: player.name,
        alivePlayers: alive,
        dayNumber: this.dayNumber
      },
      signal
    });

    this._recordUsage(res);

    const target = chooseNightTarget(res.data?.seerTarget || res.data?.target, validTargets);

    const seerResult = target && target.role === 'WEREWOLF' ? 'WEREWOLF' : 'NOT_WEREWOLF';
    const messageToGm = (res.data && res.data.messageToGm)
      ? String(res.data.messageToGm).trim()
      : `Quản trò, đêm nay tôi muốn soi ${target ? target.name : 'không ai'}.`;

    this.currentNight.seerDone = true;
    this.currentNight.seerTargetId = target ? target.id : null;
    this.currentNight.seerResult = target ? seerResult : null;

    if (target) {
      if (!Array.isArray(this.seerHistory)) this.seerHistory = [];
      this.seerHistory.push({
        nightNumber: this.dayNumber,
        targetId: target.id,
        targetName: target.name,
        result: seerResult
      });
    }

    const dm = this._addPrivateDm({
      role: 'SEER',
      playerId: player.id,
      playerName: player.name,
      cognitiveProfile: player.cognitiveProfile,
      modelUsed: res.modelUsed || '',
      direction: 'AI_TO_GM',
      content: messageToGm,
      thought: (res.thought || '').trim(),
      thoughtDetail: res.thoughtDetail || null,
      actionData: {
        action: 'SEER',
        targetId: target?.id || null,
        targetName: target?.name || null,
        result: seerResult
      }
    });

    if (target) {
      const verdictText = seerResult === 'WEREWOLF'
        ? `🔮 KẾT QUẢ SOI ĐÊM ${this.dayNumber}: ${target.name} CHÍNH LÀ MA SÓI! 🐺`
        : `🔮 KẾT QUẢ SOI ĐÊM ${this.dayNumber}: ${target.name} KHÔNG PHẢI MA SÓI. ✅`;
      this._addPrivateDm({
        role: 'SEER',
        playerId: player.id,
        playerName: player.name,
        direction: 'GM_TO_AI',
        content: verdictText
      });
    }

    return { skipped: false, dm, snapshot: this.getSnapshot() };
  }

  async _runGuardNight(player, alive, gmCustomPrompt, signal) {
    const allowedTargets = alive.filter((p) => p.id !== this.guardState.lastProtectedId);
    const forbiddenPlayer = this.guardState.lastProtectedId ? this.getPlayerById(this.guardState.lastProtectedId) : null;

    const gmMessage = (gmCustomPrompt && gmCustomPrompt.trim()) || (
      forbiddenPlayer
        ? `Đêm ${this.dayNumber} rồi ${player.name} (Bảo vệ). Đêm nay bạn muốn bảo vệ ai? (Lưu ý: không được bảo vệ lại ${forbiddenPlayer.name} vì đêm trước đã chọn).`
        : `Đêm ${this.dayNumber} rồi ${player.name} (Bảo vệ). Đêm nay bạn muốn bảo vệ ai?`
    );

    this._addPrivateDm({
      role: 'GUARD',
      playerId: player.id,
      playerName: player.name,
      direction: 'GM_TO_AI',
      content: gmMessage
    });

    const systemPrompt = this._buildPlayerSystemPrompt(player);
    const userPrompt = [
      `Hiện tại là: BAN ĐÊM — ĐÊM ${this.dayNumber}. Đây là kênh NHẮN RIÊNG giữa bạn (Bảo vệ) và Quản trò.`,
      this._buildRosterText(),
      '',
      'TÓM TẮT CÁC NGÀY TRƯỚC:',
      this._buildLongTermSummaryText(),
      '',
      'LỊCH SỬ BAN NGÀY GẦN ĐÂY:',
      this._buildPublicHistoryText(18),
      '',
      `TIN NHẮN QUẢN TRÒ: "${gmMessage}"`,
      `Danh sách hợp lệ để bảo vệ đêm nay: ${allowedTargets.map((p) => p.name).join(', ')}`,
      'Trả về JSON:',
      '{',
      '  "thought": {',
      '    "emotion": "Cảm xúc trong bóng tối lúc này",',
      '    "analysis": "Phân tích xem Ma Sói khả năng cao sẽ giết ai đêm nay",',
      '    "intent": "Lý do chốt người bảo vệ này"',
      '  },',
      '  "target": "Tên chính xác 1 người trong danh sách hợp lệ",',
      '  "messageToGm": "Câu nhắn riêng ngắn gọn gửi Quản trò (1-2 câu)"',
      '}'
    ].join('\n');

    const res = await this.aiClient.generateJSON({
      systemPrompt,
      userPrompt,
      cognitiveProfileId: player.cognitiveProfile,
      mockContext: {
        type: 'NIGHT_GUARD',
        playerName: player.name,
        alivePlayers: alive,
        allowedTargets: allowedTargets.map((p) => p.name),
        dayNumber: this.dayNumber
      },
      signal
    });

    this._recordUsage(res);

    const target = chooseNightTarget(res.data?.target, allowedTargets);

    const messageToGm = (res.data && res.data.messageToGm)
      ? String(res.data.messageToGm).trim()
      : `Quản trò, đêm nay tôi muốn bảo vệ ${target ? target.name : 'không ai'}.`;

    this.currentNight.guardDone = true;
    this.currentNight.guardTargetId = target ? target.id : null;

    const dm = this._addPrivateDm({
      role: 'GUARD',
      playerId: player.id,
      playerName: player.name,
      cognitiveProfile: player.cognitiveProfile,
      modelUsed: res.modelUsed || '',
      direction: 'AI_TO_GM',
      content: messageToGm,
      thought: (res.thought || '').trim(),
      thoughtDetail: res.thoughtDetail || null,
      actionData: { action: 'PROTECT', targetId: target?.id || null, targetName: target?.name || null }
    });

    return { skipped: false, dm, snapshot: this.getSnapshot() };
  }

  async _runWolfNight(alive, gmCustomPrompt, signal) {
    const proposals = [];
    for (const wolf of this.getAlivePlayersByRole('WEREWOLF')) {
      const discussion = proposals.map(({ dm }) => `${dm.playerName}: ${dm.content}`).join('\n');
      proposals.push(await this._wolfProposal(wolf, alive, gmCustomPrompt, signal, discussion));
    }
    const votes = new Map();
    for (const proposal of proposals) {
      const id = proposal.target?.id;
      if (!votes.has(id)) votes.set(id, []);
      votes.get(id).push(proposal);
    }
    const groups = [...votes.values()];
    const most = Math.max(...groups.map(group => group.length));
    const tied = groups.filter(group => group.length === most);
    const winners = tied[Math.floor(Math.random() * tied.length)];
    const { target, plantedClue, res } = winners[Math.floor(Math.random() * winners.length)];
    const validTargets = alive.filter(p => p.role !== 'WEREWOLF');
    this.wolfFramePlan = null;
    this.currentNight.wolfDone = true;
    this.currentNight.wolfTargetId = target ? target.id : null;
    this.currentNight.wolfPlantedClue = plantedClue;
    this.currentNight.wolfVictimRoomId = target ? target.roomId : null;

    // Save Werewolf's private framing plan for tomorrow
    const rawFrameTarget = (res.data && typeof res.data.frameTarget === 'string') ? res.data.frameTarget.trim() : '';
    const rawFramePlan = (res.data && typeof res.data.framePlan === 'string') ? res.data.framePlan.trim() : '';
    if (rawFrameTarget || rawFramePlan) {
      const frameCandidates = validTargets.filter((p) => !target || p.id !== target.id);
      const framedPlayer = resolvePlayerByName(rawFrameTarget, frameCandidates.length > 0 ? frameCandidates : validTargets);
      this.wolfFramePlan = {
        targetId: framedPlayer ? framedPlayer.id : null,
        targetName: framedPlayer ? framedPlayer.name : rawFrameTarget,
        plan: rawFramePlan.slice(0, 220),
        nightNumber: this.dayNumber
      };
    }

    const dm = this._addPrivateDm({
      role: 'WEREWOLF', playerName: 'Bầy Sói', direction: 'AI_TO_GM',
      actionData: { action: 'KILL', targetId: target?.id, targetName: target?.name, plantedClue },
      content: `Chốt mục tiêu: ${target?.name || 'Không có'} (${most}/${proposals.length} phiếu).${tied.length > 1 ? ' Bốc thăm khi hòa.' : ''}`
    });
    return { skipped: false, dm, snapshot: this.getSnapshot() };
  }

  async _wolfProposal(player, alive, gmCustomPrompt, signal, discussion) {
    const aliveWolves = this.getAlivePlayersByRole('WEREWOLF');
    const validTargets = alive.filter(p => p.role !== 'WEREWOLF');
    const partnerNames = aliveWolves.filter((w) => w.id !== player.id).map((w) => w.name);

    const gmMessage = (gmCustomPrompt && gmCustomPrompt.trim()) || (
      partnerNames.length > 0
        ? `Đêm ${this.dayNumber} rồi ${player.name} (Ma Sói — đồng đội: ${partnerNames.join(', ')}). Đêm nay phe Sói muốn sát hại ai và gài manh mối giả gì tại hiện trường?`
        : `Đêm ${this.dayNumber} rồi ${player.name} (Ma Sói). Đêm nay bạn muốn sát hại ai và gài manh mối giả gì tại hiện trường?`
    );

    this._addPrivateDm({
      role: 'WEREWOLF',
      playerId: player.id,
      playerName: player.name,
      direction: 'GM_TO_AI',
      content: gmMessage
    });

    const systemPrompt = this._buildPlayerSystemPrompt(player);
    const userPrompt = [
      `Hiện tại là: BAN ĐÊM — ĐÊM ${this.dayNumber}. Đây là kênh NHẮN RIÊNG giữa bạn (Ma Sói) và Quản trò.`,
      this._buildRosterText(),
      '',
      'TÓM TẮT CÁC NGÀY TRƯỚC:',
      this._buildLongTermSummaryText(),
      '',
      'LỊCH SỬ BAN NGÀY GẦN ĐÂY:',
      this._buildPublicHistoryText(18, 'HALL'),
      '',
      `TIN NHẮN QUẢN TRÒ: "${gmMessage}"`,
      `Phòng riêng bầy Sói. Hãy cân nhắc hoặc phản biện đề xuất trước đó: ${discussion || 'Bạn phát biểu đầu tiên.'}`,
      `Danh sách nạn nhân có thể sát hại: ${validTargets.map((p) => p.name).join(', ')}`,
      'Trả về JSON:',
      '{',
      '  "thought": {',
      '    "emotion": "Tâm trạng khi phải ra tay giết người để sống sót",',
      '    "analysis": "Ai nguy hiểm nhất cho bạn ngày mai và ít khả năng được Bảo vệ",',
      '    "intent": "Mục đích chiến thuật của vụ sát hại và manh mối giả đêm nay"',
      '  },',
      '  "target": "Tên chính xác 1 người trong danh sách nạn nhân",',
      '  "frameTarget": "Tùy chọn: Tên 1 người còn sống bạn định đổ tội/gài bẫy vào sáng mai (hoặc chuỗi rỗng)",',
      '  "framePlan": "Tùy chọn: 1 câu ngắn mô tả cách bạn sẽ hướng nghi ngờ sang người đó vào sáng mai",',
      '  "plantedClue": "1 manh mối giả ngắn (1 câu) bạn cố tình để lại tại phòng nạn nhân để đánh lạc hướng cuộc điều tra sáng mai",',
      '  "messageToGm": "Câu nhắn riêng gửi Quản trò (1-2 câu)"',
      '}'
    ].join('\n');

    const res = await this.aiClient.generateJSON({
      systemPrompt,
      userPrompt,
      cognitiveProfileId: player.cognitiveProfile,
      overrideThinkingBudget: player.mentalState === 'AWAKENED' ? 2048 : null,
      mockContext: {
        type: 'NIGHT_WEREWOLF',
        playerName: player.name,
        alivePlayers: validTargets,
        dayNumber: this.dayNumber
      },
      signal
    });

    this._recordUsage(res);

    const target = chooseNightTarget(res.data?.target, validTargets);

    const messageToGm = (res.data && res.data.messageToGm)
      ? String(res.data.messageToGm).trim()
      : `Quản trò, đêm nay tôi chọn sát hại ${target ? target.name : 'không ai'}.`;

    const plantedClue = (res.data && typeof res.data.plantedClue === 'string')
      ? res.data.plantedClue.trim().slice(0, 220)
      : '';

    const dm = this._addPrivateDm({
      role: 'WEREWOLF',
      playerId: player.id,
      playerName: player.name,
      cognitiveProfile: player.cognitiveProfile,
      modelUsed: res.modelUsed || '',
      direction: 'AI_TO_GM',
      content: `[Đề xuất: ${target?.name || "Bỏ qua"}] ${messageToGm}`,
      thought: (res.thought || '').trim(),
      thoughtDetail: res.thoughtDetail || null,
      actionData: {
        action: 'PROPOSE_KILL',
        targetId: target?.id || null,
        targetName: target?.name || null,
        plantedClue
      }
    });

    return { target, plantedClue, res, dm };
  }

  async _runWitchNight(player, alive, gmCustomPrompt, signal) {
    const bittenPlayer = this.currentNight.wolfTargetId ? this.getPlayerById(this.currentNight.wolfTargetId) : null;
    const poisonCandidates = alive.filter((p) => p.id !== player.id);

    const canHeal = this.witchState.hasHeal && bittenPlayer &&
      (bittenPlayer.id !== player.id || this.aiClient.getConfig?.()?.allowWitchSelfHeal !== false);
    const potionStatus = `Bình Cứu: ${this.witchState.hasHeal ? 'CÒN' : 'HẾT'} | Bình Độc: ${this.witchState.hasPoison ? 'CÒN' : 'HẾT'}`;
    const bittenInfo = bittenPlayer
      ? `Đêm nay người bị Ma Sói tấn công là: ${bittenPlayer.name}.`
      : 'Đêm nay chưa ghi nhận ai bị Ma Sói tấn công.';

    const gmMessage = (gmCustomPrompt && gmCustomPrompt.trim()) ||
      `Đêm ${this.dayNumber} rồi ${player.name} (Phù thủy). ${bittenInfo} (${potionStatus}). Bạn có muốn dùng bình Cứu hay bình Độc không?`;

    this._addPrivateDm({
      role: 'WITCH',
      playerId: player.id,
      playerName: player.name,
      direction: 'GM_TO_AI',
      content: gmMessage
    });

    const systemPrompt = this._buildPlayerSystemPrompt(player);
    const userPrompt = [
      `Hiện tại là: BAN ĐÊM — ĐÊM ${this.dayNumber}. Đây là kênh NHẮN RIÊNG giữa bạn (Phù thủy) và Quản trò.`,
      this._buildRosterText(),
      '',
      'TÓM TẮT CÁC NGÀY TRƯỚC:',
      this._buildLongTermSummaryText(),
      '',
      'LỊCH SỬ BAN NGÀY GẦN ĐÂY:',
      this._buildPublicHistoryText(18),
      '',
      `TIN NHẮN QUẢN TRÒ: "${gmMessage}"`,
      'Chỉ được dùng một bình mỗi đêm.',
      canHeal ? 'Có thể cứu nạn nhân.' : 'Đêm nay bạn không thể dùng bình cứu.',
      `Trạng thái thuốc của bạn: ${potionStatus}.`,
      `Nếu dùng bình Độc, bạn có thể chọn 1 trong: ${poisonCandidates.map((p) => p.name).join(', ')}`,
      'Trả về JSON:',
      '{',
      '  "thought": {',
      '    "emotion": "Tâm trạng khi nắm quyền cứu hoặc giết trong tay",',
      '    "analysis": "Đánh giá xem có nên cứu nạn nhân hoặc đầu độc kẻ tình nghi không",',
      '    "intent": "Tính toán giữ hay dùng thuốc cho lợi ích sống sót"',
      '  },',
      '  "useHeal": true hoặc false,',
      '  "usePoison": true hoặc false,',
      '  "poisonTarget": "Tên chính xác người bị đầu độc nếu usePoison=true, ngược lại để chuỗi rỗng",',
      '  "messageToGm": "Câu nhắn riêng ngắn gọn gửi Quản trò (1-2 câu)"',
      '}'
    ].join('\n');

    const res = await this.aiClient.generateJSON({
      systemPrompt,
      userPrompt,
      cognitiveProfileId: player.cognitiveProfile,
      mockContext: {
        type: 'NIGHT_WITCH',
        playerName: player.name,
        alivePlayers: alive,
        bittenTarget: bittenPlayer ? bittenPlayer.name : null,
        hasHeal: this.witchState.hasHeal,
        hasPoison: this.witchState.hasPoison,
        dayNumber: this.dayNumber
      },
      signal
    });

    this._recordUsage(res);

    const useHeal = Boolean(canHeal && res.data?.useHeal === true);
    const poisonTarget = !useHeal && this.witchState.hasPoison && res.data?.usePoison === true
      ? resolvePlayerByName(res.data.poisonTarget, poisonCandidates) : null;
    const usePoison = Boolean(poisonTarget);
    let fallbackMsg = 'Quản trò, đêm nay tôi không dùng bình thuốc nào.';
    if (useHeal) {
      fallbackMsg = `Quản trò, tôi dùng bình Cứu để cứu ${bittenPlayer.name} đêm nay.`;
    } else if (usePoison && poisonTarget) {
      fallbackMsg = `Quản trò, tôi dùng bình Độc lên ${poisonTarget.name} đêm nay.`;
    }

    const messageToGm = res.data?.messageToGm && Boolean(res.data.useHeal) === useHeal &&
      Boolean(res.data.usePoison) === usePoison ? String(res.data.messageToGm).trim() : fallbackMsg;

    this.currentNight.witchDone = true;
    this.currentNight.witchHealUsed = useHeal;
    this.currentNight.witchPoisonTargetId = poisonTarget ? poisonTarget.id : null;

    const dm = this._addPrivateDm({
      role: 'WITCH',
      playerId: player.id,
      playerName: player.name,
      cognitiveProfile: player.cognitiveProfile,
      modelUsed: res.modelUsed || '',
      direction: 'AI_TO_GM',
      content: messageToGm,
      thought: (res.thought || '').trim(),
      thoughtDetail: res.thoughtDetail || null,
      actionData: {
        action: 'WITCH',
        useHeal,
        usePoison,
        poisonTargetId: poisonTarget?.id || null,
        poisonTargetName: poisonTarget?.name || null
      }
    });

    return { skipped: false, dm, snapshot: this.getSnapshot() };
  }

  computeNightOutcome() {
    const n = this.currentNight;
    const guardTarget = n.guardTargetId ? this.getPlayerById(n.guardTargetId) : null;
    const wolfTarget = n.wolfTargetId ? this.getPlayerById(n.wolfTargetId) : null;
    const poisonTarget = n.witchPoisonTargetId ? this.getPlayerById(n.witchPoisonTargetId) : null;

    const savedByGuard = Boolean(wolfTarget && guardTarget && wolfTarget.id === guardTarget.id);
    const savedByWitch = Boolean(wolfTarget && n.witchHealUsed);

    const deaths = [];
    if (wolfTarget && wolfTarget.alive && !savedByGuard && !savedByWitch) {
      deaths.push({ playerId: wolfTarget.id, playerName: wolfTarget.name, reason: 'Bị Ma Sói sát hại' });
    }
    if (poisonTarget && poisonTarget.alive && !deaths.some((d) => d.playerId === poisonTarget.id)) {
      deaths.push({ playerId: poisonTarget.id, playerName: poisonTarget.name, reason: 'Bị Phù thủy đầu độc' });
    }

    return {
      guardTargetName: guardTarget ? guardTarget.name : null,
      wolfTargetName: wolfTarget ? wolfTarget.name : null,
      witchHealUsed: n.witchHealUsed,
      poisonTargetName: poisonTarget ? poisonTarget.name : null,
      savedByGuard,
      savedByWitch,
      deaths
    };
  }

  resolveNightAndStartDay(customDeathIds = null, customAnnouncement = null) {
    if (this.phase !== 'NIGHT') {
      throw new Error('Hiện không ở trạng thái ban Đêm.');
    }

    const outcome = this.computeNightOutcome();
    const resolvedNightNum = this.dayNumber;

    this.guardState.lastProtectedId = this.currentNight.guardTargetId || null;
    if (this.currentNight.witchHealUsed) this.witchState.hasHeal = false;
    if (this.currentNight.witchPoisonTargetId) this.witchState.hasPoison = false;

    const deathsToApply = Array.isArray(customDeathIds)
      ? customDeathIds.map((id) => {
          const p = this.getPlayerById(id);
          const match = outcome.deaths.find((d) => d.playerId === id);
          return p ? { playerId: p.id, playerName: p.name, reason: match ? match.reason : 'Chết trong đêm' } : null;
        }).filter(Boolean)
      : outcome.deaths;

    const appliedDeaths = [];
    for (const d of deathsToApply) {
      const p = this.getPlayerById(d.playerId);
      if (p && p.alive) {
        p.alive = false;
        p.deathReason = d.reason;
        p.diedOnDay = resolvedNightNum;
        appliedDeaths.push(p);
        // Players who trusted the deceased get a stress shock
        for (const survivor of this.getAlivePlayers()) {
          const trustScore = (this.trustMatrix[survivor.id] && this.trustMatrix[survivor.id][p.id]) || 0;
          if (trustScore >= 20) this._adjustStress(survivor.id, 18);
        }
      }
    }

    // Slight overnight stress recovery if peaceful
    if (deathsToApply.length === 0) {
      for (const survivor of this.getAlivePlayers()) {
        this._adjustStress(survivor.id, -8);
      }
    }

    if (deathsToApply.length === 0) {
      this.daySummaries.push(`Đêm ${resolvedNightNum} — Đêm bình yên, không ai tử vong.`);
    } else {
      this.daySummaries.push(`Đêm ${resolvedNightNum} — Tử vong: ${deathsToApply.map((d) => d.playerName).join(', ')}.`);
    }

    this.currentNight.resolved = true;
    this.dayNumber += 1;
    this.phase = 'DAY';
    this.timeSlot = 'MORNING';
    this.spokenCountToday = {};
    this.lastSpeakerId = null;
    this.lastSpeakerByRoom = {};
    this.lastMentionedIds = [];
    this.pendingGmReaction = null;

    // #2 Crime Scene & Planted Clues when at least 1 player died to Werewolf
    const wolfVictim = appliedDeaths.find((p) => p.deathReason === 'Bị Ma Sói sát hại') || null;
    if (wolfVictim) {
      const crimeRoomId = this.currentNight.wolfVictimRoomId || wolfVictim.roomId;
      const crimeRoom = FACILITY_ROOMS[crimeRoomId] || FACILITY_ROOMS.HALL;
      const neighborId = (crimeRoom.neighbors && crimeRoom.neighbors.length > 0)
        ? crimeRoom.neighbors[Math.floor(Math.random() * crimeRoom.neighbors.length)]
        : 'HALL';
      const neighborRoom = FACILITY_ROOMS[neighborId] || FACILITY_ROOMS.HALL;
      const realClue = `Thi thể ${wolfVictim.name} được phát hiện trong phòng ngủ riêng tại ${crimeRoom.name} vào rạng sáng; có vết cạy ổ khóa và dấu chân hướng về phía ${neighborRoom.name}.`;
      const plantedClue = (this.currentNight.wolfPlantedClue || '').trim()
        || `Một mẩu vải tối màu và vết xước lạ bị cố tình để lại ngay gần cửa ${crimeRoom.name}.`;

      this.activeCrimeScene = {
        dayNumber: this.dayNumber,
        roomId: crimeRoomId,
        roomName: crimeRoom.name,
        victimId: wolfVictim.id,
        victimName: wolfVictim.name,
        realClue,
        plantedClue
      };
    } else {
      this.activeCrimeScene = null;
    }

    let announcement = (customAnnouncement || '').trim();
    if (!announcement) {
      if (deathsToApply.length === 0) {
        announcement = `☀️ TRỜI SÁNG — NGÀY ${this.dayNumber} (🌅 Buổi Sáng)! Đêm qua không có ai chết. Mọi người tản ra các phòng để tiếp tục điều tra!`;
      } else {
        const names = deathsToApply.map((d) => d.playerName).join(', ');
        announcement = `☀️ TRỜI SÁNG — NGÀY ${this.dayNumber} (🌅 Buổi Sáng)! Đêm qua, ${names} đã tử vong. Mọi người tản ra các phòng kiểm tra hiện trường!`;
      }
    }

    const annMsg = this._addPublicMessage({
      type: 'SYSTEM',
      roomId: 'HALL',
      timeSlot: 'MORNING',
      content: announcement
    });

    if (this.activeCrimeScene) {
      const cs = this.activeCrimeScene;
      const csMsg = this._addPublicMessage({
        type: 'CRIME_SCENE',
        roomId: cs.roomId,
        timeSlot: 'MORNING',
        crimeScene: { ...cs },
        content: `🔍 HIỆN TRƯỜNG ÁN MẠNG TẠI ${cs.roomName.toUpperCase()} — Nạn nhân: ${cs.victimName}\n• Manh mối 1: ${cs.realClue}\n• Manh mối 2: ${cs.plantedClue}`
      });
      this._addFact(`Ngày ${this.dayNumber} Hiện trường (${cs.roomName}): ${cs.victimName} tử vong. Manh mối ghi nhận: "${cs.realClue}" & "${cs.plantedClue}".`);
      this._addTimelineEvent({
        kind: 'CRIME_SCENE',
        title: `Hiện trường: ${cs.roomName} (${cs.victimName})`,
        detail: `${cs.realClue} | ${cs.plantedClue}`,
        msgId: csMsg.id,
        playerIds: [cs.victimId]
      });
    }

    let firstElimMsgId = null;
    for (const deadPlayer of appliedDeaths) {
      const eMsg = this._addPublicMessage({
        type: 'ELIMINATION',
        roomId: 'HALL',
        timeSlot: 'MORNING',
        playerId: deadPlayer.id,
        playerName: deadPlayer.name,
        seat: deadPlayer.seat,
        role: deadPlayer.role,
        occupation: deadPlayer.occupation,
        deathReason: deadPlayer.deathReason,
        diedOnDay: deadPlayer.diedOnDay,
        content: `💀 ${deadPlayer.name} (Ghế ${deadPlayer.seat}) đã tử vong trong Đêm ${resolvedNightNum} (${deadPlayer.deathReason}).`
      });
      if (!firstElimMsgId) firstElimMsgId = eMsg.id;

      // HUNTER night death revenge shot trigger!
      if (deadPlayer.role === 'HUNTER' && deadPlayer.id !== this.currentNight.witchPoisonTargetId && this.getAlivePlayers().length > 0) {
        this.pendingHunterShot = {
          hunterId: deadPlayer.id,
          hunterName: deadPlayer.name,
          triggerReason: deadPlayer.deathReason
        };
        this._addPublicMessage({
          type: 'SYSTEM',
          roomId: 'HALL',
          timeSlot: 'MORNING',
          content: `🔫 THỢ SĂN CẬN TỬ: ${deadPlayer.name} là Thợ săn! Dù bị hạ gục trong Đêm ${resolvedNightNum}, họ vẫn kịp rút súng để bắn hạ 1 người còn sống!`
        });
      }
    }

    // Distribute surviving players across the 6 rooms for MORNING exploration
    this.distributePlayersToRooms();

    if (appliedDeaths.length === 0) {
      this._addFact(`Đêm ${resolvedNightNum}: Đêm bình yên, không ai tử vong.`);
      this._addTimelineEvent({
        kind: 'PEACEFUL_NIGHT',
        dayNumber: resolvedNightNum,
        phase: 'NIGHT',
        title: `Đêm ${resolvedNightNum} bình yên`,
        detail: 'Không có ai tử vong trong đêm.',
        msgId: annMsg.id,
        playerIds: []
      });
    } else {
      const deadNames = appliedDeaths.map((p) => p.name).join(', ');
      this._addFact(`Đêm ${resolvedNightNum}: ${deadNames} tử vong trong đêm.`);
      this._addTimelineEvent({
        kind: 'NIGHT_DEATH',
        dayNumber: resolvedNightNum,
        phase: 'NIGHT',
        title: `Tử vong Đêm ${resolvedNightNum}: ${deadNames}`,
        detail: appliedDeaths.map((p) => `${p.name} (${p.deathReason})`).join('; '),
        msgId: firstElimMsgId || annMsg.id,
        playerIds: appliedDeaths.map((p) => p.id)
      });
    }

    this._checkWinCondition();
    return this.getSnapshot();
  }

  /**
   * Execute pending Hunter revenge shot when Hunter dies (by lynch or night kill).
   */
  async runHunterShot(signal = null) {
    if (!this.pendingHunterShot) {
      throw new Error('Hiện không có phát súng Thợ săn nào đang chờ kích hoạt.');
    }
    const hunter = this.getPlayerById(this.pendingHunterShot.hunterId);
    const alive = this.getAlivePlayers();
    if (!hunter || alive.length === 0) {
      this.pendingHunterShot = null;
      this._checkWinCondition();
      return { target: null, message: null, snapshot: this.getSnapshot() };
    }

    const systemPrompt = this._buildPlayerSystemPrompt(hunter);
    const userPrompt = [
      `PHÁT SÚNG CUỐI CÙNG CỦA THỢ SĂN — NGÀY ${this.dayNumber}:`,
      `Bạn (${hunter.name} — Thợ săn) vừa gục ngã (${this.pendingHunterShot.triggerReason}). Trước khi tắt thở, bạn được quyền nổ súng kéo theo ĐÚNG 1 người còn sống chết cùng!`,
      this._buildRosterText(),
      '',
      'GHI CHÚ BÍ MẬT CỦA RIÊNG BẠN:',
      this._buildPlayerSecretMemory(hunter),
      '',
      'LỊCH SỬ GẦN ĐÂY:',
      this._buildPublicHistoryText(18, 'HALL'),
      '',
      `Chọn 1 mục tiêu để nổ súng từ danh sách người còn sống: ${alive.map((p) => p.name).join(', ')}`,
      'Trả về JSON:',
      '{',
      '  "thought": { "emotion": "...", "analysis": "...", "intent": "..." },',
      '  "target": "Tên chính xác 1 người còn sống",',
      '  "speech": "Lời tuyên bố cuối cùng khi bóp cò (1–2 câu)"',
      '}'
    ].join('\n');

    const res = await this.aiClient.generateJSON({
      systemPrompt,
      userPrompt,
      cognitiveProfileId: hunter.cognitiveProfile,
      overrideThinkingBudget: hunter.mentalState === 'AWAKENED' ? 2048 : null,
      mockContext: {
        type: 'HUNTER_SHOT',
        playerName: hunter.name,
        alivePlayers: alive,
        dayNumber: this.dayNumber
      },
      signal
    });

    this._recordUsage(res);

    let target = resolvePlayerByName(res.data && (res.data.hunterTarget || res.data.target), alive);
    if (!target) target = alive[0];

    const hunterSpeech = (res.data && res.data.speech)
      ? String(res.data.speech).trim()
      : `${target.name}, nếu tao phải chết thì mày cũng xuống mồ cùng tao đi!`;

    target.alive = false;
    target.deathReason = `Trúng đạn của Thợ săn (${hunter.name})`;
    target.diedOnDay = this.dayNumber;
    this.pendingHunterShot = null;

    const elimMsg = this._addPublicMessage({
      type: 'ELIMINATION',
      roomId: 'HALL',
      playerId: target.id,
      playerName: target.name,
      seat: target.seat,
      role: target.role,
      occupation: target.occupation,
      deathReason: target.deathReason,
      diedOnDay: target.diedOnDay,
      hunterId: hunter.id,
      hunterName: hunter.name,
      hunterSpeech,
      thought: (res.thought || '').trim(),
      thoughtDetail: res.thoughtDetail || null,
      content: `🔫 ĐOÀNG! Thợ săn ${hunter.name} nổ phát súng cuối cùng: "${hunterSpeech}" — ${target.name} (Ghế ${target.seat}) đã gục ngã ngay tại chỗ!`
    });

    this.daySummaries.push(`Ngày ${this.dayNumber} — Thợ săn ${hunter.name} kéo theo ${target.name} chết cùng.`);
    this._addFact(`Ngày ${this.dayNumber}: Thợ săn ${hunter.name} nổ súng bắn hạ ${target.name}.`);
    this._addTimelineEvent({
      kind: 'HUNTER_SHOT',
      title: `Thợ săn ${hunter.name} bắn hạ ${target.name}`,
      detail: hunterSpeech.slice(0, 140),
      msgId: elimMsg.id,
      playerIds: [hunter.id, target.id]
    });

    this._checkWinCondition();
    return { target, message: elimMsg, snapshot: this.getSnapshot() };
  }

  togglePlayerAlive(playerId, reason = 'Quản trò điều chỉnh') {
    const p = this.getPlayerById(playerId);
    if (!p) return this.getSnapshot();
    if (p.alive) {
      p.alive = false;
      p.deathReason = reason;
      p.diedOnDay = this.dayNumber;
      this._addPublicMessage({
        type: 'SYSTEM',
        content: `⚠️ Quản trò đánh dấu ${p.name} đã bị loại (${reason}).`
      });
    } else {
      p.alive = true;
      p.deathReason = null;
      p.diedOnDay = null;
      this._addPublicMessage({
        type: 'SYSTEM',
        content: `✨ Quản trò hồi sinh ${p.name} trở lại ván đấu.`
      });
    }
    this._checkWinCondition();
    return this.getSnapshot();
  }

  _checkWinCondition() {
    if (!this.rulesAnnounced) return false;
    if (this.winner === 'JESTER') return true;
    const alive = this.getAlivePlayers();
    const aliveWolves = alive.filter((p) => p.role === 'WEREWOLF');
    const aliveNonWolves = alive.filter((p) => p.role !== 'WEREWOLF');

    if (aliveWolves.length === 0) {
      this.phase = 'ENDED';
      this.winner = 'VILLAGER';
      this.winReason = 'Ma Sói đã bị tiêu diệt! Những người phe Dân còn sống đã sống sót rời khỏi khu cơ sở!';
      const endMsg = this._addPublicMessage({
        type: 'SYSTEM',
        roomId: 'HALL',
        content: `🏆 KẾT THÚC VÁN ĐẤU: ${this.winReason}`
      });
      this._addFact(`Kết thúc: ${this.winReason}`);
      this._addTimelineEvent({
        kind: 'END',
        title: 'Phe Dân chiến thắng',
        detail: this.winReason,
        msgId: endMsg.id,
        playerIds: alive.map((p) => p.id)
      });
      return true;
    }

    // If a Hunter revenge shot is pending, let the Hunter fire before declaring Wolf parity victory!
    if (this.pendingHunterShot && alive.length > 0) {
      return false;
    }

    if (aliveWolves.length >= aliveNonWolves.length) {
      this.phase = 'ENDED';
      this.winner = 'WOLF';
      this.winReason = 'Số Ma Sói đã ngang bằng phe còn lại! Ma Sói giành chiến thắng tuyệt đối!';
      const endMsg = this._addPublicMessage({
        type: 'SYSTEM',
        roomId: 'HALL',
        content: `🐺 KẾT THÚC VÁN ĐẤU: ${this.winReason}`
      });
      this._addFact(`Kết thúc: ${this.winReason}`);
      this._addTimelineEvent({
        kind: 'END',
        title: 'Ma Sói chiến thắng',
        detail: this.winReason,
        msgId: endMsg.id,
        playerIds: alive.map((p) => p.id)
      });
      return true;
    }

    return false;
  }

  _computeDuelAudienceSupport(playerAId, playerBId) {
    const spectators = this.getAlivePlayers().filter((p) => p.id !== playerAId && p.id !== playerBId);
    if (spectators.length === 0) return { supportA: 50, supportB: 50 };
    let sumA = 0;
    let sumB = 0;
    for (const spec of spectators) {
      const row = this.trustMatrix[spec.id] || {};
      const tA = Number(row[playerAId]) || 0;
      const tB = Number(row[playerBId]) || 0;
      sumA += Math.max(5, 50 + tA);
      sumB += Math.max(5, 50 + tB);
    }
    const total = sumA + sumB;
    if (total <= 0) return { supportA: 50, supportB: 50 };
    const supportA = Math.max(5, Math.min(95, Math.round((sumA / total) * 100)));
    return { supportA, supportB: 100 - supportA };
  }

  /**
   * 1v1 Cross-Examination Duel between 2 alive players (4 rapid turns: A -> B -> A -> B).
   */
  async runCrossExamination(playerAId, playerBId, topic = null, onTurn = null, signal = null) {
    if (this.phase !== 'DAY' && this.phase !== 'PRE_GAME') {
      throw new Error('Chỉ có thể mở đối chất 1v1 trong giai đoạn Mở màn hoặc Ban Ngày.');
    }
    const playerA = this.getPlayerById(playerAId);
    const playerB = this.getPlayerById(playerBId);
    if (!playerA || !playerB || !playerA.alive || !playerB.alive || playerA.id === playerB.id) {
      throw new Error('Cần chọn 2 người chơi còn sống khác nhau để đối chất 1v1.');
    }

    const cleanTopic = (topic && String(topic).trim()) || 'Chất vấn trực diện để tìm ra kẻ đang nói dối';
    const duelId = makeId('duel');
    const initialSupport = this._computeDuelAudienceSupport(playerA.id, playerB.id);

    this.activeDuel = {
      id: duelId,
      dayNumber: this.dayNumber,
      playerAId: playerA.id,
      playerBId: playerB.id,
      playerAName: playerA.name,
      playerBName: playerB.name,
      topic: cleanTopic,
      turns: [],
      supportA: initialSupport.supportA,
      supportB: initialSupport.supportB
    };

    // High-pressure duel spikes stress on both fighters
    this._adjustStress(playerA.id, 10);
    this._adjustStress(playerB.id, 10);

    const schedule = [
      { speaker: playerA, opponent: playerB, roleLabel: 'Lượt 1/4 — Chất vấn mở màn' },
      { speaker: playerB, opponent: playerA, roleLabel: 'Lượt 2/4 — Phản bác & Phản công' },
      { speaker: playerA, opponent: playerB, roleLabel: 'Lượt 3/4 — Truy ép sát ván' },
      { speaker: playerB, opponent: playerA, roleLabel: 'Lượt 4/4 — Đáp trả chốt hạ' }
    ];

    let lastDuelMsgId = null;
    const duelFactLedgerBlock = this.rulesAnnounced ? this._buildFactLedgerBlock(10) : '';

    for (let i = 0; i < schedule.length; i++) {
      if (signal && signal.aborted) {
        const err = new Error('Duel aborted');
        err.name = 'AbortError';
        throw err;
      }
      const { speaker, opponent, roleLabel } = schedule[i];
      const duelTranscript = this.activeDuel.turns.length > 0
        ? this.activeDuel.turns.map((t, idx) => `Lượt ${idx + 1} [${t.speakerName}]: ${t.content}`).join('\n')
        : '(Chưa có lời đối chất nào — bạn mở màn trước)';

      const res = await this.aiClient.generateJSON({
        systemPrompt: this._buildPlayerSystemPrompt(speaker),
        userPrompt: [
          `ĐẤU TRƯỜNG ĐỐI CHẤT 1v1 (${roleLabel}) — NGÀY ${this.dayNumber}:`,
          `Bạn (${speaker.name}) đang đối chất tay đôi trực diện với ${opponent.name} trước sự chứng kiến của cả phòng!`,
          `Chủ đề đối chất: "${cleanTopic}"`,
          this._buildRosterText(),
          ...(duelFactLedgerBlock ? ['', duelFactLedgerBlock] : []),
          '',
          'GHI CHÚ BÍ MẬT CỦA RIÊNG BẠN:',
          this._buildPlayerSecretMemory(speaker),
          '',
          'DIỄN BIẾN ĐỐI CHẤT 1v1 VỪA RỒI:',
          duelTranscript,
          '',
          'LỊCH SỬ PHÒNG CHAT GẦN ĐÂY:',
          this._buildPublicHistoryText(12),
          '',
          `Hãy tung ra 1 đòn chất vấn hoặc phản biện thật sắc bén, dồn dập (1–3 câu) trực tiếp vào ${opponent.name}!`,
          'Trả về JSON:',
          '{',
          '  "thought": { "emotion": "...", "analysis": "...", "intent": "..." },',
          '  "speech": "Lời đối chất trực diện ngắn gọn, sắc bén (1–3 câu)",',
          '  "duelLean": 10 // Tùy chọn: mức độ bạn tin mình đang chiếm ưu thế (-20..+20)',
          '}'
        ].join('\n'),
        cognitiveProfileId: speaker.cognitiveProfile,
        mockContext: {
          type: 'DUEL_TURN',
          playerName: speaker.name,
          opponentName: opponent.name,
          turnIndex: i,
          topic: cleanTopic,
          alivePlayers: this.getAlivePlayers(),
          dayNumber: this.dayNumber
        },
        signal
      });

      this._recordUsage(res);

      const speech = (res.data && res.data.speech)
        ? String(res.data.speech).trim()
        : safeExtractSpeech(res.rawText, `${opponent.name}, đừng vòng vo nữa — trả lời thẳng vào câu hỏi đi!`);
      const thought = (res.thought || '').trim();
      const thoughtDetail = res.thoughtDetail || null;

      this._deriveMood(speaker, (thoughtDetail && thoughtDetail.emotion) || thought, false);

      // Cross-examination sharpens mutual suspicion
      this._updateTrust(speaker.id, opponent.id, -12);
      this._updateTrust(opponent.id, speaker.id, -8);

      const support = this._computeDuelAudienceSupport(playerA.id, playerB.id);
      this.activeDuel.supportA = support.supportA;
      this.activeDuel.supportB = support.supportB;

      this.activeDuel.turns.push({
        turnNumber: i + 1,
        speakerId: speaker.id,
        speakerName: speaker.name,
        seat: speaker.seat,
        role: speaker.role,
        opponentId: opponent.id,
        opponentName: opponent.name,
        content: speech,
        thought,
        thoughtDetail
      });

      const duelMsg = this._addPublicMessage({
        type: 'DUEL',
        duelId,
        playerId: speaker.id,
        playerName: speaker.name,
        seat: speaker.seat,
        role: speaker.role,
        cognitiveProfile: speaker.cognitiveProfile,
        modelUsed: res.modelUsed || '',
        opponentId: opponent.id,
        opponentName: opponent.name,
        content: speech,
        thought,
        thoughtDetail
      });
      lastDuelMsgId = duelMsg.id;

      if (typeof onTurn === 'function') {
        onTurn(this.getSnapshot());
      }
    }

    this._addFact(`Ngày ${this.dayNumber}: Đối chất 1v1 ${playerA.name} vs ${playerB.name} (${cleanTopic}) — đám đông nghiêng ${this.activeDuel.supportA}%/${this.activeDuel.supportB}%.`);
    this._addTimelineEvent({
      kind: 'DUEL',
      title: `Đối chất 1v1: ${playerA.name} vs ${playerB.name}`,
      detail: `${cleanTopic} (${this.activeDuel.supportA}% - ${this.activeDuel.supportB}%)`,
      msgId: lastDuelMsgId,
      playerIds: [playerA.id, playerB.id]
    });

    return { duel: JSON.parse(JSON.stringify(this.activeDuel)), snapshot: this.getSnapshot() };
  }

  /**
   * Secret daytime whisper between 2 alive players (strictly hidden from the other 8 players!).
   * Sender sends 1 short private message; recipient replies with 1 short private message.
   */
  async runSecretWhisper(fromId, toId, gmHint = null, signal = null) {
    if (this.phase !== 'DAY' && this.phase !== 'PRE_GAME') {
      throw new Error('Chỉ có thể thì thầm riêng trong giai đoạn Mở màn hoặc Ban Ngày.');
    }
    const sender = this.getPlayerById(fromId);
    const recipient = this.getPlayerById(toId);
    if (!sender || !recipient || !sender.alive || !recipient.alive || sender.id === recipient.id) {
      throw new Error('Cần chọn 2 người chơi còn sống khác nhau để thì thầm.');
    }

    const hintLine = (gmHint && gmHint.trim()) ? `\nGợi ý tình huống từ Quản trò: "${gmHint.trim()}"` : '';

    // 1. Sender whispers to Recipient
    const senderRes = await this.aiClient.generateJSON({
      systemPrompt: this._buildPlayerSystemPrompt(sender),
      userPrompt: [
        `KÊNH THÌ THẦM BÍ MẬT (NGÀY ${this.dayNumber}): Bạn (${sender.name}) đang lén nhắn riêng cho ${recipient.name}. 8 người còn lại TUYỆT ĐỐI KHÔNG THẤY tin nhắn này.`,
        this._buildRosterText(),
        'GHI CHÚ BÍ MẬT CỦA RIÊNG BẠN:',
        this._buildPlayerSecretMemory(sender),
        'LỊCH SỬ GẦN ĐÂY:',
        this._buildPublicHistoryText(14),
        hintLine,
        `Hãy nhắn 1 câu thì thầm ngắn gọn (1–2 câu) cho ${recipient.name} (rủ liên minh, dò xét, hoặc cảnh báo).`,
        'Trả về JSON:',
        '{',
        '  "thought": { "emotion": "...", "analysis": "...", "intent": "..." },',
        '  "message": "Câu thì thầm ngắn gọn (1–2 câu)"',
        '}'
      ].join('\n'),
      cognitiveProfileId: sender.cognitiveProfile,
      mockContext: {
        type: 'WHISPER_SEND',
        playerName: sender.name,
        recipientName: recipient.name,
        alivePlayers: this.getAlivePlayers(),
        dayNumber: this.dayNumber
      },
      signal
    });
    this._recordUsage(senderRes);

    const sendText = (senderRes.data && (senderRes.data.message || senderRes.data.speech))
      ? String(senderRes.data.message || senderRes.data.speech).trim()
      : `${recipient.name}, nói nhỏ thôi — bạn đang nghi ai nhất lúc này?`;

    const w1 = {
      id: makeId('wsp'),
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      dayNumber: this.dayNumber,
      fromId: sender.id,
      fromName: sender.name,
      toId: recipient.id,
      toName: recipient.name,
      role: sender.role,
      cognitiveProfile: sender.cognitiveProfile,
      content: sendText,
      thought: (senderRes.thought || '').trim(),
      thoughtDetail: senderRes.thoughtDetail || null
    };
    this.whispers.push(w1);
    this._addPublicMessage({
      type: 'WHISPER',
      playerId: sender.id,
      playerName: sender.name,
      targetId: recipient.id,
      targetName: recipient.name,
      role: sender.role,
      cognitiveProfile: sender.cognitiveProfile,
      modelUsed: senderRes.modelUsed || '',
      content: sendText,
      thought: w1.thought,
      thoughtDetail: w1.thoughtDetail
    });

    // 2. Recipient replies privately to Sender
    const replyRes = await this.aiClient.generateJSON({
      systemPrompt: this._buildPlayerSystemPrompt(recipient),
      userPrompt: [
        `KÊNH THÌ THẦM BÍ MẬT (NGÀY ${this.dayNumber}): ${sender.name} vừa lén nhắn riêng cho bạn (${recipient.name}): "${sendText}"`,
        `8 người còn lại TUYỆT ĐỐI KHÔNG THẤY cuộc trao đổi này.`,
        this._buildRosterText(),
        'GHI CHÚ BÍ MẬT CỦA RIÊNG BẠN:',
        this._buildPlayerSecretMemory(recipient),
        'Hãy đáp lại 1 câu thì thầm ngắn gọn (1–2 câu).',
        'Trả về JSON:',
        '{',
        '  "thought": { "emotion": "...", "analysis": "...", "intent": "..." },',
        '  "message": "Câu đáp lại ngắn gọn (1–2 câu)",',
        '  "trustDelta": 15 // Số dương nếu tin thêm, số âm nếu thấy đáng nghi',
        '}'
      ].join('\n'),
      cognitiveProfileId: recipient.cognitiveProfile,
      mockContext: {
        type: 'WHISPER_REPLY',
        playerName: recipient.name,
        senderName: sender.name,
        alivePlayers: this.getAlivePlayers(),
        dayNumber: this.dayNumber
      },
      signal
    });
    this._recordUsage(replyRes);

    const replyText = (replyRes.data && (replyRes.data.message || replyRes.data.speech))
      ? String(replyRes.data.message || replyRes.data.speech).trim()
      : `Tôi nghe rồi ${sender.name}, để xem diễn biến lát nữa thế nào đã.`;

    const delta = Number(replyRes.data && replyRes.data.trustDelta);
    this._updateTrust(recipient.id, sender.id, Number.isFinite(delta) && delta !== 0 ? Math.max(-40, Math.min(40, delta)) : 12);
    this._updateTrust(sender.id, recipient.id, 10);

    const w2 = {
      id: makeId('wsp'),
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      dayNumber: this.dayNumber,
      fromId: recipient.id,
      fromName: recipient.name,
      toId: sender.id,
      toName: sender.name,
      role: recipient.role,
      cognitiveProfile: recipient.cognitiveProfile,
      content: replyText,
      thought: (replyRes.thought || '').trim(),
      thoughtDetail: replyRes.thoughtDetail || null
    };
    this.whispers.push(w2);
    const w2PubMsg = this._addPublicMessage({
      type: 'WHISPER',
      playerId: recipient.id,
      playerName: recipient.name,
      targetId: sender.id,
      targetName: sender.name,
      role: recipient.role,
      cognitiveProfile: recipient.cognitiveProfile,
      modelUsed: replyRes.modelUsed || '',
      content: replyText,
      thought: w2.thought,
      thoughtDetail: w2.thoughtDetail
    });

    this._deriveMood(sender, '', true);
    this._deriveMood(recipient, '', true);
    this._addTimelineEvent({
      kind: 'WHISPER',
      title: `Thì thầm bí mật: ${sender.name} ↔ ${recipient.name}`,
      detail: `${sender.name}: "${sendText.slice(0, 80)}"`,
      msgId: w2PubMsg.id,
      playerIds: [sender.id, recipient.id]
    });

    return { messages: [w1, w2], snapshot: this.getSnapshot() };
  }

  /**
   * Post-game interview after phase === 'ENDED': reveals ALL 10 true roles and asks the AI for their honest debrief.
   */
  async runPostGameInterview(playerId, gmQuestion = null, signal = null) {
    if (this.phase !== 'ENDED') {
      throw new Error('Chỉ có thể phỏng vấn sau khi ván đấu đã kết thúc.');
    }
    const player = this.getPlayerById(playerId);
    if (!player) throw new Error('Không tìm thấy người chơi.');

    const fullTruth = this.players.map((p) => {
      const r = ROLES[p.role]?.name || p.role;
      const st = p.alive ? 'Sống sót' : `Chết (${p.deathReason || '?'} - Ngày ${p.diedOnDay || '?'})`;
      return `- ${p.name} (#${p.seat}): ${r} [${st}]`;
    }).join('\n');

    const question = (gmQuestion && gmQuestion.trim()) ||
      'Ván đấu đã kết thúc và toàn bộ vai trò thật đã được tiết lộ! Bạn cảm thấy bất ngờ nhất ở điểm nào, ai là người chơi hay nhất hoặc khiến bạn ức chế nhất?';

    const res = await this.aiClient.generateJSON({
      systemPrompt: [
        `VÁN ĐẤU MA SÓI ĐÃ KẾT THÚC — PHỎNG VẤN HẬU TRƯỜNG!`,
        `Bạn là ${player.name} (${player.occupation}), vai trò thật của bạn trong ván vừa rồi là ${ROLES[player.role]?.name}.`,
        `Tính cách: ${player.personality}. Cách nói chuyện: ${player.speechStyle}.`,
        `Giờ không còn phải giấu vai trò nữa — hãy trả lời thật lòng, sắc sảo và thú vị (2–4 câu) bằng tiếng Việt.`,
        `Luôn trả về JSON hợp lệ.`
      ].join('\n'),
      userPrompt: [
        `KẾT QUẢ CHUNG CUỘC: ${this.winReason || 'Kết thúc'}`,
        '',
        'TOÀN BỘ VAI TRÒ THẬT CỦA 10 NGƯỜI:',
        fullTruth,
        '',
        'TÓM TẮT DIỄN BIẾN CÁC NGÀY:',
        this._buildLongTermSummaryText(),
        '',
        `CÂU HỎI PHỎNG VẤN TỪ QUẢN TRÒ: "${question}"`,
        'Trả về JSON:',
        '{',
        '  "thought": { "emotion": "...", "analysis": "...", "intent": "..." },',
        '  "speech": "Câu trả lời phỏng vấn hậu trường (2–4 câu)"',
        '}'
      ].join('\n'),
      cognitiveProfileId: player.cognitiveProfile,
      mockContext: {
        type: 'POST_GAME_INTERVIEW',
        playerName: player.name,
        role: player.role,
        alivePlayers: this.players
      },
      signal
    });

    this._recordUsage(res);

    const speech = (res.data && res.data.speech)
      ? String(res.data.speech).trim()
      : (res.rawText || 'Ván đấu này thật sự quá căng thẳng!').slice(0, 500);

    const entry = {
      id: makeId('int'),
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      playerId: player.id,
      playerName: player.name,
      role: player.role,
      cognitiveProfile: player.cognitiveProfile,
      question,
      content: speech,
      thought: (res.thought || '').trim(),
      thoughtDetail: res.thoughtDetail || null
    };
    this.postGameInterviews.push(entry);
    return { interview: entry, snapshot: this.getSnapshot() };
  }

  exportMarkdown() {
    const slotLabel = TIME_SLOTS[this.timeSlot]?.name || this.timeSlot || '';
    const lines = [
      `# 🐺 Biên bản ván đấu — AI Ma Sói v4.0 (Facility Edition)`,
      `- **Trạng thái:** ${this.phase} (Ngày ${this.dayNumber}${slotLabel ? ` · ${slotLabel}` : ''})`,
      `- **Kết quả:** ${this.winReason || 'Đang diễn ra'}`,
      `- **Tổng Token tiêu thụ:** ${this.tokenUsage.totalTokens.toLocaleString('en-US')} (Prompt: ${this.tokenUsage.promptTokens.toLocaleString('en-US')} · Completion: ${this.tokenUsage.completionTokens.toLocaleString('en-US')} · ${this.tokenUsage.requests} lượt gọi)`,
      '',
      `## 1. Hồ sơ ${this.players.length} người chơi`,
      '| Ghế | Tên | Vai trò | Tư duy | Nghề nghiệp | Trạng thái |',
      '|---:|---|---|---|---|---|'
    ];
    for (const p of this.players) {
      const r = ROLES[p.role]?.name || p.role;
      const c = COGNITIVE_PROFILES[p.cognitiveProfile]?.badge || p.cognitiveProfile;
      const roomName = FACILITY_ROOMS[p.roomId]?.name || 'Phòng Sảnh';
      const mentalTag = p.mentalState === 'BREAKDOWN' ? ' · 💢 Sụp đổ' : (p.mentalState === 'AWAKENED' ? ' · 🧊 Thức tỉnh' : '');
      const st = p.alive
        ? `Còn sống (${roomName} · Stress ${p.stress || 0}%${mentalTag})`
        : `Chết (${p.deathReason || '?'} - Ngày ${p.diedOnDay || '?'})`;
      const extra = [
        p.survivedSeasons > 0 ? `Cựu binh ${p.survivedSeasons} mùa` : '',
        p.personalSecret ? `Bí mật: ${p.personalSecret}` : '',
        p.gmNote ? `Note GM: ${p.gmNote}` : ''
      ].filter(Boolean).join(' · ');
      lines.push(`| #${p.seat} | **${p.name}** | ${r} | ${c} | ${p.occupation}${extra ? ` *(${extra})*` : ''} | ${st} |`);
    }

    lines.push('', '## 2. Diễn biến phòng chat công khai');
    for (const m of this.publicMessages) {
      const label = m.dayNumber > 0 ? `Ngày ${m.dayNumber}` : 'Mở màn';
      const rTag = m.roomId && FACILITY_ROOMS[m.roomId] ? ` · ${FACILITY_ROOMS[m.roomId].name}` : '';
      if (m.type === 'CRIME_SCENE') {
        lines.push(`\n> **[${label} · HIỆN TRƯỜNG${rTag}]** ${m.content.replace(/\n/g, ' | ')}`);
      } else if (m.type === 'SYSTEM' || m.type === 'ELIMINATION') {
        lines.push(`\n> **[${label} · HỆ THỐNG]** ${m.content}`);
      } else if (m.type === 'GM') {
        lines.push(`\n### 👑 Quản trò (${label} · ${m.timestamp})\n${m.content}`);
      } else {
        const prefix = m.type === 'VOTE'
          ? '🗳️ '
          : m.type === 'DEFENSE'
            ? '🛡️ [BIỆN HỘ] '
            : m.type === 'DUEL'
              ? `⚔️ [ĐỐI CHẤT → ${m.opponentName || ''}] `
              : m.type === 'LAST_WORDS'
              ? '💀 [TRĂNG TRỐI] '
              : m.type === 'WHISPER'
                ? `🤫 [THÌ THẦM → ${m.targetName}] `
                : '';
        lines.push(`\n**${prefix}${m.playerName}** *(${label}${rTag} · ${m.timestamp}${m.modelUsed ? ` · ${m.modelUsed}` : ''})*: ${m.content}`);
        if (m.thoughtDetail) {
          if (m.thoughtDetail.emotion) lines.push(`- *Cảm xúc:* ${m.thoughtDetail.emotion}`);
          if (m.thoughtDetail.analysis) lines.push(`- *Phân tích:* ${m.thoughtDetail.analysis}`);
          if (m.thoughtDetail.intent) lines.push(`- *Mục đích:* ${m.thoughtDetail.intent}`);
        } else if (m.thought) {
          lines.push(`- *Nội tâm:* ${m.thought}`);
        }
      }
    }

    if (this.privateDms.length > 0) {
      lines.push('', '## 3. Hộp thư Đêm (DM Quản trò)');
      for (const d of this.privateDms) {
        const dir = d.direction === 'GM_TO_AI' ? `👑 Quản trò → ${d.playerName}` : `${d.playerName} (${d.role})`;
        lines.push(`\n- **[Đêm ${d.dayNumber} · ${d.timestamp}] ${dir}:** ${d.content}`);
        if (d.thoughtDetail) {
          if (d.thoughtDetail.emotion) lines.push(`  - *Cảm xúc:* ${d.thoughtDetail.emotion}`);
          if (d.thoughtDetail.analysis) lines.push(`  - *Phân tích:* ${d.thoughtDetail.analysis}`);
          if (d.thoughtDetail.intent) lines.push(`  - *Mục đích:* ${d.thoughtDetail.intent}`);
        } else if (d.thought) {
          lines.push(`  - *Nội tâm:* ${d.thought}`);
        }
      }
    }

    if (this.postGameInterviews.length > 0) {
      lines.push('', '## 4. Phỏng vấn hậu trường sau ván đấu');
      for (const it of this.postGameInterviews) {
        lines.push(`\n- **${it.playerName}** (${ROLES[it.role]?.name || it.role}): ${it.content}`);
      }
    }

    return lines.join('\n');
  }
}

module.exports = { GameEngine, resolvePlayerByName, normalizeText };
