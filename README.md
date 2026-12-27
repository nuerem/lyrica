# Lyrica — Lyrics, first.

A Spotify-web-inspired, **lyrics-first** player for phones, desktops, and TVs. Search a song and
the words take the stage instantly — **nothing autoplays and no audio is preloaded** until you
explicitly press Play.

![Lyrica](public/icons/icon-512.png)

## Highlights

- **Zero autoplay** — lyrics render full-screen the moment you pick a song. Audio (the 30-second
  iTunes preview) is only created on your explicit Play tap / Enter / Space. No preview? Play
  starts a silent *sing-along* timer that still drives synced highlighting.
- **Synced sing-along** — LRCLIB `syncedLyrics` with smooth auto-scroll, distance blur on inactive
  lines, spring-style active-line focus, click-a-line seeking, and a ±0.5 s timing-offset toggle
  (persisted). Plain lyrics fall back to an editorial reading layout.
- **Three layouts** (saved locally): **Stage** (cover + controls left, huge lyrics right),
  **Cinema** (centered ambient giant lyrics, auto-hiding chrome), **Reading** (distraction-free
  with S / M / L / XL font sizes).
- **Built for the 10-foot UI** — full D-pad/keyboard navigation with a glowing focus ring, media
  keys, TV overscan-safe padding, bigger targets, one-tap **TV Mode**, and a Wake Lock while you
  sing along in Cinema/TV.
- **Four themes** — Obsidian, Midnight Indigo, Crimson Vinyl, Paper Light.
- **Cover-art-aware ambience** — the backdrop mesh gradient is extracted from the album art
  (canvas sampling) with a deterministic gradient fallback.
- **Extras** — debounced search with `/` shortcut, recent searches & library (offline via
  `localStorage`), share/copy, `.lrc` / `.txt` export, installable PWA with offline service
  worker, responsive down to 360 px.

## APIs

| Purpose | Provider | Notes |
| --- | --- | --- |
| Lyrics (synced + plain) | [LRCLIB](https://lrclib.net) | `/api/search`, `/api/get/{id}`, `/api/get?…` · no key · app-id header · 429 backoff |
| Artwork + 30 s previews | iTunes Search API | `artworkUrl100` upgraded to 600 px · `previewUrl` only on Play |
| Plain-lyrics fallback | [lyrics.ovh](https://lyrics.ovh) | silent fallback, CORS/timeout-safe |

Lyric lookups are cached in `localStorage` for instant repeat searches.

## Development

```bash
npm install
npm run dev        # http://localhost:5173 (redirects to /lyrica/)
npm run build      # type-check + production build → dist/
npm run preview    # serve the production build
```

## Deployment (GitHub Pages)

`vite.config.ts` uses `base: '/lyrica/'`, so every asset resolves under
`https://<username>.github.io/lyrica/`.

`.github/workflows/deploy.yml` builds and deploys on every push to `main`.

**One-time setup:** in the repository, go to **Settings → Pages → Build and deployment → Source**
and select **GitHub Actions**. The next push (or a manual *Run workflow* on the Deploy workflow)
will publish the site.

## Licensing

Code: MIT. Inspired by (not copied from) [applemusic-like-lyrics](https://github.com/amll-dev/applemusic-like-lyrics),
[lirik](https://github.com/zcag/lirik), and [beautiful-lyrics](https://github.com/surfbryce/beautiful-lyrics) —
all custom CSS/React implementations. Lyrics are provided by LRCLIB / lyrics.ovh and belong to
their respective rights holders.
