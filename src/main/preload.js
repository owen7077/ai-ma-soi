'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  openAudience: () => ipcRenderer.invoke('audience:open'),
  getMeta: () => ipcRenderer.invoke('meta:get'),
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (partial) => ipcRenderer.invoke('config:save', partial),
  testConnection: (overrideConfig) => ipcRenderer.invoke('config:test', overrideConfig),
  listModels: (overrideConfig) => ipcRenderer.invoke('config:listModels', overrideConfig),

  getState: () => ipcRenderer.invoke('game:getState'),
  randomizeLobby: (playerCount) => ipcRenderer.invoke('game:randomizeLobby', playerCount),
  resetToLobby: (players) => ipcRenderer.invoke('game:resetToLobby', players),
  startGame: (customPlayers) => ipcRenderer.invoke('game:start', customPlayers),
  announceRules: (customAnnouncement) => ipcRenderer.invoke('game:announceRules', customAnnouncement),
  getPersonaIdentity: (personaId) => ipcRenderer.invoke('game:getPersonaIdentity', personaId),

  gmPublicMessage: (text) => ipcRenderer.invoke('game:gmPublicMessage', text),
  gmPrivateDm: (roleId, text) => ipcRenderer.invoke('game:gmPrivateDm', { roleId, text }),

  startAutoChat: (opts) => ipcRenderer.invoke('game:startAutoChat', opts),
  readingDialogue: (active) => ipcRenderer.send('game:readingDialogue', active),
  pauseAutoChat: () => ipcRenderer.invoke('game:pauseAutoChat'),
  nextTurn: (specificPlayerId, roomIdFilter, parallelAllRooms) => ipcRenderer.invoke('game:nextTurn', { specificPlayerId, roomIdFilter, parallelAllRooms }),
  advanceTimeSlot: (nextSlot) => ipcRenderer.invoke('game:advanceTimeSlot', nextSlot),
  injectSubconscious: (payload) => ipcRenderer.invoke('game:injectSubconscious', payload),
  runHunterShot: () => ipcRenderer.invoke('game:runHunterShot'),

  runVote: () => ipcRenderer.invoke('game:runVote'),
  runDefense: (playerIds) => ipcRenderer.invoke('game:runDefense', playerIds),
  executeLynch: (payload) => ipcRenderer.invoke('game:executeLynch', payload),
  runWhisper: (payload) => ipcRenderer.invoke('game:runWhisper', payload),
  runDuel: (payload) => ipcRenderer.invoke('game:runDuel', payload),
  runInterview: (payload) => ipcRenderer.invoke('game:runInterview', payload),

  startNight: () => ipcRenderer.invoke('game:startNight'),
  runNightRole: (roleId, gmCustomPrompt) => ipcRenderer.invoke('game:runNightRole', { roleId, gmCustomPrompt }),
  runAllNightRoles: () => ipcRenderer.invoke('game:runAllNightRoles'),
  resolveNight: (payload) => ipcRenderer.invoke('game:resolveNight', payload),

  toggleAlive: (playerId, reason) => ipcRenderer.invoke('game:toggleAlive', { playerId, reason }),
  setGmNote: (playerId, note) => ipcRenderer.invoke('game:setGmNote', { playerId, note }),
  setGmStamp: (playerId, stamp) => ipcRenderer.invoke('game:setGmStamp', { playerId, stamp }),
  getSavedSurvivors: () => ipcRenderer.invoke('game:getSavedSurvivors'),
  startNextSeason: (customSurvivors) => ipcRenderer.invoke('game:startNextSeason', customSurvivors),

  saveGameFile: () => ipcRenderer.invoke('game:saveFile'),
  loadGameFile: () => ipcRenderer.invoke('game:loadFile'),
  exportMarkdown: () => ipcRenderer.invoke('game:exportMarkdown'),

  getAutoSaveMeta: () => ipcRenderer.invoke('game:getAutoSaveMeta'),
  resumeAutoSave: () => ipcRenderer.invoke('game:resumeAutoSave'),
  clearAutoSave: () => ipcRenderer.invoke('game:clearAutoSave'),
  getHallOfFame: () => ipcRenderer.invoke('game:getHallOfFame'),
  clearHallOfFame: () => ipcRenderer.invoke('game:clearHallOfFame'),

  onState: (cb) => {
    const listener = (_ev, data) => cb(data);
    ipcRenderer.on('game:state', listener);
    return () => ipcRenderer.removeListener('game:state', listener);
  },
  onTyping: (cb) => {
    const listener = (_ev, data) => cb(data);
    ipcRenderer.on('game:typing', listener);
    return () => ipcRenderer.removeListener('game:typing', listener);
  },
  onAutoChatStatus: (cb) => {
    const listener = (_ev, data) => cb(data);
    ipcRenderer.on('game:autoChatStatus', listener);
    return () => ipcRenderer.removeListener('game:autoChatStatus', listener);
  },
  onError: (cb) => {
    const listener = (_ev, data) => cb(data);
    ipcRenderer.on('game:error', listener);
    return () => ipcRenderer.removeListener('game:error', listener);
  }
});
