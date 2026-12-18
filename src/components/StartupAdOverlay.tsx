import React, { useEffect, useState } from 'react';
import { ArrowLeft, Sparkles, X } from 'lucide-react';
import type { CategoryKey, PageId, StartupAdConfig } from '../types/store';
import { resolveBannerCinematicClass, shouldShowStartupAd, toPersianDigits } from '../utils/storeLogic';
import { ResponsiveMediaImg } from './ResponsiveMediaImg';

interface StartupAdOverlayProps {
  config?: StartupAdConfig;
  isLiveEditRequested?: boolean;
  forcePreview?: boolean;
  onDismissPreview?: () => void;
  onNavigate: (
    page: PageId,
    options?: { category?: CategoryKey | 'all'; productId?: string; slug?: string }
  ) => void;
}

const SESSION_KEY = 'sham_startup_ad_seen_session';
const DAILY_KEY = 'sham_startup_ad_seen_date';

function isSafeNavUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed);
}

export const StartupAdOverlay: React.FC<StartupAdOverlayProps> = ({
  config,
  isLiveEditRequested = false,
  forcePreview = false,
  onDismissPreview,
  onNavigate,
}) => {
  const [open, setOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  useEffect(() => {
    let seenInSession = false;
    let lastSeenDate = '';
    const todayDate = new Date().toISOString().slice(0, 10);
    try {
      seenInSession = window.sessionStorage.getItem(SESSION_KEY) === '1';
      lastSeenDate = window.localStorage.getItem(DAILY_KEY) || '';
    } catch {
      // ignore storage errors
    }

    const allowed = shouldShowStartupAd(config, {
      isLiveEditRequested,
      forcePreview,
      seenInSession,
      lastSeenDate,
      todayDate,
    });

    if (!allowed) {
      setOpen(false);
      return;
    }

    const delay = forcePreview ? 0 : Math.max(0, Math.min(8000, config?.delayMs ?? 450));
    const timer = window.setTimeout(() => {
      setOpen(true);
      setSecondsLeft(Math.max(0, Math.min(60, config?.autoCloseSeconds || 0)));
      if (!forcePreview) {
        try {
          window.sessionStorage.setItem(SESSION_KEY, '1');
          window.localStorage.setItem(DAILY_KEY, todayDate);
        } catch {
          // ignore
        }
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [
    config,
    config?.enabled,
    config?.frequency,
    config?.delayMs,
    config?.autoCloseSeconds,
    isLiveEditRequested,
    forcePreview,
  ]);

  const handleClose = React.useCallback(() => {
    setOpen(false);
    onDismissPreview?.();
  }, [onDismissPreview]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose]);

  useEffect(() => {
    if (!open || !config?.autoCloseSeconds || config.autoCloseSeconds <= 0) return;
    if (secondsLeft <= 0) {
      handleClose();
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondsLeft((s) => s - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [open, secondsLeft, config?.autoCloseSeconds, handleClose]);

  if (!open || !config) return null;

  const animClass = resolveBannerCinematicClass(
    config.animationStyle || 'cinematic-fade',
    config.animationStyle === 'gold-shimmer'
  );
  const bg = config.bgColor || '#0A1830';
  const textColor = config.textColor || '#FAF5EC';
  const accentColor = config.accentColor || '#C99E67';
  const isSplit = (config.backdropStyle || 'editorial-split') === 'editorial-split';
  const isFrosted = config.backdropStyle === 'frosted-gold';

  const handleCta = () => {
    const url = config.targetUrl?.trim();
    handleClose();
    if (url && isSafeNavUrl(url)) {
      if (url === '/shop') onNavigate('shop', { category: config.targetCategory || 'all' });
      else if (url === '/about') onNavigate('about');
      else if (url === '/contact') onNavigate('contact');
      else if (url === '/cart') onNavigate('cart');
      else window.location.assign(url);
      return;
    }
    onNavigate(config.targetPage || 'shop', {
      category: config.targetCategory || 'all',
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={config.title || 'آگهی ویژه'}
      data-testid="startup-ad-overlay"
      onClick={handleClose}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 ${
        isFrosted
          ? 'bg-[#F5DFB5]/35 backdrop-blur-md'
          : 'bg-[#050C1B]/78 backdrop-blur-md'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: bg,
          color: textColor,
          fontFamily: config.fontFamily || undefined,
          borderColor: `${accentColor}66`,
        }}
        className={`relative w-full max-w-2xl rounded-3xl overflow-hidden border shadow-[0_28px_70px_-14px_rgba(4,10,24,0.75)] ${animClass}`}
      >
        {(config.showCloseButton !== false || forcePreview) && (
          <button
            type="button"
            onClick={handleClose}
            data-testid="startup-ad-close"
            aria-label="بستن آگهی"
            className="absolute top-3 left-3 z-30 w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 text-white border border-white/25 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {secondsLeft > 0 && (
          <span
            style={{ backgroundColor: `${accentColor}30`, color: accentColor }}
            className="absolute top-3 right-3 z-30 px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums backdrop-blur-sm"
          >
            بستن خودکار: {toPersianDigits(secondsLeft)} ثانیه
          </span>
        )}

        <div className={isSplit && config.imageUrl ? 'grid grid-cols-1 md:grid-cols-12 items-stretch' : 'flex flex-col'}>
          {config.imageUrl && (
            <div
              className={
                isSplit
                  ? 'md:col-span-5 min-h-[200px] sm:min-h-[240px] max-h-[300px] md:max-h-[420px] overflow-hidden relative bg-black/20 flex items-center justify-center'
                  : 'w-full h-48 sm:h-60 overflow-hidden relative bg-black/20 flex items-center justify-center'
              }
            >
              <ResponsiveMediaImg
                src={config.imageUrl}
                alt={config.title || 'آگهی ویژه'}
                frame={config.mediaFrame}
                defaults={{
                  desktop: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                  tablet: { widthPct: 100, objectFit: 'cover', objectPosition: 'center' },
                  mobile: { widthPct: 100, maxHeightPx: 220, objectFit: 'cover', objectPosition: 'center' },
                }}
                loading="eager"
                decoding="async"
                className="w-full h-full"
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: isSplit
                    ? 'linear-gradient(180deg, rgba(10,24,48,0.08) 0%, rgba(10,24,48,0.45) 100%)'
                    : 'linear-gradient(180deg, transparent 35%, rgba(10,24,48,0.65) 100%)',
                }}
              />
            </div>
          )}

          <div
            className={`${
              isSplit && config.imageUrl ? 'md:col-span-7' : 'w-full'
            } p-6 sm:p-8 flex flex-col justify-center gap-3 text-right relative z-10`}
          >
            {config.badgeText && (
              <div>
                <span
                  style={{ backgroundColor: `${accentColor}26`, color: accentColor, borderColor: `${accentColor}55` }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold border"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{config.badgeText}</span>
                </span>
              </div>
            )}

            <h2 className="text-xl sm:text-2xl font-extrabold leading-snug">{config.title}</h2>

            {config.subtitle && (
              <p className="text-sm font-bold opacity-95" style={{ color: accentColor }}>
                {config.subtitle}
              </p>
            )}

            {config.description && (
              <p className="text-xs sm:text-sm opacity-85 leading-relaxed whitespace-pre-line">
                {config.description}
              </p>
            )}

            {config.ctaText && (
              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCta}
                  data-testid="startup-ad-cta"
                  style={{ backgroundColor: accentColor, color: '#0A1830' }}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs sm:text-sm font-extrabold shadow-lg hover:brightness-105 transition cursor-pointer"
                >
                  <span>{config.ctaText}</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
