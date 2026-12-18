import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  ClipboardCopy,
  ClipboardPaste,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  LayoutTemplate,
  Link2,
  Maximize2,
  Minimize2,
  Monitor,
  Palette,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Type,
  Undo2,
  Upload,
} from 'lucide-react';
import { DEFAULT_SITE_CONTENT, EDITABLE_FIELDS_META } from '../../data/siteContent';
import {
  BlockPlacement,
  BlockStyleVariant,
  BuilderRevision,
  BuilderWidget,
  BuilderWidgetType,
  CategoryKey,
  CategoryRecord,
  CinematicAnimationPreset,
  CmsPage,
  CustomElementorBlock,
  DeviceViewportKey,
  EditableContentMap,
  HeroSlideConfig,
  ImageSlotGuideKey,
  ManagedUser,
  PageId,
  Product,
  ResponsiveMediaFrame,
  ScheduledBanner,
  SectionLinkOverride,
  SectionStyleOverride,
  SiteAppearanceConfig,
  StoreDatabase,
  ViewportGeometryOverride,
  VisualBuilderSection,
} from '../../types/store';
import {
  buildLivePreviewIframeUrl,
  formatToman,
  formatUploadedImageDimensionNotice,
  isElementHidden,
  LivePreviewRouteTarget,
  mergeElementStyleForViewport,
  toggleHiddenElementMap,
  toPersianDigits,
} from '../../utils/storeLogic';
import {
  deleteAdminMediaFile,
  ImagePixelDimensions,
  isLocalUploadUrl,
  uploadAdminMediaFile,
} from '../../utils/mediaUpload';
import { JalaliDatePicker } from '../JalaliDatePicker';
import {
  BoxButtonGeometryControls,
  CINEMATIC_ANIMATION_OPTIONS,
  ImageSlotPixelGuide,
  LiveElementTransformInspector,
  ResponsiveMediaFrameControls,
  StartupAdAndBannersPanel,
} from './BuilderResponsivePanels';

interface VisualPageBuilderTabProps {
  authToken?: string;
  appearance: SiteAppearanceConfig;
  content: EditableContentMap;
  products: Product[];
  categories?: CategoryRecord[];
  cmsPages?: CmsPage[];
  scheduledBanners?: ScheduledBanner[];
  actorName: string;
  previewAdminSession?: {
    token: string;
    user: ManagedUser;
    db: StoreDatabase;
  };
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onSaveBuilderState: (
    nextAppearance: SiteAppearanceConfig,
    summary: string
  ) => void;
  onSaveScheduledBanners?: (next: ScheduledBanner[], summary: string) => void;
  onSaveContentKey: (key: string, value: string) => void;
  onSaveCmsPage?: (page: CmsPage) => void;
  onResetContent: () => void;
}

type BuilderMode = 'canvas' | 'texts' | 'appearance' | 'revisions';
type PreviewViewport = 'desktop' | 'tablet' | 'mobile';

const WIDGET_PALETTE: Array<{
  group: string;
  items: Array<{ type: BuilderWidgetType; label: string; defaultTitle: string; defaultBody: string }>;
}> = [
  {
    group: 'تایپوگرافی و متون',
    items: [
      {
        type: 'heading',
        label: 'تیتر و عنوان بخش',
        defaultTitle: 'کالکشن ویژه مهتاب',
        defaultBody: 'طراحی‌های دست‌دوز با الهام از شب‌های آرام و درخشش ابریشم',
      },
      {
        type: 'text',
        label: 'باکس متن آزاد',
        defaultTitle: 'داستان طراحی شَـم گالری',
        defaultBody: 'تمامی پارچه‌ها از الیاف طبیعی تنفس‌پذیر و دوخت دقیق مزونی انتخاب می‌شوند.',
      },
    ],
  },
  {
    group: 'رسانه و گالری',
    items: [
      {
        type: 'image',
        label: 'تصویر بنر و کالکشن',
        defaultTitle: 'نگاه نزدیک به کالکشن',
        defaultBody: 'تصویر با وضوح بالا و نسبت استاندارد مزون',
      },
      {
        type: 'slider',
        label: 'اسلایدر تصاویر تبلیغاتی',
        defaultTitle: 'اسلایدر فصل جدید',
        defaultBody: 'نمایش اسلایدهای معرفی کالکشن بهاره و پاییزه',
      },
      {
        type: 'video',
        label: 'ویدیوی معرفی برند',
        defaultTitle: 'پشت صحنه دوخت در مزون',
        defaultBody: 'نمایش مراحل طراحی و دوخت اختصاصی شَـم گالری',
      },
    ],
  },
  {
    group: 'فروشگاهی و اقدام',
    items: [
      {
        type: 'products-grid',
        label: 'شبکه محصولات منتخب',
        defaultTitle: 'پرفروش‌ترین محصولات هفته',
        defaultBody: 'نمایش خودکار ۴ محصول برگزیده فروشگاه با لینک خرید مستقیم',
      },
      {
        type: 'button-banner',
        label: 'بنر تبلیغاتی + دکمه خرید',
        defaultTitle: 'تخفیف اختصاصی آخر فصل',
        defaultBody: 'تا ۲۵٪ تخفیف روی کت‌های بلیزر و شومیزهای ابریشم',
      },
    ],
  },
  {
    group: 'اعتماد، شبکه‌ها و سوالات',
    items: [
      {
        type: 'feature-list',
        label: 'ستون مزایا و ویژگی‌ها',
        defaultTitle: 'چرا شَـم گالری؟',
        defaultBody: 'ضمانت اصالت پارچه، ارسال فوری و بسته‌بندی هدیه رایگان',
      },
      {
        type: 'social-icons',
        label: 'شبکه‌های اجتماعی',
        defaultTitle: 'شَـم گالری را دنبال کنید',
        defaultBody: 'اینستاگرام، تلگرام و واتساپ رسمی گالری شَـم',
      },
      {
        type: 'accordion-faq',
        label: 'آکاردئون سوالات متداول',
        defaultTitle: 'سوالات پرتکرار مشتریان',
        defaultBody: 'پاسخ سریع درباره سایزبندی، ارسال و تعویض سایز',
      },
    ],
  },
];

const PLACEMENT_LABELS: Record<BlockPlacement, string> = {
  'header-top': 'نوار بالای هدر (همه صفحات)',
  'hero-after': 'زیر بنر اصلی صفحه خانه',
  'story-after': 'زیر بخش داستان ما',
  'footer-before': 'بالای فوتر (همه صفحات)',
};

const SECTION_TOGGLES: Array<{ key: keyof SiteAppearanceConfig; label: string }> = [
  { key: 'showHeroSection', label: 'اسلایدر اصلی صفحه خانه (Hero)' },
  { key: 'showCategoriesSection', label: 'بخش دسته‌بندی محصولات' },
  { key: 'showStorySection', label: 'بخش داستان ما (Our Story)' },
  { key: 'showTrustSection', label: 'نوار ۴ مزیت اعتماد و ارسال' },
  { key: 'showCuratedSection', label: 'بخش کالکشن منتخب' },
  { key: 'showNewsletterSection', label: 'بنر عضویت در خبرنامه' },
];

type LiveSectionId =
  | 'global'
  | 'header'
  | 'hero'
  | 'categories'
  | 'story'
  | 'trust'
  | 'curated'
  | 'newsletter'
  | 'shop'
  | 'product'
  | 'about'
  | 'contact'
  | 'cart'
  | 'wishlist'
  | 'checkout'
  | 'customer-account'
  | 'cms'
  | 'blog'
  | 'footer'
  | 'custom-blocks'
  | 'startup-ad'
  | 'customer-auth'
  | 'admin-login'
  | 'admin-panel';

const TARGET_PAGE_OPTIONS: Array<{ id: PageId; label: string }> = [
  { id: 'home', label: 'خانه' },
  { id: 'shop', label: 'فروشگاه' },
  { id: 'product', label: 'صفحه محصول' },
  { id: 'blog', label: 'مجله و وبلاگ' },
  { id: 'about', label: 'درباره ما' },
  { id: 'contact', label: 'تماس با ما' },
  { id: 'cms', label: 'قوانین و راهنما' },
  { id: 'cart', label: 'سبد خرید' },
  { id: 'wishlist', label: 'علاقه‌مندی‌ها' },
  { id: 'checkout', label: 'تسویه حساب' },
  { id: 'account', label: 'حساب کاربری' },
];

const LIVE_SECTIONS: Array<{
  id: LiveSectionId;
  label: string;
  previewRoute?: LivePreviewRouteTarget;
  toggleKey?: keyof SiteAppearanceConfig;
  contentKeys: Array<{ key: string; label: string; multiline?: boolean }>;
  elements?: Array<{ id: string; label: string }>;
}> = [
  {
    id: 'global',
    label: 'تنظیمات کلی و رنگ‌ها',
    contentKeys: [],
  },
  {
    id: 'custom-blocks',
    label: 'باکس، دکمه و بنر جدید',
    contentKeys: [],
  },
  {
    id: 'startup-ad',
    label: 'آگهی ورود و بنر سینماتیک',
    previewRoute: 'home',
    contentKeys: [],
  },
  {
    id: 'header',
    label: 'هدر، لوگو و منو',
    contentKeys: [
      { key: 'brand.title', label: 'عنوان اصلی لوگو' },
      { key: 'brand.subtitle', label: 'زیرعنوان لوگو' },
      { key: 'nav.home', label: 'عنوان منوی خانه' },
      { key: 'nav.products', label: 'عنوان منوی محصولات' },
      { key: 'nav.about', label: 'عنوان منوی درباره ما' },
      { key: 'nav.contact', label: 'عنوان منوی تماس با ما' },
    ],
    elements: [
      { id: 'el:header.logo', label: 'لوگوی برند در هدر' },
      { id: 'el:header.searchBtn', label: 'آیکون جست‌وجو' },
      { id: 'el:header.accountBtn', label: 'آیکون حساب کاربری' },
      { id: 'el:header.wishlistBtn', label: 'آیکون علاقه‌مندی‌ها' },
      { id: 'el:header.cartBtn', label: 'آیکون سبد خرید' },
    ],
  },
  {
    id: 'hero',
    label: 'بنر اصلی (Hero)',
    previewRoute: 'home',
    toggleKey: 'showHeroSection',
    contentKeys: [
      { key: 'hero.slide1.title', label: 'تیتر اصلی اسلاید اول' },
      { key: 'hero.slide1.subtitle', label: 'متن توضیحی اسلاید اول', multiline: true },
      { key: 'hero.slide1.cta', label: 'متن دکمه اسلاید اول' },
    ],
    elements: [
      { id: 'el:hero.slide-1.title', label: 'تیتر اسلاید اول' },
      { id: 'el:hero.slide-1.subtitle', label: 'توضیح اسلاید اول' },
      { id: 'el:hero.slide-1.cta', label: 'دکمه اسلاید اول' },
    ],
  },
  {
    id: 'categories',
    label: 'دسته‌بندی‌ها',
    previewRoute: 'home',
    toggleKey: 'showCategoriesSection',
    contentKeys: [
      { key: 'cat.accessories', label: 'کارت اول (اکسسوری)' },
      { key: 'cat.women', label: 'کارت دوم (پوشاک زنانه)' },
      { key: 'cat.outerwear', label: 'کارت سوم (کت و ترنچ‌کت)' },
      { key: 'cat.knitwear', label: 'کارت چهارم (بافت و پلیور)' },
      { key: 'cat.shoes', label: 'کارت پنجم (کیف و کفش)' },
    ],
    elements: [
      { id: 'el:cat.accessories', label: 'کارت دسته‌بندی اکسسوری' },
      { id: 'el:cat.women', label: 'کارت دسته‌بندی پوشاک زنانه' },
      { id: 'el:cat.outerwear', label: 'کارت دسته‌بندی کت و ترنچ‌کت' },
      { id: 'el:cat.knitwear', label: 'کارت دسته‌بندی بافت و پلیور' },
      { id: 'el:cat.shoes', label: 'کارت دسته‌بندی کیف و کفش' },
    ],
  },
  {
    id: 'story',
    label: 'داستان ما (Story)',
    previewRoute: 'home',
    toggleKey: 'showStorySection',
    contentKeys: [
      { key: 'story.kicker', label: 'برچسب بالای داستان' },
      { key: 'story.title', label: 'تیتر بخش داستان ما' },
      { key: 'story.description', label: 'متن داستان برند', multiline: true },
      { key: 'story.cta', label: 'متن دکمه داستان ما' },
    ],
    elements: [
      { id: 'el:story.kicker', label: 'برچسب بالای داستان' },
      { id: 'el:story.title', label: 'تیتر داستان' },
      { id: 'el:story.description', label: 'توضیح داستان' },
      { id: 'el:story.cta', label: 'دکمه داستان ما' },
      { id: 'el:story.monogram', label: 'لوگوی مونوگرام داستان ما' },
    ],
  },
  {
    id: 'trust',
    label: 'نوار مزایا و اعتماد',
    previewRoute: 'home',
    toggleKey: 'showTrustSection',
    contentKeys: [
      { key: 'trust.1.title', label: 'عنوان مزیت ۱' },
      { key: 'trust.1.subtitle', label: 'توضیح مزیت ۱' },
      { key: 'trust.2.title', label: 'عنوان مزیت ۲' },
      { key: 'trust.2.subtitle', label: 'توضیح مزیت ۲' },
      { key: 'trust.3.title', label: 'عنوان مزیت ۳' },
      { key: 'trust.3.subtitle', label: 'توضیح مزیت ۳' },
      { key: 'trust.4.title', label: 'عنوان مزیت ۴' },
      { key: 'trust.4.subtitle', label: 'توضیح مزیت ۴' },
    ],
    elements: [
      { id: 'el:trust.1', label: 'باکس مزیت ۱' },
      { id: 'el:trust.2', label: 'باکس مزیت ۲' },
      { id: 'el:trust.3', label: 'باکس مزیت ۳' },
      { id: 'el:trust.4', label: 'باکس مزیت ۴' },
    ],
  },
  {
    id: 'curated',
    label: 'کالکشن منتخب',
    previewRoute: 'home',
    toggleKey: 'showCuratedSection',
    contentKeys: [{ key: 'curated.title', label: 'عنوان بخش کالکشن منتخب' }],
    elements: [{ id: 'el:curated.title', label: 'عنوان کالکشن منتخب' }],
  },
  {
    id: 'newsletter',
    label: 'خبرنامه',
    previewRoute: 'home',
    toggleKey: 'showNewsletterSection',
    contentKeys: [
      { key: 'newsletter.title', label: 'تیتر خبرنامه' },
      { key: 'newsletter.subtitle', label: 'توضیح خبرنامه', multiline: true },
      { key: 'newsletter.placeholder', label: 'متن راهنمای ایمیل' },
      { key: 'newsletter.cta', label: 'متن دکمه عضویت' },
    ],
    elements: [
      { id: 'el:newsletter.title', label: 'تیتر خبرنامه' },
      { id: 'el:newsletter.subtitle', label: 'توضیح خبرنامه' },
      { id: 'el:newsletter.form', label: 'فرم عضویت خبرنامه' },
      { id: 'el:newsletter.cta', label: 'دکمه عضویت خبرنامه' },
    ],
  },
  {
    id: 'shop',
    label: 'صفحه فروشگاه',
    previewRoute: 'shop',
    contentKeys: [
      { key: 'shop.title', label: 'تیتر صفحه فروشگاه' },
      { key: 'shop.subtitle', label: 'زیرتیتر صفحه فروشگاه' },
      { key: 'shop.searchLabel', label: 'برچسب جستجو در محصولات' },
      { key: 'shop.categoriesTitle', label: 'عنوان بخش دسته‌بندی‌ها' },
      { key: 'shop.colorTitle', label: 'عنوان فیلتر رنگ' },
      { key: 'shop.priceTitle', label: 'عنوان فیلتر قیمت' },
      { key: 'shop.inStockLabel', label: 'برچسب فقط کالاهای موجود' },
      { key: 'shop.resetFiltersBtn', label: 'متن دکمه پاک کردن فیلترها' },
      { key: 'shop.promo.cta', label: 'دکمه کارت تبلیغاتی فروشگاه' },
      { key: 'shop.addToCartBtn', label: 'متن دکمه افزودن به سبد' },
      { key: 'shop.emptyTitle', label: 'تیتر وضعیت خالی بودن نتیجه' },
      { key: 'shop.emptyBody', label: 'توضیح وضعیت خالی بودن نتیجه', multiline: true },
    ],
    elements: [
      { id: 'el:shop.searchLabel', label: 'برچسب فیلتر جستجو' },
      { id: 'el:shop.categoriesTitle', label: 'عنوان باکس دسته‌بندی‌ها' },
      { id: 'el:shop.colorTitle', label: 'عنوان فیلتر رنگ' },
      { id: 'el:shop.priceTitle', label: 'عنوان فیلتر قیمت' },
      { id: 'el:shop.inStockLabel', label: 'گزینه فقط موجودها' },
      { id: 'el:shop.resetFiltersBtn', label: 'دکمه پاک کردن فیلترها' },
      { id: 'el:shop.promoCard', label: 'کارت تبلیغاتی سایدبار فروشگاه' },
    ],
  },
  {
    id: 'product',
    label: 'صفحه جزئیات محصول',
    previewRoute: 'product',
    contentKeys: [
      { key: 'pdp.breadcrumbHome', label: 'عنوان مسیر: خانه' },
      { key: 'pdp.breadcrumbShop', label: 'عنوان مسیر: فروشگاه' },
      { key: 'pdp.colorLabel', label: 'برچسب انتخاب رنگ' },
      { key: 'pdp.sizeLabel', label: 'برچسب انتخاب سایز' },
      { key: 'pdp.sizeGuide', label: 'متن دکمه راهنمای سایز' },
      { key: 'pdp.addToCart', label: 'متن دکمه افزودن به سبد' },
      { key: 'pdp.wishlistAdd', label: 'متن دکمه علاقه‌مندی' },
      { key: 'pdp.tabDesc', label: 'تب توضیحات کامل' },
      { key: 'pdp.tabSpecs', label: 'تب جدول مشخصات' },
      { key: 'pdp.tabReviews', label: 'تب دیدگاه خریداران' },
      { key: 'pdp.trust1Title', label: 'برچسب اعتماد ۱ صفحه محصول' },
      { key: 'pdp.trust2Title', label: 'برچسب اعتماد ۲ صفحه محصول' },
      { key: 'pdp.trust3Title', label: 'برچسب اعتماد ۳ صفحه محصول' },
      { key: 'pdp.similarTitle', label: 'تیتر بخش محصولات هم‌استایل' },
    ],
    elements: [
      { id: 'el:pdp.wishlistBtn', label: 'دکمه قلب علاقه‌مندی' },
      { id: 'el:pdp.colorLabel', label: 'عنوان انتخاب رنگ' },
      { id: 'el:pdp.sizeLabel', label: 'عنوان انتخاب سایز' },
      { id: 'el:pdp.sizeGuide', label: 'دکمه راهنمای سایز' },
      { id: 'el:pdp.addToCart', label: 'دکمه افزودن به سبد خرید' },
      { id: 'el:pdp.similarSection', label: 'کل بخش محصولات هم‌استایل' },
    ],
  },
  {
    id: 'about',
    label: 'صفحه درباره ما',
    previewRoute: 'about',
    contentKeys: [
      { key: 'about.title', label: 'تیتر صفحه درباره ما' },
      { key: 'about.subtitle', label: 'زیرتیتر صفحه درباره ما' },
      { key: 'about.extraBody', label: 'پاراگراف تکمیلی درباره برند', multiline: true },
      { key: 'about.ctaBtn', label: 'متن دکمه مشاهده طراحی‌ها' },
      { key: 'about.pillar1Title', label: 'عنوان ستون اول ارزش‌ها' },
      { key: 'about.pillar1Desc', label: 'توضیح ستون اول ارزش‌ها', multiline: true },
      { key: 'about.pillar2Title', label: 'عنوان ستون دوم ارزش‌ها' },
      { key: 'about.pillar2Desc', label: 'توضیح ستون دوم ارزش‌ها', multiline: true },
      { key: 'about.pillar3Title', label: 'عنوان ستون سوم ارزش‌ها' },
      { key: 'about.pillar3Desc', label: 'توضیح ستون سوم ارزش‌ها', multiline: true },
    ],
    elements: [
      { id: 'el:about.heroImage', label: 'تصویر اصلی درباره ما' },
      { id: 'el:about.kicker', label: 'برچسب بالای داستان' },
      { id: 'el:about.storyTitle', label: 'تیتر داستان' },
      { id: 'el:about.storyDesc', label: 'پاراگراف اول داستان' },
      { id: 'el:about.extraBody', label: 'پاراگراف تکمیلی درباره ما' },
      { id: 'el:about.ctaBtn', label: 'دکمه مشاهده طراحی‌ها' },
      { id: 'el:about.pillarsSection', label: 'بخش ۳ ستون ارزش‌های مزون' },
    ],
  },
  {
    id: 'contact',
    label: 'صفحه تماس با ما',
    previewRoute: 'contact',
    contentKeys: [
      { key: 'contact.title', label: 'تیتر صفحه تماس با ما' },
      { key: 'contact.subtitle', label: 'زیرتیتر صفحه تماس با ما' },
      { key: 'contact.infoTitle', label: 'عنوان باکس اطلاعات تماس' },
      { key: 'contact.addressLabel', label: 'برچسب نشانی مزون' },
      { key: 'contact.address', label: 'نشانی مزون' },
      { key: 'contact.phoneLabel', label: 'برچسب تلفن تماس' },
      { key: 'contact.phone', label: 'شماره تماس صفحه تماس با ما' },
      { key: 'contact.emailLabel', label: 'برچسب ایمیل' },
      { key: 'contact.email', label: 'آدرس ایمیل صفحه تماس با ما' },
      { key: 'contact.hoursLabel', label: 'برچسب ساعات پاسخگویی' },
      { key: 'contact.hoursValue', label: 'ساعات پاسخگویی' },
      { key: 'contact.formTitle', label: 'عنوان فرم ارسال پیام' },
      { key: 'contact.submitBtn', label: 'متن دکمه ارسال پیام' },
    ],
    elements: [
      { id: 'el:contact.infoCard', label: 'کل کارت اطلاعات تماس' },
      { id: 'el:contact.addressRow', label: 'ردیف نشانی مزون' },
      { id: 'el:contact.phoneRow', label: 'ردیف تلفن پشتیبانی' },
      { id: 'el:contact.emailRow', label: 'ردیف ایمیل' },
      { id: 'el:contact.hoursRow', label: 'ردیف ساعات پاسخگویی' },
      { id: 'el:contact.formCard', label: 'کارت فرم ارسال پیام' },
      { id: 'el:contact.submitBtn', label: 'دکمه ارسال پیام' },
    ],
  },
  {
    id: 'cart',
    label: 'صفحه سبد خرید',
    previewRoute: 'cart',
    contentKeys: [
      { key: 'cart.title', label: 'تیتر صفحه سبد خرید' },
      { key: 'cart.subtitle', label: 'زیرتیتر صفحه سبد خرید' },
      { key: 'cart.summaryTitle', label: 'عنوان باکس خلاصه فاکتور' },
      { key: 'cart.checkoutBtn', label: 'دکمه ادامه و ثبت سفارش' },
      { key: 'cart.continueBtn', label: 'دکمه ادامه خرید' },
      { key: 'cart.promoPlaceholder', label: 'متن راهنمای کد تخفیف' },
      { key: 'cart.promoApplyBtn', label: 'دکمه اعمال کد تخفیف' },
      { key: 'cart.emptyTitle', label: 'پیام خالی بودن سبد خرید' },
      { key: 'cart.emptyBody', label: 'توضیح خالی بودن سبد خرید' },
      { key: 'cart.emptyBtn', label: 'دکمه سبد خرید خالی' },
      { key: 'cart.recommendationsTitle', label: 'تیتر پیشنهادهای تکمیل استایل' },
    ],
    elements: [
      { id: 'el:cart.recommendations', label: 'بخش پیشنهادهای ویژه در سبد خرید' },
      { id: 'el:cart.promoForm', label: 'فرم وارد کردن کد تخفیف' },
      { id: 'el:cart.continueBtn', label: 'دکمه ادامه خرید' },
      { id: 'el:cart.brandCard', label: 'کارت برند پایین سبد خرید' },
      { id: 'el:cart.checkoutBtn', label: 'دکمه ثبت سفارش' },
    ],
  },
  {
    id: 'wishlist',
    label: 'صفحه علاقه‌مندی‌ها',
    previewRoute: 'wishlist',
    contentKeys: [
      { key: 'wishlist.title', label: 'تیتر صفحه علاقه‌مندی‌ها' },
      { key: 'wishlist.subtitle', label: 'زیرتیتر صفحه علاقه‌مندی‌ها' },
      { key: 'wishlist.addToCartBtn', label: 'دکمه انتقال به سبد خرید' },
      { key: 'wishlist.emptyTitle', label: 'تیتر لیست خالی علاقه‌مندی' },
      { key: 'wishlist.emptyBody', label: 'توضیح لیست خالی علاقه‌مندی' },
      { key: 'wishlist.emptyBtn', label: 'دکمه مشاهده کالکشن' },
    ],
    elements: [
      { id: 'el:wishlist.emptyTitle', label: 'تیتر لیست خالی' },
      { id: 'el:wishlist.emptyBody', label: 'متن لیست خالی' },
      { id: 'el:wishlist.emptyBtn', label: 'دکمه لیست خالی' },
    ],
  },
  {
    id: 'checkout',
    label: 'صفحه تسویه حساب',
    previewRoute: 'checkout',
    contentKeys: [
      { key: 'checkout.title', label: 'تیتر صفحه تسویه حساب' },
      { key: 'checkout.subtitle', label: 'زیرتیتر صفحه تسویه حساب' },
      { key: 'checkout.shippingTitle', label: 'عنوان بخش اطلاعات گیرنده' },
      { key: 'checkout.paymentTitle', label: 'عنوان بخش ارسال و درگاه' },
      { key: 'checkout.summaryTitle', label: 'عنوان مرور سفارش' },
      { key: 'checkout.submitBtn', label: 'دکمه پرداخت و ثبت نهایی' },
      { key: 'checkout.backBtn', label: 'دکمه بازگشت به سبد خرید' },
    ],
    elements: [
      { id: 'el:checkout.shippingTitle', label: 'عنوان فرم آدرس و گیرنده' },
      { id: 'el:checkout.paymentTitle', label: 'عنوان بخش روش پرداخت' },
      { id: 'el:checkout.summaryTitle', label: 'عنوان خلاصه سفارش' },
      { id: 'el:checkout.backBtn', label: 'دکمه بازگشت به سبد' },
      { id: 'el:checkout.brandCard', label: 'کارت معرفی برند در تسویه' },
      { id: 'el:checkout.trustStrip', label: 'نوار اعتماد پایین صفحه تسویه' },
      { id: 'el:checkout.submitBtn', label: 'دکمه پرداخت نهایی' },
    ],
  },
  {
    id: 'customer-account',
    label: 'پنل کاربری مشتریان',
    previewRoute: 'customer-account',
    contentKeys: [
      { key: 'account.title', label: 'تیتر پنل کاربری' },
      { key: 'account.subtitle', label: 'زیرتیتر پنل کاربری' },
      { key: 'account.welcomeBadge', label: 'نشان خوش‌آمدگویی پنل کاربری' },
      { key: 'account.logoutBtn', label: 'دکمه خروج از حساب کاربری' },
    ],
    elements: [
      { id: 'el:account.welcomeBadge', label: 'نشان باشگاه مشتریان' },
      { id: 'el:account.logoutBtn', label: 'دکمه خروج از حساب' },
      { id: 'el:account.brandCard', label: 'کارت برند داخل پنل کاربری' },
    ],
  },
  {
    id: 'cms',
    label: 'صفحات قوانین / FAQ (CMS)',
    previewRoute: 'cms',
    contentKeys: [
      { key: 'cms.breadcrumbHome', label: 'عنوان مسیر: خانه' },
      { key: 'cms.shopBtn', label: 'دکمه مشاهده محصولات' },
      { key: 'cms.backBtn', label: 'دکمه بازگشت به صفحه قبل' },
      { key: 'cms.sidebarTitle', label: 'عنوان باکس سایر صفحات' },
    ],
    elements: [
      { id: 'el:cms.shopBtn', label: 'دکمه مشاهده فروشگاه' },
      { id: 'el:cms.backBtn', label: 'دکمه بازگشت' },
      { id: 'el:cms.sidebar', label: 'ستون کناری سایر صفحات راهنما' },
    ],
  },
  {
    id: 'blog',
    label: 'مجله و وبلاگ',
    previewRoute: 'blog',
    contentKeys: [
      { key: 'blog.title', label: 'تیتر صفحه مجله و وبلاگ' },
      { key: 'blog.subtitle', label: 'زیرتیتر صفحه مجله و وبلاگ' },
    ],
    elements: [],
  },
  {
    id: 'footer',
    label: 'فوتر و نماد اینماد',
    toggleKey: 'showEnamadBadge',
    contentKeys: [
      { key: 'footer.tagline', label: 'توضیح برند در فوتر', multiline: true },
      { key: 'footer.quickLinksTitle', label: 'تیتر دسترسی سریع' },
      { key: 'footer.servicesTitle', label: 'تیتر خدمات مشتریان' },
      { key: 'footer.contactTitle', label: 'تیتر ارتباط با گالری' },
      { key: 'footer.phone', label: 'شماره تماس فوتر' },
      { key: 'footer.email', label: 'ایمیل فوتر' },
      { key: 'footer.address', label: 'نشانی فوتر' },
      { key: 'footer.copyright', label: 'متن کپی‌رایت فوتر' },
    ],
    elements: [
      { id: 'el:footer.brandCol', label: 'ستون اول فوتر (برند و توضیح)' },
      { id: 'el:footer.quickLinksCol', label: 'ستون دوم فوتر (دسترسی سریع)' },
      { id: 'el:footer.servicesCol', label: 'ستون سوم فوتر (خدمات مشتریان)' },
      { id: 'el:footer.contactCol', label: 'ستون چهارم فوتر (تماس با ما)' },
      { id: 'el:footer.copyright', label: 'متن کپی‌رایت پایین فوتر' },
      { id: 'el:footer.enamadBadge', label: 'کارت و نشان اینماد فوتر' },
    ],
  },
  {
    id: 'customer-auth',
    label: 'صفحه ورود کاربران',
    previewRoute: 'customer-auth',
    contentKeys: [
      { key: 'customer.auth.heroTitle', label: 'تیتر بالای صفحه ورود کاربران' },
      { key: 'customer.auth.heroSubtitle', label: 'زیرتیتر صفحه ورود کاربران', multiline: true },
      { key: 'customer.auth.loginCardTitle', label: 'عنوان کارت ورود کاربران' },
      { key: 'customer.auth.registerCardTitle', label: 'عنوان کارت ثبت‌نام کاربران' },
      { key: 'customer.auth.loginTabBtn', label: 'متن تب ورود به حساب' },
      { key: 'customer.auth.registerTabBtn', label: 'متن تب ثبت‌نام جدید' },
      { key: 'customer.auth.phoneLabel', label: 'برچسب شماره موبایل کاربران' },
      { key: 'customer.auth.passwordLabel', label: 'برچسب رمز عبور کاربران' },
      { key: 'customer.auth.otpSubmitBtn', label: 'دکمه ارسال کد پیامکی کاربران' },
      { key: 'customer.auth.otpVerifyBtn', label: 'دکمه تایید کد و ورود کاربران' },
      { key: 'customer.auth.passwordSubmitBtn', label: 'دکمه ورود با رمز کاربران' },
      { key: 'customer.auth.switchToPasswordBtn', label: 'دکمه تغییر به ورود با رمز' },
      { key: 'customer.auth.switchToOtpBtn', label: 'دکمه تغییر به ورود پیامکی' },
      { key: 'customer.auth.registerSubmitBtn', label: 'دکمه ثبت‌نام حساب کاربری' },
    ],
  },
  {
    id: 'admin-login',
    label: 'صفحه ورود مدیران',
    previewRoute: 'admin-login',
    contentKeys: [
      { key: 'admin.login.portalBadge', label: 'برچسب بالای صفحه ورود' },
      { key: 'admin.login.backBtn', label: 'دکمه بازگشت به فروشگاه' },
      { key: 'admin.login.brandTitle', label: 'عنوان برند داخل کارت ورود' },
      { key: 'admin.login.title', label: 'تیتر اصلی صفحه ورود' },
      { key: 'admin.login.subtitle', label: 'متن توضیحی صفحه ورود', multiline: true },
      { key: 'admin.login.phoneLabel', label: 'برچسب شماره موبایل مدیر' },
      { key: 'admin.login.passwordLabel', label: 'برچسب رمز عبور' },
      { key: 'admin.login.otpSubmitBtn', label: 'دکمه ارسال کد پیامکی' },
      { key: 'admin.login.otpVerifyBtn', label: 'دکمه تایید کد پیامکی' },
      { key: 'admin.login.passwordSubmitBtn', label: 'دکمه ورود با رمز عبور' },
      { key: 'admin.login.switchToPasswordBtn', label: 'دکمه تغییر به ورود با رمز' },
      { key: 'admin.login.switchToOtpBtn', label: 'دکمه تغییر به ورود پیامکی' },
      { key: 'admin.login.footerNote', label: 'متن امنیتی پایین صفحه ورود' },
    ],
  },
  {
    id: 'admin-panel',
    label: 'پنل مدیریت',
    previewRoute: 'admin-panel',
    contentKeys: [
      { key: 'admin.panel.brandTitle', label: 'نام برند در منوی کناری پنل' },
      { key: 'admin.panel.brandSubtitle', label: 'زیرعنوان منوی کناری پنل' },
      { key: 'admin.panel.headerSubtitlePrefix', label: 'متن زیرعنوان هدر بالای پنل' },
      { key: 'admin.panel.viewStoreBtn', label: 'متن دکمه مشاهده فروشگاه' },
      { key: 'admin.panel.logoutBtn', label: 'متن دکمه خروج امن' },
      { key: 'admin.panel.welcomeNote', label: 'نوار پیام راهنمای بالای پنل مدیریت' },
      { key: 'admin.clock.city', label: 'نام شهر کنار ساعت زنده هدر' },
      { key: 'admin.alerts.title', label: 'تیتر پنجره اعلان‌ها' },
      { key: 'admin.alerts.markRead', label: 'دکمه خوانده شد اعلان‌ها' },
      { key: 'admin.group.overview', label: 'عنوان گروه منو: نمای کلی و فروش' },
      { key: 'admin.group.catalog', label: 'عنوان گروه منو: کاتالوگ و انبار' },
      { key: 'admin.group.design', label: 'عنوان گروه منو: محتوا و طراحی' },
      { key: 'admin.group.relations', label: 'عنوان گروه منو: ارتباط و سئو' },
      { key: 'admin.group.finance', label: 'عنوان گروه منو: مالی و امنیت' },
      { key: 'admin.nav.dashboard', label: 'عنوان منو: داشبورد اصلی' },
      { key: 'admin.nav.orders', label: 'عنوان منو: مدیریت سفارش‌ها' },
      { key: 'admin.nav.customers', label: 'عنوان منو: مدیریت مشتریان' },
      { key: 'admin.nav.reports', label: 'عنوان منو: گزارش‌ها و تحلیل فروش' },
      { key: 'admin.nav.analytics', label: 'عنوان منو: Google Analytics 4' },
      { key: 'admin.nav.products', label: 'عنوان منو: مدیریت محصولات' },
      { key: 'admin.nav.external-apis', label: 'عنوان منو: API و محصولات خارجی' },
      { key: 'admin.nav.categories', label: 'عنوان منو: دسته‌بندی‌ها' },
      { key: 'admin.nav.discounts', label: 'عنوان منو: تخفیف‌ها و کمپین‌ها' },
      { key: 'admin.nav.shipping', label: 'عنوان منو: ارسال و تحویل' },
      { key: 'admin.nav.builder', label: 'عنوان منو: تغییرات ظاهری و صفحه‌ساز' },
      { key: 'admin.nav.pages', label: 'عنوان منو: صفحات و ترجمه‌ها' },
      { key: 'admin.nav.menus', label: 'عنوان منو: هدر، فوتر و منوها' },
      { key: 'admin.nav.relations', label: 'عنوان منو: ارتباط با مشتریان' },
      { key: 'admin.nav.seo', label: 'عنوان منو: سئو گوگل و فیدها' },
      { key: 'admin.nav.finance', label: 'عنوان منو: مالی و درگاه پرداخت' },
      { key: 'admin.nav.users', label: 'عنوان منو: کاربران، نقش‌ها و نشست' },
      { key: 'admin.nav.security', label: 'عنوان منو: امنیت، رسانه و بکاپ' },
      { key: 'admin.dash.title', label: 'تیتر داشبورد اجرایی' },
      { key: 'admin.dash.subtitle', label: 'زیرتیتر داشبورد اجرایی' },
      { key: 'admin.dash.btnAddProduct', label: 'دکمه افزودن محصول در داشبورد' },
      { key: 'admin.dash.btnCreateDiscount', label: 'دکمه ساخت تخفیف در داشبورد' },
      { key: 'admin.dash.btnViewOrders', label: 'دکمه مشاهده سفارش‌ها در داشبورد' },
      { key: 'admin.dash.btnEditHome', label: 'دکمه ویرایش صفحه اصلی در داشبورد' },
      { key: 'admin.dash.kpi.netProfitTitle', label: 'عنوان کارت سود خالص در داشبورد' },
      { key: 'admin.dash.kpi.inventoryTitle', label: 'عنوان کارت انبار در داشبورد' },
      { key: 'admin.dash.kpi.customersTitle', label: 'عنوان کارت مشتریان در داشبورد' },
      { key: 'admin.dash.chart.title', label: 'تیتر نمودار فروش در داشبورد' },
      { key: 'admin.dash.ordersStatus.title', label: 'تیتر وضعیت سفارش‌ها در داشبورد' },
      { key: 'admin.dash.ledger.title', label: 'تیتر خلاصه درآمد و هزینه‌ها' },
      { key: 'admin.dash.lowStock.title', label: 'تیتر هشدار موجودی در داشبورد' },
      { key: 'admin.dash.activity.title', label: 'تیتر فعالیت‌های اخیر در داشبورد' },
      { key: 'admin.tab.orders.title', label: 'تیتر بخش سفارش‌ها' },
      { key: 'admin.tab.customers.title', label: 'تیتر بخش مشتریان' },
      { key: 'admin.tab.products.title', label: 'تیتر بخش محصولات' },
      { key: 'admin.tab.categories.title', label: 'تیتر بخش دسته‌بندی‌ها' },
      { key: 'admin.tab.discounts.title', label: 'تیتر بخش تخفیف‌ها' },
      { key: 'admin.tab.reports.title', label: 'تیتر بخش گزارش‌ها' },
      { key: 'admin.tab.analytics.title', label: 'تیتر بخش آنالیتیکس' },
      { key: 'admin.tab.externalApis.title', label: 'تیتر بخش API و محصولات خارجی' },
      { key: 'admin.tab.pages.title', label: 'تیتر بخش صفحات و ترجمه‌ها' },
      { key: 'admin.tab.menus.title', label: 'تیتر بخش هدر و فوتر' },
      { key: 'admin.tab.shipping.title', label: 'تیتر بخش ارسال و تحویل' },
      { key: 'admin.tab.relations.title', label: 'تیتر بخش ارتباط با مشتریان' },
      { key: 'admin.tab.plugins.title', label: 'تیتر بخش سئو گوگل و فیدها' },
      { key: 'admin.tab.finance.title', label: 'تیتر بخش مالی و حسابداری' },
      { key: 'admin.tab.gateways.title', label: 'تیتر بخش درگاه‌های پرداخت' },
      { key: 'admin.tab.users.title', label: 'تیتر بخش کاربران و نقش‌ها' },
      { key: 'admin.tab.security.title', label: 'تیتر بخش امنیت و رسانه' },
    ],
  },
];

