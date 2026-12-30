import type { SiteSettings } from '@/lib/types';

export function SiteBrand({ settings, onClick }: { settings: SiteSettings; onClick: () => void }) {
  const [brandFirst, ...brandRest] = settings.site_short_name.trim().split(/\s+/);
  const brandSecond = brandRest.join(' ');

  return (
    <button onClick={onClick} className="group flex min-w-0 items-center gap-2.5 sm:gap-3" aria-label={settings.site_name}>
      <span className="site-brand-logo-light-leak relative isolate block h-12 w-auto shrink-0 overflow-hidden transition-transform duration-200 group-hover:scale-[1.03] sm:h-14">
        <img src={settings.logo_url ?? '/assets/images/Logo-Standupindo-Cilegon-Biru.webp'} alt={settings.site_name} width={640} height={859} className="block h-full w-auto object-contain" />
      </span>
      <span className="flex min-w-0 max-w-[10rem] flex-col items-start text-left sm:max-w-[14rem]">
        <span className="site-brand-light-leak-text truncate text-[13px] font-black leading-tight tracking-[-0.025em] text-white sm:text-[15px]" data-light-leak={brandFirst || settings.site_short_name}>{brandFirst || settings.site_short_name}</span>
        {brandSecond && <span className="site-brand-light-leak-text mt-0.5 truncate text-[12px] font-black leading-tight tracking-[-0.025em] text-yellow-300 sm:text-[15px]" data-light-leak={brandSecond}>{brandSecond}</span>}
      </span>
    </button>
  );
}
