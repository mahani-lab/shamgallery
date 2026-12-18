import React, { useState } from 'react';
import { MessageCircle, Phone, Send, Sparkles, X } from 'lucide-react';
import type { SiteAppearanceConfig } from '../types/store';

interface FloatingSupportWidgetProps {
  config?: SiteAppearanceConfig['supportWidgetConfig'];
  fallbackPhone?: string;
}

export const FloatingSupportWidget: React.FC<FloatingSupportWidgetProps> = ({
  config,
  fallbackPhone = '09121234567',
}) => {
  const [open, setOpen] = useState(false);

  if (!config?.enabled) return null;

  const isRight = config.position === 'right';
  const whatsappClean = (config.whatsappPhone || fallbackPhone || '').replace(/[^0-9]/g, '');
  const whatsappIntl = whatsappClean.startsWith('0')
    ? `98${whatsappClean.slice(1)}`
    : whatsappClean;
  const telegramUser = (config.telegramHandle || '').replace(/^@/, '').trim();
  const instagramUser = (config.instagramHandle || '').replace(/^@/, '').trim();
  const phoneCall = (config.supportPhone || fallbackPhone || '').trim();

  return (
    <div
      dir="rtl"
      className={`fixed bottom-5 z-40 flex flex-col gap-2.5 ${
        isRight ? 'right-5 items-start' : 'left-5 items-end'
      }`}
    >
      {open && (
        <div className="w-72 rounded-2xl bg-white border border-[#C99E67]/45 shadow-2xl overflow-hidden text-xs">
          <div className="bg-[#0A1830] text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-[#E2C391] shrink-0" />
              <span className="font-extrabold truncate">
                {config.title || 'پشتیبانی و مشاوره استایل شَـم گالری'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="بستن پشتیبانی"
              className="p-1 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4 space-y-3 text-slate-700">
            <p className="leading-relaxed text-slate-600">
              {config.welcomeText ||
                'سلام! برای راهنمای سایز، انتخاب محصول یا پیگیری سفارش در کنار شما هستیم.'}
            </p>
            <div className="space-y-2">
              {whatsappIntl && (
                <a
                  href={`https://wa.me/${whatsappIntl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-bold"
                >
                  <span>گفتگو در واتساپ</span>
                  <Send className="w-3.5 h-3.5" />
                </a>
              )}
              {telegramUser && (
                <a
                  href={`https://t.me/${telegramUser}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 font-bold"
                >
                  <span>پیام در تلگرام (@{telegramUser})</span>
                  <Send className="w-3.5 h-3.5" />
                </a>
              )}
              {instagramUser && (
                <a
                  href={`https://instagram.com/${instagramUser}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 font-bold"
                >
                  <span>دایرکت اینستاگرام (@{instagramUser})</span>
                  <Sparkles className="w-3.5 h-3.5" />
                </a>
              )}
              {phoneCall && (
                <a
                  href={`tel:${phoneCall}`}
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-900 font-bold"
                >
                  <span>تماس مستقیم</span>
                  <span dir="ltr" className="inline-flex items-center gap-1">
                    {phoneCall}
                    <Phone className="w-3.5 h-3.5" />
                  </span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="پشتیبانی آنلاین"
        data-testid="floating-support-btn"
        className="flex items-center gap-2 px-4 py-3 rounded-full bg-[#0A1830] hover:bg-[#14294A] text-white border border-[#C99E67]/60 shadow-xl cursor-pointer transition-transform hover:scale-105 text-xs font-extrabold"
      >
        <MessageCircle className="w-4 h-4 text-[#E2C391]" />
        <span>{config.title || 'پشتیبانی آنلاین'}</span>
      </button>
    </div>
  );
};
