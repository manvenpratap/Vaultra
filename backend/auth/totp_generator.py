"""Native RFC 6238 TOTP generator."""
from __future__ import annotations
import base64
import hashlib
import hmac
import struct
import time

def generate_totp(secret: str) -> str:
    """Generate 6-digit RFC 6238 TOTP using Python standard library."""
    clean_secret = secret.replace(' ', '').upper()
    key = base64.b32decode(clean_secret + '=' * (-len(clean_secret) % 8))
    counter = struct.pack('>Q', int(time.time() / 30))
    mac = hmac.new(key, counter, hashlib.sha1).digest()
    offset = mac[-1] & 0x0F
    binary = struct.unpack('>I', mac[offset:offset+4])[0] & 0x7FFFFFFF
    return str(binary)[-6:].zfill(6)
