"""PortfolioManager class with individual and family portfolio analyzer."""
from __future__ import annotations
import asyncio
import logging
from typing import List, Dict, Any, Optional, Tuple, Union
from brokers.base import BrokerClient, Holding, Position, MFHolding, SIPItem
from .multi_broker import MultiBrokerOrchestrator

logger = logging.getLogger(__name__)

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
_sector_cache: dict = {}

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
        full = ticker.info
        raw_sector = full.get("sector") or full.get("industry") or ""
        if raw_sector:
            # Normalise yfinance sector strings to our taxonomy
            sector = _normalise_yf_sector(raw_sector)
            if len(_sector_cache) > 300:
                _sector_cache.pop(next(iter(_sector_cache)))
            _sector_cache[symbol] = sector
            SECTOR_MAPPING[symbol] = sector   # persist for this session
            return sector
    except Exception as e:
        logger.debug(f"yfinance sector lookup failed for {symbol}: {e}")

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

# ─── Mutual Fund ISIN to Clean Scheme Name Map ───────────────────────────────
MF_ISIN_MAP = {
    "INF579M01AN2": "Parag Parikh Flexi Cap Fund - Direct Growth",
    "INF579M01AO0": "Parag Parikh Tax Saver Fund - Direct Growth",
    "INF579M01018": "Parag Parikh Flexi Cap Fund - Regular Growth",
    "INF767K01011": "Mirae Asset Large Cap Fund - Direct Growth",
    "INF767K01037": "Mirae Asset ELSS Tax Saver Fund - Direct Growth",
    "INF767K01581": "Mirae Asset Midcap Fund - Direct Growth",
    "INF767K01EM6": "Mirae Asset Great Consumer Fund - Direct Growth",
    "INF179K01BE2": "HDFC Top 100 Fund - Direct Growth",
    "INF179K01CY1": "HDFC Mid-Cap Opportunities Fund - Direct Growth",
    "INF179K01CN4": "HDFC Small Cap Fund - Direct Growth",
    "INF179K01234": "HDFC Flexi Cap Fund - Direct Growth",
    "INF179K01986": "HDFC Balanced Advantage Fund - Direct Growth",
    "INF200K01UK8": "SBI Bluechip Fund - Direct Growth",
    "INF200K01VR0": "SBI Small Cap Fund - Direct Growth",
    "INF200K01TO4": "SBI Magnum Midcap Fund - Direct Growth",
    "INF200K01TJ4": "SBI Contra Fund - Direct Growth",
    "INF200K01460": "SBI Long Term Equity Fund (ELSS) - Direct Growth",
    "INF846K01133": "Axis Small Cap Fund - Direct Growth",
    "INF846K01018": "Axis Bluechip Fund - Direct Growth",
    "INF846K01208": "Axis Midcap Fund - Direct Growth",
    "INF846K01CX4": "Axis Flexi Cap Fund - Direct Growth",
    "INF846K01729": "Axis Long Term Equity Fund (ELSS) - Direct Growth",
    "INF209K01UN8": "Quant Small Cap Fund - Direct Growth",
    "INF209K01UM0": "Quant Mid Cap Fund - Direct Growth",
    "INF209K01UL2": "Quant Flexi Cap Fund - Direct Growth",
    "INF209K01UO6": "Quant Active Fund - Direct Growth",
    "INF209K01157": "Aditya Birla Sun Life Frontline Equity Fund - Direct Growth",
    "INF209K01165": "Aditya Birla Sun Life Tax Relief 96 - Direct Growth",
    "INF204K01844": "Nippon India Growth Fund - Direct Growth",
    "INF204K01851": "Nippon India Small Cap Fund - Direct Growth",
    "INF204K01919": "Nippon India Large Cap Fund - Direct Growth",
    "INF204K01703": "Nippon India Multi Cap Fund - Direct Growth",
    "INF109K01BN2": "ICICI Prudential Bluechip Fund - Direct Growth",
    "INF109K01BO0": "ICICI Prudential Value Discovery Fund - Direct Growth",
    "INF109K01CA7": "ICICI Prudential Commodities Fund - Direct Growth",
    "INF174K01LS2": "Kotak Emerging Equity Fund - Direct Growth",
    "INF174K01LK9": "Kotak Small Cap Fund - Direct Growth",
    "INF174K01LG7": "Kotak Flexicap Fund - Direct Growth",
    "INF789F01AU9": "UTI Nifty 50 Index Fund - Direct Growth",
    "INF789F01AV7": "UTI Nifty Next 50 Index Fund - Direct Growth",
    "INF789F01AW5": "UTI Flexi Cap Fund - Direct Growth",
    "INF277K01584": "Tata Digital India Fund - Direct Growth",
    "INF277K01626": "Tata Small Cap Fund - Direct Growth",
    "INF277K01600": "Tata Balanced Advantage Fund - Direct Growth",
    "INF740K01021": "DSP Midcap Fund - Direct Growth",
    "INF740K01047": "DSP Small Cap Fund - Direct Growth",
    "INF740K01013": "DSP Flexi Cap Fund - Direct Growth",
    "INF247L01644": "Motilal Oswal Midcap Fund - Direct Growth",
    "INF247L01651": "Motilal Oswal Large and Midcap Fund - Direct Growth",
    "INF247L01669": "Motilal Oswal Nasdaq 100 FoF - Direct Growth",
    "INF846K01EW2": "Parag Parikh Flexi Cap Fund - Direct Growth",
    "INF769K01EZ5": "Mirae Asset Large & Midcap Fund - Direct Growth",
    "INF769K01EY8": "Mirae Asset Large & Midcap Fund - Regular Growth",
    "INF769K01100": "Mirae Asset Large Cap Fund - Direct Growth",
    "INF200K01048": "SBI Bluechip Fund - Direct Growth",
    "INF204K01W68": "Nippon India Small Cap Fund - Direct Growth",
    "INF204K01L04": "Nippon India Small Cap Fund - Direct Growth",
    "INF109K012R0": "ICICI Prudential Bluechip Fund - Direct Growth",
    "INF209K01164": "Aditya Birla Sun Life Frontline Equity Fund - Direct Growth",
    "INF179K01965": "HDFC Mid-Cap Opportunities Fund - Regular Growth",
    "INF179K01974": "HDFC Mid-Cap Opportunities Fund - Direct Growth",
    "INF966L01018": "Quant ELSS Tax Saver Fund - Direct Growth",
    "INF205K01NT8": "Legacy ELSS Fund - Direct Growth",
    "INF846K01111": "Axis Long Term Equity Fund - Direct Growth",
}

