/**
 * Production-bundle smoke test (no browser required).
 * Boots dist/ JS inside jsdom with stubbed LRCLIB/iTunes APIs and walks the
 * core flow: render home → type a query → results → open a track → synced
 * lyrics render → play → active-line highlight → line-seek.
 *
 * Deterministic: every assertion polls with a generous timeout instead of
 * fixed sleeps, so it passes on slow CI runners.
 *
 * Run: node scripts/smoke.mjs
 */
import { JSDOM, VirtualConsole } from 'jsdom';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

const asset = readdirSync(path.join(DIST, 'assets')).find((f) => f.endsWith('.js'));
if (!asset) throw new Error('No built JS bundle found in dist/assets — run `npm run build` first.');

const virtualConsole = new VirtualConsole();
const jsdomErrors = [];
virtualConsole.on('jsdomError', (e) => {
  const msg = `jsdomError: ${e.message}`;
  // Benign jsdom limitations we intentionally tolerate.
  if (/Not implemented/i.test(msg)) return;
  jsdomErrors.push(msg);
});
virtualConsole.on('error', (...a) => jsdomErrors.push(`console.error: ${a.join(' ')}`));

const dom = new JSDOM(
  `<!doctype html><html lang="en"><body><div id="root"></div></body></html>`,
  { url: 'http://localhost:5173/lyrica/', virtualConsole, pretendToBeVisual: true }
);

const { window } = dom;

// ---- Wire jsdom globals for the bundle (everything Node lacks) ----
for (const key of Object.getOwnPropertyNames(window)) {
  if (key === 'undefined' || key === 'globalThis') continue;
  if (globalThis[key] === undefined) {
    try {
      Object.defineProperty(globalThis, key, { value: window[key], configurable: true, writable: true });
    } catch {
      /* some props refuse definition — skip */
    }
  }
}
Object.defineProperty(globalThis, 'navigator', {
  value: window.navigator,
  configurable: true,
});

// jsdom lacks a few browser APIs used by the app — stub them.
window.Element.prototype.scrollIntoView = function scrollIntoView() {};
window.scrollTo = () => {};

// Minimal Audio stub that actually "plays" (currentTime ticks) so the
// synced-lyric engine can be exercised end to end.
class FakeAudio {
  constructor() {
    this.paused = true;
    this.currentTime = 0;
    this.duration = 30;
    this.listeners = {};
    this._timer = null;
  }
  addEventListener(type, cb) {
    (this.listeners[type] ||= []).push(cb);
  }
  play() {
    this.paused = false;
    window.clearInterval(this._timer);
    this._timer = window.setInterval(() => {
      this.currentTime = Math.min(this.duration, this.currentTime + 0.1);
      if (this.currentTime >= this.duration) {
        window.clearInterval(this._timer);
        (this.listeners['ended'] ?? []).forEach((cb) => cb());
      }
    }, 100);
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    window.clearInterval(this._timer);
  }
  load() {}
  removeAttribute() {}
}
globalThis.Audio = FakeAudio;

// ---- Stub the public APIs with realistic payloads ----
const SYNCED = [
  '[00:00.50] Is this the real life?',
  '[00:04.00] Is this just fantasy?',
  '[00:08.20] Caught in a landslide',
  '[00:12.60] No escape from reality',
  '[00:17.00] Open your eyes',
  '[00:21.40] Look up to the skies and see',
];
const PLAIN = SYNCED.map((l) => l.replace(/^\[[^\]]+\]\s*/, '')).join('\n');

globalThis.fetch = async (input) => {
  const url = String(input instanceof URL ? input.href : input);
  const jsonResponse = (body) => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => body,
  });

  if (url.includes('lrclib.net/api/search')) {
    return jsonResponse([
      {
        id: 101,
        trackName: 'Smoke Test Song',
        artistName: 'The Testers',
        albumName: 'CI Album',
        duration: 24,
        instrumental: false,
        plainLyrics: PLAIN,
        syncedLyrics: SYNCED.join('\n'),
      },
      {
        id: 102,
        trackName: 'Smoke Test Song (Live)',
        artistName: 'The Testers',
        albumName: null,
        duration: 200,
        instrumental: false,
        plainLyrics: PLAIN,
        syncedLyrics: null,
      },
    ]);
  }
  if (url.includes('itunes.apple.com/search')) {
    return jsonResponse({
      resultCount: 1,
      results: [
        {
          trackId: 9001,
          trackName: 'Smoke Test Song',
          artistName: 'The Testers',
          collectionName: 'CI Album',
          artworkUrl100: '',
          previewUrl: 'https://example.test/preview.m4a',
          trackTimeMillis: 24000,
        },
      ],
    });
  }
  if (url.includes('lrclib.net/api/get/')) {
    return jsonResponse({
      id: 101,
      trackName: 'Smoke Test Song',
      artistName: 'The Testers',
      albumName: 'CI Album',
      duration: 24,
      instrumental: false,
      plainLyrics: PLAIN,
      syncedLyrics: SYNCED.join('\n'),
    });
  }
  return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({}) };
};

