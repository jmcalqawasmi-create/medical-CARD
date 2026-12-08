import {
  ANNUAL_SUBSCRIPTION_JOD,
  buildQrPayload,
  calculateDiscountedPrice,
  calculateSubscriptionExpiry,
  isCardActive,
  parseQrPayload,
  validateBankTransferInput,
  validateOfferInput,
} from '../domain/jmcRules';
import type {
  AuditLogEntry,
  Clinic,
  DiscountRedemption,
  ElectronicCard,
  MedicalOffer,
  PlatformNotification,
  SubscriptionPayment,
  UserAccount,
} from '../types/jmc';

interface LocalUser extends UserAccount {
  password: string;
}

interface LocalDb {
  lastBackupAt: string | null;
  users: LocalUser[];
  clinics: Clinic[];
  offers: MedicalOffer[];
  subscriptions: SubscriptionPayment[];
  cards: ElectronicCard[];
  redemptions: DiscountRedemption[];
  notifications: PlatformNotification[];
  auditLogs: AuditLogEntry[];
}

const LOCAL_DB_KEY = 'jmc_static_preview_db_v1';

function randId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function makeReceiptSvg(opts: {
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

function createSeedDb(): LocalDb {
  return {
    lastBackupAt: null,
    users: [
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
        password: '44098594',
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
        password: '123456',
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
        password: '123456',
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
        password: '123456',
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
        password: '123456',
      },
    ],
    clinics: [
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
    ],
    offers: [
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
        discountedPriceJod: 27,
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
        discountedPriceJod: 35,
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
        discountedPriceJod: 39,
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
        discountedPriceJod: 26,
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
        discountedPriceJod: 24,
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
        discountedPriceJod: 315,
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
        discountedPriceJod: 28,
        status: 'pending',
        createdAt: '2026-12-02T11:45:00.000Z',
      },
    ],
    subscriptions: [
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
        receiptImageUrl: makeReceiptSvg({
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
        receiptImageUrl: makeReceiptSvg({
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
        receiptImageUrl: makeReceiptSvg({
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
    ],
    cards: [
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
    ],
    redemptions: [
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
    ],
    notifications: [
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
    ],
    auditLogs: [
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
    ],
  };
}

function loadDb(): LocalDb {
  try {
    const raw = localStorage.getItem(LOCAL_DB_KEY);
    if (raw) return JSON.parse(raw) as LocalDb;
  } catch {
    // ignore
  }
  const seeded = createSeedDb();
  saveDb(seeded);
  return seeded;
}

function saveDb(db: LocalDb): void {
  try {
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(db));
  } catch {
    // ignore
  }
}

function sanitize(u: LocalUser): UserAccount {
  const { password: _p, ...rest } = u;
  return rest;
}

function getCurrentUser(db: LocalDb, token: string | null): LocalUser {
  if (!token || !token.startsWith('local:')) {
    throw new Error('انتهت صلاحية الجلسة، يرجى إعادة تسجيل الدخول');
  }
  const userId = token.slice('local:'.length);
  const user = db.users.find((u) => u.id === userId);
  if (!user) throw new Error('الحساب غير موجود');
  return user;
}

export function executeLocalRequest(
  path: string,
  method: string,
  bodyRaw: string | undefined,
  token: string | null
): unknown {
  const db = loadDb();
  const body = bodyRaw ? (JSON.parse(bodyRaw) as Record<string, unknown>) : {};

  if (path === '/api/public/overview' && method === 'GET') {
    const clinics = db.clinics.filter((c) => c.status === 'active');
    const offers = db.offers.filter((o) => o.status === 'approved');
    const activeCardsCount = db.cards.filter((c) => isCardActive(c)).length;
    return {
      clinics,
      offers,
      stats: {
        activeClinicsCount: clinics.length,
        approvedOffersCount: offers.length,
        activeCardsCount,
        annualFeeJod: ANNUAL_SUBSCRIPTION_JOD,
      },
    };
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const id = String(body.identifier || '').trim().toLowerCase();
    const pass = String(body.password || '');
    const user = db.users.find(
      (u) => u.username.toLowerCase() === id || u.email.toLowerCase() === id
    );
    if (!user || user.password !== pass) {
      throw new Error('بيانات الدخول غير صحيحة');
    }
    return { token: `local:${user.id}`, user: sanitize(user) };
  }

  if (path === '/api/auth/register' && method === 'POST') {
    if (!body.acceptedTerms) {
      throw new Error('يجب الموافقة على الشروط والأحكام وسياسة الخصوصية');
    }
    const email = String(body.email || '').trim().toLowerCase();
    const fullName = String(body.fullName || '').trim();
    const phone = String(body.phone || '').trim();
    const password = String(body.password || '');
    if (!fullName || !email || !phone || password.length < 6) {
      throw new Error('يرجى تعبئة كافة الحقول المطلوبة وكلمة مرور من 6 خانات على الأقل');
    }
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      throw new Error('البريد الإلكتروني مسجل مسبقاً');
    }
    const role = body.role === 'clinic' ? 'clinic' : 'citizen';
    const now = new Date().toISOString();
    let clinicId: string | undefined;
    if (role === 'clinic') {
      clinicId = randId('cln');
      db.clinics.unshift({
        id: clinicId,
        name: String(body.clinicName || fullName),
        specialty: String(body.specialty || 'طب عام'),
        governorate: String(body.governorate || 'عمان'),
        address: String(body.address || 'الأردن'),
        phone,
        licenseNumber: String(body.licenseNumber || 'MOH-NEW'),
        status: 'pending',
        createdAt: now,
      });
    }
    const newUser: LocalUser = {
      id: randId('usr'),
      username: email.split('@')[0],
      email,
      fullName,
      phone,
      nationalId: body.nationalId ? String(body.nationalId) : undefined,
      governorate: String(body.governorate || 'عمان'),
      role,
      clinicId,
      createdAt: now,
      password,
    };
    db.users.unshift(newUser);
    saveDb(db);
    return { token: `local:${newUser.id}`, user: sanitize(newUser) };
  }

  const user = getCurrentUser(db, token);

  if (path === '/api/auth/change-password' && method === 'POST') {
    const cur = String(body.currentPassword || '');
    const next = String(body.newPassword || '');
    if (user.password !== cur) throw new Error('كلمة المرور الحالية غير صحيحة');
    if (next.length < 6) throw new Error('كلمة المرور الجديدة يجب أن تكون 6 خانات على الأقل');
    user.password = next;
    user.mustChangePassword = false;
    db.auditLogs.unshift({
      id: randId('aud'),
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'تحديث كلمة المرور',
      targetType: 'security',
      targetId: user.id,
      details: 'تم تغيير كلمة مرور الحساب بنجاح',
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return { ok: true, user: sanitize(user) };
  }

  if (path === '/api/state' && method === 'GET') {
    const userNotifications = db.notifications.filter(
      (n) =>
        n.targetRole === 'all' ||
        (n.targetRole === user.role && (!n.targetUserId || n.targetUserId === user.id))
    );
    if (user.role === 'admin') {
      return {
        user: sanitize(user),
        clinics: db.clinics,
        offers: db.offers,
        subscriptions: db.subscriptions,
        cards: db.cards,
        redemptions: db.redemptions,
        notifications: userNotifications,
        auditLogs: db.auditLogs,
        citizens: db.users.filter((u) => u.role === 'citizen').map(sanitize),
        lastBackupAt: db.lastBackupAt,
      };
    }
    if (user.role === 'clinic') {
      return {
        user: sanitize(user),
        clinics: db.clinics.filter((c) => c.id === user.clinicId),
        offers: db.offers.filter((o) => o.clinicId === user.clinicId),
        subscriptions: [],
        cards: [],
        redemptions: db.redemptions.filter((r) => r.clinicId === user.clinicId),
        notifications: userNotifications,
        auditLogs: [],
        citizens: [],
        lastBackupAt: null,
      };
    }
    return {
      user: sanitize(user),
      clinics: db.clinics.filter((c) => c.status === 'active'),
      offers: db.offers.filter((o) => o.status === 'approved'),
      subscriptions: db.subscriptions.filter((s) => s.citizenId === user.id),
      cards: db.cards.filter((c) => c.citizenId === user.id),
      redemptions: db.redemptions.filter((r) => r.citizenId === user.id),
      notifications: userNotifications,
      auditLogs: [],
      citizens: [],
      lastBackupAt: null,
    };
  }

  if (path === '/api/subscriptions' && method === 'POST') {
    const check = validateBankTransferInput({
      bankName: String(body.bankName || ''),
      transferReference: String(body.transferReference || ''),
      senderName: String(body.senderName || ''),
      amountJod: ANNUAL_SUBSCRIPTION_JOD,
      receiptImageUrl: String(body.receiptImageUrl || ''),
    });
    if (!check.valid) throw new Error(check.errors[0]);
    const now = new Date().toISOString();
    const created: SubscriptionPayment = {
      id: randId('sub'),
      citizenId: user.id,
      citizenName: user.fullName,
      citizenPhone: user.phone,
      nationalId: user.nationalId || '9900000000',
      amountJod: ANNUAL_SUBSCRIPTION_JOD,
      bankName: String(body.bankName),
      transferReference: String(body.transferReference),
      senderName: String(body.senderName),
      transferDate: String(body.transferDate || now.slice(0, 10)),
      receiptImageUrl: String(body.receiptImageUrl),
      notes: body.notes ? String(body.notes) : undefined,
      status: 'pending',
      createdAt: now,
    };
    db.subscriptions.unshift(created);
    saveDb(db);
    return created;
  }

  const subReviewMatch = path.match(/^\/api\/subscriptions\/([^/]+)\/review$/);
  if (subReviewMatch && method === 'POST') {
    const sub = db.subscriptions.find((s) => s.id === subReviewMatch[1]);
    if (!sub) throw new Error('طلب الاشتراك غير موجود');
    const decision = body.decision === 'approved' ? 'approved' : 'rejected';
    const now = new Date().toISOString();
    sub.status = decision;
    sub.reviewedBy = user.fullName;
    sub.reviewedAt = now;
    sub.rejectionReason = decision === 'rejected' ? String(body.rejectionReason || 'مرفوض') : undefined;
    if (decision === 'approved') {
      const cardNumber = `JMC-${new Date().getUTCFullYear()}-${1001 + db.cards.length}`;
      const qrToken = Math.random().toString(16).slice(2, 14);
      db.cards.unshift({
        id: randId('crd'),
        citizenId: sub.citizenId,
        citizenName: sub.citizenName,
        nationalId: sub.nationalId,
        governorate: 'عمان',
        cardNumber,
        qrToken,
        qrPayload: buildQrPayload(cardNumber, qrToken),
        status: 'active',
        issuedAt: now,
        expiresAt: calculateSubscriptionExpiry(now),
      });
    }
    db.auditLogs.unshift({
      id: randId('aud'),
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: decision === 'approved' ? 'اعتماد اشتراك وإصدار بطاقة QR' : 'رفض إيصال تحويل بنكي',
      targetType: 'subscription',
      targetId: sub.id,
      details: `مراجعة الحوالة ${sub.transferReference}`,
      createdAt: now,
    });
    saveDb(db);
    return { subscription: sub };
  }

  const cardStatusMatch = path.match(/^\/api\/cards\/([^/]+)\/status$/);
  if (cardStatusMatch && method === 'POST') {
    const card = db.cards.find((c) => c.id === cardStatusMatch[1]);
    if (!card) throw new Error('البطاقة غير موجودة');
    card.status = body.status === 'active' ? 'active' : 'suspended';
    saveDb(db);
    return card;
  }

  if (path === '/api/offers' && method === 'POST') {
    const clinicId = user.role === 'clinic' ? user.clinicId : String(body.clinicId || '');
    const clinic = db.clinics.find((c) => c.id === clinicId);
    if (!clinic) throw new Error('العيادة غير موجودة');
    const check = validateOfferInput({
      title: String(body.title || ''),
      specialty: String(body.specialty || clinic.specialty),
      description: String(body.description || ''),
      discountPercent: Number(body.discountPercent),
      originalPriceJod: Number(body.originalPriceJod),
    });
    if (!check.valid) throw new Error(check.errors[0]);
    const { finalPrice } = calculateDiscountedPrice(
      Number(body.originalPriceJod),
      Number(body.discountPercent)
    );
    const now = new Date().toISOString();
    const offer: MedicalOffer = {
      id: randId('off'),
      clinicId: clinic.id,
      clinicName: clinic.name,
      specialty: String(body.specialty || clinic.specialty),
      governorate: clinic.governorate,
      title: String(body.title),
      description: String(body.description),
      discountPercent: Number(body.discountPercent),
      originalPriceJod: Number(body.originalPriceJod),
      discountedPriceJod: finalPrice,
      status: user.role === 'admin' ? 'approved' : 'pending',
      createdAt: now,
      approvedAt: user.role === 'admin' ? now : undefined,
    };
    db.offers.unshift(offer);
    saveDb(db);
    return offer;
  }

  const offerReviewMatch = path.match(/^\/api\/offers\/([^/]+)\/review$/);
  if (offerReviewMatch && method === 'POST') {
    const offer = db.offers.find((o) => o.id === offerReviewMatch[1]);
    if (!offer) throw new Error('العرض غير موجود');
    const decision = body.decision === 'approved' ? 'approved' : 'rejected';
    const now = new Date().toISOString();
    offer.status = decision;
    offer.approvedAt = decision === 'approved' ? now : undefined;
    offer.rejectionReason =
      decision === 'rejected' ? String(body.rejectionReason || 'لا يطابق السياسة') : undefined;
    saveDb(db);
    return offer;
  }

  if (path === '/api/clinics' && method === 'POST') {
    const clinic: Clinic = {
      id: randId('cln'),
      name: String(body.name || ''),
      specialty: String(body.specialty || ''),
      governorate: String(body.governorate || 'عمان'),
      address: String(body.address || ''),
      phone: String(body.phone || ''),
      licenseNumber: String(body.licenseNumber || ''),
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    db.clinics.unshift(clinic);
    saveDb(db);
    return clinic;
  }

  const clinicStatusMatch = path.match(/^\/api\/clinics\/([^/]+)\/status$/);
  if (clinicStatusMatch && method === 'POST') {
    const clinic = db.clinics.find((c) => c.id === clinicStatusMatch[1]);
    if (!clinic) throw new Error('العيادة غير موجودة');
    clinic.status = body.status === 'active' ? 'active' : 'suspended';
    saveDb(db);
    return clinic;
  }

  if (path === '/api/verify-qr' && method === 'POST') {
    const parsed = parseQrPayload(String(body.code || ''));
    if (!parsed.valid || !parsed.cardNumber) {
      throw new Error(parsed.reason || 'رمز غير صالح');
    }
    const card = db.cards.find(
      (c) => c.cardNumber.toUpperCase() === parsed.cardNumber!.toUpperCase()
    );
    if (!card) throw new Error('لم يتم العثور على بطاقة بهذا الرقم');
    const active = isCardActive(card);
    return {
      valid: active,
      reason: active
        ? 'البطاقة سارية المفعول ومعتمدة للاستفادة من الخصومات'
        : 'البطاقة موقوفة أو منتهية الصلاحية',
      card,
      eligibleOffers: db.offers.filter(
        (o) => o.status === 'approved' && (!user.clinicId || o.clinicId === user.clinicId)
      ),
    };
  }

  if (path === '/api/redemptions' && method === 'POST') {
    const card = db.cards.find((c) => c.id === body.cardId);
    const offer = db.offers.find((o) => o.id === body.offerId);
    if (!card || !offer) throw new Error('بيانات الخصم غير مكتملة');
    const amount = Number(body.originalAmountJod) || offer.originalPriceJod;
    const { finalPrice, savedAmount } = calculateDiscountedPrice(amount, offer.discountPercent);
    const record: DiscountRedemption = {
      id: randId('red'),
      cardId: card.id,
      cardNumber: card.cardNumber,
      citizenId: card.citizenId,
      citizenName: card.citizenName,
      clinicId: offer.clinicId,
      clinicName: offer.clinicName,
      offerId: offer.id,
      offerTitle: offer.title,
      originalAmountJod: amount,
      discountPercent: offer.discountPercent,
      finalAmountJod: finalPrice,
      savedAmountJod: savedAmount,
      redeemedAt: new Date().toISOString(),
    };
    db.redemptions.unshift(record);
    saveDb(db);
    return record;
  }

  if (path === '/api/notifications/read' && method === 'POST') {
    for (const n of db.notifications) n.isRead = true;
    saveDb(db);
    return { ok: true };
  }

  if (path === '/api/notifications/broadcast' && method === 'POST') {
    const notification: PlatformNotification = {
      id: randId('not'),
      targetRole: (body.targetRole as 'all' | 'clinic' | 'citizen') || 'all',
      title: String(body.title || ''),
      message: String(body.message || ''),
      category: 'announcement',
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    db.notifications.unshift(notification);
    saveDb(db);
    return notification;
  }

  if (path === '/api/admin/backup' && method === 'GET') {
    const now = new Date().toISOString();
    db.lastBackupAt = now;
    saveDb(db);
    return { exportedAt: now, platform: 'JMC Medical Platform', ...db, users: db.users.map(sanitize) };
  }

  throw new Error('تعذر تنفيذ الطلب');
}
