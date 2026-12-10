"""
Verified Financial Market News Aggregator & AI Portfolio Rebalancing Engine.
Ingests genuine market news from verified Indian & global financial sources (Economic Times, Moneycontrol, Livemint, Reuters)
and correlates news sentiment directly with user holdings to produce AI-assisted rebalancing suggestions.
"""
from __future__ import annotations
import logging
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
import re
from auth.security_guards import safe_xml_fromstring
from orchestrator.market_lab_bridge import classify_news_event_tag, fetch_google_sector_news

logger = logging.getLogger(__name__)

# Top Verified Genuine Financial News Sources (RSS feeds)
VERIFIED_NEWS_FEEDS = [
  {
    "source": "Economic Times",
    "category": "Markets & Economy",
    "url": "https://economictimes.indiatimes.com/markets/rssfeeds/55318692.cms",
    "trust_score": 98
  },
  {
    "source": "Moneycontrol",
    "category": "Market News",
    "url": "https://www.moneycontrol.com/rss/MCtopnews.xml",
    "trust_score": 96
  },
  {
    "source": "Livemint",
    "category": "Markets & Companies",
    "url": "https://www.livemint.com/rss/markets",
    "trust_score": 95
  },
  {
    "source": "Business Standard",
    "category": "Finance & Markets",
    "url": "https://www.business-standard.com/rss/markets-106.rss",
    "trust_score": 94
  }
]

BULLISH_KEYWORDS = ["profit", "beat", "growth", "rally", "outperform", "surge", "gain", "contract", "buy", "deal", "expansion", "dividend", "rate cut", "inflow", "upgrade"]
BEARISH_KEYWORDS = ["loss", "miss", "drop", "plunge", "down", "warning", "cut", "sell", "default", "npa", "tariff", "investigation", "downgrade", "outflow", "rate hike"]
LONG_TERM_KEYWORDS = ["capex", "expansion", "guidance", "order book", "dividend", "buyback",
    "promoter holding", "fdi", "pli scheme", "infrastructure", "policy", "capacity",
    "long-term", "multi-year", "strategic", "partnership", "acquisition"]

