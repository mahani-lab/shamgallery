import React, { useEffect, useId, useState } from 'react';
import { GarmentArtworkVariant, Product } from '../types/store';

interface StudioGarmentArtworkProps {
  variant: GarmentArtworkVariant;
  className?: string;
}

export const StudioGarmentArtwork: React.FC<StudioGarmentArtworkProps> = React.memo(({
  variant,
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const hangerId = `woodHanger-${uid}`;
  const shadowId = `garmentShadow-${uid}`;
  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-gradient-to-br from-[#6B829D] via-[#8EA2B7] to-[#D9D3CA] ${className}`}
    >
      {/* Studio Softbox Light Gradient */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 22% 25%, rgba(255,252,245,0.45) 0%, transparent 55%), linear-gradient(180deg, transparent 62%, rgba(235,227,215,0.92) 100%)',
        }}
      />
      <svg
        viewBox="0 0 400 320"
        className="relative w-full h-full object-contain"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={hangerId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#9D7348" />
            <stop offset="50%" stopColor="#C89F72" />
            <stop offset="100%" stopColor="#8A6038" />
          </linearGradient>
          <filter id={shadowId} x="-15%" y="-10%" width="130%" height="130%">
            <feDropShadow dx="6" dy="10" stdDeviation="8" floodColor="#102038" floodOpacity="0.24" />
          </filter>
        </defs>

        {/* Travertine Shelf Surface */}
        <rect x="0" y="274" width="400" height="46" fill="#DDD3C5" />
        <line x1="0" y1="274" x2="400" y2="274" stroke="#F4EFE7" strokeWidth="1.5" />

        {/* Ceramic Blossom Vase Accent */}
        <g opacity="0.88">
          <ellipse cx="55" cy="272" rx="16" ry="4" fill="#B5AA9C" opacity="0.4" />
          <path d="M41 255 C39 235, 47 224, 51 220 L59 220 C63 224, 71 235, 69 255 C68 267, 63 272, 55 272 C47 272, 42 267, 41 255Z" fill="#EFEAE2" />
          <path d="M55 220 Q48 195 36 182 M55 220 Q60 190 70 176" stroke="#5A4634" strokeWidth="1.6" fill="none" />
          <circle cx="38" cy="184" r="4.5" fill="#FFFDF8" />
          <circle cx="46" cy="195" r="4" fill="#FFFDF8" />
          <circle cx="67" cy="180" r="4.5" fill="#FFFDF8" />
          <circle cx="58" cy="192" r="3.8" fill="#FFFDF8" />
        </g>

        {/* Wooden Hanger */}
        {variant !== 'black-bag' && (
          <g>
            <path d="M200 22 C200 13, 211 12, 211 21 C211 27, 200 29, 200 36" stroke="#4D4842" strokeWidth="2.4" fill="none" />
            <path d="M138 66 Q200 32 262 66 Q256 75 200 50 Q144 75 138 66 Z" fill={`url(#${hangerId})`} />
          </g>
        )}

        {/* Garment Artwork Variants */}
        {variant === 'sweater' && (
          <g filter={`url(#${shadowId})`}>
            <path d="M150 64 Q200 76 250 64 L305 154 L276 170 L256 122 L254 252 L146 252 L144 122 L124 170 L95 154 Z" fill="#28466E" />
            <path d="M168 62 Q200 84 232 62 Q200 72 168 62 Z" fill="#1C3353" />
            <rect x="146" y="236" width="108" height="16" rx="2" fill="#1E385A" />
            <path d="M148 110 L148 232 M252 110 L252 232" stroke="#365A88" strokeWidth="1.5" opacity="0.55" />
          </g>
        )}

        {variant === 'trench' && (
          <g filter={`url(#${shadowId})`}>
            <path d="M156 58 L244 58 L286 184 L262 192 L245 128 L254 268 L146 268 L155 128 L138 192 L114 184 Z" fill="#D2BA96" />
            <path d="M174 58 L200 120 L226 58 Z" fill="#BFA47D" />
            <path d="M174 58 L152 104 L182 118 Z" fill="#DEC8A6" />
            <path d="M226 58 L248 104 L218 118 Z" fill="#DEC8A6" />
            <rect x="152" y="160" width="96" height="11" rx="2" fill="#B5976E" />
            <rect x="192" y="158" width="14" height="15" rx="2" fill="none" stroke="#6E5536" strokeWidth="2" />
            <circle cx="184" cy="134" r="3.2" fill="#5D4730" />
            <circle cx="216" cy="134" r="3.2" fill="#5D4730" />
            <circle cx="184" cy="188" r="3.2" fill="#5D4730" />
            <circle cx="216" cy="188" r="3.2" fill="#5D4730" />
          </g>
        )}

        {variant === 'navy-blazer' && (
          <g filter={`url(#${shadowId})`}>
            <path d="M152 60 L248 60 L282 190 L256 198 L242 126 L246 254 L154 254 L158 126 L144 198 L118 190 Z" fill="#182C4C" />
            <path d="M178 60 L200 132 L222 60 Z" fill="#0F1F38" />
            <path d="M176 60 L156 112 L188 130 Z" fill="#243E67" />
            <path d="M224 60 L244 112 L212 130 Z" fill="#243E67" />
            <circle cx="184" cy="156" r="4" fill="#D8B37C" />
            <circle cx="216" cy="156" r="4" fill="#D8B37C" />
            <circle cx="184" cy="186" r="4" fill="#D8B37C" />
            <circle cx="216" cy="186" r="4" fill="#D8B37C" />
          </g>
        )}

        {variant === 'linen-shirt' && (
          <g filter={`url(#${shadowId})`}>
            <path d="M158 60 L242 60 L288 186 L262 194 L244 128 L244 252 L156 252 L156 128 L138 194 L112 186 Z" fill="#223E66" />
            <path d="M176 58 L200 84 L224 58 L216 50 L200 66 L184 50 Z" fill="#2E5080" />
            <line x1="200" y1="84" x2="200" y2="250" stroke="#182E4E" strokeWidth="1.8" />
            <circle cx="200" cy="108" r="2.6" fill="#DCE2EC" />
            <circle cx="200" cy="138" r="2.6" fill="#DCE2EC" />
            <circle cx="200" cy="168" r="2.6" fill="#DCE2EC" />
            <circle cx="200" cy="198" r="2.6" fill="#DCE2EC" />
          </g>
        )}

        {variant === 'striped-knit' && (
          <g filter={`url(#${shadowId})`}>
            <path d="M150 64 Q200 76 250 64 L305 154 L276 170 L256 122 L254 252 L146 252 L144 122 L124 170 L95 154 Z" fill="#F2E9DA" />
            <rect x="145" y="106" width="110" height="9" fill="#1F3B63" />
            <rect x="145" y="132" width="110" height="9" fill="#1F3B63" />
            <rect x="145" y="158" width="110" height="9" fill="#1F3B63" />
            <rect x="145" y="184" width="110" height="9" fill="#1F3B63" />
            <rect x="145" y="210" width="110" height="9" fill="#1F3B63" />
          </g>
        )}

        {variant === 'black-bag' && (
          <g filter={`url(#${shadowId})`}>
            <path d="M154 126 C154 68, 246 68, 246 126" stroke="#22252C" strokeWidth="8" fill="none" />
            <rect x="122" y="126" width="156" height="118" rx="16" fill="#181B21" />
            <path d="M122 142 C122 128, 134 126, 146 126 L254 126 C266 126, 278 128, 278 142 L268 188 C264 196, 254 200, 242 200 L158 200 C146 200, 136 196, 132 188 Z" fill="#232730" />
            <rect x="186" y="188" width="28" height="18" rx="4" fill="#D5AF74" />
            <circle cx="200" cy="197" r="3" fill="#8C6734" />
          </g>
        )}
      </svg>
    </div>
  );
});

interface ProductImageProps {
  product: Pick<Product, 'name' | 'image' | 'artworkVariant'>;
  className?: string;
  priority?: boolean;
}

export const ProductImage: React.FC<ProductImageProps> = React.memo(({
  product,
  className = '',
  priority = false,
}) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [product.image]);

  if (product.image && !imgError) {
    return (
      <img
        src={product.image}
        alt={product.name}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : undefined}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <StudioGarmentArtwork
      variant={product.artworkVariant || 'navy-blazer'}
      className={className}
    />
  );
});
