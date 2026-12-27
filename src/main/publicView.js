'use strict';

const speech = new Set(['PLAYER', 'GM', 'DEFENSE', 'LAST_WORDS', 'DUEL']);
module.exports = function publicView(state) {
  const { phase, dayNumber, timeSlot } = state;
  return {
    phase, dayNumber, timeSlot,
    players: state.players.map(({ id, name, seat, alive, roomId, occupation }) =>
      ({ id, name, seat, alive, roomId, occupation })),
    publicMessages: state.publicMessages.filter(m => speech.has(m.type)).slice(-20)
      .map(({ id, type, playerId, playerName, content, roomId }) =>
        ({ id, type, playerId, playerName, content, roomId }))
  };
};
