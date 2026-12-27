'use strict';

function syncQuality() {
  document.body.classList.toggle('low-graphics', localStorage.lowGraphics === 'true');
}
window.addEventListener('storage', syncQuality);
syncQuality();

const subtitle = document.querySelector('output');
let lastId;
let timer;
PixelMap.mount(document.querySelector('canvas'), { followMode: true });
window.onView(state => {
  PixelMap.update(state, { revealRoles: false });
  const msg = state.publicMessages.at(-1);
  if (lastId === msg?.id) return;
  lastId = msg?.id;
  clearTimeout(timer);
  subtitle.textContent = '';
  if (!msg) return;
  const pages = msg.content.match(/.{1,160}(?:\s|$)|\S+/gu) || [];
  function next() {
    const page = pages.shift();
    subtitle.textContent = page ? (msg.playerName || 'Quản trò') + ' · ' + page.trim() : '';
    if (page) timer = setTimeout(next, Math.max(3500, page.length * 55));
  }
  next();
});
document.addEventListener('keydown', event => {
  if (event.key.toLowerCase() === 'f') PixelMap.toggleFollow();
  if (event.key.toLowerCase() === 'r') PixelMap.resetCamera();
});
