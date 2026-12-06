import React, { useState } from 'react';
import { CheckCircle2, PackageCheck, Plus, Trash2, Truck } from 'lucide-react';
import { OrderRecord, ShippingMethod } from '../../types/store';
import { formatToman, ORDER_STATUS_LABELS, toPersianDigits } from '../../utils/storeLogic';

interface ShippingDeliveryTabProps {
  shippingMethods: ShippingMethod[];
  orders: OrderRecord[];
  onSaveShippingMethods: (next: ShippingMethod[], summary: string) => void;
  onUpdateOrderTracking: (order: OrderRecord, trackingCode: string) => void;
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
  onSaveShippingMethods,
  onUpdateOrderTracking,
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
  const [feedback, setFeedback] = useState<string | null>(null);

  const readyQueue = orders.filter(
    (o) =>
      o.status === 'paid' ||
      o.status === 'preparing' ||
      o.status === 'ready_to_ship'
  );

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
            <span>مدیریت ارسال، مناطق تحت پوشش و صف مرسوله‌ها</span>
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
              <input
                type="number"
                dir="ltr"
                value={baseCost}
                onChange={(e) => setBaseCost(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>
          </div>

          {pricingType === 'weight_based' && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">هزینه هر کیلوگرم اضافه</label>
              <input
                type="number"
                dir="ltr"
                value={perKgCost}
                onChange={(e) => setPerKgCost(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>
          )}

          {pricingType === 'free_over_threshold' && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">آستانه ارسال رایگان (تومان)</label>
              <input
                type="number"
                dir="ltr"
                value={freeThreshold}
                onChange={(e) => setFreeThreshold(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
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
    </div>
  );
};
