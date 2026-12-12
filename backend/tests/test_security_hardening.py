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


def test_lan_pair_token_gate_and_server_info():
    import main as app_main
    from fastapi import HTTPException
    from starlette.requests import Request
    from auth.security_guards import is_loopback_peer, validate_proxy_url

    assert is_loopback_peer("127.0.0.1") is True
    assert is_loopback_peer("::1") is True
    assert is_loopback_peer("192.168.1.50") is False

    assert validate_proxy_url("") == ""
    assert validate_proxy_url("https://proxy.example.com:8443") == "https://proxy.example.com:8443"
    for bad_proxy in (
        "http://127.0.0.1:8080",
        "http://169.254.169.254/latest/meta-data",
        "http://0.0.0.0:3128",
        "ftp://proxy.example.com:21",
        "https://localhost:9000",
    ):
        with pytest.raises(ValueError):
            validate_proxy_url(bad_proxy)

    async def _asgi_peer_http(method: str, path: str, client_host: str, headers=None, body: bytes = b""):
        raw_path, _, query = path.partition("?")
        scope = {
            "type": "http",
            "asgi": {"version": "3.0"},
            "http_version": "1.1",
            "method": method.upper(),
            "scheme": "http",
            "path": raw_path,
            "raw_path": raw_path.encode("ascii"),
            "query_string": query.encode("ascii"),
            "headers": list(headers or [(b"host", b"127.0.0.1:8001")]),
            "client": (client_host, 54321),
            "server": ("127.0.0.1", 8001),
        }
        sent_body = False
        messages = []

        async def receive():
            nonlocal sent_body
            if not sent_body:
                sent_body = True
                return {"type": "http.request", "body": body, "more_body": False}
            return {"type": "http.disconnect"}

        async def send(msg):
            messages.append(msg)

        await app_main.app(scope, receive, send)
        start = next(m for m in messages if m["type"] == "http.response.start")
        hdrs = {k.decode("latin1").lower(): v.decode("latin1") for k, v in start.get("headers", [])}
        resp_body = b"".join(m.get("body", b"") for m in messages if m["type"] == "http.response.body")
        return start["status"], hdrs, resp_body

    async def _asgi_peer_ws(path: str, client_host: str, headers=None):
        raw_path, _, query = path.partition("?")
        scope = {
            "type": "websocket",
            "asgi": {"version": "3.0"},
            "scheme": "ws",
            "path": raw_path,
            "raw_path": raw_path.encode("ascii"),
            "query_string": query.encode("ascii"),
            "headers": list(headers or [(b"host", b"127.0.0.1:8001"), (b"origin", b"http://localhost:5174")]),
            "client": (client_host, 54322),
            "server": ("127.0.0.1", 8001),
        }
        messages = []
        queue = [{"type": "websocket.connect"}, {"type": "websocket.disconnect", "code": 1000}]

        async def receive():
            if queue:
                return queue.pop(0)
            return {"type": "websocket.disconnect", "code": 1000}

        async def send(msg):
            messages.append(msg)

        await app_main.app(scope, receive, send)
        return messages

    async def _run():
        # Loopback gets security headers and LAN pair_token from /api/server-info
        st_local, hdrs_local, body_local = await _asgi_peer_http("GET", "/api/server-info", "127.0.0.1")
        assert st_local == 200
        assert "permissions-policy" in hdrs_local
        assert "content-security-policy-report-only" in hdrs_local
        local_info = json.loads(body_local.decode("utf-8"))
        token = local_info.get("pair_token", "")
        assert token and token == app_main.app.state.lan_pair_token

        # Non-loopback peer does not receive pair_token from /api/server-info
        st_lan_info, _, body_lan_info = await _asgi_peer_http("GET", "/api/server-info", "192.168.1.50")
        assert st_lan_info == 200
        lan_info = json.loads(body_lan_info.decode("utf-8"))
        assert "pair_token" not in lan_info

        # Non-loopback API requests require pair_token, while localhost works without it
        st_unauth, _, _ = await _asgi_peer_http("GET", "/api/preferences/", "192.168.1.50")
        assert st_unauth == 401

        st_auth, _, _ = await _asgi_peer_http(
            "GET",
            "/api/preferences/",
            "192.168.1.50",
            headers=[(b"host", b"127.0.0.1:8001"), (b"x-vaultra-pair-token", token.encode("ascii"))],
        )
        assert st_auth == 200

        st_loopback, _, _ = await _asgi_peer_http("GET", "/api/preferences/", "127.0.0.1")
        assert st_loopback == 200

        # Non-loopback WebSocket closed with 1008 without token, accepted with token
        ws_unauth = await _asgi_peer_ws("/ws", "192.168.1.50")
        assert not any(ev.get("type") == "websocket.accept" for ev in ws_unauth)
        assert any(ev.get("type") == "websocket.close" and ev.get("code") == 1008 for ev in ws_unauth)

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
            ws_auth = await _asgi_peer_ws(f"/ws?pair_token={token}", "192.168.1.50")
            assert any(ev.get("type") == "websocket.accept" for ev in ws_auth)
        finally:
            if had_mb:
                app_main.app.state.market_broadcaster = prev_mb
            elif hasattr(app_main.app.state, "market_broadcaster"):
                delattr(app_main.app.state, "market_broadcaster")
            if had_pm:
                app_main.app.state.portfolio_manager = prev_pm
            elif hasattr(app_main.app.state, "portfolio_manager"):
                delattr(app_main.app.state, "portfolio_manager")

        # CAS upload validation: bad extension -> 400, fake PDF magic -> 400, >10MB -> 413
        boundary = b"----VaultraSecBoundary"
        def _multipart(filename: bytes, payload: bytes) -> tuple[list, bytes]:
            body = (
                b"--" + boundary + b"\r\n"
                + b'Content-Disposition: form-data; name="file"; filename="' + filename + b'"\r\n'
                + b"Content-Type: application/octet-stream\r\n\r\n"
                + payload + b"\r\n--" + boundary + b"--\r\n"
            )
            hdrs = [
                (b"host", b"127.0.0.1:8001"),
                (b"content-type", b"multipart/form-data; boundary=" + boundary),
                (b"content-length", str(len(body)).encode("ascii")),
            ]
            return hdrs, body

        h_exe, b_exe = _multipart(b"malware.exe", b"MZ...")
        st_exe, _, _ = await _asgi_peer_http("POST", "/api/mf/cas/parse", "127.0.0.1", headers=h_exe, body=b_exe)
        assert st_exe == 400

        h_fake_pdf, b_fake_pdf = _multipart(b"fake.pdf", b"not a real pdf header")
        st_fake_pdf, _, _ = await _asgi_peer_http("POST", "/api/mf/cas/parse", "127.0.0.1", headers=h_fake_pdf, body=b_fake_pdf)
        assert st_fake_pdf == 400

        h_big, b_big = _multipart(b"huge.csv", b"A" * (10 * 1024 * 1024 + 256))
        # Inspect directly via multipart upload if under inspect_smuggling limit; inspect_smuggling caps at 10MB header too
        st_big, _, _ = await _asgi_peer_http("POST", "/api/mf/cas/parse", "127.0.0.1", headers=h_big, body=b_big)
        assert st_big in (400, 413)

        # 500 error sanitization handler never reflects internal detail
        dummy_req = Request({"type": "http", "method": "GET", "path": "/api/test", "headers": []})
        handler = app_main.app.exception_handlers[HTTPException]
        sanitized_resp = await handler(dummy_req, HTTPException(status_code=500, detail="/Users/secret/db.sqlite internal error"))
        assert sanitized_resp.status_code == 500
        assert b"/Users/secret" not in sanitized_resp.body

    asyncio.run(_run())


