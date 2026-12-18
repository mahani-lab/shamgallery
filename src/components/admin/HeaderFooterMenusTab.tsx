import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  LayoutGrid,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BlockPlacement,
  CinematicAnimationPreset,
  EditableContentMap,
  MenuGroup,
  MenuItemNode,
  PageId,
  ScheduledBanner,
  SiteAppearanceConfig,
} from '../../types/store';
import { formatIsoToJalali, getTodayIso } from '../../utils/jalali';
import {
  deleteAdminMediaFile,
  ImagePixelDimensions,
  uploadAdminMediaFile,
} from '../../utils/mediaUpload';
import { formatUploadedImageDimensionNotice } from '../../utils/storeLogic';
import { JalaliDatePicker } from '../JalaliDatePicker';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';
import {
  CINEMATIC_ANIMATION_OPTIONS,
  ImageSlotPixelGuide,
  StartupAdAndBannersPanel,
} from './BuilderResponsivePanels';

interface HeaderFooterMenusTabProps {
  authToken?: string | null;
  menus: MenuGroup[];
  content: EditableContentMap;
  appearance: SiteAppearanceConfig;
  scheduledBanners: ScheduledBanner[];
  onSaveMenus: (next: MenuGroup[], summary: string) => void;
  onSaveContentBatch: (updates: Record<string, string>, summary: string) => void;
  onUpdateAppearance: (next: SiteAppearanceConfig, summary: string) => void;
  onSaveScheduledBanners: (next: ScheduledBanner[], summary: string) => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

const TARGET_PAGES: Array<{ value: PageId; label: string }> = [
  { value: 'home', label: 'خانه' },
  { value: 'shop', label: 'محصولات' },
  { value: 'blog', label: 'مجله و وبلاگ' },
  { value: 'about', label: 'درباره ما' },
  { value: 'contact', label: 'تماس با ما' },
  { value: 'account', label: 'حساب کاربری' },
  { value: 'cart', label: 'سبد خرید' },
  { value: 'wishlist', label: 'علاقه‌مندی‌ها' },
  { value: 'cms', label: 'صفحه اختصاصی (Slug)' },
];

export const HeaderFooterMenusTab: React.FC<HeaderFooterMenusTabProps> = ({
  authToken,
  menus,
  content,
  appearance,
  scheduledBanners,
  onSaveMenus,
  onSaveContentBatch,
  onUpdateAppearance,
  onSaveScheduledBanners,
  onNotify,
}) => {
  const [selectedMenuId, setSelectedMenuId] = useState(menus[0]?.id || 'menu-header');
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemPage, setNewItemPage] = useState<PageId>('shop');
  const [newItemSlug, setNewItemSlug] = useState('');
  const [subParentId, setSubParentId] = useState<string>('');

  // Header & Footer text fields
  const [brandTitle, setBrandTitle] = useState(content['brand.title'] || 'SHĀM');
  const [brandSubtitle, setBrandSubtitle] = useState(content['brand.subtitle'] || 'GALLERY');
  const [footerTagline, setFooterTagline] = useState(content['footer.tagline'] || '');
  const [footerCopyright, setFooterCopyright] = useState(content['footer.copyright'] || '');
  const [contactPhone, setContactPhone] = useState(content['contact.phone'] || '');
  const [contactEmail, setContactEmail] = useState(content['contact.email'] || '');
  const [contactAddress, setContactAddress] = useState(content['contact.address'] || '');
  const [enamadImageUrl, setEnamadImageUrl] = useState(appearance.enamadImageUrl || '');
  const [enamadLinkUrl, setEnamadLinkUrl] = useState(appearance.enamadLinkUrl || '');

