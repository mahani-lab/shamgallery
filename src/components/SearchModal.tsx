import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Search, ShoppingBag, X } from 'lucide-react';
import { Product } from '../types/store';
import {
  formatToman,
  isProductAvailable,
  searchProducts,
  toPersianDigits,
} from '../utils/storeLogic';
import { ProductImage } from './ProductMedia';

interface SearchModalProps {
  open: boolean;
  products: Product[];
  onClose: () => void;
  onSelectProduct: (productId: string) => void;
  onQuickAddToCart: (product: Product) => void;
}

const POPULAR_TERMS = ['کت', 'شومیز', 'کیف', 'کتانی', 'بارانی', 'بافت', 'سرمه‌ای'];

export const SearchModal: React.FC<SearchModalProps> = ({
  open,
  products,
  onClose,
  onSelectProduct,
  onQuickAddToCart,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const activeProducts = products.filter((p) => p.publishStatus !== 'draft');
  const results = searchProducts(activeProducts, query);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4"
      role="dialog"
      aria-modal="true"
      aria-label="جستجوی محصولات"
    >
      <div
        className="fixed inset-0 bg-[#071226]/75 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-3xl bg-[#FAF5EC] rounded-3xl border border-[#C99E67]/35 shadow-2xl overflow-hidden">
        {/* Search Input Header */}
        <div className="bg-[#0A1830] px-5 py-4 flex items-center gap-3">
          <Search className="w-5 h-5 text-[#E2C391] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="نام محصول، دسته‌بندی یا رنگ را جستجو کنید (مثلاً: کت، کیف، کتانی)..."
            aria-label="عبارت جستجو"
            className="w-full bg-transparent text-white placeholder:text-white/55 text-sm sm:text-base focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="پاک کردن جستجو"
              className="text-xs text-[#E2C391] hover:text-white px-2 py-1 cursor-pointer"
            >
              پاک کردن
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن جستجو"
            className="w-9 h-9 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Popular Search Terms */}
        <div className="px-5 py-3 bg-[#F3EBD9] border-b border-[#C99E67]/20 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#526583]">جستجوهای محبوب:</span>
          {POPULAR_TERMS.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => setQuery(term)}
              className={`px-3 py-1 rounded-full text-xs transition-colors cursor-pointer ${
                query.trim() === term
                  ? 'bg-[#142542] text-white'
                  : 'bg-white text-[#142542] border border-[#C99E67]/30 hover:border-[#C99E67]'
              }`}
            >
              {term}
            </button>
          ))}
        </div>

        {/* Dynamic Live Results */}
        <div className="p-5 max-h-[62vh] overflow-y-auto">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-[#526583]">
              {query.trim()
                ? `${toPersianDigits(results.length)} نتیجه برای «${query}» یافت شد`
                : `${toPersianDigits(results.length)} محصول منتخب در فروشگاه`}
            </p>
          </div>

          {results.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-base font-semibold text-[#142542]">
                محصولی مطابق با «{query}» پیدا نشد
              </p>
              <p className="text-sm text-[#526583] mt-1">
                لطفاً کلمه دیگری مانند «کت»، «شومیز»، «کیف» یا «کتانی» را امتحان کنید.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {results.map((product) => {
                const available = isProductAvailable(product);
                return (
                  <div
                    key={product.id}
                    className="flex items-center gap-3 p-2.5 rounded-2xl bg-white border border-[#C99E67]/20 hover:border-[#C99E67] transition-all"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProduct(product.id);
                        onClose();
                      }}
                      className="w-20 h-20 rounded-xl overflow-hidden shrink-0 cursor-pointer"
                    >
                      <ProductImage product={product} />
                    </button>
                    <div className="flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProduct(product.id);
                          onClose();
                        }}
                        className="text-right block w-full cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-bold text-[#142542] truncate hover:text-[#A87D47]">
                            {product.name}
                          </h3>
                          {!available && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold shrink-0">
                              ناموجود
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#64748B] truncate mt-0.5">
                          {product.categoryLabel}
                          {product.colors?.[0]?.label ? ` · ${product.colors[0].label}` : ''}
                        </p>
                        <p className="text-sm font-bold text-[#142542] mt-1 tabular-nums">
                          {formatToman(product.price)}
                        </p>
                      </button>
                    </div>
                    <div className="flex flex-col gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onQuickAddToCart(product)}
                        disabled={!available}
                        aria-label={`افزودن ${product.name} به سبد خرید`}
                        className="p-2 rounded-xl gold-gradient-btn disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProduct(product.id);
                          onClose();
                        }}
                        aria-label={`مشاهده ${product.name}`}
                        className="p-2 rounded-xl bg-[#F4ECE0] text-[#142542] hover:bg-[#E7D8C1] cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
