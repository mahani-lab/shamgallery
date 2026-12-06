import React, { useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Image as ImageIcon,
  Lock,
  Plus,
  Send,
  ShoppingCart,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AbandonedCartRecord,
  AdminNotification,
  BlockPlacement,
  MediaAsset,
  PageId,
  ScheduledBanner,
  SecuritySettings,
  SiteBackupPayload,
} from '../../types/store';
import { formatToman, toPersianDigits } from '../../utils/storeLogic';
import { BackupRestoreTab } from './BackupRestoreTab';
import { ResetSectionButton } from './ResetSectionButton';

interface SecurityMaintenanceTabProps {
  securitySettings: SecuritySettings;
  mediaLibrary: MediaAsset[];
  abandonedCarts: AbandonedCartRecord[];
  scheduledBanners: ScheduledBanner[];
  adminNotifications: AdminNotification[];
  backupData: SiteBackupPayload['data'];
  onSaveSecurity: (next: SecuritySettings, summary: string) => void;
  onSaveMedia: (next: MediaAsset[], summary: string) => void;
  onSaveAbandonedCarts: (next: AbandonedCartRecord[], summary: string) => void;
  onSaveScheduledBanners: (next: ScheduledBanner[], summary: string) => void;
  onClearNotification: (id: string) => void;
  onRestoreBackup: (payload: SiteBackupPayload) => void;
  onResetSectionStats?: () => void | Promise<void>;
  onResetAllSiteStats?: () => void | Promise<void>;
}

