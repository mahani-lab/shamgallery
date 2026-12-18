import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  Edit3,
  Eye,
  Lock,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import type { BlogPost, CategoryRecord, Product } from '../../types/store';
import { formatIsoToJalali } from '../../utils/jalali';
import { estimateBlogPostReadingMinutes, extractPlainTextFromBlocks } from '../../utils/blogSanitizer';
import { toPersianDigits } from '../../utils/storeLogic';
import { BlogBlockEditor } from './BlogBlockEditor';

interface BlogManagerTabProps {
  authToken?: string | null;
  canManageBlog?: boolean;
  actorName?: string;
  blogPosts: BlogPost[];
  products: Product[];
  categories?: CategoryRecord[];
  onSaveBlogPosts: (nextPosts: BlogPost[], summary: string) => void;
  onSyncBlogPosts?: (nextPosts: BlogPost[]) => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const BlogManagerTab: React.FC<BlogManagerTabProps> = ({
  authToken,
  canManageBlog = true,
  actorName = 'تحریریه شَـم گالری',
  blogPosts,
  products,
  categories = [],
  onSaveBlogPosts,
  onSyncBlogPosts,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'scheduled' | 'draft'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newDraftNonce, setNewDraftNonce] = useState(1);

  const editingPost = useMemo(
    () => (editingId ? blogPosts.find((p) => p.id === editingId) || null : null),
    [blogPosts, editingId]
  );

  const existingSlugs = useMemo(
    () => blogPosts.filter((p) => p.id !== editingId).map((p) => p.slug),
    [blogPosts, editingId]
  );

  const handleStartNewArticle = () => {
    setEditingId(null);
    setNewDraftNonce((n) => n + 1);
  };

  const handleSavePost = async (record: BlogPost, summary: string) => {
    if (!canManageBlog) {
      onNotify?.('نقش شما مجوز مدیریت مقالات را ندارد.', 'error');
      return;
    }

    const exists = blogPosts.some((p) => p.id === record.id);
    if (authToken) {
      try {
        const endpoint = exists
          ? `/api/admin/blog/${encodeURIComponent(record.id)}`
          : '/api/admin/blog';
        const res = await fetch(endpoint, {
          method: exists ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(record),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          post?: BlogPost;
          blogPosts?: BlogPost[];
        };
        if (!res.ok || !data.ok) {
          onNotify?.(data.error || 'خطا در ذخیره‌سازی مقاله.', 'error');
          return;
        }
        if (Array.isArray(data.blogPosts)) {
          if (onSyncBlogPosts) {
            onSyncBlogPosts(data.blogPosts);
          } else {
            onSaveBlogPosts(data.blogPosts, summary);
          }
        }
        const savedId = data.post?.id || record.id;
        setEditingId(savedId);
        onNotify?.(summary, 'success');
        return;
      } catch {
        // Fall back to state patch if offline
      }
    }

    const nextPosts = exists
      ? blogPosts.map((p) => (p.id === record.id ? record : p))
      : [record, ...blogPosts];
    onSaveBlogPosts(nextPosts, summary);
    setEditingId(record.id);
    onNotify?.(summary, 'success');
  };

  const handleAutosavePost = async (snapshot: BlogPost) => {
    if (!canManageBlog || !authToken) return;
    try {
      const res = await fetch(`/api/admin/blog/${encodeURIComponent(snapshot.id)}/autosave`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(snapshot),
      });
      if (!res.ok) return;
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        post?: BlogPost;
        blogPosts?: BlogPost[];
      };
      if (data.ok && Array.isArray(data.blogPosts) && onSyncBlogPosts) {
        onSyncBlogPosts(data.blogPosts);
      }
      if (data.ok && data.post?.id && !editingId) {
        setEditingId(data.post.id);
      }
    } catch {
      // Ignore background autosave transient failure
    }
  };

