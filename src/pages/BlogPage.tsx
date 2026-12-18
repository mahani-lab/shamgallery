import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  Clock,
  Search,
  ShoppingBag,
  Sparkles,
  User,
} from 'lucide-react';
import type {
  BlogPost,
  CategoryKey,
  CategoryRecord,
  EditableContentMap,
  PageId,
  Product,
  ProductColorOption,
  SiteAppearanceConfig,
} from '../types/store';
import { isBlogPostPubliclyVisible } from '../utils/blogSanitizer';
import { formatIsoToJalali } from '../utils/jalali';
import {
  estimateBlogReadingMinutes,
  filterAndSearchBlogPosts,
  findFirstAvailableVariant,
  formatToman,
  getActiveProductColors,
  hasManualMediaDimensions,
  isProductAvailable,
  mergeElementStyleForViewport,
  toPersianDigits,
} from '../utils/storeLogic';
import { useDeviceViewport } from '../contexts/DeviceViewportContext';
import { BlogBlocksRenderer } from '../components/BlogBlocksRenderer';
import { HeroWaveHeader } from '../components/HeroWaveHeader';
import { ProductImage } from '../components/ProductMedia';
import { ResponsiveMediaImg } from '../components/ResponsiveMediaImg';

interface BlogPageProps {
  posts: BlogPost[];
  activeSlug?: string;
  products: Product[];
  categories?: CategoryRecord[];
  content: EditableContentMap;
  appearance?: SiteAppearanceConfig;
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  onToggleHideElement?: (elementId: string, hide: boolean) => void;
  onSelectSection?: (sectionId: string) => void;
  onNavigate: (
    page: PageId,
    options?: { category?: CategoryKey | 'all'; productId?: string; slug?: string }
  ) => void;
  onAddToCart?: (product: Product, color?: ProductColorOption, size?: string) => void;
}

