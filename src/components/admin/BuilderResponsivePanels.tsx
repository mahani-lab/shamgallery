import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Monitor,
  MousePointerClick,
  Move,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Tablet,
  Upload,
} from 'lucide-react';
import type {
  CinematicAnimationPreset,
  DeviceViewportKey,
  ImageSlotGuideKey,
  MediaFrameSpec,
  PageId,
  ResponsiveMediaFrame,
  ScheduledBanner,
  SectionStyleOverride,
  StartupAdConfig,
  ViewportGeometryOverride,
} from '../../types/store';
import {
  formatUploadedImageDimensionNotice,
  getImageSlotGuide,
  mergeElementStyleForViewport,
  toPersianDigits,
} from '../../utils/storeLogic';
import { type ImagePixelDimensions, uploadAdminMediaFile } from '../../utils/mediaUpload';

export const CINEMATIC_ANIMATION_OPTIONS: Array<{
  value: CinematicAnimationPreset;
  label: string;
}> = [
  { value: 'cinematic-fade', label: 'ورود سینماتیک زوم نرم (Cinematic Fade)' },
  { value: 'curtain-unveil', label: 'بازشدن پرده لوکس (Curtain Unveil)' },
  { value: 'gold-shimmer', label: 'درخشش طلایی پویا (Gold Shimmer)' },
  { value: 'kinetic-slide', label: 'ورود کینتیک سریع (Kinetic Slide)' },
  { value: 'float-parallax', label: 'شناور پارالاکس ملایم (Float Parallax)' },
  { value: 'none', label: 'بدون انیمیشن (ثابت)' },
];

export const ImageSlotPixelGuide: React.FC<{
  slotKey: ImageSlotGuideKey;
  activeViewport?: DeviceViewportKey;
  uploadedDims?: ImagePixelDimensions | null;
  compact?: boolean;
}> = ({ slotKey, activeViewport = 'desktop', uploadedDims, compact = false }) => {
  const guide = getImageSlotGuide(slotKey);
  const current = guide[activeViewport];
  return (
    <div
      data-testid={`image-pixel-guide-${slotKey}`}
      className="px-2.5 py-2 rounded-xl bg-amber-50/85 border border-[#C99E67]/45 text-[11px] text-[#142542] space-y-1"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="font-extrabold inline-flex items-center gap-1">
          <ImageIcon className="w-3.5 h-3.5 text-[#A87D47]" />
          <span>
            ابعاد پیشنهادی «{guide.label}»:{' '}
            <strong dir="ltr" className="inline-block font-mono text-[#0A1830]">
              {current.widthPx} × {current.heightPx} px
            </strong>{' '}
            <span className="text-[10px] font-medium text-slate-500">(عرض × ارتفاع)</span>
          </span>
        </span>
        <span className="text-[10px] font-bold text-[#8A612E] bg-white/80 px-2 py-0.5 rounded-md border border-[#C99E67]/30">
          نسبت {current.ratioLabel}
        </span>
      </div>
      {!compact && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-600 font-semibold">
          <span>
            دسکتاپ:{' '}
            <strong dir="ltr" className="inline-block font-mono">
              {guide.desktop.widthPx}×{guide.desktop.heightPx} px
            </strong>
          </span>
          <span>
            تبلت:{' '}
            <strong dir="ltr" className="inline-block font-mono">
              {guide.tablet.widthPx}×{guide.tablet.heightPx} px
            </strong>
          </span>
          <span>
            موبایل:{' '}
            <strong dir="ltr" className="inline-block font-mono">
              {guide.mobile.widthPx}×{guide.mobile.heightPx} px
            </strong>
          </span>
          {uploadedDims && (
            <span className="text-emerald-700 font-bold">
              | فایل فعلی:{' '}
              <strong dir="ltr" className="inline-block font-mono">
                {uploadedDims.width}×{uploadedDims.height} px
              </strong>
            </span>
          )}
        </div>
      )}
      {compact && uploadedDims && (
        <p className="text-[10px] text-emerald-700 font-bold">
          ابعاد تصویر آپلودشده:{' '}
          <span dir="ltr" className="inline-block font-mono">
            {uploadedDims.width}×{uploadedDims.height} px
          </span>
        </p>
      )}
    </div>
  );
};

interface FreePixelNumberInputProps {
  value?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  className?: string;
  'data-testid'?: string;
  resetToken?: string;
  onCommit: (next: number | undefined) => void;
}

const FreePixelNumberInput: React.FC<FreePixelNumberInputProps> = ({
  value,
  min = 1,
  max = 4000,
  placeholder = 'دلخواه (px)',
  className = 'w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 text-left tabular-nums',
  'data-testid': testId,
  resetToken,
  onCommit,
}) => {
  const focusedRef = useRef(false);
  const lastLocalEditAtRef = useRef(0);
  const [rawText, setRawText] = useState<string>(() =>
    value !== undefined && value !== null ? String(value) : ''
  );

  useEffect(() => {
    setRawText(value !== undefined && value !== null ? String(value) : '');
    lastLocalEditAtRef.current = 0;
  }, [resetToken]);

  useEffect(() => {
    if (focusedRef.current) return;
    if (Date.now() - lastLocalEditAtRef.current < 1200) return;
    setRawText(value !== undefined && value !== null ? String(value) : '');
  }, [value]);

  const parseAndCommit = (text: string) => {
    const trimmed = text.trim();
    if (trimmed === '') {
      onCommit(undefined);
      return;
    }
    const parsed = Math.round(Number(trimmed));
    if (Number.isFinite(parsed) && parsed >= min) {
      onCommit(Math.min(max, parsed));
    }
  };

  return (
    <input
      type="number"
      dir="ltr"
      data-testid={testId}
      min={min}
      max={max}
      placeholder={placeholder}
      value={rawText}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onBlur={() => {
        focusedRef.current = false;
        parseAndCommit(rawText);
      }}
      onChange={(e) => {
        const nextRaw = e.target.value;
        lastLocalEditAtRef.current = Date.now();
        setRawText(nextRaw);
        parseAndCommit(nextRaw);
      }}
      className={className}
    />
  );
};

