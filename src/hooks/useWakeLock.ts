import { useEffect } from 'react';

type Sentinel = { release?: () => Promise<void> };

/**
 * Keep the screen awake while actively reading/singing along
 * (Cinema mode or TV Mode in the lyrics view). Silently no-ops on
 * browsers without the Screen Wake Lock API.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    let sentinel: Sentinel | null = null;
    let released = false;

    const acquire = async () => {
      if (released || sentinel) return;
      const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } })
        .wakeLock;
      if (!wl) return;
      if (document.visibilityState !== 'visible') return;
      try {
        sentinel = await wl.request('screen');
      } catch {
        /* user agent denied — fine */
      }
    };

    const release = () => {
      const s = sentinel;
      sentinel = null;
      try {
        s?.release?.();
      } catch {
        /* ignore */
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && active) void acquire();
    };

    released = false;
    if (active) {
      void acquire();
      document.addEventListener('visibilitychange', onVisibility);
    } else {
      release();
    }

    return () => {
      released = true;
      document.removeEventListener('visibilitychange', onVisibility);
      release();
    };
  }, [active]);
}
