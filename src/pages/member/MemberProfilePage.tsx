import { useEffect, useMemo, useState } from 'react';
import { Instagram, Music2, Pencil, Plus, Save, Trash2, UserRound, X, Youtube } from 'lucide-react';
import type { Router } from '@/lib/router';
import { PageHeader } from '@/components/PageHeader';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import type { Komika } from '@/lib/types';
import { ImageUpload } from '@/components/ui/ImageUpload';
import { ImageLightbox } from '@/components/ui/ImageLightbox';
import { SocialIconButton } from '@/components/ui/SocialIconButton';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { safeExternalUrl } from '@/lib/format';
import { MemberStageExperienceModal } from '@/pages/member/MemberStageExperienceModal';
import { MemberStageJourneySummary } from '@/pages/member/MemberStageJourneySummary';
import { useAppDialog } from '@/components/ui/AppDialogProvider';

const BIO_MAX_LENGTH = 500;

function handleValue(value: string, prefix: string): string {
  return value.trim().replace(new RegExp(`^https?://(www\\.)?${prefix}\\.com/`, 'i'), '').replace(/^@/, '').replace(/\/.*$/, '').replace(/\s/g, '');
}

function profileUrl(value: string, prefix: string): string | null {
  const handle = handleValue(value, prefix);
  return handle ? `https://${prefix}.com/${prefix === 'tiktok' ? '@' : ''}${handle}` : null;
}

function getKomikaPhotoStoragePath(photoUrl: string): string | null {
  try {
    const publicUrl = new URL(supabase.storage.from('standupindo-media').getPublicUrl('komika/').data.publicUrl);
    const candidateUrl = new URL(photoUrl);
    if (candidateUrl.origin !== publicUrl.origin || !candidateUrl.pathname.startsWith(publicUrl.pathname)) return null;
    const relativePath = decodeURIComponent(candidateUrl.pathname.slice(publicUrl.pathname.length));
    if (!relativePath || relativePath.split('/').some((segment) => !segment || segment === '.' || segment === '..')) return null;
    return `komika/${relativePath}`;
  } catch {
    return null;
  }
}

