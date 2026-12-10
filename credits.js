/* End credits, typed like a terminal: plain monospace text that types itself in once, one line after another,
   the first time it's seen, with a block cursor at the head. The real words stay in the page for screen readers
   (and show as they are without JS). Under reduced motion the text is simply there. */
(function () {
  const dl = document.querySelector('.foot__credits');
  if (!dl) return;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const lines = [...dl.querySelectorAll('dd')].map(dd => {
    const text = dd.textContent.trim();
    const sr = document.createElement('span'); sr.className = 'credit-sr'; sr.textContent = text;
    const vis = document.createElement('span'); vis.className = 'credit-tt'; vis.setAttribute('aria-hidden', 'true');
    vis.style.width = text.length + 'ch';                               // monospace: the line never changes width while it types
    dd.textContent = ''; dd.append(sr, vis);
    return { dd, text, vis, t0: 0, busy: false };
  });
  dl.classList.add('is-typed');
  if (RM) { lines.forEach(l => { l.vis.textContent = l.text; }); return; }
  lines.forEach(l => { l.vis.textContent = ''; });

  const STEP = 28;                                                       // ms per character
  function play(l, delay = 0) {
    if (l.busy) return; l.busy = true;
    const start = performance.now() + delay, n = l.text.length;
    const tick = now => {
      const k = (now - start) / STEP;                                    // how far the head has got, in characters
      if (k < 0) { requestAnimationFrame(tick); return; }
      let out = '';
      for (let i = 0; i < n; i++) {
        const age = k - i;
        if (age < 0) break;
        const c = l.text[i];
        out += c;
      }
      const done = k >= n;
      l.vis.textContent = out;
      l.vis.classList.toggle('is-typing', !done);
      if (done) { l.busy = false; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  new IntersectionObserver(([e], io) => {
    if (!e.isIntersecting) return; io.disconnect();
    let at = 0; lines.forEach(l => { play(l, at); at += l.text.length * STEP + 160; });   // one line at a time
  }, { threshold: .6 }).observe(dl);

})();
