import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Copy,
  Gift,
  Headphones,
  Heart,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Send,
  Settings,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { HERO_MEDIA } from '../data/products';
import type {
  CategoryKey,
  DiscountCoupon,
  EditableContentMap,
  LoginMethod,
  LoyaltyRewardTier,
  ManagedUser,
  OrderRecord,
  PageId,
  Product,
  RmaRequest,
  RmaRequestType,
  SiteAppearanceConfig,
  SupportTicket,
  TicketSubject,
  UserAddress,
  UserProfile,
} from '../types/store';
import { formatIsoToJalali } from '../utils/jalali';
import {
  DEFAULT_LOYALTY_TOMAN_PER_POINT,
  filterCustomerVisibleCoupons,
  formatToman,
  getActiveLoyaltyRewardTiers,
  getActiveProductColors,
  getActiveProductSizes,
  isElementHidden,
  isOrderEligibleForRma,
  isProductAvailable,
  LOYALTY_REWARD_TIERS,
  partitionAndSortTicketsByDate,
  resolveOrderLifecycleStage,
  resolveRmaLifecycleStage,
  RMA_STATUS_LABELS,
  RMA_TYPE_LABELS,
  toPersianDigits,
} from '../utils/storeLogic';
import { AccountAuthView, type OtpAuthSuccessPayload } from '../components/AccountAuthView';
import { BrandLogo } from '../components/BrandLogo';
import { EditableText } from '../components/EditableText';
import { HeroWaveHeader } from '../components/HeroWaveHeader';
import { ProductImage } from '../components/ProductMedia';

export type AccountTab =
  | 'dashboard'
  | 'orders'
  | 'rma'
  | 'wishlist'
  | 'addresses'
  | 'profile'
  | 'faq'
  | 'support';

interface AccountPageProps {
  currentUser: ManagedUser | null;
  profile: UserProfile;
  orders: OrderRecord[];
  tickets: SupportTicket[];
  rmaRequests?: RmaRequest[];
  customerToken?: string | null;
  addresses: UserAddress[];
  wishlistIds: string[];
  products: Product[];
  coupons?: DiscountCoupon[];
  loyaltyTomanPerPoint?: number;
  loyaltyRewardTiers?: LoyaltyRewardTier[];
  pendingCheckoutRedirect?: boolean;
  initialTab?: AccountTab;
  content: EditableContentMap;
  appearance?: SiteAppearanceConfig;
  editMode?: boolean;
  onSaveContent?: (key: string, value: string) => void;
  onToggleHideElement?: (elementId: string, hide: boolean) => void;
  onSelectSection?: (sectionId: string) => void;
  onNavigate: (
    page: PageId,
    options?: { category?: CategoryKey | 'all'; productId?: string; accountTab?: AccountTab }
  ) => void;
  onAuthenticate: (data: {
    identifier: string;
    password: string;
    method: LoginMethod;
  }) => Promise<{ ok: boolean; error?: string }>;
  onOtpAuthenticated?: (payload: OtpAuthSuccessPayload) => void;
  onLogout: () => void;
  onRegisterCustomer: (data: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onCreateTicket: (data: {
    subject: TicketSubject;
    orderTrackingCode?: string;
    message: string;
  }) => Promise<SupportTicket | null> | SupportTicket;
  onReplyTicket: (ticketId: string, text: string) => void;
  onCloseTicket: (ticketId: string) => void;
  onRedeemLoyaltyTier?: (
    tierId: string
  ) => Promise<{ ok: boolean; error?: string; coupon?: DiscountCoupon }>;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product) => void;
  onUpdateProfile: (next: UserProfile) => void;
  onAddAddress: (addr: Omit<UserAddress, 'id'>) => void;
  onDeleteAddress: (id: string) => void;
  onRmaCreated?: (rma: RmaRequest) => void;
}

const FAQS = [
  {
    q: 'مدت زمان ارسال سفارش‌ها چقدر است؟',
    a: 'سفارش‌های شهر تهران ظرف ۲۴ تا ۴۸ ساعت کاری و سفارش‌های سایر شهرها بین ۲ تا ۴ روز کاری با بسته‌بندی ویژه شَـم گالری ارسال می‌شوند.',
  },
  {
    q: 'شرایط تعویض سایز یا مرجوعی کالا چیست؟',
    a: 'تا ۷ روز پس از تحویل سفارش می‌توانید بدون محدودیت و در صورت حفظ تگ اصلی کالا، درخواست تعویض سایز یا بازگشت وجه ثبت کنید.',
  },
  {
    q: 'چگونه امتیاز باشگاه مشتریان را به کد تخفیف تبدیل کنم؟',
    a: 'به ازای خریدهای پرداخت‌شده امتیاز باشگاه مشتریان دریافت می‌کنید و از بخش «اطلاعات حساب ← باشگاه مشتریان و کدهای تخفیف» می‌توانید امتیاز خود را به کد تخفیف اختصاصی تبدیل و در سبد خرید استفاده کنید.',
  },
];

const TICKET_SUBJECTS: TicketSubject[] = [
  'پیگیری سفارش و ارسال',
  'تعویض یا مرجوعی کالا',
  'مشکل پرداخت و درگاه',
  'مشاوره سایز و استایل',
  'سایر موارد',
];

