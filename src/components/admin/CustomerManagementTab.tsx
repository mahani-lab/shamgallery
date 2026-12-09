import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Download,
  MapPin,
  Search,
  ShoppingBag,
  StickyNote,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  CustomerSegment,
  ManagedUser,
  OrderRecord,
  UserAddress,
} from '../../types/store';
import { downloadStyledRtlExcel } from '../../utils/excelExport';
import { formatToman, toPersianDigits } from '../../utils/storeLogic';
import { ResetSectionButton } from './ResetSectionButton';

interface CustomerManagementTabProps {
  users: ManagedUser[];
  orders: OrderRecord[];
  addresses: UserAddress[];
  onUpdateCustomer: (updated: ManagedUser) => void;
  onResetStats?: () => void | Promise<void>;
}

const SEGMENT_LABELS: Record<CustomerSegment, string> = {
  new: 'مشتری جدید',
  loyal: 'مشتری وفادار',
  vip: 'مشتری VIP',
  inactive: 'کم‌فعالیت',
};

export const CustomerManagementTab: React.FC<CustomerManagementTabProps> = ({
  users,
  orders,
  addresses,
  onUpdateCustomer,
  onResetStats,
}) => {
  const customers = useMemo(
    () => users.filter((u) => u.role === 'vip-customer'),
    [users]
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'all' | CustomerSegment>('all');
  const [selectedId, setSelectedId] = useState<string | null>(customers[0]?.id || null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const customerMetrics = useMemo(() => {
    const map = new Map<
      string,
      { orderCount: number; totalSpent: number; customerOrders: OrderRecord[] }
    >();
    for (const c of customers) {
      const cOrders = orders.filter(
        (o) =>
          o.buyerUserId === c.id ||
          (o.buyerEmail && o.buyerEmail.toLowerCase() === c.email.toLowerCase())
      );
      const totalSpent = cOrders
        .filter((o) => o.status !== 'cancelled' && o.status !== 'returned')
        .reduce((s, o) => s + o.total, 0);
      map.set(c.id, { orderCount: cOrders.length, totalSpent, customerOrders: cOrders });
    }
    return map;
  }, [customers, orders]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      const seg = c.customerSegment || 'new';
      if (segmentFilter !== 'all' && seg !== segmentFilter) return false;
      if (!q) return true;
      return `${c.fullName} ${c.email} ${c.phone}`.toLowerCase().includes(q);
    });
  }, [customers, searchQuery, segmentFilter]);

  const selectedCustomer =
    customers.find((c) => c.id === selectedId) || filteredCustomers[0] || null;

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleExportCustomersExcel = () => {
    const headers = [
      'نام کامل',
      'شماره موبایل',
      'ایمیل',
      'گروه وفاداری',
      'تعداد سفارش',
      'جمع خرید (تومان)',
      'وضعیت حساب',
    ];
    const rows = filteredCustomers.map((c) => {
      const m = customerMetrics.get(c.id) || { orderCount: 0, totalSpent: 0 };
      return [
        c.fullName,
        c.phone || '—',
        c.email || '—',
        SEGMENT_LABELS[c.customerSegment || 'new'],
        m.orderCount,
        m.totalSpent,
        c.status === 'active' ? 'فعال' : 'مسدود',
      ];
    });
    const grandTotalSpent = rows.reduce((acc, r) => acc + Number(r[5] || 0), 0);
    downloadStyledRtlExcel(
      'sham-customers-report.xls',
      [
        {
          name: 'مشتریان فروشگاه',
          headers,
          rows,
          summaryRows: [
            ['جمع کل', `${toPersianDigits(rows.length)} مشتری`, '', '', '', grandTotalSpent, ''],
          ],
        },
      ],
      'گزارش کامل مشتریان شَـم گالری'
    );
    notify('فایل اکسل راست‌به‌چپ مشتریان با اطلاعات کامل دانلود شد.');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0A1830]" />
              <span>مدیریت مشتریان و باشگاه وفاداری</span>
            </h2>
            <p className="text-xs text-slate-500">
              مشاهده تاریخچه خرید، آدرس‌ها، دسته‌بندی وفاداری، یادداشت مدیر و مسدودسازی حساب
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {feedback && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{feedback}</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleExportCustomersExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>خروجی اکسل (Excel)</span>
            </button>
            {onResetStats && (
              <ResetSectionButton
                label="بازنشانی آمار مشتریان"
                confirmText="امتیاز وفاداری و آمار خرید مشتریان صفر شود؟"
                onConfirm={onResetStats}
              />
            )}
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جست‌وجوی مشتری بر اساس نام، ایمیل یا شماره موبایل..."
              className="w-full pr-9 pl-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
          </div>
          <select
            value={segmentFilter}
            onChange={(e) => setSegmentFilter(e.target.value as 'all' | CustomerSegment)}
            aria-label="فیلتر دسته‌بندی مشتریان"
            className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold"
          >
            <option value="all">همه دسته‌ها ({toPersianDigits(customers.length)})</option>
            {(Object.keys(SEGMENT_LABELS) as CustomerSegment[]).map((seg) => (
              <option key={seg} value={seg}>
                {SEGMENT_LABELS[seg]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
          {filteredCustomers.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">مشتری یافت نشد.</p>
          ) : (
            filteredCustomers.map((c) => {
              const stat = customerMetrics.get(c.id) || { orderCount: 0, totalSpent: 0 };
              const active = selectedCustomer?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-right p-3.5 rounded-xl border transition cursor-pointer space-y-1 ${
                    active
                      ? 'bg-[#0A1830] text-white border-[#0A1830]'
                      : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-xs">{c.fullName}</span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                        c.status === 'suspended'
                          ? 'bg-rose-100 text-rose-700'
                          : active
                          ? 'bg-white/15 text-[#F5DFB5]'
                          : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      {c.status === 'suspended'
                        ? 'مسدود'
                        : SEGMENT_LABELS[c.customerSegment || 'new']}
                    </span>
                  </div>
                  <p className={`text-[11px] ${active ? 'text-slate-300' : 'text-slate-500'}`} dir="ltr">
                    {c.email} · {c.phone}
                  </p>
                  <div className="flex items-center justify-between text-xs pt-1 tabular-nums">
                    <span>{toPersianDigits(stat.orderCount)} سفارش</span>
                    <span className="font-bold">{formatToman(stat.totalSpent)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="xl:col-span-7">
          {selectedCustomer ? (
            <CustomerInspector
              key={selectedCustomer.id}
              customer={selectedCustomer}
              orders={customerMetrics.get(selectedCustomer.id)?.customerOrders || []}
              totalSpent={customerMetrics.get(selectedCustomer.id)?.totalSpent || 0}
              addresses={addresses.filter(
                (a) => !a.userId || a.userId === selectedCustomer.id
              )}
              onSaveCustomer={(updated, message) => {
                onUpdateCustomer(updated);
                notify(message);
              }}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
              یک مشتری را انتخاب کنید.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface CustomerInspectorProps {
  customer: ManagedUser;
  orders: OrderRecord[];
  totalSpent: number;
  addresses: UserAddress[];
  onSaveCustomer: (updated: ManagedUser, msg: string) => void;
}

const CustomerInspector: React.FC<CustomerInspectorProps> = ({
  customer,
  orders,
  totalSpent,
  addresses,
  onSaveCustomer,
}) => {
  const [segment, setSegment] = useState<CustomerSegment>(customer.customerSegment || 'new');
  const [internalNote, setInternalNote] = useState(customer.internalNote || '');
  const [blockReason, setBlockReason] = useState(customer.blockReason || '');

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">{customer.fullName}</h3>
          <p className="text-slate-500">
            عضویت: {customer.createdAt} · آخرین ورود: {customer.lastLoginAt || 'نامشخص'}
          </p>
        </div>
        <div className="text-left tabular-nums">
          <p className="font-extrabold text-slate-900">جمع خرید: {formatToman(totalSpent)}</p>
          <p className="text-slate-500">امتیاز وفاداری: {toPersianDigits(customer.loyaltyPoints || 0)}</p>
        </div>
      </div>

      {/* Segment & Internal Note */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block font-bold text-slate-700 mb-1">بخش‌بندی مشتری</label>
          <select
            value={segment}
            onChange={(e) => setSegment(e.target.value as CustomerSegment)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
          >
            {(Object.keys(SEGMENT_LABELS) as CustomerSegment[]).map((s) => (
              <option key={s} value={s}>
                {SEGMENT_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="button"
            onClick={() =>
              onSaveCustomer(
                { ...customer, customerSegment: segment, internalNote },
                'بخش‌بندی و یادداشت داخلی مشتری ذخیره شد.'
              )
            }
            className="w-full py-2 px-4 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <StickyNote className="w-3.5 h-3.5 text-[#C99E67]" />
            <span>ذخیره اطلاعات مشتری</span>
          </button>
        </div>
        <div className="md:col-span-2">
          <label className="block font-bold text-slate-700 mb-1">یادداشت داخلی مدیران درباره مشتری</label>
          <textarea
            rows={2}
            value={internalNote}
            onChange={(e) => setInternalNote(e.target.value)}
            placeholder="علاقه‌مندی‌ها، سایز معمول، نکات بسته‌بندی..."
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
          />
        </div>
      </div>

      {/* Block / Unblock Control */}
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        {customer.status === 'active' ? (
          <>
            <input
              type="text"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="دلیل مسدودسازی (در صورت نیاز)..."
              className="flex-1 min-w-[180px] px-3 py-2 rounded-lg bg-white border border-slate-200"
            />
            <button
              type="button"
              onClick={() => {
                onSaveCustomer(
                  {
                    ...customer,
                    status: 'suspended',
                    blockReason: blockReason.trim() || 'مسدودشده توسط مدیریت فروشگاه',
                  },
                  'حساب مشتری با موفقیت مسدود شد.'
                );
                setBlockReason('');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>مسدود کردن مشتری</span>
            </button>
          </>
        ) : (
          <div className="flex items-center justify-between w-full gap-2">
            <span className="text-rose-700 font-bold">
              حساب مسدود است ({customer.blockReason || 'بدون توضیح'})
            </span>
            <button
              type="button"
              onClick={() =>
                onSaveCustomer(
                  { ...customer, status: 'active', blockReason: undefined },
                  'حساب مشتری رفع مسدودیت و فعال شد.'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>رفع مسدودیت</span>
            </button>
          </div>
        )}
      </div>

      {/* Addresses */}
      <div className="space-y-2">
        <p className="font-extrabold text-slate-900 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#A87D47]" />
          <span>آدرس‌های ثبت‌شده ({toPersianDigits(addresses.length)})</span>
        </p>
        {addresses.length === 0 ? (
          <p className="text-slate-500">آدرسی برای این مشتری ثبت نشده است.</p>
        ) : (
          addresses.map((addr) => (
            <div key={addr.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <p className="font-bold text-slate-800">
                {addr.title} — {addr.recipient} ({addr.phone})
              </p>
              <p className="text-slate-600 mt-0.5">
                {addr.province}، {addr.city} — {addr.fullAddress}
              </p>
            </div>
          ))
        )}
      </div>

      {/* Customer Orders */}
      <div className="space-y-2">
        <p className="font-extrabold text-slate-900 flex items-center gap-1.5">
          <ShoppingBag className="w-3.5 h-3.5 text-[#0A1830]" />
          <span>تاریخچه سفارش‌ها ({toPersianDigits(orders.length)})</span>
        </p>
        {orders.length === 0 ? (
          <p className="text-slate-500">هنوز سفارشی ثبت نشده است.</p>
        ) : (
          <div className="space-y-1.5">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div>
                  <span className="font-bold" dir="ltr">
                    #{ord.id}
                  </span>
                  <span className="text-slate-500 mr-2">{ord.date}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-slate-600">{ord.statusLabel}</span>
                  <span className="font-extrabold tabular-nums">{formatToman(ord.total)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
