import type { Track } from '../types';
import { KEYS, loadJSON, saveJSON } from './storage';

const LRC_BASE = 'https://lrclib.net';
const OVH_BASE = 'https://api.lyrics.ovh/v1';
const APP_ID = 'Lyrica-Web-v1.0';

/** Identifying headers for LRCLIB; disabled automatically if CORS rejects them. */
let customHeadersOk = true;

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

async function lrcFetch(path: string, signal?: AbortSignal): Promise<Response> {
  const url = `${LRC_BASE}${path}`;
  const doFetch = (withHeaders: boolean) => {
    const headers: Record<string, string> = withHeaders
      ? { 'Lrclib-Client': APP_ID, 'Lrclib-App-Id': APP_ID }
      : {};
    return fetch(url, { headers, signal, mode: 'cors' });
  };

  let res: Response;
  try {
    res = await doFetch(customHeadersOk);
  } catch (err) {
    // Network-level failure while sending the custom headers → most likely a
    // CORS preflight rejection. Retry once bare; remember for future calls.
    if (customHeadersOk) {
      customHeadersOk = false;
      res = await doFetch(false);
    } else {
      throw err;
    }
  }

  // Respect 429 + Retry-After with a single polite retry.
  if (res.status === 429) {
    const ra = Number(res.headers.get('retry-after'));
    const waitMs = Math.min(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 1500, 8000);
    await sleep(waitMs);
    res = await doFetch(customHeadersOk);
  }
  return res;
}

export interface LrcTrack {
  id: number;
  trackName: string;
  artistName: string;
  albumName: string | null;
  duration: number | null;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
}

export async function searchLrclib(q: string, signal?: AbortSignal): Promise<LrcTrack[]> {
  try {
    const res = await lrcFetch(`/api/search?q=${encodeURIComponent(q)}`, signal);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as LrcTrack[]).slice(0, 24) : [];
  } catch {
    return [];
  }
}

