import { useEffect, useState } from 'react';
import { ArrowRight, BadgePercent, CalendarDays, Clock3, ExternalLink, MapPin } from 'lucide-react';
import type { Router } from '@/lib/router';
import type { EventItem } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { formatDate, formatPrice, getEventStatus } from '@/lib/format';
import { fetchPublicTicketOfferings, getPublicTicketSaleState, isPublicTicketSaleOpen, type PublicTicketOffering } from '@/lib/public-ticket-availability';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';

interface Props {
  router: Router;
  slug: string;
}

type TicketSelectionEvent = Pick<EventItem, 'id' | 'title' | 'slug' | 'poster' | 'date' | 'time' | 'venue' | 'location' | 'status' | 'ticket_sales_mode'>;

export function TicketSelectionPage({ router, slug }: Props) {
  const [event, setEvent] = useState<TicketSelectionEvent | null>(null);
  const [tickets, setTickets] = useState<PublicTicketOffering[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [availabilityRefreshError, setAvailabilityRefreshError] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data: eventData, error: eventError } = await supabase
        .from('events')
        .select('id, title, slug, poster, date, time, venue, location, status, ticket_sales_mode')
        .eq('slug', slug)
        .eq('published', true)
        .maybeSingle();
      const eventRow = eventData as TicketSelectionEvent | null;
      if (!active) return;
      if (eventError) {
        setLoadError('Informasi event gagal dimuat. Coba segarkan halaman.');
        setLoading(false);
        return;
      }
      setEvent(eventRow);

      if (eventRow && getEventStatus(eventRow.status, eventRow.date) === 'upcoming') {
        try {
          const offerings = await fetchPublicTicketOfferings(eventRow.id);
          if (active) setTickets(offerings.sort((first, second) => first.sort_order - second.sort_order || first.price - second.price));
        } catch (availabilityError) {
          console.error('Ketersediaan tiket untuk event gagal dimuat.', availabilityError);
          if (active) {
            setTickets([]);
            setLoadError(availabilityError instanceof Error
              ? availabilityError.message
              : 'Ketersediaan tiket gagal diperiksa. Coba segarkan halaman.');
          }
        }
      }
      if (active) setLoading(false);
    })();
    return () => { active = false; };
  }, [slug]);

  useEffect(() => {
    const nextOpening = tickets
      .filter((ticket) => getPublicTicketSaleState(ticket, now) === 'scheduled')
      .map((ticket) => ticket.public_sale_starts_at ? Date.parse(ticket.public_sale_starts_at) : Number.NaN)
      .filter((timestamp) => Number.isFinite(timestamp) && timestamp > now)
      .sort((first, second) => first - second)[0];
    if (nextOpening === undefined || !event?.id) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void fetchPublicTicketOfferings(event.id)
        .then((offerings) => {
          if (active) {
            setTickets(offerings.sort((first, second) => first.sort_order - second.sort_order || first.price - second.price));
            setAvailabilityRefreshError('');
            setNow(Date.now());
          }
        })
        .catch((availabilityError) => {
          console.error('Ketersediaan tiket gagal diperbarui saat jadwal penjualan dibuka.', availabilityError);
          if (active) setAvailabilityRefreshError('Status penjualan gagal diperbarui saat jadwal pembukaan. Segarkan halaman sebelum melanjutkan.');
        });
    }, Math.max(0, nextOpening - Date.now()) + 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [event?.id, tickets, now]);

  const backToEvent = `/event/${slug}`;
  const pageTitle = loading ? 'Akses Acara' : event?.title ?? 'Event tidak ditemukan';

  if (loading) {
    return (
      <div className="animate-fade-in">
        <PageHeader router={router} title="Akses Acara" backTo={backToEvent} />
        <div className="container-app py-8"><LoadingSkeleton count={2} /></div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="animate-fade-in">
        <PageHeader router={router} title="Akses Acara" subtitle={event?.title} backTo={backToEvent} />
        <div className="container-app py-8"><p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{loadError}</p></div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="animate-fade-in">
        <PageHeader router={router} title="Event tidak ditemukan" backTo={backToEvent} />
        <div className="container-app py-8"><EmptyState title="Event tidak ditemukan." /></div>
      </div>
    );
  }

  if (getEventStatus(event.status, event.date) !== 'upcoming') {
    return (
      <div className="animate-fade-in">
        <PageHeader router={router} title={pageTitle} subtitle="Akses Acara" backTo={backToEvent} />
        <div className="container-app py-8"><EmptyState title="Event ini sudah tidak menerima pemesanan tiket." /></div>
      </div>
    );
  }

  const hasOnlineTickets = tickets.some((ticket) => ticket.available_public && isPublicTicketSaleOpen(ticket, now));
  const hasScheduledOnlineTickets = tickets.some((ticket) => ticket.available_public && getPublicTicketSaleState(ticket, now) === 'scheduled');
  const hasAvailableOtsTickets = tickets.some((ticket) => ticket.available_ots && !ticket.sold_out && !ticket.temporarily_unavailable);
  const allCategoriesSoldOut = tickets.length > 0 && tickets.every((ticket) => ticket.sold_out);

  return (
    <div className="animate-fade-in">
      <PageHeader router={router} title="Akses Acara" subtitle={event.title} backTo={backToEvent} />
      <div className="container-app space-y-4 py-4 sm:space-y-6 sm:py-8">
        <section className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-[0_8px_22px_rgba(15,23,42,0.05)]">
          <div className="flex items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-blue-50/80 to-white px-4 py-4 sm:gap-4 sm:px-5">
            {event.poster ? (
              <img src={event.poster} alt={`Poster ${event.title}`} className="h-24 w-[4.5rem] shrink-0 rounded-xl border border-white object-contain shadow-sm sm:h-28 sm:w-20" />
            ) : (
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700"><CalendarDays className="h-6 w-6" /></span>
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-700">Event yang dipilih</p>
              <h2 className="mt-1 line-clamp-2 font-extrabold leading-snug text-slate-900 sm:text-lg">{event.title}</h2>
              <p className="mt-2 flex flex-col gap-1.5 text-xs font-medium text-slate-600 sm:flex-row sm:flex-wrap sm:gap-x-3">
                <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 shrink-0 text-blue-600" />{formatDate(event.date)}</span>
                <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5 shrink-0 text-blue-600" />{event.time} WIB</span>
                <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 shrink-0 text-blue-600" /><span className="line-clamp-2">{event.venue}{event.location ? `, ${event.location}` : ''}</span></span>
              </p>
            </div>
          </div>
          <div className="p-3 sm:p-5">
            <div className="mb-4">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Akses Acara</p>
              <h2 className="mt-1 text-xl font-extrabold text-slate-900">Pilih Tiket</h2>
            </div>
            {tickets.length === 0 ? (
              <EmptyState title={event.ticket_sales_mode === 'free'
                ? 'Acara ini gratis dan tidak memerlukan tiket.'
                : 'Tiket belum tersedia. Penjualan tiket mungkin belum dibuka atau kategori tiket masih disiapkan.'} />
            ) : (
              <div className="grid gap-3 sm:gap-4">
                {allCategoriesSoldOut && <p role="status" className="rounded-xl border border-red-800 bg-red-700 p-3 text-sm font-bold text-white">Seluruh kategori tiket yang ditawarkan sudah sold out.</p>}
                {!hasOnlineTickets && hasAvailableOtsTickets && <p role="status" className="rounded-xl border border-amber-800 bg-amber-700 p-3 text-sm font-semibold text-white">
                  {hasScheduledOnlineTickets ? 'Penjualan tiket online belum dibuka.' : 'Penjualan tiket online sudah ditutup.'} Tiket OTS masih tersedia dan dapat dibeli langsung di lokasi.
                </p>}
                {availabilityRefreshError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">{availabilityRefreshError}</p>}
                {tickets.map((ticket) => {
                  const saleState = getPublicTicketSaleState(ticket, now);
                  const publicSaleOpen = saleState === 'open';
                  const scheduledStart = ticket.public_sale_starts_at ? Date.parse(ticket.public_sale_starts_at) : Number.NaN;
                  const scheduledStartLabel = Number.isFinite(scheduledStart)
                    ? new Intl.DateTimeFormat('id-ID', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'Asia/Jakarta',
                    }).format(scheduledStart)
                    : null;
                  const externalTicketUrl = publicSaleOpen && ticket.price > 0 && ticket.ticket_url && /^https?:\/\//i.test(ticket.ticket_url)
                    ? ticket.ticket_url
                    : null;
                  const soldOut = ticket.sold_out;
                  const temporarilyUnavailable = ticket.temporarily_unavailable;
                  const ticketStatus = soldOut
                    ? { label: 'HABIS', className: 'bg-red-700 text-white' }
                    : saleState === 'closed'
                      ? { label: 'DITUTUP', className: 'bg-slate-700 text-white' }
                      : saleState === 'scheduled'
                        ? { label: 'SEGERA DIBUKA', className: 'bg-amber-700 text-white' }
                        : { label: 'SEDANG DIJUAL', className: 'bg-emerald-700 text-white' };
                  const displayPrice = ticket.available_public ? ticket.price : ticket.ots_price ?? ticket.price;
                  const displayOriginalPrice = ticket.available_public
                    && ticket.price > 0
                    && ticket.original_price !== null
                    && ticket.original_price > ticket.price
                    ? ticket.original_price
                    : null;
                  const savingsAmount = displayOriginalPrice !== null
                    ? displayOriginalPrice - ticket.price
                    : null;
                  const soldPercentage = ticket.quota !== null && ticket.quota > 0
                    ? Math.min(100, (ticket.sold_tickets / ticket.quota) * 100)
                    : 0;
                  return (
                    <article key={ticket.id} className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-[0_4px_12px_rgba(15,23,42,0.08)] transition hover:border-blue-500 hover:shadow-[0_8px_20px_rgba(37,99,235,0.14)] sm:rounded-2xl">
                      <div className="space-y-2 p-3 sm:space-y-2.5 sm:p-4">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="min-w-0 break-words text-base font-extrabold text-slate-950 sm:text-lg">{ticket.name}</h3>
                          <span className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[9px] font-extrabold leading-none tracking-wide sm:text-[10px] ${ticketStatus.className}`}>{ticketStatus.label}</span>
                        </div>
                        {displayOriginalPrice !== null && (
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                            <span className="text-xs font-semibold text-slate-500 line-through decoration-red-500 decoration-2">{formatPrice(displayOriginalPrice)}</span>
                            {savingsAmount !== null && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-800">
                                <BadgePercent aria-hidden="true" className="h-3 w-3 shrink-0" />
                                Hemat {formatPrice(savingsAmount)}
                              </span>
                            )}
                          </div>
                        )}
                        <p className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">{displayPrice === 0 ? 'Gratis' : formatPrice(displayPrice)}</p>
                        {ticket.description && <p className="whitespace-pre-line text-[11px] leading-4 text-slate-600 sm:text-xs">{ticket.description}</p>}
                        {scheduledStartLabel && (
                          <p className="flex items-start gap-1 text-[10px] leading-4 text-slate-600 sm:text-xs">
                            <Clock3 className="mt-0.5 h-3 w-3 shrink-0 text-blue-600" />
                            <span>{publicSaleOpen
                              ? ticket.public_sale_override === 'open' && scheduledStart > now ? `Dibuka manual · jadwal awal ${scheduledStartLabel}` : `Penjualan dibuka ${scheduledStartLabel}`
                              : saleState === 'closed' ? `Jadwal mulai ${scheduledStartLabel}` : `Dibuka ${scheduledStartLabel}`} WIB</span>
                          </p>
                        )}
                        {!ticket.available_public && ticket.available_ots && (
                          <p className="text-[10px] leading-4 text-slate-600 sm:text-xs">Kategori ini hanya tersedia untuk pembelian langsung di lokasi.</p>
                        )}
                        {ticket.quota != null ? (
                          <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2">
                            <div className="grid grid-cols-3 gap-2 text-[10px] leading-4 sm:text-xs">
                              <p className="text-slate-600"><span className="block">Kuota</span><span className="font-bold text-slate-950">{ticket.quota}</span></p>
                              <p className="text-center text-slate-600"><span className="block">Terjual</span><span className="font-bold text-slate-950">{ticket.sold_tickets}</span></p>
                              <p className="text-right text-slate-600"><span className="block">Sisa tiket</span><span className="font-bold text-slate-950">{ticket.remaining_tickets ?? 0}</span></p>
                            </div>
                            {ticket.quota > 0 && (
                              <div
                                role="progressbar"
                                aria-label="Tiket terjual"
                                aria-valuemin={0}
                                aria-valuemax={ticket.quota}
                                aria-valuenow={ticket.sold_tickets}
                                className="h-1.5 overflow-hidden rounded-full bg-slate-300"
                              >
                                <div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${soldPercentage}%` }} />
                              </div>
                            )}
                            {ticket.reserved_tickets > 0 && <p className="text-[9px] leading-4 text-slate-500">
                              {ticket.reserved_tickets} tiket sedang checkout sementara · {ticket.available_to_purchase ?? 0} bisa dibeli sekarang
                            </p>}
                          </div>
                        ) : null}
                        {soldOut ? (
                          <button type="button" disabled className="inline-flex min-h-9 w-full cursor-not-allowed items-center justify-center rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-400">
                            HABIS
                          </button>
                        ) : saleState !== 'open' ? (
                          <button type="button" disabled className="inline-flex min-h-9 w-full cursor-not-allowed items-center justify-center rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-400">
                            Belum Tersedia
                          </button>
                        ) : temporarilyUnavailable ? (
                          <button type="button" disabled className="inline-flex min-h-9 w-full cursor-not-allowed items-center justify-center rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-400">
                            Kuota sedang diproses
                          </button>
                        ) : externalTicketUrl ? (
                          <a href={externalTicketUrl} target="_blank" rel="noopener noreferrer" className="btn-primary !min-h-9 w-full !rounded-lg !px-3 !py-2 text-xs">
                            <ExternalLink className="h-3.5 w-3.5" /> Beli Tiket
                          </a>
                        ) : (
                          <button type="button" onClick={() => router.navigate(`/event/${event.slug}/tiket/${ticket.id}`)} className="btn-primary !min-h-9 w-full !rounded-lg !px-3 !py-2 text-xs">
                            {ticket.price === 0 ? 'Ambil Tiket Gratis' : 'Beli Tiket'} <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
