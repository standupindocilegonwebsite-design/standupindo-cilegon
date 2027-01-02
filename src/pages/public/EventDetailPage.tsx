import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Calendar, ChevronDown, ClipboardList, Clock, Info } from 'lucide-react';
import type { Router } from '@/lib/router';
import type { EventItem, EventLineupEntry, EventLineupRole, PartnerCategory, PublicEventPartner, PublicPartnerLogo } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { fetchPublicTicketOfferings, isPublicTicketSaleOpen, type PublicTicketOffering } from '@/lib/public-ticket-availability';
import { PageHeader } from '@/components/PageHeader';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LocationMapPanel } from '@/components/ui/LocationMapPanel';
import { ImageLightbox } from '@/components/ui/ImageLightbox';
import { ShareButton } from '@/components/ui/ShareButton';
import { NoSmokeAreaNotice } from '@/components/ui/NoSmokeAreaNotice';
import { SlidingTabIndicator } from '@/components/ui/SlidingTabIndicator';
import { PartnerMarqueeCollection } from '@/components/ui/PartnerMarquee';
import { formatDate, formatPrice, getEventStatus, safeExternalUrl } from '@/lib/format';
import { createEventStructuredData, seoDescription, setPageMetadata } from '@/lib/seo';
import { useAuth } from '@/lib/auth-context';

interface Props {
  router: Router;
  slug: string;
}

type PublicEventDetail = Pick<EventItem, 'id' | 'title' | 'slug' | 'poster' | 'date' | 'time' | 'venue' | 'location' | 'maps_url' | 'description' | 'event_rules' | 'documentation_photos' | 'status' | 'registration_status' | 'ticket_sales_mode'>;

