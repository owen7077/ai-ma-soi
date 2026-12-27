(function () {
  'use strict';

  function normalizeName(str) {
    return (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9\s]/g, ' ')
      .trim();
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function escapeAttr(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // Pixel rect helper — integer coordinates on 24x24 grid for razor-sharp pixel art
  function px(x, y, w, h, fill, opacity) {
    if (!fill || w <= 0 || h <= 0) return '';
    const op = opacity !== undefined && opacity < 1 ? ` fill-opacity="${opacity}"` : '';
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${op}/>`;
  }

  // Convert hex color to desaturated dark-noir grayscale when !alive
  function desaturateHex(hex) {
    if (!hex || hex[0] !== '#' || (hex.length !== 7 && hex.length !== 4)) return hex;
    let r, g, b;
    if (hex.length === 4) {
      r = parseInt(hex[1] + hex[1], 16);
      g = parseInt(hex[2] + hex[2], 16);
      b = parseInt(hex[3] + hex[3], 16);
    } else {
      r = parseInt(hex.slice(1, 3), 16);
      g = parseInt(hex.slice(3, 5), 16);
      b = parseInt(hex.slice(5, 7), 16);
    }
    const lum = Math.round((0.299 * r + 0.587 * g + 0.114 * b) * 0.78);
    const clamped = Math.max(0, Math.min(255, lum));
    const h = clamped.toString(16).padStart(2, '0');
    return `#${h}${h}${h}`;
  }

  function tone(hex, alive) {
    return alive ? hex : desaturateHex(hex);
  }

  // =========================================================================
  // 18 HANDCRAFTED 2.5D PIXEL ART PRESETS (4 Special Personas + 14 Vietnamese)
  // =========================================================================
  const PRESETS = {
    l_lawliet: {
      key: 'l_lawliet',
      bgTop: '#161f2e',
      bgMid: '#101622',
      bgBot: '#080b12',
      accent: '#94a3b8',
      skin: '#f2eeeb',
      skinShadow: '#cfc7c2',
      hair: '#0b0e14',
      hairHi: '#242c3d',
      coat: '#f1f5f9',
      coatShadow: '#cbd5e1',
      inner: '#94a3b8',
      pants: '#1e3a5f',
      hairStyle: 'l_shaggy',
      outfitStyle: 'l_shirt',
      eyes: 'l_stare',
      glasses: 'none',
      darkCircles: true
    },
    senku: {
      key: 'senku',
      bgTop: '#0d2b20',
      bgMid: '#091d16',
      bgBot: '#050f0b',
      accent: '#4ade80',
      skin: '#efd3c0',
      skinShadow: '#cfa992',
      hair: '#e2f8ea',
      hairHi: '#4ade80',
      hairTip: '#16a34a',
      coat: '#d6c19e',
      coatShadow: '#b09772',
      inner: '#451a03',
      pants: '#57412d',
      hairStyle: 'senku_spiky',
      outfitStyle: 'senku_tunic',
      eyes: 'senku_smirk',
      glasses: 'none',
      senkuMarks: true
    },
    phuong_nguyen: {
      key: 'phuong_nguyen',
      bgTop: '#220d16',
      bgMid: '#150910',
      bgBot: '#080509',
      accent: '#dc2626',
      skin: '#eef2f3',
      skinShadow: '#c8d1d6',
      hair: '#090b10',
      hairHi: '#232838',
      coat: '#13151f',
      coatShadow: '#0a0b10',
      inner: '#991b1b',
      pants: '#0f1118',
      hairStyle: 'long_cultivator',
      outfitStyle: 'crimson_robe',
      eyes: 'abyssal',
      glasses: 'none'
    },
    trac_pham: {
      key: 'trac_pham',
      bgTop: '#26101e',
      bgMid: '#170a14',
      bgBot: '#09050b',
      accent: '#f59e0b',
      skin: '#ead0c0',
      skinShadow: '#c4a28e',
      hair: '#110f1a',
      hairHi: '#35213d',
      coat: '#171524',
      coatShadow: '#0d0c16',
      inner: '#7f1d1d',
      pants: '#12101c',
      hairStyle: 'demonic_swept',
      outfitStyle: 'steward_gold',
      eyes: 'demonic',
      glasses: 'none'
    },
    minh: {
      key: 'minh',
      bgTop: '#0e292e',
      bgMid: '#0a1c20',
      bgBot: '#060f12',
      accent: '#2dd4bf',
      skin: '#e8cbb8',
      skinShadow: '#c9a28b',
      hair: '#171d28',
      hairHi: '#323f54',
      coat: '#f1f5f9',
      coatShadow: '#cbd5e1',
      inner: '#0f766e',
      pants: '#1e293b',
      hairStyle: 'neat_part',
      outfitStyle: 'doctor_coat',
      eyes: 'calm',
      glasses: 'none'
    },
    linh: {
      key: 'linh',
      bgTop: '#2c1528',
      bgMid: '#1c0e1a',
      bgBot: '#0d070d',
      accent: '#f472b6',
      skin: '#f2d7c8',
      skinShadow: '#d4b09e',
      hair: '#221726',
      hairHi: '#462f4d',
      coat: '#334155',
      coatShadow: '#1e293b',
      inner: '#f472b6',
      pants: '#1e293b',
      hairStyle: 'bob_bangs',
      outfitStyle: 'cardigan_pink',
      eyes: 'anxious',
      glasses: 'round'
    },
    huy: {
      key: 'huy',
      bgTop: '#13223a',
      bgMid: '#0d1728',
      bgBot: '#070c16',
      accent: '#60a5fa',
      skin: '#debba6',
      skinShadow: '#bc947d',
      hair: '#151a24',
      hairHi: '#334155',
      coat: '#3b475c',
      coatShadow: '#262f3f',
      inner: '#cbd5e1',
      pants: '#1e2530',
      hairStyle: 'rugged_swept',
      outfitStyle: 'detective_trench',
      eyes: 'sharp',
      glasses: 'none',
      stubble: true
    },
    trang: {
      key: 'trang',
      bgTop: '#2e1b10',
      bgMid: '#1e120b',
      bgBot: '#0f0906',
      accent: '#fb923c',
      skin: '#eed0be',
      skinShadow: '#cfa994',
      hair: '#261815',
      hairHi: '#4a302a',
      coat: '#1e293b',
      coatShadow: '#0f172a',
      inner: '#fb923c',
      pants: '#172030',
      hairStyle: 'high_ponytail',
      outfitStyle: 'press_blazer',
      eyes: 'sharp',
      glasses: 'none'
    },
    khanh: {
      key: 'khanh',
      bgTop: '#2c230e',
      bgMid: '#1d1709',
      bgBot: '#0f0c05',
      accent: '#eab308',
      skin: '#d9b194',
      skinShadow: '#b58a6d',
      hair: '#19191d',
      hairHi: '#34343d',
      coat: '#18181b',
      coatShadow: '#09090b',
      inner: '#eab308',
      pants: '#27272a',
      hairStyle: 'buzzcut',
      outfitStyle: 'gold_chain',
      eyes: 'fierce',
      glasses: 'none',
      scar: true
    },
    vy: {
      key: 'vy',
      bgTop: '#211738',
      bgMid: '#150f26',
      bgBot: '#0a0714',
      accent: '#a78bfa',
      skin: '#f3dace',
      skinShadow: '#d6b5a5',
      hair: '#1d182b',
      hairHi: '#3b3057',
      coat: '#3730a3',
      coatShadow: '#252073',
      inner: '#a78bfa',
      pants: '#1e1b4b',
      hairStyle: 'long_wavy',
      outfitStyle: 'turtleneck',
      eyes: 'soft',
      glasses: 'none'
    },
    duc: {
      key: 'duc',
      bgTop: '#0e2438',
      bgMid: '#091826',
      bgBot: '#050d14',
      accent: '#38bdf8',
      skin: '#e6c9b8',
      skinShadow: '#c7a28d',
      hair: '#141c28',
      hairHi: '#2c3d57',
      coat: '#1e293b',
      coatShadow: '#0f172a',
      inner: '#38bdf8',
      pants: '#17202e',
      hairStyle: 'messy_tech',
      outfitStyle: 'hoodie_cyan',
      eyes: 'calm',
      glasses: 'rect'
    },
    an: {
      key: 'an',
      bgTop: '#0f2a24',
      bgMid: '#0a1c18',
      bgBot: '#050f0d',
      accent: '#34d399',
      skin: '#efd4c4',
      skinShadow: '#d1b09d',
      hair: '#241d1d',
      hairHi: '#453838',
      coat: '#1f2937',
      coatShadow: '#111827',
      inner: '#059669',
      pants: '#18202c',
      hairStyle: 'side_bun',
      outfitStyle: 'emerald_scarf',
      eyes: 'soft',
      glasses: 'round'
    },
    tuan: {
      key: 'tuan',
      bgTop: '#2e1233',
      bgMid: '#1e0c22',
      bgBot: '#0f0612',
      accent: '#e879f9',
      skin: '#e2c2ad',
      skinShadow: '#c09a82',
      hair: '#181322',
      hairHi: '#3c2d54',
      coat: '#18181b',
      coatShadow: '#0c0c0f',
      inner: '#a21caf',
      pants: '#181820',
      hairStyle: 'undercut',
      outfitStyle: 'bar_vest',
      eyes: 'smirk',
      glasses: 'none',
      earring: true
    },
    nhi: {
      key: 'nhi',
      bgTop: '#0e2836',
      bgMid: '#091b24',
      bgBot: '#050e14',
      accent: '#67e8f9',
      skin: '#f2d9cc',
      skinShadow: '#d5b4a3',
      hair: '#1e1b26',
      hairHi: '#3c364d',
      coat: '#f8fafc',
      coatShadow: '#cbd5e1',
      inner: '#0284c7',
      pants: '#1e293b',
      hairStyle: 'medium_clip',
      outfitStyle: 'pharma_coat',
      eyes: 'calm',
      glasses: 'none'
    },
    bao: {
      key: 'bao',
      bgTop: '#2e1f10',
      bgMid: '#1e140a',
      bgBot: '#0f0a05',
      accent: '#f59e0b',
      skin: '#d7af92',
      skinShadow: '#b3886a',
      hair: '#1d1917',
      hairHi: '#334155',
      coat: '#374151',
      coatShadow: '#1f2937',
      inner: '#92400e',
      pants: '#1f2937',
      hairStyle: 'trucker_cap',
      outfitStyle: 'rugged_jacket',
      eyes: 'fierce',
      glasses: 'none',
      stubble: true
    },
    mai: {
      key: 'mai',
      bgTop: '#30101d',
      bgMid: '#200b13',
      bgBot: '#100509',
      accent: '#f43f5e',
      skin: '#eed2c2',
      skinShadow: '#cfac99',
      hair: '#17131c',
      hairHi: '#372e42',
      coat: '#18181b',
      coatShadow: '#09090b',
      inner: '#f8fafc',
      pants: '#18181b',
      hairStyle: 'sharp_bob',
      outfitStyle: 'lawyer_suit',
      eyes: 'sharp',
      glasses: 'none'
    },
    quan: {
      key: 'quan',
      bgTop: '#2e1419',
      bgMid: '#1e0d11',
      bgBot: '#100608',
      accent: '#fb7185',
      skin: '#e5c6b3',
      skinShadow: '#c5a08a',
      hair: '#1a1720',
      hairHi: '#383145',
      coat: '#27272a',
      coatShadow: '#18181b',
      inner: '#fb7185',
      pants: '#1f1f23',
      hairStyle: 'spiky_street',
      outfitStyle: 'street_zip',
      eyes: 'anxious',
      glasses: 'none'
    },
    thao: {
      key: 'thao',
      bgTop: '#2b1822',
      bgMid: '#1c1016',
      bgBot: '#0e080b',
      accent: '#fda4af',
      skin: '#f0d7c9',
      skinShadow: '#d2b2a0',
      hair: '#281c1e',
      hairHi: '#4d363a',
      coat: '#475569',
      coatShadow: '#334155',
      inner: '#fda4af',
      pants: '#283240',
      hairStyle: 'side_braid',
      outfitStyle: 'florist_apron',
      eyes: 'soft',
      glasses: 'none'
    }
  };

  const FALLBACK_PALETTES = [
    { bgTop: '#16243b', bgMid: '#0e1726', bgBot: '#070c14', accent: '#38bdf8', coat: '#1e293b', coatShadow: '#0f172a', inner: '#38bdf8' },
    { bgTop: '#2b1629', bgMid: '#1c0e1b', bgBot: '#0e070e', accent: '#f472b6', coat: '#27272a', coatShadow: '#18181b', inner: '#f472b6' },
    { bgTop: '#122b25', bgMid: '#0c1c18', bgBot: '#060e0c', accent: '#34d399', coat: '#1f2937', coatShadow: '#111827', inner: '#34d399' },
    { bgTop: '#2c2010', bgMid: '#1c140a', bgBot: '#0e0a05', accent: '#fbbf24', coat: '#292524', coatShadow: '#1c1917', inner: '#fbbf24' },
    { bgTop: '#22183a', bgMid: '#161026', bgBot: '#0b0814', accent: '#a78bfa', coat: '#312e81', coatShadow: '#1e1b4b', inner: '#a78bfa' },
    { bgTop: '#2e131a', bgMid: '#1e0c11', bgBot: '#0f0608', accent: '#fb7185', coat: '#18181b', coatShadow: '#09090b', inner: '#fb7185' }
  ];

  function buildFallbackPreset(name, occupation) {
    const seed = hashString(`${normalizeName(name)}|${normalizeName(occupation)}`);
    const pal = FALLBACK_PALETTES[seed % FALLBACK_PALETTES.length];
    const hairStyles = ['neat_part', 'messy_tech', 'bob_bangs', 'spiky_street'];
    const eyeStyles = ['calm', 'sharp', 'soft', 'smirk'];
    return {
      key: 'fallback',
      bgTop: pal.bgTop,
      bgMid: pal.bgMid,
      bgBot: pal.bgBot,
      accent: pal.accent,
      skin: '#e8cab8',
      skinShadow: '#c9a38d',
      hair: '#181c26',
      hairHi: '#333b52',
      coat: pal.coat,
      coatShadow: pal.coatShadow,
      inner: pal.inner,
      pants: '#18202c',
      hairStyle: hairStyles[(seed >> 3) % hairStyles.length],
      outfitStyle: 'generic_jacket',
      eyes: eyeStyles[(seed >> 7) % eyeStyles.length],
      glasses: ((seed >> 5) % 4) === 0 ? 'rect' : 'none'
    };
  }

  function resolvePreset(name, occupation) {
    const norm = normalizeName(name);
    if (PRESETS[norm]) return PRESETS[norm];

    if (norm === 'l' || norm.includes('lawliet') || /\bl\b/.test(norm)) {
      return PRESETS.l_lawliet;
    }
    if (norm.includes('senku') || norm.includes('ishigami')) {
      return PRESETS.senku;
    }
    if (norm.includes('phuong nguyen') || norm.includes('fang yuan')) {
      return PRESETS.phuong_nguyen;
    }
    if (norm.includes('trac pham') || norm.includes('zhuo fan')) {
      return PRESETS.trac_pham;
    }

    const parts = norm.split(/\s+/).filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      if (PRESETS[parts[i]]) return PRESETS[parts[i]];
    }
    return buildFallbackPreset(name, occupation);
  }

  // =========================================================================
  // 24x24 PIXEL ART LAYER RENDERERS
  // =========================================================================

  function renderPixelBackground(p, glowColor, alive, highAlert) {
    const top = tone(p.bgTop, alive);
    const mid = tone(p.bgMid, alive);
    const bot = tone(p.bgBot, alive);
    const glow = tone(glowColor, alive);

    let out = '';
    // Base 3-band fill
    out += px(0, 0, 24, 9, top);
    out += px(0, 9, 24, 7, mid);
    out += px(0, 16, 24, 8, bot);

    // Stardew-style 1px checkerboard pixel dithering between bands
    for (let x = 0; x < 24; x += 2) {
      out += px(x, 8, 1, 1, mid);
      out += px(x + 1, 9, 1, 1, top);
      out += px(x, 15, 1, 1, bot);
      out += px(x + 1, 16, 1, 1, mid);
    }

    // Subtle 2.5D top-left pixel aura backlight behind head
    const glowOp = highAlert ? 0.28 : 0.16;
    out += px(6, 3, 12, 2, glow, glowOp);
    out += px(4, 5, 16, 6, glow, glowOp * 0.75);
    // Corner pixel vignette
    out += px(0, 0, 2, 2, '#04060a', 0.45);
    out += px(22, 0, 2, 2, '#04060a', 0.45);
    out += px(0, 22, 2, 2, '#04060a', 0.55);
    out += px(22, 22, 2, 2, '#04060a', 0.55);
    return out;
  }

  function renderBackHair(p, alive) {
    const h = tone(p.hair, alive);
    const hi = tone(p.hairHi, alive);
    const tip = tone(p.hairTip || p.hairHi, alive);

    switch (p.hairStyle) {
      case 'l_shaggy':
        return (
          px(4, 5, 16, 11, h) +
          px(3, 7, 1, 3, h) +
          px(20, 7, 1, 3, h) +
          px(3, 11, 2, 4, h) +
          px(19, 11, 2, 4, h)
        );
      case 'senku_spiky':
        return (
          // Tall leek-green & white spikes rising behind crown
          px(11, 1, 2, 2, tip) +
          px(7, 2, 2, 2, tip) +
          px(15, 2, 2, 2, tip) +
          px(4, 4, 2, 3, hi) +
          px(18, 4, 2, 3, hi) +
          px(8, 3, 8, 3, hi) +
          px(5, 5, 14, 8, h)
        );
      case 'long_cultivator':
        return (
          // Long flowing black hair cascading down behind shoulders
          px(5, 5, 14, 18, h) +
          px(4, 9, 2, 14, h) +
          px(18, 9, 2, 14, h) +
          px(5, 14, 1, 7, hi) +
          px(18, 14, 1, 7, hi)
        );
      case 'demonic_swept':
        return (
          px(4, 5, 16, 11, h) +
          px(3, 8, 2, 5, h) +
          px(19, 6, 2, 6, h)
        );
      case 'bob_bangs':
      case 'sharp_bob':
        return (
          px(5, 6, 14, 12, h) +
          px(4, 8, 2, 9, h) +
          px(18, 8, 2, 9, h)
        );
      case 'high_ponytail':
        return (
          px(5, 6, 14, 9, h) +
          // High side ponytail pixel cluster on right
          px(17, 4, 3, 3, h) +
          px(19, 6, 3, 6, h) +
          px(18, 5, 1, 2, hi)
        );
      case 'long_wavy':
        return (
          px(5, 6, 14, 16, h) +
          px(4, 9, 2, 12, h) +
          px(18, 9, 2, 12, h) +
          px(4, 15, 1, 4, hi) +
          px(19, 15, 1, 4, hi)
        );
      case 'side_bun':
        return (
          px(5, 6, 14, 10, h) +
          // Neat low pixel bun on right
          px(18, 12, 3, 4, h) +
          px(19, 13, 1, 2, hi)
        );
      case 'medium_clip':
        return (
          px(5, 6, 14, 13, h) +
          px(4, 9, 2, 9, h) +
          px(18, 9, 2, 9, h)
        );
      case 'side_braid':
        return (
          px(5, 6, 14, 11, h) +
          // Side braid resting over left shoulder
          px(5, 14, 3, 8, h) +
          px(6, 16, 1, 1, hi) +
          px(6, 18, 1, 1, hi) +
          px(6, 20, 1, 1, hi)
        );
      default:
        return px(5, 6, 14, 8, h);
    }
  }

  function renderOutfit(p, alive) {
    const coat = tone(p.coat, alive);
    const sh = tone(p.coatShadow, alive);
    const inner = tone(p.inner, alive);
    const acc = tone(p.accent, alive);
    const skin = tone(p.skin, alive);
    const skinSh = tone(p.skinShadow, alive);
    const ol = '#090c12';

    // Base 2.5D chibi shoulders & torso (y: 17..23, x: 4..19)
    let out =
      // 1px dark silhouette outline
      px(5, 17, 14, 1, ol) +
      px(4, 18, 1, 6, ol) +
      px(19, 18, 1, 6, ol) +
      // Main coat fill + 2.5D right-side shadow
      px(5, 18, 14, 6, coat) +
      px(16, 18, 3, 6, sh) +
      px(5, 18, 3, 1, coat);

    // Neck
    out += px(10, 15, 4, 3, skinSh) + px(10, 15, 2, 2, skin);

    switch (p.outfitStyle) {
      case 'l_shirt':
        // Loose crew-neck white long-sleeve with collar shadow folds
        out +=
          px(9, 17, 6, 2, skinSh) +
          px(10, 17, 4, 1, skin) +
          px(8, 18, 8, 2, sh) +
          px(9, 19, 6, 1, '#e2e8f0') +
          px(8, 21, 1, 3, sh) +
          px(15, 21, 1, 3, sh);
        break;
      case 'senku_tunic':
        // Stone-world stitched collar & red cross-stitch
        out +=
          px(9, 17, 6, 4, inner) +
          px(8, 18, 2, 4, sh) +
          px(14, 18, 2, 4, sh) +
          px(11, 20, 2, 1, tone('#dc2626', alive)) +
          px(11, 22, 2, 1, tone('#dc2626', alive));
        break;
      case 'crimson_robe':
        // Crossover cultivator V-collar with blood-crimson trim
        out +=
          px(8, 17, 2, 2, inner) +
          px(14, 17, 2, 2, inner) +
          px(9, 19, 2, 2, inner) +
          px(13, 19, 2, 2, inner) +
          px(11, 21, 2, 3, inner) +
          px(10, 17, 4, 3, '#08090d');
        break;
      case 'steward_gold':
        // High steward collar with gold trim & crimson cravat
        out +=
          px(7, 16, 2, 3, coat) +
          px(15, 16, 2, 3, coat) +
          px(7, 16, 1, 4, acc) +
          px(16, 16, 1, 4, acc) +
          px(10, 18, 4, 5, inner) +
          px(11, 19, 2, 3, tone('#ef4444', alive));
        break;
      case 'doctor_coat':
        // Teal V-scrub + pixel stethoscope
        out +=
          px(10, 17, 4, 5, inner) +
          px(8, 18, 1, 5, '#1e293b') +
          px(15, 18, 1, 4, '#1e293b') +
          px(14, 21, 2, 2, acc);
        break;
      case 'cardigan_pink':
        out +=
          px(9, 17, 6, 3, tone('#f8fafc', alive)) +
          px(9, 18, 2, 3, inner) +
          px(13, 18, 2, 3, inner) +
          px(11, 20, 2, 4, sh);
        break;
      case 'detective_trench':
        // Trench lapels + shirt + dark tie
        out +=
          px(10, 17, 4, 6, inner) +
          px(7, 18, 3, 4, tone('#64748b', alive)) +
          px(14, 18, 3, 4, tone('#475569', alive)) +
          px(11, 18, 2, 6, '#0f172a');
        break;
      case 'press_blazer':
        // Blazer + orange press pass on chest
        out +=
          px(10, 17, 4, 5, tone('#f1f5f9', alive)) +
          px(9, 18, 1, 5, inner) +
          px(14, 18, 1, 5, inner) +
          px(14, 20, 3, 2, inner);
        break;
      case 'gold_chain':
        // Open black collar + gold pixel chain
        out +=
          px(10, 17, 4, 3, skinSh) +
          px(9, 19, 1, 2, inner) +
          px(14, 19, 1, 2, inner) +
          px(10, 20, 4, 1, inner);
        break;
      case 'turtleneck':
        // Cozy high ribbed pixel turtleneck
        out +=
          px(8, 16, 8, 3, tone('#4f46e5', alive)) +
          px(9, 17, 6, 1, inner);
        break;
      case 'hoodie_cyan':
        // Hoodie collar + 2 cyan drawstrings
        out +=
          px(8, 17, 8, 2, tone('#334155', alive)) +
          px(9, 19, 1, 4, inner) +
          px(14, 19, 1, 4, inner);
        break;
      case 'emerald_scarf':
        // Wrapped emerald pixel scarf
        out +=
          px(7, 17, 10, 3, inner) +
          px(8, 18, 8, 1, acc) +
          px(9, 20, 3, 4, inner);
        break;
      case 'bar_vest':
        out +=
          px(10, 17, 4, 5, inner) +
          px(9, 18, 1, 4, acc) +
          px(14, 18, 1, 4, acc);
        break;
      case 'pharma_coat':
        out +=
          px(10, 17, 4, 5, inner) +
          px(15, 20, 2, 1, acc) +
          px(15, 19, 1, 3, acc);
        break;
      case 'rugged_jacket':
        out +=
          px(10, 17, 4, 5, inner) +
          px(8, 17, 2, 4, tone('#6b7280', alive)) +
          px(14, 17, 2, 4, tone('#4b5563', alive));
        break;
      case 'lawyer_suit':
        out +=
          px(10, 17, 4, 6, inner) +
          px(15, 20, 2, 2, tone('#fbbf24', alive));
        break;
      case 'street_zip':
        out +=
          px(8, 16, 8, 3, tone('#3f3f46', alive)) +
          px(11, 18, 2, 6, inner);
        break;
      case 'florist_apron':
        out +=
          px(8, 19, 8, 5, tone('#64748b', alive)) +
          px(8, 17, 2, 3, tone('#94a3b8', alive)) +
          px(14, 17, 2, 3, tone('#94a3b8', alive)) +
          px(14, 20, 2, 2, inner);
        break;
      default:
        out +=
          px(10, 17, 4, 5, inner) +
          px(9, 18, 1, 4, acc) +
          px(14, 18, 1, 4, acc);
        break;
    }
    return out;
  }

  function renderFaceBase(p, alive) {
    const skin = tone(p.skin, alive);
    const sh = tone(p.skinShadow, alive);
    const ol = '#090c12';

    let out = '';
    // Ears
    out += px(5, 10, 1, 3, sh) + px(18, 10, 1, 3, sh);
    if (p.earring) {
      out += px(5, 13, 1, 1, tone(p.accent, alive));
    }

    // 1px crisp pixel jaw outline
    out +=
      px(6, 7, 1, 7, ol) +
      px(17, 7, 1, 7, ol) +
      px(7, 14, 1, 1, ol) +
      px(16, 14, 1, 1, ol) +
      px(8, 15, 8, 1, ol);

    // Main face fill (x: 7..16, y: 6..14)
    out +=
      px(7, 6, 10, 8, skin) +
      px(8, 14, 8, 1, skin);

    // 2.5D right-side & chin shadow
    out +=
      px(15, 7, 2, 7, sh) +
      px(14, 13, 2, 2, sh) +
      px(9, 14, 6, 1, sh, 0.55) +
      // 1px pixel nose hint
      px(12, 11, 1, 2, sh);

    if (p.stubble) {
      out += px(8, 13, 8, 2, tone('#334155', alive), 0.35);
    }
    if (p.scar) {
      out += px(14, 8, 1, 2, tone('#991b1b', alive)) + px(15, 10, 1, 1, tone('#991b1b', alive));
    }
    if (p.darkCircles) {
      out += px(8, 12, 3, 1, tone('#475569', alive), 0.8) + px(13, 12, 3, 1, tone('#475569', alive), 0.8);
    }
    if (p.senkuMarks) {
      const m = tone('#dc2626', alive);
      out += px(8, 8, 1, 2, m) + px(8, 12, 1, 2, m) + px(15, 8, 1, 2, m) + px(15, 12, 1, 2, m);
    }

    return out;
  }

  function renderEyesAndMouth(p, stress, alive) {
    const acc = tone(p.accent, alive);
    const dark = '#090b10';
    const white = tone('#f8fafc', alive);
    const mouth = tone('#6b4437', alive);

    // Tier 3: PANIC (stress >= 75) — wide 3x2 white sclera, 1x1 pinprick pupils, pinched brows, zig-zag mouth + pixel cyan sweat drop
    if (alive && stress >= 75) {
      return (
        // Forehead dread shadow
        px(7, 7, 10, 2, '#7f1d1d', 0.34) +
        // Pinched high pixel brows
        px(8, 8, 2, 1, dark) +
        px(10, 9, 1, 1, dark) +
        px(14, 8, 2, 1, dark) +
        px(13, 9, 1, 1, dark) +
        // Wide 3x2 panicked eyes with 1x1 pinprick pupils
        px(8, 10, 3, 2, white) +
        px(13, 10, 3, 2, white) +
        px(9, 10, 1, 1, dark) +
        px(14, 10, 1, 1, dark) +
        // Trembling pixel mouth
        px(10, 13, 1, 1, mouth) +
        px(11, 12, 2, 1, mouth) +
        px(13, 13, 1, 1, mouth) +
        // Crisp pixel cyan sweat drop on temple
        px(16, 7, 1, 1, '#bae6fd') +
        px(15, 8, 2, 2, '#38bdf8') +
        px(15, 8, 1, 1, '#ffffff')
      );
    }

    // Tier 2: TENSE (45 <= stress < 75) — furrowed angled pixel brows, narrowed 2x1 eyes, tight mouth
    if (alive && stress >= 45) {
      return (
        px(7, 7, 10, 2, '#1e1b2e', 0.25) +
        // Angled furrowed brows (\ /)
        px(8, 8, 2, 1, dark) +
        px(10, 9, 1, 1, dark) +
        px(14, 8, 2, 1, dark) +
        px(13, 9, 1, 1, dark) +
        // Narrowed tense eyes
        px(8, 10, 3, 1, dark) +
        px(13, 10, 3, 1, dark) +
        px(9, 10, 1, 1, acc) +
        px(14, 10, 1, 1, acc) +
        // Tight straight mouth
        px(10, 13, 4, 1, mouth)
      );
    }

    // Tier 1: CALM / PERSONA SIGNATURE (< 45 or dead baseline)
    switch (p.eyes) {
      case 'l_stare':
        return (
          px(8, 9, 3, 1, dark) +
          px(13, 9, 3, 1, dark) +
          px(8, 10, 3, 2, white) +
          px(13, 10, 3, 2, white) +
          px(9, 10, 2, 2, dark) +
          px(14, 10, 2, 2, dark) +
          px(9, 10, 1, 1, white) +
          px(14, 10, 1, 1, white) +
          px(10, 13, 4, 1, tone('#64748b', alive))
        );
      case 'senku_smirk': {
        const red = tone('#dc2626', alive);
        return (
          px(8, 8, 2, 1, dark) +
          px(10, 9, 1, 1, dark) +
          px(14, 8, 2, 1, dark) +
          px(13, 9, 1, 1, dark) +
          px(8, 10, 3, 2, dark) +
          px(13, 10, 3, 2, dark) +
          px(9, 10, 2, 2, red) +
          px(14, 10, 2, 2, red) +
          px(9, 10, 1, 1, white) +
          px(14, 10, 1, 1, white) +
          // Smirk
          px(10, 13, 3, 1, mouth) +
          px(13, 12, 1, 1, mouth)
        );
      }
      case 'abyssal':
        return (
          px(8, 9, 3, 1, dark) +
          px(13, 9, 3, 1, dark) +
          px(8, 10, 2, 2, '#050508') +
          px(14, 10, 2, 2, '#050508') +
          px(8, 10, 1, 1, tone('#94a3b8', alive)) +
          px(14, 10, 1, 1, tone('#94a3b8', alive)) +
          px(10, 13, 4, 1, tone('#64748b', alive))
        );
      case 'demonic': {
        const red = tone('#ef4444', alive);
        const glint = tone('#fecaca', alive);
        return (
          px(8, 8, 2, 1, dark) +
          px(10, 9, 1, 1, dark) +
          px(14, 8, 2, 1, dark) +
          px(13, 9, 1, 1, dark) +
          // Left eye cold dark, right eye glowing crimson demonic glint
          px(8, 10, 2, 2, dark) +
          px(8, 10, 1, 1, tone('#94a3b8', alive)) +
          px(13, 10, 3, 2, red) +
          px(14, 10, 1, 1, glint) +
          // Sly half-smirk
          px(10, 13, 3, 1, mouth) +
          px(13, 12, 1, 1, mouth)
        );
      }
      case 'sharp':
        return (
          px(8, 9, 3, 1, dark) +
          px(13, 9, 3, 1, dark) +
          px(8, 10, 2, 2, dark) +
          px(14, 10, 2, 2, dark) +
          px(9, 10, 1, 1, acc) +
          px(15, 10, 1, 1, acc) +
          px(10, 13, 4, 1, mouth)
        );
      case 'fierce':
        return (
          px(8, 8, 2, 1, dark) +
          px(10, 9, 1, 1, dark) +
          px(14, 8, 2, 1, dark) +
          px(13, 9, 1, 1, dark) +
          px(8, 10, 3, 1, dark) +
          px(13, 10, 3, 1, dark) +
          px(9, 10, 1, 1, acc) +
          px(14, 10, 1, 1, acc) +
          px(10, 13, 4, 1, mouth)
        );
      case 'anxious':
        return (
          px(8, 9, 2, 1, dark) +
          px(14, 9, 2, 1, dark) +
          px(8, 10, 2, 2, dark) +
          px(14, 10, 2, 2, dark) +
          px(8, 10, 1, 1, white) +
          px(14, 10, 1, 1, white) +
          px(11, 13, 2, 1, mouth)
        );
      case 'smirk':
        return (
          px(8, 9, 3, 1, dark) +
          px(13, 8, 3, 1, dark) +
          px(8, 10, 2, 2, dark) +
          px(14, 10, 2, 2, dark) +
          px(9, 10, 1, 1, acc) +
          px(15, 10, 1, 1, acc) +
          px(10, 13, 3, 1, mouth) +
          px(13, 12, 1, 1, mouth)
        );
      case 'soft':
        return (
          px(8, 9, 2, 1, dark) +
          px(14, 9, 2, 1, dark) +
          px(8, 10, 2, 2, dark) +
          px(14, 10, 2, 2, dark) +
          px(8, 10, 1, 1, white) +
          px(14, 10, 1, 1, white) +
          px(10, 13, 4, 1, tone('#8c6255', alive))
        );
      case 'calm':
      default:
        return (
          px(8, 9, 2, 1, dark) +
          px(14, 9, 2, 1, dark) +
          px(8, 10, 2, 2, dark) +
          px(14, 10, 2, 2, dark) +
          px(9, 10, 1, 1, white) +
          px(15, 10, 1, 1, white) +
          px(10, 13, 4, 1, mouth)
        );
    }
  }

  function renderPixelGlasses(p, alive) {
    if (!p.glasses || p.glasses === 'none') return '';
    const frame = tone('#cbd5e1', alive);
    const glint = tone(p.accent, alive);
    if (p.glasses === 'round') {
      return (
        px(7, 9, 4, 1, frame) +
        px(7, 12, 4, 1, frame) +
        px(7, 10, 1, 2, frame) +
        px(10, 10, 1, 2, frame) +
        px(11, 10, 2, 1, frame) +
        px(13, 9, 4, 1, frame) +
        px(13, 12, 4, 1, frame) +
        px(13, 10, 1, 2, frame) +
        px(16, 10, 1, 2, frame)
      );
    }
    // Rectangular pixel glasses
    return (
      px(7, 9, 4, 1, frame) +
      px(7, 12, 4, 1, frame) +
      px(7, 10, 1, 2, frame) +
      px(11, 10, 2, 1, frame) +
      px(13, 9, 4, 1, frame) +
      px(13, 12, 4, 1, frame) +
      px(16, 10, 1, 2, frame) +
      px(8, 9, 1, 1, glint)
    );
  }

  function renderFrontHair(p, alive) {
    const h = tone(p.hair, alive);
    const hi = tone(p.hairHi, alive);
    const tip = tone(p.hairTip || p.hairHi, alive);
    const acc = tone(p.accent, alive);

    switch (p.hairStyle) {
      case 'l_shaggy':
        return (
          px(6, 3, 12, 4, h) +
          px(5, 5, 14, 3, h) +
          px(8, 2, 2, 1, h) +
          px(13, 2, 3, 1, h) +
          // Messy shaggy strands hanging between & around eyes
          px(6, 8, 2, 3, h) +
          px(11, 7, 2, 3, h) +
          px(16, 8, 2, 3, h) +
          px(8, 4, 3, 1, hi) +
          px(13, 4, 2, 1, hi)
        );
      case 'senku_spiky':
        return (
          // White base fading up into bright green leek tips + two face-framing strands
          px(6, 5, 12, 3, h) +
          px(7, 4, 10, 2, hi) +
          px(9, 2, 6, 2, tip) +
          px(10, 7, 1, 4, h) +
          px(13, 7, 1, 4, h) +
          px(10, 6, 1, 2, hi) +
          px(13, 6, 1, 2, hi)
        );
      case 'long_cultivator':
        return (
          px(6, 3, 12, 4, h) +
          px(5, 5, 3, 6, h) +
          px(16, 5, 3, 6, h) +
          px(9, 6, 2, 2, h) +
          px(13, 6, 2, 2, h) +
          px(8, 4, 5, 1, hi)
        );
      case 'demonic_swept':
        return (
          px(6, 3, 12, 4, h) +
          px(5, 5, 3, 4, h) +
          px(15, 4, 4, 4, h) +
          px(9, 6, 3, 3, h) +
          px(8, 4, 4, 1, hi) +
          px(14, 5, 2, 1, hi)
        );
      case 'trucker_cap': {
        const capTop = tone('#334155', alive);
        const capVisor = tone('#0f172a', alive);
        return (
          px(6, 3, 12, 4, capTop) +
          px(5, 6, 15, 2, capVisor) +
          px(10, 4, 4, 2, acc)
        );
      }
      case 'buzzcut':
        return (
          px(7, 4, 10, 3, h) +
          px(6, 5, 1, 3, h) +
          px(17, 5, 1, 3, h) +
          px(8, 4, 4, 1, hi)
        );
      case 'bob_bangs':
        return (
          px(6, 3, 12, 4, h) +
          px(5, 5, 2, 6, h) +
          px(17, 5, 2, 6, h) +
          px(7, 7, 4, 1, h) +
          px(12, 7, 5, 1, h) +
          px(8, 4, 5, 1, hi)
        );
      case 'sharp_bob':
        return (
          px(6, 3, 12, 4, h) +
          px(5, 5, 3, 7, h) +
          px(16, 5, 3, 5, h) +
          px(8, 7, 4, 1, h) +
          px(8, 4, 5, 1, hi)
        );
      case 'medium_clip':
        return (
          px(6, 3, 12, 4, h) +
          px(5, 5, 2, 6, h) +
          px(17, 5, 2, 6, h) +
          px(7, 7, 5, 1, h) +
          px(8, 4, 4, 1, hi) +
          // Signature cyan pixel hairclip
          px(14, 6, 3, 1, acc)
        );
      case 'messy_tech':
      case 'spiky_street':
        return (
          px(6, 3, 12, 4, h) +
          px(7, 2, 3, 1, h) +
          px(13, 2, 3, 1, h) +
          px(6, 7, 2, 2, h) +
          px(10, 7, 3, 1, h) +
          px(15, 7, 2, 2, h) +
          px(8, 4, 4, 1, hi)
        );
      case 'undercut':
        return (
          px(7, 3, 11, 4, h) +
          px(9, 2, 7, 1, h) +
          px(8, 7, 5, 1, h) +
          px(9, 4, 6, 1, hi)
        );
      default:
        return (
          px(6, 3, 12, 4, h) +
          px(6, 7, 3, 1, h) +
          px(14, 7, 3, 1, h) +
          px(8, 4, 5, 1, hi)
        );
    }
  }

  function renderMentalPixelOverlay(mentalState, alive) {
    if (!alive) return '';
    if (mentalState === 'BREAKDOWN') {
      // Jagged red pixel crack border invading corners
      return (
        '<g class="avatar-mental-overlay avatar-breakdown-overlay">' +
        px(1, 2, 2, 1, '#ef4444') +
        px(3, 3, 1, 2, '#ef4444') +
        px(4, 5, 2, 1, '#fca5a5') +
        px(21, 2, 2, 1, '#ef4444') +
        px(20, 3, 1, 2, '#f87171') +
        px(18, 5, 2, 1, '#fca5a5') +
        px(1, 20, 2, 1, '#dc2626') +
        px(3, 18, 1, 2, '#ef4444') +
        px(21, 20, 2, 1, '#dc2626') +
        px(20, 18, 1, 2, '#ef4444') +
        px(11, 1, 1, 2, '#fca5a5') +
        '</g>'
      );
    }
    if (mentalState === 'AWAKENED') {
      // Icy cyan pixel aura sparks & glowing eye glints
      return (
        '<g class="avatar-mental-overlay avatar-awakened-overlay">' +
        px(3, 4, 1, 3, '#38bdf8') +
        px(2, 5, 3, 1, '#e0f2fe') +
        px(20, 4, 1, 3, '#38bdf8') +
        px(19, 5, 3, 1, '#e0f2fe') +
        px(4, 16, 1, 1, '#7dd3fc') +
        px(19, 15, 1, 1, '#7dd3fc') +
        // Glowing cyan eye sparks
        px(9, 10, 1, 1, '#e0f2fe') +
        px(14, 10, 1, 1, '#e0f2fe') +
        px(8, 10, 1, 1, '#38bdf8') +
        px(15, 10, 1, 1, '#38bdf8') +
        '</g>'
      );
    }
    return '';
  }

  function renderDeadPixelOverlay() {
    // Desaturated red gloom + crisp pixel-stepped diagonal crimson slash across portrait
    let slash = px(0, 0, 24, 24, '#2a080c', 0.28);
    for (let i = 2; i <= 20; i++) {
      slash += px(i, i, 2, 2, '#dc2626');
      if (i + 1 <= 21) slash += px(i + 1, i, 1, 1, '#fca5a5');
      if (i > 2) slash += px(i - 1, i + 1, 1, 1, '#450a0a');
    }
    // Secondary shorter cross-tick in center for iconic eliminated X mark
    for (let j = 6; j <= 16; j++) {
      slash += px(22 - j, j, 2, 1, '#ef4444', 0.85);
    }
    return `<g class="avatar-elim-overlay">${slash}</g>`;
  }

  function renderPixelBorder(rimColor, alive, highAlert) {
    const c = rimColor;
    const op = !alive ? 0.85 : highAlert ? 0.96 : 0.72;
    // Crisp 1px pixel frame inside 24x24 with bevel corners
    return (
      px(2, 0, 20, 1, c, op) +
      px(2, 23, 20, 1, c, op) +
      px(0, 2, 1, 20, c, op) +
      px(23, 2, 1, 20, c, op) +
      px(1, 1, 1, 1, c, op) +
      px(22, 1, 1, 1, c, op) +
      px(1, 22, 1, 1, c, op) +
      px(22, 22, 1, 1, c, op)
    );
  }

  function renderAvatarSvg(name, occupation, options = {}) {
    const alive = options.alive !== undefined ? Boolean(options.alive) : true;
    const size = Number(options.size) > 0 ? Number(options.size) : 38;
    const rawStress = options.stress !== undefined ? Number(options.stress) : 25;
    const stress = Number.isFinite(rawStress) ? Math.max(0, Math.min(100, rawStress)) : 25;
    const mentalState = String(options.mentalState || 'STABLE').toUpperCase();
    const effectiveStress = alive ? stress : 25;
    const preset = resolvePreset(name, occupation);

    const stressClass = !alive
      ? ' is-dead'
      : stress >= 75
        ? ' stress-panic'
        : stress >= 45
          ? ' stress-tense'
          : '';
    const mentalClass = alive
      ? mentalState === 'BREAKDOWN'
        ? ' mental-breakdown'
        : mentalState === 'AWAKENED'
          ? ' mental-awakened'
          : ''
      : '';

    const highAlert = alive && (stress >= 75 || mentalState === 'BREAKDOWN' || mentalState === 'AWAKENED');
    const rimColor = !alive
      ? '#dc2626'
      : mentalState === 'BREAKDOWN'
        ? '#ef4444'
        : mentalState === 'AWAKENED'
          ? '#38bdf8'
          : stress >= 75
            ? '#ef4444'
            : preset.accent;

    const label = escapeAttr(`${name || 'Player'}${occupation ? ' — ' + occupation : ''}${alive ? '' : ' (Đã loại)'}`);

    return (
      `<svg class="char-avatar-svg${stressClass}${mentalClass}" width="${size}" height="${size}" viewBox="0 0 24 24" shape-rendering="crispEdges" style="image-rendering:pixelated;" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">` +
      `<g class="avatar-portrait">` +
      renderPixelBackground(preset, rimColor, alive, highAlert) +
      renderBackHair(preset, alive) +
      renderOutfit(preset, alive) +
      renderFaceBase(preset, alive) +
      renderEyesAndMouth(preset, effectiveStress, alive) +
      renderPixelGlasses(preset, alive) +
      renderFrontHair(preset, alive) +
      renderMentalPixelOverlay(mentalState, alive) +
      `</g>` +
      (alive ? '' : renderDeadPixelOverlay()) +
      renderPixelBorder(rimColor, alive, highAlert) +
      `</svg>`
    );
  }

  // Expose character pixel palette so pixelMap.js chibi sprites match 100%!
  function getCharacterPalette(name, occupation) {
    return resolvePreset(name, occupation);
  }

  window.Avatars = {
    renderAvatarSvg,
    getCharacterPalette
  };
})();
