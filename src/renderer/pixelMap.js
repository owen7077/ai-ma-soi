(function () {
  'use strict';

  let lowGraphics = false;
  const LOGICAL_W = 580;
  const LOGICAL_H = 400;
  const WORLD_PAD = 180;
  const BUFFER_W = LOGICAL_W + WORLD_PAD * 2;
  const BUFFER_H = LOGICAL_H + WORLD_PAD * 2;

  const DEFAULT_CAM_X = LOGICAL_W * 0.5; // 290
  const DEFAULT_CAM_Y = LOGICAL_H * 0.5; // 200
  const MIN_ZOOM = 0.82;
  const MAX_ZOOM = 2.85;
  const ROOM_FOCUS_ZOOM = 1.72;
  const FOLLOW_SPEAKER_ZOOM = 1.84;
  const DRAG_THRESHOLD_PX = 5;

  // =========================================================================
  // v6.5 ARCHITECTURAL FACILITY ROOMS + 13 PRIVATE WALLED BEDROOM CABINS
  // =========================================================================
  const ROOMS = {
    MEDBAY: {
      id: 'MEDBAY',
      name: 'Phòng Y tế',
      shortLabel: 'Y TẾ',
      x: 62,
      y: 46,
      w: 126,
      h: 116,
      accent: '#10b981',
      wallTop: '#334155',
      wallFace: '#1d3940',
      wallFaceHi: '#274d56',
      wallTrim: '#0d9488',
      doors: {
        north: [],
        south: [[114, 136]],
        west: [[62, 75], [100, 113], [138, 151]],
        east: [[92, 112]]
      },
      slots: [
        [90, 96], [124, 92], [158, 96], [170, 118],
        [86, 124], [118, 122], [148, 126], [104, 142],
        [138, 78], [136, 110], [78, 110], [164, 142], [168, 82]
      ],
      nightSlots: [
        [33, 72], [33, 110], [33, 148]
      ]
    },
    CAFETERIA: {
      id: 'CAFETERIA',
      name: 'Nhà Ăn',
      shortLabel: 'NHÀ ĂN',
      x: 212,
      y: 50,
      w: 156,
      h: 108,
      accent: '#f59e0b',
      wallTop: '#3d3445',
      wallFace: '#3b2621',
      wallFaceHi: '#4f332c',
      wallTrim: '#b45309',
      doors: {
        north: [[231, 245], [283, 297], [335, 349]],
        south: [[278, 302]],
        west: [[92, 112]],
        east: [[92, 112]]
      },
      slots: [
        [290, 106], [238, 92], [264, 92], [316, 92], [342, 92],
        [236, 128], [264, 130], [290, 134], [316, 130], [344, 128],
        [224, 112], [356, 112], [290, 86]
      ],
      nightSlots: [
        [238, 34], [290, 34], [342, 34]
      ]
    },
    STORAGE: {
      id: 'STORAGE',
      name: 'Kho Tiếp tế',
      shortLabel: 'KHO',
      x: 392,
      y: 46,
      w: 126,
      h: 116,
      accent: '#f97316',
      wallTop: '#42362d',
      wallFace: '#36271d',
      wallFaceHi: '#4a3527',
      wallTrim: '#9a3412',
      doors: {
        north: [],
        south: [[444, 466]],
        west: [[92, 112]],
        east: [[62, 75], [100, 113], [138, 151]]
      },
      slots: [
        [422, 96], [454, 92], [486, 98], [412, 122],
        [442, 120], [472, 122], [498, 126], [428, 142],
        [466, 78], [482, 142], [408, 104], [500, 104], [456, 142]
      ],
      nightSlots: [
        [547, 72], [547, 110], [547, 148]
      ]
    },
    HALL: {
      id: 'HALL',
      name: 'Phòng Sảnh',
      shortLabel: 'SẢNH CHÍNH',
      x: 204,
      y: 186,
      w: 172,
      h: 182,
      accent: '#38bdf8',
      wallTop: '#3e354b',
      wallFace: '#2d1826',
      wallFaceHi: '#402235',
      wallTrim: '#b91c1c',
      doors: {
        north: [[278, 302]],
        south: [],
        west: [[204, 222], [294, 314]],
        east: [[204, 222], [294, 314]]
      },
      slots: [
        [252, 250], [290, 242], [328, 250],
        [228, 276], [352, 276],
        [226, 306], [354, 306],
        [248, 330], [276, 340], [304, 340], [332, 330],
        [232, 226], [348, 226]
      ]
    },
    ARCHIVE: {
      id: 'ARCHIVE',
      name: 'Phòng Lưu trữ',
      shortLabel: 'LƯU TRỮ',
      x: 62,
      y: 224,
      w: 126,
      h: 132,
      accent: '#a855f7',
      wallTop: '#3b3048',
      wallFace: '#291e32',
      wallFaceHi: '#3a2a47',
      wallTrim: '#7e22ce',
      doors: {
        north: [[114, 136]],
        south: [],
        west: [[254, 269], [310, 325]],
        east: [[294, 314]]
      },
      slots: [
        [124, 274], [156, 274], [112, 298], [144, 298],
        [168, 296], [84, 316], [114, 324], [144, 324],
        [168, 326], [96, 340], [126, 340], [156, 340], [112, 258]
      ],
      nightSlots: [
        [33, 266], [33, 322]
      ]
    },
    GENERATOR: {
      id: 'GENERATOR',
      name: 'Phòng Máy phát',
      shortLabel: 'MÁY PHÁT',
      x: 392,
      y: 224,
      w: 126,
      h: 132,
      accent: '#eab308',
      wallTop: '#353e4d',
      wallFace: '#1e2633',
      wallFaceHi: '#2b374a',
      wallTrim: '#ca8a04',
      doors: {
        north: [[444, 466]],
        south: [],
        west: [[294, 314]],
        east: [[254, 269], [310, 325]]
      },
      slots: [
        [416, 274], [440, 280], [412, 300], [438, 308],
        [466, 320], [494, 320], [414, 330], [444, 334],
        [474, 338], [500, 336], [428, 260], [502, 308], [408, 316]
      ],
      nightSlots: [
        [547, 266], [547, 322]
      ]
    }
  };

  // 13 Dedicated Walled Private Bedroom Suites (P.01 – P.13), aligned 1-to-1 with NIGHT_DORM_ROOMS seat routing
  const PRIVATE_BEDROOMS = [
    // West Medical Suite Annex (Seats 1, 6, 11)
    { num: 1, label: 'P.01', wingId: 'MEDBAY', x: 10, y: 46, w: 52, h: 38, doorSide: 'east', doorPos: [62, 75], threshold: [64, 69], bedX: 25, bedY: 70, winSide: 'west', accent: '#14b8a6' },
    { num: 6, label: 'P.06', wingId: 'MEDBAY', x: 10, y: 85, w: 52, h: 38, doorSide: 'east', doorPos: [100, 113], threshold: [64, 107], bedX: 25, bedY: 108, winSide: 'west', accent: '#0ea5e9' },
    { num: 11, label: 'P.11', wingId: 'MEDBAY', x: 10, y: 124, w: 52, h: 38, doorSide: 'east', doorPos: [138, 151], threshold: [64, 145], bedX: 25, bedY: 146, winSide: 'west', accent: '#6366f1' },

    // North Commons Loft Suites (Seats 2, 7, 12)
    { num: 2, label: 'P.02', wingId: 'CAFETERIA', x: 213, y: 6, w: 50, h: 44, doorSide: 'south', doorPos: [231, 245], threshold: [238, 54], bedX: 230, bedY: 32, winSide: 'north', accent: '#f59e0b' },
    { num: 7, label: 'P.07', wingId: 'CAFETERIA', x: 265, y: 6, w: 50, h: 44, doorSide: 'south', doorPos: [283, 297], threshold: [290, 54], bedX: 282, bedY: 32, winSide: 'north', accent: '#ec4899' },
    { num: 12, label: 'P.12', wingId: 'CAFETERIA', x: 317, y: 6, w: 50, h: 44, doorSide: 'south', doorPos: [335, 349], threshold: [342, 54], bedX: 334, bedY: 32, winSide: 'north', accent: '#8b5cf6' },

    // East Supply Suite Annex (Seats 3, 8, 13)
    { num: 3, label: 'P.03', wingId: 'STORAGE', x: 518, y: 46, w: 52, h: 38, doorSide: 'west', doorPos: [62, 75], threshold: [516, 69], bedX: 551, bedY: 70, winSide: 'east', accent: '#f97316' },
    { num: 8, label: 'P.08', wingId: 'STORAGE', x: 518, y: 85, w: 52, h: 38, doorSide: 'west', doorPos: [100, 113], threshold: [516, 107], bedX: 551, bedY: 108, winSide: 'east', accent: '#eab308' },
    { num: 13, label: 'P.13', wingId: 'STORAGE', x: 518, y: 124, w: 52, h: 38, doorSide: 'west', doorPos: [138, 151], threshold: [516, 145], bedX: 551, bedY: 146, winSide: 'east', accent: '#10b981' },

    // South-West Archive Dorm Suites (Seats 4, 9)
    { num: 4, label: 'P.04', wingId: 'ARCHIVE', x: 10, y: 234, w: 52, h: 52, doorSide: 'east', doorPos: [254, 269], threshold: [64, 262], bedX: 25, bedY: 264, winSide: 'west', accent: '#a855f7' },
    { num: 9, label: 'P.09', wingId: 'ARCHIVE', x: 10, y: 290, w: 52, h: 52, doorSide: 'east', doorPos: [310, 325], threshold: [64, 318], bedX: 25, bedY: 320, winSide: 'west', accent: '#38bdf8' },

    // South-East Generator Dorm Suites (Seats 5, 10)
    { num: 5, label: 'P.05', wingId: 'GENERATOR', x: 518, y: 234, w: 52, h: 52, doorSide: 'west', doorPos: [254, 269], threshold: [516, 262], bedX: 551, bedY: 264, winSide: 'east', accent: '#eab308' },
    { num: 10, label: 'P.10', wingId: 'GENERATOR', x: 518, y: 290, w: 52, h: 52, doorSide: 'west', doorPos: [310, 325], threshold: [516, 318], bedX: 551, bedY: 320, winSide: 'east', accent: '#fb7185' }
  ];

  // Overhead Glass Ceiling Skylights (Cửa sổ trời)
  const SKYLIGHTS = [
    { id: 'SKY_HALL', roomId: 'HALL', cx: 290, cy: 278, rx: 44, ry: 34, shape: 'octagon' },
    { id: 'SKY_CAF', roomId: 'CAFETERIA', cx: 290, cy: 110, rx: 32, ry: 18, shape: 'rect' },
    { id: 'SKY_ARC', roomId: 'ARCHIVE', cx: 126, cy: 302, rx: 25, ry: 18, shape: 'rect' },
    { id: 'SKY_JWEST', roomId: null, cx: 125, cy: 193, rx: 13, ry: 11, shape: 'octagon' },
    { id: 'SKY_JEAST', roomId: null, cx: 455, cy: 193, rx: 13, ry: 11, shape: 'octagon' }
  ];

  // Exterior Mullioned Wall Windows (Cửa sổ thường)
  const EXTERIOR_WINDOWS = [
    // North walls of main rooms
    { x: 84, y: 49, w: 22, h: 11, orient: 'north', roomId: 'MEDBAY' },
    { x: 146, y: 49, w: 22, h: 11, orient: 'north', roomId: 'MEDBAY' },
    { x: 412, y: 49, w: 22, h: 11, orient: 'north', roomId: 'STORAGE' },
    { x: 474, y: 49, w: 22, h: 11, orient: 'north', roomId: 'STORAGE' },
    { x: 224, y: 189, w: 26, h: 12, orient: 'north', roomId: 'HALL' },
    { x: 330, y: 189, w: 26, h: 12, orient: 'north', roomId: 'HALL' },
    { x: 76, y: 227, w: 22, h: 11, orient: 'north', roomId: 'ARCHIVE' },
    { x: 152, y: 227, w: 22, h: 11, orient: 'north', roomId: 'ARCHIVE' },
    { x: 408, y: 227, w: 22, h: 11, orient: 'north', roomId: 'GENERATOR' },
    { x: 480, y: 227, w: 22, h: 11, orient: 'north', roomId: 'GENERATOR' }
  ];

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

  function findBedroomCabinAt(x, y) {
    for (const c of PRIVATE_BEDROOMS) {
      if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) {
        return c;
      }
    }
    return null;
  }

  // =========================================================================
  // CORRIDOR WAYPOINT GRAPH (90-degree pathfinding through rooms & private doors)
  // =========================================================================
  const WAYPOINTS = {
    R_MEDBAY: { x: 125, y: 112 },
    R_CAFETERIA: { x: 290, y: 108 },
    R_STORAGE: { x: 455, y: 112 },
    R_HALL: { x: 290, y: 236 },
    R_ARCHIVE: { x: 125, y: 304 },
    R_GENERATOR: { x: 444, y: 304 },

    D_MED_E: { x: 186, y: 102 },
    D_MED_S: { x: 125, y: 160 },
    D_CAF_W: { x: 214, y: 102 },
    D_CAF_E: { x: 366, y: 102 },
    D_CAF_S: { x: 290, y: 156 },
    D_STO_W: { x: 394, y: 102 },
    D_STO_S: { x: 455, y: 160 },

    D_HAL_N: { x: 290, y: 196 },
    D_HAL_WU: { x: 206, y: 213 },
    D_HAL_WL: { x: 206, y: 304 },
    D_HAL_EU: { x: 374, y: 213 },
    D_HAL_EL: { x: 374, y: 304 },

    D_ARC_N: { x: 125, y: 234 },
    D_ARC_E: { x: 186, y: 304 },
    D_GEN_N: { x: 455, y: 234 },
    D_GEN_W: { x: 394, y: 304 },

    J_WEST: { x: 125, y: 213 },
    J_EAST: { x: 455, y: 213 }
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

    ['D_MED_E', 'D_CAF_W'],
    ['D_CAF_E', 'D_STO_W'],
    ['D_CAF_S', 'D_HAL_N'],
    ['D_MED_S', 'J_WEST'],
    ['D_ARC_N', 'J_WEST'],
    ['D_HAL_WU', 'J_WEST'],
    ['D_STO_S', 'J_EAST'],
    ['D_GEN_N', 'J_EAST'],
    ['D_HAL_EU', 'J_EAST'],
    ['D_ARC_E', 'D_HAL_WL'],
    ['D_GEN_W', 'D_HAL_EL']
  ];

  const ADJ = {};
  for (const k of Object.keys(WAYPOINTS)) ADJ[k] = [];
  for (const [a, b] of GRAPH_EDGES) {
    ADJ[a].push(b);
    ADJ[b].push(a);
  }

  function findCorridorPath(fromRoomId, toRoomId, targetSlot, currentPos = null) {
    const pts = [];
    if (currentPos) {
      const startCabin = findBedroomCabinAt(currentPos.x, currentPos.y);
      const destCabinSame = findBedroomCabinAt(targetSlot[0], targetSlot[1]);
      if (startCabin && (!destCabinSame || destCabinSame.num !== startCabin.num)) {
        pts.push({ x: startCabin.threshold[0], y: startCabin.threshold[1] });
      }
    }

    if (fromRoomId && toRoomId && fromRoomId !== toRoomId) {
      const startKey = `R_${fromRoomId}`;
      const goalKey = `R_${toRoomId}`;
      if (WAYPOINTS[startKey] && WAYPOINTS[goalKey]) {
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
        if (found) {
          for (let idx = 1; idx < found.length - 1; idx++) {
            const wp = WAYPOINTS[found[idx]];
            pts.push({ x: wp.x, y: wp.y });
          }
        }
      }
    }

    const destCabin = findBedroomCabinAt(targetSlot[0], targetSlot[1]);
    if (destCabin) {
      pts.push({ x: destCabin.threshold[0], y: destCabin.threshold[1] });
    }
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

  function drawPixelPanel(ctx, x, y, w, h, bgColor, borderColor, topHighlightColor) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.max(4, Math.round(w));
    const rh = Math.max(4, Math.round(h));

    ctx.fillStyle = borderColor;
    ctx.fillRect(rx + 1, ry, rw - 2, rh);
    ctx.fillRect(rx, ry + 1, rw, rh - 2);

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

  // Time-of-day solar & lunar directional shadow vector
  function getSunShadowVector(phase, timeSlot) {
    if (phase === 'NIGHT') return { dx: 2, dy: 3, alpha: 0.42, beamX: 5, beamY: 16, sky: '#1e3a8a', skyHi: '#93c5fd', ray: 'rgba(147, 197, 253, 0.085)' };
    if (phase === 'PRE_GAME') return { dx: 2, dy: 3, alpha: 0.36, beamX: 2, beamY: 12, sky: '#1e293b', skyHi: '#64748b', ray: 'rgba(148, 163, 184, 0.06)' };
    if (timeSlot === 'MORNING') return { dx: 5, dy: 3, alpha: 0.38, beamX: 11, beamY: 18, sky: '#f97316', skyHi: '#fde68a', ray: 'rgba(253, 224, 138, 0.135)' };
    if (timeSlot === 'NOON') return { dx: 1, dy: 2, alpha: 0.34, beamX: 2, beamY: 14, sky: '#38bdf8', skyHi: '#fef9c3', ray: 'rgba(254, 249, 195, 0.15)' };
    if (timeSlot === 'AFTERNOON') return { dx: -5, dy: 3, alpha: 0.40, beamX: -11, beamY: 18, sky: '#ea580c', skyHi: '#fed7aa', ray: 'rgba(251, 146, 60, 0.14)' };
    return { dx: -3, dy: 4, alpha: 0.44, beamX: -6, beamY: 15, sky: '#6d28d9', skyHi: '#f472b6', ray: 'rgba(216, 180, 254, 0.08)' };
  }

  // =========================================================================
  // STATIC 2.5D ARCHITECTURAL MAP + 13 PRIVATE BEDROOMS PRE-RENDERER
  // =========================================================================
  function buildStaticFacilityCanvas() {
    const off = createOffscreenCanvas(BUFFER_W, BUFFER_H);
    if (!off) return null;
    const ctx = off.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    // 1. Deep subterranean slate courtyard & terraced stone masonry
    fillPx(ctx, 0, 0, BUFFER_W, BUFFER_H, '#05070e');
    for (let y = 0; y < BUFFER_H; y += 10) {
      const shift = ((y / 10) % 2) * 9;
      for (let x = shift; x < BUFFER_W; x += 18) {
        fillPx(ctx, x, y, 17, 9, '#080c16');
        fillPx(ctx, x, y, 3, 1, '#0d1424');
      }
    }

    ctx.save();
    ctx.translate(WORLD_PAD, WORLD_PAD);

    drawSubterraneanPerimeter(ctx);

    // 2. Grand Architectural Connecting Corridors with stone trim & deep trench drop shadows
    function drawCorridorTilePatch(x, y, w, h, hasNorthWall, hasWestWall, hasSouthSkirt) {
      // Exterior drop shadow beneath elevated corridor bridge
      fillPx(ctx, x + 3, y + h, w, 8, 'rgba(0, 0, 0, 0.58)');
      for (let ty = y; ty < y + h; ty += 6) {
        for (let tx = x; tx < x + w; tx += 6) {
          const even = (((tx / 6) | 0) + ((ty / 6) | 0)) % 2 === 0;
          const cw = Math.min(6, x + w - tx);
          const ch = Math.min(6, y + h - ty);
          fillPx(ctx, tx, ty, cw, ch, even ? '#1e2738' : '#161e2c');
          fillPx(ctx, tx, ty, cw, 1, '#111723');
        }
      }
      // Subtle center runner strip
      if (w >= h && h >= 14) {
        fillPx(ctx, x, y + Math.floor(h * 0.5) - 2, w, 4, '#273449');
      } else if (h > w && w >= 14) {
        fillPx(ctx, x + Math.floor(w * 0.5) - 2, y, 4, h, '#273449');
      }
      if (hasNorthWall) {
        fillPx(ctx, x, y - 11, w, 3, '#3b495e');
        fillPx(ctx, x, y - 11, w, 1, '#586982');
        fillPx(ctx, x, y - 8, w, 8, '#1e293b');
        fillPx(ctx, x, y - 2, w, 2, '#0f172a');
        fillPx(ctx, x, y, w, 3, 'rgba(0,0,0,0.44)');
      }
      if (hasWestWall) {
        fillPx(ctx, x - 3, y, 3, h, '#2d3a4f');
        fillPx(ctx, x, y, 2, h, 'rgba(0,0,0,0.34)');
      }
      if (hasSouthSkirt) {
        fillPx(ctx, x, y + h, w, 3, '#2b3648');
        fillPx(ctx, x, y + h + 3, w, 5, '#090d16');
      }
    }

    // Upper horizontal corridors (MEDBAY <-> CAFETERIA, CAFETERIA <-> STORAGE)
    drawCorridorTilePatch(184, 92, 32, 20, true, false, true);
    drawCorridorTilePatch(364, 92, 32, 20, true, false, true);

    // Center North-South Atrium Corridor (CAFETERIA <-> HALL)
    drawCorridorTilePatch(278, 154, 24, 36, false, true, false);
    fillPx(ctx, 302, 158, 3, 28, '#2d3a4f');

    // West cross gallery (MEDBAY South <-> ARCHIVE North <-> HALL West Upper)
    drawCorridorTilePatch(114, 158, 22, 70, false, true, false);
    fillPx(ctx, 136, 162, 3, 40, '#2d3a4f');
    drawCorridorTilePatch(136, 204, 72, 18, true, false, true);

    // East cross gallery (STORAGE South <-> GENERATOR North <-> HALL East Upper)
    drawCorridorTilePatch(444, 158, 22, 70, false, false, false);
    fillPx(ctx, 466, 162, 3, 64, '#2d3a4f');
    fillPx(ctx, 441, 162, 3, 40, '#2d3a4f');
    drawCorridorTilePatch(372, 204, 72, 18, true, false, true);

    // Lower horizontal corridors (ARCHIVE <-> HALL, HALL <-> GENERATOR)
    drawCorridorTilePatch(184, 294, 24, 20, true, false, true);
    drawCorridorTilePatch(372, 294, 24, 20, true, false, true);

    // 3. Draw 13 Dedicated Walled Private Bedroom Suites (Phòng Ngủ Riêng P.01 – P.13)
    for (const cabin of PRIVATE_BEDROOMS) {
      drawPrivateBedroomCabinBase(ctx, cabin);
    }

    // 4. Draw 6 Main Facility Rooms with Deep Drop Shadows & Ambient Occlusion
    for (const r of ROOM_LIST) {
      drawRoomBase(ctx, r);
    }

    // 5. Detailed Furniture per Room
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
    const bx = -12;
    const by = -12;
    const bw = LOGICAL_W + 24;
    const bh = LOGICAL_H + 24;

    // Deep outer chasm drop shadow & retaining walls
    fillPx(ctx, bx - 6, by - 6, bw + 12, 6, '#03050a');
    fillPx(ctx, bx - 6, by + bh, bw + 12, 8, '#03050a');
    fillPx(ctx, bx - 6, by, 6, bh, '#03050a');
    fillPx(ctx, bx + bw, by, 6, bh, '#03050a');

    fillPx(ctx, bx, by, bw, 2, '#182234');
    fillPx(ctx, bx, by + bh - 2, bw, 2, '#182234');
    fillPx(ctx, bx, by, 2, bh, '#182234');
    fillPx(ctx, bx + bw - 2, by, 2, bh, '#182234');

    // Architectural garden courtyard planter strips & stone lanterns between wings
    const planters = [
      [148, 168, 48, 28],
      [384, 168, 48, 28],
      [148, 326, 46, 28],
      [386, 326, 46, 28]
    ];
    for (const [px, py, pw, ph] of planters) {
      fillPx(ctx, px + 3, py + 4, pw, ph, 'rgba(0,0,0,0.52)');
      fillPx(ctx, px, py, pw, ph, '#172030');
      fillPx(ctx, px + 2, py + 2, pw - 4, ph - 4, '#0c1f1d');
      // Pixel moss & nocturnal shrubs
      for (let sx = px + 5; sx < px + pw - 7; sx += 9) {
        fillPx(ctx, sx, py + 6, 6, 5, '#064e3b');
        fillPx(ctx, sx + 1, py + 5, 4, 3, '#059669');
        fillPx(ctx, sx + 2, py + 15, 5, 5, '#065f46');
        fillPx(ctx, sx + 3, py + 14, 3, 2, '#34d399');
      }
    }
  }

  function drawPrivateBedroomCabinBase(ctx, c) {
    // 3D Exterior Drop Shadow around cabin
    fillPx(ctx, c.x + 3, c.y + c.h, c.w, 6, 'rgba(0, 0, 0, 0.56)');
    fillPx(ctx, c.x - 3, c.y + 4, 3, c.h, 'rgba(0, 0, 0, 0.44)');

    const fx = c.x + 3;
    const fy = c.y + 11;
    const fw = c.w - 6;
    const fh = c.h - 14;

    // Warm hardwood plank flooring
    for (let y = fy; y < fy + fh; y += 5) {
      const row = ((y - fy) / 5) | 0;
      const th = Math.min(5, fy + fh - y);
      fillPx(ctx, fx, y, fw, th, row % 2 === 0 ? '#2b211d' : '#241b18');
      fillPx(ctx, fx, y, fw, 1, '#1a1311');
    }

    // Cozy woven bedside rug
    fillPx(ctx, fx + 8, fy + 6, fw - 16, Math.max(8, fh - 12), '#1e293b');
    fillPx(ctx, fx + 9, fy + 7, fw - 18, Math.max(6, fh - 14), c.accent + '44');

    // North Partition Wall (11px 2.5D height)
    fillPx(ctx, c.x, c.y, c.w, 1, '#080b12');
    fillPx(ctx, c.x, c.y + 1, c.w, 3, '#334155');
    fillPx(ctx, c.x, c.y + 1, c.w, 1, '#475569');
    fillPx(ctx, c.x, c.y + 4, c.w, 6, '#1e293b');
    fillPx(ctx, c.x, c.y + 10, c.w, 1, c.accent);
    // Wall-floor AO shadow
    fillPx(ctx, fx, fy, fw, 3, 'rgba(0,0,0,0.42)');

    // Side & South Partition Walls (leaving doorway open)
    for (let y = c.y; y < c.y + c.h; y++) {
      const openWest = c.doorSide === 'west' && y >= c.doorPos[0] && y < c.doorPos[1];
      const openEast = c.doorSide === 'east' && y >= c.doorPos[0] && y < c.doorPos[1];
      if (!openWest) {
        fillPx(ctx, c.x, y, 3, 1, '#334155');
        fillPx(ctx, c.x, y, 1, 1, '#080b12');
      } else {
        fillPx(ctx, c.x, y, 3, 1, '#3f2e21'); // wooden threshold
      }
      if (!openEast) {
        fillPx(ctx, c.x + c.w - 3, y, 3, 1, '#334155');
        fillPx(ctx, c.x + c.w - 1, y, 1, 1, '#080b12');
      } else {
        fillPx(ctx, c.x + c.w - 3, y, 3, 1, '#3f2e21');
      }
    }
    for (let x = c.x; x < c.x + c.w; x++) {
      const openSouth = c.doorSide === 'south' && x >= c.doorPos[0] && x < c.doorPos[1];
      if (!openSouth) {
        fillPx(ctx, x, c.y + c.h - 3, 1, 2, '#334155');
        fillPx(ctx, x, c.y + c.h - 1, 1, 1, '#080b12');
      } else {
        fillPx(ctx, x, c.y + c.h - 3, 1, 3, '#3f2e21');
      }
    }

    // Permanent Single Bed + Pillow + Folded Quilt + Nightstand inside every Private Bedroom
    const bx = c.bedX - 7;
    const by = c.bedY - 12;
    fillPx(ctx, bx - 1, by + 3, 16, 16, 'rgba(0,0,0,0.42)');
    // Headboard
    fillPx(ctx, bx, by, 14, 3, '#5c3a21');
    fillPx(ctx, bx + 1, by, 12, 1, '#855433');
    // Mattress & Crisp Pillow
    fillPx(ctx, bx, by + 3, 14, 13, '#cbd5e1');
    fillPx(ctx, bx + 2, by + 4, 10, 3, '#f8fafc');
    // Colored Quilt
    const palIdx = (c.num - 1) % NIGHT_BLANKET_PALETTES.length;
    const [bCol, bHi] = NIGHT_BLANKET_PALETTES[palIdx];
    fillPx(ctx, bx + 1, by + 8, 12, 7, bCol);
    fillPx(ctx, bx + 1, by + 8, 12, 1, bHi);
    // Footboard
    fillPx(ctx, bx, by + 15, 14, 2, '#472b17');

    // Nightstand beside bed
    const nsX = c.winSide === 'east' ? bx - 6 : bx + 15;
    const nsY = by + 2;
    fillPx(ctx, nsX, nsY + 2, 5, 6, 'rgba(0,0,0,0.38)');
    fillPx(ctx, nsX, nsY, 5, 5, '#6b4226');
    fillPx(ctx, nsX + 1, nsY, 3, 1, '#9a623a');
  }

  function drawRoomBase(ctx, r) {
    const fx = r.x + 4;
    const fy = r.y + 19;
    const fw = r.w - 8;
    const fh = r.h - 23;

    // Deep 3D architectural exterior drop shadow (south + east overhang)
    fillPx(ctx, r.x + 5, r.y + r.h, r.w, 10, 'rgba(0, 0, 0, 0.58)');
    fillPx(ctx, r.x + r.w, r.y + 6, 6, r.h + 4, 'rgba(0, 0, 0, 0.44)');

    for (let x = r.x; x < r.x + r.w; x++) {
      if (!inRanges(x, r.doors.south)) {
        fillPx(ctx, x, r.y + r.h, 1, 5, '#131a29');
        fillPx(ctx, x, r.y + r.h + 5, 1, 4, '#050810');
      }
    }

    // Room-specific high-craft pixel floor materials
    if (r.id === 'MEDBAY') {
      for (let y = fy; y < fy + fh; y += 8) {
        for (let x = fx; x < fx + fw; x += 8) {
          const even = (((x / 8) | 0) + ((y / 8) | 0)) % 2 === 0;
          const tw = Math.min(8, fx + fw - x);
          const th = Math.min(8, fy + fh - y);
          fillPx(ctx, x, y, tw, th, even ? '#2d4149' : '#24353c');
          fillPx(ctx, x, y, tw, 1, '#1d2b31');
          fillPx(ctx, x, y, 1, th, '#1d2b31');
          if (even && tw >= 4 && th >= 4) fillPx(ctx, x + 2, y + 2, 1, 1, '#3b555f');
        }
      }
    } else if (r.id === 'CAFETERIA') {
      for (let y = fy; y < fy + fh; y += 7) {
        for (let x = fx; x < fx + fw; x += 7) {
          const even = (((x / 7) | 0) + ((y / 7) | 0)) % 2 === 0;
          const tw = Math.min(7, fx + fw - x);
          const th = Math.min(7, fy + fh - y);
          fillPx(ctx, x, y, tw, th, even ? '#392e3d' : '#28202c');
        }
      }
    } else if (r.id === 'STORAGE') {
      for (let y = fy; y < fy + fh; y += 6) {
        const rowIdx = ((y - fy) / 6) | 0;
        const th = Math.min(6, fy + fh - y);
        fillPx(ctx, fx, y, fw, th, rowIdx % 2 === 0 ? '#3b281c' : '#312116');
        fillPx(ctx, fx, y + th - 1, fw, 1, '#21150d');
        for (let x = fx + (rowIdx % 2) * 14; x < fx + fw - 4; x += 28) {
          fillPx(ctx, x, y, 1, th, '#21150d');
          fillPx(ctx, x + 2, y + 2, 1, 1, '#573b2a');
        }
      }
    } else if (r.id === 'HALL') {
      for (let y = fy; y < fy + fh; y += 8) {
        for (let x = fx; x < fx + fw; x += 8) {
          const even = (((x / 8) | 0) + ((y / 8) | 0)) % 2 === 0;
          const tw = Math.min(8, fx + fw - x);
          const th = Math.min(8, fy + fh - y);
          fillPx(ctx, x, y, tw, th, even ? '#212636' : '#1a1e2b');
          if (even) fillPx(ctx, x + 1, y + 1, 1, 1, '#2c3347');
        }
      }
      // Grand Royal Crimson & Gold Inlaid Carpet
      const cx = fx + 14;
      const cy = fy + 12;
      const cw = fw - 28;
      const ch = fh - 24;
      fillPx(ctx, cx - 1, cy + 1, cw + 2, ch + 1, 'rgba(0,0,0,0.34)');
      fillPx(ctx, cx, cy, cw, ch, '#3d0e1a');
      fillPx(ctx, cx + 2, cy + 2, cw - 4, ch - 4, '#d97706');
      fillPx(ctx, cx + 4, cy + 4, cw - 8, ch - 8, '#541223');
      for (let py = cy + 10; py < cy + ch - 10; py += 12) {
        for (let pxX = cx + 10; pxX < cx + cw - 10; pxX += 14) {
          fillPx(ctx, pxX, py, 2, 2, '#6b182e');
        }
      }
    } else if (r.id === 'ARCHIVE') {
      for (let y = fy; y < fy + fh; y += 5) {
        const rowIdx = ((y - fy) / 5) | 0;
        const th = Math.min(5, fy + fh - y);
        fillPx(ctx, fx, y, fw, th, rowIdx % 2 === 0 ? '#38221d' : '#2e1c18');
        fillPx(ctx, fx, y, fw, 1, '#211310');
        for (let x = fx + (rowIdx % 3) * 11; x < fx + fw - 3; x += 24) {
          fillPx(ctx, x, y, 1, th, '#211310');
        }
      }
      // Velvet library reading rug under skylight
      fillPx(ctx, fx + 24, fy + 44, fw - 44, 48, '#2e1065');
      fillPx(ctx, fx + 26, fy + 46, fw - 48, 44, '#4c1d95');
    } else if (r.id === 'GENERATOR') {
      for (let y = fy; y < fy + fh; y += 10) {
        for (let x = fx; x < fx + fw; x += 10) {
          const tw = Math.min(10, fx + fw - x);
          const th = Math.min(10, fy + fh - y);
          fillPx(ctx, x, y, tw, th, '#1f2735');
          fillPx(ctx, x, y, tw, 1, '#141923');
          fillPx(ctx, x, y, 1, th, '#141923');
          if (tw >= 8 && th >= 8) {
            fillPx(ctx, x + 2, y + 2, 1, 1, '#39465c');
            fillPx(ctx, x + tw - 3, y + th - 3, 1, 1, '#39465c');
          }
        }
      }
    }

    // Multi-band Interior Ambient Occlusion (AO) around room perimeter
    fillPx(ctx, fx, fy, fw, 4, 'rgba(0, 0, 0, 0.44)');
    fillPx(ctx, fx, fy + 4, fw, 3, 'rgba(0, 0, 0, 0.20)');
    fillPx(ctx, fx, fy, 3, fh, 'rgba(0, 0, 0, 0.34)');
    fillPx(ctx, fx + fw - 3, fy, 3, fh, 'rgba(0, 0, 0, 0.26)');
    fillPx(ctx, fx, fy + fh - 3, fw, 3, 'rgba(0, 0, 0, 0.28)');

    // 2.5D North Back Wall (Top Cap + Wainscoting + Pilasters + Trim)
    for (let x = r.x; x < r.x + r.w; x++) {
      if (inRanges(x, r.doors.north)) {
        const even = ((x / 4) | 0) % 2 === 0;
        fillPx(ctx, x, r.y, 1, 19, even ? '#273246' : '#1d2534');
        continue;
      }
      fillPx(ctx, x, r.y, 1, 1, '#080b13');
      fillPx(ctx, x, r.y + 1, 1, 4, r.wallTop);
      fillPx(ctx, x, r.y + 1, 1, 1, '#5b6b82');
      fillPx(ctx, x, r.y + 5, 1, 1, '#0f172a');
      fillPx(ctx, x, r.y + 6, 1, 9, r.wallFaceHi);
      if ((x - r.x) % 16 === 0) {
        fillPx(ctx, x, r.y + 6, 2, 12, r.wallTop);
      } else if (x % 12 === 0) {
        fillPx(ctx, x, r.y + 6, 1, 9, r.wallFace);
      }
      fillPx(ctx, x, r.y + 15, 1, 1, r.wallTrim);
      fillPx(ctx, x, r.y + 16, 1, 3, r.wallFace);
    }

    // West & East Side Walls
    for (let y = r.y; y < r.y + r.h; y++) {
      if (!inRanges(y, r.doors.west)) {
        fillPx(ctx, r.x, y, 1, 1, '#080b13');
        fillPx(ctx, r.x + 1, y, 3, 1, r.wallTop);
      } else {
        fillPx(ctx, r.x, y, 4, 1, '#2b3446');
      }
      if (!inRanges(y, r.doors.east)) {
        fillPx(ctx, r.x + r.w - 4, y, 3, 1, r.wallTop);
        fillPx(ctx, r.x + r.w - 1, y, 1, 1, '#080b13');
      } else {
        fillPx(ctx, r.x + r.w - 4, y, 4, 1, '#2b3446');
      }
    }

    // South Wall Cap
    for (let x = r.x; x < r.x + r.w; x++) {
      if (!inRanges(x, r.doors.south)) {
        fillPx(ctx, x, r.y + r.h - 4, 1, 3, r.wallTop);
        fillPx(ctx, x, r.y + r.h - 4, 1, 1, '#52627a');
        fillPx(ctx, x, r.y + r.h - 1, 1, 1, '#080b13');
      }
    }
  }

  // =========================================================================
  // DETAILED 2.5D PIXEL ART FURNITURE PER ROOM
  // =========================================================================
  function drawMedbayFurniture(ctx, r) {
    const cabX = r.x + 54;
    const cabY = r.y + 7;
    fillPx(ctx, cabX - 1, cabY + 1, 18, 11, 'rgba(0,0,0,0.45)');
    fillPx(ctx, cabX, cabY, 16, 11, '#e2e8f0');
    fillPx(ctx, cabX + 1, cabY + 1, 14, 9, '#f8fafc');
    fillPx(ctx, cabX + 7, cabY + 1, 1, 9, '#cbd5e1');
    fillPx(ctx, cabX + 3, cabY + 3, 3, 1, '#ef4444');
    fillPx(ctx, cabX + 4, cabY + 2, 1, 3, '#ef4444');
    fillPx(ctx, cabX + 10, cabY + 3, 4, 6, '#bae6fd');

    const bedXs = [r.x + 14, r.x + 44];
    for (const bx of bedXs) {
      const by = r.y + 22;
      fillPx(ctx, bx - 1, by + 5, 22, 26, 'rgba(0,0,0,0.42)');
      fillPx(ctx, bx, by, 20, 4, '#94a3b8');
      fillPx(ctx, bx + 1, by + 1, 18, 2, '#cbd5e1');
      fillPx(ctx, bx, by + 4, 20, 21, '#e2e8f0');
      fillPx(ctx, bx + 3, by + 5, 14, 5, '#ffffff');
      fillPx(ctx, bx + 1, by + 11, 18, 13, '#0d9488');
      fillPx(ctx, bx + 1, by + 11, 18, 2, '#5eead4');
      fillPx(ctx, bx, by + 24, 20, 3, '#64748b');
    }

    const mx = r.x + 96;
    const my = r.y + 21;
    fillPx(ctx, mx - 1, my + 8, 20, 15, 'rgba(0,0,0,0.44)');
    fillPx(ctx, mx, my, 18, 13, '#334155');
    fillPx(ctx, mx + 2, my + 2, 14, 8, '#05140d');
    fillPx(ctx, mx + 2, my + 13, 14, 8, '#475569');
  }

  function drawCafeteriaFurniture(ctx, r) {
    const kx = r.x + 14;
    const ky = r.y + 21;
    fillPx(ctx, kx, ky + 4, 62, 12, 'rgba(0,0,0,0.42)');
    fillPx(ctx, kx, ky, 62, 6, '#cbd5e1');
    fillPx(ctx, kx, ky, 62, 1, '#f8fafc');
    fillPx(ctx, kx, ky + 6, 62, 8, '#573b26');
    fillPx(ctx, kx + 14, ky - 3, 10, 6, '#475569');
    fillPx(ctx, kx + 16, ky - 2, 6, 2, '#ea580c');
    fillPx(ctx, kx + 38, ky + 1, 12, 4, '#d97706');

    const tableXs = [r.x + 16, r.x + 90];
    for (const tx of tableXs) {
      const ty = r.y + 52;
      fillPx(ctx, tx - 1, ty + 4, 52, 16, 'rgba(0,0,0,0.44)');
      fillPx(ctx, tx, ty, 50, 10, '#854d27');
      fillPx(ctx, tx + 1, ty + 1, 48, 8, '#9a5b30');
      fillPx(ctx, tx, ty, 50, 1, '#c27b48');
      fillPx(ctx, tx, ty + 10, 50, 4, '#5c3419');
      fillPx(ctx, tx + 10, ty + 3, 5, 3, '#e2e8f0');
      fillPx(ctx, tx + 26, ty + 4, 3, 3, '#38bdf8');
      fillPx(ctx, tx + 38, ty + 2, 5, 3, '#fde68a');
    }
  }

  function drawStorageFurniture(ctx, r) {
    fillPx(ctx, r.x + 45, r.y + 7, 36, 13, '#1e293b');
    fillPx(ctx, r.x + 46, r.y + 11, 34, 1, '#64748b');
    fillPx(ctx, r.x + 46, r.y + 16, 34, 1, '#64748b');
    fillPx(ctx, r.x + 49, r.y + 8, 7, 3, '#d97706');
    fillPx(ctx, r.x + 62, r.y + 12, 10, 4, '#b45309');

    function drawCrate(cx, cy, w, h) {
      fillPx(ctx, cx - 1, cy + 4, w + 3, h + 1, 'rgba(0,0,0,0.48)');
      fillPx(ctx, cx, cy, w, h - 5, '#b47842');
      fillPx(ctx, cx + 1, cy + 1, w - 2, h - 7, '#9a6232');
      fillPx(ctx, cx, cy + h - 5, w, 5, '#6e421f');
    }

    drawCrate(r.x + 10, r.y + 22, 18, 17);
    drawCrate(r.x + 29, r.y + 24, 15, 15);
    drawCrate(r.x + 92, r.y + 22, 20, 18);

    const barrelXs = [r.x + 78, r.x + 65];
    for (const bx of barrelXs) {
      const by = r.y + 22;
      fillPx(ctx, bx, by + 4, 12, 13, 'rgba(0,0,0,0.44)');
      fillPx(ctx, bx + 1, by, 10, 4, '#92572a');
      fillPx(ctx, bx, by + 3, 12, 11, '#7c4722');
      fillPx(ctx, bx, by + 5, 12, 2, '#334155');
      fillPx(ctx, bx, by + 10, 12, 2, '#334155');
    }
  }

  function drawHallFurniture(ctx, r) {
    // 4 Structural Marble Columns around the Atrium
    const cols = [
      [r.x + 18, r.y + 30], [r.x + r.w - 28, r.y + 30],
      [r.x + 18, r.y + r.h - 36], [r.x + r.w - 28, r.y + r.h - 36]
    ];
    for (const [px, py] of cols) {
      fillPx(ctx, px - 1, py + 12, 12, 8, 'rgba(0,0,0,0.46)');
      fillPx(ctx, px, py, 10, 16, '#475569');
      fillPx(ctx, px + 1, py + 1, 5, 14, '#94a3b8');
      fillPx(ctx, px - 1, py, 12, 3, '#cbd5e1');
      fillPx(ctx, px - 1, py + 14, 12, 3, '#334155');
    }

    const bannerXs = [r.x + 56, r.x + 108];
    for (const bx of bannerXs) {
      fillPx(ctx, bx, r.y + 7, 8, 10, '#7f1d1d');
      fillPx(ctx, bx, r.y + 7, 8, 1, '#fbbf24');
      fillPx(ctx, bx + 1, r.y + 8, 6, 8, '#991b1b');
      fillPx(ctx, bx + 3, r.y + 10, 2, 4, '#fbbf24');
    }

    const cx = r.x + Math.floor(r.w / 2);
    const cy = r.y + 98;

    const stoolOffsets = [
      [-26, -15], [0, -18], [26, -15],
      [-33, 2], [33, 2],
      [-24, 18], [0, 21], [24, 18]
    ];
    for (const [sx, sy] of stoolOffsets) {
      fillPx(ctx, cx + sx - 4, cy + sy - 2, 8, 7, 'rgba(0,0,0,0.42)');
      fillPx(ctx, cx + sx - 4, cy + sy - 4, 8, 5, '#78350f');
      fillPx(ctx, cx + sx - 3, cy + sy - 3, 6, 3, '#b45309');
    }

    fillPx(ctx, cx - 28, cy - 8, 56, 30, 'rgba(0,0,0,0.52)');
    fillPx(ctx, cx - 26, cy - 3, 52, 18, '#451a03');
    fillPx(ctx, cx - 18, cy - 15, 36, 30, '#7c3f18');
    fillPx(ctx, cx - 24, cy - 11, 48, 22, '#7c3f18');
    fillPx(ctx, cx - 16, cy - 13, 32, 26, '#9a5223');
    fillPx(ctx, cx - 22, cy - 9, 44, 18, '#9a5223');
    fillPx(ctx, cx - 16, cy - 13, 32, 1, '#c2713b');

    // Brass candelabra & dossier papers
    fillPx(ctx, cx - 15, cy - 5, 6, 5, '#e2e8f0');
    fillPx(ctx, cx + 11, cy + 2, 6, 4, '#fef3c7');
    fillPx(ctx, cx - 2, cy - 2, 5, 4, '#f59e0b');
    fillPx(ctx, cx - 3, cy - 5, 1, 3, '#fef3c7');
    fillPx(ctx, cx, cy - 6, 1, 4, '#fef3c7');
    fillPx(ctx, cx + 3, cy - 5, 1, 3, '#fef3c7');
  }

  function drawArchiveFurniture(ctx, r) {
    function drawBookshelf(sx, sy, w) {
      fillPx(ctx, sx, sy + 4, w, 17, 'rgba(0,0,0,0.46)');
      fillPx(ctx, sx, sy, w, 3, '#78350f');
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

    drawBookshelf(r.x + 10, r.y + 5, 36);
    drawBookshelf(r.x + 78, r.y + 5, 38);

    const dx = r.x + 12;
    const dy = r.y + 44;
    fillPx(ctx, dx - 1, dy + 4, 38, 17, 'rgba(0,0,0,0.46)');
    fillPx(ctx, dx, dy, 36, 11, '#6b3719');
    fillPx(ctx, dx + 1, dy + 1, 34, 9, '#854621');
    fillPx(ctx, dx, dy + 11, 36, 6, '#4a240f');
    fillPx(ctx, dx + 13, dy + 2, 11, 6, '#f8fafc');
    fillPx(ctx, dx + 3, dy + 1, 6, 3, '#10b981');
  }

  function drawGeneratorFurniture(ctx, r) {
    const gx = r.x + 56;
    const gy = r.y + 28;
    const gw = 54;
    const gh = 38;
    for (let x = gx; x < gx + gw; x += 4) {
      fillPx(ctx, x, gy, 2, 2, '#eab308');
      fillPx(ctx, x + 2, gy, 2, 2, '#111827');
      fillPx(ctx, x, gy + gh - 2, 2, 2, '#eab308');
      fillPx(ctx, x + 2, gy + gh - 2, 2, 2, '#111827');
    }
    fillPx(ctx, gx + 4, gy + 8, 46, 27, 'rgba(0,0,0,0.54)');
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
  // v6.5 EXTERIOR WINDOWS, OVERHEAD SKYLIGHTS & DYNAMIC DIRECTIONAL SHADOWS
  // =========================================================================
  function drawWindowsAndSkylightBeams(ctx, phase, timeSlot, nowMs) {
    const sun = getSunShadowVector(phase, timeSlot);

    // 1. Exterior Wall Windows + Projected Floor Light Trapezoids & Mullion Shadows
    for (const w of EXTERIOR_WINDOWS) {
      // Glowing glass panes inside wall frame
      fillPx(ctx, w.x - 1, w.y - 1, w.w + 2, w.h + 2, '#0f172a');
      fillPx(ctx, w.x, w.y, w.w, w.h, sun.sky);
      fillPx(ctx, w.x + 1, w.y + 1, w.w - 2, Math.max(2, Math.floor(w.h * 0.45)), sun.skyHi);
      // Iron window mullions (crossbars)
      fillPx(ctx, w.x + Math.floor(w.w * 0.33), w.y, 1, w.h, '#1e293b');
      fillPx(ctx, w.x + Math.floor(w.w * 0.66), w.y, 1, w.h, '#1e293b');
      fillPx(ctx, w.x, w.y + Math.floor(w.h * 0.5), w.w, 1, '#1e293b');

      if (!lowGraphics) {
        // Angled light beam projected onto the floor below north wall
        ctx.save();
        ctx.fillStyle = sun.ray;
        ctx.beginPath();
        const by0 = w.y + w.h + 8;
        const by1 = by0 + 26;
        ctx.moveTo(w.x, by0);
        ctx.lineTo(w.x + w.w, by0);
        ctx.lineTo(w.x + w.w + sun.beamX * 1.4, by1);
        ctx.lineTo(w.x + sun.beamX * 1.4, by1);
        ctx.closePath();
        ctx.fill();

        // Mullion shadow bars inside projected window light
        ctx.strokeStyle = 'rgba(8, 12, 22, 0.16)';
        ctx.lineWidth = 1;
        for (const frac of [0.33, 0.66]) {
          ctx.beginPath();
          ctx.moveTo(w.x + w.w * frac, by0);
          ctx.lineTo(w.x + w.w * frac + sun.beamX * 1.4, by1);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 2. Private Bedroom Exterior Frosted Windows + Warm Nighttime Bedside Lamps
    for (const c of PRIVATE_BEDROOMS) {
      if (c.winSide === 'west') {
        fillPx(ctx, c.x, c.y + 13, 3, 14, '#0f172a');
        fillPx(ctx, c.x + 1, c.y + 14, 2, 12, sun.skyHi);
        fillPx(ctx, c.x + 1, c.y + 20, 2, 1, '#1e293b');
        if (!lowGraphics) fillPx(ctx, c.x + 4, c.y + 15, 10, 11, sun.ray);
      } else if (c.winSide === 'east') {
        fillPx(ctx, c.x + c.w - 3, c.y + 13, 3, 14, '#0f172a');
        fillPx(ctx, c.x + c.w - 3, c.y + 14, 2, 12, sun.skyHi);
        fillPx(ctx, c.x + c.w - 3, c.y + 20, 2, 1, '#1e293b');
        if (!lowGraphics) fillPx(ctx, c.x + c.w - 14, c.y + 15, 10, 11, sun.ray);
      } else if (c.winSide === 'north') {
        fillPx(ctx, c.x + 15, c.y + 2, 20, 7, '#0f172a');
        fillPx(ctx, c.x + 16, c.y + 3, 18, 5, sun.skyHi);
        fillPx(ctx, c.x + 25, c.y + 2, 1, 7, '#1e293b');
        if (!lowGraphics) fillPx(ctx, c.x + 16, c.y + 12, 18, 10, sun.ray);
      }
    }

    // 3. Overhead Skylight Floor Projections (Sunbeams / Moonbeams + Iron-Grille Floor Shadows + Dust Motes)
    if (!lowGraphics) {
      for (const sk of SKYLIGHTS) {
        const bx = sk.cx + sun.beamX;
        const by = sk.cy + Math.round(sun.beamY * 0.45);
        const grad = ctx.createRadialGradient(bx, by, 2, bx, by, Math.max(sk.rx, sk.ry) * 1.25);
        grad.addColorStop(0, phase === 'NIGHT' ? 'rgba(147, 197, 253, 0.16)' : 'rgba(254, 243, 199, 0.20)');
        grad.addColorStop(0.68, phase === 'NIGHT' ? 'rgba(96, 165, 250, 0.06)' : 'rgba(251, 191, 36, 0.07)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(bx - sk.rx - 14, by - sk.ry - 14, (sk.rx + 14) * 2, (sk.ry + 14) * 2);

        // Crisp skylight iron-mullion grid shadow projected onto floor tiles
        ctx.fillStyle = 'rgba(7, 10, 18, 0.15)';
        ctx.fillRect(Math.round(bx - sk.rx * 0.75), Math.round(by), Math.round(sk.rx * 1.5), 1);
        ctx.fillRect(Math.round(bx), Math.round(by - sk.ry * 0.75), 1, Math.round(sk.ry * 1.5));

        // Floating dust / moon-pollen motes drifting inside skylight shaft
        for (let i = 0; i < 6; i++) {
          const drift = (nowMs * 0.012 + i * 17 + sk.cx) % (sk.ry * 1.5);
          const mx = Math.round(bx - sk.rx * 0.55 + ((i * 19 + Math.sin(nowMs * 0.002 + i) * 6) % (sk.rx * 1.1)));
          const my = Math.round(by + sk.ry * 0.7 - drift);
          fillPx(ctx, mx, my, 1, 1, phase === 'NIGHT' ? 'rgba(191, 219, 254, 0.65)' : 'rgba(254, 249, 195, 0.65)');
        }
      }
    }
  }

  // Drawn ABOVE characters so actors walk underneath the glass roof skylight rafters!
  function drawOverheadSkylightFrames(ctx, phase, nowMs) {
    for (const sk of SKYLIGHTS) {
      const x0 = Math.round(sk.cx - sk.rx);
      const y0 = Math.round(sk.cy - sk.ry);
      const w = Math.round(sk.rx * 2);
      const h = Math.round(sk.ry * 2);

      ctx.save();
      // Outer iron skylight roof frame
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (sk.shape === 'octagon') {
        const cutX = Math.round(sk.rx * 0.38);
        const cutY = Math.round(sk.ry * 0.38);
        ctx.moveTo(x0 + cutX, y0);
        ctx.lineTo(x0 + w - cutX, y0);
        ctx.lineTo(x0 + w, y0 + cutY);
        ctx.lineTo(x0 + w, y0 + h - cutY);
        ctx.lineTo(x0 + w - cutX, y0 + h);
        ctx.lineTo(x0 + cutX, y0 + h);
        ctx.lineTo(x0, y0 + h - cutY);
        ctx.lineTo(x0, y0 + cutY);
        ctx.closePath();
      } else {
        ctx.rect(x0, y0, w, h);
      }
      ctx.stroke();

      // Overhead skylight cross-rafters
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0 + 2, sk.cy);
      ctx.lineTo(x0 + w - 2, sk.cy);
      ctx.moveTo(sk.cx, y0 + 2);
      ctx.lineTo(sk.cx, y0 + h - 2);
      ctx.stroke();

      // Subtle animated glass specular shimmer streak
      if (!lowGraphics) {
        const shimmer = 0.08 + 0.04 * Math.sin(nowMs * 0.0018 + sk.cx);
        ctx.strokeStyle = phase === 'NIGHT'
          ? `rgba(186, 230, 253, ${shimmer.toFixed(3)})`
          : `rgba(255, 251, 235, ${(shimmer * 1.25).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(sk.cx - sk.rx * 0.45, sk.cy - sk.ry * 0.45);
        ctx.lineTo(sk.cx - sk.rx * 0.12, sk.cy - sk.ry * 0.12);
        ctx.moveTo(sk.cx + sk.rx * 0.15, sk.cy + sk.ry * 0.15);
        ctx.lineTo(sk.cx + sk.rx * 0.42, sk.cy + sk.ry * 0.42);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawPrivateBedroomNightLamps(ctx, sortedActors, opts, phase, nowMs) {
    // Highlight occupied private bedroom lamps & door indicators
    for (const c of PRIVATE_BEDROOMS) {
      const resident = sortedActors.find((a) => Math.hypot(a.x - c.bedX, a.y - c.bedY) < 18);
      const isTyping = resident && opts.typingSet.has(resident.id);
      const lampX = c.winSide === 'east' ? c.bedX - 11 : c.bedX + 9;
      const lampY = c.bedY - 10;

      if (phase === 'NIGHT' && resident) {
        const pulse = Math.floor(nowMs / 460 + c.num) % 2 === 0;
        if (isTyping) {
          fillPx(ctx, lampX, lampY, 2, 2, pulse ? '#38bdf8' : '#bae6fd');
        } else {
          fillPx(ctx, lampX, lampY, 2, 2, pulse ? '#fde047' : '#f59e0b');
        }
      } else {
        fillPx(ctx, lampX, lampY, 2, 2, '#475569');
      }
    }
  }

  // =========================================================================
  // 2.5D PIXEL CHIBI CHARACTER SPRITE RENDERER (With Directional Cast Shadow)
  // =========================================================================
  function drawChibiCharacter(ctx, actor, nowMs, opts, phase, timeSlot) {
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

    // 1. Dynamic Sun/Moon Angled Projected Silhouette Shadow + Contact AO Oval
    if (!lowGraphics && !isSleeping) {
      const sun = getSunShadowVector(phase, timeSlot);
      fillPx(ctx, x - 4 + sun.dx, y - 3 + Math.round(sun.dy * 0.5), 8, 4, 'rgba(3, 6, 15, 0.28)');
      fillPx(ctx, x - 3 + Math.round(sun.dx * 1.4), y - 6 + sun.dy, 6, 4, 'rgba(3, 6, 15, 0.18)');
    }
    fillPx(ctx, x - 5, y - 1, 10, 3, 'rgba(0, 0, 0, 0.50)');

    if (isHovered || isTyping || isFollowed) {
      const ringCol = isTyping ? '#38bdf8' : isHovered ? '#fde047' : '#34d399';
      fillPx(ctx, x - 6, y - 1, 12, 1, ringCol);
      fillPx(ctx, x - 6, y + 2, 12, 1, ringCol);
      fillPx(ctx, x - 7, y, 1, 2, ringCol);
      fillPx(ctx, x + 6, y, 1, 2, ringCol);
    }

    // 2. Mental State Pixel Aura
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

    // 4. Legs & Shoes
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

    // 5. Torso & Arms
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

    if (isSleeping) {
      const palIdx = Math.abs(Math.floor(Number(actor.seat) || 1) - 1) % NIGHT_BLANKET_PALETTES.length;
      const [blanketCol, blanketHi] = NIGHT_BLANKET_PALETTES[palIdx];
      fillPx(ctx, x - 5, y - 5, 10, 5, blanketCol);
      fillPx(ctx, x - 5, y - 5, 10, 1, blanketHi);
    }

    // 6. Head, Face & Expressions
    fillPx(ctx, x - 5, hy, 10, 8, '#090c12');
    fillPx(ctx, x - 4, hy + 1, 8, 7, pal.skin);
    fillPx(ctx, x + 2, hy + 2, 2, 6, pal.skinShadow);

    const eyeShift = actor.facingLeft ? -1 : 0;
    const leftEyeX = x - 2 + eyeShift;
    const rightEyeX = x + 1 + eyeShift;
    const eyeY = hy + 4;

    const blinking = (nowMs + actor.seed % 4200) % 4200 < 145;
    if (blinking || isSleeping || (phase === 'NIGHT' && !isTyping && !isMoving)) {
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

    // 7. Front Hair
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

    if (isSleeping || (phase === 'NIGHT' && !isTyping && !isMoving)) {
      const zStep = Math.floor((nowMs / 480 + actor.seed * 2) % 3);
      const zx = x + 6 + zStep;
      const zy = hy - 2 - zStep * 2;
      fillPx(ctx, zx, zy, 3, 1, 'rgba(186, 230, 253, 0.85)');
      fillPx(ctx, zx + 1, zy + 1, 1, 1, 'rgba(148, 163, 184, 0.85)');
      fillPx(ctx, zx, zy + 2, 3, 1, 'rgba(186, 230, 253, 0.85)');
    } else if (isNightAwake) {
      const glint = Math.floor(nowMs / 240 + actor.seed) % 2 === 0;
      fillPx(ctx, x + 6, hy - 2, 2, 2, glint ? '#38bdf8' : '#e0f2fe');
    }
  }

  // =========================================================================
  // CRIME SCENE CHALK OUTLINE & ANIMATED FURNITURE FX
  // =========================================================================
  function drawCrimeSceneMarker(ctx, room, nowMs) {
    const cx = room.id === 'HALL' ? room.x + 42 : room.x + Math.floor(room.w / 2);
    const cy = room.id === 'HALL' ? room.y + 142 : room.y + Math.floor(room.h * 0.66);

    fillPx(ctx, cx - 9, cy - 3, 14, 7, 'rgba(127, 29, 29, 0.72)');
    fillPx(ctx, cx - 6, cy - 5, 9, 10, 'rgba(153, 27, 27, 0.78)');

    const chalk = 'rgba(248, 250, 252, 0.88)';
    fillPx(ctx, cx - 8, cy - 3, 4, 4, chalk);
    fillPx(ctx, cx - 7, cy - 2, 2, 2, '#5c1118');
    fillPx(ctx, cx - 4, cy - 2, 7, 1, chalk);
    fillPx(ctx, cx - 4, cy + 1, 7, 1, chalk);

    const bob = Math.sin(nowMs / 240) > 0 ? -1 : 0;
    const sx = cx - 4;
    const sy = cy - 16 + bob;
    fillPx(ctx, sx, sy + 1, 9, 7, '#090b10');
    fillPx(ctx, sx + 1, sy, 7, 6, '#f8fafc');
    fillPx(ctx, sx + 2, sy + 6, 5, 2, '#e2e8f0');
    fillPx(ctx, sx + 2, sy + 2, 2, 2, '#090b10');
    fillPx(ctx, sx + 5, sy + 2, 2, 2, '#090b10');
  }

  function drawAnimatedFurnitureFX(ctx, nowMs, phase) {
    const med = ROOMS.MEDBAY;
    const sx = med.x + 98;
    const sy = med.y + 23;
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

    const caf = ROOMS.CAFETERIA;
    const step = Math.floor(nowMs / 280) % 4;
    fillPx(ctx, caf.x + 31, caf.y + 14 - step, 1, 2, 'rgba(241, 245, 249, 0.55)');
    fillPx(ctx, caf.x + 34, caf.y + 15 - ((step + 2) % 4), 1, 2, 'rgba(241, 245, 249, 0.45)');

    const sto = ROOMS.STORAGE;
    const flick = Math.sin(nowMs / 190) > -0.85;
    fillPx(ctx, sto.x + 61, sto.y + 19, 3, 3, flick ? '#fde047' : '#ca8a04');
    fillPx(ctx, sto.x + 62, sto.y + 20, 1, 1, '#ffffff');

    if (phase !== 'NIGHT') {
      const hal = ROOMS.HALL;
      const hcx = hal.x + Math.floor(hal.w / 2);
      const hcy = hal.y + 98;
      const cFlick = Math.floor(nowMs / 160) % 2;
      fillPx(ctx, hcx - 3, hcy - 6 + cFlick, 1, 1, '#fde047');
      fillPx(ctx, hcx, hcy - 7 + (1 - cFlick), 1, 1, '#fb923c');
      fillPx(ctx, hcx + 3, hcy - 6 + cFlick, 1, 1, '#fde047');
    }

    const gen = ROOMS.GENERATOR;
    const gx = gen.x + 56;
    const gy = gen.y + 28;
    const sparkPhase = Math.floor(nowMs / 95) % 6;
    fillPx(ctx, gx + 25, gy + 8, 4, 9, sparkPhase % 2 === 0 ? '#bae6fd' : '#38bdf8');
  }

  function drawTimeOfDayLighting(ctx, phase, timeSlot, nowMs) {
    let ambient = null;
    let lampGlowAlpha = 0.08;

    if (phase === 'NIGHT') {
      ambient = 'rgba(4, 9, 24, 0.48)';
      lampGlowAlpha = 0.34;
    } else if (phase === 'PRE_GAME') {
      ambient = 'rgba(10, 16, 30, 0.22)';
      lampGlowAlpha = 0.2;
    } else if (phase === 'DAY') {
      if (timeSlot === 'MORNING') {
        ambient = 'rgba(251, 146, 60, 0.06)';
        lampGlowAlpha = 0.08;
      } else if (timeSlot === 'NOON') {
        ambient = null;
        lampGlowAlpha = 0.05;
      } else if (timeSlot === 'AFTERNOON') {
        ambient = 'rgba(245, 158, 11, 0.11)';
        lampGlowAlpha = 0.14;
      } else if (timeSlot === 'EVENING') {
        ambient = 'rgba(22, 10, 36, 0.28)';
        lampGlowAlpha = 0.28;
      }
    }

    if (ambient) {
      fillPx(ctx, -WORLD_PAD, -WORLD_PAD, BUFFER_W, BUFFER_H, ambient);
    }

    const hal = ROOMS.HALL;
    if (phase === 'NIGHT') {
      fillPx(ctx, hal.x + 4, hal.y + 19, hal.w - 8, hal.h - 23, 'rgba(2, 5, 15, 0.32)');
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    if (phase !== 'NIGHT') {
      const hcx = hal.x + Math.floor(hal.w / 2);
      const hcy = hal.y + 98;
      fillPx(ctx, hcx - 40, hcy - 24, 80, 48, `rgba(251, 191, 36, ${(lampGlowAlpha * 0.40).toFixed(3)})`);
    }

    const sto = ROOMS.STORAGE;
    fillPx(ctx, sto.x + 42, sto.y + 18, 40, 38, `rgba(251, 191, 36, ${(lampGlowAlpha * 0.42).toFixed(3)})`);

    const arc = ROOMS.ARCHIVE;
    fillPx(ctx, arc.x + 10, arc.y + 40, 28, 22, `rgba(52, 211, 153, ${(lampGlowAlpha * 0.40).toFixed(3)})`);

    const med = ROOMS.MEDBAY;
    fillPx(ctx, med.x + 94, med.y + 18, 22, 16, `rgba(74, 222, 128, ${(lampGlowAlpha * 0.42).toFixed(3)})`);

    const gen = ROOMS.GENERATOR;
    const pulse = 0.85 + 0.15 * Math.sin(nowMs / 180);
    const genAlpha = Math.min(0.35, (lampGlowAlpha + 0.08) * pulse);
    fillPx(ctx, gen.x + 68, gen.y + 28, 30, 26, `rgba(56, 189, 248, ${(genAlpha * 0.55).toFixed(3)})`);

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
  // v6.5 WEBGL GLSL REAL-TIME 2.5D NORMAL LIGHTING & BLOOM SHADER PIPELINE
  // =========================================================================
  const MAP_VERT_SHADER = `
    attribute vec2 a_pos;
    varying vec2 v_screenUv;
    void main() {
      v_screenUv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const MAP_FRAG_SHADER = `
    precision highp float;
    varying vec2 v_screenUv;

    uniform sampler2D u_worldTex;
    uniform vec2 u_screenSize;
    uniform vec2 u_bufferSize;
    uniform vec2 u_worldPad;
    uniform vec2 u_camCenter;
    uniform vec2 u_viewCenter;
    uniform float u_effScale;
    uniform float u_time;
    uniform vec3 u_ambientTint;
    uniform float u_lightCount;
    uniform vec4 u_lightsPosRad[16];
    uniform vec4 u_lightsColInt[16];

    float luma(vec3 c) {
      return dot(c, vec3(0.299, 0.587, 0.114));
    }

    void main() {
      vec2 screenPx = v_screenUv * u_screenSize;
      vec2 worldPos = (screenPx - u_viewCenter) / max(u_effScale, 0.001) + u_camCenter;
      vec2 bufUv = (worldPos + u_worldPad) / u_bufferSize;

      if (bufUv.x < 0.0 || bufUv.x > 1.0 || bufUv.y < 0.0 || bufUv.y > 1.0) {
        gl_FragColor = vec4(0.02, 0.028, 0.055, 1.0);
        return;
      }

      vec4 baseSample = texture2D(u_worldTex, bufUv);
      vec3 baseCol = baseSample.rgb;

      // Approximate 2.5D pixel-art surface normal from luminance derivatives for authentic rim/relief lighting
      vec2 texel = 1.0 / u_bufferSize;
      float lx1 = luma(texture2D(u_worldTex, bufUv + vec2(texel.x, 0.0)).rgb);
      float lx0 = luma(texture2D(u_worldTex, bufUv - vec2(texel.x, 0.0)).rgb);
      float ly1 = luma(texture2D(u_worldTex, bufUv + vec2(0.0, texel.y)).rgb);
      float ly0 = luma(texture2D(u_worldTex, bufUv - vec2(0.0, texel.y)).rgb);
      vec3 normal = normalize(vec3((lx0 - lx1) * 2.4, (ly0 - ly1) * 2.4, 1.0));

      // Soft 4-tap HDR Emissive Bloom around bright pixels (skylights, windows, candles, reactor, lamps)
      vec3 bloom = vec3(0.0);
      vec2 bStep = texel * 2.2;
      vec3 s1 = texture2D(u_worldTex, bufUv + vec2(bStep.x, bStep.y)).rgb;
      vec3 s2 = texture2D(u_worldTex, bufUv + vec2(-bStep.x, bStep.y)).rgb;
      vec3 s3 = texture2D(u_worldTex, bufUv + vec2(bStep.x, -bStep.y)).rgb;
      vec3 s4 = texture2D(u_worldTex, bufUv + vec2(-bStep.x, -bStep.y)).rgb;
      bloom += max(s1 - 0.58, 0.0) + max(s2 - 0.58, 0.0) + max(s3 - 0.58, 0.0) + max(s4 - 0.58, 0.0);
      bloom *= 0.24;

      // Accumulate dynamic point lights & skylight shafts in world space
      vec3 dynLight = vec3(0.0);
      for (int i = 0; i < 16; i++) {
        if (float(i) >= u_lightCount) break;
        vec4 pr = u_lightsPosRad[i];
        vec4 ci = u_lightsColInt[i];
        vec2 delta = pr.xy - worldPos;
        float dist = length(delta);
        if (dist < pr.z) {
          float att = 1.0 - (dist / max(pr.z, 1.0));
          att = att * att * (3.0 - 2.0 * att);
          vec3 lDir = normalize(vec3(delta, pr.w));
          float ndotl = clamp(dot(normal, lDir), 0.35, 1.35);
          dynLight += ci.rgb * (ci.a * att * ndotl);
        }
      }

      // Combine ambient color grading, normal-lit dynamic lights, and emissive bloom
      vec3 lit = baseCol * (u_ambientTint + dynLight * 0.95) + dynLight * 0.14 + bloom;

      // Subtle atmospheric screen-edge vignette
      vec2 vUv = v_screenUv - 0.5;
      float vig = smoothstep(0.95, 0.22, length(vUv * vec2(0.95, 1.05)));
      lit *= mix(0.76, 1.03, vig);

      // Clean filmic highlight roll-off
      lit = clamp(lit / (1.0 + max(lit - 0.92, 0.0) * 0.45), 0.0, 1.0);
      gl_FragColor = vec4(lit, 1.0);
    }
  `;

  let shaderState = {
    failed: false,
    canvas: null,
    gl: null,
    program: null,
    quadBuf: null,
    worldTex: null,
    uniforms: null,
    posRadArr: new Float32Array(16 * 4),
    colIntArr: new Float32Array(16 * 4)
  };

  function ensureMapShader(backingW, backingH) {
    if (shaderState.failed || typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return null;
    }
    if (!shaderState.gl) {
      const glCanvas = document.createElement('canvas');
      glCanvas.width = backingW;
      glCanvas.height = backingH;
      let gl = null;
      try {
        gl = glCanvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false }) ||
             glCanvas.getContext('experimental-webgl', { alpha: false, antialias: false });
      } catch (_) {
        gl = null;
      }
      if (!gl) {
        shaderState.failed = true;
        return null;
      }

      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          gl.deleteShader(sh);
          return null;
        }
        return sh;
      };

      const vs = compile(gl.VERTEX_SHADER, MAP_VERT_SHADER);
      const fs = compile(gl.FRAGMENT_SHADER, MAP_FRAG_SHADER);
      if (!vs || !fs) {
        shaderState.failed = true;
        return null;
      }

      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        shaderState.failed = true;
        return null;
      }

      const quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      gl.useProgram(prog);
      const aPos = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      shaderState.canvas = glCanvas;
      shaderState.gl = gl;
      shaderState.program = prog;
      shaderState.quadBuf = quadBuf;
      shaderState.worldTex = tex;
      shaderState.uniforms = {
        worldTex: gl.getUniformLocation(prog, 'u_worldTex'),
        screenSize: gl.getUniformLocation(prog, 'u_screenSize'),
        bufferSize: gl.getUniformLocation(prog, 'u_bufferSize'),
        worldPad: gl.getUniformLocation(prog, 'u_worldPad'),
        camCenter: gl.getUniformLocation(prog, 'u_camCenter'),
        viewCenter: gl.getUniformLocation(prog, 'u_viewCenter'),
        effScale: gl.getUniformLocation(prog, 'u_effScale'),
        time: gl.getUniformLocation(prog, 'u_time'),
        ambientTint: gl.getUniformLocation(prog, 'u_ambientTint'),
        lightCount: gl.getUniformLocation(prog, 'u_lightCount'),
        lightsPosRad: gl.getUniformLocation(prog, 'u_lightsPosRad[0]'),
        lightsColInt: gl.getUniformLocation(prog, 'u_lightsColInt[0]')
      };
    }

    if (shaderState.canvas.width !== backingW || shaderState.canvas.height !== backingH) {
      shaderState.canvas.width = backingW;
      shaderState.canvas.height = backingH;
    }
    return shaderState;
  }

  function buildShaderLights(phase, timeSlot, nowMs, sortedActors, crimeRoomId) {
    const posRad = shaderState.posRadArr;
    const colInt = shaderState.colIntArr;
    let count = 0;

    function pushLight(x, y, radius, zHeight, r, g, b, intensity) {
      if (count >= 16) return;
      const o = count * 4;
      posRad[o] = x;
      posRad[o + 1] = y;
      posRad[o + 2] = radius;
      posRad[o + 3] = zHeight;
      colInt[o] = r;
      colInt[o + 1] = g;
      colInt[o + 2] = b;
      colInt[o + 3] = intensity;
      count++;
    }

    const sun = getSunShadowVector(phase, timeSlot);
    const isNight = phase === 'NIGHT';
    const isEvening = phase === 'DAY' && timeSlot === 'EVENING';
    const flick = 0.92 + 0.08 * Math.sin(nowMs * 0.011);

    // 1. Overhead Skylights (Daylight warm gold/azure OR Night silver-blue moonbeams)
    if (isNight) {
      pushLight(290 + sun.beamX, 278, 95, 28, 0.45, 0.68, 1.0, 0.42);
      pushLight(290 + sun.beamX, 110, 68, 24, 0.42, 0.65, 0.98, 0.34);
      pushLight(126 + sun.beamX, 302, 58, 22, 0.48, 0.62, 0.98, 0.32);
    } else if (isEvening) {
      pushLight(290, 280, 108, 24, 1.0, 0.68, 0.28, 0.56 * flick);
      pushLight(290, 110, 72, 22, 0.85, 0.46, 0.72, 0.30);
    } else {
      const morning = timeSlot === 'MORNING';
      const afternoon = timeSlot === 'AFTERNOON';
      const sr = morning || afternoon ? 1.0 : 0.96;
      const sg = morning ? 0.84 : afternoon ? 0.74 : 0.95;
      const sb = morning ? 0.62 : afternoon ? 0.48 : 0.86;
      pushLight(290 + sun.beamX, 278 + sun.beamY * 0.3, 112, 32, sr, sg, sb, 0.46);
      pushLight(290 + sun.beamX, 110 + sun.beamY * 0.3, 82, 28, sr, sg, sb, 0.38);
      pushLight(126 + sun.beamX, 302 + sun.beamY * 0.3, 68, 26, sr, sg, sb, 0.34);
      pushLight(125, 193, 44, 20, sr, sg, sb, 0.28);
      pushLight(455, 193, 44, 20, sr, sg, sb, 0.28);
    }

    // 2. Permanent Architectural Fixtures (Generator Plasma, Medbay ECG, Storage Tungsten, Archive Lamp)
    const genPulse = 0.85 + 0.15 * Math.sin(nowMs * 0.008);
    pushLight(ROOMS.GENERATOR.x + 82, ROOMS.GENERATOR.y + 42, 74, 16, 0.22, 0.78, 1.0, (isNight ? 0.68 : 0.44) * genPulse);
    pushLight(ROOMS.STORAGE.x + 62, ROOMS.STORAGE.y + 30, 64, 16, 1.0, 0.76, 0.32, (isNight ? 0.54 : 0.32) * flick);
    pushLight(ROOMS.MEDBAY.x + 104, ROOMS.MEDBAY.y + 28, 54, 14, 0.25, 0.92, 0.58, isNight ? 0.48 : 0.28);
    pushLight(ROOMS.ARCHIVE.x + 24, ROOMS.ARCHIVE.y + 48, 52, 14, 0.30, 0.90, 0.64, isNight ? 0.46 : 0.26);

    if (!isNight) {
      pushLight(ROOMS.HALL.x + 86, ROOMS.HALL.y + 98, 86, 18, 1.0, 0.74, 0.30, 0.44 * flick);
    }

    // 3. Crime Scene Dramatic Crimson Beacon
    if (crimeRoomId && ROOMS[crimeRoomId]) {
      const cr = ROOMS[crimeRoomId];
      const cPulse = 0.65 + 0.35 * Math.sin(nowMs * 0.009);
      pushLight(cr.x + cr.w * 0.5, cr.y + cr.h * 0.6, 78, 16, 1.0, 0.18, 0.24, 0.58 * cPulse);
    }

    // 4. Night Occupied Private Bedroom Warm Lamps & Active Speaker / Schemer Rim-Light
    if (isNight) {
      for (const actor of sortedActors) {
        if (count >= 16) break;
        const isTyping = currentOpts.typingSet.has(actor.id);
        if (isTyping) {
          pushLight(actor.x, actor.y - 8, 56, 14, 0.28, 0.82, 1.0, 0.66);
        } else if (actor.roomId !== 'HALL') {
          pushLight(actor.x, actor.y - 6, 38, 12, 1.0, 0.76, 0.36, 0.38);
        }
      }
    } else {
      for (const actor of sortedActors) {
        if (count >= 16) break;
        if (currentOpts.typingSet.has(actor.id)) {
          pushLight(actor.x, actor.y - 8, 58, 16, 1.0, 0.84, 0.44, 0.46);
        }
      }
    }

    let ambient = [0.96, 0.97, 1.0];
    if (isNight) ambient = [0.64, 0.72, 0.94];
    else if (phase === 'PRE_GAME') ambient = [0.80, 0.85, 0.95];
    else if (timeSlot === 'MORNING') ambient = [1.02, 0.95, 0.88];
    else if (timeSlot === 'NOON') ambient = [1.02, 1.01, 0.98];
    else if (timeSlot === 'AFTERNOON') ambient = [1.04, 0.91, 0.80];
    else if (timeSlot === 'EVENING') ambient = [0.82, 0.76, 0.92];

    return { count, ambient };
  }

  function renderWorldWithWebGLShader(phase, timeSlot, clock, sortedActors, crimeRoomId) {
    if (lowGraphics || !worldCanvas) return false;
    const sh = ensureMapShader(viewport.backingW, viewport.backingH);
    if (!sh || !sh.gl) return false;

    const gl = sh.gl;
    const u = sh.uniforms;
    const dpr = viewport.dpr;
    const effScale = getEffectiveScale() * dpr;

    gl.viewport(0, 0, viewport.backingW, viewport.backingH);
    gl.useProgram(sh.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, sh.quadBuf);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sh.worldTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, worldCanvas);
    gl.uniform1i(u.worldTex, 0);

    gl.uniform2f(u.screenSize, viewport.backingW, viewport.backingH);
    gl.uniform2f(u.bufferSize, BUFFER_W, BUFFER_H);
    gl.uniform2f(u.worldPad, WORLD_PAD, WORLD_PAD);
    gl.uniform2f(u.camCenter, camera.x, camera.y);
    gl.uniform2f(u.viewCenter, viewport.centerX * dpr, viewport.centerY * dpr);
    gl.uniform1f(u.effScale, effScale);
    gl.uniform1f(u.time, clock * 0.001);

    const { count, ambient } = buildShaderLights(phase, timeSlot, clock, sortedActors, crimeRoomId);
    gl.uniform3f(u.ambientTint, ambient[0], ambient[1], ambient[2]);
    gl.uniform1f(u.lightCount, count);
    gl.uniform4fv(u.lightsPosRad, sh.posRadArr);
    gl.uniform4fv(u.lightsColInt, sh.colIntArr);

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sh.canvas, 0, 0);
    ctx.restore();
    return true;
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

  const camera = {
    x: DEFAULT_CAM_X,
    y: DEFAULT_CAM_Y,
    zoom: 1,
    targetX: DEFAULT_CAM_X,
    targetY: DEFAULT_CAM_Y,
    targetZoom: 1,
    mode: 'overview',
    followEnabled: false,
    focusedRoomId: null,
    focusedPlayerId: null,
    lastFollowedActorId: null,
    followHoldUntilMs: 0
  };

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

  let screenHitBoxes = {
    hudButtons: [],
    edgeAlerts: [],
    nameplates: [],
    bubbles: []
  };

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

  const recentSpeechByPlayer = new Map();
  let activeBroadcastBanner = null;
  let initializedMessagesOnce = false;
  const knownMessageIds = new Set();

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
    const t = clamp((z - 1.0) / 0.42, 0, 1);
    const minX = (DEFAULT_CAM_X - 72) * (1 - t) + 14 * t;
    const maxX = (DEFAULT_CAM_X + 72) * (1 - t) + (LOGICAL_W - 14) * t;
    const minY = (DEFAULT_CAM_Y - 54) * (1 - t) + 14 * t;
    const maxY = (DEFAULT_CAM_Y + 54) * (1 - t) + (LOGICAL_H - 14) * t;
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
    viewport.safeTop = 0;
    viewport.safeBottom = 0;
    viewport.centerX = cssW * 0.5;
    viewport.centerY = cssH * 0.5;

    if (Math.abs(cssW - LOGICAL_W) <= 2 && Math.abs(cssH - LOGICAL_H) <= 2) {
      viewport.baseScale = 1;
    } else {
      const usableW = Math.max(120, cssW - 20);
      const usableH = Math.max(100, cssH - 20);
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
            actor.waypoints = findCorridorPath(prevRoom, rId, [targetX, targetY], { x: actor.x, y: actor.y });
            actor.isMoving = true;
          } else if (!actor.isMoving) {
            const dist = Math.hypot(targetX - actor.x, targetY - actor.y);
            if (dist > 2) {
              actor.waypoints = findCorridorPath(rId, rId, [targetX, targetY], { x: actor.x, y: actor.y });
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
    const baseSpeed = 96;
    for (const actor of actors.values()) {
      if (!actor.waypoints || actor.waypoints.length === 0) {
        actor.isMoving = false;
        continue;
      }
      actor.isMoving = true;
      const speed = actor.waypoints.length > 2 ? baseSpeed * 1.35 : baseSpeed;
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
    const typingActors = [];
    for (const id of currentOpts.typingSet) {
      const a = actors.get(id);
      if (a) typingActors.push(a);
    }

    if (typingActors.length > 0) {
      const inActiveRoom = typingActors.find((a) => a.roomId === currentOpts.activeRoomId);
      if (inActiveRoom) {
        camera.lastFollowedActorId = inActiveRoom.id;
        camera.followHoldUntilMs = nowMs + 3500;
        return { x: inActiveRoom.x, y: inActiveRoom.y - 8, zoom: FOLLOW_SPEAKER_ZOOM };
      }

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

      const crimeRoomId = currentState && currentState.activeCrimeScene && currentState.activeCrimeScene.roomId;
      const chosen = (crimeRoomId && typingActors.find((a) => a.roomId === crimeRoomId)) || typingActors[0];
      camera.lastFollowedActorId = chosen.id;
      camera.followHoldUntilMs = nowMs + 3500;
      return { x: chosen.x, y: chosen.y - 8, zoom: FOLLOW_SPEAKER_ZOOM };
    }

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
  // CRISP SCREEN-SPACE OVERLAYS (Vietnamese Room Plaques, Bedroom Numbers, Bubbles)
  // =========================================================================
  function drawScreenRoomHeaders(screenCtx, countsByRoom, crimeRoomId, nowMs, phase) {
    const fontPx = Math.round(clamp(9.5 * Math.pow(camera.zoom, 0.25) * clamp(viewport.baseScale * 0.65, 0.95, 1.3), 10, 13));
    const plaqueH = fontPx + 9;

    // Subtle Private Bedroom Door Plaques (P.01 – P.13) when zoomed or during Night
    if (phase === 'NIGHT' || camera.zoom >= 1.18) {
      const cabFont = Math.round(clamp(8.5 * Math.pow(camera.zoom, 0.22), 8, 11));
      screenCtx.font = `700 ${cabFont}px "Segoe UI", Tahoma, sans-serif`;
      for (const c of PRIVATE_BEDROOMS) {
        const pt = worldToScreen(c.x + c.w * 0.5, c.y + 4.5);
        if (pt.x < -30 || pt.x > viewport.cssW + 30 || pt.y < -20 || pt.y > viewport.cssH + 20) continue;
        const tw = Math.ceil(screenCtx.measureText(c.label).width) + 8;
        const th = cabFont + 4;
        const bx = Math.round(pt.x - tw * 0.5);
        const by = Math.round(pt.y - th * 0.5);
        drawPixelPanel(screenCtx, bx, by, tw, th, 'rgba(8, 13, 24, 0.84)', phase === 'NIGHT' ? c.accent : 'rgba(148, 163, 184, 0.28)');
        screenCtx.fillStyle = phase === 'NIGHT' ? '#fde68a' : '#cbd5e1';
        screenCtx.textAlign = 'center';
        screenCtx.textBaseline = 'middle';
        screenCtx.fillText(c.label, bx + tw * 0.5, by + th * 0.5 + 0.5);
      }
    }

    for (const r of ROOM_LIST) {
      const isActive = currentOpts.activeRoomId === r.id;
      const isCrime = crimeRoomId === r.id;
      const unread = Number((currentOpts.unreadByRoom && currentOpts.unreadByRoom[r.id]) || 0);
      const count = countsByRoom[r.id] || 0;
      const isNightDorm = phase === 'NIGHT' && r.id !== 'HALL' && count > 0;
      const isEmptyNightHall = phase === 'NIGHT' && r.id === 'HALL' && count === 0;

      const topLeft = worldToScreen(r.x + 4, r.y + 2.5);
      const topRight = worldToScreen(r.x + r.w - 4, r.y + 2.5);

      if (topRight.x < -20 || topLeft.x > viewport.cssW + 20 || topLeft.y > viewport.cssH + 20 || topLeft.y + plaqueH < -20) {
        continue;
      }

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

      let rightX = Math.round(topRight.x);
      if (unread > 0) {
        const badgeTxt = `+${unread}`;
        screenCtx.font = `800 ${fontPx}px "Segoe UI", Tahoma, sans-serif`;
        const bw = Math.max(plaqueH + 3, Math.ceil(screenCtx.measureText(badgeTxt).width) + 10);
        const bx = rightX - bw;
        const pulse = Math.floor(nowMs / 350) % 2 === 0;
        drawPixelPanel(screenCtx, bx, hy, bw, plaqueH, pulse ? '#dc2626' : '#b91c1c', '#fca5a5');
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
      const cabin = phase === 'NIGHT' ? findBedroomCabinAt(hoveredActor.x, hoveredActor.y) : null;
      const rName = cabin
        ? `Phòng ngủ riêng ${cabin.label}`
        : ((ROOMS[hoveredActor.roomId] && ROOMS[hoveredActor.roomId].name) || hoveredActor.roomId);
      const claimPart = hoveredActor.claimedRole ? ` · 🎭 ${hoveredActor.claimedRole}` : '';
      const isTyping = currentOpts.typingSet.has(hoveredActor.id);
      const nightPart = phase === 'NIGHT'
        ? (isTyping ? ' · 👁️ Đang thức' : hoveredActor.isMoving ? ' · 🚶 Về phòng ngủ riêng' : ' · 💤 Đang ngủ')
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
  // MAIN RENDER LOOP (2.5D Pixel World -> WebGL Normal/Bloom Shader -> Crisp DPR UI)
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
    lowGraphics = typeof document !== 'undefined' && document.body && document.body.classList.contains('low-graphics');
    const moving = Math.abs(camera.x - camera.targetX) + Math.abs(camera.y - camera.targetY) > 0.1 ||
      Math.abs(camera.zoom - camera.targetZoom) > 0.002 || [...actors.values()].some(actor => actor.isMoving);
    const interval = lowGraphics ? (moving ? 50 : 125) : (moving ? 28 : 66);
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

    // 1. Render 2.5D architectural pixel world onto offscreen worldCanvas
    const targetWorldCtx = worldCtx || ctx;
    targetWorldCtx.imageSmoothingEnabled = false;
    if (staticCanvas) {
      targetWorldCtx.drawImage(staticCanvas, 0, 0);
    }

    targetWorldCtx.save();
    if (worldCtx) {
      targetWorldCtx.translate(WORLD_PAD, WORLD_PAD);
    }
    drawWindowsAndSkylightBeams(targetWorldCtx, phase, timeSlot, clock);
    drawAnimatedFurnitureFX(targetWorldCtx, clock, phase);
    drawPrivateBedroomNightLamps(targetWorldCtx, sortedActors, currentOpts, phase, clock);
    if (crimeRoomId && ROOMS[crimeRoomId]) {
      drawCrimeSceneMarker(targetWorldCtx, ROOMS[crimeRoomId], clock);
    }
    for (const actor of sortedActors) {
      drawChibiCharacter(targetWorldCtx, actor, clock, currentOpts, phase, timeSlot);
    }
    drawOverheadSkylightFrames(targetWorldCtx, phase, clock);
    drawTimeOfDayLighting(targetWorldCtx, phase, timeSlot, clock);
    drawWorldRoomFrames(targetWorldCtx, currentOpts, crimeRoomId, clock);
    targetWorldCtx.restore();

    // 2. Composite via GPU WebGL Normal/Bloom/Point-Light Shader (with automatic 2D nearest-neighbor fallback)
    let compositedByShader = false;
    if (worldCanvas && worldCtx) {
      compositedByShader = renderWorldWithWebGLShader(phase, timeSlot, clock, sortedActors, crimeRoomId);
      if (!compositedByShader) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = '#05070e';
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
    }

    // 3. Draw razor-sharp screen-space Vietnamese UI overlays on top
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
    const cabin = findBedroomCabinAt(lx, ly);
    if (cabin) return cabin.wingId;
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
  // PUBLIC CAMERA CONTROL & LIFECYCLE METHODS
  // =========================================================================
  function setZoom(nextZoom, anchor = null) {
    const z = clamp(Number(nextZoom) || 1, MIN_ZOOM, MAX_ZOOM);
    let nextX = camera.targetX;
    let nextY = camera.targetY;

    if (anchor && typeof anchor.screenX === 'number' && typeof anchor.screenY === 'number') {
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
    PRIVATE_BEDROOMS,
    SKYLIGHTS,
    EXTERIOR_WINDOWS,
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
