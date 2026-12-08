import type {
  Clinic,
  DiscountRedemption,
  ElectronicCard,
  MedicalOffer,
  PlatformNotification,
  PlatformStateResponse,
  SubscriptionPayment,
  UserAccount,
} from '../types/jmc';

import { executeLocalRequest } from './localEngine';

const TOKEN_STORAGE_KEY = 'jmc_auth_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const method = (options.method || 'GET').toUpperCase();
  const bodyRaw = typeof options.body === 'string' ? options.body : undefined;

  // If current session token was issued by local static preview engine, keep using it
  if (token && token.startsWith('local:')) {
    return executeLocalRequest(path, method, bodyRaw, token) as T;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await fetch(path, { ...options, headers });
    const contentType = res.headers.get('content-type') || '';

    if (!contentType.includes('application/json')) {
      // Static hosting (e.g. Shared Preview CDN without Express server) returned HTML/text
      return executeLocalRequest(path, method, bodyRaw, token) as T;
    }

    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      const message = typeof data.error === 'string' ? data.error : 'حدث خطأ أثناء تنفيذ الطلب';
      throw new Error(message);
    }
    return data as T;
  } catch (err) {
    // Network unreachable -> fall back to local static preview engine
    if (err instanceof TypeError) {
      return executeLocalRequest(path, method, bodyRaw, token) as T;
    }
    throw err;
  }
}

export interface PublicOverviewResponse {
  clinics: Clinic[];
  offers: MedicalOffer[];
  stats: {
    activeClinicsCount: number;
    approvedOffersCount: number;
    activeCardsCount: number;
    annualFeeJod: number;
  };
}

export interface AdminStateResponse extends PlatformStateResponse {
  lastBackupAt: string | null;
}

export interface VerifyQrResponse {
  valid: boolean;
  reason: string;
  card?: ElectronicCard;
  eligibleOffers?: MedicalOffer[];
}

export const jmcApi = {
  getPublicOverview: () => request<PublicOverviewResponse>('/api/public/overview'),

  login: (identifier: string, password: string) =>
    request<{ token: string; user: UserAccount }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),

  register: (payload: {
    fullName: string;
    email: string;
    phone: string;
    nationalId?: string;
    governorate: string;
    password: string;
    role: 'citizen' | 'clinic';
    clinicName?: string;
    specialty?: string;
    address?: string;
    licenseNumber?: string;
    acceptedTerms: boolean;
  }) =>
    request<{ token: string; user: UserAccount }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean; user: UserAccount }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  getState: () => request<AdminStateResponse>('/api/state'),

  submitSubscription: (payload: {
    bankName: string;
    transferReference: string;
    senderName: string;
    transferDate: string;
    receiptImageUrl: string;
    notes?: string;
  }) =>
    request<SubscriptionPayment>('/api/subscriptions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reviewSubscription: (id: string, decision: 'approved' | 'rejected', rejectionReason?: string) =>
    request<{ subscription: SubscriptionPayment }>(`/api/subscriptions/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, rejectionReason }),
    }),

  toggleCardStatus: (id: string, status: 'active' | 'suspended') =>
    request<ElectronicCard>(`/api/cards/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),

  createOffer: (payload: {
    clinicId?: string;
    title: string;
    specialty: string;
    description: string;
    discountPercent: number;
    originalPriceJod: number;
  }) =>
    request<MedicalOffer>('/api/offers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reviewOffer: (id: string, decision: 'approved' | 'rejected', rejectionReason?: string) =>
    request<MedicalOffer>(`/api/offers/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ decision, rejectionReason }),
    }),

  createClinic: (payload: {
    name: string;
    specialty: string;
    governorate: string;
    address: string;
    phone: string;
    licenseNumber: string;
    email?: string;
    password?: string;
  }) =>
    request<Clinic>('/api/clinics', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleClinicStatus: (id: string, status: 'active' | 'suspended') =>
    request<Clinic>(`/api/clinics/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),

  verifyQr: (code: string) =>
    request<VerifyQrResponse>('/api/verify-qr', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  recordRedemption: (payload: {
    cardId: string;
    offerId: string;
    originalAmountJod: number;
  }) =>
    request<DiscountRedemption>('/api/redemptions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  markNotificationsRead: () =>
    request<{ ok: boolean }>('/api/notifications/read', {
      method: 'POST',
    }),

  broadcastNotification: (payload: {
    targetRole: 'all' | 'clinic' | 'citizen';
    title: string;
    message: string;
  }) =>
    request<PlatformNotification>('/api/notifications/broadcast', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  downloadBackup: () => request<Record<string, unknown>>('/api/admin/backup'),
};
