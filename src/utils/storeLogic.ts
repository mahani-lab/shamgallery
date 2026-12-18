import type {
  AdminPermission,
  BlogPost,
  CartItem,
  CategoryRecord,
  CheckoutFormState,
  CinematicAnimationPreset,
  CustomerSegment,
  DeviceViewportKey,
  DiscountCoupon,
  EditableContentMap,
  GiftCard,
  ImageSlotGuideKey,
  LoginMethod,
  LoyaltyRewardTier,
  ManagedUser,
  MediaFrameSpec,
  OrderRecord,
  OrderStatus,
  PageId,
  PaymentGatewayConfig,
  Product,
  ProductColorOption,
  ProductTypeKey,
  ResponsiveMediaFrame,
  RmaRequest,
  RmaRequestStatus,
  RmaRequestType,
  SectionStyleOverride,
  ShippingMethod,
  ShopFilterState,
  SiteAppearanceConfig,
  SiteBackupPayload,
  StartupAdConfig,
  SupportTicket,
  ViewportGeometryOverride,
} from '../types/store.ts';
import { isBlogPostPubliclyVisible } from './blogSanitizer.ts';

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
        ...(product.keywords || []),
        ...(product.colors || []).map((c) => c.label),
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
    result = result.filter((p) => (p.colors || []).some((c) => c.key === filters.color));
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

export function isCardToCardGateway(gateway?: Partial<PaymentGatewayConfig> | null): boolean {
  if (!gateway) return false;
  if (gateway.gatewayType === 'card_to_card') return true;
  const code = String(gateway.providerCode || '').toLowerCase();
  return code === 'card-to-card' || code === 'card_to_card' || code === 'card';
}

