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

  // the sky: a few twinkling characters, like the one behind the footer, built the first time it opens
  function buildSky() {
    if (sky.childElementCount) return;
    const G = ['·', '·', '.', '·', '+', '*', '✦'], C = ['#EDE9E0', '#EDE9E0', '#F4F1EA', '#C9D6FF', '#9DB4FF', '#FFD9BC'];
    const pick = a => a[Math.random() * a.length | 0], n = Math.min(160, Math.round(innerWidth * innerHeight / 8000));
    const f = document.createDocumentFragment();
    for (let i = 0; i < n; i++) {
      const st = document.createElement('i'); st.textContent = pick(G);
      st.style.cssText = `left:${(Math.random() * 100).toFixed(2)}%;top:${(Math.random() * 100).toFixed(2)}%;--s:${pick([9, 10, 12, 15])}px;--c:${pick(C)};--d:${(2 + Math.random() * 4).toFixed(2)}s;--dl:-${(Math.random() * 6).toFixed(2)}s`;
      f.append(st);
    }
    sky.append(f);
  }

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

  function open(fromLink) {
    if (dlg.open) return;
    opener = document.activeElement;
    const b = btn.getBoundingClientRect(), onScreen = !fromLink && b.bottom > 0 && b.top < innerHeight;
    const s = (onScreen && btn.querySelector('.slate__obj') || btn).getBoundingClientRect();
    const cx = onScreen ? s.left + s.width / 2 : innerWidth / 2, cy = onScreen ? s.top + s.height / 2 : innerHeight / 2;
    dlg.style.setProperty('--mx', cx + 'px'); dlg.style.setProperty('--my', cy + 'px');
    dlg.style.setProperty('--mr', Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy)) + 'px');
    buildSky();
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
      dlg.classList.remove('is-closing'); dlg.close(); html.classList.remove('is-rolling');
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
