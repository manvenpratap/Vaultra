"""PortfolioManager class with individual and family portfolio analyzer."""
from __future__ import annotations
import asyncio
from typing import List, Dict, Any, Optional
from brokers.base import BrokerClient, Holding, Position, MFHolding, SIPItem
from .multi_broker import MultiBrokerOrchestrator

SECTOR_MAPPING = {
    # ── IT / Technology ──────────────────────────────────────────
    "TCS": "IT / Tech",
    "INFY": "IT / Tech",
    "WIPRO": "IT / Tech",
    "HCLTECH": "IT / Tech",
    "TECHM": "IT / Tech",
    "LTIM": "IT / Tech",
    "LTTS": "IT / Tech",
    "MPHASIS": "IT / Tech",
    "PERSISTENT": "IT / Tech",
    "COFORGE": "IT / Tech",
    "CYIENT": "IT / Tech",
    "HEXAWARE": "IT / Tech",
    "KPITTECH": "IT / Tech",
    "TATAELXSI": "IT / Tech",
    "MASTEK": "IT / Tech",
    "NIIT": "IT / Tech",
    "RAMSARUP": "IT / Tech",
    "ZENSARTECH": "IT / Tech",
    "SONATSOFTW": "IT / Tech",
    "TANLA": "IT / Tech",
    "ROUTE": "IT / Tech",
    "INTELLECT": "IT / Tech",
    "FSL": "IT / Tech",

    # ── Banking & Financials ─────────────────────────────────────
    "HDFCBANK": "Banking & Financials",
    "ICICIBANK": "Banking & Financials",
    "SBIN": "Banking & Financials",
    "KOTAKBANK": "Banking & Financials",
    "AXISBANK": "Banking & Financials",
    "INDUSINDBK": "Banking & Financials",
    "BANDHANBNK": "Banking & Financials",
    "FEDERALBNK": "Banking & Financials",
    "IDFCFIRSTB": "Banking & Financials",
    "YESBANK": "Banking & Financials",
    "PNB": "Banking & Financials",
    "BANKBARODA": "Banking & Financials",
    "CANARABANK": "Banking & Financials",
    "UNIONBANK": "Banking & Financials",
    "INDIANB": "Banking & Financials",
    "AUBANK": "Banking & Financials",
    "RBLBANK": "Banking & Financials",
    "KTKBANK": "Banking & Financials",
    "DCBBANK": "Banking & Financials",
    "CUB": "Banking & Financials",
    "UJJIVANSFB": "Banking & Financials",
    "EQUITASBNK": "Banking & Financials",
    "SURYODAY": "Banking & Financials",
    "JIOFIN": "Banking & Financials",
    "POONAWALLA": "Banking & Financials",
    "BAJFINANCE": "Banking & Financials",
    "BAJAJFINSV": "Banking & Financials",
    "CHOLAFIN": "Banking & Financials",
    "M&MFIN": "Banking & Financials",
    "MUTHOOTFIN": "Banking & Financials",
    "MANAPPURAM": "Banking & Financials",
    "LICHSGFIN": "Banking & Financials",
    "RECLTD": "Banking & Financials",
    "PFC": "Banking & Financials",
    "IRFC": "Banking & Financials",
    "SBICARD": "Banking & Financials",
    "HDFCAMC": "Banking & Financials",
    "NIPPONLIFE": "Banking & Financials",
    "ICICIGI": "Banking & Financials",
    "ICICIPRULI": "Banking & Financials",
    "SBILIFE": "Banking & Financials",
    "HDFCLIFE": "Banking & Financials",
    "LICI": "Banking & Financials",
    "ABCAPITAL": "Banking & Financials",
    "SHRIRAMFIN": "Banking & Financials",
    "IIFL": "Banking & Financials",
    "MOTILALOFS": "Banking & Financials",
    "ANGELONE": "Banking & Financials",
    "5PAISA": "Banking & Financials",
    "NUVOCO": "Banking & Financials",

    # ── Pharma & Healthcare ──────────────────────────────────────
    "SUNPHARMA": "Pharma & Healthcare",
    "DRREDDY": "Pharma & Healthcare",
    "CIPLA": "Pharma & Healthcare",
    "DIVISLAB": "Pharma & Healthcare",
    "LUPIN": "Pharma & Healthcare",
    "AUROPHARMA": "Pharma & Healthcare",
    "ALKEM": "Pharma & Healthcare",
    "TORNTPHARM": "Pharma & Healthcare",
    "GLENMARK": "Pharma & Healthcare",
    "BIOCON": "Pharma & Healthcare",
    "ABBOTINDIA": "Pharma & Healthcare",
    "PFIZER": "Pharma & Healthcare",
    "GLAXO": "Pharma & Healthcare",
    "SANOFI": "Pharma & Healthcare",
    "IPCALAB": "Pharma & Healthcare",
    "NATCOPHARM": "Pharma & Healthcare",
    "LAURUSLABS": "Pharma & Healthcare",
    "GRANULES": "Pharma & Healthcare",
    "AJANTPHARM": "Pharma & Healthcare",
    "GUFICBIO": "Pharma & Healthcare",
    "EMCURE": "Pharma & Healthcare",
    "ERIS": "Pharma & Healthcare",
    "JBCHEPHARM": "Pharma & Healthcare",
    "METROPOLIS": "Pharma & Healthcare",
    "LALPATHLAB": "Pharma & Healthcare",
    "MAXHEALTH": "Pharma & Healthcare",
    "APOLLOHOSP": "Pharma & Healthcare",
    "FORTIS": "Pharma & Healthcare",
    "ASTER": "Pharma & Healthcare",
    "NH": "Pharma & Healthcare",
    "MEDANTA": "Pharma & Healthcare",
    "HEALTHCARE": "Pharma & Healthcare",
    "INDOCO": "Pharma & Healthcare",

    # ── FMCG & Consumption ────────────────────────────────────────
    "HINDUNILVR": "FMCG & Consumption",
    "ITC": "FMCG & Consumption",
    "NESTLEIND": "FMCG & Consumption",
    "BRITANNIA": "FMCG & Consumption",
    "DABUR": "FMCG & Consumption",
    "MARICO": "FMCG & Consumption",
    "COLPAL": "FMCG & Consumption",
    "GODREJCP": "FMCG & Consumption",
    "EMAMILTD": "FMCG & Consumption",
    "GILLETTE": "FMCG & Consumption",
    "TATACONSUM": "FMCG & Consumption",
    "VBL": "FMCG & Consumption",
    "RADICO": "FMCG & Consumption",
    "UBL": "FMCG & Consumption",
    "MCDOWELL-N": "FMCG & Consumption",
    "VARUN": "FMCG & Consumption",
    "PATANJALI": "FMCG & Consumption",
    "BAJAJCON": "FMCG & Consumption",

    # ── Automobiles & EV ─────────────────────────────────────────
    "MARUTI": "Automobiles & EV",
    "TATAMOTORS": "Automobiles & EV",
    "M&M": "Automobiles & EV",
    "BAJAJ-AUTO": "Automobiles & EV",
    "EICHERMOT": "Automobiles & EV",
    "HEROMOTOCO": "Automobiles & EV",
    "TVSMOTORS": "Automobiles & EV",
    "ASHOKLEY": "Automobiles & EV",
    "TIINDIA": "Automobiles & EV",
    "ESCORTS": "Automobiles & EV",
    "BOSCHLTD": "Automobiles & EV",
    "MOTHERSON": "Automobiles & EV",
    "BALKRISIND": "Automobiles & EV",
    "MRF": "Automobiles & EV",
    "APOLLOTYRE": "Automobiles & EV",
    "EXIDEIND": "Automobiles & EV",
    "AMARA": "Automobiles & EV",
    "SUBROS": "Automobiles & EV",
    "ENDURANCE": "Automobiles & EV",
    "SUNDRMFAST": "Automobiles & EV",
    "OLECTRA": "Automobiles & EV",
    "TATAELXSI": "Automobiles & EV",
    "ZFCVINDIA": "Automobiles & EV",

    # ── Energy & Oil ─────────────────────────────────────────────
    "RELIANCE": "Energy & Oil",
    "ONGC": "Energy & Oil",
    "BPCL": "Energy & Oil",
    "IOC": "Energy & Oil",
    "HINDPETRO": "Energy & Oil",
    "CASTROLIND": "Energy & Oil",
    "GAIL": "Energy & Oil",
    "IGL": "Energy & Oil",
    "MGL": "Energy & Oil",
    "GSPL": "Energy & Oil",
    "PETRONET": "Energy & Oil",
    "OIL": "Energy & Oil",
    "MRPL": "Energy & Oil",
    "CPCL": "Energy & Oil",
    "HPCL": "Energy & Oil",

    # ── Power & Utilities ────────────────────────────────────────
    "NTPC": "Power & Utilities",
    "POWERGRID": "Power & Utilities",
    "TATAPOWER": "Power & Utilities",
    "ADANIGREEN": "Power & Utilities",
    "ADANIPOWER": "Power & Utilities",
    "ADANITRANS": "Power & Utilities",
    "TORNTPOWER": "Power & Utilities",
    "CESC": "Power & Utilities",
    "NHPC": "Power & Utilities",
    "SJVN": "Power & Utilities",
    "RITES": "Power & Utilities",
    "IRCON": "Power & Utilities",
    "PGCIL": "Power & Utilities",
    "RPOWER": "Power & Utilities",
    "JSW Energy": "Power & Utilities",
    "JSWENERGY": "Power & Utilities",
    "GREENKO": "Power & Utilities",

    # ── Metals & Mining ──────────────────────────────────────────
    "TATASTEEL": "Metals & Mining",
    "JSWSTEEL": "Metals & Mining",
    "HINDALCO": "Metals & Mining",
    "VEDL": "Metals & Mining",
    "NATIONALUM": "Metals & Mining",
    "COALINDIA": "Metals & Mining",
    "NMDC": "Metals & Mining",
    "SAIL": "Metals & Mining",
    "SAILIFE": "Metals & Mining",
    "HINDZINC": "Metals & Mining",
    "MOIL": "Metals & Mining",
    "APLAPOLLO": "Metals & Mining",
    "APL": "Metals & Mining",
    "RATNAMANI": "Metals & Mining",
    "WELSPUNLIV": "Metals & Mining",
    "GODREJIND": "Metals & Mining",
    "JINDALSTEL": "Metals & Mining",
    "JSL": "Metals & Mining",
    "KALYANKJIL": "Metals & Mining",
    "MSTCINDIA": "Metals & Mining",
    "GMRINFRA": "Infrastructure & Eng",

    # ── Infrastructure & Capital Goods ───────────────────────────
    "LT": "Infrastructure & Eng",
    "LARSEN": "Infrastructure & Eng",
    "SIEMENS": "Infrastructure & Eng",
    "ABB": "Infrastructure & Eng",
    "BHEL": "Infrastructure & Eng",
    "HAL": "Infrastructure & Eng",
    "BEL": "Infrastructure & Eng",
    "BHARAT": "Infrastructure & Eng",
    "THERMAX": "Infrastructure & Eng",
    "CUMMINSIND": "Infrastructure & Eng",
    "KEC": "Infrastructure & Eng",
    "KALPATPOWR": "Infrastructure & Eng",
    "PFC": "Infrastructure & Eng",
    "RECLTD": "Infrastructure & Eng",
    "ELGIEQUIP": "Infrastructure & Eng",
    "WABAG": "Infrastructure & Eng",
    "VOLTAMP": "Infrastructure & Eng",
    "SUZLON": "Infrastructure & Eng",
    "INOXWIND": "Infrastructure & Eng",
    "GPIL": "Infrastructure & Eng",
    "NLCINDIA": "Infrastructure & Eng",
    "RAILTEL": "Infrastructure & Eng",
    "RVNL": "Infrastructure & Eng",
    "IRCTC": "Infrastructure & Eng",
    "IRFC": "Infrastructure & Eng",
    "TITAGARH": "Infrastructure & Eng",
    "TEXRAIL": "Infrastructure & Eng",
    "HGINFRA": "Infrastructure & Eng",
    "KNR": "Infrastructure & Eng",
    "AHLUCONT": "Infrastructure & Eng",
    "ITI": "Infrastructure & Eng",
    "COCHINSHIP": "Infrastructure & Eng",

    # ── Real Estate ──────────────────────────────────────────────
    "DLF": "Real Estate",
    "PRESTIGE": "Real Estate",
    "GODREJPROP": "Real Estate",
    "OBEROIRLTY": "Real Estate",
    "BRIGADE": "Real Estate",
    "PHOENIXLTD": "Real Estate",
    "SOBHA": "Real Estate",
    "MAHLIFE": "Real Estate",
    "SUNTECK": "Real Estate",
    "KOLTEPATIL": "Real Estate",
    "ANANTRAJ": "Real Estate",
    "SIGNATURE": "Real Estate",
    "KEYSTONE": "Real Estate",
    "MACROTECH": "Real Estate",

    # ── Cement & Building Materials ──────────────────────────────
    "ULTRACEMCO": "Cement & Materials",
    "SHREECEM": "Cement & Materials",
    "AMBUJACEM": "Cement & Materials",
    "ACC": "Cement & Materials",
    "DALMIACEM": "Cement & Materials",
    "RAMCOCEM": "Cement & Materials",
    "JKCEMENT": "Cement & Materials",
    "HEIDELBERG": "Cement & Materials",
    "BIRLACORPN": "Cement & Materials",
    "INDIACEM": "Cement & Materials",
    "ORIENTCEM": "Cement & Materials",
    "STARCEMENT": "Cement & Materials",
    "ASTRAL": "Cement & Materials",
    "SUPREMEIND": "Cement & Materials",
    "PRINCE": "Cement & Materials",
    "ASIANPAINT": "Cement & Materials",
    "BERGER": "Cement & Materials",
    "KANSAINER": "Cement & Materials",
    "AKZOINDIA": "Cement & Materials",
    "INDIGO": "Cement & Materials",

    # ── Telecom & Media ──────────────────────────────────────────
    "BHARTIARTL": "Telecom & Media",
    "IDEA": "Telecom & Media",
    "TATACOMM": "Telecom & Media",
    "MTNL": "Telecom & Media",
    "HFCL": "Telecom & Media",
    "STLTECH": "Telecom & Media",
    "INDIAMART": "Telecom & Media",
    "JUSTDIAL": "Telecom & Media",
    "ZOMATO": "Telecom & Media",
    "NYKAA": "Telecom & Media",
    "POLICYBZR": "Telecom & Media",
    "PAYTM": "Telecom & Media",
    "DELHIVERY": "Telecom & Media",
    "CARTRADE": "Telecom & Media",
    "AFFLE": "Telecom & Media",
    "NETFLIXINDIA": "Telecom & Media",
    "NAZARA": "Telecom & Media",
    "INFOEDGE": "Telecom & Media",

    # ── Defence & Aerospace ──────────────────────────────────────
    "HAL": "Defence & Aerospace",
    "BEL": "Defence & Aerospace",
    "BEML": "Defence & Aerospace",
    "DATAPATTNS": "Defence & Aerospace",
    "PARAS": "Defence & Aerospace",
    "MTAR": "Defence & Aerospace",
    "ZEN": "Defence & Aerospace",
    "BHARAT": "Defence & Aerospace",
    "MIDHANI": "Defence & Aerospace",
    "DYNAMATIC": "Defence & Aerospace",
    "GRSE": "Defence & Aerospace",
    "MAZDOCK": "Defence & Aerospace",
    "COCHINSHIP": "Defence & Aerospace",

    # ── Chemicals & Specialty ────────────────────────────────────
    "PIDILITIND": "Chemicals & Specialty",
    "SRF": "Chemicals & Specialty",
    "NAVINFLUOR": "Chemicals & Specialty",
    "DEEPAKNITR": "Chemicals & Specialty",
    "AAVAS": "Chemicals & Specialty",
    "FINPIPE": "Chemicals & Specialty",
    "TATACHEM": "Chemicals & Specialty",
    "ATUL": "Chemicals & Specialty",
    "CLEAN": "Chemicals & Specialty",
    "FINOLEX": "Chemicals & Specialty",
    "GALAXY": "Chemicals & Specialty",
    "SUDARSCHEM": "Chemicals & Specialty",
    "BASF": "Chemicals & Specialty",
    "NOCIL": "Chemicals & Specialty",
    "PCBL": "Chemicals & Specialty",
    "CHOLAHLDNG": "Chemicals & Specialty",
    "NEOGEN": "Chemicals & Specialty",
    "VINATI": "Chemicals & Specialty",
    "AARTI": "Chemicals & Specialty",
    "ANURAS": "Chemicals & Specialty",

    # ── Consumer Durables & Electronics ─────────────────────────
    "HAVELLS": "Consumer Durables",
    "VOLTAS": "Consumer Durables",
    "BLUESTAR": "Consumer Durables",
    "WHIRLPOOL": "Consumer Durables",
    "CROMPTON": "Consumer Durables",
    "DIXON": "Consumer Durables",
    "AMBER": "Consumer Durables",
    "VGUARD": "Consumer Durables",
    "ORIENTELEC": "Consumer Durables",
    "BAJAJELE": "Consumer Durables",
    "TITAN": "Consumer Durables",
    "KALYAN": "Consumer Durables",
    "JUBILEE": "Consumer Durables",
    "PC JEWELLER": "Consumer Durables",
    "PRAJIND": "Consumer Durables",
    "SENCO": "Consumer Durables",

    # ── Retail & E-Commerce ──────────────────────────────────────
    "DMART": "Retail & E-Commerce",
    "TRENT": "Retail & E-Commerce",
    "VMART": "Retail & E-Commerce",
    "SHOPERSTOP": "Retail & E-Commerce",
    "PVRINOX": "Retail & E-Commerce",
    "INDIGOPNTS": "Retail & E-Commerce",
    "RELAXO": "Retail & E-Commerce",
    "BATA": "Retail & E-Commerce",
    "CAMPUS": "Retail & E-Commerce",
    "METROBRAND": "Retail & E-Commerce",

    # ── Logistics & Aviation ─────────────────────────────────────
    "INDIGO": "Logistics & Aviation",
    "SPICEJET": "Logistics & Aviation",
    "MAHINDRA": "Logistics & Aviation",
    "BLUEDART": "Logistics & Aviation",
    "GATI": "Logistics & Aviation",
    "VRL": "Logistics & Aviation",
    "TVSSCS": "Logistics & Aviation",
    "CONCOR": "Logistics & Aviation",
    "ALLCARGO": "Logistics & Aviation",
    "TCI": "Logistics & Aviation",
    "MAHLOG": "Logistics & Aviation",

    # ── Agriculture & Fertilisers ────────────────────────────────
    "UPL": "Agriculture & Agrochem",
    "COROMANDEL": "Agriculture & Agrochem",
    "RALLIS": "Agriculture & Agrochem",
    "BAYER": "Agriculture & Agrochem",
    "GNFC": "Agriculture & Agrochem",
    "CHAMBAL": "Agriculture & Agrochem",
    "NFL": "Agriculture & Agrochem",
    "IFFCO": "Agriculture & Agrochem",
    "KSCL": "Agriculture & Agrochem",

    # ── Textile & Apparel ────────────────────────────────────────
    "PAGEIND": "Textiles & Apparel",
    "KPRMILL": "Textiles & Apparel",
    "RAYMOND": "Textiles & Apparel",
    "MANYAVAR": "Textiles & Apparel",
    "ARVIND": "Textiles & Apparel",
    "TRIDENT": "Textiles & Apparel",
    "WELSPUN": "Textiles & Apparel",
    "VARDHMAN": "Textiles & Apparel",
    "GRASIM": "Textiles & Apparel",
}

