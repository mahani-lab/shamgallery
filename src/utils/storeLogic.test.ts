import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_APPEARANCE_CONFIG,
  INITIAL_MANAGED_USERS,
  INITIAL_PAYMENT_GATEWAYS,
  INITIAL_SEO_SETTINGS,
  INITIAL_SUPPORT_TICKETS,
  INITIAL_WP_PLUGINS,
} from '../data/adminUsers';
import {
  INITIAL_ADDRESSES,
  INITIAL_ORDERS,
  INITIAL_USER_PROFILE,
  PRODUCTS,
} from '../data/products';
import { DEFAULT_SITE_CONTENT } from '../data/siteContent';
import {
  authenticateUser,
  buildElementorTemplateJson,
  buildLivePreviewIframeUrl,
  calculateCartTotals,
  calculateFinancialSummary,
  createSiteBackupPayload,
  decrementProductsStock,
  evaluatePasswordStrength,
  filterAndSortProducts,
  findFirstAvailableVariant,
  formatToman,
  getEnabledPaymentGateways,
  getTotalProductStock,
  getVariantStock,
  hasAdminPermission,
  isElementHidden,
  isProductAvailable,
  makeVariantKey,
  parseAndValidateSiteBackup,
  resolveAdminLiveViewMode,
  resolveCustomerLiveViewMode,
  runGatewayDiagnostics,
  runPluginDiagnostics,
  sanitizeStoredArray,
  sanitizeStoredRecord,
  searchProducts,
  toggleHiddenElementMap,
  validateCheckoutForm,
} from './storeLogic';

test('formatToman formats currency with Persian digits', () => {
  assert.equal(formatToman(3190000), '۳,۱۹۰,۰۰۰ تومان');
  assert.equal(formatToman(0), '۰ تومان');
});

test('searchProducts matches Persian and Arabic variant characters and English keywords', () => {
  const blazerResults = searchProducts(PRODUCTS, 'کت');
  assert.ok(blazerResults.some((p) => p.id === 'classic-sky-blazer'));

  const sneakerResults = searchProducts(PRODUCTS, 'كتاني');
  assert.ok(sneakerResults.some((p) => p.id === 'minimal-cream-sneakers'));

  const englishResults = searchProducts(PRODUCTS, 'handbag');
  assert.ok(englishResults.some((p) => p.id === 'ivory-structured-handbag'));

  const emptyResults = searchProducts(PRODUCTS, 'کالای ناموجود تست');
  assert.equal(emptyResults.length, 0);
});

test('filterAndSortProducts filters by category, color, stock, and sorts by price', () => {
  const filtered = filterAndSortProducts(PRODUCTS, {
    searchQuery: '',
    category: 'women',
    color: 'all',
    maxPrice: 3500000,
    inStockOnly: true,
    sortBy: 'price-asc',
  });
  assert.ok(filtered.length >= 3);
  assert.ok(filtered.every((p) => p.category === 'women' && p.inStock && p.price <= 3500000));
  for (let i = 1; i < filtered.length; i++) {
    assert.ok(filtered[i].price >= filtered[i - 1].price);
  }
});

test('calculateCartTotals computes subtotal, promo discount, free shipping threshold, and tax', () => {
  const items = [
    {
      productId: 'classic-sky-blazer',
      colorKey: 'sky-blue' as const,
      colorLabel: 'آبی آسمانی',
      size: 'M',
      quantity: 1,
    },
    {
      productId: 'minimal-cream-sneakers',
      colorKey: 'cream' as const,
      colorLabel: 'کرم',
      size: '38',
      quantity: 1,
    },
  ];

  const baseTotals = calculateCartTotals(items, PRODUCTS, '');
  assert.equal(baseTotals.itemCount, 2);
  assert.equal(baseTotals.subtotal, 4903000);
  assert.equal(baseTotals.shippingCost, 0);
  assert.equal(baseTotals.finalTotal, 4903000);

  const promoTotals = calculateCartTotals(items, PRODUCTS, 'sham10');
  assert.equal(promoTotals.discountAmount, 490300);
  assert.equal(promoTotals.finalTotal, 4412700);
});

