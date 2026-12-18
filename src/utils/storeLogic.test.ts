import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_APPEARANCE_CONFIG,
  INITIAL_MANAGED_USERS,
  INITIAL_PAYMENT_GATEWAYS,
  INITIAL_SEO_SETTINGS,
  INITIAL_SUPPORT_TICKETS,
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
  calculateCrmLoyaltyPoints,
  calculateCustomerLoyaltyPointsEarned,
  calculateFinancialSummary,
  classifyCustomerSegmentByCrmPoints,
  createSiteBackupPayload,
  decrementProductsStock,
  DEFAULT_CRM_TOMAN_PER_POINT,
  DEFAULT_LOYALTY_TOMAN_PER_POINT,
  evaluatePasswordStrength,
  filterAndSortProducts,
  filterCustomerVisibleCoupons,
  findFirstAvailableVariant,
  formatToman,
  formatUploadedImageDimensionNotice,
  getActiveLoyaltyRewardTiers,
  getActiveProductColors,
  getActiveProductSizes,
  getActiveProductSpecs,
  getEnabledPaymentGateways,
  getImageSlotGuide,
  getProductTypePreset,
  getTotalProductStock,
  getVariantStock,
  hasAdminPermission,
  IMAGE_SLOT_GUIDES,
  isElementHidden,
  isProductAvailable,
  LOYALTY_REWARD_TIERS,
  makeVariantKey,
  parseAndValidateSiteBackup,
  resolveAdminLiveViewMode,
  resolveCustomerLiveViewMode,
  resolveOrderLifecycleStage,
  runGatewayDiagnostics,
  computeUnreadReviewsSummary,
  groupShippedOrdersByCustomerAndCategory,
  isCardToCardGateway,
  isReviewUnreadForAdmin,
  partitionAndSortTicketsByDate,
  sanitizeStoredArray,
  sanitizeStoredRecord,
  searchProducts,
  buildResponsiveMediaCssVars,
  mergeElementStyleForViewport,
  resolveBannerCinematicClass,
  resolveElementTransformStyle,
  resolveMediaFrameForViewport,
  shouldShowStartupAd,
  toggleHiddenElementMap,
  resolveMediaImageForViewport,
  estimateBlogReadingMinutes,
  filterAndSearchBlogPosts,
  resolveRmaLifecycleStage,
  isOrderEligibleForRma,
  validateRmaRequestInput,
  buildComplementaryProductsForProduct,
  buildComplementaryProductsForCart,
  validateCardToCardCheckout,
  validateCheckoutForm,
  hasManualMediaDimensions,
  groupAndFilterProductsByCategoryLadder,
} from './storeLogic';
import { computeCustomerAnalyticsReport } from './adminAnalytics';
import {
  blocksFromPlainContent,
  createDefaultBlogBlock,
  extractPlainTextFromBlocks,
  isBlogPostPubliclyVisible,
  parseSafeVideoSource,
  sanitizeBlogBlocks,
  sanitizeBlogPostRecord,
  sanitizeBlogUrl,
} from './blogSanitizer';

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