  // Scheduled Banners state
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerPlacement, setBannerPlacement] = useState<BlockPlacement>('header-top');
  const [bannerStart, setBannerStart] = useState(() => getTodayIso());
  const [bannerEnd, setBannerEnd] = useState('2027-03-20');
  const [bannerBgColor, setBannerBgColor] = useState('#142542');
  const [bannerTextColor, setBannerTextColor] = useState('#F5DFB5');
  const [bannerFontFamily, setBannerFontFamily] = useState('Vazirmatn');
  const [bannerAnimationStyle, setBannerAnimationStyle] =
    useState<CinematicAnimationPreset>('cinematic-fade');
  const [bannerIsMarquee, setBannerIsMarquee] = useState(false);
  const [bannerCtaText, setBannerCtaText] = useState('مشاهده کالکشن');
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [bannerBackdropStyle, setBannerBackdropStyle] =
    useState<NonNullable<ScheduledBanner['backdropStyle']>>('noir-gold');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [enamadDims, setEnamadDims] = useState<ImagePixelDimensions | null>(null);
  const [bannerDims, setBannerDims] = useState<ImagePixelDimensions | null>(null);

  useEffect(() => {
    setBrandTitle(content['brand.title'] || 'SHĀM');
    setBrandSubtitle(content['brand.subtitle'] || 'GALLERY');
    setFooterTagline(content['footer.tagline'] || '');
    setFooterCopyright(content['footer.copyright'] || '');
    setContactPhone(content['contact.phone'] || '');
    setContactEmail(content['contact.email'] || '');
    setContactAddress(content['contact.address'] || '');
  }, [content]);

  useEffect(() => {
    setEnamadImageUrl(appearance.enamadImageUrl || '');
    setEnamadLinkUrl(appearance.enamadLinkUrl || '');
  }, [appearance.enamadImageUrl, appearance.enamadLinkUrl]);

  const activeMenu = menus.find((m) => m.id === selectedMenuId) || menus[0];

  const notify = (msg: string, type: 'success' | 'error' = 'success') => {
    setFeedback(msg);
    onNotify?.(msg, type);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleAddBanner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerTitle.trim()) {
      notify('لطفاً عنوان بنر مناسبتی را وارد کنید.', 'error');
      return;
    }
    const created: ScheduledBanner = {
      id: `bnr-${Date.now()}`,
      title: bannerTitle.trim(),
      subtitle: bannerSubtitle.trim(),
      placement: bannerPlacement,
      startsAt: bannerStart,
      endsAt: bannerEnd,
      targetPage: 'shop' as PageId,
      bgColor: bannerBgColor,
      textColor: bannerTextColor,
      fontFamily: bannerFontFamily,
      animationStyle: bannerAnimationStyle,
      isDynamicMarquee: bannerIsMarquee,
      ctaText: bannerCtaText.trim() || undefined,
      imageUrl: bannerImageUrl.trim() || undefined,
      backdropStyle: bannerBackdropStyle,
      active: true,
    };
    onSaveScheduledBanners(
      [created, ...scheduledBanners],
      `ایجاد بنر زمان‌بندی‌شده «${created.title}»`
    );
    setBannerTitle('');
    setBannerSubtitle('');
    setBannerImageUrl('');
    notify('بنر مناسبتی با رنگ، فونت و افکت سینماتیک ثبت شد.');
  };

  const handleAddMenuItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMenu || !newItemLabel.trim()) return;

    if (subParentId) {
      const nextMenus = menus.map((m) => {
        if (m.id !== activeMenu.id) return m;
        return {
          ...m,
          items: m.items.map((item) =>
            item.id === subParentId
              ? {
                  ...item,
                  children: [
                    ...(item.children || []),
                    {
                      id: `sub-${Date.now()}`,
                      label: newItemLabel.trim(),
                      targetPage: newItemPage,
                      targetSlug:
                        newItemPage === 'cms' ? newItemSlug.trim() || undefined : undefined,
                    },
                  ],
                }
              : item
          ),
        };
      });
      onSaveMenus(nextMenus, `افزودن زیرمنو «${newItemLabel.trim()}»`);
    } else {
      const node: MenuItemNode = {
        id: `mi-${Date.now()}`,
        label: newItemLabel.trim(),
        targetPage: newItemPage,
        targetSlug: newItemPage === 'cms' ? newItemSlug.trim() || undefined : undefined,
      };
      const nextMenus = menus.map((m) =>
        m.id === activeMenu.id ? { ...m, items: [...m.items, node] } : m
      );
      onSaveMenus(nextMenus, `افزودن آیتم منو «${node.label}»`);
    }

    setNewItemLabel('');
    setNewItemSlug('');
    setSubParentId('');
    notify('آیتم منو ذخیره شد.');
  };

  const handleMoveItem = (itemId: string, dir: 'up' | 'down') => {
    if (!activeMenu) return;
    const idx = activeMenu.items.findIndex((i) => i.id === itemId);
    const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || swapIdx < 0 || swapIdx >= activeMenu.items.length) return;
    const copy = [...activeMenu.items];
    [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
    onSaveMenus(
      menus.map((m) => (m.id === activeMenu.id ? { ...m, items: copy } : m)),
      `تغییر ترتیب منوی «${activeMenu.name}»`
    );
  };

  const handleDeleteItem = (itemId: string) => {
    if (!activeMenu) return;
    onSaveMenus(
      menus.map((m) =>
        m.id === activeMenu.id
          ? { ...m, items: m.items.filter((i) => i.id !== itemId) }
          : m
      ),
      `حذف آیتم از منوی «${activeMenu.name}»`
    );
  };

  const handleSaveHeaderFooterConfig = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveContentBatch(
      {
        'brand.title': brandTitle,
        'brand.subtitle': brandSubtitle,
        'footer.tagline': footerTagline,
        'footer.copyright': footerCopyright,
        'contact.phone': contactPhone,
        'contact.email': contactEmail,
        'contact.address': contactAddress,
      },
      'به‌روزرسانی اطلاعات لوگو، فوتر و راه‌های ارتباطی'
    );
    if (
      enamadImageUrl.trim() !== (appearance.enamadImageUrl || '') ||
      enamadLinkUrl.trim() !== (appearance.enamadLinkUrl || '')
    ) {
      onUpdateAppearance(
        {
          ...appearance,
          enamadImageUrl: enamadImageUrl.trim(),
          enamadLinkUrl: enamadLinkUrl.trim(),
        },
        'به‌روزرسانی نماد اعتماد الکترونیکی (اینماد) فوتر'
      );
    }
    notify('تنظیمات هدر، فوتر، اینماد و اطلاعات تماس ذخیره شد.');
  };

  const [uploadingEnamad, setUploadingEnamad] = useState(false);

  const handleEnamadFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingEnamad(true);
    try {
      const res = await uploadAdminMediaFile(file, authToken, { addToLibrary: true });
      if (!res.ok || !res.url) {
        notify(res.error || 'آپلود تصویر اینماد ناموفق بود.', 'error');
        return;
      }
      if (res.dimensions) {
        setEnamadDims(res.dimensions);
      }
      setEnamadImageUrl(res.url);
      onUpdateAppearance(
        {
          ...appearance,
          showEnamadBadge: true,
          enamadImageUrl: res.url,
        },
        'آپلود تصویر نماد اعتماد (اینماد) در فوتر'
      );
      notify(
        res.dimensions
          ? formatUploadedImageDimensionNotice('enamad-logo', res.dimensions)
          : 'تصویر اینماد بارگذاری و در فوتر ذخیره شد.'
      );
    } finally {
      setUploadingEnamad(false);
    }
  };

  const handleDeleteEnamadImage = async () => {
    const prev = enamadImageUrl;
    setEnamadImageUrl('');
    onUpdateAppearance(
      {
        ...appearance,
        enamadImageUrl: '',
      },
      'حذف تصویر نماد اعتماد (اینماد)'
    );
    if (prev) {
      await deleteAdminMediaFile(prev, authToken);
    }
    notify('تصویر اینماد حذف شد.');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-[#0A1830]" />
            <AdminEditableText
              contentKey="admin.tab.menus.title"
              fallback="مدیریت منوها، زیرمنوها، هدر و فوتر"
            />
          </h2>
          <p className="text-xs text-slate-500">
            ساخت منوهای چندگانه و زیرمنوها، تغییر استایل هدر/فوتر، ویرایش لوگو، تماس و کپی‌رایت
          </p>
        </div>
        {feedback && (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{feedback}</span>
          </span>
        )}
      </div>

      {/* Menu Manager */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-slate-100">
            {menus.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMenuId(m.id)}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                  activeMenu?.id === m.id
                    ? 'bg-[#0A1830] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {m.name}
              </button>
            ))}
          </div>

          {activeMenu && (
            <div className="space-y-2">
              {activeMenu.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-extrabold text-slate-900">{item.label}</span>
                      <span className="text-slate-500 mr-2">
                        →{' '}
                        {TARGET_PAGES.find((p) => p.value === item.targetPage)?.label ||
                          item.targetPage}
                        {item.targetSlug ? ` (/${item.targetSlug})` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveItem(item.id, 'up')}
                        aria-label={`بالا بردن ${item.label}`}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === activeMenu.items.length - 1}
                        onClick={() => handleMoveItem(item.id, 'down')}
                        aria-label={`پایین بردن ${item.label}`}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.id)}
                        aria-label={`حذف ${item.label}`}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {item.children && item.children.length > 0 && (
                    <div className="mr-5 space-y-1 border-r-2 border-[#C99E67]/40 pr-3">
                      {item.children.map((sub) => (
                        <div key={sub.id} className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-700">↳ {sub.label}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onSaveMenus(
                                menus.map((m) =>
                                  m.id === activeMenu.id
                                    ? {
                                        ...m,
                                        items: m.items.map((node) =>
                                          node.id === item.id
                                            ? {
                                                ...node,
                                                children: (node.children || []).filter(
                                                  (c) => c.id !== sub.id
                                                ),
                                              }
                                            : node
                                        ),
                                      }
                                    : m
                                ),
                                `حذف زیرمنو «${sub.label}»`
                              )
                            }
                            className="text-rose-600 cursor-pointer"
                          >
                            حذف
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Add Menu Item / Submenu */}
        <form
          onSubmit={handleAddMenuItem}
          className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs h-fit"
        >
          <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
            افزودن لینک یا زیرمنو به «{activeMenu?.name}»
          </h3>
          <div>
            <label className="block font-bold text-slate-700 mb-1">عنوان دکمه / لینک *</label>
            <input
              type="text"
              value={newItemLabel}
              onChange={(e) => setNewItemLabel(e.target.value)}
              placeholder="مثال: راهنمای سایز و ارسال"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">صفحه مقصد</label>
            <select
              value={newItemPage}
              onChange={(e) => setNewItemPage(e.target.value as PageId)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              {TARGET_PAGES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          {newItemPage === 'cms' && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">نامک صفحه (Slug)</label>
              <input
                type="text"
                dir="ltr"
                value={newItemSlug}
                onChange={(e) => setNewItemSlug(e.target.value)}
                placeholder="shipping-guide"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>
          )}
          <div>
            <label className="block font-bold text-slate-700 mb-1">والد (برای ساخت زیرمنو)</label>
            <select
              value={subParentId}
              onChange={(e) => setSubParentId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            >
              <option value="">آیتم اصلی سطح اول</option>
              {(activeMenu?.items || []).map((it) => (
                <option key={it.id} value={it.id}>
                  زیرمنوی «{it.label}»
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#0A1830] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#C99E67]" />
            <span>افزودن به منو</span>
          </button>
        </form>
      </div>

      {/* Header & Footer Layout + Brand/Contact Editor */}
      <form
        onSubmit={handleSaveHeaderFooterConfig}
        className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs"
      >
        <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
          چیدمان هدر و فوتر، لوگو، کپی‌رایت و اطلاعات تماس
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block font-bold text-slate-700 mb-1">مدل چیدمان هدر</label>
            <select
              value={appearance.headerStyle || 'centered-royal'}
              onChange={(e) =>
                onUpdateAppearance(
                  {
                    ...appearance,
                    headerStyle: e.target.value as SiteAppearanceConfig['headerStyle'],
                  },
                  'تغییر استایل هدر سایت'
                )
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              <option value="centered-royal">لوگو وسط قرینه (سلطنتی شَـم)</option>
              <option value="modern-row">چیدمان مدرن خطی</option>
              <option value="minimal">مینیمال فشرده</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">مدل چیدمان فوتر</label>
            <select
              value={appearance.footerStyle || '4-column'}
              onChange={(e) =>
                onUpdateAppearance(
                  {
                    ...appearance,
                    footerStyle: e.target.value as SiteAppearanceConfig['footerStyle'],
                  },
                  'تغییر استایل فوتر سایت'
                )
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              <option value="4-column">۴ ستونه کامل با لینک‌ها و تماس</option>
              <option value="compact">فوتر جمع‌وجور تک‌ردیفه</option>
            </select>
          </div>
          <div className="flex items-end">
            <label className="inline-flex items-center gap-2 font-bold cursor-pointer pb-2">
              <input
                type="checkbox"
                checked={appearance.showNewsletterSection}
                onChange={(e) =>
                  onUpdateAppearance(
                    { ...appearance, showNewsletterSection: e.target.checked },
                    'تغییر نمایش باکس خبرنامه'
                  )
                }
              />
              <span>نمایش باکس عضویت در خبرنامه</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block font-bold text-slate-700 mb-1">عنوان برند لوگو</label>
            <input
              type="text"
              dir="ltr"
              value={brandTitle}
              onChange={(e) => setBrandTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">زیرعنوان لوگو</label>
            <input
              type="text"
              dir="ltr"
              value={brandSubtitle}
              onChange={(e) => setBrandSubtitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">شماره تماس هدر/فوتر</label>
            <input
              type="text"
              dir="ltr"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">ایمیل تماس</label>
            <input
              type="email"
              dir="ltr"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">نشانی بوتیک و دفتر</label>
            <input
              type="text"
              value={contactAddress}
              onChange={(e) => setContactAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">شعار فوتر</label>
            <input
              type="text"
              value={footerTagline}
              onChange={(e) => setFooterTagline(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block font-bold text-slate-700 mb-1">متن کپی‌رایت فوتر</label>
            <input
              type="text"
              value={footerCopyright}
              onChange={(e) => setFooterCopyright(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>
        </div>

        {/* Enamad Trust Badge Slot */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1B4F91]" />
              <span className="font-extrabold text-slate-900">
                بخش نماد اعتماد الکترونیکی (اینماد) در فوتر
              </span>
            </div>
            <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={appearance.showEnamadBadge !== false}
                onChange={(e) =>
                  onUpdateAppearance(
                    { ...appearance, showEnamadBadge: e.target.checked },
                    'تغییر وضعیت نمایش جایگاه اینماد در فوتر'
                  )
                }
              />
              <span>نمایش جایگاه اینماد در فوتر</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-5">
              <label className="block font-bold text-slate-700 mb-1">
                آدرس تصویر / لوگوی اینماد (URL یا آپلود)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={enamadImageUrl}
                  onChange={(e) => setEnamadImageUrl(e.target.value)}
                  placeholder="https://trustseal.enamad.ir/logo.aspx?id=..."
                  className="flex-1 min-w-[140px] px-3 py-2 rounded-xl bg-white border border-slate-200 text-left"
                />
                <label className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 font-bold text-slate-700 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingEnamad ? 'در حال آپلود...' : 'آپلود'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingEnamad}
                    onChange={(e) => void handleEnamadFileUpload(e)}
                    className="hidden"
                  />
                </label>
                {enamadImageUrl && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteEnamadImage()}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 font-bold text-rose-700 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                )}
              </div>
              <div className="mt-1.5">
                <ImageSlotPixelGuide slotKey="enamad-logo" uploadedDims={enamadDims} compact />
              </div>
            </div>

            <div className="md:col-span-5">
              <label className="block font-bold text-slate-700 mb-1">
                لینک صفحه تاییدیه اینماد (اختیاری)
              </label>
              <input
                type="url"
                dir="ltr"
                value={enamadLinkUrl}
                onChange={(e) => setEnamadLinkUrl(e.target.value)}
                placeholder="https://trustseal.enamad.ir/?id=..."
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-left"
              />
            </div>

            <div className="md:col-span-2 flex justify-center">
              {enamadImageUrl.trim() ? (
                <img
                  src={enamadImageUrl}
                  alt="پیش‌نمایش اینماد"
                  className="w-16 h-16 object-contain rounded-xl bg-white border border-slate-200 p-1"
                />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-[#FAF5EC] border border-[#C99E67]/50 flex flex-col items-center justify-center text-center p-1">
                  <ShieldCheck className="w-5 h-5 text-[#1B4F91]" />
                  <span className="text-[9px] font-bold text-[#142542] mt-0.5">اینماد</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer"
        >
          <Save className="w-3.5 h-3.5 text-[#C99E67]" />
          <span>ذخیره تنظیمات هدر، فوتر و اینماد</span>
        </button>
      </form>

      {/* Scheduled Promotional Banners (Moved from Security & Maintenance) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
        <div className="pb-2 border-b border-slate-100">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#A87D47]" />
            <span>بنرهای مناسبتی و اسلایدرهای زمان‌بندی‌شده (تقویم شمسی)</span>
          </h3>
          <p className="text-slate-500 mt-0.5">
            تنظیم بنرها در بالای هدر، زیر اسلایدر اصلی، زیر داستان ما یا بالای فوتر بر اساس بازه زمانی شمسی
          </p>
        </div>

        <form onSubmit={handleAddBanner} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={bannerTitle}
              onChange={(e) => setBannerTitle(e.target.value)}
              placeholder="عنوان بنر مناسبتی..."
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
            <input
              type="text"
              value={bannerSubtitle}
              onChange={(e) => setBannerSubtitle(e.target.value)}
              placeholder="زیرعنوان یا پیام بنر..."
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
            <select
              value={bannerPlacement}
              onChange={(e) => setBannerPlacement(e.target.value as BlockPlacement)}
              aria-label="جایگاه بنر"
              className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              <option value="header-top">بالای هدر</option>
              <option value="hero-after">زیر اسلایدر اصلی</option>
              <option value="story-after">زیر داستان ما</option>
              <option value="footer-before">بالای فوتر</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
            <div>
              <label className="block font-bold text-slate-700 mb-1">رنگ پس‌زمینه بنر</label>
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="color"
                  aria-label="رنگ پس‌زمینه بنر مناسبتی"
                  value={bannerBgColor}
                  onChange={(e) => setBannerBgColor(e.target.value)}
                  className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                />
                <span dir="ltr" className="font-mono text-[11px] text-slate-600">{bannerBgColor}</span>
              </div>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">رنگ متن بنر</label>
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="color"
                  aria-label="رنگ متن بنر مناسبتی"
                  value={bannerTextColor}
                  onChange={(e) => setBannerTextColor(e.target.value)}
                  className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                />
                <span dir="ltr" className="font-mono text-[11px] text-slate-600">{bannerTextColor}</span>
              </div>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">فونت بنر</label>
              <select
                aria-label="فونت بنر مناسبتی"
                value={bannerFontFamily}
                onChange={(e) => setBannerFontFamily(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                <option value="Vazirmatn">وزیرمتن (پیش‌فرض مدرن)</option>
                <option value="Estedad">استعداد (کلاسیک لوکس)</option>
                <option value="Lalezar">لاله‌زار (تیتر تبلیغاتی)</option>
                <option value="Cormorant Garamond">کورمورانت (سریف مجلل)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
            <div>
              <label className="block font-bold text-slate-700 mb-1">افکت سینماتیک بنر</label>
              <select
                aria-label="افکت سینماتیک بنر"
                value={bannerAnimationStyle}
                onChange={(e) => setBannerAnimationStyle(e.target.value as CinematicAnimationPreset)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                {CINEMATIC_ANIMATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">استایل پس‌زمینه بنر</label>
              <select
                aria-label="استایل پس‌زمینه بنر"
                value={bannerBackdropStyle}
                onChange={(e) =>
                  setBannerBackdropStyle(e.target.value as NonNullable<ScheduledBanner['backdropStyle']>)
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                <option value="noir-gold">سرمه‌ای و طلایی</option>
                <option value="glass">شیشه‌ای لوکس (Glass)</option>
                <option value="pearl-silk">ابریشمی روشن</option>
                <option value="editorial">ادیتوریال قاب طلایی</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">متن دکمه بنر</label>
              <input
                type="text"
                value={bannerCtaText}
                onChange={(e) => setBannerCtaText(e.target.value)}
                placeholder="مشاهده"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
              />
            </div>
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-[#C99E67]/40 font-bold text-slate-800 cursor-pointer h-[38px]">
              <input
                type="checkbox"
                checked={bannerIsMarquee}
                onChange={(e) => setBannerIsMarquee(e.target.checked)}
                className="accent-[#0A1830]"
              />
              <span>حرکت پویای متن (Marquee)</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
            <JalaliDatePicker
              label="تاریخ شروع (شمسی)"
              value={bannerStart}
              onChange={setBannerStart}
            />
            <JalaliDatePicker
              label="تاریخ پایان (شمسی)"
              value={bannerEnd}
              onChange={setBannerEnd}
            />
            <div>
              <label className="block font-bold text-slate-700 mb-1">تصویر اختیاری بنر</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  dir="ltr"
                  value={bannerImageUrl}
                  onChange={(e) => setBannerImageUrl(e.target.value)}
                  placeholder="/uploads/..."
                  className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
                <label className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 font-bold cursor-pointer inline-flex items-center gap-1 shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.currentTarget.value = '';
                      if (!file) return;
                      const res = await uploadAdminMediaFile(file, authToken);
                      if (res.ok && res.url) {
                        if (res.dimensions) {
                          setBannerDims(res.dimensions);
                        }
                        setBannerImageUrl(res.url);
                        notify(
                          res.dimensions
                            ? formatUploadedImageDimensionNotice('scheduled-banner', res.dimensions)
                            : 'تصویر بنر آپلود شد.'
                        );
                      } else {
                        notify(res.error || 'خطا در آپلود تصویر بنر.', 'error');
                      }
                    }}
                  />
                </label>
              </div>
              <div className="mt-1.5">
                <ImageSlotPixelGuide slotKey="scheduled-banner" uploadedDims={bannerDims} compact />
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A1830] hover:bg-[#14294A] text-white font-bold cursor-pointer h-[38px]"
            >
              <Plus className="w-3.5 h-3.5 text-[#C99E67]" />
              <span>ثبت بنر مناسبتی</span>
            </button>
          </div>
        </form>

        {scheduledBanners.length === 0 ? (
          <p className="text-slate-500 py-2">بنر زمان‌بندی‌شده‌ای تعریف نشده است.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {scheduledBanners.map((bn) => (
              <div
                key={bn.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{bn.title}</p>
                    {bn.subtitle && (
                      <p className="text-[11px] text-slate-500 truncate">{bn.subtitle}</p>
                    )}
                    <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                      {formatIsoToJalali(bn.startsAt)} تا {formatIsoToJalali(bn.endsAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onSaveScheduledBanners(
                          scheduledBanners.map((x) =>
                            x.id === bn.id ? { ...x, active: !x.active } : x
                          ),
                          `تغییر وضعیت بنر «${bn.title}»`
                        );
                        notify(`وضعیت بنر «${bn.title}» تغییر کرد.`);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                        bn.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {bn.active ? 'فعال' : 'غیرفعال'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSaveScheduledBanners(
                          scheduledBanners.filter((x) => x.id !== bn.id),
                          `حذف بنر «${bn.title}»`
                        );
                        notify(`بنر «${bn.title}» حذف شد.`);
                      }}
                      aria-label={`حذف بنر ${bn.title}`}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 text-[11px]">
                  <label className="inline-flex items-center gap-1">
                    <span className="text-slate-600">پس‌زمینه:</span>
                    <input
                      type="color"
                      value={bn.bgColor || '#142542'}
                      onChange={(e) =>
                        onSaveScheduledBanners(
                          scheduledBanners.map((x) =>
                            x.id === bn.id ? { ...x, bgColor: e.target.value } : x
                          ),
                          `تغییر رنگ پس‌زمینه بنر «${bn.title}»`
                        )
                      }
                      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1">
                    <span className="text-slate-600">رنگ متن:</span>
                    <input
                      type="color"
                      value={bn.textColor || '#F5DFB5'}
                      onChange={(e) =>
                        onSaveScheduledBanners(
                          scheduledBanners.map((x) =>
                            x.id === bn.id ? { ...x, textColor: e.target.value } : x
                          ),
                          `تغییر رنگ متن بنر «${bn.title}»`
                        )
                      }
                      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                    />
                  </label>
                  <select
                    value={bn.fontFamily || 'Vazirmatn'}
                    onChange={(e) =>
                      onSaveScheduledBanners(
                        scheduledBanners.map((x) =>
                          x.id === bn.id ? { ...x, fontFamily: e.target.value } : x
                        ),
                        `تغییر فونت بنر «${bn.title}»`
                      )
                    }
                    className="px-2 py-1 rounded-lg bg-white border border-slate-200 font-bold"
                  >
                    <option value="Vazirmatn">وزیرمتن</option>
                    <option value="Estedad">استعداد</option>
                    <option value="Lalezar">لاله‌زار</option>
                    <option value="Cormorant Garamond">کورمورانت</option>
                  </select>
                  <select
                    value={bn.animationStyle || 'cinematic-fade'}
                    onChange={(e) =>
                      onSaveScheduledBanners(
                        scheduledBanners.map((x) =>
                          x.id === bn.id
                            ? { ...x, animationStyle: e.target.value as CinematicAnimationPreset }
                            : x
                        ),
                        `تغییر انیمیشن بنر «${bn.title}»`
                      )
                    }
                    className="px-2 py-1 rounded-lg bg-white border border-slate-200 font-bold"
                  >
                    {CINEMATIC_ANIMATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(bn.isDynamicMarquee)}
                      onChange={(e) =>
                        onSaveScheduledBanners(
                          scheduledBanners.map((x) =>
                            x.id === bn.id ? { ...x, isDynamicMarquee: e.target.checked } : x
                          ),
                          `تنظیم نوار متحرک بنر «${bn.title}»`
                        )
                      }
                      className="accent-[#0A1830]"
                    />
                    <span>پویا</span>
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Startup Cinematic Ad Configuration */}
      <StartupAdAndBannersPanel
        authToken={authToken}
        startupAd={appearance.startupAd}
        onSaveStartupAd={(nextAd, summary) =>
          onUpdateAppearance({ ...appearance, startupAd: nextAd }, summary)
        }
        onNotify={
          onNotify ? (msg, t) => onNotify(msg, t === 'error' ? 'error' : 'success') : undefined
        }
      />
    </div>
  );
};
