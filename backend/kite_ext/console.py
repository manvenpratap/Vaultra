"""
kite_ext/console.py

VaultraConsole — Zerodha Console (backoffice) API client.

Provides access to reports NOT available in the official Kite v3 API:
  - Realized P&L reports (trade-wise, scrip-wise, tax-optimized)
  - Full tradebook (across all segments, date range)
  - Account ledger
  - Fund balance
  - Historical positions & exposure
  - Mandate information
  - Interest statements

Authentication:
  Shares the requests.Session from VaultraKiteSession (same enctoken cookie).
  Must call console.login() after establishing a Kite session to obtain the
  console.zerodha.com session cookie.
"""
from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional
from urllib.parse import urljoin

from .exceptions import DataException, from_error_type

log = logging.getLogger(__name__)

_CONSOLE_BASE = "https://console.zerodha.com"

_CONSOLE_ROUTES: Dict[str, str] = {
    "login":              "/kite/login",
    "status":             "/api/user/status",
    "user_profile":       "/api/user_profile/status",
    "dashboard":          "/api/dashboard",
    "account_values":     "/api/dashboard/account_values",
    # Reports
    "positions":          "/api/reports/positions",
    "exposure":           "/api/reports/positions/exposure",
    "portfolio":          "/api/reports/holdings/portfolio",
    "tradebook":          "/api/reports/tradebook",
    "pnl":                "/api/reports/pnl",
    "pnl_summary":        "/api/reports/pnl/summary",
    "tax_pnl":            "/api/reports/taxpnl",
    # Funds
    "fund_balance":       "/api/funds/balance",
    "ledger":             "/api/ledger",
    "interest_statement": "/api/funds/interest_statement",
    # Mandate
    "mandate":            "/api/mandate",
}


