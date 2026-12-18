import React from 'react';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import type { EditableContentMap, PageId, Product, SiteAppearanceConfig } from '../types/store';
import { formatToman, isElementHidden, isProductAvailable } from '../utils/storeLogic';
import { EditableText } from '../components/EditableText';
import { HeroWaveHeader } from '../components/HeroWaveHeader';
import { ProductImage } from '../components/ProductMedia';

interface WishlistPageProps {
  products: Product[];
  wishlistIds: string[];
  editMode: boolean;
  content: EditableContentMap;
  appearance?: SiteAppearanceConfig;
  onSaveContent: (key: string, val: string) => void;
  onToggleHideElement?: (elementId: string, hide: boolean) => void;
  onSelectSection?: (sectionId: string) => void;
  onNavigate: (page: PageId, options?: { productId?: string }) => void;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product) => void;
}

export const WishlistPage: React.FC<WishlistPageProps> = ({
  products,
  wishlistIds,
  editMode,
  content,
  appearance,
  onSaveContent,
  onToggleHideElement,
  onSelectSection,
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
        title={content['wishlist.title'] || 'لیست علاقه‌مندی‌ها'}
        subtitle={content['wishlist.subtitle'] || 'محصولات برگزیده شما برای خرید بعدی'}
        titleContentKey="wishlist.title"
        subtitleContentKey="wishlist.subtitle"
        appearance={appearance}
        sectionId="wishlist"
        editMode={editMode}
        onSaveContent={onSaveContent}
        onToggleHideElement={onToggleHideElement}
        onSelectSection={onSelectSection}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        {wishedProducts.length === 0 ? (
          <div className="silk-card rounded-3xl p-12 text-center space-y-4">
            <Heart className="w-12 h-12 mx-auto text-[#C99E67]" />
            <h2 className="text-xl font-bold text-[#142542]">
              <EditableText
                contentKey="wishlist.emptyTitle"
                value={content['wishlist.emptyTitle'] || 'لیست علاقه‌مندی‌های شما خالی است'}
                editMode={editMode}
                onSave={onSaveContent}
                elementId="el:wishlist.emptyTitle"
                hidden={isElementHidden(appearance, 'el:wishlist.emptyTitle')}
                onToggleHide={onToggleHideElement}
              />
            </h2>
            <p className="text-sm text-[#526583]">
              <EditableText
                contentKey="wishlist.emptyBody"
                value={
                  content['wishlist.emptyBody'] ||
                  'با کلیک روی آیکون قلب در صفحه محصولات، آیتم‌های مورد علاقه خود را اینجا ذخیره کنید.'
                }
                editMode={editMode}
                onSave={onSaveContent}
                multiline
                elementId="el:wishlist.emptyBody"
                hidden={isElementHidden(appearance, 'el:wishlist.emptyBody')}
                onToggleHide={onToggleHideElement}
              />
            </p>
            <button
              type="button"
              onClick={() => {
                const link = appearance?.sectionLinks?.wishlistEmptyBtn;
                if (link?.customUrl && (link.customUrl.startsWith('/') || /^https?:\/\//i.test(link.customUrl))) {
                  window.location.assign(link.customUrl);
                  return;
                }
                onNavigate(link?.targetPage || 'shop');
              }}
              className="px-7 py-3 rounded-full gold-gradient-btn text-sm font-bold cursor-pointer"
            >
              <EditableText
                contentKey="wishlist.emptyBtn"
                value={content['wishlist.emptyBtn'] || 'کاوش در فروشگاه'}
                editMode={editMode}
                onSave={onSaveContent}
                elementId="el:wishlist.emptyBtn"
                hidden={isElementHidden(appearance, 'el:wishlist.emptyBtn')}
                onToggleHide={onToggleHideElement}
              />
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
                      <span>
                        {available
                          ? content['wishlist.addToCartBtn'] || 'انتقال به سبد خرید'
                          : 'ناموجود'}
                      </span>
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
