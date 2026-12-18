import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialStoreDatabase } from '../data/storeSeeds';
import {
  buildFinancialForecast,
  buildSalesChartSeries,
  calculateProductUnitCost,
  computeComprehensivePnL,
  computeDashboardMetrics,
  computeGa4Report,
  maskEmail,
  maskPhone,
  resetStoreDatabaseStats,
  resetStoreDatabaseStatsScopes,
  syncProductPriceFromCost,
} from './adminAnalytics';
import {
  calculateCartTotals,
  calculateShippingCost,
  evaluateCouponForCart,
  formatSignedToman,
  restoreProductsStock,
} from './storeLogic';

test('computeDashboardMetrics calculates sales, orders, revenue, stock alerts, and customer segments', () => {
  const db = createInitialStoreDatabase();
  const metrics = computeDashboardMetrics({
    orders: db.orders,
    products: db.products,
    users: db.managedUsers,
    expenses: db.expenses,
    gateways: db.paymentGateways,
  });

  assert.equal(metrics.orderCounts.total, db.orders.length);
  assert.equal(metrics.products.total, db.products.length);
  assert.ok(metrics.products.outOfStock >= 1);
  assert.ok(metrics.revenue.gross > 0);
  assert.ok(metrics.revenue.net <= metrics.revenue.gross);
  assert.equal(metrics.customers.total, 2);
});

test('buildSalesChartSeries supports daily, weekly, monthly, and yearly granularity', () => {
  const db = createInitialStoreDatabase();
  assert.equal(buildSalesChartSeries(db.orders, 'daily').length, 7);
  assert.equal(buildSalesChartSeries(db.orders, 'weekly').length, 4);
  assert.equal(buildSalesChartSeries(db.orders, 'monthly').length, 6);
  assert.equal(buildSalesChartSeries(db.orders, 'yearly').length, 3);

  const emptyYearly = buildSalesChartSeries([], 'yearly');
  assert.equal(emptyYearly.every((pt) => pt.revenue === 0 && pt.orders === 0), true);
});

test('computeGa4Report calculates visitors, conversion funnel, and traffic sources from events', () => {
  const db = createInitialStoreDatabase();
  const report = computeGa4Report(db.analyticsEvents, db.products, db.orders);

  assert.equal(report.visitorsCount, 4);
  assert.equal(report.pageViews, 3);
  assert.equal(report.productViews, 2);
  assert.equal(report.addToCartCount, 1);
  assert.equal(report.beginCheckoutCount, 1);
  assert.ok(report.conversionRatePercent > 0);
  assert.equal(report.sources.length, 4);
});

