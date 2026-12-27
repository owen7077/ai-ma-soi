'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { AIClient, extractJson, normalizeThought, normalizeUsage } = require('../src/main/aiClient');
const { GameEngine, resolvePlayerByName } = require('../src/main/gameEngine');
const { ConfigStore } = require('../src/main/configStore');
const { HistoryStore } = require('../src/main/historyStore');
const personaLoader = require('../src/main/personaLoader');
const {
  ROLES,
  FACILITY_ROOMS,
  TIME_SLOTS,
  createDefaultPlayers,
  COGNITIVE_PROFILES
} = require('../src/shared/constants');

async function runTests() {
  console.log('=== Running AI Ma Sói v5.1 (Pixel World) Tests ===');

  // 1. JSON, Thought & Usage normalization (including misplaced nested speech & v2.0 fields inside thought!)
  assert.deepStrictEqual(extractJson('{"a":1}'), { a: 1 });
  assert.deepStrictEqual(extractJson('```json\n{"speech":"Xin chào"}\n```'), { speech: 'Xin chào' });
  const nestedFix = extractJson('{"thought":{"emotion":"Sợ","analysis":"Ai đó","intent":"Hỏi","speech":"Đây là đâu?","replyTo":"Quản trò","mindNote":"Nhớ kỹ","ownStrategy":"Chờ thời","claimedRole":"GUARD","frameTarget":"Khánh","framePlan":"Đổ tội","duelLean":15,"autoWhisperTo":"Linh","autoWhisperMsg":"Cẩn thận Minh"}}');
  assert.strictEqual(nestedFix.speech, 'Đây là đâu?');
  assert.strictEqual(nestedFix.replyTo, 'Quản trò');
  assert.strictEqual(nestedFix.mindNote, 'Nhớ kỹ');
  assert.strictEqual(nestedFix.ownStrategy, 'Chờ thời');
  assert.strictEqual(nestedFix.claimedRole, 'GUARD');
  assert.strictEqual(nestedFix.frameTarget, 'Khánh');
  assert.strictEqual(nestedFix.framePlan, 'Đổ tội');
  assert.strictEqual(nestedFix.duelLean, 15);
  assert.strictEqual(nestedFix.autoWhisperTo, 'Linh');
  assert.strictEqual(nestedFix.autoWhisperMsg, 'Cẩn thận Minh');
  const nt = normalizeThought({ thought: { emotion: 'Sợ hãi', analysis: 'Nghi Minh', intent: 'Thăm dò' } });
  assert.strictEqual(nt.thoughtDetail.emotion, 'Sợ hãi');
  assert.strictEqual(nt.thoughtDetail.analysis, 'Nghi Minh');
  assert.strictEqual(nt.thoughtDetail.intent, 'Thăm dò');
  const nu = normalizeUsage({ promptTokenCount: 100, candidatesTokenCount: 50, thoughtsTokenCount: 30, totalTokenCount: 180 }, 'gemini');
  assert.strictEqual(nu.totalTokens, 180);
  console.log('✓ 1. JSON, structured thought, and token usage normalization verified');

  // 2. Default 10 players with rich Vietnamese character profiles
  const defaults = createDefaultPlayers();
  assert.strictEqual(defaults.length, 10);
  assert.strictEqual(defaults.filter((p) => p.role === 'WEREWOLF').length, 1);
  assert.strictEqual(defaults.filter((p) => p.role === 'GUARD').length, 1);
  assert.strictEqual(defaults.filter((p) => p.role === 'WITCH').length, 1);
  assert.strictEqual(defaults.filter((p) => p.role === 'VILLAGER').length, 7);
  assert.ok(defaults.every((p) => p.occupation && p.backstory && p.personality && p.speechStyle));
  console.log('✓ 2. Default 10-player Death Game cast & cognitive budgets verified');

  // 3. Multi-model resolution per cognitive tier
  const multiClient = new AIClient(() => ({
    provider: 'openrouter',
    openrouterModel: 'claude-haiku-5.5',
    openrouterGeniusModel: 'cx/gpt-6.3-astra'
  }));
  assert.strictEqual(multiClient.resolveModelForProfile(multiClient.getConfig(), COGNITIVE_PROFILES.NORMAL), 'claude-haiku-5.5');
  assert.strictEqual(multiClient.resolveModelForProfile(multiClient.getConfig(), COGNITIVE_PROFILES.L_STYLE), 'cx/gpt-6.3-astra');
  assert.strictEqual(multiClient.resolveModelForProfile(multiClient.getConfig(), COGNITIVE_PROFILES.SENKU_STYLE), 'cx/gpt-6.3-astra');
  console.log('✓ 3. Multi-model routing (Normal vs Genius L/Senku) verified');

  // 4. Name resolution
  const resolved = resolvePlayerByName('Ghế 3', defaults);
  assert.strictEqual(resolved.seat, 3);
  assert.strictEqual(resolvePlayerByName('Bỏ qua', defaults), null);
  console.log('✓ 4. Vietnamese fuzzy name/seat resolver verified');

  // 5. Deterministic spy engine for PRE_GAME, GM priority, information isolation, Defense, Last Words, Night rules
  const deterministicPlayers = [
    { id: 'p1', seat: 1, name: 'Minh', occupation: 'Bác sĩ', backstory: 'Tan ca đêm', personality: 'Điềm tĩnh', speechStyle: 'Ngắn gọn', personalSecret: 'Từng sửa hồ sơ bệnh án', role: 'WEREWOLF', cognitiveProfile: 'L_STYLE' },
    { id: 'p2', seat: 2, name: 'Linh', occupation: 'Kế toán', backstory: 'Gánh nợ', personality: 'Cảnh giác', speechStyle: 'Gấp gáp', role: 'GUARD', cognitiveProfile: 'SENKU_STYLE' },
    { id: 'p3', seat: 3, name: 'Huy', occupation: 'Cựu điều tra', backstory: 'Đa nghi', personality: 'Cứng rắn', speechStyle: 'Trầm', role: 'WITCH', cognitiveProfile: 'NORMAL' },
    { id: 'p4', seat: 4, name: 'Trang', occupation: 'Phóng viên', backstory: 'Điều tra', personality: 'Sắc sảo', speechStyle: 'Chặt chẽ', role: 'VILLAGER', cognitiveProfile: 'NORMAL' },
    { id: 'p5', seat: 5, name: 'Khánh', occupation: 'Cầm đồ', backstory: 'Va chạm', personality: 'Nóng tính', speechStyle: 'Thẳng', role: 'VILLAGER', cognitiveProfile: 'NORMAL' },
    { id: 'p6', seat: 6, name: 'Vy', occupation: 'Sinh viên', backstory: 'Hướng nội', personality: 'Nhạy cảm', speechStyle: 'Nhẹ', role: 'VILLAGER', cognitiveProfile: 'NORMAL' },
    { id: 'p7', seat: 7, name: 'Đức', occupation: 'Kỹ sư', backstory: 'Logic', personality: 'Khô khan', speechStyle: 'Rành mạch', role: 'VILLAGER', cognitiveProfile: 'NORMAL' },
    { id: 'p8', seat: 8, name: 'An', occupation: 'Giáo viên', backstory: 'Ám ảnh', personality: 'Nhân hậu', speechStyle: 'Từ tốn', role: 'VILLAGER', cognitiveProfile: 'NORMAL' },
    { id: 'p9', seat: 9, name: 'Tuấn', occupation: 'Quản lý bar', backstory: 'Đọc vị', personality: 'Khôn ngoan', speechStyle: 'Châm biếm', role: 'VILLAGER', cognitiveProfile: 'NORMAL' },
    { id: 'p10', seat: 10, name: 'Nhi', occupation: 'Dược sĩ', backstory: 'Tỉ mỉ', personality: 'Quyết liệt', speechStyle: 'Rõ ràng', role: 'VILLAGER', cognitiveProfile: 'NORMAL' }
  ];

  const capturedPrompts = [];
  let nightActionScript = {};

  const spyAi = {
    async generateJSON({ systemPrompt, userPrompt, mockContext }) {
      capturedPrompts.push({ systemPrompt, userPrompt, mockContext });
      const usage = { promptTokens: 200, completionTokens: 80, totalTokens: 280 };
      const detail = { emotion: 'Căng thẳng', analysis: `SECRET_THOUGHT_${mockContext.playerName}`, intent: 'Sống sót' };
      const thought = `Cảm xúc: ${detail.emotion}\nPhân tích: ${detail.analysis}\nMục đích: ${detail.intent}`;

      if (mockContext.type === 'PRE_GAME_SPEECH') {
        return { data: { thought: detail, speech: `Đây là đâu vậy?! Tôi là ${mockContext.playerName}!`, suspect: '' }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy', usage };
      }
      if (mockContext.type === 'DAY_SPEECH') {
        const extra = mockContext.playerName === 'Minh'
          ? {
              mindNote: 'PRIVATE_NOTE_MINH_ONLY',
              ownStrategy: 'PRIVATE_STRATEGY_MINH_ONLY',
              claimedRole: 'GUARD'
            }
          : {
              mindNote: `PRIVATE_NOTE_${mockContext.playerName}`,
              ownStrategy: `STRATEGY_${mockContext.playerName}`,
              claimedRole: ''
            };
        return {
          data: { thought: detail, speech: `Tôi (${mockContext.playerName}) đang theo dõi sát tình hình.`, suspect: 'Minh', ...extra },
          rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy', usage
        };
      }
      if (mockContext.type === 'DUEL_TURN') {
        return {
          data: {
            thought: detail,
            speech: `Đối chất lượt ${mockContext.turnIndex + 1}: ${mockContext.playerName} chất vấn ${mockContext.opponentName}!`,
            duelLean: 10
          },
          rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy', usage
        };
      }
      if (mockContext.type === 'DEFENSE_SPEECH') {
        return { data: { thought: detail, speech: `Khoan! Đừng treo cổ tôi (${mockContext.playerName})!` }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy', usage };
      }
      if (mockContext.type === 'LAST_WORDS') {
        return { data: { thought: detail, speech: `Lời trăng trối của ${mockContext.playerName}!` }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy', usage };
      }
      if (mockContext.type === 'WHISPER_SEND') {
        return { data: { thought: detail, message: `SECRET_WHISPER_${mockContext.playerName}_TO_${mockContext.recipientName}` }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy', usage };
      }
      if (mockContext.type === 'WHISPER_REPLY') {
        return { data: { thought: detail, message: `SECRET_REPLY_${mockContext.playerName}`, trustDelta: 20 }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy', usage };
      }
      if (mockContext.type === 'POST_GAME_INTERVIEW') {
        return { data: { thought: detail, speech: `Phỏng vấn hậu trường của ${mockContext.playerName}!` }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy', usage };
      }
      if (mockContext.type === 'DAY_VOTE') {
        return { data: { thought: detail, target: 'Trang', reason: 'Nghi ngờ' }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy', usage };
      }
      if (mockContext.type === 'NIGHT_GUARD') {
        return { data: { thought: detail, target: nightActionScript.guardTarget, messageToGm: `Bảo vệ ${nightActionScript.guardTarget}` }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy', usage };
      }
      if (mockContext.type === 'NIGHT_WEREWOLF') {
        return {
          data: {
            thought: detail,
            target: nightActionScript.wolfTarget,
            frameTarget: nightActionScript.frameTarget || 'Trang',
            framePlan: nightActionScript.framePlan || 'WOLF_SECRET_FRAME_PLAN_TRANG',
            messageToGm: `Cắn ${nightActionScript.wolfTarget}`
          },
          rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy', usage
        };
      }
      if (mockContext.type === 'NIGHT_WITCH') {
        return {
          data: {
            thought: detail,
            useHeal: Boolean(nightActionScript.witchHeal),
            usePoison: Boolean(nightActionScript.witchPoisonTarget),
            poisonTarget: nightActionScript.witchPoisonTarget || '',
            messageToGm: 'Quyết định của Phù thủy.'
          },
          rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy', usage
        };
      }
      return { data: {}, rawText: '', thought: '', thoughtDetail: null, usage };
    }
  };

  const engine = new GameEngine(spyAi);
  engine.startGame(deterministicPlayers);
  assert.strictEqual(engine.phase, 'PRE_GAME');
  assert.strictEqual(engine.rulesAnnounced, false);

  // PRE_GAME turn: player must NOT see secret role, MUST see personalSecret & Stress!
  await engine.generateDayTurn('p1');
  const preGameCall = capturedPrompts[capturedPrompts.length - 1];
  assert.ok(!preGameCall.systemPrompt.includes('VAI TRÒ BÍ MẬT CỦA RIÊNG BẠN'), 'PRE_GAME must NEVER reveal secret roles!');
  assert.ok(preGameCall.systemPrompt.includes('Bác sĩ'), 'Character occupation/backstory must be injected!');
  assert.ok(preGameCall.systemPrompt.includes('Từng sửa hồ sơ bệnh án'), 'Personal secret must be injected privately!');
  assert.ok(preGameCall.systemPrompt.includes('Áp lực tâm lý'), 'Stress level must be injected!');

  // GM Sticky Note & GM Stamp test
  engine.setPlayerGmNote('p1', 'Đang diễn rất sâu');
  assert.strictEqual(engine.getPlayerById('p1').gmNote, 'Đang diễn rất sâu');
  engine.setPlayerGmStamp('p1', 'SUSPECT');
  assert.strictEqual(engine.getPlayerById('p1').gmStamp, 'SUSPECT');
  engine.setPlayerGmStamp('p1', 'INVALID_STAMP');
  assert.strictEqual(engine.getPlayerById('p1').gmStamp, '');
  engine.setPlayerGmStamp('p1', 'TARGET');
  assert.strictEqual(engine.getPlayerById('p1').gmStamp, 'TARGET');

  // GM interrupts and calls out Khánh -> Khánh must be selected next, get stress spike, and auto-quote GM!
  const stressBefore = engine.getPlayerById('p5').stress;
  const stressHistBefore = engine.getPlayerById('p5').stressHistory.length;
  engine.gmSendPublicMessage('Khánh, im lặng ngay! Ngươi nghĩ mình có thể thoát khỏi đây sao?');
  assert.ok(engine.getPlayerById('p5').stress > stressBefore, 'GM callout must increase player stress!');
  assert.ok(engine.getPlayerById('p5').stressHistory.length > stressHistBefore, 'stressHistory must record stress changes!');
  const snapAfterMention = engine.getSnapshot();
  assert.strictEqual(snapAfterMention.version, '5.1', 'Snapshot version must be 5.1');
  assert.ok(Array.isArray(snapAfterMention.factLedger), 'Snapshot must expose factLedger array!');
  assert.ok(Array.isArray(snapAfterMention.caseTimeline), 'Snapshot must expose caseTimeline array!');
  assert.ok(snapAfterMention.grudges && typeof snapAfterMention.grudges === 'object', 'Snapshot must expose grudges map!');
  assert.ok(snapAfterMention.players.every((p) => typeof p.mood === 'string'), 'Every player must have a mood!');
  assert.ok(Array.isArray(snapAfterMention.lastMentionedIds) && snapAfterMention.lastMentionedIds.includes('p5'), 'Snapshot must expose lastMentionedIds!');
  const gmReplyTurn = await engine.generateDayTurn();
  assert.strictEqual(gmReplyTurn.speaker.name, 'Khánh', 'Player mentioned by GM must respond first!');
  assert.strictEqual(gmReplyTurn.message.replyToName, 'Quản trò', 'Direct reply to GM must attach reply quote!');
  const gmReplyPrompt = capturedPrompts[capturedPrompts.length - 1].userPrompt;
  assert.ok(gmReplyPrompt.includes('CHỈ THỊ ƯU TIÊN TUYỆT ĐỐI'), 'GM intervention directive must be injected!');
  for (const p of engine.players) {
    const preMem = engine._buildPlayerSecretMemory(p);
    assert.ok(!preMem.includes('Phòng ngủ số'), 'PRE_GAME secret memory must NOT reveal any bedroom number before rules!');
  }
  console.log('✓ 5. PRE_GAME secrecy, Personal Secret, Stress Meter, GM Note & Reply Quote verified');

  // Announce rules -> transitions to DAY 1 & reveals secret roles
  engine.announceRulesAndStartDay1();
  assert.strictEqual(engine.phase, 'DAY');
  const rulesAnnouncementMsg = engine.publicMessages[engine.publicMessages.length - 1];
  assert.ok(rulesAnnouncementMsg && rulesAnnouncementMsg.content.includes('chìa khóa phòng ngủ riêng') && rulesAnnouncementMsg.content.includes('Phòng Sảnh'), 'Rules announcement must mention private numbered bedroom keys received at Hall');
  assert.ok(engine.players.every((p) => p.roomId === 'HALL'), 'Everyone stays in the lobby after rules until the first movement');
  assert.ok(engine.getSnapshot().players.every((p) => p.roomId === 'HALL' && !Object.prototype.hasOwnProperty.call(p, 'bedroomNumber')), 'Lobby placement is public, bedroom keys remain private');
  assert.deepStrictEqual(engine.players.map((p) => p.bedroomNumber), engine.players.map((_, i) => i + 1), 'Bedroom numbers are assigned in stable seat order after rules');
  for (const p of engine.players) {
    const postMem = engine._buildPlayerSecretMemory(p);
    assert.ok(postMem.includes(`Phòng ngủ số ${p.bedroomNumber}`), `Player ${p.id} must receive their own bedroom number in secret memory`);
    for (const other of engine.players) {
      if (other.id === p.id) continue;
      assert.ok(!new RegExp(`Phòng ngủ số ${other.bedroomNumber}(?!\\d)`).test(postMem), `Player ${p.id} secret memory must NEVER leak ${other.id}'s bedroom number!`);
    }
  }
  assert.ok(engine.players.every((p) => !Object.prototype.hasOwnProperty.call(engine.getSnapshot().players.find((sp) => sp.id === p.id), 'bedroomNumber')), 'Bedroom number must remain private from snapshots');
  const privateBedroomSave = engine.serializeState();
  assert.deepStrictEqual(privateBedroomSave.bedroomNumbers, Object.fromEntries(engine.players.map((p) => [p.id, p.bedroomNumber])));
  const bedroomReload = new GameEngine(spyAi);
  bedroomReload.loadState(privateBedroomSave);
  assert.deepStrictEqual(bedroomReload.players.map((p) => p.bedroomNumber), engine.players.map((p) => p.bedroomNumber), 'Bedroom numbers persist on reload');
  bedroomReload.players[0].alive = false;
  assert.strictEqual(bedroomReload.players[0].bedroomNumber, 1, 'Bedroom number remains stable after death');
  const legacyBedroomSave = { ...privateBedroomSave, bedroomNumbers: undefined };
  legacyBedroomSave.players = legacyBedroomSave.players.map(({ bedroomNumber, ...p }) => p);
  const legacyBedroomReload = new GameEngine(spyAi);
  legacyBedroomReload.loadState(legacyBedroomSave);
  assert.deepStrictEqual(legacyBedroomReload.players.map((p) => p.bedroomNumber), engine.players.map((p) => p.bedroomNumber), 'Legacy saves are backfilled deterministically');
  assert.strictEqual(engine.dayNumber, 1);
  assert.strictEqual(engine.rulesAnnounced, true);
  assert.ok(engine.caseTimeline.some((e) => e.kind === 'RULES'), 'caseTimeline must record RULES event!');

  await engine.generateDayTurn('p1');
  assert.strictEqual(engine.getPlayerById('p1').claimedRole, 'GUARD', 'Fake Claim must update player.claimedRole!');
  assert.strictEqual(engine.playerMinds.p1.claimedRole, 'GUARD', 'Fake Claim must update playerMinds.claimedRole!');
  assert.ok(engine.playerMinds.p1.notes.includes('PRIVATE_NOTE_MINH_ONLY'), 'mindNote must persist in playerMinds!');
  assert.strictEqual(engine.playerMinds.p1.ownStrategy, 'PRIVATE_STRATEGY_MINH_ONLY', 'ownStrategy must persist in playerMinds!');
  assert.ok(engine.caseTimeline.some((e) => e.kind === 'CLAIM'), 'caseTimeline must record CLAIM event!');
  assert.ok(engine.factLedger.length > 0, 'factLedger must record public claim facts!');

  await engine.generateDayTurn('p4');
  const villagerCall = capturedPrompts[capturedPrompts.length - 1];
  assert.ok(!villagerCall.userPrompt.includes('SECRET_THOUGHT_Minh'), 'Other player inner thought must NEVER leak!');
  assert.ok(!villagerCall.userPrompt.includes('PRIVATE_NOTE_MINH_ONLY'), 'Other player mindNote must NEVER leak!');
  assert.ok(!villagerCall.userPrompt.includes('PRIVATE_STRATEGY_MINH_ONLY'), 'Other player ownStrategy must NEVER leak!');
  assert.ok(villagerCall.userPrompt.includes('Phòng ngủ số 4'), 'DAY prompt must privately include speaker own bedroom number!');
  assert.ok(!/Phòng ngủ số 1(?!\d)/.test(villagerCall.userPrompt), 'DAY prompt must NEVER leak another player bedroom number!');
  assert.ok(!/\bAlibi\b/i.test(villagerCall.userPrompt), 'DAY prompt must use natural Vietnamese instead of Alibi jargon!');
  assert.ok(villagerCall.userPrompt.includes('SỔ ĐỐI CHIẾU LỜI KHAI CÔNG KHAI'), 'DAY prompt must include Public Fact Ledger!');
  assert.ok(villagerCall.userPrompt.includes('Tuyên bố vai trò công khai: Minh tự nhận Bảo vệ'), 'Public role claims must be visible to other players!');
  assert.ok(villagerCall.systemPrompt.includes('BẠN TỰ SUY NGHĨ ĐỘC LẬP 100%'), 'Autonomous mind directive must be in system prompt!');
  assert.ok(!villagerCall.systemPrompt.includes('Ma Sói — Mỗi đêm'), 'Villager prompt must NEVER contain Werewolf role!');
  assert.ok(engine.tokenUsage.totalTokens > 0, 'Token usage must accumulate!');
  assert.ok(engine.trustMatrix.p4 && engine.trustMatrix.p4.p1 < 0, 'Trust Matrix must update negative suspicion from suspect field!');

  // Verify p1 DOES see its own private mind notes on next turn!
  await engine.generateDayTurn('p1');
  const minhSecondCall = capturedPrompts[capturedPrompts.length - 1];
  assert.ok(minhSecondCall.userPrompt.includes('PRIVATE_NOTE_MINH_ONLY'), 'Player must see their own private mindNote!');
  assert.ok(minhSecondCall.userPrompt.includes('PRIVATE_STRATEGY_MINH_ONLY'), 'Player must see their own ownStrategy!');

  // Cross-Examination 1v1 Duel test
  let duelTurnCallbacks = 0;
  const p2StressBefore = engine.getPlayerById('p2').stress;
  const p5StressBefore = engine.getPlayerById('p5').stress;
  const duelRes = await engine.runCrossExamination('p2', 'p5', 'Ai đang nói dối?', () => { duelTurnCallbacks += 1; });
  assert.strictEqual(duelTurnCallbacks, 4, 'runCrossExamination must invoke onTurn 4 times!');
  assert.strictEqual(duelRes.duel.turns.length, 4, 'Duel must have 4 back-and-forth turns!');
  assert.strictEqual(duelRes.duel.turns[0].speakerId, 'p2');
  assert.strictEqual(duelRes.duel.turns[1].speakerId, 'p5');
  assert.strictEqual(duelRes.duel.turns[2].speakerId, 'p2');
  assert.strictEqual(duelRes.duel.turns[3].speakerId, 'p5');
  assert.strictEqual(duelRes.duel.supportA + duelRes.duel.supportB, 100, 'Duel audience support must sum to 100!');
  assert.ok(engine.getPlayerById('p2').stress > p2StressBefore, 'Duel must increase Fighter A stress!');
  assert.ok(engine.getPlayerById('p5').stress > p5StressBefore, 'Duel must increase Fighter B stress!');
  assert.strictEqual(engine.publicMessages.filter((m) => m.type === 'DUEL').length, 4, 'Duel must append 4 DUEL messages to publicMessages!');

  // Secret Whisper between p2 (Linh) and p3 (Huy): p5 (Khánh) must NEVER see it, while p2 DOES see it!
  await engine.runSecretWhisper('p2', 'p3', 'Bàn chiến thuật');
  assert.strictEqual(engine.whispers.length, 2);
  assert.strictEqual(engine.getPlayerById('p2').mood, 'whisper', 'Whisper sender mood must become whisper!');
  assert.strictEqual(engine.getPlayerById('p3').mood, 'whisper', 'Whisper recipient mood must become whisper!');
  assert.ok(engine.caseTimeline.some((e) => e.kind === 'DUEL'), 'caseTimeline must record DUEL event!');
  assert.ok(engine.caseTimeline.some((e) => e.kind === 'WHISPER'), 'caseTimeline must record WHISPER event!');
  assert.ok(engine.trustMatrix.p3 && engine.trustMatrix.p3.p2 > 0, 'Whisper reply must update positive trust!');
  await engine.generateDayTurn('p5');
  const outsiderPrompt = capturedPrompts[capturedPrompts.length - 1].userPrompt;
  assert.ok(!outsiderPrompt.includes('SECRET_WHISPER_Linh_TO_Huy'), 'Outsider must NEVER see private whisper!');
  await engine.generateDayTurn('p2');
  const insiderPrompt = capturedPrompts[capturedPrompts.length - 1].userPrompt;
  assert.ok(insiderPrompt.includes('SECRET_WHISPER_Linh_TO_Huy'), 'Whisper participant must see their own whisper in secret memory!');
  console.log('✓ 6. Rule announcement, information isolation, Trust Graph & Secret Whisper verified');

  // Night 1 Guard block + Night 2 Guard consecutive rule and poison
  engine.startNight();
  nightActionScript = { guardTarget: 'Khánh', wolfTarget: 'Khánh', witchHeal: false, witchPoisonTarget: null };
  await engine.runNightRoleAction('GUARD');
  await engine.runNightRoleAction('WEREWOLF');
  assert.ok(engine.wolfFramePlan && engine.wolfFramePlan.targetName === 'Trang' && engine.wolfFramePlan.plan.includes('WOLF_SECRET_FRAME_PLAN_TRANG'), 'Werewolf framePlan must be saved!');
  await engine.runNightRoleAction('WITCH');
  assert.strictEqual(engine.computeNightOutcome().savedByGuard, true);
  engine.resolveNightAndStartDay();
  assert.strictEqual(engine.dayNumber, 2);
  assert.ok(engine.daySummaries.some((s) => s.includes('Đêm 1')), 'Long-term summary must record Night 1!');

  // Verify Werewolf framePlan is injected ONLY into Werewolf's memory, NEVER into Villager's!
  await engine.generateDayTurn('p1');
  assert.ok(capturedPrompts[capturedPrompts.length - 1].userPrompt.includes('WOLF_SECRET_FRAME_PLAN_TRANG'), 'Werewolf must see its own wolfFramePlan!');
  await engine.generateDayTurn('p4');
  assert.ok(!capturedPrompts[capturedPrompts.length - 1].userPrompt.includes('WOLF_SECRET_FRAME_PLAN_TRANG'), 'Villager must NEVER see wolfFramePlan!');

  engine.startNight();
  nightActionScript = { guardTarget: 'Vy', wolfTarget: 'Vy', witchHeal: false, witchPoisonTarget: 'Đức' };
  await engine.runNightRoleAction('GUARD');
  assert.notStrictEqual(engine.currentNight.guardTargetId, 'p5', 'Guard must NOT protect same player 2 nights in a row');
  await engine.runNightRoleAction('WEREWOLF');
  await engine.runNightRoleAction('WITCH');
  engine.resolveNightAndStartDay();
  assert.strictEqual(engine.getPlayerById('p6').alive, true);
  assert.strictEqual(engine.getPlayerById('p7').alive, false);
  const nightElim = engine.publicMessages.find((m) => m.type === 'ELIMINATION' && m.playerId === 'p7');
  assert.ok(nightElim && nightElim.deathReason === 'Bị Phù thủy đầu độc' && nightElim.occupation === 'Kỹ sư' && nightElim.seat === 7, 'Night death must emit structured ELIMINATION message!');
  console.log('✓ 7. Night rules, ELIMINATION card emission & long-term daySummaries verified');

  // Parallel Day Vote + Defense + Last Words + Lynch -> Villager Win
  const voteRes = await engine.runDayVoteRound();
  assert.strictEqual(voteRes.votes.length, 9);
  assert.strictEqual(engine.voteHistory.length, 9, 'voteHistory must record all votes!');
  assert.ok(Array.isArray(engine.grudges.p4) && engine.grudges.p4.length > 0, 'Voting for Trang (p4) must record grudges against voters!');
  assert.ok(engine.caseTimeline.some((e) => e.kind === 'VOTE'), 'caseTimeline must record VOTE event!');

  // Verify grudges & self-preservation are injected into p4's prompt on next speech
  await engine.generateDayTurn('p4');
  const p4GrudgeCall = capturedPrompts[capturedPrompts.length - 1];
  assert.ok(p4GrudgeCall.userPrompt.includes(engine.grudges.p4[0]), 'Player secret memory must include grudge voter names!');

  // Verify autonomous pickNextSpeaker urgency (mentioned player gets prioritized over lastSpeakerId)
  engine.lastSpeakerId = 'p4';
  engine.lastMentionedIds = ['p8'];
  engine.pendingGmIntervention = false;
  const urgentPick = engine.pickNextSpeaker();
  assert.strictEqual(urgentPick.id, 'p8', 'pickNextSpeaker must prioritize recently mentioned player!');

  const defRes = await engine.runDefenseSpeech('p4');
  assert.strictEqual(defRes.message.type, 'DEFENSE');
  await engine.executeLynch('p1', { withLastWords: true });
  assert.ok(engine.publicMessages.some((m) => m.type === 'LAST_WORDS' && m.playerId === 'p1'));
  const lynchElim = engine.publicMessages.find((m) => m.type === 'ELIMINATION' && m.playerId === 'p1');
  assert.ok(lynchElim && lynchElim.role === 'WEREWOLF' && lynchElim.deathReason === 'Bị treo cổ' && lynchElim.occupation === 'Bác sĩ', 'Lynch must emit structured ELIMINATION message!');
  assert.strictEqual(engine.phase, 'ENDED');
  assert.strictEqual(engine.winner, 'VILLAGER');
  assert.ok(engine.caseTimeline.some((e) => e.kind === 'LYNCH'), 'caseTimeline must record LYNCH event!');
  assert.ok(engine.caseTimeline.some((e) => e.kind === 'END'), 'caseTimeline must record END event!');
  const interviewRes = await engine.runPostGameInterview('p1');
  assert.ok(interviewRes.interview.content.includes('Phỏng vấn hậu trường'));
  assert.strictEqual(engine.postGameInterviews.length, 1);

  // Season 2 Survivor Carry-over test
  const survivors = engine.getSurvivorsForNextSeason();
  assert.ok(survivors.length > 0 && survivors.every((s) => s.survivedSeasons === 1));
  const season2Cast = createDefaultPlayers(survivors);
  assert.strictEqual(season2Cast.length, 10);
  assert.strictEqual(season2Cast.filter((p) => p.survivedSeasons === 1).length, survivors.length);
  console.log('✓ 8. Parallel Vote, Defense, Last Words, Post-Game Interview & Season 2 Survivors verified');

  // Save / Load & Markdown export
  const saved = engine.serializeState();
  const engine2 = new GameEngine(spyAi);
  engine2.loadState(saved);
  assert.strictEqual(engine2.phase, 'ENDED');
  assert.strictEqual(engine2.publicMessages.length, engine.publicMessages.length);
  assert.ok(engine2.playerMinds.p1 && engine2.playerMinds.p1.notes.includes('PRIVATE_NOTE_MINH_ONLY'), 'playerMinds must persist across Save/Load!');
  assert.strictEqual(engine2.getPlayerById('p1').gmStamp, 'TARGET', 'gmStamp must persist across Save/Load!');
  assert.strictEqual(engine2.voteHistory.length, 9, 'voteHistory must persist across Save/Load!');
  assert.ok(engine2.wolfFramePlan && engine2.wolfFramePlan.targetName === 'Trang', 'wolfFramePlan must persist across Save/Load!');
  assert.ok(engine2.activeDuel && engine2.activeDuel.turns.length === 4, 'activeDuel must persist across Save/Load!');
  assert.strictEqual(engine2.factLedger.length, engine.factLedger.length, 'factLedger must persist across Save/Load!');
  assert.strictEqual(engine2.caseTimeline.length, engine.caseTimeline.length, 'caseTimeline must persist across Save/Load!');
  assert.deepStrictEqual(engine2.grudges, engine.grudges, 'grudges must persist across Save/Load!');
  const legacySaved = { ...saved };
  delete legacySaved.factLedger;
  delete legacySaved.caseTimeline;
  delete legacySaved.grudges;
  const legacyEngine = new GameEngine(spyAi);
  legacyEngine.loadState(legacySaved);
  assert.ok(Array.isArray(legacyEngine.factLedger) && Array.isArray(legacyEngine.caseTimeline), 'Legacy save without v3.0 fields must default safely!');
  assert.ok(legacyEngine.grudges && typeof legacyEngine.grudges === 'object', 'Legacy save without grudges must default safely!');
  const md = engine2.exportMarkdown();
  assert.ok(md.includes('Biên bản ván đấu') && md.includes('ĐỐI CHẤT') && md.includes('Cảm xúc:') && md.includes('Phân tích:'));
  console.log('✓ 9. Save/Load state (v3.0 factLedger, caseTimeline, grudges, minds, stamps, duel) & Markdown export verified');

  // Demo Offline v2.0 full smoke test (including DUEL_TURN, wolfFramePlan, mindNote)
  const demoClient = new AIClient(() => ({ provider: 'demo' }));
  const demoEngine = new GameEngine(demoClient);
  demoEngine.startGame();
  const preTurn = await demoEngine.generateDayTurn();
  assert.ok(preTurn.message.thoughtDetail && preTurn.message.thoughtDetail.emotion);
  demoEngine.announceRulesAndStartDay1();
  const dayTurn = await demoEngine.generateDayTurn();
  assert.ok(dayTurn.message.content.length > 0);
  assert.ok(demoEngine.playerMinds[dayTurn.speaker.id].notes.length > 0, 'Demo DAY_SPEECH must populate mindNote!');
  const demoDuel = await demoEngine.runCrossExamination('p1', 'p2', 'Kiểm tra đối chất');
  assert.strictEqual(demoDuel.duel.turns.length, 4, 'Demo DUEL_TURN must complete 4 turns!');
  demoEngine.startNight();
  await demoEngine.runNightRoleAction('GUARD');
  await demoEngine.runNightRoleAction('WEREWOLF');
  assert.ok(demoEngine.wolfFramePlan && demoEngine.wolfFramePlan.plan, 'Demo NIGHT_WEREWOLF must populate wolfFramePlan!');
  await demoEngine.runNightRoleAction('WITCH');
  demoEngine.resolveNightAndStartDay();
  assert.strictEqual(demoEngine.dayNumber, 2);
  console.log('✓ 10. Offline Demo Mode v2.0 full Autonomous Minds flow passed');

  // ConfigStore persistence (including v2.0 cctvMode)
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aimasoi-v20-test-'));
  const store1 = new ConfigStore(tmpDir);
  assert.strictEqual(store1.get().uiTheme, 'noir');
  assert.strictEqual(store1.get().uiFontSize, 'md');
  assert.strictEqual(store1.get().focusMode, false);
  assert.strictEqual(store1.get().cctvMode, false);
  store1.save({
    provider: 'openrouter',
    openrouterModel: 'claude-haiku-5.5',
    openrouterGeniusModel: 'cx/gpt-6.3-astra',
    turnDelayMs: 1500,
    uiTheme: 'crimson',
    uiFontSize: 'lg',
    focusMode: true,
    cctvMode: true
  });
  const store2 = new ConfigStore(tmpDir);
  assert.strictEqual(store2.get().openrouterGeniusModel, 'cx/gpt-6.3-astra');
  assert.strictEqual(store2.get().uiTheme, 'crimson');
  assert.strictEqual(store2.get().uiFontSize, 'lg');
  assert.strictEqual(store2.get().focusMode, true);
  assert.strictEqual(store2.get().cctvMode, true);
  store2.save({ geminiApiKey: 'session-only-test' });
  assert.ok(!fs.readFileSync(store2.filePath, 'utf8').includes('session-only-test'));
  const keyring = {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => 'test',
    encryptString: value => Buffer.from(value),
    decryptString: bytes => bytes.toString()
  };
  const secure = new ConfigStore(tmpDir, keyring);
  secure.save({ openrouterApiKey: 'keyring-test-value' });
  assert.ok(!fs.readFileSync(secure.filePath, 'utf8').includes('keyring-test-value'));
  assert.strictEqual(new ConfigStore(tmpDir, keyring).get().openrouterApiKey, 'keyring-test-value');
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('✓ 11. ConfigStore v3.0 multi-model, appearance & cctvMode persistence verified');

  // 12. HistoryStore v3.0 (Auto-save Crash Recovery + Hall of Fame with dedup)
  const histDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aimasoi-v30-hist-'));
  const hist = new HistoryStore(histDir);
  assert.strictEqual(hist.getAutoSaveMeta(), null, 'Fresh HistoryStore must have no autosave');
  assert.strictEqual(hist.loadAutoSave(), null, 'Fresh HistoryStore loadAutoSave must be null');

  // Should ignore LOBBY / ENDED for autosave
  hist.saveAutoSave({ phase: 'LOBBY', dayNumber: 0, players: [], publicMessages: [] });
  assert.strictEqual(hist.getAutoSaveMeta(), null, 'LOBBY state must not create autosave');

  // Save an active DAY state
  const activeState = {
    phase: 'DAY',
    dayNumber: 2,
    players: deterministicPlayers.map((p, i) => ({ ...p, alive: i < 8 })),
    publicMessages: [{ id: 'm1', content: 'Test' }, { id: 'm2', content: 'Test 2' }]
  };
  hist.saveAutoSave(activeState);
  const autoMeta = hist.getAutoSaveMeta();
  assert.ok(autoMeta && autoMeta.phase === 'DAY' && autoMeta.dayNumber === 2, 'getAutoSaveMeta must return active match metadata');
  assert.strictEqual(autoMeta.messageCount, 2);
  assert.strictEqual(autoMeta.aliveCount, 8);
  const loadedAuto = hist.loadAutoSave();
  assert.ok(loadedAuto && loadedAuto.phase === 'DAY' && loadedAuto.publicMessages.length === 2, 'loadAutoSave must restore saved state');

  hist.clearAutoSave();
  assert.strictEqual(hist.getAutoSaveMeta(), null, 'clearAutoSave must remove autosave');

  // Hall of Fame recordMatch + deduplication + avgTokens + clear
  const endedSnap = engine.getSnapshot();
  hist.recordMatch(endedSnap);
  let hof = hist.getHallOfFame();
  assert.strictEqual(hof.totalGames, 1, 'Hall of Fame must record 1 completed match');
  assert.strictEqual(hof.villagerWins, 1);
  assert.strictEqual(hof.wolfWins, 0);
  assert.strictEqual(hof.avgTokens, hof.totalTokens);
  assert.strictEqual(hof.recentMatches.length, 1);
  assert.ok(hof.playerStats && Object.keys(hof.playerStats).length === 10, 'playerStats must track all 10 players');

  // Calling recordMatch again with same ended snapshot must deduplicate
  hist.recordMatch(endedSnap);
  hof = hist.getHallOfFame();
  assert.strictEqual(hof.totalGames, 1, 'Duplicate recordMatch on same ended match must be ignored!');

  hist.clearHallOfFame();
  hof = hist.getHallOfFame();
  assert.strictEqual(hof.totalGames, 0, 'clearHallOfFame must reset totalGames');
  assert.strictEqual(hof.recentMatches.length, 0);
  assert.strictEqual(Object.keys(hof.playerStats || {}).length, 0);

  fs.rmSync(histDir, { recursive: true, force: true });
  console.log('✓ 12. HistoryStore v3.0 Auto-save recovery & Hall of Fame (dedup/stats/clear) verified');

  // =========================================================================
  // v4.0 Facility Edition Tests (13 - 18)
  // =========================================================================

  // 13. 4 Persona Skill Packs (L, Senku, Fang Yuan, Zhuo Fan) + prompt injection
  const personaPacks = personaLoader.loadPersonaPacks();
  for (const key of ['L_STYLE', 'SENKU_STYLE', 'FANG_YUAN', 'ZHUO_FAN']) {
    const pack = personaPacks[key];
    assert.ok(pack, `Persona pack ${key} must load`);
    assert.strictEqual(pack.id, key);
    assert.ok(pack.displayName && pack.fullName && pack.occupation && pack.backstory && pack.speechStyle);
    assert.ok(Array.isArray(pack.corePhilosophy) && pack.corePhilosophy.length >= 3);
    assert.ok(Array.isArray(pack.cognitiveMethod) && pack.cognitiveMethod.length >= 3);
    assert.ok(Array.isArray(pack.werewolfTactics) && pack.werewolfTactics.length >= 3);
    assert.ok(Array.isArray(pack.forbiddenBehaviors) && pack.forbiddenBehaviors.length >= 3);
    assert.ok(Array.isArray(pack.fewShotExamples) && pack.fewShotExamples.length >= 3);

    const patch = personaLoader.getPersonaIdentityPatch(key);
    assert.ok(patch && patch.name === pack.displayName && patch.occupation === pack.occupation);

    const block = personaLoader.buildPersonaPromptBlock(key);
    assert.ok(typeof block === 'string' && block.length > 100, `Persona prompt block for ${key} must be rich`);
  }
  console.log('✓ 13. 4 Persona Skill Packs (L, Senku, Fang Yuan, Zhuo Fan) & loader verified');

  // 14. 13-player cast with 7 roles + 6 Facility Rooms + 5 Cognitive Profiles
  assert.ok(ROLES.SEER && ROLES.HUNTER && ROLES.JESTER, '7 roles must include SEER, HUNTER, JESTER');
  assert.ok(COGNITIVE_PROFILES.FANG_YUAN && COGNITIVE_PROFILES.ZHUO_FAN, 'Cognitive profiles must include FANG_YUAN & ZHUO_FAN');
  for (const roomId of ['HALL', 'MEDBAY', 'STORAGE', 'GENERATOR', 'ARCHIVE', 'CAFETERIA']) {
    assert.ok(FACILITY_ROOMS[roomId], `FACILITY_ROOMS must include ${roomId}`);
  }
  assert.ok(TIME_SLOTS && TIME_SLOTS.MORNING && TIME_SLOTS.NOON && TIME_SLOTS.AFTERNOON && TIME_SLOTS.EVENING && TIME_SLOTS.NIGHT);

  const cast13 = createDefaultPlayers([], 13);
  assert.strictEqual(cast13.length, 13, '13-player cast must have 13 players');
  assert.strictEqual(cast13.filter((p) => p.role === 'WEREWOLF').length, 2, '13-player cast must have 2 WEREWOLF');
  assert.strictEqual(cast13.filter((p) => p.role === 'GUARD').length, 1);
  assert.strictEqual(cast13.filter((p) => p.role === 'WITCH').length, 1);
  assert.strictEqual(cast13.filter((p) => p.role === 'SEER').length, 1);
  assert.strictEqual(cast13.filter((p) => p.role === 'HUNTER').length, 1);
  assert.strictEqual(cast13.filter((p) => p.role === 'JESTER').length, 1);
  assert.strictEqual(cast13.filter((p) => p.role === 'VILLAGER').length, 6);
  for (const prof of ['L_STYLE', 'SENKU_STYLE', 'FANG_YUAN', 'ZHUO_FAN']) {
    assert.ok(cast13.some((p) => p.cognitiveProfile === prof), `13-player cast must include ${prof}`);
  }
  console.log('✓ 14. 13-player cast (7 roles, 4 special personas) & 6 Facility Rooms verified');

  // 15. Room chat isolation, time slot cycle (MORNING -> NOON -> AFTERNOON -> EVENING in HALL), persona prompt injection
  const v4Captured = [];
  let v4Script = {
    seerTarget: 'Minh',
    guardTarget: 'Linh',
    wolfTarget: 'Huy',
    plantedClue: 'PLANTED_FAKE_CLUE_WRENCH',
    hunterTarget: 'Trang'
  };

  const v4SpyAi = {
    async generateJSON({ systemPrompt, userPrompt, mockContext, overrideThinkingBudget }) {
      v4Captured.push({ systemPrompt, userPrompt, mockContext, overrideThinkingBudget });
      const usage = { promptTokens: 150, completionTokens: 60, totalTokens: 210 };
      const detail = { emotion: 'Tỉnh táo', analysis: `V4_ANALYSIS_${mockContext.playerName}`, intent: 'Suy luận' };
      const thought = `Cảm xúc: ${detail.emotion}\nPhân tích: ${detail.analysis}\nMục đích: ${detail.intent}`;

      if (mockContext.type === 'PRE_GAME_SPEECH') {
        return { data: { thought: detail, speech: `Chào từ ${mockContext.playerName}` }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy-v4', usage };
      }
      if (mockContext.type === 'DAY_SPEECH') {
        const roomTag = mockContext.roomId || 'HALL';
        return {
          data: { thought: detail, speech: `ROOM_SECRET_${roomTag}_BY_${mockContext.playerName}`, suspect: '' },
          rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy-v4', usage
        };
      }
      if (mockContext.type === 'NIGHT_SEER') {
        return { data: { thought: detail, target: v4Script.seerTarget, messageToGm: `Soi ${v4Script.seerTarget}` }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy-v4', usage };
      }
      if (mockContext.type === 'NIGHT_GUARD') {
        return { data: { thought: detail, target: v4Script.guardTarget, messageToGm: `Bảo vệ ${v4Script.guardTarget}` }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy-v4', usage };
      }
      if (mockContext.type === 'NIGHT_WEREWOLF') {
        return {
          data: {
            thought: detail,
            target: v4Script.wolfTarget,
            plantedClue: v4Script.plantedClue,
            frameTarget: 'Trang',
            framePlan: 'Đổ tội cho Trang',
            messageToGm: `Cắn ${v4Script.wolfTarget}`
          },
          rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy-v4', usage
        };
      }
      if (mockContext.type === 'NIGHT_WITCH') {
        return { data: { thought: detail, useHeal: false, usePoison: false, poisonTarget: '', messageToGm: 'Không dùng thuốc' }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy-v4', usage };
      }
      if (mockContext.type === 'HUNTER_SHOT') {
        return { data: { thought: detail, target: v4Script.hunterTarget, speech: `Bắn ${v4Script.hunterTarget}!` }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy-v4', usage };
      }
      return { data: { thought: detail, speech: 'OK' }, rawText: '', thought, thoughtDetail: detail, modelUsed: 'spy-v4', usage };
    }
  };

  const v4Cast = [
    { id: 'v1', seat: 1, name: 'Phương Nguyên', occupation: 'Cổ sư', backstory: '500 năm', personality: 'Lạnh lùng', speechStyle: 'Trầm', role: 'WEREWOLF', cognitiveProfile: 'FANG_YUAN' },
    { id: 'v2', seat: 2, name: 'Trác Phàm', occupation: 'Đại quản gia', backstory: 'Ma Hoàng', personality: 'Thâm sâu', speechStyle: 'Sắc bén', role: 'WEREWOLF', cognitiveProfile: 'ZHUO_FAN' },
    { id: 'v3', seat: 3, name: 'L', occupation: 'Thám tử', backstory: 'Bí ẩn', personality: 'Lập dị', speechStyle: 'Điềm tĩnh', role: 'SEER', cognitiveProfile: 'L_STYLE' },
    { id: 'v4', seat: 4, name: 'Senku', occupation: 'Nhà khoa học', backstory: 'Thực dụng', personality: 'Tự tin', speechStyle: 'Dứt khoát', role: 'HUNTER', cognitiveProfile: 'SENKU_STYLE' },
    { id: 'v5', seat: 5, name: 'Linh', occupation: 'Kế toán', backstory: 'Gánh nợ', personality: 'Cảnh giác', speechStyle: 'Gấp gáp', role: 'GUARD', cognitiveProfile: 'NORMAL' },
    { id: 'v6', seat: 6, name: 'Huy', occupation: 'Cựu điều tra', backstory: 'Đa nghi', personality: 'Cứng rắn', speechStyle: 'Trầm', role: 'WITCH', cognitiveProfile: 'NORMAL' },
    { id: 'v7', seat: 7, name: 'Trang', occupation: 'Phóng viên', backstory: 'Điều tra', personality: 'Sắc sảo', speechStyle: 'Chặt chẽ', role: 'JESTER', cognitiveProfile: 'NORMAL' },
    { id: 'v8', seat: 8, name: 'Khánh', occupation: 'Cầm đồ', backstory: 'Va chạm', personality: 'Nóng tính', speechStyle: 'Thẳng', role: 'VILLAGER', cognitiveProfile: 'NORMAL' },
    { id: 'v9', seat: 9, name: 'Vy', occupation: 'Sinh viên', backstory: 'Hướng nội', personality: 'Nhạy cảm', speechStyle: 'Nhẹ', role: 'VILLAGER', cognitiveProfile: 'NORMAL' },
    { id: 'v10', seat: 10, name: 'Đức', occupation: 'Kỹ sư', backstory: 'Logic', personality: 'Khô khan', speechStyle: 'Rành mạch', role: 'VILLAGER', cognitiveProfile: 'NORMAL' },
    { id: 'v11', seat: 11, name: 'An', occupation: 'Giáo viên', backstory: 'Ám ảnh', personality: 'Nhân hậu', speechStyle: 'Từ tốn', role: 'VILLAGER', cognitiveProfile: 'NORMAL' },
    { id: 'v12', seat: 12, name: 'Tuấn', occupation: 'Quản lý bar', backstory: 'Đọc vị', personality: 'Khôn ngoan', speechStyle: 'Châm biếm', role: 'VILLAGER', cognitiveProfile: 'NORMAL' },
    { id: 'v13', seat: 13, name: 'Nhi', occupation: 'Dược sĩ', backstory: 'Tỉ mỉ', personality: 'Quyết liệt', speechStyle: 'Rõ ràng', role: 'VILLAGER', cognitiveProfile: 'NORMAL' }
  ];

  const v4Engine = new GameEngine(v4SpyAi);
  v4Engine.startGame(v4Cast);
  assert.strictEqual(v4Engine.timeSlot, 'PRE_GAME');
  v4Engine.announceRulesAndStartDay1();
  assert.strictEqual(v4Engine.phase, 'DAY');
  assert.strictEqual(v4Engine.timeSlot, 'MORNING');

  // Place v1 (Phương Nguyên) in MEDBAY and v8 (Khánh) in STORAGE for strict isolation test
  if (typeof v4Engine.movePlayerToRoom === 'function') {
    v4Engine.movePlayerToRoom('v1', 'MEDBAY');
    v4Engine.movePlayerToRoom('v8', 'STORAGE');
  } else {
    v4Engine.getPlayerById('v1').roomId = 'MEDBAY';
    v4Engine.getPlayerById('v8').roomId = 'STORAGE';
  }

  const medbayTurn = await v4Engine.generateDayTurn('v1', null, 'MEDBAY');
  assert.strictEqual(medbayTurn.message.roomId, 'MEDBAY', 'Message must be tagged with MEDBAY roomId');
  const fangYuanPrompt = v4Captured[v4Captured.length - 1].systemPrompt;
  assert.ok(fangYuanPrompt.includes('Phương Nguyên'), 'FANG_YUAN persona pack must be injected into systemPrompt!');

  const storageTurn = await v4Engine.generateDayTurn('v8', null, 'STORAGE');
  assert.strictEqual(storageTurn.message.roomId, 'STORAGE', 'Message must be tagged with STORAGE roomId');
  const storagePrompt = v4Captured[v4Captured.length - 1].userPrompt;
  assert.ok(!storagePrompt.includes('ROOM_SECRET_MEDBAY_BY_Phương Nguyên'), 'Player in STORAGE must NEVER see MEDBAY chat!');

  await v4Engine.generateDayTurn('v1', null, 'MEDBAY');
  const medbaySecondPrompt = v4Captured[v4Captured.length - 1].userPrompt;
  assert.ok(!medbaySecondPrompt.includes('ROOM_SECRET_STORAGE_BY_Khánh'), 'Player in MEDBAY must NEVER see STORAGE chat!');

  // Time slot cycle: MORNING -> NOON -> AFTERNOON -> EVENING (everyone gathers in HALL)
  v4Engine.advanceTimeSlot();
  assert.strictEqual(v4Engine.timeSlot, 'NOON');
  v4Engine.advanceTimeSlot();
  assert.strictEqual(v4Engine.timeSlot, 'AFTERNOON');
  v4Engine.advanceTimeSlot();
  assert.strictEqual(v4Engine.timeSlot, 'EVENING');
  assert.ok(v4Engine.players.filter((p) => p.alive).every((p) => p.roomId === 'HALL'), 'EVENING must gather all alive players in HALL!');
  console.log('✓ 15. 6 Facility Rooms, strict room chat isolation, persona injection & time slot cycle verified');

  // 16. Subconscious Inception + 100% Stress -> BREAKDOWN / AWAKENED
  const msgCountBeforeInception = v4Engine.publicMessages.length;
  v4Engine.injectSubconsciousThought('v8', 'INCEPTION_PRIVATE_CLUE_CHECK_MEDBAY');
  assert.strictEqual(v4Engine.publicMessages.length, msgCountBeforeInception, 'Inception must NOT post to publicMessages!');
  await v4Engine.generateDayTurn('v8');
  const inceptionCall = v4Captured[v4Captured.length - 1];
  const combinedInceptionPrompt = `${inceptionCall.systemPrompt}\n${inceptionCall.userPrompt}`;
  assert.ok(combinedInceptionPrompt.includes('INCEPTION_PRIVATE_CLUE_CHECK_MEDBAY'), 'Target player must receive injected subconscious thought!');
  assert.ok(!combinedInceptionPrompt.includes('Quản trò gieo') && !combinedInceptionPrompt.includes('Quản trò nhắc riêng: INCEPTION_PRIVATE_CLUE_CHECK_MEDBAY'), 'Inception must NOT mention GM!');
  assert.strictEqual(v4Engine.getPlayerById('v8').subconsciousQueue.length, 0, 'subconsciousQueue must be consumed after turn!');

  // Outsider must never see v8's subconscious thought
  await v4Engine.generateDayTurn('v9');
  const outsiderInceptionCall = v4Captured[v4Captured.length - 1];
  assert.ok(!outsiderInceptionCall.userPrompt.includes('INCEPTION_PRIVATE_CLUE_CHECK_MEDBAY'), 'Other players must NEVER see injected thought!');

  // 100% Stress -> BREAKDOWN or AWAKENED transition
  const stressTarget = v4Engine.getPlayerById('v9');
  assert.strictEqual(stressTarget.mentalState, 'STABLE');
  v4Engine._adjustStress('v9', 100, 'Test extreme stress');
  assert.strictEqual(stressTarget.stress, 100);
  assert.ok(
    stressTarget.mentalState === 'BREAKDOWN' || stressTarget.mentalState === 'AWAKENED',
    '100% stress must transition mentalState to BREAKDOWN or AWAKENED!'
  );
  console.log('✓ 16. Subconscious Inception & 100% Stress Breakdown/Awakening verified');

  // 17. SEER night check + Crime Scene (realClue + plantedClue) + HUNTER death revenge shot
  v4Engine.startNight();
  assert.strictEqual(v4Engine.timeSlot, 'NIGHT');
  v4Script = {
    seerTarget: 'Phương Nguyên',
    guardTarget: 'Linh',
    wolfTarget: 'Senku', // Senku is HUNTER
    plantedClue: 'PLANTED_FAKE_CLUE_WRENCH',
    hunterTarget: 'Khánh'
  };
  await v4Engine.runNightRoleAction('GUARD');
  await v4Engine.runNightRoleAction('SEER');
  assert.strictEqual(v4Engine.currentNight.seerDone, true, 'SEER night action must mark seerDone!');
  assert.strictEqual(v4Engine.currentNight.seerTargetId, 'v1', 'SEER target must resolve to Phương Nguyên (v1)');
  assert.ok(v4Engine.currentNight.seerResult, 'SEER night check must produce seerResult!');

  await v4Engine.runNightRoleAction('WEREWOLF');
  await v4Engine.runNightRoleAction('WITCH');
  v4Engine.resolveNightAndStartDay();

  assert.strictEqual(v4Engine.timeSlot, 'MORNING', 'New day must start in MORNING');
  assert.ok(v4Engine.activeCrimeScene, 'Wolf kill must generate activeCrimeScene!');
  assert.ok(v4Engine.activeCrimeScene.realClue, 'Crime Scene must include realClue!');
  assert.ok(
    v4Engine.activeCrimeScene.plantedClue && v4Engine.activeCrimeScene.plantedClue.includes('PLANTED_FAKE_CLUE_WRENCH'),
    'Crime Scene must include wolf plantedClue!'
  );
  assert.ok(v4Engine.publicMessages.some((m) => m.type === 'CRIME_SCENE'), 'Crime Scene must emit CRIME_SCENE message!');

  // Hunter (Senku, v4) died -> pendingHunterShot must be armed!
  assert.ok(v4Engine.pendingHunterShot && v4Engine.pendingHunterShot.hunterId === 'v4', 'Hunter death must arm pendingHunterShot!');
  const shotRes = await v4Engine.runHunterShot();
  assert.ok(shotRes && shotRes.target && shotRes.target.id === 'v8', 'Hunter shot must resolve target Khánh (v8)!');
  assert.strictEqual(v4Engine.getPlayerById('v8').alive, false, 'Hunter shot target must be dead!');
  assert.strictEqual(v4Engine.pendingHunterShot, null, 'pendingHunterShot must clear after shooting!');
  assert.ok(v4Engine.publicMessages.some((m) => m.type === 'ELIMINATION' && m.playerId === 'v8'), 'Hunter shot must emit ELIMINATION card!');
  console.log('✓ 17. SEER check, Crime Scene (realClue + plantedClue) & HUNTER revenge shot verified');

  // 18. JESTER lynch immediate win + HistoryStore jesterWins
  await v4Engine.executeLynch('v7', { withLastWords: false }); // v7 Trang is JESTER
  assert.strictEqual(v4Engine.phase, 'ENDED', 'Lynching JESTER must end game immediately!');
  assert.strictEqual(v4Engine.winner, 'JESTER', 'Winner must be JESTER!');

  const jesterHistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aimasoi-v40-jester-'));
  const jesterHist = new HistoryStore(jesterHistDir);
  jesterHist.recordMatch(v4Engine.getSnapshot());
  const jesterHof = jesterHist.getHallOfFame();
  assert.strictEqual(jesterHof.totalGames, 1);
  assert.strictEqual(jesterHof.jesterWins, 1, 'Hall of Fame must record jesterWins!');
  assert.strictEqual(jesterHof.villagerWins, 0);
  assert.strictEqual(jesterHof.wolfWins, 0);
  assert.strictEqual(jesterHof.playerStats['Trang'].wins, 1, 'Jester player must receive win credit!');
  assert.strictEqual(jesterHof.playerStats['Phương Nguyên'].wins, 0, 'Werewolf must NOT receive win credit on JESTER win!');
  assert.strictEqual(jesterHof.playerStats['L'].wins, 0, 'Villager team must NOT receive win credit on JESTER win!');
  fs.rmSync(jesterHistDir, { recursive: true, force: true });
  console.log('✓ 18. JESTER lynch immediate win & HistoryStore jesterWins verified');

  // 19. v4.1 Parallel Multi-Room Simulation (getActiveMultiPlayerRooms + generateParallelRoomTurns + strict room isolation)
  const parallelCaptured = [];
  const parallelSpyAi = {
    async generateJSON({ systemPrompt, userPrompt, mockContext }) {
      parallelCaptured.push({ systemPrompt, userPrompt, mockContext });
      const usage = { promptTokens: 100, completionTokens: 40, totalTokens: 140 };
      const detail = { emotion: 'Tỉnh táo', analysis: `PAR_ANALYSIS_${mockContext.playerName}`, intent: 'Trao đổi trong phòng' };
      const thought = `Cảm xúc: ${detail.emotion}\nPhân tích: ${detail.analysis}\nMục đích: ${detail.intent}`;
      const roomTag = mockContext.roomId || 'HALL';
      return {
        data: {
          thought: detail,
          speech: `PARALLEL_MSG_${roomTag}_BY_${mockContext.playerName}`,
          suspect: ''
        },
        rawText: '',
        thought,
        thoughtDetail: detail,
        modelUsed: 'spy-v4.1',
        usage
      };
    }
  };

  const parallelEngine = new GameEngine(parallelSpyAi);
  parallelEngine.startGame(v4Cast.slice(0, 7));
  assert.deepStrictEqual(parallelEngine.getActiveMultiPlayerRooms(), ['HALL'], 'PRE_GAME must return [HALL]');

  parallelEngine.announceRulesAndStartDay1();
  assert.strictEqual(parallelEngine.phase, 'DAY');
  assert.strictEqual(parallelEngine.timeSlot, 'MORNING');

  // Place players: 2 in MEDBAY, 2 in STORAGE, 2 in GENERATOR, 1 solo in ARCHIVE
  parallelEngine.movePlayerToRoom('v1', 'MEDBAY');
  parallelEngine.movePlayerToRoom('v2', 'MEDBAY');
  parallelEngine.movePlayerToRoom('v3', 'STORAGE');
  parallelEngine.movePlayerToRoom('v4', 'STORAGE');
  parallelEngine.movePlayerToRoom('v5', 'GENERATOR');
  parallelEngine.movePlayerToRoom('v6', 'GENERATOR');
  parallelEngine.movePlayerToRoom('v7', 'ARCHIVE');

  const activeRooms = parallelEngine.getActiveMultiPlayerRooms();
  assert.deepStrictEqual(
    activeRooms,
    ['MEDBAY', 'STORAGE', 'GENERATOR'],
    'getActiveMultiPlayerRooms must return only rooms with >= 2 alive players'
  );

  // Tick 1: simultaneous turns across MEDBAY, STORAGE, GENERATOR
  const tick1 = await parallelEngine.generateParallelRoomTurns();
  assert.strictEqual(tick1.turns.length, 3, 'generateParallelRoomTurns must generate 3 simultaneous turns!');
  assert.deepStrictEqual(tick1.activeRoomIds, ['MEDBAY', 'STORAGE', 'GENERATOR']);
  const tick1Rooms = tick1.turns.map((t) => t.message.roomId).sort();
  assert.deepStrictEqual(tick1Rooms, ['GENERATOR', 'MEDBAY', 'STORAGE'], 'Each parallel turn must tag its own roomId!');
  const tick1SpeakerIds = new Set(tick1.turns.map((t) => t.speaker.id));
  assert.strictEqual(tick1SpeakerIds.size, 3, 'Each active room must have a distinct speaker!');

  const pubRooms = new Set(
    parallelEngine.publicMessages.filter((m) => m.type === 'PLAYER').map((m) => m.roomId)
  );
  assert.ok(pubRooms.has('MEDBAY') && pubRooms.has('STORAGE') && pubRooms.has('GENERATOR'), 'publicMessages must store distinct roomIds!');

  // Tick 2: run again and verify 100% strict room chat isolation across all 3 rooms!
  parallelCaptured.length = 0;
  const tick2 = await parallelEngine.generateParallelRoomTurns();
  assert.strictEqual(tick2.turns.length, 3, 'Tick 2 must also generate 3 simultaneous turns!');

  for (const call of parallelCaptured) {
    const rid = call.mockContext.roomId;
    assert.ok(call.userPrompt.includes(`PARALLEL_MSG_${rid}_BY_`), `${rid} speaker must see prior chat from ${rid}!`);
    for (const otherRoom of ['MEDBAY', 'STORAGE', 'GENERATOR']) {
      if (otherRoom === rid) continue;
      assert.ok(
        !call.userPrompt.includes(`PARALLEL_MSG_${otherRoom}_BY_`),
        `STRICT ISOLATION VIOLATION: ${rid} prompt leaked ${otherRoom} chat!`
      );
    }
  }

  // EVENING: falls back to single HALL turn
  parallelEngine.advanceTimeSlot('EVENING');
  assert.deepStrictEqual(parallelEngine.getActiveMultiPlayerRooms(), ['HALL'], 'EVENING must return [HALL]');
  const eveningTurn = await parallelEngine.generateParallelRoomTurns();
  assert.strictEqual(eveningTurn.turns.length, 1, 'EVENING generateParallelRoomTurns must generate 1 HALL turn!');
  assert.strictEqual(eveningTurn.turns[0].message.roomId, 'HALL');
  console.log('✓ 19. v4.1 Parallel Multi-Room Simulation (simultaneous turns + 100% strict room isolation) verified');

  const roleCalls = [];
  const rules = new GameEngine({
    getConfig: () => ({ allowWitchSelfHeal: false }),
    async generateJSON({ mockContext, userPrompt }) {
      roleCalls.push({ mockContext, userPrompt });
      return { data: { target: 'Huy', messageToGm: 'Đề xuất Huy', useHeal: true, usePoison: true, poisonTarget: 'Senku' } };
    }
  });
  rules.startGame(v4Cast);
  rules.announceRulesAndStartDay1();
  rules.startNight();
  assert.ok(rules.getAlivePlayers().every(p => p.roomId !== 'HALL'));
  await rules.runNightRoleAction('WEREWOLF');
  assert.strictEqual(roleCalls.length, 2);
  assert.ok(roleCalls[1].userPrompt.includes('Đề xuất Huy'));
  assert.ok(!rules.publicMessages.some(m => m.content.includes('Đề xuất Huy')));
  await rules.runNightRoleAction('WITCH');
  assert.strictEqual(rules.currentNight.witchHealUsed, false);
  assert.strictEqual(rules.currentNight.witchPoisonTargetId, 'v4');
  const victimRoom = rules.getPlayerById('v6').roomId;
  rules.resolveNightAndStartDay();
  assert.strictEqual(rules.pendingHunterShot, null);
  assert.strictEqual(rules.activeCrimeScene.roomId, victimRoom);
  rules.startGame(v4Cast);
  rules.announceRulesAndStartDay1();
  rules.startNight();
  rules.currentNight.wolfTargetId = 'v8';
  await rules.runNightRoleAction('WITCH');
  assert.strictEqual(rules.currentNight.witchHealUsed, true);
  assert.strictEqual(rules.currentNight.witchPoisonTargetId, null);
  console.log('✓ 20. Wolf deliberation, dorms, witch limits and poisoned hunter');

  let ballotCount = 0;
  const ballot = new GameEngine({
    async generateJSON({ mockContext, userPrompt }) {
      const options = mockContext.alivePlayers;
      const runoff = options.length === 2;
      const voter = v4Cast.find(p => p.name === mockContext.playerName);
      if (voter.id === 'v1') assert.ok(userPrompt.includes('SEEN_IN_ROOM'));
      if (voter.id === 'v2') assert.ok(!userPrompt.includes('SEEN_IN_ROOM'));
      ballotCount++;
      return { data: { target: runoff ? options[0].name : options[voter.seat % 2].name } };
    }
  });
  ballot.startGame(v4Cast.slice(0, 10));
  ballot.announceRulesAndStartDay1();
  ballot.timeSlot = 'MORNING';
  ballot.roomAlibis.v1 = [{ roomId: 'MEDBAY', dayNumber: 1, timeSlot: 'MORNING' }];
  ballot.roomAlibis.v2 = [];
  ballot._addPublicMessage({ type: 'PLAYER', playerName: 'Test', roomId: 'MEDBAY', content: 'SEEN_IN_ROOM' });
  ballot.timeSlot = 'EVENING';
  const runoff = await ballot.runDayVoteRound();
  assert.strictEqual(ballotCount, 20);
  assert.ok(runoff.recommendedLynchId);
  console.log('✓ 21. One runoff with only tied candidates and private room recollection');

  console.log('=== ALL 21 TESTS PASSED! ===');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
