import { cloneElement, isValidElement, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

const AUTO_SLIDE_DURATION_MS = 760;

interface AutoSlideRowProps {
  children: ReactNode[];
  className: string;
  intervalMs?: number;
  highlightActive?: boolean;
  highlightTone?: 'blue' | 'amber';
  lightLeakSlot?: 'open-mic' | 'event' | 'komika';
  activeLightLeakSlot?: 'open-mic' | 'event' | 'komika' | 'event-cta' | null;
}

export function AutoSlideRow({
  children,
  className,
  intervalMs = 5000,
  highlightActive = false,
  highlightTone = 'blue',
  lightLeakSlot,
  activeLightLeakSlot,
}: AutoSlideRowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const activeIndexRef = useRef(0);
  const scrollFrameRef = useRef<number | null>(null);
  const previousScrollSnapRef = useRef<string | null>(null);
  const manualGestureRef = useRef(false);
  const manualSettleTimerRef = useRef<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia('(min-width: 1024px)').matches);

  useEffect(() => {
    const breakpoint = window.matchMedia('(min-width: 1024px)');
    const updateBreakpoint = () => setIsDesktop(breakpoint.matches);
    updateBreakpoint();
    breakpoint.addEventListener('change', updateBreakpoint);
    return () => breakpoint.removeEventListener('change', updateBreakpoint);
  }, []);

  const stopAutoScroll = useCallback(() => {
    if (scrollFrameRef.current !== null) {
      window.cancelAnimationFrame(scrollFrameRef.current);
      scrollFrameRef.current = null;
    }
    if (previousScrollSnapRef.current !== null && rowRef.current) {
      rowRef.current.style.scrollSnapType = previousScrollSnapRef.current;
      previousScrollSnapRef.current = null;
    }
  }, []);

  const getNearestItemIndex = useCallback((row: HTMLDivElement) => {
    const style = window.getComputedStyle(row);
    const scrollPaddingLeft = Number.parseFloat(style.scrollPaddingLeft);
    const paddingLeft = Number.parseFloat(style.paddingLeft);
    const scrollInset = Number.isNaN(scrollPaddingLeft) ? (Number.isNaN(paddingLeft) ? 0 : paddingLeft) : scrollPaddingLeft;
    let nearestIndex = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;
    Array.from(row.children).forEach((item, index) => {
      if (!(item instanceof HTMLElement)) return;
      const itemOffset = item.getBoundingClientRect().left - row.getBoundingClientRect().left;
      const distance = Math.abs(itemOffset - scrollInset);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = index;
      }
    });
    return nearestIndex;
  }, []);

  const pauseAutoSlide = useCallback(() => {
    stopAutoScroll();
    const row = rowRef.current;
    if (row && children.length > 1) {
      const nearestIndex = getNearestItemIndex(row);
      const nextActiveIndex = nearestIndex === children.length ? 0 : Math.min(nearestIndex, children.length - 1);
      activeIndexRef.current = nextActiveIndex;
      if (highlightActive) setActiveIndex(nextActiveIndex);
    }
    setPaused(true);
  }, [children.length, getNearestItemIndex, highlightActive, stopAutoScroll]);

  const settleManualScroll = useCallback(() => {
    if (!manualGestureRef.current) return;
    if (manualSettleTimerRef.current !== null) window.clearTimeout(manualSettleTimerRef.current);
    manualSettleTimerRef.current = window.setTimeout(() => {
      const row = rowRef.current;
      if (!row) {
        manualGestureRef.current = false;
        setPaused(false);
        manualSettleTimerRef.current = null;
        return;
      }

      const nearestIndex = getNearestItemIndex(row);
      const isLoopClone = nearestIndex === children.length && children.length > 1;
      if (isLoopClone) {
        const firstItem = row.children[0];
        if (firstItem instanceof HTMLElement) {
          const style = window.getComputedStyle(row);
          const scrollPaddingLeft = Number.parseFloat(style.scrollPaddingLeft);
          const paddingLeft = Number.parseFloat(style.paddingLeft);
          const scrollInset = Number.isNaN(scrollPaddingLeft) ? (Number.isNaN(paddingLeft) ? 0 : paddingLeft) : scrollPaddingLeft;
          const firstOffset = firstItem.getBoundingClientRect().left - row.getBoundingClientRect().left;
          row.scrollLeft += firstOffset - scrollInset;
        }
      }
      const nextActiveIndex = isLoopClone ? 0 : Math.min(nearestIndex, children.length - 1);
      activeIndexRef.current = nextActiveIndex;
      if (highlightActive) setActiveIndex(nextActiveIndex);
      manualGestureRef.current = false;
      manualSettleTimerRef.current = null;
      setPaused(false);
    }, 180);
  }, [children.length, getNearestItemIndex, highlightActive]);

  const setLoopCloneInert = useCallback((element: HTMLDivElement | null) => {
    if (element) element.inert = true;
  }, []);

  const animateAutoScroll = useCallback((row: HTMLDivElement, target: number, onComplete?: () => void) => {
    stopAutoScroll();
    const start = row.scrollLeft;
    const distance = target - start;
    if (Math.abs(distance) < 1) {
      row.scrollLeft = target;
      onComplete?.();
      return;
    }

    previousScrollSnapRef.current = row.style.scrollSnapType;
    row.style.scrollSnapType = 'none';
    const startTime = performance.now();
    const animate = (time: number) => {
      const progress = Math.min((time - startTime) / AUTO_SLIDE_DURATION_MS, 1);
      const eased = progress < 0.5
        ? 4 * progress * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 3) / 2;
      row.scrollLeft = start + distance * eased;
      if (progress < 1) {
        scrollFrameRef.current = window.requestAnimationFrame(animate);
        return;
      }

      row.scrollLeft = target;
      scrollFrameRef.current = null;
      onComplete?.();
      stopAutoScroll();
    };
    scrollFrameRef.current = window.requestAnimationFrame(animate);
  }, [stopAutoScroll]);

  useEffect(() => {
    stopAutoScroll();
    activeIndexRef.current = 0;
    setActiveIndex(0);
    if (rowRef.current) rowRef.current.scrollLeft = 0;
  }, [children.length, stopAutoScroll]);

  useEffect(() => {
    const row = rowRef.current;
    if (!row || children.length < 2 || isDesktop || paused) return;
    const timer = window.setInterval(() => {
      const nextIndex = activeIndexRef.current + 1;
      const isLoopClone = nextIndex === children.length;
      const nextItem = row.children[nextIndex] as HTMLElement | undefined;
      if (!nextItem) return;
      const nextActiveIndex = isLoopClone ? 0 : nextIndex;
      activeIndexRef.current = nextActiveIndex;
      if (highlightActive) setActiveIndex(nextActiveIndex);
      const rowStyle = window.getComputedStyle(row);
      const scrollPaddingLeft = Number.parseFloat(rowStyle.scrollPaddingLeft);
      const paddingLeft = Number.parseFloat(rowStyle.paddingLeft);
      const scrollInset = Number.isNaN(scrollPaddingLeft) ? (Number.isNaN(paddingLeft) ? 0 : paddingLeft) : scrollPaddingLeft;
      const itemOffset = nextItem.getBoundingClientRect().left - row.getBoundingClientRect().left;
      const target = row.scrollLeft + itemOffset - scrollInset;
      animateAutoScroll(row, target, isLoopClone ? () => {
        const firstItem = row.children[0] as HTMLElement | undefined;
        if (!firstItem) return;
        const firstOffset = firstItem.getBoundingClientRect().left - row.getBoundingClientRect().left;
        row.scrollLeft += firstOffset - scrollInset;
      } : undefined);
    }, intervalMs);
    return () => {
      window.clearInterval(timer);
      stopAutoScroll();
    };
  }, [animateAutoScroll, children.length, highlightActive, intervalMs, isDesktop, paused, stopAutoScroll]);

  useEffect(() => () => {
    stopAutoScroll();
    if (manualSettleTimerRef.current !== null) window.clearTimeout(manualSettleTimerRef.current);
  }, [stopAutoScroll]);

  const handleTouchStart = () => {
    manualGestureRef.current = true;
    pauseAutoSlide();
  };

  const firstChild = children[0];
  const loopClone = children.length > 1 && isValidElement(firstChild)
    ? cloneElement(firstChild as React.ReactElement<{ className?: string; 'aria-hidden'?: boolean; 'data-carousel-highlight'?: string; ref?: React.Ref<HTMLDivElement> }>, {
      key: `auto-slide-loop-${firstChild.key ?? 'first'}`,
      className: `${firstChild.props.className ?? ''} pointer-events-none lg:hidden`,
      'aria-hidden': true,
      'data-carousel-highlight': highlightActive && activeIndex === 0 ? highlightTone : undefined,
      ref: setLoopCloneInert,
    })
    : null;

  return (
    <div
      ref={rowRef}
      data-light-leak-active={lightLeakSlot && lightLeakSlot === activeLightLeakSlot ? 'true' : undefined}
      onMouseEnter={pauseAutoSlide}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={settleManualScroll}
      onTouchCancel={settleManualScroll}
      onScroll={settleManualScroll}
      className={className}
    >
      {children.map((child, index) => {
        if (!isValidElement(child)) return child;
        const activeHighlight = highlightActive && index === activeIndex;
        return cloneElement(child as React.ReactElement<{ className?: string; 'data-carousel-highlight'?: string }>, {
          className: `${child.props.className ?? ''} ${activeHighlight ? 'relative z-10' : ''}`,
          'data-carousel-highlight': activeHighlight ? highlightTone : undefined,
        });
      })}
      {loopClone}
    </div>
  );
}
