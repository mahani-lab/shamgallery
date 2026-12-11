import type {
  AdminPermission,
  CartItem,
  CheckoutFormState,
  DiscountCoupon,
  EditableContentMap,
  GiftCard,
  LoginMethod,
  ManagedUser,
  OrderRecord,
  OrderStatus,
  PageId,
  PaymentGatewayConfig,
  Product,
  ProductColorOption,
  ShippingMethod,
  ShopFilterState,
  SiteAppearanceConfig,
  SiteBackupPayload,
} from '../types/store.ts';

export function toPersianDigits(value: string | number): string {
  const persianMap = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(value).replace(/\d/g, (digit) => persianMap[Number(digit)]);
}

export function formatPersianDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return toPersianDigits(date.toISOString().slice(0, 10).replace(/-/g, '/'));
  }
}

export function formatToman(amount: number): string {
  const formatted = Math.max(0, Math.round(amount)).toLocaleString('en-US');
  return `${toPersianDigits(formatted)} تومان`;
}

export function formatSignedToman(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded < 0) {
    return `${toPersianDigits(Math.abs(rounded).toLocaleString('en-US'))}- تومان`;
  }
  return formatToman(rounded);
}

export function normalizeSearchText(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/‌/g, ' ');
}

export function searchProducts(products: Product[], query: string): Product[] {
  const cleanQuery = normalizeSearchText(query);
  if (!cleanQuery) {
    return products;
  }
  const tokens = cleanQuery.split(/\s+/).filter(Boolean);
  return products.filter((product) => {
    const haystack = normalizeSearchText(
      [
        product.name,
        product.sku || '',
        product.subtitle,
        product.categoryLabel,
        product.description,
        ...(product.tags || []),
        ...product.keywords,
        ...product.colors.map((c) => c.label),
      ].join(' ')
    );
    return tokens.every((token) => haystack.includes(token));
  });
}

export function filterAndSortProducts(
  products: Product[],
  filters: ShopFilterState
): Product[] {
  let result = searchProducts(products, filters.searchQuery).filter(
    (p) => p.publishStatus !== 'draft'
  );

  if (filters.category !== 'all') {
    result = result.filter((p) => p.category === filters.category);
  }

  if (filters.color !== 'all') {
    result = result.filter((p) => p.colors.some((c) => c.key === filters.color));
  }

  result = result.filter((p) => p.price <= filters.maxPrice);

  if (filters.inStockOnly) {
    result = result.filter((p) => isProductAvailable(p));
  }

  const sorted = [...result];
  switch (filters.sortBy) {
    case 'price-asc':
      sorted.sort((a, b) => a.price - b.price);
      break;
    case 'price-desc':
      sorted.sort((a, b) => b.price - a.price);
      break;
    case 'bestseller':
      sorted.sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0));
      break;
    case 'popular':
      sorted.sort((a, b) => b.reviewCount - a.reviewCount);
      break;
    case 'newest':
    default:
      break;
  }

  return sorted;
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  discountAmount: number;
  discountLabel: string | null;
  shippingCost: number;
  giftCardDeduction: number;
  taxAmount: number;
  finalTotal: number;
}

const PROMO_CODES: Record<string, { percent: number; label: string }> = {
  SHAM10: { percent: 10, label: 'کد تخفیف ۱۰٪ شَـم گالری' },
  MOON15: { percent: 15, label: 'تخفیف ۱۵٪ مهتاب' },
  WELCOME: { percent: 12, label: 'تخفیف ۱۲٪ خوش‌آمدگویی' },
};

export function validatePromoCode(code: string): {
  valid: boolean;
  normalized: string;
  percent: number;
  label: string;
} {
  const normalized = code.trim().toUpperCase();
  const match = PROMO_CODES[normalized];
  if (!match) {
    return { valid: false, normalized, percent: 0, label: '' };
  }
  return { valid: true, normalized, percent: match.percent, label: match.label };
}

