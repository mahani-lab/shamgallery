import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Code2,
  DownloadCloud,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Percent,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';
import type {
  CategoryKey,
  CategoryRecord,
  ExternalApiAuthType,
  ExternalApiFieldMap,
  ExternalApiPreset,
  ExternalApiPricingRule,
  ExternalApiSource,
  ExternalMappedProductPreview,
  Product,
  StoreDatabase,
} from '../../types/store';
import {
  CATEGORY_LABELS_MAP,
  computeMappedPricing,
  EXTERNAL_API_PRESETS,
} from '../../utils/externalApiMapper';
import { formatToman, getTotalProductStock, toPersianDigits } from '../../utils/storeLogic';
import { TomanInput } from '../TomanInput';

interface ExternalApiTabProps {
  authToken: string;
  sources: ExternalApiSource[];
  products: Product[];
  categories: CategoryRecord[];
  onStateSynced: (nextState: StoreDatabase, bannerMsg?: string) => void;
  onUpdateProducts: (nextProducts: Product[], summary: string) => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

const SAMPLE_EXTERNAL_JSON = JSON.stringify(
  {
    products: [
      {
        id: 'ext-101',
        title: 'کت کتان مزونی ایتالیایی',
        brand: 'SHAM Partner Atelier',
        description: 'کت کتان سبک با برش دقیق مزونی مناسب استایل روزمره و رسمی',
        price: 85,
        category: 'women blazer',
        stock: 12,
        sku: 'EXT-BLZ-101',
        thumbnail: '/src/assets/images/hero_collection_rack_clean_1796566389452.jpg',
      },
      {
        id: 'ext-102',
        title: 'ساعت مچی طلایی مینیمال',
        brand: 'SHAM Horology',
        description: 'ساعت مچی ظریف با بند استیل آبکاری طلا و صفحه مرواریدی',
        price: 120,
        category: 'luxury watches accessories',
        stock: 7,
        sku: 'EXT-WTC-102',
        thumbnail: '/src/assets/images/hero_accessories_watch_clean_1796568719219.jpg',
      },
    ],
  },
  null,
  2
);

function createEmptySource(preset: ExternalApiPreset = 'woocommerce'): ExternalApiSource {
  const meta = EXTERNAL_API_PRESETS[preset];
  return {
    id: `extsrc-${Date.now()}`,
    name: '',
    preset,
    endpointUrl: meta.sampleUrl,
    method: 'GET',
    authType: 'none',
    authHeaderName: 'X-API-Key',
    hasSecretConfigured: false,
    active: true,
    defaultCategory: 'women',
    defaultPublishStatus: 'published',
    orderWebhookUrl: '',
    autoForwardOrders: false,
    fieldMap: { ...meta.fieldMap },
    pricingRule: {
      currencyMultiplier: meta.defaultMultiplier,
      markupPercent: 20,
      fixedMarkup: 0,
      discountPercent: 0,
      roundToNearest: 10000,
    },
    lastStatus: 'never',
    importedCount: 0,
  };
}

export const ExternalApiTab: React.FC<ExternalApiTabProps> = ({
  authToken,
  sources,
  products,
  categories,
  onStateSynced,
  onUpdateProducts,
  onNotify,
}) => {
  const [draftSource, setDraftSource] = useState<ExternalApiSource>(() =>
    sources[0] ? { ...sources[0], fieldMap: { ...sources[0].fieldMap }, pricingRule: { ...sources[0].pricingRule } } : createEmptySource('woocommerce')
  );
  const [authSecretInput, setAuthSecretInput] = useState('');
  const [showAuthSecret, setShowAuthSecret] = useState(false);
  const [clearSecretFlag, setClearSecretFlag] = useState(false);
  const [showFieldMapper, setShowFieldMapper] = useState(false);
  const [useSamplePayload, setUseSamplePayload] = useState(false);
  const [rawJsonPayload, setRawJsonPayload] = useState('');
  const [previewItems, setPreviewItems] = useState<ExternalMappedProductPreview[]>([]);
  const [previewSearch, setPreviewSearch] = useState('');
  const [expandedDescId, setExpandedDescId] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [loadingSave, setLoadingSave] = useState(false);
  const [loadingImport, setLoadingImport] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [syncingSourceId, setSyncingSourceId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const importedExternalProducts = useMemo(
    () => products.filter((p) => Boolean(p.externalSourceId)),
    [products]
  );

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    onNotify?.(text, type === 'ok' ? 'success' : 'error');
    window.setTimeout(() => setFeedback(null), 5000);
  };

  const handleSelectPreset = (preset: ExternalApiPreset) => {
    const meta = EXTERNAL_API_PRESETS[preset];
    setDraftSource((prev) => ({
      ...prev,
      preset,
      endpointUrl:
        !prev.endpointUrl || Object.values(EXTERNAL_API_PRESETS).some((m) => m.sampleUrl === prev.endpointUrl)
          ? meta.sampleUrl
          : prev.endpointUrl,
      fieldMap: { ...meta.fieldMap },
      pricingRule: {
        ...prev.pricingRule,
        currencyMultiplier: meta.defaultMultiplier,
      },
    }));
  };

  const handleSaveSource = async () => {
    if (!draftSource.name.trim()) {
      notify('err', 'لطفاً نام دلخواه برای منبع API وارد کنید.');
      return;
    }
    setLoadingSave(true);
    try {
      const res = await fetch('/api/admin/external-apis', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          source: draftSource,
          authSecret: authSecretInput.trim() || undefined,
          clearSecret: clearSecretFlag,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('err', data.error || 'خطا در ذخیره منبع API.');
        return;
      }
      if (data.source) {
        setDraftSource(data.source);
      }
      setAuthSecretInput('');
      setClearSecretFlag(false);
      // Fetch fresh admin state so sources list & logs stay synced
      const stateRes = await fetch('/api/admin/state', {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (stateRes.ok) {
        const nextState = (await stateRes.json()) as StoreDatabase;
        onStateSynced(nextState, `اتصال API «${draftSource.name}» ذخیره شد.`);
      }
      notify('ok', `منبع API «${draftSource.name}» با موفقیت ذخیره شد.`);
    } catch {
      notify('err', 'ارتباط با سرور برای ذخیره منبع API برقرار نشد.');
    } finally {
      setLoadingSave(false);
    }
  };

  const handleDeleteSource = async (id: string, name: string) => {
    try {
      const res = await fetch(`/api/admin/external-apis/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (!res.ok) {
        notify('err', 'حذف منبع API ناموفق بود.');
        return;
      }
      const stateRes = await fetch('/api/admin/state', {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      if (stateRes.ok) {
        const nextState = (await stateRes.json()) as StoreDatabase;
        onStateSynced(nextState, `منبع API «${name}» حذف شد.`);
      }
      if (draftSource.id === id) {
        setDraftSource(createEmptySource('woocommerce'));
        setPreviewItems([]);
        setConnResult(null);
      }
      notify('ok', `منبع API «${name}» حذف شد.`);
    } catch {
      notify('err', 'خطا در حذف منبع API.');
    }
  };

  const handleFetchPreview = async () => {
    setLoadingPreview(true);
    try {
      const res = await fetch('/api/admin/external-apis/preview', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          source: {
            ...draftSource,
            name: draftSource.name.trim() || 'منبع API موقت',
          },
          authSecret: authSecretInput.trim() || undefined,
          rawJsonPayload: useSamplePayload && rawJsonPayload.trim() ? rawJsonPayload : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('err', data.error || 'دریافت محصولات از API ناموفق بود.');
        return;
      }
      const items = Array.isArray(data.items) ? (data.items as ExternalMappedProductPreview[]) : [];
      setPreviewItems(items);
      notify('ok', `${toPersianDigits(items.length)} محصول دریافت و با قوانین قیمت‌گذاری شما محاسبه شد.`);
    } catch {
      notify('err', 'خطا در دریافت پیش‌نمایش از API مقصد.');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleTestConnection = async () => {
    if (!draftSource.endpointUrl.trim()) {
      setConnResult({ ok: false, text: 'لطفاً آدرس Endpoint API را وارد کنید.' });
      return;
    }
    setTestingConn(true);
    setConnResult(null);
    try {
      const res = await fetch('/api/admin/external-apis/test-connection', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          source: draftSource,
          authSecret: authSecretInput.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        const msg =
          data.message || `اتصال واقعی برقرار شد (${toPersianDigits(data.sampleCount || 0)} محصول).`;
        setConnResult({ ok: true, text: msg });
        onNotify?.(msg, 'success');
      } else {
        const msg = data.error || 'تست اتصال واقعی به سرور مقصد ناموفق بود.';
        setConnResult({ ok: false, text: msg });
        onNotify?.(msg, 'error');
      }
    } catch {
      setConnResult({ ok: false, text: 'خطا در ارتباط با سرور هنگام تست API مقصد.' });
    } finally {
      setTestingConn(false);
    }
  };

  const handleReapplyPricingFormula = (customRule?: ExternalApiPricingRule) => {
    const rule = customRule || draftSource.pricingRule;
    setPreviewItems((prev) =>
      prev.map((item) => {
        const pricing = computeMappedPricing(item.rawPrice, item.rawOriginalPrice, rule);
        return {
          ...item,
          price: pricing.price,
          originalPrice: pricing.originalPrice,
          discountPercent: pricing.discountPercent,
        };
      })
    );
    notify('ok', 'فرمول قیمت، سود و تخفیف روی تمام محصولات پیش‌نمایش اعمال شد.');
  };

  const handleImportSelected = async () => {
    const selected = previewItems.filter((i) => i.selected);
    if (selected.length === 0) {
      notify('err', 'حداقل یک محصول را برای ورود به فروشگاه تیک بزنید.');
      return;
    }
    const sourceToSave: ExternalApiSource = {
      ...draftSource,
      name: draftSource.name.trim() || `API ${EXTERNAL_API_PRESETS[draftSource.preset].label.split(' ')[0]}`,
    };
    setLoadingImport(true);
    try {
      const res = await fetch('/api/admin/external-apis/import', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          source: sourceToSave,
          items: selected,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.state) {
        notify('err', data.error || 'خطا در ثبت محصولات واردشده.');
        return;
      }
      setDraftSource(sourceToSave);
      onStateSynced(
        data.state as StoreDatabase,
        `ورود ${toPersianDigits(data.addedCount || 0)} محصول جدید و بروزرسانی ${toPersianDigits(data.updatedCount || 0)} محصول انجام شد.`
      );
      notify(
        'ok',
        `${toPersianDigits(selected.length)} محصول به فروشگاه منتقل و به‌صورت لحظه‌ای همگام‌سازی شد!`
      );
    } catch {
      notify('err', 'خطا در ارتباط با سرور هنگام ورود محصولات.');
    } finally {
      setLoadingImport(false);
    }
  };

  const handleSyncSourceNow = async (srcId: string) => {
    setSyncingSourceId(srcId);
    try {
      const res = await fetch(`/api/admin/external-apis/${encodeURIComponent(srcId)}/sync`, {
        method: 'POST',
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.state) {
        notify('err', data.error || 'همگام‌سازی منبع API ناموفق بود.');
        return;
      }
      onStateSynced(
        data.state as StoreDatabase,
        `همگام‌سازی خودکار قیمت و موجودی (${toPersianDigits(data.syncedCount || 0)} محصول) انجام شد.`
      );
      notify('ok', `${toPersianDigits(data.syncedCount || 0)} محصول با قیمت و موجودی جدید همگام شد.`);
    } catch {
      notify('err', 'خطا در همگام‌سازی منبع API.');
    } finally {
      setSyncingSourceId(null);
    }
  };

  const updatePreviewItem = (
    externalId: string,
    patch: Partial<ExternalMappedProductPreview>
  ) => {
    setPreviewItems((prev) =>
      prev.map((item) => (item.externalId === externalId ? { ...item, ...patch } : item))
    );
  };

  const filteredPreviewItems = useMemo(() => {
    const q = previewSearch.trim().toLowerCase();
    if (!q) return previewItems;
    return previewItems.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.sku.toLowerCase().includes(q) ||
        i.externalId.toLowerCase().includes(q)
    );
  }, [previewItems, previewSearch]);

  const selectedCount = previewItems.filter((i) => i.selected).length;

  return (
    <div className="space-y-6 text-xs">
      {/* Header Summary Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0A1830] text-[#E5C185] flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              <AdminEditableText
                contentKey="admin.tab.externalApis.title"
                fallback="اتصال API سایت‌های دیگر، دریافت و شخصی‌سازی محصولات"
              />
            </h2>
            <p className="text-[11px] text-slate-500">
              محصولات سایت‌های خارجی را متصل کنید، فرمول سود/تبدیل ارز/تخفیف اعمال کنید و پیش از انتشار نام، تصویر و قیمت هر محصول را دلخواه تغییر دهید.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3 py-1.5 rounded-xl bg-slate-100 font-bold text-slate-700">
            منابع متصل: {toPersianDigits(sources.length)}
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 font-bold text-amber-900">
            محصولات متصل به API: {toPersianDigits(importedExternalProducts.length)}
          </span>
          <button
            type="button"
            onClick={() => {
              setDraftSource(createEmptySource('woocommerce'));
              setAuthSecretInput('');
              setClearSecretFlag(false);
              setPreviewItems([]);
              setConnResult(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#C99E67]" />
            <span>اتصال API جدید</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border font-bold ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Saved Sources Strip */}
      {sources.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <p className="font-extrabold text-slate-900">منابع API ذخیره‌شده</p>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {sources.map((src) => (
              <div
                key={src.id}
                className={`p-3.5 rounded-xl border space-y-2.5 ${
                  draftSource.id === src.id
                    ? 'border-[#C99E67] bg-amber-50/30'
                    : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-extrabold text-slate-900 truncate">{src.name}</p>
                    <p className="text-[11px] text-slate-500 truncate" dir="ltr">
                      {src.endpointUrl}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      src.lastStatus === 'ok'
                        ? 'bg-emerald-100 text-emerald-800'
                        : src.lastStatus === 'error'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {src.lastStatus === 'ok'
                      ? 'متصل'
                      : src.lastStatus === 'error'
                        ? 'خطا'
                        : 'جدید'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                  <span>تعداد واردشده: {toPersianDigits(src.importedCount || 0)}</span>
                  {src.lastSyncedAt && <span>· آخرین بروزرسانی: {src.lastSyncedAt}</span>}
                </div>
                {src.lastError && (
                  <p className="text-[11px] text-rose-600 font-semibold">{src.lastError}</p>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={syncingSourceId === src.id}
                    onClick={() => handleSyncSourceNow(src.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3 h-3 text-[#C99E67] ${
                        syncingSourceId === src.id ? 'animate-spin' : ''
                      }`}
                    />
                    <span>همگام‌سازی فوری</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftSource({
                        ...src,
                        fieldMap: { ...src.fieldMap },
                        pricingRule: { ...src.pricingRule },
                      });
                      setAuthSecretInput('');
                      setClearSecretFlag(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 font-bold text-slate-700 cursor-pointer"
                  >
                    ویرایش و دریافت
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSource(src.id, src.name)}
                    aria-label="حذف منبع API"
                    className="p-1.5 rounded-lg bg-rose-50 text-rose-600 cursor-pointer mr-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Config & Pricing Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Source Connection & Field Mapper */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900">
              تنظیمات اتصال سایت و نگاشت فیلدها
            </h3>
            <span className="text-[11px] text-slate-500">محافظت خودکار SSRF روی شبکه داخلی فعال است</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">نام منبع یا تامین‌کننده</label>
              <input
                type="text"
                value={draftSource.name}
                onChange={(e) => setDraftSource((p) => ({ ...p, name: e.target.value }))}
                placeholder="مثلاً: تامین‌کننده مزون استانبول"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">نوع سیستم / فرمت API</label>
              <select
                value={draftSource.preset}
                onChange={(e) => handleSelectPreset(e.target.value as ExternalApiPreset)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                {(Object.keys(EXTERNAL_API_PRESETS) as ExternalApiPreset[]).map((k) => (
                  <option key={k} value={k}>
                    {EXTERNAL_API_PRESETS[k].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-9">
              <label className="block font-bold text-slate-700 mb-1">آدرس Endpoint API سایت مقصد</label>
              <input
                type="url"
                dir="ltr"
                value={draftSource.endpointUrl}
                onChange={(e) => setDraftSource((p) => ({ ...p, endpointUrl: e.target.value }))}
                placeholder="https://example.com/wp-json/wc/store/v1/products"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block font-bold text-slate-700 mb-1">متد درخواست</label>
              <select
                value={draftSource.method}
                onChange={(e) =>
                  setDraftSource((p) => ({ ...p, method: e.target.value as 'GET' | 'POST' }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
              </select>
            </div>
          </div>

          {/* Auth & Defaults */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">نوع احراز هویت API</label>
              <select
                value={draftSource.authType}
                onChange={(e) =>
                  setDraftSource((p) => ({
                    ...p,
                    authType: e.target.value as ExternalApiAuthType,
                  }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                <option value="none">بدون کلید (عمومی)</option>
                <option value="bearer">Bearer Token</option>
                <option value="api-key">API Key Header</option>
                <option value="basic">Basic Auth</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">دسته‌بندی پیش‌فرض</label>
              <select
                value={draftSource.defaultCategory}
                onChange={(e) =>
                  setDraftSource((p) => ({
                    ...p,
                    defaultCategory: e.target.value as CategoryKey,
                  }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                {categories.length > 0
                  ? categories.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))
                  : (Object.keys(CATEGORY_LABELS_MAP) as CategoryKey[]).map((k) => (
                      <option key={k} value={k}>
                        {CATEGORY_LABELS_MAP[k]}
                      </option>
                    ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">وضعیت انتشار پیش‌فرض</label>
              <select
                value={draftSource.defaultPublishStatus}
                onChange={(e) =>
                  setDraftSource((p) => ({
                    ...p,
                    defaultPublishStatus: e.target.value as 'published' | 'draft',
                  }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                <option value="published">انتشار مستقیم در فروشگاه</option>
                <option value="draft">پیش‌نویس (نیاز به بررسی مدیر)</option>
              </select>
            </div>
          </div>

          {draftSource.authType !== 'none' && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {draftSource.authType === 'api-key' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">نام هدر کلید API</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draftSource.authHeaderName || 'X-API-Key'}
                    onChange={(e) =>
                      setDraftSource((p) => ({ ...p, authHeaderName: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                  />
                </div>
              )}
              <div className={draftSource.authType === 'api-key' ? '' : 'sm:col-span-2'}>
                <label className="flex items-center justify-between font-bold text-slate-700 mb-1">
                  <span className="inline-flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5 text-[#A87D47]" />
                    <span>کلید یا توکن API (نگهداری امن در سرور)</span>
                  </span>
                  {draftSource.hasSecretConfigured && (
                    <span className="text-[10px] text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                      کلید قبلی در سرور ذخیره شده
                    </span>
                  )}
                </label>
                <div className="relative">
                  <input
                    type={showAuthSecret ? 'text' : 'password'}
                    dir="ltr"
                    value={authSecretInput}
                    onChange={(e) => setAuthSecretInput(e.target.value)}
                    placeholder={
                      draftSource.hasSecretConfigured
                        ? 'برای جایگزینی کلید جدید وارد کنید...'
                        : 'Bearer / API Key...'
                    }
                    className="w-full px-2.5 pl-9 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAuthSecret((prev) => !prev)}
                    aria-label={showAuthSecret ? 'مخفی کردن کلید API' : 'نمایش کلید API'}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showAuthSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {draftSource.hasSecretConfigured && (
                  <label className="inline-flex items-center gap-1.5 mt-1.5 text-[11px] text-rose-700 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clearSecretFlag}
                      onChange={(e) => setClearSecretFlag(e.target.checked)}
                    />
                    <span>پاک‌سازی کلید ذخیره‌شده</span>
                  </label>
                )}
              </div>
            </div>
          )}

          {/* Dropshipping Order Forwarding */}
          <div className="p-3 rounded-xl bg-amber-50/50 border border-amber-200/70 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  وب‌هوک ثبت خودکار سفارش تامین‌کننده (Dropshipping Webhook)
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={draftSource.orderWebhookUrl || ''}
                  onChange={(e) =>
                    setDraftSource((p) => ({ ...p, orderWebhookUrl: e.target.value }))
                  }
                  placeholder="https://supplier.example.com/wp-json/wc/v3/orders"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-left"
                />
              </div>
              <label className="inline-flex items-center gap-2 font-bold text-slate-800 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(draftSource.autoForwardOrders)}
                  onChange={(e) =>
                    setDraftSource((p) => ({ ...p, autoForwardOrders: e.target.checked }))
                  }
                />
                <span>ارسال خودکار سفارش‌های تاییدشده به API تامین‌کننده</span>
              </label>
            </div>
          </div>

          {/* Collapsible JSON Dot-Path Mapper */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowFieldMapper((s) => !s)}
              className="w-full px-3.5 py-2.5 bg-slate-50 flex items-center justify-between font-bold text-slate-800 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Settings2 className="w-3.5 h-3.5 text-[#A87D47]" />
                <span>تنظیم پیشرفته مسیر فیلدهای JSON (Dot-Path Mapping)</span>
              </span>
              {showFieldMapper ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
            {showFieldMapper && (
              <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-white border-t border-slate-200">
                {(
                  [
                    { key: 'itemsPath', label: 'مسیر آرایه محصولات' },
                    { key: 'idPath', label: 'مسیر شناسه (ID)' },
                    { key: 'namePath', label: 'مسیر عنوان محصول' },
                    { key: 'pricePath', label: 'مسیر قیمت' },
                    { key: 'originalPricePath', label: 'مسیر قیمت خط‌خورده' },
                    { key: 'imagePath', label: 'مسیر تصویر اصلی' },
                    { key: 'galleryPath', label: 'مسیر گالری تصاویر' },
                    { key: 'categoryPath', label: 'مسیر دسته‌بندی' },
                    { key: 'stockPath', label: 'مسیر موجودی انبار' },
                    { key: 'skuPath', label: 'مسیر کد کالا (SKU)' },
                    { key: 'subtitlePath', label: 'مسیر زیرعنوان / برند' },
                    { key: 'descriptionPath', label: 'مسیر توضیحات کامل' },
                  ] as Array<{ key: keyof ExternalApiFieldMap; label: string }>
                ).map((fld) => (
                  <div key={fld.key}>
                    <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                      {fld.label}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={draftSource.fieldMap[fld.key] || ''}
                      onChange={(e) =>
                        setDraftSource((p) => ({
                          ...p,
                          fieldMap: { ...p.fieldMap, [fld.key]: e.target.value },
                        }))
                      }
                      className="w-full px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-left"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional Direct JSON Sample Payload Tester */}
          <div className="border border-slate-200 rounded-xl p-3 space-y-2 bg-slate-50/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useSamplePayload}
                  onChange={(e) => setUseSamplePayload(e.target.checked)}
                />
                <Code2 className="w-3.5 h-3.5 text-[#A87D47]" />
                <span>تست یا ورود با پاسخ JSON مستقیم (اختیاری)</span>
              </label>
              {useSamplePayload && (
                <button
                  type="button"
                  onClick={() => {
                    setRawJsonPayload(SAMPLE_EXTERNAL_JSON);
                    setDraftSource((p) => ({
                      ...p,
                      preset: 'dummyjson',
                      fieldMap: { ...EXTERNAL_API_PRESETS.dummyjson.fieldMap },
                      pricingRule: { ...p.pricingRule, currencyMultiplier: 65000 },
                    }));
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold cursor-pointer text-[11px]"
                >
                  بارگذاری JSON نمونه استاندارد
                </button>
              )}
            </div>
            {useSamplePayload && (
              <textarea
                rows={4}
                dir="ltr"
                value={rawJsonPayload}
                onChange={(e) => setRawJsonPayload(e.target.value)}
                placeholder='{"products": [{"id": 1, "title": "...", "price": 100}]}'
                className="w-full p-2.5 rounded-xl bg-white border border-slate-200 text-left font-mono text-[11px]"
              />
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={loadingPreview}
              onClick={handleFetchPreview}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C99E67] text-[#0A1830] font-extrabold cursor-pointer disabled:opacity-60"
            >
              <DownloadCloud className="w-4 h-4" />
              <span>
                {loadingPreview ? 'در حال دریافت از API...' : 'دریافت و پیش‌نمایش محصولات'}
              </span>
            </button>

            <button
              type="button"
              disabled={testingConn}
              onClick={handleTestConnection}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 font-bold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#A87D47] ${testingConn ? 'animate-spin' : ''}`} />
              <span>{testingConn ? 'در حال تست اتصال...' : 'تست اتصال واقعی سرور API'}</span>
            </button>

            <button
              type="button"
              disabled={loadingSave}
              onClick={handleSaveSource}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4 text-[#C99E67]" />
              <span>{loadingSave ? 'در حال ذخیره...' : 'ذخیره تنظیمات منبع API'}</span>
            </button>
          </div>
          {connResult && (
            <div
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold ${
                connResult.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {connResult.text}
            </div>
          )}
        </div>

        {/* Pricing, Exchange Rate, Markup & Discount Engine */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
          <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100">
            <Percent className="w-4 h-4 text-[#A87D47]" />
            <h3 className="text-sm font-extrabold text-slate-900">
              موتور هوشمند قیمت‌گذاری، سود و تخفیف
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                ضریب تبدیل ارز به تومان
              </label>
              <input
                type="number"
                dir="ltr"
                min={0.01}
                step="any"
                value={draftSource.pricingRule.currencyMultiplier}
                onChange={(e) =>
                  setDraftSource((p) => ({
                    ...p,
                    pricingRule: {
                      ...p.pricingRule,
                      currencyMultiplier: Math.max(0.01, Number(e.target.value) || 1),
                    },
                  }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left font-bold"
              />
              <span className="text-[10px] text-slate-400">برای سایت‌های تومانی عدد ۱ بگذارید</span>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">درصد سود فروشگاه (٪)</label>
              <input
                type="number"
                dir="ltr"
                value={draftSource.pricingRule.markupPercent}
                onChange={(e) =>
                  setDraftSource((p) => ({
                    ...p,
                    pricingRule: {
                      ...p.pricingRule,
                      markupPercent: Number(e.target.value) || 0,
                    },
                  }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                افزایش ثابت قیمت (تومان)
              </label>
              <TomanInput
                value={draftSource.pricingRule.fixedMarkup}
                onChangeValue={(num) =>
                  setDraftSource((p) => ({
                    ...p,
                    pricingRule: {
                      ...p.pricingRule,
                      fixedMarkup: num,
                    },
                  }))
                }
                className="py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                درصد تخفیف فروشگاهی (٪)
              </label>
              <input
                type="number"
                dir="ltr"
                min={0}
                max={95}
                value={draftSource.pricingRule.discountPercent}
                onChange={(e) =>
                  setDraftSource((p) => ({
                    ...p,
                    pricingRule: {
                      ...p.pricingRule,
                      discountPercent: Math.min(95, Math.max(0, Number(e.target.value) || 0)),
                    },
                  }))
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">رند کردن خودکار قیمت نهایی</label>
            <select
              value={draftSource.pricingRule.roundToNearest}
              onChange={(e) =>
                setDraftSource((p) => ({
                  ...p,
                  pricingRule: {
                    ...p.pricingRule,
                    roundToNearest: Number(
                      e.target.value
                    ) as ExternalApiPricingRule['roundToNearest'],
                  },
                }))
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              <option value={0}>بدون رند کردن</option>
              <option value={1000}>رند به نزدیک‌ترین ۱٬۰۰۰ تومان</option>
              <option value={10000}>رند به نزدیک‌ترین ۱۰٬۰۰۰ تومان</option>
              <option value={50000}>رند به نزدیک‌ترین ۵۰٬۰۰۰ تومان</option>
              <option value={100000}>رند به نزدیک‌ترین ۱۰۰٬۰۰۰ تومان</option>
            </select>
          </div>

          {/* Live Formula Preview Sample */}
          {(() => {
            const sampleCalc = computeMappedPricing(100, undefined, draftSource.pricingRule);
            return (
              <div className="p-3 rounded-xl bg-[#0A1830]/5 border border-[#C99E67]/35 space-y-1">
                <p className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#A87D47]" />
                  <span>نمونه محاسبه فرمول روی قیمت مبنای ۱۰۰ واحد:</span>
                </p>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                  <span className="text-[#A87D47]">قیمت فروش: {formatToman(sampleCalc.price)}</span>
                  {sampleCalc.originalPrice && (
                    <span className="line-through text-slate-400">
                      {formatToman(sampleCalc.originalPrice)}
                    </span>
                  )}
                  {sampleCalc.discountPercent && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                      {toPersianDigits(sampleCalc.discountPercent)}٪ تخفیف
                    </span>
                  )}
                </div>
              </div>
            );
          })()}

          <button
            type="button"
            disabled={previewItems.length === 0}
            onClick={() => handleReapplyPricingFormula()}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer disabled:opacity-40 transition"
          >
            اعمال مجدد فرمول قیمت و تخفیف روی لیست پیش‌نمایش
          </button>
        </div>
      </div>

      {/* Interactive Product Preview & Customization Table */}
      {previewItems.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                پیش‌نمایش و شخصی‌سازی محصولات پیش از ورود ({toPersianDigits(previewItems.length)} مورد)
              </h3>
              <p className="text-[11px] text-slate-500">
                می‌توانید نام، دسته‌بندی، قیمت فروش، تخفیف، موجودی، تصویر و توضیحات تک‌تک محصولات را دلخواه تغییر دهید.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={previewSearch}
                onChange={(e) => setPreviewSearch(e.target.value)}
                placeholder="جستجو در محصولات دریافت‌شده..."
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
              <button
                type="button"
                onClick={() =>
                  setPreviewItems((prev) => {
                    const allSelected = prev.every((i) => i.selected);
                    return prev.map((i) => ({ ...i, selected: !allSelected }));
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>انتخاب / لغو همه</span>
              </button>
              <button
                type="button"
                disabled={loadingImport || selectedCount === 0}
                onClick={handleImportSelected}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer disabled:opacity-50"
              >
                <DownloadCloud className="w-4 h-4" />
                <span>
                  {loadingImport
                    ? 'در حال ورود و همگام‌سازی...'
                    : `ورود ${toPersianDigits(selectedCount)} محصول انتخاب‌شده به فروشگاه`}
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {filteredPreviewItems.map((item) => (
              <div
                key={item.externalId}
                className={`p-3.5 rounded-2xl border transition space-y-3 ${
                  item.selected
                    ? 'border-[#C99E67]/50 bg-[#FFFDF9]'
                    : 'border-slate-200 bg-slate-50/60 opacity-65'
                }`}
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                  {/* Select & Thumbnail */}
                  <div className="lg:col-span-4 flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={(e) =>
                        updatePreviewItem(item.externalId, { selected: e.target.checked })
                      }
                      aria-label={`انتخاب ${item.name}`}
                      className="w-4 h-4 shrink-0 cursor-pointer"
                    />
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-200 border border-slate-200 shrink-0">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400">
                          بدون تصویر
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) =>
                          updatePreviewItem(item.externalId, { name: e.target.value })
                        }
                        aria-label="نام محصول"
                        className="w-full px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-900"
                      />
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                        <span>قیمت مرجع: {toPersianDigits(item.rawPrice)}</span>
                        <span>· کد: {item.sku}</span>
                        {item.alreadyImported && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-bold">
                            موجود (بروزرسانی می‌شود)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Category & Status */}
                  <div className="lg:col-span-3 grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                        دسته‌بندی
                      </label>
                      <select
                        value={item.category}
                        onChange={(e) => {
                          const cat = e.target.value as CategoryKey;
                          updatePreviewItem(item.externalId, {
                            category: cat,
                            categoryLabel: CATEGORY_LABELS_MAP[cat] || cat,
                          });
                        }}
                        className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                      >
                        {(Object.keys(CATEGORY_LABELS_MAP) as CategoryKey[]).map((k) => (
                          <option key={k} value={k}>
                            {CATEGORY_LABELS_MAP[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                        وضعیت
                      </label>
                      <select
                        value={item.publishStatus}
                        onChange={(e) =>
                          updatePreviewItem(item.externalId, {
                            publishStatus: e.target.value as 'published' | 'draft',
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                      >
                        <option value="published">منتشر</option>
                        <option value="draft">پیش‌نویس</option>
                      </select>
                    </div>
                  </div>

                  {/* Price, Original Price, Discount, Stock */}
                  <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                        قیمت فروش (تومان)
                      </label>
                      <TomanInput
                        value={item.price}
                        onChangeValue={(nextPrice) => {
                          const nextPct =
                            item.originalPrice && item.originalPrice > nextPrice
                              ? Math.round(((item.originalPrice - nextPrice) / item.originalPrice) * 100)
                              : item.discountPercent;
                          updatePreviewItem(item.externalId, {
                            price: nextPrice,
                            discountPercent: nextPct,
                          });
                        }}
                        unitLabel=""
                        className="!pl-2 !pr-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold text-[#0A1830]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                        قیمت خط‌خورده
                      </label>
                      <TomanInput
                        value={item.originalPrice || 0}
                        onChangeValue={(orig) => {
                          updatePreviewItem(item.externalId, {
                            originalPrice: orig > item.price ? orig : undefined,
                            discountPercent:
                              orig > item.price
                                ? Math.round(((orig - item.price) / orig) * 100)
                                : undefined,
                          });
                        }}
                        unitLabel=""
                        className="!pl-2 !pr-2 py-1.5 rounded-lg bg-white border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                        تخفیف (٪)
                      </label>
                      <input
                        type="number"
                        dir="ltr"
                        min={0}
                        max={95}
                        value={item.discountPercent || 0}
                        onChange={(e) => {
                          const pct = Math.min(95, Math.max(0, Number(e.target.value) || 0));
                          const base = item.originalPrice && item.originalPrice > item.price ? item.originalPrice : item.price;
                          if (pct > 0) {
                            updatePreviewItem(item.externalId, {
                              originalPrice: base,
                              price: Math.round(base * (1 - pct / 100)),
                              discountPercent: pct,
                            });
                          } else {
                            updatePreviewItem(item.externalId, {
                              price: base,
                              originalPrice: undefined,
                              discountPercent: undefined,
                            });
                          }
                        }}
                        className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 text-left font-bold text-rose-700"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                        موجودی انبار
                      </label>
                      <input
                        type="number"
                        dir="ltr"
                        min={0}
                        value={item.stockCount}
                        onChange={(e) =>
                          updatePreviewItem(item.externalId, {
                            stockCount: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 text-left font-bold"
                      />
                    </div>
                  </div>
                </div>

                {/* Expandable Extra Customization: Image URL, Subtitle, Description */}
                <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedDescId((cur) =>
                        cur === item.externalId ? null : item.externalId
                      )
                    }
                    className="text-[11px] font-bold text-[#A87D47] cursor-pointer"
                  >
                    {expandedDescId === item.externalId
                      ? 'بستن جزئیات تصویر و توضیحات'
                      : 'ویرایش تصویر، زیرعنوان و توضیحات محصول...'}
                  </button>
                  <span className="text-[11px] font-bold text-slate-700">
                    نمایش نهایی: {formatToman(item.price)}
                  </span>
                </div>

                {expandedDescId === item.externalId && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">
                        لینک تصویر اصلی محصول
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={item.image}
                        onChange={(e) =>
                          updatePreviewItem(item.externalId, { image: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">
                        زیرعنوان محصول
                      </label>
                      <input
                        type="text"
                        value={item.subtitle}
                        onChange={(e) =>
                          updatePreviewItem(item.externalId, { subtitle: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">
                        توضیحات کامل محصول
                      </label>
                      <textarea
                        rows={2}
                        value={item.description}
                        onChange={(e) =>
                          updatePreviewItem(item.externalId, { description: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Existing Linked External Products Quick Manager */}
      {importedExternalProducts.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900">
              محصولات متصل به API در فروشگاه ({toPersianDigits(importedExternalProducts.length)})
            </h3>
            <span className="text-[11px] text-slate-500">
              قفل قیمت باعث می‌شود همگام‌سازی بعدی، قیمت دلخواه شما را تغییر ندهد.
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-[11px]">
                  <th className="py-2 px-2">محصول</th>
                  <th className="py-2 px-2">قیمت فروش</th>
                  <th className="py-2 px-2">تخفیف</th>
                  <th className="py-2 px-2">موجودی</th>
                  <th className="py-2 px-2">قفل قیمت دستی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {importedExternalProducts.map((prod) => (
                  <tr key={prod.id}>
                    <td className="py-2.5 px-2 font-bold text-slate-900">
                      {prod.name}
                      <span className="block text-[10px] font-normal text-slate-500">
                        کد: {prod.sku}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-bold text-[#0A1830]">
                      {formatToman(prod.price)}
                    </td>
                    <td className="py-2.5 px-2">
                      {prod.discountPercent ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold">
                          {toPersianDigits(prod.discountPercent)}٪
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 font-bold">
                      {toPersianDigits(getTotalProductStock(prod))}
                    </td>
                    <td className="py-2.5 px-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateProducts(
                            products.map((p) =>
                              p.id === prod.id
                                ? { ...p, manualPriceLocked: !p.manualPriceLocked }
                                : p
                            ),
                            `${prod.manualPriceLocked ? 'باز کردن' : 'قفل کردن'} قیمت دستی محصول «${prod.name}»`
                          )
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                          prod.manualPriceLocked
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {prod.manualPriceLocked ? (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>قیمت قفل است</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3" />
                            <span>همگام با API</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