class VaultraConsole:
    """
    Zerodha Console backoffice API client.

    Usage:
        kite = VaultraKiteSession()
        kite.login(...)
        console = VaultraConsole(kite)
        console.login()                     # establishes console session
        pnl = console.pnl(from_date="2024-04-01", to_date="2025-03-31")
    """

    def __init__(self, kite_session: "Any"):
        """
        Args:
            kite_session: An authenticated VaultraKiteSession instance.
                          The reqsession (with enctoken) will be shared.
        """
        self._kite   = kite_session
        self._session = kite_session.reqsession
        self._console_session: Optional[str] = None
        self._timeout = 20

    # ── Authentication ────────────────────────────────────────────────────────

    def login(self) -> bool:
        """
        Establish Console session using the existing Kite enctoken.
        Console redirects to Kite for auth; if Kite session is active it
        redirects back to Console dashboard automatically.

        Returns:
            True on success.

        Raises:
            Exception: if the Console session cannot be established.
        """
        url = _CONSOLE_BASE + _CONSOLE_ROUTES["login"]
        r = self._session.get(url, timeout=self._timeout, allow_redirects=True)
        if r.url.rstrip("/") == "https://console.zerodha.com/dashboard":
            cookies = self._session.cookies.get_dict("console.zerodha.com")
            self._console_session = cookies.get("session")
            log.info("VaultraConsole: console session established")
            return True
        raise Exception(
            f"Console login failed — landed at {r.url} instead of dashboard. "
            "Ensure Kite session is active."
        )

    @property
    def is_authenticated(self) -> bool:
        return bool(self._console_session)

    # ── User / Dashboard ──────────────────────────────────────────────────────

    def user_status(self) -> Dict[str, Any]:
        """Retrieve console user status."""
        return self._get("status")

    def dashboard(self) -> Dict[str, Any]:
        """Retrieve the console dashboard summary."""
        return self._get("dashboard")

    def account_values(self) -> Dict[str, Any]:
        """Retrieve account balance / value breakdown from Console dashboard."""
        return self._get("account_values")

    # ── Reports ───────────────────────────────────────────────────────────────

    def positions(
        self,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        segment: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """
        Retrieve historical positions (closed trades) from Console.

        Args:
            from_date: 'YYYY-MM-DD'
            to_date:   'YYYY-MM-DD'
            segment:   e.g. 'EQ', 'FO', 'CD', 'COM'
        """
        return self._get("positions", from_date=from_date, to_date=to_date, segment=segment)

    def exposure(
        self,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Retrieve exposure report for open positions."""
        return self._get("exposure", from_date=from_date, to_date=to_date)

    def portfolio(self) -> List[Dict[str, Any]]:
        """Retrieve the full holdings portfolio report from Console."""
        return self._get("portfolio")

    def tradebook(
        self,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        segment: Optional[str] = None,
        max_pages: int = 50,
    ) -> List[Dict[str, Any]]:
        """
        Retrieve complete tradebook (executed trades) from Console across all paginated pages.

        Args:
            from_date: 'YYYY-MM-DD'  (Console default: current financial year start)
            to_date:   'YYYY-MM-DD'
            segment:   e.g. 'EQ', 'FO', 'MF', 'COM'
            max_pages: Maximum pages to fetch (default 50 pages = 1000 trades)
        """
        import time
        seg = (segment or "EQ").upper()
        res = self._get("tradebook", from_date=from_date, to_date=to_date, segment=seg, page=1)
        if not isinstance(res, dict):
            return res if isinstance(res, list) else []

        state = res.get("state")
        if state not in ("SUCCESS", "COMPLETED") and state is not None:
            for _ in range(3):
                time.sleep(1.0)
                res = self._get("tradebook", from_date=from_date, to_date=to_date, segment=seg, page=1)
                if isinstance(res, dict) and res.get("state") in ("SUCCESS", "COMPLETED"):
                    break

        all_trades = list(res.get("result", []))
        pag = res.get("pagination") or {}
        total_pages = min(pag.get("total_pages", 1), max_pages)

        if total_pages > 1:
            from concurrent.futures import ThreadPoolExecutor
            def _fetch_page(p: int):
                try:
                    return self._get("tradebook", from_date=from_date, to_date=to_date, segment=seg, page=p)
                except Exception:
                    return None

            with ThreadPoolExecutor(max_workers=8) as executor:
                page_results = list(executor.map(_fetch_page, range(2, total_pages + 1)))
                for page_res in page_results:
                    if isinstance(page_res, dict):
                        all_trades.extend(page_res.get("result", []))

        return all_trades

    def pnl(
        self,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        segment: Optional[str] = None,
        max_pages: int = 50,
    ) -> List[Dict[str, Any]]:
        """
        Retrieve trade-wise realized P&L report across all paginated pages.

        Args:
            from_date: 'YYYY-MM-DD'
            to_date:   'YYYY-MM-DD'
            segment:   'EQ', 'FO', 'CD', 'COM', 'MF'
            max_pages: Maximum pages to retrieve
        """
        import time
        seg = (segment or "EQ").upper()
        res = self._get("pnl", from_date=from_date, to_date=to_date, segment=seg, view_type="combined", page=1)
        if isinstance(res, dict):
            state = res.get("state")
            if state not in ("SUCCESS", "COMPLETED") and state is not None:
                for _ in range(3):
                    time.sleep(1.0)
                    res = self._get("pnl", from_date=from_date, to_date=to_date, segment=seg, view_type="combined", page=1)
                    if isinstance(res, dict) and res.get("state") in ("SUCCESS", "COMPLETED"):
                        break

            all_results = list(res.get("result", []))
            pag = res.get("pagination") or {}
            total_pages = min(pag.get("total_pages", 1), max_pages)

            if total_pages > 1:
                from concurrent.futures import ThreadPoolExecutor
                def _fetch_pnl_page(p: int):
                    try:
                        return self._get("pnl", from_date=from_date, to_date=to_date, segment=seg, view_type="combined", page=p)
                    except Exception:
                        return None

                with ThreadPoolExecutor(max_workers=8) as executor:
                    page_results = list(executor.map(_fetch_pnl_page, range(2, total_pages + 1)))
                    for page_res in page_results:
                        if isinstance(page_res, dict):
                            all_results.extend(page_res.get("result", []))

            return all_results
        return res if isinstance(res, list) else []

    def pnl_summary(
        self,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Retrieve a summary of realized P&L broken down by segment."""
        return self._get("pnl_summary", from_date=from_date, to_date=to_date)

    def tax_pnl(
        self,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        segment: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """
        Retrieve tax-optimized / FIFO P&L report suitable for ITR filing.
        """
        return self._get("tax_pnl", from_date=from_date, to_date=to_date, segment=segment)

    # ── Funds ─────────────────────────────────────────────────────────────────

    def fund_balance(self) -> Dict[str, Any]:
        """Retrieve current fund and cash balance from Console."""
        return self._get("fund_balance")

    def ledger(
        self,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
        segment: Optional[str] = None,
        max_pages: int = 50,
    ) -> Dict[str, Any]:
        """
        Retrieve account ledger entries (credits and debits) across all paginated pages.

        Args:
            from_date: 'YYYY-MM-DD'
            to_date:   'YYYY-MM-DD'
            segment:   e.g. 'EQ', 'COM'
            max_pages: Maximum pages to retrieve
        """
        seg = (segment or "EQ").upper()
        res = self._get("ledger", from_date=from_date, to_date=to_date, segment=seg, page=1)
        if not isinstance(res, dict):
            return res

        pag = res.get("pagination") or {}
        total_pages = min(pag.get("total_pages", 1), max_pages)

        if total_pages > 1:
            from concurrent.futures import ThreadPoolExecutor
            def _fetch_ledger_page(p: int):
                try:
                    return self._get("ledger", from_date=from_date, to_date=to_date, segment=seg, page=p)
                except Exception:
                    return None

            with ThreadPoolExecutor(max_workers=8) as executor:
                pages = list(executor.map(_fetch_ledger_page, range(2, total_pages + 1)))
                for pr in pages:
                    if isinstance(pr, dict):
                        items = pr.get("result", {}).get("breakdown", []) if isinstance(pr.get("result"), dict) else pr.get("result", [])
                        if isinstance(res.get("result"), dict) and "breakdown" in res["result"]:
                            res["result"]["breakdown"].extend(items)

        return res

    def interest_statement(
        self,
        from_date: Optional[str] = None,
        to_date: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Retrieve interest charged/earned on margin funding."""
        return self._get("interest_statement", from_date=from_date, to_date=to_date)

    # ── Mandate ───────────────────────────────────────────────────────────────

    def mandate(self) -> List[Dict[str, Any]]:
        """Retrieve NACH mandate details for SIP auto-debit."""
        return self._get("mandate")

    # ── Internal helpers ──────────────────────────────────────────────────────

    def _custom_headers(self) -> Dict[str, str]:
        public_token = self._session.cookies.get("public_token") or ""
        headers = {
            "Referer":        "https://console.zerodha.com/",
            "X-Kite-Version": "3",
            "Sec-Fetch-Site": "same-origin",
            "Sec-Fetch-Mode": "cors",
            "Sec-Fetch-Dest": "empty",
            "User-Agent":     "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        }
        if public_token:
            headers["X-CSRFToken"] = public_token
        return headers

    def _get(self, route: str, **kwargs) -> Any:
        """Perform a GET request to a Console API route."""
        path = _CONSOLE_ROUTES[route]
        # Handle absolute URLs (fund_balance uses a full URL historically)
        if path.startswith("http"):
            url = path
        else:
            url = _CONSOLE_BASE + path

        params = {k: v for k, v in kwargs.items() if v is not None}

        if self._kite.debug:
            log.debug(f"Console → GET {url}  params={params}")

        r = self._session.get(
            url,
            params=params,
            headers=self._custom_headers(),
            timeout=self._timeout,
            allow_redirects=True,
        )

        content_type = r.headers.get("content-type", "")
        if "json" in content_type:
            try:
                data = r.json()
            except ValueError:
                raise DataException(f"Could not parse Console JSON: {r.content!r}")

            if data.get("status") == "error" or data.get("error_type"):
                raise from_error_type(
                    data.get("error_type", "GeneralException"),
                    data.get("message", "Unknown error"),
                    r.status_code,
                )
            return data.get("data", data)

        raise DataException(f"Unexpected Console content-type {content_type!r}: {r.content[:200]!r}")
