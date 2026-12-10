import React from 'react';
import { ArrowLeft, Gem, Moon, Sparkles } from 'lucide-react';
import { HERO_MEDIA } from '../data/products';
import { EditableContentMap, PageId } from '../types/store';
import { EditableText } from '../components/EditableText';
import { HeroWaveHeader } from '../components/HeroWaveHeader';

interface AboutPageProps {
  content: EditableContentMap;
  editMode: boolean;
  onSaveContent: (key: string, val: string) => void;
  onNavigate: (page: PageId) => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({
  content,
  editMode,
  onSaveContent,
  onNavigate,
}) => {
  return (
    <div>
      <HeroWaveHeader
        title={content['about.title']}
        subtitle={content['about.subtitle']}
        titleContentKey="about.title"
        subtitleContentKey="about.subtitle"
        editMode={editMode}
        onSaveContent={onSaveContent}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-12">
        <div className="silk-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 aspect-[1376/768] lg:aspect-auto lg:min-h-[320px] bg-[#08152C]">
            <img
              src={HERO_MEDIA.heroModel}
              alt="داستان آتلیه شَـم گالری"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain lg:object-cover lg:object-right"
            />
          </div>
          <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-center space-y-5">
            <p className="text-xs font-bold text-[#A87D47] tracking-wider">
              <EditableText
                contentKey="story.kicker"
                value={content['story.kicker']}
                editMode={editMode}
                onSave={onSaveContent}
              />
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#142542]">
              <EditableText
                contentKey="story.title"
                value={content['story.title']}
                editMode={editMode}
                onSave={onSaveContent}
              />
            </h2>
            <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
              <EditableText
                contentKey="story.description"
                value={content['story.description']}
                editMode={editMode}
                onSave={onSaveContent}
                multiline
              />
            </p>
            <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
              تمامی الگوها در آتلیه شَـم با الهام از سکوت شاعرانه شب‌های مهتابی و ترکیب بافت‌های طبیعی ابریشم، کتان و پشم مرینوس طراحی می‌شوند تا لباسی ماندگار و فراتر از ترندهای گذرا در کمد شما بماند.
            </p>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('shop')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full gold-gradient-btn text-sm font-bold cursor-pointer"
              >
                <span>مشاهده کالکشن محصولات</span>
                <ArrowLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              icon: Moon,
              title: 'الهام آسمانی',
              desc: 'ترکیب رنگ‌های سرمه‌ای شب، عاجی مهتابی و طلایی برس‌خورده در تمام کالکشن‌ها.',
            },
            {
              icon: Gem,
              title: 'پارچه‌های منتخب',
              desc: 'استفاده از الیاف طبیعی تنفس‌پذیر با دوخت دقیق مزونی و کنترل کیفیت چندمرحله‌ای.',
            },
            {
              icon: Sparkles,
              title: 'بسته‌بندی هدیه',
              desc: 'هر سفارش در جعبه‌های اختصاصی معطر با روبان طلایی برای تجربه‌ای فراموش‌نشدنی ارسال می‌شود.',
            },
          ].map((pillar, i) => {
            const Icon = pillar.icon;
            return (
              <div key={i} className="silk-card rounded-3xl p-6 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#F3EBD9] text-[#A87D47] flex items-center justify-center">
                  <Icon className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-[#142542]">{pillar.title}</h3>
                <p className="text-sm text-[#526583] leading-relaxed">{pillar.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
