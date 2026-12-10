import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type TransitionEvent as ReactTransitionEvent } from 'react';
import type { Router } from '@/lib/router';
import type { Komika } from '@/lib/types';
import { KomikaCard } from '@/components/cards/KomikaCard';

type KomikaItem = Pick<Komika, 'id' | 'stage_name' | 'slug' | 'photo' | 'photo_card' | 'instagram_url' | 'tiktok_url' | 'youtube_url' | 'specialties'>;

interface Props {
  komika: KomikaItem[];
  router: Router;
  lightLeakActive: boolean;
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
  startOffset: number;
  moved: boolean;
}

const SLIDE_TRANSITION_MS = 650;
const REAL_SLIDE_OFFSET = 2;

function getTranslateX(element: HTMLElement): number {
  const transform = window.getComputedStyle(element).transform;
  if (!transform || transform === 'none') return 0;
  const values = transform.slice(transform.indexOf('(') + 1, -1).split(',').map(Number);
  if (values.length === 16) return values[12];
  if (values.length === 6) return values[4];
  return 0;
}

export function KomikaCoverflowCarousel({ komika, router, lightLeakActive }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const activeVirtualIndexRef = useRef(komika.length > 1 ? REAL_SLIDE_OFFSET : 0);
  const trackOffsetRef = useRef(0);
  const pointerDragRef = useRef<PointerDrag | null>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const normalizationTimerRef = useRef<number | null>(null);
  const clickSuppressTimerRef = useRef<number | null>(null);
  const transitionFrameRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const [activeVirtualIndex, setActiveVirtualIndex] = useState(komika.length > 1 ? REAL_SLIDE_OFFSET : 0);
  const [trackOffset, setTrackOffset] = useState(0);
  const [transitionEnabled, setTransitionEnabled] = useState(false);
  const [paused, setPaused] = useState(false);
  const [dragging, setDragging] = useState(false);

  const slides = useMemo<Slide[]>(() => {
    const actualSlides = komika.map((item, index) => ({
      key: `komika-${item.id}`,
      komika: item,
      sourceIndex: index,
      clone: false,
    }));
    if (komika.length < 2) return actualSlides;

    const secondLastIndex = (komika.length - 2 + komika.length) % komika.length;
    return [
      { key: `clone-before-${komika[secondLastIndex].id}`, komika: komika[secondLastIndex], sourceIndex: secondLastIndex, clone: true },
      { key: `clone-before-${komika[komika.length - 1].id}`, komika: komika[komika.length - 1], sourceIndex: komika.length - 1, clone: true },
      ...actualSlides,
      { key: `clone-after-${komika[0].id}`, komika: komika[0], sourceIndex: 0, clone: true },
      { key: `clone-after-${komika[1].id}`, komika: komika[1], sourceIndex: 1, clone: true },
    ];
  }, [komika]);

  const updateActiveVirtualIndex = useCallback((index: number) => {
    activeVirtualIndexRef.current = index;
    setActiveVirtualIndex(index);
  }, []);

  const updateTrackOffset = useCallback((offset: number) => {
    trackOffsetRef.current = offset;
    setTrackOffset(offset);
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

  const pauseForInteraction = useCallback(() => {
    setPaused(true);
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const resumeAfterInteraction = useCallback(() => {
    if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => {
      setPaused(false);
      resumeTimerRef.current = null;
    }, 3500);
  }, []);

  const normalizeClone = useCallback((cloneIndex: number) => {
    const clone = slides[cloneIndex];
    if (!clone?.clone) return;
    if (normalizationTimerRef.current !== null) {
      window.clearTimeout(normalizationTimerRef.current);
      normalizationTimerRef.current = null;
    }
    const realIndex = clone.sourceIndex + REAL_SLIDE_OFFSET;
    setTransitionEnabled(false);
    updateActiveVirtualIndex(realIndex);
    updateTrackOffset(getOffsetForSlide(realIndex));
    if (transitionFrameRef.current !== null) window.cancelAnimationFrame(transitionFrameRef.current);
    transitionFrameRef.current = window.requestAnimationFrame(() => {
      transitionFrameRef.current = window.requestAnimationFrame(() => {
        setTransitionEnabled(true);
        transitionFrameRef.current = null;
      });
    });
  }, [getOffsetForSlide, slides, updateActiveVirtualIndex, updateTrackOffset]);

  const moveToSlide = useCallback((index: number, animate = true) => {
    const slide = slides[index];
    if (!slide) return;
    if (normalizationTimerRef.current !== null) {
      window.clearTimeout(normalizationTimerRef.current);
      normalizationTimerRef.current = null;
    }
    updateActiveVirtualIndex(index);
    setTransitionEnabled(animate);
    updateTrackOffset(getOffsetForSlide(index));
    if (slide.clone) {
      normalizationTimerRef.current = window.setTimeout(() => normalizeClone(index), SLIDE_TRANSITION_MS + 150);
    }
  }, [getOffsetForSlide, normalizeClone, slides, updateActiveVirtualIndex, updateTrackOffset]);

  useLayoutEffect(() => {
    const initialIndex = komika.length > 1 ? REAL_SLIDE_OFFSET : 0;
    setTransitionEnabled(false);
    updateActiveVirtualIndex(initialIndex);
    updateTrackOffset(getOffsetForSlide(initialIndex));
    const frame = window.requestAnimationFrame(() => setTransitionEnabled(true));
    return () => window.cancelAnimationFrame(frame);
  }, [getOffsetForSlide, komika.length, slides, updateActiveVirtualIndex, updateTrackOffset]);

  useEffect(() => {
    if (komika.length < 2 || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      const currentSlide = slides[activeVirtualIndexRef.current];
      if (!currentSlide) return;
      const nextSourceIndex = (currentSlide.sourceIndex + 1) % komika.length;
      const nextVirtualIndex = currentSlide.sourceIndex === komika.length - 1
        ? komika.length + REAL_SLIDE_OFFSET
        : nextSourceIndex + REAL_SLIDE_OFFSET;
      moveToSlide(nextVirtualIndex);
    }, 3600);

    return () => window.clearInterval(timer);
  }, [komika.length, moveToSlide, paused, slides]);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const drag = pointerDragRef.current;
      const track = trackRef.current;
      if (!drag || !track || event.pointerId !== drag.pointerId) return;
      const deltaX = event.clientX - drag.startX;
      if (!drag.moved && Math.abs(deltaX) > 6) drag.moved = true;
      if (!drag.moved) return;

      event.preventDefault();
      const firstOffset = getOffsetForSlide(0);
      const lastOffset = getOffsetForSlide(slides.length - 1);
      const minOffset = Math.min(firstOffset, lastOffset);
      const maxOffset = Math.max(firstOffset, lastOffset);
      updateTrackOffset(Math.max(minOffset, Math.min(maxOffset, drag.startOffset + deltaX)));
    };

    const handlePointerUp = (event: PointerEvent) => {
      const drag = pointerDragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      pointerDragRef.current = null;
      setDragging(false);
      if (drag.moved) {
        suppressClickRef.current = true;
        if (clickSuppressTimerRef.current !== null) window.clearTimeout(clickSuppressTimerRef.current);
        clickSuppressTimerRef.current = window.setTimeout(() => {
          suppressClickRef.current = false;
          clickSuppressTimerRef.current = null;
        }, 250);
      }
      const nearestIndex = getNearestSlideIndex(trackOffsetRef.current);
      if (nearestIndex !== null) moveToSlide(nearestIndex);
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
  }, [getNearestSlideIndex, getOffsetForSlide, moveToSlide, resumeAfterInteraction, slides.length, updateTrackOffset]);

  useEffect(() => {
    const handleResize = () => {
      const currentSlide = slides[activeVirtualIndexRef.current];
      const targetIndex = currentSlide?.clone
        ? currentSlide.sourceIndex + REAL_SLIDE_OFFSET
        : activeVirtualIndexRef.current;
      setTransitionEnabled(false);
      updateActiveVirtualIndex(targetIndex);
      updateTrackOffset(getOffsetForSlide(targetIndex));
      window.requestAnimationFrame(() => setTransitionEnabled(true));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [getOffsetForSlide, slides, updateActiveVirtualIndex, updateTrackOffset]);

  useEffect(() => () => {
    if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
    if (normalizationTimerRef.current !== null) window.clearTimeout(normalizationTimerRef.current);
    if (clickSuppressTimerRef.current !== null) window.clearTimeout(clickSuppressTimerRef.current);
    if (transitionFrameRef.current !== null) window.cancelAnimationFrame(transitionFrameRef.current);
  }, []);

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const track = trackRef.current;
    if (!track || !event.isPrimary || event.button !== 0) return;
    if (normalizationTimerRef.current !== null) {
      window.clearTimeout(normalizationTimerRef.current);
      normalizationTimerRef.current = null;
    }
    const currentOffset = getTranslateX(track);
    pointerDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startOffset: currentOffset,
      moved: false,
    };
    setTransitionEnabled(false);
    updateTrackOffset(currentOffset);
    setDragging(true);
    pauseForInteraction();
  }

  function handleTransitionEnd(event: ReactTransitionEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.propertyName !== 'transform') return;
    const activeSlide = slides[activeVirtualIndexRef.current];
    if (activeSlide?.clone) normalizeClone(activeVirtualIndexRef.current);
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

  return (
    <div
      ref={viewportRef}
      role="region"
      aria-label="Carousel Komika"
      aria-roledescription="carousel"
      className="komika-coverflow-viewport -mx-3 overflow-hidden py-6"
      onPointerDown={handlePointerDown}
      onDragStart={(event) => event.preventDefault()}
      onMouseEnter={pauseForInteraction}
      onMouseLeave={resumeAfterInteraction}
      onFocusCapture={pauseForInteraction}
      onBlurCapture={resumeAfterInteraction}
      onClickCapture={handleClickCapture}
    >
      <div
        ref={trackRef}
        data-dragging={dragging ? 'true' : undefined}
        data-transition-disabled={!transitionEnabled ? 'true' : undefined}
        data-light-leak-active={lightLeakActive ? 'true' : undefined}
        className="komika-coverflow-track flex"
        style={{ transform: `translate3d(${trackOffset}px, 0, 0)` }}
        onTransitionEnd={handleTransitionEnd}
      >
        {slides.map((slide, index) => {
          const distance = index - activeVirtualIndex;
          const position = distance === 0 ? 'active' : distance === -1 ? 'previous' : distance === 1 ? 'next' : 'inactive';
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
  );
}
