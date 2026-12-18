import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Mail,
  MessageSquare,
  Printer,
  RotateCcw,
  Search,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  OrderRecord,
  OrderStatus,
  Product,
  RmaRequest,
  RmaRequestStatus,
} from '../../types/store';
import {
  formatToman,
  ORDER_STATUS_LABELS,
  resolveRmaLifecycleStage,
  RMA_STATUS_LABELS,
  RMA_TYPE_LABELS,
  toPersianDigits,
} from '../../utils/storeLogic';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';

interface OrderManagementTabProps {
  orders: OrderRecord[];
  rmaRequests?: RmaRequest[];
  authToken?: string | null;
  onUpdateOrder: (updated: OrderRecord, restoreStock?: boolean) => void;
  onCardPaymentVerified?: (nextState: unknown, message: string) => void;
  onRmaUpdated?: (
    payload: {
      rmaRequests: RmaRequest[];
      orders?: OrderRecord[];
      products?: Product[];
    },
    message: string
  ) => void;
}

const ALL_STATUSES: OrderStatus[] = [
  'pending_payment',
  'paid',
  'preparing',
  'ready_to_ship',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
];

const ALL_RMA_STATUSES: RmaRequestStatus[] = [
  'pending_review',
  'approved_awaiting_return',
  'received_inspecting',
  'completed',
  'rejected',
];

