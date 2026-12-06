import React from 'react';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { EditableContentMap, PageId, Product } from '../types/store';
import { formatToman, isProductAvailable } from '../utils/storeLogic';
import { HeroWaveHeader } from '../components/HeroWaveHeader';
import { ProductImage } from '../components/ProductMedia';

interface WishlistPageProps {
  products: Product[];
  wishlistIds: string[];
  editMode: boolean;
  content: EditableContentMap;
  onSaveContent: (key: string, val: string) => void;
  onNavigate: (page: PageId, options?: { productId?: string }) => void;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product) => void;
}

export const WishlistPage: React.FC<WishlistPageProps> = ({
  products,
  wishlistIds,
  editMode,
  onSaveContent,
  onNavigate,
  onToggleWishlist,
  onAddToCart,
}) => {
  const wishedProducts = products.filter(
    (p) => wishlistIds.includes(p.id) && p.publishStatus !== 'draft'
  );

  return (
    <div>
      <HeroWaveHeader
        title="لیست علاقه‌مندی‌ها"
        subtitle="محصولات برگزیده شما برای خرید بعدی"
        editMode={editMode}
        onSaveContent={onSaveContent}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        {wishedProducts.length === 0 ? (
          <div className="silk-card rounded-3xl p-12 text-center space-y-4">
            <Heart className="w-12 h-12 mx-auto text-[#C99E67]" />
            <h2 className="text-xl font-bold text-[#142542]">لیست علاقه‌مندی‌های شما خالی است</h2>
            <p className="text-sm text-[#526583]">
              با کلیک روی آیکون قلب در صفحه محصولات، آیتم‌های مورد علاقه خود را اینجا ذخیره کنید.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('shop')}
              className="px-7 py-3 rounded-full gold-gradient-btn text-sm font-bold cursor-pointer"
            >
              کاوش در فروشگاه
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {wishedProducts.map((product) => {
              const available = isProductAvailable(product);
              return (
                <article key={product.id} className="silk-card rounded-3xl overflow-hidden flex flex-col justify-between">
                  <div className="relative aspect-[4/3.6]">
                    <button
                      type="button"
                      onClick={() => onNavigate('product', { productId: product.id })}
                      className="w-full h-full block cursor-pointer"
                    >
                      <ProductImage product={product} />
                    </button>
                    {!available && (
                      <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-xs font-bold">
                        ناموجود
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(product.id)}
                      aria-label={`حذف ${product.name}`}
                      className="absolute top-3 left-3 w-8 h-8 rounded-full bg-white/90 text-rose-600 flex items-center justify-center shadow cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 text-center space-y-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('product', { productId: product.id })}
                      className="text-base font-bold text-[#142542] hover:text-[#A87D47] cursor-pointer"
                    >
                      {product.name}
                    </button>
                    <p className="text-sm font-bold text-[#A87D47] tabular-nums">
                      {formatToman(product.price)}
                    </p>
                    <button
                      type="button"
                      disabled={!available}
                      onClick={() => onAddToCart(product)}
                      className="w-full py-2.5 rounded-2xl gold-gradient-btn text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>{available ? 'افزودن به سبد خرید' : 'ناموجود'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
