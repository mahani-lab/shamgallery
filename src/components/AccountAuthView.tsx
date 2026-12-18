import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MessageSquareCode,
  Phone,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  UserPlus,
} from 'lucide-react';
import { DEFAULT_SITE_CONTENT } from '../data/siteContent';
import type {
  EditableContentMap,
  LoginMethod,
  ManagedUser,
  OrderRecord,
  RmaRequest,
  SiteAppearanceConfig,
  SupportTicket,
  UserAddress,
} from '../types/store';
import {
  evaluatePasswordStrength,
  normalizePhoneNumber,
  toPersianDigits,
} from '../utils/storeLogic';
import { EditableText } from './EditableText';
import { HeroWaveHeader } from './HeroWaveHeader';

export interface OtpAuthSuccessPayload {
  token: string;
  user: ManagedUser;
  orders: OrderRecord[];
  tickets: SupportTicket[];
  addresses: UserAddress[];
  rmaRequests?: RmaRequest[];
}

interface AccountAuthViewProps {
  pendingCheckoutRedirect?: boolean;
  content?: EditableContentMap;
  appearance?: SiteAppearanceConfig;
  editMode?: boolean;
  onSaveContent?: (key: string, value: string) => void;
  onToggleHideElement?: (elementId: string, hide: boolean) => void;
  onSelectSection?: (sectionId: string) => void;
  onAuthenticate: (data: {
    identifier: string;
    password: string;
    method: LoginMethod;
  }) => Promise<{ ok: boolean; error?: string }>;
  onOtpAuthenticated?: (payload: OtpAuthSuccessPayload) => void;
  onRegisterCustomer: (data: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

const noopSave = () => {};

export const AccountAuthView: React.FC<AccountAuthViewProps> = ({
  pendingCheckoutRedirect = false,
  content = DEFAULT_SITE_CONTENT,
  appearance,
  editMode = false,
  onSaveContent = noopSave,
  onToggleHideElement,
  onSelectSection,
  onAuthenticate,
  onOtpAuthenticated,
  onRegisterCustomer,
}) => {
  const defaultTab = appearance?.customerAuthDefaultTab || 'login';
  const defaultMethod = appearance?.customerAuthDefaultMethod || 'otp';
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(defaultTab);
  const [authMethod, setAuthMethod] = useState<'otp' | 'password'>(defaultMethod);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // SMS OTP State
  const [otpId, setOtpId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);

  // SMS Password Reset State
  const [resetPhone, setResetPhone] = useState('');
  const [resetOtpId, setResetOtpId] = useState<string | null>(null);
  const [resetOtpCode, setResetOtpCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetNewPassword, setShowResetNewPassword] = useState(false);
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false);

  const [regForm, setRegForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
  });

  useEffect(() => {
    if (appearance?.customerAuthDefaultTab && !otpId) {
      setMode(appearance.customerAuthDefaultTab);
    }
  }, [appearance?.customerAuthDefaultTab]);

  useEffect(() => {
    if (appearance?.customerAuthDefaultMethod && !otpId) {
      setAuthMethod(appearance.customerAuthDefaultMethod);
    }
  }, [appearance?.customerAuthDefaultMethod]);