export const AccountPage: React.FC<AccountPageProps> = ({
  currentUser,
  profile,
  orders,
  tickets,
  rmaRequests = [],
  customerToken,
  addresses,
  wishlistIds,
  products,
  coupons = [],
  loyaltyTomanPerPoint = DEFAULT_LOYALTY_TOMAN_PER_POINT,
  loyaltyRewardTiers = LOYALTY_REWARD_TIERS,
  pendingCheckoutRedirect = false,
  initialTab = 'dashboard',
  content,
  appearance,
  editMode = false,
  onSaveContent,
  onToggleHideElement,
  onSelectSection,
  onNavigate,
  onAuthenticate,
  onOtpAuthenticated,
  onLogout,
  onRegisterCustomer,
  onCreateTicket,
  onReplyTicket,
  onCloseTicket,
  onRedeemLoyaltyTier,
  onToggleWishlist,
  onAddToCart,
  onUpdateProfile: _onUpdateProfile,
  onAddAddress,
  onDeleteAddress,
  onRmaCreated,
}) => {
  const [activeTab, setActiveTab] = useState<AccountTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    if (!selectedOrder) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedOrder(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedOrder]);
  const [supportSubTab, setSupportSubTab] = useState<'all' | 'new' | 'active' | 'archive'>('all');
  const [ticketSubject, setTicketSubject] = useState<TicketSubject>('پیگیری سفارش و ارسال');
  const [ticketTrackingCode, setTicketTrackingCode] = useState('');
  const [ticketBody, setTicketBody] = useState('');
  const [ticketFormError, setTicketFormError] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [profileForm, setProfileForm] = useState(profile);
  const [redeemingTierId, setRedeemingTierId] = useState<string | null>(null);
  const [redeemFeedback, setRedeemFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    code?: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Return & Size Exchange (RMA) Modal State
  const [rmaModalOrder, setRmaModalOrder] = useState<OrderRecord | null>(null);
  const [rmaItemIdx, setRmaItemIdx] = useState<number>(0);
  const [rmaType, setRmaType] = useState<RmaRequestType>('exchange');
  const [rmaDesiredSize, setRmaDesiredSize] = useState('');
  const [rmaDesiredColor, setRmaDesiredColor] = useState('');
  const [rmaReason, setRmaReason] = useState('عدم تناسب سایز انتخاب‌شده');
  const [rmaNote, setRmaNote] = useState('');
  const [rmaImageUrl, setRmaImageUrl] = useState('');
  const [rmaUploading, setRmaUploading] = useState(false);
  const [rmaSubmitting, setRmaSubmitting] = useState(false);
  const [rmaError, setRmaError] = useState<string | null>(null);

  const ticketPartitions = useMemo(() => partitionAndSortTicketsByDate(tickets), [tickets]);

  useEffect(() => {
    setProfileForm(profile);
  }, [profile]);

  const usableCoupons = useMemo(
    () =>
      filterCustomerVisibleCoupons(
        coupons,
        {
          email: currentUser?.email || profile.email,
          phone: currentUser?.phone || profile.phone,
        },
        orders.length
      ),
    [coupons, currentUser?.email, currentUser?.phone, profile.email, profile.phone, orders.length]
  );

  const activeLoyaltyTiers = useMemo(
    () => getActiveLoyaltyRewardTiers(loyaltyRewardTiers),
    [loyaltyRewardTiers]
  );

  const [newAddress, setNewAddress] = useState({
    title: '',
    recipient: profile.name,
    phone: profile.phone,
    province: 'تهران',
    city: 'تهران',
    fullAddress: '',
    isDefault: false,
  });

  useEffect(() => {
    setNewAddress((prev) => ({
      ...prev,
      recipient: currentUser?.fullName || profile.name,
      phone: currentUser?.phone || profile.phone,
    }));
  }, [currentUser?.fullName, currentUser?.phone, profile.name, profile.phone]);

  if (!currentUser) {
    return (
      <AccountAuthView
        pendingCheckoutRedirect={pendingCheckoutRedirect}
        content={content}
        appearance={appearance}
        editMode={editMode}
        onSaveContent={onSaveContent}
        onToggleHideElement={onToggleHideElement}
        onSelectSection={onSelectSection}
        onAuthenticate={onAuthenticate}
        onOtpAuthenticated={onOtpAuthenticated}
        onRegisterCustomer={onRegisterCustomer}
      />
    );
  }

  const wishlistProducts = products.filter(
    (p) => wishlistIds.includes(p.id) && p.publishStatus !== 'draft'
  );
  const latestOrder = orders[0];
  const openTicketsCount = tickets.filter((t) => t.status !== 'closed').length;

  const sidebarItems: Array<{
    id: AccountTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badgeCount?: number;
  }> = [
    { id: 'dashboard', label: 'داشبورد', icon: Home },
    { id: 'orders', label: 'سفارش‌های من', icon: ShoppingBag },
    {
      id: 'rma',
      label: 'مرجوعی و تعویض سایز',
      icon: RotateCcw,
      badgeCount: rmaRequests.length > 0 ? rmaRequests.length : undefined,
    },
    { id: 'wishlist', label: 'علاقه‌مندی‌ها', icon: Heart },
    { id: 'addresses', label: 'آدرس‌های من', icon: MapPin },
    { id: 'profile', label: 'اطلاعات حساب', icon: Settings },
    { id: 'faq', label: 'سوالات متداول', icon: HelpCircle },
    { id: 'support', label: 'ثبت تیکت پشتیبانی', icon: Headphones },
  ];

  const currentLoyaltyPoints = currentUser.loyaltyPoints ?? profile.loyaltyPoints ?? 0;

  const handleCopyCouponCode = (code: string) => {
    try {
      void navigator.clipboard?.writeText(code);
    } catch {
      // ignore clipboard errors
    }
    setCopiedCode(code);
    window.setTimeout(() => {
      setCopiedCode((curr) => (curr === code ? null : curr));
    }, 2200);
  };

  const handleRedeemTierClick = async (tierId: string) => {
    if (!onRedeemLoyaltyTier) return;
    setRedeemingTierId(tierId);
    setRedeemFeedback(null);
    try {
      const res = await onRedeemLoyaltyTier(tierId);
      if (res.ok) {
        setRedeemFeedback({
          type: 'success',
          text: res.coupon?.code
            ? `کد تخفیف اختصاصی شما صادر شد: ${res.coupon.code}`
            : 'امتیاز شما با موفقیت به کد تخفیف تبدیل شد.',
          code: res.coupon?.code,
        });
      } else {
        setRedeemFeedback({
          type: 'error',
          text: res.error || 'تبدیل امتیاز انجام نشد.',
        });
      }
    } finally {
      setRedeemingTierId(null);
    }
  };

  const handleOpenSupportForOrder = (trackingCode: string) => {
    setSelectedOrder(null);
    setTicketSubject('پیگیری سفارش و ارسال');
    setTicketTrackingCode(trackingCode);
    setActiveTab('support');
    onNavigate('account', { accountTab: 'support' });
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ticketBody.trim().length < 5) {
      setTicketFormError('لطفاً شرح درخواست یا مشکل خود را حداقل در چند کلمه بنویسید.');
      return;
    }
    setTicketFormError(null);
    await onCreateTicket({
      subject: ticketSubject,
      orderTrackingCode: ticketTrackingCode.trim() || undefined,
      message: ticketBody.trim(),
    });
    setTicketBody('');
    setTicketTrackingCode('');
  };

  const openRmaModalForOrder = (ord: OrderRecord) => {
    const firstItem = ord.items?.[0];
    const prod = firstItem ? products.find((p) => p.id === firstItem.productId) : undefined;
    const altSizes = prod ? getActiveProductSizes(prod).filter((s) => s !== firstItem?.size) : [];
    setRmaModalOrder(ord);
    setRmaItemIdx(0);
    setRmaType('exchange');
    setRmaDesiredSize(altSizes[0] || firstItem?.size || '');
    setRmaDesiredColor(firstItem?.colorLabel || '');
    setRmaReason('عدم تناسب سایز انتخاب‌شده');
    setRmaNote('');
    setRmaImageUrl('');
    setRmaError(null);
  };

  const handleRmaPhotoUpload = async (file: File) => {
    setRmaUploading(true);
    setRmaError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': file.type || 'image/jpeg',
        'x-file-name': encodeURIComponent(file.name || 'rma-item.jpg'),
        ...(customerToken && customerToken !== 'cookie-session'
          ? { Authorization: `Bearer ${customerToken}` }
          : {}),
      };
      const res = await fetch('/api/store/rma/upload', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: file,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) {
        setRmaError(json.error || 'آپلود تصویر کالا ناموفق بود.');
        return;
      }
      setRmaImageUrl(String(json.url));
    } catch {
      setRmaError('خطا در ارتباط با سرور هنگام آپلود تصویر.');
    } finally {
      setRmaUploading(false);
    }
  };

  const handleSubmitRmaRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rmaModalOrder) return;
    const selectedItem = rmaModalOrder.items?.[rmaItemIdx] || rmaModalOrder.items?.[0];
    if (!selectedItem) {
      setRmaError('لطفاً کالای موردنظر از این سفارش را انتخاب کنید.');
      return;
    }
    setRmaSubmitting(true);
    setRmaError(null);
    try {
      const res = await fetch('/api/store/rma', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(customerToken && customerToken !== 'cookie-session'
            ? { Authorization: `Bearer ${customerToken}` }
            : {}),
        },
        body: JSON.stringify({
          orderId: rmaModalOrder.id,
          productId: selectedItem.productId,
          currentSize: selectedItem.size,
          requestType: rmaType,
          desiredSize: rmaType === 'exchange' ? rmaDesiredSize : undefined,
          desiredColorLabel: rmaType === 'exchange' ? rmaDesiredColor : undefined,
          reason: rmaReason,
          customerNote: rmaNote,
          imageUrl: rmaImageUrl || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.rmaRequest) {
        setRmaError(json.error || 'ثبت درخواست مرجوعی یا تعویض سایز ناموفق بود.');
        return;
      }
      onRmaCreated?.(json.rmaRequest as RmaRequest);
      setRmaModalOrder(null);
      setActiveTab('rma');
      onNavigate('account', { accountTab: 'rma' });
    } catch {
      setRmaError('خطا در برقراری ارتباط با سرور فروشگاه.');
    } finally {
      setRmaSubmitting(false);
    }
  };

  return (
    <div>
      <HeroWaveHeader
        title={content['account.title']}
        subtitle={content['account.subtitle']}
        titleContentKey="account.title"
        subtitleContentKey="account.subtitle"
        appearance={appearance}
        sectionId="customer-account"
        editMode={editMode}
        onSaveContent={onSaveContent || (() => {})}
        onToggleHideElement={onToggleHideElement}
        onSelectSection={onSelectSection}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Right Account Navigation Sidebar */}
          <aside className="lg:col-span-3 space-y-5">
            <div className="silk-card rounded-3xl p-5 space-y-4">
              <div className="flex items-center gap-3 pb-4 border-b border-[#C99E67]/20">
                <div className="w-12 h-12 rounded-full bg-[#142542] text-[#F5DFB5] flex items-center justify-center shrink-0">
                  <User className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="text-base font-bold text-[#142542] truncate">{currentUser.fullName}</p>
                  <p className="text-xs text-[#64748B] truncate">{currentUser.email || currentUser.phone}</p>
                  {(!isElementHidden(appearance, 'el:account.welcomeBadge') || editMode) && (
                    <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#F3EBD9] text-[#8E6530] text-[10px] font-bold">
                      <EditableText
                        contentKey="account.welcomeBadge"
                        value={content['account.welcomeBadge'] || 'عضو باشگاه مشتریان'}
                        editMode={editMode}
                        onSave={onSaveContent || (() => {})}
                        elementId="el:account.welcomeBadge"
                        hidden={isElementHidden(appearance, 'el:account.welcomeBadge')}
                        onToggleHide={onToggleHideElement}
                      />
                    </span>
                  )}
                </div>
              </div>

              <nav className="space-y-1">
                {sidebarItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        onNavigate('account', { accountTab: item.id });
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#E8D2B0]/55 text-[#142542] font-bold'
                          : 'text-[#334155] hover:bg-[#F3EBD9]/60'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 text-[#A87D47]" />
                        <span>{item.label}</span>
                        {item.badgeCount !== undefined && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#0A1830] text-[#F5DFB5] text-[10px] font-bold tabular-nums">
                            {toPersianDigits(item.badgeCount)}
                          </span>
                        )}
                      </span>
                      <ChevronLeft className="w-4 h-4 opacity-60" />
                    </button>
                  );
                })}
              </nav>

              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-sm font-bold text-rose-700 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <EditableText
                  contentKey="account.logoutBtn"
                  value={content['account.logoutBtn'] || 'خروج از حساب کاربری'}
                  editMode={editMode}
                  onSave={onSaveContent || (() => {})}
                  elementId="el:account.logoutBtn"
                  hidden={isElementHidden(appearance, 'el:account.logoutBtn')}
                  onToggleHide={onToggleHideElement}
                />
              </button>
            </div>

            {(!isElementHidden(appearance, 'el:account.brandCard') || editMode) && (
              <div
                className={`relative rounded-3xl overflow-hidden bg-[#0A1830] p-6 text-center border border-[#C99E67]/30 shadow-xl ${
                  isElementHidden(appearance, 'el:account.brandCard') ? 'opacity-45' : ''
                }`}
              >
                {editMode && onToggleHideElement && (
                  <button
                    type="button"
                    onClick={() =>
                      onToggleHideElement(
                        'el:account.brandCard',
                        !isElementHidden(appearance, 'el:account.brandCard')
                      )
                    }
                    className="absolute top-2.5 left-2.5 z-20 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shadow cursor-pointer"
                  >
                    {isElementHidden(appearance, 'el:account.brandCard')
                      ? 'بازگردانی کارت'
                      : 'حذف کارت برند'}
                  </button>
                )}
                <img
                  src={HERO_MEDIA.moonBlossoms}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover opacity-45"
                />
                <div className="relative z-10 flex flex-col items-center gap-2">
                  <BrandLogo
                    title={content['brand.title']}
                    subtitle={content['brand.subtitle']}
                    size="header"
                  />
                  <p className="font-editorial italic text-sm text-[#F5DFB5]/90">More than Fashion</p>
                </div>
              </div>
            )}
          </aside>

          {/* Main Customer Area */}
          <div className="lg:col-span-9 space-y-6">
            {activeTab === 'dashboard' && (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('orders');
                      onNavigate('account', { accountTab: 'orders' });
                    }}
                    className="silk-card rounded-3xl p-5 text-center space-y-2 hover:-translate-y-0.5 transition-all cursor-pointer"
                  >
                    <ShoppingBag className="w-6 h-6 mx-auto text-[#142542]" />
                    <p className="text-2xl font-extrabold text-[#142542] tabular-nums">
                      {toPersianDigits(orders.length)}
                    </p>
                    <p className="text-sm font-bold text-[#142542]">سفارش ثبت شده</p>
                    <p className="text-xs text-[#A87D47] flex items-center justify-center gap-1">
                      <span>مشاهده جزئیات</span>
                      <ChevronLeft className="w-3 h-3" />
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('wishlist');
                      onNavigate('account', { accountTab: 'wishlist' });
                    }}
                    className="silk-card rounded-3xl p-5 text-center space-y-2 hover:-translate-y-0.5 transition-all cursor-pointer"
                  >
                    <Heart className="w-6 h-6 mx-auto text-[#142542]" />
                    <p className="text-2xl font-extrabold text-[#142542] tabular-nums">
                      {toPersianDigits(wishlistIds.length)}
                    </p>
                    <p className="text-sm font-bold text-[#142542]">محصول مورد علاقه</p>
                    <p className="text-xs text-[#A87D47] flex items-center justify-center gap-1">
                      <span>مشاهده لیست</span>
                      <ChevronLeft className="w-3 h-3" />
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('profile');
                      onNavigate('account', { accountTab: 'profile' });
                    }}
                    className="silk-card rounded-3xl p-5 text-center space-y-2 hover:-translate-y-0.5 transition-all cursor-pointer"
                  >
                    <Wallet className="w-6 h-6 mx-auto text-[#142542]" />
                    <p className="text-xl font-extrabold text-[#142542] tabular-nums">
                      {toPersianDigits(currentLoyaltyPoints.toLocaleString('en-US'))} امتیاز
                    </p>
                    <p className="text-sm font-bold text-[#142542]">باشگاه مشتریان</p>
                    <p className="text-xs text-[#A87D47] flex items-center justify-center gap-1">
                      <span>تبدیل امتیاز به تخفیف</span>
                      <ChevronLeft className="w-3 h-3" />
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('profile');
                      onNavigate('account', { accountTab: 'profile' });
                    }}
                    className="silk-card rounded-3xl p-5 text-center space-y-2 hover:-translate-y-0.5 transition-all cursor-pointer"
                  >
                    <Gift className="w-6 h-6 mx-auto text-[#142542]" />
                    <p className="text-2xl font-extrabold text-[#142542] tabular-nums">
                      {toPersianDigits(usableCoupons.length)} کد تخفیف
                    </p>
                    <p className="text-xs text-[#526583] truncate" dir="ltr">
                      {usableCoupons.slice(0, 2).map((c) => c.code).join(' · ') || 'بدون کد فعال'}
                    </p>
                    <p className="text-xs text-[#A87D47] flex items-center justify-center gap-1">
                      <span>مشاهده لیست کدها</span>
                      <ChevronLeft className="w-3 h-3" />
                    </p>
                  </button>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                  <div className="xl:col-span-8 silk-card rounded-3xl p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-bold text-[#142542]">آخرین سفارش‌ها</h2>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('orders');
                          onNavigate('account', { accountTab: 'orders' });
                        }}
                        className="text-xs font-semibold text-[#A87D47] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>مشاهده همه سفارش‌ها</span>
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {latestOrder ? (
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-5 p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/20">
                        <div className="w-28 h-28 rounded-2xl overflow-hidden shrink-0">
                          <ProductImage
                            product={{
                              name: latestOrder.items[0]?.name || 'محصول',
                              image: latestOrder.items[0]?.image,
                              artworkVariant: latestOrder.items[0]?.artworkVariant,
                            }}
                          />
                        </div>
                        <div className="flex-1 space-y-1.5 text-right w-full">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm text-[#334155]">
                              شماره سفارش: <strong className="text-[#142542]">#{latestOrder.id}</strong>
                            </p>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#142542] text-[#F5DFB5] text-[11px] font-mono font-bold">
                              کد پیگیری: {latestOrder.trackingCode}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-[#334155]">
                            تاریخ: <strong className="text-[#142542]">{latestOrder.date}</strong> · روش پرداخت:{' '}
                            <strong className="text-[#142542]">{latestOrder.paymentMethod}</strong>
                          </p>
                          <p className="text-sm text-[#334155] tabular-nums">
                            مبلغ کل:{' '}
                            <strong className="text-[#142542]">{formatToman(latestOrder.total)}</strong>
                          </p>
                          <div className="flex flex-wrap items-center gap-2.5 pt-1">
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(latestOrder)}
                              className="px-4 py-2 rounded-full gold-gradient-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                              <span>مشاهده جزئیات کامل</span>
                            </button>
                            <span className="px-3.5 py-1.5 rounded-full bg-[#E8D2B0]/70 text-[#7A5628] text-xs font-bold">
                              {latestOrder.statusLabel}
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-[#526583]">هنوز سفارشی ثبت نکرده‌اید.</p>
                    )}
                  </div>

                  <div className="xl:col-span-4 silk-card rounded-3xl p-6 space-y-4 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-[#142542]">تیکت و پیگیری پشتیبانی</h2>
                        <Headphones className="w-5 h-5 text-[#142542]" />
                      </div>
                      <p className="text-xs text-[#526583]">
                        {toPersianDigits(openTicketsCount)} تیکت فعال · پیگیری با شماره سفارش
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('support');
                          onNavigate('account', { accountTab: 'support' });
                        }}
                        className="w-full mt-2 py-2.5 px-4 rounded-full bg-[#142542] hover:bg-[#1E365E] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <MessageSquarePlus className="w-4 h-4" />
                        <span>ثبت و پیگیری تیکت</span>
                      </button>
                    </div>

                    <div className="pt-3 border-t border-[#C99E67]/20 space-y-2 text-xs text-[#334155]">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-semibold text-[#142542]">
                          <Mail className="w-4 h-4 text-[#A87D47]" />
                          ایمیل حساب
                        </span>
                        <span>{currentUser.email || 'ثبت‌نشده'}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-semibold text-[#142542]">
                          <Phone className="w-4 h-4 text-[#A87D47]" />
                          شماره تماس
                        </span>
                        <span dir="ltr">{currentUser.phone}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { icon: Settings, title: 'اطلاعات حساب', sub: 'مشاهده مشخصات ثبت‌شده', tab: 'profile' as const },
                    { icon: MapPin, title: 'آدرس‌های من', sub: 'مدیریت آدرس‌های ارسال', tab: 'addresses' as const },
                    { icon: HelpCircle, title: 'سوالات متداول', sub: 'پاسخ به سوالات پرتکرار', tab: 'faq' as const },
                    { icon: Headphones, title: 'ثبت تیکت پشتیبانی', sub: 'ارسال و پیگیری تیکت', tab: 'support' as const },
                  ].map((tile, i) => {
                    const Icon = tile.icon;
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setActiveTab(tile.tab);
                          onNavigate('account', { accountTab: tile.tab });
                        }}
                        className="silk-card rounded-3xl p-4 text-right flex items-center gap-3 hover:border-[#C99E67] transition-all cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-2xl bg-[#F3EBD9] text-[#142542] flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#142542] truncate">{tile.title}</p>
                          <p className="text-[11px] text-[#64748B] truncate">{tile.sub}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {activeTab === 'orders' && (
              <div className="silk-card rounded-3xl p-6 space-y-5">
                <h2 className="text-xl font-bold text-[#142542]">سفارش‌های من و کدهای پیگیری</h2>
                {orders.length === 0 ? (
                  <p className="text-sm text-[#526583]">هنوز هیچ سفارشی با این حساب ثبت نشده است.</p>
                ) : (
                  <div className="space-y-4">
                    {orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-5 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/25 space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#C99E67]/15">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <p className="font-bold text-base text-[#142542]">سفارش #{ord.id}</p>
                            <span className="px-3 py-1 rounded-full bg-[#142542] text-[#F5DFB5] text-xs font-mono font-bold">
                              شماره پیگیری: {ord.trackingCode}
                            </span>
                            <span className="px-3 py-1 rounded-full bg-[#E8D2B0]/70 text-[#7A5628] text-xs font-bold">
                              {ord.statusLabel}
                            </span>
                          </div>
                          <span className="font-extrabold text-sm text-[#142542] tabular-nums">
                            مبلغ کل: {formatToman(ord.total)}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs text-[#334155]">
                          <p>
                            <strong className="text-[#142542]">خریدار:</strong>{' '}
                            {ord.buyerName || currentUser.fullName} (
                            <span dir="ltr">{ord.buyerPhone || currentUser.phone}</span>)
                          </p>
                          <p>
                            <strong className="text-[#142542]">تاریخ ثبت:</strong> {ord.date}
                          </p>
                          <p>
                            <strong className="text-[#142542]">روش و درگاه پرداخت:</strong>{' '}
                            {ord.paymentMethod}
                          </p>
                          <p>
                            <strong className="text-[#142542]">آدرس ارسال:</strong> {ord.shippingAddress}
                          </p>
                          {ord.postalTrackingCode && (
                            <p className="md:col-span-2 text-emerald-700 font-semibold">
                              کد رهگیری پستی ({ord.shippingCarrier || 'پست'}):{' '}
                              <span dir="ltr" className="font-mono">{ord.postalTrackingCode}</span>
                            </p>
                          )}
                          {(ord.cardReceiptImageUrl || ord.cardReceiptText || ord.cardReviewStatus) && (
                            <div className="md:col-span-2 p-2.5 rounded-xl bg-white border border-[#C99E67]/30 flex flex-wrap items-center justify-between gap-2">
                              <div className="space-y-0.5">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                    ord.cardReviewStatus === 'verified'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : ord.cardReviewStatus === 'rejected'
                                        ? 'bg-rose-100 text-rose-700'
                                        : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {ord.cardReviewStatus === 'verified'
                                    ? 'فیش کارت به کارت تایید شد'
                                    : ord.cardReviewStatus === 'rejected'
                                      ? 'فیش کارت به کارت رد شد'
                                      : 'فیش کارت به کارت در انتظار تایید مدیر'}
                                </span>
                                {ord.cardReceiptText && (
                                  <p className="text-[11px] text-[#526583]">
                                    توضیح / پیگیری واریز: <strong className="text-[#142542]">{ord.cardReceiptText}</strong>
                                  </p>
                                )}
                                {ord.cardReviewNote && (
                                  <p className="text-[11px] text-rose-700">توضیح مدیر: {ord.cardReviewNote}</p>
                                )}
                              </div>
                              {ord.cardReceiptImageUrl && (
                                <a
                                  href={ord.cardReceiptImageUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF5EC] border border-[#C99E67]/40 text-[11px] font-bold text-[#142542]"
                                >
                                  <ImageIcon className="w-3.5 h-3.5 text-[#A87D47]" />
                                  <span>مشاهده تصویر فیش</span>
                                </a>
                              )}
                            </div>
                          )}
                        </div>

                        {/* 5-step Purchase Lifecycle Progress */}
                        {(() => {
                          const stage = resolveOrderLifecycleStage({
                            status: ord.status,
                            paymentStatus: ord.paymentStatus,
                          });
                          return (
                            <div
                              data-testid={`order-lifecycle-${ord.id}`}
                              className="p-3.5 rounded-2xl bg-white border border-[#C99E67]/20 space-y-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-bold text-[#142542]">مراحل ثبت تا تحویل سفارش</span>
                                {stage.isCancelledOrReturned ? (
                                  <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold">
                                    {ord.statusLabel}
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-bold text-[#A87D47]">
                                    مرحله فعلی: {stage.steps[stage.currentStepIndex]?.label || ord.statusLabel}
                                  </span>
                                )}
                              </div>
                              {!stage.isCancelledOrReturned && (
                                <div className="grid grid-cols-5 gap-1.5">
                                  {stage.steps.map((st, sIdx) => {
                                    const completed = sIdx <= stage.currentStepIndex;
                                    return (
                                      <div key={st.key} className="space-y-1 text-center">
                                        <div
                                          className={`h-1.5 rounded-full transition-colors ${
                                            completed ? 'bg-[#142542]' : 'bg-[#E8D2B0]/45'
                                          }`}
                                        />
                                        <p
                                          className={`text-[10px] leading-tight ${
                                            completed ? 'font-bold text-[#142542]' : 'text-[#64748B]'
                                          }`}
                                        >
                                          {st.label}
                                        </p>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {(ord.items || []).map((item, idx) => (
                            <div
                              key={idx}
                              className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-[#C99E67]/20"
                            >
                              <div className="w-14 h-14 rounded-lg overflow-hidden shrink-0">
                                <ProductImage
                                  product={{
                                    name: item.name,
                                    image: item.image,
                                    artworkVariant: item.artworkVariant,
                                  }}
                                />
                              </div>
                              <div className="min-w-0 flex-1 space-y-0.5 text-xs">
                                <p className="font-bold text-[#142542] truncate">{item.name}</p>
                                <p className="text-[#526583]">
                                  رنگ: {item.colorLabel} | سایز: {item.size} | تعداد:{' '}
                                  {toPersianDigits(item.quantity)}
                                </p>
                                <p className="font-bold text-[#A87D47] tabular-nums">
                                  {formatToman(item.price)}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                          {isOrderEligibleForRma(ord) && (ord.items || []).length > 0 && (
                            <button
                              type="button"
                              data-testid={`open-rma-modal-${ord.id}`}
                              onClick={() => openRmaModalForOrder(ord)}
                              className="px-4 py-2 rounded-full bg-[#F3EBD9] border border-[#C99E67] text-xs font-bold text-[#142542] hover:bg-[#E8D2B0] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5 text-[#8E6530]" />
                              <span>درخواست مرجوعی / تعویض سایز</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenSupportForOrder(ord.trackingCode)}
                            className="px-4 py-2 rounded-full bg-white border border-[#C99E67]/40 text-xs font-bold text-[#142542] hover:bg-[#F3EBD9] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Headphones className="w-3.5 h-3.5 text-[#A87D47]" />
                            <span>پیگیری این سفارش با پشتیبانی</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedOrder(ord)}
                            className="px-4 py-2 rounded-full bg-[#142542] text-white text-xs font-semibold cursor-pointer"
                          >
                            مشاهده فاکتور کامل
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'rma' && (
              <div className="silk-card rounded-3xl p-6 space-y-6" data-testid="account-rma-tab">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#C99E67]/20">
                  <div>
                    <h2 className="text-xl font-bold text-[#142542]">
                      پیگیری درخواست‌های مرجوعی و تعویض سایز
                    </h2>
                    <p className="text-xs text-[#526583] mt-1">
                      ثبت درخواست تعویض سایز یا استرداد وجه با تصویر کالا و پیگیری لحظه‌ای مراحل
                    </p>
                  </div>

                  {orders.some((o) => isOrderEligibleForRma(o) && (o.items || []).length > 0) && (
                    <button
                      type="button"
                      data-testid="rma-new-from-eligible-btn"
                      onClick={() => {
                        const eligible = orders.find(
                          (o) => isOrderEligibleForRma(o) && (o.items || []).length > 0
                        );
                        if (eligible) openRmaModalForOrder(eligible);
                      }}
                      className="px-4 py-2 rounded-full gold-gradient-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>ثبت درخواست جدید</span>
                    </button>
                  )}
                </div>

                {orders.filter((o) => isOrderEligibleForRma(o) && (o.items || []).length > 0).length > 0 && (
                  <div className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/25 space-y-2.5">
                    <p className="text-xs font-bold text-[#142542]">
                      انتخاب سریع از سفارش‌های واجد شرایط مرجوعی یا تعویض سایز:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {orders
                        .filter((o) => isOrderEligibleForRma(o) && (o.items || []).length > 0)
                        .map((ord) => (
                          <button
                            key={ord.id}
                            type="button"
                            onClick={() => openRmaModalForOrder(ord)}
                            className="px-3 py-1.5 rounded-xl bg-white border border-[#C99E67]/40 text-xs font-bold text-[#142542] hover:bg-[#0A1830] hover:text-[#F5DFB5] transition-colors cursor-pointer tabular-nums"
                          >
                            سفارش #{ord.id} ({ord.items[0]?.name})
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                {rmaRequests.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/20 text-center space-y-2">
                    <RotateCcw className="w-8 h-8 mx-auto text-[#A87D47] opacity-70" />
                    <p className="text-sm font-bold text-[#142542]">
                      هنوز درخواست مرجوعی یا تعویض سایزی ثبت نکرده‌اید
                    </p>
                    <p className="text-xs text-[#526583]">
                      برای سفارش‌های پرداخت‌شده و تحویل‌شده تا ۷ روز می‌توانید درخواست تعویض یا مرجوعی ثبت کنید.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {rmaRequests.map((rma) => {
                      const stage = resolveRmaLifecycleStage(rma.status);
                      return (
                        <div
                          key={rma.id}
                          data-testid={`customer-rma-card-${rma.id}`}
                          className="p-5 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/30 space-y-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#C99E67]/20">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                dir="ltr"
                                className="px-2.5 py-1 rounded-lg bg-[#0A1830] text-[#F5DFB5] text-xs font-mono font-bold"
                              >
                                #{rma.id}
                              </span>
                              <span className="font-bold text-sm text-[#142542]">
                                {RMA_TYPE_LABELS[rma.requestType]}
                              </span>
                              <span className="text-xs text-[#64748B] font-mono">
                                (سفارش {rma.orderTrackingCode})
                              </span>
                            </div>
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-bold ${
                                rma.status === 'rejected'
                                  ? 'bg-rose-100 text-rose-800'
                                  : rma.status === 'completed'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {RMA_STATUS_LABELS[rma.status]}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start text-xs">
                            {rma.imageUrl && (
                              <div className="sm:col-span-3">
                                <a
                                  href={rma.imageUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="block rounded-xl overflow-hidden border border-[#C99E67]/30 bg-white aspect-square"
                                >
                                  <img
                                    src={rma.imageUrl}
                                    alt={rma.productName}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                </a>
                              </div>
                            )}
                            <div className={`${rma.imageUrl ? 'sm:col-span-9' : 'sm:col-span-12'} space-y-1.5 text-[#334155]`}>
                              <p className="text-sm font-bold text-[#142542]">{rma.productName}</p>
                              <p>
                                مشخصات خرید فعلی: <strong>{rma.currentColorLabel || 'استاندارد'}</strong> · سایز{' '}
                                <strong>{rma.currentSize}</strong> · تعداد {toPersianDigits(rma.quantity)}
                              </p>
                              {rma.requestType === 'exchange' ? (
                                <p className="text-[#0A1830] font-semibold">
                                  درخواست تعویض به:{' '}
                                  {rma.desiredSize ? `سایز ${rma.desiredSize}` : ''}
                                  {rma.desiredSize && rma.desiredColorLabel ? ' · ' : ''}
                                  {rma.desiredColorLabel ? `رنگ ${rma.desiredColorLabel}` : ''}
                                </p>
                              ) : (
                                <p className="text-emerald-800 font-semibold tabular-nums">
                                  مبلغ استرداد محاسبه‌شده: {formatToman(rma.refundAmount || 0)}
                                </p>
                              )}
                              <p>
                                علت درخواست: <strong className="text-[#142542]">{rma.reason}</strong>
                              </p>
                              {rma.customerNote && (
                                <p className="text-[#526583]">توضیحات شما: {rma.customerNote}</p>
                              )}
                              {rma.adminNote && (
                                <p className="p-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-[#142542] font-semibold">
                                  پاسخ کارشناس شَـم گالری: {rma.adminNote}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* 4-Step RMA Progress Tracker */}
                          <div className="p-3.5 rounded-2xl bg-white border border-[#C99E67]/20 space-y-2.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-[#142542]">مراحل پیگیری درخواست</span>
                              <span className="text-[11px] text-[#64748B] tabular-nums">
                                آخرین بروزرسانی: {rma.updatedAt}
                              </span>
                            </div>
                            {stage.isRejected ? (
                              <p className="text-xs font-bold text-rose-700">
                                این درخواست پس از بررسی کارشناس رد شده است.
                              </p>
                            ) : (
                              <div className="grid grid-cols-4 gap-2">
                                {stage.steps.map((st, idx) => {
                                  const completed = idx <= stage.currentStepIndex;
                                  return (
                                    <div key={st.key} className="space-y-1 text-center">
                                      <div
                                        className={`h-1.5 rounded-full ${
                                          completed ? 'bg-[#0A1830]' : 'bg-[#E8D2B0]/45'
                                        }`}
                                      />
                                      <p
                                        className={`text-[10px] leading-tight ${
                                          completed ? 'font-bold text-[#142542]' : 'text-[#64748B]'
                                        }`}
                                      >
                                        {st.label}
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'wishlist' && (
              <div className="silk-card rounded-3xl p-6 space-y-4">
                <h2 className="text-xl font-bold text-[#142542]">محصولات مورد علاقه</h2>
                {wishlistProducts.length === 0 ? (
                  <p className="text-sm text-[#526583]">لیست علاقه‌مندی‌های شما خالی است.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {wishlistProducts.map((p) => {
                      const available = isProductAvailable(p);
                      return (
                        <div key={p.id} className="p-3 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/20 space-y-3">
                          <button
                            type="button"
                            onClick={() => onNavigate('product', { productId: p.id })}
                            className="relative w-full aspect-[4/3] rounded-xl overflow-hidden block cursor-pointer"
                          >
                            <ProductImage product={p} />
                            {!available && (
                              <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                                ناموجود
                              </span>
                            )}
                          </button>
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-[#142542]">{p.name}</span>
                            <span className="text-xs font-bold text-[#A87D47] tabular-nums">
                              {formatToman(p.price)}
                            </span>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={!available}
                              onClick={() => onAddToCart(p)}
                              className="flex-1 py-2 rounded-xl gold-gradient-btn text-xs font-bold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                            >
                              {available ? 'افزودن به سبد' : 'ناموجود'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleWishlist(p.id)}
                              aria-label="حذف از علاقه‌مندی"
                              className="p-2 rounded-xl bg-white border border-[#C99E67]/30 text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'addresses' && (
              <div className="silk-card rounded-3xl p-6 space-y-6">
                <h2 className="text-xl font-bold text-[#142542]">آدرس‌های من</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {addresses.map((addr) => (
                    <div key={addr.id} className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/25 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-[#142542]">{addr.title}</span>
                        <button
                          type="button"
                          onClick={() => onDeleteAddress(addr.id)}
                          aria-label={`حذف آدرس ${addr.title}`}
                          className="text-[#64748B] hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-[#334155]">{addr.fullAddress}</p>
                      <p className="text-xs text-[#64748B]">گیرنده: {addr.recipient} · {addr.phone}</p>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newAddress.title.trim() || !newAddress.fullAddress.trim()) return;
                    onAddAddress(newAddress);
                    setNewAddress((a) => ({ ...a, title: '', fullAddress: '' }));
                  }}
                  className="p-4 rounded-2xl bg-white border border-[#C99E67]/25 space-y-3"
                >
                  <p className="text-sm font-bold text-[#142542] flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-[#A87D47]" />
                    افزودن آدرس جدید
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={newAddress.title}
                      onChange={(e) => setNewAddress((a) => ({ ...a, title: e.target.value }))}
                      placeholder="عنوان آدرس (مثلاً: منزل)"
                      className="px-3 py-2 rounded-xl border border-[#C99E67]/30 text-sm"
                    />
                    <input
                      type="text"
                      value={newAddress.fullAddress}
                      onChange={(e) => setNewAddress((a) => ({ ...a, fullAddress: e.target.value }))}
                      placeholder="نشانی کامل پستی"
                      className="px-3 py-2 rounded-xl border border-[#C99E67]/30 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-full gold-gradient-btn text-xs font-bold cursor-pointer"
                  >
                    ثبت آدرس
                  </button>
                </form>
              </div>
            )}

            {activeTab === 'profile' && (
              <div className="space-y-6">
                <div className="silk-card rounded-3xl p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#C99E67]/20">
                    <h2 className="text-xl font-bold text-[#142542]">اطلاعات حساب کاربری</h2>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
                      <Lock className="w-3.5 h-3.5 text-[#A87D47]" />
                      <span>ثبت‌شده (غیرقابل ویرایش)</span>
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/30 flex items-start gap-2.5 text-xs text-[#526583] leading-relaxed">
                    <Lock className="w-4 h-4 text-[#A87D47] shrink-0 mt-0.5" />
                    <span>
                      امکان تغییر مشخصات حساب کاربری پس از ثبت‌نام غیرفعال است. در صورت نیاز به اصلاح اطلاعات هویتی، لطفاً از بخش پشتیبانی تیکت ارسال کنید.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#526583] mb-1">نام کامل</label>
                      <input
                        type="text"
                        value={profileForm.name || currentUser.fullName}
                        readOnly
                        disabled
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-sm text-slate-700 cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#526583] mb-1">ایمیل</label>
                      <input
                        type="email"
                        dir="ltr"
                        value={profileForm.email || currentUser.email || 'ثبت‌نشده'}
                        readOnly
                        disabled
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-sm text-slate-700 text-right cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#526583] mb-1">شماره تماس</label>
                      <input
                        type="tel"
                        dir="ltr"
                        value={profileForm.phone || currentUser.phone}
                        readOnly
                        disabled
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-sm text-slate-700 text-right cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#526583] mb-1">امتیاز باشگاه مشتریان</label>
                      <div className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF5EC] border border-[#C99E67]/40 text-sm font-extrabold text-[#142542] flex items-center justify-between tabular-nums">
                        <span>{toPersianDigits(currentLoyaltyPoints.toLocaleString('en-US'))} امتیاز</span>
                        <Award className="w-4 h-4 text-[#A87D47]" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Loyalty Club Points & Conversion to Discount Coupons */}
                <div
                  data-testid="account-loyalty-club"
                  className="silk-card rounded-3xl p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#C99E67]/20">
                    <div>
                      <h3 className="text-lg font-bold text-[#142542] flex items-center gap-2">
                        <Award className="w-5 h-5 text-[#A87D47]" />
                        <span>باشگاه مشتریان و تبدیل امتیاز به کد تخفیف</span>
                      </h3>
                      <p className="text-xs text-[#526583] mt-1">
                        به ازای هر {formatToman(loyaltyTomanPerPoint)} پرداخت موفق، ۱ امتیاز دریافت می‌کنید و می‌توانید آن را به کد تخفیف اختصاصی تبدیل نمایید.
                      </p>
                    </div>
                    <div className="px-4 py-2 rounded-2xl bg-[#142542] text-[#F5DFB5] text-sm font-extrabold tabular-nums">
                      موجودی شما: {toPersianDigits(currentLoyaltyPoints.toLocaleString('en-US'))} امتیاز
                    </div>
                  </div>

                  {redeemFeedback && (
                    <div
                      className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs font-bold ${
                        redeemFeedback.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-rose-50 border-rose-200 text-rose-700'
                      }`}
                    >
                      <span>{redeemFeedback.text}</span>
                      {redeemFeedback.code && (
                        <button
                          type="button"
                          onClick={() => handleCopyCouponCode(redeemFeedback.code!)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-white border border-emerald-300 text-emerald-800 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copiedCode === redeemFeedback.code ? 'کپی شد' : 'کپی کد'}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {activeLoyaltyTiers.length === 0 ? (
                    <p className="text-xs text-[#526583]">
                      در حال حاضر بسته تبدیلی از طرف مدیریت فعال نشده است.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {activeLoyaltyTiers.map((tier) => {
                        const enoughPoints = currentLoyaltyPoints >= tier.pointsRequired;
                        const isBusy = redeemingTierId === tier.id;
                        return (
                          <div
                            key={tier.id}
                            className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/30 flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="px-2.5 py-0.5 rounded-full bg-[#142542] text-[#F5DFB5] text-[11px] font-bold tabular-nums">
                                  {toPersianDigits(tier.pointsRequired)} امتیاز
                                </span>
                                <span className="text-xs font-extrabold text-[#A87D47] tabular-nums">
                                  {tier.type === 'percent'
                                    ? `${toPersianDigits(tier.value)}٪ تخفیف`
                                    : `${formatToman(tier.value)} تخفیف`}
                                </span>
                              </div>
                              <p className="text-sm font-bold text-[#142542]">{tier.label}</p>
                              <p className="text-xs text-[#526583] leading-relaxed">
                                {tier.description || `حداقل سبد خرید: ${formatToman(tier.minOrderAmount)}`}
                              </p>
                              {tier.minOrderAmount > 0 && (
                                <p className="text-[11px] text-[#7A5628] tabular-nums">
                                  حداقل خرید: {formatToman(tier.minOrderAmount)}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={!enoughPoints || isBusy || !onRedeemLoyaltyTier}
                              onClick={() => handleRedeemTierClick(tier.id)}
                              className={`w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                                enoughPoints
                                  ? 'gold-gradient-btn cursor-pointer'
                                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>
                                {isBusy
                                  ? 'در حال صدور کد...'
                                  : enoughPoints
                                  ? `تبدیل ${toPersianDigits(tier.pointsRequired)} امتیاز به کد تخفیف`
                                  : `${toPersianDigits(Math.max(0, tier.pointsRequired - currentLoyaltyPoints))} امتیاز دیگر نیاز دارید`}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Available Customer Discount Codes List (Synced with Admin) */}
                <div
                  data-testid="account-coupons-list"
                  className="silk-card rounded-3xl p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#C99E67]/20">
                    <h3 className="text-lg font-bold text-[#142542] flex items-center gap-2">
                      <Gift className="w-5 h-5 text-[#A87D47]" />
                      <span>کدهای تخفیف فعال و قابل استفاده ({toPersianDigits(usableCoupons.length)})</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => onNavigate('cart')}
                      className="px-4 py-1.5 rounded-full bg-[#142542] text-white text-xs font-bold cursor-pointer"
                    >
                      اعمال کد در سبد خرید
                    </button>
                  </div>

                  {usableCoupons.length === 0 ? (
                    <p className="text-xs text-[#526583]">
                      در حال حاضر کد تخفیف فعالی برای حساب شما وجود ندارد.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {usableCoupons.map((cpn) => {
                        const isPersonal = Boolean(cpn.assignedCustomerEmail);
                        return (
                          <div
                            key={cpn.id}
                            className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/30 flex flex-col justify-between gap-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    dir="ltr"
                                    className="px-2.5 py-1 rounded-lg bg-[#142542] text-[#F5DFB5] font-mono text-xs font-extrabold tracking-wider"
                                  >
                                    {cpn.code}
                                  </span>
                                  {isPersonal && (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                      کد اختصاصی شما
                                    </span>
                                  )}
                                  {cpn.firstOrderOnly && (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                      اولین خرید
                                    </span>
                                  )}
                                </div>
                                <p className="text-sm font-bold text-[#142542]">{cpn.campaignName}</p>
                              </div>
                              <span className="text-xs font-extrabold text-[#A87D47] tabular-nums shrink-0">
                                {cpn.type === 'percent'
                                  ? `${toPersianDigits(cpn.value)}٪ تخفیف`
                                  : `${formatToman(cpn.value)} تخفیف`}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#526583] pt-2 border-t border-[#C99E67]/15">
                              <span className="tabular-nums">
                                حداقل خرید: {formatToman(cpn.minOrderAmount)} · اعتبار تا:{' '}
                                {formatIsoToJalali(cpn.endDate)}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyCouponCode(cpn.code)}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-[#C99E67]/40 text-[#142542] font-bold hover:bg-[#F3EBD9] cursor-pointer"
                              >
                                {copiedCode === cpn.code ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    <span>کپی شد</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    <span>کپی کد</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'faq' && (
              <div className="silk-card rounded-3xl p-6 space-y-4">
                <h2 className="text-xl font-bold text-[#142542]">سوالات متداول</h2>
                <div className="space-y-3">
                  {FAQS.map((item, idx) => (
                    <div key={idx} className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/20">
                      <p className="text-sm font-bold text-[#142542]">{item.q}</p>
                      <p className="text-xs sm:text-sm text-[#526583] mt-1.5 leading-relaxed">{item.a}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'support' && (
              <div className="space-y-6">
                {/* Separated Support Sub-Navigation */}
                <div className="silk-card rounded-3xl p-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { id: 'all', label: 'نمای کامل پشتیبانی', icon: Headphones },
                      { id: 'new', label: 'ارسال تیکت جدید', icon: MessageSquarePlus },
                      {
                        id: 'active',
                        label: `تیکت‌های فعال و در حال پیگیری (${toPersianDigits(ticketPartitions.activeTickets.length)})`,
                        icon: Clock,
                      },
                      {
                        id: 'archive',
                        label: `بایگانی تیکت‌ها به تفکیک تاریخ (${toPersianDigits(ticketPartitions.archivedTickets.length)})`,
                        icon: Archive,
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`account-support-subtab-${item.id}`}
                          onClick={() => setSupportSubTab(item.id as typeof supportSubTab)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer transition ${
                            supportSubTab === item.id
                              ? 'bg-[#142542] text-[#F5DFB5]'
                              : 'bg-[#FAF5EC] border border-[#C99E67]/30 text-[#142542] hover:bg-[#F3EBD9]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 text-[#C99E67]" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Section 1: Send New Ticket */}
                {(supportSubTab === 'all' || supportSubTab === 'new') && (
                  <form onSubmit={handleSubmitTicket} className="silk-card rounded-3xl p-6 space-y-4">
                    <h2 className="text-xl font-bold text-[#142542] flex items-center gap-2">
                      <MessageSquarePlus className="w-5 h-5 text-[#A87D47]" />
                      <span>ثبت تیکت جدید و ارسال برای پشتیبانی</span>
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="tkt-subject" className="block text-xs font-bold text-[#142542] mb-1">
                          موضوع تیکت *
                        </label>
                        <select
                          id="tkt-subject"
                          value={ticketSubject}
                          onChange={(e) => setTicketSubject(e.target.value as TicketSubject)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm"
                        >
                          {TICKET_SUBJECTS.map((subj) => (
                            <option key={subj} value={subj}>
                              {subj}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="tkt-tracking" className="block text-xs font-bold text-[#142542] mb-1">
                          شماره پیگیری سفارش (اختیاری)
                        </label>
                        <input
                          id="tkt-tracking"
                          type="text"
                          dir="ltr"
                          value={ticketTrackingCode}
                          onChange={(e) => setTicketTrackingCode(e.target.value)}
                          placeholder="مثلاً: TRK-405101"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm font-mono text-left"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="tkt-body" className="block text-xs font-bold text-[#142542] mb-1">
                        متن تیکت و توضیحات *
                      </label>
                      <textarea
                        id="tkt-body"
                        rows={3}
                        value={ticketBody}
                        onChange={(e) => setTicketBody(e.target.value)}
                        placeholder="پیام و توضیحات خود را برای تیم پشتیبانی شَـم گالری بنویسید..."
                        className="w-full px-4 py-2.5 rounded-2xl bg-white border border-[#C99E67]/30 text-sm leading-relaxed"
                      />
                    </div>

                    {ticketFormError && (
                      <p className="text-xs font-semibold text-rose-600">{ticketFormError}</p>
                    )}

                    <button
                      type="submit"
                      className="px-6 py-2.5 rounded-full gold-gradient-btn text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>ثبت و ارسال تیکت به پشتیبانی</span>
                    </button>
                  </form>
                )}

                {/* Section 2: Active & In-Progress Tickets */}
                {(supportSubTab === 'all' || supportSubTab === 'active') && (
                  <div className="silk-card rounded-3xl p-6 space-y-4">
                    <h3 className="text-base sm:text-lg font-bold text-[#142542] flex items-center gap-2">
                      <Clock className="w-5 h-5 text-[#A87D47]" />
                      <span>
                        تیکت‌های فعال و در حال پیگیری ({toPersianDigits(ticketPartitions.activeTickets.length)} تیکت)
                      </span>
                    </h3>

                    {ticketPartitions.activeTickets.length === 0 ? (
                      <p className="text-sm text-[#526583]">در حال حاضر تیکت باز یا در حال پیگیری ندارید.</p>
                    ) : (
                      <div className="space-y-4">
                        {ticketPartitions.activeTickets.map((tkt) => (
                          <div
                            key={tkt.id}
                            data-testid={`account-active-ticket-${tkt.id}`}
                            className="p-5 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/25 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#C99E67]/15">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2.5 py-1 rounded-lg bg-[#142542] text-[#F5DFB5] text-xs font-mono font-bold">
                                  {tkt.id}
                                </span>
                                <span className="font-bold text-sm text-[#142542]">{tkt.subject}</span>
                                <span className="text-[11px] text-[#526583]">({tkt.createdAt})</span>
                                {tkt.orderTrackingCode && (
                                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#C99E67]/30 text-[11px] font-mono text-[#A87D47]">
                                    کد پیگیری: {tkt.orderTrackingCode}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                                    tkt.status === 'answered'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : tkt.status === 'in_progress'
                                        ? 'bg-sky-100 text-sky-800'
                                        : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {tkt.status === 'in_progress' ? 'در حال پیگیری' : tkt.statusLabel}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onCloseTicket(tkt.id)}
                                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>بستن و بایگانی تیکت</span>
                                </button>
                              </div>
                            </div>

                            <div className="space-y-2 max-h-56 overflow-y-auto p-3 rounded-2xl bg-white border border-[#C99E67]/15">
                              {(tkt.messages || []).map((msg) => (
                                <div
                                  key={msg.id}
                                  className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-xs sm:text-sm ${
                                    msg.sender === 'user'
                                      ? 'bg-[#142542] text-white mr-auto'
                                      : 'bg-[#FAF5EC] border border-[#C99E67]/25 text-[#142542] ml-auto'
                                  }`}
                                >
                                  <p className="text-[10px] opacity-75 mb-0.5">
                                    {msg.senderName} · {msg.time}
                                  </p>
                                  <p>{msg.text}</p>
                                </div>
                              ))}
                            </div>

                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={replyDrafts[tkt.id] || ''}
                                onChange={(e) =>
                                  setReplyDrafts((prev) => ({ ...prev, [tkt.id]: e.target.value }))
                                }
                                placeholder="پیام تکمیلی خود را در این تیکت بنویسید..."
                                className="flex-1 px-3.5 py-2 rounded-full bg-white border border-[#C99E67]/30 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const txt = (replyDrafts[tkt.id] || '').trim();
                                  if (!txt) return;
                                  onReplyTicket(tkt.id, txt);
                                  setReplyDrafts((prev) => ({ ...prev, [tkt.id]: '' }));
                                }}
                                className="px-4 py-2 rounded-full gold-gradient-btn text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>ارسال پاسخ</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Section 3: Archived / Closed Tickets Grouped by Date */}
                {(supportSubTab === 'all' || supportSubTab === 'archive') && (
                  <div
                    data-testid="account-tickets-archive"
                    className="silk-card rounded-3xl p-6 space-y-4"
                  >
                    <h3 className="text-base sm:text-lg font-bold text-[#142542] flex items-center gap-2">
                      <Archive className="w-5 h-5 text-[#A87D47]" />
                      <span>
                        بایگانی و سابقه تیکت‌های بسته‌شده به تفکیک تاریخ ({toPersianDigits(ticketPartitions.archivedTickets.length)} تیکت)
                      </span>
                    </h3>

                    {ticketPartitions.archivedByDate.length === 0 ? (
                      <p className="text-sm text-[#526583]">
                        هنوز تیکت بسته‌شده‌ای در بایگانی شما ذخیره نشده است.
                      </p>
                    ) : (
                      <div className="space-y-5">
                        {ticketPartitions.archivedByDate.map((grp) => (
                          <div key={grp.dateLabel} className="space-y-3">
                            <div className="flex items-center justify-between px-4 py-2 rounded-2xl bg-[#142542] text-[#F5DFB5] text-xs font-bold">
                              <span className="inline-flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-[#E2C391]" />
                                <span>تاریخ بایگانی: {grp.dateLabel}</span>
                              </span>
                              <span>{toPersianDigits(grp.items.length)} تیکت</span>
                            </div>

                            <div className="space-y-3">
                              {grp.items.map((tkt) => (
                                <div
                                  key={tkt.id}
                                  data-testid={`account-archived-ticket-${tkt.id}`}
                                  className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/25 space-y-3"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#C99E67]/15">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="px-2.5 py-1 rounded-lg bg-[#142542] text-[#F5DFB5] text-xs font-mono font-bold">
                                        {tkt.id}
                                      </span>
                                      <span className="font-bold text-sm text-[#142542]">{tkt.subject}</span>
                                      {tkt.orderTrackingCode && (
                                        <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#C99E67]/30 text-[11px] font-mono text-[#A87D47]">
                                          کد پیگیری: {tkt.orderTrackingCode}
                                        </span>
                                      )}
                                    </div>
                                    <span className="px-3 py-1 rounded-full bg-slate-200 text-slate-700 text-xs font-bold">
                                      بسته‌شده / بایگانی
                                    </span>
                                  </div>

                                  <div className="space-y-2 max-h-44 overflow-y-auto p-3 rounded-2xl bg-white border border-[#C99E67]/15">
                                    {(tkt.messages || []).map((msg) => (
                                      <div
                                        key={msg.id}
                                        className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-xs ${
                                          msg.sender === 'user'
                                            ? 'bg-[#142542] text-white mr-auto'
                                            : 'bg-[#FAF5EC] border border-[#C99E67]/25 text-[#142542] ml-auto'
                                        }`}
                                      >
                                        <p className="text-[10px] opacity-75 mb-0.5">
                                          {msg.senderName} · {msg.time}
                                        </p>
                                        <p>{msg.text}</p>
                                      </div>
                                    ))}
                                  </div>

                                  <p className="text-xs font-semibold text-[#526583] flex items-center gap-1.5">
                                    <Lock className="w-3.5 h-3.5" />
                                    <span>این تیکت با تأیید شما یا کارشناس پشتیبانی مختومه و به تفکیک تاریخ بایگانی شده است.</span>
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-[#071226]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-[#FAF5EC] border border-[#C99E67]/35 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#C99E67]/25">
              <div>
                <h3 className="text-lg font-bold text-[#142542]">جزئیات سفارش #{selectedOrder.id}</h3>
                <p className="text-xs font-mono text-[#A87D47] font-bold">
                  شماره پیگیری: {selectedOrder.trackingCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="بستن"
                className="p-1.5 rounded-full hover:bg-black/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-1.5 text-sm">
              <p>
                نام خریدار: <strong>{selectedOrder.buyerName || currentUser.fullName}</strong> (
                <span dir="ltr">{selectedOrder.buyerPhone || currentUser.phone}</span>)
              </p>
              <p>تاریخ ثبت: <strong>{selectedOrder.date}</strong></p>
              <p>وضعیت: <strong>{selectedOrder.statusLabel}</strong></p>
              <p>روش پرداخت: <strong>{selectedOrder.paymentMethod}</strong></p>
              <p>نشانی ارسال: <strong>{selectedOrder.shippingAddress}</strong></p>
              <p>مبلغ کل: <strong className="tabular-nums">{formatToman(selectedOrder.total)}</strong></p>
              {selectedOrder.cardReceiptText && (
                <p className="text-xs text-[#526583]">
                  توضیح / پیگیری واریز کارت‌به‌کارت: <strong>{selectedOrder.cardReceiptText}</strong>
                </p>
              )}
              {selectedOrder.cardReceiptImageUrl && (
                <div className="pt-2">
                  <p className="text-xs font-bold text-[#142542] mb-1">تصویر فیش واریزی:</p>
                  <img
                    src={selectedOrder.cardReceiptImageUrl}
                    alt="فیش واریزی سفارش"
                    className="w-full max-h-48 object-contain rounded-2xl bg-white border border-[#C99E67]/30"
                  />
                </div>
              )}
            </div>
            <div className="space-y-2 pt-2 border-t border-[#C99E67]/20 max-h-48 overflow-y-auto">
              {(selectedOrder.items || []).map((item, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs bg-white p-3 rounded-xl">
                  <span>{item.name} ({item.colorLabel} - {item.size}) × {toPersianDigits(item.quantity)}</span>
                  <span className="font-bold tabular-nums">{formatToman(item.price)}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {isOrderEligibleForRma(selectedOrder) && (selectedOrder.items || []).length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const ord = selectedOrder;
                    setSelectedOrder(null);
                    openRmaModalForOrder(ord);
                  }}
                  className="px-4 py-2.5 rounded-full bg-[#F3EBD9] border border-[#C99E67] text-xs font-bold text-[#142542] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-[#8E6530]" />
                  <span>مرجوعی / تعویض</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleOpenSupportForOrder(selectedOrder.trackingCode)}
                className="flex-1 py-2.5 rounded-full gold-gradient-btn text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Headphones className="w-4 h-4" />
                <span>پیگیری در تیکت پشتیبانی</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-full bg-white border border-[#C99E67]/35 text-xs font-bold text-[#142542] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>چاپ فاکتور</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Return & Size Exchange Request Modal */}
      {rmaModalOrder && (() => {
        const currentItem = rmaModalOrder.items?.[rmaItemIdx] || rmaModalOrder.items?.[0];
        const linkedProduct = currentItem
          ? products.find((p) => p.id === currentItem.productId)
          : undefined;
        const sizeChoices = linkedProduct ? getActiveProductSizes(linkedProduct) : [];
        const colorChoices = linkedProduct ? getActiveProductColors(linkedProduct) : [];

        return (
          <div
            className="fixed inset-0 z-50 bg-[#071226]/75 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            data-testid="customer-rma-modal"
            onClick={() => setRmaModalOrder(null)}
          >
            <div
              className="w-full max-w-xl rounded-3xl bg-[#FAF5EC] border border-[#C99E67]/40 p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#C99E67]/25">
                <div>
                  <h3 className="text-lg font-bold text-[#142542]">
                    درخواست مرجوعی یا تعویض سایز
                  </h3>
                  <p className="text-xs text-[#A87D47] font-mono font-bold">
                    سفارش #{rmaModalOrder.id} · پیگیری {rmaModalOrder.trackingCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRmaModalOrder(null)}
                  aria-label="بستن"
                  className="p-1.5 rounded-full hover:bg-black/5 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitRmaRequest} className="space-y-4 text-xs">
                <div className="space-y-1.5">
                  <span className="block font-bold text-[#142542]">۱. انتخاب کالا از داخل سفارش</span>
                  <select
                    data-testid="rma-item-select"
                    value={rmaItemIdx}
                    onChange={(e) => {
                      const nextIdx = Number(e.target.value) || 0;
                      setRmaItemIdx(nextIdx);
                      const nextItem = rmaModalOrder.items?.[nextIdx];
                      const nextProd = nextItem
                        ? products.find((p) => p.id === nextItem.productId)
                        : undefined;
                      const nextSizes = nextProd
                        ? getActiveProductSizes(nextProd).filter((s) => s !== nextItem?.size)
                        : [];
                      setRmaDesiredSize(nextSizes[0] || nextItem?.size || '');
                      setRmaDesiredColor(nextItem?.colorLabel || '');
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#C99E67]/35 font-bold text-[#142542]"
                  >
                    {(rmaModalOrder.items || []).map((it, idx) => (
                      <option key={`${it.productId}-${it.size}-${idx}`} value={idx}>
                        {it.name} — رنگ {it.colorLabel} | سایز {it.size} ({toPersianDigits(it.quantity)} عدد)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <span className="block font-bold text-[#142542]">۲. نوع درخواست</span>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { id: 'exchange', label: 'تعویض سایز یا رنگ' },
                        { id: 'return', label: 'مرجوعی و استرداد وجه' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`rma-type-${opt.id}`}
                        onClick={() => setRmaType(opt.id)}
                        className={`py-2.5 px-3 rounded-xl border font-bold cursor-pointer transition-colors ${
                          rmaType === opt.id
                            ? 'bg-[#0A1830] text-[#F5DFB5] border-[#0A1830]'
                            : 'bg-white text-[#334155] border-[#C99E67]/30'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {rmaType === 'exchange' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-white border border-[#C99E67]/25">
                    <label className="space-y-1">
                      <span className="font-bold text-[#142542]">سایز جدید درخواستی</span>
                      {sizeChoices.length > 0 ? (
                        <select
                          data-testid="rma-desired-size"
                          value={rmaDesiredSize}
                          onChange={(e) => setRmaDesiredSize(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#FAF5EC] border border-[#C99E67]/35 font-bold"
                        >
                          {sizeChoices.map((sz) => (
                            <option key={sz} value={sz}>
                              سایز {sz} {sz === currentItem?.size ? '(فعلی)' : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          data-testid="rma-desired-size"
                          value={rmaDesiredSize}
                          onChange={(e) => setRmaDesiredSize(e.target.value)}
                          placeholder="مثلاً L یا XL"
                          className="w-full px-3 py-2 rounded-xl bg-[#FAF5EC] border border-[#C99E67]/35"
                        />
                      )}
                    </label>

                    <label className="space-y-1">
                      <span className="font-bold text-[#142542]">رنگ جدید (اختیاری)</span>
                      {colorChoices.length > 0 ? (
                        <select
                          data-testid="rma-desired-color"
                          value={rmaDesiredColor}
                          onChange={(e) => setRmaDesiredColor(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[#FAF5EC] border border-[#C99E67]/35 font-bold"
                        >
                          {colorChoices.map((col) => (
                            <option key={col.key} value={col.label}>
                              {col.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          data-testid="rma-desired-color"
                          value={rmaDesiredColor}
                          onChange={(e) => setRmaDesiredColor(e.target.value)}
                          placeholder="همان رنگ فعلی"
                          className="w-full px-3 py-2 rounded-xl bg-[#FAF5EC] border border-[#C99E67]/35"
                        />
                      )}
                    </label>
                  </div>
                )}

                <label className="block space-y-1">
                  <span className="font-bold text-[#142542]">۳. دلیل درخواست</span>
                  <select
                    data-testid="rma-reason-select"
                    value={rmaReason}
                    onChange={(e) => setRmaReason(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#C99E67]/35 font-bold"
                  >
                    <option value="عدم تناسب سایز انتخاب‌شده">عدم تناسب سایز انتخاب‌شده</option>
                    <option value="تمایل به تعویض رنگ محصول">تمایل به تعویض رنگ محصول</option>
                    <option value="مغایرت مشخصات کالا با تصویر یا توضیحات">مغایرت مشخصات کالا با تصویر یا توضیحات</option>
                    <option value="آسیب‌دیدگی یا ایراد دوخت کالا">آسیب‌دیدگی یا ایراد دوخت کالا</option>
                    <option value="انصراف از خرید و درخواست عودت وجه">انصراف از خرید و درخواست عودت وجه</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-bold text-[#142542]">توضیحات تکمیلی</span>
                  <textarea
                    rows={2}
                    data-testid="rma-note-input"
                    value={rmaNote}
                    onChange={(e) => setRmaNote(e.target.value)}
                    placeholder="جزئیات بیشتر درباره سایز، بسته‌بندی یا شماره کارت جهت عودت وجه..."
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#C99E67]/35"
                  />
                </label>

                <div className="p-3.5 rounded-2xl bg-white border border-[#C99E67]/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#142542]">۴. آپلود تصویر کالا / تگ محصول (اختیاری)</span>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0A1830] text-[#F5DFB5] font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{rmaUploading ? 'در حال آپلود...' : 'انتخاب عکس'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        data-testid="rma-photo-upload"
                        disabled={rmaUploading}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleRmaPhotoUpload(f);
                          e.currentTarget.value = '';
                        }}
                      />
                    </label>
                  </div>
                  {rmaImageUrl && (
                    <div className="flex items-center gap-3 pt-1">
                      <img
                        src={rmaImageUrl}
                        alt="تصویر ضمیمه مرجوعی"
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover border border-[#C99E67]/30"
                      />
                      <span className="text-[11px] font-bold text-emerald-700">
                        تصویر کالا با موفقیت بارگذاری شد
                      </span>
                    </div>
                  )}
                </div>

                {rmaError && (
                  <p className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                    {rmaError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRmaModalOrder(null)}
                    className="px-4 py-2.5 rounded-full bg-white border border-[#C99E67]/35 font-bold text-[#526583] cursor-pointer"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    disabled={rmaSubmitting || rmaUploading}
                    data-testid="rma-submit-btn"
                    className="px-6 py-2.5 rounded-full gold-gradient-btn font-extrabold disabled:opacity-50 cursor-pointer"
                  >
                    {rmaSubmitting ? 'در حال ثبت...' : 'ثبت نهایی درخواست'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
