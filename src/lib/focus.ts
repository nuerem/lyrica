/**
 * Lightweight spatial (D-pad) navigation engine.
 * Moves DOM focus to the nearest visible focusable element in a direction,
 * scoring by primary-axis distance with a perpendicular penalty.
 */

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
  '[data-focusable]',
].join(', ');

export type Dir = 'up' | 'down' | 'left' | 'right';

export function moveFocus(dir: Dir, scope?: HTMLElement | null): void {
  const root: ParentNode = scope ?? document;
  const list = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(isNavigable);
  if (list.length === 0) return;

  const current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const inList = current && list.includes(current);
  const cr = inList ? current!.getBoundingClientRect() : null;
  const cx0 = cr ? cr.left + cr.width / 2 : window.innerWidth / 2;
  const cy0 = cr ? cr.top + cr.height / 2 : window.innerHeight / 2;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of list) {
    if (el === current) continue;
    const r = el.getBoundingClientRect();
    const dx = r.left + r.width / 2 - cx0;
    const dy = r.top + r.height / 2 - cy0;
    const main = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
    const cross = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
    if (main <= 6) continue; // must be genuinely in the requested direction
    const score = main + cross * cross * 0.35 + cross * 1.5;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  if (best) {
    best.focus();
    best.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

function isNavigable(el: HTMLElement): boolean {
  // Auto-hidden chrome (Cinema mode) is unreachable via D-pad.
  if (el.closest('.chrome-hidden, .capsule-hidden')) return false;
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  if (r.bottom < -60 || r.top > window.innerHeight + 60) return false;
  const st = window.getComputedStyle(el);
  return st.visibility !== 'hidden' && Number(st.opacity) > 0.05;
}