// ---- Boot the production bundle ----
const bootStart = Date.now();
try {
  await import(path.join(DIST, 'assets', asset));
} catch (err) {
  console.error(`FATAL  bundle crashed on import: ${err.stack ?? err}`);
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Poll until fn() returns truthy. Returns fn's value or throws with context. */
async function waitFor(fn, label, timeout = 15000) {
  const start = Date.now();
  let lastErr = null;
  while (Date.now() - start < timeout) {
    try {
      const v = fn();
      if (v) return v;
    } catch (err) {
      lastErr = err;
    }
    await sleep(40);
  }
  throw new Error(`timeout after ${Date.now() - start}ms waiting for ${label}${lastErr ? ` (last: ${lastErr.message})` : ''}`);
}

const $ = (sel) => window.document.querySelector(sel);
const $$ = (sel) => window.document.querySelectorAll(sel);

const step = async (name, fn) => {
  const start = Date.now();
  try {
    await fn();
    console.log(`ok    ${name} (${Date.now() - start}ms)`);
  } catch (err) {
    console.error(`FAIL  ${name}: ${err.message}`);
    console.error(`      jsdomErrors so far: ${JSON.stringify(jsdomErrors.slice(0, 5))}`);
    process.exitCode = 1;
  }
};

await step('bundle boots and home renders brand + search + footer', async () => {
  await waitFor(() => $('.brand')?.textContent.includes('Lyrica'), 'brand heading');
  await waitFor(() => $('.search-input'), 'search input');
  await waitFor(() => $('.home-footer'), 'footer');
  console.log(`      (boot took ${Date.now() - bootStart}ms)`);
});

await step('typing a query triggers search after debounce', async () => {
  const input = await waitFor(() => $('.search-input'), 'search input');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, 'smoke test song');
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  await waitFor(() => $$('.result-card').length > 0, 'result cards', 15000);
  await waitFor(() => $('.results-title')?.textContent.includes('match'), 'results title');
});

await step('result card shows SYNCED badge', async () => {
  await waitFor(() => $('.result-card .badge-synced'), 'synced badge');
});

let activeLine = null;
await step('opening a result shows the lyrics view instantly (no autoplay)', async () => {
  $('.result-card').click();
  await waitFor(() => $('.lyrics-root'), 'lyrics view');
  await waitFor(() => $('.big-play'), 'floating Play button');
  await waitFor(() => $('.capsule'), 'player capsule');
  await waitFor(() => $$('.synced .line').length >= 4, 'synced lines rendered');
  // At t=0 (nothing playing yet) no line is active yet — first stamp is 00:00.50.
  await waitFor(() => $$('.synced .line.active').length === 0, 'no active line before Play');
  await waitFor(() => $('.src-tag')?.textContent.includes('lrclib'), 'lrclib source tag');
  activeLine = () => $('.synced .line.active')?.textContent ?? '';
});

await step('Stage/Cinema/Reading switch works', async () => {
  const btnFor = (label) =>
    [...$$('.mode-btn')].find((b) => b.textContent === label);
  btnFor('Cinema').click();
  await waitFor(() => $('.cinema-stage'), 'cinema stage');
  btnFor('Reading').click();
  await waitFor(() => $('.reading-wrap'), 'reading view');
  await waitFor(() => $$('.size-btn').length >= 4, 'font size switch');
  btnFor('Stage').click();
  await waitFor(() => $('.stage'), 'stage view');
});

await step('play stays idle until Play is pressed (zero autoplay)', async () => {
  await waitFor(() => $('.cap-play'), 'capsule play button');
  const badge = $('.cap-sub')?.textContent ?? '';
  if (!badge.includes('READY')) throw new Error(`expected READY state, got "${badge}"`);
});

await step('pressing Play starts preview audio and highlights the active line', async () => {
  $('.big-play').click();
  await waitFor(() => ($('.cap-sub')?.textContent ?? '').includes('PREVIEW'), 'PREVIEW badge after play');
  await waitFor(() => $('.synced .line.active'), 'active line appears');
});

await step('clicking a lyric line seeks playback', async () => {
  const target = $$('.synced .line')[4]; // "Open your eyes" @ 17s
  target.click();
  await waitFor(() => ($('.cap-time')?.textContent ?? '').startsWith('0:17'), 'capsule time ~0:17');
  await waitFor(() => activeLine().includes('Open your eyes'), 'active line follows seek');
});

await step('offset toggle buttons exist', async () => {
  await waitFor(() => $('.cap-offset'), 'offset controls');
});

if (jsdomErrors.length) {
  console.log('\njsdom/console errors:');
  for (const e of jsdomErrors) console.log('  ' + e.slice(0, 300));
  process.exitCode = process.exitCode || 1;
} else if (process.exitCode) {
  console.log('\nSome steps failed.');
} else {
  console.log('\nAll smoke steps passed.');
}
process.exit(process.exitCode || 0);
