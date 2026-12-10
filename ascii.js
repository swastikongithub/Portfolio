/* Reactive ASCII portrait: every glyph is a particle on a spring.
   Pointer pushes glyphs away and scrambles them; click/tap sends a shockwave.
   Idles (no rAF) when nothing is moving, pauses offscreen, static under reduced motion. */
(function () {
  const root = document.getElementById('ascii');
  const data = window.PORTRAIT_DATA;
  if (!root || !data) return;
  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const calmBtn = document.getElementById('asciiCalm');
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
  const FONT = '"Geist Mono", ui-monospace, Consolas, monospace';

  const decoded = {};
  function decode(g) {
    const cells = [];
    for (let r = 0; r < g.rows; r++) {
      const cs = g.chars[r], cl = g.color[r], al = g.alpha[r];
      for (let c = 0; c < g.cols; c++) {
        const ch = cs[c]; const a = B36.indexOf(al[c]) / 35;
        if (ch === ' ' || a <= 0.02) continue;
        const hex = cl.substr(c * 6, 6);
        cells.push({ c, r, ch, a, col: '#' + hex });
      }
    }
    return { cols: g.cols, rows: g.rows, ramp: g.ramp.replace(/\s/g, '') || '.:+*#', cells };
  }

  let G, n = 0, hx, hy, x, y, vx, vy, alpha, col, home, cur;
  let cw = 8, lh = 16, W = 0, H = 0, dpr = 1, fs = 12;
  let px = -1e4, py = -1e4, inside = false, running = false, visible = false, intro = false, calm = false;
  const waves = [];

  function build() {
    const key = root.clientWidth < 400 ? 'sm' : 'lg';
    if (!decoded[key]) decoded[key] = decode(data[key]);
    const same = G === decoded[key];
    G = decoded[key]; n = G.cells.length;
    if (!same) {
      hx = new Float32Array(n); hy = new Float32Array(n); x = new Float32Array(n); y = new Float32Array(n);
      vx = new Float32Array(n); vy = new Float32Array(n); alpha = new Float32Array(n);
      col = new Array(n); home = new Array(n); cur = new Array(n);
      for (let i = 0; i < n; i++) { const k = G.cells[i]; alpha[i] = k.a; col[i] = k.col; home[i] = k.ch; cur[i] = k.ch; }
    }
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = root.clientWidth; cw = W / G.cols; lh = cw * 2; H = Math.round(G.rows * lh);
    fs = cw / 0.6;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.height = H + 'px';
    for (let i = 0; i < n; i++) { const k = G.cells[i]; hx[i] = (k.c + .5) * cw; hy[i] = (k.r + .5) * lh; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `${fs}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    draw();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const lantern = inside && !calm ? cw * 22 : 0;
    for (let i = 0; i < n; i++) {
      const X = hx[i] + x[i], Y = hy[i] + y[i];
      let a = alpha[i];
      if (lantern) {
        const dx = X - px, dy = Y - py, d = Math.sqrt(dx * dx + dy * dy);
        if (d < lantern) a = Math.min(1, a + (1 - d / lantern) * .55);
      }
      ctx.globalAlpha = a; ctx.fillStyle = col[i];
      ctx.fillText(cur[i], X, Y);
    }
    ctx.globalAlpha = 1;
  }

  function step() {
    const R = cw * 11, R2 = R * R, ramp = G.ramp, rl = ramp.length;
    let energy = 0;
    for (let w = waves.length - 1; w >= 0; w--) { const wv = waves[w]; wv.r += cw * 2.6; wv.life -= 1; if (wv.life <= 0) waves.splice(w, 1); }
    for (let i = 0; i < n; i++) {
      const X = hx[i] + x[i], Y = hy[i] + y[i];
      if (inside && !calm) {
        const dx = X - px, dy = Y - py, d2 = dx * dx + dy * dy;
        if (d2 < R2 && d2 > 0.01) {
          const d = Math.sqrt(d2), f = (1 - d / R); const s = f * f * cw * .9;
          vx[i] += dx / d * s; vy[i] += dy / d * s;
        }
      }
      for (let w = 0; w < waves.length; w++) {
        const wv = waves[w], dx = X - wv.x, dy = Y - wv.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        const band = Math.abs(d - wv.r);
        if (band < cw * 3) { const s = (1 - band / (cw * 3)) * wv.life / 40 * cw * 1.6; vx[i] += dx / d * s; vy[i] += dy / d * s; }
      }
      vx[i] += -x[i] * .075; vy[i] += -y[i] * .075;
      vx[i] *= .82; vy[i] *= .82;
      x[i] += vx[i]; y[i] += vy[i];
      const off = Math.abs(x[i]) + Math.abs(y[i]);
      if (off > cw * .7) { if (Math.random() < .25) cur[i] = ramp[(Math.random() * rl) | 0]; }
      else cur[i] = home[i];
      energy += off + Math.abs(vx[i]) + Math.abs(vy[i]);
    }
    return energy / n;
  }

  function loop() {
    if (!visible) { running = false; return; }
    const e = step(); draw();
    if (e < .02 && !inside && !waves.length) {
      for (let i = 0; i < n; i++) { x[i] = y[i] = vx[i] = vy[i] = 0; cur[i] = home[i]; }
      draw(); running = false; return;
    }
    requestAnimationFrame(loop);
  }
  function kick() { if (RM || running || !visible) return; running = true; requestAnimationFrame(loop); }

  function assemble() {
    if (intro || RM) return; intro = true;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = (0.4 + Math.random()) * W * .35;
      x[i] = Math.cos(a) * r; y[i] = Math.sin(a) * r * .6; vx[i] = vy[i] = 0; cur[i] = G.ramp[(Math.random() * G.ramp.length) | 0];
    }
    kick();
  }

  function local(e) { const b = canvas.getBoundingClientRect(); px = e.clientX - b.left; py = e.clientY - b.top; }
  if (!RM) {
    root.addEventListener('pointermove', e => { local(e); inside = true; kick(); }, { passive: true });
    root.addEventListener('pointerleave', () => { inside = false; px = py = -1e4; });
    root.addEventListener('pointercancel', () => { inside = false; px = py = -1e4; });
    root.addEventListener('pointerdown', e => { if (calm) return; local(e); waves.push({ x: px, y: py, r: 0, life: 40 }); kick(); });
    window.addEventListener('blur', () => { inside = false; });
  }
  if (calmBtn) {
    if (RM) calmBtn.hidden = true;
    calmBtn.addEventListener('click', () => {
      calm = !calm; calmBtn.setAttribute('aria-pressed', String(calm)); calmBtn.textContent = calm ? 'Let it move' : 'Hold still';
      if (calm) { inside = false; waves.length = 0; } kick();
    });
  }

  new IntersectionObserver(es => {
    es.forEach(en => { visible = en.isIntersecting; if (visible && en.intersectionRatio >= .3) assemble(); if (visible) kick(); });
  }, { threshold: [0, .3] }).observe(root);

  let rw = 0;
  new ResizeObserver(() => { if (root.clientWidth !== rw) { rw = root.clientWidth; build(); } }).observe(root);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { build(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { visible = false; return; } const b = root.getBoundingClientRect(); visible = b.bottom > 0 && b.top < innerHeight; kick(); });
})();