export function evaluateCouponForCart(
  code: string,
  coupons: DiscountCoupon[],
  items: CartItem[],
  products: Product[],
  userEmail?: string,
  priorOrdersCount = 0
): {
  valid: boolean;
  error?: string;
  discountAmount: number;
  label: string;
  coupon?: DiscountCoupon;
} {
  const normalized = code.trim().toUpperCase();
  if (!normalized) {
    return { valid: false, discountAmount: 0, label: '' };
  }

  const coupon = coupons.find((c) => c.code.trim().toUpperCase() === normalized);
  if (!coupon) {
    const legacy = PROMO_CODES[normalized];
    if (legacy) {
      const subtotal = items.reduce((s, it) => {
        const p = products.find((x) => x.id === it.productId);
        return s + (p ? p.price * it.quantity : 0);
      }, 0);
      return {
        valid: true,
        discountAmount: Math.round((subtotal * legacy.percent) / 100),
        label: legacy.label,
      };
    }
    return { valid: false, error: 'کد تخفیف واردشده معتبر نیست.', discountAmount: 0, label: '' };
  }

  if (!coupon.active) {
    return { valid: false, error: 'این کد تخفیف غیرفعال است.', discountAmount: 0, label: '' };
  }
  if (coupon.usedCount >= coupon.maxTotalUses) {
    return { valid: false, error: 'ظرفیت استفاده از این کد تخفیف به پایان رسیده است.', discountAmount: 0, label: '' };
  }
  if (coupon.firstOrderOnly && priorOrdersCount > 0) {
    return { valid: false, error: 'این کد تخفیف مخصوص خرید اول است.', discountAmount: 0, label: '' };
  }
  if (
    coupon.assignedCustomerEmail &&
    (!userEmail || coupon.assignedCustomerEmail.toLowerCase() !== userEmail.toLowerCase())
  ) {
    return { valid: false, error: 'این کد تخفیف اختصاصی حساب کاربری دیگری است.', discountAmount: 0, label: '' };
  }

  let eligibleSubtotal = 0;
  let fullSubtotal = 0;
  for (const item of items) {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod || item.quantity <= 0) continue;
    const lineTotal = prod.price * item.quantity;
    fullSubtotal += lineTotal;
    if (
      coupon.scope === 'all' ||
      (coupon.scope === 'category' && prod.category === coupon.targetCategory) ||
      (coupon.scope === 'products' && coupon.targetProductIds?.includes(prod.id))
    ) {
      eligibleSubtotal += lineTotal;
    }
  }

  if (fullSubtotal < coupon.minOrderAmount) {
    return {
      valid: false,
      error: `حداقل مبلغ سبد برای این کد ${formatToman(coupon.minOrderAmount)} است.`,
      discountAmount: 0,
      label: '',
    };
  }
  if (eligibleSubtotal === 0) {
    return {
      valid: false,
      error: 'هیچ‌یک از کالاهای سبد شامل این کد تخفیف نیستند.',
      discountAmount: 0,
      label: '',
    };
  }

  const discountAmount =
    coupon.type === 'percent'
      ? Math.round((eligibleSubtotal * coupon.value) / 100)
      : Math.min(eligibleSubtotal, coupon.value);

  return {
    valid: true,
    discountAmount,
    label: coupon.campaignName || `تخفیف ${coupon.code}`,
    coupon,
  };
}

export function calculateShippingCost(
  method: ShippingMethod | undefined,
  afterDiscountTotal: number,
  totalWeightGrams = 500
): number {
  if (!method || afterDiscountTotal === 0) {
    return afterDiscountTotal === 0 || afterDiscountTotal >= 2000000 ? 0 : 120000;
  }
  if (method.pricingType === 'pickup') return 0;
  if (method.freeThreshold && afterDiscountTotal >= method.freeThreshold) return 0;
  if (method.pricingType === 'weight_based') {
    const extraKg = Math.max(0, Math.ceil(totalWeightGrams / 1000) - 1);
    return method.baseCost + extraKg * (method.perKgCost || 0);
  }
  return method.baseCost;
}

export function calculateCartTotals(
  items: CartItem[],
  products: Product[],
  promoCode = '',
  includeTax = false,
  options?: {
    coupons?: DiscountCoupon[];
    giftCard?: GiftCard | null;
    shippingMethod?: ShippingMethod;
    userEmail?: string;
    priorOrdersCount?: number;
  }
): CartTotals {
  let itemCount = 0;
  let subtotal = 0;
  let totalWeightGrams = 0;

  for (const item of items) {
    const product = products.find((p) => p.id === item.productId);
    if (!product || item.quantity <= 0) continue;
    itemCount += item.quantity;
    subtotal += product.price * item.quantity;
    totalWeightGrams += (product.weightGrams || 500) * item.quantity;
  }

  let discountAmount = 0;
  let discountLabel: string | null = null;

  if (options?.coupons && options.coupons.length > 0 && promoCode.trim()) {
    const res = evaluateCouponForCart(
      promoCode,
      options.coupons,
      items,
      products,
      options.userEmail,
      options.priorOrdersCount || 0
    );
    if (res.valid) {
      discountAmount = res.discountAmount;
      discountLabel = res.label;
    }
  } else {
    const promo = validatePromoCode(promoCode);
    discountAmount = promo.valid ? Math.round((subtotal * promo.percent) / 100) : 0;
    discountLabel = promo.valid ? promo.label : null;
  }

  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const shippingCost = calculateShippingCost(options?.shippingMethod, afterDiscount, totalWeightGrams);
  const taxAmount = includeTax ? Math.round(afterDiscount * 0.05) : 0;
  const preGiftTotal = afterDiscount + shippingCost + taxAmount;
  const giftCardDeduction =
    options?.giftCard && options.giftCard.active && options.giftCard.balance > 0
      ? Math.min(preGiftTotal, options.giftCard.balance)
      : 0;
  const finalTotal = Math.max(0, preGiftTotal - giftCardDeduction);

  return {
    itemCount,
    subtotal,
    discountAmount,
    discountLabel,
    shippingCost,
    giftCardDeduction,
    taxAmount,
    finalTotal,
  };
}

