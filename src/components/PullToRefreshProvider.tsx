import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

const PULL_REFRESHED_SESSION_KEY = 'standupindo-pull-refresh-completed';
const PULL_REFRESH_THRESHOLD = 58;
const PULL_REFRESH_CONTENT_SELECTOR = '[data-pull-refresh-content]';

type PullRefreshState = 'idle' | 'pulling' | 'armed' | 'refreshing' | 'refreshed';

export function PullToRefreshProvider({ children }: { children: ReactNode }) {
  const [pullDistance, setPullDistance] = useState(0);
  const [pullRefreshState, setPullRefreshState] = useState<PullRefreshState>('idle');
  const pullRefreshTimerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const pullRefreshStatusTimerRef = useRef<number | null>(null);
  const pullRefreshDistanceRef = useRef(0);
  const pullRefreshStartRef = useRef<{ x: number; y: number } | null>(null);
  const pullRefreshGestureRef = useRef(false);
  const pullRefreshArmedRef = useRef(false);
  const pullRefreshActiveRef = useRef(false);
  const pullTargetRef = useRef<HTMLElement | null>(null);
  const pullTargetOriginalStylesRef = useRef<{ transform: string; transition: string } | null>(null);

  useEffect(() => {
    if (!window.matchMedia('(max-width: 767px) and (pointer: coarse)').matches) return;

    let restoredRefresh = false;
    try {
      restoredRefresh = window.sessionStorage.getItem(PULL_REFRESHED_SESSION_KEY) === 'true';
      if (restoredRefresh) window.sessionStorage.removeItem(PULL_REFRESHED_SESSION_KEY);
    } catch (error) {
      console.warn('Status pull-to-refresh tidak dapat dibaca dari sesi browser.', error);
    }

    if (restoredRefresh) {
      setPullRefreshState('refreshed');
      pullRefreshStatusTimerRef.current = window.setTimeout(() => {
        setPullRefreshState('idle');
        pullRefreshStatusTimerRef.current = null;
      }, 1800);
    }

    const rememberPullTarget = () => {
      const target = document.querySelector<HTMLElement>(PULL_REFRESH_CONTENT_SELECTOR);
      if (!target) return false;
      pullTargetRef.current = target;
      pullTargetOriginalStylesRef.current = {
        transform: target.style.transform,
        transition: target.style.transition,
      };
      return true;
    };

    const restorePullTarget = () => {
      const target = pullTargetRef.current;
      const originalStyles = pullTargetOriginalStylesRef.current;
      if (target && originalStyles) {
        target.style.transform = originalStyles.transform;
        target.style.transition = originalStyles.transition;
      }
      pullTargetRef.current = null;
      pullTargetOriginalStylesRef.current = null;
    };

    const resetPull = () => {
      pullRefreshStartRef.current = null;
      pullRefreshGestureRef.current = false;
      pullRefreshArmedRef.current = false;
      pullRefreshDistanceRef.current = 0;
      setPullDistance(0);
      setPullRefreshState('idle');
      const target = pullTargetRef.current;
      if (target) {
        target.style.transition = 'transform 180ms ease-out';
        target.style.transform = 'translateY(0px)';
        resetTimerRef.current = window.setTimeout(() => {
          restorePullTarget();
          resetTimerRef.current = null;
        }, 180);
      } else {
        restorePullTarget();
      }
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (pullRefreshActiveRef.current || event.touches.length !== 1 || window.scrollY > 0) return;
      const target = event.target;
      if (!(target instanceof Element) || target.closest('input, textarea, select, button, a, [contenteditable="true"], [data-no-pull-refresh], .overflow-x-auto, .overflow-y-auto, .overflow-y-scroll')) return;
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
        restorePullTarget();
      }
      if (!rememberPullTarget()) return;

      pullRefreshStartRef.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
      pullRefreshGestureRef.current = false;
      pullRefreshArmedRef.current = false;
      pullRefreshDistanceRef.current = 0;
    };

    const handleTouchMove = (event: TouchEvent) => {
      const start = pullRefreshStartRef.current;
      const pullTarget = pullTargetRef.current;
      if (!start || !pullTarget || pullRefreshActiveRef.current || event.touches.length !== 1 || window.scrollY > 0) return;

      const touch = event.touches[0];
      const deltaY = touch.clientY - start.y;
      const deltaX = touch.clientX - start.x;
      if (deltaY <= 0 || Math.abs(deltaX) > deltaY) return;

      event.preventDefault();
      pullRefreshGestureRef.current = true;
      const nextDistance = Math.min(deltaY * 0.58, 78);
      pullRefreshDistanceRef.current = nextDistance;
      setPullDistance(nextDistance);
      pullTarget.style.transition = 'none';
      pullTarget.style.transform = `translateY(${nextDistance}px)`;

      const isArmed = nextDistance >= PULL_REFRESH_THRESHOLD;
      setPullRefreshState(isArmed ? 'armed' : 'pulling');
      if (isArmed && !pullRefreshArmedRef.current) {
        pullRefreshArmedRef.current = true;
        if (typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(12);
          } catch (error) {
            console.warn('Haptic pull-to-refresh tidak tersedia di perangkat ini.', error);
          }
        }
      } else if (!isArmed) {
        pullRefreshArmedRef.current = false;
      }
    };

    const handleTouchEnd = () => {
      if (!pullRefreshGestureRef.current) {
        pullRefreshStartRef.current = null;
        restorePullTarget();
        return;
      }
      pullRefreshStartRef.current = null;
      pullRefreshGestureRef.current = false;

      if (pullRefreshDistanceRef.current < PULL_REFRESH_THRESHOLD) {
        resetPull();
        return;
      }

      pullRefreshActiveRef.current = true;
      pullRefreshDistanceRef.current = PULL_REFRESH_THRESHOLD;
      setPullDistance(PULL_REFRESH_THRESHOLD);
      setPullRefreshState('refreshing');
      try {
        window.sessionStorage.setItem(PULL_REFRESHED_SESSION_KEY, 'true');
      } catch (error) {
        console.warn('Status pull-to-refresh tidak dapat disimpan ke sesi browser.', error);
      }
      pullRefreshTimerRef.current = window.setTimeout(() => window.location.reload(), 450);
    };

    const handleTouchCancel = () => resetPull();

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchCancel, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchCancel);
      if (pullRefreshTimerRef.current !== null) {
        window.clearTimeout(pullRefreshTimerRef.current);
        try {
          window.sessionStorage.removeItem(PULL_REFRESHED_SESSION_KEY);
        } catch (error) {
          console.warn('Status pull-to-refresh tidak dapat dibersihkan dari sesi browser.', error);
        }
      }
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
      if (pullRefreshStatusTimerRef.current !== null) window.clearTimeout(pullRefreshStatusTimerRef.current);
      restorePullTarget();
    };
  }, []);

  return (
    <>
      {children}
      {pullRefreshState !== 'idle' && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed left-1/2 z-50 -translate-x-1/2"
          style={{
            top: '4rem',
            opacity: pullRefreshState === 'refreshed' ? 1 : Math.min(pullDistance / 18, 1),
            transform: `translate(-50%, ${pullDistance / 2}px)`,
          }}
        >
          <div className="flex items-center gap-2 rounded-full border border-blue-100 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-lg">
            <RefreshCw
              aria-hidden="true"
              className={`h-4 w-4 text-blue-600 ${pullRefreshState === 'refreshing' ? 'animate-spin' : ''}`}
              style={pullRefreshState === 'refreshing' ? undefined : { transform: `rotate(${pullDistance * 5}deg)` }}
            />
            <span>
              {pullRefreshState === 'armed' ? 'Lepas untuk memperbarui' :
                pullRefreshState === 'refreshing' ? 'Memperbarui...' :
                  pullRefreshState === 'refreshed' ? 'Berhasil diperbarui' : 'Tarik untuk memperbarui'}
            </span>
          </div>
        </div>
      )}
    </>
  );
}
