"""Shared stdlib-only security guards for ASGI transport, XML, crypto, and input validation."""
from __future__ import annotations

from collections import deque
import hmac
import ipaddress
import re
import time
import unicodedata
from urllib.parse import urlparse
import xml.etree.ElementTree as ET
from typing import Any, Deque, Dict, Iterable, Mapping, Optional, Tuple

# Local, LAN, emulator, TestClient, and Capacitor origins allowed by Vaultra
_ALLOWED_ORIGIN_RE = re.compile(
    r"^(https?://(localhost|127\.0\.0\.1|\[::1\]|10\.0\.2\.2|"
    r"192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?|"
    r"(capacitor|ionic)://localhost)$",
    re.IGNORECASE,
)
_ASCII_IDENT_RE = re.compile(r"^[A-Za-z0-9_.\-@]+$")
_CONTROL_CATS = {"Cc", "Cf"}
_FORBIDDEN_XML_DECL_RE = re.compile(rb"<!(?:DOCTYPE|ENTITY|ELEMENT|ATTLIST|NOTATION)\b", re.IGNORECASE)

PROTOTYPE_POLLUTION_KEYS = frozenset({"__proto__", "constructor", "prototype", "__class__", "__dict__"})

MAX_HTTP_BODY_BYTES = 2 * 1024 * 1024  # 2 MiB max HTTP body
MAX_WS_CONNECTIONS = 64
MAX_WS_MESSAGE_BYTES = 16_384


def constant_time_equals(a: Optional[str], b: Optional[str]) -> bool:
    """Compare two strings using constant-time HMAC digest equality."""
    if not isinstance(a, str) or not isinstance(b, str):
        return False
    return hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))


def _extract_host_without_port(raw_host: str) -> str:
    h = (raw_host or "").strip().lower()
    if not h:
        return ""
    if h.startswith("["):
        end = h.find("]")
        return h[1:end] if end != -1 else h
    if h.count(":") == 1:
        return h.rsplit(":", 1)[0]
    return h


def is_loopback_peer(peer_ip: Optional[str]) -> bool:
    """Return True for local loopback peers and ASGI testclient."""
    if not peer_ip:
        return False
    clean = str(peer_ip).strip().lower()
    if clean in {"127.0.0.1", "::1", "localhost", "testclient"}:
        return True
    try:
        return ipaddress.ip_address(clean).is_loopback
    except ValueError:
        return False


def validate_proxy_url(raw_url: Optional[str]) -> str:
    """Validate optional proxy URL and block loopback/link-local SSRF destinations."""
    clean = (raw_url or "").strip()
    if not clean:
        return ""
    if len(clean) > 512 or any(ch.isspace() or ord(ch) < 32 for ch in clean):
        raise ValueError("Proxy URL contains invalid whitespace or control characters")
    parsed = urlparse(clean)
    if (parsed.scheme or "").lower() not in {"http", "https", "socks5", "socks5h"}:
        raise ValueError("Proxy URL scheme must be http, https, socks5, or socks5h")
    host = (parsed.hostname or "").strip().lower()
    if not host:
        raise ValueError("Proxy URL must include a valid hostname")
    if host in {"localhost", "127.0.0.1", "::1", "0.0.0.0", "169.254.169.254", "metadata.google.internal"}:
        raise ValueError("Proxy URL cannot point to loopback or cloud metadata addresses")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_loopback or ip.is_link_local or ip.is_unspecified or ip.is_multicast:
            raise ValueError("Proxy URL cannot point to loopback, link-local, or unspecified IP addresses")
    except ValueError as ve:
        if "Proxy URL" in str(ve):
            raise
    return clean


def is_allowed_host(raw_host: Optional[str]) -> bool:
    """Allow loopback, RFC1918 LAN IPs, Android emulator, and Starlette testserver hosts."""
    if not raw_host:
        return True
    host = _extract_host_without_port(raw_host)
    if host in {"localhost", "127.0.0.1", "::1", "10.0.2.2", "testserver", "0.0.0.0"}:
        return True
    try:
        ip = ipaddress.ip_address(host)
        return ip.is_loopback or ip.is_private
    except ValueError:
        return False


def is_allowed_ws_origin(origin: Optional[str]) -> bool:
    """Enforce strict same-site Origin check on browser WebSockets to block CSWSH."""
    if origin is None or not str(origin).strip():
        # Non-browser native/CLI WebSocket clients omit Origin; browsers always send it.
        return True
    clean = str(origin).strip()
    if len(clean) > 256:
        return False
    return bool(_ALLOWED_ORIGIN_RE.match(clean))


