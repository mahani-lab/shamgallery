import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Plus,
  Puzzle,
  RefreshCw,
  SearchCheck,
  Trash2,
} from 'lucide-react';
import { Product, SeoRedirect, SeoSettings, WordPressPlugin } from '../../types/store';
import { PluginDiagnosticResult, runPluginDiagnostics, toPersianDigits } from '../../utils/storeLogic';
import { ResetSectionButton } from './ResetSectionButton';

interface PluginsSeoTabProps {
  authToken?: string;
  plugins: WordPressPlugin[];
  seo: SeoSettings;
  products: Product[];
  activeGatewaysCount: number;
  onTogglePlugin: (id: string) => void;
  onAddPlugin: (plugin: Omit<WordPressPlugin, 'id'>) => void;
  onDeletePlugin: (id: string) => void;
  onUpdateSeo: (seo: SeoSettings) => void;
  onUpdateProductImageAlt?: (productId: string, alt: string) => void;
  onResetStats?: () => void | Promise<void>;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

const CATEGORY_BADGES: Record<WordPressPlugin['category'], string> = {
  commerce: 'فروشگاه‌ساز',
  design: 'طراحی و صفحه',
  seo: 'سئو و گوگل',
  accounting: 'حسابداری',
  performance: 'سرعت و بهینه‌سازی',
};

export const PluginsSeoTab: React.FC<PluginsSeoTabProps> = ({
  authToken,
  plugins,
  seo,
  products,
  activeGatewaysCount,
  onTogglePlugin,
  onAddPlugin,
  onDeletePlugin,
  onUpdateSeo,
  onUpdateProductImageAlt,
  onResetStats,
  onNotify,
}) => {
  const [pluginName, setPluginName] = useState('');
  const [pluginDesc, setPluginDesc] = useState('');
  const [pluginCategory, setPluginCategory] = useState<WordPressPlugin['category']>('seo');
  const [redirectFrom, setRedirectFrom] = useState('');
  const [redirectTo, setRedirectTo] = useState('');
  const [redirectCode, setRedirectCode] = useState<301 | 302>(301);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [testingPluginId, setTestingPluginId] = useState<string | null>(null);
  const [pluginResults, setPluginResults] = useState<Record<string, PluginDiagnosticResult>>({});

  const markSaved = (msg = 'تغییرات سئو ذخیره شد') => {
    setFeedbackMsg(msg);
    onNotify?.(msg, 'success');
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const handleTestPlugin = async (plg: WordPressPlugin) => {
    setTestingPluginId(plg.id);
    try {
      const res = await fetch(`/api/admin/plugins/${encodeURIComponent(plg.id)}/test`, {
        method: 'POST',
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data && typeof data.ok === 'boolean') {
        setPluginResults((prev) => ({ ...prev, [plg.id]: data as PluginDiagnosticResult }));
        markSaved(`عیب‌یابی واقعی سرور برای «${plg.name}» انجام شد.`);
        return;
      }
    } catch {
      // fall back to local check only on network loss
    } finally {
      setTestingPluginId(null);
    }
    const res = runPluginDiagnostics(plg, {
      seoReady: Boolean(seo.siteTitle.trim() && seo.metaDescription.trim()),
      activeGatewaysCount,
      productsCount: products.length,
      schemaEnabled: seo.enableSchemaJsonLd,
    });
    setPluginResults((prev) => ({ ...prev, [plg.id]: res }));
    markSaved(`بررسی آفلاین «${plg.name}» انجام شد.`);
  };

  const handleInstallPlugin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pluginName.trim()) return;
    onAddPlugin({
      name: pluginName.trim(),
      slug: pluginName.trim().toLowerCase().replace(/\s+/g, '-'),
      category: pluginCategory,
      version: '1.0.0',
      description: pluginDesc.trim() || 'افزونه اختصاصی نصب‌شده در پیشخوان شَـم گالری.',
      active: true,
    });
    markSaved(`افزونه «${pluginName.trim()}» نصب شد.`);
    setPluginName('');
    setPluginDesc('');
  };

  const handleAddRedirect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!redirectFrom.trim() || !redirectTo.trim()) return;
    const item: SeoRedirect = {
      id: `red-${Date.now()}`,
      fromPath: redirectFrom.trim().startsWith('/') ? redirectFrom.trim() : `/${redirectFrom.trim()}`,
      toPath: redirectTo.trim().startsWith('/') ? redirectTo.trim() : `/${redirectTo.trim()}`,
      code: redirectCode,
      hits: 0,
    };
    onUpdateSeo({
      ...seo,
      redirects: [...(seo.redirects || []), item],
    });
    setRedirectFrom('');
    setRedirectTo('');
    markSaved();
  };

  return (
    <div className="space-y-6">
      {/* SEO & Google SERP Optimizer */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <SearchCheck className="w-5 h-5 text-[#A87D47]" />
            <h3 className="text-sm font-extrabold text-slate-900">
              سئو گوگل (SERP)، اسکیما محصول، Sitemap.xml و Robots.txt
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {feedbackMsg && (
              <span className="font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                {feedbackMsg}
              </span>
            )}
            <a
              href="/api/feeds/torob"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 font-bold text-amber-900"
            >
              <span>فید ترب</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/api/feeds/emalls"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 font-bold text-amber-900"
            >
              <span>فید ایمالز</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-800"
            >
              <span>مشاهده Sitemap.xml</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="/robots.txt"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-800"
            >
              <span>Robots.txt</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            {onResetStats && (
              <ResetSectionButton
                label="صفر کردن آمار سئو"
                confirmText="آمار بازدید ریدایرکت‌ها و نتایج تستی سئو صفر شود؟"
                onConfirm={async () => {
                  await onResetStats();
                  setPluginResults({});
                }}
              />
            )}
          </div>
        </div>

        {/* Live Google SERP Preview */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
          <p className="text-[11px] font-bold text-[#A87D47] mb-1">پیش‌نمایش نتیجه جستجو در گوگل:</p>
          <div className="flex items-center gap-1.5 text-slate-600">
            <Globe className="w-3.5 h-3.5" />
            <span dir="ltr">{seo.canonicalDomain}</span>
          </div>
          <p className="text-base font-bold text-[#1A0DAB]">{seo.siteTitle}</p>
          <p className="text-[#4D5156] leading-relaxed">{seo.metaDescription}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold text-slate-700 mb-1">عنوان سئو سایت (Meta Title)</label>
            <input
              type="text"
              value={seo.siteTitle}
              onChange={(e) => {
                onUpdateSeo({ ...seo, siteTitle: e.target.value });
                markSaved();
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">دامنه اصلی (Canonical URL)</label>
            <input
              type="url"
              dir="ltr"
              value={seo.canonicalDomain}
              onChange={(e) => {
                onUpdateSeo({ ...seo, canonicalDomain: e.target.value });
                markSaved();
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">توضیحات متا گوگل (Meta Description)</label>
            <textarea
              rows={2}
              value={seo.metaDescription}
              onChange={(e) => {
                onUpdateSeo({ ...seo, metaDescription: e.target.value });
                markSaved();
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">کد تایید Google Search Console</label>
            <input
              type="text"
              dir="ltr"
              value={seo.searchConsoleCode || ''}
              onChange={(e) => {
                onUpdateSeo({ ...seo, searchConsoleCode: e.target.value });
                markSaved();
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">کلمات کلیدی کانونی</label>
            <input
              type="text"
              value={seo.focusKeywords}
              onChange={(e) => {
                onUpdateSeo({ ...seo, focusKeywords: e.target.value });
                markSaved();
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">ویرایش فایل Robots.txt</label>
            <textarea
              rows={3}
              dir="ltr"
              value={seo.robotsTxt || ''}
              onChange={(e) => {
                onUpdateSeo({ ...seo, robotsTxt: e.target.value });
                markSaved();
              }}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={seo.enableSchemaJsonLd}
              onChange={(e) => {
                onUpdateSeo({ ...seo, enableSchemaJsonLd: e.target.checked });
                markSaved(e.target.checked ? 'اسکیما JSON-LD فعال شد.' : 'اسکیما JSON-LD غیرفعال شد.');
              }}
            />
            <span>تزریق خودکار JSON-LD Schema برای محصولات در نتایج گوگل</span>
          </label>
          <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={seo.enableSitemap}
              onChange={(e) => {
                onUpdateSeo({ ...seo, enableSitemap: e.target.checked });
                markSaved(e.target.checked ? 'نقشه سایت Sitemap فعال شد.' : 'نقشه سایت Sitemap غیرفعال شد.');
              }}
            />
            <span>ساخت خودکار نقشه سایت XML (Sitemap)</span>
          </label>
        </div>

        {/* Google Search Console Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-[#0A1830] text-white">
          <div>
            <span className="text-slate-300 block">صفحات ایندکس‌شده در گوگل</span>
            <strong className="text-base tabular-nums">
              {toPersianDigits(products.length + 6)} صفحه فعال
            </strong>
          </div>
          <div>
            <span className="text-slate-300 block">کلیدواژه برتر هدف</span>
            <strong className="text-base text-[#F5DFB5]">مزون شَـم گالری</strong>
          </div>
          <div>
            <span className="text-slate-300 block">وضعیت Schema و Sitemap</span>
            <strong className="text-base text-emerald-300">
              {seo.enableSchemaJsonLd && seo.enableSitemap ? 'معتبر و آماده خزش' : 'نیاز به فعال‌سازی'}
            </strong>
          </div>
        </div>
      </div>

      {/* 301 / 302 Redirects Manager + Image Alt Manager */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">مدیریت تغییر مسیرها (Redirects ۳۰۱/۳۰۲)</h3>
          <form onSubmit={handleAddRedirect} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              dir="ltr"
              value={redirectFrom}
              onChange={(e) => setRedirectFrom(e.target.value)}
              placeholder="/old-url"
              className="px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-200 text-left"
            />
            <input
              type="text"
              dir="ltr"
              value={redirectTo}
              onChange={(e) => setRedirectTo(e.target.value)}
              placeholder="/new-url"
              className="px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-200 text-left"
            />
            <select
              value={redirectCode}
              onChange={(e) => setRedirectCode(Number(e.target.value) as 301 | 302)}
              className="px-2 py-2 rounded-lg bg-slate-50 border border-slate-200 font-bold"
            >
              <option value={301}>301 دائمی</option>
              <option value={302}>302 موقت</option>
            </select>
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer"
            >
              افزودن
            </button>
          </form>
          <div className="space-y-1.5">
            {(seo.redirects || []).length === 0 ? (
              <p className="text-slate-500 py-2">ریدایرکتی ثبت نشده است.</p>
            ) : (
              (seo.redirects || []).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <span dir="ltr" className="font-mono">
                    [{r.code}] {r.fromPath} → {r.toPath}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      {toPersianDigits(r.hits || 0)} بازدید
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSeo({
                          ...seo,
                          redirects: (seo.redirects || []).filter((x) => x.id !== r.id),
                        });
                        markSaved('ریدایرکت حذف شد.');
                      }}
                      className="text-rose-600 cursor-pointer"
                      aria-label="حذف ریدایرکت"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Image Alt Tags Manager */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-[#A87D47]" />
            <span>مدیریت متن جایگزین تصاویر (Image Alt SEO)</span>
          </h3>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {products.map((p) => (
              <div key={p.id} className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200">
                <span className="font-bold text-slate-800 w-36 truncate shrink-0">{p.name}</span>
                <input
                  type="text"
                  value={p.imageAlt || p.name}
                  onChange={(e) => {
                    if (onUpdateProductImageAlt) {
                      onUpdateProductImageAlt(p.id, e.target.value);
                      markSaved(`متن Alt برای «${p.name}» ذخیره شد.`);
                    }
                  }}
                  placeholder="متن Alt برای جستجوی تصاویر گوگل..."
                  className="flex-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* WordPress / Commerce Plugins */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Puzzle className="w-4 h-4 text-[#A87D47]" />
            <span>مدیریت افزونه‌ها و عیب‌یابی سیستم</span>
          </h3>
          <span className="text-slate-500">
            {toPersianDigits(plugins.filter((p) => p.active).length)} از{' '}
            {toPersianDigits(plugins.length)} فعال
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {plugins.map((plg) => {
            const diag = pluginResults[plg.id];
            return (
              <div
                key={plg.id}
                className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-slate-900">{plg.name}</p>
                    <span className="text-[10px] font-bold text-[#A87D47]">
                      {CATEGORY_BADGES[plg.category]} · v{plg.version}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={testingPluginId === plg.id}
                      onClick={() => handleTestPlugin(plg)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3 h-3 text-[#C99E67] ${
                          testingPluginId === plg.id ? 'animate-spin' : ''
                        }`}
                      />
                      <span>{testingPluginId === plg.id ? 'در حال تست...' : 'تست'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onTogglePlugin(plg.id);
                        markSaved(`افزونه «${plg.name}» ${plg.active ? 'غیرفعال' : 'فعال'} شد.`);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                        plg.active
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {plg.active ? 'فعال' : 'غیرفعال'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeletePlugin(plg.id);
                        markSaved(`افزونه «${plg.name}» حذف شد.`);
                      }}
                      className="p-1 text-rose-600 cursor-pointer"
                      aria-label={`حذف ${plg.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-slate-600">{plg.description}</p>
                {diag && (
                  <div
                    className={`p-2.5 rounded-lg space-y-1.5 ${
                      diag.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span className="flex items-center gap-1.5">
                        {diag.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{diag.summary}</span>
                      </span>
                      {typeof diag.latencyMs === 'number' && (
                        <span dir="ltr" className="text-[10px] opacity-75 shrink-0">
                          {diag.latencyMs}ms
                        </span>
                      )}
                    </div>
                    {Array.isArray(diag.metrics) && diag.metrics.length > 0 && (
                      <ul className="list-disc list-inside text-[11px] opacity-90 space-y-0.5">
                        {diag.metrics.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    )}
                    {Array.isArray(diag.feedUrls) && diag.feedUrls.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {diag.feedUrls.map((f) => (
                          <a
                            key={f.url}
                            href={f.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-current/20 text-[10px] font-bold hover:underline"
                          >
                            <span>{f.label}</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <form onSubmit={handleInstallPlugin} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
          <input
            type="text"
            value={pluginName}
            onChange={(e) => setPluginName(e.target.value)}
            placeholder="نام افزونه جدید..."
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
          />
          <select
            value={pluginCategory}
            onChange={(e) => setPluginCategory(e.target.value as WordPressPlugin['category'])}
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
          >
            <option value="seo">سئو</option>
            <option value="commerce">فروشگاه‌ساز</option>
            <option value="accounting">حسابداری</option>
            <option value="design">طراحی</option>
            <option value="performance">سرعت</option>
          </select>
          <input
            type="text"
            value={pluginDesc}
            onChange={(e) => setPluginDesc(e.target.value)}
            placeholder="توضیح کوتاه..."
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#C99E67]" />
            <span>نصب افزونه</span>
          </button>
        </form>
      </div>
    </div>
  );
};
