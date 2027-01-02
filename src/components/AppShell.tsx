import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Router } from '@/lib/router';
import { DesktopNavbar } from './nav/DesktopNavbar';
import { MobileBottomNav } from './nav/MobileBottomNav';
import type { SiteSettings } from '@/lib/types';
import { MapPin, RefreshCw } from 'lucide-react';
import { waLink } from '@/lib/format';
import { WhatsAppIcon } from './ui/WhatsAppIcon';
import { SocialIconButton } from './ui/SocialIconButton';
import { LogoWithLightLeak } from './ui/LogoWithLightLeak';
import { AppCredit } from './AppCredit';
import { FollowInstagramPopup } from './FollowInstagramPopup';
import { UpcomingEventPopup } from './UpcomingEventPopup';
import { MerchBanner } from './MerchBanner';
import { getMerchBannerSignature, getPublicMerchConfig } from '@/lib/merch';

interface AppShellProps {
  router: Router;
  settings: SiteSettings;
  children: React.ReactNode;
}

const NAV = [
  { to: '/', label: 'Home' },
  { to: '/open-mic', label: 'Open Mic' },
  { to: '/event', label: 'Event' },
  { to: '/komika', label: 'Komika' },
  { to: '/more', label: 'More' },
];

const MERCH_DISMISSED_STORAGE_KEY = 'standupindo-merch-banner-dismissed';
const MERCH_BANNER_DELAY_MS = 17_000;
const MERCH_BANNER_VISIBLE_MS = 7_000;
const HOMEPAGE_ENTRANCE_SESSION_KEY = 'standupindo-homepage-entrance-played';
const PULL_REFRESHED_SESSION_KEY = 'standupindo-pull-refresh-completed';
const PULL_REFRESH_THRESHOLD = 58;

function readDismissedMerchSignature(): string {
  try {
    return window.localStorage.getItem(MERCH_DISMISSED_STORAGE_KEY) ?? '';
  } catch (error) {
    console.warn('Preferensi banner Merch tidak dapat dibaca dari browser.', error);
    return '';
  }
}

