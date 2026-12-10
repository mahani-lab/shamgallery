import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Mail,
  MessageSquare,
  Send,
  Star,
  ThumbsDown,
  ThumbsUp,
  AlertOctagon,
} from 'lucide-react';
import {
  ContactMessage,
  ManagedUser,
  NewsletterSubscriber,
  Product,
  ProductReview,
  SupportTicket,
} from '../../types/store';
import { downloadStyledRtlExcel } from '../../utils/excelExport';
import { toPersianDigits } from '../../utils/storeLogic';
import { ResetSectionButton } from './ResetSectionButton';

interface CustomerRelationsTabProps {
  contactMessages: ContactMessage[];
  tickets: SupportTicket[];
  newsletterSubscribers: NewsletterSubscriber[];
  products: Product[];
  staffUsers: ManagedUser[];
  onUpdateContactMessages: (next: ContactMessage[], summary: string) => void;
  onUpdateTickets: (next: SupportTicket[], summary: string) => void;
  onUpdateSubscribers: (next: NewsletterSubscriber[], summary: string) => void;
  onUpdateProducts: (next: Product[], summary: string) => void;
  onResetStats?: () => void | Promise<void>;
}

type RelationsSubTab = 'inbox' | 'newsletter' | 'reviews';

export const CustomerRelationsTab: React.FC<CustomerRelationsTabProps> = ({
  contactMessages,
  tickets,
  newsletterSubscribers,
  products,
  staffUsers,
  onUpdateContactMessages,
  onUpdateTickets,
  onUpdateSubscribers,
  onUpdateProducts,
  onResetStats,
}) => {
  const [subTab, setSubTab] = useState<RelationsSubTab>('inbox');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [broadcastSubject, setBroadcastSubject] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [broadcastSegment, setBroadcastSegment] = useState<'all' | 'general' | 'vip' | 'campaign'>('all');
  const [feedback, setFeedback] = useState<string | null>(null);

  const allReviews = useMemo(() => {
    const list: Array<{ product: Product; review: ProductReview }> = [];
    for (const p of products) {
      for (const r of p.reviews) {
        list.push({ product: p, review: r });
      }
    }
    return list;
  }, [products]);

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
    onUpdateTickets(
      tickets.map((tk) =>
        tk.id === t.id
          ? {
              ...tk,
              status: 'answered',
              statusLabel: 'پاسخ داده‌شده',
              updatedAt: 'هم‌اکنون',
              messages: [
                ...tk.messages,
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
        reviews: p.reviews.map((r) =>
          r.id === reviewId
            ? { ...r, status, adminReply: adminReply ?? r.adminReply }
            : r
        ),
      };
    });
    onUpdateProducts(nextProducts, `تغییر وضعیت دیدگاه محصول به ${status}`);
    notify('وضعیت دیدگاه با موفقیت به‌روزرسانی شد.');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            {
              id: 'inbox',
              label: `پیام‌های تماس و تیکت‌ها (${toPersianDigits(contactMessages.length + tickets.length)})`,
              icon: MessageSquare,
            },
            {
              id: 'newsletter',
              label: `خبرنامه فوتر (${toPersianDigits(newsletterSubscribers.length)})`,
              icon: Mail,
            },
            {
              id: 'reviews',
              label: `نظرات محصولات (${toPersianDigits(allReviews.length)})`,
              icon: Star,
            },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as RelationsSubTab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  subTab === t.id
                    ? 'bg-[#0A1830] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-[#C99E67]" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {feedback && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{feedback}</span>
            </span>
          )}
          {onResetStats && (
            <ResetSectionButton
              label="پاکسازی پیام‌ها، تیکت‌ها و نظرات تستی"
              confirmText="تمامی پیام‌های تماس، تیکت‌ها، خبرنامه تستی و نظرات محصولات صفر شود؟"
              onConfirm={onResetStats}
            />
          )}
        </div>
      </div>

      {/* Subtab 1: Contact Form Messages & Support Tickets */}
      {subTab === 'inbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          {/* Contact Messages */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
              پیام‌های دریافتی از فرم «تماس با ما»
            </h3>
            {contactMessages.length === 0 && (
              <p className="text-slate-500 py-4 text-center">پیامی از فرم تماس ثبت نشده است.</p>
            )}
            {contactMessages.map((msg) => (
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
                  {msg.email} {msg.phone ? `· ${msg.phone}` : ''}
                </p>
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
            ))}
          </div>

          {/* Support Tickets */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
              تیکت‌های پشتیبانی مشتریان
            </h3>
            {tickets.length === 0 && (
              <p className="text-slate-500 py-4 text-center">تیکت پشتیبانی فعالی وجود ندارد.</p>
            )}
            {tickets.map((t) => (
              <div key={t.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-900">
                    #{t.id} — {t.subject}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-bold">
                    {t.statusLabel}
                  </span>
                </div>
                <p className="text-slate-500">
                  {t.userName} ({t.userEmail})
                  {t.orderTrackingCode ? ` · کد پیگیری: ${t.orderTrackingCode}` : ''}
                </p>
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {t.messages.map((m) => (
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
            ))}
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

      {/* Subtab 3: Product Reviews Moderation */}
      {subTab === 'reviews' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
          <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
            مدیریت و تایید نظرات محصولات
          </h3>
          {allReviews.length === 0 && (
            <p className="text-slate-500 py-4 text-center">هیچ دیدگاهی برای محصولات ثبت نشده است.</p>
          )}
          {allReviews.map(({ product, review }) => {
            const st = review.status || 'approved';
            return (
              <div
                key={review.id}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-extrabold text-slate-900">{review.author}</span>
                    <span className="text-slate-500 mr-2">
                      برای «{product.name}» · امتیاز {toPersianDigits(review.rating)}/۵
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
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
                    <button
                      type="button"
                      onClick={() => handleModerateReview(product.id, review.id, 'approved')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      <ThumbsUp className="w-3 h-3" />
                      <span>تایید</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModerateReview(product.id, review.id, 'rejected')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 text-slate-800 font-bold cursor-pointer"
                    >
                      <ThumbsDown className="w-3 h-3" />
                      <span>رد</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModerateReview(product.id, review.id, 'spam')}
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
                <div className="flex gap-2">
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
  );
};
