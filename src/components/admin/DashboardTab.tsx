import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  BarChart2,
  Clock,
  Layers,
  Package,
  Plus,
  ShoppingBag,
  Tag,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  ManagedUser,
  OrderRecord,
  PaymentGatewayConfig,
  Product,
  SecurityLogEntry,
  StoreExpense,
} from '../../types/store';
import {
  buildSalesChartSeries,
  ChartGranularity,
  computeDashboardMetrics,
  SalesPeriodRange,
} from '../../utils/adminAnalytics';
import { formatSignedToman, formatToman, toPersianDigits } from '../../utils/storeLogic';
import { JalaliDatePicker } from '../JalaliDatePicker';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';

interface DashboardTabProps {
  orders: OrderRecord[];
  products: Product[];
  users: ManagedUser[];
  expenses: StoreExpense[];
  gateways: PaymentGatewayConfig[];
  activityLogs: SecurityLogEntry[];
  onNavigateTab: (tabId: string) => void;
}

const PERIOD_LABELS: Record<SalesPeriodRange, string> = {
  today: 'فروش امروز',
  yesterday: 'فروش دیروز',
  week: 'فروش این هفته',
  month: 'فروش این ماه',
  custom: 'بازه دلخواه',
};

const GRANULARITY_LABELS: Record<ChartGranularity, string> = {
  daily: 'روزانه',
  weekly: 'هفتگی',
  monthly: 'ماهانه',
  yearly: 'سالانه',
};