interface ResponsiveMediaFrameControlsProps {
  label?: string;
  slotKey?: ImageSlotGuideKey;
  frame?: ResponsiveMediaFrame;
  activeViewport?: DeviceViewportKey;
  uploadedDims?: ImagePixelDimensions | null;
  authToken?: string | null;
  fallbackImageUrl?: string;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onChange: (next: ResponsiveMediaFrame) => void;
}

export const ResponsiveMediaFrameControls: React.FC<ResponsiveMediaFrameControlsProps> = ({
  label = 'تنظیم خودکار و دستی سایز و تصویر اختصاصی هر دستگاه',
  slotKey = 'custom-block',
  frame,
  activeViewport = 'desktop',
  uploadedDims,
  authToken,
  fallbackImageUrl,
  onNotify,
  onChange,
}) => {
  const [deviceTab, setDeviceTab] = useState<DeviceViewportKey>(activeViewport);
  const [uploadingViewportImg, setUploadingViewportImg] = useState(false);
  const [resetSeq, setResetSeq] = useState(0);
  const latestFrameRef = useRef<ResponsiveMediaFrame>(frame || { autoFit: true });

  useEffect(() => {
    if (frame) {
      latestFrameRef.current = frame;
    }
  }, [frame]);

  useEffect(() => {
    setDeviceTab(activeViewport);
  }, [activeViewport]);

  const currentSpec: MediaFrameSpec = frame?.[deviceTab] || {};
  const autoFit = frame?.autoFit !== false;
  const guide = getImageSlotGuide(slotKey);
  const recommended = guide[deviceTab];
  const deviceLabelFa =
    deviceTab === 'mobile' ? 'موبایل' : deviceTab === 'tablet' ? 'تبلت' : 'دسکتاپ';

  const patchSpec = (patch: Partial<MediaFrameSpec>) => {
    const base = latestFrameRef.current || {};
    const next: ResponsiveMediaFrame = {
      ...base,
      autoFit: base.autoFit ?? true,
      [deviceTab]: {
        ...(base[deviceTab] || {}),
        ...patch,
      },
    };
    latestFrameRef.current = next;
    onChange(next);
  };

  const handleUploadDeviceImage = async (file: File) => {
    setUploadingViewportImg(true);
    try {
      const res = await uploadAdminMediaFile(file, authToken);
      if (!res.ok || !res.url) {
        onNotify?.(res.error || 'خطا در آپلود تصویر اختصاصی دستگاه.', 'error');
        return;
      }
      patchSpec({ imageUrl: res.url });
      onNotify?.(
        formatUploadedImageDimensionNotice(slotKey, res.dimensions, deviceTab),
        'success'
      );
    } finally {
      setUploadingViewportImg(false);
    }
  };

  return (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-[11px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-extrabold text-slate-800 inline-flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-[#A87D47]" />
          <span>{label}</span>
        </span>
        <label className="inline-flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={autoFit}
            onChange={(e) => onChange({ ...(frame || {}), autoFit: e.target.checked })}
            className="accent-[#0A1830]"
          />
          <span>تناسب خودکار با کادر</span>
        </label>
      </div>

      <ImageSlotPixelGuide
        slotKey={slotKey}
        activeViewport={deviceTab}
        uploadedDims={uploadedDims}
      />

      {/* 3-Device Switcher + 1-click pixel snap */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex rounded-lg bg-white p-0.5 border border-slate-200">
          {(
            [
              { id: 'desktop', label: 'دسکتاپ', icon: Monitor },
              { id: 'tablet', label: 'تبلت', icon: Tablet },
              { id: 'mobile', label: 'موبایل', icon: Smartphone },
            ] as const
          ).map((d) => {
            const Icon = d.icon;
            const active = deviceTab === d.id;
            const hasCustomImg = Boolean(frame?.[d.id]?.imageUrl?.trim());
            return (
              <button
                key={d.id}
                type="button"
                data-testid={`media-device-tab-${d.id}`}
                onClick={() => setDeviceTab(d.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-bold cursor-pointer transition ${
                  active ? 'bg-[#0A1830] text-[#F5DFB5]' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{d.label}</span>
                {hasCustomImg && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                    title="تصویر اختصاصی ثبت شده"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            data-testid="snap-frame-pixels-btn"
            onClick={() => {
              patchSpec({
                widthPx: recommended.widthPx,
                heightPx: recommended.heightPx,
                objectFit: 'cover',
              });
              setResetSeq((n) => n + 1);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0A1830] text-[#F5DFB5] font-bold cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-[#C99E67]" />
            <span>
              هم‌اندازه کادر ({' '}
              <span dir="ltr" className="inline-block font-mono">
                {recommended.widthPx}×{recommended.heightPx} px
              </span>
              )
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const resetNext: ResponsiveMediaFrame = {
                autoFit: true,
                desktop: frame?.desktop?.imageUrl ? { imageUrl: frame.desktop.imageUrl } : {},
                tablet: frame?.tablet?.imageUrl ? { imageUrl: frame.tablet.imageUrl } : {},
                mobile: frame?.mobile?.imageUrl ? { imageUrl: frame.mobile.imageUrl } : {},
              };
              latestFrameRef.current = resetNext;
              onChange(resetNext);
              setResetSeq((n) => n + 1);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 font-bold cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>بازگردانی به خودکار</span>
          </button>
        </div>
      </div>

      {/* Per-device separate image upload & URL */}
      <div
        data-testid={`viewport-image-upload-${deviceTab}`}
        className="p-2.5 rounded-lg bg-white border border-[#C99E67]/40 space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-extrabold text-[#142542]">
            تصویر اختصاصی نمای {deviceLabelFa}
          </span>
          {currentSpec.imageUrl ? (
            <button
              type="button"
              onClick={() => patchSpec({ imageUrl: '' })}
              className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
            >
              حذف تصویر {deviceLabelFa}
            </button>
          ) : (
            <span className="text-[10px] text-slate-400">
              خالی = استفاده از تصویر پایه دسکتاپ
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {currentSpec.imageUrl && (
            <img
              src={currentSpec.imageUrl}
              alt={deviceLabelFa}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
            />
          )}
          <input
            type="text"
            dir="ltr"
            data-testid={`viewport-image-url-${deviceTab}`}
            value={currentSpec.imageUrl || ''}
            onChange={(e) => patchSpec({ imageUrl: e.target.value })}
            placeholder={fallbackImageUrl || '/uploads/... (تصویر مجزا برای این دیوایس)'}
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-left"
          />
          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0A1830] text-[#F5DFB5] font-bold cursor-pointer shrink-0">
            <Upload className="w-3 h-3" />
            <span>{uploadingViewportImg ? '...' : `آپلود ${deviceLabelFa}`}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={uploadingViewportImg}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadDeviceImage(file);
                e.currentTarget.value = '';
              }}
            />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="font-bold text-slate-600">عرض تصویر (px)</span>
          <FreePixelNumberInput
            data-testid="media-frame-width-px"
            resetToken={`${deviceTab}-${resetSeq}`}
            min={1}
            max={4000}
            placeholder="دلخواه (px)"
            value={currentSpec.widthPx}
            onCommit={(widthPx) => patchSpec({ widthPx })}
          />
        </label>

        <label className="space-y-1">
          <span className="font-bold text-slate-600">ارتفاع دستی (px)</span>
          <FreePixelNumberInput
            data-testid="media-frame-height-px"
            resetToken={`${deviceTab}-${resetSeq}`}
            min={1}
            max={4000}
            placeholder="دلخواه (px)"
            value={currentSpec.heightPx}
            onCommit={(heightPx) => patchSpec({ heightPx })}
          />
        </label>

        <label className="space-y-1">
          <span className="font-bold text-slate-600">حداکثر ارتفاع (px)</span>
          <FreePixelNumberInput
            resetToken={`${deviceTab}-${resetSeq}`}
            min={1}
            max={4000}
            placeholder="بدون محدودیت"
            value={currentSpec.maxHeightPx}
            onCommit={(maxHeightPx) => patchSpec({ maxHeightPx })}
          />
        </label>

        <label className="space-y-1">
          <span className="font-bold text-slate-600">گردی گوشه (px)</span>
          <FreePixelNumberInput
            resetToken={`${deviceTab}-${resetSeq}`}
            min={0}
            max={500}
            placeholder="دلخواه (px)"
            value={currentSpec.borderRadiusPx}
            onCommit={(borderRadiusPx) => patchSpec({ borderRadiusPx })}
          />
        </label>

        <label className="space-y-1">
          <span className="font-bold text-slate-600">نحوه جاگیری (Fit)</span>
          <select
            value={currentSpec.objectFit || ''}
            onChange={(e) =>
              patchSpec({
                objectFit: (e.target.value || undefined) as MediaFrameSpec['objectFit'],
              })
            }
            className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
          >
            <option value="">پیش‌فرض کادر</option>
            <option value="cover">پُر کردن دقیق کادر (Cover)</option>
            <option value="contain">نمایش کامل بدون برش (Contain)</option>
            <option value="fill">کشیدگی برابر ابعاد دستی (Fill)</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="font-bold text-slate-600">نقطه کانونی تصویر</span>
          <select
            value={currentSpec.objectPosition || ''}
            onChange={(e) =>
              patchSpec({
                objectPosition: (e.target.value || undefined) as MediaFrameSpec['objectPosition'],
              })
            }
            className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold"
          >
            <option value="">پیش‌فرض</option>
            <option value="center">مرکز (Center)</option>
            <option value="top">بالا (Top)</option>
            <option value="bottom">پایین (Bottom)</option>
            <option value="right">راست (Right)</option>
            <option value="left">چپ (Left)</option>
          </select>
        </label>
      </div>
    </div>
  );
};

interface BoxButtonGeometryValue {
  widthPx?: number;
  widthPct?: number;
  minHeightPx?: number;
  offsetX?: number;
  offsetY?: number;
  buttonWidthPx?: number;
  buttonHeightPx?: number;
  buttonFontSizePx?: number;
  buttonRadiusPx?: number;
  buttonOffsetX?: number;
  buttonOffsetY?: number;
  buttonAlign?: 'right' | 'center' | 'left';
}

interface BoxButtonGeometryControlsProps {
  title?: string;
  mode: 'box-px' | 'widget-pct';
  value: BoxButtonGeometryValue;
  onChange: (patch: Partial<BoxButtonGeometryValue>) => void;
}

export const BoxButtonGeometryControls: React.FC<BoxButtonGeometryControlsProps> = ({
  title = 'اندازه دستی و جابه‌جایی باکس و دکمه (X / Y)',
  mode,
  value,
  onChange,
}) => {
  return (
    <div className="p-3 rounded-xl bg-amber-50/60 border border-[#C99E67]/35 space-y-2.5 text-[11px]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-extrabold text-[#142542] inline-flex items-center gap-1.5">
          <Move className="w-3.5 h-3.5 text-[#A87D47]" />
          <span>{title}</span>
        </span>
        <button
          type="button"
          onClick={() =>
            onChange({
              widthPx: undefined,
              widthPct: undefined,
              minHeightPx: undefined,
              offsetX: 0,
              offsetY: 0,
              buttonWidthPx: undefined,
              buttonHeightPx: undefined,
              buttonFontSizePx: undefined,
              buttonRadiusPx: undefined,
              buttonOffsetX: 0,
              buttonOffsetY: 0,
              buttonAlign: undefined,
            })
          }
          className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-600 font-bold cursor-pointer"
        >
          ریست مکان و سایز
        </button>
      </div>

      {/* Box geometry (pixel-based) */}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-0.5">
          <span className="font-bold text-slate-600">
            {mode === 'box-px' ? 'عرض باکس (px)' : 'عرض ویجت (px)'}
          </span>
          <input
            type="number"
            dir="ltr"
            min={1}
            max={2400}
            placeholder="دلخواه (px)"
            value={value.widthPx ?? ''}
            onChange={(e) =>
              onChange({
                widthPx: e.target.value === '' ? undefined : Number(e.target.value),
                widthPct: undefined,
              })
            }
            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left tabular-nums"
          />
        </label>

        <label className="space-y-0.5">
          <span className="font-bold text-slate-600">حداقل ارتفاع (px)</span>
          <input
            type="number"
            dir="ltr"
            min={1}
            max={2400}
            placeholder="دلخواه (px)"
            value={value.minHeightPx ?? ''}
            onChange={(e) =>
              onChange({ minHeightPx: e.target.value === '' ? undefined : Number(e.target.value) })
            }
            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left tabular-nums"
          />
        </label>

        <label className="space-y-0.5">
          <span className="font-bold text-slate-600">جابه‌جایی افقی باکس X</span>
          <input
            type="number"
            dir="ltr"
            min={-600}
            max={600}
            placeholder="۰"
            value={value.offsetX ?? ''}
            onChange={(e) =>
              onChange({ offsetX: e.target.value === '' ? undefined : Number(e.target.value) })
            }
            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left tabular-nums"
          />
        </label>

        <label className="space-y-0.5">
          <span className="font-bold text-slate-600">جابه‌جایی عمودی باکس Y</span>
          <input
            type="number"
            dir="ltr"
            min={-600}
            max={600}
            placeholder="۰"
            value={value.offsetY ?? ''}
            onChange={(e) =>
              onChange({ offsetY: e.target.value === '' ? undefined : Number(e.target.value) })
            }
            className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left tabular-nums"
          />
        </label>
      </div>

      {/* Button geometry */}
      <div className="pt-2 border-t border-[#C99E67]/25 space-y-1.5">
        <p className="font-bold text-slate-700">تنظیمات سایز و جابه‌جایی دکمه داخل باکس</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-0.5">
            <span className="text-slate-600">عرض دکمه (px)</span>
            <input
              type="number"
              dir="ltr"
              min={1}
              max={1200}
              placeholder="دلخواه"
              value={value.buttonWidthPx ?? ''}
              onChange={(e) =>
                onChange({ buttonWidthPx: e.target.value === '' ? undefined : Number(e.target.value) })
              }
              className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left tabular-nums"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-slate-600">ارتفاع دکمه (px)</span>
            <input
              type="number"
              dir="ltr"
              min={1}
              max={400}
              placeholder="دلخواه"
              value={value.buttonHeightPx ?? ''}
              onChange={(e) =>
                onChange({ buttonHeightPx: e.target.value === '' ? undefined : Number(e.target.value) })
              }
              className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left tabular-nums"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-slate-600">فونت دکمه</span>
            <input
              type="number"
              dir="ltr"
              min={8}
              max={64}
              placeholder="دلخواه"
              value={value.buttonFontSizePx ?? ''}
              onChange={(e) =>
                onChange({
                  buttonFontSizePx: e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
              className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left tabular-nums"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-slate-600">گردی دکمه</span>
            <input
              type="number"
              dir="ltr"
              min={0}
              max={200}
              placeholder="دلخواه"
              value={value.buttonRadiusPx ?? ''}
              onChange={(e) =>
                onChange({
                  buttonRadiusPx: e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
              className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left tabular-nums"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-slate-600">X دکمه</span>
            <input
              type="number"
              dir="ltr"
              min={-500}
              max={500}
              placeholder="۰"
              value={value.buttonOffsetX ?? ''}
              onChange={(e) =>
                onChange({ buttonOffsetX: e.target.value === '' ? undefined : Number(e.target.value) })
              }
              className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left tabular-nums"
            />
          </label>
          <label className="space-y-0.5">
            <span className="text-slate-600">Y دکمه</span>
            <input
              type="number"
              dir="ltr"
              min={-500}
              max={500}
              placeholder="۰"
              value={value.buttonOffsetY ?? ''}
              onChange={(e) =>
                onChange({ buttonOffsetY: e.target.value === '' ? undefined : Number(e.target.value) })
              }
              className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 text-left tabular-nums"
            />
          </label>
        </div>
      </div>
    </div>
  );
};

interface LiveElementTransformInspectorProps {
  selectedElement: {
    elementId: string;
    contentKey?: string;
    label: string;
  } | null;
  viewport: DeviceViewportKey;
  elementStyles?: Record<string, SectionStyleOverride>;
  hiddenElements?: Record<string, boolean>;
  contentValue?: string;
  quickPickElements: Array<{ elementId: string; contentKey?: string; label: string }>;
  onSelectElement: (el: { elementId: string; contentKey?: string; label: string } | null) => void;
  onPatchElementStyle: (
    elementId: string,
    viewport: DeviceViewportKey,
    patch: ViewportGeometryOverride
  ) => void;
  onResetElementStyle: (elementId: string, viewport: DeviceViewportKey) => void;
  onToggleHideElement: (elementId: string, hide: boolean) => void;
  onUpdateTextValue?: (contentKey: string, nextVal: string) => void;
}

export const LiveElementTransformInspector: React.FC<LiveElementTransformInspectorProps> = ({
  selectedElement,
  viewport,
  elementStyles,
  hiddenElements,
  contentValue,
  quickPickElements,
  onSelectElement,
  onPatchElementStyle,
  onResetElementStyle,
  onToggleHideElement,
  onUpdateTextValue,
}) => {
  const [textDraft, setTextDraft] = useState(contentValue || '');

  useEffect(() => {
    setTextDraft(contentValue || '');
  }, [contentValue, selectedElement?.elementId]);

  const rawOverride = selectedElement ? elementStyles?.[selectedElement.elementId] : undefined;
  const eff = mergeElementStyleForViewport(rawOverride, viewport);
  const isHidden = selectedElement ? Boolean(hiddenElements?.[selectedElement.elementId]) : false;

  const vpLabel =
    viewport === 'mobile' ? 'موبایل' : viewport === 'tablet' ? 'تبلت' : 'دسکتاپ';

  return (
    <div
      data-testid="live-element-inspector"
      className="bg-white border-2 border-[#C99E67]/55 rounded-2xl p-3.5 space-y-3 text-xs shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
        <div className="flex items-center gap-1.5 font-extrabold text-[#142542]">
          <MousePointerClick className="w-4 h-4 text-[#A87D47]" />
          <span>بازرس لحظه‌ای المان در پیش‌نمایش ({vpLabel})</span>
        </div>
        <select
          aria-label="انتخاب سریع المان صفحه"
          value={selectedElement?.elementId || ''}
          onChange={(e) => {
            const picked = quickPickElements.find((q) => q.elementId === e.target.value) || null;
            onSelectElement(picked);
          }}
          className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-bold max-w-[210px]"
        >
          <option value="">انتخاب دستی یا کلیک روی پیش‌نمایش...</option>
          {quickPickElements.map((q) => (
            <option key={q.elementId} value={q.elementId}>
              {q.label}
            </option>
          ))}
        </select>
      </div>

      {!selectedElement ? (
        <p className="text-[11px] text-slate-500 leading-relaxed">
          در پیش‌نمایش سمت چپ (به‌ویژه نمای <strong>موبایل</strong>) روی هر متن، دکمه، باکس یا تصویر{' '}
          <strong>کلیک کنید یا با موس بکشید</strong> تا مکان (X/Y)، اندازه، رنگ و متن آن را به‌صورت لحظه‌ای تغییر دهید.
        </p>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0A1830] text-[#F5DFB5] px-3 py-2 rounded-xl">
            <div className="min-w-0">
              <p className="font-extrabold truncate">{selectedElement.label}</p>
              <p className="text-[10px] opacity-75 font-mono truncate" dir="ltr">
                {selectedElement.elementId}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleHideElement(selectedElement.elementId, !isHidden)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                  isHidden ? 'bg-emerald-500 text-white' : 'bg-rose-600 text-white'
                }`}
              >
                {isHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                <span>{isHidden ? 'بازگردانی' : 'مخفی'}</span>
              </button>
              <button
                type="button"
                onClick={() => onResetElementStyle(selectedElement.elementId, viewport)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[10px] font-bold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>ریست مکان/سایز</span>
              </button>
            </div>
          </div>

          {selectedElement.contentKey && onUpdateTextValue && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                data-testid="live-inspector-text-input"
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                placeholder="ویرایش لحظه‌ای متن این المان..."
                className="flex-1 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
              <button
                type="button"
                onClick={() => onUpdateTextValue(selectedElement.contentKey!, textDraft)}
                className="px-3 py-1.5 rounded-xl bg-[#0A1830] text-[#F5DFB5] text-[11px] font-bold cursor-pointer shrink-0"
              >
                اعمال متن
              </button>
            </div>
          )}

          {/* Real-time X/Y Drag + Nudge Controls */}
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
              <span>مکان دقیق در {vpLabel} (X / Y)</span>
              <div className="inline-flex items-center gap-1" dir="ltr">
                <button
                  type="button"
                  aria-label="چپ"
                  onClick={() =>
                    onPatchElementStyle(selectedElement.elementId, viewport, {
                      offsetX: (eff.offsetX || 0) - 8,
                    })
                  }
                  className="p-1 rounded bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="بالا"
                  onClick={() =>
                    onPatchElementStyle(selectedElement.elementId, viewport, {
                      offsetY: (eff.offsetY || 0) - 8,
                    })
                  }
                  className="p-1 rounded bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="پایین"
                  onClick={() =>
                    onPatchElementStyle(selectedElement.elementId, viewport, {
                      offsetY: (eff.offsetY || 0) + 8,
                    })
                  }
                  className="p-1 rounded bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="راست"
                  onClick={() =>
                    onPatchElementStyle(selectedElement.elementId, viewport, {
                      offsetX: (eff.offsetX || 0) + 8,
                    })
                  }
                  className="p-1 rounded bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <div className="flex justify-between text-[10px] font-bold text-slate-600">
                  <span>محور افقی (X)</span>
                  <span dir="ltr" className="tabular-nums">{eff.offsetX || 0}px</span>
                </div>
                <input
                  type="range"
                  data-testid="live-inspector-offset-x"
                  min={-240}
                  max={240}
                  step={2}
                  value={eff.offsetX || 0}
                  onChange={(e) =>
                    onPatchElementStyle(selectedElement.elementId, viewport, {
                      offsetX: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#0A1830]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[10px] font-bold text-slate-600">
                  <span>محور عمودی (Y)</span>
                  <span dir="ltr" className="tabular-nums">{eff.offsetY || 0}px</span>
                </div>
                <input
                  type="range"
                  data-testid="live-inspector-offset-y"
                  min={-240}
                  max={240}
                  step={2}
                  value={eff.offsetY || 0}
                  onChange={(e) =>
                    onPatchElementStyle(selectedElement.elementId, viewport, {
                      offsetY: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#0A1830]"
                />
              </label>
            </div>
          </div>

          {/* Size, Font, Radius, Padding, Colors */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
            <label className="space-y-0.5">
              <span className="font-bold text-slate-600">عرض (px)</span>
              <input
                type="number"
                dir="ltr"
                min={1}
                max={2400}
                placeholder="دلخواه"
                value={eff.widthPx ?? ''}
                onChange={(e) =>
                  onPatchElementStyle(selectedElement.elementId, viewport, {
                    widthPx: e.target.value === '' ? undefined : Number(e.target.value),
                  })
                }
                className="w-full px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-left tabular-nums"
              />
            </label>
            <label className="space-y-0.5">
              <span className="font-bold text-slate-600">حداقل ارتفاع (px)</span>
              <input
                type="number"
                dir="ltr"
                min={1}
                max={2400}
                placeholder="دلخواه"
                value={eff.minHeightPx ?? ''}
                onChange={(e) =>
                  onPatchElementStyle(selectedElement.elementId, viewport, {
                    minHeightPx: e.target.value === '' ? undefined : Number(e.target.value),
                  })
                }
                className="w-full px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-left tabular-nums"
              />
            </label>
            <label className="space-y-0.5">
              <span className="font-bold text-slate-600">سایز فونت (px)</span>
              <input
                type="number"
                dir="ltr"
                min={8}
                max={120}
                placeholder="دلخواه"
                value={eff.fontSizePx ?? ''}
                onChange={(e) =>
                  onPatchElementStyle(selectedElement.elementId, viewport, {
                    fontSizePx: e.target.value === '' ? undefined : Number(e.target.value),
                  })
                }
                className="w-full px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-left tabular-nums"
              />
            </label>
            <label className="space-y-0.5">
              <span className="font-bold text-slate-600">مقیاس (٪)</span>
              <input
                type="number"
                dir="ltr"
                min={10}
                max={300}
                placeholder="۱۰۰"
                value={eff.scalePct ?? ''}
                onChange={(e) =>
                  onPatchElementStyle(selectedElement.elementId, viewport, {
                    scalePct: e.target.value === '' ? undefined : Number(e.target.value),
                  })
                }
                className="w-full px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-left tabular-nums"
              />
            </label>
            <label className="space-y-0.5">
              <span className="font-bold text-slate-600">پس‌زمینه المان</span>
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200">
                <input
                  type="color"
                  value={eff.bgColor || '#0A1830'}
                  onChange={(e) =>
                    onPatchElementStyle(selectedElement.elementId, viewport, {
                      bgColor: e.target.value,
                    })
                  }
                  className="w-5 h-5 border-0 bg-transparent cursor-pointer"
                />
                <span className="text-[10px] font-mono truncate">{eff.bgColor || 'اصلی'}</span>
              </div>
            </label>
            <label className="space-y-0.5">
              <span className="font-bold text-slate-600">رنگ متن</span>
              <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200">
                <input
                  type="color"
                  value={eff.textColor || '#FFFFFF'}
                  onChange={(e) =>
                    onPatchElementStyle(selectedElement.elementId, viewport, {
                      textColor: e.target.value,
                    })
                  }
                  className="w-5 h-5 border-0 bg-transparent cursor-pointer"
                />
                <span className="text-[10px] font-mono truncate">{eff.textColor || 'اصلی'}</span>
              </div>
            </label>
          </div>
        </div>
      )}
    </div>
  );
};

interface StartupAdAndBannersPanelProps {
  authToken?: string | null;
  startupAd?: StartupAdConfig;
  activeViewport?: DeviceViewportKey;
  scheduledBanners?: ScheduledBanner[];
  onSaveStartupAd: (next: StartupAdConfig, summary: string) => void;
  onPreviewStartupAd?: () => void;
  onSaveScheduledBanners?: (next: ScheduledBanner[], summary: string) => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const TARGET_PAGE_OPTIONS: Array<{ value: PageId; label: string }> = [
  { value: 'shop', label: 'فروشگاه محصولات' },
  { value: 'home', label: 'صفحه اصلی' },
  { value: 'blog', label: 'مجله و وبلاگ' },
  { value: 'about', label: 'درباره ما' },
  { value: 'contact', label: 'تماس با ما' },
];

export const StartupAdAndBannersPanel: React.FC<StartupAdAndBannersPanelProps> = ({
  authToken,
  startupAd,
  activeViewport = 'desktop',
  scheduledBanners,
  onSaveStartupAd,
  onPreviewStartupAd,
  onSaveScheduledBanners,
  onNotify,
}) => {
  const [draft, setDraft] = useState<StartupAdConfig>(() => ({
    enabled: startupAd?.enabled ?? false,
    badgeText: startupAd?.badgeText || 'افتتاحیه کالکشن ویژه',
    title: startupAd?.title || 'کالکشن شب‌های مهتابی شَـم گالری',
    subtitle: startupAd?.subtitle || 'تا ۲۰٪ هدیه ویژه اولین سفارش مزونی',
    description:
      startupAd?.description ||
      'طراحی‌شده با ابریشم طبیعی و دوخت دست‌دوز آتلیه شَـم با ارسال هدیه اختصاصی.',
    imageUrl: startupAd?.imageUrl || '',
    ctaText: startupAd?.ctaText || 'مشاهده کالکشن',
    targetPage: startupAd?.targetPage || 'shop',
    bgColor: startupAd?.bgColor || '#0A1830',
    textColor: startupAd?.textColor || '#FAF5EC',
    accentColor: startupAd?.accentColor || '#C99E67',
    fontFamily: startupAd?.fontFamily || 'Vazirmatn',
    animationStyle: startupAd?.animationStyle || 'cinematic-fade',
    backdropStyle: startupAd?.backdropStyle || 'editorial-split',
    delayMs: startupAd?.delayMs ?? 450,
    frequency: startupAd?.frequency || 'once-per-session',
    autoCloseSeconds: startupAd?.autoCloseSeconds ?? 0,
    showCloseButton: startupAd?.showCloseButton ?? true,
    mediaFrame: startupAd?.mediaFrame || { autoFit: true },
  }));
  const [uploading, setUploading] = useState(false);
  const [uploadedAdDims, setUploadedAdDims] = useState<ImagePixelDimensions | null>(null);

  useEffect(() => {
    if (startupAd) {
      setDraft((prev) => ({ ...prev, ...startupAd }));
    }
  }, [startupAd]);

  const handleUploadAdImage = async (file: File) => {
    setUploading(true);
    try {
      const res = await uploadAdminMediaFile(file, authToken);
      if (!res.ok || !res.url) {
        onNotify?.(res.error || 'خطا در آپلود تصویر آگهی.', 'error');
        return;
      }
      setUploadedAdDims(res.dimensions || null);
      setDraft((prev) => ({ ...prev, imageUrl: res.url! }));
      onNotify?.(formatUploadedImageDimensionNotice('startup-ad', res.dimensions, activeViewport));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Film className="w-4 h-4 text-[#A87D47]" />
              <span>تنظیمات آگهی سینماتیک ورود به سایت (Startup Popup Ad)</span>
            </h3>
            <p className="text-slate-500 mt-0.5">
              نمایش پویا و سینماتیک بلافاصله پس از بالا آمدن سایت با انتخاب انیمیشن، تصویر واکنش‌گرا، رنگ، فونت و زمان‌بندی بسته‌شدن
            </p>
          </div>
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 border border-[#C99E67]/50 font-extrabold text-[#142542] cursor-pointer">
            <input
              type="checkbox"
              data-testid="startup-ad-enabled-toggle"
              checked={Boolean(draft.enabled)}
              onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
              className="accent-[#0A1830] w-4 h-4"
            />
            <span>{draft.enabled ? 'آگهی ورود فعال است' : 'آگهی ورود غیرفعال'}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="font-bold text-slate-700">تیتر آگهی</span>
            <input
              type="text"
              data-testid="startup-ad-title-input"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold text-slate-700">زیرتیتر (طلایی)</span>
            <input
              type="text"
              value={draft.subtitle || ''}
              onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </label>
          <label className="space-y-1 sm:col-span-2">
            <span className="font-bold text-slate-700">نشان بالای آگهی (Badge)</span>
            <input
              type="text"
              value={draft.badgeText || ''}
              onChange={(e) => setDraft({ ...draft, badgeText: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="font-bold text-slate-700">توضیحات آگهی</span>
          <textarea
            rows={2}
            value={draft.description || ''}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="font-bold text-slate-700">افکت سینماتیک ورود</span>
            <select
              data-testid="startup-ad-animation-select"
              value={draft.animationStyle || 'cinematic-fade'}
              onChange={(e) =>
                setDraft({ ...draft, animationStyle: e.target.value as CinematicAnimationPreset })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              {CINEMATIC_ANIMATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-bold text-slate-700">چیدمان آگهی</span>
            <select
              value={draft.backdropStyle || 'editorial-split'}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  backdropStyle: e.target.value as StartupAdConfig['backdropStyle'],
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              <option value="editorial-split">اسپلیت لوکس (تصویر + متن)</option>
              <option value="cinematic-dark">بنر سینماتیک عمیق</option>
              <option value="frosted-gold">شیشه‌ای طلایی</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-bold text-slate-700">دفعات نمایش به کاربر</span>
            <select
              value={draft.frequency || 'once-per-session'}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  frequency: e.target.value as StartupAdConfig['frequency'],
                })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              <option value="every-visit">در هر بار ورود</option>
              <option value="once-per-session">یک‌بار در هر نشست</option>
              <option value="once-per-day">یک‌بار در روز</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-bold text-slate-700">تأخیر نمایش / بستن خودکار</span>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min={0}
                max={8000}
                step={100}
                title="تأخیر (میلی‌ثانیه)"
                value={draft.delayMs ?? 450}
                onChange={(e) => setDraft({ ...draft, delayMs: Number(e.target.value) || 0 })}
                className="px-2 py-2 rounded-xl bg-slate-50 border border-slate-200 tabular-nums"
              />
              <input
                type="number"
                min={0}
                max={60}
                title="ثانیه بستن خودکار (۰ = دستی)"
                placeholder="۰ ثانیه"
                value={draft.autoCloseSeconds ?? 0}
                onChange={(e) =>
                  setDraft({ ...draft, autoCloseSeconds: Number(e.target.value) || 0 })
                }
                className="px-2 py-2 rounded-xl bg-slate-50 border border-slate-200 tabular-nums"
              />
            </div>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <label className="space-y-1">
            <span className="font-bold text-slate-700">متن دکمه</span>
            <input
              type="text"
              value={draft.ctaText || ''}
              onChange={(e) => setDraft({ ...draft, ctaText: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </label>

          <label className="space-y-1">
            <span className="font-bold text-slate-700">صفحه مقصد دکمه</span>
            <select
              value={draft.targetPage || 'shop'}
              onChange={(e) => setDraft({ ...draft, targetPage: e.target.value as PageId })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              {TARGET_PAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-bold text-slate-700">فونت</span>
            <select
              value={draft.fontFamily || 'Vazirmatn'}
              onChange={(e) => setDraft({ ...draft, fontFamily: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
            >
              <option value="Vazirmatn">وزیرمتن</option>
              <option value="Estedad">استعداد</option>
              <option value="Lalezar">لاله‌زار</option>
              <option value="Cormorant Garamond">کورمورانت</option>
            </select>
          </label>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1 text-center">
              <span className="font-bold text-slate-600 block">پس‌زمینه</span>
              <input
                type="color"
                value={draft.bgColor || '#0A1830'}
                onChange={(e) => setDraft({ ...draft, bgColor: e.target.value })}
                className="w-full h-9 rounded-lg cursor-pointer"
              />
            </label>
            <label className="space-y-1 text-center">
              <span className="font-bold text-slate-600 block">متن</span>
              <input
                type="color"
                value={draft.textColor || '#FAF5EC'}
                onChange={(e) => setDraft({ ...draft, textColor: e.target.value })}
                className="w-full h-9 rounded-lg cursor-pointer"
              />
            </label>
            <label className="space-y-1 text-center">
              <span className="font-bold text-slate-600 block">تاکید</span>
              <input
                type="color"
                value={draft.accentColor || '#C99E67'}
                onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })}
                className="w-full h-9 rounded-lg cursor-pointer"
              />
            </label>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <span className="font-bold text-slate-700 block">تصویر آگهی</span>
            <ImageSlotPixelGuide
              slotKey="startup-ad"
              activeViewport={activeViewport}
              uploadedDims={uploadedAdDims}
              compact
            />
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                dir="ltr"
                value={draft.imageUrl || ''}
                onChange={(e) => setDraft({ ...draft, imageUrl: e.target.value })}
                placeholder="/uploads/..."
                className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px]"
              />
              <label className="px-3 py-2 rounded-xl bg-[#0A1830] text-[#F5DFB5] font-bold cursor-pointer inline-flex items-center gap-1 shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? '...' : 'آپلود'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadAdImage(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        <ResponsiveMediaFrameControls
          label="سایز و تصویر اختصاصی آگهی ورود (دسکتاپ، تبلت و موبایل)"
          slotKey="startup-ad"
          frame={draft.mediaFrame}
          activeViewport={activeViewport}
          uploadedDims={uploadedAdDims}
          authToken={authToken}
          fallbackImageUrl={draft.imageUrl}
          onNotify={onNotify}
          onChange={(mediaFrame) => setDraft({ ...draft, mediaFrame })}
        />

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <button
            type="button"
            data-testid="save-startup-ad-btn"
            onClick={() => onSaveStartupAd(draft, 'ذخیره تنظیمات آگهی سینماتیک ورود')}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0A1830] text-[#F5DFB5] font-bold cursor-pointer hover:bg-[#13294E]"
          >
            <Save className="w-3.5 h-3.5 text-[#C99E67]" />
            <span>ذخیره و انتشار آگهی ورود</span>
          </button>

          {onPreviewStartupAd && (
            <button
              type="button"
              data-testid="preview-startup-ad-btn"
              onClick={() => {
                onSaveStartupAd(draft, 'به‌روزرسانی آگهی سینماتیک جهت پیش‌نمایش');
                onPreviewStartupAd();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-50 border border-[#C99E67] text-[#142542] font-bold cursor-pointer hover:bg-amber-100"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#A87D47]" />
              <span>پیش‌نمایش سینماتیک آگهی روی سایت</span>
            </button>
          )}
        </div>
      </div>

      {scheduledBanners && onSaveScheduledBanners && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
          <h4 className="font-extrabold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#A87D47]" />
            <span>تنظیمات انیمیشن و نمایش پویای بنرهای مناسبتی فعال</span>
          </h4>
          {scheduledBanners.length === 0 ? (
            <p className="text-slate-500">بنر مناسبتی فعالی تعریف نشده است؛ از بخش «بنرها و منوها» بنر جدید بسازید.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {scheduledBanners.map((bn) => (
                <div key={bn.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 truncate">{bn.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveScheduledBanners(
                          scheduledBanners.map((x) => (x.id === bn.id ? { ...x, active: !x.active } : x)),
                          `تغییر وضعیت بنر «${bn.title}»`
                        )
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                        bn.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {bn.active ? 'فعال' : 'غیرفعال'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={bn.animationStyle || 'cinematic-fade'}
                      onChange={(e) =>
                        onSaveScheduledBanners(
                          scheduledBanners.map((x) =>
                            x.id === bn.id
                              ? { ...x, animationStyle: e.target.value as CinematicAnimationPreset }
                              : x
                          ),
                          `تنظیم انیمیشن سینماتیک بنر «${bn.title}»`
                        )
                      }
                      className="px-2 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-bold"
                    >
                      {CINEMATIC_ANIMATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(bn.isDynamicMarquee)}
                        onChange={(e) =>
                          onSaveScheduledBanners(
                            scheduledBanners.map((x) =>
                              x.id === bn.id ? { ...x, isDynamicMarquee: e.target.checked } : x
                            ),
                            `تنظیم حرکت پویا بنر «${bn.title}»`
                          )
                        }
                        className="accent-[#0A1830]"
                      />
                      <span>حرکت نوار پویا</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
