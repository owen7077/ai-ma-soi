(function () {
  'use strict';

  let lowGraphics = false;
  const LOGICAL_W = 480;
  const LOGICAL_H = 310;
  const WORLD_PAD = 160;
  const BUFFER_W = LOGICAL_W + WORLD_PAD * 2;
  const BUFFER_H = LOGICAL_H + WORLD_PAD * 2;

  const DEFAULT_CAM_X = LOGICAL_W * 0.5; // 240
  const DEFAULT_CAM_Y = LOGICAL_H * 0.5; // 155
  const MIN_ZOOM = 0.85;
  const MAX_ZOOM = 2.75;
  const ROOM_FOCUS_ZOOM = 1.72;
  const FOLLOW_SPEAKER_ZOOM = 1.82;
  const DRAG_THRESHOLD_PX = 5;

  // =========================================================================
  // 2.5D FACILITY ROOM DEFINITIONS (480 x 310 logical pixel space)
  // =========================================================================
  const ROOMS = {
    MEDBAY: {
      id: 'MEDBAY',
      name: 'Phòng Y tế',
      shortLabel: 'Y TẾ',
      x: 10,
      y: 12,
      w: 128,
      h: 122,
      accent: '#10b981',
      wallTop: '#334155',
      wallFace: '#1e3a40',
      wallFaceHi: '#284d54',
      wallTrim: '#0f766e',
      doors: {
        north: [],
        south: [[64, 84]],
        west: [],
        east: [[62, 80]]
      },
      slots: [
        [36, 82], [68, 78], [100, 80], [116, 100],
        [32, 108], [62, 106], [92, 110], [50, 120],
        [84, 62], [82, 94], [24, 94], [112, 118], [116, 66]
      ],
      nightSlots: [
        [36, 98], [74, 98], [112, 98], [52, 120], [96, 120]
      ]
    },
    CAFETERIA: {
      id: 'CAFETERIA',
      name: 'Nhà Ăn',
      shortLabel: 'NHÀ ĂN',
      x: 160,
      y: 12,
      w: 160,
      h: 102,
      accent: '#f59e0b',
      wallTop: '#3b3342',
      wallFace: '#3b2621',
      wallFaceHi: '#4d322b',
      wallTrim: '#92400e',
      doors: {
        north: [],
        south: [[230, 250]],
        west: [[62, 80]],
        east: [[62, 80]]
      },
      slots: [
        [240, 68], [188, 56], [214, 56], [266, 56], [292, 56],
        [186, 90], [214, 92], [240, 96], [266, 92], [294, 90],
        [172, 76], [308, 76], [240, 52]
      ],
      nightSlots: [
        [188, 96], [214, 96], [268, 96], [294, 96], [240, 88]
      ]
    },
    STORAGE: {
      id: 'STORAGE',
      name: 'Kho Tiếp tế',
      shortLabel: 'KHO',
      x: 342,
      y: 12,
      w: 128,
      h: 122,
      accent: '#f97316',
      wallTop: '#3f342c',
      wallFace: '#36271d',
      wallFaceHi: '#473326',
      wallTrim: '#78350f',
      doors: {
        north: [],
        south: [[396, 416]],
        west: [[62, 80]],
        east: []
      },
      slots: [
        [374, 80], [406, 76], [436, 82], [362, 104],
        [392, 102], [422, 104], [448, 108], [380, 118],
        [418, 60], [432, 118], [358, 86], [452, 88], [406, 118]
      ],
      nightSlots: [
        [368, 96], [404, 96], [438, 96], [382, 118], [424, 118]
      ]
    },
    HALL: {
      id: 'HALL',
      name: 'Phòng Sảnh',
      shortLabel: 'SẢNH CHÍNH',
      x: 158,
      y: 134,
      w: 164,
      h: 164,
      accent: '#38bdf8',
      wallTop: '#3b3345',
      wallFace: '#2c1824',
      wallFaceHi: '#3d2132',
      wallTrim: '#991b1b',
      doors: {
        north: [[228, 252]],
        south: [],
        west: [[154, 170], [230, 248]],
        east: [[154, 170], [230, 248]]
      },
      slots: [
        [204, 194], [240, 188], [276, 194],
        [180, 216], [300, 216],
        [178, 242], [302, 242],
        [198, 264], [226, 272], [254, 272], [282, 264],
        [184, 174], [296, 174]
      ]
    },
    ARCHIVE: {
      id: 'ARCHIVE',
      name: 'Phòng Lưu trữ',
      shortLabel: 'LƯU TRỮ',
      x: 10,
      y: 174,
      w: 128,
      h: 124,
      accent: '#a855f7',
      wallTop: '#382e42',
      wallFace: '#291e30',
      wallFaceHi: '#382942',
      wallTrim: '#6b21a8',
      doors: {
        north: [[64, 84]],
        south: [],
        west: [],
        east: [[230, 248]]
      },
      slots: [
        [78, 220], [108, 220], [66, 244], [96, 244],
        [120, 242], [32, 260], [62, 268], [92, 268],
        [118, 270], [46, 284], [78, 284], [108, 284], [64, 206]
      ],
      nightSlots: [
        [80, 228], [112, 228], [46, 266], [82, 266], [114, 266]
      ]
    },
    GENERATOR: {
      id: 'GENERATOR',
      name: 'Phòng Máy phát',
      shortLabel: 'MÁY PHÁT',
      x: 342,
      y: 174,
      w: 128,
      h: 124,
      accent: '#eab308',
      wallTop: '#333b48',
      wallFace: '#1e2633',
      wallFaceHi: '#2a3547',
      wallTrim: '#ca8a04',
      doors: {
        north: [[396, 416]],
        south: [],
        west: [[230, 248]],
        east: []
      },
      slots: [
        [366, 218], [390, 224], [362, 244], [388, 252],
        [416, 264], [444, 264], [364, 274], [394, 278],
        [424, 282], [450, 280], [378, 206], [454, 254], [356, 260]
      ],
      nightSlots: [
        [372, 228], [372, 266], [408, 272], [444, 272], [388, 250]
      ]
    }
  };

  const ROOM_LIST = Object.values(ROOMS);
  const NIGHT_DORM_ROOMS = ['MEDBAY', 'CAFETERIA', 'STORAGE', 'ARCHIVE', 'GENERATOR'];
  const NIGHT_BLANKET_PALETTES = [
    ['#1d4ed8', '#60a5fa'],
    ['#0f766e', '#5eead4'],
    ['#6d28d9', '#c4b5fd'],
    ['#9a3412', '#fdba74'],
    ['#334155', '#94a3b8']
  ];

  function getNightDormRoom(p) {
    if (!p) return NIGHT_DORM_ROOMS[0];
    const seatNum = Number(p.seat);
    if (Number.isFinite(seatNum) && seatNum >= 1) {
      return NIGHT_DORM_ROOMS[(Math.floor(seatNum) - 1) % NIGHT_DORM_ROOMS.length];
    }
    const key = String(p.id || p.name || '');
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = ((hash * 31) + key.charCodeAt(i)) >>> 0;
    }
    return NIGHT_DORM_ROOMS[hash % NIGHT_DORM_ROOMS.length];
  }

  // =========================================================================
  // CORRIDOR WAYPOINT GRAPH (for 90-degree pathfinding through real doorways)
  // =========================================================================
  const WAYPOINTS = {
    R_MEDBAY: { x: 74, y: 92 },
    R_CAFETERIA: { x: 240, y: 74 },
    R_STORAGE: { x: 406, y: 92 },
    R_HALL: { x: 240, y: 176 },
    R_ARCHIVE: { x: 88, y: 239 },
    R_GENERATOR: { x: 378, y: 239 },

    D_MED_E: { x: 136, y: 71 },
    D_MED_S: { x: 74, y: 132 },
    D_CAF_W: { x: 162, y: 71 },
    D_CAF_E: { x: 318, y: 71 },
    D_CAF_S: { x: 240, y: 112 },
    D_STO_W: { x: 344, y: 71 },
    D_STO_S: { x: 406, y: 132 },

    D_HAL_N: { x: 240, y: 148 },
    D_HAL_WU: { x: 160, y: 162 },
    D_HAL_WL: { x: 160, y: 239 },
    D_HAL_EU: { x: 320, y: 162 },
    D_HAL_EL: { x: 320, y: 239 },

    D_ARC_N: { x: 74, y: 188 },
    D_ARC_E: { x: 136, y: 239 },
    D_GEN_N: { x: 406, y: 188 },
    D_GEN_W: { x: 344, y: 239 },

    J_WEST: { x: 74, y: 162 },
    J_EAST: { x: 406, y: 162 }
  };

  const GRAPH_EDGES = [
    ['R_MEDBAY', 'D_MED_E'],
    ['R_MEDBAY', 'D_MED_S'],
    ['R_CAFETERIA', 'D_CAF_W'],
    ['R_CAFETERIA', 'D_CAF_E'],
    ['R_CAFETERIA', 'D_CAF_S'],
    ['R_STORAGE', 'D_STO_W'],
    ['R_STORAGE', 'D_STO_S'],
    ['R_HALL', 'D_HAL_N'],
    ['R_HALL', 'D_HAL_WU'],
    ['R_HALL', 'D_HAL_WL'],
    ['R_HALL', 'D_HAL_EU'],
    ['R_HALL', 'D_HAL_EL'],
    ['R_ARCHIVE', 'D_ARC_N'],
    ['R_ARCHIVE', 'D_ARC_E'],
    ['R_GENERATOR', 'D_GEN_N'],
    ['R_GENERATOR', 'D_GEN_W'],

    // Corridor connections
    ['D_MED_E', 'D_CAF_W'],
    ['D_CAF_E', 'D_STO_W'],
    ['D_CAF_S', 'D_HAL_N'],
    ['D_MED_S', 'J_WEST'],
    ['D_ARC_N', 'J_WEST'],
    ['D_HAL_WU', 'J_WEST'],
    ['D_STO_S', 'J_EAST'],
    ['D_GEN_N', 'J_EAST'],
    ['D_HAL_EU', 'J_EAST'],
    // Lower wing corridors connect the side rooms to the hall's lower doors.
    ['D_ARC_E', 'D_HAL_WL'],
    ['D_GEN_W', 'D_HAL_EL']
  ];

  const ADJ = {};
  for (const k of Object.keys(WAYPOINTS)) ADJ[k] = [];
  for (const [a, b] of GRAPH_EDGES) {
    ADJ[a].push(b);
    ADJ[b].push(a);
  }

  function findCorridorPath(fromRoomId, toRoomId, targetSlot) {
    if (!fromRoomId || !toRoomId || fromRoomId === toRoomId) {
      return [{ x: targetSlot[0], y: targetSlot[1] }];
    }
    const startKey = `R_${fromRoomId}`;
    const goalKey = `R_${toRoomId}`;
    if (!WAYPOINTS[startKey] || !WAYPOINTS[goalKey]) {
      return [{ x: targetSlot[0], y: targetSlot[1] }];
    }

    const queue = [[startKey]];
    const visited = new Set([startKey]);
    let found = null;

    while (queue.length > 0) {
      const path = queue.shift();
      const last = path[path.length - 1];
      if (last === goalKey) {
        found = path;
        break;
      }
      for (const nxt of ADJ[last] || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push([...path, nxt]);
        }
      }
    }

    if (!found) return [{ x: targetSlot[0], y: targetSlot[1] }];
    const pts = found
      .filter((k, idx) => idx > 0 && idx < found.length - 1)
      .map((k) => ({ x: WAYPOINTS[k].x, y: WAYPOINTS[k].y }));
    pts.push({ x: targetSlot[0], y: targetSlot[1] });
    return pts;
  }

  const ROLE_COLORS = {
    WEREWOLF: '#ef4444',
    GUARD: '#3b82f6',
    WITCH: '#a855f7',
    SEER: '#06b6d4',
    HUNTER: '#f97316',
    JESTER: '#ec4899',
    VILLAGER: '#10b981'
  };

  const STAMP_ICONS = {
    TARGET: '🎯',
    SUSPECT: '❓',
    ALLY: '🤝',
    DANGER: '⚠️'
  };

  const HIGH_STAKES_MSG_TYPES = {
    DEFENSE: { icon: '⚖️', border: '#f59e0b', bg: '#1e1608', text: '#fef3c7', ttl: 11000 },
    LAST_WORDS: { icon: '💀', border: '#ef4444', bg: '#220b10', text: '#fee2e2', ttl: 11500 },
    DUEL: { icon: '⚔️', border: '#f97316', bg: '#211109', text: '#ffedd5', ttl: 9500 },
    HUNTER_SHOT: { icon: '🔫', border: '#ef4444', bg: '#240a0f', text: '#fecaca', ttl: 11000 }
  };

  // =========================================================================
  // LOW-LEVEL PIXEL & TEXT DRAWING HELPERS
  // =========================================================================
  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function nowClock() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function createOffscreenCanvas(w, h) {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(w, h);
    }
    return null;
  }

  function fillPx(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  // Draws a crisp pixel-beveled rectangle (1px stepped corners) in screen space
  function drawPixelPanel(ctx, x, y, w, h, bgColor, borderColor, topHighlightColor) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.max(4, Math.round(w));
    const rh = Math.max(4, Math.round(h));

    // Outer pixel border with 1px chamfered pixel corners
    ctx.fillStyle = borderColor;
    ctx.fillRect(rx + 1, ry, rw - 2, rh);
    ctx.fillRect(rx, ry + 1, rw, rh - 2);

    // Inner fill
    ctx.fillStyle = bgColor;
    ctx.fillRect(rx + 1, ry + 1, rw - 2, rh - 2);

    if (topHighlightColor) {
      ctx.fillStyle = topHighlightColor;
      ctx.fillRect(rx + 1, ry + 1, rw - 2, 2);
    }
  }

  function inRanges(val, ranges) {
    if (!ranges || ranges.length === 0) return false;
    for (let i = 0; i < ranges.length; i++) {
      if (val >= ranges[i][0] && val < ranges[i][1]) return true;
    }
    return false;
  }

  function shortenName(name) {
    const raw = String(name || '').trim();
    if (!raw) return '?';
    if (raw.length <= 10) return raw;
    if (/phương nguyên/i.test(raw)) return 'P.Nguyên';
    const parts = raw.split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}.${parts.slice(1).join(' ')}`.slice(0, 11);
    }
    return raw.slice(0, 10);
  }

  // Word-wraps Vietnamese text cleanly into at most `maxLines` lines within `maxWidthPx`
  function wrapVietnameseText(ctx, rawText, maxWidthPx, maxLines) {
    const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    const words = clean.split(' ');
    const lines = [];
    let current = '';

    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidthPx || !current) {
        if (ctx.measureText(candidate).width > maxWidthPx && !current) {
          // Single very long token fallback truncation
          let sliced = word;
          while (sliced.length > 3 && ctx.measureText(`${sliced}…`).width > maxWidthPx) {
            sliced = sliced.slice(0, -1);
          }
          lines.push(`${sliced}…`);
          if (lines.length >= maxLines) return lines;
          current = '';
        } else {
          current = candidate;
        }
      } else {
        if (lines.length + 1 >= maxLines) {
          // Last allowed line: pack as much as fits and append ellipsis
          let fitted = current;
          while (i < words.length) {
            const nextTry = `${fitted} ${words[i]}`;
            if (ctx.measureText(`${nextTry}…`).width <= maxWidthPx) {
              fitted = nextTry;
              i += 1;
            } else {
              break;
            }
          }
          while (fitted.length > 2 && ctx.measureText(`${fitted}…`).width > maxWidthPx) {
            fitted = fitted.slice(0, -1).trimEnd();
          }
          lines.push(`${fitted}…`);
          return lines;
        }
        lines.push(current);
        current = word;
      }
    }

    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    return lines;
  }

  function fallbackPalette() {
    return {
      key: 'fallback',
      accent: '#38bdf8',
      skin: '#e8cab8',
      skinShadow: '#c9a38d',
      hair: '#181c26',
      hairHi: '#333b52',
      coat: '#1e293b',
      coatShadow: '#0f172a',
      inner: '#38bdf8',
      pants: '#18202c',
      hairStyle: 'neat_part',
      outfitStyle: 'generic_jacket',
      glasses: 'none'
    };
  }

  function getCharStyle(name, occupation) {
    if (typeof window !== 'undefined' && window.Avatars && typeof window.Avatars.getCharacterPalette === 'function') {
      return window.Avatars.getCharacterPalette(name, occupation);
    }
    return fallbackPalette();
  }

  function getRoomCenter(roomId) {
    const r = ROOMS[roomId] || ROOMS.HALL;
    return {
      x: r.x + r.w * 0.5,
      y: r.y + r.h * 0.5
    };
  }

  // =========================================================================
  // STATIC 2.5D BASE MAP PRE-RENDERER (Offscreen Padded Pixel Buffer)
  // =========================================================================
  function buildStaticFacilityCanvas() {
    const off = createOffscreenCanvas(BUFFER_W, BUFFER_H);
    if (!off) return null;
    const ctx = off.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    // 1. Subterranean dark void background with seamless stone masonry across entire padded buffer
    fillPx(ctx, 0, 0, BUFFER_W, BUFFER_H, '#07090f');
    for (let y = 0; y < BUFFER_H; y += 8) {
      const shift = ((y / 8) % 2) * 8;
      for (let x = shift; x < BUFFER_W; x += 16) {
        fillPx(ctx, x, y, 15, 7, '#0a0e17');
        fillPx(ctx, x, y, 2, 1, '#0f1522');
      }
    }

    ctx.save();
    ctx.translate(WORLD_PAD, WORLD_PAD);

    // 1b. Subterranean Bunker Perimeter Architecture (for full-bleed 16:9 / 21:9 / zoomed views)
    drawSubterraneanPerimeter(ctx);

    // 2. Draw Connecting 2.5D Tiled Corridors
    function drawCorridorTilePatch(x, y, w, h, hasNorthWall, hasWestWall, hasSouthSkirt) {
      for (let ty = y; ty < y + h; ty += 6) {
        for (let tx = x; tx < x + w; tx += 6) {
          const even = (((tx / 6) | 0) + ((ty / 6) | 0)) % 2 === 0;
          const cw = Math.min(6, x + w - tx);
          const ch = Math.min(6, y + h - ty);
          fillPx(ctx, tx, ty, cw, ch, even ? '#1c2433' : '#161d29');
          fillPx(ctx, tx, ty, cw, 1, '#121722');
        }
      }
      if (hasNorthWall) {
        fillPx(ctx, x, y - 10, w, 3, '#334155');
        fillPx(ctx, x, y - 10, w, 1, '#475569');
        fillPx(ctx, x, y - 7, w, 7, '#1e293b');
        fillPx(ctx, x, y - 2, w, 2, '#0f172a');
        fillPx(ctx, x, y, w, 2, 'rgba(0,0,0,0.38)');
      }
      if (hasWestWall) {
        fillPx(ctx, x - 3, y, 3, h, '#2d3748');
        fillPx(ctx, x, y, 2, h, 'rgba(0,0,0,0.3)');
      }
      if (hasSouthSkirt) {
        fillPx(ctx, x, y + h, w, 3, '#283242');
        fillPx(ctx, x, y + h + 3, w, 4, '#0c1018');
      }
    }

    // Horizontal upper corridors (MEDBAY <-> CAFETERIA, CAFETERIA <-> STORAGE)
    drawCorridorTilePatch(134, 62, 30, 18, true, false, true);
    drawCorridorTilePatch(316, 62, 30, 18, true, false, true);

    // Center North-South corridor (CAFETERIA <-> HALL)
    drawCorridorTilePatch(228, 110, 24, 30, false, true, false);
    fillPx(ctx, 252, 114, 3, 22, '#2d3748');

    // West cross corridor (MEDBAY South <-> ARCHIVE North <-> HALL West Upper)
    drawCorridorTilePatch(64, 130, 20, 48, false, true, false);
    fillPx(ctx, 84, 134, 3, 10, '#2d3748');
    fillPx(ctx, 84, 170, 3, 6, '#2d3748');
    drawCorridorTilePatch(84, 154, 78, 16, true, false, true);

    // East cross corridor (STORAGE South <-> GENERATOR North <-> HALL East Upper)
    drawCorridorTilePatch(396, 130, 20, 48, false, false, false);
    fillPx(ctx, 416, 134, 3, 42, '#2d3748');
    fillPx(ctx, 393, 134, 3, 10, '#2d3748');
    fillPx(ctx, 393, 170, 3, 6, '#2d3748');
    drawCorridorTilePatch(318, 154, 78, 16, true, false, true);

    // Lower horizontal corridors (ARCHIVE <-> HALL, HALL <-> GENERATOR)
    drawCorridorTilePatch(134, 230, 28, 18, true, false, true);
    drawCorridorTilePatch(318, 230, 28, 18, true, false, true);

    // 3. Draw Each Room's Floor, 2.5D Walls & Detailed Stardew-Style Pixel Furniture
    for (const r of ROOM_LIST) {
      drawRoomBase(ctx, r);
    }

    drawMedbayFurniture(ctx, ROOMS.MEDBAY);
    drawCafeteriaFurniture(ctx, ROOMS.CAFETERIA);
    drawStorageFurniture(ctx, ROOMS.STORAGE);
    drawHallFurniture(ctx, ROOMS.HALL);
    drawArchiveFurniture(ctx, ROOMS.ARCHIVE);
    drawGeneratorFurniture(ctx, ROOMS.GENERATOR);

    ctx.restore();
    return off;
  }

  function drawSubterraneanPerimeter(ctx) {
    // Subtle outer containment bunker bulkhead frame & industrial conduits around (-14..494, -12..322)
    const bx = -14;
    const by = -12;
    const bw = LOGICAL_W + 28;
    const bh = LOGICAL_H + 26;

    // Outer recessed trench shadow
    fillPx(ctx, bx - 4, by - 4, bw + 8, 4, '#05070c');
    fillPx(ctx, bx - 4, by + bh, bw + 8, 5, '#05070c');
    fillPx(ctx, bx - 4, by, 4, bh, '#05070c');
    fillPx(ctx, bx + bw, by, 4, bh, '#05070c');

    // Steel containment girder rails
    fillPx(ctx, bx, by, bw, 2, '#172030');
    fillPx(ctx, bx, by + bh - 2, bw, 2, '#172030');
    fillPx(ctx, bx, by, 2, bh, '#172030');
    fillPx(ctx, bx + bw - 2, by, 2, bh, '#172030');

    // Structural I-beam corner & mid buttresses
    const pillars = [
      [bx - 3, by - 3], [234, by - 4], [bx + bw - 5, by - 3],
      [bx - 4, 150], [bx + bw - 4, 150],
      [bx - 3, by + bh - 5], [234, by + bh - 4], [bx + bw - 5, by + bh - 5]
    ];
    for (const [px, py] of pillars) {
      fillPx(ctx, px, py, 8, 8, '#1e293b');
      fillPx(ctx, px + 1, py + 1, 6, 6, '#283548');
      fillPx(ctx, px + 2, py + 2, 1, 1, '#475569');
      fillPx(ctx, px + 5, py + 5, 1, 1, '#0f172a');
    }

    // Subtle exterior coolant pipes running along outer west/east trenches
    fillPx(ctx, -26, 28, 8, 250, '#0d1320');
    fillPx(ctx, -24, 28, 2, 250, '#182234');
    fillPx(ctx, LOGICAL_W + 18, 28, 8, 250, '#0d1320');
    fillPx(ctx, LOGICAL_W + 20, 28, 2, 250, '#182234');
  }

  function drawRoomBase(ctx, r) {
    const fx = r.x + 4;
    const fy = r.y + 19;
    const fw = r.w - 8;
    const fh = r.h - 23;

    // Exterior 2.5D south stone skirt & drop shadow
    for (let x = r.x; x < r.x + r.w; x++) {
      if (!inRanges(x, r.doors.south)) {
        fillPx(ctx, x, r.y + r.h, 1, 5, '#131926');
        fillPx(ctx, x, r.y + r.h + 5, 1, 3, '#05070c');
      }
    }

    // Room-specific pixel floor textures
    if (r.id === 'MEDBAY') {
      for (let y = fy; y < fy + fh; y += 8) {
        for (let x = fx; x < fx + fw; x += 8) {
          const even = (((x / 8) | 0) + ((y / 8) | 0)) % 2 === 0;
          const tw = Math.min(8, fx + fw - x);
          const th = Math.min(8, fy + fh - y);
          fillPx(ctx, x, y, tw, th, even ? '#2b3d44' : '#24343b');
          fillPx(ctx, x, y, tw, 1, '#1e2c33');
          fillPx(ctx, x, y, 1, th, '#1e2c33');
          if (even && tw >= 3 && th >= 3) fillPx(ctx, x + 2, y + 2, 1, 1, '#364d56');
        }
      }
    } else if (r.id === 'CAFETERIA') {
      for (let y = fy; y < fy + fh; y += 7) {
        for (let x = fx; x < fx + fw; x += 7) {
          const even = (((x / 7) | 0) + ((y / 7) | 0)) % 2 === 0;
          const tw = Math.min(7, fx + fw - x);
          const th = Math.min(7, fy + fh - y);
          fillPx(ctx, x, y, tw, th, even ? '#352b38' : '#261f29');
        }
      }
    } else if (r.id === 'STORAGE') {
      for (let y = fy; y < fy + fh; y += 6) {
        const rowIdx = ((y - fy) / 6) | 0;
        const th = Math.min(6, fy + fh - y);
        fillPx(ctx, fx, y, fw, th, rowIdx % 2 === 0 ? '#38261a' : '#302015');
        fillPx(ctx, fx, y + th - 1, fw, 1, '#21150d');
        for (let x = fx + (rowIdx % 2) * 14; x < fx + fw - 4; x += 28) {
          fillPx(ctx, x, y, 1, th, '#21150d');
          fillPx(ctx, x + 2, y + 2, 1, 1, '#523828');
        }
      }
    } else if (r.id === 'HALL') {
      for (let y = fy; y < fy + fh; y += 8) {
        for (let x = fx; x < fx + fw; x += 8) {
          const even = (((x / 8) | 0) + ((y / 8) | 0)) % 2 === 0;
          const tw = Math.min(8, fx + fw - x);
          const th = Math.min(8, fy + fh - y);
          fillPx(ctx, x, y, tw, th, even ? '#1e2230' : '#191c28');
        }
      }
      const cx = fx + 12;
      const cy = fy + 10;
      const cw = fw - 24;
      const ch = fh - 20;
      fillPx(ctx, cx, cy, cw, ch, '#3d0e1a');
      fillPx(ctx, cx + 2, cy + 2, cw - 4, ch - 4, '#b45309');
      fillPx(ctx, cx + 3, cy + 3, cw - 6, ch - 6, '#521222');
      for (let py = cy + 8; py < cy + ch - 8; py += 10) {
        for (let pxX = cx + 8; pxX < cx + cw - 8; pxX += 12) {
          fillPx(ctx, pxX, py, 2, 2, '#63172a');
        }
      }
    } else if (r.id === 'ARCHIVE') {
      for (let y = fy; y < fy + fh; y += 5) {
        const rowIdx = ((y - fy) / 5) | 0;
        const th = Math.min(5, fy + fh - y);
        fillPx(ctx, fx, y, fw, th, rowIdx % 2 === 0 ? '#36211c' : '#2d1b17');
        fillPx(ctx, fx, y, fw, 1, '#211310');
        for (let x = fx + (rowIdx % 3) * 11; x < fx + fw - 3; x += 24) {
          fillPx(ctx, x, y, 1, th, '#211310');
        }
      }
    } else if (r.id === 'GENERATOR') {
      for (let y = fy; y < fy + fh; y += 10) {
        for (let x = fx; x < fx + fw; x += 10) {
          const tw = Math.min(10, fx + fw - x);
          const th = Math.min(10, fy + fh - y);
          fillPx(ctx, x, y, tw, th, '#1f2633');
          fillPx(ctx, x, y, tw, 1, '#151a24');
          fillPx(ctx, x, y, 1, th, '#151a24');
          if (tw >= 8 && th >= 8) {
            fillPx(ctx, x + 2, y + 2, 1, 1, '#374357');
            fillPx(ctx, x + tw - 3, y + th - 3, 1, 1, '#374357');
          }
        }
      }
    }

    // 2.5D North Back Wall (5px Top Cap + 14px Front Face + Baseboard + 3px Floor Cast Shadow)
    for (let x = r.x; x < r.x + r.w; x++) {
      if (inRanges(x, r.doors.north)) {
        const even = ((x / 4) | 0) % 2 === 0;
        fillPx(ctx, x, r.y, 1, 19, even ? '#242e40' : '#1b2330');
        continue;
      }
      fillPx(ctx, x, r.y, 1, 1, '#090c14');
      fillPx(ctx, x, r.y + 1, 1, 4, r.wallTop);
      fillPx(ctx, x, r.y + 1, 1, 1, '#526075');
      fillPx(ctx, x, r.y + 5, 1, 1, '#0f172a');
      fillPx(ctx, x, r.y + 6, 1, 9, r.wallFaceHi);
      if (x % 12 === 0) fillPx(ctx, x, r.y + 6, 1, 9, r.wallFace);
      fillPx(ctx, x, r.y + 15, 1, 1, r.wallTrim);
      fillPx(ctx, x, r.y + 16, 1, 3, r.wallFace);
      fillPx(ctx, x, r.y + 19, 1, 3, 'rgba(0,0,0,0.42)');
    }

    // West & East Side Walls
    for (let y = r.y; y < r.y + r.h; y++) {
      if (!inRanges(y, r.doors.west)) {
        fillPx(ctx, r.x, y, 1, 1, '#090c14');
        fillPx(ctx, r.x + 1, y, 3, 1, r.wallTop);
        if (y >= fy && y < fy + fh) {
          fillPx(ctx, r.x + 4, y, 2, 1, 'rgba(0,0,0,0.32)');
        }
      }
      if (!inRanges(y, r.doors.east)) {
        fillPx(ctx, r.x + r.w - 4, y, 3, 1, r.wallTop);
        fillPx(ctx, r.x + r.w - 1, y, 1, 1, '#090c14');
      }
    }

    // South Wall Cap
    for (let x = r.x; x < r.x + r.w; x++) {
      if (!inRanges(x, r.doors.south)) {
        fillPx(ctx, x, r.y + r.h - 4, 1, 3, r.wallTop);
        fillPx(ctx, x, r.y + r.h - 4, 1, 1, '#475569');
        fillPx(ctx, x, r.y + r.h - 1, 1, 1, '#090c14');
      }
    }
  }

  // =========================================================================
  // DETAILED 2.5D PIXEL ART FURNITURE PER ROOM
  // =========================================================================
  function drawMedbayFurniture(ctx, r) {
    const cabX = r.x + 76;
    const cabY = r.y + 7;
    fillPx(ctx, cabX - 1, cabY + 1, 18, 11, 'rgba(0,0,0,0.45)');
    fillPx(ctx, cabX, cabY, 16, 11, '#e2e8f0');
    fillPx(ctx, cabX + 1, cabY + 1, 14, 9, '#f8fafc');
    fillPx(ctx, cabX + 7, cabY + 1, 1, 9, '#cbd5e1');
    fillPx(ctx, cabX + 3, cabY + 3, 3, 1, '#ef4444');
    fillPx(ctx, cabX + 4, cabY + 2, 1, 3, '#ef4444');
    fillPx(ctx, cabX + 10, cabY + 3, 4, 6, '#bae6fd');
    fillPx(ctx, cabX + 11, cabY + 5, 1, 3, '#10b981');
    fillPx(ctx, cabX + 13, cabY + 5, 1, 3, '#f43f5e');

    const bedXs = [r.x + 12, r.x + 42];
    for (const bx of bedXs) {
      const by = r.y + 20;
      fillPx(ctx, bx - 1, by + 4, 22, 26, 'rgba(0,0,0,0.38)');
      fillPx(ctx, bx, by, 20, 4, '#94a3b8');
      fillPx(ctx, bx + 1, by + 1, 18, 2, '#cbd5e1');
      fillPx(ctx, bx, by + 4, 20, 21, '#e2e8f0');
      fillPx(ctx, bx + 3, by + 5, 14, 5, '#ffffff');
      fillPx(ctx, bx + 3, by + 10, 14, 1, '#cbd5e1');
      fillPx(ctx, bx + 1, by + 11, 18, 13, '#0d9488');
      fillPx(ctx, bx + 1, by + 11, 18, 2, '#5eead4');
      fillPx(ctx, bx + 15, by + 13, 4, 11, '#0f766e');
      fillPx(ctx, bx, by + 24, 20, 3, '#64748b');
      fillPx(ctx, bx + 1, by + 27, 2, 2, '#334155');
      fillPx(ctx, bx + 17, by + 27, 2, 2, '#334155');
    }

    fillPx(ctx, r.x + 65, r.y + 22, 1, 15, '#cbd5e1');
    fillPx(ctx, r.x + 63, r.y + 36, 5, 2, '#64748b');
    fillPx(ctx, r.x + 66, r.y + 23, 3, 4, '#38bdf8');

    const mx = r.x + 98;
    const my = r.y + 20;
    fillPx(ctx, mx - 1, my + 8, 20, 15, 'rgba(0,0,0,0.4)');
    fillPx(ctx, mx, my, 18, 13, '#334155');
    fillPx(ctx, mx + 1, my + 1, 16, 1, '#64748b');
    fillPx(ctx, mx + 2, my + 2, 14, 8, '#05140d');
    fillPx(ctx, mx + 2, my + 13, 14, 8, '#475569');
    fillPx(ctx, mx + 4, my + 15, 10, 2, '#1e293b');
  }

  function drawCafeteriaFurniture(ctx, r) {
    fillPx(ctx, r.x + 110, r.y + 7, 34, 10, '#78350f');
    fillPx(ctx, r.x + 112, r.y + 8, 30, 8, '#14261c');
    fillPx(ctx, r.x + 115, r.y + 10, 10, 1, '#fde68a');
    fillPx(ctx, r.x + 115, r.y + 12, 16, 1, '#cbd5e1');
    fillPx(ctx, r.x + 115, r.y + 14, 12, 1, '#86efac');

    fillPx(ctx, r.x + 22, r.y + 6, 32, 9, '#475569');
    fillPx(ctx, r.x + 20, r.y + 13, 36, 3, '#64748b');

    const kx = r.x + 14;
    const ky = r.y + 20;
    fillPx(ctx, kx, ky + 4, 88, 12, 'rgba(0,0,0,0.38)');
    fillPx(ctx, kx, ky, 88, 6, '#cbd5e1');
    fillPx(ctx, kx, ky, 88, 1, '#f8fafc');
    fillPx(ctx, kx, ky + 6, 88, 8, '#573b26');
    fillPx(ctx, kx + 2, ky + 8, 24, 5, '#422c1c');
    fillPx(ctx, kx + 30, ky + 8, 24, 5, '#422c1c');
    fillPx(ctx, kx + 58, ky + 8, 26, 5, '#422c1c');
    fillPx(ctx, kx + 14, ky - 3, 10, 6, '#475569');
    fillPx(ctx, kx + 15, ky - 4, 8, 2, '#94a3b8');
    fillPx(ctx, kx + 16, ky - 2, 6, 2, '#ea580c');
    fillPx(ctx, kx + 46, ky + 1, 8, 3, '#f8fafc');
    fillPx(ctx, kx + 58, ky + 1, 12, 4, '#d97706');

    const tableXs = [r.x + 16, r.x + 94];
    for (const tx of tableXs) {
      const ty = r.y + 47;
      fillPx(ctx, tx - 1, ty + 3, 52, 16, 'rgba(0,0,0,0.4)');
      fillPx(ctx, tx, ty, 50, 10, '#854d27');
      fillPx(ctx, tx + 1, ty + 1, 48, 8, '#9a5b30');
      fillPx(ctx, tx, ty, 50, 1, '#b87343');
      fillPx(ctx, tx, ty + 10, 50, 4, '#5c3419');
      fillPx(ctx, tx + 3, ty + 14, 3, 3, '#3b2110');
      fillPx(ctx, tx + 44, ty + 14, 3, 3, '#3b2110');
      fillPx(ctx, tx + 10, ty + 3, 5, 3, '#e2e8f0');
      fillPx(ctx, tx + 26, ty + 4, 3, 3, '#38bdf8');
      fillPx(ctx, tx + 38, ty + 2, 5, 3, '#fde68a');
    }
  }

  function drawStorageFurniture(ctx, r) {
    fillPx(ctx, r.x + 48, r.y + 7, 36, 13, '#1e293b');
    fillPx(ctx, r.x + 49, r.y + 11, 34, 1, '#64748b');
    fillPx(ctx, r.x + 49, r.y + 16, 34, 1, '#64748b');
    fillPx(ctx, r.x + 52, r.y + 8, 7, 3, '#d97706');
    fillPx(ctx, r.x + 62, r.y + 8, 9, 3, '#94a3b8');
    fillPx(ctx, r.x + 54, r.y + 13, 8, 3, '#dc2626');
    fillPx(ctx, r.x + 66, r.y + 12, 10, 4, '#b45309');

    function drawCrate(cx, cy, w, h) {
      fillPx(ctx, cx - 1, cy + 3, w + 3, h + 1, 'rgba(0,0,0,0.45)');
      fillPx(ctx, cx, cy, w, h - 5, '#b47842');
      fillPx(ctx, cx + 1, cy + 1, w - 2, h - 7, '#9a6232');
      for (let i = 2; i < w - 3 && i < h - 7; i++) {
        fillPx(ctx, cx + i, cy + i, 2, 1, '#b47842');
      }
      fillPx(ctx, cx, cy + h - 5, w, 5, '#6e421f');
      fillPx(ctx, cx + 1, cy + h - 4, w - 2, 3, '#593417');
    }

    drawCrate(r.x + 8, r.y + 20, 18, 17);
    drawCrate(r.x + 27, r.y + 22, 15, 15);
    drawCrate(r.x + 12, r.y + 13, 14, 13);

    drawCrate(r.x + 96, r.y + 21, 20, 18);
    drawCrate(r.x + 100, r.y + 40, 16, 15);

    const barrelXs = [r.x + 84, r.x + 71];
    for (const bx of barrelXs) {
      const by = r.y + 21;
      fillPx(ctx, bx, by + 4, 12, 13, 'rgba(0,0,0,0.42)');
      fillPx(ctx, bx + 1, by, 10, 4, '#92572a');
      fillPx(ctx, bx + 2, by + 1, 8, 2, '#784520');
      fillPx(ctx, bx, by + 3, 12, 11, '#7c4722');
      fillPx(ctx, bx + 9, by + 3, 3, 11, '#593116');
      fillPx(ctx, bx, by + 5, 12, 2, '#334155');
      fillPx(ctx, bx, by + 10, 12, 2, '#334155');
    }

    fillPx(ctx, r.x + 64, r.y + 6, 1, 13, '#0f172a');
  }

  function drawHallFurniture(ctx, r) {
    const bannerXs = [r.x + 26, r.x + 54, r.x + 102, r.x + 130];
    for (const bx of bannerXs) {
      fillPx(ctx, bx, r.y + 7, 8, 10, '#7f1d1d');
      fillPx(ctx, bx, r.y + 7, 8, 1, '#fbbf24');
      fillPx(ctx, bx + 1, r.y + 8, 6, 8, '#991b1b');
      fillPx(ctx, bx + 3, r.y + 10, 2, 4, '#fbbf24');
    }

    const cx = r.x + Math.floor(r.w / 2);
    const cy = r.y + 92;

    const stoolOffsets = [
      [-24, -14], [0, -17], [24, -14],
      [-31, 2], [31, 2],
      [-22, 17], [0, 20], [22, 17]
    ];
    for (const [sx, sy] of stoolOffsets) {
      fillPx(ctx, cx + sx - 4, cy + sy - 2, 8, 7, 'rgba(0,0,0,0.4)');
      fillPx(ctx, cx + sx - 4, cy + sy - 4, 8, 5, '#78350f');
      fillPx(ctx, cx + sx - 3, cy + sy - 3, 6, 3, '#b45309');
    }

    fillPx(ctx, cx - 26, cy - 8, 52, 28, 'rgba(0,0,0,0.48)');
    fillPx(ctx, cx - 22, cy - 11, 44, 32, 'rgba(0,0,0,0.35)');

    fillPx(ctx, cx - 25, cy - 3, 50, 17, '#451a03');
    fillPx(ctx, cx - 21, cy + 12, 42, 4, '#451a03');
    fillPx(ctx, cx - 15, cy + 15, 30, 3, '#2e1002');

    fillPx(ctx, cx - 16, cy - 14, 32, 28, '#7c3f18');
    fillPx(ctx, cx - 22, cy - 11, 44, 22, '#7c3f18');
    fillPx(ctx, cx - 25, cy - 7, 50, 14, '#7c3f18');

    fillPx(ctx, cx - 14, cy - 12, 28, 24, '#924c1f');
    fillPx(ctx, cx - 20, cy - 9, 40, 18, '#924c1f');
    fillPx(ctx, cx - 22, cy - 5, 44, 10, '#924c1f');
    fillPx(ctx, cx - 14, cy - 12, 28, 1, '#b86832');

    fillPx(ctx, cx - 14, cy - 5, 6, 5, '#e2e8f0');
    fillPx(ctx, cx - 13, cy - 4, 4, 1, '#64748b');
    fillPx(ctx, cx + 10, cy + 2, 6, 4, '#fef3c7');
    fillPx(ctx, cx - 9, cy + 4, 5, 4, '#e2e8f0');
    fillPx(ctx, cx - 2, cy - 2, 4, 4, '#d97706');
    fillPx(ctx, cx - 3, cy - 5, 1, 3, '#fef3c7');
    fillPx(ctx, cx, cy - 6, 1, 4, '#fef3c7');
    fillPx(ctx, cx + 2, cy - 5, 1, 3, '#fef3c7');
  }

  function drawArchiveFurniture(ctx, r) {
    function drawBookshelf(sx, sy, w) {
      fillPx(ctx, sx, sy + 4, w, 17, 'rgba(0,0,0,0.45)');
      fillPx(ctx, sx, sy, w, 3, '#78350f');
      fillPx(ctx, sx, sy, w, 1, '#9a4a1a');
      fillPx(ctx, sx, sy + 3, w, 16, '#451a03');
      const bookColors = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#0891b2', '#e11d48', '#ca8a04'];
      for (let row = 0; row < 3; row++) {
        const ry = sy + 4 + row * 5;
        fillPx(ctx, sx + 2, ry + 4, w - 4, 1, '#78350f');
        for (let bx = sx + 2; bx < sx + w - 3; bx += 2) {
          const col = bookColors[(bx + row * 3) % bookColors.length];
          const bh = (bx + row) % 3 === 0 ? 3 : 4;
          fillPx(ctx, bx, ry + (4 - bh), 2, bh, col);
        }
      }
    }

    drawBookshelf(r.x + 6, r.y + 5, 44);
    drawBookshelf(r.x + 78, r.y + 5, 42);

    const dx = r.x + 10;
    const dy = r.y + 42;
    fillPx(ctx, dx - 1, dy + 4, 38, 17, 'rgba(0,0,0,0.44)');
    fillPx(ctx, dx, dy, 36, 11, '#6b3719');
    fillPx(ctx, dx + 1, dy + 1, 34, 9, '#854621');
    fillPx(ctx, dx, dy + 11, 36, 6, '#4a240f');
    fillPx(ctx, dx + 5, dy + 13, 8, 2, '#2e1508');
    fillPx(ctx, dx + 23, dy + 13, 8, 2, '#2e1508');
    fillPx(ctx, dx + 13, dy + 2, 11, 6, '#f8fafc');
    fillPx(ctx, dx + 18, dy + 2, 1, 6, '#94a3b8');
    fillPx(ctx, dx + 14, dy + 4, 3, 1, '#475569');
    fillPx(ctx, dx + 20, dy + 4, 3, 1, '#dc2626');
    fillPx(ctx, dx + 4, dy + 4, 4, 3, '#d97706');
    fillPx(ctx, dx + 3, dy + 1, 6, 3, '#10b981');
    fillPx(ctx, dx + 4, dy + 1, 4, 1, '#6ee7b7');
  }

  function drawGeneratorFurniture(ctx, r) {
    fillPx(ctx, r.x + 10, r.y + 9, 36, 2, '#475569');
    fillPx(ctx, r.x + 10, r.y + 14, 36, 2, '#334155');
    fillPx(ctx, r.x + 24, r.y + 8, 6, 6, '#e2e8f0');
    fillPx(ctx, r.x + 26, r.y + 9, 2, 3, '#ef4444');
    fillPx(ctx, r.x + 84, r.y + 7, 30, 10, '#111827');
    fillPx(ctx, r.x + 87, r.y + 9, 3, 2, '#22c55e');
    fillPx(ctx, r.x + 92, r.y + 9, 3, 2, '#eab308');
    fillPx(ctx, r.x + 97, r.y + 9, 3, 2, '#ef4444');

    fillPx(ctx, r.x + 42, r.y + 38, 22, 2, '#090d14');
    fillPx(ctx, r.x + 38, r.y + 40, 6, 2, '#090d14');
    fillPx(ctx, r.x + 52, r.y + 46, 14, 2, '#111827');

    const gx = r.x + 62;
    const gy = r.y + 28;
    const gw = 54;
    const gh = 38;
    for (let x = gx; x < gx + gw; x += 4) {
      fillPx(ctx, x, gy, 2, 2, '#eab308');
      fillPx(ctx, x + 2, gy, 2, 2, '#111827');
      fillPx(ctx, x, gy + gh - 2, 2, 2, '#eab308');
      fillPx(ctx, x + 2, gy + gh - 2, 2, 2, '#111827');
    }
    for (let y = gy; y < gy + gh; y += 4) {
      fillPx(ctx, gx, y, 2, 2, '#eab308');
      fillPx(ctx, gx, y + 2, 2, 2, '#111827');
      fillPx(ctx, gx + gw - 2, y, 2, 2, '#eab308');
      fillPx(ctx, gx + gw - 2, y + 2, 2, 2, '#111827');
    }

    fillPx(ctx, gx + 4, gy + 7, 46, 27, 'rgba(0,0,0,0.5)');
    fillPx(ctx, gx + 5, gy + 4, 44, 18, '#334155');
    fillPx(ctx, gx + 6, gy + 5, 42, 15, '#475569');
    fillPx(ctx, gx + 5, gy + 22, 44, 9, '#1e293b');
    for (const cxOff of [9, 15, 35, 41]) {
      fillPx(ctx, gx + cxOff, gy + 6, 4, 13, '#b45309');
      fillPx(ctx, gx + cxOff + 1, gy + 6, 2, 13, '#f59e0b');
    }
    fillPx(ctx, gx + 21, gy + 5, 12, 15, '#082f49');
    fillPx(ctx, gx + 23, gy + 7, 8, 11, '#0284c7');
    fillPx(ctx, gx + 25, gy + 8, 4, 9, '#7dd3fc');
  }

  // =========================================================================
  // NIGHT SLEEPING COT / DORM AMBIANCE RENDERER (Pure Pixel Layer)
  // =========================================================================
  function drawNightSleepingCots(ctx, sortedActors, opts, nowMs) {
    for (const actor of sortedActors) {
      if (actor.roomId === 'HALL') continue;
      if (!Number.isFinite(actor.nightCotX) || !Number.isFinite(actor.nightCotY)) continue;

      const cx = Math.round(actor.nightCotX);
      const cy = Math.round(actor.nightCotY);
      const palIdx = Math.abs(Math.floor(Number(actor.seat) || 1) - 1) % NIGHT_BLANKET_PALETTES.length;
      const [blanketCol, blanketHi] = NIGHT_BLANKET_PALETTES[palIdx];
      const isTyping = opts.typingSet.has(actor.id);

      // Ground drop shadow
      fillPx(ctx, cx - 7, cy - 12, 15, 16, 'rgba(0, 0, 0, 0.36)');

      // Compact 2.5D wooden/steel night cot frame
      fillPx(ctx, cx - 7, cy - 14, 14, 3, '#334155');
      fillPx(ctx, cx - 6, cy - 14, 12, 1, '#64748b');
      fillPx(ctx, cx - 7, cy - 11, 14, 14, '#1e293b');
      fillPx(ctx, cx - 6, cy - 10, 12, 12, '#334155');

      // Pillow at top of cot
      fillPx(ctx, cx - 5, cy - 10, 10, 4, '#cbd5e1');
      fillPx(ctx, cx - 4, cy - 10, 8, 2, '#f1f5f9');

      // Blanket base on lower half of cot
      fillPx(ctx, cx - 6, cy - 5, 12, 7, blanketCol);
      fillPx(ctx, cx - 6, cy - 5, 12, 1, blanketHi);

      // Footboard rail
      fillPx(ctx, cx - 7, cy + 2, 14, 2, '#1e293b');
      fillPx(ctx, cx - 6, cy + 2, 12, 1, '#475569');

      // Subtle warm bedside night-lamp dot (dims softly when sleeping, bright cyan pulse when awake/acting)
      const lampBlink = Math.floor(nowMs / 520 + actor.seed) % 2 === 0;
      if (isTyping) {
        fillPx(ctx, cx + 8, cy - 12, 2, 2, lampBlink ? '#38bdf8' : '#7dd3fc');
      } else {
        fillPx(ctx, cx + 8, cy - 12, 1, 1, lampBlink ? 'rgba(253, 224, 71, 0.65)' : 'rgba(251, 191, 36, 0.35)');
      }
    }
  }

  // =========================================================================
  // 2.5D PIXEL CHIBI CHARACTER SPRITE RENDERER (Pure Pixel Layer)
  // =========================================================================
  function drawChibiCharacter(ctx, actor, nowMs, opts, phase) {
    const x = Math.round(actor.x);
    const y = Math.round(actor.y);
    const pal = actor.palette;
    const isMoving = actor.isMoving;
    const isTyping = opts.typingSet.has(actor.id);
    const isSleeping = phase === 'NIGHT' && !isTyping && !isMoving && actor.roomId !== 'HALL';
    const isNightAwake = phase === 'NIGHT' && isTyping;
    const walkFrame = isMoving ? (Math.floor(nowMs / 130) % 2) : -1;
    const bob = isMoving
      ? 0
      : isSleeping
        ? (Math.sin(nowMs / 720 + actor.seed) > 0.55 ? -1 : 0)
        : (Math.sin(nowMs / 340 + actor.seed) > 0.35 ? -1 : 0);
    const flip = actor.facingLeft ? -1 : 1;

    const isHovered = opts.hoverPlayerId === actor.id;
    const isFollowed = camera.followEnabled && camera.lastFollowedActorId === actor.id;

    const speech = recentSpeechByPlayer.get(actor.id);
    const speaking = speech && speech.expiresAt > nowMs && phase !== 'NIGHT';
    if (speaking && !lowGraphics) {
      fillPx(ctx, x - 8, y - 2, 16, 5, 'rgba(255,205,108,.24)');
      fillPx(ctx, x - 6, y + 3, 12, 1, '#ffda86');
    }
    // 1. Ground shadow oval
    fillPx(ctx, x - 5, y - 1, 10, 3, 'rgba(0, 0, 0, 0.48)');

    // Selection / Typing / Follow ground ring
    if (isHovered || isTyping || isFollowed) {
      const ringCol = isTyping ? '#38bdf8' : isHovered ? '#fde047' : '#34d399';
      fillPx(ctx, x - 6, y - 1, 12, 1, ringCol);
      fillPx(ctx, x - 6, y + 2, 12, 1, ringCol);
      fillPx(ctx, x - 7, y, 1, 2, ringCol);
      fillPx(ctx, x + 6, y, 1, 2, ringCol);
    }

    // 2. Mental State Pixel Aura (BREAKDOWN red crackle / AWAKENED cyan sparks)
    if (actor.mentalState === 'BREAKDOWN') {
      const flick = Math.floor(nowMs / 110 + actor.seed) % 3;
      fillPx(ctx, x - 7, y - 13 + flick, 1, 3, '#ef4444');
      fillPx(ctx, x + 6, y - 15 + ((flick + 1) % 3), 1, 3, '#f87171');
      fillPx(ctx, x - 5 + flick * 4, y - 20, 2, 1, '#fca5a5');
    } else if (actor.mentalState === 'AWAKENED') {
      const flick = Math.floor(nowMs / 140 + actor.seed) % 3;
      fillPx(ctx, x - 7, y - 14 - flick, 1, 2, '#38bdf8');
      fillPx(ctx, x + 6, y - 12 - ((flick + 1) % 3), 1, 2, '#7dd3fc');
      fillPx(ctx, x - 4 + flick * 3, y - 20, 1, 1, '#e0f2fe');
    }

    // 3. Back Hair
    const hy = y - 18 + bob;
    if (pal.hairStyle === 'long_cultivator' || pal.hairStyle === 'long_wavy') {
      fillPx(ctx, x - 5, hy + 4, 10, 10, pal.hair);
    } else if (pal.hairStyle === 'high_ponytail') {
      const pxOff = flip > 0 ? -6 : 4;
      fillPx(ctx, x + pxOff, hy + 1, 2, 5, pal.hair);
    } else if (pal.hairStyle === 'side_bun') {
      const bxOff = flip > 0 ? -6 : 4;
      fillPx(ctx, x + bxOff, hy + 4, 2, 3, pal.hair);
    } else if (pal.hairStyle === 'senku_spiky') {
      fillPx(ctx, x - 4, hy - 2, 8, 3, pal.hairHi || '#4ade80');
      fillPx(ctx, x - 3, hy - 3, 2, 2, pal.hairTip || '#16a34a');
      fillPx(ctx, x, hy - 4, 2, 2, pal.hairTip || '#16a34a');
      fillPx(ctx, x + 2, hy - 3, 2, 2, pal.hairTip || '#16a34a');
    }

    // 4. 2-Frame Walking Legs & Shoes
    const pants = pal.pants || '#1e293b';
    const shoe = '#090b10';
    if (walkFrame === 0) {
      fillPx(ctx, x - 3, y - 4, 2, 2, pants);
      fillPx(ctx, x - 3, y - 2, 2, 1, shoe);
      fillPx(ctx, x + 1, y - 4, 2, 3, pants);
      fillPx(ctx, x + 1, y - 1, 2, 1, shoe);
    } else if (walkFrame === 1) {
      fillPx(ctx, x - 3, y - 4, 2, 3, pants);
      fillPx(ctx, x - 3, y - 1, 2, 1, shoe);
      fillPx(ctx, x + 1, y - 4, 2, 2, pants);
      fillPx(ctx, x + 1, y - 2, 2, 1, shoe);
    } else {
      fillPx(ctx, x - 3, y - 4, 2, 3, pants);
      fillPx(ctx, x + 1, y - 4, 2, 3, pants);
      fillPx(ctx, x - 3, y - 1, 2, 1, shoe);
      fillPx(ctx, x + 1, y - 1, 2, 1, shoe);
    }

    // 5. Chibi Torso, Outfit & Swinging Arms
    const ty = y - 10 + bob;
    fillPx(ctx, x - 5, ty, 10, 6, '#090c12');
    fillPx(ctx, x - 4, ty + 1, 8, 5, pal.coat);
    fillPx(ctx, x + 2, ty + 1, 2, 5, pal.coatShadow);
    fillPx(ctx, x - 1, ty + 1, 2, 3, pal.inner);
    if (pal.outfitStyle === 'crimson_robe') {
      fillPx(ctx, x - 4, ty + 4, 8, 3, pal.coat);
      fillPx(ctx, x - 2, ty + 1, 1, 5, '#dc2626');
      fillPx(ctx, x + 1, ty + 2, 1, 4, '#dc2626');
    } else if (pal.outfitStyle === 'steward_gold') {
      fillPx(ctx, x - 3, ty, 1, 3, '#fbbf24');
      fillPx(ctx, x + 2, ty, 1, 3, '#fbbf24');
    } else if (pal.outfitStyle === 'emerald_scarf') {
      fillPx(ctx, x - 3, ty, 6, 2, '#059669');
    }

    const armSwingL = walkFrame === 0 ? -1 : walkFrame === 1 ? 1 : 0;
    const armSwingR = -armSwingL;
    fillPx(ctx, x - 5, ty + 3 + armSwingL, 1, 2, pal.skin);
    fillPx(ctx, x + 4, ty + 3 + armSwingR, 1, 2, pal.skinShadow);

    // Tucked night blanket band across lower legs when resting on cot
    if (isSleeping) {
      const palIdx = Math.abs(Math.floor(Number(actor.seat) || 1) - 1) % NIGHT_BLANKET_PALETTES.length;
      const [blanketCol, blanketHi] = NIGHT_BLANKET_PALETTES[palIdx];
      fillPx(ctx, x - 5, y - 5, 10, 5, blanketCol);
      fillPx(ctx, x - 5, y - 5, 10, 1, blanketHi);
    }

    // 6. Chibi Head, Face & Eyes
    fillPx(ctx, x - 5, hy, 10, 8, '#090c12');
    fillPx(ctx, x - 4, hy + 1, 8, 7, pal.skin);
    fillPx(ctx, x + 2, hy + 2, 2, 6, pal.skinShadow);

    const eyeShift = actor.facingLeft ? -1 : 0;
    const leftEyeX = x - 2 + eyeShift;
    const rightEyeX = x + 1 + eyeShift;
    const eyeY = hy + 4;

    const blinking = (nowMs + actor.seed % 4200) % 4200 < 145;
    if (blinking || isSleeping || (phase === 'NIGHT' && !isTyping && !isMoving)) {
      // Closed resting eyes during NIGHT unless actively scheming/typing
      fillPx(ctx, leftEyeX, eyeY + 1, 2, 1, '#090b10');
      fillPx(ctx, rightEyeX, eyeY + 1, 2, 1, '#090b10');
    } else if (actor.stress >= 75) {
      fillPx(ctx, leftEyeX, eyeY, 2, 2, '#ffffff');
      fillPx(ctx, rightEyeX, eyeY, 2, 2, '#ffffff');
      fillPx(ctx, leftEyeX + 1, eyeY + 1, 1, 1, '#090b10');
      fillPx(ctx, rightEyeX + 1, eyeY + 1, 1, 1, '#090b10');
      fillPx(ctx, x + 4, hy + 2, 1, 2, '#38bdf8');
    } else if (pal.eyes === 'demonic') {
      fillPx(ctx, leftEyeX, eyeY, 1, 2, '#090b10');
      fillPx(ctx, rightEyeX, eyeY, 1, 2, '#ef4444');
    } else if (pal.eyes === 'senku_smirk') {
      fillPx(ctx, leftEyeX, eyeY, 1, 2, '#dc2626');
      fillPx(ctx, rightEyeX, eyeY, 1, 2, '#dc2626');
    } else {
      fillPx(ctx, leftEyeX, eyeY, 1, 2, '#090b10');
      fillPx(ctx, rightEyeX, eyeY, 1, 2, '#090b10');
    }

    if (speaking && Math.floor(nowMs / 190) % 2) {
      fillPx(ctx, x - 1 + eyeShift, hy + 7, 2, 1, '#78342d');
    }
    if (pal.darkCircles) {
      fillPx(ctx, leftEyeX, eyeY + 2, 1, 1, '#64748b');
      fillPx(ctx, rightEyeX, eyeY + 2, 1, 1, '#64748b');
    }
    if (pal.glasses && pal.glasses !== 'none') {
      fillPx(ctx, leftEyeX - 1, eyeY, 6, 1, '#cbd5e1');
    }

    // 7. Front Hair / Cap Crown
    if (pal.hairStyle === 'trucker_cap') {
      fillPx(ctx, x - 4, hy, 8, 3, '#334155');
      fillPx(ctx, x - 5 + eyeShift, hy + 2, 10, 1, '#0f172a');
      fillPx(ctx, x - 1, hy + 1, 2, 1, pal.accent);
    } else if (pal.hairStyle === 'senku_spiky') {
      fillPx(ctx, x - 4, hy, 8, 3, pal.hair);
      fillPx(ctx, x - 3, hy, 6, 1, pal.hairHi || '#4ade80');
      fillPx(ctx, x - 1, hy + 3, 1, 2, pal.hair);
      fillPx(ctx, x + 1, hy + 3, 1, 2, pal.hair);
    } else if (pal.hairStyle === 'l_shaggy') {
      fillPx(ctx, x - 5, hy - 1, 10, 4, pal.hair);
      fillPx(ctx, x - 3, hy - 2, 2, 1, pal.hair);
      fillPx(ctx, x + 1, hy - 2, 3, 1, pal.hair);
      fillPx(ctx, x - 4, hy + 3, 2, 2, pal.hair);
      fillPx(ctx, x, hy + 3, 1, 2, pal.hair);
      fillPx(ctx, x + 3, hy + 3, 2, 2, pal.hair);
      fillPx(ctx, x - 2, hy, 3, 1, pal.hairHi);
    } else {
      fillPx(ctx, x - 4, hy, 8, 3, pal.hair);
      fillPx(ctx, x - 5, hy + 1, 2, 3, pal.hair);
      fillPx(ctx, x + 3, hy + 1, 2, 3, pal.hair);
      fillPx(ctx, x - 2, hy + 1, 4, 1, pal.hairHi);
      if (pal.hairStyle === 'medium_clip') {
        fillPx(ctx, x + 2, hy + 2, 2, 1, pal.accent);
      }
    }

    // Subtle floating pixel sleep "z" mote in NIGHT phase (or awake glint when acting)
    if (isSleeping || (phase === 'NIGHT' && !isTyping && !isMoving)) {
      const zStep = Math.floor((nowMs / 480 + actor.seed * 2) % 3);
      const zx = x + 6 + zStep;
      const zy = hy - 2 - zStep * 2;
      fillPx(ctx, zx, zy, 3, 1, 'rgba(186, 230, 253, 0.8)');
      fillPx(ctx, zx + 1, zy + 1, 1, 1, 'rgba(148, 163, 184, 0.85)');
      fillPx(ctx, zx, zy + 2, 3, 1, 'rgba(186, 230, 253, 0.8)');
    } else if (isNightAwake) {
      const glint = Math.floor(nowMs / 240 + actor.seed) % 2 === 0;
      fillPx(ctx, x + 6, hy - 2, 2, 2, glint ? '#38bdf8' : '#e0f2fe');
    }
  }

  // =========================================================================
  // CRIME SCENE CHALK OUTLINE & PIXEL SKULL RENDERER
  // =========================================================================
  function drawCrimeSceneMarker(ctx, room, nowMs) {
    const cx = room.id === 'HALL' ? room.x + 36 : room.x + Math.floor(room.w / 2);
    const cy = room.id === 'HALL' ? room.y + 132 : room.y + Math.floor(room.h * 0.66);

    fillPx(ctx, cx - 9, cy - 3, 14, 7, 'rgba(127, 29, 29, 0.72)');
    fillPx(ctx, cx - 6, cy - 5, 9, 10, 'rgba(153, 27, 27, 0.78)');
    fillPx(ctx, cx + 6, cy + 2, 3, 2, 'rgba(185, 28, 28, 0.75)');

    const chalk = 'rgba(248, 250, 252, 0.85)';
    fillPx(ctx, cx - 8, cy - 3, 4, 4, chalk);
    fillPx(ctx, cx - 7, cy - 2, 2, 2, '#5c1118');
    fillPx(ctx, cx - 4, cy - 2, 7, 1, chalk);
    fillPx(ctx, cx - 4, cy + 1, 7, 1, chalk);
    fillPx(ctx, cx - 3, cy - 5, 1, 3, chalk);
    fillPx(ctx, cx - 1, cy + 2, 1, 3, chalk);
    fillPx(ctx, cx + 3, cy - 3, 5, 1, chalk);
    fillPx(ctx, cx + 3, cy + 2, 5, 1, chalk);

    for (let i = 0; i < 18; i += 2) {
      const col = (i / 2) % 2 === 0 ? '#facc15' : '#111827';
      fillPx(ctx, room.x + room.w - 24 + i, room.y + 20 + Math.floor(i * 0.5), 2, 2, col);
    }

    const bob = Math.sin(nowMs / 240) > 0 ? -1 : 0;
    const sx = cx - 4;
    const sy = cy - 16 + bob;
    fillPx(ctx, sx, sy + 1, 9, 7, '#090b10');
    fillPx(ctx, sx + 1, sy, 7, 6, '#f8fafc');
    fillPx(ctx, sx + 2, sy + 6, 5, 2, '#e2e8f0');
    fillPx(ctx, sx + 2, sy + 2, 2, 2, '#090b10');
    fillPx(ctx, sx + 5, sy + 2, 2, 2, '#090b10');
    fillPx(ctx, sx + 3, sy + 6, 1, 2, '#090b10');
    fillPx(ctx, sx + 5, sy + 6, 1, 2, '#090b10');
  }

  // =========================================================================
  // ANIMATED ROOM DETAILS, LIGHTING & WORLD-SPACE PIXEL FRAMES
  // =========================================================================
  function drawAnimatedFurnitureFX(ctx, nowMs, phase) {
    // 1. MEDBAY: Blinking & scrolling green ECG heart monitor
    const med = ROOMS.MEDBAY;
    const sx = med.x + 100;
    const sy = med.y + 22;
    fillPx(ctx, sx, sy, 14, 8, '#04120b');
    const pulseX = Math.floor(nowMs / 90) % 14;
    for (let i = 0; i < 14; i++) {
      let py = sy + 5;
      const dist = (pulseX - i + 14) % 14;
      if (dist === 1) py = sy + 2;
      else if (dist === 2) py = sy + 6;
      else if (dist === 3) py = sy + 4;
      fillPx(ctx, sx + i, py, 1, 1, dist <= 3 ? '#4ade80' : '#15803d');
    }
    if (Math.floor(nowMs / 450) % 2 === 0) {
      fillPx(ctx, sx + 12, sy + 1, 1, 1, '#4ade80');
    }

    // 2. CAFETERIA: Rising 1px pixel steam from soup pot
    const caf = ROOMS.CAFETERIA;
    const step = Math.floor(nowMs / 280) % 4;
    fillPx(ctx, caf.x + 31, caf.y + 13 - step, 1, 2, 'rgba(241, 245, 249, 0.55)');
    fillPx(ctx, caf.x + 34, caf.y + 14 - ((step + 2) % 4), 1, 2, 'rgba(241, 245, 249, 0.45)');

    // 3. STORAGE: Warm hanging tungsten bulb
    const sto = ROOMS.STORAGE;
    const flick = Math.sin(nowMs / 190) > -0.85;
    fillPx(ctx, sto.x + 63, sto.y + 18, 3, 3, flick ? '#fde047' : '#ca8a04');
    fillPx(ctx, sto.x + 64, sto.y + 19, 1, 1, '#ffffff');

    // 4. HALL: Flickering candle flames on conference table centerpiece (extinguished when HALL is empty at NIGHT)
    if (phase !== 'NIGHT') {
      const hal = ROOMS.HALL;
      const hcx = hal.x + Math.floor(hal.w / 2);
      const hcy = hal.y + 92;
      const cFlick = Math.floor(nowMs / 160) % 2;
      fillPx(ctx, hcx - 3, hcy - 6 + cFlick, 1, 1, '#fde047');
      fillPx(ctx, hcx, hcy - 7 + (1 - cFlick), 1, 1, '#fb923c');
      fillPx(ctx, hcx + 2, hcy - 6 + cFlick, 1, 1, '#fde047');
    }

    // 5. GENERATOR: Animated cyan electric sparks & humming core
    const gen = ROOMS.GENERATOR;
    const gx = gen.x + 62;
    const gy = gen.y + 28;
    const sparkPhase = Math.floor(nowMs / 95) % 6;
    fillPx(ctx, gx + 25, gy + 8, 4, 9, sparkPhase % 2 === 0 ? '#bae6fd' : '#38bdf8');
    if (sparkPhase === 0) {
      fillPx(ctx, gx + 19, gy + 7, 2, 1, '#e0f2fe');
      fillPx(ctx, gx + 18, gy + 8, 1, 2, '#38bdf8');
    } else if (sparkPhase === 2) {
      fillPx(ctx, gx + 33, gy + 12, 2, 1, '#e0f2fe');
      fillPx(ctx, gx + 35, gy + 10, 1, 2, '#38bdf8');
    } else if (sparkPhase === 4) {
      fillPx(ctx, gx + 26, gy + 3, 1, 2, '#e0f2fe');
      fillPx(ctx, gx + 24, gy + 2, 2, 1, '#38bdf8');
    }
  }

  function drawFloorLight(ctx, phase, slot, clock) {
    const daylight = phase === 'DAY' && slot !== 'EVENING';
    for (const room of ROOM_LIST) {
      const x = room.x + room.w / 2;
      const y = room.y + room.h * .55;
      const radius = room.w * .48;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, room.accent + (daylight ? '23' : '38'));
      glow.addColorStop(1, room.accent + '00');
      ctx.fillStyle = glow;
      ctx.fillRect(room.x + 4, room.y + 19, room.w - 8, room.h - 23);
      if (!daylight || room.id === 'GENERATOR') continue;
      const angle = slot === 'AFTERNOON' ? -1 : 1;
      const start = Math.round(x - 14 * angle);
      for (let row = 0; row < 40; row++) {
        const left = start + angle * Math.floor(row / 2);
        const top = room.y + 19 + row * 2;
        const light = 'rgba(255,224,160,' + (40 - row) / 310 + ')';
        fillPx(ctx, left, top, 14, 2, light);
        fillPx(ctx, left + 17, top, 5, 2, light);
      }
      for (let i = 0; i < 7; i++) {
        const rise = Math.floor(clock / 150 + i * 23 + room.x) % 55;
        const px = start + angle * Math.floor((55 - rise) / 4) + (i * 5) % 21;
        fillPx(ctx, px, room.y + 74 - rise, 1, 1, 'rgba(255,241,184,.48)');
      }
    }
  }

  function drawTimeOfDayLighting(ctx, phase, timeSlot, nowMs) {
    let ambient = null;
    let lampGlowAlpha = 0.08;

    if (phase === 'NIGHT') {
      ambient = 'rgba(5, 10, 28, 0.54)';
      lampGlowAlpha = 0.34;
    } else if (phase === 'PRE_GAME') {
      ambient = 'rgba(12, 18, 32, 0.24)';
      lampGlowAlpha = 0.2;
    } else if (phase === 'DAY') {
      if (timeSlot === 'MORNING') {
        ambient = 'rgba(251, 146, 60, 0.07)';
        lampGlowAlpha = 0.08;
      } else if (timeSlot === 'NOON') {
        ambient = null;
        lampGlowAlpha = 0.05;
      } else if (timeSlot === 'AFTERNOON') {
        ambient = 'rgba(245, 158, 11, 0.13)';
        lampGlowAlpha = 0.14;
      } else if (timeSlot === 'EVENING') {
        ambient = 'rgba(24, 11, 38, 0.32)';
        lampGlowAlpha = 0.28;
      }
    }

    if (ambient) {
      fillPx(ctx, -WORLD_PAD, -WORLD_PAD, BUFFER_W, BUFFER_H, ambient);
    }

    // Extra deep shadow over empty HALL during NIGHT so surrounding sleeping quarters stand out
    const hal = ROOMS.HALL;
    if (phase === 'NIGHT') {
      fillPx(ctx, hal.x + 4, hal.y + 19, hal.w - 8, hal.h - 23, 'rgba(3, 6, 18, 0.34)');
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (phase !== 'NIGHT') {
      const hcx = hal.x + Math.floor(hal.w / 2);
      const hcy = hal.y + 92;
      fillPx(ctx, hcx - 38, hcy - 24, 76, 48, `rgba(251, 191, 36, ${(lampGlowAlpha * 0.42).toFixed(3)})`);
      fillPx(ctx, hcx - 22, hcy - 14, 44, 28, `rgba(253, 224, 71, ${(lampGlowAlpha * 0.48).toFixed(3)})`);
    }

    const sto = ROOMS.STORAGE;
    fillPx(ctx, sto.x + 44, sto.y + 18, 40, 38, `rgba(251, 191, 36, ${(lampGlowAlpha * 0.45).toFixed(3)})`);
    fillPx(ctx, sto.x + 54, sto.y + 20, 20, 22, `rgba(254, 240, 138, ${(lampGlowAlpha * 0.5).toFixed(3)})`);

    const arc = ROOMS.ARCHIVE;
    fillPx(ctx, arc.x + 8, arc.y + 38, 28, 22, `rgba(52, 211, 153, ${(lampGlowAlpha * 0.42).toFixed(3)})`);

    const med = ROOMS.MEDBAY;
    fillPx(ctx, med.x + 96, med.y + 18, 22, 16, `rgba(74, 222, 128, ${(lampGlowAlpha * 0.45).toFixed(3)})`);

    const gen = ROOMS.GENERATOR;
    const pulse = 0.85 + 0.15 * Math.sin(nowMs / 180);
    const genAlpha = Math.min(0.35, (lampGlowAlpha + 0.08) * pulse);
    fillPx(ctx, gen.x + 74, gen.y + 28, 30, 26, `rgba(56, 189, 248, ${(genAlpha * 0.55).toFixed(3)})`);
    fillPx(ctx, gen.x + 82, gen.y + 32, 14, 17, `rgba(186, 230, 253, ${(genAlpha * 0.65).toFixed(3)})`);

    ctx.restore();
  }

  function drawWorldRoomFrames(ctx, opts, crimeRoomId, nowMs) {
    for (const r of ROOM_LIST) {
      const isActive = opts.activeRoomId === r.id;
      const isHovered = opts.hoverRoomId === r.id && !opts.hoverPlayerId;
      const isCrime = crimeRoomId === r.id;

      if (isActive) {
        const camCol = '#38bdf8';
        const goldCol = '#fbbf24';
        fillPx(ctx, r.x, r.y, r.w, 1, camCol);
        fillPx(ctx, r.x, r.y + r.h - 1, r.w, 1, camCol);
        fillPx(ctx, r.x, r.y, 1, r.h, camCol);
        fillPx(ctx, r.x + r.w - 1, r.y, 1, r.h, camCol);

        const bl = 8;
        fillPx(ctx, r.x - 1, r.y - 1, bl, 2, goldCol);
        fillPx(ctx, r.x - 1, r.y - 1, 2, bl, goldCol);
        fillPx(ctx, r.x + r.w - bl + 1, r.y - 1, bl, 2, goldCol);
        fillPx(ctx, r.x + r.w - 1, r.y - 1, 2, bl, goldCol);
        fillPx(ctx, r.x - 1, r.y + r.h - 1, bl, 2, goldCol);
        fillPx(ctx, r.x - 1, r.y + r.h - bl + 1, 2, bl, goldCol);
        fillPx(ctx, r.x + r.w - bl + 1, r.y + r.h - 1, bl, 2, goldCol);
        fillPx(ctx, r.x + r.w - 1, r.y + r.h - bl + 1, 2, bl, goldCol);
      } else if (isCrime) {
        const pulseRed = Math.floor(nowMs / 360) % 2 === 0 ? '#ef4444' : '#fca5a5';
        fillPx(ctx, r.x, r.y, r.w, 1, pulseRed);
        fillPx(ctx, r.x, r.y + r.h - 1, r.w, 1, pulseRed);
        fillPx(ctx, r.x, r.y, 1, r.h, pulseRed);
        fillPx(ctx, r.x + r.w - 1, r.y, 1, r.h, pulseRed);
      } else if (isHovered) {
        const hovCol = 'rgba(125, 211, 252, 0.82)';
        fillPx(ctx, r.x, r.y, r.w, 1, hovCol);
        fillPx(ctx, r.x, r.y + r.h - 1, r.w, 1, hovCol);
        fillPx(ctx, r.x, r.y, 1, r.h, hovCol);
        fillPx(ctx, r.x + r.w - 1, r.y, 1, r.h, hovCol);
      }
    }
  }

  // =========================================================================
  // PIXEL MAP CONTROLLER & CAMERA ENGINE SINGLETON (window.PixelMap)
  // =========================================================================
  let canvas = null;
  let ctx = null;
  let staticCanvas = null;
  let worldCanvas = null;
  let worldCtx = null;
  let rafId = null;
  let resizeObserver = null;
  let externalCamToolbar = null;
  let lastFrameMs = 0;

  let callbacks = {
    onSelectRoom: null,
    onSelectPlayer: null,
    onCameraChange: null
  };

  // Viewport geometry (CSS logical px + DPR)
  const viewport = {
    cssW: LOGICAL_W,
    cssH: LOGICAL_H,
    dpr: 1,
    backingW: LOGICAL_W,
    backingH: LOGICAL_H,
    safeTop: 0,
    safeBottom: 0,
    centerX: LOGICAL_W * 0.5,
    centerY: LOGICAL_H * 0.5,
    baseScale: 1
  };

  // Smooth v5 Camera State
  const camera = {
    x: DEFAULT_CAM_X,
    y: DEFAULT_CAM_Y,
    zoom: 1,
    targetX: DEFAULT_CAM_X,
    targetY: DEFAULT_CAM_Y,
    targetZoom: 1,
    mode: 'overview', // 'overview' | 'room' | 'follow' | 'free' | 'player'
    followEnabled: false,
    focusedRoomId: null,
    focusedPlayerId: null,
    lastFollowedActorId: null,
    followHoldUntilMs: 0
  };

  // Pointer drag pan & click disambiguation state
  const dragState = {
    active: false,
    moved: false,
    isPanning: false,
    pointerType: 'mouse',
    startClientX: 0,
    startClientY: 0,
    startCamX: DEFAULT_CAM_X,
    startCamY: DEFAULT_CAM_Y,
    suppressClickUntilMs: 0
  };

  // Interactive screen-space hit boxes rebuilt on each frame
  let screenHitBoxes = {
    hudButtons: [],
    edgeAlerts: [],
    nameplates: [],
    bubbles: []
  };

  // Persistent actor map by player.id for smooth interpolation across updates
  const actors = new Map();

  let currentState = null;
  let currentOpts = {
    activeRoomId: 'HALL',
    typingSet: new Set(),
    unreadByRoom: {},
    revealRoles: true,
    hoverRoomId: null,
    hoverPlayerId: null,
    hoverHudAction: null
  };

  // Track recent room speech bubbles: Map<playerId, { snippet, type, expiresAt }>
  const recentSpeechByPlayer = new Map();
  // Track map-first PA broadcast ticker (GM announcements / Crime Scene / Elimination)
  let activeBroadcastBanner = null;
  let initializedMessagesOnce = false;
  const knownMessageIds = new Set();

  // Cached DOM attribute strings to avoid unnecessary DOM writes each frame
  let syncedDatasetMode = '';
  let syncedDatasetZoom = '';
  let syncedDatasetPanning = '';
  let syncedFollowBtnState = null;
  let syncedResetBtnState = null;

  function getEffectiveScale() {
    return viewport.baseScale * camera.zoom;
  }

  function worldToScreen(wx, wy) {
    const s = getEffectiveScale();
    return {
      x: (wx - camera.x) * s + viewport.centerX,
      y: (wy - camera.y) * s + viewport.centerY
    };
  }

  function screenToWorld(sx, sy) {
    const s = getEffectiveScale() || 1;
    return {
      x: (sx - viewport.centerX) / s + camera.x,
      y: (sy - viewport.centerY) / s + camera.y
    };
  }

  function clampCameraValues(x, y, zoom) {
    const z = clamp(Number(zoom) || 1, MIN_ZOOM, MAX_ZOOM);
    // Smoothly widen allowed camera center bounds as zoom increases above 1.0
    const t = clamp((z - 1.0) / 0.42, 0, 1);
    const minX = (DEFAULT_CAM_X - 64) * (1 - t) + 16 * t;
    const maxX = (DEFAULT_CAM_X + 64) * (1 - t) + (LOGICAL_W - 16) * t;
    const minY = (DEFAULT_CAM_Y - 46) * (1 - t) + 16 * t;
    const maxY = (DEFAULT_CAM_Y + 46) * (1 - t) + (LOGICAL_H - 16) * t;
    return {
      x: clamp(Number.isFinite(x) ? x : DEFAULT_CAM_X, minX, maxX),
      y: clamp(Number.isFinite(y) ? y : DEFAULT_CAM_Y, minY, maxY),
      zoom: z
    };
  }

  function applyCameraTarget(x, y, zoom, immediate) {
    const clamped = clampCameraValues(x, y, zoom);
    camera.targetX = clamped.x;
    camera.targetY = clamped.y;
    camera.targetZoom = clamped.zoom;
    if (immediate) {
      camera.x = clamped.x;
      camera.y = clamped.y;
      camera.zoom = clamped.zoom;
    }
    notifyCameraChanged();
  }

  function notifyCameraChanged() {
    syncDomCameraState();
    if (typeof callbacks.onCameraChange === 'function') {
      callbacks.onCameraChange(getCameraState());
    }
  }

  function syncViewportSize() {
    if (!canvas) return;
    let cssW = LOGICAL_W;
    let cssH = LOGICAL_H;
    let dpr = 1;
    let rect = null;

    if (typeof canvas.getBoundingClientRect === 'function') {
      rect = canvas.getBoundingClientRect();
    }

    if (rect && rect.width >= 32 && rect.height >= 32) {
      cssW = rect.width;
      cssH = rect.height;
      dpr = clamp((typeof window !== 'undefined' && Number(window.devicePixelRatio)) || 1, 1, 2);
    } else {
      cssW = Number(canvas.clientWidth) || Number(canvas.width) || LOGICAL_W;
      cssH = Number(canvas.clientHeight) || Number(canvas.height) || LOGICAL_H;
      dpr = 1;
    }

    // Keep the camera framing independent of transient captions and typing.
    const safeTop = 0;
    const safeBottom = 0;

    if (lowGraphics) dpr = 1;
    const backingW = Math.max(1, Math.round(cssW * dpr));
    const backingH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== backingW) canvas.width = backingW;
    if (canvas.height !== backingH) canvas.height = backingH;

    viewport.cssW = cssW;
    viewport.cssH = cssH;
    viewport.dpr = dpr;
    viewport.backingW = backingW;
    viewport.backingH = backingH;
    viewport.safeTop = safeTop;
    viewport.safeBottom = safeBottom;
    viewport.centerX = cssW * 0.5;
    viewport.centerY = (safeTop + (cssH - safeBottom)) * 0.5;

    if (Math.abs(cssW - LOGICAL_W) <= 2 && Math.abs(cssH - LOGICAL_H) <= 2) {
      viewport.baseScale = 1;
    } else {
      const usableW = Math.max(120, cssW - 20);
      const usableH = Math.max(100, cssH - safeTop - safeBottom - 20);
      viewport.baseScale = Math.min(usableW / LOGICAL_W, usableH / LOGICAL_H);
    }

    if (ctx) {
      ctx.imageSmoothingEnabled = false;
    }
  }

  function syncDomCameraState() {
    if (!canvas) return;
    const effMode = camera.followEnabled ? 'follow' : camera.mode;
    const zoomStr = camera.zoom.toFixed(2);
    const panStr = dragState.isPanning ? 'true' : 'false';

    if (canvas.dataset) {
      if (syncedDatasetMode !== effMode) {
        canvas.dataset.cameraMode = effMode;
        syncedDatasetMode = effMode;
      }
      if (syncedDatasetZoom !== zoomStr) {
        canvas.dataset.zoom = zoomStr;
        syncedDatasetZoom = zoomStr;
      }
      if (syncedDatasetPanning !== panStr) {
        canvas.dataset.panning = panStr;
        syncedDatasetPanning = panStr;
      }
    }

    if (externalCamToolbar && typeof externalCamToolbar.querySelector === 'function') {
      const followBtn = externalCamToolbar.querySelector('[data-map-action="follow"]');
      if (followBtn && syncedFollowBtnState !== camera.followEnabled) {
        syncedFollowBtnState = camera.followEnabled;
        if (followBtn.classList) followBtn.classList.toggle('active', camera.followEnabled);
        if (typeof followBtn.setAttribute === 'function') {
          followBtn.setAttribute('aria-pressed', camera.followEnabled ? 'true' : 'false');
        }
      }
      const resetBtn = externalCamToolbar.querySelector('[data-map-action="reset"]');
      const isOverview = !camera.followEnabled && camera.mode === 'overview' && Math.abs(camera.targetZoom - 1) < 0.06;
      if (resetBtn && syncedResetBtnState !== isOverview) {
        syncedResetBtnState = isOverview;
        if (resetBtn.classList) resetBtn.classList.toggle('active', isOverview);
      }
    }
  }

  function getEffectivePlayerRoom(state, p) {
    if (!state) return 'HALL';
    if (state.phase === 'PRE_GAME') return 'HALL';
    if (state.phase === 'NIGHT') return NIGHT_DORM_ROOMS.includes(p.roomId) ? p.roomId : getNightDormRoom(p);
    if (state.phase === 'DAY' && state.timeSlot === 'EVENING') return 'HALL';
    return ROOMS[p.roomId] ? p.roomId : 'HALL';
  }

  function recordBroadcastIfNotable(msg, nowMs) {
    if (!msg || !msg.content) return;
    if (msg.type === 'GM') {
      activeBroadcastBanner = {
        icon: '📢',
        label: 'QUẢN TRÒ',
        text: String(msg.content).trim(),
        accent: '#fbbf24',
        bg: 'rgba(26, 17, 7, 0.94)',
        expiresAt: nowMs + 8000
      };
    } else if (msg.type === 'CRIME_SCENE') {
      activeBroadcastBanner = {
        icon: '🩸',
        label: 'HIỆN TRƯỜNG VỤ ÁN',
        text: String(msg.content).trim(),
        accent: '#ef4444',
        bg: 'rgba(32, 9, 14, 0.94)',
        expiresAt: nowMs + 9500
      };
    } else if (msg.type === 'ELIMINATION') {
      activeBroadcastBanner = {
        icon: '☠️',
        label: 'LOẠI KHỎI VÁN ĐẤU',
        text: String(msg.content).trim(),
        accent: '#f43f5e',
        bg: 'rgba(30, 8, 14, 0.94)',
        expiresAt: nowMs + 9000
      };
    }
  }

  function syncActorsFromState(state) {
    if (!state || !Array.isArray(state.players)) return;

    const alivePlayers = state.players.filter((p) => p.alive);
    const aliveIds = new Set(alivePlayers.map((p) => p.id));

    for (const id of actors.keys()) {
      if (!aliveIds.has(id)) actors.delete(id);
    }

    const occupantsByRoom = {};
    for (const rId of Object.keys(ROOMS)) occupantsByRoom[rId] = [];
    for (const p of alivePlayers) {
      const rId = getEffectivePlayerRoom(state, p);
      occupantsByRoom[rId].push(p);
    }

    const isNightPhase = state.phase === 'NIGHT';
    for (const [rId, list] of Object.entries(occupantsByRoom)) {
      const room = ROOMS[rId] || ROOMS.HALL;
      const slotPool = (isNightPhase && Array.isArray(room.nightSlots) && room.nightSlots.length > 0)
        ? room.nightSlots
        : room.slots;
      const usedSlotIndices = new Set();

      list.forEach((p, idx) => {
        let slotOrder = idx;
        if (isNightPhase) {
          const seatNum = Number(p.seat);
          if (Number.isFinite(seatNum) && seatNum >= 1) {
            const preferred = Math.floor((Math.floor(seatNum) - 1) / NIGHT_DORM_ROOMS.length);
            if (!usedSlotIndices.has(preferred)) {
              slotOrder = preferred;
            } else {
              let freeIdx = 0;
              while (usedSlotIndices.has(freeIdx)) freeIdx += 1;
              slotOrder = freeIdx;
            }
          } else {
            let freeIdx = 0;
            while (usedSlotIndices.has(freeIdx)) freeIdx += 1;
            slotOrder = freeIdx;
          }
          usedSlotIndices.add(slotOrder);
        }

        const slot = slotPool[slotOrder % slotPool.length];
        const extraRing = Math.floor(slotOrder / slotPool.length);
        const targetX = slot[0] + extraRing * 6;
        const targetY = slot[1] + extraRing * 4;

        let actor = actors.get(p.id);
        const pal = getCharStyle(p.name, p.occupation);

        if (!actor) {
          actor = {
            id: p.id,
            seat: p.seat,
            name: p.name,
            shortName: shortenName(p.name),
            occupation: p.occupation || '',
            role: p.role || 'VILLAGER',
            claimedRole: p.claimedRole || '',
            gmStamp: p.gmStamp || '',
            stress: Number(p.stress) || 25,
            mentalState: p.mentalState || 'STABLE',
            palette: pal,
            roomId: rId,
            x: targetX,
            y: targetY,
            nightCotX: isNightPhase && rId !== 'HALL' ? targetX : null,
            nightCotY: isNightPhase && rId !== 'HALL' ? targetY : null,
            waypoints: [],
            isMoving: false,
            facingLeft: (idx % 2) === 1,
            seed: (Number(p.seat) || 1) * 1.73
          };
          actors.set(p.id, actor);
        } else {
          actor.seat = p.seat;
          actor.name = p.name;
          actor.shortName = shortenName(p.name);
          actor.occupation = p.occupation || '';
          actor.role = p.role || 'VILLAGER';
          actor.claimedRole = p.claimedRole || '';
          actor.gmStamp = p.gmStamp || '';
          actor.stress = Number(p.stress) || 25;
          actor.mentalState = p.mentalState || 'STABLE';
          actor.palette = pal;
          actor.nightCotX = isNightPhase && rId !== 'HALL' ? targetX : null;
          actor.nightCotY = isNightPhase && rId !== 'HALL' ? targetY : null;

          if (actor.roomId !== rId) {
            const prevRoom = actor.roomId;
            actor.roomId = rId;
            actor.waypoints = findCorridorPath(prevRoom, rId, [targetX, targetY]);
            actor.isMoving = true;
          } else if (!actor.isMoving) {
            const dist = Math.hypot(targetX - actor.x, targetY - actor.y);
            if (dist > 2) {
              actor.waypoints = [{ x: targetX, y: targetY }];
              actor.isMoving = true;
            }
          } else if (actor.waypoints.length > 0) {
            actor.waypoints[actor.waypoints.length - 1] = { x: targetX, y: targetY };
          }
        }
      });
    }

    const msgs = Array.isArray(state.publicMessages) ? state.publicMessages : [];
    const now = nowClock();
    if (!initializedMessagesOnce) {
      for (const m of msgs) {
        if (m && m.id) knownMessageIds.add(m.id);
      }
      const seededRooms = new Set();
      for (let i = msgs.length - 1; i >= 0; i--) {
        const m = msgs[i];
        if (!m || !m.playerId || !m.content) continue;
        if (['SYSTEM', 'CRIME_SCENE', 'ELIMINATION', 'GM'].includes(m.type)) continue;
        const mRoom = m.roomId || 'HALL';
        if (!seededRooms.has(mRoom)) {
          seededRooms.add(mRoom);
          recentSpeechByPlayer.set(m.playerId, {
            snippet: String(m.content).trim(),
            type: m.type || 'PLAYER',
            spokenAt: now,
            expiresAt: now + 7500
          });
        }
      }
      initializedMessagesOnce = true;
    } else {
      for (const m of msgs) {
        if (!m || !m.id || knownMessageIds.has(m.id)) continue;
        knownMessageIds.add(m.id);
        recordBroadcastIfNotable(m, now);
        if (m.playerId && m.content && !['SYSTEM', 'CRIME_SCENE', 'ELIMINATION', 'GM'].includes(m.type)) {
          const hs = HIGH_STAKES_MSG_TYPES[m.type];
          recentSpeechByPlayer.set(m.playerId, {
            snippet: String(m.content).trim(),
            type: m.type || 'PLAYER',
            spokenAt: now,
            expiresAt: now + (hs ? hs.ttl : 9000)
          });
        }
      }
    }
  }

  function stepActors(dtSec) {
    const baseSpeed = 88;
    for (const actor of actors.values()) {
      if (!actor.waypoints || actor.waypoints.length === 0) {
        actor.isMoving = false;
        continue;
      }
      actor.isMoving = true;
      const speed = actor.waypoints.length > 2 ? baseSpeed * 1.32 : baseSpeed;
      let budget = speed * dtSec;

      while (budget > 0 && actor.waypoints.length > 0) {
        const wp = actor.waypoints[0];
        const dx = wp.x - actor.x;
        const dy = wp.y - actor.y;
        const dist = Math.hypot(dx, dy);

        if (Math.abs(dx) > 0.8) {
          actor.facingLeft = dx < 0;
        }

        if (dist <= budget) {
          actor.x = wp.x;
          actor.y = wp.y;
          budget -= dist;
          actor.waypoints.shift();
        } else {
          actor.x += (dx / dist) * budget;
          actor.y += (dy / dist) * budget;
          budget = 0;
        }
      }

      if (actor.waypoints.length === 0) {
        actor.isMoving = false;
      }
    }
  }

  function resolveAutoFollowTarget(nowMs) {
    const previous = actors.get(camera.lastFollowedActorId);
    if (previous && nowMs < camera.followHoldUntilMs) {
      return { x: previous.x, y: previous.y - 8, zoom: FOLLOW_SPEAKER_ZOOM };
    }
    // 1. Collect currently typing actors
    const typingActors = [];
    for (const id of currentOpts.typingSet) {
      const a = actors.get(id);
      if (a) typingActors.push(a);
    }

    if (typingActors.length > 0) {
      // Prefer a typing actor inside GM's selected activeRoomId during parallel multi-room simulation
      const inActiveRoom = typingActors.find((a) => a.roomId === currentOpts.activeRoomId);
      if (inActiveRoom) {
        camera.lastFollowedActorId = inActiveRoom.id;
        camera.followHoldUntilMs = nowMs + 3500;
        return { x: inActiveRoom.x, y: inActiveRoom.y - 8, zoom: FOLLOW_SPEAKER_ZOOM };
      }

      // Hold current followed actor if still typing or within anti-thrash dwell window
      if (camera.lastFollowedActorId) {
        const held = typingActors.find((a) => a.id === camera.lastFollowedActorId);
        if (held) {
          return { x: held.x, y: held.y - 8, zoom: FOLLOW_SPEAKER_ZOOM };
        }
        if (nowMs < camera.followHoldUntilMs && actors.has(camera.lastFollowedActorId)) {
          const prev = actors.get(camera.lastFollowedActorId);
          return { x: prev.x, y: prev.y - 8, zoom: FOLLOW_SPEAKER_ZOOM };
        }
      }

      // Otherwise pick crime-room speaker first, or first typing speaker
      const crimeRoomId = currentState && currentState.activeCrimeScene && currentState.activeCrimeScene.roomId;
      const chosen = (crimeRoomId && typingActors.find((a) => a.roomId === crimeRoomId)) || typingActors[0];
      camera.lastFollowedActorId = chosen.id;
      camera.followHoldUntilMs = nowMs + 3500;
      return { x: chosen.x, y: chosen.y - 8, zoom: FOLLOW_SPEAKER_ZOOM };
    }

    // 2. Most recent unexpired speaker bubble
    let latestActor = null;
    let latestSpokenAt = -1;
    for (const [pId, info] of recentSpeechByPlayer.entries()) {
      if (info.expiresAt > nowMs && actors.has(pId)) {
        const a = actors.get(pId);
        const bonus = a.roomId === currentOpts.activeRoomId ? 1200 : 0;
        if ((info.spokenAt || 0) + bonus > latestSpokenAt) {
          latestSpokenAt = (info.spokenAt || 0) + bonus;
          latestActor = a;
        }
      }
    }
    if (latestActor) {
      if (camera.lastFollowedActorId !== latestActor.id) camera.followHoldUntilMs = nowMs + 3500;
      camera.lastFollowedActorId = latestActor.id;
      return { x: latestActor.x, y: latestActor.y - 8, zoom: FOLLOW_SPEAKER_ZOOM };
    }

    camera.lastFollowedActorId = null;
    // 3. Fallback to framing the active room camera
    const fallbackRoomId = (currentOpts.activeRoomId && ROOMS[currentOpts.activeRoomId])
      ? currentOpts.activeRoomId
      : 'HALL';
    const rc = getRoomCenter(fallbackRoomId);
    const roomZoom = fallbackRoomId === 'HALL' ? 1.42 : 1.62;
    return { x: rc.x, y: rc.y, zoom: roomZoom };
  }

  function stepCamera(dtSec, nowMs) {
    if (!dragState.isPanning) {
      if (camera.followEnabled) {
        const target = resolveAutoFollowTarget(nowMs);
        const clamped = clampCameraValues(target.x, target.y, target.zoom);
        camera.targetX = clamped.x;
        camera.targetY = clamped.y;
        camera.targetZoom = clamped.zoom;
      } else if (camera.mode === 'player' && camera.focusedPlayerId && actors.has(camera.focusedPlayerId)) {
        const a = actors.get(camera.focusedPlayerId);
        const clamped = clampCameraValues(a.x, a.y - 6, camera.targetZoom);
        camera.targetX = clamped.x;
        camera.targetY = clamped.y;
      } else if (camera.mode === 'room' && camera.focusedRoomId && ROOMS[camera.focusedRoomId]) {
        const rc = getRoomCenter(camera.focusedRoomId);
        const clamped = clampCameraValues(rc.x, rc.y, camera.targetZoom);
        camera.targetX = clamped.x;
        camera.targetY = clamped.y;
      }

      const alpha = clamp(1 - Math.exp(-dtSec * 10.5), 0.04, 1);
      camera.x += (camera.targetX - camera.x) * alpha;
      camera.y += (camera.targetY - camera.y) * alpha;
      camera.zoom += (camera.targetZoom - camera.zoom) * alpha;

      if (Math.abs(camera.targetX - camera.x) < 0.04) camera.x = camera.targetX;
      if (Math.abs(camera.targetY - camera.y) < 0.04) camera.y = camera.targetY;
      if (Math.abs(camera.targetZoom - camera.zoom) < 0.0015) camera.zoom = camera.targetZoom;
    }

    syncDomCameraState();
  }

  // =========================================================================
  // CRISP SCREEN-SPACE OVERLAYS (Readable Vietnamese Typography & HUD)
  // =========================================================================
  function drawScreenRoomHeaders(screenCtx, countsByRoom, crimeRoomId, nowMs, phase) {
    const fontPx = Math.round(clamp(9.5 * Math.pow(camera.zoom, 0.25) * clamp(viewport.baseScale * 0.65, 0.95, 1.3), 10, 13));
    const plaqueH = fontPx + 9;

    for (const r of ROOM_LIST) {
      const isActive = currentOpts.activeRoomId === r.id;
      const isCrime = crimeRoomId === r.id;
      const unread = Number((currentOpts.unreadByRoom && currentOpts.unreadByRoom[r.id]) || 0);
      const count = countsByRoom[r.id] || 0;
      const isNightDorm = phase === 'NIGHT' && r.id !== 'HALL' && count > 0;
      const isEmptyNightHall = phase === 'NIGHT' && r.id === 'HALL' && count === 0;

      const topLeft = worldToScreen(r.x + 4, r.y + 2.5);
      const topRight = worldToScreen(r.x + r.w - 4, r.y + 2.5);

      // Skip if completely off-screen
      if (topRight.x < -20 || topLeft.x > viewport.cssW + 20 || topLeft.y > viewport.cssH + 20 || topLeft.y + plaqueH < -20) {
        continue;
      }

      // 1. Room Header Plaque
      screenCtx.font = `700 ${fontPx}px "Segoe UI", Tahoma, sans-serif`;
      const speaking = [...currentOpts.typingSet].some(id => actors.get(id)?.roomId === r.id);
      const marker = isCrime ? '◆ ' : speaking ? '••• ' : isNightDorm ? '☾ ' : '';
      const headerText = `${marker}${r.shortLabel} · ${count}`;
      const textW = Math.ceil(screenCtx.measureText(headerText).width);
      const plaqueW = textW + 14;
      const hx = Math.round(topLeft.x);
      const hy = Math.round(topLeft.y);

      drawPixelPanel(
        screenCtx,
        hx,
        hy,
        plaqueW,
        plaqueH,
        isEmptyNightHall ? 'rgba(6, 9, 17, 0.72)' : 'rgba(8, 12, 21, 0.90)',
        isActive ? 'rgba(56, 189, 248, 0.78)' : isCrime ? 'rgba(239, 68, 68, 0.78)' : isEmptyNightHall ? 'rgba(100, 116, 139, 0.24)' : 'rgba(148, 163, 184, 0.34)'
      );
      fillPx(screenCtx, hx + 1, hy + 1, 3, plaqueH - 2, isCrime ? '#ef4444' : speaking ? '#fbbf24' : isActive ? '#38bdf8' : isEmptyNightHall ? '#475569' : r.accent);

      screenCtx.fillStyle = isActive ? '#e0f2fe' : isCrime ? '#fecaca' : isEmptyNightHall ? '#94a3b8' : '#f1f5f9';
      screenCtx.textAlign = 'left';
      screenCtx.textBaseline = 'middle';
      screenCtx.fillText(headerText, hx + 7, hy + plaqueH * 0.5 + 0.5);

      // 2. Unread +N Red Pill & Active [CAM] Indicator on right side of room wall
      let rightX = Math.round(topRight.x);
      if (unread > 0) {
        const badgeTxt = `+${unread}`;
        screenCtx.font = `800 ${fontPx}px "Segoe UI", Tahoma, sans-serif`;
        const bw = Math.max(plaqueH + 3, Math.ceil(screenCtx.measureText(badgeTxt).width) + 10);
        const bx = rightX - bw;
        const pulse = Math.floor(nowMs / 350) % 2 === 0;
        drawPixelPanel(
          screenCtx,
          bx,
          hy,
          bw,
          plaqueH,
          pulse ? '#dc2626' : '#b91c1c',
          '#fca5a5'
        );
        screenCtx.fillStyle = '#ffffff';
        screenCtx.textAlign = 'center';
        screenCtx.fillText(badgeTxt, bx + bw * 0.5, hy + plaqueH * 0.5 + 0.5);
        rightX = bx - 4;
      }

      if (isActive && rightX - (hx + plaqueW) >= 34) {
        const camFont = Math.max(9, fontPx - 1);
        screenCtx.font = `800 ${camFont}px "Segoe UI", Tahoma, sans-serif`;
        const camW = Math.ceil(screenCtx.measureText('CAM').width) + 17;
        const cx = rightX - camW;
        drawPixelPanel(screenCtx, cx, hy, camW, plaqueH, 'rgba(8, 47, 73, 0.94)', '#38bdf8');
        if (Math.floor(nowMs / 450) % 2 === 0) {
          fillPx(screenCtx, cx + 5, hy + Math.floor(plaqueH * 0.5) - 2, 4, 4, '#ef4444');
        }
        screenCtx.fillStyle = '#7dd3fc';
        screenCtx.textAlign = 'left';
        screenCtx.fillText('CAM', cx + 12, hy + plaqueH * 0.5 + 0.5);
      }
    }
  }

  function drawScreenNameplates(screenCtx, sortedActors, nowMs, phase) {
    const zoomedDetail = camera.zoom >= 1.45;
    const fontPx = Math.round(clamp(9.5 * Math.pow(camera.zoom, 0.22) * clamp(viewport.baseScale * 0.6, 0.95, 1.25), 10, 12.5));
    const tagH = fontPx + 6;
    screenCtx.font = `700 ${fontPx}px "Segoe UI", Tahoma, sans-serif`;

    for (const actor of sortedActors) {
      const feet = worldToScreen(actor.x, actor.y + 2.5);
      if (feet.x < -60 || feet.x > viewport.cssW + 60 || feet.y < -30 || feet.y > viewport.cssH + 30) {
        continue;
      }

      const isTyping = currentOpts.typingSet.has(actor.id);
      const isHovered = currentOpts.hoverPlayerId === actor.id;
      const isNightSleeping = phase === 'NIGHT' && !isTyping && !actor.isMoving && actor.roomId !== 'HALL';
      const showFull = zoomedDetail || isHovered;
      const stampEmoji = actor.gmStamp && STAMP_ICONS[actor.gmStamp] ? `${STAMP_ICONS[actor.gmStamp]} ` : '';
      const nightPrefix = phase === 'NIGHT' ? (isTyping ? '👁️ ' : isNightSleeping ? '💤 ' : '') : '';
      const stressSuffix = (showFull && actor.stress >= 75) ? ` · ${actor.stress}%` : '';
      const label = `${nightPrefix}${stampEmoji}${showFull ? actor.name : actor.shortName}${stressSuffix}`;

      const textW = Math.ceil(screenCtx.measureText(label).width);
      const dotExtra = currentOpts.revealRoles && actor.role ? 8 : 0;
      const stressPipExtra = (!showFull && actor.stress >= 75) ? 6 : 0;
      const tagW = textW + 10 + dotExtra + stressPipExtra;
      const tagX = Math.round(clamp(feet.x - tagW * 0.5, 4, Math.max(4, viewport.cssW - tagW - 4)));
      const tagY = Math.round(feet.y);

      const borderCol = isHovered
        ? '#fde047'
        : isTyping
          ? '#38bdf8'
          : isNightSleeping
            ? 'rgba(100, 116, 139, 0.32)'
            : actor.mentalState === 'BREAKDOWN'
              ? 'rgba(239, 68, 68, 0.78)'
              : actor.mentalState === 'AWAKENED'
                ? 'rgba(56, 189, 248, 0.72)'
                : 'rgba(148, 163, 184, 0.34)';

      drawPixelPanel(screenCtx, tagX, tagY, tagW, tagH, isNightSleeping ? 'rgba(7, 10, 18, 0.78)' : 'rgba(7, 10, 18, 0.90)', borderCol);

      let cursorX = tagX + 5;
      if (dotExtra > 0) {
        const rCol = ROLE_COLORS[actor.role] || '#94a3b8';
        fillPx(screenCtx, cursorX, tagY + Math.floor((tagH - 5) * 0.5), 5, 5, rCol);
        cursorX += 8;
      }

      screenCtx.fillStyle = isHovered ? '#fef08a' : isTyping ? '#bae6fd' : isNightSleeping ? '#cbd5e1' : '#f1f5f9';
      screenCtx.textAlign = 'left';
      screenCtx.textBaseline = 'middle';
      screenCtx.fillText(label, cursorX, tagY + tagH * 0.5 + 0.5);

      if (stressPipExtra > 0 && Math.floor(nowMs / 320) % 2 === 0) {
        fillPx(screenCtx, tagX + tagW - 7, tagY + Math.floor((tagH - 4) * 0.5), 4, 4, '#ef4444');
      }

      screenHitBoxes.nameplates.push({
        playerId: actor.id,
        x: tagX,
        y: tagY,
        w: tagW,
        h: tagH
      });
    }
  }

  function drawScreenSpeechBubbles(screenCtx, sortedActors, nowMs) {
    const fontPx = Math.round(clamp(10.5 * Math.pow(camera.zoom, 0.18) * clamp(viewport.baseScale * 0.6, 0.95, 1.22), 11, 13.5));
    const lineH = fontPx + 4;
    const maxBubbleTextW = Math.round(clamp(viewport.cssW * 0.24, 145, camera.zoom >= 1.35 ? 250 : 196));
    const minTopY = viewport.safeTop + 8;
    const maxBotY = viewport.cssH - viewport.safeBottom - 16;

    screenCtx.font = `600 ${fontPx}px "Segoe UI", Tahoma, sans-serif`;

    const pendingBubbles = [];
    for (const actor of sortedActors) {
      const isTyping = currentOpts.typingSet.has(actor.id);
      const speech = recentSpeechByPlayer.get(actor.id);
      const showQuote = typeof document !== 'undefined' && document.body.dataset.captions === 'bubble' && speech && (speech.expiresAt > nowMs || currentOpts.hoverPlayerId === actor.id);
      if (!isTyping && !showQuote) continue;

      const anchor = worldToScreen(actor.x, actor.y - 21);
      if (anchor.x < -80 || anchor.x > viewport.cssW + 80 || anchor.y < -60 || anchor.y > viewport.cssH + 60) {
        continue;
      }

      if (isTyping) {
        const bw = 38;
        const bh = 20;
        pendingBubbles.push({
          actor,
          isTyping: true,
          anchorX: anchor.x,
          anchorY: anchor.y,
          w: bw,
          h: bh,
          x: clamp(anchor.x - bw * 0.5, 6, Math.max(6, viewport.cssW - bw - 6)),
          y: clamp(anchor.y - bh - 5, minTopY, Math.max(minTopY, maxBotY - bh))
        });
      } else if (showQuote) {
        const hs = HIGH_STAKES_MSG_TYPES[speech.type] || null;
        const prefix = hs ? `${hs.icon} ` : '';
        const lines = wrapVietnameseText(screenCtx, `${prefix}${speech.snippet}`, maxBubbleTextW, 2);
        if (lines.length === 0) continue;

        let widest = 0;
        for (const ln of lines) {
          widest = Math.max(widest, Math.ceil(screenCtx.measureText(ln).width));
        }
        const bw = widest + 16;
        const bh = lines.length * lineH + 9;
        pendingBubbles.push({
          actor,
          isTyping: false,
          lines,
          highStakes: hs,
          anchorX: anchor.x,
          anchorY: anchor.y,
          w: bw,
          h: bh,
          x: clamp(anchor.x - bw * 0.5, 6, Math.max(6, viewport.cssW - bw - 6)),
          y: clamp(anchor.y - bh - 6, minTopY, Math.max(minTopY, maxBotY - bh))
        });
      }
    }

    // Simple 2-pass vertical anti-overlap nudging so concurrent room bubbles stay legible
    pendingBubbles.sort((a, b) => b.anchorY - a.anchorY);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < pendingBubbles.length; i++) {
        for (let j = i + 1; j < pendingBubbles.length; j++) {
          const a = pendingBubbles[i];
          const b = pendingBubbles[j];
          const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          if (overlapX > -4 && overlapY > -3) {
            b.y = Math.max(minTopY, a.y - b.h - 4);
          }
        }
      }
    }

    for (const b of pendingBubbles) {
      const bx = Math.round(b.x);
      const by = Math.round(b.y);
      const bw = Math.round(b.w);
      const bh = Math.round(b.h);
      const tailX = Math.round(clamp(b.anchorX, bx + 7, bx + bw - 7));

      if (b.isTyping) {
        drawPixelPanel(screenCtx, bx, by, bw, bh, '#f8fafc', '#0f172a', '#38bdf8');
        fillPx(screenCtx, tailX - 3, by + bh, 6, 3, '#0f172a');
        fillPx(screenCtx, tailX - 2, by + bh - 1, 4, 3, '#f8fafc');

        const step = Math.floor(nowMs / 180) % 3;
        for (let i = 0; i < 3; i++) {
          const dy = step === i ? -2 : 0;
          fillPx(screenCtx, bx + 9 + i * 8, by + 9 + dy, 4, 4, step === i ? '#0284c7' : '#334155');
        }
      } else {
        const hs = b.highStakes;
        const bgCol = hs ? hs.bg : '#fffbeb';
        const borderCol = hs ? hs.border : '#0f172a';
        const accentCol = hs ? hs.border : (b.actor.palette && b.actor.palette.accent) || '#38bdf8';
        const textCol = hs ? hs.text : '#0f172a';

        drawPixelPanel(screenCtx, bx, by, bw, bh, bgCol, borderCol, accentCol);
        fillPx(screenCtx, tailX - 3, by + bh, 6, 3, borderCol);
        fillPx(screenCtx, tailX - 2, by + bh - 1, 4, 3, bgCol);

        screenCtx.font = `600 ${fontPx}px "Segoe UI", Tahoma, sans-serif`;
        screenCtx.fillStyle = textCol;
        screenCtx.textAlign = 'left';
        screenCtx.textBaseline = 'middle';
        for (let idx = 0; idx < b.lines.length; idx++) {
          const ly = by + 6 + idx * lineH + lineH * 0.5;
          screenCtx.fillText(b.lines[idx], bx + 8, ly);
        }
      }

      screenHitBoxes.bubbles.push({
        playerId: b.actor.id,
        x: bx,
        y: by,
        w: bw,
        h: bh
      });
    }
  }

  function drawScreenBroadcastBanner(screenCtx, nowMs) {
    if (!activeBroadcastBanner || activeBroadcastBanner.expiresAt <= nowMs) return;
    if (viewport.cssW < 260) return;

    const b = activeBroadcastBanner;
    const fontPx = clamp(Math.round(viewport.cssW * 0.014), 11, 13);
    screenCtx.font = `700 ${fontPx}px "Segoe UI", Tahoma, sans-serif`;
    const maxW = Math.min(540, viewport.cssW - 36);
    const fullStr = `${b.icon} ${b.label}: ${b.text}`;
    const lines = wrapVietnameseText(screenCtx, fullStr, maxW - 22, 2);
    if (lines.length === 0) return;

    let widest = 0;
    for (const ln of lines) {
      widest = Math.max(widest, Math.ceil(screenCtx.measureText(ln).width));
    }
    const boxW = widest + 24;
    const lineH = fontPx + 4;
    const boxH = lines.length * lineH + 10;
    const bx = Math.round((viewport.cssW - boxW) * 0.5);
    const by = Math.round(viewport.safeTop + 10);

    drawPixelPanel(screenCtx, bx, by, boxW, boxH, b.bg, b.accent, b.accent);
    screenCtx.fillStyle = '#f8fafc';
    screenCtx.textAlign = 'left';
    screenCtx.textBaseline = 'middle';
    for (let i = 0; i < lines.length; i++) {
      screenCtx.fillText(lines[i], bx + 12, by + 6 + i * lineH + lineH * 0.5);
    }
  }

  function drawOffscreenRoomAlerts(screenCtx, crimeRoomId, nowMs) {
    if (camera.zoom < 1.25) return;
    const padX = 12;
    const minY = viewport.safeTop + 14;
    const maxY = viewport.cssH - viewport.safeBottom - 36;
    if (maxY <= minY) return;

    screenCtx.font = '800 11px "Segoe UI", Tahoma, sans-serif';
    for (const r of ROOM_LIST) {
      const unread = Number((currentOpts.unreadByRoom && currentOpts.unreadByRoom[r.id]) || 0);
      const isCrime = crimeRoomId === r.id;
      let hasTyping = false;
      for (const pId of currentOpts.typingSet) {
        const a = actors.get(pId);
        if (a && a.roomId === r.id) {
          hasTyping = true;
          break;
        }
      }
      if (unread <= 0 && !isCrime && !hasTyping) continue;

      const rc = getRoomCenter(r.id);
      const pt = worldToScreen(rc.x, rc.y);
      const isOffscreen =
        pt.x < 16 || pt.x > viewport.cssW - 16 || pt.y < viewport.safeTop + 8 || pt.y > viewport.cssH - viewport.safeBottom - 8;
      if (!isOffscreen) continue;

      const dirArrow = pt.x < 16 ? '◀ ' : pt.x > viewport.cssW - 16 ? ' ▶' : pt.y < viewport.centerY ? '▲ ' : '▼ ';
      const statusTag = isCrime ? '🩸 ' : unread > 0 ? `+${unread} ` : '💬 ';
      const txt = pt.x > viewport.cssW - 16
        ? `${statusTag}${r.shortLabel}${dirArrow}`
        : `${dirArrow}${statusTag}${r.shortLabel}`;
      const pillW = Math.ceil(screenCtx.measureText(txt).width) + 14;
      const pillH = 21;
      const px = Math.round(clamp(pt.x - pillW * 0.5, padX, Math.max(padX, viewport.cssW - pillW - padX)));
      const py = Math.round(clamp(pt.y - pillH * 0.5, minY, maxY));

      const pulse = Math.floor(nowMs / 360) % 2 === 0;
      const bg = isCrime
        ? (pulse ? 'rgba(185, 28, 28, 0.94)' : 'rgba(127, 29, 29, 0.94)')
        : unread > 0
          ? 'rgba(153, 27, 27, 0.92)'
          : 'rgba(8, 47, 73, 0.92)';
      const border = isCrime || unread > 0 ? '#fca5a5' : '#38bdf8';

      drawPixelPanel(screenCtx, px, py, pillW, pillH, bg, border);
      screenCtx.fillStyle = '#ffffff';
      screenCtx.textAlign = 'center';
      screenCtx.textBaseline = 'middle';
      screenCtx.fillText(txt, px + pillW * 0.5, py + pillH * 0.5 + 0.5);

      screenHitBoxes.edgeAlerts.push({
        roomId: r.id,
        x: px,
        y: py,
        w: pillW,
        h: pillH
      });
    }
  }

  function drawFallbackInCanvasCameraHud(screenCtx) {
    // Only draw fallback in-canvas buttons when #mapCameraControls is absent from DOM
    if (externalCamToolbar) return;
    if (viewport.cssW < 280) return;

    const items = [
      { action: 'zoom-out', label: '−', w: 22 },
      { action: 'reset', label: `${Math.round(camera.zoom * 100)}%`, w: 42, active: !camera.followEnabled && camera.mode === 'overview' },
      { action: 'zoom-in', label: '+', w: 22 },
      { action: 'follow', label: camera.followEnabled ? '🎥 Đang theo' : '🎥 Theo dõi', w: 78, active: camera.followEnabled }
    ];

    const h = 22;
    const gap = 4;
    const totalW = items.reduce((acc, it) => acc + it.w, 0) + gap * (items.length - 1);
    let curX = Math.round(viewport.cssW - totalW - 10);
    const y = Math.round(viewport.safeTop + 8);

    screenCtx.font = '700 11px "Segoe UI", Tahoma, sans-serif';
    for (const it of items) {
      const isHov = currentOpts.hoverHudAction === it.action;
      const bg = it.active
        ? 'rgba(14, 116, 144, 0.94)'
        : isHov
          ? 'rgba(30, 41, 59, 0.95)'
          : 'rgba(8, 12, 21, 0.88)';
      const border = it.active || isHov ? '#38bdf8' : 'rgba(148, 163, 184, 0.42)';

      drawPixelPanel(screenCtx, curX, y, it.w, h, bg, border);
      screenCtx.fillStyle = it.active ? '#e0f2fe' : '#f1f5f9';
      screenCtx.textAlign = 'center';
      screenCtx.textBaseline = 'middle';
      screenCtx.fillText(it.label, curX + it.w * 0.5, y + h * 0.5 + 0.5);

      screenHitBoxes.hudButtons.push({
        action: it.action,
        x: curX,
        y,
        w: it.w,
        h
      });
      curX += it.w + gap;
    }
  }

  function drawScreenHoverTooltip(screenCtx, hoveredActor, hoveredRoom, phase) {
    if (!hoveredActor && !hoveredRoom) return;
    if (dragState.isPanning) return;

    let text = '';
    if (hoveredActor) {
      const rName = (ROOMS[hoveredActor.roomId] && ROOMS[hoveredActor.roomId].name) || hoveredActor.roomId;
      const claimPart = hoveredActor.claimedRole ? ` · 🎭 ${hoveredActor.claimedRole}` : '';
      const isTyping = currentOpts.typingSet.has(hoveredActor.id);
      const nightPart = phase === 'NIGHT'
        ? (isTyping ? ' · 👁️ Đang thức' : hoveredActor.isMoving ? ' · 🚶 Về phòng ngủ' : ' · 💤 Đang ngủ')
        : '';
      text = `#${hoveredActor.seat} ${hoveredActor.name}${hoveredActor.occupation ? ' · ' + hoveredActor.occupation : ''} (${rName}${nightPart} · Áp lực ${hoveredActor.stress}%${claimPart})`;
    } else if (hoveredRoom) {
      text = `${hoveredRoom.name} — Bấm chuyển Camera · Đúp chuột phóng to phòng`;
    }
    if (!text) return;

    screenCtx.font = '700 11.5px "Segoe UI", Tahoma, sans-serif';
    const tw = Math.min(viewport.cssW - 24, Math.ceil(screenCtx.measureText(text).width) + 20);
    const th = 22;
    const tx = Math.round((viewport.cssW - tw) * 0.5);
    const bottomClearance = Math.max(viewport.safeBottom + 8, 28);
    const ty = Math.round(clamp(viewport.cssH - bottomClearance - th, viewport.safeTop + 10, viewport.cssH - th - 6));

    drawPixelPanel(screenCtx, tx, ty, tw, th, 'rgba(6, 10, 19, 0.93)', '#38bdf8', '#38bdf8');
    screenCtx.fillStyle = '#f1f5f9';
    screenCtx.textAlign = 'center';
    screenCtx.textBaseline = 'middle';
    screenCtx.fillText(text, viewport.cssW * 0.5, ty + th * 0.5 + 0.5);
  }

  // =========================================================================
  // Render less frequently when the camera and actors are still.
  // =========================================================================
  function syncVisibility() {
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = null;
    lastFrameMs = 0;
    if (!document.hidden && canvas) rafId = window.requestAnimationFrame(renderFrame);
  }

  function renderFrame(nowMs) {
    if (!canvas || !ctx) return;
    const clock = typeof nowMs === 'number' ? nowMs : nowClock();
    lowGraphics = document.body.classList.contains('low-graphics');
    const moving = Math.abs(camera.x - camera.targetX) + Math.abs(camera.y - camera.targetY) > 0.1 ||
      Math.abs(camera.zoom - camera.targetZoom) > 0.002 || [...actors.values()].some(actor => actor.isMoving);
    const interval = lowGraphics ? (moving ? 50 : 125) : (moving ? 32 : 80);
    if (lastFrameMs && clock - lastFrameMs < interval) {
      rafId = window.requestAnimationFrame(renderFrame);
      return;
    }
    const dt = lastFrameMs > 0 ? Math.min(0.08, Math.max(0.001, (clock - lastFrameMs) / 1000)) : 0.016;
    lastFrameMs = clock;

    syncViewportSize();
    stepActors(dt);
    stepCamera(dt, clock);

    if (!staticCanvas) {
      staticCanvas = buildStaticFacilityCanvas();
    }
    if (!worldCanvas) {
      worldCanvas = createOffscreenCanvas(BUFFER_W, BUFFER_H);
      if (worldCanvas) {
        worldCtx = worldCanvas.getContext('2d');
        worldCtx.imageSmoothingEnabled = false;
      }
    }

    const phase = (currentState && currentState.phase) || 'DAY';
    const timeSlot = (currentState && currentState.timeSlot) || 'MORNING';
    const crimeRoomId = currentState && currentState.activeCrimeScene && currentState.activeCrimeScene.roomId
      ? currentState.activeCrimeScene.roomId
      : null;

    const countsByRoom = {};
    const sortedActors = Array.from(actors.values()).sort((a, b) => a.y - b.y);
    for (const a of sortedActors) {
      countsByRoom[a.roomId] = (countsByRoom[a.roomId] || 0) + 1;
    }

    // 1. Render pure 2.5D pixel world onto integer-locked offscreen worldCanvas
    const targetWorldCtx = worldCtx || ctx;
    targetWorldCtx.imageSmoothingEnabled = false;
    if (staticCanvas) {
      targetWorldCtx.drawImage(staticCanvas, 0, 0);
    }

    targetWorldCtx.save();
    if (worldCtx) {
      targetWorldCtx.translate(WORLD_PAD, WORLD_PAD);
    }
    if (!lowGraphics) drawFloorLight(targetWorldCtx, phase, timeSlot, clock);
    drawAnimatedFurnitureFX(targetWorldCtx, clock, phase);
    if (crimeRoomId && ROOMS[crimeRoomId]) {
      drawCrimeSceneMarker(targetWorldCtx, ROOMS[crimeRoomId], clock);
    }
    if (phase === 'NIGHT') {
      drawNightSleepingCots(targetWorldCtx, sortedActors, currentOpts, clock);
    }
    for (const actor of sortedActors) {
      drawChibiCharacter(targetWorldCtx, actor, clock, currentOpts, phase);
    }
    drawTimeOfDayLighting(targetWorldCtx, phase, timeSlot, clock);
    drawWorldRoomFrames(targetWorldCtx, currentOpts, crimeRoomId, clock);
    targetWorldCtx.restore();

    // 2. Blit worldCanvas to display canvas using camera pan/zoom with nearest-neighbor sharpness
    if (worldCanvas && worldCtx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#07090f';
      ctx.fillRect(0, 0, viewport.backingW, viewport.backingH);

      const effScale = getEffectiveScale();
      const dpr = viewport.dpr;
      const destX = Math.round(((-WORLD_PAD - camera.x) * effScale + viewport.centerX) * dpr);
      const destY = Math.round(((-WORLD_PAD - camera.y) * effScale + viewport.centerY) * dpr);
      const destW = Math.round(BUFFER_W * effScale * dpr);
      const destH = Math.round(BUFFER_H * effScale * dpr);

      ctx.drawImage(worldCanvas, 0, 0, BUFFER_W, BUFFER_H, destX, destY, destW, destH);
      ctx.restore();
    }

    // 3. Draw crisp screen-space Vietnamese UI overlays (headers, unread pills, nameplates, bubbles, HUD)
    screenHitBoxes = {
      hudButtons: [],
      edgeAlerts: [],
      nameplates: [],
      bubbles: []
    };

    ctx.save();
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
    } else if (viewport.dpr !== 1) {
      ctx.scale(viewport.dpr, viewport.dpr);
    }

    drawScreenRoomHeaders(ctx, countsByRoom, crimeRoomId, clock, phase);
    drawScreenNameplates(ctx, sortedActors, clock, phase);
    drawScreenSpeechBubbles(ctx, sortedActors, clock);
    drawScreenBroadcastBanner(ctx, clock);
    drawOffscreenRoomAlerts(ctx, crimeRoomId, clock);
    drawFallbackInCanvasCameraHud(ctx);

    const hoveredActor = currentOpts.hoverPlayerId ? actors.get(currentOpts.hoverPlayerId) : null;
    const hoveredRoom = !hoveredActor && currentOpts.hoverRoomId ? ROOMS[currentOpts.hoverRoomId] : null;
    drawScreenHoverTooltip(ctx, hoveredActor, hoveredRoom, phase);

    ctx.restore();

    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(renderFrame);
    }
  }

  // =========================================================================
  // POINTER HIT-TESTING, DRAG PANNING, WHEEL ZOOM & CAMERA CONTROLS
  // =========================================================================
  function getScreenPointerPos(ev) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return null;
    const clientX = ev.touches && ev.touches[0] ? ev.touches[0].clientX : ev.clientX;
    const clientY = ev.touches && ev.touches[0] ? ev.touches[0].clientY : ev.clientY;
    return {
      sx: ((clientX - rect.left) / rect.width) * viewport.cssW,
      sy: ((clientY - rect.top) / rect.height) * viewport.cssH,
      clientX,
      clientY
    };
  }

  function hitTestBoxList(list, sx, sy) {
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      if (sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h) {
        return b;
      }
    }
    return null;
  }

  function hitTestPlayerWorld(lx, ly) {
    const frontFirst = Array.from(actors.values()).sort((a, b) => b.y - a.y);
    for (const a of frontFirst) {
      if (lx >= a.x - 8 && lx <= a.x + 8 && ly >= a.y - 20 && ly <= a.y + 11) {
        return a.id;
      }
    }
    return null;
  }

  function hitTestRoomWorld(lx, ly) {
    for (const r of ROOM_LIST) {
      if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) {
        return r.id;
      }
    }
    return null;
  }

  function resolveHoverTargets(sx, sy) {
    const hudHit = hitTestBoxList(screenHitBoxes.hudButtons, sx, sy);
    if (hudHit) {
      return { hudAction: hudHit.action, edgeRoomId: null, playerId: null, roomId: null };
    }
    const edgeHit = hitTestBoxList(screenHitBoxes.edgeAlerts, sx, sy);
    if (edgeHit) {
      return { hudAction: null, edgeRoomId: edgeHit.roomId, playerId: null, roomId: edgeHit.roomId };
    }
    const bubbleHit = hitTestBoxList(screenHitBoxes.bubbles, sx, sy);
    if (bubbleHit) {
      return { hudAction: null, edgeRoomId: null, playerId: bubbleHit.playerId, roomId: null };
    }
    const nameHit = hitTestBoxList(screenHitBoxes.nameplates, sx, sy);
    if (nameHit) {
      return { hudAction: null, edgeRoomId: null, playerId: nameHit.playerId, roomId: null };
    }

    const worldPt = screenToWorld(sx, sy);
    const pId = hitTestPlayerWorld(worldPt.x, worldPt.y);
    const rId = pId ? null : hitTestRoomWorld(worldPt.x, worldPt.y);
    return { hudAction: null, edgeRoomId: null, playerId: pId, roomId: rId };
  }

  function updateCursorStyle() {
    if (!canvas || !canvas.style) return;
    if (dragState.isPanning) {
      canvas.style.cursor = 'grabbing';
    } else if (currentOpts.hoverHudAction || currentOpts.hoverPlayerId || currentOpts.hoverRoomId) {
      canvas.style.cursor = 'pointer';
    } else if (camera.zoom > 1.05) {
      canvas.style.cursor = 'grab';
    } else {
      canvas.style.cursor = 'default';
    }
  }

  function executeCameraAction(action) {
    if (action === 'zoom-in') {
      zoomIn(0.3);
    } else if (action === 'zoom-out') {
      zoomOut(0.3);
    } else if (action === 'reset') {
      resetCamera();
    } else if (action === 'follow') {
      toggleFollow();
    } else if (action === 'focus-room') {
      focusRoom(currentOpts.activeRoomId || 'HALL');
    }
  }

  function handleMouseDown(ev) {
    if (ev.button !== undefined && ev.button !== 0 && ev.button !== 1) return;
    const pt = getScreenPointerPos(ev);
    if (!pt) return;
    // Do not start a pan drag on fallback HUD buttons
    if (hitTestBoxList(screenHitBoxes.hudButtons, pt.sx, pt.sy)) return;

    dragState.active = true;
    dragState.moved = false;
    dragState.isPanning = false;
    dragState.pointerType = 'mouse';
    dragState.startClientX = pt.clientX;
    dragState.startClientY = pt.clientY;
    dragState.startCamX = camera.x;
    dragState.startCamY = camera.y;
  }

  function handleWindowMouseMove(ev) {
    if (!dragState.active || dragState.pointerType !== 'mouse' || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;

    const dxCss = ((ev.clientX - dragState.startClientX) / rect.width) * viewport.cssW;
    const dyCss = ((ev.clientY - dragState.startClientY) / rect.height) * viewport.cssH;

    if (!dragState.moved && Math.hypot(dxCss, dyCss) >= DRAG_THRESHOLD_PX) {
      dragState.moved = true;
      dragState.isPanning = true;
      camera.followEnabled = false;
      camera.mode = 'free';
      camera.focusedRoomId = null;
      camera.focusedPlayerId = null;
    }

    if (dragState.isPanning) {
      const s = getEffectiveScale() || 1;
      const nextX = dragState.startCamX - dxCss / s;
      const nextY = dragState.startCamY - dyCss / s;
      applyCameraTarget(nextX, nextY, camera.zoom, true);
      updateCursorStyle();
    }
  }

  function handleWindowMouseUp() {
    if (!dragState.active) return;
    if (dragState.moved) {
      dragState.suppressClickUntilMs = nowClock() + 90;
    }
    dragState.active = false;
    dragState.isPanning = false;
    syncDomCameraState();
    updateCursorStyle();
  }

  function handlePointerMove(ev) {
    if (dragState.isPanning) return;
    const pt = getScreenPointerPos(ev);
    if (!pt) return;
    const hit = resolveHoverTargets(pt.sx, pt.sy);
    currentOpts.hoverHudAction = hit.hudAction;
    currentOpts.hoverPlayerId = hit.playerId;
    currentOpts.hoverRoomId = hit.roomId;
    updateCursorStyle();
  }

  function handlePointerLeave() {
    currentOpts.hoverHudAction = null;
    currentOpts.hoverPlayerId = null;
    currentOpts.hoverRoomId = null;
    if (!dragState.isPanning) updateCursorStyle();
  }

  function handleClick(ev) {
    if (nowClock() < dragState.suppressClickUntilMs) return;
    const pt = getScreenPointerPos(ev);
    if (!pt) return;

    const hit = resolveHoverTargets(pt.sx, pt.sy);
    if (hit.hudAction) {
      executeCameraAction(hit.hudAction);
      return;
    }
    if (hit.edgeRoomId) {
      focusRoom(hit.edgeRoomId);
      if (typeof callbacks.onSelectRoom === 'function') {
        callbacks.onSelectRoom(hit.edgeRoomId);
      }
      return;
    }
    if (hit.playerId) {
      if (typeof callbacks.onSelectPlayer === 'function') {
        callbacks.onSelectPlayer(hit.playerId);
      }
      return;
    }
    if (hit.roomId && typeof callbacks.onSelectRoom === 'function') {
      callbacks.onSelectRoom(hit.roomId);
    }
  }

  function handleDoubleClick(ev) {
    if (nowClock() < dragState.suppressClickUntilMs) return;
    const pt = getScreenPointerPos(ev);
    if (!pt) return;
    const hit = resolveHoverTargets(pt.sx, pt.sy);
    if (hit.hudAction) return;

    if (camera.targetZoom < 1.4) {
      if (hit.playerId) {
        focusPlayer(hit.playerId);
      } else if (hit.roomId) {
        focusRoom(hit.roomId);
      } else {
        const wPt = screenToWorld(pt.sx, pt.sy);
        panTo(wPt.x, wPt.y, { zoom: ROOM_FOCUS_ZOOM });
      }
    } else {
      resetCamera();
    }
  }

  function handleWheel(ev) {
    if (!canvas) return;
    if (typeof ev.preventDefault === 'function') ev.preventDefault();
    const pt = getScreenPointerPos(ev);
    if (!pt) return;

    const delta = clamp(Number(ev.deltaY) || 0, -180, 180);
    if (delta === 0) return;

    const factor = Math.exp(-delta * 0.0015);
    const nextZoom = clamp(camera.targetZoom * factor, MIN_ZOOM, MAX_ZOOM);
    setZoom(nextZoom, { screenX: pt.sx, screenY: pt.sy });
  }

  function handleTouchStart(ev) {
    if (!ev.touches || ev.touches.length !== 1) return;
    const pt = getScreenPointerPos(ev);
    if (!pt) return;
    dragState.active = true;
    dragState.moved = false;
    dragState.isPanning = false;
    dragState.pointerType = 'touch';
    dragState.startClientX = pt.clientX;
    dragState.startClientY = pt.clientY;
    dragState.startCamX = camera.x;
    dragState.startCamY = camera.y;
  }

  function handleTouchMove(ev) {
    if (!dragState.active || dragState.pointerType !== 'touch' || !ev.touches || ev.touches.length !== 1 || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const touch = ev.touches[0];
    const dxCss = ((touch.clientX - dragState.startClientX) / rect.width) * viewport.cssW;
    const dyCss = ((touch.clientY - dragState.startClientY) / rect.height) * viewport.cssH;

    if (!dragState.moved && Math.hypot(dxCss, dyCss) >= DRAG_THRESHOLD_PX) {
      dragState.moved = true;
      dragState.isPanning = true;
      camera.followEnabled = false;
      camera.mode = 'free';
      camera.focusedRoomId = null;
      camera.focusedPlayerId = null;
    }

    if (dragState.isPanning) {
      if (typeof ev.preventDefault === 'function') ev.preventDefault();
      const s = getEffectiveScale() || 1;
      applyCameraTarget(dragState.startCamX - dxCss / s, dragState.startCamY - dyCss / s, camera.zoom, true);
    }
  }

  function handleTouchEnd() {
    if (!dragState.active || dragState.pointerType !== 'touch') return;
    if (dragState.moved) {
      dragState.suppressClickUntilMs = nowClock() + 120;
    }
    dragState.active = false;
    dragState.isPanning = false;
    syncDomCameraState();
  }

  function handleExternalToolbarClick(ev) {
    const target = ev.target && ev.target.closest ? ev.target.closest('[data-map-action]') : null;
    if (!target) return;
    const action = target.getAttribute('data-map-action');
    if (action) {
      ev.preventDefault();
      executeCameraAction(action);
    }
  }

  function bindExternalCameraToolbar() {
    unbindExternalCameraToolbar();
    if (typeof document === 'undefined') return;
    let bar = null;
    if (canvas && canvas.parentElement && typeof canvas.parentElement.querySelector === 'function') {
      bar = canvas.parentElement.querySelector('#mapCameraControls, .map-camera-controls');
    }
    if (!bar && typeof document.getElementById === 'function') {
      bar = document.getElementById('mapCameraControls');
    }
    if (bar && typeof bar.addEventListener === 'function') {
      externalCamToolbar = bar;
      externalCamToolbar.addEventListener('click', handleExternalToolbarClick);
      syncedFollowBtnState = null;
      syncedResetBtnState = null;
      syncDomCameraState();
    }
  }

  function unbindExternalCameraToolbar() {
    if (externalCamToolbar && typeof externalCamToolbar.removeEventListener === 'function') {
      externalCamToolbar.removeEventListener('click', handleExternalToolbarClick);
    }
    externalCamToolbar = null;
    syncedFollowBtnState = null;
    syncedResetBtnState = null;
  }

  // =========================================================================
  // PUBLIC CAMERA CONTROL METHODS
  // =========================================================================
  function setZoom(nextZoom, anchor = null) {
    const z = clamp(Number(nextZoom) || 1, MIN_ZOOM, MAX_ZOOM);
    let nextX = camera.targetX;
    let nextY = camera.targetY;

    if (anchor && typeof anchor.screenX === 'number' && typeof anchor.screenY === 'number') {
      // Pin the world point currently under (screenX, screenY)
      const worldUnderCursor = screenToWorld(anchor.screenX, anchor.screenY);
      const nextScale = viewport.baseScale * z || 1;
      nextX = worldUnderCursor.x - (anchor.screenX - viewport.centerX) / nextScale;
      nextY = worldUnderCursor.y - (anchor.screenY - viewport.centerY) / nextScale;
      camera.followEnabled = false;
      camera.focusedRoomId = null;
      camera.focusedPlayerId = null;
      camera.mode = z <= 1.03 ? 'overview' : 'free';
      if (camera.mode === 'overview') {
        nextX = DEFAULT_CAM_X;
        nextY = DEFAULT_CAM_Y;
      }
    } else if (anchor && typeof anchor.worldX === 'number' && typeof anchor.worldY === 'number') {
      nextX = anchor.worldX;
      nextY = anchor.worldY;
    } else if (camera.mode === 'overview' && z > 1.08 && currentOpts.activeRoomId && ROOMS[currentOpts.activeRoomId]) {
      // Zooming in from overview via (+) toolbar button gently biases toward active camera room
      const rc = getRoomCenter(currentOpts.activeRoomId);
      nextX = camera.targetX + (rc.x - camera.targetX) * 0.45;
      nextY = camera.targetY + (rc.y - camera.targetY) * 0.45;
      camera.mode = 'free';
    } else if (!camera.followEnabled && z <= 1.03) {
      camera.mode = 'overview';
      camera.focusedRoomId = null;
      camera.focusedPlayerId = null;
      nextX = DEFAULT_CAM_X;
      nextY = DEFAULT_CAM_Y;
    }

    applyCameraTarget(nextX, nextY, z, Boolean(anchor && anchor.immediate));
    return camera.targetZoom;
  }

  function zoomIn(step = 0.28) {
    return setZoom(camera.targetZoom + (Number(step) || 0.28));
  }

  function zoomOut(step = 0.28) {
    return setZoom(camera.targetZoom - (Number(step) || 0.28));
  }

  function panBy(dxWorld, dyWorld, opts = {}) {
    camera.followEnabled = false;
    camera.mode = 'free';
    camera.focusedRoomId = null;
    camera.focusedPlayerId = null;
    applyCameraTarget(
      camera.targetX + (Number(dxWorld) || 0),
      camera.targetY + (Number(dyWorld) || 0),
      camera.targetZoom,
      Boolean(opts.immediate)
    );
  }

  function panTo(worldX, worldY, opts = {}) {
    camera.followEnabled = false;
    camera.mode = 'free';
    camera.focusedRoomId = null;
    camera.focusedPlayerId = null;
    const z = opts.zoom !== undefined ? opts.zoom : camera.targetZoom;
    applyCameraTarget(worldX, worldY, z, Boolean(opts.immediate));
  }

  function focusRoom(roomId, opts = {}) {
    if (!roomId || !ROOMS[roomId]) return false;
    camera.followEnabled = false;
    camera.mode = 'room';
    camera.focusedRoomId = roomId;
    camera.focusedPlayerId = null;
    const rc = getRoomCenter(roomId);
    const z = opts.zoom !== undefined ? opts.zoom : Math.max(camera.targetZoom, ROOM_FOCUS_ZOOM);
    applyCameraTarget(rc.x, rc.y, z, Boolean(opts.immediate));
    return true;
  }

  function focusPlayer(playerId, opts = {}) {
    const actor = playerId ? actors.get(playerId) : null;
    if (!actor) return false;
    camera.followEnabled = false;
    camera.mode = 'player';
    camera.focusedPlayerId = playerId;
    camera.focusedRoomId = null;
    const z = opts.zoom !== undefined ? opts.zoom : Math.max(camera.targetZoom, FOLLOW_SPEAKER_ZOOM);
    applyCameraTarget(actor.x, actor.y - 6, z, Boolean(opts.immediate));
    return true;
  }

  function setFollowMode(enabledOrMode) {
    const enable = enabledOrMode === true || enabledOrMode === 'speaker' || enabledOrMode === 'auto' || enabledOrMode === 'follow';
    camera.followEnabled = enable;
    if (enable) {
      camera.mode = 'follow';
      camera.focusedRoomId = null;
      camera.focusedPlayerId = null;
      const target = resolveAutoFollowTarget(nowClock());
      applyCameraTarget(target.x, target.y, target.zoom, false);
    } else if (camera.mode === 'follow') {
      camera.mode = camera.targetZoom <= 1.05 ? 'overview' : 'free';
      notifyCameraChanged();
    }
    return camera.followEnabled;
  }

  function toggleFollow() {
    return setFollowMode(!camera.followEnabled);
  }

  function resetCamera(opts = {}) {
    camera.followEnabled = false;
    camera.mode = 'overview';
    camera.focusedRoomId = null;
    camera.focusedPlayerId = null;
    camera.lastFollowedActorId = null;
    applyCameraTarget(DEFAULT_CAM_X, DEFAULT_CAM_Y, 1, Boolean(opts.immediate));
  }

  function getCameraState() {
    return {
      x: camera.x,
      y: camera.y,
      zoom: camera.zoom,
      targetX: camera.targetX,
      targetY: camera.targetY,
      targetZoom: camera.targetZoom,
      mode: camera.followEnabled ? 'follow' : camera.mode,
      followEnabled: camera.followEnabled,
      focusedRoomId: camera.focusedRoomId,
      focusedPlayerId: camera.focusedPlayerId,
      viewportW: viewport.cssW,
      viewportH: viewport.cssH,
      baseScale: viewport.baseScale
    };
  }

  // =========================================================================
  // PUBLIC LIFECYCLE API (mount, update, destroy)
  // =========================================================================
  function mount(canvasEl, handlers = {}) {
    if (!canvasEl) return;
    if (canvas === canvasEl && rafId) {
      callbacks.onSelectRoom = handlers.onSelectRoom || callbacks.onSelectRoom;
      callbacks.onSelectPlayer = handlers.onSelectPlayer || callbacks.onSelectPlayer;
      callbacks.onCameraChange = handlers.onCameraChange || callbacks.onCameraChange;
      bindExternalCameraToolbar();
      return;
    }

    destroy();

    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    if (ctx) ctx.imageSmoothingEnabled = false;

    callbacks.onSelectRoom = handlers.onSelectRoom || null;
    callbacks.onSelectPlayer = handlers.onSelectPlayer || null;
    callbacks.onCameraChange = handlers.onCameraChange || null;

    if (!staticCanvas) {
      staticCanvas = buildStaticFacilityCanvas();
    }

    syncViewportSize();
    if (handlers.initialZoom !== undefined) {
      setZoom(handlers.initialZoom, { immediate: true });
    }
    if (handlers.followMode !== undefined) {
      setFollowMode(handlers.followMode);
    }
    bindExternalCameraToolbar();
    syncDomCameraState();

    canvas.addEventListener('mousedown', handleMouseDown);
    canvas.addEventListener('mousemove', handlePointerMove);
    canvas.addEventListener('mouseleave', handlePointerLeave);
    canvas.addEventListener('click', handleClick);
    canvas.addEventListener('dblclick', handleDoubleClick);
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    canvas.addEventListener('touchstart', handleTouchStart, { passive: true });
    canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
    canvas.addEventListener('touchend', handleTouchEnd);

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('mousemove', handleWindowMouseMove);
      window.addEventListener('mouseup', handleWindowMouseUp);
    }

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        syncViewportSize();
      });
      resizeObserver.observe(canvas);
      if (canvas.parentElement) {
        resizeObserver.observe(canvas.parentElement);
      }
    }

    lastFrameMs = 0;
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      document.addEventListener('visibilitychange', syncVisibility);
      syncVisibility();
    } else {
      renderFrame(nowClock());
    }
  }

  function update(state, opts = {}) {
    currentState = state || currentState;
    const prevActiveRoom = currentOpts.activeRoomId;

    if (opts.activeRoomId) {
      currentOpts.activeRoomId = opts.activeRoomId;
    }
    if (opts.typingPlayerIds !== undefined) {
      const list = Array.isArray(opts.typingPlayerIds)
        ? opts.typingPlayerIds
        : Array.from(opts.typingPlayerIds || []);
      currentOpts.typingSet = new Set(list.filter(Boolean));
    }
    if (opts.unreadByRoom !== undefined) {
      currentOpts.unreadByRoom = opts.unreadByRoom || {};
    }
    if (opts.revealRoles !== undefined) {
      currentOpts.revealRoles = Boolean(opts.revealRoles);
    }

    if (currentState) {
      syncActorsFromState(currentState);
    }

    // Optional v5 camera directives via update() options
    if (opts.followSpeaker !== undefined) {
      setFollowMode(Boolean(opts.followSpeaker));
    }
    if (opts.focusPlayerId) {
      focusPlayer(opts.focusPlayerId);
    } else if (opts.focusRoomId) {
      focusRoom(opts.focusRoomId);
    } else if (
      opts.activeRoomId &&
      opts.activeRoomId !== prevActiveRoom &&
      camera.mode === 'room' &&
      !camera.followEnabled &&
      ROOMS[opts.activeRoomId]
    ) {
      // When zoomed into a room and GM switches room camera tab, smoothly glide to the new room!
      focusRoom(opts.activeRoomId, { zoom: camera.targetZoom });
    }
  }

  function destroy() {
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', syncVisibility);
    if (rafId && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafId);
    }
    rafId = null;

    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }

    unbindExternalCameraToolbar();

    if (canvas) {
      canvas.removeEventListener('mousedown', handleMouseDown);
      canvas.removeEventListener('mousemove', handlePointerMove);
      canvas.removeEventListener('mouseleave', handlePointerLeave);
      canvas.removeEventListener('click', handleClick);
      canvas.removeEventListener('dblclick', handleDoubleClick);
      canvas.removeEventListener('wheel', handleWheel);
      canvas.removeEventListener('touchstart', handleTouchStart);
      canvas.removeEventListener('touchmove', handleTouchMove);
      canvas.removeEventListener('touchend', handleTouchEnd);
      if (canvas.style) canvas.style.cursor = 'default';
    }

    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    }

    dragState.active = false;
    dragState.moved = false;
    dragState.isPanning = false;
    syncedDatasetMode = '';
    syncedDatasetZoom = '';
    syncedDatasetPanning = '';
    canvas = null;
    ctx = null;
    lastFrameMs = 0;
  }

  const PixelMapAPI = {
    LOGICAL_W,
    LOGICAL_H,
    ROOMS,
    NIGHT_DORM_ROOMS,
    getEffectivePlayerRoom,
    mount,
    update,
    destroy,
    resize: syncViewportSize,
    zoomIn,
    zoomOut,
    setZoom,
    panBy,
    panTo,
    focusRoom,
    focusPlayer,
    setFollowMode,
    toggleFollow,
    resetCamera,
    getCameraState,
    worldToScreen,
    screenToWorld
  };

  if (typeof window !== 'undefined') {
    window.PixelMap = PixelMapAPI;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PixelMapAPI;
  }
})();
