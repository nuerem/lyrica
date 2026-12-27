import type { Palette } from '../types';

function hashHue(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % 360;
}

export { hashHue };

/** Deterministic palette from a seed string — used when artwork extraction fails. */
export function fallbackPalette(seed: string): Palette {
  const h = hashHue(seed || 'lyrica');
  const h2 = (h + 45) % 360;
  const h3 = (h + 315) % 360;
  return {
    a: `hsla(${h}, 68%, 58%, 1)`,
    b: `hsla(${h2}, 70%, 52%, 1)`,
    c: `hsla(${h3}, 55%, 42%, 1)`,
    glow: `hsla(${h}, 85%, 62%, 0.4)`,
  };
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
    }
    h *= 60;
  }
  return [h, s, l];
}

const cache = new Map<string, Palette>();

/**
 * Extract a color palette from cover art by sampling it on a tiny canvas.
 * Falls back to a deterministic gradient from the track name on any error
 * (CORS-blocked images, broken URLs, old browsers…).
 */
export async function paletteFromArtwork(url: string, seed: string): Promise<Palette> {
  const hit = cache.get(url);
  if (hit) return hit;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('timeout')), 7000);
      img.onload = () => {
        window.clearTimeout(timer);
        resolve();
      };
      img.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('load error'));
      };
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 28;
    canvas.height = 28;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('no canvas ctx');
    ctx.drawImage(img, 0, 0, 28, 28);
    const { data } = ctx.getImageData(0, 0, 28, 28);
    const hsls: Array<[number, number, number]> = [];
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 120) continue;
      hsls.push(rgbToHsl(data[i], data[i + 1], data[i + 2]));
    }
    if (hsls.length < 16) throw new Error('empty');
    let vivid = hsls.filter((p) => p[1] > 0.28 && p[2] > 0.15 && p[2] < 0.85);
    if (vivid.length < 10) vivid = hsls;
    vivid.sort((x, y) => y[1] - x[1]);
    const pick = (f: number): [number, number, number] =>
      vivid[Math.min(vivid.length - 1, Math.floor(vivid.length * f))];
    const A = pick(0.08);
    const B = pick(0.45);
    const C = pick(0.85);
    const hslStr = (p: [number, number, number], dh: number, minS: number, maxL: number) => {
      const h = Math.round((p[0] + dh + 360) % 360);
      const s = Math.round(Math.min(Math.max(p[1], minS), 0.85) * 100);
      const l = Math.round(Math.min(Math.max(p[2], 0.3), maxL) * 100);
      return `hsla(${h}, ${s}%, ${l}%, 1)`;
    };
    const palette: Palette = {
      a: hslStr(A, 0, 0.55, 0.6),
      b: hslStr(B, 24, 0.5, 0.52),
      c: hslStr(C, -28, 0.45, 0.42),
      glow: `hsla(${Math.round(A[0])}, 85%, 62%, 0.4)`,
    };
    cache.set(url, palette);
    return palette;
  } catch {
    const p = fallbackPalette(seed);
    cache.set(url, p);
    return p;
  }
}
