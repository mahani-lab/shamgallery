import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import {
  INITIAL_APPEARANCE_CONFIG,
  INITIAL_PAYMENT_GATEWAYS,
  INITIAL_SEO_SETTINGS,
} from './data/adminUsers';
import {
  INITIAL_USER_PROFILE,
  PRODUCTS as INITIAL_PRODUCTS,
} from './data/products';
import { DEFAULT_SITE_CONTENT } from './data/siteContent';
import {
  INITIAL_BLOG_POSTS,
  INITIAL_CATEGORIES,
  INITIAL_CMS_PAGES,
  INITIAL_COUPONS,
  INITIAL_MENUS,
  INITIAL_SHIPPING_METHODS,
} from './data/storeSeeds';
import type {
  BlogPost,
  CartItem,
  CategoryKey,
  CategoryRecord,
  CheckoutFormState,
  CmsPage as CmsPageRecord,
  DeviceViewportKey,
  DiscountCoupon,
  EditableContentMap,
  Ga4Config,
  GiftCard,
  LoginMethod,
  LoyaltyRewardTier,
  ManagedUser,
  MenuGroup,
  OrderRecord,
  PageId,
  PaymentGatewayConfig,
  Product,
  ProductColorOption,
  RmaRequest,
  ScheduledBanner,
  SectionStyleOverride,
  SeoSettings,
  ShippingMethod,
  SiteAppearanceConfig,
  SupportTicket,
  TicketSubject,
  UserAddress,
  UserProfile,
  ViewportGeometryOverride,
} from './types/store';
import {
  calculateCartTotals,
  calculateCustomerLoyaltyPointsEarned,
  DEFAULT_LOYALTY_TOMAN_PER_POINT,
  decrementProductsStock,
  findFirstAvailableVariant,
  formatPersianDate,
  getActiveProductColors,
  getActiveProductSizes,
  getVariantStock,
  LOYALTY_REWARD_TIERS,
  mergeElementStyleForViewport,
  resolveCustomerLiveViewMode,
  sanitizeStoredArray,
  toggleHiddenElementMap,
  toPersianDigits,
} from './utils/storeLogic';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { DeviceViewportProvider } from './contexts/DeviceViewportContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CustomBlocksRenderer } from './components/CustomBlocksRenderer';
import { LiveElementStyleContext } from './components/EditableText';
import { FloatingSupportWidget } from './components/FloatingSupportWidget';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { MoonLoader } from './components/MoonLoader';
import { StartupAdOverlay } from './components/StartupAdOverlay';
import type { OtpAuthSuccessPayload } from './components/AccountAuthView';
import type { AccountTab } from './pages/AccountPage';
import { HomePage } from './pages/HomePage';

