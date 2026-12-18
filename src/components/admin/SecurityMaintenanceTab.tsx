import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  ShoppingCart,
  Trash2,
  Upload,
} from 'lucide-react';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';
import {
  AbandonedCartRecord,
  AdminNotification,
  AdminRole,
  MediaAsset,
  SecuritySettings,
  SiteBackupPayload,
  SmsProvider,
  SmsSettings,
} from '../../types/store';
import type { ResetStatsScope } from '../../utils/adminAnalytics';
import { deleteAdminMediaFile, uploadAdminMediaFile } from '../../utils/mediaUpload';
import { formatToman, toPersianDigits } from '../../utils/storeLogic';
import { BackupRestoreTab } from './BackupRestoreTab';

type SelectableResetScope = Exclude<ResetStatsScope, 'all'>;

const RESET_SECTION_OPTIONS: Array<{
  scope: SelectableResetScope;
  label: string;
  description: string;
}> = [
  {
    scope: 'dashboard',
    label: 'آمار داشبورد و خلاصه فروش',
    description: 'سفارش‌ها، درآمد، رویدادهای آنالیتیکس و آمار مالی داشبورد',
  },
  {
    scope: 'orders',
    label: 'سفارش‌ها و شمارنده فروش کالاها',
    description: 'حذف لیست سفارش‌ها و صفر کردن تعداد فروش هر محصول',
  },
  {
    scope: 'finance',
    label: 'امور مالی و هزینه‌ها',
    description: 'پاکسازی دفتر هزینه‌های ثبت‌شده و محاسبات فروش مالی',
  },
  {
    scope: 'reports',
    label: 'گزارش‌های تحلیلی و سود و زیان',
    description: 'داده‌های نمودار فروش، هزینه‌ها و آمار فروش کالاها',
  },
  {
    scope: 'analytics',
    label: 'آمار بازدید و قیف تبدیل (GA4)',
    description: 'رویدادهای بازدید صفحات، بازدید محصولات و قیف خرید',
  },
  {
    scope: 'products_stats',
    label: 'بازدید، فروش و نظرات محصولات',
    description: 'صفر کردن آمار بازدید/فروش و پاکسازی دیدگاه‌ها (کاتالوگ کالا حفظ می‌شود)',
  },
  {
    scope: 'customers_stats',
    label: 'امتیاز وفاداری و آمار خرید مشتریان',
    description: 'صفر کردن امتیاز باشگاه مشتریان، موجودی کیف پول و آمار سفارش مشتری',
  },
  {
    scope: 'discounts_stats',
    label: 'مصرف کدهای تخفیف و کارت هدیه',
    description: 'صفر کردن تعداد مصرف کوپن‌ها و بازگردانی اعتبار اولیه کارت‌های هدیه',
  },
  {
    scope: 'relations',
    label: 'تیکت‌ها، پیام‌های تماس و خبرنامه',
    description: 'پاکسازی پیام‌های دریافتی، تیکت‌های پشتیبانی، اعضای خبرنامه و نظرات',
  },
  {
    scope: 'seo_hits',
    label: 'آمار بازدید ریدایرکت‌های سئو',
    description: 'صفر کردن شمارنده بازدید مسیرهای ۳۰۱ و ۳۰۲',
  },
  {
    scope: 'logs',
    label: 'لاگ فعالیت‌ها، هشدارها و سبدهای رهاشده',
    description: 'پاکسازی تاریخچه رویدادها، اعلان‌های پنل و سبدهای رهاشده',
  },
];

