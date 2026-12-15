import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type TransitionEvent as ReactTransitionEvent, type WheelEvent as ReactWheelEvent } from 'react';
import { flushSync } from 'react-dom';
import type { Router } from '@/lib/router';
import type { Komika } from '@/lib/types';
import { KomikaCard } from '@/components/cards/KomikaCard';

type KomikaItem = Pick<Komika, 'id' | 'stage_name' | 'slug' | 'photo' | 'photo_card' | 'instagram_url' | 'tiktok_url' | 'youtube_url' | 'specialties'>;

interface Props {
  komika: KomikaItem[];
  router: Router;
}

interface Slide {
  key: string;
  komika: KomikaItem;
  sourceIndex: number;
  clone: boolean;
}

interface PointerDrag {
  pointerId: number;
  startX: number;
  startY: number;
  startOffset: number;
  startVirtualIndex: number;
  lastX: number;
  lastTime: number;
  velocityX: number;
  moved: boolean;
}

interface WheelGesture {
  startVirtualIndex: number;
  startOffset: number;
  deltaX: number;
}

const SLIDE_TRANSITION_MS = 420;
const AUTO_SLIDE_MS = 1300;
const POST_INTERACTION_PAUSE_MS = 4500;
const FLING_PROJECTION_MS = 280;
const FLING_MIN_VELOCITY = 0.4;
const MAX_FLING_SLIDES = 2;
const EXTRA_SLIDE_TRANSITION_MS = 180;
const MAX_SLIDE_TRANSITION_MS = 1000;
const REAL_COPY = 2;

function getTranslateX(element: HTMLElement): number {
  const transform = window.getComputedStyle(element).transform;
  if (!transform || transform === 'none') return 0;
  const values = transform.slice(transform.indexOf('(') + 1, -1).split(',').map(Number);
  if (values.length === 16) return values[12];
  if (values.length === 6) return values[4];
  return 0;
}

