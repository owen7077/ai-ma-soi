'use strict';

const fs = require('fs');
const path = require('path');

const ACTIVE_PHASES = new Set(['PRE_GAME', 'DAY', 'NIGHT']);
const MAX_RECENT_MATCHES = 25;
const MAX_RECORDED_KEYS = 200;

function createEmptyHallOfFame() {
  return {
    totalGames: 0,
    villagerWins: 0,
    wolfWins: 0,
    jesterWins: 0,
    totalTokens: 0,
    playerStats: {},
    recentMatches: [],
    recordedMatchKeys: []
  };
}

class HistoryStore {
  constructor(userDataDir) {
    this.userDataDir = userDataDir;
    this.autoSavePath = path.join(userDataDir, 'ai-ma-soi-autosave.json');
    this.hallOfFamePath = path.join(userDataDir, 'ai-ma-soi-hall-of-fame.json');
  }

  _ensureDir() {
    if (!fs.existsSync(this.userDataDir)) {
      fs.mkdirSync(this.userDataDir, { recursive: true });
    }
  }

  _readJson(filePath) {
    try {
      if (!fs.existsSync(filePath)) return null;
      const raw = fs.readFileSync(filePath, 'utf8');
      if (!raw || !raw.trim()) return null;
      return JSON.parse(raw);
    } catch (err) {
      console.error(`[HistoryStore] Failed to read ${path.basename(filePath)}:`, err.message);
      return null;
    }
  }

  _writeJson(filePath, data) {
    try {
      this._ensureDir();
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
      return true;
    } catch (err) {
      console.error(`[HistoryStore] Failed to write ${path.basename(filePath)}:`, err.message);
      return false;
    }
  }

  // =========================================================================
  // #7 Auto-save Crash Recovery (ai-ma-soi-autosave.json)
  // =========================================================================

  saveAutoSave(serializedState) {
    if (!serializedState || typeof serializedState !== 'object') return false;
    if (!ACTIVE_PHASES.has(serializedState.phase)) return false;

    const payload = {
      ...serializedState,
      savedAt: serializedState.savedAt || new Date().toISOString()
    };
    return this._writeJson(this.autoSavePath, payload);
  }