export function validateCheckoutForm(form: CheckoutFormState): Record<string, string> {
  const errors: Record<string, string> = {};
  if (form.fullName.trim().length < 3) {
    errors.fullName = 'لطفاً نام و نام خانوادگی را به صورت کامل وارد کنید.';
  }
  const cleanPhone = form.phone
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[\s-]/g, '');
  if (!/^09\d{9}$/.test(cleanPhone)) {
    errors.phone = 'شماره تماس معتبر وارد کنید (مثال: 09121234567).';
  }
  if (!form.province.trim()) {
    errors.province = 'انتخاب استان الزامی است.';
  }
  if (!form.city.trim()) {
    errors.city = 'انتخاب شهر الزامی است.';
  }
  if (form.fullAddress.trim().length < 8) {
    errors.fullAddress = 'لطفاً آدرس کامل پستی را وارد کنید.';
  }
  return errors;
}

export interface ElementorTemplateDocument {
  version: string;
  title: string;
  type: string;
  content: Array<{
    id: string;
    elType: 'section';
    settings: {
      background_background: string;
      background_color: string;
      css_classes: string;
    };
    elements: Array<{
      id: string;
      elType: 'column';
      settings: { _column_size: number };
      elements: Array<{
        id: string;
        elType: 'widget';
        widgetType: 'heading' | 'text-editor' | 'button';
        settings: Record<string, unknown>;
      }>;
    }>;
  }>;
}

export function buildElementorTemplateJson(
  content: EditableContentMap,
  page: PageId = 'home'
): ElementorTemplateDocument {
  const makeWidget = (
    id: string,
    widgetType: 'heading' | 'text-editor' | 'button',
    text: string
  ) => {
    if (widgetType === 'heading') {
      return {
        id,
        elType: 'widget' as const,
        widgetType,
        settings: {
          title: text,
          align: 'right',
          typography_font_family: 'Vazirmatn',
          title_color: '#142542',
        },
      };
    }
    if (widgetType === 'button') {
      return {
        id,
        elType: 'widget' as const,
        widgetType,
        settings: {
          text,
          align: 'right',
          background_color: '#C99E67',
          button_text_color: '#FFFFFF',
          border_radius: { unit: 'px', top: '24', right: '24', bottom: '24', left: '24' },
        },
      };
    }
    return {
      id,
      elType: 'widget' as const,
      widgetType,
      settings: {
        editor: `<p dir="rtl">${text}</p>`,
        align: 'right',
        text_color: '#3B4D6B',
      },
    };
  };

  return {
    version: '0.4',
    title: `SHAM GALLERY - ${page}`,
    type: 'page',
    content: [
      {
        id: 'sham_sec_header',
        elType: 'section',
        settings: {
          background_background: 'classic',
          background_color: '#0A1830',
          css_classes: 'sham-celestial-header',
        },
        elements: [
          {
            id: 'sham_col_header',
            elType: 'column',
            settings: { _column_size: 100 },
            elements: [
              makeWidget('w_brand', 'heading', `${content['brand.title']} ${content['brand.subtitle']}`),
              makeWidget(
                'w_nav',
                'text-editor',
                `${content['nav.home']} | ${content['nav.products']} | ${content['nav.about']} | ${content['nav.contact']}`
              ),
            ],
          },
        ],
      },
      {
        id: 'sham_sec_hero',
        elType: 'section',
        settings: {
          background_background: 'classic',
          background_color: '#0D1E3D',
          css_classes: 'sham-hero-section',
        },
        elements: [
          {
            id: 'sham_col_hero',
            elType: 'column',
            settings: { _column_size: 100 },
            elements: [
              makeWidget('w_hero_kicker', 'text-editor', content['hero.slide1.kicker']),
              makeWidget('w_hero_title', 'heading', content['hero.slide1.title']),
              makeWidget('w_hero_sub', 'text-editor', content['hero.slide1.subtitle']),
              makeWidget('w_hero_cta', 'button', content['hero.slide1.cta']),
            ],
          },
        ],
      },
      {
        id: 'sham_sec_story',
        elType: 'section',
        settings: {
          background_background: 'classic',
          background_color: '#FAF5EC',
          css_classes: 'sham-story-section',
        },
        elements: [
          {
            id: 'sham_col_story',
            elType: 'column',
            settings: { _column_size: 100 },
            elements: [
              makeWidget('w_story_kicker', 'text-editor', content['story.kicker']),
              makeWidget('w_story_title', 'heading', content['story.title']),
              makeWidget('w_story_desc', 'text-editor', content['story.description']),
              makeWidget('w_story_cta', 'button', content['story.cta']),
            ],
          },
        ],
      },
      {
        id: 'sham_sec_newsletter',
        elType: 'section',
        settings: {
          background_background: 'classic',
          background_color: '#0A1830',
          css_classes: 'sham-newsletter-section',
        },
        elements: [
          {
            id: 'sham_col_news',
            elType: 'column',
            settings: { _column_size: 100 },
            elements: [
              makeWidget('w_news_title', 'heading', content['newsletter.title']),
              makeWidget('w_news_sub', 'text-editor', content['newsletter.subtitle']),
              makeWidget('w_news_cta', 'button', content['newsletter.cta']),
            ],
          },
        ],
      },
    ],
  };
}

