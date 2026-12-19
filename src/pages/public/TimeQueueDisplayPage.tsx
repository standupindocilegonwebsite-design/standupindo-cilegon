import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize, Minimize, Radio, Volume2, VolumeX, WifiOff, Zap, ZapOff } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  createServerClockAnchor,
  estimateServerNow,
  formatTimeQueueClock,
  formatTimeQueueDate,
  formatTimeQueueDuration,
  formatTimeQueueMinutes,
  getTimeQueueRemainingMs,
  type ServerClockAnchor,
  type TimeQueueDisplaySnapshot,
} from '@/lib/time-queue';

type DisplayState = 'loading' | 'ready' | 'invalid' | 'error';
type PreviousWarningCheck = { performerId: string; remainingMs: number | null };
type WakeLockSentinelLike = {
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: EventListenerOrEventListenerObject) => void;
};
type NavigatorWithWakeLock = Navigator & {
  wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
};
async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function playTone(context: AudioContext, frequency = 740, duration = 0.16) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + duration);
}

export function TimeQueueDisplayPage({ token }: { token: string }) {
  const [snapshot, setSnapshot] = useState<TimeQueueDisplaySnapshot | null>(null);
  const [state, setState] = useState<DisplayState>('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [connected, setConnected] = useState(false);
  const [nowTick, setNowTick] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [audioMessage, setAudioMessage] = useState('');
  const [wakeLockEnabled, setWakeLockEnabled] = useState(false);
  const [wakeLockMessage, setWakeLockMessage] = useState('');
  const [isCoarsePointer, setIsCoarsePointer] = useState(() => window.matchMedia('(any-pointer: coarse)').matches);
  const [viewportSize, setViewportSize] = useState(() => ({
    width: window.visualViewport?.width ?? window.innerWidth,
    height: window.visualViewport?.height ?? window.innerHeight,
    offsetTop: window.visualViewport?.offsetTop ?? 0,
  }));
  const [autoDesktopFullscreen, setAutoDesktopFullscreen] = useState(() => !window.matchMedia('(any-pointer: coarse)').matches);
  const [fallbackFullscreen, setFallbackFullscreen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => !window.matchMedia('(any-pointer: coarse)').matches);
  const wallClockNow = new Date();
  const clockAnchor = useRef<ServerClockAnchor | null>(null);
  const snapshotRef = useRef<TimeQueueDisplaySnapshot | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const wakeLock = useRef<WakeLockSentinelLike | null>(null);
  const wakeLockWanted = useRef(false);
  const previousWarningCheck = useRef<PreviousWarningCheck | null>(null);
  const warnedThresholds = useRef(new Set<string>());
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const pointerQuery = window.matchMedia('(any-pointer: coarse)');
    const updatePointerType = () => setIsCoarsePointer(pointerQuery.matches);
    updatePointerType();
    pointerQuery.addEventListener('change', updatePointerType);
    return () => pointerQuery.removeEventListener('change', updatePointerType);
  }, []);

  useEffect(() => {
    const visualViewport = window.visualViewport;
    const updateViewportSize = () => {
      setViewportSize({
        width: visualViewport?.width ?? window.innerWidth,
        height: visualViewport?.height ?? window.innerHeight,
        offsetTop: visualViewport?.offsetTop ?? 0,
      });
    };
    updateViewportSize();
    window.addEventListener('resize', updateViewportSize);
    window.addEventListener('orientationchange', updateViewportSize);
    visualViewport?.addEventListener('resize', updateViewportSize);
    visualViewport?.addEventListener('scroll', updateViewportSize);
    return () => {
      window.removeEventListener('resize', updateViewportSize);
      window.removeEventListener('orientationchange', updateViewportSize);
      visualViewport?.removeEventListener('resize', updateViewportSize);
      visualViewport?.removeEventListener('scroll', updateViewportSize);
    };
  }, []);

  const loadSnapshot = useCallback(async () => {
    if (!/^[0-9a-f]{64}$/.test(token)) {
      snapshotRef.current = null;
      setSnapshot(null);
      setState('invalid');
      setErrorMessage('Tautan display tidak valid.');
      return;
    }

    const requestStart = performance.now();
    const { data, error } = await supabase.rpc('time_queue_display_snapshot', { p_display_token: token });
    const requestEnd = performance.now();
    if (error) {
      console.error('Gagal memuat snapshot layar Time Queue.', error);
      setErrorMessage('Data display belum dapat dimuat. Periksa koneksi internet.');
      setState(snapshotRef.current ? 'ready' : 'error');
      return;
    }
    if (!data || typeof data !== 'object') {
      snapshotRef.current = null;
      setSnapshot(null);
      setState('invalid');
      setErrorMessage('Sesi tidak ditemukan, telah diarsipkan, atau tautannya sudah dicabut.');
      return;
    }

    const nextSnapshot = data as TimeQueueDisplaySnapshot;
    if (!nextSnapshot.session || !Array.isArray(nextSnapshot.performers) || !nextSnapshot.server_now) {
      setErrorMessage('Data display yang diterima tidak valid.');
      setState('error');
      return;
    }
    clockAnchor.current = createServerClockAnchor(nextSnapshot.server_now, requestStart, requestEnd);
    snapshotRef.current = nextSnapshot;
    setSnapshot(nextSnapshot);
    setErrorMessage('');
    setState('ready');
  }, [token]);

  useEffect(() => {
    void loadSnapshot();
    const online = () => void loadSnapshot();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [loadSnapshot]);

  useEffect(() => {
    if (!snapshot?.session.id) return undefined;
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    void hashToken(token).then((tokenHash) => {
      if (!active || !snapshotRef.current) return;
      const topic = `time-queue-display:${snapshot.session.id}:${tokenHash}`;
      channel = supabase.channel(topic, { config: { private: true } })
        .on('broadcast', { event: 'state_changed' }, () => void loadSnapshot())
        .on('broadcast', { event: 'display_revoked' }, () => {
          snapshotRef.current = null;
          setSnapshot(null);
          setConnected(false);
          setState('invalid');
          setErrorMessage('Tautan display telah dicabut oleh operator.');
        })
        .subscribe((status) => {
          if (!active) return;
          setConnected(status === 'SUBSCRIBED');
          if (status === 'SUBSCRIBED') void loadSnapshot();
        });
    }).catch((error: unknown) => {
      console.error('Gagal menyiapkan kanal real-time Time Queue.', error);
      setConnected(false);
    });

    return () => {
      active = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [loadSnapshot, snapshot?.session.id, token]);

  useEffect(() => {
    const tick = window.setInterval(() => setNowTick((value) => value + 1), 200);
    const updateFullscreen = () => {
      const fullscreen = Boolean(document.fullscreenElement) || fallbackFullscreen || autoDesktopFullscreen;
      setIsFullscreen(fullscreen);
      if (!fullscreen) screen.orientation?.unlock?.();
    };
    document.addEventListener('fullscreenchange', updateFullscreen);
    updateFullscreen();
    return () => {
      window.clearInterval(tick);
      document.removeEventListener('fullscreenchange', updateFullscreen);
    };
  }, [autoDesktopFullscreen, fallbackFullscreen]);

  const currentPerformer = useMemo(
    () => snapshot?.performers.find((performer) => performer.id === snapshot.session.current_performer_id) ?? null,
    [snapshot],
  );
  const orderedPerformers = useMemo(
    () => [...(snapshot?.performers ?? [])].sort((first, second) => first.sort_order - second.sort_order),
    [snapshot?.performers],
  );
  const currentIndex = orderedPerformers.findIndex((performer) => performer.id === snapshot?.session.current_performer_id);
  const nextPerformer = currentIndex >= 0 ? orderedPerformers[currentIndex + 1] ?? null : orderedPerformers[0] ?? null;
  const serverNow = estimateServerNow(clockAnchor.current);
  const activeDisplayCue = (snapshot?.session.display_message_title || snapshot?.session.display_message_body)
    && (!snapshot.session.display_message_expires_at || Date.parse(snapshot.session.display_message_expires_at) > serverNow)
    ? {
      title: snapshot.session.display_message_title,
      body: snapshot.session.display_message_body,
    }
    : null;
  const remainingMs = snapshot ? getTimeQueueRemainingMs(snapshot.session, serverNow) : null;
  const timerMs = snapshot?.session.status === 'idle'
    ? (currentPerformer?.duration_seconds ?? 0) * 1000
    : snapshot?.session.status === 'completed' ? 0 : remainingMs ?? 0;
  const isOvertime = Boolean(remainingMs !== null && remainingMs < 0 && snapshot?.session.status !== 'completed');
  const isCritical = Boolean(timerMs >= 0 && timerMs <= (snapshot?.session.critical_threshold_seconds ?? 10) * 1000);
  const isWarning = Boolean(!isCritical && timerMs >= 0 && timerMs <= Math.max(0, ...(snapshot?.session.warning_intervals_seconds ?? [])) * 1000);
  void nowTick;

  useEffect(() => {
    const performerId = currentPerformer?.id ?? '';
    const previous = previousWarningCheck.current;
    if (previous && previous.performerId !== performerId) warnedThresholds.current.clear();
    const currentRemaining = snapshot ? getTimeQueueRemainingMs(snapshot.session, estimateServerNow(clockAnchor.current)) : null;
    if (!previous || previous.performerId !== performerId || previous.remainingMs === null || currentRemaining === null) {
      previousWarningCheck.current = { performerId, remainingMs: currentRemaining };
      return;
    }

    if (currentRemaining > previous.remainingMs) warnedThresholds.current.clear();
    if (soundEnabled && audioContext.current) {
      for (const threshold of snapshot?.session.warning_intervals_seconds ?? []) {
        const key = `${performerId}:${threshold}`;
        if (previous.remainingMs > threshold * 1000 && currentRemaining <= threshold * 1000 && !warnedThresholds.current.has(key)) {
          warnedThresholds.current.add(key);
          playTone(audioContext.current, threshold <= (snapshot?.session.critical_threshold_seconds ?? 10) ? 920 : 700);
        }
      }
      if (previous.remainingMs >= 0 && currentRemaining < 0) playTone(audioContext.current, 480, 0.35);
    }
    previousWarningCheck.current = { performerId, remainingMs: currentRemaining };
  }, [currentPerformer?.id, nowTick, snapshot, soundEnabled]);

  const requestWakeLock = useCallback(async () => {
    const supportedNavigator = navigator as NavigatorWithWakeLock;
    if (!supportedNavigator.wakeLock) {
      setWakeLockMessage('Perangkat/browser ini tidak mendukung Screen Wake Lock. Atur layar agar tidak tidur selama display digunakan.');
      setWakeLockEnabled(false);
      return;
    }
    try {
      wakeLock.current = await supportedNavigator.wakeLock.request('screen');
      wakeLockWanted.current = true;
      setWakeLockEnabled(true);
      setWakeLockMessage('');
      wakeLock.current.addEventListener?.('release', () => {
        if (wakeLockWanted.current) setWakeLockEnabled(false);
      });
    } catch (error) {
      console.error('Gagal mengaktifkan Screen Wake Lock.', error);
      wakeLockWanted.current = false;
      setWakeLockEnabled(false);
      setWakeLockMessage('Layar tidak dapat dikunci tetap aktif. Matikan penguncian otomatis perangkat selama pertunjukan.');
    }
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && wakeLockWanted.current && !wakeLock.current) void requestWakeLock();
      if (document.visibilityState === 'hidden' && wakeLock.current) {
        void wakeLock.current.release();
        wakeLock.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (wakeLock.current) void wakeLock.current.release();
      wakeLock.current = null;
      wakeLockWanted.current = false;
      if (audioContext.current) void audioContext.current.close();
    };
  }, [requestWakeLock]);

  async function toggleSound() {
    if (soundEnabled) {
      setSoundEnabled(false);
      return;
    }
    if (!window.AudioContext) {
      setAudioMessage('Audio tidak didukung browser ini. Indikator visual tetap aktif.');
      return;
    }
    try {
      const context = audioContext.current ?? new AudioContext();
      audioContext.current = context;
      await context.resume();
      playTone(context, 760, 0.12);
      setSoundEnabled(true);
      setAudioMessage('');
    } catch (error) {
      console.error('Gagal mengaktifkan audio display Time Queue.', error);
      setAudioMessage('Audio tidak dapat diaktifkan. Indikator visual tetap aktif.');
    }
  }

  async function toggleFullscreen() {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch (error) {
        console.error('Gagal keluar dari mode fullscreen.', error);
        return;
      }
      screen.orientation?.unlock?.();
      setFallbackFullscreen(false);
      setAutoDesktopFullscreen(false);
      setIsFullscreen(false);
      return;
    }

    if (autoDesktopFullscreen) {
      if (!rootRef.current?.requestFullscreen) {
        setAutoDesktopFullscreen(false);
        setIsFullscreen(false);
        return;
      }
      try {
        await rootRef.current.requestFullscreen();
        setAutoDesktopFullscreen(false);
        setIsFullscreen(true);
      } catch (error) {
        console.error('Browser menolak fullscreen. Tampilan tetap memenuhi viewport.', error);
      }
      return;
    }

    if (fallbackFullscreen) {
      screen.orientation?.unlock?.();
      setFallbackFullscreen(false);
      setIsFullscreen(false);
      return;
    }

    if (rootRef.current?.requestFullscreen) {
      try {
        await rootRef.current.requestFullscreen();
        setFallbackFullscreen(false);
        setIsFullscreen(true);
        return;
      } catch (error) {
        console.error('Fullscreen API gagal; menggunakan tampilan layar penuh alternatif.', error);
      }
    }
    setFallbackFullscreen(true);
    setIsFullscreen(true);
  }

  async function toggleWakeLock() {
    if (wakeLockEnabled) {
      wakeLockWanted.current = false;
      if (wakeLock.current) await wakeLock.current.release();
      wakeLock.current = null;
      setWakeLockEnabled(false);
      setWakeLockMessage('');
      return;
    }
    await requestWakeLock();
  }

  if (state !== 'ready' || !snapshot) {
    return (
      <main className="flex min-h-[100svh] items-center justify-center bg-slate-950 px-5 text-white">
        <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-white/5 p-6 text-center shadow-2xl">
          <Radio className="mx-auto h-10 w-10 text-blue-300" />
          <h1 className="mt-4 text-xl font-black">{state === 'loading' ? 'Memuat layar panggung...' : state === 'invalid' ? 'Display tidak tersedia' : 'Koneksi bermasalah'}</h1>
          <p role={state === 'error' ? 'alert' : 'status'} className="mt-2 text-sm leading-6 text-slate-300">{errorMessage || 'Menghubungkan ke sesi Time Queue.'}</p>
          <button type="button" onClick={() => void loadSnapshot()} className="mt-5 min-h-11 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-500">Coba lagi</button>
        </div>
      </main>
    );
  }

  const isMobileLayout = isCoarsePointer;
  const rootClass = `relative bg-[#080E1B] text-white ${isMobileLayout ? 'h-[100dvh] min-h-0 overflow-hidden' : 'min-h-[100svh] overflow-x-hidden'} ${fallbackFullscreen || autoDesktopFullscreen ? 'fixed inset-0 z-[9999] h-[100dvh] overflow-hidden' : ''}`;
  const rootStyle = isMobileLayout ? {
    height: `${viewportSize.height}px`,
    ...(fallbackFullscreen ? { top: `${viewportSize.offsetTop}px`, bottom: 'auto' } : {}),
  } : undefined;
  const compactControls = isFullscreen || isMobileLayout;
  const isDesktopFullscreen = isFullscreen && !isCoarsePointer;
  const clockTime = formatTimeQueueClock(wallClockNow);
  const timerText = `${isOvertime ? '+' : ''}${formatTimeQueueDuration(timerMs)}`;
  const timerCharacterWidth = timerText.length * 0.54 + 0.06;
  const mobileLandscape = isMobileLayout && viewportSize.width > viewportSize.height;
  const timerMaxHeightRatio = isDesktopFullscreen
    ? 0.6
    : isMobileLayout
      ? mobileLandscape ? 0.34 : 0.58
      : isFullscreen ? 0.5 : 0.42;
  const horizontalPadding = isMobileLayout || viewportSize.width < 640 ? 32 : 56;
  const timerAvailableWidth = Math.min(
    viewportSize.width * 0.95,
    Math.min(viewportSize.width, 1800) - horizontalPadding,
  );
  const timerFontSize = `${Math.max(
    48,
    Math.min(timerAvailableWidth / timerCharacterWidth, viewportSize.height * timerMaxHeightRatio),
  )}px`;
  const timerProgressPercent = currentPerformer
    ? Math.max(0, Math.min(100, (timerMs / Math.max(1, currentPerformer.duration_seconds * 1000)) * 100))
    : 0;
  const timerProgressColor = isOvertime || timerProgressPercent <= 20
    ? 'bg-rose-500'
    : timerProgressPercent <= 50 ? 'bg-amber-400' : 'bg-emerald-500';
  const timeColor = isOvertime ? 'text-rose-300' : isCritical ? 'text-red-300' : isWarning ? 'text-amber-200' : 'text-white';
  const sessionStatus = snapshot.session.status === 'completed'
    ? 'SELESAI'
    : isOvertime ? 'OVERTIME'
      : snapshot.session.status === 'running' ? 'SEDANG TAMPIL'
        : snapshot.session.status === 'paused' ? 'DIJEDA'
          : snapshot.session.pending_start_confirmation ? 'MENUNGGU KONFIRMASI'
            : 'SIAP';

  return (
    <main ref={rootRef} className={rootClass} style={rootStyle}>
      <div className={`mx-auto flex h-full w-full max-w-[1800px] flex-col ${isMobileLayout ? 'time-queue-display-mobile-content min-h-0' : 'min-h-[100svh] px-4 pb-5 pt-4 sm:px-7 sm:pt-6 landscape:justify-center'}`}>
        <header className={`flex items-start justify-between gap-3 ${isFullscreen ? 'hidden' : ''}`}>
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-300 sm:text-xs">STANDUPINDO CILEGON · TIME QUEUE</p>
            <h1 className="mt-1 truncate text-base font-extrabold text-white sm:text-xl">{snapshot.session.name}</h1>
            <div className={`mt-1 flex flex-wrap items-baseline gap-x-2 ${isFullscreen ? 'hidden' : ''}`}>
              <time dateTime={wallClockNow.toISOString()} className="font-mono text-xs font-extrabold tabular-nums text-white sm:text-sm">{formatTimeQueueClock(wallClockNow)}</time>
              <span className="text-[9px] font-semibold capitalize text-slate-400 sm:text-[10px]">{formatTimeQueueDate(wallClockNow)}</span>
            </div>
          </div>
          <div className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px] font-extrabold sm:text-xs ${connected ? 'bg-emerald-400/10 text-emerald-200' : 'bg-amber-300/10 text-amber-100'}`}>
            {connected ? <Radio className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {connected ? 'LIVE' : 'OFFLINE'}
          </div>
        </header>

        <div className={`flex flex-wrap gap-2 ${isMobileLayout ? 'my-1 justify-end' : 'my-4 sm:my-5'}`}>
          <button type="button" aria-label={autoDesktopFullscreen ? 'Aktifkan fullscreen browser' : isFullscreen ? 'Keluar fullscreen' : 'Aktifkan fullscreen'} title={autoDesktopFullscreen ? 'Fullscreen browser' : isFullscreen ? 'Keluar fullscreen' : 'Fullscreen'} onClick={() => void toggleFullscreen()} className={`inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white hover:bg-white/10 ${compactControls ? 'h-9 min-h-9 w-9 justify-center px-0' : 'px-3'}`}>
            {isFullscreen && !autoDesktopFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}{!compactControls && 'Fullscreen'}
          </button>
          <button
            type="button"
            aria-label={wakeLockEnabled ? 'Nonaktifkan jaga layar' : 'Jaga layar tetap aktif'}
            title={wakeLockEnabled ? 'Layar aktif' : 'Jaga layar aktif'}
            onClick={() => void toggleWakeLock()}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white hover:bg-white/10 ${compactControls ? 'h-9 min-h-9 w-9 justify-center px-0' : 'px-3'}`}
          >
            {wakeLockEnabled ? <Zap className="h-4 w-4 text-amber-300" /> : <ZapOff className="h-4 w-4" />}
            <span className={compactControls ? 'sr-only' : ''}>{wakeLockEnabled ? 'Layar aktif' : 'Jaga layar aktif'}</span>
          </button>
          <button
            type="button"
            aria-label={soundEnabled ? 'Nonaktifkan suara' : 'Aktifkan suara'}
            title={soundEnabled ? 'Suara aktif' : 'Aktifkan suara'}
            onClick={() => void toggleSound()}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white hover:bg-white/10 ${compactControls ? 'h-9 min-h-9 w-9 justify-center px-0' : 'px-3'}`}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-300" /> : <VolumeX className="h-4 w-4" />}
            <span className={compactControls ? 'sr-only' : ''}>{soundEnabled ? 'Suara aktif' : 'Aktifkan suara'}</span>
          </button>
        </div>

        {(wakeLockMessage || audioMessage || !connected) && (
          <div className="mb-3 space-y-1">
            {wakeLockMessage && <p role="status" className="rounded-lg bg-amber-300/10 px-3 py-2 text-[11px] leading-5 text-amber-100">{wakeLockMessage}</p>}
            {audioMessage && <p role="status" className="rounded-lg bg-amber-300/10 px-3 py-2 text-[11px] leading-5 text-amber-100">{audioMessage}</p>}
            {!connected && <p role="status" className="rounded-lg bg-amber-300/10 px-3 py-2 text-[11px] leading-5 text-amber-100">Koneksi terputus. Countdown tetap memakai waktu acuan terakhir dan akan disinkronkan lagi saat tersambung.</p>}
          </div>
        )}

        <section className={`flex min-h-0 flex-1 items-center text-center ${isDesktopFullscreen ? 'flex-col justify-between gap-2 py-2' : isMobileLayout ? 'flex-col justify-between gap-2 py-1' : isFullscreen ? 'flex-col justify-center gap-2 sm:gap-3' : 'flex-col justify-center landscape:grid landscape:grid-cols-[minmax(0,1.3fr)_minmax(16rem,0.7fr)] landscape:gap-8'}`}>
          <div className="w-full min-w-0">
            <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-black tracking-[0.15em] sm:text-xs ${isOvertime ? 'border-rose-300/30 bg-rose-400/10 text-rose-200' : isCritical ? 'border-red-300/30 bg-red-400/10 text-red-200' : isWarning ? 'border-amber-200/30 bg-amber-300/10 text-amber-100' : 'border-blue-300/20 bg-blue-300/10 text-blue-100'}`}>
              <span className={`h-2 w-2 rounded-full ${isOvertime ? 'bg-rose-300' : isCritical ? 'bg-red-300' : isWarning ? 'bg-amber-200' : 'bg-blue-300'}`} />
              {sessionStatus}
            </span>
            <h2 className={`break-words font-black leading-tight text-white ${isMobileLayout ? 'mt-1 text-2xl sm:text-3xl' : isFullscreen ? 'mt-4 text-4xl sm:text-6xl landscape:mt-3' : 'mt-4 text-3xl sm:text-5xl landscape:mt-3'}`}>{currentPerformer?.display_name ?? 'Penampil belum dipilih'}</h2>
            <p aria-live="polite" style={{ fontSize: timerFontSize }} className={`font-mono font-black leading-[0.95] tracking-[-0.06em] tabular-nums ${isMobileLayout ? 'mt-1' : 'mt-2 sm:mt-3'} ${timeColor}`}>
              {timerText}
            </p>
            <p className="mt-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 sm:text-sm">{isOvertime ? 'Waktu lebih' : 'Sisa waktu tampil'}</p>
          </div>

          {(isFullscreen || isMobileLayout) && currentPerformer && (
            <div
              role="progressbar"
              aria-label="Sisa waktu penampilan"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(timerProgressPercent)}
              className="w-full max-w-5xl px-2"
            >
              <div className={`${isMobileLayout ? 'h-3 landscape:h-4' : 'h-5'} overflow-hidden rounded-full bg-white/10 shadow-inner`}>
                <div
                  className={`h-full rounded-full transition-[width,background-color] duration-500 ${timerProgressColor}`}
                  style={{ width: `${timerProgressPercent}%` }}
                />
              </div>
            </div>
          )}

          {isDesktopFullscreen || isMobileLayout ? (
            <div className={`mt-auto flex w-full items-end justify-between pb-1 ${isMobileLayout ? 'gap-3 landscape:gap-8' : 'gap-8'}`}>
              <div className="min-w-0 text-left">
                <time dateTime={wallClockNow.toISOString()} aria-label={clockTime} className={`block font-mono font-black tabular-nums text-white ${isMobileLayout ? 'text-3xl landscape:text-4xl sm:text-5xl' : 'text-5xl sm:text-6xl'}`}>
                  {clockTime.slice(0, 2)}<span className="clock-colon-blink">:</span>{clockTime.slice(3, 5)}
                </time>
                <p className={`mt-1 font-semibold capitalize text-slate-400 ${isMobileLayout ? 'text-[9px] leading-4 sm:text-xs' : 'text-sm sm:text-base'}`}>{formatTimeQueueDate(wallClockNow)}</p>
              </div>
              <aside className={`min-w-0 w-full rounded-2xl border border-white/10 bg-white/[0.04] text-center ${isMobileLayout ? 'max-w-[68%] p-2.5 sm:max-w-sm sm:p-4 landscape:p-3' : 'max-w-sm p-4 sm:p-5'}`}>
                <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400 sm:text-xs">Berikutnya</p>
                <p className={`mt-1 break-words font-extrabold text-white ${isMobileLayout ? 'text-base sm:mt-2 sm:text-2xl landscape:text-xl' : 'mt-2 text-2xl sm:text-3xl'}`}>{nextPerformer?.display_name ?? (snapshot.session.status === 'completed' ? 'Semua penampil selesai' : 'Belum ada antrean berikutnya')}</p>
                {nextPerformer && <p className={`mt-1 font-semibold text-slate-400 ${isMobileLayout ? 'text-[9px] sm:mt-2 sm:text-xs' : 'mt-2 text-xs'}`}>{formatTimeQueueMinutes(nextPerformer.duration_seconds)} menit</p>}
                {snapshot.session.status === 'paused' && <p className="mt-3 rounded-lg bg-white/5 px-3 py-2 text-xs font-bold text-slate-300">Timer dijeda oleh operator.</p>}
                {snapshot.session.pending_start_confirmation && <p className="mt-3 rounded-lg bg-amber-300/10 px-3 py-2 text-xs font-bold text-amber-100">Menunggu konfirmasi operator untuk mulai.</p>}
              </aside>
            </div>
          ) : (
            <aside className={`w-full text-center ${isFullscreen ? 'mt-2 max-w-4xl rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5' : 'mt-6 max-w-xl rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5 landscape:mt-0'}`}>
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400 sm:text-xs">Berikutnya</p>
              <p className={`${isFullscreen ? 'mt-2 text-3xl sm:text-4xl' : 'mt-2 text-2xl sm:text-3xl'} mx-auto break-words font-extrabold text-white`}>{nextPerformer?.display_name ?? (snapshot.session.status === 'completed' ? 'Semua penampil selesai' : 'Belum ada antrean berikutnya')}</p>
              {nextPerformer && <p className="mt-2 text-xs font-semibold text-slate-400">{formatTimeQueueMinutes(nextPerformer.duration_seconds)} menit</p>}
              {snapshot.session.status === 'paused' && <p className="mt-3 rounded-lg bg-white/5 px-3 py-2 text-xs font-bold text-slate-300">Timer dijeda oleh operator.</p>}
              {snapshot.session.pending_start_confirmation && <p className="mt-3 rounded-lg bg-amber-300/10 px-3 py-2 text-xs font-bold text-amber-100">Menunggu konfirmasi operator untuk mulai.</p>}
            </aside>
          )}
        </section>

        <footer className={`flex items-center justify-center gap-2 font-semibold text-slate-500 ${isMobileLayout ? 'hidden' : isFullscreen ? 'mt-2 text-[10px] sm:text-xs' : 'mt-5 text-[10px] sm:text-xs'}`}>
          <Radio className="h-3.5 w-3.5" />Sinkronisasi real-time · {orderedPerformers.length} penampil dalam antrean
        </footer>
      </div>
      {activeDisplayCue && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/55 px-4 py-8 sm:px-8"
          style={{
            paddingTop: 'max(2rem, env(safe-area-inset-top, 0px))',
            paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))',
            paddingBottom: 'max(2rem, env(safe-area-inset-bottom, 0px))',
            paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
          }}
        >
          <div className="time-queue-display-cue-card w-full max-w-5xl rounded-3xl border bg-[#07152f]/95 px-5 py-8 text-center backdrop-blur-md sm:px-12 sm:py-12">
            {activeDisplayCue.title ? (
              <>
                <h2 className="break-words font-black leading-tight tracking-tight text-white" style={{ fontSize: 'clamp(2rem, 8vw, 5.5rem)' }}>
                  {activeDisplayCue.title}
                </h2>
                {activeDisplayCue.body && (
                  <p className="mt-4 break-words font-medium leading-snug text-slate-100 sm:mt-6" style={{ fontSize: 'clamp(1.05rem, 3.8vw, 2.4rem)' }}>
                    {activeDisplayCue.body}
                  </p>
                )}
              </>
            ) : (
              <p className="break-words font-black leading-tight tracking-tight text-white" style={{ fontSize: 'clamp(2rem, 8vw, 5.5rem)' }}>
                {activeDisplayCue.body}
              </p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
