import type {
  Clinic,
  DiscountRedemption,
  ElectronicCard,
  MedicalOffer,
  SubscriptionPayment,
} from '../types/jmc';

export const ANNUAL_SUBSCRIPTION_JOD = 20;
export const CARD_VALIDITY_DAYS = 365;
export const PLATFORM_BANK_DETAILS = {
  bankName: 'البنك العربي الأردني (Arab Bank)',
  accountHolder: 'شركة المنصة الطبية الأردنية للخصومات - JMC',
  iban: 'JO94ARAB1000000000145892001500',
  cliqAlias: 'JMCMEDICAL',
  annualFeeJod: ANNUAL_SUBSCRIPTION_JOD,
};

export function calculateSubscriptionExpiry(approvedAtIso: string): string {
  const start = new Date(approvedAtIso);
  if (Number.isNaN(start.getTime())) {
    throw new Error('تاريخ التفعيل غير صالح');
  }
  const expiry = new Date(start.getTime());
  expiry.setUTCDate(expiry.getUTCDate() + CARD_VALIDITY_DAYS);
  return expiry.toISOString();
}

export function isCardActive(
  card: Pick<ElectronicCard, 'status' | 'expiresAt'>,
  now: Date = new Date()
): boolean {
  if (card.status !== 'active') return false;
  const expiry = new Date(card.expiresAt);
  if (Number.isNaN(expiry.getTime())) return false;
  return expiry.getTime() > now.getTime();
}

export function calculateDiscountedPrice(
  originalPriceJod: number,
  discountPercent: number
): { finalPrice: number; savedAmount: number } {
  if (!Number.isFinite(originalPriceJod) || originalPriceJod <= 0) {
    throw new Error('السعر الأصلي يجب أن يكون أكبر من صفر');
  }
  if (!Number.isFinite(discountPercent) || discountPercent < 1 || discountPercent > 95) {
    throw new Error('نسبة الخصم يجب أن تكون بين 1% و 95%');
  }
  const rawSaved = (originalPriceJod * discountPercent) / 100;
  const savedAmount = Math.round(rawSaved * 100) / 100;
  const finalPrice = Math.round((originalPriceJod - savedAmount) * 100) / 100;
  return { finalPrice, savedAmount };
}

export function buildQrPayload(cardNumber: string, qrToken: string): string {
  return `JMC-CARD|${cardNumber.trim()}|${qrToken.trim()}`;
}

export function parseQrPayload(rawInput: string): {
  valid: boolean;
  cardNumber?: string;
  qrToken?: string;
  lookupMode?: 'qr' | 'cardNumber';
  reason?: string;
} {
  const cleaned = rawInput.trim();
  if (!cleaned) {
    return { valid: false, reason: 'الرجاء إدخال رمز البطاقة أو مسح رمز QR' };
  }

  if (cleaned.startsWith('JMC-CARD|')) {
    const parts = cleaned.split('|');
    if (parts.length !== 3 || !parts[1] || !parts[2]) {
      return { valid: false, reason: 'تنسيق رمز QR غير مكتمل أو غير صالح' };
    }
    return {
      valid: true,
      cardNumber: parts[1].trim(),
      qrToken: parts[2].trim(),
      lookupMode: 'qr',
    };
  }

  if (/^JMC-\d{4}-\d{4,}$/i.test(cleaned)) {
    return {
      valid: true,
      cardNumber: cleaned.toUpperCase(),
      lookupMode: 'cardNumber',
    };
  }

  return {
    valid: false,
    reason: 'رمز غير مطابق لبطاقات JMC المعتمدة',
  };
}

export interface TransferValidationInput {
  bankName: string;
  transferReference: string;
  senderName: string;
  amountJod: number;
  receiptImageUrl: string;
}

export function validateBankTransferInput(input: TransferValidationInput): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!input.bankName.trim()) {
    errors.push('يرجى اختيار أو إدخال اسم البنك المحول منه.');
  }
  if (!input.transferReference.trim() || input.transferReference.trim().length < 4) {
    errors.push('يرجى إدخال رقم مرجع الحوالة الصحيح (4 خانات على الأقل).');
  }
  if (!input.senderName.trim() || input.senderName.trim().length < 3) {
    errors.push('يرجى إدخال اسم المحول كما يظهر في الإيصال.');
  }
  if (Number(input.amountJod) !== ANNUAL_SUBSCRIPTION_JOD) {
    errors.push(`قيمة الاشتراك السنوي الثابتة هي ${ANNUAL_SUBSCRIPTION_JOD} ديناراً أردنياً.`);
  }
  if (!input.receiptImageUrl.trim()) {
    errors.push('يرجى إرفاق صورة إيصال التحويل البنكي.');
  }
  return { valid: errors.length === 0, errors };
}

export interface OfferValidationInput {
  title: string;
  specialty: string;
  description: string;
  discountPercent: number;
  originalPriceJod: number;
}

export function validateOfferInput(input: OfferValidationInput): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!input.title.trim() || input.title.trim().length < 5) {
    errors.push('عنوان العرض الطبي يجب أن يكون واضحاً (5 أحرف على الأقل).');
  }
  if (!input.specialty.trim()) {
    errors.push('يرجى تحديد التخصص الطبي للعرض.');
  }
  if (!input.description.trim() || input.description.trim().length < 8) {
    errors.push('يرجى إضافة وصف واضح للخدمة الطبية المشمولة بالخصم.');
  }
  if (!Number.isFinite(input.discountPercent) || input.discountPercent < 5 || input.discountPercent > 85) {
    errors.push('نسبة الخصم المسموحة بين 5% و 85%.');
  }
  if (!Number.isFinite(input.originalPriceJod) || input.originalPriceJod <= 0) {
    errors.push('يرجى إدخال السعر الأصلي بالدينار الأردني بشكل صحيح.');
  }
  return { valid: errors.length === 0, errors };
}

