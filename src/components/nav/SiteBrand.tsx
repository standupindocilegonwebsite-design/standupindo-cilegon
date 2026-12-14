import type { SiteSettings } from '@/lib/types';

export function SiteBrand({ settings, onClick }: { settings: SiteSettings; onClick: () => void }) {
  const [brandFirst, ...brandRest] = settings.site_short_name.trim().split(/\s+/);
  const brandSecond = brandRest.join(' ');

  return (
    <button onClick={onClick} className="group flex min-w-0 items-center gap-2.5 sm:gap-3" aria-label={settings.site_name}>
      <span className="relative flex shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-50 to-white p-0.5 shadow-[0_5px_14px_rgba(29,94,219,0.1)] transition-transform duration-200 group-hover:scale-[1.03]">
        <span className="site-brand-logo-light-leak relative isolate block h-12 w-auto overflow-hidden rounded-md sm:h-14">
          <img src={settings.logo_url ?? '/assets/images/Logo%20Standupindo%20Cilegon%20Biru.png'} alt={settings.site_name} width={640} height={859} className="block h-full w-auto rounded-md object-contain" />
        </span>
      </span>
      <span className="site-brand-light-leak-text hidden max-w-[18rem] truncate text-[15px] font-black tracking-[-0.02em] text-white sm:inline" data-light-leak={settings.site_short_name}>{settings.site_short_name}</span>
      <span className="site-brand-light-leak-text flex max-w-[10rem] flex-col truncate text-left text-[13px] font-black leading-tight tracking-[-0.025em] text-white sm:hidden" data-light-leak={settings.site_short_name}>
        <span className="truncate">{brandFirst || settings.site_short_name}</span>
        {brandSecond && <span className="mt-0.5 truncate text-[13px] leading-tight tracking-[-0.025em] text-yellow-300">{brandSecond}</span>}
      </span>
    </button>
  );
}