def inspect_smuggling_and_poison_headers(headers: Iterable[Tuple[bytes, bytes]]) -> Optional[str]:
    """Detect CL.TE / TE.CL HTTP request smuggling and unkeyed cache-poison override headers."""
    cl_values = []
    has_te = False
    for raw_k, raw_v in headers:
        k = raw_k.decode("latin-1").lower()
        v = raw_v.decode("latin-1").strip()
        if k == "content-length":
            cl_values.append(v)
        elif k == "transfer-encoding":
            has_te = True
        elif k in {"x-original-url", "x-rewrite-url", "x-host"}:
            return f"Forbidden proxy override header: {k}"
        elif k == "x-forwarded-host" and v and not is_allowed_host(v.split(",")[0]):
            return "Untrusted X-Forwarded-Host header"

    if has_te and cl_values:
        return "Conflicting Transfer-Encoding and Content-Length headers"
    if len(cl_values) > 1 and len(set(cl_values)) > 1:
        return "Conflicting duplicate Content-Length headers"
    for val in cl_values:
        if not val.isdigit():
            return "Malformed Content-Length header"
        if int(val) > MAX_HTTP_BODY_BYTES:
            return "PAYLOAD_TOO_LARGE"
    return None


class SlidingWindowRateLimiter:
    """Peer-IP sliding-window limiter ignoring spoofable X-Forwarded-For headers."""

    def __init__(self, max_buckets: int = 512):
        self.max_buckets = max_buckets
        self._hits: Dict[Tuple[str, str], Deque[float]] = {}

    def allow(self, peer_ip: str, bucket: str, limit: int, window_sec: float) -> Tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_sec
        key = (peer_ip or "unknown", bucket)

        if key not in self._hits and len(self._hits) >= self.max_buckets:
            # Evict stalest bucket to keep memory strictly bounded
            oldest_key = min(self._hits.keys(), key=lambda k: self._hits[k][-1] if self._hits[k] else 0.0)
            self._hits.pop(oldest_key, None)

        q = self._hits.setdefault(key, deque())
        while q and q[0] <= cutoff:
            q.popleft()

        if len(q) >= limit:
            retry_after = max(1, int((q[0] + window_sec) - now) + 1)
            return False, retry_after

        q.append(now)
        return True, 0


def safe_xml_fromstring(data: bytes | str, max_bytes: int = 2_000_000) -> ET.Element:
    """Parse XML strictly rejecting DOCTYPE, ENTITY definitions (XXE/Billion Laughs) and oversize payloads."""
    raw_bytes = data.encode("utf-8", errors="replace") if isinstance(data, str) else data
    if not raw_bytes:
        raise ValueError("Empty XML payload")
    if len(raw_bytes) > max_bytes:
        raise ValueError(f"XML payload exceeds limit ({max_bytes} bytes)")
    if _FORBIDDEN_XML_DECL_RE.search(raw_bytes):
        raise ValueError("Unsafe XML DTD/ENTITY declaration rejected")
    return ET.fromstring(raw_bytes)


def _has_mixed_confusable_script(text: str) -> bool:
    """Detect mixed Latin + Cyrillic/Greek characters inside an identifier or label."""
    scripts = set()
    for ch in text:
        if not ch.isalpha():
            continue
        name = unicodedata.name(ch, "")
        if name.startswith("LATIN "):
            scripts.add("LATIN")
        elif name.startswith("CYRILLIC "):
            scripts.add("CYRILLIC")
        elif name.startswith("GREEK "):
            scripts.add("GREEK")
    return len(scripts) > 1 or ("CYRILLIC" in scripts or "GREEK" in scripts)


def validate_safe_identifier(
    value: Optional[str],
    field_name: str,
    *,
    max_len: int = 64,
    ascii_strict: bool = True,
) -> str:
    """Normalize NFKC, enforce explicit length ceiling, and block control/homoglyph characters."""
    if value is None:
        raise ValueError(f"{field_name} is required")
    normalized = unicodedata.normalize("NFKC", str(value)).strip()
    if not normalized:
        raise ValueError(f"{field_name} cannot be empty")
    if len(normalized) > max_len:
        raise ValueError(f"{field_name} exceeds maximum length of {max_len} characters")
    if ".." in normalized:
        raise ValueError(f"{field_name} contains invalid sequence")
    for ch in normalized:
        if unicodedata.category(ch) in _CONTROL_CATS:
            raise ValueError(f"{field_name} contains disallowed control characters")
    if ascii_strict:
        if not normalized.isascii() or not _ASCII_IDENT_RE.match(normalized):
            raise ValueError(f"{field_name} contains disallowed or non-ASCII characters")
    elif _has_mixed_confusable_script(normalized):
        raise ValueError(f"{field_name} contains disallowed homoglyph characters")
    return normalized


def sanitize_dict_keys(obj: Mapping[str, Any]) -> Dict[str, Any]:
    """Copy a mapping while stripping prototype-pollution and dunder keys recursively."""
    cleaned: Dict[str, Any] = {}
    for k, v in obj.items():
        ks = str(k)
        if ks in PROTOTYPE_POLLUTION_KEYS or ks.startswith("__"):
            continue
        cleaned[ks] = sanitize_dict_keys(v) if isinstance(v, Mapping) else v
    return cleaned
