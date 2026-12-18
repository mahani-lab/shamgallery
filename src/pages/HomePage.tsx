import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Gem,
  Gift,
  Headphones,
  Truck,
} from 'lucide-react';
import { HERO_MEDIA } from '../data/products';
import type {
  CategoryKey,
  CategoryRecord,
  DeviceViewportKey,
  EditableContentMap,
  HeroSlideConfig,
  PageId,
  Product,
  ScheduledBanner,
  SectionStyleOverride,
  SiteAppearanceConfig,
} from '../types/store';
import { CustomBlocksRenderer } from '../components/CustomBlocksRenderer';
import { EditableText } from '../components/EditableText';
import { ProductImage } from '../components/ProductMedia';
import { ResponsiveMediaImg } from '../components/ResponsiveMediaImg';
import {
  getActiveProductColors,
  hasManualMediaDimensions,
  isElementHidden,
  isProductAvailable,
  mergeElementStyleForViewport,
  resolveBannerCinematicClass,
  resolveElementTransformStyle,
  resolveMediaFrameForViewport,
  toPersianDigits,
} from '../utils/storeLogic';
import { useDeviceViewport } from '../contexts/DeviceViewportContext';

interface HomePageProps {
  products: Product[];
  categories?: CategoryRecord[];
  content: EditableContentMap;
  appearance: SiteAppearanceConfig;
  scheduledBanners?: ScheduledBanner[];
  previewViewport?: DeviceViewportKey;
  selectedLiveElementId?: string | null;
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  onToggleHideElement?: (elementId: string, hide: boolean) => void;
  onSelectSection?: (sectionId: string) => void;
  onNavigate: (
    page: PageId,
    options?: { category?: CategoryKey | 'all'; productId?: string; slug?: string }
  ) => void;
  onSubscribeNewsletter?: (email: string) => Promise<{ ok: boolean; error?: string }>;
}

function buildSectionBoxStyle(
  override: SectionStyleOverride | undefined,
  viewport: DeviceViewportKey
): { style?: React.CSSProperties; hiddenOnViewport: boolean } {
  if (!override) return { hiddenOnViewport: false };
  const resolved = mergeElementStyleForViewport(override, viewport);
  const style: React.CSSProperties = {};
  if (resolved.bgColor) style.backgroundColor = resolved.bgColor;
  if (resolved.textColor) style.color = resolved.textColor;
  if (resolved.paddingY !== undefined && resolved.paddingY > 0) {
    style.paddingTop = `${resolved.paddingY}px`;
    style.paddingBottom = `${resolved.paddingY}px`;
  }
  if (resolved.borderRadiusPx !== undefined && resolved.borderRadiusPx >= 0) {
    style.borderRadius = `${resolved.borderRadiusPx}px`;
  }
  if (resolved.fontSizePx !== undefined && resolved.fontSizePx > 0) {
    style.fontSize = `${resolved.fontSizePx}px`;
  }
  if (resolved.textAlign) style.textAlign = resolved.textAlign;
  return {
    style: Object.keys(style).length > 0 ? style : undefined,
    hiddenOnViewport: Boolean(resolved.hideOnViewport),
  };
}

function isSafeExternalOrRelativeUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed);
}

