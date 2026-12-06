import React from 'react';

interface BrandLogoProps {
  title?: string;
  subtitle?: string;
  size?: 'header' | 'card';
  onClick?: () => void;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  title = 'SHĀM',
  subtitle = 'GALLERY',
  size = 'header',
  onClick,
}) => {
  const isHeader = size === 'header';

  const content = (
    <span className="inline-flex flex-col items-center justify-center select-none group" dir="ltr">
      {/* SHĀM Wordmark */}
      <span
        className={`font-editorial font-semibold tracking-[0.14em] leading-none bg-gradient-to-b from-[#F9E7C4] via-[#E5C185] to-[#C29152] bg-clip-text text-transparent ${
          isHeader ? 'text-xl sm:text-2xl' : 'text-3xl'
        }`}
      >
        {title}
      </span>

      {/* — GALLERY — */}
      <span className="mt-1 flex items-center gap-1.5 text-[9px] sm:text-[10px] tracking-[0.34em] text-[#E6C792]/90 font-editorial uppercase">
        <span className="w-4 h-px bg-[#C99E67]/60" aria-hidden="true" />
        <span>{subtitle}</span>
        <span className="w-4 h-px bg-[#C99E67]/60" aria-hidden="true" />
      </span>
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="صفحه اصلی شَـم گالری"
        className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E2C391] rounded-lg px-2 py-0.5 cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return content;
};