export const SecurityMaintenanceTab: React.FC<SecurityMaintenanceTabProps> = ({
  securitySettings,
  mediaLibrary,
  abandonedCarts,
  scheduledBanners,
  adminNotifications,
  backupData,
  onSaveSecurity,
  onSaveMedia,
  onSaveAbandonedCarts,
  onSaveScheduledBanners,
  onClearNotification,
  onRestoreBackup,
  onResetSectionStats,
  onResetAllSiteStats,
}) => {
  const [mediaName, setMediaName] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerPlacement, setBannerPlacement] = useState<BlockPlacement>('header-top');
  const [bannerStart, setBannerStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [bannerEnd, setBannerEnd] = useState('2027-03-20');
  const [feedback, setFeedback] = useState<string | null>(null);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleUploadMediaFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const asset: MediaAsset = {
          id: `med-${Date.now()}`,
          name: file.name,
          url: reader.result,
          type: file.type.startsWith('video') ? 'video' : 'image',
          uploadedAt: 'هم‌اکنون',
        };
        onSaveMedia([asset, ...mediaLibrary], `آپلود فایل رسانه «${asset.name}»`);
        notify(`فایل «${asset.name}» به کتابخانه رسانه اضافه شد.`);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAddMediaUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaName.trim() || !mediaUrl.trim()) return;
    const asset: MediaAsset = {
      id: `med-${Date.now()}`,
      name: mediaName.trim(),
      url: mediaUrl.trim(),
      type: 'image',
      uploadedAt: 'هم‌اکنون',
    };
    onSaveMedia([asset, ...mediaLibrary], `افزودن تصویر «${asset.name}»`);
    setMediaName('');
    setMediaUrl('');
    notify('رسانه جدید ثبت شد.');
  };

  const handleAddBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerTitle.trim()) return;
    const created: ScheduledBanner = {
      id: `bnr-${Date.now()}`,
      title: bannerTitle.trim(),
      subtitle: bannerSubtitle.trim(),
      placement: bannerPlacement,
      startsAt: bannerStart,
      endsAt: bannerEnd,
      targetPage: 'shop' as PageId,
      active: true,
    };
    onSaveScheduledBanners(
      [created, ...scheduledBanners],
      `ایجاد بنر زمان‌بندی‌شده «${created.title}»`
    );
    setBannerTitle('');
    setBannerSubtitle('');
    notify('بنر زمان‌بندی‌شده ثبت شد.');
  };

  return (
    <div className="space-y-6">
      {/* Security Settings */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#0A1830]" />
            <span>امنیت ورود مدیران، تایید دو مرحله‌ای (2FA) و هشدارهای بحرانی</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {feedback && (
              <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{feedback}</span>
              </span>
            )}
            {onResetSectionStats && (
              <ResetSectionButton
                label="صفر کردن هشدارها و سبدهای رهاشده"
                confirmText="هشدارها، سبدهای رهاشده و لاگ‌های امنیتی صفر شود؟"
                onConfirm={onResetSectionStats}
              />
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 font-bold cursor-pointer">
            <span>الزامی‌بودن تایید دو مرحله‌ای (2FA)</span>
            <input
              type="checkbox"
              checked={securitySettings.twoFactorRequiredForAdmins}
              onChange={(e) => {
                onSaveSecurity(
                  { ...securitySettings, twoFactorRequiredForAdmins: e.target.checked },
                  'تغییر تنظیم تایید دو مرحله‌ای مدیران'
                );
                notify('تنظیم تایید دو مرحله‌ای به‌روزرسانی شد.');
              }}
            />
          </label>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
            <span className="font-bold">حداکثر تلاش ناموفق ورود</span>
            <input
              type="number"
              min={3}
              max={10}
              dir="ltr"
              value={securitySettings.maxFailedLoginAttempts}
              onChange={(e) =>
                onSaveSecurity(
                  { ...securitySettings, maxFailedLoginAttempts: Number(e.target.value) || 5 },
                  'تغییر آستانه قفل ورود'
                )
              }
              className="w-16 px-2 py-1 rounded bg-white border border-slate-200 text-center font-bold"
            />
          </div>
          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 font-bold cursor-pointer">
            <span>بکاپ خودکار دوره‌ای ({toPersianDigits(securitySettings.autoBackupIntervalHours)} ساعت)</span>
            <input
              type="checkbox"
              checked={securitySettings.autoBackupEnabled}
              onChange={(e) =>
                onSaveSecurity(
                  { ...securitySettings, autoBackupEnabled: e.target.checked },
                  'تغییر وضعیت بکاپ خودکار'
                )
              }
            />
          </label>
        </div>

        {/* Critical Alerts Feed */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <p className="font-extrabold text-slate-900 flex items-center gap-1.5">
            <BellRing className="w-4 h-4 text-amber-600" />
            <span>هشدارهای مهم پرداخت، موجودی و امنیت ({toPersianDigits(adminNotifications.length)})</span>
          </p>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {adminNotifications.length === 0 ? (
              <p className="text-slate-500 py-3">هیچ هشدار فعالی وجود ندارد.</p>
            ) : (
              adminNotifications.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      className={`w-4 h-4 shrink-0 ${
                        n.severity === 'error'
                          ? 'text-rose-600'
                          : n.severity === 'warning'
                          ? 'text-amber-600'
                          : 'text-blue-600'
                      }`}
                    />
                    <div>
                      <span className="font-bold text-slate-900">{n.title}</span>
                      <span className="text-slate-500 mr-2">{n.detail}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onClearNotification(n.id)}
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    بایگانی
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Media Library + Abandoned Carts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-[#A87D47]" />
              <span>مدیریت فایل‌ها و کتابخانه رسانه ({toPersianDigits(mediaLibrary.length)})</span>
            </h3>
            <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>آپلود فایل</span>
              <input type="file" accept="image/*,video/*" onChange={handleUploadMediaFile} className="hidden" />
            </label>
          </div>
          <form onSubmit={handleAddMediaUrl} className="flex gap-2">
            <input
              type="text"
              value={mediaName}
              onChange={(e) => setMediaName(e.target.value)}
              placeholder="عنوان فایل..."
              className="w-32 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
            />
            <input
              type="url"
              dir="ltr"
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
              placeholder="https://..."
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left"
            />
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-200 font-bold cursor-pointer">
              ثبت
            </button>
          </form>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto">
            {mediaLibrary.map((m) => (
              <div key={m.id} className="p-2 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <img src={m.url} alt={m.name} className="w-full h-20 object-cover rounded-lg" />
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate font-semibold">{m.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveMedia(
                        mediaLibrary.filter((x) => x.id !== m.id),
                        `حذف فایل رسانه «${m.name}»`
                      )
                    }
                    className="text-rose-600 cursor-pointer"
                    aria-label={`حذف ${m.name}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Abandoned Carts + Scheduled Banners */}
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              <ShoppingCart className="w-4 h-4 text-[#A87D47]" />
              <span>سبدهای خرید رهاشده ({toPersianDigits(abandonedCarts.length)})</span>
            </h3>
            {abandonedCarts.length === 0 ? (
              <p className="text-slate-500 py-3">سبد خرید رهاشده‌ای ثبت نشده است.</p>
            ) : (
              abandonedCarts.map((ac) => (
                <div
                  key={ac.id}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div>
                    <p className="font-extrabold text-slate-900">{ac.customerName}</p>
                    <p className="text-slate-500">
                      <span dir="ltr">{ac.customerEmail}</span> · {toPersianDigits(ac.itemsCount)} کالا ·{' '}
                      <strong className="tabular-nums">{formatToman(ac.totalValue)}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveAbandonedCarts(
                        abandonedCarts.map((x) =>
                          x.id === ac.id ? { ...x, notified: true } : x
                        ),
                        `ارسال یادآور سبد رهاشده برای ${ac.customerEmail}`
                      );
                      notify(`یادآوری تکمیل خرید برای ${ac.customerEmail} ارسال شد.`);
                    }}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                      ac.notified ? 'bg-emerald-50 text-emerald-700' : 'bg-[#0A1830] text-white'
                    }`}
                  >
                    <Send className="w-3 h-3" />
                    <span>{ac.notified ? 'یادآور ارسال شد' : 'ارسال یادآور'}</span>
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              <CalendarClock className="w-4 h-4 text-[#0A1830]" />
              <span>بنرهای مناسبتی و اسلایدرهای زمان‌بندی‌شده</span>
            </h3>
            <form onSubmit={handleAddBanner} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={bannerTitle}
                onChange={(e) => setBannerTitle(e.target.value)}
                placeholder="عنوان بنر..."
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
              />
              <input
                type="text"
                value={bannerSubtitle}
                onChange={(e) => setBannerSubtitle(e.target.value)}
                placeholder="زیرعنوان..."
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>ثبت بنر</span>
              </button>
            </form>
            {scheduledBanners.length === 0 ? (
              <p className="text-slate-500 py-2">بنر زمان‌بندی‌شده‌ای تعریف نشده است.</p>
            ) : (
              scheduledBanners.map((bn) => (
                <div
                  key={bn.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div>
                    <p className="font-bold text-slate-900">{bn.title}</p>
                    <p className="text-slate-500">
                      {bn.startsAt} تا {bn.endsAt}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveScheduledBanners(
                        scheduledBanners.map((x) =>
                          x.id === bn.id ? { ...x, active: !x.active } : x
                        ),
                        `تغییر وضعیت بنر «${bn.title}»`
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                      bn.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {bn.active ? 'فعال' : 'غیرفعال'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Master Full-Site Stats & Test Data Reset */}
      {onResetAllSiteStats && (
        <div className="bg-rose-50/90 border-2 border-rose-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-extrabold text-rose-950 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>صفر کردن کل آمار و داده‌های تستی کل سایت</span>
            </h3>
            <p className="text-xs text-rose-900/90 leading-relaxed">
              با اجرای این عملیات، تمامی سفارش‌های تستی، درآمد و هزینه‌ها، رویدادهای آنالیتیکس، آمار فروش و بازدید و نظرات محصولات،
              مصرف کدهای تخفیف، تیکت‌ها، پیام‌های تماس، اعضای تستی خبرنامه، امتیازهای وفاداری، سبدهای رهاشده، هشدارها و لاگ‌ها صفر می‌شوند.
              کاتالوگ محصولات، دسته‌بندی‌ها، درگاه‌های پرداخت، صفحات، منوها، ظاهر سایت و حساب مدیران حفظ خواهند شد.
            </p>
          </div>
          <div className="shrink-0">
            <ResetSectionButton
              variant="danger"
              label="صفر کردن کل آمار سایت"
              confirmText="آیا مطمئن هستید که کل آمار و داده‌های تستی سراسر سایت صفر شود؟"
              onConfirm={async () => {
                await onResetAllSiteStats();
                notify('تمامی آمار و داده‌های تستی کل سایت با موفقیت صفر شد.');
              }}
            />
          </div>
        </div>
      )}

      {/* Full Site Backup & Restore */}
      <BackupRestoreTab backupData={backupData} onRestoreBackup={onRestoreBackup} />
    </div>
  );
};
