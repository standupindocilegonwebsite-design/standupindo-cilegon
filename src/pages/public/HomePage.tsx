import { cloneElement, isValidElement, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Mic, CalendarDays, ArrowRight, Sparkles, Handshake, Drama } from 'lucide-react';
import { useRestoreScrollPosition, type Router } from '@/lib/router';
import type { OpenMic, EventItem, Komika, EventTicket, PublicPartnerLogo } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { useSiteSettings } from '@/lib/useSiteSettings';
import { OpenMicCard } from '@/components/cards/OpenMicCard';
import { EventCard } from '@/components/cards/EventCard';
import { KomikaCoverflowCarousel } from '@/components/KomikaCoverflowCarousel';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { EmptyOpenMicState } from '@/components/ui/EmptyOpenMicState';
import { EmptyEventState } from '@/components/ui/EmptyEventState';
import { PartnerMarqueeCollection } from '@/components/ui/PartnerMarquee';
import { getEventStatus, getOpenMicNumbers, getOpenMicStatus } from '@/lib/format';
import { CcsScheduleHighlights } from '@/components/CcsScheduleHighlights';
import { HomeOpenMicRanking } from '@/components/HomeOpenMicRanking';

interface Props {
  router: Router;
}

type HomeOpenMic = Pick<OpenMic, 'id' | 'title' | 'slug' | 'poster' | 'date' | 'time' | 'venue' | 'location' | 'maps_url' | 'capacity' | 'status' | 'registration_status'>;
type NumberedOpenMic = Pick<OpenMic, 'id' | 'date' | 'created_at' | 'status' | 'time' | 'slug'>;
type HomeEvent = Pick<EventItem, 'id' | 'title' | 'slug' | 'poster' | 'date' | 'time' | 'venue' | 'location' | 'maps_url' | 'description' | 'status' | 'ticket_sales_mode'>;
type HomeKomika = Pick<Komika, 'id' | 'stage_name' | 'slug' | 'photo' | 'photo_card' | 'instagram_url' | 'tiktok_url' | 'youtube_url' | 'specialties'>;
type HomePartner = PublicPartnerLogo;

const AUTO_SLIDE_DURATION_MS = 760;

