'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  AIClient,
  extractJson,
  normalizeThought,
  countVietnameseWords,
  resolveDialoguePolicy,
  augmentPromptsForDialogue,
  isLongSpeechException,
  condenseOrdinaryDialogue,
  shapeDialogueData
} = require('../src/main/aiClient');
const { loadPersonaPacks, buildPersonaPromptBlock } = require('../src/main/personaLoader');
const { COGNITIVE_PROFILES } = require('../src/shared/constants');

async function runDialogueTests() {
  console.log('=== Running Focused AI Dialogue & Exception Handling Tests ===');

  // 1. Vietnamese word counter ignores standalone punctuation
  assert.strictEqual(countVietnameseWords('Minh nãy giờ sao im thế?'), 6);
  assert.strictEqual(countVietnameseWords('Này Linh, nói nhỏ thôi — bạn đang nghi ai nhất, bắt tay không?'), 13);
  assert.strictEqual(countVietnameseWords(''), 0);
  console.log('✓ 1. Vietnamese word counting verified');

  // 2. Robust JSON parsing: // comments, trailing commas, unescaped newlines, prose with stray braces, truncated JSON
  const commentedJson = `{
    "thought": {
      "emotion": "Cảnh giác",
      "analysis": "URL mẫu https://example.com // vẫn giữ nguyên trong chuỗi",
      "intent": "Hỏi ngắn"
    },
    "speech": "Minh nãy giờ đứng ở phòng nào thế?", // comment giống prompt
    "claimedRole": "",
  }`;
  const parsedCommented = extractJson(commentedJson);
  assert.ok(parsedCommented, 'JSON with // comments and trailing comma must parse');
  assert.strictEqual(parsedCommented.speech, 'Minh nãy giờ đứng ở phòng nào thế?');
  assert.ok(parsedCommented.thought.analysis.includes('https://example.com // vẫn giữ nguyên'));

  const multilineStringJson = '{\n"speech": "Dòng một\nDòng hai",\n"suspect": "Khánh"\n}';
  const parsedMultiline = extractJson(multilineStringJson);
  assert.ok(parsedMultiline && parsedMultiline.suspect === 'Khánh', 'Unescaped newline in JSON string must parse');

  const proseWithBraces = 'Lưu ý {không phải json} trước đó. Kết quả: {"speech":"Ổn mà, đừng lo.","suspect":""}';
  const parsedBalanced = extractJson(proseWithBraces);
  assert.strictEqual(parsedBalanced.speech, 'Ổn mà, đừng lo.');

  const truncatedJson = '{"thought":{"emotion":"Sợ","analysis":"Rất căng","intent":"Hỏi"},"speech":"Khoan đã, cửa phòng này bị khóa ngoài rồi à?","mindNote":"Chưa xong';
  const parsedTruncated = extractJson(truncatedJson);
  assert.ok(parsedTruncated, 'Truncated JSON must be repaired/salvaged');
  assert.strictEqual(parsedTruncated.speech, 'Khoan đã, cửa phòng này bị khóa ngoài rồi à?');
  assert.strictEqual(parsedTruncated.thought.emotion, 'Sợ');

  assert.strictEqual(extractJson('Đây chỉ là văn bản bình thường không có JSON.'), null);
  assert.strictEqual(extractJson('[1, 2, 3]'), null);
  assert.deepStrictEqual(extractJson('[{"speech":"Xin chào"}]'), { speech: 'Xin chào' });
  console.log('✓ 2. Malformed/commented/trailing-comma/truncated JSON recovery verified');

  // 3. Policy classification across everyday, whisper, flex, high-stakes, and non-dialogue turns
  assert.strictEqual(resolveDialoguePolicy({ mockContext: { type: 'PRE_GAME_SPEECH' } }).mode, 'EVERYDAY');
  assert.strictEqual(resolveDialoguePolicy({ mockContext: { type: 'PRE_GAME_SPEECH', gmIntervention: 'Im lặng!' } }).mode, 'HIGH_STAKES_FLEX');
  assert.strictEqual(resolveDialoguePolicy({ mockContext: { type: 'DAY_SPEECH', timeSlot: 'MORNING' } }).mode, 'EVERYDAY');
  assert.strictEqual(resolveDialoguePolicy({ mockContext: { type: 'DAY_SPEECH', timeSlot: 'EVENING' } }).mode, 'DAY_FLEX');
  assert.strictEqual(resolveDialoguePolicy({ mockContext: { type: 'DAY_SPEECH', timeSlot: 'NOON', gmIntervention: 'Trả lời đi' } }).mode, 'DAY_FLEX');
  assert.strictEqual(resolveDialoguePolicy({ mockContext: { type: 'WHISPER_SEND' } }).mode, 'WHISPER');
  assert.strictEqual(resolveDialoguePolicy({ mockContext: { type: 'WHISPER_REPLY' } }).mode, 'WHISPER');
  for (const hs of ['DUEL_TURN', 'DEFENSE_SPEECH', 'LAST_WORDS', 'HUNTER_SHOT', 'POST_GAME_INTERVIEW']) {
    assert.strictEqual(resolveDialoguePolicy({ mockContext: { type: hs } }).mode, 'HIGH_STAKES');
  }
  for (const nd of ['DAY_VOTE', 'NIGHT_GUARD', 'NIGHT_WEREWOLF', 'NIGHT_SEER', 'NIGHT_WITCH']) {
    assert.strictEqual(resolveDialoguePolicy({ mockContext: { type: nd } }).mode, 'NONE');
  }
  assert.strictEqual(resolveDialoguePolicy({ mockContext: null }).mode, 'NONE');
  console.log('✓ 3. Dialogue policy classification verified');

  // 4. Prompt reconciliation removes conflicting legacy length rules for EVERYDAY/WHISPER while leaving HIGH_STAKES/NONE untouched
  const sampleSys = 'Nói ngắn gọn (1–4 câu), giàu cảm xúc thật. Phát ngôn (speech) sắc sảo (2–4 câu).';
  const sampleUser = '"speech": "Câu nói công khai trong phòng hiện tại (tự nhiên, kịch tính, 1–4 câu, không lặp lại kiểu robot)"';
  const augEveryday = augmentPromptsForDialogue({
    systemPrompt: sampleSys,
    userPrompt: sampleUser,
    policy: { mode: 'EVERYDAY' }
  });
  assert.ok(augEveryday.systemPrompt.includes('6–18 từ'), 'System prompt length hint must be reconciled for EVERYDAY');
  assert.ok(!augEveryday.userPrompt.includes('1–4 câu, không lặp lại'), 'Legacy userPrompt 1–4 câu hint must be reconciled');
  assert.ok(augEveryday.userPrompt.includes('QUY TẮC NHỊP THOẠI TỰ NHIÊN'), 'Pacing directive must be appended');
  assert.ok(augEveryday.userPrompt.includes('NGOẠI LỆ ĐƯỢC NÓI DÀI HƠN'), 'Exception rule must be explicitly stated');

  const augHighStakes = augmentPromptsForDialogue({
    systemPrompt: sampleSys,
    userPrompt: sampleUser,
    policy: { mode: 'HIGH_STAKES' }
  });
  assert.strictEqual(augHighStakes.systemPrompt, sampleSys, 'HIGH_STAKES systemPrompt must remain untouched');
  assert.strictEqual(augHighStakes.userPrompt, sampleUser, 'HIGH_STAKES userPrompt must remain untouched');
  console.log('✓ 4. Prompt reconciliation & schema preservation verified');

  // 5. Ordinary rambling speech gets condensed cleanly while deductions & high-stakes exceptions are preserved
  const everydayPolicy = { mode: 'EVERYDAY', type: 'DAY_SPEECH', field: 'speech' };

  const rambleData = shapeDialogueData({
    thought: { emotion: 'Lo lắng', analysis: 'Phân tích rất dài phải giữ nguyên 100% không bị cắt xén gì cả.', intent: 'Hỏi dò' },
    speech: 'Minh: "Tôi thấy Khánh nãy giờ cứ nhìn quanh cửa hơi lạ lắm. Thật sự ở trong phòng này tôi thấy không khí nặng nề quá, mọi người ai cũng căng thẳng và tôi chỉ muốn biết chuyện gì đang diễn ra thôi."',
    suspect: 'Khánh',
    claimedRole: '',
    autoWhisperMsg: 'Này Linh, nói nhỏ thôi — lát nữa để ý lá phiếu của Khánh nhé. Tôi thấy từ sáng tới giờ thái độ của người này rất kỳ cục và thiếu tự nhiên lắm.'
  }, { policy: everydayPolicy, mockContext: { playerName: 'Minh' } });

  assert.ok(!rambleData.speech.startsWith('Minh:'), 'Speaker prefix must be stripped');
  const speechWords = countVietnameseWords(rambleData.speech);
  assert.ok(speechWords >= 6 && speechWords <= 20, `Ordinary speech should condense into ~6-18 words (got ${speechWords}: "${rambleData.speech}")`);
  assert.strictEqual(rambleData.thought.analysis, 'Phân tích rất dài phải giữ nguyên 100% không bị cắt xén gì cả.', 'Inner thought must NEVER be truncated');
  assert.ok(countVietnameseWords(rambleData.autoWhisperMsg) <= 20, `autoWhisperMsg must condense cleanly (got: "${rambleData.autoWhisperMsg}")`);

  // Deduction exception (legacy Alibi + natural Vietnamese schedule/testimony/evidence wording) MUST be preserved in full even during MORNING!
  const legacyAlibiDeduction = 'Xác suất Minh nói dối vừa tăng lên 68% vì lịch trình Alibi của bạn ở Phòng Y tế hoàn toàn mâu thuẫn với lời khai của Linh và manh mối hiện trường sáng nay. Nếu bạn thực sự ở đó từ sáng, tại sao không ai nhìn thấy bạn đi qua hành lang?';
  assert.strictEqual(isLongSpeechException(legacyAlibiDeduction, { claimedRole: '' }, everydayPolicy), true, 'Legacy Alibi wording must still trigger deduction exception');
  assert.strictEqual(isLongSpeechException('Alibi buổi sáng của Minh hoàn toàn không khớp với giờ khóa cửa hành lang nối sang phòng ăn.', { claimedRole: '' }, everydayPolicy), true, 'Standalone legacy Alibi token must still trigger exception');

  const naturalEvidenceLine = 'Lộ trình buổi sáng của Minh ở Phòng Y tế hoàn toàn mâu thuẫn với lời khai của nhân chứng Linh và dấu vết để lại ngoài hành lang; nếu bạn ở đó thật thì ai đã mở cửa kho?';
  assert.strictEqual(isLongSpeechException(naturalEvidenceLine, { claimedRole: '' }, everydayPolicy), true,
    'Natural Vietnamese schedule/testimony/witness/trace wording must preserve substantive deductions');
  const naturalEvidenceResult = shapeDialogueData({ speech: naturalEvidenceLine, claimedRole: '' }, { policy: everydayPolicy });
  assert.strictEqual(naturalEvidenceResult.speech, naturalEvidenceLine, 'Natural Vietnamese deduction must be preserved in full!');

  for (const mode of ['EVERYDAY', 'DAY_FLEX', 'HIGH_STAKES_FLEX', 'WHISPER']) {
    const aug = augmentPromptsForDialogue({ systemPrompt: '', userPrompt: '', policy: { mode } });
    assert.ok(!/\balibi\b/i.test(aug.userPrompt), `Prompt pacing guidance (${mode}) must avoid Alibi jargon`);
    assert.ok(!/\balibi\b/i.test(aug.systemPrompt), `System prompt (${mode}) must avoid Alibi jargon`);
  }
  const deductionResult = shapeDialogueData({ speech: legacyAlibiDeduction, claimedRole: '' }, { policy: everydayPolicy });
  assert.strictEqual(deductionResult.speech, legacyAlibiDeduction, 'Substantive deduction must be preserved in full!');

  // Role claim exception MUST be preserved in full
  const roleClaimSpeech = 'Tôi không giấu nữa đâu, mọi người nghe cho kỹ nhé: tôi chính là Tiên tri và đêm qua tôi đã soi Minh, kết quả là Ma Sói thật đấy, đừng để hắn lừa cả phòng thêm một phút nào nữa!';
  const claimResult = shapeDialogueData({ speech: roleClaimSpeech, claimedRole: 'SEER' }, { policy: everydayPolicy });
  assert.strictEqual(claimResult.speech, roleClaimSpeech, 'Role claim must be preserved in full!');

  // High-stakes self-defense exception MUST be preserved in full
  const defensePolicy = { mode: 'HIGH_STAKES', type: 'DEFENSE_SPEECH', field: 'speech' };
  const defenseSpeech = 'Khoan đã! Mấy người đang mắc bẫy của Ma Sói đấy! Treo cổ tôi hôm nay là mất oan một người phe Dân, đêm nay nó lại giết thêm một người nữa thì tất cả chết chùm!';
  const defenseResult = shapeDialogueData({ speech: defenseSpeech }, { policy: defensePolicy });
  assert.strictEqual(defenseResult.speech, defenseSpeech, 'DEFENSE_SPEECH must be preserved in full!');

  // Indivisible single clause without punctuation must NOT be chopped mid-word
  const indivisible = 'Tôi thật sự cảm thấy không khí trong căn phòng kín này từ sáng tới giờ cứ lạnh lẽo kỳ lạ làm sao ấy chẳng yên tâm nổi';
  assert.strictEqual(condenseOrdinaryDialogue(indivisible), indivisible, 'Indivisible sentence must never be chopped mid-clause');
  console.log('✓ 5. Ordinary brevity condensation & deduction/high-stakes exception preservation verified');

  // 6. Demo Offline mode word-count checks across profiles (ordinary vs high-stakes)
  const demoClient = new AIClient(() => ({ provider: 'demo' }));
  const alivePlayers = [
    { name: 'Minh' }, { name: 'Linh' }, { name: 'Huy' }, { name: 'Trang' }, { name: 'L' }, { name: 'Senku' }
  ];

  for (const profileId of Object.keys(COGNITIVE_PROFILES)) {
    const pre = await demoClient.generateJSON({
      systemPrompt: '', userPrompt: '', cognitiveProfileId: profileId,
      mockContext: { type: 'PRE_GAME_SPEECH', playerName: 'Minh', alivePlayers }
    });
    const preWords = countVietnameseWords(pre.data.speech);
    assert.ok(preWords >= 6 && preWords <= 18, `Demo PRE_GAME (${profileId}) should be 6-18 words, got ${preWords}: "${pre.data.speech}"`);

    // Ordinary MORNING room turn (no claim)
    let sawOrdinary = false;
    for (let k = 0; k < 6; k++) {
      const morning = await demoClient.generateJSON({
        systemPrompt: '', userPrompt: '', cognitiveProfileId: profileId,
        mockContext: {
          type: 'DAY_SPEECH',
          playerName: 'Minh',
          alivePlayers,
          roomId: 'MEDBAY',
          roomName: 'Phòng Y tế',
          roomMates: ['Linh', 'Huy'],
          timeSlot: 'MORNING',
          dayNumber: 1
        }
      });
      if (!morning.data.claimedRole) {
        sawOrdinary = true;
        const w = countVietnameseWords(morning.data.speech);
        assert.ok(w >= 6 && w <= 18, `Demo MORNING ordinary (${profileId}) should be 6-18 words, got ${w}: "${morning.data.speech}"`);
      }
    }
    assert.ok(sawOrdinary, `Expected at least one non-claim ordinary MORNING turn for ${profileId}`);
  }

  // EVENING deduction for L_STYLE should preserve longer deduction (> 18 words)
  const eveningL = await demoClient.generateJSON({
    systemPrompt: '', userPrompt: '', cognitiveProfileId: 'L_STYLE',
    mockContext: {
      type: 'DAY_SPEECH',
      playerName: 'L',
      alivePlayers,
      roomId: 'HALL',
      roomName: 'Phòng Sảnh',
      roomMates: ['Minh', 'Linh'],
      timeSlot: 'EVENING',
      dayNumber: 2
    }
  });
  assert.ok(countVietnameseWords(eveningL.data.speech) > 18, `EVENING L_STYLE deduction should stay longer, got: "${eveningL.data.speech}"`);

  // Whispers should be concise 6–18 words
  const wspSend = await demoClient.generateJSON({
    systemPrompt: '', userPrompt: '', cognitiveProfileId: 'NORMAL',
    mockContext: { type: 'WHISPER_SEND', playerName: 'Minh', recipientName: 'Linh', alivePlayers, dayNumber: 1 }
  });
  assert.ok(countVietnameseWords(wspSend.data.message) >= 6 && countVietnameseWords(wspSend.data.message) <= 18, `WHISPER_SEND should be 6-18 words: "${wspSend.data.message}"`);

  const wspReply = await demoClient.generateJSON({
    systemPrompt: '', userPrompt: '', cognitiveProfileId: 'NORMAL',
    mockContext: { type: 'WHISPER_REPLY', playerName: 'Linh', senderName: 'Minh', alivePlayers, dayNumber: 1 }
  });
  assert.ok(countVietnameseWords(wspReply.data.message) >= 6 && countVietnameseWords(wspReply.data.message) <= 18, `WHISPER_REPLY should be 6-18 words: "${wspReply.data.message}"`);

  // DEFENSE_SPEECH & DUEL_TURN remain full-length high-stakes speech
  const defRes = await demoClient.generateJSON({
    systemPrompt: '', userPrompt: '', cognitiveProfileId: 'NORMAL',
    mockContext: { type: 'DEFENSE_SPEECH', playerName: 'Minh', alivePlayers, dayNumber: 2 }
  });
  assert.ok(countVietnameseWords(defRes.data.speech) > 20, 'DEFENSE_SPEECH must remain longer high-stakes speech');
  console.log('✓ 6. Demo Offline everyday brevity & high-stakes preservation verified');

  // 7. Live provider mock tests: OpenRouter array content, retry on HTTP 200 error payload, Gemini MAX_TOKENS thinking fallback, safety block error
  const origFetch = global.fetch;
  try {
    // 7a. OpenRouter: array-part message.content + retry on 200 error payload + prompt pacing injection
    let orAttempts = 0;
    let capturedOrBody = null;
    global.fetch = async (_url, opts) => {
      orAttempts += 1;
      capturedOrBody = JSON.parse(opts.body);
      if (orAttempts === 1) {
        return {
          ok: true,
          status: 200,
          async text() {
            return JSON.stringify({ error: { code: 502, message: 'Bad gateway upstream' } });
          }
        };
      }
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({
            choices: [{
              message: {
                content: [
                  {
                    type: 'text',
                    text: '{"thought":{"emotion":"Bình tĩnh","analysis":"Giữ phân tích đủ sâu","intent":"Hỏi ngắn"},"speech":"Tôi thấy Minh hơi lạ. Thật sự cả sáng nay ở Phòng Y tế tôi thấy mọi người cứ im ắng đến đáng sợ và tôi không biết phải tin ai nữa đâu.","suspect":"Minh"}'
                  }
                ]
              }
            }],
            usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 }
          });
        }
      };
    };

    const orClient = new AIClient(() => ({
      provider: 'openrouter',
      openrouterApiKey: 'test-key',
      openrouterModel: 'openai/gpt-4o-mini'
    }));
    const orRes = await orClient.generateJSON({
      systemPrompt: 'Nói ngắn gọn (1–4 câu), giàu cảm xúc thật.',
      userPrompt: '"speech": "Câu nói công khai trong phòng hiện tại (tự nhiên, kịch tính, 1–4 câu, không lặp lại kiểu robot)"',
      cognitiveProfileId: 'NORMAL',
      mockContext: { type: 'DAY_SPEECH', playerName: 'Linh', timeSlot: 'MORNING', dayNumber: 1 }
    });
    assert.strictEqual(orAttempts, 2, 'OpenRouter HTTP 200 retryable error payload must trigger 1 retry');
    assert.ok(capturedOrBody.messages[1].content.includes('6–18 từ'), 'OpenRouter outbound prompt must contain 6-18 word guidance');
    assert.ok(countVietnameseWords(orRes.data.speech) <= 20, `OpenRouter ordinary ramble must condense cleanly, got: "${orRes.data.speech}"`);
    assert.strictEqual(orRes.thoughtDetail.analysis, 'Giữ phân tích đủ sâu');

    const goodFetch = global.fetch;
    let rateCalls = 0;
    global.fetch = async (...args) => {
      if (++rateCalls > 2) return goodFetch(...args);
      return { ok: false, status: 429, headers: { get: () => '1' }, text: async () => 'Too many requests' };
    };
    await orClient.generateJSON({ systemPrompt: 'Test', userPrompt: 'Test' });
    assert.strictEqual(rateCalls, 3, 'Recover after two consecutive 429 responses');

    // 7b. Gemini: thinking MAX_TOKENS empty output falls back to non-thinking automatically
    let geminiCalls = 0;
    global.fetch = async (_url, opts) => {
      geminiCalls += 1;
      const body = JSON.parse(opts.body);
      if (geminiCalls === 1) {
        assert.ok(body.generationConfig.thinkingConfig, 'First Gemini 2.5 call should include thinkingConfig');
        return {
          ok: true,
          status: 200,
          async text() {
            return JSON.stringify({
              candidates: [{
                finishReason: 'MAX_TOKENS',
                content: { parts: [{ thought: true, text: 'Suy nghĩ dài...' }] }
              }]
            });
          }
        };
      }
      assert.ok(!body.generationConfig.thinkingConfig, 'Fallback Gemini call after MAX_TOKENS empty output must disable thinkingConfig');
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({
            candidates: [{
              finishReason: 'STOP',
              content: {
                parts: [{
                  text: '{"thought":{"emotion":"Căng","analysis":"Ổn","intent":"Hỏi"},"speech":"Khoan đã, nãy giờ ai rời khỏi Phòng Sảnh thế?","suspect":""}'
                }]
              }
            }],
            usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 40, totalTokenCount: 120 }
          });
        }
      };
    };

    const geminiClient = new AIClient(() => ({
      provider: 'gemini',
      geminiApiKey: 'test-gemini-key',
      geminiModel: 'gemini-2.5-flash'
    }));
    const gemRes = await geminiClient.generateJSON({
      systemPrompt: 'Test',
      userPrompt: 'Test',
      cognitiveProfileId: 'NORMAL',
      mockContext: { type: 'PRE_GAME_SPEECH', playerName: 'Minh' }
    });
    assert.strictEqual(geminiCalls, 2, 'Gemini MAX_TOKENS empty output must auto-fallback without thinking');
    assert.strictEqual(gemRes.data.speech, 'Khoan đã, nãy giờ ai rời khỏi Phòng Sảnh thế?');

    // 7c. Gemini safety block throws a clear non-retryable Vietnamese error
    let safetyCalls = 0;
    global.fetch = async () => {
      safetyCalls += 1;
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({
            promptFeedback: { blockReason: 'SAFETY' },
            candidates: []
          });
        }
      };
    };
    let safetyErr = null;
    try {
      await geminiClient.generateJSON({
        systemPrompt: 'Test',
        userPrompt: 'Test',
        cognitiveProfileId: 'NORMAL',
        mockContext: { type: 'DAY_SPEECH', playerName: 'Minh', timeSlot: 'MORNING' }
      });
    } catch (err) {
      safetyErr = err;
    }
    assert.ok(safetyErr && /bộ lọc an toàn/i.test(safetyErr.message), 'Safety block must produce clear Vietnamese error');
    assert.strictEqual(safetyCalls, 1, 'Safety block must NOT trigger redundant retry');

    // 7d. AbortSignal cancels Demo Mode immediately without throwing non-AbortError
    const ac = new AbortController();
    ac.abort();
    let abortErr = null;
    try {
      await demoClient.generateJSON({
        systemPrompt: '', userPrompt: '', cognitiveProfileId: 'NORMAL',
        mockContext: { type: 'PRE_GAME_SPEECH', playerName: 'Minh', alivePlayers },
        signal: ac.signal
      });
    } catch (err) {
      abortErr = err;
    }
    assert.ok(abortErr && abortErr.name === 'AbortError', 'Aborted demo call must reject with AbortError');
  } finally {
    global.fetch = origFetch;
  }
  console.log('✓ 7. Live provider exception handling (OpenRouter array/retry, Gemini MAX_TOKENS fallback, safety error, AbortSignal) verified');

  // 8. Persona skill packs & Demo offline speeches avoid "Alibi" jargon while retaining Vietnamese evidence semantics
  const packs = loadPersonaPacks();
  const personaIds = ['L_STYLE', 'SENKU_STYLE', 'FANG_YUAN', 'ZHUO_FAN'];
  for (const pid of personaIds) {
    assert.ok(packs[pid], `Persona pack ${pid} must load`);
    const serialized = JSON.stringify(packs[pid]);
    assert.ok(!/\balibi\b/i.test(serialized), `Persona JSON (${pid}) must not contain Alibi jargon`);
    assert.ok(/lịch trình|lời khai|manh mối|nhân chứng/i.test(serialized), `Persona JSON (${pid}) must retain Vietnamese evidence semantics`);

    const promptBlock = buildPersonaPromptBlock(pid);
    assert.ok(!/\balibi\b/i.test(promptBlock), `Compiled persona prompt block (${pid}) must not contain Alibi jargon`);

    const eveningDemo = await demoClient.generateJSON({
      systemPrompt: '', userPrompt: '', cognitiveProfileId: pid,
      mockContext: {
        type: 'DAY_SPEECH',
        playerName: packs[pid].displayName,
        alivePlayers,
        roomId: 'HALL',
        roomName: 'Phòng Sảnh',
        roomMates: ['Minh', 'Linh'],
        timeSlot: 'EVENING',
        dayNumber: 2
      }
    });
    const combinedDemo = [
      eveningDemo.data.speech,
      eveningDemo.data.mindNote,
      eveningDemo.thought
    ].join('\n');
    assert.ok(!/\balibi\b/i.test(combinedDemo), `Demo EVENING output (${pid}) must not contain Alibi jargon`);
  }

  const personaDir = path.join(__dirname, '../src/personas');
  for (const mdFile of ['fang_yuan.md', 'l.md', 'senku.md', 'zhuo_fan.md']) {
    const mdText = fs.readFileSync(path.join(personaDir, mdFile), 'utf8');
    assert.ok(!/\balibi\b/i.test(mdText), `Persona doc (${mdFile}) must not contain Alibi jargon`);
    assert.ok(/lịch trình|lời khai|manh mối|nhân chứng/i.test(mdText), `Persona doc (${mdFile}) must retain Vietnamese evidence semantics`);
  }
  console.log('✓ 8. Natural Vietnamese persona packs & demo dialogue (zero Alibi jargon, evidence semantics intact) verified');

  console.log('=== ALL 8 FOCUSED DIALOGUE TESTS PASSED! ===');
}

runDialogueTests().catch((err) => {
  console.error('DIALOGUE TEST FAILED:', err);
  process.exit(1);
});
