import { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ClipboardList,
  LogOut,
  Plus,
  QrCode,
  Tag,
  X,
  XCircle,
} from 'lucide-react';
import { calculateDiscountedPrice } from '../domain/jmcRules';
import { jmcApi, type AdminStateResponse, type VerifyQrResponse } from '../services/api';
import {
  formatArabicDate,
  formatArabicDateTime,
  formatJod,
  MEDICAL_SPECIALTIES,
} from '../utils/formatters';
import type { LegalDocumentType } from './LegalModal';
import { LiveQrScanner } from './LiveQrScanner';

type ClinicTab = 'scanner' | 'offers' | 'redemptions' | 'notifications';

interface ClinicPortalProps {
  state: AdminStateResponse;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
  onOpenLegal: (doc: LegalDocumentType) => void;
}

export function ClinicPortal({
  state,
  onRefresh,
  onLogout,
  onOpenLegal,
}: ClinicPortalProps) {
  const clinic = state.clinics[0];
  const [activeTab, setActiveTab] = useState<ClinicTab>('scanner');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // QR Verification
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyQrResponse | null>(null);
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const [customAmountJod, setCustomAmountJod] = useState('');
  const [loggingRedemption, setLoggingRedemption] = useState(false);

  // Create offer
  const [offerForm, setOfferForm] = useState({
    title: '',
    specialty: clinic?.specialty || MEDICAL_SPECIALTIES[0],
    description: '',
    discountPercent: 25,
    originalPriceJod: 40,
  });
  const [submittingOffer, setSubmittingOffer] = useState(false);

  const approvedOffers = useMemo(
    () => state.offers.filter((o) => o.status === 'approved'),
    [state.offers]
  );

  const unreadCount = useMemo(
    () => state.notifications.filter((n) => !n.isRead).length,
    [state.notifications]
  );

  const handleVerifyQr = async (code: string) => {
    setVerifying(true);
    setFeedback(null);
    try {
      const res = await jmcApi.verifyQr(code);
      setVerifyResult(res);
      const firstOffer = res.eligibleOffers?.[0] || approvedOffers[0];
      if (firstOffer) {
        setSelectedOfferId(firstOffer.id);
        setCustomAmountJod(String(firstOffer.originalPriceJod));
      }
    } catch (err) {
      setVerifyResult({
        valid: false,
        reason: err instanceof Error ? err.message : 'تعذر التحقق من البطاقة',
      });
    } finally {
      setVerifying(false);
    }
  };

  const selectedOffer = approvedOffers.find((o) => o.id === selectedOfferId);
  const previewDiscount = useMemo(() => {
    if (!selectedOffer) return null;
    const price = Number(customAmountJod) || selectedOffer.originalPriceJod;
    if (price <= 0) return null;
    return calculateDiscountedPrice(price, selectedOffer.discountPercent);
  }, [selectedOffer, customAmountJod]);

  const handleRecordRedemption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyResult?.card || !selectedOffer) return;
    setLoggingRedemption(true);
    try {
      const amount = Number(customAmountJod) || selectedOffer.originalPriceJod;
      const saved = await jmcApi.recordRedemption({
        cardId: verifyResult.card.id,
        offerId: selectedOffer.id,
        originalAmountJod: amount,
      });
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: `تم تسجيل الخصم لـ ${saved.citizenName} بنجاح (المبلغ بعد الخصم: ${formatJod(
          saved.finalAmountJod
        )}).`,
      });
      setVerifyResult(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تسجيل الخصم',
      });
    } finally {
      setLoggingRedemption(false);
    }
  };

  const handleSubmitOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingOffer(true);
    setFeedback(null);
    try {
      await jmcApi.createOffer({
        clinicId: clinic?.id,
        ...offerForm,
      });
      setOfferForm({
        title: '',
        specialty: clinic?.specialty || MEDICAL_SPECIALTIES[0],
        description: '',
        discountPercent: 25,
        originalPriceJod: 40,
      });
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: 'تم إرسال العرض الطبي بنجاح — سيظهر للمواطنين فور موافقة الإدارة عليه.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر إرسال العرض',
      });
    } finally {
      setSubmittingOffer(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <span className="font-display text-base font-bold text-slate-900 whitespace-nowrap">
              بوابة العيادة — {clinic?.name || state.user.fullName}
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-5 text-xs font-semibold">
            {(
              [
                ['scanner', 'ماسح QR والتحقق'],
                ['offers', 'العروض الطبية'],
                ['redemptions', 'سجل الخصومات'],
                ['notifications', `الإشعارات (${unreadCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === key
                    ? 'border-b-2 border-emerald-800 text-emerald-800'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            خروج
          </button>
        </div>

        {/* Mobile Tab Strip */}
        <div className="flex gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2 md:hidden">
          {(
            [
              ['scanner', 'ماسح QR', QrCode],
              ['offers', 'العروض', Tag],
              ['redemptions', 'السجل', ClipboardList],
              ['notifications', `إشعارات (${unreadCount})`, Bell],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                activeTab === key ? 'bg-emerald-800 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {clinic && clinic.status !== 'active' && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
            حالة العيادة الحالية: <strong>{clinic.status === 'pending' ? 'بانتظار اعتماد الإدارة' : 'موقوفة'}</strong>. لن تتمكن العيادة من نشر عروض جديدة حتى التفعيل الإداري.
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="إغلاق التنبيه"
              className="opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {activeTab === 'scanner' && (
          <div className="space-y-6">
            <LiveQrScanner onVerifyCode={handleVerifyQr} loading={verifying} />

            {verifyResult && (
              <div
                className={`rounded-xl border p-6 ${
                  verifyResult.valid
                    ? 'border-emerald-200 bg-white'
                    : 'border-rose-200 bg-rose-50'
                }`}
              >
                <div className="flex items-start gap-3">
                  {verifyResult.valid ? (
                    <CheckCircle2 className="mt-0.5 h-6 w-6 text-emerald-700 shrink-0" />
                  ) : (
                    <XCircle className="mt-0.5 h-6 w-6 text-rose-700 shrink-0" />
                  )}
                  <div className="flex-1">
                    <h3
                      className={`text-base font-bold ${
                        verifyResult.valid ? 'text-emerald-900' : 'text-rose-900'
                      }`}
                    >
                      {verifyResult.valid ? 'بطاقة فعالة ومعتمدة' : 'تعذر اعتماد البطاقة'}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">{verifyResult.reason}</p>

                    {verifyResult.card && (
                      <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-4">
                        <div>
                          <span className="text-slate-500">حامل البطاقة</span>
                          <p className="mt-0.5 font-bold text-slate-900">
                            {verifyResult.card.citizenName}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">رقم البطاقة</span>
                          <p className="mt-0.5 font-mono font-bold text-slate-900">
                            {verifyResult.card.cardNumber}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">المحافظة</span>
                          <p className="mt-0.5 font-semibold text-slate-900">
                            {verifyResult.card.governorate}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">تاريخ الانتهاء</span>
                          <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
                            {formatArabicDate(verifyResult.card.expiresAt)}
                          </p>
                        </div>
                      </div>
                    )}

                    {verifyResult.valid && verifyResult.card && approvedOffers.length > 0 && (
                      <form
                        onSubmit={handleRecordRedemption}
                        className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-12"
                      >
                        <div className="sm:col-span-5">
                          <label htmlFor="clinic-redeem-offer" className="block text-xs font-semibold text-slate-700">
                            اختر العرض الطبي المطبق
                          </label>
                          <select
                            id="clinic-redeem-offer"
                            value={selectedOfferId}
                            onChange={(e) => {
                              setSelectedOfferId(e.target.value);
                              const found = approvedOffers.find((o) => o.id === e.target.value);
                              if (found) setCustomAmountJod(String(found.originalPriceJod));
                            }}
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                          >
                            {approvedOffers.map((off) => (
                              <option key={off.id} value={off.id}>
                                {off.title} (خصم {off.discountPercent}%)
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label htmlFor="clinic-redeem-amount" className="block text-xs font-semibold text-slate-700">
                            المبلغ قبل الخصم (د.أ)
                          </label>
                          <input
                            id="clinic-redeem-amount"
                            type="number"
                            step="0.5"
                            min="1"
                            dir="ltr"
                            value={customAmountJod}
                            onChange={(e) => setCustomAmountJod(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs"
                          />
                        </div>

                        <div className="flex flex-col justify-end sm:col-span-4">
                          {previewDiscount && (
                            <p className="mb-1.5 text-[11px] font-semibold text-emerald-800 tabular-nums">
                              المطلوب دفعه: {formatJod(previewDiscount.finalPrice)} (توفير{' '}
                              {formatJod(previewDiscount.savedAmount)})
                            </p>
                          )}
                          <button
                            type="submit"
                            disabled={loggingRedemption}
                            className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                          >
                            {loggingRedemption ? 'جاري التسجيل...' : 'تأكيد وتسجيل الخصم'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'offers' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Plus className="h-4 w-4 text-emerald-800" />
                تقديم عرض طبي جديد للاعتماد
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                يخضع العرض لمراجعة الإدارة قبل نشره للمواطنين في الدليل العام.
              </p>

              <form onSubmit={handleSubmitOffer} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="cl-off-title" className="block text-xs font-semibold text-slate-700">
                    عنوان الخدمة / العرض
                  </label>
                  <input
                    id="cl-off-title"
                    required
                    value={offerForm.title}
                    onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value })}
                    placeholder="مثال: جلسة تبييض أسنان بالليزر"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="cl-off-spec" className="block text-xs font-semibold text-slate-700">
                    التخصص الطبي
                  </label>
                  <select
                    id="cl-off-spec"
                    value={offerForm.specialty}
                    onChange={(e) => setOfferForm({ ...offerForm, specialty: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  >
                    {MEDICAL_SPECIALTIES.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cl-off-price" className="block text-xs font-semibold text-slate-700">
                      السعر الأصلي (د.أ)
                    </label>
                    <input
                      id="cl-off-price"
                      type="number"
                      min="1"
                      step="0.5"
                      dir="ltr"
                      required
                      value={offerForm.originalPriceJod}
                      onChange={(e) =>
                        setOfferForm({ ...offerForm, originalPriceJod: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="cl-off-disc" className="block text-xs font-semibold text-slate-700">
                      نسبة الخصم (%)
                    </label>
                    <input
                      id="cl-off-disc"
                      type="number"
                      min="5"
                      max="85"
                      dir="ltr"
                      required
                      value={offerForm.discountPercent}
                      onChange={(e) =>
                        setOfferForm({ ...offerForm, discountPercent: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="cl-off-desc" className="block text-xs font-semibold text-slate-700">
                    تفاصيل العرض وشروطه
                  </label>
                  <textarea
                    id="cl-off-desc"
                    rows={3}
                    required
                    value={offerForm.description}
                    onChange={(e) => setOfferForm({ ...offerForm, description: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingOffer}
                  className="w-full rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  {submittingOffer ? 'جاري الإرسال...' : 'إرسال العرض لموافقة الإدارة'}
                </button>
              </form>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
              <h2 className="text-sm font-bold text-slate-900">عروض العيادة المسجلة</h2>
              <div className="mt-4 divide-y divide-slate-100">
                {state.offers.map((offer) => (
                  <div key={offer.id} className="py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{offer.title}</h3>
                      <span
                        className={`text-xs font-semibold ${
                          offer.status === 'approved'
                            ? 'text-emerald-800'
                            : offer.status === 'pending'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {offer.status === 'approved'
                          ? 'معتمد ومنشور'
                          : offer.status === 'pending'
                          ? 'بانتظار موافقة الإدارة'
                          : `مرفوض (${offer.rejectionReason || ''})`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{offer.description}</p>
                    <p className="mt-2 font-mono text-xs tabular-nums text-slate-700">
                      السعر بعد الخصم: {formatJod(offer.discountedPriceJod)} (خصم{' '}
                      {offer.discountPercent}% من {formatJod(offer.originalPriceJod)})
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'redemptions' && (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold text-slate-900">سجل استخدام البطاقات بالعيادة</h2>
            <table className="mt-4 w-full text-right text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">المواطن</th>
                  <th className="px-3 py-2.5 font-semibold">رقم البطاقة</th>
                  <th className="px-3 py-2.5 font-semibold">الخدمة الطبية</th>
                  <th className="px-3 py-2.5 font-semibold">قبل الخصم</th>
                  <th className="px-3 py-2.5 font-semibold">بعد الخصم</th>
                  <th className="px-3 py-2.5 font-semibold">التاريخ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.redemptions.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">{r.citizenName}</td>
                    <td className="px-3 py-2.5 font-mono text-slate-700">{r.cardNumber}</td>
                    <td className="px-3 py-2.5 text-slate-700">{r.offerTitle}</td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-slate-500">
                      {formatJod(r.originalAmountJod)}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-bold tabular-nums text-emerald-800">
                      {formatJod(r.finalAmountJod)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-slate-500">
                      {formatArabicDateTime(r.redeemedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'notifications' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-bold text-slate-900">إشعارات العيادة</h2>
              <button
                type="button"
                onClick={async () => {
                  await jmcApi.markNotificationsRead();
                  await onRefresh();
                }}
                className="text-xs font-semibold text-emerald-800 hover:underline"
              >
                تحديد الكل كمقروء
              </button>
            </div>
            <div className="mt-3 divide-y divide-slate-100">
              {state.notifications.map((n) => (
                <div key={n.id} className="py-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-900">{n.title}</p>
                    <span className="font-mono text-[11px] text-slate-400">
                      {formatArabicDateTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <footer className="mt-8 border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        <button
          type="button"
          onClick={() => onOpenLegal('terms')}
          className="hover:text-emerald-800 hover:underline"
        >
          الشروط والأحكام
        </button>
        <span className="mx-3">·</span>
        <button
          type="button"
          onClick={() => onOpenLegal('privacy')}
          className="hover:text-emerald-800 hover:underline"
        >
          سياسة الخصوصية
        </button>
      </footer>
    </div>
  );
}
