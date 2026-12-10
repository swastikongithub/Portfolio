/* Night sky behind the last scene (the dots section and the end credits), drawn in characters like the portrait.
   Stars twinkle at their own pace, some gleam (+ to * to ✦, with little ASCII rays), they lean away from the cursor
   and the ones near it join up into a constellation (connect the dots). A click rings out a wave that sets stars
   off as it passes, and now and then a shooting star crosses. The sky fades in under the red of the contact section
   like dusk. One fixed canvas, drawn only while the section or footer is on screen; still under reduced motion. */
(function () {
  const dots = document.querySelector('.dots'), foot = document.querySelector('.foot');
  if (!dots) return;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const portrait = document.getElementById('ascii');
  const QUIET = [...document.querySelectorAll('.dots__by, .dots__how, .linkbtn, .foot__credits, .foot__bar')];
  const FONT = '"Geist Mono", ui-monospace, Consolas, monospace';
  const cv = document.createElement('canvas');
  cv.className = 'sky'; cv.setAttribute('aria-hidden', 'true');
  document.body.append(cv);
  const ctx = cv.getContext('2d');

  const PAL = ['#EDE9E0', '#EDE9E0', '#EDE9E0', '#F4F1EA', '#C9D6FF', '#9DB4FF', '#FFD9BC', '#FFB38A'];
  const GLYPHS = [['.', '.', '·', '·', ':', '`'], ['·', '+', '*', '+', '·'], ['*', '✦', '+', '*']];
  const SIZE = [9, 11, 14];          // px, by layer
  const DRIFT = [.12, .07, .03];     // parallax: far layers trail the page a little
  const GLEAM = ['+', '*', '✦', '✦', '*', '+'];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp01 = t => t < 0 ? 0 : t > 1 ? 1 : t;
  const smooth = t => { t = clamp01(t); return t * t * (3 - 2 * t); };

  let W = 0, H = 0, dpr = 1, RH = 0, stars = [], raf = 0, visible = false, lastT = 0;
  let mx = -1e4, my = -1e4, mIn = false, lastMove = -1e9, glow = 0;
  const rings = []; let shoot = null, nextShoot = 0;

  const top = () => dots.getBoundingClientRect().top;
  const regionH = () => (foot || dots).getBoundingClientRect().bottom - dots.getBoundingClientRect().top;

  function seed() {
    RH = regionH();
    const n = Math.min(W < 760 ? 420 : 1150, Math.round(W * RH / 1500));
    stars = [];
    for (let i = 0; i < n; i++) {
      const r = Math.random(), L = r < .62 ? 0 : r < .9 ? 1 : 2;
      let x = Math.random() * W, y = Math.random() * RH;
      if (L === 0 && Math.random() < .45) {                    // a soft milky way, corner to corner
        const t = Math.random(), g = (Math.random() + Math.random() + Math.random() - 1.5) * RH * .1;
        x = W * (-.05 + 1.1 * t) + g * .7; y = RH * (.97 - .92 * t) + g;
      }
      const G = GLYPHS[L];
      stars.push({ x, y, L, ch: G[Math.random() * G.length | 0], col: PAL[Math.random() * PAL.length | 0],
        a: L === 0 ? rnd(.2, .5) : L === 1 ? rnd(.32, .66) : rnd(.62, .95),
        w: rnd(.5, 2.4), ph: rnd(0, 6.283), ox: 0, oy: 0, vx: 0, vy: 0, g: -1, cool: 0, X: 0, Y: 0 });
    }
    for (let k = 0; k < Math.max(3, n / 110 | 0); k++) { const s = stars[Math.random() * n | 0]; if (s.L) s.col = '#FF5A48'; }
    stars.sort((a, b) => a.L - b.L);
  }

  function size() {
    dpr = Math.min(devicePixelRatio || 1, 1.75);
    W = document.documentElement.clientWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    seed(); draw(performance.now());
  }

  function gleam(s, now) { if (s.L && s.g < 0 && now > s.cool) { s.g = 0; s.cool = now + 2600; } }

  function draw(now) {
    const dt = Math.min(.05, (now - (lastT || now)) / 1000); lastT = now;
    const T = top(), B = T + RH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (B < 0 || T > H) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, Math.max(0, T), W, Math.min(H, B) - Math.max(0, T)); ctx.clip();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

    const t = RM ? 0 : now / 1000;
    const d0 = T + H * .015, d1 = T + H * .14;                     // dusk: stars come out as the red fades
    const p = portrait && portrait.getBoundingClientRect();
    const quiet = QUIET.map(el => el.getBoundingClientRect());   // text blocks: the sky stays faint behind words
    const live = !RM;
    if (live && Math.random() < dt * 1.6) gleam(stars[Math.random() * stars.length | 0], now);
    const onText = quiet.some(q => mx > q.left - 24 && mx < q.right + 24 && my > q.top - 24 && my < q.bottom + 24);   // reading, not playing
    glow += ((live && mIn && !onText && now - lastMove < 1400 ? 1 : 0) - glow) * Math.min(1, dt * 5);
    const R = 150, near = [], gleaming = [];
    let font = -1;

    for (const s of stars) {
      const bx = s.x, by = s.y + T * (1 - DRIFT[s.L]) + (DRIFT[s.L] * H * .5);
      let tx = 0, ty = 0, a = s.a * (s.L === 2 ? .78 + .22 * Math.sin(t * s.w + s.ph) : .58 + .42 * Math.sin(t * s.w + s.ph));
      if (live && mIn && !onText) {
        const dx = bx - mx, dy = by - my, dd = dx * dx + dy * dy;
        if (dd < R * R) {
          const d = Math.sqrt(dd) || 1, f = 1 - d / R;
          tx = dx / d * f * f * (8 + 7 * s.L); ty = dy / d * f * f * (8 + 7 * s.L);
          a = Math.min(1, a + f * .55);
          if (d < 34) gleam(s, now);
          if (s.L && d < 200) near.push(s);
        } else if (s.L && dd < 200 * 200) near.push(s);
      }
      if (live) { s.vx += (tx - s.ox) * .14; s.vy += (ty - s.oy) * .14; s.vx *= .76; s.vy *= .76; s.ox += s.vx; s.oy += s.vy; }
      const X = bx + s.ox, Y = by + s.oy; s.X = X; s.Y = Y;
      if (Y < T - 20 || Y > B + 20 || Y < -20 || Y > H + 20) continue;
      let m = smooth((Y - d0) / (d1 - d0));
      if (p && p.width) {                                       // stars sit back behind the face: a soft oval, no box
        const ex = (X - (p.left + p.right) / 2) / (p.width * .5), ey = (Y - (p.top + p.height * .4)) / (p.height * .52), e = ex * ex + ey * ey;
        if (e < 1.3) m *= .18 + .82 * smooth((e - .35) / .9);
      }
      for (const q of quiet) if (X > q.left - 14 && X < q.right + 14 && Y > q.top - 10 && Y < q.bottom + 10) { m *= .22; break; }
      a *= m; s.m = m;
      if (s.g >= 0) { gleaming.push(s); continue; }
      if (a < .02) continue;
      if (font !== s.L) { font = s.L; ctx.font = `${SIZE[s.L]}px ${FONT}`; }
      ctx.globalAlpha = a; ctx.fillStyle = s.col; ctx.fillText(s.ch, X, Y);
    }

    // connect the dots: the bright stars around the cursor join up, nearest to nearest
    if (glow > .02 && near.length > 1) {
      near.sort((u, v) => ((u.X - mx) ** 2 + (u.Y - my) ** 2) - ((v.X - mx) ** 2 + (v.Y - my) ** 2));
      const pts = near.slice(0, 6), chain = [pts.shift()];
      while (pts.length) {
        const c = chain[chain.length - 1]; let bi = 0, bd = 1e12;
        pts.forEach((q, i) => { const dd = (q.X - c.X) ** 2 + (q.Y - c.Y) ** 2; if (dd < bd) { bd = dd; bi = i; } });
        chain.push(pts.splice(bi, 1)[0]);
      }
      ctx.font = `10px ${FONT}`; ctx.fillStyle = '#EDE9E0';
      for (let i = 0; i < chain.length - 1; i++) {
        const u = chain[i], v = chain[i + 1], L = Math.hypot(v.X - u.X, v.Y - u.Y), k = Math.max(1, L / 9 | 0);
        for (let j = 1; j < k; j++) {
          const q = j / k, X = u.X + (v.X - u.X) * q, Y = u.Y + (v.Y - u.Y) * q;
          const fade = 1 - Math.min(1, Math.hypot(X - mx, Y - my) / 230);
          ctx.globalAlpha = glow * fade * .55 * smooth((Y - d0) / (d1 - d0)); ctx.fillText('·', X, Y);
        }
      }
      ctx.font = `${SIZE[2]}px ${FONT}`;
      chain.forEach(s => { if (s.g < 0) { ctx.globalAlpha = glow * .9 * (s.m ?? 1); ctx.fillStyle = s.col; ctx.fillText('✦', s.X, s.Y); } });
    }

    // gleams: + to * to ✦ and back, swelling, with ASCII rays at the peak
    for (const s of gleaming) {
      s.g += dt / .95; if (s.g >= 1) { s.g = -1; continue; }
      const k = Math.sin(Math.PI * s.g), A = Math.min(1, (s.a + k) * (s.m ?? 1));
      if (A < .02) continue;
      const fs = SIZE[s.L] * (1 + .9 * k), r1 = fs * .85, r2 = fs * 1.6;
      ctx.fillStyle = s.col;
      ctx.font = `${fs}px ${FONT}`; ctx.globalAlpha = A; ctx.fillText(GLEAM[Math.min(5, s.g * 6 | 0)], s.X, s.Y);
      if (k > .35) {
        ctx.font = `${SIZE[0]}px ${FONT}`;
        ctx.globalAlpha = A * k * .6; ctx.fillText('-', s.X - r1, s.Y); ctx.fillText('-', s.X + r1, s.Y); ctx.fillText('¦', s.X, s.Y - r1); ctx.fillText('¦', s.X, s.Y + r1);
        ctx.globalAlpha = A * k * .25; ctx.fillText('-', s.X - r2, s.Y); ctx.fillText('-', s.X + r2, s.Y);
      }
    }

    // click rings: a wave of dots that sets stars off as it passes
    for (let i = rings.length - 1; i >= 0; i--) {
      const g = rings[i], r = (now - g.t0) * .62, life = 1 - r / 520;
      if (life <= 0) { rings.splice(i, 1); continue; }
      for (const s of stars) { const d = Math.hypot(s.X - g.x, s.Y - g.y); if (d < r && d > r - 22) gleam(s, now); }
      ctx.font = `10px ${FONT}`; ctx.fillStyle = '#EDE9E0';
      const n = Math.max(8, r * 2 * Math.PI / 16 | 0);
      for (let j = 0; j < n; j++) { const q = j / n * 6.283; ctx.globalAlpha = life * .5; ctx.fillText(j % 3 ? '·' : '+', g.x + Math.cos(q) * r, g.y + Math.sin(q) * r); }
    }

    // a shooting star now and then
    if (live) {
      if (!shoot && now > nextShoot && B > 0 && T < H) {
        const ang = rnd(2.65, 2.95), sp = rnd(.75, 1.05);
        shoot = { x: rnd(W * .35, W * 1.02), y: Math.max(T, 0) + rnd(H * .12, H * .45), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, t0: now, life: rnd(900, 1300) };
        if (shoot.y < d1) shoot.y = d1 + rnd(0, H * .2);
        nextShoot = now + rnd(6000, 13000);
      }
      if (shoot) {
        const e = now - shoot.t0, q = e / shoot.life;
        if (q >= 1) shoot = null;
        else {
          const hx = shoot.x + shoot.vx * e, hy = shoot.y + shoot.vy * e, f = Math.sin(Math.PI * q), l = Math.hypot(shoot.vx, shoot.vy);
          const TR = ['✦', '*', '*', '+', '+', '·', '·', '.', '.', '.', '.', '.'];
          ctx.fillStyle = '#F4F1EA';
          TR.forEach((c, j) => { ctx.font = `${j ? 11 : 15}px ${FONT}`; ctx.globalAlpha = f * (1 - j / TR.length) * .95; ctx.fillText(c, hx - shoot.vx / l * j * 11, hy - shoot.vy / l * j * 11); });
        }
      }
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }

  function loop(now) { raf = 0; if (!visible || document.hidden) return; draw(now); if (!RM) raf = requestAnimationFrame(loop); }
  const kick = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop); };

  const seen = new Set();
  const io = new IntersectionObserver(es => {
    es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target));
    visible = seen.size > 0;
    if (visible) { lastT = 0; kick(); } else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); }
  });
  io.observe(dots); if (foot) io.observe(foot);

  addEventListener('scroll', () => { if (RM) kick(); }, { passive: true });       // still sky: redraw as the page moves
  addEventListener('resize', () => size());
  document.addEventListener('visibilitychange', kick);
  if ('ResizeObserver' in window) {
    let lastH = 0;
    new ResizeObserver(() => { const h = regionH(); if (Math.abs(h - lastH) > 30) { lastH = h; seed(); kick(); } }).observe(dots);
  }
  if (!RM) {
    addEventListener('pointermove', e => {
      mx = e.clientX; my = e.clientY; const T = top(); mIn = my > T && my < T + RH; if (mIn) lastMove = performance.now();
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { mIn = false; });
    addEventListener('pointerdown', e => {
      const T = top();
      if (e.clientY < T || e.clientY > T + RH || e.target.closest('a, button, input, label, #ascii')) return;
      rings.push({ x: e.clientX, y: e.clientY, t0: performance.now() }); if (rings.length > 4) rings.shift();
    }, { passive: true });
  }
  size();
})();
