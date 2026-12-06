import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileJson,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { SiteBackupPayload } from '../../types/store';
import {
  BackupParseSummary,
  createSiteBackupPayload,
  parseAndValidateSiteBackup,
  toPersianDigits,
} from '../../utils/storeLogic';

interface BackupRestoreTabProps {
  backupData: SiteBackupPayload['data'];
  onRestoreBackup: (payload: SiteBackupPayload) => void;
}

export const BackupRestoreTab: React.FC<BackupRestoreTabProps> = ({
  backupData,
  onRestoreBackup,
}) => {
  const [pendingRestore, setPendingRestore] = useState<{
    payload: SiteBackupPayload;
    summary: BackupParseSummary;
    fileName: string;
  } | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleDownloadFullBackup = () => {
    const payload = createSiteBackupPayload(backupData);
    const jsonString = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `sham-gallery-backup-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatusMessage('فایل بکاپ کامل کل اطلاعات سایت با موفقیت دانلود شد.');
    setTimeout(() => setStatusMessage(null), 5000);
  };

  const handleUploadBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setStatusMessage(null);

    const reader = new FileReader();
    reader.onload = () => {
      const rawText = typeof reader.result === 'string' ? reader.result : '';
      const result = parseAndValidateSiteBackup(rawText);
      if (result.ok === false) {
        setPendingRestore(null);
        setParseError(result.error);
        return;
      }
      setPendingRestore({
        payload: result.payload,
        summary: result.summary,
        fileName: file.name,
      });
    };
    reader.onerror = () => {
      setParseError('خطا در خواندن فایل انتخاب‌شده.');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore) return;
    onRestoreBackup(pendingRestore.payload);
    setStatusMessage(
      `کل سایت از فایل «${pendingRestore.fileName}» با تمام محصولات، سفارش‌ها، کاربران و تنظیمات بازیابی شد.`
    );
    setPendingRestore(null);
    setParseError(null);
  };

  const currentStats = [
    { label: 'محصولات و موجودی‌ها', count: backupData.products.length },
    { label: 'سفارش‌های ثبت‌شده', count: backupData.orders.length },
    { label: 'تیکت‌های پشتیبانی', count: backupData.tickets.length },
    { label: 'کاربران و نقش‌ها', count: backupData.managedUsers.length },
    { label: 'باکس‌های المنتور', count: backupData.appearance.customBlocks.length },
    { label: 'درگاه‌ها و افزونه‌ها', count: backupData.paymentGateways.length + backupData.wpPlugins.length },
  ];

  return (
    <div className="space-y-6">
      {/* Live Snapshot Overview & Download Full Backup */}
      <div className="silk-card rounded-3xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#C99E67]/25">
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-bold text-[#142542] flex items-center gap-2">
              <DatabaseBackup className="w-5 h-5 text-[#A87D47]" />
              <span>پشتیبان‌گیری کامل از کل سایت (Full Site Backup)</span>
            </h3>
            <p className="text-xs text-[#526583] leading-relaxed">
              تمامی محصولات و موجودی رنگ و سایز، سفارش‌ها، تیکت‌ها، کاربران و دسترسی‌ها، تنظیمات سئو، درگاه‌ها، افزونه‌ها و طراحی‌های المنتور در یک فایل JSON ذخیره می‌شوند.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadFullBackup}
            className="px-5 py-3 rounded-full gold-gradient-btn text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>دانلود فایل بکاپ کامل سایت</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {currentStats.map((item) => (
            <div
              key={item.label}
              className="p-3.5 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/20 text-center space-y-1"
            >
              <p className="text-xl font-extrabold text-[#142542] tabular-nums">
                {toPersianDigits(item.count)}
              </p>
              <p className="text-[11px] font-semibold text-[#526583]">{item.label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Upload & Full Site Restore */}
      <div className="silk-card rounded-3xl p-6 space-y-5">
        <div className="space-y-1">
          <h3 className="text-base sm:text-lg font-bold text-[#142542] flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-[#A87D47]" />
            <span>بازیابی کل سایت از فایل پشتیبان (Restore)</span>
          </h3>
          <p className="text-xs text-[#526583]">
            در صورت حذف تصادفی اطلاعات یا خرابی تنظیمات، فایل بکاپ (.json) خود را انتخاب و بارگذاری کنید تا کل سایت به وضعیت زمان بکاپ برگردد.
          </p>
        </div>

        <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-[#C99E67]/50 bg-[#FAF5EC] hover:bg-[#F3EBD9]/50 transition-colors cursor-pointer text-center">
          <Upload className="w-8 h-8 text-[#A87D47]" />
          <span className="text-sm font-bold text-[#142542]">
            انتخاب و آپلود فایل بکاپ (.json)
          </span>
          <span className="text-xs text-[#64748B]">
            فایل خروجی گرفته‌شده از همین بخش را انتخاب کنید
          </span>
          <input
            type="file"
            accept=".json,application/json"
            onChange={handleUploadBackupFile}
            aria-label="انتخاب فایل بکاپ سایت"
            className="hidden"
          />
        </label>

        {parseError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-700">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}

        {statusMessage && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{statusMessage}</span>
          </div>
        )}

        {pendingRestore && (
          <div className="p-5 rounded-2xl bg-[#0A1830] text-white space-y-4 border border-[#E2C391]/50">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/15">
              <div className="flex items-center gap-2">
                <FileJson className="w-5 h-5 text-[#E2C391]" />
                <span className="text-sm font-bold text-[#F5DFB5]">
                  فایل بکاپ آماده بازیابی: {pendingRestore.fileName}
                </span>
              </div>
              <span className="text-[11px] font-mono text-white/75" dir="ltr">
                {pendingRestore.payload.exportedAt.slice(0, 19).replace('T', ' ')}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center text-xs">
              <div className="p-2.5 rounded-xl bg-white/10">
                <p className="font-extrabold text-[#F5DFB5] tabular-nums">
                  {toPersianDigits(pendingRestore.summary.products)}
                </p>
                <p className="text-[11px] text-white/75">محصول</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white/10">
                <p className="font-extrabold text-[#F5DFB5] tabular-nums">
                  {toPersianDigits(pendingRestore.summary.orders)}
                </p>
                <p className="text-[11px] text-white/75">سفارش</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white/10">
                <p className="font-extrabold text-[#F5DFB5] tabular-nums">
                  {toPersianDigits(pendingRestore.summary.users)}
                </p>
                <p className="text-[11px] text-white/75">کاربر</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white/10">
                <p className="font-extrabold text-[#F5DFB5] tabular-nums">
                  {toPersianDigits(pendingRestore.summary.tickets)}
                </p>
                <p className="text-[11px] text-white/75">تیکت</p>
              </div>
              <div className="p-2.5 rounded-xl bg-white/10">
                <p className="font-extrabold text-[#F5DFB5] tabular-nums">
                  {toPersianDigits(pendingRestore.summary.blocks)}
                </p>
                <p className="text-[11px] text-white/75">باکس المنتور</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-amber-200 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>با تأیید بازیابی، تمام داده‌های فعلی جایگزین این نسخه بکاپ می‌شوند.</span>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingRestore(null)}
                  className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRestore}
                  className="px-5 py-2 rounded-full gold-gradient-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>بازیابی کامل اطلاعات سایت</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
