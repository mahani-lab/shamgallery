import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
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
import { ROLE_LABELS } from '../data/adminUsers';
import { DEFAULT_SITE_CONTENT } from '../data/siteContent';
import {
  AdminPermission,
  ManagedUser,
  OrderRecord,
  SiteBackupPayload,
  StoreDatabase,
} from '../types/store';
import type { ResetStatsScope } from '../utils/adminAnalytics';
import {
  getTotalProductStock,
  hasAdminPermission,
  makeVariantKey,
  ORDER_STATUS_LABELS,
  restoreProductsStock,
  toPersianDigits,
} from '../utils/storeLogic';
import { AdminLoginView } from '../components/admin/AdminLoginView';

const CategoryManagerTab = lazy(() =>
  import('../components/admin/CategoryManagerTab').then((m) => ({ default: m.CategoryManagerTab }))
);
const CustomerManagementTab = lazy(() =>
  import('../components/admin/CustomerManagementTab').then((m) => ({ default: m.CustomerManagementTab }))
);
const CustomerRelationsTab = lazy(() =>
  import('../components/admin/CustomerRelationsTab').then((m) => ({ default: m.CustomerRelationsTab }))
);
const DashboardTab = lazy(() =>
  import('../components/admin/DashboardTab').then((m) => ({ default: m.DashboardTab }))
);
const DiscountCampaignTab = lazy(() =>
  import('../components/admin/DiscountCampaignTab').then((m) => ({ default: m.DiscountCampaignTab }))
);
const ExternalApiTab = lazy(() =>
  import('../components/admin/ExternalApiTab').then((m) => ({ default: m.ExternalApiTab }))
);
const FinanceAccountingTab = lazy(() =>
  import('../components/admin/FinanceAccountingTab').then((m) => ({ default: m.FinanceAccountingTab }))
);
const GoogleAnalyticsTab = lazy(() =>
  import('../components/admin/GoogleAnalyticsTab').then((m) => ({ default: m.GoogleAnalyticsTab }))
);
const HeaderFooterMenusTab = lazy(() =>
  import('../components/admin/HeaderFooterMenusTab').then((m) => ({ default: m.HeaderFooterMenusTab }))
);
const OrderManagementTab = lazy(() =>
  import('../components/admin/OrderManagementTab').then((m) => ({ default: m.OrderManagementTab }))
);
const PagesAndContentTab = lazy(() =>
  import('../components/admin/PagesAndContentTab').then((m) => ({ default: m.PagesAndContentTab }))
);
const PaymentGatewaysTab = lazy(() =>
  import('../components/admin/PaymentGatewaysTab').then((m) => ({ default: m.PaymentGatewaysTab }))
);
const PluginsSeoTab = lazy(() =>
  import('../components/admin/PluginsSeoTab').then((m) => ({ default: m.PluginsSeoTab }))
);
const ProductManagerTab = lazy(() =>
  import('../components/admin/ProductManagerTab').then((m) => ({ default: m.ProductManagerTab }))
);
const ReportsAnalyticsTab = lazy(() =>
  import('../components/admin/ReportsAnalyticsTab').then((m) => ({ default: m.ReportsAnalyticsTab }))
);
const SecurityMaintenanceTab = lazy(() =>
  import('../components/admin/SecurityMaintenanceTab').then((m) => ({ default: m.SecurityMaintenanceTab }))
);
const ShippingDeliveryTab = lazy(() =>
  import('../components/admin/ShippingDeliveryTab').then((m) => ({ default: m.ShippingDeliveryTab }))
);
const UsersRolesTab = lazy(() =>
  import('../components/admin/UsersRolesTab').then((m) => ({ default: m.UsersRolesTab }))
);
const VisualPageBuilderTab = lazy(() =>
  import('../components/admin/VisualPageBuilderTab').then((m) => ({ default: m.VisualPageBuilderTab }))
);

