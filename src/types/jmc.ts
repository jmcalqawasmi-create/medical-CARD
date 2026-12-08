export type UserRole = 'admin' | 'clinic' | 'citizen';

export type SubscriptionStatus = 'pending' | 'approved' | 'rejected';
export type CardStatus = 'active' | 'suspended' | 'expired';
export type OfferStatus = 'pending' | 'approved' | 'rejected';
export type ClinicStatus = 'active' | 'pending' | 'suspended';

export interface UserAccount {
  id: string;
  username: string;
  email: string;
  fullName: string;
  phone: string;
  nationalId?: string;
  governorate: string;
  role: UserRole;
  clinicId?: string;
  mustChangePassword?: boolean;
  createdAt: string;
}

export interface Clinic {
  id: string;
  name: string;
  specialty: string;
  governorate: string;
  address: string;
  phone: string;
  licenseNumber: string;
  status: ClinicStatus;
  createdAt: string;
}

export interface MedicalOffer {
  id: string;
  clinicId: string;
  clinicName: string;
  specialty: string;
  governorate: string;
  title: string;
  description: string;
  discountPercent: number;
  originalPriceJod: number;
  discountedPriceJod: number;
  status: OfferStatus;
  rejectionReason?: string;
  createdAt: string;
  approvedAt?: string;
}

export interface SubscriptionPayment {
  id: string;
  citizenId: string;
  citizenName: string;
  citizenPhone: string;
  nationalId: string;
  amountJod: number;
  bankName: string;
  transferReference: string;
  senderName: string;
  transferDate: string;
  receiptImageUrl: string;
  notes?: string;
  status: SubscriptionStatus;
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface ElectronicCard {
  id: string;
  citizenId: string;
  citizenName: string;
  nationalId: string;
  governorate: string;
  cardNumber: string;
  qrToken: string;
  qrPayload: string;
  status: CardStatus;
  issuedAt: string;
  expiresAt: string;
}

export interface DiscountRedemption {
  id: string;
  cardId: string;
  cardNumber: string;
  citizenId: string;
  citizenName: string;
  clinicId: string;
  clinicName: string;
  offerId: string;
  offerTitle: string;
  originalAmountJod: number;
  discountPercent: number;
  finalAmountJod: number;
  savedAmountJod: number;
  redeemedAt: string;
}

export interface PlatformNotification {
  id: string;
  targetRole: UserRole | 'all';
  targetUserId?: string;
  title: string;
  message: string;
  category: 'subscription' | 'offer' | 'card' | 'security' | 'announcement';
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType: 'subscription' | 'offer' | 'clinic' | 'card' | 'security' | 'backup';
  targetId: string;
  details: string;
  createdAt: string;
}

export interface PlatformStateResponse {
  user: UserAccount;
  clinics: Clinic[];
  offers: MedicalOffer[];
  subscriptions: SubscriptionPayment[];
  cards: ElectronicCard[];
  redemptions: DiscountRedemption[];
  notifications: PlatformNotification[];
  auditLogs: AuditLogEntry[];
  citizens: UserAccount[];
}