function AutoSlideRow({ children, className, intervalMs = 5000, highlightActive = false, highlightTone = 'blue', lightLeakSlot, activeLightLeakSlot }: { children: ReactNode[]; className: string; intervalMs?: number; highlightActive?: boolean; highlightTone?: 'blue' | 'amber'; lightLeakSlot?: 'open-mic' | 'event'; activeLightLeakSlot?: 'open-mic' | 'event' | 'event-cta' | null }) {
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
    const rowLeft = row.getBoundingClientRect().left;
    Array.from(row.children).forEach((item, index) => {
      if (!(item instanceof HTMLElement)) return;
      const itemOffset = item.getBoundingClientRect().left - rowLeft;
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
          const rowLeft = row.getBoundingClientRect().left;
          const firstOffset = firstItem.getBoundingClientRect().left - rowLeft;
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
      const rowLeft = row.getBoundingClientRect().left;
      const itemOffset = nextItem.getBoundingClientRect().left - rowLeft;
      const target = row.scrollLeft + itemOffset - scrollInset;
      animateAutoScroll(row, target, isLoopClone ? () => {
        const firstItem = row.children[0] as HTMLElement | undefined;
        if (!firstItem) return;
        const rowLeft = row.getBoundingClientRect().left;
        const firstOffset = firstItem.getBoundingClientRect().left - rowLeft;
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
    <div ref={rowRef} data-light-leak-active={lightLeakSlot && lightLeakSlot === activeLightLeakSlot ? 'true' : undefined} onMouseEnter={pauseAutoSlide} onMouseLeave={() => setPaused(false)} onTouchStart={handleTouchStart} onTouchEnd={settleManualScroll} onTouchCancel={settleManualScroll} onScroll={settleManualScroll} className={className}>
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

function shuffleItems<T>(items: T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function carouselEndPadding(itemCount: number): string {
  return itemCount > 1
    ? 'pr-[max(1rem,calc(100%_-_260px_+_1rem))] sm:pr-[max(1rem,calc(100%_-_300px_+_1rem))]'
    : 'pr-4';
}

function HomeSectionHeading({ eyebrow, title, subtitle, icon, ariaLabel, onClick }: { eyebrow: string; title: string; subtitle: string; icon: ReactNode; ariaLabel: string; onClick: () => void }) {
  return (
    <div className="home-section-header flex items-center justify-between gap-3 px-1 py-2 sm:gap-4 sm:px-2">
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex items-center gap-3">
          <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-blue-400">{eyebrow}</span>
          <span aria-hidden="true" className="h-[3px] w-5 rounded-full bg-blue-500" />
        </div>
        <h2 className="text-[clamp(1.875rem,8vw,2.25rem)] font-black leading-none tracking-[-0.05em] text-white">{title}<span className="text-blue-500">.</span></h2>
        <p className="mt-1.5 text-sm font-medium text-blue-100/85">{subtitle}</p>
      </div>
      <button type="button" onClick={onClick} aria-label={ariaLabel} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-blue-500 text-white shadow-[0_8px_18px_rgba(29,78,216,0.35)] transition hover:brightness-110">
        <span aria-hidden="true">{icon}</span>
      </button>
      <button type="button" onClick={onClick} className="hidden items-center gap-1 text-sm font-semibold text-blue-200 transition-all hover:gap-2 hover:text-white sm:inline-flex">
        Lihat semua <ArrowRight className="h-4 w-4" />
      </button>
    </div>
  );
}

export function HomePage({ router }: Props) {
  const { settings } = useSiteSettings();
  const [loading, setLoading] = useState(true);
  const revealRootRef = useRef<HTMLDivElement>(null);
  const [activeLightLeakSlot, setActiveLightLeakSlot] = useState<'open-mic' | 'event' | 'event-cta' | null>(null);
  const [mics, setMics] = useState<HomeOpenMic[]>([]);
  const [numberedOpenMics, setNumberedOpenMics] = useState<NumberedOpenMic[]>([]);
  const [events, setEvents] = useState<HomeEvent[]>([]);
  const [latestCompletedEvent, setLatestCompletedEvent] = useState<Pick<EventItem, 'slug' | 'status' | 'date'> | null>(null);
  const [komika, setKomika] = useState<HomeKomika[]>([]);
  const [publishedRecap, setPublishedRecap] = useState<{ year: number } | null>(null);
  const [partnersByCategory, setPartnersByCategory] = useState<Record<'sponsor' | 'support' | 'media_partner', HomePartner[]>>({ sponsor: [], support: [], media_partner: [] });
  const [ticketPrices, setTicketPrices] = useState<Record<string, { price: number; originalPrice: number | null }>>({});
  const [confirmedCounts, setConfirmedCounts] = useState<Record<string, number>>({});
  const openMicNumbers = useMemo(() => getOpenMicNumbers(numberedOpenMics), [numberedOpenMics]);
  const latestCompletedMic = useMemo(() => numberedOpenMics
    .filter((mic) => getOpenMicStatus(mic.status, mic.date) === 'completed')
    .sort((first, second) => second.date.localeCompare(first.date)
      || (second.time ?? '').localeCompare(first.time ?? '')
      || (second.created_at ?? '').localeCompare(first.created_at ?? '')
      || second.id.localeCompare(first.id))[0], [numberedOpenMics]);
  useRestoreScrollPosition(router, !loading);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const slots = ['open-mic', 'event', 'event-cta'] as const;
    let slotIndex = 0;
    let interval: number | null = null;
    const startTimer = window.setTimeout(() => {
      setActiveLightLeakSlot(slots[slotIndex]);
      interval = window.setInterval(() => {
        slotIndex = (slotIndex + 1) % slots.length;
        setActiveLightLeakSlot(slots[slotIndex]);
      }, 6000);
    }, 1500);
    return () => {
      window.clearTimeout(startTimer);
      if (interval !== null) window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const root = revealRootRef.current;
    if (!root) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-home-reveal]'));
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || !('IntersectionObserver' in window)) {
      targets.forEach((target) => target.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

    targets.forEach((target) => observer.observe(target));
    return () => observer.disconnect();
  }, [loading]);

  useEffect(() => {
    (async () => {
      const today = new Date().toISOString().slice(0, 10);
      const [{ data: micData }, { data: allMicData }, { data: eventData }, { data: latestCompletedEventData }, { data: komikaData }, { data: ticketData, error: ticketError }, { data: partnerData, error: partnerError }, { data: recapData }] = await Promise.all([
        supabase.from('open_mics').select('id, title, slug, poster, date, time, venue, location, maps_url, capacity, status, registration_status').eq('published', true).eq('status', 'upcoming').gte('date', today).order('date', { ascending: true }),
        supabase.from('open_mics').select('id, date, created_at, status, time, slug').eq('published', true),
        supabase.from('events').select('id, title, slug, poster, date, time, venue, location, maps_url, description, status, ticket_sales_mode').eq('published', true).eq('status', 'upcoming').gte('date', today).order('date', { ascending: true }).limit(5),
        supabase.from('events').select('slug, status, date').eq('published', true).or(`status.eq.completed,and(status.eq.upcoming,date.lte.${today})`).order('date', { ascending: false }).order('time', { ascending: false }).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('komika').select('id, stage_name, slug, photo, photo_card, instagram_url, tiktok_url, youtube_url, specialties').eq('published', true).eq('status', 'active'),
        supabase.from('event_tickets').select('event_id, price, original_price').eq('status', 'active').eq('available_public', true),
        supabase.from('partner_page_public').select('id, name, logo_url, category, sort_order').order('sort_order', { ascending: true }).order('name', { ascending: true }),
        supabase.from('annual_recaps').select('year').eq('published', true).order('year', { ascending: false }).limit(1).maybeSingle(),
      ]);

      const micsList = (micData as HomeOpenMic[] | null) ?? [];
      const eventsList = (eventData as HomeEvent[] | null) ?? [];
      const komikaList = (komikaData as HomeKomika[] | null) ?? [];
      if (ticketError) console.error('Gagal memuat harga tiket Event Home.', ticketError);

      const prices: Record<string, { price: number; originalPrice: number | null }> = {};

      (ticketData as EventTicket[] | null)?.forEach((ticket) => {
        const current = prices[ticket.event_id];
        const ticketSavings = ticket.original_price !== null && ticket.original_price > ticket.price
          ? ticket.original_price - ticket.price
          : 0;
        const currentSavings = current?.originalPrice != null && current.originalPrice > current.price
          ? current.originalPrice - current.price
          : 0;
        if (current === undefined || ticket.price < current.price || (ticket.price === current.price && ticketSavings > currentSavings)) {
          prices[ticket.event_id] = { price: ticket.price, originalPrice: ticket.original_price };
        }
      });

      const randomKomika = shuffleItems(komikaList);

      const groupedPartners: Record<'sponsor' | 'support' | 'media_partner', HomePartner[]> = { sponsor: [], support: [], media_partner: [] };
      if (partnerError) {
        console.error('Gagal memuat partner Home.', partnerError);
      } else {
        (partnerData as HomePartner[] | null)?.forEach((partner) => {
          groupedPartners[partner.category].push(partner);
        });
      }

      setMics(micsList);
      setNumberedOpenMics((allMicData as NumberedOpenMic[] | null) ?? []);
      setEvents(eventsList);
      const completedEvent = (latestCompletedEventData as Pick<EventItem, 'slug' | 'status' | 'date'> | null) ?? null;
      setLatestCompletedEvent(completedEvent && getEventStatus(completedEvent.status, completedEvent.date) === 'completed' ? completedEvent : null);
      setKomika(randomKomika);
      setPartnersByCategory(groupedPartners);
      setTicketPrices(prices);
      setPublishedRecap((recapData as { year: number } | null) ?? null);

      if (micsList.length > 0) {
        const ids = micsList.map((m) => m.id);
        const { data: regs } = await supabase
          .from('open_mic_registrations')
          .select('open_mic_id')
          .in('open_mic_id', ids)
          .eq('status', 'confirmed')
          .neq('attendance_status', 'absent');
        const counts: Record<string, number> = {};
        (regs ?? []).forEach((r: { open_mic_id: string }) => {
          counts[r.open_mic_id] = (counts[r.open_mic_id] ?? 0) + 1;
        });
        setConfirmedCounts(counts);
      }

      setLoading(false);
    })();
  }, []);

  return (
    <div ref={revealRootRef} data-homepage-root="true" className="animate-fade-in">
      {/* HERO */}
      <section data-home-entrance="hero" className="hero-flag relative overflow-hidden text-white">
        <div className="hero-flag-glow hero-flag-glow-one" aria-hidden="true" />
        <div className="hero-flag-glow hero-flag-glow-two" aria-hidden="true" />
        <div className="hero-flag-wave hero-flag-wave-one" aria-hidden="true" />
        <div className="hero-flag-wave hero-flag-wave-two" aria-hidden="true" />
        <img src={settings.home_hero_watermark_url || settings.logo_url || '/assets/images/Logo-Standupindo-Cilegon-Biru.webp'} alt="" aria-hidden="true" data-home-entrance="hero-image" width={640} height={859} loading="eager" fetchPriority="high" className="hero-watermark" />

        <div className="container-app relative z-10 py-7 sm:py-10 lg:py-16">
          <div className="max-w-2xl animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-[11px] font-semibold ring-1 ring-white/20 backdrop-blur-sm sm:text-xs">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#FBBF24] text-[#0B1F44]">
                <Sparkles className="h-3 w-3" />
              </span>
              Standupindo Cilegon · Cilegon, Banten
            </div>
            <h1 className="mt-4 max-w-3xl text-[2.2rem] font-extrabold leading-[1.05] tracking-[-0.04em] text-white sm:mt-5 sm:text-4xl lg:text-[4rem]">
              {settings.home_hero_title?.trim() || 'Komunitas Stand Up Comedy Cilegon'}
            </h1>
            <p className="mt-4 max-w-2xl text-[13px] font-semibold leading-6 text-[#BFDBFE] sm:mt-5 sm:text-base sm:leading-7 lg:text-lg lg:leading-8">
              {settings.home_hero_description?.trim() || 'Dari Tawa, Jadi Karya. Menjadi ruang bertemunya komika, penikmat komedi, dan insan kreatif untuk berbagi tawa, mengembangkan potensi, serta membangun ekosistem stand up comedy di Cilegon.'}
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:mt-7 sm:flex-row">
              <button onClick={() => router.navigate('/open-mic')} className="home-open-mic-cta inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-bold text-[#0B1F44] shadow-[0_12px_24px_rgba(11,31,68,0.22)] transition-all hover:scale-[1.02] hover:shadow-[0_16px_28px_rgba(11,31,68,0.28)] active:scale-95">
                <span className="relative z-10 inline-flex items-center gap-2">
                  <Mic aria-hidden="true" className="home-hero-cta-icon home-hero-cta-icon-mic h-5 w-5 sm:h-[1.375rem] sm:w-[1.375rem]" /> Temukan Open Mic
                </span>
              </button>
              <button onClick={() => router.navigate('/event')} data-event-light-leak-active={activeLightLeakSlot === 'event-cta' ? 'true' : undefined} className="home-event-cta-light-leak inline-flex items-center justify-center gap-2 rounded-xl border border-white/35 bg-white/8 px-6 py-3.5 text-sm font-bold text-white backdrop-blur transition-all hover:bg-white/15 active:scale-95">
                <span className="relative z-10 inline-flex items-center gap-2">
                  <CalendarDays aria-hidden="true" className="home-hero-cta-icon home-hero-cta-icon-event h-5 w-5 sm:h-[1.375rem] sm:w-[1.375rem]" /> Lihat Event
                </span>
              </button>
            </div>
          </div>
        </div>
        <div className="relative z-10 h-px w-full bg-gradient-to-r from-transparent via-white/20 to-transparent" />
      </section>

      <div className="container-app py-8 space-y-10 sm:py-12 sm:space-y-14">
        {publishedRecap && (
          <section data-home-reveal data-home-entrance="recap" className="home-reveal">
            <button
              type="button"
              onClick={() => router.navigate(`/recap/${publishedRecap.year}`)}
              aria-label={`Buka Annual Recap ${publishedRecap.year}`}
              className="group flex w-full items-center justify-between gap-4 overflow-hidden rounded-2xl border border-cyan-900/20 bg-gradient-to-r from-[#0B1F44] via-[#123B55] to-[#155E63] px-5 py-5 text-left text-white shadow-[0_12px_28px_rgba(11,31,68,0.16)] transition hover:shadow-[0_16px_34px_rgba(11,31,68,0.22)] sm:px-7 sm:py-6"
            >
              <span className="min-w-0">
                <span className="inline-flex rounded-full border border-amber-200/40 bg-amber-300/15 px-2.5 py-1 text-[10px] font-bold uppercase text-amber-100">Cerita tahunan</span>
                <span className="mt-2 block text-xl font-black drop-shadow-[0_0_10px_rgba(103,232,249,0.8)] sm:text-2xl">Annual Recap {publishedRecap.year}</span>
                <span className="mt-1 block text-sm text-cyan-50/85">Lihat kembali panggung dan cerita komunitas tahun ini.</span>
              </span>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/10 transition group-hover:bg-white/20">
                <ArrowRight className="h-5 w-5" />
              </span>
            </button>
          </section>
        )}

        {/* EVENT MENDATANG */}
        <section data-home-reveal data-home-entrance="event" className={`home-reveal ${!loading && events.length === 0 ? 'home-empty-section' : ''}`}>
          {loading || events.length > 0 ? (
            <HomeSectionHeading
              eyebrow="Upcoming events"
              title="Event Mendatang"
              subtitle="Malam penuh tawa bersama komika terbaik."
              icon={<CalendarDays className="h-7 w-7" />}
              ariaLabel="Lihat semua Event"
              onClick={() => router.navigate('/event')}
            />
          ) : (
            <div className={`home-section-header flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:gap-4 sm:p-4 ${!loading ? 'home-empty-section-header' : ''}`}>
              <div className={`min-w-0 flex-1 ${!loading ? 'home-empty-section-title' : 'border-l-4 border-l-amber-600 pl-3 sm:pl-4'}`}><SectionHeader title="Event Mendatang" subtitle="Malam penuh tawa bersama komika terbaik." align={!loading ? 'center' : 'left'} /></div>
              <button type="button" onClick={() => router.navigate('/event')} aria-label="Lihat semua Event" className="mr-1 flex min-h-11 min-w-11 shrink-0 items-center justify-center text-amber-700 sm:mr-2"><CalendarDays aria-hidden="true" className="h-8 w-8 sm:h-9 sm:w-9" /></button>
              <button onClick={() => router.navigate('/event')} className="hidden items-center gap-1 text-sm font-semibold text-blue-700 hover:gap-2 transition-all sm:inline-flex">
                Lihat semua <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
          <div className={`home-section-content ${!loading && events.length === 0 ? '' : 'mt-6'}`}>
            {loading ? (
              <div className={`-mx-4 flex gap-4 overflow-x-auto pl-4 ${carouselEndPadding(5)} pt-4 pb-8 snap-x snap-mandatory scroll-px-4 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:p-0 lg:scroll-p-0`}>
                <div className="min-w-[260px] max-w-[260px] snap-start sm:min-w-[300px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
                <div className="min-w-[260px] max-w-[260px] snap-start sm:min-w-[300px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
                <div className="min-w-[260px] max-w-[260px] snap-start sm:min-w-[300px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
                <div className="min-w-[260px] max-w-[260px] snap-start sm:min-w-[300px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
                <div className="min-w-[260px] max-w-[260px] snap-start sm:min-w-[300px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
              </div>
            ) : events.length === 0 ? (
              <EmptyEventState
                action={latestCompletedEvent && (
                  <button type="button" onClick={() => router.navigate(`/event/${encodeURIComponent(latestCompletedEvent.slug)}/dokumentasi`)} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-bold text-blue-700 transition hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2">
                    Lihat Event Sebelumnya <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              />
            ) : (
              <AutoSlideRow intervalMs={2400} highlightActive highlightTone="blue" lightLeakSlot="event" activeLightLeakSlot={activeLightLeakSlot} className={`home-stagger -mx-4 flex gap-4 overflow-x-auto pl-4 ${carouselEndPadding(Math.min(events.length, 5))} pt-4 pb-8 snap-x snap-mandatory scroll-px-4 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-5 lg:overflow-visible lg:p-0 lg:scroll-p-0`}>
                {events.map((e) => (
                  <div key={e.id} className="min-w-[260px] max-w-[260px] shrink-0 snap-start grid grid-rows-1 sm:min-w-[300px] lg:min-w-0 lg:max-w-none">
                    <EventCard event={e} router={router} price={ticketPrices[e.id]?.price ?? (e.ticket_sales_mode === 'free' ? 0 : null)} originalPrice={ticketPrices[e.id]?.originalPrice} />
                  </div>
                ))}
              </AutoSlideRow>
            )}
          </div>
        </section>

        {/* OPEN MIC TERDEKAT */}
        <section data-home-reveal data-home-entrance="open-mic" className={`home-reveal ${!loading && mics.length === 0 ? 'home-empty-section' : ''}`}>
          {loading || mics.length > 0 ? (
            <HomeSectionHeading
              eyebrow="Open mic"
              title="Open Mic Terdekat"
              subtitle="Panggung terbuka untuk kamu tampil."
              icon={<Mic className="h-7 w-7" />}
              ariaLabel="Lihat semua Open Mic"
              onClick={() => router.navigate('/open-mic')}
            />
          ) : (
            <div className={`home-section-header flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:gap-4 sm:p-4 ${!loading ? 'home-empty-section-header' : ''}`}>
              <div className={`min-w-0 flex-1 ${!loading ? 'home-empty-section-title' : 'border-l-4 border-l-blue-700 pl-3 sm:pl-4'}`}><SectionHeader title="Open Mic Terdekat" subtitle="Panggung terbuka untuk kamu tampil." align={!loading ? 'center' : 'left'} /></div>
              <button type="button" onClick={() => router.navigate('/open-mic')} aria-label="Lihat semua Open Mic" className="mr-1 flex min-h-11 min-w-11 shrink-0 items-center justify-center text-blue-700 sm:mr-2"><Mic aria-hidden="true" className="h-8 w-8 sm:h-9 sm:w-9" /></button>
              <button onClick={() => router.navigate('/open-mic')} className="hidden items-center gap-1 text-sm font-semibold text-blue-700 hover:gap-2 transition-all sm:inline-flex">
                Lihat semua <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
          <div className={`home-section-content ${!loading && mics.length === 0 ? '' : 'mt-6'}`}>
            {loading ? (
              <div className={`-mx-4 flex gap-4 overflow-x-auto pl-4 ${carouselEndPadding(5)} pt-4 pb-8 snap-x snap-mandatory scroll-px-4 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:p-0 lg:scroll-p-0`}>
                <div className="min-w-[260px] max-w-[260px] snap-start sm:min-w-[300px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
                <div className="min-w-[260px] max-w-[260px] snap-start sm:min-w-[300px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
                <div className="min-w-[260px] max-w-[260px] snap-start sm:min-w-[300px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
                <div className="min-w-[260px] max-w-[260px] snap-start sm:min-w-[300px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
                <div className="min-w-[260px] max-w-[260px] snap-start sm:min-w-[300px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
              </div>
            ) : mics.length === 0 ? (
              <EmptyOpenMicState
                action={latestCompletedMic && (
                  <button
                    type="button"
                    onClick={() => router.navigate(`/open-mic/${encodeURIComponent(latestCompletedMic.slug)}#lineup`)}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-800 transition hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                  >
                    Lihat Lineup Open Mic Sebelumnya <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </button>
                )}
              />
            ) : (
              <AutoSlideRow intervalMs={2400} highlightActive highlightTone="blue" lightLeakSlot="open-mic" activeLightLeakSlot={activeLightLeakSlot} className={`home-stagger -mx-4 flex gap-4 overflow-x-auto pl-4 ${carouselEndPadding(Math.min(mics.length, 5))} pt-4 pb-8 snap-x snap-mandatory scroll-px-4 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-5 lg:overflow-visible lg:p-0 lg:scroll-p-0`}>
                {mics.slice(0, 5).map((m) => (
                  <div key={m.id} className="min-w-[260px] max-w-[260px] shrink-0 snap-start grid grid-rows-1 sm:min-w-[300px] lg:min-w-0 lg:max-w-none">
                    <OpenMicCard mic={m} openMicNumber={openMicNumbers.get(m.id)} confirmedCount={confirmedCounts[m.id] ?? 0} router={router} />
                  </div>
                ))}
              </AutoSlideRow>
            )}
          </div>
        </section>

        {/* KOMIKA */}
        <section data-home-reveal data-home-entrance="komika" className="home-reveal">
          <HomeSectionHeading
            eyebrow="Meet the talents"
            title="Komika"
            subtitle="Kenali talent Standupindo Cilegon."
            icon={<Drama className="h-7 w-7" />}
            ariaLabel="Lihat semua Komika"
            onClick={() => router.navigate('/komika')}
          />
          <div className="mt-6">
            {loading ? (
              <div className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory lg:grid lg:grid-cols-4 lg:overflow-visible lg:pb-0">
                <div className="min-w-[160px] max-w-[160px] snap-start sm:min-w-[180px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
                <div className="min-w-[160px] max-w-[160px] snap-start sm:min-w-[180px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
                <div className="min-w-[160px] max-w-[160px] snap-start sm:min-w-[180px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
                <div className="min-w-[160px] max-w-[160px] snap-start sm:min-w-[180px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
              </div>
            ) : komika.length === 0 ? (
              <EmptyState title="Belum ada komika." />
            ) : (
              <KomikaCoverflowCarousel komika={komika} router={router} />
            )}
          </div>
        </section>

        {settings.home_open_mic_ranking_enabled && <HomeOpenMicRanking />}

        <section data-home-reveal data-home-entrance="ccs" className="home-reveal">
          <CcsScheduleHighlights />
        </section>

        {/* PARTNERS */}
        {(partnersByCategory.sponsor.length > 0 || partnersByCategory.support.length > 0 || partnersByCategory.media_partner.length > 0) && (
          <section data-home-reveal data-home-entrance="partners" className="home-reveal">
            <div className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-[0_12px_28px_rgba(2,12,32,0.12)] sm:rounded-3xl sm:p-7">
              <SectionHeader title="Our Beloved Partner" subtitle="Mereka yang turut mendukung komitmen kami." align="center" />
              <div className="mt-4 border-t border-slate-100 pt-3 sm:mt-5 sm:pt-4">
                <PartnerMarqueeCollection partnersByCategory={partnersByCategory} showCategoryLabels={false} className="partner-marquee-embedded" />
              </div>
            </div>
          </section>
        )}

        {/* CTA COLLABORATION */}
        <section data-home-reveal data-home-entrance="collaboration" className="home-reveal">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 to-brand-800 px-6 py-12 text-center text-white sm:px-12 sm:py-16">
            <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.3) 0, transparent 40%)' }} />
            <div className="relative mx-auto max-w-xl">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20">
                <Handshake className="h-7 w-7" />
              </div>
              <h2 className="mt-5 text-2xl font-extrabold sm:text-3xl">Mau berkolaborasi dengan Standupindo Cilegon?</h2>
              <p className="mt-3 text-sm text-blue-100 sm:text-base">Mari berkolaborasi untuk sponsorship, event, atau partnership venue bersama kami.</p>
              <button onClick={() => router.navigate('/more/kerja-sama')} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-bold text-blue-700 shadow-lg transition hover:scale-[1.02] active:scale-95">
                Kerja Sama <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
