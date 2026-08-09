"""CredentialVault using cryptography.Fernet."""
from __future__ import annotations
import os
from cryptography.fernet import Fernet

class CredentialVault:
    def __init__(self):
        self.key_file = os.path.expanduser("~/.omnitrader_key")
        if not os.path.exists(self.key_file):
            key = Fernet.generate_key()
            with open(self.key_file, "wb") as f:
                f.write(key)
        with open(self.key_file, "rb") as f:
            self.key = f.read()
        self.fernet = Fernet(self.key)
        
    def encrypt(self, plaintext: str) -> str:
        return self.fernet.encrypt(plaintext.encode()).decode()
        
    def decrypt(self, ciphertext: str) -> str:
        return self.fernet.decrypt(ciphertext.encode()).decode()

vault = CredentialVault()
