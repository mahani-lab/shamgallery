import type { InputHTMLAttributes } from 'react';
import { toEnglishDigits } from '../utils/jalali';

export function parseFormattedNumberInput(raw: string): number {
  const normalized = toEnglishDigits(String(raw || ''))
    .replace(/[,٬،\s]/g, '')
    .replace(/[^\d]/g, '');
  if (!normalized) return 0;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatNumberWithCommas(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '';
  return Math.round(value).toLocaleString('en-US');
}

interface TomanInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'onChange'
  > {
  value: number;
  onChangeValue: (num: number) => void;
  unitLabel?: string;
  allowZeroPlaceholder?: string;
}

export function TomanInput({
  value,
  onChangeValue,
  unitLabel = 'تومان',
  allowZeroPlaceholder = '۰',
  className = '',
  ...rest
}: TomanInputProps) {
  const formatted =
    value === 0 ? '' : Number.isFinite(value) ? formatNumberWithCommas(value) : '';

  return (
    <div className="relative flex items-center">
      <input
        {...rest}
        type="text"
        inputMode="numeric"
        dir="ltr"
        value={formatted}
        placeholder={rest.placeholder || allowZeroPlaceholder}
        onChange={(e) => {
          onChangeValue(parseFormattedNumberInput(e.target.value));
        }}
        className={`w-full pl-14 pr-3 text-left tabular-nums font-medium ${className}`}
      />
      {unitLabel && (
        <span className="pointer-events-none absolute left-2.5 text-[10px] font-bold text-[#A87D47] bg-[#FAF5EC] px-1.5 py-0.5 rounded-md border border-[#C99E67]/20">
          {unitLabel}
        </span>
      )}
    </div>
  );
}
