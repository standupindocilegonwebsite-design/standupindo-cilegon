import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Clock3, Crown, Download, LoaderCircle, Medal, Printer, Search, Users } from 'lucide-react';
import { AdminModal as Modal } from '@/components/admin/AdminModal';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import type { EventItem } from '@/lib/types';
import { formatDate, getEventStatus, normalizeWhatsappNumber } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { TicketPagination } from '@/components/TicketPagination';
import { SearchableEventSelect } from '@/components/ui/SearchableEventSelect';
import { TicketWorkspaceHeader } from '@/pages/admin/TicketWorkspaceHeader';
import { downloadXlsxTable } from '@/lib/xlsx';
import { SlidingTabIndicator } from '@/components/ui/SlidingTabIndicator';

const PAGE_SIZE = 30;
const AUDIENCE_HEADERS = ['Nama', 'WhatsApp', 'Event', 'Jumlah Order', 'Jumlah Tiket', 'Check-in', 'Belum Check-in', 'Nomor Order'];

interface AudienceEvent {
  event_id: string;
  title: string;
  status: string;
  date: string;
  order_count: number;
  order_numbers: string[];
  ticket_count: number;
  checked_in: number;
  not_checked_in: number;
}

interface AudienceGuest {
  whatsapp: string;
  full_name: string;
  events: AudienceEvent[];
  event_count: number;
  total_tickets: number;
  total_checked_in: number;
  total_not_checked_in: number;
}

type MessageType = 'thanks' | 'upcoming_event' | 'promo';
interface MaintenanceSend { sent_at: string; }
interface MaintenanceActivity {
  id: string;
  event_id: string;
  activity_type: MessageType;
  recipient_name: string;
  whatsapp_normalized: string;
  message: string;
  delivery_status: 'pending' | 'sent';
  sends: MaintenanceSend[];
}

function getEventStartTime(event: EventItem): Date | null {
  const dateParts = event.date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeParts = event.time.trim().match(/^(\d{1,2})[.:](\d{2})(?:\s*WIB)?$/i);
  if (!dateParts || !timeParts) return null;

  const [, year, month, day] = dateParts;
  const hour = Number(timeParts[1]);
  const minute = Number(timeParts[2]);
  if (hour > 23 || minute > 59) return null;

  const start = new Date(Number(year), Number(month) - 1, Number(day), hour, minute);
  if (start.getFullYear() !== Number(year) || start.getMonth() !== Number(month) - 1 || start.getDate() !== Number(day)) return null;
  return start;
}

function getNearestUpcomingEvent(events: EventItem[], now = new Date()): EventItem | null {
  return events
    .filter((event) => event.published && getEventStatus(event.status, event.date) === 'upcoming')
    .map((event) => ({ event, start: getEventStartTime(event) }))
    .filter((item): item is { event: EventItem; start: Date } => Boolean(item.start && item.start.getTime() > now.getTime()))
    .sort((first, second) => first.start.getTime() - second.start.getTime()
      || (first.event.created_at ?? '').localeCompare(second.event.created_at ?? '')
      || first.event.id.localeCompare(second.event.id))[0]?.event ?? null;
}

async function loadAudience(eventFilter: string) {
  const { data, error } = await supabase.functions.invoke('ticketing-admin', { body: { action: 'audience', event_filter: eventFilter } });
  if (!error) return { data: data as { guests: AudienceGuest[]; total_buyers: number; total_tickets: number; total_checked_in: number }, error: null as string | null };
  const context = (error as Error & { context?: Response }).context;
  if (context && typeof context.json === 'function') {
    try { const payload = await context.json() as { error?: string }; return { data: null, error: payload.error ?? error.message }; }
    catch { return { data: null, error: error.message }; }
  }
  return { data: null, error: error.message };
}

