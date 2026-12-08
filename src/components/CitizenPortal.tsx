import { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Copy,
  CreditCard,
  History,
  LogOut,
  Printer,
  Stethoscope,
  Upload,
  X,
} from 'lucide-react';
import {
  ANNUAL_SUBSCRIPTION_JOD,
  isCardActive,
  PLATFORM_BANK_DETAILS,
} from '../domain/jmcRules';
import { jmcApi, type AdminStateResponse } from '../services/api';
import {
  formatArabicDate,
  formatArabicDateTime,
  formatJod,
  maskNationalId,
} from '../utils/formatters';
import type { LegalDocumentType } from './LegalModal';
import { QrCodeImage } from './QrCodeImage';

type CitizenTab = 'card' | 'subscription' | 'offers' | 'history';

interface CitizenPortalProps {
  state: AdminStateResponse;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
  onOpenLegal: (doc: LegalDocumentType) => void;
}

function generateSampleTransferReceiptDataUrl(citizenName: string, refCode: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 380;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 560, 380);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, 540, 360);

  ctx.fillStyle = '#065f46';
  ctx.fillRect(24, 24, 512, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('إيصال تحويل بنكي — منصة JMC الطبية', 515, 58);

  ctx.fillStyle = '#1e293b';
  ctx.font = '15px sans-serif';
  ctx.fillText(`المرجع: ${refCode}`, 515, 118);
  ctx.fillText(`اسم المحول: ${citizenName}`, 515, 152);
  ctx.fillText(`المستفيد: ${PLATFORM_BANK_DETAILS.cliqAlias}`, 515, 186);
  ctx.fillText(`التاريخ: ${new Date().toISOString().slice(0, 10)}`, 515, 220);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`المبلغ: ${ANNUAL_SUBSCRIPTION_JOD.toFixed(2)} دينار أردني`, 515, 276);

  ctx.strokeStyle = '#059669';
  ctx.strokeRect(36, 250, 150, 44);
  ctx.fillStyle = '#065f46';
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('حوالة مؤكدة', 111, 277);

  return canvas.toDataURL('image/png');
}

