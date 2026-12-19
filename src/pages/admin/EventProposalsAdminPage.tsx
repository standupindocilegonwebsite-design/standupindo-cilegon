import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, Eye, FileCheck2, FileText, Pencil, Plus, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { AdminModal } from '@/components/admin/AdminModal';
import { WorkspacePageHeader } from '@/components/admin/WorkspacePageHeader';
import { SearchableEventSelect } from '@/components/ui/SearchableEventSelect';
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
          inWrapper: true,
          ignoreWidth: true,
          ignoreHeight: true,
          breakPages: true,
          className: 'proposal-docx-page',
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
    <div className="relative min-h-0 w-full min-w-0 flex-1 overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-2 sm:min-h-[16rem] sm:p-4">
      {loading && <p className="mb-3 text-sm font-semibold text-slate-600">Memuat Preview Dokumen Word...</p>}
      {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      <div ref={containerRef} className="proposal-docx-render mx-auto w-full min-w-0 max-w-full" />
    </div>
  );
}

export function EventProposalsAdminPage({ events, onNotice }: Props) {
  const { confirm } = useAppDialog();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [proposals, setProposals] = useState<EventProposal[]>([]);
  const [eventsWithProposals, setEventsWithProposals] = useState<Set<string>>(() => new Set());
  const [proposalStatusError, setProposalStatusError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [newFile, setNewFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showUploadForm, setShowUploadForm] = useState(false);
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
      setEventsWithProposals(new Set());
      return;
    }
    if (!events.some((event) => event.id === selectedEventId)) {
      setSelectedEventId(events[0].id);
    }
  }, [events, selectedEventId]);

  useEffect(() => {
    let active = true;
    if (!events.length) {
      setEventsWithProposals(new Set());
      setProposalStatusError('');
      return;
    }

    void (async () => {
      try {
        const { data, error } = await supabase
          .from('event_proposals')
          .select('event_id')
          .in('event_id', events.map((event) => event.id));
        if (!active) return;
        if (error) {
          console.error('Status proposal setiap event gagal dimuat.', error);
          setProposalStatusError(getErrorMessage(error));
          return;
        }
        setEventsWithProposals(new Set(((data as Array<{ event_id: string }> | null) ?? []).map((proposal) => proposal.event_id)));
        setProposalStatusError('');
      } catch (error) {
        if (!active) return;
        console.error('Status proposal setiap event gagal dimuat.', error);
        setProposalStatusError(getErrorMessage(error));
      }
    })();

    return () => { active = false; };
  }, [events, refreshKey]);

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
      onNotice('Pilih Event Dan File Proposal Terlebih Dahulu.', 'error');
      return;
    }
    const mimeType = getProposalMimeType(newFile);
    if (!mimeType) {
      onNotice('Format File Harus PDF Atau Word (.docx).', 'error');
      return;
    }
    if (newFile.size > MAX_FILE_SIZE) {
      onNotice('Ukuran File Maksimal 25 MB.', 'error');
      return;
    }
    if (!title.trim()) {
      onNotice('Nama Proposal Wajib Diisi.', 'error');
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
      setShowUploadForm(false);
      if (newFileInputRef.current) newFileInputRef.current.value = '';
      setRefreshKey((value) => value + 1);
      onNotice('Proposal Berhasil Diunggah.', 'success');
    } catch (error) {
      console.error('Proposal event gagal diunggah.', error);
      onNotice(`Proposal Gagal Diunggah: ${getErrorMessage(error)}`, 'error');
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
      onNotice('Nama Proposal Wajib Diisi.', 'error');
      return;
    }
    const mimeType = replacementFile ? getProposalMimeType(replacementFile) : null;
    if (replacementFile && !mimeType) {
      onNotice('Format File Harus PDF Atau Word (.docx).', 'error');
      return;
    }
    if (replacementFile && replacementFile.size > MAX_FILE_SIZE) {
      onNotice('Ukuran File Maksimal 25 MB.', 'error');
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
          cleanupWarning = ' File Versi Lama Belum Berhasil Dibersihkan Dari Penyimpanan.';
        }
      }

      setEditProposal(null);
      setReplacementFile(null);
      setRefreshKey((value) => value + 1);
      onNotice(`Perubahan Proposal Berhasil Disimpan.${cleanupWarning}`, cleanupWarning ? 'warning' : 'success');
    } catch (error) {
      console.error('Perubahan proposal event gagal disimpan.', error);
      onNotice(`Perubahan Proposal Gagal Disimpan: ${getErrorMessage(error)}`, 'error');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(proposal: EventProposal) {
    const confirmed = await confirm(`Hapus "${proposal.title}" Dari Arsip Event Ini? File Yang Dihapus Tidak Dapat Dipulihkan.`, {
      title: 'Hapus Proposal',
      confirmLabel: 'Hapus Proposal',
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
        onNotice(`Arsip Dihapus, Tetapi File Penyimpanan Gagal Dibersihkan: ${getErrorMessage(storageError)}`, 'warning');
      } else {
        onNotice('Proposal Berhasil Dihapus.', 'success');
      }
    } catch (error) {
      console.error('Proposal event gagal dihapus.', error);
      onNotice(`Proposal Gagal Dihapus: ${getErrorMessage(error)}`, 'error');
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
      onNotice(`Preview Proposal Gagal Dibuka: ${getErrorMessage(error)}`, 'error');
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
      onNotice(`Proposal Gagal Diunduh: ${getErrorMessage(error)}`, 'error');
    }
  }

  const isDocxPreview = preview?.proposal.mime_type === FILE_TYPES.docx;

  return (
    <div className="space-y-4">
      <WorkspacePageHeader
        eyebrow="Menu Lainnya · Event Workspace"
        title="Arsip Proposal Event"
        subtitle="Pilih Event Untuk Melihat Dan Mengelola Proposal."
      />

      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <label htmlFor="proposal-event" className="label-field">Pilih Event</label>
        <div className="mt-1">
          <SearchableEventSelect
            options={events.map((event) => ({
              id: event.id,
              title: event.title,
              subtitle: formatDate(event.date),
              poster: event.poster,
              statusLabel: eventsWithProposals.has(event.id) ? 'Ada Proposal' : undefined,
              statusIcon: eventsWithProposals.has(event.id) ? FileCheck2 : undefined,
              statusIconClassName: 'text-emerald-600',
            }))}
            id="proposal-event"
            value={selectedEventId}
            onChange={(value) => {
              if (value !== 'all') {
                setSelectedEventId(value);
                setShowUploadForm(false);
                setTitle('');
                setDescription('');
                setNewFile(null);
                if (newFileInputRef.current) newFileInputRef.current.value = '';
              }
            }}
            allLabel="Pilih Event"
            emptyLabel="Pilih Event"
            ariaLabel="Pilih Event Proposal"
            searchPlaceholder="Cari Nama Event..."
            noResultsLabel="Event Tidak Ditemukan."
            includeAllOption={false}
          />
        </div>
        {proposalStatusError && <p role="status" className="mt-2 text-xs font-medium text-amber-700">Status Proposal Event Belum Dapat Dimuat: {proposalStatusError}</p>}
        {!selectedEvent && <p className="mt-2 text-xs text-slate-500">Pilih Event Untuk Melihat Arsip Proposal.</p>}
      </section>

      {selectedEvent && (
        <>
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate text-base font-extrabold text-slate-900">{selectedEvent.title}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{loading ? 'Memuat...' : `${proposals.length} Proposal`}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:opacity-60" aria-label="Muat Ulang Arsip Proposal" title="Muat Ulang Arsip Proposal">
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowUploadForm((visible) => !visible)}
                  aria-expanded={showUploadForm}
                  aria-controls="event-proposal-upload-form"
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3 text-sm font-bold text-white transition hover:bg-blue-800"
                >
                  {showUploadForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  {showUploadForm ? 'Tutup' : 'Tambah'}
                </button>
              </div>
            </div>

            {showUploadForm && <form id="event-proposal-upload-form" onSubmit={(event) => void handleUpload(event)} className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
              <label className="label-field block">Nama Proposal
                <input className="input-field mt-1" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Contoh: Proposal Sponsor Utama" maxLength={160} required />
              </label>
              <label className="label-field block">File PDF Atau Word
                <input ref={newFileInputRef} className="input-field mt-1" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={handleNewFileChange} required />
                <span className="mt-1 block text-xs font-normal text-slate-500">Maksimal 25 MB</span>
              </label>
              <details className="text-sm">
                <summary className="cursor-pointer font-semibold text-slate-600">Tambah Keterangan (Opsional)</summary>
                <textarea className="input-field mt-2 min-h-20" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Catatan Tentang Proposal" maxLength={1000} />
              </details>
              {newFile && <p className="truncate text-xs text-slate-500">{newFile.name} · {formatFileSize(newFile.size)}</p>}
              <button type="submit" disabled={uploading || !newFile} className="btn-primary inline-flex min-h-10 w-full items-center justify-center gap-2">
                <Upload className="h-4 w-4" /> {uploading ? 'Mengunggah...' : 'Unggah Proposal'}
              </button>
            </form>}

            {loading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-5 text-center text-sm font-semibold text-slate-500">Memuat Proposal...</div>
            ) : loadError ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                Arsip Proposal Gagal Dimuat: {loadError}. Pastikan Migrasi Database Proposal Sudah Diterapkan.
              </div>
            ) : proposals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-center">
                <p className="text-sm font-semibold text-slate-600">Belum Ada Proposal Untuk Event Ini.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {proposals.map((proposal) => (
                  <article key={proposal.id} className="flex min-w-0 flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText className="h-5 w-5 shrink-0 text-blue-700" />
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-bold text-slate-900">{proposal.title}</h3>
                        <p className="mt-0.5 truncate text-xs text-slate-500">{proposal.file_name} · {formatFileSize(proposal.file_size)}</p>
                        {proposal.description && <p className="mt-1 line-clamp-1 text-xs text-slate-600">{proposal.description}</p>}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center justify-end gap-0.5 sm:ml-auto">
                      <button type="button" onClick={() => void openPreview(proposal)} disabled={previewingId === proposal.id} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50" aria-label={`Preview ${proposal.title}`} title="Preview">
                        <Eye className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => void handleDownload(proposal)} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-blue-50 hover:text-blue-700" aria-label={`Unduh ${proposal.title}`} title="Unduh">
                        <Download className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => openEdit(proposal)} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-blue-50 hover:text-blue-700" aria-label={`Edit ${proposal.title}`} title="Edit">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => void handleDelete(proposal)} disabled={deletingId === proposal.id} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50" aria-label={`Hapus ${proposal.title}`} title="Hapus">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <AdminModal open={Boolean(editProposal)} onClose={() => { if (!savingEdit) setEditProposal(null); }} title="Edit Proposal" titleEyebrow="Arsip Event" size="md">
        {editProposal && <form onSubmit={(event) => void handleSaveEdit(event)} className="space-y-4">
          <label className="label-field block">Nama Proposal
            <input className="input-field mt-1" value={editTitle} onChange={(event) => setEditTitle(event.target.value)} maxLength={160} required />
          </label>
          <label className="label-field block">Keterangan <span className="font-normal text-slate-400">(Opsional)</span>
            <textarea className="input-field mt-1 min-h-24" value={editDescription} onChange={(event) => setEditDescription(event.target.value)} maxLength={1000} />
          </label>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-bold text-slate-700">File Saat Ini</p>
            <p className="mt-1 break-all text-xs text-slate-600">{editProposal.file_name}</p>
            <label className="label-field mt-3 block">Ganti File <span className="font-normal text-slate-400">(Opsional, PDF Atau DOCX, Maks. 25 MB)</span>
              <input ref={replacementInputRef} className="input-field mt-1" type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => setReplacementFile(event.target.files?.[0] ?? null)} />
            </label>
            {replacementFile && <p className="mt-2 text-xs text-slate-600">File baru: {replacementFile.name} · {formatFileSize(replacementFile.size)}</p>}
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setEditProposal(null)} disabled={savingEdit} className="btn-secondary min-h-11">Batal</button>
            <button type="submit" disabled={savingEdit} className="btn-primary inline-flex min-h-11 items-center justify-center gap-2">
              <Pencil className="h-4 w-4" /> {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>}
      </AdminModal>

      <AdminModal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview?.proposal.title ?? 'Preview Proposal'}
        titleEyebrow={isDocxPreview ? 'Preview Word' : 'Preview PDF'}
        size="xl"
        panelClassName="proposal-preview-modal sm:!max-w-6xl"
        bodyClassName="!flex !min-h-0 !flex-1 !flex-col !overflow-hidden !p-2 sm:!p-4"
      >
        {preview && <div className="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col gap-3">
          {isDocxPreview
            ? <DocxPreview key={preview.proposal.id} url={preview.url} />
            : <iframe title={`Preview ${preview.proposal.title}`} src={`${preview.url}#view=FitH&toolbar=1&navpanes=0`} className="min-h-0 w-full min-w-0 flex-1 rounded-xl border border-slate-200 bg-white" referrerPolicy="no-referrer" />}
          <div className="flex shrink-0 flex-col gap-2 rounded-xl bg-blue-50 p-3 sm:flex-row sm:items-center sm:justify-between">
            {isDocxPreview
              ? <p className="text-xs leading-5 text-blue-900">Untuk Mengedit Isi, Download Dan Buka File Ini Di Microsoft Word Atau LibreOffice, Lalu Unggah Versi Terbaru.</p>
              : <p className="text-xs leading-5 text-blue-900">Untuk Mengganti Isi Proposal PDF, Unggah Versi Terbaru Lewat Menu Edit / Ganti File.</p>}
            <button type="button" onClick={() => void handleDownload(preview.proposal)} className="btn-secondary inline-flex min-h-10 w-full shrink-0 items-center justify-center gap-2 sm:w-auto">
              <Download className="h-4 w-4" /> Download
            </button>
          </div>
        </div>}
      </AdminModal>
    </div>
  );
}
