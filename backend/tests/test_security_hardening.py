"""Security hardening regression suite covering transport, auth, parser, and injection guards."""
import asyncio
import base64
import json
import sys
from pathlib import Path
from unittest.mock import patch

import pytest
from cryptography.fernet import Fernet

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from auth.credential_vault import CredentialVault  # noqa: E402
from auth.security_guards import (  # noqa: E402
    SlidingWindowRateLimiter,
    constant_time_equals,
    inspect_smuggling_and_poison_headers,
    is_allowed_host,
    is_allowed_ws_origin,
    safe_xml_fromstring,
    sanitize_dict_keys,
    validate_safe_identifier,
)
from brokers.upstox import inspect_token_payload  # noqa: E402
from orchestrator.schedule_112a_tax_exporter import Schedule112ATaxExporter  # noqa: E402
import main as app_main  # noqa: E402


def _b64_jwt_part(obj: dict) -> str:
    raw = json.dumps(obj, separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


async def _asgi_http(method: str, path: str, headers: list[tuple[bytes, bytes]] | None = None, body: bytes = b""):
    req_headers = list(headers or [])
    if not any(k.lower() == b"host" for k, _ in req_headers):
        req_headers.append((b"host", b"localhost:8001"))
    if body and not any(k.lower() == b"content-length" for k, _ in req_headers):
        req_headers.append((b"content-length", str(len(body)).encode("ascii")))

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": b"",
        "headers": req_headers,
        "client": ("127.0.0.1", 54321),
        "server": ("localhost", 8001),
    }

    sent_body = False

    async def receive():
        nonlocal sent_body
        if not sent_body:
            sent_body = True
            return {"type": "http.request", "body": body, "more_body": False}
        return {"type": "http.disconnect"}

    status = 500
    resp_headers: dict[str, str] = {}
    chunks: list[bytes] = []

    async def send(message):
        nonlocal status
        if message["type"] == "http.response.start":
            status = message["status"]
            for k, v in message.get("headers", []):
                resp_headers[k.decode("latin-1").lower()] = v.decode("latin-1")
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))

    await app_main.app(scope, receive, send)
    return status, resp_headers, b"".join(chunks)


async def _asgi_ws(path: str, headers: list[tuple[bytes, bytes]], client_messages: list[dict] | None = None):
    req_headers = list(headers)
    if not any(k.lower() == b"host" for k, _ in req_headers):
        req_headers.append((b"host", b"localhost:8001"))

    scope = {
        "type": "websocket",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "scheme": "ws",
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": b"",
        "headers": req_headers,
        "client": ("127.0.0.1", 54322),
        "server": ("localhost", 8001),
        "subprotocols": [],
    }

    queue = [{"type": "websocket.connect"}] + list(client_messages or []) + [{"type": "websocket.disconnect", "code": 1000}]
    idx = 0

    async def receive():
        nonlocal idx
        if idx < len(queue):
            msg = queue[idx]
            idx += 1
            return msg
        return {"type": "websocket.disconnect", "code": 1000}

    events: list[dict] = []

    async def send(message):
        events.append(message)

    await app_main.app(scope, receive, send)
    return events


def test_constant_time_equals_and_host_origin_checks():
    assert constant_time_equals("secret-token", "secret-token") is True
    assert constant_time_equals("secret-token", "secret-tokeX") is False
    assert constant_time_equals(None, "secret") is False

    assert is_allowed_host("localhost:8001") is True
    assert is_allowed_host("127.0.0.1:5174") is True
    assert is_allowed_host("[::1]:8001") is True
    assert is_allowed_host("evil.attacker.com") is False

    assert is_allowed_ws_origin(None) is True
    assert is_allowed_ws_origin("http://localhost:5174") is True
    assert is_allowed_ws_origin("capacitor://localhost") is True
    assert is_allowed_ws_origin("https://evil.attacker.com") is False