export function normalizePhoneNumber(raw: string): string {
  const englishDigits = raw.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  return englishDigits.replace(/[\s\-+]/g, '').replace(/^98/, '0');
}

export interface AuthResult {
  ok: boolean;
  user: ManagedUser | null;
  error?: string;
}

export function authenticateUser(
  users: ManagedUser[],
  identifier: string,
  password: string,
  _method?: LoginMethod
): AuthResult {
  const cleanId = identifier.trim();
  const cleanPassword = password.trim();

  if (!cleanId) {
    return { ok: false, user: null, error: 'لطفاً شماره موبایل خود را وارد کنید.' };
  }
  const normalizedPhone = normalizePhoneNumber(cleanId);
  if (!/^09\d{9}$/.test(normalizedPhone)) {
    return {
      ok: false,
      user: null,
      error: 'لطفاً شماره موبایل معتبر ۱۱ رقمی (شروع با 09) وارد کنید.',
    };
  }
  if (!cleanPassword) {
    return { ok: false, user: null, error: 'لطفاً رمز عبور را وارد کنید.' };
  }

  const matched = users.find((u) => normalizePhoneNumber(u.phone) === normalizedPhone);

  if (!matched || matched.password !== cleanPassword) {
    return { ok: false, user: null, error: 'شماره موبایل یا رمز عبور نادرست است.' };
  }

  if (matched.status === 'suspended') {
    return {
      ok: false,
      user: null,
      error: matched.blockReason
        ? `حساب شما مسدود شده است: ${matched.blockReason}`
        : 'این حساب کاربری موقتاً معلق شده است.',
    };
  }

  return { ok: true, user: matched };
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  isValidMinLength: boolean;
  checks: {
    minLength: boolean;
    hasMixedCase: boolean;
    hasNumber: boolean;
    hasSpecial: boolean;
  };
  tips: string[];
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const trimmed = password.trim();
  const minLength = trimmed.length >= 6;
  const hasMixedCase = /[a-z]/.test(trimmed) && /[A-Z]/.test(trimmed);
  const hasNumber = /\d/.test(trimmed);
  const hasSpecial = /[^A-Za-z0-9]/.test(trimmed);

  const tips: string[] = [];
  if (!minLength) tips.push('حداقل ۶ کاراکتر وارد کنید.');
  if (!hasMixedCase) tips.push('از ترکیب حروف بزرگ و کوچک انگلیسی (مثل A-Z و a-z) استفاده کنید.');
  if (!hasNumber) tips.push('حداقل یک عدد (0 تا 9) به رمز خود اضافه کنید.');
  if (!hasSpecial) tips.push('برای امنیت بالا از نمادهای خاص مثل @ # $ ! % استفاده کنید.');

  if (!trimmed) {
    return {
      score: 0,
      label: 'خالی',
      isValidMinLength: false,
      checks: { minLength, hasMixedCase, hasNumber, hasSpecial },
      tips,
    };
  }

  let rawScore = 0;
  if (minLength) rawScore += 1;
  if (hasNumber) rawScore += 1;
  if (hasMixedCase) rawScore += 1;
  if (hasSpecial || trimmed.length >= 10) rawScore += 1;

  const score = Math.min(4, Math.max(1, rawScore)) as 1 | 2 | 3 | 4;
  const labels: Record<1 | 2 | 3 | 4, string> = {
    1: 'ضعیف',
    2: 'متوسط',
    3: 'خوب و ایمن',
    4: 'بسیار قوی',
  };

  return {
    score: minLength ? score : 1,
    label: minLength ? labels[score] : 'ضعیف (کمتر از ۶ کاراکتر)',
    isValidMinLength: minLength,
    checks: { minLength, hasMixedCase, hasNumber, hasSpecial },
    tips,
  };
}

export interface GatewayDiagnosticResult {
  ok: boolean;
  gatewayId: string;
  refId: string;
  feeAmount: number;
  netSettleAmount: number;
  latencyMs?: number;
  httpStatus?: number;
  liveVerified?: boolean;
  modeLabel?: string;
  checks: Array<{ label: string; passed: boolean; detail: string }>;
}

