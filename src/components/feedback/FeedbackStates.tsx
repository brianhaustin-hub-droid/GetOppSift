import React, { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { Button } from '../buttons/Button';

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center py-14 px-6 text-center"
    >
      <div className="w-8 h-8 rounded-full border-2 border-[#ECECF5] border-t-[#4055F5] animate-spin mb-3" />
      <p className="text-sm font-medium text-[#737B91]">{label}</p>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-8 sm:p-12 text-center max-w-2xl mx-auto">
      {icon && (
        <div className="w-12 h-12 rounded-2xl bg-[#F0EBFF] text-[#4055F5] inline-flex items-center justify-center mb-4">
          {icon}
        </div>
      )}
      <h3 className="font-display text-xl font-semibold text-[#18213F] mb-2">
        {title}
      </h3>
      <p className="text-[15px] leading-relaxed text-[#737B91] mb-6 max-w-lg mx-auto">
        {description}
      </p>
      {action && <div className="flex flex-wrap justify-center gap-3">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load content',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl bg-rose-50/70 border border-rose-200 p-6 sm:p-8 text-center max-w-xl mx-auto"
    >
      <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 inline-flex items-center justify-center mb-3">
        <AlertCircle className="w-5 h-5" />
      </div>
      <h3 className="font-display text-lg font-semibold text-[#18213F] mb-1.5">
        {title}
      </h3>
      <p className="text-sm text-[#737B91] mb-5">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try Again
        </Button>
      )}
    </div>
  );
}

export function ConfigurationNotice({
  title,
  description,
  missingSettings,
}: {
  title: string;
  description: string;
  missingSettings?: string[];
}) {
  return (
    <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 sm:p-5 text-left">
      <div className="flex items-start gap-3">
        <div className="w-8 h-8 rounded-lg bg-[#F0EBFF] text-[#713CEB] inline-flex items-center justify-center shrink-0 mt-0.5">
          <Info className="w-4 h-4" />
        </div>
        <div className="space-y-1.5 min-w-0">
          <h4 className="font-display text-sm font-semibold text-[#18213F]">{title}</h4>
          <p className="text-xs leading-relaxed text-[#737B91]">{description}</p>
          {missingSettings && missingSettings.length > 0 && (
            <div className="pt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs font-mono-data text-[#4055F5]">
              {missingSettings.map((setting) => (
                <span key={setting}>{setting}</span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#18213F]/35 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="oppsift-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white border border-[#ECECF5] shadow-[0_24px_60px_-16px_rgba(24,33,63,0.25)] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 id="oppsift-modal-title" className="font-display text-lg font-semibold text-[#18213F]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#737B91] hover:text-[#18213F] hover:bg-[#F8F8FF] focus-visible:outline-2 focus-visible:outline-[#4055F5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useToast();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-20 sm:top-auto sm:bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[#4055F5] shrink-0" />
          );

        return (
          <div
            key={toast.id}
            className="pointer-events-none rounded-2xl bg-white border border-[#ECECF5] shadow-[0_12px_32px_-8px_rgba(24,33,63,0.16)] p-4 flex items-start gap-3"
          >
            <div className="mt-0.5">{icon}</div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-[#18213F]">{toast.title}</p>
              {toast.description && (
                <p className="text-xs text-[#737B91] mt-0.5 leading-relaxed">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="pointer-events-auto w-7 h-7 inline-flex items-center justify-center rounded-lg text-[#737B91] hover:text-[#18213F] hover:bg-[#F8F8FF] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
