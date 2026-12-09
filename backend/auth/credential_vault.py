"""CredentialVault using cryptography.Fernet."""
from __future__ import annotations
import os
from cryptography.fernet import Fernet

class CredentialVault:
    def __init__(self):
        env_key = os.getenv("ENCRYPTION_KEY")
        if env_key:
            self.key = env_key.strip().encode()
        else:
            self.key_file = os.getenv("KEY_FILE") or os.path.expanduser("~/.omnitrader_key")
            try:
                if not os.path.exists(self.key_file):
                    key = Fernet.generate_key()
                    with open(self.key_file, "wb") as f:
                        f.write(key)
                    try:
                        os.chmod(self.key_file, 0o600)
                    except OSError:
                        pass
                with open(self.key_file, "rb") as f:
                    self.key = f.read().strip()
            except (PermissionError, OSError):
                local_key_file = os.path.join(os.path.dirname(__file__), "..", "..", ".omnitrader_key")
                if not os.path.exists(local_key_file):
                    key = Fernet.generate_key()
                    with open(local_key_file, "wb") as f:
                        f.write(key)
                    try:
                        os.chmod(local_key_file, 0o600)
                    except OSError:
                        pass
                with open(local_key_file, "rb") as f:
                    self.key = f.read().strip()
        self.fernet = Fernet(self.key)

    def encrypt(self, plaintext: str) -> str:
        return self.fernet.encrypt(plaintext.encode()).decode()

    def decrypt(self, ciphertext: str) -> str:
        try:
            return self.fernet.decrypt(ciphertext.encode()).decode()
        except Exception:
            # Uniform opaque error prevents padding/MAC oracle side-channel leakage
            raise ValueError("Invalid or tampered encrypted credential ciphertext")

vault = CredentialVault()