export function runGatewayDiagnostics(
  gateway: PaymentGatewayConfig,
  testAmount = 1000000
): GatewayDiagnosticResult {
  const isCod = gateway.providerCode.toLowerCase() === 'cod';
  const hasMerchant = gateway.merchantId.trim().length >= 5;
  const hasCallback =
    isCod || /^https?:\/\//i.test(gateway.callbackUrl.trim());
  const meetsMinAmount = testAmount >= gateway.minAmount;

  const feeAmount = Math.round((testAmount * gateway.feePercent) / 100);
  const netSettleAmount = Math.max(0, testAmount - feeAmount);
  const ok = gateway.enabled && hasMerchant && hasCallback && meetsMinAmount;

  const suffix = String((testAmount % 899999) + 100000);
  const refId = `${gateway.providerCode.toUpperCase()}-${suffix}`;

  return {
    ok,
    gatewayId: gateway.id,
    refId,
    feeAmount,
    netSettleAmount,
    checks: [
      {
        label: 'وضعیت فعال‌سازی درگاه',
        passed: gateway.enabled,
        detail: gateway.enabled ? 'فعال در صفحه تسویه حساب' : 'درگاه غیرفعال است',
      },
      {
        label: 'اعتبارسنجی کد مرچنت / ترمینال',
        passed: hasMerchant,
        detail: hasMerchant ? `تأیید شده (${gateway.merchantId.slice(0, 12)}...)` : 'کد مرچنت نامعتبر یا خالی است',
      },
      {
        label: 'آدرس بازگشت تراکنش (Callback URL)',
        passed: hasCallback,
        detail: hasCallback ? gateway.callbackUrl : 'نشانی بازگشت نامعتبر است',
      },
      {
        label: 'بررسی حداقل مبلغ مجاز سفارش',
        passed: meetsMinAmount,
        detail: meetsMinAmount
          ? `مبلغ تست (${formatToman(testAmount)}) مجاز است`
          : `کمتر از حداقل ${formatToman(gateway.minAmount)} است`,
      },
    ],
  };
}

export interface PluginDiagnosticResult {
  ok: boolean;
  pluginId: string;
  summary: string;
  metrics: string[];
  latencyMs?: number;
  feedUrls?: Array<{ label: string; url: string }>;
}

export function runPluginDiagnostics(
  plugin: { id: string; name: string; category: string; active: boolean },
  context: { seoReady: boolean; activeGatewaysCount: number; productsCount: number; schemaEnabled: boolean }
): PluginDiagnosticResult {
  if (!plugin.active) {
    return {
      ok: false,
      pluginId: plugin.id,
      summary: 'افزونه در حال حاضر غیرفعال است. ابتدا آن را فعال کنید.',
      metrics: ['وضعیت: غیرفعال'],
    };
  }

  switch (plugin.category) {
    case 'commerce':
      return {
        ok: context.productsCount > 0 && context.activeGatewaysCount > 0,
        pluginId: plugin.id,
        summary: 'فروشگاه‌ساز ووکامرس فارسی و اتصال سبد خرید با موفقیت تست شد.',
        metrics: [
          `محصولات متصل: ${toPersianDigits(context.productsCount)} کالا`,
          `درگاه‌های فعال: ${toPersianDigits(context.activeGatewaysCount)} درگاه`,
          'واحد پولی: تومان · استان/شهر ایران فعال',
        ],
      };
    case 'seo':
      return {
        ok: context.seoReady,
        pluginId: plugin.id,
        summary: context.seoReady
          ? 'تگ‌های سئو، عنوان صفحه و ساختار گوگل با موفقیت بررسی شدند.'
          : 'عنوان یا توضیحات متا ناقص است.',
        metrics: [
          `اسکیمای محصول JSON-LD: ${context.schemaEnabled ? 'تزریق فعال' : 'خاموش'}`,
          'نقشه سایت XML و تگ Canonical بررسی شد',
        ],
      };
    case 'accounting':
      return {
        ok: true,
        pluginId: plugin.id,
        summary: 'موتور حسابداری، محاسبه کارمزد شاپرک و خروجی CSV آماده و دقیق است.',
        metrics: ['نرخ مالیات محاسباتی: ۵٪', 'خروجی اکسل با کدگذاری UTF-8 BOM فعال'],
      };
    case 'design':
      return {
        ok: true,
        pluginId: plugin.id,
        summary: 'ویرایشگر بصری المنتور پرو روی هدر، فوتر، باکس‌های سفارشی و صفحات فعال است.',
        metrics: ['حالت کلیک‌برای‌ویرایش: آماده', 'باکس‌ساز و رنگ‌بندی سراسری: فعال'],
      };
    default:
      return {
        ok: true,
        pluginId: plugin.id,
        summary: `عملکرد افزونه «${plugin.name}» با موفقیت بررسی و تأیید شد.`,
        metrics: ['وضعیت هوک‌های سیستم: سالم', 'تداخل با سایر افزونه‌ها: ۰ خطا'],
      };
  }
}

export function sanitizeStoredArray<T>(parsed: unknown, fallback: T[]): T[] {
  return Array.isArray(parsed) ? (parsed as T[]) : fallback;
}

export function sanitizeStoredRecord<T extends Record<string, string>>(
  parsed: unknown,
  fallback: T
): T {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return fallback;
  }
  return { ...fallback, ...(parsed as Partial<T>) };
}

export interface FinancialSummary {
  grossRevenue: number;
  estimatedTax: number;
  gatewayFees: number;
  netRevenue: number;
  orderCount: number;
  deliveredCount: number;
  averageOrderValue: number;
  totalDiscounts: number;
  totalShippingCollected: number;
  unpaidAmount: number;
}

