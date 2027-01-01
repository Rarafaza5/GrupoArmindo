/**
 * Poeira luminosa de palco ultra-subtil (estilo foco de teatro).
 * Mantida deliberadamente discreta para não competir com o troféu e a tipografia.
 */
export function initGoldParticles(canvasId = "awards-dust") {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return () => {};

  const prefersReduced =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReduced) return () => {};

  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  let width = 0;
  let height = 0;
  let rafId = null;
  let particles = [];
  let running = !document.hidden;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetCount = width < 768 ? 10 : 18;
    if (particles.length === 0) {
      particles = Array.from({ length: targetCount }, () => createParticle(true));
    } else {
      particles.length = Math.min(particles.length, targetCount);
      while (particles.length < targetCount) particles.push(createParticle(true));
    }
  }

  function createParticle(randomY = false) {
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : height + 10,
      radius: 0.6 + Math.random() * 1.1,
      speedY: 0.08 + Math.random() * 0.18,
      speedX: (Math.random() - 0.5) * 0.08,
      alpha: 0.06 + Math.random() * 0.19,
      twinkleSpeed: 0.006 + Math.random() * 0.012,
      phase: Math.random() * Math.PI * 2
    };
  }

  function step() {
    if (!running) {
      rafId = null;
      return;
    }

    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.y -= p.speedY;
      p.x += p.speedX + Math.sin(p.phase * 0.6) * 0.04;
      p.phase += p.twinkleSpeed;

      if (p.y < -10 || p.x < -10 || p.x > width + 10) {
        particles[i] = createParticle(false);
        continue;
      }

      const a = p.alpha * (0.55 + 0.45 * Math.sin(p.phase));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(229, 188, 97, ${a.toFixed(3)})`;
      ctx.fill();
    }

    rafId = window.requestAnimationFrame(step);
  }

  function onVisibilityChange() {
    running = !document.hidden;
    if (running && !rafId) rafId = window.requestAnimationFrame(step);
  }

  resize();
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  if (running) rafId = window.requestAnimationFrame(step);

  return () => {
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };
}
