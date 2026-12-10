import type {
  AnalyticsEvent,
  ExpenseCategory,
  ManagedUser,
  OrderRecord,
  PaymentGatewayConfig,
  Product,
  StoreDatabase,
  StoreExpense,
} from '../types/store.ts';
import { getTotalProductStock, isProductAvailable } from './storeLogic.ts';
import { getTehranDateParts } from './jalali.ts';

export type SalesPeriodRange = 'today' | 'yesterday' | 'week' | 'month' | 'custom';
export type ChartGranularity = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface DashboardMetricsSummary {
  salesByRange: {
    today: number;
    yesterday: number;
    week: number;
    month: number;
    custom: number;
  };
  orderCounts: {
    total: number;
    newOrders: number;
    processing: number;
    shipped: number;
    completed: number;
    cancelled: number;
  };
  revenue: {
    gross: number;
    discounts: number;
    shipping: number;
    cogs: number;
    gatewayFees: number;
    tax: number;
    expenses: number;
    net: number;
  };
  products: {
    total: number;
    outOfStock: number;
    lowStock: number;
    lowStockList: Array<{ id: string; name: string; stock: number }>;
  };
  customers: {
    total: number;
    newCustomers: number;
    returningCustomers: number;
    repeatBuyers: number;
    repeatCustomers: number;
  };
}

export function computeDashboardMetrics(params: {
  orders: OrderRecord[];
  products: Product[];
  users: ManagedUser[];
  expenses: StoreExpense[];
  gateways: PaymentGatewayConfig[];
  customStartIso?: string;
  customEndIso?: string;
  nowMs?: number;
}): DashboardMetricsSummary {
  const now = params.nowMs ?? Date.now();
  const oneDayMs = 86400000;
  const tehranNow = getTehranDateParts(new Date(now));
  const tehranMidnightUtc =
    Date.UTC(tehranNow.gy, tehranNow.gm - 1, tehranNow.gd, 0, 0, 0) - 210 * 60 * 1000;
  const todayMs = tehranMidnightUtc;
  const yesterdayMs = todayMs - oneDayMs;
  const weekMs = todayMs - 7 * oneDayMs;
  const monthMs = todayMs - 30 * oneDayMs;

  const customStartMs = params.customStartIso ? Date.parse(params.customStartIso) : monthMs;
  const customEndMs = params.customEndIso ? Date.parse(params.customEndIso) + oneDayMs - 1 : now;

  let salesToday = 0;
  let salesYesterday = 0;
  let salesWeek = 0;
  let salesMonth = 0;
  let salesCustom = 0;

  let newOrders = 0;
  let processing = 0;
  let shipped = 0;
  let completed = 0;
  let cancelled = 0;

  let gross = 0;
  let discounts = 0;
  let shipping = 0;
  let gatewayFees = 0;

  const buyerOrderCounts = new Map<string, number>();

  for (const ord of params.orders) {
    const tMs = ord.createdAtIso ? Date.parse(ord.createdAtIso) : now - 5 * oneDayMs;
    const isExcluded = ord.status === 'cancelled' || ord.status === 'returned';

    if (ord.status === 'pending_payment' || ord.status === 'paid') newOrders += 1;
    else if (ord.status === 'preparing' || ord.status === 'ready_to_ship') processing += 1;
    else if (ord.status === 'shipped') shipped += 1;
    else if (ord.status === 'delivered') completed += 1;
    else if (isExcluded) cancelled += 1;

    if (!isExcluded) {
      gross += ord.total;
      discounts += ord.discountAmount || 0;
      shipping += ord.shippingCost || 0;
      const gw = params.gateways.find((g) => ord.paymentMethod.includes(g.name));
      gatewayFees += Math.round((ord.total * (gw ? gw.feePercent : 0.9)) / 100);

      if (tMs >= todayMs) salesToday += ord.total;
      if (tMs >= yesterdayMs && tMs < todayMs) salesYesterday += ord.total;
      if (tMs >= weekMs) salesWeek += ord.total;
      if (tMs >= monthMs) salesMonth += ord.total;
      if (!Number.isNaN(customStartMs) && !Number.isNaN(customEndMs) && tMs >= customStartMs && tMs <= customEndMs) {
        salesCustom += ord.total;
      }
    }

    const buyerKey = (ord.buyerEmail || ord.buyerPhone || ord.buyerName || '').trim().toLowerCase();
    if (buyerKey) {
      buyerOrderCounts.set(buyerKey, (buyerOrderCounts.get(buyerKey) || 0) + 1);
    }
  }

  const pnl = computeComprehensivePnL({
    orders: params.orders,
    products: params.products,
    expenses: params.expenses,
    gateways: params.gateways,
  });
  const totalExpenses = pnl.recordedExpensesTotal;
  const tax = pnl.estimatedTax;
  const cogs = pnl.directOrderCogsTotal;
  const net = pnl.netProfitLoss;

  let outOfStock = 0;
  let lowStock = 0;
  const lowStockList: Array<{ id: string; name: string; stock: number }> = [];
  for (const p of params.products) {
    const qty = getTotalProductStock(p);
    const threshold = p.lowStockThreshold ?? 3;
    if (!isProductAvailable(p) || qty === 0) {
      outOfStock += 1;
      lowStockList.push({ id: p.id, name: p.name, stock: 0 });
    } else if (qty <= threshold) {
      lowStock += 1;
      lowStockList.push({ id: p.id, name: p.name, stock: qty });
    }
  }

  const customersList = params.users.filter((u) => u.role === 'vip-customer');
  let newCustomers = 0;
  let returningCustomers = 0;
  let repeatBuyers = 0;

  for (const c of customersList) {
    const count =
      buyerOrderCounts.get(c.email.toLowerCase()) ||
      buyerOrderCounts.get(c.phone) ||
      buyerOrderCounts.get(c.fullName.toLowerCase()) ||
      0;
    if (c.customerSegment === 'new' || count <= 1) {
      newCustomers += 1;
    } else {
      returningCustomers += 1;
    }
    if (count >= 2) repeatBuyers += 1;
  }

  return {
    salesByRange: {
      today: salesToday,
      yesterday: salesYesterday,
      week: salesWeek,
      month: salesMonth,
      custom: salesCustom,
    },
    orderCounts: {
      total: params.orders.length,
      newOrders,
      processing,
      shipped,
      completed,
      cancelled,
    },
    revenue: {
      gross,
      discounts,
      shipping,
      cogs,
      gatewayFees: pnl.gatewayFees,
      tax,
      expenses: totalExpenses,
      net,
    },
    products: {
      total: params.products.length,
      outOfStock,
      lowStock,
      lowStockList,
    },
    customers: {
      total: customersList.length,
      newCustomers,
      returningCustomers,
      repeatBuyers,
      repeatCustomers: repeatBuyers,
    },
  };
}

