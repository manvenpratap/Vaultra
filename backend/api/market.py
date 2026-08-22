"""Market Data API providing live quotes, historical data, fundamental & technical analytics, and master polling toggle controls."""
from __future__ import annotations
import asyncio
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

# In-memory quote cache with per-symbol timestamp
QUOTE_CACHE: dict[str, dict] = {}
QUOTE_TIMESTAMPS: dict[str, float] = {}
OFF_MARKET_CACHE_TTL = 600.0  # 10 minutes cache TTL during off-market hours
MARKET_OPEN_CACHE_TTL = 3.0    # 3 seconds cache TTL during market hours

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

def _sync_fetch_yf_quotes(missing: list[str]) -> dict[str, dict]:
    result = {}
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
                logger.debug(f"Could not parse yfinance quote for {orig}: {ex}")
    except Exception as e:
        logger.error(f"Error fetching yfinance live quotes: {e}")
    return result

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
    global QUOTE_CACHE, QUOTE_TIMESTAMPS

    sym_list = [s.strip() for s in symbols.split(",") if s.strip()]
    if not sym_list:
        return {}

    now = time.time()
    market_active = is_market_open()
    cache_ttl = MARKET_OPEN_CACHE_TTL if market_active else OFF_MARKET_CACHE_TTL

    result = {}
    needed_symbols = []
    for s in sym_list:
        sym_u = s.upper()
        if sym_u in QUOTE_CACHE and (now - QUOTE_TIMESTAMPS.get(sym_u, 0)) < cache_ttl:
            result[sym_u] = QUOTE_CACHE[sym_u]
        else:
            needed_symbols.append(sym_u)

    if not needed_symbols:
        return result

    orchestrator = getattr(request.app.state, "orchestrator", None)

    # 1. Try fetching from connected live broker clients
    def _get_client_objs(orch):
        if orch is None:
            return []
        c = getattr(orch, "clients", None)
        if isinstance(c, dict):
            return list(c.values())
        elif isinstance(c, list):
            return c
        return []

    for client in _get_client_objs(orchestrator):
        if getattr(client, "is_authenticated", False) and needed_symbols:
            try:
                broker_quotes = await client.get_quotes(needed_symbols)
                if broker_quotes:
                    for k, v in broker_quotes.items():
                        q_dict = v.__dict__ if hasattr(v, '__dict__') else v
                        result[k.upper()] = q_dict
                        QUOTE_CACHE[k.upper()] = q_dict
                        QUOTE_TIMESTAMPS[k.upper()] = now
            except Exception as e:
                logger.warning(f"Broker quote fetch error: {e}")

    # 2. For any remaining symbols, fetch live NSE quotes via yfinance in thread
    still_missing = [s for s in needed_symbols if s not in result]
    if still_missing:
        try:
            yf_quotes = await asyncio.to_thread(_sync_fetch_yf_quotes, still_missing)
            for k, v in yf_quotes.items():
                result[k] = v
                QUOTE_CACHE[k] = v
                QUOTE_TIMESTAMPS[k] = now
        except Exception as ex:
            logger.error(f"Error fetching YF quotes: {ex}")

    return {s.upper(): result.get(s.upper(), QUOTE_CACHE.get(s.upper(), {})) for s in sym_list}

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

    # 2. Historical & Technical Computation (1 Year OHLC for Advanced Indicators)
    ohlc_history = []
    technicals = {}

    try:
        df = ticker.history(period="1y")
        if not df.empty:
            df["SMA20"] = df["Close"].rolling(window=20).mean()
            df["SMA50"] = df["Close"].rolling(window=50).mean()
            df["SMA100"] = df["Close"].rolling(window=100).mean()
            df["SMA200"] = df["Close"].rolling(window=200).mean() if len(df) >= 200 else df["SMA50"]
            df["EMA9"] = df["Close"].ewm(span=9, adjust=False).mean()
            df["EMA20"] = df["Close"].ewm(span=20, adjust=False).mean()
            df["EMA50"] = df["Close"].ewm(span=50, adjust=False).mean()
            df["EMA200"] = df["Close"].ewm(span=200, adjust=False).mean() if len(df) >= 200 else df["EMA50"]
            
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
            sma100_val = round(float(last_row["SMA100"]), 2) if not pd.isna(last_row["SMA100"]) else ltp
            sma200_val = round(float(last_row["SMA200"]), 2) if not pd.isna(last_row["SMA200"]) else ltp
            ema9_val = round(float(last_row["EMA9"]), 2) if not pd.isna(last_row["EMA9"]) else ltp
            ema20_val = round(float(last_row["EMA20"]), 2) if not pd.isna(last_row["EMA20"]) else ltp
            ema50_val = round(float(last_row["EMA50"]), 2) if not pd.isna(last_row["EMA50"]) else ltp
            ema200_val = round(float(last_row["EMA200"]), 2) if not pd.isna(last_row["EMA200"]) else ltp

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
                "sma_100": sma100_val,
                "sma_200": sma200_val,
                "ema_9": ema9_val,
                "ema_20": ema20_val,
                "ema_50": ema50_val,
                "ema_200": ema200_val,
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

            # Format full OHLC history for charts (up to 252 daily candles)
            for idx, row in df.iterrows():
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


