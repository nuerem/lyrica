import { useCallback, useRef, useState } from 'react';

export const KEYS = {
  theme: 'lyrica:theme',
  mode: 'lyrica:mode',
  size: 'lyrica:size',
  tv: 'lyrica:tv',
  offset: 'lyrica:offset',
  recent: 'lyrica:recent',
  favs: 'lyrica:favs',
  queries: 'lyrica:queries',
  suggestTv: 'lyrica:suggest-tv',
  lyricsPrefix: 'lyrica:lyr:',
} as const;

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable — ignore */
  }
}

/** useState mirrored into localStorage (any JSON-serializable value). */
export function useStored<T>(
  key: string,
  initial: T
): [T, (v: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => loadJSON(key, initial));
  const valueRef = useRef(value);
  valueRef.current = value;
  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      const next = typeof v === 'function' ? (v as (prev: T) => T)(valueRef.current) : v;
      valueRef.current = next;
      setValue(next);
      saveJSON(key, next);
    },
    [key]
  );
  return [value, set];
}
