import crypto from 'node:crypto';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  ANNUAL_SUBSCRIPTION_JOD,
  buildQrPayload,
  calculateDiscountedPrice,
  calculateSubscriptionExpiry,
  isCardActive,
  parseQrPayload,
  validateBankTransferInput,
  validateOfferInput,
} from './src/domain/jmcRules.ts';
import type {
  Clinic,
  DiscountRedemption,
  MedicalOffer,
  PlatformNotification,
} from './src/types/jmc.ts';
import {
  createSessionToken,
  generateNextCardNumber,
  getDb,
  hashPassword,
  sanitizeUser,
  saveDb,
  verifyPassword,
  verifySessionToken,
  type StoredUser,
} from './server/store.ts';

interface AuthenticatedRequest extends Request {
  currentUser?: StoredUser;
}

const PORT = Number(process.env.PORT) || 3000;

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول للمتابعة' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const db = getDb();
  const parsed = verifySessionToken(token, db.sessionSecret);
  if (!parsed) {
    res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى إعادة تسجيل الدخول' });
    return;
  }
  const user = db.users.find((u) => u.id === parsed.sub);
  if (!user) {
    res.status(401).json({ error: 'الحساب غير موجود' });
    return;
  }
  req.currentUser = user;
  next();
}

function requireRole(...roles: Array<'admin' | 'clinic' | 'citizen'>) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.currentUser || !roles.includes(req.currentUser.role)) {
      res.status(403).json({ error: 'ليس لديك صلاحية تنفيذ هذا الإجراء' });
      return;
    }
    next();
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'JMC Medical Platform' });
  });

  app.get('/api/public/overview', (_req, res) => {
    const db = getDb();
    const activeClinics = db.clinics.filter((c) => c.status === 'active');
    const approvedOffers = db.offers.filter((o) => o.status === 'approved');
    const activeCardsCount = db.cards.filter((c) => isCardActive(c)).length;

    res.json({
      clinics: activeClinics,
      offers: approvedOffers,
      stats: {
        activeClinicsCount: activeClinics.length,
        approvedOffersCount: approvedOffers.length,
        activeCardsCount,
        annualFeeJod: ANNUAL_SUBSCRIPTION_JOD,
      },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { identifier, password } = req.body as {
      identifier?: string;
      password?: string;
    };
    const cleanId = (identifier || '').trim().toLowerCase();
    const cleanPass = password || '';

    if (!cleanId || !cleanPass) {
      res.status(400).json({ error: 'يرجى إدخال اسم المستخدم أو البريد وكلمة المرور' });
      return;
    }

    const db = getDb();
    const user = db.users.find(
      (u) =>
        u.username.toLowerCase() === cleanId ||
        u.email.toLowerCase() === cleanId
    );

    if (!user || !verifyPassword(cleanPass, user.passwordHash)) {
      res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
      return;
    }

    const token = createSessionToken(user, db.sessionSecret);
    res.json({
      token,
      user: sanitizeUser(user),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const {
      fullName,
      email,
      phone,
      nationalId,
      governorate,
      password,
      role,
      clinicName,
      specialty,
      address,
      licenseNumber,
      acceptedTerms,
    } = req.body as {
      fullName?: string;
      email?: string;
      phone?: string;
      nationalId?: string;
      governorate?: string;
      password?: string;
      role?: 'citizen' | 'clinic';
      clinicName?: string;
      specialty?: string;
      address?: string;
      licenseNumber?: string;
      acceptedTerms?: boolean;
    };

    if (!acceptedTerms) {
      res.status(400).json({ error: 'يجب الموافقة على الشروط والأحكام وسياسة الخصوصية' });
      return;
    }
    if (!fullName?.trim() || !email?.trim() || !phone?.trim() || !password || password.length < 6) {
      res.status(400).json({
        error: 'يرجى تعبئة الاسم الكامل والبريد الإلكتروني ورقم الهاتف وكلمة مرور (6 خانات على الأقل)',
      });
      return;
    }

    const db = getDb();
    const normalizedEmail = email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail || u.username.toLowerCase() === normalizedEmail)) {
      res.status(409).json({ error: 'البريد الإلكتروني مسجل مسبقاً في المنصة' });
      return;
    }

    const accountRole = role === 'clinic' ? 'clinic' : 'citizen';
    const now = new Date().toISOString();
    let clinicId: string | undefined;

    if (accountRole === 'clinic') {
      if (!clinicName?.trim() || !specialty?.trim() || !licenseNumber?.trim()) {
        res.status(400).json({ error: 'يرجى إدخال اسم العيادة والتخصص ورقم الترخيص الطبي' });
        return;
      }
      clinicId = `cln-${crypto.randomBytes(4).toString('hex')}`;
      db.clinics.unshift({
        id: clinicId,
        name: clinicName.trim(),
        specialty: specialty.trim(),
        governorate: (governorate || 'عمان').trim(),
        address: (address || 'الأردن').trim(),
        phone: phone.trim(),
        licenseNumber: licenseNumber.trim(),
        status: 'pending',
        createdAt: now,
      });

      db.notifications.unshift({
        id: `not-${crypto.randomBytes(4).toString('hex')}`,
        targetRole: 'admin',
        title: 'طلب انضمام عيادة طبية جديدة',
        message: `قدمت "${clinicName.trim()}" طلب اعتماد للانضمام إلى شبكة JMC.`,
        category: 'offer',
        isRead: false,
        createdAt: now,
      });
    } else if (!nationalId?.trim() || nationalId.trim().length < 6) {
      res.status(400).json({ error: 'يرجى إدخال الرقم الوطني الصحيح لإصدار البطاقة الإلكترونية' });
      return;
    }

    const newUser: StoredUser = {
      id: `usr-${crypto.randomBytes(4).toString('hex')}`,
      username: normalizedEmail.split('@')[0] || normalizedEmail,
      email: normalizedEmail,
      fullName: fullName.trim(),
      phone: phone.trim(),
      nationalId: nationalId?.trim(),
      governorate: (governorate || 'عمان').trim(),
      role: accountRole,
      clinicId,
      createdAt: now,
      passwordHash: hashPassword(password),
    };

    db.users.unshift(newUser);
    saveDb(db);

    const token = createSessionToken(newUser, db.sessionSecret);
    res.status(201).json({
      token,
      user: sanitizeUser(newUser),
    });
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };
    const user = req.currentUser!;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'يرجى إدخال كلمة المرور الحالية وكلمة مرور جديدة (6 خانات على الأقل)' });
      return;
    }
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة' });
      return;
    }

    const db = getDb();
    const target = db.users.find((u) => u.id === user.id)!;
    target.passwordHash = hashPassword(newPassword);
    target.mustChangePassword = false;

    const now = new Date().toISOString();
    db.auditLogs.unshift({
      id: `aud-${crypto.randomBytes(4).toString('hex')}`,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'تحديث كلمة المرور',
      targetType: 'security',
      targetId: user.id,
      details: 'تم تغيير كلمة مرور الحساب بنجاح',
      createdAt: now,
    });
    saveDb(db);
    res.json({ ok: true, user: sanitizeUser(target) });
  });

  app.get('/api/state', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = req.currentUser!;

    const userNotifications = db.notifications.filter(
      (n) =>
        n.targetRole === 'all' ||
        (n.targetRole === user.role && (!n.targetUserId || n.targetUserId === user.id))
    );

    if (user.role === 'admin') {
      res.json({
        user: sanitizeUser(user),
        clinics: db.clinics,
        offers: db.offers,
        subscriptions: db.subscriptions,
        cards: db.cards,
        redemptions: db.redemptions,
        notifications: userNotifications,
        auditLogs: db.auditLogs,
        citizens: db.users.filter((u) => u.role === 'citizen').map(sanitizeUser),
        lastBackupAt: db.lastBackupAt,
      });
      return;
    }

    if (user.role === 'clinic') {
      const clinicOffers = db.offers.filter((o) => o.clinicId === user.clinicId);
      const clinicRedemptions = db.redemptions.filter((r) => r.clinicId === user.clinicId);
      const myClinic = db.clinics.filter((c) => c.id === user.clinicId);
      res.json({
        user: sanitizeUser(user),
        clinics: myClinic,
        offers: clinicOffers,
        subscriptions: [],
        cards: [],
        redemptions: clinicRedemptions,
        notifications: userNotifications,
        auditLogs: [],
        citizens: [],
      });
      return;
    }

    const mySubscriptions = db.subscriptions.filter((s) => s.citizenId === user.id);
    const myCards = db.cards.filter((c) => c.citizenId === user.id);
    const myRedemptions = db.redemptions.filter((r) => r.citizenId === user.id);
    const activeClinics = db.clinics.filter((c) => c.status === 'active');
    const approvedOffers = db.offers.filter((o) => o.status === 'approved');

    res.json({
      user: sanitizeUser(user),
      clinics: activeClinics,
      offers: approvedOffers,
      subscriptions: mySubscriptions,
      cards: myCards,
      redemptions: myRedemptions,
      notifications: userNotifications,
      auditLogs: [],
      citizens: [],
    });
  });

  app.post('/api/subscriptions', requireAuth, requireRole('citizen'), (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const { bankName, transferReference, senderName, transferDate, receiptImageUrl, notes } =
      req.body as {
        bankName?: string;
        transferReference?: string;
        senderName?: string;
        transferDate?: string;
        receiptImageUrl?: string;
        notes?: string;
      };

    const validation = validateBankTransferInput({
      bankName: bankName || '',
      transferReference: transferReference || '',
      senderName: senderName || '',
      amountJod: ANNUAL_SUBSCRIPTION_JOD,
      receiptImageUrl: receiptImageUrl || '',
    });

    if (!validation.valid) {
      res.status(400).json({ error: validation.errors[0], errors: validation.errors });
      return;
    }

    const db = getDb();
    const now = new Date().toISOString();
    const subId = `sub-${crypto.randomBytes(4).toString('hex')}`;

    const created = {
      id: subId,
      citizenId: user.id,
      citizenName: user.fullName,
      citizenPhone: user.phone,
      nationalId: user.nationalId || '9900000000',
      amountJod: ANNUAL_SUBSCRIPTION_JOD,
      bankName: bankName!.trim(),
      transferReference: transferReference!.trim(),
      senderName: senderName!.trim(),
      transferDate: (transferDate || now.slice(0, 10)).trim(),
      receiptImageUrl: receiptImageUrl!.trim(),
      notes: notes?.trim(),
      status: 'pending' as const,
      createdAt: now,
    };

    db.subscriptions.unshift(created);
    db.notifications.unshift({
      id: `not-${crypto.randomBytes(4).toString('hex')}`,
      targetRole: 'admin',
      title: 'إيصال تحويل بنكي جديد بانتظار المراجعة',
      message: `أرسل ${user.fullName} إيصال تحويل بقيمة ${ANNUAL_SUBSCRIPTION_JOD} د.أ (مرجع: ${created.transferReference}).`,
      category: 'subscription',
      isRead: false,
      createdAt: now,
    });

    saveDb(db);
    res.status(201).json(created);
  });

  app.post(
    '/api/subscriptions/:id/review',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const { decision, rejectionReason } = req.body as {
        decision?: 'approved' | 'rejected';
        rejectionReason?: string;
      };
      if (decision !== 'approved' && decision !== 'rejected') {
        res.status(400).json({ error: 'قرار المراجعة غير صالح' });
        return;
      }

      const db = getDb();
      const sub = db.subscriptions.find((s) => s.id === req.params.id);
      if (!sub) {
        res.status(404).json({ error: 'طلب الاشتراك غير موجود' });
        return;
      }

      if (decision === 'rejected' && !rejectionReason?.trim()) {
        res.status(400).json({ error: 'يرجى كتابة سبب رفض الإيصال لتنبيه المواطن' });
        return;
      }

      const now = new Date().toISOString();
      sub.status = decision;
      sub.reviewedBy = req.currentUser!.fullName;
      sub.reviewedAt = now;
      sub.rejectionReason = decision === 'rejected' ? rejectionReason!.trim() : undefined;

      if (decision === 'approved') {
        const citizen = db.users.find((u) => u.id === sub.citizenId);
        let card = db.cards.find((c) => c.citizenId === sub.citizenId);
        const expiresAt = calculateSubscriptionExpiry(now);

        if (card) {
          card.status = 'active';
          card.issuedAt = now;
          card.expiresAt = expiresAt;
        } else {
          const cardNumber = generateNextCardNumber(db.cards);
          const qrToken = crypto.randomBytes(6).toString('hex');
          card = {
            id: `crd-${crypto.randomBytes(4).toString('hex')}`,
            citizenId: sub.citizenId,
            citizenName: sub.citizenName,
            nationalId: sub.nationalId,
            governorate: citizen?.governorate || 'عمان',
            cardNumber,
            qrToken,
            qrPayload: buildQrPayload(cardNumber, qrToken),
            status: 'active',
            issuedAt: now,
            expiresAt,
          };
          db.cards.unshift(card);
        }

        db.notifications.unshift({
          id: `not-${crypto.randomBytes(4).toString('hex')}`,
          targetRole: 'citizen',
          targetUserId: sub.citizenId,
          title: 'تم اعتماد اشتراكك وإصدار بطاقة JMC الإلكترونية',
          message: `تم التحقق من الحوالة (${sub.transferReference}) وتفعيل البطاقة رقم ${card.cardNumber} لمدة سنة كاملة.`,
          category: 'card',
          isRead: false,
          createdAt: now,
        });

        db.auditLogs.unshift({
          id: `aud-${crypto.randomBytes(4).toString('hex')}`,
          actorId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: 'admin',
          action: 'اعتماد اشتراك وإصدار بطاقة QR',
          targetType: 'subscription',
          targetId: sub.id,
          details: `اعتماد حوالة ${sub.transferReference} (${sub.amountJod} د.أ) وتفعيل البطاقة ${card.cardNumber}`,
          createdAt: now,
        });
      } else {
        db.notifications.unshift({
          id: `not-${crypto.randomBytes(4).toString('hex')}`,
          targetRole: 'citizen',
          targetUserId: sub.citizenId,
          title: 'يرجى مراجعة إيصال التحويل البنكي',
          message: `تم رفض الإيصال (${sub.transferReference}): ${sub.rejectionReason}`,
          category: 'subscription',
          isRead: false,
          createdAt: now,
        });

        db.auditLogs.unshift({
          id: `aud-${crypto.randomBytes(4).toString('hex')}`,
          actorId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: 'admin',
          action: 'رفض إيصال تحويل بنكي',
          targetType: 'subscription',
          targetId: sub.id,
          details: `رفض حوالة ${sub.transferReference}: ${sub.rejectionReason}`,
          createdAt: now,
        });
      }

      saveDb(db);
      res.json({ subscription: sub });
    }
  );

  app.post('/api/cards/:id/status', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
    const { status } = req.body as { status?: 'active' | 'suspended' };
    if (status !== 'active' && status !== 'suspended') {
      res.status(400).json({ error: 'حالة البطاقة غير صالحة' });
      return;
    }

    const db = getDb();
    const card = db.cards.find((c) => c.id === req.params.id);
    if (!card) {
      res.status(404).json({ error: 'البطاقة غير موجودة' });
      return;
    }

    card.status = status;
    const now = new Date().toISOString();
    db.auditLogs.unshift({
      id: `aud-${crypto.randomBytes(4).toString('hex')}`,
      actorId: req.currentUser!.id,
      actorName: req.currentUser!.fullName,
      actorRole: 'admin',
      action: status === 'active' ? 'إعادة تفعيل بطاقة' : 'إيقاف بطاقة إلكترونية',
      targetType: 'card',
      targetId: card.id,
      details: `تغيير حالة البطاقة ${card.cardNumber} إلى ${status === 'active' ? 'فعالة' : 'موقوفة'}`,
      createdAt: now,
    });
    saveDb(db);
    res.json(card);
  });

  app.post('/api/offers', requireAuth, requireRole('clinic', 'admin'), (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const { clinicId, title, specialty, description, discountPercent, originalPriceJod } =
      req.body as {
        clinicId?: string;
        title?: string;
        specialty?: string;
        description?: string;
        discountPercent?: number;
        originalPriceJod?: number;
      };

    const resolvedClinicId = user.role === 'clinic' ? user.clinicId : clinicId;
    const db = getDb();
    const clinic = db.clinics.find((c) => c.id === resolvedClinicId);
    if (!clinic) {
      res.status(400).json({ error: 'يرجى تحديد عيادة معتمدة' });
      return;
    }
    if (clinic.status !== 'active') {
      res.status(403).json({ error: 'لا يمكن إضافة عروض لعيادة غير مفعلة من الإدارة' });
      return;
    }

    const validation = validateOfferInput({
      title: title || '',
      specialty: specialty || clinic.specialty,
      description: description || '',
      discountPercent: Number(discountPercent),
      originalPriceJod: Number(originalPriceJod),
    });

    if (!validation.valid) {
      res.status(400).json({ error: validation.errors[0], errors: validation.errors });
      return;
    }

    const { finalPrice } = calculateDiscountedPrice(
      Number(originalPriceJod),
      Number(discountPercent)
    );
    const now = new Date().toISOString();
    // Strict rule from prompt: نشر العروض بعد موافقة الإدارة فقط (unless Admin explicitly creates and approves, or let's require pending for clinic)
    const initialStatus = user.role === 'admin' ? 'approved' : 'pending';

    const newOffer: MedicalOffer = {
      id: `off-${crypto.randomBytes(4).toString('hex')}`,
      clinicId: clinic.id,
      clinicName: clinic.name,
      specialty: (specialty || clinic.specialty).trim(),
      governorate: clinic.governorate,
      title: title!.trim(),
      description: description!.trim(),
      discountPercent: Number(discountPercent),
      originalPriceJod: Number(originalPriceJod),
      discountedPriceJod: finalPrice,
      status: initialStatus,
      createdAt: now,
      approvedAt: initialStatus === 'approved' ? now : undefined,
    };

    db.offers.unshift(newOffer);
    if (initialStatus === 'pending') {
      db.notifications.unshift({
        id: `not-${crypto.randomBytes(4).toString('hex')}`,
        targetRole: 'admin',
        title: 'عرض طبي جديد بانتظار الموافقة',
        message: `أضافت "${clinic.name}" عرض "${newOffer.title}" بخصم ${newOffer.discountPercent}%.`,
        category: 'offer',
        isRead: false,
        createdAt: now,
      });
    }

    saveDb(db);
    res.status(201).json(newOffer);
  });

  app.post('/api/offers/:id/review', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
    const { decision, rejectionReason } = req.body as {
      decision?: 'approved' | 'rejected';
      rejectionReason?: string;
    };
    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'قرار المراجعة غير صالح' });
      return;
    }

    const db = getDb();
    const offer = db.offers.find((o) => o.id === req.params.id);
    if (!offer) {
      res.status(404).json({ error: 'العرض غير موجود' });
      return;
    }

    const now = new Date().toISOString();
    offer.status = decision;
    offer.approvedAt = decision === 'approved' ? now : undefined;
    offer.rejectionReason = decision === 'rejected' ? (rejectionReason || 'لا يطابق سياسة الخصومات').trim() : undefined;

    const clinicUser = db.users.find((u) => u.clinicId === offer.clinicId);
    if (clinicUser) {
      db.notifications.unshift({
        id: `not-${crypto.randomBytes(4).toString('hex')}`,
        targetRole: 'clinic',
        targetUserId: clinicUser.id,
        title: decision === 'approved' ? 'تمت الموافقة ونشر العرض الطبي' : 'تم رفض نشر العرض الطبي',
        message:
          decision === 'approved'
            ? `أصبح عرض "${offer.title}" متاحاً الآن لجميع المشتركين.`
            : `تم رفض عرض "${offer.title}": ${offer.rejectionReason}`,
        category: 'offer',
        isRead: false,
        createdAt: now,
      });
    }

    db.auditLogs.unshift({
      id: `aud-${crypto.randomBytes(4).toString('hex')}`,
      actorId: req.currentUser!.id,
      actorName: req.currentUser!.fullName,
      actorRole: 'admin',
      action: decision === 'approved' ? 'اعتماد ونشر عرض طبي' : 'رفض عرض طبي',
      targetType: 'offer',
      targetId: offer.id,
      details: `${decision === 'approved' ? 'نشر' : 'رفض'} عرض "${offer.title}" (${offer.clinicName})`,
      createdAt: now,
    });

    saveDb(db);
    res.json(offer);
  });

  app.post('/api/clinics', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
    const { name, specialty, governorate, address, phone, licenseNumber, email, password } =
      req.body as {
        name?: string;
        specialty?: string;
        governorate?: string;
        address?: string;
        phone?: string;
        licenseNumber?: string;
        email?: string;
        password?: string;
      };

    if (!name?.trim() || !specialty?.trim() || !phone?.trim() || !licenseNumber?.trim()) {
      res.status(400).json({ error: 'يرجى تعبئة كافة بيانات العيادة المطلوبة' });
      return;
    }

    const db = getDb();
    const now = new Date().toISOString();
    const clinicId = `cln-${crypto.randomBytes(4).toString('hex')}`;
    const clinic: Clinic = {
      id: clinicId,
      name: name.trim(),
      specialty: specialty.trim(),
      governorate: (governorate || 'عمان').trim(),
      address: (address || 'عمان').trim(),
      phone: phone.trim(),
      licenseNumber: licenseNumber.trim(),
      status: 'active',
      createdAt: now,
    };

    db.clinics.unshift(clinic);

    if (email?.trim() && password?.trim()) {
      const normalized = email.trim().toLowerCase();
      if (!db.users.some((u) => u.email.toLowerCase() === normalized)) {
        db.users.unshift({
          id: `usr-${crypto.randomBytes(4).toString('hex')}`,
          username: normalized.split('@')[0],
          email: normalized,
          fullName: clinic.name,
          phone: clinic.phone,
          governorate: clinic.governorate,
          role: 'clinic',
          clinicId,
          createdAt: now,
          passwordHash: hashPassword(password.trim()),
        });
      }
    }

    db.auditLogs.unshift({
      id: `aud-${crypto.randomBytes(4).toString('hex')}`,
      actorId: req.currentUser!.id,
      actorName: req.currentUser!.fullName,
      actorRole: 'admin',
      action: 'إضافة وتفعيل عيادة جديدة',
      targetType: 'clinic',
      targetId: clinicId,
      details: `تم اعتماد وإضافة "${clinic.name}" (${clinic.governorate})`,
      createdAt: now,
    });

    saveDb(db);
    res.status(201).json(clinic);
  });

  app.post('/api/clinics/:id/status', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
    const { status } = req.body as { status?: 'active' | 'suspended' };
    if (status !== 'active' && status !== 'suspended') {
      res.status(400).json({ error: 'حالة العيادة غير صالحة' });
      return;
    }
    const db = getDb();
    const clinic = db.clinics.find((c) => c.id === req.params.id);
    if (!clinic) {
      res.status(404).json({ error: 'العيادة غير موجودة' });
      return;
    }

    clinic.status = status;
    const now = new Date().toISOString();
    db.auditLogs.unshift({
      id: `aud-${crypto.randomBytes(4).toString('hex')}`,
      actorId: req.currentUser!.id,
      actorName: req.currentUser!.fullName,
      actorRole: 'admin',
      action: status === 'active' ? 'تفعيل عيادة' : 'تعليق عيادة',
      targetType: 'clinic',
      targetId: clinic.id,
      details: `تحديث حالة "${clinic.name}" إلى ${status === 'active' ? 'مفعلة' : 'موقوفة'}`,
      createdAt: now,
    });

    saveDb(db);
    res.json(clinic);
  });

  app.post('/api/verify-qr', requireAuth, requireRole('clinic', 'admin'), (req: AuthenticatedRequest, res) => {
    const { code } = req.body as { code?: string };
    const parsed = parseQrPayload(code || '');
    if (!parsed.valid || !parsed.cardNumber) {
      res.status(400).json({ valid: false, reason: parsed.reason || 'رمز غير صالح' });
      return;
    }

    const db = getDb();
    const card = db.cards.find((c) => c.cardNumber.toUpperCase() === parsed.cardNumber!.toUpperCase());
    if (!card) {
      res.status(404).json({ valid: false, reason: 'لم يتم العثور على بطاقة بهذا الرقم' });
      return;
    }

    if (parsed.lookupMode === 'qr' && card.qrToken !== parsed.qrToken) {
      res.status(400).json({ valid: false, reason: 'توقيع رمز QR غير مطابق للبطاقة الصادرة' });
      return;
    }

    const active = isCardActive(card);
    const eligibleOffers = db.offers.filter(
      (o) =>
        o.status === 'approved' &&
        (req.currentUser!.role === 'admin' || o.clinicId === req.currentUser!.clinicId)
    );

    res.json({
      valid: active,
      reason: active
        ? 'البطاقة سارية المفعول ومعتمدة للاستفادة من الخصومات'
        : card.status === 'suspended'
        ? 'هذه البطاقة موقوفة من قبل الإدارة'
        : 'انتهت صلاحية الاشتراك السنوي لهذه البطاقة',
      card,
      eligibleOffers,
    });
  });

  app.post('/api/redemptions', requireAuth, requireRole('clinic'), (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const { cardId, offerId, originalAmountJod } = req.body as {
      cardId?: string;
      offerId?: string;
      originalAmountJod?: number;
    };

    const db = getDb();
    const card = db.cards.find((c) => c.id === cardId);
    if (!card || !isCardActive(card)) {
      res.status(400).json({ error: 'البطاقة غير فعالة أو منتهية الصلاحية' });
      return;
    }

    const offer = db.offers.find(
      (o) => o.id === offerId && o.clinicId === user.clinicId && o.status === 'approved'
    );
    if (!offer) {
      res.status(400).json({ error: 'العرض المختار غير معتمد لهذه العيادة' });
      return;
    }

    const amount = Number(originalAmountJod) > 0 ? Number(originalAmountJod) : offer.originalPriceJod;
    const { finalPrice, savedAmount } = calculateDiscountedPrice(amount, offer.discountPercent);
    const clinic = db.clinics.find((c) => c.id === user.clinicId);
    const now = new Date().toISOString();

    const record: DiscountRedemption = {
      id: `red-${crypto.randomBytes(4).toString('hex')}`,
      cardId: card.id,
      cardNumber: card.cardNumber,
      citizenId: card.citizenId,
      citizenName: card.citizenName,
      clinicId: offer.clinicId,
      clinicName: clinic?.name || offer.clinicName,
      offerId: offer.id,
      offerTitle: offer.title,
      originalAmountJod: amount,
      discountPercent: offer.discountPercent,
      finalAmountJod: finalPrice,
      savedAmountJod: savedAmount,
      redeemedAt: now,
    };

    db.redemptions.unshift(record);
    db.notifications.unshift({
      id: `not-${crypto.randomBytes(4).toString('hex')}`,
      targetRole: 'citizen',
      targetUserId: card.citizenId,
      title: 'تم تسجيل استخدام خصم طبي بنجاح',
      message: `تم تطبيق خصم ${offer.discountPercent}% في ${record.clinicName} — وفرت ${savedAmount.toFixed(2)} د.أ.`,
      category: 'card',
      isRead: false,
      createdAt: now,
    });

    saveDb(db);
    res.status(201).json(record);
  });

  app.post('/api/notifications/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.currentUser!;
    const db = getDb();
    for (const n of db.notifications) {
      if (
        n.targetRole === 'all' ||
        (n.targetRole === user.role && (!n.targetUserId || n.targetUserId === user.id))
      ) {
        n.isRead = true;
      }
    }
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/notifications/broadcast', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
    const { targetRole, title, message } = req.body as {
      targetRole?: 'all' | 'clinic' | 'citizen';
      title?: string;
      message?: string;
    };
    if (!title?.trim() || !message?.trim()) {
      res.status(400).json({ error: 'يرجى إدخال عنوان ونص الإشعار' });
      return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    const notification: PlatformNotification = {
      id: `not-${crypto.randomBytes(4).toString('hex')}`,
      targetRole: targetRole || 'all',
      title: title.trim(),
      message: message.trim(),
      category: 'announcement',
      isRead: false,
      createdAt: now,
    };
    db.notifications.unshift(notification);
    saveDb(db);
    res.status(201).json(notification);
  });

  app.get('/api/admin/backup', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const now = new Date().toISOString();
    db.lastBackupAt = now;
    db.auditLogs.unshift({
      id: `aud-${crypto.randomBytes(4).toString('hex')}`,
      actorId: req.currentUser!.id,
      actorName: req.currentUser!.fullName,
      actorRole: 'admin',
      action: 'إنشاء نسخة احتياطية كاملة',
      targetType: 'backup',
      targetId: 'jmc-db',
      details: 'تم تصدير النسخة الاحتياطية الكاملة لقاعدة بيانات المنصة بصيغة JSON',
      createdAt: now,
    });
    saveDb(db);

    const safeSnapshot = {
      exportedAt: now,
      platform: 'JMC Medical Platform',
      users: db.users.map(sanitizeUser),
      clinics: db.clinics,
      offers: db.offers,
      subscriptions: db.subscriptions,
      cards: db.cards,
      redemptions: db.redemptions,
      notifications: db.notifications,
      auditLogs: db.auditLogs,
    };

    res.json(safeSnapshot);
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'نقطة الاتصال غير موجودة' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api')) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: number }).status) || 500
          : 500;
      const msg =
        status === 413
          ? 'حجم صورة الإيصال كبير جداً، يرجى اختيار صورة أصغر من 8 ميجابايت'
          : 'حدث خطأ داخلي في الخادم أثناء معالجة الطلب';
      res.status(status).json({ error: msg });
      return;
    }
    next(err);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JMC Medical Platform server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
