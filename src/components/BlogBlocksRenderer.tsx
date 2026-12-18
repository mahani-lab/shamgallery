import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Layers,
  Quote,
  Ruler,
  ShoppingBag,
  Sparkles,
  Video,
} from 'lucide-react';
import type {
  BlogBlock,
  BlogColumnItem,
  CategoryKey,
  CategoryRecord,
  PageId,
  Product,
  ProductColorOption,
} from '../types/store';
import { parseSafeVideoSource, sanitizeBlogUrl } from '../utils/blogSanitizer';
import {
  findFirstAvailableVariant,
  formatToman,
  getActiveProductColors,
  isProductAvailable,
  toPersianDigits,
} from '../utils/storeLogic';
import { ProductImage } from './ProductMedia';

interface BlogBlocksRendererProps {
  blocks: BlogBlock[];
  locale?: 'fa' | 'en';
  dir?: 'rtl' | 'ltr';
  products?: Product[];
  categories?: CategoryRecord[];
  compactPreview?: boolean;
  onNavigate?: (
    page: PageId,
    options?: { category?: CategoryKey | 'all'; productId?: string; slug?: string }
  ) => void;
  onAddToCart?: (product: Product, color?: ProductColorOption, size?: string) => void;
}

export const BlogBlocksRenderer: React.FC<BlogBlocksRendererProps> = ({
  blocks,
  locale = 'fa',
  dir = locale === 'en' ? 'ltr' : 'rtl',
  products = [],
  categories = [],
  compactPreview = false,
  onNavigate,
  onAddToCart,
}) => {
  const isEn = locale === 'en' || dir === 'ltr';

  const handleLinkAction = (
    url?: string,
    targetPage?: PageId,
    productId?: string,
    category?: CategoryKey | 'all'
  ) => {
    if (productId && onNavigate) {
      onNavigate('product', { productId });
      return;
    }
    if (targetPage && onNavigate) {
      onNavigate(targetPage, category ? { category } : undefined);
      return;
    }
    const safe = sanitizeBlogUrl(url);
    if (!safe) return;
    if (safe.startsWith('/blog/') && onNavigate) {
      onNavigate('blog', { slug: safe.replace(/^\/blog\//, '') });
      return;
    }
    if (safe.startsWith('#')) {
      const target = document.getElementById(safe.slice(1));
      target?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    window.location.assign(safe);
  };

  const renderColumnItem = (item: BlogColumnItem) => {
    const safeImg = sanitizeBlogUrl(item.imageUrl);
    const safeBtnUrl = sanitizeBlogUrl(item.buttonUrl);
    switch (item.type) {
      case 'heading':
        return item.headingLevel === 2 ? (
          <h3 key={item.id} className="text-lg font-extrabold text-[#142542]">
            {item.text}
          </h3>
        ) : (
          <h4 key={item.id} className="text-base font-bold text-[#142542]">
            {item.text}
          </h4>
        );
      case 'image':
        return safeImg ? (
          <img
            key={item.id}
            src={safeImg}
            alt={item.alt || item.text || 'تصویر ستون مقاله'}
            referrerPolicy="no-referrer"
            loading="lazy"
            className="w-full rounded-xl object-cover max-h-72 border border-[#C99E67]/20"
          />
        ) : null;
      case 'button':
        return (
          <div key={item.id} className="pt-1">
            <button
              type="button"
              onClick={() => handleLinkAction(safeBtnUrl || undefined, 'shop')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0A1830] text-[#F5DFB5] hover:bg-[#C99E67] hover:text-[#0A1830] text-xs font-bold cursor-pointer transition-colors"
            >
              <span>{item.buttonLabel || item.text || (isEn ? 'Explore' : 'مشاهده')}</span>
              {isEn ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
            </button>
          </div>
        );
      case 'paragraph':
      default:
        return (
          <p key={item.id} className="text-sm leading-7 text-[#334155] whitespace-pre-line">
            {item.text}
          </p>
        );
    }
  };

  return (
    <div
      dir={dir}
      data-testid="blog-blocks-renderer"
      className={`space-y-6 ${isEn ? 'text-left' : 'text-right'}`}
    >
      {blocks.map((block) => {
        const blockDir = block.dir && block.dir !== 'auto' ? block.dir : dir;
        const alignClass =
          block.align === 'center'
            ? 'text-center'
            : block.align === 'left'
              ? 'text-left'
              : block.align === 'right'
                ? 'text-right'
                : isEn
                  ? 'text-left'
                  : 'text-right';

        switch (block.type) {
          case 'paragraph': {
            const safeLink = sanitizeBlogUrl(block.linkUrl);
            return (
              <p
                key={block.id}
                dir={blockDir}
                className={`${alignClass} text-sm sm:text-base text-[#334155] leading-8 whitespace-pre-line ${
                  block.bold ? 'font-bold text-[#142542]' : ''
                } ${block.italic ? 'italic' : ''} ${
                  block.dropCap
                    ? 'first-letter:text-3xl first-letter:font-extrabold first-letter:text-[#A87D47] first-letter:px-1'
                    : ''
                }`}
              >
                {block.text}
                {safeLink && (
                  <a
                    href={safeLink}
                    target={safeLink.startsWith('http') ? '_blank' : undefined}
                    rel={safeLink.startsWith('http') ? 'noopener noreferrer' : undefined}
                    className="inline-flex items-center gap-1 mx-1.5 text-[#A87D47] font-bold underline hover:text-[#142542]"
                  >
                    <span>{isEn ? 'Read more' : 'مطالعه بیشتر'}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </p>
            );
          }

          case 'heading': {
            const HeadingTag = block.level === 1 ? 'h1' : block.level === 3 ? 'h3' : 'h2';
            const sizeCls =
              block.level === 1
                ? 'text-2xl sm:text-3xl font-extrabold text-[#142542] pt-2'
                : block.level === 3
                  ? 'text-lg sm:text-xl font-bold text-[#142542] pt-1'
                  : 'text-xl sm:text-2xl font-extrabold text-[#142542] pt-2';
            return (
              <HeadingTag key={block.id} dir={blockDir} className={`${alignClass} ${sizeCls} leading-snug`}>
                {block.text}
              </HeadingTag>
            );
          }

          case 'image': {
            const safeUrl = sanitizeBlogUrl(block.url);
            if (!safeUrl) return null;
            const imgStyle: React.CSSProperties = {
              ...(block.widthPx ? { width: `${block.widthPx}px`, maxWidth: '100%' } : {}),
              ...(block.heightPx ? { height: `${block.heightPx}px` } : {}),
              ...(block.objectFit ? { objectFit: block.objectFit } : {}),
              ...(block.borderRadiusPx !== undefined ? { borderRadius: `${block.borderRadiusPx}px` } : {}),
            };
            return (
              <figure key={block.id} dir={blockDir} className={`space-y-2 ${alignClass}`}>
                <img
                  src={safeUrl}
                  alt={block.alt || block.caption || 'تصویر مقاله شَـم گالری'}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  style={imgStyle}
                  className={`block border border-[#C99E67]/25 bg-[#0A1830]/5 ${
                    block.widthPx ? '' : 'w-full'
                  } ${block.align === 'center' ? 'mx-auto' : ''}`}
                />
                {block.caption && (
                  <figcaption className="text-xs text-[#64748B] font-medium">
                    {block.caption}
                  </figcaption>
                )}
              </figure>
            );
          }

          case 'gallery': {
            if (!block.items || block.items.length === 0) return null;
            const gridCols =
              block.columns === 4
                ? 'grid-cols-2 sm:grid-cols-4'
                : block.columns === 3
                  ? 'grid-cols-1 sm:grid-cols-3'
                  : 'grid-cols-1 sm:grid-cols-2';
            return (
              <figure key={block.id} dir={blockDir} className="space-y-2.5">
                <div className={`grid ${gridCols} gap-3`}>
                  {block.items.map((item) => {
                    const safeUrl = sanitizeBlogUrl(item.url);
                    if (!safeUrl) return null;
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl overflow-hidden border border-[#C99E67]/25 bg-[#FAF5EC]"
                      >
                        <img
                          src={safeUrl}
                          alt={item.alt || item.caption || 'گالری مقاله'}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-full h-56 object-cover"
                        />
                        {item.caption && (
                          <p className="px-3 py-2 text-[11px] text-[#526583]">{item.caption}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
                {block.caption && (
                  <figcaption className="text-xs text-center text-[#64748B]">
                    {block.caption}
                  </figcaption>
                )}
              </figure>
            );
          }

          case 'video': {
            const videoSource = parseSafeVideoSource(block.url);
            const aspectCls =
              block.aspectRatio === '4:3'
                ? 'aspect-[4/3]'
                : block.aspectRatio === '9:16'
                  ? 'aspect-[9/16] max-w-sm mx-auto'
                  : 'aspect-video';
            const poster = sanitizeBlogUrl(block.posterUrl);
            return (
              <figure key={block.id} dir={blockDir} className="space-y-2">
                {videoSource ? (
                  <div className={`w-full ${aspectCls} rounded-2xl overflow-hidden bg-[#0A1830] border border-[#C99E67]/30`}>
                    {videoSource.kind === 'video' ? (
                      <video
                        src={videoSource.src}
                        poster={poster || undefined}
                        controls
                        preload="metadata"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <iframe
                        src={videoSource.src}
                        title={block.caption || 'پخش ویدئوی مقاله'}
                        loading="lazy"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        referrerPolicy="no-referrer"
                        className="w-full h-full border-0"
                      />
                    )}
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-slate-100 border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
                    <Video className="w-4 h-4" />
                    <span>{isEn ? 'Provide a valid MP4 or YouTube/Aparat/Vimeo URL.' : 'آدرس معتبر MP4 یا لینک آپارات/یوتیوب/ویمئو وارد کنید.'}</span>
                  </div>
                )}
                {block.caption && (
                  <figcaption className="text-xs text-[#64748B] text-center">{block.caption}</figcaption>
                )}
              </figure>
            );
          }

          case 'link': {
            const safeUrl = sanitizeBlogUrl(block.url);
            return (
              <div
                key={block.id}
                dir={blockDir}
                className="p-4 sm:p-5 rounded-2xl border border-[#C99E67]/35 bg-[#FAF5EC] flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-extrabold text-sm sm:text-base text-[#142542]">
                    {block.title}
                  </p>
                  {block.description && (
                    <p className="text-xs text-[#526583]">{block.description}</p>
                  )}
                  {safeUrl && (
                    <p className="text-[11px] font-mono text-[#A87D47] truncate" dir="ltr">
                      {safeUrl}
                    </p>
                  )}
                </div>
                {safeUrl && (
                  <a
                    href={safeUrl}
                    target={safeUrl.startsWith('http') ? '_blank' : undefined}
                    rel={safeUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0A1830] text-[#F5DFB5] hover:bg-[#C99E67] hover:text-[#0A1830] text-xs font-bold shrink-0 transition-colors"
                  >
                    <span>{block.buttonLabel || (isEn ? 'Open Reference' : 'مشاهده لینک')}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            );
          }

          case 'table': {
            return (
              <div key={block.id} dir={blockDir} className="space-y-2 overflow-x-auto">
                {block.caption && (
                  <p className="text-xs font-bold text-[#142542]">{block.caption}</p>
                )}
                <table className="w-full border-collapse rounded-2xl overflow-hidden border border-[#C99E67]/30 text-xs sm:text-sm">
                  {block.hasHeader && block.headers.length > 0 && (
                    <thead>
                      <tr className="bg-[#0A1830] text-[#F5DFB5]">
                        {block.headers.map((h, i) => (
                          <th key={i} className="px-3.5 py-2.5 font-bold border-b border-[#C99E67]/30">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {block.rows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className={rIdx % 2 === 0 ? 'bg-white' : 'bg-[#FAF5EC]'}
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-3.5 py-2.5 border-b border-[#C99E67]/20 text-[#334155]"
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }

          case 'quote': {
            return (
              <blockquote
                key={block.id}
                dir={blockDir}
                className={`p-5 sm:p-6 rounded-2xl space-y-2 ${
                  block.variant === 'editorial'
                    ? 'bg-[#0A1830] text-[#F5DFB5]'
                    : 'bg-[#FAF5EC] border border-[#C99E67]/40 text-[#142542]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <Quote className="w-5 h-5 text-[#C99E67] shrink-0 mt-1" />
                  <p className="text-base sm:text-lg font-bold leading-relaxed">
                    {block.text}
                  </p>
                </div>
                {block.citation && (
                  <footer className="text-xs opacity-80 font-semibold pt-1">
                    — {block.citation}
                  </footer>
                )}
              </blockquote>
            );
          }

          case 'list': {
            const ListTag = block.ordered ? 'ol' : 'ul';
            return (
              <ListTag
                key={block.id}
                dir={blockDir}
                className={`space-y-2 text-sm sm:text-base text-[#334155] leading-7 ${
                  block.ordered ? 'list-decimal' : 'list-disc'
                } ${blockDir === 'ltr' ? 'pl-6' : 'pr-6'}`}
              >
                {block.items.filter(Boolean).map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ListTag>
            );
          }

          case 'columns': {
            const colsCls =
              block.columnCount === 3
                ? 'grid-cols-1 md:grid-cols-3'
                : 'grid-cols-1 md:grid-cols-2';
            return (
              <div key={block.id} dir={blockDir} className={`grid ${colsCls} gap-5`}>
                {block.columns.map((col) => (
                  <div
                    key={col.id}
                    className="p-4 sm:p-5 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/25 space-y-3"
                  >
                    {col.items.map(renderColumnItem)}
                  </div>
                ))}
              </div>
            );
          }

          case 'divider': {
            if (block.variant === 'dots') {
              return (
                <div key={block.id} className="py-2 flex items-center justify-center gap-2.5 text-[#C99E67]">
                  <span className="w-1.5 h-1.5 rounded-full bg-current" />
                  <span className="w-2 h-2 rounded-full bg-current" />
                  <span className="w-1.5 h-1.5 rounded-full bg-current" />
                </div>
              );
            }
            return (
              <hr
                key={block.id}
                className={
                  block.variant === 'subtle'
                    ? 'border-[#E2E8F0] my-2'
                    : 'border-[#C99E67]/45 my-2'
                }
              />
            );
          }

          case 'button': {
            const btnCls =
              block.variant === 'gold'
                ? 'bg-[#C99E67] text-[#0A1830] hover:bg-[#D8B27E]'
                : block.variant === 'secondary'
                  ? 'bg-white text-[#142542] border border-[#C99E67]/50 hover:bg-[#FAF5EC]'
                  : 'bg-[#0A1830] text-[#F5DFB5] hover:bg-[#14294A]';
            return (
              <div key={block.id} dir={blockDir} className={alignClass}>
                <button
                  type="button"
                  onClick={() =>
                    handleLinkAction(block.url, block.targetPage, block.productId)
                  }
                  className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs sm:text-sm font-bold cursor-pointer transition-colors ${btnCls}`}
                >
                  <span>{block.label}</span>
                  {blockDir === 'ltr' ? (
                    <ArrowRight className="w-4 h-4" />
                  ) : (
                    <ArrowLeft className="w-4 h-4" />
                  )}
                </button>
              </div>
            );
          }

          case 'products': {
            const matchedProducts = (block.productIds || [])
              .map((id) => products.find((p) => p.id === id && p.publishStatus !== 'draft'))
              .filter((p): p is Product => Boolean(p));
            if (matchedProducts.length === 0) return null;
            const gridCls = compactPreview
              ? 'grid-cols-1 sm:grid-cols-2'
              : block.layout === 'row'
                ? 'grid-cols-1 sm:grid-cols-2'
                : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
            return (
              <section key={block.id} dir={blockDir} className="space-y-4 py-2">
                {block.title && (
                  <h3 className="text-lg font-extrabold text-[#142542] flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-[#A87D47]" />
                    <span>{block.title}</span>
                  </h3>
                )}
                <div className={`grid ${gridCls} gap-4`}>
                  {matchedProducts.map((prod) => {
                    const available = isProductAvailable(prod);
                    const variant = findFirstAvailableVariant(prod);
                    const colorCount = getActiveProductColors(prod).length;
                    return (
                      <div
                        key={prod.id}
                        className="rounded-2xl overflow-hidden border border-[#C99E67]/30 bg-white flex flex-col justify-between"
                      >
                        <button
                          type="button"
                          onClick={() => onNavigate?.('product', { productId: prod.id })}
                          className={`cursor-pointer ${blockDir === 'ltr' ? 'text-left' : 'text-right'}`}
                        >
                          <div className="aspect-[4/4] bg-[#EFE9DD] overflow-hidden">
                            <ProductImage
                              product={prod}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="p-3.5 space-y-1">
                            <p className="text-[11px] font-semibold text-[#A87D47]">
                              {prod.categoryLabel}
                            </p>
                            <h4 className="text-sm font-bold text-[#142542] truncate">
                              {prod.name}
                            </h4>
                            <p className="text-[11px] text-[#64748B] tabular-nums">
                              {toPersianDigits(colorCount)} {isEn ? 'colors available' : 'رنگ موجود'}
                            </p>
                          </div>
                        </button>
                        <div className="px-3.5 pb-3.5 flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-extrabold text-[#142542] tabular-nums">
                            {formatToman(prod.price)}
                          </span>
                          {onAddToCart && available && variant && (
                            <button
                              type="button"
                              onClick={() => onAddToCart(prod, variant.color, variant.size)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0A1830] text-[#F5DFB5] hover:bg-[#C99E67] hover:text-[#0A1830] text-xs font-bold cursor-pointer transition-colors"
                            >
                              <ShoppingBag className="w-3 h-3" />
                              <span>{isEn ? 'Add' : 'افزودن'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          }

          case 'collection': {
            const matchedCat = categories.find((c) => c.slug === block.categorySlug);
            const catCount = products.filter(
              (p) =>
                p.publishStatus !== 'draft' &&
                (block.categorySlug === 'all' || p.category === block.categorySlug)
            ).length;
            const safeImg = sanitizeBlogUrl(block.coverImage || matchedCat?.image);
            return (
              <div
                key={block.id}
                dir={blockDir}
                className="rounded-2xl overflow-hidden border border-[#C99E67]/35 bg-[#FAF5EC] grid grid-cols-1 sm:grid-cols-12 items-stretch"
              >
                {safeImg && (
                  <div className="sm:col-span-5 bg-[#0A1830] min-h-[180px]">
                    <img
                      src={safeImg}
                      alt={block.title || matchedCat?.name || 'کالکشن'}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div
                  className={`${
                    safeImg ? 'sm:col-span-7' : 'sm:col-span-12'
                  } p-5 sm:p-6 flex flex-col justify-center space-y-2.5`}
                >
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#A87D47]">
                    <Layers className="w-3.5 h-3.5" />
                    <span>
                      {matchedCat?.name || block.categorySlug} · {toPersianDigits(catCount)}{' '}
                      {isEn ? 'pieces' : 'محصول'}
                    </span>
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold text-[#142542]">
                    {block.title}
                  </h3>
                  {block.subtitle && (
                    <p className="text-xs sm:text-sm text-[#526583] leading-relaxed">
                      {block.subtitle}
                    </p>
                  )}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate?.('shop', {
                          category: (block.categorySlug as CategoryKey | 'all') || 'all',
                        })
                      }
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#0A1830] text-[#F5DFB5] hover:bg-[#C99E67] hover:text-[#0A1830] text-xs font-bold cursor-pointer transition-colors"
                    >
                      <span>{block.ctaLabel || (isEn ? 'Explore Collection' : 'مشاهده کالکشن')}</span>
                      {blockDir === 'ltr' ? (
                        <ArrowRight className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowLeft className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          }

          case 'banner': {
            const safeImg = sanitizeBlogUrl(block.imageUrl);
            return (
              <div
                key={block.id}
                dir={blockDir}
                style={{ backgroundColor: block.bgColor, color: block.textColor }}
                className="relative rounded-2xl overflow-hidden p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#C99E67]/35"
              >
                {safeImg && (
                  <img
                    src={safeImg}
                    alt={block.title}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
                  />
                )}
                <div className="relative z-10 space-y-1.5 flex-1">
                  {block.badge && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold opacity-90">
                      <Sparkles className="w-3.5 h-3.5 text-[#C99E67]" />
                      <span>{block.badge}</span>
                    </span>
                  )}
                  <h3 className="text-lg sm:text-xl font-extrabold">{block.title}</h3>
                  {block.subtitle && (
                    <p className="text-xs sm:text-sm opacity-90 leading-relaxed">
                      {block.subtitle}
                    </p>
                  )}
                </div>
                {block.ctaLabel && (
                  <button
                    type="button"
                    onClick={() => handleLinkAction(block.ctaUrl, block.targetPage || 'shop')}
                    className="relative z-10 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#C99E67] text-[#0A1830] hover:bg-[#E2C391] text-xs font-extrabold shrink-0 cursor-pointer transition-colors"
                  >
                    <span>{block.ctaLabel}</span>
                    {blockDir === 'ltr' ? (
                      <ArrowRight className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowLeft className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            );
          }

          case 'size-guide': {
            return (
              <div
                key={block.id}
                dir={blockDir}
                className="p-4 sm:p-5 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/35 space-y-3"
              >
                <div className="flex items-center gap-2 text-[#142542]">
                  <Ruler className="w-4 h-4 text-[#A87D47]" />
                  <h3 className="text-sm sm:text-base font-extrabold">{block.title}</h3>
                </div>
                {block.note && (
                  <p className="text-xs text-[#526583]">{block.note}</p>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs sm:text-sm tabular-nums bg-white rounded-xl overflow-hidden border border-[#C99E67]/25">
                    <thead>
                      <tr className="bg-[#0A1830] text-[#F5DFB5]">
                        {block.headers.map((h, i) => (
                          <th key={i} className="px-3 py-2 font-bold">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {block.rows.map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className={rIdx % 2 === 0 ? 'bg-white' : 'bg-[#FAF5EC]/70'}
                        >
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-3 py-2 border-t border-[#C99E67]/15 ${
                                cIdx === 0 ? 'font-bold text-[#142542]' : 'text-[#334155]'
                              }`}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          }

          default:
            return null;
        }
      })}
    </div>
  );
};
