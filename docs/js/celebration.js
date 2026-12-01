/**
 * Experiencia de Celebración Navideña — Pantalla Completa (100vw × 100dvh)
 * Motor cinematográfico de 4 tiempos: transición, confeti/estrellas doradas,
 * árbol/regalos/globos/luces, mensaje personalizado y música navideña opcional.
 */
(function () {
  const stage = document.getElementById('celebration-stage');
  if (!stage) return;

  const canvas = document.getElementById('celebration-canvas');
  const ctx = canvas ? canvas.getContext('2d') : null;
  const garlandHost = document.getElementById('celebration-garland');
  const bokehHost = document.getElementById('celebration-bokeh');
  const balloonsHost = document.getElementById('celebration-balloons');
  const nameEl = document.getElementById('celebration-child-name');
  const btnAnother = document.getElementById('btn-celebration-another');
  const autoCloseFill = document.getElementById('celebration-autoclose-fill');
  const btnSound = document.getElementById('btn-celebration-sound');
  const soundLabel = document.getElementById('celebration-sound-label');
  const soundIconOn = document.getElementById('celebration-sound-icon-on');
  const soundIconOff = document.getElementById('celebration-sound-icon-off');

  const DEFAULT_AUTO_CLOSE_MS = 9000;
  const BULB_COLORS = ['gold', 'red', 'green', 'amber', 'ice'];
  const CONFETTI_COLORS = [
    '#facc15',
    '#fef08a',
    '#dc2626',
    '#ef4444',
    '#16a34a',
    '#4ade80',
    '#ffffff',
    '#f59e0b',
  ];

  let isOpen = false;
  let isClosing = false;
  let onRegisterAnotherCb = null;
  let stageTimers = [];
  let autoCloseTimer = null;
  let closeTransitionTimer = null;
  let rafId = null;
  let lastTime = 0;
  let width = 0;
  let height = 0;
  let dpr = 1;

  let snowFlakes = [];
  let glowMotes = [];
  let confetti = [];
  let starBursts = [];
  let nextSparkleAt = 0;

  // ==========================================================================
  // Música Navideña Instrumental (Web Audio API — caja musical / celesta suave)
  // ==========================================================================
  const NOTE_FREQ = {
    C4: 261.63,
    D4: 293.66,
    E4: 329.63,
    F4: 349.23,
    G4: 392.0,
    A4: 440.0,
    B4: 493.88,
    C5: 523.25,
    D5: 587.33,
    E5: 659.25,
    F5: 698.46,
    G5: 783.99,
    A5: 880.0,
  };

  // Melodía navideña instrumental alegre (Jingle Bells + We Wish You a Merry Christmas)
  const MELODY = [
    // Jingle Bells (estribillo)
    ['E5', 0.34, 'C4'],
    ['E5', 0.34, null],
    ['E5', 0.68, 'G4'],
    ['E5', 0.34, 'C4'],
    ['E5', 0.34, null],
    ['E5', 0.68, 'G4'],
    ['E5', 0.34, 'C4'],
    ['G5', 0.34, null],
    ['C5', 0.46, 'E4'],
    ['D5', 0.22, null],
    ['E5', 1.1, 'C4'],
    ['F5', 0.34, 'F4'],
    ['F5', 0.34, null],
    ['F5', 0.46, 'A4'],
    ['F5', 0.22, null],
    ['F5', 0.34, 'C4'],
    ['E5', 0.34, null],
    ['E5', 0.34, 'G4'],
    ['E5', 0.34, null],
    ['E5', 0.34, 'G4'],
    ['D5', 0.34, 'D4'],
    ['D5', 0.34, null],
    ['E5', 0.34, 'G4'],
    ['D5', 0.68, 'G4'],
    ['G5', 0.68, 'B4'],
    // Pausa suave
    [null, 0.35, null],
    // We Wish You a Merry Christmas (frase principal)
    ['G4', 0.36, null],
    ['C5', 0.36, 'C4'],
    ['C5', 0.2, null],
    ['D5', 0.2, null],
    ['C5', 0.2, null],
    ['B4', 0.2, null],
    ['A4', 0.36, 'F4'],
    ['A4', 0.36, null],
    ['A4', 0.36, null],
    ['D5', 0.36, 'G4'],
    ['D5', 0.2, null],
    ['E5', 0.2, null],
    ['D5', 0.2, null],
    ['C5', 0.2, null],
    ['B4', 0.36, 'G4'],
    ['G4', 0.36, null],
    ['G4', 0.36, null],
    ['E5', 0.36, 'C4'],
    ['E5', 0.2, null],
    ['F5', 0.2, null],
    ['E5', 0.2, null],
    ['D5', 0.2, null],
    ['C5', 0.36, 'A4'],
    ['A4', 0.36, null],
    ['G4', 0.2, null],
    ['G4', 0.2, null],
    ['A4', 0.36, 'F4'],
    ['D5', 0.36, 'G4'],
    ['B4', 0.36, 'G4'],
    ['C5', 1.05, 'C4'],
    [null, 0.6, null],
  ];

  let audioCtx = null;
  let masterGain = null;
  let soundEnabled = false;
  let melodyTimer = null;
  let melodyIdx = 0;
  let audioUnlocked = false;

  function updateSoundButtonUI() {
    if (!btnSound) return;
    btnSound.setAttribute('aria-pressed', String(soundEnabled));
    if (soundLabel) {
      soundLabel.textContent = soundEnabled ? 'Silenciar' : 'Activar sonido';
    }
    if (soundIconOn) soundIconOn.classList.toggle('hidden', !soundEnabled);
    if (soundIconOff) soundIconOff.classList.toggle('hidden', soundEnabled);
  }

  function ensureAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.28;
      masterGain.connect(audioCtx.destination);
    }
    return audioCtx;
  }

  function unlockAudio() {
    const ctxAudio = ensureAudioContext();
    if (!ctxAudio) return;
    try {
      if (ctxAudio.state === 'suspended') {
        const res = ctxAudio.resume();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
      if (!audioUnlocked && typeof ctxAudio.createBuffer === 'function') {
        const buffer = ctxAudio.createBuffer(1, 1, 22050);
        const source = ctxAudio.createBufferSource();
        source.buffer = buffer;
        source.connect(ctxAudio.destination);
        source.start(0);
        audioUnlocked = true;
      }
    } catch {
      // Ignorar si el navegador restringe el pre-desbloqueo
    }
  }

  // Pre-desbloquear audio en el primer gesto del usuario en la página
  ['pointerdown', 'touchstart', 'keydown'].forEach((evtName) => {
    window.addEventListener(evtName, unlockAudio, { once: true, passive: true });
  });

  function playBellTone(freq, durationSec, volume = 0.26, delaySec = 0) {
    if (!audioCtx || !masterGain || !freq) return;
    const now = audioCtx.currentTime + delaySec;

    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const env = audioCtx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);

    const osc2Gain = audioCtx.createGain();
    osc2Gain.gain.value = 0.22;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    env.gain.exponentialRampToValueAtTime(volume * 0.35, now + durationSec * 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec + 0.38);

    osc1.connect(env);
    osc2.connect(osc2Gain);
    osc2Gain.connect(env);
    env.connect(masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + durationSec + 0.42);
    osc2.stop(now + durationSec + 0.42);
  }

  function playSparkleChime() {
    if (!audioCtx || !soundEnabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      playBellTone(f, 0.45, 0.2, idx * 0.075);
    });
  }

  function scheduleNextMelodyNote() {
    if (!soundEnabled || !isOpen || !audioCtx || audioCtx.state !== 'running') return;
    const [noteName, durSec, bassName] = MELODY[melodyIdx % MELODY.length];
    melodyIdx = (melodyIdx + 1) % MELODY.length;

    if (noteName && NOTE_FREQ[noteName]) {
      playBellTone(NOTE_FREQ[noteName], durSec, 0.28, 0);
    }
    if (bassName && NOTE_FREQ[bassName]) {
      playBellTone(NOTE_FREQ[bassName], durSec * 1.4, 0.14, 0);
    }

    melodyTimer = window.setTimeout(scheduleNextMelodyNote, Math.max(120, Math.round(durSec * 1000)));
  }

  function stopMusic() {
    if (melodyTimer) {
      clearTimeout(melodyTimer);
      melodyTimer = null;
    }
    if (audioCtx && masterGain) {
      try {
        masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
        masterGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
      } catch {
        // Ignorar
      }
    }
    soundEnabled = false;
    updateSoundButtonUI();
  }

  async function startMusic(playFanfare = false) {
    const ctxAudio = ensureAudioContext();
    if (!ctxAudio) return false;
    try {
      if (ctxAudio.state === 'suspended') {
        await ctxAudio.resume();
      }
      if (ctxAudio.state !== 'running') {
        soundEnabled = false;
        updateSoundButtonUI();
        // Reintento automático si el usuario toca la pantalla durante la celebración
        stage.addEventListener(
          'pointerdown',
          () => {
            if (isOpen && !soundEnabled) startMusic(false);
          },
          { once: true, passive: true }
        );
        return false;
      }
      if (masterGain) {
        masterGain.gain.cancelScheduledValues(ctxAudio.currentTime);
        masterGain.gain.setValueAtTime(0.28, ctxAudio.currentTime);
      }
      soundEnabled = true;
      updateSoundButtonUI();
      if (melodyTimer) clearTimeout(melodyTimer);
      melodyIdx = 0;
      if (playFanfare) {
        playSparkleChime();
        melodyTimer = window.setTimeout(scheduleNextMelodyNote, 480);
      } else {
        scheduleNextMelodyNote();
      }
      return true;
    } catch {
      soundEnabled = false;
      updateSoundButtonUI();
      return false;
    }
  }

  // ==========================================================================
  // Construcción de Escenografía: Guirnalda, Bokeh y Globos Flotantes
  // ==========================================================================
  function buildGarland() {
    if (!garlandHost) return;
    const vw = Math.max(320, window.innerWidth);
    const isCompact = vw <= 600;
    const spacing = isCompact ? 34 : 52;
    const count = Math.max(10, Math.min(34, Math.floor(vw / spacing)));
    const step = vw / count;
    const sag = isCompact ? 11 : 15;
    const svgH = isCompact ? 34 : 46;

    let pathD = 'M 0 3';
    for (let i = 0; i < count; i += 1) {
      const x1 = i * step;
      const x2 = (i + 1) * step;
      const cx = (x1 + x2) / 2;
      pathD += ` Q ${cx.toFixed(1)} ${(3 + sag).toFixed(1)} ${x2.toFixed(1)} 3`;
    }

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'celebration-garland-svg');
    svg.setAttribute('viewBox', `0 0 ${vw} ${svgH}`);
    svg.setAttribute('preserveAspectRatio', 'none');

    const wire = document.createElementNS(ns, 'path');
    wire.setAttribute('d', pathD);
    wire.setAttribute('fill', 'none');
    wire.setAttribute('stroke', 'rgba(134, 239, 172, 0.42)');
    wire.setAttribute('stroke-width', isCompact ? '2.2' : '2.8');

    const tinsel = document.createElementNS(ns, 'path');
    tinsel.setAttribute('d', pathD);
    tinsel.setAttribute('fill', 'none');
    tinsel.setAttribute('stroke', 'rgba(254, 240, 138, 0.72)');
    tinsel.setAttribute('stroke-width', '1');
    tinsel.setAttribute('stroke-dasharray', '5 6');

    svg.append(wire, tinsel);

    const frag = document.createDocumentFragment();
    frag.appendChild(svg);

    for (let i = 0; i < count; i += 1) {
      const cx = (i + 0.5) * step;
      const topY = 2.5 + sag * 0.5;
      const color = BULB_COLORS[i % BULB_COLORS.length];

      const wrap = document.createElement('span');
      wrap.className = `celeb-bulb-wrap celeb-bulb-${color}`;
      wrap.style.left = `${((cx / vw) * 100).toFixed(3)}%`;
      wrap.style.top = `${topY.toFixed(1)}px`;
      wrap.style.setProperty('--twinkle-delay', `${((i * 0.31) % 2.4).toFixed(2)}s`);
      wrap.style.setProperty('--twinkle-dur', `${(1.8 + (i % 4) * 0.36).toFixed(2)}s`);
      wrap.style.setProperty('--sway-delay', `${((i * 0.43) % 3).toFixed(2)}s`);

      const cap = document.createElement('span');
      cap.className = 'celeb-bulb-cap';
      const bulb = document.createElement('span');
      bulb.className = 'celeb-bulb';
      wrap.append(cap, bulb);
      frag.appendChild(wrap);
    }

    garlandHost.innerHTML = '';
    garlandHost.appendChild(frag);
  }

  function buildBokeh() {
    if (!bokehHost || bokehHost.children.length > 0) return;
    const orbs = [
      { left: '8%', top: '18%', size: 84, color: 'rgba(254, 240, 138, 0.22)', dur: 8.5, delay: 0 },
      { left: '82%', top: '14%', size: 96, color: 'rgba(250, 204, 21, 0.2)', dur: 9.8, delay: 1.2 },
      { left: '22%', top: '68%', size: 70, color: 'rgba(248, 113, 113, 0.18)', dur: 10.4, delay: 0.7 },
      { left: '74%', top: '62%', size: 88, color: 'rgba(74, 222, 128, 0.16)', dur: 9.2, delay: 1.8 },
      { left: '48%', top: '20%', size: 64, color: 'rgba(254, 249, 195, 0.2)', dur: 7.6, delay: 0.4 },
      { left: '90%', top: '44%', size: 62, color: 'rgba(250, 204, 21, 0.18)', dur: 11, delay: 2.1 },
      { left: '14%', top: '44%', size: 58, color: 'rgba(254, 240, 138, 0.18)', dur: 8.8, delay: 1.5 },
    ];
    const frag = document.createDocumentFragment();
    orbs.forEach((o, i) => {
      const el = document.createElement('span');
      el.className = 'celebration-bokeh-orb';
      el.style.left = o.left;
      el.style.top = o.top;
      el.style.width = `${o.size}px`;
      el.style.height = `${o.size}px`;
      el.style.background = `radial-gradient(circle, ${o.color} 0%, transparent 72%)`;
      el.style.setProperty('--dur', `${o.dur}s`);
      el.style.setProperty('--delay', `${o.delay}s`);
      el.style.setProperty('--dx', `${i % 2 === 0 ? 16 : -16}px`);
      el.style.setProperty('--dy', `${i % 2 === 0 ? -24 : 20}px`);
      frag.appendChild(el);
    });
    bokehHost.appendChild(frag);
  }

  function createBalloonSvg(light, mid, dark, idSuffix) {
    return `<svg viewBox="0 0 64 112" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <radialGradient id="bg_${idSuffix}" cx="35%" cy="28%" r="68%">
          <stop offset="0%" stop-color="${light}" />
          <stop offset="52%" stop-color="${mid}" />
          <stop offset="100%" stop-color="${dark}" />
        </radialGradient>
      </defs>
      <path d="M32 76 C30 88, 36 96, 31 110" stroke="rgba(254, 240, 138, 0.72)" stroke-width="1.6" stroke-linecap="round" fill="none"/>
      <polygon points="28,74 36,74 32,79" fill="${dark}"/>
      <ellipse cx="32" cy="39" rx="25" ry="33" fill="url(#bg_${idSuffix})"/>
      <ellipse cx="23" cy="26" rx="6.5" ry="11.5" transform="rotate(-18 23 26)" fill="rgba(255,255,255,0.48)"/>
      <circle cx="19" cy="18" r="2.2" fill="rgba(255,255,255,0.72)"/>
    </svg>`;
  }

  function buildBalloons() {
    if (!balloonsHost) return;
    const isMobile = window.innerWidth <= 600;
    const palette = [
      ['#fecaca', '#dc2626', '#7f1d1d'], // Rojo navideño
      ['#fef9c3', '#eab308', '#92400e'], // Dorado brillante
      ['#bbf7d0', '#16a34a', '#14532d'], // Verde pino
      ['#ffffff', '#e2e8f0', '#94a3b8'], // Blanco nieve perlado
      ['#fde68a', '#f59e0b', '#9a3412'], // Ámbar dorado
    ];
    const specs = isMobile
      ? [
          { x: '4%', w: 40, dur: 11.5, delay: 0.1 },
          { x: '18%', w: 34, dur: 13.2, delay: 2.2 },
          { x: '76%', w: 38, dur: 12.4, delay: 0.9 },
          { x: '87%', w: 42, dur: 14.0, delay: 3.1 },
          { x: '10%', w: 36, dur: 15.2, delay: 5.4 },
          { x: '82%', w: 35, dur: 13.8, delay: 6.8 },
        ]
      : [
          { x: '4%', w: 56, dur: 12.2, delay: 0.0 },
          { x: '13%', w: 46, dur: 14.5, delay: 2.0 },
          { x: '22%', w: 50, dur: 13.4, delay: 4.5 },
          { x: '74%', w: 48, dur: 13.8, delay: 1.1 },
          { x: '83%', w: 58, dur: 12.6, delay: 3.0 },
          { x: '91%', w: 46, dur: 15.0, delay: 5.2 },
          { x: '8%', w: 44, dur: 16.0, delay: 6.4 },
          { x: '88%', w: 50, dur: 14.2, delay: 7.6 },
        ];

    const frag = document.createDocumentFragment();
    specs.forEach((sp, idx) => {
      const [light, mid, dark] = palette[idx % palette.length];
      const div = document.createElement('div');
      div.className = 'celeb-balloon';
      div.style.setProperty('--x', sp.x);
      div.style.setProperty('--w', `${sp.w}px`);
      div.style.setProperty('--rise-dur', `${sp.dur}s`);
      div.style.setProperty('--rise-delay', `${sp.delay}s`);
      div.style.setProperty('--sway-dur', `${(3.6 + (idx % 3) * 0.9).toFixed(1)}s`);
      div.style.setProperty('--sway-delay', `${(idx * 0.4).toFixed(1)}s`);
      div.innerHTML = createBalloonSvg(light, mid, dark, `b${idx}`);
      frag.appendChild(div);
    });

    balloonsHost.innerHTML = '';
    balloonsHost.appendChild(frag);
  }

  // ==========================================================================
  // Motor Canvas HD: Confeti, Estrellas Doradas, Nieve y Partículas Luminosas
  // ==========================================================================
  function resizeCanvas() {
    if (!canvas || !ctx) return;
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initAmbientParticles() {
    const isMobile = width <= 600;
    const snowCount = isMobile ? 42 : 76;
    const moteCount = isMobile ? 26 : 46;

    snowFlakes = Array.from({ length: snowCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.4 + Math.random() * 2.8,
      vy: 18 + Math.random() * 34,
      vx: Math.random() * 14 - 7,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.35 + Math.random() * 0.55,
    }));

    glowMotes = Array.from({ length: moteCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.2 + Math.random() * 2.6,
      vy: -(10 + Math.random() * 22),
      vx: Math.random() * 12 - 6,
      phase: Math.random() * Math.PI * 2,
      twinkle: 2 + Math.random() * 3,
      isStar: Math.random() < 0.38,
    }));
  }

  function triggerConfettiExplosion(isInitial = true) {
    const isMobile = width <= 600;
    const confettiCount = isInitial ? (isMobile ? 95 : 155) : isMobile ? 28 : 44;
    const starCount = isInitial ? (isMobile ? 28 : 46) : isMobile ? 10 : 16;

    // 1. Explosión central + cañones laterales de confeti
    const origins = isInitial
      ? [
          { x: width * 0.5, y: height * 0.42, spread: Math.PI * 2, speedMin: 140, speedMax: 460 },
          { x: width * 0.1, y: height * 0.72, spread: Math.PI * 0.65, angleBase: -Math.PI * 0.32, speedMin: 240, speedMax: 520 },
          { x: width * 0.9, y: height * 0.72, spread: Math.PI * 0.65, angleBase: -Math.PI * 0.68, speedMin: 240, speedMax: 520 },
        ]
      : [{ x: width * (0.2 + Math.random() * 0.6), y: height * (0.18 + Math.random() * 0.25), spread: Math.PI * 2, speedMin: 70, speedMax: 230 }];

    for (let i = 0; i < confettiCount; i += 1) {
      const origin = origins[i % origins.length];
      const angle =
        origin.angleBase !== undefined
          ? origin.angleBase + (Math.random() - 0.5) * origin.spread
          : Math.random() * Math.PI * 2;
      const speed = origin.speedMin + Math.random() * (origin.speedMax - origin.speedMin);
      confetti.push({
        x: origin.x + (Math.random() - 0.5) * 32,
        y: origin.y + (Math.random() - 0.5) * 24,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isInitial ? 110 : 50),
        w: 6 + Math.random() * 7,
        h: 4 + Math.random() * 5,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        tilt: Math.random() * Math.PI * 2,
        vTilt: 4 + Math.random() * 7,
        life: 0,
        maxLife: 2.8 + Math.random() * 2.2,
      });
    }

    // 2. Estrellas doradas explosivas
    for (let i = 0; i < starCount; i += 1) {
      const angle = (Math.PI * 2 * i) / starCount + (Math.random() - 0.5) * 0.28;
      const speed = (isInitial ? 110 : 60) + Math.random() * (isInitial ? 360 : 170);
      starBursts.push({
        x: width * 0.5 + (Math.random() - 0.5) * 50,
        y: height * 0.42 + (Math.random() - 0.5) * 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isInitial ? 80 : 30),
        size: 6 + Math.random() * 11,
        points: Math.random() < 0.55 ? 5 : 4,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 5,
        life: 0,
        maxLife: 1.9 + Math.random() * 1.4,
      });
    }
  }

  function drawStar(cx, cy, spikes, outerR, innerR, color) {
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i += 1) {
      const rad = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function tick(now) {
    if (!isOpen || !ctx) return;
    if (!lastTime) lastTime = now;
    const dt = Math.min(0.04, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    ctx.clearRect(0, 0, width, height);

    // 1. Nieve suave cayendo
    for (let i = 0; i < snowFlakes.length; i += 1) {
      const f = snowFlakes[i];
      f.phase += dt * 1.2;
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(f.phase) * 14) * dt;
      if (f.y > height + 8) {
        f.y = -8;
        f.x = Math.random() * width;
      }
      if (f.x > width + 8) f.x = -8;
      if (f.x < -8) f.x = width + 8;

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha.toFixed(2)})`;
      ctx.fill();
    }

    // 2. Partículas doradas luminosas flotantes y destellos
    for (let i = 0; i < glowMotes.length; i += 1) {
      const m = glowMotes[i];
      m.phase += dt * m.twinkle;
      m.y += m.vy * dt;
      m.x += (m.vx + Math.cos(m.phase * 0.5) * 8) * dt;
      if (m.y < -12) {
        m.y = height + 12;
        m.x = Math.random() * width;
      }
      if (m.x > width + 12) m.x = -12;
      if (m.x < -12) m.x = width + 12;

      const alpha = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(m.phase));
      ctx.save();
      ctx.globalAlpha = alpha;
      if (m.isStar) {
        drawStar(m.x, m.y, 4, m.r * 2.4, m.r * 0.65, '#fef08a');
      } else {
        const g = ctx.createRadialGradient(m.x, m.y, 0.2, m.x, m.y, m.r * 2.6);
        g.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
        g.addColorStop(0.5, 'rgba(250, 204, 21, 0.45)');
        g.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Confeti navideño con física de caída y giro 3D
    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      const c = confetti[i];
      c.life += dt;
      if (c.life >= c.maxLife || c.y > height + 30) {
        confetti.splice(i, 1);
        continue;
      }
      c.vy += 260 * dt;
      c.vx *= 0.985;
      c.vy *= 0.992;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vRot * dt;
      c.tilt += c.vTilt * dt;

      const fade = c.life > c.maxLife * 0.72 ? 1 - (c.life - c.maxLife * 0.72) / (c.maxLife * 0.28) : 1;
      const scaleY = Math.cos(c.tilt);

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fade));
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.scale(1, Math.abs(scaleY) < 0.15 ? 0.15 : scaleY);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }

    // 4. Explosión de estrellas doradas
    for (let i = starBursts.length - 1; i >= 0; i -= 1) {
      const s = starBursts[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        starBursts.splice(i, 1);
        continue;
      }
      s.vy += 155 * dt;
      s.vx *= 0.982;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vRot * dt;

      const p = s.life / s.maxLife;
      const alpha = p < 0.14 ? p / 0.14 : 1 - (p - 0.14) / 0.86;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      drawStar(0, 0, s.points, s.size, s.size * 0.42, '#fde047');
      drawStar(0, 0, s.points, s.size * 0.55, s.size * 0.22, '#ffffff');
      ctx.restore();
    }

    // Pequeños destellos festivos periódicos mientras la celebración sigue abierta
    if (now >= nextSparkleAt) {
      triggerConfettiExplosion(false);
      nextSparkleAt = now + 4600;
    }

    rafId = requestAnimationFrame(tick);
  }

  // ==========================================================================
  // Ciclo de Vida: Abrir / Cerrar Experiencia a Pantalla Completa
  // ==========================================================================
  function clearStageTimers() {
    stageTimers.forEach((id) => clearTimeout(id));
    stageTimers = [];
    if (autoCloseTimer) {
      clearTimeout(autoCloseTimer);
      autoCloseTimer = null;
    }
    if (closeTransitionTimer) {
      clearTimeout(closeTransitionTimer);
      closeTransitionTimer = null;
    }
  }

  function handleResize() {
    if (!isOpen) return;
    resizeCanvas();
    buildGarland();
  }

  function open(childName, { onRegisterAnother, autoCloseMs = DEFAULT_AUTO_CLOSE_MS } = {}) {
    // Evitar doble activación por un mismo registro
    if (isOpen || isClosing) return;

    clearStageTimers();
    isOpen = true;
    isClosing = false;
    onRegisterAnotherCb = typeof onRegisterAnother === 'function' ? onRegisterAnother : null;

    const cleanName = String(childName || '').trim();
    if (nameEl) {
      nameEl.textContent = cleanName ? cleanName.toUpperCase() : 'PEQUEÑO AMIGO';
    }

    // Pausar nieve de fondo para dedicar el 100% de GPU a la celebración
    if (window.SnowController && typeof window.SnowController.setEnabled === 'function') {
      window.SnowController.setEnabled(false);
    }

    // Resetear estados cinematográficos y barra de regreso automático
    stage.classList.remove('hidden', 'is-closing', 'is-entering', 'is-visible', 'stage-2', 'stage-3', 'stage-4');
    if (autoCloseFill) {
      autoCloseFill.classList.remove('is-running');
      autoCloseFill.style.setProperty('--autoclose-ms', `${autoCloseMs}ms`);
    }
    document.documentElement.classList.add('celebration-lock');
    document.body.classList.add('celebration-active');

    resizeCanvas();
    initAmbientParticles();
    confetti = [];
    starBursts = [];
    buildGarland();
    buildBokeh();
    buildBalloons();

    // Iniciar loop gráfico 60fps
    if (rafId) cancelAnimationFrame(rafId);
    lastTime = 0;
    nextSparkleAt = performance.now() + 5200;
    rafId = requestAnimationFrame(tick);

    // Primer momento (0 ms): transición cinematográfica a pantalla completa
    requestAnimationFrame(() => {
      stage.classList.add('is-entering', 'is-visible');
      if (autoCloseFill && autoCloseMs > 0) {
        // Forzar reflow para reiniciar la animación lineal con precisión
        void autoCloseFill.offsetWidth;
        autoCloseFill.classList.add('is-running');
      }
    });

    // Intentar iniciar música navideña suave (el envío del formulario es gesto del usuario)
    startMusic(true);

    // Segundo momento (220 ms): explosión de confeti y estrellas doradas
    stageTimers.push(
      window.setTimeout(() => {
        if (!isOpen) return;
        stage.classList.add('stage-2');
        triggerConfettiExplosion(true);
      }, 220)
    );

    // Tercer momento (520 ms): árbol iluminado, regalos animados, globos y luces navideñas
    stageTimers.push(
      window.setTimeout(() => {
        if (!isOpen) return;
        stage.classList.add('stage-3');
      }, 520)
    );

    // Cuarto momento (820 ms): aparición protagonista del mensaje personalizado y botón
    stageTimers.push(
      window.setTimeout(() => {
        if (!isOpen) return;
        stage.classList.add('stage-4');
        if (btnAnother) btnAnother.focus({ preventScroll: true });
      }, 820)
    );

    // Temporizador de regreso automático al formulario limpio (por defecto 9 segundos)
    const duration = Number(autoCloseMs);
    if (Number.isFinite(duration) && duration > 0) {
      autoCloseTimer = window.setTimeout(() => {
        autoCloseTimer = null;
        close();
      }, duration);
    }
  }

  function close() {
    if (!isOpen || isClosing) return;
    isOpen = false;
    isClosing = true;
    clearStageTimers();
    stopMusic();

    if (autoCloseFill) {
      autoCloseFill.classList.remove('is-running');
    }
    stage.classList.add('is-closing');

    const cb = onRegisterAnotherCb;
    onRegisterAnotherCb = null;

    closeTransitionTimer = window.setTimeout(() => {
      closeTransitionTimer = null;
      isClosing = false;

      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (ctx) ctx.clearRect(0, 0, width, height);
      confetti = [];
      starBursts = [];

      stage.classList.add('hidden');
      stage.classList.remove('is-closing', 'is-entering', 'is-visible', 'stage-2', 'stage-3', 'stage-4');
      document.documentElement.classList.remove('celebration-lock');
      document.body.classList.remove('celebration-active');

      // Reactivar animaciones navideñas suaves del formulario
      if (window.SnowController && typeof window.SnowController.setEnabled === 'function') {
        window.SnowController.setEnabled(true);
      }

      if (cb) cb();
    }, 420);
  }

  if (btnAnother) {
    btnAnother.addEventListener('click', () => {
      close();
    });
  }

  if (btnSound) {
    btnSound.addEventListener('click', () => {
      if (soundEnabled) {
        stopMusic();
      } else {
        startMusic(false);
      }
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && soundEnabled) {
      stopMusic();
    }
  });

  window.addEventListener('resize', handleResize);
  updateSoundButtonUI();

  window.ChristmasCelebration = {
    open,
    close,
    unlockAudio,
    isOpen: () => isOpen,
  };
})();
