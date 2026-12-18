import React, { useState } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, Phone, Send } from 'lucide-react';
import type { EditableContentMap, SiteAppearanceConfig } from '../types/store';
import { isElementHidden, mergeElementStyleForViewport } from '../utils/storeLogic';
import { useDeviceViewport } from '../contexts/DeviceViewportContext';
import { EditableText } from '../components/EditableText';
import { HeroWaveHeader } from '../components/HeroWaveHeader';

interface ContactPageProps {
  content: EditableContentMap;
  appearance?: SiteAppearanceConfig;
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  onToggleHideElement?: (elementId: string, hide: boolean) => void;
  onSelectSection?: (sectionId: string) => void;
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
  appearance,
  editMode,
  onSaveContent,
  onToggleHideElement,
  onSelectSection,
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

  const activeViewport = useDeviceViewport();
  const contactStyle = appearance?.sectionStyles?.contact
    ? mergeElementStyleForViewport(appearance.sectionStyles.contact, activeViewport)
    : undefined;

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
    <div
      style={{
        backgroundColor: contactStyle?.bgColor || undefined,
        color: contactStyle?.textColor || undefined,
        paddingTop: contactStyle?.paddingY ? `${contactStyle.paddingY}px` : undefined,
        paddingBottom: contactStyle?.paddingY ? `${contactStyle.paddingY}px` : undefined,
        fontSize: contactStyle?.fontSizePx ? `${contactStyle.fontSizePx}px` : undefined,
        textAlign: contactStyle?.textAlign || undefined,
      }}
    >
      <HeroWaveHeader
        title={content['contact.title']}
        subtitle={content['contact.subtitle']}
        titleContentKey="contact.title"
        subtitleContentKey="contact.subtitle"
        appearance={appearance}
        sectionId="contact"
        editMode={editMode}
        onSaveContent={onSaveContent}
        onToggleHideElement={onToggleHideElement}
        onSelectSection={onSelectSection}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 relative">
        {editMode && onSelectSection && (
          <div className="flex justify-end mb-4">
            <button
              type="button"
              onClick={() => onSelectSection('contact')}
              className="px-3 py-1 rounded-full bg-[#C99E67] text-[#0A1830] text-[11px] font-bold shadow cursor-pointer"
            >
              ✎ ویرایش صفحه تماس با ما
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Contact Details */}
          {(!isElementHidden(appearance, 'el:contact.infoCard') || editMode) && (
            <div
              className={`relative lg:col-span-5 silk-card rounded-3xl p-7 space-y-6 ${
                isElementHidden(appearance, 'el:contact.infoCard')
                  ? 'opacity-40 outline-2 outline-dashed outline-rose-400'
                  : ''
              }`}
            >
              {editMode && onToggleHideElement && (
                <button
                  type="button"
                  onClick={() =>
                    onToggleHideElement(
                      'el:contact.infoCard',
                      !isElementHidden(appearance, 'el:contact.infoCard')
                    )
                  }
                  className="absolute top-3 left-3 z-20 px-2.5 py-0.5 rounded-full bg-[#0A1830] text-[#F5DFB5] border border-[#C99E67] text-[10px] font-bold cursor-pointer"
                >
                  {isElementHidden(appearance, 'el:contact.infoCard') ? '↺ بازگردانی کارت' : '× حذف کارت'}
                </button>
              )}
              <h2 className="text-xl font-bold text-[#142542]">
                <EditableText
                  contentKey="contact.infoTitle"
                  value={content['contact.infoTitle'] || 'راه‌های ارتباطی مزون شَـم'}
                  editMode={editMode}
                  onSave={onSaveContent}
                  elementId="el:contact.infoTitle"
                  hidden={isElementHidden(appearance, 'el:contact.infoTitle')}
                  onToggleHide={onToggleHideElement}
                />
              </h2>
              <div className="space-y-4 text-sm text-[#334155]">
                {(!isElementHidden(appearance, 'el:contact.addressRow') || editMode) && (
                  <div
                    className={`flex items-start justify-between gap-3 ${
                      isElementHidden(appearance, 'el:contact.addressRow') ? 'opacity-40 line-through' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#F3EBD9] text-[#A87D47] flex items-center justify-center shrink-0">
                        <MapPin className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold text-[#142542]">
                          <EditableText
                            contentKey="contact.addressLabel"
                            value={content['contact.addressLabel'] || 'نشانی شوروم'}
                            editMode={editMode}
                            onSave={onSaveContent}
                            elementId="el:contact.addressLabel"
                            hidden={isElementHidden(appearance, 'el:contact.addressLabel')}
                            onToggleHide={onToggleHideElement}
                          />
                        </p>
                        <p className="text-[#526583] mt-0.5">
                          <EditableText
                            contentKey="contact.address"
                            value={content['contact.address'] || content['footer.address'] || 'تهران، خیابان فرشته، گالری شَـم'}
                            editMode={editMode}
                            onSave={onSaveContent}
                            elementId="el:contact.address"
                            hidden={isElementHidden(appearance, 'el:contact.address')}
                            onToggleHide={onToggleHideElement}
                          />
                        </p>
                      </div>
                    </div>
                    {editMode && onToggleHideElement && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleHideElement(
                            'el:contact.addressRow',
                            !isElementHidden(appearance, 'el:contact.addressRow')
                          )
                        }
                        className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-700 cursor-pointer shrink-0"
                      >
                        {isElementHidden(appearance, 'el:contact.addressRow') ? '↺' : '×'}
                      </button>
                    )}
                  </div>
                )}

                {(!isElementHidden(appearance, 'el:contact.phoneRow') || editMode) && (
                  <div
                    className={`flex items-start justify-between gap-3 ${
                      isElementHidden(appearance, 'el:contact.phoneRow') ? 'opacity-40 line-through' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#F3EBD9] text-[#A87D47] flex items-center justify-center shrink-0">
                        <Phone className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold text-[#142542]">
                          <EditableText
                            contentKey="contact.phoneLabel"
                            value={content['contact.phoneLabel'] || 'تلفن پشتیبانی'}
                            editMode={editMode}
                            onSave={onSaveContent}
                            elementId="el:contact.phoneLabel"
                            hidden={isElementHidden(appearance, 'el:contact.phoneLabel')}
                            onToggleHide={onToggleHideElement}
                          />
                        </p>
                        <p className="text-[#526583] mt-0.5" dir="ltr">
                          <EditableText
                            contentKey="contact.phone"
                            value={content['contact.phone'] || content['footer.phone'] || '۰۹۱۲ ۱۲۳ ۴۵۶۷'}
                            editMode={editMode}
                            onSave={onSaveContent}
                            elementId="el:contact.phone"
                            hidden={isElementHidden(appearance, 'el:contact.phone')}
                            onToggleHide={onToggleHideElement}
                          />
                        </p>
                      </div>
                    </div>
                    {editMode && onToggleHideElement && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleHideElement(
                            'el:contact.phoneRow',
                            !isElementHidden(appearance, 'el:contact.phoneRow')
                          )
                        }
                        className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-700 cursor-pointer shrink-0"
                      >
                        {isElementHidden(appearance, 'el:contact.phoneRow') ? '↺' : '×'}
                      </button>
                    )}
                  </div>
                )}

                {(!isElementHidden(appearance, 'el:contact.emailRow') || editMode) && (
                  <div
                    className={`flex items-start justify-between gap-3 ${
                      isElementHidden(appearance, 'el:contact.emailRow') ? 'opacity-40 line-through' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#F3EBD9] text-[#A87D47] flex items-center justify-center shrink-0">
                        <Mail className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold text-[#142542]">
                          <EditableText
                            contentKey="contact.emailLabel"
                            value={content['contact.emailLabel'] || 'ایمیل رسمی'}
                            editMode={editMode}
                            onSave={onSaveContent}
                            elementId="el:contact.emailLabel"
                            hidden={isElementHidden(appearance, 'el:contact.emailLabel')}
                            onToggleHide={onToggleHideElement}
                          />
                        </p>
                        <p className="text-[#526583] mt-0.5">
                          <EditableText
                            contentKey="contact.email"
                            value={content['contact.email'] || content['footer.email'] || 'info@shamgallery.com'}
                            editMode={editMode}
                            onSave={onSaveContent}
                            elementId="el:contact.email"
                            hidden={isElementHidden(appearance, 'el:contact.email')}
                            onToggleHide={onToggleHideElement}
                          />
                        </p>
                      </div>
                    </div>
                    {editMode && onToggleHideElement && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleHideElement(
                            'el:contact.emailRow',
                            !isElementHidden(appearance, 'el:contact.emailRow')
                          )
                        }
                        className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-700 cursor-pointer shrink-0"
                      >
                        {isElementHidden(appearance, 'el:contact.emailRow') ? '↺' : '×'}
                      </button>
                    )}
                  </div>
                )}

                {(!isElementHidden(appearance, 'el:contact.hoursRow') || editMode) && (
                  <div
                    className={`flex items-start justify-between gap-3 ${
                      isElementHidden(appearance, 'el:contact.hoursRow') ? 'opacity-40 line-through' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#F3EBD9] text-[#A87D47] flex items-center justify-center shrink-0">
                        <Clock className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="font-bold text-[#142542]">
                          <EditableText
                            contentKey="contact.hoursLabel"
                            value={content['contact.hoursLabel'] || 'ساعات پاسخگویی'}
                            editMode={editMode}
                            onSave={onSaveContent}
                            elementId="el:contact.hoursLabel"
                            hidden={isElementHidden(appearance, 'el:contact.hoursLabel')}
                            onToggleHide={onToggleHideElement}
                          />
                        </p>
                        <p className="text-[#526583] mt-0.5">
                          <EditableText
                            contentKey="contact.hoursValue"
                            value={content['contact.hoursValue'] || 'شنبه تا پنج‌شنبه — ۱۰:۰۰ الی ۲۰:۰۰'}
                            editMode={editMode}
                            onSave={onSaveContent}
                            elementId="el:contact.hoursValue"
                            hidden={isElementHidden(appearance, 'el:contact.hoursValue')}
                            onToggleHide={onToggleHideElement}
                          />
                        </p>
                      </div>
                    </div>
                    {editMode && onToggleHideElement && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleHideElement(
                            'el:contact.hoursRow',
                            !isElementHidden(appearance, 'el:contact.hoursRow')
                          )
                        }
                        className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-700 cursor-pointer shrink-0"
                      >
                        {isElementHidden(appearance, 'el:contact.hoursRow') ? '↺' : '×'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Contact Form */}
          {(!isElementHidden(appearance, 'el:contact.formCard') || editMode) && (
            <div
              className={`relative ${isElementHidden(appearance, 'el:contact.infoCard') && !editMode ? 'lg:col-span-12' : 'lg:col-span-7'} silk-card rounded-3xl p-7 ${
                isElementHidden(appearance, 'el:contact.formCard')
                  ? 'opacity-40 outline-2 outline-dashed outline-rose-400'
                  : ''
              }`}
            >
              {editMode && onToggleHideElement && (
                <button
                  type="button"
                  onClick={() =>
                    onToggleHideElement(
                      'el:contact.formCard',
                      !isElementHidden(appearance, 'el:contact.formCard')
                    )
                  }
                  className="absolute top-3 left-3 z-20 px-2.5 py-0.5 rounded-full bg-[#0A1830] text-[#F5DFB5] border border-[#C99E67] text-[10px] font-bold cursor-pointer"
                >
                  {isElementHidden(appearance, 'el:contact.formCard') ? '↺ بازگردانی فرم' : '× حذف فرم'}
                </button>
              )}
              <h2 className="text-xl font-bold text-[#142542] mb-5">
                <EditableText
                  contentKey="contact.formTitle"
                  value={content['contact.formTitle'] || 'ارسال پیام مستقیم'}
                  editMode={editMode}
                  onSave={onSaveContent}
                  elementId="el:contact.formTitle"
                  hidden={isElementHidden(appearance, 'el:contact.formTitle')}
                  onToggleHide={onToggleHideElement}
                />
              </h2>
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
                    <span>
                      {submitting ? (
                        'در حال ارسال...'
                      ) : (
                        <EditableText
                          contentKey="contact.submitBtn"
                          value={content['contact.submitBtn'] || 'ارسال پیام'}
                          editMode={editMode}
                          onSave={onSaveContent}
                          elementId="el:contact.submitBtn"
                          hidden={isElementHidden(appearance, 'el:contact.submitBtn')}
                          onToggleHide={onToggleHideElement}
                        />
                      )}
                    </span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
