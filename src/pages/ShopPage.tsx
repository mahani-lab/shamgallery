import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Heart,
  LayoutGrid,
  List,
  Search,
  ShoppingBag,
  SlidersHorizontal,
} from 'lucide-react';
import { HERO_MEDIA } from '../data/products';
import {
  CategoryKey,
  CategoryRecord,
  EditableContentMap,
  PageId,
  Product,
  ProductColorKey,
  ShopFilterState,
  SiteAppearanceConfig,
  SortOption,
} from '../types/store';
import {
  filterAndSortProducts,
  formatToman,
  isElementHidden,
  isProductAvailable,
  toPersianDigits,
} from '../utils/storeLogic';
import { BrandLogo } from '../components/BrandLogo';
import { EditableText } from '../components/EditableText';
import { HeroWaveHeader } from '../components/HeroWaveHeader';
import { ProductImage } from '../components/ProductMedia';

interface ShopPageProps {
  products: Product[];
  categories?: CategoryRecord[];
  initialCategory: CategoryKey | 'all';
  wishlistIds: string[];
  content: EditableContentMap;
  appearance?: SiteAppearanceConfig;
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  onToggleHideElement?: (elementId: string, hide: boolean) => void;
  onSelectSection?: (sectionId: string) => void;
  onNavigate: (page: PageId, options?: { category?: CategoryKey | 'all'; productId?: string }) => void;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product) => void;
}

const COLOR_FILTERS: Array<{ key: ProductColorKey | 'all'; label: string; hex: string }> = [
  { key: 'cream', label: 'کرم', hex: '#F3EBDD' },
  { key: 'gold-beige', label: 'شامپاینی', hex: '#C99E67' },
  { key: 'sky-blue', label: 'آبی آسمانی', hex: '#638EBF' },
  { key: 'navy', label: 'سرمه‌ای', hex: '#12294B' },
  { key: 'black', label: 'مشکی', hex: '#1B1E23' },
];