export function KomikaCoverflowCarousel({ komika, router }: Props) {
  const initialSourceIndex = Math.max(0, Math.min(7, komika.length - 1));
  const initialVirtualIndex = komika.length > 1 ? REAL_COPY + initialSourceIndex : 0;
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const activeVirtualIndexRef = useRef(initialVirtualIndex);
  const trackOffsetRef = useRef(0);
  const pointerDragRef = useRef<PointerDrag | null>(null);
  const wheelGestureRef = useRef<WheelGesture | null>(null);
  const wheelTimerRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const interactionResumeTimerRef = useRef<number | null>(null);
  const clickSuppressTimerRef = useRef<number | null>(null);
  const transitionFrameRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const isAnimatingRef = useRef(false);
  const [activeIndex, setActiveIndex] = useState(initialSourceIndex);
  const [renderedTrackOffset, setRenderedTrackOffset] = useState(0);
  const [transitionEnabled, setTransitionEnabled] = useState(false);
  const [paused, setPaused] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);

  const slides = useMemo<Slide[]>(() => {
    if (komika.length < 2) {
      return komika.map((item, index) => ({
        key: `komika-${item.id}`,
        komika: item,
        sourceIndex: index,
        clone: false,
      }));
    }

    const previousIndexes = [komika.length - 2, komika.length - 1];
    const nextIndexes = [0, 1];

    return [
      ...previousIndexes.map((sourceIndex) => ({
        key: `clone-previous-${sourceIndex}-${komika[sourceIndex].id}`,
        komika: komika[sourceIndex],
        sourceIndex,
        clone: true,
      })),
      ...komika.map((item, sourceIndex) => ({
        key: `komika-${item.id}`,
        komika: item,
        sourceIndex,
        clone: false,
      })),
      ...nextIndexes.map((sourceIndex) => ({
        key: `clone-next-${sourceIndex}-${komika[sourceIndex].id}`,
        komika: komika[sourceIndex],
        sourceIndex,
        clone: true,
      })),
    ];
  }, [komika]);

  const updateTrackOffset = useCallback((offset: number) => {
    trackOffsetRef.current = offset;
    if (trackRef.current) trackRef.current.style.transform = `translate3d(${offset}px, 0, 0)`;
  }, []);

  const commitTrackOffset = useCallback((offset: number) => {
    trackOffsetRef.current = offset;
    setRenderedTrackOffset(offset);
  }, []);

  const updateActiveIndex = useCallback((index: number) => {
    setActiveIndex(index);
  }, []);

  const getOffsetForSlide = useCallback((index: number) => {
    const viewport = viewportRef.current;
    const slide = trackRef.current?.children.item(index);
    if (!viewport || !(slide instanceof HTMLElement)) return trackOffsetRef.current;
    return viewport.clientWidth / 2 - (slide.offsetLeft + slide.offsetWidth / 2);
  }, []);

  const getNearestSlideIndex = useCallback((offset: number) => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track || track.children.length === 0) return null;
    const viewportCenter = viewport.clientWidth / 2;
    let nearestIndex = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;
    Array.from(track.children).forEach((slide, index) => {
      if (!(slide instanceof HTMLElement)) return;
      const center = slide.offsetLeft + slide.offsetWidth / 2 + offset;
      const distance = Math.abs(center - viewportCenter);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = index;
      }
    });
    return nearestIndex;
  }, []);

  const getSlideStride = useCallback((index: number) => {
    const track = trackRef.current;
    const slide = track?.children.item(index);
    const nextSlide = track?.children.item(index + 1);
    if (!(slide instanceof HTMLElement)) return 280;
    return nextSlide instanceof HTMLElement ? nextSlide.offsetLeft - slide.offsetLeft : slide.offsetWidth;
  }, []);

  const pauseForInteraction = useCallback(() => {
    if (interactionResumeTimerRef.current !== null) {
      window.clearTimeout(interactionResumeTimerRef.current);
      interactionResumeTimerRef.current = null;
    }
    setPaused(true);
  }, []);

  const resumeAfterInteraction = useCallback(() => {
    if (pointerDragRef.current || wheelGestureRef.current) return;
    if (interactionResumeTimerRef.current !== null) window.clearTimeout(interactionResumeTimerRef.current);
    interactionResumeTimerRef.current = window.setTimeout(() => {
      interactionResumeTimerRef.current = null;
      if (!pointerDragRef.current && !wheelGestureRef.current) setPaused(false);
    }, POST_INTERACTION_PAUSE_MS);
  }, []);

  const normalizeClone = useCallback((cloneIndex: number) => {
    const clone = slides[cloneIndex];
    if (!clone?.clone || komika.length < 2) return;
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    const realIndex = REAL_COPY + clone.sourceIndex;
    flushSync(() => {
      setTransitionEnabled(false);
      activeVirtualIndexRef.current = realIndex;
      commitTrackOffset(getOffsetForSlide(realIndex));
    });
    if (transitionFrameRef.current !== null) window.cancelAnimationFrame(transitionFrameRef.current);
    transitionFrameRef.current = window.requestAnimationFrame(() => {
      transitionFrameRef.current = window.requestAnimationFrame(() => {
        setTransitionEnabled(true);
        isAnimatingRef.current = false;
        setAnimating(false);
        transitionFrameRef.current = null;
      });
    });
  }, [commitTrackOffset, getOffsetForSlide, komika.length, slides]);

  const finishTransition = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    const virtualIndex = activeVirtualIndexRef.current;
    if (slides[virtualIndex]?.clone) {
      normalizeClone(virtualIndex);
      return;
    }
    isAnimatingRef.current = false;
    setAnimating(false);
  }, [normalizeClone, slides]);

  const moveToSlide = useCallback((virtualIndex: number) => {
    const slide = slides[virtualIndex];
    if (!slide || isAnimatingRef.current || komika.length < 2) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const slideDistance = Math.abs(virtualIndex - activeVirtualIndexRef.current);
    const transitionDuration = Math.min(
      SLIDE_TRANSITION_MS + Math.max(0, slideDistance - 1) * EXTRA_SLIDE_TRANSITION_MS,
      MAX_SLIDE_TRANSITION_MS,
    );
    isAnimatingRef.current = true;
    setAnimating(true);
    const sourceIndex = slide.sourceIndex;
    trackRef.current?.style.setProperty('--komika-slide-transition-duration', `${transitionDuration}ms`);
    setTransitionEnabled(true);
    if (transitionFrameRef.current !== null) window.cancelAnimationFrame(transitionFrameRef.current);
    transitionFrameRef.current = window.requestAnimationFrame(() => {
      flushSync(() => {
        activeVirtualIndexRef.current = virtualIndex;
        updateActiveIndex(sourceIndex);
        commitTrackOffset(getOffsetForSlide(virtualIndex));
      });
      transitionTimerRef.current = window.setTimeout(
        finishTransition,
        reducedMotion ? 0 : transitionDuration + 100,
      );
      transitionFrameRef.current = null;
    });
  }, [commitTrackOffset, finishTransition, getOffsetForSlide, komika.length, slides, updateActiveIndex]);

  const moveOneSlide = useCallback((direction: -1 | 1) => {
    if (komika.length < 2 || isAnimatingRef.current) return;
    moveToSlide(activeVirtualIndexRef.current + direction);
  }, [komika.length, moveToSlide]);

  useLayoutEffect(() => {
    const sourceIndex = Math.max(0, Math.min(7, komika.length - 1));
    const virtualIndex = komika.length > 1 ? REAL_COPY + sourceIndex : 0;
    isAnimatingRef.current = false;
    activeVirtualIndexRef.current = virtualIndex;
    setAnimating(false);
    setTransitionEnabled(false);
    updateActiveIndex(sourceIndex);
    commitTrackOffset(getOffsetForSlide(virtualIndex));
    const frame = window.requestAnimationFrame(() => setTransitionEnabled(true));
    return () => window.cancelAnimationFrame(frame);
  }, [commitTrackOffset, getOffsetForSlide, komika.length, slides, updateActiveIndex]);

  useEffect(() => {
    if (komika.length < 2 || paused || animating || !pageVisible || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setTimeout(() => moveOneSlide(1), AUTO_SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, animating, komika.length, moveOneSlide, pageVisible, paused]);

  useEffect(() => {
    const updatePageVisibility = () => setPageVisible(document.visibilityState === 'visible');
    updatePageVisibility();
    document.addEventListener('visibilitychange', updatePageVisibility);
    window.addEventListener('pageshow', updatePageVisibility);
    return () => {
      document.removeEventListener('visibilitychange', updatePageVisibility);
      window.removeEventListener('pageshow', updatePageVisibility);
    };
  }, []);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const drag = pointerDragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      const deltaX = event.clientX - drag.startX;
      const deltaY = event.clientY - drag.startY;
      const elapsed = Math.max(1, event.timeStamp - drag.lastTime);
      const movement = event.clientX - drag.lastX;
      const sampleVelocity = Math.max(-3, Math.min(3, movement / elapsed));
      drag.lastX = event.clientX;
      drag.lastTime = event.timeStamp;

      if (!drag.moved) {
        if (Math.abs(deltaY) > 6 && Math.abs(deltaY) >= Math.abs(deltaX)) {
          pointerDragRef.current = null;
          return;
        }
        if (Math.abs(deltaX) <= 6 || Math.abs(deltaX) <= Math.abs(deltaY)) return;

        const track = trackRef.current;
        if (!track) return;
        pauseForInteraction();
        const currentOffset = getTranslateX(track);
        const interruptedTransition = isAnimatingRef.current;
        if (interruptedTransition) {
          if (transitionTimerRef.current !== null) {
            window.clearTimeout(transitionTimerRef.current);
            transitionTimerRef.current = null;
          }
          if (transitionFrameRef.current !== null) {
            window.cancelAnimationFrame(transitionFrameRef.current);
            transitionFrameRef.current = null;
          }
          isAnimatingRef.current = false;
          setAnimating(false);
        }
        const nearestIndex = getNearestSlideIndex(currentOffset) ?? activeVirtualIndexRef.current;
        if (interruptedTransition) {
          activeVirtualIndexRef.current = nearestIndex;
          const nearestSlide = slides[nearestIndex];
          if (nearestSlide) updateActiveIndex(nearestSlide.sourceIndex);
        }
        drag.startOffset = currentOffset;
        drag.startVirtualIndex = nearestIndex;
        track.dataset.transitionDisabled = 'true';
        track.style.transform = `translate3d(${currentOffset}px, 0, 0)`;
        commitTrackOffset(currentOffset);
        setTransitionEnabled(false);
        setDragging(true);
        drag.moved = true;
      }

      drag.velocityX = drag.velocityX === 0 || Math.sign(sampleVelocity) !== Math.sign(drag.velocityX)
        ? sampleVelocity
        : drag.velocityX * 0.65 + sampleVelocity * 0.35;
      event.preventDefault();
      const offset = drag.startOffset + deltaX;
      updateTrackOffset(offset);
      const nearestIndex = getNearestSlideIndex(offset);
      if (nearestIndex !== null) activeVirtualIndexRef.current = nearestIndex;
    };

    const handlePointerUp = (event: PointerEvent) => {
      const drag = pointerDragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      pointerDragRef.current = null;
      if (!drag.moved) return;
      setDragging(false);
      const canceled = event.type === 'pointercancel';
      const finalOffset = drag.startOffset + event.clientX - drag.startX;
      const nearestIndex = getNearestSlideIndex(finalOffset);
      if (!canceled) {
        suppressClickRef.current = true;
        if (clickSuppressTimerRef.current !== null) window.clearTimeout(clickSuppressTimerRef.current);
        clickSuppressTimerRef.current = window.setTimeout(() => {
          suppressClickRef.current = false;
          clickSuppressTimerRef.current = null;
        }, 250);
      }
      if (nearestIndex !== null) {
        activeVirtualIndexRef.current = nearestIndex;
        const releaseDelay = Math.max(0, event.timeStamp - drag.lastTime);
        const velocityDecay = Math.max(0, 1 - releaseDelay / 180);
        const releaseVelocity = canceled || Math.abs(drag.velocityX * velocityDecay) < FLING_MIN_VELOCITY
          ? 0
          : drag.velocityX * velocityDecay;
        const maxFlingDistance = getSlideStride(nearestIndex) * MAX_FLING_SLIDES;
        const flingDistance = Math.max(
          -maxFlingDistance,
          Math.min(maxFlingDistance, releaseVelocity * FLING_PROJECTION_MS),
        );
        const projectedIndex = getNearestSlideIndex(finalOffset + flingDistance);
        let targetIndex = projectedIndex ?? nearestIndex;
        if (releaseVelocity !== 0 && Math.abs(targetIndex - drag.startVirtualIndex) > MAX_FLING_SLIDES) {
          targetIndex = drag.startVirtualIndex + Math.sign(targetIndex - drag.startVirtualIndex) * MAX_FLING_SLIDES;
        }
        moveToSlide(targetIndex);
      }
      resumeAfterInteraction();
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [commitTrackOffset, getNearestSlideIndex, getSlideStride, moveToSlide, pauseForInteraction, resumeAfterInteraction, slides, updateActiveIndex, updateTrackOffset]);

  function handleWheel(event: ReactWheelEvent<HTMLDivElement>) {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) || isAnimatingRef.current || pointerDragRef.current) return;
    const track = trackRef.current;
    if (!track) return;
    event.preventDefault();
    if (!wheelGestureRef.current) {
      wheelGestureRef.current = {
        startVirtualIndex: activeVirtualIndexRef.current,
        startOffset: getTranslateX(track),
        deltaX: 0,
      };
      pauseForInteraction();
      setTransitionEnabled(false);
    }
    const gesture = wheelGestureRef.current;
    gesture.deltaX += event.deltaX;
    const offset = gesture.startOffset - gesture.deltaX;
    updateTrackOffset(offset);
    const nearestIndex = getNearestSlideIndex(offset);
    if (nearestIndex !== null) activeVirtualIndexRef.current = nearestIndex;
    if (wheelTimerRef.current !== null) window.clearTimeout(wheelTimerRef.current);
    wheelTimerRef.current = window.setTimeout(() => {
      wheelTimerRef.current = null;
      wheelGestureRef.current = null;
      const direction = Math.abs(gesture.deltaX) >= getSlideStride(gesture.startVirtualIndex) * 0.2
        ? (gesture.deltaX > 0 ? 1 : -1)
        : 0;
      moveToSlide(gesture.startVirtualIndex + direction);
      resumeAfterInteraction();
    }, 140);
  }

  useEffect(() => {
    const handleResize = () => {
      if (pointerDragRef.current || wheelGestureRef.current) return;
      const activeSlide = slides[activeVirtualIndexRef.current];
      const targetIndex = activeSlide?.clone
        ? REAL_COPY + activeSlide.sourceIndex
        : activeVirtualIndexRef.current;
      isAnimatingRef.current = false;
      setAnimating(false);
      setTransitionEnabled(false);
      activeVirtualIndexRef.current = targetIndex;
      commitTrackOffset(getOffsetForSlide(targetIndex));
      window.requestAnimationFrame(() => setTransitionEnabled(true));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [commitTrackOffset, getOffsetForSlide, komika.length, slides]);

  useEffect(() => () => {
    if (wheelTimerRef.current !== null) window.clearTimeout(wheelTimerRef.current);
    if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
    if (interactionResumeTimerRef.current !== null) window.clearTimeout(interactionResumeTimerRef.current);
    if (clickSuppressTimerRef.current !== null) window.clearTimeout(clickSuppressTimerRef.current);
    if (transitionFrameRef.current !== null) window.cancelAnimationFrame(transitionFrameRef.current);
  }, []);

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const track = trackRef.current;
    if (!track || !event.isPrimary || event.button !== 0 || wheelGestureRef.current) return;
    pointerDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startOffset: getTranslateX(track),
      startVirtualIndex: activeVirtualIndexRef.current,
      lastX: event.clientX,
      lastTime: event.timeStamp,
      velocityX: 0,
      moved: false,
    };
  }

  function handleTransitionEnd(event: ReactTransitionEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.propertyName !== 'transform' || !isAnimatingRef.current) return;
    finishTransition();
  }

  function handleClickCapture(event: ReactMouseEvent<HTMLDivElement>) {
    if (!suppressClickRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClickRef.current = false;
    if (clickSuppressTimerRef.current !== null) {
      window.clearTimeout(clickSuppressTimerRef.current);
      clickSuppressTimerRef.current = null;
    }
  }

  function handleDotClick(direction: -1 | 0 | 1) {
    if (isAnimatingRef.current) return;
    pauseForInteraction();
    if (direction !== 0) moveOneSlide(direction);
    resumeAfterInteraction();
  }

  const previousKomika = komika.length > 0 ? ((activeIndex - 1 + komika.length) % komika.length) + 1 : 0;
  const currentKomika = activeIndex + 1;
  const nextKomika = komika.length > 0 ? ((activeIndex + 1) % komika.length) + 1 : 0;

  return (
    <div
      onFocusCapture={pauseForInteraction}
      onBlurCapture={resumeAfterInteraction}
    >
      <div
        ref={viewportRef}
        role="region"
        aria-label="Carousel Komika"
        aria-roledescription="carousel"
        className="komika-coverflow-viewport -mx-3 overflow-hidden py-6"
        onPointerDown={handlePointerDown}
        onWheel={handleWheel}
        onDragStart={(event) => event.preventDefault()}
        onClickCapture={handleClickCapture}
      >
        <div
          ref={trackRef}
          data-dragging={dragging ? 'true' : undefined}
          data-transition-disabled={!transitionEnabled ? 'true' : undefined}
          className="komika-coverflow-track flex"
          style={{ transform: `translate3d(${renderedTrackOffset}px, 0, 0)` }}
          onTransitionEnd={handleTransitionEnd}
        >
          {slides.map((slide, index) => {
            const distance = index - activeVirtualIndexRef.current;
            const position = distance === 0
              ? 'active'
              : distance === -1
                ? 'previous'
                : distance === 1
                  ? 'next'
                  : distance < 0
                    ? 'far-previous'
                    : 'far-next';
            return (
              <div
                key={slide.key}
                data-coverflow-position={position}
                data-coverflow-clone={slide.clone ? 'true' : undefined}
                className="komika-coverflow-slide"
              >
                <KomikaCard komika={slide.komika} router={router} interactive={!slide.clone} />
              </div>
            );
          })}
        </div>
      </div>
      <nav className="flex items-center justify-center gap-2 pt-1" aria-label="Navigasi carousel Komika">
        <button
          type="button"
          aria-label={`Komika sebelumnya, nomor ${previousKomika}`}
          onClick={() => handleDotClick(-1)}
          className="h-2 w-2 rounded-full bg-white/40 transition-all duration-300 hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        />
        <button
          type="button"
          aria-label={`Komika aktif, nomor ${currentKomika}`}
          aria-current="true"
          onClick={() => handleDotClick(0)}
          className="h-2 w-6 rounded-full bg-blue-300 transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        />
        <button
          type="button"
          aria-label={`Komika berikutnya, nomor ${nextKomika}`}
          onClick={() => handleDotClick(1)}
          className="h-2 w-2 rounded-full bg-white/40 transition-all duration-300 hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        />
      </nav>
    </div>
  );
}