export const VisualPageBuilderTab: React.FC<VisualPageBuilderTabProps> = ({
  authToken,
  appearance,
  content,
  products,
  categories = [],
  cmsPages = [],
  scheduledBanners = [],
  actorName,
  previewAdminSession,
  onNotify,
  onSaveBuilderState,
  onSaveScheduledBanners,
  onSaveContentKey,
  onSaveCmsPage,
  onResetContent,
}) => {
  const [mode, setMode] = useState<BuilderMode>('appearance');
  const [viewport, setViewport] = useState<PreviewViewport>('desktop');
  const [sectionStyleViewport, setSectionStyleViewport] = useState<DeviceViewportKey>('desktop');
  useEffect(() => {
    setSectionStyleViewport(viewport);
  }, [viewport]);
  const [liveSectionId, setLiveSectionId] = useState<LiveSectionId>('hero');
  const [previewTarget, setPreviewTarget] = useState<LivePreviewRouteTarget>('home');
  const [iframeSrc, setIframeSrc] = useState<string>(() => buildLivePreviewIframeUrl('home'));
  const iframeReadyRef = React.useRef<boolean>(false);
  const previewTargetRef = React.useRef<LivePreviewRouteTarget>('home');
  const latestAppearanceRef = React.useRef<SiteAppearanceConfig>(appearance);
  latestAppearanceRef.current = appearance;
  const [autoPublishCanvas, setAutoPublishCanvas] = useState<boolean>(true);
  const [selectedCmsPageId, setSelectedCmsPageId] = useState<string>(() => cmsPages[0]?.id || '');
  const [activeHeroSlideIdx, setActiveHeroSlideIdx] = useState<number>(0);
  const [selectedCustomBlockId, setSelectedCustomBlockId] = useState<string | null>(
    () => appearance.customBlocks?.[0]?.id || null
  );
  const [iframeReloadKey, setIframeReloadKey] = useState(0);
  const iframeRef = React.useRef<HTMLIFrameElement | null>(null);
  const [draftSections, setDraftSections] = useState<VisualBuilderSection[]>(
    () =>
      appearance.visualSectionsDraft && appearance.visualSectionsDraft.length > 0
        ? appearance.visualSectionsDraft
        : appearance.visualSectionsPublished || []
  );
  const [undoStack, setUndoStack] = useState<SiteAppearanceConfig[]>([]);
  const [redoStack, setRedoStack] = useState<SiteAppearanceConfig[]>([]);
  const [canvasDisplayMode, setCanvasDisplayMode] = useState<'split' | 'canvas-only' | 'live-only'>('split');
  const [canvasInspectorTab, setCanvasInspectorTab] = useState<'widget' | 'live-section'>('widget');
  const [selectedTextPageId, setSelectedTextPageId] = useState<string>('home');
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
    draftSections[0]?.id || null
  );
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(
    draftSections[0]?.widgets[0]?.id || null
  );
  const [copiedStyles, setCopiedStyles] = useState<BuilderWidget['styles'] | null>(null);
  const [draggedSectionId, setDraggedSectionId] = useState<string | null>(null);
  const [scheduleDate, setScheduleDate] = useState(appearance.scheduledPublishAt || '');
  const [textSearch, setTextSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [uploadingFieldKey, setUploadingFieldKey] = useState<string | null>(null);
  const [uploadedImageDimsByKey, setUploadedImageDimsByKey] = useState<Record<string, ImagePixelDimensions>>({});
  const [isFullscreenPreview, setIsFullscreenPreview] = useState<boolean>(false);
  const [selectedLiveElement, setSelectedLiveElement] = useState<{
    elementId: string;
    contentKey?: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    if (!isFullscreenPreview) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setIsFullscreenPreview(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreenPreview]);

  const effectiveUploadToken = authToken || previewAdminSession?.token;

  const dynamicCategories = React.useMemo(() => {
    const defaults: Array<{ slug: string; name: string }> = [
      { slug: 'women', name: 'پوشاک زنانه' },
      { slug: 'men', name: 'پوشاک مردانه' },
      { slug: 'bags-shoes', name: 'کیف و کفش' },
      { slug: 'accessories', name: 'اکسسوری' },
    ];
    const map = new Map<string, string>(defaults.map((d) => [d.slug, d.name]));
    for (const c of categories) {
      if (c.active !== false && !c.parentId && c.slug) {
        map.set(c.slug, c.name);
      }
    }
    return Array.from(map.entries()).map(([slug, name]) => ({ slug, name }));
  }, [categories]);

  useEffect(() => {
    if (cmsPages.length > 0 && !cmsPages.some((p) => p.id === selectedCmsPageId)) {
      setSelectedCmsPageId(cmsPages[0].id);
    }
  }, [cmsPages, selectedCmsPageId]);

  useEffect(() => {
    const incoming =
      appearance.visualSectionsDraft && appearance.visualSectionsDraft.length > 0
        ? appearance.visualSectionsDraft
        : appearance.visualSectionsPublished || [];
    setDraftSections((prev) =>
      JSON.stringify(prev) === JSON.stringify(incoming) ? prev : incoming
    );
    setScheduleDate(appearance.scheduledPublishAt || '');
  }, [
    appearance.visualSectionsDraft,
    appearance.visualSectionsPublished,
    appearance.scheduledPublishAt,
  ]);

  const notify = React.useCallback(
    (msg: string, type: 'success' | 'error' | 'info' = 'success') => {
      setFeedback(msg);
      onNotify?.(msg, type);
      window.setTimeout(() => setFeedback((curr) => (curr === msg ? null : curr)), 4500);
    },
    [onNotify]
  );

  const handlePersistentImageUpload = React.useCallback(
    async (
      e: React.ChangeEvent<HTMLInputElement>,
      fieldKey: string,
      onLoaded: (url: string) => void,
      successMsg = 'فایل تصویر با موفقیت روی سرور آپلود و ذخیره شد.',
      slotKey?: ImageSlotGuideKey
    ) => {
      const inputEl = e.target;
      const file = inputEl.files?.[0];
      if (!file) return;
      setUploadingFieldKey(fieldKey);
      try {
        const res = await uploadAdminMediaFile(file, effectiveUploadToken, { addToLibrary: true });
        if (!res.ok || !res.url) {
          notify(res.error || 'خطا در آپلود فایل.', 'error');
          return;
        }
        if (res.dimensions) {
          setUploadedImageDimsByKey((prev) => ({ ...prev, [fieldKey]: res.dimensions! }));
        }
        onLoaded(res.url);
        const dimMsg =
          slotKey && res.dimensions
            ? formatUploadedImageDimensionNotice(slotKey, res.dimensions, viewport)
            : res.dimensions
            ? `${successMsg} (${toPersianDigits(res.dimensions.width)} × ${toPersianDigits(res.dimensions.height)} px)`
            : successMsg;
        notify(dimMsg, 'success');
      } finally {
        setUploadingFieldKey(null);
        inputEl.value = '';
      }
    },
    [effectiveUploadToken, notify, viewport]
  );

  const handleDeleteUploadedMedia = React.useCallback(
    async (
      currentUrl: string | undefined,
      onCleared: () => void,
      deletedMsg = 'تصویر با موفقیت حذف شد.'
    ) => {
      if (currentUrl && isLocalUploadUrl(currentUrl)) {
        await deleteAdminMediaFile(currentUrl, effectiveUploadToken).catch(() => {});
      }
      onCleared();
      notify(deletedMsg, 'success');
    },
    [effectiveUploadToken, notify]
  );

  const pushTargetViewToIframe = React.useCallback(
    (targetWin: Window, target: LivePreviewRouteTarget) => {
      if (target === 'admin-login' || target === 'admin-panel') {
        targetWin.postMessage(
          {
            type: 'SHAM_PREVIEW_VIEW',
            previewView: target === 'admin-login' ? 'login' : 'panel',
            ...(previewAdminSession ? { adminSession: previewAdminSession } : {}),
          },
          window.location.origin
        );
      } else {
        const pageMap: Record<
          Exclude<LivePreviewRouteTarget, 'admin-login' | 'admin-panel'>,
          PageId
        > = {
          home: 'home',
          shop: 'shop',
          product: 'product',
          about: 'about',
          contact: 'contact',
          cms: 'cms',
          blog: 'blog',
          cart: 'cart',
          wishlist: 'wishlist',
          checkout: 'checkout',
          'customer-account': 'account',
          'customer-auth': 'account',
        };
        const page = pageMap[target] || 'home';
        targetWin.postMessage(
          {
            type: 'SHAM_NAVIGATE_PAGE',
            page,
            ...(target === 'customer-auth'
              ? { previewView: 'login' }
              : target === 'customer-account'
              ? { previewView: 'account' }
              : {}),
          },
          window.location.origin
        );
      }
    },
    [previewAdminSession]
  );

  const syncPreviewIframe = React.useCallback(() => {
    try {
      const targetWin = iframeRef.current?.contentWindow;
      if (!targetWin) return;
      const currentTarget = previewTargetRef.current;
      const isAdminTarget = currentTarget === 'admin-login' || currentTarget === 'admin-panel';
      targetWin.postMessage(
        {
          type: 'SHAM_PREVIEW_SYNC',
          appearance,
          content,
          products,
          categories,
          cmsPages,
          scheduledBanners,
          viewport,
          ...(isAdminTarget && previewAdminSession ? { adminSession: previewAdminSession } : {}),
        },
        window.location.origin
      );
      if (iframeReadyRef.current) {
        pushTargetViewToIframe(targetWin, currentTarget);
      }
    } catch {
      // ignore iframe sync errors
    }
  }, [
    appearance,
    categories,
    cmsPages,
    content,
    previewAdminSession,
    products,
    pushTargetViewToIframe,
    scheduledBanners,
    viewport,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      syncPreviewIframe();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [syncPreviewIframe]);

  const updateElementStyleForViewport = React.useCallback(
    (elementId: string, targetViewport: DeviceViewportKey, patch: ViewportGeometryOverride) => {
      const cur = latestAppearanceRef.current;
      const existing = cur.elementStyles?.[elementId] || {};
      const nextStyle: SectionStyleOverride =
        targetViewport === 'desktop'
          ? { ...existing, ...patch }
          : targetViewport === 'mobile'
            ? { ...existing, mobile: { ...(existing.mobile || {}), ...patch } }
            : { ...existing, tablet: { ...(existing.tablet || {}), ...patch } };
      onSaveBuilderState(
        {
          ...cur,
          elementStyles: {
            ...(cur.elementStyles || {}),
            [elementId]: nextStyle,
          },
        },
        `تغییر مکان و ابعاد المان در نمای ${targetViewport === 'mobile' ? 'موبایل' : targetViewport === 'tablet' ? 'تبلت' : 'دسکتاپ'}`
      );
    },
    [onSaveBuilderState]
  );

  const resetElementStyleForViewport = React.useCallback(
    (elementId: string, targetViewport: DeviceViewportKey) => {
      const cur = latestAppearanceRef.current;
      const nextMap = { ...(cur.elementStyles || {}) };
      const existing = nextMap[elementId];
      if (!existing) return;
      if (targetViewport === 'desktop') {
        delete nextMap[elementId];
      } else {
        const copy = { ...existing };
        if (targetViewport === 'mobile') delete copy.mobile;
        else delete copy.tablet;
        nextMap[elementId] = copy;
      }
      onSaveBuilderState({ ...cur, elementStyles: nextMap }, 'ریست مکان و ابعاد المان');
    },
    [onSaveBuilderState]
  );

  const updateMediaFrameForKey = React.useCallback(
    (frameKey: string, nextFrame: ResponsiveMediaFrame) => {
      const cur = latestAppearanceRef.current;
      onSaveBuilderState(
        {
          ...cur,
          mediaFrames: {
            ...(cur.mediaFrames || {}),
            [frameKey]: nextFrame,
          },
        },
        'تنظیم ابعاد واکنش‌گرا و دستی تصویر'
      );
    },
    [onSaveBuilderState]
  );

  const triggerPreviewStartupAd = React.useCallback(() => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'SHAM_PREVIEW_STARTUP_AD', open: true },
        window.location.origin
      );
    } catch {
      // ignore
    }
  }, []);

  const quickPickLiveElements = React.useMemo(() => {
    const items: Array<{ elementId: string; contentKey?: string; label: string }> = [
      { elementId: 'el:hero.slide-1.title', contentKey: 'hero.slide1.title', label: 'تیتر اصلی بنر (Hero)' },
      { elementId: 'el:hero.slide-1.subtitle', contentKey: 'hero.slide1.subtitle', label: 'زیرتیتر بنر اصلی' },
      { elementId: 'el:hero.slide-1.cta', contentKey: 'hero.slide1.cta', label: 'دکمه بنر اصلی (Hero CTA)' },
      { elementId: 'el:story.title', contentKey: 'story.title', label: 'عنوان داستان ما' },
      { elementId: 'el:story.cta', contentKey: 'story.cta', label: 'دکمه داستان ما' },
      { elementId: 'el:curated.title', contentKey: 'curated.title', label: 'عنوان کالکشن منتخب' },
      { elementId: 'el:newsletter.title', contentKey: 'newsletter.title', label: 'عنوان خبرنامه' },
      { elementId: 'el:about.ctaBtn', contentKey: 'about.ctaBtn', label: 'دکمه صفحه درباره ما' },
      { elementId: 'el:footer.copyright', contentKey: 'footer.copyright', label: 'کپی‌رایت فوتر' },
    ];
    for (const sec of LIVE_SECTIONS) {
      for (const el of sec.elements || []) {
        if (!items.some((x) => x.elementId === el.id)) {
          items.push({ elementId: el.id, label: `${el.label} (${sec.label})` });
        }
      }
    }
    return items;
  }, []);

  const navigatePreviewTo = React.useCallback(
    (target: LivePreviewRouteTarget, skipSectionSync = false) => {
      const prevTarget = previewTargetRef.current;
      previewTargetRef.current = target;
      setPreviewTarget(target);

      const isAdminGroup = (t: LivePreviewRouteTarget) => t === 'admin-login' || t === 'admin-panel';
      const isStoreGroup = (t: LivePreviewRouteTarget) =>
        t === 'home' ||
        t === 'shop' ||
        t === 'product' ||
        t === 'about' ||
        t === 'contact' ||
        t === 'cms' ||
        t === 'cart' ||
        t === 'wishlist' ||
        t === 'checkout' ||
        t === 'customer-account' ||
        t === 'customer-auth';

      const targetWin = iframeRef.current?.contentWindow;
      const canSwitchInPlace =
        iframeReadyRef.current &&
        targetWin &&
        ((isAdminGroup(prevTarget) && isAdminGroup(target)) ||
          (isStoreGroup(prevTarget) && isStoreGroup(target)));

      if (canSwitchInPlace && targetWin) {
        pushTargetViewToIframe(targetWin, target);
      } else {
        iframeReadyRef.current = false;
        const nextUrl = buildLivePreviewIframeUrl(target);
        setIframeSrc((prev) => {
          if (prev === nextUrl) {
            setIframeReloadKey((k) => k + 1);
          }
          return nextUrl;
        });
      }

      if (!skipSectionSync) {
        const targetToSectionMap: Partial<Record<LivePreviewRouteTarget, LiveSectionId>> = {
          shop: 'shop',
          product: 'product',
          about: 'about',
          contact: 'contact',
          cms: 'cms',
          cart: 'cart',
          wishlist: 'wishlist',
          checkout: 'checkout',
          'customer-account': 'customer-account',
          'customer-auth': 'customer-auth',
          'admin-login': 'admin-login',
          'admin-panel': 'admin-panel',
        };
        const mapped = targetToSectionMap[target];
        if (mapped) {
          setLiveSectionId(mapped);
        } else if (
          [
            'shop',
            'product',
            'about',
            'contact',
            'cms',
            'cart',
            'wishlist',
            'checkout',
            'customer-account',
            'customer-auth',
            'admin-login',
            'admin-panel',
          ].includes(liveSectionId)
        ) {
          setLiveSectionId('hero');
        }
      }
    },
    [liveSectionId, pushTargetViewToIframe]
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data as
        | {
            type?: string;
            key?: string;
            value?: string;
            sectionId?: string;
            elementId?: string;
            contentKey?: string;
            label?: string;
            viewport?: DeviceViewportKey;
            patch?: ViewportGeometryOverride;
            hide?: boolean;
            cmsPage?: CmsPage;
          }
        | undefined;
      if (!msg) return;
      if (msg.type === 'SHAM_LIVE_READY') {
        iframeReadyRef.current = true;
        const targetWin = iframeRef.current?.contentWindow;
        if (targetWin) {
          pushTargetViewToIframe(targetWin, previewTargetRef.current);
        }
        syncPreviewIframe();
      } else if (
        msg.type === 'SHAM_LIVE_CONTENT_UPDATE' &&
        typeof msg.key === 'string' &&
        typeof msg.value === 'string'
      ) {
        onSaveContentKey(msg.key, msg.value);
        notify('متن بخش انتخاب‌شده به صورت زنده ذخیره شد.');
      } else if (msg.type === 'SHAM_LIVE_CMS_UPDATE' && msg.cmsPage && msg.cmsPage.id) {
        onSaveCmsPage?.(msg.cmsPage);
        notify(`صفحه «${msg.cmsPage.title}» ذخیره شد.`);
      } else if (msg.type === 'SHAM_LIVE_TOGGLE_HIDE' && typeof msg.elementId === 'string') {
        const currentApp = latestAppearanceRef.current;
        const nextHidden = toggleHiddenElementMap(
          currentApp.hiddenElements,
          msg.elementId,
          typeof msg.hide === 'boolean' ? msg.hide : undefined
        );
        onSaveBuilderState(
          { ...currentApp, hiddenElements: nextHidden },
          msg.hide ? 'حذف / مخفی‌سازی المان در پیش‌نمایش زنده' : 'بازگردانی المان در پیش‌نمایش زنده'
        );
        notify(
          msg.hide
            ? 'المان از نمای سایت حذف و فوراً ذخیره شد.'
            : 'المان با موفقیت به سایت بازگردانده شد.'
        );
      } else if (msg.type === 'SHAM_LIVE_SELECT_SECTION' && typeof msg.sectionId === 'string') {
        const valid = LIVE_SECTIONS.find((s) => s.id === msg.sectionId);
        if (valid) {
          setLiveSectionId(valid.id);
          if (valid.previewRoute && previewTargetRef.current !== valid.previewRoute) {
            navigatePreviewTo(valid.previewRoute, true);
          }
          notify(`بخش «${valid.label}» برای ویرایش انتخاب شد.`);
        }
      } else if (msg.type === 'SHAM_LIVE_SELECT_ELEMENT' && typeof msg.elementId === 'string') {
        setSelectedLiveElement({
          elementId: msg.elementId,
          contentKey: msg.contentKey,
          label: msg.label || msg.elementId,
        });
      } else if (
        msg.type === 'SHAM_LIVE_UPDATE_ELEMENT_STYLE' &&
        typeof msg.elementId === 'string' &&
        msg.patch
      ) {
        updateElementStyleForViewport(msg.elementId, msg.viewport || viewport, msg.patch);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [
    navigatePreviewTo,
    notify,
    onSaveBuilderState,
    onSaveCmsPage,
    onSaveContentKey,
    pushTargetViewToIframe,
    syncPreviewIframe,
    updateElementStyleForViewport,
    viewport,
  ]);

  const pushAppearanceWithHistory = React.useCallback(
    (nextAppearance: SiteAppearanceConfig, summary: string) => {
      const currentApp = latestAppearanceRef.current;
      setUndoStack((prev) => [...prev.slice(-24), currentApp]);
      setRedoStack([]);
      if (nextAppearance.visualSectionsDraft) {
        setDraftSections(nextAppearance.visualSectionsDraft);
      }
      onSaveBuilderState(nextAppearance, summary);
    },
    [onSaveBuilderState]
  );

  const commitDraft = (nextSections: VisualBuilderSection[], persist = true) => {
    const currentApp = latestAppearanceRef.current;
    setUndoStack((prev) => [
      ...prev.slice(-24),
      { ...currentApp, visualSectionsDraft: draftSections },
    ]);
    setRedoStack([]);
    setDraftSections(nextSections);
    if (persist) {
      onSaveBuilderState(
        {
          ...currentApp,
          visualSectionsDraft: nextSections,
          ...(autoPublishCanvas ? { visualSectionsPublished: nextSections } : {}),
        },
        autoPublishCanvas ? 'به‌روزرسانی و انتشار لحظه‌ای چیدمان صفحه‌ساز' : 'به‌روزرسانی لحظه‌ای چیدمان صفحه‌ساز'
      );
    }
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevApp = undoStack[undoStack.length - 1];
    const currentApp = { ...latestAppearanceRef.current, visualSectionsDraft: draftSections };
    setRedoStack((r) => [...r, currentApp]);
    setUndoStack((u) => u.slice(0, -1));
    const prevSections =
      prevApp.visualSectionsDraft || prevApp.visualSectionsPublished || [];
    setDraftSections(prevSections);
    onSaveBuilderState(
      {
        ...prevApp,
        visualSectionsDraft: prevSections,
        ...(autoPublishCanvas ? { visualSectionsPublished: prevSections } : {}),
      },
      'بازگشت به مرحله قبل (Undo)'
    );
    notify('آخرین تغییر به مرحله قبل بازگردانده شد.');
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextApp = redoStack[redoStack.length - 1];
    const currentApp = { ...latestAppearanceRef.current, visualSectionsDraft: draftSections };
    setUndoStack((u) => [...u, currentApp]);
    setRedoStack((r) => r.slice(0, -1));
    const nextSections =
      nextApp.visualSectionsDraft || nextApp.visualSectionsPublished || [];
    setDraftSections(nextSections);
    onSaveBuilderState(
      {
        ...nextApp,
        visualSectionsDraft: nextSections,
        ...(autoPublishCanvas ? { visualSectionsPublished: nextSections } : {}),
      },
      'انجام مجدد تغییر (Redo)'
    );
    notify('تغییر مجدداً اعمال شد.');
  };

  const activeSection =
    draftSections.find((s) => s.id === selectedSectionId) || draftSections[0] || null;

  const activeWidget =
    activeSection?.widgets.find((w) => w.id === selectedWidgetId) ||
    activeSection?.widgets[0] ||
    null;

  const createWidget = (
    item: (typeof WIDGET_PALETTE)[number]['items'][number]
  ): BuilderWidget => ({
    id: `w-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    type: item.type,
    title: item.defaultTitle,
    body: item.defaultBody,
    buttonText: item.type === 'button-banner' ? 'مشاهده و خرید' : undefined,
    buttonPage: 'shop',
    imageUrl:
      item.type === 'image' || item.type === 'slider'
        ? '/src/assets/images/hero_celestial_model_1796324212337.jpg'
        : undefined,
    items:
      item.type === 'accordion-faq'
        ? [
            { title: 'شرایط تعویض سایز چگونه است؟', subtitle: 'تا ۷ روز پس از تحویل امکان تعویض رایگان وجود دارد.' },
            { title: 'زمان ارسال سفارش چقدر است؟', subtitle: 'تهران ۱ روز کاری و سایر شهرها ۲ تا ۴ روز کاری.' },
          ]
        : item.type === 'feature-list'
        ? [
            { title: 'پارچه‌های اصیل و طبیعی', subtitle: 'ابریشم، کتان و پشم مرینوس با دوخت مزونی' },
            { title: 'بسته‌بندی هدیه اختصاصی', subtitle: 'ارسال با جعبه ویژه شَـم گالری' },
          ]
        : undefined,
    styles: {
      bgColor: item.type === 'button-banner' ? '#0A1830' : '#FFFFFF',
      textColor: item.type === 'button-banner' ? '#FAF5EC' : '#142542',
      accentColor: '#C99E67',
      paddingPx: 20,
      borderRadiusPx: 16,
      fontSizePx: 15,
      textAlign: 'right',
    },
  });

  const handleAddSectionWithColumns = (cols: 1 | 2 | 3) => {
    const firstWidget = createWidget(WIDGET_PALETTE[0].items[0]);
    const newSec: VisualBuilderSection = {
      id: `sec-${Date.now()}`,
      name: `بخش جدید (${toPersianDigits(cols)} ستونه)`,
      placement: 'hero-after',
      columns: cols,
      visible: true,
      bgColor: '#FAF5EC',
      paddingY: 24,
      widgets: [firstWidget],
    };
    const next = [...draftSections, newSec];
    commitDraft(next);
    setSelectedSectionId(newSec.id);
    setSelectedWidgetId(firstWidget.id);
    notify('بخش جدید به بوم صفحه‌ساز اضافه شد.');
  };

  const handleDropWidgetToSection = (
    item: (typeof WIDGET_PALETTE)[number]['items'][number]
  ) => {
    const w = createWidget(item);
    if (!activeSection) {
      const sec: VisualBuilderSection = {
        id: `sec-${Date.now()}`,
        name: `بخش ${item.label}`,
        placement: 'hero-after',
        columns: 1,
        visible: true,
        bgColor: '#FAF5EC',
        paddingY: 24,
        widgets: [w],
      };
      commitDraft([...draftSections, sec]);
      setSelectedSectionId(sec.id);
      setSelectedWidgetId(w.id);
      return;
    }
    const next = draftSections.map((s) =>
      s.id === activeSection.id ? { ...s, widgets: [...s.widgets, w] } : s
    );
    commitDraft(next);
    setSelectedWidgetId(w.id);
    notify(`المان «${item.label}» اضافه شد.`);
  };

  const handleSaveDraft = () => {
    const rev: BuilderRevision = {
      id: `rev-${Date.now()}`,
      savedAt: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
      author: actorName,
      note: 'ذخیره پیش‌نویس صفحه‌ساز بصری',
      published: false,
      sections: draftSections,
    };
    onSaveBuilderState(
      {
        ...appearance,
        visualSectionsDraft: draftSections,
        builderRevisions: [rev, ...(appearance.builderRevisions || [])].slice(0, 20),
      },
      'ذخیره پیش‌نویس صفحه‌ساز بصری'
    );
    notify('پیش‌نویس در تاریخچه نسخه‌ها ذخیره شد (هنوز روی سایت منتشر نشده است).');
  };

  const handlePublish = () => {
    const rev: BuilderRevision = {
      id: `rev-${Date.now()}`,
      savedAt: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
      author: actorName,
      note: 'انتشار نهایی روی فروشگاه',
      published: true,
      sections: draftSections,
    };
    onSaveBuilderState(
      {
        ...appearance,
        visualSectionsDraft: draftSections,
        visualSectionsPublished: draftSections,
        scheduledPublishAt: scheduleDate || undefined,
        builderRevisions: [rev, ...(appearance.builderRevisions || [])].slice(0, 20),
      },
      'انتشار تغییرات صفحه‌ساز روی فروشگاه زنده'
    );
    notify('تغییرات با یک کلیک روی فروشگاه زنده منتشر شد!');
  };

  const handleSaveSectionAsTemplate = (sec: VisualBuilderSection) => {
    const nextTemplates = [...(appearance.savedTemplates || []), { ...sec, id: `tpl-${Date.now()}` }];
    onSaveBuilderState(
      {
        ...appearance,
        visualSectionsDraft: draftSections,
        savedTemplates: nextTemplates,
      },
      `ذخیره الگوی آماده «${sec.name}»`
    );
    notify(`بخش «${sec.name}» به عنوان الگوی آماده ذخیره شد.`);
  };

  const updateSelectedSection = (patch: Partial<VisualBuilderSection>) => {
    if (!activeSection) return;
    commitDraft(
      draftSections.map((s) => (s.id === activeSection.id ? { ...s, ...patch } : s))
    );
  };

  const updateSelectedWidget = (patch: Partial<BuilderWidget>) => {
    if (!activeSection || !activeWidget) return;
    commitDraft(
      draftSections.map((s) =>
        s.id === activeSection.id
          ? {
              ...s,
              widgets: s.widgets.map((w) =>
                w.id === activeWidget.id ? { ...w, ...patch } : w
              ),
            }
          : s
      )
    );
  };

  const filteredTextFields = useMemo(() => {
    const q = textSearch.trim().toLowerCase();
    return EDITABLE_FIELDS_META.filter(
      (f) =>
        !q ||
        f.label.toLowerCase().includes(q) ||
        f.section.toLowerCase().includes(q) ||
        (content[f.key] || '').toLowerCase().includes(q)
    );
  }, [textSearch, content]);

  const previewWidthClass =
    viewport === 'mobile'
      ? 'max-w-[390px] mx-auto'
      : viewport === 'tablet'
      ? 'max-w-[768px] mx-auto'
      : 'w-full';

  return (
    <div className="space-y-5">
      {/* Top Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'appearance', label: 'تغییرات ظاهری و ویرایش زنده سایت', icon: Palette },
            { id: 'canvas', label: 'بوم بصری سه‌ستونه (Elementor)', icon: LayoutTemplate },
            { id: 'texts', label: 'ویرایش سریع متون سایت (CMS)', icon: Type },
            { id: 'revisions', label: 'تاریخچه نسخه‌ها و بازگشت', icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id as BuilderMode)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                  mode === tab.id
                    ? 'bg-[#0A1830] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-[#C99E67]" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {feedback && (
            <span className="text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
              {feedback}
            </span>
          )}
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={autoPublishCanvas}
              onChange={(e) => setAutoPublishCanvas(e.target.checked)}
            />
            <span>انتشار لحظه‌ای بوم روی سایت</span>
          </label>
          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            aria-label="بازگشت به مرحله قبل (Undo)"
            className="p-2 rounded-lg border border-slate-200 bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            aria-label="انجام مجدد (Redo)"
            className="p-2 rounded-lg border border-slate-200 bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 bg-white font-bold text-slate-800 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>ذخیره پیش‌نویس</span>
          </button>
          <button
            type="button"
            onClick={handlePublish}
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer"
          >
            <Send className="w-3.5 h-3.5 text-[#C99E67]" />
            <span>انتشار زنده</span>
          </button>
        </div>
      </div>

      {/* MODE 1: 3-Pane Live Interactive Visual Elementor Canvas */}
      {mode === 'canvas' && (() => {
        const quickPaletteItems = {
          text: WIDGET_PALETTE[0].items[1],
          heading: WIDGET_PALETTE[0].items[0],
          image: WIDGET_PALETTE[1].items[0],
          button: WIDGET_PALETTE[2].items[1],
        };
        const activeLiveCanvasSection =
          LIVE_SECTIONS.find((s) => s.id === liveSectionId) || LIVE_SECTIONS[3];
        const liveCanvasSectionStyle: SectionStyleOverride =
          (appearance.sectionStyles && appearance.sectionStyles[activeLiveCanvasSection.id]) || {};

        const addWidgetDirectToSection = (
          targetSecId: string,
          item: (typeof WIDGET_PALETTE)[number]['items'][number]
        ) => {
          const w = createWidget(item);
          const next = draftSections.map((s) =>
            s.id === targetSecId ? { ...s, widgets: [...s.widgets, w] } : s
          );
          commitDraft(next);
          setSelectedSectionId(targetSecId);
          setSelectedWidgetId(w.id);
          setCanvasInspectorTab('widget');
          notify(`المان «${item.label}» به بخش اضافه شد.`);
        };

        const addCustomSiteBoxQuick = (presetFormat: CustomElementorBlock['layoutFormat'] = 'card') => {
          const newBlock: CustomElementorBlock = {
            id: `blk-${Date.now()}`,
            badgeText: 'باکس جدید سایت',
            title: presetFormat === 'minimal' ? 'اعلان ویژه فروشگاه شَـم' : 'باکس طراحی‌شده در بوم زنده',
            body: 'متن، تصویر، دکمه و لینک این باکس را در ستون تنظیمات پیشرفته ویرایش کنید.',
            buttonText: 'مشاهده و خرید',
            buttonPage: 'shop',
            buttonCategory: 'all',
            placement: presetFormat === 'minimal' ? 'header-top' : 'hero-after',
            variant: presetFormat === 'minimal' ? 'announcement-bar' : 'promo-banner',
            layoutFormat: presetFormat,
            bgColor: '#0A1830',
            textColor: '#FAF5EC',
            accentColor: '#C99E67',
            paddingPx: 24,
            borderRadiusPx: 20,
            fontSizePx: 15,
            textAlign: 'right',
            visible: true,
          };
          pushAppearanceWithHistory(
            {
              ...appearance,
              customBlocks: [...(appearance.customBlocks || []), newBlock],
            },
            'افزودن باکس زنده جدید از بوم بصری'
          );
          setSelectedCustomBlockId(newBlock.id);
          notify('باکس زنده به صفحه اصلی سایت اضافه شد.');
        };

        return (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* PANE 1 (Right in RTL): Widgets Palette, Quick Site Boxes & Layout Templates */}
            <div className="xl:col-span-3 bg-white border border-slate-200 rounded-2xl p-4 space-y-4 text-xs max-h-[860px] overflow-y-auto">
              <div className="space-y-2 pb-3 border-b border-slate-100">
                <p className="font-extrabold text-slate-900">افزودن بخش یا باکس با کلیک موس</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {([1, 2, 3] as const).map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => {
                        handleAddSectionWithColumns(col);
                        setCanvasInspectorTab('widget');
                      }}
                      className="py-2 rounded-xl bg-slate-100 hover:bg-[#0A1830] hover:text-white font-bold cursor-pointer transition"
                    >
                      {toPersianDigits(col)} ستونه
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => addCustomSiteBoxQuick('card')}
                  className="w-full py-2 px-3 rounded-xl bg-[#C99E67]/20 hover:bg-[#C99E67]/35 border border-[#C99E67]/50 text-[#0A1830] font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>افزودن باکس / بنر زنده روی سایت</span>
                </button>
              </div>

              <div className="space-y-3">
                <p className="font-extrabold text-slate-900">المان‌ها (کلیک یا Drag با موس به بخش)</p>
                {WIDGET_PALETTE.map((grp) => (
                  <div key={grp.group} className="space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-500">{grp.group}</p>
                    <div className="grid grid-cols-1 gap-1.5">
                      {grp.items.map((item) => (
                        <button
                          key={item.type}
                          type="button"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('widget-type', item.type);
                          }}
                          onClick={() => {
                            handleDropWidgetToSection(item);
                            setCanvasInspectorTab('widget');
                          }}
                          className="w-full text-right px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 font-bold text-slate-800 flex items-center justify-between cursor-pointer"
                        >
                          <span>{item.label}</span>
                          <Plus className="w-3.5 h-3.5 text-[#A87D47]" />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Saved Templates with Manual Delete */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="font-extrabold text-slate-900">
                  الگوهای ذخیره‌شده ({toPersianDigits((appearance.savedTemplates || []).length)})
                </p>
                {(appearance.savedTemplates || []).length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    هر بخش را می‌توانید به عنوان الگوی آماده ذخیره و مجدداً استفاده کنید.
                  </p>
                ) : (
                  (appearance.savedTemplates || []).map((tpl) => (
                    <div
                      key={tpl.id}
                      className="flex items-center gap-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const cloned: VisualBuilderSection = {
                            ...tpl,
                            id: `sec-${Date.now()}`,
                            widgets: tpl.widgets.map((w) => ({
                              ...w,
                              id: `w-${Date.now()}-${Math.floor(Math.random() * 999)}`,
                            })),
                          };
                          commitDraft([...draftSections, cloned]);
                          notify(`الگوی «${tpl.name}» به بوم اضافه شد.`);
                        }}
                        className="flex-1 text-right px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 font-bold text-amber-900 cursor-pointer truncate"
                      >
                        + درج «{tpl.name}»
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          pushAppearanceWithHistory(
                            {
                              ...appearance,
                              savedTemplates: (appearance.savedTemplates || []).filter(
                                (x) => x.id !== tpl.id
                              ),
                            },
                            `حذف الگوی «${tpl.name}»`
                          );
                          notify(`الگوی «${tpl.name}» حذف شد.`);
                        }}
                        aria-label={`حذف الگوی ${tpl.name}`}
                        title="حذف الگو"
                        className="p-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* PANE 2 (Center): Live Interactive Site Preview + Interactive Canvas */}
            <div className="xl:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs">
                <div className="space-y-1">
                  <span className="font-extrabold text-slate-900 block">
                    نمایش و تغییرات زنده سایت + بوم بصری تعاملی
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'split', label: 'نمایش زنده + بوم المان‌ها' },
                        { id: 'live-only', label: 'فقط پیش‌نمایش زنده سایت' },
                        { id: 'canvas-only', label: 'فقط بوم المان‌ها' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setCanvasDisplayMode(m.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          canvasDisplayMode === m.id
                            ? 'bg-[#C99E67] text-[#0A1830]'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  {[
                    { id: 'desktop', label: 'دسکتاپ', icon: Monitor },
                    { id: 'tablet', label: 'تبلت', icon: Tablet },
                    { id: 'mobile', label: 'موبایل', icon: Smartphone },
                  ].map((vp) => {
                    const Icon = vp.icon;
                    return (
                      <button
                        key={vp.id}
                        type="button"
                        onClick={() => setViewport(vp.id as PreviewViewport)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                          viewport === vp.id ? 'bg-[#0A1830] text-white' : 'text-slate-600'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{vp.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* LIVE STOREFRONT INTERACTIVE PREVIEW IN CANVAS CENTER */}
              {(canvasDisplayMode === 'split' || canvasDisplayMode === 'live-only') && (
                <div
                  data-testid="canvas-live-preview-box"
                  className="space-y-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-extrabold text-[#0A1830]">
                      پیش‌نمایش زنده سایت (روی هر متن کلیک کنید یا دکمه حذف × بزنید):
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {(
                        [
                          { id: 'home', label: 'خانه' },
                          { id: 'shop', label: 'فروشگاه' },
                          { id: 'product', label: 'محصول' },
                          { id: 'about', label: 'درباره ما' },
                          { id: 'contact', label: 'تماس با ما' },
                          { id: 'cart', label: 'سبد خرید' },
                          { id: 'checkout', label: 'تسویه' },
                        ] as Array<{ id: LivePreviewRouteTarget; label: string }>
                      ).map((rt) => (
                        <button
                          key={rt.id}
                          type="button"
                          onClick={() => {
                            navigatePreviewTo(rt.id);
                            setCanvasInspectorTab('live-section');
                          }}
                          className={`px-2 py-0.5 rounded-md font-bold cursor-pointer ${
                            previewTarget === rt.id
                              ? 'bg-[#0A1830] text-[#F5DFB5]'
                              : 'bg-white border border-slate-200 text-slate-700'
                          }`}
                        >
                          {rt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className={`${previewWidthClass} rounded-xl overflow-hidden border border-slate-300 bg-[#08152C]`}>
                    <iframe
                      key={`canvas-${iframeReloadKey}-${iframeSrc}`}
                      ref={iframeRef}
                      src={iframeSrc}
                      title="پیش‌نمایش تعاملی زنده بوم بصری"
                      onLoad={syncPreviewIframe}
                      className={`w-full bg-white border-0 ${
                        canvasDisplayMode === 'live-only' ? 'h-[620px]' : 'h-[400px]'
                      }`}
                    />
                  </div>

                  <LiveElementTransformInspector
                    selectedElement={selectedLiveElement}
                    viewport={viewport}
                    elementStyles={appearance.elementStyles}
                    hiddenElements={appearance.hiddenElements}
                    contentValue={
                      selectedLiveElement?.contentKey
                        ? content[selectedLiveElement.contentKey] || ''
                        : undefined
                    }
                    quickPickElements={quickPickLiveElements}
                    onSelectElement={(picked) => {
                      setSelectedLiveElement(picked);
                      try {
                        iframeRef.current?.contentWindow?.postMessage(
                          { type: 'SHAM_SELECT_LIVE_ELEMENT', elementId: picked?.elementId || null },
                          window.location.origin
                        );
                      } catch {
                        // ignore
                      }
                    }}
                    onPatchElementStyle={updateElementStyleForViewport}
                    onResetElementStyle={resetElementStyleForViewport}
                    onToggleHideElement={(elementId, hide) => {
                      const nextHidden = toggleHiddenElementMap(
                        latestAppearanceRef.current.hiddenElements,
                        elementId,
                        hide
                      );
                      onSaveBuilderState(
                        { ...latestAppearanceRef.current, hiddenElements: nextHidden },
                        hide ? 'مخفی‌سازی المان در پیش‌نمایش' : 'بازگردانی المان در پیش‌نمایش'
                      );
                    }}
                    onUpdateTextValue={onSaveContentKey}
                  />
                </div>
              )}

              {/* INTERACTIVE MOUSE-DRIVEN SECTIONS & ELEMENTS CANVAS */}
              {(canvasDisplayMode === 'split' || canvasDisplayMode === 'canvas-only') && (
                <div className={`${previewWidthClass} space-y-4 transition-all`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-extrabold text-slate-900">
                      بخش‌ها و المان‌های بوم ({toPersianDigits(draftSections.length)})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAddSectionWithColumns(2)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0A1830] text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-[#C99E67]" />
                      <span>بخش جدید</span>
                    </button>
                  </div>

                  {draftSections.length === 0 ? (
                    <div className="p-8 rounded-2xl border-2 border-dashed border-slate-300 text-center text-xs text-slate-500 space-y-3">
                      <p>از ستون ویجت‌ها یا دکمه‌های زیر با کلیک موس اولین بخش را اضافه کنید:</p>
                      <div className="flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAddSectionWithColumns(1)}
                          className="px-3 py-1.5 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer"
                        >
                          + افزودن بخش تک‌ستونه
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddSectionWithColumns(2)}
                          className="px-3 py-1.5 rounded-xl bg-[#C99E67] text-[#0A1830] font-bold cursor-pointer"
                        >
                          + افزودن بخش دوستونه
                        </button>
                      </div>
                    </div>
                  ) : (
                    draftSections.map((sec, secIdx) => {
                      const isSecSelected = activeSection?.id === sec.id;
                      const gridColsClass =
                        sec.columns === 3
                          ? 'grid-cols-1 md:grid-cols-3'
                          : sec.columns === 2
                          ? 'grid-cols-1 md:grid-cols-2'
                          : 'grid-cols-1';
                      return (
                        <div
                          key={sec.id}
                          draggable
                          onDragStart={() => setDraggedSectionId(sec.id)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            const widgetType = e.dataTransfer.getData('widget-type') as BuilderWidgetType;
                            if (widgetType) {
                              const found = WIDGET_PALETTE.flatMap((g) => g.items).find(
                                (i) => i.type === widgetType
                              );
                              if (found) {
                                addWidgetDirectToSection(sec.id, found);
                              }
                              return;
                            }
                            if (draggedSectionId && draggedSectionId !== sec.id) {
                              const from = draftSections.findIndex((x) => x.id === draggedSectionId);
                              const to = draftSections.findIndex((x) => x.id === sec.id);
                              const copy = [...draftSections];
                              const [moved] = copy.splice(from, 1);
                              copy.splice(to, 0, moved);
                              commitDraft(copy);
                              setDraggedSectionId(null);
                            }
                          }}
                          onClick={() => {
                            setSelectedSectionId(sec.id);
                            setCanvasInspectorTab('widget');
                          }}
                          style={{ backgroundColor: sec.bgColor, paddingBlock: `${sec.paddingY}px` }}
                          className={`rounded-2xl px-4 border-2 transition cursor-pointer space-y-3 ${
                            isSecSelected ? 'border-[#0A1830]' : 'border-slate-200'
                          } ${!sec.visible ? 'opacity-50' : ''}`}
                        >
                          {/* Section Mini Controls */}
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white/95 px-3 py-1.5 rounded-xl border border-slate-200">
                            <span className="font-extrabold text-slate-900">
                              {sec.name} · {PLACEMENT_LABELS[sec.placement]}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={secIdx === 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const copy = [...draftSections];
                                  [copy[secIdx], copy[secIdx - 1]] = [copy[secIdx - 1], copy[secIdx]];
                                  commitDraft(copy);
                                }}
                                className="p-1 rounded bg-slate-100 disabled:opacity-40 cursor-pointer"
                                aria-label="انتقال بخش به بالا"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={secIdx === draftSections.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const copy = [...draftSections];
                                  [copy[secIdx], copy[secIdx + 1]] = [copy[secIdx + 1], copy[secIdx]];
                                  commitDraft(copy);
                                }}
                                className="p-1 rounded bg-slate-100 disabled:opacity-40 cursor-pointer"
                                aria-label="انتقال بخش به پایین"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const dup: VisualBuilderSection = {
                                    ...sec,
                                    id: `sec-${Date.now()}`,
                                    name: `${sec.name} (کپی)`,
                                    widgets: sec.widgets.map((w) => ({
                                      ...w,
                                      id: `w-${Date.now()}-${Math.floor(Math.random() * 999)}`,
                                    })),
                                  };
                                  commitDraft([...draftSections, dup]);
                                }}
                                className="p-1 rounded bg-slate-100 cursor-pointer"
                                title="تکثیر بخش"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSaveSectionAsTemplate(sec);
                                }}
                                className="p-1 rounded bg-slate-100 cursor-pointer"
                                title="ذخیره به عنوان الگو"
                              >
                                <BookmarkPlus className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  commitDraft(
                                    draftSections.map((x) =>
                                      x.id === sec.id ? { ...x, visible: !x.visible } : x
                                    )
                                  );
                                }}
                                className="p-1 rounded bg-slate-100 cursor-pointer"
                                title="مخفی/نمایش"
                              >
                                {sec.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  commitDraft(draftSections.filter((x) => x.id !== sec.id));
                                  notify(`بخش «${sec.name}» حذف شد.`);
                                }}
                                className="p-1 rounded text-rose-600 bg-rose-50 cursor-pointer"
                                title="حذف بخش"
                                aria-label={`حذف بخش ${sec.name}`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {/* Widgets Grid Inside Section */}
                          <div className={`grid ${gridColsClass} gap-3`}>
                            {sec.widgets.map((w, wIdx) => {
                              const wSelected = activeWidget?.id === w.id && isSecSelected;
                              return (
                                <div
                                  key={w.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedSectionId(sec.id);
                                    setSelectedWidgetId(w.id);
                                    setCanvasInspectorTab('widget');
                                  }}
                                  style={{
                                    backgroundColor: w.styles.bgColor,
                                    color: w.styles.textColor,
                                    padding: `${w.styles.paddingPx}px`,
                                    borderRadius: `${w.styles.borderRadiusPx}px`,
                                    textAlign: w.styles.textAlign,
                                    fontSize: `${w.styles.fontSizePx}px`,
                                  }}
                                  className={`relative group border transition cursor-pointer space-y-2 ${
                                    wSelected
                                      ? 'ring-2 ring-[#C99E67] border-[#C99E67]'
                                      : 'border-slate-200/80'
                                  }`}
                                >
                                  {/* Direct Mouse Widget Mini Toolbar */}
                                  <div className="flex items-center justify-end gap-1 mb-1">
                                    <button
                                      type="button"
                                      disabled={wIdx === 0}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const widgetsCopy = [...sec.widgets];
                                        [widgetsCopy[wIdx], widgetsCopy[wIdx - 1]] = [
                                          widgetsCopy[wIdx - 1],
                                          widgetsCopy[wIdx],
                                        ];
                                        commitDraft(
                                          draftSections.map((s) =>
                                            s.id === sec.id ? { ...s, widgets: widgetsCopy } : s
                                          )
                                        );
                                      }}
                                      aria-label="جابجایی به راست/بالا"
                                      className="p-1 rounded bg-slate-100 text-slate-700 disabled:opacity-35 cursor-pointer"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const dupW: BuilderWidget = {
                                          ...w,
                                          id: `w-${Date.now()}-${Math.floor(Math.random() * 999)}`,
                                          title: `${w.title} (کپی)`,
                                        };
                                        commitDraft(
                                          draftSections.map((s) =>
                                            s.id === sec.id ? { ...s, widgets: [...s.widgets, dupW] } : s
                                          )
                                        );
                                        setSelectedSectionId(sec.id);
                                        setSelectedWidgetId(dupW.id);
                                      }}
                                      title="تکثیر المان"
                                      className="p-1 rounded bg-slate-100 text-slate-700 cursor-pointer"
                                    >
                                      <Copy className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        commitDraft(
                                          draftSections.map((s) =>
                                            s.id === sec.id
                                              ? {
                                                  ...s,
                                                  widgets: s.widgets.filter((item) => item.id !== w.id),
                                                }
                                              : s
                                          )
                                        );
                                        notify(`المان «${w.title}» حذف شد.`);
                                      }}
                                      aria-label={`حذف المان ${w.title}`}
                                      title="حذف المان"
                                      className="p-1 rounded bg-rose-50 text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>

                                  {w.badgeText && (
                                    <span className="inline-block px-2 py-0.5 rounded bg-black/10 text-[10px] font-bold">
                                      {w.badgeText}
                                    </span>
                                  )}
                                  <p className="font-extrabold">{w.title}</p>
                                  <p className="text-xs opacity-85 leading-relaxed">{w.body}</p>
                                  {w.imageUrl && (
                                    <img
                                      src={w.imageUrl}
                                      alt={w.title}
                                      className="w-full h-32 object-cover rounded-xl"
                                    />
                                  )}
                                  {w.type === 'products-grid' && (
                                    <div className="grid grid-cols-2 gap-2 pt-1">
                                      {products.slice(0, 2).map((pr) => (
                                        <div
                                          key={pr.id}
                                          className="p-2 rounded-lg bg-slate-50 text-slate-900 text-[11px]"
                                        >
                                          <p className="font-bold truncate">{pr.name}</p>
                                          <p className="text-[#A87D47] font-bold">{formatToman(pr.price)}</p>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  {w.buttonText && (
                                    <span
                                      style={{ backgroundColor: w.styles.accentColor }}
                                      className="inline-block px-3.5 py-1.5 rounded-full text-xs font-bold text-white"
                                    >
                                      {w.buttonText}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Quick Mouse-Driven Add Element Inside Section */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-black/5 text-[11px]">
                            <span className="font-bold text-slate-600 ml-1">افزودن با موس به این بخش:</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                addWidgetDirectToSection(sec.id, quickPaletteItems.text);
                              }}
                              className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#0A1830] font-bold text-slate-800 cursor-pointer"
                            >
                              + باکس متن
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                addWidgetDirectToSection(sec.id, quickPaletteItems.image);
                              }}
                              className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#0A1830] font-bold text-slate-800 cursor-pointer"
                            >
                              + تصویر
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                addWidgetDirectToSection(sec.id, quickPaletteItems.button);
                              }}
                              className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#0A1830] font-bold text-slate-800 cursor-pointer"
                            >
                              + دکمه و بنر
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                addWidgetDirectToSection(sec.id, WIDGET_PALETTE[2].items[0]);
                              }}
                              className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#0A1830] font-bold text-slate-800 cursor-pointer"
                            >
                              + گرید محصول
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* PANE 3 (Left in RTL): Advanced Inspector Beside Live Preview */}
            <div className="xl:col-span-3 bg-white border border-slate-200 rounded-2xl p-4 space-y-4 text-xs max-h-[860px] overflow-y-auto">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => setCanvasInspectorTab('widget')}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                    canvasInspectorTab === 'widget'
                      ? 'bg-[#0A1830] text-white'
                      : 'text-slate-600'
                  }`}
                >
                  تنظیمات المان و بخش بوم
                </button>
                <button
                  type="button"
                  onClick={() => setCanvasInspectorTab('live-section')}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                    canvasInspectorTab === 'live-section'
                      ? 'bg-[#0A1830] text-white'
                      : 'text-slate-600'
                  }`}
                >
                  بخش زنده سایت ({activeLiveCanvasSection.label})
                </button>
              </div>

              {canvasInspectorTab === 'live-section' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <span className="font-extrabold text-slate-900">
                      تنظیمات پیشرفته «{activeLiveCanvasSection.label}»
                    </span>
                    <select
                      value={activeLiveCanvasSection.id}
                      onChange={(e) => {
                        const sec = LIVE_SECTIONS.find((x) => x.id === e.target.value);
                        if (sec) {
                          setLiveSectionId(sec.id);
                          if (sec.previewRoute) navigatePreviewTo(sec.previewRoute, true);
                        }
                      }}
                      className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-bold"
                    >
                      {LIVE_SECTIONS.filter((s) => s.id !== 'global').map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {activeLiveCanvasSection.toggleKey && (
                    <button
                      type="button"
                      onClick={() =>
                        pushAppearanceWithHistory(
                          {
                            ...appearance,
                            [activeLiveCanvasSection.toggleKey!]:
                              appearance[activeLiveCanvasSection.toggleKey!] === false,
                          },
                          `تغییر نمایش بخش «${activeLiveCanvasSection.label}»`
                        )
                      }
                      className={`w-full py-2 rounded-xl font-bold border cursor-pointer ${
                        appearance[activeLiveCanvasSection.toggleKey] !== false
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {appearance[activeLiveCanvasSection.toggleKey] !== false
                        ? `حذف کامل بخش «${activeLiveCanvasSection.label}»`
                        : `بازگردانی بخش «${activeLiveCanvasSection.label}»`}
                    </button>
                  )}

                  {activeLiveCanvasSection.contentKeys.map((fld) => (
                    <div key={fld.key}>
                      <label className="block font-semibold text-slate-600 mb-1">{fld.label}</label>
                      <input
                        type="text"
                        value={content[fld.key] ?? DEFAULT_SITE_CONTENT[fld.key] ?? ''}
                        onChange={(e) => onSaveContentKey(fld.key, e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                      />
                    </div>
                  ))}

                  {(() => {
                    const effectiveCanvasStyle = mergeElementStyleForViewport(
                      liveCanvasSectionStyle,
                      sectionStyleViewport
                    );
                    const patchCanvasSectionStyle = (patch: Partial<SectionStyleOverride>) => {
                      const currentSection = liveCanvasSectionStyle;
                      const nextSection: SectionStyleOverride =
                        sectionStyleViewport === 'desktop'
                          ? { ...currentSection, ...patch }
                          : {
                              ...currentSection,
                              [sectionStyleViewport]: {
                                ...(currentSection[sectionStyleViewport] || {}),
                                ...patch,
                              },
                            };
                      pushAppearanceWithHistory(
                        {
                          ...appearance,
                          sectionStyles: {
                            ...(appearance.sectionStyles || {}),
                            [activeLiveCanvasSection.id]: nextSection,
                          },
                        },
                        `تغییر استایل ${sectionStyleViewport === 'mobile' ? 'موبایل' : sectionStyleViewport === 'tablet' ? 'تبلت' : 'دسکتاپ'} ${activeLiveCanvasSection.label}`
                      );
                    };

                    return (
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-700">تنظیمات دستگاه:</span>
                          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-[10px]">
                            {(
                              [
                                { id: 'desktop', label: 'دسکتاپ' },
                                { id: 'tablet', label: 'تبلت' },
                                { id: 'mobile', label: 'موبایل' },
                              ] as const
                            ).map((d) => (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() => setSectionStyleViewport(d.id)}
                                className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                                  sectionStyleViewport === d.id
                                    ? 'bg-[#0A1830] text-[#F5DFB5]'
                                    : 'text-slate-600'
                                }`}
                              >
                                {d.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold">
                            <span className="text-[11px]">رنگ زمینه</span>
                            <input
                              type="color"
                              value={effectiveCanvasStyle.bgColor || '#FAF5EC'}
                              onChange={(e) => patchCanvasSectionStyle({ bgColor: e.target.value })}
                              className="w-6 h-5 rounded cursor-pointer"
                            />
                          </label>
                          <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold">
                            <span className="text-[11px]">رنگ متن</span>
                            <input
                              type="color"
                              value={effectiveCanvasStyle.textColor || '#142542'}
                              onChange={(e) => patchCanvasSectionStyle({ textColor: e.target.value })}
                              className="w-6 h-5 rounded cursor-pointer"
                            />
                          </label>
                        </div>
                        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-bold cursor-pointer">
                          <span>مخفی کردن بخش در نمای {sectionStyleViewport === 'mobile' ? 'موبایل' : sectionStyleViewport === 'tablet' ? 'تبلت' : 'دسکتاپ'}</span>
                          <input
                            type="checkbox"
                            checked={Boolean(effectiveCanvasStyle.hideOnViewport)}
                            onChange={(e) =>
                              patchCanvasSectionStyle({ hideOnViewport: e.target.checked })
                            }
                            className="accent-[#0A1830]"
                          />
                        </label>
                      </div>
                    );
                  })()}

                  {activeLiveCanvasSection.elements && activeLiveCanvasSection.elements.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <p className="font-extrabold text-slate-800">حذف / بازگردانی جزئیات بخش:</p>
                      {activeLiveCanvasSection.elements.map((el) => {
                        const hidden = isElementHidden(appearance, el.id);
                        return (
                          <div
                            key={el.id}
                            className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                          >
                            <span className={`text-[11px] font-bold ${hidden ? 'line-through text-slate-400' : ''}`}>
                              {el.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const nextHidden = toggleHiddenElementMap(
                                  appearance.hiddenElements,
                                  el.id,
                                  !hidden
                                );
                                pushAppearanceWithHistory(
                                  { ...appearance, hiddenElements: nextHidden },
                                  hidden ? `بازگردانی ${el.label}` : `حذف ${el.label}`
                                );
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                hidden ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {hidden ? 'بازگردانی' : 'حذف'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {activeSection ? (
                    <div className="space-y-3 pb-3 border-b border-slate-100">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-slate-800">تنظیمات بخش: {activeSection.name}</p>
                        <button
                          type="button"
                          onClick={() => {
                            commitDraft(draftSections.filter((x) => x.id !== activeSection.id));
                            notify(`بخش «${activeSection.name}» حذف شد.`);
                          }}
                          className="p-1 rounded bg-rose-50 text-rose-600 cursor-pointer"
                          title="حذف بخش"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">نام بخش</label>
                        <input
                          type="text"
                          value={activeSection.name}
                          onChange={(e) => updateSelectedSection({ name: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">محل نمایش در سایت</label>
                        <select
                          value={activeSection.placement}
                          onChange={(e) =>
                            updateSelectedSection({ placement: e.target.value as BlockPlacement })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                        >
                          {(Object.keys(PLACEMENT_LABELS) as BlockPlacement[]).map((pl) => (
                            <option key={pl} value={pl}>
                              {PLACEMENT_LABELS[pl]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">ستون‌ها</label>
                          <select
                            value={activeSection.columns}
                            onChange={(e) =>
                              updateSelectedSection({ columns: Number(e.target.value) as 1 | 2 | 3 })
                            }
                            className="w-full px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                          >
                            <option value={1}>۱ ستون</option>
                            <option value={2}>۲ ستون</option>
                            <option value={3}>۳ ستون</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">فاصله عمودی</label>
                          <input
                            type="number"
                            dir="ltr"
                            value={activeSection.paddingY}
                            onChange={(e) =>
                              updateSelectedSection({
                                paddingY: Math.max(0, Math.min(120, Number(e.target.value) || 0)),
                              })
                            }
                            className="w-full px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">زمینه بخش</label>
                          <input
                            type="color"
                            value={activeSection.bgColor}
                            onChange={(e) => updateSelectedSection({ bgColor: e.target.value })}
                            className="w-full h-8 rounded border border-slate-200 cursor-pointer"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">
                          صفحات نمایش (خالی = همه صفحات سایت)
                        </label>
                        <div className="flex flex-wrap gap-1 bg-slate-50 p-2 rounded-lg border border-slate-200">
                          {TARGET_PAGE_OPTIONS.map((pg) => {
                            const selectedPages = activeSection.targetPages || [];
                            const checked = selectedPages.includes(pg.id);
                            return (
                              <label
                                key={pg.id}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
                                  checked
                                    ? 'bg-[#0A1830] text-[#F5DFB5] border-[#0A1830]'
                                    : 'bg-white text-slate-700 border-slate-200'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    const nextPages = e.target.checked
                                      ? [...selectedPages, pg.id]
                                      : selectedPages.filter((p) => p !== pg.id);
                                    updateSelectedSection({ targetPages: nextPages });
                                  }}
                                  className="sr-only"
                                />
                                <span>{pg.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-slate-400">ابتدا یک بخش را انتخاب یا اضافه کنید.</p>
                  )}

                  {activeWidget && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-slate-800">تنظیمات پیشرفته المان</p>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setCopiedStyles(activeWidget.styles)}
                            title="کپی استایل"
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer"
                          >
                            <ClipboardCopy className="w-3.5 h-3.5" />
                          </button>
                          {copiedStyles && (
                            <button
                              type="button"
                              onClick={() => updateSelectedWidget({ styles: { ...copiedStyles } })}
                              title="چسباندن استایل کپی‌شده"
                              className="p-1.5 rounded-lg bg-amber-100 text-amber-800 cursor-pointer"
                            >
                              <ClipboardPaste className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (!activeSection) return;
                              commitDraft(
                                draftSections.map((s) =>
                                  s.id === activeSection.id
                                    ? { ...s, widgets: s.widgets.filter((w) => w.id !== activeWidget.id) }
                                    : s
                                )
                              );
                            }}
                            title="حذف ویجت"
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">نشان / برچسب بالایی (اختیاری)</label>
                        <input
                          type="text"
                          value={activeWidget.badgeText || ''}
                          onChange={(e) => updateSelectedWidget({ badgeText: e.target.value })}
                          placeholder="مثلاً: کالکشن جدید"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">عنوان</label>
                        <input
                          type="text"
                          value={activeWidget.title}
                          onChange={(e) => updateSelectedWidget({ title: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">متن</label>
                        <textarea
                          rows={2}
                          value={activeWidget.body}
                          onChange={(e) => updateSelectedWidget({ body: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">متن دکمه (اختیاری)</label>
                        <input
                          type="text"
                          value={activeWidget.buttonText || ''}
                          onChange={(e) => updateSelectedWidget({ buttonText: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">مقصد صفحه دکمه</label>
                          <select
                            value={activeWidget.buttonPage || 'shop'}
                            onChange={(e) =>
                              updateSelectedWidget({ buttonPage: e.target.value as PageId })
                            }
                            className="w-full px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                          >
                            <option value="shop">فروشگاه</option>
                            <option value="home">صفحه اصلی</option>
                            <option value="about">درباره ما</option>
                            <option value="contact">تماس با ما</option>
                            <option value="cart">سبد خرید</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-600 mb-1">دسته‌بندی</label>
                          <select
                            value={activeWidget.buttonCategory || 'all'}
                            onChange={(e) =>
                              updateSelectedWidget({
                                buttonCategory: e.target.value as CategoryKey | 'all',
                              })
                            }
                            className="w-full px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                          >
                            <option value="all">همه محصولات</option>
                            {dynamicCategories.map((cat) => (
                              <option key={cat.slug} value={cat.slug}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-600 mb-1">لینک مستقیم دکمه (اختیاری)</label>
                        <input
                          type="text"
                          dir="ltr"
                          value={activeWidget.buttonUrl || ''}
                          onChange={(e) => updateSelectedWidget({ buttonUrl: e.target.value })}
                          placeholder="/shop یا https://..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="block font-semibold text-slate-600">لینک یا آپلود تصویر (اختیاری)</label>
                        <ImageSlotPixelGuide
                          slotKey="canvas-widget"
                          activeViewport={viewport}
                          uploadedDims={uploadedImageDimsByKey['canvas-widget']}
                          compact
                        />
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            dir="ltr"
                            value={activeWidget.imageUrl || ''}
                            onChange={(e) => updateSelectedWidget({ imageUrl: e.target.value })}
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left"
                          />
                          <label className="px-2 py-1.5 rounded-lg bg-slate-100 border border-slate-300 font-bold cursor-pointer shrink-0">
                            {uploadingFieldKey === 'canvas-widget' ? 'در حال آپلود...' : 'آپلود'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={uploadingFieldKey === 'canvas-widget'}
                              onChange={(e) =>
                                void handlePersistentImageUpload(
                                  e,
                                  'canvas-widget',
                                  (url) => updateSelectedWidget({ imageUrl: url }),
                                  'تصویر ویجت با موفقیت روی سرور ذخیره شد.',
                                  'canvas-widget'
                                )
                              }
                            />
                          </label>
                          {activeWidget.imageUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleDeleteUploadedMedia(
                                  activeWidget.imageUrl,
                                  () => updateSelectedWidget({ imageUrl: '' }),
                                  'تصویر ویجت حذف شد.'
                                )
                              }
                              title="حذف تصویر"
                              aria-label="حذف تصویر ویجت"
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {(activeWidget.type === 'image' || Boolean(activeWidget.imageUrl)) && (
                        <ResponsiveMediaFrameControls
                          label="سایز و تصویر ویجت در هر ۳ دستگاه"
                          slotKey="canvas-widget"
                          frame={activeWidget.mediaFrame}
                          activeViewport={viewport}
                          uploadedDims={uploadedImageDimsByKey['canvas-widget']}
                          authToken={effectiveUploadToken}
                          fallbackImageUrl={activeWidget.imageUrl}
                          onNotify={notify}
                          onChange={(mediaFrame) => updateSelectedWidget({ mediaFrame })}
                        />
                      )}

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] text-slate-500">پس‌زمینه</label>
                          <input
                            type="color"
                            value={activeWidget.styles.bgColor}
                            onChange={(e) =>
                              updateSelectedWidget({
                                styles: { ...activeWidget.styles, bgColor: e.target.value },
                              })
                            }
                            className="w-full h-7 rounded cursor-pointer"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500">رنگ متن</label>
                          <input
                            type="color"
                            value={activeWidget.styles.textColor}
                            onChange={(e) =>
                              updateSelectedWidget({
                                styles: { ...activeWidget.styles, textColor: e.target.value },
                              })
                            }
                            className="w-full h-7 rounded cursor-pointer"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-500">رنگ دکمه</label>
                          <input
                            type="color"
                            value={activeWidget.styles.accentColor}
                            onChange={(e) =>
                              updateSelectedWidget({
                                styles: { ...activeWidget.styles, accentColor: e.target.value },
                              })
                            }
                            className="w-full h-7 rounded cursor-pointer"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-slate-600">فاصله داخلی (px)</label>
                          <input
                            type="number"
                            dir="ltr"
                            value={activeWidget.styles.paddingPx}
                            onChange={(e) =>
                              updateSelectedWidget({
                                styles: {
                                  ...activeWidget.styles,
                                  paddingPx: Math.max(0, Number(e.target.value) || 0),
                                },
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-slate-50 border border-slate-200 text-left"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-600">اندازه قلم (px)</label>
                          <input
                            type="number"
                            dir="ltr"
                            value={activeWidget.styles.fontSizePx}
                            onChange={(e) =>
                              updateSelectedWidget({
                                styles: {
                                  ...activeWidget.styles,
                                  fontSizePx: Math.max(11, Number(e.target.value) || 15),
                                },
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-slate-50 border border-slate-200 text-left"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-slate-600">انحنای گوشه (px)</label>
                          <input
                            type="number"
                            dir="ltr"
                            value={activeWidget.styles.borderRadiusPx}
                            onChange={(e) =>
                              updateSelectedWidget({
                                styles: {
                                  ...activeWidget.styles,
                                  borderRadiusPx: Math.max(0, Math.min(48, Number(e.target.value) || 0)),
                                },
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-slate-50 border border-slate-200 text-left"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-600">تراز متن</label>
                          <select
                            value={activeWidget.styles.textAlign}
                            onChange={(e) =>
                              updateSelectedWidget({
                                styles: {
                                  ...activeWidget.styles,
                                  textAlign: e.target.value as 'right' | 'center' | 'left',
                                },
                              })
                            }
                            className="w-full px-2 py-1 rounded bg-slate-50 border border-slate-200"
                          >
                            <option value="right">راست</option>
                            <option value="center">وسط</option>
                            <option value="left">چپ</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-bold cursor-pointer">
                          <span>مخفی در موبایل</span>
                          <input
                            type="checkbox"
                            checked={Boolean(activeWidget.styles.hideOnMobile)}
                            onChange={(e) =>
                              updateSelectedWidget({
                                styles: { ...activeWidget.styles, hideOnMobile: e.target.checked },
                              })
                            }
                          />
                        </label>
                        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-bold cursor-pointer">
                          <span>مخفی در دسکتاپ</span>
                          <input
                            type="checkbox"
                            checked={Boolean(activeWidget.styles.hideOnDesktop)}
                            onChange={(e) =>
                              updateSelectedWidget({
                                styles: { ...activeWidget.styles, hideOnDesktop: e.target.checked },
                              })
                            }
                          />
                        </label>
                      </div>

                      <BoxButtonGeometryControls
                        title="اندازه و جابه‌جایی دستی ویجت و دکمه (X/Y)"
                        mode="widget-pct"
                        value={activeWidget.styles}
                        onChange={(patch) =>
                          updateSelectedWidget({
                            styles: { ...activeWidget.styles, ...patch },
                          })
                        }
                      />

                      {/* Scheduled Publish */}
                      <div className="pt-2 border-t border-slate-100 space-y-1.5">
                        <label className="flex items-center gap-1 font-bold text-slate-700">
                          <Clock className="w-3.5 h-3.5 text-[#A87D47]" />
                          <span>زمان‌بندی انتشار خودکار (اختیاری)</span>
                        </label>
                        <JalaliDatePicker
                          value={scheduleDate}
                          onChange={setScheduleDate}
                          includeTime
                          allowClear
                          ariaLabel="زمان‌بندی انتشار خودکار"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })()}

      {/* MODE 2: Per-Page Quick Text & Link Editor */}
      {mode === 'texts' && (() => {
        const TEXT_PAGES: Array<{
          id: string;
          label: string;
          sections: string[];
        }> = [
          {
            id: 'home',
            label: 'صفحه اصلی (خانه)',
            sections: ['برند و هدر', 'ناوبری', 'بخش هیرو', 'داستان برند', 'نوار اعتماد', 'محصولات منتخب', 'خبرنامه'],
          },
          { id: 'shop', label: 'فروشگاه', sections: ['صفحه فروشگاه'] },
          { id: 'product', label: 'جزئیات محصول', sections: ['صفحه محصول'] },
          { id: 'cart', label: 'سبد خرید', sections: ['سبد خرید'] },
          { id: 'checkout', label: 'تسویه حساب', sections: ['تسویه حساب'] },
          { id: 'account', label: 'پنل کاربری', sections: ['پنل کاربری'] },
          { id: 'wishlist', label: 'علاقه‌مندی‌ها', sections: ['علاقه‌مندی‌ها'] },
          { id: 'about', label: 'درباره ما', sections: ['درباره ما'] },
          { id: 'contact', label: 'تماس با ما', sections: ['تماس با ما'] },
          { id: 'blog', label: 'مجله و وبلاگ', sections: ['وبلاگ'] },
          { id: 'footer', label: 'فوتر و اینماد', sections: ['فوتر'] },
          { id: 'cms', label: 'صفحات داخلی CMS', sections: [] },
          { id: 'customer-auth', label: 'ورود کاربران', sections: ['صفحه ورود کاربران'] },
          { id: 'admin-login', label: 'ورود مدیران', sections: ['صفحه ورود مدیران'] },
          { id: 'admin-panel', label: 'پنل مدیریت', sections: ['پنل مدیریت'] },
          { id: 'all', label: 'همه صفحات', sections: [] },
        ];

        const activeTextPage = TEXT_PAGES.find((p) => p.id === selectedTextPageId) || TEXT_PAGES[0];
        const pageFilteredFields = filteredTextFields.filter(
          (f) => selectedTextPageId === 'all' || activeTextPage.sections.includes(f.section)
        );
        const heroSlidesForTexts = appearance.heroSlides || [];
        const updateSectionLinkOverride = (linkKey: string, patch: Partial<SectionLinkOverride>) => {
          const current = appearance.sectionLinks?.[linkKey] || { targetPage: 'shop' as PageId };
          pushAppearanceWithHistory(
            {
              ...appearance,
              sectionLinks: {
                ...(appearance.sectionLinks || {}),
                [linkKey]: { ...current, ...patch },
              },
            },
            `ویرایش لینک «${linkKey}»`
          );
        };

        const relevantBlocks = (appearance.customBlocks || []).filter(
          (b) =>
            selectedTextPageId === 'all' ||
            !b.targetPages ||
            b.targetPages.length === 0 ||
            b.targetPages.includes(selectedTextPageId as PageId)
        );

        return (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  ویرایش سریع متون و لینک‌های هر صفحه سایت
                </h3>
                <p className="text-slate-500">
                  صفحه موردنظر را انتخاب کنید تا تمام متون، تیترها، دکمه‌ها و لینک‌های مقصد همان صفحه نمایش داده شود.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={textSearch}
                  onChange={(e) => setTextSearch(e.target.value)}
                  placeholder="جست‌وجو در متون..."
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
                <button
                  type="button"
                  onClick={onResetContent}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-rose-200 text-rose-700 font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>بازگردانی پیش‌فرض</span>
                </button>
              </div>
            </div>

            {/* Page Selector Tabs */}
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="انتخاب صفحه برای ویرایش متن و لینک">
              {TEXT_PAGES.map((pg) => (
                <button
                  key={pg.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedTextPageId === pg.id}
                  onClick={() => setSelectedTextPageId(pg.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                    selectedTextPageId === pg.id
                      ? 'bg-[#0A1830] text-[#F5DFB5]'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {pg.label}
                </button>
              ))}
            </div>

            {/* CMS Pages Direct Editor when CMS tab is selected */}
            {selectedTextPageId === 'cms' && (
              <div className="space-y-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="font-extrabold text-slate-900">متن و مشخصات صفحات قوانین و راهنما (CMS)</p>
                {cmsPages.length === 0 ? (
                  <p className="text-slate-500">صفحه CMS یافت نشد.</p>
                ) : (
                  cmsPages.map((pg) => (
                    <div key={pg.id} className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-900">{pg.title}</span>
                        <span dir="ltr" className="text-[11px] font-mono text-slate-500">/cms/{pg.slug}</span>
                      </div>
                      <input
                        type="text"
                        value={pg.title}
                        onChange={(e) => onSaveCmsPage?.({ ...pg, title: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                      />
                      <textarea
                        rows={3}
                        value={pg.body}
                        onChange={(e) => onSaveCmsPage?.({ ...pg, body: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 leading-relaxed"
                      />
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Page Texts Grid */}
            {pageFilteredFields.length > 0 && (
              <div className="space-y-2.5">
                <p className="font-extrabold text-slate-900">
                  متون و عناوین صفحه «{activeTextPage.label}» ({toPersianDigits(pageFilteredFields.length)} مورد)
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {pageFilteredFields.map((field) => (
                    <div
                      key={field.key}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5"
                    >
                      <div className="flex justify-between">
                        <label className="font-bold text-slate-800">{field.label}</label>
                        <span className="text-[10px] text-slate-400">{field.section}</span>
                      </div>
                      {field.multiline ? (
                        <textarea
                          rows={2}
                          value={content[field.key] ?? DEFAULT_SITE_CONTENT[field.key] ?? ''}
                          onChange={(e) => onSaveContentKey(field.key, e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200"
                        />
                      ) : (
                        <input
                          type="text"
                          value={content[field.key] ?? DEFAULT_SITE_CONTENT[field.key] ?? ''}
                          onChange={(e) => onSaveContentKey(field.key, e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Page Links & CTA Destinations Editor */}
            <div
              data-testid="page-links-editor"
              className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/35 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#A87D47]" />
                <p className="font-extrabold text-[#142542]">
                  لینک‌ها و مقصد دکمه‌های صفحه «{activeTextPage.label}»
                </p>
              </div>

              {(selectedTextPageId === 'home' || selectedTextPageId === 'all') && (
                <div className="space-y-3">
                  {heroSlidesForTexts.map((sl, idx) => (
                    <div
                      key={sl.id}
                      className="p-3 rounded-xl bg-white border border-[#C99E67]/25 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end"
                    >
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          متن دکمه اسلاید {toPersianDigits(idx + 1)}
                        </label>
                        <input
                          type="text"
                          value={
                            sl.customCtaText ??
                            (sl.ctaKey ? content[sl.ctaKey] || DEFAULT_SITE_CONTENT[sl.ctaKey] || '' : '')
                          }
                          onChange={(e) => {
                            if (sl.ctaKey && !sl.customCtaText && idx === 0) {
                              onSaveContentKey(sl.ctaKey, e.target.value);
                            } else {
                              const nextSlides = heroSlidesForTexts.map((x, i) =>
                                i === idx ? { ...x, customCtaText: e.target.value } : x
                              );
                              pushAppearanceWithHistory(
                                { ...appearance, heroSlides: nextSlides },
                                `ویرایش متن دکمه اسلاید ${idx + 1}`
                              );
                            }
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">صفحه مقصد</label>
                        <select
                          value={sl.targetPage || 'shop'}
                          onChange={(e) => {
                            const nextSlides = heroSlidesForTexts.map((x, i) =>
                              i === idx ? { ...x, targetPage: e.target.value as PageId } : x
                            );
                            pushAppearanceWithHistory(
                              { ...appearance, heroSlides: nextSlides },
                              `تغییر لینک صفحه مقصد اسلاید ${idx + 1}`
                            );
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                        >
                          {TARGET_PAGE_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">دسته‌بندی مقصد</label>
                        <select
                          value={sl.targetCategory || 'all'}
                          onChange={(e) => {
                            const nextSlides = heroSlidesForTexts.map((x, i) =>
                              i === idx
                                ? { ...x, targetCategory: e.target.value as CategoryKey | 'all' }
                                : x
                            );
                            pushAppearanceWithHistory(
                              { ...appearance, heroSlides: nextSlides },
                              `تغییر دسته‌بندی مقصد اسلاید ${idx + 1}`
                            );
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                        >
                          <option value="all">همه محصولات</option>
                          {dynamicCategories.map((c) => (
                            <option key={c.slug} value={c.slug}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">لینک مستقیم (اختیاری)</label>
                        <input
                          type="text"
                          dir="ltr"
                          value={sl.targetUrl || ''}
                          onChange={(e) => {
                            const nextSlides = heroSlidesForTexts.map((x, i) =>
                              i === idx ? { ...x, targetUrl: e.target.value } : x
                            );
                            pushAppearanceWithHistory(
                              { ...appearance, heroSlides: nextSlides },
                              `تغییر URL اختصاصی اسلاید ${idx + 1}`
                            );
                          }}
                          placeholder="/shop یا https://..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left"
                        />
                      </div>
                    </div>
                  ))}

                  {/* Story CTA Link */}
                  <div className="p-3 rounded-xl bg-white border border-[#C99E67]/25 grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                    <div>
                      <p className="text-[11px] font-bold text-slate-700 mb-1">
                        لینک دکمه بخش «داستان ما» ({content['story.cta'] || 'آشنایی با داستان ما'})
                      </p>
                      <select
                        value={appearance.sectionLinks?.storyCta?.targetPage || 'about'}
                        onChange={(e) =>
                          updateSectionLinkOverride('storyCta', { targetPage: e.target.value as PageId })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                      >
                        {TARGET_PAGE_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        آدرس دلخواه دکمه داستان ما (اختیاری)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={appearance.sectionLinks?.storyCta?.customUrl || ''}
                        onChange={(e) =>
                          updateSectionLinkOverride('storyCta', { customUrl: e.target.value })
                        }
                        placeholder="/about یا https://..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left"
                      />
                    </div>
                  </div>
                </div>
              )}

              {[
                { pageId: 'shop', key: 'shopPromoCta', label: 'دکمه کارت تبلیغاتی فروشگاه', defPage: 'shop' as PageId },
                { pageId: 'about', key: 'aboutCta', label: 'دکمه «مشاهده کالکشن» صفحه درباره ما', defPage: 'shop' as PageId },
                { pageId: 'cart', key: 'cartContinueBtn', label: 'لینک «ادامه خرید» در سبد خرید', defPage: 'shop' as PageId },
                { pageId: 'wishlist', key: 'wishlistEmptyBtn', label: 'دکمه لیست خالی علاقه‌مندی‌ها', defPage: 'shop' as PageId },
              ]
                .filter((cfg) => selectedTextPageId === 'all' || selectedTextPageId === cfg.pageId)
                .map((cfg) => {
                  const currentLink = appearance.sectionLinks?.[cfg.key] || { targetPage: cfg.defPage };
                  return (
                    <div
                      key={cfg.key}
                      className="p-3 rounded-xl bg-white border border-[#C99E67]/25 grid grid-cols-1 sm:grid-cols-3 gap-2 items-end"
                    >
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          {cfg.label} (صفحه مقصد)
                        </label>
                        <select
                          value={currentLink.targetPage}
                          onChange={(e) =>
                            updateSectionLinkOverride(cfg.key, {
                              targetPage: e.target.value as PageId,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                        >
                          {TARGET_PAGE_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          آدرس مستقیم / لینک سفارشی (اختیاری)
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={currentLink.customUrl || ''}
                          onChange={(e) =>
                            updateSectionLinkOverride(cfg.key, { customUrl: e.target.value })
                          }
                          placeholder="/shop یا https://..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left"
                        />
                      </div>
                    </div>
                  );
                })}

              {(selectedTextPageId === 'footer' ||
                selectedTextPageId === 'contact' ||
                selectedTextPageId === 'all') && (
                <div className="p-3 rounded-xl bg-white border border-[#C99E67]/25 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      لینک تاییدیه اینماد در فوتر
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={appearance.enamadLinkUrl || ''}
                      onChange={(e) =>
                        pushAppearanceWithHistory(
                          { ...appearance, enamadLinkUrl: e.target.value },
                          'تغییر لینک اینماد فوتر'
                        )
                      }
                      placeholder="https://trustseal.enamad.ir/..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      لینک / آیدی اینستاگرام پشتیبانی
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={appearance.supportWidgetConfig?.instagramHandle || ''}
                      onChange={(e) =>
                        pushAppearanceWithHistory(
                          {
                            ...appearance,
                            supportWidgetConfig: {
                              enabled: appearance.supportWidgetConfig?.enabled ?? true,
                              title: appearance.supportWidgetConfig?.title || 'پشتیبانی شَـم گالری',
                              welcomeText: appearance.supportWidgetConfig?.welcomeText || '',
                              ...(appearance.supportWidgetConfig || {}),
                              instagramHandle: e.target.value,
                            },
                          },
                          'تغییر لینک اینستاگرام پشتیبانی'
                        )
                      }
                      placeholder="sham_gallery یا https://instagram.com/..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left"
                    />
                  </div>
                </div>
              )}

              {relevantBlocks.map((blk) => (
                <div
                  key={blk.id}
                  className="p-3 rounded-xl bg-white border border-[#C99E67]/25 grid grid-cols-1 sm:grid-cols-3 gap-2 items-end"
                >
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      باکس «{blk.title}» — متن دکمه
                    </label>
                    <input
                      type="text"
                      value={blk.buttonText}
                      onChange={(e) =>
                        pushAppearanceWithHistory(
                          {
                            ...appearance,
                            customBlocks: (appearance.customBlocks || []).map((b) =>
                              b.id === blk.id ? { ...b, buttonText: e.target.value } : b
                            ),
                          },
                          'ویرایش متن دکمه باکس'
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">صفحه مقصد</label>
                    <select
                      value={blk.buttonPage}
                      onChange={(e) =>
                        pushAppearanceWithHistory(
                          {
                            ...appearance,
                            customBlocks: (appearance.customBlocks || []).map((b) =>
                              b.id === blk.id ? { ...b, buttonPage: e.target.value as PageId } : b
                            ),
                          },
                          'تغییر صفحه مقصد باکس'
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                    >
                      {TARGET_PAGE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">لینک دلخواه</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={blk.buttonUrl || ''}
                      onChange={(e) =>
                        pushAppearanceWithHistory(
                          {
                            ...appearance,
                            customBlocks: (appearance.customBlocks || []).map((b) =>
                              b.id === blk.id ? { ...b, buttonUrl: e.target.value } : b
                            ),
                          },
                          'ویرایش لینک باکس'
                        )
                      }
                      placeholder="/shop یا https://..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* MODE 3: Live Site Editor + Global Appearance, Colors, Font, Enamad */}
      {mode === 'appearance' && (() => {
        const isLiveEnabled = appearance.liveEditEnabled !== false;
        const activeLiveSection =
          LIVE_SECTIONS.find((s) => s.id === liveSectionId) || LIVE_SECTIONS[0];

        const handleLiveEnamadUpload = (e: React.ChangeEvent<HTMLInputElement>) =>
          void handlePersistentImageUpload(
            e,
            'footer-enamad',
            (url) => {
              onSaveBuilderState(
                { ...appearance, showEnamadBadge: true, enamadImageUrl: url },
                'آپلود تصویر نماد اعتماد (اینماد) در فوتر'
              );
            },
            'تصویر اینماد در فوتر آپلود و ذخیره شد.',
            'enamad-logo'
          );

        const heroSlidesList: HeroSlideConfig[] =
          appearance.heroSlides && appearance.heroSlides.length > 0
            ? appearance.heroSlides
            : [
                {
                  id: 'slide-1',
                  image:
                    appearance.heroImage ||
                    '/src/assets/images/hero_celestial_model_1796324212337.jpg',
                  alt: 'کالکشن ویژه شَـم گالری زیر نور ماه',
                  hasOverlayCopy: true,
                  showOverlay: true,
                  mobileImageFit: 'cover',
                  titleKey: 'hero.slide1.title',
                  subtitleKey: 'hero.slide1.subtitle',
                  ctaKey: 'hero.slide1.cta',
                  targetPage: 'shop',
                  targetCategory: 'all',
                },
              ];

        const safeHeroSlideIdx =
          activeHeroSlideIdx < heroSlidesList.length ? activeHeroSlideIdx : 0;
        const activeHeroSlide = heroSlidesList[safeHeroSlideIdx];

        const updateHeroSlideAt = (idx: number, patch: Partial<HeroSlideConfig>, summary: string) => {
          const nextSlides = heroSlidesList.map((s, i) => (i === idx ? { ...s, ...patch } : s));
          const nextAppearance: SiteAppearanceConfig = {
            ...appearance,
            heroSlides: nextSlides,
          };
          if (idx === 0 && patch.image !== undefined) {
            nextAppearance.heroImage = patch.image;
          }
          onSaveBuilderState(nextAppearance, summary);
        };

        const activeStyleOverride: SectionStyleOverride =
          (appearance.sectionStyles && appearance.sectionStyles[liveSectionId]) || {};
        const activeViewportStyle = mergeElementStyleForViewport(
          activeStyleOverride,
          sectionStyleViewport
        );

        const updateSectionStyle = (patch: Partial<SectionStyleOverride>) => {
          const currentMap = appearance.sectionStyles || {};
          const existing = currentMap[liveSectionId] || {};
          const nextOverride: SectionStyleOverride =
            sectionStyleViewport === 'desktop'
              ? {
                  ...existing,
                  ...patch,
                }
              : {
                  ...existing,
                  [sectionStyleViewport]: {
                    ...(existing[sectionStyleViewport] || {}),
                    ...patch,
                  },
                };
          onSaveBuilderState(
            {
              ...appearance,
              sectionStyles: {
                ...currentMap,
                [liveSectionId]: nextOverride,
              },
            },
            `تغییر استایل ${
              sectionStyleViewport === 'mobile'
                ? 'موبایل'
                : sectionStyleViewport === 'tablet'
                  ? 'تبلت'
                  : 'دسکتاپ'
            } بخش «${activeLiveSection.label}»`
          );
        };

        const customBlocksList = appearance.customBlocks || [];
        const activeCustomBlock =
          customBlocksList.find((b) => b.id === selectedCustomBlockId) ||
          customBlocksList[0] ||
          null;

        const handleCreateCustomBlock = (presetFormat: CustomElementorBlock['layoutFormat'] = 'split') => {
          const newBlock: CustomElementorBlock = {
            id: `blk-${Date.now()}`,
            badgeText: 'معرفی جدید آتلیه شَـم',
            title:
              presetFormat === 'minimal'
                ? 'ارسال رایگان برای سفارش‌های بالای ۵ میلیون تومان'
                : 'معرفی خط طراحی جدید آتلیه شَـم',
            body:
              presetFormat === 'minimal'
                ? 'ارسال اکسپرس به سراسر کشور'
                : 'هم‌اکنون می‌توانید متن، تصویر، رنگ، لینک و دکمه این باکس را به‌صورت زنده تغییر دهید.',
            buttonText: 'مشاهده محصولات',
            buttonPage: 'shop',
            buttonCategory: 'all',
            placement: presetFormat === 'minimal' ? 'header-top' : 'hero-after',
            variant: presetFormat === 'minimal' ? 'announcement-bar' : 'promo-banner',
            layoutFormat: presetFormat,
            bgColor: '#0A1830',
            textColor: '#FAF5EC',
            accentColor: '#C99E67',
            paddingPx: 24,
            borderRadiusPx: 20,
            fontSizePx: 15,
            textAlign: presetFormat === 'centered' ? 'center' : 'right',
            visible: true,
          };
          const nextBlocks = [...customBlocksList, newBlock];
          onSaveBuilderState(
            { ...appearance, customBlocks: nextBlocks },
            `افزودن باکس جدید «${newBlock.title}»`
          );
          setSelectedCustomBlockId(newBlock.id);
          setLiveSectionId('custom-blocks');
          notify('باکس جدید به سایت زنده اضافه شد! اکنون می‌توانید متن، تصویر، لینک و فرمت آن را تغییر دهید.');
        };

        const updateCustomBlockById = (
          id: string,
          patch: Partial<CustomElementorBlock>,
          summary = 'ویرایش باکس سفارشی سایت'
        ) => {
          const nextBlocks = customBlocksList.map((b) => (b.id === id ? { ...b, ...patch } : b));
          onSaveBuilderState({ ...appearance, customBlocks: nextBlocks }, summary);
        };

        const storyCtaLink: SectionLinkOverride =
          appearance.sectionLinks?.storyCta || { targetPage: 'about' };

        return (
          <div className="space-y-4 text-xs">
            {/* Active Live Editor Banner */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0A1830] text-[#E5C185] flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <span>تغییرات زنده سایت و ظاهر فروشگاه</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isLiveEnabled
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isLiveEnabled ? 'ویرایش زنده فعال' : 'فقط پیش‌نمایش'}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    هر بخش، فرمت چیدمان، لینک دکمه‌ها، تصویر لحظه‌ای و باکس‌های جدید را در پیش‌نمایش زنده تغییر دهید.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCreateCustomBlock('split')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C99E67] text-[#0A1830] font-extrabold cursor-pointer hover:opacity-90 transition shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>افزودن باکس / دکمه / بنر جدید</span>
                </button>

                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isLiveEnabled}
                    onChange={(e) =>
                      onSaveBuilderState(
                        { ...appearance, liveEditEnabled: e.target.checked },
                        e.target.checked
                          ? 'فعال‌سازی ویرایش زنده سایت'
                          : 'غیرفعال‌سازی ویرایش زنده سایت'
                      )
                    }
                  />
                  <span>ویرایش زنده روی سایت</span>
                </label>

                <button
                  type="button"
                  onClick={() => setIframeReloadKey((k) => k + 1)}
                  aria-label="بارگذاری مجدد پیش‌نمایش زنده"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>بروزرسانی</span>
                </button>

                <a
                  href="/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#0A1830] text-white font-bold"
                >
                  <span>تب جدید</span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#C99E67]" />
                </a>
              </div>
            </div>

            {/* Split Workbench: Section & Appearance Inspector + Live Interactive Site Iframe */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Inspector Panel */}
              <div className="xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-4 max-h-[780px] overflow-y-auto">
                <div>
                  <p className="font-extrabold text-slate-900 mb-2">انتخاب بخش برای ویرایش:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {LIVE_SECTIONS.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => {
                          setLiveSectionId(sec.id);
                          if (sec.previewRoute) {
                            navigatePreviewTo(sec.previewRoute, true);
                          } else if (
                            previewTarget === 'admin-login' ||
                            previewTarget === 'admin-panel' ||
                            previewTarget === 'customer-auth'
                          ) {
                            navigatePreviewTo('home', true);
                          }
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                          liveSectionId === sec.id
                            ? 'bg-[#0A1830] text-[#F5DFB5]'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {sec.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Selected Section Controls */}
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-extrabold text-slate-900">{activeLiveSection.label}</h4>
                    <div className="flex items-center gap-2">
                      {activeLiveSection.toggleKey && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              pushAppearanceWithHistory(
                                {
                                  ...appearance,
                                  [activeLiveSection.toggleKey!]:
                                    appearance[activeLiveSection.toggleKey!] === false,
                                },
                                `تغییر نمایش بخش «${activeLiveSection.label}»`
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              appearance[activeLiveSection.toggleKey] !== false
                                ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            {appearance[activeLiveSection.toggleKey] !== false ? (
                              <>
                                <Trash2 className="w-3 h-3" />
                                <span>حذف بخش</span>
                              </>
                            ) : (
                              <>
                                <RotateCcw className="w-3 h-3" />
                                <span>بازگردانی بخش</span>
                              </>
                            )}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {activeLiveSection.contentKeys.map((field) => {
                    const inputId = `live-field-${field.key}`;
                    const fieldValue =
                      typeof content[field.key] === 'string' && content[field.key] !== undefined
                        ? content[field.key]
                        : DEFAULT_SITE_CONTENT[field.key] || '';
                    return (
                      <div key={field.key} className="space-y-1">
                        <label htmlFor={inputId} className="block font-bold text-slate-700">
                          {field.label}
                        </label>
                        {field.multiline ? (
                          <textarea
                            id={inputId}
                            rows={2}
                            value={fieldValue}
                            onChange={(e) => onSaveContentKey(field.key, e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#C99E67] focus:outline-none"
                          />
                        ) : (
                          <input
                            id={inputId}
                            type="text"
                            value={fieldValue}
                            onChange={(e) => onSaveContentKey(field.key, e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-[#C99E67] focus:outline-none"
                          />
                        )}
                      </div>
                    );
                  })}

                  {/* HERO FULL SLIDE MANAGER (Slides 1, 2, 3 + New Slides) */}
                  {liveSectionId === 'hero' && activeHeroSlide && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-[#A87D47]" />
                          <span>مدیریت اسلایدهای بنر اصلی</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const newSlide: HeroSlideConfig = {
                              id: `slide-${Date.now()}`,
                              image: '/src/assets/images/hero_celestial_model_1796324212337.jpg',
                              alt: 'اسلاید جدید شَـم گالری',
                              hasOverlayCopy: true,
                              showOverlay: true,
                              mobileImageFit: 'cover',
                              customTitle: 'کالکشن ویژه فصل',
                              customSubtitle: 'توضیحات دلخواه این اسلاید را وارد کنید',
                              customCtaText: 'مشاهده محصولات',
                              targetPage: 'shop',
                              targetCategory: 'all',
                            };
                            const nextSlides = [...heroSlidesList, newSlide];
                            onSaveBuilderState(
                              { ...appearance, heroSlides: nextSlides },
                              'افزودن اسلاید جدید به بنر اصلی'
                            );
                            setActiveHeroSlideIdx(nextSlides.length - 1);
                          }}
                          className="px-2 py-1 rounded-lg bg-[#0A1830] text-white text-[10px] font-bold cursor-pointer"
                        >
                          + اسلاید جدید
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {heroSlidesList.map((sl, idx) => (
                          <button
                            key={sl.id}
                            type="button"
                            onClick={() => setActiveHeroSlideIdx(idx)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              safeHeroSlideIdx === idx
                                ? 'bg-[#C99E67] text-[#0A1830]'
                                : 'bg-white border border-slate-200 text-slate-700'
                            }`}
                          >
                            اسلاید {toPersianDigits(idx + 1)}
                          </button>
                        ))}
                      </div>

                      <div className="space-y-1.5">
                        <label className="block font-bold text-slate-700">
                          تصویر اسلاید {toPersianDigits(safeHeroSlideIdx + 1)} (لینک یا آپلود)
                        </label>
                        <ImageSlotPixelGuide
                          slotKey="hero-slide"
                          activeViewport={viewport}
                          uploadedDims={uploadedImageDimsByKey[`hero-slide-${activeHeroSlide.id}`]}
                          compact
                        />
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            dir="ltr"
                            value={activeHeroSlide.image}
                            onChange={(e) =>
                              updateHeroSlideAt(
                                safeHeroSlideIdx,
                                { image: e.target.value },
                                `تغییر تصویر اسلاید ${safeHeroSlideIdx + 1}`
                              )
                            }
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                          />
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-bold text-slate-700 cursor-pointer shrink-0">
                            <Upload className="w-3 h-3" />
                            <span>
                              {uploadingFieldKey === `hero-slide-${activeHeroSlide.id}`
                                ? 'در حال آپلود...'
                                : 'آپلود'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={uploadingFieldKey === `hero-slide-${activeHeroSlide.id}`}
                              onChange={(e) =>
                                void handlePersistentImageUpload(
                                  e,
                                  `hero-slide-${activeHeroSlide.id}`,
                                  (url) =>
                                    updateHeroSlideAt(
                                      safeHeroSlideIdx,
                                      { image: url },
                                      `آپلود تصویر اسلاید ${safeHeroSlideIdx + 1}`
                                    ),
                                  'تصویر اسلاید با موفقیت آپلود و روی سایت ذخیره شد.',
                                  'hero-slide'
                                )
                              }
                            />
                          </label>
                          {activeHeroSlide.image && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleDeleteUploadedMedia(
                                  activeHeroSlide.image,
                                  () =>
                                    updateHeroSlideAt(
                                      safeHeroSlideIdx,
                                      { image: '' },
                                      `حذف تصویر اسلاید ${safeHeroSlideIdx + 1}`
                                    ),
                                  'تصویر اسلاید حذف شد.'
                                )
                              }
                              title="حذف تصویر اسلاید"
                              aria-label="حذف تصویر اسلاید"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold hover:bg-rose-100 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>حذف</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          تناسب تصویر در حالت موبایل (هم‌اندازه با اسلاید اول)
                        </label>
                        <select
                          value={activeHeroSlide.mobileImageFit || 'cover'}
                          onChange={(e) =>
                            updateHeroSlideAt(
                              safeHeroSlideIdx,
                              { mobileImageFit: e.target.value as 'cover' | 'contain' },
                              `تنظیم تناسب موبایل اسلاید ${safeHeroSlideIdx + 1}`
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                        >
                          <option value="cover">تمام‌قد و هم‌اندازه اسلاید اول (پیشنهادی)</option>
                          <option value="contain">نمایش کامل کادر داخل قاب موبایل</option>
                        </select>
                      </div>

                      <ResponsiveMediaFrameControls
                        label={`تنظیم تصویر و ابعاد اسلاید ${toPersianDigits(safeHeroSlideIdx + 1)} در دسکتاپ، تبلت و موبایل`}
                        slotKey="hero-slide"
                        frame={
                          activeHeroSlide.mediaFrame ||
                          appearance.mediaFrames?.[`hero:${activeHeroSlide.id}`] ||
                          appearance.mediaFrames?.hero
                        }
                        activeViewport={viewport}
                        uploadedDims={uploadedImageDimsByKey[`hero-slide-${activeHeroSlide.id}`]}
                        authToken={effectiveUploadToken}
                        fallbackImageUrl={activeHeroSlide.image}
                        onNotify={notify}
                        onChange={(mediaFrame) =>
                          updateHeroSlideAt(
                            safeHeroSlideIdx,
                            { mediaFrame },
                            `تنظیم تصویر و ابعاد اسلاید ${safeHeroSlideIdx + 1}`
                          )
                        }
                      />

                      <label className="flex items-center justify-between p-2 rounded-lg bg-white border border-slate-200 font-bold cursor-pointer">
                        <span>نمایش متن و دکمه روی تصویر اسلاید</span>
                        <input
                          type="checkbox"
                          checked={Boolean(
                            activeHeroSlide.showOverlay ?? activeHeroSlide.hasOverlayCopy
                          )}
                          onChange={(e) =>
                            updateHeroSlideAt(
                              safeHeroSlideIdx,
                              {
                                showOverlay: e.target.checked,
                                hasOverlayCopy: e.target.checked,
                              },
                              `تغییر نمایش متن روی اسلاید ${safeHeroSlideIdx + 1}`
                            )
                          }
                        />
                      </label>

                      {(safeHeroSlideIdx > 0 || activeHeroSlide.customTitle !== undefined) && (
                        <div className="space-y-2 pt-1">
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              تیتر دلخواه اسلاید
                            </label>
                            <input
                              type="text"
                              value={activeHeroSlide.customTitle || ''}
                              onChange={(e) =>
                                updateHeroSlideAt(
                                  safeHeroSlideIdx,
                                  { customTitle: e.target.value },
                                  `ویرایش تیتر اسلاید ${safeHeroSlideIdx + 1}`
                                )
                              }
                              placeholder="تیتر روی اسلاید..."
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              توضیح اسلاید
                            </label>
                            <input
                              type="text"
                              value={activeHeroSlide.customSubtitle || ''}
                              onChange={(e) =>
                                updateHeroSlideAt(
                                  safeHeroSlideIdx,
                                  { customSubtitle: e.target.value },
                                  `ویرایش توضیح اسلاید ${safeHeroSlideIdx + 1}`
                                )
                              }
                              placeholder="توضیح کوتاه اسلاید..."
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-slate-600 mb-1">
                              متن دکمه اسلاید
                            </label>
                            <input
                              type="text"
                              value={activeHeroSlide.customCtaText || ''}
                              onChange={(e) =>
                                updateHeroSlideAt(
                                  safeHeroSlideIdx,
                                  { customCtaText: e.target.value },
                                  `ویرایش متن دکمه اسلاید ${safeHeroSlideIdx + 1}`
                                )
                              }
                              placeholder="مثلاً: مشاهده کالکشن زنانه"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                            />
                          </div>
                        </div>
                      )}

                      {/* Slide Link Destination */}
                      <div className="pt-2 border-t border-slate-200 space-y-2">
                        <p className="font-bold text-slate-800 flex items-center gap-1">
                          <Link2 className="w-3.5 h-3.5 text-[#A87D47]" />
                          <span>لینک مقصد کلیک روی دکمه اسلاید</span>
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={activeHeroSlide.targetPage || 'shop'}
                            onChange={(e) =>
                              updateHeroSlideAt(
                                safeHeroSlideIdx,
                                { targetPage: e.target.value as PageId },
                                `تغییر لینک مقصد اسلاید ${safeHeroSlideIdx + 1}`
                              )
                            }
                            className="px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                          >
                            <option value="shop">فروشگاه</option>
                            <option value="home">صفحه اصلی</option>
                            <option value="about">درباره ما</option>
                            <option value="contact">تماس با ما</option>
                            <option value="cart">سبد خرید</option>
                          </select>
                          <select
                            value={activeHeroSlide.targetCategory || 'all'}
                            onChange={(e) =>
                              updateHeroSlideAt(
                                safeHeroSlideIdx,
                                { targetCategory: e.target.value as CategoryKey | 'all' },
                                `تغییر دسته‌بندی مقصد اسلاید ${safeHeroSlideIdx + 1}`
                              )
                            }
                            className="px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                          >
                            <option value="all">همه محصولات</option>
                            {dynamicCategories.map((cat) => (
                              <option key={cat.slug} value={cat.slug}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <input
                          type="text"
                          dir="ltr"
                          value={activeHeroSlide.targetUrl || ''}
                          onChange={(e) =>
                            updateHeroSlideAt(
                              safeHeroSlideIdx,
                              { targetUrl: e.target.value },
                              `تغییر لینک سفارشی اسلاید ${safeHeroSlideIdx + 1}`
                            )
                          }
                          placeholder="لینک دلخواه (اختیاری): /shop یا https://..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          const removedSlide = heroSlidesList[safeHeroSlideIdx];
                          if (removedSlide?.image && isLocalUploadUrl(removedSlide.image)) {
                            await deleteAdminMediaFile(
                              removedSlide.image,
                              effectiveUploadToken
                            ).catch(() => {});
                          }
                          if (heroSlidesList.length <= 1) {
                            pushAppearanceWithHistory(
                              {
                                ...appearance,
                                showHeroSection: false,
                                heroImage: '',
                                heroSlides: heroSlidesList.map((s, i) =>
                                  i === safeHeroSlideIdx ? { ...s, image: '', customTitle: '', customSubtitle: '' } : s
                                ),
                              },
                              'حذف کامل اسلاید بنر اصلی'
                            );
                            notify('اسلاید بنر اصلی به صورت دستی حذف شد و قابل بازگردانی است.', 'success');
                            return;
                          }
                          const filtered = heroSlidesList.filter((_, i) => i !== safeHeroSlideIdx);
                          const nextHeroImage =
                            safeHeroSlideIdx === 0 && filtered[0]?.image
                              ? filtered[0].image
                              : appearance.heroImage;
                          pushAppearanceWithHistory(
                            {
                              ...appearance,
                              heroSlides: filtered,
                              heroImage: nextHeroImage,
                            },
                            `حذف اسلاید ${safeHeroSlideIdx + 1} بنر اصلی`
                          );
                          setActiveHeroSlideIdx((prev) => Math.max(0, Math.min(prev, filtered.length - 1)));
                          notify('اسلاید انتخاب‌شده با موفقیت حذف شد.', 'success');
                        }}
                        className="w-full py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold cursor-pointer hover:bg-rose-100 inline-flex items-center justify-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف این اسلاید</span>
                      </button>
                    </div>
                  )}

                  {/* STORY IMAGE UPLOAD + LINK EDITOR */}
                  {liveSectionId === 'story' && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="space-y-1.5">
                        <label className="block font-bold text-slate-700">
                          تصویر بخش داستان ما (لینک یا آپلود)
                        </label>
                        <ImageSlotPixelGuide
                          slotKey="story"
                          activeViewport={viewport}
                          uploadedDims={uploadedImageDimsByKey['story-image']}
                          compact
                        />
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            dir="ltr"
                            value={appearance.storyImage}
                            onChange={(e) =>
                              onSaveBuilderState(
                                { ...appearance, storyImage: e.target.value },
                                'تغییر تصویر بخش داستان ما'
                              )
                            }
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                          />
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-bold cursor-pointer shrink-0">
                            <Upload className="w-3 h-3" />
                            <span>{uploadingFieldKey === 'story-image' ? 'در حال آپلود...' : 'آپلود'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={uploadingFieldKey === 'story-image'}
                              onChange={(e) =>
                                void handlePersistentImageUpload(
                                  e,
                                  'story-image',
                                  (url) =>
                                    onSaveBuilderState(
                                      { ...appearance, storyImage: url },
                                      'آپلود تصویر جدید داستان ما'
                                    ),
                                  'تصویر بخش داستان ما ذخیره شد.',
                                  'story'
                                )
                              }
                            />
                          </label>
                          {appearance.storyImage && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleDeleteUploadedMedia(
                                  appearance.storyImage,
                                  () =>
                                    onSaveBuilderState(
                                      { ...appearance, storyImage: '' },
                                      'حذف تصویر بخش داستان ما'
                                    ),
                                  'تصویر بخش داستان ما حذف شد.'
                                )
                              }
                              title="حذف تصویر داستان ما"
                              aria-label="حذف تصویر داستان ما"
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <ResponsiveMediaFrameControls
                        label="تنظیم تصویر و ابعاد داستان ما در هر ۳ دیوایس"
                        slotKey="story"
                        frame={appearance.mediaFrames?.story}
                        activeViewport={viewport}
                        uploadedDims={uploadedImageDimsByKey['story-image']}
                        authToken={effectiveUploadToken}
                        fallbackImageUrl={appearance.storyImage}
                        onNotify={notify}
                        onChange={(f) => updateMediaFrameForKey('story', f)}
                      />

                      <div className="pt-2 border-t border-slate-200 space-y-1.5">
                        <p className="font-bold text-slate-800 flex items-center gap-1">
                          <Link2 className="w-3.5 h-3.5 text-[#A87D47]" />
                          <span>لینک دکمه بخش داستان ما</span>
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={storyCtaLink.targetPage || 'about'}
                            onChange={(e) =>
                              onSaveBuilderState(
                                {
                                  ...appearance,
                                  sectionLinks: {
                                    ...(appearance.sectionLinks || {}),
                                    storyCta: {
                                      ...storyCtaLink,
                                      targetPage: e.target.value as PageId,
                                    },
                                  },
                                },
                                'تغییر لینک دکمه داستان ما'
                              )
                            }
                            className="px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                          >
                            <option value="about">درباره ما</option>
                            <option value="shop">فروشگاه</option>
                            <option value="contact">تماس با ما</option>
                            <option value="home">صفحه اصلی</option>
                          </select>
                          <input
                            type="text"
                            dir="ltr"
                            value={storyCtaLink.customUrl || ''}
                            onChange={(e) =>
                              onSaveBuilderState(
                                {
                                  ...appearance,
                                  sectionLinks: {
                                    ...(appearance.sectionLinks || {}),
                                    storyCta: {
                                      ...storyCtaLink,
                                      customUrl: e.target.value,
                                    },
                                  },
                                },
                                'تغییر آدرس دکمه داستان ما'
                              )
                            }
                            placeholder="/about یا https://..."
                            className="px-2 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* CUSTOM BLOCKS / BOXES / BUTTONS / BANNERS CREATOR & LIVE EDITOR */}
                  {liveSectionId === 'custom-blocks' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCreateCustomBlock('split')}
                          className="py-2 px-2 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer text-[11px]"
                        >
                          + بنر تمام‌عرض
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCreateCustomBlock('card')}
                          className="py-2 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold cursor-pointer text-[11px]"
                        >
                          + کارت تصویر و متن
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCreateCustomBlock('centered')}
                          className="py-2 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold cursor-pointer text-[11px]"
                        >
                          + باکس مرکزی + دکمه
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCreateCustomBlock('minimal')}
                          className="py-2 px-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-bold cursor-pointer text-[11px]"
                        >
                          + نوار اعلان بالای سایت
                        </button>
                      </div>

                      {customBlocksList.length === 0 ? (
                        <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-slate-500">
                          هنوز باکس سفارشی ایجاد نشده است. یکی از گزینه‌های بالا را کلیک کنید.
                        </div>
                      ) : (
                        <>
                          <div className="space-y-1.5">
                            {customBlocksList.map((blk, idx) => (
                              <div
                                key={blk.id}
                                onClick={() => setSelectedCustomBlockId(blk.id)}
                                className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border cursor-pointer ${
                                  activeCustomBlock?.id === blk.id
                                    ? 'bg-[#0A1830]/5 border-[#C99E67]'
                                    : 'bg-slate-50 border-slate-200'
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 truncate">{blk.title}</p>
                                  <p className="text-[10px] text-slate-500">
                                    {PLACEMENT_LABELS[blk.placement]}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const copy = [...customBlocksList];
                                      [copy[idx], copy[idx - 1]] = [copy[idx - 1], copy[idx]];
                                      onSaveBuilderState(
                                        { ...appearance, customBlocks: copy },
                                        'تغییر ترتیب باکس‌های سفارشی'
                                      );
                                    }}
                                    className="p-1 rounded bg-white border border-slate-200 disabled:opacity-40 cursor-pointer"
                                    aria-label="انتقال به بالا"
                                  >
                                    <ArrowUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === customBlocksList.length - 1}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const copy = [...customBlocksList];
                                      [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                                      onSaveBuilderState(
                                        { ...appearance, customBlocks: copy },
                                        'تغییر ترتیب باکس‌های سفارشی'
                                      );
                                    }}
                                    className="p-1 rounded bg-white border border-slate-200 disabled:opacity-40 cursor-pointer"
                                    aria-label="انتقال به پایین"
                                  >
                                    <ArrowDown className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      updateCustomBlockById(
                                        blk.id,
                                        { visible: !blk.visible },
                                        'تغییر نمایش باکس سفارشی'
                                      );
                                    }}
                                    className="p-1 rounded bg-white border border-slate-200 cursor-pointer"
                                    aria-label="مخفی/نمایش"
                                  >
                                    {blk.visible ? (
                                      <Eye className="w-3 h-3" />
                                    ) : (
                                      <EyeOff className="w-3 h-3" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const next = customBlocksList.filter((x) => x.id !== blk.id);
                                      onSaveBuilderState(
                                        { ...appearance, customBlocks: next },
                                        'حذف باکس سفارشی'
                                      );
                                      setSelectedCustomBlockId(next[0]?.id || null);
                                    }}
                                    className="p-1 rounded bg-rose-50 text-rose-600 cursor-pointer"
                                    aria-label="حذف باکس"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>

                          {activeCustomBlock && (
                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                              <p className="font-extrabold text-slate-900">
                                تنظیمات باکس انتخاب‌شده
                              </p>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block font-bold text-slate-600 mb-1">
                                    محل نمایش
                                  </label>
                                  <select
                                    value={activeCustomBlock.placement}
                                    onChange={(e) =>
                                      updateCustomBlockById(activeCustomBlock.id, {
                                        placement: e.target.value as BlockPlacement,
                                      })
                                    }
                                    className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                                  >
                                    {(Object.keys(PLACEMENT_LABELS) as BlockPlacement[]).map((pl) => (
                                      <option key={pl} value={pl}>
                                        {PLACEMENT_LABELS[pl]}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block font-bold text-slate-600 mb-1">
                                    فرمت چیدمان
                                  </label>
                                  <select
                                    value={activeCustomBlock.layoutFormat || 'split'}
                                    onChange={(e) =>
                                      updateCustomBlockById(activeCustomBlock.id, {
                                        layoutFormat: e.target.value as CustomElementorBlock['layoutFormat'],
                                        variant:
                                          e.target.value === 'minimal'
                                            ? ('announcement-bar' as BlockStyleVariant)
                                            : ('promo-banner' as BlockStyleVariant),
                                      })
                                    }
                                    className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                                  >
                                    <option value="split">دوطرفه عریض (Split)</option>
                                    <option value="centered">وسط‌چین (Centered)</option>
                                    <option value="card">کارت با تصویر کنار متن</option>
                                    <option value="minimal">نوار اعلان فشرده</option>
                                  </select>
                                </div>
                              </div>

                              <div>
                                <label className="block font-bold text-slate-600 mb-1">
                                  برچسب بالای باکس (Badge)
                                </label>
                                <input
                                  type="text"
                                  value={activeCustomBlock.badgeText || ''}
                                  onChange={(e) =>
                                    updateCustomBlockById(activeCustomBlock.id, {
                                      badgeText: e.target.value,
                                    })
                                  }
                                  placeholder="مثلاً: کالکشن محدود"
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                                />
                              </div>

                              <div>
                                <label className="block font-bold text-slate-600 mb-1">
                                  تیتر باکس
                                </label>
                                <input
                                  type="text"
                                  value={activeCustomBlock.title}
                                  onChange={(e) =>
                                    updateCustomBlockById(activeCustomBlock.id, {
                                      title: e.target.value,
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                                />
                              </div>

                              <div>
                                <label className="block font-bold text-slate-600 mb-1">
                                  متن توضیحی
                                </label>
                                <textarea
                                  rows={2}
                                  value={activeCustomBlock.body}
                                  onChange={(e) =>
                                    updateCustomBlockById(activeCustomBlock.id, {
                                      body: e.target.value,
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                                />
                              </div>

                              <div>
                                <label className="block font-bold text-slate-600 mb-1">
                                  نمایش در صفحات سایت (خالی = همه صفحات)
                                </label>
                                <div className="flex flex-wrap gap-1.5 bg-white p-2 rounded-lg border border-slate-200">
                                  {TARGET_PAGE_OPTIONS.map((pg) => {
                                    const selectedPages = activeCustomBlock.targetPages || [];
                                    const checked = selectedPages.includes(pg.id);
                                    return (
                                      <label
                                        key={pg.id}
                                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer border ${
                                          checked
                                            ? 'bg-[#0A1830] text-[#F5DFB5] border-[#0A1830]'
                                            : 'bg-slate-50 text-slate-700 border-slate-200'
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={(e) => {
                                            const nextPages = e.target.checked
                                              ? [...selectedPages, pg.id]
                                              : selectedPages.filter((p) => p !== pg.id);
                                            updateCustomBlockById(activeCustomBlock.id, {
                                              targetPages: nextPages,
                                            });
                                          }}
                                          className="sr-only"
                                        />
                                        <span>{pg.label}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <label className="block font-bold text-slate-600">
                                  تصویر باکس (لینک یا آپلود)
                                </label>
                                <ImageSlotPixelGuide
                                  slotKey="custom-block"
                                  activeViewport={viewport}
                                  uploadedDims={uploadedImageDimsByKey[`block-${activeCustomBlock.id}`]}
                                  compact
                                />
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    dir="ltr"
                                    value={activeCustomBlock.imageUrl || ''}
                                    onChange={(e) =>
                                      updateCustomBlockById(activeCustomBlock.id, {
                                        imageUrl: e.target.value,
                                      })
                                    }
                                    placeholder="https://... یا آپلود فایل"
                                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                                  />
                                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-bold cursor-pointer shrink-0">
                                    <Upload className="w-3 h-3" />
                                    <span>
                                      {uploadingFieldKey === `block-${activeCustomBlock.id}`
                                        ? 'در حال آپلود...'
                                        : 'آپلود'}
                                    </span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      disabled={uploadingFieldKey === `block-${activeCustomBlock.id}`}
                                      onChange={(e) =>
                                        void handlePersistentImageUpload(
                                          e,
                                          `block-${activeCustomBlock.id}`,
                                          (url) =>
                                            updateCustomBlockById(activeCustomBlock.id, {
                                              imageUrl: url,
                                            }),
                                          'تصویر باکس با موفقیت روی سرور ذخیره شد.',
                                          'custom-block'
                                        )
                                      }
                                    />
                                  </label>
                                  {activeCustomBlock.imageUrl && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleDeleteUploadedMedia(
                                          activeCustomBlock.imageUrl,
                                          () =>
                                            updateCustomBlockById(activeCustomBlock.id, {
                                              imageUrl: '',
                                            }),
                                          'تصویر باکس حذف شد.'
                                        )
                                      }
                                      title="حذف تصویر باکس"
                                      aria-label="حذف تصویر باکس"
                                      className="p-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer shrink-0"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="grid grid-cols-3 gap-2">
                                <div>
                                  <label className="block font-bold text-slate-600 mb-1">
                                    متن دکمه
                                  </label>
                                  <input
                                    type="text"
                                    value={activeCustomBlock.buttonText}
                                    onChange={(e) =>
                                      updateCustomBlockById(activeCustomBlock.id, {
                                        buttonText: e.target.value,
                                      })
                                    }
                                    className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200"
                                  />
                                </div>
                                <div>
                                  <label className="block font-bold text-slate-600 mb-1">
                                    صفحه مقصد
                                  </label>
                                  <select
                                    value={activeCustomBlock.buttonPage}
                                    onChange={(e) =>
                                      updateCustomBlockById(activeCustomBlock.id, {
                                        buttonPage: e.target.value as PageId,
                                      })
                                    }
                                    className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                                  >
                                    <option value="shop">فروشگاه</option>
                                    <option value="home">خانه</option>
                                    <option value="about">درباره ما</option>
                                    <option value="contact">تماس با ما</option>
                                    <option value="cart">سبد خرید</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block font-bold text-slate-600 mb-1">
                                    دسته‌بندی
                                  </label>
                                  <select
                                    value={activeCustomBlock.buttonCategory || 'all'}
                                    onChange={(e) =>
                                      updateCustomBlockById(activeCustomBlock.id, {
                                        buttonCategory: e.target.value as CategoryKey | 'all',
                                      })
                                    }
                                    className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                                  >
                                    <option value="all">همه</option>
                                    {dynamicCategories.map((cat) => (
                                      <option key={cat.slug} value={cat.slug}>
                                        {cat.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              <div>
                                <label className="block font-bold text-slate-600 mb-1">
                                  لینک اختصاصی دکمه (اختیاری)
                                </label>
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={activeCustomBlock.buttonUrl || ''}
                                  onChange={(e) =>
                                    updateCustomBlockById(activeCustomBlock.id, {
                                      buttonUrl: e.target.value,
                                    })
                                  }
                                  placeholder="/shop یا https://..."
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                                />
                              </div>

                              <div className="grid grid-cols-3 gap-2">
                                <label className="block text-[10px] font-bold text-slate-600">
                                  رنگ پس‌زمینه
                                  <input
                                    type="color"
                                    value={activeCustomBlock.bgColor}
                                    onChange={(e) =>
                                      updateCustomBlockById(activeCustomBlock.id, {
                                        bgColor: e.target.value,
                                      })
                                    }
                                    className="w-full h-7 mt-1 rounded cursor-pointer"
                                  />
                                </label>
                                <label className="block text-[10px] font-bold text-slate-600">
                                  رنگ متن
                                  <input
                                    type="color"
                                    value={activeCustomBlock.textColor}
                                    onChange={(e) =>
                                      updateCustomBlockById(activeCustomBlock.id, {
                                        textColor: e.target.value,
                                      })
                                    }
                                    className="w-full h-7 mt-1 rounded cursor-pointer"
                                  />
                                </label>
                                <label className="block text-[10px] font-bold text-slate-600">
                                  رنگ دکمه و نشان
                                  <input
                                    type="color"
                                    value={activeCustomBlock.accentColor}
                                    onChange={(e) =>
                                      updateCustomBlockById(activeCustomBlock.id, {
                                        accentColor: e.target.value,
                                      })
                                    }
                                    className="w-full h-7 mt-1 rounded cursor-pointer"
                                  />
                                </label>
                              </div>

                              <div className="grid grid-cols-3 gap-2">
                                <div>
                                  <label className="block text-[10px] text-slate-600">
                                    فاصله داخلی (px)
                                  </label>
                                  <input
                                    type="number"
                                    dir="ltr"
                                    value={activeCustomBlock.paddingPx ?? 24}
                                    onChange={(e) =>
                                      updateCustomBlockById(activeCustomBlock.id, {
                                        paddingPx: Math.max(8, Math.min(64, Number(e.target.value) || 24)),
                                      })
                                    }
                                    className="w-full px-2 py-1 rounded bg-white border border-slate-200 text-left"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] text-slate-600">
                                    انحنای گوشه (px)
                                  </label>
                                  <input
                                    type="number"
                                    dir="ltr"
                                    value={activeCustomBlock.borderRadiusPx ?? 20}
                                    onChange={(e) =>
                                      updateCustomBlockById(activeCustomBlock.id, {
                                        borderRadiusPx: Math.max(0, Math.min(48, Number(e.target.value) || 0)),
                                      })
                                    }
                                    className="w-full px-2 py-1 rounded bg-white border border-slate-200 text-left"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] text-slate-600">تراز متن</label>
                                  <select
                                    value={activeCustomBlock.textAlign || 'right'}
                                    onChange={(e) =>
                                      updateCustomBlockById(activeCustomBlock.id, {
                                        textAlign: e.target.value as 'right' | 'center' | 'left',
                                      })
                                    }
                                    className="w-full px-2 py-1 rounded bg-white border border-slate-200"
                                  >
                                    <option value="right">راست</option>
                                    <option value="center">وسط</option>
                                    <option value="left">چپ</option>
                                  </select>
                                </div>
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                                  انیمیشن سینماتیک باکس
                                </label>
                                <select
                                  value={activeCustomBlock.animationStyle || 'none'}
                                  onChange={(e) =>
                                    updateCustomBlockById(activeCustomBlock.id, {
                                      animationStyle: e.target.value as CinematicAnimationPreset,
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                                >
                                  {CINEMATIC_ANIMATION_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <ResponsiveMediaFrameControls
                                label="تنظیم تصویر و ابعاد باکس در هر ۳ دیوایس"
                                slotKey="custom-block"
                                frame={activeCustomBlock.mediaFrame}
                                activeViewport={viewport}
                                uploadedDims={uploadedImageDimsByKey[`block-${activeCustomBlock.id}`]}
                                authToken={effectiveUploadToken}
                                fallbackImageUrl={activeCustomBlock.imageUrl}
                                onNotify={notify}
                                onChange={(mediaFrame) =>
                                  updateCustomBlockById(activeCustomBlock.id, { mediaFrame })
                                }
                              />

                              <BoxButtonGeometryControls
                                title="تغییر سایز و جابه‌جایی دستی باکس و دکمه"
                                mode="box-px"
                                value={activeCustomBlock}
                                onChange={(patch) =>
                                  updateCustomBlockById(activeCustomBlock.id, patch)
                                }
                              />
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* STARTUP CINEMATIC POPUP AD & DYNAMIC BANNERS EDITOR */}
                  {liveSectionId === 'startup-ad' && (
                    <StartupAdAndBannersPanel
                      authToken={effectiveUploadToken}
                      startupAd={appearance.startupAd}
                      activeViewport={viewport}
                      scheduledBanners={scheduledBanners}
                      onSaveStartupAd={(nextAd, summary) =>
                        pushAppearanceWithHistory(
                          { ...latestAppearanceRef.current, startupAd: nextAd },
                          summary
                        )
                      }
                      onPreviewStartupAd={triggerPreviewStartupAd}
                      onSaveScheduledBanners={onSaveScheduledBanners}
                      onNotify={notify}
                    />
                  )}

                  {/* SECTION FORMAT & STYLE OVERRIDES FOR EVERY STOREFRONT SECTION */}
                  {liveSectionId !== 'global' && liveSectionId !== 'custom-blocks' && liveSectionId !== 'startup-ad' && (
                    <div
                      data-testid="section-style-device-editor"
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                          <Sliders className="w-3.5 h-3.5 text-[#A87D47]" />
                          <span>فرمت و تنظیمات مجزای بخش بر اساس دستگاه</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextMap = { ...(appearance.sectionStyles || {}) };
                            if (sectionStyleViewport === 'desktop') {
                              delete nextMap[liveSectionId];
                            } else {
                              const prevSec = { ...(nextMap[liveSectionId] || {}) };
                              delete prevSec[sectionStyleViewport];
                              nextMap[liveSectionId] = prevSec;
                            }
                            onSaveBuilderState(
                              { ...appearance, sectionStyles: nextMap },
                              `بازگردانی استایل پیش‌فرض بخش «${activeLiveSection.label}»`
                            );
                          }}
                          className="text-[10px] font-bold text-slate-600 hover:text-rose-600 cursor-pointer"
                        >
                          بازگردانی پیش‌فرض
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 flex-wrap bg-white p-1.5 rounded-lg border border-slate-200">
                        <div className="inline-flex rounded-md bg-slate-100 p-0.5">
                          {(
                            [
                              { id: 'desktop', label: 'دسکتاپ (اصلی)', icon: Monitor },
                              { id: 'tablet', label: 'تبلت', icon: Tablet },
                              { id: 'mobile', label: 'موبایل', icon: Smartphone },
                            ] as const
                          ).map((d) => {
                            const Icon = d.icon;
                            const isActive = sectionStyleViewport === d.id;
                            const hasOverride =
                              d.id !== 'desktop' &&
                              Boolean(
                                activeStyleOverride[d.id] &&
                                  Object.keys(activeStyleOverride[d.id] || {}).length > 0
                              );
                            return (
                              <button
                                key={d.id}
                                type="button"
                                data-testid={`section-style-device-${d.id}`}
                                onClick={() => setSectionStyleViewport(d.id)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                                  isActive
                                    ? 'bg-[#0A1830] text-[#F5DFB5]'
                                    : 'text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                <Icon className="w-3 h-3" />
                                <span>{d.label}</span>
                                {hasOverride && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full bg-emerald-400"
                                    title="دارای تنظیم اختصاصی"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer px-1">
                          <input
                            type="checkbox"
                            data-testid="section-style-hide-viewport"
                            checked={Boolean(activeViewportStyle.hideOnViewport)}
                            onChange={(e) =>
                              updateSectionStyle({ hideOnViewport: e.target.checked })
                            }
                            className="accent-[#0A1830]"
                          />
                          <span>
                            مخفی در{' '}
                            {sectionStyleViewport === 'mobile'
                              ? 'موبایل'
                              : sectionStyleViewport === 'tablet'
                                ? 'تبلت'
                                : 'دسکتاپ'}
                          </span>
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">
                          <span className="text-[11px]">رنگ زمینه</span>
                          <input
                            type="color"
                            data-testid="section-style-bg-color"
                            value={activeViewportStyle.bgColor || '#FAF5EC'}
                            onChange={(e) => updateSectionStyle({ bgColor: e.target.value })}
                            className="w-6 h-5 rounded cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">
                          <span className="text-[11px]">رنگ متن</span>
                          <input
                            type="color"
                            data-testid="section-style-text-color"
                            value={activeViewportStyle.textColor || '#142542'}
                            onChange={(e) => updateSectionStyle({ textColor: e.target.value })}
                            className="w-6 h-5 rounded cursor-pointer"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            فاصله عمودی (px)
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            data-testid="section-style-padding-y"
                            min={0}
                            max={120}
                            value={activeViewportStyle.paddingY ?? 0}
                            onChange={(e) =>
                              updateSectionStyle({
                                paddingY: Math.max(0, Math.min(120, Number(e.target.value) || 0)),
                              })
                            }
                            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            گردی گوشه (px)
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            min={0}
                            max={64}
                            value={activeViewportStyle.borderRadiusPx ?? 0}
                            onChange={(e) =>
                              updateSectionStyle({
                                borderRadiusPx: Math.max(0, Math.min(64, Number(e.target.value) || 0)),
                              })
                            }
                            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            سایز متن (px)
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            min={1}
                            max={120}
                            placeholder="دلخواه"
                            value={activeViewportStyle.fontSizePx ?? ''}
                            onChange={(e) =>
                              updateSectionStyle({
                                fontSizePx:
                                  e.target.value === ''
                                    ? undefined
                                    : Math.min(120, Math.max(1, Number(e.target.value))),
                              })
                            }
                            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            تراز متن
                          </label>
                          <select
                            value={activeViewportStyle.textAlign || 'right'}
                            onChange={(e) =>
                              updateSectionStyle({
                                textAlign: e.target.value as 'right' | 'center' | 'left',
                              })
                            }
                            className="w-full px-1.5 py-1 rounded-lg bg-white border border-slate-200"
                          >
                            <option value="right">راست</option>
                            <option value="center">وسط</option>
                            <option value="left">چپ</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* PER-PAGE HEADER BANNER IMAGE + ABOUT IMAGE + CMS PAGE EDITOR */}
                  {[
                    'shop',
                    'product',
                    'about',
                    'contact',
                    'cart',
                    'wishlist',
                    'checkout',
                    'customer-account',
                    'customer-auth',
                    'cms',
                    'blog',
                  ].includes(liveSectionId) && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      {liveSectionId === 'about' && (
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            تصویر اصلی کارت صفحه «درباره ما»
                          </label>
                          <div className="mb-1.5">
                            <ImageSlotPixelGuide
                              slotKey="about"
                              activeViewport={viewport}
                              uploadedDims={uploadedImageDimsByKey['about-image']}
                              compact
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              dir="ltr"
                              value={appearance.aboutImage ?? appearance.storyImage ?? ''}
                              onChange={(e) =>
                                onSaveBuilderState(
                                  { ...latestAppearanceRef.current, aboutImage: e.target.value },
                                  'تغییر تصویر اصلی صفحه درباره ما'
                                )
                              }
                              placeholder="https://... یا آپلود فایل"
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                            />
                            <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-bold cursor-pointer shrink-0">
                              <Upload className="w-3 h-3" />
                              <span>{uploadingFieldKey === 'about-image' ? 'در حال آپلود...' : 'آپلود'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                disabled={uploadingFieldKey === 'about-image'}
                                onChange={(e) =>
                                  void handlePersistentImageUpload(
                                    e,
                                    'about-image',
                                    (url) =>
                                      onSaveBuilderState(
                                        { ...latestAppearanceRef.current, aboutImage: url },
                                        'آپلود تصویر صفحه درباره ما'
                                      ),
                                    'تصویر صفحه درباره ما ذخیره شد.',
                                    'about'
                                  )
                                }
                              />
                            </label>
                            {appearance.aboutImage && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDeleteUploadedMedia(
                                    appearance.aboutImage,
                                    () => {
                                      const cur = latestAppearanceRef.current;
                                      const nextApp = { ...cur };
                                      delete nextApp.aboutImage;
                                      onSaveBuilderState(nextApp, 'بازگردانی تصویر پیش‌فرض درباره ما');
                                    },
                                    'تصویر اختصاصی درباره ما حذف شد.'
                                  )
                                }
                                title="حذف تصویر اختصاصی"
                                className="p-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          <div className="mt-2">
                            <ResponsiveMediaFrameControls
                              label="تصویر و سایز پیکسلی کارت درباره ما (دسکتاپ، تبلت، موبایل)"
                              slotKey="about"
                              frame={appearance.mediaFrames?.about}
                              activeViewport={viewport}
                              uploadedDims={uploadedImageDimsByKey['about-image']}
                              authToken={effectiveUploadToken}
                              fallbackImageUrl={appearance.aboutImage || appearance.storyImage}
                              onNotify={notify}
                              onChange={(f) => updateMediaFrameForKey('about', f)}
                            />
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          تصویر پس‌زمینه بنر بالای این صفحه
                        </label>
                        <div className="mb-1.5">
                          <ImageSlotPixelGuide
                            slotKey="subpage-banner"
                            activeViewport={viewport}
                            uploadedDims={uploadedImageDimsByKey[`sec-img-${liveSectionId}`]}
                            compact
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            dir="ltr"
                            value={appearance.sectionImages?.[liveSectionId] ?? ''}
                            onChange={(e) => {
                              const cur = latestAppearanceRef.current;
                              onSaveBuilderState(
                                {
                                  ...cur,
                                  sectionImages: {
                                    ...(cur.sectionImages || {}),
                                    [liveSectionId]: e.target.value,
                                  },
                                },
                                `تغییر تصویر هدر صفحه «${activeLiveSection.label}»`
                              );
                            }}
                            placeholder="پیش‌فرض ماه و شکوفه (یا آدرس تصویر جدید)"
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                          />
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-bold cursor-pointer shrink-0">
                            <Upload className="w-3 h-3" />
                            <span>
                              {uploadingFieldKey === `sec-img-${liveSectionId}`
                                ? 'در حال آپلود...'
                                : 'آپلود'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={uploadingFieldKey === `sec-img-${liveSectionId}`}
                              onChange={(e) =>
                                void handlePersistentImageUpload(
                                  e,
                                  `sec-img-${liveSectionId}`,
                                  (url) => {
                                    const cur = latestAppearanceRef.current;
                                    onSaveBuilderState(
                                      {
                                        ...cur,
                                        sectionImages: {
                                          ...(cur.sectionImages || {}),
                                          [liveSectionId]: url,
                                        },
                                      },
                                      `آپلود تصویر هدر صفحه «${activeLiveSection.label}»`
                                    );
                                  },
                                  'تصویر بنر صفحه ذخیره شد.',
                                  'subpage-banner'
                                )
                              }
                            />
                          </label>
                          {appearance.sectionImages?.[liveSectionId] !== undefined && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleDeleteUploadedMedia(
                                  appearance.sectionImages?.[liveSectionId],
                                  () => {
                                    const cur = latestAppearanceRef.current;
                                    const nextImgs = { ...(cur.sectionImages || {}) };
                                    delete nextImgs[liveSectionId];
                                    onSaveBuilderState(
                                      { ...cur, sectionImages: nextImgs },
                                      `بازگردانی تصویر پیش‌فرض هدر «${activeLiveSection.label}»`
                                    );
                                  },
                                  'تصویر پیش‌فرض بنر بازگردانی شد.'
                                )
                              }
                              title="بازگردانی تصویر پیش‌فرض"
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="mt-2">
                          <ResponsiveMediaFrameControls
                            label={`تصویر و ابعاد بنر هدر «${activeLiveSection.label}»`}
                            slotKey="subpage-banner"
                            frame={appearance.mediaFrames?.[`banner:${liveSectionId}`]}
                            activeViewport={viewport}
                            uploadedDims={uploadedImageDimsByKey[`sec-img-${liveSectionId}`]}
                            authToken={effectiveUploadToken}
                            fallbackImageUrl={appearance.sectionImages?.[liveSectionId]}
                            onNotify={notify}
                            onChange={(f) => updateMediaFrameForKey(`banner:${liveSectionId}`, f)}
                          />
                        </div>
                      </div>

                      {liveSectionId === 'cms' && cmsPages.length > 0 && (() => {
                        const activeCms =
                          cmsPages.find((p) => p.id === selectedCmsPageId) || cmsPages[0];
                        return (
                          <div className="pt-2 border-t border-slate-200 space-y-2">
                            <p className="font-extrabold text-slate-900">
                              ویرایش مستقیم متن صفحات قوانین / راهنما / FAQ
                            </p>
                            <select
                              value={activeCms.id}
                              onChange={(e) => setSelectedCmsPageId(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                            >
                              {cmsPages.map((pg) => (
                                <option key={pg.id} value={pg.id}>
                                  {pg.title} ({pg.slug})
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={activeCms.title}
                              onChange={(e) =>
                                onSaveCmsPage?.({ ...activeCms, title: e.target.value })
                              }
                              placeholder="عنوان صفحه..."
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                            />
                            <textarea
                              rows={4}
                              value={activeCms.body}
                              onChange={(e) =>
                                onSaveCmsPage?.({ ...activeCms, body: e.target.value })
                              }
                              placeholder="متن کامل صفحه..."
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 leading-relaxed"
                            />
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* PER-ELEMENT HIDE / DELETE / RESTORE CONTROLS */}
                  {(activeLiveSection.elements?.length ||
                    Object.keys(appearance.hiddenElements || {}).length > 0) && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-900">
                          حذف یا بازگردانی جزئی‌ترین اجزای بخش
                        </span>
                        {Object.keys(appearance.hiddenElements || {}).length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              onSaveBuilderState(
                                { ...appearance, hiddenElements: {} },
                                'بازگردانی تمام المان‌های مخفی/حذف‌شده سایت'
                              );
                              notify('تمام اجزای حذف‌شده به سایت بازگردانده شدند.', 'success');
                            }}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>بازگردانی همه</span>
                          </button>
                        )}
                      </div>

                      {activeLiveSection.elements && activeLiveSection.elements.length > 0 && (
                        <div className="space-y-1.5">
                          {activeLiveSection.elements.map((el) => {
                            const hidden = isElementHidden(appearance, el.id);
                            return (
                              <div
                                key={el.id}
                                className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                              >
                                <span
                                  className={`text-[11px] font-bold ${
                                    hidden ? 'line-through text-slate-400' : 'text-slate-800'
                                  }`}
                                >
                                  {el.label}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextHidden = toggleHiddenElementMap(
                                      appearance.hiddenElements,
                                      el.id,
                                      !hidden
                                    );
                                    onSaveBuilderState(
                                      { ...appearance, hiddenElements: nextHidden },
                                      hidden
                                        ? `بازگردانی «${el.label}»`
                                        : `حذف / مخفی‌سازی «${el.label}»`
                                    );
                                  }}
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                                    hidden
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                                  }`}
                                >
                                  {hidden ? (
                                    <>
                                      <RotateCcw className="w-3 h-3" />
                                      <span>بازگردانی</span>
                                    </>
                                  ) : (
                                    <>
                                      <Trash2 className="w-3 h-3" />
                                      <span>حذف از صفحه</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {liveSectionId === 'customer-auth' && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-900">
                          امکانات ظاهری و رفتاری صفحه ورود کاربران
                        </span>
                        <button
                          type="button"
                          onClick={() => navigatePreviewTo('customer-auth')}
                          className="px-2 py-1 rounded-lg bg-[#0A1830] text-[#F5DFB5] text-[10px] font-bold cursor-pointer"
                        >
                          نمایش در پیش‌نمایش
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <label className="flex flex-col gap-1 px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">
                          <span className="text-[10px]">پس‌زمینه کارت</span>
                          <input
                            type="color"
                            value={appearance.customerAuthCardBgColor || '#FFFFFF'}
                            onChange={(e) =>
                              onSaveBuilderState(
                                { ...appearance, customerAuthCardBgColor: e.target.value },
                                'تغییر رنگ کارت صفحه ورود کاربران'
                              )
                            }
                            className="w-full h-5 rounded cursor-pointer"
                          />
                        </label>
                        <label className="flex flex-col gap-1 px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">
                          <span className="text-[10px]">نوار بالای کارت</span>
                          <input
                            type="color"
                            value={appearance.customerAuthHeaderBgColor || '#0A1830'}
                            onChange={(e) =>
                              onSaveBuilderState(
                                { ...appearance, customerAuthHeaderBgColor: e.target.value },
                                'تغییر رنگ نوار بالای صفحه ورود کاربران'
                              )
                            }
                            className="w-full h-5 rounded cursor-pointer"
                          />
                        </label>
                        <label className="flex flex-col gap-1 px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">
                          <span className="text-[10px]">رنگ دکمه اصلی</span>
                          <input
                            type="color"
                            value={appearance.customerAuthButtonBgColor || '#C99E67'}
                            onChange={(e) =>
                              onSaveBuilderState(
                                { ...appearance, customerAuthButtonBgColor: e.target.value },
                                'تغییر رنگ دکمه صفحه ورود کاربران'
                              )
                            }
                            className="w-full h-5 rounded cursor-pointer"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            تب پیش‌فرض فرم
                          </label>
                          <select
                            value={appearance.customerAuthDefaultTab || 'login'}
                            onChange={(e) =>
                              onSaveBuilderState(
                                {
                                  ...appearance,
                                  customerAuthDefaultTab: e.target.value as 'login' | 'register',
                                },
                                'تغییر تب پیش‌فرض صفحه ورود کاربران'
                              )
                            }
                            className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                          >
                            <option value="login">ورود به حساب</option>
                            <option value="register">ثبت‌نام جدید</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            روش ورود پیش‌فرض
                          </label>
                          <select
                            value={appearance.customerAuthDefaultMethod || 'otp'}
                            onChange={(e) =>
                              onSaveBuilderState(
                                {
                                  ...appearance,
                                  customerAuthDefaultMethod: e.target.value as 'otp' | 'password',
                                },
                                'تغییر روش ورود پیش‌فرض کاربران'
                              )
                            }
                            className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                          >
                            <option value="otp">کد یکبار مصرف پیامکی</option>
                            <option value="password">رمز عبور ثابت</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {liveSectionId === 'admin-login' && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-900">
                          امکانات ظاهری و رفتاری صفحه ورود مدیران
                        </span>
                        <button
                          type="button"
                          onClick={() => navigatePreviewTo('admin-login')}
                          className="px-2 py-1 rounded-lg bg-[#0A1830] text-[#F5DFB5] text-[10px] font-bold cursor-pointer"
                        >
                          نمایش در پیش‌نمایش
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">
                          <span className="text-[11px]">رنگ کارت ورود</span>
                          <input
                            type="color"
                            value={appearance.adminLoginCardBgColor || '#FFFFFF'}
                            onChange={(e) =>
                              onSaveBuilderState(
                                { ...appearance, adminLoginCardBgColor: e.target.value },
                                'تغییر رنگ کارت صفحه ورود مدیران'
                              )
                            }
                            className="w-6 h-5 rounded cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">
                          <span className="text-[11px]">رنگ دکمه ورود</span>
                          <input
                            type="color"
                            value={appearance.adminLoginButtonBgColor || '#0A1830'}
                            onChange={(e) =>
                              onSaveBuilderState(
                                { ...appearance, adminLoginButtonBgColor: e.target.value },
                                'تغییر رنگ دکمه ورود مدیران'
                              )
                            }
                            className="w-6 h-5 rounded cursor-pointer"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            روش ورود پیش‌فرض
                          </label>
                          <select
                            value={appearance.adminLoginAuthDefaultMethod || 'otp'}
                            onChange={(e) =>
                              onSaveBuilderState(
                                {
                                  ...appearance,
                                  adminLoginAuthDefaultMethod: e.target.value as 'otp' | 'password',
                                },
                                'تغییر روش ورود پیش‌فرض مدیران'
                              )
                            }
                            className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
                          >
                            <option value="otp">کد یکبار مصرف پیامکی</option>
                            <option value="password">رمز عبور ثابت</option>
                          </select>
                        </div>
                        <label className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-white border border-slate-200 font-bold cursor-pointer self-end">
                          <span className="text-[11px]">دکمه بازگشت</span>
                          <input
                            type="checkbox"
                            checked={appearance.adminLoginShowBackLink !== false}
                            onChange={(e) =>
                              onSaveBuilderState(
                                { ...appearance, adminLoginShowBackLink: e.target.checked },
                                'تغییر نمایش دکمه بازگشت صفحه ورود'
                              )
                            }
                          />
                        </label>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          لوگو / تصویر بالای فرم ورود (اختیاری)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            dir="ltr"
                            value={appearance.adminLoginLogoUrl || ''}
                            onChange={(e) =>
                              onSaveBuilderState(
                                { ...appearance, adminLoginLogoUrl: e.target.value },
                                'تغییر لوگوی صفحه ورود مدیران'
                              )
                            }
                            placeholder="https://... یا آپلود تصویر"
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                          />
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-bold text-slate-700 cursor-pointer shrink-0">
                            <Upload className="w-3 h-3" />
                            <span>
                              {uploadingFieldKey === 'admin-login-logo' ? 'در حال آپلود...' : 'آپلود'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingFieldKey === 'admin-login-logo'}
                              onChange={(e) =>
                                void handlePersistentImageUpload(
                                  e,
                                  'admin-login-logo',
                                  (url) =>
                                    onSaveBuilderState(
                                      { ...appearance, adminLoginLogoUrl: url },
                                      'آپلود لوگوی صفحه ورود مدیران'
                                    ),
                                  'لوگوی صفحه ورود مدیران ذخیره شد.',
                                  'admin-login-logo'
                                )
                              }
                              className="hidden"
                            />
                          </label>
                          {appearance.adminLoginLogoUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleDeleteUploadedMedia(
                                  appearance.adminLoginLogoUrl,
                                  () =>
                                    onSaveBuilderState(
                                      { ...appearance, adminLoginLogoUrl: '' },
                                      'حذف لوگوی صفحه ورود مدیران'
                                    ),
                                  'لوگوی صفحه ورود مدیران حذف شد.'
                                )
                              }
                              title="حذف لوگو"
                              aria-label="حذف لوگوی صفحه ورود مدیران"
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="mt-1.5">
                          <ImageSlotPixelGuide
                            slotKey="admin-login-logo"
                            activeViewport={viewport}
                            uploadedDims={uploadedImageDimsByKey['admin-login-logo']}
                            compact
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {liveSectionId === 'admin-panel' && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-900">
                          امکانات ظاهری و رنگ‌بندی پنل مدیریت
                        </span>
                        <button
                          type="button"
                          onClick={() => navigatePreviewTo('admin-panel')}
                          className="px-2 py-1 rounded-lg bg-[#0A1830] text-[#F5DFB5] text-[10px] font-bold cursor-pointer"
                        >
                          نمایش در پیش‌نمایش
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">
                          <span className="text-[11px]">نوار کناری (Sidebar)</span>
                          <input
                            type="color"
                            value={appearance.adminPanelSidebarBgColor || '#0A1830'}
                            onChange={(e) =>
                              onSaveBuilderState(
                                { ...appearance, adminPanelSidebarBgColor: e.target.value },
                                'تغییر رنگ نوار کناری پنل مدیریت'
                              )
                            }
                            className="w-6 h-5 rounded cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">
                          <span className="text-[11px]">هدر بالای پنل</span>
                          <input
                            type="color"
                            value={appearance.adminPanelHeaderBgColor || '#FFFFFF'}
                            onChange={(e) =>
                              onSaveBuilderState(
                                { ...appearance, adminPanelHeaderBgColor: e.target.value },
                                'تغییر رنگ هدر بالای پنل مدیریت'
                              )
                            }
                            className="w-6 h-5 rounded cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">
                          <span className="text-[11px]">زمینه پیشخوان</span>
                          <input
                            type="color"
                            value={appearance.adminPanelBgColor || '#F6F7FB'}
                            onChange={(e) =>
                              onSaveBuilderState(
                                { ...appearance, adminPanelBgColor: e.target.value },
                                'تغییر رنگ پس‌زمینه پنل مدیریت'
                              )
                            }
                            className="w-6 h-5 rounded cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">
                          <span className="text-[11px]">رنگ دکمه فعال</span>
                          <input
                            type="color"
                            value={appearance.adminPanelAccentColor || '#C99E67'}
                            onChange={(e) =>
                              onSaveBuilderState(
                                { ...appearance, adminPanelAccentColor: e.target.value },
                                'تغییر رنگ تاکیدی پنل مدیریت'
                              )
                            }
                            className="w-6 h-5 rounded cursor-pointer"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {liveSectionId === 'footer' && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="flex items-center gap-1.5 font-extrabold text-slate-900">
                        <ShieldCheck className="w-4 h-4 text-[#1B4F91]" />
                        <span>تصویر و لینک نماد اعتماد (اینماد)</span>
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          آدرس تصویر اینماد یا آپلود
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            dir="ltr"
                            value={appearance.enamadImageUrl || ''}
                            onChange={(e) =>
                              onSaveBuilderState(
                                { ...appearance, enamadImageUrl: e.target.value },
                                'تغییر تصویر اینماد فوتر'
                              )
                            }
                            placeholder="https://..."
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                          />
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-bold text-slate-700 cursor-pointer shrink-0">
                            <Upload className="w-3 h-3" />
                            <span>
                              {uploadingFieldKey === 'footer-enamad' ? 'در حال آپلود...' : 'آپلود'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingFieldKey === 'footer-enamad'}
                              onChange={handleLiveEnamadUpload}
                              className="hidden"
                            />
                          </label>
                          {appearance.enamadImageUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleDeleteUploadedMedia(
                                  appearance.enamadImageUrl,
                                  () =>
                                    onSaveBuilderState(
                                      { ...appearance, enamadImageUrl: '' },
                                      'حذف تصویر اینماد فوتر'
                                    ),
                                  'تصویر اینماد حذف شد.'
                                )
                              }
                              title="حذف تصویر اینماد"
                              aria-label="حذف تصویر اینماد"
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="mt-1.5">
                          <ImageSlotPixelGuide
                            slotKey="enamad-logo"
                            activeViewport={viewport}
                            uploadedDims={uploadedImageDimsByKey['footer-enamad']}
                            compact
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          لینک تاییدیه اینماد (اختیاری)
                        </label>
                        <input
                          type="url"
                          dir="ltr"
                          value={appearance.enamadLinkUrl || ''}
                          onChange={(e) =>
                            onSaveBuilderState(
                              { ...appearance, enamadLinkUrl: e.target.value },
                              'تغییر لینک تاییدیه اینماد'
                            )
                          }
                          placeholder="https://trustseal.enamad.ir/..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                        />
                      </div>
                    </div>
                  )}

                  {liveSectionId === 'global' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        {[
                          { key: 'headerBgColor' as const, label: 'پس‌زمینه هدر' },
                          { key: 'footerBgColor' as const, label: 'پس‌زمینه فوتر' },
                          { key: 'pageBgColor' as const, label: 'پس‌زمینه صفحات' },
                          { key: 'primaryGoldColor' as const, label: 'طلایی برند' },
                        ].map((clr) => (
                          <label
                            key={clr.key}
                            className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 font-bold"
                          >
                            <span>{clr.label}</span>
                            <input
                              type="color"
                              value={String(appearance[clr.key])}
                              onChange={(e) =>
                                onSaveBuilderState(
                                  { ...appearance, [clr.key]: e.target.value },
                                  `تغییر ${clr.label}`
                                )
                              }
                              className="w-8 h-6 rounded cursor-pointer"
                            />
                          </label>
                        ))}
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">فونت اصلی سایت</label>
                        <select
                          value={appearance.fontFamily || 'Vazirmatn'}
                          onChange={(e) =>
                            onSaveBuilderState(
                              {
                                ...appearance,
                                fontFamily: e.target.value as SiteAppearanceConfig['fontFamily'],
                              },
                              'تغییر فونت اصلی سایت'
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
                        >
                          <option value="Vazirmatn">وزیرمتن (Vazirmatn)</option>
                          <option value="Cormorant Garamond">Cormorant Garamond + وزیرمتن</option>
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            گردی گوشه دکمه‌ها و کارت‌ها
                          </label>
                          <select
                            value={appearance.borderRadiusScale}
                            onChange={(e) =>
                              onSaveBuilderState(
                                {
                                  ...appearance,
                                  borderRadiusScale: e.target
                                    .value as SiteAppearanceConfig['borderRadiusScale'],
                                },
                                'تغییر انحنای گوشه‌ها'
                              )
                            }
                            className="w-full px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
                          >
                            <option value="sharp">تند و کلاسیک (Sharp)</option>
                            <option value="rounded">متعادل (Rounded)</option>
                            <option value="pill">گرد کامل (Pill)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            اندازه قلم پایه (px)
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            min={13}
                            max={20}
                            value={appearance.baseFontSizePx || 16}
                            onChange={(e) =>
                              onSaveBuilderState(
                                {
                                  ...appearance,
                                  baseFontSizePx: Math.max(13, Math.min(20, Number(e.target.value) || 16)),
                                },
                                'تغییر اندازه قلم پایه سایت'
                              )
                            }
                            className="w-full px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left font-bold"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-slate-100">
                        <p className="font-extrabold text-slate-900">نمایش بخش‌های صفحه اصلی</p>
                        {SECTION_TOGGLES.map((st) => (
                          <label
                            key={String(st.key)}
                            className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200 font-bold cursor-pointer"
                          >
                            <span>{st.label}</span>
                            <input
                              type="checkbox"
                              checked={Boolean(appearance[st.key])}
                              onChange={(e) =>
                                onSaveBuilderState(
                                  { ...appearance, [st.key]: e.target.checked },
                                  `تغییر نمایش ${st.label}`
                                )
                              }
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Live Interactive Storefront & Admin Iframe */}
              <div
                className={
                  isFullscreenPreview
                    ? 'fixed inset-0 z-50 bg-slate-950/95 p-3 sm:p-5 flex flex-col gap-3 overflow-y-auto'
                    : 'xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-4 space-y-3'
                }
              >
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b ${
                    isFullscreenPreview ? 'border-slate-700 bg-white rounded-2xl p-3' : 'border-slate-100'
                  }`}
                >
                  <div className="space-y-1.5">
                    <span className="block font-extrabold text-slate-900">
                      پیش‌نمایش زنده سایت، ورود کاربران، ورود مدیران و پنل مدیریت
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {(
                        [
                          { id: 'home', label: 'خانه' },
                          { id: 'shop', label: 'فروشگاه' },
                          { id: 'product', label: 'جزئیات محصول' },
                          { id: 'about', label: 'درباره ما' },
                          { id: 'contact', label: 'تماس با ما' },
                          { id: 'cms', label: 'قوانین و راهنما' },
                          { id: 'cart', label: 'سبد خرید' },
                          { id: 'wishlist', label: 'علاقه‌مندی' },
                          { id: 'checkout', label: 'تسویه حساب' },
                          { id: 'customer-auth', label: 'ورود کاربران' },
                          { id: 'customer-account', label: 'پنل کاربر' },
                          { id: 'admin-login', label: 'ورود مدیران' },
                          { id: 'admin-panel', label: 'پنل مدیریت' },
                        ] as Array<{ id: LivePreviewRouteTarget; label: string }>
                      ).map((routeBtn) => (
                        <button
                          key={routeBtn.id}
                          type="button"
                          onClick={() => navigatePreviewTo(routeBtn.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                            previewTarget === routeBtn.id
                              ? 'bg-[#C99E67] text-[#0A1830]'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {routeBtn.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                      {[
                        { id: 'desktop', label: 'دسکتاپ', icon: Monitor },
                        { id: 'tablet', label: 'تبلت', icon: Tablet },
                        { id: 'mobile', label: 'موبایل', icon: Smartphone },
                      ].map((vp) => {
                        const Icon = vp.icon;
                        return (
                          <button
                            key={vp.id}
                            type="button"
                            onClick={() => setViewport(vp.id as PreviewViewport)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                              viewport === vp.id ? 'bg-[#0A1830] text-white' : 'text-slate-600'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{vp.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      data-testid="toggle-fullscreen-preview"
                      onClick={() => setIsFullscreenPreview((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold cursor-pointer transition ${
                        isFullscreenPreview
                          ? 'bg-rose-600 text-white hover:bg-rose-700'
                          : 'bg-[#0A1830] text-[#F5DFB5] hover:bg-[#14294A]'
                      }`}
                    >
                      {isFullscreenPreview ? (
                        <>
                          <Minimize2 className="w-3.5 h-3.5" />
                          <span>خروج از تمام‌صفحه (Esc)</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>پیش‌نمایش تمام‌صفحه</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div
                  className={
                    viewport === 'mobile' && !isFullscreenPreview
                      ? 'grid grid-cols-1 lg:grid-cols-12 gap-4 items-start'
                      : 'space-y-3'
                  }
                >
                  <div
                    className={
                      viewport === 'mobile' && !isFullscreenPreview
                        ? 'lg:col-span-6 overflow-x-auto flex justify-center'
                        : 'w-full overflow-x-auto flex-1 flex justify-center'
                    }
                  >
                    <div
                      className={`${
                        viewport === 'desktop' ? 'w-full' : previewWidthClass
                      } rounded-xl overflow-hidden border border-slate-300 bg-[#08152C] transition-all`}
                    >
                      <iframe
                        key={`${iframeReloadKey}-${iframeSrc}`}
                        ref={iframeRef}
                        src={iframeSrc}
                        title="پیش‌نمایش و ویرایش زنده فروشگاه شَـم گالری"
                        onLoad={syncPreviewIframe}
                        className={`w-full bg-white border-0 ${
                          isFullscreenPreview ? 'h-[calc(100vh-140px)] min-h-[620px]' : 'h-[640px]'
                        }`}
                      />
                    </div>
                  </div>

                  <div className={viewport === 'mobile' && !isFullscreenPreview ? 'lg:col-span-6' : ''}>
                    <LiveElementTransformInspector
                      selectedElement={selectedLiveElement}
                      viewport={viewport}
                      elementStyles={appearance.elementStyles}
                      hiddenElements={appearance.hiddenElements}
                      contentValue={
                        selectedLiveElement?.contentKey
                          ? content[selectedLiveElement.contentKey] || ''
                          : undefined
                      }
                      quickPickElements={quickPickLiveElements}
                      onSelectElement={(picked) => {
                        setSelectedLiveElement(picked);
                        try {
                          iframeRef.current?.contentWindow?.postMessage(
                            { type: 'SHAM_SELECT_LIVE_ELEMENT', elementId: picked?.elementId || null },
                            window.location.origin
                          );
                        } catch {
                          // ignore
                        }
                      }}
                      onPatchElementStyle={updateElementStyleForViewport}
                      onResetElementStyle={resetElementStyleForViewport}
                      onToggleHideElement={(elementId, hide) => {
                        const nextHidden = toggleHiddenElementMap(
                          latestAppearanceRef.current.hiddenElements,
                          elementId,
                          hide
                        );
                        onSaveBuilderState(
                          { ...latestAppearanceRef.current, hiddenElements: nextHidden },
                          hide ? 'مخفی‌سازی المان در پیش‌نمایش' : 'بازگردانی المان در پیش‌نمایش'
                        );
                      }}
                      onUpdateTextValue={onSaveContentKey}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODE 4: Revisions History & Rollback */}
      {mode === 'revisions' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
          <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
            تاریخچه نسخه‌های صفحه‌ساز و بازگشت به نسخه قبلی
          </h3>
          {(appearance.builderRevisions || []).length === 0 ? (
            <p className="text-slate-500 py-4">هنوز نسخه‌ای در تاریخچه ذخیره نشده است.</p>
          ) : (
            (appearance.builderRevisions || []).map((rev) => (
              <div
                key={rev.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div>
                  <p className="font-extrabold text-slate-900">
                    {rev.note}{' '}
                    {rev.published && (
                      <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded mr-1">
                        منتشرشده
                      </span>
                    )}
                  </p>
                  <p className="text-slate-500">
                    توسط: {rev.author} · ساعت: {rev.savedAt} · {toPersianDigits(rev.sections.length)} بخش
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    commitDraft(rev.sections);
                    setMode('canvas');
                    notify('نسخه انتخاب‌شده روی بوم ویرایشگر بازگردانی شد.');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#C99E67]" />
                  <span>بازگشت به این نسخه</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
