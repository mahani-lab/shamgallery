import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Plus,
  Save,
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
  SmsProvider,
  SmsSettings,
} from '../../types/store';
import { formatIsoToJalali } from '../../utils/jalali';
import { formatToman, toPersianDigits } from '../../utils/storeLogic';
import { JalaliDatePicker } from '../JalaliDatePicker';
import { BackupRestoreTab } from './BackupRestoreTab';
import { ResetSectionButton } from './ResetSectionButton';

interface SecurityMaintenanceTabProps {
  authToken: string;
  securitySettings: SecuritySettings;
  smsSettings?: SmsSettings;
  mediaLibrary: MediaAsset[];
  abandonedCarts: AbandonedCartRecord[];
  scheduledBanners: ScheduledBanner[];
  adminNotifications: AdminNotification[];
  backupData: SiteBackupPayload['data'];
  onSaveSecurity: (next: SecuritySettings, summary: string) => void;
  onSmsConfigSaved?: (next: SmsSettings, msg: string) => void;
  onSaveMedia: (next: MediaAsset[], summary: string) => void;
  onSaveAbandonedCarts: (next: AbandonedCartRecord[], summary: string) => void;
  onSaveScheduledBanners: (next: ScheduledBanner[], summary: string) => void;
  onClearNotification: (id: string) => void;
  onRestoreBackup: (payload: SiteBackupPayload) => Promise<void> | void;
  onResetSectionStats?: () => void | Promise<void>;
  onResetAllSiteStats?: () => void | Promise<void>;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

const DEFAULT_SMS_SETTINGS: SmsSettings = {
  enabled: false,
  provider: 'kavenegar',
  senderNumber: '10008663',
  otpPatternCode: 'sham-otp',
  customWebhookUrl: '',
  otpExpirySeconds: 120,
  hasApiKeyConfigured: false,
};

export const SecurityMaintenanceTab: React.FC<SecurityMaintenanceTabProps> = ({
  authToken,
  securitySettings,
  smsSettings = DEFAULT_SMS_SETTINGS,
  mediaLibrary,
  abandonedCarts,
  scheduledBanners,
  adminNotifications,
  backupData,
  onSaveSecurity,
  onSmsConfigSaved,
  onSaveMedia,
  onSaveAbandonedCarts,
  onSaveScheduledBanners,
  onClearNotification,
  onRestoreBackup,
  onResetSectionStats,
  onResetAllSiteStats,
  onNotify,
}) => {
  const [mediaName, setMediaName] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerPlacement, setBannerPlacement] = useState<BlockPlacement>('header-top');
  const [bannerStart, setBannerStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [bannerEnd, setBannerEnd] = useState('2027-03-20');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // SMS Gateway Settings State
  const [smsEnabled, setSmsEnabled] = useState(Boolean(smsSettings.enabled));
  const [smsProvider, setSmsProvider] = useState<SmsProvider>(smsSettings.provider || 'kavenegar');
  const [senderNumber, setSenderNumber] = useState(smsSettings.senderNumber || '10008663');
  const [otpPatternCode, setOtpPatternCode] = useState(smsSettings.otpPatternCode || '');
  const [customWebhookUrl, setCustomWebhookUrl] = useState(smsSettings.customWebhookUrl || '');
  const [otpExpirySeconds, setOtpExpirySeconds] = useState(smsSettings.otpExpirySeconds || 120);
  const [smsApiKey, setSmsApiKey] = useState('');
  const [hasSmsKey, setHasSmsKey] = useState(Boolean(smsSettings.hasApiKeyConfigured));
  const [smsSaving, setSmsSaving] = useState(false);

  useEffect(() => {
    setSmsEnabled(Boolean(smsSettings.enabled));
    setSmsProvider(smsSettings.provider || 'kavenegar');
    setSenderNumber(smsSettings.senderNumber || '10008663');
    setOtpPatternCode(smsSettings.otpPatternCode || '');
    setCustomWebhookUrl(smsSettings.customWebhookUrl || '');
    setOtpExpirySeconds(smsSettings.otpExpirySeconds || 120);
    setHasSmsKey(Boolean(smsSettings.hasApiKeyConfigured));
  }, [
    smsSettings.enabled,
    smsSettings.provider,
    smsSettings.senderNumber,
    smsSettings.otpPatternCode,
    smsSettings.customWebhookUrl,
    smsSettings.otpExpirySeconds,
    smsSettings.hasApiKeyConfigured,
  ]);

  const notify = (msg: string) => {
    setErrorMsg(null);
    setFeedback(msg);
    onNotify?.(msg, 'success');
    setTimeout(() => setFeedback(null), 4000);
  };

  const notifyError = (msg: string) => {
    setFeedback(null);
    setErrorMsg(msg);
    onNotify?.(msg, 'error');
    setTimeout(() => setErrorMsg(null), 4500);
  };

  const handleSaveSmsConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSmsSaving(true);
    try {
      const res = await fetch('/api/admin/sms-config', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          enabled: smsEnabled,
          provider: smsProvider,
          senderNumber: senderNumber.trim(),
          otpPatternCode: otpPatternCode.trim(),
          customWebhookUrl: customWebhookUrl.trim(),
          otpExpirySeconds: Math.max(60, Math.min(600, Number(otpExpirySeconds) || 120)),
          apiKey: smsApiKey.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.smsSettings) {
        notifyError(data.error || 'ذخیره تنظیمات پنل پیامکی ناموفق بود.');
        return;
      }
      setSmsApiKey('');
      setHasSmsKey(Boolean(data.smsSettings.hasApiKeyConfigured));
      const msg = 'تنظیمات پنل پیامکی (OTP) با موفقیت ذخیره شد.';
      onSmsConfigSaved?.(data.smsSettings, msg);
      notify(msg);
    } catch {
      notifyError('خطا در برقراری ارتباط با سرور برای ذخیره پنل پیامکی.');
    } finally {
      setSmsSaving(false);
    }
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
    if (!mediaName.trim() || !mediaUrl.trim()) {
      notifyError('لطفاً عنوان و نشانی فایل را وارد کنید.');
      return;
    }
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
    if (!bannerTitle.trim()) {
      notifyError('لطفاً عنوان بنر مناسبتی را وارد کنید.');
      return;
    }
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
    notify('بنر زمان‌بندی‌شده با تقویم شمسی ثبت شد.');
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
            {errorMsg && (
              <span className="inline-flex items-center gap-1 font-bold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-1 rounded-lg">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>{errorMsg}</span>
              </span>
            )}
            {onResetSectionStats && (
              <ResetSectionButton
                label="صفر کردن هشدارها و سبدهای رهاشده"
                confirmText="هشدارها، سبدهای رهاشده و لاگ‌های امنیتی صفر شود؟"
                onConfirm={async () => {
                  await onResetSectionStats();
                  notify('هشدارها و سبدهای رهاشده پاکسازی شد.');
                }}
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
              onChange={(e) => {
                onSaveSecurity(
                  { ...securitySettings, maxFailedLoginAttempts: Number(e.target.value) || 5 },
                  'تغییر آستانه قفل ورود'
                );
                notify('حداکثر تلاش ناموفق ورود ذخیره شد.');
              }}
              className="w-16 px-2 py-1 rounded bg-white border border-slate-200 text-center font-bold"
            />
          </div>
          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 font-bold cursor-pointer">
            <span>بکاپ خودکار دوره‌ای ({toPersianDigits(securitySettings.autoBackupIntervalHours)} ساعت)</span>
            <input
              type="checkbox"
              checked={securitySettings.autoBackupEnabled}
              onChange={(e) => {
                onSaveSecurity(
                  { ...securitySettings, autoBackupEnabled: e.target.checked },
                  'تغییر وضعیت بکاپ خودکار'
                );
                notify('وضعیت بکاپ خودکار ذخیره شد.');
              }}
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
                    onClick={() => {
                      onClearNotification(n.id);
                      notify(`هشدار «${n.title}» بایگانی شد.`);
                    }}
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

      {/* SMS Gateway Settings (OTP) */}
      <form
        onSubmit={handleSaveSmsConfig}
        className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#A87D47]" />
            <span>اتصال پنل پیامکی و ارسال رمز یکبار مصرف (SMS OTP)</span>
          </h3>
          <span
            className={`px-2.5 py-1 rounded-lg font-bold ${
              smsEnabled && hasSmsKey
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            {smsEnabled && hasSmsKey
              ? 'پنل پیامکی متصل و فعال'
              : 'حالت پیش‌نمایش (بدون اتصال پیامک واقعی)'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div>
            <label className="block font-bold text-slate-700 mb-1">ارائه‌دهنده پنل پیامکی</label>
            <select
              value={smsProvider}
              onChange={(e) => setSmsProvider(e.target.value as SmsProvider)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              <option value="kavenegar">کاوه نگار (Kavenegar)</option>
              <option value="melipayamak">ملی پیامک (Melipayamak)</option>
              <option value="farazsms">فراز اس‌ام‌اس / IPPanel</option>
              <option value="ghasedak">قاصدک (Ghasedak)</option>
              <option value="custom-webhook">وب‌هوک اختصاصی (Custom Webhook)</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">شماره خط ارسال‌کننده</label>
            <input
              type="text"
              dir="ltr"
              value={senderNumber}
              onChange={(e) => setSenderNumber(e.target.value)}
              placeholder="10008663"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              کلید API پیامک {hasSmsKey ? '(تنظیم‌شده · برای تغییر وارد کنید)' : '(تنظیم‌نشده)'}
            </label>
            <input
              type="password"
              dir="ltr"
              value={smsApiKey}
              onChange={(e) => setSmsApiKey(e.target.value)}
              placeholder={hasSmsKey ? '••••••••••••' : 'API Key پنل پیامکی'}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">نام پترن / قالب پیامک OTP</label>
            <input
              type="text"
              dir="ltr"
              value={otpPatternCode}
              onChange={(e) => setOtpPatternCode(e.target.value)}
              placeholder="sham-otp"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">مدت اعتبار کد (ثانیه)</label>
            <input
              type="number"
              min={60}
              max={600}
              dir="ltr"
              value={otpExpirySeconds}
              onChange={(e) => setOtpExpirySeconds(Number(e.target.value) || 120)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">آدرس وب‌هوک سفارشی (اختیاری)</label>
            <input
              type="url"
              dir="ltr"
              value={customWebhookUrl}
              onChange={(e) => setCustomWebhookUrl(e.target.value)}
              placeholder="https://sms-gateway.example.com/send"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={smsEnabled}
              onChange={(e) => setSmsEnabled(e.target.checked)}
            />
            <span>ارسال واقعی پیامک کد یکبار مصرف هنگام ورود مشتریان و مدیران</span>
          </label>
          <button
            type="submit"
            disabled={smsSaving}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0A1830] hover:bg-[#14294A] text-white font-bold cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5 text-[#C99E67]" />
            <span>{smsSaving ? 'در حال ذخیره...' : 'ذخیره تنظیمات پنل پیامکی'}</span>
          </button>
        </div>
      </form>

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
                    onClick={() => {
                      onSaveMedia(
                        mediaLibrary.filter((x) => x.id !== m.id),
                        `حذف فایل رسانه «${m.name}»`
                      );
                      notify(`فایل «${m.name}» حذف شد.`);
                    }}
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
              <span>بنرهای مناسبتی و اسلایدرهای زمان‌بندی‌شده (تقویم شمسی)</span>
            </h3>
            <form onSubmit={handleAddBanner} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                <select
                  value={bannerPlacement}
                  onChange={(e) => setBannerPlacement(e.target.value as BlockPlacement)}
                  aria-label="جایگاه بنر"
                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                >
                  <option value="header-top">بالای هدر</option>
                  <option value="hero-after">زیر اسلایدر اصلی</option>
                  <option value="story-after">زیر داستان ما</option>
                  <option value="footer-before">بالای فوتر</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                <JalaliDatePicker
                  label="تاریخ شروع (شمسی)"
                  value={bannerStart}
                  onChange={setBannerStart}
                />
                <JalaliDatePicker
                  label="تاریخ پایان (شمسی)"
                  value={bannerEnd}
                  onChange={setBannerEnd}
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer h-[38px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>ثبت بنر</span>
                </button>
              </div>
            </form>
            {scheduledBanners.length === 0 ? (
              <p className="text-slate-500 py-2">بنر زمان‌بندی‌شده‌ای تعریف نشده است.</p>
            ) : (
              scheduledBanners.map((bn) => (
                <div
                  key={bn.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div>
                    <p className="font-bold text-slate-900">{bn.title}</p>
                    <p className="text-slate-500 tabular-nums">
                      {formatIsoToJalali(bn.startsAt)} تا {formatIsoToJalali(bn.endsAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onSaveScheduledBanners(
                          scheduledBanners.map((x) =>
                            x.id === bn.id ? { ...x, active: !x.active } : x
                          ),
                          `تغییر وضعیت بنر «${bn.title}»`
                        );
                        notify(`وضعیت بنر «${bn.title}» تغییر کرد.`);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                        bn.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {bn.active ? 'فعال' : 'غیرفعال'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSaveScheduledBanners(
                          scheduledBanners.filter((x) => x.id !== bn.id),
                          `حذف بنر «${bn.title}»`
                        );
                        notify(`بنر «${bn.title}» حذف شد.`);
                      }}
                      aria-label={`حذف بنر ${bn.title}`}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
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
      <BackupRestoreTab
        authToken={authToken}
        backupData={backupData}
        onRestoreBackup={onRestoreBackup}
        onNotify={onNotify}
      />
    </div>
  );
};

