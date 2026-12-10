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
  CustomElementorBlock,
  EditableContentMap,
  HeroSlideConfig,
  ManagedUser,
  PageId,
  Product,
  SectionLinkOverride,
  SectionStyleOverride,
  SiteAppearanceConfig,
  StoreDatabase,
  VisualBuilderSection,
} from '../../types/store';
import {
  buildLivePreviewIframeUrl,
  formatToman,
  LivePreviewRouteTarget,
  toPersianDigits,
} from '../../utils/storeLogic';
import { JalaliDatePicker } from '../JalaliDatePicker';

interface VisualPageBuilderTabProps {
  appearance: SiteAppearanceConfig;
  content: EditableContentMap;
  products: Product[];
  actorName: string;
  previewAdminSession?: {
    token: string;
    user: ManagedUser;
    db: StoreDatabase;
  };
  onSaveBuilderState: (
    nextAppearance: SiteAppearanceConfig,
    summary: string
  ) => void;
  onSaveContentKey: (key: string, value: string) => void;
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
  | 'footer'
  | 'custom-blocks'
  | 'customer-auth'
  | 'admin-login'
  | 'admin-panel';

const LIVE_SECTIONS: Array<{
  id: LiveSectionId;
  label: string;
  toggleKey?: keyof SiteAppearanceConfig;
  contentKeys: Array<{ key: string; label: string; multiline?: boolean }>;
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
  },
  {
    id: 'hero',
    label: 'بنر اصلی (Hero)',
    toggleKey: 'showHeroSection',
    contentKeys: [
      { key: 'hero.slide1.title', label: 'تیتر اصلی اسلاید اول' },
      { key: 'hero.slide1.subtitle', label: 'متن توضیحی اسلاید اول', multiline: true },
      { key: 'hero.slide1.cta', label: 'متن دکمه اسلاید اول' },
    ],
  },
  {
    id: 'categories',
    label: 'دسته‌بندی‌ها',
    toggleKey: 'showCategoriesSection',
    contentKeys: [
      { key: 'cat.accessories', label: 'کارت اول (اکسسوری)' },
      { key: 'cat.women', label: 'کارت دوم (پوشاک زنانه)' },
      { key: 'cat.outerwear', label: 'کارت سوم (کت و ترنچ‌کت)' },
      { key: 'cat.knitwear', label: 'کارت چهارم (بافت و پلیور)' },
      { key: 'cat.shoes', label: 'کارت پنجم (کیف و کفش)' },
    ],
  },
  {
    id: 'story',
    label: 'داستان ما (Story)',
    toggleKey: 'showStorySection',
    contentKeys: [
      { key: 'story.kicker', label: 'برچسب بالای داستان' },
      { key: 'story.title', label: 'تیتر بخش داستان ما' },
      { key: 'story.description', label: 'متن داستان برند', multiline: true },
      { key: 'story.cta', label: 'متن دکمه داستان ما' },
    ],
  },
  {
    id: 'trust',
    label: 'نوار مزایا و اعتماد',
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
  },
  {
    id: 'curated',
    label: 'کالکشن منتخب',
    toggleKey: 'showCuratedSection',
    contentKeys: [{ key: 'curated.title', label: 'عنوان بخش کالکشن منتخب' }],
  },
  {
    id: 'newsletter',
    label: 'خبرنامه',
    toggleKey: 'showNewsletterSection',
    contentKeys: [
      { key: 'newsletter.title', label: 'تیتر خبرنامه' },
      { key: 'newsletter.subtitle', label: 'توضیح خبرنامه', multiline: true },
      { key: 'newsletter.placeholder', label: 'متن راهنمای ایمیل' },
      { key: 'newsletter.cta', label: 'متن دکمه عضویت' },
    ],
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
  },
  {
    id: 'customer-auth',
    label: 'صفحه ورود کاربران',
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
    contentKeys: [
      { key: 'admin.panel.brandTitle', label: 'نام برند در منوی کناری پنل' },
      { key: 'admin.panel.brandSubtitle', label: 'زیرعنوان منوی کناری پنل' },
      { key: 'admin.panel.headerSubtitlePrefix', label: 'متن زیرعنوان هدر بالای پنل' },
      { key: 'admin.panel.viewStoreBtn', label: 'متن دکمه مشاهده فروشگاه' },
      { key: 'admin.panel.logoutBtn', label: 'متن دکمه خروج امن' },
      { key: 'admin.panel.welcomeNote', label: 'نوار پیام راهنمای بالای پنل مدیریت' },
    ],
  },
];