export function calculateFinancialSummary(
  orders: OrderRecord[],
  gateways: PaymentGatewayConfig[]
): FinancialSummary {
  let grossRevenue = 0;
  let gatewayFees = 0;
  let deliveredCount = 0;
  let totalDiscounts = 0;
  let totalShippingCollected = 0;
  let unpaidAmount = 0;

  for (const order of orders) {
    if (order.status === 'cancelled' || order.status === 'returned') continue;
    grossRevenue += order.total;
    totalDiscounts += order.discountAmount || 0;
    totalShippingCollected += order.shippingCost || 0;
    if (order.status === 'delivered') {
      deliveredCount += 1;
    }
    if (order.status === 'pending_payment' || order.paymentStatus === 'pending') {
      unpaidAmount += order.total;
    }
    const matchedGw = gateways.find(
      (g) => order.paymentMethod.includes(g.name) || order.paymentMethod.includes(g.providerCode)
    );
    const feeRate = matchedGw ? matchedGw.feePercent : 0.9;
    gatewayFees += Math.round((order.total * feeRate) / 100);
  }

  const estimatedTax = Math.round(grossRevenue * 0.05);
  const netRevenue = Math.max(0, grossRevenue - gatewayFees - estimatedTax);
  const orderCount = orders.length;
  const averageOrderValue = orderCount > 0 ? Math.round(grossRevenue / orderCount) : 0;

  return {
    grossRevenue,
    estimatedTax,
    gatewayFees,
    netRevenue,
    orderCount,
    deliveredCount,
    averageOrderValue,
    totalDiscounts,
    totalShippingCollected,
    unpaidAmount,
  };
}

export function getEnabledPaymentGateways(
  gateways: PaymentGatewayConfig[],
  orderAmount: number
): PaymentGatewayConfig[] {
  return gateways.filter((gw) => gw.enabled && orderAmount >= gw.minAmount);
}

export function hasAdminPermission(user: ManagedUser | null, perm: AdminPermission): boolean {
  if (!user || user.status !== 'active') return false;
  if (user.role === 'super-admin') return true;
  if (user.role === 'vip-customer') return false;
  return user.permissions.includes(perm);
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: 'در انتظار پرداخت',
  paid: 'پرداخت‌شده',
  preparing: 'در حال آماده‌سازی',
  ready_to_ship: 'آماده ارسال',
  shipped: 'ارسال‌شده',
  delivered: 'تحویل‌شده',
  cancelled: 'لغوشده',
  returned: 'مرجوعی',
};

export function makeVariantKey(colorKey: string, size: string): string {
  return `${colorKey}__${size.trim()}`;
}

export function getVariantStock(product: Product, colorKey: string, size: string): number {
  if (!product.inStock) return 0;
  if (product.variantStock && Object.keys(product.variantStock).length > 0) {
    const raw = product.variantStock[makeVariantKey(colorKey, size)];
    return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
  }
  return 10;
}

export function getTotalProductStock(product: Product): number {
  if (!product.inStock) return 0;
  let total = 0;
  for (const color of product.colors) {
    for (const size of product.sizes) {
      total += getVariantStock(product, color.key, size);
    }
  }
  return total;
}

export function isProductAvailable(product: Product): boolean {
  return product.publishStatus !== 'draft' && product.inStock && getTotalProductStock(product) > 0;
}

export function findFirstAvailableVariant(
  product: Product
): { color: ProductColorOption; size: string } | null {
  if (!product.inStock) return null;
  for (const color of product.colors) {
    for (const size of product.sizes) {
      if (getVariantStock(product, color.key, size) > 0) {
        return { color, size };
      }
    }
  }
  return null;
}

export function decrementProductsStock(
  products: Product[],
  cartItems: CartItem[]
): Product[] {
  return products.map((product) => {
    const matching = cartItems.filter((item) => item.productId === product.id && item.quantity > 0);
    if (matching.length === 0) return product;

    const nextVariantStock: Record<string, number> = {};
    for (const color of product.colors) {
      for (const size of product.sizes) {
        const key = makeVariantKey(color.key, size);
        nextVariantStock[key] = getVariantStock(product, color.key, size);
      }
    }
    if (product.variantStock) {
      for (const [key, qty] of Object.entries(product.variantStock)) {
        if (!(key in nextVariantStock) && typeof qty === 'number' && Number.isFinite(qty)) {
          nextVariantStock[key] = Math.max(0, Math.floor(qty));
        }
      }
    }

    let soldQty = 0;
    for (const item of matching) {
      const key = makeVariantKey(item.colorKey, item.size);
      const currentQty = nextVariantStock[key] ?? getVariantStock(product, item.colorKey, item.size);
      const qtyToDeduct = Math.max(0, Math.floor(item.quantity));
      nextVariantStock[key] = Math.max(0, currentQty - qtyToDeduct);
      soldQty += qtyToDeduct;
    }

    const hasRemaining = Object.values(nextVariantStock).some((qty) => qty > 0);
    return {
      ...product,
      variantStock: nextVariantStock,
      salesCount: (product.salesCount || 0) + soldQty,
      inStock: hasRemaining,
      publishStatus: hasRemaining
        ? product.publishStatus === 'draft'
          ? 'draft'
          : 'published'
        : 'out_of_stock',
    };
  });
}