test('validateCheckoutForm enforces valid Persian mobile and non-empty address fields', () => {
  const invalidErrors = validateCheckoutForm({
    fullName: 'م',
    phone: '12345',
    province: '',
    city: '',
    fullAddress: 'تهران',
    billingSameAsShipping: true,
    paymentMethod: 'online',
  });
  assert.ok(invalidErrors.fullName);
  assert.ok(invalidErrors.phone);
  assert.ok(invalidErrors.province);
  assert.ok(invalidErrors.fullAddress);

  const validErrors = validateCheckoutForm({
    fullName: 'مهران محمدی',
    phone: '۰۹۱۲۱۲۳۴۵۶۷',
    province: 'تهران',
    city: 'تهران',
    fullAddress: 'تهران، خیابان فرشته، پلاک ۱۲، واحد ۴',
    billingSameAsShipping: true,
    paymentMethod: 'online',
  });
  assert.deepEqual(validErrors, {});
});

test('buildElementorTemplateJson outputs valid Elementor v0.4 sections with edited copy', () => {
  const customContent = {
    ...DEFAULT_SITE_CONTENT,
    'hero.slide1.title': 'Shine Under Moonlight',
  };
  const doc = buildElementorTemplateJson(customContent, 'home');
  assert.equal(doc.version, '0.4');
  assert.equal(doc.type, 'page');
  assert.ok(doc.content.length >= 4);
  const heroTitleWidget = doc.content[1].elements[0].elements.find((w) => w.id === 'w_hero_title');
  assert.equal(heroTitleWidget?.settings.title, 'Shine Under Moonlight');
});

test('authenticateUser authenticates strictly via mobile number and rejects email login', () => {
  const adminByPhone = authenticateUser(
    INITIAL_MANAGED_USERS,
    '۰۹۲۱۴۹۰۸۷۷۵',
    'sham1405',
    'phone'
  );
  assert.equal(adminByPhone.ok, true);
  assert.equal(adminByPhone.user?.id, 'usr-1');
  assert.equal(adminByPhone.user?.role, 'super-admin');

  const emailLoginRejected = authenticateUser(
    INITIAL_MANAGED_USERS,
    'mahan.charkhii@gmail.com',
    'sham1405'
  );
  assert.equal(emailLoginRejected.ok, false);

  const legacyAdminPhoneRejected = authenticateUser(
    INITIAL_MANAGED_USERS,
    '09121234567',
    'sham1405'
  );
  assert.equal(legacyAdminPhoneRejected.ok, false);

  const customerByPhone = authenticateUser(INITIAL_MANAGED_USERS, '09123456789', '123456', 'phone');
  assert.equal(customerByPhone.ok, true);
  assert.equal(customerByPhone.user?.id, 'usr-4');

  const badPass = authenticateUser(
    INITIAL_MANAGED_USERS,
    '09214908775',
    'wrongpass',
    'phone'
  );
  assert.equal(badPass.ok, false);
  assert.equal(badPass.user, null);

  const suspendedList = INITIAL_MANAGED_USERS.map((u) =>
    u.id === 'usr-4' ? { ...u, status: 'suspended' as const } : u
  );
  const suspendedTry = authenticateUser(suspendedList, '09123456789', '123456', 'phone');
  assert.equal(suspendedTry.ok, false);
});

test('evaluatePasswordStrength enforces minimum 6 characters and scores strong passwords', () => {
  const shortPass = evaluatePasswordStrength('12345');
  assert.equal(shortPass.isValidMinLength, false);
  assert.equal(shortPass.score, 1);
  assert.ok(shortPass.tips.length >= 3);

  const mediumPass = evaluatePasswordStrength('abc123');
  assert.equal(mediumPass.isValidMinLength, true);
  assert.equal(mediumPass.score, 2);

  const strongPass = evaluatePasswordStrength('Sham@2026');
  assert.equal(strongPass.isValidMinLength, true);
  assert.equal(strongPass.score, 4);
  assert.equal(strongPass.tips.length, 0);
});

