"""Configuration module for loading environment variables and account details."""
from __future__ import annotations
import json
import os
import logging
from dataclasses import dataclass
from typing import List
from dotenv import load_dotenv

load_dotenv()
from auth.credential_vault import vault  # noqa: E402
logger = logging.getLogger(__name__)

@dataclass
class AccountConfig:
    account_id: str
    user_id: str
    password: str
    totp_secret: str
    broker: str
    label: str
    allocation_weight: float = 0.0
    proxy_url: str = ""
    avatar_url: str = ""

DEV_MODE: bool = os.getenv("DEV_MODE", "False").lower() in ("true", "1", "yes")

def _get_accounts_file() -> str:
    path = os.getenv("ACCOUNTS_FILE") or os.path.expanduser("~/.omnitrader_accounts.json")
    try:
        if os.path.exists(path):
            with open(path, "r") as _:
                pass
            return path
    except (PermissionError, OSError):
        pass
    return os.path.join(os.path.dirname(__file__), "..", ".omnitrader_accounts.json")

ACCOUNTS_FILE = _get_accounts_file()

def load_accounts() -> List[AccountConfig]:
    accounts = []

    # 1. Load from persistent JSON file if exists
    if os.path.exists(ACCOUNTS_FILE):
        try:
            with open(ACCOUNTS_FILE, "r") as f:
                data = json.load(f)
                for item in data:
                    # Decrypt secrets
                    password = vault.decrypt(item["encrypted_password"]) if item.get("encrypted_password") else item.get("password", "")
                    totp_secret = vault.decrypt(item["encrypted_totp_secret"]) if item.get("encrypted_totp_secret") else item.get("totp_secret", "")
                    accounts.append(AccountConfig(
                        account_id=item["account_id"],
                        user_id=item["user_id"],
                        password=password,
                        totp_secret=totp_secret,
                        broker=item["broker"],
                        label=item["label"],
                        allocation_weight=float(item.get("allocation_weight", 0.0)),
                        proxy_url=item.get("proxy_url", ""),
                        avatar_url=item.get("avatar_url", "")
                    ))
            if accounts:
                logger.info(f"Loaded {len(accounts)} accounts from persistent encrypted store.")
                return accounts
        except Exception as e:
            logger.error(f"Error loading accounts from storage: {e}")

    # 2. Load from environment variables
    for i in range(1, 5):
        prefix = f"ZERODHA_{i}"
        user_id = os.getenv(f"{prefix}_USER_ID")
        if user_id:
            accounts.append(AccountConfig(
                account_id=f"zerodha_{user_id}",
                user_id=user_id,
                password=os.getenv(f"{prefix}_PASSWORD", ""),
                totp_secret=os.getenv(f"{prefix}_TOTP_SECRET", ""),
                broker="zerodha",
                label=os.getenv(f"{prefix}_LABEL", f"Zerodha Account {i}"),
                allocation_weight=float(os.getenv(f"{prefix}_ALLOCATION_WEIGHT", "0.0"))
            ))

    for i in range(1, 2):
        prefix = f"UPSTOX_{i}"
        client_id = os.getenv(f"{prefix}_CLIENT_ID")
        if client_id:
            accounts.append(AccountConfig(
                account_id=f"upstox_{client_id}",
                user_id=client_id,
                password=os.getenv(f"{prefix}_SECRET", ""),
                totp_secret=os.getenv(f"{prefix}_TOTP_SECRET", ""),
                broker="upstox",
                label=os.getenv(f"{prefix}_LABEL", f"Upstox Account {i}"),
                allocation_weight=float(os.getenv(f"{prefix}_ALLOCATION_WEIGHT", "0.0"))
            ))

    return accounts

def save_accounts(accounts: List[AccountConfig]):
    """Saves accounts to persistent encrypted file."""
    data = []
    for acc in accounts:
        data.append({
            "account_id": acc.account_id,
            "user_id": acc.user_id,
            "encrypted_password": vault.encrypt(acc.password) if acc.password else "",
            "encrypted_totp_secret": vault.encrypt(acc.totp_secret) if acc.totp_secret else "",
            "broker": acc.broker,
            "label": acc.label,
            "allocation_weight": acc.allocation_weight,
            "proxy_url": acc.proxy_url or "",
            "avatar_url": acc.avatar_url or ""
        })
    with open(ACCOUNTS_FILE, "w") as f:
        json.dump(data, f, indent=2)
    try:
        os.chmod(ACCOUNTS_FILE, 0o600)
    except OSError:
        pass
    logger.info(f"Saved {len(accounts)} accounts to persistent encrypted store.")

ACCOUNTS: List[AccountConfig] = load_accounts()
