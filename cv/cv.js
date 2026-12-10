/* The paperwork (/cv): theme, zoom (deck, keys, Ctrl + wheel or trackpad pinch), margin notes, the way back. No libraries.
   Zoom sets the sheet's type size (everything on it is in em), so the text re-renders sharp at every step;
   a short FLIP scale from where it was makes the jump read as a zoom. */
(function () {
  const d = document, html = d.documentElement;
  const $ = (s, r = d) => r.querySelector(s), $$ = (s, r = d) => [...r.querySelectorAll(s)];
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NARROW = matchMedia('screen and (max-width: 760px)');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const store = (() => { try { return JSON.parse(localStorage.getItem('fc3') || '{}'); } catch (e) { return {}; } })();
  const save = () => { try { localStorage.setItem('fc3', JSON.stringify(store)); } catch (e) {} };

  /* ---------- theme: the same switch and storage as the main site ---------- */
  const themeBtn = $('#themeBtn'), themeLabel = $('#themeLabel');
  function syncTheme() { const night = html.dataset.theme === 'night'; themeBtn.setAttribute('aria-pressed', night); themeLabel.textContent = night ? 'Day' : 'Night'; $('meta[name="theme-color"]').content = getComputedStyle(html).getPropertyValue('--paper').trim(); }
  function setTheme(t) { html.dataset.theme = t; store.theme = t; save(); syncTheme(); }
  themeBtn.addEventListener('click', () => {
    const next = html.dataset.theme === 'night' ? 'day' : 'night';
    if (!d.startViewTransition || RM) return setTheme(next);
    const b = themeBtn.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const r = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
    d.startViewTransition(() => setTheme(next)).ready.then(() => {
      html.animate({ clipPath: [`circle(0 at ${cx}px ${cy}px)`, `circle(${r}px at ${cx}px ${cy}px)`] }, { duration: 700, easing: 'cubic-bezier(.77,0,.175,1)', pseudoElement: '::view-transition-new(root)' });
    });
  });
  syncTheme();

  /* ---------- nav ---------- */
  const nav = $('#nav');
  const navState = () => nav.classList.toggle('is-scrolled', scrollY > 40);
  addEventListener('scroll', navState, { passive: true }); navState();

  /* the way back: if you came from the site, step back in history so you land where you left off */
  $$('[data-back]').forEach(a => a.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    try {
      const from = new URL(d.referrer);
      if (from.origin === location.origin && from.pathname === new URL(a.href).pathname && history.length > 1) { e.preventDefault(); history.back(); }
    } catch (err) { /* no referrer: a plain link */ }
  }));

  /* ---------- zoom ---------- */
  const desk = $('#desk'), stack = $('#stack'), deck = $('#deck'), read = $('#zRead'), live = $('#zLive');
  if (!desk || !stack || !deck) return;
  const readBtn = $('[data-z="reset"]', deck), inBtn = $('[data-z="in"]', deck), outBtn = $('[data-z="out"]', deck);
  const MIN = .5, MAX = 2.5, STEPS = [.5, .6, .75, .9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5];
  let z = 1, auto = true, flip = null, lt = 0;

  const em = () => parseFloat(getComputedStyle(stack).fontSize);
  const padX = () => parseFloat(getComputedStyle(desk.firstElementChild).paddingLeft);
  const fitWidth = () => (desk.clientWidth - 2 * padX()) / (stack.offsetWidth / z);
  const fitPage = () => Math.min(fitWidth(), (innerHeight - nav.offsetHeight - deck.offsetHeight - 80) / (stack.offsetHeight / z));
  const sheetTop = () => stack.getBoundingClientRect().top + scrollY - nav.offsetHeight - 26;

  // the pencil notes sit in the margin of the desk, so they only show when the desk has a margin to spare
  function room() { desk.classList.toggle('has-room', !NARROW.matches && (desk.clientWidth - stack.offsetWidth) / 2 >= 11.9 * em() + 14); }
  function show() {
    read.textContent = Math.round(z * 100) + '%';
    inBtn.setAttribute('aria-disabled', z >= MAX - .001); outBtn.setAttribute('aria-disabled', z <= MIN + .001);
    clearTimeout(lt); lt = setTimeout(() => { live.textContent = 'Zoom ' + read.textContent; }, 400);
    room();
  }
  function bump() { if (RM) return; readBtn.classList.remove('is-bump'); void readBtn.offsetWidth; readBtn.classList.add('is-bump'); }
  function setZ(v) { z = v; stack.style.setProperty('--z', v); }

  // keep the point under (x, y) where it is on screen; { top: true } parks the sheet's top edge under the nav instead
  function zoomTo(nz, o = {}) {
    nz = clamp(Math.round(nz * 1000) / 1000, MIN, MAX);
    if (Math.abs(nz - z) < .001) { if (o.top) scrollTo({ top: sheetTop(), behavior: RM ? 'auto' : 'smooth' }); return; }
    const r0 = stack.getBoundingClientRect();                       // what you see right now, mid-zoom included
    if (flip) { flip.cancel(); flip = null; }
    const x = o.x ?? innerWidth / 2, y = o.y ?? innerHeight / 2;
    const px = o.top ? .5 : clamp((x - r0.left) / r0.width, 0, 1), py = o.top ? 0 : clamp((y - r0.top) / r0.height, 0, 1);
    const ox = r0.left + px * r0.width, oy = r0.top + py * r0.height;
    setZ(nz); show();
    if (NARROW.matches) return;                                     // the sheet reflows; scroll anchoring keeps your line
    const r1 = stack.getBoundingClientRect();
    if (o.top) { scrollTo(0, sheetTop()); desk.scrollLeft = (desk.scrollWidth - desk.clientWidth) / 2; }
    else { scrollBy(0, r1.top + py * r1.height - oy); desk.scrollLeft += r1.left + px * r1.width - ox; }
    if (!o.animate || RM) return;
    const r2 = stack.getBoundingClientRect(), nx = r2.left + px * r2.width, ny = r2.top + py * r2.height;
    stack.style.transformOrigin = `${px * 100}% ${py * 100}%`;
    flip = stack.animate([{ transform: `translate(${ox - nx}px, ${oy - ny}px) scale(${r0.width / r2.width})` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.23,1,.32,1)' });
    flip.onfinish = () => { flip = null; };
  }

  const stepIn = () => STEPS.find(s => s > z + .001) ?? MAX;
  const stepOut = () => [...STEPS].reverse().find(s => s < z - .001) ?? MIN;
  function act(kind) {
    auto = false;
    if (kind === 'in') zoomTo(stepIn(), { animate: true });
    else if (kind === 'out') zoomTo(stepOut(), { animate: true });
    else if (kind === 'reset') zoomTo(1, { animate: true });
    else if (kind === 'fit') zoomTo(NARROW.matches ? 1 : fitPage(), { animate: true, top: true });
    bump();
  }
  deck.addEventListener('click', e => { const b = e.target.closest('[data-z]'); if (b && b.getAttribute('aria-disabled') !== 'true') act(b.dataset.z); });
  d.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, [contenteditable]')) return;
    const k = { '+': 'in', '=': 'in', '-': 'out', '_': 'out', '0': 'reset' }[e.key];
    if (k) { e.preventDefault(); act(k); }
  });
  // Ctrl + wheel, and a trackpad pinch (which arrives as one), zoom the sheet around the pointer instead of the whole page
  desk.addEventListener('wheel', e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault(); auto = false;
    zoomTo(z * Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0025)), { x: e.clientX, y: e.clientY });
  }, { passive: false });

  // first fit: 100% where it fits, smaller where it doesn't; on phones the sheet reflows at 100%
  function settle() {
    if (auto) setZ(NARROW.matches ? 1 : clamp(Math.floor(Math.min(1, fitWidth()) * 100) / 100, MIN, 1));
    show();
  }
  settle();
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(settle, 120); });
  NARROW.addEventListener('change', () => { auto = true; settle(); });

  /* ---------- the pencil comes out once the sheet has landed ---------- */
  const drawn = () => { $('#cvHead').classList.add('is-drawn'); stack.classList.add('is-drawn'); };
  if (RM) drawn(); else setTimeout(drawn, 1150);
})();
