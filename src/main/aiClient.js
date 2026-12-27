'use strict';

const { COGNITIVE_PROFILES } = require('../shared/constants');

const REQUEST_TIMEOUT_MS = 45000;
const ORDINARY_MIN_WORDS = 6;
const ORDINARY_TARGET_MAX_WORDS = 18;
const ORDINARY_SOFT_MAX_WORDS = 20;

const EVERYDAY_SPEECH_TYPES = new Set(['PRE_GAME_SPEECH', 'DAY_SPEECH', 'WHISPER_SEND', 'WHISPER_REPLY']);
const HIGH_STAKES_SPEECH_TYPES = new Set(['DUEL_TURN', 'DEFENSE_SPEECH', 'LAST_WORDS', 'HUNTER_SHOT', 'POST_GAME_INTERVIEW']);
const NON_DIALOGUE_TYPES = new Set(['DAY_VOTE', 'NIGHT_GUARD', 'NIGHT_WEREWOLF', 'NIGHT_SEER', 'NIGHT_WITCH']);

const HOISTABLE_THOUGHT_KEYS = [
  'speech', 'replyTo', 'suspect', 'trustUpdates',
  'target', 'reason', 'message', 'messageToGm',
  'useHeal', 'usePoison', 'poisonTarget', 'trustDelta',
  'mindNote', 'ownStrategy', 'claimedRole', 'frameTarget', 'framePlan', 'duelLean',
  'autoWhisperTo', 'autoWhisperMsg',
  'plantedClue', 'preferredRoom', 'seerTarget', 'hunterTarget', 'whisperTarget'
];

const SALVAGE_STRING_KEYS = [
  'speech', 'message', 'messageToGm', 'replyTo', 'suspect',
  'target', 'reason', 'claimedRole', 'mindNote', 'ownStrategy',
  'frameTarget', 'framePlan', 'plantedClue', 'autoWhisperTo', 'autoWhisperMsg',
  'preferredRoom', 'seerTarget', 'hunterTarget', 'whisperTarget',
  'status', 'reply'
];

const DANGLING_VI_END_WORDS = new Set([
  'va', 'hoac', 'nhung', 'ma', 'vi', 'nen', 'do', 'neu', 'khi', 'luc',
  'cua', 'cho', 'voi', 'tu', 'trong', 'o', 'tai', 've', 'la', 'rang',
  'thi', 'de', 'con', 'hay', 'nhu', 'boi', 'theo', 'bang', 'cung',
  'dang', 'da', 'se', 'vua', 'moi', 'rat', 'hoi', 'kha', 'chi', 'khong', 'chua'
]);

function normalizeViAscii(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

/**
 * Count Vietnamese whitespace-delimited words/syllables.
 */
function countVietnameseWords(text) {
  if (!text || typeof text !== 'string') return 0;
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  let count = 0;
  for (const tok of tokens) {
    // Ignore standalone punctuation tokens like "—" or "..."
    if (/^[\p{P}\p{S}]+$/u.test(tok)) continue;
    count += 1;
  }
  return count;
}

function hoistMisplacedFields(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return parsed;
  if (parsed.thought && typeof parsed.thought === 'object' && !Array.isArray(parsed.thought)) {
    for (const k of HOISTABLE_THOUGHT_KEYS) {
      const topVal = parsed[k];
      const nestedVal = parsed.thought[k];
      const topMissing = topVal === undefined || (topVal === '' && typeof nestedVal === 'string' && nestedVal.trim() !== '');
      if (topMissing && nestedVal !== undefined) {
        parsed[k] = nestedVal;
      }
    }
  }
  return parsed;
}

function normalizeParsedObject(candidate) {
  if (!candidate || typeof candidate !== 'object') return null;
  if (Array.isArray(candidate)) {
    if (candidate.length === 1 && candidate[0] && typeof candidate[0] === 'object' && !Array.isArray(candidate[0])) {
      return hoistMisplacedFields(candidate[0]);
    }
    return null;
  }
  return hoistMisplacedFields(candidate);
}

/**
 * String-aware JSON sanitizer:
 * - Escapes raw newlines/tabs inside quoted strings
 * - Strips // and /* *\/ comments outside strings (common when models mirror prompt comments)
 * - Strips trailing commas before } or ] outside strings
 */
function sanitizeJsonLikeText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let out = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        out += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        out += ch;
        inString = false;
        continue;
      }
      if (ch === '\r') {
        if (next === '\n') i += 1;
        out += '\\n';
        continue;
      }
      if (ch === '\n') {
        out += '\\n';
        continue;
      }
      if (ch === '\t') {
        out += '\\t';
        continue;
      }
      out += ch;
      continue;
    }

    if (ch === '"') {
      out += ch;
      inString = true;
      continue;
    }

    // Single-line // comment outside string
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < raw.length && raw[i] !== '\n') i += 1;
      if (i < raw.length && raw[i] === '\n') out += '\n';
      continue;
    }

    // Multi-line /* ... */ comment outside string
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i += 1;
      i += 1;
      continue;
    }

    out += ch;
  }

  // Second pass: remove trailing commas before } or ] outside strings
  let cleaned = '';
  inString = false;
  escaped = false;
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (inString) {
      cleaned += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      cleaned += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < out.length && /\s/.test(out[j])) j += 1;
      if (out[j] === '}' || out[j] === ']') {
        continue;
      }
    }
    cleaned += ch;
  }

  return cleaned.trim();
}

function tryParseObject(str) {
  if (!str || typeof str !== 'string') return null;
  const trimmed = str.trim();
  if (!trimmed) return null;
  try {
    const obj = normalizeParsedObject(JSON.parse(trimmed));
    if (obj) return obj;
  } catch (_) {}

  const sanitized = sanitizeJsonLikeText(trimmed);
  if (sanitized && sanitized !== trimmed) {
    try {
      const obj = normalizeParsedObject(JSON.parse(sanitized));
      if (obj) return obj;
    } catch (_) {}
  }
  return null;
}

/**
 * Find balanced top-level { ... } substrings while ignoring braces inside quoted strings.
 */
function findBalancedBraceBlocks(text) {
  const blocks = [];
  let inString = false;
  let escaped = false;
  let depth = 0;
  let startIdx = -1;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') {
      if (depth === 0) startIdx = i;
      depth += 1;
    } else if (ch === '}') {
      if (depth > 0) {
        depth -= 1;
        if (depth === 0 && startIdx !== -1) {
          blocks.push(text.slice(startIdx, i + 1));
          startIdx = -1;
        }
      }
    }
  }
  return blocks;
}

/**
 * Attempt to repair a truncated JSON object (e.g. cut off at maxOutputTokens)
 * by closing open string/brackets/braces cleanly.
 */
function tryRepairTruncatedJson(raw) {
  const firstBrace = raw.indexOf('{');
  if (firstBrace === -1) return null;
  const slice = sanitizeJsonLikeText(raw.slice(firstBrace));
  if (!slice.startsWith('{')) return null;

  let inString = false;
  let escaped = false;
  const stack = [];

  for (let i = 0; i < slice.length; i++) {
    const ch = slice[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      stack.push('}');
    } else if (ch === '[') {
      stack.push(']');
    } else if (ch === '}' || ch === ']') {
      if (stack.length > 0 && stack[stack.length - 1] === ch) {
        stack.pop();
      }
    }
  }

  let candidate = slice;
  if (inString) {
    if (escaped) candidate = candidate.slice(0, -1);
    candidate += '"';
  }
  candidate = candidate.replace(/,\s*$/, '');
  // Drop dangling partial key/colon at end (e.g. `, "mindNote":` or `, "mind`)
  candidate = candidate.replace(/,?\s*"[^"]*"\s*:\s*$/, '');
  candidate = candidate.replace(/,\s*$/, '');
  if (stack.length > 0) {
    candidate += stack.reverse().join('');
  }
  return tryParseObject(candidate);
}

/**
 * Last-resort recovery for severely malformed/truncated JSON that still contains
 * recognizable schema keys (speech/message/target/thought fields).
 */
