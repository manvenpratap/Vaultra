import csv
import json
import os
import sqlite3
import urllib.request
import re
from datetime import datetime, timedelta

EQUITY_URL = "https://archives.nseindia.com/content/equities/EQUITY_L.csv"
NFO_URL = "https://api.kite.trade/instruments/NFO"
DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
CSV_PATH = os.path.join(DATA_DIR, "EQUITY_L.csv")
NFO_CSV_PATH = os.path.join(DATA_DIR, "NFO.csv")
DB_PATH = os.path.join(DATA_DIR, "instruments.db")
FRONTEND_DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "public", "data"))
FRONTEND_JSON_PATH = os.path.join(FRONTEND_DATA_DIR, "instruments.json")
FRONTEND_DIST_JSON_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist", "data", "instruments.json"))

BENCHMARKS = [
    {"symbol": "NIFTY 50", "name": "Nifty 50 Index (NSE Benchmark)", "exchange": "NSE", "series": "INDEX"},
    {"symbol": "BANKNIFTY", "name": "Nifty Bank Index (Banking Sector Benchmark)", "exchange": "NSE", "series": "INDEX"},
    {"symbol": "FINNIFTY", "name": "Nifty Financial Services Index", "exchange": "NSE", "series": "INDEX"},
    {"symbol": "MIDCPNIFTY", "name": "Nifty Midcap Select Index", "exchange": "NSE", "series": "INDEX"},
    {"symbol": "SENSEX", "name": "S&P BSE SENSEX (BSE 30 Benchmark)", "exchange": "BSE", "series": "INDEX"},
    {"symbol": "BSE:SENSEX", "name": "S&P BSE SENSEX (BSE 30 Benchmark)", "exchange": "BSE", "series": "INDEX"},
    {"symbol": "NIFTY IT", "name": "Nifty IT Sector Index", "exchange": "NSE", "series": "INDEX"},
    {"symbol": "NIFTY AUTO", "name": "Nifty Auto Sector Index", "exchange": "NSE", "series": "INDEX"},
    {"symbol": "NIFTY PHARMA", "name": "Nifty Pharma Sector Index", "exchange": "NSE", "series": "INDEX"},
    {"symbol": "NIFTY FMCG", "name": "Nifty FMCG Sector Index", "exchange": "NSE", "series": "INDEX"},
    {"symbol": "NIFTY METAL", "name": "Nifty Metal Sector Index", "exchange": "NSE", "series": "INDEX"},
    # Exchange & Market Infrastructure Institutions (Cross-listed under SEBI regulations)
    {"symbol": "NSE", "name": "National Stock Exchange of India Limited", "exchange": "BSE", "series": "A", "isin": "INE721I01024"},
    {"symbol": "BSE:NSE", "name": "National Stock Exchange of India Limited (BSE)", "exchange": "BSE", "series": "A", "isin": "INE721I01024"},
    {"symbol": "NSDL", "name": "National Securities Depository Limited", "exchange": "BSE", "series": "A", "isin": "INE301O01023"},
    {"symbol": "BSE:NSDL", "name": "National Securities Depository Limited (BSE)", "exchange": "BSE", "series": "A", "isin": "INE301O01023"},
    {"symbol": "BSE", "name": "BSE Limited", "exchange": "NSE", "series": "EQ", "isin": "INE118H01025"},
    {"symbol": "BSE:BSE", "name": "BSE Limited (BSE)", "exchange": "BSE", "series": "A", "isin": "INE118H01025"},
    {"symbol": "CDSL", "name": "Central Depository Services (India) Limited", "exchange": "NSE", "series": "EQ", "isin": "INE736A01011"},
    {"symbol": "BSE:CDSL", "name": "Central Depository Services (India) Limited (BSE)", "exchange": "BSE", "series": "A", "isin": "INE736A01011"},
    {"symbol": "BSE:MCX", "name": "Multi Commodity Exchange of India Limited (BSE)", "exchange": "BSE", "series": "A", "isin": "INE745G01043"},
    {"symbol": "BSE:RELIANCE", "name": "Reliance Industries Limited (BSE)", "exchange": "BSE", "series": "A"},
    {"symbol": "BSE:TCS", "name": "Tata Consultancy Services Limited (BSE)", "exchange": "BSE", "series": "A"},
    {"symbol": "BSE:HDFCBANK", "name": "HDFC Bank Limited (BSE)", "exchange": "BSE", "series": "A"},
    {"symbol": "BSE:ICICIBANK", "name": "ICICI Bank Limited (BSE)", "exchange": "BSE", "series": "A"},
    {"symbol": "BSE:INFY", "name": "Infosys Limited (BSE)", "exchange": "BSE", "series": "A"},
    {"symbol": "BSE:SBIN", "name": "State Bank of India (BSE)", "exchange": "BSE", "series": "A"},
]

