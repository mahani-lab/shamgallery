import React, { useState } from 'react';
import {
  Check,
  ChevronLeft,
  CreditCard,
  Heart,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
} from 'lucide-react';
import { HERO_MEDIA } from '../data/products';
import type {
  CartItem,
  DiscountCoupon,
  EditableContentMap,
  GiftCard,
  PageId,
  Product,
  ProductColorOption,
  ShippingMethod,
  SiteAppearanceConfig,
} from '../types/store';
import {
  buildComplementaryProductsForCart,
  calculateCartTotals,
  evaluateCouponForCart,
  findFirstAvailableVariant,
  formatToman,
  getVariantStock,
  isElementHidden,
  isProductAvailable,
  toPersianDigits,
} from '../utils/storeLogic';
import { BrandLogo } from '../components/BrandLogo';
import { EditableText } from '../components/EditableText';
import { HeroWaveHeader } from '../components/HeroWaveHeader';
import { ProductImage } from '../components/ProductMedia';

interface CartPageProps {
  cart: CartItem[];
  products: Product[];
  wishlistIds: string[];
  promoCode: string;
  coupons?: DiscountCoupon[];
  giftCards?: GiftCard[];
  shippingMethods?: ShippingMethod[];
  userEmail?: string;
  priorOrdersCount?: number;
  content: EditableContentMap;
  appearance?: SiteAppearanceConfig;
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  onToggleHideElement?: (elementId: string, hide: boolean) => void;
  onSelectSection?: (sectionId: string) => void;
  onNavigate: (page: PageId, options?: { productId?: string }) => void;
  onProceedToCheckout: () => void;
  onUpdateQty: (productId: string, colorKey: string, size: string, delta: number) => void;
  onRemoveItem: (productId: string, colorKey: string, size: string) => void;
  onApplyPromo: (code: string) => void;
  onValidatePromoCode?: (code: string) => Promise<{ ok: boolean; error?: string; label?: string }>;
  onToggleWishlist: (productId: string) => void;
  onAddToCart?: (product: Product, color?: ProductColorOption, size?: string) => void;
}

