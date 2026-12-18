import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Heart,
  PlayCircle,
  RotateCcw,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  EditableContentMap,
  PageId,
  Product,
  ProductColorOption,
  SiteAppearanceConfig,
} from '../types/store';
import {
  buildComplementaryProductsForProduct,
  findFirstAvailableVariant,
  formatToman,
  getActiveProductColors,
  getActiveProductSizes,
  getActiveProductSpecs,
  getProductTypePreset,
  getVariantStock,
  isElementHidden,
  isProductAvailable,
  toPersianDigits,
} from '../utils/storeLogic';
import { EditableText } from '../components/EditableText';
import { HeroWaveHeader } from '../components/HeroWaveHeader';
import { ProductImage } from '../components/ProductMedia';

interface ProductDetailPageProps {
  product: Product;
  allProducts: Product[];
  wishlistIds: string[];
  content: EditableContentMap;
  appearance?: SiteAppearanceConfig;
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  onToggleHideElement?: (elementId: string, hide: boolean) => void;
  onSelectSection?: (sectionId: string) => void;
  onNavigate: (page: PageId, options?: { productId?: string }) => void;
  onBack?: () => void;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product, color: ProductColorOption, size: string) => void;
  onSubmitReview?: (data: {
    productId: string;
    author: string;
    rating: number;
    comment: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

function isSafeHttpOrRelativeUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed);
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  product,
  allProducts,
  wishlistIds,
  content,
  appearance,
  editMode,
  onSaveContent,
  onToggleHideElement,
  onSelectSection,
  onNavigate,
  onBack,
  onToggleWishlist,
  onAddToCart,
  onSubmitReview,
}) => {
  const colorsEnabled = product.featureFlags?.enableColors !== false;
  const sizesEnabled = product.featureFlags?.enableSizes !== false;
  const specsEnabled = product.featureFlags?.enableSpecs !== false;
  const dimensionsEnabled = product.featureFlags?.enableDimensions !== false;
  const descriptionEnabled = product.featureFlags?.enableDescription !== false;
  const activeColors = getActiveProductColors(product);
  const activeSizes = getActiveProductSizes(product);
  const activeSpecs = getActiveProductSpecs(product);
  const productTypePreset = product.productType ? getProductTypePreset(product.productType) : null;

  const initialVariant = findFirstAvailableVariant(product);
  const fallbackColor: ProductColorOption = activeColors[0] || {
    key: 'default',
    label: 'استاندارد',
    hex: '#C99E67',
  };
  const [selectedColor, setSelectedColor] = useState<ProductColorOption>(
    initialVariant?.color || fallbackColor
  );
  const [selectedSize, setSelectedSize] = useState<string>(
    initialVariant?.size || activeSizes[1] || activeSizes[0] || 'تک‌سایز'
  );
  const [activeThumbIdx, setActiveThumbIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<'desc' | 'specs' | 'reviews'>(
    descriptionEnabled ? 'desc' : specsEnabled ? 'specs' : 'reviews'
  );
  const [zoomOpen, setZoomOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [newReviewText, setNewReviewText] = useState('');
  const [newReviewAuthor, setNewReviewAuthor] = useState('');
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  useEffect(() => {
    const firstValid = findFirstAvailableVariant(product);
    const cols = getActiveProductColors(product);
    const szs = getActiveProductSizes(product);
    setSelectedColor(
      firstValid?.color ||
        cols[0] || {
          key: 'default',
          label: 'استاندارد',
          hex: '#C99E67',
        }
    );
    setSelectedSize(firstValid?.size || szs[1] || szs[0] || 'تک‌سایز');
    setActiveThumbIdx(0);
    setActiveTab(
      product.featureFlags?.enableDescription !== false
        ? 'desc'
        : product.featureFlags?.enableSpecs !== false
          ? 'specs'
          : 'reviews'
    );
    setReviewNotice(null);
  }, [product.id]);

  useEffect(() => {
    if (!zoomOpen && !sizeGuideOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setZoomOpen(false);
        setSizeGuideOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [zoomOpen, sizeGuideOpen]);

  const galleryImages =
    product.gallery && product.gallery.length > 0
      ? product.gallery
      : product.image
        ? [product.image]
        : [];

  const approvedReviews = (product.reviews || []).filter(
    (r) => !r.status || r.status === 'approved'
  );
  const complementaryProducts = buildComplementaryProductsForProduct(
    product,
    allProducts,
    4
  );
  const similarProducts = allProducts
    .filter((p) => p.id !== product.id && p.publishStatus !== 'draft')
    .slice(0, 5);
  const wished = wishlistIds.includes(product.id);
  const currentVariantStock = getVariantStock(product, selectedColor?.key || 'default', selectedSize);
  const productAvailable = isProductAvailable(product);
  const canPurchaseSelected = productAvailable && currentVariantStock > 0;

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReviewText.trim()) return;
    setReviewSubmitting(true);
    try {
      if (onSubmitReview) {
        const res = await onSubmitReview({
          productId: product.id,
          author: newReviewAuthor.trim() || 'مشتری شَـم گالری',
          rating: newReviewRating,
          comment: newReviewText.trim(),
        });
        if (!res.ok) {
          setReviewNotice(res.error || 'خطا در ثبت دیدگاه.');
          return;
        }
      }
      setNewReviewText('');
      setNewReviewAuthor('');
      setNewReviewRating(5);
      setReviewNotice('دیدگاه شما ثبت شد و پس از تأیید مدیر در صفحه محصول نمایش داده می‌شود.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  return (
    <div>
      <HeroWaveHeader
        title={product.name}
        subtitle={product.subtitle}
        appearance={appearance}
        sectionId="product"
        editMode={editMode}
        onSaveContent={onSaveContent}
        onToggleHideElement={onToggleHideElement}
        onSelectSection={onSelectSection}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <nav className="flex items-center gap-2 text-sm text-[#526583]" aria-label="مسیر صفحه">
            <button type="button" onClick={() => onNavigate('home')} className="hover:text-[#142542] cursor-pointer">
              <EditableText
                contentKey="pdp.breadcrumbHome"
                value={content['pdp.breadcrumbHome']}
                editMode={editMode}
                onSave={onSaveContent}
                elementId="el:pdp.breadcrumbHome"
                hidden={isElementHidden(appearance, 'el:pdp.breadcrumbHome')}
                onToggleHide={onToggleHideElement}
              />
            </button>
            <ChevronLeft className="w-4 h-4" />
            <button type="button" onClick={() => onNavigate('shop')} className="hover:text-[#142542] cursor-pointer">
              <EditableText
                contentKey="pdp.breadcrumbShop"
                value={content['pdp.breadcrumbShop']}
                editMode={editMode}
                onSave={onSaveContent}
                elementId="el:pdp.breadcrumbShop"
                hidden={isElementHidden(appearance, 'el:pdp.breadcrumbShop')}
                onToggleHide={onToggleHideElement}
              />
            </button>
            <ChevronLeft className="w-4 h-4" />
            <span className="font-semibold text-[#142542]">{product.name}</span>
          </nav>

          <button
            type="button"
            onClick={() => (onBack ? onBack() : onNavigate('shop'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-[#C99E67]/35 text-xs font-bold text-[#142542] hover:bg-[#F3EBD9] transition-colors cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5 text-[#A87D47]" />
            <span>بازگشت به صفحه قبل</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Gallery Column */}
          <div className="lg:col-span-7 flex flex-col-reverse sm:flex-row gap-4">
            {galleryImages.length > 1 && (
              <div className="flex sm:flex-col items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setActiveThumbIdx((i) => (i - 1 + galleryImages.length) % galleryImages.length)
                  }
                  aria-label="تصویر قبلی"
                  className="hidden sm:flex w-8 h-8 rounded-full bg-white border border-[#C99E67]/30 items-center justify-center text-[#142542] cursor-pointer"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <div className="flex sm:flex-col gap-2.5 overflow-auto max-w-full sm:max-h-[420px] scrollbar-hidden">
                  {galleryImages.map((src, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveThumbIdx(idx)}
                      className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 transition-all cursor-pointer shrink-0 ${
                        idx === activeThumbIdx
                          ? 'border-[#C99E67] shadow-md scale-[1.03]'
                          : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img src={src} alt={`${product.name} نمای ${idx + 1}`} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveThumbIdx((i) => (i + 1) % galleryImages.length)}
                  aria-label="تصویر بعدی"
                  className="hidden sm:flex w-8 h-8 rounded-full bg-white border border-[#C99E67]/30 items-center justify-center text-[#142542] cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="relative flex-1 aspect-[4/3.6] rounded-3xl overflow-hidden silk-card">
              <ProductImage
                priority
                product={{
                  ...product,
                  image: galleryImages[activeThumbIdx] || product.image,
                }}
              />
              <div className="absolute top-4 right-4 flex flex-col items-start gap-1.5 z-10 pointer-events-none">
                {!productAvailable && (
                  <span className="px-3.5 py-1.5 rounded-full bg-rose-600 text-white text-xs font-bold shadow-lg">
                    ناموجود در انبار
                  </span>
                )}
                {product.isFeatured && (
                  <span className="px-3.5 py-1 rounded-full bg-[#0A1830]/95 text-[#F5DFB5] border border-[#C99E67]/70 text-xs font-extrabold shadow-lg">
                    ★ محصول ویژه شَـم
                  </span>
                )}
                {product.isBestseller && (
                  <span className="px-3.5 py-1 rounded-full bg-[#C99E67] text-[#0A1830] text-xs font-extrabold shadow-lg">
                    پرفروش‌ترین
                  </span>
                )}
              </div>
              {isSafeHttpOrRelativeUrl(product.videoUrl) && (
                <a
                  href={product.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0A1830]/90 text-[#F5DFB5] text-xs font-bold shadow-lg"
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>ویدیوی معرفی</span>
                </a>
              )}
              {galleryImages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label="بزرگنمایی تصویر محصول"
                  className="absolute bottom-4 left-4 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-[#142542] flex items-center justify-center shadow-lg cursor-pointer"
                >
                  <ZoomIn className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          {/* Info & Add to Cart Column */}
          <div className="lg:col-span-5 silk-card rounded-3xl p-6 sm:p-7 space-y-5">
            {(product.isFeatured || product.isBestseller || productTypePreset) && (
              <div data-testid="pdp-product-badges" className="flex flex-wrap items-center gap-2">
                {product.isFeatured && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#0A1830] text-[#F5DFB5] border border-[#C99E67]/50 text-xs font-extrabold">
                    ★ محصول ویژه
                  </span>
                )}
                {product.isBestseller && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#C99E67] text-[#0A1830] text-xs font-extrabold">
                    پرفروش
                  </span>
                )}
                {productTypePreset && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FAF5EC] border border-[#C99E67]/35 text-[#8B6232] text-xs font-bold">
                    {productTypePreset.label}
                  </span>
                )}
              </div>
            )}

            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#142542]">{product.name}</h2>
                <p className="text-sm text-[#526583] mt-1">{product.subtitle}</p>
                {product.sku && (
                  <p className="text-[11px] font-mono text-[#7D8CA3] mt-1">کد محصول: {product.sku}</p>
                )}
              </div>
              {(!isElementHidden(appearance, 'el:pdp.wishlistBtn') || editMode) && (
                <div className="relative flex items-center gap-1">
                  {editMode && onToggleHideElement && (
                    <button
                      type="button"
                      onClick={() =>
                        onToggleHideElement(
                          'el:pdp.wishlistBtn',
                          !isElementHidden(appearance, 'el:pdp.wishlistBtn')
                        )
                      }
                      className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {isElementHidden(appearance, 'el:pdp.wishlistBtn') ? 'بازگردانی' : 'حذف'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onToggleWishlist(product.id)}
                    aria-label="افزودن به علاقه‌مندی‌ها"
                    className={`p-2.5 rounded-full border transition-colors cursor-pointer ${
                      wished
                        ? 'bg-[#C99E67] border-[#C99E67] text-white'
                        : 'bg-white border-[#C99E67]/30 text-[#142542] hover:border-[#C99E67]'
                    } ${isElementHidden(appearance, 'el:pdp.wishlistBtn') ? 'opacity-40' : ''}`}
                  >
                    <Heart className={`w-5 h-5 ${wished ? 'fill-current' : ''}`} />
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pb-4 border-b border-[#C99E67]/20">
              <div className="flex items-center gap-0.5 text-[#D9A441]">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`w-4 h-4 ${
                      i < Math.round(product.rating || 0)
                        ? 'fill-current text-[#D9A441]'
                        : 'text-[#CBD5E1]'
                    }`}
                  />
                ))}
              </div>
              <span className="text-sm font-bold text-[#142542] tabular-nums">
                {toPersianDigits(product.rating)}
              </span>
              <span className="text-xs text-[#64748B] tabular-nums">
                ({toPersianDigits(approvedReviews.length)} دیدگاه تأییدشده)
              </span>
            </div>

            <div className="flex items-center gap-3 tabular-nums">
              <span className="text-2xl font-extrabold text-[#142542]">
                {formatToman(product.price)}
              </span>
              {product.originalPrice && (
                <span className="text-sm text-[#94A3B8] line-through">
                  {formatToman(product.originalPrice)}
                </span>
              )}
              {product.discountPercent && (
                <span className="text-xs font-bold text-[#A87D47] bg-[#F3EBD9] px-2.5 py-1 rounded-full">
                  {toPersianDigits(product.discountPercent)}٪ تخفیف
                </span>
              )}
            </div>

            {colorsEnabled && activeColors.some((c) => c.key !== 'default') && (
              <div>
                <p className="text-sm font-semibold text-[#142542] mb-2.5">
                  <EditableText
                    contentKey="pdp.colorLabel"
                    value={content['pdp.colorLabel']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:pdp.colorLabel"
                    hidden={isElementHidden(appearance, 'el:pdp.colorLabel')}
                    onToggleHide={onToggleHideElement}
                  />{' '}
                  <span className="text-[#A87D47]">{selectedColor?.label || 'استاندارد'}</span>
                </p>
                <div className="flex items-center gap-2.5 flex-wrap">
                  {activeColors.map((c) => {
                    const colorHasStock = activeSizes.some(
                      (s) => getVariantStock(product, c.key, s) > 0
                    );
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setSelectedColor(c)}
                        aria-label={`انتخاب رنگ ${c.label}`}
                        title={colorHasStock ? c.label : `${c.label} (ناموجود)`}
                        className={`relative w-8 h-8 rounded-full border transition-transform cursor-pointer ${
                          selectedColor?.key === c.key
                            ? 'ring-2 ring-[#C99E67] ring-offset-2 scale-110 border-[#142542]'
                            : 'border-[#CBD5E1] hover:scale-105'
                        } ${!colorHasStock ? 'opacity-45' : ''}`}
                        style={{ backgroundColor: c.hex }}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {sizesEnabled && activeSizes.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <p className="text-sm font-semibold text-[#142542]">
                    <EditableText
                      contentKey="pdp.sizeLabel"
                      value={content['pdp.sizeLabel']}
                      editMode={editMode}
                      onSave={onSaveContent}
                      elementId="el:pdp.sizeLabel"
                      hidden={isElementHidden(appearance, 'el:pdp.sizeLabel')}
                      onToggleHide={onToggleHideElement}
                    />
                  </p>
                  {(!isElementHidden(appearance, 'el:pdp.sizeGuide') || editMode) && (
                    <button
                      type="button"
                      onClick={() => setSizeGuideOpen(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A87D47] hover:underline cursor-pointer"
                    >
                      <Ruler className="w-3.5 h-3.5" />
                      <EditableText
                        contentKey="pdp.sizeGuide"
                        value={content['pdp.sizeGuide']}
                        editMode={editMode}
                        onSave={onSaveContent}
                        elementId="el:pdp.sizeGuide"
                        hidden={isElementHidden(appearance, 'el:pdp.sizeGuide')}
                        onToggleHide={onToggleHideElement}
                      />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeSizes.map((size) => {
                    const szStock = getVariantStock(product, selectedColor?.key || 'default', size);
                    const isSelected = selectedSize === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setSelectedSize(size)}
                        aria-label={`انتخاب سایز ${size}${szStock === 0 ? ' (ناموجود)' : ''}`}
                        className={`min-w-[52px] px-3.5 py-2 rounded-full text-sm font-semibold transition-all cursor-pointer ${
                          isSelected
                            ? szStock === 0
                              ? 'bg-rose-700 text-white shadow-md'
                              : 'bg-[#142542] text-white shadow-md'
                            : szStock === 0
                              ? 'bg-rose-50/70 text-rose-500 border border-rose-200 line-through'
                              : 'bg-white text-[#142542] border border-[#C99E67]/30 hover:border-[#C99E67]'
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {specsEnabled && activeSpecs.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-[#FAF5EC]/80 border border-[#C99E67]/25 space-y-2">
                <p className="text-xs font-extrabold text-[#142542]">ویژگی‌های شاخص محصول</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {activeSpecs.slice(0, 4).map((sp, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 bg-white/80 px-2.5 py-1.5 rounded-lg border border-[#C99E67]/15">
                      <span className="font-bold text-[#526583]">{sp.label}:</span>
                      <span className="font-semibold text-[#142542] truncate">{sp.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between px-3.5 py-2 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/25 text-xs">
              <span className="font-semibold text-[#526583]">
                {colorsEnabled || sizesEnabled ? 'وضعیت موجودی این انتخاب:' : 'وضعیت موجودی در انبار:'}
              </span>
              {currentVariantStock === 0 ? (
                <span className="font-bold text-rose-600">ناموجود</span>
              ) : currentVariantStock <= (product.lowStockThreshold || 3) ? (
                <span className="font-bold text-amber-700 tabular-nums">
                  تنها {toPersianDigits(currentVariantStock)} عدد باقی‌مانده
                </span>
              ) : (
                <span className="font-bold text-emerald-700 tabular-nums">
                  موجود ({toPersianDigits(currentVariantStock)} عدد)
                </span>
              )}
            </div>

            {product.maxOrderQty && (
              <p className="text-[11px] text-[#64748B] tabular-nums">
                محدودیت خرید: حداقل {toPersianDigits(product.minOrderQty || 1)} و حداکثر{' '}
                {toPersianDigits(product.maxOrderQty)} عدد در هر سفارش
              </p>
            )}

            <button
              type="button"
              disabled={!canPurchaseSelected}
              onClick={() => onAddToCart(product, selectedColor, selectedSize)}
              className="w-full py-3.5 px-6 rounded-full gold-gradient-btn text-base font-bold inline-flex items-center justify-center gap-2.5 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-all"
            >
              <ShoppingBag className="w-5 h-5" />
              {canPurchaseSelected ? (
                <EditableText
                  contentKey="pdp.addToCart"
                  value={content['pdp.addToCart']}
                  editMode={editMode}
                  onSave={onSaveContent}
                  elementId="el:pdp.addToCart"
                  hidden={isElementHidden(appearance, 'el:pdp.addToCart')}
                  onToggleHide={onToggleHideElement}
                />
              ) : (
                <span>{productAvailable ? 'اتمام موجودی این رنگ و سایز' : 'ناموجود در انبار'}</span>
              )}
            </button>

            <div className="pt-3 border-t border-[#C99E67]/20 grid grid-cols-3 gap-2 text-[11px] sm:text-xs text-[#526583]">
              <div className="flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-[#A87D47] shrink-0" />
                <EditableText
                  contentKey="pdp.trust1Title"
                  value={content['pdp.trust1Title']}
                  editMode={editMode}
                  onSave={onSaveContent}
                  elementId="el:pdp.trust1Title"
                  hidden={isElementHidden(appearance, 'el:pdp.trust1Title')}
                  onToggleHide={onToggleHideElement}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#A87D47] shrink-0" />
                <EditableText
                  contentKey="pdp.trust2Title"
                  value={content['pdp.trust2Title']}
                  editMode={editMode}
                  onSave={onSaveContent}
                  elementId="el:pdp.trust2Title"
                  hidden={isElementHidden(appearance, 'el:pdp.trust2Title')}
                  onToggleHide={onToggleHideElement}
                />
              </div>
              <div className="flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4 text-[#A87D47] shrink-0" />
                <EditableText
                  contentKey="pdp.trust3Title"
                  value={content['pdp.trust3Title']}
                  editMode={editMode}
                  onSave={onSaveContent}
                  elementId="el:pdp.trust3Title"
                  hidden={isElementHidden(appearance, 'el:pdp.trust3Title')}
                  onToggleHide={onToggleHideElement}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Product Details Tabs */}
        <section className="mt-10 silk-card rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-6 border-b border-[#C99E67]/25 pb-3">
            {[
              ...(descriptionEnabled ? [{ id: 'desc' as const, key: 'pdp.tabDesc', label: content['pdp.tabDesc'] }] : []),
              ...(specsEnabled && (activeSpecs.length > 0 || (dimensionsEnabled && (product.weightGrams || product.dimensionsCm)))
                ? [{ id: 'specs' as const, key: 'pdp.tabSpecs', label: content['pdp.tabSpecs'] }]
                : []),
              {
                id: 'reviews' as const,
                key: 'pdp.tabReviews',
                label: `${content['pdp.tabReviews']} (${toPersianDigits(approvedReviews.length)})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`pb-2 text-sm sm:text-base font-bold transition-colors relative cursor-pointer ${
                  activeTab === tab.id
                    ? 'text-[#142542] after:content-[""] after:absolute after:-bottom-3.5 after:inset-x-0 after:h-[2.5px] after:bg-[#C99E67]'
                    : 'text-[#64748B] hover:text-[#142542]'
                }`}
              >
                {tab.id === 'reviews' ? (
                  <span>
                    <EditableText
                      contentKey={tab.key}
                      value={content[tab.key]}
                      editMode={editMode}
                      onSave={onSaveContent}
                    />{' '}
                    ({toPersianDigits(approvedReviews.length)})
                  </span>
                ) : (
                  <EditableText
                    contentKey={tab.key}
                    value={content[tab.key]}
                    editMode={editMode}
                    onSave={onSaveContent}
                  />
                )}
              </button>
            ))}
          </div>

          <div className="mt-5">
            {activeTab === 'desc' && descriptionEnabled && (
              <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
                {product.description}
              </p>
            )}

            {activeTab === 'specs' && specsEnabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeSpecs.map((spec, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/20 text-sm"
                  >
                    <span className="font-semibold text-[#142542]">{spec.label}</span>
                    <span className="text-[#526583]">{spec.value}</span>
                  </div>
                ))}
                {dimensionsEnabled && product.dimensionsCm && (
                  <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/20 text-sm">
                    <span className="font-semibold text-[#142542]">ابعاد محصول</span>
                    <span className="text-[#526583] tabular-nums" dir="ltr">{product.dimensionsCm} cm</span>
                  </div>
                )}
                {dimensionsEnabled && product.weightGrams && (
                  <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/20 text-sm">
                    <span className="font-semibold text-[#142542]">وزن بسته</span>
                    <span className="text-[#526583] tabular-nums">{toPersianDigits(product.weightGrams)} گرم</span>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'reviews' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleReviewSubmit}
                  className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/25 space-y-3"
                >
                  <p className="text-sm font-bold text-[#142542]">ثبت دیدگاه جدید</p>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <input
                      type="text"
                      value={newReviewAuthor}
                      onChange={(e) => setNewReviewAuthor(e.target.value)}
                      placeholder="نام شما"
                      aria-label="نام نویسنده نظر"
                      className="px-3.5 py-2 rounded-xl bg-white border border-[#C99E67]/30 text-sm focus:outline-none focus:border-[#C99E67]"
                    />
                    <select
                      value={newReviewRating}
                      onChange={(e) => setNewReviewRating(Number(e.target.value))}
                      aria-label="امتیاز به محصول"
                      className="px-3.5 py-2 rounded-xl bg-white border border-[#C99E67]/30 text-sm focus:outline-none focus:border-[#C99E67]"
                    >
                      {[5, 4, 3, 2, 1].map((r) => (
                        <option key={r} value={r}>
                          {toPersianDigits(r)} ستاره
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={newReviewText}
                      onChange={(e) => setNewReviewText(e.target.value)}
                      placeholder="تجربه خود از کیفیت و تن‌خور محصول را بنویسید..."
                      aria-label="متن دیدگاه"
                      className="sm:col-span-2 px-3.5 py-2 rounded-xl bg-white border border-[#C99E67]/30 text-sm focus:outline-none focus:border-[#C99E67]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={reviewSubmitting}
                      className="px-5 py-2 rounded-full bg-[#142542] text-white text-xs font-semibold hover:bg-[#1E365E] disabled:opacity-60 cursor-pointer"
                    >
                      {reviewSubmitting ? 'در حال ثبت...' : 'ارسال دیدگاه'}
                    </button>
                    {reviewNotice && (
                      <span className="text-xs font-semibold text-emerald-700">{reviewNotice}</span>
                    )}
                  </div>
                </form>

                {approvedReviews.length === 0 ? (
                  <p className="text-sm text-[#64748B]">هنوز دیدگاه تأییدشده‌ای ثبت نشده است.</p>
                ) : (
                  <div className="space-y-3">
                    {approvedReviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="p-4 rounded-2xl bg-white border border-[#C99E67]/20 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs text-[#64748B]">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#142542] text-sm">{rev.author}</span>
                            <span className="text-[#D9A441] tabular-nums">
                              {'★'.repeat(Math.max(1, Math.min(5, rev.rating)))}
                            </span>
                          </div>
                          <span>{rev.date}</span>
                        </div>
                        <p className="text-sm text-[#334155]">{rev.comment}</p>
                        {rev.adminReply && (
                          <div className="p-3 rounded-xl bg-[#FAF5EC] border border-[#C99E67]/25 text-xs text-[#142542]">
                            <strong className="text-[#A87D47]">پاسخ مدیر شَـم گالری: </strong>
                            <span>{rev.adminReply}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Complementary & Set Products Section */}
        {complementaryProducts.length > 0 && (!isElementHidden(appearance, 'el:pdp.complementarySection') || editMode) && (
          <section
            data-testid="pdp-complementary-section"
            className={`mt-14 relative ${isElementHidden(appearance, 'el:pdp.complementarySection') ? 'opacity-45' : ''}`}
          >
            {editMode && onToggleHideElement && (
              <button
                type="button"
                onClick={() =>
                  onToggleHideElement(
                    'el:pdp.complementarySection',
                    !isElementHidden(appearance, 'el:pdp.complementarySection')
                  )
                }
                className="mb-3 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
              >
                {isElementHidden(appearance, 'el:pdp.complementarySection')
                  ? 'بازگردانی محصولات مکمل'
                  : 'حذف بخش محصولات مکمل'}
              </button>
            )}
            <div className="flex items-center gap-4 mb-6">
              <span className="flex-1 h-px bg-[#C99E67]/35" aria-hidden="true" />
              <div className="text-center">
                <h2 className="text-xl sm:text-2xl font-bold text-[#142542]">
                  ست پیشنهادی و محصولات مکمل
                </h2>
                <p className="text-xs text-[#526583] mt-0.5">
                  انتخاب‌شده برای هماهنگی کامل استایل شما
                </p>
              </div>
              <span className="flex-1 h-px bg-[#C99E67]/35" aria-hidden="true" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {complementaryProducts.map((item) => {
                const isItemWished = wishlistIds.includes(item.id);
                const avail = isProductAvailable(item);
                const firstVariant = findFirstAvailableVariant(item);
                return (
                  <div
                    key={`comp-${item.id}`}
                    className="silk-card rounded-3xl overflow-hidden group hover:-translate-y-1 transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative aspect-[4/3.6]">
                        <button
                          type="button"
                          onClick={() => onNavigate('product', { productId: item.id })}
                          className="w-full h-full block cursor-pointer"
                        >
                          <ProductImage product={item} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleWishlist(item.id)}
                          aria-label={`علاقه‌مندی ${item.name}`}
                          className={`absolute top-2.5 left-2.5 w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                            isItemWished ? 'bg-[#C99E67] text-white' : 'bg-white/85 text-[#142542]'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${isItemWished ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                      <div className="p-3.5 pb-2 space-y-1">
                        <p className="text-[11px] text-[#64748B]">{item.categoryLabel}</p>
                        <button
                          type="button"
                          onClick={() => onNavigate('product', { productId: item.id })}
                          className="text-sm font-bold text-[#142542] hover:text-[#A87D47] truncate block w-full text-right cursor-pointer"
                        >
                          {item.name}
                        </button>
                        <p className="text-xs font-extrabold text-[#A87D47] tabular-nums">
                          {formatToman(item.price)}
                        </p>
                      </div>
                    </div>
                    <div className="px-3.5 pb-3.5 pt-1">
                      <button
                        type="button"
                        disabled={!avail || !firstVariant}
                        data-testid={`pdp-complementary-add-${item.id}`}
                        onClick={() =>
                          firstVariant &&
                          onAddToCart(item, firstVariant.color, firstVariant.size)
                        }
                        className="w-full py-2 px-3 rounded-xl bg-[#0A1830] hover:bg-[#142542] text-[#F5DFB5] text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 text-[#C99E67]" />
                        <span>{avail ? '+ افزودن به سبد' : 'ناموجود'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Similar Products Section */}
        {(!isElementHidden(appearance, 'el:pdp.similarSection') || editMode) && (
          <section className={`mt-14 relative ${isElementHidden(appearance, 'el:pdp.similarSection') ? 'opacity-45' : ''}`}>
            {editMode && onToggleHideElement && (
              <button
                type="button"
                onClick={() =>
                  onToggleHideElement(
                    'el:pdp.similarSection',
                    !isElementHidden(appearance, 'el:pdp.similarSection')
                  )
                }
                className="mb-3 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
              >
                {isElementHidden(appearance, 'el:pdp.similarSection')
                  ? 'بازگردانی محصولات مشابه'
                  : 'حذف بخش محصولات مشابه'}
              </button>
            )}
            <div className="flex items-center gap-4 mb-6">
              <span className="flex-1 h-px bg-[#C99E67]/35" aria-hidden="true" />
              <h2 className="text-xl sm:text-2xl font-bold text-[#142542]">
                <EditableText
                  contentKey="pdp.similarTitle"
                  value={content['pdp.similarTitle']}
                  editMode={editMode}
                  onSave={onSaveContent}
                  elementId="el:pdp.similarTitle"
                  hidden={isElementHidden(appearance, 'el:pdp.similarTitle')}
                  onToggleHide={onToggleHideElement}
                />
              </h2>
              <span className="flex-1 h-px bg-[#C99E67]/35" aria-hidden="true" />
            </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {similarProducts.map((item) => {
              const isItemWished = wishlistIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  className="silk-card rounded-3xl overflow-hidden group hover:-translate-y-1 transition-all"
                >
                  <div className="relative aspect-[4/3.6]">
                    <button
                      type="button"
                      onClick={() => onNavigate('product', { productId: item.id })}
                      className="w-full h-full block cursor-pointer"
                    >
                      <ProductImage product={item} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(item.id)}
                      aria-label={`علاقه‌مندی ${item.name}`}
                      className={`absolute top-2.5 left-2.5 w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                        isItemWished ? 'bg-[#C99E67] text-white' : 'bg-white/85 text-[#142542]'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isItemWished ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onNavigate('product', { productId: item.id })}
                        className="text-sm font-bold text-[#142542] truncate block cursor-pointer"
                      >
                        {item.name}
                      </button>
                      <p className="text-xs font-semibold text-[#A87D47] mt-0.5 tabular-nums">
                        {formatToman(item.price)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('product', { productId: item.id })}
                      aria-label={`مشاهده ${item.name}`}
                      className="w-8 h-8 rounded-full bg-[#F3EBD9] text-[#142542] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          </section>
        )}
      </div>

      {zoomOpen && galleryImages[activeThumbIdx] && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="بزرگنمایی تصویر"
          onClick={() => setZoomOpen(false)}
        >
          <div className="relative max-w-3xl w-full rounded-3xl overflow-hidden bg-white" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              aria-label="بستن بزرگنمایی"
              className="absolute top-4 left-4 z-10 w-10 h-10 rounded-full bg-white/90 text-[#142542] flex items-center justify-center shadow cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={galleryImages[activeThumbIdx]}
              alt={product.name}
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full max-h-[80vh] object-contain bg-[#FAF5EC]"
            />
          </div>
        </div>
      )}

      {sizeGuideOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#071226]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="راهنمای سایز"
          onClick={() => setSizeGuideOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-[#FAF5EC] border border-[#C99E67]/35 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#C99E67]/25">
              <h3 className="text-lg font-bold text-[#142542]">راهنمای سایز شَـم گالری</h3>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(false)}
                aria-label="بستن راهنمای سایز"
                className="p-1.5 rounded-full hover:bg-black/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <table className="w-full text-sm text-center mt-4 tabular-nums">
              <thead>
                <tr className="bg-[#F3EBD9] text-[#142542]">
                  <th className="py-2 rounded-r-xl">سایز</th>
                  <th className="py-2">دور سینه (cm)</th>
                  <th className="py-2">دور کمر (cm)</th>
                  <th className="py-2 rounded-l-xl">قد لباس (cm)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C99E67]/15">
                {[
                  ['S', '۸۶ - ۹۰', '۶۸ - ۷۲', '۵۸'],
                  ['M', '۹۱ - ۹۵', '۷۳ - ۷۷', '۶۰'],
                  ['L', '۹۶ - ۱۰۱', '۷۸ - ۸۳', '۶۲'],
                  ['XL', '۱۰۲ - ۱۰۸', '۸۴ - ۹۰', '۶۴'],
                ].map((row) => (
                  <tr key={row[0]}>
                    <td className="py-2.5 font-bold">{row[0]}</td>
                    <td className="py-2.5">{row[1]}</td>
                    <td className="py-2.5">{row[2]}</td>
                    <td className="py-2.5">{row[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
