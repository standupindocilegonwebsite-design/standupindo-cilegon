import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Cropper from 'react-easy-crop';
import 'react-easy-crop/react-easy-crop.css';
import { Check, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { getImageFileExtension, processImageForUpload, type ImageProcessingProfile } from '@/lib/image-processing';
import { useAppDialog } from '@/components/ui/AppDialogProvider';

type CropArea = { x: number; y: number; width: number; height: number };
type LogoPointer = { x: number; y: number };
type LogoGesture =
  | { type: 'drag'; pointerId: number; lastX: number; lastY: number }
  | { type: 'pinch'; pointerIds: [number, number]; startDistance: number; startZoom: number }
  | null;

function loadCropImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Gambar tidak dapat dibaca untuk dipotong.'));
    image.src = src;
  });
}

async function createCroppedPhoto(src: string, area: CropArea): Promise<Blob> {
  const image = await loadCropImage(src);
  const scale = Math.min(1280 / area.width, 1280 / area.height, 1);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(area.width * scale));
  canvas.height = Math.max(1, Math.round(area.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Browser tidak dapat memproses foto ini.');
  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error('Pemotongan foto gagal.')),
      'image/jpeg',
      0.9,
    );
  });
}

async function createAdjustedLogo(src: string, zoom: number, position: { x: number; y: number }): Promise<Blob> {
  const image = await loadCropImage(src);
  const size = 640;
  const scale = (size * 0.92 * zoom) / Math.max(image.naturalWidth, image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Browser tidak dapat memproses logo ini.');
  context.drawImage(image, (size - width) / 2 + position.x, (size - height) / 2 + position.y, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error('Penyesuaian logo gagal.')),
      'image/png',
    );
  });
}

async function uploadPhoto(folder: string, file: Blob, type: string, bucket: string): Promise<string> {
  const fileName = `${crypto.randomUUID()}.${getImageFileExtension(type)}`;
  const uploadPath = `${folder}/${fileName}`;
  const { error } = await supabase.storage.from(bucket).upload(uploadPath, file, {
    cacheControl: '31536000',
    upsert: false,
    contentType: type,
  });
  if (error) throw error;
  return supabase.storage.from(bucket).getPublicUrl(uploadPath).data.publicUrl;
}

