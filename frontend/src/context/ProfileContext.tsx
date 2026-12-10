import { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import { InvestmentProfile, fetchInvestmentProfile } from '../utils/api';

interface ProfileContextType {
  profile: InvestmentProfile | null;
  loading: boolean;
  showWizard: boolean;
  setProfile: (p: InvestmentProfile) => void;
  setShowWizard: (v: boolean) => void;
  refreshProfile: () => Promise<void>;
}

const ProfileContext = createContext<ProfileContextType>({
  profile: null, loading: true, showWizard: false,
  setProfile: () => {}, setShowWizard: () => {}, refreshProfile: async () => {}
});

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<InvestmentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [showWizard, setShowWizard] = useState(false);

  const loadProfile = useCallback(async () => {
    try {
      const p = await fetchInvestmentProfile();
      setProfile(p);
      if (!p.completed) setShowWizard(true);
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, []);

  const handleSetProfile = useCallback((p: InvestmentProfile) => {
    setProfile(p);
    setShowWizard(false);
  }, []);

  useEffect(() => { loadProfile(); }, [loadProfile]);

  const value = useMemo(
    () => ({
      profile,
      loading,
      showWizard,
      setProfile: handleSetProfile,
      setShowWizard,
      refreshProfile: loadProfile,
    }),
    [profile, loading, showWizard, handleSetProfile, loadProfile]
  );

  return (
    <ProfileContext.Provider value={value}>
      {children}
    </ProfileContext.Provider>
  );
}

export const useProfile = () => useContext(ProfileContext);
