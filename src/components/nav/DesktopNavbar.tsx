import { useRef } from 'react';
import { Home, Mic, CalendarDays, Drama, CircleHelp, Menu, Store } from 'lucide-react';
import type { Router } from '@/lib/router';
import type { SiteSettings } from '@/lib/types';
import { getPublicMerchConfig } from '@/lib/merch';
import { SiteBrand } from '@/components/nav/SiteBrand';
import { SlidingTabIndicator } from '@/components/ui/SlidingTabIndicator';

const LINKS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/open-mic', label: 'Open Mic', icon: Mic },
  { to: '/event', label: 'Event', icon: CalendarDays },
  { to: '/komika', label: 'Komika', icon: Drama },
  { to: '/more', label: 'More', icon: Menu },
];

export function DesktopNavbar({ router, settings }: { router: Router; settings: SiteSettings }) {
  const navRef = useRef<HTMLDivElement>(null);
  const isActive = (to: string) =>
    to === '/' ? router.path === '/' : router.path.startsWith(to);
  const activeLink = LINKS.find((link) => isActive(link.to));
  const isGuideActive = router.path === '/panduan';
  const merchConfig = getPublicMerchConfig(settings);

  return (
    <header data-home-entrance="header" className="relative sticky top-0 z-40 overflow-hidden border-b border-blue-900/40 bg-blue-700/95 text-white shadow-[0_4px_20px_rgba(15,23,42,0.16)] backdrop-blur-md before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-gradient-to-r before:from-sky-300 before:via-white before:to-yellow-300">
      <div className="container-app flex h-16 items-center justify-between md:h-[4.5rem]">
        <SiteBrand settings={settings} onClick={() => router.navigate('/')} />

        <div ref={navRef} data-sliding-indicator-theme="desktop-navbar" role="navigation" aria-label="Navigasi utama" className="relative hidden items-center gap-1 rounded-2xl border border-white/20 bg-blue-800/50 p-1 md:flex">
          {activeLink && (
            <SlidingTabIndicator
              trackRef={navRef}
              activeId={activeLink.to}
              className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200/70"
            />
          )}
          {LINKS.map((l) => (
            <button
              key={l.to}
              onClick={() => router.navigate(l.to)}
              data-sliding-tab={l.to}
              aria-current={isActive(l.to) ? 'page' : undefined}
              className={`relative z-10 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors duration-200 ${
                isActive(l.to)
                  ? 'text-blue-700'
                  : 'text-blue-50 hover:bg-white/15 hover:text-white'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>

        <button onClick={() => router.navigate('/open-mic')} className="btn-primary hidden md:inline-flex !rounded-xl !px-4 !py-2.5">
          <Mic className="h-4 w-4" /> Daftar Open Mic
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {merchConfig && (
            <a
              href={merchConfig.shopUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-merch-store-trigger
              className="flex h-10 w-10 items-center justify-center rounded-full text-white transition hover:bg-white/15 hover:text-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              aria-label={`Buka toko Merch ${settings.site_name}`}
              title={`Toko Merch ${settings.site_name}`}
            >
              <Store className="h-5 w-5" />
            </a>
          )}
          <button
            onClick={() => router.navigate('/panduan')}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${isGuideActive ? 'bg-white text-blue-700 shadow-[0_2px_10px_rgba(15,23,42,0.22)] ring-2 ring-blue-200/80' : 'text-white hover:bg-white/15 hover:text-blue-100'}`}
            aria-label="Panduan dan FAQ"
            title="Panduan dan FAQ"
            aria-current={isGuideActive ? 'page' : undefined}
          >
            <CircleHelp className={`h-6 w-6 transition-transform duration-200 ${isGuideActive ? 'scale-110' : ''}`} />
          </button>
        </div>
      </div>
    </header>
  );
}
