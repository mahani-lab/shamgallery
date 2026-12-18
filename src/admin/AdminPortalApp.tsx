import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  DatabaseBackup,
  ExternalLink,
  FileText,
  FolderTree,
  Globe,
  Heart,
  LayoutDashboard,
  LayoutGrid,
  LayoutTemplate,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  SearchCheck,
  Shield,
  ShoppingBag,
  Tag,
  Truck,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { INITIAL_APPEARANCE_CONFIG, ROLE_LABELS } from '../data/adminUsers';
import { DEFAULT_SITE_CONTENT } from '../data/siteContent';
import {
  AdminPermission,
  EditableContentMap,
  ManagedUser,
  OrderRecord,
  SiteAppearanceConfig,
  SiteBackupPayload,
  StoreDatabase,
} from '../types/store';
import type { ResetStatsScope } from '../utils/adminAnalytics';
import { getTehranNowDisplay } from '../utils/jalali';
import {
  getTotalProductStock,
  hasAdminPermission,
  makeVariantKey,
  ORDER_STATUS_LABELS,
  resolveAdminLiveViewMode,
  restoreProductsStock,
  toggleHiddenElementMap,
  toPersianDigits,
} from '../utils/storeLogic';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { EditableText } from '../components/EditableText';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { AdminLoginView } from '../components/admin/AdminLoginView';
import { AdminEditableText, AdminLiveEditProvider } from './AdminLiveEditContext';
import { MoonLoader } from '../components/MoonLoader';

const BlogManagerTab = lazyWithRetry(() =>
  import('../components/admin/BlogManagerTab').then((m) => ({ default: m.BlogManagerTab }))
);
const CategoryManagerTab = lazyWithRetry(() =>
  import('../components/admin/CategoryManagerTab').then((m) => ({ default: m.CategoryManagerTab }))
);
const CustomerManagementTab = lazyWithRetry(() =>
  import('../components/admin/CustomerManagementTab').then((m) => ({ default: m.CustomerManagementTab }))
);
const CustomerRelationsTab = lazyWithRetry(() =>
  import('../components/admin/CustomerRelationsTab').then((m) => ({ default: m.CustomerRelationsTab }))
);
const DashboardTab = lazyWithRetry(() =>
  import('../components/admin/DashboardTab').then((m) => ({ default: m.DashboardTab }))
);
const DiscountCampaignTab = lazyWithRetry(() =>
  import('../components/admin/DiscountCampaignTab').then((m) => ({ default: m.DiscountCampaignTab }))
);
const ExternalApiTab = lazyWithRetry(() =>
  import('../components/admin/ExternalApiTab').then((m) => ({ default: m.ExternalApiTab }))
);
const FinanceAccountingTab = lazyWithRetry(() =>
  import('../components/admin/FinanceAccountingTab').then((m) => ({ default: m.FinanceAccountingTab }))
);
const GoogleAnalyticsTab = lazyWithRetry(() =>
  import('../components/admin/GoogleAnalyticsTab').then((m) => ({ default: m.GoogleAnalyticsTab }))
);
const HeaderFooterMenusTab = lazyWithRetry(() =>
  import('../components/admin/HeaderFooterMenusTab').then((m) => ({ default: m.HeaderFooterMenusTab }))
);
const OrderManagementTab = lazyWithRetry(() =>
  import('../components/admin/OrderManagementTab').then((m) => ({ default: m.OrderManagementTab }))
);
const PagesAndContentTab = lazyWithRetry(() =>
  import('../components/admin/PagesAndContentTab').then((m) => ({ default: m.PagesAndContentTab }))
);
const PaymentGatewaysTab = lazyWithRetry(() =>
  import('../components/admin/PaymentGatewaysTab').then((m) => ({ default: m.PaymentGatewaysTab }))
);
const PluginsSeoTab = lazyWithRetry(() =>
  import('../components/admin/PluginsSeoTab').then((m) => ({ default: m.PluginsSeoTab }))
);
const ProductManagerTab = lazyWithRetry(() =>
  import('../components/admin/ProductManagerTab').then((m) => ({ default: m.ProductManagerTab }))
);
const ReportsAnalyticsTab = lazyWithRetry(() =>
  import('../components/admin/ReportsAnalyticsTab').then((m) => ({ default: m.ReportsAnalyticsTab }))
);
const SecurityMaintenanceTab = lazyWithRetry(() =>
  import('../components/admin/SecurityMaintenanceTab').then((m) => ({ default: m.SecurityMaintenanceTab }))
);
const ShippingDeliveryTab = lazyWithRetry(() =>
  import('../components/admin/ShippingDeliveryTab').then((m) => ({ default: m.ShippingDeliveryTab }))
);
const UsersRolesTab = lazyWithRetry(() =>
  import('../components/admin/UsersRolesTab').then((m) => ({ default: m.UsersRolesTab }))
);
const VisualPageBuilderTab = lazyWithRetry(() =>
  import('../components/admin/VisualPageBuilderTab').then((m) => ({ default: m.VisualPageBuilderTab }))
);

type AdminNavItem = {
  id: string;
  label: string;
  group: string;
  groupKey?: string;
  navKey?: string;
  perm: AdminPermission;
  icon: React.ComponentType<{ className?: string }>;
};

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { id: 'dashboard', label: 'داشبورد اصلی', group: 'نمای کلی و فروش', groupKey: 'admin.group.overview', navKey: 'admin.nav.dashboard', perm: 'manage_dashboard', icon: LayoutDashboard },
  { id: 'orders', label: 'مدیریت سفارش‌ها', group: 'نمای کلی و فروش', groupKey: 'admin.group.overview', navKey: 'admin.nav.orders', perm: 'manage_orders', icon: ShoppingBag },
  { id: 'customers', label: 'مدیریت مشتریان', group: 'نمای کلی و فروش', groupKey: 'admin.group.overview', navKey: 'admin.nav.customers', perm: 'manage_customers', icon: Users },
  { id: 'reports', label: 'گزارش‌ها و تحلیل فروش', group: 'نمای کلی و فروش', groupKey: 'admin.group.overview', navKey: 'admin.nav.reports', perm: 'manage_reports', icon: BarChart3 },
  { id: 'analytics', label: 'Google Analytics 4', group: 'نمای کلی و فروش', groupKey: 'admin.group.overview', navKey: 'admin.nav.analytics', perm: 'manage_analytics', icon: Activity },
  { id: 'products', label: 'مدیریت محصولات', group: 'کاتالوگ و انبار', groupKey: 'admin.group.catalog', navKey: 'admin.nav.products', perm: 'manage_products', icon: Package },
  { id: 'external-apis', label: 'API و محصولات خارجی', group: 'کاتالوگ و انبار', groupKey: 'admin.group.catalog', navKey: 'admin.nav.external-apis', perm: 'manage_products', icon: Globe },
  { id: 'categories', label: 'دسته‌بندی‌ها', group: 'کاتالوگ و انبار', groupKey: 'admin.group.catalog', navKey: 'admin.nav.categories', perm: 'manage_categories', icon: FolderTree },
  { id: 'discounts', label: 'تخفیف‌ها و کمپین‌ها', group: 'کاتالوگ و انبار', groupKey: 'admin.group.catalog', navKey: 'admin.nav.discounts', perm: 'manage_discounts', icon: Tag },
  { id: 'shipping', label: 'ارسال و تحویل', group: 'کاتالوگ و انبار', groupKey: 'admin.group.catalog', navKey: 'admin.nav.shipping', perm: 'manage_shipping', icon: Truck },
  { id: 'builder', label: 'تغییرات ظاهری و صفحه‌ساز', group: 'محتوا و طراحی', groupKey: 'admin.group.design', navKey: 'admin.nav.builder', perm: 'edit_elementor', icon: LayoutTemplate },
  { id: 'pages', label: 'صفحات و ترجمه‌ها', group: 'محتوا و طراحی', groupKey: 'admin.group.design', navKey: 'admin.nav.pages', perm: 'manage_pages', icon: FileText },
  { id: 'blog', label: 'مدیریت وبلاگ و مجله', group: 'محتوا و طراحی', groupKey: 'admin.group.design', navKey: 'admin.nav.blog', perm: 'manage_pages', icon: BookOpen },
  { id: 'menus', label: 'هدر، فوتر و منوها', group: 'محتوا و طراحی', groupKey: 'admin.group.design', navKey: 'admin.nav.menus', perm: 'manage_menus', icon: LayoutGrid },
  { id: 'relations', label: 'ارتباط با مشتریان', group: 'ارتباط و سئو', groupKey: 'admin.group.relations', navKey: 'admin.nav.relations', perm: 'manage_relations', icon: MessageSquare },
  { id: 'seo', label: 'سئو گوگل و فیدها', group: 'ارتباط و سئو', groupKey: 'admin.group.relations', navKey: 'admin.nav.seo', perm: 'manage_plugins_seo', icon: SearchCheck },
  { id: 'finance', label: 'مالی و درگاه پرداخت', group: 'مالی و امنیت', groupKey: 'admin.group.finance', navKey: 'admin.nav.finance', perm: 'manage_finance', icon: Wallet },
  { id: 'users', label: 'کاربران، نقش‌ها و نشست', group: 'مالی و امنیت', groupKey: 'admin.group.finance', navKey: 'admin.nav.users', perm: 'manage_users', icon: Shield },
  { id: 'security', label: 'امنیت، رسانه و بکاپ', group: 'مالی و امنیت', groupKey: 'admin.group.finance', navKey: 'admin.nav.security', perm: 'manage_security', icon: DatabaseBackup },
];

function readTabFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const t = params.get('tab');
    if (t && ADMIN_NAV_ITEMS.some((i) => i.id === t)) {
      return t;
    }
    return 'dashboard';
  } catch {
    return 'dashboard';
  }
}

const TehranLiveClock: React.FC = React.memo(() => {
  const [tehranNow, setTehranNow] = useState(() => getTehranNowDisplay());
  useEffect(() => {
    const id = window.setInterval(() => {
      setTehranNow(getTehranNowDisplay());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      data-testid="tehran-live-clock"
      title={tehranNow.fullLabel}
      className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-700 tabular-nums"
    >
      <Clock className="w-3.5 h-3.5 text-[#A87D47] shrink-0" />
      <span>{tehranNow.weekdayFa}</span>
      <span>{tehranNow.jalaliDateFa}</span>
      <span className="text-slate-300">|</span>
      <span dir="ltr" className="text-[#0A1830] font-extrabold">
        {tehranNow.timeFa}
      </span>
      <span className="hidden xl:inline text-[10px] text-slate-500 font-semibold">
        <AdminEditableText contentKey="admin.clock.city" fallback="تهران" />
      </span>
    </div>
  );
});

export const AdminPortalApp: React.FC = () => {
  // Auth token stored strictly in React memory; HttpOnly cookie preserves F5 reloads
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<ManagedUser | null>(null);
  const [restoringSession, setRestoringSession] = useState<boolean>(true);
  const [db, setDb] = useState<StoreDatabase | null>(null);
  const [activeTab, setActiveTabState] = useState<string>(() => readTabFromUrl());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [loadingState, setLoadingState] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    title: string;
    detail?: string;
    type: 'success' | 'error';
  } | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const lastSyncVersionRef = useRef<number>(0);
  const lastAdminFetchAtRef = useRef<number>(0);
  const dbRef = useRef<StoreDatabase | null>(null);
  const persistQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingWritesRef = useRef<number>(0);

  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  // Live Edit iframe detection + live-synced appearance & content (pre-auth & authenticated)
  const isLiveEditRequested = useMemo(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('liveEdit') === '1' && window.self !== window.top;
    } catch {
      return false;
    }
  }, []);

  const [previewView, setPreviewView] = useState<'login' | 'panel'>(() =>
    resolveAdminLiveViewMode(
      typeof window !== 'undefined' ? window.location.search : '',
      typeof window !== 'undefined' && window.self !== window.top,
      true
    )
  );
  const [publicAppearance, setPublicAppearance] = useState<SiteAppearanceConfig>(
    INITIAL_APPEARANCE_CONFIG
  );
  const [publicContent, setPublicContent] = useState<EditableContentMap>(DEFAULT_SITE_CONTENT);
  const [previewAppearanceOverride, setPreviewAppearanceOverride] =
    useState<SiteAppearanceConfig | null>(null);
  const [previewContentOverride, setPreviewContentOverride] =
    useState<EditableContentMap | null>(null);

  const effectiveAppearance = useMemo<SiteAppearanceConfig>(
    () => previewAppearanceOverride || db?.appearance || publicAppearance,
    [previewAppearanceOverride, db?.appearance, publicAppearance]
  );
  const effectiveContent = useMemo<EditableContentMap>(
    () => previewContentOverride || db?.content || publicContent,
    [previewContentOverride, db?.content, publicContent]
  );
  const isLiveEditActive = isLiveEditRequested && effectiveAppearance.liveEditEnabled !== false;
  const previewAdminSession = useMemo(
    () => (authToken && currentUser && db ? { token: authToken, user: currentUser, db } : undefined),
    [authToken, currentUser, db]
  );

  const refreshPublicBrandAndAppearance = useCallback(async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch('/api/store/public', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        appearance?: SiteAppearanceConfig;
        content?: EditableContentMap;
      };
      if (data.appearance) setPublicAppearance(data.appearance);
      if (data.content) setPublicContent({ ...DEFAULT_SITE_CONTENT, ...data.content });
    } catch {
      // ignore public hydration error / timeout
    } finally {
      window.clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    if (previewAppearanceOverride || db) return;
    void refreshPublicBrandAndAppearance();
  }, [refreshPublicBrandAndAppearance, previewAppearanceOverride, db]);

  useEffect(() => {
    if (!isLiveEditRequested) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data as
        | {
            type?: string;
            appearance?: SiteAppearanceConfig;
            content?: EditableContentMap;
            previewView?: 'login' | 'panel';
            adminSession?: {
              token?: string;
              user?: ManagedUser;
              db?: StoreDatabase;
            };
          }
        | undefined;
      if (!msg) return;
      if (msg.type === 'SHAM_PREVIEW_SYNC') {
        if (msg.appearance) setPreviewAppearanceOverride(msg.appearance);
        if (msg.content) setPreviewContentOverride((prev) => ({ ...(prev || {}), ...msg.content }));
        if (msg.adminSession?.token && msg.adminSession?.user) {
          setAuthToken((prev) => prev || msg.adminSession!.token!);
          setCurrentUser((prev) => prev || msg.adminSession!.user!);
          if (msg.adminSession.db) {
            setDb((prev) => prev || msg.adminSession!.db!);
            setLoadingState(false);
          }
          setRestoringSession(false);
        }
      } else if (msg.type === 'SHAM_PREVIEW_VIEW' && (msg.previewView === 'login' || msg.previewView === 'panel')) {
        setPreviewView(msg.previewView);
        if (msg.adminSession?.token && msg.adminSession?.user) {
          setAuthToken((prev) => prev || msg.adminSession!.token!);
          setCurrentUser((prev) => prev || msg.adminSession!.user!);
          if (msg.adminSession.db) {
            setDb((prev) => prev || msg.adminSession!.db!);
            setLoadingState(false);
          }
        }
        setRestoringSession(false);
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

  const sendLiveSelectSection = useCallback((sectionId: string) => {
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

  const handleLiveSaveContent = useCallback((key: string, value: string) => {
    setPreviewContentOverride((prev) => ({
      ...(prev || publicContent),
      [key]: value,
    }));
    setPublicContent((prev) => ({ ...prev, [key]: value }));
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
  }, [publicContent]);

  const handleLiveToggleHide = useCallback(
    (elementId: string, hide: boolean) => {
      const base = previewAppearanceOverride || dbRef.current?.appearance || publicAppearance;
      const nextHidden = toggleHiddenElementMap(base.hiddenElements, elementId, hide);
      const nextApp: SiteAppearanceConfig = { ...base, hiddenElements: nextHidden };
      setPreviewAppearanceOverride(nextApp);
      setPublicAppearance(nextApp);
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
    },
    [previewAppearanceOverride, publicAppearance]
  );

  const showStatusBanner = useCallback(
    (text: string, type: 'success' | 'error' = 'success', durationMs = 4500) => {
      if (bannerTimerRef.current) {
        window.clearTimeout(bannerTimerRef.current);
      }
      const trimmed = (text || '').trim();
      setStatusBanner({
        title: type === 'error' ? 'خطا در انجام عملیات' : 'عملیات با موفقیت انجام شد',
        detail: trimmed && trimmed !== 'عملیات با موفقیت انجام شد' ? trimmed : undefined,
        type,
      });
      bannerTimerRef.current = window.setTimeout(() => {
        setStatusBanner(null);
        bannerTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  const setActiveTab = useCallback((nextTab: string, replaceUrl = false) => {
    setActiveTabState(nextTab);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', nextTab);
      if (replaceUrl) {
        window.history.replaceState({ tab: nextTab }, '', `${url.pathname}?${url.searchParams.toString()}`);
      } else {
        window.history.pushState({ tab: nextTab }, '', `${url.pathname}?${url.searchParams.toString()}`);
      }
    } catch {
      // ignore history errors
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActiveTabState(readTabFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const broadcastStoreSync = useCallback(() => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('sham_store_sync');
        ch.postMessage({ type: 'SYNC_NOW', ts: Date.now() });
        ch.close();
      }
    } catch {
      // ignore BroadcastChannel errors
    }
  }, []);

  const visibleNavItems = useMemo(() => {
    if (!currentUser) return [];
    return ADMIN_NAV_ITEMS.filter((item) => {
      if (item.id === 'finance') {
        return (
          hasAdminPermission(currentUser, 'manage_finance') ||
          hasAdminPermission(currentUser, 'manage_gateways')
        );
      }
      return hasAdminPermission(currentUser, item.perm);
    });
  }, [currentUser]);

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const activeMeta =
      visibleNavItems.find((i) => i.id === activeTab) || visibleNavItems[0];
    if (activeMeta?.group) {
      setExpandedGroups((prev) =>
        prev[activeMeta.group] === true ? prev : { ...prev, [activeMeta.group]: true }
      );
    }
  }, [activeTab, visibleNavItems]);

  const fetchAdminState = useCallback(async (token: string, silent = false) => {
    if (!silent) {
      setLoadingState(true);
      setLoadError(null);
    }
    try {
      const res = await fetch('/api/admin/state', {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        setAuthToken(null);
        setCurrentUser(null);
        setDb(null);
        return;
      }
      if (res.ok) {
        if (pendingWritesRef.current > 0) return;
        const data = (await res.json()) as StoreDatabase;
        lastAdminFetchAtRef.current = Date.now();
        if (typeof data.syncVersion === 'number') {
          lastSyncVersionRef.current = Math.max(lastSyncVersionRef.current, data.syncVersion);
        }
        dbRef.current = data;
        setDb(data);
      } else if (!silent) {
        setLoadError('دریافت اطلاعات پنل مدیریت از سرور ناموفق بود.');
      }
    } catch {
      if (!silent) {
        setLoadError('ارتباط با سرور پنل مدیریت برقرار نشد.');
      }
    } finally {
      if (!silent) setLoadingState(false);
    }
  }, []);

  // Restore authenticated admin session from HttpOnly cookie across F5 reloads in 1 roundtrip
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5500);
    (async () => {
      try {
        const res = await fetch('/api/admin/auth/me?includeState=1', {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as {
            authenticated?: boolean;
            token?: string;
            user?: ManagedUser;
            state?: StoreDatabase;
          };
          if (data.authenticated !== false && data.user && data.token) {
            setAuthToken(data.token);
            setCurrentUser(data.user);
            const urlTab = readTabFromUrl();
            const allowedRequested = ADMIN_NAV_ITEMS.find(
              (i) => i.id === urlTab && hasAdminPermission(data.user!, i.perm)
            );
            const fallbackTab = ADMIN_NAV_ITEMS.find((i) => hasAdminPermission(data.user!, i.perm));
            if (allowedRequested) {
              setActiveTabState(allowedRequested.id);
            } else if (fallbackTab) {
              setActiveTab(fallbackTab.id, true);
            }
            if (data.state) {
              lastAdminFetchAtRef.current = Date.now();
              if (typeof data.state.syncVersion === 'number') {
                lastSyncVersionRef.current = Math.max(
                  lastSyncVersionRef.current,
                  data.state.syncVersion
                );
              }
              setDb(data.state);
              setLoadingState(false);
            } else {
              await fetchAdminState(data.token);
            }
          }
        }
      } catch {
        // remain on login screen without stalling
      } finally {
        window.clearTimeout(timer);
        if (active) setRestoringSession(false);
      }
    })();
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [fetchAdminState, setActiveTab]);

  useEffect(() => {
    if (!authToken) return;
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/store/stream');
      es.addEventListener('store_updated', (ev: Event) => {
        if (pendingWritesRef.current > 0) return;
        try {
          const parsed = JSON.parse((ev as MessageEvent).data || '{}') as { version?: number };
          if (parsed.version && parsed.version <= lastSyncVersionRef.current) return;
        } catch {
          // ignore JSON parse error and still revalidate
        }
        void fetchAdminState(authToken, true);
      });
    } catch {
      // ignore if EventSource unavailable
    }

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('sham_store_sync');
        bc.onmessage = () => {
          if (pendingWritesRef.current > 0) return;
          void fetchAdminState(authToken, true);
        };
      }
    } catch {
      // ignore
    }

    const onVisibleOrFocus = () => {
      if (document.visibilityState === 'visible' && pendingWritesRef.current === 0) {
        const elapsed = Date.now() - lastAdminFetchAtRef.current;
        if (es && es.readyState === EventSource.OPEN && elapsed < 10_000) return;
        if (elapsed < 3_000) return;
        void fetchAdminState(authToken, true);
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
  }, [authToken, fetchAdminState]);

  const handleLoginSuccess = async (token: string, user: ManagedUser) => {
    setAuthToken(token);
    setCurrentUser(user);
    const urlTab = readTabFromUrl();
    const allowedUrl = ADMIN_NAV_ITEMS.find((i) => i.id === urlTab && hasAdminPermission(user, i.perm));
    const firstAllowed = allowedUrl || ADMIN_NAV_ITEMS.find((i) => hasAdminPermission(user, i.perm));
    if (firstAllowed) setActiveTab(firstAllowed.id, true);
    await fetchAdminState(token);
  };

  const handleLogout = async () => {
    await fetch('/api/admin/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    }).catch(() => {});
    setAuthToken(null);
    setCurrentUser(null);
    setDb(null);
  };

  type AdminPatchInput = Partial<StoreDatabase> & {
    newPasswords?: Record<string, string>;
    contentPatch?: Record<string, string>;
    resetContent?: boolean;
    appearancePatch?: Partial<SiteAppearanceConfig>;
    activitySummary?: string;
    activityCategory?: 'auth' | 'product' | 'order' | 'finance' | 'builder' | 'security' | 'system';
  };

  const persistAdminPatch = useCallback(
    (patchOrFn: AdminPatchInput | ((latest: StoreDatabase) => AdminPatchInput)): Promise<void> => {
      if (!authToken || !dbRef.current) return Promise.resolve();

      const applyOptimistic = (base: StoreDatabase, patch: AdminPatchInput): StoreDatabase => {
        const next: StoreDatabase = { ...base };
        for (const [k, v] of Object.entries(patch)) {
          if (
            k === 'newPasswords' ||
            k === 'contentPatch' ||
            k === 'resetContent' ||
            k === 'appearancePatch' ||
            k === 'activitySummary' ||
            k === 'activityCategory' ||
            v === undefined
          ) {
            continue;
          }
          (next as unknown as Record<string, unknown>)[k] = v;
        }
        if (patch.resetContent) {
          next.content = { ...DEFAULT_SITE_CONTENT };
        } else if (patch.contentPatch) {
          next.content = { ...next.content, ...patch.contentPatch };
        }
        if (patch.appearancePatch) {
          next.appearance = { ...next.appearance, ...patch.appearancePatch };
        }
        return next;
      };

      pendingWritesRef.current += 1;
      const task = persistQueueRef.current.then(async () => {
        const currentLatest = dbRef.current;
        if (!currentLatest || !authToken) {
          pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
          return;
        }
        const patch = typeof patchOrFn === 'function' ? patchOrFn(currentLatest) : patchOrFn;
        const prevSnapshot = currentLatest;
        const optimisticNext = applyOptimistic(currentLatest, patch);
        dbRef.current = optimisticNext;
        setDb(optimisticNext);

        try {
          const res = await fetch('/api/admin/state', {
            method: 'PUT',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify(patch),
          });
          if (res.ok) {
            const synced = (await res.json()) as StoreDatabase;
            if (typeof synced.syncVersion === 'number') {
              lastSyncVersionRef.current = Math.max(
                lastSyncVersionRef.current,
                synced.syncVersion
              );
            }
            if (pendingWritesRef.current === 1) {
              dbRef.current = synced;
              setDb(synced);
            }
            broadcastStoreSync();
            showStatusBanner(patch.activitySummary || 'تغییرات با موفقیت ذخیره شد.', 'success');
          } else {
            dbRef.current = prevSnapshot;
            setDb(prevSnapshot);
            const errJson = await res.json().catch(() => ({}));
            showStatusBanner(errJson.error || 'خطا در ثبت تغییرات روی سرور.', 'error', 4500);
          }
        } catch {
          dbRef.current = prevSnapshot;
          setDb(prevSnapshot);
          showStatusBanner('خطا در همگام‌سازی با سرور.', 'error', 4500);
        } finally {
          pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
        }
      });

      persistQueueRef.current = task.catch(() => {});
      return task;
    },
    [authToken, broadcastStoreSync, showStatusBanner]
  );

  const handleResetStatsScopes = async (
    scopes: ResetStatsScope[],
    label = 'آمار بخش‌های انتخاب‌شده با موفقیت صفر شد.'
  ) => {
    if (!authToken || scopes.length === 0) return;
    try {
      const res = await fetch('/api/admin/reset-stats', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ scopes }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.state) {
        const nextState = data.state as StoreDatabase;
        if (typeof nextState.syncVersion === 'number') {
          lastSyncVersionRef.current = Math.max(lastSyncVersionRef.current, nextState.syncVersion);
        }
        setDb(nextState);
        broadcastStoreSync();
        showStatusBanner(label, 'success');
      } else {
        showStatusBanner(data.error || 'خطا در بازنشانی آمار.', 'error', 4500);
      }
    } catch {
      showStatusBanner('خطا در برقراری ارتباط با سرور برای بازنشانی آمار.', 'error', 4500);
    }
  };

  if (isLiveEditRequested && previewView === 'login') {
    return (
      <AdminLoginView
        onSuccess={async (token, user) => {
          await handleLoginSuccess(token, user);
          setPreviewView('panel');
          if (isLiveEditRequested) sendLiveSelectSection('admin-panel');
        }}
        content={effectiveContent}
        appearance={effectiveAppearance}
        editMode={isLiveEditActive}
        canEnterPanelPreview={Boolean(authToken && currentUser)}
        onEnterPanelPreview={() => {
          setPreviewView('panel');
          sendLiveSelectSection('admin-panel');
        }}
        onSaveContent={handleLiveSaveContent}
        onSelectSection={isLiveEditActive ? sendLiveSelectSection : undefined}
      />
    );
  }

  if (restoringSession && !authToken) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#071224] flex items-center justify-center p-8">
        <MoonLoader centered size="lg" label="در حال بازیابی نشست مدیریت..." />
      </div>
    );
  }

  if (!authToken || !currentUser) {
    return (
      <AdminLoginView
        onSuccess={async (token, user) => {
          await handleLoginSuccess(token, user);
          setPreviewView('panel');
          if (isLiveEditRequested) sendLiveSelectSection('admin-panel');
        }}
        content={effectiveContent}
        appearance={effectiveAppearance}
        editMode={isLiveEditActive}
        canEnterPanelPreview={false}
        onEnterPanelPreview={() => {
          setPreviewView('panel');
          sendLiveSelectSection('admin-panel');
        }}
        onSaveContent={handleLiveSaveContent}
        onSelectSection={isLiveEditActive ? sendLiveSelectSection : undefined}
      />
    );
  }

  if (loadingState || !db) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#F6F7FB] flex items-center justify-center p-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4 max-w-md w-full">
          <p className="font-editorial text-2xl font-bold text-[#0A1830]">SHĀM GALLERY ADMIN</p>
          {loadError ? (
            <>
              <p className="text-xs font-semibold text-rose-600">{loadError}</p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => authToken && fetchAdminState(authToken)}
                  className="px-4 py-2 rounded-xl bg-[#0A1830] text-white text-xs font-bold cursor-pointer"
                >
                  تلاش مجدد
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthToken(null);
                    setCurrentUser(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  بازگشت به صفحه ورود
                </button>
              </div>
            </>
          ) : (
            <div className="py-4 flex items-center justify-center">
              <MoonLoader lightSurface size="md" label="در حال دریافت اطلاعات پیشخوان..." />
            </div>
          )}
        </div>
      </div>
    );
  }

  const currentTabMeta =
    visibleNavItems.find((i) => i.id === activeTab) || visibleNavItems[0];
  const currentTabId = currentTabMeta?.id || 'dashboard';
  const unreadAlerts = db.adminNotifications.filter((n) => !n.read);

  const groupedNav = visibleNavItems.reduce<
    Record<string, { groupKey?: string; items: AdminNavItem[] }>
  >((acc, item) => {
    if (!acc[item.group]) acc[item.group] = { groupKey: item.groupKey, items: [] };
    acc[item.group].items.push(item);
    return acc;
  }, {});

  const panelStyleOverride = effectiveAppearance.sectionStyles?.['admin-panel'];
  const panelSidebarBg = effectiveAppearance.adminPanelSidebarBgColor || '#0A1830';
  const panelHeaderBg = effectiveAppearance.adminPanelHeaderBgColor || '#FFFFFF';
  const panelBg =
    panelStyleOverride?.bgColor || effectiveAppearance.adminPanelBgColor || '#F6F7FB';
  const panelAccent =
    panelStyleOverride?.accentColor ||
    effectiveAppearance.adminPanelAccentColor ||
    effectiveAppearance.primaryGoldColor ||
    '#C99E67';
  const panelTextColor = panelStyleOverride?.textColor || '#0F172A';
  const panelRadiusPx =
    typeof panelStyleOverride?.borderRadiusPx === 'number' && panelStyleOverride.borderRadiusPx > 0
      ? panelStyleOverride.borderRadiusPx
      : 12;

  const pc = (key: string) =>
    typeof effectiveContent[key] === 'string' && effectiveContent[key] !== undefined
      ? effectiveContent[key]
      : DEFAULT_SITE_CONTENT[key] || '';

  return (
    <AdminLiveEditProvider
      editMode={isLiveEditActive}
      content={effectiveContent}
      hiddenElements={effectiveAppearance.hiddenElements}
      onSave={handleLiveSaveContent}
      onToggleHide={handleLiveToggleHide}
    >
    <div
      dir="rtl"
      style={{
        backgroundColor: panelBg,
        color: panelTextColor,
        fontSize: panelStyleOverride?.fontSizePx ? `${panelStyleOverride.fontSizePx}px` : undefined,
      }}
      className={`min-h-screen flex ${
        isLiveEditActive ? 'outline-2 outline-dashed outline-[#C99E67]/50' : ''
      }`}
    >
      {/* Desktop Sidebar */}
      <aside
        style={{ backgroundColor: panelSidebarBg }}
        className="hidden lg:flex lg:w-64 lg:flex-col text-white shrink-0 border-l border-slate-800"
      >
        <div className="p-5 border-b border-white/10">
          <p className="font-editorial text-xl font-bold tracking-[0.18em] text-[#F5DFB5]">
            <EditableText
              contentKey="admin.panel.brandTitle"
              value={pc('admin.panel.brandTitle')}
              editMode={isLiveEditActive}
              onSave={handleLiveSaveContent}
            />
          </p>
          <p className="text-[11px] text-slate-300 mt-0.5">
            <EditableText
              contentKey="admin.panel.brandSubtitle"
              value={pc('admin.panel.brandSubtitle')}
              editMode={isLiveEditActive}
              onSave={handleLiveSaveContent}
            />
          </p>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-2.5" aria-label="منوی مدیریت">
          {Object.entries(groupedNav).map(([groupName, groupData]) => {
            const hasActive = groupData.items.some((i) => i.id === currentTabId);
            const isOpen = expandedGroups[groupName] ?? hasActive;
            return (
              <div key={groupName} className="space-y-1">
                <button
                  type="button"
                  data-testid={`sidebar-group-${groupData.groupKey || groupName}`}
                  aria-expanded={isOpen}
                  onClick={() =>
                    setExpandedGroups((prev) => ({
                      ...prev,
                      [groupName]: !(prev[groupName] ?? hasActive),
                    }))
                  }
                  className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[10px] font-bold text-slate-300 hover:bg-white/5 cursor-pointer transition"
                >
                  <span className="truncate">
                    {groupData.groupKey ? (
                      <AdminEditableText contentKey={groupData.groupKey} fallback={groupName} />
                    ) : (
                      groupName
                    )}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                      isOpen ? 'rotate-0' : 'rotate-90'
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="space-y-1 pt-0.5">
                    {groupData.items.map((item) => {
                      const Icon = item.icon;
                      const active = currentTabId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`admin-nav-${item.id}`}
                          onClick={() => setActiveTab(item.id)}
                          style={{
                            borderRadius: `${panelRadiusPx}px`,
                            ...(active ? { backgroundColor: panelAccent, color: '#0A1830' } : {}),
                          }}
                          className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-bold cursor-pointer transition ${
                            active ? '' : 'text-slate-200 hover:bg-white/10'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          {item.navKey ? (
                            <AdminEditableText
                              contentKey={item.navKey}
                              fallback={item.label}
                              className="truncate"
                            />
                          ) : (
                            <span className="truncate">{item.label}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2 text-xs">
          <div className="bg-white/5 rounded-xl p-3">
            <p className="font-bold text-white">{currentUser.fullName}</p>
            <p className="text-[11px] text-[#F5DFB5]">{ROLE_LABELS[currentUser.role]}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>
              <EditableText
                contentKey="admin.panel.logoutBtn"
                value={pc('admin.panel.logoutBtn')}
                editMode={isLiveEditActive}
                onSave={handleLiveSaveContent}
              />
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="منوی مدیریت">
          <aside
            style={{ backgroundColor: panelSidebarBg }}
            className="w-72 max-w-[85vw] text-white h-full max-h-[100dvh] flex flex-col overflow-hidden border-l border-[#C99E67]/30 shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-4 border-b border-white/10 shrink-0">
              <span className="font-editorial text-lg font-bold text-[#F5DFB5]">
                {pc('admin.panel.brandTitle')}
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="بستن منو"
                className="p-1.5 rounded-lg bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {Object.entries(groupedNav).map(([groupName, groupData]) => {
                const hasActive = groupData.items.some((i) => i.id === currentTabId);
                const isOpen = expandedGroups[groupName] ?? hasActive;
                return (
                  <div key={groupName} className="space-y-1">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setExpandedGroups((prev) => ({
                          ...prev,
                          [groupName]: !(prev[groupName] ?? hasActive),
                        }))
                      }
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[10px] font-bold text-slate-300 hover:bg-white/5 cursor-pointer"
                    >
                      <span className="truncate">
                        {groupData.groupKey ? (
                          <AdminEditableText contentKey={groupData.groupKey} fallback={groupName} />
                        ) : (
                          groupName
                        )}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                          isOpen ? 'rotate-0' : 'rotate-90'
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="space-y-1 pt-0.5">
                        {groupData.items.map((item) => {
                          const Icon = item.icon;
                          const active = currentTabId === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setActiveTab(item.id);
                                setMobileNavOpen(false);
                              }}
                              style={{
                                borderRadius: `${panelRadiusPx}px`,
                                ...(active ? { backgroundColor: panelAccent, color: '#0A1830' } : {}),
                              }}
                              className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-bold cursor-pointer ${
                                active ? '' : 'text-slate-200 hover:bg-white/10'
                              }`}
                            >
                              <Icon className="w-4 h-4 shrink-0" />
                              {item.navKey ? (
                                <AdminEditableText contentKey={item.navKey} fallback={item.label} />
                              ) : (
                                <span className="truncate">{item.label}</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full mt-3 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                {pc('admin.panel.logoutBtn')}
              </button>
            </div>
            <div className="p-3.5 border-t border-white/10 bg-[#071226]/90 shrink-0">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    window.location.assign(isLiveEditActive ? '/account?liveEdit=1' : '/account');
                  }}
                  className="flex flex-row md:flex-col items-center justify-start md:justify-center gap-2.5 md:gap-1 px-4 md:px-2 py-2.5 rounded-xl bg-white/6 hover:bg-white/12 text-xs text-white/90 transition-colors cursor-pointer"
                >
                  <User className="w-4 h-4 text-[#E2C391]" />
                  <span>حساب کاربری</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    window.location.assign(isLiveEditActive ? '/wishlist?liveEdit=1' : '/wishlist');
                  }}
                  className="flex flex-row md:flex-col items-center justify-start md:justify-center gap-2.5 md:gap-1 px-4 md:px-2 py-2.5 rounded-xl bg-white/6 hover:bg-white/12 text-xs text-white/90 transition-colors cursor-pointer"
                >
                  <Heart className="w-4 h-4 text-[#E2C391]" />
                  <span>علاقه‌مندی‌ها</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    window.location.assign(isLiveEditActive ? '/cart?liveEdit=1' : '/cart');
                  }}
                  className="flex flex-row md:flex-col items-center justify-start md:justify-center gap-2.5 md:gap-1 px-4 md:px-2 py-2.5 rounded-xl bg-white/6 hover:bg-white/12 text-xs text-white/90 transition-colors cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4 text-[#E2C391]" />
                  <span>سبد خرید</span>
                </button>
              </div>
            </div>
          </aside>
          <div
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {isLiveEditActive && (
          <div className="bg-[#0A1830] text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs border-b border-[#C99E67]/40 z-40">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => sendLiveSelectSection('admin-panel')}
                className="px-3 py-1 rounded-full bg-[#C99E67] text-[#0A1830] font-extrabold cursor-pointer"
              >
                ✎ ویرایش ظاهر پنل مدیریت
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewView('login');
                  sendLiveSelectSection('admin-login');
                }}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
              >
                نمایش صفحه ورود مدیران
              </button>
            </div>
            <a
              href="/?liveEdit=1"
              onClick={() => sendLiveSelectSection('hero')}
              className="px-3 py-1 rounded-full border border-white/20 text-slate-200 hover:bg-white/10 font-bold"
            >
              بازگشت به فروشگاه زنده
            </a>
          </div>
        )}

        <header
          style={{ backgroundColor: panelHeaderBg }}
          className="border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 sticky top-0 z-30"
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="باز کردن منوی مدیریت"
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold truncate" style={{ color: panelTextColor }}>
                {currentTabMeta?.navKey ? (
                  <AdminEditableText contentKey={currentTabMeta.navKey} fallback={currentTabMeta.label} />
                ) : (
                  currentTabMeta?.label || 'پنل مدیریت'
                )}
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                <EditableText
                  contentKey="admin.panel.headerSubtitlePrefix"
                  value={pc('admin.panel.headerSubtitlePrefix')}
                  editMode={isLiveEditActive}
                  onSave={handleLiveSaveContent}
                />{' '}
                · {currentUser.fullName} ({ROLE_LABELS[currentUser.role]})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <TehranLiveClock />

            <div className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((o) => !o)}
                aria-label="اعلان‌های سیستم"
                className="relative p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer"
              >
                <Bell className="w-4 h-4 text-slate-700" />
                {unreadAlerts.length > 0 && (
                  <span className="absolute -top-1 -left-1 px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                    {toPersianDigits(unreadAlerts.length)}
                  </span>
                )}
              </button>
              {alertsOpen && (
                <div className="absolute left-0 mt-2 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl p-3 space-y-2 z-50 text-xs">
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                    <span className="font-extrabold">
                      <AdminEditableText contentKey="admin.alerts.title" fallback="اعلان‌ها و هشدارها" />
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        persistAdminPatch((latest) => ({
                          adminNotifications: latest.adminNotifications.map((n) => ({
                            ...n,
                            read: true,
                          })),
                          activitySummary: 'همه اعلان‌ها به عنوان خوانده‌شده ثبت شدند',
                          activityCategory: 'system',
                        }));
                        setAlertsOpen(false);
                      }}
                      className="text-[11px] font-bold text-[#A87D47] cursor-pointer"
                    >
                      <AdminEditableText contentKey="admin.alerts.markRead" fallback="خوانده شد" />
                    </button>
                  </div>
                  {db.adminNotifications.slice(0, 5).map((n) => (
                    <div key={n.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <p className="font-bold text-slate-900">{n.title}</p>
                      <p className="text-[11px] text-slate-500">{n.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <a
              href={isLiveEditActive ? '/?liveEdit=1' : '/'}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800"
            >
              <EditableText
                contentKey="admin.panel.viewStoreBtn"
                value={pc('admin.panel.viewStoreBtn')}
                editMode={isLiveEditActive}
                onSave={handleLiveSaveContent}
              />
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </header>

        <main
          style={{
            paddingTop: panelStyleOverride?.paddingY ? `${panelStyleOverride.paddingY}px` : undefined,
            paddingBottom: panelStyleOverride?.paddingY ? `${panelStyleOverride.paddingY}px` : undefined,
            textAlign: panelStyleOverride?.textAlign || undefined,
          }}
          className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-4"
        >
          {(pc('admin.panel.welcomeNote') || isLiveEditActive) && (
            <div
              style={{
                borderRadius: `${panelRadiusPx}px`,
                borderColor: `${panelAccent}55`,
              }}
              className="px-4 py-2.5 bg-white/85 border text-xs font-semibold flex items-center justify-between gap-2"
            >
              <EditableText
                contentKey="admin.panel.welcomeNote"
                value={pc('admin.panel.welcomeNote')}
                editMode={isLiveEditActive}
                onSave={handleLiveSaveContent}
              />
            </div>
          )}
          <ErrorBoundary key={currentTabId}>
          <Suspense
            fallback={
              <div className="bg-white border border-slate-200 rounded-2xl p-10 min-h-[55vh] flex items-center justify-center text-center">
                <MoonLoader lightSurface size="md" label="در حال آماده‌سازی بخش..." />
              </div>
            }
          >
          {currentTabId === 'dashboard' && (
            <DashboardTab
              orders={db.orders}
              products={db.products}
              users={db.managedUsers}
              expenses={db.expenses}
              gateways={db.paymentGateways}
              activityLogs={db.activityLogs}
              onNavigateTab={(id) => {
                if (visibleNavItems.some((i) => i.id === id)) setActiveTab(id);
              }}
            />
          )}

          {currentTabId === 'orders' && (
            <OrderManagementTab
              orders={db.orders}
              rmaRequests={db.rmaRequests || []}
              authToken={authToken}
              onCardPaymentVerified={(nextState, msg) => {
                const typed = nextState as StoreDatabase;
                if (typeof typed?.syncVersion === 'number') {
                  lastSyncVersionRef.current = Math.max(
                    lastSyncVersionRef.current,
                    typed.syncVersion
                  );
                }
                setDb(typed);
                broadcastStoreSync();
                showStatusBanner(msg, 'success');
              }}
              onRmaUpdated={(payload, msg) => {
                setDb((prev) =>
                  prev
                    ? {
                        ...prev,
                        rmaRequests: payload.rmaRequests,
                        orders: payload.orders || prev.orders,
                        products: payload.products || prev.products,
                      }
                    : prev
                );
                broadcastStoreSync();
                showStatusBanner(msg, 'success');
              }}
              onUpdateOrder={(updated, restoreStock) => {
                persistAdminPatch((latest) => ({
                  orders: latest.orders.map((o) =>
                    o.id === updated.id ? updated : o
                  ),
                  products: restoreStock
                    ? restoreProductsStock(latest.products, updated.items)
                    : latest.products,
                  activitySummary: `به‌روزرسانی سفارش #${updated.id} (${updated.statusLabel})`,
                  activityCategory: 'order',
                }));
              }}
            />
          )}

          {currentTabId === 'customers' && (
            <CustomerManagementTab
              users={db.managedUsers}
              orders={db.orders}
              addresses={db.addresses}
              products={db.products}
              analyticsEvents={db.analyticsEvents}
              wishlistIds={db.wishlistIds}
              onUpdateCustomer={(updated) =>
                persistAdminPatch((latest) => ({
                  managedUsers: latest.managedUsers.map((u) =>
                    u.id === updated.id ? updated : u
                  ),
                  activitySummary: `ویرایش پروفایل مشتری ${updated.fullName}`,
                  activityCategory: 'system',
                }))
              }
              onBulkUpdateCustomers={(managedUsers, summary) =>
                persistAdminPatch({
                  managedUsers,
                  activitySummary: summary,
                  activityCategory: 'system',
                })
              }
            />
          )}

          {currentTabId === 'products' && (
            <ProductManagerTab
              authToken={authToken}
              products={db.products}
              categories={db.categories}
              actorName={currentUser.fullName}
              onNotify={(msg, type) => showStatusBanner(msg, type)}
              onAddProduct={(p) => {
                const slug = `product-${Date.now()}`;
                const created = {
                  ...p,
                  id: slug,
                  slug,
                  rating: 5,
                  reviewCount: 0,
                  reviews: [],
                };
                persistAdminPatch((latest) => ({
                  products: [created, ...latest.products],
                  activitySummary: `افزودن محصول جدید «${created.name}»`,
                  activityCategory: 'product',
                }));
              }}
              onUpdateProduct={(updated) =>
                persistAdminPatch((latest) => ({
                  products: latest.products.map((p) => (p.id === updated.id ? updated : p)),
                  activitySummary: `ویرایش محصول «${updated.name}»`,
                  activityCategory: 'product',
                }))
              }
              onDeleteProduct={(id) =>
                persistAdminPatch((latest) => ({
                  products: latest.products.filter((p) => p.id !== id),
                  activitySummary: `حذف محصول ${id}`,
                  activityCategory: 'product',
                }))
              }
              onToggleProductStock={(id) =>
                persistAdminPatch((latest) => ({
                  products: latest.products.map((p) => {
                    if (p.id !== id) return p;
                    const currentlyAvailable = p.inStock && getTotalProductStock(p) > 0;
                    if (currentlyAvailable) {
                      return {
                        ...p,
                        inStock: false,
                        publishStatus: 'out_of_stock',
                      };
                    }
                    const nextMatrix = { ...(p.variantStock || {}) };
                    if (getTotalProductStock(p) === 0 && p.colors[0] && p.sizes[0]) {
                      for (const col of p.colors) {
                        for (const sz of p.sizes) {
                          nextMatrix[makeVariantKey(col.key, sz)] = Math.max(
                            3,
                            nextMatrix[makeVariantKey(col.key, sz)] || 0
                          );
                        }
                      }
                    }
                    return {
                      ...p,
                      inStock: true,
                      publishStatus: 'published',
                      variantStock: nextMatrix,
                    };
                  }),
                  activitySummary: `تغییر وضعیت موجودی محصول`,
                  activityCategory: 'product',
                }))
              }
              onBulkUpdateProducts={(updatedProducts, summary) =>
                persistAdminPatch({
                  products: updatedProducts,
                  activitySummary: summary,
                  activityCategory: 'product',
                })
              }
            />
          )}

          {currentTabId === 'external-apis' && (
            <ExternalApiTab
              authToken={authToken}
              sources={db.externalApiSources || []}
              products={db.products}
              categories={db.categories}
              onStateSynced={(nextState, bannerMsg) => {
                if (typeof nextState.syncVersion === 'number') {
                  lastSyncVersionRef.current = Math.max(
                    lastSyncVersionRef.current,
                    nextState.syncVersion
                  );
                }
                setDb(nextState);
                broadcastStoreSync();
                showStatusBanner(bannerMsg || 'تغییرات منبع API در سایت ذخیره شد.', 'success');
              }}
              onNotify={(msg, type) => showStatusBanner(msg, type)}
              onUpdateProducts={(updatedProducts, summary) =>
                persistAdminPatch({
                  products: updatedProducts,
                  activitySummary: summary,
                  activityCategory: 'product',
                })
              }
            />
          )}

          {currentTabId === 'categories' && (
            <CategoryManagerTab
              authToken={authToken}
              categories={db.categories}
              onNotify={(msg, type) => showStatusBanner(msg, type)}
              onSaveCategories={(categories, summary) =>
                persistAdminPatch((latest) => ({
                  categories,
                  products: latest.products.map((p) => {
                    const matched = categories.find((c) => !c.parentId && c.slug === p.category);
                    return matched ? { ...p, categoryLabel: matched.name } : p;
                  }),
                  activitySummary: summary,
                  activityCategory: 'product',
                }))
              }
            />
          )}

          {currentTabId === 'discounts' && (
            <DiscountCampaignTab
              coupons={db.coupons}
              giftCards={db.giftCards}
              products={db.products}
              categories={db.categories}
              users={db.managedUsers}
              loyaltyTomanPerPoint={db.loyaltyTomanPerPoint}
              loyaltyRewardTiers={db.loyaltyRewardTiers}
              onSaveCoupons={(coupons, summary) =>
                persistAdminPatch({
                  coupons,
                  activitySummary: summary,
                  activityCategory: 'finance',
                })
              }
              onSaveGiftCards={(giftCards, summary) =>
                persistAdminPatch({
                  giftCards,
                  activitySummary: summary,
                  activityCategory: 'finance',
                })
              }
              onSaveLoyaltySettings={(loyaltyTomanPerPoint, loyaltyRewardTiers, summary) =>
                persistAdminPatch({
                  loyaltyTomanPerPoint,
                  loyaltyRewardTiers,
                  activitySummary: summary,
                  activityCategory: 'finance',
                })
              }
            />
          )}

          {currentTabId === 'reports' && (
            <ReportsAnalyticsTab
              orders={db.orders}
              products={db.products}
              categories={db.categories}
              users={db.managedUsers}
              coupons={db.coupons}
              expenses={db.expenses}
              gateways={db.paymentGateways}
              onSaveExpenses={
                hasAdminPermission(currentUser, 'manage_finance') ||
                hasAdminPermission(currentUser, 'manage_reports')
                  ? (expenses, summary) =>
                      persistAdminPatch({
                        expenses,
                        activitySummary: summary,
                        activityCategory: 'finance',
                      })
                  : undefined
              }
              onUpdateProducts={
                hasAdminPermission(currentUser, 'manage_products') ||
                hasAdminPermission(currentUser, 'manage_finance') ||
                hasAdminPermission(currentUser, 'manage_reports')
                  ? (products, summary) =>
                      persistAdminPatch({
                        products,
                        activitySummary: summary,
                        activityCategory: 'product',
                      })
                  : undefined
              }
            />
          )}

          {currentTabId === 'analytics' && (
            <GoogleAnalyticsTab
              authToken={authToken}
              initialConfig={db.ga4Config}
              onConfigUpdated={(ga4Config) => {
                setDb((prev) => (prev ? { ...prev, ga4Config } : prev));
                showStatusBanner('تنظیمات Google Analytics 4 با موفقیت ذخیره شد.', 'success');
              }}
            />
          )}

          {currentTabId === 'builder' && (
            isLiveEditRequested ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
                <p className="text-sm font-extrabold text-slate-900">
                  پیش‌نمایش زنده پنل مدیریت فعال است
                </p>
                <p className="text-xs text-slate-600">
                  برای جلوگیری از تکرار تو در تو، بخش تغییرات ظاهری در همین صفحه اصلی ویرایشگر در دسترس است. سایر بخش‌های پنل مدیریت (داشبورد، سفارش‌ها، محصولات و...) از منوی کناری قابل مشاهده و آزمایش هستند.
                </p>
              </div>
            ) : (
              <VisualPageBuilderTab
                authToken={authToken}
                appearance={db.appearance}
                content={db.content}
                products={db.products}
                categories={db.categories}
                cmsPages={db.cmsPages}
                scheduledBanners={db.scheduledBanners}
                actorName={currentUser.fullName}
                previewAdminSession={previewAdminSession}
                onNotify={(msg, type) =>
                  showStatusBanner(msg, type === 'error' ? 'error' : 'success')
                }
                onSaveScheduledBanners={(scheduledBanners, summary) =>
                  persistAdminPatch({
                    scheduledBanners,
                    activitySummary: summary,
                    activityCategory: 'builder',
                  })
                }
                onSaveBuilderState={(appearance, summary) =>
                  persistAdminPatch({
                    appearance,
                    activitySummary: summary,
                    activityCategory: 'builder',
                  })
                }
                onSaveContentKey={(key, val) =>
                  persistAdminPatch({
                    contentPatch: { [key]: val },
                    activitySummary: 'ذخیره متن اختصاصی صفحه',
                    activityCategory: 'builder',
                  })
                }
                onSaveCmsPage={(updatedPage) =>
                  persistAdminPatch((latest) => ({
                    cmsPages: latest.cmsPages.map((pg) =>
                      pg.id === updatedPage.id ? updatedPage : pg
                    ),
                    activitySummary: `به‌روزرسانی صفحه «${updatedPage.title}»`,
                    activityCategory: 'builder',
                  }))
                }
                onResetContent={() =>
                  persistAdminPatch({
                    resetContent: true,
                    content: DEFAULT_SITE_CONTENT,
                    activitySummary: 'بازگردانی متون سایت به حالت پیش‌فرض',
                    activityCategory: 'builder',
                  })
                }
              />
            )
          )}

          {currentTabId === 'pages' && (
            <PagesAndContentTab
              cmsPages={db.cmsPages}
              activeLocale={db.activeLocale || 'fa'}
              enTranslations={db.enTranslations || {}}
              onSavePages={(cmsPages, summary) =>
                persistAdminPatch({
                  cmsPages,
                  activitySummary: summary,
                  activityCategory: 'builder',
                })
              }
              onSaveTranslations={(activeLocale, enTranslations, summary) =>
                persistAdminPatch({
                  activeLocale,
                  enTranslations,
                  activitySummary: summary,
                  activityCategory: 'builder',
                })
              }
            />
          )}

          {currentTabId === 'blog' && (
            <BlogManagerTab
              authToken={authToken}
              canManageBlog={hasAdminPermission(currentUser, 'manage_pages')}
              actorName={currentUser.fullName}
              blogPosts={db.blogPosts || []}
              products={db.products}
              categories={db.categories}
              onNotify={(msg, type) => showStatusBanner(msg, type === 'error' ? 'error' : 'success')}
              onSyncBlogPosts={(blogPosts) =>
                setDb((prev) => (prev ? { ...prev, blogPosts } : prev))
              }
              onSaveBlogPosts={(blogPosts, summary) =>
                persistAdminPatch({
                  blogPosts,
                  activitySummary: summary,
                  activityCategory: 'builder',
                })
              }
            />
          )}

          {currentTabId === 'menus' && (
            <HeaderFooterMenusTab
              authToken={authToken}
              menus={db.menus}
              content={db.content}
              appearance={db.appearance}
              scheduledBanners={db.scheduledBanners}
              onNotify={(msg, type) => showStatusBanner(msg, type)}
              onSaveMenus={(menus, summary) =>
                persistAdminPatch({
                  menus,
                  activitySummary: summary,
                  activityCategory: 'builder',
                })
              }
              onSaveContentBatch={(updates, summary) =>
                persistAdminPatch({
                  contentPatch: updates,
                  activitySummary: summary,
                  activityCategory: 'builder',
                })
              }
              onUpdateAppearance={(appearance, summary) =>
                persistAdminPatch({
                  appearance,
                  activitySummary: summary,
                  activityCategory: 'builder',
                })
              }
              onSaveScheduledBanners={(scheduledBanners, summary) =>
                persistAdminPatch({
                  scheduledBanners,
                  activitySummary: summary,
                  activityCategory: 'builder',
                })
              }
            />
          )}

          {currentTabId === 'shipping' && (
            <ShippingDeliveryTab
              shippingMethods={db.shippingMethods}
              orders={db.orders}
              products={db.products}
              onSaveShippingMethods={(shippingMethods, summary) =>
                persistAdminPatch({
                  shippingMethods,
                  activitySummary: summary,
                  activityCategory: 'order',
                })
              }
              onUpdateOrderTracking={(order, trackingCode) => {
                const updated: OrderRecord = {
                  ...order,
                  postalTrackingCode: trackingCode,
                  status: 'shipped',
                  statusLabel: ORDER_STATUS_LABELS.shipped,
                };
                persistAdminPatch((latest) => ({
                  orders: latest.orders.map((o) => (o.id === order.id ? updated : o)),
                  activitySummary: `ثبت کد رهگیری پستی برای سفارش #${order.id}`,
                  activityCategory: 'order',
                }));
              }}
              onMarkDelivered={(order) => {
                const updated: OrderRecord = {
                  ...order,
                  status: 'delivered',
                  statusLabel: ORDER_STATUS_LABELS.delivered,
                };
                persistAdminPatch((latest) => ({
                  orders: latest.orders.map((o) => (o.id === order.id ? updated : o)),
                  activitySummary: `تایید تحویل مرسوله سفارش #${order.id} به مشتری`,
                  activityCategory: 'order',
                }));
              }}
            />
          )}

          {currentTabId === 'relations' && (
            <CustomerRelationsTab
              contactMessages={db.contactMessages}
              tickets={db.tickets}
              newsletterSubscribers={db.newsletterSubscribers}
              products={db.products}
              staffUsers={db.managedUsers.filter((u) => u.role !== 'vip-customer')}
              orders={db.orders}
              onUpdateContactMessages={(contactMessages, summary) =>
                persistAdminPatch({
                  contactMessages,
                  activitySummary: summary,
                  activityCategory: 'system',
                })
              }
              onUpdateTickets={(tickets, summary) =>
                persistAdminPatch({
                  tickets,
                  activitySummary: summary,
                  activityCategory: 'system',
                })
              }
              onUpdateSubscribers={(newsletterSubscribers, summary) =>
                persistAdminPatch({
                  newsletterSubscribers,
                  activitySummary: summary,
                  activityCategory: 'system',
                })
              }
              onUpdateProducts={(products, summary) =>
                persistAdminPatch({
                  products,
                  activitySummary: summary,
                  activityCategory: 'product',
                })
              }
            />
          )}

          {currentTabId === 'seo' && (
            <PluginsSeoTab
              seo={db.seoSettings}
              products={db.products}
              onNotify={(msg, type) => showStatusBanner(msg, type)}
              onUpdateSeo={(seoSettings) =>
                persistAdminPatch({
                  seoSettings,
                  activitySummary: 'به‌روزرسانی تنظیمات سئو گوگل',
                  activityCategory: 'system',
                })
              }
              onUpdateProductImageAlt={(productId, alt) =>
                persistAdminPatch((latest) => ({
                  products: latest.products.map((p) =>
                    p.id === productId ? { ...p, imageAlt: alt } : p
                  ),
                  activitySummary: 'متن Alt تصویر محصول ذخیره شد',
                  activityCategory: 'product',
                }))
              }
            />
          )}

          {currentTabId === 'finance' && (
            <div className="space-y-8">
              {hasAdminPermission(currentUser, 'manage_finance') && (
                <FinanceAccountingTab
                  orders={db.orders}
                  products={db.products}
                  paymentGateways={db.paymentGateways}
                  expenses={db.expenses}
                  onRecordRefund={(ord) => {
                    const updated: OrderRecord = {
                      ...ord,
                      status: 'returned',
                      statusLabel: ORDER_STATUS_LABELS.returned,
                      paymentStatus: 'refunded',
                      refundAmount: ord.total,
                    };
                    persistAdminPatch((latest) => ({
                      orders: latest.orders.map((o) => (o.id === ord.id ? updated : o)),
                      products: restoreProductsStock(latest.products, ord.items),
                      activitySummary: `ثبت استرداد وجه سفارش #${ord.id}`,
                      activityCategory: 'finance',
                    }));
                  }}
                />
              )}
              {hasAdminPermission(currentUser, 'manage_gateways') && (
                <PaymentGatewaysTab
                  authToken={authToken}
                  gateways={db.paymentGateways}
                  onNotify={(msg, type) => showStatusBanner(msg, type)}
                  onToggleGateway={(id) =>
                    persistAdminPatch((latest) => ({
                      paymentGateways: latest.paymentGateways.map((g) =>
                        g.id === id ? { ...g, enabled: !g.enabled } : g
                      ),
                      activitySummary: 'تغییر وضعیت درگاه پرداخت',
                      activityCategory: 'finance',
                    }))
                  }
                  onUpdateGateway={(gw) =>
                    persistAdminPatch((latest) => ({
                      paymentGateways: latest.paymentGateways.map((g) =>
                        g.id === gw.id ? gw : g
                      ),
                      activitySummary: `ویرایش درگاه ${gw.name}`,
                      activityCategory: 'finance',
                    }))
                  }
                  onAddGateway={(gw) =>
                    persistAdminPatch((latest) => ({
                      paymentGateways: [
                        ...latest.paymentGateways,
                        { ...gw, id: `gw-${Date.now()}` },
                      ],
                      activitySummary: `افزودن درگاه ${gw.name}`,
                      activityCategory: 'finance',
                    }))
                  }
                  onDeleteGateway={(id) =>
                    persistAdminPatch((latest) => ({
                      paymentGateways: latest.paymentGateways.filter((g) => g.id !== id),
                      activitySummary: 'حذف درگاه پرداخت',
                      activityCategory: 'finance',
                    }))
                  }
                />
              )}
            </div>
          )}

          {currentTabId === 'users' && (
            <UsersRolesTab
              authToken={authToken}
              currentUserId={currentUser.id}
              users={db.managedUsers}
              activityLogs={db.activityLogs}
              onNotify={(msg, type) => showStatusBanner(msg, type)}
              onSaveUsers={(managedUsers, newPasswords, summary) =>
                persistAdminPatch({
                  managedUsers,
                  newPasswords,
                  activitySummary: summary,
                  activityCategory: 'security',
                })
              }
            />
          )}

          {currentTabId === 'security' && (
            <SecurityMaintenanceTab
              authToken={authToken}
              currentUserRole={currentUser.role}
              securitySettings={db.securitySettings}
              smsSettings={db.smsSettings}
              mediaLibrary={db.mediaLibrary}
              abandonedCarts={db.abandonedCarts}
              adminNotifications={db.adminNotifications}
              onNotify={(msg, type) => showStatusBanner(msg, type)}
              onResetSelectedStats={handleResetStatsScopes}
              backupData={{
                products: db.products,
                orders: db.orders,
                tickets: db.tickets,
                managedUsers: db.managedUsers,
                addresses: db.addresses,
                userProfile: db.userProfile,
                paymentGateways: db.paymentGateways,
                seoSettings: db.seoSettings,
                appearance: db.appearance,
                content: db.content,
                wishlistIds: db.wishlistIds,
                cart: db.cart,
                promoCode: db.promoCode,
                categories: db.categories,
                coupons: db.coupons,
                giftCards: db.giftCards,
                shippingMethods: db.shippingMethods,
                cmsPages: db.cmsPages,
                blogPosts: db.blogPosts || [],
                rmaRequests: db.rmaRequests || [],
                menus: db.menus,
                contactMessages: db.contactMessages,
                newsletterSubscribers: db.newsletterSubscribers,
                expenses: db.expenses,
                mediaLibrary: db.mediaLibrary,
                abandonedCarts: db.abandonedCarts,
                scheduledBanners: db.scheduledBanners,
                securitySettings: db.securitySettings,
                smsSettings: db.smsSettings,
                ga4Config: db.ga4Config,
                analyticsEvents: db.analyticsEvents,
                activityLogs: db.activityLogs,
                adminNotifications: db.adminNotifications,
                externalApiSources: db.externalApiSources,
                activeLocale: db.activeLocale,
                enTranslations: db.enTranslations,
                loyaltyTomanPerPoint: db.loyaltyTomanPerPoint,
                loyaltyRewardTiers: db.loyaltyRewardTiers,
              }}
              onSaveSecurity={(securitySettings, summary) =>
                persistAdminPatch({
                  securitySettings,
                  activitySummary: summary,
                  activityCategory: 'security',
                })
              }
              onSmsConfigSaved={(smsSettings, msg) => {
                setDb((prev) => (prev ? { ...prev, smsSettings } : prev));
                showStatusBanner(msg, 'success');
              }}
              onSaveMedia={(mediaLibrary, summary) =>
                persistAdminPatch({
                  mediaLibrary,
                  activitySummary: summary,
                  activityCategory: 'system',
                })
              }
              onSaveAbandonedCarts={(abandonedCarts, summary) =>
                persistAdminPatch({
                  abandonedCarts,
                  activitySummary: summary,
                  activityCategory: 'system',
                })
              }
              onClearNotification={(id) =>
                persistAdminPatch((latest) => ({
                  adminNotifications: latest.adminNotifications.filter((n) => n.id !== id),
                  activitySummary: 'اعلان از فهرست پاک شد',
                  activityCategory: 'system',
                }))
              }
              onRestoreBackup={async (payload: SiteBackupPayload) => {
                const res = await fetch('/api/admin/restore', {
                  method: 'POST',
                  credentials: 'include',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authToken}`,
                  },
                  body: JSON.stringify(payload),
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok) {
                  if (data.state) {
                    const nextState = data.state as StoreDatabase;
                    if (typeof nextState.syncVersion === 'number') {
                      lastSyncVersionRef.current = Math.max(
                        lastSyncVersionRef.current,
                        nextState.syncVersion
                      );
                    }
                    setDb(nextState);
                    broadcastStoreSync();
                  }
                  showStatusBanner('بازیابی کامل اطلاعات سایت با موفقیت انجام شد.', 'success');
                } else {
                  const errMsg = data?.error || 'بازیابی فایل بکاپ ناموفق بود.';
                  showStatusBanner(errMsg, 'error', 4500);
                  throw new Error(errMsg);
                }
              }}
            />
          )}
          </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {statusBanner && (
        <div
          role="status"
          aria-live="polite"
          data-testid="admin-action-status-box"
          className={`fixed bottom-5 left-5 z-50 max-w-md w-[calc(100vw-2rem)] rounded-2xl border-2 px-4 py-3.5 shadow-2xl flex items-start gap-3 transition-all ${
            statusBanner.type === 'error'
              ? 'bg-rose-50 border-rose-500 text-rose-950'
              : 'bg-emerald-50 border-emerald-500 text-emerald-950'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              statusBanner.type === 'error'
                ? 'bg-rose-600 text-white'
                : 'bg-emerald-600 text-white'
            }`}
          >
            {statusBanner.type === 'error' ? (
              <AlertTriangle className="w-5 h-5" />
            ) : (
              <CheckCircle2 className="w-5 h-5" />
            )}
          </div>
          <div className="flex-1 min-w-0 space-y-0.5">
            <p className="text-sm font-extrabold">{statusBanner.title}</p>
            {statusBanner.detail && (
              <p className="text-xs font-medium opacity-85 leading-relaxed">{statusBanner.detail}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            aria-label="بستن اعلان"
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
    </AdminLiveEditProvider>
  );
};
