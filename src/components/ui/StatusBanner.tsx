import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';

export type StatusBannerVariant = 'success' | 'error' | 'warning' | 'info';

const VARIANT_STYLES: Record<StatusBannerVariant, { title: string; className: string; icon: typeof CheckCircle2 }> = {
  success: {
    title: 'Berhasil',
    className: 'border-emerald-200 bg-white text-emerald-950 ring-emerald-100',
    icon: CheckCircle2,
  },
  error: {
    title: 'Tidak berhasil',
    className: 'border-rose-200 bg-white text-rose-950 ring-rose-100',
    icon: AlertCircle,
  },
  warning: {
    title: 'Perhatian',
    className: 'border-amber-200 bg-white text-amber-950 ring-amber-100',
    icon: TriangleAlert,
  },
  info: {
    title: 'Informasi',
    className: 'border-blue-200 bg-white text-blue-950 ring-blue-100',
    icon: Info,
  },
};

interface StatusBannerProps {
  message: string;
  variant: StatusBannerVariant;
  onDismiss: () => void;
  className?: string;
  floating?: boolean;
}

export function StatusBanner({ message, variant, onDismiss, className = '', floating = false }: StatusBannerProps) {
  const [visible, setVisible] = useState(false);
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exitDirection, setExitDirection] = useState<-1 | 1 | null>(null);
  const [exitDistance, setExitDistance] = useState(0);
  const dismissTimer = useRef<number | null>(null);
  const dismissCallback = useRef(onDismiss);
  const pointerStart = useRef<{ pointerId: number; x: number; y: number; startedAt: number } | null>(null);
  dismissCallback.current = onDismiss;

  const dismiss = useCallback((delay = 180) => {
    setVisible(false);
    if (dismissTimer.current !== null) window.clearTimeout(dismissTimer.current);
    dismissTimer.current = window.setTimeout(() => {
      dismissCallback.current();
      dismissTimer.current = null;
    }, delay);
  }, []);

  function resumeAutoDismiss() {
    if ((variant !== 'success' && variant !== 'info') || dismissTimer.current !== null) return;
    dismissTimer.current = window.setTimeout(dismiss, 4500);
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!floating || !visible || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest('button')) return;

    if (event.pointerType === 'mouse') event.preventDefault();
    pointerStart.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startedAt: performance.now(),
    };
    setSwipeOffset(0);
    setDragging(false);
    setExitDirection(null);
    setExitDistance(0);
    if (dismissTimer.current !== null) {
      window.clearTimeout(dismissTimer.current);
      dismissTimer.current = null;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const start = pointerStart.current;
    if (!start || start.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaY) > Math.abs(deltaX)) {
      setSwipeOffset(0);
      setDragging(false);
      return;
    }

    setSwipeOffset(deltaX);
    setDragging(true);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const start = pointerStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    pointerStart.current = null;

    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    const distance = Math.abs(deltaX);
    const elapsed = Math.max(performance.now() - start.startedAt, 1);
    const threshold = Math.max(72, Math.min(120, event.currentTarget.getBoundingClientRect().width * 0.25));
    const quickFlick = distance >= 40 && distance / elapsed >= 0.65;
    setDragging(false);

    if (Math.abs(deltaX) > Math.abs(deltaY) && (distance >= threshold || quickFlick)) {
      setExitDirection(deltaX < 0 ? -1 : 1);
      setExitDistance(window.innerWidth + event.currentTarget.getBoundingClientRect().width);
      setSwipeOffset(0);
      dismiss(200);
      return;
    }

    setSwipeOffset(0);
    resumeAutoDismiss();
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLDivElement>) {
    if (pointerStart.current?.pointerId !== event.pointerId) return;
    pointerStart.current = null;
    setDragging(false);
    setSwipeOffset(0);
    resumeAutoDismiss();
  }

  useEffect(() => {
    setVisible(false);
    setSwipeOffset(0);
    setDragging(false);
    setExitDirection(null);
    setExitDistance(0);
    pointerStart.current = null;
    const frame = window.requestAnimationFrame(() => setVisible(true));
    if (variant === 'success' || variant === 'info') {
      dismissTimer.current = window.setTimeout(dismiss, 4500);
    }

    return () => {
      window.cancelAnimationFrame(frame);
      if (dismissTimer.current !== null) window.clearTimeout(dismissTimer.current);
    };
  }, [dismiss, message, variant]);

  const style = VARIANT_STYLES[variant];
  const Icon = style.icon;

  const banner = (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handlePointerCancel}
      style={exitDirection !== null
        ? { transform: `translate3d(${exitDirection * exitDistance}px, 0, 0)` }
        : dragging
          ? { transform: `translate3d(${swipeOffset}px, 0, 0)`, transition: 'none' }
          : undefined}
      className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 shadow-[0_12px_30px_rgba(15,23,42,0.12)] ring-1 transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none ${floating ? `touch-pan-y cursor-grab active:cursor-grabbing ${dragging ? 'select-none' : ''}` : ''} ${style.className} ${visible ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'} ${className}`}
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${variant === 'success' ? 'text-emerald-600' : variant === 'error' ? 'text-rose-600' : variant === 'warning' ? 'text-amber-600' : 'text-blue-600'}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-extrabold">{style.title}</p>
        <p className="mt-0.5 break-words text-sm font-medium leading-5 text-slate-700">{message}</p>
      </div>
      <button
        type="button"
        onClick={() => dismiss()}
        className="rounded-lg p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        aria-label="Tutup pesan"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );

  if (!floating) return banner;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-[70] px-4 md:top-[4.5rem]">
      <div className="pointer-events-auto mx-auto w-full max-w-3xl">
        {banner}
      </div>
    </div>
  );
}
