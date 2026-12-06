import React from 'react';
import { HERO_MEDIA } from '../data/products';
import { EditableText } from './EditableText';

interface HeroWaveHeaderProps {
  title: string;
  subtitle?: string;
  titleContentKey?: string;
  subtitleContentKey?: string;
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  children?: React.ReactNode;
}

export const HeroWaveHeader: React.FC<HeroWaveHeaderProps> = ({
  title,
  subtitle,
  titleContentKey,
  subtitleContentKey,
  editMode,
  onSaveContent,
  children,
}) => {
  return (
    <section className="relative overflow-hidden bg-[#0A1830] pt-20 pb-12 sm:pt-24 sm:pb-16 md:pt-28 md:pb-20">
      {/* Midnight Moon & Blossoms Celestial Backdrop */}
      <img
        src={HERO_MEDIA.moonBlossoms}
        alt=""
        decoding="async"
        referrerPolicy="no-referrer"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,19,40,0.82) 0%, rgba(12,28,58,0.52) 55%, rgba(250,245,236,0.92) 100%)',
        }}
      />

      {/* Soft Silk Wave SVG Transition */}
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 text-center">
        <div className="inline-block bg-[#FAF5EC]/92 backdrop-blur-md px-8 sm:px-14 py-6 sm:py-8 rounded-3xl border border-[#C99E67]/30 shadow-[0_14px_40px_-14px_rgba(10,24,48,0.28)]">
          <h1 className="text-2xl sm:text-4xl font-bold text-[#142542] tracking-tight">
            {titleContentKey ? (
              <EditableText
                contentKey={titleContentKey}
                value={title}
                editMode={editMode}
                onSave={onSaveContent}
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
