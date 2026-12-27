'use strict';
const assert = require('node:assert/strict');
const publicView = require('../src/main/publicView');
const view = publicView({
  phase: 'DAY', dayNumber: 1, timeSlot: 'NOON', config: { apiKey: 'secret' },
  players: [{ id: 'p1', name: 'An', role: 'secret', privateMemory: 'secret', alive: true }],
  publicMessages: [
    { type: 'PLAYER', content: 'Chào', thought: 'secret', playerId: 'p1' },
    { type: 'WHISPER', content: 'secret' },
    { type: 'NIGHT_WEREWOLF', content: 'secret' },
    { type: 'UNKNOWN', content: 'secret' }
  ]
});
assert.equal(view.players[0].name, 'An');
assert.deepEqual(view.publicMessages.map(m => m.content), ['Chào']);
assert(!JSON.stringify(view).includes('secret'));
console.log('✓ Audience receives only public fields and speech');
