import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { PaymentGatewayConfig } from '../../types/store';
import {
  formatToman,
  GatewayDiagnosticResult,
  runGatewayDiagnostics,
  toPersianDigits,
} from '../../utils/storeLogic';
import { TomanInput } from '../TomanInput';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';

interface PaymentGatewaysTabProps {
  authToken?: string;
  gateways: PaymentGatewayConfig[];
  onToggleGateway: (id: string) => void;
  onUpdateGateway: (gw: PaymentGatewayConfig) => void;
  onAddGateway: (gw: Omit<PaymentGatewayConfig, 'id'>) => void;
  onDeleteGateway?: (id: string) => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

export const PaymentGatewaysTab: React.FC<PaymentGatewaysTabProps> = ({
  authToken,
  gateways,
  onToggleGateway,
  onUpdateGateway,
  onAddGateway,
  onDeleteGateway,
  onNotify,
}) => {
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [providerCode, setProviderCode] = useState('');
  const [gatewayType, setGatewayType] = useState<'online' | 'card_to_card' | 'cod'>('online');
  const [merchantId, setMerchantId] = useState('');
  const [callbackUrl, setCallbackUrl] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [transferInstructions, setTransferInstructions] = useState('');
  const [feePercent, setFeePercent] = useState('1');
  const [minAmount, setMinAmount] = useState('10000');
  const [savedId, setSavedId] = useState<string | null>(null);
  const [testAmount, setTestAmount] = useState(1500000);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, GatewayDiagnosticResult>>({});
  const [drafts, setDrafts] = useState<Record<string, PaymentGatewayConfig>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const notify = (msg: string) => {
    setFeedback(msg);
    onNotify?.(msg, 'success');
    setTimeout(() => setFeedback(null), 3500);
  };

  const getDraft = (gw: PaymentGatewayConfig): PaymentGatewayConfig =>
    drafts[gw.id] || gw;

  const setDraftField = (gw: PaymentGatewayConfig, patch: Partial<PaymentGatewayConfig>) => {
    setDrafts((prev) => ({
      ...prev,
      [gw.id]: {
        ...(prev[gw.id] || gw),
        ...patch,
      },
    }));
  };

  const handleSaveGatewayDraft = (gw: PaymentGatewayConfig) => {
    const draft = getDraft(gw);
    onUpdateGateway(draft);
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[gw.id];
      return next;
    });
    setSavedId(gw.id);
    notify(`تنظیمات درگاه «${draft.name}» با موفقیت ذخیره شد.`);
    setTimeout(() => setSavedId(null), 2200);
  };

  const handleRunTest = async (gw: PaymentGatewayConfig) => {
    const current = getDraft(gw);
    setTestingId(gw.id);
    try {
      const res = await fetch(`/api/admin/payment-gateways/${encodeURIComponent(gw.id)}/test`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ gateway: current, amount: testAmount }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data && typeof data.ok === 'boolean') {
        const diag = data as GatewayDiagnosticResult;
        setTestResults((prev) => ({ ...prev, [gw.id]: diag }));
        onNotify?.(
          `تست درگاه «${current.name}» انجام شد.`,
          diag.ok ? 'success' : 'error'
        );
      } else {
        const fallback = runGatewayDiagnostics(current, testAmount);
        setTestResults((prev) => ({
          ...prev,
          [gw.id]: {
            ...fallback,
            ok: false,
            checks: [
              {
                label: 'پاسخ سرور تست درگاه',
                passed: false,
                detail: (data && data.error) || `خطای HTTP ${res.status}`,
              },
              ...fallback.checks,
            ],
          },
        }));
      }
    } catch {
      const fallback = runGatewayDiagnostics(current, testAmount);
      setTestResults((prev) => ({
        ...prev,
        [gw.id]: {
          ...fallback,
          ok: false,
          checks: [
            {
              label: 'اتصال به سرور سایت',
              passed: false,
              detail: 'ارتباط با /api/admin/payment-gateways برقرار نشد.',
            },
          ],
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (gatewayType === 'card_to_card' && !cardNumber.trim()) return;
    if (gatewayType === 'online' && !merchantId.trim()) return;

    const resolvedProviderCode =
      gatewayType === 'card_to_card'
        ? providerCode.trim() || 'card-to-card'
        : gatewayType === 'cod'
          ? providerCode.trim() || 'cod'
          : providerCode.trim() || 'custom';

    onAddGateway({
      name: name.trim(),
      subtitle:
        subtitle.trim() ||
        (gatewayType === 'card_to_card'
          ? 'انتقال کارت به کارت با ارسال فیش و تایید مدیر'
          : gatewayType === 'cod'
            ? 'پرداخت هنگام تحویل مرسوله'
            : 'درگاه پرداخت مستقیم شتابی'),
      providerCode: resolvedProviderCode,
      gatewayType,
      merchantId:
        gatewayType === 'card_to_card'
          ? cardNumber.trim()
          : merchantId.trim() || 'CARD-DIRECT',
      callbackUrl:
        callbackUrl.trim() ||
        `https://shamgallery.com/wc-api/WC_${resolvedProviderCode}`,
      cardNumber: gatewayType === 'card_to_card' ? cardNumber.trim() : undefined,
      cardHolder: gatewayType === 'card_to_card' ? cardHolder.trim() : undefined,
      bankName: gatewayType === 'card_to_card' ? bankName.trim() : undefined,
      transferInstructions:
        gatewayType === 'card_to_card' ? transferInstructions.trim() : undefined,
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
    setCardNumber('');
    setCardHolder('');
    setBankName('');
    setTransferInstructions('');
  };

  return (
    <div className="space-y-6">
      <div className="silk-card rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#C99E67]/25">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-[#A87D47]" />
            <h3 className="text-base sm:text-lg font-bold text-[#142542]">
              <AdminEditableText
                contentKey="admin.tab.gateways.title"
                fallback="مدیریت و تست عملی درگاه‌های پرداخت (متصل به مرحله ۳ تسویه حساب)"
              />
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {feedback && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{feedback}</span>
              </span>
            )}
            <div className="flex items-center gap-2 text-xs text-[#526583]">
              <span>مبلغ تست تراکنش:</span>
              <div className="w-40">
                <TomanInput
                  value={testAmount}
                  onChangeValue={(num) => setTestAmount(num)}
                  aria-label="مبلغ تست تراکنش"
                  className="py-1.5 rounded-xl bg-white border border-[#C99E67]/35 text-xs font-bold text-[#142542]"
                />
              </div>
            </div>
            <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
              <ShieldCheck className="w-4 h-4" />
              {toPersianDigits(gateways.filter((g) => g.enabled).length)} درگاه فعال
            </span>
          </div>
        </div>

        <div className="space-y-4">
          {gateways.map((gw) => {
            const current = getDraft(gw);
            const hasDraft = Boolean(drafts[gw.id]);
            const diag = testResults[gw.id];
            return (
              <div
                key={gw.id}
                data-testid={`gateway-card-${gw.providerCode}`}
                className="p-4 rounded-2xl bg-[#FAF5EC] border border-[#C99E67]/25 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#142542]">{gw.name}</p>
                    </div>
                    <p className="text-xs text-[#526583]">{gw.subtitle}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={testingId === gw.id}
                      onClick={() => handleRunTest(gw)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#142542] text-[#F5DFB5] hover:bg-[#1E365E] text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Activity className={`w-3.5 h-3.5 ${testingId === gw.id ? 'animate-pulse' : ''}`} />
                      <span>{testingId === gw.id ? 'در حال تست سرور...' : 'تست زنده درگاه'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateGateway({ ...current, sandboxMode: !gw.sandboxMode });
                        notify(
                          `حالت درگاه «${gw.name}» به ${
                            !gw.sandboxMode ? 'تست (Sandbox)' : 'عملیاتی (Live)'
                          } تغییر یافت.`
                        );
                      }}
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
                    {onDeleteGateway && (
                      confirmDeleteId === gw.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteGateway(gw.id);
                              setConfirmDeleteId(null);
                              notify(`درگاه «${gw.name}» حذف شد.`);
                            }}
                            className="px-2.5 py-1.5 rounded-full bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            تایید حذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-full bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                          >
                            انصراف
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(gw.id)}
                          aria-label={`حذف ${gw.name}`}
                          className="p-2 rounded-full bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="block text-[#526583] mb-1">
                      {(current.gatewayType === 'card_to_card' || current.providerCode === 'card-to-card')
                        ? 'شماره کارت مقصد (۱۶ رقم)'
                        : 'کد مرچنت / ترمینال'}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={
                        (current.gatewayType === 'card_to_card' || current.providerCode === 'card-to-card')
                          ? current.cardNumber || current.merchantId
                          : current.merchantId
                      }
                      onChange={(e) =>
                        setDraftField(
                          gw,
                          (current.gatewayType === 'card_to_card' || current.providerCode === 'card-to-card')
                            ? { cardNumber: e.target.value, merchantId: e.target.value }
                            : { merchantId: e.target.value }
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#C99E67]/30 font-mono text-left"
                    />
                  </div>
                  {(current.gatewayType === 'card_to_card' || current.providerCode === 'card-to-card') ? (
                    <>
                      <div>
                        <label className="block text-[#526583] mb-1">نام صاحب کارت</label>
                        <input
                          type="text"
                          value={current.cardHolder || ''}
                          onChange={(e) => setDraftField(gw, { cardHolder: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#C99E67]/30"
                        />
                      </div>
                      <div>
                        <label className="block text-[#526583] mb-1">نام بانک</label>
                        <input
                          type="text"
                          value={current.bankName || ''}
                          onChange={(e) => setDraftField(gw, { bankName: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#C99E67]/30"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <label className="block text-[#526583] mb-1">آدرس بازگشت (Callback URL)</label>
                        <input
                          type="text"
                          dir="ltr"
                          value={current.callbackUrl}
                          onChange={(e) => setDraftField(gw, { callbackUrl: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#C99E67]/30 font-mono text-left"
                        />
                      </div>
                      <div>
                        <label className="block text-[#526583] mb-1">درصد کارمزد (٪)</label>
                        <input
                          type="number"
                          step="0.1"
                          dir="ltr"
                          value={current.feePercent}
                          onChange={(e) =>
                            setDraftField(gw, { feePercent: Number(e.target.value) || 0 })
                          }
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#C99E67]/30 text-right"
                        />
                      </div>
                    </>
                  )}
                  <div>
                    <label className="block text-[#526583] mb-1">
                      حداقل مبلغ ({formatToman(current.minAmount)})
                    </label>
                    <div className="flex gap-2 items-center">
                      <div className="flex-1">
                        <TomanInput
                          value={current.minAmount}
                          onChangeValue={(num) => setDraftField(gw, { minAmount: num })}
                          aria-label={`حداقل مبلغ ${gw.name}`}
                          className="py-2 rounded-xl bg-white border border-[#C99E67]/30"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveGatewayDraft(gw)}
                        className={`px-3.5 py-2 rounded-xl font-bold cursor-pointer shrink-0 transition ${
                          savedId === gw.id
                            ? 'bg-emerald-600 text-white'
                            : hasDraft
                              ? 'bg-[#C99E67] text-[#0A1830]'
                              : 'bg-[#142542] text-white'
                        }`}
                      >
                        {savedId === gw.id ? 'ذخیره شد' : hasDraft ? 'ذخیره تغییرات' : 'ثبت'}
                      </button>
                    </div>
                  </div>
                  {(current.gatewayType === 'card_to_card' || current.providerCode === 'card-to-card') && (
                    <div className="sm:col-span-2 lg:col-span-4">
                      <label className="block text-[#526583] mb-1">توضیحات و راهنمای واریز برای مشتری</label>
                      <input
                        type="text"
                        value={current.transferInstructions || ''}
                        onChange={(e) => setDraftField(gw, { transferInstructions: e.target.value })}
                        placeholder="مبلغ سفارش را به کارت بالا واریز و تصویر فیش را در مرحله پرداخت بارگذاری کنید..."
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#C99E67]/30"
                      />
                    </div>
                  )}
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
                      <span className="tabular-nums flex flex-wrap items-center gap-2">
                        {diag.modeLabel && (
                          <span className="px-2 py-0.5 rounded-full bg-white/80 text-[10px]">
                            {diag.modeLabel}
                          </span>
                        )}
                        {typeof diag.latencyMs === 'number' && (
                          <span dir="ltr" className="px-2 py-0.5 rounded-full bg-white/80 text-[10px]">
                            {diag.latencyMs}ms{diag.httpStatus ? ` · HTTP ${diag.httpStatus}` : ''}
                          </span>
                        )}
                        <span>
                          کارمزد تست: {formatToman(diag.feeAmount)} | خالص واریزی:{' '}
                          {formatToman(diag.netSettleAmount)}
                        </span>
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
          <select
            value={gatewayType}
            onChange={(e) => setGatewayType(e.target.value as typeof gatewayType)}
            aria-label="نوع روش پرداخت"
            className="px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm font-bold text-[#142542]"
          >
            <option value="online">درگاه آنلاین شتابی</option>
            <option value="card_to_card">کارت به کارت (با ارسال فیش و تایید مدیر)</option>
            <option value="cod">پرداخت در محل (COD)</option>
          </select>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="نام درگاه (مثلاً: پرداخت کارت به کارت)"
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
          {gatewayType === 'card_to_card' ? (
            <>
              <input
                type="text"
                dir="ltr"
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                placeholder="شماره کارت ۱۶ رقمی (6037-...)"
                className="px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm text-left font-mono"
              />
              <input
                type="text"
                value={cardHolder}
                onChange={(e) => setCardHolder(e.target.value)}
                placeholder="نام صاحب کارت"
                className="px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm"
              />
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="نام بانک (مثلاً: بانک ملت)"
                className="px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm"
              />
              <input
                type="text"
                value={transferInstructions}
                onChange={(e) => setTransferInstructions(e.target.value)}
                placeholder="توضیحات راهنمای واریز برای مشتری..."
                className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm"
              />
            </>
          ) : (
            <>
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
            </>
          )}
          <div className="flex gap-2 items-center">
            <input
              type="number"
              step="0.1"
              dir="ltr"
              value={feePercent}
              onChange={(e) => setFeePercent(e.target.value)}
              placeholder="کارمزد ٪"
              className="w-1/3 px-3 py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm text-right"
            />
            <div className="w-2/3">
              <TomanInput
                value={Number(minAmount) || 0}
                onChangeValue={(num) => setMinAmount(String(num))}
                allowZeroPlaceholder="حداقل مبلغ"
                className="py-2.5 rounded-xl bg-white border border-[#C99E67]/30 text-sm"
              />
            </div>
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