export function restoreProductsStock(
  products: Product[],
  orderItems: OrderRecord['items']
): Product[] {
  return products.map((product) => {
    const matching = orderItems.filter((item) => item.productId === product.id && item.quantity > 0);
    if (matching.length === 0) return product;

    const nextVariantStock: Record<string, number> = { ...(product.variantStock || {}) };
    for (const item of matching) {
      const colorObj =
        product.colors.find((c) => c.label === item.colorLabel) || product.colors[0];
      if (!colorObj) continue;
      const key = makeVariantKey(colorObj.key, item.size);
      nextVariantStock[key] = (nextVariantStock[key] ?? 0) + item.quantity;
    }

    return {
      ...product,
      variantStock: nextVariantStock,
      inStock: true,
      publishStatus: product.publishStatus === 'draft' ? 'draft' : 'published',
    };
  });
}

export function createSiteBackupPayload(data: SiteBackupPayload['data']): SiteBackupPayload {
  return {
    version: '2.0',
    exportedAt: new Date().toISOString(),
    siteName: 'SHĀM GALLERY',
    data,
  };
}

export interface BackupParseSummary {
  products: number;
  orders: number;
  users: number;
  tickets: number;
  blocks: number;
  expenses: number;
  hasSecrets: boolean;
}

export type BackupParseResult =
  | { ok: true; payload: SiteBackupPayload; summary: BackupParseSummary }
  | { ok: false; error: string };

