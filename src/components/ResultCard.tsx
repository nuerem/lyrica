import { useMemo } from 'react';
import { cx, clip } from '../lib/cx';
import { hashHue } from '../lib/color';
import { fmtTime } from '../lib/lrc';
import type { Track } from '../types';

interface ResultCardProps {
  track: Track;
  onOpen: (t: Track) => void;
}

export function ResultCard({ track, onOpen }: ResultCardProps) {
  const hue = useMemo(() => hashHue(track.trackName + track.artistName), [track.trackName, track.artistName]);
  const initials = track.trackName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join('')
    .toUpperCase() || '♪';

  const badge = track.instrumental
    ? { cls: 'badge-inst', label: 'INSTRUMENTAL' }
    : track.syncedLyrics
      ? { cls: 'badge-synced', label: 'SYNCED' }
      : track.plainLyrics
        ? { cls: 'badge-plain', label: 'PLAIN' }
        : { cls: 'badge-web', label: 'FETCH' };

  return (
    <button
      className="result-card"
      onClick={() => onOpen(track)}
      aria-label={`${track.trackName} by ${track.artistName}${track.syncedLyrics ? ', synced lyrics' : ''}`}
    >
      <span className="art">
        {track.artwork ? (
          <img src={track.artwork} alt="" loading="lazy" decoding="async" />
        ) : (
          <span
            className="art-fallback"
            style={{
              background: `linear-gradient(135deg, hsla(${hue}, 58%, 42%, 1), hsla(${(hue + 60) % 360}, 62%, 28%, 1))`,
            }}
          >
            {initials}
          </span>
        )}
        <span className={cx('badge', badge.cls)}>{badge.label}</span>
      </span>
      <span className="rc-body">
        <span className="rc-title">{track.trackName}</span>
        <span className="rc-artist">{track.artistName}</span>
        <span className="rc-meta mono">
          {track.albumName ? clip(track.albumName, 28) : '—'}
          {track.duration ? ` · ${fmtTime(track.duration)}` : ''}
        </span>
      </span>
    </button>
  );
}
