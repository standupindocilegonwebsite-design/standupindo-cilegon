import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, ChevronRight, Clock3, Copy, ExternalLink, Plus, Radio, RefreshCw, Users } from 'lucide-react';
import type { Router } from '@/lib/router';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { AdminModal } from '@/components/admin/AdminModal';
import { AdminFormSelect } from '@/components/ui/AdminFormSelect';
import { SearchableEventSelect } from '@/components/ui/SearchableEventSelect';
import { StatusBanner, type StatusBannerVariant } from '@/components/ui/StatusBanner';
import {
  generateDisplayToken,
  getTimeQueueErrorMessage,
  TIME_QUEUE_NEXT_BEHAVIOR_DESCRIPTIONS,
  TIME_QUEUE_NEXT_BEHAVIOR_OPTIONS,
  type TimeQueueNextBehavior,
  type TimeQueueSession,
} from '@/lib/time-queue';
import { TimeQueueOperatorPage } from '@/pages/admin/TimeQueueOperatorPage';

type SelectableRecord = { id: string; title: string; poster: string | null };

function getStatusLabel(session: TimeQueueSession) {
  if (session.archived_at) return 'Diarsipkan';
  if (session.status === 'running') return 'Berjalan';
  if (session.status === 'paused') return 'Dijeda';
  if (session.status === 'completed') return 'Selesai';
  return 'Siap';
}

function getStatusClass(session: TimeQueueSession) {
  if (session.archived_at || session.status === 'completed') return 'bg-slate-100 text-slate-600';
  if (session.status === 'running') return 'bg-emerald-100 text-emerald-800';
  if (session.status === 'paused') return 'bg-amber-100 text-amber-800';
  return 'bg-blue-100 text-blue-800';
}

export function TimeQueueAdminPage({ router, sessionId }: { router: Router; sessionId: string | null }) {
  if (sessionId) return <TimeQueueOperatorPage sessionId={sessionId} router={router} />;
  return <TimeQueueSessionsPage router={router} />;
}

