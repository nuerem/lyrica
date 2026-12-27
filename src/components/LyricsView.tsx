import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { cx } from '../lib/cx';
import { fallbackPalette, paletteFromArtwork } from '../lib/color';
import { fmtTime } from '../lib/lrc';
import type { PlayerApi } from '../hooks/usePlayer';
import type { LrcLine } from '../lib/lrc';
import type { FontSize, Lyrics, Mode, Palette, ThemeName, Track } from '../types';
import { Backdrop } from './Backdrop';
import { PlayerCapsule } from './PlayerCapsule';
import { PlainLyrics } from './PlainLyrics';
import { SyncedLyrics } from './SyncedLyrics';
import {
  BackIcon,
  HeartIcon,
  PauseIcon,
  PlayIcon,
  ShareIcon,
  TvIcon,
} from './icons';

interface LyricsViewProps {
  track: Track;
  lyrics: { status: 'loading' | 'ready' | 'none'; data: Lyrics | null };
  lines: LrcLine[];
  activeIdx: number;
  player: PlayerApi;
  mode: Mode;
  onMode: (m: Mode) => void;
  size: FontSize;
  onSize: (s: FontSize) => void;
  tv: boolean;
  onTv: (v: boolean) => void;
  fav: boolean;
  onToggleFav: () => void;
  onShare: () => void;
  onExport: (kind: 'lrc' | 'txt') => void;
  onBack: () => void;
  onRetry: () => void;
  onClosePlayer: () => void;
  offsetMs: number;
  onOffset: (v: number) => void;
  hasSynced: boolean;
  plainText: string | null;
  seekToLine: (time: number) => void;
  stepLine: (d: 1 | -1) => void;
}

