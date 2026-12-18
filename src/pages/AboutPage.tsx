import React from 'react';
import { ArrowLeft, Gem, Moon, Sparkles } from 'lucide-react';
import { HERO_MEDIA } from '../data/products';
import type { DeviceViewportKey, EditableContentMap, PageId, SiteAppearanceConfig } from '../types/store';
import {
  hasManualMediaDimensions,
  isElementHidden,
  mergeElementStyleForViewport,
  resolveElementTransformStyle,
} from '../utils/storeLogic';
import { useDeviceViewport } from '../contexts/DeviceViewportContext';
import { EditableText } from '../components/EditableText';
import { HeroWaveHeader } from '../components/HeroWaveHeader';
import { ResponsiveMediaImg } from '../components/ResponsiveMediaImg';

interface AboutPageProps {
  content: EditableContentMap;
  appearance?: SiteAppearanceConfig;
  previewViewport?: DeviceViewportKey;
  selectedLiveElementId?: string | null;
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  onToggleHideElement?: (elementId: string, hide: boolean) => void;
  onSelectSection?: (sectionId: string) => void;
  onNavigate: (page: PageId) => void;
}

const AboutPageComponent: React.FC<AboutPageProps> = ({
  content,
  appearance,
  previewViewport = 'desktop',
  selectedLiveElementId = null,
  editMode,
  onSaveContent,
  onToggleHideElement,
  onSelectSection,
  onNavigate,
}) => {
  const activeViewport = useDeviceViewport(previewViewport);
  const aboutStyle = appearance?.sectionStyles?.about
    ? mergeElementStyleForViewport(appearance.sectionStyles.about, activeViewport)
    : undefined;

  return (
    <div
      style={{
        backgroundColor: aboutStyle?.bgColor || undefined,
        color: aboutStyle?.textColor || undefined,
        paddingTop: aboutStyle?.paddingY ? `${aboutStyle.paddingY}px` : undefined,
        paddingBottom: aboutStyle?.paddingY ? `${aboutStyle.paddingY}px` : undefined,
        fontSize: aboutStyle?.fontSizePx ? `${aboutStyle.fontSizePx}px` : undefined,
        textAlign: aboutStyle?.textAlign || undefined,
      }}
    >
      <HeroWaveHeader
        title={content['about.title']}
        subtitle={content['about.subtitle']}
        titleContentKey="about.title"
        subtitleContentKey="about.subtitle"
        appearance={appearance}
        sectionId="about"
        editMode={editMode}
        onSaveContent={onSaveContent}
        onToggleHideElement={onToggleHideElement}
        onSelectSection={onSelectSection}
      />

      {(!aboutStyle?.hideOnViewport || editMode) && (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-12">
        <div
          style={{
            borderRadius: aboutStyle?.borderRadiusPx ? `${aboutStyle.borderRadiusPx}px` : undefined,
          }}
          className="relative silk-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
        >
          {editMode && onSelectSection && (
            <button
              type="button"
              onClick={() => onSelectSection('about')}
              className="absolute top-3 left-3 z-20 px-3 py-1 rounded-full bg-[#C99E67] text-[#0A1830] text-[11px] font-bold shadow cursor-pointer"
            >
              ✎ ویرایش صفحه درباره ما
            </button>
          )}
          {(!isElementHidden(appearance, 'el:about.heroImage') || editMode) && (
            <div
              className={`relative lg:col-span-5 ${
                hasManualMediaDimensions(appearance?.mediaFrames?.about, activeViewport)
                  ? 'flex items-center justify-center p-2'
                  : 'aspect-[1376/768] lg:aspect-auto lg:min-h-[320px]'
              } bg-[#08152C] ${
                isElementHidden(appearance, 'el:about.heroImage') ? 'opacity-40 outline-2 outline-dashed outline-rose-400' : ''
              }`}
            >
              {editMode && onToggleHideElement && (
                <button
                  type="button"
                  onClick={() =>
                    onToggleHideElement('el:about.heroImage', !isElementHidden(appearance, 'el:about.heroImage'))
                  }
                  className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full bg-[#0A1830]/90 text-[#F5DFB5] border border-[#C99E67] text-[10px] font-bold cursor-pointer shadow"
                >
                  {isElementHidden(appearance, 'el:about.heroImage') ? '↺ بازگردانی تصویر' : '× حذف تصویر'}
                </button>
              )}
              <ResponsiveMediaImg
                src={appearance?.aboutImage || appearance?.storyImage || HERO_MEDIA.heroModel}
                alt="داستان آتلیه شَـم گالری"
                frame={appearance?.mediaFrames?.about}
                defaults={{
                  desktop: { widthPct: 100, objectFit: 'cover', objectPosition: 'right' },
                  tablet: { widthPct: 100, objectFit: 'contain', objectPosition: 'center' },
                  mobile: { widthPct: 100, objectFit: 'contain', objectPosition: 'center' },
                }}
                loading="lazy"
                decoding="async"
                data-live-el="el:about.heroImage"
                data-live-label="تصویر درباره ما"
                className={`w-full h-full mx-auto ${
                  selectedLiveElementId === 'el:about.heroImage' ? 'sham-live-selected' : ''
                }`}
              />
            </div>
          )}
          <div className={`${isElementHidden(appearance, 'el:about.heroImage') && !editMode ? 'lg:col-span-12' : 'lg:col-span-7'} p-8 sm:p-12 flex flex-col justify-center space-y-5`}>
            <p className="text-xs font-bold text-[#A87D47] tracking-wider">
              <EditableText
                contentKey="story.kicker"
                value={content['story.kicker']}
                editMode={editMode}
                onSave={onSaveContent}
                elementId="el:about.kicker"
                hidden={isElementHidden(appearance, 'el:about.kicker')}
                onToggleHide={onToggleHideElement}
              />
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#142542]">
              <EditableText
                contentKey="story.title"
                value={content['story.title']}
                editMode={editMode}
                onSave={onSaveContent}
                elementId="el:about.storyTitle"
                hidden={isElementHidden(appearance, 'el:about.storyTitle')}
                onToggleHide={onToggleHideElement}
              />
            </h2>
            <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
              <EditableText
                contentKey="story.description"
                value={content['story.description']}
                editMode={editMode}
                onSave={onSaveContent}
                multiline
                elementId="el:about.storyDesc"
                hidden={isElementHidden(appearance, 'el:about.storyDesc')}
                onToggleHide={onToggleHideElement}
              />
            </p>
            <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
              <EditableText
                contentKey="about.extraBody"
                value={
                  content['about.extraBody'] ||
                  'تمامی الگوها در آتلیه شَـم با الهام از سکوت شاعرانه شب‌های مهتابی و ترکیب بافت‌های طبیعی ابریشم، کتان و پشم مرینوس طراحی می‌شوند تا لباسی ماندگار و فراتر از ترندهای گذرا در کمد شما بماند.'
                }
                editMode={editMode}
                onSave={onSaveContent}
                multiline
                elementId="el:about.extraBody"
                hidden={isElementHidden(appearance, 'el:about.extraBody')}
                onToggleHide={onToggleHideElement}
              />
            </p>
            {(!isElementHidden(appearance, 'el:about.ctaBtn') || editMode) && (
              <div>
                <button
                  type="button"
                  data-live-el="el:about.ctaBtn"
                  data-live-label="دکمه درباره ما"
                  data-live-content-key="about.ctaBtn"
                  style={resolveElementTransformStyle(
                    appearance?.elementStyles?.['el:about.ctaBtn'],
                    previewViewport
                  )}
                  onClick={() => {
                    const link = appearance?.sectionLinks?.aboutCta;
                    if (link?.customUrl && (link.customUrl.startsWith('/') || /^https?:\/\//i.test(link.customUrl))) {
                      window.location.assign(link.customUrl);
                      return;
                    }
                    onNavigate(link?.targetPage || 'shop');
                  }}
                  className={`inline-flex items-center gap-2 px-6 py-3 rounded-full gold-gradient-btn text-sm font-bold cursor-pointer ${
                    selectedLiveElementId === 'el:about.ctaBtn' ? 'sham-live-selected' : ''
                  }`}
                >
                  <EditableText
                    contentKey="about.ctaBtn"
                    value={content['about.ctaBtn'] || 'مشاهده کالکشن محصولات'}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId="el:about.ctaBtn"
                    hidden={isElementHidden(appearance, 'el:about.ctaBtn')}
                    onToggleHide={onToggleHideElement}
                    skipContainerTransform
                  />
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {(!isElementHidden(appearance, 'el:about.pillarsSection') || editMode) && (
          <div
            className={`relative space-y-3 ${
              isElementHidden(appearance, 'el:about.pillarsSection')
                ? 'opacity-40 outline-2 outline-dashed outline-rose-400 rounded-3xl p-3'
                : ''
            }`}
          >
            {editMode && onToggleHideElement && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onToggleHideElement(
                      'el:about.pillarsSection',
                      !isElementHidden(appearance, 'el:about.pillarsSection')
                    )
                  }
                  className="px-2.5 py-1 rounded-full bg-[#0A1830] text-[#F5DFB5] border border-[#C99E67] text-[10px] font-bold cursor-pointer shadow"
                >
                  {isElementHidden(appearance, 'el:about.pillarsSection')
                    ? '↺ بازگردانی بخش ارزش‌های مزون'
                    : '× حذف کل بخش ارزش‌های مزون'}
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                icon: Moon,
                titleKey: 'about.pillar1Title',
                descKey: 'about.pillar1Desc',
                fallbackTitle: 'الهام آسمانی',
                fallbackDesc: 'ترکیب رنگ‌های سرمه‌ای شب، عاجی مهتابی و طلایی برس‌خورده در تمام کالکشن‌ها.',
              },
              {
                icon: Gem,
                titleKey: 'about.pillar2Title',
                descKey: 'about.pillar2Desc',
                fallbackTitle: 'پارچه‌های منتخب',
                fallbackDesc: 'استفاده از الیاف طبیعی تنفس‌پذیر با دوخت دقیق مزونی و کنترل کیفیت چندمرحله‌ای.',
              },
              {
                icon: Sparkles,
                titleKey: 'about.pillar3Title',
                descKey: 'about.pillar3Desc',
                fallbackTitle: 'بسته‌بندی هدیه',
                fallbackDesc: 'هر سفارش در جعبه‌های اختصاصی معطر با روبان طلایی برای تجربه‌ای فراموش‌نشدنی ارسال می‌شود.',
              },
            ]
              .filter((pillar) => editMode || !isElementHidden(appearance, `el:${pillar.titleKey}`))
              .map((pillar, i) => {
                const Icon = pillar.icon;
                return (
                  <div key={i} className="silk-card rounded-3xl p-6 space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#F3EBD9] text-[#A87D47] flex items-center justify-center">
                      <Icon className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-bold text-[#142542]">
                      <EditableText
                        contentKey={pillar.titleKey}
                        value={content[pillar.titleKey] || pillar.fallbackTitle}
                        editMode={editMode}
                        onSave={onSaveContent}
                        elementId={`el:${pillar.titleKey}`}
                        hidden={isElementHidden(appearance, `el:${pillar.titleKey}`)}
                        onToggleHide={onToggleHideElement}
                      />
                    </h3>
                    <p className="text-sm text-[#526583] leading-relaxed">
                      <EditableText
                        contentKey={pillar.descKey}
                        value={content[pillar.descKey] || pillar.fallbackDesc}
                        editMode={editMode}
                        onSave={onSaveContent}
                        multiline
                        elementId={`el:${pillar.descKey}`}
                        hidden={isElementHidden(appearance, `el:${pillar.descKey}`)}
                        onToggleHide={onToggleHideElement}
                      />
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
};

export const AboutPage = React.memo(AboutPageComponent);