def resolve_mf_name_and_symbol(
    raw_name: str, 
    raw_symbol: str = "", 
    extra_map: Optional[Dict[str, str]] = None
) -> Tuple[str, str]:
    """Resolve clean human-readable Mutual Fund name and symbol/ISIN code."""
    name = (raw_name or "").strip()
    sym = (raw_symbol or "").strip()

    lookup = dict(MF_ISIN_MAP)
    if extra_map:
        lookup.update(extra_map)

    # If raw_name is an ISIN but raw_symbol is a human-readable scheme name, swap them
    if name.startswith("INF") and sym and not sym.startswith("INF"):
        name, sym = sym, name

    # Resolve human name from ISIN if name is an ISIN
    if name.startswith("INF") and name in lookup:
        sym = sym or name
        name = lookup[name]
    elif sym.startswith("INF") and sym in lookup:
        if not name or name.startswith("INF"):
            name = lookup[sym]
    elif not name:
        name = sym or "Mutual Fund Scheme"

    if not sym:
        sym = name.split(" - ")[0] if " - " in name else name

    # If name still equals sym and is an ISIN code, check lookup again
    if name == sym and name.startswith("INF") and name in lookup:
        name = lookup[name]

    return name, sym


def to_monthly_sip(sip: Union[Dict[str, Any], Any]) -> float:
    """Normalize any periodic SIP installment (WEEKLY, FORTNIGHTLY, QUARTERLY, ANNUAL, DAILY) to true monthly run-rate."""
    if isinstance(sip, dict):
        amt = float(sip.get("installment_amount") or sip.get("installmentAmount") or 0.0)
        freq = str(sip.get("frequency") or "MONTHLY").upper().strip()
    else:
        amt = float(getattr(sip, "installment_amount", 0.0) or 0.0)
        freq = str(getattr(sip, "frequency", "MONTHLY") or "MONTHLY").upper().strip()

    if "WEEK" in freq and "FORTNIGHT" not in freq and "BIWEEK" not in freq:
        return (amt * 52.0) / 12.0
    elif "FORTNIGHT" in freq or "BIWEEK" in freq:
        return (amt * 26.0) / 12.0
    elif "QUARTER" in freq:
        return amt / 3.0
    elif "HALF" in freq or "SEMI" in freq:
        return amt / 6.0
    elif "YEAR" in freq or "ANNUAL" in freq:
        return amt / 12.0
    elif "DAY" in freq or "DAILY" in freq:
        return amt * 30.0
    return amt


def is_weekly_sip(sip: Union[Dict[str, Any], Any]) -> bool:
    """Return True if SIP frequency is weekly."""
    if isinstance(sip, dict):
        freq = str(sip.get("frequency") or "").upper().strip()
    else:
        freq = str(getattr(sip, "frequency", "") or "").upper().strip()
    return "WEEK" in freq and "FORTNIGHT" not in freq and "BIWEEK" not in freq


