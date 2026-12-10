import React, { useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ResetSectionButtonProps {
  label?: string;
  confirmText?: string;
  onConfirm: () => void | Promise<void>;
  variant?: 'subtle' | 'danger';
  disabled?: boolean;
}

export const ResetSectionButton: React.FC<ResetSectionButtonProps> = ({
  label = 'بازنشانی آمار این بخش',
  confirmText = 'همه آمار و داده‌های تستی این بخش صفر شود؟',
  onConfirm,
  variant = 'subtle',
  disabled = false,
}) => {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  if (confirming) {
    return (
      <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-xs">
        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
        <span className="font-bold text-rose-900">{confirmText}</span>
        <button
          type="button"
          disabled={busy}
          onClick={handleConfirm}
          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
        >
          {busy ? 'در حال صفر کردن...' : 'بله، صفر کن'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setConfirming(false)}
          className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
        >
          انصراف
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => setConfirming(true)}
      className={
        variant === 'danger'
          ? 'inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50'
          : 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50'
      }
    >
      <RotateCcw className="w-3.5 h-3.5" />
      <span>{label}</span>
    </button>
  );
};
