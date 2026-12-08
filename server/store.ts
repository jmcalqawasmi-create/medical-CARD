import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ANNUAL_SUBSCRIPTION_JOD,
  buildQrPayload,
  calculateDiscountedPrice,
  calculateSubscriptionExpiry,
} from '../src/domain/jmcRules.ts';
import type {
  AuditLogEntry,
  Clinic,
  DiscountRedemption,
  ElectronicCard,
  MedicalOffer,
  PlatformNotification,
  SubscriptionPayment,
  UserAccount,
  UserRole,
} from '../src/types/jmc.ts';

export interface StoredUser extends UserAccount {
  passwordHash: string;
}

export interface JmcDatabase {
  sessionSecret: string;
  lastBackupAt: string | null;
  users: StoredUser[];
  clinics: Clinic[];
  offers: MedicalOffer[];
  subscriptions: SubscriptionPayment[];
  cards: ElectronicCard[];
  redemptions: DiscountRedemption[];
  notifications: PlatformNotification[];
  auditLogs: AuditLogEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'jmc-db.json');

export function hashPassword(password: string, existingSalt?: string): string {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  const keyBuffer = Buffer.from(key, 'hex');
  if (derivedBuffer.length !== keyBuffer.length) return false;
  return crypto.timingSafeEqual(derivedBuffer, keyBuffer);
}