test('runGatewayDiagnostics and runPluginDiagnostics validate real runtime configs', () => {
  const zarin = INITIAL_PAYMENT_GATEWAYS[0];
  const diagOk = runGatewayDiagnostics(zarin, 2000000);
  assert.equal(diagOk.ok, true);
  assert.equal(diagOk.feeAmount, 20000);

  const mellatDisabled = INITIAL_PAYMENT_GATEWAYS[2];
  const diagFail = runGatewayDiagnostics(mellatDisabled, 2000000);
  assert.equal(diagFail.ok, false);

  const rankMath = INITIAL_WP_PLUGINS[2];
  const plgDiag = runPluginDiagnostics(rankMath, {
    seoReady: true,
    activeGatewaysCount: 3,
    productsCount: 8,
    schemaEnabled: true,
  });
  assert.equal(plgDiag.ok, true);
});

test('sanitizeStoredArray and sanitizeStoredRecord reject malformed localStorage payloads safely', () => {
  assert.deepEqual(sanitizeStoredArray(null, ['a']), ['a']);
  assert.deepEqual(sanitizeStoredArray({ bad: true }, ['a']), ['a']);
  assert.deepEqual(sanitizeStoredArray(['x'], ['a']), ['x']);

  const merged = sanitizeStoredRecord({ 'nav.home': 'صفحه نخست' }, { 'nav.home': 'خانه', 'nav.about': 'درباره ما' });
  assert.equal(merged['nav.home'], 'صفحه نخست');
  assert.equal(merged['nav.about'], 'درباره ما');
  assert.deepEqual(sanitizeStoredRecord(['not-an-object'], { 'nav.home': 'خانه' }), { 'nav.home': 'خانه' });
});

test('calculateFinancialSummary aggregates revenue, fees, tax, and delivered orders', () => {
  const summary = calculateFinancialSummary(INITIAL_ORDERS, INITIAL_PAYMENT_GATEWAYS);
  assert.equal(summary.orderCount, INITIAL_ORDERS.length);
  assert.equal(summary.grossRevenue, 2615000 + 2288000 + 3215000);
  assert.ok(summary.netRevenue < summary.grossRevenue);
  assert.equal(summary.deliveredCount, 2);
});

test('getEnabledPaymentGateways returns only enabled gateways meeting minimum amount', () => {
  const active = getEnabledPaymentGateways(INITIAL_PAYMENT_GATEWAYS, 200000);
  assert.ok(active.some((g) => g.providerCode === 'zarinpal'));
  assert.ok(!active.some((g) => g.providerCode === 'mellat'));
  const lowOrder = getEnabledPaymentGateways(INITIAL_PAYMENT_GATEWAYS, 5000);
  assert.ok(!lowOrder.some((g) => g.providerCode === 'zarinpal'));
  assert.ok(lowOrder.some((g) => g.providerCode === 'cod'));
});

test('hasAdminPermission enforces role-based permissions accurately', () => {
  const superAdmin = INITIAL_MANAGED_USERS.find((u) => u.role === 'super-admin')!;
  const salesManager = INITIAL_MANAGED_USERS.find((u) => u.role === 'sales-manager')!;
  const productManager = INITIAL_MANAGED_USERS.find((u) => u.role === 'product-manager')!;
  const customer = INITIAL_MANAGED_USERS.find((u) => u.role === 'vip-customer')!;

  assert.equal(hasAdminPermission(superAdmin, 'manage_gateways'), true);
  assert.equal(hasAdminPermission(salesManager, 'manage_orders'), true);
  assert.equal(hasAdminPermission(salesManager, 'manage_gateways'), false);
  assert.equal(hasAdminPermission(productManager, 'manage_products'), true);
  assert.equal(hasAdminPermission(productManager, 'manage_finance'), false);
  assert.equal(hasAdminPermission(customer, 'manage_products'), false);
  assert.equal(hasAdminPermission(null, 'manage_users'), false);
});