# ── Kite-native market data endpoints ────────────────────────────────────────

def _get_any_zerodha_broker():
    """Return first available authenticated Zerodha broker with kite session."""
    try:
        from orchestrator.portfolio_manager import PortfolioManager
        pm = PortfolioManager()
        for broker in pm.get_all_brokers():
            if broker.broker_name == "zerodha" and broker.kite:
                return broker
    except Exception:
        pass
    return None


@router.get("/kite/ltp")
async def kite_ltp(symbols: str):
    """
    Fetch Last Traded Price for comma-separated symbols via Kite API.

    Example: /api/market/kite/ltp?symbols=RELIANCE,TCS,INFY
    """
    broker = _get_any_zerodha_broker()
    if not broker:
        return {"status": "error", "message": "No Kite session available"}
    sym_list = [s.strip().upper() for s in symbols.split(",") if s.strip()]
    result = await broker.get_ltp(sym_list)
    return {"status": "success", "data": result}


@router.get("/kite/ohlc")
async def kite_ohlc(symbols: str):
    """
    Fetch OHLC + LTP for comma-separated symbols via Kite API.

    Example: /api/market/kite/ohlc?symbols=RELIANCE,TCS
    """
    broker = _get_any_zerodha_broker()
    if not broker:
        return {"status": "error", "message": "No Kite session available"}
    sym_list = [s.strip().upper() for s in symbols.split(",") if s.strip()]
    result = await broker.get_ohlc(sym_list)
    return {"status": "success", "data": result}


@router.get("/kite/historical/{instrument_token}")
async def kite_historical(
    instrument_token: int,
    from_date: str,
    to_date: str,
    interval: str = "day",
    continuous: bool = False,
    oi: bool = False,
):
    """
    Fetch OHLCV historical candles for an instrument via Kite API.

    **interval** options: `minute`, `3minute`, `5minute`, `10minute`, `15minute`,
    `30minute`, `60minute`, `day`, `week`, `month`
    """
    broker = _get_any_zerodha_broker()
    if not broker:
        return {"status": "error", "message": "No Kite session available"}
    candles = await broker.get_historical_data(
        instrument_token=instrument_token,
        from_date=from_date,
        to_date=to_date,
        interval=interval,
        continuous=continuous,
        oi=oi,
    )
    data = [
        {"date": str(c.date), "open": c.open, "high": c.high,
         "low": c.low, "close": c.close, "volume": c.volume, "oi": c.oi}
        for c in candles
    ]
    return {"status": "success", "count": len(data), "data": data}


