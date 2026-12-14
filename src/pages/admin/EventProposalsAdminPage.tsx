import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { CalendarDays, Download, Eye, FileText, Pencil, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { AdminModal } from '@/components/admin/AdminModal';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { useAppDialog } from '@/components/ui/AppDialogProvider';
import { formatDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { EventItem } from '@/lib/types';
import type { StatusBannerVariant } from '@/components/ui/StatusBanner';

const STORAGE_BUCKET = 'event-proposals';
const MAX_FILE_SIZE = 25 * 1024 * 1024;
const FILE_TYPES = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
} as const;

interface EventProposal {
  id: string;
  event_id: string;
  title: string;
  description: string | null;
  file_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
  updated_at: string;
}

interface Props {
  events: EventItem[];
  onNotice: (message: string, variant: StatusBannerVariant) => void;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'Kesalahan tidak diketahui.';
}

function getProposalMimeType(file: File): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension === 'pdf') return FILE_TYPES.pdf;
  if (extension === 'docx') return FILE_TYPES.docx;
  return null;
}

function formatFileSize(size: number): string {
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(size / 1024))} KB`;
}

function formatUploadedAt(value: string): string {
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function DocxPreview({ url }: { url: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const container = containerRef.current;
    if (!container) return;
    container.replaceChildren();
    setLoading(true);
    setError('');

    void (async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Dokumen gagal dimuat (${response.status}).`);
        const documentBlob = await response.blob();
        const { renderAsync } = await import('docx-preview');
        await renderAsync(documentBlob, container, undefined, {
          inWrapper: false,
          ignoreWidth: true,
          ignoreHeight: true,
          breakPages: true,
        });
        if (active) setLoading(false);
      } catch (previewError) {
        if (!active) return;
        console.error('Preview proposal Word gagal dirender.', previewError);
        setError(getErrorMessage(previewError));
        setLoading(false);
      }
    })();

    return () => {
      active = false;
      container.replaceChildren();
    };
  }, [url]);

  return (
    <div className="relative min-h-64 overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-3 sm:p-5">
      {loading && <p className="mb-3 text-sm font-semibold text-slate-600">Memuat preview dokumen Word...</p>}
      {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      <div ref={containerRef} className="mx-auto max-w-full" />
    </div>
  );
}