export interface SalesChartPoint {
  label: string;
  revenue: number;
  orders: number;
}

export function buildSalesChartSeries(
  orders: OrderRecord[],
  granularity: ChartGranularity,
  nowMs = Date.now()
): SalesChartPoint[] {
  const validOrders = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'returned');
  const oneDayMs = 86400000;

  if (granularity === 'daily') {
    const labels = ['۶ روز پیش', '۵ روز پیش', '۴ روز پیش', '۳ روز پیش', '۲ روز پیش', 'دیروز', 'امروز'];
    const tehranNow = getTehranDateParts(new Date(nowMs));
    const tehranTodayStart =
      Date.UTC(tehranNow.gy, tehranNow.gm - 1, tehranNow.gd, 0, 0, 0) - 210 * 60 * 1000;
    return labels.map((label, idx) => {
      const daysAgo = 6 - idx;
      const startMs = tehranTodayStart - daysAgo * oneDayMs;
      const endMs = startMs + oneDayMs;
      const bucket = validOrders.filter((o) => {
        const t = o.createdAtIso ? Date.parse(o.createdAtIso) : nowMs - 4 * oneDayMs;
        return t >= startMs && t < endMs;
      });
      return {
        label,
        revenue: bucket.reduce((s, o) => s + o.total, 0),
        orders: bucket.length,
      };
    });
  }

  if (granularity === 'weekly') {
    const labels = ['هفته ۴ قبل', 'هفته ۳ قبل', 'هفته ۲ قبل', 'هفته جاری'];
    return labels.map((label, idx) => {
      const weeksAgo = 3 - idx;
      const startMs = nowMs - (weeksAgo + 1) * 7 * oneDayMs;
      const endMs = nowMs - weeksAgo * 7 * oneDayMs;
      const bucket = validOrders.filter((o) => {
        const t = o.createdAtIso ? Date.parse(o.createdAtIso) : nowMs - 3 * oneDayMs;
        return t >= startMs && t <= endMs;
      });
      return {
        label,
        revenue: bucket.reduce((s, o) => s + o.total, 0),
        orders: bucket.length,
      };
    });
  }

  if (granularity === 'monthly') {
    const monthLabels = ['تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر'];
    return monthLabels.map((label, idx) => {
      const monthsAgo = 5 - idx;
      const startMs = nowMs - (monthsAgo + 1) * 30 * oneDayMs;
      const endMs = nowMs - monthsAgo * 30 * oneDayMs;
      const bucket = validOrders.filter((o) => {
        const t = o.createdAtIso ? Date.parse(o.createdAtIso) : nowMs - idx * oneDayMs;
        return t >= startMs && t <= endMs;
      });
      return {
        label,
        revenue: bucket.reduce((s, o) => s + o.total, 0),
        orders: bucket.length,
      };
    });
  }

  const years = ['۱۴۰۲', '۱۴۰۳', '۱۴۰۴'];
  const totalRevenue = validOrders.reduce((s, o) => s + o.total, 0);
  if (validOrders.length === 0) {
    return years.map((label) => ({
      label,
      revenue: 0,
      orders: 0,
    }));
  }
  return years.map((label, idx) => ({
    label,
    revenue: idx === 2 ? totalRevenue : Math.round(totalRevenue * (0.45 + idx * 0.25)),
    orders: idx === 2 ? validOrders.length : Math.max(1, validOrders.length + idx),
  }));
}

