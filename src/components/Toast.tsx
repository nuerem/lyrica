import { cx } from '../lib/cx';

export function Toast({ msg }: { msg: string | null }) {
  return (
    <div className={cx('toast', !!msg && 'show')} role="status" aria-live="polite">
      {msg}
    </div>
  );
}
