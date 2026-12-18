import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Ban,
  CheckCircle2,
  Clock,
  Download,
  Heart,
  MapPin,
  Search,
  ShoppingBag,
  Sparkles,
  StickyNote,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AnalyticsEvent,
  CustomerSegment,
  ManagedUser,
  OrderRecord,
  Product,
  UserAddress,
} from '../../types/store';
import {
  computeCustomerAnalyticsReport,
  CustomerBehaviorMetrics,
} from '../../utils/adminAnalytics';
import { downloadStyledRtlExcel } from '../../utils/excelExport';
import {
  DEFAULT_CRM_TOMAN_PER_POINT,
  formatToman,
  ORDER_STATUS_LABELS,
  toPersianDigits,
} from '../../utils/storeLogic';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';

interface CustomerManagementTabProps {
  users: ManagedUser[];
  orders: OrderRecord[];
  addresses: UserAddress[];
  products?: Product[];
  analyticsEvents?: AnalyticsEvent[];
  wishlistIds?: string[];
  onUpdateCustomer: (updated: ManagedUser) => void;
  onBulkUpdateCustomers?: (updatedUsers: ManagedUser[], summary: string) => void;
}

const SEGMENT_LABELS: Record<CustomerSegment, string> = {
  new: 'مشتری جدید',
  loyal: 'مشتری وفادار',
  vip: 'مشتری VIP',
  inactive: 'کم‌فعالیت',
};