interface SecurityMaintenanceTabProps {
  authToken: string;
  currentUserRole?: AdminRole;
  securitySettings: SecuritySettings;
  smsSettings?: SmsSettings;
  mediaLibrary: MediaAsset[];
  abandonedCarts: AbandonedCartRecord[];
  adminNotifications: AdminNotification[];
  backupData: SiteBackupPayload['data'];
  onSaveSecurity: (next: SecuritySettings, summary: string) => void;
  onSmsConfigSaved?: (next: SmsSettings, msg: string) => void;
  onSaveMedia: (next: MediaAsset[], summary: string) => void;
  onSaveAbandonedCarts: (next: AbandonedCartRecord[], summary: string) => void;
  onClearNotification: (id: string) => void;
  onRestoreBackup: (payload: SiteBackupPayload) => Promise<void> | void;
  onResetSelectedStats?: (scopes: ResetStatsScope[], label?: string) => void | Promise<void>;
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
  currentUserRole = 'super-admin',
  securitySettings,
  smsSettings = DEFAULT_SMS_SETTINGS,
  mediaLibrary,
  abandonedCarts,
  adminNotifications,
  backupData,
  onSaveSecurity,
  onSmsConfigSaved,
  onSaveMedia,
  onSaveAbandonedCarts,
  onClearNotification,
  onRestoreBackup,
  onResetSelectedStats,
  onNotify,
}) => {
  const [mediaName, setMediaName] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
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
  const [showSmsApiKey, setShowSmsApiKey] = useState(false);
  const [hasSmsKey, setHasSmsKey] = useState(Boolean(smsSettings.hasApiKeyConfigured));
  const [smsSaving, setSmsSaving] = useState(false);
  const [selectedResetScopes, setSelectedResetScopes] = useState<SelectableResetScope[]>([]);
  const [pendingResetMode, setPendingResetMode] = useState<'selected' | 'all' | null>(null);
  const [resetRunning, setResetRunning] = useState(false);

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

  const [uploadingMedia, setUploadingMedia] = useState(false);

  const handleUploadMediaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingMedia(true);
    try {
      const result = await uploadAdminMediaFile(file, authToken);
      if (!result.ok || !result.url) {
        notifyError(result.error || 'آپلود فایل ناموفق بود.');
        return;
      }
      const asset: MediaAsset = result.asset || {
        id: `med-${Date.now()}`,
        name: file.name,
        url: result.url,
        type: file.type.startsWith('video') ? 'video' : 'image',
        uploadedAt: 'هم‌اکنون',
      };
      onSaveMedia([asset, ...mediaLibrary], `آپلود فایل رسانه «${asset.name}»`);
      const dimSuffix = result.dimensions
        ? ` (ابعاد تصویر: ${toPersianDigits(result.dimensions.width)} × ${toPersianDigits(result.dimensions.height)} px)`
        : '';
      notify(`فایل «${asset.name}» با موفقیت آپلود و ذخیره شد.${dimSuffix}`);
    } finally {
      setUploadingMedia(false);
    }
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

  return (
    <div className="space-y-6">
      {/* Security Settings */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#0A1830]" />
            <AdminEditableText
              contentKey="admin.tab.security.title"
              fallback="امنیت ورود مدیران، تایید دو مرحله‌ای (2FA) و هشدارهای بحرانی"
            />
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
                : 'bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            {smsEnabled && hasSmsKey
              ? 'پنل پیامکی متصل و فعال'
              : 'پنل پیامکی غیرفعال یا تنظیم‌نشده'}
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
            <div className="relative">
              <input
                type={showSmsApiKey ? 'text' : 'password'}
                dir="ltr"
                value={smsApiKey}
                onChange={(e) => setSmsApiKey(e.target.value)}
                placeholder={hasSmsKey ? '••••••••••••' : 'API Key پنل پیامکی'}
                className="w-full px-3 py-2 pl-9 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
              <button
                type="button"
                onClick={() => setShowSmsApiKey((prev) => !prev)}
                aria-label={showSmsApiKey ? 'مخفی کردن کلید API پیامک' : 'نمایش کلید API پیامک'}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                {showSmsApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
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
            <span>ارسال واقعی پیامک کد یکبار مصرف هنگام ورود و بازیابی رمز مشتریان و مدیران</span>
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
              <span>{uploadingMedia ? 'در حال آپلود...' : 'آپلود فایل'}</span>
              <input
                type="file"
                accept="image/*,video/*"
                disabled={uploadingMedia}
                onChange={handleUploadMediaFile}
                className="hidden"
              />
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
                      void deleteAdminMediaFile(m.url, authToken, true);
                      onSaveMedia(
                        mediaLibrary.filter((x) => x.id !== m.id),
                        `حذف فایل رسانه «${m.name}»`
                      );
                      notify(`فایل «${m.name}» حذف شد.`);
                    }}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer"
                    aria-label={`حذف ${m.name}`}
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Abandoned Carts */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
            <ShoppingCart className="w-4 h-4 text-[#A87D47]" />
            <span>سبدهای خرید رهاشده ({toPersianDigits(abandonedCarts.length)})</span>
          </h3>
          {abandonedCarts.length === 0 ? (
            <p className="text-slate-500 py-3">سبد خرید رهاشده‌ای ثبت نشده است.</p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {abandonedCarts.map((ac) => (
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
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Centralized Selective & Full-Site Stats Reset (Moved from Analytics to Security & Backup) */}
      <div
        data-testid="security-central-stats-reset"
        className="bg-white border-2 border-rose-200 rounded-2xl p-5 space-y-4 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-rose-100">
          <div className="space-y-1">
            <h3 className="text-sm font-extrabold text-rose-950 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
              <span>مرکز متمرکز صفر کردن آمار و داده‌های بخش‌های سایت</span>
            </h3>
            <p className="text-slate-600 leading-relaxed">
              صفر کردن آمار بخش‌های مختلف یا کل سایت در بخش امنیت، رسانه و بکاپ متمرکز شده است و فقط توسط مدیر کل سیستم قابل اجراست.
              کاتالوگ محصولات، دسته‌بندی‌ها، درگاه‌های پرداخت، منوها، صفحات و حساب مدیران حفظ خواهند شد.
            </p>
          </div>
          {currentUserRole === 'super-admin' && onResetSelectedStats && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedResetScopes(RESET_SECTION_OPTIONS.map((o) => o.scope))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 cursor-pointer"
              >
                انتخاب همه بخش‌ها
              </button>
              <button
                type="button"
                onClick={() => setSelectedResetScopes([])}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 font-bold text-slate-700 cursor-pointer"
              >
                لغو انتخاب
              </button>
            </div>
          )}
        </div>

        {currentUserRole !== 'super-admin' || !onResetSelectedStats ? (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-bold flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>امکان صفر کردن آمار و داده‌های سایت فقط در اختیار نقش «مدیر کل (Super Admin)» قرار دارد.</span>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {RESET_SECTION_OPTIONS.map((opt) => {
                const checked = selectedResetScopes.includes(opt.scope);
                return (
                  <label
                    key={opt.scope}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                      checked
                        ? 'bg-rose-50/70 border-rose-300'
                        : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedResetScopes((prev) =>
                          prev.includes(opt.scope)
                            ? prev.filter((s) => s !== opt.scope)
                            : [...prev, opt.scope]
                        )
                      }
                      className="mt-0.5 accent-rose-600"
                    />
                    <div className="space-y-0.5">
                      <p className="font-extrabold text-slate-900">{opt.label}</p>
                      <p className="text-[11px] text-slate-500 leading-relaxed">{opt.description}</p>
                    </div>
                  </label>
                );
              })}
            </div>

            {pendingResetMode ? (
              <div className="p-4 rounded-xl bg-rose-50 border-2 border-rose-300 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-extrabold text-rose-950 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      {pendingResetMode === 'all'
                        ? 'هشدار نهایی: آیا مطمئن هستید تمامی آمار و داده‌های تستی کل سایت صفر شود؟'
                        : `هشدار نهایی: ${toPersianDigits(selectedResetScopes.length)} بخش انتخاب‌شده صفر شود؟`}
                    </span>
                  </p>
                  <p className="text-[11px] text-rose-900">
                    این عملیات غیرقابل بازگشت است (مگر با بازیابی فایل پشتیبان).
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={resetRunning}
                    onClick={async () => {
                      const scopes: ResetStatsScope[] =
                        pendingResetMode === 'all' ? ['all'] : selectedResetScopes;
                      if (scopes.length === 0) return;
                      const label =
                        pendingResetMode === 'all'
                          ? 'تمامی آمار و داده‌های کل سایت با موفقیت صفر شد.'
                          : `آمار ${toPersianDigits(scopes.length)} بخش انتخاب‌شده با موفقیت صفر شد.`;
                      setResetRunning(true);
                      try {
                        await onResetSelectedStats(scopes, label);
                        setPendingResetMode(null);
                        if (pendingResetMode === 'selected') {
                          setSelectedResetScopes([]);
                        }
                        notify(label);
                      } finally {
                        setResetRunning(false);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-60"
                  >
                    {resetRunning ? 'در حال صفر کردن...' : 'بله، تایید و صفر کردن نهایی'}
                  </button>
                  <button
                    type="button"
                    disabled={resetRunning}
                    onClick={() => setPendingResetMode(null)}
                    className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                  >
                    انصراف
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  disabled={selectedResetScopes.length === 0}
                  onClick={() => setPendingResetMode('selected')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0A1830] hover:bg-[#14294A] disabled:opacity-45 text-white font-bold cursor-pointer disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#C99E67]" />
                  <span>
                    صفر کردن بخش‌های انتخاب‌شده ({toPersianDigits(selectedResetScopes.length)})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingResetMode('all')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>صفر کردن یکجای کل آمار و داده‌های کل سایت</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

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
