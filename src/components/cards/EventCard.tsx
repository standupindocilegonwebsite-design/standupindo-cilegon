import { useState } from 'react';
import { ArrowRight, BadgePercent, Calendar, Clock, Ticket } from 'lucide-react';
import type { EventItem } from '@/lib/types';
import type { Router } from '@/lib/router';
import { formatDate, formatPrice, getEventStatus } from '@/lib/format';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LocationLink } from '@/components/ui/LocationLink';
import { ImageLightbox } from '@/components/ui/ImageLightbox';
import { NoSmokeAreaNotice } from '@/components/ui/NoSmokeAreaNotice';
import { EventPosterFallback } from '@/components/cards/EventPosterFallback';
import { OverflowMarqueeText } from '@/components/ui/OverflowMarqueeText';

export function EventCard({ event, router, price, originalPrice }: { event: Pick<EventItem, 'id' | 'title' | 'slug' | 'poster' | 'date' | 'time' | 'venue' | 'location' | 'maps_url' | 'description' | 'status' | 'ticket_sales_mode'>; router: Router; price?: number | null; originalPrice?: number | null }) {
  const [lightbox, setLightbox] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const currentStatus = getEventStatus(event.status, event.date);
  const displayPrice = price === undefined ? (event.ticket_sales_mode === 'free' ? 0 : null) : price;
  const displayOriginalPrice = displayPrice !== null
    && displayPrice > 0
    && typeof originalPrice === 'number'
    && originalPrice > displayPrice
    ? originalPrice
    : null;
  const savingsAmount = displayOriginalPrice !== null && displayPrice !== null
    ? displayOriginalPrice - displayPrice
    : null;
  const isCompleted = currentStatus === 'completed';
  const posterImage = event.poster && !posterFailed ? (
    <img
      src={event.poster}
      alt={`${event.title} poster`}
      width={800}
      height={1000}
      loading="lazy"
      onError={() => setPosterFailed(true)}
      className={`h-full w-full transition-transform duration-500 ${isCompleted ? 'object-cover grayscale group-hover:scale-105' : 'aspect-[4/5] object-contain group-hover:scale-[1.03]'}`}
    />
  ) : null;

  return (
    <>
      <article
        onClick={(clickEvent) => {
          if ((clickEvent.target as HTMLElement).closest('a,button')) return;
          router.navigate(`/event/${event.slug}`);
        }}
        className={`group w-full min-w-0 max-w-full cursor-pointer overflow-hidden ${isCompleted ? 'rounded-2xl border-2 border-slate-400 bg-white shadow-[0_10px_24px_rgba(15,23,42,0.16)]' : 'card card-hover flex h-full flex-1 flex-col rounded-[22px] border-[3px] border-blue-600 bg-white ring-1 ring-blue-500/80'}`}
      >
        <div className={isCompleted ? 'flex w-full min-w-0 items-stretch' : 'flex min-h-0 flex-1 flex-col'}>
        <div className={`relative overflow-hidden bg-slate-100 ${isCompleted ? 'aspect-[4/5] w-[30%] min-w-[88px] max-w-[150px] shrink-0 sm:aspect-[16/10] sm:w-[34%]' : 'aspect-[4/5] shrink-0 bg-slate-900'}`}>
          {posterImage ? (
            isCompleted ? (
              <a href={`/event/${event.slug}`} onClick={(eventClick) => { eventClick.preventDefault(); router.navigate(`/event/${event.slug}`); }} aria-label={`Lihat Event ${event.title}`} className="absolute inset-0 z-0 block h-full w-full">
                {posterImage}
              </a>
            ) : (
              <button type="button" onClick={() => setLightbox(true)} aria-label={`Lihat poster ${event.title}`} className="absolute inset-0 z-0 block h-full w-full">
                {posterImage}
              </button>
            )
          ) : (
            <EventPosterFallback label={isCompleted ? 'ARSIP EVENT' : 'EVENT STANDUPINDO'} />
          )}
          {!isCompleted && <div className="absolute left-3 top-3"><StatusBadge status={currentStatus} /></div>}
          {!isCompleted && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] bg-gradient-to-t from-slate-950 via-slate-950/90 to-transparent px-3 pb-3 pt-20 sm:px-4 sm:pb-4 sm:pt-24">
              <p className="mb-2 w-fit rounded-sm bg-blue-600 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-white sm:text-xs">Event</p>
              <h3 className="mb-2 text-left text-base font-extrabold leading-5 text-white sm:text-lg sm:leading-6">
                <OverflowMarqueeText text={event.title} className="break-words" />
              </h3>
              <div className="space-y-1.5 text-left text-xs font-semibold leading-4 text-white sm:text-sm">
                <div className="flex w-fit max-w-full min-w-0 items-center gap-2 rounded-md border border-white/20 bg-slate-950/55 px-2 py-1 backdrop-blur-sm">
                  <Calendar aria-hidden="true" className="h-4 w-4 shrink-0 text-sky-200" />
                  <span className="truncate drop-shadow-sm">{formatDate(event.date)}</span>
                </div>
                <div className="flex w-fit max-w-full min-w-0 items-center gap-2 rounded-md border border-white/20 bg-slate-950/55 px-2 py-1 backdrop-blur-sm">
                  <Clock aria-hidden="true" className="h-4 w-4 shrink-0 text-sky-200" />
                  <span className="truncate drop-shadow-sm">{event.time} WIB</span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className={isCompleted ? 'flex min-w-0 flex-1 flex-col overflow-hidden p-3 sm:p-4' : 'flex min-h-0 flex-1 flex-col p-3 sm:p-4'}>
          {isCompleted && <>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
              <p className="w-fit rounded-sm bg-blue-600 px-2 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-white sm:text-xs">Event</p>
              <StatusBadge status={currentStatus} label="Event Selesai" />
            </div>
            <h3 className="text-base font-extrabold tracking-[-0.02em] text-slate-900 sm:text-lg">
              <OverflowMarqueeText text={event.title} className="break-words" />
            </h3>
          </>}

          {isCompleted && <div className="mt-2 space-y-1.5 text-sm text-slate-600">
            <div className="flex min-w-0 items-center gap-2"><Calendar aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-600" /><span className="min-w-0 truncate">{formatDate(event.date)}</span></div>
            <div className="flex min-w-0 items-center gap-2"><Clock aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-600" /><span className="min-w-0 truncate">{event.time} WIB</span></div>
            <LocationLink venue={event.venue} location={event.location} mapsUrl={event.maps_url} className="mt-0.5 w-full min-w-0" />
          </div>}
          {!isCompleted && <LocationLink venue={event.venue} location={event.location} mapsUrl={event.maps_url} className="mb-2 w-full min-w-0" />}
          {!isCompleted ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              {displayPrice !== null && (
                <div className="inline-flex min-h-11 max-w-full flex-wrap items-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2">
                  <Ticket aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-700" />
                  <span className="flex flex-col leading-tight">
                    {displayOriginalPrice !== null && <>
                      <span className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Harga Normal</span>
                      <span className="text-xs font-semibold text-slate-500 line-through decoration-red-500 decoration-2">{formatPrice(displayOriginalPrice)}</span>
                    </>}
                    <span className="text-lg font-black text-slate-950 sm:text-xl">{formatPrice(displayPrice)}</span>
                  </span>
                  {savingsAmount !== null && (
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-2.5 py-1.5 text-emerald-800">
                      <BadgePercent aria-hidden="true" className="h-4 w-4 shrink-0" />
                      <span className="flex flex-col text-[10px] font-extrabold leading-tight"><span>Hemat</span><span>{formatPrice(savingsAmount)}</span></span>
                    </span>
                  )}
                </div>
              )}
              {displayPrice === null && event.ticket_sales_mode === 'paid' && <div className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5"><Ticket aria-hidden="true" className="h-4 w-4 shrink-0 text-amber-800" /><span className="text-xs font-bold leading-none text-amber-900">PENJUALAN TIKET BELUM DIBUKA</span></div>}
              <NoSmokeAreaNotice />
            </div>
          ) : (
            <div className="mt-3">
              <NoSmokeAreaNotice compact />
            </div>
          )}

          <div className={`${isCompleted ? 'mt-auto pt-3' : 'mt-auto border-t border-slate-100 pt-2'}`}>
            <a href={`/event/${event.slug}`} onClick={(eventClick) => { eventClick.preventDefault(); router.navigate(`/event/${event.slug}`); }} className={`inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-extrabold text-white shadow-[0_7px_16px_rgba(29,78,216,0.28)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_20px_rgba(29,78,216,0.36)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 sm:text-sm ${isCompleted ? '!rounded-lg bg-slate-800 hover:bg-slate-700' : 'bg-gradient-to-r from-blue-700 to-blue-600 hover:from-blue-800 hover:to-blue-700'}`}>
              Lihat Event <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </a>
          </div>
        </div>
        </div>
      </article>
      {event.poster && !posterFailed && !isCompleted && (
        <ImageLightbox src={event.poster} alt={`${event.title} poster`} open={lightbox} onClose={() => setLightbox(false)} />
      )}
    </>
  );
}
