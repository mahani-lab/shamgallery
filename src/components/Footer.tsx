import React from 'react';
import { Lock, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import type {
  CategoryKey,
  CmsPage,
  DeviceViewportKey,
  EditableContentMap,
  MenuGroup,
  PageId,
  Product,
  ScheduledBanner,
  SiteAppearanceConfig,
} from '../types/store';
import { isElementHidden } from '../utils/storeLogic';
import { BrandLogo } from './BrandLogo';
import { CustomBlocksRenderer } from './CustomBlocksRenderer';
import { EditableText } from './EditableText';

interface FooterProps {
  currentPage?: PageId;
  content: EditableContentMap;
  appearance: SiteAppearanceConfig;
  menus?: MenuGroup[];
  cmsPages?: CmsPage[];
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
}

const FooterComponent: React.FC<FooterProps> = ({
  currentPage,
  content,
  appearance,
  menus = [],
  cmsPages = [],
  scheduledBanners = [],
  products = [],
  previewViewport = 'desktop',
  selectedLiveElementId = null,
  editMode,
  onSaveContent,
  onToggleHideElement,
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
          { id: 'f-blog', label: content['nav.blog'] || 'مجله و وبلاگ', targetPage: 'blog' as PageId },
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
        currentPage={currentPage}
        previewViewport={previewViewport}
        selectedLiveElementId={selectedLiveElementId}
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
            {(!isElementHidden(appearance, 'el:footer.brandCol') || editMode) && (
              <div
                className={`relative space-y-4 ${
                  isElementHidden(appearance, 'el:footer.brandCol') ? 'opacity-40 outline-1 outline-dashed outline-rose-400 rounded-2xl p-2' : ''
                }`}
              >
                {editMode && onToggleHideElement && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleHideElement('el:footer.brandCol', !isElementHidden(appearance, 'el:footer.brandCol'))
                    }
                    className="px-2 py-0.5 rounded bg-[#C99E67] text-[#0A1830] text-[10px] font-bold cursor-pointer"
                  >
                    {isElementHidden(appearance, 'el:footer.brandCol') ? '↺ بازگردانی ستون' : '× حذف ستون'}
                  </button>
                )}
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
                    elementId="el:footer.tagline"
                    hidden={isElementHidden(appearance, 'el:footer.tagline')}
                    onToggleHide={onToggleHideElement}
                  />
                </p>
              </div>
            )}

            {/* Quick Links */}
            {(!isElementHidden(appearance, 'el:footer.quickLinksCol') || editMode) && (
              <div
                className={`relative ${
                  isElementHidden(appearance, 'el:footer.quickLinksCol') ? 'opacity-40 outline-1 outline-dashed outline-rose-400 rounded-2xl p-2' : ''
                }`}
              >
                {editMode && onToggleHideElement && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleHideElement('el:footer.quickLinksCol', !isElementHidden(appearance, 'el:footer.quickLinksCol'))
                    }
                    className="mb-2 px-2 py-0.5 rounded bg-[#C99E67] text-[#0A1830] text-[10px] font-bold cursor-pointer"
                  >
                    {isElementHidden(appearance, 'el:footer.quickLinksCol') ? '↺ بازگردانی ستون' : '× حذف ستون'}
                  </button>
                )}
                <h3 className="text-sm font-bold text-[#F5DFB5] mb-4">
                  <EditableText
                    contentKey="footer.quickLinksTitle"
                    value={content['footer.quickLinksTitle'] || 'دسترسی سریع'}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:footer.quickLinksTitle"
                    hidden={isElementHidden(appearance, 'el:footer.quickLinksTitle')}
                    onToggleHide={onToggleHideElement}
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
            )}

            {/* Customer Services */}
            {appearance.footerStyle !== 'compact' && (!isElementHidden(appearance, 'el:footer.servicesCol') || editMode) && (
              <div
                className={`relative ${
                  isElementHidden(appearance, 'el:footer.servicesCol') ? 'opacity-40 outline-1 outline-dashed outline-rose-400 rounded-2xl p-2' : ''
                }`}
              >
                {editMode && onToggleHideElement && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleHideElement('el:footer.servicesCol', !isElementHidden(appearance, 'el:footer.servicesCol'))
                    }
                    className="mb-2 px-2 py-0.5 rounded bg-[#C99E67] text-[#0A1830] text-[10px] font-bold cursor-pointer"
                  >
                    {isElementHidden(appearance, 'el:footer.servicesCol') ? '↺ بازگردانی ستون' : '× حذف ستون'}
                  </button>
                )}
                <h3 className="text-sm font-bold text-[#F5DFB5] mb-4">
                  <EditableText
                    contentKey="footer.servicesTitle"
                    value={content['footer.servicesTitle'] || 'خدمات مشتریان'}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:footer.servicesTitle"
                    hidden={isElementHidden(appearance, 'el:footer.servicesTitle')}
                    onToggleHide={onToggleHideElement}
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
            {(!isElementHidden(appearance, 'el:footer.contactCol') || editMode) && (
              <div
                className={`relative space-y-3 text-sm text-white/80 ${
                  isElementHidden(appearance, 'el:footer.contactCol') ? 'opacity-40 outline-1 outline-dashed outline-rose-400 rounded-2xl p-2' : ''
                }`}
              >
                {editMode && onToggleHideElement && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleHideElement('el:footer.contactCol', !isElementHidden(appearance, 'el:footer.contactCol'))
                    }
                    className="px-2 py-0.5 rounded bg-[#C99E67] text-[#0A1830] text-[10px] font-bold cursor-pointer"
                  >
                    {isElementHidden(appearance, 'el:footer.contactCol') ? '↺ بازگردانی ستون' : '× حذف ستون'}
                  </button>
                )}
                <h3 className="text-sm font-bold text-[#F5DFB5] mb-4">
                  <EditableText
                    contentKey="footer.contactTitle"
                    value={content['footer.contactTitle'] || 'ارتباط با گالری شَـم'}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:footer.contactTitle"
                    hidden={isElementHidden(appearance, 'el:footer.contactTitle')}
                    onToggleHide={onToggleHideElement}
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
                      elementId="el:footer.phone"
                      hidden={isElementHidden(appearance, 'el:footer.phone')}
                      onToggleHide={onToggleHideElement}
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
                      elementId="el:footer.email"
                      hidden={isElementHidden(appearance, 'el:footer.email')}
                      onToggleHide={onToggleHideElement}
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
                      elementId="el:footer.address"
                      hidden={isElementHidden(appearance, 'el:footer.address')}
                      onToggleHide={onToggleHideElement}
                    />
                  </span>
                </p>
              </div>
            )}
          </div>

          <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-5 text-xs text-white/65">
            <p className="text-center sm:text-right">
              <EditableText
                contentKey="footer.copyright"
                value={content['footer.copyright']}
                editMode={editMode}
                onSave={onSaveContent}
                elementId="el:footer.copyright"
                hidden={isElementHidden(appearance, 'el:footer.copyright')}
                onToggleHide={onToggleHideElement}
              />
            </p>

            {/* Enamad & ZarinPal Trust Seals Section */}
            <div className="shrink-0 flex flex-wrap items-center gap-3">
              {appearance.zarinpalSealEnabled && (
                <div
                  aria-label="پرداخت امن زرین‌پال"
                  data-testid="footer-zarinpal-seal"
                  className="bg-[#FAF5EC] text-[#142542] rounded-2xl px-3.5 py-2.5 border border-[#C99E67]/50 shadow-lg min-w-[104px] flex flex-col items-center justify-center gap-1 text-center"
                >
                  <ShieldCheck className="w-7 h-7 text-[#A87D47]" aria-hidden="true" />
                  <span className="text-[11px] font-extrabold text-[#142542] leading-tight">
                    زرین‌پال
                  </span>
                  <span className="text-[9px] text-[#526583] leading-tight">
                    پرداخت امن شاپرک
                  </span>
                </div>
              )}

              {appearance.showEnamadBadge !== false && (!isElementHidden(appearance, 'el:footer.enamadBadge') || editMode) && (
                <div
                  aria-label="نماد اعتماد الکترونیکی (اینماد)"
                  className={`relative shrink-0 flex items-center gap-3 ${
                    isElementHidden(appearance, 'el:footer.enamadBadge') ? 'opacity-40 outline-1 outline-dashed outline-rose-400 rounded-2xl p-1' : ''
                  }`}
                >
                  {editMode && onToggleHideElement && (
                    <button
                      type="button"
                      onClick={() =>
                        onToggleHideElement('el:footer.enamadBadge', !isElementHidden(appearance, 'el:footer.enamadBadge'))
                      }
                      className="px-2 py-0.5 rounded bg-[#C99E67] text-[#0A1830] text-[10px] font-bold cursor-pointer"
                    >
                      {isElementHidden(appearance, 'el:footer.enamadBadge') ? '↺' : '×'}
                    </button>
                  )}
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
        </div>
      </footer>
    </>
  );
};

export const Footer = React.memo(FooterComponent);