interface ItunesItem {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

export async function searchItunes(q: string, signal?: AbortSignal): Promise<ItunesItem[]> {
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=12`,
      { signal }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.results) ? (data.results as ItunesItem[]) : [];
  } catch {
    return [];
  }
}

export function artwork600(u?: string | null): string | null {
  return u ? u.replace('/100x100bb.', '/600x600bb.') : null;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const tokSet = (s: string) => new Set(norm(s).split(' ').filter(Boolean));

function overlap(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let hit = 0;
  a.forEach((x) => {
    if (b.has(x)) hit += 1;
  });
  return hit / Math.max(a.size, b.size);
}

function trackFromLrc(r: LrcTrack): Track {
  return {
    id: String(r.id),
    trackName: r.trackName,
    artistName: r.artistName,
    albumName: r.albumName,
    duration: r.duration,
    instrumental: r.instrumental,
    syncedLyrics: r.syncedLyrics,
    plainLyrics: r.plainLyrics,
    source: 'lrclib',
  };
}

function trackFromItunes(i: ItunesItem): Track {
  return {
    id: `it-${i.trackId}`,
    trackName: i.trackName,
    artistName: i.artistName,
    albumName: i.collectionName ?? null,
    duration: i.trackTimeMillis ? Math.round(i.trackTimeMillis / 1000) : null,
    artwork: artwork600(i.artworkUrl100),
    previewUrl: i.previewUrl ?? null,
    source: 'itunes',
  };
}

const itunesNum = (t: Track): number => Number(t.id.slice(3));

/** Search both LRCLIB (lyrics truth) and iTunes (artwork + previews), merge results. */
export async function searchAll(q: string, signal: AbortSignal): Promise<Track[]> {
  const [lrcList, itList] = await Promise.all([searchLrclib(q, signal), searchItunes(q, signal)]);

  const seen = new Set<string>();
  const deduped = lrcList.filter((r) => {
    const k = `${norm(r.artistName)}|${norm(r.trackName)}|${r.duration ?? ''}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const pool = itList.map(trackFromItunes);
  const used = new Set<number>();

  const merged = deduped.slice(0, 20).map((r) => {
    const tTok = tokSet(r.trackName);
    const aTok = tokSet(r.artistName);
    let best: Track | null = null;
    let bestScore = 0;
    for (const it of pool) {
      const score =
        overlap(tTok, tokSet(it.trackName)) * 0.6 + overlap(aTok, tokSet(it.artistName)) * 0.4;
      if (score > bestScore) {
        bestScore = score;
        best = it;
      }
    }
    if (best && bestScore >= 0.4 && (best.artwork || best.previewUrl)) {
      used.add(itunesNum(best));
      const base = trackFromLrc(r);
      base.artwork = best.artwork;
      base.previewUrl = best.previewUrl;
      if (!base.duration && best.duration) base.duration = best.duration;
      if (!base.albumName && best.albumName) base.albumName = best.albumName;
      return base;
    }
    return trackFromLrc(r);
  });

  const extras = pool.filter((p) => !used.has(itunesNum(p))).slice(0, 10);
  return [...merged, ...extras];
}

export interface Lyrics {
  synced: string | null;
  plain: string | null;
  source: string;
}

async function fetchLyricsOvh(artist: string, title: string): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(
      `${OVH_BASE}/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`,
      { signal: ctrl.signal }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { lyrics?: string };
    const text = data?.lyrics?.trim();
    return text ? text : null;
  } catch {
    return null; // CORS/timeout/dead API — never break the UI over this.
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Full lyric resolution chain, cached in localStorage:
 *  1. search-payload lyrics  2. GET /api/get/{id}  3. GET /api/get exact lookups
 *  4. lyrics.ovh plain fallback
 */
export async function getLyrics(t: Track): Promise<Lyrics> {
  const key = `${KEYS.lyricsPrefix}${t.id}`;
  const cached = loadJSON<Lyrics | null>(key, null);
  if (cached && (cached.synced || cached.plain)) return cached;

  let synced = t.syncedLyrics || null;
  let plain = t.plainLyrics || null;
  let source = t.source;

  if (!synced && !plain && /^\d+$/.test(t.id)) {
    try {
      const res = await lrcFetch(`/api/get/${t.id}`);
      if (res.ok) {
        const d = (await res.json()) as Partial<LrcTrack>;
        synced = d.syncedLyrics || null;
        plain = d.plainLyrics || null;
        source = 'lrclib';
      }
    } catch {
      /* ignore — fall through the chain */
    }
  }

  const exact = async (withAlbum: boolean, withDuration: boolean) => {
    const p = new URLSearchParams({ artist_name: t.artistName, track_name: t.trackName });
    if (withAlbum && t.albumName) p.set('album_name', t.albumName);
    if (withDuration && t.duration) p.set('duration', String(Math.round(t.duration)));
    const res = await lrcFetch(`/api/get?${p.toString()}`);
    if (!res.ok) return null;
    return (await res.json()) as Partial<LrcTrack>;
  };

  if (!synced && !plain) {
    const variants: Array<[boolean, boolean]> = [
      [true, true],
      [true, false],
      [false, false],
    ];
    for (const [wa, wd] of variants) {
      try {
        const d = await exact(wa, wd);
        if (d && (d.syncedLyrics || d.plainLyrics)) {
          synced = d.syncedLyrics || null;
          plain = d.plainLyrics || null;
          source = 'lrclib';
          break;
        }
      } catch {
        /* ignore */
      }
    }
  }

  if (!synced && !plain) {
    const ovh = await fetchLyricsOvh(t.artistName, t.trackName);
    if (ovh) {
      plain = ovh;
      source = 'lyricsovh';
    }
  }

  const result: Lyrics = { synced, plain, source };
  if (synced || plain) saveJSON(key, result);
  return result;
}
