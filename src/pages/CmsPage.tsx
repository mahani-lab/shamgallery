import React from 'react';
import { ArrowRight, ChevronLeft, FileText, ShoppingBag } from 'lucide-react';
import type { CategoryKey, CmsPage as CmsPageType, PageId } from '../types/store';
import { HeroWaveHeader } from '../components/HeroWaveHeader';

interface CmsPageProps {
  pageData: CmsPageType | undefined;
  allPages: CmsPageType[];
  onNavigate: (page: PageId, options?: { category?: CategoryKey | 'all'; slug?: string }) => void;
  onBack?: () => void;
}

const PAGE_TYPE_LABELS: Record<CmsPageType['pageType'], string> = {
  legal: 'قوانین و حریم خصوصی',
  faq: 'پرسش‌های متداول',
  'shipping-guide': 'راهنمای ارسال و مرجوعی',
  campaign: 'صفحه کمپین و جشنواره',
  custom: 'صفحه اختصاصی',
};

export const CmsPage: React.FC<CmsPageProps> = ({ pageData, allPages, onNavigate, onBack }) => {
  const publishedPages = allPages.filter((p) => p.status === 'published');
  const activePage = pageData || publishedPages[0];

  if (!activePage) {
    return (
      <div>
        <HeroWaveHeader
          title="صفحه در دسترس نیست"
          subtitle="صفحه مورد نظر یافت نشد یا هنوز منتشر نشده است."
          editMode={false}
          onSaveContent={() => {}}
        />
        <div className="max-w-3xl mx-auto px-4 pt-10 text-center space-y-4">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="px-6 py-3 rounded-full gold-gradient-btn text-sm font-bold cursor-pointer"
          >
            بازگشت به صفحه اصلی
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <HeroWaveHeader
        title={activePage.title}
        subtitle={PAGE_TYPE_LABELS[activePage.pageType] || 'شَـم گالری'}
        editMode={false}
        onSaveContent={() => {}}
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        <nav className="flex items-center gap-2 text-sm text-[#526583]" aria-label="مسیر صفحه">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="hover:text-[#142542] cursor-pointer"
          >
            خانه
          </button>
          <ChevronLeft className="w-4 h-4" />
          <span className="font-semibold text-[#142542]">{activePage.title}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <article className="lg:col-span-8 silk-card rounded-3xl p-7 sm:p-9 space-y-5">
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#C99E67]/20">
              <div className="flex items-center gap-2.5">
                <FileText className="w-5 h-5 text-[#A87D47]" />
                <h2 className="text-xl sm:text-2xl font-bold text-[#142542]">{activePage.title}</h2>
              </div>
              <span className="text-xs text-[#64748B]">به‌روزرسانی: {activePage.updatedAt}</span>
            </div>

            <div className="text-sm sm:text-base text-[#334155] leading-8 whitespace-pre-line">
              {activePage.body}
            </div>

            <div className="pt-4 border-t border-[#C99E67]/20 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('shop', { category: 'all' })}
                className="px-6 py-2.5 rounded-full gold-gradient-btn text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>مشاهده محصولات فروشگاه</span>
              </button>
              <button
                type="button"
                onClick={() => (onBack ? onBack() : onNavigate('home'))}
                className="px-5 py-2.5 rounded-full bg-white border border-[#C99E67]/40 text-xs sm:text-sm font-semibold text-[#142542] hover:bg-[#F3EBD9] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
                <span>بازگشت به صفحه قبل</span>
              </button>
            </div>
          </article>

          {publishedPages.length > 1 && (
            <aside className="lg:col-span-4 silk-card rounded-3xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#142542] pb-2 border-b border-[#C99E67]/20">
                سایر صفحات راهنما و قوانین
              </h3>
              <div className="space-y-2">
                {publishedPages.map((pg) => (
                  <button
                    key={pg.id}
                    type="button"
                    onClick={() => onNavigate('cms', { slug: pg.slug })}
                    className={`w-full text-right px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      pg.slug === activePage.slug
                        ? 'bg-[#142542] text-[#F5DFB5] font-bold'
                        : 'bg-[#FAF5EC] text-[#142542] hover:bg-[#E8D2B0]/50'
                    }`}
                  >
                    {pg.title}
                  </button>
                ))}
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
};
