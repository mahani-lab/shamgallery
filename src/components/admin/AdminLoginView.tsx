import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { LoginMethod, ManagedUser } from '../../types/store';

interface AdminLoginViewProps {
  onSuccess: (token: string, user: ManagedUser, sessionId?: string) => void;
}

export const AdminLoginView: React.FC<AdminLoginViewProps> = ({ onSuccess }) => {
  const [method, setMethod] = useState<LoginMethod>('email');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 2FA Step
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [devHint, setDevHint] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password.trim()) {
      setError('لطفاً ایمیل یا شماره موبایل و رمز عبور خود را وارد کنید.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          method,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'ورود ناموفق بود.');
        return;
      }

      if (data.requiresTwoFactor && data.challengeId) {
        setChallengeId(data.challengeId);
        setDevHint(data.devVerificationHint || null);
        return;
      }

      onSuccess(data.token, data.user, data.sessionId);
    } catch {
      setError('خطا در برقراری ارتباط با سرور مدیریت.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId || !otpCode.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/auth/verify-2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId, code: otpCode.trim() }),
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

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#071224] flex flex-col justify-between p-4 sm:p-8 relative overflow-hidden"
    >
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between text-xs text-slate-300 z-10">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#C99E67]" />
          <span className="font-semibold text-white">پرتال مستقل مدیریت فروشگاه شَـم گالری</span>
        </div>
        <a
          href="/"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-slate-200 hover:bg-white/10 transition"
        >
          <span>بازگشت به فروشگاه</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      </div>

      <div className="w-full max-w-md mx-auto my-auto z-10">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2 pb-4 border-b border-slate-100">
            <p className="font-editorial text-2xl font-bold tracking-[0.2em] text-[#0A1830]">
              SHĀM GALLERY
            </p>
            <h1 className="text-lg font-extrabold text-slate-900">
              {challengeId ? 'تایید هویت دو مرحله‌ای (2FA)' : 'ورود به پنل مدیریت فروشگاه'}
            </h1>
            <p className="text-xs text-slate-500">
              {challengeId
                ? 'کد ۶ رقمی تایید ارسال‌شده را برای ادامه وارد کنید.'
                : 'دامنه و حساب مدیریت کاملاً از پنل مشتریان تفکیک شده است.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!challengeId ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setMethod('email');
                    setIdentifier('');
                  }}
                  className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    method === 'email'
                      ? 'bg-[#0A1830] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>ورود با ایمیل</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('phone');
                    setIdentifier('');
                  }}
                  className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    method === 'phone'
                      ? 'bg-[#0A1830] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>ورود با موبایل</span>
                </button>
              </div>

              <div>
                <label
                  htmlFor="admin-login-identifier"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  {method === 'email' ? 'ایمیل سازمانی مدیر' : 'شماره موبایل مدیر'}
                </label>
                <input
                  id="admin-login-identifier"
                  type={method === 'email' ? 'email' : 'tel'}
                  dir="ltr"
                  autoComplete={method === 'email' ? 'email' : 'tel'}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={method === 'email' ? 'manager@example.com' : '09120000000'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0A1830] outline-none text-sm text-left text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-login-password"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  رمز عبور
                </label>
                <div className="relative">
                  <input
                    id="admin-login-password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 pl-10 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0A1830] outline-none text-sm text-left text-slate-900"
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
                className="w-full py-3 rounded-xl bg-[#0A1830] hover:bg-[#14294A] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
              >
                <Lock className="w-4 h-4 text-[#C99E67]" />
                <span>{loading ? 'در حال بررسی اعتبار...' : 'ورود به پیشخوان مدیریت'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyTwoFactor} className="space-y-4">
              {devHint && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                  کد تایید آزمایشی شما: <strong dir="ltr">{devHint}</strong>
                </div>
              )}
              <div>
                <label htmlFor="admin-otp-input" className="block text-xs font-bold text-slate-700 mb-1.5">
                  کد ۶ رقمی تایید دو مرحله‌ای
                </label>
                <input
                  id="admin-otp-input"
                  type="text"
                  dir="ltr"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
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
                    setOtpCode('');
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  بازگشت
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <p className="text-center text-[11px] text-slate-400 z-10">
        محافظت‌شده با رمزنگاری نشست، محدودسازی تلاش ورود و تفکیک نقش‌های مدیریتی
      </p>
    </div>
  );
};
