import React, { createContext, useContext, useEffect, useState } from 'react';
import { Pencil, Check, Trash2, RotateCcw } from 'lucide-react';
import type { DeviceViewportKey, SectionStyleOverride } from '../types/store';
import { resolveElementTransformStyle } from '../utils/storeLogic';

export interface LiveElementStyleContextValue {
  elementStyles?: Record<string, SectionStyleOverride>;
  viewport: DeviceViewportKey;
  selectedElementId?: string | null;
  onSelectElement?: (elementId: string, contentKey?: string, label?: string) => void;
}

export const LiveElementStyleContext = createContext<LiveElementStyleContextValue>({
  viewport: 'desktop',
});

interface EditableTextProps {
  contentKey: string;
  value: string;
  editMode: boolean;
  onSave: (key: string, value: string) => void;
  as?: 'span' | 'h1' | 'h2' | 'h3' | 'p';
  className?: string;
  multiline?: boolean;
  elementId?: string;
  hidden?: boolean;
  onToggleHide?: (elementId: string, hide: boolean) => void;
  skipContainerTransform?: boolean;
}

export const EditableText: React.FC<EditableTextProps> = ({
  contentKey,
  value,
  editMode,
  onSave,
  as: Tag = 'span',
  className = '',
  multiline = false,
  elementId,
  hidden = false,
  onToggleHide,
  skipContainerTransform = false,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const liveCtx = useContext(LiveElementStyleContext);

  useEffect(() => {
    if (!editing) {
      setDraft(value);
    }
  }, [value, editing]);

  const resolvedElementId = elementId || `el:${contentKey}`;
  const computedTransformStyle = skipContainerTransform
    ? undefined
    : (resolveElementTransformStyle(
        liveCtx.elementStyles?.[resolvedElementId],
        liveCtx.viewport
      ) as React.CSSProperties | undefined);
  const isSelected = editMode && !skipContainerTransform && liveCtx.selectedElementId === resolvedElementId;

  if (!editMode) {
    if (hidden) return null;
    return (
      <Tag className={className} style={computedTransformStyle}>
        {value}
      </Tag>
    );
  }

  if (hidden) {
    return (
      <span
        data-live-el={skipContainerTransform ? undefined : resolvedElementId}
        data-live-content-key={contentKey}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggleHide?.(resolvedElementId, false);
        }}
        title="این المان مخفی یا حذف شده است — برای بازگردانی کلیک کنید"
        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-dashed border-rose-400 bg-rose-950/75 text-rose-100 text-[11px] font-semibold cursor-pointer hover:bg-rose-900 transition"
      >
        <RotateCcw className="w-3 h-3" />
        <span className="line-through opacity-75">{value || contentKey}</span>
        <span>(بازگردانی)</span>
      </span>
    );
  }

  if (editing) {
    return (
      <span
        className="inline-flex items-center gap-1.5 bg-[#0A1830]/95 text-white p-1.5 rounded-lg border border-[#E2C391] shadow-lg z-30"
        onClick={(e) => e.stopPropagation()}
      >
        {multiline ? (
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={2}
            className="bg-white/10 text-white text-sm rounded px-2 py-1 min-w-[220px] focus:outline-none"
            autoFocus
          />
        ) : (
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onSave(contentKey, draft);
                setEditing(false);
              } else if (e.key === 'Escape') {
                setDraft(value);
                setEditing(false);
              }
            }}
            className="bg-white/10 text-white text-sm rounded px-2 py-1 min-w-[160px] focus:outline-none"
            autoFocus
          />
        )}
        <span
          role="button"
          tabIndex={0}
          onClick={() => {
            onSave(contentKey, draft);
            setEditing(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSave(contentKey, draft);
              setEditing(false);
            }
          }}
          aria-label="ذخیره متن"
          className="inline-flex items-center justify-center p-1 rounded bg-[#C99E67] text-white hover:bg-[#B5874B] cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
        </span>
        {onToggleHide && (
          <span
            role="button"
            tabIndex={0}
            onClick={() => {
              onToggleHide(resolvedElementId, true);
              setEditing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onToggleHide(resolvedElementId, true);
                setEditing(false);
              }
            }}
            aria-label="حذف یا مخفی کردن المان"
            title="حذف / مخفی کردن این المان"
            className="inline-flex items-center justify-center p-1 rounded bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </span>
        )}
      </span>
    );
  }

  return (
    <Tag
      data-live-el={skipContainerTransform ? undefined : resolvedElementId}
      data-live-content-key={contentKey}
      data-live-label={value || contentKey}
      style={computedTransformStyle}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        liveCtx.onSelectElement?.(resolvedElementId, contentKey, value || contentKey);
        setDraft(value);
        setEditing(true);
      }}
      title="کلیک برای ویرایش متن و تنظیمات؛ با کشیدن موس جابه‌جا کنید"
      className={`${className} relative inline-block border border-dashed border-[#C99E67] bg-[#C99E67]/10 rounded px-1 cursor-pointer hover:bg-[#C99E67]/20 transition-colors ${
        isSelected ? 'sham-live-selected' : ''
      }`}
    >
      {value}
      <Pencil className="inline-block w-3 h-3 mr-1 text-[#C99E67]" aria-hidden="true" />
      {onToggleHide && (
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleHide(resolvedElementId, true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onToggleHide(resolvedElementId, true);
            }
          }}
          aria-label="حذف المان"
          title="حذف / مخفی کردن المان"
          className="inline-flex items-center justify-center w-4 h-4 mr-1 rounded-full bg-rose-600/85 hover:bg-rose-600 text-white align-middle cursor-pointer"
        >
          <Trash2 className="w-2.5 h-2.5" />
        </span>
      )}
    </Tag>
  );
};
