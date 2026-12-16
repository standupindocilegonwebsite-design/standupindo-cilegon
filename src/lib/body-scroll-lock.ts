const activeLocks = new Set<symbol>();
let previousOverflow: string | null = null;

export function acquireBodyScrollLock(): () => void {
  if (typeof document === 'undefined') return () => {};

  if (activeLocks.size === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }

  const lockToken = Symbol('body-scroll-lock');
  activeLocks.add(lockToken);

  return () => {
    if (!activeLocks.delete(lockToken)) return;
    if (activeLocks.size > 0) return;

    document.body.style.overflow = previousOverflow ?? '';
    previousOverflow = null;
  };
}
