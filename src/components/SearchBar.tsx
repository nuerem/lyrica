import { forwardRef } from 'react';
import { CloseIcon, SearchIcon } from './icons';

interface SearchBarProps {
  query: string;
  onQuery: (q: string) => void;
  onSubmit: () => void;
}

export const SearchBar = forwardRef<HTMLInputElement, SearchBarProps>(function SearchBar(
  { query, onQuery, onSubmit },
  ref
) {
  return (
    <div className="search-wrap">
      <SearchIcon className="search-icon" />
      <input
        ref={ref}
        className="search-input"
        type="search"
        inputMode="search"
        placeholder="Search any song — artist, title…"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onSubmit();
        }}
        aria-label="Search songs"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
      />
      {query ? (
        <button className="search-clear" onClick={() => onQuery('')} aria-label="Clear search">
          <CloseIcon width={16} height={16} />
        </button>
      ) : null}
      <kbd className="kbd" aria-hidden="true">/</kbd>
    </div>
  );
});