const HomePageComponent: React.FC<HomePageProps> = ({
  products,
  categories = [],
  content,
  appearance,
  scheduledBanners = [],
  previewViewport = 'desktop',
  selectedLiveElementId = null,
  editMode,
  onSaveContent,
  onToggleHideElement,
  onSelectSection,
  onNavigate,
  onSubscribeNewsletter,
}) => {
  const [slideIndex, setSlideIndex] = useState(0);
  const [isHeroPaused, setIsHeroPaused] = useState(false);
  const curatedCarouselRef = useRef<HTMLDivElement | null>(null);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSubscribed, setNewsletterSubscribed] = useState(false);
  const [newsletterError, setNewsletterError] = useState<string | null>(null);
  const [newsletterLoading, setNewsletterLoading] = useState(false);
  const monGoldId = `smGold-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const slides: HeroSlideConfig[] = useMemo(() => {
    if (appearance.heroSlides && appearance.heroSlides.length > 0) {
      return appearance.heroSlides.map((s, idx) =>
        idx === 0 && !s.image && appearance.heroImage
          ? { ...s, image: appearance.heroImage }
          : s
      );
    }
    return [
      {
        id: 'slide-1',
        image: appearance.heroImage || HERO_MEDIA.heroModel,
        alt: 'کالکشن ویژه شَـم گالری زیر نور ماه',
        hasOverlayCopy: true,
        showOverlay: true,
        mobileImageFit: 'cover',
        titleKey: 'hero.slide1.title',
        subtitleKey: 'hero.slide1.subtitle',
        ctaKey: 'hero.slide1.cta',
        targetPage: 'shop',
        targetCategory: 'all',
      },
    ];
  }, [appearance.heroSlides, appearance.heroImage]);

  const safeSlideIndex = slideIndex < slides.length ? slideIndex : 0;
  const activeSlide = slides[safeSlideIndex] || slides[0];
  const hasSlideOverlay = Boolean(activeSlide.showOverlay ?? activeSlide.hasOverlayCopy);

  // Preload secondary hero slides after Slide 1 paints so LCP stays fast while transitions remain instant
  useEffect(() => {
    const remainingSlides = slides.filter((_, idx) => idx !== safeSlideIndex && Boolean(slides[idx]?.image));
    if (remainingSlides.length === 0) return;

    const preloadRemaining = () => {
      remainingSlides.forEach((slide) => {
        if (!slide.image) return;
        const img = new Image();
        img.decoding = 'async';
        img.src = slide.image;
      });
    };

    const win = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(preloadRemaining, { timeout: 700 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(preloadRemaining, 350);
    return () => window.clearTimeout(timer);
  }, [slides, safeSlideIndex]);

  // Auto-advance hero slides every 10 seconds (pauses on hover, focus, or live-edit)
  useEffect(() => {
    if (slides.length <= 1 || isHeroPaused || editMode) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slides.length);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [slides.length, isHeroPaused, editMode, safeSlideIndex]);

  const navigateHeroSlide = (slide: HeroSlideConfig) => {
    if (slide.targetUrl && isSafeExternalOrRelativeUrl(slide.targetUrl)) {
      const trimmed = slide.targetUrl.trim();
      if (trimmed.startsWith('/')) {
        if (trimmed === '/shop') onNavigate('shop', { category: slide.targetCategory || 'all' });
        else if (trimmed === '/about') onNavigate('about');
        else if (trimmed === '/contact') onNavigate('contact');
        else window.location.assign(trimmed);
      } else {
        window.location.assign(trimmed);
      }
      return;
    }
    onNavigate(slide.targetPage || 'shop', { category: slide.targetCategory || 'all' });
  };

  const activeProducts = useMemo(
    () => products.filter((p) => p.publishStatus !== 'draft'),
    [products]
  );

  const categoryArches = useMemo(() => {
    const baseArches: Array<{
      key: string;
      label: string;
      cat: CategoryKey;
      product?: Product;
      image?: string;
    }> = [
      {
        key: 'cat.accessories',
        label: content['cat.accessories'],
        cat: 'accessories' as CategoryKey,
        product:
          activeProducts.find((p) => p.id === 'ivory-structured-handbag') ||
          activeProducts[2] ||
          activeProducts[0],
      },
      {
        key: 'cat.women',
        label: content['cat.women'],
        cat: 'women' as CategoryKey,
        product:
          activeProducts.find((p) => p.id === 'cream-silk-blouse') ||
          activeProducts[1] ||
          activeProducts[0],
      },
      {
        key: 'cat.outerwear',
        label: content['cat.outerwear'],
        cat: 'women' as CategoryKey,
        product: activeProducts.find((p) => p.id === 'classic-sky-blazer') || activeProducts[0],
      },
      {
        key: 'cat.knitwear',
        label: content['cat.knitwear'],
        cat: 'women' as CategoryKey,
        product:
          activeProducts.find((p) => p.id === 'crewneck-navy-knit') ||
          activeProducts[4] ||
          activeProducts[0],
      },
      {
        key: 'cat.shoes',
        label: content['cat.shoes'],
        cat: 'bags-shoes' as CategoryKey,
        product:
          activeProducts.find((p) => p.id === 'minimal-cream-sneakers') ||
          activeProducts[3] ||
          activeProducts[0],
      },
    ];
    const baseCatSlugs = new Set(['accessories', 'women', 'bags-shoes']);
    const customRoots = categories.filter(
      (c) => !c.parentId && c.active && c.slug && !baseCatSlugs.has(c.slug)
    );
    for (const custom of customRoots) {
      const catProduct =
        activeProducts.find((p) => p.category === custom.slug) || activeProducts[0];
      baseArches.push({
        key: `cat.${custom.slug}`,
        label: custom.name,
        cat: custom.slug as CategoryKey,
        product: catProduct,
        image: custom.image || catProduct?.image,
      });
    }
    return baseArches;
  }, [activeProducts, categories, content]);

  const curatedProducts = useMemo(() => {
    const marked = activeProducts.filter((p) => p.isCurated);
    const unmarked = activeProducts.filter((p) => !p.isCurated);
    return [...marked, ...unmarked];
  }, [activeProducts]);

  const scrollCuratedCarousel = (direction: 'prev' | 'next') => {
    const el = curatedCarouselRef.current;
    if (!el) return;
    const step = Math.max(280, Math.round(el.clientWidth * 0.72));
    // In RTL containers, positive scrollLeft scrolls right (previous items), negative scrolls left (next items)
    el.scrollBy({
      left: direction === 'next' ? -step : step,
      behavior: 'smooth',
    });
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newsletterEmail.trim();
    if (!clean || !clean.includes('@')) {
      setNewsletterError('لطفاً یک ایمیل معتبر وارد کنید.');
      return;
    }
    setNewsletterError(null);
    setNewsletterLoading(true);
    try {
      if (onSubscribeNewsletter) {
        const res = await onSubscribeNewsletter(clean);
        if (!res.ok) {
          setNewsletterError(res.error || 'خطا در ثبت عضویت خبرنامه.');
          return;
        }
      }
      setNewsletterSubscribed(true);
      setNewsletterEmail('');
    } finally {
      setNewsletterLoading(false);
    }
  };

  const renderSectionBadge = (sectionId: string, label: string) =>
    editMode && onSelectSection ? (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSelectSection(sectionId);
        }}
        className="absolute top-3 left-3 z-30 px-3 py-1 rounded-full bg-[#C99E67] text-[#0A1830] text-[11px] font-extrabold shadow-lg hover:bg-[#E2C391] transition-colors cursor-pointer"
      >
        ✎ ویرایش {label}
      </button>
    ) : null;

  const slideTitleValue =
    activeSlide.customTitle ||
    (activeSlide.titleKey ? content[activeSlide.titleKey] : '') ||
    '';
  const slideSubtitleValue =
    activeSlide.customSubtitle ||
    (activeSlide.subtitleKey ? content[activeSlide.subtitleKey] : '') ||
    '';
  const slideCtaValue =
    activeSlide.customCtaText ||
    (activeSlide.ctaKey ? content[activeSlide.ctaKey] : '') ||
    'مشاهده کالکشن';

  const activeViewport = useDeviceViewport(previewViewport);
  const heroBox = buildSectionBoxStyle(appearance.sectionStyles?.hero, activeViewport);
  const categoriesBox = buildSectionBoxStyle(appearance.sectionStyles?.categories, activeViewport);
  const storyBox = buildSectionBoxStyle(appearance.sectionStyles?.story, activeViewport);
  const trustBox = buildSectionBoxStyle(appearance.sectionStyles?.trust, activeViewport);
  const curatedBox = buildSectionBoxStyle(appearance.sectionStyles?.curated, activeViewport);
  const newsletterBox = buildSectionBoxStyle(appearance.sectionStyles?.newsletter, activeViewport);

  const heroSectionStyle = heroBox.style;
  const categoriesSectionStyle = categoriesBox.style;
  const storySectionStyle = storyBox.style;
  const trustSectionStyle = trustBox.style;
  const curatedSectionStyle = curatedBox.style;
  const newsletterSectionStyle = newsletterBox.style;

  const storyCtaLink = appearance.sectionLinks?.storyCta;

  return (
    <div>
      {/* 1. Full-HD Celestial Editorial Hero */}
      {appearance.showHeroSection && (!heroBox.hiddenOnViewport || editMode) && (
        <section
          style={heroSectionStyle}
          onMouseEnter={() => setIsHeroPaused(true)}
          onMouseLeave={() => setIsHeroPaused(false)}
          onFocusCapture={() => setIsHeroPaused(true)}
          onBlurCapture={() => setIsHeroPaused(false)}
          className={`relative pt-0 bg-[#08152C] overflow-hidden ${
            editMode ? 'outline-1 outline-dashed outline-[#C99E67]/50' : ''
          }`}
        >
          {editMode && onSelectSection && (
            <button
              type="button"
              onClick={() => onSelectSection('hero')}
              className="absolute top-20 left-4 z-30 px-3 py-1 rounded-full bg-[#C99E67] text-[#0A1830] text-xs font-extrabold shadow-lg hover:bg-[#E2C391] transition-colors cursor-pointer"
            >
              ✎ ویرایش بخش بنر اصلی (Hero)
            </button>
          )}

          {(() => {
            const heroFrame =
              activeSlide.mediaFrame ||
              appearance.mediaFrames?.[`hero:${activeSlide.id}`] ||
              appearance.mediaFrames?.hero;
            const manualHero = hasManualMediaDimensions(heroFrame, previewViewport);
            const heroSpec = resolveMediaFrameForViewport(heroFrame, previewViewport);
            return (
              <div
                style={manualHero && heroSpec.heightPx ? { minHeight: `${heroSpec.heightPx}px` } : undefined}
                className={
                  manualHero
                    ? 'relative w-full bg-[#08152C] flex items-center justify-center overflow-hidden'
                    : 'relative w-full bg-[#08152C] grid sm:block sm:aspect-[1376/768] sm:max-h-[94dvh] xl:aspect-[1376/768] xl:max-h-[840px] [@media(max-height:500px)]:min-h-[440px] [@media(max-height:500px)]:max-h-none [@media(max-height:500px)]:aspect-auto'
                }
              >
                {/* Unified full-bleed mobile & desktop frame or exact manual dimensions */}
                {activeSlide.image ? (
                  <ResponsiveMediaImg
                    key={activeSlide.id}
                    src={activeSlide.image}
                    alt={activeSlide.alt}
                    frame={heroFrame}
                    defaults={{
                      desktop: {
                        widthPct: 100,
                        objectFit: 'cover',
                        objectPosition: hasSlideOverlay ? 'top' : 'center',
                      },
                      tablet: {
                        widthPct: 100,
                        objectFit: 'cover',
                        objectPosition: hasSlideOverlay ? 'top' : 'center',
                      },
                      mobile: {
                        widthPct: 100,
                        objectFit: activeSlide.mobileImageFit === 'contain' ? 'contain' : 'cover',
                        objectPosition: hasSlideOverlay ? 'right' : 'center',
                      },
                    }}
                    loading="eager"
                    decoding="async"
                    fetchPriority="high"
                    data-live-el={`el:hero.${activeSlide.id}.image`}
                    data-live-label="تصویر بنر اصلی (Hero)"
                    className={`${
                      manualHero
                        ? 'mx-auto select-none transition-opacity duration-500'
                        : 'col-start-1 row-start-1 w-full h-full min-h-[520px] max-h-[600px] sm:max-h-none sm:min-h-0 sm:absolute sm:inset-0 mx-auto select-none transition-opacity duration-500'
                    } ${
                      selectedLiveElementId === `el:hero.${activeSlide.id}.image` ? 'sham-live-selected' : ''
                    }`}
                  />
                ) : (
                  <div className="col-start-1 row-start-1 w-full h-full min-h-[520px] sm:min-h-0 sm:absolute sm:inset-0 bg-gradient-to-br from-[#08152C] via-[#0F2447] to-[#1A355D]" />
                )}

            <div
              className="hidden sm:block absolute inset-0 pointer-events-none"
              style={{
                background: hasSlideOverlay
                  ? 'linear-gradient(90deg, rgba(7,17,36,0.92) 0%, rgba(7,17,36,0.68) 38%, rgba(7,17,36,0.08) 72%, rgba(7,17,36,0) 100%)'
                  : 'linear-gradient(180deg, rgba(7,17,36,0.34) 0%, rgba(7,17,36,0.04) 24%, rgba(7,17,36,0.08) 65%, rgba(7,17,36,0.52) 100%)',
              }}
            />

            {/* Tablet & Desktop / Mobile-Landscape Overlay Container */}
            {hasSlideOverlay ? (
              <div className="hidden sm:flex sm:absolute sm:inset-0 z-10 items-center pt-16 lg:pt-[72px]">
                <div className="max-w-7xl mx-auto px-5 sm:px-6 lg:px-8 w-full pb-10 md:pb-14 xl:pb-20">
                  <div className="max-w-[54%] md:max-w-md mr-auto ml-0 text-left" dir="ltr">
                    {(!isElementHidden(appearance, `el:hero.${activeSlide.id}.title`) || editMode) && (
                      <h1 className="font-editorial italic text-2xl sm:text-3xl md:text-4xl xl:text-6xl font-semibold text-white leading-[1.08] tracking-tight text-balance">
                        {activeSlide.titleKey && !activeSlide.customTitle ? (
                          <EditableText
                            contentKey={activeSlide.titleKey}
                            value={slideTitleValue}
                            editMode={editMode}
                            onSave={onSaveContent}
                            elementId={`el:hero.${activeSlide.id}.title`}
                            hidden={isElementHidden(appearance, `el:hero.${activeSlide.id}.title`)}
                            onToggleHide={onToggleHideElement}
                          />
                        ) : (
                          slideTitleValue
                        )}
                      </h1>
                    )}
                    {slideSubtitleValue && (!isElementHidden(appearance, `el:hero.${activeSlide.id}.subtitle`) || editMode) && (
                      <p
                        className="mt-2 md:mt-4 text-xs md:text-sm xl:text-base text-white/85 leading-relaxed max-w-md [@media(max-height:450px)]:hidden"
                        dir="rtl"
                      >
                        {activeSlide.subtitleKey && !activeSlide.customSubtitle ? (
                          <EditableText
                            contentKey={activeSlide.subtitleKey}
                            value={slideSubtitleValue}
                            editMode={editMode}
                            onSave={onSaveContent}
                            multiline
                            elementId={`el:hero.${activeSlide.id}.subtitle`}
                            hidden={isElementHidden(appearance, `el:hero.${activeSlide.id}.subtitle`)}
                            onToggleHide={onToggleHideElement}
                          />
                        ) : (
                          slideSubtitleValue
                        )}
                      </p>
                    )}

                    {(!isElementHidden(appearance, `el:hero.${activeSlide.id}.cta`) || editMode) && (
                      <div className="mt-3 md:mt-6 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          data-hero-cta={activeSlide.id}
                          data-live-el={`el:hero.${activeSlide.id}.cta`}
                          data-live-label="دکمه اصلی هیرو"
                          data-live-content-key={activeSlide.ctaKey || undefined}
                          style={resolveElementTransformStyle(
                            appearance.elementStyles?.[`el:hero.${activeSlide.id}.cta`],
                            previewViewport
                          )}
                          onClick={() => navigateHeroSlide(activeSlide)}
                          className={`sham-hero-cta-btn inline-flex items-center gap-2 px-5 py-2 md:px-7 md:py-3 rounded-full bg-[#0A1830]/80 hover:bg-[#C99E67] hover:text-[#0A1830] text-white text-xs md:text-sm font-semibold backdrop-blur-md cursor-pointer shadow-lg ${
                            selectedLiveElementId === `el:hero.${activeSlide.id}.cta` ? 'sham-live-selected' : ''
                          }`}
                          dir="rtl"
                        >
                          {activeSlide.ctaKey && !activeSlide.customCtaText ? (
                            <EditableText
                              contentKey={activeSlide.ctaKey}
                              value={slideCtaValue}
                              editMode={editMode}
                              onSave={onSaveContent}
                              elementId={`el:hero.${activeSlide.id}.cta`}
                              hidden={isElementHidden(appearance, `el:hero.${activeSlide.id}.cta`)}
                              onToggleHide={onToggleHideElement}
                              skipContainerTransform
                            />
                          ) : (
                            <span>{slideCtaValue}</span>
                          )}
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div
                onClick={() => navigateHeroSlide(activeSlide)}
                className="hidden sm:flex sm:absolute sm:inset-0 z-10 items-end justify-center pb-20 cursor-pointer"
              >
                <div className="flex flex-col items-center gap-2.5 text-center px-4 max-w-lg">
                  {(activeSlide.customTitle || activeSlide.customSubtitle) && (
                    <div className="space-y-1 drop-shadow-md" dir="rtl">
                      {activeSlide.customTitle && (
                        <h2 className="text-xl md:text-3xl font-bold text-white">
                          {activeSlide.customTitle}
                        </h2>
                      )}
                      {activeSlide.customSubtitle && (
                        <p className="text-xs md:text-sm text-white/90">
                          {activeSlide.customSubtitle}
                        </p>
                      )}
                    </div>
                  )}
                  {slideCtaValue && (
                    <button
                      type="button"
                      dir="rtl"
                      data-hero-cta={activeSlide.id}
                      data-live-el={`el:hero.${activeSlide.id}.cta`}
                      data-live-label="دکمه اصلی هیرو"
                      style={resolveElementTransformStyle(
                        appearance.elementStyles?.[`el:hero.${activeSlide.id}.cta`],
                        previewViewport
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        navigateHeroSlide(activeSlide);
                      }}
                      className={`sham-hero-cta-btn inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#0A1830]/88 hover:bg-[#C99E67] hover:text-[#0A1830] text-white text-xs md:text-sm font-semibold backdrop-blur-md cursor-pointer shadow-xl ${
                        selectedLiveElementId === `el:hero.${activeSlide.id}.cta` ? 'sham-live-selected' : ''
                      }`}
                    >
                      <span>{slideCtaValue}</span>
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Bottom-Center Slider Pagination Controls (Tablet & Desktop) */}
            {slides.length > 1 && (
              <div
                dir="ltr"
                className="hidden sm:flex absolute left-1/2 -translate-x-1/2 bottom-6 md:bottom-10 xl:bottom-12 [@media(max-height:500px)]:bottom-4 z-30 items-center gap-2.5"
              >
                <button
                  type="button"
                  onClick={() =>
                    setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length)
                  }
                  aria-label="اسلاید قبلی"
                  className="p-1.5 rounded-full text-white hover:text-[#E5C185] hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-2">
                  {slides.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSlideIndex(idx)}
                      aria-label={`نمایش اسلاید ${idx + 1}`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === safeSlideIndex
                          ? 'w-6 bg-white hover:bg-[#E5C185]'
                          : 'w-2 bg-white/70 hover:bg-[#E5C185]'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setSlideIndex((prev) => (prev + 1) % slides.length)}
                  aria-label="اسلاید بعدی"
                  className="p-1.5 rounded-full text-white hover:text-[#E5C185] hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Unified Mobile Portrait Overlay Controls for ALL Slides (Matches Slide 1 size & layout) */}
            <div className="sm:hidden col-start-1 row-start-1 self-end relative z-10 w-full px-5 pt-24 pb-11 text-center space-y-2.5 bg-[linear-gradient(to_top,rgba(8,21,44,0.9)_0%,rgba(8,21,44,0.52)_58%,rgba(8,21,44,0)_100%)]">
              {hasSlideOverlay ? (
                <>
                  {slideTitleValue && (
                    <h1
                      className="font-editorial italic text-3xl font-semibold text-white leading-tight"
                      dir="ltr"
                    >
                      {activeSlide.titleKey && !activeSlide.customTitle ? (
                        <EditableText
                          contentKey={activeSlide.titleKey}
                          value={slideTitleValue}
                          editMode={editMode}
                          onSave={onSaveContent}
                          elementId={`el:hero.${activeSlide.id}.title`}
                          hidden={isElementHidden(appearance, `el:hero.${activeSlide.id}.title`)}
                          onToggleHide={onToggleHideElement}
                        />
                      ) : (
                        slideTitleValue
                      )}
                    </h1>
                  )}
                  {slideSubtitleValue && (
                    <p className="text-xs text-white/90 leading-relaxed max-w-sm mx-auto">
                      {activeSlide.subtitleKey && !activeSlide.customSubtitle ? (
                        <EditableText
                          contentKey={activeSlide.subtitleKey}
                          value={slideSubtitleValue}
                          editMode={editMode}
                          onSave={onSaveContent}
                          multiline
                          elementId={`el:hero.${activeSlide.id}.subtitle`}
                          hidden={isElementHidden(appearance, `el:hero.${activeSlide.id}.subtitle`)}
                          onToggleHide={onToggleHideElement}
                        />
                      ) : (
                        slideSubtitleValue
                      )}
                    </p>
                  )}
                </>
              ) : (
                (activeSlide.customTitle || activeSlide.customSubtitle) && (
                  <div className="space-y-1">
                    {activeSlide.customTitle && (
                      <h2 className="text-xl font-bold text-white leading-tight">
                        {activeSlide.customTitle}
                      </h2>
                    )}
                    {activeSlide.customSubtitle && (
                      <p className="text-xs text-white/90 leading-relaxed max-w-sm mx-auto">
                        {activeSlide.customSubtitle}
                      </p>
                    )}
                  </div>
                )
              )}

              {slideCtaValue && (!isElementHidden(appearance, `el:hero.${activeSlide.id}.cta`) || editMode) && (
                <div className="pt-1 flex justify-center">
                  <button
                    type="button"
                    data-hero-cta={`mobile-${activeSlide.id}`}
                    data-live-el={`el:hero.${activeSlide.id}.cta`}
                    data-live-label="دکمه هیرو (موبایل)"
                    data-live-content-key={activeSlide.ctaKey || undefined}
                    style={resolveElementTransformStyle(
                      appearance.elementStyles?.[`el:hero.${activeSlide.id}.cta`],
                      previewViewport
                    )}
                    onClick={() => navigateHeroSlide(activeSlide)}
                    className={`sham-hero-cta-btn inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#0A1830]/85 hover:bg-[#C99E67] hover:text-[#0A1830] text-white text-xs font-semibold backdrop-blur-md cursor-pointer shadow-lg ${
                      selectedLiveElementId === `el:hero.${activeSlide.id}.cta` ? 'sham-live-selected' : ''
                    }`}
                  >
                    {activeSlide.ctaKey && !activeSlide.customCtaText && hasSlideOverlay ? (
                      <EditableText
                        contentKey={activeSlide.ctaKey}
                        value={slideCtaValue}
                        editMode={editMode}
                        onSave={onSaveContent}
                        elementId={`el:hero.${activeSlide.id}.cta`}
                        hidden={isElementHidden(appearance, `el:hero.${activeSlide.id}.cta`)}
                        onToggleHide={onToggleHideElement}
                        skipContainerTransform
                      />
                    ) : (
                      <span>{slideCtaValue}</span>
                    )}
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                </div>
              )}

              {slides.length > 1 && (
                <div dir="ltr" className="pt-1 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length)
                    }
                    aria-label="اسلاید قبلی"
                    className="p-1.5 rounded-full text-white hover:text-[#E5C185] hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="flex items-center gap-2">
                    {slides.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSlideIndex(idx)}
                        aria-label={`نمایش اسلاید ${idx + 1}`}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          idx === safeSlideIndex
                            ? 'w-6 bg-white hover:bg-[#E5C185]'
                            : 'w-2 bg-white/70 hover:bg-[#E5C185]'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSlideIndex((prev) => (prev + 1) % slides.length)}
                    aria-label="اسلاید بعدی"
                    className="p-1.5 rounded-full text-white hover:text-[#E5C185] hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
            );
          })()}

          <svg
            viewBox="0 0 1440 100"
            preserveAspectRatio="none"
            className="absolute bottom-0 inset-x-0 w-full h-7 sm:h-8 md:h-14 xl:h-24 text-[#FAF5EC] pointer-events-none z-20"
            aria-hidden="true"
          >
            <path
              fill="currentColor"
              d="M0,70 C240,12 460,82 720,42 C980,2 1220,76 1440,34 L1440,100 L0,100 Z"
            />
          </svg>
        </section>
      )}

      <CustomBlocksRenderer
        blocks={appearance.customBlocks}
        visualSections={appearance.visualSectionsPublished}
        scheduledBanners={scheduledBanners}
        products={products}
        placement="hero-after"
        currentPage="home"
        previewViewport={previewViewport}
        selectedLiveElementId={selectedLiveElementId}
        editMode={editMode}
        onSelectBlock={onSelectSection ? () => onSelectSection('custom-blocks') : undefined}
        onNavigate={(p, opts) => onNavigate(p, opts)}
      />

      {/* 2. Five Arched Category Showcase Cards */}
      {appearance.showCategoriesSection && (!categoriesBox.hiddenOnViewport || editMode) && (
        <section
          style={categoriesSectionStyle}
          className={`relative z-20 ${
            appearance.showHeroSection
              ? '-mt-6 md:-mt-10 xl:-mt-14 [@media(max-height:500px)]:mt-0'
              : 'pt-24'
          } max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 ${
            editMode ? 'outline-1 outline-dashed outline-[#C99E67]/50 rounded-3xl py-2' : ''
          }`}
        >
          {renderSectionBadge('categories', 'دسته‌بندی‌ها')}
          {(() => {
            const visibleArches = categoryArches.filter(
              (item) => editMode || !isElementHidden(appearance, `el:${item.key}`)
            );
            const desktopColsClass =
              visibleArches.length >= 6
                ? 'lg:grid-cols-6'
                : visibleArches.length === 4
                  ? 'lg:grid-cols-4'
                  : 'lg:grid-cols-5';
            return (
              <div className={`grid grid-cols-2 sm:grid-cols-3 ${desktopColsClass} gap-4 sm:gap-5`}>
                {visibleArches.map((item, idx) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onNavigate('shop', { category: item.cat })}
                    className={`group flex flex-col items-center bg-[#FFFDF9] rounded-t-[84px] lg:rounded-t-[110px] rounded-b-2xl p-3 pb-4 border border-[#C99E67]/25 lg:shadow-[0_12px_28px_-12px_rgba(16,32,60,0.12)] hover:-translate-y-1 hover:border-[#C99E67]/60 transition-all cursor-pointer ${
                      visibleArches.length % 2 === 1 && idx === visibleArches.length - 1
                        ? 'col-span-2 sm:col-span-1'
                        : ''
                    }`}
                  >
                  <div className="w-full aspect-[4/3] rounded-t-[72px] lg:rounded-t-[96px] rounded-b-xl overflow-hidden bg-[#F3EBD9]">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.label}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      item.product && (
                        <ProductImage
                          product={item.product}
                          className="transition-transform duration-500 group-hover:scale-105"
                        />
                      )
                    )}
                  </div>
                  <span className="mt-3 text-[#C99E67] text-xs" aria-hidden="true">
                    ✦
                  </span>
                  <span className="mt-1 text-sm font-semibold text-[#142542] group-hover:text-[#A87D47] transition-colors">
                    <EditableText
                      contentKey={item.key}
                      value={item.label}
                      editMode={editMode}
                      onSave={onSaveContent}
                      elementId={`el:${item.key}`}
                      hidden={isElementHidden(appearance, `el:${item.key}`)}
                      onToggleHide={onToggleHideElement}
                    />
                  </span>
                </button>
                ))}
              </div>
            );
          })()}
        </section>
      )}

      {/* 3. Our Story Split Arch Section */}
      {appearance.showStorySection && (!storyBox.hiddenOnViewport || editMode) && (
        <section
          className={`relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14 sm:mt-20 ${
            editMode ? 'outline-1 outline-dashed outline-[#C99E67]/50 rounded-3xl' : 'cv-auto'
          }`}
        >
          {renderSectionBadge('story', 'داستان ما')}
          <div
            style={storySectionStyle}
            className="rounded-3xl overflow-hidden bg-gradient-to-br from-[#FBF7F0] via-[#F3E9D8] to-[#EADBC4] border border-[#C99E67]/28 shadow-[0_18px_45px_-18px_rgba(16,32,60,0.14)] grid grid-cols-1 lg:grid-cols-12 items-stretch"
          >
            <div className="lg:col-span-5 relative min-h-[280px] sm:min-h-[340px] p-4 sm:p-6 flex items-center justify-center bg-[#0D1E3D]/8">
              <div className="relative w-full h-full min-h-[260px] rounded-t-[160px] rounded-b-2xl overflow-hidden border border-[#C99E67]/40 shadow-xl flex items-center justify-center">
                <ResponsiveMediaImg
                  src={appearance.storyImage || HERO_MEDIA.moonBlossoms}
                  alt="مهتاب و شکوفه‌های بهاری شَـم گالری"
                  frame={appearance.mediaFrames?.story}
                  defaults={{
                    desktop: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                    tablet: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                    mobile: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                  }}
                  loading="lazy"
                  decoding="async"
                  data-live-el="el:story.image"
                  data-live-label="تصویر بخش داستان ما"
                  className={`w-full h-full ${selectedLiveElementId === 'el:story.image' ? 'sham-live-selected' : ''}`}
                />
              </div>
            </div>

            <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col md:flex-row items-center justify-between gap-8">
              <div className="max-w-md space-y-4 text-right">
                <p className="text-xs font-semibold tracking-wider text-[#A87D47] flex items-center gap-2">
                  <EditableText
                    contentKey="story.kicker"
                    value={content['story.kicker']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:story.kicker"
                    hidden={isElementHidden(appearance, 'el:story.kicker')}
                    onToggleHide={onToggleHideElement}
                  />
                  <span aria-hidden="true">✦</span>
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#142542] leading-snug text-balance">
                  <EditableText
                    contentKey="story.title"
                    value={content['story.title']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:story.title"
                    hidden={isElementHidden(appearance, 'el:story.title')}
                    onToggleHide={onToggleHideElement}
                  />
                </h2>
                <p className="text-sm sm:text-base text-[#4A5B77] leading-relaxed">
                  <EditableText
                    contentKey="story.description"
                    value={content['story.description']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    multiline
                    elementId="el:story.description"
                    hidden={isElementHidden(appearance, 'el:story.description')}
                    onToggleHide={onToggleHideElement}
                  />
                </p>
                <div className="pt-2">
                  {(!isElementHidden(appearance, 'el:story.cta') || editMode) && (
                    <button
                      type="button"
                      data-live-el="el:story.cta"
                      data-live-label="دکمه داستان ما"
                      data-live-content-key="story.cta"
                      style={resolveElementTransformStyle(
                        appearance.elementStyles?.['el:story.cta'],
                        previewViewport
                      )}
                      onClick={() => {
                        if (
                          storyCtaLink?.customUrl &&
                          isSafeExternalOrRelativeUrl(storyCtaLink.customUrl)
                        ) {
                          window.location.assign(storyCtaLink.customUrl);
                          return;
                        }
                        onNavigate(storyCtaLink?.targetPage || 'about', {
                          category: storyCtaLink?.targetCategory,
                          slug: storyCtaLink?.targetSlug,
                        });
                      }}
                      className={`inline-flex items-center gap-2.5 px-6 py-2.5 rounded-full border border-[#C99E67] bg-white/80 hover:bg-[#142542] hover:text-white hover:border-[#142542] text-sm font-medium text-[#142542] transition-all cursor-pointer ${
                        isElementHidden(appearance, 'el:story.cta') ? 'opacity-50' : ''
                      } ${selectedLiveElementId === 'el:story.cta' ? 'sham-live-selected' : ''}`}
                    >
                      <EditableText
                        contentKey="story.cta"
                        value={content['story.cta']}
                        editMode={editMode}
                        onSave={onSaveContent}
                        elementId="el:story.cta"
                        hidden={isElementHidden(appearance, 'el:story.cta')}
                        onToggleHide={onToggleHideElement}
                        skipContainerTransform
                      />
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {(!isElementHidden(appearance, 'el:story.monogram') || editMode) && (
                <div
                  className={`relative shrink-0 hidden sm:flex items-center justify-center ${
                    isElementHidden(appearance, 'el:story.monogram') ? 'opacity-35' : ''
                  }`}
                  aria-hidden={!editMode}
                >
                  {editMode && onToggleHideElement && (
                    <button
                      type="button"
                      onClick={() =>
                        onToggleHideElement(
                          'el:story.monogram',
                          !isElementHidden(appearance, 'el:story.monogram')
                        )
                      }
                      className="absolute -top-2 left-0 z-20 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shadow cursor-pointer"
                    >
                      {isElementHidden(appearance, 'el:story.monogram') ? 'بازگردانی لوگو' : 'حذف لوگو'}
                    </button>
                  )}
                  <svg viewBox="0 0 180 180" className="w-36 h-36 lg:w-44 lg:h-44">
                  <defs>
                    <linearGradient id={monGoldId} x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#E6C792" />
                      <stop offset="100%" stopColor="#B8874A" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="90"
                    cy="90"
                    r="66"
                    fill="none"
                    stroke={`url(#${monGoldId})`}
                    strokeWidth="2.5"
                    strokeDasharray="320 90"
                  />
                  <text
                    x="64"
                    y="108"
                    fill={`url(#${monGoldId})`}
                    fontFamily="Cormorant Garamond, Georgia, serif"
                    fontSize="68"
                    fontWeight="600"
                  >
                    S
                  </text>
                  <text
                    x="96"
                    y="122"
                    fill={`url(#${monGoldId})`}
                    fontFamily="Cormorant Garamond, Georgia, serif"
                    fontSize="44"
                    fontWeight="500"
                  >
                    M
                  </text>
                  <path
                    d="M126 52 L129 60 L137 63 L129 66 L126 74 L123 66 L115 63 L123 60 Z"
                    fill={`url(#${monGoldId})`}
                  />
                </svg>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      <CustomBlocksRenderer
        blocks={appearance.customBlocks}
        visualSections={appearance.visualSectionsPublished}
        scheduledBanners={scheduledBanners}
        products={products}
        placement="story-after"
        currentPage="home"
        previewViewport={previewViewport}
        selectedLiveElementId={selectedLiveElementId}
        editMode={editMode}
        onSelectBlock={onSelectSection ? () => onSelectSection('custom-blocks') : undefined}
        onNavigate={(p, opts) => onNavigate(p, opts)}
      />

      {/* 4. Four-Column Trust Features Strip */}
      {appearance.showTrustSection && (!trustBox.hiddenOnViewport || editMode) && (
        <section
          style={trustSectionStyle}
          className={`relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 ${
            editMode ? 'outline-1 outline-dashed outline-[#C99E67]/50 rounded-2xl' : 'cv-auto'
          }`}
        >
          {renderSectionBadge('trust', 'مزایا و اعتماد')}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-6 border-y border-[#C99E67]/25">
            {[
              { id: 'el:trust.1', icon: Gem, titleKey: 'trust.1.title', subKey: 'trust.1.subtitle' },
              { id: 'el:trust.2', icon: Truck, titleKey: 'trust.2.title', subKey: 'trust.2.subtitle' },
              { id: 'el:trust.3', icon: Headphones, titleKey: 'trust.3.title', subKey: 'trust.3.subtitle' },
              { id: 'el:trust.4', icon: Gift, titleKey: 'trust.4.title', subKey: 'trust.4.subtitle' },
            ].map((feat, idx) => {
              const Icon = feat.icon;
              const featHidden = isElementHidden(appearance, feat.id);
              if (featHidden && !editMode) return null;
              return (
                <div
                  key={idx}
                  className={`relative flex items-center gap-3.5 px-3 py-2 ${
                    featHidden ? 'opacity-45 border border-dashed border-rose-400 rounded-xl' : ''
                  }`}
                >
                  {editMode && onToggleHideElement && (
                    <button
                      type="button"
                      onClick={() => onToggleHideElement(feat.id, !featHidden)}
                      className="absolute -top-2 left-1 z-10 px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-bold cursor-pointer"
                    >
                      {featHidden ? 'بازگردانی' : 'حذف'}
                    </button>
                  )}
                  <div className="w-11 h-11 rounded-2xl bg-[#F3EBD9] border border-[#C99E67]/30 flex items-center justify-center shrink-0 text-[#A87D47]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#142542]">
                      <EditableText
                        contentKey={feat.titleKey}
                        value={content[feat.titleKey]}
                        editMode={editMode}
                        onSave={onSaveContent}
                        elementId={`el:${feat.titleKey}`}
                        hidden={isElementHidden(appearance, `el:${feat.titleKey}`)}
                        onToggleHide={onToggleHideElement}
                      />
                    </p>
                    <p className="text-xs text-[#526583] mt-0.5">
                      <EditableText
                        contentKey={feat.subKey}
                        value={content[feat.subKey]}
                        editMode={editMode}
                        onSave={onSaveContent}
                        elementId={`el:${feat.subKey}`}
                        hidden={isElementHidden(appearance, `el:${feat.subKey}`)}
                        onToggleHide={onToggleHideElement}
                      />
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. Curated Collection Showcase */}
      {appearance.showCuratedSection && (!curatedBox.hiddenOnViewport || editMode) && (
        <section
          style={curatedSectionStyle}
          className={`relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14 ${
            editMode ? 'outline-1 outline-dashed outline-[#C99E67]/50 rounded-2xl py-2' : 'cv-auto'
          }`}
        >
          {renderSectionBadge('curated', 'کالکشن منتخب')}
          <div className="flex items-center justify-between gap-4 mb-8">
            <div className="flex items-center gap-3 flex-1">
              <span className="flex-1 h-px bg-[#C99E67]/35" aria-hidden="true" />
              <span className="text-[#C99E67] text-xs" aria-hidden="true">✦</span>
              <h2 className="text-xl sm:text-2xl font-bold text-[#142542] text-center whitespace-nowrap">
                <EditableText
                  contentKey="curated.title"
                  value={content['curated.title']}
                  editMode={editMode}
                  onSave={onSaveContent}
                  elementId="el:curated.title"
                  hidden={isElementHidden(appearance, 'el:curated.title')}
                  onToggleHide={onToggleHideElement}
                />
              </h2>
              <span className="text-[#C99E67] text-xs" aria-hidden="true">✦</span>
              <span className="flex-1 h-px bg-[#C99E67]/35" aria-hidden="true" />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => scrollCuratedCarousel('prev')}
                aria-label="محصولات قبلی منتخب"
                className="w-9 h-9 rounded-full bg-white border border-[#C99E67]/40 text-[#142542] hover:bg-[#142542] hover:text-white flex items-center justify-center transition-colors shadow-sm cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollCuratedCarousel('next')}
                aria-label="محصولات بعدی منتخب"
                className="w-9 h-9 rounded-full bg-white border border-[#C99E67]/40 text-[#142542] hover:bg-[#142542] hover:text-white flex items-center justify-center transition-colors shadow-sm cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={curatedCarouselRef}
            data-testid="curated-carousel"
            className="flex gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-3 scrollbar-hidden"
          >
            {curatedProducts.map((product) => {
              const available = isProductAvailable(product);
              return (
                <div
                  key={product.id}
                  className="group relative w-[76vw] sm:w-[272px] md:w-[280px] lg:w-[290px] shrink-0 snap-start rounded-2xl overflow-hidden bg-white border border-[#C99E67]/22 shadow-[0_10px_28px_-14px_rgba(16,32,60,0.14)] hover:-translate-y-1 transition-all"
                >
                  <button
                    type="button"
                    onClick={() => onNavigate('product', { productId: product.id })}
                    className="block w-full text-right cursor-pointer"
                  >
                    <div className="relative aspect-[4/4] overflow-hidden bg-[#ECE6DC]">
                      <ProductImage
                        product={product}
                        className="transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute top-2.5 right-2.5 flex flex-col items-start gap-1 z-10 pointer-events-none">
                        {!available && (
                          <span className="px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-bold shadow">
                            ناموجود
                          </span>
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
                    <div className="p-3.5 flex items-center justify-between gap-2 bg-[#FFFDF9]">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-[#142542] truncate">{product.name}</h3>
                        <p className="text-xs text-[#64748B] truncate mt-0.5">{product.categoryLabel}</p>
                      </div>
                      <span className="w-8 h-8 rounded-full bg-[#F4ECE0] group-hover:bg-[#142542] group-hover:text-white text-[#142542] flex items-center justify-center shrink-0 transition-colors">
                        <ArrowLeft className="w-4 h-4" />
                      </span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. Stay in the Moonlight Newsletter Banner */}
      {appearance.showNewsletterSection && (!newsletterBox.hiddenOnViewport || editMode) && (
        <section
          className={`relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 sm:mt-12 ${
            editMode ? 'outline-1 outline-dashed outline-[#C99E67]/50 rounded-2xl' : 'cv-auto'
          }`}
        >
          {renderSectionBadge('newsletter', 'خبرنامه')}
          <div
            style={newsletterSectionStyle}
            className="max-w-5xl mx-auto relative rounded-2xl overflow-hidden bg-[#0A1830] border border-[#C99E67]/30 shadow-xl px-5 py-6 sm:px-8 sm:py-7"
          >
            <ResponsiveMediaImg
              src={appearance.storyImage || HERO_MEDIA.moonBlossoms}
              alt=""
              frame={appearance.mediaFrames?.newsletter}
              defaults={{
                desktop: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                tablet: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                mobile: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
              }}
              loading="lazy"
              decoding="async"
              aria-hidden="true"
              className="absolute inset-0 w-full h-full opacity-50"
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(90deg, rgba(8,19,40,0.88) 0%, rgba(10,24,48,0.68) 55%, rgba(8,19,40,0.84) 100%)',
              }}
            />

            <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-4 sm:gap-6">
              <div className="text-center lg:text-right max-w-md">
                <h2 className="text-lg sm:text-xl font-bold text-white leading-snug">
                  <EditableText
                    contentKey="newsletter.title"
                    value={content['newsletter.title']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:newsletter.title"
                    hidden={isElementHidden(appearance, 'el:newsletter.title')}
                    onToggleHide={onToggleHideElement}
                  />
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-white/80 leading-relaxed">
                  <EditableText
                    contentKey="newsletter.subtitle"
                    value={content['newsletter.subtitle']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    multiline
                    elementId="el:newsletter.subtitle"
                    hidden={isElementHidden(appearance, 'el:newsletter.subtitle')}
                    onToggleHide={onToggleHideElement}
                  />
                </p>
              </div>

              {newsletterSubscribed ? (
                <div className="flex items-center gap-2 bg-[#E2C391]/20 border border-[#E2C391] text-[#F5DFB5] px-4 py-2.5 rounded-full text-xs sm:text-sm font-medium shrink-0">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>عضویت شما در باشگاه مشتریان شَـم گالری با موفقیت ثبت شد!</span>
                </div>
              ) : (
                (!isElementHidden(appearance, 'el:newsletter.form') || editMode) && (
                  <div
                    className={`relative w-full max-w-sm lg:w-[360px] shrink-0 space-y-1.5 ${
                      isElementHidden(appearance, 'el:newsletter.form') ? 'opacity-45' : ''
                    }`}
                  >
                    {editMode && onToggleHideElement && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleHideElement(
                            'el:newsletter.form',
                            !isElementHidden(appearance, 'el:newsletter.form')
                          )
                        }
                        className="absolute -top-6 left-1 z-20 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                      >
                        {isElementHidden(appearance, 'el:newsletter.form')
                          ? 'بازگردانی فرم خبرنامه'
                          : 'حذف فرم خبرنامه'}
                      </button>
                    )}
                    <form
                      onSubmit={handleNewsletterSubmit}
                      className="w-full flex items-center bg-white rounded-full p-1 shadow-lg border border-white/20"
                    >
                      <input
                        type="email"
                        required
                        value={newsletterEmail}
                        onChange={(e) => setNewsletterEmail(e.target.value)}
                        placeholder={content['newsletter.placeholder']}
                        aria-label="ایمیل برای عضویت در خبرنامه"
                        className="flex-1 min-w-0 bg-transparent px-3.5 py-1.5 text-xs sm:text-sm text-[#142542] placeholder:text-[#64748B] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={newsletterLoading}
                        className="px-4 py-2 rounded-full gold-gradient-btn text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 transition-all"
                      >
                        <EditableText
                          contentKey="newsletter.cta"
                          value={content['newsletter.cta']}
                          editMode={editMode}
                          onSave={onSaveContent}
                          elementId="el:newsletter.cta"
                          hidden={isElementHidden(appearance, 'el:newsletter.cta')}
                          onToggleHide={onToggleHideElement}
                        />
                      </button>
                    </form>
                    {newsletterError && (
                      <p className="text-xs text-rose-200 text-center">{newsletterError}</p>
                    )}
                  </div>
                )
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

export const HomePage = React.memo(HomePageComponent);
