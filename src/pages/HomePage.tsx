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
import { isProductAvailable } from '../utils/storeLogic';

interface HomePageProps {
  products: Product[];
  content: EditableContentMap;
  appearance: SiteAppearanceConfig;
  scheduledBanners?: ScheduledBanner[];
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  onSelectSection?: (sectionId: string) => void;
  onNavigate: (
    page: PageId,
    options?: { category?: CategoryKey | 'all'; productId?: string; slug?: string }
  ) => void;
  onSubscribeNewsletter?: (email: string) => Promise<{ ok: boolean; error?: string }>;
}

function buildSectionBoxStyle(override?: SectionStyleOverride): React.CSSProperties | undefined {
  if (!override) return undefined;
  const style: React.CSSProperties = {};
  if (override.bgColor) style.backgroundColor = override.bgColor;
  if (override.textColor) style.color = override.textColor;
  if (override.paddingY !== undefined && override.paddingY > 0) {
    style.paddingTop = `${override.paddingY}px`;
    style.paddingBottom = `${override.paddingY}px`;
  }
  if (override.borderRadiusPx !== undefined && override.borderRadiusPx >= 0) {
    style.borderRadius = `${override.borderRadiusPx}px`;
  }
  if (override.fontSizePx !== undefined && override.fontSizePx > 0) {
    style.fontSize = `${override.fontSizePx}px`;
  }
  if (override.textAlign) style.textAlign = override.textAlign;
  return Object.keys(style).length > 0 ? style : undefined;
}

function isSafeExternalOrRelativeUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed);
}

