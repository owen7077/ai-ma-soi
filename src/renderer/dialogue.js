'use strict';

window.createDialogue = function createDialogue(els, renderAvatar, getPlayer, isRunning) {
  const queuedDialogue = [];
  let pageTimer;
  let readingLongMessage = false;
  let dialogueRoom = null;
  function scheduleDialoguePage() {
    clearTimeout(pageTimer);
    if (!readingLongMessage || !isRunning() || document.hidden) return;
    const ms = Math.max(3000, dialoguePages[dialoguePageIndex].length * 55);
    pageTimer = setTimeout(advanceCompactDialogue, ms);
  }
  document.addEventListener('visibilitychange', scheduleDialoguePage);
  let dialoguePages = [];
  let dialoguePageIndex = 0;
  function paginateDialogueText(text, maxChars = 175) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const pages = [];
    let page = '';
    for (const word of words) {
      if (page && page.length + word.length + 1 > maxChars) { pages.push(page); page = ''; }
      page += `${page ? ' ' : ''}${word}`;
    }
    if (page) pages.push(page);
    return pages.length ? pages : [String(text || '')];
  }
  function showDialoguePage() {
    if (!els.dialogueText || !dialoguePages.length) return;
    els.dialogueText.textContent = dialoguePages[dialoguePageIndex];
    els.dialogueText.scrollTop = 0;
    scheduleDialoguePage();
    els.dialoguePage.textContent = `${dialoguePageIndex + 1}/${dialoguePages.length}`;
  }
  function openCompactDialogue(message, roomId) {
    const text = String(message.content || '').trim();
    if (!text) return;
    if (readingLongMessage) {
      queuedDialogue.push(message);
      return;
    }
    dialogueRoom = roomId;
    dialoguePages = paginateDialogueText(text);
    readingLongMessage = dialoguePages.length > 1 || queuedDialogue.length > 0;
    els.compactDialogue.dataset.long = String(readingLongMessage || !message.playerId);
    if (readingLongMessage) window.api.readingDialogue(true);
    dialoguePageIndex = 0;

    const player = getPlayer(message.playerId);
    els.dialogueName.textContent = message.playerName || 'Quản trò';
    els.dialoguePortrait.innerHTML = player ? renderAvatar(player.name, player.occupation || '', { alive: player.alive, size: 54, stress: player.stress, mentalState: player.mentalState }) : '<span>👑</span>';
    els.compactDialogue.classList.remove('hidden');
    showDialoguePage();
  }
  function advanceCompactDialogue() {
    if (!dialoguePages.length) return;
    if (dialoguePageIndex + 1 < dialoguePages.length) { dialoguePageIndex += 1; showDialoguePage(); }
    else {
      const next = queuedDialogue.shift();
      readingLongMessage = false;
      if (next) {
        openCompactDialogue(next, dialogueRoom);
        if (!readingLongMessage) window.api.readingDialogue(false);
      }
      else closeCompactDialogue();
    }
  }
  function closeCompactDialogue() {
    els.compactDialogue.classList.add('hidden');
    dialoguePages = [];
    clearTimeout(pageTimer);
    queuedDialogue.length = 0;
    dialogueRoom = null;
    readingLongMessage = false;
    window.api.readingDialogue(false);
  }
  els.dialogueText.addEventListener('click', advanceCompactDialogue);
  els.dialogueText.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); advanceCompactDialogue(); }
  });
  els.dialoguePortrait.addEventListener('click', advanceCompactDialogue);
  els.btnCloseDialogue.addEventListener('click', (event) => { event.stopPropagation(); closeCompactDialogue(); });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !els.compactDialogue.classList.contains('hidden')) closeCompactDialogue();
  });

  return {
    open: openCompactDialogue,
    close: closeCompactDialogue,
    reschedule: scheduleDialoguePage,
    changeRoom(roomId) {
      if (dialogueRoom && dialogueRoom !== roomId) closeCompactDialogue();
    }
  };
};
