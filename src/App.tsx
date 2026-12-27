import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FontSize, Lyrics, Mode, ThemeName, Track, View } from './types';
import { KEYS, saveJSON, useStored } from './lib/storage';
import { getLyrics, searchAll } from './lib/api';
import { activeIndexFor, lrcToPlain, parseLrc } from './lib/lrc';
import type { LrcLine } from './lib/lrc';
import { moveFocus } from './lib/focus';
import type { Dir } from './lib/focus';
import { useDebouncedValue } from './hooks/useDebounce';
import { usePlayer } from './hooks/usePlayer';
import { useWakeLock } from './hooks/useWakeLock';
import { Header } from './components/Header';
import { SearchBar } from './components/SearchBar';
import { ResultCard } from './components/ResultCard';
import { RecentAndFavorites, SuggestionChips } from './components/HomeLists';
import { LyricsView } from './components/LyricsView';
import { PlayerCapsule } from './components/PlayerCapsule';
import { Toast } from './components/Toast';

export default function App() {
  const [view, setView] = useState<View>('home');
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 400);
  const [flushTick, setFlushTick] = useState(0);
  const [results, setResults] = useState<Track[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [track, setTrack] = useState<Track | null>(null);
  const [lyrics, setLyrics] = useState<{ status: 'loading' | 'ready' | 'none'; data: Lyrics | null }>(
    { status: 'loading', data: null }
  );

  const [theme, setTheme] = useStored<ThemeName>(KEYS.theme, 'obsidian');
  const [mode, setMode] = useStored<Mode>(KEYS.mode, 'stage');
  const [size, setSize] = useStored<FontSize>(KEYS.size, 'm');
  const [tv, setTv] = useStored<boolean>(KEYS.tv, false);
  const [offsetMs, setOffsetMs] = useStored<number>(KEYS.offset, 0);
  const [recent, setRecent] = useStored<Track[]>(KEYS.recent, []);
  const [favs, setFavs] = useStored<Track[]>(KEYS.favs, []);
  const [recentQueries, setRecentQueries] = useStored<string[]>(KEYS.queries, []);

  const [toast, setToast] = useState<string | null>(null);
  const [showTvSuggest, setShowTvSuggest] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const searchRef = useRef<HTMLInputElement>(null);
  const reqId = useRef(0);
  const toastTimer = useRef(0);
  const queryRef = useRef(query);
  queryRef.current = query;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const player = usePlayer(track, track?.duration || 240, showToast);

  // Persisted presentation state → data attributes on <html>.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    if (tv) document.documentElement.dataset.tv = 'on';
    else delete document.documentElement.dataset.tv;
  }, [tv]);
  useEffect(() => {
    document.documentElement.dataset.size = size;
  }, [size]);

  // Wake Lock while actively reading/singing along in Cinema/TV.
  useWakeLock(view === 'lyrics' && (mode === 'cinema' || tv));

  useEffect(() => {
    document.title =
      track && view === 'lyrics'
        ? `${track.trackName} · ${track.artistName} — Lyrica`
        : 'Lyrica — Lyrics, first.';
  }, [track, view]);

  // Deep-focus support for the PWA shortcut (?focus=search).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('focus')) {
      window.setTimeout(() => searchRef.current?.focus(), 120);
    }
  }, []);

  // Debounced + flushable search.
  useEffect(() => {
    const q = queryRef.current.trim();
    if (q.length < 2) {
      setResults(null);
      setSearching(false);
      setSearchError(null);
      return;
    }
    const ctrl = new AbortController();
    const id = ++reqId.current;
    setSearching(true);
    setSearchError(null);
    searchAll(q, ctrl.signal)
      .then((rs) => {
        if (id !== reqId.current) return;
        setResults(rs);
        if (rs.length > 0) {
          setRecentQueries((list) => [q, ...list.filter((x) => x !== q)].slice(0, 8));
        }
      })
      .catch(() => {
        if (id === reqId.current) {
          setSearchError('Search hit a snag — check your connection and try again.');
        }
      })
      .finally(() => {
        if (id === reqId.current) setSearching(false);
      });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQuery, flushTick]);

  // Lyrics resolution for the selected track — fires immediately on selection.
  useEffect(() => {
    if (!track) return;
    let alive = true;
    setLyrics({ status: 'loading', data: null });
    getLyrics(track)
      .then((l) => {
        if (!alive) return;
        setLyrics(l.synced || l.plain ? { status: 'ready', data: l } : { status: 'none', data: l });
      })
      .catch(() => {
        if (alive) setLyrics({ status: 'none', data: null });
      });
    return () => {
      alive = false;
    };
  }, [track, reloadTick]);

  const openTrack = useCallback((t: Track) => {
    setTrack(t);
    setView('lyrics');
    window.scrollTo({ top: 0 });
    setRecent((list) => {
      const lite: Track = { ...t, syncedLyrics: null, plainLyrics: null };
      return [lite, ...list.filter((x) => x.id !== t.id)].slice(0, 12);
    });
  }, []);

  const retryLyrics = useCallback(() => setReloadTick((x) => x + 1), []);

  const isFav = useCallback((t: Track | null) => !!t && favs.some((f) => f.id === t.id), [favs]);

  const toggleFav = useCallback(
    (t: Track) => {
      setFavs((list) => {
        if (list.some((f) => f.id === t.id)) {
          showToast('Removed from your library');
          return list.filter((f) => f.id !== t.id);
        }
        const lite: Track = { ...t, syncedLyrics: null, plainLyrics: null };
        showToast('Saved to your library');
        return [lite, ...list].slice(0, 60);
      });
    },
    [showToast]
  );

  const lines = useMemo<LrcLine[]>(
    () => (lyrics.data?.synced ? parseLrc(lyrics.data.synced) : []),
    [lyrics.data]
  );
  const offsetSec = offsetMs / 1000;
  const activeIdx = useMemo(
    () => (lines.length ? activeIndexFor(lines, player.time, offsetSec) : -1),
    [lines, player.time, offsetSec]
  );

  const plainText = useMemo(() => {
    if (lyrics.data?.plain) return lyrics.data.plain;
    if (lyrics.data?.synced) return lrcToPlain(lyrics.data.synced);
    return null;
  }, [lyrics.data]);

  const seekToLineTime = useCallback(
    (time: number) => {
      player.seek(Math.max(0, time + offsetSec));
    },
    [player, offsetSec]
  );

  const stepLine = useCallback(
    (dir: 1 | -1) => {
      if (!lines.length) return;
      const t = player.time - offsetSec;
      if (dir === 1) {
        const next = lines.find((l) => l.time > t + 0.3);
        if (next) player.seek(Math.max(0, next.time + offsetSec));
      } else {
        let prev: LrcLine | null = null;
        for (const l of lines) {
          if (l.time < t - 0.8) prev = l;
          else break;
        }
        player.seek(Math.max(0, (prev ? prev.time : 0) + offsetSec));
      }
    },
    [lines, player, offsetSec]
  );

  const closePlayer = useCallback(() => {
    player.stop();
    setTrack(null);
    setView('home');
  }, [player]);

  const shareLyrics = useCallback(async () => {
    if (!track) return;
    if (!plainText) {
      showToast('No lyrics to share yet');
      return;
    }
    const title = `${track.trackName} — ${track.artistName}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, text: `${title}\n\n${plainText.slice(0, 1200)}` });
        return;
      } catch {
        return; // user cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(`${title}\n\n${plainText}`);
      showToast('Lyrics copied to clipboard');
    } catch {
      showToast('Could not copy on this browser');
    }
  }, [track, plainText, showToast]);

  const exportLyrics = useCallback(
    (kind: 'lrc' | 'txt') => {
      if (!track) return;
      const content = kind === 'lrc' ? lyrics.data?.synced ?? null : plainText;
      if (!content) {
        showToast(kind === 'lrc' ? 'No synced (.lrc) version for this song' : 'No lyrics to export');
        return;
      }
      const safe = (s: string) =>
        s.replace(/[\\/:*?"<>|]+/g, '').slice(0, 80).trim() || 'lyrica';
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safe(track.artistName)} - ${safe(track.trackName)}.${kind}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast(`Saved .${kind} file`);
    },
    [track, lyrics.data, plainText, showToast]
  );

  const focusSearch = useCallback(() => {
    setView('home');
    window.setTimeout(() => {
      searchRef.current?.focus();
      searchRef.current?.select();
    }, 60);
  }, []);

  // ---- Global keyboard / TV remote handling ----
  const stepLineRef = useRef(stepLine);
  stepLineRef.current = stepLine;

  const keyState = useRef({ player, track, offsetSec });
  keyState.current = { player, track, offsetSec };

  useEffect(() => {
    const isTextField = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.tagName === 'TEXTAREA') return true;
      if (el.tagName === 'INPUT') {
        const type = (el as HTMLInputElement).type;
        return !['range', 'checkbox', 'radio', 'button', 'submit'].includes(type);
      }
      return false;
    };

    const onKey = (e: KeyboardEvent) => {
      const s = keyState.current;
      const el = e.target instanceof HTMLElement ? e.target : null;

      if (isTextField(el)) {
        if (e.key === 'Escape') el?.blur();
        // D-pad up/down on a TV remote should leave the text field and let
        // spatial navigation take over (desktop typing is unaffected).
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && el?.tagName === 'INPUT') {
          e.preventDefault();
          el.blur();
          moveFocus(e.key === 'ArrowDown' ? 'down' : 'up', document.getElementById('app-root'));
        }
        return; // let the caret/search input behave natively
      }
      if (el instanceof HTMLInputElement && el.type === 'range' && e.key.startsWith('Arrow')) {
        return; // let the slider adjust
      }

      if (e.key === '/') {
        e.preventDefault();
        focusSearch();
        return;
      }

      switch (e.key) {
        case 'ArrowUp':
        case 'ArrowDown':
        case 'ArrowLeft':
        case 'ArrowRight': {
          e.preventDefault();
          const dir: Dir =
            e.key === 'ArrowUp'
              ? 'up'
              : e.key === 'ArrowDown'
                ? 'down'
                : e.key === 'ArrowLeft'
                  ? 'left'
                  : 'right';
          moveFocus(dir, document.getElementById('app-root'));
          break;
        }
        case 'Enter': {
          if (el?.dataset?.lineTime !== undefined) {
            e.preventDefault();
            const time = Number(el.dataset.lineTime);
            s.player.seek(Math.max(0, time + s.offsetSec));
            if (!s.player.playing) s.player.play();
          }
          break;
        }
        case ' ':
        case 'Spacebar': {
          if ((document.activeElement ?? document.body) === document.body && s.track) {
            e.preventDefault();
            s.player.toggle();
          }
          break;
        }
        case 'Escape':
        case 'Backspace': {
          const onBody = !el || el === document.body;
          if (s.track && (e.key === 'Escape' || (e.key === 'Backspace' && onBody))) {
            // Back out of the lyrics view first; if already home, leave the player.
            const lyricsOpen = document.querySelector('.lyrics-root') !== null;
            if (lyricsOpen) {
              e.preventDefault();
              setView('home');
            }
          }
          break;
        }
        case 'MediaPlayPause': {
          if (s.track) {
            e.preventDefault();
            s.player.toggle();
          }
          break;
        }
        case 'MediaTrackNext': {
          if (s.track) {
            e.preventDefault();
            stepLineRef.current(1);
          }
          break;
        }
        case 'MediaTrackPrevious': {
          if (s.track) {
            e.preventDefault();
            stepLineRef.current(-1);
          }
          break;
        }
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusSearch]);

  // Suggest TV Mode once, on wide 16:9-ish screens after keyboard input is detected.
  useEffect(() => {
    try {
      if (localStorage.getItem(KEYS.suggestTv) === '1') return;
    } catch {
      /* ignore */
    }
    const wide = window.innerWidth >= 1280 && window.innerWidth / window.innerHeight >= 1.45;
    if (!wide) return;
    const onKey = () => {
      setShowTvSuggest(true);
      window.removeEventListener('keydown', onKey);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const dismissTvSuggest = useCallback(() => {
    saveJSON(KEYS.suggestTv, 1);
    setShowTvSuggest(false);
  }, []);

  const showHomeLists = !searching && results == null && query.trim().length < 2;

  return (
    <div className="app-root" id="app-root">
      <div className="ambient" aria-hidden="true" />

      {view === 'home' && (
        <>
          <Header theme={theme} onTheme={setTheme} tv={tv} onTv={setTv} />
          {showTvSuggest && (
            <div className="tv-suggest" role="status">
              <span>
                Big screen detected? Turn on <strong>TV Mode</strong> for a 10-foot UI with D-pad
                navigation.
              </span>
              <div className="tv-suggest-actions">
                <button
                  className="chip chip-accent"
                  onClick={() => {
                    setTv(true);
                    dismissTvSuggest();
                  }}
                >
                  Enable TV Mode
                </button>
                <button className="chip chip-ghost" onClick={dismissTvSuggest}>
                  Not now
                </button>
              </div>
            </div>
          )}
          <main className="home-main">
            <section className="hero">
              <h1 className="brand">
                Lyrica<span className="brand-dot">.</span>
              </h1>
              <p className="tagline">
                Lyrics, first. Search any song — the words take the stage instantly. Nothing
                autoplays until you press play.
              </p>
              <SearchBar
                ref={searchRef}
                query={query}
                onQuery={setQuery}
                onSubmit={() => setFlushTick((x) => x + 1)}
              />
              <SuggestionChips onPick={setQuery} />
            </section>

            {showHomeLists && (
              <RecentAndFavorites
                recent={recent}
                favs={favs}
                recentQueries={recentQueries}
                onOpen={openTrack}
                onClearRecent={() => setRecent([])}
                onPickQuery={setQuery}
              />
            )}

            {searching && results == null && (
              <section className="results" aria-hidden="true">
                {Array.from({ length: 8 }, (_, i) => (
                  <div key={i} className="skeleton-card" />
                ))}
              </section>
            )}

            {searchError && (
              <div className="state-card">
                {searchError}
                <div className="state-actions">
                  <button className="chip chip-accent" onClick={() => setFlushTick((x) => x + 1)}>
                    Retry
                  </button>
                </div>
              </div>
            )}

            {results != null && (
              <section className="results-section" aria-label="Search results">
                <h2 className="results-title">
                  {results.length} match{results.length === 1 ? '' : 'es'} for “{query.trim()}”
                </h2>
                {results.length === 0 ? (
                  <div className="state-card">
                    No lyrics found for “{query.trim()}”. Try{' '}
                    <strong>artist + song title</strong>, or check the spelling.
                  </div>
                ) : (
                  <div className="results">
                    {results.map((t) => (
                      <ResultCard key={t.id} track={t} onOpen={openTrack} />
                    ))}
                  </div>
                )}
              </section>
            )}
          </main>
          <footer className="home-footer mono">
            Lyrics · LRCLIB &nbsp;·&nbsp; Artwork &amp; previews · iTunes Search API &nbsp;·&nbsp;
            Fallback · lyrics.ovh
          </footer>
        </>
      )}

      {view === 'lyrics' && track && (
        <LyricsView
          track={track}
          lyrics={lyrics}
          lines={lines}
          activeIdx={activeIdx}
          player={player}
          mode={mode}
          onMode={setMode}
          size={size}
          onSize={setSize}
          tv={tv}
          onTv={setTv}
          fav={isFav(track)}
          onToggleFav={() => toggleFav(track)}
          onShare={shareLyrics}
          onExport={exportLyrics}
          onBack={() => setView('home')}
          onRetry={retryLyrics}
          onClosePlayer={closePlayer}
          offsetMs={offsetMs}
          onOffset={setOffsetMs}
          hasSynced={lines.length > 0}
          plainText={plainText}
          seekToLine={seekToLineTime}
          stepLine={stepLine}
        />
      )}

      {view === 'home' && track && (
        <PlayerCapsule
          track={track}
          player={player}
          hasSynced={lines.length > 0}
          offsetMs={offsetMs}
          onOffset={setOffsetMs}
          onStep={stepLine}
          onClose={closePlayer}
        />
      )}

      <Toast msg={toast} />
    </div>
  );
}
