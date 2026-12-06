import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  ShoppingBag,
  UserPlus,
} from 'lucide-react';
import type { LoginMethod } from '../types/store';
import { evaluatePasswordStrength, normalizePhoneNumber } from '../utils/storeLogic';
import { HeroWaveHeader } from './HeroWaveHeader';

interface AccountAuthViewProps {
  pendingCheckoutRedirect?: boolean;
  onAuthenticate: (data: {
    identifier: string;
    password: string;
    method: LoginMethod;
  }) => Promise<{ ok: boolean; error?: string }>;
  onRegisterCustomer: (data: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export const AccountAuthView: React.FC<AccountAuthViewProps> = ({
  pendingCheckoutRedirect = false,
  onAuthenticate,
  onRegisterCustomer,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loginMethod, setLoginMethod] = useState<LoginMethod>('email');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [regForm, setRegForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
  });

  const strength = evaluatePasswordStrength(regForm.password);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      setError('لطفاً ایمیل/شماره موبایل و رمز عبور خود را وارد کنید.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await onAuthenticate({
        identifier: identifier.trim(),
        password: password.trim(),
        method: loginMethod,
      });
      if (!res.ok) {
        setError(res.error || 'اطلاعات ورود معتبر نیست.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = normalizePhoneNumber(regForm.phone);
    if (regForm.fullName.trim().length < 2) {
      setError('لطفاً نام و نام خانوادگی را وارد کنید.');
      return;
    }
    if (!regForm.email.includes('@')) {
      setError('لطفاً آدرس جیمیل یا ایمیل معتبر وارد کنید.');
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
    setSubmitting(true);
    try {
      const res = await onRegisterCustomer({
        fullName: regForm.fullName.trim(),
        email: regForm.email.trim(),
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
    <div>
      <HeroWaveHeader
        title="ورود و ثبت‌نام حساب کاربری"
        subtitle="با جیمیل یا شماره موبایل خود وارد حساب مشتریان شَـم گالری شوید"
        editMode={false}
        onSaveContent={() => {}}
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {pendingCheckoutRedirect && (
          <div className="rounded-2xl bg-[#0A1830] text-[#F5DFB5] border border-[#C99E67]/50 px-5 py-3.5 flex items-center gap-3 shadow-lg text-sm font-medium">
            <ShoppingBag className="w-5 h-5 text-[#E2C391] shrink-0" />
            <span>
              برای تکمیل نهایی خرید و پرداخت، لطفاً ابتدا وارد حساب کاربری خود شوید یا ثبت‌نام کنید تا به‌صورت خودکار به صفحه تسویه حساب هدایت شوید.
            </span>
          </div>
        )}

        <div className="silk-card rounded-3xl overflow-hidden shadow-xl">
          <div className="bg-[#0A1830] px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#E2C391]" />
              <h2 className="text-base sm:text-lg font-bold text-[#F5DFB5]">
                {mode === 'login' ? 'ورود به حساب کاربری شَـم گالری' : 'ایجاد حساب کاربری جدید'}
              </h2>
            </div>

            <div className="flex items-center bg-white/10 rounded-full p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[#C99E67] text-[#0A1830]'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                ورود به حساب
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-[#C99E67] text-[#0A1830]'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                ثبت‌نام جدید
              </button>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            {mode === 'login' ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { id: 'email' as const, label: 'جیمیل / ایمیل', icon: Mail },
                    { id: 'phone' as const, label: 'شماره موبایل', icon: Phone },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = loginMethod === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setLoginMethod(tab.id);
                          setIdentifier('');
                          setError(null);
                        }}
                        className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl border text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-[#142542] text-white border-[#142542] shadow-md'
                            : 'bg-white border-[#C99E67]/30 text-[#142542] hover:border-[#C99E67]'
                        }`}
                      >
                        <Icon className="w-4 h-4 text-[#C99E67]" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[#142542] mb-1.5">
                      {loginMethod === 'email' ? 'آدرس جیمیل یا ایمیل' : 'شماره موبایل'}
                    </label>
                    <input
                      type={loginMethod === 'email' ? 'email' : 'tel'}
                      dir="ltr"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={loginMethod === 'email' ? 'example@gmail.com' : '09121234567'}
                      aria-label="شناسه ورود"
                      className="w-full px-4 py-3 rounded-2xl bg-white border border-[#C99E67]/35 text-sm text-right focus:outline-none focus:border-[#C99E67]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#142542] mb-1.5">رمز عبور</label>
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
                    className="w-full py-3.5 rounded-full gold-gradient-btn text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {submitting
                        ? 'در حال بررسی...'
                        : pendingCheckoutRedirect
                          ? 'ورود و ادامه تکمیل خرید'
                          : 'ورود به پنل کاربری'}
                    </span>
                  </button>
                </form>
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
                    <label className="block text-xs font-bold text-[#142542] mb-1">جیمیل یا ایمیل *</label>
                    <input
                      type="email"
                      dir="ltr"
                      value={regForm.email}
                      onChange={(e) => setRegForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder="example@gmail.com"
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
                  className="w-full py-3.5 rounded-full gold-gradient-btn text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'در حال ثبت‌نام...'
                      : pendingCheckoutRedirect
                        ? 'ثبت‌نام و ادامه تکمیل خرید'
                        : 'ثبت‌نام و ورود به پنل کاربری'}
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