test('variant stock tracking computes availability per color and size and marks product out-of-stock at zero', () => {
  const baseProd = PRODUCTS[0];
  const sampleProduct = {
    ...baseProd,
    colors: [baseProd.colors[0], baseProd.colors[1]],
    sizes: ['S', 'M'],
    inStock: true,
    variantStock: {
      [makeVariantKey(baseProd.colors[0].key, 'S')]: 0,
      [makeVariantKey(baseProd.colors[0].key, 'M')]: 1,
      [makeVariantKey(baseProd.colors[1].key, 'S')]: 0,
      [makeVariantKey(baseProd.colors[1].key, 'M')]: 0,
    },
  };

  assert.equal(getVariantStock(sampleProduct, baseProd.colors[0].key, 'S'), 0);
  assert.equal(getVariantStock(sampleProduct, baseProd.colors[0].key, 'M'), 1);
  assert.equal(getTotalProductStock(sampleProduct), 1);
  assert.equal(isProductAvailable(sampleProduct), true);

  const firstAvail = findFirstAvailableVariant(sampleProduct);
  assert.equal(firstAvail?.color.key, baseProd.colors[0].key);
  assert.equal(firstAvail?.size, 'M');

  const updated = decrementProductsStock(
    [sampleProduct],
    [
      {
        productId: sampleProduct.id,
        colorKey: baseProd.colors[0].key,
        colorLabel: baseProd.colors[0].label,
        size: 'M',
        quantity: 1,
      },
    ]
  );

  assert.equal(getVariantStock(updated[0], baseProd.colors[0].key, 'M'), 0);
  assert.equal(getTotalProductStock(updated[0]), 0);
  assert.equal(updated[0].inStock, false);
  assert.equal(isProductAvailable(updated[0]), false);
  assert.equal(findFirstAvailableVariant(updated[0]), null);
});

test('createSiteBackupPayload and parseAndValidateSiteBackup export and validate complete store state', () => {
  const payload = createSiteBackupPayload({
    products: PRODUCTS,
    orders: INITIAL_ORDERS,
    tickets: INITIAL_SUPPORT_TICKETS,
    managedUsers: INITIAL_MANAGED_USERS,
    addresses: INITIAL_ADDRESSES,
    userProfile: INITIAL_USER_PROFILE,
    paymentGateways: INITIAL_PAYMENT_GATEWAYS,
    wpPlugins: INITIAL_WP_PLUGINS,
    seoSettings: INITIAL_SEO_SETTINGS,
    appearance: INITIAL_APPEARANCE_CONFIG,
    content: DEFAULT_SITE_CONTENT,
    wishlistIds: ['classic-sky-blazer'],
    cart: [],
    promoCode: 'SHAM10',
    externalApiSources: [],
    activeLocale: 'en',
    enTranslations: { 'nav.home': 'Home' },
    expenses: [
      {
        id: 'exp-1',
        title: 'بسته‌بندی اختصاصی',
        category: 'packaging',
        amount: 250000,
        date: '1405/09/10',
      },
    ],
  });

  const serialized = JSON.stringify(payload);
  const parsedOk = parseAndValidateSiteBackup(serialized);
  assert.equal(parsedOk.ok, true);
  if (parsedOk.ok) {
    assert.equal(parsedOk.summary.products, PRODUCTS.length);
    assert.equal(parsedOk.summary.users, INITIAL_MANAGED_USERS.length);
    assert.equal(parsedOk.summary.expenses, 1);
    assert.equal(parsedOk.summary.hasSecrets, false);
    assert.equal(parsedOk.payload.data.promoCode, 'SHAM10');
    assert.equal(parsedOk.payload.data.activeLocale, 'en');
    assert.deepEqual(parsedOk.payload.data.externalApiSources, []);
    assert.equal(parsedOk.payload.data.enTranslations?.['nav.home'], 'Home');
  }

  const v3WithSecrets = {
    ...payload,
    version: '3.0',
    integrityHash: 'deadbeef1234',
    secrets: {
      passwordHashes: { 'usr-1': 'hash:salt' },
      smsApiKey: 'kaveh-secret-key',
      ga4ApiSecret: 'ga4-secret',
      externalApiTokens: { 'ext-1': 'tok-123' },
      gatewayKeys: { 'gw-zarinpal': 'merchant-abc' },
    },
  };
  const parsedV3 = parseAndValidateSiteBackup(JSON.stringify(v3WithSecrets));
  assert.equal(parsedV3.ok, true);
  if (parsedV3.ok) {
    assert.equal(parsedV3.summary.hasSecrets, true);
    assert.equal(parsedV3.payload.integrityHash, 'deadbeef1234');
    assert.equal(parsedV3.payload.secrets?.smsApiKey, 'kaveh-secret-key');
    assert.equal(parsedV3.payload.secrets?.gatewayKeys?.['gw-zarinpal'], 'merchant-abc');
  }

  const parsedInvalidJson = parseAndValidateSiteBackup('{broken json');
  assert.equal(parsedInvalidJson.ok, false);

  const parsedMissingData = parseAndValidateSiteBackup(JSON.stringify({ version: '1.0' }));
  assert.equal(parsedMissingData.ok, false);
});