def test_system_diagnostics_auto_detects_frontend_port():
    """System diagnostics auto-detects custom SPA/Vite frontend ports from Origin, Referer, FRONTEND_PORT, and defaults."""
    import asyncio
    import http.server
    import json
    import socketserver
    import threading
    from starlette.requests import Request
    import main as app_main

    class _QuietHandler(http.server.BaseHTTPRequestHandler):
        def do_HEAD(self):
            self.send_response(200 if self.path in ("/", "/@vite/client") else 404)
            self.end_headers()

        def log_message(self, fmt, *args):
            return

    with socketserver.TCPServer(("127.0.0.1", 0), _QuietHandler) as srv:
        ephem_port = srv.server_address[1]
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        try:
            async def _call():
                req = Request({
                    "type": "http",
                    "method": "GET",
                    "path": "/api/system/diagnostics",
                    "headers": [
                        (b"host", b"127.0.0.1:8001"),
                        (b"origin", f"http://localhost:{ephem_port}".encode("ascii")),
                    ],
                })
                return await app_main.get_system_diagnostics(req, force_refresh=True)

            payload = asyncio.run(_call())
        finally:
            srv.shutdown()

    vite_svc = next((s for s in payload.get("services", []) if s.get("name") == "Vite Frontend Server"), None)
    assert vite_svc is not None
    assert vite_svc["status"] == "running"
    assert f"Port {ephem_port}" in vite_svc["detail"]
    assert "HTTP 200" in vite_svc["detail"]