export function CitizenPortal({
  state,
  onRefresh,
  onLogout,
  onOpenLegal,
}: CitizenPortalProps) {
  const activeCard = state.cards.find((c) => isCardActive(c)) || state.cards[0];
  const latestSub = state.subscriptions[0];

  const [activeTab, setActiveTab] = useState<CitizenTab>(activeCard ? 'card' : 'subscription');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedIban, setCopiedIban] = useState(false);

  // Bank transfer form
  const [bankName, setBankName] = useState('البنك العربي الأردني');
  const [transferReference, setTransferReference] = useState('');
  const [senderName, setSenderName] = useState(state.user.fullName);
  const [transferDate, setTransferDate] = useState(new Date().toISOString().slice(0, 10));
  const [receiptImageUrl, setReceiptImageUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Offers search
  const [offerSearch, setOfferSearch] = useState('');

  const unreadCount = useMemo(
    () => state.notifications.filter((n) => !n.isRead).length,
    [state.notifications]
  );

  const totalSavedJod = useMemo(
    () => state.redemptions.reduce((acc, r) => acc + r.savedAmountJod, 0),
    [state.redemptions]
  );

  const filteredOffers = useMemo(() => {
    const q = offerSearch.trim().toLowerCase();
    if (!q) return state.offers;
    return state.offers.filter(
      (o) =>
        o.title.toLowerCase().includes(q) ||
        o.clinicName.toLowerCase().includes(q) ||
        o.specialty.toLowerCase().includes(q)
    );
  }, [state.offers, offerSearch]);

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setReceiptImageUrl(String(reader.result));
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateSampleReceipt = () => {
    const ref = transferReference.trim() || `CLIQ-${Math.floor(100000 + Math.random() * 899999)}`;
    setTransferReference(ref);
    setReceiptImageUrl(generateSampleTransferReceiptDataUrl(senderName || state.user.fullName, ref));
  };

  const handleSubmitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await jmcApi.submitSubscription({
        bankName,
        transferReference,
        senderName,
        transferDate,
        receiptImageUrl,
        notes,
      });
      setTransferReference('');
      setReceiptImageUrl('');
      setNotes('');
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: 'تم استلام إيصال التحويل البنكي بنجاح، وهو الآن قيد المراجعة من إدارة JMC.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر إرسال الإيصال',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const copyIban = () => {
    void navigator.clipboard?.writeText(PLATFORM_BANK_DETAILS.iban);
    setCopiedIban(true);
    setTimeout(() => setCopiedIban(false), 2000);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3.5 sm:px-6">
          <span className="truncate font-display text-base font-bold text-slate-900">
            JMC — حساب {state.user.fullName}
          </span>

          <nav className="hidden md:flex items-center gap-5 text-xs font-semibold">
            {(
              [
                ['card', 'بطاقتي الإلكترونية'],
                ['subscription', 'الاشتراك والتحويل البنكي'],
                ['offers', 'العروض المعتمدة'],
                ['history', `الاستخدام والإشعارات (${unreadCount})`],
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

        <div className="flex gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2 md:hidden">
          {(
            [
              ['card', 'البطاقة', CreditCard],
              ['subscription', 'التحويل البنكي', Upload],
              ['offers', 'العروض', Stethoscope],
              ['history', `السجل (${unreadCount})`, History],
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
        {feedback && (
          <div
            role="status"
            className={`no-print flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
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

        {/* TAB 1: ELECTRONIC QR CARD */}
        {activeTab === 'card' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              {activeCard ? (
                <div className="print-only-card overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <div className="flex items-center justify-between bg-emerald-900 px-6 py-4 text-white">
                    <div>
                      <p className="font-display text-lg font-bold">بطاقة JMC الطبية الإلكترونية</p>
                      <p className="text-xs text-emerald-100">
                        المنصة الطبية الأردنية للخصومات المعتمدة
                      </p>
                    </div>
                    <span className="text-xs font-semibold">
                      {isCardActive(activeCard) ? 'فعالة' : 'موقوفة'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 items-center gap-6 p-6 sm:grid-cols-12">
                    <div className="flex flex-col items-center sm:col-span-5">
                      <QrCodeImage value={activeCard.qrPayload} size={180} />
                      <p className="mt-2 font-mono text-xs font-bold text-slate-700" dir="ltr">
                        {activeCard.cardNumber}
                      </p>
                    </div>

                    <div className="space-y-3 text-xs sm:col-span-7">
                      <div>
                        <span className="text-slate-500">اسم المشترك</span>
                        <p className="mt-0.5 text-base font-bold text-slate-900">
                          {activeCard.citizenName}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <span className="text-slate-500">الرقم الوطني</span>
                          <p className="mt-0.5 font-mono font-semibold text-slate-800" dir="ltr">
                            {maskNationalId(activeCard.nationalId)}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">المحافظة</span>
                          <p className="mt-0.5 font-semibold text-slate-800">
                            {activeCard.governorate}
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                        <div>
                          <span className="text-slate-500">تاريخ الإصدار</span>
                          <p className="mt-0.5 font-semibold tabular-nums text-slate-800">
                            {formatArabicDate(activeCard.issuedAt)}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">صالحة حتى</span>
                          <p className="mt-0.5 font-bold tabular-nums text-emerald-800">
                            {formatArabicDate(activeCard.expiresAt)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
                  <CreditCard className="mx-auto h-10 w-10 text-slate-400" />
                  <h2 className="mt-4 text-base font-bold text-slate-900">
                    لا توجد بطاقة إلكترونية مفعلة بعد
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    {latestSub?.status === 'pending'
                      ? `إيصالك البنكي (${latestSub.transferReference}) قيد المراجعة حالياً من الإدارة وسيتم إصدار بطاقتك فور الاعتماد.`
                      : 'قم بتحويل رسم الاشتراك السنوي (20 د.أ) ورفع صورة الإيصال ليتم تفعيل بطاقتك وإصدار رمز QR.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('subscription')}
                    className="mt-5 rounded-lg bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900"
                  >
                    الذهاب إلى التحويل البنكي ورفع الإيصال
                  </button>
                </div>
              )}
            </div>

            <div className="no-print space-y-4 lg:col-span-5">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-sm font-bold text-slate-900">ملخص التوفير والاشتراك</h2>
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <span className="text-[11px] text-slate-500">الرسوم السنوية</span>
                    <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
                      {formatJod(ANNUAL_SUBSCRIPTION_JOD)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-emerald-50 p-3">
                    <span className="text-[11px] text-emerald-800">إجمالي ما وفرته</span>
                    <p className="mt-1 text-lg font-bold tabular-nums text-emerald-800">
                      {formatJod(totalSavedJod)}
                    </p>
                  </div>
                </div>
                {activeCard && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Printer className="h-4 w-4" />
                    طباعة البطاقة الإلكترونية
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Bell className="h-4 w-4 text-emerald-800" />
                  آخر التنبيهات
                </h3>
                <div className="mt-3 divide-y divide-slate-100">
                  {state.notifications.slice(0, 3).map((n) => (
                    <div key={n.id} className="py-2.5 text-xs">
                      <p className="font-semibold text-slate-900">{n.title}</p>
                      <p className="mt-0.5 text-slate-600">{n.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SUBSCRIPTION & BANK TRANSFER UPLOAD */}
        {activeTab === 'subscription' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
              <h2 className="text-sm font-bold text-slate-900">
                بيانات التحويل البنكي للاشتراك السنوي
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                يرجى تحويل مبلغ <strong className="text-slate-900">20.00 دينار أردني</strong>{' '}
                بالضبط إلى الحساب التالي ثم رفع صورة الإيصال:
              </p>

              <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <div>
                  <span className="text-slate-500">البنك المعتمد</span>
                  <p className="font-bold text-slate-900">{PLATFORM_BANK_DETAILS.bankName}</p>
                </div>
                <div>
                  <span className="text-slate-500">اسم الحساب المستفيد</span>
                  <p className="font-semibold text-slate-900">{PLATFORM_BANK_DETAILS.accountHolder}</p>
                </div>
                <div>
                  <span className="text-slate-500">رقم الآيبان (IBAN)</span>
                  <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <span className="font-mono text-[11px] font-bold text-slate-900 truncate" dir="ltr">
                      {PLATFORM_BANK_DETAILS.iban}
                    </span>
                    <button
                      type="button"
                      onClick={copyIban}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 shrink-0"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {copiedIban ? 'تم النسخ' : 'نسخ'}
                    </button>
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">اسم حساب CliQ الفوري</span>
                  <p className="font-mono text-sm font-bold text-emerald-800">
                    {PLATFORM_BANK_DETAILS.cliqAlias}
                  </p>
                </div>
              </div>

              {state.subscriptions.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-xs font-bold text-slate-900">سجل طلبات الاشتراك السابقة</h3>
                  <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {state.subscriptions.map((s) => (
                      <div key={s.id} className="p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-slate-900">
                            {s.transferReference}
                          </span>
                          <span
                            className={`font-semibold ${
                              s.status === 'approved'
                                ? 'text-emerald-800'
                                : s.status === 'pending'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                            }`}
                          >
                            {s.status === 'approved'
                              ? 'معتمد'
                              : s.status === 'pending'
                              ? 'قيد المراجعة'
                              : 'مرفوض'}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {s.bankName} · {formatJod(s.amountJod)} · {s.transferDate}
                        </p>
                        {s.rejectionReason && (
                          <p className="mt-1 text-[11px] text-rose-700">
                            سبب الرفض: {s.rejectionReason}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
              <h2 className="text-sm font-bold text-slate-900">رفع إيصال التحويل البنكي</h2>
              <p className="mt-1 text-xs text-slate-500">
                تتم مراجعة الإيصال يدوياً من الإدارة وتفعيل بطاقة QR خلال ساعات العمل.
              </p>

              <form onSubmit={handleSubmitTransfer} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="sub-bank" className="block text-xs font-semibold text-slate-700">
                      البنك المحوّل منه / الطريقة
                    </label>
                    <select
                      id="sub-bank"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <option value="البنك العربي الأردني">البنك العربي الأردني</option>
                      <option value="بنك الإسكان للتجارة والتمويل">بنك الإسكان للتجارة والتمويل</option>
                      <option value="بنك الاتحاد (CliQ)">بنك الاتحاد (CliQ)</option>
                      <option value="البنك الإسلامي الأردني">البنك الإسلامي الأردني</option>
                      <option value="البنك الأردني الكويتي">البنك الأردني الكويتي</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="sub-ref" className="block text-xs font-semibold text-slate-700">
                      رقم مرجع الحوالة
                    </label>
                    <input
                      id="sub-ref"
                      required
                      dir="ltr"
                      value={transferReference}
                      onChange={(e) => setTransferReference(e.target.value)}
                      placeholder="ARAB-2026-10293"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="sub-sender" className="block text-xs font-semibold text-slate-700">
                      اسم صاحب الحساب المحوّل
                    </label>
                    <input
                      id="sub-sender"
                      required
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="sub-date" className="block text-xs font-semibold text-slate-700">
                      تاريخ الحوالة
                    </label>
                    <input
                      id="sub-date"
                      type="date"
                      dir="ltr"
                      required
                      value={transferDate}
                      onChange={(e) => setTransferDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700">
                    صورة إيصال التحويل البنكي
                  </span>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100">
                      <Upload className="h-4 w-4" />
                      اختيار صورة الإيصال
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => handleFileChange(e.target.files?.[0])}
                      />
                    </label>

                    <button
                      type="button"
                      onClick={handleGenerateSampleReceipt}
                      className="rounded-lg border border-emerald-700/30 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      توليد صورة إيصال تجريبية (20 د.أ)
                    </button>
                  </div>

                  {receiptImageUrl && (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center justify-between text-xs text-emerald-800 mb-2">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <CheckCircle2 className="h-4 w-4" />
                          تم إرفاق صورة الإيصال بنجاح
                        </span>
                        <button
                          type="button"
                          onClick={() => setReceiptImageUrl('')}
                          className="text-rose-700 hover:underline"
                        >
                          إزالة
                        </button>
                      </div>
                      <img
                        src={receiptImageUrl}
                        alt="معاينة إيصال التحويل المرفق"
                        referrerPolicy="no-referrer"
                        className="max-h-52 rounded-lg border border-slate-200 object-contain"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="sub-notes" className="block text-xs font-semibold text-slate-700">
                    ملاحظات إضافية (اختياري)
                  </label>
                  <input
                    id="sub-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="مثال: تحويل عبر تطبيق البنك العربي"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-emerald-800 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  {submitting ? 'جاري إرسال الإيصال...' : 'إرسال الإيصال للمراجعة والاعتماد'}
                </button>
              </form>
            </section>
          </div>
        )}

        {/* TAB 3: APPROVED OFFERS */}
        {activeTab === 'offers' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">العروض الطبية المعتمدة</h2>
                <p className="text-xs text-slate-500">
                  أبرز بطاقة QR الخاصة بك في أي من العيادات التالية للحصول على الخصم الفوري.
                </p>
              </div>
              <input
                type="text"
                aria-label="بحث في العروض"
                value={offerSearch}
                onChange={(e) => setOfferSearch(e.target.value)}
                placeholder="ابحث عن خدمة أو عيادة..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:w-72"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredOffers.map((offer) => (
                <article
                  key={offer.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div>
                    <p className="text-xs text-slate-500">
                      {offer.specialty} · {offer.governorate}
                    </p>
                    <h3 className="mt-2 text-sm font-bold text-slate-900">{offer.title}</h3>
                    <p className="mt-1 text-xs font-medium text-emerald-800">{offer.clinicName}</p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      {offer.description}
                    </p>
                  </div>
                  <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3">
                    <div>
                      <span className="font-mono text-base font-bold tabular-nums text-emerald-800">
                        {formatJod(offer.discountedPriceJod)}
                      </span>
                      <span className="mr-2 font-mono text-xs tabular-nums text-slate-400 line-through">
                        {formatJod(offer.originalPriceJod)}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-800">
                      خصم {offer.discountPercent}%
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: USAGE HISTORY & NOTIFICATIONS */}
        {activeTab === 'history' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
              <h2 className="text-sm font-bold text-slate-900">سجل استخدام البطاقة والوفورات</h2>
              {state.redemptions.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  لم تستخدم البطاقة في العيادات بعد.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100">
                  {state.redemptions.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                      <div>
                        <p className="font-bold text-slate-900">{r.offerTitle}</p>
                        <p className="mt-0.5 text-slate-500">
                          {r.clinicName} · {formatArabicDateTime(r.redeemedAt)}
                        </p>
                      </div>
                      <div className="text-left">
                        <p className="font-mono font-bold tabular-nums text-emerald-800">
                          دفعت {formatJod(r.finalAmountJod)}
                        </p>
                        <p className="font-mono text-[11px] tabular-nums text-slate-500">
                          وفرت {formatJod(r.savedAmountJod)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-bold text-slate-900">إشعاراتي</h2>
                <button
                  type="button"
                  onClick={async () => {
                    await jmcApi.markNotificationsRead();
                    await onRefresh();
                  }}
                  className="text-xs font-semibold text-emerald-800 hover:underline"
                >
                  تحديد كمقروء
                </button>
              </div>
              <div className="mt-3 divide-y divide-slate-100">
                {state.notifications.map((n) => (
                  <div key={n.id} className="py-3 text-xs">
                    <p className="font-bold text-slate-900">{n.title}</p>
                    <p className="mt-1 text-slate-600">{n.message}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      {formatArabicDateTime(n.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>

      <footer className="no-print mt-8 border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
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