test('DEFAULT_SITE_CONTENT defines all 4 trust strip titles and subtitles', () => {
  for (let i = 1; i <= 4; i++) {
    assert.ok(
      typeof DEFAULT_SITE_CONTENT[`trust.${i}.title`] === 'string' &&
        DEFAULT_SITE_CONTENT[`trust.${i}.title`].trim().length > 0,
      `Missing trust.${i}.title`
    );
    assert.ok(
      typeof DEFAULT_SITE_CONTENT[`trust.${i}.subtitle`] === 'string' &&
        DEFAULT_SITE_CONTENT[`trust.${i}.subtitle`].trim().length > 0,
      `Missing trust.${i}.subtitle`
    );
  }
});

test('filterAndSortProducts excludes draft items and includes luxury items up to dynamic catalog ceiling', () => {
  const withDraftAndExpensive = [
    ...PRODUCTS,
    {
      ...PRODUCTS[0],
      id: 'draft-hidden-item',
      slug: 'draft-hidden-item',
      name: 'آیتم پیش‌نویس مخفی',
      publishStatus: 'draft' as const,
      price: 2000000,
    },
    {
      ...PRODUCTS[0],
      id: 'luxury-silk-gown',
      slug: 'luxury-silk-gown',
      name: 'پیراهن ابریشمی لوکس',
      publishStatus: 'published' as const,
      price: 8500000,
    },
  ];
  const dynamicMaxPrice = Math.max(...withDraftAndExpensive.map((p) => p.price));
  const visible = filterAndSortProducts(withDraftAndExpensive, {
    searchQuery: '',
    category: 'all',
    color: 'all',
    maxPrice: dynamicMaxPrice,
    inStockOnly: false,
    sortBy: 'newest',
  });
  assert.ok(!visible.some((p) => p.id === 'draft-hidden-item'));
  assert.ok(visible.some((p) => p.id === 'luxury-silk-gown'));
});

