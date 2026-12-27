'use strict';

const fs = require('fs');
const path = require('path');

const PERSONA_DIR = path.join(__dirname, '../personas');

const PERSONA_FILES = {
  L_STYLE: 'l.json',
  SENKU_STYLE: 'senku.json',
  FANG_YUAN: 'fang_yuan.json',
  ZHUO_FAN: 'zhuo_fan.json'
};

let _cachedPacks = null;
let _cachedMtimes = {};

/**
 * Loads all 4 canonical Persona Skill Packs from src/personas/*.json.
 * Returns { L_STYLE, SENKU_STYLE, FANG_YUAN, ZHUO_FAN }.
 */
function loadPersonaPacks() {
  let needsReload = !_cachedPacks;

  if (!needsReload) {
    for (const [id, filename] of Object.entries(PERSONA_FILES)) {
      const fullPath = path.join(PERSONA_DIR, filename);
      try {
        const mtime = fs.statSync(fullPath).mtimeMs;
        if (_cachedMtimes[id] !== mtime) {
          needsReload = true;
          break;
        }
      } catch (_) {
        needsReload = true;
        break;
      }
    }
  }

  if (!needsReload && _cachedPacks) {
    return _cachedPacks;
  }

  const packs = {};
  const mtimes = {};

  for (const [id, filename] of Object.entries(PERSONA_FILES)) {
    const fullPath = path.join(PERSONA_DIR, filename);
    const raw = fs.readFileSync(fullPath, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    packs[id] = parsed;
    try {
      mtimes[id] = fs.statSync(fullPath).mtimeMs;
    } catch (_) {
      mtimes[id] = Date.now();
    }
  }

  _cachedPacks = packs;
  _cachedMtimes = mtimes;
  return packs;
}

/**
 * Returns a single persona pack by ID, or null if not one of the 4 special personas.
 */
function getPersonaPack(personaId) {
  if (!personaId || !PERSONA_FILES[personaId]) return null;
  const packs = loadPersonaPacks();
  return packs[personaId] || null;
}

/**
 * Compiles the persona's philosophy, cognitiveMethod, werewolfTactics,
 * forbiddenBehaviors, speechStyle, and 2 concise few-shot examples into
 * a tight (~320-450 words) Vietnamese prompt instruction block with zero mid-word cuts.
 */
function buildPersonaPromptBlock(personaId) {
  const p = getPersonaPack(personaId);
  if (!p) return '';

  const philosophyLines = (Array.isArray(p.corePhilosophy) ? p.corePhilosophy.slice(0, 3) : [])
    .map((item) => `- ${item}`);

  const methodLines = (Array.isArray(p.cognitiveMethod) ? p.cognitiveMethod.slice(0, 3) : [])
    .map((item) => `- ${item}`);

  const tacticLines = (Array.isArray(p.werewolfTactics) ? p.werewolfTactics.slice(0, 3) : [])
    .map((item) => `- ${item}`);

  const forbiddenLines = (Array.isArray(p.forbiddenBehaviors) ? p.forbiddenBehaviors.slice(0, 3) : [])
    .map((item) => `- ${item}`);

  const examples = Array.isArray(p.fewShotExamples) ? p.fewShotExamples.slice(0, 2) : [];
  const exampleLines = examples.map((ex, idx) => {
    const emotion = (ex.thought && ex.thought.emotion) || '';
    return `- Mẫu ${idx + 1} (${ex.situation}) | Nội tâm [${emotion}] → Thoại: "${ex.speech}"`;
  });

  return [
    `HÓA THÂN NHÂN VẬT GỐC (ƯU TIÊN CAO NHẤT): ${p.fullName} (${p.sourceWork})`,
    `Nhập tâm 100% thế giới quan và giọng thoại nguyên tác (Mở màn chưa công bố luật thì chưa nhắc Sói/vai trò):`,
    `GIỌNG THOẠI: ${p.speechStyle}`,
    'TRIẾT LÝ:',
    ...philosophyLines,
    'TƯ DUY (thought.analysis):',
    ...methodLines,
    'CHIẾN THUẬT:',
    ...tacticLines,
    'CẤM KỴ:',
    ...forbiddenLines,
    'MẪU PHẢN XẠ (HỌC KHÍ CHẤT, KHÔNG CHÉP LẠI):',
    ...exampleLines
  ].join('\n');
}

/**
 * Returns canonical identity fields for Lobby auto-fill when selecting a special persona.
 */
function getPersonaIdentityPatch(personaId) {
  const p = getPersonaPack(personaId);
  if (!p) return null;
  return {
    name: p.displayName,
    occupation: p.occupation,
    backstory: p.backstory,
    personality: p.personality,
    speechStyle: p.speechStyle,
    personaId: p.id
  };
}

module.exports = {
  loadPersonaPacks,
  getPersonaPack,
  buildPersonaPromptBlock,
  getPersonaIdentityPatch
};
