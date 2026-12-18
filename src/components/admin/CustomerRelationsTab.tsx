import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  Archive,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FolderOpen,
  Mail,
  MessageSquare,
  Package,
  Send,
  Star,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import {
  ContactMessage,
  ManagedUser,
  NewsletterSubscriber,
  OrderRecord,
  Product,
  ProductReview,
  SupportTicket,
} from '../../types/store';
import { downloadStyledRtlExcel } from '../../utils/excelExport';
import {
  computeUnreadReviewsSummary,
  formatPersianDate,
  formatToman,
  isReviewUnreadForAdmin,
  normalizePhoneNumber,
  ORDER_STATUS_LABELS,
  partitionAndSortTicketsByDate,
  toPersianDigits,
} from '../../utils/storeLogic';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';

interface CustomerRelationsTabProps {
  contactMessages: ContactMessage[];
  tickets: SupportTicket[];
  newsletterSubscribers: NewsletterSubscriber[];
  products: Product[];
  staffUsers: ManagedUser[];
  orders?: OrderRecord[];
  onUpdateContactMessages: (next: ContactMessage[], summary: string) => void;
  onUpdateTickets: (next: SupportTicket[], summary: string) => void;
  onUpdateSubscribers: (next: NewsletterSubscriber[], summary: string) => void;
  onUpdateProducts: (next: Product[], summary: string) => void;
}

type RelationsSubTab = 'inbox' | 'newsletter' | 'reviews';