const MobileDrawer = lazyWithRetry(() =>
  import('./components/MobileDrawer').then((m) => ({ default: m.MobileDrawer }))
);
const SearchModal = lazyWithRetry(() =>
  import('./components/SearchModal').then((m) => ({ default: m.SearchModal }))
);
const AboutPage = lazyWithRetry(() =>
  import('./pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const AccountPage = lazyWithRetry(() =>
  import('./pages/AccountPage').then((m) => ({ default: m.AccountPage }))
);
const BlogPage = lazyWithRetry(() =>
  import('./pages/BlogPage').then((m) => ({ default: m.BlogPage }))
);
const CartPage = lazyWithRetry(() =>
  import('./pages/CartPage').then((m) => ({ default: m.CartPage }))
);
const CheckoutPage = lazyWithRetry(() =>
  import('./pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const CmsPage = lazyWithRetry(() =>
  import('./pages/CmsPage').then((m) => ({ default: m.CmsPage }))
);
const ContactPage = lazyWithRetry(() =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const ProductDetailPage = lazyWithRetry(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const ShopPage = lazyWithRetry(() =>
  import('./pages/ShopPage').then((m) => ({ default: m.ShopPage }))
);
const WishlistPage = lazyWithRetry(() =>
  import('./pages/WishlistPage').then((m) => ({ default: m.WishlistPage }))
);

const STORAGE_KEYS = {
  cart: 'sham_cart_v1',
  wishlist: 'sham_wishlist_v1',
  promoCode: 'sham_promo_code_v1',
};

const INITIAL_CART: CartItem[] = [];

const INITIAL_WISHLIST: string[] = [];

function loadArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return sanitizeStoredArray<T>(JSON.parse(raw), fallback);
  } catch {
    return fallback;
  }
}

function loadStringOrEmpty(key: string): string {
  try {
    const raw = localStorage.getItem(key);
    return raw && raw.trim() ? raw.trim() : '';
  } catch {
    return '';
  }
}

function detectTrafficSource(): 'google' | 'social' | 'ads' | 'direct' {
  try {
    const params = new URLSearchParams(window.location.search);
    const utmSource = (params.get('utm_source') || '').toLowerCase();
    const utmMedium = (params.get('utm_medium') || '').toLowerCase();
    if (utmMedium.includes('cpc') || utmMedium.includes('ads') || params.has('gclid')) return 'ads';
    if (utmSource.includes('google') || document.referrer.includes('google.')) return 'google';
    if (
      utmSource.includes('instagram') ||
      utmSource.includes('telegram') ||
      document.referrer.includes('instagram.') ||
      document.referrer.includes('t.me')
    ) {
      return 'social';
    }
    return 'direct';
  } catch {
    return 'direct';
  }
}

interface RouteSnapshot {
  page: PageId;
  category: CategoryKey | 'all';
  productId: string;
  cmsSlug: string;
  accountTab: AccountTab;
}

const VALID_ACCOUNT_TABS: AccountTab[] = [
  'dashboard',
  'orders',
  'rma',
  'wishlist',
  'addresses',
  'profile',
  'faq',
  'support',
];

function resolveInitialRoute(
  productsList: Product[],
  cmsList: CmsPageRecord[],
  redirects?: SeoSettings['redirects']
): {
  page: PageId;
  category?: CategoryKey | 'all';
  productId?: string;
  cmsSlug?: string;
  accountTab?: AccountTab;
} {
  let pathname = window.location.pathname || '/';
  const searchParams = new URLSearchParams(window.location.search);

  if (redirects && redirects.length > 0) {
    const matched = redirects.find((r) => r.fromPath === pathname);
    if (matched && matched.toPath.startsWith('/')) {
      pathname = matched.toPath;
      try {
        window.history.replaceState(null, '', matched.toPath);
      } catch {
        // ignore history error
      }
    }
  }

  if (pathname.startsWith('/product/')) {
    const slug = decodeURIComponent(pathname.replace('/product/', '').split('/')[0] || '');
    const found = productsList.find((p) => p.slug === slug || p.id === slug);
    return { page: 'product', productId: found?.id || productsList[0]?.id };
  }

  if (pathname.startsWith('/page/')) {
    const slug = decodeURIComponent(pathname.replace('/page/', '').split('/')[0] || '');
    const found = cmsList.find((p) => p.slug === slug);
    return { page: 'cms', cmsSlug: found?.slug || slug };
  }

  if (pathname === '/blog') {
    return { page: 'blog', cmsSlug: '' };
  }
  if (pathname.startsWith('/blog/')) {
    const slug = decodeURIComponent(pathname.replace('/blog/', '').split('/')[0] || '');
    return { page: 'blog', cmsSlug: slug };
  }

  if (pathname === '/shop') {
    const cat = searchParams.get('category') as CategoryKey | 'all' | null;
    return { page: 'shop', category: cat || 'all' };
  }
  if (pathname === '/cart') return { page: 'cart' };
  if (pathname === '/checkout') return { page: 'checkout' };
  if (pathname === '/account') {
    const tabParam = searchParams.get('tab') as AccountTab | null;
    return {
      page: 'account',
      accountTab: tabParam && VALID_ACCOUNT_TABS.includes(tabParam) ? tabParam : 'dashboard',
    };
  }
  if (pathname === '/wishlist') return { page: 'wishlist' };
  if (pathname === '/about') return { page: 'about' };
  if (pathname === '/contact') return { page: 'contact' };
  return { page: 'home' };
}

function buildRoutePath(snapshot: RouteSnapshot, productsList: Product[]): string {
  if (snapshot.page === 'shop') {
    return snapshot.category && snapshot.category !== 'all'
      ? `/shop?category=${encodeURIComponent(snapshot.category)}`
      : '/shop';
  }
  if (snapshot.page === 'product') {
    const targetProd = productsList.find((p) => p.id === snapshot.productId);
    return `/product/${encodeURIComponent(targetProd?.slug || snapshot.productId || 'item')}`;
  }
  if (snapshot.page === 'cms') {
    return `/page/${encodeURIComponent(snapshot.cmsSlug || 'terms')}`;
  }
  if (snapshot.page === 'blog') {
    return snapshot.cmsSlug ? `/blog/${encodeURIComponent(snapshot.cmsSlug)}` : '/blog';
  }
  if (snapshot.page === 'account') {
    return snapshot.accountTab && snapshot.accountTab !== 'dashboard'
      ? `/account?tab=${encodeURIComponent(snapshot.accountTab)}`
      : '/account';
  }
  return snapshot.page === 'home' ? '/' : `/${snapshot.page}`;
}

function StoreApp() {
  const initialRoute = useMemo(
    () => resolveInitialRoute(INITIAL_PRODUCTS, INITIAL_CMS_PAGES, INITIAL_SEO_SETTINGS.redirects),
    []
  );

  const [currentPage, setCurrentPage] = useState<PageId>(initialRoute.page);
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey | 'all'>(
    initialRoute.category || 'all'
  );
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initialRoute.productId || INITIAL_PRODUCTS[0].id
  );
  const [selectedCmsSlug, setSelectedCmsSlug] = useState<string>(
    initialRoute.cmsSlug !== undefined ? initialRoute.cmsSlug : INITIAL_CMS_PAGES[0].slug
  );
  const [accountTab, setAccountTab] = useState<AccountTab>(initialRoute.accountTab || 'dashboard');
  const [pendingCheckoutRedirect, setPendingCheckoutRedirect] = useState(false);

  const currentSnapshotRef = useRef<RouteSnapshot>({
    page: initialRoute.page,
    category: initialRoute.category || 'all',
    productId: initialRoute.productId || INITIAL_PRODUCTS[0].id,
    cmsSlug: initialRoute.cmsSlug !== undefined ? initialRoute.cmsSlug : INITIAL_CMS_PAGES[0].slug,
    accountTab: initialRoute.accountTab || 'dashboard',
  });
  const entryPushedRef = useRef(false);
  const navStackRef = useRef<RouteSnapshot[]>([]);

  // Server-hydrated public store state
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [categories, setCategories] = useState<CategoryRecord[]>(INITIAL_CATEGORIES);
  const [coupons, setCoupons] = useState<DiscountCoupon[]>(INITIAL_COUPONS);
  const [giftCards, setGiftCards] = useState<GiftCard[]>([]);
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>(INITIAL_SHIPPING_METHODS);
  const [paymentGateways, setPaymentGateways] = useState<PaymentGatewayConfig[]>(INITIAL_PAYMENT_GATEWAYS);
  const [seoSettings, setSeoSettings] = useState<SeoSettings>(INITIAL_SEO_SETTINGS);
  const [appearance, setAppearance] = useState<SiteAppearanceConfig>(INITIAL_APPEARANCE_CONFIG);
  const [content, setContent] = useState<EditableContentMap>(DEFAULT_SITE_CONTENT);
  const [activeLocale, setActiveLocale] = useState<'fa' | 'en'>('fa');
  const [enTranslations, setEnTranslations] = useState<EditableContentMap>({});
  const [cmsPages, setCmsPages] = useState<CmsPageRecord[]>(INITIAL_CMS_PAGES);
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>(INITIAL_BLOG_POSTS);
  const [menus, setMenus] = useState<MenuGroup[]>(INITIAL_MENUS);
  const [scheduledBanners, setScheduledBanners] = useState<ScheduledBanner[]>([]);
  const [ga4Config, setGa4Config] = useState<Ga4Config | null>(null);
  const [loyaltyTomanPerPoint, setLoyaltyTomanPerPoint] = useState<number>(
    DEFAULT_LOYALTY_TOMAN_PER_POINT
  );
  const [loyaltyRewardTiers, setLoyaltyRewardTiers] = useState<LoyaltyRewardTier[]>(
    LOYALTY_REWARD_TIERS
  );

  // Guest browser state (cart/wishlist/promo)
  const [cart, setCart] = useState<CartItem[]>(() => loadArray(STORAGE_KEYS.cart, INITIAL_CART));
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    loadArray(STORAGE_KEYS.wishlist, INITIAL_WISHLIST)
  );
  const [promoCode, setPromoCode] = useState(() => loadStringOrEmpty(STORAGE_KEYS.promoCode));

  // Customer Auth & Session (synced with HttpOnly cookie + React memory)
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [authHydrated, setAuthHydrated] = useState(false);
  const [currentUser, setCurrentUser] = useState<ManagedUser | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [rmaRequests, setRmaRequests] = useState<RmaRequest[]>([]);
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile>(INITIAL_USER_PROFILE);

  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const isLiveEditRequested = useMemo(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const isEmbedded = window.self !== window.top;
      return params.get('liveEdit') === '1' && isEmbedded;
    } catch {
      return false;
    }
  }, []);
  const [previewViewOverride, setPreviewViewOverride] = useState<'login' | 'account' | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('liveEdit') === '1' && window.self !== window.top) {
        const pv = params.get('previewView');
        if (pv === 'login' || pv === 'account') return pv;
      }
    } catch {
      // ignore
    }
    return null;
  });
  const isLiveEditActive = isLiveEditRequested && appearance.liveEditEnabled !== false;
  const [previewViewport, setPreviewViewport] = useState<DeviceViewportKey>('desktop');
  const [windowViewport, setWindowViewport] = useState<DeviceViewportKey>(() => {
    if (typeof window === 'undefined') return 'desktop';
    if (window.innerWidth < 640) return 'mobile';
    if (window.innerWidth < 1024) return 'tablet';
    return 'desktop';
  });
  const effectiveViewport: DeviceViewportKey = isLiveEditRequested ? previewViewport : windowViewport;
  const [forceStartupAdPreview, setForceStartupAdPreview] = useState(false);
  const [selectedLiveElementId, setSelectedLiveElementId] = useState<string | null>(null);
  const [livePointerMode, setLivePointerMode] = useState<'drag' | 'text'>('drag');
  const liveDragRef = useRef<{
    elementId: string;
    contentKey?: string;
    label: string;
    el: HTMLElement;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    dx: number;
    dy: number;
    didDrag: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  const sessionIdRef = useRef<string>(
    `sess-${Date.now()}-${Math.floor(Math.random() * 100000)}`
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const trackAnalyticsEvent = useCallback(
    (payload: {
      type: 'page_view' | 'product_view' | 'add_to_cart' | 'begin_checkout';
      path: string;
      productId?: string;
      value?: number;
    }) => {
      if (isLiveEditRequested) return;
      try {
        const win = window as unknown as {
          gtag?: (...args: unknown[]) => void;
        };
        if (
          ga4Config?.enabled &&
          /^G-[A-Z0-9]+$/i.test(ga4Config.measurementId || '') &&
          typeof win.gtag === 'function'
        ) {
          win.gtag('event', payload.type, {
            page_path: payload.path,
            value: payload.value,
          });
        }
      } catch {
        // ignore client gtag dispatch errors
      }
      void fetch('/api/analytics/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          source: detectTrafficSource(),
          sessionId: sessionIdRef.current,
        }),
      }).catch(() => {});
    },
    [ga4Config?.enabled, ga4Config?.measurementId, isLiveEditRequested]
  );

  useEffect(() => {
    const measurementId = ga4Config?.enabled ? (ga4Config.measurementId || '').trim() : '';
    if (!/^G-[A-Z0-9]+$/i.test(measurementId)) return;
    const win = window as unknown as {
      dataLayer?: unknown[];
      gtag?: (...args: unknown[]) => void;
    };
    win.dataLayer = win.dataLayer || [];
    if (typeof win.gtag !== 'function') {
      win.gtag = (...args: unknown[]) => {
        win.dataLayer?.push(args);
      };
    }
    const scriptId = 'sham-ga4-gtag';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!scriptEl || scriptEl.dataset.ga4Id !== measurementId) {
      if (scriptEl) scriptEl.remove();
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.async = true;
      scriptEl.dataset.ga4Id = measurementId;
      scriptEl.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
      document.head.appendChild(scriptEl);
    }
    win.gtag('js', new Date());
    win.gtag('config', measurementId, { page_path: window.location.pathname });
  }, [ga4Config?.enabled, ga4Config?.measurementId]);

  const syncRequestCounterRef = useRef(0);
  const lastSyncVersionRef = useRef(0);
  const lastPublicSyncAtRef = useRef(0);

  const refreshPublicStore = useCallback(async (opts?: { isInitial?: boolean }) => {
    const reqId = ++syncRequestCounterRef.current;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch('/api/store/public', {
        cache: 'no-cache',
        signal: controller.signal,
      });
      if (res.status === 304) {
        lastPublicSyncAtRef.current = Date.now();
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (!data || reqId !== syncRequestCounterRef.current) return;

      lastPublicSyncAtRef.current = Date.now();
      if (
        !opts?.isInitial &&
        typeof data.syncVersion === 'number' &&
        lastSyncVersionRef.current !== 0 &&
        data.syncVersion === lastSyncVersionRef.current
      ) {
        return;
      }
      if (typeof data.syncVersion === 'number') {
        lastSyncVersionRef.current = data.syncVersion;
      }
      if (Array.isArray(data.products)) setProducts(data.products);
      if (Array.isArray(data.categories)) setCategories(data.categories);
      if (Array.isArray(data.coupons)) setCoupons(data.coupons);
      if (Array.isArray(data.giftCards)) setGiftCards(data.giftCards);
      if (Array.isArray(data.shippingMethods)) setShippingMethods(data.shippingMethods);
      if (Array.isArray(data.paymentGateways)) setPaymentGateways(data.paymentGateways);
      if (data.seoSettings) setSeoSettings(data.seoSettings);
      if (data.appearance) setAppearance(data.appearance);
      if (data.content) setContent((prev) => ({ ...prev, ...data.content }));
      if (data.activeLocale === 'en' || data.activeLocale === 'fa') {
        setActiveLocale(data.activeLocale);
      }
      if (data.enTranslations && typeof data.enTranslations === 'object') {
        setEnTranslations(data.enTranslations);
      }
      if (Array.isArray(data.cmsPages)) setCmsPages(data.cmsPages);
      if (Array.isArray(data.blogPosts)) setBlogPosts(data.blogPosts);
      if (Array.isArray(data.menus)) setMenus(data.menus);
      if (Array.isArray(data.scheduledBanners)) setScheduledBanners(data.scheduledBanners);
      if (data.ga4Config) setGa4Config(data.ga4Config);
      if (typeof data.loyaltyTomanPerPoint === 'number' && data.loyaltyTomanPerPoint > 0) {
        setLoyaltyTomanPerPoint(data.loyaltyTomanPerPoint);
      }
      if (Array.isArray(data.loyaltyRewardTiers)) {
        setLoyaltyRewardTiers(data.loyaltyRewardTiers);
      }

      if (opts?.isInitial) {
        const resolved = resolveInitialRoute(
          data.products || INITIAL_PRODUCTS,
          data.cmsPages || INITIAL_CMS_PAGES,
          data.seoSettings?.redirects
        );
        const resolvedSnap: RouteSnapshot = {
          page: resolved.page,
          category: resolved.category || currentSnapshotRef.current.category,
          productId: resolved.productId || currentSnapshotRef.current.productId,
          cmsSlug:
            resolved.cmsSlug !== undefined
              ? resolved.cmsSlug
              : currentSnapshotRef.current.cmsSlug,
          accountTab: resolved.accountTab || currentSnapshotRef.current.accountTab,
        };
        currentSnapshotRef.current = resolvedSnap;
        setCurrentPage((prev) => (prev === resolved.page ? prev : resolved.page));
        if (resolved.category) setSelectedCategory(resolved.category);
        if (resolved.productId) setSelectedProductId(resolved.productId);
        if (resolved.cmsSlug !== undefined) setSelectedCmsSlug(resolved.cmsSlug);
        if (resolved.accountTab) setAccountTab(resolved.accountTab);
        try {
          const url = window.location.pathname + window.location.search || '/';
          if (window.history.state?.__shamBaseGuard) {
            window.history.replaceState({ __shamBaseGuard: true, snapshot: resolvedSnap }, '', url);
          } else if (window.history.state?.__shamRoute) {
            window.history.replaceState({ __shamRoute: true, snapshot: resolvedSnap }, '', url);
          }
        } catch {
          // ignore history errors
        }
      }
    } catch {
      // ignore transient network errors
    } finally {
      window.clearTimeout(timer);
    }
  }, []);

  // Restore active customer session from HttpOnly cookie on browser reload (F5)
  useEffect(() => {
    if (isLiveEditRequested && previewViewOverride === 'login') {
      setAuthHydrated(true);
      return;
    }
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5500);
    (async () => {
      try {
        const res = await fetch('/api/store/auth/me', {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!active || !res.ok) return;
        const json = await res.json();
        if (!active || !json?.authenticated || !json?.user) return;
        setCustomerToken(json.token || 'cookie-session');
        setCurrentUser(json.user);
        setOrders(Array.isArray(json.orders) ? json.orders : []);
        setTickets(Array.isArray(json.tickets) ? json.tickets : []);
        setRmaRequests(Array.isArray(json.rmaRequests) ? json.rmaRequests : []);
        setAddresses(Array.isArray(json.addresses) ? json.addresses : []);
        setUserProfile((prev) => ({
          ...prev,
          name: json.user.fullName,
          email: json.user.email,
          phone: json.user.phone,
          loyaltyPoints: json.user.loyaltyPoints ?? prev.loyaltyPoints,
        }));
      } catch {
        // ignore unauthenticated state
      } finally {
        window.clearTimeout(timer);
        if (active) setAuthHydrated(true);
      }
    })();
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isLiveEditRequested, previewViewOverride]);

  // Fetch initial state & subscribe to real-time SSE / BroadcastChannel / focus revalidation
  useEffect(() => {
    void refreshPublicStore({ isInitial: true });

    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/store/stream');
      es.addEventListener('store_updated', (ev: Event) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data || '{}') as { version?: number };
          if (parsed.version && parsed.version <= lastSyncVersionRef.current) return;
        } catch {
          // still refresh
        }
        void refreshPublicStore({ isInitial: false });
      });
    } catch {
      // ignore if EventSource unavailable
    }

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('sham_store_sync');
        bc.onmessage = () => {
          void refreshPublicStore({ isInitial: false });
        };
      }
    } catch {
      // ignore
    }

    const onVisibleOrFocus = () => {
      if (document.visibilityState === 'visible') {
        const elapsed = Date.now() - lastPublicSyncAtRef.current;
        if (es && es.readyState === EventSource.OPEN && elapsed < 10_000) return;
        if (elapsed < 3_000) return;
        void refreshPublicStore({ isInitial: false });
      }
    };
    window.addEventListener('focus', onVisibleOrFocus);
    document.addEventListener('visibilitychange', onVisibleOrFocus);

    return () => {
      es?.close();
      bc?.close();
      window.removeEventListener('focus', onVisibleOrFocus);
      document.removeEventListener('visibilitychange', onVisibleOrFocus);
    };
  }, [refreshPublicStore]);

  // Track window breakpoint for real visitors + reflect live preview viewport on <html data-vp>
  useEffect(() => {
    if (isLiveEditRequested) {
      document.documentElement.setAttribute('data-vp', previewViewport);
      return () => {
        document.documentElement.removeAttribute('data-vp');
      };
    }
    const onResize = () => {
      const next: DeviceViewportKey =
        window.innerWidth < 640 ? 'mobile' : window.innerWidth < 1024 ? 'tablet' : 'desktop';
      setWindowViewport(next);
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [isLiveEditRequested, previewViewport]);

  // Bidirectional live-preview sync & instant SPA route switching with Admin Panel (same-origin iframe only)
  useEffect(() => {
    if (!isLiveEditRequested) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data as
        | {
            type?: string;
            appearance?: SiteAppearanceConfig;
            content?: EditableContentMap;
            products?: Product[];
            categories?: CategoryRecord[];
            menus?: MenuGroup[];
            cmsPages?: CmsPageRecord[];
            blogPosts?: BlogPost[];
            scheduledBanners?: ScheduledBanner[];
            viewport?: DeviceViewportKey;
            page?: PageId;
            previewView?: 'login' | 'account' | 'panel';
            open?: boolean;
            elementId?: string | null;
          }
        | undefined;
      if (!msg) return;
      if (msg.type === 'SHAM_PREVIEW_SYNC') {
        if (msg.appearance) setAppearance(msg.appearance);
        if (msg.content) setContent((prev) => ({ ...prev, ...msg.content }));
        if (Array.isArray(msg.products)) setProducts(msg.products);
        if (Array.isArray(msg.categories)) setCategories(msg.categories);
        if (Array.isArray(msg.menus)) setMenus(msg.menus);
        if (Array.isArray(msg.cmsPages)) setCmsPages(msg.cmsPages);
        if (Array.isArray(msg.blogPosts)) setBlogPosts(msg.blogPosts);
        if (Array.isArray(msg.scheduledBanners)) setScheduledBanners(msg.scheduledBanners);
        if (msg.viewport === 'desktop' || msg.viewport === 'tablet' || msg.viewport === 'mobile') {
          setPreviewViewport(msg.viewport);
        }
      } else if (msg.type === 'SHAM_NAVIGATE_PAGE' && msg.page) {
        if (msg.previewView === 'login' || msg.previewView === 'account') {
          setPreviewViewOverride(msg.previewView);
        } else {
          setPreviewViewOverride(null);
        }
        setCurrentPage(msg.page);
        if (msg.page === 'blog') {
          setSelectedCmsSlug('');
        }
        currentSnapshotRef.current = {
          ...currentSnapshotRef.current,
          page: msg.page,
          cmsSlug: msg.page === 'blog' ? '' : currentSnapshotRef.current.cmsSlug,
        };
      } else if (
        msg.type === 'SHAM_PREVIEW_VIEW' &&
        (msg.previewView === 'login' || msg.previewView === 'account')
      ) {
        setPreviewViewOverride(msg.previewView);
      } else if (msg.type === 'SHAM_PREVIEW_STARTUP_AD') {
        setForceStartupAdPreview(msg.open ?? true);
      } else if (msg.type === 'SHAM_SELECT_LIVE_ELEMENT') {
        setSelectedLiveElementId(msg.elementId || null);
      }
    };
    window.addEventListener('message', onMessage);
    try {
      if (window.parent !== window) {
        window.parent.postMessage({ type: 'SHAM_LIVE_READY' }, window.location.origin);
      }
    } catch {
      // ignore cross-origin guard
    }
    return () => window.removeEventListener('message', onMessage);
  }, [isLiveEditRequested]);

  const effectiveContent = useMemo<EditableContentMap>(() => {
    if (activeLocale !== 'en') return content;
    const merged: EditableContentMap = { ...content };
    for (const [k, v] of Object.entries(enTranslations)) {
      if (typeof v === 'string' && v.trim()) {
        merged[k] = v;
      }
    }
    return merged;
  }, [activeLocale, content, enTranslations]);

  useEffect(() => {
    document.documentElement.lang = activeLocale === 'en' ? 'en' : 'fa';
    document.documentElement.dir = activeLocale === 'en' ? 'ltr' : 'rtl';
  }, [activeLocale]);

  const applySnapshotToState = useCallback((snap: RouteSnapshot) => {
    currentSnapshotRef.current = snap;
    setCurrentPage(snap.page);
    setSelectedCategory(snap.category);
    setSelectedProductId(snap.productId);
    setSelectedCmsSlug(snap.cmsSlug);
    setAccountTab(snap.accountTab);
    setSearchOpen(false);
    setMobileMenuOpen(false);
  }, []);

  // Anchor base history guard so browser Back returns to the exact previous page and never exits the site
  useEffect(() => {
    const currentUrl = window.location.pathname + window.location.search || '/';
    try {
      if (!window.history.state?.__shamBaseGuard && !window.history.state?.__shamRoute) {
        window.history.replaceState(
          { __shamBaseGuard: true, snapshot: currentSnapshotRef.current },
          '',
          currentUrl
        );
      }
    } catch {
      // ignore history errors
    }

    const ensureActiveEntryOnFirstGesture = () => {
      if (entryPushedRef.current) return;
      entryPushedRef.current = true;
      try {
        if (window.history.state?.__shamBaseGuard) {
          const url = window.location.pathname + window.location.search || '/';
          window.history.pushState(
            { __shamRoute: true, snapshot: currentSnapshotRef.current },
            '',
            url
          );
        }
      } catch {
        // ignore history errors
      }
    };

    window.addEventListener('pointerdown', ensureActiveEntryOnFirstGesture, {
      capture: true,
      once: true,
    });
    window.addEventListener('keydown', ensureActiveEntryOnFirstGesture, {
      capture: true,
      once: true,
    });

    return () => {
      window.removeEventListener('pointerdown', ensureActiveEntryOnFirstGesture, { capture: true });
      window.removeEventListener('keydown', ensureActiveEntryOnFirstGesture, { capture: true });
    };
  }, []);

  // Browser back/forward sync
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const state = event.state as {
        __shamBaseGuard?: boolean;
        __shamRoute?: boolean;
        snapshot?: RouteSnapshot;
      } | null;

      if (state?.__shamBaseGuard) {
        const guardSnap = state.snapshot || currentSnapshotRef.current;
        const guardUrl = buildRoutePath(guardSnap, products);
        applySnapshotToState(guardSnap);
        try {
          window.history.pushState({ __shamRoute: true, snapshot: guardSnap }, '', guardUrl);
          entryPushedRef.current = true;
        } catch {
          // ignore history errors
        }
        return;
      }

      if (state?.__shamRoute && state.snapshot) {
        applySnapshotToState(state.snapshot);
        return;
      }

      const resolved = resolveInitialRoute(products, cmsPages, seoSettings.redirects);
      applySnapshotToState({
        page: resolved.page,
        category: resolved.category || 'all',
        productId: resolved.productId || currentSnapshotRef.current.productId,
        cmsSlug: resolved.cmsSlug || currentSnapshotRef.current.cmsSlug,
        accountTab: resolved.accountTab || 'dashboard',
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [products, cmsPages, seoSettings.redirects, applySnapshotToState]);

  // Live SEO, OpenGraph, Verification Meta, and Schema JSON-LD Injection
  const activeProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0],
    [products, selectedProductId]
  );
  const activeCmsPage = useMemo(
    () => cmsPages.find((p) => p.slug === selectedCmsSlug),
    [cmsPages, selectedCmsSlug]
  );
  const activeBlogPost = useMemo(
    () =>
      currentPage === 'blog' && selectedCmsSlug
        ? blogPosts.find((p) => p.slug === selectedCmsSlug && p.status === 'published') || null
        : null,
    [blogPosts, currentPage, selectedCmsSlug]
  );

  useEffect(() => {
    let pageTitle = seoSettings.siteTitle;
    let pageDesc = seoSettings.metaDescription;

    if (currentPage === 'product' && activeProduct) {
      pageTitle = activeProduct.seoTitle || `${activeProduct.name} | شَـم گالری`;
      pageDesc = activeProduct.seoDescription || activeProduct.subtitle || pageDesc;
    } else if (currentPage === 'cms' && activeCmsPage) {
      pageTitle = activeCmsPage.seoTitle || `${activeCmsPage.title} | شَـم گالری`;
      pageDesc = activeCmsPage.seoDescription || pageDesc;
    } else if (currentPage === 'blog') {
      if (activeBlogPost) {
        pageTitle = activeBlogPost.seoTitle || `${activeBlogPost.title} | مجله شَـم گالری`;
        pageDesc = activeBlogPost.seoDescription || activeBlogPost.excerpt || pageDesc;
      } else {
        pageTitle = 'مجله و استایل شَـم گالری | شَـم گالری';
        pageDesc = 'مقالات تخصصی مد، استایل پوشاک لوکس و نگهداری از ابریشم و چرم در مجله شَـم گالری';
      }
    }

    document.title = pageTitle;

    const ensureMeta = (attrName: 'name' | 'property', attrVal: string, contentVal: string) => {
      let el = document.querySelector(`meta[${attrName}="${attrVal}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrVal);
        document.head.appendChild(el);
      }
      el.setAttribute('content', contentVal);
    };

    ensureMeta('name', 'description', pageDesc);
    ensureMeta('name', 'keywords', seoSettings.focusKeywords || '');
    ensureMeta('property', 'og:title', seoSettings.ogTitle || pageTitle);
    ensureMeta('property', 'og:description', pageDesc);
    if (seoSettings.searchConsoleCode) {
      ensureMeta('name', 'google-site-verification', seoSettings.searchConsoleCode);
    }

    let canonicalEl = document.querySelector('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', seoSettings.canonicalDomain);

    const existingScript = document.getElementById('sham-schema-jsonld');
    if (seoSettings.enableSchemaJsonLd) {
      const scriptEl = existingScript || document.createElement('script');
      scriptEl.id = 'sham-schema-jsonld';
      scriptEl.setAttribute('type', 'application/ld+json');
      scriptEl.textContent =
        currentPage === 'blog' && activeBlogPost
          ? JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'BlogPosting',
              headline: activeBlogPost.title,
              description: activeBlogPost.seoDescription || activeBlogPost.excerpt,
              datePublished: activeBlogPost.createdAtIso || activeBlogPost.publishedAt,
              author: { '@type': 'Person', name: activeBlogPost.author },
              image: activeBlogPost.coverImage || undefined,
              publisher: { '@type': 'Organization', name: seoSettings.siteTitle },
            })
          : JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'Store',
              name: seoSettings.siteTitle,
              description: seoSettings.metaDescription,
              url: seoSettings.canonicalDomain,
              numberOfItems: products.length,
            });
      if (!existingScript) {
        document.head.appendChild(scriptEl);
      }
    } else if (existingScript) {
      existingScript.remove();
    }
  }, [seoSettings, products.length, currentPage, activeProduct, activeCmsPage, activeBlogPost]);

  // Persist guest cart/wishlist/promoCode
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.wishlist, JSON.stringify(wishlistIds));
    } catch {
      // ignore
    }
  }, [wishlistIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.promoCode, promoCode);
    } catch {
      // ignore
    }
  }, [promoCode]);

  // Sync abandoned cart for logged-in customers
  useEffect(() => {
    if (!currentUser || cart.length === 0) return;
    const totals = calculateCartTotals(cart, products, promoCode);
    const timer = window.setTimeout(() => {
      void fetch('/api/store/abandoned-cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerEmail: currentUser.email || currentUser.phone,
          customerName: currentUser.fullName,
          itemsCount: cart.reduce((s, i) => s + i.quantity, 0),
          totalValue: totals.finalTotal,
        }),
      }).catch(() => {});
    }, 600);
    return () => window.clearTimeout(timer);
  }, [cart, currentUser, products, promoCode]);

  // Initial page view tracking
  useEffect(() => {
    trackAnalyticsEvent({
      type: 'page_view',
      path: window.location.pathname || '/',
    });
  }, [trackAnalyticsEvent]);

  // Navigation handler
  const handleNavigate = (
    page: PageId,
    options?: {
      category?: CategoryKey | 'all';
      productId?: string;
      slug?: string;
      accountTab?: AccountTab;
    }
  ) => {
    const prevSnapshot = currentSnapshotRef.current;
    const nextSnapshot: RouteSnapshot = {
      page,
      category: options?.category !== undefined ? options.category : prevSnapshot.category,
      productId: options?.productId || prevSnapshot.productId,
      cmsSlug:
        options?.slug !== undefined
          ? options.slug
          : page === 'blog' && prevSnapshot.page !== 'blog'
            ? ''
            : prevSnapshot.cmsSlug,
      accountTab: options?.accountTab
        ? options.accountTab
        : page === 'account'
          ? 'dashboard'
          : prevSnapshot.accountTab,
    };

    const nextPath = buildRoutePath(nextSnapshot, products);
    const sameSnapshot =
      prevSnapshot.page === nextSnapshot.page &&
      prevSnapshot.category === nextSnapshot.category &&
      prevSnapshot.productId === nextSnapshot.productId &&
      prevSnapshot.cmsSlug === nextSnapshot.cmsSlug &&
      prevSnapshot.accountTab === nextSnapshot.accountTab;

    if (!sameSnapshot) {
      navStackRef.current = [...navStackRef.current.slice(-39), prevSnapshot];
    }

    applySnapshotToState(nextSnapshot);

    try {
      if (!entryPushedRef.current && window.history.state?.__shamBaseGuard) {
        entryPushedRef.current = true;
        const basePath = buildRoutePath(prevSnapshot, products);
        window.history.pushState({ __shamRoute: true, snapshot: prevSnapshot }, '', basePath);
      }
      if (!sameSnapshot || window.location.pathname + window.location.search !== nextPath) {
        window.history.pushState({ __shamRoute: true, snapshot: nextSnapshot }, '', nextPath);
      }
    } catch {
      // ignore history errors
    }

    if (page === 'product' && options?.productId) {
      trackAnalyticsEvent({
        type: 'product_view',
        path: nextPath,
        productId: options.productId,
      });
    } else {
      trackAnalyticsEvent({
        type: 'page_view',
        path: nextPath,
      });
    }

    const pageChanged =
      prevSnapshot.page !== nextSnapshot.page ||
      prevSnapshot.productId !== nextSnapshot.productId ||
      prevSnapshot.cmsSlug !== nextSnapshot.cmsSlug;
    if (pageChanged) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleGoBack = (fallbackPage: PageId = 'home') => {
    const previous = navStackRef.current.pop();
    if (previous) {
      applySnapshotToState(previous);
      try {
        window.history.back();
      } catch {
        const prevUrl = buildRoutePath(previous, products);
        try {
          window.history.replaceState({ __shamRoute: true, snapshot: previous }, '', prevUrl);
        } catch {
          // ignore
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    handleNavigate(fallbackPage);
  };

  const handleProceedToCheckout = () => {
    if (!currentUser) {
      setPendingCheckoutRedirect(true);
      showToast('برای تکمیل خرید ابتدا وارد حساب کاربری خود شوید.');
      handleNavigate('account');
      return;
    }
    setPendingCheckoutRedirect(false);
    trackAnalyticsEvent({
      type: 'begin_checkout',
      path: '/checkout',
      value: calculateCartTotals(cart, products, promoCode).finalTotal,
    });
    handleNavigate('checkout');
  };

  const applyCustomerAuthPayload = (
    payload: OtpAuthSuccessPayload,
    welcomeMsg?: string
  ) => {
    setCustomerToken(payload.token || 'cookie-session');
    setCurrentUser(payload.user);
    setOrders(Array.isArray(payload.orders) ? payload.orders : []);
    setTickets(Array.isArray(payload.tickets) ? payload.tickets : []);
    setRmaRequests(Array.isArray(payload.rmaRequests) ? payload.rmaRequests : []);
    setAddresses(Array.isArray(payload.addresses) ? payload.addresses : []);
    setUserProfile((prev) => ({
      ...prev,
      name: payload.user.fullName,
      email: payload.user.email,
      phone: payload.user.phone,
      loyaltyPoints: payload.user.loyaltyPoints ?? prev.loyaltyPoints,
    }));
    showToast(welcomeMsg || `خوش آمدید، ${payload.user.fullName}!`);
    if (pendingCheckoutRedirect) {
      setPendingCheckoutRedirect(false);
      handleNavigate('checkout');
    }
  };

  const handleAuthenticate = async (data: {
    identifier: string;
    password: string;
    method: LoginMethod;
  }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/store/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, error: json.error || 'خطا در ورود به حساب کاربری.' };
      }
      applyCustomerAuthPayload(json);
      return { ok: true };
    } catch {
      return { ok: false, error: 'ارتباط با سرور فروشگاه برقرار نشد.' };
    }
  };

  const handleRegisterCustomer = async (data: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/store/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, error: json.error || 'خطا در ثبت‌نام حساب کاربری.' };
      }
      applyCustomerAuthPayload(
        json,
        `حساب کاربری شما با موفقیت ساخته شد، ${json.user.fullName}!`
      );
      return { ok: true };
    } catch {
      return { ok: false, error: 'ارتباط با سرور فروشگاه برقرار نشد.' };
    }
  };

  const handleLogout = () => {
    void fetch('/api/store/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: customerToken && customerToken !== 'cookie-session'
        ? { Authorization: `Bearer ${customerToken}` }
        : undefined,
    }).catch(() => {});
    setCustomerToken(null);
    setCurrentUser(null);
    setOrders([]);
    setTickets([]);
    setRmaRequests([]);
    setAddresses([]);
    setPendingCheckoutRedirect(false);
    setAccountTab('dashboard');
    showToast('با موفقیت از حساب کاربری خود خارج شدید.');
  };

  const handleAddToCart = (
    product: Product,
    color?: ProductColorOption,
    size?: string
  ) => {
    const activeColors = getActiveProductColors(product);
    const activeSizes = getActiveProductSizes(product);
    const fallbackVariant = findFirstAvailableVariant(product);
    const chosenColor = color || fallbackVariant?.color || activeColors[0];
    const chosenSize = size || fallbackVariant?.size || activeSizes[0];
    if (!chosenColor || !chosenSize) {
      showToast('این محصول در حال حاضر ناموجود است.');
      return;
    }

    const availableStock = getVariantStock(product, chosenColor.key, chosenSize);
    if (availableStock <= 0) {
      showToast(`رنگ ${chosenColor.label} سایز ${chosenSize} در انبار ناموجود است.`);
      return;
    }

    const existingItem = cart.find(
      (i) =>
        i.productId === product.id &&
        i.colorKey === chosenColor.key &&
        i.size === chosenSize
    );
    const maxAllowed = product.maxOrderQty
      ? Math.min(availableStock, product.maxOrderQty)
      : availableStock;
    if (existingItem && existingItem.quantity >= maxAllowed) {
      showToast(`حداکثر تعداد مجاز (${toPersianDigits(maxAllowed)} عدد) در سبد خرید شما موجود است.`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find(
        (i) =>
          i.productId === product.id &&
          i.colorKey === chosenColor.key &&
          i.size === chosenSize
      );
      if (existing) {
        return prev.map((i) =>
          i === existing ? { ...i, quantity: Math.min(maxAllowed, i.quantity + 1) } : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          colorKey: chosenColor.key,
          colorLabel: chosenColor.label,
          size: chosenSize,
          quantity: Math.max(1, product.minOrderQty || 1),
        },
      ];
    });
    trackAnalyticsEvent({
      type: 'add_to_cart',
      path: `/product/${product.slug}`,
      productId: product.id,
      value: product.price,
    });
    showToast(`«${product.name}» به سبد خرید اضافه شد.`);
  };

  const handleUpdateQty = (
    productId: string,
    colorKey: string,
    size: string,
    delta: number
  ) => {
    const prod = products.find((p) => p.id === productId);
    const maxStock = prod ? getVariantStock(prod, colorKey, size) : 99;
    const maxAllowed = prod?.maxOrderQty ? Math.min(maxStock, prod.maxOrderQty) : maxStock;
    if (delta > 0) {
      const target = cart.find(
        (i) => i.productId === productId && i.colorKey === colorKey && i.size === size
      );
      if (target && target.quantity >= maxAllowed) {
        showToast(`حداکثر تعداد مجاز برای این محصول ${toPersianDigits(maxAllowed)} عدد است.`);
        return;
      }
    }
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId &&
          item.colorKey === colorKey &&
          item.size === size
            ? { ...item, quantity: Math.min(maxAllowed, item.quantity + delta) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (
    productId: string,
    colorKey: string,
    size: string
  ) => {
    setCart((prev) =>
      prev.filter(
        (item) =>
          !(
            item.productId === productId &&
            item.colorKey === colorKey &&
            item.size === size
          )
      )
    );
  };

  const handleToggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(productId);
      const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
      const productName = products.find((p) => p.id === productId)?.name || 'محصول';
      showToast(
        exists
          ? `«${productName}» از علاقه‌مندی‌ها حذف شد.`
          : `«${productName}» به علاقه‌مندی‌ها اضافه شد.`
      );
      return next;
    });
  };

  const handleValidatePromoCode = async (
    code: string
  ): Promise<{ ok: boolean; error?: string; label?: string }> => {
    try {
      const res = await fetch('/api/store/promo/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          items: cart,
          userEmail: currentUser?.email || '',
          priorOrdersCount: orders.length,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setGiftCards([]);
        return { ok: false, error: json.error || 'کد تخفیف یا کارت هدیه معتبر نیست.' };
      }
      if (json.kind === 'giftCard' && Number.isFinite(Number(json.giftCard?.balance))) {
        const balance = Math.max(0, Number(json.giftCard.balance));
        setGiftCards([{
          id: 'validated-current-gift-card',
          code: code.trim().toUpperCase(),
          balance,
          initialBalance: balance,
          expiresAt: '',
          active: true,
        }]);
      } else {
        setGiftCards([]);
      }
      return { ok: true, label: json.label };
    } catch {
      return { ok: false, error: 'خطا در بررسی کد تخفیف.' };
    }
  };

  const handleCompleteOrder = async (
    form: CheckoutFormState,
    _total: number,
    gatewayName: string,
    gatewayId?: string
  ): Promise<OrderRecord | { redirected: true }> => {
    const addressLine = `${form.province}، ${form.city}، ${form.fullAddress}`;
    const orderPayload = {
      items: cart,
      promoCode,
      giftCardCode: form.giftCardCode,
      shippingMethodId: form.shippingMethodId,
      paymentMethod: form.paymentMethod,
      paymentMethodLabel: gatewayName,
      gatewayId,
      buyerUserId: currentUser?.id,
      buyerName: form.fullName,
      buyerEmail: currentUser?.email || userProfile.email,
      buyerPhone: form.phone,
      shippingAddress: addressLine,
      cardReceiptImageUrl: form.cardReceiptImageUrl,
      cardReceiptText: form.cardReceiptText,
      sessionId: sessionIdRef.current,
    };

    const requestHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(customerToken && customerToken !== 'cookie-session'
        ? { Authorization: `Bearer ${customerToken}` }
        : {}),
    };

    if (form.paymentMethod !== 'cod' && form.paymentMethod !== 'card_to_card' && gatewayId) {
      const initRes = await fetch('/api/store/payments/initiate', {
        method: 'POST',
        credentials: 'include',
        headers: requestHeaders,
        body: JSON.stringify(orderPayload),
      });
      const initJson = await initRes.json().catch(() => ({}));
      if (!initRes.ok || !initJson.order) {
        const errMsg =
          initJson.error || 'اتصال به درگاه پرداخت با خطا مواجه شد. لطفاً درگاه یا پرداخت در محل را بررسی کنید.';
        showToast(errMsg);
        throw new Error(errMsg);
      }
      if (initJson.requiresRedirect && initJson.paymentUrl) {
        window.location.assign(String(initJson.paymentUrl));
        return { redirected: true };
      }
      setProducts((prev) => decrementProductsStock(prev, cart));
      setOrders((prev) => [initJson.order, ...prev]);
      setCart([]);
      setPromoCode('');
      if (initJson.order.paymentStatus === 'paid' && currentUser) {
        const earned = calculateCustomerLoyaltyPointsEarned(
          initJson.order.total,
          loyaltyTomanPerPoint
        );
        if (earned > 0) {
          setCurrentUser((prev) =>
            prev ? { ...prev, loyaltyPoints: (prev.loyaltyPoints || 0) + earned } : prev
          );
          setUserProfile((prev) => ({
            ...prev,
            loyaltyPoints: (prev.loyaltyPoints || 0) + earned,
          }));
        }
      }
      showToast(`سفارش #${initJson.order.id} با موفقیت ثبت شد.`);
      return initJson.order as OrderRecord;
    }

    const res = await fetch('/api/store/orders', {
      method: 'POST',
      credentials: 'include',
      headers: requestHeaders,
      body: JSON.stringify(orderPayload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.order) {
      const errMsg = json.error || 'ثبت سفارش با خطا مواجه شد. لطفاً دوباره تلاش کنید.';
      showToast(errMsg);
      throw new Error(errMsg);
    }
    setProducts((prev) => decrementProductsStock(prev, cart));
    setOrders((prev) => [json.order, ...prev]);
    setCart([]);
    setPromoCode('');
    if (json.order.paymentStatus === 'paid' && currentUser) {
      const earned = calculateCustomerLoyaltyPointsEarned(json.order.total, loyaltyTomanPerPoint);
      if (earned > 0) {
        setCurrentUser((prev) =>
          prev ? { ...prev, loyaltyPoints: (prev.loyaltyPoints || 0) + earned } : prev
        );
        setUserProfile((prev) => ({
          ...prev,
          loyaltyPoints: (prev.loyaltyPoints || 0) + earned,
        }));
      }
    }
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('sham_store_sync');
        bc.postMessage({ type: 'SYNC_NOW' });
        bc.close();
      }
    } catch {
      // ignore
    }
    showToast(`سفارش #${json.order.id} با موفقیت ثبت شد.`);
    return json.order as OrderRecord;
  };

  const handlePaymentCallbackConfirmed = useCallback(
    (confirmedOrder: OrderRecord) => {
      setOrders((prev) =>
        prev.some((o) => o.id === confirmedOrder.id) ? prev : [confirmedOrder, ...prev]
      );
      setCart([]);
      setPromoCode('');
      void refreshPublicStore();
      void fetch('/api/store/auth/me', { credentials: 'include', cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (json?.authenticated && json?.user) {
            setCurrentUser(json.user);
            if (Array.isArray(json.orders)) setOrders(json.orders);
            setUserProfile((prev) => ({
              ...prev,
              loyaltyPoints: json.user.loyaltyPoints ?? prev.loyaltyPoints,
            }));
          }
        })
        .catch(() => {});
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const bc = new BroadcastChannel('sham_store_sync');
          bc.postMessage({ type: 'SYNC_NOW' });
          bc.close();
        }
      } catch {
        // ignore
      }
      showToast(`پرداخت سفارش #${confirmedOrder.id} با موفقیت تایید شد.`);
    },
    [refreshPublicStore, showToast]
  );

  const handleSubscribeNewsletter = async (
    email: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/store/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, error: json.error || 'خطا در ثبت ایمیل خبرنامه.' };
      }
      showToast('ایمیل شما با موفقیت در خبرنامه شَـم گالری ثبت شد.');
      return { ok: true };
    } catch {
      return { ok: false, error: 'ارتباط با سرور خبرنامه برقرار نشد.' };
    }
  };

  const handleSubmitContact = async (data: {
    name: string;
    email: string;
    phone?: string;
    subject: string;
    message: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/store/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, error: json.error || 'خطا در ارسال پیام.' };
      }
      showToast('پیام شما ثبت شد و در پرتال مدیریت قابل پیگیری است.');
      return { ok: true };
    } catch {
      return { ok: false, error: 'ارتباط با سرور فروشگاه برقرار نشد.' };
    }
  };

  const handleSubmitReview = async (data: {
    productId: string;
    author: string;
    rating: number;
    comment: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/store/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, error: json.error || 'خطا در ثبت دیدگاه.' };
      }
      showToast('دیدگاه شما ثبت شد و پس از تایید مدیر نمایش داده می‌شود.');
      return { ok: true };
    } catch {
      return { ok: false, error: 'ارتباط با سرور برقرار نشد.' };
    }
  };

  const handleCreateTicket = async (data: {
    subject: TicketSubject;
    orderTrackingCode?: string;
    message: string;
  }): Promise<SupportTicket | null> => {
    const customerPhone = currentUser?.phone || userProfile.phone;
    try {
      const res = await fetch('/api/store/tickets', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(customerToken && customerToken !== 'cookie-session'
            ? { Authorization: `Bearer ${customerToken}` }
            : {}),
        },
        body: JSON.stringify({
          subject: data.subject,
          orderTrackingCode: data.orderTrackingCode,
          text: data.message,
          userId: currentUser?.id,
          userName: currentUser?.fullName || userProfile.name,
          userEmail: currentUser?.email || userProfile.email,
          userPhone: customerPhone,
        }),
      });
      const json = await res.json();
      if (res.ok && json.ticket) {
        setTickets((prev) => [json.ticket, ...prev]);
        showToast(`تیکت پشتیبانی ${json.ticket.id} با موفقیت ثبت شد.`);
        return json.ticket as SupportTicket;
      }
    } catch {
      // Fallback below
    }
    const todayFa = formatPersianDate();
    const localTicket: SupportTicket = {
      id: `TKT-${14050 + tickets.length + 1}`,
      subject: data.subject,
      orderTrackingCode: data.orderTrackingCode,
      status: 'open',
      statusLabel: 'در انتظار پاسخ',
      createdAt: todayFa,
      updatedAt: todayFa,
      userId: currentUser?.id,
      userName: currentUser?.fullName || userProfile.name,
      userEmail: currentUser?.email || userProfile.email,
      userPhone: customerPhone,
      messages: [
        {
          id: `msg-${Date.now()}`,
          sender: 'user',
          senderName: currentUser?.fullName || userProfile.name,
          text: data.message,
          time: 'اکنون',
        },
      ],
    };
    setTickets((prev) => [localTicket, ...prev]);
    showToast(`تیکت پشتیبانی ${localTicket.id} ثبت شد.`);
    return localTicket;
  };

  const handleRedeemLoyaltyTier = async (
    tierId: string
  ): Promise<{ ok: boolean; error?: string; coupon?: DiscountCoupon }> => {
    try {
      const res = await fetch('/api/customer/loyalty/redeem', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(customerToken && customerToken !== 'cookie-session'
            ? { Authorization: `Bearer ${customerToken}` }
            : {}),
        },
        body: JSON.stringify({ tierId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        return { ok: false, error: json.error || 'تبدیل امتیاز با خطا مواجه شد.' };
      }
      if (typeof json.loyaltyPoints === 'number') {
        setCurrentUser((prev) =>
          prev ? { ...prev, loyaltyPoints: json.loyaltyPoints } : prev
        );
        setUserProfile((prev) => ({
          ...prev,
          loyaltyPoints: json.loyaltyPoints,
          discountCodesCount: (prev.discountCodesCount || 0) + 1,
        }));
      }
      if (json.coupon) {
        setCoupons((prev) => [
          json.coupon as DiscountCoupon,
          ...prev.filter((c) => c.id !== json.coupon.id),
        ]);
      }
      showToast(
        json.coupon?.code
          ? `کد تخفیف اختصاصی ${json.coupon.code} صادر شد و به لیست تخفیف‌های شما اضافه شد.`
          : 'امتیاز شما با موفقیت به کد تخفیف تبدیل شد.'
      );
      return { ok: true, coupon: json.coupon as DiscountCoupon };
    } catch {
      return { ok: false, error: 'ارتباط با سرور فروشگاه برقرار نشد.' };
    }
  };

  const handleReplyTicket = async (ticketId: string, text: string) => {
    try {
      const res = await fetch(`/api/store/tickets/${encodeURIComponent(ticketId)}/reply`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(customerToken && customerToken !== 'cookie-session'
            ? { Authorization: `Bearer ${customerToken}` }
            : {}),
        },
        body: JSON.stringify({
          text,
          senderName: currentUser?.fullName || userProfile.name,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || 'خطا در ارسال پاسخ تیکت.');
        return;
      }
      if (json?.ticket) {
        setTickets((prev) => prev.map((t) => (t.id === ticketId ? json.ticket : t)));
      }
      showToast('پیام شما در تیکت ثبت شد.');
    } catch {
      showToast('خطا در برقراری ارتباط با سرور پشتیبانی.');
    }
  };

  const handleCloseTicket = async (ticketId: string) => {
    try {
      const res = await fetch(`/api/store/tickets/${encodeURIComponent(ticketId)}/close`, {
        method: 'POST',
        credentials: 'include',
        headers:
          customerToken && customerToken !== 'cookie-session'
            ? { Authorization: `Bearer ${customerToken}` }
            : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(json.error || 'خطا در بستن تیکت.');
        return;
      }
      if (json?.ticket) {
        setTickets((prev) => prev.map((t) => (t.id === ticketId ? json.ticket : t)));
      } else {
        const todayFa = formatPersianDate();
        setTickets((prev) =>
          prev.map((t) =>
            t.id === ticketId
              ? {
                  ...t,
                  status: 'closed',
                  statusLabel: 'بسته شده (اتمام)',
                  updatedAt: todayFa,
                }
              : t
          )
        );
      }
      showToast(`تیکت ${ticketId} مختومه و بسته شد.`);
    } catch {
      showToast('خطا در بستن تیکت.');
    }
  };

  const noopSaveContent = useCallback(() => {}, []);
  const handleLiveSaveContent = useCallback(
    (key: string, value: string) => {
      setContent((prev) => ({ ...prev, [key]: value }));
      try {
        if (window.parent !== window) {
          window.parent.postMessage(
            { type: 'SHAM_LIVE_CONTENT_UPDATE', key, value },
            window.location.origin
          );
        }
      } catch {
        // ignore
      }
      showToast('عملیات با موفقیت انجام شد — متن مورد نظر روی سایت ذخیره شد.');
    },
    [showToast]
  );
  const handleLiveSelectSection = useCallback((sectionId: string) => {
    try {
      if (window.parent !== window) {
        window.parent.postMessage(
          { type: 'SHAM_LIVE_SELECT_SECTION', sectionId },
          window.location.origin
        );
      }
    } catch {
      // ignore
    }
  }, []);
  const handleLiveToggleHideElement = useCallback(
    (elementId: string, hide: boolean) => {
      setAppearance((prev) => ({
        ...prev,
        hiddenElements: toggleHiddenElementMap(prev.hiddenElements, elementId, hide),
      }));
      try {
        if (window.parent !== window) {
          window.parent.postMessage(
            { type: 'SHAM_LIVE_TOGGLE_HIDE', elementId, hide },
            window.location.origin
          );
        }
      } catch {
        // ignore
      }
      showToast(hide ? 'المان انتخاب‌شده مخفی شد و فوراً ذخیره گردید.' : 'المان دوباره نمایش داده شد.');
    },
    [showToast]
  );
  const handleLiveUpdateCmsPage = useCallback(
    (updated: CmsPageRecord) => {
      setCmsPages((prev) => prev.map((pg) => (pg.id === updated.id ? updated : pg)));
      try {
        if (window.parent !== window) {
          window.parent.postMessage(
            { type: 'SHAM_LIVE_CMS_UPDATE', cmsPage: updated },
            window.location.origin
          );
        }
      } catch {
        // ignore
      }
      showToast('متن صفحه قوانین/راهنما به‌صورت زنده ذخیره شد.');
    },
    [showToast]
  );

  const notifyLiveSelectElement = useCallback(
    (elementId: string, contentKey?: string, label?: string) => {
      setSelectedLiveElementId(elementId);
      try {
        if (window.parent !== window) {
          window.parent.postMessage(
            { type: 'SHAM_LIVE_SELECT_ELEMENT', elementId, contentKey, label },
            window.location.origin
          );
        }
      } catch {
        // ignore
      }
    },
    []
  );

  const applyLocalElementStylePatch = useCallback(
    (elementId: string, viewport: DeviceViewportKey, patch: ViewportGeometryOverride) => {
      setAppearance((prev) => {
        const current = prev.elementStyles?.[elementId] || {};
        const nextStyle: SectionStyleOverride =
          viewport === 'desktop'
            ? { ...current, ...patch }
            : viewport === 'mobile'
              ? { ...current, mobile: { ...(current.mobile || {}), ...patch } }
              : { ...current, tablet: { ...(current.tablet || {}), ...patch } };
        return {
          ...prev,
          elementStyles: {
            ...(prev.elementStyles || {}),
            [elementId]: nextStyle,
          },
        };
      });
    },
    []
  );

  // Real-time mouse drag & click-to-inspect inside Live Preview iframe (Desktop, Tablet & Mobile)
  useEffect(() => {
    if (!isLiveEditActive) return;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (!target || target.closest('.sham-live-toolbar')) return;
      if (target.closest('input, textarea, select')) return;

      const el = target.closest('[data-live-el]') as HTMLElement | null;
      if (!el) return;
      const elementId = el.getAttribute('data-live-el');
      if (!elementId) return;

      const merged = mergeElementStyleForViewport(
        appearance.elementStyles?.[elementId],
        effectiveViewport
      );
      liveDragRef.current = {
        elementId,
        contentKey: el.getAttribute('data-live-content-key') || undefined,
        label: el.getAttribute('data-live-label') || elementId,
        el,
        startX: e.clientX,
        startY: e.clientY,
        origX: merged.offsetX || 0,
        origY: merged.offsetY || 0,
        dx: 0,
        dy: 0,
        didDrag: false,
      };
    };

    const onPointerMove = (e: PointerEvent) => {
      const drag = liveDragRef.current;
      if (!drag) return;
      const dx = Math.round(e.clientX - drag.startX);
      const dy = Math.round(e.clientY - drag.startY);
      if (!drag.didDrag && Math.hypot(dx, dy) < 5) return;
      drag.didDrag = true;
      drag.dx = dx;
      drag.dy = dy;
      drag.el.style.transform = `translate(${drag.origX + dx}px, ${drag.origY + dy}px)`;
      drag.el.style.position = 'relative';
      drag.el.style.zIndex = '25';
    };

    const onPointerUp = () => {
      const drag = liveDragRef.current;
      if (!drag) return;
      liveDragRef.current = null;
      notifyLiveSelectElement(drag.elementId, drag.contentKey, drag.label);

      if (drag.didDrag) {
        suppressNextClickRef.current = true;
        const nextX = drag.origX + drag.dx;
        const nextY = drag.origY + drag.dy;
        applyLocalElementStylePatch(drag.elementId, effectiveViewport, {
          offsetX: nextX,
          offsetY: nextY,
        });
        try {
          if (window.parent !== window) {
            window.parent.postMessage(
              {
                type: 'SHAM_LIVE_UPDATE_ELEMENT_STYLE',
                elementId: drag.elementId,
                viewport: effectiveViewport,
                patch: { offsetX: nextX, offsetY: nextY },
              },
              window.location.origin
            );
          }
        } catch {
          // ignore
        }
      }
    };

    const onClickCapture = (e: MouseEvent) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (livePointerMode !== 'drag') return;
      const target = e.target as HTMLElement | null;
      if (!target || target.closest('.sham-live-toolbar')) return;
      if (target.closest('input, textarea, select')) return;
      const el = target.closest('[data-live-el]') as HTMLElement | null;
      if (!el) return;
      const elementId = el.getAttribute('data-live-el');
      if (!elementId) return;
      e.preventDefault();
      e.stopPropagation();
      notifyLiveSelectElement(
        elementId,
        el.getAttribute('data-live-content-key') || undefined,
        el.getAttribute('data-live-label') || elementId
      );
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointermove', onPointerMove, true);
    document.addEventListener('pointerup', onPointerUp, true);
    document.addEventListener('click', onClickCapture, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('pointermove', onPointerMove, true);
      document.removeEventListener('pointerup', onPointerUp, true);
      document.removeEventListener('click', onClickCapture, true);
    };
  }, [
    isLiveEditActive,
    appearance.elementStyles,
    effectiveViewport,
    livePointerMode,
    notifyLiveSelectElement,
    applyLocalElementStylePatch,
  ]);
  const handleOpenSearch = useCallback(() => setSearchOpen(true), []);
  const handleCloseSearch = useCallback(() => setSearchOpen(false), []);
  const handleOpenMobileMenu = useCallback(() => setMobileMenuOpen(true), []);
  const handleCloseMobileMenu = useCallback(() => setMobileMenuOpen(false), []);

  const totalCartCount = useMemo(
    () =>
      cart
        .filter((item) =>
          products.some((p) => p.id === item.productId && p.publishStatus !== 'draft')
        )
        .reduce((sum, item) => sum + item.quantity, 0),
    [cart, products]
  );

  const activeWishlistCount = useMemo(
    () =>
      wishlistIds.filter((id) =>
        products.some((p) => p.id === id && p.publishStatus !== 'draft')
      ).length,
    [wishlistIds, products]
  );

  return (
    <DeviceViewportProvider viewport={effectiveViewport}>
    <LiveElementStyleContext.Provider
      value={{
        elementStyles: appearance.elementStyles,
        viewport: effectiveViewport,
        selectedElementId: selectedLiveElementId,
        onSelectElement: notifyLiveSelectElement,
      }}
    >
      <div
        className="min-h-screen flex flex-col text-[#142542]"
        data-ga4-id={ga4Config?.enabled ? ga4Config.measurementId : undefined}
        style={{
          backgroundColor: appearance.pageBgColor || '#FAF5EC',
          fontFamily:
            appearance.fontFamily === 'Cormorant Garamond'
              ? '"Cormorant Garamond", "Vazirmatn", serif'
              : '"Vazirmatn", sans-serif',
          fontSize: appearance.baseFontSizePx ? `${appearance.baseFontSizePx}px` : undefined,
        }}
      >
        <Header
          currentPage={currentPage}
          cartCount={totalCartCount}
          wishlistCount={activeWishlistCount}
          content={effectiveContent}
          appearance={appearance}
          menus={menus}
          scheduledBanners={scheduledBanners}
          products={products}
          previewViewport={effectiveViewport}
          selectedLiveElementId={selectedLiveElementId}
          editMode={isLiveEditActive}
          onSaveContent={isLiveEditActive ? handleLiveSaveContent : noopSaveContent}
          onToggleHideElement={isLiveEditActive ? handleLiveToggleHideElement : undefined}
          onSelectSection={isLiveEditActive ? handleLiveSelectSection : undefined}
          onNavigate={handleNavigate}
          onOpenSearch={handleOpenSearch}
          onOpenMobileMenu={handleOpenMobileMenu}
        />

        {isLiveEditActive && (
          <div className="sham-live-toolbar fixed bottom-3 left-3 z-50 px-3 py-2 rounded-2xl bg-[#0A1830]/95 text-[#F5DFB5] border border-[#C99E67] shadow-2xl text-[11px] font-bold flex flex-wrap items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>
              {livePointerMode === 'drag'
                ? 'حالت جابه‌جایی و انتخاب با موس (بکشید یا کلیک کنید)'
                : 'حالت ویرایش مستقیم متن روی صفحه'}
            </span>
            <button
              type="button"
              onClick={() => setLivePointerMode((m) => (m === 'drag' ? 'text' : 'drag'))}
              className="px-2.5 py-0.5 rounded-full bg-[#C99E67] text-[#0A1830] text-[10px] font-extrabold cursor-pointer"
            >
              {livePointerMode === 'drag' ? 'تغییر به تایپ مستقیم' : 'تغییر به جابه‌جایی با موس'}
            </button>
          </div>
        )}

        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 bg-[#0A1830] text-[#F5DFB5] px-5 py-3 rounded-2xl border border-[#C99E67]/50 shadow-2xl text-sm font-medium"
          >
            <Check className="w-4 h-4 text-[#E2C391]" />
            <span>{toastMessage}</span>
          </div>
        )}

        <main className="flex-1">
          {currentPage === 'home' && (
            <HomePage
              products={products}
              categories={categories}
              content={effectiveContent}
              appearance={appearance}
              scheduledBanners={scheduledBanners}
              previewViewport={effectiveViewport}
              selectedLiveElementId={selectedLiveElementId}
              editMode={isLiveEditActive}
              onSaveContent={isLiveEditActive ? handleLiveSaveContent : noopSaveContent}
              onToggleHideElement={isLiveEditActive ? handleLiveToggleHideElement : undefined}
              onSelectSection={isLiveEditActive ? handleLiveSelectSection : undefined}
              onNavigate={handleNavigate}
              onSubscribeNewsletter={handleSubscribeNewsletter}
            />
          )}

        <ErrorBoundary key={currentPage}>
        <Suspense
          fallback={
            currentPage !== 'home' ? (
              <div className="min-h-[70vh] flex items-center justify-center pt-20">
                <MoonLoader lightSurface centered size="md" label="در حال آماده‌سازی صفحه..." />
              </div>
            ) : null
          }
        >
          {currentPage === 'shop' && (
            <ShopPage
              products={products}
              categories={categories}
              initialCategory={selectedCategory}
              wishlistIds={wishlistIds}
              content={effectiveContent}
              appearance={appearance}
              editMode={isLiveEditActive}
              onSaveContent={isLiveEditActive ? handleLiveSaveContent : noopSaveContent}
              onToggleHideElement={isLiveEditActive ? handleLiveToggleHideElement : undefined}
              onSelectSection={isLiveEditActive ? handleLiveSelectSection : undefined}
              onNavigate={handleNavigate}
              onToggleWishlist={handleToggleWishlist}
              onAddToCart={(prod) => handleAddToCart(prod)}
            />
          )}

          {currentPage === 'product' && (
            activeProduct ? (
              <ProductDetailPage
                product={activeProduct}
                allProducts={products}
                wishlistIds={wishlistIds}
                content={effectiveContent}
                appearance={appearance}
                editMode={isLiveEditActive}
                onSaveContent={isLiveEditActive ? handleLiveSaveContent : noopSaveContent}
                onToggleHideElement={isLiveEditActive ? handleLiveToggleHideElement : undefined}
                onSelectSection={isLiveEditActive ? handleLiveSelectSection : undefined}
                onNavigate={handleNavigate}
                onBack={() => handleGoBack('shop')}
                onToggleWishlist={handleToggleWishlist}
                onAddToCart={handleAddToCart}
                onSubmitReview={handleSubmitReview}
              />
            ) : (
              <div className="max-w-3xl mx-auto px-4 pt-32 pb-16 text-center space-y-4">
                <p className="text-lg font-bold text-[#142542]">محصول مورد نظر یافت نشد یا در دسترس نیست.</p>
                <button
                  type="button"
                  onClick={() => handleNavigate('shop', { category: 'all' })}
                  className="px-6 py-3 rounded-full gold-gradient-btn text-sm font-bold cursor-pointer"
                >
                  بازگشت به فروشگاه
                </button>
              </div>
            )
          )}

          {currentPage === 'cart' && (
            <CartPage
              cart={cart}
              products={products}
              wishlistIds={wishlistIds}
              promoCode={promoCode}
              coupons={coupons}
              giftCards={giftCards}
              shippingMethods={shippingMethods}
              userEmail={currentUser?.email}
              priorOrdersCount={orders.length}
              content={effectiveContent}
              appearance={appearance}
              editMode={isLiveEditActive}
              onSaveContent={isLiveEditActive ? handleLiveSaveContent : noopSaveContent}
              onToggleHideElement={isLiveEditActive ? handleLiveToggleHideElement : undefined}
              onSelectSection={isLiveEditActive ? handleLiveSelectSection : undefined}
              onNavigate={handleNavigate}
              onProceedToCheckout={handleProceedToCheckout}
              onUpdateQty={handleUpdateQty}
              onRemoveItem={handleRemoveCartItem}
              onApplyPromo={setPromoCode}
              onValidatePromoCode={handleValidatePromoCode}
              onToggleWishlist={handleToggleWishlist}
              onAddToCart={handleAddToCart}
            />
          )}

          {currentPage === 'checkout' && (
            <CheckoutPage
              cart={cart}
              products={products}
              promoCode={promoCode}
              coupons={coupons}
              giftCards={giftCards}
              shippingMethods={shippingMethods}
              priorOrdersCount={orders.length}
              currentUser={currentUser}
              savedAddresses={addresses}
              paymentGateways={paymentGateways}
              content={effectiveContent}
              appearance={appearance}
              editMode={isLiveEditActive}
              onSaveContent={isLiveEditActive ? handleLiveSaveContent : noopSaveContent}
              onToggleHideElement={isLiveEditActive ? handleLiveToggleHideElement : undefined}
              onSelectSection={isLiveEditActive ? handleLiveSelectSection : undefined}
              onNavigate={handleNavigate}
              onBack={() => handleGoBack('cart')}
              onUpdateQty={handleUpdateQty}
              onRemoveItem={handleRemoveCartItem}
              onCompleteOrder={handleCompleteOrder}
              onPaymentCallbackConfirmed={handlePaymentCallbackConfirmed}
            />
          )}

          {currentPage === 'account' && (() => {
            const customerViewMode =
              previewViewOverride === 'login'
                ? 'login'
                : resolveCustomerLiveViewMode(
                    typeof window !== 'undefined' ? window.location.search : '',
                    isLiveEditRequested,
                    Boolean(currentUser)
                  );
            if (!authHydrated && !currentUser && !(isLiveEditRequested && customerViewMode === 'login')) {
              return (
                <div className="min-h-[70vh] flex items-center justify-center pt-20">
                  <MoonLoader lightSurface centered size="md" label="در حال بررسی نشست حساب کاربری..." />
                </div>
              );
            }
            return (
              <AccountPage
                currentUser={isLiveEditRequested && customerViewMode === 'login' ? null : currentUser}
                profile={userProfile}
                orders={orders}
                tickets={tickets}
                rmaRequests={rmaRequests}
                customerToken={customerToken}
                addresses={addresses}
                wishlistIds={wishlistIds}
                products={products}
                coupons={coupons}
                loyaltyTomanPerPoint={loyaltyTomanPerPoint}
                loyaltyRewardTiers={loyaltyRewardTiers}
                pendingCheckoutRedirect={pendingCheckoutRedirect}
                initialTab={accountTab}
                content={effectiveContent}
                appearance={appearance}
                editMode={isLiveEditActive}
                onSaveContent={isLiveEditActive ? handleLiveSaveContent : noopSaveContent}
                onToggleHideElement={isLiveEditActive ? handleLiveToggleHideElement : undefined}
                onSelectSection={isLiveEditActive ? handleLiveSelectSection : undefined}
                onNavigate={handleNavigate}
                onAuthenticate={handleAuthenticate}
                onOtpAuthenticated={(payload) => applyCustomerAuthPayload(payload)}
                onLogout={handleLogout}
                onRegisterCustomer={handleRegisterCustomer}
                onCreateTicket={handleCreateTicket}
                onReplyTicket={handleReplyTicket}
                onCloseTicket={handleCloseTicket}
                onRmaCreated={(rma) => {
                  setRmaRequests((prev) => [rma, ...prev]);
                  showToast(`درخواست ${rma.requestType === 'return' ? 'مرجوعی' : 'تعویض سایز'} #${rma.id} ثبت شد.`);
                }}
                onRedeemLoyaltyTier={handleRedeemLoyaltyTier}
                onToggleWishlist={handleToggleWishlist}
                onAddToCart={(prod) => handleAddToCart(prod)}
              onUpdateProfile={async (next) => {
                if (customerToken) {
                  try {
                    const res = await fetch('/api/store/profile', {
                      method: 'PUT',
                      credentials: 'include',
                      headers: {
                        'Content-Type': 'application/json',
                        ...(customerToken !== 'cookie-session'
                          ? { Authorization: `Bearer ${customerToken}` }
                          : {}),
                      },
                      body: JSON.stringify(next),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      showToast(json.error || 'خطا در به‌روزرسانی پروفایل.');
                      return;
                    }
                    if (json.user) {
                      setCurrentUser(json.user);
                      setUserProfile({
                        ...next,
                        name: json.user.fullName,
                        email: json.user.email,
                        phone: json.user.phone,
                      });
                      showToast('مشخصات حساب کاربری به‌روزرسانی شد.');
                      return;
                    }
                  } catch {
                    showToast('خطا در برقراری ارتباط با سرور برای ذخیره پروفایل.');
                    return;
                  }
                }
                setUserProfile(next);
                showToast('مشخصات حساب کاربری به‌روزرسانی شد.');
              }}
              onAddAddress={async (addr) => {
                if (customerToken) {
                  try {
                    const res = await fetch('/api/store/addresses', {
                      method: 'POST',
                      credentials: 'include',
                      headers: {
                        'Content-Type': 'application/json',
                        ...(customerToken !== 'cookie-session'
                          ? { Authorization: `Bearer ${customerToken}` }
                          : {}),
                      },
                      body: JSON.stringify(addr),
                    });
                    const json = await res.json();
                    if (res.ok && Array.isArray(json.addresses)) {
                      setAddresses(json.addresses);
                      showToast('نشانی جدید با موفقیت ذخیره شد.');
                      return;
                    }
                  } catch {
                    // fallback below
                  }
                }
                setAddresses((prev) => [
                  ...prev,
                  { ...addr, id: `addr-${Date.now()}` },
                ]);
                showToast('نشانی جدید با موفقیت ذخیره شد.');
              }}
              onDeleteAddress={async (id) => {
                if (customerToken) {
                  try {
                    const res = await fetch(`/api/store/addresses/${encodeURIComponent(id)}`, {
                      method: 'DELETE',
                      credentials: 'include',
                      headers:
                        customerToken !== 'cookie-session'
                          ? { Authorization: `Bearer ${customerToken}` }
                          : undefined,
                    });
                    const json = await res.json();
                    if (res.ok && Array.isArray(json.addresses)) {
                      setAddresses(json.addresses);
                      showToast('نشانی حذف شد.');
                      return;
                    }
                  } catch {
                    // fallback below
                  }
                }
                setAddresses((prev) => prev.filter((a) => a.id !== id));
                showToast('نشانی حذف شد.');
              }}
            />
            );
          })()}

          {currentPage === 'wishlist' && (
            <WishlistPage
              products={products}
              wishlistIds={wishlistIds}
              editMode={isLiveEditActive}
              content={effectiveContent}
              appearance={appearance}
              onSaveContent={isLiveEditActive ? handleLiveSaveContent : noopSaveContent}
              onToggleHideElement={isLiveEditActive ? handleLiveToggleHideElement : undefined}
              onSelectSection={isLiveEditActive ? handleLiveSelectSection : undefined}
              onNavigate={handleNavigate}
              onToggleWishlist={handleToggleWishlist}
              onAddToCart={(prod) => handleAddToCart(prod)}
            />
          )}

          {currentPage === 'about' && (
            <AboutPage
              content={effectiveContent}
              appearance={appearance}
              previewViewport={effectiveViewport}
              selectedLiveElementId={selectedLiveElementId}
              editMode={isLiveEditActive}
              onSaveContent={isLiveEditActive ? handleLiveSaveContent : noopSaveContent}
              onToggleHideElement={isLiveEditActive ? handleLiveToggleHideElement : undefined}
              onSelectSection={isLiveEditActive ? handleLiveSelectSection : undefined}
              onNavigate={handleNavigate}
            />
          )}

          {currentPage === 'contact' && (
            <ContactPage
              content={effectiveContent}
              appearance={appearance}
              editMode={isLiveEditActive}
              onSaveContent={isLiveEditActive ? handleLiveSaveContent : noopSaveContent}
              onToggleHideElement={isLiveEditActive ? handleLiveToggleHideElement : undefined}
              onSelectSection={isLiveEditActive ? handleLiveSelectSection : undefined}
              onSubmitContact={handleSubmitContact}
            />
          )}

          {currentPage === 'cms' && (
            <CmsPage
              pageData={activeCmsPage}
              allPages={cmsPages}
              content={effectiveContent}
              appearance={appearance}
              editMode={isLiveEditActive}
              onSaveContent={isLiveEditActive ? handleLiveSaveContent : noopSaveContent}
              onToggleHideElement={isLiveEditActive ? handleLiveToggleHideElement : undefined}
              onSelectSection={isLiveEditActive ? handleLiveSelectSection : undefined}
              onUpdateCmsPage={isLiveEditActive ? handleLiveUpdateCmsPage : undefined}
              onNavigate={handleNavigate}
              onBack={() => handleGoBack('home')}
            />
          )}

          {currentPage === 'blog' && (
            <BlogPage
              posts={blogPosts}
              activeSlug={selectedCmsSlug}
              products={products}
              categories={categories}
              content={effectiveContent}
              appearance={appearance}
              editMode={isLiveEditActive}
              onSaveContent={isLiveEditActive ? handleLiveSaveContent : noopSaveContent}
              onToggleHideElement={isLiveEditActive ? handleLiveToggleHideElement : undefined}
              onSelectSection={isLiveEditActive ? handleLiveSelectSection : undefined}
              onNavigate={handleNavigate}
              onAddToCart={handleAddToCart}
            />
          )}
        </Suspense>
        </ErrorBoundary>

        {currentPage !== 'home' && (
          <>
            <CustomBlocksRenderer
              blocks={appearance.customBlocks}
              visualSections={appearance.visualSectionsPublished}
              scheduledBanners={scheduledBanners}
              products={products}
              placement="hero-after"
              currentPage={currentPage}
              previewViewport={effectiveViewport}
              selectedLiveElementId={selectedLiveElementId}
              editMode={isLiveEditActive}
              onSelectBlock={
                isLiveEditActive ? () => handleLiveSelectSection('custom-blocks') : undefined
              }
              onNavigate={handleNavigate}
            />
            <CustomBlocksRenderer
              blocks={appearance.customBlocks}
              visualSections={appearance.visualSectionsPublished}
              scheduledBanners={scheduledBanners}
              products={products}
              placement="story-after"
              currentPage={currentPage}
              previewViewport={effectiveViewport}
              selectedLiveElementId={selectedLiveElementId}
              editMode={isLiveEditActive}
              onSelectBlock={
                isLiveEditActive ? () => handleLiveSelectSection('custom-blocks') : undefined
              }
              onNavigate={handleNavigate}
            />
          </>
        )}
      </main>

      <Footer
        currentPage={currentPage}
        content={effectiveContent}
        appearance={appearance}
        menus={menus}
        cmsPages={cmsPages}
        scheduledBanners={scheduledBanners}
        products={products}
        previewViewport={effectiveViewport}
        selectedLiveElementId={selectedLiveElementId}
        editMode={isLiveEditActive}
        onSaveContent={isLiveEditActive ? handleLiveSaveContent : noopSaveContent}
        onToggleHideElement={isLiveEditActive ? handleLiveToggleHideElement : undefined}
        onSelectSection={isLiveEditActive ? handleLiveSelectSection : undefined}
        onNavigate={handleNavigate}
      />

      {!isLiveEditActive && (
        <FloatingSupportWidget
          config={appearance.supportWidgetConfig}
          fallbackPhone={effectiveContent['footer.phone']}
        />
      )}

      <StartupAdOverlay
        config={appearance.startupAd}
        isLiveEditRequested={isLiveEditRequested}
        forcePreview={forceStartupAdPreview}
        onDismissPreview={() => setForceStartupAdPreview(false)}
        onNavigate={handleNavigate}
      />

      {searchOpen && (
        <Suspense fallback={null}>
          <SearchModal
            open={searchOpen}
            products={products}
            onClose={handleCloseSearch}
            onSelectProduct={(productId) => handleNavigate('product', { productId })}
            onQuickAddToCart={(prod) => handleAddToCart(prod)}
          />
        </Suspense>
      )}

      {mobileMenuOpen && (
        <Suspense fallback={null}>
          <MobileDrawer
            open={mobileMenuOpen}
            onClose={handleCloseMobileMenu}
            currentPage={currentPage}
            cartCount={totalCartCount}
            wishlistCount={activeWishlistCount}
            content={effectiveContent}
            menus={menus}
            categories={categories}
            onNavigate={handleNavigate}
            onOpenSearch={handleOpenSearch}
          />
        </Suspense>
      )}
    </div>
    </LiveElementStyleContext.Provider>
    </DeviceViewportProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreApp />
    </ErrorBoundary>
  );
}
