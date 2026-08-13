import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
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

  const loadProfile = async () => {
    try {
      const p = await fetchInvestmentProfile();
      setProfile(p);
      if (!p.completed) setShowWizard(true);
    } catch { /* silent */ }
    finally { setLoading(false); }
  };

  useEffect(() => { loadProfile(); }, []);

  return (
    <ProfileContext.Provider value={{
      profile, loading, showWizard,
      setProfile: (p) => { setProfile(p); setShowWizard(false); },
      setShowWizard,
      refreshProfile: loadProfile,
    }}>
      {children}
    </ProfileContext.Provider>
  );
}

export const useProfile = () => useContext(ProfileContext);
