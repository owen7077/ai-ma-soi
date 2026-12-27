'use strict';

// Quiet synthesized ambience and phase cues, enabled by a user gesture.
(() => {
  const toggle = document.getElementById('soundToggle');
  let context;
  let sequence;
  let step = 0;
  let night = false;

  function tone(hz, duration, volume, offset = 0) {
    const start = context.currentTime + offset;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + duration * 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(context.destination);
    osc.start(start);
    osc.stop(start + duration);
  }

  function ambient() {
    const root = (night ? 73.42 : 110) * [1, 1.2, 0.89, 1.33][step++ % 4];
    tone(root, 6, 0.045);
    tone(root * 1.5, 4, 0.023, 0.6);
    tone(root * 3.01, 3, 0.012, 1.4);
  }

  window.gameSound = {
    cue(phase) {
      night = phase === 'NIGHT';
      if (!context) return;
      tone(night ? 392 : 294, 0.65, 0.055);
      tone(night ? 196 : 440, 1.1, 0.04, 0.17);
    }
  };

  toggle.addEventListener('click', () => {
    if (context) {
      clearInterval(sequence);
      context.close();
      context = null;
    } else {
      context = new AudioContext();
      ambient();
      sequence = setInterval(ambient, 4400);
    }
    toggle.textContent = context ? 'Tắt âm thanh' : 'Bật âm thanh';
    toggle.setAttribute('aria-pressed', String(Boolean(context)));
  });
})();