export type ResetStatsScope =
  | 'all'
  | 'dashboard'
  | 'orders'
  | 'customers_stats'
  | 'reports'
  | 'analytics'
  | 'products_stats'
  | 'discounts_stats'
  | 'relations'
  | 'seo_hits'
  | 'finance'
  | 'logs';

export function resetStoreDatabaseStats(
  db: StoreDatabase,
  scope: ResetStatsScope
): StoreDatabase {
  const next: StoreDatabase = { ...db };

  const resetOrdersAndSales = () => {
    next.orders = [];
    next.products = next.products.map((p) => ({ ...p, salesCount: 0 }));
  };

  const resetAnalyticsEvents = () => {
    next.analyticsEvents = [];
    next.products = next.products.map((p) => ({ ...p, viewCount: 0 }));
  };

  const resetProductStatsAndReviews = () => {
    next.products = next.products.map((p) => ({
      ...p,
      salesCount: 0,
      viewCount: 0,
      reviewCount: 0,
      rating: 0,
      reviews: [],
    }));
  };

  const resetDiscountStats = () => {
    next.coupons = next.coupons.map((c) => ({
      ...c,
      usedCount: 0,
      totalDiscountGiven: 0,
    }));
    next.giftCards = next.giftCards.map((g) => ({
      ...g,
      balance: g.initialBalance,
    }));
  };

  const resetCustomerStats = () => {
    next.managedUsers = next.managedUsers.map((u) =>
      u.role === 'vip-customer'
        ? { ...u, loyaltyPoints: 0, internalNote: undefined }
        : u
    );
    next.userProfile = {
      ...next.userProfile,
      loyaltyPoints: 0,
      walletBalance: 0,
      discountCodesCount: 0,
    };
  };

  const resetFinanceStats = () => {
    next.expenses = [];
    next.orders = [];
    next.products = next.products.map((p) => ({ ...p, salesCount: 0 }));
  };

  const resetRelationsData = () => {
    next.contactMessages = [];
    next.tickets = [];
    next.newsletterSubscribers = [];
    next.products = next.products.map((p) => ({
      ...p,
      reviewCount: 0,
      rating: 0,
      reviews: [],
    }));
  };

  const resetSeoHits = () => {
    next.seoSettings = {
      ...next.seoSettings,
      redirects: (next.seoSettings.redirects || []).map((r) => ({ ...r, hits: 0 })),
    };
  };

  const resetLogsAndAlerts = () => {
    next.activityLogs = [];
    next.adminNotifications = [];
    next.abandonedCarts = [];
  };

  switch (scope) {
    case 'dashboard':
    case 'reports':
      resetOrdersAndSales();
      resetAnalyticsEvents();
      resetFinanceStats();
      break;
    case 'orders':
      resetOrdersAndSales();
      break;
    case 'customers_stats':
      resetCustomerStats();
      resetOrdersAndSales();
      break;
    case 'analytics':
      resetAnalyticsEvents();
      break;
    case 'products_stats':
      resetProductStatsAndReviews();
      break;
    case 'discounts_stats':
      resetDiscountStats();
      break;
    case 'relations':
      resetRelationsData();
      break;
    case 'seo_hits':
      resetSeoHits();
      break;
    case 'finance':
      resetFinanceStats();
      break;
    case 'logs':
      resetLogsAndAlerts();
      break;
    case 'all':
      resetOrdersAndSales();
      resetAnalyticsEvents();
      resetProductStatsAndReviews();
      resetDiscountStats();
      resetCustomerStats();
      resetFinanceStats();
      resetRelationsData();
      resetSeoHits();
      resetLogsAndAlerts();
      break;
  }

  return next;
}

export function resetStoreDatabaseStatsScopes(
  db: StoreDatabase,
  scopes: ResetStatsScope[]
): StoreDatabase {
  if (scopes.includes('all')) {
    return resetStoreDatabaseStats(db, 'all');
  }
  return scopes.reduce((acc, scope) => resetStoreDatabaseStats(acc, scope), db);
}

export interface Ga4FunnelReport {
  visitorsCount: number;
  realtimeUsers: number;
  realtimeActiveUsers: number;
  pageViews: number;
  productViews: number;
  addToCartCount: number;
  beginCheckoutCount: number;
  purchaseEventsCount: number;
  purchaseCount: number;
  totalRevenue: number;
  conversionRatePercent: number;
  sources: Array<{
    source: 'google' | 'social' | 'ads' | 'direct';
    label: string;
    count: number;
    visits: number;
    percent: number;
  }>;
  topPages: Array<{ path: string; views: number }>;
  topProducts: Array<{ productId: string; name: string; views: number }>;
}

