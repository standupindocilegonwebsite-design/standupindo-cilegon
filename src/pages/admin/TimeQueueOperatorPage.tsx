import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, Check, ChevronDown, Copy, Eye, ExternalLink, Link2, LoaderCircle, Maximize, Minimize, Pause, Pencil, Play, Plus, Radio, RefreshCw, RotateCcw, Save, Search, SkipBack, SkipForward, Square, Trash2, Users, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import { AdminModal } from '@/components/admin/AdminModal';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { AdminFormSelect } from '@/components/ui/AdminFormSelect';
import { Modal } from '@/components/ui/Modal';
import { StatusBanner, type StatusBannerVariant } from '@/components/ui/StatusBanner';
import { acquireBodyScrollLock } from '@/lib/body-scroll-lock';
import {
  createServerClockAnchor,
  estimateServerNow,
  formatTimeQueueClock,
  formatTimeQueueDate,
  formatTimeQueueDuration,
  formatTimeQueueMinutes,
  generateDisplayToken,
  getTimeQueueErrorMessage,
  getTimeQueueRemainingMs,
  parseWarningIntervals,
  TIME_QUEUE_NEXT_BEHAVIOR_DESCRIPTIONS,
  TIME_QUEUE_NEXT_BEHAVIOR_OPTIONS,
  type TimeQueueNextBehavior,
  type TimeQueueOperatorAccount,
  type TimeQueuePerformer,
  type TimeQueueSession,
} from '@/lib/time-queue';

type OperatorSnapshot = {
  server_now: string;
  session: TimeQueueSession;
  performers: TimeQueuePerformer[];
};
type KomikaOption = { id: string; stage_name: string };
type AdminListResponse = { admins?: TimeQueueOperatorAccount[]; error?: string };
type MemberListResponse = {
  members?: Array<{
    id: string;
    email?: string;
    active: boolean;
    role: 'member' | 'evaluator';
    profile?: { full_name?: string; stage_name?: string } | null;
  }>;
  error?: string;
};
type PendingConfirmation =
  | { kind: 'control'; action: 'reset' | 'complete' }
  | { kind: 'delete-performer'; performer: TimeQueuePerformer }
  | { kind: 'reopen-session' }
  | { kind: 'archive-session' };
type TimeQueuePerformanceResult = {
  performer_id: string;
  display_name: string;
  actual_duration_seconds: number;
  planned_duration_seconds: number;
  difference_seconds: number;
};

function getStatusLabel(session: TimeQueueSession, remainingMs: number | null) {
  if (session.status === 'completed') return 'Selesai';
  if (session.status === 'paused') return remainingMs !== null && remainingMs < 0 ? 'Dijeda · overtime' : 'Dijeda';
  if (session.status === 'running') return remainingMs !== null && remainingMs < 0 ? 'Overtime' : 'Berjalan';
  return session.pending_start_confirmation ? 'Menunggu konfirmasi' : 'Siap';
}

function makeError(error: unknown) {
  const message = getTimeQueueErrorMessage(error);
  return message.length > 240 ? `${message.slice(0, 237)}...` : message;
}

function getPerformanceSummary(performer: TimeQueuePerformer) {
  const actualDurationSeconds = performer.actual_duration_seconds;
  if (typeof actualDurationSeconds !== 'number') return null;
  const differenceSeconds = actualDurationSeconds - performer.duration_seconds;
  return {
    actual: formatTimeQueueDuration(actualDurationSeconds * 1000),
    planned: formatTimeQueueDuration(performer.duration_seconds * 1000),
    difference: differenceSeconds === 0 ? 'Tepat waktu' : `${differenceSeconds < 0 ? 'Under' : 'Over'} ${formatTimeQueueDuration(Math.abs(differenceSeconds) * 1000)}`,
    tone: differenceSeconds < 0
      ? 'bg-blue-700 text-white'
      : differenceSeconds > 0
        ? 'bg-amber-600 text-white'
        : 'bg-emerald-600 text-white',
    displayTone: differenceSeconds < 0
      ? 'border-sky-300 bg-sky-400/15 text-sky-100'
      : differenceSeconds > 0
        ? 'border-amber-300 bg-amber-400/15 text-amber-100'
        : 'border-emerald-300 bg-emerald-400/15 text-emerald-100',
  };
}

function getPerformerQueueStatus(
  performer: TimeQueuePerformer,
  index: number,
  currentIndex: number,
  active: boolean,
) {
  if (typeof performer.actual_duration_seconds === 'number' || (currentIndex >= 0 && index < currentIndex)) {
    return { label: 'Sudah Tampil', className: 'bg-emerald-600 text-white' };
  }
  if (active) return { label: 'Sedang Tampil', className: 'bg-blue-700 text-white' };
  return { label: 'Belum Tampil', className: 'bg-slate-600 text-white' };
}

function FullscreenPortal({ active, children }: { active: boolean; children: React.ReactNode }) {
  return active ? createPortal(children, document.body) : children;
}

