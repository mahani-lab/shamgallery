import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  Gift,
  Headphones,
  Heart,
  HelpCircle,
  Home,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Plus,
  Printer,
  Send,
  Settings,
  ShoppingBag,
  Trash2,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { HERO_MEDIA } from '../data/products';
import type {
  CategoryKey,
  EditableContentMap,
  LoginMethod,
  ManagedUser,
  OrderRecord,
  PageId,
  Product,
  SiteAppearanceConfig,
  SupportTicket,
  TicketSubject,
  UserAddress,
  UserProfile,
} from '../types/store';
import { formatToman, isProductAvailable, toPersianDigits } from '../utils/storeLogic';
import { AccountAuthView, type OtpAuthSuccessPayload } from '../components/AccountAuthView';
import { BrandLogo } from '../components/BrandLogo';
import { HeroWaveHeader } from '../components/HeroWaveHeader';
import { ProductImage } from '../components/ProductMedia';

export type AccountTab =
  | 'dashboard'
  | 'orders'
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
  addresses: UserAddress[];
  wishlistIds: string[];
  products: Product[];
  pendingCheckoutRedirect?: boolean;
  initialTab?: AccountTab;
  content: EditableContentMap;
  appearance?: SiteAppearanceConfig;
  editMode?: boolean;
  onSaveContent?: (key: string, value: string) => void;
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
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product) => void;
  onUpdateProfile: (next: UserProfile) => void;
  onAddAddress: (addr: Omit<UserAddress, 'id'>) => void;
  onDeleteAddress: (id: string) => void;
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
    q: 'کدهای تخفیف فعال کدامند؟',
    a: 'می‌توانید از کدهای SHAM10 (۱۰٪ تخفیف) و MOON15 (۱۵٪ تخفیف کالکشن مهتاب) در صفحه سبد خرید استفاده نمایید.',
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
  addresses,
  wishlistIds,
  products,
  pendingCheckoutRedirect = false,
  initialTab = 'dashboard',
  content,
  appearance,
  editMode = false,
  onSaveContent,
  onSelectSection,
  onNavigate,
  onAuthenticate,
  onOtpAuthenticated,
  onLogout,
  onRegisterCustomer,
  onCreateTicket,
  onReplyTicket,
  onCloseTicket,
  onToggleWishlist,
  onAddToCart,
  onUpdateProfile: _onUpdateProfile,
  onAddAddress,
  onDeleteAddress,
}) => {
  const [activeTab, setActiveTab] = useState<AccountTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [ticketSubject, setTicketSubject] = useState<TicketSubject>('پیگیری سفارش و ارسال');
  const [ticketTrackingCode, setTicketTrackingCode] = useState('');
  const [ticketBody, setTicketBody] = useState('');
  const [ticketFormError, setTicketFormError] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [profileForm, setProfileForm] = useState(profile);

  useEffect(() => {
    setProfileForm(profile);
  }, [profile]);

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
  }> = [
    { id: 'dashboard', label: 'داشبورد', icon: Home },
    { id: 'orders', label: 'سفارش‌های من', icon: ShoppingBag },
    { id: 'wishlist', label: 'علاقه‌مندی‌ها', icon: Heart },
    { id: 'addresses', label: 'آدرس‌های من', icon: MapPin },
    { id: 'profile', label: 'اطلاعات حساب', icon: Settings },
    { id: 'faq', label: 'سوالات متداول', icon: HelpCircle },
    { id: 'support', label: 'ثبت تیکت پشتیبانی', icon: Headphones },
  ];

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

  return (
    <div>
      <HeroWaveHeader
        title={content['account.title']}
        subtitle={content['account.subtitle']}
        titleContentKey="account.title"
        subtitleContentKey="account.subtitle"
        editMode={false}
        onSaveContent={() => {}}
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
                  <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#F3EBD9] text-[#8E6530] text-[10px] font-bold">
                    عضو باشگاه مشتریان
                  </span>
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
                <span>خروج از حساب کاربری</span>
              </button>
            </div>

            <div className="relative rounded-3xl overflow-hidden bg-[#0A1830] p-6 text-center border border-[#C99E67]/30 shadow-xl">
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
                      {toPersianDigits((currentUser.loyaltyPoints ?? profile.loyaltyPoints ?? 420).toLocaleString('en-US'))} امتیاز
                    </p>
                    <p className="text-sm font-bold text-[#142542]">باشگاه مشتریان</p>
                    <p className="text-xs text-[#A87D47] flex items-center justify-center gap-1">
                      <span>اطلاعات حساب</span>
                      <ChevronLeft className="w-3 h-3" />
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('cart')}
                    className="silk-card rounded-3xl p-5 text-center space-y-2 hover:-translate-y-0.5 transition-all cursor-pointer"
                  >
                    <Gift className="w-6 h-6 mx-auto text-[#142542]" />
                    <p className="text-2xl font-extrabold text-[#142542] tabular-nums">
                      {toPersianDigits(profile.discountCodesCount)} کد تخفیف
                    </p>
                    <p className="text-xs text-[#526583]">SHAM10 · MOON15</p>
                    <p className="text-xs text-[#A87D47] flex items-center justify-center gap-1">
                      <span>استفاده در سبد</span>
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
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {ord.items.map((item, idx) => (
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

                <div className="silk-card rounded-3xl p-6 space-y-4">
                  <h3 className="text-base sm:text-lg font-bold text-[#142542]">
                    پیگیری تیکت‌های ارسال‌شده ({toPersianDigits(tickets.length)} تیکت)
                  </h3>

                  {tickets.length === 0 ? (
                    <p className="text-sm text-[#526583]">هنوز تیکتی ثبت نکرده‌اید.</p>
                  ) : (
                    <div className="space-y-4">
                      {tickets.map((tkt) => (
                        <div
                          key={tkt.id}
                          className="p-5 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/25 space-y-3"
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

                            <div className="flex items-center gap-2">
                              <span
                                className={`px-3 py-1 rounded-full text-xs font-bold ${
                                  tkt.status === 'closed'
                                    ? 'bg-slate-200 text-slate-700'
                                    : tkt.status === 'answered'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {tkt.statusLabel}
                              </span>
                              {tkt.status !== 'closed' && (
                                <button
                                  type="button"
                                  onClick={() => onCloseTicket(tkt.id)}
                                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>اتمام و بستن تیکت</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="space-y-2 max-h-56 overflow-y-auto p-3 rounded-2xl bg-white border border-[#C99E67]/15">
                            {tkt.messages.map((msg) => (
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

                          {tkt.status === 'closed' ? (
                            <p className="text-xs font-semibold text-[#526583] flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5" />
                              <span>این تیکت با تأیید شما یا کارشناس پشتیبانی مختومه و بسته شده است.</span>
                            </p>
                          ) : (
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
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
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
            className="w-full max-w-lg rounded-3xl bg-[#FAF5EC] border border-[#C99E67]/35 p-6 space-y-4 shadow-2xl"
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
            </div>
            <div className="space-y-2 pt-2 border-t border-[#C99E67]/20 max-h-48 overflow-y-auto">
              {selectedOrder.items.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs bg-white p-3 rounded-xl">
                  <span>{item.name} ({item.colorLabel} - {item.size}) × {toPersianDigits(item.quantity)}</span>
                  <span className="font-bold tabular-nums">{formatToman(item.price)}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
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
    </div>
  );
};
