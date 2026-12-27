import { useMemo } from 'react';
import { cx } from '../lib/cx';

interface PlainLyricsProps {
  text: string;
  variant: 'stage' | 'reading' | 'cinema';
}

/** Editorial, distraction-free plain lyrics. */
export function PlainLyrics({ text, variant }: PlainLyricsProps) {
  const lines = useMemo(() => text.split(/\r?\n/), [text]);
  return (
    <div className={cx('plain', `plain-${variant}`)}>
      {lines.map((l, i) =>
        l.trim() ? (
          <p key={i} className="plain-line">
            {l}
          </p>
        ) : (
          <div key={i} className="plain-gap" aria-hidden="true" />
        )
      )}
    </div>
  );
}