  useEffect(() => {
    if (otpSecondsLeft <= 0 && resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpSecondsLeft((s) => (s > 0 ? s - 1 : 0));
      setResendCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpSecondsLeft, resendCooldown]);

  const c = (key: string) =>
    typeof content[key] === 'string' && content[key] !== undefined
      ? content[key]
      : DEFAULT_SITE_CONTENT[key] || '';

  const sectionStyle = appearance?.sectionStyles?.['customer-auth'];
  const cardBgColor =
    appearance?.customerAuthCardBgColor || sectionStyle?.bgColor || '#FFFFFF';
  const cardHeaderBgColor = appearance?.customerAuthHeaderBgColor || '#0A1830';
  const primaryButtonColor =
    appearance?.customerAuthButtonBgColor || sectionStyle?.accentColor || '#C99E67';
  const cardRadiusPx =
    typeof sectionStyle?.borderRadiusPx === 'number' && sectionStyle.borderRadiusPx > 0
      ? sectionStyle.borderRadiusPx
      : 24;
  const customTextColor = sectionStyle?.textColor;

  const strength = evaluatePasswordStrength(regForm.password);
  const resetStrength = evaluatePasswordStrength(resetNewPassword);

  const handlePasswordLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = normalizePhoneNumber(phone);
    if (!/^09\d{9}$/.test(cleanPhone)) {
      setError('لطفاً شماره موبایل معتبر ۱۱ رقمی (شروع با 09) وارد کنید.');
      return;
    }
    if (!password.trim()) {
      setError('لطفاً رمز عبور خود را وارد کنید.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await onAuthenticate({
        identifier: cleanPhone,
        password: password.trim(),
        method: 'phone',
      });
      if (!res.ok) {
        setError(res.error || 'شماره موبایل یا رمز عبور معتبر نیست.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const requestStoreOtp = async () => {
    const cleanPhone = normalizePhoneNumber(phone);
    if (!/^09\d{9}$/.test(cleanPhone)) {
      setError('لطفاً شماره موبایل معتبر ۱۱ رقمی (شروع با 09) وارد کنید.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/store/auth/otp/request', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone }),
      });
      const data = await res.json().catch(() => null);
      if (!data) {
        setError('ارتباط با سرور پیامکی برقرار نشد. لطفاً از اجرای سرور اطمینان حاصل کنید.');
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
      setError('خطا در برقراری ارتباط با سرور برای ارسال پیامک.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyStoreOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpId) {
      await requestStoreOtp();
      return;
    }
    const cleanPhone = normalizePhoneNumber(phone);
    const cleanCode = normalizePhoneNumber(otpCode).replace(/\D/g, '');
    if (cleanCode.length < 4) {
      setError('لطفاً کد ۶ رقمی ارسال‌شده به موبایل خود را وارد کنید.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/store/auth/otp/verify', {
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
        setError(data.error || 'کد یکبار مصرف نامعتبر یا منقضی است.');
        return;
      }
      onOtpAuthenticated?.({
        token: data.token,
        user: data.user,
        orders: data.orders || [],
        tickets: data.tickets || [],
        addresses: data.addresses || [],
      });
    } catch {
      setError('خطا در تایید کد یکبار مصرف.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestResetOtp = async () => {
    const cleanPhone = normalizePhoneNumber(resetPhone || phone);
    if (!/^09\d{9}$/.test(cleanPhone)) {
      setError('لطفاً شماره موبایل معتبر ۱۱ رقمی (شروع با 09) وارد کنید.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/store/auth/password-reset/request', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone }),
      });
      const data = await res.json().catch(() => null);
      if (!data) {
        setError('ارتباط با سرور برای بازیابی رمز برقرار نشد.');
        return;
      }
      if (!res.ok) {
        setError(data.error || 'ارسال کد بازیابی پیامکی ناموفق بود.');
        return;
      }
      setResetPhone(cleanPhone);
      setResetOtpId(data.otpId);
      setResetOtpCode('');
      setOtpSecondsLeft(Number(data.expiresInSeconds) || 120);
      setResendCooldown(30);
    } catch {
      setError('خطا در ارسال پیامک بازیابی رمز عبور.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetOtpId) {
      await handleRequestResetOtp();
      return;
    }
    const cleanPhone = normalizePhoneNumber(resetPhone);
    const cleanCode = normalizePhoneNumber(resetOtpCode).replace(/\D/g, '');
    if (cleanCode.length < 4) {
      setError('لطفاً کد ۶ رقمی ارسال‌شده به موبایل خود را وارد کنید.');
      return;
    }
    if (!resetStrength.isValidMinLength) {
      setError('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setError('رمز عبور جدید و تکرار آن یکسان نیستند.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/store/auth/password-reset/confirm', {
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
        setError('ارتباط با سرور برای تغییر رمز عبور برقرار نشد.');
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
      setMode('login');
      setAuthMethod('password');
      setSuccessMsg(data.message || 'رمز عبور جدید با موفقیت ثبت شد. اکنون می‌توانید وارد شوید.');
    } catch {
      setError('خطا در ثبت رمز عبور جدید.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = normalizePhoneNumber(regForm.phone);
    const trimmedEmail = regForm.email.trim();
    if (regForm.fullName.trim().length < 2) {
      setError('لطفاً نام و نام خانوادگی را وارد کنید.');
      return;
    }
    if (trimmedEmail && !trimmedEmail.includes('@')) {
      setError('در صورت وارد کردن ایمیل، لطفاً آدرس معتبر وارد کنید.');
      return;
    }
    if (!/^09\d{9}$/.test(cleanPhone)) {
      setError('شماره موبایل معتبر وارد کنید (مثال: 09121234567).');
      return;
    }
    if (!strength.isValidMinLength) {
      setError('رمز عبور باید حداقل ۶ کاراکتر باشد.');
      return;
    }

    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await onRegisterCustomer({
        fullName: regForm.fullName.trim(),
        email: trimmedEmail,
        phone: cleanPhone,
        password: regForm.password,
      });
      if (!res.ok) {
        setError(res.error || 'خطا در ثبت‌نام حساب کاربری.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const strengthBarColors: Record<number, string> = {
    0: 'bg-slate-200',
    1: 'bg-rose-500',
    2: 'bg-amber-500',
    3: 'bg-sky-500',
    4: 'bg-emerald-600',
  };

  const strengthTextColors: Record<number, string> = {
    0: 'text-[#526583]',
    1: 'text-rose-600',
    2: 'text-amber-700',
    3: 'text-sky-700',
    4: 'text-emerald-700',
  };

  return (
    <div
      data-testid="customer-auth-view"
      onClick={() => editMode && onSelectSection?.('customer-auth')}
      style={{
        paddingTop: sectionStyle?.paddingY ? `${sectionStyle.paddingY}px` : undefined,
        paddingBottom: sectionStyle?.paddingY ? `${sectionStyle.paddingY}px` : undefined,
        fontSize: sectionStyle?.fontSizePx ? `${sectionStyle.fontSizePx}px` : undefined,
        textAlign: sectionStyle?.textAlign || undefined,
      }}
    >
      <HeroWaveHeader
        title={c('customer.auth.heroTitle')}
        subtitle={c('customer.auth.heroSubtitle')}
        titleContentKey="customer.auth.heroTitle"
        subtitleContentKey="customer.auth.heroSubtitle"
        appearance={appearance}
        sectionId="customer-auth"
        editMode={editMode}
        onSaveContent={onSaveContent}
        onToggleHideElement={onToggleHideElement}
        onSelectSection={onSelectSection}
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6 pb-10">
        {pendingCheckoutRedirect && (
          <div className="rounded-2xl bg-[#0A1830] text-[#F5DFB5] border border-[#C99E67]/50 px-5 py-3.5 flex items-center gap-3 shadow-lg text-sm font-medium">
            <ShoppingBag className="w-5 h-5 text-[#E2C391] shrink-0" />
            <span>
              برای تکمیل نهایی خرید و پرداخت، لطفاً ابتدا وارد حساب کاربری خود شوید یا ثبت‌نام کنید تا به‌صورت خودکار به صفحه تسویه حساب هدایت شوید.
            </span>
          </div>
        )}

        <div
          style={{
            backgroundColor: cardBgColor,
            borderRadius: `${cardRadiusPx}px`,
            color: customTextColor,
          }}
          className={`silk-card overflow-hidden shadow-xl ${
            editMode ? 'outline-2 outline-dashed outline-[#C99E67]/70' : ''
          }`}
        >
          <div
            style={{ backgroundColor: cardHeaderBgColor }}
            className="px-6 py-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#E2C391]" />
              <h2 className="text-base sm:text-lg font-bold text-[#F5DFB5]">
                {mode === 'forgot' ? (
                  'بازیابی رمز عبور با پیامک'
                ) : mode === 'login' ? (
                  <EditableText
                    contentKey="customer.auth.loginCardTitle"
                    value={c('customer.auth.loginCardTitle')}
                    editMode={editMode}
                    onSave={onSaveContent}
                  />
                ) : (
                  <EditableText
                    contentKey="customer.auth.registerCardTitle"
                    value={c('customer.auth.registerCardTitle')}
                    editMode={editMode}
                    onSave={onSaveContent}
                  />
                )}
              </h2>
            </div>

            <div className="flex items-center bg-white/10 rounded-full p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setSuccessMsg(null);
                }}
                style={mode === 'login' ? { backgroundColor: primaryButtonColor, color: '#0A1830' } : undefined}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'login' ? '' : 'text-white/80 hover:text-white'
                }`}
              >
                <EditableText
                  contentKey="customer.auth.loginTabBtn"
                  value={c('customer.auth.loginTabBtn')}
                  editMode={editMode}
                  onSave={onSaveContent}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setSuccessMsg(null);
                }}
                style={mode === 'register' ? { backgroundColor: primaryButtonColor, color: '#0A1830' } : undefined}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'register' ? '' : 'text-white/80 hover:text-white'
                }`}
              >
                <EditableText
                  contentKey="customer.auth.registerTabBtn"
                  value={c('customer.auth.registerTabBtn')}
                  editMode={editMode}
                  onSave={onSaveContent}
                />
              </button>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            {successMsg && (
              <p
                role="status"
                className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </p>
            )}
            {mode === 'forgot' ? (
              <form onSubmit={handleConfirmPasswordReset} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#142542] mb-1.5">
                    شماره موبایل حساب کاربری *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#A87D47] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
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
                      aria-label="شماره موبایل بازیابی رمز عبور"
                      className="w-full pr-10 pl-4 py-3 rounded-2xl bg-white border border-[#C99E67]/35 text-sm text-right focus:outline-none focus:border-[#C99E67]"
                    />
                  </div>
                </div>

                {resetOtpId && (
                  <div className="space-y-3 p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/35">
                    <div className="flex items-center justify-between text-xs text-[#526583]">
                      <span>کد تایید ۶ رقمی از طریق پیامک ارسال شد.</span>
                      <span className="font-bold text-[#142542]">
                        اعتبار: {toPersianDigits(otpSecondsLeft)} ثانیه
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#142542] mb-1.5">
                        کد تایید پیامکی *
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        inputMode="numeric"
                        maxLength={6}
                        value={resetOtpCode}
                        onChange={(e) => setResetOtpCode(e.target.value)}
                        placeholder="123456"
                        aria-label="کد تایید پیامکی بازیابی"
                        className="w-full px-4 py-3 rounded-2xl bg-white border border-[#C99E67]/45 text-center tracking-[0.45em] font-bold text-base focus:outline-none focus:border-[#C99E67]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#142542] mb-1.5">
                        رمز عبور جدید (حداقل ۶ کاراکتر) *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#A87D47] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showResetNewPassword ? 'text' : 'password'}
                          dir="ltr"
                          value={resetNewPassword}
                          onChange={(e) => setResetNewPassword(e.target.value)}
                          placeholder="رمز عبور جدید"
                          aria-label="رمز عبور جدید"
                          className="w-full pr-10 pl-11 py-2.5 rounded-xl bg-white border border-[#C99E67]/35 text-sm text-right"
                        />
                        <button
                          type="button"
                          onClick={() => setShowResetNewPassword((prev) => !prev)}
                          aria-label={showResetNewPassword ? 'مخفی کردن رمز جدید' : 'نمایش رمز جدید'}
                          className="absolute left-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#526583] hover:text-[#142542] cursor-pointer"
                        >
                          {showResetNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {resetNewPassword && (
                        <p className={`text-[11px] font-bold mt-1 ${strengthTextColors[resetStrength.score]}`}>
                          امنیت رمز: {resetStrength.label}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#142542] mb-1.5">
                        تکرار رمز عبور جدید *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#A87D47] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showResetConfirmPassword ? 'text' : 'password'}
                          dir="ltr"
                          value={resetConfirmPassword}
                          onChange={(e) => setResetConfirmPassword(e.target.value)}
                          placeholder="تکرار رمز عبور جدید"
                          aria-label="تکرار رمز عبور جدید"
                          className="w-full pr-10 pl-11 py-2.5 rounded-xl bg-white border border-[#C99E67]/35 text-sm text-right"
                        />
                        <button
                          type="button"
                          onClick={() => setShowResetConfirmPassword((prev) => !prev)}
                          aria-label={showResetConfirmPassword ? 'مخفی کردن تکرار رمز جدید' : 'نمایش تکرار رمز جدید'}
                          className="absolute left-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#526583] hover:text-[#142542] cursor-pointer"
                        >
                          {showResetConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={resendCooldown > 0 || submitting}
                      onClick={handleRequestResetOtp}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A1830] hover:text-[#A87D47] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>
                        {resendCooldown > 0
                          ? `ارسال مجدد (${toPersianDigits(resendCooldown)} ثانیه)`
                          : 'ارسال مجدد کد بازیابی'}
                      </span>
                    </button>
                  </div>
                )}

                {error && (
                  <p
                    role="alert"
                    className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2"
                  >
                    {error}
                  </p>
                )}

                {!resetOtpId ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleRequestResetOtp}
                    className="w-full py-3.5 rounded-full gold-gradient-btn text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <MessageSquareCode className="w-4 h-4" />
                    <span>{submitting ? 'در حال ارسال کد...' : 'ارسال کد پیامکی تغییر رمز عبور'}</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3.5 rounded-full gold-gradient-btn text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{submitting ? 'در حال ثبت رمز جدید...' : 'تایید کد و ثبت رمز عبور جدید'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setAuthMethod('password');
                    setError(null);
                  }}
                  className="w-full py-2.5 rounded-full border border-[#C99E67]/40 bg-white hover:bg-[#FAF5EC] text-[#142542] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Lock className="w-4 h-4 text-[#A87D47]" />
                  <span>بازگشت به صفحه ورود</span>
                </button>
              </form>
            ) : mode === 'login' ? (
              <>
                {authMethod === 'password' ? (
                  <form onSubmit={handlePasswordLoginSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-[#142542] mb-1.5">
                        <EditableText
                          contentKey="customer.auth.phoneLabel"
                          value={c('customer.auth.phoneLabel')}
                          editMode={editMode}
                          onSave={onSaveContent}
                        />
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-[#A87D47] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="tel"
                          dir="ltr"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="09123456789"
                          aria-label="شماره موبایل"
                          className="w-full pr-10 pl-4 py-3 rounded-2xl bg-white border border-[#C99E67]/35 text-sm text-right focus:outline-none focus:border-[#C99E67]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#142542] mb-1.5">
                        <EditableText
                          contentKey="customer.auth.passwordLabel"
                          value={c('customer.auth.passwordLabel')}
                          editMode={editMode}
                          onSave={onSaveContent}
                        />
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#A87D47] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showLoginPassword ? 'text' : 'password'}
                          dir="ltr"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="رمز عبور خود را وارد کنید"
                          aria-label="رمز عبور"
                          className="w-full pr-10 pl-11 py-3 rounded-2xl bg-white border border-[#C99E67]/35 text-sm text-right focus:outline-none focus:border-[#C99E67]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((prev) => !prev)}
                          aria-label={showLoginPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                          className="absolute left-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#526583] hover:text-[#142542] cursor-pointer"
                        >
                          {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {error && (
                      <p
                        role="alert"
                        className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2"
                      >
                        {error}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      style={
                        appearance?.customerAuthButtonBgColor &&
                        appearance.customerAuthButtonBgColor !== '#C99E67'
                          ? { background: primaryButtonColor, color: '#FFFFFF' }
                          : undefined
                      }
                      className="w-full py-3.5 rounded-full gold-gradient-btn text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        {submitting ? (
                          'در حال بررسی...'
                        ) : pendingCheckoutRedirect ? (
                          'ورود و ادامه تکمیل خرید'
                        ) : (
                          <EditableText
                            contentKey="customer.auth.passwordSubmitBtn"
                            value={c('customer.auth.passwordSubmitBtn')}
                            editMode={editMode}
                            onSave={onSaveContent}
                          />
                        )}
                      </span>
                    </button>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMethod('otp');
                          setError(null);
                          setSuccessMsg(null);
                        }}
                        className="flex-1 py-2.5 rounded-full border border-[#C99E67]/40 bg-white hover:bg-[#FAF5EC] text-[#142542] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <MessageSquareCode className="w-4 h-4 text-[#A87D47]" />
                        <EditableText
                          contentKey="customer.auth.switchToOtpBtn"
                          value={c('customer.auth.switchToOtpBtn')}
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
                          setMode('forgot');
                          setError(null);
                          setSuccessMsg(null);
                        }}
                        className="sm:px-5 py-2.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[#526583] hover:text-[#142542] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[#A87D47]" />
                        <span>فراموشی رمز عبور؟</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyStoreOtp} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-[#142542] mb-1.5">
                        <EditableText
                          contentKey="customer.auth.phoneLabel"
                          value={c('customer.auth.phoneLabel')}
                          editMode={editMode}
                          onSave={onSaveContent}
                        />
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-[#A87D47] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="tel"
                          dir="ltr"
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value);
                            if (otpId) {
                              setOtpId(null);
                              setOtpCode('');
                            }
                          }}
                          placeholder="09123456789"
                          aria-label="شماره موبایل برای کد یکبار مصرف"
                          className="w-full pr-10 pl-4 py-3 rounded-2xl bg-white border border-[#C99E67]/35 text-sm text-right focus:outline-none focus:border-[#C99E67]"
                        />
                      </div>
                    </div>

                    {otpId && (
                      <div className="space-y-3 p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/35">
                        <div className="flex items-center justify-between text-xs text-[#526583]">
                          <span>کد ۶ رقمی از طریق پیامک ارسال شد.</span>
                          <span className="font-bold text-[#142542]">
                            اعتبار: {toPersianDigits(otpSecondsLeft)} ثانیه
                          </span>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[#142542] mb-1.5">
                            کد یکبار مصرف ۶ رقمی
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            inputMode="numeric"
                            maxLength={6}
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value)}
                            placeholder="123456"
                            aria-label="کد یکبار مصرف"
                            className="w-full px-4 py-3 rounded-2xl bg-white border border-[#C99E67]/45 text-center tracking-[0.45em] font-bold text-base focus:outline-none focus:border-[#C99E67]"
                          />
                        </div>

                        <div className="flex items-center justify-between text-xs">
                          <button
                            type="button"
                            disabled={resendCooldown > 0 || submitting}
                            onClick={requestStoreOtp}
                            className="inline-flex items-center gap-1.5 font-bold text-[#0A1830] hover:text-[#A87D47] disabled:opacity-50 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>
                              {resendCooldown > 0
                                ? `ارسال مجدد (${toPersianDigits(resendCooldown)} ثانیه)`
                                : 'ارسال مجدد کد'}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    {error && (
                      <p
                        role="alert"
                        className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2"
                      >
                        {error}
                      </p>
                    )}

                    {!otpId ? (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={requestStoreOtp}
                        style={
                          appearance?.customerAuthButtonBgColor &&
                          appearance.customerAuthButtonBgColor !== '#C99E67'
                            ? { background: primaryButtonColor, color: '#FFFFFF' }
                            : undefined
                        }
                        className="w-full py-3.5 rounded-full gold-gradient-btn text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                      >
                        <MessageSquareCode className="w-4 h-4" />
                        <span>
                          {submitting ? (
                            'در حال ارسال کد...'
                          ) : (
                            <EditableText
                              contentKey="customer.auth.otpSubmitBtn"
                              value={c('customer.auth.otpSubmitBtn')}
                              editMode={editMode}
                              onSave={onSaveContent}
                            />
                          )}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={submitting}
                        style={
                          appearance?.customerAuthButtonBgColor &&
                          appearance.customerAuthButtonBgColor !== '#C99E67'
                            ? { background: primaryButtonColor, color: '#FFFFFF' }
                            : undefined
                        }
                        className="w-full py-3.5 rounded-full gold-gradient-btn text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>
                          {submitting ? (
                            'در حال تایید کد...'
                          ) : pendingCheckoutRedirect ? (
                            'تایید و ادامه تکمیل خرید'
                          ) : (
                            <EditableText
                              contentKey="customer.auth.otpVerifyBtn"
                              value={c('customer.auth.otpVerifyBtn')}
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
                      className="w-full py-2.5 rounded-full border border-[#C99E67]/40 bg-white hover:bg-[#FAF5EC] text-[#142542] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Lock className="w-4 h-4 text-[#A87D47]" />
                      <EditableText
                        contentKey="customer.auth.switchToPasswordBtn"
                        value={c('customer.auth.switchToPasswordBtn')}
                        editMode={editMode}
                        onSave={onSaveContent}
                      />
                    </button>
                  </form>
                )}
              </>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#142542] mb-1">
                      نام و نام خانوادگی *
                    </label>
                    <input
                      type="text"
                      value={regForm.fullName}
                      onChange={(e) => setRegForm((f) => ({ ...f, fullName: e.target.value }))}
                      placeholder="مثال: سارا محمدی"
                      aria-label="نام و نام خانوادگی ثبت نام"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/35 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#142542] mb-1">جیمیل یا ایمیل (اختیاری)</label>
                    <input
                      type="email"
                      dir="ltr"
                      value={regForm.email}
                      onChange={(e) => setRegForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder="example@gmail.com (اختیاری)"
                      aria-label="ایمیل ثبت نام"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/35 text-sm text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#142542] mb-1">شماره موبایل *</label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={regForm.phone}
                      onChange={(e) => setRegForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="09121234567"
                      aria-label="موبایل ثبت نام"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/35 text-sm text-right"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <label className="block text-xs font-bold text-[#142542]">
                    رمز عبور دلخواه (حداقل ۶ کاراکتر) *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#A87D47] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      dir="ltr"
                      value={regForm.password}
                      onChange={(e) => setRegForm((f) => ({ ...f, password: e.target.value }))}
                      placeholder="حداقل ۶ کاراکتر با حروف، عدد و نماد"
                      aria-label="رمز عبور ثبت نام"
                      className="w-full pr-10 pl-11 py-2.5 rounded-xl bg-white border border-[#C99E67]/35 text-sm text-right"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword((prev) => !prev)}
                      aria-label={showRegPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                      className="absolute left-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#526583] hover:text-[#142542] cursor-pointer"
                    >
                      {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/25 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#526583]">سطح امنیت رمز عبور:</span>
                      <span className={`font-bold ${strengthTextColors[strength.score]}`}>
                        {strength.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                      {[1, 2, 3, 4].map((level) => (
                        <span
                          key={level}
                          className={`h-1.5 rounded-full transition-colors ${
                            strength.score >= level ? strengthBarColors[strength.score] : 'bg-slate-200'
                          }`}
                        />
                      ))}
                    </div>

                    <div className="space-y-1 pt-1">
                      {[
                        { ok: strength.checks.minLength, text: 'حداقل ۶ کاراکتر باشد (الزامی)' },
                        { ok: strength.checks.hasMixedCase, text: 'ترکیب حروف کوچک و بزرگ انگلیسی (مثل A-z)' },
                        { ok: strength.checks.hasNumber, text: 'شامل حداقل یک عدد (۰-۹)' },
                        { ok: strength.checks.hasSpecial, text: 'شامل نماد خاص مثل @ # $ ! برای امنیت حداکثری' },
                      ].map((rule, idx) => (
                        <div key={idx} className="flex items-center gap-1.5 text-[11px]">
                          {rule.ok ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 text-[#A87D47] shrink-0" />
                          )}
                          <span className={rule.ok ? 'text-emerald-700 font-semibold' : 'text-[#526583]'}>
                            {rule.text}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {error && (
                  <p
                    role="alert"
                    className="text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  style={
                    appearance?.customerAuthButtonBgColor &&
                    appearance.customerAuthButtonBgColor !== '#C99E67'
                      ? { background: primaryButtonColor, color: '#FFFFFF' }
                      : undefined
                  }
                  className="w-full py-3.5 rounded-full gold-gradient-btn text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {submitting ? (
                      'در حال ثبت‌نام...'
                    ) : pendingCheckoutRedirect ? (
                      'ثبت‌نام و ادامه تکمیل خرید'
                    ) : (
                      <EditableText
                        contentKey="customer.auth.registerSubmitBtn"
                        value={c('customer.auth.registerSubmitBtn')}
                        editMode={editMode}
                        onSave={onSaveContent}
                      />
                    )}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

