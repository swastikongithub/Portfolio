/* Final Cut v3: motion + interaction. GSAP + ScrollTrigger, Lenis as the one smooth-scroll engine. */
(function () {
  const d = document, html = d.documentElement;
  const $ = (s, r = d) => r.querySelector(s), $$ = (s, r = d) => [...r.querySelectorAll(s)];
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MOBILE = () => innerWidth <= 760;
  const hasGSAP = !!(window.gsap && window.ScrollTrigger);
  const store = (() => { try { return JSON.parse(localStorage.getItem('fc3') || '{}'); } catch (e) { return {}; } })();
  const save = () => { try { localStorage.setItem('fc3', JSON.stringify(store)); } catch (e) {} };

  /* ---------- smooth scroll ---------- */
  let lenis = null;
  if (hasGSAP) {
    gsap.registerPlugin(ScrollTrigger);
    // on phones the address bar slides in and out as you scroll, resizing the viewport each time. Re-measuring every
    // scene on each of those is what made the scroll jolt, so only a real width change re-measures.
    ScrollTrigger.config({ ignoreMobileResize: true });
  }
  if (!RM && window.Lenis && hasGSAP) {
    lenis = new Lenis({ lerp: .11, wheelMultiplier: 1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
  }
  function goTo(target) {
    const el = typeof target === 'string' ? $(target) : target; if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: 0, duration: 1.2 }); else el.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' });
  }
  $$('a[href^="#"]:not(.roll a)').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href'); if (id.length < 2) return; const el = $(id); if (!el) return;
    e.preventDefault(); history.replaceState(null, '', id);
    if (menuOpen) { closeMenu(false); if (lenis) { lenis.start(); lenis.scrollTo(el, { immediate: true, force: true }); } else el.scrollIntoView(); }
    else goTo(el);
    if (id !== '#top') { el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); }
  }));

  /* ---------- sound (off by default) ---------- */
  let actx = null, soundOn = false;
  function tick(f = 1800, dur = .045, vol = .05) {
    if (!soundOn) return;
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const len = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, len, actx.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    const src = actx.createBufferSource(), bp = actx.createBiquadFilter(), g = actx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.2; g.gain.value = vol;
    src.buffer = buf; src.connect(bp).connect(g).connect(actx.destination); src.start();
  }
  const soundBtn = $('#soundBtn');
  soundBtn.addEventListener('click', () => { soundOn = !soundOn; soundBtn.setAttribute('aria-pressed', soundOn); soundBtn.textContent = soundOn ? 'Sound on' : 'Sound off'; tick(2400); });
  d.addEventListener('click', e => { if (e.target.closest('button, a') && !e.target.closest('#rollBtn')) tick(); });
  // the slate: wood on wood, a sharp low crack with a bright edge on it
  d.addEventListener('roll:clap', () => { tick(900, .08, .2); tick(3600, .025, .07); });

  /* ---------- toast ---------- */
  const toast = $('#toast'); let tt;
  function say(msg) { toast.textContent = msg; toast.classList.add('is-on'); clearTimeout(tt); tt = setTimeout(() => toast.classList.remove('is-on'), 2200); }

  /* ---------- theme ---------- */
  const themeBtn = $('#themeBtn'), themeLabel = $('#themeLabel');
  function syncTheme() { const night = html.dataset.theme === 'night'; themeBtn.setAttribute('aria-pressed', night); themeLabel.textContent = night ? 'Day' : 'Night'; $('meta[name="theme-color"]').content = getComputedStyle(html).getPropertyValue('--paper').trim(); }
  function setTheme(t) { html.dataset.theme = t; store.theme = t; save(); syncTheme(); }
  themeBtn.addEventListener('click', e => {
    const next = html.dataset.theme === 'night' ? 'day' : 'night';
    if (!d.startViewTransition || RM) return setTheme(next);
    const b = themeBtn.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const r = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
    d.startViewTransition(() => setTheme(next)).ready.then(() => {
      html.animate({ clipPath: [`circle(0 at ${cx}px ${cy}px)`, `circle(${r}px at ${cx}px ${cy}px)`] }, { duration: 700, easing: 'cubic-bezier(.77,0,.175,1)', pseudoElement: '::view-transition-new(root)' });
    });
  });
  syncTheme();

  /* ---------- HERO layout: fit the name, seat the figure under it ---------- */
  const hero = $('#hero'), nameEl = $('.hero__name'), word = $('.hero__word'), fig = $('#heroFig');
  const letters = $$('.hero__word > span');
  const imgs = $$('.hero__img'), lift = $('.hero__lift');
  // anything parked on the hero (see parked/coil) re-measures on fc:hero-layout and plays in on fc:hero-intro
  const heroSays = name => d.dispatchEvent(new Event('fc:' + name));
  const BASE_W = () => Math.max(62, Math.min(125, +getComputedStyle(html).getPropertyValue('--stretch') - 20));
  function capRatio() {
    const c = d.createElement('canvas').getContext('2d'); c.font = '900 100px Archivo';
    const m = c.measureText('SWASTIK'); return { asc: (m.actualBoundingBoxAscent || 72) / 100 };
  }
  function layoutHero() {
    const W = innerWidth, H = hero.clientHeight || innerHeight;
    nameEl.style.setProperty('--mw', BASE_W());
    nameEl.style.setProperty('--mh', '100px');
    const w100 = word.getBoundingClientRect().width || 1;
    const target = W - 2 * (MOBILE() ? 6 : 14);
    const fs = 100 * target / w100;
    nameEl.style.setProperty('--mh', fs.toFixed(2) + 'px');
    if (MOBILE()) { hero.classList.remove('is-roll-stacked'); heroSays('hero-layout'); return; }
    // baseline: line box is .8em tall; Archivo's baseline sits ~.73em from the top of that box at line-height .8
    const nb = nameEl.getBoundingClientRect();
    const { asc } = capRatio();
    const half = (fs * .8 - fs * (asc + .02)) / 2; // approx half-leading for caps
    const capBottom = nb.top + window.scrollY - hero.offsetTop + Math.max(0, half) + fs * asc;
    let fh = (H - capBottom) / (1 - .22);
    fh = Math.max(H * .55, Math.min(fh, H * .92));
    hero.style.setProperty('--fh', fh.toFixed(1) + 'px');
    // "always rolling" runs ~70% of a photo-width out to the left; where that space is missing, stack it (the phone layout)
    hero.classList.toggle('is-roll-stacked', W / 2 - fh * .2168 < fh * .4335 * .74);
    hero.style.setProperty('--capb', capBottom.toFixed(1) + 'px');
    fitColumns();
    heroSays('hero-layout');
  }

  // nothing may fall off the bottom of the hero. Measured from layout boxes (offsets), never from
  // getBoundingClientRect: the intro slides these in from y:24, and a re-measure mid-intro (fonts, load,
  // resize) used to read them 24px low and drop the Hours row and the Now showing list for no reason.
  function fitColumns() {
    hero.classList.remove('is-tight', 'is-tighter');
    if (MOBILE()) return;
    const cols = [$('.hero__left'), $('.hero__right')];
    const limit = hero.clientHeight - 16;
    const bottomOf = k => { let y = k.offsetHeight; for (let e = k; e && e !== hero; e = e.offsetParent) y += e.offsetTop; return y; };
    const over = () => cols.some(c => { const k = c.lastElementChild; return k && bottomOf(k) > limit; });
    if (over()) hero.classList.add('is-tight');
    if (over()) hero.classList.add('is-tighter');
  }

  /* ---------- HERO intro + scroll + pointer ---------- */
  function heroMotion() {
    const drawn = () => hero.classList.add('is-drawn');
    heroSays('hero-intro');
    if (RM || !hasGSAP) { drawn(); return; }
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.from(letters, { yPercent: 110, opacity: 0, duration: 1.1, stagger: .055 }, 0)
      .from(lift, { y: 70, duration: 1.5, ease: 'power3.out' }, .15)
      .from(imgs, { '--b': '14px', duration: 1.5, ease: 'power3.out' }, .15)
      .fromTo('.facts', { '--rule': 0 }, { '--rule': 1, duration: 1.1, ease: 'expo.inOut' }, .42)
      .from('.hero__left > *, .facts > div, .sheet', { y: 24, opacity: 0, duration: .9, stagger: .06 }, .55)
      .add(drawn, .95);
    if (MOBILE()) return;
    gsap.to(nameEl, { '--mw': () => Math.min(125, BASE_W() + 36), ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to(lift, { yPercent: -6, scale: 1.03, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
    if (matchMedia('(pointer: fine)').matches) {
      const wx = gsap.quickTo(word, 'x', { duration: 1, ease: 'power3' });
      const fx = [gsap.quickTo(lift, 'x', { duration: 1.2, ease: 'power3' })];
      hero.addEventListener('pointermove', e => { const k = e.clientX / innerWidth - .5; wx(k * -22); fx.forEach(f => f(k * 14)); });
      hero.addEventListener('pointerleave', () => { wx(0); fx.forEach(f => f(0)); });
    }
  }

  /* ---------- LOGLINE word scrub ---------- */
  const logline = $('#logline'); let words = [];
  (function split() {
    const walk = node => {
      [...node.childNodes].forEach(ch => {
        if (ch.nodeType === 3) {
          const parts = ch.textContent.split(/(\s+)/); const frag = d.createDocumentFragment();
          parts.forEach(p => { if (!p) return; if (/^\s+$/.test(p)) frag.append(p); else { const s = d.createElement('span'); s.className = 'w'; s.textContent = p; frag.append(s); words.push(s); } });
          ch.replaceWith(frag);
        } else if (ch.nodeType === 1 && ch.tagName !== 'svg') walk(ch);
      });
    };
    walk(logline);
  })();
  const hl = $('.hl'), loglineSec = logline.parentElement;

  /* ---------- FOCUS list ---------- */
  const focusItems = $$('#focusList li');
  // for example: under the intro (desktop), a picture of the thing in focus. Project shots reuse the takes' own screens.
  const eg = $('#eg');
  const showEg = eg && (() => {
    const stage = $('.eg__stage', eg), what = $('.eg__what', eg), cap = $('.eg__cap', eg);
    const img = (src, pos) => { const i = d.createElement('img'); i.src = src; i.alt = ''; i.loading = 'lazy'; i.decoding = 'async'; if (pos) i.style.objectPosition = pos; return i; };
    const screen = sel => { const c = $(sel).cloneNode(true); c.querySelectorAll('[id]').forEach(n => n.removeAttribute('id')); return c; };
    const card = (b, t) => { const c = d.createElement('div'); c.className = 'eg__card'; c.innerHTML = '<b></b><span></span>'; c.firstChild.textContent = b; c.lastChild.textContent = t; return c; };
    const views = [
      [() => img('img/eg-site.webp'), 'This one. You’re on it.'],
      [() => screen('.take--a .take__screen'), 'Dispatchly: live delivery tracking'],
      [() => screen('.take--b .take__screen'), 'LPU Reserve: no double bookings'],
      [() => screen('.take--c .take__screen'), 'SyncSpace: two people, one doc'],
      [() => img('img/frame-2568-900.webp', '50% 62%'), 'The Playground, further down'],
      [() => img('img/reel-DSg5RsdEQIh.jpg'), '149K views on this one'],
      [() => img('img/reel-DbD5Fk1N5vy.jpg', '50% 48%'), '@swastik.mov on Instagram'],
      [() => card('CinderPass', 'A rally through a generated volcano · Unity 6'), 'In the B-sides, below the takes'],
    ];
    const made = [];
    let cur = -1;
    eg.hidden = false;
    eg.addEventListener('click', () => { const a = focusItems[cur] && focusItems[cur].querySelector('a'); if (a) a.click(); else if (cur === 7) goTo('.bsides'); });
    focusItems.forEach((li, i) => li.addEventListener('pointerenter', () => show(i)));
    function show(i) {
      if (i === cur || !views[i]) return; cur = i;
      if (!made[i]) { made[i] = views[i][0](); stage.append(made[i]); void made[i].offsetWidth; }
      made.forEach((m, k) => m && m.classList.toggle('is-on', k === i));
      what.textContent = focusItems[i].firstChild.textContent.trim();
      cap.textContent = views[i][1];
    }
    show(0);
    return show;
  })();

  /* ---------- MAIL: a puffy envelope that lives in the corner ----------
     It flies in once you start scrolling and lands with a squash. Every so often it takes a lap and leaves a trail of
     dots behind it (connect the dots). It leans toward your cursor, the flap peeks as you get close and opens when you
     reach it, and it sways when you scroll. Click it and it launches off to your mail app (the address is copied too),
     then flies back. It steps aside while the contact section, which shows the address, is on screen. */
  const post = $('#post');
  if (post) (function mail() {
    const fly = $('.post__fly', post), squash = $('.post__squash', post), shade = $('.post__shadow', post);
    const href = post.getAttribute('href'), addr = href.replace(/^mailto:/, '');
    const live = !RM && hasGSAP, FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
    const S = { x: 0, y: 0, r: 0 };                                               // the flight: offset from the corner (px, deg)
    const J = { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, tx: 0, ty: 0, tr: 0 };     // a jelly spring on top: scroll sway, the lean toward you
    let state = live ? 'waiting' : 'home', flight = null, raf = 0, lastT = 0, idleT = 0, emitAt = null, hovering = false, said = false, away = false, lastPick = '';
    if (!live) post.classList.add('is-static'); else post.classList.add('is-waiting');

    // the trail: a pool of dots laid every few px along the flight; each one shrinks and fades
    const layer = d.createElement('div'); layer.className = 'post-dots'; layer.setAttribute('aria-hidden', 'true'); d.body.append(layer);
    const dots = Array.from({ length: 48 }, () => { const e = d.createElement('i'); layer.append(e); return { e, x: 0, y: 0, t: -1e9, s: 1, on: false }; });
    let di = 0;
    const LIFE = 720;
    let H = null;
    const home = () => H || (H = (() => { const b = post.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, u: b.width / 66 }; })());
    addEventListener('resize', () => { H = null; });
    function emit(x, y, u) {
      if (!emitAt) { emitAt = { x, y }; return; }
      const gap = 11 * u, now = performance.now();
      let dx = x - emitAt.x, dy = y - emitAt.y, L = Math.hypot(dx, dy);
      while (L >= gap) {
        emitAt.x += dx / L * gap; emitAt.y += dy / L * gap;
        const p = dots[di++ % dots.length]; p.x = emitAt.x; p.y = emitAt.y; p.t = now - (L - gap) * .6; p.s = u;
        dx = x - emitAt.x; dy = y - emitAt.y; L = Math.hypot(dx, dy);
      }
    }
    function drawDots(now) {
      let alive = false;
      for (const p of dots) {
        const a = (now - p.t) / LIFE;
        if (a >= 1 || a < 0) { if (p.on) { p.e.style.opacity = '0'; p.on = false; } continue; }
        alive = true; p.on = true;
        const k = 1 - a;
        p.e.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) scale(${((.2 + .9 * k) * p.s).toFixed(3)})`;
        p.e.style.opacity = Math.min(.95, k * 1.7).toFixed(3);
      }
      return alive;
    }
    function spring(dt) {
      let moving = false;
      for (const a of ['x', 'y', 'r']) {
        const v = 'v' + a, t = 't' + a;
        J[v] += (170 * (J[t] - J[a]) - 10 * J[v]) * dt; J[a] += J[v] * dt;
        if (Math.abs(J[v]) > .03 || Math.abs(J[t] - J[a]) > .03) moving = true;
      }
      return moving;
    }
    function apply() {
      const x = S.x + J.x, y = S.y + J.y, r = S.r + J.r;
      fly.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${r.toFixed(2)}deg)`;
      const k = Math.max(0, 1 - Math.max(0, -y) / 150);
      shade.style.transform = `translateX(${x.toFixed(1)}px) scale(${(.4 + .6 * k).toFixed(3)})`;
      shade.style.opacity = (y > 24 ? 0 : k).toFixed(3);
    }
    function frame(t) {
      raf = 0;
      const dt = Math.min(.04, (t - (lastT || t)) / 1000) || .016; lastT = t;
      const moving = spring(dt);
      if (flight) { const h = home(); emit(h.x + S.x + J.x, h.y + S.y + J.y, h.u); }
      apply();
      const alive = drawDots(performance.now());
      if (moving || alive || flight) raf = requestAnimationFrame(frame); else lastT = 0;
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
    const setPeek = v => post.style.setProperty('--peek', v.toFixed(1));

    // flight paths, in px from the corner: smooth lines through waypoints, walked at an even speed
    const M = () => Math.max(.6, Math.min(1, innerWidth / 1100));
    const PATHS = {
      arrive: () => { const h = innerHeight, m = M(); return { dur: 2.1, ease: 'power1.out', spin: [-1, .5, .9], bank: 16,
        pts: [[120, -h * .95], [-20 * m, -h * .58], [-150 * m, -h * .3 - 40 * m], [-168 * m, -60 * m], [-120 * m, -8 * m], [-64 * m, -40 * m], [-80 * m, -104 * m], [-136 * m, -104 * m], [-150 * m, -52 * m], [-104 * m, -4 * m], [-40 * m, 5 * m], [0, 0]] }; },
      lap: () => { const m = M(); return { dur: 1.7, ease: 'sine.inOut', spin: [-1, .04, .96], bank: 8,
        pts: [[0, 0], [-6, -34], [-40, -76], [-100, -92], [-152, -62], [-160, -12], [-118, 16], [-56, 12], [0, 0]].map(([x, y]) => [x * m, y * m]) }; },
      eight: () => { const m = M(); return { dur: 2.1, ease: 'sine.inOut', bank: 22,
        pts: [[0, 0], [-22, -46], [-62, -68], [-96, -40], [-128, -8], [-168, -26], [-164, -68], [-126, -72], [-96, -40], [-60, -6], [-22, 6], [0, 0]].map(([x, y]) => [x * m, y * m]) }; },
      hop: () => ({ dur: .95, ease: p => p < .5 ? (1 - Math.pow(1 - 2 * p, 2)) / 2 : .5 + Math.pow(2 * p - 1, 2) / 2, spin: [1, .1, .9],
        pts: [[0, 0], [-2, -40], [-4, -78], [-2, -40], [0, 0]] }),
      launch: () => ({ dur: .75, ease: 'power2.in', spin: [1, .25, 1], bank: 10, pts: [[0, 0], [-8, -34], [-46, -innerHeight * .42], [-24, -innerHeight * 1.2]] }),
      leave: () => ({ dur: .6, ease: 'power2.in', bank: 14, pts: [[0, 0], [12, -30], [34, 40], [44, 170]] }),
      back: () => ({ dur: 1.05, ease: 'power2.out', bank: 18, spin: [-1, .2, .85], pts: [[40, 170], [-60, -10], [-90, -110], [-30, -70], [0, 0]] })
    };
    function track(pts) {
      const n = pts.length, out = [];
      for (let i = 0; i < n - 1; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], e = pts[Math.min(n - 1, i + 2)];
        for (let k = 0; k < 16; k++) {
          const t = k / 16, t2 = t * t, t3 = t2 * t, f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t3);
          out.push([f(0), f(1)]);
        }
      }
      out.push(pts[n - 1]);
      const L = [0]; for (let i = 1; i < out.length; i++) L.push(L[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
      const total = L[L.length - 1] || 1;
      return p => {
        const s = Math.max(0, Math.min(1, p)) * total; let lo = 0, hi = L.length - 1;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (L[mid] <= s) lo = mid; else hi = mid; }
        const f = (s - L[lo]) / ((L[hi] - L[lo]) || 1), a = out[lo], b = out[hi];
        return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, dx: b[0] - a[0], dy: b[1] - a[1] };
      };
    }
    const smooth = t => t * t * (3 - 2 * t);
    function flyPath(name, done) {
      const P = PATHS[name](), at = track(P.pts), w = P.spin || [0, 0, 1], o = { p: 0 };
      if (flight) flight.kill();
      clearTimeout(idleT); emitAt = null; state = 'flying'; post.classList.add('is-flying'); post.classList.remove('is-gone'); setPeek(0);
      J.tx = J.ty = J.tr = 0;
      flight = gsap.to(o, { p: 1, duration: P.dur, ease: P.ease, onUpdate: () => {
        const q = at(o.p), l = Math.hypot(q.dx, q.dy) || 1;
        S.x = q.x; S.y = q.y;
        S.r = w[0] * 360 * smooth(Math.max(0, Math.min(1, (o.p - w[1]) / (w[2] - w[1])))) + (P.bank || 0) * (q.dx / l) * Math.sin(Math.PI * o.p);
        kick();
      }, onComplete: () => { flight = null; S.r = 0; emitAt = null; post.classList.remove('is-flying'); apply(); if (done) done(); } });
    }
    function land(big = 1) {
      state = 'home'; S.x = S.y = S.r = 0;
      gsap.timeline().to(squash, { scaleX: 1 + .17 * big, scaleY: 1 - .22 * big, duration: .09, ease: 'power2.out' })
        .to(squash, { scaleX: 1, scaleY: 1, duration: .9, ease: 'elastic.out(1.1, .3)' });
      J.vr += (Math.random() < .5 ? -1 : 1) * 110 * big; J.vy -= 30 * big; kick();
    }
    function idle() {
      clearTimeout(idleT);
      idleT = setTimeout(() => {
        if (state !== 'home' || hovering || d.hidden || menuOpen || d.activeElement === post) return idle();
        const opts = ['lap', 'eight', 'hop', 'lap'].filter(k => k !== lastPick), pick = opts[Math.random() * opts.length | 0]; lastPick = pick;
        flyPath(pick, () => { land(pick === 'hop' ? 1.2 : .8); idle(); });
      }, 5500 + Math.random() * 4500);
    }
    function hello() { if (said) return; said = true; post.classList.add('is-hello'); setTimeout(() => post.classList.remove('is-hello'), 2600); }
    function arrive(now) {
      if (state !== 'waiting' || away) return;
      post.classList.remove('is-waiting');
      if (now) { state = 'home'; apply(); idle(); return; }
      flyPath('arrive', () => { land(1.1); hello(); idle(); });
    }
    apply();

    if (live) {
      // arrival: when you start scrolling, or a few seconds after the hero has played in
      d.addEventListener('fc:hero-intro', () => setTimeout(() => arrive(), 5200), { once: true });
      post.addEventListener('focus', () => { if (state === 'waiting') arrive(true); else if (state === 'gone') flyPath('back', () => { land(.9); idle(); }); });
      // scroll makes it sway, like something floating
      let lastY = scrollY;
      addEventListener('scroll', () => {
        const y = scrollY, dy = Math.max(-40, Math.min(40, y - lastY)); lastY = y;
        if (state === 'waiting' && y > innerHeight * .3) arrive();
        if (state !== 'home') return;
        J.vy -= dy * 1.3; J.vr += dy * .9; kick();
      }, { passive: true });
      // it leans toward your cursor, and the flap peeks as you come close
      if (FINE) {
        addEventListener('pointermove', e => {
          if (state !== 'home' || hovering) return;
          const h = home(), dx = e.clientX - h.x, dy = e.clientY - h.y, dist = Math.hypot(dx, dy), R = 280;
          if (dist > R) { if (J.tx || J.ty || J.tr) { J.tx = J.ty = J.tr = 0; setPeek(0); kick(); } return; }
          const f = 1 - dist / R, pull = 10 * Math.sin(Math.PI * Math.min(1, dist / R));
          J.tx = dx / (dist || 1) * pull; J.ty = dy / (dist || 1) * pull; J.tr = Math.max(-11, Math.min(11, dx / R * 16)) * f;
          setPeek(70 * f * f); kick();
        }, { passive: true });
        d.documentElement.addEventListener('pointerleave', () => { J.tx = J.ty = J.tr = 0; setPeek(0); kick(); });
        post.addEventListener('pointerenter', () => { hovering = true; J.tx = J.ty = 0; J.tr = 0; setPeek(0); kick(); });
        post.addEventListener('pointerleave', () => { hovering = false; });
      }
    }

    // click: the address is copied, and the envelope is sent off to your mail app
    post.addEventListener('click', e => {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const copied = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(addr).then(() => true, () => false) : Promise.resolve(false);
      copied.then(ok => say(ok ? 'Opening your mail app. The address is copied too.' : 'Opening your mail app…'));
      if (!live || state !== 'home') return;     // no motion: the link just does its thing
      e.preventDefault();
      clearTimeout(idleT); state = 'sending';
      gsap.to(squash, { scaleX: 1.16, scaleY: .78, duration: .13, ease: 'power2.out', onComplete: () => {
        gsap.to(squash, { scaleX: .9, scaleY: 1.12, duration: .3, ease: 'power2.out' });
        flyPath('launch', () => {
          gsap.set(squash, { scaleX: 1, scaleY: 1 }); state = 'gone'; post.classList.add('is-gone');
          setTimeout(() => { if (state === 'gone' && !away) flyPath('arrive', () => { land(1); idle(); }); }, 1100);
        });
        setTimeout(() => { location.href = href; }, 140);
      } });
    });

    // it steps aside while the contact section (which has the address) is on screen
    if ('IntersectionObserver' in window) {
      const near = new Set();
      const seen = es => {
        es.forEach(e => e.isIntersecting ? near.add(e.target) : near.delete(e.target));
        const on = near.size > 0; if (on === away) return; away = on; post.classList.toggle('is-away', on);
        if (!live) return;
        if (on) { clearTimeout(idleT); if (state !== 'waiting') flyPath('leave', () => { state = 'gone'; post.classList.add('is-gone'); }); }
        else if (state === 'waiting') arrive();
        else flyPath('back', () => { land(.9); idle(); });
      };
      // the contact section counts once it's well on screen; the footer as soon as any of it shows,
      // or the envelope would land on the small print
      const contact = $('#contact'), foot = $('.foot');
      if (contact) new IntersectionObserver(seen, { rootMargin: '0px 0px -25% 0px' }).observe(contact);
      if (foot) new IntersectionObserver(seen).observe(foot);
    }

    // letterbox: the bottom bar would cover it, so when the bars come in it jumps up and lands on the bar,
    // and hops back down when they go. CSS moves its corner; the flight starts from where it was standing.
    let homeTop = post.getBoundingClientRect().top;
    addEventListener('resize', () => { homeTop = post.getBoundingClientRect().top; });
    new MutationObserver(() => {
      const top = post.getBoundingClientRect().top, o = homeTop - top; homeTop = top; H = null;
      if (!live || state !== 'home' || Math.abs(o) < 2) return;
      const up = o > 0, apex = Math.min(o, 0) - 60;
      PATHS.ledge = () => ({ dur: up ? 1 : .85, ease: 'power1.inOut', spin: up ? [1, .12, .88] : null, bank: 10,
        pts: [[0, o], [-8, o * .35 + apex * .65], [-14, apex], [-8, apex * .45], [0, 0]] });
      clearTimeout(idleT); S.y = o; apply();
      flyPath('ledge', () => { land(up ? 1.2 : .9); idle(); });
    }).observe(html, { attributes: true, attributeFilter: ['data-bars'] });
  })();

  const COARSE = matchMedia('(pointer: coarse)').matches;
  // a style is only written when its value changes, so a still part of the page costs nothing while you scroll
  const setVar = (el, k, v) => { const c = el._v || (el._v = {}); if (c[k] !== v) { c[k] = v; el.style.setProperty(k, v); } };
  function onScrollFrame() {
    const vh = innerHeight;
    if (RM) { navState(); return; }
    // read: every measurement first...
    const r = logline.getBoundingClientRect();
    const dists = focusItems.map(li => { const b = li.getBoundingClientRect(); return Math.abs(b.top + b.height / 2 - vh * .5) / (vh * .5); });
    const nr = navRead();
    // ...then write
    // logline
    const p = Math.min(1, Math.max(0, (vh * .85 - r.top) / (r.height + vh * .35)));
    const lit = p * words.length * 1.08;
    words.forEach((w, i) => setVar(w, '--o', Math.max(.14, Math.min(1, lit - i + 1)).toFixed(2)));
    if (p > .2) loglineSec.classList.add('is-a');
    if (p > .9) { hl.classList.add('is-drawn'); loglineSec.classList.add('is-drawn'); }
    // focus
    let best = 1e9, bi = 0;
    dists.forEach((dist, i) => { if (dist < best) { best = dist; bi = i; } });
    focusItems.forEach((li, i) => {
      const dist = dists[i];
      if (!COARSE) setVar(li, '--b', Math.min(dist * 9, 9).toFixed(1) + 'px');
      setVar(li, '--o', Math.max(.18, 1 - dist * .8).toFixed(2));
      li.classList.toggle('is-sharp', i === bi && best < .25);
    });
    if (best < .25 && showEg) showEg(bi);
    navState(nr);
  }

  /* ---------- nav: scrolled / dark / current / timecode ---------- */
  const nav = $('#nav'), tc = $('.nav__tc');
  const darkSecs = $$('.takes, .play, .dots, .foot');
  const navLinks = $$('.menu__list a[href^="#"]').map(a => [a, $(a.getAttribute('href'))]);
  const RUNTIME = 194; // 3:14
  const fmt = s => { const f = Math.floor((s % 1) * 24), t = Math.floor(s); return [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60, f].map(v => String(v).padStart(2, '0')).join(':'); };
  // reads (layout) and writes (styles) are kept apart so a scroll frame never forces a second layout
  function navRead() {
    const mid = 32, y = scrollY;
    const dark = darkSecs.some(s => { const b = s.getBoundingClientRect(); return b.top <= mid && b.bottom > mid; });
    let cur = null; navLinks.forEach(([a, s]) => { if (!s) return; const b = s.getBoundingClientRect(); if (b.top <= innerHeight * .4 && b.bottom > innerHeight * .4) cur = a; });
    return { y, dark, cur, max: d.documentElement.scrollHeight - innerHeight };
  }
  let lastGlass = '';
  function navState(r = navRead()) {
    const { y, cur, max } = r;
    nav.classList.toggle('is-scrolled', y > 40);
    // the bar turns to glass over the first ~60% of a screen of scrolling, and clears again back on the hero
    const g = Math.min(1, Math.max(0, (y - 20) / (innerHeight * .6))).toFixed(2);
    if (g !== lastGlass) { lastGlass = g; nav.style.setProperty('--glass', g); }
    nav.classList.toggle('is-dark', r.dark);
    navLinks.forEach(([a]) => a === cur ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
    const t = fmt(RUNTIME * (max > 0 ? y / max : 0)); if (tc.textContent !== t) tc.textContent = t;
  }
  let ticking = false;
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; onScrollFrame(); }); } };
  addEventListener('scroll', onScroll, { passive: true });

  /* ---------- TAKES: deal the prints ---------- */
  function takesMotion() {
    const pin = $('#takesPin'), cards = $$('.take'), notes = $$('.note--take'), title = $('.takes__title');
    const reveal = () => { notes.forEach(n => n.classList.add('is-drawn')); };
    if (RM || !hasGSAP) { reveal(); return; }
    // wide screens: the prints are dealt across the title. Up to 1100px: dealt into one deck in the middle, each
    // new print landing on the last. Too short for a whole print (landscape phones): the plain list, cards fade up.
    // switching layout (a resize across 1100px) must start the prints from their CSS again: GSAP remembers the last
    // layout's transform, and the deck's own centring shift (translate -50%) would be lost, pushing it off to the side
    const fresh = () => gsap.set(cards, { clearProps: 'all' });
    const deal = deck => {
      fresh();
      pin.classList.add('has-deal'); pin.classList.toggle('is-deck', deck);
      // the stage holds still with CSS sticky inside a tall track: the browser keeps it steady, even on a phone
      const track = d.createElement('div'); track.className = 'takes__track'; track.classList.toggle('is-deck', deck);
      pin.before(track); track.append(pin);
      const visible = cards.filter(c => getComputedStyle(c).display !== 'none');
      // the deck shrinks as one so the tallest print fits between the nav and the hint, with the title showing round it
      const fit = () => {
        visible.forEach(c => { c.style.scale = ''; c.style.top = ''; });
        if (!deck) { spread(); return; }
        const nav = parseFloat(getComputedStyle(html).getPropertyValue('--navh')) || 60;
        // on a phone the title sits up top and the deck may only cover its lower part, so the headline still reads
        const room = matchMedia('(max-width: 760px)').matches
          ? innerHeight - 78 - Math.max(nav + 12, title.offsetTop + title.offsetHeight * .6)
          : innerHeight - nav - 110;
        const s = Math.min(1, room / Math.max(...visible.map(c => c.offsetHeight)));
        visible.forEach(c => { c.style.scale = s.toFixed(3); });
      };
      // wide screens: the three prints keep their stagger, but the group (notes included) is centred in the room
      // between the nav and the hint, and shrinks as one when the window is too short for it
      const spread = () => {
        const nav = parseFloat(getComputedStyle(html).getPropertyValue('--navh')) || 60;
        const top = nav + 14, room = innerHeight - 54 - top, tilt = 12;   // tilt: what a few degrees of rotation adds
        const box = visible.map(c => {
          const h = c.offsetHeight, n = c.querySelector('.note--take'), cy = c.offsetTop + h / 2;
          return { c, h, cy, e0: Math.min(-h / 2, n.offsetTop - h / 2) - tilt, e1: Math.max(h / 2, n.offsetTop + n.offsetHeight - h / 2) + tilt };
        });
        // a short window first flattens the stagger (down to a third of it), and only then shrinks the prints
        const m = box.reduce((a, b) => a + b.cy, 0) / box.length;
        const span = k => { box.forEach(b => { b.y = m + (b.cy - m) * k; }); return [Math.min(...box.map(b => b.y + b.e0)), Math.max(...box.map(b => b.y + b.e1))]; };
        let lo = .33, hi = 1;
        if (span(1)[1] - span(1)[0] <= room) lo = 1;
        else for (let i = 0; i < 10; i++) { const k = (lo + hi) / 2, [a, z] = span(k); if (z - a <= room) lo = k; else hi = k; }
        const [u0, u1] = span(lo);
        const s = Math.min(1, room / (u1 - u0)), base = top + (room - s * (u1 - u0)) / 2 - s * u0;
        box.forEach(b => { b.c.style.top = (base + s * b.y - b.h / 2).toFixed(1) + 'px'; if (s < 1) b.c.style.scale = s.toFixed(3); });
      };
      fit(); ScrollTrigger.addEventListener('refreshInit', fit);
      track.style.setProperty('--steps', visible.length);
      const tl = gsap.timeline({ scrollTrigger: { trigger: track, start: 'top top', end: 'bottom bottom', scrub: .6, invalidateOnRefresh: true,
        onUpdate: st => visible.forEach((c, i) => c.querySelector('.note--take').classList.toggle('is-drawn', st.progress > (i + .8) / (visible.length + .3))) } });
      tl.to(title, { scale: .9, opacity: .32, duration: visible.length, ease: 'none' }, 0);
      // phone: the title starts in the middle of the screen, then makes room at the top as the first print comes in
      if (deck && matchMedia('(max-width: 760px)').matches)
        tl.fromTo(title, { y: () => pin.clientHeight / 2 - (title.offsetTop + title.offsetHeight / 2) }, { y: 0, duration: .8, ease: 'power2.inOut', immediateRender: true }, 0);
      visible.forEach((c, i) => tl.from(c, deck
        ? { y: () => innerHeight, rotate: i % 2 ? 9 : -8, duration: 1, ease: 'power3.out' }
        : { yPercent: 150, rotate: (i % 2 ? 14 : -12), x: (i - 1) * 60, duration: 1, ease: 'power3.out' }, i));
      tl.to({}, { duration: .3 });
      return () => { ScrollTrigger.removeEventListener('refreshInit', fit); pin.classList.remove('has-deal', 'is-deck'); track.before(pin); track.remove(); fresh(); };
    };
    const mm = gsap.matchMedia();
    mm.add('(min-width: 1101px)', () => deal(false));
    mm.add('(max-width: 1100px) and (min-height: 560px)', () => deal(true));
    mm.add('(max-width: 1100px) and (max-height: 559.98px)', () => {
      fresh();
      cards.forEach(c => gsap.from(c, { y: 80, opacity: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: c, start: 'top 85%', onEnter: () => c.querySelector('.note--take').classList.add('is-drawn') } }));
    });
  }

  /* SyncSpace status flips between offline and synced */
  const doc = $('.doc'), state = $('.doc__state');
  if (doc && !RM) setInterval(() => { if (d.hidden) return; const s = doc.classList.toggle('is-synced'); state.textContent = s ? 'Synced · nothing lost' : 'Offline · 3 edits queued'; }, 3200);

  /* ---------- in-view draws ---------- */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-drawn'); io.unobserve(e.target); } }), { threshold: .45 });
  $$('.reel--1, .tot').forEach(el => io.observe(el));
  if (hasGSAP && !RM) {
    $$('.edits__title, .off__title, .play__title, .focus__title, .bsides__title').forEach(h => gsap.from(h, { y: 60, opacity: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: h, start: 'top 88%' } }));
    gsap.from('.contact__title span', { yPercent: 60, opacity: 0, duration: 1.1, stagger: .08, ease: 'expo.out', scrollTrigger: { trigger: '.contact', start: 'top 70%' } });
    $$('.reel').forEach(r => gsap.from(r, { y: 90, opacity: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: r, start: 'top 92%' } }));
    gsap.from('.mon', { clipPath: 'inset(50% 0 50% 0)', duration: 1.1, ease: 'expo.inOut', scrollTrigger: { trigger: '.play', start: 'top 65%', refreshPriority: -1 } });
    // the frame is a crane shot: it opens on the peaks and comes down to me as the monitor rises into view.
    // The title holds still like an opening title, so I walk up in front of it. CSS alone shows the last frame.
    const mon = $('.mon'), layers = $$('.mon__layer'), monName = $('.mon__name');
    if (mon && layers.length) {
      gsap.fromTo(layers, { y: () => layers[0].offsetHeight - mon.clientHeight * 1.04 }, { y: 0, ease: 'none', immediateRender: true,
        scrollTrigger: { trigger: mon, start: 'top 92%', end: 'center 54%', scrub: .9, invalidateOnRefresh: true, refreshPriority: -1 } }); // measured after the takes pin above adds its height
      // on hover the title drifts against the photo, so it reads as hanging in the air between the valley and me
      if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
        const q = (el, p) => gsap.quickTo(el, p, { duration: .9, ease: 'power3.out' });
        const lx = layers.map(l => q(l, 'x')), ly = layers.map(l => q(l, 'yPercent')), nx = q(monName, 'x'), ny = q(monName, 'y');
        const aim = (x, y) => { const w = mon.clientWidth; lx.forEach(f => f(-x * w * .012)); ly.forEach(f => f(-y * .5)); nx(x * w * .018); ny(y * w * .012); };
        mon.addEventListener('pointermove', e => { const r = mon.getBoundingClientRect(); aim((e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5); });
        mon.addEventListener('pointerleave', () => aim(0, 0));
      }
    }
  }

  /* ---------- PLAYGROUND ---------- */
  const chips = $$('.chip'), stretch = $('#stretch'), stretchOut = $('#stretchOut'), grainBtn = $('#grainBtn'), barsBtn = $('#barsBtn'), monGrade = $('#monGrade');
  function setGrade(g, persist = true) {
    if (g === 'day') delete html.dataset.grade; else html.dataset.grade = g;
    chips.forEach(c => c.setAttribute('aria-checked', c.dataset.grade === g));
    monGrade.textContent = 'GRADE · ' + $(`.chip[data-grade="${g}"]`).textContent.toUpperCase();
    if (persist) { store.grade = g === 'day' ? undefined : g; save(); }
    syncTheme();
  }
  function setStretch(v, persist = true) {
    html.style.setProperty('--stretch', v); stretch.value = v; stretchOut.value = v;
    stretch.style.setProperty('--p', ((v - 62) / (125 - 62) * 100) + '%');
    if (persist) { store.wdth = +v === 100 ? undefined : +v; save(); }
    layoutHero();
  }
  function setToggle(btn, key, attr, on, persist = true) {
    btn.setAttribute('aria-pressed', on); if (on) html.dataset[attr] = 'on'; else delete html.dataset[attr];
    if (persist) { store[key] = on || undefined; save(); }
  }
  chips.forEach((c, i) => {
    c.addEventListener('click', () => setGrade(c.dataset.grade));
    c.addEventListener('keydown', e => {
      const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!k) return;
      e.preventDefault(); const nx = chips[(i + k + chips.length) % chips.length]; nx.focus(); nx.click();
    });
  });
  stretch.addEventListener('input', () => setStretch(stretch.value));
  grainBtn.addEventListener('click', () => setToggle(grainBtn, 'grain', 'grain', grainBtn.getAttribute('aria-pressed') !== 'true'));
  barsBtn.addEventListener('click', () => setToggle(barsBtn, 'bars', 'bars', barsBtn.getAttribute('aria-pressed') !== 'true'));
  $('#resetBtn').addEventListener('click', () => { setGrade('day'); setStretch(100); setToggle(grainBtn, 'grain', 'grain', false); setToggle(barsBtn, 'bars', 'bars', false); say('Back to the original cut.'); });
  setGrade(html.dataset.grade || 'day', false); setStretch(store.wdth || 100, false);
  grainBtn.setAttribute('aria-pressed', !!store.grain); barsBtn.setAttribute('aria-pressed', !!store.bars);
  chips.forEach(c => c.tabIndex = c.getAttribute('aria-checked') === 'true' ? 0 : -1);
  new MutationObserver(() => chips.forEach(c => c.tabIndex = c.getAttribute('aria-checked') === 'true' ? 0 : -1)).observe($('.chips'), { attributes: true, subtree: true, attributeFilter: ['aria-checked'] });
  const monTc = $('#monTc'); const t0 = performance.now();
  if (!RM) setInterval(() => { if (!d.hidden) monTc.textContent = fmt((performance.now() - t0) / 1000); }, 1000 / 24);

  /* ---------- OFF-SCREEN: this or that ---------- */
  const ringSvg = '<svg class="mine-ring" viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M104 6 C 44 2 6 18 8 42 C 10 70 70 78 118 74 C 170 70 196 56 192 36 C 188 12 140 2 84 10"/></svg>';
  const tot = $$('#tot li'), score = $('#offScore');
  tot.forEach(li => {
    const bs = $$('button', li), mine = +li.dataset.mine;
    bs[mine].insertAdjacentHTML('beforeend', ringSvg);
    bs[mine].setAttribute('aria-describedby', 'mine-note');
    bs.forEach(b => b.setAttribute('aria-pressed', 'false'));
    const v = d.createElement('p'); v.className = 'tot__verdict'; v.hidden = true; li.append(v);
    bs.forEach((b, i) => b.addEventListener('click', () => {
      bs.forEach((x, j) => x.setAttribute('aria-pressed', i === j)); li.classList.add('is-answered');
      li.dataset.pick = i; v.hidden = false; v.textContent = i === mine ? 'same. we’d get along.' : 'hm. noted.';
      const answered = tot.filter(l => l.dataset.pick !== undefined), same = answered.filter(l => +l.dataset.pick === +l.dataset.mine).length;
      score.textContent = answered.length === tot.length ? `You match me on ${same} of ${tot.length}. ${same >= 6 ? 'Basically twins.' : same >= 3 ? 'We’d work fine.' : 'Opposites build good things.'}` : `${answered.length} / ${tot.length} picked · ${same} match`;
    }));
  });
  const mn = d.createElement('span'); mn.id = 'mine-note'; mn.className = 'sr'; mn.textContent = 'Swastik’s pick'; d.body.append(mn);

  /* ---------- ON REPEAT: a now-playing sheet that really plays ----------
     Two clips cut from Swastik's own recordings (RATHER LIE 1:24 to 2:20, I Was Never There from the top), with the official
     artwork. If a clip ever fails to load, Apple's 30-second preview of the same song stands in (alt).
     RATHER LIE is cued up; nothing makes a sound until play is pressed. When a clip ends the next one starts. */
  const np = $('#np');
  if (np) {
    const TRACKS = [
      { t: 'RATHER LIE', a: 'Playboi Carti & The Weeknd', al: 'MUSIC', e: true, art: 'img/cover-rather-lie.jpg',
        src: 'audio/rather-lie.m4a', len: 55.4,
        alt: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/88/8c/52/888c5239-9425-f6df-9d34-42a60c36cd66/mzaf_5528337291635861133.plus.aac.p.m4a',
        url: 'https://music.apple.com/in/album/rather-lie/1802175271?i=1802175533' },
      { t: 'I Was Never There', a: 'The Weeknd', al: 'My Dear Melancholy,', e: false, art: 'img/cover-i-was-never-there.jpg',
        src: 'audio/i-was-never-there.m4a', len: 42.2,
        alt: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/f5/af/de/f5afde85-49ec-d07a-94b8-561d6fd0695f/mzaf_1634234024178578725.plus.aac.p.m4a',
        url: 'https://music.apple.com/in/album/i-was-never-there/1363309866?i=1363310498' },
    ];
    const audio = new Audio(); audio.preload = 'metadata'; audio.volume = .85;
    const range = $('#npRange'), elT = $('#npEl'), remT = $('#npRem'), note = $('#npNote'), playBtn = $('[data-np="play"]', np), fav = $('.np__fav', np);
    const imgs = $$('.np__img', np), tT = $('#npT'), tA = $('#npA'), tE = $('.np__e', np), link = $('#npLink'), nextBtn = $('#npNext');
    let i = 0, len = 30, want = false, seen = false, raf = 0, nt = 0, last = -1;
    // the clips are small (about 1.4 MB): held in memory once the sheet is near, they seek instantly on any server
    const fetchClip = tr => tr.got || (tr.got = fetch(tr.src).then(r => r.ok ? r.blob() : Promise.reject()).then(b => { tr.blob = URL.createObjectURL(b); }).catch(() => {}));
    const mmss = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    const draw = () => {
      const t = Math.min(audio.currentTime || 0, len);
      np.style.setProperty('--p', t / len);
      if (!np.classList.contains('is-drag')) range.value = t;
      const s = Math.floor(t); if (s === last) return; last = s;
      elT.textContent = mmss(t); remT.textContent = '-' + mmss(len - t); range.setAttribute('aria-valuetext', mmss(t) + ' of ' + mmss(len));
    };
    const loop = () => { draw(); raf = audio.paused ? 0 : requestAnimationFrame(loop); };
    const run = () => np.classList.toggle('is-run', !audio.paused && seen && !d.hidden);
    const jot = msg => { note.textContent = ''; note.classList.remove('is-on'); clearTimeout(nt); requestAnimationFrame(() => { note.textContent = msg; note.classList.add('is-on'); }); nt = setTimeout(() => note.classList.remove('is-on'), 2800); };
    const play = () => (want = true, audio.play()).catch(err => { if (err && !['AbortError', 'NotAllowedError'].includes(err.name)) jot('preview won’t load. try Apple Music ↗'); });
    const cue = (k, go) => {
      i = (k + TRACKS.length) % TRACKS.length;
      const tr = TRACKS[i], nx = TRACKS[(i + 1) % TRACKS.length];
      audio.src = tr.blob || tr.src; len = tr.len; last = -1;
      np.dataset.track = i;
      imgs.forEach((im, n) => im.classList.toggle('is-on', n === i));
      tT.textContent = tr.t; tA.textContent = tr.a; tE.hidden = !tr.e; link.href = tr.url;
      $('#npNT').textContent = nx.t; $('#npNA').textContent = nx.a; $('#npNI').src = nx.art;
      nextBtn.setAttribute('aria-label', 'Up next: ' + nx.t + ' by ' + nx.a + '. Play it now');
      range.max = len; draw();
      if ('mediaSession' in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: tr.t, artist: tr.a, album: tr.al, artwork: [{ src: new URL(tr.art, location.href).href, sizes: '600x600', type: 'image/jpeg' }] });
      if (go) play();
    };
    audio.addEventListener('loadedmetadata', () => { if (isFinite(audio.duration) && audio.duration > 0) { len = audio.duration; range.max = len; last = -1; draw(); } });
    audio.addEventListener('play', () => { np.classList.add('is-playing'); playBtn.setAttribute('aria-label', 'Pause'); run(); if (!raf) loop(); });
    audio.addEventListener('pause', () => { if (!audio.ended) want = false; np.classList.remove('is-playing'); playBtn.setAttribute('aria-label', 'Play'); run(); draw(); });
    audio.addEventListener('ended', () => cue(i + 1, true));
    audio.addEventListener('error', () => {
      const tr = TRACKS[i];
      if (tr.alt && !audio.src.startsWith(tr.alt)) { const go = want; audio.src = tr.alt; len = 30; range.max = len; last = -1; draw(); if (go) play(); return; }
      if (audio.src) jot('won’t load. try Apple Music ↗');
    });
    playBtn.addEventListener('click', () => { if (audio.paused) play(); else audio.pause(); });
    $('[data-np="prev"]', np).addEventListener('click', () => { if (audio.currentTime > 3) { audio.currentTime = 0; draw(); } else cue(i - 1, !audio.paused); });
    $('[data-np="next"]', np).addEventListener('click', () => cue(i + 1, !audio.paused));
    nextBtn.addEventListener('click', () => cue(i + 1, true));
    fav.addEventListener('click', () => { const on = fav.getAttribute('aria-pressed') !== 'true'; fav.setAttribute('aria-pressed', on); if (!on) jot('fine. still on repeat.'); });
    range.addEventListener('input', () => { if (audio.readyState > 0) audio.currentTime = +range.value; else range.value = 0; last = -1; draw(); });
    range.addEventListener('pointerdown', () => np.classList.add('is-drag'));
    const lift = () => np.classList.remove('is-drag');
    addEventListener('pointerup', lift); addEventListener('pointercancel', lift); range.addEventListener('blur', lift);
    if ('mediaSession' in navigator) {
      const ms = navigator.mediaSession, on = (a, f) => { try { ms.setActionHandler(a, f); } catch (e) {} };
      on('play', play); on('pause', () => audio.pause()); on('nexttrack', () => cue(i + 1, true)); on('previoustrack', () => cue(i - 1, true));
    }
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }, { threshold: .2 }).observe(np);
    const near = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; near.disconnect();
      TRACKS.forEach((tr, n) => fetchClip(tr).then(() => { if (n === i && audio.paused && !audio.currentTime && tr.blob) audio.src = tr.blob; })); }, { rootMargin: '800px 0px' });
    near.observe(np);
    d.addEventListener('visibilitychange', run);
    cue(0, false);
  }

  /* ---------- also on repeat: the card's answers write themselves in, once ---------- */
  const aor = $('.aor');
  if (aor && !RM && 'IntersectionObserver' in window) {
    aor.classList.add('is-wait');
    const io2 = new IntersectionObserver(([e]) => { if (e.isIntersecting) { aor.classList.add('is-in'); io2.disconnect(); } }, { threshold: .6 });
    io2.observe(aor);
  }

  /* ---------- made with: a tap plays the hover reaction on touch screens ---------- */
  $$('.emo, .edits__note').forEach(e => e.addEventListener('pointerdown', ev => {
    if (ev.pointerType === 'mouse') return;
    e.classList.remove('is-poke'); void e.offsetWidth; e.classList.add('is-poke');
    clearTimeout(e._poke); e._poke = setTimeout(() => e.classList.remove('is-poke'), 2200);
  }));

  /* ---------- copy email ---------- */
  const mailBtn = $('#mailBtn');
  mailBtn.addEventListener('click', async () => {
    const m = mailBtn.dataset.mail;
    try { await navigator.clipboard.writeText(m); mailBtn.textContent = 'Copied'; say('Email copied. Talk soon.'); }
    catch (e) { const r = d.createRange(); r.selectNodeContents($('.mail__addr')); getSelection().removeAllRanges(); getSelection().addRange(r); say('Selected. Press Ctrl+C to copy.'); }
    setTimeout(() => mailBtn.textContent = 'Copy email', 2000);
  });

  /* ---------- console ---------- */
  const term = $('#term'), out = $('#termOut'), form = $('#termForm'), inp = $('#termIn');
  const print = (t, cls) => { const p = d.createElement('div'); if (cls) p.className = cls; p.textContent = t; out.append(p); out.scrollTop = out.scrollHeight; };
  const cmds = {
    help: () => 'whoami · ls · cat takes · cv · grade <day|melancholy|tomorrow|noir> · theme · stretch <62-125> · hire · soos · clear · exit',
    whoami: () => 'Swastik. Software developer & digital creator. Delhi. Night owl. Tabs.',
    ls: () => 'dispatchly/  lpu-reserve/  syncspace/  tenora/  cinderpass/  saath/  edits/',
    'cat takes': () => 'Take 01 Dispatchly · Take 02 LPU Reserve · Take 03 SyncSpace',
    theme: () => { themeBtn.click(); return 'Switched.'; },
    cv: () => { setTimeout(() => location.assign('cv/'), 450); return 'Pulling the paperwork…'; },
    hire: () => { setTimeout(() => { term.close(); goTo('#contact'); }, 500); return 'Rolling to the contact sheet…'; },
    soos: () => 'Only friends call me that. Fine. Hi.',
    clear: () => { out.textContent = ''; return null; },
    exit: () => { term.close(); return null; },
    'sudo rm -rf /': () => 'Nice try. This cut is locked. 😋'
  };
  // phones have no backtick key: there the hint is a button, and the console offers commands to tap
  const TOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches;
  function openTerm() {
    if (term.open) return;
    if (menuOpen) closeMenu(false);
    term.showModal();
    if (!out.childElementCount) print(TOUCH ? 'Final Cut console. Tap a command below, or type one.' : 'Final Cut console. Type "help".', 'ok');
    if (!TOUCH) inp.focus();
  }
  // the console sits in the middle of the screen; when a phone's keyboard comes up, it rises to stay in the middle of what's left
  function fitTerm() {
    term.style.translate = '';
    const vv = window.visualViewport, kb = vv ? innerHeight - vv.height : 0;
    if (!term.open || kb < 80) return;
    term.style.translate = '0 ' + -Math.min(kb / 2, term.getBoundingClientRect().top - 12) + 'px';
  }
  if (TOUCH && window.visualViewport) visualViewport.addEventListener('resize', fitTerm);
  term.addEventListener('close', fitTerm);
  function run(raw) {
    print('$ ' + raw); const [c, a] = [raw.split(' ')[0], raw.split(' ').slice(1).join(' ')];
    let r;
    if (cmds[raw]) r = cmds[raw]();
    else if (c === 'grade' && ['day', 'melancholy', 'tomorrow', 'noir'].includes(a)) { setGrade(a); r = 'Graded: ' + a; }
    else if (c === 'stretch' && +a >= 62 && +a <= 125) { setStretch(+a); r = 'Stretched to ' + a; }
    else r = `command not found: ${c}. Try "help".`;
    if (r) print(r, 'ok');
  }
  form.addEventListener('submit', e => { e.preventDefault(); const raw = inp.value.trim(); inp.value = ''; if (raw) run(raw); });
  $$('.term__chips [data-cmd]').forEach(b => b.addEventListener('click', () => run(b.dataset.cmd)));
  $('.term__x').addEventListener('click', () => term.close());
  $$('[data-console]').forEach(b => b.addEventListener('click', openTerm));
  // the end credits (credits.js) take over the screen: the page holds still behind them
  d.addEventListener('roll:open', () => { if (lenis) lenis.stop(); });
  d.addEventListener('roll:close', () => { if (lenis) lenis.start(); });
  d.addEventListener('roll:goto', e => goTo(e.detail));
  d.addEventListener('keydown', e => {
    if (e.key !== '`' || e.target.matches('input, textarea')) return;
    e.preventDefault();
    if (term.open) term.close(); else openTerm();
  });
  term.addEventListener('click', e => { if (e.target === term) term.close(); });

  /* ---------- MENU: clapperboard button + iris wipe ---------- */
  const menu = $('#menu'), menuBtn = $('#menuBtn'), menuCap = $('#menuCap'), menuTc = $('#menuTc'), logo = $('.nav__logo');
  let menuOpen = false;
  menu.hidden = false; menu.inert = true;
  function openMenu() {
    const b = menuBtn.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    menu.style.setProperty('--mx', cx + 'px'); menu.style.setProperty('--my', cy + 'px');
    menu.style.setProperty('--mr', Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 'px');
    menuBtn.classList.add('is-clap'); tick(700, .09, .12); setTimeout(() => menuBtn.classList.remove('is-clap'), 110);
    menuOpen = true; menu.inert = false; menu.classList.add('is-open'); nav.classList.add('is-menu');
    menuBtn.setAttribute('aria-expanded', 'true'); menuBtn.setAttribute('aria-label', 'Close menu');
    d.body.classList.add('is-locked'); if (lenis) lenis.stop();
    menuTc.textContent = tc.textContent;
    const cur = $('.menu__list a[aria-current="true"]') || $('.menu__list a'); menuCap.textContent = cur.dataset.cap;
    setTimeout(() => cur.focus({ preventScroll: true }), RM ? 0 : 380);
  }
  function closeMenu(restore = true) {
    if (!menuOpen) return; menuOpen = false;
    menu.classList.remove('is-open'); menu.inert = true; nav.classList.remove('is-menu');
    menuBtn.setAttribute('aria-expanded', 'false'); menuBtn.setAttribute('aria-label', 'Open menu');
    d.body.classList.remove('is-locked'); if (lenis) lenis.start();
    if (restore) menuBtn.focus({ preventScroll: true });
  }
  menuBtn.addEventListener('click', () => (menuOpen ? closeMenu() : openMenu()));
  // coming back from the CV (back/forward cache): the page returns exactly as it was left, so shut the menu if it was open
  addEventListener('pageshow', e => { if (e.persisted && menuOpen) closeMenu(false); });
  $$('.menu__list a').forEach(a => ['pointerenter', 'focus'].forEach(ev => a.addEventListener(ev, () => { menuCap.textContent = a.dataset.cap; })));
  $$('.menu__social a').forEach(a => a.addEventListener('click', () => closeMenu(false)));
  d.addEventListener('keydown', e => {
    if (!menuOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); closeMenu(); return; }
    if (e.key !== 'Tab') return;
    const f = [logo, menuBtn, ...$$('a, button', menu)];
    const i = f.indexOf(d.activeElement), n = (i + (e.shiftKey ? -1 : 1) + f.length) % f.length;
    e.preventDefault(); f[i < 0 ? 0 : n].focus();
  });

  /* ---------- COLD OPEN, every load: hard cuts. ALWAYS, the first half of the mood pictures, ROLLING, the rest,
     and the last picture tears open along the middle onto the site ---------- */
  // add a picture here (a 1280 and a 2560 wide copy in img/mood/) and the cut makes room for it
  // the last one is the picture that tears open onto the site: keep it last
  const MOOD = ['knight-dark', 'starry', 'knight-bloom', 'hands', 'drive', 'stage'];
  function coldOpen(done) {
    const curtainOff = () => html.classList.remove('intro-pending');
    if (!html.classList.contains('intro-pending') || RM || !hasGSAP) { curtainOff(); return done(false); }
    const img = (n, cls) => `<img class="${cls}" src="img/mood/${n}.webp" srcset="img/mood/${n}.webp 1280w, img/mood/${n}@2x.webp 2560w" sizes="100vw" alt="" decoding="async">`;
    const last = MOOD[MOOD.length - 1];
    const el = d.createElement('div'); el.className = 'intro'; el.setAttribute('aria-hidden', 'true');
    // the two halves of the curtain each carry the last picture, so it splits instead of cutting to black
    el.innerHTML = '<div class="intro__panel intro__panel--t">' + img(last, 'intro__half') + '</div><div class="intro__panel intro__panel--b">' + img(last, 'intro__half') + '</div>'
      + '<div class="intro__stage"><p class="intro__word">Always</p><p class="intro__word intro__word--paper">Rolling</p>'
      + MOOD.map(n => img(n, 'intro__shot')).join('') + '</div>'
      + '<div class="intro__ui mono"><button type="button" data-a="sound" tabindex="-1">Sound on</button><button type="button" data-a="skip" tabindex="-1">Skip intro</button></div>';
    d.body.append(el); curtainOff(); d.body.classList.add('is-locked'); if (lenis) lenis.stop();
    const q = s => el.querySelector(s), qa = s => [...el.querySelectorAll(s)];
    const w = qa('.intro__word'), shots = qa('.intro__shot'), half = Math.ceil(shots.length / 2);
    const cut = () => tick(1500, .035, .07);
    let opened = false;
    const open = () => { if (opened) return; opened = true; cut(); done(true); };
    // one beat per cut, never shorter than this: under three cuts a second, so it never strobes. The last picture holds a little longer
    const BEAT = .36, START = .15, reel = [w[0], ...shots.slice(0, half), w[1], ...shots.slice(half)];
    const OPEN = START + reel.length * BEAT + .1;
    const tl = gsap.timeline({ onComplete: () => { el.remove(); d.body.classList.remove('is-locked'); if (lenis) lenis.start(); } });
    reel.forEach((f, i) => {
      const at = START + i * BEAT, isLast = i === reel.length - 1;
      tl.set(f, { visibility: 'visible' }, at).add(cut, at);
      if (!isLast) tl.set(f, { visibility: 'hidden' }, at + BEAT);
      if (f.tagName === 'IMG') tl.fromTo(f, { scale: 1.07 }, { scale: 1, duration: BEAT + .2, ease: 'expo.out' }, at);
    });
    tl.set(q('.intro__stage'), { autoAlpha: 0 }, OPEN - .02).set(q('.intro__ui'), { autoAlpha: 0 }, OPEN - .02)
      .add(open, OPEN)
      .to(q('.intro__panel--t'), { yPercent: -100, duration: 1.1, ease: 'expo.inOut' }, OPEN)
      .to(q('.intro__panel--b'), { yPercent: 100, duration: 1.1, ease: 'expo.inOut' }, OPEN);
    const skip = () => { if (tl.time() < OPEN - .05) tl.seek(OPEN - .05, false); };
    el.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b && b.dataset.a === 'sound') { if (!soundOn) soundBtn.click(); b.textContent = 'Sound is on'; return; }
      skip();
    });
    const key = e => { if (!el.isConnected) return d.removeEventListener('keydown', key); if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); skip(); } };
    d.addEventListener('keydown', key);
    addEventListener('wheel', skip, { once: true, passive: true });
    addEventListener('touchstart', skip, { once: true, passive: true });
  }

  /* ---------- boot ---------- */
  let booted = false;
  // the width the page was last laid out at (read after layout: a phone can report a wider one while the page loads)
  let lastW = 0;
  function relayout() { lastW = innerWidth; layoutHero(); if (hasGSAP) ScrollTrigger.refresh(); onScrollFrame(); }
  function boot() { if (booted) return; booted = true; lastW = innerWidth; layoutHero(); coldOpen(() => heroMotion()); takesMotion(); onScrollFrame(); if (hasGSAP) ScrollTrigger.refresh(); }
  (d.fonts ? d.fonts.ready : Promise.resolve()).then(boot);
  setTimeout(boot, 2500);
  let rt;
  addEventListener('resize', () => {
    if (COARSE && innerWidth === lastW) return;
    clearTimeout(rt); rt = setTimeout(relayout, 150);
  });
  addEventListener('load', () => { if (booted) relayout(); });
})();