export function MemberProfilePage({ router }: { router: Router }) {
  const { user } = useAuth();
  const { showAlert } = useAppDialog();
  const [profile, setProfile] = useState<Komika | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileNotice, setProfileNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState(false);
  const [stageExperienceOpen, setStageExperienceOpen] = useState(false);
  const [journeyRefresh, setJourneyRefresh] = useState(0);
  const [editingProfile, setEditingProfile] = useState(false);
  const [form, setForm] = useState({ stage_name: '', full_name: '', whatsapp: '', bio: '', karya_url: '', instagram_url: '', tiktok_url: '', youtube_url: '', photo: '', specialties: [] as string[] });
  const [newSpecialty, setNewSpecialty] = useState('');

  useEffect(() => {
    if (!user?.id) {
      setLoading(false);
      return;
    }

    (async () => {
      setProfileError('');
      try {
        const { data, error } = await supabase
          .from('komika')
          .select('*')
          .or(`user_id.eq.${user.id},id.eq.${user.id}`)
          .limit(1)
          .maybeSingle();

        if (error) throw error;
        const row = data as Komika | null;
        setProfile(row);
        if (row) {
          setForm({
            stage_name: row.stage_name ?? '',
            full_name: row.full_name ?? '',
            whatsapp: row.whatsapp ?? '',
            bio: row.bio?.slice(0, BIO_MAX_LENGTH) ?? '',
            karya_url: row.karya_url ?? '',
            instagram_url: row.instagram_url ?? '',
            tiktok_url: row.tiktok_url ?? '',
            youtube_url: row.youtube_url ?? '',
            photo: row.photo ?? '',
            specialties: row.specialties ?? [],
          });
        }
      } catch (error) {
        console.error('Failed to load member profile', error);
        setProfileError('Data profil gagal dimuat. Silakan coba buka halaman ini lagi.');
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.id]);

  const profileSummary = useMemo(() => {
    const safeName = form.stage_name.trim() || profile?.stage_name || 'Komika';
    return safeName;
  }, [form.stage_name, profile?.stage_name]);

  async function handleSave() {
    if (!user?.id) return;
    const karyaUrl = safeExternalUrl(form.karya_url);
    if (form.karya_url.trim() && !karyaUrl) {
      await showAlert('Link Karya Saya harus menggunakan URL http:// atau https:// yang valid.', { title: 'Link Tidak Valid', variant: 'warning' });
      return;
    }
    setSaving(true);

    const { data: komikaRow } = await supabase
      .from('komika')
      .select('id')
      .or(`user_id.eq.${user.id},id.eq.${user.id}`)
      .maybeSingle();

    const komikaId = komikaRow?.id ?? profile?.id;
    if (!komikaId) {
      setSaving(false);
      await showAlert('Profil komika belum terhubung ke akun kamu. Hubungi admin untuk mengaitkan profil member.', { title: 'Profil Belum Terhubung', variant: 'warning' });
      return;
    }

    const payload = {
      stage_name: form.stage_name.trim(),
      whatsapp: form.whatsapp.replace(/\D/g, '') || null,
      bio: form.bio.slice(0, BIO_MAX_LENGTH).trim() || null,
      karya_url: karyaUrl,
      instagram_url: profileUrl(form.instagram_url, 'instagram'),
      tiktok_url: profileUrl(form.tiktok_url, 'tiktok'),
      youtube_url: profileUrl(form.youtube_url, 'youtube'),
      photo: form.photo.trim() || null,
      specialties: form.specialties.map((specialty) => specialty.trim()).filter(Boolean),
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('komika')
      .update(payload)
      .eq('id', komikaId);

    setSaving(false);
    if (!error) {
      setProfile((current) => current ? { ...current, specialties: payload.specialties } : current);
      setEditingProfile(false);
      setProfileNotice({ type: 'success', message: 'Profil berhasil disimpan.' });
    } else {
      setProfileNotice({ type: 'error', message: `Gagal menyimpan profil: ${error.message}` });
    }
  }

  async function handleSaveProfilePhoto(photoUrl: string | null, cardPhotoUrl: string | null) {
    if (!profile) throw new Error('Profil komika tidak ditemukan.');
    const previousPhoto = profile.photo;
    const { error } = await supabase
      .from('komika')
      .update({
        photo: photoUrl,
        photo_card: cardPhotoUrl,
        updated_at: new Date().toISOString(),
      })
      .eq('id', profile.id);
    if (error) {
      if (photoUrl && photoUrl !== previousPhoto) {
        const { data: currentProfile, error: verificationError } = await supabase
          .from('komika')
          .select('photo')
          .eq('id', profile.id)
          .maybeSingle();
        if (!verificationError && currentProfile?.photo === previousPhoto) {
          const temporaryPath = getKomikaPhotoStoragePath(photoUrl);
          if (temporaryPath) {
            const { error: cleanupError } = await supabase.storage.from('standupindo-media').remove([temporaryPath]);
            if (cleanupError) console.error('Foto profil sementara gagal dibersihkan setelah penyimpanan database gagal.', { temporaryPath, cleanupError });
          }
        } else if (verificationError) {
          console.error('Status foto profil tidak dapat diverifikasi setelah penyimpanan gagal.', verificationError);
        }
      }
      throw error;
    }

    if (previousPhoto && previousPhoto !== photoUrl) {
       const previousPath = getKomikaPhotoStoragePath(previousPhoto);
       if (previousPath) {
         const { error: cleanupError } = await supabase.storage.from('standupindo-media').remove([previousPath]);
         if (cleanupError) {
           console.error('Foto profil lama berhasil diganti, tetapi gagal dibersihkan dari Storage.', { previousPath, cleanupError });
           setProfileNotice({ type: 'success', message: 'Foto profil berhasil disimpan, tetapi foto lama belum berhasil dibersihkan.' });
         }
       }
    }

    setForm((current) => ({ ...current, photo: photoUrl ?? '' }));
    setProfile((current) => current ? { ...current, photo: photoUrl, photo_card: cardPhotoUrl } : current);
    if (!previousPhoto || previousPhoto === photoUrl || !getKomikaPhotoStoragePath(previousPhoto)) {
       setProfileNotice({ type: 'success', message: photoUrl ? 'Foto profil berhasil disimpan.' : 'Foto profil berhasil dihapus.' });
    }
  }

  function cancelEditing() {
    if (!profile) return;
    setForm({
      stage_name: profile.stage_name ?? '',
      full_name: profile.full_name ?? '',
      whatsapp: profile.whatsapp ?? '',
      bio: profile.bio?.slice(0, BIO_MAX_LENGTH) ?? '',
      karya_url: profile.karya_url ?? '',
      instagram_url: profile.instagram_url ?? '',
      tiktok_url: profile.tiktok_url ?? '',
      youtube_url: profile.youtube_url ?? '',
      photo: profile.photo ?? '',
      specialties: profile.specialties ?? [],
    });
    setNewSpecialty('');
    setEditingProfile(false);
  }

  function addSpecialty() {
    const specialty = newSpecialty.trim();
    if (!specialty || form.specialties.some((item) => item.toLowerCase() === specialty.toLowerCase())) return;
    setForm((current) => ({ ...current, specialties: [...current.specialties, specialty] }));
    setNewSpecialty('');
  }

  if (loading) {
    return (
      <div className="animate-fade-in">
        <PageHeader router={router} title="Profil Member" subtitle="Memuat data profil kamu." />
        <div className="container-app py-8">
          <div className="h-64 animate-pulse rounded-[28px] bg-slate-100" />
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="animate-fade-in">
        <PageHeader router={router} title="Profil Member" subtitle="Data profil belum tersedia." />
        <div className="container-app py-8">
          <div className="rounded-[28px] border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
            {profileError || 'Profil member belum terhubung ke akun kamu. Silakan hubungi admin untuk mengaitkan profil komika.'}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <PageHeader router={router} title="Profil Member" subtitle="Kelola profil publik komika kamu." />

      <div className="container-app py-6 sm:py-8">
        <div className="mx-auto max-w-2xl space-y-5">
          <div className="rounded-[28px] border border-blue-700 bg-blue-700 p-3 text-white shadow-[0_14px_32px_rgba(11,60,93,0.12)] sm:p-4">
            <div className="grid grid-cols-[88px_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[96px_minmax(0,1fr)] sm:gap-4">
              <div className={`${editingProfile ? 'overflow-visible' : 'overflow-hidden'} rounded-2xl border border-white/35 bg-white/15 ring-1 ring-white/30`}>
                {editingProfile ? (
                  <div>
                    <ImageUpload label="Foto Profil" folder="komika" value={form.photo} onChange={(url) => setForm({ ...form, photo: url })} aspect="portrait" processingProfile="avatar" avatar cropToFrame onSaveImmediately={handleSaveProfilePhoto} onPreview={() => setPreviewPhoto(true)} />
                  </div>
                ) : (
                  <button type="button" onClick={() => form.photo && setPreviewPhoto(true)} className="block h-full w-full" aria-label={form.photo ? 'Lihat foto profil' : undefined}>
                    {form.photo ? <img src={form.photo} alt="Foto profil" className="aspect-[4/4.5] w-full bg-slate-100 object-contain" /> : <div className="flex aspect-[4/4.5] w-full items-center justify-center bg-white text-blue-600"><UserRound className="h-9 w-9" /></div>}
                  </button>
                )}
              </div>

              <div className="space-y-3 border-l border-white/25 pl-3 sm:space-y-4 sm:pl-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-blue-100">Member Profile</p>
                    <h2 className="mt-1 text-xl font-black tracking-[-0.03em] text-white sm:text-2xl">{profileSummary}</h2>
                  </div>
                  {editingProfile ? (
                    <button type="button" onClick={cancelEditing} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100" title="Batal mengedit">
                      <X className="h-4 w-4" /> Batal
                    </button>
                  ) : (
                    <button type="button" onClick={() => { setProfileNotice(null); setEditingProfile(true); }} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700 transition hover:bg-blue-50 active:scale-95" aria-label="Edit profil" title="Edit profil">
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 [&_a]:border-white/30 [&_a]:bg-white/10 [&_a]:text-white">
                  <SocialIconButton instagram={form.instagram_url} tiktok={form.tiktok_url} youtube={form.youtube_url} />
                </div>

              </div>
            </div>
          </div>

          {profileNotice && <StatusBanner message={profileNotice.message} variant={profileNotice.type} onDismiss={() => setProfileNotice(null)} floating />}

          {!editingProfile && <MemberStageJourneySummary
            key={journeyRefresh}
            komikaId={profile.id}
            onManage={() => setStageExperienceOpen(true)}
          />}

          {editingProfile ? (
            <div className="rounded-[28px] border border-slate-200 bg-white p-4 shadow-[0_10px_28px_rgba(15,23,42,0.04)] sm:p-5">
              <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                <label className="label-field" htmlFor="full_name">Nama lengkap</label>
                <input id="full_name" value={form.full_name} disabled className="input-field bg-slate-50" />
                </div>
                <div>
                <label className="label-field" htmlFor="stage_name">Nama panggung</label>
                <input id="stage_name" value={form.stage_name} onChange={(e) => setForm({ ...form, stage_name: e.target.value })} className="input-field" placeholder="Contoh: Joko Ngakak" />
                </div>
              </div>

              <div>
                <label className="label-field" htmlFor="whatsapp">Nomor WhatsApp</label>
                <input id="whatsapp" type="tel" inputMode="numeric" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value.replace(/\D/g, '') })} className="input-field" placeholder="Contoh: 082212345678" />
              </div>

              <div>
                <label className="label-field flex items-center justify-between gap-2" htmlFor="bio">Bio <span className="font-medium text-slate-400">{form.bio.length}/{BIO_MAX_LENGTH}</span></label>
                <textarea id="bio" value={form.bio} maxLength={BIO_MAX_LENGTH} onChange={(e) => setForm({ ...form, bio: e.target.value.slice(0, BIO_MAX_LENGTH) })} rows={5} className="input-field !min-h-[120px]" placeholder="Ceritakan singkat tentang kamu..." />
              </div>

              <div>
                <label className="label-field" htmlFor="new-specialty">Spesialisasi</label>
                <div className="flex gap-2">
                  <input id="new-specialty" value={newSpecialty} onChange={(event) => setNewSpecialty(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addSpecialty(); } }} className="input-field" placeholder="Contoh: Komika" />
                  <button type="button" onClick={addSpecialty} className="btn-secondary shrink-0" aria-label="Tambah spesialisasi" title="Tambah spesialisasi"><Plus className="h-4 w-4" /></button>
                </div>
                {form.specialties.length > 0 && <ul className="mt-3 space-y-2">
                  {form.specialties.map((specialty, index) => <li key={`${specialty}-${index}`} className="flex items-center gap-2">
                    <input aria-label={`Spesialisasi ${index + 1}`} value={specialty} onChange={(event) => setForm((current) => ({ ...current, specialties: current.specialties.map((item, itemIndex) => itemIndex === index ? event.target.value : item) }))} className="input-field" />
                    <button type="button" onClick={() => setForm((current) => ({ ...current, specialties: current.specialties.filter((_, itemIndex) => itemIndex !== index) }))} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-200 text-rose-600 transition hover:bg-rose-50" aria-label={`Hapus ${specialty || `spesialisasi ${index + 1}`}`} title="Hapus spesialisasi"><Trash2 className="h-4 w-4" /></button>
                  </li>)}
                </ul>}
              </div>

              <div>
                <label className="label-field" htmlFor="karya_url">Karya Saya</label>
                <input id="karya_url" type="url" value={form.karya_url} onChange={(e) => setForm({ ...form, karya_url: e.target.value })} className="input-field" placeholder="https://youtube.com/..." />
                <p className="mt-1.5 text-xs text-slate-500">Tambahkan satu link karya yang ingin dilihat publik.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label-field" htmlFor="instagram_url"><span className="inline-flex items-center gap-2"><Instagram className="h-4 w-4 text-pink-500" /> Instagram</span></label>
                  <input id="instagram_url" value={handleValue(form.instagram_url, 'instagram')} onChange={(e) => setForm({ ...form, instagram_url: e.target.value.replace(/^@/, '') })} className="input-field" placeholder="username" />
                </div>
                <div>
                  <label className="label-field" htmlFor="tiktok_url"><span className="inline-flex items-center gap-2"><Music2 className="h-4 w-4 text-slate-700" /> TikTok</span></label>
                  <input id="tiktok_url" value={handleValue(form.tiktok_url, 'tiktok')} onChange={(e) => setForm({ ...form, tiktok_url: e.target.value.replace(/^@/, '') })} className="input-field" placeholder="username" />
                </div>
              </div>

              <div>
                <label className="label-field" htmlFor="youtube_url"><span className="inline-flex items-center gap-2"><Youtube className="h-4 w-4 text-red-500" /> YouTube</span></label>
                <input id="youtube_url" value={handleValue(form.youtube_url, 'youtube')} onChange={(e) => setForm({ ...form, youtube_url: e.target.value.replace(/^@/, '') })} className="input-field" placeholder="username atau channel" />
              </div>

              <button type="button" onClick={handleSave} disabled={saving} className="btn-primary w-full !py-3.5">
                {saving ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Menyimpan...</> : <><Save className="h-4 w-4" /> Simpan Profil</>}
              </button>
              </div>
            </div>
          ) : (
            <div className="rounded-[28px] border border-slate-200 bg-white p-4 shadow-[0_10px_28px_rgba(15,23,42,0.04)] sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div><p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-700">Informasi akun</p><h3 className="mt-1 text-lg font-extrabold text-slate-950">Detail Profil</h3></div>
                <UserRound className="h-5 w-5 text-slate-300" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3"><p className="mb-1 text-xs font-bold text-slate-500">Nama lengkap</p><p className="text-sm font-bold text-slate-900">{form.full_name || '-'}</p></div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3"><p className="mb-1 text-xs font-bold text-slate-500">Nama panggung</p><p className="text-sm font-bold text-slate-900">{form.stage_name || '-'}</p></div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3"><p className="mb-1 text-xs font-bold text-slate-500">Nomor WhatsApp</p><p className="text-sm font-bold text-slate-900">{form.whatsapp || '-'}</p></div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3"><p className="mb-1 text-xs font-bold text-slate-500">Bio</p><p className="whitespace-pre-line text-sm font-medium leading-6 text-slate-700">{form.bio || '-'}</p></div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3"><p className="mb-1 text-xs font-bold text-slate-500">Karya Saya</p>{safeExternalUrl(form.karya_url) ? <a href={safeExternalUrl(form.karya_url) ?? undefined} target="_blank" rel="noopener noreferrer" className="break-all text-sm font-semibold text-blue-700 hover:text-blue-800">{form.karya_url}</a> : <p className="text-sm font-medium text-slate-700">-</p>}</div>
              </div>
              <div className="mt-4">
                <p className="label-field">Spesialisasi</p>
                {profile.specialties.length > 0 ? <div className="flex flex-wrap gap-2">{profile.specialties.map((specialty, index) => <span key={`${specialty}-${index}`} className="chip">{specialty}</span>)}</div> : <p className="text-sm font-medium text-slate-500">Belum ada spesialisasi.</p>}
              </div>
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="label-field">Media sosial</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Instagram className="h-4 w-4 text-pink-500" /> {handleValue(form.instagram_url, 'instagram') || '-'}</p>
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Music2 className="h-4 w-4 text-slate-700" /> {handleValue(form.tiktok_url, 'tiktok') || '-'}</p>
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Youtube className="h-4 w-4 text-red-500" /> {handleValue(form.youtube_url, 'youtube') || '-'}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      {form.photo && <ImageLightbox src={form.photo} alt={profileSummary} open={previewPhoto} onClose={() => setPreviewPhoto(false)} closeAriaLabel="Tutup foto profil" />}
      {stageExperienceOpen && <MemberStageExperienceModal komikaId={profile.id} onClose={() => {
        setStageExperienceOpen(false);
        setJourneyRefresh((current) => current + 1);
      }} />}
    </div>
  );
}
