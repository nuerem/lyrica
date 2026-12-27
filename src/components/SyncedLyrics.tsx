import { useCallback, useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { cx } from '../lib/cx';
import type { LrcLine } from '../lib/lrc';

interface SyncedLyricsProps {
  lines: LrcLine[];
  activeIdx: number;
  playing: boolean;
  variant: 'stage' | 'cinema';
  onSeek: (time: number) => void;
}

/**
 * Synced LRC view: distance-based blur/opacity, spring-y active line,
 * click-to-seek, auto-scroll that politely backs off while the user
 * scrolls or browses lines themselves.
 */
export function SyncedLyrics({ lines, activeIdx, playing, variant, onSeek }: SyncedLyricsProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef(new Map<number, HTMLDivElement>());
  const userScrollRef = useRef(false);
  const userTimer = useRef(0);

  const markUserScroll = useCallback(() => {
    userScrollRef.current = true;
    window.clearTimeout(userTimer.current);
    userTimer.current = window.setTimeout(() => {
      userScrollRef.current = false;
    }, 4000);
  }, []);

  useEffect(() => () => window.clearTimeout(userTimer.current), []);

  // Resume following once playback restarts.
  useEffect(() => {
    if (playing) userScrollRef.current = false;
  }, [playing]);

  // Follow the active line.
  useEffect(() => {
    if (!playing || userScrollRef.current) return;
    const sc = scrollRef.current;
    if (sc && sc.contains(document.activeElement)) return; // user is browsing lines
    const el = lineRefs.current.get(activeIdx);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [activeIdx, playing]);

  return (
    <div
      className={cx('synced', `synced-${variant}`)}
      ref={scrollRef}
      onWheel={markUserScroll}
      onTouchMove={markUserScroll}
    >
      <div className="synced-spacer" aria-hidden="true" />
      {lines.map((l, i) => {
        const d = Math.min(Math.abs(i - activeIdx), 5);
        return (
          <div
            key={`${i}-${l.time}`}
            ref={(el) => {
              if (el) lineRefs.current.set(i, el);
              else lineRefs.current.delete(i);
            }}
            role="button"
            tabIndex={-1}
            data-focusable
            data-line-time={l.time}
            className={cx('line', i === activeIdx && 'active', i < activeIdx && 'past')}
            style={{ '--d': d } as CSSProperties}
            onClick={() => {
              userScrollRef.current = false;
              onSeek(l.time);
            }}
            aria-current={i === activeIdx || undefined}
            aria-label={l.text ? `Seek to: ${l.text}` : 'Instrumental pause'}
          >
            {l.text || '♪'}
          </div>
        );
      })}
      <div className="synced-spacer" aria-hidden="true" />
    </div>
  );
}
