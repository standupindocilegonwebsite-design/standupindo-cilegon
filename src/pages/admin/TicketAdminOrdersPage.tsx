import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCheck, Eye, Gift, Info, KeyRound, Printer, RefreshCw, Search, ShieldCheck, Ticket as TicketIcon, Trash2, X } from 'lucide-react';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import type { EventItem, TicketOrder } from '@/lib/types';
import { formatPrice, getEventStatus } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { AdminModal as Modal } from '@/components/admin/AdminModal';
import { TicketPagination } from '@/components/TicketPagination';
import { TicketWorkspaceHeader } from '@/pages/admin/TicketWorkspaceHeader';
import { SearchableEventSelect } from '@/components/ui/SearchableEventSelect';
import { SlidingTabIndicator } from '@/components/ui/SlidingTabIndicator';

const PAGE_SIZE = 25;

type TicketActionResult = {
  error?: string;
  status?: string;
  access_code_id?: string;
  access_code?: string;
  whatsapp_url?: string;
  signed_url?: string;
  last_sent_at?: string;
  send_count?: number;
  deleted?: boolean;
  warning?: string;
  email_status?: string;
  already_sent?: boolean;
  reviews?: MidtransReview[];
};

type MidtransReview = {
  review_kind: 'allocation' | 'email';
  ticket_order_id: string;
  provider_order_id?: string | null;
  transaction_status?: string | null;
  allocation_status: string;
  review_reason?: string | null;
  updated_at: string;
  order: Pick<TicketOrder, 'id' | 'order_number' | 'event_id' | 'full_name' | 'email' | 'ticket_category' | 'quantity' | 'total_price' | 'status' | 'payment_channel'>;
};

async function invokeTicketAdmin(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('ticketing-admin', { body });
  if (!error) return { data: data as TicketActionResult, error: null as string | null };
  const context = (error as Error & { context?: Response }).context;
  if (context && typeof context.json === 'function') {
    try {
      const response = await context.json() as TicketActionResult;
      return { data: response, error: response.error ?? error.message };
    } catch {
      return { data: null as TicketActionResult | null, error: error.message };
    }
  }
  return { data: null as TicketActionResult | null, error: error.message };
}

function statusTone(status: string) {
  if (status === 'Lunas' || status === 'Terverifikasi') return 'bg-emerald-700 text-white';
  if (status === 'Menunggu Verifikasi' || status === 'Sudah Bayar') return 'bg-amber-500 text-slate-950';
  if (status === 'Ditolak' || status === 'Dibatalkan') return 'bg-red-700 text-white';
  if (status === 'Expired') return 'bg-slate-700 text-white';
  return 'bg-blue-700 text-white';
}

function paymentSnapshotDetails(snapshot: Record<string, unknown> | null | undefined, paymentChannel?: TicketOrder['payment_channel']) {
  if (paymentChannel === 'midtrans') return ['Metode: Midtrans Snap', 'Pembayaran dikonfirmasi otomatis oleh backend.'];
  if (!snapshot) return ['Snapshot informasi pembayaran tidak tersedia.'];
  const recipient = typeof snapshot.recipient_name === 'string' ? snapshot.recipient_name.trim() : '';
  const bank = typeof snapshot.bank_name === 'string' ? snapshot.bank_name.trim() : '';
  const account = typeof snapshot.account_number === 'string' ? snapshot.account_number.trim() : '';
  const note = typeof snapshot.note === 'string' ? snapshot.note.trim() : '';
  const qrisPath = typeof snapshot.qris_storage_path === 'string' ? snapshot.qris_storage_path.trim() : '';
  const qrisRecipient = typeof snapshot.qris_recipient_name === 'string' && snapshot.qris_recipient_name.trim()
    ? snapshot.qris_recipient_name.trim()
    : recipient;
  const method = bank || account ? 'Transfer' : qrisPath ? 'QRIS' : 'Informasi pembayaran';
  const details = [
    `Metode: ${method}`,
    recipient && (bank || account) ? `Penerima transfer: ${recipient}` : recipient && !qrisPath ? `Penerima: ${recipient}` : '',
    qrisPath && qrisRecipient ? `Penerima QRIS: ${qrisRecipient}` : '',
    bank ? `Bank: ${bank}` : '',
    account ? `Nomor rekening: ${account}` : '',
    qrisPath ? 'QRIS tersedia pada snapshot order' : '',
    note ? `Catatan pembayaran: ${note}` : '',
  ].filter(Boolean);
  return details.length ? details : ['Snapshot informasi pembayaran tidak tersedia.'];
}

