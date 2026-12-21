import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Info, MapPin, Search } from 'lucide-react';
import { useHistoryEntryState, useRestoreScrollPosition, type Router } from '@/lib/router';
import type { EventItem, EventLineupEntry, EventTicket } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { EventCard } from '@/components/cards/EventCard';
import { AutoSlideRow } from '@/components/AutoSlideRow';
import { OverflowMarqueeText } from '@/components/ui/OverflowMarqueeText';
import { EventPosterFallback } from '@/components/cards/EventPosterFallback';
import { PageHeader } from '@/components/PageHeader';
import { AnimatedCount } from '@/components/ui/AnimatedCount';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { EmptyEventState } from '@/components/ui/EmptyEventState';
import { Modal } from '@/components/ui/Modal';
import { formatDate, getEventStatus } from '@/lib/format';

type EventSearchLineupEntry = Pick<EventLineupEntry, 'event_id' | 'performer_name' | 'role_category' | 'role_title'> & {
  komika?: { stage_name: string } | { stage_name: string }[] | null;
};

export function EventPage({ router }: { router: Router }) {
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [lineupSearchText, setLineupSearchText] = useState<Record<string, string>>({});
  const [lineupSearchError, setLineupSearchError] = useState(false);
  const [ticketPrices, setTicketPrices] = useState<Record<string, { price: number; originalPrice: number | null }>>({});
  const [upcomingSearch, setUpcomingSearch] = useHistoryEntryState('event-upcoming-search', '');
  const [completedSearch, setCompletedSearch] = useHistoryEntryState('event-completed-search', '');
  const [upcomingSearchInfoOpen, setUpcomingSearchInfoOpen] = useState(false);
  const [completedSearchInfoOpen, setCompletedSearchInfoOpen] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [notificationTargetError, setNotificationTargetError] = useState('');
  const handledNotificationParticipantId = useRef<string | null>(null);
  const navigateRef = useRef(router.navigate);
  navigateRef.current = router.navigate;
  const notificationParticipantId = router.query.get('notificationParticipantId');

  useEffect(() => {
    if (!notificationParticipantId || handledNotificationParticipantId.current === notificationParticipantId) return;
    handledNotificationParticipantId.current = notificationParticipantId;
    let active = true;
    void (async () => {
      const { data, error } = await supabase.from('event_participants')
        .select('id, events(slug)')
        .eq('id', notificationParticipantId)
        .maybeSingle();
      if (!active) return;
      const eventSlug = (data?.events as { slug?: string } | null)?.slug;
      if (error || !eventSlug) {
        if (error) console.error('Failed to resolve linked member event notification', error);
        setNotificationTargetError('Pendaftaran event dari notifikasi sudah tidak tersedia atau tidak dapat diakses oleh akun ini.');
        return;
      }
      navigateRef.current(`/event/${encodeURIComponent(eventSlug)}?notificationParticipantId=${encodeURIComponent(notificationParticipantId)}`);
    })();
    return () => { active = false; };
  }, [notificationParticipantId]);

  useEffect(() => {
    (async () => {
      const loadPublishedEvents = async () => {
        const pageSize = 1000;
        const allEvents: EventItem[] = [];

        for (let from = 0; ; from += pageSize) {
          const { data, error } = await supabase
            .from('events')
            .select('id, title, slug, poster, date, time, venue, location, maps_url, description, status, registration_status, published, ticket_sales_mode, created_at')
            .eq('published', true)
            .order('date', { ascending: true })
            .range(from, from + pageSize - 1);

          if (error) return { data: [] as EventItem[], error };

          const page = (data as EventItem[] | null) ?? [];
          allEvents.push(...page);
          if (page.length < pageSize) return { data: allEvents, error: null };
        }
      };

      const [{ data: eventData, error: eventError }, { data: ticketData }] = await Promise.all([
        loadPublishedEvents(),
        supabase.from('event_tickets').select('event_id, price, original_price').eq('status', 'active').eq('available_public', true).order('price', { ascending: true }),
      ]);

      setLoadError(Boolean(eventError));
      const eventsList = eventData;
      const searchableEventIds = eventsList
        .filter((event) => ['upcoming', 'completed'].includes(getEventStatus(event.status, event.date)))
        .map((event) => event.id);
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

      if (searchableEventIds.length > 0) {
        const pageSize = 1000;
        const allLineupEntries: EventSearchLineupEntry[] = [];
        let lineupLoadFailed = false;

        for (let from = 0; ; from += pageSize) {
          const { data, error } = await supabase
            .from('event_lineups')
            .select('event_id, performer_name, role_category, role_title, komika:komika_id(stage_name)')
            .in('event_id', searchableEventIds)
            .range(from, from + pageSize - 1);

          if (error) {
            console.error('Failed to load event lineup search data', error);
            lineupLoadFailed = true;
            break;
          }

          const page = (data as unknown as EventSearchLineupEntry[] | null) ?? [];
          allLineupEntries.push(...page);
          if (page.length < pageSize) break;
        }

        if (lineupLoadFailed) {
          setLineupSearchError(true);
        } else {
          const searchTextByEvent: Record<string, string[]> = {};
          allLineupEntries.forEach((entry) => {
            const linkedMembers = Array.isArray(entry.komika) ? entry.komika : entry.komika ? [entry.komika] : [];
            const text = [
              entry.performer_name,
              ...linkedMembers.map((member) => member.stage_name),
              entry.role_category,
              entry.role_title,
            ].filter(Boolean).join(' ');
            (searchTextByEvent[entry.event_id] ??= []).push(text);
          });
          setLineupSearchText(
            Object.fromEntries(Object.entries(searchTextByEvent).map(([eventId, entries]) => [eventId, entries.join(' ')])),
          );
        }
      }

      setEvents(eventsList);
      setTicketPrices(prices);
      setLoading(false);
    })();
  }, []);

  const matchesEventSearch = (event: EventItem, query: string) => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return true;
    const date = new Date(`${event.date}T00:00:00`);
    const shortDate = Number.isNaN(date.getTime())
      ? ''
      : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
    const searchableText = [
      event.title,
      event.venue,
      event.location,
      event.date,
      formatDate(event.date),
      shortDate,
      event.time,
      event.date.slice(0, 4),
      lineupSearchText[event.id],
    ].filter(Boolean).join(' ').replace(/\s+/g, ' ').toLocaleLowerCase();
    return searchableText.includes(normalizedQuery);
  };
  const upcoming = events.filter((e) => getEventStatus(e.status, e.date) === 'upcoming' && matchesEventSearch(e, upcomingSearch));
  const completedEvents = events
    .filter((e) => getEventStatus(e.status, e.date) === 'completed')
    .sort((a, b) => {
      const dateOrder = b.date.localeCompare(a.date);
      if (dateOrder !== 0) return dateOrder;
      const timeOrder = (b.time ?? '').localeCompare(a.time ?? '');
      if (timeOrder !== 0) return timeOrder;
      return (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id.localeCompare(a.id);
    });
  const completed = completedEvents.filter((event) => matchesEventSearch(event, completedSearch));
  const latestCompletedEvent = completedEvents[0];
  const hasCompletedEvents = completedEvents.length > 0;

  useEffect(() => {
    if (loading || window.location.hash !== '#completed-events' || !hasCompletedEvents) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById('completed-events');
      if (!target) return;
      const top = target.getBoundingClientRect().top + window.scrollY - 96;
      window.scrollTo(0, Math.max(0, top));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hasCompletedEvents, loading]);

  useRestoreScrollPosition(router, !loading);

  return (
    <div className="animate-fade-in">
      <PageHeader router={router} title="Event" subtitle="Malam penuh tawa bersama komika terbaik Cilegon." />

      <div className="container-app py-6 space-y-8 sm:py-8 sm:space-y-10">
        {notificationParticipantId && notificationTargetError && <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">{notificationTargetError}</p>}
        <section data-scroll-reveal className="scroll-reveal">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              <h2 className="text-xl font-bold text-white">Mendatang</h2>
              <button
                type="button"
                onClick={() => setUpcomingSearchInfoOpen(true)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-blue-200 transition hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                aria-label="Informasi pencarian event mendatang"
                title="Informasi pencarian event mendatang"
              >
                <Info className="h-4 w-4" />
              </button>
            </div>
            <span aria-label={`${upcoming.length} event mendatang`} className="inline-flex h-10 min-w-10 items-center justify-center rounded-full border-2 border-blue-700 bg-white px-2 text-lg font-black leading-none tabular-nums text-blue-800 shadow-md">{upcoming.length}</span>
          </div>
          <div className="relative mb-4"><Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type="search" value={upcomingSearch} onChange={(event) => setUpcomingSearch(event.target.value)} placeholder="Cari event mendatang..." className="input-field !pl-11" aria-label="Cari event mendatang" /></div>
          <Modal
            open={upcomingSearchInfoOpen}
            onClose={() => setUpcomingSearchInfoOpen(false)}
            title="Apa yang Bisa Dicari?"
            titleEyebrow="Pencarian Event Mendatang"
            size="lg"
            headerClassName="!bg-gradient-to-br !from-blue-700 !via-blue-800 !to-blue-900 !px-4 !pb-3 !pt-3 sm:!px-6 sm:!pb-4 sm:!pt-4"
            titleClassName="!text-lg !font-black !text-white sm:!text-xl"
            titleEyebrowClassName="!mb-1 !text-blue-200"
            closeButtonClassName="!bg-white/15 !text-white hover:!bg-white/25 hover:!text-white"
            panelClassName="!max-w-xl"
          >
            <div className="space-y-4">
              <p className="text-sm leading-6 text-slate-600">Cari event mendatang berdasarkan informasi event maupun nama pengisi acara. Hasil yang cocok akan ditampilkan sebagai kartu event.</p>
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-3"><h3 className="text-sm font-extrabold text-slate-900">Yang bisa dicari</h3></div>
                <div className="grid gap-3 p-3.5 sm:grid-cols-2">
                  <ul className="space-y-1.5 text-xs font-semibold leading-5 text-slate-700">
                    <li>• Judul atau nama event</li>
                    <li>• Venue atau lokasi</li>
                    <li>• Tanggal, bulan, atau tahun</li>
                    <li>• Jam acara</li>
                  </ul>
                  <ul className="space-y-1.5 text-xs font-semibold leading-5 text-slate-700">
                    <li>• Nama pengisi acara / komika</li>
                    <li>• Nama panggung komika</li>
                    <li>• Peran pengisi acara</li>
                    <li>• Kategori peran</li>
                  </ul>
                </div>
              </section>
              <section className="rounded-2xl border border-slate-200 bg-white p-3.5">
                <h3 className="text-sm font-extrabold text-slate-900">Cara pencarian bekerja</h3>
                <ul className="mt-2 space-y-1.5 text-xs leading-5 text-slate-600">
                  <li>• Tidak membedakan huruf besar dan kecil.</li>
                  <li>• Bisa memakai sebagian kata, tidak harus mengetik lengkap.</li>
                  <li>• Pencarian tanggal mendukung format tanggal yang ditampilkan dan tahun, misalnya <span className="font-bold text-slate-700">7 Nov 2026</span> atau <span className="font-bold text-slate-700">2026</span>.</li>
                  <li>• Hapus kata pencarian untuk menampilkan kembali semua event mendatang.</li>
                </ul>
              </section>
              <button type="button" onClick={() => setUpcomingSearchInfoOpen(false)} className="btn-primary min-h-11 w-full justify-center">Mengerti</button>
            </div>
          </Modal>
          {lineupSearchError && <p role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">Data pengisi acara belum dapat dimuat, sehingga pencarian nama komika mungkin tidak lengkap.</p>}
          {loading ? (
            <div className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory lg:grid lg:grid-cols-3 lg:overflow-visible lg:pb-0">
              <div className="min-w-[270px] max-w-[270px] snap-start sm:min-w-[300px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
              <div className="min-w-[270px] max-w-[270px] snap-start sm:min-w-[300px] lg:min-w-0 lg:max-w-none"><LoadingSkeleton count={1} /></div>
            </div>
          ) : loadError ? (
            <EmptyState title="Event belum dapat dimuat." description="Silakan coba lagi beberapa saat." />
          ) : upcoming.length === 0 ? (
            <EmptyEventState
              action={latestCompletedEvent && (
                <button
                  type="button"
                  onClick={() => router.navigate(`/event/${encodeURIComponent(latestCompletedEvent.slug)}/dokumentasi`)}
                  className="inline-flex min-h-10 items-center gap-1.5 text-sm font-bold text-blue-700 transition hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                >
                  Lihat Event Sebelumnya <ArrowRight className="h-4 w-4" />
                </button>
              )}
            />
          ) : (
            <AutoSlideRow intervalMs={2400} className={`flex gap-4 overflow-x-auto overscroll-x-contain ${upcoming.length > 1 ? 'pr-[max(1rem,calc(100%_-_270px_+_1rem))] sm:pr-[max(1rem,calc(100%_-_300px_+_1rem))]' : ''} pb-2 snap-x snap-mandatory lg:grid lg:grid-cols-3 lg:gap-5 lg:overflow-visible lg:pb-0 lg:pr-0`}>
              {upcoming.map((e) => (
                <div key={e.id} className="min-w-[270px] max-w-[270px] shrink-0 snap-start grid grid-rows-1 sm:min-w-[300px] lg:min-w-0 lg:max-w-none">
                  <EventCard event={e} router={router} price={ticketPrices[e.id]?.price ?? (e.ticket_sales_mode === 'free' ? 0 : null)} originalPrice={ticketPrices[e.id]?.originalPrice} />
                </div>
              ))}
            </AutoSlideRow>
          )}
        </section>

        {hasCompletedEvents && (
          <section id="completed-events" data-scroll-reveal className="home-reveal scroll-mt-24 border-t border-white/20 pt-7 sm:pt-9">
            <div className="mb-5 flex flex-col gap-1.5 sm:mb-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="h-8 w-1 shrink-0 rounded-full bg-blue-700" />
                  <h2 className="text-2xl font-black tracking-tight text-white sm:text-3xl">Event Selesai</h2>
                </div>
                <span aria-label={`${completed.length} event selesai`} className="flex shrink-0 flex-col items-center text-white drop-shadow-[0_0_10px_rgba(59,130,246,0.8)]">
                  <AnimatedCount value={completed.length} className="text-4xl font-black leading-none tabular-nums drop-shadow-[0_0_8px_rgba(96,165,250,0.95)] sm:text-5xl" />
                  <span className="mt-1 text-[10px] font-extrabold uppercase leading-none tracking-[0.18em] drop-shadow-[0_0_6px_rgba(96,165,250,0.9)] sm:text-xs">EVENT</span>
                </span>
              </div>
              <p className="pl-4 text-sm text-slate-300">Kenangan dari panggung yang pernah kita ramaikan.</p>
            </div>
            <div className="relative mb-5 max-w-xl">
              <button
                type="button"
                onClick={() => setCompletedSearchInfoOpen(true)}
                className="absolute left-2 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-blue-700 transition hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                aria-label="Informasi pencarian Event Selesai"
                title="Informasi pencarian"
              >
                <Info className="h-4 w-4" />
              </button>
              <Search className="pointer-events-none absolute left-11 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input type="search" value={completedSearch} onChange={(event) => setCompletedSearch(event.target.value)} placeholder="Cari riwayat event..." className="input-field !pl-16" aria-label="Cari riwayat event" />
            </div>
            <Modal
              open={completedSearchInfoOpen}
              onClose={() => setCompletedSearchInfoOpen(false)}
              title="Apa yang Bisa Dicari?"
              titleEyebrow="Pencarian Event Selesai"
              size="lg"
              headerClassName="!bg-gradient-to-br !from-blue-700 !via-blue-800 !to-blue-900 !px-4 !pb-3 !pt-3 sm:!px-6 sm:!pb-4 sm:!pt-4"
              titleClassName="!text-lg !font-black !text-white sm:!text-xl"
              titleEyebrowClassName="!mb-1 !text-blue-200"
              closeButtonClassName="!bg-white/15 !text-white hover:!bg-white/25 hover:!text-white"
              panelClassName="!max-w-xl"
            >
              <div className="space-y-4">
                <p className="text-sm leading-6 text-slate-600">Cari event berdasarkan informasi event maupun nama pengisi acara. Hasil yang cocok akan ditampilkan sebagai kartu Event Selesai.</p>
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-3"><h3 className="text-sm font-extrabold text-slate-900">Yang bisa dicari</h3></div>
                  <div className="grid gap-3 p-3.5 sm:grid-cols-2">
                    <ul className="space-y-1.5 text-xs font-semibold leading-5 text-slate-700">
                      <li>• Judul atau nama event</li>
                      <li>• Venue atau lokasi</li>
                      <li>• Tanggal, bulan, atau tahun</li>
                      <li>• Jam acara</li>
                    </ul>
                    <ul className="space-y-1.5 text-xs font-semibold leading-5 text-slate-700">
                      <li>• Nama pengisi acara / komika</li>
                      <li>• Nama panggung komika</li>
                      <li>• Peran pengisi acara</li>
                      <li>• Kategori peran</li>
                    </ul>
                  </div>
                </section>
                <section className="rounded-2xl border border-slate-200 bg-white p-3.5">
                  <h3 className="text-sm font-extrabold text-slate-900">Cara pencarian bekerja</h3>
                  <ul className="mt-2 space-y-1.5 text-xs leading-5 text-slate-600">
                    <li>• Tidak membedakan huruf besar dan kecil.</li>
                    <li>• Bisa memakai sebagian kata, tidak harus mengetik lengkap.</li>
                    <li>• Pencarian tanggal mendukung format tanggal yang ditampilkan dan tahun, misalnya <span className="font-bold text-slate-700">24 Oct 2026</span> atau <span className="font-bold text-slate-700">2026</span>.</li>
                    <li>• Hapus kata pencarian untuk menampilkan kembali semua event selesai.</li>
                  </ul>
                </section>
                <button type="button" onClick={() => setCompletedSearchInfoOpen(false)} className="btn-primary min-h-11 w-full justify-center">Mengerti</button>
              </div>
            </Modal>
            {completed.length === 0 ? <EmptyState title="Riwayat event tidak ditemukan." /> : (
              <div className="grid min-w-0 grid-cols-2 items-start gap-x-3 gap-y-6 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-8 lg:grid-cols-4 xl:grid-cols-5">
                {completed.map((event, index) => (
                  <div
                    key={event.id}
                    data-scroll-reveal
                    className="scroll-reveal min-w-0"
                    style={{ transitionDelay: `${(index % 5) * 90}ms` }}
                  >
                    <CompletedEventCard event={event} router={router} />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function CompletedEventCard({ event, router }: { event: EventItem; router: Router }) {
  const [posterFailed, setPosterFailed] = useState(false);
  const location = [event.venue, event.location].filter(Boolean).join(' · ');
  const eventDate = new Date(`${event.date}T00:00:00`);
  const shortDate = Number.isNaN(eventDate.getTime())
    ? event.date || 'Tanggal belum tersedia'
    : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(eventDate).toUpperCase();

  return (
    <button
      type="button"
      onClick={() => router.navigate(`/event/${event.slug}`)}
      aria-label={`Lihat detail ${event.title}`}
      className="group w-full min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-4"
    >
      <span
        className="relative block w-full overflow-hidden rounded-none bg-slate-200 shadow-[0_8px_20px_rgba(15,23,42,0.14)] ring-1 ring-slate-900/10 transition duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_16px_30px_rgba(15,23,42,0.22)] group-hover:ring-blue-700/30"
        style={{ aspectRatio: '4 / 5' }}
      >
        {event.poster && !posterFailed ? (
          <img
            src={event.poster}
            alt={`Poster ${event.title}`}
            loading="lazy"
            decoding="async"
            onError={() => setPosterFailed(true)}
            className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <EventPosterFallback />
        )}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-slate-950/40 to-transparent opacity-70" />
      </span>
      <span className="mt-1.5 block overflow-hidden text-base font-black uppercase leading-5 tracking-normal text-white transition-colors group-hover:text-blue-200 sm:text-lg sm:leading-6">
        <OverflowMarqueeText text={event.title} />
      </span>
      <span className="mt-0.5 block h-4 truncate text-[9px] font-extrabold tracking-normal text-amber-300 sm:text-[10px]">
        {shortDate}
      </span>
      <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[10px] font-medium leading-5 text-slate-200 sm:text-xs">
        <MapPin className="h-3 w-3 shrink-0 text-amber-300" />
        <span className="truncate">{location || 'Lokasi belum tersedia'}</span>
      </span>
    </button>
  );
}