def test_smuggling_and_cache_poison_header_inspection():
    assert inspect_smuggling_and_poison_headers([(b"content-length", b"10"), (b"transfer-encoding", b"chunked")]) is not None
    assert inspect_smuggling_and_poison_headers([(b"content-length", b"10"), (b"content-length", b"20")]) is not None
    assert inspect_smuggling_and_poison_headers([(b"x-host", b"evil.com")]) is not None
    assert inspect_smuggling_and_poison_headers([(b"x-original-url", b"/admin")]) is not None
    assert inspect_smuggling_and_poison_headers([(b"x-forwarded-host", b"evil.com")]) is not None
    assert inspect_smuggling_and_poison_headers([(b"content-length", str(10 * 1024 * 1024).encode("ascii"))]) is not None
    assert inspect_smuggling_and_poison_headers([(b"content-length", b"128"), (b"x-forwarded-host", b"localhost:5174")]) is None


def test_rate_limiter_ignores_spoofed_xff_key_and_enforces_bucket():
    limiter = SlidingWindowRateLimiter()
    for _ in range(3):
        allowed, _ = limiter.allow("127.0.0.1", "write", limit=3, window_sec=60.0)
        assert allowed is True
    allowed, retry_after = limiter.allow("127.0.0.1", "write", limit=3, window_sec=60.0)
    assert allowed is False
    assert retry_after >= 1


def test_xxe_and_billion_laughs_blocked():
    xxe = b"""<?xml version="1.0"?>
<!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
<rss><channel><item><title>&xxe;</title></item></channel></rss>"""
    with pytest.raises(ValueError, match="Unsafe XML DTD/ENTITY"):
        safe_xml_fromstring(xxe)

    valid_rss = "<rss><channel><item><title>Nifty 50</title></item></channel></rss>"
    root = safe_xml_fromstring(valid_rss)
    assert root.findtext("./channel/item/title") == "Nifty 50"


def test_username_length_and_unicode_homoglyph_guards():
    assert validate_safe_identifier("LV5439", "user_id") == "LV5439"
    assert validate_safe_identifier("Manv Account", "label", ascii_strict=False) == "Manv Account"

    with pytest.raises(ValueError, match="exceeds"):
        validate_safe_identifier("A" * 53, "user_id", max_len=51)

    with pytest.raises(ValueError, match="non-ASCII"):
        validate_safe_identifier("\u0430dmin", "user_id")

    with pytest.raises(ValueError, match="homoglyph"):
        validate_safe_identifier("\u0430dmin", "label", ascii_strict=False)

    with pytest.raises(ValueError, match="invalid sequence"):
        validate_safe_identifier("../etc", "user_id")


def test_padding_oracle_uniform_error_on_vault_decrypt(monkeypatch):
    monkeypatch.setenv("ENCRYPTION_KEY", Fernet.generate_key().decode("ascii"))
    vault = CredentialVault()
    token = vault.encrypt("my-secret")
    tampered = token[:-4] + ("AAAA" if not token.endswith("AAAA") else "BBBB")
    with pytest.raises(ValueError, match="Invalid or tampered encrypted credential ciphertext"):
        vault.decrypt(tampered)


def test_jwt_alg_none_and_unsigned_tokens_rejected():
    unsigned = f"{_b64_jwt_part({'alg': 'none', 'typ': 'JWT'})}.{_b64_jwt_part({'sub': '123', 'scope': ['orders']})}."
    res_none = inspect_token_payload(unsigned)
    assert res_none["can_trade"] is False

    signed = f"{_b64_jwt_part({'alg': 'HS256', 'typ': 'JWT'})}.{_b64_jwt_part({'sub': '123', 'scope': ['orders']})}." + "sig"
    res_signed = inspect_token_payload(signed)
    assert res_signed["can_trade"] is True


def test_prototype_pollution_keys_stripped():
    cleaned = sanitize_dict_keys({"ok": 1, "__proto__": {"isAdmin": True}, "nested": {"constructor": {}, "keep": 2}})
    assert cleaned == {"ok": 1, "nested": {"keep": 2}}
    assert sanitize_dict_keys({"theme": "apple", "ui": {"dense": True}}) == {"theme": "apple", "ui": {"dense": True}}


