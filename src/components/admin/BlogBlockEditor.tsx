import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Columns3,
  Copy,
  Eye,
  FileClock,
  Globe,
  Heading1,
  Heading2,
  Heading3,
  History,
  Image as ImageIcon,
  Images,
  Italic,
  Layers,
  Link2,
  List,
  ListOrdered,
  Minus,
  Monitor,
  MousePointerClick,
  Plus,
  Quote,
  RotateCcw,
  Ruler,
  Save,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Table2,
  Trash2,
  Type,
  Upload,
  Video,
} from 'lucide-react';
import type {
  BlogBlock,
  BlogBlockType,
  BlogColumnItem,
  BlogPost,
  BlogRevision,
  CategoryRecord,
  PageId,
  Product,
  ResponsiveMediaFrame,
} from '../../types/store';
import {
  blocksFromPlainContent,
  createDefaultBlogBlock,
  estimateBlogPostReadingMinutes,
  extractPlainTextFromBlocks,
  sanitizeBlogBlocks,
  sanitizeBlogUrl,
} from '../../utils/blogSanitizer';
import { formatIsoToJalali, formatTehranNowPersian, getTodayIso } from '../../utils/jalali';
import { resizeAdminMediaFile, uploadAdminMediaFile } from '../../utils/mediaUpload';
import { toPersianDigits } from '../../utils/storeLogic';
import { BlogBlocksRenderer } from '../BlogBlocksRenderer';
import { JalaliDatePicker } from '../JalaliDatePicker';
import { ImageSlotPixelGuide, ResponsiveMediaFrameControls } from './BuilderResponsivePanels';

export interface BlogDraftState {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  category: string;
  tagsInput: string;
  author: string;
  coverImage: string;
  coverThumbnailUrl?: string;
  coverAlt: string;
  ogImage: string;
  mediaFrame?: ResponsiveMediaFrame;
  publishedAt: string;
  scheduledAt: string;
  readingTimeMinutes: string;
  featured: boolean;
  status: 'published' | 'draft' | 'scheduled';
  locale: 'fa' | 'en';
  dir: 'rtl' | 'ltr';
  relatedProductIds: string[];
  seoTitle: string;
  seoDescription: string;
  blocks: BlogBlock[];
  revisions: BlogRevision[];
  autoSavedAt?: string;
}

