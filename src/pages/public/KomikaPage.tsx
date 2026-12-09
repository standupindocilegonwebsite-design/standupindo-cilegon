import { useEffect, useState, useMemo } from 'react';
import { Search } from 'lucide-react';
import { useRestoreScrollPosition, type Router } from '@/lib/router';
import type { Komika } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { KomikaCard } from '@/components/cards/KomikaCard';
import { PageHeader } from '@/components/PageHeader';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { normalizeSpecialties } from '@/lib/format';
import { useSiteSettings } from '@/lib/useSiteSettings';

export function KomikaPage({ router }: { router: Router }) {
  const { settings, loading: settingsLoading } = useSiteSettings();
  const [loading, setLoading] = useState(true);
  const [komika, setKomika] = useState<Komika[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('komika').select('id, full_name, stage_name, slug, photo, photo_card, bio, instagram_url, tiktok_url, youtube_url, specialties, featured_order, status, published, created_at, updated_at').eq('published', true).eq('status', 'active');
      const komikaList = (data as Komika[]) ?? [];
      setKomika(komikaList);
      setLoading(false);
    })();
  }, []);

  useRestoreScrollPosition(router, !loading);

  const orderedKomika = useMemo(() => {
    const list = [...komika];
    if (settings.public_komika_sort_order === 'random') {
      for (let index = list.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [list[index], list[randomIndex]] = [list[randomIndex], list[index]];
      }
      return list;
    }
    return list.sort((first, second) => first.stage_name.localeCompare(second.stage_name, 'id', { sensitivity: 'base' }));
  }, [komika, settings.public_komika_sort_order]);

  const filtered = useMemo(() => orderedKomika.filter((k) => {
    const specialties = normalizeSpecialties(k.specialties);
    return !search || k.stage_name.toLowerCase().includes(search.toLowerCase()) || specialties.some((s) => s.toLowerCase().includes(search.toLowerCase()));
  }), [orderedKomika, search]);

  return (
    <div className="komika-page">
      <PageHeader router={router} title="Komika" subtitle="Kenali komika dan talent Standupindo Cilegon." />

      <div className="container-app py-8 space-y-6">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari komika..." className="input-field !pl-11" aria-label="Cari komika" />
        </div>

        {loading || settingsLoading ? (
          <div className="grid gap-5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"><LoadingSkeleton count={8} /></div>
        ) : filtered.length === 0 ? (
          <EmptyState title="Belum ada komika yang ditemukan." />
        ) : (
          <div className="grid gap-5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
            {filtered.map((k, index) => (
              <div key={k.id} data-scroll-reveal className="scroll-reveal komika-card-reveal" style={{ transitionDelay: `${(index % 4) * 55}ms` }}>
                <KomikaCard komika={k} router={router} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