export type Ga4ReportSummary = Ga4FunnelReport;

export function computeGa4Report(
  events: AnalyticsEvent[],
  products: Product[],
  orders: OrderRecord[],
  nowMs = Date.now()
): Ga4FunnelReport {
  const uniqueSessions = new Set(events.map((e) => e.sessionId));
  const fiveMinsAgo = nowMs - 5 * 60 * 1000;
  const realtimeSessions = new Set(
    events.filter((e) => Date.parse(e.timestamp) >= fiveMinsAgo).map((e) => e.sessionId)
  );

  let pageViews = 0;
  let productViews = 0;
  let addToCartCount = 0;
  let beginCheckoutCount = 0;
  let purchaseEventsCount = 0;

  const sourceSessions: Record<'google' | 'social' | 'ads' | 'direct', Set<string>> = {
    google: new Set(),
    social: new Set(),
    ads: new Set(),
    direct: new Set(),
  };

  const pageViewCounts = new Map<string, number>();
  const productViewCounts = new Map<string, number>();

  for (const ev of events) {
    sourceSessions[ev.source]?.add(ev.sessionId);
    if (ev.type === 'page_view') {
      pageViews += 1;
      pageViewCounts.set(ev.path, (pageViewCounts.get(ev.path) || 0) + 1);
    } else if (ev.type === 'product_view') {
      productViews += 1;
      if (ev.productId) {
        productViewCounts.set(ev.productId, (productViewCounts.get(ev.productId) || 0) + 1);
      }
    } else if (ev.type === 'add_to_cart') {
      addToCartCount += 1;
    } else if (ev.type === 'begin_checkout') {
      beginCheckoutCount += 1;
    } else if (ev.type === 'purchase') {
      purchaseEventsCount += 1;
    }
  }

  const validOrders = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'returned');
  const totalBuyers = Math.max(purchaseEventsCount, validOrders.length);
  const totalRevenue = validOrders.reduce((s, o) => s + o.total, 0);
  const visitorsCount = Math.max(1, uniqueSessions.size);
  const conversionRatePercent = Number(((totalBuyers / visitorsCount) * 100).toFixed(1));

  const sourceLabels: Record<'google' | 'social' | 'ads' | 'direct', string> = {
    google: 'جستجوی گوگل',
    social: 'شبکه‌های اجتماعی',
    ads: 'تبلیغات کلیکی',
    direct: 'ورود مستقیم',
  };

  const totalSourceHits = Math.max(
    1,
    sourceSessions.google.size +
      sourceSessions.social.size +
      sourceSessions.ads.size +
      sourceSessions.direct.size
  );

  const sources = (['google', 'social', 'ads', 'direct'] as const).map((src) => {
    const count = sourceSessions[src].size;
    return {
      source: src,
      label: sourceLabels[src],
      count,
      visits: count,
      percent: Math.round((count / totalSourceHits) * 100),
    };
  });

  const topPages = Array.from(pageViewCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([path, views]) => ({ path, views }));

  const topProducts = Array.from(productViewCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([productId, views]) => ({
      productId,
      name: products.find((p) => p.id === productId)?.name || productId,
      views,
    }));

  return {
    visitorsCount: uniqueSessions.size,
    realtimeUsers: realtimeSessions.size,
    realtimeActiveUsers: realtimeSessions.size,
    pageViews,
    productViews,
    addToCartCount,
    beginCheckoutCount,
    purchaseEventsCount: totalBuyers,
    purchaseCount: totalBuyers,
    totalRevenue,
    conversionRatePercent,
    sources,
    topPages,
    topProducts,
  };
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain || !local) return '***';
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function maskPhone(phone: string): string {
  const clean = phone.trim();
  if (clean.length < 7) return '***';
  return `${clean.slice(0, 4)}***${clean.slice(-3)}`;
}

export function generateCsvBlob(headers: string[], rows: string[][]): Blob {
  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
  return new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  purchase_cogs: 'خرید / تامین کالا (COGS)',
  packaging: 'بسته‌بندی و جعبه',
  prep_supplies: 'وسایل و ملزومات آماده‌سازی محصول',
  shipping: 'حمل‌ونقل و هزینه ارسال',
  marketing: 'تبلیغات و مارکتینگ',
  operations: 'هزینه‌های عملیاتی و نگهداری',
  tax_fees: 'مالیات و کارمزدها',
  other: 'سایر هزینه‌های جانبی',
};