const TICKET_STATUS_META: Record<SupportTicket['status'], { label: string; badgeClass: string }> = {
  open: { label: 'در انتظار پاسخ', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  in_progress: { label: 'در حال پیگیری', badgeClass: 'bg-sky-50 text-sky-800 border-sky-200' },
  answered: { label: 'پاسخ داده‌شده', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  closed: { label: 'بسته‌شده / بایگانی', badgeClass: 'bg-slate-200 text-slate-700 border-slate-300' },
};

export const CustomerRelationsTab: React.FC<CustomerRelationsTabProps> = ({
  contactMessages,
  tickets,
  newsletterSubscribers,
  products,
  staffUsers,
  orders = [],
  onUpdateContactMessages,
  onUpdateTickets,
  onUpdateSubscribers,
  onUpdateProducts,
}) => {
  const [subTab, setSubTab] = useState<RelationsSubTab>('inbox');
  const [ticketViewMode, setTicketViewMode] = useState<'active' | 'archive'>('active');
  const [selectedReviewCategory, setSelectedReviewCategory] = useState<string>('all');
  const [selectedReviewProductId, setSelectedReviewProductId] = useState<string>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [broadcastSubject, setBroadcastSubject] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [broadcastSegment, setBroadcastSegment] = useState<'all' | 'general' | 'vip' | 'campaign'>('all');
  const [feedback, setFeedback] = useState<string | null>(null);

  const findLinkedOrders = (criteria: {
    userId?: string;
    email?: string;
    phone?: string;
    trackingCode?: string;
  }): OrderRecord[] => {
    const cleanEmail = (criteria.email || '').trim().toLowerCase();
    const cleanPhone = normalizePhoneNumber(criteria.phone || '');
    const cleanTracking = (criteria.trackingCode || '').trim().toLowerCase();
    return orders.filter((o) => {
      if (cleanTracking && (o.trackingCode.toLowerCase() === cleanTracking || (o.postalTrackingCode || '').toLowerCase() === cleanTracking)) {
        return true;
      }
      if (criteria.userId && o.buyerUserId && o.buyerUserId === criteria.userId) return true;
      if (cleanEmail && o.buyerEmail && o.buyerEmail.trim().toLowerCase() === cleanEmail) return true;
      if (cleanPhone && o.buyerPhone && normalizePhoneNumber(o.buyerPhone) === cleanPhone) return true;
      return false;
    });
  };

  const unreadSummary = useMemo(() => computeUnreadReviewsSummary(products), [products]);
  const ticketPartitions = useMemo(() => partitionAndSortTicketsByDate(tickets), [tickets]);

  const allReviews = useMemo(() => {
    const list: Array<{ product: Product; review: ProductReview }> = [];
    for (const p of products) {
      for (const r of p.reviews || []) {
        list.push({ product: p, review: r });
      }
    }
    return list;
  }, [products]);

  const categoryProductsWithReviews = useMemo(() => {
    return products.filter((p) => {
      const hasReviews = (p.reviews || []).length > 0;
      if (!hasReviews) return false;
      if (selectedReviewCategory !== 'all' && String(p.category) !== selectedReviewCategory) {
        return false;
      }
      return true;
    });
  }, [products, selectedReviewCategory]);

  const visibleReviews = useMemo(() => {
    return allReviews.filter(({ product }) => {
      if (
        selectedReviewCategory !== 'all' &&
        String(product.category) !== selectedReviewCategory
      ) {
        return false;
      }
      if (selectedReviewProductId !== 'all' && product.id !== selectedReviewProductId) {
        return false;
      }
      return true;
    });
  }, [allReviews, selectedReviewCategory, selectedReviewProductId]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleReplyContact = (msg: ContactMessage) => {
    const reply = (replyDrafts[msg.id] || '').trim();
    if (!reply) return;
    onUpdateContactMessages(
      contactMessages.map((c) =>
        c.id === msg.id ? { ...c, status: 'answered', adminReply: reply } : c
      ),
      `پاسخ به پیام تماس ${msg.name}`
    );
    setReplyDrafts((p) => ({ ...p, [msg.id]: '' }));
    notify(`پاسخ برای ${msg.name} ثبت شد.`);
  };

  const handleReplyTicket = (t: SupportTicket) => {
    const reply = (replyDrafts[t.id] || '').trim();
    if (!reply) return;
    const nextStatus: SupportTicket['status'] = t.status === 'closed' ? 'closed' : 'answered';
    onUpdateTickets(
      tickets.map((tk) =>
        tk.id === t.id
          ? {
              ...tk,
              status: nextStatus,
              statusLabel: TICKET_STATUS_META[nextStatus].label,
              updatedAt: 'هم‌اکنون',
              messages: [
                ...(tk.messages || []),
                {
                  id: `msg-${Date.now()}`,
                  sender: 'support',
                  senderName: 'پشتیبانی شَـم گالری',
                  text: reply,
                  time: 'هم‌اکنون',
                },
              ],
            }
          : tk
      ),
      `پاسخ به تیکت پشتیبانی #${t.id}`
    );
    setReplyDrafts((p) => ({ ...p, [t.id]: '' }));
    notify(`پاسخ در تیکت #${t.id} ثبت شد.`);
  };

  const handleChangeTicketStatus = (t: SupportTicket, nextStatus: SupportTicket['status']) => {
    const todayFa = formatPersianDate();
    onUpdateTickets(
      tickets.map((tk) =>
        tk.id === t.id
          ? {
              ...tk,
              status: nextStatus,
              statusLabel: TICKET_STATUS_META[nextStatus].label,
              updatedAt: todayFa,
              archivedAt:
                nextStatus === 'closed' ? tk.archivedAt || todayFa : undefined,
            }
          : tk
      ),
      `تغییر وضعیت تیکت #${t.id} به ${TICKET_STATUS_META[nextStatus].label}`
    );
    notify(
      nextStatus === 'closed'
        ? `تیکت #${t.id} بسته شد و به بایگانی منتقل گردید.`
        : `وضعیت تیکت #${t.id} به «${TICKET_STATUS_META[nextStatus].label}» تغییر یافت.`
    );
  };

  const handleMarkReviewRead = (productId: string, reviewId: string) => {
    const targetProduct = products.find((p) => p.id === productId);
    const targetReview = targetProduct?.reviews?.find((r) => r.id === reviewId);
    if (!targetReview || !isReviewUnreadForAdmin(targetReview)) return;
    const nextProducts = products.map((p) => {
      if (p.id !== productId) return p;
      return {
        ...p,
        reviews: (p.reviews || []).map((r) =>
          r.id === reviewId ? { ...r, isReadByAdmin: true } : r
        ),
      };
    });
    onUpdateProducts(nextProducts, `علامت‌گذاری نظر ${targetReview.author} به عنوان خوانده‌شده`);
  };

  const handleModerateReview = (
    productId: string,
    reviewId: string,
    status: 'approved' | 'rejected' | 'spam',
    adminReply?: string
  ) => {
    const nextProducts = products.map((p) => {
      if (p.id !== productId) return p;
      return {
        ...p,
        reviews: (p.reviews || []).map((r) =>
          r.id === reviewId
            ? { ...r, status, isReadByAdmin: true, adminReply: adminReply ?? r.adminReply }
            : r
        ),
      };
    });
    onUpdateProducts(nextProducts, `تغییر وضعیت دیدگاه محصول به ${status}`);
    notify('وضعیت دیدگاه با موفقیت به‌روزرسانی شد.');
  };

  const renderTicketCard = (t: SupportTicket) => {
    const linkedOrders = findLinkedOrders({
      userId: t.userId,
      email: t.userEmail,
      phone: t.userPhone,
      trackingCode: t.orderTrackingCode,
    });
    const statusMeta = TICKET_STATUS_META[t.status] || TICKET_STATUS_META.open;
    return (
      <div
        key={t.id}
        data-testid={`admin-ticket-card-${t.id}`}
        className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-extrabold text-slate-900">
            #{t.id} — {t.subject}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label={`وضعیت تیکت ${t.id}`}
              value={t.status}
              onChange={(e) =>
                handleChangeTicketStatus(t, e.target.value as SupportTicket['status'])
              }
              className={`px-2.5 py-1 rounded-lg border font-bold text-[11px] cursor-pointer ${statusMeta.badgeClass}`}
            >
              <option value="open">در انتظار پاسخ</option>
              <option value="in_progress">در حال پیگیری</option>
              <option value="answered">پاسخ داده‌شده</option>
              <option value="closed">بسته‌شده / بایگانی</option>
            </select>
            {t.status !== 'closed' && (
              <button
                type="button"
                onClick={() => handleChangeTicketStatus(t, 'closed')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer"
              >
                <Archive className="w-3 h-3" />
                <span>بستن و بایگانی</span>
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 text-[11px]">
          <span>
            {t.userName} ({t.userEmail || t.userPhone || 'بدون ایمیل'})
            {t.userPhone && t.userEmail ? ` · ${t.userPhone}` : ''}
            {t.orderTrackingCode ? ` · کد پیگیری: ${t.orderTrackingCode}` : ''}
          </span>
          <span>
            ثبت: {t.createdAt} {t.archivedAt ? `· بایگانی: ${t.archivedAt}` : ''}
          </span>
        </div>
        {linkedOrders.length > 0 && (
          <div className="p-2 rounded-lg bg-[#FAF5EC] border border-[#C99E67]/30 flex flex-wrap items-center gap-1.5 text-[11px] text-[#142542]">
            <Package className="w-3.5 h-3.5 text-[#A87D47] shrink-0" />
            <span className="font-bold">سوابق سفارش و ارسال مشتری:</span>
            {linkedOrders.slice(0, 3).map((ord) => (
              <span
                key={ord.id}
                className="px-2 py-0.5 rounded bg-white border border-[#C99E67]/30 font-mono"
              >
                #{ord.trackingCode} · {formatToman(ord.total)} · {ORDER_STATUS_LABELS[ord.status] || ord.statusLabel}
                {ord.postalTrackingCode ? ` · رهگیری پستی: ${ord.postalTrackingCode}` : ''}
              </span>
            ))}
          </div>
        )}
        <div className="space-y-1 max-h-32 overflow-y-auto">
          {(t.messages || []).map((m) => (
            <div
              key={m.id}
              className={`p-2 rounded-lg ${
                m.sender === 'support' ? 'bg-emerald-50 text-emerald-900' : 'bg-white border border-slate-200'
              }`}
            >
              <strong>{m.senderName}:</strong> {m.text}
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={replyDrafts[t.id] || ''}
            onChange={(e) => setReplyDrafts((p) => ({ ...p, [t.id]: e.target.value }))}
            placeholder="پاسخ کارشناس پشتیبانی..."
            className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
          />
          <button
            type="button"
            onClick={() => handleReplyTicket(t)}
            className="px-3 py-1.5 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer"
          >
            ارسال
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="w-full pb-2 mb-1 border-b border-slate-100">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#0A1830]" />
            <AdminEditableText
              contentKey="admin.tab.relations.title"
              fallback="تیکت‌های پشتیبانی، پیام‌ها و نظرات مشتریان"
            />
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('inbox')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              subTab === 'inbox'
                ? 'bg-[#0A1830] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#C99E67]" />
            <span>پیام‌های تماس و تیکت‌ها ({toPersianDigits(contactMessages.length + tickets.length)})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('newsletter')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              subTab === 'newsletter'
                ? 'bg-[#0A1830] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Mail className="w-3.5 h-3.5 text-[#C99E67]" />
            <span>خبرنامه فوتر ({toPersianDigits(newsletterSubscribers.length)})</span>
          </button>

          <button
            type="button"
            data-testid="relations-subtab-reviews"
            onClick={() => setSubTab('reviews')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              subTab === 'reviews'
                ? 'bg-[#0A1830] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Star className="w-3.5 h-3.5 text-[#C99E67]" />
            <span>نظرات محصولات ({toPersianDigits(allReviews.length)})</span>
            {unreadSummary.totalUnread > 0 && (
              <span
                data-testid="reviews-total-unread-badge"
                className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold tabular-nums"
              >
                {toPersianDigits(unreadSummary.totalUnread)}
              </span>
            )}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {feedback && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{feedback}</span>
            </span>
          )}
        </div>
      </div>

      {/* Subtab 1: Contact Form Messages & Support Tickets */}
      {subTab === 'inbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          {/* Contact Messages */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 h-fit">
            <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
              پیام‌های دریافتی از فرم «تماس با ما»
            </h3>
            {contactMessages.length === 0 && (
              <p className="text-slate-500 py-4 text-center">پیامی از فرم تماس ثبت نشده است.</p>
            )}
            {contactMessages.map((msg) => {
              const linkedOrders = findLinkedOrders({
                userId: msg.userId,
                email: msg.email,
                phone: msg.phone,
              });
              return (
                <div key={msg.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-slate-900">
                      {msg.name} — {msg.subject}
                    </span>
                    <select
                      value={msg.status}
                      onChange={(e) =>
                        onUpdateContactMessages(
                          contactMessages.map((c) =>
                            c.id === msg.id
                              ? { ...c, status: e.target.value as ContactMessage['status'] }
                              : c
                          ),
                          `تغییر وضعیت پیام ${msg.name}`
                        )
                      }
                      className="px-2 py-1 rounded-lg bg-white border border-slate-200 font-bold"
                    >
                      <option value="new">جدید</option>
                      <option value="reviewing">در حال بررسی</option>
                      <option value="answered">پاسخ داده‌شده</option>
                      <option value="closed">بسته‌شده</option>
                    </select>
                  </div>
                  <p className="text-slate-500" dir="ltr">
                    {msg.email || 'بدون ایمیل'} {msg.phone ? `· ${msg.phone}` : ''}
                  </p>
                  {linkedOrders.length > 0 && (
                    <div className="p-2 rounded-lg bg-[#FAF5EC] border border-[#C99E67]/30 flex flex-wrap items-center gap-1.5 text-[11px] text-[#142542]">
                      <Package className="w-3.5 h-3.5 text-[#A87D47] shrink-0" />
                      <span className="font-bold">سفارش‌های متصل ({toPersianDigits(linkedOrders.length)}):</span>
                      {linkedOrders.slice(0, 3).map((ord) => (
                        <span
                          key={ord.id}
                          className="px-2 py-0.5 rounded bg-white border border-[#C99E67]/30 font-mono"
                        >
                          #{ord.trackingCode} · {ORDER_STATUS_LABELS[ord.status] || ord.statusLabel}
                          {ord.postalTrackingCode ? ` (مرسوله: ${ord.postalTrackingCode})` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="text-slate-800 leading-relaxed">{msg.message}</p>
                  <div className="flex items-center gap-2">
                    <select
                      value={msg.assignedAdminId || ''}
                      onChange={(e) =>
                        onUpdateContactMessages(
                          contactMessages.map((c) =>
                            c.id === msg.id ? { ...c, assignedAdminId: e.target.value || undefined } : c
                          ),
                          `ارجاع پیام به کارشناس`
                        )
                      }
                      className="px-2 py-1 rounded-lg bg-white border border-slate-200"
                    >
                      <option value="">ارجاع به مدیر...</option>
                      {staffUsers.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  {msg.adminReply && (
                    <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900">
                      پاسخ ثبت‌شده: {msg.adminReply}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={replyDrafts[msg.id] || ''}
                      onChange={(e) => setReplyDrafts((p) => ({ ...p, [msg.id]: e.target.value }))}
                      placeholder="نوشتن پاسخ مدیر..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => handleReplyContact(msg)}
                      className="px-3 py-1.5 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer"
                    >
                      ارسال پاسخ
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Support Tickets: Separated into Active (including در حال پیگیری) and Date-Grouped Archive */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <h3 className="text-sm font-extrabold text-slate-900">
                تیکت‌های پشتیبانی و بایگانی مشتریان
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="admin-tickets-active-tab"
                  onClick={() => setTicketViewMode('active')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    ticketViewMode === 'active'
                      ? 'bg-[#0A1830] text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 text-[#C99E67]" />
                  <span>
                    تیکت‌های باز و در حال پیگیری ({toPersianDigits(ticketPartitions.activeTickets.length)})
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="admin-tickets-archive-tab"
                  onClick={() => setTicketViewMode('archive')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    ticketViewMode === 'archive'
                      ? 'bg-[#0A1830] text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5 text-[#C99E67]" />
                  <span>
                    بایگانی به تفکیک تاریخ ({toPersianDigits(ticketPartitions.archivedTickets.length)})
                  </span>
                </button>
              </div>
            </div>

            {ticketViewMode === 'active' ? (
              ticketPartitions.activeTickets.length === 0 ? (
                <p className="text-slate-500 py-6 text-center">
                  تیکت باز یا در حال پیگیری وجود ندارد.
                </p>
              ) : (
                <div className="space-y-3">
                  {ticketPartitions.activeTickets.map((t) => renderTicketCard(t))}
                </div>
              )
            ) : ticketPartitions.archivedByDate.length === 0 ? (
              <p className="text-slate-500 py-6 text-center">
                هنوز تیکتی در بایگانی ثبت نشده است. با بستن هر تیکت، به تفکیک تاریخ در این بخش ذخیره می‌شود.
              </p>
            ) : (
              <div className="space-y-4">
                {ticketPartitions.archivedByDate.map((grp) => (
                  <div key={grp.dateLabel} className="space-y-2">
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FAF5EC] border border-[#C99E67]/30 text-[#142542] font-bold">
                      <Calendar className="w-3.5 h-3.5 text-[#A87D47]" />
                      <span>تاریخ: {grp.dateLabel}</span>
                      <span className="text-[11px] text-[#526583] mr-auto">
                        {toPersianDigits(grp.items.length)} تیکت بایگانی‌شده
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {grp.items.map((t) => renderTicketCard(t))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtab 2: Newsletter Subscribers & Broadcast */}
      {subTab === 'newsletter' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-extrabold text-slate-900">
                فهرست اعضای خبرنامه ({toPersianDigits(newsletterSubscribers.length)})
              </h3>
              <button
                type="button"
                onClick={() => {
                  const rows = newsletterSubscribers.map((n) => [
                    n.email,
                    n.segment,
                    n.status,
                    n.subscribedAt,
                  ]);
                  downloadStyledRtlExcel(
                    'sham-newsletter-subscribers.xls',
                    [
                      {
                        name: 'اعضای خبرنامه',
                        headers: ['ایمیل', 'گروه', 'وضعیت', 'تاریخ عضویت'],
                        rows,
                      },
                    ],
                    'لیست اعضای خبرنامه شَـم گالری'
                  );
                  notify('فایل اکسل اعضای خبرنامه دانلود شد.');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>خروجی اکسل (Excel)</span>
              </button>
            </div>
            <div className="space-y-2">
              {newsletterSubscribers.length === 0 && (
                <p className="text-slate-500 py-4 text-center">هنوز عضوی در خبرنامه ثبت نشده است.</p>
              )}
              {newsletterSubscribers.map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div>
                    <p className="font-bold text-slate-900" dir="ltr">
                      {sub.email}
                    </p>
                    <p className="text-slate-500">عضویت: {sub.subscribedAt}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={sub.segment}
                      onChange={(e) =>
                        onUpdateSubscribers(
                          newsletterSubscribers.map((x) =>
                            x.id === sub.id
                              ? { ...x, segment: e.target.value as NewsletterSubscriber['segment'] }
                              : x
                          ),
                          `تغییر گروه عضو خبرنامه`
                        )
                      }
                      className="px-2 py-1 rounded-lg bg-white border border-slate-200 font-bold"
                    >
                      <option value="general">عمومی</option>
                      <option value="vip">VIP</option>
                      <option value="campaign">کمپین</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSubscribers(
                          newsletterSubscribers.map((x) =>
                            x.id === sub.id
                              ? {
                                  ...x,
                                  status: x.status === 'subscribed' ? 'unsubscribed' : 'subscribed',
                                }
                              : x
                          ),
                          `تغییر وضعیت اشتراک خبرنامه`
                        )
                      }
                      className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                        sub.status === 'subscribed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {sub.status === 'subscribed' ? 'عضو فعال' : 'لغو شده'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!broadcastSubject.trim() || !broadcastBody.trim()) return;
              const recipients = newsletterSubscribers.filter(
                (n) =>
                  n.status === 'subscribed' &&
                  (broadcastSegment === 'all' || n.segment === broadcastSegment)
              );
              setBroadcastSubject('');
              setBroadcastBody('');
              notify(
                `کمپین ایمیلی برای ${toPersianDigits(recipients.length)} عضو فعال خبرنامه ارسال شد.`
              );
            }}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
              ارسال ایمیل کمپین به اعضای خبرنامه
            </h3>
            <select
              value={broadcastSegment}
              onChange={(e) => setBroadcastSegment(e.target.value as typeof broadcastSegment)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              <option value="all">همه اعضای فعال</option>
              <option value="vip">گروه VIP</option>
              <option value="campaign">کمپین‌های فصلی</option>
              <option value="general">عمومی</option>
            </select>
            <input
              type="text"
              value={broadcastSubject}
              onChange={(e) => setBroadcastSubject(e.target.value)}
              placeholder="موضوع ایمیل کمپین..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
            <textarea
              rows={4}
              value={broadcastBody}
              onChange={(e) => setBroadcastBody(e.target.value)}
              placeholder="متن معرفی کالکشن یا کد تخفیف..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#0A1830] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#C99E67]" />
              <span>ارسال کمپین خبرنامه</span>
            </button>
          </form>
        </div>
      )}

      {/* Subtab 3: Categorized Product Reviews Moderation with Red Unread Badges */}
      {subTab === 'reviews' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                مدیریت نظرات محصولات به تفکیک دسته‌بندی و کالا
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                تعداد نظرات خوانده‌نشده روی هر دسته‌بندی و محصول با نشانگر قرمز نمایش داده می‌شود و با مشاهده یا تایید هر نظر کسر می‌گردد.
              </p>
            </div>
            {unreadSummary.totalUnread > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-extrabold">
                <span>کل نظرات خوانده‌نشده:</span>
                <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] tabular-nums">
                  {toPersianDigits(unreadSummary.totalUnread)}
                </span>
              </span>
            )}
          </div>

          {/* Category Filter Strip with Red Unread Badges */}
          <div className="space-y-2">
            <p className="font-bold text-slate-700 flex items-center gap-1.5">
              <FolderOpen className="w-3.5 h-3.5 text-[#A87D47]" />
              <span>تفکیک بر اساس دسته‌بندی:</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedReviewCategory('all');
                  setSelectedReviewProductId('all');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                  selectedReviewCategory === 'all'
                    ? 'bg-[#0A1830] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span>همه دسته‌ها ({toPersianDigits(allReviews.length)})</span>
                {unreadSummary.totalUnread > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] tabular-nums">
                    {toPersianDigits(unreadSummary.totalUnread)}
                  </span>
                )}
              </button>

              {Object.entries(unreadSummary.byCategory).map(([catKey, info]) => (
                <button
                  key={catKey}
                  type="button"
                  data-testid={`reviews-category-pill-${catKey}`}
                  onClick={() => {
                    setSelectedReviewCategory(catKey);
                    setSelectedReviewProductId('all');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                    selectedReviewCategory === catKey
                      ? 'bg-[#0A1830] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <span>
                    {info.label} ({toPersianDigits(info.total)})
                  </span>
                  {info.unread > 0 && (
                    <span
                      data-testid={`reviews-cat-unread-${catKey}`}
                      className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold tabular-nums"
                    >
                      {toPersianDigits(info.unread)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Product Filter Strip within Selected Category */}
          {categoryProductsWithReviews.length > 0 && (
            <div className="space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="font-bold text-slate-700">تفکیک بر اساس محصول:</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedReviewProductId('all')}
                  className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    selectedReviewProductId === 'all'
                      ? 'bg-[#C99E67] text-[#0A1830]'
                      : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  همه محصولات این بخش
                </button>
                {categoryProductsWithReviews.map((prod) => {
                  const pInfo = unreadSummary.byProduct[prod.id];
                  const unreadCount = pInfo?.unread || 0;
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      data-testid={`reviews-product-pill-${prod.id}`}
                      onClick={() => setSelectedReviewProductId(prod.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                        selectedReviewProductId === prod.id
                          ? 'bg-[#C99E67] text-[#0A1830]'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span>
                        {prod.name} ({toPersianDigits(pInfo?.total || 0)})
                      </span>
                      {unreadCount > 0 && (
                        <span
                          data-testid={`reviews-product-unread-${prod.id}`}
                          className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold tabular-nums"
                        >
                          {toPersianDigits(unreadCount)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {visibleReviews.length === 0 ? (
            <p className="text-slate-500 py-4 text-center">
              هیچ دیدگاهی در دسته‌بندی یا محصول انتخاب‌شده ثبت نشده است.
            </p>
          ) : (
            <div className="space-y-3">
              {visibleReviews.map(({ product, review }) => {
                const st = review.status || 'approved';
                const unread = isReviewUnreadForAdmin(review);
                return (
                  <div
                    key={review.id}
                    data-testid={`review-card-${review.id}`}
                    onClick={() => {
                      if (unread) handleMarkReviewRead(product.id, review.id);
                    }}
                    className={`p-3.5 rounded-xl border space-y-2 transition ${
                      unread
                        ? 'bg-rose-50/50 border-rose-300 ring-1 ring-rose-200 cursor-pointer'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {unread && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold">
                            <span>خوانده‌نشده</span>
                          </span>
                        )}
                        <span className="font-extrabold text-slate-900">{review.author}</span>
                        <span className="text-slate-500">
                          برای «{product.name}» ({product.categoryLabel || product.category}) · امتیاز{' '}
                          {toPersianDigits(review.rating)}/۵
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            st === 'approved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : st === 'pending'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {st === 'approved'
                            ? 'تاییدشده'
                            : st === 'pending'
                              ? 'در انتظار تایید'
                              : st === 'spam'
                                ? 'اسپم'
                                : 'ردشده'}
                        </span>
                        {unread && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMarkReviewRead(product.id, review.id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-rose-300 text-rose-700 font-bold cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>مشاهده و کسر از خوانده‌نشده</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleModerateReview(product.id, review.id, 'approved');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                        >
                          <ThumbsUp className="w-3 h-3" />
                          <span>تایید</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleModerateReview(product.id, review.id, 'rejected');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 text-slate-800 font-bold cursor-pointer"
                        >
                          <ThumbsDown className="w-3 h-3" />
                          <span>رد</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleModerateReview(product.id, review.id, 'spam');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                        >
                          <AlertOctagon className="w-3 h-3" />
                          <span>اسپم</span>
                        </button>
                      </div>
                    </div>
                    <p className="text-slate-800">{review.comment}</p>
                    {review.adminReply && (
                      <p className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700">
                        پاسخ مدیر: {review.adminReply}
                      </p>
                    )}
                    <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="text"
                        value={replyDrafts[review.id] || ''}
                        onChange={(e) => setReplyDrafts((p) => ({ ...p, [review.id]: e.target.value }))}
                        placeholder="نوشتن پاسخ رسمی مدیر زیر این نظر..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const txt = (replyDrafts[review.id] || '').trim();
                          if (!txt) return;
                          handleModerateReview(product.id, review.id, 'approved', txt);
                          setReplyDrafts((p) => ({ ...p, [review.id]: '' }));
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer"
                      >
                        ثبت پاسخ
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

