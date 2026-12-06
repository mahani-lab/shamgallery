import React from 'react';
import { ArrowLeft, Calendar, Sparkles } from 'lucide-react';
import type {
  BlockPlacement,
  BuilderWidget,
  CategoryKey,
  CustomElementorBlock,
  PageId,
  Product,
  ScheduledBanner,
  VisualBuilderSection,
} from '../types/store';
import { formatToman } from '../utils/storeLogic';
import { ProductImage } from './ProductMedia';

interface CustomBlocksRendererProps {
  blocks: CustomElementorBlock[];
  visualSections?: VisualBuilderSection[];
  scheduledBanners?: ScheduledBanner[];
  products?: Product[];
  placement: BlockPlacement;
  editMode?: boolean;
  onSelectBlock?: (blockId: string) => void;
  onNavigate: (
    page: PageId,
    options?: { category?: CategoryKey | 'all'; productId?: string; slug?: string }
  ) => void;
}

function isSafeHttpOrRelativeUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/') ||
    /^https?:\/\//i.test(trimmed)
  );
}

function isSafeNavUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed);
}

function isBannerCurrentlyActive(banner: ScheduledBanner): boolean {
  if (!banner.active) return false;
  const today = new Date().toISOString().slice(0, 10);
  if (banner.startsAt && today < banner.startsAt) return false;
  if (banner.endsAt && today > banner.endsAt) return false;
  return true;
}

