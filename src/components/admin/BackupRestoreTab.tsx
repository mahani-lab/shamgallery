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
  authToken?: string;
  backupData: SiteBackupPayload['data'];
  onRestoreBackup: (payload: SiteBackupPayload) => Promise<void> | void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

export const BackupRestoreTab: React.FC<BackupRestoreTabProps> = ({
  authToken,
  backupData,
  onRestoreBackup,
  onNotify,
}) => {
  const [pendingRestore, setPendingRestore] = useState<{
    payload: SiteBackupPayload;
    summary: BackupParseSummary;
    fileName: string;
  } | null>(null);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [downloadingSql, setDownloadingSql] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleDownloadMysqlSql = async () => {
    setDownloadingSql(true);
    setParseError(null);
    try {
      const res = await fetch('/api/admin/backup/mysql-sql', {
        method: 'POST',
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'تهیه خروجی SQL ناموفق بود.');
      }
      const sqlText = await res.text();
      const blob = new Blob([sqlText], { type: 'application/sql;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const dateStamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `sham-gallery-mysql-${dateStamp}.sql`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      const msg = 'فایل دیتابیس MySQL (.sql) آماده ایمپورت در phpMyAdmin سی‌پنل دانلود شد.';
      setStatusMessage(msg);
      onNotify?.(msg, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'دریافت فایل SQL ناموفق بود.';
      setParseError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setDownloadingSql(false);
    }
  };

  const handleDownloadFullBackup = async () => {
    setDownloadingBackup(true);
    setParseError(null);
    try {
      let payload: SiteBackupPayload | null = null;
      if (authToken) {
        const res = await fetch('/api/admin/backup', {
          method: 'POST',
          credentials: 'include',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          payload = (await res.json()) as SiteBackupPayload;
        }
      }
      if (!payload) {
        payload = createSiteBackupPayload(backupData);
      }

      const jsonString = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const dateStamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `sham-gallery-backup-v3-${dateStamp}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      const successMsg =
        payload.version === '3.0' && payload.secrets
          ? 'فایل بکاپ کامل نسخه ۳.۰ (شامل تمام داده‌ها، تراکنش‌های مالی، تنظیمات پیامک و کلیدهای امنیتی) دانلود شد.'
          : 'فایل بکاپ کامل کل اطلاعات سایت با موفقیت دانلود شد.';
      setStatusMessage(successMsg);
      onNotify?.(successMsg, 'success');
      setTimeout(() => setStatusMessage(null), 5500);
    } catch {
      setParseError('دریافت فایل بکاپ کامل از سرور ناموفق بود.');
      onNotify?.('دریافت فایل بکاپ کامل از سرور ناموفق بود.', 'error');
    } finally {
      setDownloadingBackup(false);
    }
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

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setRestoringBackup(true);
    setParseError(null);
    try {
      await onRestoreBackup(pendingRestore.payload);
      setStatusMessage(
        `کل سایت از فایل «${pendingRestore.fileName}» با تمام محصولات، سفارش‌ها، هزینه‌ها، کاربران و کلیدهای امنیتی بازیابی شد.`
      );
      setPendingRestore(null);
    } catch (err) {
      setParseError(
        err instanceof Error && err.message
          ? err.message
          : 'بازیابی فایل بکاپ روی سرور ناموفق بود.'
      );
    } finally {
      setRestoringBackup(false);
    }
  };

  const currentStats = [
    { label: 'محصولات و موجودی‌ها', count: backupData.products.length },
    { label: 'سفارش‌های ثبت‌شده', count: backupData.orders.length },
    { label: 'هزینه‌ها و تراکنش‌های مالی', count: backupData.expenses?.length || 0 },
    { label: 'تیکت‌های پشتیبانی', count: backupData.tickets.length },
    { label: 'کاربران و نقش‌ها', count: backupData.managedUsers.length },
    { label: 'درگاه‌های پرداخت', count: backupData.paymentGateways.length },
  ];

  return (
    <div className="space-y-6">
      {/* Live Snapshot Overview & Download Full Backup */}
      <div className="silk-card rounded-3xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#C99E67]/25">
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-bold text-[#142542] flex items-center gap-2">
              <DatabaseBackup className="w-5 h-5 text-[#A87D47]" />
              <span>پشتیبان‌گیری کامل از کل سایت (نسخه ۳.۰ شامل اطلاعات حساس)</span>
            </h3>
            <p className="text-xs text-[#526583] leading-relaxed">
              تمامی محصولات، سفارش‌ها، تراکنش‌ها و هزینه‌ها، تیکت‌ها، کاربران و رمزها، تنظیمات پنل پیامکی، کلیدهای درگاه و API، سئو، آنالیتیکس و طراحی‌های زنده در یک فایل JSON دارای امضای یکپارچگی ذخیره می‌شوند.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={downloadingBackup}
              onClick={handleDownloadFullBackup}
              className="px-5 py-3 rounded-full gold-gradient-btn text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{downloadingBackup ? 'در حال آماده‌سازی بکاپ...' : 'دانلود فایل بکاپ کامل JSON'}</span>
            </button>
            <button
              type="button"
              data-testid="download-mysql-sql-btn"
              disabled={downloadingSql}
              onClick={handleDownloadMysqlSql}
              className="px-5 py-3 rounded-full bg-[#0A1830] hover:bg-[#14294A] text-[#F5DFB5] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <DatabaseBackup className="w-4 h-4 text-[#C99E67]" />
              <span>{downloadingSql ? 'در حال تولید SQL...' : 'خروجی دیتابیس MySQL (.sql)'}</span>
            </button>
          </div>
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
              <div className="flex items-center gap-2 flex-wrap">
                <FileJson className="w-5 h-5 text-[#E2C391]" />
                <span className="text-sm font-bold text-[#F5DFB5]">
                  فایل بکاپ آماده بازیابی: {pendingRestore.fileName}
                </span>
                {pendingRestore.summary.hasSecrets && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-[10px] font-bold">
                    نسخه ۳.۰ کامل (با رمزها و کلیدهای امنیتی)
                  </span>
                )}
              </div>
              <span className="text-[11px] font-mono text-white/75" dir="ltr">
                {pendingRestore.payload.exportedAt.slice(0, 19).replace('T', ' ')}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-center text-xs">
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
                  {toPersianDigits(pendingRestore.summary.expenses)}
                </p>
                <p className="text-[11px] text-white/75">تراکنش مالی</p>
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
                  disabled={restoringBackup}
                  onClick={() => setPendingRestore(null)}
                  className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  disabled={restoringBackup}
                  onClick={handleConfirmRestore}
                  className="px-5 py-2 rounded-full gold-gradient-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{restoringBackup ? 'در حال بازیابی...' : 'بازیابی کامل اطلاعات سایت'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
