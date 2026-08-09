"""Market Data API providing live quotes, historical data, fundamental & technical analytics, and master polling toggle controls."""
from __future__ import annotations
from fastapi import APIRouter, Request
from pydantic import BaseModel
import datetime
import time
import logging
import pandas as pd
import numpy as np
import yfinance as yf
from market_data.historical import HistoricalDataService
from market_data.feature_engine import FeatureEngine
from market_data.market_hours import is_market_open, get_master_polling_mode, set_master_polling_mode

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/market", tags=["Market Data"])
hist_service = HistoricalDataService()
feature_engine = FeatureEngine()

# In-memory quote cache with timestamp
QUOTE_CACHE: dict[str, dict] = {}
LAST_CACHE_TIME: float = 0.0
OFF_MARKET_CACHE_TTL = 600.0  # 10 minutes cache TTL during off-market hours
MARKET_OPEN_CACHE_TTL = 2.0    # 2 seconds cache TTL during market hours

class PollingToggleRequest(BaseModel):
    mode: str  # 'AUTO', 'FORCE_ON', 'PAUSED'

SYMBOL_MAP = {
    "NIFTY 50": "^NSEI",
    "BANKNIFTY": "^NSEBANK",
    "NIFTY BANK": "^NSEBANK",
}

def clean_symbol(sym: str) -> str:
    sym_upper = sym.strip().upper()
    if sym_upper in SYMBOL_MAP:
        return SYMBOL_MAP[sym_upper]
    if not sym_upper.endswith(".NS") and not sym_upper.startswith("^"):
        return f"{sym_upper}.NS"
    return sym_upper

@router.get("/polling-status")
async def get_polling_status():
    return {
        "mode": get_master_polling_mode(),
        "is_active": is_market_open()
    }

@router.post("/polling-toggle")
async def toggle_polling(payload: PollingToggleRequest):
    new_mode = set_master_polling_mode(payload.mode)
    return {
        "status": "success",
        "mode": new_mode,
        "is_active": is_market_open()
    }

@router.get("/quotes/{symbols}")
async def get_quotes(symbols: str, request: Request):
    global QUOTE_CACHE, LAST_CACHE_TIME

    sym_list = [s.strip() for s in symbols.split(",") if s.strip()]
    if not sym_list:
        return {}

    now = time.time()
    market_active = is_market_open()
    cache_ttl = MARKET_OPEN_CACHE_TTL if market_active else OFF_MARKET_CACHE_TTL

    # Check if all requested symbols exist in cache and cache is fresh
    all_cached = all(s.upper() in QUOTE_CACHE for s in sym_list)
    if all_cached and (now - LAST_CACHE_TIME) < cache_ttl:
        return {s.upper(): QUOTE_CACHE[s.upper()] for s in sym_list}

    orchestrator = request.app.state.orchestrator
    result = {}

    # 1. Try fetching from connected live broker clients
    for client in orchestrator.clients:
        if client.is_authenticated:
            try:
                broker_quotes = await client.get_quotes(sym_list)
                if broker_quotes:
                    for k, v in broker_quotes.items():
                        result[k.upper()] = v.__dict__
            except Exception as e:
                logger.warning(f"Broker quote fetch error: {e}")

    # 2. For any remaining symbols, fetch live NSE quotes via yfinance
    missing = [s for s in sym_list if s.upper() not in result]
    if missing:
        try:
            yf_symbols = [clean_symbol(s) for s in missing]
            tickers = yf.Tickers(" ".join(yf_symbols))
            for orig, yf_sym in zip(missing, yf_symbols):
                try:
                    t = tickers.tickers[yf_sym]
                    info = t.fast_info
                    ltp = float(info.last_price or 0.0)
                    prev_close = float(info.previous_close or ltp or 1.0)
                    open_p = float(info.open or ltp)
                    high_p = float(info.day_high or ltp)
                    low_p = float(info.day_low or ltp)
                    vol = int(info.last_volume or 0)
                    chg_pct = ((ltp - prev_close) / prev_close * 100) if prev_close > 0 else 0.0

                    result[orig.upper()] = {
                        "symbol": orig.upper(),
                        "ltp": round(ltp, 2),
                        "open": round(open_p, 2),
                        "high": round(high_p, 2),
                        "low": round(low_p, 2),
                        "close": round(prev_close, 2),
                        "volume": vol,
                        "changePct": round(chg_pct, 2),
                        "change_pct": round(chg_pct, 2)
                    }
                except Exception as ex:
                    logger.warning(f"yfinance quote error for {orig}: {ex}")
        except Exception as e:
            logger.error(f"yfinance batch quotes error: {e}")

    # Update in-memory cache
    QUOTE_CACHE.update(result)
    LAST_CACHE_TIME = now

    return result