export const DashboardTab: React.FC<DashboardTabProps> = ({
  orders,
  products,
  users,
  expenses,
  gateways,
  activityLogs,
  onNavigateTab,
}) => {
  const [period, setPeriod] = useState<SalesPeriodRange>('month');
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [granularity, setGranularity] = useState<ChartGranularity>('daily');
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);

  const metrics = useMemo(
    () =>
      computeDashboardMetrics({
        orders,
        products,
        users,
        expenses,
        gateways,
        customStartIso: customStart,
        customEndIso: customEnd,
      }),
    [orders, products, users, expenses, gateways, customStart, customEnd]
  );

  const chartSeries = useMemo(
    () => buildSalesChartSeries(orders, granularity),
    [orders, granularity]
  );

  const maxChartRevenue = useMemo(
    () => Math.max(1, ...chartSeries.map((p) => p.revenue)),
    [chartSeries]
  );

  const activeSalesAmount = metrics.salesByRange[period];

  return (
    <div className="space-y-6">
      {/* Top Quick Actions & Sales Range Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5">
        <div className="space-y-1">
          <h2 className="text-base font-extrabold text-slate-900">
            <AdminEditableText contentKey="admin.dash.title" fallback="داشبورد اجرایی فروشگاه" />
          </h2>
          <p className="text-xs text-slate-500">
            <AdminEditableText
              contentKey="admin.dash.subtitle"
              fallback="پایش لحظه‌ای فروش، وضعیت سفارش‌ها، موجودی انبار و فعالیت مدیران"
            />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('products')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A1830] hover:bg-[#14294A] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#C99E67]" />
            <AdminEditableText contentKey="admin.dash.btnAddProduct" fallback="افزودن محصول" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('discounts')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
          >
            <Tag className="w-3.5 h-3.5 text-[#A87D47]" />
            <AdminEditableText contentKey="admin.dash.btnCreateDiscount" fallback="ساخت تخفیف" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('orders')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-[#0A1830]" />
            <AdminEditableText contentKey="admin.dash.btnViewOrders" fallback="مشاهده سفارش‌ها" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('builder')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-[#A87D47]" />
            <AdminEditableText contentKey="admin.dash.btnEditHome" fallback="ویرایش صفحه اصلی" />
          </button>
        </div>
      </div>

      {/* Sales Period Filter + KPI Grid */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(PERIOD_LABELS) as SalesPeriodRange[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                  period === key
                    ? 'bg-[#0A1830] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <AdminEditableText
                  contentKey={`admin.dash.period.${key}`}
                  fallback={PERIOD_LABELS[key]}
                />
              </button>
            ))}
          </div>

          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-slate-600">
                <span className="font-bold">از:</span>
                <JalaliDatePicker
                  value={customStart}
                  onChange={setCustomStart}
                  ariaLabel="تاریخ شروع شمسی"
                  className="w-40"
                />
              </div>
              <div className="flex items-center gap-1.5 text-slate-600">
                <span className="font-bold">تا:</span>
                <JalaliDatePicker
                  value={customEnd}
                  onChange={setCustomEnd}
                  ariaLabel="تاریخ پایان شمسی"
                  className="w-40"
                />
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-bold">
                <AdminEditableText
                  contentKey={`admin.dash.period.${period}`}
                  fallback={PERIOD_LABELS[period]}
                />
              </span>
              <TrendingUp className="w-4 h-4 text-[#A87D47]" />
            </div>
            <p className="text-lg font-extrabold text-slate-900 tabular-nums">
              {formatToman(activeSalesAmount)}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              کل درآمد ناخالص: {formatToman(metrics.revenue.gross)}
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-bold">
                <AdminEditableText
                  contentKey="admin.dash.kpi.netProfitTitle"
                  fallback="سود / مبلغ خالص واقعی"
                />
              </span>
              <BarChart2 className={`w-4 h-4 ${metrics.revenue.net >= 0 ? 'text-emerald-600' : 'text-rose-600'}`} />
            </div>
            <p className={`text-lg font-extrabold tabular-nums ${metrics.revenue.net >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
              {formatSignedToman(metrics.revenue.net)}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              تخفیف‌ها: {formatToman(metrics.revenue.discounts)} · ارسال: {formatToman(metrics.revenue.shipping)}
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-bold">
                <AdminEditableText
                  contentKey="admin.dash.kpi.inventoryTitle"
                  fallback="وضعیت انبار محصولات"
                />
              </span>
              <Package className="w-4 h-4 text-[#0A1830]" />
            </div>
            <p className="text-lg font-extrabold text-slate-900 tabular-nums">
              {toPersianDigits(metrics.products.total)} کالا
            </p>
            <p className="text-[11px] text-amber-700 font-semibold tabular-nums">
              ناموجود: {toPersianDigits(metrics.products.outOfStock)} · کم‌موجود:{' '}
              {toPersianDigits(metrics.products.lowStock)}
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-bold">
                <AdminEditableText
                  contentKey="admin.dash.kpi.customersTitle"
                  fallback="مشتریان فروشگاه"
                />
              </span>
              <Users className="w-4 h-4 text-indigo-600" />
            </div>
            <p className="text-lg font-extrabold text-slate-900 tabular-nums">
              {toPersianDigits(metrics.customers.total)} مشتری
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              جدید: {toPersianDigits(metrics.customers.newCustomers)} · قدیمی:{' '}
              {toPersianDigits(metrics.customers.returningCustomers)} · پرتکرار:{' '}
              {toPersianDigits(metrics.customers.repeatCustomers)}
            </p>
          </div>
        </div>
      </div>

      {/* Orders Breakdown + Revenue Ledger Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                <AdminEditableText contentKey="admin.dash.chart.title" fallback="نمودار فروش فروشگاه" />
              </h3>
              <p className="text-[11px] text-slate-500">
                <AdminEditableText
                  contentKey="admin.dash.chart.subtitle"
                  fallback="مقایسه روند فروش بر اساس بازه زمانی انتخابی"
                />
              </p>
            </div>
            <div className="flex items-center gap-1">
              {(Object.keys(GRANULARITY_LABELS) as ChartGranularity[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setGranularity(g);
                    setHoveredPointIdx(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    granularity === g
                      ? 'bg-[#0A1830] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {GRANULARITY_LABELS[g]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {hoveredPointIdx !== null && chartSeries[hoveredPointIdx] && (
              <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
                <span className="font-bold text-slate-800">
                  بازه: {chartSeries[hoveredPointIdx].label}
                </span>
                <span className="font-extrabold text-[#0A1830] tabular-nums">
                  {formatToman(chartSeries[hoveredPointIdx].revenue)} (
                  {toPersianDigits(chartSeries[hoveredPointIdx].orders)} سفارش)
                </span>
              </div>
            )}

            <div className="grid grid-cols-7 gap-2 items-end h-52 pt-4 px-2 border-b border-slate-200">
              {chartSeries.map((point, idx) => {
                const isZero = point.revenue <= 0;
                const heightPct = isZero
                  ? 4
                  : Math.max(8, Math.round((point.revenue / maxChartRevenue) * 100));
                return (
                  <button
                    key={point.label}
                    type="button"
                    onMouseEnter={() => setHoveredPointIdx(idx)}
                    onFocus={() => setHoveredPointIdx(idx)}
                    onClick={() => setHoveredPointIdx(idx)}
                    className="flex flex-col items-center justify-end h-full gap-1.5 group cursor-pointer"
                  >
                    <span className="text-[10px] text-slate-500 tabular-nums opacity-0 group-hover:opacity-100 transition">
                      {isZero ? '۰' : `${toPersianDigits(Math.round(point.revenue / 1000))}k`}
                    </span>
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full max-w-[38px] rounded-t-lg transition-all ${
                        hoveredPointIdx === idx
                          ? 'bg-[#C99E67]'
                          : isZero
                          ? 'bg-slate-200 group-hover:bg-slate-300'
                          : 'bg-[#0A1830] group-hover:bg-[#1E3A6A]'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-7 gap-2 px-2">
              {chartSeries.map((point) => (
                <span
                  key={point.label}
                  className="text-[10px] font-medium text-slate-500 text-center truncate"
                >
                  {point.label}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Order Status Summary & Revenue Breakdown */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                <AdminEditableText contentKey="admin.dash.ordersStatus.title" fallback="تفکیک وضعیت سفارش‌ها" />
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab('orders')}
                className="text-xs font-bold text-[#A87D47] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <AdminEditableText contentKey="admin.dash.ordersStatus.manageBtn" fallback="مدیریت" />
                <ArrowUpLeft className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                { label: 'سفارش‌های جدید', val: metrics.orderCounts.newOrders, tone: 'text-blue-700' },
                { label: 'در حال پردازش', val: metrics.orderCounts.processing, tone: 'text-amber-700' },
                { label: 'ارسال‌شده', val: metrics.orderCounts.shipped, tone: 'text-indigo-700' },
                { label: 'تکمیل‌شده', val: metrics.orderCounts.completed, tone: 'text-emerald-700' },
                { label: 'لغوشده / مرجوعی', val: metrics.orderCounts.cancelled, tone: 'text-rose-700' },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between py-2 border-b border-slate-100 last:border-b-0"
                >
                  <span className="text-slate-600 font-medium">{row.label}</span>
                  <span className={`font-extrabold tabular-nums ${row.tone}`}>
                    {toPersianDigits(row.val)} سفارش
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
            <h4 className="font-extrabold text-slate-900">
              <AdminEditableText contentKey="admin.dash.ledger.title" fallback="خلاصه درآمد و هزینه‌ها" />
            </h4>
            <div className="flex justify-between text-slate-600">
              <span>درآمد ناخالص فاکتورها</span>
              <span className="font-bold tabular-nums">{formatToman(metrics.revenue.gross)}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>تخفیف‌های اعمال‌شده در سبدها</span>
              <span className="font-bold tabular-nums">{formatToman(metrics.revenue.discounts)}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>سهم هزینه ارسال دریافتی</span>
              <span className="font-bold tabular-nums">{formatToman(metrics.revenue.shipping)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>بهای تمام‌شده کالاهای فروخته‌شده</span>
              <span className="font-bold text-rose-600 tabular-nums">
                -{formatToman(metrics.revenue.cogs)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>کارمزد درگاه و هزینه‌های جانبی</span>
              <span className="font-bold text-rose-600 tabular-nums">
                -{formatToman(metrics.revenue.expenses + metrics.revenue.gatewayFees)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>مالیات محاسباتی (۵٪)</span>
              <span className="font-bold text-rose-600 tabular-nums">
                -{formatToman(metrics.revenue.tax)}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-100 font-extrabold text-slate-900">
              <span>سود / زیان خالص واقعی</span>
              <span className={`tabular-nums ${metrics.revenue.net >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                {formatSignedToman(metrics.revenue.net)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Low Stock Alerts + Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <AdminEditableText contentKey="admin.dash.lowStock.title" fallback="هشدار موجودی محصولات" />
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('products')}
              className="text-xs font-bold text-[#0A1830] hover:underline cursor-pointer"
            >
              <AdminEditableText contentKey="admin.dash.lowStock.action" fallback="تنظیم انبار" />
            </button>
          </div>
          {metrics.products.lowStockList.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">تمامی کالاها موجودی کافی دارند.</p>
          ) : (
            <div className="space-y-2">
              {metrics.products.lowStockList.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between py-2 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                >
                  <span className="font-bold text-slate-800">{item.name}</span>
                  <span
                    className={`font-bold tabular-nums ${
                      item.stock === 0 ? 'text-rose-700' : 'text-amber-700'
                    }`}
                  >
                    {item.stock === 0
                      ? 'ناموجود'
                      : `${toPersianDigits(item.stock)} عدد باقی‌مانده`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0A1830]" />
              <AdminEditableText
                contentKey="admin.dash.activity.title"
                fallback="فعالیت‌های اخیر فروشگاه و مدیران"
              />
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('users')}
              className="text-xs font-bold text-[#0A1830] hover:underline cursor-pointer"
            >
              <AdminEditableText contentKey="admin.dash.activity.action" fallback="گزارش کامل" />
            </button>
          </div>
          {activityLogs.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              هنوز فعالیتی ثبت نشده یا تاریخچه بازنشانی شده است.
            </p>
          ) : (
            <div className="space-y-2">
              {activityLogs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-3 py-2 border-b border-slate-100 last:border-b-0 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-800">{log.action}</p>
                    <p className="text-[11px] text-slate-500">توسط: {log.actor}</p>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">{log.timestamp}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
