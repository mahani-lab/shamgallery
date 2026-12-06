import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { PaymentGatewayConfig } from '../../types/store';
import {
  formatToman,
  GatewayDiagnosticResult,
  runGatewayDiagnostics,
  toPersianDigits,
} from '../../utils/storeLogic';

interface PaymentGatewaysTabProps {
  gateways: PaymentGatewayConfig[];
  onToggleGateway: (id: string) => void;
  onUpdateGateway: (gw: PaymentGatewayConfig) => void;
  onAddGateway: (gw: Omit<PaymentGatewayConfig, 'id'>) => void;
}

export const PaymentGatewaysTab: React.FC<PaymentGatewaysTabProps> = ({
  gateways,
  onToggleGateway,
  onUpdateGateway,
  onAddGateway,
}) => {
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [providerCode, setProviderCode] = useState('');
  const [merchantId, setMerchantId] = useState('');
  const [callbackUrl, setCallbackUrl] = useState('');
  const [feePercent, setFeePercent] = useState('1');
  const [minAmount, setMinAmount] = useState('10000');
  const [savedId, setSavedId] = useState<string | null>(null);
  const [testAmount, setTestAmount] = useState(1500000);
  const [testResults, setTestResults] = useState<Record<string, GatewayDiagnosticResult>>({});

  const handleRunTest = (gw: PaymentGatewayConfig) => {
    const res = runGatewayDiagnostics(gw, testAmount);
    setTestResults((prev) => ({ ...prev, [gw.id]: res }));
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !merchantId.trim()) return;
    onAddGateway({
      name: name.trim(),
      subtitle: subtitle.trim() || 'درگاه پرداخت مستقیم شتابی',
      providerCode: providerCode.trim() || 'custom',
      merchantId: merchantId.trim(),
      callbackUrl:
        callbackUrl.trim() ||
        `https://shamgallery.com/wc-api/WC_${providerCode.trim() || 'Custom'}`,
      enabled: true,
      sandboxMode: false,
      feePercent: Number(feePercent) || 0,
      minAmount: Number(minAmount) || 0,
    });
    setName('');
    setSubtitle('');
    setProviderCode('');
    setMerchantId('');
    setCallbackUrl('');
  };

  return (
    <div className="space-y-6">
      <div className="silk-card rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#C99E67]/25">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-[#A87D47]" />
            <h3 className="text-base sm:text-lg font-bold text-[#142542]">
              مدیریت و تست عملی درگاه‌های پرداخت (متصل به مرحله ۳ تسویه حساب)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-[#526583]">
              <span>مبلغ تست تراکنش (تومان):</span>
              <input
                type="number"
                dir="ltr"
                value={testAmount}
                onChange={(e) => setTestAmount(Number(e.target.value) || 0)}
                aria-label="مبلغ تست تراکنش"
                className="w-32 px-2.5 py-1.5 rounded-xl bg-white border border-[#C99E67]/35 text-xs text-right font-bold text-[#142542]"
              />
            </label>
            <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
              <ShieldCheck className="w-4 h-4" />
              {toPersianDigits(gateways.filter((g) => g.enabled).length)} درگاه فعال
            </span>
          </div>
        </div>

        <div className="space-y-4">
          {gateways.map((gw) => {
            const diag = testResults[gw.id];
            return (
              <div
                key={gw.id}
                className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/25 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#142542]">{gw.name}</p>
                    <p className="text-xs text-[#526583]">{gw.subtitle}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRunTest(gw)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#142542] text-[#F5DFB5] hover:bg-[#1E365E] text-xs font-bold cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>تست زنده درگاه</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateGateway({ ...gw, sandboxMode: !gw.sandboxMode })}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer ${
                        gw.sandboxMode
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-white border border-[#C99E67]/30 text-[#526583]'
                      }`}
                    >
                      {gw.sandboxMode ? 'حالت تست (Sandbox)' : 'حالت عملیاتی (Live)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleGateway(gw.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                        gw.enabled
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {gw.enabled ? 'فعال در تسویه' : 'غیرفعال'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-[#526583] mb-1">کد مرچنت / ترمینال</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={gw.merchantId}
                      onChange={(e) => onUpdateGateway({ ...gw, merchantId: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#C99E67]/30 font-mono text-left"
                    />
                  </div>
                  <div>
                    <label className="block text-[#526583] mb-1">آدرس بازگشت (Callback URL)</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={gw.callbackUrl}
                      onChange={(e) => onUpdateGateway({ ...gw, callbackUrl: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#C99E67]/30 font-mono text-left"
                    />
                  </div>
                  <div>
                    <label className="block text-[#526583] mb-1">درصد کارمزد (٪)</label>
                    <input
                      type="number"
                      step="0.1"
                      dir="ltr"
                      value={gw.feePercent}
                      onChange={(e) =>
                        onUpdateGateway({ ...gw, feePercent: Number(e.target.value) || 0 })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#C99E67]/30 text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-[#526583] mb-1">
                      حداقل مبلغ ({formatToman(gw.minAmount)})
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        dir="ltr"
                        value={gw.minAmount}
                        onChange={(e) =>
                          onUpdateGateway({ ...gw, minAmount: Number(e.target.value) || 0 })
                        }
                        className="flex-1 px-3 py-2 rounded-xl bg-white border border-[#C99E67]/30 text-right"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setSavedId(gw.id);
                          setTimeout(() => setSavedId(null), 2000);
                        }}
                        className="px-3 py-2 rounded-xl bg-[#142542] text-white font-bold cursor-pointer"
                      >
                        {savedId === gw.id ? 'ذخیره شد' : 'ثبت'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live Gateway Diagnostic Report */}
                {diag && (
                  <div
                    className={`p-3.5 rounded-2xl border text-xs space-y-2 ${
                      diag.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                      <span className="inline-flex items-center gap-1.5">
                        {diag.ok ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-rose-600" />
                        )}
                        <span>
                          {diag.ok
                            ? `تست درگاه موفقیت‌آمیز بود · شناسه تراکنش تست: ${diag.refId}`
                            : 'درگاه در بررسی خطا داشت (جزئیات زیر را رفع کنید)'}
                        </span>
                      </span>
                      <span className="tabular-nums">
                        کارمزد تست: {formatToman(diag.feeAmount)} | خالص واریزی:{' '}
                        {formatToman(diag.netSettleAmount)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                      {diag.checks.map((chk, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              chk.passed ? 'bg-emerald-600' : 'bg-rose-600'
                            }`}
                          />
                          <span>
                            <strong>{chk.label}:</strong> {chk.detail}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Custom Gateway */}
      <form onSubmit={handleCreate} className="silk-card rounded-3xl p-6 space-y-4">
        <h4 className="text-base font-bold text-[#142542] flex items-center gap-2">
          <Plus className="w-5 h-5 text-[#A87D47]" />
          <span>افزودن درگاه پرداخت جدید (آیدی‌پی، پی‌پینگ، کارت‌به‌کارت و...)</span>
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="نام درگاه (مثلاً: درگاه آیدی‌پی)"
            aria-label="نام درگاه جدید"
            className="px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm"
          />
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="توضیح کوتاه برای مشتری"
            className="px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm"
          />
          <input
            type="text"
            dir="ltr"
            value={merchantId}
            onChange={(e) => setMerchantId(e.target.value)}
            placeholder="Merchant ID / API Key"
            aria-label="کد مرچنت درگاه جدید"
            className="px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm text-left"
          />
          <input
            type="text"
            dir="ltr"
            value={callbackUrl}
            onChange={(e) => setCallbackUrl(e.target.value)}
            placeholder="https://shamgallery.com/wc-api/..."
            aria-label="آدرس بازگشت درگاه جدید"
            className="px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm text-left"
          />
          <input
            type="text"
            dir="ltr"
            value={providerCode}
            onChange={(e) => setProviderCode(e.target.value)}
            placeholder="کد انگلیسی (idpay)"
            className="px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm text-left"
          />
          <div className="flex gap-2">
            <input
              type="number"
              step="0.1"
              dir="ltr"
              value={feePercent}
              onChange={(e) => setFeePercent(e.target.value)}
              placeholder="کارمزد ٪"
              className="w-1/2 px-3 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm text-right"
            />
            <input
              type="number"
              dir="ltr"
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
              placeholder="حداقل مبلغ"
              className="w-1/2 px-3 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm text-right"
            />
          </div>
        </div>
        <button
          type="submit"
          className="px-6 py-2.5 rounded-full gold-gradient-btn text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>افزودن و فعال‌سازی در تسویه حساب</span>
        </button>
      </form>
    </div>
  );
};