export const CartPage: React.FC<CartPageProps> = ({
  cart,
  products,
  wishlistIds,
  promoCode,
  coupons = [],
  giftCards = [],
  shippingMethods = [],
  userEmail,
  priorOrdersCount = 0,
  content,
  appearance,
  editMode,
  onSaveContent,
  onToggleHideElement,
  onSelectSection,
  onNavigate,
  onProceedToCheckout,
  onUpdateQty,
  onRemoveItem,
  onApplyPromo,
  onValidatePromoCode,
  onToggleWishlist,
  onAddToCart,
}) => {
  const [promoInput, setPromoInput] = useState(promoCode);
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);

  const matchedGiftCard = promoCode
    ? giftCards.find((g) => g.code.toUpperCase() === promoCode.toUpperCase() && g.active && g.balance > 0)
    : undefined;

  const totals = calculateCartTotals(cart, products, matchedGiftCard ? '' : promoCode, false, {
    coupons,
    giftCard: matchedGiftCard,
    shippingMethod: shippingMethods.find((s) => s.enabled),
    userEmail,
    priorOrdersCount,
  });

  const recommendations = buildComplementaryProductsForCart(cart, products, 4);

  const handlePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = promoInput.trim().toUpperCase();
    if (!trimmed) {
      onApplyPromo('');
      setPromoFeedback(null);
      return;
    }
    setCheckingPromo(true);
    try {
      if (onValidatePromoCode) {
        const res = await onValidatePromoCode(trimmed);
        if (res.ok) {
          onApplyPromo(trimmed);
          setPromoFeedback(`${res.label || 'تخفیف'} با موفقیت اعمال شد.`);
        } else {
          onApplyPromo('');
          setPromoFeedback(res.error || 'کد تخفیف یا کارت هدیه معتبر نیست.');
        }
        return;
      }
      const res = evaluateCouponForCart(trimmed, coupons, cart, products, userEmail, priorOrdersCount);
      if (res.valid) {
        onApplyPromo(trimmed);
        setPromoFeedback(`${res.label} با موفقیت اعمال شد.`);
      } else {
        onApplyPromo('');
        setPromoFeedback(res.error || 'کد تخفیف معتبر نیست.');
      }
    } finally {
      setCheckingPromo(false);
    }
  };

  return (
    <div>
      <HeroWaveHeader
        title={content['cart.title']}
        subtitle={content['cart.subtitle']}
        titleContentKey="cart.title"
        subtitleContentKey="cart.subtitle"
        appearance={appearance}
        sectionId="cart"
        editMode={editMode}
        onSaveContent={onSaveContent}
        onToggleHideElement={onToggleHideElement}
        onSelectSection={onSelectSection}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <div className="max-w-3xl mx-auto mb-10">
          <div className="grid grid-cols-4 items-center gap-2 text-center">
            {[
              { step: 1, label: 'سبد خرید', active: true },
              { step: 2, label: 'اطلاعات ارسال', active: false },
              { step: 3, label: 'پرداخت', active: false },
              { step: 4, label: 'تکمیل خرید', active: false },
            ].map((s, idx) => (
              <div key={s.step} className="flex flex-col items-center gap-1.5 relative">
                {idx < 3 && (
                  <span
                    className="hidden sm:block absolute top-4 right-1/2 w-full h-px bg-[#C99E67]/35 -z-0"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold tabular-nums ${
                    s.active
                      ? 'bg-[#C99E67] text-white shadow-md'
                      : 'bg-white border border-[#C99E67]/40 text-[#526583]'
                  }`}
                >
                  {s.active ? toPersianDigits(s.step) : <Check className="w-3.5 h-3.5 opacity-45" />}
                </span>
                <span className={`text-xs font-semibold ${s.active ? 'text-[#A87D47]' : 'text-[#526583]'}`}>
                  {s.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          <div className="lg:col-span-8 space-y-6">
            {cart.length === 0 ? (
              <div className="silk-card rounded-3xl p-12 text-center space-y-4">
                <ShoppingBag className="w-12 h-12 mx-auto text-[#C99E67]" />
                <h2 className="text-xl font-bold text-[#142542]">
                  <EditableText
                    contentKey="cart.emptyTitle"
                    value={content['cart.emptyTitle']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:cart.emptyTitle"
                    hidden={isElementHidden(appearance, 'el:cart.emptyTitle')}
                    onToggleHide={onToggleHideElement}
                  />
                </h2>
                <p className="text-sm text-[#526583]">
                  <EditableText
                    contentKey="cart.emptyBody"
                    value={content['cart.emptyBody']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    multiline
                    elementId="el:cart.emptyBody"
                    hidden={isElementHidden(appearance, 'el:cart.emptyBody')}
                    onToggleHide={onToggleHideElement}
                  />
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('shop')}
                  className="px-7 py-3 rounded-full gold-gradient-btn text-sm font-bold cursor-pointer"
                >
                  <EditableText
                    contentKey="cart.emptyBtn"
                    value={content['cart.emptyBtn']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:cart.emptyBtn"
                    hidden={isElementHidden(appearance, 'el:cart.emptyBtn')}
                    onToggleHide={onToggleHideElement}
                  />
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {cart.map((item) => {
                  const product = products.find((p) => p.id === item.productId);
                  if (!product) return null;
                  const wished = wishlistIds.includes(product.id);
                  const maxStock = getVariantStock(product, item.colorKey, item.size);

                  return (
                    <div
                      key={`${item.productId}-${item.colorKey}-${item.size}`}
                      className="silk-card rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-4 w-full sm:w-auto">
                        <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden shrink-0">
                          <button
                            type="button"
                            onClick={() => onNavigate('product', { productId: product.id })}
                            className="w-full h-full block cursor-pointer"
                          >
                            <ProductImage product={product} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleWishlist(product.id)}
                            aria-label={`علاقه‌مندی ${product.name}`}
                            className={`absolute top-2 left-2 w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                              wished ? 'bg-[#C99E67] text-white' : 'bg-white/90 text-[#142542]'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${wished ? 'fill-current' : ''}`} />
                          </button>
                        </div>

                        <div className="space-y-1 text-right">
                          <button
                            type="button"
                            onClick={() => onNavigate('product', { productId: product.id })}
                            className="text-base sm:text-lg font-bold text-[#142542] hover:text-[#A87D47] cursor-pointer"
                          >
                            {product.name}
                          </button>
                          <p className="text-xs sm:text-sm text-[#526583]">
                            رنگ: {item.colorLabel} <span className="mx-1">|</span> سایز: {item.size}
                          </p>
                          <p className="text-[11px] font-semibold text-[#A87D47] tabular-nums">
                            {maxStock === 0
                              ? 'ناموجود در انبار'
                              : `موجودی انبار: ${toPersianDigits(maxStock)} عدد`}
                          </p>
                          <p className="text-base font-extrabold text-[#142542] pt-1 tabular-nums">
                            {formatToman(product.price * item.quantity)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 self-end sm:self-center">
                        <div className="inline-flex items-center gap-3 px-3 py-1.5 rounded-full bg-white border border-[#C99E67]/35 shadow-sm">
                          <button
                            type="button"
                            disabled={item.quantity >= maxStock}
                            onClick={() => onUpdateQty(item.productId, item.colorKey, item.size, 1)}
                            aria-label={`افزایش تعداد ${product.name}`}
                            className="w-6 h-6 rounded-full flex items-center justify-center text-[#142542] hover:bg-[#F3EBD9] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-sm font-bold text-[#142542] min-w-[20px] text-center tabular-nums">
                            {toPersianDigits(item.quantity)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.productId, item.colorKey, item.size, -1)}
                            aria-label={`کاهش تعداد ${product.name}`}
                            className="w-6 h-6 rounded-full flex items-center justify-center text-[#142542] hover:bg-[#F3EBD9] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.productId, item.colorKey, item.size)}
                          aria-label={`حذف ${product.name} از سبد خرید`}
                          className="p-2 rounded-full text-[#64748B] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {recommendations.length > 0 && (!isElementHidden(appearance, 'el:cart.recommendations') || editMode) && (
              <div
                data-testid="cart-complementary-section"
                className={`pt-6 relative ${isElementHidden(appearance, 'el:cart.recommendations') ? 'opacity-45' : ''}`}
              >
                {editMode && onToggleHideElement && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleHideElement(
                        'el:cart.recommendations',
                        !isElementHidden(appearance, 'el:cart.recommendations')
                      )
                    }
                    className="mb-2 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                  >
                    {isElementHidden(appearance, 'el:cart.recommendations')
                      ? 'بازگردانی بخش پیشنهاد ویژه'
                      : 'حذف بخش پیشنهاد ویژه'}
                  </button>
                )}
                <div className="flex items-center gap-4 mb-5">
                  <span className="flex-1 h-px bg-[#C99E67]/35" aria-hidden="true" />
                  <h3 className="text-base sm:text-lg font-bold text-[#142542]">
                    <EditableText
                      contentKey="cart.recommendationsTitle"
                      value={content['cart.recommendationsTitle'] || 'محصولات مکمل پیشنهادی برای تکمیل سبد خرید'}
                      editMode={editMode}
                      onSave={onSaveContent}
                      elementId="el:cart.recommendationsTitle"
                      hidden={isElementHidden(appearance, 'el:cart.recommendationsTitle')}
                      onToggleHide={onToggleHideElement}
                    />
                  </h3>
                  <span className="flex-1 h-px bg-[#C99E67]/35" aria-hidden="true" />
                </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {recommendations.map((rec) => {
                  const avail = isProductAvailable(rec);
                  const firstVariant = findFirstAvailableVariant(rec);
                  return (
                    <div
                      key={rec.id}
                      className="silk-card rounded-2xl overflow-hidden group hover:-translate-y-1 transition-all flex flex-col justify-between"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => onNavigate('product', { productId: rec.id })}
                          className="w-full aspect-[4/3.5] block cursor-pointer"
                        >
                          <ProductImage product={rec} />
                        </button>
                        <div className="p-3 pb-2 text-center">
                          <button
                            type="button"
                            onClick={() => onNavigate('product', { productId: rec.id })}
                            className="text-xs sm:text-sm font-bold text-[#142542] hover:text-[#A87D47] truncate block w-full cursor-pointer"
                          >
                            {rec.name}
                          </button>
                          <p className="text-xs font-semibold text-[#526583] mt-1 tabular-nums">
                            {formatToman(rec.price)}
                          </p>
                        </div>
                      </div>
                      {onAddToCart && (
                        <div className="px-3 pb-3">
                          <button
                            type="button"
                            disabled={!avail || !firstVariant}
                            data-testid={`cart-complementary-add-${rec.id}`}
                            onClick={() =>
                              onAddToCart(rec, firstVariant?.color, firstVariant?.size)
                            }
                            className="w-full py-1.5 px-2.5 rounded-xl bg-[#0A1830] hover:bg-[#142542] text-[#F5DFB5] text-[11px] font-bold inline-flex items-center justify-center gap-1 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
                          >
                            <ShoppingBag className="w-3 h-3 text-[#C99E67]" />
                            <span>{avail ? '+ افزودن به سبد' : 'ناموجود'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            )}
          </div>

          <aside className="lg:col-span-4 space-y-5">
            <div className="silk-card rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#C99E67]/25">
                <h2 className="text-lg font-bold text-[#142542]">
                  <EditableText
                    contentKey="cart.summaryTitle"
                    value={content['cart.summaryTitle']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:cart.summaryTitle"
                    hidden={isElementHidden(appearance, 'el:cart.summaryTitle')}
                    onToggleHide={onToggleHideElement}
                  />
                </h2>
                <ShoppingBag className="w-5 h-5 text-[#A87D47]" />
              </div>

              <div className="space-y-3 text-sm tabular-nums">
                <div className="flex items-center justify-between text-[#334155]">
                  <span>جمع کل محصولات ({toPersianDigits(totals.itemCount)} کالا)</span>
                  <span className="font-bold text-[#142542]">{formatToman(totals.subtotal)}</span>
                </div>

                {(totals.discountAmount > 0 || totals.giftCardDeduction > 0) && (
                  <div className="flex items-center justify-between text-emerald-700">
                    <span>{totals.discountLabel || `کارت هدیه ${matchedGiftCard?.code}`}</span>
                    <span className="font-bold">
                      − {formatToman(totals.discountAmount + totals.giftCardDeduction)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between text-[#334155]">
                  <span className="inline-flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-[#A87D47]" />
                    هزینه ارسال
                  </span>
                  <span className="font-bold text-[#142542]">
                    {totals.shippingCost === 0 ? 'رایگان' : formatToman(totals.shippingCost)}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-[#C99E67]/25 flex items-center justify-between tabular-nums">
                <span className="text-sm font-bold text-[#142542]">مبلغ قابل پرداخت</span>
                <span className="text-lg font-extrabold text-[#142542]">
                  {formatToman(totals.finalTotal)}
                </span>
              </div>

              <button
                type="button"
                disabled={cart.length === 0}
                onClick={onProceedToCheckout}
                className="w-full py-3.5 px-5 rounded-full gold-gradient-btn text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <EditableText
                  contentKey="cart.checkoutBtn"
                  value={content['cart.checkoutBtn']}
                  editMode={editMode}
                  onSave={onSaveContent}
                  elementId="el:cart.checkoutBtn"
                  hidden={isElementHidden(appearance, 'el:cart.checkoutBtn')}
                  onToggleHide={onToggleHideElement}
                />
              </button>

              {(!isElementHidden(appearance, 'el:cart.promoForm') || editMode) && (
                <div className={`relative ${isElementHidden(appearance, 'el:cart.promoForm') ? 'opacity-45' : ''}`}>
                  {editMode && onToggleHideElement && (
                    <button
                      type="button"
                      onClick={() =>
                        onToggleHideElement(
                          'el:cart.promoForm',
                          !isElementHidden(appearance, 'el:cart.promoForm')
                        )
                      }
                      className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      {isElementHidden(appearance, 'el:cart.promoForm')
                        ? 'بازگردانی کادر کد تخفیف'
                        : 'حذف کادر کد تخفیف'}
                    </button>
                  )}
                  <form onSubmit={handlePromoSubmit} className="pt-2 space-y-2">
                    <div className="flex items-center gap-2 bg-white border border-[#C99E67]/30 rounded-full p-1.5">
                      <Tag className="w-4 h-4 text-[#A87D47] mr-2 shrink-0" />
                      <input
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value)}
                        placeholder={content['cart.promoPlaceholder'] || 'کد تخفیف یا کارت هدیه'}
                        aria-label="کد تخفیف"
                        className="flex-1 bg-transparent text-xs text-[#142542] focus:outline-none min-w-0"
                      />
                      <button
                        type="submit"
                        disabled={checkingPromo}
                        className="px-4 py-1.5 rounded-full bg-[#D9B785] hover:bg-[#C2965B] text-white text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        <EditableText
                          contentKey="cart.promoApplyBtn"
                          value={content['cart.promoApplyBtn']}
                          editMode={editMode}
                          onSave={onSaveContent}
                        />
                      </button>
                    </div>
                    {promoFeedback && (
                      <p className="text-xs text-[#A87D47] px-2">{promoFeedback}</p>
                    )}
                  </form>
                </div>
              )}

              {(!isElementHidden(appearance, 'el:cart.continueBtn') || editMode) && (
                <button
                  type="button"
                  onClick={() => {
                    const link = appearance?.sectionLinks?.cartContinueBtn;
                    if (link?.customUrl && (link.customUrl.startsWith('/') || /^https?:\/\//i.test(link.customUrl))) {
                      window.location.assign(link.customUrl);
                      return;
                    }
                    onNavigate(link?.targetPage || 'shop');
                  }}
                  className="w-full pt-2 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-[#142542] hover:text-[#A87D47] cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <EditableText
                    contentKey="cart.continueBtn"
                    value={content['cart.continueBtn']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:cart.continueBtn"
                    hidden={isElementHidden(appearance, 'el:cart.continueBtn')}
                    onToggleHide={onToggleHideElement}
                  />
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}
            </div>

            {(!isElementHidden(appearance, 'el:cart.brandCard') || editMode) && (
              <div
                className={`relative rounded-3xl overflow-hidden bg-[#0A1830] p-6 text-center border border-[#C99E67]/30 shadow-xl ${
                  isElementHidden(appearance, 'el:cart.brandCard') ? 'opacity-45' : ''
                }`}
              >
                {editMode && onToggleHideElement && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleHideElement(
                        'el:cart.brandCard',
                        !isElementHidden(appearance, 'el:cart.brandCard')
                      )
                    }
                    className="absolute top-2.5 left-2.5 z-20 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shadow cursor-pointer"
                  >
                    {isElementHidden(appearance, 'el:cart.brandCard')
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
        </div>
      </div>
    </div>
  );
};
