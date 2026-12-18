import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  RefreshCw,
  Save,
  TrendingUp,
} from 'lucide-react';
import { Ga4Config } from '../../types/store';
import { Ga4ReportSummary } from '../../utils/adminAnalytics';
import { formatToman, toPersianDigits } from '../../utils/storeLogic';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';

interface GoogleAnalyticsTabProps {
  authToken: string;
  initialConfig: Ga4Config;
  onConfigUpdated: (cfg: Ga4Config) => void;
}

export const GoogleAnalyticsTab: React.FC<GoogleAnalyticsTabProps> = ({
  authToken,
  initialConfig,
  onConfigUpdated,
}) => {
  const [enabled, setEnabled] = useState(initialConfig.enabled);
  const [measurementId, setMeasurementId] = useState(initialConfig.measurementId);
  const [propertyId, setPropertyId] = useState(initialConfig.propertyId);
  const [apiSecret, setApiSecret] = useState('');
  const [showApiSecret, setShowApiSecret] = useState(false);
  const [hasSecret, setHasSecret] = useState(Boolean(initialConfig.hasApiSecretConfigured));
  const [daysRange, setDaysRange] = useState(30);
  const [report, setReport] = useState<Ga4ReportSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setEnabled(initialConfig.enabled);
    setMeasurementId(initialConfig.measurementId);
    setPropertyId(initialConfig.propertyId);
    setHasSecret(Boolean(initialConfig.hasApiSecretConfigured));
  }, [
    initialConfig.enabled,
    initialConfig.measurementId,
    initialConfig.propertyId,
    initialConfig.hasApiSecretConfigured,
  ]);

  const loadReport = async (days = daysRange, showRefreshBanner = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/ga4/report?days=${days}&_ts=${Date.now()}`, {
        credentials: 'include',
        cache: 'no-store',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setReport(data.report);
        if (data.ga4Config) {
          setHasSecret(Boolean(data.ga4Config.hasApiSecretConfigured));
        }
        const nowStr = new Date().toLocaleTimeString('fa-IR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setLastRefreshedAt(nowStr);
        if (showRefreshBanner) {
          setFeedback(`گزارش آمار در ساعت ${nowStr} با موفقیت بروزرسانی شد.`);
        }
      } else {
        setErrorMsg('دریافت گزارش Google Analytics ناموفق بود.');
      }
    } catch {
      setErrorMsg('خطا در برقراری ارتباط با سرور برای دریافت گزارش آنالیتیکس.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReport(daysRange, false);
  }, [daysRange]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/ga4', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          enabled,
          measurementId,
          propertyId,
          apiSecret: apiSecret.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ga4Config) {
        setHasSecret(Boolean(data.ga4Config.hasApiSecretConfigured));
        setApiSecret('');
        onConfigUpdated(data.ga4Config);
        setFeedback('تنظیمات Google Analytics 4 با موفقیت و امنیت کامل روی سرور ذخیره شد.');
        await loadReport(daysRange);
      } else {
        setErrorMsg(data.error || 'ذخیره پیکربندی GA4 با خطا مواجه شد.');
      }
    } catch {
      setErrorMsg('خطای ارتباط با سرور هنگام ذخیره تنظیمات GA4.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Range Selector */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0A1830]" />
            <AdminEditableText
              contentKey="admin.tab.analytics.title"
              fallback="اتصال Google Analytics 4 و تحلیل قیف تبدیل فروشگاه"
            />
          </h2>
          <p className="text-xs text-slate-500">
            پایش بازدیدکنندگان واقعی، صفحات و محصولات پربازدید، ورودی گوگل/اینستاگرام و قیف خرید
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {lastRefreshedAt && (
            <span className="text-[11px] font-semibold text-slate-500">
              آخرین بروزرسانی: {lastRefreshedAt}
            </span>
          )}
          <select
            value={daysRange}
            onChange={(e) => setDaysRange(Number(e.target.value))}
            aria-label="بازه زمانی آنالیتیکس"
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold"
          >
            <option value={7}>۷ روز اخیر</option>
            <option value={30}>۳۰ روز اخیر</option>
            <option value={90}>۹۰ روز اخیر</option>
          </select>
          <button
            type="button"
            disabled={loading}
            data-testid="refresh-analytics-btn"
            onClick={() => void loadReport(daysRange, true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'در حال بروزرسانی...' : 'بروزرسانی آمار'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
          {errorMsg}
        </div>
      )}

      {/* Connection Credentials Form (Secret stays server-side) */}
      <form
        onSubmit={handleSaveConfig}
        className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <span className="font-extrabold text-slate-900">تنظیمات اتصال به GA4 Property</span>
          <span
            className={`px-2.5 py-1 rounded-lg font-bold ${
              enabled && measurementId
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {enabled && measurementId ? 'متصل و در حال ثبت رویدادها' : 'غیرفعال'}
          </span>
        </div>

        {feedback && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{feedback}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Measurement ID</label>
            <input
              type="text"
              dir="ltr"
              value={measurementId}
              onChange={(e) => setMeasurementId(e.target.value)}
              placeholder="G-XXXXXXXXXX"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">GA4 Property ID</label>
            <input
              type="text"
              dir="ltr"
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
              placeholder="482910475"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              API Secret (ذخیره امن فقط در سرور{' '}
              {hasSecret ? '· تنظیم‌شده' : '· تنظیم‌نشده'})
            </label>
            <div className="relative">
              <input
                type={showApiSecret ? 'text' : 'password'}
                dir="ltr"
                value={apiSecret}
                onChange={(e) => setApiSecret(e.target.value)}
                placeholder={hasSecret ? '•••••••••••••••• (برای تغییر وارد کنید)' : 'کلید محرمانه GA4'}
                className="w-full px-3 pl-9 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
              <button
                type="button"
                onClick={() => setShowApiSecret((prev) => !prev)}
                aria-label={showApiSecret ? 'مخفی کردن کلید GA4' : 'نمایش کلید GA4'}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showApiSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            <span>فعال‌سازی رهگیری بازدید صفحات، محصولات و رویدادهای خرید</span>
          </label>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#C99E67]" />
            <span>ذخیره پیکربندی GA4</span>
          </button>
        </div>
      </form>

      {/* Live Analytics KPIs & Funnel */}
      {report && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
              <span className="text-slate-500 font-bold">کاربران آنلاین لحظه‌ای</span>
              <p className="text-xl font-extrabold text-emerald-700 tabular-nums">
                {toPersianDigits(report.realtimeActiveUsers)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
              <span className="text-slate-500 font-bold">تعداد بازدیدکنندگان یکتا</span>
              <p className="text-xl font-extrabold text-slate-900 tabular-nums">
                {toPersianDigits(report.visitorsCount)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
              <span className="text-slate-500 font-bold">تعداد بازدید صفحات</span>
              <p className="text-xl font-extrabold text-slate-900 tabular-nums">
                {toPersianDigits(report.pageViews)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
              <span className="text-slate-500 font-bold">نرخ تبدیل خرید</span>
              <p className="text-xl font-extrabold text-[#A87D47] tabular-nums">
                {toPersianDigits(report.conversionRatePercent)}٪
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
              <span className="text-slate-500 font-bold">درآمد ثبت‌شده</span>
              <p className="text-base font-extrabold text-slate-900 tabular-nums">
                {formatToman(report.totalRevenue)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
            {/* Conversion Funnel */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#A87D47]" />
                <span>قیف تبدیل فروشگاه</span>
              </h3>
              {[
                { label: 'بازدید صفحات', count: report.pageViews },
                { label: 'مشاهده صفحه محصول', count: report.productViews },
                { label: 'افزودن به سبد خرید', count: report.addToCartCount },
                { label: 'ورود به تسویه حساب', count: report.beginCheckoutCount },
                { label: 'تکمیل خرید موفق', count: report.purchaseCount },
              ].map((step) => {
                const maxVal = Math.max(1, report.pageViews);
                const pct = Math.min(100, Math.round((step.count / maxVal) * 100));
                return (
                  <div key={step.label} className="space-y-1">
                    <div className="flex justify-between font-bold">
                      <span>{step.label}</span>
                      <span className="tabular-nums">{toPersianDigits(step.count)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-[#0A1830] rounded-full"
                        style={{ width: `${step.count === 0 ? 0 : Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Traffic Sources */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#0A1830]" />
                <span>منابع ورودی ترافیک</span>
              </h3>
              <div className="space-y-2.5">
                {report.sources.length === 0 ? (
                  <p className="text-slate-500 py-3">هنوز ورودی ثبت نشده است.</p>
                ) : (
                  report.sources.map((src) => (
                    <div
                      key={src.source}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <span className="font-bold text-slate-800">{src.label}</span>
                      <span className="font-extrabold tabular-nums">
                        {toPersianDigits(src.visits)} بازدید
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Top Pages & Top Products */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="space-y-2">
                <h3 className="text-sm font-extrabold text-slate-900">صفحات پربازدید</h3>
                {report.topPages.length === 0 ? (
                  <p className="text-slate-500 py-2">هنوز بازدیدی ثبت نشده است.</p>
                ) : (
                  report.topPages.map((pg) => (
                    <div key={pg.path} className="flex justify-between py-1 border-b border-slate-100">
                      <span dir="ltr" className="font-mono text-slate-700">
                        {pg.path}
                      </span>
                      <span className="font-bold tabular-nums">{toPersianDigits(pg.views)}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-extrabold text-slate-900">محصولات پربازدید</h3>
                {report.topProducts.length === 0 ? (
                  <p className="text-slate-500 py-2">هنوز بازدید محصولی ثبت نشده است.</p>
                ) : (
                  report.topProducts.map((pr) => (
                    <div key={pr.productId} className="flex justify-between py-1 border-b border-slate-100">
                      <span className="font-bold text-slate-800">{pr.name}</span>
                      <span className="font-bold tabular-nums">{toPersianDigits(pr.views)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