class NewsAggregator:
  """Aggregates market news and correlates with user holdings for AI rebalancing."""

  def __init__(self):
    self._cached_news: List[Dict[str, Any]] = []
    self._last_fetch_time: Optional[datetime] = None
    self._is_fetching: bool = False

  def fetch_live_news(self) -> List[Dict[str, Any]]:
    """Fetch live market news from verified Indian financial RSS feeds."""
    if not self._cached_news:
      self.refresh_news_cache_sync()
    return self._cached_news

  def refresh_news_cache_sync(self):
    """Background helper to update RSS feed items without blocking web requests."""
    if self._is_fetching:
      return
    self._is_fetching = True
    try:
      from concurrent.futures import ThreadPoolExecutor

      def _fetch_one_rss(feed: Dict[str, Any]) -> List[Dict[str, Any]]:
        out_items: List[Dict[str, Any]] = []
        try:
          feed_url = str(feed["url"])
          feed_source = str(feed["source"])
          req = urllib.request.Request(
            feed_url,
            headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"}
          )
          with urllib.request.urlopen(req, timeout=2.0) as response:
            xml_data = response.read(2_000_000)
            root = safe_xml_fromstring(xml_data)
            items = root.findall(".//item")
            for idx, item in enumerate(items[:5]):
              title = item.findtext("title") or ""
              summary = (item.findtext("description") or "")[:16_384]
              pub_date = item.findtext("pubDate") or ""
              link = item.findtext("link") or feed["url"]
              clean_summary = re.sub(r'<[^>]+>', '', summary).strip()
              clean_summary = clean_summary.replace('\u2014', '-').replace('\u2013', '-')
              clean_title = title.strip().replace('\u2014', '-').replace('\u2013', '-')

              if clean_title:
                out_items.append({
                  "id": f"rss_{feed_source.lower().replace(' ', '_')}_{idx}",
                  "title": clean_title,
                  "summary": clean_summary[:280] if clean_summary else clean_title,
                  "source": feed["source"],
                  "category": feed["category"],
                  "event_tag": classify_news_event_tag(clean_title),
                  "published_at": pub_date or datetime.now(timezone.utc).isoformat(),
                  "url": link,
                  "trust_score": feed["trust_score"],
                  "keywords": clean_title.lower().split() + clean_summary.lower().split(),
                })
        except Exception:
          pass
        return out_items

      news_items: List[Dict[str, Any]] = []
      with ThreadPoolExecutor(max_workers=min(6, len(VERIFIED_NEWS_FEEDS) + 1)) as pool:
        rss_futures = [pool.submit(_fetch_one_rss, feed) for feed in VERIFIED_NEWS_FEEDS]
        gnews_future = pool.submit(fetch_google_sector_news, "sensex OR nifty OR rbi OR sebi india", 7, 12)
        for fut in rss_futures:
          try:
            news_items.extend(fut.result())
          except Exception:
            pass
        try:
          seen_titles = {it["title"].lower()[:60] for it in news_items}
          gnews = gnews_future.result()
          for idx, g in enumerate(gnews):
            gt = str(g.get("title") or "").strip()
            if gt and gt.lower()[:60] not in seen_titles:
              seen_titles.add(gt.lower()[:60])
              news_items.append({
                "id": f"gnews_{idx}",
                "title": gt,
                "summary": gt,
                "source": g.get("source") or "Google News India",
                "category": "India Markets RSS",
                "event_tag": g.get("event_tag") or classify_news_event_tag(gt),
                "published_at": g.get("published_at") or datetime.now(timezone.utc).isoformat(),
                "url": g.get("url") or "",
                "trust_score": 90,
                "keywords": gt.lower().split(),
              })
        except Exception:
          pass

      if news_items:
        self._cached_news = news_items
        self._last_fetch_time = datetime.now(timezone.utc)
    finally:
      self._is_fetching = False

  def analyze_holding_impact(
    self,
    stock_holdings: List[Dict[str, Any]],
    mf_holdings: Optional[List[Dict[str, Any]]] = None
  ) -> Dict[str, Any]:
    """
    Correlates market news against user's specific stock & mutual fund holdings.
    Generates sentiment scores, impact ratings, and AI rebalancing suggestions.
    """
    import os
    def _load_profile():
        path = os.path.expanduser('~/.vaultra_profile.json')
        defaults = {"horizon": "5-10 YEARS", "sector_preference": "DIVERSIFIED", "risk_tolerance": "MODERATE"}
        try:
            if os.path.exists(path):
                import json
                with open(path) as f:
                    return {**defaults, **json.load(f)}
        except Exception:
            pass
        return defaults

    profile = _load_profile()
    horizon = profile.get("horizon", "5-10 YEARS")

    news_items = self.fetch_live_news() if not self._cached_news else self._cached_news

    # Extract user holding symbols & sectors
    holding_symbols = set()
    symbol_to_name: Dict[str, str] = {}
    symbol_to_value: Dict[str, float] = {}
    symbol_to_sector: Dict[str, str] = {}

    for h in stock_holdings:
      sym = (h.get("tradingsymbol") or h.get("symbol") or "").upper()
      if sym:
        holding_symbols.add(sym)
        symbol_to_name[sym] = h.get("name") or sym
        qty = h.get("qty") or h.get("total_qty") or 0
        price = h.get("currentPrice") or h.get("current_price") or 0.0
        symbol_to_value[sym] = qty * price
        symbol_to_sector[sym] = h.get("sector") or "General Equity"

    # Analyze each news item against holdings
    analyzed_news: List[Dict[str, Any]] = []
    holding_impact_map: Dict[str, List[Dict[str, Any]]] = {sym: [] for sym in holding_symbols}
    rebalance_suggestions: List[Dict[str, Any]] = []

    for item in news_items:
      text = f"{item['title']} {item['summary']}".lower()

      # Match affected holdings using word boundaries to avoid false substring hits (e.g. NSE in Sensex, ACE in space)
      affected = [
        sym for sym in holding_symbols
        if re.search(rf"\b{re.escape(sym.lower())}\b", text)
        or (
          symbol_to_name.get(sym, "").strip()
          and len(symbol_to_name.get(sym, "").strip()) >= 3
          and re.search(rf"\b{re.escape(symbol_to_name[sym].strip().lower())}\b", text)
        )
      ]

      # Check sector keywords if no direct stock symbol matches (word-bounded to avoid matching 'it' in 'equity'/'capital'/'profit')
      if not affected:
        if re.search(r"\b(bank|banks|banking|repo|npa|rbi)\b", text):
          affected = [sym for sym, sec in symbol_to_sector.items() if re.search(r"\b(bank|banks|banking|finan\w*)\b", sec.lower())]
        elif re.search(r"\b(it|software|cloud|tech|technology)\b", text):
          affected = [sym for sym, sec in symbol_to_sector.items() if re.search(r"\b(it|tech|technology|software)\b", sec.lower())]
        elif re.search(r"\b(oil|energy|power|crude)\b", text):
          affected = [sym for sym, sec in symbol_to_sector.items() if re.search(r"\b(energy|oil|power)\b", sec.lower())]

      # Sentiment Calculation
      bullish_hits = sum(1 for kw in BULLISH_KEYWORDS if kw in text)
      bearish_hits = sum(1 for kw in BEARISH_KEYWORDS if kw in text)
      lt_hits = sum(1 for kw in LONG_TERM_KEYWORDS if kw in text)
      long_term_relevance_score = min(100, lt_hits * 15 + (bullish_hits + bearish_hits) * 5)

      if bullish_hits > bearish_hits:
        sentiment = "BULLISH"
        sentiment_score = min(1.0, round(0.4 + (bullish_hits - bearish_hits) * 0.15, 2))
      elif bearish_hits > bullish_hits:
        sentiment = "BEARISH"
        sentiment_score = max(-1.0, round(-0.4 - (bearish_hits - bullish_hits) * 0.15, 2))
      else:
        sentiment = "NEUTRAL"
        sentiment_score = 0.0

      # Impact Level
      if len(affected) > 0 and (bullish_hits + bearish_hits) >= 2:
        impact = "HIGH_IMPACT"
      elif len(affected) > 0 or (bullish_hits + bearish_hits) >= 2:
        impact = "MEDIUM_IMPACT"
      else:
        impact = "LOW_IMPACT"

      # AI Rebalance Suggestion Generation
      suggestion = None
      if affected and impact in ("HIGH_IMPACT", "MEDIUM_IMPACT"):
        target_sym = affected[0]
        curr_val = symbol_to_value.get(target_sym, 50000.0)

        if sentiment == "BULLISH":
          action = "LONG_TERM_ADD"
          rebalance_pct = 2.5
          suggested_amt = round(curr_val * 0.05, 0)
          reasoning = f"Positive news catalyst detected for {target_sym}. Earnings/growth trajectory supports +{rebalance_pct}% capital rebalance."
        elif sentiment == "BEARISH":
          action = "PROTECT_OR_BOOK_PROFIT"
          rebalance_pct = -2.0
          suggested_amt = round(curr_val * 0.04, 0)
          reasoning = f"Bearish headwind detected for {target_sym}. AI suggests trimming position by {-rebalance_pct}% or hedging risk."
        else:
          action = "HOLD_CONVICTION"
          rebalance_pct = 0.0
          suggested_amt = 0.0
          reasoning = f"Neutral market news for {target_sym}. Maintain current target allocation."

        suggestion = {
          "id": f"sug_{item['id']}",
          "news_id": item["id"],
          "symbol": target_sym,
          "name": symbol_to_name.get(target_sym, target_sym),
          "action": action,
          "rebalance_pct": rebalance_pct,
          "suggested_amount": suggested_amt,
          "sentiment": sentiment,
          "confidence": int(item["trust_score"] * (0.85 if impact == "HIGH_IMPACT" else 0.75)),
          "reasoning": reasoning,
          "news_title": item["title"],
          "source": item["source"],
          "investment_horizon": horizon,
          "long_term_relevance_score": long_term_relevance_score,
        }
        rebalance_suggestions.append(suggestion)

      _tag = item.get("event_tag") or classify_news_event_tag(item.get("title", ""))
      item_analysis = {
        **item,
        "event_tag": _tag,
        "tag": _tag,
        "sentiment": sentiment,
        "sentiment_score": sentiment_score,
        "impact_level": impact,
        "affected_holdings": affected,
        "ai_suggestion": suggestion,
        "long_term_relevance_score": long_term_relevance_score,
      }

      analyzed_news.append(item_analysis)

      for sym in affected:
        holding_impact_map[sym].append(item_analysis)

    # Deduplicate rebalance suggestions by symbol: prefer actionable signals, then highest confidence
    action_rank = {"LONG_TERM_ADD": 2, "ACCUMULATE": 2, "PROTECT_OR_BOOK_PROFIT": 2, "HEDGE_OR_TRIM": 2, "HOLD_CONVICTION": 1}
    deduped_map: Dict[str, Dict[str, Any]] = {}
    catalyst_counts: Dict[str, int] = {}
    for sug in rebalance_suggestions:
      sym = sug["symbol"]
      catalyst_counts[sym] = catalyst_counts.get(sym, 0) + 1
      prev = deduped_map.get(sym)
      if prev is None:
        deduped_map[sym] = sug
      else:
        sug_key = (action_rank.get(sug.get("action", ""), 0), sug.get("confidence", 0), sug.get("long_term_relevance_score", 0))
        prev_key = (action_rank.get(prev.get("action", ""), 0), prev.get("confidence", 0), prev.get("long_term_relevance_score", 0))
        if sug_key > prev_key:
          deduped_map[sym] = sug

    deduped_suggestions: List[Dict[str, Any]] = [
      {**sug, "catalyst_count": catalyst_counts.get(sym, 1)}
      for sym, sug in deduped_map.items()
    ]
    deduped_suggestions.sort(
      key=lambda s: (action_rank.get(str(s.get("action", "")), 0), int(s.get("confidence", 0))),
      reverse=True,
    )

    return {
      "verified_sources_count": len(VERIFIED_NEWS_FEEDS),
      "total_news_analyzed": len(analyzed_news),
      "holding_specific_news": [n for n in analyzed_news if n["affected_holdings"]],
      "all_news": analyzed_news,
      "rebalance_suggestions": deduped_suggestions,
      "holding_impact_map": holding_impact_map,
    }
