import React from 'react';
import { Lock, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import type {
  CategoryKey,
  CmsPage,
  EditableContentMap,
  MenuGroup,
  PageId,
  Product,
  ScheduledBanner,
  SiteAppearanceConfig,
} from '../types/store';
import { BrandLogo } from './BrandLogo';
import { CustomBlocksRenderer } from './CustomBlocksRenderer';
import { EditableText } from './EditableText';

interface FooterProps {
  content: EditableContentMap;
  appearance: SiteAppearanceConfig;
  menus?: MenuGroup[];
  cmsPages?: CmsPage[];
  scheduledBanners?: ScheduledBanner[];
  products?: Product[];
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  onSelectSection?: (sectionId: string) => void;
  onNavigate: (
    page: PageId,
    options?: { category?: CategoryKey | 'all'; productId?: string; slug?: string }
  ) => void;
}

export const Footer: React.FC<FooterProps> = ({
  content,
  appearance,
  menus = [],
  cmsPages = [],
  scheduledBanners = [],
  products = [],
  editMode,
  onSaveContent,
  onSelectSection,
  onNavigate,
}) => {
  const footerLinksMenu = menus.find((m) => m.location === 'footer-links');
  const quickLinks =
    footerLinksMenu && footerLinksMenu.items.length > 0
      ? footerLinksMenu.items
      : [
          { id: 'f-home', label: content['nav.home'], targetPage: 'home' as PageId },
          { id: 'f-shop', label: content['nav.products'], targetPage: 'shop' as PageId },
          { id: 'f-about', label: content['nav.about'], targetPage: 'about' as PageId },
          { id: 'f-contact', label: content['nav.contact'], targetPage: 'contact' as PageId },
        ];

  const publishedPages = cmsPages.filter((p) => p.status === 'published').slice(0, 3);

  const footerStyleOverride = appearance.sectionStyles?.footer;

  return (
    <>
      <CustomBlocksRenderer
        blocks={appearance.customBlocks}
        visualSections={appearance.visualSectionsPublished}
        scheduledBanners={scheduledBanners}
        products={products}
        placement="footer-before"
        editMode={editMode}
        onSelectBlock={onSelectSection ? () => onSelectSection('custom-blocks') : undefined}
        onNavigate={(p, opts) => onNavigate(p, opts)}
      />
      <footer
        style={{
          backgroundColor: footerStyleOverride?.bgColor || appearance.footerBgColor || '#0A1830',
          color: footerStyleOverride?.textColor || undefined,
          paddingTop: footerStyleOverride?.paddingY ? `${footerStyleOverride.paddingY}px` : undefined,
          paddingBottom: footerStyleOverride?.paddingY ? `${footerStyleOverride.paddingY}px` : undefined,
        }}
        className={`relative text-white/90 border-t border-[#C99E67]/25 mt-16 ${
          editMode ? 'outline-1 outline-dashed outline-[#C99E67]/50' : ''
        }`}
      >
        {editMode && onSelectSection && (
          <button
            type="button"
            onClick={() => onSelectSection('footer')}
            className="absolute top-3 left-4 z-20 px-3 py-1 rounded-full bg-[#C99E67] text-[#0A1830] text-xs font-bold shadow cursor-pointer"
          >
            ✎ ویرایش فوتر و اینماد
          </button>
        )}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div
            className={`grid grid-cols-1 md:grid-cols-2 ${
              appearance.footerStyle === 'compact' ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
            } gap-8`}
          >
            {/* Brand Summary */}
            <div className="space-y-4">
              <BrandLogo
                title={content['brand.title']}
                subtitle={content['brand.subtitle']}
                size="header"
                onClick={() => onNavigate('home')}
              />
              <p className="text-sm text-white/75 leading-relaxed">
                <EditableText
                  contentKey="footer.tagline"
                  value={content['footer.tagline']}
                  editMode={editMode}
                  onSave={onSaveContent}
                  multiline
                />
              </p>
            </div>

            {/* Quick Links */}
            <div>
              <h3 className="text-sm font-bold text-[#F5DFB5] mb-4">
                <EditableText
                  contentKey="footer.quickLinksTitle"
                  value={content['footer.quickLinksTitle'] || 'دسترسی سریع'}
                  editMode={editMode}
                  onSave={onSaveContent}
                />
              </h3>
              <ul className="space-y-2.5 text-sm">
                {quickLinks.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(item.targetPage, {
                          category: item.targetCategory,
                          slug: item.targetSlug,
                        })
                      }
                      className="text-white/75 hover:text-[#F5DFB5] transition-colors cursor-pointer"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
                {publishedPages.map((pg) => (
                  <li key={pg.id}>
                    <button
                      type="button"
                      onClick={() => onNavigate('cms', { slug: pg.slug })}
                      className="text-white/75 hover:text-[#F5DFB5] transition-colors cursor-pointer"
                    >
                      {pg.title}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Customer Services */}
            {appearance.footerStyle !== 'compact' && (
              <div>
                <h3 className="text-sm font-bold text-[#F5DFB5] mb-4">
                  <EditableText
                    contentKey="footer.servicesTitle"
                    value={content['footer.servicesTitle'] || 'خدمات مشتریان'}
                    editMode={editMode}
                    onSave={onSaveContent}
                  />
                </h3>
                <ul className="space-y-2.5 text-sm">
                  <li>
                    <button
                      type="button"
                      onClick={() => onNavigate('account')}
                      className="text-white/75 hover:text-[#F5DFB5] transition-colors cursor-pointer"
                    >
                      پنل کاربری و پیگیری سفارش
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onNavigate('wishlist')}
                      className="text-white/75 hover:text-[#F5DFB5] transition-colors cursor-pointer"
                    >
                      لیست علاقه‌مندی‌ها
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onNavigate('cart')}
                      className="text-white/75 hover:text-[#F5DFB5] transition-colors cursor-pointer"
                    >
                      سبد خرید و تسویه حساب
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onNavigate('shop', { category: 'women' })}
                      className="text-white/75 hover:text-[#F5DFB5] transition-colors cursor-pointer"
                    >
                      کالکشن ویژه زنانه
                    </button>
                  </li>
                  <li className="pt-1 border-t border-white/10">
                    <a
                      href={editMode ? '/admin.html?liveEdit=1&previewView=login' : '/admin.html'}
                      onClick={() => {
                        if (editMode && onSelectSection) {
                          onSelectSection('admin-login');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 text-xs text-[#E2C391]/85 hover:text-[#F5DFB5] transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>ورود مدیران (پرتال مستقل)</span>
                    </a>
                  </li>
                </ul>
              </div>
            )}

            {/* Contact Info */}
            <div className="space-y-3 text-sm text-white/80">
              <h3 className="text-sm font-bold text-[#F5DFB5] mb-4">
                <EditableText
                  contentKey="footer.contactTitle"
                  value={content['footer.contactTitle'] || 'ارتباط با گالری شَـم'}
                  editMode={editMode}
                  onSave={onSaveContent}
                />
              </h3>
              <p className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#E2C391] shrink-0" />
                <span dir="ltr">
                  <EditableText
                    contentKey="footer.phone"
                    value={content['footer.phone'] || '۰۹۱۲ ۱۲۳ ۴۵۶۷'}
                    editMode={editMode}
                    onSave={onSaveContent}
                  />
                </span>
              </p>
              <p className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#E2C391] shrink-0" />
                <span>
                  <EditableText
                    contentKey="footer.email"
                    value={content['footer.email'] || 'info@shamgallery.com'}
                    editMode={editMode}
                    onSave={onSaveContent}
                  />
                </span>
              </p>
              <p className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#E2C391] shrink-0 mt-0.5" />
                <span>
                  <EditableText
                    contentKey="footer.address"
                    value={content['footer.address'] || 'تهران، خیابان فرشته، گالری شَـم'}
                    editMode={editMode}
                    onSave={onSaveContent}
                  />
                </span>
              </p>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-5 text-xs text-white/65">
            <p className="text-center sm:text-right">
              <EditableText
                contentKey="footer.copyright"
                value={content['footer.copyright']}
                editMode={editMode}
                onSave={onSaveContent}
              />
            </p>

            {/* Enamad Trust Seal Section */}
            {appearance.showEnamadBadge !== false && (
              <div
                aria-label="نماد اعتماد الکترونیکی (اینماد)"
                className="shrink-0 flex items-center gap-3"
              >
                {(() => {
                  const badgeContent = appearance.enamadImageUrl?.trim() ? (
                    <div className="bg-white/95 rounded-2xl p-2 border border-[#C99E67]/45 shadow-lg w-[92px] h-[100px] flex items-center justify-center overflow-hidden">
                      <img
                        src={appearance.enamadImageUrl}
                        alt="نماد اعتماد الکترونیکی (اینماد)"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="bg-[#FAF5EC] text-[#142542] rounded-2xl px-3.5 py-2.5 border border-[#C99E67]/50 shadow-lg min-w-[104px] flex flex-col items-center justify-center gap-1 text-center">
                      <ShieldCheck className="w-7 h-7 text-[#1B4F91]" aria-hidden="true" />
                      <span className="text-[11px] font-extrabold text-[#142542] leading-tight">
                        اینماد
                      </span>
                      <span className="text-[9px] text-[#526583] leading-tight">
                        نماد اعتماد الکترونیکی
                      </span>
                    </div>
                  );

                  if (appearance.enamadLinkUrl?.trim()) {
                    return (
                      <a
                        href={appearance.enamadLinkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        referrerPolicy="origin"
                        aria-label="مشاهده تاییدیه اینماد"
                        className="inline-block hover:scale-[1.03] transition-transform"
                      >
                        {badgeContent}
                      </a>
                    );
                  }
                  return badgeContent;
                })()}
              </div>
            )}
          </div>
        </div>
      </footer>
    </>
  );
};
