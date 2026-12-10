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
const innerHeightTol = h => h * .06;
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
      // and it plays again on a reload, mood pictures and all
      await page.eval('location.reload()'); await page.wait(1200);
      let seen = null;
      for (let i = 0; i < 16 && !seen; i++) { await page.wait(250); seen = await page.eval(`(() => { const p = [...document.querySelectorAll('.intro__shot')]; return p.length ? p.map(i => i.complete && i.naturalWidth > 0) : null; })()`); }
      assert.ok(seen, 'no intro on reload');
      assert.ok(seen.length >= 4 && seen.every(Boolean), 'a mood picture did not load');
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

  it('on a phone the console opens from its button and the chips answer', async () => {
    const page = await browser.open(server.base + '/', PHONE);
    try {
      await page.wait(1500);
      await page.click('.foot__bar [data-console]'); await page.wait(600);
      assert.ok(await page.eval(`document.querySelector('#term').open`), 'console did not open on tap');
      await page.click('#term [data-cmd="whoami"]'); await page.wait(400);
      assert.match(await page.eval(`document.querySelector('#termOut').textContent`), /Night owl/, 'whoami chip printed nothing');
      assert.deepEqual(clean(page), []);
    } finally { await page.close(); }
  });

  // the slate at the end of the footer: clap it and the end credits roll on a screen of their own; Escape and the back button bring you home
  it('clapping the slate rolls the credits, and Escape brings you back', async () => {
    const page = await browser.open(server.base + '/', DESKTOP);
    try {
      await page.eval('window.scrollTo(0, document.documentElement.scrollHeight)'); await page.wait(1200);
      await page.click('#rollBtn'); await page.wait(150);
      assert.ok(await page.eval(`document.querySelector('#rollBtn').classList.contains('is-clap')`), 'the clapstick did not come down');
      await page.wait(900);
      assert.ok(await page.eval(`document.querySelector('#credits').open`), 'the credits did not open');
      assert.equal(await page.eval('location.hash'), '#credits');
      const t0 = await page.eval(`document.querySelector('.roll__view').scrollTop`);
      await page.wait(2500);
      assert.ok(await page.eval(`document.querySelector('.roll__view').scrollTop`) > t0, 'the credits are not rolling');
      await page.key('Escape'); await page.wait(1400);
      assert.equal(await page.eval(`document.querySelector('#credits').open`), false, 'Escape did not close the credits');
      assert.equal(await page.eval('location.hash'), '', 'the #credits hash stayed behind');
      assert.deepEqual(clean(page), []);
    } finally { await page.close(); }
  });

  it('a #credits link opens straight onto the credits', async () => {
    const page = await browser.open(server.base + '/#credits', DESKTOP);
    try {
      await page.wait(1800);
      assert.ok(await page.eval(`document.querySelector('#credits').open`), '#credits did not open the roll');
    } finally { await page.close(); }
  });

  for (const [w, h] of [[1280, 720], [1440, 900], [1705, 893], [1920, 1080]]) {
    it(`at ${w}x${h} the last screen shows the whole portrait and footer in one frame`, async () => {
      const page = await browser.open(server.base + '/', { width: w, height: h });
      try {
        await page.eval('window.scrollTo(0, document.documentElement.scrollHeight)'); await page.wait(1200);
        const r = await page.eval(`(() => { const nav = document.querySelector('.nav').getBoundingClientRect().bottom, a = document.querySelector('#ascii').getBoundingClientRect(),
          q = document.querySelector('.dots__copy').getBoundingClientRect(), wrap = document.querySelector('.foot__wrap').getBoundingClientRect(), bar = document.querySelector('.foot__bar').getBoundingClientRect();
          s = document.querySelector('.slate__obj').getBoundingClientRect();
          return { portraitTop: a.top - nav, quoteToWrap: wrap.top - q.bottom, quoteToSlate: s.top - q.bottom, slateIn: s.left >= 0 && s.right <= innerWidth, barBottom: innerHeight - bar.bottom }; })()`);
        assert.ok(r.portraitTop >= 0, `the portrait's head is ${-r.portraitTop}px under the nav`);
        assert.ok(r.quoteToWrap >= 0, `"That's a wrap" overlaps the quote by ${-r.quoteToWrap}px`);
        assert.ok(r.quoteToSlate >= 0, `the slate overlaps the quote by ${-r.quoteToSlate}px`);
        assert.ok(r.slateIn, 'the slate runs off the side');
        assert.ok(r.barBottom >= 0, 'the bottom bar is cut off');
      } finally { await page.close(); }
    });
  }

  for (const [w, h, mobile] of [[1440, 900], [1024, 768], [768, 1024, true], [430, 932, true], [393, 659, true], [360, 640, true], [320, 568, true]]) {
    it(`at ${w}x${h} every scene name in the menu fits on screen`, async () => {
      const page = await browser.open(server.base + '/', { width: w, height: h, mobile: !!mobile });
      try {
        await page.wait(2000); await page.click('#menuBtn'); await page.wait(1300);
        const cut = await page.eval(`[...document.querySelectorAll('.menu__list b')].filter(b => b.getBoundingClientRect().right > Math.min(innerWidth, b.closest('li').getBoundingClientRect().right) + 1).map(b => b.textContent)`);
        assert.deepEqual(cut, [], `cut off: ${cut.join(', ')}`);
      } finally { await page.close(); }
    });
  }

  it('the nav is clear over the hero, glass once scrolled, and clear again back at the top', async () => {
    const page = await browser.open(server.base + '/', PHONE);
    try {
      await page.wait(2000);
      const look = () => page.eval(`(() => { const s = getComputedStyle(document.querySelector('#nav')); return { blur: s.backdropFilter || s.webkitBackdropFilter, bg: s.backgroundColor }; })()`);
      const clear = await look();
      assert.match(clear.blur, /blur\(0px\)|none/, `blurred at the top: ${clear.blur}`);
      await page.eval('scrollTo(0, innerHeight * 1.5)'); await page.wait(1200);
      const glass = await look();
      assert.match(glass.blur, /blur\(16px\)/, `not glass once scrolled: ${glass.blur}`);
      assert.notEqual(glass.bg, clear.bg);
      await page.eval('scrollTo(0, 0)'); await page.wait(1200);
      assert.match((await look()).blur, /blur\(0px\)|none/, 'still glass back on the hero');
    } finally { await page.close(); }
  });

  // the logline's margin notes, at every size
  for (const [w, h, mobile] of [[1920, 1080], [1440, 900], [753, 860], [390, 844, true]]) {
    it(`at ${w}x${h} the logline notes are drawn, on screen`, async () => {
      const page = await browser.open(server.base + '/', { width: w, height: h, mobile: !!mobile });
      try {
        await page.wait(1500);
        const y = await page.eval(`(() => { const s = document.querySelector('.logline'); return s.getBoundingClientRect().top + scrollY + s.offsetHeight * .45 - innerHeight / 2; })()`);
        await page.eval(`scrollTo(0, ${Math.round(y)})`); await page.wait(600);
        // the second note waits for the underline, which draws once the whole sentence has lit: read on until it does
        for (let i = 0; i < 12 && !(await page.eval(`document.querySelector('.logline').classList.contains('is-drawn')`)); i++) { await page.eval('scrollBy(0, innerHeight * .1)'); await page.wait(250); }
        await page.wait(1600);
        const r = await page.eval(`[...document.querySelectorAll('.logline__aside, .logline .mark--circle')].map(e => { const b = e.getBoundingClientRect(), s = getComputedStyle(e);
          return { shown: s.display !== 'none' && +s.opacity > .9, inside: b.left >= -1 && b.right <= innerWidth + 1 }; })`);
        r.forEach((n, i) => { assert.ok(n.shown, `note ${i + 1} never showed`); assert.ok(n.inside, `note ${i + 1} runs off the side`); });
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
  for (const [w, h, mobile] of [[1440, 900], [1270, 670], [1920, 1080], [1024, 768], [768, 1024, true], [390, 844, true], [360, 640, true], [430, 932, true]]) {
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
      const hidden = await page.eval(`[...document.querySelectorAll('h1, h2, .reel, .foot__wrap, .slate__obj')].filter(e => +getComputedStyle(e).opacity < .99).map(e => e.className || e.tagName)`);
      assert.deepEqual(hidden, []);
      // no clap under reduced motion: the slate opens the credits at once, as a page to scroll
      await page.click('#rollBtn'); await page.wait(500);
      assert.ok(await page.eval(`document.querySelector('#credits').open`), 'the credits did not open');
      assert.equal(await page.eval(`document.querySelector('#rollBtn').classList.contains('is-clap')`), false);
      assert.deepEqual(clean(page), []);
    } finally { await page.close(); }
  });

  it('the edits note shows the run as a number and the 😭 as Apple\'s art, which sobs on hover', async () => {
    const page = await browser.open(server.base + '/', DESKTOP);
    try {
      await page.eval(`document.querySelector('.edits').scrollIntoView()`); await page.wait(1200);
      const r = await page.eval(`(() => { const n = document.querySelector('.edits__note'), i = n.querySelector('.sob img');
        return { n: n.querySelector('.run__n')?.textContent, raw: /\\u{1F62D}/u.test(n.textContent), src: i?.getAttribute('src'), alt: i?.alt, w: i?.naturalWidth || 0 }; })()`);
      assert.equal(r.n, '45');
      assert.equal(r.raw, false, 'the crying face is still a system emoji');
      assert.match(r.src, /img\/emoji\/sob\.png$/); assert.equal(r.alt, '😭'); assert.ok(r.w > 0, 'emoji image did not load');
      const b = await page.eval(`(() => { const r = document.querySelector('.run__aside').getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; })()`);
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: b.x, y: b.y }); await page.wait(400);
      assert.match(await page.eval(`getComputedStyle(document.querySelector('.sob img')).animationName`), /sob/);
    } finally { await page.close(); }
  });

  it('desktop: the left column of "Things I make" shows an example of the thing in focus', async () => {
    const page = await browser.open(server.base + '/', DESKTOP);
    try {
      await page.wait(1500);
      const at = async i => {
        await page.eval(`(() => { const li = document.querySelectorAll('#focusList li')[${i}]; scrollTo(0, li.getBoundingClientRect().top + scrollY + li.offsetHeight / 2 - innerHeight / 2); })()`);
        await page.wait(900);
        return page.eval(`(() => { const eg = document.querySelector('#eg'), on = eg.querySelector('.eg__stage > .is-on'), b = eg.getBoundingClientRect();
          return { what: eg.querySelector('.eg__what').textContent, cap: eg.querySelector('.eg__cap').textContent, on: on ? (on.tagName === 'IMG' ? on.getAttribute('src') : on.className) : '',
            sharp: document.querySelector('#focusList li.is-sharp')?.firstChild.textContent.trim(), inView: b.top >= 0 && b.bottom <= innerHeight, h: on ? on.getBoundingClientRect().height : 0 }; })()`);
      };
      const want = [['Web apps', /take__screen--map/], ['Video edits', /reel-DSg5RsdEQIh/], ['Games, sometimes', /eg__card/]];
      for (const [i, [name, re]] of [[1, want[0]], [5, want[1]], [7, want[2]]]) {
        const r = await at(i);
        assert.equal(r.sharp, name); assert.equal(r.what, name, `label says ${r.what}`);
        assert.match(r.on, re); assert.ok(r.cap.length > 5, 'no caption'); assert.ok(r.inView, 'example is off screen'); assert.ok(r.h > 120, `example is ${r.h}px tall`);
      }
      const ids = await page.eval(`document.querySelectorAll('#eg [id]').length`);
      assert.equal(ids, 0, 'cloned screens kept their ids');
    } finally { await page.close(); }
    const phone = await browser.open(server.base + '/', PHONE);
    try { assert.equal(await phone.eval(`getComputedStyle(document.querySelector('#eg')).display`), 'none'); } finally { await phone.close(); }
  });

  it('phone and tablet: one-column sections are centred', async () => {
    for (const vp of [{ width: 754, height: 1240, mobile: true }, PHONE]) {
      const page = await browser.open(server.base + '/', vp);
      try {
        await page.wait(1500);
        const r = await page.eval(`['.focus__title', '.focus__side p', '#focusList li', '.edits__title', '.run', '.off__title', '.play__title', '.hero__lede']
          .map(s => { const b = document.querySelector(s).getBoundingClientRect(), t = document.querySelector(s); const rr = document.createRange(); rr.selectNodeContents(t); const c = rr.getBoundingClientRect(); return [s, Math.round(c.left + c.width / 2 - innerWidth / 2)]; })`);
        for (const [sel, off] of r) assert.ok(Math.abs(off) <= 14, `${sel} sits ${off}px off centre at ${vp.width}px`);
      } finally { await page.close(); }
    }
  });

  it('narrowing a wide window into the deck keeps the deck centred and whole', async () => {
    const page = await browser.open(server.base + '/', { width: 1440, height: 1000 });
    try {
      await page.send('Emulation.setDeviceMetricsOverride', { width: 760, height: 1000, deviceScaleFactor: 1, mobile: false }); await page.wait(1500);
      const t = await page.eval(`(() => { const t = document.querySelector('.takes__track'); return { top: t.getBoundingClientRect().top + scrollY, h: t.offsetHeight, deck: t.classList.contains('is-deck') }; })()`);
      assert.ok(t.deck, 'no deck at 760 wide');
      await page.eval(`scrollTo(0, ${Math.round(t.top + t.h - 1000)})`); await page.wait(1600);
      const r = await page.eval(`[...document.querySelectorAll('.take')].filter(c => getComputedStyle(c).display !== 'none').map(c => { const b = c.getBoundingClientRect(); return { l: b.left, r: b.right, mid: (b.left + b.right) / 2 }; })`);
      r.forEach((c, i) => { assert.ok(c.l >= -40 && c.r <= 800, `print ${i + 1} runs off the side: ${Math.round(c.l)}–${Math.round(c.r)}`); assert.ok(Math.abs(c.mid - 380) < 60, `print ${i + 1} is off centre`); });
    } finally { await page.close(); }
  });

  it('phone: the takes stage holds with CSS sticky (no JS pin), and the title starts mid-screen', async () => {
    const page = await browser.open(server.base + '/', PHONE);
    try {
      await page.wait(1500);
      const r0 = await page.eval(`(() => { const t = document.querySelector('.takes__track'); scrollTo(0, t.getBoundingClientRect().top + scrollY + 4); return { spacer: document.querySelectorAll('.pin-spacer').length, pos: getComputedStyle(document.querySelector('#takesPin')).position }; })()`);
      assert.equal(r0.spacer, 0); assert.equal(r0.pos, 'sticky');
      await page.wait(1200);
      const mid = await page.eval(`(() => { const b = document.querySelector('.takes__title').getBoundingClientRect(); return b.top + b.height / 2 - innerHeight / 2; })()`);
      assert.ok(Math.abs(mid) < innerHeightTol(844), `title is ${Math.round(mid)}px from the middle at the start`);
    } finally { await page.close(); }
  });

  it('touch screens: the rack focus is a fade only (no per-frame blur), and an address-bar resize does not re-measure', async () => {
    const page = await browser.open(server.base + '/', PHONE);
    try {
      await page.wait(1500);
      assert.equal(await page.eval(`matchMedia('(pointer: coarse)').matches`), true, 'emulated phone is not a touch screen');
      await page.eval(`document.querySelector('.focus').scrollIntoView()`); await page.wait(800);
      const f = await page.eval(`[...document.querySelectorAll('#focusList li')].map(li => getComputedStyle(li).filter)`);
      assert.ok(f.every(x => x === 'none'), `blur on touch: ${f}`);
      const n = await page.eval(`new Promise(res => { let n = 0; const h = () => n++; ScrollTrigger.addEventListener('refreshInit', h); dispatchEvent(new Event('resize')); setTimeout(() => { ScrollTrigger.removeEventListener('refreshInit', h); res(n); }, 600); })`);
      assert.equal(n, 0, 'a height-only resize re-measured every scroll scene');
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
