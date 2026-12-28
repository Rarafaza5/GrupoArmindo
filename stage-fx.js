/* ═══════════════════════════════════════════════════════════════════
   STAGE-FX — Motor de Emoção e Coreografia Unificada (5 Ecrãs em 1)
   Compatível com file:// e http:// via window.initStageFX(...)
═══════════════════════════════════════════════════════════════════ */
(function () {
  const SCREEN_BOUNDS = {
    sublateral_esq: [0.000, 0.118],
    lateral_esq:    [0.129, 0.247],
    central:        [0.258, 0.742],
    lateral_dir:    [0.753, 0.871],
    sublateral_dir: [0.882, 1.000],
  };
  // Proporção física aproximada largura / altura do palco completo (5 ecrãs)
  const STAGE_ASPECT = 3.666;

  // 16 bocais de faíscas frias distribuídos de ponta a ponta pelo chão do palco
  const NOZZLES = Array.from({ length: 16 }, (_, i) => 0.03 + (i / 15) * 0.94);

  function hexToRgb(hex) {
    const clean = String(hex || '#f5d273').replace('#', '');
    if (clean.length === 3) {
      return [
        parseInt(clean[0] + clean[0], 16),
        parseInt(clean[1] + clean[1], 16),
        parseInt(clean[2] + clean[2], 16),
      ];
    }
    const n = parseInt(clean.padEnd(6, '0').slice(0, 6), 16);
    if (Number.isNaN(n)) return [245, 210, 115];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgba(rgb, a) {
    return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  window.initStageFX = function initStageFX({ db, ref, onValue, screen }) {
    const bounds = SCREEN_BOUNDS[screen] || SCREEN_BOUNDS.central;
    const x0 = bounds[0];
    const x1 = bounds[1];
    const screenCenter = (x0 + x1) * 0.5;
    const worldSpan = x1 - x0;
    const isCenter = screen === 'central';
    const isLeftWing = screen === 'sublateral_esq' || screen === 'lateral_esq';
    const isRightWing = screen === 'lateral_dir' || screen === 'sublateral_dir';

    // Camadas teatrais de dimmer & bloom apenas nos 4 ecrãs periféricos
    let dimmerEl = null;
    let bloomEl = null;
    if (!isCenter) {
      dimmerEl = document.createElement('div');
      dimmerEl.id = 'stage-dimmer';
      dimmerEl.style.cssText =
        'position:fixed;inset:0;z-index:12;pointer-events:none;background:#020101;opacity:0;will-change:opacity;';
      document.body.appendChild(dimmerEl);

      bloomEl = document.createElement('div');
      bloomEl.id = 'stage-bloom';
      bloomEl.style.cssText =
        'position:fixed;inset:0;z-index:23;pointer-events:none;mix-blend-mode:screen;opacity:0;will-change:opacity,background;';
      document.body.appendChild(bloomEl);
    }

    const canvas = document.createElement('canvas');
    canvas.id = 'stage-fx-canvas';
    canvas.style.cssText =
      'position:fixed;inset:0;width:100%;height:100%;z-index:28;pointer-events:none;mix-blend-mode:screen;visibility:hidden;';
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    const SCALE = 0.5;
    let W = 0, H = 0;
    function resize() {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.max(1, Math.round(W * SCALE));
      canvas.height = Math.max(1, Math.round(H * SCALE));
    }
    window.addEventListener('resize', resize);
    resize();

    let lastDimWritten = '';
    let lastBloomOpWritten = '';
    let lastBloomBgWritten = '';
    let rafId = 0;
    let lastRenderAt = 0;

    function setDimOpacity(v) {
      if (!dimmerEl) return;
      const s = v <= 0.002 ? '0' : v.toFixed(3);
      if (s !== lastDimWritten) { lastDimWritten = s; dimmerEl.style.opacity = s; }
    }
    function setBloom(rgb, alpha) {
      if (!bloomEl) return;
      const aStr = alpha <= 0.008 ? '0' : clamp(alpha, 0, 0.95).toFixed(3);
      if (aStr === '0') {
        if (lastBloomOpWritten !== '0') { lastBloomOpWritten = '0'; bloomEl.style.opacity = '0'; }
        return;
      }
      const bg = `radial-gradient(ellipse 105% 75% at 50% 55%, ${rgba(rgb, 0.85)} 0%, ${rgba(rgb, 0.32)} 48%, transparent 82%)`;
      if (bg !== lastBloomBgWritten) { lastBloomBgWritten = bg; bloomEl.style.background = bg; }
      if (aStr !== lastBloomOpWritten) { lastBloomOpWritten = aStr; bloomEl.style.opacity = aStr; }
    }
    function getTargetDim() {
      if (modo123 || sponsorsPhase !== 'idle') return 0;
      if (awardsPhase === 'outro') return 0.78;
      if (awardsPhase === 'intro' || awardsPhase === 'nominee' || awardsPhase === 'all') return 0.54;
      return 0;
    }
    function wake() {
      if (rafId) return;
      canvas.style.visibility = 'visible';
      rafId = requestAnimationFrame(loop);
    }

    let serverOffset = 0;
    const now = () => Date.now() + serverOffset;

    let modo123 = false;
    let sponsorsPhase = 'idle'; // 'idle' | 'intro' | 'playlist' | 'interval'
    let awardsPhase = 'idle';
    let s123Teams = [];
    let lastAwardsSig = '';
    let awardsInited = false;
    let lastModo123 = null;
    let lastBuzzSig = '';
    let activeBuzzColor = null;
    let lastToastN = null;
    let lastFxNonce = null;
    let prevQuizIdx = -1;
    let prev123Screen = null;

    // Estado suave do dimmer
    let currentDim = 0;
    // Clarão temporário (ex: 1-2-3 contagem, erro, vitória)
    const flashes = []; // { startAt, dur, rgb, strength, scope: 'all'|'left'|'right'|'center' }
    // Fitas de luz curvas 2D contínuas através das 5 telas
    const ribbons = []; // { startAt, dur, rgb, amp, freq, yBase, thickness, dir, intensity }
    // Ondas de choque circulares 2D em coordenadas físicas
    const rings = []; // { startAt, dur, originX, originY, maxR, rgb, thickness, intensity }
    // Rajadas de faíscas frias sincronizadas (16 bocais)
    const fountainBursts = []; // { startAt, dur, palette, heightScale, stagger }
    // Feixes diagonais suaves (mantidos para varreduras rápidas)
    const waves = [];
    // Partículas ativas (faíscas de fonte, faíscas de impacto, confetis)
    const particles = [];
    let confettiUntil = 0;
    let confettiPalette = ['#fff2bd', '#f0c250', '#d49d28', '#ffe799'];
    let lastConfettiEmit = 0;

    function worldToLocalPx(wx) {
      return ((wx - x0) / worldSpan) * W;
    }

    function addWave(opts) {
      waves.push({
        startAt: opts.startAt || now(),
        dur: opts.dur || 1600,
        fromX: opts.fromX,
        toX: opts.toX,
        width: opts.width || 0.11,
        rgb: hexToRgb(opts.color || '#f5d273'),
        intensity: opts.intensity != null ? opts.intensity : 0.78,
        slant: opts.slant != null ? opts.slant : 0.035,
      });
      wake();
    }

    function addRibbon(opts) {
      ribbons.push({
        startAt: opts.startAt || now(),
        dur: opts.dur || 2100,
        rgb: hexToRgb(opts.color || '#f7d572'),
        amp: opts.amp != null ? opts.amp : 0.18,
        freq: opts.freq != null ? opts.freq : 2.1,
        yBase: opts.yBase != null ? opts.yBase : 0.52,
        thickness: opts.thickness || 34,
        dir: opts.dir || 1,
        intensity: opts.intensity != null ? opts.intensity : 0.88,
      });
      wake();
    }

    function addRing(opts) {
      rings.push({
        startAt: opts.startAt || now(),
        dur: opts.dur || 1650,
        originX: opts.originX != null ? opts.originX : 0.5,
        originY: opts.originY != null ? opts.originY : 0.5,
        maxR: opts.maxR != null ? opts.maxR : 2.15,
        rgb: hexToRgb(opts.color || '#ffe28a'),
        thickness: opts.thickness || 0.14,
        intensity: opts.intensity != null ? opts.intensity : 0.92,
      });
      wake();
    }

    function addFlash(opts) {
      flashes.push({
        startAt: opts.startAt || now(),
        dur: opts.dur || 650,
        rgb: hexToRgb(opts.color || '#ffe28a'),
        strength: opts.strength != null ? opts.strength : 0.72,
        scope: opts.scope || 'all',
      });
      wake();
    }

    function addFountains(startAt, dur, palette, heightScale, stagger) {
      fountainBursts.push({
        startAt: startAt || now(),
        dur: dur || 2600,
        palette: palette || ['#ffffff', '#fff3be', '#ffd059', '#e5a428'],
        heightScale: heightScale || 1.0,
        stagger: stagger != null ? stagger : 850,
        lastEmit: 0,
      });
      wake();
    }

    function startConfetti(durationMs, palette) {
      confettiUntil = Math.max(confettiUntil, now() + durationMs);
      if (palette && palette.length) confettiPalette = palette;
      wake();
    }

    function trigger(type, startAt, colorHex) {
      const t0 = startAt || now();
      if (type === 'wave_gold') {
        addRibbon({ startAt: t0, dur: 2200, color: '#f5d273', amp: 0.20, freq: 2.0, yBase: 0.50, thickness: 40, dir: 1, intensity: 0.9 });
        addRibbon({ startAt: t0 + 180, dur: 2200, color: '#ffeaa8', amp: 0.13, freq: 2.6, yBase: 0.56, thickness: 18, dir: 1, intensity: 0.65 });
        addWave({ startAt: t0, dur: 2000, fromX: -0.10, toX: 1.10, width: 0.12, color: '#f5d273', intensity: 0.48, slant: 0.03 });
      } else if (type === 'converge_gold') {
        addWave({ startAt: t0, dur: 1450, fromX: -0.06, toX: 0.50, width: 0.11, color: '#f5d273', intensity: 0.80, slant: 0.03 });
        addWave({ startAt: t0, dur: 1450, fromX: 1.06,  toX: 0.50, width: 0.11, color: '#f5d273', intensity: 0.80, slant: -0.03 });
        addRing({ startAt: t0 + 950, dur: 1400, originX: 0.5, originY: 0.5, maxR: 2.0, color: '#ffe799', thickness: 0.11, intensity: 0.72 });
      } else if (type === 'sparks_gold') {
        const pal = colorHex ? ['#ffffff', colorHex, '#ffe49c'] : ['#ffffff', '#fff2bd', '#ffd059', '#e5a428'];
        addFountains(t0, 2600, pal, 1.0, 850);
        addFlash({ startAt: t0, dur: 1200, color: '#ffd978', strength: 0.42, scope: 'all' });
      } else if (type === 'burst_center') {
        const col = colorHex || '#ffe28a';
        addRing({ startAt: t0, dur: 1600, originX: 0.5, originY: 0.5, maxR: 2.25, color: col, thickness: 0.16, intensity: 0.96 });
        addRing({ startAt: t0 + 210, dur: 1550, originX: 0.5, originY: 0.5, maxR: 2.05, color: '#ffffff', thickness: 0.07, intensity: 0.65 });
        addFlash({ startAt: t0, dur: 780, color: col, strength: 0.58, scope: 'all' });
        addWave({ startAt: t0, dur: 1300, fromX: 0.50, toX: -0.14, width: 0.12, color: col, intensity: 0.65, slant: -0.025 });
        addWave({ startAt: t0, dur: 1300, fromX: 0.50, toX: 1.14,  width: 0.12, color: col, intensity: 0.65, slant: 0.025 });
      } else if (type === 'confetti_gold') {
        startConfetti(5200, ['#fff6cc', '#f7cf62', '#d49a28', '#ffe9a3']);
        addFlash({ startAt: t0, dur: 900, color: '#ffdf80', strength: 0.28, scope: 'all' });
      } else if (type === 'wave_neon') {
        addRibbon({ startAt: t0,       dur: 2050, color: '#ff3da8', amp: 0.22, freq: 2.2, yBase: 0.42, thickness: 36, dir: 1, intensity: 0.9 });
        addRibbon({ startAt: t0 + 180, dur: 2050, color: '#ffd93b', amp: 0.18, freq: 2.0, yBase: 0.52, thickness: 30, dir: 1, intensity: 0.85 });
        addRibbon({ startAt: t0 + 360, dur: 2050, color: '#35e0ff', amp: 0.22, freq: 2.4, yBase: 0.62, thickness: 36, dir: 1, intensity: 0.9 });
      } else if (type === 'pulse_crimson') {
        addRing({ startAt: t0, dur: 1150, originX: 0.5, originY: 0.5, maxR: 2.1, color: '#ff2b52', thickness: 0.18, intensity: 0.92 });
        addFlash({ startAt: t0, dur: 820, color: '#ff2147', strength: 0.68, scope: 'all' });
      } else if (type === 'buzz_color') {
        const col = colorHex || '#35e0ff';
        addRing({ startAt: t0, dur: 1250, originX: 0.5, originY: 0.5, maxR: 2.15, color: col, thickness: 0.16, intensity: 0.95 });
        addFlash({ startAt: t0, dur: 580, color: col, strength: 0.62, scope: 'all' });
      } else if (type === 'countdown_123') {
        addFlash({ startAt: t0,        dur: 580, color: '#ff3da8', strength: 0.92, scope: 'left' });
        addFlash({ startAt: t0 + 550,  dur: 580, color: '#ffd93b', strength: 0.92, scope: 'right' });
        addFlash({ startAt: t0 + 1100, dur: 620, color: '#35e0ff', strength: 0.92, scope: 'center' });
        addRing({ startAt: t0 + 1650, dur: 1450, originX: 0.5, originY: 0.5, maxR: 2.25, color: '#ffffff', thickness: 0.16, intensity: 0.95 });
        addFountains(t0 + 1650, 2100, ['#ff6fc0', '#ffd93b', '#35e0ff', '#ffffff'], 0.9, 650);
      }
    }

    function emitNozzleSparks(localX, palette, heightScale, power) {
      if (particles.length > (isCenter ? 520 : 280)) return;
      const count = Math.round((isCenter ? 3 : 2) * power) + 1;
      for (let i = 0; i < count; i++) {
        // Velocidade vertical calibrada para atingir ~35%-65% da altura com gravidade 0.24
        const targetFrac = (0.32 + Math.random() * 0.34) * heightScale * (0.65 + 0.35 * power);
        const g = 0.24;
        const vy = -Math.sqrt(2 * g * Math.max(80, H * targetFrac));
        const vx = (Math.random() - 0.5) * (isCenter ? 2.4 : 2.1);
        particles.push({
          kind: 'fountain',
          x: localX + (Math.random() - 0.5) * 10,
          y: H + 4,
          px: localX,
          py: H + 4,
          vx,
          vy,
          g,
          r: 1.5 + Math.random() * 2.2,
          c: palette[(Math.random() * palette.length) | 0],
          age: 0,
          life: 44 + Math.random() * 38,
        });
      }
    }

    function emitConfetti() {
      const count = isCenter ? 5 : 3;
      if (particles.length > (isCenter ? 560 : 320)) return;
      for (let i = 0; i < count; i++) {
        particles.push({
          kind: 'rect',
          x: Math.random() * W,
          y: -18 - Math.random() * 20,
          vx: (Math.random() - 0.5) * 1.7,
          vy: 2.3 + Math.random() * 3.5,
          w: 7 + Math.random() * 9,
          h: 4 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.22,
          flip: Math.random() * Math.PI * 2,
          c: confettiPalette[(Math.random() * confettiPalette.length) | 0],
          age: 0,
          life: 240 + Math.random() * 140,
        });
      }
    }

    function drawBeam(wx, wWidth, rgb, alpha, slant) {
      if (alpha <= 0.004) return 0;
      const half = wWidth * 0.5;
      const minW = wx - half - Math.abs(slant);
      const maxW = wx + half + Math.abs(slant);
      if (maxW < x0 - 0.02 || minW > x1 + 0.02) return 0;

      const cx = worldToLocalPx(wx);
      const halfPx = (half / worldSpan) * W;
      const slantPx = (slant / worldSpan) * W;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - halfPx + slantPx, 0);
      ctx.lineTo(cx + halfPx + slantPx, 0);
      ctx.lineTo(cx + halfPx - slantPx, H);
      ctx.lineTo(cx - halfPx - slantPx, H);
      ctx.closePath();

      const grad = ctx.createLinearGradient(cx - halfPx, H * 0.5, cx + halfPx, H * 0.5);
      grad.addColorStop(0.00, rgba(rgb, 0));
      grad.addColorStop(0.32, rgba(rgb, alpha * 0.40));
      grad.addColorStop(0.50, rgba([255, 250, 232], alpha));
      grad.addColorStop(0.68, rgba(rgb, alpha * 0.40));
      grad.addColorStop(1.00, rgba(rgb, 0));

      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      const dist = Math.abs(wx - screenCenter);
      return clamp(1 - dist / (worldSpan * 0.75 + wWidth), 0, 1) * alpha;
    }

    function drawRibbon(rb, p, t) {
      const head = rb.dir > 0 ? (-0.22 + p * 1.44) : (1.22 - p * 1.44);
      const tailLen = 0.56;
      const segs = 28;
      const wStart = Math.max(x0 - 0.03, rb.dir > 0 ? head - tailLen : head);
      const wEnd   = Math.min(x1 + 0.03, rb.dir > 0 ? head : head + tailLen);
      if (wEnd <= wStart) return 0;

      const fade = Math.sin(clamp(p, 0, 1) * Math.PI);
      const phase = t * 0.0042;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      let maxHeat = 0;
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const wx = wStart + (wEnd - wStart) * u;
        const relHead = rb.dir > 0 ? (head - wx) / tailLen : (wx - head) / tailLen;
        const env = clamp(1 - relHead, 0, 1);
        const yNorm = rb.yBase + Math.sin(wx * rb.freq * Math.PI * 2 - phase * rb.dir) * rb.amp;
        pts.push({ x: worldToLocalPx(wx), y: yNorm * H, env });
        if (wx >= x0 && wx <= x1 && env > maxHeat) maxHeat = env;
      }

      // Bainha luminosa exterior
      ctx.beginPath();
      pts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
      ctx.strokeStyle = rgba(rb.rgb, rb.intensity * fade * 0.36);
      ctx.lineWidth = rb.thickness * 2.1;
      ctx.stroke();

      // Corpo colorido
      ctx.strokeStyle = rgba(rb.rgb, rb.intensity * fade * 0.78);
      ctx.lineWidth = rb.thickness * 0.72;
      ctx.stroke();

      // Núcleo branco-quente
      ctx.strokeStyle = rgba([255, 250, 232], rb.intensity * fade * 0.92);
      ctx.lineWidth = Math.max(3, rb.thickness * 0.22);
      ctx.stroke();

      ctx.restore();
      return maxHeat * fade * rb.intensity;
    }

    function drawRing(rg, p) {
      const ease = 1 - Math.pow(1 - p, 2.1);
      const radius = ease * rg.maxR;
      const fade = Math.pow(1 - p, 0.85);
      const alpha = rg.intensity * fade;
      if (alpha <= 0.01) return 0;

      // Verifica distância física deste ecrã ao centro do anel
      const cxWorldPx = rg.originX;
      const oxLocal = worldToLocalPx(cxWorldPx);
      const oyLocal = rg.originY * H;
      // Escala em píxeis locais: 1 unidade Y = H px; 1 unidade X física = (W / worldSpan) / STAGE_ASPECT px
      const rxPx = (radius / (STAGE_ASPECT * worldSpan)) * W;
      const ryPx = radius * H;
      if (rxPx < 1 || ryPx < 1) return 0;

      ctx.save();
      ctx.translate(oxLocal, oyLocal);
      ctx.scale(rxPx, ryPx);
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(rg.rgb, alpha * 0.65);
      ctx.lineWidth = rg.thickness * 0.75;
      ctx.stroke();

      ctx.strokeStyle = rgba([255, 252, 240], alpha * 0.9);
      ctx.lineWidth = rg.thickness * 0.18;
      ctx.stroke();
      ctx.restore();

      // Calor sentido pelo ecrã quando a frente do anel o atravessa
      const dx = (screenCenter - rg.originX) * STAGE_ASPECT;
      const dy = 0.5 - rg.originY;
      const dist = Math.hypot(dx, dy);
      const ringBand = Math.max(0.18, rg.thickness * 2.2);
      return clamp(1 - Math.abs(dist - radius) / ringBand, 0, 1) * alpha;
    }

    // ─── Listeners Firebase ───
    onValue(ref(db, '.info/serverTimeOffset'), snap => {
      serverOffset = snap.val() || 0;
    });

    onValue(ref(db, 'telas/palco_fx'), snap => {
      const val = snap.val();
      if (!val || !val.type) return;
      const nonce = val.nonce || `${val.type}_${val.at}`;
      if (nonce === lastFxNonce) return;
      lastFxNonce = nonce;
      if (Math.abs(now() - (val.at || 0)) < 6000) {
        trigger(val.type, val.at || now(), val.color);
      }
    });

    onValue(ref(db, 'awards/live'), snap => {
      const live = snap.val() || {};
      const active = live.active === true && live.phase && live.phase !== 'idle';
      const nextPhase = active ? live.phase : 'idle';
      const sig = `${nextPhase}|${live.categoryId || ''}|${live.nomineeIndex ?? ''}`;
      awardsPhase = nextPhase;
      wake();

      if (!awardsInited) {
        awardsInited = true;
        lastAwardsSig = sig;
        if (active && live.updatedAt && Math.abs(now() - live.updatedAt) < 5000 && nextPhase === 'winner') {
          trigger('burst_center', live.updatedAt, '#ffe48c');
          trigger('sparks_gold', live.updatedAt);
          trigger('confetti_gold', live.updatedAt);
        }
        return;
      }

      if (sig === lastAwardsSig) return;
      lastAwardsSig = sig;
      if (!active) return;

      const t0 = now();
      if (nextPhase === 'intro') {
        trigger('converge_gold', t0);
      } else if (nextPhase === 'nominee') {
        trigger('wave_gold', t0);
      } else if (nextPhase === 'all') {
        addRing({ startAt: t0, dur: 1500, originX: 0.5, originY: 0.5, maxR: 2.1, color: '#f5d273', thickness: 0.12, intensity: 0.72 });
      } else if (nextPhase === 'winner') {
        trigger('burst_center', t0, '#ffe694');
        trigger('sparks_gold', t0);
        trigger('confetti_gold', t0);
      }
    });

    onValue(ref(db, 'telas/modo123'), snap => {
      const next = snap.val() === true;
      if (lastModo123 === false && next === true) {
        trigger('wave_neon', now());
      } else if (lastModo123 === true && next === false) {
        trigger('converge_gold', now());
      }
      lastModo123 = next;
      modo123 = next;
      if (!next) {
        activeBuzzColor = null;
        prevQuizIdx = -1;
      }
      wake();
    });

    onValue(ref(db, 'telas/sponsors'), snap => {
      const sp = snap.val() || {};
      sponsorsPhase = (sp.active === true && sp.phase) ? sp.phase : 'idle';
      if (sponsorsPhase === 'intro' || sponsorsPhase === 'playlist') {
        waves.length = 0;
        ribbons.length = 0;
        rings.length = 0;
        flashes.length = 0;
        fountainBursts.length = 0;
        particles.length = 0;
        confettiUntil = 0;
        setDimOpacity(0);
        setBloom(GOLD_COLOR, 0);
        currentDim = 0;
        ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
        ctx.clearRect(0, 0, W, H);
        canvas.style.visibility = 'hidden';
      } else {
        wake();
      }
    });

    onValue(ref(db, 'rooms/sala1/config'), snap => {
      const cfg = snap.val() || {};
      const raw = cfg.teams;
      s123Teams = !raw ? [] : (Array.isArray(raw) ? raw.filter(Boolean) : Object.values(raw));
    });

    onValue(ref(db, 'rooms/sala1/game'), snap => {
      const g = snap.val() || {};
      const sc = g.screen || 'lobby';

      if (!modo123) {
        prev123Screen = sc;
        activeBuzzColor = null;
        return;
      }

      // Entrada na final do 1-2-3
      if (sc === 'final' && prev123Screen && prev123Screen !== 'final') {
        trigger('burst_center', now(), '#ffd93b');
        addFountains(now(), 3200, ['#ff6fc0', '#ffd93b', '#35e0ff', '#7dff8a', '#ffffff'], 1.05, 700);
        startConfetti(4800, ['#ff3da8', '#ffd93b', '#35e0ff', '#7dff8a', '#ffffff']);
      }
      prev123Screen = sc;

      // Contagem dramática 1-2-3 sincronizada entre as 5 telas
      if (sc === 'quiz' && g.quiz) {
        const qi = typeof g.quiz.i === 'number' ? g.quiz.i : -1;
        if (qi !== prevQuizIdx) {
          prevQuizIdx = qi;
          if (qi >= 0 && g.quiz.t123 && !g.quiz.shown) {
            trigger('countdown_123', now());
          }
        }
      } else {
        prevQuizIdx = -1;
      }

      // Buzzer colorido radial + bloom sustentado
      const buzzTid =
        (sc === 'quiz' && g.quiz && g.quiz.buzz) ||
        (sc === 'clips' && g.clip && g.clip.buzz) ||
        null;
      const bSig = `${sc}|${buzzTid || ''}`;
      if (bSig !== lastBuzzSig) {
        lastBuzzSig = bSig;
        if (buzzTid) {
          const team = s123Teams.find(t => t.id === buzzTid);
          activeBuzzColor = hexToRgb(team ? team.color : '#35e0ff');
          trigger('buzz_color', now(), team ? team.color : '#35e0ff');
        } else {
          activeBuzzColor = null;
        }
      }

      // Acerto / Erro
      if (g.toast && g.toast.n && g.toast.n !== lastToastN) {
        lastToastN = g.toast.n;
        if (Math.abs(now() - (g.toast.at || now())) < 4500) {
          if (g.toast.kind === 'ok') {
            trigger('burst_center', now(), g.toast.color || '#7dff8a');
            addFountains(now(), 1900, ['#7dff8a', '#35e0ff', '#ffd93b', '#ffffff'], 0.85, 650);
            startConfetti(2800, ['#ff3da8', '#ffd93b', '#35e0ff', '#7dff8a', '#ffffff']);
          } else if (g.toast.kind === 'bad') {
            trigger('pulse_crimson', now());
          }
        }
      }
    });

    // ─── Loop Sob Demanda (0.5x resolução, 30fps cap, dorme quando idle) ───
    const GOLD_COLOR = [245, 208, 108];

    function matchesScope(scope) {
      if (scope === 'all') return true;
      if (scope === 'left') return isLeftWing;
      if (scope === 'right') return isRightWing;
      if (scope === 'center') return isCenter;
      return false;
    }

    function loop() {
      rafId = 0;
      const t = now();

      // Sponsors Intro / Playlist: dorme completamente
      if (sponsorsPhase === 'intro' || sponsorsPhase === 'playlist') {
        setDimOpacity(0);
        setBloom(GOLD_COLOR, 0);
        currentDim = 0;
        ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
        ctx.clearRect(0, 0, W, H);
        canvas.style.visibility = 'hidden';
        return;
      }

      // Cap de 30fps (poupando 50%+ de CPU/GPU no CEF do Unreal)
      if (t - lastRenderAt < 32) {
        rafId = requestAnimationFrame(loop);
        return;
      }
      lastRenderAt = t;

      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      ctx.clearRect(0, 0, W, H);

      let lightFlare = 0;
      let bloomRgb = GOLD_COLOR;
      let bloomAlpha = 0;

      // 1) Emoção de estado: batimento lub-dub em suspense (outro), brilho de vencedor ou buzzer
      const continuousMood =
        (sponsorsPhase === 'idle' && !modo123 && (awardsPhase === 'outro' || awardsPhase === 'winner')) ||
        (sponsorsPhase === 'idle' && modo123 && !!activeBuzzColor);

      if (sponsorsPhase === 'idle' && !modo123 && awardsPhase === 'outro') {
        const delayMs = (0.5 - Math.abs(screenCenter - 0.5)) * 380;
        const phase = ((t - delayMs) % 2200 + 2200) % 2200;
        const lub = Math.exp(-Math.pow((phase - 140) / 85, 2));
        const dub = Math.exp(-Math.pow((phase - 400) / 110, 2)) * 0.78;
        const beat = Math.max(lub, dub);
        if (beat > 0.04) {
          bloomRgb = [255, 214, 102];
          bloomAlpha = Math.max(bloomAlpha, beat * 0.46);
          lightFlare = Math.max(lightFlare, beat * 0.34);
        }
      } else if (sponsorsPhase === 'idle' && !modo123 && awardsPhase === 'winner') {
        const glow = 0.28 + 0.14 * Math.sin(t * 0.003);
        bloomRgb = [255, 218, 108];
        bloomAlpha = Math.max(bloomAlpha, glow);
      } else if (sponsorsPhase === 'idle' && modo123 && activeBuzzColor) {
        const pulse = 0.42 + 0.2 * Math.sin(t * 0.011);
        bloomRgb = activeBuzzColor;
        bloomAlpha = Math.max(bloomAlpha, pulse);
      }

      // 3) Ondas / feixes diagonais
      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i];
        const p = (t - w.startAt) / w.dur;
        if (p > 1) { waves.splice(i, 1); continue; }
        if (p < 0) continue;
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const wx = w.fromX + (w.toX - w.fromX) * e;
        const fade = Math.sin(Math.min(1, p) * Math.PI);
        const h = drawBeam(wx, w.width, w.rgb, w.intensity * (0.35 + 0.65 * fade), w.slant);
        if (h > lightFlare) { lightFlare = h; bloomRgb = w.rgb; }
      }

      // 4) Fitas de luz curvas contínuas 2D
      for (let i = ribbons.length - 1; i >= 0; i--) {
        const rb = ribbons[i];
        const p = (t - rb.startAt) / rb.dur;
        if (p > 1) { ribbons.splice(i, 1); continue; }
        if (p < 0) continue;
        const h = drawRibbon(rb, p, t);
        if (h > 0.02) {
          lightFlare = Math.max(lightFlare, h * 0.85);
          if (h * 0.48 > bloomAlpha) { bloomAlpha = h * 0.48; bloomRgb = rb.rgb; }
        }
      }

      // 5) Ondas de choque circulares 2D em coordenadas físicas
      for (let i = rings.length - 1; i >= 0; i--) {
        const rg = rings[i];
        const p = (t - rg.startAt) / rg.dur;
        if (p > 1) { rings.splice(i, 1); continue; }
        if (p < 0) continue;
        const h = drawRing(rg, p);
        if (h > 0.02) {
          lightFlare = Math.max(lightFlare, h * 0.9);
          if (h * 0.55 > bloomAlpha) { bloomAlpha = h * 0.55; bloomRgb = rg.rgb; }
        }
      }

      // 6) Clarões teatrais (1-2-3 contagem, buzzer, erro, vitória)
      for (let i = flashes.length - 1; i >= 0; i--) {
        const fl = flashes[i];
        const p = (t - fl.startAt) / fl.dur;
        if (p > 1) { flashes.splice(i, 1); continue; }
        if (p < 0 || !matchesScope(fl.scope)) continue;
        const env = Math.sin(p * Math.PI) * (1 - p * 0.45);
        const a = env * fl.strength;
        if (a > bloomAlpha) { bloomAlpha = a; bloomRgb = fl.rgb; }
        lightFlare = Math.max(lightFlare, a * 0.72);
      }

      // 7) 16 Bocais de Fontes de Faíscas Frias (escalonados a partir do centro)
      for (let i = fountainBursts.length - 1; i >= 0; i--) {
        const fb = fountainBursts[i];
        const elapsed = t - fb.startAt;
        if (elapsed > fb.dur + fb.stagger + 300) { fountainBursts.splice(i, 1); continue; }
        if (elapsed < 0 || t - fb.lastEmit < 36) continue;
        fb.lastEmit = t;
        for (let n = 0; n < NOZZLES.length; n++) {
          const nx = NOZZLES[n];
          if (nx < x0 - 0.04 || nx > x1 + 0.04) continue;
          const delay = Math.abs(nx - 0.5) * fb.stagger;
          const localE = elapsed - delay;
          if (localE < 0 || localE > fb.dur) continue;
          const power = Math.min(1, localE / 220) * Math.min(1, (fb.dur - localE) / 480);
          emitNozzleSparks(worldToLocalPx(nx), fb.palette, fb.heightScale, power);
          if (power > 0.2 && 0.24 * power > bloomAlpha) {
            bloomAlpha = Math.max(bloomAlpha, 0.24 * power);
            bloomRgb = [255, 210, 96];
          }
        }
      }

      // 8) Confetis / chuva dourada ou néon
      if (t < confettiUntil && t - lastConfettiEmit > 65) {
        lastConfettiEmit = t;
        emitConfetti();
      }

      // 9) Render das partículas e faíscas
      for (let i = particles.length - 1; i >= 0; i--) {
        const sp = particles[i];
        sp.age++;
        if (sp.age > sp.life || sp.y > H + 40) { particles.splice(i, 1); continue; }
        const fade = Math.min(1, (sp.life - sp.age) / 24);
        if (sp.kind === 'rect') {
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.rot += sp.vrot;
          sp.flip += 0.14;
          ctx.globalAlpha = fade;
          ctx.fillStyle = sp.c;
          ctx.save();
          ctx.translate(sp.x, sp.y);
          ctx.rotate(sp.rot);
          ctx.scale(1, Math.cos(sp.flip));
          ctx.fillRect(-sp.w * 0.5, -sp.h * 0.5, sp.w, sp.h);
          ctx.restore();
        } else if (sp.kind === 'fountain') {
          sp.px = sp.x;
          sp.py = sp.y;
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.vy += sp.g;
          sp.vx *= 0.992;
          // Rastro luminoso
          ctx.globalAlpha = fade * 0.92;
          ctx.strokeStyle = sp.c;
          ctx.lineWidth = sp.r;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sp.px, sp.py);
          ctx.lineTo(sp.x, sp.y);
          ctx.stroke();
          // Ponto incandescente
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // 10) Atualiza dimmer teatral e bloom unificado nos 4 ecrãs periféricos (dirty-checked)
      const targetDim = getTargetDim();
      if (dimmerEl && bloomEl) {
        const effectiveDim = clamp(targetDim - lightFlare * 0.52, 0, 0.86);
        currentDim += (effectiveDim - currentDim) * 0.14;
        if (Math.abs(effectiveDim - currentDim) < 0.004) currentDim = effectiveDim;
        setDimOpacity(currentDim);
        setBloom(bloomRgb, bloomAlpha);
      } else {
        currentDim = targetDim;
      }

      const hasWork =
        waves.length > 0 ||
        ribbons.length > 0 ||
        rings.length > 0 ||
        flashes.length > 0 ||
        fountainBursts.length > 0 ||
        particles.length > 0 ||
        t < confettiUntil ||
        continuousMood ||
        Math.abs(targetDim - currentDim) > 0.004;

      if (hasWork) {
        rafId = requestAnimationFrame(loop);
      } else {
        ctx.clearRect(0, 0, W, H);
        canvas.style.visibility = 'hidden';
      }
    }

    wake();
  };
})();
