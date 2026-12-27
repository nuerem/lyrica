export interface LrcLine {
  time: number;
  text: string;
}

const STAMP_RE = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const META_RE = /^\s*\[(ar|ti|al|au|by|offset|re|ve|length|tool)\s*:/i;

/** Parse an .lrc string into a sorted list of {time, text} lines. */
export function parseLrc(raw: string): LrcLine[] {
  const out: LrcLine[] = [];
  for (const line of raw.split(/\r?\n/)) {
    STAMP_RE.lastIndex = 0;
    const stamps: number[] = [];
    let m: RegExpExecArray | null;
    let lastEnd = 0;
    while ((m = STAMP_RE.exec(line)) !== null) {
      const min = parseInt(m[1], 10);
      const sec = parseInt(m[2], 10);
      const fracRaw = m[3] ?? '';
      const frac = fracRaw ? parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length) : 0;
      stamps.push(min * 60 + sec + frac);
      lastEnd = STAMP_RE.lastIndex;
    }
    if (stamps.length === 0) continue;
    const text = line.slice(lastEnd).trim();
    for (const t of stamps) out.push({ time: t, text });
  }
  out.sort((a, b) => a.time - b.time);
  return out;
}

/** Index of the line that should be highlighted at time `t` (seconds), or -1. */
export function activeIndexFor(lines: LrcLine[], t: number, offsetSec: number): number {
  if (lines.length === 0) return -1;
  const tt = t - offsetSec;
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= tt) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

/** Convert synced lyrics into plain text (timestamps + metadata stripped). */
export function lrcToPlain(raw: string): string {
  return raw
    .split(/\r?\n/)
    .map((l) => l.replace(STAMP_RE, '').trim())
    .filter((l) => {
      if (!l) return false;
      if (META_RE.test(l)) {
        // skip "[ar: …]" style metadata tags
        const inner = l.replace(/^\[|\]$/g, '').trim();
        return !/^(ar|ti|al|au|by|offset|re|ve|length|tool)\s*:/i.test(inner);
      }
      return true;
    })
    .join('\n');
}

export function fmtTime(s?: number | null): string {
  if (s == null || !Number.isFinite(s) || s < 0) return '--:--';
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}
