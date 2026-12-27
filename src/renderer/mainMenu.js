(function () {
  'use strict';

  const VERT_SRC = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  // Volumetric Blood-Moon & Subterranean Glass Skylight Sanctuary Shader
  const FRAG_SRC = `
    precision highp float;
    varying vec2 v_uv;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec2 u_mouse;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
      for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p = rot * p * 2.03 + vec2(1.7, 9.2);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = v_uv;
      float aspect = u_res.x / max(u_res.y, 1.0);
      vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
      vec2 parallax = (u_mouse - 0.5) * vec2(0.08, 0.05);

      // 1. Deep midnight sky & subterranean chamber gradient
      vec3 col = mix(vec3(0.020, 0.028, 0.052), vec3(0.055, 0.082, 0.145), smoothstep(-0.45, 0.55, p.y));

      // 2. Overhead Blood-Silver Moon & Eclipse Halo seen through grand skylight
      vec2 moonPos = vec2(0.24 * aspect, 0.27) + parallax * 0.65;
      float moonDist = length(p - moonPos);
      float moonDisc = smoothstep(0.115, 0.106, moonDist);
      float moonCrater = fbm((p - moonPos) * 22.0 + 3.4);
      vec3 moonSurface = mix(vec3(0.88, 0.93, 1.0), vec3(0.64, 0.74, 0.92), moonCrater * 0.65);
      float pulse = 0.5 + 0.5 * sin(u_time * 0.55);
      vec3 haloCool = vec3(0.20, 0.48, 0.78) * exp(-moonDist * 4.2) * 0.75;
      vec3 haloCrimson = vec3(0.72, 0.14, 0.22) * exp(-moonDist * 2.6) * (0.24 + 0.14 * pulse);
      col += haloCool + haloCrimson;
      col = mix(col, moonSurface, moonDisc * 0.92);

      // 3. Overhead Iron Skylight Mullion Frame & Volumetric God-Rays
      vec2 rayOrigin = moonPos + vec2(0.0, 0.06);
      vec2 toPix = p - rayOrigin;
      float rayAngle = atan(toPix.x, -toPix.y);
      float rayLen = length(toPix);
      float mullionBars = sin(rayAngle * 14.0 + parallax.x * 3.0);
      float shafts = smoothstep(-0.2, 0.85, mullionBars) * smoothstep(1.45, 0.08, rayLen) * smoothstep(0.36, -0.45, p.y + 0.12);
      float rayNoise = fbm(vec2(rayAngle * 4.5, rayLen * 2.4 - u_time * 0.16));
      shafts *= (0.45 + 0.75 * rayNoise);
      col += mix(vec3(0.16, 0.36, 0.58), vec3(0.78, 0.56, 0.30), 0.32) * shafts * 0.38;

      // 4. Architectural Bunker Pillars & Tall Arched Windows in background depth
      float archX = abs(fract((p.x - parallax.x * 1.1) * 1.35 + 0.5) - 0.5);
      float pillarMask = smoothstep(0.34, 0.38, archX);
      float windowArch = smoothstep(0.32, 0.29, archX) * smoothstep(-0.34, -0.30, p.y) * smoothstep(0.26, 0.18, p.y + archX * 0.55);
      // Window cross mullions
      float winMullion = step(0.014, abs(archX - 0.14)) * step(0.012, abs(p.y + 0.05));
      float winGlow = windowArch * winMullion * (0.35 + 0.25 * fbm(p * 3.5 + u_time * 0.06));
      col += vec3(0.12, 0.26, 0.44) * winGlow * 0.55;
      col *= mix(1.0, 0.42, pillarMask * smoothstep(0.45, -0.45, p.y));

      // 5. Perspective Checkered Stone Floor Reflection & Warm Torch Bounce Light
      if (p.y < -0.18) {
        float fy = -0.18 - p.y;
        float perspZ = 0.22 / max(fy + 0.035, 0.035);
        vec2 floorUv = vec2((p.x - parallax.x * 1.4) * perspZ, perspZ + u_time * 0.12);
        vec2 tile = fract(floorUv * 0.85);
        float grout = smoothstep(0.04, 0.08, tile.x) * smoothstep(0.04, 0.08, tile.y);
        float checker = mod(floor(floorUv.x * 0.85) + floor(floorUv.y * 0.85), 2.0);
        vec3 stone = mix(vec3(0.045, 0.060, 0.095), vec3(0.068, 0.088, 0.132), checker) * (0.65 + 0.35 * grout);
        // Skylight pool reflection on stone floor
        float pool = exp(-length(vec2((p.x - moonPos.x * 0.45) * 1.25, (p.y + 0.33) * 2.4)) * 3.4);
        stone += vec3(0.18, 0.34, 0.52) * pool * 0.65;
        // Warm lantern bounce on left & right wings
        float warmL = exp(-length(p - vec2(-0.52 * aspect, -0.26)) * 3.8);
        float warmR = exp(-length(p - vec2(0.52 * aspect, -0.26)) * 3.8);
        float flicker = 0.88 + 0.12 * sin(u_time * 7.3 + sin(u_time * 3.1));
        stone += vec3(0.95, 0.52, 0.18) * (warmL + warmR) * 0.42 * flicker;
        col = mix(col, stone, smoothstep(-0.18, -0.25, p.y));
      }

      // 6. Layered Drifting Volumetric Fog
      float fog1 = fbm(p * vec2(1.8, 2.6) + vec2(u_time * 0.07, -u_time * 0.03) + parallax);
      float fog2 = fbm(p * vec2(3.4, 4.2) - vec2(u_time * 0.11, u_time * 0.02));
      float fogMask = smoothstep(0.24, 0.86, fog1 * 0.65 + fog2 * 0.45) * smoothstep(0.45, -0.42, p.y);
      vec3 fogColor = mix(vec3(0.09, 0.15, 0.25), vec3(0.24, 0.34, 0.48), shafts);
      col = mix(col, fogColor, fogMask * 0.44);

      // 7. Floating Ember & Moon-Dust Particles (2 depth planes)
      for (int layer = 0; layer < 2; layer++) {
        float fl = float(layer);
        float scale = 14.0 + fl * 10.0;
        vec2 drift = vec2(sin(u_time * 0.2 + fl) * 0.4, -u_time * (0.32 + fl * 0.18));
        vec2 gp = p * scale + drift + parallax * (2.0 + fl * 2.0);
        vec2 cell = floor(gp);
        vec2 local = fract(gp) - 0.5;
        float rnd = hash(cell + fl * 37.0);
        if (rnd > 0.76) {
          vec2 jitter = vec2(hash(cell + 1.3) - 0.5, hash(cell + 7.1) - 0.5) * 0.55;
          jitter.x += sin(u_time * (1.4 + rnd) + rnd * 6.28) * 0.12;
          float d = length(local - jitter);
          float spark = smoothstep(0.09, 0.01, d) * (0.45 + 0.55 * sin(u_time * 3.0 + rnd * 19.0));
          vec3 sparkCol = rnd > 0.90 ? vec3(1.0, 0.62, 0.24) : vec3(0.62, 0.86, 1.0);
          col += sparkCol * spark * (0.65 - fl * 0.22);
        }
      }

      // 8. Cinematic Vignette, Subtle Film Grain & ACES-like Tone Curve
      float vig = smoothstep(1.28, 0.28, length(p * vec2(0.82, 1.08)));
      col *= mix(0.32, 1.06, vig);
      col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
      float grain = (hash(uv * u_res + fract(u_time) * 100.0) - 0.5) * 0.018;
      col = clamp(col + grain, 0.0, 1.0);

      gl_FragColor = vec4(pow(col, vec3(0.94)), 1.0);
    }
  `;

  let menuView = null;
  let canvas = null;
  let gl = null;
  let ctx2d = null;
  let program = null;
  let posBuffer = null;
  let uRes = null;
  let uTime = null;
  let uMouse = null;
  let rafId = null;
  let startMs = 0;
  let lastDrawMs = 0;
  let isOpen = true;
  let mouseX = 0.5;
  let mouseY = 0.42;
  let targetMouseX = 0.5;
  let targetMouseY = 0.42;

  function compileShader(glCtx, type, src) {
    const sh = glCtx.createShader(type);
    glCtx.shaderSource(sh, src);
    glCtx.compileShader(sh);
    if (!glCtx.getShaderParameter(sh, glCtx.COMPILE_STATUS)) {
      glCtx.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function initWebGL() {
    if (!canvas) return false;
    try {
      gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }) ||
           canvas.getContext('experimental-webgl', { alpha: false, antialias: false });
    } catch (_) {
      gl = null;
    }
    if (!gl) {
      ctx2d = canvas.getContext('2d');
      return false;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      gl = null;
      ctx2d = canvas.getContext('2d');
      return false;
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl = null;
      ctx2d = canvas.getContext('2d');
      return false;
    }

    program = prog;
    posBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    uRes = gl.getUniformLocation(program, 'u_res');
    uTime = gl.getUniformLocation(program, 'u_time');
    uMouse = gl.getUniformLocation(program, 'u_mouse');
    return true;
  }

  function resizeCanvas() {
    if (!canvas) return;
    const low = document.body.classList.contains('low-graphics');
    const dpr = low ? 0.65 : Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(320, Math.round((window.innerWidth || 1280) * dpr));
    const h = Math.max(200, Math.round((window.innerHeight || 720) * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      if (gl) gl.viewport(0, 0, w, h);
    }
  }

  function drawFallback2D(tSec) {
    if (!ctx2d || !canvas) return;
    const w = canvas.width;
    const h = canvas.height;
    const g = ctx2d.createRadialGradient(w * 0.64, h * 0.24, 12, w * 0.5, h * 0.55, Math.max(w, h) * 0.78);
    g.addColorStop(0, '#1e3a5f');
    g.addColorStop(0.45, '#0f172a');
    g.addColorStop(1, '#050811');
    ctx2d.fillStyle = g;
    ctx2d.fillRect(0, 0, w, h);

    const pulse = 0.16 + 0.05 * Math.sin(tSec * 1.1);
    ctx2d.fillStyle = `rgba(225, 29, 72, ${pulse.toFixed(3)})`;
    ctx2d.beginPath();
    ctx2d.arc(w * 0.64, h * 0.24, Math.min(w, h) * 0.14, 0, Math.PI * 2);
    ctx2d.fill();
  }

  function renderLoop(nowMs) {
    if (!isOpen || document.hidden) {
      rafId = null;
      return;
    }
    const low = document.body.classList.contains('low-graphics');
    const minInterval = low ? 90 : 28;
    if (lastDrawMs && nowMs - lastDrawMs < minInterval) {
      rafId = window.requestAnimationFrame(renderLoop);
      return;
    }
    lastDrawMs = nowMs;
    if (!startMs) startMs = nowMs;
    const tSec = (nowMs - startMs) * 0.001;

    resizeCanvas();
    mouseX += (targetMouseX - mouseX) * 0.08;
    mouseY += (targetMouseY - mouseY) * 0.08;

    if (gl && program) {
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, tSec);
      gl.uniform2f(uMouse, mouseX, 1.0 - mouseY);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else {
      drawFallback2D(tSec);
    }

    rafId = window.requestAnimationFrame(renderLoop);
  }

  function startLoop() {
    if (!rafId && isOpen && !document.hidden) {
      lastDrawMs = 0;
      rafId = window.requestAnimationFrame(renderLoop);
    }
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function setMenuOpen(open) {
    isOpen = Boolean(open);
    if (!menuView) return;
    menuView.classList.toggle('hidden', !isOpen);
    document.body.classList.toggle('on-main-menu', isOpen);
    if (isOpen) {
      syncShaderQualityLabel();
      startLoop();
    } else {
      stopLoop();
    }
  }

  function syncShaderQualityLabel() {
    const btn = document.getElementById('btnMenuShaderToggle');
    if (!btn) return;
    const low = document.body.classList.contains('low-graphics');
    btn.textContent = low ? '⚡ Đồ họa: Nhẹ (Tiết kiệm GPU)' : '✨ Đồ họa Shader: Siêu cao (WebGL)';
    btn.setAttribute('aria-pressed', String(!low));
  }

  function syncResumeState({ activePhase = 'LOBBY', dayNumber = 0, autoSaveMeta = null } = {}) {
    const resumeBtn = document.getElementById('btnMenuResume');
    const resumeSub = document.getElementById('menuResumeSub');
    const playLabel = document.getElementById('menuPlayLabel');
    if (!resumeBtn) return;

    const hasLiveMatch = activePhase && activePhase !== 'LOBBY';
    if (hasLiveMatch) {
      resumeBtn.classList.remove('hidden');
      resumeBtn.dataset.resumeMode = 'live';
      if (resumeSub) {
        const pLabel = activePhase === 'NIGHT' ? 'Ban Đêm' : activePhase === 'PRE_GAME' ? 'Mở màn' : activePhase === 'ENDED' ? 'Kết thúc' : 'Ban Ngày';
        resumeSub.textContent = `Đang chạy · Ngày ${dayNumber || 1} (${pLabel})`;
      }
      if (playLabel) playLabel.textContent = 'Thiết lập Ván mới';
    } else if (autoSaveMeta && (autoSaveMeta.exists || autoSaveMeta.phase)) {
      resumeBtn.classList.remove('hidden');
      resumeBtn.dataset.resumeMode = 'autosave';
      if (resumeSub) {
        const pLabel = autoSaveMeta.phase === 'NIGHT' ? 'Ban Đêm' : autoSaveMeta.phase === 'PRE_GAME' ? 'Mở màn' : 'Ban Ngày';
        const alivePart = typeof autoSaveMeta.aliveCount === 'number' ? ` · ${autoSaveMeta.aliveCount} người sống` : '';
        resumeSub.textContent = `Bản tự lưu · Ngày ${autoSaveMeta.dayNumber || 1} (${pLabel})${alivePart}`;
      }
      if (playLabel) playLabel.textContent = 'Chơi mới (Vào Khu Cách Ly)';
    } else {
      resumeBtn.classList.add('hidden');
      resumeBtn.dataset.resumeMode = '';
      if (playLabel) playLabel.textContent = 'Bắt đầu chơi (Play)';
    }
  }

  function mount(handlers = {}) {
    menuView = document.getElementById('mainMenuView');
    canvas = document.getElementById('mainMenuCanvas');
    if (!menuView || !canvas) return;

    initWebGL();
    document.body.classList.add('on-main-menu');

    window.addEventListener('mousemove', (ev) => {
      if (!isOpen) return;
      targetMouseX = Math.max(0, Math.min(1, ev.clientX / Math.max(1, window.innerWidth)));
      targetMouseY = Math.max(0, Math.min(1, ev.clientY / Math.max(1, window.innerHeight)));
    }, { passive: true });

    window.addEventListener('resize', () => {
      if (isOpen) resizeCanvas();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopLoop();
      else if (isOpen) startLoop();
    });

    const btnPlay = document.getElementById('btnMenuPlay');
    const btnResume = document.getElementById('btnMenuResume');
    const btnLoad = document.getElementById('btnMenuLoad');
    const btnHof = document.getElementById('btnMenuHof');
    const btnSettings = document.getElementById('btnMenuSettings');
    const btnShader = document.getElementById('btnMenuShaderToggle');
    const btnAudience = document.getElementById('btnMenuAudience');

    if (btnPlay) {
      btnPlay.addEventListener('click', () => {
        if (typeof handlers.onPlayNew === 'function') handlers.onPlayNew();
        setMenuOpen(false);
      });
    }
    if (btnResume) {
      btnResume.addEventListener('click', () => {
        const mode = btnResume.dataset.resumeMode;
        if (mode === 'live') {
          setMenuOpen(false);
        } else if (typeof handlers.onResumeAutoSave === 'function') {
          handlers.onResumeAutoSave();
        }
      });
    }
    if (btnLoad) {
      btnLoad.addEventListener('click', () => {
        const target = document.getElementById('btnLoadGame');
        if (target) target.click();
      });
    }
    if (btnHof) {
      btnHof.addEventListener('click', () => {
        const target = document.getElementById('btnHallOfFame');
        if (target) target.click();
      });
    }
    if (btnSettings) {
      btnSettings.addEventListener('click', () => {
        const target = document.getElementById('btnSettings');
        if (target) target.click();
      });
    }
    if (btnShader) {
      btnShader.addEventListener('click', () => {
        const lowCheck = document.getElementById('lowGraphics');
        if (lowCheck) {
          lowCheck.checked = !lowCheck.checked;
          lowCheck.dispatchEvent(new Event('change'));
        } else {
          document.body.classList.toggle('low-graphics');
        }
        syncShaderQualityLabel();
      });
    }
    if (btnAudience) {
      btnAudience.addEventListener('click', () => {
        const target = document.getElementById('openAudience');
        if (target) target.click();
      });
    }

    document.querySelectorAll('[data-open-main-menu]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pop = document.getElementById('appearancePopover');
        if (pop) pop.classList.add('hidden');
        if (typeof handlers.onOpenMenu === 'function') handlers.onOpenMenu();
        setMenuOpen(true);
      });
    });

    const lowCheck = document.getElementById('lowGraphics');
    if (lowCheck) {
      lowCheck.addEventListener('change', syncShaderQualityLabel);
    }

    syncShaderQualityLabel();
    startLoop();
  }

  const MainMenuAPI = {
    mount,
    open: () => setMenuOpen(true),
    close: () => setMenuOpen(false),
    isOpen: () => isOpen,
    syncResumeState,
    syncShaderQualityLabel
  };

  if (typeof window !== 'undefined') {
    window.MainMenu = MainMenuAPI;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MainMenuAPI;
  }
})();
