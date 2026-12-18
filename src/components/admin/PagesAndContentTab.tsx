import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Globe, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { CmsPage } from '../../types/store';
import { toPersianDigits } from '../../utils/storeLogic';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';

interface PagesAndContentTabProps {
  cmsPages: CmsPage[];
  activeLocale: 'fa' | 'en';
  enTranslations: Record<string, string>;
  onSavePages: (next: CmsPage[], summary: string) => void;
  onSaveTranslations: (
    locale: 'fa' | 'en',
    translations: Record<string, string>,
    summary: string
  ) => void;
}

const PAGE_TYPE_LABELS: Record<CmsPage['pageType'], string> = {
  legal: 'قوانین و حریم خصوصی',
  'shipping-guide': 'راهنمای ارسال و بازگشت',
  faq: 'سوالات متداول',
  campaign: 'صفحه کمپین تبلیغاتی',
  custom: 'صفحه آزاد',
};

export const PagesAndContentTab: React.FC<PagesAndContentTabProps> = ({
  cmsPages,
  activeLocale,
  enTranslations,
  onSavePages,
  onSaveTranslations,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [pageType, setPageType] = useState<CmsPage['pageType']>('custom');
  const [body, setBody] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [status, setStatus] = useState<'published' | 'draft'>('published');
  const [feedback, setFeedback] = useState<string | null>(null);

  const [enHeroTitle, setEnHeroTitle] = useState(
    enTranslations['hero.slide1.title'] || 'More than Fashion'
  );
  const [enHeroSubtitle, setEnHeroSubtitle] = useState(
    enTranslations['hero.slide1.subtitle'] ||
      'Luminous elegance under moonlight — silk and linen ateliers.'
  );
  const [enCta, setEnCta] = useState(
    enTranslations['hero.slide1.cta'] || 'Explore Collection'
  );

  useEffect(() => {
    setEnHeroTitle(enTranslations['hero.slide1.title'] || 'More than Fashion');
    setEnHeroSubtitle(
      enTranslations['hero.slide1.subtitle'] ||
        'Luminous elegance under moonlight — silk and linen ateliers.'
    );
    setEnCta(enTranslations['hero.slide1.cta'] || 'Explore Collection');
  }, [enTranslations]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setSlug('');
    setPageType('custom');
    setBody('');
    setSeoTitle('');
    setSeoDescription('');
    setStatus('published');
  };

  const handleEdit = (p: CmsPage) => {
    setEditingId(p.id);
    setTitle(p.title);
    setSlug(p.slug);
    setPageType(p.pageType);
    setBody(p.body);
    setSeoTitle(p.seoTitle);
    setSeoDescription(p.seoDescription);
    setStatus(p.status);
  };

  const handleSubmitPage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !slug.trim()) return;
    const cleanSlug = slug.trim().toLowerCase().replace(/\s+/g, '-');
    if (editingId) {
      const next = cmsPages.map((p) =>
        p.id === editingId
          ? {
              ...p,
              title: title.trim(),
              slug: cleanSlug,
              pageType,
              body: body.trim(),
              seoTitle: seoTitle.trim() || title.trim(),
              seoDescription: seoDescription.trim(),
              status,
              updatedAt: 'هم‌اکنون',
            }
          : p
      );
      onSavePages(next, `ویرایش صفحه «${title.trim()}»`);
      notify(`صفحه «${title.trim()}» ذخیره شد.`);
    } else {
      const created: CmsPage = {
        id: `pg-${Date.now()}`,
        slug: cleanSlug,
        title: title.trim(),
        pageType,
        body: body.trim(),
        seoTitle: seoTitle.trim() || title.trim(),
        seoDescription: seoDescription.trim(),
        status,
        updatedAt: 'هم‌اکنون',
      };
      onSavePages([created, ...cmsPages], `ایجاد صفحه جدید «${created.title}»`);
      notify(`صفحه جدید «${created.title}» ایجاد شد.`);
    }
    resetForm();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#0A1830]" />
            <AdminEditableText
              contentKey="admin.tab.pages.title"
              fallback="مدیریت صفحات سایت و محتوای چندزبانه"
            />
            <span>({toPersianDigits(cmsPages.length)} صفحه)</span>
          </h2>
          <p className="text-xs text-slate-500">
            ساخت صفحات قوانین، راهنمای ارسال، سوالات متداول، لندینگ کمپین و تنظیم سئوی اختصاصی هر صفحه
          </p>
        </div>
        {feedback && (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{feedback}</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 text-xs">
        <div className="xl:col-span-7 space-y-3">
          {cmsPages.map((pg) => (
            <div
              key={pg.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-extrabold text-sm text-slate-900">{pg.title}</span>
                  <span className="text-slate-500 mr-2" dir="ltr">
                    /page/{pg.slug}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-slate-700">
                    {PAGE_TYPE_LABELS[pg.pageType]}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold ${
                      pg.status === 'published'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {pg.status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleEdit(pg)}
                    aria-label={`ویرایش ${pg.title}`}
                    className="p-1.5 rounded-lg bg-[#0A1830] text-white cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSavePages(
                        cmsPages.filter((x) => x.id !== pg.id),
                        `حذف صفحه «${pg.title}»`
                      )
                    }
                    aria-label={`حذف ${pg.title}`}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-slate-600 line-clamp-2">{pg.body}</p>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleSubmitPage}
          className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3 h-fit"
        >
          <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100">
            {editingId ? 'ویرایش صفحه' : 'ایجاد صفحه جدید'}
          </h3>
          <div>
            <label className="block font-bold text-slate-700 mb-1">عنوان صفحه *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="قوانین و حریم خصوصی"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">نامک (Slug) *</label>
              <input
                type="text"
                dir="ltr"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="terms"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">نوع صفحه</label>
              <select
                value={pageType}
                onChange={(e) => setPageType(e.target.value as CmsPage['pageType'])}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                {(Object.keys(PAGE_TYPE_LABELS) as CmsPage['pageType'][]).map((k) => (
                  <option key={k} value={k}>
                    {PAGE_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">محتوای صفحه</label>
            <textarea
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">عنوان سئو (Meta Title)</label>
            <input
              type="text"
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">توضیحات سئو (Meta Description)</label>
            <input
              type="text"
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">وضعیت انتشار</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              <option value="published">منتشرشده</option>
              <option value="draft">پیش‌نویس</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-[#0A1830] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#C99E67]" />
              <span>{editingId ? 'ذخیره صفحه' : 'ساخت صفحه'}</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-4 py-2.5 rounded-xl border border-slate-200 font-bold text-slate-700 cursor-pointer"
              >
                لغو
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Multilingual Translations Section */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#A87D47]" />
            <span>مدیریت چندزبانگی فروشگاه (فارسی / انگلیسی)</span>
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onSaveTranslations('fa', enTranslations, 'تنظیم زبان پیش‌فرض فروشگاه به فارسی')
              }
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                activeLocale === 'fa' ? 'bg-[#0A1830] text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              فارسی (RTL)
            </button>
            <button
              type="button"
              onClick={() =>
                onSaveTranslations('en', enTranslations, 'تنظیم زبان فروشگاه به انگلیسی')
              }
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                activeLocale === 'en' ? 'bg-[#0A1830] text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              English (EN)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Hero Title (EN)</label>
            <input
              type="text"
              dir="ltr"
              value={enHeroTitle}
              onChange={(e) => setEnHeroTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Hero Subtitle (EN)</label>
            <input
              type="text"
              dir="ltr"
              value={enHeroSubtitle}
              onChange={(e) => setEnHeroSubtitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Hero CTA (EN)</label>
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={enCta}
                onChange={(e) => setEnCta(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
              <button
                type="button"
                onClick={() => {
                  onSaveTranslations(
                    activeLocale,
                    {
                      ...enTranslations,
                      'hero.slide1.title': enHeroTitle,
                      'hero.slide1.subtitle': enHeroSubtitle,
                      'hero.slide1.cta': enCta,
                    },
                    'ذخیره ترجمه‌های انگلیسی فروشگاه'
                  );
                  notify('ترجمه‌های انگلیسی ذخیره شد.');
                }}
                className="px-3 py-2 rounded-xl bg-[#0A1830] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>ذخیره</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
