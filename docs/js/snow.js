(function () {
  const canvas = document.getElementById('snow-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let enabled = !reducedMotion;
  let rafId = null;
  let width = 0;
  let height = 0;
  let flakes = [];

  function createFlakes() {
    const count = Math.min(48, Math.max(22, Math.floor(width / 32)));
    flakes = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 2.4 + 1.2,
      speedY: Math.random() * 0.65 + 0.28,
      driftX: Math.random() * 0.4 - 0.2,
      phase: Math.random() * Math.PI * 2,
      opacity: Math.random() * 0.45 + 0.22,
      isGold: Math.random() < 0.14,
    }));
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    createFlakes();
  }

  function tick() {
    if (!enabled) return;
    ctx.clearRect(0, 0, width, height);

    for (const f of flakes) {
      f.y += f.speedY;
      f.phase += 0.012;
      f.x += Math.sin(f.phase) * 0.35 + f.driftX;

      if (f.y > height + 6) {
        f.y = -6;
        f.x = Math.random() * width;
      }
      if (f.x > width + 6) f.x = -6;
      if (f.x < -6) f.x = width + 6;

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = f.isGold
        ? `rgba(212, 160, 23, ${f.opacity * 0.65})`
        : `rgba(255, 255, 255, ${f.opacity})`;
      ctx.fill();
    }

    rafId = requestAnimationFrame(tick);
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    if (enabled) {
      canvas.classList.remove('hidden');
      if (!rafId) tick();
    } else {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      ctx.clearRect(0, 0, width, height);
      canvas.classList.add('hidden');
    }
    return enabled;
  }

  window.addEventListener('resize', resize);
  resize();
  if (enabled) tick();

  window.SnowController = {
    isEnabled: () => enabled,
    toggle: () => setEnabled(!enabled),
    setEnabled,
  };
})();
