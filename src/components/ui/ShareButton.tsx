import { useCallback, useEffect, useRef, useState } from 'react';
import { Send, Check } from 'lucide-react';

interface ShareButtonProps {
  title: string;
  text: string;
  url: string;
  image?: string | null;
  imageFileName?: string;
  className?: string;
}

export function ShareButton({ title, text, url, image, imageFileName = 'standupindo-share-image', className = '' }: ShareButtonProps) {
  const [feedback, setFeedback] = useState<'copied' | 'downloaded' | 'error' | null>(null);
  const [imageFile, setImageFile] = useState<{ image: string; file: File } | null>(null);
  const imageFileRequest = useRef<{ image: string; promise: Promise<File | null>; controller: AbortController } | null>(null);

  const prepareImageFile = useCallback(async (): Promise<File | null> => {
    if (!image || typeof navigator === 'undefined') return null;
    const cachedImageFile = imageFile;
    if (cachedImageFile && cachedImageFile.image === image) return cachedImageFile.file;
    if (imageFileRequest.current?.image === image) return imageFileRequest.current.promise;

    const requestInfo = { image, promise: Promise.resolve<File | null>(null), controller: new AbortController() };
    const request = (async () => {
      try {
        const response = await fetch(image, { signal: requestInfo.controller.signal });
        if (!response.ok) throw new Error(`Gagal mengambil gambar untuk dibagikan (${response.status}).`);
        const imageBlob = await response.blob();
        if (!imageBlob.type.startsWith('image/')) throw new Error('File yang akan dibagikan bukan gambar.');

        const extension = imageBlob.type === 'image/png' ? 'png' : imageBlob.type === 'image/webp' ? 'webp' : 'jpg';
        const candidate = new File([imageBlob], `${imageFileName}.${extension}`, { type: imageBlob.type });
        setImageFile({ image, file: candidate });
        return candidate;
      } catch (error) {
        if ((error as DOMException)?.name !== 'AbortError') console.error('Gagal menyiapkan poster untuk dibagikan.', error);
        return null;
      } finally {
        if (imageFileRequest.current === requestInfo) imageFileRequest.current = null;
      }
    })();
    requestInfo.promise = request;
    imageFileRequest.current = requestInfo;
    return request;
  }, [image, imageFile, imageFileName]);

  useEffect(() => {
    if (image) void prepareImageFile();
    return () => imageFileRequest.current?.controller.abort();
  }, [image, prepareImageFile]);

  async function downloadImageFile(file: File) {
    const objectUrl = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    try {
      await navigator.clipboard.writeText(text.includes(url) ? text : `${text}\n${url}`);
    } catch (error) {
      console.error('Gagal menyalin teks dan link untuk dibagikan.', error);
    }
    setFeedback('downloaded');
  }

  async function handleShare() {
    setFeedback(null);
    const cachedImageFile = imageFile;
    const shareImageFile = cachedImageFile && cachedImageFile.image === image
      ? cachedImageFile.file
      : image ? await prepareImageFile() : null;

    if (image && !shareImageFile) {
      setFeedback('error');
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        if (shareImageFile && typeof navigator.canShare === 'function' && !navigator.canShare({ files: [shareImageFile] })) {
          await downloadImageFile(shareImageFile);
          return;
        }
        const shareRequest = navigator.share({
          title,
          text,
          ...(!text.includes(url) ? { url } : {}),
          ...(shareImageFile ? { files: [shareImageFile] } : {}),
        });
        await shareRequest;
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
        console.error('Gagal membuka native share sheet.', err);
        if (shareImageFile) {
          await downloadImageFile(shareImageFile);
          return;
        }
        return;
      }
    }
    if (shareImageFile) {
      await downloadImageFile(shareImageFile);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setFeedback('copied');
      setTimeout(() => setFeedback(null), 2500);
    } catch (error) {
      console.error('Gagal menyalin link untuk dibagikan.', error);
      setFeedback('error');
    }
  }

  const feedbackMessage = feedback === 'copied'
    ? 'Link berhasil disalin'
    : feedback === 'downloaded'
      ? 'Poster diunduh dan teks siap dibagikan'
      : feedback === 'error'
        ? 'Poster gagal disiapkan untuk dibagikan'
        : 'Bagikan';

  return (
    <button
      onClick={handleShare}
      aria-label={feedbackMessage}
      title={feedbackMessage}
      onPointerEnter={() => void prepareImageFile()}
      onFocus={() => void prepareImageFile()}
      className={`inline-flex items-center justify-center rounded-xl border border-blue-200 bg-white p-2.5 text-blue-800 shadow-sm transition-all hover:border-blue-400 hover:bg-blue-50 active:scale-[0.98] ${className}`}
    >
      {feedback === 'copied' || feedback === 'downloaded' ? (
        <Check className="h-4 w-4 text-green-600" />
      ) : (
        <Send className={`h-4 w-4 ${feedback === 'error' ? 'text-red-600' : 'text-blue-600'}`} />
      )}
      <span className="sr-only" aria-live="polite">{feedbackMessage}</span>
    </button>
  );
}