export interface ProductUnitCostBreakdown {
  productId: string;
  productName: string;
  sellingPrice: number;
  buyCostPrice: number;
  targetProfitPercent: number;
  desiredProfitAmount: number;
  taxAndFeePercent: number;
  taxAndFeeCost: number;
  packagingCost: number;
  prepMaterialsCost: number;
  shippingAllocation: number;
  operationalExtrasCost: number;
  overheadShare: number;
  directUnitCost: number;
  totalUnitCost: number;
  finalPayablePurchasePrice: number;
  unitProfit: number;
  marginPercent: number;
  sellingMarginPercent: number;
  markupPercent: number;
  marginToBuyPricePercent: number;
  totalCostToBuyPriceRatioPercent: number;
  breakEvenDiscountPercent: number;
}

export function resolveProductTaxAndFeePercent(product: Product): number {
  const buyCostPrice = Math.max(0, Math.round(product.buyCostPrice ?? 0));
  if (product.taxAndFeePercent !== undefined && product.taxAndFeePercent !== null) {
    return Math.max(0, Number(product.taxAndFeePercent) || 0);
  }
  if (product.taxAndFeeCost && product.taxAndFeeCost > 0 && buyCostPrice > 0) {
    return Math.max(0, Number(((product.taxAndFeeCost / buyCostPrice) * 100).toFixed(2)));
  }
  return 0;
}

export function calculateProductUnitCost(
  product: Product,
  overheadPerUnit = 0
): ProductUnitCostBreakdown {
  const sellingPrice = Math.max(0, Math.round(product.price || 0));
  const buyCostPrice = Math.max(0, Math.round(product.buyCostPrice ?? 0));
  const targetProfitPercent = Math.max(0, Number(product.targetProfitPercent ?? 0));
  const taxAndFeePercent = resolveProductTaxAndFeePercent(product);
  const taxAndFeeCost = Math.round((buyCostPrice * taxAndFeePercent) / 100);
  const packagingCost = Math.max(0, Math.round(product.packagingCost ?? 0));
  const prepMaterialsCost = Math.max(0, Math.round(product.prepMaterialsCost ?? 0));
  const shippingAllocation = Math.max(0, Math.round(product.shippingAllocation ?? 0));
  const operationalExtrasCost = packagingCost + prepMaterialsCost + shippingAllocation;
  const overheadShare = Math.max(0, Math.round(overheadPerUnit));

  // سود هر واحد = مبلغ پایه محصول × درصد سود محصول
  const desiredProfitAmount = Math.round((buyCostPrice * targetProfitPercent) / 100);
  const unitProfit = desiredProfitAmount;

  // نهایی خرید برای پرداخت = مبلغ پایه + (درصد مالیات و کارمزد × مبلغ پایه) + (درصد سود × مبلغ پایه)
  const finalPayablePurchasePrice = buyCostPrice + taxAndFeeCost + unitProfit;

  // قیمت تمام‌شده کل = نهایی خرید برای پرداخت + (بسته‌بندی + آماده‌سازی + سهم ارسال)
  const directUnitCost = finalPayablePurchasePrice + operationalExtrasCost;
  const totalUnitCost = directUnitCost;

  // حاشیه سود = درصد سود اعمال‌شده روی محصول
  const marginPercent = Number(targetProfitPercent.toFixed(1));
  const sellingMarginPercent =
    sellingPrice > 0
      ? Number((((sellingPrice - totalUnitCost) / sellingPrice) * 100).toFixed(1))
      : 0;
  const markupPercent =
    totalUnitCost > 0 ? Number(((unitProfit / totalUnitCost) * 100).toFixed(1)) : 0;
  const marginToBuyPricePercent = marginPercent;
  const totalCostToBuyPriceRatioPercent =
    buyCostPrice > 0 ? Number(((totalUnitCost / buyCostPrice) * 100).toFixed(1)) : 0;
  const breakEvenDiscountPercent =
    sellingPrice > 0
      ? Number(Math.max(0, ((sellingPrice - totalUnitCost) / sellingPrice) * 100).toFixed(1))
      : 0;

  return {
    productId: product.id,
    productName: product.name,
    sellingPrice,
    buyCostPrice,
    targetProfitPercent,
    desiredProfitAmount,
    taxAndFeePercent,
    taxAndFeeCost,
    packagingCost,
    prepMaterialsCost,
    shippingAllocation,
    operationalExtrasCost,
    overheadShare,
    directUnitCost,
    totalUnitCost,
    finalPayablePurchasePrice,
    unitProfit,
    marginPercent,
    sellingMarginPercent,
    markupPercent,
    marginToBuyPricePercent,
    totalCostToBuyPriceRatioPercent,
    breakEvenDiscountPercent,
  };
}