function salvagePartialSchemaFields(text) {
  if (!text || !text.includes('{') || !/"(?:speech|message|messageToGm|target|thought|emotion|analysis|intent|status)"\s*:/.test(text)) {
    return null;
  }

  const decodeStringMatch = (rawEscaped) => {
    try {
      return JSON.parse(`"${rawEscaped.replace(/\r?\n/g, '\\n')}"`);
    } catch (_) {
      return rawEscaped.replace(/\\"/g, '"').replace(/\\n/g, '\n');
    }
  };

  const result = {};
  let foundAny = false;

  for (const key of SALVAGE_STRING_KEYS) {
    const re = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, 's');
    const m = text.match(re);
    if (m && m[1] !== undefined) {
      result[key] = decodeStringMatch(m[1]);
      foundAny = true;
    }
  }

  const thoughtObj = {};
  for (const tKey of ['emotion', 'analysis', 'intent']) {
    const re = new RegExp(`"${tKey}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, 's');
    const m = text.match(re);
    if (m && m[1] !== undefined) {
      thoughtObj[tKey] = decodeStringMatch(m[1]);
      foundAny = true;
    }
  }
  if (Object.keys(thoughtObj).length > 0) {
    result.thought = thoughtObj;
  }

  for (const bKey of ['useHeal', 'usePoison']) {
    const m = text.match(new RegExp(`"${bKey}"\\s*:\\s*(true|false)`, 'i'));
    if (m) {
      result[bKey] = m[1].toLowerCase() === 'true';
      foundAny = true;
    }
  }
  for (const nKey of ['duelLean', 'trustDelta']) {
    const m = text.match(new RegExp(`"${nKey}"\\s*:\\s*(-?\\d+(?:\\.\\d+)?)`));
    if (m) {
      result[nKey] = Number(m[1]);
      foundAny = true;
    }
  }

  return foundAny ? hoistMisplacedFields(result) : null;
}

/**
 * Safely parse a JSON object from an LLM text response.
 * Handles markdown code fences, stray text before/after JSON, // comments,
 * trailing commas, unescaped newlines, truncated JSON, and misplaced nested fields.
 */
function extractJson(text) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed) return null;

  const direct = tryParseObject(trimmed);
  if (direct) return direct;

  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  let fenceMatch;
  while ((fenceMatch = fenceRegex.exec(trimmed)) !== null) {
    if (fenceMatch[1]) {
      const parsedFence = tryParseObject(fenceMatch[1]);
      if (parsedFence) return parsedFence;
    }
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const spanParsed = tryParseObject(trimmed.slice(firstBrace, lastBrace + 1));
    if (spanParsed) return spanParsed;
  }

  const balancedBlocks = findBalancedBraceBlocks(trimmed);
  for (let i = balancedBlocks.length - 1; i >= 0; i--) {
    const parsedBlock = tryParseObject(balancedBlocks[i]);
    if (parsedBlock) return parsedBlock;
  }

  const repaired = tryRepairTruncatedJson(trimmed);
  if (repaired) return repaired;

  return salvagePartialSchemaFields(trimmed);
}

/**
 * Normalize structured inner thought ({ emotion, analysis, intent }) + fallback plain string.
 */
function normalizeThought(parsed, nativeThought = '') {
  const detail = { emotion: '', analysis: '', intent: '' };
  if (parsed && typeof parsed === 'object') {
    const tObj = (parsed.thought && typeof parsed.thought === 'object') ? parsed.thought : parsed;
    if (tObj.emotion) detail.emotion = String(tObj.emotion).trim();
    if (tObj.analysis) detail.analysis = String(tObj.analysis).trim();
    if (tObj.intent) detail.intent = String(tObj.intent).trim();

    if (!detail.analysis && typeof parsed.thought === 'string' && parsed.thought.trim()) {
      detail.analysis = parsed.thought.trim();
    }
  }
  if (!detail.analysis && nativeThought) {
    detail.analysis = nativeThought.trim();
  }

  const parts = [];
  if (detail.emotion) parts.push(`Cảm xúc: ${detail.emotion}`);
  if (detail.analysis) parts.push(`Phân tích: ${detail.analysis}`);
  if (detail.intent) parts.push(`Mục đích: ${detail.intent}`);
  const plain = parts.join('\n') || (nativeThought || '').trim();

  return {
    thought: plain,
    thoughtDetail: (detail.emotion || detail.analysis || detail.intent) ? detail : null
  };
}

function normalizeUsage(rawUsage, provider) {
  if (!rawUsage || typeof rawUsage !== 'object') {
    return { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
  }
  if (provider === 'gemini') {
    const promptTokens = Number(rawUsage.promptTokenCount) || 0;
    const candidatesTokens = Number(rawUsage.candidatesTokenCount) || 0;
    const thoughtsTokens = Number(rawUsage.thoughtsTokenCount) || 0;
    const completionTokens = candidatesTokens + thoughtsTokens;
    const totalTokens = Number(rawUsage.totalTokenCount) || (promptTokens + completionTokens);
    return { promptTokens, completionTokens, totalTokens };
  }
  const promptTokens = Number(rawUsage.prompt_tokens) || 0;
  const completionTokens = Number(rawUsage.completion_tokens) || 0;
  const totalTokens = Number(rawUsage.total_tokens) || (promptTokens + completionTokens);
  return { promptTokens, completionTokens, totalTokens };
}

/**
 * Determine dialogue brevity & exception policy for a turn using existing call metadata.
 * - EVERYDAY: PRE_GAME or daytime room exploration -> concise 6–18 word lines unless exception applies
 * - WHISPER: secret 1-on-1 whisper -> concise 6–18 word hushed lines unless critical intel
 * - DAY_FLEX / HIGH_STAKES_FLEX: Evening Hall meeting or GM intervention -> concise ordinary remarks,
 *   fuller deductions/confrontations preserved without trimming
 * - HIGH_STAKES: DUEL_TURN, DEFENSE_SPEECH, LAST_WORDS, HUNTER_SHOT, POST_GAME_INTERVIEW -> preserved in full
 * - NONE: votes, night actions, connection checks -> untouched
 */
function resolveDialoguePolicy({ mockContext = null, profile = null, overrideThinkingBudget = null, systemPrompt = '', userPrompt = '' } = {}) {
  const ctx = mockContext && typeof mockContext === 'object' ? mockContext : null;
  const type = ctx && ctx.type ? String(ctx.type) : '';

  if (NON_DIALOGUE_TYPES.has(type)) {
    return { mode: 'NONE', type, field: null };
  }
  if (HIGH_STAKES_SPEECH_TYPES.has(type)) {
    return { mode: 'HIGH_STAKES', type, field: 'speech' };
  }
  if (type === 'WHISPER_SEND' || type === 'WHISPER_REPLY') {
    return { mode: 'WHISPER', type, field: 'message' };
  }
  if (type === 'PRE_GAME_SPEECH') {
    const hasGm = Boolean(ctx.gmIntervention);
    return {
      mode: hasGm ? 'HIGH_STAKES_FLEX' : 'EVERYDAY',
      type,
      field: 'speech',
      hasGmIntervention: hasGm
    };
  }
  if (type === 'DAY_SPEECH') {
    const timeSlot = ctx.timeSlot || '';
    const isEvening = timeSlot === 'EVENING';
    const hasGm = Boolean(ctx.gmIntervention);
    const isGenius = Boolean(profile && profile.tier === 'genius');
    const isAwakened = (Number(overrideThinkingBudget) >= 2048)
      || /THỨC TỈNH LẠNH LÙNG/.test(systemPrompt || '');
    return {
      mode: (isEvening || hasGm) ? 'DAY_FLEX' : 'EVERYDAY',
      type,
      field: 'speech',
      timeSlot,
      isEvening,
      hasGmIntervention: hasGm,
      isGenius,
      isAwakened
    };
  }

  // Fallback when mockContext is omitted: only treat as NONE so testConnection & custom JSON calls are untouched
  if (!ctx) {
    return { mode: 'NONE', type: '', field: null };
  }
  if (EVERYDAY_SPEECH_TYPES.has(type)) {
    return { mode: 'EVERYDAY', type, field: 'speech' };
  }
  return { mode: 'NONE', type, field: null };
}

/**
 * Reconcile legacy multi-sentence length hints and append concise everyday-dialogue
 * & exception instructions without altering gameEngine.js or the JSON schema.
 */
function augmentPromptsForDialogue({ systemPrompt, userPrompt, policy }) {
  if (!policy || policy.mode === 'NONE' || policy.mode === 'HIGH_STAKES') {
    return { systemPrompt, userPrompt };
  }

  let nextSystem = typeof systemPrompt === 'string' ? systemPrompt : '';
  let nextUser = typeof userPrompt === 'string' ? userPrompt : '';
  let directive = '';

  if (policy.mode === 'EVERYDAY') {
    // Reconcile legacy length hints from gameEngine/constants so live LLMs get zero conflicting rules
    nextSystem = nextSystem
      .replace(/(Phát ngôn \(speech\)[^\n]*?)\(\s*2\s*[–-]\s*4\s*câu\s*\)/g, '$1(1 câu ngắn 6–18 từ cho thoại thường; 2–4 câu chỉ khi suy luận/tình huống sinh tử)')
      .replace(/Phát ngôn \(speech\) ngắn 1\s*[–-]\s*3 câu/g, 'Phát ngôn (speech) ngắn gọn 1 câu khoảng 6–18 từ (chỉ dài hơn khi suy luận/tình huống sinh tử)')
      .replace(/\(\s*1\s*[–-]\s*3\s*câu ngắn,/g, '(1 câu ngắn 6–18 từ,')
      .replace(/Nói ngắn gọn \(\s*1\s*[–-]\s*4\s*câu\s*\)/g, 'Nói ngắn gọn (1 câu 6–18 từ cho thoại thường; 2–4 câu chỉ khi suy luận hoặc tình huống sinh tử)');

    nextUser = nextUser
      .replace(
        /"speech"\s*:\s*"Câu nói công khai tự nhiên, kịch tính, ngắn gọn \(1\s*[–-]\s*3 câu\)"/,
        '"speech": "1 câu nói công khai tự nhiên khoảng 6–18 từ tiếng Việt (chỉ dài 2–4 câu nếu là ngoại lệ suy luận/sinh tử)"'
      )
      .replace(
        /"speech"\s*:\s*"Câu nói công khai trong phòng hiện tại \(tự nhiên, kịch tính, 1\s*[–-]\s*4 câu, không lặp lại kiểu robot\)"/,
        '"speech": "1 câu nói công khai tự nhiên trong phòng khoảng 6–18 từ tiếng Việt (chỉ dài 2–4 câu nếu suy luận nhiều dữ kiện, công khai vai trò hoặc tình huống sinh tử)"'
      )
      .replace(/1 câu thì thầm ngắn \(1\s*[–-]\s*2 câu\)/g, '1 câu thì thầm rất ngắn (6–18 từ tiếng Việt)');

    directive = [
      '',
      'QUY TẮC NHỊP THOẠI TỰ NHIÊN (ƯU TIÊN ÁP DỤNG CHO "speech"):',
      '- Lời thoại thường ngày ("speech") PHẢI ngắn gọn, tự nhiên như người thật nói chuyện trực tiếp: khoảng 6–18 từ tiếng Việt (1 câu ngắn gọn, sắc nét, đi thẳng vào ý, không rào đón dài dòng).',
      '- NGOẠI LỆ ĐƯỢC NÓI DÀI HƠN (2–4 câu): CHỈ khi bạn trình bày suy luận nhiều dữ kiện, đối chiếu lịch trình, lời khai và manh mối hiện trường, công khai hoặc giả danh vai trò, báo kết quả soi, tự bào chữa khi bị dồn ép sinh tử, hoặc đáp lại tối hậu thư của Quản trò.',
      '- Nếu có dùng "autoWhisperMsg", cũng giữ thật ngắn khoảng 6–18 từ tiếng Việt.',
      '- Giữ nguyên độ sâu phân tích trong "thought" (emotion/analysis/intent) và giữ ĐÚNG schema JSON yêu cầu, không thêm hay đổi tên trường.'
    ].join('\n');
  } else if (policy.mode === 'DAY_FLEX' || policy.mode === 'HIGH_STAKES_FLEX') {
    directive = [
      '',
      'QUY TẮC NHỊP THOẠI TỰ NHIÊN (ÁP DỤNG CHO "speech"):',
      '- Phản ứng nhanh, dò hỏi hoặc nhận xét thường ngày ("speech"): giữ ngắn gọn tự nhiên khoảng 6–18 từ tiếng Việt (1 câu).',
      '- NGOẠI LỆ ĐƯỢC NÓI DÀI HƠN (2–4 câu): giữ trọn vẹn chiều sâu khi bạn lập luận trọng yếu, đối chiếu lịch trình, lời khai và manh mối, công khai vai trò, tự bào chữa hoặc phản hồi trực diện Quản trò.',
      '- Giữ nguyên độ sâu trong "thought" và giữ ĐÚNG schema JSON yêu cầu.'
    ].join('\n');
  } else if (policy.mode === 'WHISPER') {
    nextUser = nextUser.replace(
      /(thì thầm ngắn gọn|đáp lại ngắn gọn)\s*\(\s*1\s*[–-]\s*2\s*câu\s*\)/gi,
      '$1 (6–18 từ tiếng Việt)'
    );
    directive = [
      '',
      'QUY TẮC NHỊP THOẠI THÌ THẦM (ÁP DỤNG CHO "message"):',
      '- Câu thì thầm ("message") PHẢI ngắn gọn, kín đáo như nói nhỏ bên tai: khoảng 6–18 từ tiếng Việt (1 câu ngắn).',
      '- Ngoại lệ chỉ dài hơn nếu cần báo kết quả soi Tiên tri hoặc dữ kiện sinh tử quan trọng. Giữ ĐÚNG schema JSON yêu cầu.'
    ].join('\n');
  }

  if (!directive) return { systemPrompt: nextSystem, userPrompt: nextUser };
  return {
    systemPrompt: nextSystem,
    userPrompt: `${nextUser}${directive}`
  };
}

/**
 * Clean up common spoken-line formatting artifacts without altering meaning.
 */
function cleanSpokenText(text, playerName = '') {
  if (typeof text !== 'string') return '';
  let clean = text.replace(/\r?\n+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  if (!clean) return '';

  // Remove accidental wrapping quotation marks around the whole utterance
  if ((clean.startsWith('"') && clean.endsWith('"')) || (clean.startsWith('“') && clean.endsWith('”'))) {
    const inner = clean.slice(1, -1).trim();
    if (inner && !inner.includes('"') && !inner.includes('”')) {
      clean = inner;
    }
  }

  // Remove accidental speaker prefix like "Minh: ..." when matching current speaker
  if (playerName && typeof playerName === 'string') {
    const escapedName = playerName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (escapedName) {
      const prefixRe = new RegExp(`^\\[?${escapedName}\\]?\\s*:\\s*`, 'i');
      const stripped = clean.replace(prefixRe, '').trim();
      if (stripped) {
        clean = stripped;
        if ((clean.startsWith('"') && clean.endsWith('"')) || (clean.startsWith('“') && clean.endsWith('”'))) {
          const inner = clean.slice(1, -1).trim();
          if (inner && !inner.includes('"') && !inner.includes('”')) {
            clean = inner;
          }
        }
      }
    }
  }

  return clean;
}

/**
 * Detect whether a spoken line qualifies as a longer deduction or high-stakes exception
 * that must NOT be condensed.
 */
function isLongSpeechException(text, parsed = null, policy = null) {
  if (!policy || policy.mode === 'NONE' || policy.mode === 'HIGH_STAKES' || policy.mode === 'DAY_FLEX' || policy.mode === 'HIGH_STAKES_FLEX') {
    return true;
  }

  // Explicit structured role claim is always high-stakes
  if (parsed && typeof parsed.claimedRole === 'string' && parsed.claimedRole.trim()) {
    return true;
  }

  const norm = normalizeViAscii(text);
  if (!norm) return false;

  // 1. Role reveal / Seer report / Night power disclosure
  if (/(?:toi|tao|minh)\s+(?:chinh\s+)?la\s+(?:bao ve|phu thuy|tien tri|tho san|dan thuong)\b/.test(norm)) {
    return true;
  }
  if (/(?:dem qua|hom qua|toi qua).{0,30}\b(?:soi|cuu|bao ve|dung binh|binh cuu|binh doc)\b/.test(norm)) {
    return true;
  }
  if (/\b(?:ket qua soi|da soi|soi ra|con binh cuu|con binh doc|phat sung cuoi)\b/.test(norm)) {
    return true;
  }

  // 2. High-stakes self-defense / survival crisis / execution pressure
  if (/\b(?:dung treo co|treo co toi|toi vo toi|chet oan|vu oan|do toi cho toi|mac bay|gia treo co|loi trang troi|tu bao chua)\b/.test(norm)) {
    return true;
  }

  // 3. Explicit analytical deduction / schedule-testimony evidence / Crime Scene / probability reasoning
  const strongDeductionPatterns = [
    /\d+\s*%/,
    /\bxac suat\b/,
    /\balibi\b/,
    /\blich trinh\b/,
    /\blo trinh\b/,
    /\bdoi chieu\b/,
    /\bmau thuan\b/,
    /\bhien truong\b/,
    /\bmanh moi\b/,
    /\bdau vet\b/,
    /\bnhan chung\b/,
    /\bbang chung\b/,
    /\bgia thuyet\b/,
    /\bloai tru\b/,
    /\bdu kien\b/,
    /\bchung minh\b/,
    /\bloi khai\b/
  ];
  for (const re of strongDeductionPatterns) {
    if (re.test(norm)) return true;
  }

  // Multi-point structured argument (2+ logical deduction connectors)
  const reasoningMarkers = [
    /\bthu nhat\b/,
    /\bthu hai\b/,
    /\bmot la\b/,
    /\bhai la\b/,
    /\bsuy ra\b/,
    /\btuc la\b/,
    /\bnghia la\b/,
    /\bdo do\b/,
    /\bvi vay\b/,
    /\bchinh vi\b/,
    /\bneu\b.{3,40}\bthi\b/
  ];
  let markerHits = 0;
  for (const re of reasoningMarkers) {
    if (re.test(norm)) markerHits += 1;
    if (markerHits >= 2) return true;
  }

  return false;
}

function endsWithDanglingViWord(clause) {
  const words = normalizeViAscii(clause)
    .replace(/[^\p{L}\p{N}\s]+$/u, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return true;
  return DANGLING_VI_END_WORDS.has(words[words.length - 1]);
}

function ensureEndingPunctuation(clause, originalText = '') {
  const trimmed = clause.replace(/[,;:\-—–\s]+$/, '').trim();
  if (!trimmed) return trimmed;
  if (/[.!?…]$/.test(trimmed)) return trimmed;
  const origNorm = normalizeViAscii(trimmed);
  const looksQuestion = /(\b(?:ai|gi|dau|nao|sao|may gio|khong|chu|a|nhi)\b)$/.test(origNorm)
    || (originalText.trim().endsWith('?') && /\b(?:ai|gi|dau|nao|sao|co phai|co ai|khong|chu)\b/.test(origNorm));
  return looksQuestion ? `${trimmed}?` : `${trimmed}.`;
}

function splitSentencesSafe(text) {
  const sentences = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '.' || ch === '!' || ch === '?' || ch === '…') {
      // Do not split decimal numbers like 3.5 or 42.5%
      if (ch === '.' && i > 0 && i + 1 < text.length && /\d/.test(text[i - 1]) && /\d/.test(text[i + 1])) {
        continue;
      }
      // Consume consecutive sentence-end punctuation like "?!", "...", "!!"
      let end = i + 1;
      while (end < text.length && /[.!?…]/.test(text[end])) {
        end += 1;
      }
      const nextChar = text[end];
      if (!nextChar || /\s/.test(nextChar)) {
        const piece = text.slice(start, end).trim();
        if (piece) sentences.push(piece);
        start = end;
        i = end - 1;
      }
    }
  }
  const rest = text.slice(start).trim();
  if (rest) sentences.push(rest);
  return sentences;
}

function trimClauseCleanly(sentence, { minWords = ORDINARY_MIN_WORDS, maxWords = ORDINARY_SOFT_MAX_WORDS } = {}) {
  if (countVietnameseWords(sentence) <= maxWords) return sentence;

  // Priority 1: strong pause delimiters (em-dash, en-dash, semicolon, spaced hyphen)
  const strongBoundaryRe = /\s*(?:—|–|;|\s-\s)\s*/g;
  const strongCandidates = [];
  let m;
  while ((m = strongBoundaryRe.exec(sentence)) !== null) {
    const prefix = sentence.slice(0, m.index).trim();
    const wc = countVietnameseWords(prefix);
    if (wc >= minWords && wc <= maxWords && !endsWithDanglingViWord(prefix)) {
      strongCandidates.push({ prefix, wc });
    }
  }
  if (strongCandidates.length > 0) {
    const best = strongCandidates[strongCandidates.length - 1];
    return ensureEndingPunctuation(best.prefix, sentence);
  }

  // Priority 2: comma boundary (preferring longer clean clause <= maxWords)
  const commaCandidates = [];
  for (let i = 0; i < sentence.length; i++) {
    if (sentence[i] === ',') {
      const prefix = sentence.slice(0, i).trim();
      const wc = countVietnameseWords(prefix);
      if (wc >= minWords && wc <= maxWords && !endsWithDanglingViWord(prefix)) {
        commaCandidates.push({ prefix, wc });
      }
    }
  }
  if (commaCandidates.length > 0) {
    const best = commaCandidates[commaCandidates.length - 1];
    return ensureEndingPunctuation(best.prefix, sentence);
  }

  // No clean boundary exists — never chop mid-clause/mid-word!
  return sentence;
}

/**
 * Gently condense overly long ordinary everyday dialogue to ~6–18 Vietnamese words
 * (with soft tolerance up to 20 words) at clean sentence/clause boundaries.
 * Never chops mid-word or leaves broken fragments.
 */
function condenseOrdinaryDialogue(text, { minWords = ORDINARY_MIN_WORDS, targetMaxWords = ORDINARY_TARGET_MAX_WORDS, softMaxWords = ORDINARY_SOFT_MAX_WORDS } = {}) {
  if (!text || typeof text !== 'string') return '';
  const clean = text.trim();
  const totalWords = countVietnameseWords(clean);
  if (totalWords <= softMaxWords) return clean;

  const sentences = splitSentencesSafe(clean);
  if (sentences.length > 1) {
    let acc = '';
    let accWords = 0;
    for (const s of sentences) {
      const sWords = countVietnameseWords(s);
      if (accWords === 0) {
        if (sWords <= softMaxWords) {
          acc = s;
          accWords = sWords;
          if (accWords >= minWords) {
            // Only keep adding if next sentence still keeps us inside targetMaxWords
            continue;
          }
        } else {
          return trimClauseCleanly(s, { minWords, maxWords: softMaxWords });
        }
      } else {
        const limit = accWords < minWords ? softMaxWords : targetMaxWords;
        if (accWords + sWords <= limit) {
          acc = `${acc} ${s}`;
          accWords += sWords;
        } else {
          if (accWords < minWords) {
            const roomLeft = softMaxWords - accWords;
            if (roomLeft >= minWords) {
              const trimmedSecond = trimClauseCleanly(s, { minWords: Math.max(4, minWords - accWords), maxWords: roomLeft });
              if (countVietnameseWords(trimmedSecond) <= roomLeft) {
                return `${acc} ${trimmedSecond}`;
              }
            }
          }
          break;
        }
      }
    }
    if (acc && accWords >= minWords) {
      return acc;
    }
  }

  return trimClauseCleanly(sentences[0] || clean, { minWords, maxWords: softMaxWords });
}

/**
 * Clean & shape spoken dialogue fields on parsed JSON output while preserving
 * existing schema, inner thoughts, and all high-stakes/deduction exceptions.
 */
function shapeDialogueData(parsed, { policy, mockContext = null } = {}) {
  if (!parsed || typeof parsed !== 'object' || !policy || policy.mode === 'NONE') {
    return parsed;
  }

  const playerName = (mockContext && mockContext.playerName) || '';

  if (typeof parsed.speech === 'string' && parsed.speech.trim()) {
    let speech = cleanSpokenText(parsed.speech, playerName);
    if (
      (policy.mode === 'EVERYDAY' || policy.mode === 'WHISPER')
      && !isLongSpeechException(speech, parsed, policy)
    ) {
      speech = condenseOrdinaryDialogue(speech);
    }
    parsed.speech = speech;
  }

  if (typeof parsed.message === 'string' && parsed.message.trim()) {
    let msg = cleanSpokenText(parsed.message, playerName);
    if (policy.mode === 'WHISPER' && !isLongSpeechException(msg, parsed, policy)) {
      msg = condenseOrdinaryDialogue(msg);
    }
    parsed.message = msg;
  }

  if (typeof parsed.autoWhisperMsg === 'string' && parsed.autoWhisperMsg.trim()) {
    let whisper = cleanSpokenText(parsed.autoWhisperMsg, playerName);
    if (!isLongSpeechException(whisper, null, { mode: 'WHISPER' })) {
      whisper = condenseOrdinaryDialogue(whisper);
    }
    parsed.autoWhisperMsg = whisper;
  }

  return parsed;
}

function createAbortError(message = 'Request aborted') {
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

function sleepWithAbort(ms, signal = null) {
  if (signal && signal.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

function extractOpenRouterContent(message) {
  if (!message || typeof message !== 'object') return '';
  if (typeof message.content === 'string') return message.content.trim();
  if (Array.isArray(message.content)) {
    return message.content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part.text === 'string') return part.text;
        return '';
      })
      .join('')
      .trim();
  }
  return '';
}

async function safeReadJsonResponse(response, providerLabel) {
  const rawBody = await response.text();
  if (!rawBody || !rawBody.trim()) {
    const err = new Error(`${providerLabel} trả về phản hồi rỗng.`);
    err.isRetryable = true;
    throw err;
  }
  try {
    return JSON.parse(rawBody);
  } catch (_) {
    const err = new Error(`${providerLabel} trả về dữ liệu không phải JSON hợp lệ: ${rawBody.slice(0, 180)}`);
    err.isRetryable = true;
    throw err;
  }
}

/**
 * Fetch wrapper with per-request timeout + external AbortSignal propagation.
 */
async function fetchWithTimeout(url, options = {}, externalSignal = null, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw createAbortError();
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (timedOut) {
      const timeoutErr = new Error(`Hết thời gian chờ phản hồi AI (${Math.round(timeoutMs / 1000)}s).`);
      timeoutErr.isRetryable = true;
      throw timeoutErr;
    }
    if (externalSignal && externalSignal.aborted) {
      throw createAbortError();
    }
    const wrapped = err instanceof Error ? err : new Error(String(err || 'Lỗi kết nối mạng khi gọi AI.'));
    wrapped.isRetryable = true;
    throw wrapped;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

function setRetryPolicy(err, response) {
  err.isRetryable = isRetryableStatus(response.status);
  const header = response.headers?.get?.('retry-after');
  if (!header) return;
  const ms = Number.isFinite(Number(header)) ? Number(header) * 1000 : Date.parse(header) - Date.now();
  if (Number.isFinite(ms) && ms > 0) err.retryAfterMs = ms;
}

function isRetryableStatus(status) {
  return status === 408 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

class AIClient {
  constructor(getConfigFn) {
    this.cooldownUntil = 0;
    this.getConfig = typeof getConfigFn === 'function' ? getConfigFn : () => ({ provider: 'demo' });
  }

  resolveModelForProfile(config, profile) {
    const cfg = config || {};
    const isGenius = profile && profile.tier === 'genius';
    if (cfg.provider === 'gemini') {
      const geniusModel = (cfg.geminiGeniusModel || '').trim();
      const baseModel = (cfg.geminiModel || 'gemini-2.5-flash').trim();
      return (isGenius && geniusModel) ? geniusModel : baseModel;
    }
    if (cfg.provider === 'openrouter') {
      const geniusModel = (cfg.openrouterGeniusModel || '').trim();
      const baseModel = (cfg.openrouterModel || 'google/gemini-2.5-flash').trim();
      return (isGenius && geniusModel) ? geniusModel : baseModel;
    }
    return 'local-mock-v1.1';
  }

  /**
   * Call configured LLM provider with thinking budget enforced by cognitive profile.
   * Applies natural short-dialogue guidance & exception handling while keeping existing JSON schema.
   * Includes exponential backoff on transient network/5xx/429/empty-response errors.
   */
  async generateJSON({ systemPrompt, userPrompt, cognitiveProfileId = 'NORMAL', overrideThinkingBudget = null, mockContext = null, signal = null }) {
    const config = this.getConfig() || { provider: 'demo' };
    const baseProfile = COGNITIVE_PROFILES[cognitiveProfileId] || COGNITIVE_PROFILES.NORMAL;
    const overrideBudget = Number(overrideThinkingBudget);
    const profile = (Number.isFinite(overrideBudget) && overrideBudget > 0)
      ? {
          ...baseProfile,
          thinkingBudget: overrideBudget,
          maxOutputTokens: Math.max(Number(baseProfile.maxOutputTokens) || 460, 860)
        }
      : baseProfile;

    const policy = resolveDialoguePolicy({
      mockContext,
      profile,
      overrideThinkingBudget,
      systemPrompt,
      userPrompt
    });

    if (config.provider === 'demo') {
      return this._runDemoMock({ profile, mockContext, policy, signal });
    }

    const effectivePrompts = augmentPromptsForDialogue({
      systemPrompt,
      userPrompt,
      policy
    });

    const executeOnce = async () => {
      if (config.provider === 'gemini') {
        return this._callGemini({
          config,
          profile,
          systemPrompt: effectivePrompts.systemPrompt,
          userPrompt: effectivePrompts.userPrompt,
          policy,
          mockContext,
          signal
        });
      }
      if (config.provider === 'openrouter') {
        return this._callOpenRouter({
          config,
          profile,
          systemPrompt: effectivePrompts.systemPrompt,
          userPrompt: effectivePrompts.userPrompt,
          policy,
          mockContext,
          signal
        });
      }
      throw new Error(`Provider không hợp lệ: ${config.provider}`);
    };

    for (let attempt = 0; ; attempt++) {
      while (this.cooldownUntil > Date.now()) {
        await sleepWithAbort(this.cooldownUntil - Date.now(), signal);
      }
      try {
        return await executeOnce();
      } catch (err) {
        if (err.name === 'AbortError' || !err.isRetryable || attempt >= 3) throw err;
        const delay = Math.max(err.retryAfterMs || 0, 1000 * 2 ** attempt);
        this.cooldownUntil = Math.max(this.cooldownUntil, Date.now() + delay);
        await sleepWithAbort(delay + Math.random() * 500, signal);
      }
    }
  }

  async testConnection(overrideConfig = null) {
    const baseCfg = this.getConfig() || {};
    const config = overrideConfig ? { ...baseCfg, ...overrideConfig } : baseCfg;
    if (config.provider === 'demo') {
      return { ok: true, message: 'Chế độ Demo Offline v1.1 đã sẵn sàng (không cần API Key).' };
    }

    const tempClient = new AIClient(() => config);
    const res = await tempClient.generateJSON({
      systemPrompt: 'Bạn là trợ lý kiểm tra kết nối. Luôn trả lời bằng JSON hợp lệ: {"status":"ok","reply":"Xin chào Quản trò!"}',
      userPrompt: 'Hãy kiểm tra kết nối và trả về JSON.',
      cognitiveProfileId: 'NORMAL'
    });
    const modelLabel = this.resolveModelForProfile(config, COGNITIVE_PROFILES.NORMAL);
    return {
      ok: true,
      message: `Kết nối thành công! (${modelLabel})`,
      sample: res.data?.reply || res.rawText.slice(0, 80)
    };
  }

  /**
   * Fetch live list of available models from OpenAI-compatible (/models) or Gemini API.
   */
  async listModels(overrideConfig = null) {
    const baseCfg = this.getConfig() || {};
    const config = overrideConfig ? { ...baseCfg, ...overrideConfig } : baseCfg;
    if (config.provider === 'demo') {
      return { ok: true, models: ['local-mock-v1.1'] };
    }

    if (config.provider === 'gemini') {
      const apiKey = (config.geminiApiKey || '').trim();
      if (!apiKey) throw new Error('Vui lòng nhập Gemini API Key trước khi tải danh sách model.');
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
      const res = await fetchWithTimeout(url, { method: 'GET' }, null, 20000);
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Không tải được danh sách Gemini models (${res.status}): ${errText.slice(0, 200)}`);
      }
      const json = await safeReadJsonResponse(res, 'Gemini API');
      const models = (json.models || [])
        .map((m) => (m.name || '').replace(/^models\//, ''))
        .filter((name) => /gemini/i.test(name))
        .sort();
      return { ok: true, models };
    }

    if (config.provider === 'openrouter') {
      const apiKey = (config.openrouterApiKey || '').trim();
      if (!apiKey) throw new Error('Vui lòng nhập API Key trước khi tải danh sách model.');
      const baseUrl = (config.openrouterBaseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
      const url = `${baseUrl}/models`;
      const res = await fetchWithTimeout(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${apiKey}` }
      }, null, 20000);
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Không tải được danh sách model (${res.status}): ${errText.slice(0, 200)}`);
      }
      const json = await safeReadJsonResponse(res, 'API');
      const models = (json.data || [])
        .map((m) => m.id)
        .filter(Boolean)
        .sort();
      return { ok: true, models };
    }

    throw new Error(`Provider không hỗ trợ tải danh sách model: ${config.provider}`);
  }

  async _callGemini({ config, profile, systemPrompt, userPrompt, policy, mockContext, signal }) {
    const apiKey = (config.geminiApiKey || '').trim();
    if (!apiKey) {
      throw new Error('Chưa nhập Gemini API Key. Hãy mở mục Cài đặt để nhập API Key hoặc chuyển sang Chế độ Demo Offline.');
    }

    const model = this.resolveModelForProfile(config, profile);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const supportsThinking = /gemini-2\.5|gemini-3|thinking/i.test(model);

    const buildBody = (withThinking) => {
      const generationConfig = {
        temperature: profile.temperature,
        maxOutputTokens: profile.maxOutputTokens + (withThinking ? profile.thinkingBudget : 0),
        responseMimeType: 'application/json'
      };
      if (withThinking) {
        generationConfig.thinkingConfig = {
          thinkingBudget: profile.thinkingBudget,
          includeThoughts: true
        };
      }
      return {
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }]
          }
        ],
        generationConfig
      };
    };

    const requestGemini = async (withThinking) => {
      const response = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildBody(withThinking))
      }, signal);

      if (!response.ok) {
        const errText = await response.text();
        if (withThinking && /thinkingConfig|thinking_config|thinkingBudget|not supported/i.test(errText)) {
          return requestGemini(false);
        }
        const err = new Error(`Gemini API lỗi (${response.status}): ${errText.slice(0, 300)}`);
        setRetryPolicy(err, response);
        throw err;
      }

      const json = await safeReadJsonResponse(response, 'Gemini API');
      if (json && json.error) {
        const code = Number(json.error.code) || 0;
        const statusStr = String(json.error.status || '');
        const err = new Error(`Gemini API lỗi: ${json.error.message || statusStr || 'Lỗi không xác định'}`);
        err.isRetryable = isRetryableStatus(code) || /RESOURCE_EXHAUSTED|UNAVAILABLE|INTERNAL|DEADLINE_EXCEEDED/i.test(statusStr);
        throw err;
      }

      const candidate = json.candidates && json.candidates[0];
      const parts = (candidate && candidate.content && candidate.content.parts) || [];

      let modelThought = '';
      let outputText = '';

      for (const part of parts) {
        if (part.thought) {
          modelThought += (part.text || '');
        } else if (part.text) {
          outputText += part.text;
        }
      }

      const trimmedOutput = outputText.trim();
      const finishReason = candidate && candidate.finishReason ? String(candidate.finishReason) : '';
      const blockReason = json.promptFeedback && json.promptFeedback.blockReason ? String(json.promptFeedback.blockReason) : '';

      if (!trimmedOutput) {
        if (withThinking && finishReason === 'MAX_TOKENS') {
          return requestGemini(false);
        }
        if (blockReason || /^(?:SAFETY|PROHIBITED_CONTENT|BLOCKLIST|RECITATION)$/i.test(finishReason)) {
          throw new Error(`Gemini chặn phản hồi do bộ lọc an toàn (${blockReason || finishReason}). Hãy thử lại hoặc đổi model.`);
        }
        const emptyErr = new Error('Gemini trả về phản hồi rỗng.');
        emptyErr.isRetryable = true;
        throw emptyErr;
      }

      return { json, modelThought: modelThought.trim(), outputText: trimmedOutput };
    };

    const { json, modelThought, outputText } = await requestGemini(supportsThinking);
    const parsed = shapeDialogueData(extractJson(outputText), { policy, mockContext });
    const { thought, thoughtDetail } = normalizeThought(parsed, modelThought);

    return {
      data: parsed,
      rawText: outputText,
      thought,
      thoughtDetail,
      nativeThought: modelThought,
      modelUsed: model,
      usage: normalizeUsage(json.usageMetadata, 'gemini')
    };
  }

  async _callOpenRouter({ config, profile, systemPrompt, userPrompt, policy, mockContext, signal }) {
    const apiKey = (config.openrouterApiKey || '').trim();
    if (!apiKey) {
      throw new Error('Chưa nhập API Key. Hãy mở mục Cài đặt để nhập API Key hoặc chuyển sang Chế độ Demo Offline.');
    }

    const baseUrl = (config.openrouterBaseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
    const model = this.resolveModelForProfile(config, profile);
    const url = `${baseUrl}/chat/completions`;

    const body = {
      model,
      temperature: profile.temperature,
      max_tokens: profile.maxOutputTokens,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    };

    if (profile.thinkingBudget >= 1024 && /openrouter\.ai/i.test(baseUrl)) {
      body.reasoning = { max_tokens: profile.thinkingBudget };
    }

    let response = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'HTTP-Referer': 'https://ai-ma-soi.local',
        'X-Title': 'AI Ma Soi v1.1'
      },
      body: JSON.stringify(body)
    }, signal);

    if (!response.ok) {
      const errText = await response.text();
      if (/response_format|reasoning|max_tokens/i.test(errText)) {
        delete body.response_format;
        delete body.reasoning;
        response = await fetchWithTimeout(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
          },
          body: JSON.stringify(body)
        }, signal);
      } else {
        const err = new Error(`API lỗi (${response.status}): ${errText.slice(0, 300)}`);
        setRetryPolicy(err, response);
        throw err;
      }
    }

    if (!response.ok) {
      const errText = await response.text();
      const err = new Error(`API lỗi (${response.status}): ${errText.slice(0, 300)}`);
      setRetryPolicy(err, response);
      throw err;
    }

    const json = await safeReadJsonResponse(response, 'API');
    if (json && json.error) {
      const code = Number(json.error.code) || 0;
      const errMsg = typeof json.error === 'string' ? json.error : (json.error.message || 'Lỗi từ API');
      const err = new Error(`API lỗi: ${String(errMsg).slice(0, 300)}`);
      err.isRetryable = isRetryableStatus(code) || /rate limit|overloaded|timeout|temporarily|upstream|bad gateway/i.test(String(errMsg));
      throw err;
    }

    const choice = json.choices && json.choices[0];
    const message = choice && choice.message ? choice.message : {};
    const outputText = extractOpenRouterContent(message);
    const nativeThought = (typeof message.reasoning === 'string'
      ? message.reasoning
      : (typeof message.reasoning_content === 'string' ? message.reasoning_content : '')
    ).trim();

    if (!outputText && !nativeThought) {
      const emptyErr = new Error('API trả về phản hồi rỗng.');
      emptyErr.isRetryable = true;
      throw emptyErr;
    }

    const parsed = shapeDialogueData(extractJson(outputText), { policy, mockContext });
    const { thought, thoughtDetail } = normalizeThought(parsed, nativeThought);

    return {
      data: parsed,
      rawText: outputText,
      thought,
      thoughtDetail,
      nativeThought,
      modelUsed: model,
      usage: normalizeUsage(json.usage, 'openrouter')
    };
  }

  /**
   * Built-in Offline Demo Mode v1.1 (Death Game Edition)
   * Everyday lines stay crisp/natural (~6–18 Vietnamese words), while deductions &
   * high-stakes moments (Evening debates, role claims, GM interventions, duels,
   * defense, last words, hunter shot, post-game) keep full depth.
   */
  async _runDemoMock({ profile, mockContext, policy, signal = null }) {
    await sleepWithAbort(380, signal);
    const ctx = mockContext || {};
    const aliveOthers = (ctx.alivePlayers || []).filter((p) => p.name !== ctx.playerName);
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const target = aliveOthers.length > 0 ? pick(aliveOthers).name : ctx.playerName || 'Minh';
    const usage = { promptTokens: 280, completionTokens: 110, totalTokens: 390 };

    const wrap = (data) => {
      const shaped = shapeDialogueData({ ...data }, { policy, mockContext: ctx });
      const { thought, thoughtDetail } = normalizeThought(shaped, '');
      return { data: shaped, rawText: '', thought, thoughtDetail, nativeThought: '', modelUsed: 'local-mock-v1.1', usage };
    };

    if (ctx.type === 'PRE_GAME_SPEECH') {
      if (ctx.gmIntervention) {
        return wrap({
          thought: {
            emotion: 'Tim đập dồn dập, vừa sợ hãi vừa cảnh giác cao độ trước giọng nói bí ẩn.',
            analysis: `Kẻ đứng sau màn hình vừa lên tiếng: "${ctx.gmIntervention.slice(0, 60)}". Hắn đang kiểm soát hoàn toàn nơi này, chọc giận hắn lúc này quá nguy hiểm.`,
            intent: 'Phản hồi trực tiếp kẻ tổ chức để thăm dò mục đích bắt cóc.'
          },
          speech: 'Khoan đã! Ông là ai, bắt cóc cả nhóm chúng tôi vào đây làm gì? Muốn tiền hay muốn gì thì nói thẳng ra đi!',
          suspect: ''
        });
      }
      if (profile.id === 'L_STYLE') {
        return wrap({
          thought: {
            emotion: 'Căng thẳng nhưng cố ép nhịp thở chậm lại để giữ tỉnh táo.',
            analysis: 'Tất cả đều bị đưa vào khu cơ sở kín này mà không có dấu vết quen biết nhau. Kẻ tổ chức chắc chắn sắp áp đặt một luật chơi nào đó.',
            intent: 'Giữ khoảng cách, quan sát ai đang hoảng loạn thật và ai bình tĩnh bất thường.'
          },
          speech: pick([
            'Mọi người bình tĩnh lại. Có ai nhớ mình bất tỉnh lúc mấy giờ không?',
            'Đừng hoảng loạn vội. Ai nhìn thấy người đưa mình vào đây không?'
          ]),
          suspect: ''
        });
      }
      if (profile.id === 'SENKU_STYLE') {
        return wrap({
          thought: {
            emotion: 'Ép cơn sốc xuống, quét nhanh căn phòng tìm lối thoát và dữ kiện.',
            analysis: 'Cửa khóa kín và không có sóng điện thoại. Hoảng loạn lúc này chỉ lãng phí thời gian trước khi kẻ đứng sau ra mặt.',
            intent: 'Thu thập mốc thời gian bị bắt cóc từ những người khác.'
          },
          speech: pick([
            'La hét vô ích thôi. Kiểm tra cửa rồi đối chiếu giờ bị bắt cóc đi.',
            'Cắt sóng điện thoại rồi. Thử xem xung quanh có manh mối gì không đã.'
          ]),
          suspect: ''
        });
      }
      if (profile.id === 'FANG_YUAN') {
        return wrap({
          thought: {
            emotion: 'Tâm cảnh bình lặng, lặng lẽ đánh giá tâm tính từng người trong phòng.',
            analysis: 'Chưa biết luật lệ và mục đích của kẻ chủ mưu. Để người khác bộc lộ cảm xúc trước luôn có lợi hơn.',
            intent: 'Giữ vẻ điềm tĩnh, quan sát phản ứng đám đông.'
          },
          speech: pick([
            'Ồn ào chẳng ích gì. Cứ im lặng xem kẻ đứng sau muốn gì đã.',
            'Chưa rõ tình hình mà đã hoảng loạn thì chỉ tự lộ điểm yếu thôi.'
          ]),
          suspect: ''
        });
      }
      if (profile.id === 'ZHUO_FAN') {
        return wrap({
          thought: {
            emotion: 'Khóe môi khẽ nhếch — đám người này vừa tỉnh dậy đã tự loạn rồi.',
            analysis: 'Bị nhốt chung một chỗ với người lạ, kẻ khôn ngoan sẽ đọc vị trước khi hành động.',
            intent: 'Buông một câu lạnh nhạt để xem ai dễ bị kích động nhất.'
          },
          speech: pick([
            'Bị nhốt cùng người lạ mà vẫn cãi nhau được à? Thú vị thật đấy.',
            'Khóc lóc đâu có mở được cửa. Để xem ai mới là kẻ chủ mưu.'
          ]),
          suspect: ''
        });
      }
      const panicLines = [
        'Cửa khóa chặt rồi, điện thoại cũng mất sóng... ai nhốt mình vào đây vậy?!',
        'Này, mấy người là ai thế? Nếu bắt cóc nhầm thì thả tôi về đi!',
        'Đầu đau quá... nãy tôi còn đang về nhà mà, chuyện gì xảy ra vậy?',
        'Sao ở đây im ắng đáng sợ thế? Có ai biết đây là đâu không?'
      ];
      return wrap({
        thought: {
          emotion: 'Hoảng loạn tột độ, tay run, đầu óc rối bời vì không hiểu chuyện gì xảy ra.',
          analysis: 'Mình bị đánh thuốc mê rồi ném vào đây cùng toàn người xa lạ. Không biết ai là đồng bọn của kẻ bắt cóc.',
          intent: 'Hỏi dồn xem có ai biết manh mối gì không và tránh để lộ điểm yếu.'
        },
        speech: pick(panicLines),
        suspect: ''
      });
    }

    if (ctx.type === 'DAY_SPEECH') {
      const isEvening = ctx.timeSlot === 'EVENING';
      const possibleClaim = Math.random() < (isEvening ? 0.2 : 0.1) ? pick(['GUARD', 'WITCH', 'VILLAGER']) : '';
      const claimLine = possibleClaim === 'GUARD'
        ? ' Nói thẳng luôn: tôi chính là Bảo vệ, đêm qua tôi đã bảo vệ đúng người!'
        : possibleClaim === 'WITCH'
          ? ' Tôi không giấu nữa, tôi là Phù thủy và tôi vẫn còn thuốc trong tay!'
          : '';

      const canAutoWhisper = (Number(ctx.dayNumber) || 0) >= 2 && aliveOthers.length > 0 && Math.random() < 0.15;
      const whisperPool = aliveOthers.filter((p) => p.name !== target);
      const whisperPartner = canAutoWhisper
        ? (whisperPool.length > 0 ? pick(whisperPool).name : pick(aliveOthers).name)
        : '';
      const autoWhisperFields = whisperPartner
        ? {
            autoWhisperTo: whisperPartner,
            autoWhisperMsg: `Này ${whisperPartner}, nói nhỏ nhé — lát để ý phiếu của ${target}, tôi thấy hơi lạ.`
          }
        : { autoWhisperTo: '', autoWhisperMsg: '' };

      const roomName = ctx.roomName || 'Phòng Sảnh';
      const roomPrefix = ctx.roomName ? `Ở ${ctx.roomName} lúc này, ` : '';
      const roomMates = Array.isArray(ctx.roomMates) && ctx.roomMates.length > 0 ? ctx.roomMates : null;
      const localTarget = roomMates ? pick(roomMates) : target;

      if (ctx.gmIntervention) {
        return wrap({
          thought: {
            emotion: 'Lạnh sống lưng khi kẻ tổ chức bất ngờ xen ngang vào cuộc thảo luận.',
            analysis: `Thông điệp của Quản trò ("${ctx.gmIntervention.slice(0, 50)}") đang trực tiếp gây áp lực lên cả phòng. Phải trả lời ngay kẻo bị nhắm tới.`,
            intent: 'Đáp lại Quản trò đúng trọng tâm và tranh thủ quan sát thái độ của người khác.'
          },
          speech: `Tôi nghe rõ rồi, Quản trò... Ép chúng tôi chỉ mặt nhau khi ai cũng sợ chết thật quá tàn nhẫn. Cá nhân tôi đang thấy ${localTarget} có biểu hiện đáng ngờ nhất.`,
          suspect: localTarget,
          mindNote: `Quản trò gây áp lực; cần để mắt tới phản ứng của ${localTarget}.`,
          ownStrategy: `Giữ bình tĩnh trước Quản trò và theo dõi sát ${localTarget}.`,
          claimedRole: '',
          autoWhisperTo: '',
          autoWhisperMsg: ''
        });
      }

      // High-stakes / Deduction mode during EVENING Hall tribunal or active role claim
      const useLongDeduction = isEvening || Boolean(possibleClaim);

      if (profile.id === 'L_STYLE') {
        const speech = useLongDeduction
          ? `${roomPrefix}${localTarget}, xác suất bạn đang che giấu điều gì đó vừa tăng thêm ít nhất 20%. Nếu bạn thực sự trong sạch, bạn giải thích sao về lịch trình di chuyển và câu trả lời né tránh vừa rồi?${claimLine}`
          : pick([
              `${localTarget}, phản ứng vừa rồi của bạn chậm hơn bình thường một nhịp đấy.`,
              `Xác suất ${localTarget} đang giấu gì đó vừa tăng lên, nói rõ thêm đi.`,
              `Nãy giờ ở ${roomName}, tôi thấy ${localTarget} cứ cố tránh ánh mắt mọi người.`
            ]);
        return wrap({
          thought: {
            emotion: 'Lạnh lùng, tập trung cao độ.',
            analysis: `${localTarget} phản ứng hơi chậm ở điểm nhạy cảm và cố đẩy sự chú ý sang chuyện khác. Xác suất ${localTarget} là kẻ đang giấu vai trò vừa tăng lên 42%.`,
            intent: `Tung một câu hỏi trực diện để ép ${localTarget} tự bộc lộ mâu thuẫn trong lịch trình và lời khai.`
          },
          speech,
          suspect: localTarget,
          mindNote: `${localTarget} có dấu hiệu né tránh câu hỏi trực diện về lịch trình đi lại.`,
          ownStrategy: `Ép ${localTarget} vào thế phải giải trình để lộ sơ hở logic.`,
          claimedRole: possibleClaim,
          ...autoWhisperFields
        });
      }
      if (profile.id === 'SENKU_STYLE') {
        const speech = useLongDeduction
          ? `${roomPrefix}hoảng loạn chỉ khiến chúng ta chết dần từng đêm thôi. Đối chiếu lại dữ kiện và lịch trình vừa rồi, ${localTarget} là mắt xích có nhiều lỗ hổng nhất. Mọi người kiểm chứng phản ứng của ${localTarget} đi.${claimLine}`
          : pick([
              `Đừng đoán mò nữa. ${localTarget}, nãy giờ bạn đã qua những phòng nào?`,
              `Phản ứng của ${localTarget} vừa rồi không khớp lắm, giải thích ngắn gọn xem.`,
              `Ở ${roomName} chưa thấy gì lạ, nhưng ${localTarget} đang im hơi lâu đấy.`
            ]);
        return wrap({
          thought: {
            emotion: 'Kiềm chế nỗi sợ, dồn toàn bộ đầu óc vào tính toán sinh tồn.',
            analysis: `Còn ${ctx.alivePlayers ? ctx.alivePlayers.length : 10} người sống. Đoán mò là tự sát — phải đối chiếu giao cắt lịch trình giữa các phòng và chốt một mục tiêu có dữ kiện rõ.`,
            intent: `Kéo cả phòng khỏi cơn hoảng loạn và dồn áp lực dữ kiện lên ${localTarget}.`
          },
          speech,
          suspect: localTarget,
          mindNote: `Cần đối chiếu lá phiếu và lịch trình di chuyển xoay quanh ${localTarget} để khoanh vùng Sói.`,
          ownStrategy: `Dẫn dắt nhóm kiểm chứng dữ kiện thay vì bỏ phiếu cảm tính.`,
          claimedRole: possibleClaim,
          ...autoWhisperFields
        });
      }
      if (profile.id === 'FANG_YUAN') {
        const speech = useLongDeduction
          ? `${roomPrefix}ai ở đây cũng chỉ muốn sống sót thôi, nhưng nếu cứ im lặng thì đêm nay lại có người chết oan. Tôi để ý thái độ và lịch trình của ${localTarget} nãy giờ rất gượng gạo — mọi người không thấy sao?${claimLine}`
          : pick([
              `Ai cũng muốn sống thôi, nhưng thái độ ${localTarget} nãy giờ hơi gượng gạo.`,
              `Vội thanh minh sớm quá lại dễ lộ sơ hở đấy, ${localTarget} thấy sao?`,
              `Trong ${roomName} lúc này, người im lặng nhất chưa chắc đã vô hại đâu.`
            ]);
        return wrap({
          thought: {
            emotion: 'Tâm cảnh bình lặng như mặt nước cổ giếng, không một gợn sóng.',
            analysis: `Mọi người đang hỗn loạn vì sợ chết. Đẩy mũi nhọn dư luận sang ${localTarget} lúc này vừa bảo toàn bản thân vừa khiến đám đông tự lộ bài.`,
            intent: `Dùng vẻ ngoài bình tĩnh, khách quan để mượn tay người khác dồn ép ${localTarget}.`
          },
          speech,
          suspect: localTarget,
          mindNote: `Tận dụng tâm lý bất an của nhóm để kiểm soát hướng nghi ngờ về phía ${localTarget}.`,
          ownStrategy: `Ẩn mình phía sau dư luận, mượn đao giết người và giữ lợi ích sinh tồn tối thượng.`,
          claimedRole: possibleClaim,
          ...autoWhisperFields
        });
      }
      if (profile.id === 'ZHUO_FAN') {
        const speech = useLongDeduction
          ? `${roomPrefix}tôi vốn chẳng muốn đắc tội với ai, nhưng nghe ${localTarget} biện minh nãy giờ mà thấy buồn cười quá. Nếu không có tật giật mình thì việc gì phải vội thanh minh và né câu hỏi về lịch trình như vậy?${claimLine}`
          : pick([
              `Nghe ${localTarget} nói mà buồn cười thật, không có tật sao phải vội thế?`,
              `Ánh mắt ${localTarget} vừa đảo đi hơi nhanh đấy, đang tính giấu chuyện gì à?`,
              `Chưa ai gọi tên mà ${localTarget} đã giật mình rồi, thú vị thật đấy.`
            ]);
        return wrap({
          thought: {
            emotion: 'Khóe môi nhếch nhẹ trong tâm trí — lũ người này vẫn quá dễ bị dắt mũi.',
            analysis: `${localTarget} đang lộ sơ hở vì nóng vội. Chỉ cần châm thêm một mồi lửa nhỏ là bọn họ sẽ tự cắn xé nhau mà không cần mình ra mặt quá sớm.`,
            intent: `Giả vờ nhắc khéo nhưng thực chất gài bẫy kéo sự chú ý của cả phòng vào ${localTarget}.`
          },
          speech,
          suspect: localTarget,
          mindNote: `Kích cái tôi của ${localTarget} để xem ai vội vàng nhảy vào bênh vực.`,
          ownStrategy: `Giả heo ăn hổ, giật dây đám đông đấu đá để thu ngư ông đắc lợi.`,
          claimedRole: possibleClaim,
          ...autoWhisperFields
        });
      }

      const normalSpeech = possibleClaim
        ? `Tôi không muốn chết oan đâu, nhưng ${localTarget} nãy giờ rất đáng ngờ.${claimLine}`
        : isEvening
          ? pick([
              `Tới giờ bỏ phiếu rồi, tôi thấy ${localTarget} nãy giờ rất đáng ngờ. Nếu chọn sai hôm nay đêm nay lại có người chết oan mất!`,
              `Thật sự tôi thấy ${localTarget} nãy giờ nói chuyện rất gượng gạo, mọi người nghĩ sao?`
            ])
          : pick([
              `Thật sự tôi thấy ${localTarget} nãy giờ nói chuyện hơi lạ, mọi người thấy sao?`,
              `Tôi không chắc đâu, nhưng nhìn ${localTarget} cứ căng thẳng kiểu gì ấy.`,
              `Nãy ở ${roomName} có ai nghe thấy tiếng động lạ ngoài hành lang không?`,
              `${localTarget}, bạn nói rõ lại xem nãy giờ bạn đi cùng ai vậy?`,
              'Tôi chỉ muốn sống về nhà thôi, đừng ai giấu chuyện nữa được không?'
            ]);

      return wrap({
        thought: {
          emotion: 'Bất an, sợ bị chọn sai rồi đêm nay tới lượt mình chết.',
          analysis: `Thấy ${localTarget} nói chuyện cứ gượng gạo sao ấy, nghe không yên tâm chút nào.`,
          intent: 'Nêu nghi ngờ để xem những người khác có cùng cảm giác không.'
        },
        speech: normalSpeech,
        suspect: localTarget,
        mindNote: `Cảm thấy ${localTarget} thiếu tự nhiên, cần theo dõi thêm.`,
        ownStrategy: `Quan sát xem ai bênh vực ${localTarget} để tìm đồng minh an toàn.`,
        claimedRole: possibleClaim,
        ...autoWhisperFields
      });
    }

    if (ctx.type === 'DUEL_TURN') {
      const opp = ctx.opponentName || target;
      const turnIdx = Number(ctx.turnIndex) || 0;
      const duelLines = [
        `${opp}, đừng đánh trống lảng nữa! Nãy giờ bạn cứ đẩy nghi ngờ sang người khác nhưng bản thân bạn lại chưa từng đưa ra một bằng chứng nào rõ ràng. Bạn đang che giấu điều gì?`,
        `Nực cười thật đấy ${opp}! Bạn lấy quyền gì quy chụp tôi trong khi chính bạn là người im lặng quan sát chờ người khác tự cắn nhau? Mọi người nhìn xem ai mới là kẻ đang run!`,
        `Nếu bạn trong sạch thật thì nhìn thẳng vào câu hỏi của tôi đi ${opp}: tại sao lập luận của bạn vừa mâu thuẫn với chính câu bạn nói lúc đầu?`,
        `Tôi nói hết những gì cần nói rồi. Ai còn tỉnh táo trong phòng này đều thấy ${opp} đang cố ép tôi lên giá treo cổ để dọn đường cho đêm nay!`
      ];
      return wrap({
        thought: {
          emotion: 'Tim đập dồn dập, adrenaline tăng vọt trong cuộc đấu khẩu tay đôi.',
          analysis: `Phải giữ thế chủ động trước ${opp} để thuyết phục những người xung quanh nghiêng về phía mình.`,
          intent: `Áp đảo ${opp} bằng câu hỏi trực diện và giữ niềm tin của đám đông.`
        },
        speech: duelLines[turnIdx % duelLines.length],
        duelLean: turnIdx % 2 === 0 ? 12 : -8
      });
    }

    if (ctx.type === 'DEFENSE_SPEECH') {
      return wrap({
        thought: {
          emotion: 'Tuyệt vọng xen lẫn tức giận vì sắp bị đưa lên giá treo cổ.',
          analysis: 'Nếu không thuyết phục được ít nhất 2 người đổi ý ngay lúc này, mình sẽ chết thật.',
          intent: 'Dùng lý lẽ sinh tồn mạnh nhất để lật ngược tình thế.'
        },
        speech: 'Khoan đã! Mấy người đang mắc bẫy của Ma Sói đấy! Treo cổ tôi hôm nay là mất oan một người phe Dân, đêm nay nó lại giết thêm một người nữa thì tất cả chết chùm!',
        suspect: target
      });
    }

    if (ctx.type === 'WHISPER_SEND') {
      const recip = ctx.recipientName || target;
      return wrap({
        thought: {
          emotion: 'Cảnh giác, hạ giọng hết mức sợ người khác để ý.',
          analysis: `Cần kéo ${recip} về phe mình để thăm dò thông tin và tạo đồng minh.`,
          intent: 'Thiết lập liên minh ngầm trước khi tới giờ bỏ phiếu.'
        },
        message: `Này ${recip}, nói nhỏ thôi — bạn đang nghi ai nhất, chúng ta bắt tay không?`
      });
    }

    if (ctx.type === 'WHISPER_REPLY') {
      const sender = ctx.senderName || target;
      return wrap({
        thought: {
          emotion: 'Vừa bất ngờ vừa dè chừng lời đề nghị bắt tay.',
          analysis: `${sender} chủ động thì thầm có thể là muốn hợp tác thật, hoặc đang giăng bẫy dò vai trò của mình.`,
          intent: 'Đáp lại vừa đủ để giữ kênh liên lạc nhưng không lộ bài.'
        },
        message: `Nghe rồi ${sender}, tôi cũng đang để ý ${target}, lát xem họ vote sao.`
      });
    }

    if (ctx.type === 'POST_GAME_INTERVIEW') {
      return wrap({
        thought: {
          emotion: 'Nhẹ nhõm xen lẫn bất ngờ khi toàn bộ sự thật được phơi bày.',
          analysis: 'Nhìn lại cả ván, những khoảnh khắc im lặng và lá phiếu quyết định mới thấy rõ ai đã diễn sâu nhất.',
          intent: 'Chia sẻ cảm nhận thật lòng sau khi ván sinh tử khép lại.'
        },
        speech: 'Thật sự không ngờ mọi chuyện lại diễn biến như vậy! Khoảnh khắc căng thẳng nhất với tôi là lúc cả phòng bắt đầu nghi kỵ lẫn nhau — chỉ cần lệch 1 phiếu thôi là kết cục đã khác hoàn toàn rồi.'
      });
    }

    if (ctx.type === 'LAST_WORDS') {
      return wrap({
        thought: {
          emotion: 'Bàng hoàng, cay đắng trước cái chết cận kề.',
          analysis: 'Không còn đường lui nữa, chỉ có thể để lại lời cảnh báo cuối cùng.',
          intent: 'Chỉ ra người mình nghi ngờ nhất để những người sống sót tự gánh hậu quả.'
        },
        speech: `Mấy người đã chọn sai rồi... Nếu ngày mai tôi chết, hãy nhìn thật kỹ vào ${target}. Đừng để hắn dắt mũi thêm nữa!`
      });
    }

    if (ctx.type === 'DAY_VOTE') {
      return wrap({
        thought: {
          emotion: profile.id === 'NORMAL' ? 'Run tay khi phải viết tên một người vào lá phiếu tử thần.' : 'Bình tĩnh, chấp nhận rủi ro có tính toán.',
          analysis: `So sánh thái độ nãy giờ, ${target} là mục tiêu hợp lý nhất để bỏ phiếu hôm nay.`,
          intent: `Loại bỏ mối đe dọa lớn nhất (${target}) để tăng cơ hội sống sót.`
        },
        target,
        reason: `Lập luận và phản ứng của ${target} hôm nay có nhiều điểm bất ổn nhất.`
      });
    }

    if (ctx.type === 'NIGHT_GUARD') {
      const allowed = (ctx.allowedTargets || []).filter(Boolean);
      const chosen = allowed.length > 0 ? pick(allowed) : target;
      return wrap({
        thought: {
          emotion: 'Căng thẳng trong bóng tối, gánh nặng sinh mạng người khác trên vai.',
          analysis: `Ma Sói có khả năng cao sẽ nhắm vào ${chosen} vì người này gây áp lực lớn ban ngày.`,
          intent: `Chặn đòn sát hại đêm nay để giữ lợi thế quân số.`
        },
        target: chosen,
        messageToGm: `Quản trò, đêm nay tôi chọn bảo vệ ${chosen}.`
      });
    }

    if (ctx.type === 'NIGHT_WEREWOLF') {
      const framePool = aliveOthers.filter((p) => p.name !== target);
      const frameCandidate = framePool.length > 0 ? pick(framePool).name : target;
      const fakeClues = [
        `Một mẩu giấy ghi vội tên viết tắt giống ${frameCandidate} rơi gần cửa phòng.`,
        'Mùi hóa chất tẩy rửa nồng nặc vương lại như thể hung thủ vừa chạy từ Phòng Y tế sang.',
        'Một chiếc khuy áo bị giật đứt nằm sát lối thông sang Kho Tiếp tế.'
      ];
      return wrap({
        thought: {
          emotion: 'Lạnh lẽo, quyết tuyệt vì nếu không giết thì chính mình sẽ chết.',
          analysis: `${target} là mối nguy hiểm cho mình vào ngày mai và ít khả năng được Bảo vệ chọn. Ngày mai sẽ hướng nghi ngờ sang ${frameCandidate}.`,
          intent: `Khử ${target} trong đêm để bẻ gãy phe Dân và gài manh mối giả đổ tội cho ${frameCandidate}.`
        },
        target,
        frameTarget: frameCandidate,
        framePlan: `Sáng mai xoáy vào việc ${frameCandidate} từng tranh cãi với ${target} để đổ tội.`,
        plantedClue: pick(fakeClues),
        messageToGm: `Quản trò, đêm nay tôi chọn thủ tiêu ${target} và cố tình để lại manh mối giả tại hiện trường.`
      });
    }

    if (ctx.type === 'NIGHT_SEER') {
      return wrap({
        thought: {
          emotion: 'Căng thẳng nhưng tập trung tuyệt đối vào trực giác soi chiếu trong bóng tối.',
          analysis: `Cần xác minh chắc chắn ${target} có phải Ma Sói hay không để sáng mai có căn cứ dẫn dắt phòng.`,
          intent: `Soi thân phận thật của ${target} đêm nay.`
        },
        target,
        seerTarget: target,
        messageToGm: `Quản trò, đêm nay tôi dùng năng lực Tiên tri để soi ${target}.`
      });
    }

    if (ctx.type === 'HUNTER_SHOT') {
      return wrap({
        thought: {
          emotion: 'Máu sôi lên trước khoảnh khắc cận tử — nếu ta phải chết, kẻ khả nghi nhất cũng phải xuống mồ cùng ta!',
          analysis: `Trong số những người còn sống, ${target} là kẻ có hành vi đáng ngờ nhất. Không còn đường lui nữa.`,
          intent: `Nổ phát súng cuối cùng kéo ${target} chết cùng.`
        },
        target,
        hunterTarget: target,
        speech: `Khoan đã! Trước khi chết, tôi còn một viên đạn cuối cùng — ${target}, mày đừng hòng thoát tội, đi cùng tao đi!`
      });
    }

    if (ctx.type === 'NIGHT_WITCH') {
      const victim = ctx.bittenTarget;
      const useHeal = Boolean(ctx.hasHeal && victim && Math.random() < 0.7);
      const usePoison = !useHeal && Boolean(ctx.hasPoison && ctx.dayNumber >= 2 && Math.random() < 0.45);
      const poisonTarget = usePoison ? target : null;
      let messageToGm = 'Quản trò, đêm nay tôi giữ nguyên thuốc, không dùng bình nào.';
      if (useHeal) {
        messageToGm = `Quản trò, tôi dùng bình Cứu cho ${victim} đêm nay.`;
      } else if (usePoison && poisonTarget) {
        messageToGm = `Quản trò, tôi không cứu ai, nhưng tôi dùng bình Độc lên ${poisonTarget}.`;
      }
      return wrap({
        thought: {
          emotion: 'Đắn đo trước quyền sinh sát nằm gọn trong hai lọ thuốc.',
          analysis: useHeal ? `Cứu ${victim} đêm nay giúp giữ lại đồng minh quan trọng.` : usePoison ? `Dùng độc lên ${poisonTarget} để chủ động loại mối nghi lớn.` : 'Nên giữ thuốc cho thời điểm sống còn hơn.',
          intent: 'Tối ưu hóa hai bình thuốc duy nhất.'
        },
        useHeal,
        usePoison,
        poisonTarget,
        messageToGm
      });
    }

    return wrap({ status: 'ok', reply: 'Demo OK' });
  }
}

module.exports = {
  AIClient,
  extractJson,
  normalizeThought,
  normalizeUsage,
  countVietnameseWords,
  resolveDialoguePolicy,
  augmentPromptsForDialogue,
  isLongSpeechException,
  condenseOrdinaryDialogue,
  shapeDialogueData
};
