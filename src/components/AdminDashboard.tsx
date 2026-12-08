import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  FileSpreadsheet,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  QrCode,
  ReceiptText,
  Send,
  Shield,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { computeFinancialSummary } from '../domain/jmcRules';
import { jmcApi, type AdminStateResponse } from '../services/api';
import type { ElectronicCard, SubscriptionPayment } from '../types/jmc';
import {
  formatArabicDate,
  formatArabicDateTime,
  formatJod,
  JORDAN_GOVERNORATES,
  maskNationalId,
  MEDICAL_SPECIALTIES,
} from '../utils/formatters';
import type { LegalDocumentType } from './LegalModal';
import { QrCodeImage } from './QrCodeImage';

type AdminTab =
  | 'overview'
  | 'subscriptions'
  | 'clinics_offers'
  | 'citizens_cards'
  | 'reports'
  | 'notifications'
  | 'security';

interface AdminDashboardProps {
  state: AdminStateResponse;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
  onOpenLegal: (doc: LegalDocumentType) => void;
}

export function AdminDashboard({
  state,
  onRefresh,
  onLogout,
  onOpenLegal,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Subscriptions filters & receipt modal
  const [subFilter, setSubFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [previewReceipt, setPreviewReceipt] = useState<SubscriptionPayment | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Offers & Clinics
  const [offerFilter, setOfferFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [offerRejectReason, setOfferRejectReason] = useState<Record<string, string>>({});
  const [showAddClinic, setShowAddClinic] = useState(false);
  const [newClinic, setNewClinic] = useState({
    name: '',
    specialty: MEDICAL_SPECIALTIES[0],
    governorate: 'عمان',
    address: '',
    phone: '',
    licenseNumber: '',
    email: '',
    password: '',
  });

  // Citizens & Cards
  const [cardSearch, setCardSearch] = useState('');
  const [previewCard, setPreviewCard] = useState<ElectronicCard | null>(null);

  // Notifications broadcast
  const [broadcastTarget, setBroadcastTarget] = useState<'all' | 'citizen' | 'clinic'>('all');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');

  // Security password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const summary = useMemo(
    () =>
      computeFinancialSummary(
        state.subscriptions,
        state.redemptions,
        state.cards,
        state.clinics,
        state.offers
      ),
    [state]
  );

  const unreadCount = useMemo(
    () => state.notifications.filter((n) => !n.isRead).length,
    [state.notifications]
  );

  const filteredSubscriptions = useMemo(() => {
    if (subFilter === 'all') return state.subscriptions;
    return state.subscriptions.filter((s) => s.status === subFilter);
  }, [state.subscriptions, subFilter]);

  const filteredOffers = useMemo(() => {
    if (offerFilter === 'all') return state.offers;
    return state.offers.filter((o) => o.status === offerFilter);
  }, [state.offers, offerFilter]);

  const filteredCards = useMemo(() => {
    const q = cardSearch.trim().toLowerCase();
    if (!q) return state.cards;
    return state.cards.filter(
      (c) =>
        c.citizenName.toLowerCase().includes(q) ||
        c.cardNumber.toLowerCase().includes(q) ||
        c.nationalId.includes(q)
    );
  }, [state.cards, cardSearch]);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
  };

  const handleReviewSubscription = async (
    sub: SubscriptionPayment,
    decision: 'approved' | 'rejected'
  ) => {
    if (decision === 'rejected' && !rejectReason.trim()) {
      showToast('err', 'يرجى كتابة سبب الرفض قبل رفض الإيصال.');
      return;
    }
    setBusyId(sub.id);
    try {
      await jmcApi.reviewSubscription(sub.id, decision, rejectReason.trim() || undefined);
      setPreviewReceipt(null);
      setRejectReason('');
      await onRefresh();
      showToast(
        'ok',
        decision === 'approved'
          ? `تم اعتماد اشتراك ${sub.citizenName} وإصدار بطاقة QR بنجاح.`
          : `تم رفض إيصال ${sub.citizenName} وإرسال إشعار للمواطن.`
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'تعذر تنفيذ المراجعة');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewOffer = async (offerId: string, decision: 'approved' | 'rejected') => {
    setBusyId(offerId);
    try {
      await jmcApi.reviewOffer(offerId, decision, offerRejectReason[offerId]);
      await onRefresh();
      showToast(
        'ok',
        decision === 'approved'
          ? 'تمت الموافقة على العرض الطبي ونشره للمواطنين.'
          : 'تم رفض العرض الطبي وإشعار العيادة.'
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'تعذر تحديث حالة العرض');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleClinic = async (clinicId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'active' ? 'suspended' : 'active';
    setBusyId(clinicId);
    try {
      await jmcApi.toggleClinicStatus(clinicId, nextStatus);
      await onRefresh();
      showToast('ok', nextStatus === 'active' ? 'تم تفعيل العيادة بنجاح.' : 'تم تعليق العيادة.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'تعذر تحديث حالة العيادة');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateClinic = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create-clinic');
    try {
      await jmcApi.createClinic(newClinic);
      setNewClinic({
        name: '',
        specialty: MEDICAL_SPECIALTIES[0],
        governorate: 'عمان',
        address: '',
        phone: '',
        licenseNumber: '',
        email: '',
        password: '',
      });
      setShowAddClinic(false);
      await onRefresh();
      showToast('ok', 'تمت إضافة العيادة واعتمادها في شبكة JMC.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'تعذر إضافة العيادة');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleCard = async (card: ElectronicCard) => {
    const nextStatus = card.status === 'active' ? 'suspended' : 'active';
    setBusyId(card.id);
    try {
      await jmcApi.toggleCardStatus(card.id, nextStatus);
      await onRefresh();
      showToast(
        'ok',
        nextStatus === 'active'
          ? `تم إعادة تفعيل البطاقة ${card.cardNumber}.`
          : `تم إيقاف البطاقة ${card.cardNumber}.`
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'تعذر تحديث حالة البطاقة');
    } finally {
      setBusyId(null);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('broadcast');
    try {
      await jmcApi.broadcastNotification({
        targetRole: broadcastTarget,
        title: broadcastTitle,
        message: broadcastMessage,
      });
      setBroadcastTitle('');
      setBroadcastMessage('');
      await onRefresh();
      showToast('ok', 'تم إرسال الإشعار التعميمي بنجاح.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'تعذر إرسال الإشعار');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkNotificationsRead = async () => {
    await jmcApi.markNotificationsRead();
    await onRefresh();
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast('err', 'كلمة المرور الجديدة وتأكيدها غير متطابقين.');
      return;
    }
    setBusyId('change-password');
    try {
      await jmcApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await onRefresh();
      showToast('ok', 'تم تحديث كلمة مرور الإدارة بنجاح وتوثيق العملية في سجل التدقيق.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'تعذر تحديث كلمة المرور');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadJsonBackup = async () => {
    setBusyId('backup');
    try {
      const snapshot = await jmcApi.downloadBackup();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jmc-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      await onRefresh();
      showToast('ok', 'تم تنزيل النسخة الاحتياطية الكاملة بصيغة JSON.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'تعذر إنشاء النسخة الاحتياطية');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportFinancialCsv = () => {
    const rows: string[][] = [
      ['رقم المرجع', 'اسم المواطن', 'البنك', 'المبلغ (د.أ)', 'الحالة', 'تاريخ التحويل'],
      ...state.subscriptions.map((s) => [
        s.transferReference,
        s.citizenName,
        s.bankName,
        s.amountJod.toFixed(2),
        s.status === 'approved' ? 'معتمد' : s.status === 'pending' ? 'قيد المراجعة' : 'مرفوض',
        s.transferDate,
      ]),
    ];
    const csvContent =
      '\uFEFF' +
      rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jmc-financial-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('ok', 'تم تصدير التقرير المالي بصيغة CSV.');
  };

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'overview', label: 'نظرة عامة والتحليلات', icon: LayoutDashboard },
    {
      id: 'subscriptions',
      label: 'إيصالات التحويل والاشتراكات',
      icon: ReceiptText,
      badge: summary.pendingSubscriptionsCount,
    },
    {
      id: 'clinics_offers',
      label: 'العيادات والعروض الطبية',
      icon: Building2,
      badge: summary.pendingOffersCount,
    },
    { id: 'citizens_cards', label: 'المواطنون وبطاقات QR', icon: CreditCard },
    { id: 'reports', label: 'التقارير المالية المتقدمة', icon: BarChart3 },
    { id: 'notifications', label: 'مركز الإشعارات', icon: Bell, badge: unreadCount },
    { id: 'security', label: 'الأمان والنسخ الاحتياطي', icon: Shield },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label || '';

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Sidebar Desktop */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-l border-slate-200 bg-white lg:flex">
        <div>
          <div className="border-b border-slate-200 px-5 py-4">
            <p className="font-display text-lg font-bold text-slate-900">JMC الإدارة المركزية</p>
            <p className="mt-0.5 text-xs text-slate-500">مركز التحكم المالي والطبي</p>
          </div>

          <nav aria-label="قائمة لوحة الإدارة" className="space-y-1 p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-right text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-emerald-800 text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isActive ? 'text-emerald-100' : 'text-amber-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-200 p-4 text-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="text-slate-500 hover:text-slate-900 hover:underline"
            >
              الشروط والأحكام
            </button>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="text-slate-500 hover:text-slate-900 hover:underline"
            >
              الخصوصية
            </button>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            تسجيل الخروج
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-72 bg-white p-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <span className="font-display text-base font-bold">JMC الإدارة</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="إغلاق القائمة"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="mt-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-xs font-semibold ${
                      activeTab === item.id
                        ? 'bg-emerald-800 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="font-mono text-[11px]">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={onLogout}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"
            >
              <LogOut className="h-4 w-4" />
              تسجيل الخروج
            </button>
          </div>
          <button
            type="button"
            aria-label="إغلاق الخلفية"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-slate-950/40"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="فتح قائمة الإدارة"
              className="rounded-lg border border-slate-200 p-2 text-slate-700 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="truncate text-xs text-slate-500">
              <span>مركز التحكم</span>
              <span aria-hidden="true" className="mx-2">/</span>
              <span className="font-semibold text-slate-900">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              aria-label={`الإشعارات (${unreadCount} غير مقروء)`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Bell className="h-3.5 w-3.5" />
              <span className="font-mono tabular-nums">{unreadCount}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJsonBackup}
              disabled={busyId === 'backup'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              نسخة احتياطية
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 sm:p-6">
          {state.user.mustChangePassword && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                <span>
                  تنبيه أمني: الحساب ما زال يستخدم كلمة المرور الأولية. يُنصح بتغيير كلمة المرور فوراً لحماية بيانات المشتركين.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('security')}
                className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-950 whitespace-nowrap shrink-0"
              >
                تغيير كلمة المرور الآن
              </button>
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="إخفاء التنبيه"
                className="text-current opacity-70 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">إجمالي إيرادات الاشتراكات المعتمدة</p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-800">
                    {formatJod(summary.totalCollectedJod)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {summary.approvedSubscriptionsCount} اشتراك سنوي معتمد
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">حوالات بانتظار التحقق المالي</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-700">
                    {summary.pendingSubscriptionsCount}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    بقيمة معلقة {formatJod(summary.pendingVerificationJod)}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">بطاقات QR الفعالة حالياً</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {summary.activeCardsCount}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    في {summary.activeClinicsCount} عيادة ومركز طبي
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">عروض طبية بانتظار الموافقة</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {summary.pendingOffersCount}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    منشور حالياً: {summary.approvedOffersCount} عرض
                  </p>
                </div>
              </div>

              {/* Action Queues Split */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h2 className="text-sm font-bold text-slate-900">
                      إيصالات التحويل البنكي المعلقة
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('subscriptions')}
                      className="text-xs font-semibold text-emerald-800 hover:underline"
                    >
                      عرض الكل
                    </button>
                  </div>

                  {state.subscriptions.filter((s) => s.status === 'pending').length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      تمت مراجعة جميع إيصالات التحويل البنكي.
                    </p>
                  ) : (
                    <div className="mt-3 divide-y divide-slate-100">
                      {state.subscriptions
                        .filter((s) => s.status === 'pending')
                        .slice(0, 4)
                        .map((sub) => (
                          <div
                            key={sub.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3"
                          >
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {sub.citizenName}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {sub.bankName} · مرجع{' '}
                                <span className="font-mono">{sub.transferReference}</span> ·{' '}
                                <span className="font-mono font-semibold text-slate-800">
                                  {formatJod(sub.amountJod)}
                                </span>
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setPreviewReceipt(sub)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap shrink-0"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              مراجعة الإيصال
                            </button>
                          </div>
                        ))}
                    </div>
                  )}
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h2 className="text-sm font-bold text-slate-900">
                      العروض الطبية بانتظار موافقة الإدارة
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('clinics_offers')}
                      className="text-xs font-semibold text-emerald-800 hover:underline"
                    >
                      إدارة العروض
                    </button>
                  </div>

                  {state.offers.filter((o) => o.status === 'pending').length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-500">
                      لا توجد عروض معلقة بانتظار الاعتماد.
                    </p>
                  ) : (
                    <div className="mt-3 divide-y divide-slate-100">
                      {state.offers
                        .filter((o) => o.status === 'pending')
                        .slice(0, 4)
                        .map((offer) => (
                          <div
                            key={offer.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {offer.title}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {offer.clinicName} · خصم {offer.discountPercent}% ·{' '}
                                {formatJod(offer.discountedPriceJod)}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={busyId === offer.id}
                              onClick={() => handleReviewOffer(offer.id, 'approved')}
                              className="rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0"
                            >
                              اعتماد ونشر
                            </button>
                          </div>
                        ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Recent Audit Log Summary */}
              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-bold text-slate-900">أحدث العمليات الموثقة</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('security')}
                    className="text-xs font-semibold text-emerald-800 hover:underline"
                  >
                    سجل التدقيق الكامل
                  </button>
                </div>
                <div className="mt-3 divide-y divide-slate-100">
                  {state.auditLogs.slice(0, 5).map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">{log.action}</span>
                        <span className="mx-2 text-slate-300">·</span>
                        <span className="text-slate-600">{log.details}</span>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatArabicDateTime(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: SUBSCRIPTIONS & RECEIPTS */}
          {activeTab === 'subscriptions' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    التحقق من إيصالات التحويل البنكي (20 د.أ)
                  </h2>
                  <p className="text-xs text-slate-500">
                    عاين صورة الإيصال وتأكد من رقم المرجع قبل اعتماد الاشتراك وتوليد بطاقة QR.
                  </p>
                </div>

                <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                  {(
                    [
                      ['all', 'الكل'],
                      ['pending', 'بانتظار المراجعة'],
                      ['approved', 'معتمد'],
                      ['rejected', 'مرفوض'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSubFilter(key)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        subFilter === key
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">المواطن</th>
                      <th className="px-4 py-3 font-semibold">البنك / الطريقة</th>
                      <th className="px-4 py-3 font-semibold">رقم المرجع</th>
                      <th className="px-4 py-3 font-semibold">المبلغ</th>
                      <th className="px-4 py-3 font-semibold">تاريخ التحويل</th>
                      <th className="px-4 py-3 font-semibold">الحالة</th>
                      <th className="px-4 py-3 font-semibold">الإجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSubscriptions.map((sub) => (
                      <tr key={sub.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{sub.citizenName}</p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {maskNationalId(sub.nationalId)} · {sub.citizenPhone}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{sub.bankName}</td>
                        <td className="px-4 py-3 font-mono text-slate-800">
                          {sub.transferReference}
                        </td>
                        <td className="px-4 py-3 font-bold tabular-nums text-slate-900">
                          {formatJod(sub.amountJod)}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-600">
                          {sub.transferDate}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              sub.status === 'approved'
                                ? 'text-emerald-800'
                                : sub.status === 'pending'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                            }`}
                          >
                            {sub.status === 'approved'
                              ? 'معتمد'
                              : sub.status === 'pending'
                              ? 'قيد المراجعة'
                              : 'مرفوض'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewReceipt(sub);
                              setRejectReason('');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            عرض الإيصال
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: CLINICS & OFFERS */}
          {activeTab === 'clinics_offers' && (
            <div className="space-y-8">
              {/* Offers Approval Queue */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      إدارة وموافقة العروض الطبية
                    </h2>
                    <p className="text-xs text-slate-500">
                      لا يظهر أي عرض للمواطنين قبل موافقة الإدارة عليه هنا.
                    </p>
                  </div>

                  <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                    {(
                      [
                        ['all', 'الكل'],
                        ['pending', 'بانتظار الموافقة'],
                        ['approved', 'منشور'],
                        ['rejected', 'مرفوض'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setOfferFilter(key)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          offerFilter === key
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-right text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-4 py-3 font-semibold">العرض الطبي</th>
                        <th className="px-4 py-3 font-semibold">العيادة</th>
                        <th className="px-4 py-3 font-semibold">السعر والخصم</th>
                        <th className="px-4 py-3 font-semibold">الحالة</th>
                        <th className="px-4 py-3 font-semibold">قرار الإدارة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredOffers.map((offer) => (
                        <tr key={offer.id}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{offer.title}</p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {offer.specialty} · {offer.governorate}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{offer.clinicName}</td>
                          <td className="px-4 py-3 font-mono tabular-nums">
                            <span className="font-bold text-emerald-800">
                              {formatJod(offer.discountedPriceJod)}
                            </span>
                            <span className="mx-1.5 text-slate-400 line-through">
                              {formatJod(offer.originalPriceJod)}
                            </span>
                            <span className="text-slate-600">({offer.discountPercent}%)</span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`font-semibold ${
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
                                ? 'بانتظار الموافقة'
                                : 'مرفوض'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {offer.status === 'pending' ? (
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busyId === offer.id}
                                  onClick={() => handleReviewOffer(offer.id, 'approved')}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap shrink-0"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  اعتماد ونشر
                                </button>
                                <input
                                  type="text"
                                  aria-label={`سبب رفض ${offer.title}`}
                                  value={offerRejectReason[offer.id] || ''}
                                  onChange={(e) =>
                                    setOfferRejectReason((prev) => ({
                                      ...prev,
                                      [offer.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="سبب الرفض..."
                                  className="w-32 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                                />
                                <button
                                  type="button"
                                  disabled={busyId === offer.id}
                                  onClick={() => handleReviewOffer(offer.id, 'rejected')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap shrink-0"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  رفض
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                {offer.approvedAt
                                  ? `نُشر ${formatArabicDate(offer.approvedAt)}`
                                  : offer.rejectionReason || 'تمت المراجعة'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Clinics Directory + Add Clinic */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">العيادات والمراكز المعتمدة</h2>
                    <p className="text-xs text-slate-500">
                      إدارة صلاحية العيادات وإضافة مراكز طبية جديدة إلى الشبكة.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddClinic((prev) => !prev)}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-4 w-4" />
                    إضافة عيادة جديدة
                  </button>
                </div>

                {showAddClinic && (
                  <form
                    onSubmit={handleCreateClinic}
                    className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4"
                  >
                    <div>
                      <label htmlFor="new-cl-name" className="block text-xs font-semibold text-slate-700">
                        اسم العيادة / المركز
                      </label>
                      <input
                        id="new-cl-name"
                        required
                        value={newClinic.name}
                        onChange={(e) => setNewClinic({ ...newClinic, name: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="new-cl-spec" className="block text-xs font-semibold text-slate-700">
                        التخصص
                      </label>
                      <select
                        id="new-cl-spec"
                        value={newClinic.specialty}
                        onChange={(e) => setNewClinic({ ...newClinic, specialty: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      >
                        {MEDICAL_SPECIALTIES.map((sp) => (
                          <option key={sp} value={sp}>
                            {sp}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="new-cl-gov" className="block text-xs font-semibold text-slate-700">
                        المحافظة
                      </label>
                      <select
                        id="new-cl-gov"
                        value={newClinic.governorate}
                        onChange={(e) => setNewClinic({ ...newClinic, governorate: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      >
                        {JORDAN_GOVERNORATES.map((gov) => (
                          <option key={gov} value={gov}>
                            {gov}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="new-cl-phone" className="block text-xs font-semibold text-slate-700">
                        رقم الهاتف
                      </label>
                      <input
                        id="new-cl-phone"
                        required
                        dir="ltr"
                        value={newClinic.phone}
                        onChange={(e) => setNewClinic({ ...newClinic, phone: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="new-cl-addr" className="block text-xs font-semibold text-slate-700">
                        العنوان
                      </label>
                      <input
                        id="new-cl-addr"
                        required
                        value={newClinic.address}
                        onChange={(e) => setNewClinic({ ...newClinic, address: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="new-cl-lic" className="block text-xs font-semibold text-slate-700">
                        رقم الترخيص
                      </label>
                      <input
                        id="new-cl-lic"
                        required
                        dir="ltr"
                        value={newClinic.licenseNumber}
                        onChange={(e) =>
                          setNewClinic({ ...newClinic, licenseNumber: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="new-cl-email" className="block text-xs font-semibold text-slate-700">
                        بريد حساب العيادة (اختياري)
                      </label>
                      <input
                        id="new-cl-email"
                        type="email"
                        dir="ltr"
                        value={newClinic.email}
                        onChange={(e) => setNewClinic({ ...newClinic, email: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="new-cl-pass" className="block text-xs font-semibold text-slate-700">
                        كلمة مرور العيادة (اختياري)
                      </label>
                      <input
                        id="new-cl-pass"
                        type="password"
                        dir="ltr"
                        value={newClinic.password}
                        onChange={(e) => setNewClinic({ ...newClinic, password: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
                      <button
                        type="submit"
                        disabled={busyId === 'create-clinic'}
                        className="rounded-lg bg-emerald-800 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                      >
                        حفظ واعتماد العيادة
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddClinic(false)}
                        className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        إلغاء
                      </button>
                    </div>
                  </form>
                )}

                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-right text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-4 py-3 font-semibold">العيادة</th>
                        <th className="px-4 py-3 font-semibold">التخصص والمحافظة</th>
                        <th className="px-4 py-3 font-semibold">الترخيص</th>
                        <th className="px-4 py-3 font-semibold">الحالة</th>
                        <th className="px-4 py-3 font-semibold">الإجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {state.clinics.map((clinic) => (
                        <tr key={clinic.id}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{clinic.name}</p>
                            <p className="text-[11px] text-slate-500">{clinic.address}</p>
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {clinic.specialty} · {clinic.governorate}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700">
                            {clinic.licenseNumber}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`font-semibold ${
                                clinic.status === 'active'
                                  ? 'text-emerald-800'
                                  : clinic.status === 'pending'
                                  ? 'text-amber-700'
                                  : 'text-rose-700'
                              }`}
                            >
                              {clinic.status === 'active'
                                ? 'مفعلة'
                                : clinic.status === 'pending'
                                ? 'بانتظار الاعتماد'
                                : 'موقوفة'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              disabled={busyId === clinic.id}
                              onClick={() => handleToggleClinic(clinic.id, clinic.status)}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                            >
                              {clinic.status === 'active' ? 'تعليق العيادة' : 'تفعيل العيادة'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 4: CITIZENS & ELECTRONIC CARDS */}
          {activeTab === 'citizens_cards' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    سجل المواطنين والبطاقات الإلكترونية (QR)
                  </h2>
                  <p className="text-xs text-slate-500">
                    معاينة بطاقات الأعضاء، التحقق من تواريخ الانتهاء، أو إيقاف/إعادة تفعيل البطاقات.
                  </p>
                </div>

                <input
                  type="text"
                  aria-label="بحث في البطاقات"
                  value={cardSearch}
                  onChange={(e) => setCardSearch(e.target.value)}
                  placeholder="ابحث بالاسم أو رقم البطاقة..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:w-72"
                />
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">رقم البطاقة</th>
                      <th className="px-4 py-3 font-semibold">اسم المواطن</th>
                      <th className="px-4 py-3 font-semibold">المحافظة</th>
                      <th className="px-4 py-3 font-semibold">الإصدار والانتهاء</th>
                      <th className="px-4 py-3 font-semibold">الحالة</th>
                      <th className="px-4 py-3 font-semibold">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCards.map((card) => (
                      <tr key={card.id}>
                        <td className="px-4 py-3 font-mono font-bold text-slate-900">
                          {card.cardNumber}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{card.citizenName}</p>
                          <p className="font-mono text-[11px] text-slate-500" dir="ltr">
                            {maskNationalId(card.nationalId)}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{card.governorate}</td>
                        <td className="px-4 py-3 text-[11px] tabular-nums text-slate-600">
                          {formatArabicDate(card.issuedAt)} — {formatArabicDate(card.expiresAt)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-semibold ${
                              card.status === 'active' ? 'text-emerald-800' : 'text-rose-700'
                            }`}
                          >
                            {card.status === 'active' ? 'فعالة' : 'موقوفة'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewCard(card)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              بطاقة QR
                            </button>
                            <button
                              type="button"
                              disabled={busyId === card.id}
                              onClick={() => handleToggleCard(card)}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                            >
                              {card.status === 'active' ? 'إيقاف' : 'تفعيل'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Users className="h-4 w-4 text-emerald-800" />
                  المواطنون المسجلون ({state.citizens.length})
                </h3>
                <div className="mt-3 divide-y divide-slate-100">
                  {state.citizens.map((cit) => {
                    const hasCard = state.cards.some((c) => c.citizenId === cit.id);
                    return (
                      <div
                        key={cit.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">{cit.fullName}</span>
                          <span className="mx-2 text-slate-300">·</span>
                          <span className="text-slate-600">{cit.governorate}</span>
                          <span className="mx-2 text-slate-300">·</span>
                          <span className="font-mono text-slate-500" dir="ltr">
                            {cit.phone}
                          </span>
                        </div>
                        <span
                          className={`font-semibold ${
                            hasCard ? 'text-emerald-800' : 'text-amber-700'
                          }`}
                        >
                          {hasCard ? 'يمتلك بطاقة صادرة' : 'بانتظار إكمال الاشتراك'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* TAB 5: FINANCIAL REPORTS */}
          {activeTab === 'reports' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    التقارير المالية والإحصائيات المتقدمة
                  </h2>
                  <p className="text-xs text-slate-500">
                    تتبع دقيق لاشتراكات 20 د.أ، الوفورات المحققة للمواطنين، ونشاط العيادات.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportFinancialCsv}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  تصدير تقرير مالي CSV
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">صافي إيراد الاشتراكات المحصل</p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-800">
                    {formatJod(summary.totalCollectedJod)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">حوالات قيد المراجعة</p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-amber-700">
                    {formatJod(summary.pendingVerificationJod)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">إجمالي ما وفره المواطنون</p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                    {formatJod(summary.totalCitizenSavingsJod)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">حجم الفواتير بعد الخصم بالعيادات</p>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                    {formatJod(summary.totalClinicRedemptionVolumeJod)}
                  </p>
                </div>
              </div>

              {/* Monthly Revenue vs Citizen Savings Chart */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      الأداء الشهري: إيرادات الاشتراكات مقابل وفورات المواطنين
                    </h3>
                    <div className="flex items-center gap-4 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-xs bg-emerald-700" />
                        إيرادات الاشتراكات
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-xs bg-slate-700" />
                        وفورات المواطنين
                      </span>
                    </div>
                  </div>
                  <div className="mt-5 space-y-4">
                    {summary.monthlySeries.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-500">
                        لا توجد بيانات شهرية بعد.
                      </p>
                    ) : (
                      summary.monthlySeries.map((row) => {
                        const maxVal = Math.max(
                          ...summary.monthlySeries.map((m) =>
                            Math.max(m.subscriptionsRevenueJod, m.citizenSavingsJod)
                          ),
                          20
                        );
                        const revPct = Math.round((row.subscriptionsRevenueJod / maxVal) * 100);
                        const savPct = Math.round((row.citizenSavingsJod / maxVal) * 100);
                        return (
                          <div key={row.monthKey} className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-800">{row.label}</span>
                              <span className="tabular-nums text-slate-600">
                                اشتراكات: {formatJod(row.subscriptionsRevenueJod)} · وفورات:{' '}
                                {formatJod(row.citizenSavingsJod)}
                              </span>
                            </div>
                            <div className="space-y-1">
                              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  style={{ width: `${row.subscriptionsRevenueJod > 0 ? Math.max(revPct, 4) : 0}%` }}
                                  className="h-full rounded-full bg-emerald-700"
                                />
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  style={{ width: `${row.citizenSavingsJod > 0 ? Math.max(savPct, 4) : 0}%` }}
                                  className="h-full rounded-full bg-slate-700"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
                  <h3 className="text-sm font-bold text-slate-900">
                    أكثر العيادات استقبالاً لحاملي البطاقة
                  </h3>
                  <div className="mt-4 divide-y divide-slate-100">
                    {summary.topClinics.map((c) => (
                      <div
                        key={c.clinicId}
                        className="flex items-center justify-between py-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{c.clinicName}</p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {c.redemptionsCount} عملية مسح QR منفذة
                          </p>
                        </div>
                        <span className="font-bold tabular-nums text-emerald-800">
                          {formatJod(c.totalSavedJod)} خصم
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* TAB 6: NOTIFICATIONS CENTER */}
          {activeTab === 'notifications' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-bold text-slate-900">سجل التنبيهات والإشعارات</h2>
                  <button
                    type="button"
                    onClick={handleMarkNotificationsRead}
                    className="text-xs font-semibold text-emerald-800 hover:underline"
                  >
                    تحديد الكل كمقروء
                  </button>
                </div>

                <div className="mt-3 divide-y divide-slate-100">
                  {state.notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`py-3.5 ${n.isRead ? 'opacity-75' : 'bg-emerald-50/30 px-2 rounded-lg'}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900">{n.title}</p>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {formatArabicDateTime(n.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.message}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
                <h2 className="text-sm font-bold text-slate-900">إرسال إشعار تعميمي جديد</h2>
                <form onSubmit={handleBroadcast} className="mt-4 space-y-4">
                  <div>
                    <label htmlFor="bc-target" className="block text-xs font-semibold text-slate-700">
                      الفئة المستهدفة
                    </label>
                    <select
                      id="bc-target"
                      value={broadcastTarget}
                      onChange={(e) =>
                        setBroadcastTarget(e.target.value as 'all' | 'citizen' | 'clinic')
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <option value="all">جميع المستخدمين (مواطنون وعيادات)</option>
                      <option value="citizen">المواطنون المشتركون فقط</option>
                      <option value="clinic">العيادات والمراكز الطبية فقط</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="bc-title" className="block text-xs font-semibold text-slate-700">
                      عنوان الإشعار
                    </label>
                    <input
                      id="bc-title"
                      required
                      value={broadcastTitle}
                      onChange={(e) => setBroadcastTitle(e.target.value)}
                      placeholder="مثال: انضمام عيادات جديدة في عمان وإربد"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="bc-msg" className="block text-xs font-semibold text-slate-700">
                      نص الرسالة
                    </label>
                    <textarea
                      id="bc-msg"
                      required
                      rows={4}
                      value={broadcastMessage}
                      onChange={(e) => setBroadcastMessage(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyId === 'broadcast'}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900"
                  >
                    <Send className="h-3.5 w-3.5" />
                    إرسال الإشعار الآن
                  </button>
                </form>
              </section>
            </div>
          )}

          {/* TAB 7: SECURITY, PERMISSIONS, AUDIT & BACKUP */}
          {activeTab === 'security' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <KeyRound className="h-4 w-4 text-emerald-800" />
                    تحديث كلمة مرور حساب الإدارة
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    يُنصح بتغيير كلمة المرور الأولية إلى كلمة مرور قوية لا تقل عن 6 خانات.
                  </p>
                  <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
                    <div>
                      <label htmlFor="adm-cur-pass" className="block text-xs font-semibold text-slate-700">
                        كلمة المرور الحالية
                      </label>
                      <input
                        id="adm-cur-pass"
                        type="password"
                        dir="ltr"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-new-pass" className="block text-xs font-semibold text-slate-700">
                        كلمة المرور الجديدة
                      </label>
                      <input
                        id="adm-new-pass"
                        type="password"
                        dir="ltr"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-conf-pass" className="block text-xs font-semibold text-slate-700">
                        تأكيد كلمة المرور الجديدة
                      </label>
                      <input
                        id="adm-conf-pass"
                        type="password"
                        dir="ltr"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busyId === 'change-password'}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      حفظ كلمة المرور الجديدة
                    </button>
                  </form>
                </section>

                <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      النسخ الاحتياطي وسلامة البيانات
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      قم بتنزيل نسخة احتياطية كاملة تحتوي على حسابات المواطنين، العيادات، العروض،
                      سجل الاشتراكات، البطاقات، وسجل التدقيق (بدون كلمات المرور المشفرة).
                    </p>
                    <p className="mt-4 text-xs text-slate-500">
                      آخر نسخة احتياطية:{' '}
                      <span className="font-mono font-semibold text-slate-800">
                        {state.lastBackupAt
                          ? formatArabicDateTime(state.lastBackupAt)
                          : 'لم يتم إنشاء نسخة بعد'}
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadJsonBackup}
                    disabled={busyId === 'backup'}
                    className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900"
                  >
                    <Download className="h-4 w-4" />
                    تنزيل نسخة احتياطية كاملة (JSON)
                  </button>
                </section>
              </div>

              {/* RBAC Permissions Matrix */}
              <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-sm font-bold text-slate-900">مصفوفة الصلاحيات الأمنية (RBAC)</h2>
                <table className="mt-3 w-full text-right text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">الصلاحية / الإجراء</th>
                      <th className="px-4 py-2.5 font-semibold">مدير النظام</th>
                      <th className="px-4 py-2.5 font-semibold">العيادة الطبية</th>
                      <th className="px-4 py-2.5 font-semibold">المواطن</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[
                      ['اعتماد إيصالات التحويل البنكي (20 د.أ)', 'مسموح', 'غير مسموح', 'رفع الإيصال فقط'],
                      ['الموافقة على نشر العروض الطبية', 'مسموح', 'إرسال مسودة فقط', 'عرض المنشور فقط'],
                      ['مسح رمز QR والتحقق من البطاقة', 'مسموح', 'مسموح', 'عرض البطاقة فقط'],
                      ['الوصول للتقارير المالية والنسخ الاحتياطي', 'مسموح', 'إحصائيات العيادة فقط', 'سجل التوفير الشخصي'],
                    ].map(([perm, a, b, c]) => (
                      <tr key={perm}>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">{perm}</td>
                        <td className="px-4 py-2.5 text-emerald-800 font-medium">{a}</td>
                        <td className="px-4 py-2.5 text-slate-600">{b}</td>
                        <td className="px-4 py-2.5 text-slate-600">{c}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              {/* Audit Log */}
              <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-sm font-bold text-slate-900">سجل التدقيق الأمني والإداري</h2>
                <table className="mt-3 w-full text-right text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">المنفذ</th>
                      <th className="px-3 py-2.5 font-semibold">الإجراء</th>
                      <th className="px-3 py-2.5 font-semibold">التفاصيل</th>
                      <th className="px-3 py-2.5 font-semibold">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {state.auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{log.actorName}</td>
                        <td className="px-3 py-2.5 text-emerald-800 font-medium">{log.action}</td>
                        <td className="px-3 py-2.5 text-slate-600">{log.details}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-slate-500">
                          {formatArabicDateTime(log.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>
          )}
        </main>
      </div>

      {/* Receipt Inspection Modal */}
      {previewReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 id="receipt-modal-title" className="text-base font-bold text-slate-900">
                  التحقق من إيصال التحويل البنكي — {previewReceipt.citizenName}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  مرجع: {previewReceipt.transferReference} · {formatJod(previewReceipt.amountJod)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReceipt(null)}
                aria-label="إغلاق المعاينة"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div className="rounded-lg bg-slate-50 p-3 space-y-1.5">
                <p>
                  <span className="text-slate-500">البنك:</span>{' '}
                  <strong className="text-slate-900">{previewReceipt.bankName}</strong>
                </p>
                <p>
                  <span className="text-slate-500">اسم المحول:</span>{' '}
                  <strong className="text-slate-900">{previewReceipt.senderName}</strong>
                </p>
                <p>
                  <span className="text-slate-500">تاريخ الحوالة:</span>{' '}
                  <strong className="font-mono text-slate-900">{previewReceipt.transferDate}</strong>
                </p>
                {previewReceipt.notes && (
                  <p>
                    <span className="text-slate-500">ملاحظات:</span>{' '}
                    <span className="text-slate-800">{previewReceipt.notes}</span>
                  </p>
                )}
              </div>

              <div className="rounded-lg bg-slate-50 p-3 space-y-1.5">
                <p>
                  <span className="text-slate-500">الرقم الوطني:</span>{' '}
                  <strong className="font-mono text-slate-900">{previewReceipt.nationalId}</strong>
                </p>
                <p>
                  <span className="text-slate-500">هاتف المواطن:</span>{' '}
                  <strong className="font-mono text-slate-900" dir="ltr">
                    {previewReceipt.citizenPhone}
                  </strong>
                </p>
                <p>
                  <span className="text-slate-500">قيمة الاشتراك المطلوبة:</span>{' '}
                  <strong className="font-mono text-emerald-800">
                    {formatJod(previewReceipt.amountJod)}
                  </strong>
                </p>
              </div>
            </div>

            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-2">
              <img
                src={previewReceipt.receiptImageUrl}
                alt={`صورة إيصال التحويل البنكي رقم ${previewReceipt.transferReference}`}
                referrerPolicy="no-referrer"
                className="mx-auto max-h-80 w-auto rounded-lg object-contain"
              />
            </div>

            {previewReceipt.status === 'pending' ? (
              <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                <div>
                  <label htmlFor="receipt-reject-reason" className="block text-xs font-semibold text-slate-700">
                    ملاحظة / سبب الرفض (مطلوب في حال الرفض فقط)
                  </label>
                  <input
                    id="receipt-reject-reason"
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="مثال: صورة الإيصال غير واضحة أو رقم المرجع غير مطابق"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={busyId === previewReceipt.id}
                    onClick={() => handleReviewSubscription(previewReceipt, 'rejected')}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    رفض الإيصال
                  </button>
                  <button
                    type="button"
                    disabled={busyId === previewReceipt.id}
                    onClick={() => handleReviewSubscription(previewReceipt, 'approved')}
                    className="rounded-lg bg-emerald-800 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                  >
                    اعتماد الاشتراك وإصدار بطاقة QR
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                <span className="text-slate-600">
                  الحالة:{' '}
                  <strong>
                    {previewReceipt.status === 'approved' ? 'معتمد ومفعل' : 'مرفوض'}
                  </strong>
                  {previewReceipt.rejectionReason ? ` — ${previewReceipt.rejectionReason}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewReceipt(null)}
                  className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white"
                >
                  إغلاق
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Electronic Card QR Modal */}
      {previewCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="card-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 id="card-modal-title" className="text-base font-bold text-slate-900">
                بطاقة JMC الإلكترونية
              </h2>
              <button
                type="button"
                onClick={() => setPreviewCard(null)}
                aria-label="إغلاق البطاقة"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-5 text-center">
              <QrCodeImage value={previewCard.qrPayload} size={170} />
              <p className="mt-4 font-mono text-base font-bold text-slate-900">
                {previewCard.cardNumber}
              </p>
              <p className="mt-1 text-sm font-bold text-emerald-800">{previewCard.citizenName}</p>
              <p className="mt-1 text-xs text-slate-500">
                {previewCard.governorate} · صالح حتى {formatArabicDate(previewCard.expiresAt)}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
