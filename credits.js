/* End credits, on a screen of their own. The footer's film leader opens them with an iris from the button; they roll
   up like the end of a film over a night sky, hold on the one name that matters (you), then a post-credits scene.
   Scroll, drag or use the keys to move through them: the roll waits while you do, then carries on. #credits links
   straight here and the back button closes them. Under reduced motion nothing rolls: it's a page to scroll. */
(function () {
  const dlg = document.getElementById('credits'), btn = document.getElementById('rollBtn');
  if (!dlg || !btn) return;
  const html = document.documentElement;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = dlg.querySelector('.roll__view'), sky = dlg.querySelector('.roll__sky'), scrub = dlg.querySelector('.roll__scrub i');
  const you = dlg.querySelector('.roll__you');
  const SPEED = 60;                    // px a second: a pixel a frame at 60 Hz, so the roll never stutters on rounding
  let raf = 0, last = 0, hold = 0, pos = 0, set = 0, opener = null, pushed = false;

  // wide screens: the slate rises into the dark under the quote, stopping far enough below the line that its
  // clapstick still clears the words when it swings open, and the wrap rises to sit just under the portrait.
  // The quote wraps and the portrait sizes differently at every width, so both are measured.
  const quoteBox = document.querySelector('.dots__copy'), slateObj = btn.querySelector('.slate__obj');
  const wrap = document.querySelector('.foot__wrap'), portrait = document.getElementById('ascii'), footTop = btn.parentElement;
  function lift() {
    btn.style.removeProperty('--lift');
    if (wrap) wrap.style.removeProperty('--lift');
    footTop.style.removeProperty('--shrink');
    if (!quoteBox || innerWidth <= 1080) return;
    const em = parseFloat(getComputedStyle(btn).fontSize);
    const room = slateObj.getBoundingClientRect().top - quoteBox.getBoundingClientRect().bottom - 7 * em;
    if (room > 0) btn.style.setProperty('--lift', Math.round(room) + 'px');
    if (!wrap || !portrait) return;
    // the portrait's shoulders fade out well above its box, so the wrap tucks into that faded bottom strip
    const pr = portrait.getBoundingClientRect(), gap = wrap.getBoundingClientRect().top - (pr.bottom - .16 * pr.height);
    if (gap > 0) wrap.style.setProperty('--lift', Math.round(gap) + 'px');
    // both have risen, so the small print follows them up instead of leaving an empty band above it
    const floor = footTop.getBoundingClientRect().bottom - parseFloat(getComputedStyle(footTop).paddingBottom);
    const shrink = floor - Math.max(btn.getBoundingClientRect().bottom, wrap.getBoundingClientRect().bottom);
    if (shrink <= 0) return;
    // the whole row moves up by that much and each piece lifts that much less, so they stay put and the page ends sooner
    footTop.style.setProperty('--shrink', Math.round(shrink) + 'px');
    for (const el of [btn, wrap]) el.style.setProperty('--lift', Math.max(0, (parseFloat(el.style.getPropertyValue('--lift')) || 0) - Math.round(shrink)) + 'px');
  }
  lift(); addEventListener('load', lift); addEventListener('resize', lift);
  if (document.fonts) document.fonts.ready.then(lift);
  if (window.ResizeObserver && quoteBox) { const ro = new ResizeObserver(lift); ro.observe(quoteBox); if (portrait) ro.observe(portrait); }

  const max = () => view.scrollHeight - view.clientHeight;
  // past the thank-you there is nothing left to skip to, so the skip goes
  const progress = () => { const m = max(); scrub.style.transform = `scaleX(${m > 0 ? (view.scrollTop / m).toFixed(4) : 0})`;
    dlg.classList.toggle('is-end', view.scrollTop + view.clientHeight / 2 >= you.offsetTop + you.offsetHeight / 2 - 4); };
  function frame(t) {
    const dt = Math.min(.05, (t - last) / 1000); last = t;
    if (t > hold) {
      if (pos >= max() - .5) { raf = 0; return; }        // the end: it holds on the post-credits scene
      pos = Math.min(max(), pos + SPEED * dt); view.scrollTop = pos; set = view.scrollTop;
    }
    raf = requestAnimationFrame(frame);
  }
  const roll = (wait = 0) => { if (RM) return; hold = performance.now() + wait; pos = view.scrollTop; if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  // anything that moves it that isn't the roll (wheel, finger, keys, scrollbar) holds the roll until it settles
  view.addEventListener('scroll', () => {
    progress();
    if (dlg.open && Math.abs(view.scrollTop - set) > 2) { pos = set = view.scrollTop; roll(1800); }
  }, { passive: true });

  // the sky: the night the credits roll through. Characters at three depths drift up with the crawl (the near ones
  // faster), stretch into streaks when it moves fast, part round a cursor or finger and spring back; now and then a
  // shooting star. As the last names come up, a red dawn rises behind them: the night ends where the credits do.
  // Canvas 2D, only while the credits are open. Under reduced motion it holds still; the dawn still follows the scroll.
  const Sky = (() => {
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d'); sky.append(cv);
    const G = ['·', '·', '.', '·', '+', '*', '✦'], C = ['#EDE9E0', '#EDE9E0', '#F4F1EA', '#C9D6FF', '#9DB4FF', '#FFD9BC'];
    const SIZES = [9, 10, 12, 15], pick = a => a[Math.random() * a.length | 0];
    const mono = (getComputedStyle(html).getPropertyValue('--f-mono') || 'monospace').trim();
    let W = 0, H = 0, stars = [], run = 0, t0 = 0, lastY = 0, vel = 0, px = -1e4, py = -1e4, shot = null, nextShot = 0;
    function size() {
      const dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(340, Math.round(W * H / 4200));
      stars = Array.from({ length: n }, () => { const z = Math.random();
        return { x: Math.random() * W, y: Math.random() * H, z, g: pick(G), c: pick(C), s: SIZES[Math.min(3, z * 4 | 0)], tw: Math.random() * 6.3, ts: .5 + Math.random() * 1.5, ox: 0, oy: 0, vx: 0, vy: 0 }; })
        .sort((a, b) => a.s - b.s);   // grouped by size, so the font is set four times a frame, not hundreds
    }
    function draw(now) {
      const dt = Math.min(.05, Math.max(.001, (now - t0) / 1000)); t0 = now;
      const y = view.scrollTop, dy = y - lastY; lastY = y;
      vel += (dy / dt - vel) * .15;
      const m = max(), p = m > 0 ? y / m : 0, dawn = Math.min(1, Math.max(0, (p - .5) / .42));
      ctx.clearRect(0, 0, W, H);
      if (dawn > 0) {
        const g = ctx.createLinearGradient(0, H, 0, H * .3);
        g.addColorStop(0, `rgba(255,74,58,${(.26 * dawn).toFixed(3)})`); g.addColorStop(.4, `rgba(255,128,84,${(.08 * dawn).toFixed(3)})`); g.addColorStop(1, 'rgba(255,128,84,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
      if (!RM && px > -1e3) {   // a little light where you are
        const g = ctx.createRadialGradient(px, py, 0, px, py, 240);
        g.addColorStop(0, 'rgba(255,228,200,.04)'); g.addColorStop(1, 'rgba(255,236,214,0)'); ctx.fillStyle = g; ctx.fillRect(px - 240, py - 240, 480, 480);
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let font = 0;
      const speed = Math.abs(vel), dir = Math.sign(vel);
      for (const s of stars) {
        if (!RM) {
          s.y -= dy * (.06 + s.z * .34);
          if (s.y < -24) { s.y += H + 48; s.x = Math.random() * W; } else if (s.y > H + 24) { s.y -= H + 48; s.x = Math.random() * W; }
          const ex = s.x + s.ox - px, ey = s.y + s.oy - py, d2 = ex * ex + ey * ey;
          if (d2 < 19600) { const d = Math.sqrt(d2) || 1, f = (1 - d / 140) * 1400 * (.35 + s.z); s.vx += ex / d * f * dt; s.vy += ey / d * f * dt; }
          s.vx = (s.vx - s.ox * 46 * dt) * .87; s.vy = (s.vy - s.oy * 46 * dt) * .87; s.ox += s.vx * dt; s.oy += s.vy * dt;
        }
        const x = s.x + s.ox, sy = s.y + s.oy, near = px > -1e3 ? Math.max(0, 1 - Math.hypot(x - px, sy - py) / 220) : 0;
        const tw = RM ? .5 : .5 + .5 * Math.sin(s.tw + now / 1000 * s.ts);
        ctx.globalAlpha = Math.min(1, .12 + tw * .5 * (.3 + .7 * s.z) + near * .55);
        const st = RM ? 0 : Math.min(180, speed * (.012 + s.z * .05));
        if (st > 6) {
          ctx.strokeStyle = s.c; ctx.lineWidth = .5 + s.z * 1.2; ctx.beginPath(); ctx.moveTo(x, sy); ctx.lineTo(x, sy + dir * st); ctx.stroke();
        } else {
          if (font !== s.s) { font = s.s; ctx.font = `${s.s}px ${mono}`; }
          ctx.fillStyle = s.c; ctx.fillText(s.g, x, sy);
        }
      }
      if (!RM) {
        if (!shot && now > nextShot) { const x = W * (.25 + Math.random() * .7); shot = { x, y: H * Math.random() * .4, t: 0, L: 140 + Math.random() * 120, a: Math.PI * (.68 + Math.random() * .12) }; }
        if (shot) {
          shot.t += dt / .9; const k = shot.t, hx = shot.x + Math.cos(shot.a) * k * W * .45, hy = shot.y + Math.sin(shot.a) * k * W * .45;
          const tx = hx - Math.cos(shot.a) * shot.L, ty = hy - Math.sin(shot.a) * shot.L, g = ctx.createLinearGradient(tx, ty, hx, hy);
          g.addColorStop(0, 'rgba(244,241,234,0)'); g.addColorStop(1, 'rgba(244,241,234,.85)');
          ctx.globalAlpha = Math.sin(Math.min(1, k) * Math.PI); ctx.strokeStyle = g; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
          if (k >= 1) { shot = null; nextShot = now + 4500 + Math.random() * 5000; }
        }
      }
      ctx.globalAlpha = 1;
    }
    const loop = t => { draw(t); run = requestAnimationFrame(loop); };
    dlg.addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; });
    dlg.addEventListener('pointerleave', () => { px = py = -1e4; });
    dlg.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') px = py = -1e4; });
    dlg.addEventListener('pointercancel', () => { px = py = -1e4; });
    addEventListener('resize', () => { if (dlg.open) { size(); if (RM) draw(performance.now()); } });
    if (RM) view.addEventListener('scroll', () => { if (dlg.open) draw(performance.now()); }, { passive: true });
    return {
      start() { size(); lastY = view.scrollTop; vel = 0; shot = null; nextShot = performance.now() + 2500; t0 = performance.now(); if (RM) draw(t0); else if (!run) run = requestAnimationFrame(loop); },
      stop() { cancelAnimationFrame(run); run = 0; px = py = -1e4; }
    };
  })();

  function open(fromLink) {
    if (dlg.open) return;
    opener = document.activeElement;
    const b = btn.getBoundingClientRect(), onScreen = !fromLink && b.bottom > 0 && b.top < innerHeight;
    const s = (onScreen && btn.querySelector('.slate__obj') || btn).getBoundingClientRect();
    const cx = onScreen ? s.left + s.width / 2 : innerWidth / 2, cy = onScreen ? s.top + s.height / 2 : innerHeight / 2;
    dlg.style.setProperty('--mx', cx + 'px'); dlg.style.setProperty('--my', cy + 'px');
    dlg.style.setProperty('--mr', Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 'px');
    Sky.start();
    dlg.showModal(); html.classList.add('is-rolling'); document.dispatchEvent(new Event('roll:open'));
    view.scrollTop = 0; pos = set = 0; progress();
    requestAnimationFrame(() => requestAnimationFrame(() => dlg.classList.add('is-on')));
    view.focus({ preventScroll: true });
    if (location.hash !== '#credits') { history.pushState({ credits: 1 }, '', '#credits'); pushed = true; }
    roll(1900);                                          // a moment on the title card before it starts to roll
  }
  function close(fromHistory) {
    if (!dlg.open || dlg.classList.contains('is-closing')) return;
    cancelAnimationFrame(raf); raf = 0;
    dlg.classList.remove('is-on'); dlg.classList.add('is-closing');
    const done = () => {
      dlg.classList.remove('is-closing'); dlg.close(); html.classList.remove('is-rolling'); Sky.stop();
      document.dispatchEvent(new Event('roll:close'));
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
    if (RM) done(); else setTimeout(done, 620);
    if (!fromHistory) {
      if (pushed) history.back();
      else if (location.hash === '#credits') history.replaceState(null, '', location.pathname + location.search);
    }
    pushed = false;
  }

  // the slate claps first, then the credits open from it. Under reduced motion it just opens.
  let clapping = false;
  btn.addEventListener('click', () => {
    if (RM) { open(false); return; }
    if (clapping || dlg.open) return;
    clapping = true; btn.classList.remove('is-tease'); btn.classList.add('is-clap');
    document.dispatchEvent(new Event('roll:clap'));
    setTimeout(() => open(false), 320);
    setTimeout(() => { btn.classList.remove('is-clap'); clapping = false; }, 900);
  });
  // when it comes into view it claps once on its own (again only if you've been away a while)
  if (!RM && 'IntersectionObserver' in window) {
    let lastTease = -1e9;
    new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting || clapping || performance.now() - lastTease < 8000) return;
      lastTease = performance.now(); btn.classList.remove('is-tease'); void btn.offsetWidth; btn.classList.add('is-tease');
    }), { threshold: .9 }).observe(btn);
    btn.addEventListener('animationend', e => { if (/^slate-(tease|lift)$/.test(e.animationName)) btn.classList.remove('is-tease'); });
  }
  dlg.querySelector('.roll__x').addEventListener('click', () => close());
  dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
  dlg.querySelector('.roll__skip').addEventListener('click', () => {
    view.scrollTo({ top: you.offsetTop - (view.clientHeight - you.offsetHeight) / 2, behavior: RM ? 'auto' : 'smooth' });
  });
  dlg.querySelector('.roll__again').addEventListener('click', () => { view.scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }); view.focus({ preventScroll: true }); });
  // the post-credits "say hi" goes back to the film, straight to the contact sheet
  dlg.querySelector('.roll__hi').addEventListener('click', e => {
    e.preventDefault(); close();
    setTimeout(() => document.dispatchEvent(new CustomEvent('roll:goto', { detail: '#contact' })), RM ? 0 : 660);
  });
  addEventListener('popstate', () => { if (location.hash === '#credits') open(true); else close(true); });
  if (location.hash === '#credits') addEventListener('load', () => setTimeout(() => open(true), 300), { once: true });

  // the slate leans a little toward the cursor, like the envelope does
  if (!RM && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    btn.addEventListener('pointermove', e => {
      const r = btn.getBoundingClientRect();
      btn.style.setProperty('--tx', (((e.clientX - r.left) / r.width - .5) * 8).toFixed(1) + 'px');
      btn.style.setProperty('--ty', (((e.clientY - r.top) / r.height - .5) * 6).toFixed(1) + 'px');
    });
    btn.addEventListener('pointerleave', () => { btn.style.setProperty('--tx', '0px'); btn.style.setProperty('--ty', '0px'); });
  }
})();
