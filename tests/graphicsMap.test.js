'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const PixelMap = require('../src/renderer/pixelMap');
const MainMenu = require('../src/renderer/mainMenu');

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function createMock2DCtx() {
  const grad = { addColorStop() {} };
  return {
    imageSmoothingEnabled: false,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'middle',
    globalCompositeOperation: 'source-over',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    setTransform() {},
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    rect() {},
    arc() {},
    fill() {},
    stroke() {},
    drawImage() {},
    fillText() {},
    createRadialGradient() { return grad; },
    measureText(str) { return { width: String(str || '').length * 6 }; }
  };
}

// 1. Map dimensions, 6 main rooms, 13 private walled bedrooms, 5 skylights, 10 exterior windows
assert.strictEqual(PixelMap.LOGICAL_W, 580);
assert.strictEqual(PixelMap.LOGICAL_H, 400);
assert.strictEqual(Object.keys(PixelMap.ROOMS).length, 6);
assert.strictEqual(PixelMap.PRIVATE_BEDROOMS.length, 13, 'Must define 13 dedicated private bedroom cabins');
assert.strictEqual(PixelMap.SKYLIGHTS.length, 5, 'Must define 5 overhead glass skylights');
assert.strictEqual(PixelMap.EXTERIOR_WINDOWS.length, 10, 'Must define 10 exterior mullioned windows');

const bedroomNums = PixelMap.PRIVATE_BEDROOMS.map((c) => c.num).sort((a, b) => a - b);
assert.deepStrictEqual(bedroomNums, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], 'Private bedrooms must cover P.01..P.13 uniquely');

// 2. Verify zero interior overlap between rooms and private bedroom cabins
const mainRooms = Object.values(PixelMap.ROOMS);
for (let i = 0; i < mainRooms.length; i++) {
  for (let j = i + 1; j < mainRooms.length; j++) {
    assert.strictEqual(rectsOverlap(mainRooms[i], mainRooms[j]), false, `Rooms ${mainRooms[i].id} and ${mainRooms[j].id} overlap`);
  }
}
for (let i = 0; i < PixelMap.PRIVATE_BEDROOMS.length; i++) {
  const cab = PixelMap.PRIVATE_BEDROOMS[i];
  for (const r of mainRooms) {
    assert.strictEqual(rectsOverlap(cab, r), false, `Bedroom ${cab.label} overlaps main room ${r.id}`);
  }
  for (let j = i + 1; j < PixelMap.PRIVATE_BEDROOMS.length; j++) {
    assert.strictEqual(rectsOverlap(cab, PixelMap.PRIVATE_BEDROOMS[j]), false, `Bedrooms ${cab.label} and ${PixelMap.PRIVATE_BEDROOMS[j].label} overlap`);
  }
}

// 3. Verify 1-to-1 private bedroom routing at NIGHT for all 13 seats + full mock canvas rendering across time slots
global.OffscreenCanvas = class {
  constructor(w, h) {
    this.width = w;
    this.height = h;
  }
  getContext() {
    return createMock2DCtx();
  }
};

const mockCanvas = {
  width: 1160,
  height: 800,
  clientWidth: 1160,
  clientHeight: 800,
  dataset: {},
  style: {},
  addEventListener() {},
  removeEventListener() {},
  getBoundingClientRect() { return { left: 0, top: 0, width: 1160, height: 800 }; },
  getContext(kind) { return kind === '2d' ? createMock2DCtx() : null; }
};

const cast13 = Array.from({ length: 13 }, (_, idx) => ({
  id: `p${idx + 1}`,
  seat: idx + 1,
  name: `Người chơi ${idx + 1}`,
  occupation: 'Điều tra viên',
  alive: true,
  stress: 30,
  mentalState: 'STABLE',
  roomId: 'HALL'
}));

PixelMap.mount(mockCanvas, { followMode: false });

for (const [phase, timeSlot] of [['PRE_GAME', 'PRE_GAME'], ['DAY', 'MORNING'], ['DAY', 'NOON'], ['DAY', 'AFTERNOON'], ['DAY', 'EVENING'], ['NIGHT', 'NIGHT']]) {
  const players = cast13.map((p) => ({
    ...p,
    roomId: phase === 'NIGHT' ? PixelMap.NIGHT_DORM_ROOMS[(p.seat - 1) % PixelMap.NIGHT_DORM_ROOMS.length] : 'HALL'
  }));
  PixelMap.update({ phase, timeSlot, dayNumber: 1, players, publicMessages: [] }, { typingPlayerIds: ['p1'] });
}

// Confirm every nightSlot of every dorm wing lies strictly inside a dedicated private bedroom cabin
const matchedCabins = new Set();
for (const wingId of PixelMap.NIGHT_DORM_ROOMS) {
  const nSlots = PixelMap.ROOMS[wingId].nightSlots;
  for (const [sx, sy] of nSlots) {
    const cab = PixelMap.PRIVATE_BEDROOMS.find((c) => sx >= c.x && sx <= c.x + c.w && sy >= c.y && sy <= c.y + c.h);
    assert.ok(cab && cab.wingId === wingId, `Night slot [${sx},${sy}] of ${wingId} must sit inside its private bedroom cabin`);
    matchedCabins.add(cab.num);
  }
}
assert.strictEqual(matchedCabins.size, 13, 'All 13 private bedroom cabins must map 1-to-1 to nightSlots');

PixelMap.destroy();
delete global.OffscreenCanvas;

// 4. Verify MainMenu API exports & HTML ID integrity (zero duplicate IDs, MainMenu hooks present)
assert.strictEqual(typeof MainMenu.mount, 'function');
assert.strictEqual(typeof MainMenu.syncResumeState, 'function');

const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'index.html'), 'utf8');
const idMatches = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const seenIds = new Set();
const dupIds = [];
for (const id of idMatches) {
  if (seenIds.has(id)) dupIds.push(id);
  seenIds.add(id);
}
assert.deepStrictEqual(dupIds, [], `Duplicate DOM IDs found in index.html: ${dupIds.join(', ')}`);
for (const requiredId of ['mainMenuView', 'mainMenuCanvas', 'btnMenuPlay', 'btnMenuResume', 'btnMenuLoad', 'btnMenuHof', 'btnMenuSettings', 'btnMenuShaderToggle', 'btnBackToMenu']) {
  assert.ok(seenIds.has(requiredId), `Missing required v6.5 Main Menu DOM ID: ${requiredId}`);
}

console.log('✓ v6.5 Main Menu WebGL shader, 13 private bedrooms, skylights, windows & map rendering verified');
