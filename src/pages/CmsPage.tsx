import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, ChevronLeft, FileText, Pencil, ShoppingBag } from 'lucide-react';
import type {
  CategoryKey,
  CmsPage as CmsPageType,
  EditableContentMap,
  PageId,
  SiteAppearanceConfig,
} from '../types/store';
import { isElementHidden, mergeElementStyleForViewport } from '../utils/storeLogic';
import { useDeviceViewport } from '../contexts/DeviceViewportContext';
import { EditableText } from '../components/EditableText';
import { HeroWaveHeader } from '../components/HeroWaveHeader';

interface CmsPageProps {
  pageData: CmsPageType | undefined;
  allPages: CmsPageType[];
  content?: EditableContentMap;
  appearance?: SiteAppearanceConfig;
  editMode?: boolean;
  onSaveContent?: (key: string, val: string) => void;
  onToggleHideElement?: (elementId: string, hide: boolean) => void;
  onSelectSection?: (sectionId: string) => void;
  onUpdateCmsPage?: (page: CmsPageType) => void;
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

export const CmsPage: React.FC<CmsPageProps> = ({
  pageData,
  allPages,
  content = {},
  appearance,
  editMode = false,
  onSaveContent = () => {},
  onToggleHideElement,
  onSelectSection,
  onUpdateCmsPage,
  onNavigate,
  onBack,
}) => {
  const publishedPages = allPages.filter((p) => p.status === 'published');
  const activePage = pageData || publishedPages[0];
  const [editingCms, setEditingCms] = useState(false);
  const [draftTitle, setDraftTitle] = useState(activePage?.title || '');
  const [draftBody, setDraftBody] = useState(activePage?.body || '');

  useEffect(() => {
    setDraftTitle(activePage?.title || '');
    setDraftBody(activePage?.body || '');
    setEditingCms(false);
  }, [activePage?.id, activePage?.title, activePage?.body]);

  const activeViewport = useDeviceViewport();
  const cmsStyle = appearance?.sectionStyles?.cms
    ? mergeElementStyleForViewport(appearance.sectionStyles.cms, activeViewport)
    : undefined;

  if (!activePage) {
    return (
      <div>
        <HeroWaveHeader
          title="صفحه در دسترس نیست"
          subtitle="صفحه مورد نظر یافت نشد یا هنوز منتشر نشده است."
          appearance={appearance}
          sectionId="cms"
          editMode={editMode}
          onSaveContent={onSaveContent}
          onToggleHideElement={onToggleHideElement}
          onSelectSection={onSelectSection}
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

  const handleSaveCmsInline = () => {
    if (!onUpdateCmsPage) return;
    const cleanTitle = draftTitle.trim();
    const cleanBody = draftBody.trim();
    if (!cleanTitle) return;
    onUpdateCmsPage({
      ...activePage,
      title: cleanTitle,
      body: cleanBody,
    });
    setEditingCms(false);
  };

  return (
    <div
      style={{
        backgroundColor: cmsStyle?.bgColor || undefined,
        color: cmsStyle?.textColor || undefined,
        paddingTop: cmsStyle?.paddingY ? `${cmsStyle.paddingY}px` : undefined,
        paddingBottom: cmsStyle?.paddingY ? `${cmsStyle.paddingY}px` : undefined,
      }}
    >
      <HeroWaveHeader
        title={activePage.title}
        subtitle={PAGE_TYPE_LABELS[activePage.pageType] || 'شَـم گالری'}
        appearance={appearance}
        sectionId="cms"
        editMode={editMode}
        onSaveContent={onSaveContent}
        onToggleHideElement={onToggleHideElement}
        onSelectSection={onSelectSection}
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav className="flex items-center gap-2 text-sm text-[#526583]" aria-label="مسیر صفحه">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="hover:text-[#142542] cursor-pointer"
            >
              <EditableText
                contentKey="cms.breadcrumbHome"
                value={content['cms.breadcrumbHome'] || 'خانه'}
                editMode={editMode}
                onSave={onSaveContent}
              />
            </button>
            <ChevronLeft className="w-4 h-4" />
            <span className="font-semibold text-[#142542]">{activePage.title}</span>
          </nav>

          {editMode && onSelectSection && (
            <button
              type="button"
              onClick={() => onSelectSection('cms')}
              className="px-3 py-1 rounded-full bg-[#C99E67] text-[#0A1830] text-[11px] font-bold shadow cursor-pointer"
            >
              ✎ ویرایش صفحه قوانین / CMS
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <article
            style={{
              borderRadius: cmsStyle?.borderRadiusPx ? `${cmsStyle.borderRadiusPx}px` : undefined,
              textAlign: cmsStyle?.textAlign || undefined,
              fontSize: cmsStyle?.fontSizePx ? `${cmsStyle.fontSizePx}px` : undefined,
            }}
            className="lg:col-span-8 silk-card rounded-3xl p-7 sm:p-9 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#C99E67]/20">
              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                <FileText className="w-5 h-5 text-[#A87D47] shrink-0" />
                {editingCms ? (
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#C99E67] text-base sm:text-xl font-bold text-[#142542] focus:outline-none"
                  />
                ) : (
                  <h2 className="text-xl sm:text-2xl font-bold text-[#142542] truncate">
                    {activePage.title}
                  </h2>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-[#64748B]">به‌روزرسانی: {activePage.updatedAt}</span>
                {editMode && onUpdateCmsPage && !editingCms && (
                  <button
                    type="button"
                    onClick={() => setEditingCms(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0A1830] text-[#F5DFB5] text-[11px] font-bold cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>ویرایش متن صفحه</span>
                  </button>
                )}
              </div>
            </div>

            {editingCms ? (
              <div className="space-y-3">
                <textarea
                  rows={8}
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl bg-white border border-[#C99E67] text-sm text-[#142542] leading-7 focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveCmsInline}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>ذخیره تغییرات متن</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTitle(activePage.title);
                      setDraftBody(activePage.body);
                      setEditingCms(false);
                    }}
                    className="px-4 py-2 rounded-full bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    انصراف
                  </button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => {
                  if (editMode && onUpdateCmsPage) {
                    setEditingCms(true);
                  }
                }}
                className={`text-sm sm:text-base text-[#334155] leading-8 whitespace-pre-line ${
                  editMode && onUpdateCmsPage
                    ? 'cursor-text rounded-2xl p-2 -m-2 hover:bg-[#FAF5EC]/80 hover:outline-1 hover:outline-dashed hover:outline-[#C99E67]'
                    : ''
                }`}
              >
                {activePage.body}
              </div>
            )}

            <div className="pt-4 border-t border-[#C99E67]/20 flex flex-wrap items-center gap-3">
              {(!isElementHidden(appearance, 'el:cms.shopBtn') || editMode) && (
                <button
                  type="button"
                  onClick={() => onNavigate('shop', { category: 'all' })}
                  className={`px-6 py-2.5 rounded-full gold-gradient-btn text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer ${
                    isElementHidden(appearance, 'el:cms.shopBtn') ? 'opacity-40' : ''
                  }`}
                >
                  <ShoppingBag className="w-4 h-4" />
                  <EditableText
                    contentKey="cms.shopBtn"
                    value={content['cms.shopBtn'] || 'مشاهده محصولات فروشگاه'}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:cms.shopBtn"
                    hidden={isElementHidden(appearance, 'el:cms.shopBtn')}
                    onToggleHide={onToggleHideElement}
                  />
                </button>
              )}
              {(!isElementHidden(appearance, 'el:cms.backBtn') || editMode) && (
                <button
                  type="button"
                  onClick={() => (onBack ? onBack() : onNavigate('home'))}
                  className={`px-5 py-2.5 rounded-full bg-white border border-[#C99E67]/40 text-xs sm:text-sm font-semibold text-[#142542] hover:bg-[#F3EBD9] inline-flex items-center gap-1.5 cursor-pointer ${
                    isElementHidden(appearance, 'el:cms.backBtn') ? 'opacity-40' : ''
                  }`}
                >
                  <ArrowRight className="w-4 h-4" />
                  <EditableText
                    contentKey="cms.backBtn"
                    value={content['cms.backBtn'] || 'بازگشت به صفحه قبل'}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:cms.backBtn"
                    hidden={isElementHidden(appearance, 'el:cms.backBtn')}
                    onToggleHide={onToggleHideElement}
                  />
                </button>
              )}
            </div>
          </article>

          {publishedPages.length > 1 && (!isElementHidden(appearance, 'el:cms.sidebar') || editMode) && (
            <aside
              className={`relative lg:col-span-4 silk-card rounded-3xl p-5 space-y-3 ${
                isElementHidden(appearance, 'el:cms.sidebar')
                  ? 'opacity-40 outline-2 outline-dashed outline-rose-400'
                  : ''
              }`}
            >
              {editMode && onToggleHideElement && (
                <button
                  type="button"
                  onClick={() =>
                    onToggleHideElement('el:cms.sidebar', !isElementHidden(appearance, 'el:cms.sidebar'))
                  }
                  className="px-2 py-0.5 rounded bg-[#0A1830] text-[#F5DFB5] text-[10px] font-bold cursor-pointer"
                >
                  {isElementHidden(appearance, 'el:cms.sidebar') ? '↺ بازگردانی ستون' : '× حذف ستون'}
                </button>
              )}
              <h3 className="text-sm font-bold text-[#142542] pb-2 border-b border-[#C99E67]/20">
                <EditableText
                  contentKey="cms.sidebarTitle"
                  value={content['cms.sidebarTitle'] || 'سایر صفحات راهنما و قوانین'}
                  editMode={editMode}
                  onSave={onSaveContent}
                />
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
