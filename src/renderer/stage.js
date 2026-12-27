'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const stage = byId('worldStage');
  const camera = byId('mapCameraControls');
  const caption = byId('compactDialogue');
  const style = byId('captionStyle');

  byId('newsPanel').addEventListener('click', event => {
    if (event.target.closest('button')) byId('newsPanel').hidePopover();
  });
  function toggleCamera() {
    camera.hidden = !camera.hidden;
    localStorage.showCamera = String(!camera.hidden);
  }
  camera.hidden = localStorage.showCamera !== 'true';
  byId('openAudience').onclick = () => window.api.openAudience();
  byId('cameraToggle').onclick = toggleCamera;
  style.value = localStorage.captionStyle || 'portrait';
  style.onchange = () => {
    document.body.dataset.captions = localStorage.captionStyle = style.value;
  };
  style.onchange();
  const quality = byId('lowGraphics');
  quality.checked = localStorage.lowGraphics === 'true';
  quality.onchange = () => {
    localStorage.lowGraphics = String(quality.checked);
    document.body.classList.toggle('low-graphics', quality.checked);
  };
  quality.onchange();

  function place(panel, x, y) {
    const bounds = stage.getBoundingClientRect();
    const limit = (value, max) => Math.max(0, Math.min(value, max));
    panel.style.left = limit(x, bounds.width - panel.offsetWidth) + 'px';
    panel.style.top = limit(y, bounds.height - panel.offsetHeight) + 'px';
    panel.classList.add('moved');
  }

  for (const panel of [caption, camera, byId("viewDock")]) {
    const handle = panel.querySelector('.compact-dialogue-heading') || panel;
    handle.classList.add('grip');
    handle.addEventListener('pointerdown', event => {
      if (event.button || event.target.closest('button')) return;
      const rect = panel.getBoundingClientRect();
      const bounds = stage.getBoundingClientRect();
      handle.setPointerCapture(event.pointerId);
      handle.onpointermove = move => {
        place(panel, rect.left - bounds.left + move.clientX - event.clientX,
          rect.top - bounds.top + move.clientY - event.clientY);
      };
      handle.onlostpointercapture = () => {
        handle.onpointermove = null;
        if (panel.classList.contains('moved')) {
          localStorage[panel.id] = JSON.stringify([parseFloat(panel.style.left), parseFloat(panel.style.top)]);
        }
      };
    });
    const restore = () => {
      if (panel.offsetWidth && localStorage[panel.id]) place(panel, ...JSON.parse(localStorage[panel.id]));
    };
    const resize = new ResizeObserver(restore);
    resize.observe(stage);
    resize.observe(panel);
  }
  byId('resetLayout').onclick = () => {
    for (const panel of [caption, camera, byId("viewDock")]) {
      localStorage.removeItem(panel.id);
      panel.classList.remove('moved');
      panel.style.left = panel.style.top = '';
    }
  };
  stage.addEventListener('contextmenu', event => {
    event.preventDefault();
    if (camera.hidden) toggleCamera();
    const rect = stage.getBoundingClientRect();
    place(camera, event.clientX - rect.left, event.clientY - rect.top);
  });
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.repeat ||
        event.target.closest('input,textarea,select,[contenteditable]') ||
        byId('gameView').classList.contains('hidden') || document.querySelector('.modal-backdrop:not(.hidden)')) return;
    const key = event.key.toLowerCase();
    if (key === 'c') toggleCamera();
    if (key === 'f') window.PixelMap.toggleFollow();
    if (key === 'r') window.PixelMap.resetCamera();
    if (key === 'h') document.body.classList.toggle('hide-ui');
  });
})();
