import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, Info, TriangleAlert } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';

type DialogVariant = 'info' | 'warning' | 'error';

interface DialogOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  variant?: DialogVariant;
}

interface DialogRequest extends DialogOptions {
  kind: 'alert' | 'confirm';
  message: string;
  resolve: (confirmed: boolean) => void;
}

interface AppDialogContextValue {
  confirm: (message: string, options?: DialogOptions) => Promise<boolean>;
  showAlert: (message: string, options?: DialogOptions) => Promise<void>;
}

const AppDialogContext = createContext<AppDialogContextValue | null>(null);

const VARIANT_STYLES: Record<DialogVariant, { icon: typeof Info; className: string; iconClassName: string }> = {
  info: { icon: Info, className: 'border-blue-200 bg-blue-50 text-blue-900', iconClassName: 'text-blue-600' },
  warning: { icon: TriangleAlert, className: 'border-amber-200 bg-amber-50 text-amber-900', iconClassName: 'text-amber-600' },
  error: { icon: AlertCircle, className: 'border-rose-200 bg-rose-50 text-rose-900', iconClassName: 'text-rose-600' },
};

export function AppDialogProvider({ children }: { children: ReactNode }) {
  const [activeDialog, setActiveDialog] = useState<DialogRequest | null>(null);
  const activeDialogRef = useRef<DialogRequest | null>(null);
  const queuedDialogs = useRef<DialogRequest[]>([]);

  const enqueue = useCallback((request: DialogRequest) => {
    if (activeDialogRef.current) {
      queuedDialogs.current.push(request);
      return;
    }
    activeDialogRef.current = request;
    setActiveDialog(request);
  }, []);

  const confirm = useCallback((message: string, options: DialogOptions = {}) => new Promise<boolean>((resolve) => {
    enqueue({
      ...options,
      kind: 'confirm',
      title: options.title ?? 'Konfirmasi Aksi',
      message,
      resolve,
    });
  }), [enqueue]);

  const showAlert = useCallback((message: string, options: DialogOptions = {}) => new Promise<void>((resolve) => {
    enqueue({
      ...options,
      kind: 'alert',
      title: options.title ?? 'Informasi',
      message,
      resolve: () => resolve(),
    });
  }), [enqueue]);

  const resolveActiveDialog = useCallback((confirmed: boolean) => {
    const current = activeDialogRef.current;
    if (!current) return;
    current.resolve(confirmed);
    const next = queuedDialogs.current.shift() ?? null;
    activeDialogRef.current = next;
    setActiveDialog(next);
  }, []);

  useEffect(() => () => {
    activeDialogRef.current?.resolve(false);
    queuedDialogs.current.forEach((request) => request.resolve(false));
    queuedDialogs.current = [];
    activeDialogRef.current = null;
  }, []);

  const variant = activeDialog?.variant ?? (activeDialog?.destructive ? 'warning' : 'info');
  const style = VARIANT_STYLES[variant];
  const Icon = style.icon;

  return (
    <AppDialogContext.Provider value={{ confirm, showAlert }}>
      {children}
      <Modal
        open={Boolean(activeDialog)}
        onClose={() => resolveActiveDialog(false)}
        title={activeDialog?.title}
        size="sm"
        mobilePresentation="bottom-sheet"
        headerClassName="!bg-gradient-to-br !from-blue-700 !via-blue-800 !to-blue-900 !px-4 !pb-3 !pt-3 sm:!px-6 sm:!pb-4 sm:!pt-4"
        titleClassName="!text-lg !font-black !text-white sm:!text-xl [overflow-wrap:anywhere]"
        closeButtonClassName="!bg-white/15 !text-white hover:!bg-white/25 hover:!text-white"
      >
        {activeDialog && <div className="space-y-4">
          <div className={`flex items-start gap-3 rounded-2xl border p-4 text-sm font-semibold leading-6 ${style.className}`}>
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconClassName}`} aria-hidden="true" />
            <p className="min-w-0 whitespace-pre-line">{activeDialog.message}</p>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {activeDialog.kind === 'confirm' && <button type="button" onClick={() => resolveActiveDialog(false)} className="btn-secondary min-h-11 w-full sm:w-auto">
              {activeDialog.cancelLabel ?? 'Batal'}
            </button>}
            <button
              type="button"
              onClick={() => resolveActiveDialog(true)}
              className={`${activeDialog.destructive ? 'bg-red-600 hover:bg-red-700 focus-visible:ring-red-300' : 'bg-blue-700 hover:bg-blue-800 focus-visible:ring-blue-300'} min-h-11 w-full rounded-xl px-4 py-2.5 text-sm font-extrabold text-white shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 sm:w-auto`}
            >
              {activeDialog.confirmLabel ?? (activeDialog.kind === 'alert' ? 'Mengerti' : 'Ya, lanjutkan')}
            </button>
          </div>
        </div>}
      </Modal>
    </AppDialogContext.Provider>
  );
}

// The provider and its context hook intentionally share this module.
// eslint-disable-next-line react-refresh/only-export-components
export function useAppDialog() {
  const context = useContext(AppDialogContext);
  if (!context) throw new Error('useAppDialog harus digunakan di dalam AppDialogProvider.');
  return context;
}