export const CustomBlocksRenderer: React.FC<CustomBlocksRendererProps> = ({
  blocks,
  visualSections = [],
  scheduledBanners = [],
  products = [],
  placement,
  editMode = false,
  onSelectBlock,
  onNavigate,
}) => {
  const matchedBlocks = blocks.filter((b) => b.visible && b.placement === placement);
  const matchedSections = visualSections.filter(
    (s) => s.visible && s.placement === placement && s.widgets.length > 0
  );
  const matchedBanners = scheduledBanners.filter(
    (b) => b.placement === placement && isBannerCurrentlyActive(b)
  );

  if (matchedBlocks.length === 0 && matchedSections.length === 0 && matchedBanners.length === 0) {
    return null;
  }

  const handleActionClick = (
    page?: PageId,
    category?: CategoryKey | 'all',
    customUrl?: string
  ) => {
    if (customUrl && isSafeNavUrl(customUrl)) {
      const trimmed = customUrl.trim();
      if (trimmed.startsWith('/')) {
        if (trimmed === '/shop') onNavigate('shop', { category: category || 'all' });
        else if (trimmed === '/about') onNavigate('about');
        else if (trimmed === '/contact') onNavigate('contact');
        else if (trimmed === '/cart') onNavigate('cart');
        else window.location.assign(trimmed);
      } else {
        window.location.assign(trimmed);
      }
      return;
    }
    onNavigate(page || 'shop', category ? { category } : undefined);
  };

  const renderWidget = (w: BuilderWidget) => {
    const responsiveClasses = [
      w.styles.hideOnMobile ? 'hidden md:block' : '',
      w.styles.hideOnDesktop ? 'md:hidden' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const alignClass =
      w.styles.textAlign === 'center'
        ? 'text-center'
        : w.styles.textAlign === 'left'
          ? 'text-left'
          : 'text-right';

    return (
      <div
        key={w.id}
        style={{
          backgroundColor: w.styles.bgColor,
          color: w.styles.textColor,
          padding: `${Math.max(8, Math.min(48, w.styles.paddingPx || 16))}px`,
          borderRadius: `${Math.max(0, Math.min(36, w.styles.borderRadiusPx || 16))}px`,
          fontSize: `${Math.max(12, Math.min(28, w.styles.fontSizePx || 15))}px`,
        }}
        className={`border border-[#C99E67]/25 shadow-sm space-y-2.5 ${alignClass} ${responsiveClasses}`}
      >
        {w.badgeText && (
          <span
            style={{ backgroundColor: `${w.styles.accentColor}28`, color: w.styles.accentColor }}
            className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold"
          >
            {w.badgeText}
          </span>
        )}
        {w.type === 'heading' && <h3 className="text-xl sm:text-2xl font-bold">{w.title}</h3>}
        {w.type === 'text' && (
          <>
            {w.title && <h4 className="font-bold text-base">{w.title}</h4>}
            <p className="text-sm leading-relaxed opacity-90 whitespace-pre-line">{w.body}</p>
          </>
        )}
        {w.type === 'image' && (
          <div className="space-y-2">
            {isSafeHttpOrRelativeUrl(w.imageUrl) && (
              <img
                src={w.imageUrl}
                alt={w.title || 'تصویر تبلیغاتی شَـم گالری'}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full max-h-72 object-cover rounded-2xl"
              />
            )}
            {w.title && <p className="font-bold text-sm">{w.title}</p>}
            {w.body && <p className="text-xs opacity-85">{w.body}</p>}
          </div>
        )}
        {w.type === 'video' && (
          <div className="space-y-2">
            {w.title && <h4 className="font-bold text-base">{w.title}</h4>}
            {w.body && <p className="text-xs opacity-85">{w.body}</p>}
            {isSafeHttpOrRelativeUrl(w.videoUrl) && (
              <a
                href={w.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold"
                style={{ backgroundColor: w.styles.accentColor, color: '#0A1830' }}
              >
                <span>مشاهده ویدیو</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}
        {(w.type === 'button-banner' || w.type === 'slider') && (
          <div className="space-y-2.5">
            {w.title && <h4 className="text-lg font-bold">{w.title}</h4>}
            {w.body && <p className="text-xs sm:text-sm opacity-90">{w.body}</p>}
            {w.buttonText && (
              <button
                type="button"
                onClick={() => handleActionClick(w.buttonPage || 'shop', w.buttonCategory, w.buttonUrl)}
                style={{ backgroundColor: w.styles.accentColor, color: '#0A1830' }}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-bold cursor-pointer"
              >
                <span>{w.buttonText}</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
        {w.type === 'products-grid' && (
          <div className="space-y-3">
            {w.title && <h4 className="text-base font-bold">{w.title}</h4>}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {products.filter((p) => p.publishStatus !== 'draft').slice(0, 3).map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => onNavigate('product', { productId: prod.id })}
                  className="bg-white/95 text-[#142542] rounded-2xl overflow-hidden text-right border border-[#C99E67]/25 cursor-pointer"
                >
                  <div className="aspect-[4/3] overflow-hidden">
                    <ProductImage product={prod} />
                  </div>
                  <div className="p-2.5">
                    <p className="text-xs font-bold truncate">{prod.name}</p>
                    <p className="text-[11px] font-semibold text-[#A87D47] tabular-nums">
                      {formatToman(prod.price)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
        {(w.type === 'feature-list' || w.type === 'accordion-faq' || w.type === 'social-icons') && (
          <div className="space-y-2">
            {w.title && <h4 className="text-base font-bold">{w.title}</h4>}
            {w.body && <p className="text-xs sm:text-sm opacity-90 whitespace-pre-line">{w.body}</p>}
            {w.items && w.items.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {w.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-black/5 text-xs flex items-center justify-between gap-2"
                  >
                    <span className="font-bold">{item.title}</span>
                    <span className="opacity-80">{item.subtitle}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  if (placement === 'header-top') {
    return (
      <div className="space-y-1">
        {matchedBanners.map((banner) => (
          <div
            key={banner.id}
            className="w-full py-2 px-4 bg-[#142542] text-[#F5DFB5] text-center text-xs font-semibold flex flex-wrap items-center justify-center gap-3 border-b border-[#C99E67]/30"
          >
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#E2C391]" />
              <strong>{banner.title}</strong>
              {banner.subtitle && <span className="opacity-85">— {banner.subtitle}</span>}
            </span>
            <button
              type="button"
              onClick={() => onNavigate(banner.targetPage)}
              className="px-3 py-0.5 rounded-full bg-[#C99E67] text-[#0A1830] text-[11px] font-bold cursor-pointer"
            >
              مشاهده
            </button>
          </div>
        ))}
        {matchedBlocks.map((block) => (
          <div
            key={block.id}
            style={{ backgroundColor: block.bgColor, color: block.textColor }}
            className="w-full py-2 px-4 text-center text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-center gap-3 border-b border-white/10"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" style={{ color: block.accentColor }} />
              {block.badgeText && (
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px]">
                  {block.badgeText}
                </span>
              )}
              <strong>{block.title}</strong>
              {block.body && <span className="opacity-85">— {block.body}</span>}
            </span>
            {block.buttonText && (
              <button
                type="button"
                onClick={() => handleActionClick(block.buttonPage, block.buttonCategory, block.buttonUrl)}
                style={{ backgroundColor: block.accentColor, color: '#0A1830' }}
                className="px-3 py-0.5 rounded-full text-[11px] font-bold cursor-pointer"
              >
                {block.buttonText}
              </button>
            )}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 my-8 space-y-5">
      {matchedBanners.map((banner) => (
        <div
          key={banner.id}
          className="rounded-2xl bg-[#0A1830] text-white border border-[#C99E67]/40 px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg"
        >
          <div className="space-y-1 text-center sm:text-right">
            <p className="text-sm sm:text-base font-bold text-[#F5DFB5] flex items-center justify-center sm:justify-start gap-2">
              <Sparkles className="w-4 h-4 text-[#E2C391]" />
              <span>{banner.title}</span>
            </p>
            {banner.subtitle && <p className="text-xs text-white/80">{banner.subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={() => onNavigate(banner.targetPage)}
            className="px-5 py-2 rounded-full bg-[#C99E67] text-[#0A1830] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <span>مشاهده کمپین</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}

      {matchedSections.map((section) => {
        const gridCols =
          section.columns === 3
            ? 'grid-cols-1 md:grid-cols-3'
            : section.columns === 2
              ? 'grid-cols-1 md:grid-cols-2'
              : 'grid-cols-1';
        return (
          <section
            key={section.id}
            style={{
              backgroundColor: section.bgColor || 'transparent',
              paddingTop: `${section.paddingY || 16}px`,
              paddingBottom: `${section.paddingY || 16}px`,
            }}
            className="rounded-3xl px-4 sm:px-6"
          >
            <div className={`grid ${gridCols} gap-4`}>
              {section.widgets.map((widget) => renderWidget(widget))}
            </div>
          </section>
        );
      })}

      {matchedBlocks.map((block) => {
        const isCentered = block.layoutFormat === 'centered' || block.textAlign === 'center';
        const alignClass =
          block.textAlign === 'center'
            ? 'text-center'
            : block.textAlign === 'left'
              ? 'text-left'
              : 'text-right';
        return (
          <div
            key={block.id}
            style={{
              backgroundColor: block.bgColor,
              color: block.textColor,
              borderColor: `${block.accentColor}45`,
              padding: block.paddingPx ? `${block.paddingPx}px` : undefined,
              borderRadius: block.borderRadiusPx !== undefined ? `${block.borderRadiusPx}px` : undefined,
              fontSize: block.fontSizePx ? `${block.fontSizePx}px` : undefined,
            }}
            className={`relative overflow-hidden border shadow-xl ${
              editMode ? 'outline-1 outline-dashed outline-[#C99E67]' : ''
            } ${
              block.variant === 'announcement-bar'
                ? 'rounded-2xl p-4 sm:px-7 flex flex-col sm:flex-row items-center justify-between gap-4'
                : isCentered
                  ? 'rounded-3xl p-6 sm:p-10 flex flex-col items-center justify-center text-center gap-5'
                  : 'rounded-3xl p-6 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6'
            }`}
          >
            {editMode && onSelectBlock && (
              <button
                type="button"
                onClick={() => onSelectBlock(block.id)}
                className="absolute top-2.5 left-2.5 z-20 px-2.5 py-0.5 rounded-full bg-[#C99E67] text-[#0A1830] text-[10px] font-extrabold shadow cursor-pointer"
              >
                ✎ ویرایش باکس
              </button>
            )}
            {isSafeHttpOrRelativeUrl(block.imageUrl) && (
              <img
                src={block.imageUrl}
                alt={block.title || ''}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                aria-hidden={block.layoutFormat !== 'card'}
                className={
                  block.layoutFormat === 'card'
                    ? 'relative z-10 w-full md:w-56 h-40 object-cover rounded-2xl border border-white/20 shrink-0'
                    : 'absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none'
                }
              />
            )}
            <div className={`relative z-10 space-y-2 max-w-2xl ${isCentered ? 'text-center' : alignClass}`}>
              {block.badgeText && (
                <span
                  style={{ backgroundColor: `${block.accentColor}30`, color: block.accentColor }}
                  className="inline-block px-3 py-0.5 rounded-full text-[11px] font-bold"
                >
                  {block.badgeText}
                </span>
              )}
              <h3 className="text-lg sm:text-2xl font-bold">{block.title}</h3>
              {block.body && <p className="text-xs sm:text-sm opacity-90 leading-relaxed whitespace-pre-line">{block.body}</p>}
            </div>
            {block.buttonText && (
              <button
                type="button"
                onClick={() => handleActionClick(block.buttonPage, block.buttonCategory, block.buttonUrl)}
                style={{ backgroundColor: block.accentColor, color: '#0A1830' }}
                className="relative z-10 shrink-0 px-6 py-2.5 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-md cursor-pointer hover:opacity-90 transition"
              >
                <span>{block.buttonText}</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};
