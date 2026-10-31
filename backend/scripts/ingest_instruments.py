import csv
import json
import os
import sqlite3
import urllib.request

EQUITY_URL = "https://archives.nseindia.com/content/equities/EQUITY_L.csv"
DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
CSV_PATH = os.path.join(DATA_DIR, "EQUITY_L.csv")
DB_PATH = os.path.join(DATA_DIR, "instruments.db")
FRONTEND_DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "public", "data"))
FRONTEND_JSON_PATH = os.path.join(FRONTEND_DATA_DIR, "instruments.json")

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

def download_csv():
    os.makedirs(DATA_DIR, exist_ok=True)
    print(f"Downloading NSE Equity Master from {EQUITY_URL}...")
    req = urllib.request.Request(EQUITY_URL, headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        content = resp.read()
        with open(CSV_PATH, "wb") as f:
            f.write(content)
    print(f"Downloaded {len(content)} bytes to {CSV_PATH}")

def ingest():
    if not os.path.exists(CSV_PATH):
        download_csv()

    records = []
    seen_syms = set()
    # Add benchmarks and market infrastructure first
    for b in BENCHMARKS:
        sym = b["symbol"].strip().upper()
        if sym not in seen_syms:
            seen_syms.add(sym)
            records.append({
                "symbol": sym,
                "name": b["name"],
                "exchange": b["exchange"],
                "series": b.get("series", "INDEX"),
                "isin": b.get("isin", "")
            })

    with open(CSV_PATH, "r", encoding="utf-8", errors="ignore") as f:
        reader = csv.DictReader(f)
        for row in reader:
            # Clean keys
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
                    "series": series,
                    "isin": isin
                })

    print(f"Total instruments parsed: {len(records)}")

    # 1. Create SQLite DB with FTS5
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
            isin TEXT
        )
    """)
    cur.execute("CREATE INDEX idx_inst_symbol ON instruments(symbol)")
    cur.execute("CREATE INDEX idx_inst_exchange ON instruments(exchange)")

    cur.execute("""
        CREATE VIRTUAL TABLE instruments_fts USING fts5(
            symbol,
            name,
            content='instruments',
            content_rowid='id'
        )
    """)

    for r in records:
        try:
            cur.execute(
                "INSERT OR IGNORE INTO instruments (symbol, name, exchange, series, isin) VALUES (?, ?, ?, ?, ?)",
                (r["symbol"], r["name"], r["exchange"], r["series"], r["isin"])
            )
        except Exception as e:
            pass

    cur.execute("INSERT INTO instruments_fts(instruments_fts) VALUES('rebuild')")
    conn.commit()
    conn.close()
    print(f"SQLite DB populated with FTS5 index at {DB_PATH}")

    # 2. Output lightweight JSON for frontend instant autocomplete
    os.makedirs(FRONTEND_DATA_DIR, exist_ok=True)
    client_list = [{"s": r["symbol"], "n": r["name"], "e": r["exchange"]} for r in records]
    with open(FRONTEND_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(client_list, f, separators=(',', ':'))
    
    file_size_kb = os.path.getsize(FRONTEND_JSON_PATH) / 1024
    print(f"Saved {len(client_list)} instruments to {FRONTEND_JSON_PATH} ({file_size_kb:.1f} KB)")

if __name__ == "__main__":
    ingest()

