import { cx } from '../lib/cx';
import type { ThemeName } from '../types';
import { LogoMark, TvIcon } from './icons';

export const THEMES: Array<{ id: ThemeName; label: string }> = [
  { id: 'obsidian', label: 'Obsidian' },
  { id: 'indigo', label: 'Midnight Indigo' },
  { id: 'crimson', label: 'Crimson Vinyl' },
  { id: 'paper', label: 'Paper Light' },
];

interface HeaderProps {
  theme: ThemeName;
  onTheme: (t: ThemeName) => void;
  tv: boolean;
  onTv: (v: boolean) => void;
}

export function Header({ theme, onTheme, tv, onTv }: HeaderProps) {
  return (
    <header className="site-header">
      <button className="brand-btn" onClick={() => window.scrollTo({ top: 0 })} aria-label="Lyrica">
        <LogoMark />
        <span className="brand-word">Lyrica</span>
      </button>
      <div className="header-actions">
        <div className="theme-dots" role="group" aria-label="Color theme">
          {THEMES.map((t) => (
            <button
              key={t.id}
              className={cx('theme-dot', `dot-${t.id}`, theme === t.id && 'on')}
              onClick={() => onTheme(t.id)}
              aria-pressed={theme === t.id}
              aria-label={`${t.label} theme`}
              title={t.label}
            />
          ))}
        </div>
        <button
          className={cx('tv-toggle', tv && 'on')}
          onClick={() => onTv(!tv)}
          aria-pressed={tv}
          aria-label="Toggle TV Mode"
        >
          <TvIcon />
          <span>TV Mode</span>
        </button>
      </div>
    </header>
  );
}
