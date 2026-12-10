import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MessageSquareCode,
  Phone,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { DEFAULT_SITE_CONTENT } from '../../data/siteContent';
import {
  EditableContentMap,
  ManagedUser,
  SiteAppearanceConfig,
} from '../../types/store';
import { normalizePhoneNumber, toPersianDigits } from '../../utils/storeLogic';
import { EditableText } from '../EditableText';

interface AdminLoginViewProps {
  onSuccess: (token: string, user: ManagedUser, sessionId?: string) => void;
  content?: EditableContentMap;
  appearance?: SiteAppearanceConfig;
  editMode?: boolean;
  canEnterPanelPreview?: boolean;
  onEnterPanelPreview?: () => void;
  onSaveContent?: (key: string, value: string) => void;
  onSelectSection?: (sectionId: string) => void;
}

const noopSave = () => {};

export const AdminLoginView: React.FC<AdminLoginViewProps> = ({
  onSuccess,
  content = DEFAULT_SITE_CONTENT,
  appearance,
  editMode = false,
  canEnterPanelPreview = false,
  onEnterPanelPreview,
  onSaveContent = noopSave,
  onSelectSection,
}) => {
  const defaultAuthMethod = appearance?.adminLoginAuthDefaultMethod || 'otp';
  const [authMethod, setAuthMethod] = useState<'otp' | 'password'>(defaultAuthMethod);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (appearance?.adminLoginAuthDefaultMethod && !otpId && !challengeId) {
      setAuthMethod(appearance.adminLoginAuthDefaultMethod);
    }
  }, [appearance?.adminLoginAuthDefaultMethod]);

  // 2FA Step (after password login if 2FA enabled)
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');

  // Direct SMS OTP login state
  const [otpId, setOtpId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Admin SMS Password Reset state
  const [resetPhone, setResetPhone] = useState('');
  const [resetOtpId, setResetOtpId] = useState<string | null>(null);
  const [resetOtpCode, setResetOtpCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetNewPassword, setShowResetNewPassword] = useState(false);
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false);

  useEffect(() => {
    if (otpSecondsLeft <= 0 && resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpSecondsLeft((s) => (s > 0 ? s - 1 : 0));
      setResendCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpSecondsLeft, resendCooldown]);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const cleanPhone = normalizePhoneNumber(phone);
    if (!/^09\d{9}$/.test(cleanPhone)) {
      setError('لطفاً شماره موبایل معتبر ۱۱ رقمی (شروع با 09) وارد کنید.');
      return;
    }
    if (!password.trim()) {
      setError('لطفاً رمز عبور خود را وارد کنید.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          password,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!data) {
        setError('ارتباط با سرور مدیریت برقرار نشد. در صورت اجرای نسخه build شده، دستور npm run preview یا npm start را اجرا کنید.');
        return;
      }
      if (!res.ok) {
        setError(data.error || 'ورود ناموفق بود.');
        return;
      }

      if (data.requiresTwoFactor && data.challengeId) {
        setChallengeId(data.challengeId);
        return;
      }

      onSuccess(data.token, data.user, data.sessionId);
    } catch {
      setError('خطا در برقراری ارتباط با سرور مدیریت. لطفاً از فعال بودن سرور (npm run preview / npm start) اطمینان حاصل کنید.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestAdminOtp = async () => {
    setError(null);
    setSuccessMsg(null);
    const cleanPhone = normalizePhoneNumber(phone);
    if (!/^09\d{9}$/.test(cleanPhone)) {
      setError('لطفاً شماره موبایل معتبر ۱۱ رقمی (شروع با 09) وارد کنید.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/admin/auth/otp/request', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone }),
      });
      const data = await res.json().catch(() => null);
      if (!data) {
        setError('ارتباط با سرور پیامکی برقرار نشد. در صورت اجرای نسخه build شده، دستور npm run preview یا npm start را اجرا کنید.');
        return;
      }
      if (!res.ok) {
        setError(data.error || 'ارسال رمز یکبار مصرف ناموفق بود.');
        return;
      }
      setOtpId(data.otpId);
      setOtpCode('');
      setOtpSecondsLeft(Number(data.expiresInSeconds) || 120);
      setResendCooldown(30);
    } catch {
      setError('خطا در برقراری ارتباط با سرور پیامکی. لطفاً از فعال بودن سرور (npm run preview / npm start) اطمینان حاصل کنید.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAdminOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpId) {
      await handleRequestAdminOtp();
      return;
    }
    const cleanPhone = normalizePhoneNumber(phone);
    const cleanCode = normalizePhoneNumber(otpCode).replace(/\D/g, '');
    if (cleanCode.length < 4) {
      setError('کد ۶ رقمی ارسال‌شده به موبایل را وارد کنید.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/auth/otp/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otpId, phone: cleanPhone, code: cleanCode }),
      });
      const data = await res.json().catch(() => null);
      if (!data) {
        setError('ارتباط با سرور تایید کد برقرار نشد.');
        return;
      }
      if (!res.ok) {
        setError(data.error || 'کد یکبار مصرف نادرست یا منقضی شده است.');
        return;
      }
      onSuccess(data.token, data.user, data.sessionId);
    } catch {
      setError('خطا در تایید کد یکبار مصرف مدیر.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestAdminResetOtp = async () => {
    setError(null);
    setSuccessMsg(null);
    const cleanPhone = normalizePhoneNumber(resetPhone || phone);
    if (!/^09\d{9}$/.test(cleanPhone)) {
      setError('لطفاً شماره موبایل معتبر ۱۱ رقمی مدیر (شروع با 09) وارد کنید.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/admin/auth/password-reset/request', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone }),
      });
      const data = await res.json().catch(() => null);
      if (!data) {
        setError('ارتباط با سرور برای بازیابی رمز عبور برقرار نشد.');
        return;
      }
      if (!res.ok) {
        setError(data.error || 'ارسال پیامک بازیابی رمز عبور ناموفق بود.');
        return;
      }
      setResetPhone(cleanPhone);
      setResetOtpId(data.otpId);
      setResetOtpCode('');
      setOtpSecondsLeft(Number(data.expiresInSeconds) || 120);
      setResendCooldown(30);
    } catch {
      setError('خطا در ارسال پیامک بازیابی رمز عبور مدیر.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmAdminReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetOtpId) {
      await handleRequestAdminResetOtp();
      return;
    }
    const cleanPhone = normalizePhoneNumber(resetPhone);
    const cleanCode = normalizePhoneNumber(resetOtpCode).replace(/\D/g, '');
    if (cleanCode.length < 4) {
      setError('کد ۶ رقمی ارسال‌شده به موبایل را وارد کنید.');
      return;
    }
    if (resetNewPassword.trim().length < 6) {
      setError('رمز عبور جدید مدیر باید حداقل ۶ کاراکتر باشد.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setError('رمز عبور جدید و تکرار آن مطابقت ندارند.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/auth/password-reset/confirm', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          otpId: resetOtpId,
          phone: cleanPhone,
          code: cleanCode,
          newPassword: resetNewPassword,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!data) {
        setError('ارتباط با سرور تایید تغییر رمز عبور برقرار نشد.');
        return;
      }
      if (!res.ok) {
        setError(data.error || 'تغییر رمز عبور ناموفق بود.');
        return;
      }
      setPhone(cleanPhone);
      setPassword('');
      setResetOtpId(null);
      setResetOtpCode('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      setForgotOpen(false);
      setAuthMethod('password');
      setSuccessMsg(data.message || 'رمز عبور مدیر با موفقیت تغییر یافت. اکنون وارد شوید.');
    } catch {
      setError('خطا در ثبت رمز عبور جدید مدیر.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId || !twoFactorCode.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/auth/verify-2fa', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId, code: twoFactorCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'کد تایید نادرست است.');
        return;
      }
      onSuccess(data.token, data.user, data.sessionId);
    } catch {
      setError('خطا در تایید کد دو مرحله‌ای.');
    } finally {
      setLoading(false);
    }
  };

  const styleOverride = appearance?.sectionStyles?.['admin-login'];
  const pageBgColor = styleOverride?.bgColor || '#071224';
  const cardBgColor = appearance?.adminLoginCardBgColor || '#FFFFFF';
  const primaryTextColor = styleOverride?.textColor || '#0F172A';
  const accentColor = styleOverride?.accentColor || appearance?.primaryGoldColor || '#C99E67';
  const btnBgColor = appearance?.adminLoginButtonBgColor || '#0A1830';
  const cardRadiusPx =
    typeof styleOverride?.borderRadiusPx === 'number' && styleOverride.borderRadiusPx > 0
      ? styleOverride.borderRadiusPx
      : 16;
  const textAlign = styleOverride?.textAlign || 'center';
  const showBackLink = appearance?.adminLoginShowBackLink !== false;
  const loginLogoUrl = (appearance?.adminLoginLogoUrl || '').trim();

  const c = (key: string) =>
    typeof content[key] === 'string' && content[key] !== undefined
      ? content[key]
      : DEFAULT_SITE_CONTENT[key] || '';

  return (
    <div
      dir="rtl"
      style={{
        backgroundColor: pageBgColor,
        paddingTop: styleOverride?.paddingY ? `${styleOverride.paddingY}px` : undefined,
        paddingBottom: styleOverride?.paddingY ? `${styleOverride.paddingY}px` : undefined,
        fontSize: styleOverride?.fontSizePx ? `${styleOverride.fontSizePx}px` : undefined,
      }}
      className={`min-h-screen flex flex-col justify-between p-4 sm:p-8 relative overflow-hidden ${
        editMode ? 'outline-2 outline-dashed outline-[#C99E67]/60' : ''
      }`}
    >
      {editMode && onSelectSection && (
        <div className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 pb-3 z-20">
          <button
            type="button"
            onClick={() => onSelectSection('admin-login')}
            className="px-3 py-1 rounded-full bg-[#C99E67] text-[#0A1830] text-xs font-extrabold shadow cursor-pointer"
          >
            ✎ ویرایش صفحه ورود مدیران
          </button>
          {canEnterPanelPreview && onEnterPanelPreview && (
            <button
              type="button"
              onClick={onEnterPanelPreview}
              className="px-3.5 py-1.5 rounded-full bg-emerald-500 text-white text-xs font-extrabold shadow cursor-pointer hover:bg-emerald-600 transition"
            >
              ورود فوری به پیش‌نمایش پنل مدیریت
            </button>
          )}
        </div>
      )}

      <div className="max-w-6xl w-full mx-auto flex items-center justify-between text-xs text-slate-300 z-10">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4" style={{ color: accentColor }} />
          <span className="font-semibold text-white">
            <EditableText
              contentKey="admin.login.portalBadge"
              value={c('admin.login.portalBadge')}
              editMode={editMode}
              onSave={onSaveContent}
            />
          </span>
        </div>
        {showBackLink && (
          <a
            href={editMode ? '/?liveEdit=1' : '/'}
            onClick={() => {
              if (editMode && onSelectSection) onSelectSection('hero');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-slate-200 hover:bg-white/10 transition"
          >
            <EditableText
              contentKey="admin.login.backBtn"
              value={c('admin.login.backBtn')}
              editMode={editMode}
              onSave={onSaveContent}
            />
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      <div className="w-full max-w-md mx-auto my-auto z-10 py-6">
        <div
          style={{
            backgroundColor: cardBgColor,
            color: primaryTextColor,
            borderRadius: `${cardRadiusPx}px`,
          }}
          className="border border-slate-200 shadow-2xl p-6 sm:p-8 space-y-6"
        >
          <div
            style={{ textAlign }}
            className="space-y-2 pb-4 border-b border-slate-100"
          >
            {loginLogoUrl && (
              <img
                src={loginLogoUrl}
                alt="لوگوی پرتال مدیریت"
                className="h-14 w-auto object-contain mx-auto mb-2"
              />
            )}
            <p
              className="font-editorial text-2xl font-bold tracking-[0.2em]"
              style={{ color: btnBgColor }}
            >
              <EditableText
                contentKey="admin.login.brandTitle"
                value={c('admin.login.brandTitle')}
                editMode={editMode}
                onSave={onSaveContent}
              />
            </p>
            <h1 className="text-lg font-extrabold" style={{ color: primaryTextColor }}>
              {challengeId ? (
                'تایید هویت دو مرحله‌ای (2FA)'
              ) : forgotOpen ? (
                'بازیابی رمز عبور مدیر با پیامک'
              ) : (
                <EditableText
                  contentKey="admin.login.title"
                  value={c('admin.login.title')}
                  editMode={editMode}
                  onSave={onSaveContent}
                />
              )}
            </h1>
            <p className="text-xs opacity-75" style={{ color: primaryTextColor }}>
              {challengeId ? (
                'کد ۶ رقمی تایید ارسال‌شده را برای ادامه وارد کنید.'
              ) : forgotOpen ? (
                'شماره موبایل مدیریتی خود را وارد کنید تا کد تایید تغییر رمز عبور ارسال شود.'
              ) : (
                <EditableText
                  contentKey="admin.login.subtitle"
                  value={c('admin.login.subtitle')}
                  editMode={editMode}
                  onSave={onSaveContent}
                  multiline
                />
              )}
            </p>
          </div>

          {successMsg && (
            <div
              role="status"
              className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-start gap-2"
            >
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {challengeId ? (
            <form onSubmit={handleVerifyTwoFactor} className="space-y-4">
              <div>
                <label htmlFor="admin-2fa-input" className="block text-xs font-bold text-slate-700 mb-1.5">
                  کد ۶ رقمی تایید دو مرحله‌ای
                </label>
                <input
                  id="admin-2fa-input"
                  type="text"
                  dir="ltr"
                  maxLength={6}
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value)}
                  placeholder="123456"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-center tracking-[0.4em] font-bold text-base text-slate-900"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 rounded-xl bg-[#0A1830] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4 text-[#C99E67]" />
                  <span>تایید و ورود</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChallengeId(null);
                    setTwoFactorCode('');
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  بازگشت
                </button>
              </div>
            </form>
          ) : forgotOpen ? (
            <form onSubmit={handleConfirmAdminReset} className="space-y-4">
              <div>
                <label htmlFor="admin-reset-phone" className="block text-xs font-bold mb-1.5" style={{ color: primaryTextColor }}>
                  شماره موبایل مدیر
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-reset-phone"
                    type="tel"
                    dir="ltr"
                    value={resetPhone}
                    onChange={(e) => {
                      setResetPhone(e.target.value);
                      if (resetOtpId) {
                        setResetOtpId(null);
                        setResetOtpCode('');
                      }
                    }}
                    placeholder="09123456789"
                    className="w-full pr-9 pl-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0A1830] outline-none text-sm text-left text-slate-900"
                  />
                </div>
              </div>

              {resetOtpId && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <span>کد تایید از طریق پنل پیامکی ارسال شد.</span>
                    <span className="font-bold text-slate-900">{toPersianDigits(otpSecondsLeft)} ثانیه</span>
                  </div>

                  <div>
                    <label htmlFor="admin-reset-otp" className="block text-xs font-bold text-slate-700 mb-1">
                      کد ۶ رقمی پیامک‌شده
                    </label>
                    <input
                      id="admin-reset-otp"
                      type="text"
                      dir="ltr"
                      inputMode="numeric"
                      maxLength={6}
                      value={resetOtpCode}
                      onChange={(e) => setResetOtpCode(e.target.value)}
                      placeholder="123456"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-center tracking-[0.4em] font-bold text-base text-slate-900"
                    />
                  </div>

                  <div>
                    <label htmlFor="admin-reset-newpass" className="block text-xs font-bold text-slate-700 mb-1">
                      رمز عبور جدید (حداقل ۶ کاراکتر)
                    </label>
                    <div className="relative">
                      <input
                        id="admin-reset-newpass"
                        type={showResetNewPassword ? 'text' : 'password'}
                        dir="ltr"
                        value={resetNewPassword}
                        onChange={(e) => setResetNewPassword(e.target.value)}
                        placeholder="رمز عبور جدید"
                        className="w-full px-3.5 py-2.5 pl-10 rounded-xl border border-slate-300 bg-white text-sm text-right text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetNewPassword((p) => !p)}
                        aria-label={showResetNewPassword ? 'مخفی کردن رمز جدید' : 'نمایش رمز جدید'}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showResetNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="admin-reset-confirmpass" className="block text-xs font-bold text-slate-700 mb-1">
                      تکرار رمز عبور جدید
                    </label>
                    <div className="relative">
                      <input
                        id="admin-reset-confirmpass"
                        type={showResetConfirmPassword ? 'text' : 'password'}
                        dir="ltr"
                        value={resetConfirmPassword}
                        onChange={(e) => setResetConfirmPassword(e.target.value)}
                        placeholder="تکرار رمز عبور جدید"
                        className="w-full px-3.5 py-2.5 pl-10 rounded-xl border border-slate-300 bg-white text-sm text-right text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetConfirmPassword((p) => !p)}
                        aria-label={showResetConfirmPassword ? 'مخفی کردن تکرار رمز جدید' : 'نمایش تکرار رمز جدید'}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showResetConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={resendCooldown > 0 || loading}
                    onClick={handleRequestAdminResetOtp}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A1830] hover:text-[#A87D47] disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {resendCooldown > 0
                        ? `ارسال مجدد تا ${toPersianDigits(resendCooldown)} ثانیه دیگر`
                        : 'ارسال مجدد کد تایید'}
                    </span>
                  </button>
                </div>
              )}

              {!resetOtpId ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleRequestAdminResetOtp}
                  style={{ backgroundColor: btnBgColor }}
                  className="w-full py-3 rounded-xl hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
                >
                  <MessageSquareCode className="w-4 h-4" style={{ color: accentColor }} />
                  <span>{loading ? 'در حال ارسال کد...' : 'ارسال کد پیامکی تغییر رمز عبور'}</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={loading}
                  style={{ backgroundColor: btnBgColor }}
                  className="w-full py-3 rounded-xl hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
                >
                  <KeyRound className="w-4 h-4" style={{ color: accentColor }} />
                  <span>{loading ? 'در حال ثبت رمز جدید...' : 'تایید کد و ثبت رمز عبور جدید'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setForgotOpen(false);
                  setError(null);
                  setAuthMethod('password');
                }}
                className="w-full py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <Lock className="w-4 h-4" style={{ color: accentColor }} />
                <span>بازگشت به صفحه ورود مدیران</span>
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              {authMethod === 'password' ? (
                <form onSubmit={handlePasswordLogin} className="space-y-4">
                  <div>
                    <label
                      htmlFor="admin-login-phone"
                      className="block text-xs font-bold mb-1.5"
                      style={{ color: primaryTextColor }}
                    >
                      <EditableText
                        contentKey="admin.login.phoneLabel"
                        value={c('admin.login.phoneLabel')}
                        editMode={editMode}
                        onSave={onSaveContent}
                      />
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="admin-login-phone"
                        type="tel"
                        dir="ltr"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="09123456789"
                        className="w-full pr-9 pl-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0A1830] outline-none text-sm text-left text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-login-password"
                      className="block text-xs font-bold mb-1.5"
                      style={{ color: primaryTextColor }}
                    >
                      <EditableText
                        contentKey="admin.login.passwordLabel"
                        value={c('admin.login.passwordLabel')}
                        editMode={editMode}
                        onSave={onSaveContent}
                      />
                    </label>
                    <div className="relative">
                      <input
                        id="admin-login-password"
                        type={showPassword ? 'text' : 'password'}
                        dir="ltr"
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="رمز عبور خود را وارد کنید"
                        className="w-full px-3.5 py-2.5 pl-10 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0A1830] outline-none text-sm text-right placeholder:text-right text-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    style={{ backgroundColor: btnBgColor }}
                    className="w-full py-3 rounded-xl hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
                  >
                    <Lock className="w-4 h-4" style={{ color: accentColor }} />
                    <span>
                      {loading ? (
                        'در حال بررسی اعتبار...'
                      ) : (
                        <EditableText
                          contentKey="admin.login.passwordSubmitBtn"
                          value={c('admin.login.passwordSubmitBtn')}
                          editMode={editMode}
                          onSave={onSaveContent}
                        />
                      )}
                    </span>
                  </button>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMethod('otp');
                        setError(null);
                        setSuccessMsg(null);
                      }}
                      className="flex-1 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                    >
                      <MessageSquareCode className="w-4 h-4" style={{ color: accentColor }} />
                      <EditableText
                        contentKey="admin.login.switchToOtpBtn"
                        value={c('admin.login.switchToOtpBtn')}
                        editMode={editMode}
                        onSave={onSaveContent}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetPhone(phone);
                        setResetOtpId(null);
                        setResetOtpCode('');
                        setForgotOpen(true);
                        setError(null);
                        setSuccessMsg(null);
                      }}
                      className="sm:px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                    >
                      <KeyRound className="w-3.5 h-3.5" style={{ color: accentColor }} />
                      <span>فراموشی رمز؟</span>
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleVerifyAdminOtp} className="space-y-4">
                  <div>
                    <label
                      htmlFor="admin-otp-phone"
                      className="block text-xs font-bold mb-1.5"
                      style={{ color: primaryTextColor }}
                    >
                      <EditableText
                        contentKey="admin.login.phoneLabel"
                        value={c('admin.login.phoneLabel')}
                        editMode={editMode}
                        onSave={onSaveContent}
                      />
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="admin-otp-phone"
                        type="tel"
                        dir="ltr"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          if (otpId) {
                            setOtpId(null);
                            setOtpCode('');
                          }
                        }}
                        placeholder="09123456789"
                        className="w-full pr-9 pl-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0A1830] outline-none text-sm text-left text-slate-900"
                      />
                    </div>
                  </div>

                  {otpId && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between text-[11px] text-slate-600">
                        <span>کد تایید از طریق پنل پیامکی ارسال شد.</span>
                        <span className="font-bold text-slate-900">
                          {toPersianDigits(otpSecondsLeft)} ثانیه
                        </span>
                      </div>

                      <div>
                        <label
                          htmlFor="admin-otp-input"
                          className="block text-xs font-bold text-slate-700 mb-1"
                        >
                          کد ۶ رقمی پیامک‌شده
                        </label>
                        <input
                          id="admin-otp-input"
                          type="text"
                          dir="ltr"
                          inputMode="numeric"
                          maxLength={6}
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          placeholder="123456"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-center tracking-[0.4em] font-bold text-base text-slate-900"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={resendCooldown > 0 || loading}
                        onClick={handleRequestAdminOtp}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A1830] hover:text-[#A87D47] disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>
                          {resendCooldown > 0
                            ? `ارسال مجدد تا ${toPersianDigits(resendCooldown)} ثانیه دیگر`
                            : 'ارسال مجدد کد یکبار مصرف'}
                        </span>
                      </button>
                    </div>
                  )}

                  {!otpId ? (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleRequestAdminOtp}
                      style={{ backgroundColor: btnBgColor }}
                      className="w-full py-3 rounded-xl hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
                    >
                      <MessageSquareCode className="w-4 h-4" style={{ color: accentColor }} />
                      <span>
                        {loading ? (
                          'در حال ارسال کد...'
                        ) : (
                          <EditableText
                            contentKey="admin.login.otpSubmitBtn"
                            value={c('admin.login.otpSubmitBtn')}
                            editMode={editMode}
                            onSave={onSaveContent}
                          />
                        )}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={loading}
                      style={{ backgroundColor: btnBgColor }}
                      className="w-full py-3 rounded-xl hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
                    >
                      <KeyRound className="w-4 h-4" style={{ color: accentColor }} />
                      <span>
                        {loading ? (
                          'در حال تایید...'
                        ) : (
                          <EditableText
                            contentKey="admin.login.otpVerifyBtn"
                            value={c('admin.login.otpVerifyBtn')}
                            editMode={editMode}
                            onSave={onSaveContent}
                          />
                        )}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setAuthMethod('password');
                      setError(null);
                      setSuccessMsg(null);
                      setOtpId(null);
                      setOtpCode('');
                    }}
                    className="w-full py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <Lock className="w-4 h-4" style={{ color: accentColor }} />
                    <EditableText
                      contentKey="admin.login.switchToPasswordBtn"
                      value={c('admin.login.switchToPasswordBtn')}
                      editMode={editMode}
                      onSave={onSaveContent}
                    />
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      <p className="text-center text-[11px] text-slate-400 z-10">
        <EditableText
          contentKey="admin.login.footerNote"
          value={c('admin.login.footerNote')}
          editMode={editMode}
          onSave={onSaveContent}
        />
      </p>
    </div>
  );
};