export function EventProposalsAdminPage({ events, onNotice }: Props) {
  const { confirm } = useAppDialog();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [proposals, setProposals] = useState<EventProposal[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [newFile, setNewFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editProposal, setEditProposal] = useState<EventProposal | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [replacementFile, setReplacementFile] = useState<File | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [preview, setPreview] = useState<{ proposal: EventProposal; url: string } | null>(null);
  const [previewingId, setPreviewingId] = useState('');
  const newFileInputRef = useRef<HTMLInputElement>(null);
  const replacementInputRef = useRef<HTMLInputElement>(null);

  const selectedEvent = events.find((event) => event.id === selectedEventId) ?? null;

  useEffect(() => {
    if (!events.length) {
      setSelectedEventId('');
      return;
    }
    if (!events.some((event) => event.id === selectedEventId)) {
      setSelectedEventId(events[0].id);
    }
  }, [events, selectedEventId]);

  useEffect(() => {
    let active = true;
    if (!selectedEventId) {
      setProposals([]);
      setLoading(false);
      setLoadError('');
      return;
    }

    setLoading(true);
    setLoadError('');
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('event_proposals')
          .select('*')
          .eq('event_id', selectedEventId)
          .order('created_at', { ascending: false });
        if (!active) return;
        if (error) {
          console.error('Arsip proposal event gagal dimuat.', error);
          setProposals([]);
          setLoadError(getErrorMessage(error));
        } else {
          setProposals((data as EventProposal[]) ?? []);
        }
        setLoading(false);
      } catch (error) {
        if (!active) return;
        console.error('Arsip proposal event gagal dimuat.', error);
        setProposals([]);
        setLoadError(getErrorMessage(error));
        setLoading(false);
      }
    })();

    return () => { active = false; };
  }, [selectedEventId, refreshKey]);

  function handleNewFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setNewFile(file);
    if (file && !title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedEventId || !newFile) {
      onNotice('Pilih event dan file proposal terlebih dahulu.', 'error');
      return;
    }
    const mimeType = getProposalMimeType(newFile);
    if (!mimeType) {
      onNotice('Format file harus PDF atau Word (.docx).', 'error');
      return;
    }
    if (newFile.size > MAX_FILE_SIZE) {
      onNotice('Ukuran file maksimal 25 MB.', 'error');
      return;
    }
    if (!title.trim()) {
      onNotice('Nama proposal wajib diisi.', 'error');
      return;
    }

    setUploading(true);
    const safeFileName = newFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `${selectedEventId}/${crypto.randomUUID()}-${safeFileName}`;
    try {
      const { error: uploadError } = await supabase.storage.from(STORAGE_BUCKET).upload(filePath, newFile, {
        contentType: mimeType,
        upsert: false,
      });
      if (uploadError) throw uploadError;

      const { error: insertError } = await supabase.from('event_proposals').insert({
        event_id: selectedEventId,
        title: title.trim(),
        description: description.trim() || null,
        file_path: filePath,
        file_name: newFile.name,
        mime_type: mimeType,
        file_size: newFile.size,
      });
      if (insertError) {
        const { error: cleanupError } = await supabase.storage.from(STORAGE_BUCKET).remove([filePath]);
        if (cleanupError) console.error('File proposal yang gagal disimpan tidak dapat dibersihkan.', { filePath, cleanupError });
        throw insertError;
      }

      setTitle('');
      setDescription('');
      setNewFile(null);
      if (newFileInputRef.current) newFileInputRef.current.value = '';
      setRefreshKey((value) => value + 1);
      onNotice('Proposal berhasil diunggah.', 'success');
    } catch (error) {
      console.error('Proposal event gagal diunggah.', error);
      onNotice(`Proposal gagal diunggah: ${getErrorMessage(error)}`, 'error');
    } finally {
      setUploading(false);
    }
  }

  function openEdit(proposal: EventProposal) {
    setEditProposal(proposal);
    setEditTitle(proposal.title);
    setEditDescription(proposal.description ?? '');
    setReplacementFile(null);
    if (replacementInputRef.current) replacementInputRef.current.value = '';
  }

  async function handleSaveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editProposal) return;
    if (!editTitle.trim()) {
      onNotice('Nama proposal wajib diisi.', 'error');
      return;
    }
    const mimeType = replacementFile ? getProposalMimeType(replacementFile) : null;
    if (replacementFile && !mimeType) {
      onNotice('Format file harus PDF atau Word (.docx).', 'error');
      return;
    }
    if (replacementFile && replacementFile.size > MAX_FILE_SIZE) {
      onNotice('Ukuran file maksimal 25 MB.', 'error');
      return;
    }

    setSavingEdit(true);
    let replacementPath: string | null = null;
    try {
      if (replacementFile && mimeType) {
        const safeFileName = replacementFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        replacementPath = `${editProposal.event_id}/${crypto.randomUUID()}-${safeFileName}`;
        const { error: uploadError } = await supabase.storage.from(STORAGE_BUCKET).upload(replacementPath, replacementFile, {
          contentType: mimeType,
          upsert: false,
        });
        if (uploadError) throw uploadError;
      }

      const updatePayload: Record<string, string | number | null> = {
        title: editTitle.trim(),
        description: editDescription.trim() || null,
        updated_at: new Date().toISOString(),
      };
      if (replacementFile && replacementPath && mimeType) {
        updatePayload.file_path = replacementPath;
        updatePayload.file_name = replacementFile.name;
        updatePayload.mime_type = mimeType;
        updatePayload.file_size = replacementFile.size;
      }

      const { error: updateError } = await supabase.from('event_proposals').update(updatePayload).eq('id', editProposal.id);
      if (updateError) {
        if (replacementPath) {
          const { error: cleanupError } = await supabase.storage.from(STORAGE_BUCKET).remove([replacementPath]);
          if (cleanupError) console.error('File pengganti yang gagal disimpan tidak dapat dibersihkan.', { replacementPath, cleanupError });
        }
        throw updateError;
      }

      let cleanupWarning = '';
      if (replacementPath) {
        const { error: cleanupError } = await supabase.storage.from(STORAGE_BUCKET).remove([editProposal.file_path]);
        if (cleanupError) {
          console.error('Proposal diperbarui, tetapi file versi lama gagal dibersihkan.', { filePath: editProposal.file_path, cleanupError });
          cleanupWarning = ' File versi lama belum berhasil dibersihkan dari penyimpanan.';
        }
      }

      setEditProposal(null);
      setReplacementFile(null);
      setRefreshKey((value) => value + 1);
      onNotice(`Perubahan proposal berhasil disimpan.${cleanupWarning}`, cleanupWarning ? 'warning' : 'success');
    } catch (error) {
      console.error('Perubahan proposal event gagal disimpan.', error);
      onNotice(`Perubahan proposal gagal disimpan: ${getErrorMessage(error)}`, 'error');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(proposal: EventProposal) {
    const confirmed = await confirm(`Hapus "${proposal.title}" dari arsip event ini? File yang dihapus tidak dapat dipulihkan.`, {
      title: 'Hapus proposal',
      confirmLabel: 'Hapus proposal',
      destructive: true,
    });
    if (!confirmed) return;

    setDeletingId(proposal.id);
    try {
      const { error: deleteError } = await supabase.from('event_proposals').delete().eq('id', proposal.id);
      if (deleteError) throw deleteError;
      const { error: storageError } = await supabase.storage.from(STORAGE_BUCKET).remove([proposal.file_path]);
      setRefreshKey((value) => value + 1);
      if (storageError) {
        console.error('Arsip proposal dihapus, tetapi file storage gagal dibersihkan.', { filePath: proposal.file_path, storageError });
        onNotice(`Arsip dihapus, tetapi file penyimpanan gagal dibersihkan: ${getErrorMessage(storageError)}`, 'warning');
      } else {
        onNotice('Proposal berhasil dihapus.', 'success');
      }
    } catch (error) {
      console.error('Proposal event gagal dihapus.', error);
      onNotice(`Proposal gagal dihapus: ${getErrorMessage(error)}`, 'error');
    } finally {
      setDeletingId('');
    }
  }

  async function openPreview(proposal: EventProposal) {
    setPreviewingId(proposal.id);
    try {
      const { data, error } = await supabase.storage.from(STORAGE_BUCKET).createSignedUrl(proposal.file_path, 600);
      if (error) throw error;
      setPreview({ proposal, url: data.signedUrl });
    } catch (error) {
      console.error('Preview proposal event gagal dibuka.', error);
      onNotice(`Preview proposal gagal dibuka: ${getErrorMessage(error)}`, 'error');
    } finally {
      setPreviewingId('');
    }
  }

  async function handleDownload(proposal: EventProposal) {
    try {
      const { data, error } = await supabase.storage.from(STORAGE_BUCKET).createSignedUrl(
        proposal.file_path,
        60,
        { download: proposal.file_name },
      );
      if (error) throw error;
      const link = document.createElement('a');
      link.href = data.signedUrl;
      link.download = proposal.file_name;
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Proposal event gagal diunduh.', error);
      onNotice(`Proposal gagal diunduh: ${getErrorMessage(error)}`, 'error');
    }
  }

  const isDocxPreview = preview?.proposal.mime_type === FILE_TYPES.docx;

  return (
    <div className="space-y-5">
      <WorkspacePageHeader
        eyebrow="Menu Lainnya · Event Workspace"
        title="Arsip Proposal Event"
        subtitle="Simpan proposal secara privat per event. PDF dan Word bisa dipreview; unggah versi baru untuk mengganti dokumen."
      />

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <label htmlFor="proposal-event" className="label-field">Pilih event</label>
        <div className="mt-1 flex items-center gap-2">
          <CalendarDays className="h-5 w-5 shrink-0 text-blue-700" />
          <select
            id="proposal-event"
            className="input-field"
            value={selectedEventId}
            onChange={(event) => setSelectedEventId(event.target.value)}
            disabled={!events.length}
          >
            {!events.length && <option value="">Belum ada event</option>}
            {events.map((event) => (
              <option key={event.id} value={event.id}>{event.title} · {formatDate(event.date)}</option>
            ))}
          </select>
        </div>
        {!selectedEvent && <p className="mt-3 text-sm text-slate-500">Buat event terlebih dahulu sebelum menambahkan proposal.</p>}
      </section>

      {selectedEvent && (
        <>
          <form onSubmit={(event) => void handleUpload(event)} className="space-y-4 rounded-2xl border border-blue-100 bg-blue-50/50 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700"><Plus className="h-5 w-5" /></span>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">Tambah proposal</h2>
                <p className="mt-1 text-xs leading-5 text-slate-600">Untuk event: {selectedEvent.title}. Format PDF atau Word (.docx), maksimal 25 MB.</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="label-field">Nama proposal
                <input className="input-field mt-1" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Contoh: Proposal sponsor utama" maxLength={160} required />
              </label>
              <label className="label-field">File proposal
                <input ref={newFileInputRef} className="input-field mt-1" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={handleNewFileChange} required />
              </label>
            </div>
            <label className="label-field block">Keterangan <span className="font-normal text-slate-400">(opsional)</span>
              <textarea className="input-field mt-1 min-h-20" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Catatan singkat tentang proposal" maxLength={1000} />
            </label>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-500">{newFile ? `${newFile.name} · ${formatFileSize(newFile.size)}` : 'File hanya bisa diakses oleh Admin Penuh dan Admin Event.'}</p>
              <button type="submit" disabled={uploading || !newFile} className="btn-primary inline-flex min-h-11 items-center justify-center gap-2 sm:min-w-44">
                <Upload className="h-4 w-4" /> {uploading ? 'Mengunggah...' : 'Unggah proposal'}
              </button>
            </div>
          </form>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Proposal tersimpan</h2>
                <p className="mt-1 text-xs text-slate-500">{selectedEvent.title}</p>
              </div>
              <button type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60">
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Muat ulang
              </button>
            </div>

            {loading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm font-semibold text-slate-500">Memuat arsip proposal...</div>
            ) : loadError ? (
              <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                Arsip proposal gagal dimuat: {loadError}. Pastikan migrasi database proposal sudah diterapkan.
              </div>
            ) : proposals.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <FileText className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-3 text-sm font-bold text-slate-700">Belum ada proposal untuk event ini</p>
                <p className="mt-1 text-xs text-slate-500">Kalau event ini memang tidak punya proposal, arsip boleh tetap kosong.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {proposals.map((proposal) => (
                  <article key={proposal.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><FileText className="h-5 w-5" /></span>
                      <div className="min-w-0 flex-1">
                        <h3 className="break-words text-sm font-extrabold text-slate-900">{proposal.title}</h3>
                        <p className="mt-1 break-all text-xs text-slate-600">{proposal.file_name}</p>
                        {proposal.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{proposal.description}</p>}
                        <p className="mt-2 text-[11px] text-slate-500">{proposal.mime_type === FILE_TYPES.pdf ? 'PDF' : 'Word'} · {formatFileSize(proposal.file_size)} · Diunggah {formatUploadedAt(proposal.created_at)}</p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                      <button type="button" onClick={() => void openPreview(proposal)} disabled={previewingId === proposal.id} className="btn-secondary inline-flex min-h-10 items-center gap-2">
                        <Eye className="h-4 w-4" /> {previewingId === proposal.id ? 'Menyiapkan...' : 'Preview'}
                      </button>
                      <button type="button" onClick={() => void handleDownload(proposal)} className="btn-secondary inline-flex min-h-10 items-center gap-2">
                        <Download className="h-4 w-4" /> Download
                      </button>
                      <button type="button" onClick={() => openEdit(proposal)} className="btn-secondary inline-flex min-h-10 items-center gap-2">
                        <Pencil className="h-4 w-4" /> Edit / ganti file
                      </button>
                      <button type="button" onClick={() => void handleDelete(proposal)} disabled={deletingId === proposal.id} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-60">
                        <Trash2 className="h-4 w-4" /> {deletingId === proposal.id ? 'Menghapus...' : 'Hapus'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <AdminModal open={Boolean(editProposal)} onClose={() => { if (!savingEdit) setEditProposal(null); }} title="Edit proposal" titleEyebrow="Arsip Event" size="md">
        {editProposal && <form onSubmit={(event) => void handleSaveEdit(event)} className="space-y-4">
          <label className="label-field block">Nama proposal
            <input className="input-field mt-1" value={editTitle} onChange={(event) => setEditTitle(event.target.value)} maxLength={160} required />
          </label>
          <label className="label-field block">Keterangan <span className="font-normal text-slate-400">(opsional)</span>
            <textarea className="input-field mt-1 min-h-24" value={editDescription} onChange={(event) => setEditDescription(event.target.value)} maxLength={1000} />
          </label>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-bold text-slate-700">File saat ini</p>
            <p className="mt-1 break-all text-xs text-slate-600">{editProposal.file_name}</p>
            <label className="label-field mt-3 block">Ganti file <span className="font-normal text-slate-400">(opsional, PDF atau DOCX, maks. 25 MB)</span>
              <input ref={replacementInputRef} className="input-field mt-1" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => setReplacementFile(event.target.files?.[0] ?? null)} />
            </label>
            {replacementFile && <p className="mt-2 text-xs text-slate-600">File baru: {replacementFile.name} · {formatFileSize(replacementFile.size)}</p>}
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setEditProposal(null)} disabled={savingEdit} className="btn-secondary min-h-11">Batal</button>
            <button type="submit" disabled={savingEdit} className="btn-primary inline-flex min-h-11 items-center justify-center gap-2">
              <Pencil className="h-4 w-4" /> {savingEdit ? 'Menyimpan...' : 'Simpan perubahan'}
            </button>
          </div>
        </form>}
      </AdminModal>

      <AdminModal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview?.proposal.title ?? 'Preview proposal'}
        titleEyebrow={isDocxPreview ? 'Preview Word' : 'Preview PDF'}
        size="xl"
        panelClassName="sm:!max-w-6xl"
        bodyClassName="!p-3 sm:!p-5"
      >
        {preview && (isDocxPreview
          ? <DocxPreview key={preview.proposal.id} url={preview.url} />
          : <iframe title={`Preview ${preview.proposal.title}`} src={`${preview.url}#toolbar=1&navpanes=0`} className="h-[70vh] min-h-96 w-full rounded-xl border border-slate-200 bg-white" referrerPolicy="no-referrer" />)}
        {preview && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50 p-3">
          {isDocxPreview
            ? <p className="text-xs leading-5 text-blue-900">Untuk mengedit isi, download dan buka file ini di Microsoft Word atau LibreOffice, lalu unggah versi terbaru.</p>
            : <p className="text-xs leading-5 text-blue-900">Untuk mengganti isi proposal PDF, unggah versi terbaru lewat menu Edit / ganti file.</p>}
          <button type="button" onClick={() => void handleDownload(preview.proposal)} className="btn-secondary inline-flex min-h-10 shrink-0 items-center gap-2">
            <Download className="h-4 w-4" /> Download
          </button>
        </div>}
      </AdminModal>
    </div>
  );
}
