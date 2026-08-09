"""Native RFC 6238 TOTP generator."""
from __future__ import annotations
import hmac
import base64
import struct
import hashlib
import time
import pyotp

def generate_totp(secret: str) -> str:
    try:
        totp = pyotp.TOTP(secret)
        return totp.now()
    except Exception:
        # Fallback to native
        secret = secret.replace(' ', '').upper()
        key = base64.b32decode(secret + '=' * (-len(secret) % 8))
        counter = struct.pack('>Q', int(time.time() / 30))
        mac = hmac.new(key, counter, hashlib.sha1).digest()
        offset = mac[-1] & 0x0F
        binary = struct.unpack('>I', mac[offset:offset+4])[0] & 0x7FFFFFFF
        return str(binary)[-6:].zfill(6)