export const HomePage: React.FC<HomePageProps> = ({
  products,
  content,
  appearance,
  scheduledBanners = [],
  editMode,
  onSaveContent,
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
        idx === 0 && appearance.heroImage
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
        titleKey: 'hero.slide1.title',
        subtitleKey: 'hero.slide1.subtitle',
        ctaKey: 'hero.slide1.cta',
        targetPage: 'shop',
        targetCategory: 'all',
      },
      {
        id: 'slide-2',
        image: HERO_MEDIA.heroCollectionRack,
        alt: 'کالکشن پوشاک و کیف شَـم گالری — فراتر از مد، یک سبک زندگی',
        hasOverlayCopy: false,
        showOverlay: false,
        titleKey: 'hero.slide2.title',
        subtitleKey: 'hero.slide2.subtitle',
        ctaKey: 'hero.slide2.cta',
        customCtaText: 'مشاهده کالکشن زنانه',
        targetPage: 'shop',
        targetCategory: 'women',
      },
      {
        id: 'slide-3',
        image: HERO_MEDIA.heroAccessoriesWatch,
        alt: 'اکسسوری و ساعت‌های لوکس شَـم گالری',
        hasOverlayCopy: false,
        showOverlay: false,
        titleKey: 'hero.slide3.title',
        subtitleKey: 'hero.slide3.subtitle',
        ctaKey: 'hero.slide3.cta',
        customCtaText: 'خرید اکسسوری و ساعت‌ها',
        targetPage: 'shop',
        targetCategory: 'accessories',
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

  const activeProducts = products.filter((p) => p.publishStatus !== 'draft');

  const categoryArches = [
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

  const curatedProducts = useMemo(() => {
    const marked = activeProducts.filter((p) => p.isCurated);
    return marked.length > 0 ? marked : activeProducts.slice(0, 8);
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

  const heroSectionStyle = buildSectionBoxStyle(appearance.sectionStyles?.hero);
  const categoriesSectionStyle = buildSectionBoxStyle(appearance.sectionStyles?.categories);
  const storySectionStyle = buildSectionBoxStyle(appearance.sectionStyles?.story);
  const trustSectionStyle = buildSectionBoxStyle(appearance.sectionStyles?.trust);
  const curatedSectionStyle = buildSectionBoxStyle(appearance.sectionStyles?.curated);
  const newsletterSectionStyle = buildSectionBoxStyle(appearance.sectionStyles?.newsletter);

  const storyCtaLink = appearance.sectionLinks?.storyCta;

  return (
    <div>
      {/* 1. Full-HD Celestial Editorial Hero */}
      {appearance.showHeroSection && (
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

          <div
            className={`relative w-full bg-[#08152C] ${
              hasSlideOverlay
                ? 'grid sm:block sm:aspect-[1376/768] sm:max-h-[94dvh] xl:aspect-[1376/768] xl:max-h-[840px] [@media(max-height:500px)]:min-h-[440px] [@media(max-height:500px)]:max-h-none [@media(max-height:500px)]:aspect-auto'
                : 'flex flex-col justify-between min-h-[520px] pt-[74px] pb-10 sm:min-h-0 sm:pt-0 sm:pb-0 sm:block sm:aspect-[1376/768] sm:max-h-[94dvh] xl:max-h-[840px] [@media(max-height:500px)]:min-h-[440px] [@media(max-height:500px)]:max-h-none [@media(max-height:500px)]:aspect-auto'
            }`}
          >
            {/* Slide Image: full-bleed cover on desktop/overlay, uncropped fit on mobile portrait for graphic slides 2 & 3 */}
            {hasSlideOverlay ? (
              <img
                key={activeSlide.id}
                src={activeSlide.image}
                alt={activeSlide.alt}
                loading="eager"
                decoding="sync"
                fetchPriority="high"
                referrerPolicy="no-referrer"
                className="col-start-1 row-start-1 w-full h-full min-h-[520px] sm:min-h-0 sm:absolute sm:inset-0 object-cover object-right sm:object-top select-none transition-opacity duration-500"
              />
            ) : (
              <div className="relative w-full aspect-[1376/768] sm:aspect-auto sm:absolute sm:inset-0 overflow-hidden bg-[#08152C] my-auto">
                <img
                  key={activeSlide.id}
                  src={activeSlide.image}
                  alt={activeSlide.alt}
                  loading="eager"
                  decoding="sync"
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain sm:object-cover object-center select-none transition-opacity duration-500"
                />
                <div
                  className="sm:hidden absolute inset-x-0 top-0 h-5 pointer-events-none"
                  style={{
                    background: 'linear-gradient(to bottom, rgba(8,21,44,0.85), rgba(8,21,44,0))',
                  }}
                />
                <div
                  className="sm:hidden absolute inset-x-0 bottom-0 h-6 pointer-events-none"
                  style={{
                    background: 'linear-gradient(to top, rgba(8,21,44,0.94), rgba(8,21,44,0))',
                  }}
                />
              </div>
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
                    <h1 className="font-editorial italic text-2xl sm:text-3xl md:text-4xl xl:text-6xl font-semibold text-white leading-[1.08] tracking-tight text-balance">
                      {activeSlide.titleKey && !activeSlide.customTitle ? (
                        <EditableText
                          contentKey={activeSlide.titleKey}
                          value={slideTitleValue}
                          editMode={editMode}
                          onSave={onSaveContent}
                        />
                      ) : (
                        slideTitleValue
                      )}
                    </h1>
                    {slideSubtitleValue && (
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
                          />
                        ) : (
                          slideSubtitleValue
                        )}
                      </p>
                    )}

                    <div className="mt-3 md:mt-6 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        data-hero-cta={activeSlide.id}
                        onClick={() => navigateHeroSlide(activeSlide)}
                        className="sham-hero-cta-btn inline-flex items-center gap-2 px-5 py-2 md:px-7 md:py-3 rounded-full bg-[#0A1830]/80 hover:bg-[#C99E67] hover:text-[#0A1830] text-white text-xs md:text-sm font-semibold backdrop-blur-md cursor-pointer shadow-lg"
                        dir="rtl"
                      >
                        {activeSlide.ctaKey && !activeSlide.customCtaText ? (
                          <EditableText
                            contentKey={activeSlide.ctaKey}
                            value={slideCtaValue}
                            editMode={editMode}
                            onSave={onSaveContent}
                          />
                        ) : (
                          <span>{slideCtaValue}</span>
                        )}
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div
                onClick={() => navigateHeroSlide(activeSlide)}
                className="hidden sm:block sm:absolute sm:inset-0 z-10 cursor-pointer"
              >
                {/* Positioned squarely underneath the right-side English artwork typography */}
                <div
                  dir="ltr"
                  className="absolute left-[72%] -translate-x-1/2 top-[67%] md:top-[69%] [@media(max-height:500px)]:top-[65%] z-20 flex flex-col items-center gap-2 text-center px-3 w-[48%] max-w-md"
                >
                  {(activeSlide.customTitle || activeSlide.customSubtitle) && (
                    <div className="space-y-1 drop-shadow-md" dir="rtl">
                      {activeSlide.customTitle && (
                        <h2 className="text-lg md:text-2xl font-bold text-white">
                          {activeSlide.customTitle}
                        </h2>
                      )}
                      {activeSlide.customSubtitle && (
                        <p className="text-xs text-white/90">
                          {activeSlide.customSubtitle}
                        </p>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    dir="rtl"
                    data-hero-cta={activeSlide.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      navigateHeroSlide(activeSlide);
                    }}
                    className="sham-hero-cta-btn inline-flex items-center gap-2 px-5 py-2 md:px-7 md:py-2.5 rounded-full bg-[#0A1830]/88 hover:bg-[#C99E67] hover:text-[#0A1830] text-white text-xs md:text-sm font-semibold backdrop-blur-md cursor-pointer shadow-xl"
                  >
                    <span>{slideCtaValue}</span>
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Bottom-Center Slider Pagination Controls (Tablet & Desktop) */}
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

            {/* Mobile Portrait Controls: full-bleed overlay on Slide 1, below-English-text layout on Slides 2 & 3 */}
            {hasSlideOverlay ? (
              <div className="sm:hidden col-start-1 row-start-1 self-end relative z-10 w-full px-5 pt-24 pb-11 text-center space-y-2.5 bg-[linear-gradient(to_top,rgba(8,21,44,0.9)_0%,rgba(8,21,44,0.52)_58%,rgba(8,21,44,0)_100%)]">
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
                    />
                  ) : (
                    slideTitleValue
                  )}
                </h1>
                {slideSubtitleValue && (
                  <p className="text-xs text-white/90 leading-relaxed max-w-sm mx-auto">
                    {activeSlide.subtitleKey && !activeSlide.customSubtitle ? (
                      <EditableText
                        contentKey={activeSlide.subtitleKey}
                        value={slideSubtitleValue}
                        editMode={editMode}
                        onSave={onSaveContent}
                        multiline
                      />
                    ) : (
                      slideSubtitleValue
                    )}
                  </p>
                )}
                <div className="pt-1 flex justify-center">
                  <button
                    type="button"
                    data-hero-cta={`mobile-${activeSlide.id}`}
                    onClick={() => navigateHeroSlide(activeSlide)}
                    className="sham-hero-cta-btn inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#0A1830]/85 hover:bg-[#C99E67] hover:text-[#0A1830] text-white text-xs font-semibold backdrop-blur-md cursor-pointer shadow-lg"
                  >
                    {activeSlide.ctaKey && !activeSlide.customCtaText ? (
                      <EditableText
                        contentKey={activeSlide.ctaKey}
                        value={slideCtaValue}
                        editMode={editMode}
                        onSave={onSaveContent}
                      />
                    ) : (
                      <span>{slideCtaValue}</span>
                    )}
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                </div>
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
              </div>
            ) : (
              <div className="sm:hidden relative z-10 w-full px-4 pt-1 pb-2 space-y-3">
                {/* Positioned right beneath the English copy on the right side of the 16:9 artwork */}
                <div dir="ltr" className="w-full flex justify-end">
                  <div className="w-[52%] flex flex-col items-center gap-2">
                    {(activeSlide.customTitle || activeSlide.customSubtitle) && (
                      <div className="text-center space-y-0.5" dir="rtl">
                        {activeSlide.customTitle && (
                          <h2 className="text-sm font-bold text-white">{activeSlide.customTitle}</h2>
                        )}
                        {activeSlide.customSubtitle && (
                          <p className="text-[11px] text-white/85 leading-relaxed">
                            {activeSlide.customSubtitle}
                          </p>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      dir="rtl"
                      data-hero-cta={`mobile-${activeSlide.id}`}
                      onClick={() => navigateHeroSlide(activeSlide)}
                      className="sham-hero-cta-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0A1830]/90 hover:bg-[#C99E67] hover:text-[#0A1830] text-white text-xs font-semibold cursor-pointer shadow-lg whitespace-nowrap border border-[#C99E67]/50"
                    >
                      <span>{slideCtaValue}</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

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
              </div>
            )}
          </div>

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
        editMode={editMode}
        onSelectBlock={onSelectSection ? () => onSelectSection('custom-blocks') : undefined}
        onNavigate={(p, opts) => onNavigate(p, opts)}
      />

      {/* 2. Five Arched Category Showcase Cards */}
      {appearance.showCategoriesSection && (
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
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5">
            {categoryArches.map((item, idx) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate('shop', { category: item.cat })}
                className={`group flex flex-col items-center bg-[#FFFDF9] rounded-t-[84px] lg:rounded-t-[110px] rounded-b-2xl p-3 pb-4 border border-[#C99E67]/25 lg:shadow-[0_12px_28px_-12px_rgba(16,32,60,0.12)] hover:-translate-y-1 hover:border-[#C99E67]/60 transition-all cursor-pointer ${
                  idx === categoryArches.length - 1 ? 'col-span-2 sm:col-span-1' : ''
                }`}
              >
                <div className="w-full aspect-[4/3] rounded-t-[72px] lg:rounded-t-[96px] rounded-b-xl overflow-hidden bg-[#F3EBD9]">
                  {item.product && (
                    <ProductImage
                      product={item.product}
                      className="transition-transform duration-500 group-hover:scale-105"
                    />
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
                  />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 3. Our Story Split Arch Section */}
      {appearance.showStorySection && (
        <section
          className={`relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14 sm:mt-20 ${
            editMode ? 'outline-1 outline-dashed outline-[#C99E67]/50 rounded-3xl' : ''
          }`}
        >
          {renderSectionBadge('story', 'داستان ما')}
          <div
            style={storySectionStyle}
            className="rounded-3xl overflow-hidden bg-gradient-to-br from-[#FBF7F0] via-[#F3E9D8] to-[#EADBC4] border border-[#C99E67]/28 shadow-[0_18px_45px_-18px_rgba(16,32,60,0.14)] grid grid-cols-1 lg:grid-cols-12 items-stretch"
          >
            <div className="lg:col-span-5 relative min-h-[280px] sm:min-h-[340px] p-4 sm:p-6 flex items-center justify-center bg-[#0D1E3D]/8">
              <div className="relative w-full h-full min-h-[260px] rounded-t-[160px] rounded-b-2xl overflow-hidden border border-[#C99E67]/40 shadow-xl">
                <img
                  src={appearance.storyImage || HERO_MEDIA.moonBlossoms}
                  alt="مهتاب و شکوفه‌های بهاری شَـم گالری"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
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
                  />
                  <span aria-hidden="true">✦</span>
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#142542] leading-snug text-balance">
                  <EditableText
                    contentKey="story.title"
                    value={content['story.title']}
                    editMode={editMode}
                    onSave={onSaveContent}
                  />
                </h2>
                <p className="text-sm sm:text-base text-[#4A5B77] leading-relaxed">
                  <EditableText
                    contentKey="story.description"
                    value={content['story.description']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    multiline
                  />
                </p>
                <div className="pt-2">
                  <button
                    type="button"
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
                    className="inline-flex items-center gap-2.5 px-6 py-2.5 rounded-full border border-[#C99E67] bg-white/80 hover:bg-[#142542] hover:text-white hover:border-[#142542] text-sm font-medium text-[#142542] transition-all cursor-pointer"
                  >
                    <EditableText
                      contentKey="story.cta"
                      value={content['story.cta']}
                      editMode={editMode}
                      onSave={onSaveContent}
                    />
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="shrink-0 hidden sm:flex items-center justify-center" aria-hidden="true">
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
        editMode={editMode}
        onSelectBlock={onSelectSection ? () => onSelectSection('custom-blocks') : undefined}
        onNavigate={(p, opts) => onNavigate(p, opts)}
      />

      {/* 4. Four-Column Trust Features Strip */}
      {appearance.showTrustSection && (
        <section
          style={trustSectionStyle}
          className={`relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 ${
            editMode ? 'outline-1 outline-dashed outline-[#C99E67]/50 rounded-2xl' : ''
          }`}
        >
          {renderSectionBadge('trust', 'مزایا و اعتماد')}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-6 border-y border-[#C99E67]/25">
            {[
              { icon: Gem, titleKey: 'trust.1.title', subKey: 'trust.1.subtitle' },
              { icon: Truck, titleKey: 'trust.2.title', subKey: 'trust.2.subtitle' },
              { icon: Headphones, titleKey: 'trust.3.title', subKey: 'trust.3.subtitle' },
              { icon: Gift, titleKey: 'trust.4.title', subKey: 'trust.4.subtitle' },
            ].map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <div key={idx} className="flex items-center gap-3.5 px-3 py-2">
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
                      />
                    </p>
                    <p className="text-xs text-[#526583] mt-0.5">
                      <EditableText
                        contentKey={feat.subKey}
                        value={content[feat.subKey]}
                        editMode={editMode}
                        onSave={onSaveContent}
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
      {appearance.showCuratedSection && (
        <section
          style={curatedSectionStyle}
          className={`relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14 ${
            editMode ? 'outline-1 outline-dashed outline-[#C99E67]/50 rounded-2xl py-2' : ''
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
                      {!available && (
                        <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-bold">
                          ناموجود
                        </span>
                      )}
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
      {appearance.showNewsletterSection && (
        <section
          className={`relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10 sm:mt-12 ${
            editMode ? 'outline-1 outline-dashed outline-[#C99E67]/50 rounded-2xl' : ''
          }`}
        >
          {renderSectionBadge('newsletter', 'خبرنامه')}
          <div
            style={newsletterSectionStyle}
            className="max-w-5xl mx-auto relative rounded-2xl overflow-hidden bg-[#0A1830] border border-[#C99E67]/30 shadow-xl px-5 py-6 sm:px-8 sm:py-7"
          >
            <img
              src={appearance.storyImage || HERO_MEDIA.moonBlossoms}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover opacity-50"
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
                  />
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-white/80 leading-relaxed">
                  <EditableText
                    contentKey="newsletter.subtitle"
                    value={content['newsletter.subtitle']}
                    editMode={editMode}
                    onSave={onSaveContent}
                    multiline
                  />
                </p>
              </div>

              {newsletterSubscribed ? (
                <div className="flex items-center gap-2 bg-[#E2C391]/20 border border-[#E2C391] text-[#F5DFB5] px-4 py-2.5 rounded-full text-xs sm:text-sm font-medium shrink-0">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>عضویت شما در باشگاه مشتریان شَـم گالری با موفقیت ثبت شد!</span>
                </div>
              ) : (
                <div className="w-full max-w-sm lg:w-[360px] shrink-0 space-y-1.5">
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
                      />
                    </button>
                  </form>
                  {newsletterError && (
                    <p className="text-xs text-rose-200 text-center">{newsletterError}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