def test_html_summary_escapes_script_injection():
    html = Schedule112ATaxExporter().generate_executive_summary_html(
        schedules={
            "financial_year": "FY<script>alert(1)</script>",
            "assessment_year": "AY2025-26",
            "statutory_regime": "Budget<img src=x onerror=alert(1)>",
            "taxpayer_breakdown": [
                {
                    "taxpayer_name": "Alice<script>evil()</script>",
                    "pan": "ABCDE1234F",
                }
            ],
            "advance_tax_schedule": [],
            "summary": {},
        }
    )
    assert "<script>alert(1)</script>" not in html
    assert "<script>evil()</script>" not in html
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in html
    assert "&lt;img src=x onerror=alert(1)&gt;" in html


def test_http_and_ws_middleware_enforcement():
    async def _run():
        status, headers, _ = await _asgi_http("GET", "/api/health")
        assert status == 200
        assert "no-store" in headers.get("cache-control", "")
        assert headers.get("x-content-type-options") == "nosniff"
        assert headers.get("x-frame-options") == "SAMEORIGIN"

        bad_host, _, _ = await _asgi_http("GET", "/api/health", headers=[(b"host", b"evil.attacker.com")])
        assert bad_host == 400

        bad_poison, _, _ = await _asgi_http("GET", "/api/health", headers=[(b"x-original-url", b"/admin")])
        assert bad_poison == 400

        proto_status, _, _ = await _asgi_http(
            "PUT",
            "/api/preferences/",
            headers=[(b"content-type", b"application/json")],
            body=json.dumps({"preferences": {"vaultra_oversized": "x" * 17000}}).encode("utf-8"),
        )
        assert proto_status == 400

        redos_status, _, _ = await _asgi_http(
            "POST",
            "/api/algos/draft-from-prompt",
            headers=[(b"content-type", b"application/json")],
            body=json.dumps({"prompt": "buy " + ("A" * 2100)}).encode("utf-8"),
        )
        assert redos_status == 400

        with patch.object(app_main.app.state.rate_limiter, "allow", return_value=(False, 5)) as mock_allow:
            limited, _, _ = await _asgi_http("GET", "/api/health", headers=[(b"x-forwarded-for", b"203.0.113.99")])
            assert limited == 429
            assert mock_allow.call_args.args[0] == "127.0.0.1"

        class _DummyBroadcaster:
            active_connections: list = []

            async def connect(self, ws):
                await ws.accept()
                self.active_connections.append(ws)

            def disconnect(self, ws):
                if ws in self.active_connections:
                    self.active_connections.remove(ws)

        class _DummyPM:
            async def get_portfolio_summary(self):
                return {"ok": True}

        had_mb = hasattr(app_main.app.state, "market_broadcaster")
        had_pm = hasattr(app_main.app.state, "portfolio_manager")
        prev_mb = getattr(app_main.app.state, "market_broadcaster", None)
        prev_pm = getattr(app_main.app.state, "portfolio_manager", None)
        app_main.app.state.market_broadcaster = _DummyBroadcaster()
        app_main.app.state.portfolio_manager = _DummyPM()
        try:
            ws_ok = await _asgi_ws(
                "/ws",
                headers=[(b"origin", b"http://localhost:5174")],
                client_messages=[{"type": "websocket.receive", "text": "{}"}],
            )
            assert any(ev.get("type") == "websocket.accept" for ev in ws_ok)
            assert any("snapshot" in ev.get("text", "") for ev in ws_ok)

            ws_oversized = await _asgi_ws(
                "/ws",
                headers=[(b"origin", b"http://localhost:5174")],
                client_messages=[{"type": "websocket.receive", "text": "x" * 20000}],
            )
            assert any(ev.get("type") == "websocket.close" and ev.get("code") == 1009 for ev in ws_oversized)

            ws_bad = await _asgi_ws(
                "/ws",
                headers=[(b"origin", b"https://evil.attacker.com")],
            )
            assert not any(ev.get("type") == "websocket.accept" for ev in ws_bad)
            assert any(ev.get("type") == "websocket.close" and ev.get("code") == 1008 for ev in ws_bad)
        finally:
            if had_mb:
                app_main.app.state.market_broadcaster = prev_mb
            elif hasattr(app_main.app.state, "market_broadcaster"):
                delattr(app_main.app.state, "market_broadcaster")
            if had_pm:
                app_main.app.state.portfolio_manager = prev_pm
            elif hasattr(app_main.app.state, "portfolio_manager"):
                delattr(app_main.app.state, "portfolio_manager")

    asyncio.run(_run())
