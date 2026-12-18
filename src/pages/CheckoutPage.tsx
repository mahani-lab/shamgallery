import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Gem,
  Headphones,
  Image as ImageIcon,
  Lock,
  MapPin,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  Upload,
  User,
} from 'lucide-react';
import { HERO_MEDIA } from '../data/products';
import type {
  CartItem,
  CheckoutFormState,
  DiscountCoupon,
  EditableContentMap,
  GiftCard,
  ManagedUser,
  OrderRecord,
  PageId,
  PaymentGatewayConfig,
  Product,
  ShippingMethod,
  SiteAppearanceConfig,
  UserAddress,
} from '../types/store';
import {
  calculateCartTotals,
  formatToman,
  getEnabledPaymentGateways,
  isCardToCardGateway,
  isElementHidden,
  toPersianDigits,
  validateCardToCardCheckout,
  validateCheckoutForm,
} from '../utils/storeLogic';
import { validateUploadFile } from '../utils/mediaUpload';
import { BrandLogo } from '../components/BrandLogo';
import { EditableText } from '../components/EditableText';
import { HeroWaveHeader } from '../components/HeroWaveHeader';
import { ProductImage } from '../components/ProductMedia';

interface CheckoutPageProps {
  cart: CartItem[];
  products: Product[];
  promoCode: string;
  coupons?: DiscountCoupon[];
  giftCards?: GiftCard[];
  shippingMethods?: ShippingMethod[];
  priorOrdersCount?: number;
  currentUser: ManagedUser | null;
  savedAddresses: UserAddress[];
  paymentGateways: PaymentGatewayConfig[];
  content: EditableContentMap;
  appearance?: SiteAppearanceConfig;
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  onToggleHideElement?: (elementId: string, hide: boolean) => void;
  onSelectSection?: (sectionId: string) => void;
  onNavigate: (page: PageId) => void;
  onBack?: () => void;
  onUpdateQty: (productId: string, colorKey: string, size: string, delta: number) => void;
  onRemoveItem: (productId: string, colorKey: string, size: string) => void;
  onCompleteOrder: (
    form: CheckoutFormState,
    total: number,
    gatewayName: string,
    gatewayId?: string
  ) => Promise<OrderRecord | { redirected: true }>;
  onPaymentCallbackConfirmed?: (order: OrderRecord) => void;
}

const PROVINCE_CITIES: Record<string, string[]> = {
  تهران: ['تهران', 'شمیرانات', 'شهریار', 'کرج'],
  اصفهان: ['اصفهان', 'کاشان', 'شاهین‌شهر'],
  فارس: ['شیراز', 'مرودشت'],
  خراسان: ['مشهد', 'نیشابور'],
  گیلان: ['رشت', 'لاهیجان', 'انزلی'],
};