function csvCell(value: string | number) {
  const text = String(value);
  // eslint-disable-next-line no-control-regex -- detect control bytes before spreadsheet formula prefixes.
  const safeText = typeof value === 'string' && /^[\s\u0000-\u001F]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export function TicketAdminOrdersPage({ orders, events, loading, onReload, initialOrderId }: { orders: TicketOrder[]; events: EventItem[]; loading: boolean; onReload: () => void; initialOrderId?: string | null }) {
  const statusTabsRef = useRef<HTMLDivElement>(null);
  const handledInitialOrderIdRef = useRef<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Menunggu Verifikasi');
  const [eventFilter, setEventFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [busyOrder, setBusyOrder] = useState<string | null>(null);
  const [detailsOrderId, setDetailsOrderId] = useState<string | null>(null);
  const [confirmingOrderReview, setConfirmingOrderReview] = useState<{ orderId: string; resolution: 'Lunas' | 'Ditolak' } | null>(null);
  const [proofPreview, setProofPreview] = useState<{ orderId: string; url: string } | null>(null);
  const [deleteOrderId, setDeleteOrderId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [accessByOrder, setAccessByOrder] = useState<Record<string, { id: string; code: string; whatsappUrl: string; sentAt?: string; sendCount?: number }>>({});
  const [midtransReviews, setMidtransReviews] = useState<MidtransReview[]>([]);
  const [loadingMidtransReviews, setLoadingMidtransReviews] = useState(false);
  const [showMidtransReviewInfo, setShowMidtransReviewInfo] = useState(false);

  const eventById = useMemo(() => new Map(events.map((event) => [event.id, event])), [events]);
  const selectableEvents = useMemo(() => events.filter((event) => getEventStatus(event.status, event.date) !== 'completed'), [events]);
  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesQuery = !query || [order.order_number ?? '', order.full_name, order.whatsapp, order.ticket_category, eventById.get(order.event_id)?.title ?? ''].join(' ').toLowerCase().includes(query);
      const matchesStatus = statusFilter === 'Menunggu Verifikasi'
        ? order.payment_channel !== 'midtrans' && (order.status === 'Menunggu Verifikasi' || order.status === 'Sudah Bayar')
        : statusFilter === 'Pembayaran Online'
          ? order.payment_channel === 'midtrans' && order.status === 'Menunggu Pembayaran'
        : statusFilter === 'Lunas'
          ? order.status === 'Lunas'
          : order.status === 'Ditolak' || order.status === 'Expired';
      return matchesQuery && matchesStatus && (eventFilter === 'all' || order.event_id === eventFilter);
    });
  }, [eventById, eventFilter, orders, search, statusFilter]);
  const pageOrders = filteredOrders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const detailsOrder = orders.find((order) => order.id === detailsOrderId) ?? null;
  const detailsEvent = detailsOrder ? eventById.get(detailsOrder.event_id) : null;
  const detailsAccess = detailsOrder ? accessByOrder[detailsOrder.id] : null;
  const detailsPaymentTimestamp = detailsOrder?.payment_channel === 'midtrans'
    ? detailsOrder.payment_verified_at
    : detailsOrder?.payment_submitted_at;
  const detailsCanReview = detailsOrder ? detailsOrder.status === 'Menunggu Verifikasi' || detailsOrder.status === 'Sudah Bayar' : false;
  const deleteOrder = orders.find((order) => order.id === deleteOrderId) ?? null;

  async function loadMidtransReviews() {
    setLoadingMidtransReviews(true);
    const { data, error: actionError } = await invokeTicketAdmin({ action: 'midtrans-review-list' });
    setLoadingMidtransReviews(false);
    if (actionError || !data) {
      setError(actionError ?? 'Daftar pemeriksaan Midtrans gagal dimuat.');
      return;
    }
    setMidtransReviews(data.reviews ?? []);
  }

  useEffect(() => { setPage(1); }, [eventFilter, search, statusFilter]);
  useEffect(() => { void loadMidtransReviews(); }, []);
  useEffect(() => {
    if (!initialOrderId || loading || handledInitialOrderIdRef.current === initialOrderId) return;
    handledInitialOrderIdRef.current = initialOrderId;
    if (orders.some((order) => order.id === initialOrderId)) {
      setDetailsOrderId(initialOrderId);
    } else {
      setError('Pesanan dari notifikasi sudah tidak tersedia atau tidak dapat diakses.');
    }
  }, [initialOrderId, loading, orders]);
  useEffect(() => {
    if (eventFilter !== 'all' && !selectableEvents.some((event) => event.id === eventFilter)) setEventFilter('all');
  }, [eventFilter, selectableEvents]);
  useEffect(() => {
    if (page > Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE))) setPage(1);
  }, [filteredOrders.length, page]);

  async function reviewOrder(order: TicketOrder, resolution: 'Lunas' | 'Ditolak') {
    setBusyOrder(order.id);
    setError('');
    const { data, error: actionError } = await invokeTicketAdmin({ action: 'resolve-order', order_id: order.id, resolution });
    setBusyOrder(null);
    if (actionError || !data) {
      setError(actionError ?? 'Order gagal diperbarui.');
      return;
    }
    if (resolution === 'Lunas' && data.access_code_id && data.access_code && data.whatsapp_url) {
      setAccessByOrder((current) => ({ ...current, [order.id]: { id: data.access_code_id!, code: data.access_code!, whatsappUrl: data.whatsapp_url!, sentAt: data.last_sent_at, sendCount: data.send_count } }));
    }
    setConfirmingOrderReview(null);
    await onReload();
  }

  async function refreshOnlinePayment(order: TicketOrder) {
    setBusyOrder(order.id);
    setError('');
    const { data, error: invokeError } = await supabase.functions.invoke<{
      order?: Pick<TicketOrder, 'status'>;
      transaction?: { allocation_status?: string; review_reason?: string | null } | null;
      error?: string;
    }>('ticketing-public', {
      body: { action: 'midtrans-payment-status', order_id: order.id, whatsapp: order.whatsapp },
    });
    setBusyOrder(null);
    if (invokeError || data?.error || !data?.order) {
      const context = (invokeError as (Error & { context?: Response }) | null)?.context;
      let message = data?.error ?? invokeError?.message ?? 'Status pembayaran Midtrans gagal diperiksa.';
      if (context && typeof context.json === 'function') {
        try {
          const response = await context.json() as { error?: string };
          message = response.error ?? message;
        } catch {
          message = invokeError?.message ?? message;
        }
      }
      setError(message);
      return;
    }
    await onReload();
    if (data.order.status !== 'Lunas') {
      setError(data.transaction?.allocation_status === 'needs_admin_review'
        ? data.transaction.review_reason ?? 'Pembayaran sukses dan perlu diperiksa Admin.'
        : 'Midtrans belum mengonfirmasi pembayaran Lunas. Status order belum berubah.');
    }
  }

  async function retryMidtransEmail(orderId: string) {
    setBusyOrder(orderId);
    setError('');
    const { data, error: actionError } = await invokeTicketAdmin({ action: 'retry-payment-email', order_id: orderId });
    setBusyOrder(null);
    if (actionError || !data || data.email_status !== 'sent') {
      setError(actionError ?? 'Email konfirmasi belum berhasil dikirim.');
      return;
    }
    await loadMidtransReviews();
  }

  async function resendAccessCode(order: TicketOrder) {
    setBusyOrder(order.id);
    setError('');
    const { data, error: actionError } = await invokeTicketAdmin({ action: 'resend-access-code', order_id: order.id });
    setBusyOrder(null);
    if (actionError || !data?.access_code_id || !data.access_code || !data.whatsapp_url) {
      setError(actionError ?? 'Access Code belum tersedia.');
      return;
    }
    setAccessByOrder((current) => ({ ...current, [order.id]: { id: data.access_code_id!, code: data.access_code!, whatsappUrl: data.whatsapp_url!, sentAt: data.last_sent_at, sendCount: data.send_count } }));
    await onReload();
  }

  async function openProof(order: TicketOrder) {
    setBusyOrder(order.id);
    setError('');
    const { data, error: actionError } = await invokeTicketAdmin({ action: 'proof-url', order_id: order.id });
    setBusyOrder(null);
    if (actionError || !data?.signed_url) {
      setError(actionError ?? 'Bukti pembayaran gagal dibuka.');
      return;
    }
    setProofPreview({ orderId: order.id, url: data.signed_url });
  }

  async function markSent(orderId: string) {
    const access = accessByOrder[orderId];
    if (!access) return;
    setBusyOrder(orderId);
    const { data, error: actionError } = await invokeTicketAdmin({ action: 'mark-access-code-sent', access_code_id: access.id });
    setBusyOrder(null);
    if (actionError || !data) {
      setError(actionError ?? 'Status pengiriman gagal dicatat.');
      return;
    }
    setAccessByOrder((current) => ({ ...current, [orderId]: { ...access, sentAt: data.last_sent_at, sendCount: data.send_count } }));
    await onReload();
  }

  async function deleteExpiredOrder(order: TicketOrder) {
    if (order.status !== 'Expired') return;
    setBusyOrder(order.id);
    setError('');
    const { data, error: actionError } = await invokeTicketAdmin({ action: 'delete-expired-order', order_id: order.id });
    setBusyOrder(null);
    if (actionError || !data?.deleted) {
      setError(actionError ?? 'Order Expired gagal dihapus.');
      return;
    }
    setDeleteOrderId(null);
    setDetailsOrderId(null);
    if (data.warning) setError(data.warning);
    await onReload();
  }

  function printOrders() {
    document.body.dataset.printMode = 'ticket-orders';
    window.setTimeout(() => { window.print(); delete document.body.dataset.printMode; }, 0);
  }

  function exportCsv() {
    const rows: Array<Array<string | number>> = [
      ['Order', 'Event', 'Nama', 'WhatsApp', 'Tiket', 'Jumlah', 'Sumber Transaksi', 'Metode Pembayaran', 'Jenis order', 'Alasan Free Pass', 'Total', 'Status', 'Waktu'],
      ...filteredOrders.map((order) => [order.order_number ?? order.id, eventById.get(order.event_id)?.title ?? '', order.full_name, order.whatsapp, order.ticket_category, order.quantity, order.sale_channel === 'community' ? 'Tiket Komunitas' : order.sale_channel === 'ots' ? 'OTS' : order.order_type === 'free_pass' ? 'Free Pass' : order.order_type === 'public_access' ? 'Tiket Akses Gratis' : 'Online', order.payment_channel === 'midtrans' ? 'Midtrans' : order.payment_channel === 'manual' ? 'Manual' : 'Tidak tercatat', order.order_type === 'free_pass' ? 'Free Pass' : order.order_type === 'public_access' ? 'Tiket Akses Gratis' : 'Berbayar', order.free_pass_reason ?? '', order.order_type === 'free_pass' || order.order_type === 'public_access' ? 'Gratis' : order.total_price, order.status, order.created_at]),
    ];
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `order-tiket-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const waitingReview = filteredOrders.filter((order) => order.status === 'Menunggu Verifikasi' || order.status === 'Sudah Bayar');
  const statusTabs = [
    { value: 'Menunggu Verifikasi', label: 'MENUNGGU VERIFIKASI' },
    { value: 'Pembayaran Online', label: 'PEMBAYARAN ONLINE' },
    { value: 'Lunas', label: 'LUNAS' },
    { value: 'Ditolak', label: 'DITOLAK' },
  ];

  return (
    <div className="space-y-5">
      <TicketWorkspaceHeader title="Order" subtitle={`${filteredOrders.length} order sesuai filter · ${waitingReview.length} menunggu verifikasi.`} action={<div className="flex shrink-0 gap-2"><button type="button" onClick={exportCsv} disabled={!filteredOrders.length} className="inline-flex min-h-10 items-center rounded-xl bg-white px-3 py-2 text-xs font-bold text-blue-800 shadow-sm transition hover:bg-blue-50 disabled:opacity-50">Export CSV</button><button type="button" onClick={printOrders} disabled={!filteredOrders.length} className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-blue-800 shadow-sm transition hover:bg-blue-50 disabled:opacity-50" aria-label="Cetak order" title="Cetak order"><Printer className="h-4 w-4" /></button></div>} />
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-extrabold text-slate-900">Pemeriksaan Midtrans</h2>
            <p className="mt-0.5 text-xs text-slate-500">Pembayaran sukses tanpa alokasi kuota dan email gagal.</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" onClick={() => void loadMidtransReviews()} disabled={loadingMidtransReviews} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-blue-200 hover:text-blue-700 disabled:cursor-wait disabled:opacity-60" aria-label="Refresh pemeriksaan Midtrans" title="Refresh pemeriksaan Midtrans">
              <RefreshCw className={`h-4 w-4 ${loadingMidtransReviews ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setShowMidtransReviewInfo(true)}
              aria-label="Informasi pemeriksaan Midtrans"
              title="Informasi pemeriksaan Midtrans"
              className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-blue-700 transition hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Info className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>
        {loadingMidtransReviews && !midtransReviews.length
          ? <div className="h-16 skeleton rounded-xl" />
          : !midtransReviews.length
            ? <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-500">Tidak ada transaksi Midtrans yang perlu diperiksa.</p>
            : <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
              {midtransReviews.map((review) => <article key={`${review.review_kind}-${review.ticket_order_id}`} className="space-y-2 p-3 sm:p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-all font-mono text-xs font-bold text-slate-900">{review.order.order_number ?? review.order.id}</p>
                    <p className="mt-0.5 font-semibold text-slate-800">{review.order.full_name} · {review.order.ticket_category} × {review.order.quantity}</p>
                    <p className="text-xs text-slate-500">{eventById.get(review.order.event_id)?.title ?? 'Event'} · {formatPrice(review.order.total_price)}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase ${review.review_kind === 'email' ? 'bg-amber-100 text-amber-900' : 'bg-red-100 text-red-800'}`}>
                    {review.review_kind === 'email' ? review.allocation_status === 'email_pending' ? 'Email menunggu' : 'Email gagal' : 'Alokasi perlu review'}
                  </span>
                </div>
                <p className="text-xs leading-5 text-slate-600">{review.review_reason || (review.review_kind === 'email' ? 'Email konfirmasi belum terkirim.' : 'Pembayaran sukses, tetapi tiket belum dialokasikan.')}</p>
                {review.provider_order_id && <p className="break-all text-[11px] text-slate-500">Midtrans: {review.provider_order_id} · {review.transaction_status ?? 'status tercatat'}</p>}
                {review.review_kind === 'email' && <button type="button" onClick={() => void retryMidtransEmail(review.ticket_order_id)} disabled={busyOrder === review.ticket_order_id} className="btn-secondary min-h-9 px-3 text-xs">
                  {busyOrder === review.ticket_order_id ? 'Mengirim...' : 'Coba kirim email lagi'}
                </button>}
              </article>)}
            </div>}
      </section>
      {showMidtransReviewInfo && <Modal
        open
        onClose={() => setShowMidtransReviewInfo(false)}
        title="Tentang Pemeriksaan Midtrans"
        titleEyebrow="Informasi"
        titleLayout="stacked"
        size="sm"
      >
        <div className="space-y-3 text-sm leading-6 text-slate-700">
          <p>Bagian ini membantu Admin menangani pembayaran Midtrans yang memerlukan tindak lanjut.</p>
          <ul className="list-disc space-y-2 pl-5">
            <li><strong>Pembayaran sukses tanpa alokasi kuota:</strong> pembayaran telah terkonfirmasi, tetapi tiket belum berhasil diterbitkan.</li>
            <li><strong>Email gagal atau tertunda:</strong> tiket sudah diproses, tetapi email konfirmasi perlu dikirim ulang.</li>
          </ul>
          <p className="rounded-xl border border-blue-100 bg-blue-50 px-3 py-2.5 text-xs leading-5 text-blue-900">Tombol reload hanya memuat ulang daftar tindak lanjut ini. Tombol tersebut tidak memeriksa status semua transaksi.</p>
        </div>
      </Modal>}
      <div ref={statusTabsRef} data-sliding-indicator-theme={statusFilter === 'Ditolak' ? 'rose-600' : 'blue-700'} role="tablist" aria-label="Filter status order" className="relative isolate flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        <SlidingTabIndicator trackRef={statusTabsRef} activeId={statusFilter} className={`rounded-lg shadow-sm ${statusFilter === 'Ditolak' ? 'bg-rose-600' : 'bg-blue-700'}`} />
        {statusTabs.map((tab) => <button key={tab.value} type="button" role="tab" aria-selected={statusFilter === tab.value} data-sliding-tab={tab.value} onClick={() => setStatusFilter(tab.value)} className={`relative z-10 min-h-10 shrink-0 rounded-lg px-3 py-2 text-[11px] font-bold uppercase transition sm:text-xs ${statusFilter === tab.value ? 'bg-transparent text-white shadow-none' : 'bg-white/70 text-slate-600 hover:bg-white'}`}>{tab.label}</button>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
        <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input-field pl-10" placeholder="Cari order, nama, WhatsApp..." value={search} onChange={(event) => setSearch(event.target.value)} /></div>
        <SearchableEventSelect options={selectableEvents} value={eventFilter} onChange={setEventFilter} allLabel="Semua Event dalam scope" ariaLabel="Filter Event Order" />
      </div>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}
      {loading ? <div className="h-28 skeleton rounded-2xl" /> : !filteredOrders.length ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Belum ada order untuk filter ini.</div> : <div className="space-y-2">{pageOrders.map((order) => {
        const event = eventById.get(order.event_id);
        return <article key={order.id} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-sm font-extrabold text-slate-950">{order.full_name}</h2>
              <p className="mt-1 truncate text-xs text-slate-600">{event?.title ?? 'Event'}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${statusTone(order.status)}`}>{order.status}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {order.payment_channel === 'midtrans' && <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-extrabold uppercase text-indigo-800 ring-1 ring-indigo-100">MIDTRANS</span>}
            {order.sale_channel === 'ots' && <span className="rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-extrabold text-violet-800 ring-1 ring-violet-100">OTS</span>}
            {order.sale_channel === 'community' && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold text-emerald-800 ring-1 ring-emerald-100">TIKET KOMUNITAS</span>}
            {order.order_type === 'free_pass' && <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-extrabold text-amber-900 ring-1 ring-amber-100"><Gift className="h-3 w-3" />Free Pass</span>}
            {order.order_type === 'public_access' && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold text-emerald-800 ring-1 ring-emerald-100">TIKET AKSES GRATIS</span>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800">
              <TicketIcon className="h-3.5 w-3.5 shrink-0 text-blue-700" />
              <span className="truncate">{order.ticket_category.toUpperCase()}</span>
            </span>
            <span className="shrink-0 rounded-md bg-blue-700 px-2 py-1.5 text-[10px] font-extrabold tracking-wide text-white">{order.quantity} TIKET</span>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Total</p>
              <p className="mt-0.5 truncate text-sm font-extrabold text-slate-900">{order.order_type === 'free_pass' ? 'GRATIS · FREE PASS' : order.order_type === 'public_access' ? 'GRATIS · TIKET AKSES' : formatPrice(order.total_price)}</p>
              {order.order_type === 'free_pass' && order.free_pass_reason && <p className="mt-1 line-clamp-2 text-xs text-amber-800">Alasan: {order.free_pass_reason}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {statusFilter === 'Pembayaran Online' && <button type="button" onClick={() => void refreshOnlinePayment(order)} disabled={busyOrder === order.id} aria-label={`Periksa status Midtrans ${order.order_number ?? order.id}`} title="Periksa status pembayaran Midtrans" className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-blue-200 bg-white text-blue-800 transition hover:bg-blue-50 disabled:opacity-50">
                <RefreshCw className={`h-4 w-4 ${busyOrder === order.id ? 'animate-spin' : ''}`} />
              </button>}
              <button type="button" onClick={() => setDetailsOrderId(order.id)} aria-label={`Lihat detail order ${order.order_number ?? order.id}`} title="Lihat detail dan aksi" className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white transition hover:bg-blue-800">
                <Eye className="h-5 w-5" />
              </button>
            </div>
          </div>
        </article>;
      })}</div>}
      <Modal
        open={Boolean(detailsOrder)}
        onClose={() => {
          if (busyOrder === detailsOrder?.id) return;
          setDetailsOrderId(null);
          setConfirmingOrderReview(null);
          setProofPreview(null);
        }}
        title={proofPreview?.orderId === detailsOrder?.id ? 'Bukti Pembayaran' : confirmingOrderReview && confirmingOrderReview.orderId === detailsOrder?.id ? (confirmingOrderReview.resolution === 'Lunas' ? 'Konfirmasi Pembayaran' : 'Konfirmasi Penolakan') : 'Detail Order'}
        size="lg"
      >
        {detailsOrder && (proofPreview?.orderId === detailsOrder.id ? <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs font-bold text-blue-700">{detailsOrder.order_number ?? detailsOrder.id}</p>
              <p className="mt-1 truncate text-sm font-bold text-slate-900">{detailsOrder.full_name} · {formatPrice(detailsOrder.payment_amount ?? detailsOrder.total_price)}</p>
            </div>
            <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">{detailsOrder.status}</span>
          </div>
          <div className="flex min-h-64 items-center justify-center overflow-hidden rounded-xl border border-slate-300 bg-slate-100 p-2 sm:min-h-80 sm:p-4">
            <img
              src={proofPreview.url}
              alt={`Bukti pembayaran order ${detailsOrder.order_number ?? detailsOrder.id}`}
              onError={() => setError('Gambar bukti pembayaran gagal dimuat. Tutup pratinjau lalu coba buka kembali.')}
              className="mx-auto block max-h-[65dvh] w-full object-contain"
            />
          </div>
          <p className="text-center text-xs text-slate-500">Bukti pembayaran ditampilkan di sini agar dapat diperiksa sebelum order dikonfirmasi atau ditolak.</p>
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
          <button type="button" onClick={() => setProofPreview(null)} className="btn-secondary w-full">Kembali ke Detail Order</button>
        </div> : confirmingOrderReview?.orderId === detailsOrder.id ? confirmingOrderReview.resolution === 'Lunas' ? <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-base font-extrabold text-slate-950">Yakin ingin mengonfirmasi pembayaran ini?</p>
            <p className="mt-2 text-sm leading-6 text-slate-700">
              Order <span className="font-mono font-bold">{detailsOrder.order_number ?? detailsOrder.id}</span> atas nama <span className="font-bold">{detailsOrder.full_name}</span> akan ditandai lunas.
              Setelah dikonfirmasi, sistem akan menerbitkan tiket digital beserta QR dan Access Code untuk pembeli.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <p className="rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">Event</span><br /><span className="font-semibold text-slate-900">{detailsEvent?.title ?? 'Event'}</span></p>
            <p className="rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">Tiket</span><br /><span className="font-semibold text-slate-900">{detailsOrder.ticket_category} · {detailsOrder.quantity} tiket</span></p>
            <p className="rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">Total order</span><br /><span className="font-extrabold text-slate-900">{formatPrice(detailsOrder.total_price)}</span></p>
            <p className="rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">Nominal dibayar</span><br /><span className="font-semibold text-slate-900">{detailsOrder.payment_amount == null ? '—' : formatPrice(detailsOrder.payment_amount)}</span></p>
          </div>
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button type="button" onClick={() => setConfirmingOrderReview(null)} disabled={busyOrder === detailsOrder.id} className="btn-secondary flex-1">Batal</button>
            <button type="button" onClick={() => void reviewOrder(detailsOrder, 'Lunas')} disabled={busyOrder === detailsOrder.id} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">
              <Check className="h-4 w-4" />{busyOrder === detailsOrder.id ? 'Memproses...' : 'Ya, Konfirmasi Lunas'}
            </button>
          </div>
        </div> : <div className="space-y-4">
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-base font-extrabold text-slate-950">Yakin ingin menolak pembayaran ini?</p>
            <p className="mt-2 text-sm leading-6 text-slate-700">
              Order <span className="font-mono font-bold">{detailsOrder.order_number ?? detailsOrder.id}</span> atas nama <span className="font-bold">{detailsOrder.full_name}</span> akan ditandai ditolak. Tiket digital dan QR tidak akan diterbitkan.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <p className="rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">Event</span><br /><span className="font-semibold text-slate-900">{detailsEvent?.title ?? 'Event'}</span></p>
            <p className="rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">Tiket</span><br /><span className="font-semibold text-slate-900">{detailsOrder.ticket_category} · {detailsOrder.quantity} tiket</span></p>
            <p className="rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">Total order</span><br /><span className="font-extrabold text-slate-900">{formatPrice(detailsOrder.total_price)}</span></p>
            <p className="rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">Nominal dibayar</span><br /><span className="font-semibold text-slate-900">{detailsOrder.payment_amount == null ? '—' : formatPrice(detailsOrder.payment_amount)}</span></p>
          </div>
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button type="button" onClick={() => setConfirmingOrderReview(null)} disabled={busyOrder === detailsOrder.id} className="btn-secondary flex-1">Batal</button>
            <button type="button" onClick={() => void reviewOrder(detailsOrder, 'Ditolak')} disabled={busyOrder === detailsOrder.id} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-red-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50">
              <X className="h-4 w-4" />{busyOrder === detailsOrder.id ? 'Memproses...' : 'Ya, Tolak Pembayaran'}
            </button>
          </div>
        </div> : <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-300 border-l-4 border-l-blue-700 bg-white p-4">
            <div className="min-w-0">
              <p className="font-mono text-xs font-bold text-blue-700">{detailsOrder.order_number ?? detailsOrder.id}</p>
              <h2 className="mt-1 text-lg font-extrabold text-slate-950">{detailsOrder.full_name}</h2>
              <p className="mt-1 text-sm font-semibold text-slate-700">{detailsEvent?.title ?? 'Event'}</p>
              <div className="mt-2 inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900">
                <TicketIcon className="h-4 w-4 shrink-0 text-blue-700" />
                <span className="truncate uppercase">{detailsOrder.ticket_category}</span>
                <span className="shrink-0 rounded-md bg-blue-700 px-2 py-1 text-[10px] font-extrabold tracking-wide text-white">{detailsOrder.quantity} TIKET</span>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              {detailsOrder.order_type === 'free_pass' && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-900">FREE PASS</span>}
              {detailsOrder.order_type === 'public_access' && <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-900">TIKET AKSES GRATIS</span>}
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusTone(detailsOrder.status)}`}>{detailsOrder.status}</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <p className="rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">WhatsApp</span><br /><span className="font-semibold text-slate-900">{detailsOrder.whatsapp}</span></p>
            {detailsOrder.email && <p className="min-w-0 rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">Email</span><br /><span className="break-all font-semibold text-slate-900">{detailsOrder.email}</span></p>}
            <p className="rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">Total</span><br /><span className="font-extrabold text-slate-900">{detailsOrder.order_type === 'free_pass' ? 'GRATIS · FREE PASS' : detailsOrder.order_type === 'public_access' ? 'GRATIS · TIKET AKSES' : formatPrice(detailsOrder.total_price)}</span></p>
            <p className="rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">Nominal dibayar</span><br /><span className="font-semibold text-slate-900">{detailsOrder.order_type === 'free_pass' || detailsOrder.order_type === 'public_access' ? 'Tidak ada pembayaran' : detailsOrder.payment_amount == null ? '—' : formatPrice(detailsOrder.payment_amount)}</span></p>
            <p className="rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">Order dibuat</span><br /><span className="font-semibold text-slate-900">{new Date(detailsOrder.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</span></p>
            {detailsPaymentTimestamp && <p className="rounded-lg border border-slate-200 p-3"><span className="text-[11px] font-medium text-slate-500">{detailsOrder.payment_channel === 'midtrans' ? 'Pembayaran terkonfirmasi' : 'Pembayaran dikirim'}</span><br /><span className="font-semibold text-slate-900">{new Date(detailsPaymentTimestamp).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</span></p>}
          </div>
          {detailsOrder.order_type === 'free_pass' ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="font-extrabold">Alasan Free Pass</p>
              <p className="mt-1">{detailsOrder.free_pass_reason || detailsOrder.notes || 'Tidak ada alasan tercatat.'}</p>
            </div>
          ) : detailsOrder.order_type === 'public_access' ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <p className="font-extrabold">Tiket Akses Gratis</p>
              <p className="mt-1">Diklaim oleh pengunjung melalui halaman publik; tidak memerlukan pembayaran.</p>
            </div>
          ) : (paymentSnapshotDetails(detailsOrder.payment_method_snapshot).length > 0 || detailsOrder.notes) ? (
            <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
              <p className="font-bold text-slate-900">Detail pembayaran</p>
              {paymentSnapshotDetails(detailsOrder.payment_method_snapshot, detailsOrder.payment_channel).map((detail) => <p key={detail} className="mt-1">{detail}</p>)}
              {detailsOrder.notes && <p className="mt-2 border-t border-slate-200 pt-2"><span className="font-semibold">Catatan pembeli:</span> {detailsOrder.notes}</p>}
            </div>
          ) : null}
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
          <div className="flex items-center gap-2 border-t border-slate-200 pt-3">
            {detailsOrder.payment_proof_path && <button type="button" onClick={() => void openProof(detailsOrder)} disabled={busyOrder === detailsOrder.id} aria-label="Lihat bukti pembayaran" title="Lihat bukti pembayaran" className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800 transition hover:border-blue-700 hover:text-blue-700 disabled:opacity-50"><Eye className="h-5 w-5" /></button>}
            {detailsCanReview && <><button type="button" onClick={() => { setError(''); setConfirmingOrderReview({ orderId: detailsOrder.id, resolution: 'Lunas' }); }} disabled={busyOrder === detailsOrder.id} aria-label="Tandai order lunas" title="Tandai lunas" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-700 text-white transition hover:bg-emerald-800 disabled:opacity-50"><Check className="h-5 w-5" /></button><button type="button" onClick={() => { setError(''); setConfirmingOrderReview({ orderId: detailsOrder.id, resolution: 'Ditolak' }); }} disabled={busyOrder === detailsOrder.id} aria-label="Tolak order" title="Tolak order" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-red-700 text-white transition hover:bg-red-800 disabled:opacity-50"><X className="h-5 w-5" /></button></>}
            {detailsOrder.status === 'Lunas' && <button type="button" onClick={() => void resendAccessCode(detailsOrder)} disabled={busyOrder === detailsOrder.id} aria-label="Cek atau kirim ulang Kode Akses" title="Cek / Kirim Ulang Kode Akses" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-3.5 text-xs font-extrabold text-white transition hover:bg-blue-800 disabled:opacity-50"><KeyRound className="h-4 w-4" />{busyOrder === detailsOrder.id ? 'Memuat...' : 'Cek / Kirim Kode Akses'}</button>}
            {detailsOrder.status === 'Expired' && <button type="button" onClick={() => setDeleteOrderId(detailsOrder.id)} aria-label="Hapus order Expired" title="Hapus order Expired" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-red-700 text-white transition hover:bg-red-800"><Trash2 className="h-5 w-5" /></button>}
          </div>
          {detailsAccess && <div className="space-y-2 rounded-xl border border-blue-200 bg-white p-3"><p className="text-xs font-bold text-slate-900">Access Code untuk WhatsApp + Event</p><p className="font-mono text-lg font-black tracking-widest text-blue-800">{detailsAccess.code}</p><div className="flex gap-2"><a href={detailsAccess.whatsappUrl} target="_blank" rel="noopener noreferrer" aria-label="Buka WhatsApp" title="Buka WhatsApp" className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-700 text-white transition hover:bg-blue-800"><WhatsAppIcon className="h-5 w-5" /></a><button type="button" onClick={() => void markSent(detailsOrder.id)} disabled={busyOrder === detailsOrder.id} aria-label="Tandai access code sudah dikirim" title="Tandai sudah dikirim" className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800 transition hover:border-blue-700 hover:text-blue-700 disabled:opacity-50"><CheckCheck className="h-5 w-5" /></button></div><p className="text-[11px] text-slate-600">{detailsAccess.sentAt ? `Ditandai dikirim ${new Date(detailsAccess.sentAt).toLocaleString('id-ID')} · ${detailsAccess.sendCount ?? 1} kali` : 'Belum ditandai terkirim. Membuka WhatsApp tidak mengubah status ini.'}</p></div>}
          {busyOrder === detailsOrder.id && <p className="text-xs font-semibold text-blue-700">Memproses aksi...</p>}
        </div>)}
      </Modal>
      <Modal open={Boolean(deleteOrder)} onClose={() => busyOrder !== deleteOrder?.id && setDeleteOrderId(null)} title="Hapus Order Expired" size="sm" mobilePresentation="bottom-sheet">
        {deleteOrder && <div className="space-y-4">
          <p className="text-sm leading-6 text-slate-700">Hapus order <span className="font-mono font-bold text-slate-900">{deleteOrder.order_number ?? deleteOrder.id}</span> milik <span className="font-bold text-slate-900">{deleteOrder.full_name}</span>? Tindakan ini tidak dapat dibatalkan.</p>
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setDeleteOrderId(null)} disabled={busyOrder === deleteOrder.id} className="btn-secondary flex-1">Batal</button>
            <button type="button" onClick={() => void deleteExpiredOrder(deleteOrder)} disabled={busyOrder === deleteOrder.id} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-red-700 px-3 py-2 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50">
              <Trash2 className="h-4 w-4" /> {busyOrder === deleteOrder.id ? 'Menghapus...' : 'Hapus'}
            </button>
          </div>
        </div>}
      </Modal>
      <TicketPagination page={page} pageSize={PAGE_SIZE} total={filteredOrders.length} onPageChange={setPage} />
      <div className="hidden print:block">{filteredOrders.map((order) => <p key={order.id}>{order.order_number} · {order.full_name} · {order.whatsapp} · {order.ticket_category} × {order.quantity} · {order.order_type === 'free_pass' ? `FREE PASS · ${order.free_pass_reason ?? 'Tanpa alasan tercatat'}` : order.order_type === 'public_access' ? 'TIKET AKSES GRATIS' : formatPrice(order.total_price)} · {order.status}</p>)}</div>
      <p className="inline-flex items-center gap-2 text-xs text-slate-500"><ShieldCheck className="h-4 w-4" /> Pembayaran hanya berubah setelah verifikasi Admin Tiket.</p>
    </div>
  );
}