test('decrementProductsStock increments salesCount exactly once per ordered unit', () => {
  const baseProd = {
    ...PRODUCTS[0],
    salesCount: 4,
    variantStock: {
      [makeVariantKey(PRODUCTS[0].colors[0].key, PRODUCTS[0].sizes[0])]: 5,
    },
  };
  const updated = decrementProductsStock(
    [baseProd],
    [
      {
        productId: baseProd.id,
        colorKey: baseProd.colors[0].key,
        colorLabel: baseProd.colors[0].label,
        size: baseProd.sizes[0],
        quantity: 2,
      },
    ]
  );
  assert.equal(updated[0].salesCount, 6);
  assert.equal(getVariantStock(updated[0], baseProd.colors[0].key, baseProd.sizes[0]), 3);
});

test('buildLivePreviewIframeUrl builds deterministic liveEdit URLs for all storefront pages and portal views', () => {
  assert.equal(buildLivePreviewIframeUrl('home'), '/?liveEdit=1');
  assert.equal(buildLivePreviewIframeUrl('shop'), '/shop?liveEdit=1');
  assert.equal(buildLivePreviewIframeUrl('product'), '/product/classic-sky-blazer?liveEdit=1');
  assert.equal(buildLivePreviewIframeUrl('about'), '/about?liveEdit=1');
  assert.equal(buildLivePreviewIframeUrl('contact'), '/contact?liveEdit=1');
  assert.equal(buildLivePreviewIframeUrl('cart'), '/cart?liveEdit=1');
  assert.equal(buildLivePreviewIframeUrl('wishlist'), '/wishlist?liveEdit=1');
  assert.equal(buildLivePreviewIframeUrl('checkout'), '/checkout?liveEdit=1');
  assert.equal(buildLivePreviewIframeUrl('customer-account'), '/account?liveEdit=1&previewView=account');
  assert.equal(buildLivePreviewIframeUrl('customer-auth'), '/account?liveEdit=1&previewView=login');
  assert.equal(buildLivePreviewIframeUrl('admin-login'), '/admin.html?liveEdit=1&previewView=login');
  assert.equal(buildLivePreviewIframeUrl('admin-panel'), '/admin.html?liveEdit=1&previewView=panel');
});

test('isElementHidden and toggleHiddenElementMap toggle and restore element visibility cleanly', () => {
  const hiddenMap = toggleHiddenElementMap({}, 'el:shop.promoCard', true);
  assert.equal(hiddenMap['el:shop.promoCard'], true);
  assert.equal(isElementHidden({ hiddenElements: hiddenMap }, 'el:shop.promoCard'), true);
  assert.equal(isElementHidden({ hiddenElements: hiddenMap }, 'el:other'), false);

  const restored = toggleHiddenElementMap(hiddenMap, 'el:shop.promoCard', false);
  assert.equal('el:shop.promoCard' in restored, false);
  assert.equal(isElementHidden({ hiddenElements: restored }, 'el:shop.promoCard'), false);
});

test('resolveAdminLiveViewMode honors liveEdit previewView=login even when already authenticated', () => {
  assert.equal(resolveAdminLiveViewMode('?liveEdit=1&previewView=login', true, true), 'login');
  assert.equal(resolveAdminLiveViewMode('?liveEdit=1&previewView=panel', true, true), 'panel');
  assert.equal(resolveAdminLiveViewMode('?liveEdit=1&previewView=login', false, true), 'panel');
  assert.equal(resolveAdminLiveViewMode('?liveEdit=1&previewView=panel', true, false), 'login');
});

test('resolveCustomerLiveViewMode honors liveEdit previewView=login for customer login preview even when authenticated', () => {
  assert.equal(resolveCustomerLiveViewMode('?liveEdit=1&previewView=login', true, true), 'login');
  assert.equal(resolveCustomerLiveViewMode('?liveEdit=1&previewView=login', true, false), 'login');
  assert.equal(resolveCustomerLiveViewMode('?liveEdit=1&previewView=login', false, true), 'account');
  assert.equal(resolveCustomerLiveViewMode('?liveEdit=1&previewView=account', true, true), 'account');
  assert.equal(resolveCustomerLiveViewMode('?liveEdit=1&previewView=account', true, false), 'login');
});