const ShopPageComponent: React.FC<ShopPageProps> = ({
  products,
  categories = [],
  initialCategory,
  wishlistIds,
  content,
  appearance,
  editMode,
  onSaveContent,
  onToggleHideElement,
  onSelectSection,
  onNavigate,
  onToggleWishlist,
  onAddToCart,
}) => {
  const { catalogMinPrice, catalogMaxPrice } = useMemo(() => {
    const activePrices = products
      .filter((p) => p.publishStatus !== 'draft' && Number.isFinite(p.price) && p.price > 0)
      .map((p) => p.price);
    if (activePrices.length === 0) {
      return { catalogMinPrice: 1500000, catalogMaxPrice: 5000000 };
    }
    const minP = Math.min(1500000, Math.floor(Math.min(...activePrices) / 100000) * 100000);
    const maxP = Math.max(5000000, Math.ceil(Math.max(...activePrices) / 100000) * 100000);
    return { catalogMinPrice: minP, catalogMaxPrice: maxP };
  }, [products]);

  const [priceManuallyAdjusted, setPriceManuallyAdjusted] = useState(false);
  const [filters, setFilters] = useState<ShopFilterState>({
    searchQuery: '',
    category: initialCategory,
    color: 'all',
    maxPrice: catalogMaxPrice,
    inStockOnly: false,
    sortBy: 'newest',
  });
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [badgeFilter, setBadgeFilter] = useState<'all' | 'featured' | 'bestseller'>('all');
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Sync if user navigates from header dropdown
  React.useEffect(() => {
    setFilters((prev) => ({ ...prev, category: initialCategory }));
    setPage(1);
  }, [initialCategory]);

  // Expand price ceiling automatically if catalog loads higher-priced items before user drags slider
  React.useEffect(() => {
    if (!priceManuallyAdjusted) {
      setFilters((prev) => (prev.maxPrice === catalogMaxPrice ? prev : { ...prev, maxPrice: catalogMaxPrice }));
    }
  }, [catalogMaxPrice, priceManuallyAdjusted]);

  const sidebarCategories = useMemo(() => {
    const activeRoots = categories
      .filter((c) => c.active && !c.parentId)
      .sort((a, b) => a.order - b.order);
    if (activeRoots.length > 0) {
      return [
        { key: 'all' as const, label: 'همه محصولات' },
        ...activeRoots.map((c) => ({ key: c.slug as CategoryKey, label: c.name })),
      ];
    }
    return [
      { key: 'all' as const, label: 'همه محصولات' },
      { key: 'women' as const, label: 'زنانه' },
      { key: 'men' as const, label: 'مردانه' },
      { key: 'bags-shoes' as const, label: 'کیف و کفش' },
      { key: 'accessories' as const, label: 'اکسسوری' },
    ];
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const base = filterAndSortProducts(products, filters);
    if (badgeFilter === 'featured') return base.filter((p) => Boolean(p.isFeatured));
    if (badgeFilter === 'bestseller') return base.filter((p) => Boolean(p.isBestseller));
    return base;
  }, [products, filters, badgeFilter]);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedProducts = useMemo(
    () => filteredProducts.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredProducts, safePage]
  );

  const resetFilters = () => {
    setPriceManuallyAdjusted(false);
    setBadgeFilter('all');
    setFilters({
      searchQuery: '',
      category: 'all',
      color: 'all',
      maxPrice: catalogMaxPrice,
      inStockOnly: false,
      sortBy: 'newest',
    });
    setPage(1);
    if (filters.category !== 'all') {
      onNavigate('shop', { category: 'all' });
    }
  };

  return (
    <div>
      <HeroWaveHeader
        title={content['shop.title']}
        subtitle={content['shop.subtitle']}
        titleContentKey="shop.title"
        subtitleContentKey="shop.subtitle"
        appearance={appearance}
        sectionId="shop"
        editMode={editMode}
        onSaveContent={onSaveContent}
        onToggleHideElement={onToggleHideElement}
        onSelectSection={onSelectSection}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {/* Breadcrumb & Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#C99E67]/20">
          <div className="flex items-center gap-2 text-sm text-[#526583]">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="hover:text-[#142542] cursor-pointer"
            >
              خانه
            </button>
            <ChevronLeft className="w-4 h-4" />
            <span className="font-semibold text-[#142542]">محصولات</span>
            <span className="text-xs text-[#7D8CA3] mr-2">
              ({toPersianDigits(filteredProducts.length)} کالا)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Mobile Filter Toggle */}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#C99E67]/30 text-sm font-medium text-[#142542] cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#A87D47]" />
              <span>فیلترها</span>
            </button>

            {/* Quick Featured / Bestseller Tabs */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-[#C99E67]/25 text-xs font-bold">
              {[
                { id: 'all' as const, label: 'همه' },
                { id: 'featured' as const, label: 'محصول ویژه' },
                { id: 'bestseller' as const, label: 'پرفروش' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setBadgeFilter(tab.id);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    badgeFilter === tab.id
                      ? 'bg-[#0A1830] text-[#F5DFB5]'
                      : 'text-[#526583] hover:text-[#142542]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Sort Select */}
            <select
              value={filters.sortBy}
              onChange={(e) => {
                setFilters((prev) => ({ ...prev, sortBy: e.target.value as SortOption }));
                setPage(1);
              }}
              aria-label="مرتب‌سازی محصولات"
              className="px-3.5 py-2 rounded-xl bg-white border border-[#C99E67]/30 text-sm text-[#142542] focus:outline-none focus:border-[#C99E67] cursor-pointer"
            >
              <option value="newest">مرتب‌سازی بر اساس: جدیدترین</option>
              <option value="bestseller">پرفروش‌ترین</option>
              <option value="popular">محبوب‌ترین</option>
              <option value="price-asc">ارزان‌ترین به گران‌ترین</option>
              <option value="price-desc">گران‌ترین به ارزان‌ترین</option>
            </select>

            {/* Grid / List View Switcher */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-[#C99E67]/25">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="نمایش شبکه‌ای"
                className={`p-2 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[#E2C391]/40 text-[#142542]'
                    : 'text-[#64748B] hover:text-[#142542]'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="نمایش لیستی"
                className={`p-2 rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-[#E2C391]/40 text-[#142542]'
                    : 'text-[#64748B] hover:text-[#142542]'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 mt-7">
          {/* RTL Filter Sidebar */}
          <aside
            className={`lg:col-span-3 space-y-5 ${
              mobileFiltersOpen ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="silk-card rounded-3xl p-5 space-y-6">
              {/* Inline Catalog Search */}
              <div>
                <label className="block text-sm font-bold text-[#142542] mb-2.5">
                  <EditableText
                    contentKey="shop.searchLabel"
                    value={content['shop.searchLabel']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:shop.searchLabel"
                    hidden={isElementHidden(appearance, 'el:shop.searchLabel')}
                    onToggleHide={onToggleHideElement}
                  />
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#A87D47] absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={filters.searchQuery}
                    onChange={(e) => {
                      setFilters((prev) => ({ ...prev, searchQuery: e.target.value }));
                      setPage(1);
                    }}
                    placeholder="نام محصول..."
                    className="w-full pr-9 pl-3 py-2 rounded-xl bg-[#FAF5EC] border border-[#C99E67]/25 text-sm text-[#142542] focus:outline-none focus:border-[#C99E67]"
                  />
                </div>
              </div>

              {/* Categories */}
              <div className="pt-4 border-t border-[#C99E67]/20">
                <h3 className="text-sm font-bold text-[#142542] mb-3">
                  <EditableText
                    contentKey="shop.categoriesTitle"
                    value={content['shop.categoriesTitle']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:shop.categoriesTitle"
                    hidden={isElementHidden(appearance, 'el:shop.categoriesTitle')}
                    onToggleHide={onToggleHideElement}
                  />
                </h3>
                <div className="space-y-2">
                  {sidebarCategories.map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => {
                        setFilters((prev) => ({ ...prev, category: cat.key }));
                        setPage(1);
                        onNavigate('shop', { category: cat.key });
                      }}
                      className="w-full flex items-center justify-between py-1.5 text-sm text-[#142542] hover:text-[#A87D47] cursor-pointer"
                    >
                      <span className={filters.category === cat.key ? 'font-bold text-[#A87D47]' : ''}>
                        {cat.label}
                      </span>
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                          filters.category === cat.key
                            ? 'border-[#C99E67] bg-[#C99E67]'
                            : 'border-[#CBD5E1] bg-white'
                        }`}
                      >
                        {filters.category === cat.key && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Color Swatches */}
              <div className="pt-4 border-t border-[#C99E67]/20">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-[#142542]">
                    <EditableText
                      contentKey="shop.colorTitle"
                      value={content['shop.colorTitle']}
                      editMode={editMode}
                      onSave={onSaveContent}
                      elementId="el:shop.colorTitle"
                      hidden={isElementHidden(appearance, 'el:shop.colorTitle')}
                      onToggleHide={onToggleHideElement}
                    />
                  </h3>
                  {filters.color !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setFilters((prev) => ({ ...prev, color: 'all' }))}
                      className="text-xs text-[#A87D47] hover:underline cursor-pointer"
                    >
                      همه رنگ‌ها
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  {COLOR_FILTERS.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => {
                        setFilters((prev) => ({
                          ...prev,
                          color: prev.color === c.key ? 'all' : c.key,
                        }));
                        setPage(1);
                      }}
                      title={c.label}
                      aria-label={`فیلتر رنگ ${c.label}`}
                      className={`w-7 h-7 rounded-full border transition-transform cursor-pointer ${
                        filters.color === c.key
                          ? 'ring-2 ring-[#C99E67] ring-offset-2 scale-110 border-[#142542]'
                          : 'border-[#CBD5E1] hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>

              {/* Price Slider */}
              <div className="pt-4 border-t border-[#C99E67]/20">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-[#142542]">
                    <EditableText
                      contentKey="shop.priceTitle"
                      value={content['shop.priceTitle']}
                      editMode={editMode}
                      onSave={onSaveContent}
                      elementId="el:shop.priceTitle"
                      hidden={isElementHidden(appearance, 'el:shop.priceTitle')}
                      onToggleHide={onToggleHideElement}
                    />
                  </h3>
                  <span className="text-xs font-semibold text-[#A87D47] tabular-nums">
                    {formatToman(filters.maxPrice)}
                  </span>
                </div>
                <input
                  type="range"
                  min={catalogMinPrice}
                  max={catalogMaxPrice}
                  step={100000}
                  value={Math.min(filters.maxPrice, catalogMaxPrice)}
                  onChange={(e) => {
                    setPriceManuallyAdjusted(true);
                    setFilters((prev) => ({ ...prev, maxPrice: Number(e.target.value) }));
                    setPage(1);
                  }}
                  aria-label="فیلتر محدوده قیمت"
                  className="w-full sham-range"
                />
                <div className="flex items-center justify-between text-[11px] text-[#64748B] mt-1.5 tabular-nums">
                  <span>{formatToman(catalogMinPrice)}</span>
                  <span>{formatToman(catalogMaxPrice)}</span>
                </div>
              </div>

              {/* In Stock Toggle */}
              <div className="pt-4 border-t border-[#C99E67]/20">
                <label className="flex items-center justify-between cursor-pointer text-sm text-[#142542]">
                  <EditableText
                    contentKey="shop.inStockLabel"
                    value={content['shop.inStockLabel']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:shop.inStockLabel"
                    hidden={isElementHidden(appearance, 'el:shop.inStockLabel')}
                    onToggleHide={onToggleHideElement}
                  />
                  <input
                    type="checkbox"
                    checked={filters.inStockOnly}
                    onChange={(e) => {
                      setFilters((prev) => ({ ...prev, inStockOnly: e.target.checked }));
                      setPage(1);
                    }}
                    className="w-4 h-4 accent-[#C99E67] rounded cursor-pointer"
                  />
                </label>
              </div>

              {(!isElementHidden(appearance, 'el:shop.resetFiltersBtn') || editMode) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="w-full py-2 rounded-xl border border-[#C99E67]/35 text-xs font-semibold text-[#142542] hover:bg-[#F3EBD9] transition-colors cursor-pointer"
                >
                  <EditableText
                    contentKey="shop.resetFiltersBtn"
                    value={content['shop.resetFiltersBtn']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:shop.resetFiltersBtn"
                    hidden={isElementHidden(appearance, 'el:shop.resetFiltersBtn')}
                    onToggleHide={onToggleHideElement}
                  />
                </button>
              )}
            </div>

            {/* Sidebar Dark Celestial Promo Card */}
            {(!isElementHidden(appearance, 'el:shop.promoCard') || editMode) && (
              <div
                className={`relative rounded-3xl overflow-hidden bg-[#0A1830] p-6 text-center border border-[#C99E67]/30 shadow-xl ${
                  isElementHidden(appearance, 'el:shop.promoCard') ? 'opacity-45' : ''
                }`}
              >
                {editMode && onToggleHideElement && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleHideElement(
                        'el:shop.promoCard',
                        !isElementHidden(appearance, 'el:shop.promoCard')
                      )
                    }
                    className="absolute top-2.5 left-2.5 z-20 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shadow cursor-pointer"
                  >
                    {isElementHidden(appearance, 'el:shop.promoCard')
                      ? 'بازگردانی کارت'
                      : 'حذف کارت تبلیغ'}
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
                <div className="relative z-10 flex flex-col items-center gap-3">
                  <BrandLogo
                    title={content['brand.title']}
                    subtitle={content['brand.subtitle']}
                    size="header"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const link = appearance?.sectionLinks?.shopPromoCta;
                      if (link?.customUrl && (link.customUrl.startsWith('/') || /^https?:\/\//i.test(link.customUrl))) {
                        window.location.assign(link.customUrl);
                        return;
                      }
                      if (link?.targetPage && link.targetPage !== 'shop') {
                        onNavigate(link.targetPage, { category: link.targetCategory });
                        return;
                      }
                      resetFilters();
                      onNavigate('shop', { category: link?.targetCategory || 'all' });
                    }}
                    className="mt-2 inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#E2C391] text-[#0A1830] text-xs font-bold hover:bg-[#F5DFB5] transition-colors cursor-pointer"
                  >
                    <EditableText
                      contentKey="shop.promo.cta"
                      value={content['shop.promo.cta']}
                      editMode={editMode}
                      onSave={onSaveContent}
                      elementId="el:shop.promo.cta"
                      hidden={isElementHidden(appearance, 'el:shop.promo.cta')}
                      onToggleHide={onToggleHideElement}
                    />
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </aside>

          {/* Product Grid / List */}
          <div className="lg:col-span-9">
            {paginatedProducts.length === 0 ? (
              <div className="silk-card rounded-3xl p-12 text-center">
                <p className="text-lg font-bold text-[#142542]">
                  <EditableText
                    contentKey="shop.emptyTitle"
                    value={content['shop.emptyTitle']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:shop.emptyTitle"
                    hidden={isElementHidden(appearance, 'el:shop.emptyTitle')}
                    onToggleHide={onToggleHideElement}
                  />
                </p>
                <p className="text-sm text-[#526583] mt-2">
                  <EditableText
                    contentKey="shop.emptyBody"
                    value={content['shop.emptyBody']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    multiline
                    elementId="el:shop.emptyBody"
                    hidden={isElementHidden(appearance, 'el:shop.emptyBody')}
                    onToggleHide={onToggleHideElement}
                  />
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-5 px-6 py-2.5 rounded-full gold-gradient-btn text-sm font-semibold cursor-pointer"
                >
                  نمایش همه محصولات
                </button>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">
                {paginatedProducts.map((product) => {
                  const wished = wishlistIds.includes(product.id);
                  const available = isProductAvailable(product);
                  return (
                    <article
                      key={product.id}
                      className="group silk-card rounded-3xl overflow-hidden flex flex-col justify-between transition-all hover:-translate-y-1 hover:shadow-xl"
                    >
                      <div className="relative aspect-[4/3.6] overflow-hidden bg-[#ECE6DC]">
                        <button
                          type="button"
                          onClick={() => onNavigate('product', { productId: product.id })}
                          className="block w-full h-full cursor-pointer"
                          aria-label={`مشاهده ${product.name}`}
                        >
                          <ProductImage
                            product={product}
                            className="transition-transform duration-500 group-hover:scale-105"
                          />
                        </button>

                        {/* Wishlist Heart */}
                        <button
                          type="button"
                          onClick={() => onToggleWishlist(product.id)}
                          aria-label={
                            wished
                              ? `حذف ${product.name} از علاقه‌مندی‌ها`
                              : `افزودن ${product.name} به علاقه‌مندی‌ها`
                          }
                          className={`absolute top-3 left-3 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer ${
                            wished
                              ? 'bg-[#C99E67] text-white'
                              : 'bg-white/85 text-[#142542] hover:bg-white'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${wished ? 'fill-current' : ''}`} />
                        </button>

                        {/* Out of stock / Discount / Featured / Bestseller Badges */}
                        <div className="absolute top-3 right-3 flex flex-col items-start gap-1 z-10 pointer-events-none">
                          {!available ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-xs font-bold shadow">
                              ناموجود
                            </span>
                          ) : (
                            product.discountPercent && (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#B5874B] text-white text-xs font-bold tabular-nums shadow">
                                ٪{toPersianDigits(product.discountPercent)}
                              </span>
                            )
                          )}
                          {product.isFeatured && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#0A1830]/95 text-[#F5DFB5] border border-[#C99E67]/60 text-[10px] font-extrabold shadow">
                              ★ محصول ویژه
                            </span>
                          )}
                          {product.isBestseller && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#C99E67] text-[#0A1830] text-[10px] font-extrabold shadow">
                              پرفروش
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-4 text-center flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <button
                            type="button"
                            onClick={() => onNavigate('product', { productId: product.id })}
                            className="text-sm font-bold text-[#142542] hover:text-[#A87D47] transition-colors cursor-pointer"
                          >
                            {product.name}
                          </button>

                          <div className="mt-1.5 flex items-center justify-center gap-2 flex-wrap tabular-nums">
                            {product.originalPrice && (
                              <span className="text-xs text-[#94A3B8] line-through">
                                {formatToman(product.originalPrice)}
                              </span>
                            )}
                            <span className="text-sm font-bold text-[#142542]">
                              {formatToman(product.price)}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!available}
                          onClick={() => onAddToCart(product)}
                          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl gold-gradient-btn text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-all"
                        >
                          <ShoppingBag className="w-4 h-4" />
                          {available ? (
                            <EditableText
                              contentKey="shop.addToCartBtn"
                              value={content['shop.addToCartBtn']}
                              editMode={editMode}
                              onSave={onSaveContent}
                            />
                          ) : (
                            <span>ناموجود</span>
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-4">
                {paginatedProducts.map((product) => {
                  const wished = wishlistIds.includes(product.id);
                  const available = isProductAvailable(product);
                  return (
                    <article
                      key={product.id}
                      className="silk-card rounded-3xl p-4 flex flex-col sm:flex-row items-center gap-5"
                    >
                      <button
                        type="button"
                        onClick={() => onNavigate('product', { productId: product.id })}
                        className="w-full sm:w-44 aspect-[4/3] rounded-2xl overflow-hidden shrink-0 cursor-pointer"
                      >
                        <ProductImage product={product} />
                      </button>

                      <div className="flex-1 text-right space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onNavigate('product', { productId: product.id })}
                              className="text-lg font-bold text-[#142542] hover:text-[#A87D47] cursor-pointer"
                            >
                              {product.name}
                            </button>
                            {product.isFeatured && (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#0A1830] text-[#F5DFB5] text-[10px] font-extrabold">
                                ★ محصول ویژه
                              </span>
                            )}
                            {product.isBestseller && (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#C99E67] text-[#0A1830] text-[10px] font-extrabold">
                                پرفروش
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleWishlist(product.id)}
                            aria-label={`علاقه‌مندی ${product.name}`}
                            className={`p-2 rounded-full cursor-pointer ${
                              wished ? 'bg-[#C99E67] text-white' : 'bg-[#F3EBD9] text-[#142542]'
                            }`}
                          >
                            <Heart className={`w-4 h-4 ${wished ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                        <p className="text-sm text-[#526583]">{product.subtitle}</p>
                        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                          <div className="flex items-center gap-3 tabular-nums">
                            <span className="text-base font-bold text-[#142542]">
                              {formatToman(product.price)}
                            </span>
                            {product.originalPrice && (
                              <span className="text-xs text-[#94A3B8] line-through">
                                {formatToman(product.originalPrice)}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={!available}
                            onClick={() => onAddToCart(product)}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl gold-gradient-btn text-xs font-semibold disabled:opacity-45 cursor-pointer"
                          >
                            <ShoppingBag className="w-4 h-4" />
                            {available ? (
                              <EditableText
                                contentKey="shop.addToCartBtn"
                                value={content['shop.addToCartBtn']}
                                editMode={editMode}
                                onSave={onSaveContent}
                              />
                            ) : (
                              <span>ناموجود</span>
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="mt-10 flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="صفحه قبلی"
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-white border border-[#C99E67]/30 text-[#142542] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                {Array.from({ length: totalPages }).map((_, i) => {
                  const num = i + 1;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setPage(num)}
                      className={`w-9 h-9 rounded-full text-sm font-bold tabular-nums cursor-pointer transition-colors ${
                        num === safePage
                          ? 'bg-[#142542] text-white'
                          : 'bg-white text-[#142542] border border-[#C99E67]/25 hover:border-[#C99E67]'
                      }`}
                    >
                      {toPersianDigits(num)}
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="صفحه بعدی"
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-white border border-[#C99E67]/30 text-[#142542] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const ShopPage = React.memo(ShopPageComponent);
