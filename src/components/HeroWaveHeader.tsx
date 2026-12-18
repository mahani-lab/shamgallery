import React from 'react';
import { HERO_MEDIA } from '../data/products';
import type { SiteAppearanceConfig } from '../types/store';
import { isElementHidden, mergeElementStyleForViewport } from '../utils/storeLogic';
import { useDeviceViewport } from '../contexts/DeviceViewportContext';
import { EditableText } from './EditableText';
import { ResponsiveMediaImg } from './ResponsiveMediaImg';

interface HeroWaveHeaderProps {
  title: string;
  subtitle?: string;
  titleContentKey?: string;
  subtitleContentKey?: string;
  appearance?: SiteAppearanceConfig;
  sectionId?: string;
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  onToggleHideElement?: (elementId: string, hide: boolean) => void;
  onSelectSection?: (sectionId: string) => void;
  children?: React.ReactNode;
}

export const HeroWaveHeader: React.FC<HeroWaveHeaderProps> = ({
  title,
  subtitle,
  titleContentKey,
  subtitleContentKey,
  appearance,
  sectionId,
  editMode,
  onSaveContent,
  onToggleHideElement,
  onSelectSection,
  children,
}) => {
  const viewport = useDeviceViewport();
  const titleElementId = titleContentKey ? `el:${titleContentKey}` : undefined;
  const subtitleElementId = subtitleContentKey ? `el:${subtitleContentKey}` : undefined;
  const rawOverride = sectionId ? appearance?.sectionStyles?.[sectionId] : undefined;
  const styleOverride = rawOverride ? mergeElementStyleForViewport(rawOverride, viewport) : undefined;
  if (styleOverride?.hideOnViewport && !editMode) {
    return null;
  }
  const customBannerImg = sectionId ? appearance?.sectionImages?.[sectionId] : undefined;
  const bannerImage =
    customBannerImg !== undefined
      ? customBannerImg
      : appearance?.sectionImages?.['subpage-banner'] !== undefined
        ? appearance.sectionImages['subpage-banner']
        : HERO_MEDIA.moonBlossoms;
  const bannerFrame =
    (sectionId ? appearance?.mediaFrames?.[`banner:${sectionId}`] : undefined) ||
    appearance?.mediaFrames?.['subpage-banner'];

  return (
    <section
      style={{
        backgroundColor: styleOverride?.bgColor || '#0A1830',
        paddingTop: styleOverride?.paddingY ? `${styleOverride.paddingY}px` : undefined,
        paddingBottom: styleOverride?.paddingY ? `${styleOverride.paddingY}px` : undefined,
      }}
      className={`relative overflow-hidden bg-[#0A1830] pt-20 pb-12 sm:pt-24 sm:pb-16 md:pt-28 md:pb-20 ${
        editMode ? 'outline-1 outline-dashed outline-[#C99E67]/50' : ''
      } ${styleOverride?.hideOnViewport ? 'opacity-45' : ''}`}
    >
      {editMode && onSelectSection && sectionId && (
        <button
          type="button"
          onClick={() => onSelectSection(sectionId)}
          className="absolute top-20 left-4 z-30 px-3 py-1 rounded-full bg-[#C99E67] text-[#0A1830] text-[11px] font-bold shadow cursor-pointer"
        >
          ✎ ویرایش هدر صفحه
        </button>
      )}
      {/* Midnight Moon & Blossoms Celestial Backdrop (or custom per-page upload) */}
      {bannerImage && (
        <ResponsiveMediaImg
          src={bannerImage}
          alt=""
          frame={bannerFrame}
          defaults={{
            desktop: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
            tablet: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
            mobile: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
          }}
          decoding="async"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full opacity-55"
        />
      )}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,19,40,0.82) 0%, rgba(12,28,58,0.52) 55%, rgba(250,245,236,0.92) 100%)',
        }}
      />

      {/* Soft Silk Wave SVG Transition */}
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 text-center">
        <div
          style={{
            borderRadius: styleOverride?.borderRadiusPx ? `${styleOverride.borderRadiusPx}px` : undefined,
            textAlign: styleOverride?.textAlign || undefined,
            fontSize: styleOverride?.fontSizePx ? `${styleOverride.fontSizePx}px` : undefined,
          }}
          className="inline-block bg-[#FAF5EC]/92 backdrop-blur-md px-8 sm:px-14 py-6 sm:py-8 rounded-3xl border border-[#C99E67]/30 shadow-[0_14px_40px_-14px_rgba(10,24,48,0.28)]"
        >
          <h1
            style={{ color: styleOverride?.textColor || undefined }}
            className="text-2xl sm:text-4xl font-bold text-[#142542] tracking-tight"
          >
            {titleContentKey ? (
              <EditableText
                contentKey={titleContentKey}
                value={title}
                editMode={editMode}
                onSave={onSaveContent}
                elementId={titleElementId}
                hidden={Boolean(titleElementId && isElementHidden(appearance, titleElementId))}
                onToggleHide={onToggleHideElement}
              />
            ) : (
              title
            )}
          </h1>
          {subtitle && (
            <div className="mt-2.5 flex items-center justify-center gap-3 text-sm sm:text-base text-[#526583]">
              <span className="hidden sm:inline-block w-10 h-px bg-[#C99E67]/60" aria-hidden="true" />
              <span>
                {subtitleContentKey ? (
                  <EditableText
                    contentKey={subtitleContentKey}
                    value={subtitle}
                    editMode={editMode}
                    onSave={onSaveContent}
                    elementId={subtitleElementId}
                    hidden={Boolean(
                      subtitleElementId && isElementHidden(appearance, subtitleElementId)
                    )}
                    onToggleHide={onToggleHideElement}
                  />
                ) : (
                  subtitle
                )}
              </span>
              <span className="hidden sm:inline-block w-10 h-px bg-[#C99E67]/60" aria-hidden="true" />
            </div>
          )}
          {children}
        </div>
      </div>

      {/* Bottom Wave Divider */}
      <svg
        viewBox="0 0 1440 72"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 right-0 w-full h-10 sm:h-14 text-[#FAF5EC]"
        aria-hidden="true"
      >
        <path
          fill="currentColor"
          d="M0,48 C280,10 460,68 720,40 C980,12 1180,62 1440,32 L1440,72 L0,72 Z"
        />
      </svg>
    </section>
  );
};