export function syncProductPriceFromCost(product: Product): Product {
  const breakdown = calculateProductUnitCost(product, 0);
  if (breakdown.totalUnitCost > 0) {
    const nextPrice = breakdown.totalUnitCost;
    const nextOriginalPrice =
      product.originalPrice && product.originalPrice > nextPrice
        ? product.originalPrice
        : undefined;
    const nextDiscountPercent = nextOriginalPrice
      ? Math.round(((nextOriginalPrice - nextPrice) / nextOriginalPrice) * 100)
      : undefined;
    return {
      ...product,
      price: nextPrice,
      originalPrice: nextOriginalPrice,
      discountPercent: nextDiscountPercent,
    };
  }
  return product;
}

export interface ComprehensivePnLSummary {
  validOrdersCount: number;
  cancelledOrdersCount: number;
  returnedOrdersCount: number;
  soldUnitsCount: number;
  productSubtotalBeforeDiscount: number;
  discountsGiven: number;
  shippingCollected: number;
  billedOrdersTotal: number;
  returnsAndRefunds: number;
  recognizedRevenue: number;
  orderBuyCogs: number;
  orderTaxAndFeeAllocated: number;
  orderTargetProfitAllocated: number;
  orderPackagingAllocated: number;
  orderPrepMaterialsAllocated: number;
  orderShippingAllocated: number;
  directOrderCogsTotal: number;
  expensesByCategory: Record<ExpenseCategory, number>;
  recordedExpensesTotal: number;
  recurringExpensesTotal: number;
  gatewayFees: number;
  estimatedTax: number;
  totalAllCostsAndExpenses: number;
  grossProfitAfterDirectCogs: number;
  netProfitLoss: number;
  netMarginPercent: number;
  overheadPerUnit: number;
  averageOrderValue: number;
}

export function computeComprehensivePnL(params: {
  orders: OrderRecord[];
  products: Product[];
  expenses: StoreExpense[];
  gateways: PaymentGatewayConfig[];
}): ComprehensivePnLSummary {
  const productMap = new Map(params.products.map((p) => [p.id, p]));

  let validOrdersCount = 0;
  let cancelledOrdersCount = 0;
  let returnedOrdersCount = 0;
  let soldUnitsCount = 0;

  let productSubtotalBeforeDiscount = 0;
  let discountsGiven = 0;
  let shippingCollected = 0;
  let recognizedRevenue = 0;
  let returnsAndRefunds = 0;

  let orderBuyCogs = 0;
  let orderPackagingAllocated = 0;
  let orderPrepMaterialsAllocated = 0;
  let orderShippingAllocated = 0;
  let orderTaxAndFeeAllocated = 0;
  let orderTargetProfitAllocated = 0;
  let gatewayFees = 0;

  for (const ord of params.orders) {
    if (ord.status === 'cancelled') {
      cancelledOrdersCount += 1;
      continue;
    }
    if (ord.status === 'returned') {
      returnedOrdersCount += 1;
      returnsAndRefunds += Math.max(0, Math.round(ord.refundAmount ?? ord.total));
      continue;
    }

    validOrdersCount += 1;
    recognizedRevenue += Math.max(0, Math.round(ord.total));
    discountsGiven += Math.max(0, Math.round(ord.discountAmount || 0));
    shippingCollected += Math.max(0, Math.round(ord.shippingCost || 0));

    const gw = params.gateways.find(
      (g) => ord.paymentMethod.includes(g.name) || ord.paymentMethod.includes(g.providerCode)
    );
    const feeRate = gw ? gw.feePercent : 0.9;
    gatewayFees += Math.round((ord.total * feeRate) / 100);

    for (const item of ord.items) {
      const qty = Math.max(0, Math.floor(item.quantity));
      soldUnitsCount += qty;
      productSubtotalBeforeDiscount += Math.max(0, Math.round(item.price)) * qty;
      const prod = productMap.get(item.productId);
      if (prod) {
        const unit = calculateProductUnitCost(prod, 0);
        orderBuyCogs += unit.buyCostPrice * qty;
        orderTaxAndFeeAllocated += unit.taxAndFeeCost * qty;
        orderTargetProfitAllocated += unit.unitProfit * qty;
        orderPackagingAllocated += unit.packagingCost * qty;
        orderPrepMaterialsAllocated += unit.prepMaterialsCost * qty;
        orderShippingAllocated += unit.shippingAllocation * qty;
      }
    }
  }

  const billedOrdersTotal = recognizedRevenue + returnsAndRefunds;
  // سود هر واحد (orderTargetProfitAllocated) جزئی از قیمت فروش و تمام‌شده کل است و هزینه خروجی محسوب نمی‌شود
  const directOrderCogsTotal =
    orderBuyCogs +
    orderTaxAndFeeAllocated +
    orderPackagingAllocated +
    orderPrepMaterialsAllocated +
    orderShippingAllocated;

  const expensesByCategory: Record<ExpenseCategory, number> = {
    purchase_cogs: 0,
    packaging: 0,
    prep_supplies: 0,
    shipping: 0,
    marketing: 0,
    operations: 0,
    tax_fees: 0,
    other: 0,
  };

  let recordedExpensesTotal = 0;
  let recurringExpensesTotal = 0;

  for (const exp of params.expenses) {
    const amt = Math.max(0, Math.round(exp.amount || 0));
    const cat: ExpenseCategory =
      exp.category in expensesByCategory ? exp.category : 'other';
    expensesByCategory[cat] += amt;
    recordedExpensesTotal += amt;
    if (exp.isRecurring) {
      recurringExpensesTotal += amt;
    }
  }

  const estimatedTax = Math.round(recognizedRevenue * 0.05);
  const grossProfitAfterDirectCogs = recognizedRevenue - directOrderCogsTotal;
  const totalAllCostsAndExpenses =
    directOrderCogsTotal + recordedExpensesTotal + gatewayFees + estimatedTax;
  const netProfitLoss = recognizedRevenue - totalAllCostsAndExpenses;
  const netMarginPercent =
    recognizedRevenue > 0
      ? Number(((netProfitLoss / recognizedRevenue) * 100).toFixed(1))
      : 0;

  const overheadPool =
    expensesByCategory.marketing +
    expensesByCategory.operations +
    expensesByCategory.tax_fees +
    expensesByCategory.other;
  const overheadDenominator = Math.max(1, soldUnitsCount, validOrdersCount);
  const overheadPerUnit =
    soldUnitsCount > 0 || validOrdersCount > 0
      ? Math.round(overheadPool / overheadDenominator)
      : 0;

  const averageOrderValue =
    validOrdersCount > 0 ? Math.round(recognizedRevenue / validOrdersCount) : 0;

  return {
    validOrdersCount,
    cancelledOrdersCount,
    returnedOrdersCount,
    soldUnitsCount,
    productSubtotalBeforeDiscount,
    discountsGiven,
    shippingCollected,
    billedOrdersTotal,
    returnsAndRefunds,
    recognizedRevenue,
    orderBuyCogs,
    orderTaxAndFeeAllocated,
    orderTargetProfitAllocated,
    orderPackagingAllocated,
    orderPrepMaterialsAllocated,
    orderShippingAllocated,
    directOrderCogsTotal,
    expensesByCategory,
    recordedExpensesTotal,
    recurringExpensesTotal,
    gatewayFees,
    estimatedTax,
    totalAllCostsAndExpenses,
    grossProfitAfterDirectCogs,
    netProfitLoss,
    netMarginPercent,
    overheadPerUnit,
    averageOrderValue,
  };
}