export function AppShell({ router, settings, children }: AppShellProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const homepageEntranceInitializedRef = useRef(false);
  const [homepageEntranceActive, setHomepageEntranceActive] = useState(false);
  const [homepageEntranceSeen, setHomepageEntranceSeen] = useState(false);
  const [dismissedMerchSignature, setDismissedMerchSignature] = useState(readDismissedMerchSignature);
  const [readyMerchSignature, setReadyMerchSignature] = useState('');
  const [timedOutMerchSignature, setTimedOutMerchSignature] = useState('');
  const [pullDistance, setPullDistance] = useState(0);
  const [pullRefreshState, setPullRefreshState] = useState<'idle' | 'pulling' | 'armed' | 'refreshing' | 'refreshed'>('idle');
  const pullRefreshTimerRef = useRef<number | null>(null);
  const pullRefreshStatusTimerRef = useRef<number | null>(null);
  const pullRefreshDistanceRef = useRef(0);
  const pullRefreshStartRef = useRef<{ x: number; y: number } | null>(null);
  const pullRefreshGestureRef = useRef(false);
  const pullRefreshArmedRef = useRef(false);
  const pullRefreshActiveRef = useRef(false);
  const year = new Date().getFullYear();
  const [footerBrandFirst, ...footerBrandRest] = settings.site_short_name.trim().split(/\s+/);
  const footerBrandSecond = footerBrandRest.join(' ');
  const logoSrc = settings.logo_url?.trim() || '/assets/images/Logo-Standupindo-Cilegon-Biru.webp';
  const isTicketAccessPage = router.path === '/tiket';
  const isEventDocumentationPage = /^\/event\/[^/]+\/dokumentasi$/.test(router.path);
  const isPublicMainPage = ['/', '/open-mic', '/event', '/komika', '/more'].includes(router.path);
  const isPublicDetailPage = /^\/(open-mic|event|komika)\/[^/]+$/.test(router.path);
  const isPublicNavyPage = isPublicMainPage || isPublicDetailPage;
  const merchBannerEligible = !isTicketAccessPage && !isEventDocumentationPage;
  const merchConfig = getPublicMerchConfig(settings);
  const merchSignature = merchConfig ? getMerchBannerSignature(merchConfig) : '';
  const showMerchBanner = Boolean(
    merchBannerEligible
    && merchConfig
    && dismissedMerchSignature !== merchSignature
    && readyMerchSignature === merchSignature
    && timedOutMerchSignature !== merchSignature,
  );

  useLayoutEffect(() => {
    if (router.path !== '/') {
      setHomepageEntranceActive(false);
      return;
    }
    if (homepageEntranceInitializedRef.current) return;
    homepageEntranceInitializedRef.current = true;

    let alreadyPlayed = false;
    try {
      alreadyPlayed = window.sessionStorage.getItem(HOMEPAGE_ENTRANCE_SESSION_KEY) === 'true';
      if (!alreadyPlayed) window.sessionStorage.setItem(HOMEPAGE_ENTRANCE_SESSION_KEY, 'true');
    } catch (error) {
      console.warn('Status animasi entrance Home tidak dapat disimpan di sesi browser.', error);
    }

    setHomepageEntranceSeen(true);
    setHomepageEntranceActive(!alreadyPlayed);
  }, [router.path]);

  useEffect(() => {
    if (!merchSignature || !merchBannerEligible || dismissedMerchSignature === merchSignature || timedOutMerchSignature === merchSignature) return;
    const timer = window.setTimeout(() => setReadyMerchSignature(merchSignature), MERCH_BANNER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [dismissedMerchSignature, merchBannerEligible, merchSignature, timedOutMerchSignature]);

  useEffect(() => {
    if (isTicketAccessPage || isEventDocumentationPage) return;
    if (!window.matchMedia('(max-width: 767px) and (pointer: coarse)').matches) return;

    let restoredRefresh = false;
    try {
      restoredRefresh = window.sessionStorage.getItem(PULL_REFRESHED_SESSION_KEY) === 'true';
      if (restoredRefresh) window.sessionStorage.removeItem(PULL_REFRESHED_SESSION_KEY);
    } catch (error) {
      console.warn('Status pull-to-refresh tidak dapat dibaca dari sesi browser.', error);
    }

    if (restoredRefresh) {
      setPullRefreshState('refreshed');
      pullRefreshStatusTimerRef.current = window.setTimeout(() => {
        setPullRefreshState('idle');
        pullRefreshStatusTimerRef.current = null;
      }, 1800);
    }

    const resetPull = () => {
      pullRefreshStartRef.current = null;
      pullRefreshGestureRef.current = false;
      pullRefreshArmedRef.current = false;
      pullRefreshDistanceRef.current = 0;
      setPullDistance(0);
      setPullRefreshState('idle');
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (pullRefreshActiveRef.current || event.touches.length !== 1 || window.scrollY > 0) return;
      const target = event.target;
      if (!(target instanceof Element) || target.closest('input, textarea, select, button, a, [contenteditable="true"], [data-no-pull-refresh], .overflow-x-auto, .overflow-y-auto, .overflow-y-scroll')) return;

      pullRefreshStartRef.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
      pullRefreshGestureRef.current = false;
      pullRefreshArmedRef.current = false;
      pullRefreshDistanceRef.current = 0;
    };

    const handleTouchMove = (event: TouchEvent) => {
      const start = pullRefreshStartRef.current;
      if (!start || pullRefreshActiveRef.current || event.touches.length !== 1 || window.scrollY > 0) return;

      const touch = event.touches[0];
      const deltaY = touch.clientY - start.y;
      const deltaX = touch.clientX - start.x;
      if (deltaY <= 0 || Math.abs(deltaX) > deltaY) return;

      event.preventDefault();
      pullRefreshGestureRef.current = true;
      const nextDistance = Math.min(deltaY * 0.58, 78);
      pullRefreshDistanceRef.current = nextDistance;
      setPullDistance(nextDistance);

      const isArmed = nextDistance >= PULL_REFRESH_THRESHOLD;
      setPullRefreshState(isArmed ? 'armed' : 'pulling');
      if (isArmed && !pullRefreshArmedRef.current) {
        pullRefreshArmedRef.current = true;
        if (typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(12);
          } catch (error) {
            console.warn('Haptic pull-to-refresh tidak tersedia di perangkat ini.', error);
          }
        }
      } else if (!isArmed) {
        pullRefreshArmedRef.current = false;
      }
    };

    const handleTouchEnd = () => {
      if (!pullRefreshGestureRef.current) {
        pullRefreshStartRef.current = null;
        return;
      }
      pullRefreshStartRef.current = null;
      pullRefreshGestureRef.current = false;

      if (pullRefreshDistanceRef.current < PULL_REFRESH_THRESHOLD) {
        resetPull();
        return;
      }

      pullRefreshActiveRef.current = true;
      pullRefreshDistanceRef.current = PULL_REFRESH_THRESHOLD;
      setPullDistance(PULL_REFRESH_THRESHOLD);
      setPullRefreshState('refreshing');
      try {
        window.sessionStorage.setItem(PULL_REFRESHED_SESSION_KEY, 'true');
      } catch (error) {
        console.warn('Status pull-to-refresh tidak dapat disimpan ke sesi browser.', error);
      }
      pullRefreshTimerRef.current = window.setTimeout(() => window.location.reload(), 450);
    };

    const handleTouchCancel = () => resetPull();

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchCancel, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchCancel);
      if (pullRefreshTimerRef.current !== null) {
        window.clearTimeout(pullRefreshTimerRef.current);
        pullRefreshTimerRef.current = null;
        pullRefreshActiveRef.current = false;
        try {
          window.sessionStorage.removeItem(PULL_REFRESHED_SESSION_KEY);
        } catch (error) {
          console.warn('Status pull-to-refresh tidak dapat dibersihkan dari sesi browser.', error);
        }
      }
      if (pullRefreshStatusTimerRef.current !== null) {
        window.clearTimeout(pullRefreshStatusTimerRef.current);
        pullRefreshStatusTimerRef.current = null;
        setPullRefreshState('idle');
      }
    };
  }, [isEventDocumentationPage, isTicketAccessPage]);

  function dismissMerchBanner() {
    try {
      window.localStorage.setItem(MERCH_DISMISSED_STORAGE_KEY, merchSignature);
    } catch (error) {
      console.warn('Preferensi banner Merch tidak dapat disimpan di browser.', error);
    }
    setDismissedMerchSignature(merchSignature);
  }

  useEffect(() => {
    const root = shellRef.current;
    if (!root) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let observer: IntersectionObserver | null = null;

    if (!reducedMotion && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer?.unobserve(entry.target);
        });
      }, { threshold: 0, rootMargin: '0px 0px -8% 0px' });
    }

    const scanTargets = () => {
      const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-scroll-reveal]'));
      targets.forEach((target) => {
        if (reducedMotion || !observer) {
          target.classList.add('is-visible');
        } else if (!target.classList.contains('is-visible')) {
          observer.observe(target);
        }
      });
    };

    scanTargets();
    const mutations = new MutationObserver(scanTargets);
    mutations.observe(root, { childList: true, subtree: true });

    return () => {
      mutations.disconnect();
      observer?.disconnect();
    };
  }, [router.path]);

  return (
    <div
      ref={shellRef}
      data-home-entrance-active={homepageEntranceActive ? 'true' : undefined}
      data-home-entrance-seen={homepageEntranceSeen ? 'true' : undefined}
      className={`flex min-h-screen flex-col ${isTicketAccessPage ? 'bg-slate-200' : isEventDocumentationPage ? 'bg-[#030712]' : isPublicNavyPage ? 'public-navy-background' : 'bg-slate-50'}`}
    >
      {!isTicketAccessPage && !isEventDocumentationPage && <DesktopNavbar router={router} settings={settings} />}
      {showMerchBanner && merchConfig && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-[35] md:top-[4.5rem]">
          <div className="container-app pointer-events-auto pt-2 sm:pt-3">
            <MerchBanner
              {...merchConfig}
              autoDismissAfterMs={MERCH_BANNER_VISIBLE_MS}
              onDismiss={dismissMerchBanner}
              onAutoDismiss={() => setTimedOutMerchSignature(merchSignature)}
            />
          </div>
        </div>
      )}

      <main
        className={`flex-1 ${isPublicNavyPage ? 'text-slate-100' : ''}`}
        style={{
          transform: pullDistance > 0 ? `translateY(${pullDistance}px)` : undefined,
          transition: pullRefreshState === 'pulling' || pullRefreshState === 'armed' ? 'none' : 'transform 180ms ease-out',
        }}
      >
        {children}
      </main>
      {pullRefreshState !== 'idle' && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed left-1/2 z-30 -translate-x-1/2"
          style={{
            top: '4rem',
            opacity: pullRefreshState === 'refreshed' ? 1 : Math.min(pullDistance / 18, 1),
            transform: `translate(-50%, ${pullDistance / 2}px)`,
          }}
        >
          <div className="flex items-center gap-2 rounded-full border border-blue-100 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-lg">
            <RefreshCw
              aria-hidden="true"
              className={`h-4 w-4 text-blue-600 ${pullRefreshState === 'refreshing' ? 'animate-spin' : ''}`}
              style={pullRefreshState === 'refreshing' ? undefined : { transform: `rotate(${pullDistance * 5}deg)` }}
            />
            <span>
              {pullRefreshState === 'armed' ? 'Lepas untuk memperbarui' :
                pullRefreshState === 'refreshing' ? 'Memperbarui...' :
                  pullRefreshState === 'refreshed' ? 'Berhasil diperbarui' : 'Tarik untuk memperbarui'}
            </span>
          </div>
        </div>
      )}

      {/* Footer (desktop + mobile compact) */}
      {!isTicketAccessPage && !isEventDocumentationPage && <footer className="border-t border-slate-200 bg-white pb-safe-nav md:pb-0">
        <div className="container-app pb-0 pt-6 md:py-6">
          <div className="grid gap-5 md:grid-cols-4 md:gap-6">
            <div className="md:col-span-2">
              <div className="flex items-center gap-2.5">
                <LogoWithLightLeak
                  src={logoSrc}
                  alt={settings.site_name}
                  className="site-brand-logo-light-leak relative isolate block h-12 w-auto shrink-0 overflow-hidden sm:h-14"
                />
                <span className="max-w-[14rem] truncate text-sm font-extrabold leading-tight tracking-tight text-slate-900">
                  <span className="sm:hidden">
                    <span className="block">{footerBrandFirst || settings.site_short_name}</span>
                    {footerBrandSecond && <span className="mt-0.5 block text-yellow-600">{footerBrandSecond}</span>}
                  </span>
                  <span className="hidden sm:inline">{settings.site_short_name}</span>
                </span>
              </div>
              <p className="mt-2 max-w-xl text-sm font-semibold leading-6 text-slate-700">{settings.footer_description?.trim() || settings.short_description}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <SocialIconButton instagram={settings.instagram_url} tiktok={settings.tiktok_url} youtube={settings.youtube_url} size="md" />
                <a href={waLink(settings.whatsapp_admin)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-[#25D366] transition hover:bg-[#25D366] hover:text-white">
                  <WhatsAppIcon className="h-4 w-4" />
                </a>
                {settings.affiliation_name && settings.affiliation_website && settings.affiliation_logo_url && (
                  <div className="ml-2 flex items-center gap-2.5">
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">Bagian Dari</span>
                    <a href={settings.affiliation_website} target="_blank" rel="noopener noreferrer" aria-label={`Kunjungi ${settings.affiliation_name}`} className="flex h-14 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 transition hover:border-blue-100 hover:bg-white hover:shadow-sm">
                      <img src={settings.affiliation_logo_url} alt={settings.affiliation_name} width={settings.affiliation_logo_url === '/assets/images/image.png' ? 440 : undefined} height={settings.affiliation_logo_url === '/assets/images/image.png' ? 293 : undefined} loading="lazy" className="h-11 w-auto max-w-[220px] object-contain" />
                    </a>
                  </div>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Navigasi</h3>
              <ul className="mt-2 space-y-1">
                {NAV.map((n) => (
                  <li key={n.to}>
                    <button onClick={() => router.navigate(n.to)} className="text-sm text-slate-600 transition hover:text-blue-700">
                      {n.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Kontak</h3>
              <ul className="mt-2 space-y-1 text-sm text-slate-600">
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <span>{settings.address}</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-3 text-center text-xs text-slate-400">
            &copy; {year} {settings.site_name}.
          </div>
          <AppCredit className="mt-2" />
        </div>
      </footer>}

      {!isTicketAccessPage && !isEventDocumentationPage && <MobileBottomNav router={router} />}
      {!isEventDocumentationPage && <UpcomingEventPopup router={router} />}
      {!isEventDocumentationPage && <FollowInstagramPopup router={router} settings={settings} />}
    </div>
  );
}