test('resetStoreDatabaseStats zeroes targeted sections and full site without removing catalog or staff', () => {
  const db = createInitialStoreDatabase();

  const analyticsZeroed = resetStoreDatabaseStats(db, 'analytics');
  assert.equal(analyticsZeroed.analyticsEvents.length, 0);
  assert.equal(analyticsZeroed.products.every((p) => (p.viewCount || 0) === 0), true);
  assert.equal(analyticsZeroed.orders.length, db.orders.length);

  const discountsZeroed = resetStoreDatabaseStats(db, 'discounts_stats');
  assert.equal(
    discountsZeroed.coupons.every((c) => c.usedCount === 0 && c.totalDiscountGiven === 0),
    true
  );

  const allZeroed = resetStoreDatabaseStats(db, 'all');
  assert.equal(allZeroed.orders.length, 0);
  assert.equal(allZeroed.expenses.length, 0);
  assert.equal(allZeroed.analyticsEvents.length, 0);
  assert.equal(allZeroed.tickets.length, 0);
  assert.equal(allZeroed.contactMessages.length, 0);
  assert.equal(allZeroed.newsletterSubscribers.length, 0);
  assert.equal(allZeroed.abandonedCarts.length, 0);
  assert.equal(allZeroed.activityLogs.length, 0);
  assert.equal(allZeroed.adminNotifications.length, 0);
  assert.equal(
    allZeroed.products.every(
      (p) =>
        (p.salesCount || 0) === 0 &&
        (p.viewCount || 0) === 0 &&
        p.reviewCount === 0 &&
        p.reviews.length === 0
    ),
    true
  );
  // Catalog products, staff, categories, and gateways are preserved
  assert.equal(allZeroed.products.length, db.products.length);
  assert.equal(allZeroed.managedUsers.length, db.managedUsers.length);
  assert.equal(allZeroed.paymentGateways.length, db.paymentGateways.length);

  const zeroMetrics = computeDashboardMetrics({
    orders: allZeroed.orders,
    products: allZeroed.products,
    users: allZeroed.managedUsers,
    expenses: allZeroed.expenses,
    gateways: allZeroed.paymentGateways,
  });
  assert.equal(zeroMetrics.orderCounts.total, 0);
  assert.equal(zeroMetrics.revenue.gross, 0);
  assert.equal(zeroMetrics.revenue.net, 0);

  const zeroGa4 = computeGa4Report(allZeroed.analyticsEvents, allZeroed.products, allZeroed.orders);
  assert.equal(zeroGa4.visitorsCount, 0);
  assert.equal(zeroGa4.pageViews, 0);
  assert.equal(zeroGa4.totalRevenue, 0);
  assert.equal(zeroGa4.conversionRatePercent, 0);

  const multiZeroed = resetStoreDatabaseStatsScopes(db, ['analytics', 'discounts_stats']);
  assert.equal(multiZeroed.analyticsEvents.length, 0);
  assert.equal(
    multiZeroed.coupons.every((c) => c.usedCount === 0 && c.totalDiscountGiven === 0),
    true
  );
  assert.equal(multiZeroed.orders.length, db.orders.length);
});

test('evaluateCouponForCart enforces first-order, minimum amount, and scope rules', () => {
  const db = createInitialStoreDatabase();
  const cart = [
    {
      productId: 'classic-sky-blazer',
      colorKey: 'sky-blue' as const,
      colorLabel: 'آبی آسمانی',
      size: 'M',
      quantity: 1,
    },
  ];

  const welcomeFirstOrder = evaluateCouponForCart(
    'WELCOME',
    db.coupons,
    cart,
    db.products,
    'maryam@gmail.com',
    0
  );
  assert.equal(welcomeFirstOrder.valid, true);
  assert.ok(welcomeFirstOrder.discountAmount > 0);

  const welcomeRepeatRejected = evaluateCouponForCart(
    'WELCOME',
    db.coupons,
    cart,
    db.products,
    'maryam@gmail.com',
    2
  );
  assert.equal(welcomeRepeatRejected.valid, false);
});

test('calculateShippingCost and giftCard deduction apply correctly inside calculateCartTotals', () => {
  const db = createInitialStoreDatabase();
  const cart = [
    {
      productId: 'classic-sky-blazer',
      colorKey: 'sky-blue' as const,
      colorLabel: 'آبی آسمانی',
      size: 'M',
      quantity: 1,
    },
  ];
  const tipax = db.shippingMethods.find((m) => m.id === 'ship-tipax')!;
  const shipping = calculateShippingCost(tipax, 2615000, 550);
  assert.equal(shipping, 165000);

  const totals = calculateCartTotals(cart, db.products, '', false, {
    coupons: db.coupons,
    giftCard: db.giftCards[0],
    shippingMethod: tipax,
  });
  assert.equal(totals.giftCardDeduction, 500000);
  assert.equal(totals.finalTotal, 2615000 + 165000 - 500000);
});

test('restoreProductsStock replenishes cancelled order quantities back to variant matrix', () => {
  const db = createInitialStoreDatabase();
  const target = {
    ...db.products[0],
    inStock: false,
    variantStock: { 'sky-blue__M': 0 },
  };
  const restored = restoreProductsStock([target], db.orders[0].items);
  assert.equal(restored[0].inStock, true);
  assert.equal(restored[0].variantStock?.['sky-blue__M'], 1);
});

test('privacy helpers mask customer emails and phone numbers', () => {
  assert.equal(maskEmail('mahan.charkhii@gmail.com'), 'ma***@gmail.com');
  assert.equal(maskPhone('09121234567'), '0912***567');
});