test('authenticateUser does not accept demo seed passwords', () => {
  const adminByPhone = authenticateUser(
    INITIAL_MANAGED_USERS,
    '۰۹۲۱۴۹۰۸۷۷۵',
    'sham1405',
    'phone'
  );
  assert.equal(adminByPhone.ok, false);

  const emailLoginRejected = authenticateUser(
    INITIAL_MANAGED_USERS,
    'mahan.charkhii@gmail.com',
    'sham1405'
  );
  assert.equal(emailLoginRejected.ok, false);

  const customerByPhone = authenticateUser(INITIAL_MANAGED_USERS, '09123456789', '123456', 'phone');
  assert.equal(customerByPhone.ok, false);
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

test('runGatewayDiagnostics validates real runtime gateway configs', () => {
  const zarin = INITIAL_PAYMENT_GATEWAYS[0];
  const diagOk = runGatewayDiagnostics(zarin, 2000000);
  assert.equal(diagOk.ok, true);
  assert.equal(diagOk.feeAmount, 20000);

  const mellatDisabled = INITIAL_PAYMENT_GATEWAYS[2];
  const diagFail = runGatewayDiagnostics(mellatDisabled, 2000000);
  assert.equal(diagFail.ok, false);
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
  assert.equal(buildLivePreviewIframeUrl('cms'), '/page/terms?liveEdit=1');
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

test('product featureFlags filter active colors, sizes, specs and keep product purchasable', () => {
  const jewelryItem = {
    ...PRODUCTS[0],
    productType: 'jewelry' as const,
    featureFlags: {
      enableColors: false,
      enableSizes: false,
      enableSpecs: true,
    },
    colors: [
      { key: 'gold-beige', label: 'طلایی', hex: '#D9BC91', enabled: false },
    ],
    specs: [
      { label: 'عیار آبکاری', value: '۱۸ عیار', enabled: true },
      { label: 'کد کارگاهی', value: 'داخلی', enabled: false },
    ],
    variantStock: { default__تک‌سایز: 7 },
    inStock: true,
  };
  assert.equal(getActiveProductColors(jewelryItem)[0].key, 'default');
  assert.deepEqual(getActiveProductSizes(jewelryItem), ['تک‌سایز']);
  assert.deepEqual(
    getActiveProductSpecs(jewelryItem).map((s) => s.label),
    ['عیار آبکاری']
  );
  assert.equal(getTotalProductStock(jewelryItem), 7);
  assert.equal(isProductAvailable(jewelryItem), true);
  assert.equal(findFirstAvailableVariant(jewelryItem)?.size, 'تک‌سایز');
});

test('getProductTypePreset provides specialized specs for watch, hat, jewelry, and apparel', () => {
  const watchPreset = getProductTypePreset('watch');
  assert.equal(watchPreset.label, 'ساعت مچی');
  assert.ok(watchPreset.suggestedSpecs.some((s) => s.label.includes('موتور')));
  assert.ok(getProductTypePreset('hat').suggestedSpecs.some((s) => s.label.includes('الیاف')));
  assert.ok(getProductTypePreset('jewelry').suggestedSpecs.some((s) => s.label.includes('آبکاری')));
});

test('filterCustomerVisibleCoupons returns public and phone/email-matched exclusive coupons only', () => {
  const coupons = [
    {
      id: 'c-pub',
      code: 'PUBLIC5',
      campaignName: 'تخفیف عمومی',
      type: 'percent' as const,
      value: 5,
      scope: 'all' as const,
      startDate: '1405/01/01',
      endDate: '1406/01/01',
      minOrderAmount: 0,
      maxTotalUses: 100,
      usedCount: 0,
      totalDiscountGiven: 0,
      perUserLimit: 1,
      firstOrderOnly: false,
      active: true,
    },
    {
      id: 'c-phone',
      code: 'SHAM-RWD-PHONE',
      campaignName: 'کد اختصاصی موبایل',
      type: 'percent' as const,
      value: 10,
      scope: 'all' as const,
      startDate: '1405/01/01',
      endDate: '1406/01/01',
      minOrderAmount: 0,
      maxTotalUses: 1,
      usedCount: 0,
      totalDiscountGiven: 0,
      perUserLimit: 1,
      assignedCustomerEmail: '۰۹۱۲۳۴۵۶۷۸۹',
      firstOrderOnly: false,
      active: true,
    },
    {
      id: 'c-other',
      code: 'OTHER99',
      campaignName: 'کد مشتری دیگر',
      type: 'fixed' as const,
      value: 100000,
      scope: 'all' as const,
      startDate: '1405/01/01',
      endDate: '1406/01/01',
      minOrderAmount: 0,
      maxTotalUses: 1,
      usedCount: 0,
      totalDiscountGiven: 0,
      perUserLimit: 1,
      assignedCustomerEmail: '09998887766',
      firstOrderOnly: false,
      active: true,
    },
  ];
  const visible = filterCustomerVisibleCoupons(
    coupons,
    { email: '', phone: '09123456789' },
    0
  );
  assert.deepEqual(
    visible.map((c) => c.code),
    ['SHAM-RWD-PHONE', 'PUBLIC5']
  );
  assert.ok(LOYALTY_REWARD_TIERS.length >= 3);
});

test('resolveOrderLifecycleStage maps order status to 5-step purchase lifecycle accurately', () => {
  assert.equal(
    resolveOrderLifecycleStage({ status: 'pending_payment', paymentStatus: 'pending' }).currentStepIndex,
    0
  );
  assert.equal(
    resolveOrderLifecycleStage({ status: 'paid', paymentStatus: 'paid' }).currentStepIndex,
    1
  );
  assert.equal(
    resolveOrderLifecycleStage({ status: 'ready_to_ship', paymentStatus: 'paid' }).currentStepIndex,
    2
  );
  assert.equal(
    resolveOrderLifecycleStage({ status: 'shipped', paymentStatus: 'paid' }).currentStepIndex,
    3
  );
  assert.equal(
    resolveOrderLifecycleStage({ status: 'delivered', paymentStatus: 'paid' }).currentStepIndex,
    4
  );
  assert.equal(
    resolveOrderLifecycleStage({ status: 'cancelled', paymentStatus: 'refunded' }).isCancelledOrReturned,
    true
  );
});

test('calculateCustomerLoyaltyPointsEarned awards 1 point per 300,000 Toman and filters active tiers', () => {
  assert.equal(DEFAULT_LOYALTY_TOMAN_PER_POINT, 300_000);
  assert.equal(calculateCustomerLoyaltyPointsEarned(299_000), 0);
  assert.equal(calculateCustomerLoyaltyPointsEarned(300_000), 1);
  assert.equal(calculateCustomerLoyaltyPointsEarned(950_000), 3);
  assert.equal(calculateCustomerLoyaltyPointsEarned(1_000_000, 500_000), 2);

  const customTiers = [
    { ...LOYALTY_REWARD_TIERS[0], id: 't2', pointsRequired: 6, active: true },
    { ...LOYALTY_REWARD_TIERS[1], id: 't1', pointsRequired: 2, active: true },
    { ...LOYALTY_REWARD_TIERS[2], id: 't-off', pointsRequired: 1, active: false },
  ];
  const activeSorted = getActiveLoyaltyRewardTiers(customTiers);
  assert.deepEqual(
    activeSorted.map((t) => t.id),
    ['t1', 't2']
  );
});

test('calculateCrmLoyaltyPoints awards 1 CRM point per 1,000,000 Toman and classifies customer segments', () => {
  assert.equal(DEFAULT_CRM_TOMAN_PER_POINT, 1_000_000);
  assert.equal(calculateCrmLoyaltyPoints(999_999), 0);
  assert.equal(calculateCrmLoyaltyPoints(1_000_000), 1);
  assert.equal(calculateCrmLoyaltyPoints(12_500_000), 12);

  assert.equal(classifyCustomerSegmentByCrmPoints(10, 2, 5), 'vip');
  assert.equal(classifyCustomerSegmentByCrmPoints(3, 1, 10), 'loyal');
  assert.equal(classifyCustomerSegmentByCrmPoints(1, 2, 10), 'loyal');
  assert.equal(classifyCustomerSegmentByCrmPoints(12, 3, 120), 'vip');
  assert.equal(classifyCustomerSegmentByCrmPoints(1, 1, 120), 'inactive');
  assert.equal(classifyCustomerSegmentByCrmPoints(0, 1, 10), 'new');
});

test('computeCustomerAnalyticsReport computes channels, repeat intervals, and favorite products accurately', () => {
  const nowMs = Date.parse('2026-12-01T12:00:00Z');
  const vipUser = INITIAL_MANAGED_USERS.find((u) => u.role === 'vip-customer')!;
  const prodA = PRODUCTS[0];
  const prodB = PRODUCTS[1];

  const sampleOrders = [
    {
      ...INITIAL_ORDERS[0],
      id: 'ORD-101',
      buyerUserId: vipUser.id,
      buyerEmail: vipUser.email,
      buyerPhone: vipUser.phone,
      paymentMethod: 'زرین‌پال',
      shippingMethodName: 'پیک ویژه تهران',
      status: 'delivered' as const,
      paymentStatus: 'paid' as const,
      total: 6_000_000,
      createdAtIso: new Date(nowMs - 20 * 86400000).toISOString(),
      items: [
        {
          productId: prodA.id,
          name: prodA.name,
          colorKey: prodA.colors[0].key,
          colorLabel: prodA.colors[0].label,
          size: prodA.sizes[0],
          quantity: 2,
          price: 3_000_000,
        },
      ],
    },
    {
      ...INITIAL_ORDERS[0],
      id: 'ORD-102',
      buyerUserId: vipUser.id,
      buyerEmail: vipUser.email,
      buyerPhone: vipUser.phone,
      paymentMethod: 'زرین‌پال',
      shippingMethodName: 'پست پیشتاز',
      status: 'paid' as const,
      paymentStatus: 'paid' as const,
      total: 5_000_000,
      createdAtIso: new Date(nowMs - 5 * 86400000).toISOString(),
      items: [
        {
          productId: prodB.id,
          name: prodB.name,
          colorKey: prodB.colors[0].key,
          colorLabel: prodB.colors[0].label,
          size: prodB.sizes[0],
          quantity: 1,
          price: 5_000_000,
        },
      ],
    },
  ];

  const report = computeCustomerAnalyticsReport({
    users: [vipUser],
    orders: sampleOrders,
    products: PRODUCTS,
    analyticsEvents: [
      {
        id: 'ev-1',
        type: 'page_view',
        path: '/shop',
        source: 'google',
        sessionId: 'sess-a',
        timestamp: new Date(nowMs - 1000).toISOString(),
      },
      {
        id: 'ev-2',
        type: 'product_view',
        path: `/product/${prodA.slug}`,
        productId: prodA.id,
        source: 'social',
        sessionId: 'sess-b',
        timestamp: new Date(nowMs - 1000).toISOString(),
      },
    ],
    nowMs,
  });

  const userMetrics = report.perCustomer[vipUser.id];
  assert.equal(userMetrics.crmLoyaltyPoints, 11);
  assert.equal(userMetrics.recommendedSegment, 'vip');
  assert.equal(userMetrics.avgOrderIntervalDays, 15);
  assert.equal(userMetrics.daysSinceLastOrder, 5);
  assert.equal(userMetrics.preferredGateways[0], 'زرین‌پال');
  assert.equal(report.averageIntervalDays, 15);
  assert.equal(report.topPurchasedProducts[0].productId, prodA.id);
  assert.equal(report.topViewedProducts[0].productId, prodA.id);
});

test('computeUnreadReviewsSummary counts unread reviews by category and product accurately and decrements when read', () => {
  const sampleProducts = [
    {
      ...PRODUCTS[0],
      id: 'p-1',
      name: 'کت یک',
      category: 'women',
      categoryLabel: 'پوشاک زنانه',
      reviews: [
        { id: 'r1', author: 'علی', date: '1405/09/01', rating: 5, comment: 'عالی', status: 'pending' as const, isReadByAdmin: false },
        { id: 'r2', author: 'مریم', date: '1405/09/02', rating: 4, comment: 'خوب', status: 'approved' as const, isReadByAdmin: true },
      ],
    },
    {
      ...PRODUCTS[1],
      id: 'p-2',
      name: 'کیف دو',
      category: 'bags-shoes',
      categoryLabel: 'کیف و کفش',
      reviews: [
        { id: 'r3', author: 'سارا', date: '1405/09/03', rating: 5, comment: 'عالی بود', status: 'pending' as const },
      ],
    },
  ];
  const sum1 = computeUnreadReviewsSummary(sampleProducts);
  assert.equal(sum1.totalUnread, 2);
  assert.equal(sum1.byCategory['women'].unread, 1);
  assert.equal(sum1.byCategory['bags-shoes'].unread, 1);
  assert.equal(sum1.byProduct['p-1'].unread, 1);
  assert.equal(sum1.byProduct['p-2'].unread, 1);

  // Mark r1 as read
  const markedProducts = sampleProducts.map((p) =>
    p.id === 'p-1'
      ? { ...p, reviews: p.reviews.map((r) => (r.id === 'r1' ? { ...r, isReadByAdmin: true } : r)) }
      : p
  );
  const sum2 = computeUnreadReviewsSummary(markedProducts);
  assert.equal(sum2.totalUnread, 1);
  assert.equal(sum2.byCategory['women'].unread, 0);
  assert.equal(isReviewUnreadForAdmin(markedProducts[0].reviews[0]), false);
});

test('partitionAndSortTicketsByDate separates active tickets from closed/archived tickets grouped by date', () => {
  const res = partitionAndSortTicketsByDate([
    {
      id: 'TKT-100',
      subject: 'مشاوره سایز و استایل',
      status: 'in_progress',
      statusLabel: 'در حال پیگیری',
      createdAt: '۱۴۰۵/۰۹/۱۰ · ۱۲:۰۰',
      createdAtIso: '2026-12-01T08:00:00Z',
      updatedAt: '۱۴۰۵/۰۹/۱۰',
      userName: 'مینا',
      userEmail: 'm@example.com',
      messages: [],
    },
    {
      id: 'TKT-200',
      subject: 'پیگیری سفارش و ارسال',
      status: 'closed',
      statusLabel: 'بسته شده',
      createdAt: '۱۴۰۵/۰۹/۰۹ · ۱۰:۰۰',
      createdAtIso: '2026-11-30T08:00:00Z',
      updatedAt: '۱۴۰۵/۰۹/۰۹',
      archivedAt: '۱۴۰۵/۰۹/۰۹',
      userName: 'مینا',
      userEmail: 'm@example.com',
      messages: [],
    },
  ]);
  assert.equal(res.activeTickets.length, 1);
  assert.equal(res.activeTickets[0].status, 'in_progress');
  assert.equal(res.archivedTickets.length, 1);
  assert.equal(res.archivedByDate.length, 1);
  assert.equal(res.archivedByDate[0].dateLabel, '۱۴۰۵/۰۹/۰۹');
});

test('groupShippedOrdersByCustomerAndCategory groups shipped parcels by customer phone and category', () => {
  const prod = PRODUCTS[0];
  const sampleOrders = [
    {
      ...INITIAL_ORDERS[0],
      id: 'SH-1',
      status: 'shipped' as const,
      buyerName: 'زهرا کریمی',
      buyerPhone: '09120001122',
      postalTrackingCode: '99887766',
      items: [{ productId: prod.id, name: prod.name, colorLabel: 'آبی', size: 'M', quantity: 1, price: prod.price }],
    },
    {
      ...INITIAL_ORDERS[0],
      id: 'SH-2',
      status: 'delivered' as const,
      buyerName: 'زهرا کریمی',
      buyerPhone: '۰۹۱۲۰۰۰۱۱۲۲',
      postalTrackingCode: '99887799',
      items: [{ productId: prod.id, name: prod.name, colorLabel: 'آبی', size: 'L', quantity: 1, price: prod.price }],
    },
  ];
  const groups = groupShippedOrdersByCustomerAndCategory(sampleOrders, PRODUCTS, {
    category: prod.categoryLabel,
    search: '09120001122',
  });
  assert.equal(groups.length, 1);
  assert.equal(groups[0].orders.length, 2);
  assert.ok(groups[0].categories.includes(prod.categoryLabel));
});

test('card-to-card gateway diagnostics and checkout receipt validation work correctly', () => {
  const cardGw = INITIAL_PAYMENT_GATEWAYS.find((g) => isCardToCardGateway(g))!;
  assert.ok(cardGw);
  const diag = runGatewayDiagnostics(cardGw, 500000);
  assert.equal(diag.ok, true);

  const missingReceipt = validateCardToCardCheckout({ cardReceiptImageUrl: '', cardReceiptText: '' });
  assert.equal(missingReceipt.ok, false);

  const okByText = validateCardToCardCheckout({ cardReceiptText: 'کد پیگیری 884422 کارت 6219' });
  assert.equal(okByText.ok, true);

  const okByImage = validateCardToCardCheckout({ cardReceiptImageUrl: '/uploads/receipts/r1.jpg' });
  assert.equal(okByImage.ok, true);

  const blankText = validateCardToCardCheckout({ cardReceiptImageUrl: '   ', cardReceiptText: '   \n ' });
  assert.equal(blankText.ok, false);

  const shortText = validateCardToCardCheckout({ cardReceiptText: '12' });
  assert.equal(shortText.ok, false);
});

test('responsive media frame helper resolves per-device overrides and builds CSS variables safely', () => {
  const frame = {
    autoFit: true,
    desktop: { widthPct: 85, heightPx: 540, objectFit: 'cover' as const, objectPosition: 'top' as const },
    tablet: { widthPct: 92, heightPx: 420, objectFit: 'contain' as const },
    mobile: { widthPct: 100, maxHeightPx: 360, objectFit: 'contain' as const, borderRadiusPx: 18, scalePct: 95 },
  };
  const resolvedMobile = resolveMediaFrameForViewport(frame, 'mobile');
  assert.equal(resolvedMobile.widthPct, 100);
  assert.equal(resolvedMobile.maxHeightPx, 360);
  assert.equal(resolvedMobile.objectFit, 'contain');
  assert.equal(resolvedMobile.borderRadiusPx, 18);
  assert.equal(resolvedMobile.scalePct, 95);

  const vars = buildResponsiveMediaCssVars(frame);
  assert.equal(vars['--sm-w-d'], '85%');
  assert.equal(vars['--sm-h-d'], '540px');
  assert.equal(vars['--sm-fit-t'], 'contain');
  assert.equal(vars['--sm-mh-m'], '360px');
  assert.equal(vars['--sm-r-m'], '18px');
  assert.equal(vars['--sm-scale-m'], '0.95');
});

test('element transform style resolves per-viewport mobile/desktop positions and dimensions', () => {
  const styleOverride = {
    widthPx: 260,
    minHeightPx: 52,
    offsetX: 12,
    offsetY: -8,
    fontSizePx: 16,
    mobile: {
      widthPx: 180,
      offsetX: -14,
      offsetY: 20,
      fontSizePx: 14,
      scalePct: 105,
    },
  };
  const mergedMobile = mergeElementStyleForViewport(styleOverride, 'mobile');
  assert.equal(mergedMobile.widthPx, 180);
  assert.equal(mergedMobile.offsetX, -14);
  assert.equal(mergedMobile.offsetY, 20);
  assert.equal(mergedMobile.minHeightPx, 52);

  const cssMobile = resolveElementTransformStyle(styleOverride, 'mobile');
  assert.ok(cssMobile);
  assert.equal(cssMobile?.width, '180px');
  assert.equal(cssMobile?.fontSize, '14px');
  assert.equal(cssMobile?.transform, 'translate(-14px, 20px) scale(1.05)');

  const cssDesktop = resolveElementTransformStyle(styleOverride, 'desktop');
  assert.equal(cssDesktop?.width, '260px');
  assert.equal(cssDesktop?.transform, 'translate(12px, -8px)');
});

test('shouldShowStartupAd & resolveBannerCinematicClass handle gating and presets accurately', () => {
  assert.equal(shouldShowStartupAd(undefined, {}), false);
  assert.equal(
    shouldShowStartupAd({ enabled: false, title: 'تست' }, { forcePreview: true }),
    true
  );
  assert.equal(
    shouldShowStartupAd({ enabled: true, title: 'تست' }, { isLiveEditRequested: true }),
    false
  );
  assert.equal(
    shouldShowStartupAd(
      { enabled: true, title: 'تست', frequency: 'once-per-session' },
      { seenInSession: true }
    ),
    false
  );
  assert.equal(
    shouldShowStartupAd(
      { enabled: true, title: 'تست', frequency: 'once-per-day' },
      { lastSeenDate: '2026-12-17', todayDate: '2026-12-17' }
    ),
    false
  );
  assert.equal(
    shouldShowStartupAd(
      { enabled: true, title: 'تست', frequency: 'every-visit' },
      { seenInSession: true }
    ),
    true
  );

  assert.equal(resolveBannerCinematicClass('gold-shimmer', true), 'sham-anim-cinematic-fade sham-shimmer-sweep');
  assert.equal(resolveBannerCinematicClass('curtain-unveil', false), 'sham-anim-curtain-unveil');
});

test('image slot guides define exact pixel specs per slot and buildResponsiveMediaCssVars prefers widthPx over legacy widthPct', () => {
  const heroGuide = getImageSlotGuide('hero-slide');
  assert.equal(heroGuide.desktop.widthPx, 1920);
  assert.equal(heroGuide.desktop.heightPx, 760);
  assert.equal(heroGuide.mobile.widthPx, 780);
  assert.equal(heroGuide.mobile.heightPx, 720);

  const productGuide = getImageSlotGuide('product-main');
  assert.equal(productGuide.desktop.widthPx, 1000);
  assert.equal(productGuide.desktop.heightPx, 1250);
  assert.ok(Object.keys(IMAGE_SLOT_GUIDES).length >= 12);

  const pixelFrame = {
    autoFit: true,
    desktop: { widthPx: 1200, widthPct: 90, heightPx: 680, borderRadiusPx: 20 },
    mobile: { widthPx: 360, heightPx: 420 },
  };
  const vars = buildResponsiveMediaCssVars(pixelFrame);
  assert.equal(vars['--sm-w-d'], '1200px');
  assert.equal(vars['--sm-h-d'], '680px');
  assert.equal(vars['--sm-w-m'], '360px');
  assert.equal(vars['--sm-h-m'], '420px');

  const exactMsg = formatUploadedImageDimensionNotice('category-card', { width: 600, height: 600 }, 'desktop');
  assert.ok(exactMsg.includes('600×600'));
  assert.ok(exactMsg.includes('متناسب'));
});

test('resolveMediaImageForViewport resolves device-specific image URLs cleanly with desktop fallback', () => {
  const frame = {
    autoFit: true,
    desktop: { imageUrl: '/uploads/hero-desktop.jpg', widthPx: 1920, heightPx: 760 },
    tablet: { imageUrl: '/uploads/hero-tablet.jpg', widthPx: 1024, heightPx: 560 },
    mobile: { imageUrl: '/uploads/hero-mobile.jpg', widthPx: 780, heightPx: 720 },
  };
  assert.equal(resolveMediaImageForViewport('/fallback.jpg', frame, 'desktop'), '/uploads/hero-desktop.jpg');
  assert.equal(resolveMediaImageForViewport('/fallback.jpg', frame, 'tablet'), '/uploads/hero-tablet.jpg');
  assert.equal(resolveMediaImageForViewport('/fallback.jpg', frame, 'mobile'), '/uploads/hero-mobile.jpg');

  const onlyDesktopFrame = {
    autoFit: true,
    desktop: { imageUrl: '/uploads/hero-desktop.jpg' },
    mobile: {},
  };
  assert.equal(resolveMediaImageForViewport('/fallback.jpg', onlyDesktopFrame, 'mobile'), '/uploads/hero-desktop.jpg');
  assert.equal(resolveMediaImageForViewport('/fallback.jpg', undefined, 'mobile'), '/fallback.jpg');
});

test('mergeElementStyleForViewport & resolveElementTransformStyle respect mobile hideOnViewport and textAlign', () => {
  const override = {
    bgColor: '#FAF5EC',
    textAlign: 'right' as const,
    mobile: {
      bgColor: '#0A1830',
      textColor: '#FAF5EC',
      textAlign: 'center' as const,
      hideOnViewport: true,
      paddingY: 20,
    },
  };
  const desktopEff = mergeElementStyleForViewport(override, 'desktop');
  assert.equal(desktopEff.bgColor, '#FAF5EC');
  assert.equal(desktopEff.textAlign, 'right');
  assert.equal(desktopEff.hideOnViewport, undefined);

  const mobileEff = mergeElementStyleForViewport(override, 'mobile');
  assert.equal(mobileEff.bgColor, '#0A1830');
  assert.equal(mobileEff.textColor, '#FAF5EC');
  assert.equal(mobileEff.textAlign, 'center');
  assert.equal(mobileEff.hideOnViewport, true);
  assert.equal(mobileEff.paddingY, 20);

  const mobileStyle = resolveElementTransformStyle(override, 'mobile');
  assert.equal(mobileStyle?.display, 'none');
  assert.equal(mobileStyle?.textAlign, 'center');
});

test('blog helpers filter published posts by category, tag, and search query', () => {
  const posts = [
    {
      id: 'b1',
      slug: 'post-1',
      title: 'اصول ست‌کردن کت بلیزر',
      excerpt: 'راهنمای کامل کت بلیزر و ابریشم',
      content: 'متن بلند درباره کت بلیزر کرپ مازراتی',
      category: 'استایل و مد',
      tags: ['کت بلیزر', 'مینیمال'],
      author: 'تحریریه شَـم',
      coverImage: '/a.jpg',
      publishedAt: '۱۴۰۵/۰۹/۱۰',
      createdAtIso: '2026-12-01T10:00:00.000Z',
      status: 'published' as const,
      featured: true,
    },
    {
      id: 'b2',
      slug: 'post-2',
      title: 'پیش‌نویس محرمانه',
      excerpt: 'نباید نمایش داده شود',
      content: 'تست',
      category: 'استایل و مد',
      tags: ['تست'],
      author: 'ادمین',
      coverImage: '/b.jpg',
      publishedAt: '۱۴۰۵/۰۹/۱۲',
      createdAtIso: '2026-12-03T10:00:00.000Z',
      status: 'draft' as const,
    },
  ];
  assert.equal(filterAndSearchBlogPosts(posts).length, 1);
  assert.equal(filterAndSearchBlogPosts(posts, { includeDrafts: true }).length, 2);
  assert.equal(filterAndSearchBlogPosts(posts, { tag: 'مینیمال' }).length, 1);
  assert.equal(filterAndSearchBlogPosts(posts, { search: 'ابریشم' }).length, 1);
  assert.equal(filterAndSearchBlogPosts(posts, { search: 'ناموجود' }).length, 0);
  assert.ok(estimateBlogReadingMinutes('کلمه '.repeat(350)) >= 2);
});

test('RMA validation and lifecycle stage resolve customer return/exchange workflow accurately', () => {
  const paidOrder = {
    ...INITIAL_ORDERS[0],
    status: 'delivered' as const,
    paymentStatus: 'paid' as const,
    items: [
      {
        productId: PRODUCTS[0].id,
        name: PRODUCTS[0].name,
        colorLabel: 'آبی آسمانی',
        size: 'M',
        quantity: 1,
        price: PRODUCTS[0].price,
      },
    ],
  };
  assert.equal(isOrderEligibleForRma(paidOrder), true);
  assert.equal(isOrderEligibleForRma({ status: 'pending_payment', paymentStatus: 'pending' }), false);

  const missingDesiredSize = validateRmaRequestInput({
    order: paidOrder,
    productId: PRODUCTS[0].id,
    currentSize: 'M',
    requestType: 'exchange',
    reason: 'سایز M کمی تنگ است',
    desiredSize: '',
  });
  assert.equal(missingDesiredSize.ok, false);

  const validExchange = validateRmaRequestInput({
    order: paidOrder,
    productId: PRODUCTS[0].id,
    currentSize: 'M',
    requestType: 'exchange',
    reason: 'تعویض به سایز بزرگ‌تر',
    desiredSize: 'L',
  });
  assert.equal(validExchange.ok, true);
  assert.equal(validExchange.matchedItem?.price, PRODUCTS[0].price);

  const stage = resolveRmaLifecycleStage('received_inspecting');
  assert.equal(stage.currentStepIndex, 2);
  assert.equal(stage.isRejected, false);
  assert.equal(resolveRmaLifecycleStage('rejected').isRejected, true);
});

test('complementary products engine prioritizes linked related & upsell products for PDP and Cart', () => {
  const blazer = PRODUCTS[0]; // relatedProductIds: ['cream-silk-blouse', 'ivory-structured-handbag']
  const pdpComplements = buildComplementaryProductsForProduct(blazer, PRODUCTS, 4);
  assert.ok(pdpComplements.length >= 2);
  assert.equal(pdpComplements[0].id, 'cream-silk-blouse');
  assert.equal(pdpComplements[1].id, 'ivory-structured-handbag');
  assert.ok(!pdpComplements.some((p) => p.id === blazer.id));

  const cartComplements = buildComplementaryProductsForCart(
    [{ productId: blazer.id, colorKey: 'sky-blue', colorLabel: 'آبی آسمانی', size: 'M', quantity: 1 }],
    PRODUCTS,
    4
  );
  assert.ok(cartComplements.length > 0);
  assert.ok(!cartComplements.some((p) => p.id === blazer.id));
  assert.equal(cartComplements[0].id, 'cream-silk-blouse');
});

test('resolveMediaFrameForViewport preserves free manual pixel dimensions without 40px forcing', () => {
  const manualSmallFrame = {
    autoFit: true,
    desktop: { widthPx: 18, heightPx: 24, maxHeightPx: 30, borderRadiusPx: 4 },
    mobile: { widthPx: 85, heightPx: 140 },
  };
  const desktopSpec = resolveMediaFrameForViewport(manualSmallFrame, 'desktop');
  assert.equal(desktopSpec.widthPx, 18);
  assert.equal(desktopSpec.heightPx, 24);
  assert.equal(desktopSpec.maxHeightPx, 30);

  const mobileSpec = resolveMediaFrameForViewport(manualSmallFrame, 'mobile');
  assert.equal(mobileSpec.widthPx, 85);
  assert.equal(mobileSpec.heightPx, 140);

  assert.equal(hasManualMediaDimensions(manualSmallFrame, 'desktop'), true);
  assert.equal(hasManualMediaDimensions(manualSmallFrame, 'mobile'), true);
  assert.equal(hasManualMediaDimensions({ autoFit: true }, 'desktop'), false);

  const vars = buildResponsiveMediaCssVars(manualSmallFrame);
  assert.equal(vars['--sm-w-d'], '18px');
  assert.equal(vars['--sm-h-d'], '24px');
  assert.equal(vars['--sm-w-m'], '85px');
  assert.equal(vars['--sm-h-m'], '140px');
});

test('groupAndFilterProductsByCategoryLadder builds category ladder and filters hierarchically', () => {
  const categories = [
    {
      id: 'cat-women',
      slug: 'women',
      name: 'پوشاک زنانه',
      description: '',
      image: '',
      parentId: null,
      order: 1,
      active: true,
      showInHeader: true,
      showOnHome: true,
      seoTitle: '',
      seoDescription: '',
    },
    {
      id: 'cat-men',
      slug: 'men',
      name: 'پوشاک مردانه',
      description: '',
      image: '',
      parentId: null,
      order: 2,
      active: true,
      showInHeader: true,
      showOnHome: true,
      seoTitle: '',
      seoDescription: '',
    },
    {
      id: 'sub-blazers',
      slug: 'blazers',
      name: 'کت و بلیزر',
      description: '',
      image: '',
      parentId: 'cat-women',
      order: 1,
      active: true,
      showInHeader: true,
      showOnHome: false,
      seoTitle: '',
      seoDescription: '',
    },
  ];
  const sampleProducts = [
    { ...PRODUCTS[0], id: 'p-w1', category: 'women' as const, categoryLabel: 'پوشاک زنانه', subcategoryId: 'blazers' },
    { ...PRODUCTS[1], id: 'p-m1', category: 'men' as const, categoryLabel: 'پوشاک مردانه' },
  ];

  const all = groupAndFilterProductsByCategoryLadder(sampleProducts, categories, 'all', 'all');
  assert.equal(all.filteredProducts.length, 2);
  assert.equal(all.groups.length, 2);
  assert.equal(all.ladderOptions.length, 2);
  assert.equal(all.ladderOptions[0].subcategories[0].slug, 'blazers');

  const womenOnly = groupAndFilterProductsByCategoryLadder(sampleProducts, categories, 'women', 'all');
  assert.equal(womenOnly.filteredProducts.length, 1);
  assert.equal(womenOnly.filteredProducts[0].id, 'p-w1');

  const subOnly = groupAndFilterProductsByCategoryLadder(sampleProducts, categories, 'women', 'blazers');
  assert.equal(subOnly.filteredProducts.length, 1);
  assert.equal(subOnly.groups[0].subcategories[0].subCategoryTitle, 'کت و بلیزر');
});

test('blogSanitizer enforces strict URL/video safety, sanitizes all 16 block types, and handles scheduled visibility', () => {
  assert.equal(sanitizeBlogUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeBlogUrl('  JaVaScRiPt:alert(document.cookie)'), '');
  assert.equal(sanitizeBlogUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeBlogUrl('vbscript:msgbox(1)'), '');
  assert.equal(sanitizeBlogUrl('/uploads/cover-1.webp'), '/uploads/cover-1.webp');
  assert.equal(sanitizeBlogUrl('https://shamgallery.ir/shop'), 'https://shamgallery.ir/shop');

  assert.deepEqual(parseSafeVideoSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), {
    kind: 'embed',
    src: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
  });
  assert.deepEqual(parseSafeVideoSource('https://www.aparat.com/v/abc123'), {
    kind: 'embed',
    src: 'https://www.aparat.com/video/video/embed/videohash/abc123/vt/frame',
  });
  assert.equal(parseSafeVideoSource('javascript:alert(1)'), null);

  const allTypes = [
    'paragraph',
    'heading',
    'image',
    'gallery',
    'video',
    'link',
    'table',
    'quote',
    'list',
    'columns',
    'divider',
    'button',
    'products',
    'collection',
    'banner',
    'size-guide',
  ] as const;

  const built = allTypes.map((t) => createDefaultBlogBlock(t, 'fa'));
  assert.equal(built.length, 16);
  const sanitizedBlocks = sanitizeBlogBlocks(built);
  assert.equal(sanitizedBlocks.length, 16);

  const xssPost = sanitizeBlogPostRecord({
    id: 'post-xss',
    title: 'تست امنیت',
    slug: 'xss-check',
    coverImage: 'javascript:alert(1)',
    blocks: [
      { id: 'b-link', type: 'link', title: 'کلیک', url: 'javascript:alert(1)' },
      { id: 'b-btn', type: 'button', label: 'مشاهده', url: 'data:text/html,xss' },
      { id: 'b-p', type: 'paragraph', text: 'متن امن فارسی' },
    ],
  });
  assert.ok(xssPost);
  assert.equal(xssPost!.coverImage, '');
  assert.equal((xssPost!.blocks![0] as { url: string }).url, '');
  assert.equal((xssPost!.blocks![1] as { url?: string }).url || '', '');
  assert.ok(extractPlainTextFromBlocks(xssPost!.blocks!).includes('متن امن فارسی'));

  const converted = blocksFromPlainContent('پاراگراف اول\n\nپاراگراف دوم');
  assert.equal(converted.length, 2);

  const now = Date.parse('2026-12-18T12:00:00Z');
  assert.equal(
    isBlogPostPubliclyVisible(
      { ...xssPost!, status: 'published' },
      now
    ),
    true
  );
  assert.equal(
    isBlogPostPubliclyVisible(
      { ...xssPost!, status: 'draft' },
      now
    ),
    false
  );
  assert.equal(
    isBlogPostPubliclyVisible(
      { ...xssPost!, status: 'scheduled', scheduledAt: '2026-12-20T12:00:00Z' },
      now
    ),
    false
  );
  assert.equal(
    isBlogPostPubliclyVisible(
      { ...xssPost!, status: 'scheduled', scheduledAt: '2026-12-17T12:00:00Z' },
      now
    ),
    true
  );
});