# ── Smart sector fallback using yfinance (cached, best-effort) ──────────────
import logging as _logging
_sector_cache: dict = {}
_sector_logger = _logging.getLogger(__name__)

def get_sector(symbol: str) -> str:
    """
    Return sector for a symbol. Checks static map first (O(1)),
    then tries yfinance for unknown symbols and caches the result.
    Falls back to 'Other Equities' only if truly unknown.
    """
    # 1. Static map (instant)
    if symbol in SECTOR_MAPPING:
        return SECTOR_MAPPING[symbol]

    # 2. In-memory cache from previous yfinance lookups
    if symbol in _sector_cache:
        return _sector_cache[symbol]

    # 3. Try yfinance (best-effort, no crash)
    try:
        import yfinance as yf
        ticker = yf.Ticker(f"{symbol}.NS")
        info = ticker.fast_info
        # fast_info doesn't have sector; use full info
        full = ticker.info
        raw_sector = full.get("sector") or full.get("industry") or ""
        if raw_sector:
            # Normalise yfinance sector strings to our taxonomy
            sector = _normalise_yf_sector(raw_sector)
            _sector_cache[symbol] = sector
            SECTOR_MAPPING[symbol] = sector   # persist for this session
            return sector
    except Exception as e:
        _sector_logger.debug(f"yfinance sector lookup failed for {symbol}: {e}")

    # 4. Absolute fallback
    _sector_cache[symbol] = "Other Equities"
    return "Other Equities"