type AdminNavItem = {
  id: string;
  label: string;
  group: string;
  perm: AdminPermission;
  icon: React.ComponentType<{ className?: string }>;
};

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { id: 'dashboard', label: 'داشبورد اصلی', group: 'نمای کلی و فروش', perm: 'manage_dashboard', icon: LayoutDashboard },
  { id: 'orders', label: 'مدیریت سفارش‌ها', group: 'نمای کلی و فروش', perm: 'manage_orders', icon: ShoppingBag },
  { id: 'customers', label: 'مدیریت مشتریان', group: 'نمای کلی و فروش', perm: 'manage_customers', icon: Users },
  { id: 'reports', label: 'گزارش‌ها و تحلیل فروش', group: 'نمای کلی و فروش', perm: 'manage_reports', icon: BarChart3 },
  { id: 'analytics', label: 'Google Analytics 4', group: 'نمای کلی و فروش', perm: 'manage_analytics', icon: Activity },
  { id: 'products', label: 'مدیریت محصولات', group: 'کاتالوگ و انبار', perm: 'manage_products', icon: Package },
  { id: 'external-apis', label: 'API و محصولات خارجی', group: 'کاتالوگ و انبار', perm: 'manage_products', icon: Globe },
  { id: 'categories', label: 'دسته‌بندی‌ها', group: 'کاتالوگ و انبار', perm: 'manage_categories', icon: FolderTree },
  { id: 'discounts', label: 'تخفیف‌ها و کمپین‌ها', group: 'کاتالوگ و انبار', perm: 'manage_discounts', icon: Tag },
  { id: 'shipping', label: 'ارسال و تحویل', group: 'کاتالوگ و انبار', perm: 'manage_shipping', icon: Truck },
  { id: 'builder', label: 'تغییرات ظاهری و صفحه‌ساز', group: 'محتوا و طراحی', perm: 'edit_elementor', icon: LayoutTemplate },
  { id: 'pages', label: 'صفحات و ترجمه‌ها', group: 'محتوا و طراحی', perm: 'manage_pages', icon: FileText },
  { id: 'menus', label: 'هدر، فوتر و منوها', group: 'محتوا و طراحی', perm: 'manage_menus', icon: LayoutGrid },
  { id: 'relations', label: 'ارتباط با مشتریان', group: 'ارتباط و سئو', perm: 'manage_relations', icon: MessageSquare },
  { id: 'seo', label: 'سئو، گوگل و افزونه‌ها', group: 'ارتباط و سئو', perm: 'manage_plugins_seo', icon: SearchCheck },
  { id: 'finance', label: 'مالی و درگاه پرداخت', group: 'مالی و امنیت', perm: 'manage_finance', icon: Wallet },
  { id: 'users', label: 'کاربران، نقش‌ها و نشست', group: 'مالی و امنیت', perm: 'manage_users', icon: Shield },
  { id: 'security', label: 'امنیت، رسانه و بکاپ', group: 'مالی و امنیت', perm: 'manage_security', icon: DatabaseBackup },
];

