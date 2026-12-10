// Front-end tests for the portfolio. Run from the site folder before every push:   node --test
// Needs Node 22+ and Chrome or Edge (or CHROME_PATH). Nothing to install.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, existsExact, startServer, startBrowser } from './harness.mjs';

const PAGES = ['/', '/cv/', '/cv', '/resume/', '/resume'];
const DESKTOP = { width: 1440, height: 900 }, PHONE = { width: 390, height: 844, mobile: true, dpr: 2 };
const SITE_FILES = ['index.html', 'cv/index.html', 'resume/index.html', 'styles.css', 'cv/cv.css', 'main.js', 'cv/cv.js', 'ascii.js', 'stars.js', 'credits.js'];
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const clean = p => p.problems.exceptions.concat(p.problems.console, p.problems.requests.filter(r => !/favicon\.ico/.test(r)));

let server, browser;
before(async () => { server = await startServer(); browser = await startBrowser(); });
after(async () => { await browser?.close(); await server?.close(); });

describe('files', () => {
  it('every local file the site points at exists, with the exact same upper/lower case', () => {
    const missing = [];
    for (const f of SITE_FILES) {
      const src = read(f), dir = path.posix.dirname(f), refs = new Set();
      for (const m of src.matchAll(/(?:src|href|poster)="([^"]+)"/g)) refs.add(m[1]);
      for (const m of src.matchAll(/srcset="([^"]+)"/g)) m[1].split(',').forEach(s => refs.add(s.trim().split(/\s+/)[0]));
      for (const m of src.matchAll(/url\(["']?([^"')]+)["']?\)/g)) refs.add(m[1]);
      if (f.endsWith('.js')) for (const m of src.matchAll(/['"`]((?:\.\.\/)?(?:img|audio|cv|resume)\/[^'"`$]+)['"`]/g)) refs.add(m[1]);
      for (let r of refs) {
        if (/^(https?:|mailto:|tel:|data:|#|%23|javascript:)/.test(r) || r.includes('${')) continue;
        r = r.split(/[?#]/)[0]; if (!r) continue;
        let rel = path.posix.normalize(path.posix.join(dir, r)); if (r.endsWith('/') || rel === '.') rel = path.posix.join(rel, 'index.html');
        if (!existsExact(rel)) missing.push(`${f} -> ${r}`);
      }
    }
    assert.deepEqual(missing, []);
  });

  it('no phone number anywhere in the pages or scripts', () => {
    const hits = SITE_FILES.flatMap(f => [...read(f).matchAll(/(?:\+91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/g)].map(m => `${f}: ${m[0]}`));
    assert.deepEqual(hits, []);
  });

  it('vercel.json deploys the folder as it is, and sends /cv to /cv/ so its relative links work', () => {
    const v = JSON.parse(read('vercel.json'));
    assert.equal(v.framework, null); assert.equal(v.buildCommand, ''); assert.equal(v.outputDirectory, '.');
    assert.equal(v.trailingSlash, true, 'without it, /cv serves the CV page but cv.css and cv.js resolve to the site root and 404');
  });
});

describe('every page loads clean', () => {
  for (const [name, vp] of [['desktop', DESKTOP], ['phone', PHONE]]) {
    for (const p of PAGES) {
      it(`${p} on ${name}: no script errors, no failed requests, no sideways scroll, every image loads`, async () => {
        const page = await browser.open(server.base + p, vp);
        try {
          await page.scrollThrough();
          assert.deepEqual(clean(page), []);
          const overflow = await page.eval('document.documentElement.scrollWidth - innerWidth');
          assert.ok(overflow <= 1, `page scrolls sideways by ${overflow}px`);
          // a lazy image nobody has scrolled to (the closed menu photo) is waiting, not broken
          const broken = await page.eval(`[...document.images].filter(i => i.loading === 'lazy' && !i.complete ? false : !i.complete || !i.naturalWidth).map(i => i.getAttribute('src'))`);
          assert.deepEqual(broken, []);
        } finally { await page.close(); }
      });
    }
  }
});

describe('home', () => {
  it('basics for screen readers: a language, one h1, alt text on every image, a name on every button', async () => {
    const page = await browser.open(server.base + '/', DESKTOP);
    try {
      const r = await page.eval(`({ lang: document.documentElement.lang, h1: document.querySelectorAll('h1').length,
        noAlt: [...document.images].filter(i => !i.hasAttribute('alt')).map(i => i.src),
        noName: [...document.querySelectorAll('button')].filter(b => !(b.getAttribute('aria-label') || b.textContent.trim())).map(b => b.outerHTML.slice(0, 80)) })`);
      assert.ok(r.lang); assert.equal(r.h1, 1); assert.deepEqual(r.noAlt, []); assert.deepEqual(r.noName, []);
    } finally { await page.close(); }
  });

  it('the cold open plays through and lifts its curtain', async () => {
    const page = await browser.open(server.base + '/', { ...DESKTOP, skipIntro: false });
    try {
      let pending = true;
      for (let i = 0; i < 40 && pending; i++) { await page.wait(250); pending = await page.eval(`document.documentElement.classList.contains('intro-pending') || !!document.querySelector('.intro')`); }
      assert.equal(pending, false, 'the intro is still covering the page after 10s');
      assert.deepEqual(clean(page), []);
    } finally { await page.close(); }
  });

  it('menu opens from the button, closes on Escape, and links to the CV', async () => {
    const page = await browser.open(server.base + '/', DESKTOP);
    try {
      await page.click('#menuBtn'); await page.wait(700);
      assert.equal(await page.eval(`document.querySelector('#menuBtn').getAttribute('aria-expanded')`), 'true');
      assert.ok(await page.eval(`!!document.querySelector('#menu a[href="cv/"]')`), 'menu has no CV link');
      await page.key('Escape'); await page.wait(700);
      assert.equal(await page.eval(`document.querySelector('#menuBtn').getAttribute('aria-expanded')`), 'false');
    } finally { await page.close(); }
  });

  it('night mode, grades and the letterbox switch, and Reset undoes them', async () => {
    const page = await browser.open(server.base + '/', DESKTOP);
    try {
      const theme0 = await page.eval('document.documentElement.dataset.theme || "day"');
      // the Night switch lives in the menu
      await page.click('#menuBtn'); await page.wait(900);
      await page.click('#themeBtn'); await page.wait(900);
      await page.key('Escape'); await page.wait(700);
      assert.notEqual(await page.eval('document.documentElement.dataset.theme || "day"'), theme0);
      await page.click('[data-grade="noir"]'); await page.wait(300);
      assert.equal(await page.eval('document.documentElement.dataset.grade'), 'noir');
      await page.click('#barsBtn'); await page.wait(300);
      assert.equal(await page.eval('document.documentElement.dataset.bars'), 'on');
      assert.ok(await page.eval(`+getComputedStyle(document.querySelector('#post')).zIndex > +getComputedStyle(document.querySelector('.bars i')).zIndex`), 'the envelope hides under the letterbox');
      await page.click('#resetBtn'); await page.wait(300);
      assert.equal(await page.eval('document.documentElement.dataset.grade || "day"'), 'day');
      assert.equal(await page.eval('document.documentElement.dataset.bars || "off"'), 'off');
    } finally { await page.close(); }
  });

  it('the player plays RATHER LIE first, and next brings up I Was Never There', async () => {
    const page = await browser.open(server.base + '/', DESKTOP);
    try {
      assert.equal(await page.eval(`document.querySelector('#npT').textContent`), 'RATHER LIE');
      await page.click('[data-np="play"]'); await page.wait(2600);
      assert.ok(await page.eval(`document.querySelector('#np').classList.contains('is-playing')`), 'did not start playing');
      assert.notEqual(await page.eval(`document.querySelector('#npEl').textContent`), '0:00', 'the clock did not move');
      await page.click('[data-np="next"]'); await page.wait(800);
      assert.equal(await page.eval(`document.querySelector('#npT').textContent`), 'I Was Never There');
      await page.click('[data-np="play"]');
      assert.equal(await page.eval(`document.querySelector('#npNote').textContent`), '', 'the player showed a load error');
      assert.deepEqual(clean(page), []);
    } finally { await page.close(); }
  });

  it('the console opens on ` and answers help', async () => {
    const page = await browser.open(server.base + '/', DESKTOP);
    try {
      await page.click('.dots__quote'); await page.key('`', 'Backquote'); await page.wait(400);
      assert.ok(await page.eval(`document.querySelector('#term').open`), 'console did not open');
      await page.type('help'); await page.key('Enter'); await page.wait(300);
      assert.ok((await page.eval(`document.querySelector('#termOut').textContent`)).length > 20, 'no answer to help');
      await page.key('Escape'); await page.wait(300);
      assert.equal(await page.eval(`document.querySelector('#term').open`), false);
    } finally { await page.close(); }
  });

  it('the footer credits type in and end up reading the real names', async () => {
    const page = await browser.open(server.base + '/', DESKTOP);
    try {
      await page.eval('window.scrollTo(0, document.documentElement.scrollHeight)'); await page.wait(6000);
      const shown = await page.eval(`[...document.querySelectorAll('.credit-tt')].map(e => e.textContent)`);
      const real = await page.eval(`[...document.querySelectorAll('.credit-sr')].map(e => e.textContent)`);
      assert.equal(shown.length, 4); assert.deepEqual(shown, real);
    } finally { await page.close(); }
  });

  for (const [w, h] of [[1280, 720], [1440, 900], [1705, 893], [1920, 1080]]) {
    it(`at ${w}x${h} the last screen shows the whole portrait and footer in one frame`, async () => {
      const page = await browser.open(server.base + '/', { width: w, height: h });
      try {
        await page.eval('window.scrollTo(0, document.documentElement.scrollHeight)'); await page.wait(1200);
        const r = await page.eval(`(() => { const nav = document.querySelector('.nav').getBoundingClientRect().bottom, a = document.querySelector('#ascii').getBoundingClientRect(),
          q = document.querySelector('.dots__copy').getBoundingClientRect(), wrap = document.querySelector('.foot__wrap').getBoundingClientRect(), bar = document.querySelector('.foot__bar').getBoundingClientRect();
          return { portraitTop: a.top - nav, quoteToWrap: wrap.top - q.bottom, barBottom: innerHeight - bar.bottom }; })()`);
        assert.ok(r.portraitTop >= 0, `the portrait's head is ${-r.portraitTop}px under the nav`);
        assert.ok(r.quoteToWrap >= 0, `"That's a wrap" overlaps the quote by ${-r.quoteToWrap}px`);
        assert.ok(r.barBottom >= 0, 'the bottom bar is cut off');
      } finally { await page.close(); }
    });
  }

  it('"Things I make" says where to see each one, in words (no dial)', async () => {
    const page = await browser.open(server.base + '/', DESKTOP);
    try {
      const r = await page.eval(`({ dial: document.querySelectorAll('.dial, .focus__lens').length,
        items: [...document.querySelectorAll('#focusList li')].map(li => ({ t: li.textContent.trim(), see: li.querySelector('.focus__see')?.textContent.trim() || '', href: li.querySelector('a.focus__see')?.getAttribute('href') || '' })) })`);
      assert.equal(r.dial, 0);
      for (const it of r.items) {
        assert.ok(it.see.length > 3, `"${it.t}" has no line saying where to see it`);
        if (it.href.startsWith('#')) assert.ok(await page.eval(`!!document.querySelector(${JSON.stringify(it.href)})`), `${it.href} goes nowhere`);
      }
    } finally { await page.close(); }
  });

  // the takes: dealt across the title on desktop (the default), one deck under the title on tablets and phones
  for (const [w, h, mobile] of [[1440, 900], [1920, 1080], [1024, 768], [768, 1024, true], [390, 844, true], [360, 640, true], [430, 932, true]]) {
    it(`at ${w}x${h} all three takes land on screen and the title still reads`, async () => {
      const page = await browser.open(server.base + '/', { width: w, height: h, mobile: !!mobile });
      try {
        await page.wait(2500);
        const ty = await page.eval(`document.querySelector('#work').getBoundingClientRect().top + scrollY`);
        await page.eval(`scrollTo(0, ${Math.round(ty + h * 2)})`); await page.wait(1800);
        const r = await page.eval(`(() => { const pin = document.querySelector('#takesPin'), nav = document.querySelector('.nav').getBoundingClientRect().bottom,
          t = document.querySelector('.takes__title').getBoundingClientRect();
          return { deal: pin.classList.contains('has-deal'), deck: pin.classList.contains('is-deck'), nav, titleTop: t.top,
            cards: [...document.querySelectorAll('.take')].map(c => { const b = c.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, drawn: c.querySelector('.note--take').classList.contains('is-drawn') }; }) }; })()`);
        assert.ok(r.deal, 'the takes are not dealt');
        assert.equal(r.deck, w <= 1100, w > 1100 ? 'desktop lost the spread across the title' : 'no deck below 1100px');
        r.cards.forEach((c, i) => {
          assert.ok(c.top >= r.nav - 2 && c.bottom <= h + 2 && c.left >= -2 && c.right <= w + 2, `take ${i + 1} runs off screen: ${JSON.stringify(c)}`);
          assert.ok(c.drawn, `take ${i + 1}'s note never drew`);
        });
        if (w <= 760) assert.ok(Math.min(...r.cards.map(c => c.top)) - r.titleTop > 40, 'the deck covers the title');
      } finally { await page.close(); }
    });
  }

  // "always rolling" + its arrow must be on screen, clear of the hero text, and point into the ring round the phone
  for (const [w, h, mobile] of [[1440, 900], [1280, 720], [1920, 1080], [2560, 1080], [1180, 820], [1024, 1366], [768, 1024, true], [390, 844, true], [360, 740, true], [430, 932, true]]) {
    it(`at ${w}x${h} "always rolling" is visible and its arrow lands on the ring`, async () => {
      const page = await browser.open(server.base + '/', { width: w, height: h, mobile: !!mobile });
      try {
        await page.eval(`(() => { const f = document.querySelector('#heroFig').getBoundingClientRect(); scrollTo(0, Math.max(0, f.top + scrollY - (${mobile ? 80 : 0}))); })()`);
        await page.wait(3200);
        const r = await page.eval(`(() => {
          const note = document.querySelector('.note--rolling'), fig = document.querySelector('#heroFig');
          const arrow = [...document.querySelectorAll('.mark--arrow')].find(a => getComputedStyle(a).display !== 'none');
          if (!arrow) return { error: 'no arrow is shown' };
          const ns = getComputedStyle(note);
          if (ns.display === 'none' || +ns.opacity < .99) return { error: 'the note is hidden' };
          const toScreen = (el, p) => { const m = el.getScreenCTM(); return [m.a * p.x + m.c * p.y + m.e, m.b * p.x + m.d * p.y + m.f]; };
          const head = arrow.querySelectorAll('path')[1];
          const tip = toScreen(head, head.getPointAtLength(head.getTotalLength() / 2));
          const ring = document.querySelector('.mark--ring path'), L = ring.getTotalLength();
          let gap = 1e9; for (let i = 0; i < 200; i++) { const q = toScreen(ring, ring.getPointAtLength(L * i / 200)); gap = Math.min(gap, Math.hypot(q[0] - tip[0], q[1] - tip[1])); }
          const n = note.getBoundingClientRect(), fw = fig.getBoundingClientRect().width;
          // the note is tilted: sample points over its real (rotated) box, not the upright box around it
          const m = new DOMMatrix(getComputedStyle(note).transform), cx = (n.left + n.right) / 2, cy = (n.top + n.bottom) / 2, nw = note.offsetWidth, nh = note.offsetHeight, pts = [];
          for (let i = 0; i <= 24; i++) for (let j = 0; j <= 6; j++) { const x = (i / 24 - .5) * nw, y = (j / 6 - .5) * nh; pts.push([cx + m.a * x + m.c * y, cy + m.b * x + m.d * y]); }
          const hits = ['.hero__lede', '.hero__copy', '.hero__cta', '.facts', '.hero__word']
            .map(s => [s, document.querySelector(s)]).filter(([, e]) => e && e.offsetParent)
            // measure the text itself (a range), not the block it sits in; trim the empty line-box space above and below the letters
            .filter(([, e]) => [...(e.matches('.hero__word') ? e.children : [e])].some(c => { const g = document.createRange(); g.selectNodeContents(c); const b = g.getBoundingClientRect(), t = b.height * .12;
              return b.width && pts.some(([x, y]) => x > b.left && x < b.right && y > b.top + t && y < b.bottom - t); }))
            .map(([s]) => s);
          return { gap: gap / fw, onScreen: n.left >= 0 && n.right <= innerWidth && n.top >= 0 && n.bottom <= innerHeight, hits };
        })()`);
        assert.equal(r.error, undefined, r.error);
        assert.ok(r.gap < .07, `the arrow stops ${(r.gap * 100).toFixed(1)}% of a photo-width short of the ring`);
        assert.ok(r.onScreen, 'the note runs off the screen');
        assert.deepEqual(r.hits, [], 'the note sits on top of other hero text');
      } finally { await page.close(); }
    });
  }

  it('with reduced motion everything is visible and nothing throws', async () => {
    const page = await browser.open(server.base + '/', { ...DESKTOP, reducedMotion: true, skipIntro: false });
    try {
      await page.scrollThrough();
      const hidden = await page.eval(`[...document.querySelectorAll('h1, h2, .reel, .credit-tt')].filter(e => +getComputedStyle(e).opacity < .99).map(e => e.className || e.tagName)`);
      assert.deepEqual(hidden, []);
      assert.equal(await page.eval(`document.querySelector('.credit-tt').textContent`), await page.eval(`document.querySelector('.credit-sr').textContent`));
      assert.deepEqual(clean(page), []);
    } finally { await page.close(); }
  });
});

describe('cv', () => {
  it('zoom in and out change the page scale, and the download is a real PDF', async () => {
    const page = await browser.open(server.base + '/cv/', DESKTOP);
    try {
      const z = () => page.eval(`parseFloat(getComputedStyle(document.querySelector('.paper').parentElement).getPropertyValue('--z') || getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1`);
      const z0 = await z();
      await page.click('[data-z="in"]'); await page.wait(500);
      assert.ok(await z() > z0, 'zoom in did nothing');
      await page.click('[data-z="out"]'); await page.click('[data-z="out"]'); await page.wait(500);
      assert.ok(await z() < z0 + .001, 'zoom out did nothing');
      const pdf = await page.eval(`fetch(document.querySelector('.cvp-dl').href).then(r => [r.status, r.headers.get('content-type')])`);
      assert.deepEqual(pdf, [200, 'application/pdf']);
    } finally { await page.close(); }
  });

  it('/cv without the slash ends up on /cv/ with its own styles', async () => {
    const page = await browser.open(server.base + '/cv', DESKTOP);
    try {
      assert.ok((await page.url()).endsWith('/cv/'), 'not redirected to /cv/');
      assert.ok(await page.eval(`[...document.styleSheets].some(s => (s.href || '').endsWith('/cv/cv.css'))`), 'cv.css did not load');
    } finally { await page.close(); }
  });
});