export function TimeQueueOperatorPage({ sessionId }: { sessionId: string }) {
  const { isAdmin } = useAuth();
  const [session, setSession] = useState<TimeQueueSession | null>(null);
  const [performers, setPerformers] = useState<TimeQueuePerformer[]>([]);
  const [komika, setKomika] = useState<KomikaOption[]>([]);
  const [operatorAccounts, setOperatorAccounts] = useState<TimeQueueOperatorAccount[]>([]);
  const [operatorIds, setOperatorIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ message: string; variant: StatusBannerVariant } | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [nowTick, setNowTick] = useState(0);
  const [displayLink, setDisplayLink] = useState('');
  const [timerFullscreen, setTimerFullscreen] = useState(false);
  const [fallbackTimerFullscreen, setFallbackTimerFullscreen] = useState(false);
  const [fullscreenExiting, setFullscreenExiting] = useState(false);
  const [queueListExpanded, setQueueListExpanded] = useState(false);
  const [performanceDetail, setPerformanceDetail] = useState<TimeQueuePerformer | null>(null);
  const [performanceDetailOpen, setPerformanceDetailOpen] = useState(false);
  const [queueManagerOpen, setQueueManagerOpen] = useState(false);
  const [queueManagerClosing, setQueueManagerClosing] = useState(false);
  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [operatorModalOpen, setOperatorModalOpen] = useState(false);
  const [operatorSearch, setOperatorSearch] = useState('');
  const [operatorDraftIds, setOperatorDraftIds] = useState<string[]>([]);
  const [nameDraft, setNameDraft] = useState('');
  const [nextBehavior, setNextBehavior] = useState<TimeQueueNextBehavior>('stop');
  const [warningDraft, setWarningDraft] = useState('60, 30, 10');
  const [criticalDraft, setCriticalDraft] = useState('10');
  const [performerIdDraft, setPerformerIdDraft] = useState('');
  const [komikaIdDraft, setKomikaIdDraft] = useState('');
  const [komikaDropdownOpen, setKomikaDropdownOpen] = useState(false);
  const [komikaSearch, setKomikaSearch] = useState('');
  const [manualNameDraft, setManualNameDraft] = useState('');
  const [durationDraft, setDurationDraft] = useState('5');
  const [performerFormOpen, setPerformerFormOpen] = useState(false);
  const [savingOperators, setSavingOperators] = useState(false);
  const clockAnchor = useRef<ReturnType<typeof createServerClockAnchor>>(null);
  const mounted = useRef(true);
  const komikaDropdownRef = useRef<HTMLDivElement>(null);
  const komikaSearchRef = useRef<HTMLInputElement>(null);
  const timerPanelRef = useRef<HTMLElement>(null);
  const fullscreenExitTimer = useRef<number | null>(null);
  const queueManagerCloseTimer = useRef<number | null>(null);

  useEffect(() => {
    const syncFullscreenState = () => {
      const nativeFullscreen = document.fullscreenElement === timerPanelRef.current;
      setTimerFullscreen(nativeFullscreen || fallbackTimerFullscreen);
      if (!nativeFullscreen && !fallbackTimerFullscreen) {
        setFullscreenExiting(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && fallbackTimerFullscreen) {
        event.preventDefault();
        void exitTimerFullscreen();
      }
    };
    document.addEventListener('fullscreenchange', syncFullscreenState);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreenState);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [fallbackTimerFullscreen]);

  useEffect(() => () => {
    if (fullscreenExitTimer.current !== null) window.clearTimeout(fullscreenExitTimer.current);
    if (queueManagerCloseTimer.current !== null) window.clearTimeout(queueManagerCloseTimer.current);
  }, []);

  useEffect(() => {
    if (!fallbackTimerFullscreen) return undefined;
    return acquireBodyScrollLock();
  }, [fallbackTimerFullscreen]);

  const loadSnapshot = useCallback(async () => {
    const requestStart = performance.now();
    const { data, error } = await supabase.rpc('time_queue_operator_snapshot', { p_session_id: sessionId });
    const requestEnd = performance.now();
    if (!mounted.current) return;
    if (error || !data || typeof data !== 'object') {
      const message = error ? makeError(error) : 'Sesi tidak ditemukan atau akun ini belum ditugaskan sebagai operator.';
      setBanner({ message, variant: 'error' });
      setSession(null);
      setLoading(false);
      if (error) console.error('Gagal memuat snapshot operator Time Queue.', error);
      return;
    }

    const snapshot = data as OperatorSnapshot;
    if (!snapshot.session || !Array.isArray(snapshot.performers)) {
      setBanner({ message: 'Format snapshot Time Queue tidak valid.', variant: 'error' });
      setLoading(false);
      return;
    }
    clockAnchor.current = createServerClockAnchor(snapshot.server_now, requestStart, requestEnd);
    setSession(snapshot.session);
    setPerformers(snapshot.performers);
    setNameDraft(snapshot.session.name);
    setNextBehavior(snapshot.session.next_behavior);
    setWarningDraft(snapshot.session.warning_intervals_seconds.join(', '));
    setCriticalDraft(String(snapshot.session.critical_threshold_seconds));
    setBanner((current) => current?.variant === 'error' ? null : current);
    setLoading(false);
  }, [sessionId]);

  const loadKomika = useCallback(async () => {
    const { data, error } = await supabase.from('komika')
      .select('id, stage_name')
      .eq('status', 'active')
      .eq('published', true)
      .order('stage_name', { ascending: true });
    if (error) {
      setBanner({ message: 'Daftar Komika gagal dimuat; penampil manual tetap dapat ditambahkan.', variant: 'error' });
      console.error('Gagal memuat Komika untuk Time Queue.', error);
      return;
    }
    setKomika((data as KomikaOption[]) ?? []);
  }, []);

  const loadOperatorAccess = useCallback(async () => {
    if (!isAdmin) return;
    const [operatorResult, adminResult, memberResult] = await Promise.all([
      supabase.from('time_queue_session_operators').select('user_id').eq('session_id', sessionId),
      supabase.functions.invoke('admin-manage-admins', { body: { action: 'list' } }),
      supabase.functions.invoke('admin-manage-members', { body: { action: 'list' } }),
    ]);
    if (operatorResult.error || adminResult.error || memberResult.error || adminResult.data?.error || memberResult.data?.error) {
      const error = operatorResult.error ?? adminResult.error ?? memberResult.error;
      const responseError = adminResult.data?.error ?? memberResult.data?.error;
      setBanner({ message: error ? makeError(error) : String(responseError), variant: 'error' });
      if (error) console.error('Gagal memuat daftar operator Time Queue.', error);
      return;
    }
    const adminResponse = adminResult.data as AdminListResponse;
    const memberResponse = memberResult.data as MemberListResponse;
    setOperatorIds((operatorResult.data ?? []).map((row) => row.user_id));
    const adminAccounts = (adminResponse.admins ?? [])
      .filter((account) => account.active)
      .map((account) => ({ ...account, full_name: account.full_name.trim() || 'Nama belum diatur' }));
    const memberAccounts = (memberResponse.members ?? [])
      .filter((account) => account.active)
      .map((account) => ({
        id: account.id,
        email: account.email,
        full_name: account.profile?.stage_name || account.profile?.full_name || 'Nama belum diatur',
        role: account.role,
        active: account.active,
      }));
    setOperatorAccounts([...adminAccounts, ...memberAccounts]);
  }, [isAdmin, sessionId]);

  useEffect(() => {
    mounted.current = true;
    setLoading(true);
    void Promise.all([loadSnapshot(), loadKomika(), loadOperatorAccess()]);
    const channel = supabase.channel(`time-queue-operator-${sessionId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'time_queue_sessions', filter: `id=eq.${sessionId}` }, () => void loadSnapshot())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'time_queue_performers', filter: `session_id=eq.${sessionId}` }, () => void loadSnapshot())
      .subscribe((status) => setIsConnected(status === 'SUBSCRIBED'));
    const syncWhenVisible = () => {
      if (document.visibilityState === 'visible') void loadSnapshot();
    };
    window.addEventListener('online', syncWhenVisible);
    window.addEventListener('focus', syncWhenVisible);
    document.addEventListener('visibilitychange', syncWhenVisible);
    const tick = window.setInterval(() => setNowTick((value) => value + 1), 250);
    return () => {
      mounted.current = false;
      window.clearInterval(tick);
      window.removeEventListener('online', syncWhenVisible);
      window.removeEventListener('focus', syncWhenVisible);
      document.removeEventListener('visibilitychange', syncWhenVisible);
      void supabase.removeChannel(channel);
    };
  }, [loadKomika, loadOperatorAccess, loadSnapshot, sessionId]);

  useEffect(() => {
    if (!komikaDropdownOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !komikaDropdownRef.current?.contains(event.target)) {
        setKomikaDropdownOpen(false);
        setKomikaSearch('');
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setKomikaDropdownOpen(false);
        setKomikaSearch('');
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    komikaSearchRef.current?.focus();
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [komikaDropdownOpen]);

  const currentPerformer = useMemo(
    () => performers.find((performer) => performer.id === session?.current_performer_id) ?? null,
    [performers, session?.current_performer_id],
  );
  const wallClockNow = new Date();
  const serverNow = estimateServerNow(clockAnchor.current);
  const remainingMs = session ? getTimeQueueRemainingMs(session, serverNow) : null;
  const timerMs = session?.status === 'idle'
    ? (currentPerformer?.duration_seconds ?? 0) * 1000
    : session?.status === 'completed' ? 0 : remainingMs ?? 0;
  const isOvertime = Boolean(remainingMs !== null && remainingMs < 0 && session?.status !== 'completed');
  const orderedPerformers = useMemo(() => [...performers].sort((first, second) => first.sort_order - second.sort_order), [performers]);
  const latestPerformance = useMemo(
    () => performers
      .filter((performer): performer is TimeQueuePerformer & { actual_duration_seconds: number; completed_at: string } => (
        typeof performer.actual_duration_seconds === 'number' && typeof performer.completed_at === 'string'
      ))
      .sort((first, second) => Date.parse(second.completed_at) - Date.parse(first.completed_at))[0] ?? null,
    [performers],
  );
  const latestPerformanceSummary = latestPerformance ? getPerformanceSummary(latestPerformance) : null;
  const performanceDetailSummary = performanceDetail ? getPerformanceSummary(performanceDetail) : null;
  const adminOperatorAccounts = useMemo(
    () => operatorAccounts.filter((account) => account.role !== 'member' && account.role !== 'evaluator'),
    [operatorAccounts],
  );
  const memberOperatorAccounts = useMemo(
    () => operatorAccounts.filter((account) => account.role === 'member' || account.role === 'evaluator'),
    [operatorAccounts],
  );
  const selectedAdminOperators = adminOperatorAccounts.filter((account) => operatorIds.includes(account.id));
  const selectedMemberOperators = memberOperatorAccounts.filter((account) => operatorIds.includes(account.id));
  const selectedOperatorSummary = [
    selectedAdminOperators.length ? `${selectedAdminOperators.length} Admin` : '',
    selectedMemberOperators.length ? `${selectedMemberOperators.length} Member` : '',
  ].filter(Boolean).join(' · ');
  const query = operatorSearch.trim().toLocaleLowerCase('id-ID');
  const filteredAdminOperatorAccounts = useMemo(
    () => adminOperatorAccounts.filter((account) => !query || account.full_name.toLocaleLowerCase('id-ID').includes(query)),
    [adminOperatorAccounts, query],
  );
  const filteredMemberOperatorAccounts = useMemo(
    () => memberOperatorAccounts.filter((account) => !query || account.full_name.toLocaleLowerCase('id-ID').includes(query)),
    [memberOperatorAccounts, query],
  );
  const operatorGroups = [
    {
      label: 'Admin',
      accounts: adminOperatorAccounts,
      filteredAccounts: filteredAdminOperatorAccounts,
      selectedAccounts: selectedAdminOperators,
    },
    {
      label: 'Member',
      accounts: memberOperatorAccounts,
      filteredAccounts: filteredMemberOperatorAccounts,
      selectedAccounts: selectedMemberOperators,
    },
  ];
  const filteredKomika = useMemo(() => {
    const query = komikaSearch.trim().toLocaleLowerCase('id-ID');
    return komika.filter((person) => person.stage_name.toLocaleLowerCase('id-ID').includes(query));
  }, [komika, komikaSearch]);
  const selectedKomika = komika.find((person) => person.id === komikaIdDraft);
  const currentIndex = orderedPerformers.findIndex((performer) => performer.id === session?.current_performer_id);
  const nextPerformer = currentIndex >= 0 ? orderedPerformers[currentIndex + 1] ?? null : orderedPerformers[0] ?? null;
  const previousPerformer = currentIndex > 0 ? orderedPerformers[currentIndex - 1] : null;
  const performanceDetailIndex = performanceDetail
    ? orderedPerformers.findIndex((performer) => performer.id === performanceDetail.id)
    : -1;
  const performanceDetailActive = performanceDetail?.id === session?.current_performer_id;
  const performanceDetailLocked = session?.status === 'running'
    && (currentIndex < 0 || performanceDetailIndex <= currentIndex);
  const performanceDetailStatus = performanceDetail && performanceDetailIndex >= 0
    ? getPerformerQueueStatus(performanceDetail, performanceDetailIndex, currentIndex, Boolean(performanceDetailActive))
    : null;
  const canEditQueue = Boolean(session && session.status !== 'completed' && !session.archived_at);
  const canEditSettings = Boolean(session && session.status !== 'running' && session.status !== 'completed' && !session.archived_at);
  const canControl = Boolean(session && session.status !== 'completed' && !session.archived_at);
  const warningSeconds = session?.warning_intervals_seconds ?? [];
  const isCritical = Boolean(timerMs <= (session?.critical_threshold_seconds ?? 10) * 1000 && timerMs >= 0);
  const isWarning = Boolean(!isCritical && timerMs <= Math.max(0, ...warningSeconds) * 1000 && timerMs >= 0);
  void nowTick;

  async function refresh() {
    setLoading(true);
    await loadSnapshot();
  }

  async function runControl(action: 'start' | 'pause' | 'reset' | 'stop' | 'next' | 'previous' | 'complete') {
    if (!session || busy) return;
    setBusy(true);
    setBanner(null);
    const requestStart = performance.now();
    const { data, error } = await supabase.rpc('time_queue_control', {
      p_session_id: session.id,
      p_expected_version: session.version,
      p_action: action,
    });
    const requestEnd = performance.now();
    setBusy(false);
    if (error) {
      setBanner({ message: makeError(error), variant: 'error' });
      console.error(`Perintah ${action} Time Queue gagal.`, error);
      if (error.code === '40001') await loadSnapshot();
      return;
    }
    const result = data as { server_now?: string; performance_result?: TimeQueuePerformanceResult | null } | null;
    if (result?.server_now) clockAnchor.current = createServerClockAnchor(result.server_now, requestStart, requestEnd);
    if (result?.performance_result) {
      const performanceResult = result.performance_result;
      const difference = performanceResult.difference_seconds;
      const differenceLabel = difference < 0
        ? `under ${formatTimeQueueDuration(Math.abs(difference) * 1000)}`
        : difference > 0
          ? `over ${formatTimeQueueDuration(difference * 1000)}`
          : 'tepat waktu';
      setBanner({
        message: `${performanceResult.display_name}: terpakai ${formatTimeQueueDuration(performanceResult.actual_duration_seconds * 1000)} dari ${formatTimeQueueDuration(performanceResult.planned_duration_seconds * 1000)} (${differenceLabel}).`,
        variant: difference > 0 ? 'error' : 'success',
      });
    } else {
      setBanner({ message: action === 'complete' ? 'Sesi selesai.' : `Perintah ${action} berhasil.`, variant: 'success' });
    }
    await loadSnapshot();
  }

  async function reopenSession() {
    if (!session || busy) return;
    setBusy(true);
    setBanner(null);
    const { error } = await supabase.rpc('time_queue_reopen_session', {
      p_session_id: session.id,
      p_expected_version: session.version,
    });
    setBusy(false);
    if (error) {
      setBanner({ message: makeError(error), variant: 'error' });
      console.error('Gagal membuka kembali sesi Time Queue.', error);
      if (error.code === '40001') await loadSnapshot();
      return;
    }
    setBanner({ message: 'Sesi dibuka kembali. Timer tetap berhenti; antrean kini dapat dikelola.', variant: 'success' });
    await loadSnapshot();
  }

  function startEditingPerformer(performer?: TimeQueuePerformer) {
    setPerformerIdDraft(performer?.id ?? '');
    setKomikaIdDraft(performer?.komika_id ?? '');
    setKomikaDropdownOpen(false);
    setKomikaSearch('');
    setManualNameDraft(performer?.komika_id ? '' : performer?.display_name ?? '');
    setDurationDraft(String(Number(((performer?.duration_seconds ?? 300) / 60).toFixed(4))));
    setPerformerFormOpen(true);
    setBanner(null);
  }

  function closePerformerForm() {
    if (busy) return;
    setPerformerFormOpen(false);
    setKomikaDropdownOpen(false);
    setKomikaSearch('');
  }

  async function savePerformer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !canEditQueue || busy) return;
    const durationMinutes = Number(durationDraft);
    const durationSeconds = Math.round(durationMinutes * 60);
    const selectedKomika = komika.find((record) => record.id === komikaIdDraft);
    const displayName = selectedKomika?.stage_name ?? manualNameDraft.trim();
    if (!displayName || !Number.isFinite(durationMinutes) || durationMinutes <= 0 || durationMinutes > 1000 || durationSeconds < 1 || durationSeconds > 60000) {
      setBanner({ message: 'Pilih Komika atau isi nama penampil, lalu atur durasi lebih dari 0 dan maksimal 1000 menit.', variant: 'error' });
      return;
    }
    setBusy(true);
    const { error } = await supabase.rpc('time_queue_save_performer', {
      p_session_id: session.id,
      p_expected_version: session.version,
      p_performer_id: performerIdDraft || null,
      p_display_name: displayName,
      p_duration_seconds: durationSeconds,
      p_komika_id: komikaIdDraft || null,
    });
    setBusy(false);
    if (error) {
      setBanner({ message: makeError(error), variant: 'error' });
      console.error('Gagal menyimpan penampil Time Queue.', error);
      if (error.code === '40001') await loadSnapshot();
      return;
    }
    setPerformerFormOpen(false);
    setBanner({ message: 'Penampil berhasil disimpan.', variant: 'success' });
    await loadSnapshot();
  }

  async function deletePerformer(performer: TimeQueuePerformer) {
    if (!session) return;
    setBusy(true);
    const { error } = await supabase.rpc('time_queue_delete_performer', {
      p_session_id: session.id,
      p_expected_version: session.version,
      p_performer_id: performer.id,
    });
    setBusy(false);
    if (error) {
      setBanner({ message: makeError(error), variant: 'error' });
      console.error('Gagal menghapus penampil Time Queue.', error);
      if (error.code === '40001') await loadSnapshot();
      return;
    }
    setBanner({ message: 'Penampil dihapus dari antrean.', variant: 'success' });
    await loadSnapshot();
  }

  async function movePerformer(index: number, direction: -1 | 1) {
    if (!session || !canEditQueue) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= orderedPerformers.length) return;
    if (session.status === 'running' && (currentIndex < 0 || index <= currentIndex || targetIndex <= currentIndex)) return;
    const reordered = [...orderedPerformers];
    [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
    setBusy(true);
    const { error } = await supabase.rpc('time_queue_reorder_performers', {
      p_session_id: session.id,
      p_expected_version: session.version,
      p_performer_ids: reordered.map((performer) => performer.id),
    });
    setBusy(false);
    if (error) {
      setBanner({ message: makeError(error), variant: 'error' });
      console.error('Gagal mengubah urutan antrean Time Queue.', error);
      if (error.code === '40001') await loadSnapshot();
      return;
    }
    await loadSnapshot();
  }

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !canEditSettings || busy) return;
    setBanner(null);
    const warnings = parseWarningIntervals(warningDraft);
    const critical = Number(criticalDraft);
    if (!warnings || !Number.isInteger(critical) || critical < 1 || critical > 3600) {
      setBanner({ message: 'Isi ambang peringatan sebagai detik yang dipisahkan koma. Setiap nilai harus antara 1 dan 3600.', variant: 'error' });
      return;
    }
    setBusy(true);
    const { error } = await supabase.rpc('time_queue_update_settings', {
      p_session_id: session.id,
      p_expected_version: session.version,
      p_name: nameDraft.trim(),
      p_next_behavior: nextBehavior,
      p_warning_intervals_seconds: warnings,
      p_critical_threshold_seconds: critical,
      p_event_id: session.event_id,
      p_open_mic_id: session.open_mic_id,
    });
    setBusy(false);
    if (error) {
      setBanner({ message: makeError(error), variant: 'error' });
      console.error('Gagal menyimpan pengaturan Time Queue.', error);
      if (error.code === '40001') await loadSnapshot();
      return;
    }
    setBanner({ message: 'Pengaturan sesi berhasil disimpan.', variant: 'success' });
    setSettingsModalOpen(false);
    await loadSnapshot();
  }

  function openSettingsModal() {
    if (!session) return;
    setNameDraft(session.name);
    setNextBehavior(session.next_behavior);
    setWarningDraft(session.warning_intervals_seconds.join(', '));
    setCriticalDraft(String(session.critical_threshold_seconds));
    setBanner(null);
    setSettingsModalOpen(true);
  }

  async function saveOperators(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !isAdmin || savingOperators) return;
    setSavingOperators(true);
    setBanner(null);
    const { error } = await supabase.rpc('time_queue_set_operators', {
      p_session_id: session.id,
      p_user_ids: operatorDraftIds,
    });
    setSavingOperators(false);
    if (error) {
      setBanner({ message: makeError(error), variant: 'error' });
      console.error('Gagal menyimpan operator Time Queue.', error);
      return;
    }
    setOperatorIds(operatorDraftIds);
    setOperatorModalOpen(false);
    setOperatorSearch('');
    setBanner({ message: 'Daftar operator sesi berhasil diperbarui.', variant: 'success' });
  }

  function openOperatorModal() {
    setOperatorDraftIds(operatorIds);
    setOperatorSearch('');
    setOperatorModalOpen(true);
  }

  async function changeDisplayToken(revoke = false) {
    if (!session || busy) return;
    setBusy(true);
    setBanner(null);
    if (revoke) {
      const { error } = await supabase.rpc('time_queue_revoke_display_token', { p_session_id: session.id });
      setBusy(false);
      if (error) {
        setBanner({ message: makeError(error), variant: 'error' });
        console.error('Gagal mencabut tautan display Time Queue.', error);
        return;
      }
      setDisplayLink('');
      setBanner({ message: 'Tautan display lama sudah dicabut.', variant: 'success' });
      await loadSnapshot();
      return;
    }

    const token = generateDisplayToken();
    const { error } = await supabase.rpc('time_queue_rotate_display_token', {
      p_session_id: session.id,
      p_display_token: token,
    });
    setBusy(false);
    if (error) {
      setBanner({ message: makeError(error), variant: 'error' });
      console.error('Gagal membuat tautan display Time Queue.', error);
      return;
    }
    setDisplayLink(`${window.location.origin}/stage/${token}`);
    setBanner({ message: 'Tautan display baru dibuat. Tautan sebelumnya sudah tidak berlaku.', variant: 'success' });
    await loadSnapshot();
  }

  async function copyDisplayLink() {
    try {
      await navigator.clipboard.writeText(displayLink);
      setBanner({ message: 'Tautan display disalin.', variant: 'success' });
    } catch (error) {
      console.error('Gagal menyalin tautan display Time Queue.', error);
      setBanner({ message: 'Pilih dan salin tautan display yang tampil secara manual.', variant: 'error' });
    }
  }

  async function archiveSession() {
    if (!session) return;
    setBusy(true);
    const { error } = await supabase.rpc('time_queue_archive_session', {
      p_session_id: session.id,
      p_expected_version: session.version,
    });
    setBusy(false);
    if (error) {
      setBanner({ message: makeError(error), variant: 'error' });
      console.error('Gagal mengarsipkan sesi Time Queue.', error);
      if (error.code === '40001') await loadSnapshot();
      return;
    }
    setBanner({ message: 'Sesi berhasil diarsipkan.', variant: 'success' });
    await loadSnapshot();
  }

  async function confirmPendingAction() {
    const pending = pendingConfirmation;
    if (!pending || busy) return;
    setPendingConfirmation(null);
    if (pending.kind === 'control') {
      await runControl(pending.action);
    } else if (pending.kind === 'delete-performer') {
      await deletePerformer(pending.performer);
    } else if (pending.kind === 'archive-session') {
      await archiveSession();
    } else {
      await reopenSession();
    }
  }

  function toggleOperator(userId: string) {
    setOperatorDraftIds((current) => current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId]);
  }

  async function exitTimerFullscreen() {
    if (fullscreenExitTimer.current !== null) return;
    setFullscreenExiting(true);
    const animationDuration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300;
    await new Promise<void>((resolve) => {
      fullscreenExitTimer.current = window.setTimeout(() => {
        fullscreenExitTimer.current = null;
        resolve();
      }, animationDuration);
    });

    if (document.fullscreenElement === timerPanelRef.current) {
      try {
        await document.exitFullscreen();
      } catch (error) {
        console.error('Gagal keluar dari mode layar penuh Time Queue.', error);
        setFullscreenExiting(false);
        setBanner({ message: 'Mode layar penuh tidak dapat ditutup. Tekan Esc untuk mencoba keluar.', variant: 'error' });
        return;
      }
    }

    setFallbackTimerFullscreen(false);
    setTimerFullscreen(false);
  }

  async function toggleTimerFullscreen() {
    if (timerFullscreen) {
      await exitTimerFullscreen();
      return;
    }

    setFullscreenExiting(false);
    if (timerPanelRef.current?.requestFullscreen) {
      try {
        await timerPanelRef.current.requestFullscreen();
        const nativeFullscreen = document.fullscreenElement === timerPanelRef.current;
        setFallbackTimerFullscreen(!nativeFullscreen);
        setTimerFullscreen(true);
        return;
      } catch (error) {
        console.error('Fullscreen API gagal untuk panel operator Time Queue.', error);
      }
    }
    setFallbackTimerFullscreen(true);
    setTimerFullscreen(true);
  }

  function addPerformerFromPreview() {
    if (!canEditQueue || busy) return;
    startEditingPerformer();
  }

  function openConfirmationFromPreview(confirmation: PendingConfirmation) {
    setPendingConfirmation(confirmation);
  }

  function openQueueFromPreview() {
    if (queueManagerCloseTimer.current !== null) {
      window.clearTimeout(queueManagerCloseTimer.current);
      queueManagerCloseTimer.current = null;
    }
    setQueueManagerClosing(false);
    setQueueManagerOpen(true);
  }

  function closeQueueManager() {
    if (!queueManagerOpen || queueManagerCloseTimer.current !== null) return;
    setQueueManagerClosing(true);
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240;
    queueManagerCloseTimer.current = window.setTimeout(() => {
      queueManagerCloseTimer.current = null;
      setQueueManagerOpen(false);
      setQueueManagerClosing(false);
    }, duration);
  }

  if (loading && !session) {
    return <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />Memuat sesi Time Queue...</div>;
  }
  if (!session) {
    return (
      <div className="space-y-4">
        <WorkspacePageHeader eyebrow="Time Queue" title="Sesi tidak tersedia" subtitle="Sesi tidak ditemukan atau akun ini belum memiliki izin operator." />
        {banner && !operatorModalOpen && !settingsModalOpen && <StatusBanner message={banner.message} variant={banner.variant} onDismiss={() => setBanner(null)} floating />}
      </div>
    );
  }

  const statusLabel = getStatusLabel(session, remainingMs);
  const timerColor = isOvertime ? 'text-rose-300' : isCritical ? 'text-red-300' : isWarning ? 'text-amber-300' : 'text-white';
  const stageStatusLabel = session.status === 'completed'
    ? 'SELESAI'
    : isOvertime ? 'OVERTIME'
      : session.status === 'running' ? 'SEDANG TAMPIL'
        : session.status === 'paused' ? 'DIJEDA'
          : session.pending_start_confirmation ? 'MENUNGGU KONFIRMASI'
            : 'SIAP';
  const nextPerformerLabel = nextPerformer?.display_name
    ?? (session.status === 'completed' ? 'Semua penampil selesai' : 'Belum ada antrean berikutnya');
  const controlLabelClass = timerFullscreen ? 'hidden' : 'hidden sm:inline';
  const manualSourceMatches = !komikaSearch.trim()
    || 'input manual'.includes(komikaSearch.trim().toLocaleLowerCase('id-ID'));

  return (
    <div className={`mx-auto w-full max-w-5xl space-y-4 ${fallbackTimerFullscreen ? '' : 'overflow-hidden'}`}>
      <WorkspacePageHeader
        eyebrow={isAdmin ? 'Admin Penuh · Time Queue' : 'Member · Operator Sesi'}
        title={session.name}
        subtitle="Operator mengendalikan sesi ini; display mengikuti state yang sama."
        action={<span className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${session.status === 'running' ? 'bg-emerald-100 text-emerald-800' : 'bg-white/15 text-white'}`}><span className="inline-flex items-center gap-1.5"><Radio className="h-3.5 w-3.5" />{statusLabel}</span></span>}
      />

      {banner && <StatusBanner message={banner.message} variant={banner.variant} onDismiss={() => setBanner(null)} floating />}
      <div className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${isConnected ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>
        <span className={`h-2 w-2 shrink-0 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
        {isConnected ? 'Sinkronisasi real-time aktif' : 'Sinkronisasi terputus; timer tetap dihitung dari waktu server terakhir'}
        <button type="button" onClick={() => void refresh()} className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-lg px-2 hover:bg-black/5"><RefreshCw className="h-3.5 w-3.5" /> Sinkronkan</button>
      </div>

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-3 px-1">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">Pratinjau layar display</h2>
            <p className="text-xs text-slate-500">Tampilan panggung mengikuti antrean secara langsung.</p>
          </div>
        </div>
        <FullscreenPortal active={fallbackTimerFullscreen}>
          <section
            ref={timerPanelRef}
            className={`relative flex flex-col bg-[#080E1B] text-white shadow-lg ${timerFullscreen ? `${fullscreenExiting ? 'time-queue-fullscreen-exit' : 'time-queue-fullscreen-enter'} h-[100dvh] min-h-0 justify-center overflow-y-auto rounded-none p-3 sm:p-5 landscape:justify-start landscape:p-3` : 'min-h-[340px] overflow-hidden rounded-2xl p-4 sm:min-h-[420px] sm:rounded-3xl sm:p-6'} ${fallbackTimerFullscreen ? 'fixed inset-0 z-[9999] h-[100dvh] w-screen max-w-none' : ''}`}
          >
          <header className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-300 sm:text-xs">STANDUPINDO CILEGON · TIME QUEUE</p>
              <h3 className="mt-1 truncate text-base font-extrabold text-white sm:text-xl">{session.name}</h3>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <time dateTime={wallClockNow.toISOString()} className="font-mono text-xs font-extrabold tabular-nums text-white sm:text-sm">{formatTimeQueueClock(wallClockNow)}</time>
                <span className="text-[9px] font-semibold capitalize text-slate-400 sm:text-[10px]">{formatTimeQueueDate(wallClockNow)}</span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px] font-extrabold sm:text-xs ${isConnected ? 'bg-emerald-400/10 text-emerald-200' : 'bg-amber-300/10 text-amber-100'}`}>
                <Radio className="h-3.5 w-3.5" />{isConnected ? 'LIVE' : 'OFFLINE'}
              </span>
              <button type="button" onClick={() => void toggleTimerFullscreen()} disabled={fullscreenExiting} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 text-[11px] font-bold text-white transition hover:bg-white/10 disabled:cursor-wait disabled:opacity-70 sm:min-h-10 sm:px-3 sm:text-xs" aria-label={timerFullscreen ? 'Keluar dari pratinjau layar penuh' : 'Pratinjau layar penuh'} title={timerFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}>
                {timerFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                <span>{timerFullscreen ? 'Keluar' : 'Fullscreen'}</span>
              </button>
            </div>
          </header>
          <section className={`flex flex-1 items-center text-center ${timerFullscreen ? 'flex-col justify-center gap-2 sm:gap-3 landscape:grid landscape:min-h-0 landscape:grid-cols-[minmax(0,1.3fr)_minmax(14rem,0.7fr)] landscape:gap-3' : 'flex-col justify-center landscape:grid landscape:grid-cols-[minmax(0,1.3fr)_minmax(16rem,0.7fr)] landscape:gap-8'}`}>
            <div className="w-full min-w-0">
              <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-black tracking-[0.15em] sm:text-xs ${isOvertime ? 'border-rose-300/30 bg-rose-400/10 text-rose-200' : isCritical ? 'border-red-300/30 bg-red-400/10 text-red-200' : isWarning ? 'border-amber-200/30 bg-amber-300/10 text-amber-100' : 'border-blue-300/20 bg-blue-300/10 text-blue-100'}`}>
                <span className={`h-2 w-2 rounded-full ${isOvertime ? 'bg-rose-300' : isCritical ? 'bg-red-300' : isWarning ? 'bg-amber-200' : 'bg-blue-300'}`} />
                {stageStatusLabel}
              </span>
              <h4 className={`mt-3 break-words font-black leading-tight text-white ${timerFullscreen ? 'text-4xl sm:text-6xl' : 'text-3xl sm:text-5xl'}`}>{currentPerformer?.display_name ?? 'Penampil belum dipilih'}</h4>
              <p aria-live="polite" style={{ fontSize: timerFullscreen ? 'clamp(3rem, min(14vw, 22vh), 15rem)' : 'clamp(3rem, 16vw, 11rem)' }} className={`mt-2 font-mono font-black leading-[0.95] tracking-[-0.06em] tabular-nums ${timerColor}`}>
                {isOvertime ? '+' : ''}{formatTimeQueueDuration(timerMs)}
              </p>
              <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 sm:text-sm">{isOvertime ? 'Waktu lebih' : 'Sisa waktu tampil'}</p>
            </div>

            <aside className={`w-full rounded-2xl border border-white/10 bg-white/[0.04] text-center ${timerFullscreen ? 'mt-2 max-w-4xl p-4 sm:p-5 landscape:mt-0 landscape:max-w-none landscape:p-3' : 'mt-4 max-w-xl p-4 sm:p-5 landscape:mt-0'}`}>
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400 sm:text-xs">Berikutnya</p>
              <p className={`${timerFullscreen ? 'mt-2 text-3xl sm:text-4xl' : 'mt-2 text-2xl sm:text-3xl'} mx-auto break-words font-extrabold text-white`}>{nextPerformerLabel}</p>
              {nextPerformer && <p className="mt-2 text-xs font-semibold text-slate-400">{formatTimeQueueMinutes(nextPerformer.duration_seconds)} menit</p>}
              {session.status === 'paused' && <p className="mt-3 rounded-lg bg-white/5 px-3 py-2 text-xs font-bold text-slate-300">Timer dijeda oleh operator.</p>}
              {session.pending_start_confirmation && <p className="mt-3 rounded-lg bg-amber-300/10 px-3 py-2 text-xs font-bold text-amber-100">Menunggu konfirmasi operator untuk mulai.</p>}
            </aside>
          </section>

          <footer className={`mt-3 flex items-center justify-center gap-2 text-[10px] font-semibold text-slate-500 sm:text-xs ${timerFullscreen ? 'landscape:mt-1' : ''}`}>
            <Radio className="h-3.5 w-3.5" />Sinkronisasi real-time · {orderedPerformers.length} penampil dalam antrean
          </footer>

          {latestPerformance && latestPerformanceSummary && (
            <div role="status" className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${latestPerformanceSummary.displayTone} ${timerFullscreen ? 'landscape:mt-1 landscape:py-1' : ''}`}>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wide text-white">Hasil terakhir · {latestPerformance.display_name}</p>
                <p className="mt-0.5 text-xs font-medium text-white/90">Terpakai <span className="font-bold">{latestPerformanceSummary.actual}</span> dari <span className="font-bold">{latestPerformanceSummary.planned}</span></p>
              </div>
              <span className="shrink-0 rounded-lg bg-slate-950/40 px-2.5 py-1 text-xs font-black uppercase text-white">{latestPerformanceSummary.difference}</span>
            </div>
          )}

          <div className={`mt-4 border-t border-white/10 pt-4 ${timerFullscreen ? 'landscape:mt-2 landscape:pt-2' : ''}`}>
            <div className={`mb-3 flex flex-wrap items-center justify-between gap-2 ${timerFullscreen ? 'landscape:mb-2' : ''}`}>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.16em] text-blue-200">Kontrol Operator</p>
                {!timerFullscreen && <p className="mt-1 text-[11px] text-slate-400">Perubahan langsung tersinkron ke layar display.</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {canEditQueue && (
                  <button type="button" aria-label="Tambah penampil" title="Tambah penampil" disabled={busy} onClick={() => void addPerformerFromPreview()} className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition disabled:opacity-50 ${timerFullscreen ? 'h-10 w-10 border border-blue-400/30 bg-blue-600 p-0 text-white shadow-[0_6px_18px_rgba(37,99,235,0.2)] hover:bg-blue-500' : 'bg-blue-600 px-3 text-white hover:bg-blue-500'}`}>
                    <Plus className="h-4 w-4" /><span className={controlLabelClass}>Tambah</span>
                  </button>
                )}
                <button type="button" aria-label="Kelola antrean" title="Kelola antrean" onClick={openQueueFromPreview} className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${timerFullscreen ? 'h-10 w-10 border border-white/10 bg-white/[0.06] p-0 text-white hover:bg-white/10' : 'border border-white/15 bg-white/5 px-3 text-white hover:bg-white/10'}`}>
                  <Users className="h-4 w-4" /><span className={controlLabelClass}>Kelola antrean</span>
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 landscape:grid-cols-6 lg:grid-cols-6">
              {session.status === 'completed' ? (
                <button type="button" aria-label="Buka kembali sesi" title="Buka kembali sesi" disabled={busy || Boolean(session.archived_at)} onClick={() => void openConfirmationFromPreview({ kind: 'reopen-session' })} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-500 px-3 text-sm font-extrabold text-white transition hover:bg-blue-400 disabled:opacity-50"><Play className="h-4 w-4" /><span className={controlLabelClass}>Buka kembali</span></button>
              ) : session.status === 'running' ? (
                <button type="button" aria-label="Jeda timer" title="Jeda timer" disabled={busy || !canControl} onClick={() => void runControl('pause')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-amber-400 px-3 text-sm font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"><Pause className="h-4 w-4" /><span className={controlLabelClass}>Jeda</span></button>
              ) : (
                <button type="button" aria-label={session.pending_start_confirmation ? 'Konfirmasi mulai' : session.status === 'paused' ? 'Lanjutkan timer' : 'Mulai timer'} title={session.pending_start_confirmation ? 'Konfirmasi mulai' : session.status === 'paused' ? 'Lanjutkan timer' : 'Mulai timer'} disabled={busy || !canControl || performers.length === 0} onClick={() => void runControl('start')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 text-sm font-extrabold text-white transition hover:bg-emerald-400 disabled:opacity-50"><Play className="h-4 w-4" /><span className={controlLabelClass}>{session.pending_start_confirmation ? 'Konfirmasi' : session.status === 'paused' ? 'Lanjutkan' : 'Mulai'}</span></button>
              )}
              <button type="button" aria-label="Stop dan catat hasil" disabled={busy || !canControl || !currentPerformer || (session.status !== 'running' && session.status !== 'paused')} onClick={() => void runControl('stop')} title="Hentikan penampil dan catat hasil" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-500 px-3 text-sm font-extrabold text-white transition hover:bg-rose-400 disabled:opacity-40"><Square className="h-4 w-4" /><span className={controlLabelClass}>Stop</span></button>
              <button type="button" aria-label="Ulangi timer" title="Ulangi timer" disabled={busy || !canControl || !currentPerformer} onClick={() => void openConfirmationFromPreview({ kind: 'control', action: 'reset' })} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/10 px-3 text-sm font-bold text-white transition hover:bg-white/20 disabled:opacity-40"><RotateCcw className="h-4 w-4" /><span className={controlLabelClass}>Ulangi</span></button>
              <button type="button" aria-label="Penampil sebelumnya" title="Penampil sebelumnya" disabled={busy || !canControl || !previousPerformer} onClick={() => void runControl('previous')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 text-sm font-bold text-white transition hover:bg-white/15 disabled:opacity-40"><SkipBack className="h-4 w-4" /><span className={controlLabelClass}>Sebelumnya</span></button>
              <button type="button" aria-label="Penampil berikutnya" title="Penampil berikutnya" disabled={busy || !canControl || !nextPerformer} onClick={() => void runControl('next')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-500 px-3 text-sm font-extrabold text-white transition hover:bg-blue-400 disabled:opacity-40"><SkipForward className="h-4 w-4" /><span className={controlLabelClass}>Berikutnya</span></button>
              <button type="button" aria-label="Akhiri sesi" title="Akhiri sesi" disabled={busy || !canControl} onClick={() => void openConfirmationFromPreview({ kind: 'control', action: 'complete' })} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-300/30 bg-rose-500/10 px-3 text-sm font-bold text-rose-100 transition hover:bg-rose-500/20 disabled:opacity-40"><X className="h-4 w-4" /><span className={controlLabelClass}>Akhiri sesi</span></button>
            </div>
          </div>

          {queueManagerOpen && (
            <div className={`fixed inset-0 z-[70] flex justify-end bg-slate-950/65 backdrop-blur-sm ${queueManagerClosing ? 'time-queue-drawer-backdrop-exit pointer-events-none' : 'animate-fade-in'}`}>
              <button type="button" aria-label="Tutup kelola antrean" onClick={closeQueueManager} className="absolute inset-0 h-full w-full cursor-default" />
              <aside
                role="dialog"
                aria-modal="true"
                aria-labelledby="queue-manager-title"
                className={`relative z-10 flex h-full flex-col bg-white text-slate-900 shadow-2xl ${queueManagerClosing ? 'time-queue-drawer-exit' : 'animate-slide-in-right'} motion-reduce:animate-none ${timerFullscreen ? 'time-queue-fullscreen-drawer w-[min(88vw,28rem)] max-w-[28rem] landscape:w-[min(56vw,30rem)] landscape:max-w-[30rem]' : 'w-full max-w-xl'}`}
              >
                <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-6">
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-[0.16em] text-blue-700">Time Queue</p>
                    <h3 id="queue-manager-title" className="mt-1 text-lg font-extrabold">Kelola antrean</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{performers.length} penampil · perubahan langsung tersinkron</p>
                  </div>
                  <button type="button" aria-label="Tutup kelola antrean" onClick={closeQueueManager} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition hover:bg-slate-200"><X className="h-5 w-5" /></button>
                </header>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
                  {session.status === 'running' && <p className="mb-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-800">Sesi berlangsung: penampil baru masuk di akhir antrean. Penampil yang sudah tampil atau sedang aktif tidak dapat diubah.</p>}
                  {session.status === 'completed' && !session.archived_at && <p className="mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-600">Buka kembali sesi melalui kontrol operator sebelum mengubah antrean.</p>}
                  <button type="button" disabled={!canEditQueue || busy} onClick={addPerformerFromPreview} className="mb-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
                    <Plus className="h-4 w-4" />Tambah penampil
                  </button>
                  {orderedPerformers.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">Belum ada penampil. Tambahkan Komika atau isi nama secara manual.</div>
                  ) : (
                    <ol className="space-y-2">
                      {orderedPerformers.map((performer, index) => {
                        const active = performer.id === session.current_performer_id;
                        const lockedDuringRun = session.status === 'running' && (currentIndex < 0 || index <= currentIndex);
                        const displayStatus = getPerformerQueueStatus(performer, index, currentIndex, active);
                        return (
                          <li key={performer.id} className={`flex min-w-0 items-center gap-2 rounded-xl border p-2.5 sm:gap-3 sm:p-3 ${active ? 'border-blue-300 bg-blue-50' : 'border-slate-200 bg-white'}`}>
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${timerFullscreen ? 'time-queue-rank-number' : ''} ${active ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'}`}>{index + 1}</span>
                            <span className="min-w-0 flex-1">
                              <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                                <span className="break-words text-sm font-bold text-slate-900">{performer.display_name}</span>
                                <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${displayStatus.className}`}>{displayStatus.label}</span>
                              </span>
                              <span className="mt-0.5 block text-xs text-slate-500">{formatTimeQueueMinutes(performer.duration_seconds)} menit</span>
                            </span>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <button type="button" aria-label={`Detail ${performer.display_name}`} title="Detail penampil" onClick={() => { setPerformanceDetail(performer); setPerformanceDetailOpen(true); }} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-blue-700"><Eye className="h-4 w-4" /></button>
                              <button type="button" aria-label={`Naikkan ${performer.display_name}`} title="Naikkan" disabled={!canEditQueue || busy || lockedDuringRun || index === 0} onClick={() => void movePerformer(index, -1)} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                              <button type="button" aria-label={`Turunkan ${performer.display_name}`} title="Turunkan" disabled={!canEditQueue || busy || lockedDuringRun || index === orderedPerformers.length - 1} onClick={() => void movePerformer(index, 1)} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              </aside>
            </div>
          )}
        </section>
        </FullscreenPortal>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => setQueueListExpanded((expanded) => !expanded)} aria-expanded={queueListExpanded} className="flex min-h-10 min-w-0 flex-1 items-center justify-between gap-3 text-left">
            <span className="min-w-0">
              <span className="block text-base font-extrabold text-slate-900">Antrean Penampil</span>
              <span className="mt-0.5 block truncate text-xs text-slate-500">{performers.length} penampil · urutan dan durasi per orang</span>
            </span>
            <ChevronDown className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${queueListExpanded ? 'rotate-180' : ''}`} />
          </button>
          <button type="button" disabled={!canEditQueue || busy} onClick={() => startEditingPerformer()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50" aria-label="Tambah Penampil" title="Tambah Penampil"><Plus className="h-5 w-5" /></button>
        </div>
        {queueListExpanded && (
          <>
            {session.status === 'running' && <p className="mt-2 text-xs leading-5 text-blue-800">Sesi berlangsung: penampil baru masuk di akhir antrean. Timer aktif tetap berjalan; penampil yang sudah tampil atau sedang aktif tidak dapat diubah.</p>}
            {session.status === 'completed' && !session.archived_at && <p className="mt-2 text-xs leading-5 text-slate-500">Sesi selesai. Tekan “Buka kembali sesi” untuk mengubah antrean; timer tidak akan berjalan otomatis.</p>}
            {orderedPerformers.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">Belum ada penampil. Tambahkan Komika dari database atau isi manual.</div>
            ) : (
              <ol className="mt-3 space-y-2">
                {orderedPerformers.map((performer, index) => {
                  const active = performer.id === session.current_performer_id;
                  const lockedDuringRun = session.status === 'running' && (currentIndex < 0 || index <= currentIndex);
                  const displayStatus = getPerformerQueueStatus(performer, index, currentIndex, active);
                  return (
                    <li key={performer.id} className={`flex min-w-0 items-center gap-2 rounded-xl border p-2.5 sm:gap-3 sm:p-3 ${active ? 'border-blue-300 bg-blue-50' : 'border-slate-200 bg-white'}`}>
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${active ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'}`}>{index + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="break-words text-sm font-bold text-slate-900">{performer.display_name}</span>
                          <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${displayStatus.className}`}>{displayStatus.label}</span>
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500">{formatTimeQueueMinutes(performer.duration_seconds)} menit</span>
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button type="button" aria-label={`Detail ${performer.display_name}`} title="Detail penampil" onClick={() => { setPerformanceDetail(performer); setPerformanceDetailOpen(true); }} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-blue-700"><Eye className="h-4 w-4" /></button>
                        <button type="button" aria-label={`Naikkan ${performer.display_name}`} title={`Naikkan ${performer.display_name}`} disabled={!canEditQueue || busy || lockedDuringRun || index === 0} onClick={() => void movePerformer(index, -1)} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                        <button type="button" aria-label={`Turunkan ${performer.display_name}`} title={`Turunkan ${performer.display_name}`} disabled={!canEditQueue || busy || lockedDuringRun || index === orderedPerformers.length - 1} onClick={() => void movePerformer(index, 1)} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </>
        )}

      </section>

      <AdminModal
        open={performerFormOpen}
        onClose={closePerformerForm}
        closeAnimationMs={240}
        title={performerIdDraft ? 'Edit Penampil' : 'Tambah Penampil'}
        titleEyebrow="Antrean Penampil"
        portalContainer={timerFullscreen ? timerPanelRef.current : null}
        panelClassName={timerFullscreen ? 'time-queue-fullscreen-modal' : ''}
        size="md"
      >
          <form onSubmit={(event) => void savePerformer(event)} className="space-y-4">
            <div className="relative block" ref={komikaDropdownRef}>
              <span className="label-field">Sumber Penampil</span>
              <button
                type="button"
                onClick={() => setKomikaDropdownOpen((open) => !open)}
                className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border bg-white px-3.5 py-2.5 text-left shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/25 sm:px-4 ${komikaDropdownOpen ? 'border-blue-600 ring-2 ring-blue-500/20' : 'border-slate-300 hover:border-blue-400'}`}
                aria-haspopup="listbox"
                aria-expanded={komikaDropdownOpen}
                aria-controls="time-queue-performer-source-options"
                aria-label="Pilih Sumber Penampil"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{selectedKomika?.stage_name ?? 'Input Manual'}</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${komikaDropdownOpen ? 'rotate-180 text-blue-700' : ''}`} />
              </button>
              {komikaDropdownOpen && (
                <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-[0_16px_36px_rgba(15,23,42,0.2)]">
                  <div className="border-b border-slate-100 p-2.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        ref={komikaSearchRef}
                        type="search"
                        value={komikaSearch}
                        onChange={(event) => setKomikaSearch(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') {
                            event.stopPropagation();
                            setKomikaDropdownOpen(false);
                            setKomikaSearch('');
                          } else if (event.key === 'Enter') {
                            event.preventDefault();
                            if (filteredKomika.length === 1) {
                              setKomikaIdDraft(filteredKomika[0].id);
                              setManualNameDraft('');
                              setKomikaDropdownOpen(false);
                              setKomikaSearch('');
                            } else if (!filteredKomika.length && manualSourceMatches) {
                              setKomikaIdDraft('');
                              setKomikaDropdownOpen(false);
                              setKomikaSearch('');
                            }
                          }
                        }}
                        placeholder="Cari Komika..."
                        aria-label="Cari Komika"
                        className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
                      />
                    </div>
                  </div>
                  <div id="time-queue-performer-source-options" className="max-h-60 overflow-y-auto overscroll-contain p-1.5" role="listbox" aria-label="Pilihan Sumber Penampil">
                    {manualSourceMatches && (
                      <button
                        type="button"
                        role="option"
                        aria-selected={!komikaIdDraft}
                        onClick={() => { setKomikaIdDraft(''); setKomikaDropdownOpen(false); setKomikaSearch(''); }}
                        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${!komikaIdDraft ? 'bg-blue-50 font-bold text-blue-800' : 'text-slate-700 hover:bg-slate-50'}`}
                      >
                        <span>Input Manual</span>{!komikaIdDraft && <Check className="h-4 w-4 shrink-0 text-blue-700" />}
                      </button>
                    )}
                    {filteredKomika.map((person) => (
                      <button
                        key={person.id}
                        type="button"
                        role="option"
                        aria-selected={komikaIdDraft === person.id}
                        onClick={() => { setKomikaIdDraft(person.id); setManualNameDraft(''); setKomikaDropdownOpen(false); setKomikaSearch(''); }}
                        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${komikaIdDraft === person.id ? 'bg-blue-50 font-bold text-blue-800' : 'text-slate-700 hover:bg-slate-50'}`}
                      >
                        <span className="truncate">{person.stage_name}</span>{komikaIdDraft === person.id && <Check className="h-4 w-4 shrink-0 text-blue-700" />}
                      </button>
                    ))}
                    {!filteredKomika.length && !manualSourceMatches && (
                      <p className="px-3 py-4 text-center text-xs font-medium text-slate-500">Komika tidak ditemukan.</p>
                    )}
                  </div>
                </div>
              )}
            </div>
            {!komikaIdDraft && (
              <label className="block">
                <span className="label-field">Nama Panggung</span>
                <input required maxLength={160} value={manualNameDraft} onChange={(event) => setManualNameDraft(event.target.value)} className="input-field" placeholder="Nama Komika / Penampil Tamu" />
              </label>
            )}
            <label className="block">
              <span className="label-field">Durasi (Menit)</span>
              <input
                required
                type="number"
                inputMode="decimal"
                min={1 / 60}
                max={1000}
                step="any"
                value={durationDraft}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value !== '' && Number(value) > 1000) return;
                  setDurationDraft(value);
                }}
                className="input-field"
              />
              <span className="mt-1 block text-[11px] text-slate-500">Masukkan jumlah menit langsung. Contoh: 90 = 90 menit; maksimal 1000 menit.</span>
            </label>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={closePerformerForm} className="btn-secondary min-h-11 px-4">Batal</button>
              <button type="submit" disabled={busy} aria-label={busy ? 'Menyimpan Penampil' : 'Simpan Penampil'} title="Simpan Penampil" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-wait disabled:opacity-50"><Save className="h-5 w-5" /></button>
            </div>
          </form>
      </AdminModal>

      <AdminModal
        open={performanceDetailOpen}
        onClose={() => setPerformanceDetailOpen(false)}
        closeAnimationMs={240}
        portalContainer={timerFullscreen ? timerPanelRef.current : null}
        panelClassName={timerFullscreen ? 'time-queue-fullscreen-modal' : ''}
        title={performanceDetail?.display_name ?? 'Detail penampil'}
        titleEyebrow="Detail penampil"
        size="sm"
      >
        {performanceDetail && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2.5">
              <p className="text-xs font-bold text-slate-600">Status</p>
              <span className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${performanceDetailStatus?.className ?? 'bg-slate-600 text-white'}`}>
                {performanceDetailStatus?.label ?? 'Tidak dalam antrean'}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-slate-200 p-2.5">
                <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Durasi diberikan</dt>
                <dd className="mt-1 text-sm font-extrabold text-slate-900">{formatTimeQueueDuration(performanceDetail.duration_seconds * 1000)}</dd>
              </div>
              {performanceDetailSummary ? (
                <div className="rounded-xl border border-slate-200 p-2.5">
                  <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Waktu terpakai</dt>
                  <dd className="mt-1 text-sm font-extrabold text-slate-900">{performanceDetailSummary.actual}</dd>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 p-2.5">
                  <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Hasil</dt>
                  <dd className="mt-1 text-sm font-extrabold text-slate-700">Belum ada</dd>
                </div>
              )}
            </dl>
            {performanceDetailSummary && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2">
                <p className="text-xs font-bold text-slate-600">Hasil penampilan</p>
                <span className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${performanceDetailSummary.tone}`}>
                  {performanceDetailSummary.difference}
                </span>
              </div>
            )}
            {performanceDetail.completed_at && <p className="text-[11px] text-slate-500">Selesai {new Date(performanceDetail.completed_at).toLocaleString('id-ID')}</p>}
            <div className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-3">
              <button
                type="button"
                disabled={!canEditQueue || busy || performanceDetailIndex < 0 || performanceDetailLocked}
                onClick={() => {
                  startEditingPerformer(performanceDetail);
                  setPerformanceDetailOpen(false);
                }}
                className="btn-primary min-h-10 !py-2"
              >
                <Pencil className="h-4 w-4" />Edit
              </button>
              <button
                type="button"
                disabled={!canEditQueue || busy || performanceDetailIndex < 0 || performanceDetailActive || performanceDetailLocked}
                onClick={() => {
                  setPendingConfirmation({ kind: 'delete-performer', performer: performanceDetail });
                  setPerformanceDetailOpen(false);
                }}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />Hapus
              </button>
            </div>
          </div>
        )}
      </AdminModal>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setSettingsExpanded((expanded) => !expanded)} aria-expanded={settingsExpanded} className="flex min-h-10 min-w-0 flex-1 items-center justify-between gap-3 text-left">
            <span className="min-w-0">
              <span className="block text-sm font-extrabold text-slate-900">Pengaturan Sesi</span>
              <span className="mt-0.5 block truncate text-xs text-slate-500">{session.name}</span>
            </span>
            <ChevronDown className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${settingsExpanded ? 'rotate-180' : ''}`} />
          </button>
          <button type="button" onClick={openSettingsModal} disabled={!canEditSettings || busy} title={canEditSettings ? 'Edit pengaturan sesi' : 'Pengaturan hanya bisa diubah saat timer tidak berjalan'} aria-label="Edit pengaturan sesi" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-blue-700 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50">
            <Pencil className="h-4 w-4" />
          </button>
        </div>
        {settingsExpanded && (
          <div className="grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Aksi setelah pindah</p>
              <p className="mt-1 text-sm font-bold text-slate-800">{TIME_QUEUE_NEXT_BEHAVIOR_OPTIONS.find(([value]) => value === session.next_behavior)?.[1] ?? session.next_behavior}</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Batas kritis</p>
              <p className="mt-1 text-sm font-bold text-slate-800">{session.critical_threshold_seconds} detik</p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Pengingat suara</p>
              <p className="mt-1 text-sm font-bold text-slate-800">{session.warning_intervals_seconds.join(', ')} detik</p>
            </div>
          </div>
        )}
      </section>

      <Modal
        open={settingsModalOpen}
        onClose={() => { if (!busy) setSettingsModalOpen(false); }}
        closeAnimationMs={240}
        portalContainer={timerFullscreen ? timerPanelRef.current : null}
        panelClassName={timerFullscreen ? 'time-queue-fullscreen-modal' : ''}
        title="Edit Pengaturan Sesi"
        titleEyebrow="Time Queue"
        size="lg"
      >
        <form onSubmit={(event) => void saveSettings(event)} className="space-y-4">
          <p className="text-xs leading-5 text-slate-500">Pengaturan hanya bisa diubah saat timer tidak berjalan.</p>
          {settingsModalOpen && banner?.variant === 'error' && <StatusBanner message={banner.message} variant="error" onDismiss={() => setBanner(null)} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className="label-field">Nama Sesi</span>
              <input required maxLength={160} value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} className="input-field" />
            </label>
            <label>
              <span className="label-field">Aksi setelah pindah</span>
              <AdminFormSelect
                id="time-queue-session-next-behavior"
                ariaLabel="Aksi setelah pindah"
                value={nextBehavior}
                onChange={(value) => setNextBehavior(value as TimeQueueNextBehavior)}
                options={TIME_QUEUE_NEXT_BEHAVIOR_OPTIONS}
              />
              <span className="mt-1 block text-[11px] leading-5 text-slate-500">{TIME_QUEUE_NEXT_BEHAVIOR_DESCRIPTIONS[nextBehavior]}</span>
            </label>
            <label>
              <span className="label-field">Batas kritis · detik</span>
              <input required type="number" min={1} max={3600} value={criticalDraft} onChange={(event) => setCriticalDraft(event.target.value)} className="input-field" />
            </label>
            <label className="sm:col-span-2">
              <span className="label-field">Pengingat suara · detik</span>
              <input value={warningDraft} onChange={(event) => setWarningDraft(event.target.value)} className="input-field" placeholder="60, 30, 10" />
              <span className="mt-1 block text-[11px] leading-5 text-slate-500">Pisahkan beberapa waktu dengan koma. Contoh: 60, 30, 10.</span>
            </label>
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setSettingsModalOpen(false)} disabled={busy} className="btn-secondary min-h-11 sm:min-w-28">Batal</button>
            <button type="submit" disabled={busy || !canEditSettings} className="btn-primary min-h-11 sm:min-w-48"><Save className="mr-2 inline h-4 w-4" />{busy ? 'Menyimpan...' : 'Simpan pengaturan'}</button>
          </div>
        </form>
      </Modal>

      <details className="group rounded-2xl border border-slate-200 bg-white shadow-sm">
        <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden sm:px-5">
          <span>
            <span className="block text-sm font-extrabold text-slate-900">Layar Display</span>
            <span className="mt-0.5 block text-xs text-slate-500">Kelola tautan display read-only untuk sesi ini.</span>
          </span>
          <ChevronDown className="h-5 w-5 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-3 border-t border-slate-100 p-4 sm:p-5">
          <p className="text-xs leading-5 text-slate-500">Tautan rahasia ini hanya memberi akses baca untuk sesi ini. Membuat tautan baru mencabut tautan sebelumnya.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" disabled={busy || Boolean(session.archived_at)} onClick={() => void changeDisplayToken()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-3 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50"><Link2 className="h-4 w-4" />{displayLink ? 'Ganti tautan display' : 'Buat tautan display'}</button>
            {displayLink && <button type="button" onClick={() => void copyDisplayLink()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-bold text-slate-700 hover:bg-slate-50"><Copy className="h-4 w-4" />Salin</button>}
            {displayLink && <a href={displayLink} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-bold text-blue-700 hover:bg-blue-50"><ExternalLink className="h-4 w-4" />Buka</a>}
            <button type="button" disabled={busy || Boolean(session.archived_at)} onClick={() => void changeDisplayToken(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-200 px-3 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">Cabut tautan</button>
          </div>
          {displayLink && <input readOnly aria-label="URL layar display" value={displayLink} onFocus={(event) => event.currentTarget.select()} className="input-field text-xs" />}
        </div>
      </details>

      {isAdmin && (
        <details className="group rounded-2xl border border-slate-200 bg-white shadow-sm">
          <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden sm:px-5">
            <span>
              <span className="block text-sm font-extrabold text-slate-900">Operator Sesi</span>
              <span className="mt-0.5 block text-xs text-slate-500">{selectedOperatorSummary || 'Belum ada operator tambahan.'}</span>
            </span>
            <ChevronDown className="h-5 w-5 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-3 border-t border-slate-100 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs leading-5 text-slate-500">Admin Penuh selalu memiliki akses ke sesi ini.</p>
              <button type="button" onClick={openOperatorModal} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-blue-700 px-3 text-xs font-extrabold text-white transition hover:bg-blue-800">
                <Plus className="h-4 w-4" />Tambah Operator
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {operatorGroups.map((group) => (
                <section key={group.label} className="space-y-2 rounded-xl bg-slate-50 p-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">{group.label}</h3>
                  {group.selectedAccounts.length ? (
                    <ul className="space-y-1.5" aria-label={`Daftar operator ${group.label}`}>
                      {group.selectedAccounts.map((account) => (
                        <li key={account.id} className="flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800">{account.full_name}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-lg border border-dashed border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-400">Belum ada {group.label} yang ditugaskan.</p>
                  )}
                </section>
              ))}
            </div>
          </div>
        </details>
      )}

      <Modal
        open={operatorModalOpen}
        onClose={() => { if (!savingOperators) setOperatorModalOpen(false); }}
        closeAnimationMs={240}
        portalContainer={timerFullscreen ? timerPanelRef.current : null}
        panelClassName={timerFullscreen ? 'time-queue-fullscreen-modal' : ''}
        title="Tambah Operator Sesi"
        titleEyebrow="Kelola akses sesi"
        size="lg"
      >
        <form onSubmit={(event) => void saveOperators(event)} className="space-y-4">
          <p className="text-xs leading-5 text-slate-600">Pilih Admin atau Member yang boleh mengendalikan sesi. Lepas centang untuk mencabut akses.</p>
          {operatorModalOpen && banner?.variant === 'error' && <StatusBanner message={banner.message} variant="error" onDismiss={() => setBanner(null)} />}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              type="search"
              value={operatorSearch}
              onChange={(event) => setOperatorSearch(event.target.value)}
              placeholder="Cari nama Admin atau Member..."
              aria-label="Cari nama Admin atau Member"
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
            />
          </div>
          <div className="max-h-[min(50vh,24rem)] overflow-y-auto rounded-xl border border-slate-200 p-2">
            {operatorGroups.map((group) => (
              <section key={group.label} className="py-1">
                {(group.filteredAccounts.length > 0 || !query) && <h3 className="px-3 py-2 text-[10px] font-extrabold uppercase tracking-wide text-slate-400">{group.label}</h3>}
                {group.filteredAccounts.map((account) => {
                  const selected = operatorDraftIds.includes(account.id);
                  return (
                    <label key={account.id} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 transition ${selected ? 'bg-blue-50' : 'hover:bg-slate-50'}`}>
                      <input type="checkbox" checked={selected} onChange={() => toggleOperator(account.id)} className="h-4 w-4 shrink-0 accent-blue-700" />
                      <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-800">{account.full_name}</span>
                      {selected && <Check className="h-4 w-4 shrink-0 text-blue-700" />}
                    </label>
                  );
                })}
                {!query && !group.accounts.length && <p className="px-3 py-2 text-xs text-slate-400">Belum ada akun aktif.</p>}
              </section>
            ))}
            {query && !filteredAdminOperatorAccounts.length && !filteredMemberOperatorAccounts.length && <p className="px-3 py-4 text-center text-xs font-medium text-slate-500">Nama tidak ditemukan.</p>}
          </div>
          <p className="text-xs font-semibold text-slate-500">{operatorDraftIds.length} operator dipilih</p>
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setOperatorModalOpen(false)} disabled={savingOperators} className="btn-secondary min-h-11 sm:min-w-28">Batal</button>
            <button type="submit" disabled={savingOperators} className="btn-primary min-h-11 sm:min-w-40"><Users className="mr-2 inline h-4 w-4" />{savingOperators ? 'Menyimpan...' : 'Simpan operator'}</button>
          </div>
        </form>
      </Modal>

      {isAdmin && (
        <div className="flex justify-end border-t border-slate-200 pt-3">
          <button type="button" disabled={busy || session.status === 'running' || Boolean(session.archived_at)} onClick={() => setPendingConfirmation({ kind: 'archive-session' })} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-3 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-4 w-4" />Arsipkan sesi</button>
        </div>
      )}

      <Modal
        open={Boolean(pendingConfirmation)}
        onClose={() => { if (!busy) setPendingConfirmation(null); }}
        closeAnimationMs={240}
        portalContainer={timerFullscreen ? timerPanelRef.current : null}
        panelClassName={timerFullscreen ? 'time-queue-fullscreen-modal' : ''}
        title={pendingConfirmation?.kind === 'control' && pendingConfirmation.action === 'reset'
          ? 'Ulangi timer?'
          : pendingConfirmation?.kind === 'control' && pendingConfirmation.action === 'complete'
            ? 'Akhiri sesi?'
            : pendingConfirmation?.kind === 'delete-performer'
              ? 'Hapus penampil?'
              : pendingConfirmation?.kind === 'reopen-session'
                ? 'Buka kembali sesi?'
                : 'Arsipkan sesi?'}
        titleEyebrow="Konfirmasi"
        size="sm"
      >
        <div className="space-y-4">
          {pendingConfirmation?.kind === 'delete-performer' ? (
            <div className="flex items-start gap-3 rounded-2xl border border-red-100 bg-red-50 p-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
                <Trash2 className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-slate-900">Penampil ini akan dihapus dari antrean.</p>
                <p className="mt-1 text-xs leading-5 text-slate-600">
                  <span className="font-bold text-slate-900">{pendingConfirmation.performer.display_name}</span>. Data Komika tetap tersimpan.
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm leading-6 text-slate-600">
              {pendingConfirmation?.kind === 'control' && pendingConfirmation.action === 'reset'
                ? 'Timer penampil aktif akan kembali ke durasi penuh.'
                : pendingConfirmation?.kind === 'control' && pendingConfirmation.action === 'complete'
                  ? 'Timer akan dihentikan dan sesi ditandai selesai. Jika perlu menambah penampil setelahnya, sesi dapat dibuka kembali secara manual.'
                  : pendingConfirmation?.kind === 'reopen-session'
                    ? 'Status sesi akan kembali menjadi Siap. Timer tidak otomatis berjalan, dan antrean dapat ditambah atau diubah.'
                    : 'Tautan display akan dicabut dan antrean sesi ini tidak dapat dijalankan kembali.'}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setPendingConfirmation(null)} disabled={busy} className="btn-secondary min-h-11 w-full sm:w-auto sm:min-w-28">Batal</button>
            <button
              type="button"
              onClick={() => void confirmPendingAction()}
              disabled={busy}
              className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold text-white transition disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto ${pendingConfirmation?.kind === 'reopen-session' || (pendingConfirmation?.kind === 'control' && pendingConfirmation.action === 'reset') ? 'bg-blue-700 shadow-[0_8px_18px_rgba(29,78,216,0.2)] hover:bg-blue-800' : 'bg-red-600 shadow-[0_8px_18px_rgba(220,38,38,0.2)] hover:bg-red-700'}`}
            >
              {pendingConfirmation?.kind === 'delete-performer' && <Trash2 className="h-4 w-4" />}
              {busy ? 'Memproses...' : pendingConfirmation?.kind === 'control' && pendingConfirmation.action === 'reset'
                ? 'Ulangi timer'
                : pendingConfirmation?.kind === 'control' && pendingConfirmation.action === 'complete'
                  ? 'Akhiri sesi'
                    : pendingConfirmation?.kind === 'delete-performer'
                      ? 'Ya, hapus penampil'
                      : pendingConfirmation?.kind === 'reopen-session'
                        ? 'Buka kembali sesi'
                        : 'Arsipkan sesi'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