export const AdminPortalApp: React.FC = () => {
  // Auth token stored strictly in React memory (never localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<ManagedUser | null>(null);
  const [db, setDb] = useState<StoreDatabase | null>(null);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [loadingState, setLoadingState] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const lastSyncVersionRef = useRef<number>(0);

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

  const fetchAdminState = useCallback(async (token: string, silent = false) => {
    if (!silent) {
      setLoadingState(true);
      setLoadError(null);
    }
    try {
      const res = await fetch('/api/admin/state', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        setAuthToken(null);
        setCurrentUser(null);
        setDb(null);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as StoreDatabase;
        if (typeof data.syncVersion === 'number') {
          lastSyncVersionRef.current = Math.max(lastSyncVersionRef.current, data.syncVersion);
        }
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

  useEffect(() => {
    if (!authToken) return;
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/store/stream');
      es.addEventListener('store_updated', (ev: Event) => {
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
          void fetchAdminState(authToken, true);
        };
      }
    } catch {
      // ignore
    }

    const onVisibleOrFocus = () => {
      if (document.visibilityState === 'visible') {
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
    const firstAllowed = ADMIN_NAV_ITEMS.find((i) => hasAdminPermission(user, i.perm));
    if (firstAllowed) setActiveTab(firstAllowed.id);
    await fetchAdminState(token);
  };

  const handleLogout = async () => {
    if (authToken) {
      await fetch('/api/admin/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    setAuthToken(null);
    setCurrentUser(null);
    setDb(null);
  };

  const persistAdminPatch = async (
    patch: Partial<StoreDatabase> & {
      newPasswords?: Record<string, string>;
      activitySummary?: string;
      activityCategory?: 'auth' | 'product' | 'order' | 'finance' | 'builder' | 'security' | 'system';
    }
  ) => {
    if (!authToken || !db) return;
    const prevSnapshot = db;
    // Optimistic local state update
    setDb((prev) => (prev ? { ...prev, ...patch } : prev));
    try {
      const res = await fetch('/api/admin/state', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const synced = (await res.json()) as StoreDatabase;
        if (typeof synced.syncVersion === 'number') {
          lastSyncVersionRef.current = Math.max(lastSyncVersionRef.current, synced.syncVersion);
        }
        setDb(synced);
        broadcastStoreSync();
        if (patch.activitySummary) {
          setStatusBanner(patch.activitySummary);
          setTimeout(() => setStatusBanner(null), 3500);
        }
      } else {
        setDb(prevSnapshot);
        const errJson = await res.json().catch(() => ({}));
        setStatusBanner(errJson.error || 'خطا در ثبت تغییرات روی سرور.');
        setTimeout(() => setStatusBanner(null), 4000);
      }
    } catch {
      setDb(prevSnapshot);
      setStatusBanner('خطا در همگام‌سازی با سرور.');
      setTimeout(() => setStatusBanner(null), 4000);
    }
  };

  const handleResetStats = async (scope: ResetStatsScope, label = 'آمار این بخش با موفقیت صفر شد.') => {
    if (!authToken) return;
    try {
      const res = await fetch('/api/admin/reset-stats', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ scope }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.state) {
        const nextState = data.state as StoreDatabase;
        if (typeof nextState.syncVersion === 'number') {
          lastSyncVersionRef.current = Math.max(lastSyncVersionRef.current, nextState.syncVersion);
        }
        setDb(nextState);
        broadcastStoreSync();
        setStatusBanner(label);
        setTimeout(() => setStatusBanner(null), 4000);
      } else {
        setStatusBanner(data.error || 'خطا در بازنشانی آمار.');
        setTimeout(() => setStatusBanner(null), 4000);
      }
    } catch {
      setStatusBanner('خطا در برقراری ارتباط با سرور برای بازنشانی آمار.');
      setTimeout(() => setStatusBanner(null), 4000);
    }
  };

  if (!authToken || !currentUser) {
    return <AdminLoginView onSuccess={handleLoginSuccess} />;
  }

  if (loadingState || !db) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#F6F7FB] flex items-center justify-center p-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3 max-w-md w-full">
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
            <p className="text-xs text-slate-600">در حال بارگذاری اطلاعات فروشگاه از سرور...</p>
          )}
        </div>
      </div>
    );
  }

  const currentTabMeta =
    visibleNavItems.find((i) => i.id === activeTab) || visibleNavItems[0];
  const currentTabId = currentTabMeta?.id || 'dashboard';
  const unreadAlerts = db.adminNotifications.filter((n) => !n.read);

  const groupedNav = visibleNavItems.reduce<Record<string, AdminNavItem[]>>((acc, item) => {
    if (!acc[item.group]) acc[item.group] = [];
    acc[item.group].push(item);
    return acc;
  }, {});

  return (
    <div dir="rtl" className="min-h-screen bg-[#F6F7FB] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-[#0A1830] text-white shrink-0 border-l border-slate-800">
        <div className="p-5 border-b border-white/10">
          <p className="font-editorial text-xl font-bold tracking-[0.18em] text-[#F5DFB5]">
            SHĀM GALLERY
          </p>
          <p className="text-[11px] text-slate-300 mt-0.5">پرتال مستقل مدیریت فروشگاه</p>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-5" aria-label="منوی مدیریت">
          {Object.entries(groupedNav).map(([groupName, items]) => (
            <div key={groupName} className="space-y-1">
              <p className="px-3 text-[10px] font-bold text-slate-400">{groupName}</p>
              {items.map((item) => {
                const Icon = item.icon;
                const active = currentTabId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                      active
                        ? 'bg-[#C99E67] text-[#0A1830]'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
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
            <span>خروج امن</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="منوی مدیریت">
          <aside className="w-72 max-w-[85vw] bg-[#0A1830] text-white h-full max-h-[100dvh] flex flex-col overflow-hidden border-l border-[#C99E67]/30 shadow-2xl">
            <div className="flex items-center justify-between px-4 py-4 border-b border-white/10 shrink-0">
              <span className="font-editorial text-lg font-bold text-[#F5DFB5]">SHĀM ADMIN</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="بستن منو"
                className="p-1.5 rounded-lg bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-1.5">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                      currentTabId === item.id ? 'bg-[#C99E67] text-[#0A1830]' : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full mt-3 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                خروج از پنل مدیریت
              </button>
            </div>
            <div className="p-3.5 border-t border-white/10 bg-[#071226]/90 shrink-0">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    window.location.assign('/account');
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
                    window.location.assign('/wishlist');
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
                    window.location.assign('/cart');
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
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 sticky top-0 z-30">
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
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {currentTabMeta?.label || 'پنل مدیریت'}
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                دامنه مدیریت مجزا · {currentUser.fullName} ({ROLE_LABELS[currentUser.role]})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {statusBanner && (
              <span className="inline-block max-w-[160px] sm:max-w-xs truncate text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 sm:px-3 py-1 rounded-lg">
                {statusBanner}
              </span>
            )}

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
                    <span className="font-extrabold">اعلان‌ها و هشدارها</span>
                    <button
                      type="button"
                      onClick={() => {
                        persistAdminPatch({
                          adminNotifications: db.adminNotifications.map((n) => ({
                            ...n,
                            read: true,
                          })),
                        });
                        setAlertsOpen(false);
                      }}
                      className="text-[11px] font-bold text-[#A87D47] cursor-pointer"
                    >
                      خوانده شد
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
              href="/"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800"
            >
              <span>مشاهده فروشگاه</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <Suspense
            fallback={
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs font-semibold text-slate-600">
                در حال بارگذاری بخش...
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
              onResetStats={() =>
                handleResetStats('dashboard', 'آمار داشبورد و داده‌های فروش صفر شد.')
              }
            />
          )}

          {currentTabId === 'orders' && (
            <OrderManagementTab
              orders={db.orders}
              onUpdateOrder={(updated, restoreStock) => {
                const nextOrders = db.orders.map((o) =>
                  o.id === updated.id ? updated : o
                );
                const nextProducts = restoreStock
                  ? restoreProductsStock(db.products, updated.items)
                  : db.products;
                persistAdminPatch({
                  orders: nextOrders,
                  products: nextProducts,
                  activitySummary: `به‌روزرسانی سفارش #${updated.id} (${updated.statusLabel})`,
                  activityCategory: 'order',
                });
              }}
              onResetStats={() =>
                handleResetStats('orders', 'فهرست سفارش‌های تستی و آمار فروش صفر شد.')
              }
            />
          )}

          {currentTabId === 'customers' && (
            <CustomerManagementTab
              users={db.managedUsers}
              orders={db.orders}
              addresses={db.addresses}
              onUpdateCustomer={(updated) =>
                persistAdminPatch({
                  managedUsers: db.managedUsers.map((u) =>
                    u.id === updated.id ? updated : u
                  ),
                  activitySummary: `ویرایش پروفایل مشتری ${updated.fullName}`,
                  activityCategory: 'system',
                })
              }
              onResetStats={() =>
                handleResetStats('customers_stats', 'آمار خرید و امتیازهای وفاداری مشتریان صفر شد.')
              }
            />
          )}

          {currentTabId === 'products' && (
            <ProductManagerTab
              products={db.products}
              categories={db.categories}
              actorName={currentUser.fullName}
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
                persistAdminPatch({
                  products: [created, ...db.products],
                  activitySummary: `افزودن محصول جدید «${created.name}»`,
                  activityCategory: 'product',
                });
              }}
              onUpdateProduct={(updated) =>
                persistAdminPatch({
                  products: db.products.map((p) => (p.id === updated.id ? updated : p)),
                  activitySummary: `ویرایش محصول «${updated.name}»`,
                  activityCategory: 'product',
                })
              }
              onDeleteProduct={(id) =>
                persistAdminPatch({
                  products: db.products.filter((p) => p.id !== id),
                  activitySummary: `حذف محصول ${id}`,
                  activityCategory: 'product',
                })
              }
              onToggleProductStock={(id) =>
                persistAdminPatch({
                  products: db.products.map((p) => {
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
                })
              }
              onBulkUpdateProducts={(updatedProducts, summary) =>
                persistAdminPatch({
                  products: updatedProducts,
                  activitySummary: summary,
                  activityCategory: 'product',
                })
              }
              onResetStats={() =>
                handleResetStats('products_stats', 'آمار فروش، بازدید و نظرات محصولات صفر شد.')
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
                if (bannerMsg) {
                  setStatusBanner(bannerMsg);
                  setTimeout(() => setStatusBanner(null), 4000);
                }
              }}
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
              categories={db.categories}
              onSaveCategories={(categories, summary) =>
                persistAdminPatch({
                  categories,
                  activitySummary: summary,
                  activityCategory: 'product',
                })
              }
            />
          )}

          {currentTabId === 'discounts' && (
            <DiscountCampaignTab
              coupons={db.coupons}
              giftCards={db.giftCards}
              products={db.products}
              users={db.managedUsers}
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
              onResetStats={() =>
                handleResetStats('discounts_stats', 'آمار استفاده از کدهای تخفیف و کارت هدیه صفر شد.')
              }
            />
          )}

          {currentTabId === 'reports' && (
            <ReportsAnalyticsTab
              orders={db.orders}
              products={db.products}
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
              onResetStats={() =>
                handleResetStats('reports', 'آمار گزارش‌های فروش، هزینه‌ها و تحلیل عملکرد صفر شد.')
              }
            />
          )}

          {currentTabId === 'analytics' && (
            <GoogleAnalyticsTab
              authToken={authToken}
              initialConfig={db.ga4Config}
              onConfigUpdated={(ga4Config) =>
                setDb((prev) => (prev ? { ...prev, ga4Config } : prev))
              }
              onResetStats={() =>
                handleResetStats('analytics', 'آمار بازدیدها و رویدادهای آنالیتیکس صفر شد.')
              }
            />
          )}

          {currentTabId === 'builder' && (
            <VisualPageBuilderTab
              appearance={db.appearance}
              content={db.content}
              products={db.products}
              actorName={currentUser.fullName}
              onSaveBuilderState={(appearance, summary) =>
                persistAdminPatch({
                  appearance,
                  activitySummary: summary,
                  activityCategory: 'builder',
                })
              }
              onSaveContentKey={(key, val) =>
                persistAdminPatch({
                  content: { ...db.content, [key]: val },
                })
              }
              onResetContent={() =>
                persistAdminPatch({
                  content: DEFAULT_SITE_CONTENT,
                  activitySummary: 'بازگردانی متون سایت به حالت پیش‌فرض',
                  activityCategory: 'builder',
                })
              }
            />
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

          {currentTabId === 'menus' && (
            <HeaderFooterMenusTab
              menus={db.menus}
              content={db.content}
              appearance={db.appearance}
              onSaveMenus={(menus, summary) =>
                persistAdminPatch({
                  menus,
                  activitySummary: summary,
                  activityCategory: 'builder',
                })
              }
              onSaveContentBatch={(updates, summary) =>
                persistAdminPatch({
                  content: { ...db.content, ...updates },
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
            />
          )}

          {currentTabId === 'shipping' && (
            <ShippingDeliveryTab
              shippingMethods={db.shippingMethods}
              orders={db.orders}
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
                persistAdminPatch({
                  orders: db.orders.map((o) => (o.id === order.id ? updated : o)),
                  activitySummary: `ثبت کد رهگیری پستی برای سفارش #${order.id}`,
                  activityCategory: 'order',
                });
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
              onResetStats={() =>
                handleResetStats('relations', 'تیکت‌ها، پیام‌ها، خبرنامه و دیدگاه‌های تستی صفر شد.')
              }
            />
          )}

          {currentTabId === 'seo' && (
            <PluginsSeoTab
              plugins={db.wpPlugins}
              seo={db.seoSettings}
              products={db.products}
              activeGatewaysCount={db.paymentGateways.filter((g) => g.enabled).length}
              onTogglePlugin={(id) =>
                persistAdminPatch({
                  wpPlugins: db.wpPlugins.map((p) =>
                    p.id === id ? { ...p, active: !p.active } : p
                  ),
                  activitySummary: 'تغییر وضعیت افزونه وردپرس',
                  activityCategory: 'system',
                })
              }
              onAddPlugin={(plg) =>
                persistAdminPatch({
                  wpPlugins: [{ ...plg, id: `plg-${Date.now()}` }, ...db.wpPlugins],
                  activitySummary: `نصب افزونه «${plg.name}»`,
                  activityCategory: 'system',
                })
              }
              onDeletePlugin={(id) =>
                persistAdminPatch({
                  wpPlugins: db.wpPlugins.filter((p) => p.id !== id),
                  activitySummary: 'حذف افزونه',
                  activityCategory: 'system',
                })
              }
              onUpdateSeo={(seoSettings) =>
                persistAdminPatch({
                  seoSettings,
                  activitySummary: 'به‌روزرسانی تنظیمات سئو گوگل',
                  activityCategory: 'system',
                })
              }
              onUpdateProductImageAlt={(productId, alt) =>
                persistAdminPatch({
                  products: db.products.map((p) =>
                    p.id === productId ? { ...p, imageAlt: alt } : p
                  ),
                })
              }
              onResetStats={() =>
                handleResetStats('seo_hits', 'آمار بازدید ریدایرکت‌ها و داده‌های تستی سئو صفر شد.')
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
                  onSaveExpenses={(expenses, summary) =>
                    persistAdminPatch({
                      expenses,
                      activitySummary: summary,
                      activityCategory: 'finance',
                    })
                  }
                  onRecordRefund={(ord) => {
                    const updated: OrderRecord = {
                      ...ord,
                      status: 'returned',
                      statusLabel: ORDER_STATUS_LABELS.returned,
                      paymentStatus: 'refunded',
                      refundAmount: ord.total,
                    };
                    persistAdminPatch({
                      orders: db.orders.map((o) => (o.id === ord.id ? updated : o)),
                      products: restoreProductsStock(db.products, ord.items),
                      activitySummary: `ثبت استرداد وجه سفارش #${ord.id}`,
                      activityCategory: 'finance',
                    });
                  }}
                  onResetStats={() =>
                    handleResetStats('finance', 'آمار مالی، تراکنش‌ها و هزینه‌های تستی صفر شد.')
                  }
                />
              )}
              {hasAdminPermission(currentUser, 'manage_gateways') && (
                <PaymentGatewaysTab
                  gateways={db.paymentGateways}
                  onToggleGateway={(id) =>
                    persistAdminPatch({
                      paymentGateways: db.paymentGateways.map((g) =>
                        g.id === id ? { ...g, enabled: !g.enabled } : g
                      ),
                      activitySummary: 'تغییر وضعیت درگاه پرداخت',
                      activityCategory: 'finance',
                    })
                  }
                  onUpdateGateway={(gw) =>
                    persistAdminPatch({
                      paymentGateways: db.paymentGateways.map((g) =>
                        g.id === gw.id ? gw : g
                      ),
                      activitySummary: `ویرایش درگاه ${gw.name}`,
                      activityCategory: 'finance',
                    })
                  }
                  onAddGateway={(gw) =>
                    persistAdminPatch({
                      paymentGateways: [
                        ...db.paymentGateways,
                        { ...gw, id: `gw-${Date.now()}` },
                      ],
                      activitySummary: `افزودن درگاه ${gw.name}`,
                      activityCategory: 'finance',
                    })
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
              onSaveUsers={(managedUsers, newPasswords, summary) =>
                persistAdminPatch({
                  managedUsers,
                  newPasswords,
                  activitySummary: summary,
                  activityCategory: 'security',
                })
              }
              onResetStats={() =>
                handleResetStats('logs', 'گزارش‌های تستی فعالیت‌ها و هشدارهای امنیتی صفر شد.')
              }
            />
          )}

          {currentTabId === 'security' && (
            <SecurityMaintenanceTab
              securitySettings={db.securitySettings}
              mediaLibrary={db.mediaLibrary}
              abandonedCarts={db.abandonedCarts}
              scheduledBanners={db.scheduledBanners}
              adminNotifications={db.adminNotifications}
              backupData={{
                products: db.products,
                orders: db.orders,
                tickets: db.tickets,
                managedUsers: db.managedUsers,
                addresses: db.addresses,
                userProfile: db.userProfile,
                paymentGateways: db.paymentGateways,
                wpPlugins: db.wpPlugins,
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
                menus: db.menus,
                contactMessages: db.contactMessages,
                newsletterSubscribers: db.newsletterSubscribers,
                expenses: db.expenses,
                mediaLibrary: db.mediaLibrary,
                scheduledBanners: db.scheduledBanners,
                securitySettings: db.securitySettings,
                externalApiSources: db.externalApiSources,
                activeLocale: db.activeLocale,
                enTranslations: db.enTranslations,
              }}
              onSaveSecurity={(securitySettings, summary) =>
                persistAdminPatch({
                  securitySettings,
                  activitySummary: summary,
                  activityCategory: 'security',
                })
              }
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
              onSaveScheduledBanners={(scheduledBanners, summary) =>
                persistAdminPatch({
                  scheduledBanners,
                  activitySummary: summary,
                  activityCategory: 'builder',
                })
              }
              onClearNotification={(id) =>
                persistAdminPatch({
                  adminNotifications: db.adminNotifications.filter((n) => n.id !== id),
                })
              }
              onResetSectionStats={() =>
                handleResetStats('logs', 'هشدارها، سبدهای رهاشده و لاگ‌های امنیتی صفر شد.')
              }
              onResetAllSiteStats={() =>
                handleResetStats('all', 'کل آمار و داده‌های تستی سایت با موفقیت صفر شد.')
              }
              onRestoreBackup={async (payload: SiteBackupPayload) => {
                const res = await fetch('/api/admin/restore', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${authToken}`,
                  },
                  body: JSON.stringify(payload),
                });
                if (res.ok) {
                  const data = await res.json();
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
                  setStatusBanner('بازیابی کامل اطلاعات سایت با موفقیت انجام شد.');
                }
              }}
            />
          )}
          </Suspense>
        </main>
      </div>
    </div>
  );
};
