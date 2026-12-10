// Test harness, no dependencies: a static server that behaves like the Vercel deploy, and a headless Chrome
// driven over the DevTools protocol (Node 22+ for the built-in WebSocket).
//
// The server matters as much as the browser. Windows forgives things a Linux host does not, so it:
//   - matches file names case-sensitively (img/Hero.webp is not img/hero.webp on Vercel),
//   - treats a folder without a trailing slash the way vercel.json says (redirect if trailingSlash is true,
//     otherwise serve its index.html at the slash-less URL, where relative links resolve one level up),
//   - answers Range requests, as a real host does for audio.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.pdf': 'application/pdf', '.m4a': 'audio/mp4', '.json': 'application/json', '.ico': 'image/x-icon' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// does this path exist with exactly this case, segment by segment?
export function existsExact(rel) {
  let dir = ROOT;
  for (const seg of rel.split('/').filter(Boolean)) {
    let names; try { names = fs.readdirSync(dir); } catch { return false; }
    if (!names.includes(seg)) return false;
    dir = path.join(dir, seg);
  }
  return true;
}

export function startServer() {
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const misses = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    let rel = decodeURIComponent(url.pathname);
    const isDir = rel !== '/' && !rel.endsWith('/') && existsExact(rel) && fs.statSync(path.join(ROOT, rel)).isDirectory();
    if (isDir && vercel.trailingSlash) { res.writeHead(308, { Location: rel + '/' + url.search }); res.end(); return; }
    if (rel.endsWith('/') || isDir) rel = rel.replace(/\/?$/, '/index.html');
    if (rel.split('/').some(s => s.startsWith('.')) || rel.startsWith('/tests/') || !existsExact(rel)) {
      misses.push(url.pathname); res.writeHead(404); res.end('not found'); return;
    }
    const file = path.join(ROOT, rel), size = fs.statSync(file).size, type = TYPES[path.extname(file)] || 'application/octet-stream';
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (m) {
      const start = m[1] ? +m[1] : size - +m[2], end = m[1] && m[2] ? +m[2] : size - 1;
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes' });
      fs.createReadStream(file, { start, end }).pipe(res); return;
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({
    base: `http://127.0.0.1:${server.address().port}`, misses, close: () => new Promise(r => server.close(r)) })));
}

function findChrome() {
  const c = [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  const hit = c.find(p => p && fs.existsSync(p));
  if (!hit) throw new Error('No Chrome or Edge found. Set CHROME_PATH to a Chromium-based browser.');
  return hit;
}

export async function startBrowser() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-tests-'));
  const proc = spawn(findChrome(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run',
    '--no-default-browser-check', '--mute-audio', '--disable-extensions', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim();
  const http0 = `http://127.0.0.1:${port}`;
  return {
    async open(url, opts = {}) { return openPage(http0, url, opts); },
    async close() { proc.kill(); await sleep(300); try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
  };
}

// one tab: collects exceptions, console errors and failed or 4xx/5xx requests while you drive it
async function openPage(http0, url, { width = 1440, height = 900, mobile = false, reducedMotion = false, skipIntro = true, dpr = 1 } = {}) {
  const target = await (await fetch(`${http0}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0; const pending = new Map(), waiters = [], reqs = new Map();
  const problems = { exceptions: [], console: [], requests: [] };
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; problems.exceptions.push((d.exception && d.exception.description) || d.text); }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.console.push(m.params.args.map(a => a.value ?? a.description).join(' '));
    if (m.method === 'Network.requestWillBeSent') reqs.set(m.params.requestId, m.params.request.url);
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) problems.requests.push(`${m.params.response.status} ${m.params.response.url}`);
    if (m.method === 'Network.loadingFailed' && !/ERR_ABORTED|ERR_CACHE_MISS/.test(m.params.errorText)) problems.requests.push(`${m.params.errorText} ${reqs.get(m.params.requestId)}`);
    waiters.slice().forEach(w => { if (w.method === m.method) { waiters.splice(waiters.indexOf(w), 1); w.res(m.params); } });
  };
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const once = method => new Promise(res => waiters.push({ method, res }));
  await Promise.all(['Runtime.enable', 'Page.enable', 'Network.enable'].map(m => send(m)));
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }] });
  const loaded = once('Page.loadEventFired');
  await send('Page.navigate', { url });
  await Promise.race([loaded, sleep(15000)]);
  await sleep(900);

  const page = {
    problems,
    send, // raw CDP, for input the helpers do not cover (e.g. a hover)
    async eval(expression) {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error('eval failed: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result.value;
    },
    wait: sleep,
    // a real, trusted click in the middle of the element (scrolled into view first)
    async click(selector) {
      const at = await page.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null;
        e.scrollIntoView({ block: 'center', behavior: 'instant' }); const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()`);
      if (!at) throw new Error('no element ' + selector);
      await sleep(250);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
        await send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
    },
    async key(key, code = key) {
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code, text: type === 'keyDown' && key.length === 1 ? key : undefined, windowsVirtualKeyCode: key === 'Escape' ? 27 : key === 'Enter' ? 13 : undefined });
    },
    async type(text) { for (const ch of text) await send('Input.insertText', { text: ch }); },
    // walk the whole page so lazy images load and scroll-driven code runs
    async scrollThrough(step = 0.8) {
      const h = await page.eval('document.documentElement.scrollHeight');
      for (let y = 0; y < h; y += height * step) { await page.eval(`window.scrollTo(0, ${Math.round(y)})`); await sleep(160); }
      await page.eval('window.scrollTo(0, document.documentElement.scrollHeight)'); await sleep(900);
    },
    // PNG of the current viewport, for looking at a failure
    async shot(file) { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); },
    url: () => page.eval('location.href'),
    async close() { try { await fetch(`${http0}/json/close/${target.id}`); } catch {} ws.close(); }
  };
  // the cold open plays on every load: skip it the way a visitor would (Escape), and wait until it has lifted
  if (skipIntro) {
    const covered = () => page.eval(`document.documentElement.classList.contains('intro-pending') || !!document.querySelector('.intro')`);
    for (let i = 0; i < 30 && await covered(); i++) { await page.key('Escape'); await sleep(250); }
  }
  return page;
}
