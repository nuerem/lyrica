import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;

const base: SVGProps<SVGSVGElement> = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

export const PlayIcon = (p: P) => (
  <svg {...base} fill="currentColor" stroke="none" {...p}>
    <path d="M8 5.5v13l11-6.5z" />
  </svg>
);

export const PauseIcon = (p: P) => (
  <svg {...base} fill="currentColor" stroke="none" {...p}>
    <rect x="6" y="5" width="4.5" height="14" rx="1.4" />
    <rect x="13.5" y="5" width="4.5" height="14" rx="1.4" />
  </svg>
);

export const BackIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

export const CloseIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const SearchIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </svg>
);

export const HeartIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <svg {...base} fill={filled ? 'currentColor' : 'none'} {...p}>
    <path d="M12 20.3C6.4 16.6 3 13.4 3 9.9 3 7.2 5.1 5 7.8 5c1.7 0 3.2.9 4.2 2.3C13 5.9 14.5 5 16.2 5 18.9 5 21 7.2 21 9.9c0 3.5-3.4 6.7-9 10.4z" />
  </svg>
);

export const ShareIcon = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="6" cy="12" r="2.6" />
    <circle cx="17.5" cy="5.5" r="2.6" />
    <circle cx="17.5" cy="18.5" r="2.6" />
    <path d="M8.3 10.8l6.9-4M8.3 13.2l6.9 4" />
  </svg>
);

export const TvIcon = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3" y="5" width="18" height="12" rx="2" />
    <path d="M9 21h6" />
  </svg>
);

export const StepBackIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M17 6l-6 6 6 6" />
    <path d="M11 6l-6 6 6 6" />
  </svg>
);

export const StepFwdIcon = (p: P) => (
  <svg {...base} {...p}>
    <path d="M7 6l6 6-6 6" />
    <path d="M13 6l6 6-6 6" />
  </svg>
);

export const LogoMark = (p: P) => (
  <svg width={34} height={34} viewBox="0 0 48 48" fill="none" aria-hidden="true" {...p}>
    <defs>
      <linearGradient id="lyrica-lg" x1="10" y1="10" x2="38" y2="38" gradientUnits="userSpaceOnUse">
        <stop stopColor="var(--accent)" />
        <stop offset="1" stopColor="var(--accent-2)" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="44" height="44" rx="12" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.14)" />
    <rect x="12" y="14" width="14" height="3" rx="1.5" fill="url(#lyrica-lg)" opacity="0.85" />
    <rect x="12" y="21" width="10" height="3" rx="1.5" fill="url(#lyrica-lg)" opacity="0.55" />
    <path d="M24 17.5l12 8.5-12 8.5z" fill="url(#lyrica-lg)" />
  </svg>
);
