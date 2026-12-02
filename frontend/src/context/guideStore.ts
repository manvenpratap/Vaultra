import { createContext, useContext, useEffect } from 'react';

export interface GuideContextValue {
  activeGuideKey: string | null;
  currentPageGuideKey: string;
  openGuide: (key?: string) => void;
  closeGuide: () => void;
  registerSectionGuide: (key: string | null) => void;
}

export const GuideReactContext = createContext<GuideContextValue>({
  activeGuideKey: null,
  currentPageGuideKey: 'cockpit',
  openGuide: () => {},
  closeGuide: () => {},
  registerSectionGuide: () => {},
});

export function useGuide(): GuideContextValue {
  return useContext(GuideReactContext);
}

/**
 * Registers the active view/tab's guide key with the global Header "Guide" button
 * while mounted. Restores route-level resolution cleanly on unmount.
 */
export function useRegisterSectionGuide(guideKey: string | null | undefined) {
  const { registerSectionGuide } = useGuide();

  useEffect(() => {
    if (!guideKey) return;
    registerSectionGuide(guideKey);
    return () => {
      registerSectionGuide(null);
    };
  }, [guideKey, registerSectionGuide]);
}