function makeReceiptSvgDataUrl(opts: {
  bankName: string;
  ref: string;
  sender: string;
  date: string;
  amount: string;
}): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="380" viewBox="0 0 560 380">
  <rect width="560" height="380" rx="14" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
  <rect x="20" y="20" width="520" height="62" rx="10" fill="#065f46"/>
  <text x="518" y="57" text-anchor="end" fill="#ffffff" font-family="Tahoma, Arial, sans-serif" font-size="17" font-weight="bold">إيصال تحويل بنكي إلكتروني — ${opts.bankName}</text>
  <text x="518" y="118" text-anchor="end" fill="#334155" font-family="Tahoma, Arial, sans-serif" font-size="14">رقم المرجع البنكي: ${opts.ref}</text>
  <text x="518" y="150" text-anchor="end" fill="#334155" font-family="Tahoma, Arial, sans-serif" font-size="14">اسم المحول: ${opts.sender}</text>
  <text x="518" y="182" text-anchor="end" fill="#334155" font-family="Tahoma, Arial, sans-serif" font-size="14">المستفيد: شركة المنصة الطبية الأردنية للخصومات</text>
  <text x="518" y="214" text-anchor="end" fill="#334155" font-family="Tahoma, Arial, sans-serif" font-size="14">تاريخ الحوالة: ${opts.date}</text>
  <line x1="28" y1="238" x2="532" y2="238" stroke="#cbd5e1" stroke-dasharray="5 5"/>
  <text x="518" y="276" text-anchor="end" fill="#0f172a" font-family="Tahoma, Arial, sans-serif" font-size="19" font-weight="bold">المبلغ المحول: ${opts.amount} دينار أردني</text>
  <rect x="28" y="252" width="132" height="38" rx="8" fill="#ecfdf5" stroke="#059669" stroke-width="1.5"/>
  <text x="94" y="276" text-anchor="middle" fill="#065f46" font-family="Tahoma, Arial, sans-serif" font-size="14" font-weight="bold">حوالة منفذة</text>
  <text x="518" y="338" text-anchor="end" fill="#64748b" font-family="Tahoma, Arial, sans-serif" font-size="12">نظام المدفوعات الفوري CliQ · المستفيد JMCMEDICAL</text>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function createInitialDb(): JmcDatabase {
  const sessionSecret = crypto.randomBytes(32).toString('hex');

  const users: StoredUser[] = [
    {
      id: 'usr-admin-1',
      username: 'admin',
      email: 'admin',
      fullName: 'مدير النظام العام — JMC',
      phone: '0790000001',
      governorate: 'عمان',
      role: 'admin',
      mustChangePassword: true,
      createdAt: '2026-09-01T08:00:00.000Z',
      passwordHash: hashPassword('44098594'),
    },
    {
      id: 'usr-clinic-1',
      username: 'amman_dental',
      email: 'clinic@amman-dental.jo',
      fullName: 'د. طارق الحديدي — مركز عمان التخصصي',
      phone: '065521400',
      governorate: 'عمان',
      role: 'clinic',
      clinicId: 'cln-1',
      createdAt: '2026-09-05T09:30:00.000Z',
      passwordHash: hashPassword('123456'),
    },
    {
      id: 'usr-clinic-2',
      username: 'shifa_labs',
      email: 'clinic@shifa-labs.jo',
      fullName: 'مختبرات الشفاء الطبية',
      phone: '027248810',
      governorate: 'إربد',
      role: 'clinic',
      clinicId: 'cln-2',
      createdAt: '2026-09-08T10:15:00.000Z',
      passwordHash: hashPassword('123456'),
    },
    {
      id: 'usr-citizen-1',
      username: 'zaid_rawashdeh',
      email: 'citizen@jmc.jo',
      fullName: 'زيد محمد الرواشدة',
      phone: '0795123456',
      nationalId: '9911048215',
      governorate: 'عمان',
      role: 'citizen',
      createdAt: '2026-09-12T11:00:00.000Z',
      passwordHash: hashPassword('123456'),
    },
    {
      id: 'usr-citizen-2',
      username: 'leen_khasawneh',
      email: 'leen@jmc.jo',
      fullName: 'لين خالد الخصاونة',
      phone: '0786441209',
      nationalId: '9942071342',
      governorate: 'إربد',
      role: 'citizen',
      createdAt: '2026-10-03T12:20:00.000Z',
      passwordHash: hashPassword('123456'),
    },
    {
      id: 'usr-citizen-3',
      username: 'omar_tarawneh',
      email: 'omar@jmc.jo',
      fullName: 'عمر سليمان الطراونة',
      phone: '0775982210',
      nationalId: '9881034190',
      governorate: 'الزرقاء',
      role: 'citizen',
      createdAt: '2026-11-28T09:10:00.000Z',
      passwordHash: hashPassword('123456'),
    },
    {
      id: 'usr-citizen-4',
      username: 'rana_majali',
      email: 'rana@jmc.jo',
      fullName: 'رنا عبدالله المجالي',
      phone: '0798831044',
      nationalId: '9962091123',
      governorate: 'عمان',
      role: 'citizen',
      createdAt: '2026-12-01T14:45:00.000Z',
      passwordHash: hashPassword('123456'),
    },
  ];

  const clinics: Clinic[] = [
    {
      id: 'cln-1',
      name: 'مركز عمان التخصصي لطب الأسنان',
      specialty: 'طب الأسنان والتقويم',
      governorate: 'عمان',
      address: 'شارع المدينة المنورة، مجمع الحسين الطبي',
      phone: '065521400',
      licenseNumber: 'JDA-2024-881',
      status: 'active',
      createdAt: '2026-09-05T09:30:00.000Z',
    },
    {
      id: 'cln-2',
      name: 'مختبرات الشفاء الطبية المعتمدة',
      specialty: 'المختبرات والتحاليل الطبية',
      governorate: 'إربد',
      address: 'شارع الجامعة، مقابل بوابة اليرموك',
      phone: '027248810',
      licenseNumber: 'MOH-LAB-412',
      status: 'active',
      createdAt: '2026-09-08T10:15:00.000Z',
    },
    {
      id: 'cln-3',
      name: 'عيادة الدوار الخامس للعيون والليزك',
      specialty: 'طب وجراحة العيون',
      governorate: 'عمان',
      address: 'جبل عمان، قرب الدوار الخامس',
      phone: '064619920',
      licenseNumber: 'MOH-OPH-109',
      status: 'active',
      createdAt: '2026-09-14T11:00:00.000Z',
    },
    {
      id: 'cln-4',
      name: 'مركز البتراء للعلاج الطبيعي والتأهيل',
      specialty: 'العلاج الطبيعي والمفاصل',
      governorate: 'الزرقاء',
      address: 'الزرقاء الجديدة، شارع 36',
      phone: '053851190',
      licenseNumber: 'MOH-PT-274',
      status: 'active',
      createdAt: '2026-10-02T13:00:00.000Z',
    },
  ];

  const offers: MedicalOffer[] = [
    {
      id: 'off-1',
      clinicId: 'cln-1',
      clinicName: 'مركز عمان التخصصي لطب الأسنان',
      specialty: 'طب الأسنان والتقويم',
      governorate: 'عمان',
      title: 'تنظيف الأسنان وإزالة الجير مع تلميع شامل',
      description: 'يشمل الفحص السريري والأشعة التشخيصية السريعة وتنظيف اللثة بالموجات فوق الصوتية.',
      discountPercent: 40,
      originalPriceJod: 45,
      discountedPriceJod: calculateDiscountedPrice(45, 40).finalPrice,
      status: 'approved',
      createdAt: '2026-09-10T10:00:00.000Z',
      approvedAt: '2026-09-11T09:00:00.000Z',
    },
    {
      id: 'off-2',
      clinicId: 'cln-1',
      clinicName: 'مركز عمان التخصصي لطب الأسنان',
      specialty: 'طب الأسنان والتقويم',
      governorate: 'عمان',
      title: 'حشوة تجميلية للأسنان الأمامية أو الخلفية',
      description: 'حشوات كومبوزيت ألمانية عالية الجودة مع ضمان عام كامل ومراجعة مجانية.',
      discountPercent: 30,
      originalPriceJod: 50,
      discountedPriceJod: calculateDiscountedPrice(50, 30).finalPrice,
      status: 'approved',
      createdAt: '2026-09-12T11:20:00.000Z',
      approvedAt: '2026-09-12T15:00:00.000Z',
    },
    {
      id: 'off-3',
      clinicId: 'cln-2',
      clinicName: 'مختبرات الشفاء الطبية المعتمدة',
      specialty: 'المختبرات والتحاليل الطبية',
      governorate: 'إربد',
      title: 'باقة الفحص الدوري الشامل (22 فحصاً مخبرياً)',
      description: 'تتضمن صورة الدم CBC، السكر التراكمي، وظائف الكلى والكبد، والدهون الثلاثية وفيتامين D.',
      discountPercent: 35,
      originalPriceJod: 60,
      discountedPriceJod: calculateDiscountedPrice(60, 35).finalPrice,
      status: 'approved',
      createdAt: '2026-09-18T08:40:00.000Z',
      approvedAt: '2026-09-18T14:10:00.000Z',
    },
    {
      id: 'off-4',
      clinicId: 'cln-3',
      clinicName: 'عيادة الدوار الخامس للعيون والليزك',
      specialty: 'طب وجراحة العيون',
      governorate: 'عمان',
      title: 'فحص النظر الشامل وقياس ضغط العين والشبكية',
      description: 'كشف طبي متكامل بأحدث أجهزة فحص القرنية والانكسار مع تقرير طبي معتمد.',
      discountPercent: 35,
      originalPriceJod: 40,
      discountedPriceJod: calculateDiscountedPrice(40, 35).finalPrice,
      status: 'approved',
      createdAt: '2026-10-01T09:15:00.000Z',
      approvedAt: '2026-10-01T12:00:00.000Z',
    },
    {
      id: 'off-5',
      clinicId: 'cln-4',
      clinicName: 'مركز البتراء للعلاج الطبيعي والتأهيل',
      specialty: 'العلاج الطبيعي والمفاصل',
      governorate: 'الزرقاء',
      title: 'جلسة علاج طبيعي وتأهيل العمود الفقري',
      description: 'جلسة 45 دقيقة تشمل التقييم الحركي والعلاج اليدوي والأمواج فوق الصوتية.',
      discountPercent: 25,
      originalPriceJod: 32,
      discountedPriceJod: calculateDiscountedPrice(32, 25).finalPrice,
      status: 'approved',
      createdAt: '2026-10-10T10:30:00.000Z',
      approvedAt: '2026-10-10T16:00:00.000Z',
    },
    {
      id: 'off-6',
      clinicId: 'cln-1',
      clinicName: 'مركز عمان التخصصي لطب الأسنان',
      specialty: 'طب الأسنان والتقويم',
      governorate: 'عمان',
      title: 'زراعة سن واحد باستخدام الغرسة السويسرية',
      description: 'يشمل الغرسة الجراحية والتاج الخزفي والصور الشعاعية الثلاثية الأبعاد.',
      discountPercent: 25,
      originalPriceJod: 420,
      discountedPriceJod: calculateDiscountedPrice(420, 25).finalPrice,
      status: 'pending',
      createdAt: '2026-12-01T09:15:00.000Z',
    },
    {
      id: 'off-7',
      clinicId: 'cln-2',
      clinicName: 'مختبرات الشفاء الطبية المعتمدة',
      specialty: 'المختبرات والتحاليل الطبية',
      governorate: 'إربد',
      title: 'باقة فحوصات الغدة الدرقية والهرمونات',
      description: 'تشمل فحص TSH و FT3 و FT4 مع تسليم النتائج إلكترونياً خلال 4 ساعات.',
      discountPercent: 30,
      originalPriceJod: 40,
      discountedPriceJod: calculateDiscountedPrice(40, 30).finalPrice,
      status: 'pending',
      createdAt: '2026-12-02T11:45:00.000Z',
    },
  ];

  const subscriptions: SubscriptionPayment[] = [
    {
      id: 'sub-1',
      citizenId: 'usr-citizen-1',
      citizenName: 'زيد محمد الرواشدة',
      citizenPhone: '0795123456',
      nationalId: '9911048215',
      amountJod: ANNUAL_SUBSCRIPTION_JOD,
      bankName: 'البنك العربي الأردني',
      transferReference: 'ARAB-2026-99104',
      senderName: 'زيد محمد الرواشدة',
      transferDate: '2026-09-14',
      receiptImageUrl: makeReceiptSvgDataUrl({
        bankName: 'البنك العربي',
        ref: 'ARAB-2026-99104',
        sender: 'زيد محمد الرواشدة',
        date: '2026-09-14',
        amount: '20.00',
      }),
      status: 'approved',
      reviewedBy: 'مدير النظام العام — JMC',
      reviewedAt: '2026-09-15T10:00:00.000Z',
      createdAt: '2026-09-14T16:30:00.000Z',
    },
    {
      id: 'sub-2',
      citizenId: 'usr-citizen-2',
      citizenName: 'لين خالد الخصاونة',
      citizenPhone: '0786441209',
      nationalId: '9942071342',
      amountJod: ANNUAL_SUBSCRIPTION_JOD,
      bankName: 'بنك الإسكان للتجارة والتمويل',
      transferReference: 'HBTF-2026-44182',
      senderName: 'لين خالد الخصاونة',
      transferDate: '2026-10-05',
      receiptImageUrl: makeReceiptSvgDataUrl({
        bankName: 'بنك الإسكان',
        ref: 'HBTF-2026-44182',
        sender: 'لين خالد الخصاونة',
        date: '2026-10-05',
        amount: '20.00',
      }),
      status: 'approved',
      reviewedBy: 'مدير النظام العام — JMC',
      reviewedAt: '2026-10-06T09:20:00.000Z',
      createdAt: '2026-10-05T14:15:00.000Z',
    },
    {
      id: 'sub-3',
      citizenId: 'usr-citizen-3',
      citizenName: 'عمر سليمان الطراونة',
      citizenPhone: '0775982210',
      nationalId: '9881034190',
      amountJod: ANNUAL_SUBSCRIPTION_JOD,
      bankName: 'بنك الاتحاد (CliQ)',
      transferReference: 'CLIQ-2026-77219',
      senderName: 'عمر سليمان الطراونة',
      transferDate: '2026-12-01',
      receiptImageUrl: makeReceiptSvgDataUrl({
        bankName: 'بنك الاتحاد - CliQ',
        ref: 'CLIQ-2026-77219',
        sender: 'عمر سليمان الطراونة',
        date: '2026-12-01',
        amount: '20.00',
      }),
      notes: 'تحويل فوري عبر خدمة CliQ إلى JMCMEDICAL',
      status: 'pending',
      createdAt: '2026-12-01T18:10:00.000Z',
    },
    {
      id: 'sub-4',
      citizenId: 'usr-citizen-4',
      citizenName: 'رنا عبدالله المجالي',
      citizenPhone: '0798831044',
      nationalId: '9962091123',
      amountJod: ANNUAL_SUBSCRIPTION_JOD,
      bankName: 'البنك الإسلامي الأردني',
      transferReference: 'JIB-2026-55301',
      senderName: 'رنا عبدالله المجالي',
      transferDate: '2026-12-02',
      receiptImageUrl: makeReceiptSvgDataUrl({
        bankName: 'البنك الإسلامي الأردني',
        ref: 'JIB-2026-55301',
        sender: 'رنا عبدالله المجالي',
        date: '2026-12-02',
        amount: '20.00',
      }),
      notes: 'اشتراك سنوي جديد — يرجى التفعيل',
      status: 'pending',
      createdAt: '2026-12-02T11:30:00.000Z',
    },
  ];

  const cards: ElectronicCard[] = [
    {
      id: 'crd-1',
      citizenId: 'usr-citizen-1',
      citizenName: 'زيد محمد الرواشدة',
      nationalId: '9911048215',
      governorate: 'عمان',
      cardNumber: 'JMC-2026-1001',
      qrToken: '9f4a82e1c3b7',
      qrPayload: buildQrPayload('JMC-2026-1001', '9f4a82e1c3b7'),
      status: 'active',
      issuedAt: '2026-09-15T10:00:00.000Z',
      expiresAt: calculateSubscriptionExpiry('2026-09-15T10:00:00.000Z'),
    },
    {
      id: 'crd-2',
      citizenId: 'usr-citizen-2',
      citizenName: 'لين خالد الخصاونة',
      nationalId: '9942071342',
      governorate: 'إربد',
      cardNumber: 'JMC-2026-1002',
      qrToken: '4b19d0f2a881',
      qrPayload: buildQrPayload('JMC-2026-1002', '4b19d0f2a881'),
      status: 'active',
      issuedAt: '2026-10-06T09:20:00.000Z',
      expiresAt: calculateSubscriptionExpiry('2026-10-06T09:20:00.000Z'),
    },
  ];

  const redemptions: DiscountRedemption[] = [
    {
      id: 'red-1',
      cardId: 'crd-1',
      cardNumber: 'JMC-2026-1001',
      citizenId: 'usr-citizen-1',
      citizenName: 'زيد محمد الرواشدة',
      clinicId: 'cln-1',
      clinicName: 'مركز عمان التخصصي لطب الأسنان',
      offerId: 'off-1',
      offerTitle: 'تنظيف الأسنان وإزالة الجير مع تلميع شامل',
      originalAmountJod: 45,
      discountPercent: 40,
      finalAmountJod: 27,
      savedAmountJod: 18,
      redeemedAt: '2026-09-22T13:15:00.000Z',
    },
    {
      id: 'red-2',
      cardId: 'crd-2',
      cardNumber: 'JMC-2026-1002',
      citizenId: 'usr-citizen-2',
      citizenName: 'لين خالد الخصاونة',
      clinicId: 'cln-2',
      clinicName: 'مختبرات الشفاء الطبية المعتمدة',
      offerId: 'off-3',
      offerTitle: 'باقة الفحص الدوري الشامل (22 فحصاً مخبرياً)',
      originalAmountJod: 60,
      discountPercent: 35,
      finalAmountJod: 39,
      savedAmountJod: 21,
      redeemedAt: '2026-10-19T10:40:00.000Z',
    },
    {
      id: 'red-3',
      cardId: 'crd-1',
      cardNumber: 'JMC-2026-1001',
      citizenId: 'usr-citizen-1',
      citizenName: 'زيد محمد الرواشدة',
      clinicId: 'cln-3',
      clinicName: 'عيادة الدوار الخامس للعيون والليزك',
      offerId: 'off-4',
      offerTitle: 'فحص النظر الشامل وقياس ضغط العين والشبكية',
      originalAmountJod: 40,
      discountPercent: 35,
      finalAmountJod: 26,
      savedAmountJod: 14,
      redeemedAt: '2026-11-11T16:20:00.000Z',
    },
  ];

  const notifications: PlatformNotification[] = [
    {
      id: 'not-1',
      targetRole: 'admin',
      title: 'إيصال تحويل بنكي جديد بانتظار المراجعة',
      message: 'قام المواطن عمر سليمان الطراونة برفع إيصال تحويل بقيمة 20.00 د.أ عبر CliQ.',
      category: 'subscription',
      isRead: false,
      createdAt: '2026-12-01T18:10:00.000Z',
    },
    {
      id: 'not-2',
      targetRole: 'admin',
      title: 'عرض طبي جديد بانتظار الاعتماد',
      message: 'أرسل مركز عمان التخصصي لطب الأسنان عرض "زراعة سن واحد" للموافقة قبل النشر.',
      category: 'offer',
      isRead: false,
      createdAt: '2026-12-01T09:15:00.000Z',
    },
    {
      id: 'not-3',
      targetRole: 'citizen',
      targetUserId: 'usr-citizen-1',
      title: 'تم تفعيل بطاقة JMC الإلكترونية الخاصة بك',
      message: 'بطاقتك رقم JMC-2026-1001 فعالة ويمكنك استخدامها الآن عبر رمز QR.',
      category: 'card',
      isRead: true,
      createdAt: '2026-09-15T10:01:00.000Z',
    },
    {
      id: 'not-4',
      targetRole: 'clinic',
      targetUserId: 'usr-clinic-1',
      title: 'تحديث نظام مسح بطاقات QR',
      message: 'يمكنكم الآن التحقق من بطاقات المواطنين مباشرة عبر الكاميرا في لوحة العيادة.',
      category: 'announcement',
      isRead: false,
      createdAt: '2026-11-30T12:00:00.000Z',
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'aud-1',
      actorId: 'usr-admin-1',
      actorName: 'مدير النظام العام — JMC',
      actorRole: 'admin',
      action: 'اعتماد اشتراك وإصدار بطاقة QR',
      targetType: 'subscription',
      targetId: 'sub-1',
      details: 'تم التحقق من الحوالة ARAB-2026-99104 (20 د.أ) وإصدار البطاقة JMC-2026-1001',
      createdAt: '2026-09-15T10:00:00.000Z',
    },
    {
      id: 'aud-2',
      actorId: 'usr-admin-1',
      actorName: 'مدير النظام العام — JMC',
      actorRole: 'admin',
      action: 'اعتماد ونشر عرض طبي',
      targetType: 'offer',
      targetId: 'off-1',
      details: 'تمت الموافقة على نشر عرض تنظيف الأسنان (خصم 40%) لمركز عمان التخصصي',
      createdAt: '2026-09-11T09:00:00.000Z',
    },
    {
      id: 'aud-3',
      actorId: 'usr-admin-1',
      actorName: 'مدير النظام العام — JMC',
      actorRole: 'admin',
      action: 'اعتماد اشتراك وإصدار بطاقة QR',
      targetType: 'subscription',
      targetId: 'sub-2',
      details: 'تم التحقق من الحوالة HBTF-2026-44182 (20 د.أ) وإصدار البطاقة JMC-2026-1002',
      createdAt: '2026-10-06T09:20:00.000Z',
    },
  ];

  return {
    sessionSecret,
    lastBackupAt: null,
    users,
    clinics,
    offers,
    subscriptions,
    cards,
    redemptions,
    notifications,
    auditLogs,
  };
}

let cachedDb: JmcDatabase | null = null;

export function getDb(): JmcDatabase {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      cachedDb = JSON.parse(raw) as JmcDatabase;
      return cachedDb;
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }
  cachedDb = createInitialDb();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: JmcDatabase): void {
  cachedDb = db;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  } catch (err) {
    console.warn('Could not write database to disk, keeping in-memory state:', err);
  }
}

export function sanitizeUser(user: StoredUser): UserAccount {
  const { passwordHash: _omit, ...rest } = user;
  return rest;
}

export function createSessionToken(user: StoredUser, secret: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      role: user.role,
      iat: Date.now(),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(
  token: string,
  secret: string
): { sub: string; role: UserRole } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub: string;
      role: UserRole;
    };
    return decoded;
  } catch {
    return null;
  }
}

export function generateNextCardNumber(cards: ElectronicCard[]): string {
  const year = new Date().getUTCFullYear();
  let maxSeq = 1000;
  for (const card of cards) {
    const match = card.cardNumber.match(/JMC-\d{4}-(\d+)/);
    if (match) {
      const seq = Number.parseInt(match[1], 10);
      if (seq > maxSeq) maxSeq = seq;
    }
  }
  return `JMC-${year}-${maxSeq + 1}`;
}