export type ForecastScenario = 'conservative' | 'baseline' | 'optimistic';

export interface FinancialForecastMonth {
  monthIndex: number;
  label: string;
  projectedOrders: number;
  projectedRevenue: number;
  projectedDirectCogs: number;
  projectedVariableAncillary: number;
  projectedFixedExpenses: number;
  projectedGatewayAndTax: number;
  projectedTotalCosts: number;
  projectedNetProfit: number;
  cumulativeCashflow: number;
}

export interface FinancialForecastResult {
  scenario: ForecastScenario;
  horizonMonths: 1 | 3 | 6;
  monthlyGrowthRatePercent: number;
  totalProjectedRevenue: number;
  totalProjectedCosts: number;
  totalProjectedNetProfit: number;
  projectedMarginPercent: number;
  monthlyBreakEvenOrders: number;
  averageOrderContribution: number;
  riskLevel: 'healthy' | 'tight' | 'loss';
  months: FinancialForecastMonth[];
}

export function buildFinancialForecast(params: {
  pnl: ComprehensivePnLSummary;
  products: Product[];
  orders: OrderRecord[];
  expenses: StoreExpense[];
  scenario: ForecastScenario;
  horizonMonths: 1 | 3 | 6;
}): FinancialForecastResult {
  const scenarioFactor =
    params.scenario === 'conservative'
      ? 0.85
      : params.scenario === 'optimistic'
        ? 1.2
        : 1.0;
  const monthlyGrowthRate =
    params.scenario === 'conservative'
      ? 0.02
      : params.scenario === 'optimistic'
        ? 0.14
        : 0.06;

  // Base monthly revenue from active orders (at least 1 month baseline if orders exist)
  const baseRevenue = Math.max(0, params.pnl.recognizedRevenue);
  const baseOrders = Math.max(0, params.pnl.validOrdersCount);

  // Average catalog cost ratio fallback when order history is zero
  const avgCatalogCostRatio = (() => {
    const priced = params.products.filter((p) => p.price > 0);
    if (priced.length === 0) return 0.55;
    const sumPrice = priced.reduce((s, p) => s + p.price, 0);
    const sumDirectCost = priced.reduce((s, p) => {
      const u = calculateProductUnitCost(p, 0);
      const outgoingUnitCost = Math.max(0, u.directUnitCost - u.unitProfit);
      return s + (outgoingUnitCost > 0 ? outgoingUnitCost : p.price * 0.55);
    }, 0);
    return Math.min(0.95, Math.max(0.2, sumDirectCost / Math.max(1, sumPrice)));
  })();

  const directCogsRatio =
    baseRevenue > 0 && params.pnl.directOrderCogsTotal > 0
      ? params.pnl.directOrderCogsTotal / baseRevenue
      : avgCatalogCostRatio;

  const variableAncillaryBase =
    params.pnl.expensesByCategory.packaging +
    params.pnl.expensesByCategory.prep_supplies +
    params.pnl.expensesByCategory.shipping +
    params.pnl.expensesByCategory.purchase_cogs;
  const variableAncillaryRatio =
    baseRevenue > 0 ? Math.min(0.45, variableAncillaryBase / baseRevenue) : 0.08;

  const fixedBaseMonthly = Math.max(
    params.pnl.recurringExpensesTotal,
    params.pnl.expensesByCategory.marketing +
      params.pnl.expensesByCategory.operations +
      params.pnl.expensesByCategory.tax_fees +
      params.pnl.expensesByCategory.other
  );

  const gatewayAndTaxRatio =
    baseRevenue > 0
      ? Math.min(0.15, (params.pnl.gatewayFees + params.pnl.estimatedTax) / baseRevenue)
      : 0.06;

  const monthNames = [
    'ماه اول پیش رو',
    'ماه دوم پیش رو',
    'ماه سوم پیش رو',
    'ماه چهارم پیش رو',
    'ماه پنجم پیش رو',
    'ماه ششم پیش رو',
  ];

  const months: FinancialForecastMonth[] = [];
  let cumulativeCashflow = 0;

  for (let i = 0; i < params.horizonMonths; i++) {
    const growthMultiplier = scenarioFactor * Math.pow(1 + monthlyGrowthRate, i);
    const projectedRevenue = Math.round(baseRevenue * growthMultiplier);
    const projectedOrders =
      baseOrders > 0 ? Math.max(1, Math.round(baseOrders * growthMultiplier)) : 0;
    const projectedDirectCogs = Math.round(projectedRevenue * directCogsRatio);
    const projectedVariableAncillary = Math.round(projectedRevenue * variableAncillaryRatio);
    const projectedFixedExpenses = Math.round(
      fixedBaseMonthly * (params.scenario === 'optimistic' ? 1.05 : 1)
    );
    const projectedGatewayAndTax = Math.round(projectedRevenue * gatewayAndTaxRatio);
    const projectedTotalCosts =
      projectedDirectCogs +
      projectedVariableAncillary +
      projectedFixedExpenses +
      projectedGatewayAndTax;
    const projectedNetProfit = projectedRevenue - projectedTotalCosts;
    cumulativeCashflow += projectedNetProfit;

    months.push({
      monthIndex: i + 1,
      label: monthNames[i] || `ماه ${i + 1}`,
      projectedOrders,
      projectedRevenue,
      projectedDirectCogs,
      projectedVariableAncillary,
      projectedFixedExpenses,
      projectedGatewayAndTax,
      projectedTotalCosts,
      projectedNetProfit,
      cumulativeCashflow,
    });
  }

  const totalProjectedRevenue = months.reduce((s, m) => s + m.projectedRevenue, 0);
  const totalProjectedCosts = months.reduce((s, m) => s + m.projectedTotalCosts, 0);
  const totalProjectedNetProfit = months.reduce((s, m) => s + m.projectedNetProfit, 0);
  const projectedMarginPercent =
    totalProjectedRevenue > 0
      ? Number(((totalProjectedNetProfit / totalProjectedRevenue) * 100).toFixed(1))
      : 0;

  const avgOrderVal =
    params.pnl.averageOrderValue > 0
      ? params.pnl.averageOrderValue
      : Math.round(
          params.products.reduce((s, p) => s + p.price, 0) /
            Math.max(1, params.products.length)
        );
  const contributionMarginRate = Math.max(
    0.05,
    1 - directCogsRatio - variableAncillaryRatio - gatewayAndTaxRatio
  );
  const averageOrderContribution = Math.round(avgOrderVal * contributionMarginRate);
  const monthlyBreakEvenOrders =
    fixedBaseMonthly > 0 && averageOrderContribution > 0
      ? Math.ceil(fixedBaseMonthly / averageOrderContribution)
      : 0;

  const riskLevel: 'healthy' | 'tight' | 'loss' =
    totalProjectedNetProfit < 0
      ? 'loss'
      : projectedMarginPercent < 12
        ? 'tight'
        : 'healthy';

  return {
    scenario: params.scenario,
    horizonMonths: params.horizonMonths,
    monthlyGrowthRatePercent: Math.round(monthlyGrowthRate * 100),
    totalProjectedRevenue,
    totalProjectedCosts,
    totalProjectedNetProfit,
    projectedMarginPercent,
    monthlyBreakEvenOrders,
    averageOrderContribution,
    riskLevel,
    months,
  };
}