export interface FinancialSummary {
  approvedSubscriptionsCount: number;
  pendingSubscriptionsCount: number;
  rejectedSubscriptionsCount: number;
  totalCollectedJod: number;
  pendingVerificationJod: number;
  totalCitizenSavingsJod: number;
  totalClinicRedemptionVolumeJod: number;
  activeCardsCount: number;
  approvedOffersCount: number;
  pendingOffersCount: number;
  activeClinicsCount: number;
  monthlySeries: Array<{
    monthKey: string;
    label: string;
    subscriptionsRevenueJod: number;
    citizenSavingsJod: number;
    redemptionsCount: number;
  }>;
  topClinics: Array<{
    clinicId: string;
    clinicName: string;
    redemptionsCount: number;
    totalSavedJod: number;
  }>;
}

const ARABIC_MONTHS: Record<string, string> = {
  '01': 'كانون الثاني',
  '02': 'شباط',
  '03': 'آذار',
  '04': 'نيسان',
  '05': 'أيار',
  '06': 'حزيران',
  '07': 'تموز',
  '08': 'آب',
  '09': 'أيلول',
  '10': 'تشرين الأول',
  '11': 'تشرين الثاني',
  '12': 'كانون الأول',
};

export function computeFinancialSummary(
  subscriptions: SubscriptionPayment[],
  redemptions: DiscountRedemption[],
  cards: ElectronicCard[],
  clinics: Clinic[],
  offers: MedicalOffer[],
  now: Date = new Date()
): FinancialSummary {
  const approvedSubs = subscriptions.filter((s) => s.status === 'approved');
  const pendingSubs = subscriptions.filter((s) => s.status === 'pending');
  const rejectedSubs = subscriptions.filter((s) => s.status === 'rejected');

  const totalCollectedJod = approvedSubs.reduce((acc, s) => acc + s.amountJod, 0);
  const pendingVerificationJod = pendingSubs.reduce((acc, s) => acc + s.amountJod, 0);

  const totalCitizenSavingsJod =
    Math.round(redemptions.reduce((acc, r) => acc + r.savedAmountJod, 0) * 100) / 100;
  const totalClinicRedemptionVolumeJod =
    Math.round(redemptions.reduce((acc, r) => acc + r.finalAmountJod, 0) * 100) / 100;

  const activeCardsCount = cards.filter((c) => isCardActive(c, now)).length;
  const approvedOffersCount = offers.filter((o) => o.status === 'approved').length;
  const pendingOffersCount = offers.filter((o) => o.status === 'pending').length;
  const activeClinicsCount = clinics.filter((c) => c.status === 'active').length;

  const monthMap = new Map<
    string,
    {
      monthKey: string;
      label: string;
      subscriptionsRevenueJod: number;
      citizenSavingsJod: number;
      redemptionsCount: number;
    }
  >();

  const ensureMonth = (isoDate: string) => {
    const key = isoDate.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) return null;
    if (!monthMap.has(key)) {
      const [year, month] = key.split('-');
      monthMap.set(key, {
        monthKey: key,
        label: `${ARABIC_MONTHS[month] ?? month} ${year}`,
        subscriptionsRevenueJod: 0,
        citizenSavingsJod: 0,
        redemptionsCount: 0,
      });
    }
    return monthMap.get(key)!;
  };

  for (const sub of approvedSubs) {
    const bucket = ensureMonth(sub.reviewedAt || sub.createdAt);
    if (bucket) {
      bucket.subscriptionsRevenueJod += sub.amountJod;
    }
  }

  for (const red of redemptions) {
    const bucket = ensureMonth(red.redeemedAt);
    if (bucket) {
      bucket.citizenSavingsJod =
        Math.round((bucket.citizenSavingsJod + red.savedAmountJod) * 100) / 100;
      bucket.redemptionsCount += 1;
    }
  }

  const monthlySeries = Array.from(monthMap.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );

  const clinicStats = new Map<
    string,
    { clinicId: string; clinicName: string; redemptionsCount: number; totalSavedJod: number }
  >();

  for (const red of redemptions) {
    const existing = clinicStats.get(red.clinicId) ?? {
      clinicId: red.clinicId,
      clinicName: red.clinicName,
      redemptionsCount: 0,
      totalSavedJod: 0,
    };
    existing.redemptionsCount += 1;
    existing.totalSavedJod =
      Math.round((existing.totalSavedJod + red.savedAmountJod) * 100) / 100;
    clinicStats.set(red.clinicId, existing);
  }

  const topClinics = Array.from(clinicStats.values()).sort(
    (a, b) => b.redemptionsCount - a.redemptionsCount
  );

  return {
    approvedSubscriptionsCount: approvedSubs.length,
    pendingSubscriptionsCount: pendingSubs.length,
    rejectedSubscriptionsCount: rejectedSubs.length,
    totalCollectedJod,
    pendingVerificationJod,
    totalCitizenSavingsJod,
    totalClinicRedemptionVolumeJod,
    activeCardsCount,
    approvedOffersCount,
    pendingOffersCount,
    activeClinicsCount,
    monthlySeries,
    topClinics,
  };
}
