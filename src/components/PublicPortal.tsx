import { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  MapPin,
  QrCode,
  Search,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import type { Clinic, MedicalOffer } from '../types/jmc';
import { formatJod, JORDAN_GOVERNORATES, MEDICAL_SPECIALTIES } from '../utils/formatters';
import type { LegalDocumentType } from './LegalModal';

interface PublicPortalProps {
  clinics: Clinic[];
  offers: MedicalOffer[];
  stats: {
    activeClinicsCount: number;
    approvedOffersCount: number;
    activeCardsCount: number;
    annualFeeJod: number;
  };
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenLegal: (doc: LegalDocumentType) => void;
}

const HERO_IMAGE = '/src/assets/images/hero_amman_clinic_1796311358175.jpg';
const DENTAL_IMAGE = '/src/assets/images/dental_medical_suite_1796311358589.jpg';

export function PublicPortal({
  clinics,
  offers,
  stats,
  onOpenAuth,
  onOpenLegal,
}: PublicPortalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState('all');
  const [selectedGov, setSelectedGov] = useState('all');

  const filteredOffers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return offers.filter((offer) => {
      if (selectedSpecialty !== 'all' && offer.specialty !== selectedSpecialty) return false;
      if (selectedGov !== 'all' && offer.governorate !== selectedGov) return false;
      if (!q) return true;
      return (
        offer.title.toLowerCase().includes(q) ||
        offer.clinicName.toLowerCase().includes(q) ||
        offer.description.toLowerCase().includes(q)
      );
    });
  }, [offers, searchQuery, selectedSpecialty, selectedGov]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            JMC الأردن
          </a>

          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="#offers"
              className="transition-colors hover:text-emerald-800 whitespace-nowrap shrink-0"
            >
              العروض المعتمدة
            </a>
            <a
              href="#clinics"
              className="transition-colors hover:text-emerald-800 whitespace-nowrap shrink-0"
            >
              العيادات المشاركة
            </a>
            <a
              href="#subscription"
              className="transition-colors hover:text-emerald-800 whitespace-nowrap shrink-0"
            >
              الاشتراك السنوي
            </a>
            <a
              href="#verification"
              className="transition-colors hover:text-emerald-800 whitespace-nowrap shrink-0"
            >
              بطاقة QR
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-900 whitespace-nowrap shrink-0"
            >
              بوابة الدخول
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split Section */}
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-semibold text-emerald-800">
                المنصة الطبية الأردنية للخصومات · اشتراك سنوي معتمد
              </p>
              <h1 className="mt-3 text-3xl font-bold leading-tight text-slate-900 text-balance sm:text-4xl lg:text-[42px]">
                رعاية طبية بخصومات حقيقية في الأردن ببطاقة رقمية واحدة
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                اشترك سنوياً بمبلغ ثابت قدره <strong className="text-slate-900">20 ديناراً أردنياً</strong> عبر التحويل البنكي، واحصل فور اعتماد الإيصال على بطاقة JMC الإلكترونية برمز QR للاستفادة الفورية في العيادات والمختبرات المعتمدة.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="rounded-lg bg-emerald-800 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-900 whitespace-nowrap shrink-0"
                >
                  اشترك الآن (20 د.أ / سنة)
                </button>
                <a
                  href="#offers"
                  className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  تصفح العروض الطبية
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-5 text-xs text-slate-500">
                <span>عروض معتمدة من الإدارة فقط</span>
                <span aria-hidden="true">·</span>
                <span>تحقق فوري عبر كاميرا العيادة</span>
                <span aria-hidden="true">·</span>
                <span>صلاحية لمدة 365 يوماً</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                <img
                  src={HERO_IMAGE}
                  alt="استقبال مركز طبي حديث في عمان ضمن شبكة JMC"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
                <div className="absolute bottom-5 right-5 left-5 flex flex-wrap items-end justify-between gap-4 text-white">
                  <div>
                    <p className="text-xs text-slate-200">بطاقة العضوية السنوية</p>
                    <p className="mt-0.5 font-display text-xl font-bold">
                      شبكة طبية تغطي المحافظات الأردنية
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/25 bg-slate-950/60 px-3.5 py-2 backdrop-blur-sm">
                    <span className="block text-[11px] text-slate-300">الرسوم السنوية</span>
                    <span className="font-mono text-base font-bold tabular-nums text-white">
                      {stats.annualFeeJod.toFixed(2)} JOD
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column Institutional KPI Strip below Hero */}
          <div className="border-t border-slate-200 bg-slate-50/70">
            <div className="mx-auto grid max-w-7xl grid-cols-2 divide-x divide-x-reverse divide-slate-200 px-4 sm:px-6 lg:grid-cols-4">
              <div className="py-5 pl-4 pr-2 sm:px-6">
                <p className="text-xs text-slate-500">الاشتراك السنوي الثابت</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                  {formatJod(stats.annualFeeJod)}
                </p>
              </div>
              <div className="py-5 pl-4 pr-4 sm:px-6">
                <p className="text-xs text-slate-500">عيادات ومختبرات معتمدة</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
                  {stats.activeClinicsCount}
                </p>
              </div>
              <div className="py-5 pl-4 pr-2 sm:px-6">
                <p className="text-xs text-slate-500">عروض خصم منشورة</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
                  {stats.approvedOffersCount}
                </p>
              </div>
              <div className="py-5 pl-2 pr-4 sm:px-6">
                <p className="text-xs text-slate-500">بطاقات QR فعالة</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
                  {stats.activeCardsCount}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Mechanism Steps Section */}
        <section id="subscription" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold text-slate-900">آلية الاشتراك والاستفادة من الخصومات</h2>
            <p className="mt-2 text-sm text-slate-600">
              أربع خطوات واضحة تضمن التحقق المالي السليم وحماية المواطن والعيادة.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                num: '01',
                title: 'تسجيل حساب المواطن',
                desc: 'أنشئ حسابك بالاسم الكامل والرقم الوطني لتوثيق البطاقة باسمك.',
                icon: CreditCard,
              },
              {
                num: '02',
                title: 'تحويل 20 د.أ ورفع الإيصال',
                desc: 'حوّل رسم الاشتراك السنوي عبر البنك أو CliQ وأرفق صورة الإيصال.',
                icon: CheckCircle2,
              },
              {
                num: '03',
                title: 'اعتماد الإدارة وإصدار QR',
                desc: 'تراجع الإدارة الإيصال وتصدر بطاقتك الإلكترونية صالحة لمدة عام.',
                icon: QrCode,
              },
              {
                num: '04',
                title: 'مسح البطاقة في العيادة',
                desc: 'تمسح العيادة رمز QR بالكاميرا وتطبق الخصم المعتمد فوراً.',
                icon: ShieldCheck,
              },
            ].map((step) => (
              <div
                key={step.num}
                className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-emerald-800">
                    {step.num}
                  </span>
                  <step.icon className="h-5 w-5 text-slate-400" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Approved Medical Offers Directory */}
        <section id="offers" className="border-t border-slate-200 bg-white py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">
                  العروض والخصومات الطبية المعتمدة
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  جميع العروض الظاهرة هنا تمت مراجعتها والموافقة عليها من إدارة منصة JMC.
                </p>
              </div>
              <p className="text-xs font-medium text-slate-500 tabular-nums">
                عرض {filteredOffers.length} من أصل {offers.length} عرض منشور
              </p>
            </div>

            {/* Filter Bar */}
            <div className="mt-6 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-12">
              <div className="relative md:col-span-5">
                <label htmlFor="public-offer-search" className="sr-only">
                  ابحث عن عرض أو عيادة
                </label>
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="public-offer-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث باسم الخدمة أو العيادة..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-3 pr-9 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div className="md:col-span-4">
                <label htmlFor="public-specialty-filter" className="sr-only">
                  التخصص الطبي
                </label>
                <select
                  id="public-specialty-filter"
                  value={selectedSpecialty}
                  onChange={(e) => setSelectedSpecialty(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-700 focus:outline-none"
                >
                  <option value="all">جميع التخصصات الطبية</option>
                  {MEDICAL_SPECIALTIES.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label htmlFor="public-gov-filter" className="sr-only">
                  المحافظة
                </label>
                <select
                  id="public-gov-filter"
                  value={selectedGov}
                  onChange={(e) => setSelectedGov(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-700 focus:outline-none"
                >
                  <option value="all">كل المحافظات</option>
                  {JORDAN_GOVERNORATES.map((gov) => (
                    <option key={gov} value={gov}>
                      {gov}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredOffers.length === 0 ? (
              <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  لا توجد عروض مطابقة لخيارات البحث الحالية.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedSpecialty('all');
                    setSelectedGov('all');
                  }}
                  className="mt-3 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  إعادة ضبط الفلاتر
                </button>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {filteredOffers.map((offer) => (
                  <article
                    key={offer.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate">{offer.specialty}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">{offer.governorate}</span>
                      </div>
                      <h3 className="mt-2.5 text-base font-bold leading-snug text-slate-900">
                        {offer.title}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-emerald-800">
                        {offer.clinicName}
                      </p>
                      <p className="mt-3 text-sm leading-relaxed text-slate-600">
                        {offer.description}
                      </p>
                    </div>

                    <div className="mt-5 flex items-end justify-between border-t border-slate-100 pt-4">
                      <div>
                        <span className="block text-[11px] text-slate-400">بعد الخصم لحاملي البطاقة</span>
                        <div className="mt-0.5 flex items-baseline gap-2.5">
                          <span className="text-lg font-bold tabular-nums text-emerald-800">
                            {formatJod(offer.discountedPriceJod)}
                          </span>
                          <span className="text-xs tabular-nums text-slate-400 line-through">
                            {formatJod(offer.originalPriceJod)}
                          </span>
                        </div>
                      </div>
                      <span className="text-sm font-bold tabular-nums text-emerald-800">
                        خصم {offer.discountPercent}%
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Participating Clinics & QR Verification Spotlight */}
        <section id="clinics" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <img
                  src={DENTAL_IMAGE}
                  alt="غرفة فحص أسنان مجهزة في إحدى عيادات شبكة JMC"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>

            <div className="flex flex-col justify-between lg:col-span-7">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">
                  العيادات والمراكز الطبية المشاركة
                </h2>
                <p className="mt-2 text-sm text-slate-600">
                  شبكة منتقاة من المراكز المرخصة التي تستخدم نظام JMC للتحقق الإلكتروني من بطاقات المواطنين.
                </p>

                <div className="mt-6 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                  {clinics.map((clinic) => (
                    <div
                      key={clinic.id}
                      className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <Building2 className="h-4 w-4 text-emerald-800 shrink-0" />
                          <h3 className="text-sm font-bold text-slate-900">{clinic.name}</h3>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Stethoscope className="h-3.5 w-3.5" />
                            {clinic.specialty}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {clinic.governorate} — {clinic.address}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0" dir="ltr">
                        {clinic.phone}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div
                id="verification"
                className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5"
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    هل أنت عيادة أو مركز طبي وتود الانضمام؟
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    قدّم طلب اعتماد عيادتك وأضف عروضك الطبية مع التحقق المباشر عبر كاميرا QR.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="rounded-lg border border-emerald-800 px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 whitespace-nowrap shrink-0"
                >
                  تسجيل عيادة أو مواطن
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} JMC – المنصة الطبية الأردنية للخصومات. جميع الحقوق محفوظة.</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="font-medium text-slate-700 hover:text-emerald-800 hover:underline"
            >
              الشروط والأحكام
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="font-medium text-slate-700 hover:text-emerald-800 hover:underline"
            >
              سياسة الخصوصية
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