test('calculateProductUnitCost calculates tax%, profit%, finalPayablePurchasePrice, totalUnitCost, unitProfit, and margin%', () => {
  const db = createInitialStoreDatabase();
  const blazer = {
    ...db.products[0],
    price: 3000000,
    buyCostPrice: 1500000,
    targetProfitPercent: 20,
    taxAndFeePercent: 10,
    packagingCost: 120000,
    prepMaterialsCost: 80000,
    shippingAllocation: 100000,
  };
  const breakdown = calculateProductUnitCost(blazer, 200000);
  // taxAndFeeCost = 1,500,000 * 10% = 150,000
  assert.equal(breakdown.taxAndFeePercent, 10);
  assert.equal(breakdown.taxAndFeeCost, 150000);
  // unitProfit = 1,500,000 * 20% = 300,000
  assert.equal(breakdown.unitProfit, 300000);
  assert.equal(breakdown.desiredProfitAmount, 300000);
  assert.equal(breakdown.marginPercent, 20);
  // finalPayablePurchasePrice = 1,500,000 + 150,000 + 300,000 = 1,950,000
  assert.equal(breakdown.finalPayablePurchasePrice, 1950000);
  // operationalExtrasCost = 120,000 + 80,000 + 100,000 = 300,000
  assert.equal(breakdown.operationalExtrasCost, 300000);
  // totalUnitCost = 1,950,000 + 300,000 = 2,250,000
  assert.equal(breakdown.totalUnitCost, 2250000);
  assert.equal(breakdown.directUnitCost, 2250000);

  // Legacy taxAndFeeCost fallback when taxAndFeePercent is omitted
  const legacyProduct = {
    ...db.products[0],
    price: 2500000,
    buyCostPrice: 1000000,
    targetProfitPercent: 25,
    packagingCost: 50000,
    prepMaterialsCost: 30000,
    shippingAllocation: 70000,
    taxAndFeePercent: undefined,
    taxAndFeeCost: 50000, // 5% of 1,000,000
  };
  const legacyBreakdown = calculateProductUnitCost(legacyProduct, 0);
  assert.equal(legacyBreakdown.taxAndFeePercent, 5);
  assert.equal(legacyBreakdown.taxAndFeeCost, 50000);
  assert.equal(legacyBreakdown.unitProfit, 250000);
  assert.equal(legacyBreakdown.marginPercent, 25);
  // finalPayablePurchasePrice = 1,000,000 + 50,000 + 250,000 = 1,300,000
  assert.equal(legacyBreakdown.finalPayablePurchasePrice, 1300000);
  // totalUnitCost = 1,300,000 + (50,000 + 30,000 + 70,000) = 1,450,000
  assert.equal(legacyBreakdown.totalUnitCost, 1450000);
});

test('computeDashboardMetrics net revenue synchronizes exactly with computeComprehensivePnL', () => {
  const db = createInitialStoreDatabase();
  const modifiedProducts = db.products.map((p, idx) =>
    idx === 0 ? { ...p, taxAndFeePercent: 9, targetProfitPercent: 15 } : p
  );
  const metrics = computeDashboardMetrics({
    orders: db.orders,
    products: modifiedProducts,
    users: db.managedUsers,
    expenses: db.expenses,
    gateways: db.paymentGateways,
  });
  const pnl = computeComprehensivePnL({
    orders: db.orders,
    products: modifiedProducts,
    expenses: db.expenses,
    gateways: db.paymentGateways,
  });
  assert.equal(metrics.revenue.cogs, pnl.directOrderCogsTotal);
  assert.equal(metrics.revenue.net, pnl.netProfitLoss);
});