export function runGatewayDiagnostics(
  gateway: PaymentGatewayConfig,
  testAmount = 1000000
): GatewayDiagnosticResult {
  const isCod = gateway.gatewayType === 'cod' || gateway.providerCode.toLowerCase() === 'cod';
  const isCard = isCardToCardGateway(gateway);
  const cleanCardDigits = String(gateway.cardNumber || '').replace(/\D/g, '');
  const hasCardDetails = cleanCardDigits.length === 16 && Boolean(gateway.cardHolder?.trim());
  const hasMerchant = isCard ? hasCardDetails : gateway.merchantId.trim().length >= 5;
  const hasCallback =
    isCod || isCard || /^https?:\/\//i.test(gateway.callbackUrl.trim());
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
        label: isCard ? 'اعتبارسنجی شماره کارت و نام دارنده حساب' : 'اعتبارسنجی کد مرچنت / ترمینال',
        passed: hasMerchant,
        detail: isCard
          ? hasCardDetails
            ? `${gateway.cardNumber} — ${gateway.cardHolder}`
            : 'شماره کارت ۱۶ رقمی یا نام صاحب کارت تکمیل نشده است'
          : hasMerchant
            ? `تأیید شده (${gateway.merchantId.slice(0, 12)}...)`
            : 'کد مرچنت نامعتبر یا خالی است',
      },
      {
        label: isCard ? 'تایید دستی رسید توسط ادمین' : 'آدرس بازگشت تراکنش (Callback URL)',
        passed: hasCallback,
        detail: isCard
          ? 'پس از آپلود فیش یا کد پیگیری توسط خریدار، از بخش سفارش‌ها تایید می‌شود'
          : hasCallback
            ? gateway.callbackUrl
            : 'نشانی بازگشت نامعتبر است',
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

export function getActiveProductColors(product: Product): ProductColorOption[] {
  if (product.featureFlags?.enableColors === false) {
    return [{ key: 'default', label: 'استاندارد', hex: '#C99E67', enabled: true }];
  }
  const active = (product.colors || []).filter((c) => c.enabled !== false);
  return active.length > 0
    ? active
    : [{ key: 'default', label: 'استاندارد', hex: '#C99E67', enabled: true }];
}

export function getActiveProductSizes(product: Product): string[] {
  if (product.featureFlags?.enableSizes === false) {
    return ['تک‌سایز'];
  }
  const active = (product.sizes || []).map((s) => s.trim()).filter(Boolean);
  return active.length > 0 ? active : ['تک‌سایز'];
}

export function getActiveProductSpecs(
  product: Product
): Array<{ label: string; value: string; enabled?: boolean }> {
  if (product.featureFlags?.enableSpecs === false) return [];
  return (product.specs || []).filter((s) => s.enabled !== false && (s.label.trim() || s.value.trim()));
}

export function getVariantStock(product: Product, colorKey: string, size: string): number {
  if (!product.inStock) return 0;
  if (product.variantStock && Object.keys(product.variantStock).length > 0) {
    const exactKey = makeVariantKey(colorKey, size);
    if (exactKey in product.variantStock) {
      const raw = product.variantStock[exactKey];
      return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
    }
    if (
      product.featureFlags?.enableColors === false ||
      product.featureFlags?.enableSizes === false
    ) {
      const firstPositive = Object.values(product.variantStock).find(
        (v) => typeof v === 'number' && Number.isFinite(v) && v > 0
      );
      if (typeof firstPositive === 'number') {
        return Math.max(0, Math.floor(firstPositive));
      }
      const totalFallback = Object.values(product.variantStock).reduce(
        (s, v) => s + (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0),
        0
      );
      return totalFallback;
    }
    return 0;
  }
  return 10;
}

export function getTotalProductStock(product: Product): number {
  if (!product.inStock) return 0;
  const activeColors = getActiveProductColors(product);
  const activeSizes = getActiveProductSizes(product);
  if (
    (product.featureFlags?.enableColors === false || product.featureFlags?.enableSizes === false) &&
    product.variantStock &&
    Object.keys(product.variantStock).length > 0
  ) {
    let exactSum = 0;
    let hadExact = false;
    for (const color of activeColors) {
      for (const size of activeSizes) {
        const key = makeVariantKey(color.key, size);
        if (key in product.variantStock) {
          hadExact = true;
          exactSum += Math.max(0, Math.floor(product.variantStock[key] || 0));
        }
      }
    }
    if (hadExact) return exactSum;
    return Object.values(product.variantStock).reduce(
      (s, v) => s + (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0),
      0
    );
  }
  let total = 0;
  for (const color of activeColors) {
    for (const size of activeSizes) {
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
  const activeColors = getActiveProductColors(product);
  const activeSizes = getActiveProductSizes(product);
  for (const color of activeColors) {
    for (const size of activeSizes) {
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
        (product.colors || []).find((c) => c.label === item.colorLabel) || product.colors?.[0];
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
      loyaltyTomanPerPoint:
        typeof d.loyaltyTomanPerPoint === 'number' && Number.isFinite(d.loyaltyTomanPerPoint) && d.loyaltyTomanPerPoint > 0
          ? d.loyaltyTomanPerPoint
          : undefined,
      loyaltyRewardTiers: Array.isArray(d.loyaltyRewardTiers) ? d.loyaltyRewardTiers : undefined,
      shippingMethods: Array.isArray(d.shippingMethods) ? d.shippingMethods : undefined,
      cmsPages: Array.isArray(d.cmsPages) ? d.cmsPages : undefined,
      blogPosts: Array.isArray(d.blogPosts) ? d.blogPosts : undefined,
      rmaRequests: Array.isArray(d.rmaRequests) ? d.rmaRequests : undefined,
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
  | 'blog'
  | 'cms'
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
    case 'blog':
      return '/blog?liveEdit=1';
    case 'cms':
      return '/page/terms?liveEdit=1';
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

export interface ProductTypePreset {
  type: ProductTypeKey;
  label: string;
  defaultSizes: string;
  defaultDimensions: string;
  defaultWeightGrams: number;
  enableColorsByDefault: boolean;
  enableSizesByDefault: boolean;
  suggestedSpecs: Array<{ label: string; value: string; enabled: boolean }>;
}

export const PRODUCT_TYPE_PRESETS: Record<ProductTypeKey, ProductTypePreset> = {
  apparel: {
    type: 'apparel',
    label: 'البسه و پوشاک',
    defaultSizes: 'S, M, L, XL',
    defaultDimensions: '65×48×5',
    defaultWeightGrams: 550,
    enableColorsByDefault: true,
    enableSizesByDefault: true,
    suggestedSpecs: [
      { label: 'جنس پارچه', value: 'الیاف طبیعی و تنفس‌پذیر ممتاز', enabled: true },
      { label: 'فرم و برش', value: 'Tailored مزونی', enabled: true },
      { label: 'آستر داخلی', value: 'آستر ابریشم ضدالکتریسیته', enabled: true },
      { label: 'فصل مناسب', value: 'چهارفصل', enabled: true },
      { label: 'نحوه شستشو', value: 'خشکشویی تخصصی یا شستشو با آب سرد', enabled: true },
    ],
  },
  watch: {
    type: 'watch',
    label: 'ساعت مچی',
    defaultSizes: '36mm, 40mm, 42mm',
    defaultDimensions: '10×10×7',
    defaultWeightGrams: 180,
    enableColorsByDefault: true,
    enableSizesByDefault: true,
    suggestedSpecs: [
      { label: 'نوع موتور', value: 'کوارتز ژاپن / اتوماتیک دقیق', enabled: true },
      { label: 'جنس قاب', value: 'استیل ضدزنگ ۳۱۶L', enabled: true },
      { label: 'جنس بند', value: 'چرم طبیعی دست‌دوز / استیل', enabled: true },
      { label: 'نوع شیشه', value: 'یاقوت کبود ضدخش (Sapphire)', enabled: true },
      { label: 'مقاومت در برابر آب', value: '۵ اتمسفر (50m)', enabled: true },
      { label: 'گارانتی و خدمات', value: '۲۴ ماه گارانتی شَـم گالری', enabled: true },
    ],
  },
  hat: {
    type: 'hat',
    label: 'کلاه و شال',
    defaultSizes: 'فری‌سایز (56-59cm), S/M, L/XL',
    defaultDimensions: '28×24×12',
    defaultWeightGrams: 220,
    enableColorsByDefault: true,
    enableSizesByDefault: true,
    suggestedSpecs: [
      { label: 'جنس الیاف', value: 'پشم مرینوس و پنبه طبیعی', enabled: true },
      { label: 'فرم و لبه', value: 'کلاسیک ساختارمند', enabled: true },
      { label: 'تنظیم سایز', value: 'بند مخفی تنظیم دور سر', enabled: true },
      { label: 'نحوه نگهداری', value: 'نظافت دستی با برس نرم و بخار ملایم', enabled: true },
    ],
  },
  jewelry: {
    type: 'jewelry',
    label: 'زیورآلات و جواهرات',
    defaultSizes: 'فری‌سایز, 16cm, 18cm, 20cm',
    defaultDimensions: '9×9×4',
    defaultWeightGrams: 95,
    enableColorsByDefault: true,
    enableSizesByDefault: false,
    suggestedSpecs: [
      { label: 'متریال و آلیاژ', value: 'نقره ۹۲۵ / استیل ضدزنگ عیار بالا', enabled: true },
      { label: 'نوع آبکاری', value: 'آبکاری طلای ۱۸ عیار PVD ماندگار', enabled: true },
      { label: 'نگین و سنگ', value: 'زیرکونیا تراش الماسی / مروارید پرورشی', enabled: true },
      { label: 'ضد حساسیت', value: 'فاقد نیکل و کاملاً ضدحساسیت', enabled: true },
      { label: 'بسته‌بندی', value: 'جعبه مخمل اختصاصی و ساک هدیه شَـم گالری', enabled: true },
    ],
  },
  'bags-shoes': {
    type: 'bags-shoes',
    label: 'کیف و کفش',
    defaultSizes: '37, 38, 39, 40, تک‌سایز',
    defaultDimensions: '34×26×12',
    defaultWeightGrams: 750,
    enableColorsByDefault: true,
    enableSizesByDefault: true,
    suggestedSpecs: [
      { label: 'جنس رویه', value: 'چرم طبیعی گاوی ممتاز', enabled: true },
      { label: 'آستر و یراق', value: 'آستر جیر لطیف و یراق آبکاری طلایی', enabled: true },
      { label: 'نوع زیره / کفی', value: 'طبی ارگونومیک با انعطاف بالا', enabled: true },
      { label: 'نحوه نگهداری', value: 'واکس و کرم مخصوص چرم، دور از رطوبت', enabled: true },
    ],
  },
  accessories: {
    type: 'accessories',
    label: 'اکسسوری و هدایا',
    defaultSizes: 'تک‌سایز',
    defaultDimensions: '20×15×5',
    defaultWeightGrams: 250,
    enableColorsByDefault: true,
    enableSizesByDefault: false,
    suggestedSpecs: [
      { label: 'متریال اصلی', value: 'ترکیب فلز آبکاری‌شده و چرم', enabled: true },
      { label: 'بسته‌بندی', value: 'باکس هدیه لاکچری شَـم گالری', enabled: true },
      { label: 'اصالت کالا', value: 'ضمانت اصالت و شناسنامه گالری', enabled: true },
    ],
  },
  custom: {
    type: 'custom',
    label: 'سفارشی / دلخواه',
    defaultSizes: 'تک‌سایز',
    defaultDimensions: '',
    defaultWeightGrams: 300,
    enableColorsByDefault: false,
    enableSizesByDefault: false,
    suggestedSpecs: [
      { label: 'کیفیت ساخت', value: 'استاندارد ممتاز گالری شَـم', enabled: true },
    ],
  },
};

export function getProductTypePreset(type: ProductTypeKey = 'apparel'): ProductTypePreset {
  return PRODUCT_TYPE_PRESETS[type] || PRODUCT_TYPE_PRESETS.apparel;
}

// =========================================================================
// LOYALTY CLUB (300,000 Toman = 1 Point) & CRM SCORING (1,000,000 Toman = 1 Point)
// =========================================================================
export const DEFAULT_LOYALTY_TOMAN_PER_POINT = 300_000;
export const DEFAULT_CRM_TOMAN_PER_POINT = 1_000_000;

export const LOYALTY_REWARD_TIERS: LoyaltyRewardTier[] = [
  {
    id: 'tier-10-pct',
    pointsRequired: 5,
    label: 'کد تخفیف ۱۰٪ باشگاه مشتریان',
    description: 'تبدیل ۵ امتیاز به کد تخفیف ۱۰٪ برای سبدهای بالای ۱,۰۰۰,۰۰۰ تومان',
    type: 'percent',
    value: 10,
    minOrderAmount: 1000000,
    active: true,
  },
  {
    id: 'tier-300k',
    pointsRequired: 10,
    label: 'کد تخفیف ۳۰۰,۰۰۰ تومانی',
    description: 'تبدیل ۱۰ امتیاز به تخفیف نقدی ۳۰۰,۰۰۰ تومانی روی تمام محصولات',
    type: 'fixed',
    value: 300000,
    minOrderAmount: 1500000,
    active: true,
  },
  {
    id: 'tier-20-vip',
    pointsRequired: 20,
    label: 'کد تخفیف ۲۰٪ ویژه اعضای VIP',
    description: 'تبدیل ۲۰ امتیاز به کد تخفیف ۲۰٪ برای سفارش‌های لوکس بالای ۲,۰۰۰,۰۰۰ تومان',
    type: 'percent',
    value: 20,
    minOrderAmount: 2000000,
    active: true,
  },
];

export function calculateCustomerLoyaltyPointsEarned(
  paidAmount: number,
  tomanPerPoint: number = DEFAULT_LOYALTY_TOMAN_PER_POINT
): number {
  const safeAmount = Math.max(0, Number(paidAmount) || 0);
  const safeStep = Math.max(1000, Number(tomanPerPoint) || DEFAULT_LOYALTY_TOMAN_PER_POINT);
  return Math.floor(safeAmount / safeStep);
}

export function getActiveLoyaltyRewardTiers(
  configured?: LoyaltyRewardTier[]
): LoyaltyRewardTier[] {
  const source = Array.isArray(configured) && configured.length > 0 ? configured : LOYALTY_REWARD_TIERS;
  return source
    .filter((t) => t && t.active !== false && t.pointsRequired > 0 && t.value > 0)
    .sort((a, b) => a.pointsRequired - b.pointsRequired);
}

export function calculateCrmLoyaltyPoints(
  totalSpent: number,
  tomanPerPoint: number = DEFAULT_CRM_TOMAN_PER_POINT
): number {
  const safeSpent = Math.max(0, Number(totalSpent) || 0);
  const safeStep = Math.max(10000, Number(tomanPerPoint) || DEFAULT_CRM_TOMAN_PER_POINT);
  return Math.floor(safeSpent / safeStep);
}

export function classifyCustomerSegmentByCrmPoints(
  crmPoints: number,
  validOrdersCount: number,
  daysSinceLastOrder?: number | null
): CustomerSegment {
  if (crmPoints >= 10) return 'vip';
  if (crmPoints >= 3 || validOrdersCount >= 2) return 'loyal';
  if (typeof daysSinceLastOrder === 'number' && daysSinceLastOrder > 90) return 'inactive';
  return 'new';
}

export function filterCustomerVisibleCoupons(
  coupons: DiscountCoupon[],
  customer: { email?: string; phone?: string },
  priorOrdersCount = 0
): DiscountCoupon[] {
  const customerEmail = String(customer.email || '').trim().toLowerCase();
  const customerPhone = normalizePhoneNumber(String(customer.phone || ''));

  const exclusive: DiscountCoupon[] = [];
  const publicList: DiscountCoupon[] = [];

  for (const coupon of coupons) {
    if (!coupon || coupon.active === false) continue;
    if (coupon.maxTotalUses > 0 && coupon.usedCount >= coupon.maxTotalUses) continue;
    if (coupon.firstOrderOnly && priorOrdersCount > 0) continue;

    const assignedRaw = String(coupon.assignedCustomerEmail || '').trim();
    if (assignedRaw) {
      const assignedLower = assignedRaw.toLowerCase();
      const assignedPhone = normalizePhoneNumber(assignedRaw);
      const emailMatched = Boolean(customerEmail && assignedLower === customerEmail);
      const phoneMatched = Boolean(
        customerPhone &&
          /^09\d{9}$/.test(customerPhone) &&
          assignedPhone &&
          assignedPhone === customerPhone
      );
      if (emailMatched || phoneMatched) {
        exclusive.push(coupon);
      }
    } else {
      publicList.push(coupon);
    }
  }

  return [...exclusive, ...publicList];
}

export interface OrderLifecycleStageResult {
  currentStepIndex: number;
  isCancelledOrReturned: boolean;
  steps: Array<{ key: string; label: string }>;
}

const ORDER_LIFECYCLE_STEPS: Array<{ key: string; label: string }> = [
  { key: 'placed', label: 'ثبت سفارش' },
  { key: 'paid', label: 'تایید پرداخت' },
  { key: 'preparing', label: 'آماده‌سازی و بسته‌بندی' },
  { key: 'shipped', label: 'ارسال و رهگیری' },
  { key: 'delivered', label: 'تحویل به مشتری' },
];

export function resolveOrderLifecycleStage(order: {
  status: OrderStatus;
  paymentStatus?: OrderRecord['paymentStatus'];
}): OrderLifecycleStageResult {
  if (order.status === 'cancelled' || order.status === 'returned') {
    return {
      currentStepIndex: -1,
      isCancelledOrReturned: true,
      steps: ORDER_LIFECYCLE_STEPS,
    };
  }
  let currentStepIndex = 0;
  switch (order.status) {
    case 'delivered':
      currentStepIndex = 4;
      break;
    case 'shipped':
      currentStepIndex = 3;
      break;
    case 'preparing':
    case 'ready_to_ship':
      currentStepIndex = 2;
      break;
    case 'paid':
      currentStepIndex = 1;
      break;
    case 'pending_payment':
    default:
      currentStepIndex = order.paymentStatus === 'paid' ? 1 : 0;
      break;
  }
  return {
    currentStepIndex,
    isCancelledOrReturned: false,
    steps: ORDER_LIFECYCLE_STEPS,
  };
}

// =========================================================================
// REVIEWS UNREAD COUNTERS, TICKET DATE ARCHIVING, PARCELS GROUPING, CARD-TO-CARD
// =========================================================================

export function isReviewUnreadForAdmin(review: {
  isReadByAdmin?: boolean;
  status?: string;
}): boolean {
  if (review.isReadByAdmin === true) return false;
  if (review.isReadByAdmin === false) return true;
  return review.status === 'pending';
}

export interface UnreadReviewsSummary {
  totalUnread: number;
  byCategory: Record<string, { label: string; unread: number; total: number }>;
  byProduct: Record<string, { name: string; category: string; categoryLabel: string; unread: number; total: number }>;
}

export function computeUnreadReviewsSummary(products: Product[]): UnreadReviewsSummary {
  let totalUnread = 0;
  const byCategory: UnreadReviewsSummary['byCategory'] = {};
  const byProduct: UnreadReviewsSummary['byProduct'] = {};

  for (const product of products || []) {
    const catKey = String(product.category || 'general');
    const catLabel = product.categoryLabel || catKey;
    if (!byCategory[catKey]) {
      byCategory[catKey] = { label: catLabel, unread: 0, total: 0 };
    }
    const revs = Array.isArray(product.reviews) ? product.reviews : [];
    let prodUnread = 0;
    for (const rev of revs) {
      if (isReviewUnreadForAdmin(rev)) {
        prodUnread += 1;
      }
    }
    totalUnread += prodUnread;
    byCategory[catKey].unread += prodUnread;
    byCategory[catKey].total += revs.length;
    byProduct[product.id] = {
      name: product.name,
      category: catKey,
      categoryLabel: catLabel,
      unread: prodUnread,
      total: revs.length,
    };
  }

  return { totalUnread, byCategory, byProduct };
}

export function extractTicketSortTimestamp(ticket: Pick<SupportTicket, 'createdAtIso' | 'updatedAt' | 'createdAt' | 'id'>): number {
  if (ticket.createdAtIso) {
    const parsed = Date.parse(ticket.createdAtIso);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const idMatch = String(ticket.id || '').match(/(\d{6,})/);
  if (idMatch) {
    return Number(idMatch[1]);
  }
  return 0;
}

export function extractTicketDateGroupKey(dateStr: string): string {
  const raw = String(dateStr || '').trim();
  if (!raw) return 'سایر تاریخ‌ها';
  const beforeBullet = raw.split('·')[0].trim();
  return beforeBullet || raw;
}

export function partitionAndSortTicketsByDate(tickets: SupportTicket[]): {
  activeTickets: SupportTicket[];
  archivedTickets: SupportTicket[];
  archivedByDate: Array<{ dateLabel: string; items: SupportTicket[] }>;
} {
  const sorted = [...(tickets || [])].sort(
    (a, b) => extractTicketSortTimestamp(b) - extractTicketSortTimestamp(a)
  );
  const activeTickets: SupportTicket[] = [];
  const archivedTickets: SupportTicket[] = [];
  for (const t of sorted) {
    if (t.status === 'closed' || Boolean(t.archivedAt)) {
      archivedTickets.push(t);
    } else {
      activeTickets.push(t);
    }
  }
  const dateMap = new Map<string, SupportTicket[]>();
  for (const t of archivedTickets) {
    const key = extractTicketDateGroupKey(t.archivedAt || t.createdAt);
    const list = dateMap.get(key) || [];
    list.push(t);
    dateMap.set(key, list);
  }
  const archivedByDate = Array.from(dateMap.entries()).map(([dateLabel, items]) => ({
    dateLabel,
    items,
  }));
  return { activeTickets, archivedTickets, archivedByDate };
}

export interface ShippedParcelCustomerGroup {
  customerKey: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail?: string;
  latestAddress: string;
  orders: OrderRecord[];
  categories: string[];
  productNames: string[];
  totalSpent: number;
}

export function groupShippedOrdersByCustomerAndCategory(
  orders: OrderRecord[],
  products: Product[],
  filters?: { category?: string; search?: string }
): ShippedParcelCustomerGroup[] {
  const prodCategoryMap = new Map<string, string>();
  for (const p of products || []) {
    prodCategoryMap.set(p.id, p.categoryLabel || p.category || 'سایر محصولات');
  }

  const shippedOrders = (orders || []).filter(
    (o) => o.status === 'shipped' || o.status === 'delivered' || Boolean(o.postalTrackingCode)
  );

  const searchQ = String(filters?.search || '').trim().toLowerCase();
  const normSearchPhone = normalizePhoneNumber(searchQ);
  const categoryFilter = String(filters?.category || '').trim();

  const matchingOrders = shippedOrders.filter((o) => {
    const orderCats = new Set<string>();
    for (const item of o.items || []) {
      const cat = prodCategoryMap.get(item.productId) || 'سایر محصولات';
      orderCats.add(cat);
    }
    if (categoryFilter && categoryFilter !== 'all' && !orderCats.has(categoryFilter)) {
      return false;
    }
    if (!searchQ) return true;
    const normPhone = normalizePhoneNumber(o.buyerPhone || '');
    return (
      (o.buyerName || '').toLowerCase().includes(searchQ) ||
      (o.buyerPhone || '').toLowerCase().includes(searchQ) ||
      (normSearchPhone.length >= 3 && normPhone.includes(normSearchPhone)) ||
      (o.postalTrackingCode || '').toLowerCase().includes(searchQ) ||
      (o.trackingCode || '').toLowerCase().includes(searchQ) ||
      o.items.some((i) => i.name.toLowerCase().includes(searchQ))
    );
  });

  const groups = new Map<string, ShippedParcelCustomerGroup>();
  for (const ord of matchingOrders) {
    const normPhone = normalizePhoneNumber(ord.buyerPhone || '');
    const key = normPhone || `name:${(ord.buyerName || 'مشتری').trim().toLowerCase()}`;
    const existing = groups.get(key) || {
      customerKey: key,
      buyerName: ord.buyerName || 'مشتری گالری شَـم',
      buyerPhone: ord.buyerPhone || 'ثبت‌نشده',
      buyerEmail: ord.buyerEmail,
      latestAddress: ord.shippingAddress || '',
      orders: [],
      categories: [],
      productNames: [],
      totalSpent: 0,
    };
    existing.orders.push(ord);
    existing.totalSpent += ord.total || 0;
    if (!existing.latestAddress && ord.shippingAddress) {
      existing.latestAddress = ord.shippingAddress;
    }
    for (const it of ord.items || []) {
      const cat = prodCategoryMap.get(it.productId) || 'سایر محصولات';
      if (!existing.categories.includes(cat)) existing.categories.push(cat);
      if (!existing.productNames.includes(it.name)) existing.productNames.push(it.name);
    }
    groups.set(key, existing);
  }

  return Array.from(groups.values()).sort((a, b) => b.orders.length - a.orders.length);
}

export function validateCardToCardCheckout(input: {
  cardReceiptImageUrl?: string;
  cardReceiptText?: string;
}): { ok: boolean; error?: string } {
  const img = String(input.cardReceiptImageUrl || '').trim();
  const txt = String(input.cardReceiptText || '').trim();
  if (!img && txt.length < 4) {
    return {
      ok: false,
      error: 'برای پرداخت کارت به کارت، لطفاً تصویر فیش واریزی را بارگذاری کنید یا کد پیگیری / توضیحات واریز را وارد نمایید.',
    };
  }
  return { ok: true };
}

// =========================================================================
// RESPONSIVE MEDIA FRAMES, PER-VIEWPORT ELEMENT GEOMETRY & CINEMATIC ADS
// =========================================================================

export interface ImageSlotDimensionSpec {
  widthPx: number;
  heightPx: number;
  ratioLabel: string;
}

export interface ImageSlotGuide {
  key: ImageSlotGuideKey;
  label: string;
  desktop: ImageSlotDimensionSpec;
  tablet: ImageSlotDimensionSpec;
  mobile: ImageSlotDimensionSpec;
}

export const IMAGE_SLOT_GUIDES: Record<ImageSlotGuideKey, ImageSlotGuide> = {
  'hero-slide': {
    key: 'hero-slide',
    label: 'بنر اصلی صفحه نخست (Hero)',
    desktop: { widthPx: 1920, heightPx: 760, ratioLabel: '۳۲:۱۳ تمام‌عرض' },
    tablet: { widthPx: 1024, heightPx: 560, ratioLabel: '۱۶:۹' },
    mobile: { widthPx: 780, heightPx: 720, ratioLabel: '۱۳:۱۲ عمودی' },
  },
  story: {
    key: 'story',
    label: 'کادر تصویر داستان برند (Story)',
    desktop: { widthPx: 880, heightPx: 1100, ratioLabel: '۴:۵ پرتره' },
    tablet: { widthPx: 720, heightPx: 840, ratioLabel: '۶:۷' },
    mobile: { widthPx: 720, heightPx: 680, ratioLabel: '۱:۱ مربع' },
  },
  about: {
    key: 'about',
    label: 'کادر تصویر صفحه درباره ما',
    desktop: { widthPx: 900, heightPx: 1125, ratioLabel: '۴:۵ پرتره' },
    tablet: { widthPx: 760, heightPx: 900, ratioLabel: '۵:۶' },
    mobile: { widthPx: 720, heightPx: 680, ratioLabel: '۱:۱ مربع' },
  },
  'subpage-banner': {
    key: 'subpage-banner',
    label: 'کادر بنر سربرگ صفحات داخلی',
    desktop: { widthPx: 1920, heightPx: 440, ratioLabel: '۴.۳:۱ عریض' },
    tablet: { widthPx: 1024, heightPx: 360, ratioLabel: '۲.۸:۱ عریض' },
    mobile: { widthPx: 780, heightPx: 320, ratioLabel: '۲.۴:۱' },
  },
  'startup-ad': {
    key: 'startup-ad',
    label: 'کادر تصویر آگهی ورود سینماتیک',
    desktop: { widthPx: 720, heightPx: 840, ratioLabel: '۶:۷ عمودی' },
    tablet: { widthPx: 680, heightPx: 640, ratioLabel: '۱:۱ مربع' },
    mobile: { widthPx: 720, heightPx: 440, ratioLabel: '۱۶:۱۰ افقی' },
  },
  'scheduled-banner': {
    key: 'scheduled-banner',
    label: 'کادر تصویر بنر مناسبتی و اعلانات',
    desktop: { widthPx: 1440, heightPx: 220, ratioLabel: '۶.۵:۱ عریض' },
    tablet: { widthPx: 960, heightPx: 200, ratioLabel: '۵:۱ عریض' },
    mobile: { widthPx: 720, heightPx: 220, ratioLabel: '۳.۲:۱' },
  },
  'custom-block': {
    key: 'custom-block',
    label: 'کادر تصویر باکس و بلوک دلخواه سایت',
    desktop: { widthPx: 1200, heightPx: 680, ratioLabel: '۱۶:۹' },
    tablet: { widthPx: 900, heightPx: 520, ratioLabel: '۱۶:۹' },
    mobile: { widthPx: 720, heightPx: 480, ratioLabel: '۳:۲' },
  },
  'canvas-widget': {
    key: 'canvas-widget',
    label: 'کادر تصویر ویجت بوم بصری',
    desktop: { widthPx: 1000, heightPx: 640, ratioLabel: '۳:۲' },
    tablet: { widthPx: 800, heightPx: 520, ratioLabel: '۳:۲' },
    mobile: { widthPx: 720, heightPx: 480, ratioLabel: '۳:۲' },
  },
  'category-card': {
    key: 'category-card',
    label: 'کادر تصویر دسته‌بندی محصولات',
    desktop: { widthPx: 600, heightPx: 600, ratioLabel: '۱:۱ مربع' },
    tablet: { widthPx: 560, heightPx: 560, ratioLabel: '۱:۱ مربع' },
    mobile: { widthPx: 480, heightPx: 480, ratioLabel: '۱:۱ مربع' },
  },
  'product-main': {
    key: 'product-main',
    label: 'کادر تصویر اصلی و گالری محصول',
    desktop: { widthPx: 1000, heightPx: 1250, ratioLabel: '۴:۵ مزونی' },
    tablet: { widthPx: 800, heightPx: 1000, ratioLabel: '۴:۵ مزونی' },
    mobile: { widthPx: 720, heightPx: 900, ratioLabel: '۴:۵ مزونی' },
  },
  'enamad-logo': {
    key: 'enamad-logo',
    label: 'کادر نشان اعتماد الکترونیکی (اینماد)',
    desktop: { widthPx: 160, heightPx: 180, ratioLabel: '۸:۹ عمودی' },
    tablet: { widthPx: 160, heightPx: 180, ratioLabel: '۸:۹ عمودی' },
    mobile: { widthPx: 140, heightPx: 160, ratioLabel: '۷:۸ عمودی' },
  },
  'admin-login-logo': {
    key: 'admin-login-logo',
    label: 'کادر لوگوی صفحه ورود مدیران',
    desktop: { widthPx: 240, heightPx: 120, ratioLabel: '۲:۱ افقی' },
    tablet: { widthPx: 220, heightPx: 110, ratioLabel: '۲:۱ افقی' },
    mobile: { widthPx: 200, heightPx: 100, ratioLabel: '۲:۱ افقی' },
  },
  'blog-cover': {
    key: 'blog-cover',
    label: 'کادر تصویر کاور مقاله و مجله',
    desktop: { widthPx: 1200, heightPx: 675, ratioLabel: '۱۶:۹ عریض' },
    tablet: { widthPx: 900, heightPx: 520, ratioLabel: '۱۶:۹' },
    mobile: { widthPx: 720, heightPx: 540, ratioLabel: '۴:۳' },
  },
};

export function resolveMediaImageForViewport(
  fallbackUrl: string | undefined,
  frame: ResponsiveMediaFrame | undefined,
  viewport: DeviceViewportKey = 'desktop'
): string {
  const vpUrl = frame?.[viewport]?.imageUrl?.trim();
  if (vpUrl) return vpUrl;
  const desktopUrl = viewport !== 'desktop' ? frame?.desktop?.imageUrl?.trim() : '';
  return desktopUrl || fallbackUrl?.trim() || '';
}

export function getImageSlotGuide(slotKey: ImageSlotGuideKey): ImageSlotGuide {
  return IMAGE_SLOT_GUIDES[slotKey] || IMAGE_SLOT_GUIDES['custom-block'];
}

export function formatUploadedImageDimensionNotice(
  slotKey: ImageSlotGuideKey,
  dims?: { width: number; height: number } | null,
  viewport: DeviceViewportKey = 'desktop'
): string {
  const guide = getImageSlotGuide(slotKey);
  const target = guide[viewport];
  if (!dims || dims.width <= 0 || dims.height <= 0) {
    return `تصویر برای «${guide.label}» ذخیره شد (سایز پیشنهادی کادر: ${target.widthPx}×${target.heightPx} پیکسل).`;
  }
  const actualRatio = dims.width / dims.height;
  const targetRatio = target.widthPx / target.heightPx;
  const ratioDiff = Math.abs(actualRatio - targetRatio) / targetRatio;
  if (ratioDiff <= 0.12 && dims.width >= target.widthPx * 0.5) {
    return `تصویر با ابعاد واقعی ${dims.width}×${dims.height} پیکسل آپلود شد و کاملاً متناسب با کادر (${target.widthPx}×${target.heightPx}px) است.`;
  }
  return `تصویر با ابعاد ${dims.width}×${dims.height} پیکسل آپلود و با کادر تطبیق داده شد؛ ابعاد ایده‌آل این کادر ${target.widthPx}×${target.heightPx} پیکسل است.`;
}

export function resolveMediaFrameForViewport(
  frame: ResponsiveMediaFrame | undefined,
  viewport: DeviceViewportKey,
  defaults?: MediaFrameSpec
): MediaFrameSpec {
  const autoFit = frame?.autoFit !== false;
  const spec = frame?.[viewport] || {};
  const widthPx =
    typeof spec.widthPx === 'number' && Number.isFinite(spec.widthPx) && spec.widthPx > 0
      ? Math.max(1, Math.min(4000, Math.round(spec.widthPx)))
      : defaults?.widthPx;
  const widthPct =
    typeof spec.widthPct === 'number' && Number.isFinite(spec.widthPct) && spec.widthPct > 0
      ? Math.max(5, Math.min(100, spec.widthPct))
      : defaults?.widthPct;
  const heightPx =
    typeof spec.heightPx === 'number' && Number.isFinite(spec.heightPx) && spec.heightPx > 0
      ? Math.max(1, Math.min(4000, Math.round(spec.heightPx)))
      : defaults?.heightPx;
  const maxHeightPx =
    typeof spec.maxHeightPx === 'number' && Number.isFinite(spec.maxHeightPx) && spec.maxHeightPx > 0
      ? Math.max(1, Math.min(4000, Math.round(spec.maxHeightPx)))
      : defaults?.maxHeightPx;
  const objectFit = spec.objectFit || (autoFit ? defaults?.objectFit || 'cover' : defaults?.objectFit);
  const objectPosition = spec.objectPosition || defaults?.objectPosition;
  const borderRadiusPx =
    typeof spec.borderRadiusPx === 'number' && Number.isFinite(spec.borderRadiusPx) && spec.borderRadiusPx >= 0
      ? Math.max(0, Math.min(500, Math.round(spec.borderRadiusPx)))
      : defaults?.borderRadiusPx;
  const scalePct =
    typeof spec.scalePct === 'number' && Number.isFinite(spec.scalePct) && spec.scalePct > 0
      ? Math.max(10, Math.min(300, spec.scalePct))
      : defaults?.scalePct;

  return {
    ...(widthPx !== undefined ? { widthPx } : {}),
    ...(widthPct !== undefined ? { widthPct } : {}),
    ...(heightPx !== undefined ? { heightPx } : {}),
    ...(maxHeightPx !== undefined ? { maxHeightPx } : {}),
    ...(objectFit ? { objectFit } : {}),
    ...(objectPosition ? { objectPosition } : {}),
    ...(borderRadiusPx !== undefined ? { borderRadiusPx } : {}),
    ...(scalePct !== undefined ? { scalePct } : {}),
  };
}

export function hasManualMediaDimensions(
  frame: ResponsiveMediaFrame | undefined,
  viewport: DeviceViewportKey = 'desktop'
): boolean {
  if (!frame) return false;
  const vpSpec = frame[viewport];
  const anySpec = frame.desktop || frame.tablet || frame.mobile;
  const spec = vpSpec || anySpec;
  if (!spec) return false;
  return (
    (typeof spec.widthPx === 'number' && spec.widthPx > 0) ||
    (typeof spec.heightPx === 'number' && spec.heightPx > 0)
  );
}

export function buildResponsiveMediaCssVars(
  frame: ResponsiveMediaFrame | undefined,
  defaults?: {
    desktop?: MediaFrameSpec;
    tablet?: MediaFrameSpec;
    mobile?: MediaFrameSpec;
  }
): Record<string, string> {
  const vars: Record<string, string> = {};
  const mapSpec = (suffix: 'd' | 't' | 'm', spec: MediaFrameSpec) => {
    if (spec.widthPx !== undefined) {
      vars[`--sm-w-${suffix}`] = `${spec.widthPx}px`;
    } else if (spec.widthPct !== undefined) {
      vars[`--sm-w-${suffix}`] = `${spec.widthPct}%`;
    }
    if (spec.heightPx !== undefined) vars[`--sm-h-${suffix}`] = `${spec.heightPx}px`;
    if (spec.maxHeightPx !== undefined) vars[`--sm-mh-${suffix}`] = `${spec.maxHeightPx}px`;
    if (spec.objectFit) vars[`--sm-fit-${suffix}`] = spec.objectFit;
    if (spec.objectPosition) vars[`--sm-pos-${suffix}`] = spec.objectPosition;
    if (spec.borderRadiusPx !== undefined) vars[`--sm-r-${suffix}`] = `${spec.borderRadiusPx}px`;
    if (spec.scalePct !== undefined) vars[`--sm-scale-${suffix}`] = String(Number((spec.scalePct / 100).toFixed(3)));
  };

  mapSpec('d', resolveMediaFrameForViewport(frame, 'desktop', defaults?.desktop));
  mapSpec('t', resolveMediaFrameForViewport(frame, 'tablet', defaults?.tablet));
  mapSpec('m', resolveMediaFrameForViewport(frame, 'mobile', defaults?.mobile));

  return vars;
}

export function mergeElementStyleForViewport(
  override: SectionStyleOverride | undefined,
  viewport: DeviceViewportKey = 'desktop'
): SectionStyleOverride & ViewportGeometryOverride {
  if (!override) return {};
  const vpOverride =
    viewport === 'mobile'
      ? override.mobile
      : viewport === 'tablet'
        ? override.tablet
        : undefined;
  return {
    bgColor: vpOverride?.bgColor ?? override.bgColor,
    textColor: vpOverride?.textColor ?? override.textColor,
    accentColor: override.accentColor,
    paddingY: vpOverride?.paddingY ?? override.paddingY,
    paddingX: vpOverride?.paddingX ?? override.paddingX,
    borderRadiusPx: vpOverride?.borderRadiusPx ?? override.borderRadiusPx,
    fontSizePx: vpOverride?.fontSizePx ?? override.fontSizePx,
    textAlign: vpOverride?.textAlign ?? override.textAlign,
    hideOnViewport: vpOverride?.hideOnViewport ?? override.hideOnViewport,
    widthPx: vpOverride?.widthPx ?? override.widthPx,
    minHeightPx: vpOverride?.minHeightPx ?? override.minHeightPx,
    offsetX: vpOverride?.offsetX ?? override.offsetX,
    offsetY: vpOverride?.offsetY ?? override.offsetY,
    scalePct: vpOverride?.scalePct ?? override.scalePct,
  };
}

export function resolveElementTransformStyle(
  override: SectionStyleOverride | undefined,
  viewport: DeviceViewportKey = 'desktop'
): Record<string, string | number> | undefined {
  if (!override) return undefined;
  const eff = mergeElementStyleForViewport(override, viewport);
  const style: Record<string, string | number> = {};

  if (eff.hideOnViewport) style.display = 'none';
  if (eff.bgColor) style.backgroundColor = eff.bgColor;
  if (eff.textColor) style.color = eff.textColor;
  if (typeof eff.widthPx === 'number' && eff.widthPx > 0) {
    style.width = `${eff.widthPx}px`;
    style.maxWidth = '100%';
  }
  if (typeof eff.minHeightPx === 'number' && eff.minHeightPx > 0) {
    style.minHeight = `${eff.minHeightPx}px`;
  }
  if (typeof eff.paddingX === 'number' && eff.paddingX >= 0) {
    style.paddingLeft = `${eff.paddingX}px`;
    style.paddingRight = `${eff.paddingX}px`;
  }
  if (typeof eff.paddingY === 'number' && eff.paddingY >= 0) {
    style.paddingTop = `${eff.paddingY}px`;
    style.paddingBottom = `${eff.paddingY}px`;
  }
  if (typeof eff.borderRadiusPx === 'number' && eff.borderRadiusPx >= 0) {
    style.borderRadius = `${eff.borderRadiusPx}px`;
  }
  if (typeof eff.fontSizePx === 'number' && eff.fontSizePx > 0) {
    style.fontSize = `${eff.fontSizePx}px`;
  }
  if (eff.textAlign) style.textAlign = eff.textAlign;

  const ox = typeof eff.offsetX === 'number' ? eff.offsetX : 0;
  const oy = typeof eff.offsetY === 'number' ? eff.offsetY : 0;
  const sc = typeof eff.scalePct === 'number' && eff.scalePct > 0 ? eff.scalePct / 100 : 1;

  if (ox !== 0 || oy !== 0 || sc !== 1) {
    const parts: string[] = [];
    if (ox !== 0 || oy !== 0) parts.push(`translate(${ox}px, ${oy}px)`);
    if (sc !== 1) parts.push(`scale(${Number(sc.toFixed(3))})`);
    style.transform = parts.join(' ');
    style.position = 'relative';
    style.zIndex = 5;
  }

  return Object.keys(style).length > 0 ? style : undefined;
}

export function resolveBannerCinematicClass(
  animationStyle?: CinematicAnimationPreset,
  isDynamicMarquee?: boolean
): string {
  const classes: string[] = [];
  switch (animationStyle) {
    case 'cinematic-fade':
      classes.push('sham-anim-cinematic-fade');
      break;
    case 'curtain-unveil':
      classes.push('sham-anim-curtain-unveil');
      break;
    case 'kinetic-slide':
      classes.push('sham-anim-kinetic-slide');
      break;
    case 'float-parallax':
      classes.push('sham-anim-float-parallax');
      break;
    case 'gold-shimmer':
      classes.push('sham-anim-cinematic-fade', 'sham-shimmer-sweep');
      break;
    case 'none':
    default:
      break;
  }
  if (isDynamicMarquee && animationStyle !== 'gold-shimmer') {
    classes.push('sham-shimmer-sweep');
  }
  return classes.join(' ');
}

export function shouldShowStartupAd(
  config: StartupAdConfig | undefined,
  options?: {
    isLiveEditRequested?: boolean;
    forcePreview?: boolean;
    seenInSession?: boolean;
    lastSeenDate?: string;
    todayDate?: string;
  }
): boolean {
  if (options?.forcePreview) return true;
  if (!config || !config.enabled) return false;
  if (options?.isLiveEditRequested) return false;
  const freq = config.frequency || 'every-visit';
  if (freq === 'once-per-session' && options?.seenInSession) return false;
  if (
    freq === 'once-per-day' &&
    options?.lastSeenDate &&
    options?.todayDate &&
    options.lastSeenDate === options.todayDate
  ) {
    return false;
  }
  return true;
}

// =========================================================================
// BLOG & FASHION JOURNAL ENGINE
// =========================================================================

export function estimateBlogReadingMinutes(content: string): number {
  const words = String(content || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 160));
}

export function filterAndSearchBlogPosts(
  posts: BlogPost[],
  filters?: {
    category?: string;
    tag?: string;
    search?: string;
    includeDrafts?: boolean;
  }
): BlogPost[] {
  const includeDrafts = Boolean(filters?.includeDrafts);
  const categoryFilter = String(filters?.category || '').trim();
  const tagFilter = String(filters?.tag || '').trim();
  const query = normalizeSearchText(String(filters?.search || ''));

  return [...(posts || [])]
    .filter((post) => {
      if (!includeDrafts && !isBlogPostPubliclyVisible(post)) return false;
      if (categoryFilter && categoryFilter !== 'all' && post.category !== categoryFilter) {
        return false;
      }
      if (tagFilter && tagFilter !== 'all' && !(post.tags || []).includes(tagFilter)) {
        return false;
      }
      if (query) {
        const hay = normalizeSearchText(
          [
            post.title,
            post.excerpt,
            post.content,
            post.category,
            post.author,
            ...(post.tags || []),
          ].join(' ')
        );
        if (!hay.includes(query)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
      const da = Date.parse(a.createdAtIso || '') || 0;
      const db = Date.parse(b.createdAtIso || '') || 0;
      return db - da;
    });
}

// =========================================================================
// CUSTOMER RETURN & SIZE EXCHANGE (RMA) WORKFLOW
// =========================================================================

export const RMA_TYPE_LABELS: Record<RmaRequestType, string> = {
  exchange: 'تعویض سایز / رنگ',
  return: 'مرجوعی و استرداد وجه',
};

export const RMA_STATUS_LABELS: Record<RmaRequestStatus, string> = {
  pending_review: 'ثبت درخواست و بررسی کارشناس',
  approved_awaiting_return: 'تاییدشده — در انتظار ارسال کالا',
  received_inspecting: 'دریافت در آتلیه و کنترل کیفیت',
  completed: 'تکمیل و تسویه نهایی',
  rejected: 'رد شده',
};

const RMA_LIFECYCLE_STEPS: Array<{ key: RmaRequestStatus; label: string }> = [
  { key: 'pending_review', label: 'ثبت و بررسی' },
  { key: 'approved_awaiting_return', label: 'تایید ارسال مرسوله' },
  { key: 'received_inspecting', label: 'تحویل و کارشناسی' },
  { key: 'completed', label: 'تعویض یا عودت وجه' },
];

export function resolveRmaLifecycleStage(status: RmaRequestStatus): {
  currentStepIndex: number;
  isRejected: boolean;
  steps: Array<{ key: RmaRequestStatus; label: string }>;
} {
  if (status === 'rejected') {
    return { currentStepIndex: -1, isRejected: true, steps: RMA_LIFECYCLE_STEPS };
  }
  const idx = RMA_LIFECYCLE_STEPS.findIndex((s) => s.key === status);
  return {
    currentStepIndex: idx >= 0 ? idx : 0,
    isRejected: false,
    steps: RMA_LIFECYCLE_STEPS,
  };
}

export function isOrderEligibleForRma(
  order: Pick<OrderRecord, 'status' | 'paymentStatus'>
): boolean {
  return (
    order.status === 'paid' ||
    order.status === 'preparing' ||
    order.status === 'ready_to_ship' ||
    order.status === 'shipped' ||
    order.status === 'delivered'
  );
}

export function validateRmaRequestInput(input: {
  order: OrderRecord;
  productId: string;
  currentSize: string;
  requestType: RmaRequestType;
  reason: string;
  desiredSize?: string;
  desiredColorLabel?: string;
}): {
  ok: boolean;
  error?: string;
  matchedItem?: OrderRecord['items'][number];
} {
  if (!isOrderEligibleForRma(input.order)) {
    return {
      ok: false,
      error: 'ثبت مرجوعی یا تعویض فقط برای سفارش‌های تاییدشده یا ارسال‌شده امکان‌پذیر است.',
    };
  }
  const matchedItem = (input.order.items || []).find(
    (it) => it.productId === input.productId && (!input.currentSize || it.size === input.currentSize)
  );
  if (!matchedItem) {
    return { ok: false, error: 'کالای انتخاب‌شده در اقلام این سفارش یافت نشد.' };
  }
  if (!String(input.reason || '').trim() || String(input.reason).trim().length < 3) {
    return { ok: false, error: 'لطفاً دلیل مرجوعی یا تعویض سایز را مشخص کنید.' };
  }
  if (
    input.requestType === 'exchange' &&
    !String(input.desiredSize || '').trim() &&
    !String(input.desiredColorLabel || '').trim()
  ) {
    return { ok: false, error: 'برای درخواست تعویض، سایز یا رنگ جدید درخواستی را انتخاب کنید.' };
  }
  return { ok: true, matchedItem };
}

// =========================================================================
// COMPLEMENTARY & CROSS-SELL PRODUCTS ENGINE (PDP + CART)
// =========================================================================

export function buildComplementaryProductsForProduct(
  product: Product,
  allProducts: Product[],
  limit = 4
): Product[] {
  const published = (allProducts || []).filter(
    (p) => p.id !== product.id && p.publishStatus !== 'draft'
  );
  const byId = new Map(published.map((p) => [p.id, p]));
  const picked: Product[] = [];
  const seen = new Set<string>();

  const pushUnique = (candidate?: Product) => {
    if (!candidate || seen.has(candidate.id) || picked.length >= limit) return;
    seen.add(candidate.id);
    picked.push(candidate);
  };

  for (const id of [...(product.relatedProductIds || []), ...(product.upsellProductIds || [])]) {
    const found = byId.get(id);
    if (found && isProductAvailable(found)) pushUnique(found);
  }
  for (const id of [...(product.relatedProductIds || []), ...(product.upsellProductIds || [])]) {
    pushUnique(byId.get(id));
  }

  const crossCategory = published
    .filter((p) => p.category !== product.category && isProductAvailable(p))
    .sort((a, b) => (b.salesCount || 0) - (a.salesCount || 0));
  for (const item of crossCategory) {
    if (picked.length >= limit) break;
    pushUnique(item);
  }

  for (const item of published) {
    if (picked.length >= limit) break;
    pushUnique(item);
  }

  return picked.slice(0, limit);
}

export function buildComplementaryProductsForCart(
  cart: CartItem[],
  allProducts: Product[],
  limit = 4
): Product[] {
  const inCartIds = new Set((cart || []).map((c) => c.productId));
  const published = (allProducts || []).filter(
    (p) => p.publishStatus !== 'draft' && !inCartIds.has(p.id)
  );
  const byId = new Map(published.map((p) => [p.id, p]));
  const allMap = new Map((allProducts || []).map((p) => [p.id, p]));
  const picked: Product[] = [];
  const seen = new Set<string>();

  const pushUnique = (candidate?: Product) => {
    if (!candidate || seen.has(candidate.id) || picked.length >= limit) return;
    seen.add(candidate.id);
    picked.push(candidate);
  };

  // Prioritize upsell & complementary items linked directly to items in cart
  for (const cartItem of cart || []) {
    const sourceProd = allMap.get(cartItem.productId);
    if (!sourceProd) continue;
    for (const linkedId of [...(sourceProd.upsellProductIds || []), ...(sourceProd.relatedProductIds || [])]) {
      const target = byId.get(linkedId);
      if (target && isProductAvailable(target)) {
        pushUnique(target);
      }
    }
  }

  // Then fill with cross-category in-stock bestsellers / accessories
  const cartCategories = new Set(
    (cart || []).map((c) => allMap.get(c.productId)?.category).filter(Boolean)
  );
  const sortedInStock = published
    .filter((p) => isProductAvailable(p))
    .sort((a, b) => {
      const aCross = !cartCategories.has(a.category) ? 1 : 0;
      const bCross = !cartCategories.has(b.category) ? 1 : 0;
      if (aCross !== bCross) return bCross - aCross;
      return (b.salesCount || 0) - (a.salesCount || 0);
    });

  for (const p of sortedInStock) {
    if (picked.length >= limit) break;
    pushUnique(p);
  }

  return picked.slice(0, limit);
}

export interface ProductCategoryGroup {
  categoryKey: string;
  categoryTitle: string;
  subcategories: Array<{
    subCategorySlug: string;
    subCategoryTitle: string;
    products: Product[];
  }>;
  products: Product[];
}

export interface CategoryLadderOption {
  slug: string;
  name: string;
  count: number;
  subcategories: Array<{ slug: string; name: string; count: number }>;
}

/**
 * Builds hierarchical category -> subcategory ladder options and grouped product sections
 * for Sales Analytics & Pricing tables.
 */
export function groupAndFilterProductsByCategoryLadder(
  products: Product[],
  categories: CategoryRecord[],
  selectedMainCategory = 'all',
  selectedSubCategory = 'all'
): {
  ladderOptions: CategoryLadderOption[];
  filteredProducts: Product[];
  groups: ProductCategoryGroup[];
} {
  const mainCats = (categories || []).filter((c) => !c.parentId);
  const subCats = (categories || []).filter((c) => Boolean(c.parentId));
  const mainBySlug = new Map(mainCats.map((c) => [c.slug, c]));
  const subByIdOrSlug = new Map<string, CategoryRecord>();
  for (const s of subCats) {
    subByIdOrSlug.set(s.id, s);
    subByIdOrSlug.set(s.slug, s);
  }

  const resolveMainTitle = (p: Product): { key: string; title: string } => {
    const matchedMain = mainBySlug.get(p.category);
    if (matchedMain) return { key: matchedMain.slug, title: matchedMain.name };
    if (p.categoryLabel) return { key: p.category || p.categoryLabel, title: p.categoryLabel };
    const fallbackLabels: Record<string, string> = {
      women: 'پوشاک زنانه',
      men: 'پوشاک مردانه',
      shoes: 'کیف و کفش',
      accessories: 'اکسسوری',
    };
    return {
      key: p.category || 'other',
      title: fallbackLabels[p.category] || 'سایر محصولات',
    };
  };

  const resolveSubTitle = (p: Product): { key: string; title: string } => {
    if (p.subcategoryId) {
      const matched = subByIdOrSlug.get(p.subcategoryId);
      return {
        key: matched?.slug || p.subcategoryId,
        title: matched?.name || p.subcategoryId,
      };
    }
    return { key: '_general', title: 'عمومی دسته' };
  };

  const mainCounts = new Map<string, { name: string; count: number; subs: Map<string, { name: string; count: number }> }>();
  for (const c of mainCats) {
    const subMap = new Map<string, { name: string; count: number }>();
    for (const sc of subCats.filter((x) => x.parentId === c.id)) {
      subMap.set(sc.slug, { name: sc.name, count: 0 });
    }
    mainCounts.set(c.slug, { name: c.name, count: 0, subs: subMap });
  }

  for (const p of products) {
    const main = resolveMainTitle(p);
    const sub = resolveSubTitle(p);
    let bucket = mainCounts.get(main.key);
    if (!bucket) {
      bucket = { name: main.title, count: 0, subs: new Map() };
      mainCounts.set(main.key, bucket);
    }
    bucket.count += 1;
    if (sub.key !== '_general') {
      const existingSub = bucket.subs.get(sub.key) || { name: sub.title, count: 0 };
      existingSub.count += 1;
      bucket.subs.set(sub.key, existingSub);
    }
  }

  const ladderOptions: CategoryLadderOption[] = Array.from(mainCounts.entries())
    .filter(([, val]) => val.count > 0)
    .map(([slug, val]) => ({
      slug,
      name: val.name,
      count: val.count,
      subcategories: Array.from(val.subs.entries())
        .filter(([, sv]) => sv.count > 0)
        .map(([sSlug, sv]) => ({ slug: sSlug, name: sv.name, count: sv.count })),
    }));

  const filteredProducts = products.filter((p) => {
    const main = resolveMainTitle(p);
    if (selectedMainCategory !== 'all' && main.key !== selectedMainCategory) {
      return false;
    }
    if (selectedSubCategory !== 'all') {
      const sub = resolveSubTitle(p);
      if (sub.key !== selectedSubCategory) return false;
    }
    return true;
  });

  const groupMap = new Map<string, ProductCategoryGroup>();
  const subGroupMaps = new Map<string, Map<string, { subCategorySlug: string; subCategoryTitle: string; products: Product[] }>>();

  for (const p of filteredProducts) {
    const main = resolveMainTitle(p);
    const sub = resolveSubTitle(p);
    let grp = groupMap.get(main.key);
    if (!grp) {
      grp = {
        categoryKey: main.key,
        categoryTitle: main.title,
        subcategories: [],
        products: [],
      };
      groupMap.set(main.key, grp);
      subGroupMaps.set(main.key, new Map());
    }
    grp.products.push(p);

    const sMap = subGroupMaps.get(main.key)!;
    let sGrp = sMap.get(sub.key);
    if (!sGrp) {
      sGrp = { subCategorySlug: sub.key, subCategoryTitle: sub.title, products: [] };
      sMap.set(sub.key, sGrp);
    }
    sGrp.products.push(p);
  }

  const groups: ProductCategoryGroup[] = Array.from(groupMap.values()).map((g) => {
    const sMap = subGroupMaps.get(g.categoryKey)!;
    return {
      ...g,
      subcategories: Array.from(sMap.values()),
    };
  });

  return {
    ladderOptions,
    filteredProducts,
    groups,
  };
}



