import { useEffect, useState } from 'react';
import { Handshake, ArrowRight } from 'lucide-react';
import type { Router } from '@/lib/router';
import type { PartnerCategory, PublicPartnerLogo, SiteSettings } from '@/lib/types';
import { PageHeader } from '@/components/PageHeader';
import { waLink } from '@/lib/format';
import { ImageLightbox } from '@/components/ui/ImageLightbox';
import { supabase } from '@/lib/supabase';
import { PartnerMarqueeCollection } from '@/components/ui/PartnerMarquee';

const TYPES = [
  'Sponsorship',
  'Brand Collaboration',
  'Event Collaboration',
  'Venue Partnership',
  'Media Partnership',
  'Community Partnership',
];

export function PartnershipPage({ router, settings }: { router: Router; settings: SiteSettings }) {
  const [logoLightbox, setLogoLightbox] = useState(false);
  const [partnersByCategory, setPartnersByCategory] = useState<Record<PartnerCategory, PublicPartnerLogo[]>>({ sponsor: [], support: [], media_partner: [] });
  const message = 'Halo Admin Standupindo Cilegon, saya ingin mengajukan kerja sama.';
  const logoSrc = settings.logo_url ?? '/assets/images/Logo-Standupindo-Cilegon-Biru.webp';

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from('partner_page_public')
        .select('id, name, logo_url, category, sort_order')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (error) {
        console.error('Gagal memuat partner halaman Kerja Sama.', error);
        return;
      }

      const grouped: Record<PartnerCategory, PublicPartnerLogo[]> = { sponsor: [], support: [], media_partner: [] };
      (data as PublicPartnerLogo[] | null)?.forEach((partner) => {
        grouped[partner.category].push(partner);
      });

      setPartnersByCategory(grouped);
    })();
  }, []);

  return (
    <div className="animate-fade-in">
      <PageHeader router={router} title="Kerja Sama" />
      <div className="container-app py-10">
        <div className="mx-auto max-w-2xl">
          <div data-scroll-reveal className="scroll-reveal overflow-hidden rounded-[30px] border border-slate-200 bg-[radial-gradient(circle_at_top,_rgba(251,191,36,0.14),_transparent_35%),linear-gradient(180deg,_#ffffff_0%,_#f8fbff_100%)] p-4 shadow-[0_18px_45px_rgba(15,23,42,0.06)] sm:p-6">
            <div className="rounded-[24px] border border-slate-200 bg-white/90 p-4 shadow-[0_10px_25px_rgba(15,23,42,0.04)] sm:p-5">
              <div className="flex items-center gap-4">
                <button onClick={() => setLogoLightbox(true)} aria-label="Lihat logo Standupindo Cilegon" className="group relative block shrink-0 transition-transform duration-200 hover:scale-[1.03]">
                  <img src={logoSrc} alt={`Logo ${settings.site_name}`} className="h-16 w-16 object-contain sm:h-[4.5rem] sm:w-[4.5rem]" />
                </button>

                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-blue-600">Partnership</p>
                  <h2 className="mt-1 text-xl font-black tracking-[-0.04em] text-slate-900 sm:text-2xl">
                    {settings.site_name}
                  </h2>
                </div>

                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-100 to-blue-50 text-blue-700 shadow-inner ring-1 ring-blue-100">
                  <Handshake className="h-5 w-5" />
                </div>
              </div>

              <div className="mt-5 rounded-[20px] bg-slate-50 p-4 sm:p-5">
                <h2 className="text-lg font-black tracking-[-0.03em] text-slate-900">
                  Mari berkolaborasi dengan komunitas kami.
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500 sm:text-base">
                  Kami terbuka untuk berbagai bentuk kerja sama yang positif dan saling menguntungkan. Hubungi kami untuk menjajaki peluang kolaborasi.
                </p>
              </div>

              <section aria-labelledby="partnership-types-heading" className="mt-6 rounded-[22px] border border-blue-100 bg-white p-3.5 shadow-[0_8px_22px_rgba(37,99,235,0.04)] sm:p-4">
                <h2 id="partnership-types-heading" className="text-center text-xs font-bold uppercase tracking-[0.18em] text-slate-700">Potensi Kerja Sama</h2>
                <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {TYPES.map((type) => (
                    <li key={type} className="flex min-h-10 items-center justify-center rounded-full border border-blue-100 bg-blue-50 px-3 py-2 text-center text-xs font-semibold leading-tight text-blue-700 sm:text-sm">
                      {type}
                    </li>
                  ))}
                </ul>
              </section>

              <div className="mt-8 mb-5 text-center">
                <h2 className="text-xl font-black tracking-[-0.03em] text-slate-900">Yang Pernah Mendukung</h2>
                <p className="mt-1 text-sm text-slate-500">Our Beloved Partner</p>
                <p className="mt-1 text-sm text-slate-500">Mereka yang turut mendukung komitmen kami.</p>
              </div>

              <div>
                <PartnerMarqueeCollection partnersByCategory={partnersByCategory} showCategoryLabels={false} />
              </div>

              <a href={waLink(settings.whatsapp_partnership || settings.whatsapp_admin, message)} target="_blank" rel="noopener noreferrer" className="btn-primary mt-8 w-full !py-3.5 text-base">
                Hubungi Kami <ArrowRight className="h-5 w-5" />
              </a>
            </div>
          </div>
        </div>
      </div>
      <ImageLightbox src={logoSrc} alt={`Logo ${settings.site_name}`} open={logoLightbox} onClose={() => setLogoLightbox(false)} closeAriaLabel="Tutup logo" />
    </div>
  );
}