export const BlogPage: React.FC<BlogPageProps> = ({
  posts,
  activeSlug,
  products,
  categories: storeCategories = [],
  content,
  appearance,
  editMode,
  onSaveContent,
  onToggleHideElement,
  onSelectSection,
  onNavigate,
  onAddToCart,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const viewport = useDeviceViewport();

  const publishedPosts = useMemo(
    () =>
      posts
        .filter((p) => isBlogPostPubliclyVisible(p))
        .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || '')),
    [posts]
  );

  const activePost = useMemo(() => {
    if (!activeSlug) return null;
    return publishedPosts.find((p) => p.slug === activeSlug) || null;
  }, [publishedPosts, activeSlug]);

  // Dynamic per-article SEO title & description when viewing a blog article
  useEffect(() => {
    if (!activePost) return;
    const prevTitle = document.title;
    const targetTitle = (activePost.seoTitle || activePost.title || '').trim();
    if (targetTitle) {
      document.title = `${targetTitle} | SHĀM GALLERY`;
    }
    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute('content') || '';
    const targetDesc = (activePost.seoDescription || activePost.excerpt || '').trim();
    if (metaDesc && targetDesc) {
      metaDesc.setAttribute('content', targetDesc);
    }
    return () => {
      document.title = prevTitle;
      if (metaDesc && prevDesc) metaDesc.setAttribute('content', prevDesc);
    };
  }, [activePost]);

  const categories = useMemo(
    () => Array.from(new Set(publishedPosts.map((p) => p.category).filter(Boolean))),
    [publishedPosts]
  );

  const tags = useMemo(() => {
    const set = new Set<string>();
    publishedPosts.forEach((p) => (p.tags || []).forEach((t) => set.add(t)));
    return Array.from(set);
  }, [publishedPosts]);

  const filteredPosts = useMemo(
    () =>
      filterAndSearchBlogPosts(publishedPosts, {
        search: searchQuery,
        category: selectedCategory,
        tag: selectedTag,
      }),
    [publishedPosts, searchQuery, selectedCategory, selectedTag]
  );

  const blogStyle = appearance?.sectionStyles?.blog
    ? mergeElementStyleForViewport(appearance.sectionStyles.blog, viewport)
    : undefined;

  if (activePost) {
    const postDir: 'rtl' | 'ltr' =
      activePost.dir || (activePost.locale === 'en' ? 'ltr' : 'rtl');
    const isEn = activePost.locale === 'en' || postDir === 'ltr';
    const hasCustomCoverDims = hasManualMediaDimensions(activePost.mediaFrame, viewport);

    const relatedProducts = (activePost.relatedProductIds || [])
      .map((id) => products.find((p) => p.id === id && p.publishStatus !== 'draft'))
      .filter((p): p is Product => Boolean(p));

    const paragraphs = activePost.content
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    const hasBlocks = Array.isArray(activePost.blocks) && activePost.blocks.length > 0;

    return (
      <div
        dir={postDir}
        data-testid="blog-article-detail"
        style={{
          backgroundColor: blogStyle?.bgColor || undefined,
          color: blogStyle?.textColor || undefined,
        }}
      >
        <HeroWaveHeader
          title={activePost.title}
          subtitle={
            isEn
              ? `${activePost.category} · ${activePost.readingTimeMinutes || estimateBlogReadingMinutes(activePost.content)} min read`
              : `${activePost.category} · ${formatIsoToJalali(activePost.publishedAt)} · ${toPersianDigits(
                  activePost.readingTimeMinutes || estimateBlogReadingMinutes(activePost.content)
                )} دقیقه مطالعه`
          }
          appearance={appearance}
          sectionId="blog"
          editMode={editMode}
          onSaveContent={onSaveContent}
          onToggleHideElement={onToggleHideElement}
          onSelectSection={onSelectSection}
        />

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              data-testid="blog-back-to-list"
              onClick={() => onNavigate('blog', { slug: '' })}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#142542] hover:text-[#A87D47] cursor-pointer"
            >
              {isEn ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              <span>{isEn ? 'Back to SHĀM Journal' : 'بازگشت به فهرست مجله شَـم'}</span>
            </button>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[#526583] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-[#A87D47]" />
                <span>{activePost.author}</span>
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#A87D47]" />
                <span>{formatIsoToJalali(activePost.publishedAt)}</span>
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#A87D47]" />
                <span>
                  {isEn
                    ? `${activePost.readingTimeMinutes || estimateBlogReadingMinutes(activePost.content)} min read`
                    : `${toPersianDigits(
                        activePost.readingTimeMinutes || estimateBlogReadingMinutes(activePost.content)
                      )} دقیقه مطالعه`}
                </span>
              </span>
            </div>
          </div>

          <article className="silk-card rounded-3xl overflow-hidden">
            {activePost.coverImage && (
              <div
                className={`${hasCustomCoverDims ? 'flex justify-center' : 'aspect-[16/9]'} bg-[#0A1830] overflow-hidden`}
              >
                <ResponsiveMediaImg
                  src={activePost.coverImage}
                  alt={activePost.coverAlt || activePost.title}
                  frame={activePost.mediaFrame}
                  defaults={{
                    desktop: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                    tablet: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                    mobile: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                  }}
                  className={hasCustomCoverDims ? '' : 'w-full h-full'}
                />
              </div>
            )}

            <div className="p-6 sm:p-10 space-y-6">
              {activePost.excerpt && (
                <p
                  className={`text-base sm:text-lg font-bold text-[#142542] leading-relaxed border-[#C99E67] ${
                    isEn ? 'border-l-2 pl-4' : 'border-r-2 pr-4'
                  }`}
                >
                  {activePost.excerpt}
                </p>
              )}

              {hasBlocks ? (
                <BlogBlocksRenderer
                  blocks={activePost.blocks!}
                  locale={activePost.locale || 'fa'}
                  dir={postDir}
                  products={products}
                  categories={storeCategories}
                  onNavigate={onNavigate}
                  onAddToCart={onAddToCart}
                />
              ) : (
                <div className="space-y-4 text-sm sm:text-base text-[#334155] leading-8">
                  {paragraphs.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>
              )}

              {activePost.tags && activePost.tags.length > 0 && (
                <div className="pt-4 border-t border-[#C99E67]/20 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#526583]">
                  <span className="font-bold text-[#142542]">
                    {isEn ? 'Tags:' : 'برچسب‌ها:'}
                  </span>
                  {activePost.tags.map((tag, idx) => (
                    <React.Fragment key={tag}>
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTag(tag);
                          onNavigate('blog', { slug: '' });
                        }}
                        className="hover:text-[#A87D47] hover:underline cursor-pointer"
                      >
                        #{tag}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          </article>

          {relatedProducts.length > 0 && (
            <section className="space-y-4" data-testid="blog-related-products">
              <div className="flex items-center justify-between">
                <h2 className="text-lg sm:text-xl font-bold text-[#142542]">
                  {isEn ? 'Featured Pieces in This Story' : 'محصولات معرفی‌شده در این مقاله'}
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('shop', { category: 'all' })}
                  className="text-xs font-bold text-[#A87D47] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{isEn ? 'View Collection' : 'مشاهده فروشگاه'}</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {relatedProducts.map((prod) => {
                  const available = isProductAvailable(prod);
                  const variant = findFirstAvailableVariant(prod);
                  const colorCount = getActiveProductColors(prod).length;
                  return (
                    <div
                      key={prod.id}
                      className="group silk-card rounded-3xl overflow-hidden flex flex-col justify-between"
                    >
                      <button
                        type="button"
                        onClick={() => onNavigate('product', { productId: prod.id })}
                        className="text-right cursor-pointer"
                      >
                        <div className="aspect-[4/4] bg-[#EFE9DD] overflow-hidden">
                          <ProductImage
                            product={prod}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        </div>
                        <div className="p-4 space-y-1.5">
                          <p className="text-[11px] font-semibold text-[#A87D47]">
                            {prod.categoryLabel}
                          </p>
                          <h3 className="text-sm font-bold text-[#142542] truncate">{prod.name}</h3>
                          <p className="text-xs text-[#64748B] tabular-nums">
                            {toPersianDigits(colorCount)} رنگ موجود
                          </p>
                        </div>
                      </button>
                      <div className="px-4 pb-4 flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-[#142542] tabular-nums">
                          {formatToman(prod.price)}
                        </span>
                        {onAddToCart && available && variant && (
                          <button
                            type="button"
                            onClick={() => onAddToCart(prod, variant.color, variant.size)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0A1830] text-[#F5DFB5] hover:bg-[#C99E67] hover:text-[#0A1830] text-xs font-bold cursor-pointer transition-colors"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Add' : 'افزودن'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    );
  }

  const featuredPost =
    !searchQuery && selectedCategory === 'all' && selectedTag === 'all'
      ? filteredPosts.find((p) => p.featured) || filteredPosts[0]
      : null;
  const remainingPosts = featuredPost
    ? filteredPosts.filter((p) => p.id !== featuredPost.id)
    : filteredPosts;

  return (
    <div
      style={{
        backgroundColor: blogStyle?.bgColor || undefined,
        color: blogStyle?.textColor || undefined,
        paddingTop: blogStyle?.paddingY ? `${blogStyle.paddingY}px` : undefined,
        paddingBottom: blogStyle?.paddingY ? `${blogStyle.paddingY}px` : undefined,
      }}
      data-testid="storefront-blog-page"
    >
      <HeroWaveHeader
        title={content['blog.title'] || 'مجله و استایل شَـم گالری'}
        subtitle={
          content['blog.subtitle'] ||
          'راهنمای انتخاب پوشش لوکس، نگهداری از الیاف طبیعی و روایت‌های آتلیه'
        }
        titleContentKey="blog.title"
        subtitleContentKey="blog.subtitle"
        appearance={appearance}
        sectionId="blog"
        editMode={editMode}
        onSaveContent={onSaveContent}
        onToggleHideElement={onToggleHideElement}
        onSelectSection={onSelectSection}
      />

      {(!blogStyle?.hideOnViewport || editMode) && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
          {/* Search & Category / Tag Filter Strip */}
          <div className="silk-card rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#64748B] absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                data-testid="blog-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو در مقالات و موضوعات مجله..."
                className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm focus:outline-none focus:border-[#C99E67]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 border border-[#C99E67]/30 rounded-xl p-1 bg-white">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    selectedCategory === 'all'
                      ? 'bg-[#0A1830] text-[#F5DFB5]'
                      : 'text-[#526583] hover:text-[#142542]'
                  }`}
                >
                  همه موضوعات
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    data-testid={`blog-cat-tab-${cat}`}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      selectedCategory === cat
                        ? 'bg-[#0A1830] text-[#F5DFB5]'
                        : 'text-[#526583] hover:text-[#142542]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {tags.length > 0 && (
                <select
                  aria-label="فیلتر برچسب مقاله"
                  value={selectedTag}
                  onChange={(e) => setSelectedTag(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white border border-[#C99E67]/30 text-xs font-bold text-[#142542]"
                >
                  <option value="all">همه برچسب‌ها</option>
                  {tags.map((t) => (
                    <option key={t} value={t}>
                      #{t}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {filteredPosts.length === 0 ? (
            <div className="silk-card rounded-3xl p-12 text-center space-y-3">
              <BookOpen className="w-10 h-10 mx-auto text-[#C99E67]" />
              <p className="text-base font-bold text-[#142542]">مقاله‌ای با این جستجو یافت نشد</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setSelectedTag('all');
                }}
                className="px-5 py-2 rounded-full bg-[#0A1830] text-[#F5DFB5] text-xs font-bold cursor-pointer"
              >
                نمایش همه مقالات
              </button>
            </div>
          ) : (
            <>
              {/* Featured Lead Article */}
              {featuredPost && (
                <article
                  onClick={() => onNavigate('blog', { slug: featuredPost.slug })}
                  data-testid={`blog-featured-${featuredPost.slug}`}
                  className="silk-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch cursor-pointer group hover:border-[#C99E67]/60 transition-all"
                >
                  <div className="lg:col-span-7 aspect-[16/10] lg:aspect-auto bg-[#0A1830] overflow-hidden">
                    {featuredPost.coverImage ? (
                      <ResponsiveMediaImg
                        src={featuredPost.coverImage}
                        alt={featuredPost.coverAlt || featuredPost.title}
                        frame={featuredPost.mediaFrame}
                        defaults={{
                          desktop: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                          tablet: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                          mobile: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                        }}
                        className="w-full h-full transition-transform duration-700 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full min-h-[260px] flex items-center justify-center text-[#F5DFB5]">
                        <BookOpen className="w-12 h-12 opacity-40" />
                      </div>
                    )}
                  </div>
                  <div className="lg:col-span-5 p-7 sm:p-10 flex flex-col justify-center space-y-4">
                    <p className="text-xs font-bold text-[#A87D47] flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        انتخاب سردبیر · {featuredPost.category} ·{' '}
                        {toPersianDigits(
                          featuredPost.readingTimeMinutes ||
                            estimateBlogReadingMinutes(featuredPost.content)
                        )}{' '}
                        دقیقه
                      </span>
                    </p>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#142542] leading-snug group-hover:text-[#A87D47] transition-colors">
                      {featuredPost.title}
                    </h2>
                    <p className="text-sm text-[#526583] leading-relaxed line-clamp-3">
                      {featuredPost.excerpt}
                    </p>
                    <div className="pt-2 flex items-center justify-between text-xs text-[#64748B] tabular-nums">
                      <span>
                        {featuredPost.author} · {formatIsoToJalali(featuredPost.publishedAt)}
                      </span>
                      <span className="font-bold text-[#142542] inline-flex items-center gap-1 group-hover:text-[#A87D47]">
                        <span>مطالعه مقاله</span>
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </article>
              )}

              {/* Editorial Grid */}
              {remainingPosts.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {remainingPosts.map((post) => (
                    <article
                      key={post.id}
                      data-testid={`blog-card-${post.slug}`}
                      onClick={() => onNavigate('blog', { slug: post.slug })}
                      className="silk-card rounded-3xl overflow-hidden flex flex-col justify-between cursor-pointer group hover:-translate-y-1 transition-all"
                    >
                      <div>
                        <div className="aspect-[16/10] bg-[#0A1830] overflow-hidden">
                          {post.coverImage ? (
                            <ResponsiveMediaImg
                              src={post.coverThumbnailUrl || post.coverImage}
                              alt={post.coverAlt || post.title}
                              frame={post.mediaFrame}
                              defaults={{
                                desktop: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                                tablet: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                                mobile: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                              }}
                              loading="lazy"
                              className="w-full h-full transition-transform duration-500 group-hover:scale-105"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#F5DFB5]">
                              <BookOpen className="w-8 h-8 opacity-40" />
                            </div>
                          )}
                        </div>
                        <div className="p-5 space-y-2.5">
                          <p className="text-[11px] font-bold text-[#A87D47] tabular-nums">
                            {post.category} · {formatIsoToJalali(post.publishedAt)} ·{' '}
                            {toPersianDigits(
                              post.readingTimeMinutes || estimateBlogReadingMinutes(post.content)
                            )}{' '}
                            دقیقه
                          </p>
                          <h3 className="text-base font-bold text-[#142542] leading-snug group-hover:text-[#A87D47] transition-colors">
                            {post.title}
                          </h3>
                          <p className="text-xs text-[#526583] leading-relaxed line-clamp-3">
                            {post.excerpt}
                          </p>
                        </div>
                      </div>
                      <div className="px-5 pb-5 pt-2 flex items-center justify-between text-xs border-t border-[#C99E67]/15">
                        <span className="text-[#64748B] truncate">{post.author}</span>
                        <span className="font-bold text-[#142542] inline-flex items-center gap-1 shrink-0 group-hover:text-[#A87D47]">
                          <span>مطالعه</span>
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