def download_file(url: str, dest_path: str, desc: str):
    os.makedirs(DATA_DIR, exist_ok=True)
    print(f"Downloading {desc} from {url}...")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        content = resp.read()
        with open(dest_path, "wb") as f:
            f.write(content)
    print(f"Downloaded {len(content)} bytes to {dest_path}")

def ingest():
    if not os.path.exists(CSV_PATH):
        download_file(EQUITY_URL, CSV_PATH, "NSE Equity Master")

    if not os.path.exists(NFO_CSV_PATH):
        try:
            download_file(NFO_URL, NFO_CSV_PATH, "Kite NFO Derivatives Master")
        except Exception as e:
            print(f"Warning: Could not download NFO master from {NFO_URL}: {e}")

    records = []
    seen_syms = set()
    
    # 1. Add benchmarks and market infrastructure first
    for b in BENCHMARKS:
        sym = b["symbol"].strip().upper()
        if sym not in seen_syms:
            seen_syms.add(sym)
            records.append({
                "symbol": sym,
                "name": b["name"],
                "exchange": b["exchange"],
                "series": b.get("series", "INDEX"),
                "isin": b.get("isin", ""),
                "expiry": "9999-12-31",
                "lot_size": 1,
                "strike": 0.0
            })

    # 2. Add NSE Equities
    if os.path.exists(CSV_PATH):
        with open(CSV_PATH, "r", encoding="utf-8", errors="ignore") as f:
            reader = csv.DictReader(f)
            for row in reader:
                clean_row = {k.strip(): v.strip() for k, v in row.items() if k}
                sym = clean_row.get("SYMBOL", "").strip().upper()
                name = clean_row.get("NAME OF COMPANY", "").strip()
                series = clean_row.get("SERIES", "").strip()
                isin = clean_row.get("ISIN NUMBER", "").strip()
                if sym and sym not in seen_syms:
                    seen_syms.add(sym)
                    records.append({
                        "symbol": sym,
                        "name": name,
                        "exchange": "NSE",
                        "series": series or "EQ",
                        "isin": isin,
                        "expiry": "9999-12-31",
                        "lot_size": 1,
                        "strike": 0.0
                    })

    # 3. Add NFO Derivatives (Futures & Options)
    nfo_records = []
    today_str = datetime.now().strftime("%Y-%m-%d")
    near_threshold = (datetime.now() + timedelta(days=45)).strftime("%Y-%m-%d")

    if os.path.exists(NFO_CSV_PATH):
        with open(NFO_CSV_PATH, "r", encoding="utf-8", errors="ignore") as f:
            reader = csv.DictReader(f)
            for row in reader:
                sym = row.get("tradingsymbol", "").strip().upper()
                underlying = row.get("name", "").strip().upper()
                inst_type = row.get("instrument_type", "").strip().upper()
                expiry = row.get("expiry", "").strip()
                strike_str = row.get("strike", "0").strip()
                lot_size_str = row.get("lot_size", "1").strip()
                
                try:
                    strike = float(strike_str)
                except ValueError:
                    strike = 0.0

                try:
                    lot_size = int(float(lot_size_str))
                except ValueError:
                    lot_size = 1

                if not sym or sym in seen_syms:
                    continue

                if inst_type == "FUT":
                    name = f"{underlying} Future ({expiry})"
                elif inst_type in ("CE", "PE"):
                    strike_display = int(strike) if strike.is_integer() else strike
                    name = f"{underlying} {strike_display} {inst_type} ({expiry})"
                else:
                    name = f"{underlying} {inst_type} ({expiry})"

                rec = {
                    "symbol": sym,
                    "name": name,
                    "exchange": "NFO",
                    "series": inst_type,
                    "isin": "",
                    "expiry": expiry,
                    "lot_size": lot_size,
                    "strike": strike
                }
                seen_syms.add(sym)
                records.append(rec)
                nfo_records.append(rec)

    print(f"Total instruments parsed: {len(records)} (Equities/Benchmarks: {len(records) - len(nfo_records)}, NFO Derivatives: {len(nfo_records)})")

    # 4. Create SQLite DB with FTS5
    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)

    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()
    cur.execute("""
        CREATE TABLE instruments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            symbol TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            exchange TEXT NOT NULL,
            series TEXT,
            isin TEXT,
            expiry TEXT,
            lot_size INTEGER,
            strike REAL
        )
    """)
    cur.execute("CREATE INDEX idx_inst_symbol ON instruments(symbol)")
    cur.execute("CREATE INDEX idx_inst_exchange ON instruments(exchange)")
    cur.execute("CREATE INDEX idx_inst_series ON instruments(series)")
    cur.execute("CREATE INDEX idx_inst_expiry ON instruments(expiry)")

    cur.execute("""
        CREATE VIRTUAL TABLE instruments_fts USING fts5(
            symbol,
            name,
            content='instruments',
            content_rowid='id'
        )
    """)

    cur.executemany("""
        INSERT OR IGNORE INTO instruments 
        (symbol, name, exchange, series, isin, expiry, lot_size, strike)
        VALUES (:symbol, :name, :exchange, :series, :isin, :expiry, :lot_size, :strike)
    """, records)

    cur.execute("INSERT INTO instruments_fts(instruments_fts) VALUES('rebuild')")
    conn.commit()
    conn.close()
    print(f"SQLite DB populated with FTS5 index at {DB_PATH}")

    # 5. Output optimized JSON for frontend instant autocomplete
    # Include:
    # - All equities & benchmarks (~2,644)
    # - ALL Futures (~667)
    # - Near-expiry ATM/liquid options for NIFTY, BANKNIFTY, FINNIFTY (~400 key options)
    os.makedirs(FRONTEND_DATA_DIR, exist_ok=True)
    
    key_underlyings = {"NIFTY", "BANKNIFTY", "FINNIFTY"}
    client_records = []
    
    for r in records:
        if r["exchange"] != "NFO":
            client_records.append(r)
        elif r["series"] == "FUT":
            # All futures
            client_records.append(r)
        elif r["series"] in ("CE", "PE"):
            # Select near-month options for major indices
            name_parts = str(r.get("name", "")).split()
            underlying = name_parts[0].upper() if name_parts else ""
            expiry_val = str(r.get("expiry", ""))
            if underlying in key_underlyings and expiry_val and expiry_val <= near_threshold:
                # Include near-month index options
                client_records.append(r)

    client_list = [
        {
            "s": r["symbol"], 
            "n": r["name"], 
            "e": r["exchange"], 
            "t": r["series"],
            "l": r.get("lot_size", 1)
        } 
        for r in client_records
    ]

    with open(FRONTEND_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(client_list, f, separators=(',', ':'))
    
    file_size_kb = os.path.getsize(FRONTEND_JSON_PATH) / 1024
    print(f"Saved {len(client_list)} instruments to {FRONTEND_JSON_PATH} ({file_size_kb:.1f} KB)")

    # Also sync to dist if present
    if os.path.exists(os.path.dirname(FRONTEND_DIST_JSON_PATH)):
        with open(FRONTEND_DIST_JSON_PATH, "w", encoding="utf-8") as f:
            json.dump(client_list, f, separators=(',', ':'))
        print(f"Synced {len(client_list)} instruments to {FRONTEND_DIST_JSON_PATH}")

if __name__ == "__main__":
    ingest()
