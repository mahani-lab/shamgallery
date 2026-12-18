import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Calculator,
  Check,
  Download,
  LineChart,
  Plus,
  Printer,
  Receipt,
  Save,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';
import {
  CategoryRecord,
  DiscountCoupon,
  ExpenseCategory,
  ManagedUser,
  OrderRecord,
  PaymentGatewayConfig,
  Product,
  StoreExpense,
} from '../../types/store';
import {
  buildFinancialForecast,
  buildSalesChartSeries,
  calculateProductUnitCost,
  ChartGranularity,
  computeComprehensivePnL,
  computeDashboardMetrics,
  EXPENSE_CATEGORY_LABELS,
  ForecastScenario,
  resolveProductTaxAndFeePercent,
  syncProductPriceFromCost,
} from '../../utils/adminAnalytics';
import { downloadStyledRtlExcel } from '../../utils/excelExport';
import { TomanInput } from '../TomanInput';
import {
  formatSignedToman,
  formatToman,
  groupAndFilterProductsByCategoryLadder,
  toPersianDigits,
} from '../../utils/storeLogic';

interface ReportsAnalyticsTabProps {
  orders: OrderRecord[];
  products: Product[];
  categories?: CategoryRecord[];
  users: ManagedUser[];
  coupons: DiscountCoupon[];
  expenses: StoreExpense[];
  gateways: PaymentGatewayConfig[];
  onSaveExpenses?: (next: StoreExpense[], summary: string) => void | Promise<void>;
  onUpdateProducts?: (next: Product[], summary: string) => void | Promise<void>;
}

const EXPENSE_CATEGORIES = Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[];

const SCENARIO_LABELS: Record<ForecastScenario, string> = {
  conservative: 'محافظه‌کارانه (رشد کم / احتیاطی)',
  baseline: 'پایه (بر اساس روند فعلی)',
  optimistic: 'خوش‌بینانه (رشد فروش بالا)',
};

type ProductCostDraft = {
  sellingPrice: string;
  manualPriceLocked: boolean;
  buyCostPrice: string;
  targetProfitPercent: string;
  packagingCost: string;
  prepMaterialsCost: string;
  shippingAllocation: string;
  taxAndFeePercent: string;
};

