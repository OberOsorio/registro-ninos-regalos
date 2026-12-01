(function () {
  const canvas = document.getElementById('snow-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const lightsHost = document.getElementById('christmas-lights');
  const ambientHost = document.getElementById('christmas-ambient');

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const speedScale = prefersReduced ? 0.45 : 1;

  let enabled = true;
  let rafId = null;
  let lastTime = 0;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let sprites = null;
  let particles = [];
  let burstParticles = [];

  const BULB_COLORS = ['red', 'gold', 'green', 'amber', 'ice'];

  // ==========================================================================
  // Guirnalda superior de luces navideñas parpadeantes (ancho completo)
  // ==========================================================================
  function renderLightsGarland() {
    if (!lightsHost) return;
    const vw = Math.max(320, window.innerWidth);
    const isCompact = vw <= 720;
    const spacing = isCompact ? 38 : 54;
    const count = Math.max(9, Math.min(34, Math.floor(vw / spacing)));
    const step = vw / count;
    const svgHeight = isCompact ? 30 : 38;
    const sag = isCompact ? 10 : 13;

    // Construye el cable curvo verde pino de extremo a extremo
    let pathD = 'M 0 3';
    for (let i = 0; i < count; i += 1) {
      const x1 = i * step;
      const x2 = (i + 1) * step;
      const cx = (x1 + x2) / 2;
      pathD += ` Q ${cx.toFixed(1)} ${(3 + sag).toFixed(1)} ${x2.toFixed(1)} 3`;
    }

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'christmas-lights-wire');
    svg.setAttribute('viewBox', `0 0 ${vw} ${svgHeight}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');

    const wire = document.createElementNS(ns, 'path');
    wire.setAttribute('d', pathD);
    wire.setAttribute('fill', 'none');
    wire.setAttribute('stroke', 'rgba(20, 83, 45, 0.82)');
    wire.setAttribute('stroke-width', isCompact ? '1.8' : '2.2');
    wire.setAttribute('stroke-linecap', 'round');

    const goldThread = document.createElementNS(ns, 'path');
    goldThread.setAttribute('d', pathD);
    goldThread.setAttribute('fill', 'none');
    goldThread.setAttribute('stroke', 'rgba(242, 220, 160, 0.52)');
    goldThread.setAttribute('stroke-width', '0.85');
    goldThread.setAttribute('stroke-dasharray', '4 6');

    svg.append(wire, goldThread);

    const frag = document.createDocumentFragment();
    frag.appendChild(svg);

    for (let i = 0; i < count; i += 1) {
      const cx = (i + 0.5) * step;
      // En el punto medio (t = 0.5) de una curva cuadrática con y0=y2=3 y cy=3+sag:
      // y(0.5) = 3 + 0.5 * sag
      const topY = 2.5 + sag * 0.5;
      const color = BULB_COLORS[i % BULB_COLORS.length];

      const item = document.createElement('span');
      item.className = `christmas-bulb-wrap bulb-${color}`;
      item.style.left = `${((cx / vw) * 100).toFixed(3)}%`;
      item.style.top = `${topY.toFixed(1)}px`;
      item.style.setProperty('--twinkle-delay', `${((i * 0.37) % 2.6).toFixed(2)}s`);
      item.style.setProperty('--twinkle-dur', `${(2.1 + (i % 4) * 0.42).toFixed(2)}s`);
      item.style.setProperty('--sway-delay', `${((i * 0.53) % 3.2).toFixed(2)}s`);

      const cap = document.createElement('span');
      cap.className = 'christmas-bulb-cap';
      const bulb = document.createElement('span');
      bulb.className = 'christmas-bulb';

      item.append(cap, bulb);
      frag.appendChild(item);
    }

    lightsHost.innerHTML = '';
    lightsHost.appendChild(frag);
  }

  // ==========================================================================
  // Sprites HD prerenderizados (60fps en móvil y escritorio, visibles en claro y oscuro)
  // ==========================================================================
  function makeSprite(size, drawFn) {
    const off = document.createElement('canvas');
    off.width = Math.ceil(size * dpr);
    off.height = Math.ceil(size * dpr);
    const sctx = off.getContext('2d');
    sctx.scale(dpr, dpr);
    drawFn(sctx, size / 2, size / 2, size / 2);
    return off;
  }

  function drawSnowflakeDendrite(sctx, cx, cy, r) {
    // Halo azul hielo suave para contraste sobre tarjetas blancas y fondo crema
    const halo = sctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    halo.addColorStop(0.55, 'rgba(147, 197, 253, 0.32)');
    halo.addColorStop(1, 'rgba(147, 197, 253, 0)');
    sctx.fillStyle = halo;
    sctx.beginPath();
    sctx.arc(cx, cy, r, 0, Math.PI * 2);
    sctx.fill();

    const arm = r * 0.78;
    const strokeCrystal = (color, lineWidth) => {
      sctx.strokeStyle = color;
      sctx.lineWidth = lineWidth;
      sctx.lineCap = 'round';
      for (let i = 0; i < 6; i += 1) {
        const angle = (i * Math.PI) / 3;
        sctx.save();
        sctx.translate(cx, cy);
        sctx.rotate(angle);

        sctx.beginPath();
        sctx.moveTo(0, 0);
        sctx.lineTo(0, -arm);
        // Par de ramas interiores
        sctx.moveTo(0, -arm * 0.44);
        sctx.lineTo(-arm * 0.24, -arm * 0.64);
        sctx.moveTo(0, -arm * 0.44);
        sctx.lineTo(arm * 0.24, -arm * 0.64);
        // Par de ramas exteriores
        sctx.moveTo(0, -arm * 0.72);
        sctx.lineTo(-arm * 0.18, -arm * 0.88);
        sctx.moveTo(0, -arm * 0.72);
        sctx.lineTo(arm * 0.18, -arm * 0.88);
        sctx.stroke();

        sctx.restore();
      }
    };

    // Contorno escarchado + núcleo blanco brillante
    strokeCrystal('rgba(69, 123, 179, 0.68)', 2.7);
    strokeCrystal('rgba(255, 255, 255, 0.98)', 1.35);

    sctx.fillStyle = '#ffffff';
    sctx.beginPath();
    sctx.arc(cx, cy, r * 0.12, 0, Math.PI * 2);
    sctx.fill();
  }

  function drawSnowflakeStarCrystal(sctx, cx, cy, r) {
    const halo = sctx.createRadialGradient(cx, cy, r * 0.05, cx, cy, r);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
    halo.addColorStop(0.5, 'rgba(125, 185, 240, 0.3)');
    halo.addColorStop(1, 'rgba(125, 185, 240, 0)');
    sctx.fillStyle = halo;
    sctx.beginPath();
    sctx.arc(cx, cy, r, 0, Math.PI * 2);
    sctx.fill();

    const arm = r * 0.76;
    const drawLayer = (color, lw) => {
      sctx.strokeStyle = color;
      sctx.lineWidth = lw;
      sctx.lineCap = 'round';
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3;
        sctx.save();
        sctx.translate(cx, cy);
        sctx.rotate(a);
        sctx.beginPath();
        sctx.moveTo(0, 0);
        sctx.lineTo(0, -arm);
        sctx.moveTo(0, -arm * 0.56);
        sctx.lineTo(-arm * 0.22, -arm * 0.74);
        sctx.moveTo(0, -arm * 0.56);
        sctx.lineTo(arm * 0.22, -arm * 0.74);
        sctx.stroke();
        sctx.restore();
      }

      // Anillo hexagonal interior
      sctx.beginPath();
      for (let i = 0; i <= 6; i += 1) {
        const a = (i * Math.PI) / 3;
        const px = cx + Math.sin(a) * arm * 0.34;
        const py = cy - Math.cos(a) * arm * 0.34;
        if (i === 0) sctx.moveTo(px, py);
        else sctx.lineTo(px, py);
      }
      sctx.stroke();
    };

    drawLayer('rgba(77, 130, 186, 0.62)', 2.4);
    drawLayer('rgba(255, 255, 255, 0.96)', 1.2);
  }

  function drawSoftSnowball(sctx, cx, cy, r) {
    const grad = sctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 0.92);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    grad.addColorStop(0.52, 'rgba(219, 234, 254, 0.72)');
    grad.addColorStop(0.78, 'rgba(125, 178, 228, 0.42)');
    grad.addColorStop(1, 'rgba(125, 178, 228, 0)');
    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
    sctx.fill();
  }

  function drawGoldenStar(sctx, cx, cy, r) {
    const halo = sctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    halo.addColorStop(0, 'rgba(254, 240, 138, 0.58)');
    halo.addColorStop(0.55, 'rgba(212, 160, 23, 0.25)');
    halo.addColorStop(1, 'rgba(212, 160, 23, 0)');
    sctx.fillStyle = halo;
    sctx.beginPath();
    sctx.arc(cx, cy, r, 0, Math.PI * 2);
    sctx.fill();

    const outer = r * 0.68;
    const inner = r * 0.3;
    sctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const rad = i % 2 === 0 ? outer : inner;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) sctx.moveTo(px, py);
      else sctx.lineTo(px, py);
    }
    sctx.closePath();

    const fill = sctx.createRadialGradient(cx - r * 0.1, cy - r * 0.1, 1, cx, cy, outer);
    fill.addColorStop(0, '#fef9c3');
    fill.addColorStop(0.55, '#facc15');
    fill.addColorStop(1, '#ca8a04');
    sctx.fillStyle = fill;
    sctx.fill();
    sctx.strokeStyle = 'rgba(146, 64, 14, 0.58)';
    sctx.lineWidth = 1;
    sctx.stroke();
  }

  function drawSparkleStar(sctx, cx, cy, r) {
    const halo = sctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    halo.addColorStop(0, 'rgba(254, 240, 138, 0.62)');
    halo.addColorStop(0.5, 'rgba(234, 179, 8, 0.24)');
    halo.addColorStop(1, 'rgba(234, 179, 8, 0)');
    sctx.fillStyle = halo;
    sctx.beginPath();
    sctx.arc(cx, cy, r, 0, Math.PI * 2);
    sctx.fill();

    const outer = r * 0.78;
    const inner = r * 0.18;
    sctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const rad = i % 2 === 0 ? outer : inner;
      const a = (i * Math.PI) / 4;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) sctx.moveTo(px, py);
      else sctx.lineTo(px, py);
    }
    sctx.closePath();
    sctx.fillStyle = '#fde047';
    sctx.fill();
    sctx.strokeStyle = 'rgba(161, 98, 7, 0.52)';
    sctx.lineWidth = 0.9;
    sctx.stroke();
  }

  function drawOrnament(sctx, cx, cy, r, lightHex, midHex, darkHex, glowRgba) {
    const halo = sctx.createRadialGradient(cx, cy + 1, r * 0.15, cx, cy + 1, r);
    halo.addColorStop(0, glowRgba);
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = halo;
    sctx.beginPath();
    sctx.arc(cx, cy + 1, r, 0, Math.PI * 2);
    sctx.fill();

    const ballR = r * 0.48;
    const ballY = cy + r * 0.1;

    // Casquillo dorado superior
    sctx.fillStyle = '#d4a017';
    sctx.fillRect(cx - ballR * 0.34, ballY - ballR - 2.6, ballR * 0.68, 3.2);
    sctx.strokeStyle = 'rgba(146, 64, 14, 0.75)';
    sctx.lineWidth = 1;
    sctx.beginPath();
    sctx.arc(cx, ballY - ballR - 3.6, 1.8, 0, Math.PI * 2);
    sctx.stroke();

    // Esfera navideña con brillo 3D
    const sphere = sctx.createRadialGradient(
      cx - ballR * 0.32,
      ballY - ballR * 0.32,
      ballR * 0.1,
      cx,
      ballY,
      ballR
    );
    sphere.addColorStop(0, lightHex);
    sphere.addColorStop(0.55, midHex);
    sphere.addColorStop(1, darkHex);
    sctx.fillStyle = sphere;
    sctx.beginPath();
    sctx.arc(cx, ballY, ballR, 0, Math.PI * 2);
    sctx.fill();

    // Reflejo especular
    sctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    sctx.beginPath();
    sctx.ellipse(
      cx - ballR * 0.28,
      ballY - ballR * 0.28,
      ballR * 0.2,
      ballR * 0.12,
      -Math.PI / 4,
      0,
      Math.PI * 2
    );
    sctx.fill();
  }

  function buildSprites() {
    sprites = {
      flakeA: makeSprite(36, drawSnowflakeDendrite),
      flakeB: makeSprite(30, drawSnowflakeStarCrystal),
      snowball: makeSprite(18, drawSoftSnowball),
      starGold: makeSprite(30, drawGoldenStar),
      sparkleGold: makeSprite(26, drawSparkleStar),
      ornamentRed: makeSprite(28, (c, x, y, r) =>
        drawOrnament(c, x, y, r, '#fca5a5', '#dc2626', '#991b1b', 'rgba(220, 38, 38, 0.28)')
      ),
      ornamentGreen: makeSprite(28, (c, x, y, r) =>
        drawOrnament(c, x, y, r, '#86efac', '#16a34a', '#14532d', 'rgba(22, 163, 74, 0.26)')
      ),
      ornamentGold: makeSprite(28, (c, x, y, r) =>
        drawOrnament(c, x, y, r, '#fef08a', '#eab308', '#a16207', 'rgba(234, 179, 8, 0.3)')
      ),
    };
  }

  // ==========================================================================
  // Creación y física de partículas navideñas en toda la pantalla
  // ==========================================================================
  function pickKind() {
    const r = Math.random();
    if (r < 0.34) return 'snowball';
    if (r < 0.54) return 'flakeA';
    if (r < 0.68) return 'flakeB';
    if (r < 0.8) return 'starGold';
    if (r < 0.89) return 'sparkleGold';
    if (r < 0.935) return 'ornamentRed';
    if (r < 0.97) return 'ornamentGreen';
    return 'ornamentGold';
  }

  function spawnParticle(initialSpread) {
    const kind = pickKind();
    const depth = 0.48 + Math.random() * 0.72; // paralaje
    let baseSize = 10;
    if (kind === 'snowball') baseSize = 6 + Math.random() * 8;
    else if (kind === 'flakeA') baseSize = 14 + Math.random() * 14;
    else if (kind === 'flakeB') baseSize = 12 + Math.random() * 12;
    else if (kind === 'starGold') baseSize = 12 + Math.random() * 11;
    else if (kind === 'sparkleGold') baseSize = 11 + Math.random() * 11;
    else baseSize = 13 + Math.random() * 8;

    const isOrnament = kind.startsWith('ornament');
    const isStar = kind === 'starGold' || kind === 'sparkleGold';

    return {
      kind,
      x: Math.random() * width,
      y: initialSpread ? Math.random() * height : -baseSize - Math.random() * 60,
      size: baseSize * (0.78 + depth * 0.34),
      speedY: (22 + Math.random() * 34) * depth * speedScale,
      driftX: (Math.random() * 18 - 9) * depth * speedScale,
      swayAmp: (10 + Math.random() * 20) * depth,
      swaySpeed: (0.7 + Math.random() * 1.1) * speedScale,
      phase: Math.random() * Math.PI * 2,
      angle: Math.random() * Math.PI * 2,
      spin: (isOrnament ? (Math.random() - 0.5) * 0.35 : (Math.random() - 0.5) * 1.15) * speedScale,
      baseAlpha: isOrnament
        ? 0.55 + Math.random() * 0.25
        : isStar
        ? 0.62 + Math.random() * 0.32
        : 0.62 + Math.random() * 0.34,
      twinkleSpeed: (1.6 + Math.random() * 2.4) * speedScale,
      twinklePhase: Math.random() * Math.PI * 2,
      isStar,
    };
  }

  function createParticles() {
    const area = width * height;
    const count = Math.min(115, Math.max(58, Math.floor(area / 14500)));
    particles = Array.from({ length: count }, () => spawnParticle(true));
  }

  function celebrate() {
    if (!enabled || !sprites) return;
    const burstKinds = [
      'starGold',
      'sparkleGold',
      'flakeA',
      'ornamentRed',
      'ornamentGreen',
      'ornamentGold',
    ];
    const originX = width * 0.5;
    const originY = Math.min(height * 0.32, 260);
    for (let i = 0; i < 36; i += 1) {
      const angle = (Math.PI * 2 * i) / 36 + (Math.random() - 0.5) * 0.3;
      const speed = 90 + Math.random() * 180;
      burstParticles.push({
        kind: burstKinds[i % burstKinds.length],
        x: originX + (Math.random() - 0.5) * Math.min(width * 0.45, 260),
        y: originY + (Math.random() - 0.5) * 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 95,
        size: 14 + Math.random() * 14,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 4,
        life: 0,
        maxLife: 1.8 + Math.random() * 1.1,
      });
    }
  }

  function resize() {
    const nextW = window.innerWidth;
    const nextH = window.innerHeight;
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    const widthChanged = Math.abs(nextW - width) > 24 || particles.length === 0;

    width = nextW;
    height = nextH;
    if (nextDpr !== dpr || !sprites) {
      dpr = nextDpr;
      buildSprites();
    }

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (widthChanged) {
      createParticles();
      renderLightsGarland();
    }
  }

  function tick(now) {
    if (!enabled) return;
    if (!lastTime) lastTime = now;
    const dt = Math.min(0.04, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const tSec = now * 0.001;

    ctx.clearRect(0, 0, width, height);

    // Brisa invernal suave común a toda la pantalla
    const wind = Math.sin(tSec * 0.42 * speedScale) * 14 * speedScale;

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.phase += p.swaySpeed * dt;
      p.twinklePhase += p.twinkleSpeed * dt;
      p.angle += p.spin * dt;

      p.y += p.speedY * dt;
      p.x += (Math.sin(p.phase) * p.swayAmp + p.driftX + wind) * dt;

      const margin = p.size + 14;
      if (p.y > height + margin) {
        p.y = -margin;
        p.x = Math.random() * width;
      }
      if (p.x > width + margin) p.x = -margin;
      if (p.x < -margin) p.x = width + margin;

      const sprite = sprites[p.kind];
      if (!sprite) continue;

      const twinkle = p.isStar
        ? 0.62 + 0.38 * Math.sin(p.twinklePhase)
        : 0.85 + 0.15 * Math.sin(p.twinklePhase);
      const scale = p.isStar ? 0.88 + 0.2 * Math.sin(p.twinklePhase) : 1;
      const drawSize = p.size * scale;

      ctx.save();
      ctx.globalAlpha = Math.min(1, p.baseAlpha * twinkle);
      ctx.translate(p.x, p.y);
      if (p.kind !== 'snowball') {
        ctx.rotate(p.angle);
      }
      ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
      ctx.restore();
    }

    // Partículas festivas de celebración al registrar un niño
    if (burstParticles.length > 0) {
      for (let i = burstParticles.length - 1; i >= 0; i -= 1) {
        const b = burstParticles[i];
        b.life += dt;
        if (b.life >= b.maxLife) {
          burstParticles.splice(i, 1);
          continue;
        }
        b.vy += 170 * dt;
        b.vx *= 0.99;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.spin * dt;

        const progress = b.life / b.maxLife;
        const alpha = progress < 0.15 ? progress / 0.15 : 1 - (progress - 0.15) / 0.85;
        const sprite = sprites[b.kind];
        if (!sprite) continue;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        ctx.drawImage(sprite, -b.size / 2, -b.size / 2, b.size, b.size);
        ctx.restore();
      }
    }

    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (rafId || !enabled || document.hidden) return;
    lastTime = 0;
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    document.body.classList.toggle('christmas-fx-off', !enabled);
    if (lightsHost) lightsHost.classList.toggle('hidden', !enabled);
    if (ambientHost) ambientHost.classList.toggle('hidden', !enabled);

    if (enabled) {
      canvas.classList.remove('hidden');
      startLoop();
    } else {
      stopLoop();
      burstParticles = [];
      ctx.clearRect(0, 0, width, height);
      canvas.classList.add('hidden');
    }
    return enabled;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else startLoop();
  });

  window.addEventListener('resize', resize);
  resize();
  setEnabled(true);

  window.SnowController = {
    isEnabled: () => enabled,
    toggle: () => setEnabled(!enabled),
    setEnabled,
    celebrate,
  };
})();
