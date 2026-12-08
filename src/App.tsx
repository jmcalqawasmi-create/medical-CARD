import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthView } from './components/AuthView';
import { CitizenPortal } from './components/CitizenPortal';
import { ClinicPortal } from './components/ClinicPortal';
import { LegalModal, type LegalDocumentType } from './components/LegalModal';
import { PublicPortal } from './components/PublicPortal';
import {
  getStoredToken,
  jmcApi,
  setStoredToken,
  type AdminStateResponse,
  type PublicOverviewResponse,
} from './services/api';

export default function App() {
  const [loading, setLoading] = useState(true);
  const [publicData, setPublicData] = useState<PublicOverviewResponse | null>(null);
  const [authState, setAuthState] = useState<AdminStateResponse | null>(null);
  const [authScreen, setAuthScreen] = useState<'login' | 'register' | null>(null);
  const [legalDoc, setLegalDoc] = useState<LegalDocumentType | null>(null);

  const loadData = useCallback(async () => {
    const token = getStoredToken();
    try {
      if (token) {
        const state = await jmcApi.getState();
        setAuthState(state);
        setAuthScreen(null);
      } else {
        setAuthState(null);
      }
    } catch {
      setStoredToken(null);
      setAuthState(null);
    }

    try {
      const overview = await jmcApi.getPublicOverview();
      setPublicData(overview);
    } catch {
      // Keep UI responsive even if overview temporarily fails
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleLogout = () => {
    setStoredToken(null);
    setAuthState(null);
    setAuthScreen(null);
    void loadData();
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-600">
        جاري تحميل منصة JMC الطبية...
      </div>
    );
  }

  return (
    <>
      {authState ? (
        authState.user.role === 'admin' ? (
          <AdminDashboard
            state={authState}
            onRefresh={loadData}
            onLogout={handleLogout}
            onOpenLegal={setLegalDoc}
          />
        ) : authState.user.role === 'clinic' ? (
          <ClinicPortal
            state={authState}
            onRefresh={loadData}
            onLogout={handleLogout}
            onOpenLegal={setLegalDoc}
          />
        ) : (
          <CitizenPortal
            state={authState}
            onRefresh={loadData}
            onLogout={handleLogout}
            onOpenLegal={setLegalDoc}
          />
        )
      ) : authScreen ? (
        <AuthView
          initialMode={authScreen}
          onSuccess={() => {
            void loadData();
          }}
          onBack={() => setAuthScreen(null)}
          onOpenLegal={setLegalDoc}
        />
      ) : (
        <PublicPortal
          clinics={publicData?.clinics || []}
          offers={publicData?.offers || []}
          stats={
            publicData?.stats || {
              activeClinicsCount: 0,
              approvedOffersCount: 0,
              activeCardsCount: 0,
              annualFeeJod: 20,
            }
          }
          onOpenAuth={(mode) => setAuthScreen(mode)}
          onOpenLegal={setLegalDoc}
        />
      )}

      <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </>
  );
}