interface BlogBlockEditorProps {
  authToken?: string | null;
  canManageBlog: boolean;
  actorName?: string;
  initialPost?: BlogPost | null;
  existingSlugs: string[];
  products: Product[];
  categories: CategoryRecord[];
  onSavePost: (post: BlogPost, summary: string) => Promise<void> | void;
  onAutosavePost?: (post: BlogPost) => Promise<void> | void;
  onCancelEdit?: () => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const DEFAULT_CATEGORIES = [
  'استایل و ست',
  'مراقبت از لباس',
  'پشت صحنه آتلیه',
  'ترندهای فصل',
];

const SLASH_COMMANDS: Array<{
  type: BlogBlockType;
  command: string;
  label: string;
  desc: string;
  group: 'text' | 'media' | 'layout' | 'store';
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { type: 'paragraph', command: '/text', label: 'متن و پاراگراف', desc: 'پاراگراف با قالب‌بندی و لینک', group: 'text', icon: Type },
  { type: 'heading', command: '/heading', label: 'عنوان H1 / H2 / H3', desc: 'تیتر سلسله‌مراتبی مقاله', group: 'text', icon: Heading2 },
  { type: 'quote', command: '/quote', label: 'نقل‌قول سرمقاله', desc: 'کادر نقل‌قول با نام گوینده', group: 'text', icon: Quote },
  { type: 'list', command: '/list', label: 'فهرست شماره‌ای / نشانه‌دار', desc: 'لیست مرتب یا بولت‌دار', group: 'text', icon: List },
  { type: 'image', command: '/image', label: 'تصویر با سایز دستی', desc: 'آپلود بهینه، بندانگشتی و Alt', group: 'media', icon: ImageIcon },
  { type: 'gallery', command: '/gallery', label: 'گالری تصاویر', desc: 'چینش ۲ تا ۴ ستونه گالری', group: 'media', icon: Images },
  { type: 'video', command: '/video', label: 'ویدئو', desc: 'MP4 آپلودی یا آپارات/یوتیوب', group: 'media', icon: Video },
  { type: 'link', command: '/link', label: 'کارت لینک و مرجع', desc: 'لینک ارجاع با توضیح و دکمه', group: 'layout', icon: Link2 },
  { type: 'table', command: '/table', label: 'جدول اطلاعات', desc: 'جدول قابل ویرایش با سطر و ستون', group: 'layout', icon: Table2 },
  { type: 'columns', command: '/columns', label: 'ستون‌بندی ۲ یا ۳ ستونه', desc: 'چیدمان چندستونه حرفه‌ای', group: 'layout', icon: Columns3 },
  { type: 'divider', command: '/divider', label: 'جداکننده', desc: 'خط طلایی، نقطه‌ای یا ظریف', group: 'layout', icon: Minus },
  { type: 'button', command: '/button', label: 'دکمه اقدام (CTA)', desc: 'دکمه لینک‌دار به محصول یا صفحه', group: 'layout', icon: MousePointerClick },
  { type: 'products', command: '/products', label: 'نمایش محصولات فروشگاه', desc: 'انتخاب محصولات واقعی از دیتابیس', group: 'store', icon: ShoppingBag },
  { type: 'collection', command: '/collection', label: 'معرفی کالکشن', desc: 'اتصال به کالکشن و دسته‌بندی', group: 'store', icon: Layers },
  { type: 'banner', command: '/banner', label: 'بنر تبلیغاتی داخل مقاله', desc: 'بنر کمپین با رنگ و دکمه دلخواه', group: 'store', icon: Sparkles },
  { type: 'size-guide', command: '/size-guide', label: 'راهنمای سایز لباس', desc: 'جدول اندازه‌گیری پوشاک', group: 'store', icon: Ruler },
];

function slugifyTitle(title: string): string {
  const cleaned = title
    .trim()
    .toLowerCase()
    .replace(/[\u0600-\u06FF]+/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || `article-${Date.now()}`;
}

function buildInitialDraft(post?: BlogPost | null, defaultAuthor = 'تحریریه شَـم گالری'): BlogDraftState {
  if (!post) {
    return {
      id: `blog-${Date.now()}`,
      title: '',
      slug: '',
      excerpt: '',
      category: DEFAULT_CATEGORIES[0],
      tagsInput: '',
      author: defaultAuthor,
      coverImage: '',
      coverAlt: '',
      ogImage: '',
      mediaFrame: { autoFit: true },
      publishedAt: getTodayIso(),
      scheduledAt: '',
      readingTimeMinutes: '',
      featured: false,
      status: 'draft',
      locale: 'fa',
      dir: 'rtl',
      relatedProductIds: [],
      seoTitle: '',
      seoDescription: '',
      blocks: [createDefaultBlogBlock('paragraph', 'fa')],
      revisions: [],
    };
  }
  const locale = post.locale === 'en' ? 'en' : 'fa';
  const dir = post.dir === 'ltr' || (post.dir !== 'rtl' && locale === 'en') ? 'ltr' : 'rtl';
  const blocks =
    post.blocks && post.blocks.length > 0
      ? sanitizeBlogBlocks(post.blocks)
      : blocksFromPlainContent(post.content, locale);

  return {
    id: post.id,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    category: post.category || DEFAULT_CATEGORIES[0],
    tagsInput: (post.tags || []).join('، '),
    author: post.author || defaultAuthor,
    coverImage: post.coverImage || '',
    coverThumbnailUrl: post.coverThumbnailUrl,
    coverAlt: post.coverAlt || '',
    ogImage: post.ogImage || '',
    mediaFrame: post.mediaFrame || { autoFit: true },
    publishedAt: post.publishedAt || getTodayIso(),
    scheduledAt: post.scheduledAt || '',
    readingTimeMinutes: post.readingTimeMinutes ? String(post.readingTimeMinutes) : '',
    featured: Boolean(post.featured),
    status: post.status || 'published',
    locale,
    dir,
    relatedProductIds: post.relatedProductIds || [],
    seoTitle: post.seoTitle || '',
    seoDescription: post.seoDescription || '',
    blocks: blocks.length > 0 ? blocks : [createDefaultBlogBlock('paragraph', locale)],
    revisions: post.revisions || [],
    autoSavedAt: post.autoSavedAt,
  };
}

export const BlogBlockEditor: React.FC<BlogBlockEditorProps> = ({
  authToken,
  canManageBlog,
  actorName = 'تحریریه شَـم گالری',
  initialPost,
  existingSlugs,
  products,
  categories,
  onSavePost,
  onAutosavePost,
  onCancelEdit,
  onNotify,
}) => {
  const [draft, setDraft] = useState<BlogDraftState>(() => buildInitialDraft(initialPost, actorName));
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
    () => draft.blocks[0]?.id || null
  );
  const [sidebarTab, setSidebarTab] = useState<'block' | 'seo' | 'publish' | 'revisions'>('block');
  const [viewMode, setViewMode] = useState<'edit' | 'preview-desktop' | 'preview-mobile'>('edit');
  const [showInserterAfterIdx, setShowInserterAfterIdx] = useState<number | null>(null);
  const [slashBlockId, setSlashBlockId] = useState<string | null>(null);
  const [productPickerQuery, setProductPickerQuery] = useState('');
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [uploadedCoverDims, setUploadedCoverDims] = useState<{ width: number; height: number } | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<string>('');
  const [dirty, setDirty] = useState(false);

  const autosaveTimerRef = useRef<number | null>(null);
  const lastPostIdRef = useRef<string | null>(initialPost?.id || null);

  useEffect(() => {
    const incomingId = initialPost?.id || null;
    if (incomingId !== lastPostIdRef.current) {
      lastPostIdRef.current = incomingId;
      const next = buildInitialDraft(initialPost, actorName);
      setDraft(next);
      setSelectedBlockId(next.blocks[0]?.id || null);
      setDirty(false);
      setAutosaveStatus(next.autoSavedAt ? `آخرین ذخیره خودکار: ${next.autoSavedAt}` : '');
    }
  }, [initialPost, actorName]);

  const buildPostPayload = (overrideStatus?: BlogPost['status'], addRevision?: boolean): BlogPost => {
    const title = draft.title.trim() || (draft.locale === 'en' ? 'Untitled Article' : 'مقاله بدون عنوان');
    const sanitizedBlocks = sanitizeBlogBlocks(draft.blocks);
    const derivedContent = extractPlainTextFromBlocks(sanitizedBlocks) || draft.excerpt.trim();
    const baseSlug = (draft.slug.trim() || slugifyTitle(title)).toLowerCase();
    const finalSlug = existingSlugs.includes(baseSlug) && !initialPost
      ? `${baseSlug}-${Date.now().toString().slice(-4)}`
      : baseSlug;

    const tags = draft.tagsInput
      .split(/[،,]/)
      .map((t) => t.trim())
      .filter(Boolean);

    const parsedMinutes = Number(draft.readingTimeMinutes);
    const readingTimeMinutes =
      Number.isFinite(parsedMinutes) && parsedMinutes > 0
        ? Math.round(parsedMinutes)
        : estimateBlogPostReadingMinutes({ content: derivedContent, blocks: sanitizedBlocks });

    const effectiveStatus = overrideStatus || draft.status;
    let nextRevisions = draft.revisions || [];
    if (addRevision) {
      const rev: BlogRevision = {
        id: `rev-${Date.now()}`,
        savedAt: formatTehranNowPersian(),
        savedAtIso: new Date().toISOString(),
        author: draft.author.trim() || actorName,
        note:
          effectiveStatus === 'published'
            ? 'انتشار مقاله'
            : effectiveStatus === 'scheduled'
              ? 'زمان‌بندی انتشار'
              : 'ذخیره پیش‌نویس',
        title,
        excerpt: draft.excerpt.trim() || `${derivedContent.slice(0, 140)}...`,
        content: derivedContent,
        status: effectiveStatus,
        blocks: sanitizedBlocks,
      };
      nextRevisions = [rev, ...nextRevisions].slice(0, 20);
    }

    return {
      id: draft.id,
      slug: finalSlug,
      title,
      excerpt: draft.excerpt.trim() || (derivedContent ? `${derivedContent.slice(0, 150)}...` : title),
      content: derivedContent,
      blocks: sanitizedBlocks,
      category: draft.category.trim() || DEFAULT_CATEGORIES[0],
      tags,
      author: draft.author.trim() || actorName,
      coverImage: sanitizeBlogUrl(draft.coverImage),
      coverThumbnailUrl: sanitizeBlogUrl(draft.coverThumbnailUrl) || undefined,
      coverAlt: draft.coverAlt.trim() || undefined,
      ogImage: sanitizeBlogUrl(draft.ogImage) || undefined,
      mediaFrame: draft.mediaFrame,
      publishedAt: draft.publishedAt || getTodayIso(),
      scheduledAt: effectiveStatus === 'scheduled' ? draft.scheduledAt || undefined : undefined,
      createdAtIso: initialPost?.createdAtIso || new Date().toISOString(),
      updatedAt: formatIsoToJalali(getTodayIso()),
      autoSavedAt: draft.autoSavedAt,
      status: effectiveStatus,
      locale: draft.locale,
      dir: draft.dir,
      featured: draft.featured,
      readingTimeMinutes,
      seoTitle: draft.seoTitle.trim() || undefined,
      seoDescription: draft.seoDescription.trim() || undefined,
      relatedProductIds: draft.relatedProductIds,
      revisions: nextRevisions,
    };
  };

  // Debounced autosave (local draft + optional backend autosave)
  useEffect(() => {
    if (!dirty || !canManageBlog) return;
    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    autosaveTimerRef.current = window.setTimeout(async () => {
      try {
        localStorage.setItem(`sham_blog_draft_${draft.id}`, JSON.stringify(draft));
        const stamp = formatTehranNowPersian();
        setAutosaveStatus(`ذخیره خودکار در ${stamp}`);
        if (onAutosavePost && (draft.title.trim() || draft.blocks.length > 0)) {
          const snapshot = buildPostPayload(undefined, false);
          snapshot.autoSavedAt = stamp;
          await onAutosavePost(snapshot);
        }
        setDirty(false);
      } catch {
        // Ignore storage quota warnings
      }
    }, 1800);

    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, [dirty, draft, canManageBlog]);

  const updateDraft = (updater: (prev: BlogDraftState) => BlogDraftState) => {
    if (!canManageBlog) return;
    setDraft((prev) => updater(prev));
    setDirty(true);
  };

  const updateBlock = (blockId: string, updater: (block: BlogBlock) => BlogBlock) => {
    updateDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === blockId ? updater(b) : b)),
    }));
  };

  const insertBlockAt = (type: BlogBlockType, afterIndex?: number) => {
    const newBlock = createDefaultBlogBlock(type, draft.locale);
    updateDraft((prev) => {
      const next = [...prev.blocks];
      const idx =
        typeof afterIndex === 'number' && afterIndex >= 0
          ? afterIndex + 1
          : next.length;
      next.splice(idx, 0, newBlock);
      return { ...prev, blocks: next };
    });
    setSelectedBlockId(newBlock.id);
    setShowInserterAfterIdx(null);
    setSlashBlockId(null);
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= draft.blocks.length) return;
    updateDraft((prev) => {
      const next = [...prev.blocks];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return { ...prev, blocks: next };
    });
  };

  const duplicateBlock = (index: number) => {
    const source = draft.blocks[index];
    if (!source) return;
    const cloned: BlogBlock = {
      ...JSON.parse(JSON.stringify(source)),
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    updateDraft((prev) => {
      const next = [...prev.blocks];
      next.splice(index + 1, 0, cloned);
      return { ...prev, blocks: next };
    });
    setSelectedBlockId(cloned.id);
  };

  const deleteBlock = (blockId: string) => {
    updateDraft((prev) => {
      const remaining = prev.blocks.filter((b) => b.id !== blockId);
      return {
        ...prev,
        blocks: remaining.length > 0 ? remaining : [createDefaultBlogBlock('paragraph', prev.locale)],
      };
    });
    if (selectedBlockId === blockId) {
      setSelectedBlockId(null);
    }
  };

  const handleUploadImage = async (
    key: string,
    file: File,
    onDone: (res: { url: string; thumbnailUrl?: string; width?: number; height?: number }) => void,
    resizeOpts?: { width?: number; height?: number }
  ) => {
    if (!canManageBlog) return;
    setUploadingKey(key);
    try {
      const res = await uploadAdminMediaFile(file, authToken, {
        addToLibrary: true,
        resizeWidth: resizeOpts?.width,
        resizeHeight: resizeOpts?.height,
        resizeFit: 'inside',
      });
      if (!res.ok || !res.url) {
        onNotify?.(res.error || 'خطا در آپلود تصویر.', 'error');
        return;
      }
      onDone({
        url: res.url,
        thumbnailUrl: res.thumbnailUrl,
        width: res.dimensions?.width,
        height: res.dimensions?.height,
      });
      onNotify?.(
        res.thumbnailUrl
          ? `تصویر بهینه و بندانگشتی تولید شد (${res.dimensions ? `${res.dimensions.width}×${res.dimensions.height}px` : 'وب‌پی'}).`
          : 'تصویر با موفقیت آپلود شد.',
        'success'
      );
    } finally {
      setUploadingKey(null);
    }
  };

  const handleServerResizeImage = async (
    key: string,
    currentUrl: string,
    width: number | undefined,
    height: number | undefined,
    onDone: (url: string, thumbnailUrl?: string, dims?: { width: number; height: number } | null) => void
  ) => {
    if (!canManageBlog) return;
    setUploadingKey(key);
    try {
      const res = await resizeAdminMediaFile({ url: currentUrl, width, height, fit: 'cover' }, authToken);
      if (!res.ok || !res.url) {
        onNotify?.(res.error || 'خطا در تغییر اندازه تصویر روی سرور.', 'error');
        return;
      }
      onDone(res.url, res.thumbnailUrl, res.dimensions);
      onNotify?.(
        `تصویر به سایز ${res.dimensions ? `${res.dimensions.width}×${res.dimensions.height}px` : 'جدید'} تغییر یافت و بندانگشتی ساخته شد.`,
        'success'
      );
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSaveWithStatus = async (targetStatus: BlogPost['status']) => {
    if (!canManageBlog) {
      onNotify?.('دسترسی ویرایش یا انتشار مقاله برای نقش شما فعال نیست.', 'error');
      return;
    }
    if (!draft.title.trim()) {
      onNotify?.('لطفاً عنوان مقاله را وارد کنید.', 'error');
      return;
    }
    if (targetStatus === 'scheduled' && !draft.scheduledAt) {
      onNotify?.('برای انتشار زمان‌بندی‌شده، تاریخ و ساعت انتشار را مشخص کنید.', 'error');
      setSidebarTab('publish');
      return;
    }

    const post = buildPostPayload(targetStatus, true);
    setDraft((prev) => ({
      ...prev,
      status: targetStatus,
      slug: post.slug,
      revisions: post.revisions || prev.revisions,
    }));
    setDirty(false);

    const summary =
      targetStatus === 'published'
        ? `ثبت و انتشار مقاله «${post.title}»`
        : targetStatus === 'scheduled'
          ? `زمان‌بندی انتشار مقاله «${post.title}»`
          : `ذخیره پیش‌نویس مقاله «${post.title}»`;

    await onSavePost(post, summary);
  };

  const handleRestoreRevision = (rev: BlogRevision) => {
    if (!canManageBlog) return;
    updateDraft((prev) => ({
      ...prev,
      title: rev.title,
      excerpt: rev.excerpt,
      status: rev.status,
      blocks:
        rev.blocks && rev.blocks.length > 0
          ? sanitizeBlogBlocks(rev.blocks)
          : blocksFromPlainContent(rev.content, prev.locale),
    }));
    onNotify?.(`نسخه مورخ ${rev.savedAt} بازیابی شد. برای ثبت نهایی، ذخیره را بزنید.`, 'info');
  };

  const selectedBlock = useMemo(
    () => draft.blocks.find((b) => b.id === selectedBlockId) || null,
    [draft.blocks, selectedBlockId]
  );

  const filteredStoreProducts = useMemo(() => {
    const q = productPickerQuery.trim().toLowerCase();
    return products
      .filter((p) => p.publishStatus !== 'draft')
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.categoryLabel || '').toLowerCase().includes(q));
  }, [products, productPickerQuery]);

  const effectivePreviewPost = useMemo(() => buildPostPayload(undefined, false), [draft]);

  return (
    <div className="space-y-4 text-xs" data-testid="blog-gutenberg-editor">
      {!canManageBlog && (
        <div
          data-testid="blog-permission-denied"
          className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 font-bold"
        >
          حساب کاربری شما مجوز ویرایش و انتشار مقالات (manage_pages) را ندارد و حالت فقط‌خواندنی فعال است.
        </div>
      )}

      {/* Gutenberg / Medium Top Action Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="editor-insert-top-btn"
            disabled={!canManageBlog}
            onClick={() => setShowInserterAfterIdx(showInserterAfterIdx === -1 ? null : -1)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0A1830] text-[#F5DFB5] font-extrabold cursor-pointer disabled:opacity-45"
          >
            <Plus className="w-4 h-4 text-[#C99E67]" />
            <span>افزودن بلوک</span>
          </button>

          {/* Language & Direction Switcher */}
          <div className="inline-flex rounded-xl bg-slate-100 p-0.5 font-bold">
            <button
              type="button"
              data-testid="editor-locale-fa"
              disabled={!canManageBlog}
              onClick={() =>
                updateDraft((prev) => ({ ...prev, locale: 'fa', dir: 'rtl' }))
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer ${
                draft.locale === 'fa' ? 'bg-white text-[#0A1830] shadow-xs' : 'text-slate-600'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-[#A87D47]" />
              <span>فارسی RTL</span>
            </button>
            <button
              type="button"
              data-testid="editor-locale-en"
              disabled={!canManageBlog}
              onClick={() =>
                updateDraft((prev) => ({ ...prev, locale: 'en', dir: 'ltr' }))
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer ${
                draft.locale === 'en' ? 'bg-white text-[#0A1830] shadow-xs' : 'text-slate-600'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-[#A87D47]" />
              <span>English LTR</span>
            </button>
          </div>

          {autosaveStatus && (
            <span
              data-testid="blog-autosave-status"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{autosaveStatus}</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Edit / Live Desktop / Live Mobile Preview */}
          <div className="inline-flex rounded-xl bg-slate-100 p-0.5 font-bold">
            <button
              type="button"
              data-testid="editor-mode-edit"
              onClick={() => setViewMode('edit')}
              className={`px-2.5 py-1.5 rounded-lg cursor-pointer ${
                viewMode === 'edit' ? 'bg-[#0A1830] text-[#F5DFB5]' : 'text-slate-600'
              }`}
            >
              بوم ویرایش
            </button>
            <button
              type="button"
              data-testid="editor-mode-desktop"
              onClick={() => setViewMode('preview-desktop')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer ${
                viewMode === 'preview-desktop' ? 'bg-[#0A1830] text-[#F5DFB5]' : 'text-slate-600'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>پیش‌نمایش دسکتاپ</span>
            </button>
            <button
              type="button"
              data-testid="editor-mode-mobile"
              onClick={() => setViewMode('preview-mobile')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg cursor-pointer ${
                viewMode === 'preview-mobile' ? 'bg-[#0A1830] text-[#F5DFB5]' : 'text-slate-600'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>پیش‌نمایش موبایل</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="blog-save-draft-btn"
            disabled={!canManageBlog}
            onClick={() => void handleSaveWithStatus('draft')}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold cursor-pointer disabled:opacity-45"
          >
            ذخیره پیش‌نویس
          </button>

          <button
            type="button"
            data-testid="blog-save-btn"
            disabled={!canManageBlog}
            onClick={() =>
              void handleSaveWithStatus(draft.status === 'scheduled' ? 'scheduled' : 'published')
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A1830] hover:bg-[#13294E] text-[#F5DFB5] font-extrabold cursor-pointer disabled:opacity-45"
          >
            <Save className="w-4 h-4 text-[#C99E67]" />
            <span>
              {draft.status === 'scheduled'
                ? 'ثبت انتشار زمان‌بندی‌شده'
                : 'انتشار فوری مقاله'}
            </span>
          </button>

          {onCancelEdit && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="px-2.5 py-2 rounded-xl text-slate-500 hover:text-rose-600 font-bold cursor-pointer"
            >
              انصراف
            </button>
          )}
        </div>
      </div>

      {/* Block Inserter Palette Drawer (when top button or inline + clicked) */}
      {showInserterAfterIdx !== null && canManageBlog && (
        <div
          data-testid="blog-block-inserter-palette"
          className="bg-white border-2 border-[#C99E67]/50 rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <span className="font-extrabold text-[#142542]">
              انتخاب بلوک برای افزودن به مقاله (۱۶ بلوک استاندارد مجله و فروشگاه)
            </span>
            <button
              type="button"
              onClick={() => setShowInserterAfterIdx(null)}
              className="text-slate-500 hover:text-rose-600 font-bold cursor-pointer"
            >
              بستن ×
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-2">
            {SLASH_COMMANDS.map((cmd) => {
              const Icon = cmd.icon;
              return (
                <button
                  key={cmd.type}
                  type="button"
                  data-testid={`insert-block-${cmd.type}`}
                  onClick={() =>
                    insertBlockAt(
                      cmd.type,
                      showInserterAfterIdx >= 0 ? showInserterAfterIdx : draft.blocks.length - 1
                    )
                  }
                  className="p-2.5 rounded-xl bg-slate-50 hover:bg-amber-50 border border-slate-200 hover:border-[#C99E67] text-right flex items-start gap-2 cursor-pointer transition-colors"
                >
                  <Icon className="w-4 h-4 text-[#A87D47] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="block font-extrabold text-slate-900 text-[11px] truncate">
                      {cmd.label}
                    </span>
                    <span className="block text-[10px] text-slate-500 truncate">
                      {cmd.desc}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Workspace: Writing Canvas / Preview + Right Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left/Center Canvas */}
        <div className="xl:col-span-8 space-y-4">
          {viewMode !== 'edit' ? (
            <div
              data-testid="blog-live-preview-container"
              className={`bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 mx-auto transition-all ${
                viewMode === 'preview-mobile' ? 'max-w-[390px] border-4 border-[#0A1830]' : 'w-full'
              }`}
              dir={draft.dir}
            >
              <div className="mb-4 pb-2 border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1 font-bold text-[#A87D47]">
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    {viewMode === 'preview-mobile' ? 'پیش‌نمایش زنده موبایل' : 'پیش‌نمایش زنده دسکتاپ'}
                  </span>
                </span>
                <span dir="ltr" className="font-mono">
                  /blog/{effectivePreviewPost.slug}
                </span>
              </div>

              {effectivePreviewPost.coverImage && (
                <img
                  src={effectivePreviewPost.coverImage}
                  alt={effectivePreviewPost.coverAlt || effectivePreviewPost.title}
                  referrerPolicy="no-referrer"
                  className="w-full rounded-2xl object-cover max-h-80 mb-6 border border-[#C99E67]/25"
                />
              )}
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#142542] mb-3 leading-snug">
                {effectivePreviewPost.title}
              </h1>
              {effectivePreviewPost.excerpt && (
                <p className="text-sm sm:text-base font-semibold text-[#526583] mb-6 leading-relaxed">
                  {effectivePreviewPost.excerpt}
                </p>
              )}

              <BlogBlocksRenderer
                blocks={effectivePreviewPost.blocks || []}
                locale={draft.locale}
                dir={draft.dir}
                products={products}
                categories={categories}
                compactPreview={viewMode === 'preview-mobile'}
              />
            </div>
          ) : (
            <div
              dir={draft.dir}
              className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-7 space-y-5"
            >
              {/* Medium-style Headline Input */}
              <div className="space-y-2 border-b border-slate-100 pb-4">
                <input
                  type="text"
                  data-testid="blog-title-input"
                  disabled={!canManageBlog}
                  value={draft.title}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      title: e.target.value,
                    }))
                  }
                  placeholder={
                    draft.locale === 'en'
                      ? 'Article headline...'
                      : 'عنوان سرمقاله یا داستان مد را اینجا بنویسید...'
                  }
                  className={`w-full text-xl sm:text-2xl font-extrabold text-[#142542] placeholder:text-slate-300 bg-transparent focus:outline-none ${
                    draft.dir === 'ltr' ? 'text-left' : 'text-right'
                  }`}
                />
                <input
                  type="text"
                  data-testid="blog-excerpt-input"
                  disabled={!canManageBlog}
                  value={draft.excerpt}
                  onChange={(e) => updateDraft((prev) => ({ ...prev, excerpt: e.target.value }))}
                  placeholder={
                    draft.locale === 'en'
                      ? 'Short subtitle or editorial lead...'
                      : 'خلاصه کوتاه یا زیرعنوان سرمقاله...'
                  }
                  className={`w-full text-xs sm:text-sm text-slate-600 placeholder:text-slate-300 bg-transparent focus:outline-none ${
                    draft.dir === 'ltr' ? 'text-left' : 'text-right'
                  }`}
                />
              </div>

              {/* Cover Upload Bar + Quick Thumbnail */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-slate-800">تصویر شاخص (Cover Image)</span>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0A1830] text-[#F5DFB5] font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingKey === 'cover' ? 'در حال بهینه‌سازی...' : 'آپلود + بندانگشتی'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={!canManageBlog || uploadingKey === 'cover'}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            void handleUploadImage('cover', file, (res) => {
                              setUploadedCoverDims(
                                res.width && res.height ? { width: res.width, height: res.height } : null
                              );
                              updateDraft((prev) => ({
                                ...prev,
                                coverImage: res.url,
                                coverThumbnailUrl: res.thumbnailUrl,
                              }));
                            });
                          }
                          e.currentTarget.value = '';
                        }}
                      />
                    </label>
                    {draft.coverImage && draft.coverImage.startsWith('/uploads/') && (
                      <button
                        type="button"
                        disabled={!canManageBlog || uploadingKey === 'cover-resize'}
                        onClick={() =>
                          void handleServerResizeImage(
                            'cover-resize',
                            draft.coverImage,
                            1200,
                            675,
                            (url, thumb, dims) => {
                              if (dims) setUploadedCoverDims(dims);
                              updateDraft((prev) => ({
                                ...prev,
                                coverImage: url,
                                coverThumbnailUrl: thumb || prev.coverThumbnailUrl,
                              }));
                            }
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold cursor-pointer"
                      >
                        برش استاندارد کاور (۱۲۰۰×۶۷۵)
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    disabled={!canManageBlog}
                    value={draft.coverImage}
                    onChange={(e) => updateDraft((prev) => ({ ...prev, coverImage: e.target.value }))}
                    placeholder="/uploads/... یا آدرس تصویر کاور"
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-left font-mono text-[11px]"
                  />
                  <input
                    type="text"
                    disabled={!canManageBlog}
                    value={draft.coverAlt}
                    onChange={(e) => updateDraft((prev) => ({ ...prev, coverAlt: e.target.value }))}
                    placeholder="متن جایگزین تصویر کاور (Alt Text برای سئو)"
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                {draft.coverImage && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={draft.coverThumbnailUrl || draft.coverImage}
                      alt={draft.coverAlt || draft.title || 'کاور مقاله'}
                      referrerPolicy="no-referrer"
                      className="w-24 h-16 rounded-xl object-cover border border-slate-200 bg-white"
                    />
                    <ImageSlotPixelGuide
                      slotKey="blog-cover"
                      activeViewport="desktop"
                      uploadedDims={uploadedCoverDims}
                      compact
                    />
                  </div>
                )}
              </div>

              {/* Blocks Canvas Stack */}
              <div className="space-y-3" data-testid="blog-blocks-canvas">
                {draft.blocks.map((block, idx) => {
                  const isSelected = selectedBlockId === block.id;
                  const blockLabel =
                    SLASH_COMMANDS.find((c) => c.type === block.type)?.label || block.type;

                  return (
                    <div
                      key={block.id}
                      data-testid={`editor-block-${block.type}-${idx}`}
                      onClick={() => setSelectedBlockId(block.id)}
                      className={`group rounded-2xl border transition-all p-3.5 space-y-2.5 ${
                        isSelected
                          ? 'border-[#C99E67] bg-amber-50/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      {/* Block Header Toolbar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-100 text-[11px]">
                        <span className="font-extrabold text-[#142542] inline-flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 tabular-nums">
                            {toPersianDigits(idx + 1)}
                          </span>
                          <span>{blockLabel}</span>
                        </span>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!canManageBlog || idx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveBlock(idx, -1);
                            }}
                            aria-label="انتقال به بالا"
                            className="p-1 rounded-lg bg-slate-50 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canManageBlog || idx === draft.blocks.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveBlock(idx, 1);
                            }}
                            aria-label="انتقال به پایین"
                            className="p-1 rounded-lg bg-slate-50 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canManageBlog}
                            onClick={(e) => {
                              e.stopPropagation();
                              duplicateBlock(idx);
                            }}
                            aria-label="تکرار بلوک"
                            className="p-1 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canManageBlog}
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowInserterAfterIdx(idx);
                            }}
                            aria-label="افزودن بلوک زیر این بلوک"
                            className="p-1 rounded-lg bg-[#0A1830]/10 text-[#0A1830] hover:bg-[#0A1830] hover:text-[#F5DFB5] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canManageBlog}
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteBlock(block.id);
                            }}
                            aria-label="حذف بلوک"
                            className="p-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Block Inline Editor Body */}
                      {block.type === 'paragraph' && (
                        <div className="space-y-2 relative">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'paragraph' ? { ...b, bold: !b.bold } : b
                                )
                              }
                              className={`p-1.5 rounded-lg border cursor-pointer ${
                                block.bold ? 'bg-[#0A1830] text-[#F5DFB5] border-[#0A1830]' : 'bg-slate-50 border-slate-200'
                              }`}
                            >
                              <Bold className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'paragraph' ? { ...b, italic: !b.italic } : b
                                )
                              }
                              className={`p-1.5 rounded-lg border cursor-pointer ${
                                block.italic ? 'bg-[#0A1830] text-[#F5DFB5] border-[#0A1830]' : 'bg-slate-50 border-slate-200'
                              }`}
                            >
                              <Italic className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'paragraph' ? { ...b, dropCap: !b.dropCap } : b
                                )
                              }
                              className={`px-2 py-1 rounded-lg border font-bold cursor-pointer ${
                                block.dropCap ? 'bg-[#0A1830] text-[#F5DFB5] border-[#0A1830]' : 'bg-slate-50 border-slate-200'
                              }`}
                            >
                              Drop Cap
                            </button>
                            <input
                              type="text"
                              dir="ltr"
                              value={block.linkUrl || ''}
                              onChange={(e) =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'paragraph' ? { ...b, linkUrl: e.target.value } : b
                                )
                              }
                              placeholder="لینک پیوست پاراگراف (اختیاری https://...)"
                              className="flex-1 min-w-[160px] px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-left font-mono text-[11px]"
                            />
                          </div>
                          <textarea
                            rows={3}
                            disabled={!canManageBlog}
                            data-testid={`paragraph-textarea-${idx}`}
                            value={block.text}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val.trim() === '/') {
                                setSlashBlockId(block.id);
                              } else if (slashBlockId === block.id) {
                                setSlashBlockId(null);
                              }
                              updateBlock(block.id, (b) =>
                                b.type === 'paragraph' ? { ...b, text: val } : b
                              );
                            }}
                            placeholder="پاراگراف را بنویسید یا «/» را تایپ کنید تا منوی بلوک‌ها باز شود..."
                            className={`w-full px-3 py-2 rounded-xl bg-slate-50/70 border border-slate-200 text-sm leading-7 focus:outline-none focus:border-[#C99E67] ${
                              block.bold ? 'font-bold' : ''
                            } ${block.italic ? 'italic' : ''}`}
                          />
                          {slashBlockId === block.id && (
                            <div
                              data-testid="slash-command-menu"
                              className="p-2.5 rounded-xl bg-white border-2 border-[#C99E67] shadow-lg grid grid-cols-2 sm:grid-cols-3 gap-1.5"
                            >
                              {SLASH_COMMANDS.map((cmd) => (
                                <button
                                  key={cmd.type}
                                  type="button"
                                  onClick={() => {
                                    // Replace current empty slash paragraph or insert
                                    const replacement = createDefaultBlogBlock(cmd.type, draft.locale);
                                    updateDraft((prev) => ({
                                      ...prev,
                                      blocks: prev.blocks.map((b) =>
                                        b.id === block.id ? replacement : b
                                      ),
                                    }));
                                    setSelectedBlockId(replacement.id);
                                    setSlashBlockId(null);
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-amber-50 text-right font-bold text-[11px] flex items-center justify-between gap-2 cursor-pointer"
                                >
                                  <span>{cmd.label}</span>
                                  <span dir="ltr" className="font-mono text-[10px] text-slate-400">
                                    {cmd.command}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {block.type === 'heading' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 font-bold">
                            {([1, 2, 3] as const).map((lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                onClick={() =>
                                  updateBlock(block.id, (b) =>
                                    b.type === 'heading' ? { ...b, level: lvl } : b
                                  )
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer ${
                                  block.level === lvl
                                    ? 'bg-[#0A1830] text-[#F5DFB5]'
                                    : 'text-slate-600'
                                }`}
                              >
                                {lvl === 1 ? (
                                  <Heading1 className="w-3.5 h-3.5" />
                                ) : lvl === 2 ? (
                                  <Heading2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Heading3 className="w-3.5 h-3.5" />
                                )}
                                <span>H{lvl}</span>
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            data-testid={`heading-input-${idx}`}
                            value={block.text}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'heading' ? { ...b, text: e.target.value } : b
                              )
                            }
                            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-extrabold text-base text-[#142542]"
                          />
                        </div>
                      )}

                      {block.type === 'image' && (
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              dir="ltr"
                              value={block.url}
                              onChange={(e) =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'image' ? { ...b, url: e.target.value } : b
                                )
                              }
                              placeholder="/uploads/... یا آدرس تصویر"
                              className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left font-mono"
                            />
                            <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A1830] text-[#F5DFB5] font-bold cursor-pointer">
                              <Upload className="w-3.5 h-3.5" />
                              <span>{uploadingKey === block.id ? '...' : 'آپلود بهینه'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    void handleUploadImage(
                                      block.id,
                                      file,
                                      (res) =>
                                        updateBlock(block.id, (b) =>
                                          b.type === 'image'
                                            ? { ...b, url: res.url, thumbnailUrl: res.thumbnailUrl }
                                            : b
                                        ),
                                      { width: block.widthPx, height: block.heightPx }
                                    );
                                  }
                                  e.currentTarget.value = '';
                                }}
                              />
                            </label>
                            {block.url.startsWith('/uploads/') && (block.widthPx || block.heightPx) && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleServerResizeImage(
                                    `${block.id}-resize`,
                                    block.url,
                                    block.widthPx,
                                    block.heightPx,
                                    (url, thumb) =>
                                      updateBlock(block.id, (b) =>
                                        b.type === 'image'
                                          ? { ...b, url, thumbnailUrl: thumb || b.thumbnailUrl }
                                          : b
                                      )
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-[#C99E67] text-[#142542] font-bold cursor-pointer"
                              >
                                تغییر سایز فایل روی سرور
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <input
                              type="text"
                              value={block.alt}
                              onChange={(e) =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'image' ? { ...b, alt: e.target.value } : b
                                )
                              }
                              placeholder="متن جایگزین (Alt)"
                              className="col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                            />
                            <input
                              type="number"
                              dir="ltr"
                              min={1}
                              max={2400}
                              placeholder="عرض دستی px"
                              value={block.widthPx ?? ''}
                              onChange={(e) =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'image'
                                    ? {
                                        ...b,
                                        widthPx:
                                          e.target.value === '' ? undefined : Number(e.target.value),
                                      }
                                    : b
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left tabular-nums"
                            />
                            <input
                              type="number"
                              dir="ltr"
                              min={1}
                              max={2400}
                              placeholder="ارتفاع دستی px"
                              value={block.heightPx ?? ''}
                              onChange={(e) =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'image'
                                    ? {
                                        ...b,
                                        heightPx:
                                          e.target.value === '' ? undefined : Number(e.target.value),
                                      }
                                    : b
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left tabular-nums"
                            />
                          </div>
                          <input
                            type="text"
                            value={block.caption || ''}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'image' ? { ...b, caption: e.target.value } : b
                              )
                            }
                            placeholder="زیرنویس تصویر (Caption - اختیاری)"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                          />
                          {block.url && (
                            <img
                              src={block.thumbnailUrl || block.url}
                              alt={block.alt || 'پیش‌نمایش تصویر'}
                              referrerPolicy="no-referrer"
                              className="max-h-40 rounded-xl border border-slate-200 object-cover"
                            />
                          )}
                        </div>
                      )}

                      {block.type === 'gallery' && (
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <select
                              value={block.columns}
                              onChange={(e) =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'gallery'
                                    ? { ...b, columns: Number(e.target.value) as 2 | 3 | 4 }
                                    : b
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                            >
                              <option value={2}>۲ ستونه</option>
                              <option value={3}>۳ ستونه</option>
                              <option value={4}>۴ ستونه</option>
                            </select>

                            <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A1830] text-[#F5DFB5] font-bold cursor-pointer">
                              <Upload className="w-3.5 h-3.5" />
                              <span>افزودن تصاویر گالری</span>
                              <input
                                type="file"
                                accept="image/*"
                                multiple
                                className="hidden"
                                onChange={async (e) => {
                                  const files = Array.from(e.target.files || []);
                                  for (const file of files) {
                                    await handleUploadImage(block.id, file, (res) => {
                                      updateBlock(block.id, (b) =>
                                        b.type === 'gallery'
                                          ? {
                                              ...b,
                                              items: [
                                                ...b.items,
                                                {
                                                  id: `gal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                                  url: res.url,
                                                  thumbnailUrl: res.thumbnailUrl,
                                                  alt: file.name,
                                                },
                                              ],
                                            }
                                          : b
                                      );
                                    });
                                  }
                                  e.currentTarget.value = '';
                                }}
                              />
                            </label>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {block.items.map((it) => (
                              <div
                                key={it.id}
                                className="p-2 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                              >
                                <img
                                  src={it.thumbnailUrl || it.url}
                                  alt={it.alt}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-24 object-cover rounded-lg"
                                />
                                <input
                                  type="text"
                                  value={it.alt}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'gallery'
                                        ? {
                                            ...b,
                                            items: b.items.map((x) =>
                                              x.id === it.id ? { ...x, alt: e.target.value } : x
                                            ),
                                          }
                                        : b
                                    )
                                  }
                                  placeholder="Alt تصویر"
                                  className="w-full px-2 py-1 rounded bg-white border border-slate-200 text-[10px]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'gallery'
                                        ? { ...b, items: b.items.filter((x) => x.id !== it.id) }
                                        : b
                                    )
                                  }
                                  className="text-[10px] text-rose-600 font-bold cursor-pointer"
                                >
                                  حذف از گالری
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {block.type === 'video' && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            dir="ltr"
                            value={block.url}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'video' ? { ...b, url: e.target.value } : b
                              )
                            }
                            placeholder="لینک MP4، آپارات، یوتیوب یا ویمئو"
                            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left font-mono"
                          />
                          <select
                            value={block.aspectRatio || '16:9'}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'video'
                                  ? { ...b, aspectRatio: e.target.value as '16:9' | '4:3' | '9:16' }
                                  : b
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                          >
                            <option value="16:9">نسبت ۱۶:۹</option>
                            <option value="4:3">نسبت ۴:۳</option>
                            <option value="9:16">عمودی ۹:۱۶</option>
                          </select>
                          <input
                            type="text"
                            value={block.caption || ''}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'video' ? { ...b, caption: e.target.value } : b
                              )
                            }
                            placeholder="توضیح یا کپشن ویدئو"
                            className="sm:col-span-3 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                          />
                        </div>
                      )}

                      {block.type === 'link' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={block.title}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'link' ? { ...b, title: e.target.value } : b
                              )
                            }
                            placeholder="عنوان لینک"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            value={block.url}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'link' ? { ...b, url: e.target.value } : b
                              )
                            }
                            placeholder="https://..."
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left font-mono"
                          />
                          <input
                            type="text"
                            value={block.description || ''}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'link' ? { ...b, description: e.target.value } : b
                              )
                            }
                            placeholder="توضیح کوتاه کارت لینک"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                          />
                          <input
                            type="text"
                            value={block.buttonLabel || ''}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'link' ? { ...b, buttonLabel: e.target.value } : b
                              )
                            }
                            placeholder="متن دکمه لینک"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                          />
                        </div>
                      )}

                      {block.type === 'quote' && (
                        <div className="space-y-2">
                          <textarea
                            rows={2}
                            value={block.text}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'quote' ? { ...b, text: e.target.value } : b
                              )
                            }
                            placeholder="متن نقل‌قول..."
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
                          />
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              value={block.citation || ''}
                              onChange={(e) =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'quote' ? { ...b, citation: e.target.value } : b
                                )
                              }
                              placeholder="نام گوینده / منبع"
                              className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                            />
                            <select
                              value={block.variant || 'gold-border'}
                              onChange={(e) =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'quote'
                                    ? { ...b, variant: e.target.value as 'editorial' | 'gold-border' }
                                    : b
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                            >
                              <option value="gold-border">کادر طلایی روشن</option>
                              <option value="editorial">سرمقاله سرمه‌ای تیره</option>
                            </select>
                          </div>
                        </div>
                      )}

                      {block.type === 'list' && (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'list' ? { ...b, ordered: false } : b
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                                !block.ordered ? 'bg-[#0A1830] text-[#F5DFB5]' : 'bg-slate-50'
                              }`}
                            >
                              <List className="w-3.5 h-3.5" />
                              <span>نشانه‌دار</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'list' ? { ...b, ordered: true } : b
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                                block.ordered ? 'bg-[#0A1830] text-[#F5DFB5]' : 'bg-slate-50'
                              }`}
                            >
                              <ListOrdered className="w-3.5 h-3.5" />
                              <span>شماره‌ای</span>
                            </button>
                          </div>
                          {block.items.map((it, itemIdx) => (
                            <div key={itemIdx} className="flex items-center gap-1.5">
                              <span className="w-5 text-center font-bold text-slate-400">
                                {block.ordered ? `${itemIdx + 1}.` : '•'}
                              </span>
                              <input
                                type="text"
                                value={it}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) =>
                                    b.type === 'list'
                                      ? {
                                          ...b,
                                          items: b.items.map((x, k) =>
                                            k === itemIdx ? e.target.value : x
                                          ),
                                        }
                                      : b
                                  )
                                }
                                className="flex-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateBlock(block.id, (b) =>
                                    b.type === 'list'
                                      ? {
                                          ...b,
                                          items: b.items.filter((_, k) => k !== itemIdx),
                                        }
                                      : b
                                  )
                                }
                                className="text-rose-600 px-1.5 cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              updateBlock(block.id, (b) =>
                                b.type === 'list' ? { ...b, items: [...b.items, ''] } : b
                              )
                            }
                            className="text-[11px] font-bold text-[#A87D47] hover:underline cursor-pointer"
                          >
                            + افزودن سطر جدید
                          </button>
                        </div>
                      )}

                      {(block.type === 'table' || block.type === 'size-guide') && (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {block.type === 'size-guide' ? (
                              <>
                                <input
                                  type="text"
                                  value={block.title}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'size-guide' ? { ...b, title: e.target.value } : b
                                    )
                                  }
                                  placeholder="عنوان راهنمای سایز"
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                                />
                                <input
                                  type="text"
                                  value={block.note || ''}
                                  onChange={(e) =>
                                    updateBlock(block.id, (b) =>
                                      b.type === 'size-guide' ? { ...b, note: e.target.value } : b
                                    )
                                  }
                                  placeholder="یادداشت اندازه‌گیری"
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                                />
                              </>
                            ) : (
                              <input
                                type="text"
                                value={block.caption || ''}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) =>
                                    b.type === 'table' ? { ...b, caption: e.target.value } : b
                                  )
                                }
                                placeholder="عنوان جدول (اختیاری)"
                                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                              />
                            )}
                          </div>

                          <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-[11px]">
                              <thead>
                                <tr>
                                  {block.headers.map((h, hIdx) => (
                                    <th key={hIdx} className="p-1">
                                      <input
                                        type="text"
                                        value={h}
                                        onChange={(e) =>
                                          updateBlock(block.id, (b) =>
                                            b.type === 'table' || b.type === 'size-guide'
                                              ? {
                                                  ...b,
                                                  headers: b.headers.map((x, k) =>
                                                    k === hIdx ? e.target.value : x
                                                  ),
                                                }
                                              : b
                                          )
                                        }
                                        className="w-full px-2 py-1 rounded bg-[#0A1830] text-[#F5DFB5] font-bold"
                                      />
                                    </th>
                                  ))}
                                  <th className="w-8" />
                                </tr>
                              </thead>
                              <tbody>
                                {block.rows.map((row, rIdx) => (
                                  <tr key={rIdx}>
                                    {block.headers.map((_, cIdx) => (
                                      <td key={cIdx} className="p-1">
                                        <input
                                          type="text"
                                          value={row[cIdx] ?? ''}
                                          onChange={(e) =>
                                            updateBlock(block.id, (b) => {
                                              if (b.type !== 'table' && b.type !== 'size-guide') return b;
                                              const nextRows = b.rows.map((r, kr) => {
                                                if (kr !== rIdx) return r;
                                                const copy = [...r];
                                                copy[cIdx] = e.target.value;
                                                return copy;
                                              });
                                              return { ...b, rows: nextRows };
                                            })
                                          }
                                          className="w-full px-2 py-1 rounded bg-slate-50 border border-slate-200"
                                        />
                                      </td>
                                    ))}
                                    <td className="p-1 text-center">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateBlock(block.id, (b) =>
                                            b.type === 'table' || b.type === 'size-guide'
                                              ? { ...b, rows: b.rows.filter((_, kr) => kr !== rIdx) }
                                              : b
                                          )
                                        }
                                        className="text-rose-600 font-bold cursor-pointer"
                                      >
                                        ×
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'table' || b.type === 'size-guide'
                                    ? {
                                        ...b,
                                        rows: [...b.rows, b.headers.map(() => '')],
                                      }
                                    : b
                                )
                              }
                              className="font-bold text-[#A87D47] hover:underline cursor-pointer"
                            >
                              + افزودن سطر
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'table' || b.type === 'size-guide'
                                    ? {
                                        ...b,
                                        headers: [...b.headers, `ستون ${b.headers.length + 1}`],
                                        rows: b.rows.map((r) => [...r, '']),
                                      }
                                    : b
                                )
                              }
                              className="font-bold text-[#142542] hover:underline cursor-pointer"
                            >
                              + افزودن ستون
                            </button>
                          </div>
                        </div>
                      )}

                      {block.type === 'columns' && (
                        <div className="space-y-2.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-600">تعداد ستون:</span>
                            <select
                              value={block.columnCount}
                              onChange={(e) => {
                                const nextCount = Number(e.target.value) === 3 ? 3 : 2;
                                updateBlock(block.id, (b) => {
                                  if (b.type !== 'columns') return b;
                                  const cols = [...b.columns];
                                  while (cols.length < nextCount) {
                                    cols.push({
                                      id: `col-${Date.now()}-${cols.length}`,
                                      items: [{ id: `ci-${Date.now()}`, type: 'paragraph', text: '' }],
                                    });
                                  }
                                  return {
                                    ...b,
                                    columnCount: nextCount,
                                    columns: cols.slice(0, nextCount),
                                  };
                                });
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                            >
                              <option value={2}>۲ ستونه</option>
                              <option value={3}>۳ ستونه</option>
                            </select>
                          </div>
                          <div
                            className={`grid gap-2.5 ${
                              block.columnCount === 3 ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'
                            }`}
                          >
                            {block.columns.map((col, colIdx) => (
                              <div
                                key={col.id}
                                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-[11px] text-slate-700">
                                    ستون {toPersianDigits(colIdx + 1)}
                                  </span>
                                  <select
                                    value=""
                                    onChange={(e) => {
                                      const cType = e.target.value as BlogColumnItem['type'];
                                      if (!cType) return;
                                      const newItem: BlogColumnItem = {
                                        id: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                        type: cType,
                                        text: cType === 'heading' ? 'عنوان ستون' : '',
                                        buttonLabel: cType === 'button' ? 'مشاهده' : undefined,
                                      };
                                      updateBlock(block.id, (b) =>
                                        b.type === 'columns'
                                          ? {
                                              ...b,
                                              columns: b.columns.map((c, k) =>
                                                k === colIdx ? { ...c, items: [...c.items, newItem] } : c
                                              ),
                                            }
                                          : b
                                      );
                                      e.currentTarget.value = '';
                                    }}
                                    className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold"
                                  >
                                    <option value="">+ افزودن به ستون</option>
                                    <option value="paragraph">متن</option>
                                    <option value="heading">تیتر</option>
                                    <option value="image">تصویر</option>
                                    <option value="button">دکمه</option>
                                  </select>
                                </div>

                                {col.items.map((cItem) => (
                                  <div key={cItem.id} className="space-y-1 bg-white p-2 rounded-lg border border-slate-200">
                                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                                      <span>{cItem.type}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateBlock(block.id, (b) =>
                                            b.type === 'columns'
                                              ? {
                                                  ...b,
                                                  columns: b.columns.map((c, k) =>
                                                    k === colIdx
                                                      ? {
                                                          ...c,
                                                          items: c.items.filter((x) => x.id !== cItem.id),
                                                        }
                                                      : c
                                                  ),
                                                }
                                              : b
                                          )
                                        }
                                        className="text-rose-600 cursor-pointer"
                                      >
                                        حذف
                                      </button>
                                    </div>
                                    {cItem.type === 'image' ? (
                                      <input
                                        type="text"
                                        dir="ltr"
                                        value={cItem.imageUrl || ''}
                                        onChange={(e) =>
                                          updateBlock(block.id, (b) =>
                                            b.type === 'columns'
                                              ? {
                                                  ...b,
                                                  columns: b.columns.map((c, k) =>
                                                    k === colIdx
                                                      ? {
                                                          ...c,
                                                          items: c.items.map((x) =>
                                                            x.id === cItem.id
                                                              ? { ...x, imageUrl: e.target.value }
                                                              : x
                                                          ),
                                                        }
                                                      : c
                                                  ),
                                                }
                                              : b
                                          )
                                        }
                                        placeholder="آدرس تصویر ستون"
                                        className="w-full px-2 py-1 rounded bg-slate-50 border border-slate-200 text-left font-mono text-[10px]"
                                      />
                                    ) : (
                                      <textarea
                                        rows={2}
                                        value={cItem.type === 'button' ? cItem.buttonLabel || '' : cItem.text}
                                        onChange={(e) =>
                                          updateBlock(block.id, (b) =>
                                            b.type === 'columns'
                                              ? {
                                                  ...b,
                                                  columns: b.columns.map((c, k) =>
                                                    k === colIdx
                                                      ? {
                                                          ...c,
                                                          items: c.items.map((x) =>
                                                            x.id === cItem.id
                                                              ? cItem.type === 'button'
                                                                ? { ...x, buttonLabel: e.target.value }
                                                                : { ...x, text: e.target.value }
                                                              : x
                                                          ),
                                                        }
                                                      : c
                                                  ),
                                                }
                                              : b
                                          )
                                        }
                                        className="w-full px-2 py-1 rounded bg-slate-50 border border-slate-200 text-[11px]"
                                      />
                                    )}
                                  </div>
                                ))}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {block.type === 'divider' && (
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-600">سبک جداکننده:</span>
                          <select
                            value={block.variant}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'divider'
                                  ? { ...b, variant: e.target.value as 'gold-line' | 'dots' | 'subtle' }
                                  : b
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                          >
                            <option value="gold-line">خط طلایی شَـم</option>
                            <option value="dots">سه نقطه ظریف</option>
                            <option value="subtle">خط ساده خاکستری</option>
                          </select>
                        </div>
                      )}

                      {block.type === 'button' && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={block.label}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'button' ? { ...b, label: e.target.value } : b
                              )
                            }
                            placeholder="متن دکمه"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                          />
                          <select
                            value={block.targetPage || ''}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'button'
                                  ? { ...b, targetPage: (e.target.value || undefined) as PageId | undefined }
                                  : b
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                          >
                            <option value="">لینک خارجی دستی</option>
                            <option value="shop">فروشگاه</option>
                            <option value="about">درباره ما</option>
                            <option value="contact">تماس با ما</option>
                            <option value="blog">صفحه اصلی مجله</option>
                          </select>
                          <select
                            value={block.variant}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'button'
                                  ? { ...b, variant: e.target.value as 'primary' | 'secondary' | 'gold' }
                                  : b
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                          >
                            <option value="primary">سرمه‌ای برند</option>
                            <option value="gold">طلایی ویژه</option>
                            <option value="secondary">سفید با حاشیه</option>
                          </select>
                          {!block.targetPage && (
                            <input
                              type="text"
                              dir="ltr"
                              value={block.url || ''}
                              onChange={(e) =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'button' ? { ...b, url: e.target.value } : b
                                )
                              }
                              placeholder="https://... یا /shop"
                              className="sm:col-span-3 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left font-mono"
                            />
                          )}
                        </div>
                      )}

                      {block.type === 'products' && (
                        <div className="space-y-2.5" data-testid={`products-block-editor-${idx}`}>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={block.title || ''}
                              onChange={(e) =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'products' ? { ...b, title: e.target.value } : b
                                )
                              }
                              placeholder="عنوان ویترین محصولات داخل مقاله"
                              className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                            />
                            <select
                              value={block.layout}
                              onChange={(e) =>
                                updateBlock(block.id, (b) =>
                                  b.type === 'products'
                                    ? { ...b, layout: e.target.value as 'grid' | 'row' }
                                    : b
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                            >
                              <option value="grid">شبکه ۳ ستونه</option>
                              <option value="row">چیدمان ۲ ستونه</option>
                            </select>
                          </div>

                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              value={productPickerQuery}
                              onChange={(e) => setProductPickerQuery(e.target.value)}
                              placeholder="جستجوی محصول واقعی از دیتابیس فروشگاه..."
                              className="w-full pr-8 pl-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto p-1">
                            {filteredStoreProducts.map((prod) => {
                              const picked = block.productIds.includes(prod.id);
                              return (
                                <label
                                  key={prod.id}
                                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                                    picked
                                      ? 'bg-[#0A1830] text-[#F5DFB5] border-[#0A1830]'
                                      : 'bg-slate-50 text-slate-700 border-slate-200'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={picked}
                                    onChange={(e) =>
                                      updateBlock(block.id, (b) => {
                                        if (b.type !== 'products') return b;
                                        const nextIds = e.target.checked
                                          ? [...b.productIds, prod.id]
                                          : b.productIds.filter((x) => x !== prod.id);
                                        return { ...b, productIds: nextIds };
                                      })
                                    }
                                    className="accent-[#C99E67]"
                                  />
                                  <span className="truncate font-semibold">{prod.name}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {block.type === 'collection' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value={block.categorySlug}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'collection' ? { ...b, categorySlug: e.target.value } : b
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                          >
                            <option value="all">همه محصولات</option>
                            {categories
                              .filter((c) => !c.parentId)
                              .map((c) => (
                                <option key={c.id} value={c.slug}>
                                  {c.name}
                                </option>
                              ))}
                          </select>
                          <input
                            type="text"
                            value={block.title}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'collection' ? { ...b, title: e.target.value } : b
                              )
                            }
                            placeholder="عنوان کالکشن"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                          />
                          <input
                            type="text"
                            value={block.subtitle || ''}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'collection' ? { ...b, subtitle: e.target.value } : b
                              )
                            }
                            placeholder="توضیح کالکشن"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                          />
                          <input
                            type="text"
                            value={block.ctaLabel || ''}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'collection' ? { ...b, ctaLabel: e.target.value } : b
                              )
                            }
                            placeholder="متن دکمه کالکشن"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                          />
                        </div>
                      )}

                      {block.type === 'banner' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={block.badge || ''}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'banner' ? { ...b, badge: e.target.value } : b
                              )
                            }
                            placeholder="برچسب بالای بنر"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                          />
                          <input
                            type="text"
                            value={block.title}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'banner' ? { ...b, title: e.target.value } : b
                              )
                            }
                            placeholder="تیتر بنر تبلیغاتی"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                          />
                          <input
                            type="text"
                            value={block.subtitle || ''}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'banner' ? { ...b, subtitle: e.target.value } : b
                              )
                            }
                            placeholder="متن تبلیغاتی زیرتیتر"
                            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                          />
                          <input
                            type="text"
                            value={block.ctaLabel || ''}
                            onChange={(e) =>
                              updateBlock(block.id, (b) =>
                                b.type === 'banner' ? { ...b, ctaLabel: e.target.value } : b
                              )
                            }
                            placeholder="متن دکمه بنر"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                          />
                          <div className="flex items-center gap-2">
                            <label className="flex items-center gap-1 text-[11px] font-bold">
                              <span>پس‌زمینه</span>
                              <input
                                type="color"
                                value={block.bgColor}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) =>
                                    b.type === 'banner' ? { ...b, bgColor: e.target.value } : b
                                  )
                                }
                              />
                            </label>
                            <label className="flex items-center gap-1 text-[11px] font-bold">
                              <span>متن</span>
                              <input
                                type="color"
                                value={block.textColor}
                                onChange={(e) =>
                                  updateBlock(block.id, (b) =>
                                    b.type === 'banner' ? { ...b, textColor: e.target.value } : b
                                  )
                                }
                              />
                            </label>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={!canManageBlog}
                onClick={() => setShowInserterAfterIdx(draft.blocks.length - 1)}
                className="w-full py-3 rounded-2xl border-2 border-dashed border-slate-200 hover:border-[#C99E67] text-slate-600 hover:text-[#142542] font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4 text-[#A87D47]" />
                <span>افزودن بلوک جدید در انتهای مقاله</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Tabbed Inspector Sidebar */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
          <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl text-[10px] font-bold">
            {(
              [
                { id: 'block', label: 'بلوک' },
                { id: 'seo', label: 'سئو' },
                { id: 'publish', label: 'انتشار' },
                { id: 'revisions', label: 'نسخه‌ها' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`inspector-tab-${t.id}`}
                onClick={() => setSidebarTab(t.id)}
                className={`py-1.5 rounded-lg cursor-pointer ${
                  sidebarTab === t.id ? 'bg-[#0A1830] text-[#F5DFB5]' : 'text-slate-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {sidebarTab === 'block' && (
            <div className="space-y-3">
              {selectedBlock ? (
                <>
                  <p className="font-extrabold text-[#142542] pb-2 border-b border-slate-100">
                    تنظیمات بلوک انتخاب‌شده
                  </p>
                  <div className="space-y-2">
                    <span className="block font-bold text-slate-600">تراز و جهت بلوک</span>
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                        {(
                          [
                            { id: 'right', icon: AlignRight },
                            { id: 'center', icon: AlignCenter },
                            { id: 'left', icon: AlignLeft },
                          ] as const
                        ).map((a) => {
                          const Icon = a.icon;
                          return (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() =>
                                updateBlock(selectedBlock.id, (b) => ({ ...b, align: a.id }))
                              }
                              className={`p-1.5 rounded-md cursor-pointer ${
                                selectedBlock.align === a.id
                                  ? 'bg-[#0A1830] text-[#F5DFB5]'
                                  : 'text-slate-600'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </button>
                          );
                        })}
                      </div>

                      <select
                        value={selectedBlock.dir || 'auto'}
                        onChange={(e) =>
                          updateBlock(selectedBlock.id, (b) => ({
                            ...b,
                            dir: e.target.value as 'rtl' | 'ltr' | 'auto',
                          }))
                        }
                        className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                      >
                        <option value="auto">جهت مقاله (خودکار)</option>
                        <option value="rtl">راست‌به‌چپ (RTL)</option>
                        <option value="ltr">چپ‌به‌راست (LTR)</option>
                      </select>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-slate-500 py-4 text-center">
                  روی یکی از بلوک‌های بوم کلیک کنید تا تنظیمات چیدمان آن نمایش داده شود.
                </p>
              )}

              {/* Bottom Article Related Products Picker */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <span className="block font-extrabold text-slate-800">
                  محصولات مرتبط انتهای مقاله ({toPersianDigits(draft.relatedProductIds.length)})
                </span>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {products
                    .filter((p) => p.publishStatus !== 'draft')
                    .map((prod) => {
                      const checked = draft.relatedProductIds.includes(prod.id);
                      return (
                        <label
                          key={prod.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                            checked
                              ? 'bg-[#0A1830] text-[#F5DFB5] border-[#0A1830]'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const nextIds = e.target.checked
                                ? [...draft.relatedProductIds, prod.id]
                                : draft.relatedProductIds.filter((id) => id !== prod.id);
                              updateDraft((prev) => ({ ...prev, relatedProductIds: nextIds }));
                            }}
                            className="accent-[#C99E67]"
                          />
                          <span className="truncate font-semibold">{prod.name}</span>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>
          )}

          {sidebarTab === 'seo' && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">نامک انگلیسی URL (Slug)</span>
                <input
                  type="text"
                  dir="ltr"
                  data-testid="blog-slug-input"
                  value={draft.slug}
                  onChange={(e) => updateDraft((prev) => ({ ...prev, slug: e.target.value }))}
                  placeholder="monochrome-wool-blazer-guide"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left font-mono"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-bold text-slate-700">عنوان سئو (SEO Title)</span>
                <input
                  type="text"
                  data-testid="blog-seo-title-input"
                  value={draft.seoTitle}
                  onChange={(e) => updateDraft((prev) => ({ ...prev, seoTitle: e.target.value }))}
                  placeholder={draft.title || 'عنوان نمایشی در گوگل'}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-bold text-slate-700">توضیحات متای سئو (Meta Description)</span>
                <textarea
                  rows={3}
                  data-testid="blog-seo-desc-input"
                  value={draft.seoDescription}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, seoDescription: e.target.value }))
                  }
                  placeholder="حداکثر ۱۶۰ کاراکتر برای نتایج جستجو"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
              </label>

              <div className="space-y-1.5">
                <span className="block font-bold text-slate-700">تصویر اشتراک‌گذاری شبکه‌ها (OG Image)</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.ogImage}
                    onChange={(e) => updateDraft((prev) => ({ ...prev, ogImage: e.target.value }))}
                    placeholder="/uploads/... (پیش‌فرض: کاور مقاله)"
                    className="flex-1 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-left font-mono text-[11px]"
                  />
                  <label className="px-2.5 py-1.5 rounded-xl bg-[#0A1830] text-[#F5DFB5] font-bold cursor-pointer">
                    آپلود
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          void handleUploadImage(
                            'og',
                            file,
                            (res) => updateDraft((prev) => ({ ...prev, ogImage: res.url })),
                            { width: 1200, height: 630 }
                          );
                        }
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Google Snippet Preview */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <span className="text-[10px] font-bold text-slate-400">پیش‌نمایش نتیجه گوگل</span>
                <p className="text-sm font-bold text-blue-800 truncate">
                  {draft.seoTitle || draft.title || 'عنوان مقاله شَـم گالری'}
                </p>
                <p dir="ltr" className="text-[10px] font-mono text-emerald-700 truncate">
                  shamgallery.ir/blog/{draft.slug || slugifyTitle(draft.title || 'article')}
                </p>
                <p className="text-[11px] text-slate-600 line-clamp-2">
                  {draft.seoDescription || draft.excerpt || 'توضیحات متای مقاله برای موتورهای جستجو...'}
                </p>
              </div>
            </div>
          )}

          {sidebarTab === 'publish' && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="font-bold text-slate-700">وضعیت انتشار</span>
                <select
                  data-testid="blog-status-select"
                  value={draft.status}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      status: e.target.value as 'published' | 'draft' | 'scheduled',
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
                >
                  <option value="published">منتشرشده (فوری در سایت)</option>
                  <option value="draft">پیش‌نویس (مخفی از کاربران)</option>
                  <option value="scheduled">زمان‌بندی‌شده (انتشار در تاریخ آینده)</option>
                </select>
              </label>

              {draft.status === 'scheduled' && (
                <label className="block space-y-1 p-3 rounded-xl bg-amber-50/70 border border-[#C99E67]/40">
                  <span className="font-bold text-[#142542] flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5 text-[#A87D47]" />
                    <span>تاریخ و ساعت انتشار خودکار</span>
                  </span>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    data-testid="blog-scheduled-at-input"
                    value={draft.scheduledAt}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, scheduledAt: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-left font-mono"
                  />
                </label>
              )}

              <div className="space-y-1">
                <span className="block font-bold text-slate-700">تاریخ نمایش (شمسی)</span>
                <JalaliDatePicker
                  value={draft.publishedAt}
                  onChange={(val) => updateDraft((prev) => ({ ...prev, publishedAt: val }))}
                  ariaLabel="تاریخ انتشار مقاله"
                />
              </div>

              <label className="block space-y-1">
                <span className="font-bold text-slate-700">دسته‌بندی مقاله</span>
                <input
                  type="text"
                  list="sham-blog-categories"
                  data-testid="blog-category-input"
                  value={draft.category}
                  onChange={(e) => updateDraft((prev) => ({ ...prev, category: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
                />
                <datalist id="sham-blog-categories">
                  {DEFAULT_CATEGORIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </label>

              <label className="block space-y-1">
                <span className="font-bold text-slate-700">برچسب‌ها (با «،» جدا کنید)</span>
                <input
                  type="text"
                  data-testid="blog-tags-input"
                  value={draft.tagsInput}
                  onChange={(e) => updateDraft((prev) => ({ ...prev, tagsInput: e.target.value }))}
                  placeholder="ابریشم، استایل شبانه، کت پشمی"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">نویسنده</span>
                  <input
                    type="text"
                    value={draft.author}
                    onChange={(e) => updateDraft((prev) => ({ ...prev, author: e.target.value }))}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-700">زمان مطالعه (دقیقه)</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    placeholder="خودکار"
                    value={draft.readingTimeMinutes}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, readingTimeMinutes: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 tabular-nums"
                  />
                </label>
              </div>

              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50/70 border border-[#C99E67]/40 font-bold text-[#142542] cursor-pointer w-full">
                <input
                  type="checkbox"
                  checked={draft.featured}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, featured: e.target.checked }))
                  }
                  className="accent-[#0A1830]"
                />
                <Sparkles className="w-3.5 h-3.5 text-[#A87D47]" />
                <span>نمایش به‌عنوان سرمقاله ویژه (Featured)</span>
              </label>

              <ResponsiveMediaFrameControls
                label="کادر کاور در ۳ دستگاه"
                slotKey="blog-cover"
                frame={draft.mediaFrame}
                activeViewport="desktop"
                uploadedDims={uploadedCoverDims}
                authToken={authToken}
                fallbackImageUrl={draft.coverImage}
                onNotify={onNotify}
                onChange={(mediaFrame) => updateDraft((prev) => ({ ...prev, mediaFrame }))}
              />
            </div>
          )}

          {sidebarTab === 'revisions' && (
            <div className="space-y-2.5" data-testid="blog-revisions-panel">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-[#142542] inline-flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#A87D47]" />
                  <span>تاریخچه نسخه‌های مقاله</span>
                </span>
                <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                  {toPersianDigits(draft.revisions.length)} نسخه
                </span>
              </div>

              {draft.revisions.length === 0 ? (
                <div className="p-6 text-center text-slate-400 space-y-1">
                  <FileClock className="w-7 h-7 mx-auto opacity-45" />
                  <p>پس از اولین ذخیره یا انتشار، نسخه‌های قبلی برای بازیابی در اینجا ذخیره می‌شوند.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {draft.revisions.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-800 truncate">{rev.title}</span>
                        <button
                          type="button"
                          data-testid={`restore-revision-${rev.id}`}
                          disabled={!canManageBlog}
                          onClick={() => handleRestoreRevision(rev)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#0A1830] text-[#F5DFB5] text-[10px] font-bold cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>بازیابی</span>
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-500">
                        {rev.savedAt} · {rev.author} · {toPersianDigits(rev.blocks?.length || 0)} بلوک
                      </p>
                      {rev.note && (
                        <p className="text-[10px] font-semibold text-[#A87D47]">{rev.note}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
