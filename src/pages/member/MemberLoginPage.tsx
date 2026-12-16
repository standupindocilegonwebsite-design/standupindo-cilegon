import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import type { Router } from '@/lib/router';
import { useAuth } from '@/lib/auth-context';
import { useSiteSettings } from '@/lib/useSiteSettings';

const CORD_VIEWBOX_WIDTH = 56;
const CORD_VIEWBOX_HEIGHT = 160;
const PULL_TRIGGER_DISTANCE = 42;
const MAX_PULL_DISTANCE = 48;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function MemberLoginPage({ router }: { router: Router }) {
  const { signIn, deviceSwitchPending, sessionNotice, clearSessionNotice, confirmDeviceSwitch, cancelDeviceSwitch } = useAuth();
  const { settings } = useSiteSettings();
  const [loginPhase, setLoginPhase] = useState<'intro' | 'revealing' | 'login'>(() => (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'login' : 'intro'
  ));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeDeviceLabel, setActiveDeviceLabel] = useState('');

  useEffect(() => {
    if (loginPhase !== 'revealing') return;
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 820;
    const timer = window.setTimeout(() => setLoginPhase('login'), duration);
    return () => window.clearTimeout(timer);
  }, [loginPhase]);

  function startLoginReveal() {
    if (loginPhase !== 'intro') return;
    setLoginPhase(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'login' : 'revealing');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setActiveDeviceLabel('');
    clearSessionNotice();
    setLoading(true);

    try {
      const result = await Promise.race([
        signIn(email, password, { requireRole: 'member' }),
        new Promise<Awaited<ReturnType<typeof signIn>>>((resolve) => {
          window.setTimeout(() => resolve({ error: 'Permintaan login terlalu lama. Periksa koneksi lalu coba lagi.' }), 15000);
        }),
      ]);

      if (result.error) {
        setError(result.error);
      } else if (result.requiresDeviceConfirmation) {
        setActiveDeviceLabel(result.activeDeviceLabel ?? 'Perangkat lain');
      } else {
        router.navigate('/member');
      }
    } catch (err) {
      console.error('member login failed', err);
      setError('Login member gagal karena koneksi ke Supabase bermasalah. Coba lagi.');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmDeviceSwitch() {
    setError('');
    setLoading(true);
    const result = await confirmDeviceSwitch();
    if (result.error) setError(result.error);
    else router.navigate('/member');
    setLoading(false);
  }

  async function handleCancelDeviceSwitch() {
    setLoading(true);
    await cancelDeviceSwitch();
    setActiveDeviceLabel('');
    setPassword('');
    setLoading(false);
  }

  return (
    <div className={`member-login-page flex items-center justify-center px-4${loginPhase === 'revealing' ? ' is-revealing' : loginPhase === 'login' ? ' is-lit' : ''}`}>
      {loginPhase !== 'login' ? (
        <MemberLoginIntro
          logoUrl={settings.logo_url ?? '/assets/images/Logo%20Standupindo%20Cilegon%20Biru.png'}
          siteName={settings.site_name}
          transitioning={loginPhase === 'revealing'}
          onStart={startLoginReveal}
          onSkip={() => setLoginPhase('login')}
        />
      ) : (
        <div className="member-login-login-layout">
          <aside className="member-login-login-stage" aria-hidden="true">
            <MemberLoginStageArt />
          </aside>
          <div className="member-login-login-panel w-full max-w-md">
            <div className="member-login-login-heading">
              <img src="/assets/images/member-login-mascot.png" alt="" aria-hidden="true" className="member-login-mascot" draggable={false} />
              <div className="member-login-login-brand text-center">
                <span className="relative mx-auto flex w-fit shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-0.5 shadow-[0_5px_14px_rgba(29,94,219,0.1)]">
                  <span className="site-brand-logo-light-leak relative isolate block h-10 w-auto overflow-hidden rounded-md">
                    <img src={settings.logo_url ?? '/assets/images/Logo%20Standupindo%20Cilegon%20Biru.png'} alt="Logo Standupindo Cilegon" className="block h-full w-auto rounded-md object-contain" />
                  </span>
                </span>
                <h1 className="mt-2 text-lg font-extrabold text-white">Member Area</h1>
                <p className="mt-1 max-w-full truncate text-xs text-blue-100">{settings.site_name}</p>
              </div>
            </div>

            <div className="member-login-form-wrap">
              <form onSubmit={handleSubmit} className="member-login-form-card space-y-4 rounded-2xl bg-white p-6 pt-10 shadow-xl ring-1 ring-slate-200 lg:pt-12">
                {sessionNotice && <div role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">{sessionNotice}<button type="button" onClick={clearSessionNotice} className="ml-2 font-bold underline">Tutup</button></div>}
                {deviceSwitchPending && (
                  <div role="alert" className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                    <p className="font-extrabold">Akun ini sedang aktif di perangkat lain ({activeDeviceLabel}).</p>
                    <p>Jika login dipindahkan ke perangkat ini, sesi pada perangkat lama akan dihentikan.</p>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => void handleConfirmDeviceSwitch()} disabled={loading} className="btn-primary flex-1 !py-2.5">{loading ? 'Memproses...' : 'Pindahkan login ke perangkat ini'}</button>
                      <button type="button" onClick={() => void handleCancelDeviceSwitch()} disabled={loading} className="btn-secondary flex-1">Batal</button>
                    </div>
                  </div>
                )}
                <div>
                  <label className="label-field" htmlFor="member-email">Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input id="member-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input-field !pl-10" placeholder="member@email.com" autoComplete="email" />
                  </div>
                </div>

                <div>
                  <label className="label-field" htmlFor="member-password">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input id="member-password" type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} className="input-field !pl-10 !pr-11" placeholder="••••••••" autoComplete="current-password" />
                    <button type="button" onClick={() => setShowPassword((visible) => !visible)} className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}>
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {error && <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">{error}</div>}

                {!deviceSwitchPending && <button type="submit" disabled={loading} className="btn-primary w-full !py-3.5">
                  {loading ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Memproses...</> : 'Masuk ke Member'}
                </button>}

                <button type="button" onClick={() => router.navigate('/')} className="flex w-full items-center justify-center gap-1.5 text-sm font-semibold text-slate-500 transition hover:text-blue-700">
                  <ArrowLeft className="h-4 w-4" /> Kembali ke website
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MemberLoginIntro({ logoUrl, siteName, transitioning, onStart, onSkip }: { logoUrl: string; siteName: string; transitioning: boolean; onStart: () => void; onSkip: () => void }) {
  const pullStart = useRef<{ pointerId: number; x: number; y: number; scaleX: number; scaleY: number } | null>(null);
  const pointerDragged = useRef(false);
  const suppressClick = useRef(false);
  const returnFrame = useRef<number | null>(null);
  const [pulling, setPulling] = useState(false);
  const [pullOffset, setPullOffset] = useState({ x: 0, y: 0 });
  const pullOffsetRef = useRef(pullOffset);
  const pullProgress = clamp(Math.max(0, pullOffset.y) / PULL_TRIGGER_DISTANCE, 0, 1);

  function updatePullOffset(offset: { x: number; y: number }) {
    pullOffsetRef.current = offset;
    setPullOffset(offset);
  }

  function cancelReturnAnimation() {
    if (returnFrame.current === null) return;
    window.cancelAnimationFrame(returnFrame.current);
    returnFrame.current = null;
  }

  function returnCordToRest() {
    cancelReturnAnimation();
    const startOffset = pullOffsetRef.current;
    if (Math.abs(startOffset.x) < 0.1 && Math.abs(startOffset.y) < 0.1) {
      updatePullOffset({ x: 0, y: 0 });
      setPulling(false);
      return;
    }

    const startTime = performance.now();
    const duration = 240;
    const animateReturn = (time: number) => {
      const progress = clamp((time - startTime) / duration, 0, 1);
      const eased = 1 - (1 - progress) ** 3;
      updatePullOffset({
        x: startOffset.x * (1 - eased),
        y: startOffset.y * (1 - eased),
      });
      if (progress < 1) {
        returnFrame.current = window.requestAnimationFrame(animateReturn);
      } else {
        returnFrame.current = null;
        updatePullOffset({ x: 0, y: 0 });
      }
    };

    setPulling(false);
    returnFrame.current = window.requestAnimationFrame(animateReturn);
  }

  useEffect(() => () => {
    if (returnFrame.current !== null) window.cancelAnimationFrame(returnFrame.current);
  }, []);

  function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    cancelReturnAnimation();
    const bounds = event.currentTarget.getBoundingClientRect();
    pullStart.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      scaleX: CORD_VIEWBOX_WIDTH / bounds.width,
      scaleY: CORD_VIEWBOX_HEIGHT / bounds.height,
    };
    pointerDragged.current = false;
    suppressClick.current = false;
    updatePullOffset({ x: 0, y: 0 });
    setPulling(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const start = pullStart.current;
    if (!start || start.pointerId !== event.pointerId) return;

    const deltaX = (event.clientX - start.x) * start.scaleX;
    const deltaY = (event.clientY - start.y) * start.scaleY;
    if (Math.abs(deltaX) > 6 || Math.abs(deltaY) > 6) pointerDragged.current = true;
    updatePullOffset({
      x: clamp(deltaX, -7, 7),
      y: clamp(deltaY, -24, MAX_PULL_DISTANCE),
    });
  }

  function handlePointerUp(event: React.PointerEvent<HTMLButtonElement>) {
    const start = pullStart.current;
    if (!start || start.pointerId !== event.pointerId) return;
    pullStart.current = null;

    const deltaX = (event.clientX - start.x) * start.scaleX;
    const deltaY = (event.clientY - start.y) * start.scaleY;
    const dragged = pointerDragged.current || Math.abs(deltaX) > 6 || Math.abs(deltaY) > 6;
    pointerDragged.current = false;
    updatePullOffset({
      x: clamp(deltaX, -7, 7),
      y: clamp(deltaY, -24, MAX_PULL_DISTANCE),
    });
    setPulling(false);
    if (dragged) {
      suppressClick.current = true;
      window.setTimeout(() => { suppressClick.current = false; }, 0);
    }

    if (deltaY >= PULL_TRIGGER_DISTANCE) onStart();
    else returnCordToRest();
  }

  function cancelPull(event: React.PointerEvent<HTMLButtonElement>) {
    if (!pullStart.current || pullStart.current.pointerId !== event.pointerId) return;
    pullStart.current = null;
    pointerDragged.current = false;
    suppressClick.current = false;
    returnCordToRest();
  }

  function handleCordClick() {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    onStart();
  }

  return (
    <section className={`member-login-intro${transitioning ? ' is-transitioning' : ''}`} aria-label="Pembuka Member Area">
      <div className="member-login-intro-brand">
        <div className="member-login-intro-logo">
          <span className="flex w-fit shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-0.5 shadow-[0_5px_14px_rgba(29,94,219,0.1)]">
            <span className="relative isolate block h-12 w-auto overflow-hidden rounded-md sm:h-14">
              <img src={logoUrl} alt={`Logo ${siteName}`} className="block h-full w-auto rounded-md object-contain" />
            </span>
          </span>
        </div>
        <p className="mt-4 text-xs font-extrabold uppercase tracking-[0.2em] text-blue-100">Member Area</p>
        <h1 className="mt-2 text-2xl font-black text-white sm:text-3xl">Panggungmu menunggu</h1>
        <p className="member-login-intro-description mt-2 max-w-sm text-sm leading-relaxed text-blue-100">
          Tarik tali lampu untuk membuka ruang member {siteName}.
        </p>
      </div>

      <MemberLoginStageArt
        interactive
        pulling={pulling}
        transitioning={transitioning}
        pullOffsetX={pullOffset.x}
        pullOffsetY={pullOffset.y}
        pullProgress={pullProgress}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={cancelPull}
        onStart={handleCordClick}
      />

      <div className="member-login-intro-actions">
        <p className="text-sm font-bold text-white">Tarik tali atau ketuk untuk mulai</p>
        <button type="button" onClick={onSkip} disabled={transitioning} className="mt-3 rounded-full px-4 py-2 text-xs font-semibold text-blue-100 underline decoration-blue-200/50 underline-offset-4 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-wait disabled:opacity-70">
          Lewati animasi
        </button>
      </div>
    </section>
  );
}

function MemberLoginStageArt({
  interactive = false,
  pulling = false,
  transitioning = false,
  pullOffsetX = 0,
  pullOffsetY = 0,
  pullProgress = 0,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onStart,
}: {
  interactive?: boolean;
  pulling?: boolean;
  transitioning?: boolean;
  pullOffsetX?: number;
  pullOffsetY?: number;
  pullProgress?: number;
  onPointerDown?: React.PointerEventHandler<HTMLButtonElement>;
  onPointerMove?: React.PointerEventHandler<HTMLButtonElement>;
  onPointerUp?: React.PointerEventHandler<HTMLButtonElement>;
  onPointerCancel?: React.PointerEventHandler<HTMLButtonElement>;
  onStart?: () => void;
}) {
  const handleX = 28 + pullOffsetX;
  const handleY = 101 + pullOffsetY;
  const cordEndY = handleY - 10;
  const curve = 4 + Math.sin(pullProgress * Math.PI) * 10;
  const cordPath = `M16 0 C${16 + curve} ${cordEndY * 0.32}, ${handleX + curve} ${cordEndY * 0.72}, ${handleX} ${cordEndY}`;

  return (
    <div className="member-login-stage-art">
      <div aria-hidden="true">
        <div className="member-login-stage-beam" style={interactive ? { opacity: pullProgress * 0.86 } : undefined} />
        <div
          className="member-login-stage-floor"
          style={interactive ? {
            opacity: 0.2 + pullProgress * 0.72,
            boxShadow: `0 0 ${0.4 + pullProgress * 1.8}rem rgba(245, 158, 11, ${0.12 + pullProgress * 0.5})`,
          } : undefined}
        />
        <div
          className="member-login-lamp"
          style={interactive ? {
            filter: `brightness(${1 + pullProgress * 0.7})`,
            boxShadow: `0 0.4rem 1rem rgba(0, 0, 0, 0.5), 0 0 ${0.8 + pullProgress * 2.4}rem rgba(251, 191, 36, ${pullProgress * 0.8})`,
          } : undefined}
        >
          <span style={interactive ? {
            boxShadow: `0 0 ${0.6 + pullProgress * 1.8}rem rgba(255, 237, 153, ${0.3 + pullProgress * 0.65})`,
          } : undefined} />
        </div>
        <svg
          className="member-login-microphone"
          viewBox="0 0 180 230"
          fill="none"
          style={interactive ? {
            filter: `brightness(${0.42 + pullProgress * 0.58}) saturate(${0.45 + pullProgress * 0.45}) drop-shadow(0 0.6rem 1.2rem rgba(0, 0, 0, 0.5))`,
          } : undefined}
        >
          <ellipse cx="90" cy="214" rx="55" ry="9" fill="#071A38" fillOpacity=".75" />
          <ellipse cx="90" cy="210" rx="39" ry="6" fill="#60A5FA" />
          <path d="M90 204V94" stroke="#DBEAFE" strokeWidth="8" strokeLinecap="round" />
          <path d="M90 204V94" stroke="#2563EB" strokeWidth="3" strokeLinecap="round" />
          <rect x="73" y="31" width="34" height="66" rx="17" fill="#E0F2FE" stroke="#60A5FA" strokeWidth="4" />
          <path d="M78 48H102M78 57H102M78 66H102M78 75H102" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" />
          <path d="M68 64V78C68 90 78 100 90 100C102 100 112 90 112 78V64" stroke="#BFDBFE" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </div>
      {interactive && (
        <button
          type="button"
          className={`member-login-pull-cord${pulling ? ' is-pulling' : ''}`}
          aria-label="Tahan dan tarik tali lampu ke bawah untuk membuka form login"
          disabled={transitioning}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onLostPointerCapture={onPointerCancel}
          onClick={onStart}
        >
          <svg
            viewBox={`0 0 ${CORD_VIEWBOX_WIDTH} ${CORD_VIEWBOX_HEIGHT}`}
            fill="none"
            focusable="false"
            preserveAspectRatio="none"
            style={{
              filter: `brightness(${0.55 + pullProgress * 0.8}) saturate(${0.45 + pullProgress * 0.55}) drop-shadow(0 0 ${pullProgress * 0.65}rem rgba(251, 191, 36, ${pullProgress * 0.8}))`,
            }}
          >
            <path d={cordPath} stroke="#1E3A8A" strokeWidth="5" strokeLinecap="round" />
            <path d={cordPath} stroke="#BFDBFE" strokeWidth="2" strokeLinecap="round" />
            <circle cx={handleX} cy={handleY} r="10" fill="#1D4ED8" stroke="#DBEAFE" strokeWidth="4" />
            <circle cx={handleX} cy={handleY} r="3" fill="white" />
          </svg>
        </button>
      )}
    </div>
  );
}