def _normalise_yf_sector(raw: str) -> str:
    """Map yfinance sector/industry strings to our internal taxonomy."""
    r = raw.lower()
    if any(x in r for x in ["software", "information technology", "tech", "internet", "semiconductor"]):
        return "IT / Tech"
    if any(x in r for x in ["bank", "financial service", "insurance", "capital market", "nbfc", "asset management"]):
        return "Banking & Financials"
    if any(x in r for x in ["pharma", "drug", "biotech", "healthcare", "hospital", "diagnostic", "medical"]):
        return "Pharma & Healthcare"
    if any(x in r for x in ["fmcg", "consumer staple", "food", "beverage", "tobacco", "household"]):
        return "FMCG & Consumption"
    if any(x in r for x in ["auto", "vehicle", "tyre", "ancillar"]):
        return "Automobiles & EV"
    if any(x in r for x in ["oil", "gas", "petroleum", "energy", "refin"]):
        return "Energy & Oil"
    if any(x in r for x in ["power", "electric utility", "renewable"]):
        return "Power & Utilities"
    if any(x in r for x in ["metal", "steel", "aluminium", "zinc", "copper", "mining", "coal"]):
        return "Metals & Mining"
    if any(x in r for x in ["infrastructure", "engineering", "construction", "capital good", "rail", "defence"]):
        return "Infrastructure & Eng"
    if any(x in r for x in ["real estate", "property", "reit"]):
        return "Real Estate"
    if any(x in r for x in ["cement", "building material", "paint", "ceramic"]):
        return "Cement & Materials"
    if any(x in r for x in ["telecom", "communication", "media", "broadcast"]):
        return "Telecom & Media"
    if any(x in r for x in ["chemical", "specialty", "fertiliser", "agrochemical", "pesticide"]):
        return "Chemicals & Specialty"
    if any(x in r for x in ["consumer durable", "electronic", "appliance"]):
        return "Consumer Durables"
    if any(x in r for x in ["retail", "e-commerce", "trade"]):
        return "Retail & E-Commerce"
    if any(x in r for x in ["logistic", "transport", "aviation", "shipping"]):
        return "Logistics & Aviation"
    if any(x in r for x in ["agriculture", "farm", "agro"]):
        return "Agriculture & Agrochem"
    if any(x in r for x in ["textile", "apparel", "garment", "fashion"]):
        return "Textiles & Apparel"
    return raw.title()  # Return the yfinance value formatted nicely if no match