export const CheckoutPage: React.FC<CheckoutPageProps> = ({
  cart,
  products,
  promoCode,
  coupons = [],
  giftCards = [],
  shippingMethods = [],
  priorOrdersCount = 0,
  currentUser,
  savedAddresses,
  paymentGateways,
  content,
  appearance,
  editMode,
  onSaveContent,
  onToggleHideElement,
  onSelectSection,
  onNavigate,
  onBack,
  onUpdateQty,
  onRemoveItem,
  onCompleteOrder,
  onPaymentCallbackConfirmed,
}) => {
  const defaultAddr = savedAddresses.find((a) => a.isDefault) || savedAddresses[0];
  const enabledShipping = shippingMethods.filter((s) => s.enabled);

  const [step, setStep] = useState<2 | 3 | 4>(2);
  const [form, setForm] = useState<CheckoutFormState>({
    fullName: currentUser?.fullName || defaultAddr?.recipient || '',
    phone: currentUser?.phone || defaultAddr?.phone || '',
    province: defaultAddr?.province || 'تهران',
    city: defaultAddr?.city || 'تهران',
    fullAddress: defaultAddr?.fullAddress || '',
    billingSameAsShipping: true,
    paymentMethod: 'online',
    shippingMethodId: enabledShipping[0]?.id,
    giftCardCode: '',
    cardReceiptImageUrl: '',
    cardReceiptText: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [placedOrder, setPlacedOrder] = useState<OrderRecord | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [receiptUploadError, setReceiptUploadError] = useState<string | null>(null);
  const [copiedCard, setCopiedCard] = useState(false);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const paymentResult = params.get('paymentResult');
      if (!paymentResult) return;

      const orderId = params.get('orderId');
      const receiptToken = params.get('receiptToken') || '';
      const reason = params.get('reason');
      window.history.replaceState({}, '', '/checkout');

      if (paymentResult === 'success' && orderId) {
        fetch(`/api/store/orders/${encodeURIComponent(orderId)}/receipt${receiptToken ? `?receiptToken=${encodeURIComponent(receiptToken)}` : ''}`, {
          credentials: 'include',
        })
          .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
          .then(({ ok, json }) => {
            if (ok && json?.order) {
              const confirmed = json.order as OrderRecord;
              setPlacedOrder(confirmed);
              setStep(4);
              onPaymentCallbackConfirmed?.(confirmed);
            } else {
              setStep(3);
              setOrderError(json?.error || 'تایید نهایی رسید پرداخت یافت نشد.');
            }
          })
          .catch(() => {
            setStep(3);
            setOrderError('خطا در دریافت رسید پرداخت از سرور.');
          });
      } else if (paymentResult === 'failed') {
        setStep(3);
        setOrderError(reason || 'تراکنش توسط درگاه بانکی تایید نشد یا لغو شد.');
      }
    } catch {
      // ignore query parse errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (enabledShipping.length > 0 && !enabledShipping.some((s) => s.id === form.shippingMethodId)) {
      setForm((f) => ({ ...f, shippingMethodId: enabledShipping[0].id }));
    }
  }, [enabledShipping, form.shippingMethodId]);

  useEffect(() => {
    if (defaultAddr && !form.fullAddress) {
      setForm((f) => ({
        ...f,
        fullName: f.fullName || defaultAddr.recipient,
        phone: f.phone || defaultAddr.phone,
        province: defaultAddr.province || f.province,
        city: defaultAddr.city || f.city,
        fullAddress: defaultAddr.fullAddress,
      }));
    }
  }, [defaultAddr, form.fullAddress]);

  const selectedShipping =
    enabledShipping.find((s) => s.id === form.shippingMethodId) || enabledShipping[0];

  const matchedGiftCard = (form.giftCardCode || promoCode)
    ? giftCards.find(
        (g) =>
          g.code.toUpperCase() === (form.giftCardCode || promoCode).trim().toUpperCase() &&
          g.active &&
          g.balance > 0
      )
    : undefined;

  const totals = calculateCartTotals(
    cart,
    products,
    matchedGiftCard?.code.toUpperCase() === promoCode.toUpperCase() ? '' : promoCode,
    false,
    {
      coupons,
      giftCard: matchedGiftCard,
      shippingMethod: selectedShipping,
      userEmail: currentUser?.email,
      priorOrdersCount,
    }
  );

  const activeGateways = getEnabledPaymentGateways(paymentGateways, totals.finalTotal);
  const [selectedGatewayId, setSelectedGatewayId] = useState<string>(
    activeGateways[0]?.id || paymentGateways[0]?.id || ''
  );

  const chosenGateway =
    activeGateways.find((g) => g.id === selectedGatewayId) || activeGateways[0] || null;

  useEffect(() => {
    if (activeGateways.length > 0 && !activeGateways.some((g) => g.id === selectedGatewayId)) {
      setSelectedGatewayId(activeGateways[0].id);
    }
  }, [activeGateways, selectedGatewayId]);

  const handleContinueToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateCheckoutForm(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    if (!chosenGateway && activeGateways.length > 0) {
      setSelectedGatewayId(activeGateways[0].id);
    }
    setStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReceiptFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReceiptUploadError(null);
    const check = validateUploadFile(file, 10 * 1024 * 1024);
    if (!check.ok) {
      setReceiptUploadError(check.error);
      e.target.value = '';
      return;
    }
    const cleanType = (file.type || '').toLowerCase();
    if (cleanType.startsWith('video/')) {
      setReceiptUploadError('لطفاً فقط تصویر معتبر رسید واریزی (JPG/PNG/WebP) بارگذاری کنید.');
      e.target.value = '';
      return;
    }
    const ext = file.name.toLowerCase();
    const resolvedContentType = cleanType.startsWith('image/')
      ? cleanType
      : ext.endsWith('.png')
        ? 'image/png'
        : ext.endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg';

    setUploadingReceipt(true);
    try {
      const res = await fetch('/api/store/receipts/upload', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': resolvedContentType,
          'X-File-Name': encodeURIComponent(file.name || 'receipt.jpg'),
        },
        body: file,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok || !json?.url) {
        setReceiptUploadError(json?.error || 'آپلود تصویر فیش واریزی ناموفق بود.');
        return;
      }
      setForm((f) => ({ ...f, cardReceiptImageUrl: String(json.url) }));
    } catch {
      setReceiptUploadError('خطا در ارتباط با سرور برای آپلود تصویر فیش.');
    } finally {
      setUploadingReceipt(false);
      e.target.value = '';
    }
  };

  const handleFinalizePayment = async () => {
    if (!chosenGateway || cart.length === 0) return;
    setOrderError(null);
    const isCardGw = isCardToCardGateway(chosenGateway);
    if (isCardGw) {
      const check = validateCardToCardCheckout({
        cardReceiptImageUrl: form.cardReceiptImageUrl,
        cardReceiptText: form.cardReceiptText,
      });
      if (!check.ok) {
        setOrderError(check.error || 'لطفاً اطلاعات فیش کارت به کارت را تکمیل کنید.');
        return;
      }
    }
    setSubmittingOrder(true);
    try {
      const methodType: CheckoutFormState['paymentMethod'] = isCardGw
        ? 'card_to_card'
        : chosenGateway.providerCode === 'cod'
        ? 'cod'
        : 'online';
      const result = await onCompleteOrder(
        {
          ...form,
          paymentMethod: methodType,
          shippingMethodId: selectedShipping?.id,
          giftCardCode: matchedGiftCard?.code,
          cardReceiptImageUrl: isCardGw ? form.cardReceiptImageUrl : undefined,
          cardReceiptText: isCardGw ? form.cardReceiptText : undefined,
        },
        totals.finalTotal,
        chosenGateway.name,
        chosenGateway.id
      );
      if ('redirected' in result && result.redirected) {
        return;
      }
      setPlacedOrder(result as OrderRecord);
      setStep(4);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setOrderError(
        err instanceof Error && err.message
          ? err.message
          : 'ثبت سفارش با خطا مواجه شد. لطفاً موجودی سبد خرید را بررسی کنید.'
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  const renderProgressBar = (currentStep: 2 | 3 | 4) => {
    const steps = [
      { step: 1, label: 'سبد خرید' },
      { step: 2, label: 'اطلاعات ارسال' },
      { step: 3, label: 'پرداخت' },
      { step: 4, label: 'تکمیل خرید' },
    ];
    return (
      <div className="max-w-3xl mx-auto mb-10">
        <div className="grid grid-cols-4 items-center gap-2 text-center">
          {steps.map((s, idx) => {
            const done = s.step < currentStep || currentStep === 4;
            const active = s.step === currentStep && currentStep !== 4;
            return (
              <div key={s.step} className="flex flex-col items-center gap-1.5 relative">
                {idx < 3 && (
                  <span
                    className={`hidden sm:block absolute top-4 right-1/2 w-full h-px -z-0 ${
                      done ? 'bg-[#142542]/45' : 'bg-[#C99E67]/35'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold tabular-nums ${
                    active
                      ? 'bg-[#C99E67] text-white shadow-md'
                      : done
                        ? 'bg-[#142542] text-white'
                        : 'bg-white border border-[#C99E67]/40 text-[#526583]'
                  }`}
                >
                  {done && !active ? <Check className="w-3.5 h-3.5" /> : toPersianDigits(s.step)}
                </span>
                <span
                  className={`text-xs font-semibold ${
                    active ? 'text-[#A87D47]' : done ? 'text-[#142542]' : 'text-[#526583]'
                  }`}
                >
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  if (placedOrder && step === 4) {
    return (
      <div>
        <HeroWaveHeader
          title="تکمیل خرید"
          subtitle="سفارش شما با موفقیت ثبت و شماره پیگیری اختصاصی صادر شد"
          editMode={editMode}
          onSaveContent={onSaveContent}
        />

        <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6">
          {renderProgressBar(4)}

          <div className="silk-card rounded-3xl p-8 sm:p-10 text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h2 className="text-2xl font-bold text-[#142542]">
              سفارش #{placedOrder.id} با موفقیت ثبت شد!
            </h2>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#142542] text-[#F5DFB5] text-sm font-bold">
              <span>شماره پیگیری سفارش:</span>
              <span dir="ltr" className="font-mono tracking-wider">
                {placedOrder.trackingCode}
              </span>
            </div>
            <p className="text-sm text-[#526583] max-w-md mx-auto">
              رسید سفارش و کد پیگیری در بخش «سفارش‌های من» ذخیره شد و می‌توانید با این شماره از طریق تیکت پشتیبانی سفارش خود را پیگیری کنید.
            </p>
            {(placedOrder.cardReviewStatus === 'pending_verification' ||
              placedOrder.paymentMethod?.includes('کارت')) && (
              <div className="max-w-lg mx-auto rounded-2xl bg-amber-50 border border-amber-200 p-4 text-right space-y-2 text-xs text-amber-900">
                <p className="font-bold flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-700" />
                  <span>سفارش در انتظار تایید فیش کارت‌به‌کارت توسط مدیریت است</span>
                </p>
                <p className="leading-relaxed">
                  فیش واریزی شما ثبت شده است. بلافاصله پس از تایید دستی توسط مدیر فروشگاه، وضعیت سفارش به «پرداخت‌شده» تغییر کرده و امتیاز باشگاه مشتریان شما لحاظ خواهد شد.
                </p>
                {placedOrder.cardReceiptText && (
                  <p className="font-semibold">توضیحات / کد پیگیری فیش: {placedOrder.cardReceiptText}</p>
                )}
                {placedOrder.cardReceiptImageUrl && (
                  <img
                    src={placedOrder.cardReceiptImageUrl}
                    alt="تصویر فیش واریزی"
                    className="w-28 h-28 object-cover rounded-xl border border-amber-200"
                  />
                )}
              </div>
            )}
            <div className="bg-[#FAF5EC] rounded-2xl p-4 border border-[#C99E67]/25 text-sm space-y-2 text-right">
              <div className="flex justify-between">
                <span className="text-[#526583]">خریدار و شماره تماس:</span>
                <span className="font-bold text-[#142542]">
                  {placedOrder.buyerName} ({placedOrder.buyerPhone})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#526583]">مبلغ پرداختی:</span>
                <span className="font-bold text-[#142542] tabular-nums">
                  {formatToman(placedOrder.total)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#526583]">درگاه / روش پرداخت:</span>
                <span className="font-semibold text-[#142542]">{placedOrder.paymentMethod}</span>
              </div>
              {placedOrder.shippingMethodName && (
                <div className="flex justify-between">
                  <span className="text-[#526583]">روش ارسال:</span>
                  <span className="font-semibold text-[#142542]">{placedOrder.shippingMethodName}</span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-[#526583] shrink-0">آدرس ارسال:</span>
                <span className="font-medium text-[#142542]">{placedOrder.shippingAddress}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('account')}
                className="px-6 py-3 rounded-full gold-gradient-btn text-sm font-bold cursor-pointer"
              >
                مشاهده سفارش در پنل کاربری
              </button>
              <button
                type="button"
                onClick={() => onNavigate('shop')}
                className="px-6 py-3 rounded-full bg-white border border-[#C99E67]/40 text-sm font-semibold text-[#142542] hover:bg-[#F3EBD9] cursor-pointer"
              >
                بازگشت به فروشگاه
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <HeroWaveHeader
        title={content['checkout.title']}
        subtitle={
          editMode
            ? content['checkout.subtitle']
            : step === 2
              ? 'مرحله ۲ از ۴: تکمیل مشخصات گیرنده و انتخاب روش ارسال'
              : 'مرحله ۳ از ۴: انتخاب درگاه پرداخت امن و تأیید نهایی'
        }
        titleContentKey="checkout.title"
        subtitleContentKey={editMode ? 'checkout.subtitle' : undefined}
        appearance={appearance}
        sectionId="checkout"
        editMode={editMode}
        onSaveContent={onSaveContent}
        onToggleHideElement={onToggleHideElement}
        onSelectSection={onSelectSection}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {renderProgressBar(step)}

        {cart.length === 0 && !editMode ? (
          <div className="silk-card rounded-3xl p-10 text-center space-y-4">
            <p className="text-lg font-bold text-[#142542]">سبد خرید شما خالی است</p>
            <button
              type="button"
              onClick={() => onNavigate('shop')}
              className="px-6 py-2.5 rounded-full gold-gradient-btn text-sm font-bold cursor-pointer"
            >
              بازگشت به فروشگاه
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            <aside className="lg:col-span-5 space-y-5">
              <div className="silk-card rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#C99E67]/25">
                  <h2 className="text-lg font-bold text-[#142542]">
                    <EditableText
                      contentKey="checkout.summaryTitle"
                      value={content['checkout.summaryTitle']}
                      editMode={editMode}
                      onSave={onSaveContent}
                      elementId="el:checkout.summaryTitle"
                      hidden={isElementHidden(appearance, 'el:checkout.summaryTitle')}
                      onToggleHide={onToggleHideElement}
                    />
                  </h2>
                  <ShoppingBag className="w-5 h-5 text-[#A87D47]" />
                </div>

                <div className="space-y-3">
                  {cart.map((item) => {
                    const product = products.find((p) => p.id === item.productId);
                    if (!product) return null;
                    return (
                      <div
                        key={`${item.productId}-${item.colorKey}-${item.size}`}
                        className="flex items-center gap-3 pb-3 border-b border-[#C99E67]/15"
                      >
                        <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0">
                          <ProductImage product={product} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-sm font-bold text-[#142542] truncate">{product.name}</h3>
                          <p className="text-xs text-[#64748B]">
                            رنگ: {item.colorLabel} | سایز: {item.size}
                          </p>
                          <div className="mt-1.5 flex items-center justify-between">
                            <span className="text-xs font-bold text-[#142542] tabular-nums">
                              {formatToman(product.price * item.quantity)}
                            </span>
                            {step === 2 && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(item.productId, item.colorKey, item.size, 1)}
                                  aria-label="افزایش"
                                  className="w-5 h-5 rounded-full bg-[#F3EBD9] text-xs font-bold cursor-pointer"
                                >
                                  +
                                </button>
                                <span className="text-xs font-bold tabular-nums">
                                  {toPersianDigits(item.quantity)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(item.productId, item.colorKey, item.size, -1)}
                                  aria-label="کاهش"
                                  className="w-5 h-5 rounded-full bg-[#F3EBD9] text-xs font-bold cursor-pointer"
                                >
                                  −
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRemoveItem(item.productId, item.colorKey, item.size)}
                                  aria-label="حذف"
                                  className="text-[#94A3B8] hover:text-rose-600 mr-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-2.5 text-sm tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[#526583]">جمع کل محصولات</span>
                    <span className="font-bold">{formatToman(totals.subtotal)}</span>
                  </div>
                  {(totals.discountAmount > 0 || totals.giftCardDeduction > 0) && (
                    <div className="flex justify-between text-emerald-700">
                      <span>تخفیف / کارت هدیه</span>
                      <span className="font-bold">
                        − {formatToman(totals.discountAmount + totals.giftCardDeduction)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#526583]">
                      هزینه ارسال {selectedShipping ? `(${selectedShipping.carrier})` : ''}
                    </span>
                    <span className="font-bold">
                      {totals.shippingCost === 0 ? 'رایگان' : formatToman(totals.shippingCost)}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#E8D2B0]/55 border border-[#C99E67]/35 px-4 py-3 flex items-center justify-between tabular-nums">
                  <span className="text-sm font-bold text-[#142542]">مبلغ نهایی قابل پرداخت</span>
                  <span className="text-lg font-extrabold text-[#142542]">
                    {formatToman(totals.finalTotal)}
                  </span>
                </div>
              </div>

              {(!isElementHidden(appearance, 'el:checkout.brandCard') || editMode) && (
                <div
                  className={`relative rounded-3xl overflow-hidden bg-[#0A1830] p-6 text-center border border-[#C99E67]/30 shadow-xl ${
                    isElementHidden(appearance, 'el:checkout.brandCard') ? 'opacity-45' : ''
                  }`}
                >
                  {editMode && onToggleHideElement && (
                    <button
                      type="button"
                      onClick={() =>
                        onToggleHideElement(
                          'el:checkout.brandCard',
                          !isElementHidden(appearance, 'el:checkout.brandCard')
                        )
                      }
                      className="absolute top-2.5 left-2.5 z-20 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shadow cursor-pointer"
                    >
                      {isElementHidden(appearance, 'el:checkout.brandCard')
                        ? 'بازگردانی کارت'
                        : 'حذف کارت برند'}
                    </button>
                  )}
                  <img
                    src={HERO_MEDIA.moonBlossoms}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover opacity-45"
                  />
                  <div className="relative z-10 flex flex-col items-center gap-2">
                    <BrandLogo
                      title={content['brand.title']}
                      subtitle={content['brand.subtitle']}
                      size="header"
                    />
                    <p className="font-editorial italic text-sm text-[#F5DFB5]/90">More than Fashion</p>
                  </div>
                </div>
              )}
            </aside>

            {step === 2 && (
              <form
                onSubmit={handleContinueToPayment}
                noValidate
                className="lg:col-span-7 silk-card rounded-3xl p-6 sm:p-8 space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#C99E67]/25">
                  <div className="flex items-center gap-2.5">
                    <Truck className="w-5 h-5 text-[#A87D47]" />
                    <h2 className="text-lg font-bold text-[#142542]">
                      <EditableText
                        contentKey="checkout.shippingTitle"
                        value={content['checkout.shippingTitle']}
                        editMode={editMode}
                        onSave={onSaveContent}
                        elementId="el:checkout.shippingTitle"
                        hidden={isElementHidden(appearance, 'el:checkout.shippingTitle')}
                        onToggleHide={onToggleHideElement}
                      />
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => (onBack ? onBack() : onNavigate('cart'))}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#526583] hover:text-[#142542] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                    <EditableText
                      contentKey="checkout.backBtn"
                      value={content['checkout.backBtn']}
                      editMode={editMode}
                      onSave={onSaveContent}
                      elementId="el:checkout.backBtn"
                      hidden={isElementHidden(appearance, 'el:checkout.backBtn')}
                      onToggleHide={onToggleHideElement}
                    />
                  </button>
                </div>

                {savedAddresses.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#526583]">انتخاب سریع از آدرس‌های ذخیره شده:</p>
                    <div className="flex flex-wrap gap-2">
                      {savedAddresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              fullName: addr.recipient,
                              phone: addr.phone,
                              province: addr.province,
                              city: addr.city,
                              fullAddress: addr.fullAddress,
                            }))
                          }
                          className="px-3.5 py-1.5 rounded-xl bg-[#FAF5EC] border border-[#C99E67]/35 text-xs font-semibold text-[#142542] hover:bg-[#E8D2B0]/50 cursor-pointer"
                        >
                          {addr.title} ({addr.city})
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="chk-name" className="block text-sm font-semibold text-[#142542] mb-1.5">
                      نام و نام خانوادگی <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#A87D47] absolute right-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="chk-name"
                        type="text"
                        value={form.fullName}
                        onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                        placeholder="نام خود را وارد کنید"
                        className="w-full pr-9 pl-3 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm focus:outline-none focus:border-[#C99E67]"
                      />
                    </div>
                    {errors.fullName && <p className="text-xs text-rose-600 mt-1">{errors.fullName}</p>}
                  </div>

                  <div>
                    <label htmlFor="chk-phone" className="block text-sm font-semibold text-[#142542] mb-1.5">
                      شماره تماس <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[#A87D47] absolute right-3 top-1/2 -translate-y-1/2" />
                      <input
                        id="chk-phone"
                        type="tel"
                        dir="ltr"
                        value={form.phone}
                        onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                        placeholder="09121234567"
                        className="w-full pr-9 pl-3 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm text-right focus:outline-none focus:border-[#C99E67]"
                      />
                    </div>
                    {errors.phone && <p className="text-xs text-rose-600 mt-1">{errors.phone}</p>}
                  </div>

                  <div>
                    <label htmlFor="chk-province" className="block text-sm font-semibold text-[#142542] mb-1.5">
                      استان <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="chk-province"
                      value={form.province}
                      onChange={(e) => {
                        const nextProv = e.target.value;
                        setForm((f) => ({
                          ...f,
                          province: nextProv,
                          city: PROVINCE_CITIES[nextProv]?.[0] || '',
                        }));
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm focus:outline-none focus:border-[#C99E67]"
                    >
                      {Object.keys(PROVINCE_CITIES).map((prov) => (
                        <option key={prov} value={prov}>
                          {prov}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="chk-city" className="block text-sm font-semibold text-[#142542] mb-1.5">
                      شهر <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="chk-city"
                      value={form.city}
                      onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm focus:outline-none focus:border-[#C99E67]"
                    >
                      {(PROVINCE_CITIES[form.province] || [form.city]).map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="chk-address" className="block text-sm font-semibold text-[#142542] mb-1.5">
                    آدرس کامل <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-[#A87D47] absolute right-3 top-3.5" />
                    <input
                      id="chk-address"
                      type="text"
                      value={form.fullAddress}
                      onChange={(e) => setForm((f) => ({ ...f, fullAddress: e.target.value }))}
                      placeholder="خیابان، کوچه، پلاک، واحد..."
                      className="w-full pr-9 pl-3 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm focus:outline-none focus:border-[#C99E67]"
                    />
                  </div>
                  {errors.fullAddress && (
                    <p className="text-xs text-rose-600 mt-1">{errors.fullAddress}</p>
                  )}
                </div>

                {enabledShipping.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-[#C99E67]/20">
                    <p className="text-sm font-bold text-[#142542]">انتخاب روش ارسال:</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {enabledShipping.map((sm) => {
                        const selected = selectedShipping?.id === sm.id;
                        return (
                          <button
                            key={sm.id}
                            type="button"
                            onClick={() => setForm((f) => ({ ...f, shippingMethodId: sm.id }))}
                            className={`p-3 rounded-2xl border text-right transition-all cursor-pointer ${
                              selected
                                ? 'bg-[#E8D2B0]/45 border-[#C99E67]'
                                : 'bg-white border-[#C99E67]/25 hover:border-[#C99E67]/60'
                            }`}
                          >
                            <p className="text-xs font-bold text-[#142542]">{sm.name}</p>
                            <p className="text-[11px] text-[#526583] mt-0.5">
                              {sm.carrier} · {sm.estimatedDays}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.billingSameAsShipping}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, billingSameAsShipping: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#142542] rounded"
                  />
                  <span>آدرس صورتحساب با آدرس ارسال یکسان است</span>
                </label>

                <button
                  type="submit"
                  className="w-full py-3.5 px-6 rounded-full gold-gradient-btn text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>ادامه به مرحله پرداخت</span>
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </form>
            )}

            {step === 3 && (
              <div className="lg:col-span-7 silk-card rounded-3xl p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#C99E67]/25">
                  <div className="flex items-center gap-2.5">
                    <CreditCard className="w-5 h-5 text-[#A87D47]" />
                    <h2 className="text-lg font-bold text-[#142542]">
                      <EditableText
                        contentKey="checkout.paymentTitle"
                        value={content['checkout.paymentTitle']}
                        editMode={editMode}
                        onSave={onSaveContent}
                        elementId="el:checkout.paymentTitle"
                        hidden={isElementHidden(appearance, 'el:checkout.paymentTitle')}
                        onToggleHide={onToggleHideElement}
                      />
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#526583] hover:text-[#142542] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                    <span>ویرایش اطلاعات ارسال</span>
                  </button>
                </div>

                <div className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/25 text-xs sm:text-sm space-y-1">
                  <p className="font-bold text-[#142542]">گیرنده: {form.fullName} ({form.phone})</p>
                  <p className="text-[#526583]">
                    نشانی ارسال: {form.province}، {form.city}، {form.fullAddress}
                  </p>
                </div>

                <div className="space-y-3">
                  <p className="text-sm font-bold text-[#142542]">درگاه‌های پرداخت فعال:</p>

                  {activeGateways.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                      در حال حاضر هیچ درگاه پرداختی برای این مبلغ فعال نیست.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {activeGateways.map((gw) => {
                        const selected = chosenGateway?.id === gw.id;
                        return (
                          <button
                            key={gw.id}
                            type="button"
                            onClick={() => {
                              setSelectedGatewayId(gw.id);
                            }}
                            className={`w-full p-4 rounded-2xl border text-right transition-all flex items-center justify-between gap-3 cursor-pointer ${
                              selected
                                ? 'bg-[#E8D2B0]/45 border-[#C99E67] shadow-sm'
                                : 'bg-white border-[#C99E67]/25 hover:border-[#C99E67]/60'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-[#142542]">{gw.name}</span>
                                {gw.sandboxMode && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                    حالت آزمایشی (تست)
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#526583]">{gw.subtitle}</p>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                selected ? 'border-[#142542] bg-[#142542]' : 'border-[#C99E67]/50'
                              }`}
                            >
                              {selected && <span className="w-2 h-2 rounded-full bg-white" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {chosenGateway && isCardToCardGateway(chosenGateway) && (
                  <div
                    data-testid="card-to-card-box"
                    className="p-5 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/45 space-y-4 text-xs sm:text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#C99E67]/25">
                      <p className="font-extrabold text-[#142542]">
                        اطلاعات کارت مقصد برای واریز کارت‌به‌کارت
                      </p>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                        تایید دستی پس از بررسی فیش
                      </span>
                    </div>

                    <div className="bg-white rounded-xl p-3.5 border border-[#C99E67]/30 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-[11px] text-[#526583]">شماره کارت بانکی</p>
                        <p dir="ltr" className="font-mono text-base font-extrabold text-[#142542] tracking-wider">
                          {chosenGateway.cardNumber || chosenGateway.merchantId || '۶۰۳۷-۹۹۷۷-۱۲۳۴-۵۶۷۸'}
                        </p>
                        <p className="text-xs text-[#526583]">
                          به نام: <strong className="text-[#142542]">{chosenGateway.cardHolder || 'گالری شَـم'}</strong>
                          {chosenGateway.bankName ? ` · ${chosenGateway.bankName}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const num = (chosenGateway.cardNumber || chosenGateway.merchantId || '').replace(/[^0-9]/g, '');
                          navigator.clipboard?.writeText(num || chosenGateway.cardNumber || '').catch(() => {});
                          setCopiedCard(true);
                          setTimeout(() => setCopiedCard(false), 2500);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A1830] text-[#F5DFB5] text-xs font-bold cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copiedCard ? 'کپی شد!' : 'کپی شماره کارت'}</span>
                      </button>
                    </div>

                    {chosenGateway.transferInstructions && (
                      <p className="text-xs text-[#526583] leading-relaxed">
                        {chosenGateway.transferInstructions}
                      </p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-[#142542]">
                          آپلود تصویر فیش واریزی (اختیاری در صورت ثبت کد پیگیری)
                        </label>
                        <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white border border-dashed border-[#C99E67] text-xs font-bold text-[#142542] hover:bg-[#F3EBD9] cursor-pointer">
                          <Upload className="w-4 h-4 text-[#A87D47]" />
                          <span>
                            {uploadingReceipt
                              ? 'در حال بارگذاری...'
                              : form.cardReceiptImageUrl
                              ? 'تغییر تصویر فیش'
                              : 'انتخاب و آپلود تصویر فیش'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingReceipt}
                            onChange={handleReceiptFileUpload}
                            className="hidden"
                          />
                        </label>
                        {receiptUploadError && (
                          <p className="text-[11px] text-rose-600 font-semibold">{receiptUploadError}</p>
                        )}
                        {form.cardReceiptImageUrl && (
                          <div className="flex items-center gap-2 pt-1">
                            <img
                              src={form.cardReceiptImageUrl}
                              alt="پیش‌نمایش فیش"
                              className="w-12 h-12 rounded-lg object-cover border border-[#C99E67]/30"
                            />
                            <span className="text-[11px] text-emerald-700 font-bold inline-flex items-center gap-1">
                              <ImageIcon className="w-3.5 h-3.5" />
                              فیش پیوست شد
                            </span>
                            <button
                              type="button"
                              onClick={() => setForm((f) => ({ ...f, cardReceiptImageUrl: '' }))}
                              className="text-[11px] text-rose-600 font-bold hover:underline cursor-pointer mr-auto"
                            >
                              حذف
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="chk-receipt-text" className="block text-xs font-bold text-[#142542]">
                          کد پیگیری بانکی یا ۴ رقم آخر کارت واریزکننده
                        </label>
                        <input
                          id="chk-receipt-text"
                          type="text"
                          value={form.cardReceiptText || ''}
                          onChange={(e) => setForm((f) => ({ ...f, cardReceiptText: e.target.value }))}
                          placeholder="مثال: پیگیری ۴۸۲۹۱۰ یا کارت ۶۰۳۷-۱۲۳۴"
                          className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#C99E67]/35 text-xs focus:outline-none focus:border-[#C99E67]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {orderError && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                    {orderError}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="sm:w-1/3 py-3.5 px-5 rounded-full bg-white border border-[#C99E67]/40 text-sm font-bold text-[#142542] hover:bg-[#F3EBD9] cursor-pointer"
                  >
                    مرحله قبل
                  </button>
                  <button
                    type="button"
                    disabled={!chosenGateway || submittingOrder}
                    onClick={handleFinalizePayment}
                    className="sm:w-2/3 py-3.5 px-6 rounded-full gold-gradient-btn text-base font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Lock className="w-4 h-4" />
                    {submittingOrder ? (
                      <span>در حال ثبت سفارش...</span>
                    ) : (
                      <EditableText
                        contentKey="checkout.submitBtn"
                        value={content['checkout.submitBtn']}
                        editMode={editMode}
                        onSave={onSaveContent}
                        elementId="el:checkout.submitBtn"
                        hidden={isElementHidden(appearance, 'el:checkout.submitBtn')}
                        onToggleHide={onToggleHideElement}
                      />
                    )}
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-center text-xs text-[#526583] flex items-center justify-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#A87D47]" />
                  <span>پرداخت شما کاملاً امن و تحت رمزنگاری بانکی انجام می‌شود</span>
                </p>
              </div>
            )}
          </div>
        )}

        {(!isElementHidden(appearance, 'el:checkout.trustStrip') || editMode) && (
          <div
            className={`relative mt-12 grid grid-cols-2 lg:grid-cols-4 gap-4 py-6 px-4 silk-card rounded-3xl ${
              isElementHidden(appearance, 'el:checkout.trustStrip') ? 'opacity-45' : ''
            }`}
          >
            {editMode && onToggleHideElement && (
              <button
                type="button"
                onClick={() =>
                  onToggleHideElement(
                    'el:checkout.trustStrip',
                    !isElementHidden(appearance, 'el:checkout.trustStrip')
                  )
                }
                className="absolute -top-3 left-4 z-20 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shadow cursor-pointer"
              >
                {isElementHidden(appearance, 'el:checkout.trustStrip')
                  ? 'بازگردانی نوار اعتماد'
                  : 'حذف نوار اعتماد'}
              </button>
            )}
            {[
              { icon: Gem, title: 'کیفیت بی‌نظیر', sub: 'انتخاب بهترین‌ها برای شما' },
              { icon: ShieldCheck, title: 'خرید امن و مطمئن', sub: 'با خیال راحت خرید کنید' },
              { icon: Truck, title: 'ارسال سریع', sub: 'در کوتاه‌ترین زمان' },
              { icon: Headphones, title: 'پشتیبانی حرفه‌ای', sub: 'همیشه در کنار شما' },
            ].map((b, i) => {
              const Icon = b.icon;
              return (
                <div key={i} className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#F3EBD9] text-[#A87D47] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#142542]">{b.title}</p>
                    <p className="text-xs text-[#526583]">{b.sub}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
