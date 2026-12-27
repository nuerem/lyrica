import type { CSSProperties } from 'react';
import { cx } from '../lib/cx';
import { fmtTime } from '../lib/lrc';
import type { PlayerApi } from '../hooks/usePlayer';
import type { Track } from '../types';
import { CloseIcon, PauseIcon, PlayIcon, StepBackIcon, StepFwdIcon } from './icons';

interface PlayerCapsuleProps {
  track: Track;
  player: PlayerApi;
  hasSynced: boolean;
  offsetMs: number;
  onOffset: (v: number) => void;
  onStep: (d: 1 | -1) => void;
  onClose: () => void;
  hidden?: boolean;
}

function offsetLabel(ms: number): string {
  if (ms === 0) return '0s';
  const sign = ms > 0 ? '+' : '−';
  const s = Math.abs(ms) / 1000;
  const txt = Number.isInteger(s) ? String(s) : s.toFixed(1);
  return `${sign}${txt}s`;
}

export function PlayerCapsule({
  track,
  player,
  hasSynced,
  offsetMs,
  onOffset,
  onStep,
  onClose,
  hidden,
}: PlayerCapsuleProps) {
  const dur = player.duration || track.duration || 240;
  const bump = (d: number) => onOffset(Math.max(-10000, Math.min(10000, offsetMs + d)));
  const pct = dur ? Math.min(100, (player.time / dur) * 100) : 0;

  const kindLabel =
    player.kind === 'karaoke'
      ? 'SING-ALONG'
      : player.kind === 'preview'
        ? 'PREVIEW · 30s'
        : track.previewUrl
          ? 'READY · PREVIEW'
          : 'READY · SING-ALONG';

  return (
    <div
      className={cx('capsule', hidden && 'capsule-hidden', player.playing && 'is-playing')}
      role="region"
      aria-label="Player"
    >
      {track.artwork ? (
        <img className="cap-art" src={track.artwork} alt="" />
      ) : (
        <span className="cap-art cap-art-fallback" aria-hidden="true">♪</span>
      )}
      <div className="cap-meta">
        <span className="cap-title">{track.trackName}</span>
        <span className="cap-sub mono">{kindLabel}</span>
      </div>
      <div className="cap-controls">
        {hasSynced && (
          <button className="icon-btn" onClick={() => onStep(-1)} aria-label="Previous lyric line">
            <StepBackIcon />
          </button>
        )}
        <button
          className="cap-play"
          onClick={player.toggle}
          aria-label={player.playing ? 'Pause' : 'Play'}
        >
          {player.playing ? <PauseIcon width={22} height={22} /> : <PlayIcon width={22} height={22} />}
        </button>
        {hasSynced && (
          <button className="icon-btn" onClick={() => onStep(1)} aria-label="Next lyric line">
            <StepFwdIcon />
          </button>
        )}
      </div>
      <input
        className="cap-range"
        type="range"
        min={0}
        max={Math.max(dur, 1)}
        step={0.25}
        value={Math.min(player.time, dur)}
        onChange={(e) => player.seek(Number(e.target.value))}
        aria-label="Seek within track"
        style={{ '--pct': `${pct}%` } as CSSProperties}
      />
      <span className="cap-time mono">
        {fmtTime(player.time)} / {fmtTime(dur)}
      </span>
      {hasSynced && (
        <div className="cap-offset" role="group" aria-label="Lyric timing offset">
          <button
            className="chip chip-ghost mono"
            onClick={() => bump(-500)}
            aria-label="Show lyrics half a second earlier"
          >
            −0.5s
          </button>
          <button
            className="chip chip-ghost mono cap-offset-now"
            onClick={() => onOffset(0)}
            aria-label={`Reset lyric offset, currently ${offsetLabel(offsetMs)}`}
            title="Reset lyric timing"
          >
            {offsetLabel(offsetMs)}
          </button>
          <button
            className="chip chip-ghost mono"
            onClick={() => bump(500)}
            aria-label="Show lyrics half a second later"
          >
            +0.5s
          </button>
        </div>
      )}
      <button className="icon-btn cap-close" onClick={onClose} aria-label="Close player and go home">
        <CloseIcon />
      </button>
    </div>
  );
}
