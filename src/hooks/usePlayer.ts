import { useCallback, useEffect, useRef, useState } from 'react';
import type { Track } from '../types';

export type AudioKind = 'preview' | 'karaoke' | null;

export interface PlayerApi {
  playing: boolean;
  time: number;
  duration: number;
  kind: AudioKind;
  ended: boolean;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  stop: () => void;
  seek: (t: number) => void;
}

/**
 * Lyrics-first player: NO audio is created or preloaded until play() is
 * called from a real user gesture. Uses the iTunes 30s preview when
 * available; otherwise runs a silent "sing-along" clock that still drives
 * synced-lyric highlighting.
 */
export function usePlayer(
  track: Track | null,
  karaokeDuration: number,
  onError?: (msg: string) => void
): PlayerApi {
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [kind, setKind] = useState<AudioKind>(null);
  const [ended, setEnded] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef(0);
  const lastTimeRef = useRef(0);
  const pendingStartRef = useRef(0);
  const karaokeRef = useRef({ base: 0, startedAt: 0 });
  const kindRef = useRef<AudioKind>(null);
  const playingRef = useRef(false);
  const trackRef = useRef(track);
  const kDurRef = useRef(karaokeDuration);
  const onErrorRef = useRef(onError);

  trackRef.current = track;
  kDurRef.current = karaokeDuration;
  onErrorRef.current = onError;
  playingRef.current = playing;

  const stopLoop = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
  };

  const loop = useCallback(() => {
    rafRef.current = requestAnimationFrame(loop);
    let t: number;
    if (kindRef.current === 'preview' && audioRef.current) {
      t = audioRef.current.currentTime;
    } else {
      t =
        karaokeRef.current.base +
        (performance.now() - karaokeRef.current.startedAt) / 1000;
    }
    if (Math.abs(t - lastTimeRef.current) >= 0.12) {
      lastTimeRef.current = t;
      setTime(t);
    }
  }, []);

  const startLoop = useCallback(() => {
    stopLoop();
    rafRef.current = requestAnimationFrame(loop);
  }, [loop]);

  const stop = useCallback(() => {
    stopLoop();
    const a = audioRef.current;
    audioRef.current = null;
    if (a) {
      a.pause();
      a.removeAttribute('src');
      try {
        a.load();
      } catch {
        /* ignore */
      }
    }
    kindRef.current = null;
    karaokeRef.current = { base: 0, startedAt: performance.now() };
    lastTimeRef.current = 0;
    setPlaying(false);
    setTime(0);
    setDuration(0);
    setEnded(false);
    setKind(null);
  }, []);

  const play = useCallback(() => {
    const tr = trackRef.current;
    if (!tr) return;
    setEnded(false);

    if (tr.previewUrl) {
      // Audio is created HERE, on the user's explicit Play gesture — never before.
      // Re-presses (pause/resume, error retry) reuse the same element.
      let a = audioRef.current;
      if (kindRef.current !== 'preview' || !a) {
        a = new Audio(tr.previewUrl);
        a.preload = 'auto';
        audioRef.current = a;
        a.addEventListener('loadedmetadata', () => {
          if (pendingStartRef.current > 0.5 && Number.isFinite(a!.duration)) {
            try {
              a!.currentTime = Math.min(pendingStartRef.current, Math.max(0, a!.duration - 0.4));
            } catch {
              /* ignore */
            }
          }
          pendingStartRef.current = 0;
          setDuration(a!.duration || kDurRef.current);
        });
        a.addEventListener('ended', () => {
          stopLoop();
          setPlaying(false);
          setEnded(true);
        });
        a.addEventListener('error', () => {
          stopLoop();
          setPlaying(false);
          onErrorRef.current?.(
            'Preview failed to load — try Play again, or use the sing-along timer.'
          );
        });
        kindRef.current = 'preview';
        setKind('preview');
        pendingStartRef.current = lastTimeRef.current;
      }
      a.play()
        .then(() => {
          setPlaying(true);
          if (!a!.duration) setDuration(kDurRef.current);
          startLoop();
        })
        .catch(() => {
          onErrorRef.current?.('Tap Play again to start the preview.');
        });
    } else {
      const from = lastTimeRef.current >= kDurRef.current ? 0 : lastTimeRef.current;
      karaokeRef.current = { base: from, startedAt: performance.now() };
      kindRef.current = 'karaoke';
      setKind('karaoke');
      setDuration(kDurRef.current);
      setPlaying(true);
      startLoop();
    }
  }, [startLoop]);

  const pause = useCallback(() => {
    if (kindRef.current === 'preview') {
      audioRef.current?.pause();
    } else if (kindRef.current === 'karaoke') {
      karaokeRef.current = { base: lastTimeRef.current, startedAt: performance.now() };
    }
    stopLoop();
    setPlaying(false);
  }, []);

  const toggle = useCallback(() => {
    if (playingRef.current) pause();
    else play();
  }, [pause, play]);

  const seek = useCallback((t: number) => {
    const max =
      kindRef.current === 'karaoke'
        ? kDurRef.current
        : audioRef.current?.duration || kDurRef.current;
    const clamped = Math.max(0, Math.min(t, Number.isFinite(max) ? max : t));
    if (kindRef.current === 'preview' && audioRef.current) {
      try {
        audioRef.current.currentTime = clamped;
      } catch {
        /* seek before metadata — ignore */
      }
    } else if (kindRef.current === 'karaoke') {
      karaokeRef.current = { base: clamped, startedAt: performance.now() };
    }
    lastTimeRef.current = clamped;
    setTime(clamped);
    setEnded(false);
  }, []);

  // Reset playback state when the selected track changes.
  useEffect(() => {
    stop();
  }, [track?.id, stop]);

  // Final cleanup.
  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      audioRef.current?.pause();
    },
    []
  );

  return { playing, time, duration, kind, ended, play, pause, toggle, stop, seek };
}