function TimeQueueSessionsPage({ router }: { router: Router }) {
  const { isAdmin } = useAuth();
  const [canCreateSession, setCanCreateSession] = useState(isAdmin);
  const [sessions, setSessions] = useState<TimeQueueSession[]>([]);
  const [events, setEvents] = useState<SelectableRecord[]>([]);
  const [openMics, setOpenMics] = useState<SelectableRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ message: string; variant: StatusBannerVariant } | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createdDisplayLink, setCreatedDisplayLink] = useState('');
  const [name, setName] = useState('');
  const [eventId, setEventId] = useState('');
  const [openMicId, setOpenMicId] = useState('');
  const [nextBehavior, setNextBehavior] = useState<TimeQueueNextBehavior>('stop');

  const showBanner = useCallback((message: string, variant: StatusBannerVariant) => {
    setBanner({ message, variant });
  }, []);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('time_queue_sessions')
      .select('id, name, event_id, open_mic_id, status, next_behavior, current_performer_id, ends_at, paused_remaining_ms, pending_start_confirmation, warning_intervals_seconds, critical_threshold_seconds, version, created_by, archived_at, created_at, updated_at')
      .is('archived_at', null)
      .order('updated_at', { ascending: false });
    setLoading(false);
    if (error) {
      showBanner('Daftar sesi Time Queue gagal dimuat. Periksa akses dan pastikan migration sudah diterapkan.', 'error');
      console.error('Gagal memuat sesi Time Queue.', error);
      return;
    }
    setSessions((data as TimeQueueSession[]) ?? []);
  }, [showBanner]);

  useEffect(() => { void loadSessions(); }, [loadSessions]);

  useEffect(() => {
    if (isAdmin) {
      setCanCreateSession(true);
      return;
    }

    let active = true;
    void supabase.from('time_queue_session_operators')
      .select('session_id')
      .limit(1)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error('Gagal memeriksa akses pembuatan sesi Time Queue.', error);
          showBanner('Hak akses operator Time Queue gagal diperiksa.', 'error');
          return;
        }
        setCanCreateSession(Boolean(data?.length));
      });

    return () => { active = false; };
  }, [isAdmin, showBanner]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    void Promise.all([
      supabase.from('events').select('id, title, poster').order('date', { ascending: false }),
      supabase.from('open_mics').select('id, title, poster').order('date', { ascending: false }),
    ]).then(([eventResult, openMicResult]) => {
      if (!active) return;
      if (eventResult.error) {
        console.error('Gagal memuat daftar Event untuk Time Queue.', eventResult.error);
        showBanner('Daftar Event gagal dimuat.', 'error');
        return;
      }
      if (openMicResult.error) {
        console.error('Gagal memuat daftar Open Mic untuk Time Queue.', openMicResult.error);
        showBanner('Daftar Open Mic gagal dimuat.', 'error');
        return;
      }
      setEvents((eventResult.data as SelectableRecord[]) ?? []);
      setOpenMics((openMicResult.data as SelectableRecord[]) ?? []);
    });
    return () => { active = false; };
  }, [isAdmin, showBanner]);

  async function createSession(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    const displayToken = generateDisplayToken();
    const { data, error } = await supabase.rpc('time_queue_create_session', {
      p_name: name.trim(),
      p_display_token: displayToken,
      p_event_id: eventId || null,
      p_open_mic_id: openMicId || null,
      p_next_behavior: nextBehavior,
    });
    setSaving(false);
    if (error || typeof data !== 'string') {
      const message = error ? getTimeQueueErrorMessage(error) : 'Database tidak mengembalikan ID sesi.';
      showBanner(message, 'error');
      console.error('Gagal membuat sesi Time Queue.', error ?? message);
      return;
    }
    setCreatedDisplayLink(`${window.location.origin}/stage/${displayToken}`);
    setName('');
    setEventId('');
    setOpenMicId('');
    setCreateModalOpen(false);
    showBanner('Sesi Time Queue berhasil dibuat.', 'success');
    await loadSessions();
  }

  async function copyDisplayLink() {
    if (!createdDisplayLink) return;
    try {
      await navigator.clipboard.writeText(createdDisplayLink);
      showBanner('Tautan display berhasil disalin.', 'success');
    } catch (error) {
      console.error('Gagal menyalin tautan display Time Queue.', error);
      showBanner('Tautan belum dapat disalin. Pilih dan salin tautan yang ditampilkan secara manual.', 'error');
    }
  }

  return (
    <div className="space-y-4">
      <WorkspacePageHeader
        eyebrow={isAdmin ? 'Admin Penuh · More' : 'Member · More'}
        title="Time Queue"
        subtitle="Kelola antrean penampil dan timer panggung untuk tiap acara."
        action={<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15"><Clock3 className="h-5 w-5" /></span>}
      />

      {banner && !createModalOpen && <StatusBanner message={banner.message} variant={banner.variant} onDismiss={() => setBanner(null)} floating />}

      {createdDisplayLink && (
        <section className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          <div>
            <h2 className="text-sm font-extrabold text-emerald-950">Sesi dibuat · tautan display tersedia</h2>
            <p className="mt-1 text-xs leading-5 text-emerald-800">Simpan tautan ini sekarang. Token tidak disimpan dalam bentuk yang dapat ditampilkan kembali.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input aria-label="Tautan display Time Queue" readOnly value={createdDisplayLink} onFocus={(event) => event.currentTarget.select()} className="min-h-11 min-w-0 flex-1 rounded-xl border border-emerald-200 bg-white px-3 text-xs text-slate-700" />
            <button type="button" onClick={() => void copyDisplayLink()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800"><Copy className="h-4 w-4" /> Salin</button>
            <a href={createdDisplayLink} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 text-sm font-bold text-emerald-800 hover:bg-emerald-100"><ExternalLink className="h-4 w-4" /> Buka</a>
          </div>
        </section>
      )}

      {canCreateSession && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Buat Sesi Baru</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">Atur nama, acara, dan perilaku antrean di form sesi.</p>
          </div>
          <button type="button" onClick={() => setCreateModalOpen(true)} aria-label="Buat sesi baru" title="Buat sesi baru" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-blue-700 shadow-sm transition hover:border-blue-200 hover:bg-blue-50"><Plus className="h-5 w-5" /></button>
        </div>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black tracking-tight text-slate-900">Sesi Aktif &amp; Draf</h2>
            <p className="mt-0.5 text-xs text-slate-500">Sesi selesai dapat diarsipkan dari halaman operator.</p>
          </div>
          <button type="button" onClick={() => void loadSessions()} disabled={loading} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-blue-200 hover:text-blue-700 disabled:cursor-wait disabled:opacity-60" aria-label="Muat ulang daftar sesi" title="Muat ulang daftar sesi"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
        </div>
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">Memuat sesi...</div>
        ) : sessions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
            <Radio className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-bold text-slate-700">Belum ada sesi Time Queue</p>
            <p className="mt-1 text-xs text-slate-500">{isAdmin ? 'Buat sesi pertama untuk mulai menyusun antrean.' : 'Akun ini belum diberi akses operator ke sesi mana pun.'}</p>
          </div>
        ) : (
          <div className="grid gap-3 xl:grid-cols-2">
            {sessions.map((session) => (
              <button key={session.id} type="button" onClick={() => router.navigate(`${router.path.startsWith('/member/') ? '/member' : '/admin'}/time-queue/${session.id}`)} className="flex min-h-24 w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-300 hover:shadow-md">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><CalendarDays className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-extrabold text-slate-900">{session.name}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${getStatusClass(session)}`}>{getStatusLabel(session)}</span>
                    <span className="text-[11px] text-slate-500">Diperbarui {new Date(session.updated_at).toLocaleString('id-ID')}</span>
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        )}
      </section>
      <p className="flex items-start gap-2 rounded-xl bg-blue-50 px-3 py-2.5 text-xs leading-5 text-blue-900"><Users className="mt-0.5 h-4 w-4 shrink-0" />{isAdmin ? 'Operator yang ditugaskan membuka sesi menggunakan akunnya sendiri dan tautan operator yang dibagikan Admin Penuh.' : 'Operator yang sudah ditugaskan dapat membuat sesi sendiri. Pembuat sesi otomatis mendapat akses sebagai operator.'}</p>

      <AdminModal open={createModalOpen} onClose={() => { if (!saving) setCreateModalOpen(false); }} title="Buat Sesi Time Queue" titleEyebrow="Operasional Panggung" size="lg">
        <form onSubmit={(event) => void createSession(event)} className="space-y-4">
          {banner && <StatusBanner message={banner.message} variant={banner.variant} onDismiss={() => setBanner(null)} />}
          <div className="rounded-2xl bg-blue-50 p-4 text-sm leading-6 text-blue-900 ring-1 ring-blue-100">
            {isAdmin
              ? 'Buat sesi khusus untuk acara ini. Antrean, operator, timer, dan tautan display akan dikelola terpisah.'
              : 'Sesi ini akan dibuat atas nama akun Anda dan Anda otomatis mendapat akses operator. Antrean, timer, dan tautan display akan dikelola terpisah.'}
          </div>
          <label className="block">
            <span className="label-field">Nama sesi</span>
            <input autoFocus required maxLength={160} value={name} onChange={(event) => setName(event.target.value)} className="input-field" placeholder="Contoh: Open Mic Jumat" />
          </label>
          {isAdmin && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label-field">Hubungkan ke Event <span className="font-normal text-slate-400">(Opsional)</span></span>
                <SearchableEventSelect
                  id="time-queue-event"
                  options={events}
                  value={eventId}
                  onChange={(value) => { setEventId(value); if (value) setOpenMicId(''); }}
                  allLabel="Pilih Event"
                  emptyLabel="Tidak dihubungkan"
                  ariaLabel="Hubungkan ke Event"
                  includeAllOption={false}
                  searchPlaceholder="Cari nama Event..."
                  noResultsLabel={events.length ? 'Event tidak ditemukan.' : 'Belum ada Event untuk dipilih.'}
                />
              </label>
              <label className="block">
                <span className="label-field">Hubungkan ke Open Mic <span className="font-normal text-slate-400">(Opsional)</span></span>
                <SearchableEventSelect
                  id="time-queue-open-mic"
                  options={openMics}
                  value={openMicId}
                  onChange={(value) => { setOpenMicId(value); if (value) setEventId(''); }}
                  allLabel="Pilih Open Mic"
                  emptyLabel="Tidak dihubungkan"
                  ariaLabel="Hubungkan ke Open Mic"
                  includeAllOption={false}
                  searchPlaceholder="Cari nama Open Mic..."
                  noResultsLabel={openMics.length ? 'Open Mic tidak ditemukan.' : 'Belum ada Open Mic untuk dipilih.'}
                />
              </label>
            </div>
          )}
          <label className="block">
            <span className="label-field">Aksi setelah pindah</span>
            <AdminFormSelect
              id="time-queue-next-behavior"
              ariaLabel="Aksi setelah pindah"
              value={nextBehavior}
              onChange={(value) => setNextBehavior(value as TimeQueueNextBehavior)}
              options={TIME_QUEUE_NEXT_BEHAVIOR_OPTIONS}
            />
            <span className="mt-1 block text-xs leading-5 text-slate-500">{TIME_QUEUE_NEXT_BEHAVIOR_DESCRIPTIONS[nextBehavior]}</span>
          </label>
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setCreateModalOpen(false)} disabled={saving} className="btn-secondary min-h-11 sm:min-w-28">Batal</button>
            <button type="submit" disabled={saving} className="btn-primary min-h-11 sm:min-w-48"><Plus className="mr-2 inline h-4 w-4" />{saving ? 'Membuat sesi...' : 'Buat sesi'}</button>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
