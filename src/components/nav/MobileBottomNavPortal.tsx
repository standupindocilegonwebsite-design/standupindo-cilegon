import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

function isKeyboardInput(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) return false;
  if (element.isContentEditable || element.closest('[contenteditable="true"]')) return true;
  if (element instanceof HTMLTextAreaElement) return true;
  if (!(element instanceof HTMLInputElement)) return false;
  return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file', 'image', 'hidden', 'date', 'time', 'datetime-local', 'month', 'week'].includes(element.type);
}

interface MobileBottomNavPortalProps {
  children: React.ReactNode;
  className: string;
  ariaLabel: string;
}

export function MobileBottomNavPortal({ children, className, ariaLabel }: MobileBottomNavPortalProps) {
  const navRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const visualViewport = window.visualViewport;
    const mobileTouchDevice = document.documentElement.classList.contains('mobile-touch-device');
    const iosTouchDevice = document.documentElement.classList.contains('ios-touch-device');
    let animationFrame = 0;
    let clearanceFrame = 0;
    let baselineViewportHeight = visualViewport?.height ?? window.innerHeight;
    let keyboardOpen = false;
    let keyboardViewportHeight: number | null = null;

    const updateNavClearance = () => {
      const nav = navRef.current;
      if (!nav) return;

      const navBounds = nav.getBoundingClientRect();
      if (navBounds.height === 0) {
        document.documentElement.style.removeProperty('--mobile-nav-clearance');
        return;
      }

      const indicatorTop = nav.querySelector('.animated-bottom-nav__indicator')?.getBoundingClientRect().top;
      const occupiedTop = indicatorTop === undefined ? navBounds.top : Math.min(navBounds.top, indicatorTop);
      const clearance = Math.max(0, window.innerHeight - occupiedTop) + 12;
      document.documentElement.style.setProperty('--mobile-nav-clearance', `${Math.ceil(clearance)}px`);
    };

    const scheduleNavClearance = () => {
      cancelAnimationFrame(clearanceFrame);
      clearanceFrame = requestAnimationFrame(() => {
        clearanceFrame = requestAnimationFrame(() => {
          clearanceFrame = 0;
          updateNavClearance();
        });
      });
    };

    const handleFocusIn = () => {
      updateViewportInset();
    };

    const handleFocusOut = () => {
      updateViewportInset();
    };

    const updateViewportInset = () => {
      cancelAnimationFrame(animationFrame);
      animationFrame = requestAnimationFrame(() => {
        const nav = navRef.current;
        if (!nav) return;

        const currentViewportHeight = visualViewport?.height ?? window.innerHeight;
        const heightLoss = baselineViewportHeight - currentViewportHeight;
        const activeInput = isKeyboardInput(document.activeElement);
        const keyboardOpeningThreshold = Math.max(120, baselineViewportHeight * 0.18);
        const keyboardClosingThreshold = Math.max(80, baselineViewportHeight * 0.1);
        if (!keyboardOpen && activeInput && heightLoss >= keyboardOpeningThreshold) {
          keyboardOpen = true;
          keyboardViewportHeight = currentViewportHeight;
        } else if (keyboardOpen) {
          keyboardViewportHeight = Math.min(keyboardViewportHeight ?? currentViewportHeight, currentViewportHeight);
          const viewportRecovered = currentViewportHeight - keyboardViewportHeight >= keyboardClosingThreshold;
          if (!activeInput || viewportRecovered || heightLoss <= keyboardClosingThreshold) {
            keyboardOpen = false;
            keyboardViewportHeight = null;
            baselineViewportHeight = currentViewportHeight;
          }
        } else if (!activeInput) {
          baselineViewportHeight = currentViewportHeight;
        }

        const isMobileNavViewport = mobileTouchDevice && window.matchMedia('(max-width: 767px)').matches;
        const hideNavigation = isMobileNavViewport && keyboardOpen;
        document.body.classList.toggle('mobile-keyboard-open', hideNavigation);

        const visualBottom = visualViewport
          ? visualViewport.offsetTop + visualViewport.height
          : window.innerHeight;
        // iOS fixed elements already track the visual viewport; applying this inset twice lifts the nav.
        const bottomInset = iosTouchDevice ? 0 : Math.max(0, window.innerHeight - visualBottom);
        nav.style.setProperty('--mobile-nav-viewport-inset', `${hideNavigation ? 0 : bottomInset}px`);
        if (hideNavigation) return;
        scheduleNavClearance();
      });
    };

    const resizeObserver = new ResizeObserver(updateNavClearance);
    if (navRef.current) {
      resizeObserver.observe(navRef.current);
      if (navRef.current.firstElementChild) resizeObserver.observe(navRef.current.firstElementChild);
    }

    updateViewportInset();
    window.addEventListener('resize', updateViewportInset);
    window.addEventListener('orientationchange', updateViewportInset);
    window.addEventListener('pageshow', updateViewportInset);
    document.addEventListener('visibilitychange', updateViewportInset);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    visualViewport?.addEventListener('resize', updateViewportInset);
    visualViewport?.addEventListener('scroll', updateViewportInset);

    return () => {
      cancelAnimationFrame(animationFrame);
      cancelAnimationFrame(clearanceFrame);
      resizeObserver.disconnect();
      document.body.classList.remove('mobile-keyboard-open');
      document.documentElement.style.removeProperty('--mobile-nav-clearance');
      window.removeEventListener('resize', updateViewportInset);
      window.removeEventListener('orientationchange', updateViewportInset);
      window.removeEventListener('pageshow', updateViewportInset);
      document.removeEventListener('visibilitychange', updateViewportInset);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      visualViewport?.removeEventListener('resize', updateViewportInset);
      visualViewport?.removeEventListener('scroll', updateViewportInset);
    };
  }, []);

  return createPortal(
    <nav
      ref={navRef}
      className={`mobile-bottom-nav fixed left-0 right-auto z-40 w-screen ${className}`}
      style={{
        bottom: 'var(--mobile-nav-viewport-inset, 0px)',
        paddingBottom: 'var(--safe-bottom)',
      }}
      aria-label={ariaLabel}
    >
      <span className="mobile-bottom-nav__safe-area" aria-hidden="true" />
      {children}
    </nav>,
    document.body,
  );
}
