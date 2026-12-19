import { useState } from 'react';
import { ChevronLeft, ChevronRight, ClipboardCheck, ClipboardList, House, Menu, Mic, UserRound } from 'lucide-react';
import type { Router } from '@/lib/router';
import { MemberNotificationBell } from '@/components/nav/MemberNotificationBell';
import { useMemberNotificationCounts } from '@/components/nav/member-notification-counts';
import { useAuth } from '@/lib/auth-context';
import type { SiteSettings } from '@/lib/types';

const LINKS = [
  { to: '/member', label: 'Home', icon: House },
  { to: '/member/open-mic', label: 'Open Mic', icon: Mic },
  { to: '/member/profile', label: 'Profile', icon: UserRound },
  { to: '/member/evaluations', label: 'Evaluasi', icon: ClipboardList },
  { to: '/member/more', label: 'More', icon: Menu },
];

export function MemberDesktopNav({ router, settings, sticky = true, compact = false }: { router: Router; settings: SiteSettings; sticky?: boolean; compact?: boolean }) {
  const [navCollapsed, setNavCollapsed] = useState(false);
  const { isEvaluator } = useAuth();
  const isEvaluatorRoute = router.path === '/evaluator' || router.path.startsWith('/evaluator/');
  const { openMic: openMicNotifications, evaluations: evaluationNotifications } = useMemberNotificationCounts();
  const links = isEvaluator ? [...LINKS.slice(0, 2), { to: '/evaluator', label: 'Evaluator', icon: ClipboardCheck }, ...LINKS.slice(2)] : LINKS;
  const isActive = (to: string) => {
    if (to === '/member') return router.path === '/member';
    if (to === '/member/more') return ['/member/more', '/member/help', '/member/roles', '/member/settings', '/member/time-queue'].some((path) => router.path === path || router.path.startsWith(`${path}/`));
    return router.path === to || router.path.startsWith(`${to}/`);
  };

  return (
    <header className={`${sticky ? 'sticky top-0' : 'relative'} z-40 overflow-visible border-b border-blue-800/60 bg-blue-700 shadow-[0_6px_24px_rgba(29,78,216,0.22)] before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-blue-300`}>
      <div className={`container-app flex items-center justify-between ${compact ? 'h-14 md:h-16' : 'h-16 md:h-[4.5rem]'}`}>
        <button onClick={() => router.navigate(isEvaluatorRoute ? '/evaluator' : '/member')} className="group flex min-w-0 items-center gap-2.5 sm:gap-3" aria-label={isEvaluatorRoute ? 'Evaluator Area' : 'Member Area'}>
          <span className="relative flex shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-50 to-white p-0.5 shadow-[0_5px_14px_rgba(29,94,219,0.1)] transition-transform duration-200 group-hover:scale-[1.03]">
            <span className="site-brand-logo-light-leak relative isolate block h-12 w-auto overflow-hidden rounded-md sm:h-14">
              <img src={settings.logo_url ?? '/assets/images/Logo%20Standupindo%20Cilegon%20Biru.png'} alt={settings.site_name} className="block h-full w-auto rounded-md object-contain" />
            </span>
          </span>
          <span className="flex min-w-0 flex-col text-left leading-tight">
            <span className={`${compact ? 'text-[12px] sm:text-[14px]' : 'text-[13px] sm:text-[15px]'} font-black tracking-[0.02em] text-white`}>{isEvaluatorRoute ? 'EVALUATOR' : 'MEMBER'} <span className="text-blue-100">AREA</span></span>
            <span className={`${compact ? 'text-[8px] sm:text-[9px]' : 'text-[9px] sm:text-[10px]'} mt-0.5 max-w-[12rem] truncate font-bold tracking-[0.12em] text-blue-100`}>{settings.site_short_name}</span>
          </span>
        </button>

        <nav className="hidden items-center gap-1 rounded-2xl border border-white/20 bg-blue-800/45 p-1 transition-[gap,padding] duration-300 ease-in-out motion-reduce:transition-none md:flex">
          {links.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.to);
            const notificationCount = item.to === '/member/open-mic'
              ? openMicNotifications
              : item.to === '/member/evaluations' ? evaluationNotifications : 0;
            return (
              <button
                key={item.to}
                type="button"
                onClick={() => router.navigate(item.to)}
                aria-label={navCollapsed ? item.label : undefined}
                title={navCollapsed ? item.label : undefined}
                className={`inline-flex items-center rounded-xl py-2 text-sm font-semibold transition-all duration-300 ease-in-out motion-reduce:transition-none ${
                  navCollapsed ? 'gap-0 px-3' : 'gap-2 px-3.5'
                } ${
                  active ? 'bg-white text-blue-700 shadow-sm' : 'text-blue-50 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="relative inline-flex">
                  <Icon className={`h-4 w-4 transition-transform duration-300 ease-in-out motion-reduce:transition-none ${navCollapsed ? 'translate-x-1' : ''}`} />
                  {notificationCount > 0 && <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold text-white">{notificationCount > 99 ? '99+' : notificationCount}</span>}
                </span>
                <span aria-hidden={navCollapsed} className={`overflow-hidden whitespace-nowrap transition-[max-width,opacity,transform] duration-200 ease-in-out motion-reduce:transition-none ${navCollapsed ? 'pointer-events-none max-w-0 -translate-x-1 opacity-0' : 'max-w-[8rem] translate-x-0 opacity-100'}`}>{item.label}</span>
              </button>
            );
          })}
          <button type="button" onClick={() => setNavCollapsed((collapsed) => !collapsed)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-blue-50 transition-colors duration-200 hover:bg-white/10 hover:text-white" aria-label={navCollapsed ? 'Buka navigasi' : 'Ciutkan navigasi'} title={navCollapsed ? 'Buka navigasi' : 'Ciutkan navigasi'} aria-expanded={!navCollapsed}>
            {navCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </nav>

        <div className="flex items-center gap-2">
          <MemberNotificationBell router={router} />
          <button type="button" onClick={() => router.navigate('/member/more')} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/40 bg-white/10 text-white shadow-sm transition hover:bg-white hover:text-blue-700 sm:h-10 sm:w-10 md:hidden" aria-label="Menu member"><Menu className="h-5 w-5" /></button>
        </div>
      </div>
    </header>
  );
}