export function PhotoCropper({ src, originalFile, folder, bucket = 'standupindo-media', processingProfile, cropAspect, cropToFrame = false, adjustLogo = false, onSave, onCancel }: { src: string; originalFile: File; folder: string; bucket?: string; processingProfile: ImageProcessingProfile; cropAspect?: number; cropToFrame?: boolean; adjustLogo?: boolean; onSave: (url: string, cardUrl?: string) => void | Promise<void>; onCancel: () => void }) {
  const { showAlert } = useAppDialog();
  const [saving, setSaving] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [logoPosition, setLogoPosition] = useState({ x: 0, y: 0 });
  const [croppedArea, setCroppedArea] = useState<CropArea | null>(null);
  const [cropSize, setCropSize] = useState<{ width: number; height: number } | null>(null);
  const cropViewportRef = useRef<HTMLDivElement>(null);
  const logoPointersRef = useRef(new Map<number, LogoPointer>());
  const logoGestureRef = useRef<LogoGesture>(null);

  useEffect(() => {
    const viewport = cropViewportRef.current;
    if (!viewport) return;
    const resizeObserver = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (adjustLogo) {
        const cropSize = Math.min(width * 0.92, height * 0.92);
        setCropSize({ width: cropSize, height: cropSize });
      } else {
        const aspect = cropAspect ?? 3 / 5;
        const cropWidth = Math.min(width * 0.94, height * 0.94 * aspect);
        setCropSize({ width: cropWidth, height: cropWidth / aspect });
      }
    });
    resizeObserver.observe(viewport);
    return () => resizeObserver.disconnect();
  }, [adjustLogo, cropAspect]);

  async function handleSave() {
    setSaving(true);
    try {
      if (adjustLogo) {
        const logo = await createAdjustedLogo(src, zoom, logoPosition);
        const logoUrl = await uploadPhoto(folder, logo, 'image/png', bucket);
        await onSave(logoUrl);
        return;
      }

      let croppedImage: Blob | null = null;
      if (cropAspect && !cropToFrame) {
        if (!croppedArea) throw new Error('Tunggu sampai pratinjau foto siap, lalu coba simpan lagi.');
        croppedImage = await createCroppedPhoto(src, croppedArea);
      }
      const fileToProcess = croppedImage
        ? new File([croppedImage], `banner.${getImageFileExtension(croppedImage.type)}`, { type: croppedImage.type })
        : originalFile;
      const processedFile = await processImageForUpload(fileToProcess, processingProfile, croppedImage ?? originalFile);
      const photoUrl = await uploadPhoto(folder, processedFile, processedFile.type, bucket);
      let cardUrl: string | undefined;
      if (cropToFrame) {
        if (!croppedArea) throw new Error('Tunggu sampai pratinjau foto siap, lalu coba simpan lagi.');
        const cardPhoto = await createCroppedPhoto(src, croppedArea);
        cardUrl = await uploadPhoto(folder, cardPhoto, cardPhoto.type, bucket);
      }
      await onSave(photoUrl, cardUrl);
    } catch (error) {
      console.error('Failed to save profile image', error);
      const detail = error instanceof Error ? ` ${error.message}` : '';
      await showAlert(`Gagal menyimpan foto.${detail}`, { title: 'Foto Gagal Disimpan', variant: 'error' });
    } finally {
      setSaving(false);
    }
  }

  function handleLogoPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    const pointers = logoPointersRef.current;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const active = [...pointers.entries()].slice(0, 2);

    if (active.length === 2) {
      const [first, second] = active;
      logoGestureRef.current = {
        type: 'pinch',
        pointerIds: [first[0], second[0]],
        startDistance: Math.hypot(second[1].x - first[1].x, second[1].y - first[1].y),
        startZoom: zoom,
      };
    } else {
      logoGestureRef.current = { type: 'drag', pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY };
    }
  }

  function handleLogoPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const pointers = logoPointersRef.current;
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const gesture = logoGestureRef.current;

    if (gesture?.type === 'drag' && gesture.pointerId === event.pointerId) {
      const bounds = event.currentTarget.getBoundingClientRect();
      const scaleToCanvas = 640 / bounds.width;
      const deltaX = (event.clientX - gesture.lastX) * scaleToCanvas;
      const deltaY = (event.clientY - gesture.lastY) * scaleToCanvas;
      logoGestureRef.current = { ...gesture, lastX: event.clientX, lastY: event.clientY };
      setLogoPosition((position) => ({
        x: Math.max(-240, Math.min(240, position.x + deltaX)),
        y: Math.max(-240, Math.min(240, position.y + deltaY)),
      }));
      return;
    }

    if (gesture?.type === 'pinch' && gesture.pointerIds.includes(event.pointerId)) {
      const first = pointers.get(gesture.pointerIds[0]);
      const second = pointers.get(gesture.pointerIds[1]);
      if (!first || !second) return;
      const distance = Math.hypot(second.x - first.x, second.y - first.y);
      const zoomFromGesture = gesture.startZoom * distance / Math.max(gesture.startDistance, 1);
      setZoom(Math.max(0.7, Math.min(1.8, zoomFromGesture)));
    }
  }

  function handleLogoPointerEnd(event: React.PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const pointers = logoPointersRef.current;
    pointers.delete(event.pointerId);
    const remaining = [...pointers.entries()];

    if (remaining.length >= 2) {
      const [first, second] = remaining;
      logoGestureRef.current = {
        type: 'pinch',
        pointerIds: [first[0], second[0]],
        startDistance: Math.hypot(second[1].x - first[1].x, second[1].y - first[1].y),
        startZoom: zoom,
      };
    } else if (remaining.length === 1) {
      const [pointerId, point] = remaining[0];
      logoGestureRef.current = { type: 'drag', pointerId, lastX: point.x, lastY: point.y };
    } else {
      logoGestureRef.current = null;
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center overflow-hidden overscroll-contain md:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm" onClick={() => { if (!saving) onCancel(); }} />
      <div className="relative z-10 flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden border-slate-200 bg-white shadow-[0_24px_60px_rgba(15,23,42,0.3)] md:h-auto md:max-h-[min(94dvh,900px)] md:max-w-3xl md:rounded-[28px] md:border">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:px-5 md:pt-3">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-700">{adjustLogo ? 'Logo' : cropAspect ? 'Gambar Banner' : 'Foto Profil'}</p>
            <h3 className="mt-0.5 text-base font-black text-slate-900 sm:text-lg">{adjustLogo ? 'Sesuaikan tampilan logo' : cropAspect ? 'Atur Posisi Foto Banner' : cropToFrame ? 'Atur foto Komika' : 'Atur foto'}</h3>
          </div>
          <button type="button" onClick={onCancel} disabled={saving} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 active:scale-95 disabled:opacity-50" aria-label="Tutup crop foto">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 overflow-hidden overscroll-contain bg-slate-50 px-2 py-2 sm:px-4">
          {adjustLogo ? (
            <div
              ref={cropViewportRef}
              className="relative flex min-h-0 w-full flex-1 touch-none items-center justify-center overflow-hidden md:max-h-[min(58dvh,520px)]"
            >
              {cropSize && (
                <div
                  className="relative aspect-square max-h-full max-w-full overflow-hidden border-2 border-white bg-[#000000] shadow-[0_8px_24px_rgba(15,23,42,0.12)] ring-1 ring-blue-500"
                  style={{ width: cropSize.width, height: cropSize.height }}
                  onPointerDown={handleLogoPointerDown}
                  onPointerMove={handleLogoPointerMove}
                  onPointerUp={handleLogoPointerEnd}
                  onPointerCancel={handleLogoPointerEnd}
                  onWheel={(event) => {
                    event.preventDefault();
                    setZoom((current) => Math.max(0.7, Math.min(1.8, current - event.deltaY * 0.001)));
                  }}
                  aria-label="Area logo yang akan disimpan"
                >
                  <img
                    src={src}
                    alt="Pratinjau logo"
                    className="pointer-events-none h-full w-full select-none object-contain"
                    draggable={false}
                    style={{
                      transform: `translate(${(logoPosition.x / 640) * 100}%, ${(logoPosition.y / 640) * 100}%) scale(${0.92 * zoom})`,
                    }}
                  />
                </div>
              )}
            </div>
          ) : cropToFrame || cropAspect ? (
            <>
              <div ref={cropViewportRef} className="relative min-h-0 w-full max-w-[520px] flex-1 overflow-hidden rounded-[22px] bg-[#000000] shadow-lg md:max-h-[min(76dvh,720px)]">
                {cropSize && <Cropper
                  image={src}
                  crop={crop}
                  zoom={zoom}
                  aspect={cropAspect ?? 3 / 5}
                  cropSize={cropSize}
                  minZoom={cropAspect ? 0.25 : 1}
                  maxZoom={cropAspect ? 3 : undefined}
                  objectFit="contain"
                  onCropChange={setCrop}
                  onZoomChange={setZoom}
                  onCropComplete={(_, area) => setCroppedArea(area)}
                  classes={{ cropAreaClassName: 'member-photo-crop-area' }}
                  showGrid={false}
                  restrictPosition
                />}
              </div>
              <p className="shrink-0 text-center text-xs text-slate-600">Geser untuk mengatur posisi · Scroll atau cubit untuk zoom</p>
              {cropAspect && (
                <div className="w-full max-w-sm shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="banner-photo-zoom" className="text-xs font-bold text-slate-700">Ukuran Foto</label>
                    <span className="min-w-12 rounded-lg bg-blue-50 px-2 py-1 text-center text-xs font-extrabold text-blue-700">{Math.round(zoom * 100)}%</span>
                  </div>
                  <input
                    id="banner-photo-zoom"
                    type="range"
                    min="25"
                    max="300"
                    step="1"
                    value={Math.round(zoom * 100)}
                    onChange={(event) => setZoom(Number(event.target.value) / 100)}
                    className="mt-1 h-8 w-full touch-pan-y accent-blue-600"
                    aria-label="Atur ukuran foto banner"
                  />
                </div>
              )}
            </>
          ) : (
            <div className="flex h-[min(52dvh,460px)] w-full items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-[#000000]">
              <img src={src} alt="Pratinjau foto profil utuh" className="h-full w-full object-contain" />
            </div>
          )}
        </div>

        <div className="flex shrink-0 gap-2 border-t border-slate-100 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:justify-end sm:px-5 sm:pb-4">
          <button type="button" onClick={onCancel} disabled={saving} className="btn-secondary min-h-11 min-w-0 flex-1 whitespace-nowrap rounded-xl px-3 text-sm active:scale-[0.98] disabled:opacity-50 sm:flex-none sm:min-w-32 sm:px-5">Batal</button>
          <button type="button" onClick={() => void handleSave()} disabled={saving} className="btn-primary min-h-11 min-w-0 flex-1 whitespace-nowrap rounded-xl px-3 text-sm active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 sm:flex-none sm:min-w-36 sm:px-5">
            {saving ? 'Menyimpan...' : <><Check className="h-4 w-4" /> {adjustLogo ? 'Simpan Logo' : 'Simpan'}</>}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