class PortfolioManager:
    def __init__(self, orchestrator: MultiBrokerOrchestrator):
        self.orchestrator = orchestrator

    async def get_consolidated_holdings(self, account_id: Optional[str] = None) -> List[Dict[str, Any]]:
        clients = [c for c in self.orchestrator.clients if c.is_authenticated]
        if account_id and account_id != 'ALL':
            clients = [c for c in clients if c.account_id == account_id]

        tasks = [client.get_holdings() for client in clients]
        results = await asyncio.gather(*tasks)
        
        aggregated: Dict[str, Dict[str, Any]] = {}
        for account_holdings in results:
            for holding in account_holdings:
                if holding.symbol not in aggregated:
                    aggregated[holding.symbol] = {
                        "symbol": holding.symbol,
                        "qty": 0,
                        "total_qty": 0,
                        "avgPrice": 0.0,
                        "avg_price": 0.0,
                        "currentPrice": holding.current_price,
                        "current_price": holding.current_price,
                        "pnl": 0.0,
                        "total_pnl": 0.0,
                        "pnlPct": 0.0,
                        "pnl_pct": 0.0,
                        "broker": holding.broker,
                        "accountId": holding.account_id,
                        "account_id": holding.account_id
                    }
                agg = aggregated[holding.symbol]
                total_cost = agg["qty"] * agg["avgPrice"] + holding.qty * holding.avg_price
                agg["qty"] += holding.qty
                agg["total_qty"] += holding.qty
                agg["pnl"] += holding.pnl
                agg["total_pnl"] += holding.pnl
                if agg["qty"] > 0:
                    agg["avgPrice"] = total_cost / agg["qty"]
                    agg["avg_price"] = agg["avgPrice"]
                    invested = agg["qty"] * agg["avgPrice"]
                    agg["pnlPct"] = round((agg["pnl"] / invested * 100), 2) if invested > 0 else 0.0
                    agg["pnl_pct"] = agg["pnlPct"]
        return list(aggregated.values())

    async def get_consolidated_mf_holdings(self, account_id: Optional[str] = None) -> List[Dict[str, Any]]:
        clients = [c for c in self.orchestrator.clients if c.is_authenticated]
        if account_id and account_id != 'ALL':
            clients = [c for c in clients if c.account_id == account_id]

        tasks = [client.get_mf_holdings() for client in clients]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        
        mf_list = []
        for account_mf in results:
            if isinstance(account_mf, Exception):
                logger.error(f"Error fetching MF holdings from broker client: {account_mf}")
                continue
            for mf in account_mf:
                mf_list.append({
                    "fund_name": mf.fund_name,
                    "fundName": mf.fund_name,
                    "folio": mf.folio,
                    "quantity": mf.quantity,
                    "qty": mf.quantity,
                    "average_nav": mf.average_nav,
                    "averageNav": mf.average_nav,
                    "last_nav": mf.last_nav,
                    "lastNav": mf.last_nav,
                    "invested_amount": mf.invested_amount,
                    "investedAmount": mf.invested_amount,
                    "current_value": mf.current_value,
                    "currentValue": mf.current_value,
                    "pnl": mf.pnl,
                    "pnl_pct": mf.pnl_pct,
                    "pnlPct": mf.pnl_pct,
                    "broker": mf.broker,
                    "accountId": mf.account_id,
                    "account_id": mf.account_id
                })
        return mf_list

    async def get_consolidated_sips(self, account_id: Optional[str] = None) -> List[Dict[str, Any]]:
        """Fetch active Systematic Investment Plans across connected accounts."""
        clients = [c for c in self.orchestrator.clients if c.is_authenticated]
        if account_id and account_id != 'ALL':
            clients = [c for c in clients if c.account_id == account_id]

        tasks = [client.get_sips() for client in clients]
        results = await asyncio.gather(*tasks)
        
        sip_list = []
        for account_sips in results:
            for s in account_sips:
                sip_list.append({
                    "sip_id": s.sip_id,
                    "fund_name": s.fund_name,
                    "fundName": s.fund_name,
                    "installment_amount": s.installment_amount,
                    "installmentAmount": s.installment_amount,
                    "frequency": s.frequency,
                    "next_trigger_date": s.next_trigger_date,
                    "nextTriggerDate": s.next_trigger_date,
                    "status": s.status,
                    "completed_installments": s.completed_installments,
                    "completedInstallments": s.completed_installments,
                    "broker": s.broker,
                    "account_id": s.account_id,
                    "accountId": s.account_id
                })
        return sip_list

    async def get_consolidated_positions(self, account_id: Optional[str] = None) -> List[Dict[str, Any]]:
        clients = [c for c in self.orchestrator.clients if c.is_authenticated]
        if account_id and account_id != 'ALL':
            clients = [c for c in clients if c.account_id == account_id]

        tasks = [client.get_positions() for client in clients]
        results = await asyncio.gather(*tasks)
        
        aggregated: Dict[str, Dict[str, Any]] = {}
        for account_positions in results:
            for pos in account_positions:
                if pos.symbol not in aggregated:
                    aggregated[pos.symbol] = {
                        "symbol": pos.symbol,
                        "qty": 0,
                        "total_qty": 0,
                        "avgPrice": pos.avg_price,
                        "avg_price": pos.avg_price,
                        "currentPrice": pos.current_price,
                        "current_price": pos.current_price,
                        "pnl": 0.0,
                        "total_pnl": 0.0,
                        "product": pos.product,
                        "broker": pos.broker,
                        "accountId": pos.account_id,
                        "account_id": pos.account_id
                    }
                agg = aggregated[pos.symbol]
                agg["qty"] += pos.qty
                agg["total_qty"] += pos.qty
                agg["pnl"] += pos.pnl
                agg["total_pnl"] += pos.pnl
        return list(aggregated.values())

    async def get_consolidated_open_orders(self, account_id: Optional[str] = None) -> List[Dict[str, Any]]:
        """Fetch pending/open limit & stop-loss orders across connected accounts."""
        clients = [c for c in self.orchestrator.clients if c.is_authenticated]
        if account_id and account_id != 'ALL':
            clients = [c for c in clients if c.account_id == account_id]

        tasks = [client.get_order_book() for client in clients]
        results = await asyncio.gather(*tasks)
        
        open_orders = []
        for account_orders in results:
            for o in account_orders:
                st = str(o.status).upper()
                if st in ("OPEN", "TRIGGER PENDING", "PENDING", "SUBMITTED"):
                    open_orders.append({
                        "order_id": o.order_id,
                        "orderId": o.order_id,
                        "symbol": o.symbol,
                        "transaction_type": o.tx_type,
                        "transactionType": o.tx_type,
                        "quantity": o.qty,
                        "qty": o.qty,
                        "price": o.price,
                        "trigger_price": getattr(o, "trigger_price", 0.0),
                        "triggerPrice": getattr(o, "trigger_price", 0.0),
                        "order_type": getattr(o, "order_type", "LIMIT"),
                        "orderType": getattr(o, "order_type", "LIMIT"),
                        "product": getattr(o, "product", "CNC"),
                        "status": o.status,
                        "timestamp": o.timestamp.isoformat() if hasattr(o, "timestamp") and o.timestamp else "",
                        "broker": o.broker,
                        "account_id": o.account_id,
                        "accountId": o.account_id
                    })
        return open_orders

    async def get_portfolio_summary(self, account_id: Optional[str] = None) -> Dict[str, Any]:
        clients = [c for c in self.orchestrator.clients if c.is_authenticated]
        if account_id and account_id != 'ALL':
            clients = [c for c in clients if c.account_id == account_id]

        tasks = [client.get_margins() for client in clients]
        margins = await asyncio.gather(*tasks)
        
        total_cash = sum(m.available_cash for m in margins)
        total_used = sum(m.used_margin for m in margins)
        
        stock_holdings = await self.get_consolidated_holdings(account_id)
        stock_pnl = sum((h.get("pnl") or h.get("total_pnl") or 0.0) for h in stock_holdings)
        stock_holdings_value = sum((h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0) for h in stock_holdings)
        stock_invested = sum((h.get("qty") or h.get("total_qty") or 0) * (h.get("avgPrice") or h.get("avg_price") or 0.0) for h in stock_holdings)

        mf_holdings = await self.get_consolidated_mf_holdings(account_id)
        mf_pnl = sum((m.get("pnl") or 0.0) for m in mf_holdings)
        mf_value = sum((m.get("current_value") or m.get("currentValue") or 0.0) for m in mf_holdings)
        mf_invested = sum((m.get("invested_amount") or m.get("investedAmount") or 0.0) for m in mf_holdings)

        sips = await self.get_consolidated_sips(account_id)
        active_sips_count = len([s for s in sips if s.get("status") == "ACTIVE"])
        monthly_sip_commitment = sum(s.get("installment_amount", 0.0) for s in sips if s.get("status") == "ACTIVE")

        open_orders = await self.get_consolidated_open_orders(account_id)
        open_orders_count = len(open_orders)

        total_invested = stock_invested + mf_invested
        total_value = total_cash + stock_holdings_value + mf_value
        total_pnl = stock_pnl + mf_pnl
        total_pnl_pct = round((total_pnl / total_invested * 100), 2) if total_invested > 0 else 0.0

        return {
            "total_value": round(total_value, 2),
            "totalValue": round(total_value, 2),
            "total_invested": round(total_invested, 2),
            "totalInvested": round(total_invested, 2),
            "total_pnl": round(total_pnl, 2),
            "totalPnl": round(total_pnl, 2),
            "total_pnl_pct": total_pnl_pct,
            "totalPnlPct": total_pnl_pct,
            "total_cash": round(total_cash, 2),
            "totalCash": round(total_cash, 2),

            "total_stock_value": round(stock_holdings_value, 2),
            "totalStockValue": round(stock_holdings_value, 2),
            "total_stock_invested": round(stock_invested, 2),
            "totalStockInvested": round(stock_invested, 2),
            "total_stock_pnl": round(stock_pnl, 2),
            "totalStockPnl": round(stock_pnl, 2),
            "total_stock_pnl_pct": round((stock_pnl / stock_invested * 100), 2) if stock_invested > 0 else 0.0,
            "totalStockPnlPct": round((stock_pnl / stock_invested * 100), 2) if stock_invested > 0 else 0.0,

            "total_mf_value": round(mf_value, 2),
            "totalMfValue": round(mf_value, 2),
            "total_mf_invested": round(mf_invested, 2),
            "totalMfInvested": round(mf_invested, 2),
            "total_mf_pnl": round(mf_pnl, 2),
            "totalMfPnl": round(mf_pnl, 2),
            "total_mf_pnl_pct": round((mf_pnl / mf_invested * 100), 2) if mf_invested > 0 else 0.0,
            "totalMfPnlPct": round((mf_pnl / mf_invested * 100), 2) if mf_invested > 0 else 0.0,

            "active_sips_count": active_sips_count,
            "activeSipsCount": active_sips_count,
            "monthly_sip_commitment": round(monthly_sip_commitment, 2),
            "monthlySipCommitment": round(monthly_sip_commitment, 2),
            "open_orders_count": open_orders_count,
            "openOrdersCount": open_orders_count,

            "total_used_margin": round(total_used, 2),
            "totalUsedMargin": round(total_used, 2)
        }

    async def get_family_portfolio_analysis(self) -> Dict[str, Any]:
        authenticated_clients = [c for c in self.orchestrator.clients if c.is_authenticated]
        
        summary = await self.get_portfolio_summary()
        total_family_value = summary["total_value"] or 1.0

        account_analyses = []
        sector_totals: Dict[str, float] = {}
        concentration_risks = []

        all_holdings = await self.get_consolidated_holdings()

        # Compute sector weights
        for h in all_holdings:
            val = (h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0)
            sec = get_sector(h["symbol"])
            sector_totals[sec] = sector_totals.get(sec, 0.0) + val
            pct = (val / total_family_value) * 100
            if pct >= 8.0:
                concentration_risks.append({
                    "symbol": h["symbol"],
                    "value": round(val, 2),
                    "percentage": round(pct, 2),
                    "risk_level": "HIGH" if pct >= 15.0 else "MEDIUM"
                })

        sector_breakdown = [
            {"sector": sec, "value": round(val, 2), "percentage": round((val / total_family_value) * 100, 2)}
            for sec, val in sector_totals.items()
        ]
        sector_breakdown.sort(key=lambda x: x["value"], reverse=True)

        # Top equity holdings by market value (for dashboard/drawer widgets)
        top_holdings_list = []
        for h in all_holdings:
            qty = h.get("qty") or h.get("total_qty") or 0
            price = h.get("currentPrice") or h.get("current_price") or 0.0
            avg = h.get("avgPrice") or h.get("avg_price") or 0.0
            val = qty * price
            inv = qty * avg
            pnl = val - inv
            pnl_pct = round((pnl / inv) * 100, 2) if inv > 0 else 0.0
            top_holdings_list.append({
                "symbol": h.get("symbol", ""),
                "value": round(val, 2),
                "pnl": round(pnl, 2),
                "return_pct": pnl_pct,
            })
        top_holdings_list.sort(key=lambda x: x["value"], reverse=True)
        top_holdings_list = top_holdings_list[:10]

        for client in authenticated_clients:
            c_holdings = await client.get_holdings()
            c_mf = await client.get_mf_holdings()
            c_margins = await client.get_margins()
            c_sips = await client.get_sips()

            c_stock_val = sum(h.qty * h.current_price for h in c_holdings)
            c_stock_inv = sum(h.qty * h.avg_price for h in c_holdings)
            c_stock_pnl = sum(h.pnl for h in c_holdings)
            
            c_mf_val = sum(m.current_value for m in c_mf)
            c_mf_inv = sum(m.invested_amount for m in c_mf)
            c_mf_pnl = sum(m.pnl for m in c_mf)
            
            c_cash = c_margins.available_cash
            c_total_val = c_stock_val + c_mf_val + c_cash
            c_total_inv = c_stock_inv + c_mf_inv
            c_total_pnl = c_stock_pnl + c_mf_pnl
            c_total_pnl_pct = round((c_total_pnl / c_total_inv * 100), 2) if c_total_inv > 0 else 0.0

            account_analyses.append({
                "account_id": client.account_id,
                "label": client.config.label,
                "broker": client.broker_name.upper(),
                "user_id": client.config.user_id,
                "allocation_weight": client.config.allocation_weight,
                "stock_holdings_count": len(c_holdings),
                "stock_value": round(c_stock_val, 2),
                "stock_invested": round(c_stock_inv, 2),
                "stock_pnl": round(c_stock_pnl, 2),
                "mf_holdings_count": len(c_mf),
                "mf_value": round(c_mf_val, 2),
                "mf_invested": round(c_mf_inv, 2),
                "mf_pnl": round(c_mf_pnl, 2),
                "sips_count": len(c_sips),
                "sip_commitment": sum(s.installment_amount for s in c_sips if s.status == "ACTIVE"),
                "cash_balance": round(c_cash, 2),
                "total_account_value": round(c_total_val, 2),
                "total_account_invested": round(c_total_inv, 2),
                "total_account_pnl": round(c_total_pnl, 2),
                "total_account_pnl_pct": c_total_pnl_pct,
                "share_of_family_wealth_pct": round((c_total_val / total_family_value) * 100, 2)
            })

        return {
            "family_total_value": round(total_family_value, 2),
            "family_total_invested": summary["total_invested"],
            "family_total_pnl": summary["total_pnl"],
            "family_total_pnl_pct": summary["total_pnl_pct"],
            "asset_allocation": {
                "stocks": round(summary["total_stock_value"], 2),
                "stocks_pct": round((summary["total_stock_value"] / total_family_value) * 100, 2),
                "mutual_funds": round(summary["total_mf_value"], 2),
                "mutual_funds_pct": round((summary["total_mf_value"] / total_family_value) * 100, 2),
                "cash": round(summary["total_cash"], 2),
                "cash_pct": round((summary["total_cash"] / total_family_value) * 100, 2)
            },
            # Yield breakdown by asset class — powers the Yield Breakdown widget
            "yield_by_asset_class": {
                "Equities": round(summary["total_stock_pnl_pct"], 2),
                "Mutual Funds": round(summary["total_mf_pnl_pct"], 2),
                "Portfolio": round(summary["total_pnl_pct"], 2),
            },
            # Top holdings by absolute value — powers dashboard drawer top contributors
            "top_holdings": top_holdings_list,
            "accounts_breakdown": account_analyses,
            "sector_breakdown": sector_breakdown,
            "concentration_risks": concentration_risks
        }
