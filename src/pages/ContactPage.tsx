import React, { useState } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, Phone, Send } from 'lucide-react';
import type { EditableContentMap } from '../types/store';
import { HeroWaveHeader } from '../components/HeroWaveHeader';

interface ContactPageProps {
  content: EditableContentMap;
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  onSubmitContact?: (data: {
    name: string;
    email: string;
    phone?: string;
    subject: string;
    message: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export const ContactPage: React.FC<ContactPageProps> = ({
  content,
  editMode,
  onSaveContent,
  onSubmitContact,
}) => {
  const [formState, setFormState] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
  });
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim() || !formState.email.includes('@') || !formState.message.trim()) {
      setErrorMsg('لطفاً نام، ایمیل معتبر و متن پیام را کامل وارد کنید.');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (onSubmitContact) {
        const res = await onSubmitContact({
          name: formState.name.trim(),
          email: formState.email.trim(),
          phone: formState.phone.trim() || undefined,
          subject: formState.subject.trim() || 'پیام از فرم تماس با ما',
          message: formState.message.trim(),
        });
        if (!res.ok) {
          setErrorMsg(res.error || 'خطا در ارسال پیام.');
          return;
        }
      }
      setSent(true);
      setFormState({ name: '', email: '', phone: '', subject: '', message: '' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <HeroWaveHeader
        title={content['contact.title']}
        subtitle={content['contact.subtitle']}
        titleContentKey="contact.title"
        subtitleContentKey="contact.subtitle"
        editMode={editMode}
        onSaveContent={onSaveContent}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Contact Details */}
          <div className="lg:col-span-5 silk-card rounded-3xl p-7 space-y-6">
            <h2 className="text-xl font-bold text-[#142542]">راه‌های ارتباطی مزون شَـم</h2>
            <div className="space-y-4 text-sm text-[#334155]">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F3EBD9] text-[#A87D47] flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-[#142542]">نشانی شوروم</p>
                  <p className="text-[#526583] mt-0.5">
                    {content['footer.address'] || 'تهران، خیابان فرشته، پلاک ۱۲، گالری شَـم'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F3EBD9] text-[#A87D47] flex items-center justify-center shrink-0">
                  <Phone className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-[#142542]">تلفن پشتیبانی</p>
                  <p className="text-[#526583] mt-0.5" dir="ltr">
                    {content['footer.phone'] || '۰۹۱۲ ۱۲۳ ۴۵۶۷'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F3EBD9] text-[#A87D47] flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-[#142542]">ایمیل رسمی</p>
                  <p className="text-[#526583] mt-0.5">
                    {content['footer.email'] || 'info@shamgallery.com'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F3EBD9] text-[#A87D47] flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-[#142542]">ساعات پاسخگویی</p>
                  <p className="text-[#526583] mt-0.5">شنبه تا پنج‌شنبه، ۱۰:۰۰ الی ۲۱:۰۰</p>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Form */}
          <div className="lg:col-span-7 silk-card rounded-3xl p-7">
            <h2 className="text-xl font-bold text-[#142542] mb-5">ارسال پیام مستقیم</h2>
            {sent ? (
              <div className="p-8 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/30 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-600" />
                <p className="text-base font-bold text-[#142542]">پیام شما با موفقیت ارسال شد!</p>
                <p className="text-sm text-[#526583]">
                  پیام شما در کارتابل پشتیبانی ثبت شد و کارشناسان شَـم گالری در اولین فرصت پاسخ می‌دهند.
                </p>
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="px-5 py-2 rounded-full bg-[#142542] text-white text-xs font-bold cursor-pointer"
                >
                  ارسال پیام دیگر
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                    placeholder="نام و نام خانوادگی *"
                    aria-label="نام و نام خانوادگی"
                    className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm focus:outline-none focus:border-[#C99E67]"
                  />
                  <input
                    type="email"
                    required
                    value={formState.email}
                    onChange={(e) => setFormState((s) => ({ ...s, email: e.target.value }))}
                    placeholder="آدرس ایمیل *"
                    aria-label="آدرس ایمیل"
                    className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm focus:outline-none focus:border-[#C99E67]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="tel"
                    dir="ltr"
                    value={formState.phone}
                    onChange={(e) => setFormState((s) => ({ ...s, phone: e.target.value }))}
                    placeholder="شماره تماس (اختیاری)"
                    aria-label="شماره تماس"
                    className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm text-right focus:outline-none focus:border-[#C99E67]"
                  />
                  <input
                    type="text"
                    value={formState.subject}
                    onChange={(e) => setFormState((s) => ({ ...s, subject: e.target.value }))}
                    placeholder="موضوع پیام (مشاوره سایز، پیگیری سفارش و...)"
                    aria-label="موضوع پیام"
                    className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm focus:outline-none focus:border-[#C99E67]"
                  />
                </div>
                <textarea
                  rows={4}
                  required
                  value={formState.message}
                  onChange={(e) => setFormState((s) => ({ ...s, message: e.target.value }))}
                  placeholder="متن پیام شما *"
                  aria-label="متن پیام"
                  className="w-full px-4 py-3 rounded-xl bg-white border border-[#C99E67]/30 text-sm focus:outline-none focus:border-[#C99E67]"
                />
                {errorMsg && (
                  <p role="alert" className="text-xs font-semibold text-rose-600">
                    {errorMsg}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-7 py-3 rounded-full gold-gradient-btn text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'در حال ارسال...' : 'ارسال پیام'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
