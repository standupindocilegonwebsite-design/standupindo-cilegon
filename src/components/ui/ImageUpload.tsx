import { useEffect, useRef, useState } from 'react';
import { Upload, X, ImageIcon, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PhotoCropper } from '@/components/ui/PhotoCropper';
import { getImageFileExtension, processImageForUpload, validateImageFile, type ImageProcessingProfile } from '@/lib/image-processing';
import { useAppDialog } from '@/components/ui/AppDialogProvider';

interface ImageUploadProps {
  label: string;
  folder: string;
  bucket?: string;
  value: string;
  onChange: (url: string) => void;
  aspect?: 'square' | 'portrait' | 'landscape' | 'auto';
  objectFit?: 'cover' | 'contain';
  required?: boolean;
  onUploadingChange?: (uploading: boolean) => void;
  compact?: boolean;
  avatar?: boolean;
  onPreview?: () => void;
  skipCrop?: boolean;
  cropAspect?: number;
  processingProfile?: ImageProcessingProfile;
  cropToFrame?: boolean;
  adjustLogo?: boolean;
  onSaveImmediately?: (photoUrl: string | null, cardPhotoUrl: string | null) => Promise<void>;
  cleanupOnUnmount?: boolean;
  seamlessPreview?: boolean;
}

export function ImageUpload({ label, folder, bucket = 'standupindo-media', value, onChange, aspect = 'auto', objectFit = 'cover', required = false, onUploadingChange, compact = false, avatar = false, onPreview, skipCrop = false, cropAspect, processingProfile, cropToFrame = false, adjustLogo = false, onSaveImmediately, cleanupOnUnmount = false, seamlessPreview = false }: ImageUploadProps) {
  const { confirm } = useAppDialog();
  const inputRef = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [pendingCropSrc, setPendingCropSrc] = useState<string | null>(null);
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const effectiveProcessingProfile = processingProfile
    ?? (avatar ? 'avatar' : folder.toLowerCase().includes('history') ? 'history-proof' : folder === 'partners' ? 'logo' : 'poster');

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const aspectClass = aspect === 'square' ? 'aspect-square' : aspect === 'portrait' ? 'aspect-[3/4]' : aspect === 'landscape' ? 'aspect-video' : 'aspect-[4/3]';
  const objectFitClass = objectFit === 'contain' ? 'object-contain' : 'object-cover';

  function validate(file: File): string | null {
    return validateImageFile(file);
  }

  async function uploadFile(file: File) {
    const vErr = validate(file);
    if (vErr) { setError(vErr); return; }
    setError('');
    if (skipCrop) {
      setUploading(true);
      onUploadingChange?.(true);
      try {
        const processedFile = await processImageForUpload(file, effectiveProcessingProfile);
        const extension = getImageFileExtension(processedFile.type);
        const uploadPath = `${folder}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from(bucket).upload(uploadPath, processedFile, { cacheControl: '31536000', upsert: false, contentType: processedFile.type });
        if (uploadError) throw uploadError;
        if (cleanupOnUnmount && !mounted.current) {
          const { error: cleanupError } = await supabase.storage.from(bucket).remove([uploadPath]);
          if (cleanupError) console.error(`${label} yang selesai diupload setelah form ditutup gagal dibersihkan.`, { uploadPath, cleanupError });
          return;
        }
        const { data } = supabase.storage.from(bucket).getPublicUrl(uploadPath);
        onChange(data.publicUrl);
      } catch (uploadFailure) {
        const detail = uploadFailure instanceof Error ? uploadFailure.message : 'Kesalahan tidak diketahui.';
        console.error(`${label} gagal diupload.`, uploadFailure);
        if (mounted.current || !cleanupOnUnmount) setError(`Foto gagal diupload: ${detail}`);
      } finally {
        setUploading(false);
        onUploadingChange?.(false);
      }
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setPendingCropFile(file);
    setPendingCropSrc(objectUrl);
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void uploadFile(file);
    e.target.value = '';
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void uploadFile(file);
  }

  async function handleRemove() {
    if (value && !await confirm('Hapus foto ini?', { title: 'Hapus Foto?', destructive: true, confirmLabel: 'Ya, Hapus' })) return;
    setError('');
    if (!onSaveImmediately) {
      onChange('');
      return;
    }
    setUploading(true);
    onUploadingChange?.(true);
    try {
      await onSaveImmediately(null, null);
    } catch (removeFailure) {
      const detail = removeFailure instanceof Error ? ` ${removeFailure.message}` : '';
      setError(`Foto gagal dihapus.${detail}`);
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
    }
  }

  return (
    <div>
      {!avatar && !compact && <label className="label-field">
        {label}
        {required && <span className="ml-1 text-red-500">*</span>}
      </label>}

      {avatar ? (
        <div className="relative h-20 w-20">
          <button type="button" onClick={() => value && onPreview ? onPreview() : inputRef.current?.click()} disabled={uploading} className="group flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-[#000000] text-blue-600 ring-2 ring-blue-100 transition hover:ring-blue-300 disabled:opacity-60" aria-label={value ? 'Lihat foto profil' : 'Pilih foto profil'}>
            {value ? <img src={value} alt="Foto profil" className="h-full w-full object-contain" /> : <ImageIcon className="h-8 w-8" />}
          </button>
          <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className="absolute -bottom-1 -right-1 flex h-9 w-9 touch-manipulation items-center justify-center rounded-full border-2 border-white bg-blue-600 text-white shadow-lg transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60" aria-label={value ? 'Ganti foto profil' : 'Pilih foto profil'} title={value ? 'Ganti foto profil' : 'Pilih foto profil'}><Upload className="h-4 w-4" /></button>
          {uploading && <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-white/70"><span className="h-5 w-5 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" /></span>}
          {value && <button type="button" onClick={() => void handleRemove()} disabled={uploading} className="absolute -left-1 -top-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-red-600 text-white shadow-md transition hover:bg-red-700 disabled:opacity-50" aria-label="Hapus foto profil" title="Hapus foto profil"><X className="h-4 w-4" /></button>}
        </div>
      ) : compact ? (
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#000000] ring-1 ring-slate-200">
            {value ? <img src={value} alt={`Preview ${label}`} className={`h-full w-full ${objectFitClass}`} /> : <ImageIcon className="h-6 w-6 text-slate-300" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-700">{label}{required && <span className="ml-1 text-red-500">*</span>}</p>
            <p className="mt-0.5 text-xs text-slate-500">JPG, PNG, WEBP · Maks. 5 MB</p>
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-blue-700 disabled:opacity-50">{uploading ? 'Mengupload...' : value ? 'Ganti Foto' : 'Upload Foto'}</button>
              {value && <button type="button" onClick={handleRemove} disabled={uploading} className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50">Hapus</button>}
            </div>
          </div>
        </div>
      ) : value ? (
        <div className="space-y-3">
          <div className={`relative overflow-hidden bg-[#000000] ${seamlessPreview ? '' : 'rounded-xl ring-1 ring-slate-200'} ${aspectClass}`}>
            <img src={value} alt="Preview" className={`h-full w-full ${objectFitClass}`} />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className="flex-1 rounded-lg bg-slate-100 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 disabled:opacity-50">
              Ganti
            </button>
            <button type="button" onClick={handleRemove} disabled={uploading} className="flex-1 rounded-lg bg-red-50 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50">
              Hapus
            </button>
          </div>
          {adjustLogo && <p className="text-xs leading-relaxed text-slate-500">Pilih Ganti untuk menyesuaikan ukuran dan posisi logo.</p>}
        </div>
      ) : (
        <div
          onClick={() => !uploading && inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed py-10 text-center transition ${dragOver ? 'border-blue-400 bg-blue-50' : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-slate-100'} ${uploading ? 'pointer-events-none opacity-60' : ''}`}
        >
          {uploading ? (
            <div className="flex flex-col items-center gap-2">
              <span className="h-8 w-8 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" />
              <p className="text-sm font-semibold text-slate-500">Mengupload...</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                <Upload className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-slate-700">Klik untuk memilih gambar</p>
              <p className="text-xs text-slate-400">atau drag & drop ke sini</p>
              <p className="mt-1 text-xs text-slate-400">JPG, PNG, WEBP · Maks. 5 MB</p>
              {adjustLogo && <p className="max-w-56 text-xs leading-relaxed text-blue-700">Setelah memilih gambar, atur ukuran dan posisinya di pratinjau.</p>}
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="mt-2 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 ring-1 ring-red-200">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          <button onClick={() => setError('')} className="ml-auto text-red-400 hover:text-red-600"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {pendingCropSrc && pendingCropFile && (
        <PhotoCropper
          src={pendingCropSrc}
          originalFile={pendingCropFile}
          folder={folder}
          bucket={bucket}
          processingProfile={effectiveProcessingProfile}
          cropAspect={cropAspect}
          cropToFrame={cropToFrame}
          adjustLogo={adjustLogo}
          onSave={async (url, cardUrl) => {
            if (onSaveImmediately) await onSaveImmediately(url, cardUrl ?? null);
            else onChange(url);
            setPendingCropSrc(null);
            setPendingCropFile(null);
            if (pendingCropSrc.startsWith('blob:')) URL.revokeObjectURL(pendingCropSrc);
          }}
          onCancel={() => {
            setPendingCropSrc(null);
            setPendingCropFile(null);
            if (pendingCropSrc.startsWith('blob:')) URL.revokeObjectURL(pendingCropSrc);
          }}
        />
      )}

      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFile} className="hidden" />
    </div>
  );
}

export function ImageFallback({ src, alt, className, iconClassName }: { src: string | null | undefined; alt: string; className?: string; iconClassName?: string }) {
  if (src) {
    return <img src={src} alt={alt} className={className} />;
  }
  return (
    <div className={`flex items-center justify-center bg-slate-100 ${className}`}>
      <ImageIcon className={iconClassName ?? 'h-8 w-8 text-slate-300'} />
    </div>
  );
}