export const VisualPageBuilderTab: React.FC<VisualPageBuilderTabProps> = ({
  appearance,
  content,
  products,
  actorName,
  previewAdminSession,
  onSaveBuilderState,
  onSaveContentKey,
  onResetContent,
}) => {
  const [mode, setMode] = useState<BuilderMode>('appearance');
  const [viewport, setViewport] = useState<PreviewViewport>('desktop');
  const [liveSectionId, setLiveSectionId] = useState<LiveSectionId>('hero');
  const [previewTarget, setPreviewTarget] = useState<LivePreviewRouteTarget>('home');
  const [iframeSrc, setIframeSrc] = useState<string>(() => buildLivePreviewIframeUrl('home'));
  const iframeReadyRef = React.useRef<boolean>(false);
  const previewTargetRef = React.useRef<LivePreviewRouteTarget>('home');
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
  const [undoStack, setUndoStack] = useState<VisualBuilderSection[][]>([]);
  const [redoStack, setRedoStack] = useState<VisualBuilderSection[][]>([]);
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

  useEffect(() => {
    const incoming =
      appearance.visualSectionsDraft && appearance.visualSectionsDraft.length > 0
        ? appearance.visualSectionsDraft
        : appearance.visualSectionsPublished || [];
    setDraftSections(incoming);
    setScheduleDate(appearance.scheduledPublishAt || '');
  }, [
    appearance.visualSectionsDraft,
    appearance.visualSectionsPublished,
    appearance.scheduledPublishAt,
  ]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4500);
  };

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
        const page = target === 'shop' ? 'shop' : target === 'customer-auth' ? 'account' : 'home';
        targetWin.postMessage(
          {
            type: 'SHAM_NAVIGATE_PAGE',
            page,
            ...(target === 'customer-auth' ? { previewView: 'login' } : {}),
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
  }, [appearance, content, previewAdminSession, pushTargetViewToIframe]);

  useEffect(() => {
    syncPreviewIframe();
  }, [syncPreviewIframe]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data as
        | { type?: string; key?: string; value?: string; sectionId?: string }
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
      } else if (msg.type === 'SHAM_LIVE_SELECT_SECTION' && typeof msg.sectionId === 'string') {
        const valid = LIVE_SECTIONS.find((s) => s.id === msg.sectionId);
        if (valid) {
          setLiveSectionId(valid.id);
          if (valid.id === 'admin-login') {
            previewTargetRef.current = 'admin-login';
            setPreviewTarget('admin-login');
          } else if (valid.id === 'admin-panel') {
            previewTargetRef.current = 'admin-panel';
            setPreviewTarget('admin-panel');
          } else if (valid.id === 'customer-auth') {
            previewTargetRef.current = 'customer-auth';
            setPreviewTarget('customer-auth');
          } else if (
            previewTargetRef.current === 'admin-login' ||
            previewTargetRef.current === 'admin-panel'
          ) {
            previewTargetRef.current = 'home';
            setPreviewTarget('home');
          }
          notify(`بخش «${valid.label}» برای ویرایش انتخاب شد.`);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onSaveContentKey, pushTargetViewToIframe, syncPreviewIframe]);

  const navigatePreviewTo = React.useCallback(
    (target: LivePreviewRouteTarget) => {
      const prevTarget = previewTargetRef.current;
      previewTargetRef.current = target;
      setPreviewTarget(target);

      const isAdminGroup = (t: LivePreviewRouteTarget) => t === 'admin-login' || t === 'admin-panel';
      const isStoreGroup = (t: LivePreviewRouteTarget) =>
        t === 'home' || t === 'shop' || t === 'customer-auth';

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

      if (target === 'admin-login') {
        setLiveSectionId('admin-login');
      } else if (target === 'admin-panel') {
        setLiveSectionId('admin-panel');
      } else if (target === 'customer-auth') {
        setLiveSectionId('customer-auth');
      } else if (
        liveSectionId === 'admin-login' ||
        liveSectionId === 'admin-panel' ||
        liveSectionId === 'customer-auth'
      ) {
        setLiveSectionId('hero');
      }
    },
    [liveSectionId, pushTargetViewToIframe]
  );

  const commitDraft = (nextSections: VisualBuilderSection[]) => {
    setUndoStack((prev) => [...prev.slice(-19), draftSections]);
    setRedoStack([]);
    setDraftSections(nextSections);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, draftSections]);
    setUndoStack((u) => u.slice(0, -1));
    setDraftSections(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, draftSections]);
    setRedoStack((r) => r.slice(0, -1));
    setDraftSections(next);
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

      {/* MODE 1: 3-Pane Visual Elementor Canvas */}
      {mode === 'canvas' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* PANE 1 (Right in RTL): Widgets Palette & Layout Templates */}
          <div className="xl:col-span-3 bg-white border border-slate-200 rounded-2xl p-4 space-y-4 text-xs">
            <div className="space-y-2 pb-3 border-b border-slate-100">
              <p className="font-extrabold text-slate-900">افزودن بخش ستون‌بندی جدید</p>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 2, 3] as const).map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => handleAddSectionWithColumns(col)}
                    className="py-2 rounded-xl bg-slate-100 hover:bg-[#0A1830] hover:text-white font-bold cursor-pointer transition"
                  >
                    {toPersianDigits(col)} ستونه
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <p className="font-extrabold text-slate-900">ویجت‌ها (کلیک یا Drag به بخش)</p>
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
                        onClick={() => handleDropWidgetToSection(item)}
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

            {/* Saved Templates */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="font-extrabold text-slate-900">الگوهای ذخیره‌شده ({toPersianDigits((appearance.savedTemplates || []).length)})</p>
              {(appearance.savedTemplates || []).length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  هر بخش را می‌توانید به عنوان الگوی آماده ذخیره و مجدداً استفاده کنید.
                </p>
              ) : (
                (appearance.savedTemplates || []).map((tpl) => (
                  <button
                    key={tpl.id}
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
                    className="w-full text-right px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 font-bold text-amber-900 cursor-pointer"
                  >
                    + درج «{tpl.name}»
                  </button>
                ))
              )}
            </div>
          </div>

          {/* PANE 2 (Center): Live Responsive Preview Canvas */}
          <div className="xl:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs">
              <span className="font-extrabold text-slate-900">
                بوم پیش‌نمایش زنده صفحه‌ساز
              </span>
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

            <div className={`${previewWidthClass} space-y-4 transition-all`}>
              {draftSections.length === 0 ? (
                <div className="p-10 rounded-2xl border-2 border-dashed border-slate-300 text-center text-xs text-slate-500">
                  از ستون ویجت‌ها یک بخش یا المان اضافه کنید تا در اینجا به صورت زنده پیش‌نمایش شود.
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
                            const newW = createWidget(found);
                            commitDraft(
                              draftSections.map((s) =>
                                s.id === sec.id ? { ...s, widgets: [...s.widgets, newW] } : s
                              )
                            );
                            setSelectedSectionId(sec.id);
                            setSelectedWidgetId(newW.id);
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
                      onClick={() => setSelectedSectionId(sec.id)}
                      style={{ backgroundColor: sec.bgColor, paddingBlock: `${sec.paddingY}px` }}
                      className={`rounded-2xl px-4 border-2 transition cursor-pointer space-y-3 ${
                        isSecSelected ? 'border-[#0A1830]' : 'border-slate-200'
                      } ${!sec.visible ? 'opacity-50' : ''}`}
                    >
                      {/* Section Mini Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white/90 px-3 py-1.5 rounded-xl border border-slate-200">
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
                            aria-label="بالا"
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
                            aria-label="پایین"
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
                            }}
                            className="p-1 rounded text-rose-600 bg-rose-50 cursor-pointer"
                            title="حذف بخش"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {/* Widgets Grid Inside Section */}
                      <div className={`grid ${gridColsClass} gap-3`}>
                        {sec.widgets.map((w) => {
                          const wSelected = activeWidget?.id === w.id && isSecSelected;
                          return (
                            <div
                              key={w.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedSectionId(sec.id);
                                setSelectedWidgetId(w.id);
                              }}
                              style={{
                                backgroundColor: w.styles.bgColor,
                                color: w.styles.textColor,
                                padding: `${w.styles.paddingPx}px`,
                                borderRadius: `${w.styles.borderRadiusPx}px`,
                                textAlign: w.styles.textAlign,
                                fontSize: `${w.styles.fontSizePx}px`,
                              }}
                              className={`border transition cursor-pointer space-y-2 ${
                                wSelected
                                  ? 'ring-2 ring-[#C99E67] border-[#C99E67]'
                                  : 'border-slate-200/80'
                              }`}
                            >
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
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* PANE 3 (Left in RTL): Selected Section & Widget Inspector */}
          <div className="xl:col-span-3 bg-white border border-slate-200 rounded-2xl p-4 space-y-4 text-xs">
            <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
              بازرس و ویرایشگر المان انتخاب‌شده
            </h3>

            {activeSection ? (
              <div className="space-y-3 pb-3 border-b border-slate-100">
                <p className="font-bold text-slate-800">تنظیمات بخش: {activeSection.name}</p>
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
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">تعداد ستون</label>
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
                    <label className="block font-semibold text-slate-600 mb-1">رنگ زمینه بخش</label>
                    <input
                      type="color"
                      value={activeSection.bgColor}
                      onChange={(e) => updateSelectedSection({ bgColor: e.target.value })}
                      className="w-full h-8 rounded border border-slate-200 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-slate-400">ابتدا یک بخش را انتخاب کنید.</p>
            )}

            {activeWidget && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-slate-800">تنظیمات ویجت</p>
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
                      <option value="women">پوشاک زنانه</option>
                      <option value="men">پوشاک مردانه</option>
                      <option value="bags-shoes">کیف و کفش</option>
                      <option value="accessories">اکسسوری</option>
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
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">لینک یا آپلود تصویر (اختیاری)</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      dir="ltr"
                      value={activeWidget.imageUrl || ''}
                      onChange={(e) => updateSelectedWidget({ imageUrl: e.target.value })}
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left"
                    />
                    <label className="px-2 py-1.5 rounded-lg bg-slate-100 border border-slate-300 font-bold cursor-pointer shrink-0">
                      آپلود
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          if (file.size > 900 * 1024) {
                            notify('حجم تصویر نباید بیشتر از ۹۰۰ کیلوبایت باشد.');
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              updateSelectedWidget({ imageUrl: reader.result });
                            }
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                  </div>
                </div>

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
          </div>
        </div>
      )}

      {/* MODE 2: Separate Simple Plain-Text CMS Editor */}
      {mode === 'texts' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                ویرایش ساده متون سایت بدون نیاز به صفحه‌ساز
              </h3>
              <p className="text-slate-500">
                هر تیتر، زیرعنوان یا متن فوتر و صفحات را سریع پیدا و مستقیماً ویرایش کنید.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={textSearch}
                onChange={(e) => setTextSearch(e.target.value)}
                placeholder="جست‌وجو در متون سایت..."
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredTextFields.map((field) => (
              <div key={field.key} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex justify-between">
                  <label className="font-bold text-slate-800">{field.label}</label>
                  <span className="text-[10px] text-slate-400">{field.section}</span>
                </div>
                {field.multiline ? (
                  <textarea
                    rows={2}
                    value={content[field.key] || ''}
                    onChange={(e) => onSaveContentKey(field.key, e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200"
                  />
                ) : (
                  <input
                    type="text"
                    value={content[field.key] || ''}
                    onChange={(e) => onSaveContentKey(field.key, e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200"
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODE 3: Live Site Editor + Global Appearance, Colors, Font, Enamad */}
      {mode === 'appearance' && (() => {
        const isLiveEnabled = appearance.liveEditEnabled !== false;
        const activeLiveSection =
          LIVE_SECTIONS.find((s) => s.id === liveSectionId) || LIVE_SECTIONS[0];

        const handleImageDataUpload = (
          e: React.ChangeEvent<HTMLInputElement>,
          onLoaded: (dataUrl: string) => void
        ) => {
          const file = e.target.files?.[0];
          if (!file) return;
          if (file.size > 900 * 1024) {
            notify('حجم تصویر نباید بیشتر از ۹۰۰ کیلوبایت باشد.');
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              onLoaded(reader.result);
            }
          };
          reader.readAsDataURL(file);
        };

        const handleLiveEnamadUpload = (e: React.ChangeEvent<HTMLInputElement>) =>
          handleImageDataUpload(e, (dataUrl) => {
            onSaveBuilderState(
              { ...appearance, showEnamadBadge: true, enamadImageUrl: dataUrl },
              'آپلود تصویر نماد اعتماد (اینماد) در فوتر'
            );
            notify('تصویر اینماد در فوتر به‌روزرسانی شد.');
          });

        const heroSlidesList: HeroSlideConfig[] =
          appearance.heroSlides && appearance.heroSlides.length > 0
            ? appearance.heroSlides
            : [
                {
                  id: 'slide-1',
                  image: appearance.heroImage || '/src/assets/images/hero_celestial_model_1796324212337.jpg',
                  alt: 'کالکشن ویژه شَـم گالری زیر نور ماه',
                  hasOverlayCopy: true,
                  showOverlay: true,
                  titleKey: 'hero.slide1.title',
                  subtitleKey: 'hero.slide1.subtitle',
                  ctaKey: 'hero.slide1.cta',
                  targetPage: 'shop',
                  targetCategory: 'all',
                },
                {
                  id: 'slide-2',
                  image: '/src/assets/images/hero_collection_rack_clean_1796566389452.jpg',
                  alt: 'کالکشن پوشاک و کیف شَـم گالری',
                  hasOverlayCopy: false,
                  showOverlay: false,
                  customCtaText: 'مشاهده کالکشن زنانه',
                  targetPage: 'shop',
                  targetCategory: 'women',
                },
                {
                  id: 'slide-3',
                  image: '/src/assets/images/hero_accessories_watch_clean_1796568719219.jpg',
                  alt: 'اکسسوری و ساعت‌های لوکس شَـم گالری',
                  hasOverlayCopy: false,
                  showOverlay: false,
                  customCtaText: 'خرید اکسسوری و ساعت‌ها',
                  targetPage: 'shop',
                  targetCategory: 'accessories',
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

        const updateSectionStyle = (patch: Partial<SectionStyleOverride>) => {
          const currentMap = appearance.sectionStyles || {};
          const nextOverride: SectionStyleOverride = {
            ...(currentMap[liveSectionId] || {}),
            ...patch,
          };
          onSaveBuilderState(
            {
              ...appearance,
              sectionStyles: {
                ...currentMap,
                [liveSectionId]: nextOverride,
              },
            },
            `تغییر استایل و فرمت بخش «${activeLiveSection.label}»`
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
                          if (sec.id === 'admin-login') {
                            navigatePreviewTo('admin-login');
                          } else if (sec.id === 'admin-panel') {
                            navigatePreviewTo('admin-panel');
                          } else if (sec.id === 'customer-auth') {
                            navigatePreviewTo('customer-auth');
                          } else if (
                            previewTarget === 'admin-login' ||
                            previewTarget === 'admin-panel' ||
                            previewTarget === 'customer-auth'
                          ) {
                            navigatePreviewTo('home');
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
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-extrabold text-slate-900">{activeLiveSection.label}</h4>
                    {activeLiveSection.toggleKey && (
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={appearance[activeLiveSection.toggleKey] !== false}
                          onChange={(e) =>
                            onSaveBuilderState(
                              {
                                ...appearance,
                                [activeLiveSection.toggleKey!]: e.target.checked,
                              },
                              `تغییر وضعیت نمایش ${activeLiveSection.label}`
                            )
                          }
                        />
                        <span>نمایش بخش</span>
                      </label>
                    )}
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
                              image: '/src/assets/images/hero_collection_rack_clean_1796566389452.jpg',
                              alt: 'اسلاید جدید شَـم گالری',
                              hasOverlayCopy: true,
                              showOverlay: true,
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

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          تصویر اسلاید {toPersianDigits(safeHeroSlideIdx + 1)} (لینک یا آپلود)
                        </label>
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
                            <span>آپلود</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleImageDataUpload(e, (url) => {
                                  updateHeroSlideAt(
                                    safeHeroSlideIdx,
                                    { image: url },
                                    `آپلود تصویر اسلاید ${safeHeroSlideIdx + 1}`
                                  );
                                  notify('تصویر اسلاید با موفقیت آپلود و روی سایت اعمال شد.');
                                })
                              }
                            />
                          </label>
                        </div>
                      </div>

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
                            <option value="women">پوشاک زنانه</option>
                            <option value="men">پوشاک مردانه</option>
                            <option value="bags-shoes">کیف و کفش</option>
                            <option value="accessories">اکسسوری</option>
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

                      {heroSlidesList.length > 1 && safeHeroSlideIdx > 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            const filtered = heroSlidesList.filter((_, i) => i !== safeHeroSlideIdx);
                            onSaveBuilderState(
                              { ...appearance, heroSlides: filtered },
                              'حذف اسلاید بنر اصلی'
                            );
                            setActiveHeroSlideIdx(0);
                          }}
                          className="w-full py-1.5 rounded-lg bg-rose-50 text-rose-700 font-bold cursor-pointer"
                        >
                          حذف این اسلاید
                        </button>
                      )}
                    </div>
                  )}

                  {/* STORY IMAGE UPLOAD + LINK EDITOR */}
                  {liveSectionId === 'story' && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          تصویر بخش داستان ما (لینک یا آپلود)
                        </label>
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
                            <span>آپلود</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleImageDataUpload(e, (url) =>
                                  onSaveBuilderState(
                                    { ...appearance, storyImage: url },
                                    'آپلود تصویر جدید داستان ما'
                                  )
                                )
                              }
                            />
                          </label>
                        </div>
                      </div>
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
                                  تصویر باکس (لینک یا آپلود)
                                </label>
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
                                    <span>آپلود</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) =>
                                        handleImageDataUpload(e, (url) =>
                                          updateCustomBlockById(activeCustomBlock.id, {
                                            imageUrl: url,
                                          })
                                        )
                                      }
                                    />
                                  </label>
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
                                    <option value="women">زنانه</option>
                                    <option value="men">مردانه</option>
                                    <option value="bags-shoes">کیف و کفش</option>
                                    <option value="accessories">اکسسوری</option>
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
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* SECTION FORMAT & STYLE OVERRIDES FOR EVERY STOREFRONT SECTION */}
                  {liveSectionId !== 'global' && liveSectionId !== 'custom-blocks' && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                          <Sliders className="w-3.5 h-3.5 text-[#A87D47]" />
                          <span>فرمت و استایل اختصاصی این بخش</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextMap = { ...(appearance.sectionStyles || {}) };
                            delete nextMap[liveSectionId];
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

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">
                          <span className="text-[11px]">رنگ زمینه</span>
                          <input
                            type="color"
                            value={activeStyleOverride.bgColor || '#FAF5EC'}
                            onChange={(e) => updateSectionStyle({ bgColor: e.target.value })}
                            className="w-6 h-5 rounded cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold">
                          <span className="text-[11px]">رنگ متن</span>
                          <input
                            type="color"
                            value={activeStyleOverride.textColor || '#142542'}
                            onChange={(e) => updateSectionStyle({ textColor: e.target.value })}
                            className="w-6 h-5 rounded cursor-pointer"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            فاصله عمودی (px)
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            min={0}
                            max={120}
                            value={activeStyleOverride.paddingY ?? 0}
                            onChange={(e) =>
                              updateSectionStyle({
                                paddingY: Math.max(0, Math.min(120, Number(e.target.value) || 0)),
                              })
                            }
                            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left"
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
                            value={activeStyleOverride.borderRadiusPx ?? 0}
                            onChange={(e) =>
                              updateSectionStyle({
                                borderRadiusPx: Math.max(0, Math.min(64, Number(e.target.value) || 0)),
                              })
                            }
                            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                            تراز متن
                          </label>
                          <select
                            value={activeStyleOverride.textAlign || 'right'}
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
                            <span>آپلود</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) =>
                                handleImageDataUpload(e, (dataUrl) => {
                                  onSaveBuilderState(
                                    { ...appearance, adminLoginLogoUrl: dataUrl },
                                    'آپلود لوگوی صفحه ورود مدیران'
                                  );
                                  notify('لوگوی صفحه ورود مدیران ذخیره شد.');
                                })
                              }
                              className="hidden"
                            />
                          </label>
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
                            <span>آپلود</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleLiveEnamadUpload}
                              className="hidden"
                            />
                          </label>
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
              <div className="xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="space-y-1.5">
                    <span className="block font-extrabold text-slate-900">
                      پیش‌نمایش زنده سایت، ورود کاربران، ورود مدیران و پنل مدیریت
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {(
                        [
                          { id: 'home', label: 'خانه سایت' },
                          { id: 'shop', label: 'فروشگاه' },
                          { id: 'customer-auth', label: 'صفحه ورود کاربران' },
                          { id: 'admin-login', label: 'صفحه ورود مدیران' },
                          { id: 'admin-panel', label: 'داخل پنل مدیریت' },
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

                <div className="w-full overflow-x-auto">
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
                      className="w-full h-[640px] bg-white border-0"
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
