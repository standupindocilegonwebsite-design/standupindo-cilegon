import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { acquireBodyScrollLock } from '@/lib/body-scroll-lock';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  titleEyebrow?: string;
  titleLayout?: 'inline' | 'stacked';
  headerClassName?: string;
  titleClassName?: string;
  titleEyebrowClassName?: string;
  closeButtonClassName?: string;
  closeAnimationMs?: number;
  ariaLabel?: string;
  headerContent?: React.ReactNode;
  panelClassName?: string;
  bodyClassName?: string;
  portalContainer?: HTMLElement | null;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  mobilePresentation?: 'centered' | 'bottom-sheet';
}

export function Modal({ open, onClose, title, titleEyebrow, titleLayout = 'inline', headerClassName = '', titleClassName = '', titleEyebrowClassName = '', closeButtonClassName = '', closeAnimationMs, ariaLabel, headerContent, panelClassName = '', bodyClassName = '', portalContainer, children, size = 'md', mobilePresentation = 'centered' }: ModalProps) {
  const isMobileBottomSheet = mobilePresentation === 'bottom-sheet';
  const effectiveCloseAnimationMs = closeAnimationMs ?? (isMobileBottomSheet ? 220 : 0);
  const modalRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const sheetDragRef = useRef<{ pointerId: number; startY: number; startedAt: number } | null>(null);
  const [present, setPresent] = useState(open);
  const [closing, setClosing] = useState(false);
  const [sheetDragY, setSheetDragY] = useState(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const isVisible = effectiveCloseAnimationMs > 0 ? open || present : open;

  useEffect(() => {
    if (open) {
      setPresent(true);
      setClosing(false);
      setSheetDragY(0);
      setIsDraggingSheet(false);
      sheetDragRef.current = null;
      return undefined;
    }
    if (!present) return undefined;

    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : effectiveCloseAnimationMs;
    if (duration === 0) {
      setPresent(false);
      setClosing(false);
      return undefined;
    }

    setClosing(true);
    const timer = window.setTimeout(() => {
      setPresent(false);
      setClosing(false);
    }, duration);
    return () => window.clearTimeout(timer);
  }, [effectiveCloseAnimationMs, open, present]);

  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const handleSheetPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isMobileBottomSheet || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    sheetDragRef.current = { pointerId: event.pointerId, startY: event.clientY, startedAt: performance.now() };
    setIsDraggingSheet(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleSheetPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = sheetDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setSheetDragY(Math.max(0, event.clientY - drag.startY));
  };

  const finishSheetDrag = (event: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const drag = sheetDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    sheetDragRef.current = null;
    setIsDraggingSheet(false);
    const distance = Math.max(0, event.clientY - drag.startY);
    const elapsed = Math.max(1, performance.now() - drag.startedAt);
    const dismissDistance = Math.min(140, Math.max(72, window.innerHeight * 0.18));
    const shouldDismiss = !cancelled && (
      distance >= dismissDistance ||
      (distance >= 44 && distance / elapsed >= 0.65)
    );

    setSheetDragY(0);
    if (shouldDismiss) onCloseRef.current();
  };

  useEffect(() => {
    if (!isVisible) return;

    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCloseRef.current();
    const releaseBodyScrollLock = acquireBodyScrollLock();
    const visualViewport = window.visualViewport;
    let animationFrame = 0;
    const updateViewport = () => {
      cancelAnimationFrame(animationFrame);
      animationFrame = requestAnimationFrame(() => {
        const top = visualViewport?.offsetTop ?? 0;
        const height = visualViewport?.height ?? window.innerHeight;
        modalRef.current?.style.setProperty('--modal-viewport-top', `${top}px`);
        modalRef.current?.style.setProperty('--modal-viewport-height', `${height}px`);
      });
    };

    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', updateViewport);
    visualViewport?.addEventListener('resize', updateViewport);
    visualViewport?.addEventListener('scroll', updateViewport);
    updateViewport();

    return () => {
      cancelAnimationFrame(animationFrame);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', updateViewport);
      visualViewport?.removeEventListener('resize', updateViewport);
      visualViewport?.removeEventListener('scroll', updateViewport);
      releaseBodyScrollLock();
    };
  }, [isVisible]);

  if (!isVisible) return null;
  const useDefaultBrandSheetHeader = isMobileBottomSheet && !headerClassName;
  const maxW = size === 'sm' ? 'sm:max-w-sm' : size === 'lg' ? 'sm:max-w-2xl' : size === 'xl' ? 'sm:max-w-5xl' : 'sm:max-w-md';
  const containerPresentationClass = isMobileBottomSheet
    ? 'items-end justify-center px-0 py-0 sm:items-center sm:px-4 sm:py-4'
    : 'items-center justify-center overflow-y-auto px-3 py-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-4';
  const panelPresentationClass = isMobileBottomSheet
    ? 'max-h-[85vh] max-h-[85dvh] rounded-t-[1.5rem] rounded-b-none border-x-0 border-b-0 sm:rounded-2xl sm:border'
    : 'max-h-[calc(var(--modal-viewport-height,100dvh)_-_2rem)] animate-scale-in';
  const panelAnimationClass = closing
    ? isMobileBottomSheet
      ? 'animate-bottom-sheet-out sm:animate-scale-out'
      : 'time-queue-modal-panel-exit'
    : isMobileBottomSheet
      ? 'animate-bottom-sheet-in motion-reduce:animate-none sm:animate-scale-in'
      : 'animate-scale-in';
  const mobileSheetHeaderClassName = useDefaultBrandSheetHeader
    ? '!bg-gradient-to-br !from-blue-700 !via-blue-800 !to-blue-900 !px-4 !pb-3 !pt-3 sm:!bg-white sm:!bg-none sm:!from-transparent sm:!via-transparent sm:!to-transparent sm:!px-6 sm:!pb-3 sm:!pt-0'
    : '';
  const mobileSheetTitleClassName = useDefaultBrandSheetHeader
    ? '!font-black !text-white sm:!font-extrabold sm:!text-slate-900'
    : '';
  const mobileSheetEyebrowClassName = useDefaultBrandSheetHeader
    ? '!text-blue-100 sm:!text-blue-700'
    : '';
  const mobileSheetCloseButtonClassName = useDefaultBrandSheetHeader
    ? '!bg-white/15 !text-white hover:!bg-white/25 hover:!text-white sm:!bg-slate-100 sm:!text-slate-600 sm:hover:!bg-slate-200 sm:hover:!text-slate-900'
    : '';
  const closeButton = (
    <button
      onClick={onClose}
      className={`ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition hover:bg-slate-200 hover:text-slate-900 ${mobileSheetCloseButtonClassName} ${closeButtonClassName}`}
      aria-label="Tutup"
    >
      <X className="h-5 w-5" />
    </button>
  );

  return createPortal(
    <div ref={modalRef} className={`fixed inset-x-0 z-[1000] flex overflow-y-auto ${containerPresentationClass} ${closing ? 'pointer-events-none' : ''}`} style={{ top: 'var(--modal-viewport-top, 0px)', height: 'var(--modal-viewport-height, 100dvh)' }} role="dialog" aria-modal="true" aria-label={ariaLabel ?? title}>
      <div className={`absolute inset-0 bg-slate-900/50 backdrop-blur-sm ${closing ? isMobileBottomSheet ? 'animate-bottom-sheet-backdrop-out' : 'time-queue-modal-backdrop-exit' : 'animate-fade-in'}`} onClick={onClose} style={sheetDragY > 0 ? { opacity: Math.max(0, 1 - sheetDragY / 280) } : undefined} />
      <div className={`relative z-10 mx-auto flex w-full max-w-[100vw] flex-col overflow-hidden rounded-[1.5rem] border border-blue-300 bg-white text-slate-900 shadow-[0_26px_80px_rgba(11,31,68,0.3)] ${panelPresentationClass} ${panelAnimationClass} ${isMobileBottomSheet ? isDraggingSheet ? 'transition-none' : 'transition-transform duration-200 ease-out' : ''} ${maxW} sm:max-h-[min(90dvh,680px)] ${panelClassName}`} style={sheetDragY > 0 ? { transform: `translate3d(0, ${sheetDragY}px, 0)` } : undefined}>
        <div className={`sticky top-0 z-10 shrink-0 bg-white px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-6 sm:pb-3 sm:pt-0 ${isMobileBottomSheet ? '!pt-3 sm:!pt-0' : ''} ${mobileSheetHeaderClassName} ${headerClassName}`}>
          {isMobileBottomSheet && <div
            aria-hidden="true"
            className="mx-auto mb-2 mt-1 flex h-5 w-14 touch-none select-none items-center justify-center sm:hidden"
            onPointerDown={handleSheetPointerDown}
            onPointerMove={handleSheetPointerMove}
            onPointerUp={(event) => finishSheetDrag(event)}
            onPointerCancel={(event) => finishSheetDrag(event, true)}
            onLostPointerCapture={(event) => finishSheetDrag(event, true)}
          >
            <span className="h-1 w-10 rounded-full bg-white/70" />
          </div>}
          {titleLayout === 'stacked' ? (
            <>
              <div className="flex items-center justify-between gap-3">
                {titleEyebrow && <p className={`text-[9px] font-extrabold uppercase tracking-[0.16em] text-blue-700 ${mobileSheetEyebrowClassName} ${titleEyebrowClassName}`}>{titleEyebrow}</p>}
                {closeButton}
              </div>
              {title && <h3 className={`mt-1 text-base font-extrabold leading-tight tracking-[-0.03em] text-slate-900 sm:text-xl ${mobileSheetTitleClassName} ${titleClassName}`}>{title}</h3>}
            </>
          ) : (
            <div className="flex items-center justify-between gap-3">
              {title && <div className="min-w-0 flex-1">
                {titleEyebrow && <p className={`mb-0.5 text-[9px] font-extrabold uppercase tracking-[0.16em] text-blue-700 ${mobileSheetEyebrowClassName} ${titleEyebrowClassName}`}>{titleEyebrow}</p>}
                <h3 className={`text-base font-extrabold leading-tight tracking-[-0.03em] text-slate-900 sm:text-xl ${mobileSheetTitleClassName} ${titleClassName}`}>{title}</h3>
              </div>}
              {closeButton}
            </div>
          )}
          {headerContent && <div className="mt-2">{headerContent}</div>}
        </div>
        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 ${isMobileBottomSheet ? 'pb-[calc(1.25rem+env(safe-area-inset-bottom))]' : 'pb-5'} [touch-action:pan-y] sm:px-6 sm:pb-6 ${bodyClassName}`}>
          {children}
        </div>
      </div>
    </div>
    , portalContainer ?? document.body,
  );
}
