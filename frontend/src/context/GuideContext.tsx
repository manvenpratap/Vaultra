import { lazy, Suspense, useState, useCallback, useMemo, useEffect, ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { GuideReactContext } from './guideStore';
import { resolveRouteGuideKey } from '../content/routeGuideKeys';
import type { SectionHelpContent } from '../components/common/SectionHelpModal';

const SectionHelpModal = lazy(() =>
  import('../components/common/SectionHelpModal').then(m => ({ default: m.SectionHelpModal })),
);

export function GuideProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [activeGuideKey, setActiveGuideKey] = useState<string | null>(null);
  const [registeredSectionKey, setRegisteredSectionKey] = useState<string | null>(null);
  const [helpData, setHelpData] = useState<Record<string, SectionHelpContent> | null>(null);

  const routeFallbackKey = useMemo(
    () => resolveRouteGuideKey(location.pathname, location.search),
    [location.pathname, location.search]
  );

  const currentPageGuideKey = registeredSectionKey || routeFallbackKey;

  useEffect(() => {
    if (!activeGuideKey || helpData) return;
    let alive = true;
    import('../content/sectionHelpData').then(m => {
      if (alive) setHelpData(m.SECTION_HELP_DATA);
    });
    return () => { alive = false; };
  }, [activeGuideKey, helpData]);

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

  const activeContent = activeGuideKey && helpData
    ? helpData[activeGuideKey] || helpData[currentPageGuideKey] || helpData.cockpit
    : null;

  return (
    <GuideReactContext.Provider value={value}>
      {children}
      {activeContent && (
        <Suspense fallback={null}>
          <SectionHelpModal
            isOpen={true}
            onClose={closeGuide}
            content={activeContent}
          />
        </Suspense>
      )}
    </GuideReactContext.Provider>
  );
}
