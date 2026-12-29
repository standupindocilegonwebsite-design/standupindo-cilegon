import { formatDate, getOpenMicNumbers, getOpenMicStatus } from '@/lib/format';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Check, CheckCircle2, ChevronDown, Clock, Info, Instagram, Mic, Search, Send, Ticket, ArrowRight, Drama } from 'lucide-react';
import { scrollToInstantly, type Router } from '@/lib/router';
import type { Komika, OpenMic, OpenMicHost, OpenMicRegistration } from '@/lib/types';
import { supabase } from '@/lib/supabase';
import { PageHeader } from '@/components/PageHeader';
import { OpenMicPosterPlaceholder } from '@/components/cards/OpenMicPosterPlaceholder';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LocationMapPanel } from '@/components/ui/LocationMapPanel';
import { LocationLink } from '@/components/ui/LocationLink';
import { ImageLightbox } from '@/components/ui/ImageLightbox';
import { ShareButton } from '@/components/ui/ShareButton';
import { Modal } from '@/components/ui/Modal';
import { NoSmokeAreaNotice } from '@/components/ui/NoSmokeAreaNotice';
import { ShareLineupModal } from '@/components/open-mic/ShareLineupModal';
import { useSiteSettings } from '@/lib/useSiteSettings';
import { createEventStructuredData, seoDescription, setPageMetadata } from '@/lib/seo';
import { useAuth } from '@/lib/auth-context';

interface Props {
  router: Router;
  slug: string;
  showFloatingRegister?: boolean;
  isMemberArea?: boolean;
}

type OpenMicLineupRegistration = OpenMicRegistration & {
  komika?: Pick<Komika, 'slug' | 'status' | 'published'> | Pick<Komika, 'slug' | 'status' | 'published'>[] | null;
};

type OpenMicHostRecord = OpenMicHost & {
  komika?: Pick<Komika, 'stage_name' | 'slug' | 'status' | 'published' | 'instagram_url'> | Pick<Komika, 'stage_name' | 'slug' | 'status' | 'published' | 'instagram_url'>[] | null;
};

type PublicOpenMicDetail = Pick<OpenMic, 'id' | 'title' | 'slug' | 'poster' | 'date' | 'time' | 'venue' | 'location' | 'maps_url' | 'description' | 'capacity' | 'status' | 'registration_status' | 'published' | 'created_at' | 'updated_at'>;
type PublicOpenMicNumber = Pick<OpenMic, 'id' | 'date' | 'created_at'>;