@router.get("/kite/instruments")
async def kite_instruments(exchange: str = "NSE"):
    """
    Download the instruments master for a given exchange.

    Returns all tradable instruments (tokens, names, expiry, strike, lot size, etc.)
    Useful for searching instrument tokens needed by historical data and quote APIs.
    """
    broker = _get_any_zerodha_broker()
    if not broker:
        return {"status": "error", "message": "No Kite session available"}
    instruments = await broker.get_instruments(exchange.upper())
    data = [
        {
            "instrument_token": i.instrument_token,
            "exchange_token":   i.exchange_token,
            "tradingsymbol":    i.tradingsymbol,
            "name":             i.name,
            "last_price":       i.last_price,
            "expiry":           str(i.expiry) if i.expiry else "",
            "strike":           i.strike,
            "tick_size":        i.tick_size,
            "lot_size":         i.lot_size,
            "instrument_type":  i.instrument_type,
            "segment":          i.segment,
            "exchange":         i.exchange,
        }
        for i in instruments
    ]
    return {"status": "success", "exchange": exchange, "count": len(data), "data": data}


class MarginOrderRequest(BaseModel):
    account_id: str
    orders: list


@router.post("/kite/order-margins")
async def kite_order_margins(req: MarginOrderRequest):
    """
    Calculate the margin required for a list of proposed orders (pre-trade margin check).

    Accepts the same order parameters as place_order (variety, exchange, tradingsymbol,
    transaction_type, quantity, product, order_type, price, trigger_price).
    """
    from orchestrator.portfolio_manager import PortfolioManager
    pm = PortfolioManager()
    broker = pm.get_broker(req.account_id)
    if not broker:
        return {"status": "error", "message": f"Account {req.account_id} not found"}
    result = await broker.get_order_margins(req.orders)
    return {"status": "success", "data": result}


@router.post("/kite/basket-margins")
async def kite_basket_margins(req: MarginOrderRequest):
    """
    Calculate combined basket margins for a list of orders, accounting for margin benefits
    from hedges and offsetting positions.
    """
    from orchestrator.portfolio_manager import PortfolioManager
    pm = PortfolioManager()
    broker = pm.get_broker(req.account_id)
    if not broker:
        return {"status": "error", "message": f"Account {req.account_id} not found"}
    result = await broker.get_basket_margins(req.orders)
    return {"status": "success", "data": result}


@router.post("/kite/contract-note")
async def kite_virtual_contract_note(req: MarginOrderRequest):
    """
    Get a detailed virtual contract note (brokerage, STT, exchange charges,
    stamp duty, GST) for a basket of proposed orders — before placing them.
    """
    from orchestrator.portfolio_manager import PortfolioManager
    pm = PortfolioManager()
    broker = pm.get_broker(req.account_id)
    if not broker:
        return {"status": "error", "message": f"Account {req.account_id} not found"}
    result = await broker.get_virtual_contract_note(req.orders)
    return {"status": "success", "data": result}


@router.get("/kite/trades")
async def kite_today_trades(account_id: str = None):
    """Retrieve all executed trades for today across all (or a specific) account."""
    try:
        from orchestrator.portfolio_manager import PortfolioManager
        pm = PortfolioManager()
        brokers = [pm.get_broker(account_id)] if account_id else pm.get_all_brokers()
        all_trades = []
        for broker in brokers:
            if broker is None:
                continue
            trades = await broker.get_trades()
            for t in trades:
                all_trades.append({
                    "trade_id":      t.trade_id,
                    "order_id":      t.order_id,
                    "symbol":        t.symbol,
                    "exchange":      t.exchange,
                    "tx_type":       t.tx_type,
                    "quantity":      t.quantity,
                    "price":         t.price,
                    "product":       t.product,
                    "fill_timestamp": t.fill_timestamp,
                    "broker":        t.broker,
                    "account_id":    t.account_id,
                })
        return {"status": "success", "count": len(all_trades), "data": all_trades}
    except Exception as e:
        logger.error(f"Error fetching today's trades: {e}")
        return {"status": "error", "message": str(e)}