test('computeComprehensivePnL reconciles COGS, prep supplies, packaging, shipping, returns, fees, tax, and negative loss', () => {
  const db = createInitialStoreDatabase();
  const pnl = computeComprehensivePnL({
    orders: db.orders,
    products: db.products,
    expenses: db.expenses,
    gateways: db.paymentGateways,
  });

  assert.equal(pnl.validOrdersCount, db.orders.length);
  assert.ok(pnl.directOrderCogsTotal > 0);
  assert.ok(pnl.orderPrepMaterialsAllocated > 0);
  assert.ok(pnl.recordedExpensesTotal > 0);
  assert.equal(
    pnl.totalAllCostsAndExpenses,
    pnl.directOrderCogsTotal + pnl.recordedExpensesTotal + pnl.gatewayFees + pnl.estimatedTax
  );
  assert.equal(pnl.netProfitLoss, pnl.recognizedRevenue - pnl.totalAllCostsAndExpenses);

  // Verify negative loss scenario + returned order tracking + signed formatter
  const heavyExpensePnl = computeComprehensivePnL({
    orders: [
      ...db.orders,
      {
        ...db.orders[0],
        id: 'ORD-RET-1',
        status: 'returned',
        refundAmount: 900000,
      },
    ],
    products: db.products,
    expenses: [
      ...db.expenses,
      {
        id: 'exp-heavy',
        title: 'خرید متریال سنگین',
        category: 'prep_supplies',
        amount: 25000000,
        date: '۱۴۰۴/۱۲/۰۵',
      },
    ],
    gateways: db.paymentGateways,
  });
  assert.equal(heavyExpensePnl.returnedOrdersCount, 1);
  assert.equal(heavyExpensePnl.returnsAndRefunds, 900000);
  assert.ok(heavyExpensePnl.netProfitLoss < 0);
  assert.ok(formatSignedToman(heavyExpensePnl.netProfitLoss).endsWith('- تومان'));
});

test('buildFinancialForecast projects horizons, scenarios, cumulative cashflow, and break-even orders', () => {
  const db = createInitialStoreDatabase();
  const pnl = computeComprehensivePnL({
    orders: db.orders,
    products: db.products,
    expenses: db.expenses,
    gateways: db.paymentGateways,
  });

  const baseline3 = buildFinancialForecast({
    pnl,
    products: db.products,
    orders: db.orders,
    expenses: db.expenses,
    scenario: 'baseline',
    horizonMonths: 3,
  });
  const optimistic6 = buildFinancialForecast({
    pnl,
    products: db.products,
    orders: db.orders,
    expenses: db.expenses,
    scenario: 'optimistic',
    horizonMonths: 6,
  });
  const conservative1 = buildFinancialForecast({
    pnl,
    products: db.products,
    orders: db.orders,
    expenses: db.expenses,
    scenario: 'conservative',
    horizonMonths: 1,
  });

  assert.equal(baseline3.months.length, 3);
  assert.equal(optimistic6.months.length, 6);
  assert.equal(conservative1.months.length, 1);
  assert.ok(optimistic6.totalProjectedRevenue > baseline3.totalProjectedRevenue);
  assert.ok(conservative1.months[0].projectedRevenue < baseline3.months[0].projectedRevenue);
  assert.equal(
    baseline3.months[2].cumulativeCashflow,
    baseline3.months.reduce((s, m) => s + m.projectedNetProfit, 0)
  );
  assert.ok(baseline3.monthlyBreakEvenOrders >= 0);
});

test('all seed products have selling price equal to totalUnitCost and syncProductPriceFromCost keeps financial P&L consistent', () => {
  const db = createInitialStoreDatabase();

  for (const prod of db.products) {
    const cost = calculateProductUnitCost(prod, 0);
    assert.equal(prod.price, cost.totalUnitCost, `${prod.id} price must equal totalUnitCost`);
  }

  const pnl = computeComprehensivePnL({
    orders: db.orders,
    products: db.products,
    expenses: db.expenses,
    gateways: db.paymentGateways,
  });
  assert.equal(pnl.grossProfitAfterDirectCogs, pnl.orderTargetProfitAllocated);

  const updated = syncProductPriceFromCost({
    ...db.products[0],
    targetProfitPercent: 40,
  });
  const recalculated = calculateProductUnitCost(updated, 0);
  assert.equal(updated.price, recalculated.totalUnitCost);
  assert.equal(updated.price, 2790000);

  const manualLocked = syncProductPriceFromCost({
    ...db.products[0],
    price: 3450000,
    originalPrice: 3900000,
    manualPriceLocked: true,
    targetProfitPercent: 40,
  });
  assert.equal(manualLocked.price, 3450000);
  assert.equal(manualLocked.originalPrice, 3900000);
});