export function OpenMicDetailPage({ router, slug, showFloatingRegister = false, isMemberArea = false }: Props) {
  const { settings } = useSiteSettings();
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [mic, setMic] = useState<PublicOpenMicDetail | null>(null);
  const [targetRegistration, setTargetRegistration] = useState<{ id: string; registration_id: string; status: string } | null>(null);
  const [targetRegistrationUnavailable, setTargetRegistrationUnavailable] = useState(false);
  const [confirmed, setConfirmed] = useState<OpenMicLineupRegistration[]>([]);
  const [hosts, setHosts] = useState<OpenMicHostRecord[]>([]);
  const [numberedMics, setNumberedMics] = useState<PublicOpenMicNumber[]>([]);
  const [lightbox, setLightbox] = useState(false);
  const [completedPosterTouchActive, setCompletedPosterTouchActive] = useState(false);
  const completedPosterTouchRef = useRef(false);
  const [copied, setCopied] = useState(false);
  const [posterShareFile, setPosterShareFile] = useState<{ posterUrl: string; slug: string; file: File } | null>(null);
  const posterShareFileRequest = useRef<{ posterUrl: string; slug: string; promise: Promise<File | null>; controller: AbortController } | null>(null);
  const [shareLineupOpen, setShareLineupOpen] = useState(false);
  const [lineupInfoOpen, setLineupInfoOpen] = useState(false);
  const [stageInfoExpanded, setStageInfoExpanded] = useState(false);
  const [lineupSearch, setLineupSearch] = useState('');
  const notificationRegistrationId = router.query.get('notificationRegistrationId');
  const hostLineup = useMemo(() => hosts.map((host) => {
    const member = Array.isArray(host.komika) ? host.komika[0] : host.komika;
    const registration = confirmed.find((item) => item.komika_id === host.komika_id);
    return {
      host,
      member,
      registration,
      stageName: member?.stage_name ?? host.stage_name,
      community: registration?.community?.trim() || 'Standupindo Cilegon',
      instagram: registration?.instagram?.trim() || member?.instagram_url,
    };
  }), [confirmed, hosts]);
  const shareHosts = useMemo(() => hostLineup.map(({ host, stageName, community, instagram }) => ({
    id: host.id,
    komika_id: host.komika_id,
    stage_name: stageName,
    community,
    instagram: instagram ?? null,
  })), [hostLineup]);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from('open_mics')
        .select('id, title, slug, poster, date, time, venue, location, maps_url, description, capacity, status, registration_status, published, created_at, updated_at')
        .eq('slug', slug)
        .eq('published', true)
        .maybeSingle();
      if (error) console.error('Failed to load public Open Mic detail by slug', error);
      let m = data as PublicOpenMicDetail | null;
      if (!m && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug)) {
        const { data: micById, error: idError } = await supabase.from('open_mics')
          .select('id, title, slug, poster, date, time, venue, location, maps_url, description, capacity, status, registration_status, published, created_at, updated_at')
          .eq('id', slug)
          .eq('published', true)
          .maybeSingle();
        if (idError) console.error('Failed to load public Open Mic detail by ID', idError);
        m = micById as PublicOpenMicDetail | null;
      }
      setMic(m);

      if (m) {
        const isArchive = getOpenMicStatus(m.status, m.date) === 'completed';
        const [regRes, hostRes, allMicsRes] = await Promise.all([
          publicLineupQuery(m.id, isArchive),
          publicHostsQuery(m.id),
          supabase.from('open_mics').select('id, date, created_at').eq('published', true),
        ]);

        const regs = (regRes.data as OpenMicLineupRegistration[]) ?? [];
        setConfirmed(regs);
        if (hostRes.error) {
          console.error('Failed to load public Open Mic hosts', hostRes.error);
          setHosts([]);
        } else {
          setHosts((hostRes.data as OpenMicHostRecord[]) ?? []);
        }

        setNumberedMics((allMicsRes.data as PublicOpenMicNumber[]) ?? [m]);
        if (isMemberArea && notificationRegistrationId) {
          const { data: memberRegistration, error: memberRegistrationError } = await supabase
            .from('open_mic_registrations')
            .select('id, registration_id, status')
            .eq('id', notificationRegistrationId)
            .eq('open_mic_id', m.id)
            .maybeSingle();
          if (memberRegistrationError) {
            console.error('Failed to load linked member Open Mic registration', memberRegistrationError);
            setTargetRegistrationUnavailable(true);
          } else if (memberRegistration) {
            setTargetRegistration(memberRegistration);
            setTargetRegistrationUnavailable(false);
          } else {
            setTargetRegistrationUnavailable(true);
          }
        } else {
          setTargetRegistration(null);
          setTargetRegistrationUnavailable(false);
        }

        setPageMetadata({
          path: `/open-mic/${encodeURIComponent(m.slug || m.id)}`,
          title: `${m.title} | Open Mic Cilegon | Standupindo Cilegon`,
          description: seoDescription(m.description, `${m.title}, panggung open mic di ${m.venue}, Cilegon. Lihat jadwal, informasi, dan pendaftaran bersama Standupindo Cilegon.`),
          image: m.poster,
          structuredData: createEventStructuredData({
            path: `/open-mic/${encodeURIComponent(m.slug || m.id)}`,
            title: m.title,
            description: seoDescription(m.description, `${m.title}, panggung open mic di ${m.venue}, Cilegon. Informasi resmi dari Standupindo Cilegon.`),
            image: m.poster,
            date: m.date,
            time: m.time,
            venue: m.venue,
            location: m.location,
            status: getOpenMicStatus(m.status, m.date),
          }),
          breadcrumbs: [
            { name: 'Beranda', path: '/' },
            { name: 'Open Mic', path: '/open-mic' },
            { name: m.title, path: `/open-mic/${encodeURIComponent(m.slug || m.id)}` },
          ],
        });
      }
      setLoading(false);
    })();
  }, [isMemberArea, notificationRegistrationId, slug, user?.id]);

  useEffect(() => () => {
    posterShareFileRequest.current?.controller.abort();
  }, [mic?.poster, mic?.slug]);

  async function preparePosterShareFile(): Promise<File | null> {
    const posterUrl = mic?.poster;
    const openMicSlug = mic?.slug;
    if (!posterUrl || !openMicSlug || getOpenMicStatus(mic.status, mic.date) === 'completed' || typeof navigator === 'undefined' || typeof navigator.canShare !== 'function') return null;
    const cachedPosterFile = posterShareFile;
    if (cachedPosterFile && cachedPosterFile.posterUrl === posterUrl && cachedPosterFile.slug === openMicSlug) return cachedPosterFile.file;
    if (posterShareFileRequest.current?.posterUrl === posterUrl && posterShareFileRequest.current.slug === openMicSlug) return posterShareFileRequest.current.promise;

    const requestInfo = { posterUrl, slug: openMicSlug, promise: Promise.resolve<File | null>(null), controller: new AbortController() };
    const request = (async () => {
      try {
        const response = await fetch(posterUrl, { signal: requestInfo.controller.signal });
        if (!response.ok) throw new Error(`Gagal mengambil poster Open Mic (${response.status}).`);
        const posterBlob = await response.blob();
        if (!posterBlob.type.startsWith('image/')) throw new Error('Poster Open Mic bukan file gambar yang dapat dibagikan.');

        const extension = posterBlob.type === 'image/png' ? 'png' : posterBlob.type === 'image/webp' ? 'webp' : 'jpg';
        const candidate = new File([posterBlob], `${openMicSlug}-poster.${extension}`, { type: posterBlob.type });
        if (!navigator.canShare({ files: [candidate] })) return null;
        setPosterShareFile({ posterUrl, slug: openMicSlug, file: candidate });
        return candidate;
      } catch (error) {
        if ((error as DOMException)?.name !== 'AbortError') console.error('Gagal menyiapkan poster Open Mic untuk dibagikan.', error);
        return null;
      } finally {
        if (posterShareFileRequest.current === requestInfo) posterShareFileRequest.current = null;
      }
    })();
    requestInfo.promise = request;
    posterShareFileRequest.current = requestInfo;
    return request;
  }

  useEffect(() => {
    if (!mic) return;
    const channel = supabase.channel(`lineup-${mic.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'open_mic_registrations', filter: `open_mic_id=eq.${mic.id}` }, async () => {
        const { data } = await publicLineupQuery(mic.id, getOpenMicStatus(mic.status, mic.date) === 'completed');
        setConfirmed((data as OpenMicLineupRegistration[]) ?? []);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'open_mic_registrations', filter: `open_mic_id=eq.${mic.id}` }, async () => {
        const { data } = await publicLineupQuery(mic.id, getOpenMicStatus(mic.status, mic.date) === 'completed');
        setConfirmed((data as OpenMicLineupRegistration[]) ?? []);
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'open_mic_registrations', filter: `open_mic_id=eq.${mic.id}` }, async () => {
        const { data } = await publicLineupQuery(mic.id, getOpenMicStatus(mic.status, mic.date) === 'completed');
        setConfirmed((data as OpenMicLineupRegistration[]) ?? []);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'open_mic_hosts', filter: `open_mic_id=eq.${mic.id}` }, async () => {
        const { data, error } = await publicHostsQuery(mic.id);
        if (error) {
          console.error('Failed to refresh public Open Mic hosts', error);
          return;
        }
        setHosts((data as OpenMicHostRecord[]) ?? []);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [mic]);

  useEffect(() => {
    if (loading || window.location.hash !== '#lineup') return undefined;
    const target = document.getElementById('lineup');
    if (!target) return undefined;

    const targetStyle = window.getComputedStyle(target);
    const scrollMarginTop = Number.parseFloat(targetStyle.scrollMarginTop) || 0;
    const targetTop = Math.max(0, window.scrollY + target.getBoundingClientRect().top - scrollMarginTop);
    const startTop = window.scrollY;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || Math.abs(targetTop - startTop) < 2) {
      scrollToInstantly(targetTop);
      return undefined;
    }

    const root = document.documentElement;
    const previousBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    const duration = 900;
    const startedAt = performance.now();
    let frame = 0;
    let cancelledByUser = false;
    const cancelForUserInput = () => {
      cancelledByUser = true;
      root.style.scrollBehavior = previousBehavior;
    };
    window.addEventListener('wheel', cancelForUserInput, { passive: true });
    window.addEventListener('touchstart', cancelForUserInput, { passive: true });

    const animateScroll = (now: number) => {
      if (cancelledByUser) return;
      const progress = Math.min((now - startedAt) / duration, 1);
      const easedProgress = 1 - (1 - progress) ** 3;
      window.scrollTo(0, startTop + (targetTop - startTop) * easedProgress);
      if (progress < 1) {
        frame = window.requestAnimationFrame(animateScroll);
      } else {
        root.style.scrollBehavior = previousBehavior;
      }
    };
    frame = window.requestAnimationFrame(animateScroll);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('wheel', cancelForUserInput);
      window.removeEventListener('touchstart', cancelForUserInput);
      root.style.scrollBehavior = previousBehavior;
    };
  }, [loading]);

  if (loading) {
    return (
      <div className="animate-fade-in">
        <PageHeader router={router} />
        <div className="container-app py-8"><LoadingSkeleton count={1} /></div>
      </div>
    );
  }

  if (!mic) {
    return (
      <div className="animate-fade-in">
        <PageHeader router={router} title="Open Mic tidak ditemukan" />
        <div className="container-app py-8">
          <EmptyState title="Open Mic tidak ditemukan" description="Mungkin halaman telah dihapus atau belum dipublikasikan." />
        </div>
      </div>
    );
  }

  const filled = confirmed.length;
  const total = mic.capacity;
  const isFull = filled >= total;
  const currentStatus = getOpenMicStatus(mic.status, mic.date);
  const closed = mic.registration_status === 'closed' || currentStatus !== 'upcoming';
  const registrationStatus = currentStatus === 'upcoming' && mic.registration_status === 'open' ? 'open' : 'closed';
  const pageUrl = `${window.location.origin}/open-mic/${mic.slug || mic.id}`;
  const hostText = hosts.map((host) => {
    const member = Array.isArray(host.komika) ? host.komika[0] : host.komika;
    return member?.stage_name ?? host.stage_name;
  }).join(', ') || 'Belum ada MC yang ditetapkan.';
  const lineupText = confirmed.map((r) => {
    const community = r.community?.trim();
    return `• ${r.stage_name}${community ? ` (${community})` : ''}`;
  }).join('\n');
  const shareTitle = `${mic.title} — Standupindo Cilegon`;
  const openMicNumbers = getOpenMicNumbers(numberedMics.length > 0 ? numberedMics : [mic]);
  const normalizedLineupSearch = lineupSearch.trim().toLocaleLowerCase();
  const filteredHosts = normalizedLineupSearch
    ? hostLineup.filter(({ stageName, community, instagram }) => [
      stageName,
      instagram,
      community,
    ].some((value) => value?.toLocaleLowerCase().includes(normalizedLineupSearch)))
    : hostLineup;
  const filteredLineup = (normalizedLineupSearch
    ? confirmed.filter((registration) => [
      registration.stage_name,
      registration.instagram,
      registration.community,
    ].some((value) => value?.toLocaleLowerCase().includes(normalizedLineupSearch)))
    : confirmed);
  const hasLineupEntries = hosts.length > 0 || confirmed.length > 0;
  const hasFilteredEntries = filteredHosts.length > 0 || filteredLineup.length > 0;
  const shareText = currentStatus === 'completed'
    ? [
      'Pecah banget! Terima kasih buat semua yang sudah hadir meramaikan dan para komika yang sudah sukses mengocok perut di acara kemarin! 🔥🎤',
      '',
      `Daftar Lineup Perform di *${mic.title}* (Selesai)`,
      'Standupindo Cilegon',
      '',
      `MC / Host: ${hostText}`,
      '',
      'Komika:',
      lineupText || 'Belum ada komika yang dikonfirmasi hadir.',
      '',
      `📍 *${mic.venue}${mic.location ? `, ${mic.location}` : ''}*`,
      `📅 ${formatDate(mic.date)}`,
      `⏰ *${mic.time} WIB*`,
      '',
      'Mau lihat arsip lineup lengkap atau keseruan acaranya? Cek di sini ya:',
    ].join('\n')
    : [
      'Siapin mental buat ketawa bareng! Datang langsung yuk tonton keseruannya, atau kalau mau ikutan tampil juga bisa banget lho! 👇',
      '',
      `Daftar Lineup Sementara di *${mic.title}*`,
      'Standupindo Cilegon',
      '',
      `MC / Host: ${hostText}`,
      '',
      'Komika:',
      lineupText || 'Belum ada komika yang dikonfirmasi.',
      '',
      `📍 *${mic.venue}${mic.location ? `, ${mic.location}` : ''}*`,
      `📅 ${formatDate(mic.date)}`,
      `⏰ *${mic.time} WIB*`,
      '',
      'Mau datang nonton atau mau daftar jadi penampil? Cek info lengkapnya di sini:',
    ].join('\n');

  async function shareLineup() {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const cachedPosterFile = posterShareFile;
        const sharePosterFile = cachedPosterFile && cachedPosterFile.posterUrl === mic?.poster && cachedPosterFile.slug === mic?.slug
          ? cachedPosterFile.file
          : null;
        const shareRequest = navigator.share({
          title: shareTitle,
          text: `${shareText}\n${pageUrl}`,
          ...(sharePosterFile && navigator.canShare?.({ files: [sharePosterFile] }) ? { files: [sharePosterFile] } : {}),
        });
        void preparePosterShareFile();
        await shareRequest;
        return;
      } catch (error) {
        if ((error as DOMException)?.name === 'AbortError') return;
        console.error('Gagal membuka native share sheet untuk lineup.', error);
        return;
      }
    }
    await copyLineupLink();
  }

  async function copyLineupLink() {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Gagal menyalin link lineup.', error);
    }
  }

  return (
    <div className="animate-fade-in">
      <PageHeader router={router} title={`${mic.title} · Open Mic #${openMicNumbers.get(mic.id) ?? ''}`} />

      <div className="container-app py-6 space-y-6 sm:py-8 sm:space-y-8">
        {isMemberArea && notificationRegistrationId && <section className={`rounded-2xl border p-4 ${targetRegistration ? 'border-blue-300 bg-blue-50' : targetRegistrationUnavailable ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-slate-50'}`} aria-live="polite">
          <p className="text-xs font-extrabold uppercase tracking-wide text-blue-800">Detail pendaftaran dari notifikasi</p>
          {targetRegistration
            ? <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold text-slate-900">Nomor {targetRegistration.registration_id}</p><StatusBadge status={targetRegistration.status} /></div>
            : targetRegistrationUnavailable
              ? <p className="mt-1 text-sm font-semibold text-amber-900">Detail pendaftaran tidak tersedia atau tidak dapat diakses oleh akun ini.</p>
              : <p className="mt-1 text-sm text-slate-600">Memuat detail pendaftaran...</p>}
        </section>}
        <div className="rounded-[24px] border border-slate-200 bg-white p-3 shadow-[0_10px_28px_rgba(11,60,93,0.04)] sm:p-4">
          {/* Poster + metadata */}
          <div className="grid gap-4 lg:grid-cols-5 lg:gap-6">
            <div className="lg:col-span-2">
              <div>
                {mic.poster ? (
                  <button
                    onPointerDown={(event) => {
                      const isTouch = event.pointerType !== 'mouse';
                      completedPosterTouchRef.current = isTouch;
                      if (currentStatus === 'completed' && isTouch) setCompletedPosterTouchActive(true);
                    }}
                    onPointerUp={() => {
                      if (completedPosterTouchRef.current) setCompletedPosterTouchActive(false);
                    }}
                    onPointerCancel={() => {
                      completedPosterTouchRef.current = false;
                      setCompletedPosterTouchActive(false);
                    }}
                    onClick={() => {
                      const wasTouch = completedPosterTouchRef.current;
                      completedPosterTouchRef.current = false;
                      setCompletedPosterTouchActive(false);
                      if (currentStatus === 'completed' && wasTouch) return;
                      setLightbox(true);
                    }}
                    aria-label={`Lihat poster ${mic.title}`}
                    className={`block w-full ${currentStatus === 'completed' ? 'open-mic-completed-poster-button' : ''}`}
                  >
                    <img
                      src={mic.poster}
                      alt={`${mic.title} poster`}
                      data-color-active={currentStatus === 'completed' && completedPosterTouchActive ? 'true' : undefined}
                      className={`block h-auto w-full ${currentStatus === 'completed' ? 'open-mic-completed-poster grayscale' : ''}`}
                    />
                  </button>
                ) : (
                  <div className="aspect-[4/3] w-full">
                    <OpenMicPosterPlaceholder />
                  </div>
                )}
              </div>
            </div>
            <div className="lg:col-span-3 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={currentStatus} />
                  <StatusBadge status={registrationStatus} />
                </div>
                <ShareButton
                  title={`${mic.title} — Standupindo Cilegon`}
                  text={`🎤 OPEN MIC STANDUP COMEDY\n\nMau coba naik panggung dan ngetes materi?\nYuk daftar Open Mic *${mic.title}* di Standupindo Cilegon!\n\n📅 ${formatDate(mic.date)}\n⏰ *${mic.time} WIB*\n📍 *${mic.venue}${mic.location ? `, ${mic.location}` : ''}*\n\n🎟️ Daftar & lihat detail:\n${pageUrl}`}
                  url={pageUrl}
                  image={mic.poster}
                  imageFileName={`${mic.slug}-poster`}
                />
              </div>
              <div className="min-w-0 space-y-2 text-sm text-slate-600">
                <div className="flex min-w-0 items-center gap-2.5 font-bold text-slate-800"><Drama className="h-4 w-4 shrink-0 text-blue-600" /><span className="min-w-0 break-words">{filled} Komika Open Mic</span></div>
                <div className="flex min-w-0 items-center gap-2.5"><Calendar className="h-4 w-4 shrink-0 text-blue-600" /><span className="min-w-0 break-words">{formatDate(mic.date)}</span></div>
                <div className="flex min-w-0 items-center gap-2.5"><Clock className="h-4 w-4 shrink-0 text-blue-600" /><span className="min-w-0 break-words">{mic.time} WIB</span></div>
                {currentStatus === 'completed'
                  ? <LocationLink venue={mic.venue} location={mic.location} mapsUrl={mic.maps_url} className="!items-start !gap-2.5 !rounded-none !border-0 !bg-transparent !px-0 !py-0 !shadow-none" />
                  : <LocationMapPanel venue={mic.venue} location={mic.location} mapsUrl={mic.maps_url} title={mic.title} completed={false} locationClassName="gap-2.5" />}
              </div>

              {currentStatus !== 'completed' && <NoSmokeAreaNotice detail context="open-mic" />}

              {currentStatus === 'upcoming' && !closed && !isFull && (
                <button onClick={() => router.navigate(`/open-mic/${mic.slug}/daftar`)} className={`btn-primary w-full !py-2.75 text-sm sm:!py-3 sm:text-base ${showFloatingRegister ? 'hidden md:flex' : ''}`}>
                  <Mic className="h-4 w-4 sm:h-5 sm:w-5" /> Daftar Open Mic
                </button>
              )}
              {currentStatus === 'upcoming' && isFull && !closed && (
                <button disabled className="btn-secondary w-full !py-2.75 !text-red-600 !border-red-200 !bg-red-50 text-sm sm:!py-3 sm:text-base">
                  SLOT PENUH
                </button>
              )}
              {closed && currentStatus === 'upcoming' && (
                <button disabled className="btn-secondary w-full !py-2.75 !text-slate-400 text-sm sm:!py-3 sm:text-base">
                  PENDAFTARAN DITUTUP
                </button>
              )}
            </div>
          </div>
        </div>

        {showFloatingRegister && currentStatus === 'upcoming' && !closed && !isFull && createPortal(
          <div className="fixed inset-x-0 z-30 px-4 md:hidden" style={{ bottom: 'calc(5.5rem + var(--safe-bottom))' }}>
            <div className="mx-auto max-w-3xl">
              <button
                type="button"
                onClick={() => router.navigate(`/open-mic/${mic.slug}/daftar`)}
                className="group flex w-full items-center justify-between rounded-2xl border border-blue-500 bg-gradient-to-r from-blue-800 via-blue-700 to-indigo-700 px-3 py-2.5 text-left shadow-[0_12px_30px_rgba(29,78,216,0.46)] ring-1 ring-white/30 transition-all duration-200 hover:-translate-y-0.5 hover:from-blue-900 hover:via-blue-800 hover:to-indigo-800 hover:shadow-[0_16px_36px_rgba(29,78,216,0.54)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:ring-offset-2 active:translate-y-0 active:scale-[0.99] sm:px-4"
              >
                <span className="min-w-0">
                  <span className="block truncate text-[9px] font-extrabold uppercase tracking-[0.12em] text-blue-100">Open Mic #{openMicNumbers.get(mic.id) ?? ''} · {mic.title}</span>
                  <span className="mt-0.5 inline-flex items-center gap-2 text-base font-black leading-tight text-white sm:text-lg"><Mic className="h-5 w-5 shrink-0" /> Daftar Open Mic</span>
                </span>
                <span style={{ color: '#0f172a', opacity: 1 }} className="ml-2 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border-2 border-white bg-white px-3 text-xs font-extrabold shadow-[0_2px_8px_rgba(15,23,42,0.2)] transition group-hover:bg-blue-50 group-active:bg-blue-100 sm:ml-3 sm:px-4">Daftar <ArrowRight className="h-4 w-4" aria-hidden="true" /></span>
              </button>
            </div>
          </div>,
          document.body,
        )}

        {/* About */}
        {mic.description && (
          <section data-scroll-reveal className="scroll-reveal is-visible">
            <div className="overflow-hidden rounded-2xl border border-slate-200 border-l-4 border-l-blue-600 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.05)]">
              <button
                type="button"
                aria-expanded={stageInfoExpanded}
                aria-controls="open-mic-stage-info"
                onClick={() => setStageInfoExpanded((expanded) => !expanded)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 sm:px-5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-[0_5px_12px_rgba(37,99,235,0.2)]"><Info className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-700">Informasi panggung</p>
                  <h2 className="text-lg font-extrabold text-slate-950 sm:text-xl">Tentang Open Mic</h2>
                </div>
                <ChevronDown className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${stageInfoExpanded ? 'rotate-180' : ''}`} />
              </button>
              {stageInfoExpanded && (
                <div id="open-mic-stage-info" className="border-t border-slate-100 px-4 py-4 text-sm font-medium leading-7 text-slate-800 sm:px-5 sm:text-base">
                  <p className="whitespace-pre-line">{mic.description}</p>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Lineup */}
        <section id="lineup" data-scroll-reveal className="scroll-reveal is-visible scroll-mt-24">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className={`text-lg font-bold sm:text-xl ${isMemberArea ? 'text-slate-900' : 'text-white'}`}>{currentStatus === 'completed' ? 'DAFTAR LINEUP' : 'LINEUP SEMENTARA'}</h2>
                <button
                  type="button"
                  onClick={() => setLineupInfoOpen(true)}
                  className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 ${isMemberArea ? 'text-blue-700 hover:bg-blue-100 focus-visible:ring-blue-500' : 'text-blue-100 hover:bg-white/15 hover:text-white focus-visible:ring-white'}`}
                  aria-label="Informasi lineup"
                  title="Informasi lineup"
                >
                  <Info className="h-4 w-4" />
                </button>
              </div>
              <p className={`mt-1 text-sm font-semibold ${isMemberArea ? 'text-slate-600' : 'text-slate-300'}`}>{currentStatus === 'completed' ? `${confirmed.length} KOMIKA PERFORM` : `${confirmed.length} KOMIKA DI LINEUP`}</p>
            </div>
            <button onClick={() => currentStatus === 'completed' ? setShareLineupOpen(true) : void shareLineup()} onPointerEnter={() => void preparePosterShareFile()} onFocus={() => void preparePosterShareFile()} aria-label={copied ? 'Link lineup berhasil disalin' : 'Bagikan lineup'} title={copied ? 'Link lineup berhasil disalin' : 'Bagikan lineup'} className={`inline-flex h-11 w-11 shrink-0 items-center justify-center transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 ${isMemberArea ? 'text-blue-700 focus-visible:ring-blue-500/70' : 'text-white focus-visible:ring-white/70'}`}>
              {copied ? <Check className="h-5 w-5" /> : <Send className="h-5 w-5" />}
            </button>
          </div>
          {!hasLineupEntries ? (
            <EmptyState title={currentStatus === 'completed' ? 'Belum ada lineup yang ditandai tampil.' : 'Belum ada lineup yang terkonfirmasi.'} description={currentStatus === 'completed' ? 'Lineup arsip akan muncul setelah penampilan ditandai admin.' : 'Lineup akan muncul setelah pendaftar dikonfirmasi admin.'} />
          ) : (
            <>
              <label className="relative mb-3 block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={lineupSearch}
                  onChange={(event) => setLineupSearch(event.target.value)}
                  placeholder="Cari nama panggung, Instagram, atau komunitas"
                  aria-label="Cari MC atau komika di lineup ini"
                  className="input-field !pl-10"
                />
              </label>
              {!hasFilteredEntries ? (
                <p className="rounded-xl border border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-500">Tidak ada MC atau komika di lineup ini yang cocok dengan pencarian.</p>
              ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-[0_8px_22px_rgba(15,23,42,0.08)] ring-1 ring-slate-200/70">
              <table className="w-full table-fixed text-left">
                <thead className="border-b-2 border-blue-800 bg-blue-700 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white">
                  <tr>
                    <th className="w-[75%] px-3 py-2.5 sm:px-4">Komika</th>
                    <th className="w-[25%] px-3 py-2.5 text-center sm:px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/80">
                  {filteredHosts.map(({ host, member, stageName, community, instagram }, index) => {
                    const profileSlug = member?.published && member.status === 'active' ? member.slug : null;
                    const ig = normalizeInstagram(instagram ?? null);
                    return (
                      <tr key={`host-${host.id}`} className={`text-sm transition-colors ${index % 2 === 0 ? 'bg-white hover:bg-blue-100' : 'bg-slate-100 hover:bg-blue-100'}`}>
                        <td className="px-3 py-3 sm:px-4">
                          {profileSlug ? (
                            <button
                              type="button"
                              onClick={() => router.navigate(`/komika/${encodeURIComponent(profileSlug)}`)}
                              className="block max-w-full truncate text-left font-bold text-slate-900 transition-colors hover:text-blue-700 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                              aria-label={`Lihat profil komika ${host.stage_name}`}
                            >
                              {stageName}
                            </button>
                          ) : <p className="truncate font-bold text-slate-900">{member?.stage_name ?? host.stage_name}</p>}
                          <p className="truncate text-xs text-slate-500">{community}</p>
                          {ig && <a href={ig.url} target="_blank" rel="noopener noreferrer" className="group/instagram mt-1 inline-flex max-w-full items-center gap-2 text-xs font-semibold text-slate-700 transition-colors hover:text-[#9f1857]">
                              <Instagram className="h-4 w-4 shrink-0 text-[#c13584] transition-transform group-hover/instagram:scale-110" />
                              <span className="truncate">{ig.label}</span>
                            </a>}
                        </td>
                        <td className="px-3 py-3 text-center sm:px-4">
                          <span className="inline-flex text-[10px] font-extrabold uppercase tracking-wide text-amber-700" title="MC / Host" aria-label="MC / Host">MC</span>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredLineup.map((r, index) => {
                    const ig = normalizeInstagram(r.instagram);
                    const linkedKomika = Array.isArray(r.komika) ? r.komika[0] : r.komika;
                    const isAttended = r.attendance_status === 'attended';
                    const statusLabel = currentStatus === 'completed' ? 'Tampil' : isAttended ? 'Hadir' : 'Terdaftar';
                    const rowIndex = filteredHosts.length + index;
                    const memberSlug = !authLoading
                      && !isAuthenticated
                      && currentStatus === 'completed'
                      && linkedKomika?.published
                      && linkedKomika.status === 'active'
                      ? linkedKomika.slug
                      : null;
                    return (
                      <tr key={r.id} className={`text-sm transition-colors ${rowIndex % 2 === 0 ? 'bg-white hover:bg-blue-100' : 'bg-slate-100 hover:bg-blue-100'}`}>
                        <td className="px-3 py-3 sm:px-4">
                          {memberSlug ? (
                            <button
                              type="button"
                              onClick={() => router.navigate(`/komika/${encodeURIComponent(memberSlug)}`)}
                              className="block max-w-full truncate text-left font-bold text-slate-900 transition-colors hover:text-blue-700 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                              aria-label={`Lihat profil komika ${r.stage_name}`}
                            >
                              {r.stage_name}
                            </button>
                          ) : <p className="truncate font-bold text-slate-900">{r.stage_name}</p>}
                          {r.community && <p className="truncate text-xs text-slate-500">{r.community}</p>}
                          {ig && <a href={ig.url} target="_blank" rel="noopener noreferrer" className="group/instagram mt-1 inline-flex max-w-full items-center gap-2 text-xs font-semibold text-slate-700 transition-colors hover:text-[#9f1857]">
                              <Instagram className="h-4 w-4 shrink-0 text-[#c13584] transition-transform group-hover/instagram:scale-110" />
                              <span className="truncate">{ig.label}</span>
                            </a>}
                        </td>
                        <td className="px-3 py-3 text-center sm:px-4">
                          <span className={`inline-flex ${isAttended ? 'text-green-600' : 'text-blue-600'}`} title={statusLabel} aria-label={statusLabel}>
                            {isAttended ? <CheckCircle2 className="h-5 w-5" /> : <Ticket className="h-5 w-5" />}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
              )}
            </>
          )}
        </section>

      </div>

      <Modal
        open={lineupInfoOpen}
        onClose={() => setLineupInfoOpen(false)}
        title={currentStatus === 'completed' ? 'Informasi Daftar Lineup' : 'Informasi Lineup Sementara'}
        titleEyebrow="Panduan Open Mic"
        size="lg"
        headerClassName="!bg-gradient-to-br !from-blue-700 !via-blue-800 !to-blue-900 !px-4 !pb-3 !pt-3 sm:!px-6 sm:!pb-4 sm:!pt-4"
        titleClassName="!text-lg !font-black !text-white sm:!text-xl"
        titleEyebrowClassName="!mb-1 !text-blue-200"
        closeButtonClassName="!bg-white/15 !text-white hover:!bg-white/25 hover:!text-white"
        panelClassName="!max-w-xl"
      >
        <div className="space-y-4">
          <p className="text-sm leading-6 text-slate-600">
            {currentStatus === 'completed'
              ? 'Daftar ini adalah arsip komika yang hadir dan sudah tampil di Open Mic ini.'
              : 'Lineup sementara tetap menampilkan komika yang sudah dikonfirmasi admin sebagai acuan antrean MC. Ikon centang hijau menandakan komika sudah hadir; ikon tiket biru menandakan belum hadir. Peserta yang ditandai tidak hadir tidak ditampilkan.'}
          </p>

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-3">
              <h3 className="text-sm font-extrabold text-slate-900">Arti ikon status</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {currentStatus === 'completed' ? (
                <div className="flex items-start gap-3 p-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white"><CheckCircle2 className="h-5 w-5" /></span>
                  <div><p className="text-sm font-bold text-slate-900">Hadir dan tampil</p><p className="mt-0.5 text-xs leading-5 text-slate-600">Centang hijau menandakan komika tercatat hadir dan sudah tampil. Hanya peserta dengan status ini yang masuk ke arsip lineup selesai.</p></div>
                </div>
              ) : (
                <>
                  <div className="flex items-start gap-3 p-3.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white"><Ticket className="h-5 w-5" /></span>
                    <div><p className="text-sm font-bold text-slate-900">Terkonfirmasi, belum hadir</p><p className="mt-0.5 text-xs leading-5 text-slate-600">Ikon tiket biru menandakan komika sudah dikonfirmasi admin dan belum ditandai hadir.</p></div>
                  </div>
                  <div className="flex items-start gap-3 p-3.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white"><CheckCircle2 className="h-5 w-5" /></span>
                    <div><p className="text-sm font-bold text-slate-900">Sudah hadir</p><p className="mt-0.5 text-xs leading-5 text-slate-600">Centang hijau menandakan komika sudah ditandai hadir. Namanya tetap tercantum di lineup sementara. Peserta yang ditandai tidak hadir tidak ditampilkan.</p></div>
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white"><Send className="h-4 w-4" /></span>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Tombol Bagikan</h3>
              <p className="mt-0.5 text-xs leading-5 text-slate-600">
                {currentStatus === 'completed'
                  ? 'Membuka preview gambar ringkasan lineup. Dari popup, gambar dapat diunduh atau dibagikan lewat menu berbagi perangkat. Jika perangkat tidak mendukung berbagi gambar, gambar akan diunduh agar dapat dibagikan dari aplikasi pilihanmu.'
                  : 'Membuka menu berbagi perangkat untuk mengirim ringkasan lineup dan tautan Open Mic. Jika menu berbagi tidak tersedia, tautan halaman akan disalin agar bisa dibagikan manual.'}
              </p>
            </div>
          </section>

          <button type="button" onClick={() => setLineupInfoOpen(false)} className="btn-primary min-h-11 w-full justify-center">Mengerti</button>
        </div>
      </Modal>

      {mic.poster && (
        <ImageLightbox src={mic.poster} alt={`${mic.title} poster`} open={lightbox} onClose={() => setLightbox(false)} />
      )}

      <ShareLineupModal
        open={shareLineupOpen && currentStatus === 'completed'}
        onClose={() => setShareLineupOpen(false)}
        mic={mic}
        performers={confirmed}
        hosts={shareHosts}
        shareText={`${shareText}\n${pageUrl}`}
        siteLogo={settings.logo_url}
        affiliationLogo={settings.affiliation_logo_url}
      />
    </div>
  );
}

function publicLineupQuery(openMicId: string, onlyAttended: boolean) {
  const query = supabase
    .from('open_mic_registrations')
    .select('id, registration_id, open_mic_id, komika_id, stage_name, community, instagram, status, attendance_status, created_at, updated_at, komika:komika_id(slug, status, published)')
    .eq('open_mic_id', openMicId)
    .eq('status', 'confirmed')
    .order('created_at', { ascending: true });
  return onlyAttended ? query.eq('attendance_status', 'attended') : query.in('attendance_status', ['unmarked', 'attended']);
}

function publicHostsQuery(openMicId: string) {
  return supabase
    .from('open_mic_hosts')
    .select('id, open_mic_id, komika_id, stage_name, sort_order, created_at, updated_at, komika:komika_id(stage_name, slug, status, published, instagram_url)')
    .eq('open_mic_id', openMicId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });
}

function normalizeInstagram(value: string | null): { label: string; url: string } | null {
  const input = value?.trim();
  if (!input) return null;
  if (/^https?:\/\//i.test(input)) {
    const username = input.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/?(?:\?.*)?$/, '').toLowerCase();
    return { label: `@${username}`, url: `https://instagram.com/${encodeURIComponent(username)}` };
  }
  const username = input.replace(/^@/, '').replace(/^instagram\.com\//i, '').replace(/\/?(?:\?.*)?$/, '').toLowerCase();
  if (!username) return null;
  return { label: `@${username}`, url: `https://instagram.com/${encodeURIComponent(username)}` };
}
