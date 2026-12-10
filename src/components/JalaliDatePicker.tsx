import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import {
  formatIsoToJalali,
  getJalaliMonthGrid,
  getTodayIso,
  getTodayJalaliParts,
  isoToJalaliParts,
  JALALI_MONTH_NAMES,
  jalaliPartsToIso,
  PERSIAN_WEEKDAY_SHORT,
  toEnglishDigits,
  toPersianDigits,
} from '../utils/jalali';

interface JalaliDatePickerProps {
  label?: string;
  value: string;
  onChange: (isoValue: string) => void;
  placeholder?: string;
  className?: string;
  includeTime?: boolean;
  allowClear?: boolean;
  ariaLabel?: string;
}

export function JalaliDatePicker({
  label,
  value,
  onChange,
  placeholder = 'انتخاب تاریخ شمسی',
  className = '',
  includeTime = false,
  allowClear = false,
  ariaLabel,
}: JalaliDatePickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const parsedParts = useMemo(() => isoToJalaliParts(value), [value]);
  const todayParts = useMemo(() => getTodayJalaliParts(), []);
  const todayIso = useMemo(() => getTodayIso(), []);

  const [viewYear, setViewYear] = useState(
    () => parsedParts?.jy ?? todayParts.jy
  );
  const [viewMonth, setViewMonth] = useState(
    () => parsedParts?.jm ?? todayParts.jm
  );

  const initialTime = useMemo(() => {
    const m = toEnglishDigits(value || '').match(/[T\s](\d{2}:\d{2})/);
    return m ? m[1] : '12:00';
  }, [value]);
  const [timeValue, setTimeValue] = useState(initialTime);

  useEffect(() => {
    if (parsedParts) {
      setViewYear(parsedParts.jy);
      setViewMonth(parsedParts.jm);
    }
    const m = toEnglishDigits(value || '').match(/[T\s](\d{2}:\d{2})/);
    if (m) setTimeValue(m[1]);
  }, [parsedParts, value]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const cells = useMemo(
    () => getJalaliMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const selectedDateIso = useMemo(() => {
    if (!parsedParts) return '';
    return jalaliPartsToIso(parsedParts.jy, parsedParts.jm, parsedParts.jd);
  }, [parsedParts]);

  const displayText = useMemo(() => {
    if (!value) return '';
    return formatIsoToJalali(value, { includeTime });
  }, [value, includeTime]);

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const emitSelection = (isoDate: string, nextTime = timeValue) => {
    if (includeTime) {
      onChange(`${isoDate}T${nextTime || '12:00'}`);
    } else {
      onChange(isoDate);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <span className="block text-[11px] font-bold text-slate-600 mb-1">
          {label}
        </span>
      )}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label={ariaLabel || label || placeholder}
          aria-expanded={open}
          className="w-full h-10 px-3 rounded-xl bg-white border border-[#C99E67]/25 hover:border-[#C99E67] text-xs font-medium text-[#0A1830] flex items-center justify-between gap-2 transition cursor-pointer"
        >
          <span className={displayText ? 'text-[#0A1830]' : 'text-[#142542]/45'}>
            {displayText || placeholder}
          </span>
          <Calendar className="w-4 h-4 text-[#A87D47] shrink-0" />
        </button>
        {allowClear && value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="پاک کردن تاریخ"
            className="h-10 w-9 rounded-xl border border-[#C99E67]/25 bg-white hover:bg-rose-50 text-[#142542]/60 hover:text-rose-700 flex items-center justify-center shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div
          dir="rtl"
          role="dialog"
          aria-label="تقویم شمسی"
          className="absolute right-0 top-[calc(100%+6px)] z-50 w-72 rounded-2xl bg-white border border-[#C99E67]/35 shadow-2xl p-3.5 text-[#0A1830]"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 mb-2 border-b border-[#C99E67]/15">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="ماه قبل"
              className="w-8 h-8 rounded-lg hover:bg-[#F4ECE0] text-[#0A1830] flex items-center justify-center transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                aria-label="انتخاب ماه شمسی"
                className="bg-[#FAF5EC] border border-[#C99E67]/25 rounded-lg px-2 py-1 text-xs font-bold text-[#0A1830] outline-none"
              >
                {JALALI_MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                aria-label="انتخاب سال شمسی"
                className="bg-[#FAF5EC] border border-[#C99E67]/25 rounded-lg px-2 py-1 text-xs font-bold text-[#0A1830] outline-none"
              >
                {Array.from(
                  { length: 15 },
                  (_, idx) => todayParts.jy - 5 + idx
                ).map((yr) => (
                  <option key={yr} value={yr}>
                    {toPersianDigits(yr)}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="ماه بعد"
              className="w-8 h-8 rounded-lg hover:bg-[#F4ECE0] text-[#0A1830] flex items-center justify-center transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-1.5 text-center">
            {PERSIAN_WEEKDAY_SHORT.map((wd) => (
              <div
                key={wd}
                className="text-[11px] font-bold text-[#A87D47] py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {cells.map((cell, index) => {
              if (!cell.day || !cell.iso) {
                return <div key={`empty-${index}`} className="h-8" />;
              }
              const isSelected = cell.iso === selectedDateIso;
              const isToday = cell.iso === todayIso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    emitSelection(cell.iso!);
                    if (!includeTime) setOpen(false);
                  }}
                  className={`h-8 rounded-lg text-xs font-medium transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#0A1830] text-[#FAF5EC] font-bold shadow-sm'
                      : isToday
                        ? 'bg-[#C99E67]/20 text-[#0A1830] border border-[#C99E67]/50 font-bold'
                        : 'hover:bg-[#FAF5EC] text-[#0A1830]'
                  }`}
                >
                  {toPersianDigits(cell.day)}
                </button>
              );
            })}
          </div>

          {includeTime && (
            <div className="mt-3 pt-2.5 border-t border-[#C99E67]/15 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#142542]/70 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#A87D47]" />
                ساعت:
              </span>
              <input
                type="time"
                value={timeValue}
                onChange={(e) => {
                  const next = e.target.value || '12:00';
                  setTimeValue(next);
                  const baseIso = selectedDateIso || todayIso;
                  emitSelection(baseIso, next);
                }}
                dir="ltr"
                className="h-8 px-2 rounded-lg bg-[#FAF5EC] border border-[#C99E67]/25 text-xs"
              />
            </div>
          )}

          <div className="mt-2.5 pt-2 border-t border-[#C99E67]/15 flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={() => {
                setViewYear(todayParts.jy);
                setViewMonth(todayParts.jm);
                emitSelection(todayIso);
                if (!includeTime) setOpen(false);
              }}
              className="font-bold text-[#A87D47] hover:text-[#0A1830] transition cursor-pointer"
            >
              امروز ({formatIsoToJalali(todayIso)})
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-2.5 py-1 rounded-lg bg-[#FAF5EC] hover:bg-[#F4ECE0] text-[#0A1830] font-medium"
            >
              تأیید
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