  const handleDelete = async (post: BlogPost) => {
    if (!canManageBlog) {
      onNotify?.('نقش شما مجوز حذف مقاله را ندارد.', 'error');
      return;
    }

    if (authToken) {
      try {
        const res = await fetch(`/api/admin/blog/${encodeURIComponent(post.id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          blogPosts?: BlogPost[];
        };
        if (!res.ok || !data.ok) {
          onNotify?.(data.error || 'خطا در حذف مقاله.', 'error');
          return;
        }
        if (Array.isArray(data.blogPosts)) {
          if (onSyncBlogPosts) onSyncBlogPosts(data.blogPosts);
          else onSaveBlogPosts(data.blogPosts, `حذف مقاله «${post.title}»`);
        }
        if (editingId === post.id) handleStartNewArticle();
        onNotify?.(`مقاله «${post.title}» حذف شد.`, 'info');
        return;
      } catch {
        // Fallback below
      }
    }

    const nextPosts = blogPosts.filter((p) => p.id !== post.id);
    onSaveBlogPosts(nextPosts, `حذف مقاله «${post.title}»`);
    if (editingId === post.id) handleStartNewArticle();
  };

  const handleToggleStatus = async (post: BlogPost) => {
    if (!canManageBlog) return;
    const nextStatus: BlogPost['status'] =
      post.status === 'published' ? 'draft' : 'published';
    const updated: BlogPost = { ...post, status: nextStatus };
    await handleSavePost(
      updated,
      `تغییر وضعیت مقاله «${post.title}» به ${nextStatus === 'published' ? 'منتشرشده' : 'پیش‌نویس'}`
    );
  };

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return blogPosts.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      const plain = extractPlainTextFromBlocks(p.blocks || []);
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.author || '').toLowerCase().includes(q) ||
        plain.toLowerCase().includes(q) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [blogPosts, search, statusFilter]);

  const publishedCount = blogPosts.filter((p) => p.status === 'published').length;
  const scheduledCount = blogPosts.filter((p) => p.status === 'scheduled').length;
  const draftCount = blogPosts.filter((p) => p.status === 'draft').length;

  return (
    <div className="space-y-5 text-xs" data-testid="admin-blog-manager">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#0A1830] text-[#F5DFB5] flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              ویرایشگر بلوکی «مجله و مقالات» SHĀM GALLERY
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              طراحی بصری با ۱۶ نوع بلوک تخصصی، پیش‌نمایش زنده موبایل/دسکتاپ، زمان‌بندی، تاریخچه نسخه‌ها و سئوی دوزبانه
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
          <span className="px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-700">
            کل: {toPersianDigits(blogPosts.length)}
          </span>
          <span className="px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
            منتشرشده: {toPersianDigits(publishedCount)}
          </span>
          {scheduledCount > 0 && (
            <span className="px-2.5 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200">
              زمان‌بندی: {toPersianDigits(scheduledCount)}
            </span>
          )}
          <span className="px-2.5 py-1.5 rounded-xl bg-slate-50 text-slate-600 border border-slate-200">
            پیش‌نویس: {toPersianDigits(draftCount)}
          </span>
          {canManageBlog && (
            <button
              type="button"
              data-testid="blog-new-article-btn"
              onClick={handleStartNewArticle}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0A1830] text-[#F5DFB5] cursor-pointer hover:bg-[#13294E]"
            >
              <Plus className="w-3.5 h-3.5 text-[#C99E67]" />
              <span>مقاله جدید</span>
            </button>
          )}
        </div>
      </div>

      {!canManageBlog && (
        <div
          data-testid="blog-rbac-notice"
          className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex items-center gap-2 font-bold"
        >
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            حالت فقط‌خواندنی: نقش کاربری شما مجوز ایجاد، ویرایش یا حذف مقالات (manage_pages) را ندارد.
          </span>
        </div>
      )}

      {/* Horizontal / Collapsible Article Switcher Strip + Full Block Editor */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">
              فهرست مقالات مجله ({toPersianDigits(filteredPosts.length)})
            </h3>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
              {(
                [
                  { id: 'all', label: 'همه' },
                  { id: 'published', label: 'منتشرشده' },
                  { id: 'scheduled', label: 'زمان‌بندی' },
                  { id: 'draft', label: 'پیش‌نویس' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    statusFilter === tab.id ? 'bg-[#0A1830] text-[#F5DFB5]' : 'text-slate-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              data-testid="admin-blog-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو در عنوان، دسته، برچسب یا متن..."
              className="w-full pr-8 pl-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
          </div>
        </div>

        {filteredPosts.length === 0 ? (
          <div className="p-6 text-center text-slate-400">
            مقاله‌ای با این مشخصات یافت نشد.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
            {filteredPosts.map((post) => {
              const isSelected = editingId === post.id;
              const statusLabel =
                post.status === 'published'
                  ? 'منتشرشده'
                  : post.status === 'scheduled'
                    ? 'زمان‌بندی‌شده'
                    : 'پیش‌نویس';
              const statusCls =
                post.status === 'published'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : post.status === 'scheduled'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200';
              const thumbSrc = post.coverThumbnailUrl || post.coverImage;
              const blocksCount = Array.isArray(post.blocks) ? post.blocks.length : 0;

              return (
                <div
                  key={post.id}
                  data-testid={`admin-blog-item-${post.slug}`}
                  className={`p-3 rounded-xl border flex flex-col justify-between gap-2 transition-colors ${
                    isSelected
                      ? 'border-[#C99E67] bg-amber-50/50'
                      : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {thumbSrc ? (
                      <img
                        src={thumbSrc}
                        alt={post.coverAlt || post.title}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200 bg-white"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-[#0A1830]/10 flex items-center justify-center shrink-0">
                        <BookOpen className="w-5 h-5 text-[#0A1830]/50" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1">
                        {post.featured && (
                          <Star className="w-3 h-3 text-[#C99E67] fill-[#C99E67] shrink-0" />
                        )}
                        <h4 className="font-extrabold text-slate-900 truncate">{post.title}</h4>
                      </div>
                      <p className="text-[10px] text-slate-500 truncate tabular-nums">
                        {post.category} · {formatIsoToJalali(post.publishedAt)} ·{' '}
                        {toPersianDigits(
                          post.readingTimeMinutes || estimateBlogPostReadingMinutes(post)
                        )}{' '}
                        دقیقه
                        {blocksCount > 0 ? ` · ${toPersianDigits(blocksCount)} بلوک` : ''}
                      </p>
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <span className="font-mono text-slate-400 truncate" dir="ltr">
                          /{post.slug}
                        </span>
                        <span className="text-slate-400 uppercase font-bold">
                          · {post.locale === 'en' ? 'EN' : 'FA'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-slate-200/70">
                    <button
                      type="button"
                      disabled={!canManageBlog}
                      onClick={() => void handleToggleStatus(post)}
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1 ${statusCls}`}
                    >
                      {post.status === 'scheduled' && <CalendarClock className="w-3 h-3" />}
                      <span>{statusLabel}</span>
                    </button>

                    <div className="flex items-center gap-1">
                      <a
                        href={`/blog/${encodeURIComponent(post.slug)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold hover:bg-slate-100 text-[10px]"
                      >
                        <Eye className="w-3 h-3" />
                        <span>مشاهده</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setEditingId(post.id)}
                        data-testid={`admin-blog-edit-${post.slug}`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0A1830] text-[#F5DFB5] font-bold cursor-pointer text-[10px]"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>{isSelected ? 'در حال ویرایش' : 'ویرایش'}</span>
                      </button>
                      {canManageBlog && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(post)}
                          aria-label={`حذف ${post.title}`}
                          className="p-1 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Professional Gutenberg / Medium Block Editor */}
      <BlogBlockEditor
        key={editingPost ? editingPost.id : `new-draft-${newDraftNonce}`}
        authToken={authToken}
        canManageBlog={canManageBlog}
        actorName={actorName}
        initialPost={editingPost}
        existingSlugs={existingSlugs}
        products={products}
        categories={categories}
        onSavePost={handleSavePost}
        onAutosavePost={handleAutosavePost}
        onCancelEdit={editingPost ? handleStartNewArticle : undefined}
        onNotify={onNotify}
      />
    </div>
  );
};
