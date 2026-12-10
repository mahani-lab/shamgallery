import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Gift,
  Plus,
  Send,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  CategoryKey,
  CustomerSegment,
  DiscountCoupon,
  GiftCard,
  ManagedUser,
  Product,
} from '../../types/store';
import { formatToman, toPersianDigits } from '../../utils/storeLogic';
import { formatIsoToJalali } from '../../utils/jalali';
import { JalaliDatePicker } from '../JalaliDatePicker';
import { TomanInput } from '../TomanInput';
import { ResetSectionButton } from './ResetSectionButton';

interface DiscountCampaignTabProps {
  coupons: DiscountCoupon[];
  giftCards: GiftCard[];
  products: Product[];
  users: ManagedUser[];
  onSaveCoupons: (next: DiscountCoupon[], summary: string) => void;
  onSaveGiftCards: (next: GiftCard[], summary: string) => void;
  onResetStats?: () => void | Promise<void>;
}

const SEGMENT_LABELS: Record<CustomerSegment | 'all', string> = {
  all: 'همه مشتریان',
  new: 'مشتریان جدید',
  loyal: 'مشتریان وفادار',
  vip: 'مشتریان VIP',
  inactive: 'مشتریان کم‌فعالیت',
};

export const DiscountCampaignTab: React.FC<DiscountCampaignTabProps> = ({
  coupons,
  giftCards,
  products,
  users,
  onSaveCoupons,
  onSaveGiftCards,
  onResetStats,
}) => {
  const [code, setCode] = useState('');
  const [campaignName, setCampaignName] = useState('');
  const [type, setType] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState('15');
  const [scope, setScope] = useState<'all' | 'category' | 'products'>('all');
  const [targetCategory, setTargetCategory] = useState<CategoryKey>('women');
  const [targetProductIds, setTargetProductIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 2);
    return d.toISOString().slice(0, 10);
  });
  const [minOrderAmount, setMinOrderAmount] = useState('1000000');
  const [maxTotalUses, setMaxTotalUses] = useState('100');
  const [perUserLimit, setPerUserLimit] = useState('1');
  const [assignedCustomerEmail, setAssignedCustomerEmail] = useState('');
  const [firstOrderOnly, setFirstOrderOnly] = useState(false);

  // Gift card creator
  const [gcCode, setGcCode] = useState('');
  const [gcAmount, setGcAmount] = useState('500000');
  const [gcEmail, setGcEmail] = useState('');
  const [gcExpires, setGcExpires] = useState('2027-03-20');

  const [selectedSegments, setSelectedSegments] = useState<
    Record<string, CustomerSegment | 'all'>
  >({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const customers = users.filter((u) => u.role === 'vip-customer');

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleCreateCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !campaignName.trim()) return;
    const newCoupon: DiscountCoupon = {
      id: `cpn-${Date.now()}`,
      code: code.trim().toUpperCase(),
      campaignName: campaignName.trim(),
      type,
      value: Math.max(1, Number(value) || 10),
      scope,
      targetCategory: scope === 'category' ? targetCategory : undefined,
      targetProductIds: scope === 'products' ? targetProductIds : undefined,
      startDate,
      endDate,
      minOrderAmount: Math.max(0, Number(minOrderAmount) || 0),
      maxTotalUses: Math.max(1, Number(maxTotalUses) || 50),
      usedCount: 0,
      totalDiscountGiven: 0,
      perUserLimit: Math.max(1, Number(perUserLimit) || 1),
      assignedCustomerEmail: assignedCustomerEmail.trim() || undefined,
      firstOrderOnly,
      active: true,
    };
    onSaveCoupons([newCoupon, ...coupons], `ایجاد کد تخفیف ${newCoupon.code}`);
    setCode('');
    setCampaignName('');
    setAssignedCustomerEmail('');
    notify(`کد تخفیف ${newCoupon.code} ایجاد شد.`);
  };

  const handleSendToSegment = (coupon: DiscountCoupon, seg: CustomerSegment | 'all') => {
    const count =
      seg === 'all'
        ? customers.length
        : customers.filter((c) => (c.customerSegment || 'new') === seg).length;
    const next = coupons.map((c) => (c.id === coupon.id ? { ...c, sentToSegment: seg } : c));
    onSaveCoupons(next, `ارسال کمپین ${coupon.code} برای ${SEGMENT_LABELS[seg]}`);
    notify(
      `کد ${coupon.code} برای ${toPersianDigits(count)} مشتری در گروه «${SEGMENT_LABELS[seg]}» ارسال شد.`
    );
  };

  const handleCreateGiftCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gcCode.trim() || Number(gcAmount) <= 0) return;
    const val = Number(gcAmount);
    const created: GiftCard = {
      id: `gc-${Date.now()}`,
      code: gcCode.trim().toUpperCase(),
      balance: val,
      initialBalance: val,
      assignedEmail: gcEmail.trim() || undefined,
      expiresAt: gcExpires,
      active: true,
    };
    onSaveGiftCards([created, ...giftCards], `صدور کارت هدیه ${created.code}`);
    setGcCode('');
    setGcEmail('');
    notify(`کارت هدیه ${created.code} صادر شد.`);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#0A1830]" />
            <span>کدهای تخفیف، کمپین‌های فروش و کارت‌های هدیه</span>
          </h2>
          <p className="text-xs text-slate-500">
            تعریف تخفیف درصدی/مبلغی، محدودیت اولین خرید یا مشتری خاص، ارسال گروهی و صدور کارت هدیه
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {feedback && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{feedback}</span>
            </span>
          )}
          {onResetStats && (
            <ResetSectionButton
              label="صفر کردن آمار مصرف کدها"
              confirmText="تعداد استفاده و مبلغ تخفیف همه کدها صفر شود؟"
              onConfirm={onResetStats}
            />
          )}
        </div>
      </div>

      {/* Coupons List & Create Form */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 space-y-3">
          {coupons.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
              هنوز کد تخفیفی ثبت نشده است.
            </div>
          )}
          {coupons.map((c) => (
            <div
              key={c.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    dir="ltr"
                    className="px-2.5 py-1 rounded-lg bg-[#0A1830] text-[#F5DFB5] font-extrabold tracking-wider"
                  >
                    {c.code}
                  </span>
                  <span className="font-extrabold text-slate-900">{c.campaignName}</span>
                  {c.firstOrderOnly && (
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-bold">
                      فقط اولین خرید
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveCoupons(
                        coupons.map((x) => (x.id === c.id ? { ...x, active: !x.active } : x)),
                        `تغییر وضعیت کد ${c.code}`
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                      c.active
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {c.active ? 'فعال' : 'غیرفعال'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveCoupons(
                        coupons.filter((x) => x.id !== c.id),
                        `حذف کد تخفیف ${c.code}`
                      )
                    }
                    aria-label={`حذف کد ${c.code}`}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 tabular-nums">
                <div>
                  <span className="text-slate-500 block">مقدار تخفیف</span>
                  <strong>
                    {c.type === 'percent' ? `${toPersianDigits(c.value)}٪` : formatToman(c.value)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">تعداد استفاده</span>
                  <strong>
                    {toPersianDigits(c.usedCount)} / {toPersianDigits(c.maxTotalUses)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">کل تخفیف داده‌شده</span>
                  <strong>{formatToman(c.totalDiscountGiven)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">حداقل سبد</span>
                  <strong>{formatToman(c.minOrderAmount)}</strong>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-slate-500">
                  بازه: <span>{formatIsoToJalali(c.startDate)}</span> تا{' '}
                  <span>{formatIsoToJalali(c.endDate)}</span>
                  {c.assignedCustomerEmail ? ` · اختصاصی برای ${c.assignedCustomerEmail}` : ''}
                </span>
                <div className="flex items-center gap-1.5">
                  <select
                    value={selectedSegments[c.id] ?? c.sentToSegment ?? 'all'}
                    onChange={(e) =>
                      setSelectedSegments((prev) => ({
                        ...prev,
                        [c.id]: e.target.value as CustomerSegment | 'all',
                      }))
                    }
                    aria-label={`ارسال کد ${c.code} به گروه مشتریان`}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-bold"
                  >
                    {(Object.keys(SEGMENT_LABELS) as Array<CustomerSegment | 'all'>).map((s) => (
                      <option key={s} value={s}>
                        ارسال به {SEGMENT_LABELS[s]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      handleSendToSegment(c, selectedSegments[c.id] ?? c.sentToSegment ?? 'all')
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer"
                  >
                    <Send className="w-3 h-3 text-[#C99E67]" />
                    <span>ارسال کمپین</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleCreateCoupon}
          className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs h-fit"
        >
          <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
            ساخت کد تخفیف و کمپین جدید
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">کد تخفیف *</label>
              <input
                type="text"
                dir="ltr"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="WINTER20"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left uppercase"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">نام کمپین *</label>
              <input
                type="text"
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                placeholder="جشنواره زمستانی"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">نوع تخفیف</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as 'percent' | 'fixed')}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                <option value="percent">درصدی (٪)</option>
                <option value="fixed">مبلغ ثابت (تومان)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {type === 'fixed' ? 'مقدار تخفیف (تومان)' : 'مقدار تخفیف (درصد)'}
              </label>
              {type === 'fixed' ? (
                <TomanInput
                  value={Number(value) || 0}
                  onChangeValue={(num) => setValue(String(num))}
                  className="py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
              ) : (
                <input
                  type="number"
                  dir="ltr"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
                />
              )}
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">تاریخ شروع (شمسی)</label>
              <JalaliDatePicker
                value={startDate}
                onChange={setStartDate}
                ariaLabel="تاریخ شروع کد تخفیف"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">تاریخ انقضا (شمسی)</label>
              <JalaliDatePicker
                value={endDate}
                onChange={setEndDate}
                ariaLabel="تاریخ انقضای کد تخفیف"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">حداقل خرید (تومان)</label>
              <TomanInput
                value={Number(minOrderAmount) || 0}
                onChangeValue={(num) => setMinOrderAmount(String(num))}
                className="py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">سقف کل استفاده</label>
              <input
                type="number"
                dir="ltr"
                value={maxTotalUses}
                onChange={(e) => setMaxTotalUses(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">دامنه اعمال کد</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as typeof scope)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              <option value="all">همه محصولات فروشگاه</option>
              <option value="category">فقط یک دسته‌بندی خاص</option>
              <option value="products">فقط محصولات انتخاب‌شده</option>
            </select>
          </div>

          {scope === 'category' && (
            <select
              value={targetCategory}
              onChange={(e) => setTargetCategory(e.target.value as CategoryKey)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            >
              <option value="women">زنانه</option>
              <option value="men">مردانه</option>
              <option value="bags-shoes">کیف و کفش</option>
              <option value="accessories">اکسسوری</option>
            </select>
          )}

          {scope === 'products' && (
            <div className="max-h-28 overflow-y-auto p-2 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              {products.map((p) => (
                <label key={p.id} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={targetProductIds.includes(p.id)}
                    onChange={(e) =>
                      setTargetProductIds((prev) =>
                        e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                      )
                    }
                  />
                  <span>{p.name}</span>
                </label>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">محدودیت هر کاربر</label>
              <input
                type="number"
                dir="ltr"
                value={perUserLimit}
                onChange={(e) => setPerUserLimit(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">ایمیل مشتری خاص (اختیاری)</label>
              <input
                type="email"
                dir="ltr"
                value={assignedCustomerEmail}
                onChange={(e) => setAssignedCustomerEmail(e.target.value)}
                placeholder="vip@gmail.com"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={firstOrderOnly}
              onChange={(e) => setFirstOrderOnly(e.target.checked)}
            />
            <span>فقط ویژه اولین خرید مشتری</span>
          </label>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#0A1830] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#C99E67]" />
            <span>ثبت کد تخفیف</span>
          </button>
        </form>
      </div>

      {/* Gift Cards & Loyalty Club */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Gift className="w-4 h-4 text-[#A87D47]" />
            <span>کارت‌های هدیه و امتیاز باشگاه مشتریان</span>
          </h3>
          <span className="inline-flex items-center gap-1 text-slate-600 font-bold">
            <Award className="w-4 h-4 text-[#C99E67]" />
            <span>هر ۱۰۰,۰۰۰ تومان خرید = ۱۰ امتیاز باشگاه مشتریان</span>
          </span>
        </div>

        <form onSubmit={handleCreateGiftCard} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            dir="ltr"
            value={gcCode}
            onChange={(e) => setGcCode(e.target.value)}
            placeholder="کد کارت هدیه (SHAM-GIFT-...)"
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left uppercase"
          />
          <TomanInput
            value={Number(gcAmount) || 0}
            onChangeValue={(num) => setGcAmount(String(num))}
            allowZeroPlaceholder="مبلغ اعتبار کارت هدیه"
            className="py-2 rounded-xl bg-slate-50 border border-slate-200"
          />
          <input
            type="email"
            dir="ltr"
            value={gcEmail}
            onChange={(e) => setGcEmail(e.target.value)}
            placeholder="ایمیل گیرنده (اختیاری)"
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
          />
          <div className="flex gap-2 items-center">
            <JalaliDatePicker
              value={gcExpires}
              onChange={setGcExpires}
              ariaLabel="تاریخ انقضای کارت هدیه"
              className="flex-1"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer shrink-0"
            >
              صدور
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {giftCards.length === 0 && (
            <p className="text-slate-500 col-span-full py-3">
              هنوز کارت هدیه‌ای صادر نشده است.
            </p>
          )}
          {giftCards.map((gc) => (
            <div
              key={gc.id}
              className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200"
            >
              <div>
                <p className="font-extrabold text-slate-900" dir="ltr">
                  {gc.code}
                </p>
                <p className="text-slate-500">
                  موجودی: <strong className="tabular-nums">{formatToman(gc.balance)}</strong> · انقضا:{' '}
                  <span>{formatIsoToJalali(gc.expiresAt)}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onSaveGiftCards(
                    giftCards.map((item) =>
                      item.id === gc.id ? { ...item, active: !item.active } : item
                    ),
                    `تغییر وضعیت کارت هدیه ${gc.code}`
                  )
                }
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                  gc.active
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {gc.active ? 'فعال' : 'غیرفعال'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