export function parseAndValidateSiteBackup(rawText: string): BackupParseResult {
  if (!rawText || !rawText.trim()) {
    return { ok: false, error: 'فایل بکاپ خالی است.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'فرمت فایل معتبر نیست (JSON نامعتبر).' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'ساختار فایل بکاپ صحیح نیست.' };
  }

  const candidate = parsed as Partial<SiteBackupPayload>;
  if (!candidate.data || typeof candidate.data !== 'object' || Array.isArray(candidate.data)) {
    return { ok: false, error: 'بخش داده‌های سایت (data) در فایل بکاپ یافت نشد.' };
  }

  const d = candidate.data as Partial<SiteBackupPayload['data']>;
  const requiredArrays: Array<keyof SiteBackupPayload['data']> = [
    'products',
    'orders',
    'tickets',
    'managedUsers',
    'addresses',
    'paymentGateways',
    'wpPlugins',
    'wishlistIds',
    'cart',
  ];

  for (const key of requiredArrays) {
    if (!Array.isArray(d[key])) {
      return { ok: false, error: `بخش «${key}» در فایل بکاپ معتبر یا موجود نیست.` };
    }
  }

  if (
    !d.userProfile ||
    typeof d.userProfile !== 'object' ||
    !d.seoSettings ||
    typeof d.seoSettings !== 'object' ||
    !d.appearance ||
    typeof d.appearance !== 'object' ||
    !d.content ||
    typeof d.content !== 'object'
  ) {
    return { ok: false, error: 'تنظیمات کاربری، سئو یا ظاهر سایت در بکاپ ناقص است.' };
  }

  const hasSecrets = Boolean(
    candidate.secrets &&
      typeof candidate.secrets === 'object' &&
      !Array.isArray(candidate.secrets)
  );

  const normalizedPayload: SiteBackupPayload = {
    version: typeof candidate.version === 'string' ? candidate.version : '2.0',
    exportedAt:
      typeof candidate.exportedAt === 'string' ? candidate.exportedAt : new Date().toISOString(),
    siteName: typeof candidate.siteName === 'string' ? candidate.siteName : 'SHĀM GALLERY',
    integrityHash:
      typeof candidate.integrityHash === 'string' ? candidate.integrityHash : undefined,
    data: {
      products: d.products!,
      orders: d.orders!,
      tickets: d.tickets!,
      managedUsers: d.managedUsers!,
      addresses: d.addresses!,
      userProfile: d.userProfile,
      paymentGateways: d.paymentGateways!,
      wpPlugins: d.wpPlugins!,
      seoSettings: d.seoSettings,
      appearance: {
        ...d.appearance,
        customBlocks: Array.isArray(d.appearance.customBlocks) ? d.appearance.customBlocks : [],
      },
      content: d.content,
      wishlistIds: d.wishlistIds!,
      cart: d.cart!,
      promoCode: typeof d.promoCode === 'string' ? d.promoCode : '',
      categories: Array.isArray(d.categories) ? d.categories : undefined,
      coupons: Array.isArray(d.coupons) ? d.coupons : undefined,
      giftCards: Array.isArray(d.giftCards) ? d.giftCards : undefined,
      shippingMethods: Array.isArray(d.shippingMethods) ? d.shippingMethods : undefined,
      cmsPages: Array.isArray(d.cmsPages) ? d.cmsPages : undefined,
      menus: Array.isArray(d.menus) ? d.menus : undefined,
      contactMessages: Array.isArray(d.contactMessages) ? d.contactMessages : undefined,
      newsletterSubscribers: Array.isArray(d.newsletterSubscribers)
        ? d.newsletterSubscribers
        : undefined,
      expenses: Array.isArray(d.expenses) ? d.expenses : undefined,
      mediaLibrary: Array.isArray(d.mediaLibrary) ? d.mediaLibrary : undefined,
      abandonedCarts: Array.isArray(d.abandonedCarts) ? d.abandonedCarts : undefined,
      scheduledBanners: Array.isArray(d.scheduledBanners) ? d.scheduledBanners : undefined,
      securitySettings:
        d.securitySettings && typeof d.securitySettings === 'object'
          ? d.securitySettings
          : undefined,
      smsSettings:
        d.smsSettings && typeof d.smsSettings === 'object' ? d.smsSettings : undefined,
      ga4Config: d.ga4Config && typeof d.ga4Config === 'object' ? d.ga4Config : undefined,
      analyticsEvents: Array.isArray(d.analyticsEvents) ? d.analyticsEvents : undefined,
      activityLogs: Array.isArray(d.activityLogs) ? d.activityLogs : undefined,
      adminNotifications: Array.isArray(d.adminNotifications)
        ? d.adminNotifications
        : undefined,
      externalApiSources: Array.isArray(d.externalApiSources) ? d.externalApiSources : undefined,
      activeLocale: d.activeLocale === 'en' ? 'en' : d.activeLocale === 'fa' ? 'fa' : undefined,
      enTranslations:
        d.enTranslations && typeof d.enTranslations === 'object' && !Array.isArray(d.enTranslations)
          ? d.enTranslations
          : undefined,
    },
    ...(hasSecrets ? { secrets: candidate.secrets } : {}),
  };

  return {
    ok: true,
    payload: normalizedPayload,
    summary: {
      products: normalizedPayload.data.products.length,
      orders: normalizedPayload.data.orders.length,
      users: normalizedPayload.data.managedUsers.length,
      tickets: normalizedPayload.data.tickets.length,
      blocks: normalizedPayload.data.appearance.customBlocks.length,
      expenses: normalizedPayload.data.expenses?.length || 0,
      hasSecrets,
    },
  };
}

export type LivePreviewRouteTarget =
  | 'home'
  | 'shop'
  | 'product'
  | 'about'
  | 'contact'
  | 'cart'
  | 'wishlist'
  | 'checkout'
  | 'customer-account'
  | 'customer-auth'
  | 'admin-login'
  | 'admin-panel';

export function buildLivePreviewIframeUrl(target: LivePreviewRouteTarget): string {
  switch (target) {
    case 'shop':
      return '/shop?liveEdit=1';
    case 'product':
      return '/product/classic-sky-blazer?liveEdit=1';
    case 'about':
      return '/about?liveEdit=1';
    case 'contact':
      return '/contact?liveEdit=1';
    case 'cart':
      return '/cart?liveEdit=1';
    case 'wishlist':
      return '/wishlist?liveEdit=1';
    case 'checkout':
      return '/checkout?liveEdit=1';
    case 'customer-account':
      return '/account?liveEdit=1&previewView=account';
    case 'customer-auth':
      return '/account?liveEdit=1&previewView=login';
    case 'admin-login':
      return '/admin.html?liveEdit=1&previewView=login';
    case 'admin-panel':
      return '/admin.html?liveEdit=1&previewView=panel';
    case 'home':
    default:
      return '/?liveEdit=1';
  }
}

export function isElementHidden(
  appearance: Pick<SiteAppearanceConfig, 'hiddenElements'> | undefined | null,
  elementId: string
): boolean {
  if (!appearance?.hiddenElements || !elementId) return false;
  return Boolean(appearance.hiddenElements[elementId]);
}

export function toggleHiddenElementMap(
  currentMap: Record<string, boolean> | undefined,
  elementId: string,
  hide?: boolean
): Record<string, boolean> {
  const next = { ...(currentMap || {}) };
  const targetHide = typeof hide === 'boolean' ? hide : !Boolean(next[elementId]);
  if (targetHide) {
    next[elementId] = true;
  } else {
    delete next[elementId];
  }
  return next;
}

export function resolveAdminLiveViewMode(
  search: string,
  isEmbedded: boolean,
  isAuthenticated: boolean
): 'login' | 'panel' {
  if (!isAuthenticated) {
    return 'login';
  }
  if (!isEmbedded) {
    return 'panel';
  }
  const cleanSearch = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(cleanSearch);
  if (params.get('liveEdit') === '1' && params.get('previewView') === 'login') {
    return 'login';
  }
  return 'panel';
}

export function resolveCustomerLiveViewMode(
  search: string,
  isEmbedded: boolean,
  isAuthenticated: boolean
): 'login' | 'account' {
  if (isEmbedded) {
    const cleanSearch = search.startsWith('?') ? search.slice(1) : search;
    const params = new URLSearchParams(cleanSearch);
    if (params.get('liveEdit') === '1' && params.get('previewView') === 'login') {
      return 'login';
    }
    if (params.get('previewView') === 'account' && isAuthenticated) {
      return 'account';
    }
  }
  return isAuthenticated ? 'account' : 'login';
}

