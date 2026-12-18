import React, { useState } from 'react';
import {
  BarChart3,
  Download,
  Receipt,
  RotateCcw,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';
import {
  OrderRecord,
  PaymentGatewayConfig,
  Product,
  StoreExpense,
} from '../../types/store';
import {
  computeComprehensivePnL,
  EXPENSE_CATEGORY_LABELS,
} from '../../utils/adminAnalytics';
import { downloadStyledRtlExcel } from '../../utils/excelExport';
import {
  calculateFinancialSummary,
  formatSignedToman,
  formatToman,
  ORDER_STATUS_LABELS,
  toPersianDigits,
} from '../../utils/storeLogic';

interface FinanceAccountingTabProps {
  orders: OrderRecord[];
  products?: Product[];
  paymentGateways: PaymentGatewayConfig[];
  expenses?: StoreExpense[];
  onRecordRefund?: (order: OrderRecord) => void;
}

export const FinanceAccountingTab: React.FC<FinanceAccountingTabProps> = ({
  orders,
  products = [],
  paymentGateways,
  expenses = [],
  onRecordRefund,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderRecord['status']>('all');

  const summary = calculateFinancialSummary(orders, paymentGateways);
  const pnl = computeComprehensivePnL({ orders, products, expenses, gateways: paymentGateways });
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const netProfitAfterExpenses = pnl.netProfitLoss;
  const unpaidOrders = orders.filter(
    (o) =>
      (o.paymentStatus === 'pending' || o.status === 'pending_payment') &&
      o.status !== 'cancelled'
  );

  const filteredOrders =
    statusFilter === 'all' ? orders : orders.filter((o) => o.status === statusFilter);

  const handleExportExcel = () => {
    const orderRows = filteredOrders.map((o) => [
      o.id,
      o.buyerName || '—',
      o.buyerPhone || '—',
      o.date,
      o.paymentMethod,
      o.paymentStatus === 'refunded'
        ? 'مستردشده'
        : o.paymentStatus === 'paid'
          ? 'تسویه‌شده'
          : 'در انتظار پرداخت',
      o.total,
    ]);
    const orderTotal = filteredOrders.reduce((s, o) => s + o.total, 0);
    const expenseRows = expenses.map((ex) => [
      ex.title,
      EXPENSE_CATEGORY_LABELS[ex.category] || ex.category,
      ex.date,
      ex.amount,
      ex.note || '—',
    ]);
    const expTotal = expenses.reduce((s, ex) => s + ex.amount, 0);
    downloadStyledRtlExcel(
      'sham-gallery-accounting-ledger.xls',
      [
        {
          name: 'دفتر کل سفارش‌ها',
          headers: [
            'شماره سفارش',
            'خریدار',
            'شماره موبایل',
            'تاریخ',
            'درگاه پرداخت',
            'وضعیت مالی',
            'مبلغ کل (تومان)',
          ],
          rows: orderRows,
          summaryRows: [
            ['جمع کل سفارش‌ها', `${toPersianDigits(orderRows.length)} فاکتور`, '', '', '', '', orderTotal],
          ],
        },
        {
          name: 'هزینه‌های جانبی',
          headers: ['عنوان هزینه', 'دسته‌بندی', 'تاریخ', 'مبلغ (تومان)', 'توضیحات'],
          rows: expenseRows,
          summaryRows: [
            ['جمع کل هزینه‌ها', '', `${toPersianDigits(expenseRows.length)} ردیف`, expTotal, ''],
          ],
        },
      ],
      'دفتر کل حسابداری شَـم گالری'
    );
  };

  return (
    <div className="space-y-6">
      {/* Accounting KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-[#A87D47]">
            <span className="text-xs font-bold">فروش ناخالص کل</span>
            <TrendingUp className="w-4 h-4" />
          </div>
          <p className="text-lg font-extrabold text-slate-900 tabular-nums">
            {formatToman(summary.grossRevenue)}
          </p>
          <p className="text-[11px] text-slate-500">
            از {toPersianDigits(summary.orderCount)} سفارش معتبر
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className={`flex items-center justify-between ${netProfitAfterExpenses >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            <span className="text-xs font-bold">سود / زیان خالص واقعی</span>
            <Wallet className="w-4 h-4" />
          </div>
          <p className={`text-lg font-extrabold tabular-nums ${netProfitAfterExpenses >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            {formatSignedToman(netProfitAfterExpenses)}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            هزینه‌های جانبی: {formatToman(totalExpenses)} · بهای کالا: {formatToman(pnl.directOrderCogsTotal)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-slate-700">
            <span className="text-xs font-bold">کارمزد شاپرک و مالیات</span>
            <Receipt className="w-4 h-4" />
          </div>
          <p className="text-lg font-extrabold text-slate-900 tabular-nums">
            {formatToman(summary.gatewayFees + summary.estimatedTax)}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            کارمزد: {formatToman(summary.gatewayFees)} · مالیات: {formatToman(summary.estimatedTax)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between text-amber-700">
            <span className="text-xs font-bold">بدهی / سفارش تسویه‌نشده</span>
            <BarChart3 className="w-4 h-4" />
          </div>
          <p className="text-lg font-extrabold text-amber-700 tabular-nums">
            {toPersianDigits(unpaidOrders.length)} فاکتور
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            جمع: {formatToman(unpaidOrders.reduce((s, o) => s + o.total, 0))}
          </p>
        </div>
      </div>

      {/* Transactions Reconciliation Ledger */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              <AdminEditableText
                contentKey="admin.tab.finance.title"
                fallback="دفتر کل حسابداری، تطبیق تراکنش‌ها و استرداد وجه"
              />
            </h3>
            <p className="text-xs text-slate-500">
              تطبیق هر پرداخت با شماره تراکنش درگاه، پیگیری پرداخت‌های معوق و ثبت استرداد
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderRecord['status'])}
              aria-label="فیلتر وضعیت مالی"
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold"
            >
              <option value="all">همه وضعیت‌ها</option>
              {(Object.keys(ORDER_STATUS_LABELS) as OrderRecord['status'][]).map((st) => (
                <option key={st} value={st}>
                  {ORDER_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A1830] text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#C99E67]" />
              <span>خروجی اکسل (Excel)</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 px-2">سفارش / تراکنش</th>
                <th className="py-2.5 px-2">خریدار</th>
                <th className="py-2.5 px-2">درگاه</th>
                <th className="py-2.5 px-2">وضعیت مالی</th>
                <th className="py-2.5 px-2">مبلغ</th>
                <th className="py-2.5 px-2">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    هیچ تراکنش یا سفارشی در دفتر کل ثبت نشده است.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => (
                  <tr key={o.id} className="border-b border-slate-100">
                    <td className="py-2.5 px-2">
                      <span className="font-extrabold block" dir="ltr">
                        #{o.id}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400" dir="ltr">
                        {o.transactionRef || '—'}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-semibold">{o.buyerName || '—'}</td>
                    <td className="py-2.5 px-2 text-slate-600">{o.paymentMethod}</td>
                    <td className="py-2.5 px-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          o.paymentStatus === 'refunded'
                            ? 'bg-rose-50 text-rose-700'
                            : o.paymentStatus === 'paid'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {o.paymentStatus === 'refunded'
                          ? 'مستردشده'
                          : o.paymentStatus === 'paid'
                          ? 'تسویه‌شده'
                          : 'در انتظار پرداخت'}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-extrabold tabular-nums">{formatToman(o.total)}</td>
                    <td className="py-2.5 px-2">
                      {o.paymentStatus !== 'refunded' && onRecordRefund && (
                        <button
                          type="button"
                          onClick={() => onRecordRefund(o)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-bold cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>ثبت استرداد</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-[11px] text-slate-500 px-1">
        ثبت و مدیریت جزئیات هزینه‌های جانبی (بسته‌بندی، ارسال، وسایل آماده‌سازی) در بخش «گزارش‌ها و تحلیل فروش» در دسترس است.
      </p>
    </div>
  );
};
