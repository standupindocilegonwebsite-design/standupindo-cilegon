import { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { LoginIntro, LoginStageArt } from '@/components/auth/LoginIntro';
import type { Router } from '@/lib/router';
import { useAuth } from '@/lib/auth-context';
import { useSiteSettings } from '@/lib/useSiteSettings';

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
        <LoginIntro
          logoUrl={settings.logo_url ?? '/assets/images/Logo%20Standupindo%20Cilegon%20Biru.png'}
          siteName={settings.site_name}
          areaName="Member Area"
          heading="Panggungmu menunggu"
          description={`Tarik tali lampu untuk membuka ruang member ${settings.site_name}.`}
          transitioning={loginPhase === 'revealing'}
          onStart={startLoginReveal}
          onSkip={() => setLoginPhase('login')}
        />
      ) : (
        <div className="member-login-login-layout">
          <aside className="member-login-login-stage" aria-hidden="true">
            <LoginStageArt />
          </aside>
          <div className="member-login-login-panel w-full max-w-md">
            <div className="member-login-login-heading">
              <img src="/assets/images/member-login-mascot.png?v=20261216" alt="" aria-hidden="true" className="member-login-mascot" draggable={false} />
              <div className="member-login-login-brand text-center">
                <span className="relative mx-auto flex w-fit shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-0.5 shadow-[0_5px_14px_rgba(29,94,219,0.1)]">
                  <span className="site-brand-logo-light-leak relative isolate block h-14 w-auto overflow-hidden rounded-md">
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