export function TicketAudiencePage({ events }: { events: EventItem[] }) {
  const rankingTabsRef = useRef<HTMLDivElement>(null);
  const [guests, setGuests] = useState<AudienceGuest[]>([]);
  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState('all');
  const [attendanceFilter, setAttendanceFilter] = useState<'all' | 'attended' | 'not-attended'>('all');
  const [sortBy, setSortBy] = useState<'tickets' | 'combined' | 'events'>('tickets');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [messageTarget, setMessageTarget] = useState<{ guest: AudienceGuest; eventId: string } | null>(null);
  const [messageActivities, setMessageActivities] = useState<MaintenanceActivity[]>([]);
  const [messageLoading, setMessageLoading] = useState(false);
  const [messageBusy, setMessageBusy] = useState<string | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<MessageType | null>(null);
  const [pendingConfirmationEventId, setPendingConfirmationEventId] = useState<string | null>(null);
  const [messageError, setMessageError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    const { data, error: loadError } = await loadAudience(eventFilter);
    setLoading(false);
    if (loadError || !data) {
      setError(loadError ?? 'Data Penonton gagal dimuat.');
      return;
    }
    setError('');
    setGuests(data.guests ?? []);
  }, [eventFilter]);

  useEffect(() => { void refresh(); }, [refresh]);

  const filteredGuests = useMemo(() => guests.filter((guest) => {
    const query = search.trim().toLowerCase();
    const matchesQuery = !query || `${guest.full_name} ${guest.whatsapp} ${guest.events.map((event) => event.title).join(' ')}`.toLowerCase().includes(query);
    const matchesAttendance = attendanceFilter === 'all' || (attendanceFilter === 'attended' ? guest.total_checked_in > 0 : guest.total_checked_in === 0);
    return matchesQuery && matchesAttendance;
  }), [attendanceFilter, guests, search]);
  const sortedGuests = useMemo(() => {
    const maxTickets = Math.max(1, ...filteredGuests.map((guest) => guest.total_tickets));
    const maxEvents = Math.max(1, ...filteredGuests.map((guest) => guest.event_count));
    const combinedScore = (guest: AudienceGuest) => guest.total_tickets / maxTickets + guest.event_count / maxEvents;
    return [...filteredGuests].sort((first, second) => {
      const primaryDifference = sortBy === 'tickets'
        ? second.total_tickets - first.total_tickets
        : sortBy === 'events'
          ? second.event_count - first.event_count
          : combinedScore(second) - combinedScore(first);
      const secondaryDifference = sortBy === 'tickets'
        ? second.event_count - first.event_count
        : second.total_tickets - first.total_tickets;
      return primaryDifference || secondaryDifference || second.event_count - first.event_count || first.full_name.localeCompare(second.full_name, 'id-ID');
    });
  }, [filteredGuests, sortBy]);
  const audienceRows = useMemo(() => sortedGuests.flatMap((guest) => guest.events.map((event) => ({
    id: `${guest.whatsapp}-${event.event_id}`,
    values: [
      guest.full_name,
      guest.whatsapp,
      event.title,
      event.order_count,
      event.ticket_count,
      event.checked_in,
      event.not_checked_in,
      event.order_numbers.join(' | '),
    ] as Array<string | number>,
  }))), [sortedGuests]);
  const pageGuests = sortedGuests.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const nearestUpcomingEvent = getNearestUpcomingEvent(events);

  useEffect(() => { setPage(1); }, [attendanceFilter, eventFilter, search, sortBy]);
  useEffect(() => {
    if (page > Math.max(1, Math.ceil(filteredGuests.length / PAGE_SIZE))) setPage(1);
  }, [filteredGuests.length, page]);

  useEffect(() => {
    if (!messageTarget) return;
    let active = true;
    setMessageLoading(true);
    setMessageError('');
    setMessageActivities([]);
    const eventIds = [...new Set([messageTarget.eventId, nearestUpcomingEvent?.id].filter((id): id is string => Boolean(id)))];
    void Promise.all(eventIds.map((eventId) => supabase.functions.invoke('ticketing-admin', {
      body: { action: 'maintenance-list', event_filter: eventId },
    }))).then((responses) => {
      if (!active) return;
      setMessageLoading(false);
      const failedResponse = responses.find((response) => response.error);
      if (failedResponse?.error) {
        setMessageError(failedResponse.error.message);
        return;
      }
      setMessageActivities(responses.flatMap((response) => (response.data?.activities as MaintenanceActivity[] | undefined) ?? []));
    }).catch((requestError: unknown) => {
      if (!active) return;
      setMessageLoading(false);
      setMessageError(requestError instanceof Error ? requestError.message : 'Status pesan WhatsApp gagal dimuat.');
    });
    return () => { active = false; };
  }, [messageTarget, nearestUpcomingEvent?.id]);

  function exportExcel() {
    downloadXlsxTable({
      fileName: `database-penonton-${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: 'Penonton',
      title: 'DATABASE PENONTON',
      subtitle: 'Standupindo Cilegon',
      headers: AUDIENCE_HEADERS,
      rows: audienceRows.map((row) => row.values),
    });
  }

  function printGuests() {
    document.body.dataset.printMode = 'ticket-audience';
    window.addEventListener('afterprint', () => { delete document.body.dataset.printMode; }, { once: true });
    window.setTimeout(() => window.print(), 100);
  }

  const totalTickets = filteredGuests.reduce((sum, guest) => sum + guest.total_tickets, 0);
  const totalCheckIns = filteredGuests.reduce((sum, guest) => sum + guest.total_checked_in, 0);
  const totalUnscanned = filteredGuests.reduce((sum, guest) => sum + guest.total_not_checked_in, 0);
  const targetEvent = messageTarget ? events.find((event) => event.id === messageTarget.eventId) : null;

  function messageFor(type: MessageType, guest: AudienceGuest, event: EventItem) {
    const eventLink = new URL(`/event/${encodeURIComponent(event.slug)}`, window.location.origin).toString();
    const guestName = `Kak *${guest.full_name.trim()}*`;
    const eventTitle = `*${event.title}*`;
    const eventDate = `*${formatDate(event.date)}*`;
    const eventLocation = `*${[event.venue, event.location].map((value) => value.trim()).filter((value, index, values) => value && values.indexOf(value) === index).join(' · ')}*`;
    const rawTime = event.time.trim();
    const eventTime = `*${/\bWIB\b/i.test(rawTime) ? rawTime : `${rawTime} WIB`}*`;

    if (type === 'thanks') {
      return `Terima kasih ${guestName} sudah hadir di ${eventTitle} 🙌\n\nSemoga acaranya berkesan dan sampai ketemu lagi di event Standupindo Cilegon berikutnya.\n\n📅 ${eventDate}\n📍 ${eventLocation}\n🕐 ${eventTime}\n\n${eventLink}`;
    }
    if (type === 'upcoming_event') {
      return `Halo ${guestName} 👋\n\nAda event baru nih di Standupindo Cilegon.\n\n🎭 ${eventTitle}\n📅 ${eventDate}\n📍 ${eventLocation}\n🕐 ${eventTime}\n\nKalau tertarik, info dan tiketnya bisa dicek di sini:\n${eventLink}`;
    }
    return `Halo ${guestName} 👋\n\nBuat Kakak yang sebelumnya sudah nonton bareng kami, kami ingin berbagi info event mendatang.\n\n🎭 ${eventTitle}\n📅 ${eventDate}\n📍 ${eventLocation}\n🕐 ${eventTime}\n\n${eventLink}`;
  }

  function activityFor(type: MessageType, eventId: string) {
    if (!messageTarget) return undefined;
    const whatsapp = normalizeWhatsappNumber(messageTarget.guest.whatsapp);
    return messageActivities.find((activity) =>
      activity.event_id === eventId
      && activity.activity_type === type
      && normalizeWhatsappNumber(activity.whatsapp_normalized) === whatsapp,
    );
  }

  async function sendTemplate(type: MessageType) {
    if (!messageTarget) return;
    const guest = messageTarget.guest;
    const attendedEvent = guest.events.find((event) => event.event_id === messageTarget.eventId);
    const messageEvent = type === 'thanks'
      ? events.find((event) => event.id === messageTarget.eventId)
      : getNearestUpcomingEvent(events);
    if (type === 'thanks' && (!attendedEvent || attendedEvent.checked_in <= 0)) {
      setMessageError('Pesan Thanks hanya dapat dikirim kepada penonton yang sudah check-in di event ini.');
      return;
    }
    if (!messageEvent) {
      setMessageError(type === 'thanks' ? 'Data event yang dihadiri tidak tersedia.' : 'Belum ada event mendatang yang dapat dipromosikan.');
      return;
    }
    const existing = activityFor(type, messageEvent.id);
    const message = messageFor(type, guest, messageEvent);
    const phone = normalizeWhatsappNumber(guest.whatsapp);
    if (!phone) {
      setMessageError('Nomor WhatsApp tidak valid.');
      return;
    }

    const popup = window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank');
    if (!popup) {
      setMessageError('Izinkan pop-up browser untuk membuka WhatsApp.');
      return;
    }
    popup.opener = null;
    setMessageError('');
    setPendingConfirmation(type);
    setPendingConfirmationEventId(messageEvent.id);
    if (existing) return;

    setMessageBusy(type);
    try {
      const { data, error: saveError } = await supabase.functions.invoke('ticketing-admin', {
        body: {
          action: 'maintenance-create',
          event_id: messageEvent.id,
          activity_type: type,
          recipient_name: guest.full_name,
          recipient_whatsapp: guest.whatsapp,
          message,
        },
      });
      if (saveError || !data?.activity) {
        setMessageError(saveError?.message ?? data?.error ?? 'WhatsApp terbuka, tetapi aktivitas pesan gagal disimpan.');
        return;
      }
      const created = data.activity as MaintenanceActivity;
      setMessageActivities((current) => [created, ...current]);
    } catch (saveError) {
      setMessageError(saveError instanceof Error ? `WhatsApp terbuka, tetapi aktivitas pesan gagal disimpan: ${saveError.message}` : 'WhatsApp terbuka, tetapi aktivitas pesan gagal disimpan.');
    } finally {
      setMessageBusy(null);
    }
  }

  async function markTemplateSent(type: MessageType) {
    if (!messageTarget) return;
    const eventId = type === 'thanks' ? messageTarget.eventId : pendingConfirmationEventId;
    if (!eventId) return;
    const activity = activityFor(type, eventId);
    if (!activity) return;
    setMessageBusy(type);
    setMessageError('');
    const { data, error: markError } = await supabase.functions.invoke('ticketing-admin', {
      body: { action: 'maintenance-mark-sent', maintenance_log_id: activity.id },
    });
    setMessageBusy(null);
    if (markError || !data?.marked_sent) {
      setMessageError(markError?.message ?? data?.error ?? 'Status pengiriman gagal dicatat.');
      return;
    }
    setMessageActivities((current) => current.map((item) => item.id === activity.id
      ? { ...item, delivery_status: 'sent', sends: [{ sent_at: data.sent_at }, ...(item.sends ?? [])] }
      : item));
    setPendingConfirmation(null);
    setPendingConfirmationEventId(null);
  }

  return (
    <div className="space-y-5">
      <TicketWorkspaceHeader title="Penonton" subtitle="Pembeli dengan order lunas, dikelompokkan berdasarkan WhatsApp." eyebrow="Event Workspace" action={<div className="flex shrink-0 gap-2"><button type="button" onClick={exportExcel} disabled={!filteredGuests.length} className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-800 shadow-sm transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50" aria-label="Unduh Excel" title="Unduh Excel"><Download className="h-4 w-4" /></button><button type="button" onClick={printGuests} disabled={!filteredGuests.length} className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-800 shadow-sm transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50" aria-label="Cetak Penonton" title="Cetak Penonton"><Printer className="h-4 w-4" /></button></div>} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs text-slate-500">Pembeli</p><p className="mt-1 text-xl font-black">{filteredGuests.length}</p></div><div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs text-slate-500">Tiket</p><p className="mt-1 text-xl font-black">{totalTickets}</p></div><div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs text-slate-500">Check-in</p><p className="mt-1 text-xl font-black text-emerald-700">{totalCheckIns}</p></div><div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs text-slate-500">Belum Check-in</p><p className="mt-1 text-xl font-black text-blue-700">{totalUnscanned}</p></div></div>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px_190px]"><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input-field pl-10" placeholder="Cari nama atau WhatsApp..." value={search} onChange={(event) => setSearch(event.target.value)} /></div><SearchableEventSelect options={events} value={eventFilter} onChange={setEventFilter} allLabel="Semua Event" ariaLabel="Filter Event Penonton" /><select className="input-field" value={attendanceFilter} onChange={(event) => setAttendanceFilter(event.target.value as typeof attendanceFilter)}><option value="all">Semua Kehadiran</option><option value="attended">Hadir</option><option value="not-attended">Belum Hadir</option></select></div>
      <div className="rounded-xl border border-blue-200 bg-white p-3 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {sortedGuests[0] && <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-300 bg-amber-100 text-amber-700 shadow-sm" aria-label="Pembeli peringkat pertama"><Crown className="h-6 w-6 fill-amber-300" /></span>}
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-blue-700">Pembeli teratas · {sortBy === 'tickets' ? 'Tiket' : sortBy === 'events' ? 'Event' : 'Gabungan'}</p>
            {sortedGuests[0] ? <>
              <p className="mt-1 truncate text-base font-extrabold text-slate-950">{sortedGuests[0].full_name}</p>
              <p className="mt-0.5 text-xs font-medium text-slate-600"><strong className="font-extrabold text-slate-800">{sortedGuests[0].total_tickets} tiket dibeli</strong><span className="mx-1.5 text-slate-400">·</span>{sortedGuests[0].event_count} event berbeda</p>
            </> : <p className="mt-1 text-sm text-slate-500">Belum ada data pembeli.</p>}
          </div>
        </div>
        <div ref={rankingTabsRef} data-sliding-indicator-theme="blue-700" role="tablist" aria-label="Urutkan peringkat pembeli" className="relative isolate mt-3 grid min-h-12 w-full grid-cols-3 rounded-lg bg-slate-200 p-1 sm:mt-0 sm:w-[340px] sm:shrink-0">
          <SlidingTabIndicator trackRef={rankingTabsRef} activeId={sortBy} className="rounded-md bg-blue-700 shadow-md ring-1 ring-blue-800" />
          <button type="button" role="tab" aria-selected={sortBy === 'tickets'} data-sliding-tab="tickets" onClick={() => setSortBy('tickets')} className={`relative z-10 min-h-11 rounded-md px-1 py-2 text-xs font-extrabold leading-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 sm:px-2 ${sortBy === 'tickets' ? 'bg-transparent text-white shadow-none' : 'text-slate-800 hover:bg-white/70'}`}>Tiket Terbanyak</button>
          <button type="button" role="tab" aria-selected={sortBy === 'combined'} data-sliding-tab="combined" onClick={() => setSortBy('combined')} className={`relative z-10 min-h-11 rounded-md px-1 py-2 text-xs font-extrabold leading-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 sm:px-2 ${sortBy === 'combined' ? 'bg-transparent text-white shadow-none' : 'text-slate-800 hover:bg-white/70'}`}>Gabungan</button>
          <button type="button" role="tab" aria-selected={sortBy === 'events'} data-sliding-tab="events" onClick={() => setSortBy('events')} className={`relative z-10 min-h-11 rounded-md px-1 py-2 text-xs font-extrabold leading-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 sm:px-2 ${sortBy === 'events' ? 'bg-transparent text-white shadow-none' : 'text-slate-800 hover:bg-white/70'}`}>Event Terbanyak</button>
        </div>
      </div>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}
      {loading ? <div className="h-24 skeleton rounded-2xl" /> : !filteredGuests.length ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Belum ada pembeli lunas untuk filter ini.</div> : <div className="space-y-2">{pageGuests.map((guest, index) => {
        const isExpanded = expanded[guest.whatsapp];
        const rank = (page - 1) * PAGE_SIZE + index + 1;
        return <article key={guest.whatsapp} className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><button type="button" onClick={() => setExpanded((current) => ({ ...current, [guest.whatsapp]: !current[guest.whatsapp] }))} className="flex w-full items-center gap-3 p-4 text-left"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Users className="h-4 w-4" /></span><span className="min-w-0 flex-1"><span className="block truncate font-extrabold text-slate-900">{guest.full_name}</span><span className="mt-0.5 block text-xs text-slate-500">{guest.whatsapp} · {guest.event_count} Event</span></span><span className="hidden shrink-0 text-right text-xs sm:block"><span className="font-bold text-slate-800">{guest.total_tickets} tiket</span><span className="mt-0.5 block text-slate-500">{guest.total_checked_in} check-in · {guest.total_not_checked_in} belum</span></span><span className="ml-auto flex shrink-0 items-center gap-2">{rank <= 3 && <span aria-label={`Peringkat ${rank}`} title={`Peringkat ${rank}`} className={`flex h-9 w-9 flex-col items-center justify-center rounded-full border shadow-sm ${rank === 1 ? 'border-amber-300 bg-amber-100 text-amber-800' : rank === 2 ? 'border-slate-300 bg-slate-100 text-slate-700' : 'border-orange-300 bg-orange-100 text-orange-800'}`}>{rank === 1 ? <Crown className="h-3.5 w-3.5 fill-amber-300" /> : <Medal className="h-3.5 w-3.5" />}<span className="text-[9px] font-black leading-none">{rank}</span></span>}{isExpanded ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}</span></button>{isExpanded && <div className="space-y-2 border-t border-slate-100 p-3 sm:p-4">{guest.events.map((event) => <div key={event.event_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-800">{event.title}</p><p className="mt-0.5 text-xs text-slate-500">{formatDate(event.date)} · {event.order_count} order · {event.order_numbers.join(', ') || 'Order lama'}</p><div className="mt-1 flex gap-3 text-xs font-semibold text-slate-600"><span>{event.ticket_count} tiket</span><span className="text-emerald-700">{event.checked_in} hadir</span><span>{event.not_checked_in} belum</span></div></div><button type="button" onClick={() => setMessageTarget({ guest, eventId: event.event_id })} aria-label={`Kirim pesan WhatsApp ke ${guest.full_name} untuk ${event.title}`} title="Kirim pesan WhatsApp" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-white text-blue-700 transition hover:bg-blue-50"><WhatsAppIcon className="h-4 w-4" /></button></div>)}</div>}</article>;
      })}</div>}
      <TicketPagination page={page} pageSize={PAGE_SIZE} total={filteredGuests.length} onPageChange={setPage} />
      <div className="print-sheet ticket-audience-print"><div className="print-brand"><h1>DATABASE PENONTON</h1><p>Standupindo Cilegon</p></div><table><thead><tr>{AUDIENCE_HEADERS.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{audienceRows.map((row) => <tr key={row.id}>{row.values.map((value, index) => <td key={`${row.id}-${index}`}>{value}</td>)}</tr>)}</tbody></table></div>
      <Modal open={Boolean(messageTarget)} onClose={() => { setMessageTarget(null); setMessageActivities([]); setMessageError(''); setPendingConfirmation(null); setPendingConfirmationEventId(null); }} title="Pesan WhatsApp" size="sm" mobilePresentation="bottom-sheet">
        {messageTarget && <div className="space-y-3">
          <div className="truncate rounded-lg bg-blue-50 px-3 py-2 text-xs text-slate-700"><span className="font-bold">{messageTarget.guest.full_name}</span> · {targetEvent?.title ?? 'Event'}</div>
          <p className="text-xs text-slate-500">Pilih template. Setelah mengirim di WhatsApp, konfirmasi dengan ikon centang.</p>
          {messageError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{messageError}</p>}
          {messageLoading ? <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />Memuat status pesan...</div> : ([
            { type: 'thanks' as const, title: 'Thanks' },
            { type: 'upcoming_event' as const, title: 'Event Mendatang' },
            { type: 'promo' as const, title: 'Promo' },
          ]).map(({ type, title }) => {
            const messageEventId = type === 'thanks' ? messageTarget.eventId : nearestUpcomingEvent?.id;
            const activity = messageEventId ? activityFor(type, messageEventId) : undefined;
            const sent = activity?.delivery_status === 'sent';
            const working = messageBusy === type;
            return <article key={type} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
              <div className="min-w-0 flex-1"><h3 className="truncate text-sm font-bold text-slate-900">{title}</h3><span className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold ${sent ? 'text-emerald-700' : 'text-amber-700'}`}>{sent ? <><Check className="h-3 w-3" />Sudah dikirim</> : <><Clock3 className="h-3 w-3" />Belum dikirim</>}</span>{activity?.sends?.length ? <span className="ml-2 text-[10px] text-slate-500">· {activity.sends.length}×</span> : null}</div>
              <div className="flex shrink-0 gap-1">
                <button type="button" onClick={() => void sendTemplate(type)} disabled={working || messageLoading} aria-label={sent ? `Kirim ulang template ${title} via WhatsApp` : `Kirim template ${title} via WhatsApp`} title={sent ? 'Kirim lagi via WhatsApp' : 'Kirim via WhatsApp'} className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white transition hover:bg-blue-700 disabled:opacity-50">{working ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <WhatsAppIcon className="h-4 w-4" />}</button>
                {activity && pendingConfirmation === type && <button type="button" onClick={() => void markTemplateSent(type)} disabled={working || messageLoading} aria-label={sent ? 'Konfirmasi pesan dikirim ulang' : 'Tandai pesan sudah dikirim'} title={sent ? 'Konfirmasi kirim ulang' : 'Tandai sudah dikirim'} className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:opacity-50">{working ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}</button>}
              </div>
            </article>;
          })}
        </div>}
      </Modal>
    </div>
  );
}