import React, { useEffect, useMemo, useState } from 'react';
import { Archive, CheckCircle2, MapPin, PackageCheck, Phone, Plus, Search, Trash2, Truck, User, X } from 'lucide-react';
import { OrderRecord, Product, ShippingMethod } from '../../types/store';
import {
  formatToman,
  groupShippedOrdersByCustomerAndCategory,
  ORDER_STATUS_LABELS,
  ShippedParcelCustomerGroup,
  toPersianDigits,
} from '../../utils/storeLogic';
import { TomanInput } from '../TomanInput';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';

interface ShippingDeliveryTabProps {
  shippingMethods: ShippingMethod[];
  orders: OrderRecord[];
  products?: Product[];
  onSaveShippingMethods: (next: ShippingMethod[], summary: string) => void;
  onUpdateOrderTracking: (order: OrderRecord, trackingCode: string) => void;
  onMarkDelivered?: (order: OrderRecord) => void;
}

const PRICING_LABELS: Record<ShippingMethod['pricingType'], string> = {
  flat: 'هزینه ثابت',
  weight_based: 'محاسبه بر اساس وزن',
  free_over_threshold: 'ارسال رایگان بالای مبلغ مشخص',
  pickup: 'تحویل حضوری در مزون',
};

export const ShippingDeliveryTab: React.FC<ShippingDeliveryTabProps> = ({
  shippingMethods,
  orders,
  products = [],
  onSaveShippingMethods,
  onUpdateOrderTracking,
  onMarkDelivered,
}) => {
  const [name, setName] = useState('');
  const [carrier, setCarrier] = useState('');
  const [pricingType, setPricingType] = useState<ShippingMethod['pricingType']>('flat');
  const [baseCost, setBaseCost] = useState('120000');
  const [perKgCost, setPerKgCost] = useState('45000');
  const [freeThreshold, setFreeThreshold] = useState('4000000');
  const [zonesText, setZonesText] = useState('سراسر ایران');
  const [estimatedDays, setEstimatedDays] = useState('۲ تا ۴ روز کاری');
  const [apiEndpoint, setApiEndpoint] = useState('');
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});
  const [archiveSearch, setArchiveSearch] = useState('');
  const [selectedArchiveCategory, setSelectedArchiveCategory] = useState<string>('all');
  const [inspectedGroup, setInspectedGroup] = useState<ShippedParcelCustomerGroup | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!inspectedGroup) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectedGroup(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inspectedGroup]);

  const readyQueue = orders.filter(
    (o) =>
      o.status === 'paid' ||
      o.status === 'preparing' ||
      o.status === 'ready_to_ship'
  );

  const shippedOrArchivedOrders = orders.filter(
    (o) =>
      o.status === 'shipped' ||
      o.status === 'delivered' ||
      Boolean(o.postalTrackingCode && o.postalTrackingCode.trim())
  );

  const archiveCategoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.categoryLabel || p.category) set.add(p.categoryLabel || p.category);
    }
    return Array.from(set);
  }, [products]);

  const customerGroups = useMemo(
    () =>
      groupShippedOrdersByCustomerAndCategory(orders, products, {
        category: selectedArchiveCategory,
        search: archiveSearch,
      }),
    [orders, products, selectedArchiveCategory, archiveSearch]
  );

  const filteredArchivedOrders = useMemo(
    () => customerGroups.flatMap((g) => g.orders),
    [customerGroups]
  );

  const handleOpenCustomerLookup = (ord: OrderRecord) => {
    const matched = customerGroups.find((g) => g.orders.some((o) => o.id === ord.id));
    if (matched) {
      setInspectedGroup(matched);
      return;
    }
    setInspectedGroup({
      customerKey: ord.buyerPhone || ord.buyerName || ord.id,
      buyerName: ord.buyerName || 'مشتری گالری شَـم',
      buyerPhone: ord.buyerPhone || 'ثبت‌نشده',
      buyerEmail: ord.buyerEmail,
      latestAddress: ord.shippingAddress,
      orders: [ord],
      categories: [],
      productNames: (ord.items || []).map((i) => i.name),
      totalSpent: ord.total,
    });
  };

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleCreateMethod = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !carrier.trim()) return;
    const created: ShippingMethod = {
      id: `ship-${Date.now()}`,
      name: name.trim(),
      carrier: carrier.trim(),
      pricingType,
      baseCost: Math.max(0, Number(baseCost) || 0),
      perKgCost: pricingType === 'weight_based' ? Number(perKgCost) || 0 : undefined,
      freeThreshold: pricingType === 'free_over_threshold' ? Number(freeThreshold) || 0 : undefined,
      zones: zonesText
        .split(/[,،]/)
        .map((z) => z.trim())
        .filter(Boolean),
      estimatedDays: estimatedDays.trim() || '۲ تا ۳ روز کاری',
      apiEndpoint: apiEndpoint.trim() || undefined,
      enabled: true,
    };
    onSaveShippingMethods([...shippingMethods, created], `افزودن روش ارسال «${created.name}»`);
    setName('');
    setCarrier('');
    setApiEndpoint('');
    notify(`روش ارسال «${created.name}» اضافه شد.`);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#0A1830]" />
            <AdminEditableText
              contentKey="admin.tab.shipping.title"
              fallback="مدیریت ارسال، مناطق تحت پوشش و صف مرسوله‌ها"
            />
          </h2>
          <p className="text-xs text-slate-500">
            تعریف روش‌های پست/تیپاکس/پیک/حضوری، هزینه ثابت یا وزنی، اتصال API و ثبت کد رهگیری
          </p>
        </div>
        {feedback && (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{feedback}</span>
          </span>
        )}
      </div>

      {/* Shipping Methods List + Add Form */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 space-y-3">
          {shippingMethods.map((m) => (
            <div
              key={m.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-extrabold text-slate-900 text-sm">{m.name}</p>
                  <p className="text-slate-500">
                    حمل‌کننده: {m.carrier} · زمان تحویل: {m.estimatedDays}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveShippingMethods(
                        shippingMethods.map((x) =>
                          x.id === m.id ? { ...x, enabled: !x.enabled } : x
                        ),
                        `تغییر وضعیت روش ارسال «${m.name}»`
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                      m.enabled
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {m.enabled ? 'فعال' : 'غیرفعال'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveShippingMethods(
                        shippingMethods.filter((x) => x.id !== m.id),
                        `حذف روش ارسال «${m.name}»`
                      )
                    }
                    aria-label={`حذف ${m.name}`}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-200 tabular-nums">
                <span>نوع محاسبه: {PRICING_LABELS[m.pricingType]}</span>
                <span>پایه: {formatToman(m.baseCost)}</span>
                {m.freeThreshold ? <span>رایگان بالای: {formatToman(m.freeThreshold)}</span> : null}
                <span>مناطق: {m.zones.join('، ')}</span>
              </div>
              {m.apiEndpoint && (
                <p className="text-[11px] font-mono text-slate-400" dir="ltr">
                  API: {m.apiEndpoint}
                </p>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={handleCreateMethod}
          className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs h-fit"
        >
          <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
            افزودن روش ارسال جدید
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">عنوان روش *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ارسال اکسپرس اسنپ‌باکس"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">شرکت حمل‌ونقل *</label>
              <input
                type="text"
                value={carrier}
                onChange={(e) => setCarrier(e.target.value)}
                placeholder="اسنپ‌باکس"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">مدل قیمت‌گذاری</label>
              <select
                value={pricingType}
                onChange={(e) => setPricingType(e.target.value as ShippingMethod['pricingType'])}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                {(Object.keys(PRICING_LABELS) as ShippingMethod['pricingType'][]).map((pt) => (
                  <option key={pt} value={pt}>
                    {PRICING_LABELS[pt]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">هزینه پایه (تومان)</label>
              <TomanInput
                value={Number(baseCost) || 0}
                onChangeValue={(num) => setBaseCost(String(num))}
                className="py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
          </div>

          {pricingType === 'weight_based' && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">هزینه هر کیلوگرم اضافه</label>
              <TomanInput
                value={Number(perKgCost) || 0}
                onChangeValue={(num) => setPerKgCost(String(num))}
                className="py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
          )}

          {pricingType === 'free_over_threshold' && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">آستانه ارسال رایگان (تومان)</label>
              <TomanInput
                value={Number(freeThreshold) || 0}
                onChangeValue={(num) => setFreeThreshold(String(num))}
                className="py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">مناطق (جدا با کاما)</label>
              <input
                type="text"
                value={zonesText}
                onChange={(e) => setZonesText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">زمان تحویل تخمینی</label>
              <input
                type="text"
                value={estimatedDays}
                onChange={(e) => setEstimatedDays(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">آدرس وب‌سرویس حمل‌ونقل (API)</label>
            <input
              type="url"
              dir="ltr"
              value={apiEndpoint}
              onChange={(e) => setApiEndpoint(e.target.value)}
              placeholder="https://api.tipaxco.com/v1/shipment"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#0A1830] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#C99E67]" />
            <span>افزودن روش ارسال</span>
          </button>
        </form>
      </div>

      {/* Ready-to-Ship Queue */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
        <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <PackageCheck className="w-4 h-4 text-emerald-700" />
          <span>سفارش‌های آماده ارسال و ثبت کد رهگیری ({toPersianDigits(readyQueue.length)})</span>
        </h3>
        {readyQueue.length === 0 ? (
          <p className="text-slate-500">در حال حاضر سفارشی در صف ارسال نیست.</p>
        ) : (
          <div className="space-y-2">
            {readyQueue.map((ord) => (
              <div
                key={ord.id}
                className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div>
                  <p className="font-extrabold text-slate-900">
                    سفارش #{ord.id} — {ord.buyerName} ({ORDER_STATUS_LABELS[ord.status]})
                  </p>
                  <p className="text-slate-600">{ord.shippingAddress}</p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={trackingDrafts[ord.id] ?? ord.postalTrackingCode ?? ''}
                    onChange={(e) =>
                      setTrackingDrafts((p) => ({ ...p, [ord.id]: e.target.value }))
                    }
                    placeholder="کد رهگیری پستی..."
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-left"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const code = (trackingDrafts[ord.id] ?? ord.postalTrackingCode ?? '').trim();
                      if (!code) return;
                      onUpdateOrderTracking(ord, code);
                      notify(`کد رهگیری ${code} ثبت شد و سفارش به وضعیت «ارسال‌شده» تغییر یافت.`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer"
                  >
                    ثبت و ارسال
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Shipped & Postal Tracking Code Archive Grouped by Customer, Product Type & Phone */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Archive className="w-4 h-4 text-[#A87D47]" />
              <span>
                بایگانی مرسولات ارسال‌شده به تفکیک مشتری، نوع محصول و شماره تماس ({toPersianDigits(shippedOrArchivedOrders.length)} مرسوله)
              </span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              با کلیک روی نام مشتری یا شماره تماس، جزئیات کامل نشانی، سوابق خرید، نوع محصولات و کدهای رهگیری باز می‌شود.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="فیلتر نوع یا دسته‌بندی محصول"
              value={selectedArchiveCategory}
              onChange={(e) => setSelectedArchiveCategory(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800"
            >
              <option value="all">همه دسته‌ها و انواع محصول</option>
              {archiveCategoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={archiveSearch}
                onChange={(e) => setArchiveSearch(e.target.value)}
                placeholder="جستجو نام مشتری، موبایل، کالا یا کد رهگیری..."
                className="w-full pr-8 pl-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Grouped Customers Summary */}
        {customerGroups.length > 0 && (
          <div className="space-y-2">
            <p className="font-bold text-slate-700">
              پرونده مشتریان دارای مرسوله ارسال‌شده ({toPersianDigits(customerGroups.length)} مشتری):
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {customerGroups.map((grp) => (
                <button
                  key={grp.customerKey}
                  type="button"
                  data-testid={`shipped-customer-card-${grp.buyerPhone}`}
                  onClick={() => setInspectedGroup(grp)}
                  className="text-right p-3.5 rounded-xl bg-[#FAF5EC] hover:bg-[#F3EBD9] border border-[#C99E67]/35 transition space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#142542] inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-[#A87D47]" />
                      <span>{grp.buyerName}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#142542] text-[#F5DFB5] text-[10px] font-bold tabular-nums">
                      {toPersianDigits(grp.orders.length)} مرسوله
                    </span>
                  </div>
                  <p className="text-[11px] font-bold text-[#7A5628] inline-flex items-center gap-1" dir="ltr">
                    <Phone className="w-3 h-3" />
                    <span>{grp.buyerPhone}</span>
                  </p>
                  {grp.categories.length > 0 && (
                    <p className="text-[11px] text-slate-600 truncate">
                      دسته محصول: {grp.categories.join('، ')}
                    </p>
                  )}
                  <p className="text-[10px] text-[#A87D47] font-bold">
                    کلیک برای مشاهده پرونده کامل مرسولات مشتری ←
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {filteredArchivedOrders.length === 0 ? (
          <p className="text-slate-500 py-2">
            {shippedOrArchivedOrders.length === 0
              ? 'هنوز مرسوله‌ای با کد رهگیری در بایگانی ارسال ثبت نشده است.'
              : 'مرسوله‌ای مطابق جستجوی شما یافت نشد.'}
          </p>
        ) : (
          <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
            {filteredArchivedOrders.map((ord) => {
              const currentDraft = (trackingDrafts[ord.id] ?? ord.postalTrackingCode ?? '').trim();
              return (
                <div
                  key={ord.id}
                  data-testid={`shipping-archive-row-${ord.id}`}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900">سفارش #{ord.id}</span>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                        کد سفارش: {ord.trackingCode}
                      </span>
                      {ord.postalTrackingCode && (
                        <span
                          dir="ltr"
                          className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold"
                        >
                          کد رهگیری مرسوله: {ord.postalTrackingCode}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          ord.status === 'delivered'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {ORDER_STATUS_LABELS[ord.status] || ord.statusLabel}
                      </span>
                    </div>
                    <p className="text-slate-700 flex flex-wrap items-center gap-1.5">
                      <span>مشتری:</span>
                      <button
                        type="button"
                        onClick={() => handleOpenCustomerLookup(ord)}
                        className="font-extrabold text-[#142542] underline decoration-[#C99E67] hover:text-[#A87D47] cursor-pointer"
                      >
                        {ord.buyerName || 'مهمان'}
                      </button>
                      {ord.buyerPhone && (
                        <button
                          type="button"
                          dir="ltr"
                          onClick={() => handleOpenCustomerLookup(ord)}
                          className="font-mono font-bold text-[#A87D47] underline cursor-pointer"
                        >
                          {ord.buyerPhone}
                        </button>
                      )}
                      {ord.buyerEmail ? ` · ایمیل: ${ord.buyerEmail}` : ''}
                      {(ord.shippingCarrier || ord.shippingMethodName)
                        ? ` · روش ارسال: ${ord.shippingCarrier || ord.shippingMethodName}`
                        : ''}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      تاریخ: {ord.date} · نشانی: {ord.shippingAddress}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={trackingDrafts[ord.id] ?? ord.postalTrackingCode ?? ''}
                      onChange={(e) =>
                        setTrackingDrafts((p) => ({ ...p, [ord.id]: e.target.value }))
                      }
                      placeholder="ویرایش کد رهگیری..."
                      className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-left font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!currentDraft) return;
                        onUpdateOrderTracking(ord, currentDraft);
                        notify(`کد رهگیری مرسوله #${ord.id} به «${currentDraft}» بروزرسانی شد.`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer"
                    >
                      بروزرسانی کد
                    </button>
                    {onMarkDelivered && ord.status !== 'delivered' && (
                      <button
                        type="button"
                        onClick={() => {
                          onMarkDelivered(ord);
                          notify(`سفارش #${ord.id} به عنوان «تحویل داده‌شده» ثبت گردید.`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                      >
                        تایید تحویل
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Customer Parcel Lookup Modal */}
      {inspectedGroup && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          data-testid="shipped-customer-modal"
          onClick={() => setInspectedGroup(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-5 space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h4 className="text-base font-extrabold text-slate-900">
                  پرونده مرسولات: {inspectedGroup.buyerName}
                </h4>
                <p className="text-slate-500 mt-0.5 flex flex-wrap items-center gap-3">
                  <span dir="ltr" className="font-mono font-bold text-[#A87D47]">
                    {inspectedGroup.buyerPhone}
                  </span>
                  {inspectedGroup.buyerEmail && <span>{inspectedGroup.buyerEmail}</span>}
                  <span>جمع خرید: {formatToman(inspectedGroup.totalSpent)}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedGroup(null)}
                aria-label="بستن پرونده مشتری"
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <p className="font-bold text-slate-800 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#A87D47]" />
                <span>نشانی ثبت‌شده مشتری:</span>
              </p>
              <p className="text-slate-700">{inspectedGroup.latestAddress || 'نامشخص'}</p>
              {inspectedGroup.categories.length > 0 && (
                <p className="text-slate-600 pt-1">
                  <strong>نوع / دسته‌بندی محصولات ارسال‌شده:</strong>{' '}
                  {inspectedGroup.categories.join('، ')}
                </p>
              )}
            </div>

            <div className="space-y-2.5">
              <p className="font-extrabold text-slate-900">
                فهرست کامل مرسولات ({toPersianDigits(inspectedGroup.orders.length)}):
              </p>
              {inspectedGroup.orders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-3.5 rounded-xl bg-[#FAF5EC] border border-[#C99E67]/30 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-[#142542]">
                      سفارش #{ord.id} · کد پیگیری: {ord.trackingCode}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-[#C99E67]/40 font-bold text-[11px]">
                      {ORDER_STATUS_LABELS[ord.status] || ord.statusLabel}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    تاریخ: {ord.date} · مبلغ: {formatToman(ord.total)}
                    {ord.postalTrackingCode ? ` · کد رهگیری پستی: ${ord.postalTrackingCode}` : ''}
                  </p>
                  <div className="space-y-1">
                    {(ord.items || []).map((it, idx) => (
                      <div
                        key={idx}
                        className="flex justify-between bg-white px-2.5 py-1.5 rounded-lg border border-[#C99E67]/20"
                      >
                        <span>
                          {it.name} ({it.colorLabel} · {it.size}) × {toPersianDigits(it.quantity)}
                        </span>
                        <span className="font-bold tabular-nums">
                          {formatToman(it.price * it.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
