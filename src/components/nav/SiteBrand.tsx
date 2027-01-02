import { useLayoutEffect, useRef } from 'react';
import type { SiteSettings } from '@/lib/types';
import { LogoWithLightLeak } from '@/components/ui/LogoWithLightLeak';

export function SiteBrand({ settings, onClick }: { settings: SiteSettings; onClick: () => void }) {
  const brandRef = useRef<HTMLButtonElement>(null);
  const brandTextRef = useRef<HTMLSpanElement>(null);
  const [brandFirst, ...brandRest] = settings.site_short_name.trim().split(/\s+/);
  const brandSecond = brandRest.join(' ');
  const logoSrc = settings.logo_url?.trim() || '/assets/images/Logo-Standupindo-Cilegon-Biru.webp';

  useLayoutEffect(() => {
    const brand = brandRef.current;
    const logo = brand?.querySelector<HTMLElement>('.site-brand-logo-light-leak');
    const text = brandTextRef.current;
    if (!brand || !logo || !text) return;

    const updateSweepGeometry = () => {
      const brandBounds = brand.getBoundingClientRect();
      brand.style.setProperty('--brand-sweep-width', `${brandBounds.width}px`);
      logo.style.setProperty('--brand-sweep-offset', `${logo.getBoundingClientRect().left - brandBounds.left}px`);
      text.style.setProperty('--brand-sweep-offset', `${text.getBoundingClientRect().left - brandBounds.left}px`);
    };

    updateSweepGeometry();
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateSweepGeometry);
    resizeObserver?.observe(brand);
    resizeObserver?.observe(logo);
    resizeObserver?.observe(text);
    const logoImage = logo.querySelector('img');
    logoImage?.addEventListener('load', updateSweepGeometry);
    window.addEventListener('resize', updateSweepGeometry);

    return () => {
      resizeObserver?.disconnect();
      logoImage?.removeEventListener('load', updateSweepGeometry);
      window.removeEventListener('resize', updateSweepGeometry);
    };
  }, [brandFirst, brandSecond, logoSrc]);

  return (
    <button ref={brandRef} onClick={onClick} className="site-header-brand-light-sweep group flex min-w-0 items-center gap-2.5 sm:gap-3" aria-label={settings.site_name}>
      <LogoWithLightLeak
        src={logoSrc}
        alt={settings.site_name}
        className="site-brand-logo-light-leak relative isolate block h-12 w-auto shrink-0 overflow-hidden transition-transform duration-200 group-hover:scale-[1.03] sm:h-14"
      />
      <span ref={brandTextRef} className="flex min-w-0 max-w-[10rem] flex-col items-start text-left sm:max-w-[14rem]">
        <span className="site-brand-light-leak-text truncate text-sm font-black leading-tight tracking-[-0.025em] text-white sm:text-base" data-light-leak={brandFirst || settings.site_short_name}>{brandFirst || settings.site_short_name}</span>
        {brandSecond && <span className="site-brand-light-leak-text mt-0.5 truncate text-sm font-black leading-tight tracking-[-0.025em] text-yellow-300 sm:text-base" data-light-leak={brandSecond}>{brandSecond}</span>}
      </span>
    </button>
  );
}
