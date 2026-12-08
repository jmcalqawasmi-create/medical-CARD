import { useState } from 'react';
import { ArrowRight, Lock, UserPlus } from 'lucide-react';
import { jmcApi, setStoredToken } from '../services/api';
import type { UserAccount } from '../types/jmc';
import { JORDAN_GOVERNORATES, MEDICAL_SPECIALTIES } from '../utils/formatters';
import type { LegalDocumentType } from './LegalModal';

interface AuthViewProps {
  initialMode: 'login' | 'register';
  onSuccess: (user: UserAccount) => void;
  onBack: () => void;
  onOpenLegal: (doc: LegalDocumentType) => void;
}

export function AuthView({ initialMode, onSuccess, onBack, onOpenLegal }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Registration state
  const [regRole, setRegRole] = useState<'citizen' | 'clinic'>('citizen');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [governorate, setGovernorate] = useState('عمان');
  const [regPassword, setRegPassword] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [specialty, setSpecialty] = useState(MEDICAL_SPECIALTIES[0]);
  const [address, setAddress] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await jmcApi.login(identifier, password);
      setStoredToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await jmcApi.register({
        fullName,
        email,
        phone,
        nationalId: regRole === 'citizen' ? nationalId : undefined,
        governorate,
        password: regPassword,
        role: regRole,
        clinicName: regRole === 'clinic' ? clinicName : undefined,
        specialty: regRole === 'clinic' ? specialty : undefined,
        address: regRole === 'clinic' ? address : undefined,
        licenseNumber: regRole === 'clinic' ? licenseNumber : undefined,
        acceptedTerms,
      });
      setStoredToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء الحساب');
    } finally {
      setSubmitting(false);
    }
  };

  const fillQuickCredentials = (id: string, pass: string) => {
    setIdentifier(id);
    setPassword(pass);
    setError('');
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-xl">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
        >
          <ArrowRight className="h-4 w-4" />
          العودة إلى الواجهة الرئيسية
        </button>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex items-center justify-between border-b border-slate-100 pb-5">
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                {mode === 'login' ? 'تسجيل الدخول إلى منصة JMC' : 'إنشاء حساب جديد في JMC'}
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                دخول موحد للإدارة والعيادات الطبية والمواطنين المشتركين
              </p>
            </div>
            <div className="flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                دخول
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                حساب جديد
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
            >
              {error}
            </div>
          )}

          {mode === 'login' ? (
            <>
              <form onSubmit={handleLogin} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="login-identifier" className="block text-xs font-semibold text-slate-700">
                    اسم المستخدم أو البريد الإلكتروني
                  </label>
                  <input
                    id="login-identifier"
                    type="text"
                    dir="ltr"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="admin أو citizen@jmc.jo"
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">
                    كلمة المرور
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    dir="ltr"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-900 disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" />
                  {submitting ? 'جاري التحقق...' : 'دخول إلى اللوحة'}
                </button>
              </form>

              <div className="mt-6 border-t border-slate-100 pt-5">
                <p className="text-xs font-semibold text-slate-700">
                  تعبئة سريعة لحسابات التجربة والاعتماد:
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => fillQuickCredentials('admin', '44098594')}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-right transition-colors hover:border-emerald-700 hover:bg-emerald-50/40"
                  >
                    <span className="block text-xs font-bold text-slate-900">مدير النظام</span>
                    <span className="block font-mono text-[11px] text-slate-500" dir="ltr">
                      admin
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fillQuickCredentials('clinic@amman-dental.jo', '123456')}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-right transition-colors hover:border-emerald-700 hover:bg-emerald-50/40"
                  >
                    <span className="block text-xs font-bold text-slate-900">بوابة العيادة</span>
                    <span className="block font-mono text-[11px] text-slate-500 truncate" dir="ltr">
                      clinic@amman-dental.jo
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fillQuickCredentials('citizen@jmc.jo', '123456')}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-right transition-colors hover:border-emerald-700 hover:bg-emerald-50/40"
                  >
                    <span className="block text-xs font-bold text-slate-900">حساب مواطن</span>
                    <span className="block font-mono text-[11px] text-slate-500 truncate" dir="ltr">
                      citizen@jmc.jo
                    </span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <form onSubmit={handleRegister} className="mt-5 space-y-4">
              <div className="flex gap-2 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setRegRole('citizen')}
                  className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors ${
                    regRole === 'citizen' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  تسجيل مواطن (اشتراك 20 د.أ)
                </button>
                <button
                  type="button"
                  onClick={() => setRegRole('clinic')}
                  className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors ${
                    regRole === 'clinic' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  تسجيل عيادة / مركز طبي
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-fullname" className="block text-xs font-semibold text-slate-700">
                    {regRole === 'clinic' ? 'اسم المسؤول / الطبيب' : 'الاسم الكامل'}
                  </label>
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="مثال: أحمد محمود العبدالله"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700">
                    رقم الهاتف الأردني
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    dir="ltr"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0790000000"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700">
                    البريد الإلكتروني
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    dir="ltr"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="reg-gov" className="block text-xs font-semibold text-slate-700">
                    المحافظة
                  </label>
                  <select
                    id="reg-gov"
                    value={governorate}
                    onChange={(e) => setGovernorate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
                  >
                    {JORDAN_GOVERNORATES.map((gov) => (
                      <option key={gov} value={gov}>
                        {gov}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {regRole === 'citizen' ? (
                <div>
                  <label htmlFor="reg-national-id" className="block text-xs font-semibold text-slate-700">
                    الرقم الوطني (يُطبع مشفراً على البطاقة)
                  </label>
                  <input
                    id="reg-national-id"
                    type="text"
                    dir="ltr"
                    required
                    value={nationalId}
                    onChange={(e) => setNationalId(e.target.value)}
                    placeholder="9901000000"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
                  />
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-clinic-name" className="block text-xs font-semibold text-slate-700">
                        اسم العيادة أو المركز الطبي
                      </label>
                      <input
                        id="reg-clinic-name"
                        type="text"
                        required
                        value={clinicName}
                        onChange={(e) => setClinicName(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-specialty" className="block text-xs font-semibold text-slate-700">
                        التخصص
                      </label>
                      <select
                        id="reg-specialty"
                        value={specialty}
                        onChange={(e) => setSpecialty(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                      >
                        {MEDICAL_SPECIALTIES.map((sp) => (
                          <option key={sp} value={sp}>
                            {sp}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-license" className="block text-xs font-semibold text-slate-700">
                        رقم الترخيص الطبي
                      </label>
                      <input
                        id="reg-license"
                        type="text"
                        dir="ltr"
                        required
                        value={licenseNumber}
                        onChange={(e) => setLicenseNumber(e.target.value)}
                        placeholder="MOH-2026-101"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-address" className="block text-xs font-semibold text-slate-700">
                        العنوان التفصيلي
                      </label>
                      <input
                        id="reg-address"
                        type="text"
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="الشارع والمبنى"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700">
                  كلمة المرور (6 خانات على الأقل)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  dir="ltr"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-start gap-2.5 pt-1">
                <input
                  id="reg-terms"
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
                />
                <label htmlFor="reg-terms" className="text-xs leading-relaxed text-slate-600">
                  أوافق على{' '}
                  <button
                    type="button"
                    onClick={() => onOpenLegal('terms')}
                    className="font-semibold text-emerald-800 hover:underline"
                  >
                    الشروط والأحكام
                  </button>{' '}
                  و{' '}
                  <button
                    type="button"
                    onClick={() => onOpenLegal('privacy')}
                    className="font-semibold text-emerald-800 hover:underline"
                  >
                    سياسة الخصوصية
                  </button>{' '}
                  الخاصة بمنصة JMC.
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-900 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                {submitting ? 'جاري إنشاء الحساب...' : 'إنشاء الحساب والمتابعة'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
