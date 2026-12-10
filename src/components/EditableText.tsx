import React, { useEffect, useState } from 'react';
import { Pencil, Check } from 'lucide-react';

interface EditableTextProps {
  contentKey: string;
  value: string;
  editMode: boolean;
  onSave: (key: string, value: string) => void;
  as?: 'span' | 'h1' | 'h2' | 'h3' | 'p';
  className?: string;
  multiline?: boolean;
}

export const EditableText: React.FC<EditableTextProps> = ({
  contentKey,
  value,
  editMode,
  onSave,
  as: Tag = 'span',
  className = '',
  multiline = false,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (!editing) {
      setDraft(value);
    }
  }, [value, editing]);

  if (!editMode) {
    return <Tag className={className}>{value}</Tag>;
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
        <button
          type="button"
          onClick={() => {
            onSave(contentKey, draft);
            setEditing(false);
          }}
          aria-label="ذخیره متن"
          className="p-1 rounded bg-[#C99E67] text-white hover:bg-[#B5874B] cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
        </button>
      </span>
    );
  }

  return (
    <Tag
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setDraft(value);
        setEditing(true);
      }}
      title="کلیک برای ویرایش متن (المنتور)"
      className={`${className} relative inline-block border border-dashed border-[#C99E67] bg-[#C99E67]/10 rounded px-1 cursor-pointer hover:bg-[#C99E67]/20 transition-colors`}
    >
      {value}
      <Pencil className="inline-block w-3 h-3 mr-1 text-[#C99E67]" aria-hidden="true" />
    </Tag>
  );
};
