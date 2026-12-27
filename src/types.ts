export interface Track {
  id: string;
  trackName: string;
  artistName: string;
  albumName?: string | null;
  /** Duration in seconds (may be null). */
  duration?: number | null;
  instrumental?: boolean;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  artwork?: string | null;
  previewUrl?: string | null;
  source: 'lrclib' | 'itunes' | 'lyricsovh';
}

export interface Lyrics {
  synced: string | null;
  plain: string | null;
  source: string;
}

export type View = 'home' | 'lyrics';
export type Mode = 'stage' | 'cinema' | 'reading';
export type ThemeName = 'obsidian' | 'indigo' | 'crimson' | 'paper';
export type FontSize = 's' | 'm' | 'l' | 'xl';

export interface Palette {
  a: string;
  b: string;
  c: string;
  glow: string;
}
