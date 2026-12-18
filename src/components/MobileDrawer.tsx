import React, { useEffect } from 'react';
import { ChevronLeft, Heart, Search, ShoppingBag, User, X } from 'lucide-react';
import type { CategoryKey, CategoryRecord, EditableContentMap, MenuGroup, PageId } from '../types/store';
import { toPersianDigits } from '../utils/storeLogic';
import { BrandLogo } from './BrandLogo';

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  currentPage: PageId;
  cartCount?: number;
  wishlistCount?: number;
  content: EditableContentMap;
  menus?: MenuGroup[];
  categories?: CategoryRecord[];
  onNavigate: (page: PageId, options?: { category?: CategoryKey | 'all'; slug?: string }) => void;
  onOpenSearch: () => void;
}

export const MobileDrawer: React.FC<MobileDrawerProps> = ({
  open,
  onClose,
  currentPage,
  cartCount = 0,
  wishlistCount = 0,
  content,
  menus = [],
  categories = [],
  onNavigate,
  onOpenSearch,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const go = (page: PageId, options?: { category?: CategoryKey | 'all'; slug?: string }) => {
    onClose();
    onNavigate(page, options);
  };

  const mobileMenu = menus.find((m) => m.location === 'mobile') || menus.find((m) => m.location === 'header');
  const navItems =
    mobileMenu && mobileMenu.items.length > 0
      ? mobileMenu.items
      : [
          { id: 'home', label: content['nav.home'], targetPage: 'home' as PageId },
          { id: 'shop', label: content['nav.products'], targetPage: 'shop' as PageId, targetCategory: 'all' as const },
          { id: 'about', label: content['nav.about'], targetPage: 'about' as PageId },
          { id: 'blog', label: content['nav.blog'] || 'مجله و وبلاگ', targetPage: 'blog' as PageId },
          { id: 'contact', label: content['nav.contact'], targetPage: 'contact' as PageId },
        ];

  const rootCats = categories.filter((c) => c.active && !c.parentId).slice(0, 4);

  return (
    <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="منوی موبایل">
      <div
        className="fixed inset-0 bg-[#071226]/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-80 max-w-[85vw] h-full max-h-[100dvh] bg-[#0A1830] text-white border-l border-[#C99E67]/30 flex flex-col shadow-2xl overflow-hidden">
        <div className="grid grid-cols-[40px_1fr_40px] items-center px-4 py-4 border-b border-white/10 shrink-0">
          <span aria-hidden="true" />
          <div className="flex justify-center">
            <BrandLogo
              title={content['brand.title']}
              subtitle={content['brand.subtitle']}
              size="header"
              onClick={() => go('home')}
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن منو"
            className="w-10 h-10 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="p-4">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSearch();
              }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-white/8 border border-white/12 text-sm text-white/80 hover:border-[#C99E67]/50 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4 text-[#E2C391]" />
              <span>جستجو در محصولات شَـم گالری...</span>
            </button>
          </div>

          <nav className="px-3 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  go(item.targetPage, {
                    category: item.targetCategory,
                    slug: item.targetSlug,
                  })
                }
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  currentPage === item.targetPage
                    ? 'bg-[#C99E67]/22 text-[#F5DFB5] border border-[#C99E67]/40'
                    : 'text-white/90 hover:bg-white/8'
                }`}
              >
                <span>{item.label}</span>
                <ChevronLeft className="w-4 h-4 opacity-70" />
              </button>
            ))}
          </nav>

          <div className="px-5 pt-6 pb-4">
            <p className="text-xs font-medium text-[#E2C391]/80 mb-2.5">دسته‌بندی محصولات</p>
            <div className="grid grid-cols-2 gap-2">
              {(rootCats.length > 0
                ? rootCats.map((c) => ({ label: c.name, cat: c.slug as CategoryKey }))
                : [
                    { label: 'زنانه', cat: 'women' as const },
                    { label: 'مردانه', cat: 'men' as const },
                    { label: 'کیف و کفش', cat: 'bags-shoes' as const },
                    { label: 'اکسسوری', cat: 'accessories' as const },
                  ]
              ).map((cat) => (
                <button
                  key={cat.cat}
                  type="button"
                  onClick={() => go('shop', { category: cat.cat })}
                  className="px-3 py-2.5 rounded-xl bg-white/6 hover:bg-[#C99E67]/20 text-xs text-white/90 text-center border border-white/10 transition-colors cursor-pointer"
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-3.5 border-t border-white/10 bg-[#071226]/90 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => go('account')}
              className={`flex flex-row md:flex-col items-center justify-between md:justify-center gap-2 md:gap-1 px-4 md:px-2 py-2.5 rounded-xl text-xs transition-colors cursor-pointer ${
                currentPage === 'account'
                  ? 'bg-[#C99E67]/25 text-[#F5DFB5] border border-[#C99E67]/45'
                  : 'bg-white/6 hover:bg-white/12 text-white/90'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 md:flex-col md:gap-1">
                <User className="w-4 h-4 text-[#E2C391]" />
                <span>حساب کاربری</span>
              </span>
              <ChevronLeft className="w-3.5 h-3.5 opacity-60 md:hidden" />
            </button>
            <button
              type="button"
              onClick={() => go('wishlist')}
              className={`relative flex flex-row md:flex-col items-center justify-between md:justify-center gap-2 md:gap-1 px-4 md:px-2 py-2.5 rounded-xl text-xs transition-colors cursor-pointer ${
                currentPage === 'wishlist'
                  ? 'bg-[#C99E67]/25 text-[#F5DFB5] border border-[#C99E67]/45'
                  : 'bg-white/6 hover:bg-white/12 text-white/90'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 md:flex-col md:gap-1">
                <span className="relative inline-flex">
                  <Heart className="w-4 h-4 text-[#E2C391]" />
                  {wishlistCount > 0 && (
                    <span className="hidden md:flex absolute -top-1.5 -left-2.5 min-w-[14px] h-[14px] px-1 rounded-full bg-[#C99E67] text-[#0A1830] text-[9px] font-bold items-center justify-center tabular-nums">
                      {toPersianDigits(wishlistCount)}
                    </span>
                  )}
                </span>
                <span>علاقه‌مندی‌ها</span>
              </span>
              {wishlistCount > 0 ? (
                <span className="md:hidden min-w-[20px] h-5 px-1.5 rounded-full bg-[#C99E67] text-[#0A1830] text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                  {toPersianDigits(wishlistCount)}
                </span>
              ) : (
                <ChevronLeft className="w-3.5 h-3.5 opacity-60 md:hidden" />
              )}
            </button>
            <button
              type="button"
              onClick={() => go('cart')}
              className={`relative flex flex-row md:flex-col items-center justify-between md:justify-center gap-2 md:gap-1 px-4 md:px-2 py-2.5 rounded-xl text-xs transition-colors cursor-pointer ${
                currentPage === 'cart' || currentPage === 'checkout'
                  ? 'bg-[#C99E67]/25 text-[#F5DFB5] border border-[#C99E67]/45'
                  : 'bg-white/6 hover:bg-white/12 text-white/90'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 md:flex-col md:gap-1">
                <span className="relative inline-flex">
                  <ShoppingBag className="w-4 h-4 text-[#E2C391]" />
                  {cartCount > 0 && (
                    <span className="hidden md:flex absolute -top-1.5 -left-2.5 min-w-[14px] h-[14px] px-1 rounded-full bg-[#E2C391] text-[#0A1830] text-[9px] font-bold items-center justify-center tabular-nums">
                      {toPersianDigits(cartCount)}
                    </span>
                  )}
                </span>
                <span>سبد خرید</span>
              </span>
              {cartCount > 0 ? (
                <span className="md:hidden min-w-[20px] h-5 px-1.5 rounded-full bg-[#E2C391] text-[#0A1830] text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                  {toPersianDigits(cartCount)}
                </span>
              ) : (
                <ChevronLeft className="w-3.5 h-3.5 opacity-60 md:hidden" />
              )}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};
