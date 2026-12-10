interface MoonLoaderProps {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  lightSurface?: boolean;
  centered?: boolean;
  className?: string;
}

export function MoonLoader({
  size = 'md',
  label = 'در حال بارگذاری...',
  lightSurface = false,
  centered = false,
  className = '',
}: MoonLoaderProps) {
  const dim =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-14 h-14' : 'w-10 h-10';

  const core = (
    <div
      role="status"
      aria-live="polite"
      aria-label={label || 'در حال بارگذاری...'}
      className={`inline-flex flex-col items-center justify-center text-center gap-3 mx-auto ${className}`}
    >
      <div className={`relative ${dim} sham-moon-perspective`}>
        <div
          className="absolute inset-0 rounded-full blur-md opacity-45"
          style={{
            background:
              'radial-gradient(circle, rgba(226,195,145,0.55) 0%, rgba(201,158,103,0) 72%)',
          }}
        />
        <div className="absolute inset-0 sham-moon-orbit-ring pointer-events-none">
          <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
            <ellipse
              cx="32"
              cy="32"
              rx="28"
              ry="11"
              fill="none"
              stroke="rgba(201, 158, 103, 0.42)"
              strokeWidth="1.2"
            />
          </svg>
        </div>
        <div className="w-full h-full sham-moon-3d-spin">
          <svg
            viewBox="0 0 64 64"
            className="w-full h-full drop-shadow-[0_4px_12px_rgba(201,158,103,0.45)]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id="sham-moon-grad-3d"
                x1="12%"
                y1="10%"
                x2="88%"
                y2="92%"
              >
                <stop offset="0%" stopColor="#FFF5DF" />
                <stop offset="48%" stopColor="#DFBA84" />
                <stop offset="100%" stopColor="#9A6D37" />
              </linearGradient>
              <linearGradient
                id="sham-moon-rim"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#C99E67" stopOpacity="0.3" />
              </linearGradient>
            </defs>
            <path
              d="M36.5 10.5C25.2 12.1 16.5 21.8 16.5 33.5C16.5 46.3 26.9 56.5 39.7 56.5C44.9 56.5 49.7 54.8 53.5 51.9C48.1 52.8 42.3 51.3 37.8 47.4C30.4 41.1 29.5 30 35.8 22.6C38.6 19.3 42.2 17.1 46.2 16C43.3 12.7 39.9 10.9 36.5 10.5Z"
              fill="url(#sham-moon-grad-3d)"
              stroke="url(#sham-moon-rim)"
              strokeWidth="1.2"
            />
            <circle cx="46" cy="21" r="1.4" fill="#F6DFB6" opacity="0.85" />
          </svg>
        </div>
      </div>
      {label && (
        <span
          className={`text-xs sm:text-sm font-semibold tracking-wide text-center ${
            lightSurface ? 'text-[#0F1F3D]/85' : 'text-[#FAF5EC]/90'
          }`}
        >
          {label}
        </span>
      )}
    </div>
  );

  if (centered) {
    return (
      <div
        className={`fixed inset-0 z-[70] flex flex-col items-center justify-center p-6 backdrop-blur-sm ${
          lightSurface ? 'bg-[#FAF5EC]/90' : 'bg-[#071224]/92'
        }`}
      >
        {core}
      </div>
    );
  }

  return core;
}