function LoadingLines({ center = false }: { center?: boolean }) {
  const widths = [86, 64, 92, 50, 78, 70, 40];
  return (
    <div className={cx('loading-lines', center && 'center')} aria-label="Loading lyrics">
      {widths.map((w, i) => (
        <div key={i} className="loading-line" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}

function EmptyCard({
  instrumental,
  onRetry,
  center = false,
}: {
  instrumental?: boolean;
  onRetry: () => void;
  center?: boolean;
}) {
  return (
    <div className={cx('state-card lyrics-empty', center && 'center')}>
      <strong>{instrumental ? 'Instrumental track' : 'No lyrics found'}</strong>
      <span>
        {instrumental
          ? 'This one has no words — enjoy the music.'
          : 'We could not find lyrics for this song on LRCLIB or lyrics.ovh.'}
      </span>
      <button className="chip chip-accent" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

export function LyricsView({
  track,
  lyrics,
  lines,
  activeIdx,
  player,
  mode,
  onMode,
  size,
  onSize,
  tv,
  onTv,
  fav,
  onToggleFav,
  onShare,
  onExport,
  onBack,
  onRetry,
  onClosePlayer,
  offsetMs,
  onOffset,
  hasSynced,
  plainText,
  seekToLine,
  stepLine,
}: LyricsViewProps) {
  const seed = `${track.trackName} ${track.artistName}`;
  const [palette, setPalette] = useState<Palette>(() => fallbackPalette(seed));
  const [chromeVisible, setChromeVisible] = useState(true);

  // Extract the cover-art palette for the animated mesh gradient.
  useEffect(() => {
    let alive = true;
    const url = track.artwork;
    if (url) {
      paletteFromArtwork(url, seed).then((p) => {
        if (alive) setPalette(p);
      });
    } else {
      setPalette(fallbackPalette(seed));
    }
    return () => {
      alive = false;
    };
  }, [track.id, seed]);

  // Cinema mode: auto-hide chrome after a few idle seconds.
  useEffect(() => {
    if (mode !== 'cinema') {
      setChromeVisible(true);
      return;
    }
    let timer = 0;
    const wake = () => {
      setChromeVisible(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setChromeVisible(false), 3800);
    };
    wake();
    window.addEventListener('keydown', wake);
    window.addEventListener('pointermove', wake);
    window.addEventListener('pointerdown', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', wake);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
    };
  }, [mode]);

  // Focus the primary action on open — TV/D-pad friendly.
  useEffect(() => {
    const t = window.setTimeout(() => {
      document.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    }, 160);
    return () => window.clearTimeout(t);
  }, []);

  const paletteStyle = {
    '--pal-a': palette.a,
    '--pal-b': palette.b,
    '--pal-c': palette.c,
    '--pal-glow': palette.glow,
  } as CSSProperties;

  const loading = lyrics.status === 'loading';
  const empty = lyrics.status === 'none';
  const synced = !loading && !empty && lyrics.data?.synced;

  const progressPct = player.duration ? Math.min(100, (player.time / player.duration) * 100) : 0;

  return (
    <div className={cx('lyrics-root', `mode-${mode}`)} style={paletteStyle}>
      <Backdrop artwork={track.artwork} palette={palette} />

      {mode === 'cinema' && (
        <div className="cinema-progress" aria-hidden="true">
          <div className="cinema-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
      )}

      <header className={cx('lyr-topbar', mode === 'cinema' && !chromeVisible && 'chrome-hidden')}>
        <button className="icon-btn" onClick={onBack} aria-label="Back to search">
          <BackIcon />
        </button>
        <div className="lyr-titles">
          <div className="lyr-t1">{track.trackName}</div>
          <div className="lyr-t2">{track.artistName}</div>
        </div>
        <div className="mode-switch" role="group" aria-label="Layout mode">
          {(
            [
              ['stage', 'Stage'],
              ['cinema', 'Cinema'],
              ['reading', 'Reading'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              className={cx('mode-btn', mode === m && 'on')}
              aria-pressed={mode === m}
              onClick={() => onMode(m)}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === 'reading' && (
          <div className="size-switch" role="group" aria-label="Lyric text size">
            {(['s', 'm', 'l', 'xl'] as const).map((s) => (
              <button
                key={s}
                className={cx('size-btn mono', size === s && 'on')}
                aria-pressed={size === s}
                onClick={() => onSize(s)}
              >
                {s.toUpperCase()}
              </button>
            ))}
          </div>
        )}
        <div className="lyr-actions">
          <button
            className={cx('icon-btn', fav && 'fav-on')}
            onClick={onToggleFav}
            aria-label={fav ? 'Remove from your library' : 'Save to your library'}
            aria-pressed={fav}
          >
            <HeartIcon filled={fav} />
          </button>
          <button className="icon-btn" onClick={onShare} aria-label="Share or copy lyrics">
            <ShareIcon />
          </button>
          <button
            className="chip chip-ghost mono"
            onClick={() => onExport('lrc')}
            disabled={!lyrics.data?.synced}
            aria-label="Download synced lyrics as .lrc"
          >
            .lrc
          </button>
          <button
            className="chip chip-ghost mono"
            onClick={() => onExport('txt')}
            disabled={!plainText}
            aria-label="Download lyrics as .txt"
          >
            .txt
          </button>
          <button
            className={cx('tv-toggle', tv && 'on')}
            onClick={() => onTv(!tv)}
            aria-pressed={tv}
            aria-label="Toggle TV Mode"
          >
            <TvIcon />
            <span>TV</span>
          </button>
        </div>
      </header>

      {mode === 'stage' && (
        <div className="stage">
          <aside className="stage-side">
            <div className="cover-wrap">
              {track.artwork ? (
                <img
                  className="cover"
                  src={track.artwork}
                  alt={`Cover art for ${track.albumName ?? track.trackName}`}
                />
              ) : (
                <div className="cover cover-fallback" aria-hidden="true">♪</div>
              )}
            </div>
            <div className="stage-info">
              <h1 className="track-title">{track.trackName}</h1>
              <div className="track-artist">{track.artistName}</div>
              <div className="track-meta mono">
                {track.albumName ? <span>{track.albumName}</span> : null}
                {track.duration ? <span>{fmtTime(track.duration)}</span> : null}
                {lyrics.data ? <span className="src-tag">lyrics via {lyrics.data.source}</span> : null}
              </div>
              <div className="stage-actions">
                <button
                  className="big-play"
                  data-autofocus
                  onClick={player.toggle}
                  aria-label={player.playing ? 'Pause' : 'Play'}
                >
                  {player.playing ? (
                    <PauseIcon width={22} height={22} />
                  ) : (
                    <PlayIcon width={22} height={22} />
                  )}
                  <span>{player.playing ? 'Pause' : 'Play'}</span>
                  <span className="badge badge-inplay">
                    {track.previewUrl ? 'PREVIEW' : 'SING-ALONG'}
                  </span>
                </button>
              </div>
              <div className="stage-note">
                Audio loads only when you press play —{' '}
                {track.previewUrl
                  ? '30-second preview via iTunes.'
                  : 'no preview available, so Play starts a sing-along timer that still drives the synced lyrics.'}
              </div>
            </div>
          </aside>
          <section className="stage-lyrics" aria-label="Lyrics">
            {loading && <LoadingLines />}
            {empty && <EmptyCard instrumental={track.instrumental} onRetry={onRetry} />}
            {synced && (
              <SyncedLyrics
                lines={lines}
                activeIdx={activeIdx}
                playing={player.playing}
                variant="stage"
                onSeek={seekToLine}
              />
            )}
            {!loading && !empty && !synced && plainText && (
              <PlainLyrics text={plainText} variant="stage" />
            )}
          </section>
        </div>
      )}

      {mode === 'cinema' && (
        <div className="cinema-stage">
          {loading && <LoadingLines center />}
          {empty && <EmptyCard instrumental={track.instrumental} onRetry={onRetry} center />}
          {synced && (
            <SyncedLyrics
              lines={lines}
              activeIdx={activeIdx}
              playing={player.playing}
              variant="cinema"
              onSeek={seekToLine}
            />
          )}
          {!loading && !empty && !synced && plainText && <PlainLyrics text={plainText} variant="cinema" />}
        </div>
      )}

      {mode === 'reading' && (
        <div className="reading-wrap">
          {loading && <LoadingLines />}
          {empty && <EmptyCard instrumental={track.instrumental} onRetry={onRetry} />}
          {!loading && !empty && plainText && <PlainLyrics text={plainText} variant="reading" />}
        </div>
      )}

      <PlayerCapsule
        track={track}
        player={player}
        hasSynced={hasSynced}
        offsetMs={offsetMs}
        onOffset={onOffset}
        onStep={stepLine}
        onClose={onClosePlayer}
        hidden={mode === 'cinema' && !chromeVisible}
      />
    </div>
  );
}
