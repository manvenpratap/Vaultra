"""TokenManager for managing broker clients."""
from __future__ import annotations
import asyncio
import logging
from typing import List, Dict, Optional, Any
from brokers.base import BrokerClient
from brokers.zerodha import ZerodhaClient
from brokers.upstox import UpstoxClient
from config import ACCOUNTS, AccountConfig, save_accounts

logger = logging.getLogger(__name__)

class TokenManager:
    def __init__(self):
        self.clients: Dict[str, BrokerClient] = {}
        self.configs: Dict[str, AccountConfig] = {}
        self.has_custom_weights: bool = False
        self._initialize_clients()

    def _initialize_clients(self):
        for config in ACCOUNTS:
            self._register_client(config)

    def _register_client(self, config: AccountConfig):
        self.configs[config.account_id] = config
        if config.broker == "zerodha":
            self.clients[config.account_id] = ZerodhaClient(config)
        elif config.broker == "upstox":
            self.clients[config.account_id] = UpstoxClient(config)

    async def connect_all(self):
        tasks = [client.authenticate() for client in self.clients.values()]
        await asyncio.gather(*tasks, return_exceptions=True)

    def get_client(self, account_id: Optional[str] = None) -> Optional[BrokerClient]:
        """Authoritative broker client lookup supporting exact account_id, user_id, or broker-stripped exact aliases."""
        if not account_id or str(account_id).upper() == "ALL":
            # Prefer authenticated client
            for c in self.clients.values():
                if getattr(c, "is_authenticated", False):
                    return c
            return next(iter(self.clients.values()), None)

        if account_id in self.clients:
            return self.clients[account_id]

        req_lower = str(account_id).strip().lower()
        clean_id = req_lower.removeprefix("zerodha_").removeprefix("upstox_")
        for client in self.clients.values():
            c_acc = str(getattr(client, "account_id", "")).strip().lower()
            c_user = str(getattr(client, "user_id", "") or getattr(getattr(client, "config", None), "user_id", "") or "").strip().lower()
            c_acc_clean = c_acc.removeprefix("zerodha_").removeprefix("upstox_")
            if c_acc == req_lower or (c_user and (c_user == req_lower or c_user == clean_id)) or (clean_id and c_acc_clean == clean_id):
                return client
        return None

    def get_all_clients(self) -> List[BrokerClient]:
        return list(self.clients.values())

    def get_account_status(self) -> List[dict]:
        status_list = []
        for client in self.clients.values():
            acc_id = getattr(client, "account_id", "")
            cfg = getattr(client, "config", None) or self.configs.get(acc_id)
            user_id = getattr(cfg, "user_id", "") or getattr(client, "user_id", "") or ""
            broker = getattr(client, "broker_name", "") or getattr(cfg, "broker", "") or ""
            label = getattr(cfg, "label", "") or getattr(client, "label", "") or acc_id
            is_auth = getattr(client, "is_authenticated", False)
            alloc_weight = getattr(cfg, "allocation_weight", 1.0)
            has_pwd = bool(getattr(cfg, "password", ""))
            has_totp = bool(getattr(cfg, "totp_secret", ""))
            totp = getattr(cfg, "totp_secret", "")
            auth_err = getattr(client, "_last_auth_error", "")

            status_list.append({
                "account_id": acc_id,
                "user_id": user_id,
                "broker": broker,
                "label": label,
                "is_authenticated": bool(is_auth),
                "allocation_weight": alloc_weight,
                "has_password": has_pwd,
                "has_totp": has_totp,
                "totp_masked": "Configured (Protected)" if totp else "Not Configured",
                "auth_error": auth_err
            })
        return status_list

    _health_cache: Optional[dict] = None
    _last_health_check: float = 0.0

    async def check_session_health(self) -> dict:
        """Verifies session health for all broker accounts and returns lost session / IP mismatch alerts."""
        import time
        now = time.time()
        if self._health_cache and (now - self._last_health_check) < 6.0:
            return self._health_cache

        account_statuses = []
        lost_sessions = []
        ip_error_sessions = []
        active_count = 0

        async def _probe_client(client: BrokerClient) -> dict:
            acc_id = getattr(client, "account_id", "")
            cfg = getattr(client, "config", None) or self.configs.get(acc_id)
            is_auth = getattr(client, "is_authenticated", False)
            ip_error_msg = ""
            pub_ip = ""
            broker = getattr(client, "broker_name", "") or getattr(cfg, "broker", "") or ""

            if broker == "upstox":
                if hasattr(client, "_test_upstox_connection_sync"):
                    ok, msg = await asyncio.to_thread(client._test_upstox_connection_sync)
                    if not ok:
                        is_auth = False
                        client._is_authenticated = False
                        client._last_auth_error = msg
                        if "static ip" in msg.lower() or "udapi1221" in msg.lower():
                            ip_error_msg = msg
                            from brokers.upstox import _get_public_ip
                            pub_ip = await asyncio.to_thread(_get_public_ip)
                    else:
                        is_auth = True
                        client._is_authenticated = True
                        client._last_auth_error = ""
            elif broker == "zerodha":
                if not is_auth and getattr(cfg, "password", "") and getattr(cfg, "totp_secret", ""):
                    try:
                        reauth_ok = await client.authenticate()
                        if reauth_ok:
                            is_auth = True
                    except Exception as e:
                        logger.warning(f"Zerodha health-check auto-reauth failed for {acc_id}: {e}")

            user_id = getattr(cfg, "user_id", "") or getattr(client, "user_id", "") or ""
            label = getattr(cfg, "label", "") or getattr(client, "label", "") or acc_id
            alloc_weight = getattr(cfg, "allocation_weight", 1.0)

            return {
                "account_id": acc_id,
                "user_id": user_id,
                "broker": broker,
                "label": label,
                "is_authenticated": is_auth,
                "allocation_weight": alloc_weight,
                "ip_error": bool(ip_error_msg),
                "ip_error_msg": ip_error_msg,
                "auth_error": getattr(client, "_last_auth_error", ""),
                "public_ip": pub_ip,
                "developer_url": "https://upstox.com/developer/apps"
            }

        account_statuses = await asyncio.gather(*(_probe_client(c) for c in self.clients.values()))
        for status_entry in account_statuses:
            if status_entry["ip_error"]:
                ip_error_sessions.append(status_entry)
            if status_entry["is_authenticated"]:
                active_count += 1
            else:
                lost_sessions.append(status_entry)

        res = {
            "total_accounts": len(self.clients),
            "active_sessions": active_count,
            "lost_sessions_count": len(lost_sessions),
            "has_lost_session": len(lost_sessions) > 0,
            "has_ip_error": len(ip_error_sessions) > 0,
            "ip_error_sessions": ip_error_sessions,
            "lost_sessions": lost_sessions,
            "accounts": account_statuses
        }
        self._health_cache = res
        self._last_health_check = time.time()
        return res



    async def add_or_update_account(self, config: AccountConfig) -> bool:
        """Adds or updates an account configuration, encrypts & saves, and connects."""
        self._health_cache = None
        self._register_client(config)
        save_accounts(list(self.configs.values()))
        # Authenticate newly registered client
        client = self.clients[config.account_id]
        return await client.authenticate()

    async def reauthenticate_account(self, account_id: str) -> bool:
        """Re-authenticates a single account using its locally saved encrypted credentials."""
        self._health_cache = None
        client = self.clients.get(account_id)
        if not client:
            return False
        logger.info(f"Triggering auto-reauthentication for account {account_id} using saved encrypted vault credentials...")
        return await client.authenticate()

    async def reauthenticate_all(self) -> Dict[str, Any]:
        """Re-authenticates all registered accounts using saved encrypted vault credentials."""
        self._health_cache = None
        results = {}
        for acc_id, client in self.clients.items():
            logger.info(f"Auto-restoring broker session for {acc_id}...")
            res = await client.authenticate()
            results[acc_id] = res
        return results

    def delete_account(self, account_id: str) -> bool:
        """Deletes an account from active memory and persistent storage."""
        if account_id in self.clients:
            del self.clients[account_id]
            del self.configs[account_id]
            save_accounts(list(self.configs.values()))
            return True
        return False

    def update_allocation_weights(self, weights_map: Dict[str, float]):
        """Updates allocation weights for multiple accounts at once."""
        self.has_custom_weights = True
        for acc_id, weight in weights_map.items():
            if acc_id in self.configs:
                self.configs[acc_id].allocation_weight = float(weight)
                if acc_id in self.clients:
                    c = self.clients[acc_id]
                    if hasattr(c, "config") and c.config is not None:
                        c.config.allocation_weight = float(weight)
        save_accounts(list(self.configs.values()))

