/**
 * Production-bundle smoke test (no browser required).
 * Boots dist/ JS inside jsdom with stubbed LRCLIB/iTunes APIs and walks the
 * core flow: render home → type a query → results → open a track → synced
 * lyrics render → player capsule present.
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
virtualConsole.on('jsdomError', (e) => jsdomErrors.push(`jsdomError: ${e.message}`));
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
if (!window.requestAnimationFrame) {
  window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(Date.now()), 16);
  window.cancelAnimationFrame = (id) => window.clearTimeout(id);
}
globalThis.requestAnimationFrame = window.requestAnimationFrame;
globalThis.cancelAnimationFrame = window.cancelAnimationFrame;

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
await import(path.join(DIST, 'assets', asset));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(150); // let React's scheduler flush the initial render
const $ = (sel) => window.document.querySelector(sel);
const $$ = (sel) => window.document.querySelectorAll(sel);

const step = async (name, fn) => {
  try {
    await fn();
    console.log(`ok    ${name}`);
  } catch (err) {
    console.error(`FAIL  ${name}: ${err.message}`);
    process.exitCode = 1;
  }
};

await step('home renders brand + search + footer', () => {
  if (!$('.brand')?.textContent.includes('Lyrica')) throw new Error('brand missing');
  if (!$('.search-input')) throw new Error('search input missing');
  if (!$('.home-footer')) throw new Error('footer missing');
});

await step('typing a query triggers search after debounce', async () => {
  const input = $('.search-input');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, 'smoke test song');
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  await sleep(700); // 400ms debounce + fetch + render
  const cards = $$('.result-card');
  if (cards.length === 0) throw new Error('no result cards rendered');
  if (!$('.results-title')?.textContent.includes('match')) throw new Error('results title missing');
});

await step('result card shows SYNCED badge', () => {
  const first = $('.result-card .badge-synced');
  if (!first) throw new Error('synced badge missing');
});

await step('opening a result shows the lyrics view instantly (no autoplay)', async () => {
  $('.result-card').click();
  await sleep(400);
  if (!$('.lyrics-root')) throw new Error('lyrics view missing');
  if (!$('.big-play')) throw new Error('floating Play button missing');
  if (!$('.capsule')) throw new Error('player capsule missing');
  const lines = $$('.synced .line');
  if (lines.length < 4) throw new Error(`expected synced lines, got ${lines.length}`);
  // At t=0 (nothing playing yet) no line is active yet — first stamp is 00:00.50.
  if ($$('.synced .line.active').length !== 0) throw new Error('line active before Play pressed');
  if (!$('.src-tag')?.textContent.includes('lrclib')) throw new Error('source tag missing');
});

await step('Stage/Cinema/Reading switch works', async () => {
  const btns = [...$$('.mode-btn')];
  const cinema = btns.find((b) => b.textContent === 'Cinema');
  cinema.click();
  await sleep(200);
  if (!$('.cinema-stage')) throw new Error('cinema stage missing');
  const reading = btns.find((b) => b.textContent === 'Reading');
  reading.click();
  await sleep(200);
  if (!$('.reading-wrap')) throw new Error('reading view missing');
  if (!$$('.size-btn').length) throw new Error('font size switch missing');
  const stage = btns.find((b) => b.textContent === 'Stage');
  stage.click();
  await sleep(200);
  if (!$('.stage')) throw new Error('stage view missing');
});

await step('play stays idle until Play is pressed (zero autoplay)', () => {
  const capPlay = $('.cap-play');
  if (!capPlay) throw new Error('capsule play button missing');
  const badge = $('.cap-sub')?.textContent ?? '';
  if (!badge.includes('READY')) throw new Error(`expected READY state, got "${badge}"`);
});

await step('pressing Play starts preview audio and highlights the active line', async () => {
  const before = $('.cap-sub')?.textContent ?? '';
  $('.big-play').click();
  await sleep(1000); // FakeAudio ticks 0.1s/100ms; first line lands at 00:00.50
  const after = $('.cap-sub')?.textContent ?? '';
  if (after === before || !after.includes('PREVIEW')) {
    throw new Error(`expected PREVIEW badge after play, got "${after}" (was "${before}")`);
  }
  if (!$('.synced .line.active')) throw new Error('no active line after playback starts');
});

await step('clicking a lyric line seeks playback', async () => {
  const target = $$('.synced .line')[4]; // "Open your eyes" @ 17s
  target.click();
  await sleep(300);
  const capTime = $('.cap-time')?.textContent ?? '';
  if (!capTime.startsWith('0:17')) {
    throw new Error(`expected seek to ~0:17, capsule shows "${capTime}"`);
  }
  if (!$('.synced .line.active')?.textContent.includes('Open your eyes')) {
    throw new Error('active line did not follow the seek');
  }
});

await step('offset toggle buttons exist', () => {
  if (!$('.cap-offset')) throw new Error('offset controls missing');
});

if (jsdomErrors.length) {
  console.log('\njsdom/console errors:');
  for (const e of jsdomErrors) console.log('  ' + e.slice(0, 300));
  process.exitCode = process.exitCode || 1;
} else {
  console.log('\nAll smoke steps passed.');
}
process.exit(process.exitCode || 0);
