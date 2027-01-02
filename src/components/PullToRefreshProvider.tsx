import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

const PULL_REFRESHED_SESSION_KEY = 'standupindo-pull-refresh-completed';
const PULL_REFRESH_THRESHOLD = 58;
const PULL_MAX_DISTANCE = 94;
const PULL_REFRESH_CONTENT_SELECTOR = '[data-pull-refresh-content]';

type PullRefreshState = 'idle' | 'pulling' | 'armed' | 'refreshing' | 'refreshed';

export function PullToRefreshProvider({ children }: { children: ReactNode }) {
  const [pullRefreshState, setPullRefreshState] = useState<PullRefreshState>('idle');
  const pullRefreshStateRef = useRef<PullRefreshState>('idle');
  const pullRefreshTimerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const pullRefreshStatusTimerRef = useRef<number | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const pullRefreshDistanceRef = useRef(0);
  const pullRefreshStartRef = useRef<{ x: number; y: number } | null>(null);
  const pullRefreshGestureRef = useRef(false);
  const pullRefreshArmedRef = useRef(false);
  const pullRefreshActiveRef = useRef(false);
  const pullTargetRef = useRef<HTMLElement | null>(null);
  const pullTargetOriginalStylesRef = useRef<{ transform: string; transition: string } | null>(null);
  const pullFeedbackRef = useRef<HTMLDivElement | null>(null);
  const pullSpinnerRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!window.matchMedia('(max-width: 767px) and (pointer: coarse)').matches) return;

    let pendingDistance = 0;
    const setRefreshState = (nextState: PullRefreshState) => {
      if (pullRefreshStateRef.current === nextState) return;
      pullRefreshStateRef.current = nextState;
      setPullRefreshState(nextState);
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

    const updateFeedback = (distance: number) => {
      if (pullFeedbackRef.current) {
        pullFeedbackRef.current.style.transition = 'none';
        pullFeedbackRef.current.style.opacity = String(Math.min(distance / 18, 1));
        pullFeedbackRef.current.style.transform = `translate(-50%, ${distance / 2}px)`;
      }
      if (pullSpinnerRef.current) pullSpinnerRef.current.style.transform = `rotate(${distance * 5}deg)`;
    };

    const schedulePullFrame = (distance: number) => {
      pendingDistance = distance;
      if (animationFrameRef.current !== null) return;
      animationFrameRef.current = window.requestAnimationFrame(() => {
        animationFrameRef.current = null;
        const target = pullTargetRef.current;
        if (!target) return;
        target.style.transition = 'none';
        target.style.transform = `translate3d(0, ${pendingDistance}px, 0)`;
        updateFeedback(pendingDistance);
      });
    };

    let restoredRefresh = false;
    try {
      restoredRefresh = window.sessionStorage.getItem(PULL_REFRESHED_SESSION_KEY) === 'true';
      if (restoredRefresh) window.sessionStorage.removeItem(PULL_REFRESHED_SESSION_KEY);
    } catch (error) {
      console.warn('Status pull-to-refresh tidak dapat dibaca dari sesi browser.', error);
    }

    if (restoredRefresh) {
      setRefreshState('refreshed');
      pullRefreshStatusTimerRef.current = window.setTimeout(() => {
        setRefreshState('idle');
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

    const resetPull = () => {
      pullRefreshStartRef.current = null;
      pullRefreshGestureRef.current = false;
      pullRefreshArmedRef.current = false;
      pullRefreshDistanceRef.current = 0;
      if (animationFrameRef.current !== null) {
        window.cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }

      const target = pullTargetRef.current;
      if (target && pullRefreshStateRef.current !== 'idle') {
        target.style.transition = 'transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1)';
        target.style.transform = 'translate3d(0, 0, 0)';
        resetTimerRef.current = window.setTimeout(() => {
          restorePullTarget();
          resetTimerRef.current = null;
        }, 420);
      } else {
        restorePullTarget();
      }

      if (pullFeedbackRef.current) {
        pullFeedbackRef.current.style.transition = 'opacity 180ms ease-out, transform 260ms ease-out';
        pullFeedbackRef.current.style.opacity = '0';
        pullFeedbackRef.current.style.transform = 'translate(-50%, 0px)';
      }
      if (pullRefreshStatusTimerRef.current !== null) window.clearTimeout(pullRefreshStatusTimerRef.current);
      pullRefreshStatusTimerRef.current = window.setTimeout(() => {
        setRefreshState('idle');
        pullRefreshStatusTimerRef.current = null;
      }, 200);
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
      if (pullRefreshStatusTimerRef.current !== null) {
        window.clearTimeout(pullRefreshStatusTimerRef.current);
        pullRefreshStatusTimerRef.current = null;
        if (pullRefreshStateRef.current === 'refreshed') setRefreshState('idle');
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
      const nextDistance = Math.min(
        deltaY <= 86
          ? deltaY * 0.68
          : PULL_REFRESH_THRESHOLD + (PULL_MAX_DISTANCE - PULL_REFRESH_THRESHOLD) * (1 - Math.exp(-(deltaY - 86) / 120)),
        PULL_MAX_DISTANCE,
      );
      pullRefreshDistanceRef.current = nextDistance;
      const isArmed = nextDistance >= PULL_REFRESH_THRESHOLD;
      setRefreshState(isArmed ? 'armed' : 'pulling');
      schedulePullFrame(nextDistance);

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
      if (animationFrameRef.current !== null) {
        window.cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      if (pullTargetRef.current) {
        pullTargetRef.current.style.transition = 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)';
        pullTargetRef.current.style.transform = `translate3d(0, ${PULL_REFRESH_THRESHOLD}px, 0)`;
      }
      if (pullFeedbackRef.current) {
        pullFeedbackRef.current.style.transition = 'opacity 160ms ease-out, transform 260ms cubic-bezier(0.22, 1, 0.36, 1)';
        pullFeedbackRef.current.style.opacity = '1';
        pullFeedbackRef.current.style.transform = `translate(-50%, ${PULL_REFRESH_THRESHOLD / 2}px)`;
      }
      if (pullSpinnerRef.current) pullSpinnerRef.current.style.transform = '';
      setRefreshState('refreshing');
      try {
        window.sessionStorage.setItem(PULL_REFRESHED_SESSION_KEY, 'true');
      } catch (error) {
        console.warn('Status pull-to-refresh tidak dapat disimpan ke sesi browser.', error);
      }
      pullRefreshTimerRef.current = window.setTimeout(() => window.location.reload(), 760);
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
      if (animationFrameRef.current !== null) window.cancelAnimationFrame(animationFrameRef.current);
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
          ref={pullFeedbackRef}
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed left-1/2 z-50 -translate-x-1/2"
          style={{
            top: '4rem',
            opacity: pullRefreshState === 'refreshed' ? 1 : 0,
            transform: 'translate(-50%, 0px)',
          }}
        >
          <div className="flex items-center gap-2 rounded-full border border-blue-100 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-lg">
            <RefreshCw
              ref={pullSpinnerRef}
              aria-hidden="true"
              className={`h-4 w-4 text-blue-600 ${pullRefreshState === 'refreshing' ? 'animate-spin' : ''}`}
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
