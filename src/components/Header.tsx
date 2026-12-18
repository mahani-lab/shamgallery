import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  Heart,
  Menu,
  Search,
  ShoppingBag,
  User,
} from 'lucide-react';
import type {
  CategoryKey,
  DeviceViewportKey,
  EditableContentMap,
  MenuGroup,
  PageId,
  Product,
  ScheduledBanner,
  SiteAppearanceConfig,
} from '../types/store';
import { isElementHidden, toPersianDigits } from '../utils/storeLogic';
import { BrandLogo } from './BrandLogo';
import { CustomBlocksRenderer } from './CustomBlocksRenderer';
import { EditableText } from './EditableText';

interface HeaderProps {
  currentPage: PageId;
  cartCount: number;
  wishlistCount: number;
  content: EditableContentMap;
  appearance: SiteAppearanceConfig;
  menus?: MenuGroup[];
  scheduledBanners?: ScheduledBanner[];
  products?: Product[];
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
  onOpenSearch: () => void;
  onOpenMobileMenu: () => void;
}

const HeaderComponent: React.FC<HeaderProps> = ({
  currentPage,
  cartCount,
  wishlistCount,
  content,
  appearance,
  menus = [],
  scheduledBanners = [],
  products = [],
  previewViewport = 'desktop',
  selectedLiveElementId = null,
  editMode,
  onSaveContent,
  onToggleHideElement,
  onSelectSection,
  onNavigate,
  onOpenSearch,
  onOpenMobileMenu,
}) => {
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpenDropdownId(null);
  }, [currentPage]);

  const headerMenu = menus.find((m) => m.location === 'header');
  const navItems =
    headerMenu && headerMenu.items.length > 0
      ? headerMenu.items
      : [
          { id: 'mn-home', label: content['nav.home'], targetPage: 'home' as PageId },
          {
            id: 'mn-shop',
            label: content['nav.products'],
            targetPage: 'shop' as PageId,
            targetCategory: 'all' as const,
            children: [
              { id: 'mn-all', label: 'همه محصولات', targetPage: 'shop' as PageId, targetCategory: 'all' as const },
              { id: 'mn-women', label: 'پوشاک زنانه', targetPage: 'shop' as PageId, targetCategory: 'women' as const },
              { id: 'mn-men', label: 'پوشاک مردانه', targetPage: 'shop' as PageId, targetCategory: 'men' as const },
              { id: 'mn-bags', label: 'کیف و کفش', targetPage: 'shop' as PageId, targetCategory: 'bags-shoes' as const },
              { id: 'mn-acc', label: 'اکسسوری لوکس', targetPage: 'shop' as PageId, targetCategory: 'accessories' as const },
            ],
          },
          { id: 'mn-about', label: content['nav.about'], targetPage: 'about' as PageId },
          { id: 'mn-blog', label: content['nav.blog'] || 'مجله و وبلاگ', targetPage: 'blog' as PageId },
          { id: 'mn-contact', label: content['nav.contact'], targetPage: 'contact' as PageId },
        ];

  const navLinkClass = (active: boolean) =>
    `relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)] ${
      active
        ? 'text-[#E5C185] after:content-[""] after:absolute after:bottom-0 after:inset-x-0 after:h-[2px] after:bg-[#E5C185] after:rounded-full'
        : 'text-white hover:text-[#E5C185]'
    }`;

  const renderNavContentKey = (page: PageId): string | null => {
    if (page === 'home') return 'nav.home';
    if (page === 'shop') return 'nav.products';
    if (page === 'blog') return 'nav.blog';
    if (page === 'about') return 'nav.about';
    if (page === 'contact') return 'nav.contact';
    return null;
  };

  const baseHeaderColor =
    appearance.sectionStyles?.header?.bgColor || appearance.headerBgColor || '#0A1830';
  const headerTextColor = appearance.sectionStyles?.header?.textColor;

  return (
    <header
      style={
        scrolled
          ? ({
              '--hdr-bg': `${baseHeaderColor}66`,
              color: headerTextColor || undefined,
            } as React.CSSProperties)
          : headerTextColor
            ? ({ color: headerTextColor } as React.CSSProperties)
            : undefined
      }
      className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
        scrolled
          ? 'bg-[var(--hdr-bg)] backdrop-blur-md border-b border-white/15'
          : 'bg-gradient-to-b from-[#08152C]/30 via-[#08152C]/10 to-transparent border-b border-transparent'
      } ${editMode ? 'outline-1 outline-dashed outline-[#E5C185]/40' : ''}`}
    >
      {editMode && onSelectSection && (
        <button
          type="button"
          onClick={() => onSelectSection('header')}
          className="absolute -bottom-3 left-4 z-50 px-2.5 py-0.5 rounded-full bg-[#C99E67] text-[#0A1830] text-[10px] font-bold shadow cursor-pointer"
        >
          ✎ ویرایش هدر
        </button>
      )}
      <CustomBlocksRenderer
        blocks={appearance.customBlocks}
        visualSections={appearance.visualSectionsPublished}
        scheduledBanners={scheduledBanners}
        products={products}
        placement="header-top"
        currentPage={currentPage}
        previewViewport={previewViewport}
        selectedLiveElementId={selectedLiveElementId}
        editMode={editMode}
        onSelectBlock={onSelectSection ? () => onSelectSection('custom-blocks') : undefined}
        onNavigate={(p, opts) => onNavigate(p, opts)}
      />

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-[72px] grid grid-cols-[1fr_auto_1fr] md:flex items-center md:justify-between gap-2">
        {/* Zone 1 (RTL Right): Mobile Hamburger (hidden on desktop/tablet md+) + Desktop Nav Links */}
        <div className="flex items-center gap-1 md:gap-5 lg:gap-7 md:flex-1 justify-start">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="باز کردن منوی ناوبری"
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-full text-white hover:text-[#E5C185] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Menu className="w-6 h-6" />
          </button>

          <nav className="hidden md:flex items-center gap-5 lg:gap-7" aria-label="ناوبری اصلی">
            {navItems.map((item) => {
              const hasChildren = Boolean(item.children && item.children.length > 0);
              const active =
                currentPage === item.targetPage ||
                (item.targetPage === 'shop' && currentPage === 'product');
              const contentKey = renderNavContentKey(item.targetPage);
              const displayLabel =
                contentKey && !headerMenu ? content[contentKey] : item.label;

              if (hasChildren) {
                const isOpen = openDropdownId === item.id;
                return (
                  <div
                    key={item.id}
                    className="relative"
                    onMouseEnter={() => setOpenDropdownId(item.id)}
                    onMouseLeave={() => setOpenDropdownId(null)}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setOpenDropdownId(null);
                        onNavigate(item.targetPage, {
                          category: item.targetCategory || 'all',
                          slug: item.targetSlug,
                        });
                      }}
                      aria-expanded={isOpen}
                      className={`${navLinkClass(active)} group inline-flex items-center gap-1`}
                    >
                      {contentKey ? (
                        <EditableText
                          contentKey={contentKey}
                          value={displayLabel}
                          editMode={editMode}
                          onSave={onSaveContent}
                          elementId={`el:${contentKey}`}
                          hidden={isElementHidden(appearance, `el:${contentKey}`)}
                          onToggleHide={onToggleHideElement}
                        />
                      ) : (
                        <span>{displayLabel}</span>
                      )}
                      <ChevronDown className="w-3.5 h-3.5 text-white group-hover:text-[#E5C185] transition-colors" />
                    </button>

                    {isOpen && (
                      <div className="absolute top-full right-0 pt-2 w-48 z-50">
                        <div className="bg-[#0D1E3D]/95 backdrop-blur-lg border border-[#C99E67]/30 rounded-2xl shadow-2xl py-2 overflow-hidden">
                          {item.children!.map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => {
                                setOpenDropdownId(null);
                                onNavigate(sub.targetPage, {
                                  category: sub.targetCategory,
                                  slug: sub.targetSlug,
                                });
                              }}
                              className="w-full text-right px-4 py-2.5 text-sm text-white/90 hover:bg-[#C99E67]/20 hover:text-[#E5C185] transition-colors cursor-pointer"
                            >
                              {sub.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    onNavigate(item.targetPage, {
                      category: item.targetCategory,
                      slug: item.targetSlug,
                    })
                  }
                  className={navLinkClass(active)}
                >
                  {contentKey ? (
                    <EditableText
                      contentKey={contentKey}
                      value={displayLabel}
                      editMode={editMode}
                      onSave={onSaveContent}
                      elementId={`el:${contentKey}`}
                      hidden={isElementHidden(appearance, `el:${contentKey}`)}
                      onToggleHide={onToggleHideElement}
                    />
                  ) : (
                    <span>{displayLabel}</span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Zone 2 (Center): Brand Logo */}
        {(!isElementHidden(appearance, 'el:header.logo') || editMode) && (
          <div
            className={`relative shrink-0 flex items-center justify-center justify-self-center gap-1 ${
              isElementHidden(appearance, 'el:header.logo') ? 'opacity-40' : ''
            }`}
          >
            <BrandLogo
              title={content['brand.title']}
              subtitle={content['brand.subtitle']}
              size="header"
              onClick={() => onNavigate('home')}
            />
            {editMode && onToggleHideElement && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleHideElement('el:header.logo', !isElementHidden(appearance, 'el:header.logo'));
                }}
                title={isElementHidden(appearance, 'el:header.logo') ? 'بازگردانی لوگو' : 'حذف لوگو'}
                className="w-5 h-5 rounded-full bg-[#C99E67] text-[#0A1830] text-[10px] font-bold flex items-center justify-center cursor-pointer shrink-0"
              >
                {isElementHidden(appearance, 'el:header.logo') ? '↺' : '×'}
              </button>
            )}
          </div>
        )}
        {isElementHidden(appearance, 'el:header.logo') && !editMode && <div />}

        {/* Zone 3 (RTL Left): Action Icons (white by default, Sham Gallery gold #E5C185 on hover) */}
        <div className="flex items-center justify-end gap-0.5 sm:gap-2.5 md:flex-1">
          {(!isElementHidden(appearance, 'el:header.searchBtn') || editMode) && (
            <div className={`relative hidden sm:inline-flex items-center ${isElementHidden(appearance, 'el:header.searchBtn') ? 'opacity-40' : ''}`}>
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="جستجوی محصولات"
                className="inline-flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-full text-white hover:text-[#E5C185] hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Search className="w-[17px] h-[17px] sm:w-5 sm:h-5" />
              </button>
              {editMode && onToggleHideElement && (
                <button
                  type="button"
                  onClick={() =>
                    onToggleHideElement('el:header.searchBtn', !isElementHidden(appearance, 'el:header.searchBtn'))
                  }
                  className="-mr-2 w-4 h-4 rounded-full bg-[#C99E67] text-[#0A1830] text-[9px] font-bold flex items-center justify-center cursor-pointer"
                >
                  {isElementHidden(appearance, 'el:header.searchBtn') ? '↺' : '×'}
                </button>
              )}
            </div>
          )}

          {(!isElementHidden(appearance, 'el:header.accountBtn') || editMode) && (
            <div className={`relative hidden sm:inline-flex items-center ${isElementHidden(appearance, 'el:header.accountBtn') ? 'opacity-40' : ''}`}>
              <button
                type="button"
                onClick={() => onNavigate('account')}
                aria-label="پنل کاربری"
                className={`inline-flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-full transition-colors cursor-pointer ${
                  currentPage === 'account'
                    ? 'text-[#E5C185] bg-white/12 ring-1 ring-[#E5C185]/45'
                    : 'text-white hover:text-[#E5C185] hover:bg-white/10'
                }`}
              >
                <User className="w-[17px] h-[17px] sm:w-5 sm:h-5" />
              </button>
              {editMode && onToggleHideElement && (
                <button
                  type="button"
                  onClick={() =>
                    onToggleHideElement('el:header.accountBtn', !isElementHidden(appearance, 'el:header.accountBtn'))
                  }
                  className="-mr-2 w-4 h-4 rounded-full bg-[#C99E67] text-[#0A1830] text-[9px] font-bold flex items-center justify-center cursor-pointer"
                >
                  {isElementHidden(appearance, 'el:header.accountBtn') ? '↺' : '×'}
                </button>
              )}
            </div>
          )}

          {(!isElementHidden(appearance, 'el:header.wishlistBtn') || editMode) && (
            <div className={`relative hidden sm:inline-flex items-center ${isElementHidden(appearance, 'el:header.wishlistBtn') ? 'opacity-40' : ''}`}>
              <button
                type="button"
                onClick={() => onNavigate('wishlist')}
                aria-label="علاقه‌مندی‌ها"
                className={`relative inline-flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-full transition-colors cursor-pointer ${
                  currentPage === 'wishlist'
                    ? 'text-[#E5C185] bg-white/12 ring-1 ring-[#E5C185]/45'
                    : 'text-white hover:text-[#E5C185] hover:bg-white/10'
                }`}
              >
                <Heart className="w-[17px] h-[17px] sm:w-5 sm:h-5" />
                {wishlistCount > 0 && (
                  <span className="absolute -top-0.5 -left-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#C99E67] text-[#0A1830] text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {toPersianDigits(wishlistCount)}
                  </span>
                )}
              </button>
              {editMode && onToggleHideElement && (
                <button
                  type="button"
                  onClick={() =>
                    onToggleHideElement('el:header.wishlistBtn', !isElementHidden(appearance, 'el:header.wishlistBtn'))
                  }
                  className="-mr-2 w-4 h-4 rounded-full bg-[#C99E67] text-[#0A1830] text-[9px] font-bold flex items-center justify-center cursor-pointer"
                >
                  {isElementHidden(appearance, 'el:header.wishlistBtn') ? '↺' : '×'}
                </button>
              )}
            </div>
          )}

          {(!isElementHidden(appearance, 'el:header.cartBtn') || editMode) && (
            <div className={`relative inline-flex items-center ${isElementHidden(appearance, 'el:header.cartBtn') ? 'opacity-40' : ''}`}>
              <button
                type="button"
                onClick={() => onNavigate('cart')}
                aria-label="سبد خرید"
                className={`relative inline-flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-full transition-colors cursor-pointer ${
                  currentPage === 'cart' || currentPage === 'checkout'
                    ? 'text-[#E5C185] bg-white/12 ring-1 ring-[#E5C185]/45'
                    : 'text-white hover:text-[#E5C185] hover:bg-white/10'
                }`}
              >
                <ShoppingBag className="w-[17px] h-[17px] sm:w-5 sm:h-5" />
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 -left-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#E2C391] text-[#0A1830] text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {toPersianDigits(cartCount)}
                  </span>
                )}
              </button>
              {editMode && onToggleHideElement && (
                <button
                  type="button"
                  onClick={() =>
                    onToggleHideElement('el:header.cartBtn', !isElementHidden(appearance, 'el:header.cartBtn'))
                  }
                  className="-mr-2 w-4 h-4 rounded-full bg-[#C99E67] text-[#0A1830] text-[9px] font-bold flex items-center justify-center cursor-pointer"
                >
                  {isElementHidden(appearance, 'el:header.cartBtn') ? '↺' : '×'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export const Header = React.memo(HeaderComponent);
