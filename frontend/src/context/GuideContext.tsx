import { useState, useCallback, useMemo, ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { GuideReactContext } from './guideStore';
import { SECTION_HELP_DATA, resolveRouteGuideKey } from '../content/sectionHelpData';
import { SectionHelpModal } from '../components/common/SectionHelpModal';

export function GuideProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [activeGuideKey, setActiveGuideKey] = useState<string | null>(null);
  const [registeredSectionKey, setRegisteredSectionKey] = useState<string | null>(null);

  const routeFallbackKey = useMemo(
    () => resolveRouteGuideKey(location.pathname, location.search),
    [location.pathname, location.search]
  );

  const currentPageGuideKey = registeredSectionKey || routeFallbackKey;

  const openGuide = useCallback(
    (key?: string) => {
      setActiveGuideKey(key || currentPageGuideKey);
    },
    [currentPageGuideKey]
  );

  const closeGuide = useCallback(() => {
    setActiveGuideKey(null);
  }, []);

  const registerSectionGuide = useCallback((key: string | null) => {
    setRegisteredSectionKey(key);
  }, []);

  const value = useMemo(
    () => ({
      activeGuideKey,
      currentPageGuideKey,
      openGuide,
      closeGuide,
      registerSectionGuide,
    }),
    [activeGuideKey, currentPageGuideKey, openGuide, closeGuide, registerSectionGuide]
  );

  const activeContent = activeGuideKey
    ? SECTION_HELP_DATA[activeGuideKey] || SECTION_HELP_DATA[currentPageGuideKey] || SECTION_HELP_DATA.cockpit
    : null;

  return (
    <GuideReactContext.Provider value={value}>
      {children}
      {activeContent && (
        <SectionHelpModal
          isOpen={true}
          onClose={closeGuide}
          content={activeContent}
        />
      )}
    </GuideReactContext.Provider>
  );
}
