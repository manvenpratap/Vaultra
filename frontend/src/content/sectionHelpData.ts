import { SectionHelpContent } from '../components/common/SectionHelpModal';
import { CORE_AND_PORTFOLIO_GUIDES } from './guides/coreAndPortfolioGuides';
import { TRADING_AND_VAULT_GUIDES } from './guides/tradingAndVaultGuides';
import { QUANT_LAB_GUIDES } from './guides/quantLabGuides';
export { resolveRouteGuideKey } from './routeGuideKeys';

export const SECTION_HELP_DATA: Record<string, SectionHelpContent> = {
  ...CORE_AND_PORTFOLIO_GUIDES,
  ...TRADING_AND_VAULT_GUIDES,
  ...QUANT_LAB_GUIDES,
};