function EventDocumentationGallery({ photos, eventTitle, eventDate, eventVenue, eventLocation, onOpenGallery }: { photos: string[]; eventTitle: string; eventDate: string; eventVenue: string; eventLocation: string; onOpenGallery: () => void }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [photoTransition, setPhotoTransition] = useState<{ from: string; to: string; visible: boolean } | null>(null);
  const [autoplayPaused, setAutoplayPaused] = useState(false);
  const [galleryVisible, setGalleryVisible] = useState(false);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const galleryRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const didSwipe = useRef(false);
  const resumeTimer = useRef<number | null>(null);
  const transitionFrame = useRef<number | null>(null);
  const transitionTimer = useRef<number | null>(null);

  const changeActivePhoto = useCallback((index: number) => {
    const from = photos[activeIndex];
    const to = photos[index];
    if (from && to && from !== to) {
      if (transitionFrame.current !== null) window.cancelAnimationFrame(transitionFrame.current);
      if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current);
      setPhotoTransition({ from, to, visible: false });
      transitionFrame.current = window.requestAnimationFrame(() => {
        setPhotoTransition({ from, to, visible: true });
        transitionFrame.current = null;
      });
      transitionTimer.current = window.setTimeout(() => {
        setPhotoTransition(null);
        transitionTimer.current = null;
      }, 700);
    }
    setActiveIndex(index);
  }, [activeIndex, photos]);

  useEffect(() => {
    const gallery = galleryRef.current;
    if (!gallery || typeof IntersectionObserver === 'undefined') {
      setGalleryVisible(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      setGalleryVisible(entry.isIntersecting);
    }, { rootMargin: '100px' });
    observer.observe(gallery);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const updatePageVisibility = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', updatePageVisibility);
    return () => document.removeEventListener('visibilitychange', updatePageVisibility);
  }, []);

  useEffect(() => {
    if (photos.length < 2 || autoplayPaused || !galleryVisible || !pageVisible || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      changeActivePhoto((activeIndex + 1) % photos.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeIndex, autoplayPaused, changeActivePhoto, galleryVisible, pageVisible, photos.length]);

  useEffect(() => () => {
    if (resumeTimer.current !== null) window.clearTimeout(resumeTimer.current);
    if (transitionFrame.current !== null) window.cancelAnimationFrame(transitionFrame.current);
    if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current);
  }, []);

  function pauseAutoplay() {
    if (resumeTimer.current !== null) window.clearTimeout(resumeTimer.current);
    setAutoplayPaused(true);
  }

  function resumeAutoplaySoon() {
    if (resumeTimer.current !== null) window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => {
      setAutoplayPaused(false);
      resumeTimer.current = null;
    }, 1600);
  }

  function movePhoto(direction: -1 | 1) {
    const nextIndex = (activeIndex + direction + photos.length) % photos.length;
    changeActivePhoto(nextIndex);
  }

  function finishSwipe(deltaX: number, deltaY: number) {
    if (Math.abs(deltaX) < 45 || Math.abs(deltaX) <= Math.abs(deltaY)) return;
    didSwipe.current = true;
    pauseAutoplay();
    movePhoto(deltaX < 0 ? 1 : -1);
    resumeAutoplaySoon();
  }

  const activePhoto = photos[activeIndex];

  return (
    <>
      <div className="space-y-3">
        <div
          ref={galleryRef}
          className="group relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-100 sm:aspect-[16/9]"
          onTouchStart={(event) => {
          pauseAutoplay();
          const touch = event.touches[0];
          if (touch) touchStart.current = { x: touch.clientX, y: touch.clientY };
          }}
          onTouchEnd={(event) => {
          const start = touchStart.current;
          const touch = event.changedTouches[0];
          touchStart.current = null;
          if (start && touch) finishSwipe(touch.clientX - start.x, touch.clientY - start.y);
          resumeAutoplaySoon();
          }}
          onTouchCancel={() => {
          touchStart.current = null;
          resumeAutoplaySoon();
          }}
        >
          <button
            type="button"
            onClick={() => {
              if (didSwipe.current) {
                didSwipe.current = false;
                return;
              }
              onOpenGallery();
            }}
            aria-label={`Lihat semua foto dokumentasi ${eventTitle}`}
            className="absolute inset-0 h-full w-full touch-pan-y focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-blue-500"
          >
            {photoTransition ? (
              <>
                <img
                  src={photoTransition.from}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <img
                  src={photoTransition.to}
                  alt={`${eventTitle} — dokumentasi ${activeIndex + 1}`}
                  className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-in-out motion-reduce:transition-none ${photoTransition.visible ? 'opacity-100' : 'opacity-0'}`}
                />
              </>
            ) : (
              <img
                src={activePhoto}
                alt={`${eventTitle} — dokumentasi ${activeIndex + 1}`}
                loading={activeIndex === 0 ? 'eager' : 'lazy'}
                className="h-full w-full object-cover"
              />
            )}
          </button>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-transparent px-4 pb-8 pt-20 sm:px-7 sm:pb-10 sm:pt-28">
            <p className="mb-2 w-fit rounded-sm bg-blue-600 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-white sm:text-xs">Dokumentasi</p>
            <h3 className="max-w-3xl text-xl font-extrabold leading-tight text-white drop-shadow sm:text-3xl">{eventTitle}</h3>
            <div className="mt-2 space-y-1 text-xs font-semibold leading-snug text-white/90 drop-shadow sm:text-sm">
              <p>{formatDate(eventDate)}</p>
              <p className="line-clamp-1">{eventVenue}{eventLocation ? `, ${eventLocation}` : ''}</p>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <p className="text-xs font-medium text-slate-300">Ketuk foto untuk membuka album dokumentasi lengkap</p>
        </div>
      </div>
    </>
  );
}

export function EventDetailPage({ router, slug }: Props) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [event, setEvent] = useState<PublicEventDetail | null>(null);
  const [targetParticipant, setTargetParticipant] = useState<{ id: string; registration_id: string; status: string } | null>(null);
  const [targetParticipantUnavailable, setTargetParticipantUnavailable] = useState(false);
  const [posterLightboxOpen, setPosterLightboxOpen] = useState(false);
  const [tickets, setTickets] = useState<PublicTicketOffering[]>([]);
  const [ticketLoadError, setTicketLoadError] = useState('');
  const [lineup, setLineup] = useState<EventLineupEntry[]>([]);
  const [lineupLoadError, setLineupLoadError] = useState('');
  const [partnersByRole, setPartnersByRole] = useState<Record<PartnerCategory, PublicPartnerLogo[]>>({ sponsor: [], support: [], media_partner: [] });
  const [infoTab, setInfoTab] = useState<'about' | 'rules'>('about');
  const [infoExpanded, setInfoExpanded] = useState(false);
  const infoTabsRef = useRef<HTMLDivElement>(null);
  const notificationParticipantId = router.query.get('notificationParticipantId');

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('events')
        .select('id, title, slug, poster, date, time, venue, location, maps_url, description, event_rules, documentation_photos, status, registration_status, ticket_sales_mode')
        .eq('slug', slug)
        .eq('published', true)
        .maybeSingle();
      const ev = data as PublicEventDetail | null;
      setEvent(ev);

      if (ev) {
        let publicTicketOfferings: PublicTicketOffering[] = [];
        if (notificationParticipantId) {
          const { data: participant, error: participantError } = await supabase.from('event_participants')
            .select('id, registration_id, status')
            .eq('id', notificationParticipantId)
            .eq('event_id', ev.id)
            .maybeSingle();
          if (participantError) {
            console.error('Failed to load linked member event registration', participantError);
            setTargetParticipantUnavailable(true);
          } else if (participant) {
            setTargetParticipant(participant);
            setTargetParticipantUnavailable(false);
          } else {
            setTargetParticipantUnavailable(true);
          }
        } else {
          setTargetParticipant(null);
          setTargetParticipantUnavailable(false);
        }
        let hasTicketOfferings = false;
        setTicketLoadError('');
        if (getEventStatus(ev.status, ev.date) === 'upcoming') {
          try {
            const offerings = await fetchPublicTicketOfferings(ev.id);
            offerings.sort((first, second) => first.sort_order - second.sort_order || first.price - second.price);
            publicTicketOfferings = offerings.filter((ticket) => ticket.available_public);
            setTickets(offerings);
            hasTicketOfferings = publicTicketOfferings.length > 0;
            setTicketLoadError('');
          } catch (ticketError) {
            console.error('Ketersediaan tiket untuk event gagal dimuat.', ticketError);
            setTickets([]);
            setTicketLoadError(ticketError instanceof Error
              ? ticketError.message
              : 'Ketersediaan tiket gagal diperiksa. Coba segarkan halaman.');
          }
        } else {
          setTickets([]);
          setTicketLoadError('');
        }

        const { data: lineupData, error: lineupError } = await supabase
          .from('event_lineups')
          .select('id, event_id, komika_id, performer_name, role_category, role_title, photo_url, external_url, sort_order, created_at, updated_at, komika:komika_id(stage_name, slug, photo, photo_card, instagram_url)')
          .eq('event_id', ev.id)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true });
        if (lineupError) {
          console.error('Failed to load event lineup', lineupError);
          setLineupLoadError('Informasi pengisi acara belum dapat dimuat. Coba segarkan halaman.');
        } else {
          setLineup((lineupData as unknown as EventLineupEntry[] | null) ?? []);
          setLineupLoadError('');
        }

        const { data: partnershipData, error: partnershipError } = await supabase
          .from('event_partner_public')
          .select('event_partnership_id, event_id, id, role, sort_order, created_at, name, logo_url, category')
          .eq('event_id', ev.id)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true });

        const groupedPartners: Record<PartnerCategory, PublicPartnerLogo[]> = { sponsor: [], support: [], media_partner: [] };
        if (partnershipError) {
          console.error('Failed to load public event partners', partnershipError);
        } else {
          (partnershipData as PublicEventPartner[] | null)?.forEach((entry) => {
            groupedPartners[entry.role].push({
              id: entry.id,
              name: entry.name,
              logo_url: entry.logo_url,
              category: entry.category,
              sort_order: entry.sort_order,
            });
          });
        }
        setPartnersByRole(groupedPartners);

        setPageMetadata({
          path: `/event/${encodeURIComponent(ev.slug)}`,
          title: `${ev.title} | Event Stand Up Comedy Cilegon | Standupindo Cilegon`,
          description: seoDescription(ev.description, hasTicketOfferings
            ? `${ev.title} di ${ev.venue}, ${ev.location}. Lihat jadwal, informasi acara, dan tiket yang tersedia bersama Standupindo Cilegon.`
            : `${ev.title} di ${ev.venue}, ${ev.location}. Lihat jadwal dan informasi acara bersama Standupindo Cilegon.`),
          image: ev.poster,
          structuredData: createEventStructuredData({
            path: `/event/${encodeURIComponent(ev.slug)}`,
            title: ev.title,
            description: seoDescription(ev.description, `${ev.title} di ${ev.venue}, ${ev.location}. Informasi acara bersama Standupindo Cilegon.`),
            image: ev.poster,
            date: ev.date,
            time: ev.time,
            venue: ev.venue,
            location: ev.location,
            status: getEventStatus(ev.status, ev.date),
            isAccessibleForFree: ev.ticket_sales_mode === 'free',
            offers: publicTicketOfferings.map((ticket) => ({
              name: ticket.name,
              price: ticket.price,
              inStock: ticket.available_public && isPublicTicketSaleOpen(ticket) && !ticket.sold_out && !ticket.temporarily_unavailable
                && (ticket.remaining_tickets === null || ticket.remaining_tickets > 0),
            })),
          }),
          breadcrumbs: [
            { name: 'Beranda', path: '/' },
            { name: 'Event', path: '/event' },
            { name: ev.title, path: `/event/${encodeURIComponent(ev.slug)}` },
          ],
        });
      }
      setLoading(false);
    })();
  }, [notificationParticipantId, slug, user?.id]);

  if (loading) {
    return (
      <div className="animate-fade-in">
        <PageHeader router={router} />
        <div className="container-app py-8"><LoadingSkeleton count={1} /></div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="animate-fade-in">
        <PageHeader router={router} title="Event tidak ditemukan" />
        <div className="container-app py-8"><EmptyState title="Event tidak ditemukan" /></div>
      </div>
    );
  }

  const onlineTickets = tickets.filter((ticket) => ticket.available_public);
  const availableOnlineTickets = onlineTickets.filter((ticket) => !ticket.sold_out && !ticket.temporarily_unavailable);
  const availableOtsTickets = tickets.filter((ticket) => ticket.available_ots && !ticket.sold_out && !ticket.temporarily_unavailable);
  const cheapestOnlineTicket = availableOnlineTickets.reduce<PublicTicketOffering | null>((cheapest, ticket) => {
    if (!cheapest || ticket.price < cheapest.price) return ticket;
    if (ticket.price > cheapest.price) return cheapest;
    const ticketSavings = ticket.original_price !== null && ticket.original_price > ticket.price
      ? ticket.original_price - ticket.price
      : 0;
    const cheapestSavings = cheapest.original_price !== null && cheapest.original_price > cheapest.price
      ? cheapest.original_price - cheapest.price
      : 0;
    return ticketSavings > cheapestSavings ? ticket : cheapest;
  }, null);
  const cheapestTicketPrice = cheapestOnlineTicket?.price ?? null;
  const cheapestOriginalPrice = cheapestOnlineTicket
    && cheapestOnlineTicket.price > 0
    && cheapestOnlineTicket.original_price !== null
    && cheapestOnlineTicket.original_price > cheapestOnlineTicket.price
    ? cheapestOnlineTicket.original_price
    : null;
  const cheapestOtsPrice = availableOtsTickets.length > 0
    ? Math.min(...availableOtsTickets.map((ticket) => ticket.ots_price ?? ticket.price))
    : null;
  const allCategoriesSoldOut = tickets.length > 0 && tickets.every((ticket) => ticket.sold_out);
  const isFreeEvent = tickets.length === 0 && event.ticket_sales_mode === 'free';
  const pageUrl = `${window.location.origin}/event/${event.slug}`;
  const currentStatus = getEventStatus(event.status, event.date);
  const participantRegistrationOpen = currentStatus === 'upcoming' && event.registration_status === 'open';
  const showFloatingTicketCta = currentStatus === 'upcoming' && !ticketLoadError && tickets.length > 0;
  const shareMessage = currentStatus === 'completed'
    ? `Terima kasih sudah menjadi bagian dari keseruan *${event.title}* bersama Standupindo Cilegon! 🙌\n\nKenangan dan informasi lengkap event:\n${pageUrl}`
    : currentStatus === 'upcoming'
      ? `🔥 SIAP-SIAP KETAWA!\n\n*${event.title}* bakal hadir di *${event.venue}${event.location ? `, ${event.location}` : ''}*!\n\n📅 ${formatDate(event.date)}\n⏰ *${event.time} WIB*\n\n🎟️ Tiket & info lengkap:\n${pageUrl}`
      : `Informasi *${event.title}* bersama Standupindo Cilegon.\n\nEvent ini dibatalkan. Informasi selengkapnya:\n${pageUrl}`;
  const documentationPhotos = [
    ...(event.poster ? [event.poster] : []),
    ...(event.documentation_photos ?? []),
  ];
  const lineupCategories: { key: EventLineupRole; label: string }[] = [
    { key: 'special_show', label: 'Special Show' },
    { key: 'guest_star', label: 'Guest Star' },
    { key: 'lineup', label: 'Lineup' },
    { key: 'judge', label: 'Juri' },
    { key: 'opener', label: 'Opener' },
    { key: 'mc_host', label: 'MC / Host' },
    { key: 'other', label: 'Lainnya' },
  ];

  return (
    <div className="animate-fade-in">
      <PageHeader router={router} title={event.title} />

      <div className="container-app space-y-6 py-6 sm:space-y-8 sm:py-8">
        {notificationParticipantId && <section className={`rounded-2xl border p-4 ${targetParticipant ? 'border-blue-300 bg-blue-50' : targetParticipantUnavailable ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-slate-50'}`} aria-live="polite">
          <p className="text-xs font-extrabold uppercase tracking-wide text-blue-800">Detail pendaftaran dari notifikasi</p>
          {targetParticipant
            ? <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold text-slate-900">Nomor {targetParticipant.registration_id}</p><StatusBadge status={targetParticipant.status} /></div>
            : targetParticipantUnavailable
              ? <p className="mt-1 text-sm font-semibold text-amber-900">Detail pendaftaran tidak tersedia atau tidak dapat diakses oleh akun ini.</p>
              : <p className="mt-1 text-sm text-slate-600">Memuat detail pendaftaran...</p>}
        </section>}
        {/* Poster + meta */}
        <div className="grid gap-3 lg:grid-cols-5 lg:gap-4">
          <div className="lg:col-span-2">
            <div>
              {event.poster ? (
                <button
                  onClick={() => currentStatus === 'completed' ? router.navigate(`/event/${encodeURIComponent(event.slug)}/dokumentasi`) : setPosterLightboxOpen(true)}
                  aria-label={currentStatus === 'completed' ? `Lihat dokumentasi ${event.title}` : `Lihat poster ${event.title}`}
                  className="block w-full"
                >
                  <img src={event.poster} alt={`${event.title} poster`} className="block h-auto w-full" />
                </button>
              ) : (
                <div className="aspect-[4/3] w-full" />
              )}
            </div>
          </div>
          <div className="space-y-4 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={currentStatus === 'upcoming' ? '[&>span]:!bg-white/10 [&>span]:!text-sky-200 [&>span]:!ring-white/20' : ''}>
                <StatusBadge status={currentStatus} />
              </span>
              <ShareButton
                title={`${event.title} — Standupindo Cilegon`}
                text={shareMessage}
                url={pageUrl}
                image={event.poster}
                className="!rounded-lg !border-amber-300 !bg-amber-400 !p-2 !shadow-sm hover:!border-amber-200 hover:!bg-amber-300 [&>svg]:!text-slate-950"
              />
            </div>
            <div className="space-y-0 overflow-hidden rounded-2xl border border-slate-200 bg-white text-sm text-slate-600 shadow-[0_8px_22px_rgba(15,23,42,0.05)]">
              <div className="flex items-center gap-2.5 px-3.5 py-3"><Calendar className="h-5 w-5 shrink-0 text-blue-600" /> <span>{formatDate(event.date)}</span></div>
              <div className="flex items-center gap-2.5 border-t border-slate-100 px-3.5 py-3"><Clock className="h-5 w-5 shrink-0 text-blue-600" /> <span>{event.time} WIB</span></div>
              <div className="min-w-0 border-t border-slate-100"><LocationMapPanel venue={event.venue} location={event.location} mapsUrl={event.maps_url} title={event.title} completed={currentStatus === 'completed'} locationClassName="gap-2.5 !rounded-none !border-0 !shadow-none !px-3.5 !py-3" /></div>
            </div>
            {currentStatus === 'upcoming' && !ticketLoadError && isFreeEvent && <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">Acara gratis. Tidak perlu membeli tiket.</p>}
            {currentStatus === 'upcoming' && !ticketLoadError && tickets.length === 0 && event.ticket_sales_mode === 'paid' && <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-900">Tiket belum tersedia. Penjualan tiket mungkin belum dibuka atau kategori tiket masih disiapkan.</p>}
            {ticketLoadError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{ticketLoadError}</p>}
            {currentStatus === 'upcoming' && allCategoriesSoldOut && <p role="status" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">Seluruh kategori tiket yang ditawarkan sudah sold out.</p>}
            {currentStatus === 'upcoming' && onlineTickets.length === 0 && availableOtsTickets.length > 0 && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-900">Penjualan tiket online sudah ditutup. Tiket OTS masih tersedia mulai {formatPrice(cheapestOtsPrice ?? 0)} dan dapat dibeli langsung di lokasi.</p>}
            {currentStatus !== 'completed' && <NoSmokeAreaNotice detail context="event" />}

            {currentStatus === 'upcoming' && (
              <div className="space-y-2">
                {!ticketLoadError && tickets.length > 0 && (
                  <button type="button" onClick={() => router.navigate(`/event/${event.slug}/tiket`)} className="btn-primary event-ticket-light-leak group hidden w-full !min-h-[4.5rem] items-center justify-between !rounded-2xl !bg-gradient-to-r !from-blue-700 !via-blue-600 !to-indigo-600 !px-5 !py-3 text-left shadow-[0_12px_26px_rgba(37,99,235,0.36)] ring-1 ring-blue-500/30 transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_16px_32px_rgba(37,99,235,0.44)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:ring-offset-2 active:translate-y-0 active:scale-[0.99] md:flex">
                    <span className="min-w-0">
                      <span className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-100">{cheapestTicketPrice === null ? 'Informasi Tiket' : 'Harga Online Mulai Dari'}</span>
                      {cheapestTicketPrice === null ? (
                        <span className="mt-0.5 block text-xl font-black leading-tight text-white">Lihat status kategori</span>
                      ) : (
                        <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          {cheapestOriginalPrice !== null && <span className="text-sm font-semibold text-blue-100/80 line-through decoration-red-300 decoration-2">{formatPrice(cheapestOriginalPrice)}</span>}
                          <span className="text-xl font-black leading-tight text-white">{cheapestTicketPrice === 0 ? 'Gratis' : formatPrice(cheapestTicketPrice)}</span>
                        </span>
                      )}
                    </span>
                    <span className="ml-4 inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-white/40 bg-white px-4 text-sm font-extrabold text-blue-800 shadow-sm transition group-hover:bg-blue-50">{cheapestTicketPrice === null ? 'Lihat Tiket' : 'Pilih Tiket'} <ArrowRight className="h-4 w-4" /></span>
                  </button>
                )}
                {event.registration_status === 'open' && <button type="button" onClick={() => router.navigate(`/event/${event.slug}/daftar`)} className="btn-secondary hidden w-full !py-3.5 text-base md:flex">Daftar sebagai Peserta</button>}
              </div>
            )}
          </div>
        </div>

        {(showFloatingTicketCta || participantRegistrationOpen) && createPortal(
          <div className="fixed inset-x-0 z-30 px-4 md:hidden" style={{ bottom: 'var(--mobile-nav-clearance, calc(7.5rem + var(--safe-bottom)))' }}>
            <div className="mx-auto max-w-3xl">
              {showFloatingTicketCta && participantRegistrationOpen ? (
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => router.navigate(`/event/${event.slug}/tiket`)} className="group flex min-h-[4.25rem] min-w-0 items-center justify-between gap-1.5 rounded-2xl border border-blue-500 bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-600 px-2.5 py-2 text-left shadow-[0_10px_24px_rgba(29,78,216,0.34)] ring-1 ring-white/30 transition hover:from-blue-800 hover:via-blue-700 hover:to-indigo-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:ring-offset-2 active:scale-[0.99] sm:px-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[9px] font-extrabold uppercase tracking-[0.1em] text-blue-100">{cheapestTicketPrice === null ? 'Informasi Tiket' : 'Tiket Mulai Dari'}</span>
                      {cheapestTicketPrice === null ? (
                        <span className="block truncate text-sm font-black leading-tight text-white">Lihat kategori</span>
                      ) : (
                        <span className="flex flex-wrap items-baseline gap-x-1">
                          {cheapestOriginalPrice !== null && <span className="text-[9px] font-semibold text-blue-100/80 line-through decoration-red-300 decoration-2">{formatPrice(cheapestOriginalPrice)}</span>}
                          <span className="truncate text-sm font-black leading-tight text-white">{cheapestTicketPrice === 0 ? 'Gratis' : formatPrice(cheapestTicketPrice)}</span>
                        </span>
                      )}
                      <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-white/90">{cheapestTicketPrice === null ? 'Lihat Tiket' : 'Pilih Tiket'} <ArrowRight className="h-3 w-3" /></span>
                    </span>
                  </button>
                  <button type="button" onClick={() => router.navigate(`/event/${event.slug}/daftar`)} className="group flex min-h-[4.25rem] min-w-0 items-center justify-between gap-1.5 rounded-2xl border border-blue-200 bg-white px-2.5 py-2 text-left shadow-[0_8px_20px_rgba(15,23,42,0.12)] ring-1 ring-white/30 transition hover:border-blue-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:ring-offset-2 active:scale-[0.99] sm:px-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[9px] font-extrabold uppercase tracking-[0.1em] text-blue-700">Peserta Event</span>
                      <span className="mt-1 flex items-center gap-1 text-xs font-black leading-tight text-slate-900"><ClipboardList className="h-4 w-4 shrink-0 text-blue-700" /><span className="truncate">Daftar</span><ArrowRight className="h-3 w-3 shrink-0 text-blue-700" /></span>
                    </span>
                  </button>
                </div>
              ) : showFloatingTicketCta ? (
                <button type="button" onClick={() => router.navigate(`/event/${event.slug}/tiket`)} className="btn-primary event-ticket-light-leak group flex w-full !min-h-[4rem] items-center justify-between !rounded-2xl !bg-gradient-to-r !from-blue-700 !via-blue-600 !to-indigo-600 !px-4 !py-2.5 text-left shadow-[0_12px_30px_rgba(29,78,216,0.46)] ring-1 ring-white/30 transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_16px_36px_rgba(29,78,216,0.54)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:ring-offset-2 active:translate-y-0 active:scale-[0.99]">
                  <span className="min-w-0">
                    <span className="block text-[9px] font-extrabold uppercase tracking-[0.14em] text-blue-100">{cheapestTicketPrice === null ? 'Informasi Tiket' : 'Harga Online Mulai Dari'}</span>
                    {cheapestTicketPrice === null ? (
                      <span className="block text-lg font-black leading-tight text-white">Lihat status kategori</span>
                    ) : (
                      <span className="flex flex-wrap items-baseline gap-x-1.5">
                        {cheapestOriginalPrice !== null && <span className="text-[10px] font-semibold text-blue-100/80 line-through decoration-red-300 decoration-2">{formatPrice(cheapestOriginalPrice)}</span>}
                        <span className="text-lg font-black leading-tight text-white">{formatPrice(cheapestTicketPrice)}</span>
                      </span>
                    )}
                  </span>
                  <span className="ml-3 inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/40 bg-white px-3 text-xs font-extrabold text-blue-800 shadow-sm">{cheapestTicketPrice === null ? 'Lihat Tiket' : 'Pilih Tiket'} <ArrowRight className="h-4 w-4" /></span>
                </button>
              ) : (
                <button type="button" onClick={() => router.navigate(`/event/${event.slug}/daftar`)} className="group flex w-full items-center justify-between rounded-2xl border border-blue-500 bg-gradient-to-r from-blue-800 via-blue-700 to-indigo-700 px-3 py-2.5 text-left shadow-[0_12px_30px_rgba(29,78,216,0.46)] ring-1 ring-white/30 transition-all duration-200 hover:-translate-y-0.5 hover:from-blue-900 hover:via-blue-800 hover:to-indigo-800 hover:shadow-[0_16px_36px_rgba(29,78,216,0.54)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:ring-offset-2 active:translate-y-0 active:scale-[0.99] sm:px-4">
                  <span className="min-w-0">
                    <span className="block truncate text-[9px] font-extrabold uppercase tracking-[0.12em] text-blue-100">{event.title}</span>
                    <span className="mt-0.5 inline-flex items-center gap-2 text-base font-black leading-tight text-white"><ClipboardList className="h-5 w-5 shrink-0" /> Daftar sebagai Peserta</span>
                  </span>
                  <span className="ml-2 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border-2 border-white bg-white px-3 text-xs font-extrabold text-blue-800 shadow-[0_2px_8px_rgba(15,23,42,0.2)] sm:ml-3 sm:px-4">Daftar <ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}

        <section data-scroll-reveal className="scroll-reveal !mt-3">
          <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.05)]">
            <div ref={infoTabsRef} data-sliding-indicator-theme="blue-600" className="relative isolate flex gap-1 bg-slate-100 p-1" role="tablist" aria-label="Informasi event">
            <SlidingTabIndicator trackRef={infoTabsRef} activeId={infoTab} className="rounded-xl bg-blue-600 shadow-[0_6px_14px_rgba(37,99,235,0.24)]" />
            <button
              type="button"
              role="tab"
              aria-selected={infoTab === 'about'}
              data-sliding-tab="about"
              onClick={() => { if (infoTab === 'about') setInfoExpanded((current) => !current); else { setInfoTab('about'); setInfoExpanded(true); } }}
              className={`relative z-10 flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-left transition-all sm:justify-start sm:px-4 ${infoTab === 'about' ? 'bg-transparent text-white shadow-none' : 'text-slate-700 hover:bg-white'}`}
            >
              <Info className="h-4 w-4 shrink-0" />
              <span className="truncate text-xs font-extrabold sm:text-sm">About Event</span>
              <ChevronDown className={`ml-auto h-4 w-4 shrink-0 transition-transform ${infoTab === 'about' && infoExpanded ? 'rotate-180' : ''}`} />
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={infoTab === 'rules'}
              data-sliding-tab="rules"
              onClick={() => { if (infoTab === 'rules') setInfoExpanded((current) => !current); else { setInfoTab('rules'); setInfoExpanded(true); } }}
              className={`relative z-10 flex min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-left transition-all sm:justify-start sm:px-4 ${infoTab === 'rules' ? 'bg-transparent text-white shadow-none' : 'text-slate-700 hover:bg-white'}`}
            >
              <ClipboardList className="h-4 w-4 shrink-0" />
              <span className="truncate text-xs font-extrabold sm:text-sm">Peraturan</span>
              <ChevronDown className={`ml-auto h-4 w-4 shrink-0 transition-transform ${infoTab === 'rules' && infoExpanded ? 'rotate-180' : ''}`} />
            </button>
            </div>

            {infoExpanded && <div role="tabpanel" className="border-t border-slate-200 bg-white p-4 sm:p-6">
                <h2 className="text-lg font-extrabold text-slate-900 sm:text-xl">{infoTab === 'about' ? 'About Event' : 'Peraturan'}</h2>
                <div className="mt-3 text-sm leading-relaxed text-slate-700 sm:text-base">
                  {infoTab === 'about' ? (
                    event.description ? <p className="whitespace-pre-line">{event.description}</p> : <EmptyState title="Informasi tentang event belum tersedia." />
                  ) : (
                    event.event_rules?.trim() ? <p className="whitespace-pre-line">{event.event_rules}</p> : <EmptyState title="Peraturan event belum tersedia." />
                  )}
                </div>
              </div>}
          </div>
        </section>

        {lineupLoadError && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">{lineupLoadError}</p>}
        {lineup.length > 0 && (
          <section data-scroll-reveal className="scroll-reveal">
            <div className="mb-5 flex items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-blue-200 sm:text-xs">Lineup Resmi</p>
                <h2 className="mt-1 text-xl font-black tracking-tight text-white sm:text-2xl">Pengisi Acara</h2>
              </div>
              <span className="shrink-0 text-sm font-black text-white sm:text-base">
                {lineup.length} Pengisi
              </span>
            </div>
            <div className="space-y-6 sm:space-y-7">
              {lineupCategories.map(({ key, label }) => {
                const categoryLineup = lineup.filter((entry) => entry.role_category === key);
                if (categoryLineup.length === 0) return null;
                return <div key={key} className="space-y-3">
                  <div className="flex items-center gap-2.5">
                    <span className="h-5 w-1 shrink-0 rounded-full bg-gradient-to-b from-blue-600 to-violet-500" />
                    <h3 className="text-base font-extrabold text-slate-100 sm:text-lg">{label}</h3>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-500">{categoryLineup.length}</span>
                    <span className="h-px flex-1 bg-gradient-to-r from-white/30 to-transparent" />
                  </div>
                  <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3 lg:grid-cols-5">
                    {categoryLineup.map((entry) => {
                      const member = Array.isArray(entry.komika) ? entry.komika[0] : entry.komika;
                      const name = entry.performer_name || member?.stage_name || 'Pengisi Acara';
                      const photo = member?.photo_card || member?.photo || entry.photo_url;
                      const externalUrl = safeExternalUrl(entry.external_url);
                      const performerCardClass = 'group relative isolate aspect-[3/5] min-w-0 overflow-hidden bg-slate-900 text-left shadow-[0_8px_18px_rgba(2,12,32,0.35)]';
                      const performerCard = (
                        <>
                          {photo ? (
                            <img
                              src={photo}
                              alt={name}
                              loading="lazy"
                              className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
                            />
                          ) : (
                            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-blue-300 via-blue-600 to-indigo-950 text-6xl font-black text-white">
                              {name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,transparent_40%,rgba(11,31,68,0.32)_58%,rgba(11,31,68,0.88)_82%,rgba(11,31,68,0.99)_100%)]" />
                          <div className="absolute inset-x-0 bottom-0 min-w-0 p-2.5 text-center text-white sm:p-3">
                            <p className="line-clamp-2 break-words text-base font-black leading-tight tracking-[-0.025em] text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)] sm:text-lg">{name}</p>
                            {key === 'other' && entry.role_title && <p className="mt-1 line-clamp-2 text-xs font-semibold text-white [text-shadow:0_1px_5px_rgba(0,0,0,0.9)]">{entry.role_title}</p>}
                          </div>
                        </>
                      );
                      return member?.slug ? (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => router.navigate(`/komika/${member.slug}`)}
                          aria-label={`Lihat profil ${name}`}
                          className={`${performerCardClass} cursor-pointer transition-transform duration-300 active:scale-[0.99] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900`}
                        >
                          {performerCard}
                        </button>
                      ) : externalUrl ? (
                        <a
                          key={entry.id}
                          href={externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Buka link ${name}`}
                          className={`${performerCardClass} cursor-pointer transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900`}
                        >
                          {performerCard}
                        </a>
                      ) : (
                        <div key={entry.id} className={performerCardClass}>
                          {performerCard}
                        </div>
                      );
                    })}
                  </div>
                </div>;
              })}
            </div>
          </section>
        )}

        {currentStatus === 'completed' ? (
          <section data-scroll-reveal className="scroll-reveal border-t border-white/20 pt-8 sm:pt-10">
            <div className="mb-4 flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-200">Kenangan acara</p>
                <h2 className="mt-1 text-xl font-extrabold text-white sm:text-2xl">Foto Dokumentasi</h2>
              </div>
            </div>
            {documentationPhotos.length > 0 ? (
              <EventDocumentationGallery
                photos={documentationPhotos}
                eventTitle={event.title}
                eventDate={event.date}
                eventVenue={event.venue}
                eventLocation={event.location}
                onOpenGallery={() => router.navigate(`/event/${encodeURIComponent(event.slug)}/dokumentasi`)}
              />
            ) : (
              <EmptyState title="Foto dokumentasi belum tersedia." />
            )}
          </section>
        ) : null}

        {/* Partnership */}
        {(['sponsor', 'support', 'media_partner'] as const).some((role) => partnersByRole[role].length > 0) && (
          <section data-scroll-reveal className="scroll-reveal space-y-4 border-t border-white/20 pt-8 sm:pt-10">
            <h2 className="text-xl font-bold text-white">Partner Event</h2>
            <PartnerMarqueeCollection partnersByCategory={partnersByRole} />
          </section>
        )}
      </div>
      {event.poster && (
        <ImageLightbox
          src={event.poster}
          alt={`${event.title} poster`}
          open={posterLightboxOpen}
          onClose={() => setPosterLightboxOpen(false)}
        />
      )}
    </div>
  );
}