const SEGMENT_BADGE_STYLES: Record<CustomerSegment, string> = {
  new: 'bg-blue-50 text-blue-700 border-blue-200',
  loyal: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  vip: 'bg-amber-50 text-amber-800 border-amber-300',
  inactive: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const CustomerManagementTab: React.FC<CustomerManagementTabProps> = ({
  users,
  orders,
  addresses,
  products = [],
  analyticsEvents = [],
  wishlistIds = [],
  onUpdateCustomer,
  onBulkUpdateCustomers,
}) => {
  const customers = useMemo(
    () => users.filter((u) => u.role === 'vip-customer'),
    [users]
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'all' | CustomerSegment>('all');
  const [selectedId, setSelectedId] = useState<string | null>(customers[0]?.id || null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const analyticsReport = useMemo(
    () =>
      computeCustomerAnalyticsReport({
        users,
        orders,
        products,
        analyticsEvents,
        wishlistIds,
        tomanPerCrmPoint: DEFAULT_CRM_TOMAN_PER_POINT,
      }),
    [users, orders, products, analyticsEvents, wishlistIds]
  );

  const customerOrdersMap = useMemo(() => {
    const map = new Map<string, OrderRecord[]>();
    for (const c of customers) {
      const cEmail = (c.email || '').trim().toLowerCase();
      const cPhone = (c.phone || '').replace(/\D/g, '');
      const cOrders = orders.filter((o) => {
        if (o.buyerUserId && o.buyerUserId === c.id) return true;
        if (cEmail && o.buyerEmail && o.buyerEmail.trim().toLowerCase() === cEmail) return true;
        if (cPhone && o.buyerPhone && o.buyerPhone.replace(/\D/g, '').endsWith(cPhone.slice(-10))) {
          return true;
        }
        return false;
      });
      map.set(c.id, cOrders);
    }
    return map;
  }, [customers, orders]);

  const getEffectiveSegment = (c: ManagedUser): CustomerSegment => {
    const m = analyticsReport.perCustomer[c.id];
    return c.customerSegment || m?.recommendedSegment || 'new';
  };

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      const seg = getEffectiveSegment(c);
      if (segmentFilter !== 'all' && seg !== segmentFilter) return false;
      if (!q) return true;
      return `${c.fullName} ${c.email} ${c.phone}`.toLowerCase().includes(q);
    });
  }, [customers, searchQuery, segmentFilter, analyticsReport.perCustomer]);

  const selectedCustomer =
    customers.find((c) => c.id === selectedId) || filteredCustomers[0] || null;

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleApplyAutoClassification = () => {
    const updatedUsers = users.map((u) => {
      if (u.role !== 'vip-customer') return u;
      const metrics = analyticsReport.perCustomer[u.id];
      if (!metrics) return u;
      return {
        ...u,
        customerSegment: metrics.recommendedSegment,
      };
    });
    if (onBulkUpdateCustomers) {
      onBulkUpdateCustomers(
        updatedUsers,
        'دسته‌بندی خودکار مشتریان بر اساس امتیاز وفاداری (هر ۱ میلیون تومان = ۱ امتیاز) اعمال شد.'
      );
    } else {
      updatedUsers
        .filter((u) => u.role === 'vip-customer')
        .forEach((u) => onUpdateCustomer(u));
    }
    notify('تمام مشتریان بر اساس امتیاز وفاداری ۱ میلیون تومانی دسته‌بندی و ذخیره شدند.');
  };

  const handleExportCustomersExcel = () => {
    const headers = [
      'نام کامل',
      'شماره موبایل',
      'ایمیل',
      'دسته فعلی',
      'دسته پیشنهادی سیستم',
      'تعداد سفارش معتبر',
      'جمع خرید (تومان)',
      'امتیاز وفاداری CRM (۱م/امتیاز)',
      'میانگین فاصله خرید (روز)',
      'وضعیت حساب',
    ];
    const rows = filteredCustomers.map((c) => {
      const m = analyticsReport.perCustomer[c.id];
      return [
        c.fullName,
        c.phone || '—',
        c.email || '—',
        SEGMENT_LABELS[getEffectiveSegment(c)],
        SEGMENT_LABELS[m?.recommendedSegment || 'new'],
        m?.validOrdersCount || 0,
        m?.totalSpent || 0,
        m?.crmLoyaltyPoints || 0,
        m?.avgOrderIntervalDays !== null && m?.avgOrderIntervalDays !== undefined
          ? m.avgOrderIntervalDays
          : '—',
        c.status === 'active' ? 'فعال' : 'مسدود',
      ];
    });
    const grandTotalSpent = rows.reduce((acc, r) => acc + Number(r[6] || 0), 0);
    downloadStyledRtlExcel(
      'sham-customers-report.xls',
      [
        {
          name: 'مشتریان فروشگاه',
          headers,
          rows,
          summaryRows: [
            ['جمع کل', `${toPersianDigits(rows.length)} مشتری`, '', '', '', '', grandTotalSpent, '', '', ''],
          ],
        },
      ],
      'گزارش کامل مشتریان و تحلیل وفاداری شَـم گالری'
    );
    notify('فایل اکسل راست‌به‌چپ مشتریان با اطلاعات کامل دانلود شد.');
  };

  const mismatchedCount = customers.filter((c) => {
    const rec = analyticsReport.perCustomer[c.id]?.recommendedSegment;
    return rec && c.customerSegment !== rec;
  }).length;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0A1830]" />
              <AdminEditableText
                contentKey="admin.tab.customers.title"
                fallback="مدیریت مشتریان، امتیاز وفاداری و تحلیل رفتار خرید"
              />
            </h2>
            <p className="text-xs text-slate-500">
              محاسبه خودکار امتیاز وفاداری (هر {formatToman(DEFAULT_CRM_TOMAN_PER_POINT)} تراکنش = ۱ امتیاز)، دسته‌بندی هوشمند و تحلیل مسیر، بازه زمانی و علایق خرید مشتریان
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {feedback && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{feedback}</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleApplyAutoClassification}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A1830] hover:bg-[#14294A] text-white text-xs font-bold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C99E67]" />
              <span>
                دسته‌بندی خودکار بر اساس امتیاز وفاداری
                {mismatchedCount > 0 ? ` (${toPersianDigits(mismatchedCount)} مورد)` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={handleExportCustomersExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>خروجی اکسل (Excel)</span>
            </button>
          </div>
        </div>

        {/* CRM Loyalty Summary & Segment Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#0A1830] text-white space-y-1">
            <span className="text-[11px] text-slate-300 flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-[#C99E67]" />
              <span>جمع امتیاز وفاداری (CRM)</span>
            </span>
            <p className="text-lg font-extrabold text-[#F5DFB5] tabular-nums">
              {toPersianDigits(analyticsReport.totalCrmPoints)} امتیاز
            </p>
            <p className="text-[10px] text-slate-300">هر ۱ میلیون تومان = ۱ امتیاز</p>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#A87D47]" />
              <span>میانگین فاصله خرید</span>
            </span>
            <p className="text-lg font-extrabold text-slate-900 tabular-nums">
              {analyticsReport.averageIntervalDays !== null
                ? `${toPersianDigits(analyticsReport.averageIntervalDays)} روز`
                : '—'}
            </p>
            <p className="text-[10px] text-slate-500">
              {toPersianDigits(analyticsReport.repeatBuyersCount)} خریدار با خرید مجدد
            </p>
          </div>

          {(Object.keys(SEGMENT_LABELS) as CustomerSegment[]).map((seg) => (
            <button
              key={seg}
              type="button"
              onClick={() => setSegmentFilter((prev) => (prev === seg ? 'all' : seg))}
              className={`p-3 rounded-xl border text-right space-y-1 transition cursor-pointer ${
                segmentFilter === seg
                  ? 'border-[#0A1830] bg-slate-100'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <span className="text-[11px] font-bold text-slate-600 block">
                {SEGMENT_LABELS[seg]}
              </span>
              <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                {toPersianDigits(analyticsReport.segmentCounts[seg])} نفر
              </p>
              <p className="text-[10px] text-slate-500">
                {seg === 'vip'
                  ? '۱۰+ امتیاز وفاداری'
                  : seg === 'loyal'
                  ? '۳+ امتیاز یا ۲+ خرید'
                  : seg === 'inactive'
                  ? 'بیش از ۹۰ روز بی‌خرید'
                  : 'مشتری تازه‌وارد'}
              </p>
            </button>
          ))}
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جست‌وجوی مشتری بر اساس نام، ایمیل یا شماره موبایل..."
              className="w-full pr-9 pl-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
          </div>
          <select
            value={segmentFilter}
            onChange={(e) => setSegmentFilter(e.target.value as 'all' | CustomerSegment)}
            aria-label="فیلتر دسته‌بندی مشتریان"
            className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold"
          >
            <option value="all">همه دسته‌ها ({toPersianDigits(customers.length)})</option>
            {(Object.keys(SEGMENT_LABELS) as CustomerSegment[]).map((seg) => (
              <option key={seg} value={seg}>
                {SEGMENT_LABELS[seg]} ({toPersianDigits(analyticsReport.segmentCounts[seg])})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Customer Behavior Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
        {/* 1. Purchase Channels & Methods */}
        <div
          data-testid="crm-analytics-channels"
          className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
        >
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
            <TrendingUp className="w-4 h-4 text-[#A87D47]" />
            <span>مسیرها و روش‌های خرید مشتریان</span>
          </h3>

          <div className="space-y-2">
            <p className="font-bold text-slate-700">درگاه‌های پرداخت و روش تسویه</p>
            {analyticsReport.purchaseChannels.paymentGateways.length === 0 ? (
              <p className="text-slate-400">هنوز تراکنشی ثبت نشده است.</p>
            ) : (
              analyticsReport.purchaseChannels.paymentGateways.map((gw) => (
                <div key={gw.label} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">{gw.label}</span>
                    <span className="tabular-nums text-slate-600">
                      {toPersianDigits(gw.count)} سفارش ({toPersianDigits(gw.percent)}٪)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-[#0A1830] rounded-full"
                      style={{ width: `${Math.min(100, gw.percent)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <p className="font-bold text-slate-700">روش‌های ارسال ترجیحی</p>
            {analyticsReport.purchaseChannels.shippingMethods.length === 0 ? (
              <p className="text-slate-400">داده‌ای ثبت نشده است.</p>
            ) : (
              analyticsReport.purchaseChannels.shippingMethods.map((sm) => (
                <div key={sm.label} className="flex items-center justify-between text-slate-600">
                  <span>{sm.label}</span>
                  <span className="font-bold tabular-nums">
                    {toPersianDigits(sm.count)} بار ({toPersianDigits(sm.percent)}٪)
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <p className="font-bold text-slate-700">کانال ورود ترافیک به فروشگاه</p>
            {analyticsReport.purchaseChannels.trafficSources.map((src) => (
              <div key={src.source} className="flex items-center justify-between text-slate-600">
                <span>{src.label}</span>
                <span className="font-bold tabular-nums">
                  {toPersianDigits(src.count)} نشست ({toPersianDigits(src.percent)}٪)
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <p className="font-bold text-slate-700">نوع خریداران</p>
            {analyticsReport.purchaseChannels.buyerTypes.map((bt) => (
              <div key={bt.label} className="flex items-center justify-between text-slate-600">
                <span>{bt.label}</span>
                <span className="font-bold tabular-nums">
                  {toPersianDigits(bt.count)} ({toPersianDigits(bt.percent)}٪)
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 2. Purchase Intervals & Frequency */}
        <div
          data-testid="crm-analytics-intervals"
          className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
        >
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
            <Clock className="w-4 h-4 text-[#A87D47]" />
            <span>فاصله و بازه زمانی خرید مشتریان</span>
          </h3>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <span className="text-slate-500 block">میانگین فاصله بین خریدهای تکراری</span>
            <p className="text-xl font-extrabold text-[#0A1830] tabular-nums">
              {analyticsReport.averageIntervalDays !== null
                ? `هر ${toPersianDigits(analyticsReport.averageIntervalDays)} روز یک‌بار`
                : 'نیازمند حداقل ۲ خرید برای یک مشتری'}
            </p>
          </div>

          <div className="space-y-2.5">
            {analyticsReport.intervalBuckets.map((bucket) => (
              <div key={bucket.key} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">{bucket.label}</span>
                  <span className="font-bold tabular-nums text-slate-700">
                    {toPersianDigits(bucket.count)} مشتری ({toPersianDigits(bucket.percent)}٪)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-[#C99E67] rounded-full"
                    style={{ width: `${Math.min(100, bucket.percent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Favorite Categories & Products */}
        <div
          data-testid="crm-analytics-interests"
          className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
        >
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
            <Heart className="w-4 h-4 text-rose-500" />
            <span>محصولات و دسته‌بندی‌های مورد علاقه مشتریان</span>
          </h3>

          <div className="space-y-2">
            <p className="font-bold text-slate-700">دسته‌بندی‌های محبوب (بر اساس خرید)</p>
            {analyticsReport.topCategories.length === 0 ? (
              <p className="text-slate-400">هنوز خریدی ثبت نشده است.</p>
            ) : (
              analyticsReport.topCategories.slice(0, 4).map((cat) => (
                <div
                  key={cat.category}
                  className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100"
                >
                  <span className="font-bold text-slate-800">{cat.label}</span>
                  <span className="tabular-nums text-slate-600">
                    {toPersianDigits(cat.qty)} عدد · {formatToman(cat.revenue)}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <p className="font-bold text-slate-700">پرفروش‌ترین محصولات مورد علاقه</p>
            {analyticsReport.topPurchasedProducts.length === 0 ? (
              <p className="text-slate-400">هنوز سفارشی ثبت نشده است.</p>
            ) : (
              analyticsReport.topPurchasedProducts.slice(0, 4).map((p) => (
                <div key={p.productId} className="flex items-center justify-between text-slate-700">
                  <span className="truncate font-semibold">{p.name}</span>
                  <span className="tabular-nums font-bold shrink-0">
                    {toPersianDigits(p.qty)} خرید
                  </span>
                </div>
              ))
            )}
          </div>

          {analyticsReport.topViewedProducts.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <p className="font-bold text-slate-700">محصولات پربازدید مشتریان</p>
              {analyticsReport.topViewedProducts.slice(0, 3).map((p) => (
                <div key={p.productId} className="flex items-center justify-between text-slate-600">
                  <span className="truncate">{p.name}</span>
                  <span className="tabular-nums shrink-0">{toPersianDigits(p.views)} بازدید</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Customer Directory & Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
          {filteredCustomers.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">مشتری یافت نشد.</p>
          ) : (
            filteredCustomers.map((c) => {
              const metrics = analyticsReport.perCustomer[c.id];
              const effectiveSeg = getEffectiveSegment(c);
              const active = selectedCustomer?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-right p-3.5 rounded-xl border transition cursor-pointer space-y-1.5 ${
                    active
                      ? 'bg-[#0A1830] text-white border-[#0A1830]'
                      : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-xs">{c.fullName}</span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          active
                            ? 'bg-[#C99E67] text-[#0A1830]'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {toPersianDigits(metrics?.crmLoyaltyPoints || 0)} امتیاز CRM
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                          c.status === 'suspended'
                            ? 'bg-rose-100 text-rose-700 border-rose-200'
                            : active
                            ? 'bg-white/15 text-[#F5DFB5] border-white/20'
                            : SEGMENT_BADGE_STYLES[effectiveSeg]
                        }`}
                      >
                        {c.status === 'suspended' ? 'مسدود' : SEGMENT_LABELS[effectiveSeg]}
                      </span>
                    </div>
                  </div>
                  <p className={`text-[11px] ${active ? 'text-slate-300' : 'text-slate-500'}`} dir="ltr">
                    {c.email || 'بدون ایمیل'} · {c.phone}
                  </p>
                  <div className="flex items-center justify-between text-xs pt-0.5 tabular-nums">
                    <span>
                      {toPersianDigits(metrics?.validOrdersCount || 0)} سفارش
                      {metrics?.avgOrderIntervalDays !== null && metrics?.avgOrderIntervalDays !== undefined
                        ? ` · فاصله ${toPersianDigits(metrics.avgOrderIntervalDays)} روز`
                        : ''}
                    </span>
                    <span className="font-bold">{formatToman(metrics?.totalSpent || 0)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="xl:col-span-7">
          {selectedCustomer ? (
            <CustomerInspector
              key={selectedCustomer.id}
              customer={selectedCustomer}
              metrics={analyticsReport.perCustomer[selectedCustomer.id]}
              orders={customerOrdersMap.get(selectedCustomer.id) || []}
              addresses={addresses.filter(
                (a) => !a.userId || a.userId === selectedCustomer.id
              )}
              onSaveCustomer={(updated, message) => {
                onUpdateCustomer(updated);
                notify(message);
              }}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
              یک مشتری را انتخاب کنید.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface CustomerInspectorProps {
  customer: ManagedUser;
  metrics?: CustomerBehaviorMetrics;
  orders: OrderRecord[];
  addresses: UserAddress[];
  onSaveCustomer: (updated: ManagedUser, msg: string) => void;
}

const CustomerInspector: React.FC<CustomerInspectorProps> = ({
  customer,
  metrics,
  orders,
  addresses,
  onSaveCustomer,
}) => {
  const [segment, setSegment] = useState<CustomerSegment>(
    customer.customerSegment || metrics?.recommendedSegment || 'new'
  );
  const [internalNote, setInternalNote] = useState(customer.internalNote || '');
  const [blockReason, setBlockReason] = useState(customer.blockReason || '');
  const [loyaltyPointsInput, setLoyaltyPointsInput] = useState<string>(
    String(customer.loyaltyPoints || 0)
  );

  useEffect(() => {
    setSegment(customer.customerSegment || metrics?.recommendedSegment || 'new');
    setInternalNote(customer.internalNote || '');
    setBlockReason(customer.blockReason || '');
    setLoyaltyPointsInput(String(customer.loyaltyPoints || 0));
  }, [customer.id, customer.loyaltyPoints, customer.customerSegment, customer.internalNote, customer.blockReason, metrics?.recommendedSegment]);

  const totalSpent = metrics?.totalSpent || 0;
  const crmPoints = metrics?.crmLoyaltyPoints || 0;
  const parsedLoyaltyPoints = Math.max(0, Math.round(Number(loyaltyPointsInput) || 0));

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">{customer.fullName}</h3>
          <p className="text-slate-500">
            عضویت: {customer.createdAt} · آخرین ورود: {customer.lastLoginAt || 'نامشخص'}
          </p>
        </div>
        <div className="text-left tabular-nums space-y-0.5">
          <p className="font-extrabold text-slate-900">جمع تراکنش معتبر: {formatToman(totalSpent)}</p>
          <p className="text-[#A87D47] font-bold">
            امتیاز وفاداری CRM (هر ۱م تومان = ۱ امتیاز): {toPersianDigits(crmPoints)} امتیاز
          </p>
          <p className="text-slate-500">
            امتیاز باشگاه مشتریان (قابل تبدیل): {toPersianDigits(customer.loyaltyPoints || 0)} امتیاز
          </p>
        </div>
      </div>

      {/* Individual Behavior Insights */}
      {metrics && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div>
            <span className="text-slate-500 block">بازه زمانی خرید</span>
            <strong className="text-slate-900">
              {metrics.avgOrderIntervalDays !== null
                ? `هر ${toPersianDigits(metrics.avgOrderIntervalDays)} روز`
                : 'تک‌خرید یا بدون خرید'}
            </strong>
            {metrics.daysSinceLastOrder !== null && (
              <p className="text-[11px] text-slate-500 mt-0.5">
                آخرین خرید: {toPersianDigits(metrics.daysSinceLastOrder)} روز پیش
              </p>
            )}
          </div>
          <div>
            <span className="text-slate-500 block">مسیر و درگاه ترجیحی</span>
            <strong className="text-slate-900">
              {metrics.preferredGateways[0] || 'ثبت‌نشده'}
            </strong>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              میانگین سبد: {formatToman(metrics.avgOrderValue)}
            </p>
          </div>
          <div>
            <span className="text-slate-500 block">دسته‌ها و کالاهای مورد علاقه</span>
            <strong className="text-slate-900">
              {metrics.favoriteCategories[0]?.label || 'نامشخص'}
            </strong>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              {metrics.favoriteProducts[0]?.name || '—'}
            </p>
          </div>
        </div>
      )}

      {/* Segment, Manual Loyalty Points & Internal Note */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="font-bold text-slate-700">بخش‌بندی مشتری</label>
            {metrics && metrics.recommendedSegment !== segment && (
              <button
                type="button"
                onClick={() => setSegment(metrics.recommendedSegment)}
                className="text-[11px] font-bold text-[#A87D47] hover:underline cursor-pointer"
              >
                اعمال پیشنهاد سیستم ({SEGMENT_LABELS[metrics.recommendedSegment]})
              </button>
            )}
          </div>
          <select
            value={segment}
            onChange={(e) => setSegment(e.target.value as CustomerSegment)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
          >
            {(Object.keys(SEGMENT_LABELS) as CustomerSegment[]).map((s) => (
              <option key={s} value={s}>
                {SEGMENT_LABELS[s]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="customer-loyalty-points-input"
            className="block font-bold text-slate-700 mb-1"
          >
            تغییر دستی امتیاز باشگاه مشتریان
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="customer-loyalty-points-input"
              data-testid="customer-loyalty-points-input"
              type="number"
              min={0}
              dir="ltr"
              value={loyaltyPointsInput}
              onChange={(e) => setLoyaltyPointsInput(e.target.value)}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-extrabold text-center tabular-nums"
            />
            <button
              type="button"
              onClick={() => setLoyaltyPointsInput(String(parsedLoyaltyPoints + 1))}
              className="px-2.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold cursor-pointer"
              title="افزایش ۱ امتیاز"
            >
              +۱
            </button>
            <button
              type="button"
              onClick={() => setLoyaltyPointsInput(String(parsedLoyaltyPoints + 5))}
              className="px-2.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold cursor-pointer"
              title="افزایش ۵ امتیاز"
            >
              +۵
            </button>
            <button
              type="button"
              onClick={() => setLoyaltyPointsInput(String(Math.max(0, parsedLoyaltyPoints - 1)))}
              className="px-2.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold cursor-pointer"
              title="کاهش ۱ امتیاز"
            >
              −۱
            </button>
          </div>
        </div>

        <div className="flex items-end">
          <button
            type="button"
            data-testid="save-customer-details-btn"
            onClick={() =>
              onSaveCustomer(
                {
                  ...customer,
                  customerSegment: segment,
                  internalNote,
                  loyaltyPoints: parsedLoyaltyPoints,
                },
                `اطلاعات و امتیاز باشگاه مشتریان (${toPersianDigits(parsedLoyaltyPoints)} امتیاز) برای ${customer.fullName} ذخیره شد.`
              )
            }
            className="w-full py-2 px-4 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <StickyNote className="w-3.5 h-3.5 text-[#C99E67]" />
            <span>ذخیره اطلاعات و امتیاز مشتری</span>
          </button>
        </div>
        <div className="md:col-span-3">
          <label className="block font-bold text-slate-700 mb-1">یادداشت داخلی مدیران درباره مشتری</label>
          <textarea
            rows={2}
            value={internalNote}
            onChange={(e) => setInternalNote(e.target.value)}
            placeholder="علاقه‌مندی‌ها، سایز معمول، نکات بسته‌بندی..."
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
          />
        </div>
      </div>

      {/* Block / Unblock Control */}
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        {customer.status === 'active' ? (
          <>
            <input
              type="text"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="دلیل مسدودسازی (در صورت نیاز)..."
              className="flex-1 min-w-[180px] px-3 py-2 rounded-lg bg-white border border-slate-200"
            />
            <button
              type="button"
              onClick={() => {
                onSaveCustomer(
                  {
                    ...customer,
                    status: 'suspended',
                    blockReason: blockReason.trim() || 'مسدودشده توسط مدیریت فروشگاه',
                  },
                  'حساب مشتری با موفقیت مسدود شد.'
                );
                setBlockReason('');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>مسدود کردن مشتری</span>
            </button>
          </>
        ) : (
          <div className="flex items-center justify-between w-full gap-2">
            <span className="text-rose-700 font-bold">
              حساب مسدود است ({customer.blockReason || 'بدون توضیح'})
            </span>
            <button
              type="button"
              onClick={() =>
                onSaveCustomer(
                  { ...customer, status: 'active', blockReason: undefined },
                  'حساب مشتری رفع مسدودیت و فعال شد.'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>رفع مسدودیت</span>
            </button>
          </div>
        )}
      </div>

      {/* Addresses */}
      <div className="space-y-2">
        <p className="font-extrabold text-slate-900 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#A87D47]" />
          <span>آدرس‌های ثبت‌شده ({toPersianDigits(addresses.length)})</span>
        </p>
        {addresses.length === 0 ? (
          <p className="text-slate-500">آدرسی برای این مشتری ثبت نشده است.</p>
        ) : (
          addresses.map((addr) => (
            <div key={addr.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <p className="font-bold text-slate-800">
                {addr.title} — {addr.recipient} ({addr.phone})
              </p>
              <p className="text-slate-600 mt-0.5">
                {addr.province}، {addr.city} — {addr.fullAddress}
              </p>
            </div>
          ))
        )}
      </div>

      {/* Customer Orders */}
      <div className="space-y-2">
        <p className="font-extrabold text-slate-900 flex items-center gap-1.5">
          <ShoppingBag className="w-3.5 h-3.5 text-[#0A1830]" />
          <span>تاریخچه سفارش‌ها ({toPersianDigits(orders.length)})</span>
        </p>
        {orders.length === 0 ? (
          <p className="text-slate-500">هنوز سفارشی ثبت نشده است.</p>
        ) : (
          <div className="space-y-1.5">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div>
                  <span className="font-bold" dir="ltr">
                    #{ord.id}
                  </span>
                  <span className="text-slate-500 mr-2">{ord.date}</span>
                  {ord.postalTrackingCode && (
                    <span className="text-[11px] font-mono text-emerald-700 mr-2">
                      رهگیری پستی: {ord.postalTrackingCode}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-slate-600">{ORDER_STATUS_LABELS[ord.status] || ord.statusLabel}</span>
                  <span className="font-extrabold tabular-nums">{formatToman(ord.total)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Customer Shipments & Postal Tracking Archive */}
      {(() => {
        const customerShipments = orders.filter(
          (o) =>
            o.status === 'shipped' ||
            o.status === 'delivered' ||
            Boolean(o.postalTrackingCode && o.postalTrackingCode.trim())
        );
        return (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <p className="font-extrabold text-slate-900 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-emerald-700" />
              <span>بایگانی مرسولات و کدهای رهگیری مشتری ({toPersianDigits(customerShipments.length)})</span>
            </p>
            {customerShipments.length === 0 ? (
              <p className="text-slate-500">هنوز مرسوله‌ای با کد رهگیری برای این مشتری ارسال نشده است.</p>
            ) : (
              <div className="space-y-1.5">
                {customerShipments.map((ord) => (
                  <div
                    key={`ship-${ord.id}`}
                    className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        سفارش #{ord.id} ({ORDER_STATUS_LABELS[ord.status] || ord.statusLabel})
                      </p>
                      <p className="text-[11px] text-slate-600">
                        روش ارسال: {ord.shippingCarrier || ord.shippingMethodName || 'پست / پیک ویژه'} · تاریخ: {ord.date}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span dir="ltr" className="px-2.5 py-0.5 rounded-full bg-white border border-emerald-300 font-mono text-[11px] font-bold text-emerald-800">
                        {ord.postalTrackingCode || ord.trackingCode}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