@router.get("/instrument/{symbol}/analytics")
async def get_instrument_analytics(symbol: str):
    clean_sym = clean_symbol(symbol)
    ticker = yf.Ticker(clean_sym)
    
    # 1. Fundamental Information
    info = {}
    try:
        info = ticker.info or {}
    except Exception as e:
        logger.warning(f"Failed to fetch info for {symbol}: {e}")

    long_name = info.get("longName") or info.get("shortName") or symbol.upper()
    sector = info.get("sector") or "Equity / Stock"
    industry = info.get("industry") or "NSE Listed Instrument"
    
    market_cap_raw = info.get("marketCap")
    market_cap_cr = round(market_cap_raw / 1e7, 2) if market_cap_raw else None
    
    pe_ratio = round(info.get("trailingPE"), 2) if info.get("trailingPE") else None
    forward_pe = round(info.get("forwardPE"), 2) if info.get("forwardPE") else None
    pb_ratio = round(info.get("priceToBook"), 2) if info.get("priceToBook") else None
    dividend_yield = round(info.get("dividendYield", 0) * 100, 2) if info.get("dividendYield") else None
    debt_to_equity = round(info.get("debtToEquity"), 2) if info.get("debtToEquity") else None
    roe = round(info.get("returnOnEquity", 0) * 100, 2) if info.get("returnOnEquity") else None
    eps = round(info.get("trailingEps"), 2) if info.get("trailingEps") else None
    book_value = round(info.get("bookValue"), 2) if info.get("bookValue") else None
    fifty_two_high = round(info.get("fiftyTwoWeekHigh"), 2) if info.get("fiftyTwoWeekHigh") else None
    fifty_two_low = round(info.get("fiftyTwoWeekLow"), 2) if info.get("fiftyTwoWeekLow") else None

    # 2. Historical & Technical Computation (3 Months OHLC)
    ohlc_history = []
    technicals = {}

    try:
        df = ticker.history(period="3mo")
        if not df.empty:
            df["SMA20"] = df["Close"].rolling(window=20).mean()
            df["SMA50"] = df["Close"].rolling(window=50).mean()
            df["EMA20"] = df["Close"].ewm(span=20, adjust=False).mean()
            
            delta = df["Close"].diff()
            gain = (delta.where(delta > 0, 0)).rolling(window=14).mean()
            loss = (-delta.where(delta < 0, 0)).rolling(window=14).mean()
            rs = gain / loss
            df["RSI"] = 100 - (100 / (1 + rs))

            last_row = df.iloc[-1]
            ltp = round(float(last_row["Close"]), 2)
            prev_close = round(float(df["Close"].iloc[-2]), 2) if len(df) > 1 else ltp
            change_pct = round(((ltp - prev_close) / prev_close * 100), 2) if prev_close > 0 else 0.0

            rsi_val = round(float(last_row["RSI"]), 2) if not pd.isna(last_row["RSI"]) else 50.0
            sma20_val = round(float(last_row["SMA20"]), 2) if not pd.isna(last_row["SMA20"]) else ltp
            sma50_val = round(float(last_row["SMA50"]), 2) if not pd.isna(last_row["SMA50"]) else ltp
            ema20_val = round(float(last_row["EMA20"]), 2) if not pd.isna(last_row["EMA20"]) else ltp

            day_high = round(float(last_row["High"]), 2)
            day_low = round(float(last_row["Low"]), 2)
            volume = int(last_row["Volume"])

            # Pivot Points Calculation
            pivot = round((day_high + day_low + ltp) / 3, 2)
            r1 = round((2 * pivot) - day_low, 2)
            s1 = round((2 * pivot) - day_high, 2)
            r2 = round(pivot + (day_high - day_low), 2)
            s2 = round(pivot - (day_high - day_low), 2)

            # Sentiment Tag
            if rsi_val > 70:
                sentiment = "OVERBOUGHT (STRONG MOMENTUM)"
                sentiment_class = "danger"
            elif rsi_val > 55:
                sentiment = "BULLISH MOMENTUM"
                sentiment_class = "success"
            elif rsi_val < 30:
                sentiment = "OVERSOLD (REBOUND POTENTIAL)"
                sentiment_class = "warning"
            elif rsi_val < 45:
                sentiment = "BEARISH MOMENTUM"
                sentiment_class = "danger"
            else:
                sentiment = "NEUTRAL CONSOLIDATION"
                sentiment_class = "cyan"

            technicals = {
                "ltp": ltp,
                "prev_close": prev_close,
                "change_pct": change_pct,
                "rsi_14": rsi_val,
                "sma_20": sma20_val,
                "sma_50": sma50_val,
                "ema_20": ema20_val,
                "day_high": day_high,
                "day_low": day_low,
                "volume": volume,
                "pivot": pivot,
                "resistance_r1": r1,
                "resistance_r2": r2,
                "support_s1": s1,
                "support_s2": s2,
                "sentiment": sentiment,
                "sentiment_class": sentiment_class
            }

            # Format OHLC history for charts
            for idx, row in df.tail(30).iterrows():
                dt_str = idx.strftime("%Y-%m-%d") if hasattr(idx, 'strftime') else str(idx)[:10]
                ohlc_history.append({
                    "date": dt_str,
                    "open": round(float(row["Open"]), 2),
                    "high": round(float(row["High"]), 2),
                    "low": round(float(row["Low"]), 2),
                    "close": round(float(row["Close"]), 2),
                    "volume": int(row["Volume"])
                })
    except Exception as e:
        logger.error(f"Error computing technicals for {symbol}: {e}")

    return {
        "symbol": symbol.upper(),
        "clean_symbol": clean_sym,
        "company_name": long_name,
        "sector": sector,
        "industry": industry,
        "fundamentals": {
            "market_cap_cr": market_cap_cr,
            "pe_ratio": pe_ratio,
            "forward_pe": forward_pe,
            "pb_ratio": pb_ratio,
            "dividend_yield_pct": dividend_yield,
            "debt_to_equity": debt_to_equity,
            "roe_pct": roe,
            "eps": eps,
            "book_value": book_value,
            "fifty_two_high": fifty_two_high,
            "fifty_two_low": fifty_two_low
        },
        "technicals": technicals,
        "ohlc_history": ohlc_history
    }

@router.get("/history/{symbol}")
async def get_history(symbol: str, from_date: datetime.date, to_date: datetime.date):
    df = await hist_service.get_stock_history(symbol, from_date, to_date)
    if df.empty:
        return []
    return df.to_dict(orient="records")

@router.get("/indicators/{symbol}")
async def get_indicators(symbol: str):
    to_date = datetime.date.today()
    from_date = to_date - datetime.timedelta(days=365)
    df = await hist_service.get_stock_history(symbol, from_date, to_date)
    if df.empty:
        return {"symbol": symbol, "indicators": {}}
    df = feature_engine.compute_indicators(df)
    signals = feature_engine.get_latest_signals(df)
    return {"symbol": symbol, "indicators": signals}
