import type { Palette } from '../types';

interface BackdropProps {
  artwork?: string | null;
  palette: Palette;
}

/** AMLL-style ambient backdrop: blurred cover art + drifting GPU mesh-gradient blobs. */
export function Backdrop({ artwork, palette }: BackdropProps) {
  return (
    <div className="backdrop" aria-hidden="true">
      {artwork ? <img className="backdrop-art" src={artwork} alt="" decoding="async" /> : null}
      <div className="blob blob-a" style={{ background: palette.a }} />
      <div className="blob blob-b" style={{ background: palette.b }} />
      <div className="blob blob-c" style={{ background: palette.c }} />
      <div className="backdrop-vignette" />
    </div>
  );
}