export const ReportsAnalyticsTab: React.FC<ReportsAnalyticsTabProps> = ({
  orders,
  products,
  categories = [],
  users,
  coupons,
  expenses,
  gateways,
  onSaveExpenses,
  onUpdateProducts,
}) => {
  const [granularity, setGranularity] = useState<ChartGranularity>('monthly');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('prep_supplies');
  const [expQuantity, setExpQuantity] = useState('1');
  const [expUnitCost, setExpUnitCost] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expRecurring, setExpRecurring] = useState(false);
  const [expNote, setExpNote] = useState('');
  const [expError, setExpError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [costDrafts, setCostDrafts] = useState<Record<string, ProductCostDraft>>({});
  const [forecastScenario, setForecastScenario] = useState<ForecastScenario>('baseline');
  const [forecastHorizon, setForecastHorizon] = useState<1 | 3 | 6>(3);
  const [selectedMainCategory, setSelectedMainCategory] = useState<string>('all');
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>('all');
  const [productSortMode, setProductSortMode] = useState<'category' | 'sales_desc' | 'price_desc' | 'price_asc'>('category');

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const metrics = useMemo(
    () => computeDashboardMetrics({ orders, products, users, expenses, gateways }),
    [orders, products, users, expenses, gateways]
  );

  const pnl = useMemo(
    () => computeComprehensivePnL({ orders, products, expenses, gateways }),
    [orders, products, expenses, gateways]
  );

  const chartSeries = useMemo(
    () => buildSalesChartSeries(orders, granularity),
    [orders, granularity]
  );

  const maxChartRevenue = useMemo(
    () => Math.max(1, ...chartSeries.map((pt) => pt.revenue)),
    [chartSeries]
  );

  const effectiveProductsForCosting = useMemo(() => {
    return products.map((p) => {
      const draft = costDrafts[p.id];
      const candidate = draft
        ? {
            ...p,
            price: draft.manualPriceLocked
              ? Math.max(0, Number(draft.sellingPrice) || p.price)
              : p.price,
            manualPriceLocked: draft.manualPriceLocked,
            buyCostPrice: Math.max(0, Number(draft.buyCostPrice) || 0),
            targetProfitPercent: Math.max(0, Number(draft.targetProfitPercent) || 0),
            packagingCost: Math.max(0, Number(draft.packagingCost) || 0),
            prepMaterialsCost: Math.max(0, Number(draft.prepMaterialsCost) || 0),
            shippingAllocation: Math.max(0, Number(draft.shippingAllocation) || 0),
            taxAndFeePercent: Math.max(0, Number(draft.taxAndFeePercent) || 0),
            taxAndFeeCost: undefined,
          }
        : p;
      return syncProductPriceFromCost(candidate);
    });
  }, [products, costDrafts]);

  const unitCostRows = useMemo(
    () =>
      effectiveProductsForCosting.map((p) =>
        calculateProductUnitCost(p, pnl.overheadPerUnit)
      ),
    [effectiveProductsForCosting, pnl.overheadPerUnit]
  );

  const forecast = useMemo(
    () =>
      buildFinancialForecast({
        pnl,
        products: effectiveProductsForCosting,
        orders,
        expenses,
        scenario: forecastScenario,
        horizonMonths: forecastHorizon,
      }),
    [pnl, effectiveProductsForCosting, orders, expenses, forecastScenario, forecastHorizon]
  );

  const maxForecastRevenue = useMemo(
    () => Math.max(1, ...forecast.months.map((m) => Math.max(m.projectedRevenue, m.projectedTotalCosts))),
    [forecast]
  );

  const filteredExpenses = useMemo(
    () =>
      expenseCategoryFilter === 'all'
        ? expenses
        : expenses.filter((e) => e.category === expenseCategoryFilter),
    [expenses, expenseCategoryFilter]
  );

  const categoryLadderData = useMemo(
    () =>
      groupAndFilterProductsByCategoryLadder(
        products,
        categories,
        selectedMainCategory,
        selectedSubCategory
      ),
    [products, categories, selectedMainCategory, selectedSubCategory]
  );

  const unitCostRowById = useMemo(() => {
    const map = new Map<string, { product: Product; row: (typeof unitCostRows)[number] }>();
    effectiveProductsForCosting.forEach((p, idx) => {
      const r = unitCostRows[idx];
      if (r) map.set(p.id, { product: p, row: r });
    });
    return map;
  }, [effectiveProductsForCosting, unitCostRows]);

  const activeMainLadderOption = useMemo(
    () => categoryLadderData.ladderOptions.find((opt) => opt.slug === selectedMainCategory) || null,
    [categoryLadderData.ladderOptions, selectedMainCategory]
  );

  const productRanking = useMemo(() => {
    const orderAgg = new Map<string, { name: string; qty: number; revenue: number; categoryLabel: string; categoryKey: string }>();
    for (const o of orders) {
      if (o.status === 'cancelled' || o.status === 'returned') continue;
      for (const item of o.items) {
        const matchedProd = products.find((p) => p.id === item.productId);
        const cur = orderAgg.get(item.productId) || {
          name: item.name,
          qty: 0,
          revenue: 0,
          categoryLabel: matchedProd?.categoryLabel || 'سایر',
          categoryKey: matchedProd?.category || 'other',
        };
        cur.qty += item.quantity;
        cur.revenue += item.quantity * item.price;
        orderAgg.set(item.productId, cur);
      }
    }

    const allowedIds = new Set(categoryLadderData.filteredProducts.map((p) => p.id));
    const combinedMap = new Map<
      string,
      { name: string; qty: number; revenue: number; categoryLabel: string; categoryKey: string }
    >();
    for (const p of categoryLadderData.filteredProducts) {
      const fromOrders = orderAgg.get(p.id);
      const orderedQty = fromOrders?.qty || 0;
      const orderedRev = fromOrders?.revenue || 0;
      const declaredSales = p.salesCount || 0;
      const qty = Math.max(orderedQty, declaredSales);
      const extraQty = Math.max(0, qty - orderedQty);
      combinedMap.set(p.id, {
        name: p.name,
        qty,
        revenue: orderedRev + extraQty * p.price,
        categoryLabel: p.categoryLabel || 'سایر',
        categoryKey: p.category || 'other',
      });
    }
    if (selectedMainCategory === 'all') {
      for (const [id, data] of orderAgg.entries()) {
        if (!combinedMap.has(id) && (allowedIds.size === 0 || allowedIds.has(id))) {
          combinedMap.set(id, data);
        }
      }
    }

    const list = Array.from(combinedMap.entries()).map(([id, data]) => ({ id, ...data }));
    return {
      bestSelling: [...list].sort((a, b) => b.qty - a.qty).slice(0, 20),
      leastSelling: [...list].sort((a, b) => a.qty - b.qty).slice(0, 20),
    };
  }, [orders, products, categoryLadderData.filteredProducts, selectedMainCategory]);

  const categorySales = useMemo(() => {
    const catMap = new Map<string, number>();
    for (const o of orders) {
      if (o.status === 'cancelled' || o.status === 'returned') continue;
      for (const item of o.items) {
        const prod = products.find((p) => p.id === item.productId);
        const label = prod?.categoryLabel || 'سایر';
        catMap.set(label, (catMap.get(label) || 0) + item.price * item.quantity);
      }
    }
    return Array.from(catMap.entries())
      .map(([category, total]) => ({ category, total }))
      .sort((a, b) => b.total - a.total);
  }, [orders, products]);

  const paymentMethodStats = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const o of orders) {
      const cur = map.get(o.paymentMethod) || { count: 0, total: 0 };
      cur.count += 1;
      cur.total += o.total;
      map.set(o.paymentMethod, cur);
    }
    return Array.from(map.entries()).map(([method, s]) => ({ method, ...s }));
  }, [orders]);

  const repeatCustomers = useMemo(() => {
    const customers = users.filter((u) => u.role === 'vip-customer');
    return customers
      .map((c) => {
        const cOrders = orders.filter(
          (o) =>
            o.buyerUserId === c.id ||
            (o.buyerEmail && o.buyerEmail.toLowerCase() === c.email.toLowerCase())
        );
        return {
          name: c.fullName,
          count: cOrders.length,
          total: cOrders.reduce((s, o) => s + o.total, 0),
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [users, orders]);

  const cancelledOrReturned = orders.filter(
    (o) => o.status === 'cancelled' || o.status === 'returned'
  );

  const handleUnitOrQtyChange = (nextQtyStr: string, nextUnitStr: string) => {
    setExpQuantity(nextQtyStr);
    setExpUnitCost(nextUnitStr);
    const q = Number(nextQtyStr);
    const u = Number(nextUnitStr);
    if (Number.isFinite(q) && q > 0 && Number.isFinite(u) && u > 0) {
      setExpAmount(String(Math.round(q * u)));
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveExpenses) return;
    const qtyNum = Math.max(1, Math.floor(Number(expQuantity) || 1));
    const unitNum = Number(expUnitCost) || 0;
    const rawAmount = Number(expAmount) || (unitNum > 0 ? qtyNum * unitNum : 0);

    if (!expTitle.trim()) {
      setExpError('لطفاً عنوان هزینه را وارد کنید.');
      return;
    }
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      setExpError('مبلغ هزینه باید عددی بزرگ‌تر از صفر باشد.');
      return;
    }

    setExpError(null);
    const created: StoreExpense = {
      id: `exp-${Date.now()}`,
      title: expTitle.trim(),
      category: expCategory,
      amount: Math.round(rawAmount),
      quantity: qtyNum > 1 ? qtyNum : undefined,
      unitCost: unitNum > 0 ? Math.round(unitNum) : undefined,
      isRecurring: expRecurring,
      transactionType: expCategory === 'purchase_cogs' ? 'purchase' : 'expense',
      date: 'امروز',
      note: expNote.trim() || undefined,
    };

    await onSaveExpenses([created, ...expenses], `ثبت هزینه «${created.title}»`);
    setExpTitle('');
    setExpQuantity('1');
    setExpUnitCost('');
    setExpAmount('');
    setExpRecurring(false);
    setExpNote('');
    notify(`هزینه «${created.title}» ثبت و در سود و زیان اعمال شد.`);
  };

  const handleDeleteExpense = async (exp: StoreExpense) => {
    if (!onSaveExpenses) return;
    await onSaveExpenses(
      expenses.filter((x) => x.id !== exp.id),
      `حذف هزینه «${exp.title}»`
    );
    notify(`هزینه «${exp.title}» حذف شد.`);
  };

  const getProductDraft = (product: Product): ProductCostDraft =>
    costDrafts[product.id] || {
      sellingPrice: String(product.price ?? 0),
      manualPriceLocked: Boolean(product.manualPriceLocked),
      buyCostPrice: String(product.buyCostPrice ?? 0),
      targetProfitPercent: String(product.targetProfitPercent ?? 0),
      packagingCost: String(product.packagingCost ?? 0),
      prepMaterialsCost: String(product.prepMaterialsCost ?? 0),
      shippingAllocation: String(product.shippingAllocation ?? 0),
      taxAndFeePercent: String(resolveProductTaxAndFeePercent(product)),
    };

  const handleChangeProductCost = (
    product: Product,
    field: Exclude<keyof ProductCostDraft, 'manualPriceLocked'>,
    value: string
  ) => {
    const current = getProductDraft(product);
    setCostDrafts((prev) => ({
      ...prev,
      [product.id]: {
        ...current,
        [field]: value,
        manualPriceLocked: field === 'sellingPrice' ? true : current.manualPriceLocked,
      },
    }));
  };

  const handleResetAutoSellingPrice = (product: Product) => {
    const current = getProductDraft(product);
    setCostDrafts((prev) => ({
      ...prev,
      [product.id]: {
        ...current,
        manualPriceLocked: false,
      },
    }));
  };

  const hasDirtyProductCosts = Object.keys(costDrafts).length > 0;

  const handleSaveProductCosts = async () => {
    if (!onUpdateProducts || !hasDirtyProductCosts) return;
    await onUpdateProducts(
      effectiveProductsForCosting,
      'به‌روزرسانی قیمت تمام‌شده کل و همگام‌سازی خودکار قیمت فروش در سایت'
    );
    setCostDrafts({});
    notify('قیمت فروش در سایت و بهای تمام‌شده محصولات با موفقیت ذخیره و در کل سایت اعمال شد.');
  };

  const handleExportReportExcel = () => {
    downloadStyledRtlExcel(
      `sham-financial-report-${granularity}.xls`,
      [
        {
          name: 'صورت سود و زیان',
          headers: ['بخش', 'شرح ردیف مالی', 'تعداد', 'مبلغ (تومان)'],
          rows: [
            ['فروش', 'جمع فروش ثبت‌شده (شامل مرجوعی)', pnl.validOrdersCount + pnl.returnedOrdersCount, pnl.billedOrdersTotal],
            ['فروش', 'درآمد شناسایی‌شده سفارش‌ها', pnl.validOrdersCount, pnl.recognizedRevenue],
            ['کسر', 'مرجوعی و استرداد', pnl.returnedOrdersCount, -pnl.returnsAndRefunds],
            ['بهای کالا', 'بهای تمام‌شده مستقیم کالاهای فروخته‌شده', pnl.soldUnitsCount, -pnl.directOrderCogsTotal],
            ['هزینه‌ها', 'مجموع هزینه‌های جانبی و تامین ثبت‌شده', expenses.length, -pnl.recordedExpensesTotal],
            ['کارمزد و مالیات', 'کارمزد درگاه‌ها و مالیات ۵٪', pnl.validOrdersCount, -(pnl.gatewayFees + pnl.estimatedTax)],
          ],
          summaryRows: [
            ['نتیجه نهایی', 'سود / زیان خالص واقعی', '-', pnl.netProfitLoss],
          ],
        },
        {
          name: 'روند فروش',
          headers: ['بازه زمانی', 'تعداد سفارش', 'درآمد فروش (تومان)'],
          rows: chartSeries.map((r) => [r.label, r.orders, r.revenue]),
          summaryRows: [
            [
              'مجموع',
              chartSeries.reduce((s, r) => s + r.orders, 0),
              chartSeries.reduce((s, r) => s + r.revenue, 0),
            ],
          ],
        },
        {
          name: 'هزینه‌ها و پیش‌بینی مالی',
          headers: ['نوع ردیف', 'شرح / دوره', 'تعداد / سفارش', 'مبلغ / سود پیش‌بینی (تومان)'],
          rows: [
            ...expenses.map((ex) => [
              EXPENSE_CATEGORY_LABELS[ex.category] || ex.category,
              ex.title,
              ex.quantity || 1,
              -ex.amount,
            ]),
            ...forecast.months.map((m) => [
              `پیش‌بینی (${SCENARIO_LABELS[forecastScenario]})`,
              m.label,
              m.projectedOrders,
              m.projectedNetProfit,
            ]),
          ],
        },
        {
          name: 'بهای تمام‌شده و خرید محصولات',
          headers: [
            'نام محصول',
            'قیمت فروش',
            'خرید پایه',
            'درصد سود (٪)',
            'سود هر واحد (تومان)',
            'درصد مالیات و کارمزد (٪)',
            'مبلغ مالیات و کارمزد (تومان)',
            'نهایی خرید برای پرداخت',
            'بسته‌بندی',
            'آماده‌سازی',
            'ارسال',
            'قیمت تمام‌شده کل',
            'حاشیه سود (٪)',
          ],
          rows: unitCostRows.map((row) => [
            row.productName,
            row.sellingPrice,
            row.buyCostPrice,
            row.targetProfitPercent,
            row.unitProfit,
            row.taxAndFeePercent,
            row.taxAndFeeCost,
            row.finalPayablePurchasePrice,
            row.packagingCost,
            row.prepMaterialsCost,
            row.shippingAllocation,
            row.totalUnitCost,
            row.marginPercent,
          ]),
        },
      ],
      'گزارش جامع مالی و فروش شَـم گالری'
    );
    notify('گزارش جامع اکسل راست‌به‌چپ دانلود شد.');
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#0A1830]" />
            <AdminEditableText
              contentKey="admin.tab.reports.title"
              fallback="گزارش‌های جامع فروش، مدیریت هزینه‌ها، قیمت تمام‌شده و پیش‌بینی مالی"
            />
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            تحلیل یکپارچه خرید و فروش، سود و زیان واقعی، هزینه‌های بسته‌بندی، ارسال، وسایل آماده‌سازی، بهای تمام‌شده هر کالا و آینده‌نگری مالی
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {feedback && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
              <Check className="w-3.5 h-3.5" />
              <span>{feedback}</span>
            </span>
          )}
          <select
            value={granularity}
            onChange={(e) => setGranularity(e.target.value as ChartGranularity)}
            aria-label="بازه گزارش فروش"
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold"
          >
            <option value="daily">گزارش روزانه</option>
            <option value="weekly">گزارش هفتگی</option>
            <option value="monthly">گزارش ماهانه</option>
            <option value="yearly">گزارش سالانه</option>
          </select>
          <button
            type="button"
            onClick={handleExportReportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>خروجی اکسل (Excel)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A1830] text-white text-xs font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#C99E67]" />
            <span>چاپ / PDF</span>
          </button>
        </div>
      </div>

      {/* Top Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <span className="text-slate-500 font-bold">درآمد شناسایی‌شده فروش</span>
          <p className="text-base font-extrabold text-slate-900 tabular-nums">
            {formatToman(pnl.recognizedRevenue)}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            {toPersianDigits(pnl.validOrdersCount)} سفارش معتبر · {toPersianDigits(pnl.soldUnitsCount)} قلم کالا
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <span className="text-slate-500 font-bold">کل بهای تمام‌شده و هزینه‌ها</span>
          <p className="text-base font-extrabold text-rose-700 tabular-nums">
            {formatToman(pnl.totalAllCostsAndExpenses)}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            کالا/تامین: {formatToman(pnl.directOrderCogsTotal)} · جانبی: {formatToman(pnl.recordedExpensesTotal)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 font-bold">سود / زیان خالص واقعی</span>
            {pnl.netProfitLoss >= 0 ? (
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-600" />
            )}
          </div>
          <p
            className={`text-base font-extrabold tabular-nums ${
              pnl.netProfitLoss >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {formatSignedToman(pnl.netProfitLoss)}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            حاشیه سود خالص: {toPersianDigits(pnl.netMarginPercent)}٪
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <span className="text-slate-500 font-bold">سفارش‌های لغو و مرجوعی</span>
          <p className="text-base font-extrabold text-rose-700 tabular-nums">
            {toPersianDigits(cancelledOrReturned.length)} سفارش
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">
            استرداد وجه: {formatToman(pnl.returnsAndRefunds)} · مشتریان پرتکرار: {toPersianDigits(metrics.customers.repeatCustomers)} نفر
          </p>
        </div>
      </div>

      {/* Sales Chart Series Visualization (Connected to Granularity Selector) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">نمودار روند فروش و تعداد سفارش‌ها</h3>
            <p className="text-xs text-slate-500">
              مقایسه درآمد و حجم سفارش‌ها در بازه انتخاب‌شده
            </p>
          </div>
          <span className="text-xs font-bold text-[#A87D47] tabular-nums">
            میانگین ارزش هر سفارش: {formatToman(pnl.averageOrderValue)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 items-end pt-2">
          {chartSeries.map((pt) => {
            const pct = Math.max(6, Math.round((pt.revenue / maxChartRevenue) * 100));
            return (
              <div
                key={pt.label}
                className="flex flex-col items-center gap-1.5 bg-slate-50 border border-slate-100 rounded-xl p-2.5 text-center"
              >
                <span className="text-[10px] font-bold text-slate-600 tabular-nums truncate w-full">
                  {pt.revenue > 0 ? formatToman(pt.revenue) : '۰ تومان'}
                </span>
                <div className="w-full h-24 bg-slate-200/70 rounded-lg flex items-end overflow-hidden p-1">
                  <div
                    style={{ height: `${pt.revenue > 0 ? pct : 4}%` }}
                    className="w-full rounded-md bg-gradient-to-t from-[#0A1830] to-[#C99E67] transition-all"
                  />
                </div>
                <span className="text-[11px] font-extrabold text-slate-800">{pt.label}</span>
                <span className="text-[10px] text-slate-500 tabular-nums">
                  {toPersianDigits(pt.orders)} سفارش
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Expense Management + Comprehensive P&L */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 text-xs">
        {/* P&L Waterfall Card */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="pb-2 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#A87D47]" />
              <span>صورت سود و زیان جامع (P&amp;L)</span>
            </h3>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                pnl.netProfitLoss >= 0
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              {pnl.netProfitLoss >= 0 ? 'سودده' : 'زیان‌ده'}
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-600">جمع فروش ثبت‌شده (شامل مرجوعی)</span>
              <span className="font-bold tabular-nums">{formatToman(pnl.billedOrdersTotal)}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100">
              <span className="text-slate-600">کسر مبالغ مرجوعی و استرداد وجه</span>
              <span
                className={`font-bold tabular-nums ${
                  pnl.returnsAndRefunds > 0 ? 'text-rose-600' : 'text-slate-500'
                }`}
              >
                {pnl.returnsAndRefunds > 0 ? '-' : ''}
                {formatToman(pnl.returnsAndRefunds)}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200 font-extrabold text-slate-900">
              <span>درآمد شناسایی‌شده خالص فاکتورها</span>
              <span className="tabular-nums">{formatToman(pnl.recognizedRevenue)}</span>
            </div>

            <div className="pt-1 space-y-1.5 text-[11px] text-slate-600">
              <div className="flex justify-between">
                <span>تخفیف‌های اعمال‌شده در سبد خرید</span>
                <span className="tabular-nums">{formatToman(pnl.discountsGiven)}</span>
              </div>
              <div className="flex justify-between">
                <span>بهای خرید / تولید کالاهای فروخته‌شده</span>
                <span
                  className={`font-bold tabular-nums ${
                    pnl.orderBuyCogs > 0 ? 'text-rose-600' : 'text-slate-500'
                  }`}
                >
                  {pnl.orderBuyCogs > 0 ? '-' : ''}
                  {formatToman(pnl.orderBuyCogs)}
                </span>
              </div>
              {pnl.orderTaxAndFeeAllocated > 0 && (
                <div className="flex justify-between">
                  <span>درصد مالیات و کارمزد کالاهای فروخته‌شده</span>
                  <span className="font-bold tabular-nums text-rose-600">
                    -{formatToman(pnl.orderTaxAndFeeAllocated)}
                  </span>
                </div>
              )}
              {pnl.orderTargetProfitAllocated > 0 && (
                <div className="flex justify-between">
                  <span>سود واحد نهفته در قیمت فروش کالاها</span>
                  <span className="font-bold tabular-nums text-emerald-700">
                    +{formatToman(pnl.orderTargetProfitAllocated)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>بسته‌بندی، وسایل آماده‌سازی و ارسال سفارش‌ها</span>
                <span
                  className={`font-bold tabular-nums ${
                    pnl.orderPackagingAllocated +
                      pnl.orderPrepMaterialsAllocated +
                      pnl.orderShippingAllocated >
                    0
                      ? 'text-rose-600'
                      : 'text-slate-500'
                  }`}
                >
                  {pnl.orderPackagingAllocated +
                    pnl.orderPrepMaterialsAllocated +
                    pnl.orderShippingAllocated >
                  0
                    ? '-'
                    : ''}
                  {formatToman(
                    pnl.orderPackagingAllocated +
                      pnl.orderPrepMaterialsAllocated +
                      pnl.orderShippingAllocated
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span>هزینه‌های جانبی و تامین ثبت‌شده</span>
                <span
                  className={`font-bold tabular-nums ${
                    pnl.recordedExpensesTotal > 0 ? 'text-rose-600' : 'text-slate-500'
                  }`}
                >
                  {pnl.recordedExpensesTotal > 0 ? '-' : ''}
                  {formatToman(pnl.recordedExpensesTotal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>کارمزد درگاه‌های پرداخت شاپرک</span>
                <span
                  className={`font-bold tabular-nums ${
                    pnl.gatewayFees > 0 ? 'text-rose-600' : 'text-slate-500'
                  }`}
                >
                  {pnl.gatewayFees > 0 ? '-' : ''}
                  {formatToman(pnl.gatewayFees)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>مالیات محاسباتی (۵٪)</span>
                <span
                  className={`font-bold tabular-nums ${
                    pnl.estimatedTax > 0 ? 'text-rose-600' : 'text-slate-500'
                  }`}
                >
                  {pnl.estimatedTax > 0 ? '-' : ''}
                  {formatToman(pnl.estimatedTax)}
                </span>
              </div>
            </div>

            <div className="flex justify-between pt-3 border-t border-slate-200 text-sm font-extrabold">
              <span className="text-slate-900">سود / زیان خالص نهایی</span>
              <span
                className={`tabular-nums ${
                  pnl.netProfitLoss >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {formatSignedToman(pnl.netProfitLoss)}
              </span>
            </div>
          </div>

          {/* Category Breakdown */}
          <div className="pt-3 border-t border-slate-100 space-y-1.5">
            <p className="font-extrabold text-slate-800">تفکیک هزینه‌های ثبت‌شده بر اساس نوع</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {EXPENSE_CATEGORIES.map((cat) => (
                <div
                  key={cat}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100"
                >
                  <span className="text-slate-600 truncate">{EXPENSE_CATEGORY_LABELS[cat]}</span>
                  <span className="font-bold text-slate-900 tabular-nums shrink-0 mr-2">
                    {formatToman(pnl.expensesByCategory[cat])}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive Expense Manager */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                مدیریت هزینه‌های جانبی، خرید و آماده‌سازی محصول
              </h3>
              <p className="text-xs text-slate-500">
                ثبت هزینه ارسال، بسته‌بندی، خرید کالا، وسایل آماده‌سازی و همگام‌سازی لحظه‌ای با بخش مالی
              </p>
            </div>
            <select
              value={expenseCategoryFilter}
              onChange={(e) =>
                setExpenseCategoryFilter(e.target.value as 'all' | ExpenseCategory)
              }
              aria-label="فیلتر دسته‌بندی هزینه"
              className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              <option value="all">همه هزینه‌ها ({toPersianDigits(expenses.length)})</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {EXPENSE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          {onSaveExpenses && (
            <form
              onSubmit={handleAddExpense}
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
            >
              {expError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                  {expError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="rep-exp-title" className="block font-bold text-slate-700 mb-1">
                    عنوان هزینه / تراکنش *
                  </label>
                  <input
                    id="rep-exp-title"
                    type="text"
                    value={expTitle}
                    onChange={(e) => setExpTitle(e.target.value)}
                    placeholder="مثال: خرید ربان، اتیکت و کاور لباس"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                <div>
                  <label htmlFor="rep-exp-cat" className="block font-bold text-slate-700 mb-1">
                    دسته‌بندی هزینه
                  </label>
                  <select
                    id="rep-exp-cat"
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-bold"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {EXPENSE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="rep-exp-amount" className="block font-bold text-slate-700 mb-1">
                    مبلغ کل (تومان) *
                  </label>
                  <TomanInput
                    id="rep-exp-amount"
                    value={Number(expAmount) || 0}
                    onChangeValue={(num) => setExpAmount(num > 0 ? String(num) : '')}
                    allowZeroPlaceholder="350,000"
                    className="py-2 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                <div>
                  <label htmlFor="rep-exp-qty" className="block font-bold text-slate-700 mb-1">
                    تعداد / تیراژ (اختیاری)
                  </label>
                  <input
                    id="rep-exp-qty"
                    type="number"
                    dir="ltr"
                    min={1}
                    value={expQuantity}
                    onChange={(e) => handleUnitOrQtyChange(e.target.value, expUnitCost)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-left tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="rep-exp-unit" className="block font-bold text-slate-700 mb-1">
                    هزینه هر واحد (محاسبه خودکار کل)
                  </label>
                  <TomanInput
                    id="rep-exp-unit"
                    value={Number(expUnitCost) || 0}
                    onChangeValue={(num) =>
                      handleUnitOrQtyChange(expQuantity, num > 0 ? String(num) : '')
                    }
                    allowZeroPlaceholder="25,000"
                    className="py-2 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                <div>
                  <label htmlFor="rep-exp-note" className="block font-bold text-slate-700 mb-1">
                    یادداشت / مرجع فاکتور
                  </label>
                  <input
                    id="rep-exp-note"
                    type="text"
                    value={expNote}
                    onChange={(e) => setExpNote(e.target.value)}
                    placeholder="شماره قبض یا توضیحات..."
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={expRecurring}
                    onChange={(e) => setExpRecurring(e.target.checked)}
                  />
                  <span>هزینه ثابت ماهانه (لحاظ در پیش‌بینی مالی آینده)</span>
                </label>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A1830] hover:bg-[#14294A] text-white font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[#C99E67]" />
                  <span>ثبت در دفتر هزینه‌ها</span>
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2 max-h-80 overflow-y-auto">
            {filteredExpenses.length === 0 ? (
              <p className="text-slate-500 text-center py-6">
                هزینه‌ای در این دسته‌بندی ثبت نشده است.
              </p>
            ) : (
              filteredExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900">{exp.title}</span>
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700">
                        {EXPENSE_CATEGORY_LABELS[exp.category] || exp.category}
                      </span>
                      {exp.isRecurring && (
                        <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-800">
                          ثابت ماهانه
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      تاریخ: {exp.date}
                      {exp.quantity && exp.unitCost
                        ? ` · ${toPersianDigits(exp.quantity)} عدد × ${formatToman(exp.unitCost)}`
                        : ''}
                      {exp.note ? ` · ${exp.note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-extrabold text-rose-700 tabular-nums">
                      -{formatToman(exp.amount)}
                    </span>
                    {onSaveExpenses && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteExpense(exp)}
                        aria-label={`حذف هزینه ${exp.title}`}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Product True Cost Price Calculator + Category Ladder */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#A87D47]" />
              <span>قیمت‌گذاری، تحلیل فروش و قیمت تمام‌شده محصولات به تفکیک دسته‌بندی</span>
            </h3>
            <p className="text-xs text-slate-500">
              انتخاب نردبانی گروه و زیرعنوان محصول (پوشاک زنانه، پوشاک مردانه، اکسسوری و...) + مرتب‌سازی و ویرایش هم‌زمان قیمت فروش و هزینه تمام‌شده
            </p>
          </div>
          {onUpdateProducts && (
            <button
              type="button"
              disabled={!hasDirtyProductCosts}
              onClick={() => void handleSaveProductCosts()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A1830] hover:bg-[#14294A] disabled:opacity-45 text-white font-bold cursor-pointer disabled:cursor-not-allowed"
            >
              <Save className="w-3.5 h-3.5 text-[#C99E67]" />
              <span>ذخیره تغییرات قیمت تمام‌شده</span>
            </button>
          )}
        </div>

        {/* Cascading Category Ladder Box (کادر نردبانی انتخاب دسته و زیرعنوان) */}
        <div
          data-testid="reports-category-ladder"
          className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-extrabold text-[#142542]">
              کادر نردبانی انتخاب عنوان و دسته‌بندی محصولات
            </span>
            <div className="flex items-center gap-2">
              <select
                aria-label="مرتب‌سازی محصولات"
                value={productSortMode}
                onChange={(e) =>
                  setProductSortMode(
                    e.target.value as 'category' | 'sales_desc' | 'price_desc' | 'price_asc'
                  )
                }
                className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] font-bold text-slate-700"
              >
                <option value="category">مرتب‌سازی بر اساس زیرعنوان دسته</option>
                <option value="sales_desc">پرفروش‌ترین محصولات</option>
                <option value="price_desc">گران‌ترین قیمت فروش</option>
                <option value="price_asc">ارزان‌ترین قیمت فروش</option>
              </select>
            </div>
          </div>

          {/* Step 1: Main Categories */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold text-slate-500">
              پله ۱ — انتخاب گروه اصلی محصول:
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                data-testid="ladder-main-all"
                onClick={() => {
                  setSelectedMainCategory('all');
                  setSelectedSubCategory('all');
                }}
                className={`px-3 py-1.5 rounded-xl font-bold border transition cursor-pointer ${
                  selectedMainCategory === 'all'
                    ? 'bg-[#0A1830] text-[#F5DFB5] border-[#0A1830]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                همه گروه‌ها ({toPersianDigits(products.length)})
              </button>
              {categoryLadderData.ladderOptions.map((catOpt) => {
                const active = selectedMainCategory === catOpt.slug;
                return (
                  <button
                    key={catOpt.slug}
                    type="button"
                    data-testid={`ladder-main-${catOpt.slug}`}
                    onClick={() => {
                      setSelectedMainCategory(catOpt.slug);
                      setSelectedSubCategory('all');
                    }}
                    className={`px-3 py-1.5 rounded-xl font-bold border transition cursor-pointer ${
                      active
                        ? 'bg-[#0A1830] text-[#F5DFB5] border-[#0A1830]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {catOpt.name} ({toPersianDigits(catOpt.count)})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Subcategories for selected Main Category */}
          {activeMainLadderOption && activeMainLadderOption.subcategories.length > 0 && (
            <div className="pt-2 border-t border-slate-200/80 pr-4 border-r-2 border-r-[#C99E67] space-y-1.5">
              <span className="block text-[11px] font-bold text-[#A87D47]">
                پله ۲ — زیرعنوان‌های «{activeMainLadderOption.name}»:
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-testid="ladder-sub-all"
                  onClick={() => setSelectedSubCategory('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    selectedSubCategory === 'all'
                      ? 'bg-[#C99E67] text-[#0A1830] border-[#C99E67]'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  همه زیرعنوان‌ها ({toPersianDigits(activeMainLadderOption.count)})
                </button>
                {activeMainLadderOption.subcategories.map((sub) => (
                  <button
                    key={sub.slug}
                    type="button"
                    data-testid={`ladder-sub-${sub.slug}`}
                    onClick={() => setSelectedSubCategory(sub.slug)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      selectedSubCategory === sub.slug
                        ? 'bg-[#C99E67] text-[#0A1830] border-[#C99E67]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {sub.name} ({toPersianDigits(sub.count)})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse min-w-[960px] text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 px-1.5">محصول و فروش</th>
                <th className="py-2 px-1.5">قیمت فروش</th>
                <th className="py-2 px-1.5">خرید پایه</th>
                <th className="py-2 px-1.5">سود (٪)</th>
                <th className="py-2 px-1.5">بسته‌بندی</th>
                <th className="py-2 px-1.5">آماده‌سازی</th>
                <th className="py-2 px-1.5">ارسال</th>
                <th className="py-2 px-1.5">مالیات/کارمزد (٪)</th>
                <th className="py-2 px-1.5">نهایی خرید</th>
                <th className="py-2 px-1.5">تمام‌شده کل</th>
                <th className="py-2 px-1.5">سود هر واحد</th>
                <th className="py-2 px-1.5">حاشیه سود</th>
              </tr>
            </thead>
            <tbody>
              {categoryLadderData.groups.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-8 text-center text-slate-400">
                    محصولی در این دسته‌بندی یافت نشد.
                  </td>
                </tr>
              ) : (
                categoryLadderData.groups.map((grp) => {
                  const sortedGroupProducts = [...grp.products].sort((a, b) => {
                    if (productSortMode === 'sales_desc') {
                      return (b.salesCount || 0) - (a.salesCount || 0);
                    }
                    if (productSortMode === 'price_desc') {
                      return (b.price || 0) - (a.price || 0);
                    }
                    if (productSortMode === 'price_asc') {
                      return (a.price || 0) - (b.price || 0);
                    }
                    return (a.subcategoryId || '').localeCompare(b.subcategoryId || '', 'fa');
                  });

                  return (
                    <React.Fragment key={grp.categoryKey}>
                      <tr
                        data-testid={`pricing-category-group-${grp.categoryKey}`}
                        className="bg-[#0A1830]/6 border-y border-[#C99E67]/35"
                      >
                        <td colSpan={12} className="py-2 px-2.5 font-extrabold text-[#142542]">
                          <span>{grp.categoryTitle}</span>
                          <span className="mr-2 text-[10px] font-bold text-[#A87D47] tabular-nums">
                            ({toPersianDigits(sortedGroupProducts.length)} محصول)
                          </span>
                        </td>
                      </tr>
                      {sortedGroupProducts.map((product) => {
                        const entry = unitCostRowById.get(product.id);
                        if (!entry) return null;
                        const { row } = entry;
                        const draft = getProductDraft(product);
                        const isDirty = Boolean(costDrafts[product.id]);
                        return (
                          <tr
                            key={product.id}
                            className={`border-b border-slate-100 ${isDirty ? 'bg-amber-50/40' : ''}`}
                          >
                            <td className="py-2 px-1.5 max-w-[140px]">
                              <span className="block font-bold text-slate-900 truncate">
                                {product.name}
                              </span>
                              <span className="block text-[10px] text-slate-500 tabular-nums truncate">
                                {(() => {
                                  if (!product.subcategoryId) return '';
                                  const subMatch = categories.find(
                                    (c) => c.id === product.subcategoryId || c.slug === product.subcategoryId
                                  );
                                  return `${subMatch?.name || product.subcategoryId} · `;
                                })()}
                                فروش: {toPersianDigits(product.salesCount || 0)}
                              </span>
                            </td>
                            <td className="py-2 px-0.5 whitespace-nowrap">
                              <div className="w-[96px] space-y-0.5">
                                <TomanInput
                                  aria-label={`قیمت فروش ${product.name}`}
                                  value={
                                    draft.manualPriceLocked
                                      ? Number(draft.sellingPrice) || 0
                                      : row.sellingPrice
                                  }
                                  onChangeValue={(num) =>
                                    handleChangeProductCost(product, 'sellingPrice', String(num))
                                  }
                                  unitLabel=""
                                  className={`!pl-1 !pr-1 py-1 rounded-lg border font-bold text-[11px] ${
                                    draft.manualPriceLocked
                                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                                      : 'bg-emerald-50/60 border-emerald-200 text-slate-900'
                                  }`}
                                />
                                {draft.manualPriceLocked && row.totalUnitCost > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => handleResetAutoSellingPrice(product)}
                                    className="text-[9px] font-bold text-emerald-700 hover:underline cursor-pointer block"
                                  >
                                    بازگشت به خودکار
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-0.5">
                              <div className="w-[84px]">
                                <TomanInput
                                  aria-label={`قیمت خرید ${product.name}`}
                                  value={Number(draft.buyCostPrice) || 0}
                                  onChangeValue={(num) =>
                                    handleChangeProductCost(product, 'buyCostPrice', String(num))
                                  }
                                  unitLabel=""
                                  className="!pl-1 !pr-1 py-1 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-[11px]"
                                />
                              </div>
                            </td>
                            <td className="py-2 px-0.5">
                              <input
                                type="number"
                                min={0}
                                max={500}
                                step="0.5"
                                dir="ltr"
                                aria-label={`درصد سود ${product.name}`}
                                value={draft.targetProfitPercent}
                                onChange={(e) =>
                                  handleChangeProductCost(product, 'targetProfitPercent', e.target.value)
                                }
                                className="w-11 px-1 py-1 rounded-lg bg-slate-50 border border-slate-200 text-center font-semibold tabular-nums text-[11px]"
                              />
                            </td>
                            <td className="py-2 px-0.5">
                              <div className="w-[68px]">
                                <TomanInput
                                  aria-label={`هزینه بسته‌بندی ${product.name}`}
                                  value={Number(draft.packagingCost) || 0}
                                  onChangeValue={(num) =>
                                    handleChangeProductCost(product, 'packagingCost', String(num))
                                  }
                                  unitLabel=""
                                  className="!pl-1 !pr-1 py-1 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-[11px]"
                                />
                              </div>
                            </td>
                            <td className="py-2 px-0.5">
                              <div className="w-[68px]">
                                <TomanInput
                                  aria-label={`وسایل آماده‌سازی ${product.name}`}
                                  value={Number(draft.prepMaterialsCost) || 0}
                                  onChangeValue={(num) =>
                                    handleChangeProductCost(product, 'prepMaterialsCost', String(num))
                                  }
                                  unitLabel=""
                                  className="!pl-1 !pr-1 py-1 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-[11px]"
                                />
                              </div>
                            </td>
                            <td className="py-2 px-0.5">
                              <div className="w-[68px]">
                                <TomanInput
                                  aria-label={`سهم ارسال ${product.name}`}
                                  value={Number(draft.shippingAllocation) || 0}
                                  onChangeValue={(num) =>
                                    handleChangeProductCost(product, 'shippingAllocation', String(num))
                                  }
                                  unitLabel=""
                                  className="!pl-1 !pr-1 py-1 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-[11px]"
                                />
                              </div>
                            </td>
                            <td className="py-2 px-0.5">
                              <div className="space-y-0.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  step="0.5"
                                  dir="ltr"
                                  aria-label={`درصد مالیات و کارمزد ${product.name}`}
                                  value={draft.taxAndFeePercent}
                                  onChange={(e) =>
                                    handleChangeProductCost(product, 'taxAndFeePercent', e.target.value)
                                  }
                                  className="w-11 px-1 py-1 rounded-lg bg-slate-50 border border-slate-200 text-center font-semibold tabular-nums text-[11px]"
                                />
                                <span className="block text-[10px] text-slate-600 tabular-nums whitespace-nowrap">
                                  {formatToman(row.taxAndFeeCost)}
                                </span>
                              </div>
                            </td>
                            <td className="py-2 px-1 tabular-nums whitespace-nowrap">
                              <span className="font-extrabold text-[#0A1830] block">
                                {formatToman(row.finalPayablePurchasePrice)}
                              </span>
                              <span className="text-[10px] text-slate-500 block">
                                پایه+مالیات+سود
                              </span>
                            </td>
                            <td className="py-2 px-1 tabular-nums whitespace-nowrap">
                              <span className="font-extrabold text-slate-900 block">
                                {formatToman(row.totalUnitCost)}
                              </span>
                              <span className="text-[10px] text-slate-500 block">
                                +{formatToman(row.operationalExtrasCost)} جانبی
                              </span>
                            </td>
                            <td className="py-2 px-1 tabular-nums whitespace-nowrap">
                              <span
                                className={`font-extrabold block ${
                                  row.unitProfit > 0 ? 'text-emerald-700' : 'text-slate-700'
                                }`}
                              >
                                {formatToman(row.unitProfit)}
                              </span>
                              <span className="text-[10px] text-slate-500 block">
                                {toPersianDigits(row.targetProfitPercent)}٪×پایه
                              </span>
                            </td>
                            <td className="py-2 px-1 tabular-nums">
                              <span
                                className={`font-bold block ${
                                  row.marginPercent >= 25
                                    ? 'text-emerald-700'
                                    : row.marginPercent >= 10
                                      ? 'text-amber-700'
                                      : 'text-slate-700'
                                }`}
                              >
                                {toPersianDigits(row.marginPercent)}٪
                              </span>
                              <span
                                className={`text-[10px] block ${
                                  row.sellingPrice === row.totalUnitCost
                                    ? 'text-emerald-700 font-semibold'
                                    : 'text-slate-500'
                                }`}
                              >
                                {row.sellingPrice === row.totalUnitCost
                                  ? 'برابر قیمت فروش'
                                  : formatSignedToman(row.sellingPrice - row.totalUnitCost)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Financial Forecasting Section (پیش‌بینی مالی آینده پیش رو) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <LineChart className="w-4 h-4 text-[#A87D47]" />
              <span>پیش‌بینی مالی و آینده‌نگری نقدینگی پیش رو</span>
            </h3>
            <p className="text-xs text-slate-500">
              برآورد درآمد، بهای تمام‌شده، هزینه‌های ثابت و متغیر و نقطه سربه‌سر ماهانه بر اساس داده‌های واقعی فروشگاه
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={forecastScenario}
              onChange={(e) => setForecastScenario(e.target.value as ForecastScenario)}
              aria-label="سناریوی پیش‌بینی مالی"
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              {(Object.keys(SCENARIO_LABELS) as ForecastScenario[]).map((sc) => (
                <option key={sc} value={sc}>
                  {SCENARIO_LABELS[sc]}
                </option>
              ))}
            </select>
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {([1, 3, 6] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setForecastHorizon(h)}
                  className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition ${
                    forecastHorizon === h
                      ? 'bg-[#0A1830] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {toPersianDigits(h)} ماه آینده
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Forecast Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <span className="text-slate-500 font-bold">فروش پیش‌بینی‌شده ({toPersianDigits(forecastHorizon)} ماه)</span>
            <p className="text-base font-extrabold text-slate-900 tabular-nums">
              {formatToman(forecast.totalProjectedRevenue)}
            </p>
            <span className="text-[11px] text-slate-500 tabular-nums">
              نرخ رشد ماهانه: {toPersianDigits(forecast.monthlyGrowthRatePercent)}٪
            </span>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <span className="text-slate-500 font-bold">هزینه و بهای تمام‌شده پیش‌بینی‌شده</span>
            <p className="text-base font-extrabold text-rose-700 tabular-nums">
              {formatToman(forecast.totalProjectedCosts)}
            </p>
            <span className="text-[11px] text-slate-500">شامل کالا، بسته‌بندی، ارسال و ثابت</span>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <span className="text-slate-500 font-bold">سود / زیان خالص پیش‌بینی‌شده</span>
            <p
              className={`text-base font-extrabold tabular-nums ${
                forecast.totalProjectedNetProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {formatSignedToman(forecast.totalProjectedNetProfit)}
            </p>
            <span className="text-[11px] text-slate-500 tabular-nums">
              حاشیه سود مورد انتظار: {toPersianDigits(forecast.projectedMarginPercent)}٪
            </span>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <span className="text-slate-500 font-bold">نقطه سربه‌سر ماهانه (Break-Even)</span>
            <p className="text-base font-extrabold text-[#0A1830] tabular-nums">
              {toPersianDigits(forecast.monthlyBreakEvenOrders)} سفارش در ماه
            </p>
            <span
              className={`text-[11px] font-bold ${
                forecast.riskLevel === 'healthy'
                  ? 'text-emerald-700'
                  : forecast.riskLevel === 'tight'
                    ? 'text-amber-700'
                    : 'text-rose-700'
              }`}
            >
              {forecast.riskLevel === 'healthy'
                ? 'وضعیت پیش‌رو: سودآور و پایدار'
                : forecast.riskLevel === 'tight'
                  ? 'وضعیت پیش‌رو: حاشیه سود شکننده'
                  : 'هشدار پیش‌رو: ریسک زیان ماهانه'}
            </span>
          </div>
        </div>

        {/* Monthly Projection Visual Bars + Table */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-2.5">
            <p className="font-extrabold text-slate-800">مقایسه بصری درآمد و هزینه در افق انتخابی</p>
            {forecast.months.map((m) => {
              const revW = Math.max(4, Math.round((m.projectedRevenue / maxForecastRevenue) * 100));
              const costW = Math.max(4, Math.round((m.projectedTotalCosts / maxForecastRevenue) * 100));
              return (
                <div key={m.monthIndex} className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                  <div className="flex justify-between font-bold text-slate-800">
                    <span>{m.label}</span>
                    <span
                      className={`tabular-nums ${
                        m.projectedNetProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatSignedToman(m.projectedNetProfit)}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        style={{ width: `${m.projectedRevenue > 0 ? revW : 0}%` }}
                        className="h-full bg-[#0A1830] rounded-full"
                      />
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        style={{ width: `${m.projectedTotalCosts > 0 ? costW : 0}%` }}
                        className="h-full bg-[#C99E67] rounded-full"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="flex items-center gap-4 text-[11px] text-slate-500 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0A1830]" /> درآمد پیش‌بینی‌شده
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C99E67]" /> کل هزینه‌ها
              </span>
            </div>
          </div>

          <div className="lg:col-span-7 overflow-x-auto">
            <table className="w-full text-right border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 px-2">دوره</th>
                  <th className="py-2 px-2">فروش پیش‌بینی</th>
                  <th className="py-2 px-2">بهای کالا</th>
                  <th className="py-2 px-2">جانبی و ثابت</th>
                  <th className="py-2 px-2">سود/زیان خالص</th>
                  <th className="py-2 px-2">جریان نقد تجمعی</th>
                </tr>
              </thead>
              <tbody>
                {forecast.months.map((m) => (
                  <tr key={m.monthIndex} className="border-b border-slate-100 tabular-nums">
                    <td className="py-2 px-2 font-bold text-slate-800">{m.label}</td>
                    <td className="py-2 px-2 font-bold">{formatToman(m.projectedRevenue)}</td>
                    <td className="py-2 px-2 text-slate-600">{formatToman(m.projectedDirectCogs)}</td>
                    <td className="py-2 px-2 text-slate-600">
                      {formatToman(
                        m.projectedVariableAncillary +
                          m.projectedFixedExpenses +
                          m.projectedGatewayAndTax
                      )}
                    </td>
                    <td
                      className={`py-2 px-2 font-extrabold ${
                        m.projectedNetProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatSignedToman(m.projectedNetProfit)}
                    </td>
                    <td
                      className={`py-2 px-2 font-extrabold ${
                        m.cumulativeCashflow >= 0 ? 'text-[#0A1830]' : 'text-rose-700'
                      }`}
                    >
                      {formatSignedToman(m.cumulativeCashflow)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Bestselling vs Least Selling (Top 20 & Category Filtered) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-slate-900">
              پرفروش‌ترین محصولات {activeMainLadderOption ? `(${activeMainLadderOption.name})` : '(لیست ۲۰ تایی)'}
            </h3>
            <span className="text-[11px] font-bold text-slate-500 tabular-nums">
              {toPersianDigits(productRanking.bestSelling.length)} مورد
            </span>
          </div>
          {productRanking.bestSelling.length === 0 ? (
            <p className="text-slate-500 py-3">محصولی برای رتبه‌بندی در این دسته وجود ندارد.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {productRanking.bestSelling.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between py-2 gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-slate-800 block truncate">
                      {toPersianDigits(idx + 1)}. {item.name}
                    </span>
                    <span className="text-[10px] text-[#A87D47] font-semibold">
                      {item.categoryLabel}
                    </span>
                  </div>
                  <span className="tabular-nums text-emerald-700 font-bold shrink-0">
                    {toPersianDigits(item.qty)} فروش · {formatToman(item.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-slate-900">
              کم‌فروش‌ترین محصولات {activeMainLadderOption ? `(${activeMainLadderOption.name})` : '(لیست ۲۰ تایی)'}
            </h3>
            <span className="text-[11px] font-bold text-slate-500 tabular-nums">
              {toPersianDigits(productRanking.leastSelling.length)} مورد
            </span>
          </div>
          {productRanking.leastSelling.length === 0 ? (
            <p className="text-slate-500 py-3">محصولی برای رتبه‌بندی در این دسته وجود ندارد.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {productRanking.leastSelling.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between py-2 gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-slate-800 block truncate">
                      {toPersianDigits(idx + 1)}. {item.name}
                    </span>
                    <span className="text-[10px] text-[#A87D47] font-semibold">
                      {item.categoryLabel}
                    </span>
                  </div>
                  <span className="tabular-nums text-slate-600 font-bold shrink-0">
                    {toPersianDigits(item.qty)} فروش
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Categories, Coupons, Payment Methods, Repeat Customers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">فروش بر اساس دسته‌بندی و روش پرداخت</h3>
          <div className="space-y-2">
            {categorySales.length === 0 ? (
              <p className="text-slate-500 py-2">هنوز فروشی برای تفکیک دسته‌بندی ثبت نشده است.</p>
            ) : (
              categorySales.map((cs) => (
                <div key={cs.category} className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="font-bold">{cs.category}</span>
                  <span className="font-extrabold tabular-nums">{formatToman(cs.total)}</span>
                </div>
              ))
            )}
          </div>
          <h4 className="font-extrabold text-slate-900 pt-2">روش‌های پرداخت استفاده‌شده</h4>
          <div className="space-y-2">
            {paymentMethodStats.length === 0 ? (
              <p className="text-slate-500 py-2">تراکنشی از درگاه‌ها ثبت نشده است.</p>
            ) : (
              paymentMethodStats.map((pm) => (
                <div key={pm.method} className="flex justify-between py-1.5 border-b border-slate-100">
                  <span>{pm.method}</span>
                  <span className="font-bold tabular-nums">
                    {toPersianDigits(pm.count)} سفارش · {formatToman(pm.total)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">عملکرد کدهای تخفیف و مشتریان پرتکرار</h3>
          <div className="space-y-2">
            {coupons.length === 0 ? (
              <p className="text-slate-500 py-2">کد تخفیفی تعریف نشده است.</p>
            ) : (
              coupons.map((c) => (
                <div key={c.id} className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="font-bold" dir="ltr">
                    {c.code}
                  </span>
                  <span className="tabular-nums">
                    {toPersianDigits(c.usedCount)} بار استفاده · {formatToman(c.totalDiscountGiven)}
                  </span>
                </div>
              ))
            )}
          </div>
          <h4 className="font-extrabold text-slate-900 pt-2">رتبه‌بندی مشتریان خریدار</h4>
          <div className="space-y-2">
            {repeatCustomers.length === 0 ? (
              <p className="text-slate-500 py-2">هنوز خریدی از سوی مشتریان ثبت نشده است.</p>
            ) : (
              repeatCustomers.map((rc) => (
                <div key={rc.name} className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="font-bold">{rc.name}</span>
                  <span className="tabular-nums">
                    {toPersianDigits(rc.count)} سفارش · {formatToman(rc.total)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