class PortfolioManager:
    CACHE_TTL = 4.0  # 4 seconds in-memory cache TTL for rapid multi-tab navigation

    def __init__(self, orchestrator: Optional[MultiBrokerOrchestrator] = None):
        if orchestrator is None:
            try:
                from auth.token_manager import TokenManager
                from orchestrator.multi_broker import MultiBrokerOrchestrator
                tm = TokenManager()
                orchestrator = MultiBrokerOrchestrator(tm)
            except Exception:
                orchestrator = None
        self.orchestrator = orchestrator
        self._cache: Dict[str, Any] = {}
        self._cache_time: Dict[str, float] = {}
        self._in_flight: Dict[str, asyncio.Future] = {}

    def get_broker(self, account_id: Optional[str] = None) -> Optional[Any]:
        """Resolves broker client via orchestrator TokenManager."""
        if self.orchestrator and hasattr(self.orchestrator, 'get_client') and account_id is not None:
            client = self.orchestrator.get_client(account_id)
            if client:
                return client
        clients = self._get_clients()
        return clients[0] if clients else None

    def get_all_brokers(self) -> List[Any]:
        return self._get_clients()

    def invalidate_cache(self):
        """Clears all in-memory portfolio cache."""
        self._cache.clear()
        self._cache_time.clear()

    async def _cached_call(self, key: str, coro_fn, ttl: float = CACHE_TTL, force_refresh: bool = False):
        import time
        now = time.time()
        if not force_refresh and key in self._cache and (now - self._cache_time.get(key, 0)) < ttl:
            return self._cache[key]

        if key in self._in_flight:
            return await self._in_flight[key]

        fut = asyncio.get_running_loop().create_future()
        self._in_flight[key] = fut
        try:
            res = await coro_fn()
            self._cache[key] = res
            self._cache_time[key] = time.time()
            if not fut.done():
                fut.set_result(res)
            return res
        except Exception as e:
            if not fut.done():
                fut.set_exception(e)
            raise e
        finally:
            self._in_flight.pop(key, None)

    def _get_clients(self) -> List[Any]:
        if not self.orchestrator:
            return []
        cls = getattr(self.orchestrator, 'clients', [])
        if isinstance(cls, dict):
            return list(cls.values())
        return list(cls)

    @staticmethod
    def _client_matches_account(client: Any, target_account_id: Optional[str]) -> bool:
        if not target_account_id or target_account_id == 'ALL':
            return True
        target = target_account_id.strip().lower()
        c_acc = str(getattr(client, 'account_id', '') or '').strip().lower()
        c_user = str(getattr(client, 'user_id', '') or getattr(client, 'userId', '') or '').strip().lower()
        return (
            c_acc == target or
            c_user == target or
            c_acc.endswith(f"_{target}") or
            target.endswith(f"_{c_acc}") or
            c_acc == f"zerodha_{target}" or
            c_acc == f"angelone_{target}" or
            c_acc == f"upstox_{target}"
        )

    async def get_consolidated_holdings(self, account_id: Optional[str] = None, force_refresh: bool = False) -> List[Dict[str, Any]]:
        key = f"holdings_{account_id or 'ALL'}"
        async def _fetch():
            all_clients = self._get_clients()
            clients = [c for c in all_clients if getattr(c, 'is_authenticated', False)]
            if not clients and all_clients:
                clients = all_clients
            if account_id and account_id != 'ALL':
                clients = [c for c in clients if self._client_matches_account(c, account_id)]

            tasks = [client.get_holdings() for client in clients]
            results = await asyncio.gather(*tasks, return_exceptions=True)
            
            holdings_list: List[Dict[str, Any]] = []
            for account_holdings in results:
                if isinstance(account_holdings, BaseException):
                    logger.error(f"Error fetching holdings from broker: {account_holdings}")
                    continue
                for holding in (account_holdings or []):
                    close_p = float(getattr(holding, "close_price", 0.0) or 0.0)
                    day_chg = float(getattr(holding, "day_change", 0.0) or 0.0)
                    day_pct = float(getattr(holding, "day_change_pct", 0.0) or 0.0)
                    holdings_list.append({
                        "symbol": holding.symbol,
                        "qty": holding.qty,
                        "total_qty": holding.qty,
                        "avgPrice": holding.avg_price,
                        "avg_price": holding.avg_price,
                        "currentPrice": holding.current_price,
                        "current_price": holding.current_price,
                        "closePrice": close_p,
                        "close_price": close_p,
                        "prev_close": close_p,
                        "dayChange": day_chg,
                        "day_change": day_chg,
                        "dayChangePct": day_pct,
                        "day_change_pct": day_pct,
                        "pnl": holding.pnl,
                        "total_pnl": holding.pnl,
                        "pnlPct": holding.pnl_pct,
                        "pnl_pct": holding.pnl_pct,
                        "broker": holding.broker,
                        "accountId": holding.account_id,
                        "account_id": holding.account_id
                    })
            return holdings_list

        return await self._cached_call(key, _fetch, force_refresh=force_refresh)

    async def get_consolidated_mf_holdings(self, account_id: Optional[str] = None, force_refresh: bool = False) -> List[Dict[str, Any]]:
        key = f"mf_{account_id or 'ALL'}"
        async def _fetch():
            all_clients = self._get_clients()
            clients = [c for c in all_clients if getattr(c, 'is_authenticated', False)]
            if not clients and all_clients:
                clients = all_clients
            if account_id and account_id != 'ALL':
                clients = [c for c in clients if self._client_matches_account(c, account_id)]

            tasks = [client.get_mf_holdings() for client in clients]
            results = await asyncio.gather(*tasks, return_exceptions=True)
            
            mf_list = []
            for account_mf in results:
                if isinstance(account_mf, BaseException):
                    logger.error(f"Error fetching MF holdings from broker client: {account_mf}")
                    continue
                for mf in (account_mf or []):
                    clean_name, clean_sym = resolve_mf_name_and_symbol(
                        mf.fund_name, 
                        getattr(mf, "tradingsymbol", "")
                    )
                    mf_list.append({
                        "fund_name": clean_name,
                        "fundName": clean_name,
                        "tradingsymbol": clean_sym,
                        "symbol": clean_sym,
                        "isin": clean_sym if clean_sym.startswith("INF") else "",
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

            # Merge imported external CAS folios if account_id is None, 'ALL', or 'external_cas'
            if not account_id or account_id in ('ALL', 'external_cas'):
                try:
                    from orchestrator.cas_parser import CASParser
                    cas_holdings = CASParser().get_imported_holdings()
                    for ch in cas_holdings:
                        # Avoid duplicates if broker already reported this exact folio & symbol
                        if any(existing.get("folio") == ch.get("folio_number") and existing.get("symbol") == ch.get("symbol") for existing in mf_list):
                            continue
                        mf_list.append({
                            "fund_name": ch.get("scheme_name", ""),
                            "fundName": ch.get("scheme_name", ""),
                            "tradingsymbol": ch.get("symbol", ""),
                            "symbol": ch.get("symbol", ""),
                            "isin": ch.get("isin", ""),
                            "folio": ch.get("folio_number", ""),
                            "quantity": ch.get("units", 0.0),
                            "qty": ch.get("units", 0.0),
                            "average_nav": ch.get("nav", 0.0),
                            "averageNav": ch.get("nav", 0.0),
                            "last_nav": ch.get("last_nav", ch.get("nav", 0.0)),
                            "lastNav": ch.get("last_nav", ch.get("nav", 0.0)),
                            "invested_amount": ch.get("invested_amount", 0.0),
                            "investedAmount": ch.get("invested_amount", 0.0),
                            "current_value": ch.get("current_value", 0.0),
                            "currentValue": ch.get("current_value", 0.0),
                            "pnl": ch.get("pnl", 0.0),
                            "pnl_pct": ch.get("pnl_pct", 0.0),
                            "pnlPct": ch.get("pnl_pct", 0.0),
                            "broker": "CAS (CAMS/KFintech)",
                            "accountId": ch.get("account_id", "external_cas"),
                            "account_id": ch.get("account_id", "external_cas"),
                            "is_regular_plan": ch.get("is_regular_plan", False),
                            "annual_ter_drag_rupee": ch.get("annual_ter_drag_rupee", 0.0)
                        })
                except Exception as e:
                    logger.debug(f"Error loading imported CAS holdings: {e}")

            return mf_list

        return await self._cached_call(key, _fetch, force_refresh=force_refresh)

    async def get_consolidated_sips(self, account_id: Optional[str] = None, force_refresh: bool = False) -> List[Dict[str, Any]]:
        """Fetch active Systematic Investment Plans across connected accounts."""
        key = f"sips_{account_id or 'ALL'}"
        async def _fetch():
            all_clients = self._get_clients()
            clients = [c for c in all_clients if getattr(c, 'is_authenticated', False)]
            if not clients and all_clients:
                clients = all_clients
            if account_id and account_id != 'ALL':
                clients = [c for c in clients if self._client_matches_account(c, account_id)]

            # Pre-build dynamic lookup from MF holdings across accounts
            mf_lookup: Dict[str, str] = dict(MF_ISIN_MAP)
            try:
                mf_holdings = await self.get_consolidated_mf_holdings(account_id)
                for h in (mf_holdings or []):
                    h_sym = str(h.get("tradingsymbol") or h.get("symbol") or h.get("isin") or "").strip()
                    h_name = str(h.get("fund_name") or h.get("fundName") or "").strip()
                    if h_sym and h_name and not h_name.startswith("INF"):
                        mf_lookup[h_sym] = h_name
            except Exception as e:
                logger.debug(f"Could not build MF holdings lookup: {e}")

            tasks = [client.get_sips() for client in clients]
            results = await asyncio.gather(*tasks, return_exceptions=True)
            
            sip_list = []
            for account_sips in results:
                if isinstance(account_sips, BaseException):
                    logger.error(f"Error fetching SIPs from broker client: {account_sips}")
                    continue
                for s in (account_sips or []):
                    clean_name, clean_sym = resolve_mf_name_and_symbol(
                        s.fund_name, 
                        getattr(s, "tradingsymbol", ""),
                        extra_map=mf_lookup
                    )
                    sip_list.append({
                        "sip_id": s.sip_id,
                        "fund_name": clean_name,
                        "fundName": clean_name,
                        "tradingsymbol": clean_sym,
                        "symbol": clean_sym,
                        "installment_amount": s.installment_amount,
                        "installmentAmount": s.installment_amount,
                        "frequency": s.frequency,
                        "monthly_equivalent": round(to_monthly_sip(s), 2),
                        "monthlyEquivalent": round(to_monthly_sip(s), 2),
                        "is_weekly": is_weekly_sip(s),
                        "isWeekly": is_weekly_sip(s),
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

        return await self._cached_call(key, _fetch, force_refresh=force_refresh)

    async def get_consolidated_positions(self, account_id: Optional[str] = None, force_refresh: bool = False) -> List[Dict[str, Any]]:
        key = f"positions_{account_id or 'ALL'}"
        async def _fetch():
            all_clients = self._get_clients()
            clients = [c for c in all_clients if getattr(c, 'is_authenticated', False)]
            if not clients and all_clients:
                clients = all_clients
            if account_id and account_id != 'ALL':
                clients = [c for c in clients if self._client_matches_account(c, account_id)]

            tasks = [client.get_positions() for client in clients]
            results = await asyncio.gather(*tasks, return_exceptions=True)
            
            positions_list: List[Dict[str, Any]] = []
            for account_positions in results:
                if isinstance(account_positions, BaseException):
                    logger.error(f"Error fetching positions from broker: {account_positions}")
                    continue
                for pos in (account_positions or []):
                    positions_list.append({
                        "symbol": pos.symbol,
                        "qty": pos.qty,
                        "total_qty": pos.qty,
                        "avgPrice": pos.avg_price,
                        "avg_price": pos.avg_price,
                        "currentPrice": pos.current_price,
                        "current_price": pos.current_price,
                        "pnl": pos.pnl,
                        "total_pnl": pos.pnl,
                        "product": pos.product,
                        "broker": pos.broker,
                        "accountId": pos.account_id,
                        "account_id": pos.account_id
                    })
            return positions_list

        return await self._cached_call(key, _fetch, force_refresh=force_refresh)

    async def get_consolidated_open_orders(self, account_id: Optional[str] = None, force_refresh: bool = False) -> List[Dict[str, Any]]:
        """Fetch pending/open limit & stop-loss orders across connected accounts."""
        key = f"orders_{account_id or 'ALL'}"
        async def _fetch():
            all_clients = self._get_clients()
            clients = [c for c in all_clients if getattr(c, 'is_authenticated', False)]
            if not clients and all_clients:
                clients = all_clients
            if account_id and account_id != 'ALL':
                clients = [c for c in clients if self._client_matches_account(c, account_id)]

            tasks = [client.get_order_book() for client in clients]
            results = await asyncio.gather(*tasks, return_exceptions=True)
            
            open_orders = []
            for account_orders in results:
                if isinstance(account_orders, BaseException):
                    logger.error(f"Error fetching order book from broker: {account_orders}")
                    continue
                for o in (account_orders or []):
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

        return await self._cached_call(key, _fetch, force_refresh=force_refresh)

    async def get_portfolio_summary(self, account_id: Optional[str] = None, force_refresh: bool = False) -> Dict[str, Any]:
        key = f"summary_{account_id or 'ALL'}"
        async def _fetch():
            all_clients = self._get_clients()
            clients = [c for c in all_clients if getattr(c, 'is_authenticated', False)]
            if not clients and all_clients:
                clients = all_clients
            if account_id and account_id != 'ALL':
                clients = [c for c in clients if self._client_matches_account(c, account_id)]

            # Fetch margins, stock holdings, mf holdings, sips, open orders concurrently in parallel!
            margin_tasks = [client.get_margins() for client in clients]
            margins_res, stock_holdings, mf_holdings, sips, open_orders = await asyncio.gather(
                asyncio.gather(*margin_tasks, return_exceptions=True),
                self.get_consolidated_holdings(account_id, force_refresh=force_refresh),
                self.get_consolidated_mf_holdings(account_id, force_refresh=force_refresh),
                self.get_consolidated_sips(account_id, force_refresh=force_refresh),
                self.get_consolidated_open_orders(account_id, force_refresh=force_refresh),
                return_exceptions=True
            )

            margins = [m for m in (margins_res if isinstance(margins_res, list) else []) if not isinstance(m, Exception)]
            stock_holdings = stock_holdings if isinstance(stock_holdings, list) else []
            mf_holdings = mf_holdings if isinstance(mf_holdings, list) else []
            sips = sips if isinstance(sips, list) else []
            open_orders = open_orders if isinstance(open_orders, list) else []

            total_cash = sum(getattr(m, "available_cash", 0.0) for m in margins)
            total_used = sum(getattr(m, "used_margin", 0.0) for m in margins)
            total_collateral = sum(getattr(m, "total_collateral", 0.0) for m in margins)
            total_margin_limit = total_cash + total_collateral + total_used
            margin_utilization_pct = round((total_used / total_margin_limit * 100), 2) if total_margin_limit > 0 else 0.0
            margin_deficit = max(0.0, total_used - (total_cash + total_collateral)) if (total_cash + total_collateral) < total_used else 0.0
            margin_status = "DEFICIT" if margin_deficit > 0 else ("WARNING" if margin_utilization_pct >= 80 else ("ELEVATED" if margin_utilization_pct >= 70 else "NORMAL"))
            
            stock_pnl = sum((h.get("pnl") or h.get("total_pnl") or 0.0) for h in stock_holdings)
            stock_holdings_value = sum((h.get("qty") or h.get("total_qty") or 0) * (h.get("currentPrice") or h.get("current_price") or 0.0) for h in stock_holdings)
            stock_invested = sum((h.get("qty") or h.get("total_qty") or 0) * (h.get("avgPrice") or h.get("avg_price") or 0.0) for h in stock_holdings)

            mf_pnl = sum((m.get("pnl") or 0.0) for m in mf_holdings)
            mf_value = sum((m.get("current_value") or m.get("currentValue") or 0.0) for m in mf_holdings)
            mf_invested = sum((m.get("invested_amount") or m.get("investedAmount") or 0.0) for m in mf_holdings)

            active_sips = [s for s in sips if str(s.get("status") or "").upper().strip() == "ACTIVE"]
            active_sips_count = len(active_sips)
            monthly_sip_commitment = sum(to_monthly_sip(s) for s in active_sips)
            periodic_sip_commitment = sum(float(s.get("installment_amount") or s.get("installmentAmount") or 0.0) for s in active_sips)
            has_weekly_sip = any(is_weekly_sip(s) for s in active_sips)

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
                "total_used_margin": round(total_used, 2),
                "totalUsedMargin": round(total_used, 2),
                "total_collateral": round(total_collateral, 2),
                "totalCollateral": round(total_collateral, 2),
                "total_margin_limit": round(total_margin_limit, 2),
                "margin_utilization_pct": margin_utilization_pct,
                "margin_deficit": round(margin_deficit, 2),
                "margin_status": margin_status,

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
                "periodic_sip_commitment": round(periodic_sip_commitment, 2),
                "periodicSipCommitment": round(periodic_sip_commitment, 2),
                "sip_commitment": round(monthly_sip_commitment, 2),
                "sipCommitment": round(monthly_sip_commitment, 2),
                "has_weekly_sip": has_weekly_sip,
                "hasWeeklySip": has_weekly_sip,
                "open_orders_count": open_orders_count,
                "openOrdersCount": open_orders_count,

                "total_used_margin": round(total_used, 2),
                "totalUsedMargin": round(total_used, 2)
            }

        return await self._cached_call(key, _fetch, force_refresh=force_refresh)

    async def get_family_portfolio_analysis(self, force_refresh: bool = False) -> Dict[str, Any]:
        key = "family_analyzer"
        async def _fetch():
            all_clients = self._get_clients()

            # Reuse PortfolioManager's coalesced/cached consolidated collections; only query per-client margins once
            margin_tasks = [
                client.get_margins() if getattr(client, 'is_authenticated', False) else asyncio.sleep(0, result=None)
                for client in all_clients
            ]

            gathered = await asyncio.gather(
                self.get_portfolio_summary(force_refresh=force_refresh),
                self.get_consolidated_holdings(force_refresh=force_refresh),
                self.get_consolidated_mf_holdings(force_refresh=force_refresh),
                self.get_consolidated_sips(force_refresh=force_refresh),
                asyncio.gather(*margin_tasks, return_exceptions=True),
                return_exceptions=True,
            )

            summary: Dict[str, Any] = gathered[0] if (isinstance(gathered[0], dict) and not isinstance(gathered[0], BaseException)) else {}
            all_holdings: List[Dict[str, Any]] = gathered[1] if (isinstance(gathered[1], list) and not isinstance(gathered[1], BaseException)) else []
            all_mf: List[Dict[str, Any]] = gathered[2] if (isinstance(gathered[2], list) and not isinstance(gathered[2], BaseException)) else []
            all_sips: List[Dict[str, Any]] = gathered[3] if (isinstance(gathered[3], list) and not isinstance(gathered[3], BaseException)) else []
            client_margins: list = gathered[4] if (isinstance(gathered[4], list) and not isinstance(gathered[4], BaseException)) else []

            total_family_value = summary.get("total_value", 0.0) or 1.0

            holdings_by_acc: Dict[str, List[Dict[str, Any]]] = {}
            for h in all_holdings:
                aid = h.get("account_id") or ""
                holdings_by_acc.setdefault(aid, []).append(h)

            mf_by_acc: Dict[str, List[Dict[str, Any]]] = {}
            for m in all_mf:
                aid = m.get("account_id") or ""
                mf_by_acc.setdefault(aid, []).append(m)

            sips_by_acc: Dict[str, List[Dict[str, Any]]] = {}
            for s in all_sips:
                aid = s.get("account_id") or ""
                sips_by_acc.setdefault(aid, []).append(s)

            account_analyses = []
            sector_totals: Dict[str, float] = {}
            concentration_risks = []

            for idx, client in enumerate(all_clients):
                aid = client.account_id
                c_holdings = holdings_by_acc.get(aid, [])
                c_mf = mf_by_acc.get(aid, [])
                c_sips = sips_by_acc.get(aid, [])
                c_margins = client_margins[idx] if idx < len(client_margins) and not isinstance(client_margins[idx], BaseException) else None

                c_stock_val = sum((h.get("qty") or 0) * (h.get("current_price") or 0.0) for h in c_holdings)
                c_stock_inv = sum((h.get("qty") or 0) * (h.get("avg_price") or 0.0) for h in c_holdings)
                c_stock_pnl = sum(h.get("pnl") or 0.0 for h in c_holdings)

                c_mf_val = sum(m.get("current_value") or 0.0 for m in c_mf)
                c_mf_inv = sum(m.get("invested_amount") or 0.0 for m in c_mf)
                c_mf_pnl = sum(m.get("pnl") or 0.0 for m in c_mf)

                c_active_sips = [s for s in c_sips if str(s.get("status") or "").upper().strip() == "ACTIVE"]
                c_monthly_sip = sum(to_monthly_sip(s) for s in c_active_sips)
                c_periodic_sip = sum(float(s.get("installment_amount") or s.get("installmentAmount") or 0.0) for s in c_active_sips)
                c_has_weekly = any(is_weekly_sip(s) for s in c_active_sips)

                c_cash = getattr(c_margins, "available_cash", 0.0) if c_margins else 0.0
                c_total_val = c_stock_val + c_mf_val + c_cash
                c_total_inv = c_stock_inv + c_mf_inv
                c_total_pnl = c_stock_pnl + c_mf_pnl
                c_total_pnl_pct = round((c_total_pnl / c_total_inv * 100), 2) if c_total_inv > 0 else 0.0

                cfg = getattr(client, "config", None)
                account_analyses.append({
                    "account_id": getattr(client, "account_id", ""),
                    "label": getattr(cfg, "label", getattr(client, "label", getattr(client, "account_id", ""))),
                    "broker": str(getattr(client, "broker_name", getattr(cfg, "broker", ""))).upper(),
                    "user_id": getattr(cfg, "user_id", getattr(client, "user_id", "")),
                    "allocation_weight": getattr(cfg, "allocation_weight", 1.0),
                    "is_authenticated": getattr(client, "is_authenticated", False),
                    "stock_holdings_count": len(c_holdings),
                    "stock_value": round(c_stock_val, 2),
                    "stock_invested": round(c_stock_inv, 2),
                    "stock_pnl": round(c_stock_pnl, 2),
                    "mf_holdings_count": len(c_mf),
                    "mf_value": round(c_mf_val, 2),
                    "mf_invested": round(c_mf_inv, 2),
                    "mf_pnl": round(c_mf_pnl, 2),
                    "sips_count": len(c_sips),
                    "active_sips_count": len(c_active_sips),
                    "sip_commitment": round(c_monthly_sip, 2),
                    "monthly_sip_commitment": round(c_monthly_sip, 2),
                    "periodic_sip_commitment": round(c_periodic_sip, 2),
                    "has_weekly_sip": c_has_weekly,
                    "cash_balance": round(c_cash, 2),
                    "total_account_value": round(c_total_val, 2),
                    "total_account_invested": round(c_total_inv, 2),
                    "total_account_pnl": round(c_total_pnl, 2),
                    "total_account_pnl_pct": c_total_pnl_pct,
                    "share_of_family_wealth_pct": round((c_total_val / total_family_value) * 100, 2)
                })

            # Pre-warm unknown sectors concurrently off the event loop before summarizing
            unknown_syms = list({
                h.get("symbol", "")
                for h in all_holdings
                if h.get("symbol", "") and h.get("symbol", "") not in SECTOR_MAPPING and h.get("symbol", "") not in _sector_cache
            })
            if unknown_syms:
                await asyncio.gather(*(asyncio.to_thread(get_sector, sym) for sym in unknown_syms), return_exceptions=True)

            # Compute sector weights & concentration risks
            for h in all_holdings:
                sym = h.get("symbol", "")
                val = (h.get("qty") or 0) * (h.get("current_price") or 0.0)
                sec = get_sector(sym)
                sector_totals[sec] = sector_totals.get(sec, 0.0) + val
                pct = (val / total_family_value) * 100
                if pct >= 8.0:
                    concentration_risks.append({
                        "symbol": sym,
                        "value": round(val, 2),
                        "percentage": round(pct, 2),
                        "risk_level": "HIGH" if pct >= 15.0 else "MEDIUM"
                    })

            sector_breakdown = [
                {"sector": sec, "value": round(val, 2), "percentage": round((val / total_family_value) * 100, 2)}
                for sec, val in sector_totals.items()
            ]
            sector_breakdown.sort(key=lambda x: x["value"], reverse=True)

            # Top equity holdings by market value
            top_holdings_map: Dict[str, Dict[str, Any]] = {}
            for h in all_holdings:
                sym = h.get("symbol", "")
                qty = h.get("qty") or 0
                price = h.get("current_price") or 0.0
                avg = h.get("avg_price") or 0.0
                val = qty * price
                inv = qty * avg
                pnl = val - inv
                if sym not in top_holdings_map:
                    top_holdings_map[sym] = {"symbol": sym, "value": 0.0, "pnl": 0.0, "invested": 0.0}
                top_holdings_map[sym]["value"] += val
                top_holdings_map[sym]["pnl"] += pnl
                top_holdings_map[sym]["invested"] += inv

            top_holdings_list = []
            for item in top_holdings_map.values():
                ret_pct = round((item["pnl"] / item["invested"] * 100), 2) if item["invested"] > 0 else 0.0
                top_holdings_list.append({
                    "symbol": item["symbol"],
                    "value": round(item["value"], 2),
                    "pnl": round(item["pnl"], 2),
                    "return_pct": ret_pct,
                })
            top_holdings_list.sort(key=lambda x: x["value"], reverse=True)
            top_holdings_list = top_holdings_list[:10]

            return {
                "family_total_value": round(total_family_value, 2),
                "family_total_invested": summary.get("total_invested", 0.0),
                "family_total_pnl": summary.get("total_pnl", 0.0),
                "family_total_pnl_pct": summary.get("total_pnl_pct", 0.0),
                "family_total_monthly_sip": round(sum(float(str(a.get("monthly_sip_commitment", 0.0))) for a in account_analyses), 2),
                "monthly_sip_commitment": round(sum(float(str(a.get("monthly_sip_commitment", 0.0))) for a in account_analyses), 2),
                "periodic_sip_commitment": round(sum(float(str(a.get("periodic_sip_commitment", 0.0))) for a in account_analyses), 2),
                "has_weekly_sip": any(a["has_weekly_sip"] for a in account_analyses),
                "asset_allocation": {
                    "stocks": round(summary.get("total_stock_value", 0.0), 2),
                    "stocks_pct": round((summary.get("total_stock_value", 0.0) / total_family_value) * 100, 2),
                    "mutual_funds": round(summary.get("total_mf_value", 0.0), 2),
                    "mutual_funds_pct": round((summary.get("total_mf_value", 0.0) / total_family_value) * 100, 2),
                    "cash": round(summary.get("total_cash", 0.0), 2),
                    "cash_pct": round((summary.get("total_cash", 0.0) / total_family_value) * 100, 2)
                },
                "yield_by_asset_class": {
                    "Equities": round(summary.get("total_stock_pnl_pct", 0.0), 2),
                    "Mutual Funds": round(summary.get("total_mf_pnl_pct", 0.0), 2),
                    "Portfolio": round(summary.get("total_pnl_pct", 0.0), 2),
                },
                "top_holdings": top_holdings_list,
                "accounts_breakdown": account_analyses,
                "account_breakdown": account_analyses,
                "sector_breakdown": sector_breakdown,
                "concentration_risks": concentration_risks
            }

        return await self._cached_call(key, _fetch, force_refresh=force_refresh)

    async def get_daily_pnl_summary(
        self,
        account_id: Optional[str] = None,
        force_refresh: bool = False,
        fallback_holdings: Optional[List[Dict[str, Any]]] = None,
        fallback_positions: Optional[List[Dict[str, Any]]] = None,
        fallback_mf: Optional[List[Dict[str, Any]]] = None,
        account_labels: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Any]:
        """Compute verified 1-day MTM gain/loss across equities, intraday/F&O positions, and family vaults."""
        key = f"daily_summary_{account_id or 'ALL'}"

        async def _fetch():
            import datetime
            import time as _time

            holdings, positions, mf_holdings = await asyncio.gather(
                self.get_consolidated_holdings(account_id, force_refresh=force_refresh),
                self.get_consolidated_positions(account_id, force_refresh=force_refresh),
                self.get_consolidated_mf_holdings(account_id, force_refresh=force_refresh),
                return_exceptions=True,
            )

            live_eq = holdings if isinstance(holdings, list) and holdings else []
            using_snapshot = False
            if not live_eq and fallback_holdings:
                live_eq = list(fallback_holdings)
                using_snapshot = True

            live_pos = positions if isinstance(positions, list) and positions else list(fallback_positions or [])
            live_mf = mf_holdings if isinstance(mf_holdings, list) and mf_holdings else list(fallback_mf or [])

            # Build vault label map from registered broker clients + optional caller metadata
            vault_label_map: Dict[str, str] = dict(account_labels or {})
            for client in self._get_clients():
                cid = str(getattr(client, "account_id", "") or "").strip()
                lbl = str(getattr(getattr(client, "config", None), "label", "") or "").strip()
                if cid and lbl and cid not in vault_label_map:
                    vault_label_map[cid] = lbl

            # Identify symbols that still need live quote (ltp + prev_close) resolution
            symbols_need_quote: List[str] = []
            seen_syms: set[str] = set()
            for h in live_eq:
                sym = str(h.get("symbol") or h.get("tradingsymbol") or "").strip().upper()
                if not sym or sym in seen_syms:
                    continue
                seen_syms.add(sym)
                prev_c = float(h.get("prev_close") or h.get("close_price") or h.get("closePrice") or 0.0)
                curr_p = float(h.get("current_price") or h.get("currentPrice") or h.get("last_price") or 0.0)
                if prev_c <= 0 or curr_p <= 0:
                    symbols_need_quote.append(sym)

            quote_map: Dict[str, Dict[str, Any]] = {}
            if symbols_need_quote:
                try:
                    from api import market as market_api
                    now_ts = _time.time()
                    ttl = 60.0 if not force_refresh else 0.0
                    fetch_list: List[str] = []
                    for sym in symbols_need_quote:
                        cached_q = market_api.QUOTE_CACHE.get(sym)
                        cached_ts = market_api.QUOTE_TIMESTAMPS.get(sym, 0.0)
                        if cached_q and float(cached_q.get("close") or 0.0) > 0 and (now_ts - cached_ts) < max(ttl, 300.0):
                            quote_map[sym] = cached_q
                        else:
                            fetch_list.append(sym)
                    if fetch_list:
                        fetched = await asyncio.to_thread(market_api._sync_fetch_yf_quotes, fetch_list)
                        for k, v in (fetched or {}).items():
                            ku = k.upper()
                            quote_map[ku] = v
                            market_api.QUOTE_CACHE[ku] = v
                            market_api.QUOTE_TIMESTAMPS[ku] = _time.time()
                except Exception as exc:
                    logger.warning(f"Daily PnL quote lookup notice: {exc}")

            sym_agg: Dict[str, Dict[str, Any]] = {}
            symbol_daily: Dict[str, Dict[str, Any]] = {}
            vault_agg: Dict[str, Dict[str, Any]] = {}
            equity_day_pnl = 0.0
            equity_prev_value = 0.0
            equity_curr_value = 0.0
            unpriced_symbols: set[str] = set()
            priced_symbols: set[str] = set()

            for h in live_eq:
                sym = str(h.get("symbol") or h.get("tradingsymbol") or "").strip().upper()
                qty = float(h.get("qty") or h.get("total_qty") or 0.0)
                if not sym or qty <= 0:
                    continue

                acc_id = str(h.get("account_id") or h.get("accountId") or "VAULT").strip()
                broker = str(h.get("broker") or "BROKER").strip().upper()
                acc_label = vault_label_map.get(acc_id, acc_id)

                if acc_id not in vault_agg:
                    vault_agg[acc_id] = {
                        "account_id": acc_id,
                        "label": acc_label,
                        "broker": broker,
                        "equity_day_pnl": 0.0,
                        "positions_day_pnl": 0.0,
                        "net_day_pnl": 0.0,
                        "prev_value": 0.0,
                        "day_pct": None,
                        "gainers": 0,
                        "losers": 0,
                        "priced_count": 0,
                    }

                q = quote_map.get(sym, {})
                prev_c = float(h.get("prev_close") or h.get("close_price") or h.get("closePrice") or 0.0)
                curr_p = float(h.get("current_price") or h.get("currentPrice") or h.get("last_price") or 0.0)
                unit_chg = float(h.get("day_change") or h.get("dayChange") or 0.0)
                day_pct = float(h.get("day_change_pct") or h.get("dayChangePct") or 0.0)

                if prev_c <= 0 and q:
                    prev_c = float(q.get("close") or 0.0)
                if curr_p <= 0 and q:
                    curr_p = float(q.get("ltp") or 0.0)

                # When live quote has both ltp & previous_close, prefer unified live market change
                if q and float(q.get("ltp") or 0.0) > 0 and float(q.get("close") or 0.0) > 0 and (float(h.get("prev_close") or h.get("close_price") or 0.0) <= 0):
                    curr_p = float(q["ltp"])
                    prev_c = float(q["close"])
                    unit_chg = round(curr_p - prev_c, 4)
                    day_pct = round((unit_chg / prev_c) * 100.0, 2) if prev_c > 0 else 0.0
                elif prev_c > 0 and curr_p > 0:
                    if unit_chg == 0.0 and curr_p != prev_c:
                        unit_chg = round(curr_p - prev_c, 4)
                    if day_pct == 0.0 and unit_chg != 0.0:
                        day_pct = round((unit_chg / prev_c) * 100.0, 2)
                else:
                    unpriced_symbols.add(sym)
                    continue

                priced_symbols.add(sym)
                row_day_pnl = round(qty * unit_chg, 2)
                row_prev_val = round(qty * prev_c, 2)
                row_curr_val = round(qty * curr_p, 2)

                equity_day_pnl += row_day_pnl
                equity_prev_value += row_prev_val
                equity_curr_value += row_curr_val

                va = vault_agg[acc_id]
                va["equity_day_pnl"] += row_day_pnl
                va["prev_value"] += row_prev_val
                va["priced_count"] += 1
                if row_day_pnl > 0.01:
                    va["gainers"] += 1
                elif row_day_pnl < -0.01:
                    va["losers"] += 1

                if sym not in sym_agg:
                    sym_agg[sym] = {
                        "symbol": sym,
                        "qty": 0.0,
                        "ltp": round(curr_p, 2),
                        "prev_close": round(prev_c, 2),
                        "day_change": round(unit_chg, 2),
                        "day_change_pct": round(day_pct, 2),
                        "day_pnl": 0.0,
                        "current_value": 0.0,
                        "prev_value": 0.0,
                        "broker": broker,
                    }
                sa = sym_agg[sym]
                sa["qty"] += qty
                sa["day_pnl"] = round(sa["day_pnl"] + row_day_pnl, 2)
                sa["current_value"] = round(sa["current_value"] + row_curr_val, 2)
                sa["prev_value"] = round(sa["prev_value"] + row_prev_val, 2)

                symbol_daily[sym] = {
                    "ltp": round(curr_p, 2),
                    "prev_close": round(prev_c, 2),
                    "day_change": round(unit_chg, 2),
                    "day_change_pct": round(day_pct, 2),
                }

            positions_day_pnl = 0.0
            positions_count = len(live_pos)
            for p in live_pos:
                pos_pnl = float(p.get("pnl") or p.get("total_pnl") or 0.0)
                positions_day_pnl += pos_pnl
                acc_id = str(p.get("account_id") or p.get("accountId") or "VAULT").strip()
                broker = str(p.get("broker") or "BROKER").strip().upper()
                if acc_id not in vault_agg:
                    vault_agg[acc_id] = {
                        "account_id": acc_id,
                        "label": vault_label_map.get(acc_id, acc_id),
                        "broker": broker,
                        "equity_day_pnl": 0.0,
                        "positions_day_pnl": 0.0,
                        "net_day_pnl": 0.0,
                        "prev_value": 0.0,
                        "day_pct": None,
                        "gainers": 0,
                        "losers": 0,
                        "priced_count": 0,
                    }
                vault_agg[acc_id]["positions_day_pnl"] += pos_pnl

            symbol_rows = list(sym_agg.values())
            gainers = [r for r in symbol_rows if r["day_pnl"] > 0.01]
            losers = [r for r in symbol_rows if r["day_pnl"] < -0.01]
            flat_count = len(symbol_rows) - len(gainers) - len(losers)

            gainers.sort(key=lambda x: x["day_pnl"], reverse=True)
            losers.sort(key=lambda x: x["day_pnl"])

            gross_gains = round(sum(r["day_pnl"] for r in gainers), 2)
            gross_losses = round(sum(r["day_pnl"] for r in losers), 2)
            net_day_pnl = round(equity_day_pnl + positions_day_pnl, 2)
            equity_day_pct = round((equity_day_pnl / equity_prev_value) * 100.0, 2) if equity_prev_value > 0 else None

            by_vault_list = []
            for va in vault_agg.values():
                va_net = round(va["equity_day_pnl"] + va["positions_day_pnl"], 2)
                va["equity_day_pnl"] = round(va["equity_day_pnl"], 2)
                va["positions_day_pnl"] = round(va["positions_day_pnl"], 2)
                va["net_day_pnl"] = va_net
                va["prev_value"] = round(va["prev_value"], 2)
                va["day_pct"] = round((va["equity_day_pnl"] / va["prev_value"]) * 100.0, 2) if va["prev_value"] > 0 else None
                by_vault_list.append(va)
            by_vault_list.sort(key=lambda x: abs(x["net_day_pnl"]), reverse=True)

            mf_value = round(sum(float(m.get("current_value") or m.get("currentValue") or 0.0) for m in live_mf), 2)
            total_symbols = len(seen_syms)
            priced_count = len(priced_symbols)
            coverage_pct = round((priced_count / total_symbols) * 100.0, 1) if total_symbols > 0 else 0.0

            return {
                "available": priced_count > 0 or positions_count > 0,
                "net_day_pnl": net_day_pnl,
                "equity_day_pnl": round(equity_day_pnl, 2),
                "equity_day_pct": equity_day_pct,
                "equity_prev_value": round(equity_prev_value, 2),
                "equity_curr_value": round(equity_curr_value, 2),
                "positions_day_pnl": round(positions_day_pnl, 2),
                "positions_count": positions_count,
                "gross_gains_inr": gross_gains,
                "gross_losses_inr": gross_losses,
                "gainers_count": len(gainers),
                "losers_count": len(losers),
                "flat_count": flat_count,
                "priced_symbols": priced_count,
                "unpriced_symbols": len(unpriced_symbols),
                "total_symbols": total_symbols,
                "coverage_pct": coverage_pct,
                "mf_count": len(live_mf),
                "mf_value": mf_value,
                "mf_note": "Mutual Fund NAV settles T-1 post-market via AMFI" if live_mf else "",
                "top_gainers": gainers[:4],
                "top_losers": losers[:4],
                "by_vault": by_vault_list,
                "symbol_daily": symbol_daily,
                "data_source": "Cached Holdings + Exchange Close" if using_snapshot else "Live Broker + Exchange Quotes",
                "as_of": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            }

        return await self._cached_call(key, _fetch, ttl=60.0, force_refresh=force_refresh)