  loadAutoSave() {
    const parsed = this._readJson(this.autoSavePath);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!ACTIVE_PHASES.has(parsed.phase)) return null;
    if (!Array.isArray(parsed.players) || parsed.players.length === 0) return null;
    return parsed;
  }

  getAutoSaveMeta() {
    const state = this.loadAutoSave();
    if (!state) return null;

    const aliveCount = state.players.filter((p) => p && p.alive !== false).length;
    const messageCount = Array.isArray(state.publicMessages) ? state.publicMessages.length : 0;

    return {
      savedAt: state.savedAt || null,
      phase: state.phase,
      dayNumber: Number.isFinite(Number(state.dayNumber)) ? Number(state.dayNumber) : 0,
      messageCount,
      aliveCount
    };
  }

  clearAutoSave() {
    try {
      if (fs.existsSync(this.autoSavePath)) {
        fs.unlinkSync(this.autoSavePath);
      }
      return true;
    } catch (err) {
      console.error('[HistoryStore] Failed to clear autosave:', err.message);
      return false;
    }
  }

  // =========================================================================
  // #6 Hall of Fame & Multi-Season Analytics (ai-ma-soi-hall-of-fame.json)
  // =========================================================================

  _loadHallOfFameRaw() {
    const raw = this._readJson(this.hallOfFamePath);
    const base = createEmptyHallOfFame();
    if (!raw || typeof raw !== 'object') return base;

    return {
      totalGames: Number(raw.totalGames) || 0,
      villagerWins: Number(raw.villagerWins) || 0,
      wolfWins: Number(raw.wolfWins) || 0,
      jesterWins: Number(raw.jesterWins) || 0,
      totalTokens: Number(raw.totalTokens) || 0,
      playerStats: (raw.playerStats && typeof raw.playerStats === 'object') ? { ...raw.playerStats } : {},
      recentMatches: Array.isArray(raw.recentMatches) ? raw.recentMatches.slice(0, MAX_RECENT_MATCHES) : [],
      recordedMatchKeys: Array.isArray(raw.recordedMatchKeys) ? raw.recordedMatchKeys.slice(-MAX_RECORDED_KEYS) : []
    };
  }

  _computeMatchKey(snapshot) {
    if (snapshot.matchKey) return String(snapshot.matchKey);
    if (snapshot.matchId) return String(snapshot.matchId);
    const firstMsgId = Array.isArray(snapshot.publicMessages) && snapshot.publicMessages[0]?.id
      ? String(snapshot.publicMessages[0].id)
      : '';
    const playersSig = Array.isArray(snapshot.players)
      ? snapshot.players
        .map((p) => `${p.name || p.id || ''}:${p.role || ''}:${p.alive ? 1 : 0}:${p.diedOnDay ?? ''}`)
        .join(',')
      : '';
    return `${firstMsgId}|${snapshot.winner || ''}|${snapshot.dayNumber || 0}|${snapshot.winReason || ''}|${playersSig}`;
  }

  recordMatch(snapshot) {
    if (!snapshot || typeof snapshot !== 'object' || snapshot.phase !== 'ENDED') {
      return false;
    }

    const data = this._loadHallOfFameRaw();
    const matchKey = this._computeMatchKey(snapshot);
    if (data.recordedMatchKeys.includes(matchKey)) {
      return false;
    }

    const isWolfWin = snapshot.winner === 'WOLF';
    const isVillagerWin = snapshot.winner === 'VILLAGER';
    const isJesterWin = snapshot.winner === 'JESTER';
    const matchTokens = Number(snapshot.tokenUsage?.totalTokens) || 0;
    const players = Array.isArray(snapshot.players) ? snapshot.players : [];

    data.totalGames += 1;
    if (isWolfWin) data.wolfWins += 1;
    else if (isVillagerWin) data.villagerWins += 1;
    else if (isJesterWin) data.jesterWins += 1;
    data.totalTokens += matchTokens;

    for (const p of players) {
      if (!p) continue;
      const name = String(p.name || p.id || 'Unknown').trim();
      if (!name) continue;

      if (!data.playerStats[name]) {
        data.playerStats[name] = {
          name,
          games: 0,
          wins: 0,
          survivals: 0,
          wolfGames: 0,
          wolfWins: 0,
          geniusGames: 0,
          geniusWins: 0
        };
      }

      const stat = data.playerStats[name];
      const isWolf = p.role === 'WEREWOLF';
      const isJester = p.role === 'JESTER';
      const isGenius = ['L_STYLE', 'SENKU_STYLE', 'FANG_YUAN', 'ZHUO_FAN'].includes(p.cognitiveProfile);
      const playerWon = (isWolf && isWolfWin)
        || (isJester && isJesterWin)
        || (!isWolf && !isJester && isVillagerWin);

      stat.games += 1;
      if (playerWon) stat.wins += 1;
      if (p.alive) stat.survivals += 1;
      if (isWolf) {
        stat.wolfGames += 1;
        if (playerWon) stat.wolfWins += 1;
      }
      if (isGenius) {
        stat.geniusGames += 1;
        if (playerWon) stat.geniusWins += 1;
      }
    }

    const wolfNames = players.filter((p) => p && p.role === 'WEREWOLF').map((p) => p.name);
    const survivorNames = players.filter((p) => p && p.alive).map((p) => p.name);

    const matchEntry = {
      id: `match_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      endedAt: new Date().toISOString(),
      winner: snapshot.winner || '',
      winReason: snapshot.winReason || '',
      days: Number.isFinite(Number(snapshot.dayNumber)) ? Number(snapshot.dayNumber) : 0,
      totalTokens: matchTokens,
      wolfName: wolfNames.join(', '),
      survivorNames
    };

    data.recentMatches = [matchEntry, ...data.recentMatches].slice(0, MAX_RECENT_MATCHES);
    data.recordedMatchKeys = [...data.recordedMatchKeys, matchKey].slice(-MAX_RECORDED_KEYS);

    this._writeJson(this.hallOfFamePath, data);
    return true;
  }

  getHallOfFame() {
    const data = this._loadHallOfFameRaw();
    const avgTokens = data.totalGames > 0 ? Math.round(data.totalTokens / data.totalGames) : 0;

    return {
      totalGames: data.totalGames,
      villagerWins: data.villagerWins,
      wolfWins: data.wolfWins,
      jesterWins: data.jesterWins,
      totalTokens: data.totalTokens,
      avgTokens,
      playerStats: data.playerStats,
      recentMatches: data.recentMatches
    };
  }

  clearHallOfFame() {
    const empty = createEmptyHallOfFame();
    this._writeJson(this.hallOfFamePath, empty);
    return this.getHallOfFame();
  }
}

module.exports = { HistoryStore };