export const OrderManagementTab: React.FC<OrderManagementTabProps> = ({
  orders,
  rmaRequests = [],
  authToken,
  onUpdateOrder,
  onCardPaymentVerified,
  onRmaUpdated,
}) => {
  const [viewMode, setViewMode] = useState<'orders' | 'rma'>('orders');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [rmaStatusFilter, setRmaStatusFilter] = useState<'all' | RmaRequestStatus>('all');
  const [selectedRmaId, setSelectedRmaId] = useState<string | null>(rmaRequests[0]?.id || null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(
    orders[0]?.id || null
  );
  const [printMode, setPrintMode] = useState<'invoice' | 'label' | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        o.id,
        o.trackingCode,
        o.postalTrackingCode || '',
        o.buyerName || '',
        o.buyerPhone || '',
        o.buyerEmail || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [orders, searchQuery, statusFilter]);

  const selectedOrder =
    orders.find((o) => o.id === selectedOrderId) || filteredOrders[0] || null;

  const notifySaved = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleStatusChange = (order: OrderRecord, nextStatus: OrderStatus) => {
    const shouldRestoreStock =
      (nextStatus === 'cancelled' || nextStatus === 'returned') &&
      order.status !== 'cancelled' &&
      order.status !== 'returned';

    const nextPaymentStatus: OrderRecord['paymentStatus'] =
      nextStatus === 'returned'
        ? 'refunded'
        : nextStatus === 'cancelled'
          ? order.paymentStatus === 'paid'
            ? 'refunded'
            : 'failed'
          : nextStatus === 'pending_payment'
            ? 'pending'
            : 'paid';

    const updated: OrderRecord = {
      ...order,
      status: nextStatus,
      statusLabel: ORDER_STATUS_LABELS[nextStatus],
      paymentStatus: nextPaymentStatus,
      refundAmount:
        nextStatus === 'returned'
          ? order.refundAmount ?? order.total
          : undefined,
      returnReason: nextStatus === 'returned' ? order.returnReason : undefined,
      cancelReason: nextStatus === 'cancelled' ? order.cancelReason : undefined,
      notificationLogs: [
        ...(order.notificationLogs || []),
        {
          id: `nlog-${Date.now()}`,
          channel: 'sms',
          recipient: order.buyerPhone || order.buyerEmail || 'مشتری',
          message: `وضعیت سفارش ${order.id} به «${ORDER_STATUS_LABELS[nextStatus]}» تغییر یافت.`,
          sentAt: 'هم‌اکنون',
        },
      ],
    };
    onUpdateOrder(updated, shouldRestoreStock);
    notifySaved(
      shouldRestoreStock
        ? `وضعیت سفارش به «${ORDER_STATUS_LABELS[nextStatus]}» تغییر یافت و موجودی انبار بازگردانده شد.`
        : `وضعیت سفارش به «${ORDER_STATUS_LABELS[nextStatus]}» تغییر یافت.`
    );
  };

  const handleSaveLogistics = (
    order: OrderRecord,
    postalTrackingCode: string,
    shippingCarrier: string,
    internalNotes: string
  ) => {
    onUpdateOrder({
      ...order,
      postalTrackingCode,
      shippingCarrier,
      internalNotes,
    });
    notifySaved('اطلاعات مرسوله، کد رهگیری پستی و یادداشت داخلی ذخیره شد.');
  };

  const handleSendNotification = (order: OrderRecord, channel: 'sms' | 'email') => {
    const recipient =
      channel === 'sms' ? order.buyerPhone || 'نامشخص' : order.buyerEmail || 'نامشخص';
    const msg = `مشتری گرامی ${order.buyerName || ''}، سفارش ${order.id} در وضعیت «${
      order.statusLabel
    }» است.${order.postalTrackingCode ? ` کد رهگیری پستی: ${order.postalTrackingCode}` : ''}`;

    onUpdateOrder({
      ...order,
      notificationLogs: [
        ...(order.notificationLogs || []),
        {
          id: `nlog-${Date.now()}`,
          channel,
          recipient,
          message: msg,
          sentAt: 'هم‌اکنون',
        },
      ],
    });
    notifySaved(
      channel === 'sms'
        ? `اطلاع‌رسانی پیامکی برای ${recipient} ثبت و ارسال شد.`
        : `ایمیل وضعیت سفارش برای ${recipient} ارسال شد.`
    );
  };

  const filteredRma = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rmaRequests.filter((r) => {
      if (rmaStatusFilter !== 'all' && r.status !== rmaStatusFilter) return false;
      if (!q) return true;
      return [r.id, r.orderId, r.orderTrackingCode, r.customerName, r.customerPhone, r.productName]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [rmaRequests, searchQuery, rmaStatusFilter]);

  const selectedRma =
    rmaRequests.find((r) => r.id === selectedRmaId) || filteredRma[0] || null;
  const pendingRmaCount = rmaRequests.filter(
    (r) => r.status !== 'completed' && r.status !== 'rejected'
  ).length;

  return (
    <div className="space-y-6">
      {/* Search, Sub-tab Switcher & Status Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              <AdminEditableText
                contentKey="admin.tab.orders.title"
                fallback="مدیریت سفارش‌ها، فاکتور و درخواست‌های مرجوعی/تعویض"
              />
            </h2>
            <p className="text-xs text-slate-500">
              جست‌وجو با شماره سفارش، کد رهگیری، نام خریدار و موبایل + بررسی درخواست‌های تعویض سایز و مرجوعی مشتریان
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {feedback && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{feedback}</span>
              </span>
            )}
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
              <button
                type="button"
                data-testid="orders-list-subtab"
                onClick={() => setViewMode('orders')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition ${
                  viewMode === 'orders' ? 'bg-[#0A1830] text-[#F5DFB5]' : 'text-slate-600'
                }`}
              >
                سفارش‌ها ({toPersianDigits(orders.length)})
              </button>
              <button
                type="button"
                data-testid="orders-rma-subtab"
                onClick={() => setViewMode('rma')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition inline-flex items-center gap-1.5 ${
                  viewMode === 'rma' ? 'bg-[#0A1830] text-[#F5DFB5]' : 'text-slate-600'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>مرجوعی و تعویض ({toPersianDigits(rmaRequests.length)})</span>
                {pendingRmaCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px]">
                    {toPersianDigits(pendingRmaCount)}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                viewMode === 'rma'
                  ? 'جست‌وجو شماره درخواست (RMA-...)، نام مشتری، موبایل یا نام محصول...'
                  : 'جست‌وجو شماره سفارش (SH-...)، کد پیگیری، نام خریدار یا شماره موبایل...'
              }
              className="w-full pr-9 pl-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:bg-white focus:border-[#0A1830] outline-none"
            />
          </div>
          {viewMode === 'orders' ? (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
              aria-label="فیلتر وضعیت سفارش"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800"
            >
              <option value="all">همه وضعیت‌ها ({toPersianDigits(orders.length)})</option>
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {ORDER_STATUS_LABELS[st]} (
                  {toPersianDigits(orders.filter((o) => o.status === st).length)})
                </option>
              ))}
            </select>
          ) : (
            <select
              value={rmaStatusFilter}
              onChange={(e) => setRmaStatusFilter(e.target.value as 'all' | RmaRequestStatus)}
              aria-label="فیلتر وضعیت مرجوعی"
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800"
            >
              <option value="all">همه درخواست‌ها ({toPersianDigits(rmaRequests.length)})</option>
              {ALL_RMA_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {RMA_STATUS_LABELS[st]} (
                  {toPersianDigits(rmaRequests.filter((r) => r.status === st).length)})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {viewMode === 'rma' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6" data-testid="admin-rma-panel">
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 max-h-[760px] overflow-y-auto">
            {filteredRma.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                هنوز درخواست مرجوعی یا تعویض سایزی ثبت نشده است.
              </p>
            ) : (
              filteredRma.map((r) => {
                const active = selectedRma?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    data-testid={`admin-rma-item-${r.id}`}
                    onClick={() => setSelectedRmaId(r.id)}
                    className={`w-full text-right p-3.5 rounded-xl border transition cursor-pointer space-y-1.5 ${
                      active
                        ? 'bg-[#0A1830] text-white border-[#0A1830]'
                        : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100 text-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-xs font-mono" dir="ltr">
                        #{r.id}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                          active
                            ? 'bg-white/15 text-[#F5DFB5]'
                            : 'bg-white border border-slate-200 text-slate-700'
                        }`}
                      >
                        {RMA_STATUS_LABELS[r.status]}
                      </span>
                    </div>
                    <p className="text-xs font-bold truncate">{r.productName}</p>
                    <div
                      className={`flex items-center justify-between text-[11px] ${
                        active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      <span>
                        {r.customerName} · {RMA_TYPE_LABELS[r.requestType]}
                      </span>
                      <span dir="ltr">{r.customerPhone}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="xl:col-span-7">
            {selectedRma ? (
              <AdminRmaInspector
                key={selectedRma.id}
                rma={selectedRma}
                authToken={authToken}
                onUpdated={(payload, msg) => {
                  onRmaUpdated?.(payload, msg);
                  notifySaved(msg);
                }}
              />
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                برای بررسی و تعیین وضعیت، یک درخواست را از لیست انتخاب کنید.
              </div>
            )}
          </div>
        </div>
      ) : (
        <>

      {/* Master-Detail Orders Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Orders List */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 max-h-[760px] overflow-y-auto">
          {filteredOrders.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">سفارشی مطابق فیلتر یافت نشد.</p>
          ) : (
            filteredOrders.map((o) => {
              const active = selectedOrder?.id === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setSelectedOrderId(o.id)}
                  className={`w-full text-right p-3.5 rounded-xl border transition cursor-pointer space-y-1.5 ${
                    active
                      ? 'bg-[#0A1830] text-white border-[#0A1830]'
                      : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-xs" dir="ltr">
                      #{o.id}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                        active ? 'bg-white/15 text-[#F5DFB5]' : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      {o.statusLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{o.buyerName || 'خریدار فروشگاه'}</span>
                    <span className="font-extrabold tabular-nums">{formatToman(o.total)}</span>
                  </div>
                  <div
                    className={`flex items-center justify-between text-[11px] ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    <span>کد پیگیری: {o.trackingCode}</span>
                    <span>{o.date}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Selected Order Inspector */}
        <div className="xl:col-span-7">
          {selectedOrder ? (
            <OrderDetailInspector
              key={selectedOrder.id}
              order={selectedOrder}
              authToken={authToken ?? undefined}
              onCardPaymentVerified={onCardPaymentVerified}
              onStatusChange={handleStatusChange}
              onSaveLogistics={handleSaveLogistics}
              onSendNotification={handleSendNotification}
              onOpenPrint={(mode) => setPrintMode(mode)}
              onRecordCancel={(reason) => {
                onUpdateOrder(
                  {
                    ...selectedOrder,
                    status: 'cancelled',
                    statusLabel: ORDER_STATUS_LABELS.cancelled,
                    cancelReason: reason.trim() || 'لغو توسط مدیریت فروشگاه',
                  },
                  selectedOrder.status !== 'cancelled' && selectedOrder.status !== 'returned'
                );
                notifySaved('سفارش لغو شد و موجودی اقلام به انبار بازگشت.');
              }}
              onRecordReturn={(reason) => {
                onUpdateOrder(
                  {
                    ...selectedOrder,
                    status: 'returned',
                    statusLabel: ORDER_STATUS_LABELS.returned,
                    paymentStatus: 'refunded',
                    refundAmount: selectedOrder.total,
                    returnReason: reason.trim() || 'درخواست مرجوعی و استرداد وجه',
                  },
                  selectedOrder.status !== 'cancelled' && selectedOrder.status !== 'returned'
                );
                notifySaved('مرجوعی ثبت شد، موجودی بازگشت و استرداد وجه اعمال گردید.');
              }}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
              {orders.length === 0
                ? 'هیچ سفارشی در سیستم ثبت نشده است.'
                : 'یک سفارش را از ستون سمت راست انتخاب کنید.'}
            </div>
          )}
        </div>
      </div>

      {/* Printable Invoice / Packing Slip Modal */}
      {printMode && selectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-extrabold text-slate-900">
                {printMode === 'invoice' ? 'پیش‌نمایش فاکتور رسمی فروش' : 'برچسب پستی و بسته‌بندی'}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A1830] text-white text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>چاپ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode(null)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  بستن
                </button>
              </div>
            </div>

            <div className="p-5 border border-slate-300 rounded-xl space-y-4 text-xs">
              <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                <div>
                  <p className="font-editorial text-xl font-bold text-[#0A1830]">SHĀM GALLERY</p>
                  <p className="text-slate-500">مزون و فروشگاه اینترنتی پوشاک لوکس شَـم گالری</p>
                </div>
                <div className="text-left space-y-1">
                  <p className="font-bold">شماره سفارش: {selectedOrder.id}</p>
                  <p>تاریخ: {selectedOrder.date}</p>
                  <p>کد رهگیری: {selectedOrder.trackingCode}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg">
                <div>
                  <p className="font-bold text-slate-900">گیرنده: {selectedOrder.buyerName || '—'}</p>
                  <p className="text-slate-600">تلفن: {selectedOrder.buyerPhone || '—'}</p>
                  <p className="text-slate-600">ایمیل: {selectedOrder.buyerEmail || '—'}</p>
                </div>
                <div>
                  <p className="font-bold text-slate-900">نشانی ارسال:</p>
                  <p className="text-slate-700">{selectedOrder.shippingAddress}</p>
                </div>
              </div>

              {printMode === 'invoice' && (
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-2">محصول</th>
                      <th className="py-2">رنگ / سایز</th>
                      <th className="py-2">تعداد</th>
                      <th className="py-2">مبلغ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedOrder.items || []).map((item, idx) => (
                      <tr key={idx} className="border-b border-slate-100">
                        <td className="py-2 font-bold">{item.name}</td>
                        <td className="py-2">
                          {item.colorLabel} · {item.size}
                        </td>
                        <td className="py-2 tabular-nums">{toPersianDigits(item.quantity)}</td>
                        <td className="py-2 tabular-nums">{formatToman(item.price * item.quantity)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              <div className="flex flex-wrap justify-between items-center pt-2 font-extrabold text-sm">
                <span>روش ارسال: {selectedOrder.shippingMethodName || selectedOrder.shippingCarrier || 'ارسال ویژه'}</span>
                <span>جمع کل قابل پرداخت: {formatToman(selectedOrder.total)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};

interface OrderDetailInspectorProps {
  order: OrderRecord;
  authToken?: string;
  onCardPaymentVerified?: (nextState: unknown, message: string) => void;
  onStatusChange: (order: OrderRecord, status: OrderStatus) => void;
  onSaveLogistics: (order: OrderRecord, postal: string, carrier: string, note: string) => void;
  onSendNotification: (order: OrderRecord, channel: 'sms' | 'email') => void;
  onOpenPrint: (mode: 'invoice' | 'label') => void;
  onRecordCancel: (reason: string) => void;
  onRecordReturn: (reason: string) => void;
}

const OrderDetailInspector: React.FC<OrderDetailInspectorProps> = ({
  order,
  authToken,
  onCardPaymentVerified,
  onStatusChange,
  onSaveLogistics,
  onSendNotification,
  onOpenPrint,
  onRecordCancel,
  onRecordReturn,
}) => {
  const [postalCode, setPostalCode] = useState(order.postalTrackingCode || '');
  const [carrier, setCarrier] = useState(order.shippingCarrier || 'پست پیشتاز / تیپاکس');
  const [notes, setNotes] = useState(order.internalNotes || '');
  const [cancelReason, setCancelReason] = useState(order.cancelReason || '');
  const [returnReason, setReturnReason] = useState(order.returnReason || '');
  const [cardReviewNote, setCardReviewNote] = useState(order.cardReviewNote || '');
  const [verifyingCard, setVerifyingCard] = useState(false);
  const [cardVerifyError, setCardVerifyError] = useState<string | null>(null);

  const isCardOrder = Boolean(
    order.cardReviewStatus ||
      order.cardReceiptImageUrl ||
      order.cardReceiptText ||
      order.paymentMethod?.includes('کارت')
  );

  const handleVerifyCardPayment = async (decision: 'approve' | 'reject') => {
    setCardVerifyError(null);
    setVerifyingCard(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken && authToken !== 'cookie-session') {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}/verify-card-payment`, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ decision, note: cardReviewNote.trim() || undefined }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        setCardVerifyError(json?.error || 'ثبت تایید یا رد فیش کارت‌به‌کارت ناموفق بود.');
        return;
      }
      if (json.state && onCardPaymentVerified) {
        onCardPaymentVerified(
          json.state,
          decision === 'approve'
            ? `تراکنش کارت‌به‌کارت سفارش #${order.id} تایید و امتیاز مشتری اعمال شد.`
            : `رسید کارت‌به‌کارت سفارش #${order.id} رد شد و موجودی انبار بازگردانده شد.`
        );
      } else {
        onStatusChange(order, decision === 'approve' ? 'paid' : 'cancelled');
      }
    } catch {
      setCardVerifyError('خطا در ارتباط با سرور برای بررسی فیش کارت‌به‌کارت.');
    } finally {
      setVerifyingCard(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">
            جزئیات سفارش <span dir="ltr">#{order.id}</span>
          </h3>
          <p className="text-xs text-slate-500">
            کد پیگیری داخلی: {order.trackingCode} · تراکنش: {order.transactionRef || '—'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenPrint('invoice')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>فاکتور</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenPrint('label')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>برچسب ارسال</span>
          </button>
        </div>
      </div>

      {/* Buyer & Payment Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
        <div className="space-y-1">
          <p className="font-extrabold text-slate-900">اطلاعات خریدار</p>
          <p>نام: {order.buyerName || '—'}</p>
          <p>موبایل: {order.buyerPhone || '—'}</p>
          <p>ایمیل: {order.buyerEmail || '—'}</p>
          <p className="text-slate-600 pt-1">نشانی: {order.shippingAddress}</p>
        </div>
        <div className="space-y-1">
          <p className="font-extrabold text-slate-900">اطلاعات پرداخت و مبلغ</p>
          <p>درگاه: {order.paymentMethod}</p>
          <p>
            وضعیت مالی:{' '}
            {order.paymentStatus === 'refunded'
              ? 'مسترد شده'
              : order.paymentStatus === 'paid'
              ? 'پرداخت موفق'
              : 'در انتظار تسویه'}
          </p>
          <p>تخفیف: {formatToman(order.discountAmount || 0)}</p>
          <p>هزینه ارسال: {formatToman(order.shippingCost || 0)}</p>
          <p className="font-extrabold text-slate-900 pt-1 tabular-nums">
            مبلغ نهایی: {formatToman(order.total)}
          </p>
        </div>
      </div>

      {/* Card-to-Card Receipt Review */}
      {isCardOrder && (
        <div
          data-testid="admin-card-receipt-panel"
          className="p-4 rounded-xl bg-amber-50/75 border border-amber-200 space-y-3 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-extrabold text-amber-950">بررسی و تایید دستی فیش کارت‌به‌کارت</p>
            <span
              className={`px-2.5 py-0.5 rounded-md font-bold ${
                order.cardReviewStatus === 'verified'
                  ? 'bg-emerald-100 text-emerald-800'
                  : order.cardReviewStatus === 'rejected'
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-amber-200 text-amber-950'
              }`}
            >
              {order.cardReviewStatus === 'verified'
                ? 'تاییدشده توسط مدیر'
                : order.cardReviewStatus === 'rejected'
                ? 'ردشده'
                : 'در انتظار تایید دستی مدیر'}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-start">
            {order.cardReceiptImageUrl && (
              <a
                href={order.cardReceiptImageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 block"
                title="مشاهده تصویر فیش در اندازه کامل"
              >
                <img
                  src={order.cardReceiptImageUrl}
                  alt="فیش کارت به کارت مشتری"
                  className="w-24 h-24 rounded-xl object-cover border border-amber-300 shadow-sm"
                />
              </a>
            )}
            <div className="flex-1 space-y-2 w-full">
              {order.cardReceiptText && (
                <p className="font-bold text-slate-900">
                  کد پیگیری / توضیح واریز مشتری: {order.cardReceiptText}
                </p>
              )}
              {order.cardVerifiedBy && (
                <p className="text-[11px] text-slate-600">
                  بررسی‌شده توسط: {order.cardVerifiedBy}{' '}
                  {order.cardVerifiedAt ? `(${order.cardVerifiedAt})` : ''}
                </p>
              )}
              <input
                type="text"
                value={cardReviewNote}
                onChange={(e) => setCardReviewNote(e.target.value)}
                placeholder="یادداشت بررسی (مثلاً تایید واریزی شبا / شماره پیگیری)..."
                className="w-full px-3 py-1.5 rounded-lg bg-white border border-amber-200"
              />
              {cardVerifyError && (
                <p className="text-[11px] text-rose-700 font-bold">{cardVerifyError}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={verifyingCard || order.cardReviewStatus === 'verified'}
                  onClick={() => void handleVerifyCardPayment('approve')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-700 text-white font-bold disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>تایید تراکنش کارت به کارت</span>
                </button>
                <button
                  type="button"
                  disabled={verifyingCard || order.cardReviewStatus === 'rejected'}
                  onClick={() => void handleVerifyCardPayment('reject')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold disabled:opacity-50 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>رد رسید واریزی</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Items */}
      <div className="space-y-2">
        <p className="text-xs font-extrabold text-slate-900">اقلام سفارش</p>
        <div className="space-y-1.5">
          {(order.items || []).map((item, i) => (
            <div
              key={i}
              className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 border border-slate-200"
            >
              <div>
                <span className="font-bold text-slate-900">{item.name}</span>
                <span className="text-slate-500 mr-2">
                  ({item.colorLabel} · سایز {item.size} × {toPersianDigits(item.quantity)})
                </span>
              </div>
              <span className="font-bold tabular-nums">{formatToman(item.price * item.quantity)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Status Workflow Selector */}
      <div className="space-y-2">
        <p id="order-status-label" className="block text-xs font-extrabold text-slate-900">
          تغییر وضعیت سفارش
        </p>
        <div role="group" aria-labelledby="order-status-label" className="flex flex-wrap gap-1.5">
          {ALL_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onStatusChange(order, st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border transition ${
                order.status === st
                  ? 'bg-[#0A1830] text-white border-[#0A1830]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {ORDER_STATUS_LABELS[st]}
            </button>
          ))}
        </div>
      </div>

      {/* Tracking Code, Carrier & Internal Notes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
        <div>
          <label className="block font-bold text-slate-700 mb-1">کد رهگیری پستی / تیپاکس</label>
          <input
            type="text"
            dir="ltr"
            value={postalCode}
            onChange={(e) => setPostalCode(e.target.value)}
            placeholder="POST-1405-..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-left"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">شرکت حمل‌ونقل</label>
          <input
            type="text"
            value={carrier}
            onChange={(e) => setCarrier(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block font-bold text-slate-700 mb-1">یادداشت داخلی مدیران</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="یادداشت ویژه بسته‌بندی، هماهنگی پیک یا پیگیری مشتری..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
          />
        </div>
        <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSaveLogistics(order, postalCode, carrier, notes)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A1830] text-white font-bold cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5 text-[#C99E67]" />
            <span>ذخیره اطلاعات ارسال و یادداشت</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSendNotification(order, 'sms')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>ارسال پیامک وضعیت</span>
            </button>
            <button
              type="button"
              onClick={() => onSendNotification(order, 'email')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-700 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>ارسال ایمیل</span>
            </button>
          </div>
        </div>
      </div>

      {/* Cancel / Return & Refund Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
        <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 space-y-2">
          <p className="font-bold text-rose-900">لغو سفارش با بازگشت موجودی</p>
          <input
            type="text"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="دلیل لغو سفارش..."
            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-rose-200"
          />
          <button
            type="button"
            onClick={() => {
              onRecordCancel(cancelReason);
              setCancelReason('');
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>لغو سفارش</span>
          </button>
        </div>

        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
          <p className="font-bold text-amber-900">ثبت مرجوعی و استرداد وجه</p>
          <input
            type="text"
            value={returnReason}
            onChange={(e) => setReturnReason(e.target.value)}
            placeholder="علت مرجوعی کالا..."
            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-amber-200"
          />
          <button
            type="button"
            onClick={() => {
              onRecordReturn(returnReason);
              setReturnReason('');
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-700 text-white font-bold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>ثبت مرجوعی و استرداد</span>
          </button>
        </div>
      </div>

      {/* Notification Log */}
      {order.notificationLogs && order.notificationLogs.length > 0 && (
        <div className="pt-2 border-t border-slate-100 space-y-1.5 text-[11px] text-slate-600">
          <p className="font-bold text-slate-800">تاریخچه اطلاع‌رسانی به خریدار:</p>
          {order.notificationLogs.slice(-4).map((log) => (
            <div key={log.id} className="flex justify-between gap-2 bg-slate-50 px-3 py-1.5 rounded-lg">
              <span>
                [{log.channel === 'sms' ? 'پیامک' : 'ایمیل'}] {log.message}
              </span>
              <span className="shrink-0 text-slate-400">{log.sentAt}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface AdminRmaInspectorProps {
  rma: RmaRequest;
  authToken?: string | null;
  onUpdated: (
    payload: { rmaRequests: RmaRequest[]; orders?: OrderRecord[]; products?: Product[] },
    message: string
  ) => void;
}

const AdminRmaInspector: React.FC<AdminRmaInspectorProps> = ({
  rma,
  authToken,
  onUpdated,
}) => {
  const [nextStatus, setNextStatus] = useState<RmaRequestStatus>(rma.status);
  const [adminNote, setAdminNote] = useState(rma.adminNote || '');
  const [refundAmount, setRefundAmount] = useState(String(rma.refundAmount ?? 0));
  const [restoreStock, setRestoreStock] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stage = resolveRmaLifecycleStage(rma.status);

  const handleSaveRma = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(authToken && authToken !== 'cookie-session'
          ? { Authorization: `Bearer ${authToken}` }
          : {}),
      };
      const res = await fetch(`/api/admin/rma/${encodeURIComponent(rma.id)}`, {
        method: 'PUT',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          status: nextStatus,
          adminNote: adminNote.trim(),
          refundAmount: Math.max(0, Number(refundAmount) || 0),
          restoreStock,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || 'خطا در به‌روزرسانی درخواست مرجوعی/تعویض.');
        return;
      }
      onUpdated(
        {
          rmaRequests: json.rmaRequests || [],
          orders: json.orders,
          products: json.products,
        },
        `درخواست #${rma.id} به «${RMA_STATUS_LABELS[nextStatus]}» به‌روزرسانی شد.`
      );
    } catch {
      setErrorMsg('خطا در ارتباط با سرور برای ذخیره وضعیت درخواست.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 text-xs"
      data-testid={`admin-rma-inspector-${rma.id}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">
            بررسی درخواست #{rma.id} — {RMA_TYPE_LABELS[rma.requestType]}
          </h3>
          <p className="text-slate-500 mt-0.5 tabular-nums">
            مشتری: <strong className="text-slate-800">{rma.customerName}</strong> (
            <span dir="ltr">{rma.customerPhone}</span>) · سفارش {rma.orderTrackingCode}
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#0A1830] text-[#F5DFB5] font-bold">
          {RMA_STATUS_LABELS[rma.status]}
        </span>
      </div>

      {/* Product & Exchange/Return Details */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
        {rma.imageUrl && (
          <a
            href={rma.imageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="sm:col-span-4 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 aspect-square block"
          >
            <img
              src={rma.imageUrl}
              alt={rma.productName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </a>
        )}
        <div className={`${rma.imageUrl ? 'sm:col-span-8' : 'sm:col-span-12'} p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5`}>
          <p className="text-sm font-extrabold text-slate-900">{rma.productName}</p>
          <p className="text-slate-600">
            کالای خریداری‌شده: رنگ <strong>{rma.currentColorLabel || 'استاندارد'}</strong> · سایز{' '}
            <strong>{rma.currentSize}</strong> · تعداد {toPersianDigits(rma.quantity)}
          </p>
          {rma.requestType === 'exchange' ? (
            <p className="font-bold text-[#0A1830]">
              درخواست تعویض به:{' '}
              {rma.desiredSize ? `سایز ${rma.desiredSize}` : ''}{' '}
              {rma.desiredColorLabel ? `· رنگ ${rma.desiredColorLabel}` : ''}
            </p>
          ) : (
            <p className="font-bold text-emerald-700 tabular-nums">
              مبلغ پیشنهادی استرداد: {formatToman(rma.refundAmount || 0)}
            </p>
          )}
          <p>
            علت مشتری: <strong className="text-slate-900">{rma.reason}</strong>
          </p>
          {rma.customerNote && (
            <p className="text-slate-600">توضیح مشتری: {rma.customerNote}</p>
          )}
        </div>
      </div>

      {/* Progress Stage */}
      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
        {stage.isRejected ? (
          <p className="font-bold text-rose-700">این درخواست رد شده است.</p>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {stage.steps.map((st, idx) => (
              <div key={st.key} className="space-y-1 text-center">
                <div
                  className={`h-1.5 rounded-full ${
                    idx <= stage.currentStepIndex ? 'bg-[#0A1830]' : 'bg-slate-200'
                  }`}
                />
                <p
                  className={`text-[10px] ${
                    idx <= stage.currentStepIndex ? 'font-bold text-slate-900' : 'text-slate-400'
                  }`}
                >
                  {st.label}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Admin Controls */}
      <div className="space-y-3 pt-2 border-t border-slate-100">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="font-bold text-slate-800">وضعیت جدید درخواست</span>
            <select
              data-testid="admin-rma-status-select"
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value as RmaRequestStatus)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              {ALL_RMA_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {RMA_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-bold text-slate-800">مبلغ عودت / ما‌به‌التفاوت (تومان)</span>
            <input
              type="number"
              min={0}
              value={refundAmount}
              onChange={(e) => setRefundAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 tabular-nums font-bold"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="font-bold text-slate-800">پاسخ کارشناس (قابل نمایش در پنل مشتری)</span>
          <textarea
            rows={2}
            data-testid="admin-rma-note-input"
            value={adminNote}
            onChange={(e) => setAdminNote(e.target.value)}
            placeholder="مثلاً: بسته جهت تعویض سایز ارسال شد یا کد رهگیری پستی تعویض..."
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
          />
        </label>

        {!rma.stockRestored && nextStatus === 'completed' && (
          <label className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 font-bold text-amber-950 cursor-pointer">
            <input
              type="checkbox"
              checked={restoreStock}
              onChange={(e) => setRestoreStock(e.target.checked)}
              className="accent-[#0A1830]"
            />
            <span>بازگردانی موجودی کالا به انبار و ثبت وضعیت «مرجوع‌شده» روی سفارش (در صورت عودت وجه)</span>
          </label>
        )}

        {errorMsg && (
          <p className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">
            {errorMsg}
          </p>
        )}

        <button
          type="button"
          disabled={saving}
          data-testid="admin-rma-save-btn"
          onClick={() => void handleSaveRma()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0A1830] text-[#F5DFB5] font-extrabold cursor-pointer disabled:opacity-50"
        >
          <CheckCircle2 className="w-4 h-4 text-[#C99E67]" />
          <span>{saving ? 'در حال ثبت...' : 'ذخیره وضعیت و اطلاع به مشتری'}</span>
        </button>
      </div>

      {rma.timeline && rma.timeline.length > 0 && (
        <div className="pt-3 border-t border-slate-100 space-y-1.5">
          <p className="font-bold text-slate-800">تاریخچه پیگیری درخواست:</p>
          {rma.timeline.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 text-[11px]"
            >
              <span>
                <strong className="text-slate-900">{t.label}</strong>
                {t.note ? ` — ${t.note}` : ''} ({t.actor})
              </span>
              <span className="text-slate-400 tabular-nums">{t.time}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
