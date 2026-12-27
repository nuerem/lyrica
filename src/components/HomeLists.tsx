import type { Track } from '../types';

const SUGGESTIONS = [
  'Bohemian Rhapsody Queen',
  'Billie Jean Michael Jackson',
  'Take On Me a-ha',
  'Paint It Black Rolling Stones',
  'Hotel California Eagles',
  'As It Was Harry Styles',
];

export function SuggestionChips({ onPick }: { onPick: (q: string) => void }) {
  return (
    <div className="suggestion-row" aria-label="Suggestions to try">
      <span className="suggestion-label mono">try</span>
      {SUGGESTIONS.map((s) => (
        <button key={s} className="chip chip-ghost" onClick={() => onPick(s)}>
          {s}
        </button>
      ))}
    </div>
  );
}

interface HomeListsProps {
  recent: Track[];
  favs: Track[];
  recentQueries: string[];
  onOpen: (t: Track) => void;
  onClearRecent: () => void;
  onPickQuery: (q: string) => void;
}

export function RecentAndFavorites({
  recent,
  favs,
  recentQueries,
  onOpen,
  onClearRecent,
  onPickQuery,
}: HomeListsProps) {
  const nothing = recent.length === 0 && favs.length === 0 && recentQueries.length === 0;
  if (nothing) {
    return (
      <div className="state-card welcome-card">
        <strong>Welcome to Lyrica.</strong> Search above, tap a result — the lyrics take the stage
        instantly. Audio only loads when <em>you</em> press play.
        <span className="mono hint-line">/ search · ↑↓ browse · Enter open · Space play · Esc back</span>
      </div>
    );
  }

  return (
    <>
      {recentQueries.length > 0 && (
        <section className="shelf" aria-label="Recent searches">
          <div className="shelf-head">
            <h2>Recent searches</h2>
          </div>
          <div className="chip-row">
            {recentQueries.map((q) => (
              <button key={q} className="chip chip-ghost" onClick={() => onPickQuery(q)}>
                {q}
              </button>
            ))}
          </div>
        </section>
      )}
      {recent.length > 0 && (
        <section className="shelf" aria-label="Jump back in">
          <div className="shelf-head">
            <h2>Jump back in</h2>
            <button className="chip chip-ghost" onClick={onClearRecent}>
              Clear
            </button>
          </div>
          <div className="shelf-row">
            {recent.map((t) => (
              <button key={t.id} className="shelf-card" onClick={() => onOpen(t)}>
                {t.artwork ? (
                  <img src={t.artwork} alt="" loading="lazy" decoding="async" />
                ) : (
                  <span className="shelf-art-fallback">♪</span>
                )}
                <span className="shelf-title">{t.trackName}</span>
                <span className="shelf-artist">{t.artistName}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {favs.length > 0 && (
        <section className="shelf" aria-label="Your library">
          <div className="shelf-head">
            <h2>Your library</h2>
          </div>
          <div className="shelf-row">
            {favs.map((t) => (
              <button key={t.id} className="shelf-card" onClick={() => onOpen(t)}>
                {t.artwork ? (
                  <img src={t.artwork} alt="" loading="lazy" decoding="async" />
                ) : (
                  <span className="shelf-art-fallback">♥</span>
                )}
                <span className="shelf-title">{t.trackName}</span>
                <span className="shelf-artist">{t.artistName}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
