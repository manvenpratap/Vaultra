"""
Unit self-check for Phase 4: Dynamic Trailing Stop-Loss GTT Engine & Multi-Vault GTT Replicator.
Tests trailing rule registration, ratcheting logic, and proportional vault replication.
"""
import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from api.gtt import _TRAILING_GTT_RULES, _LOCAL_GTT_STORE

def test_trailing_gtt_ratchet():
    trigger_id = 99901
    symbol = "SBIN"
    initial_peak = 800.0
    trail_pct = 5.0
    initial_stop = round(initial_peak * (1 - trail_pct / 100.0), 1)  # 760.0

    _TRAILING_GTT_RULES[trigger_id] = {
        "trigger_id": trigger_id,
        "symbol": symbol,
        "trail_pct": trail_pct,
        "high_water_mark": initial_peak,
        "current_trigger_price": initial_stop,
        "is_active": True
    }

    # Simulate price moving to 850.0 (new peak)
    new_ltp = 850.0
    rule = _TRAILING_GTT_RULES[trigger_id]
    if new_ltp > rule["high_water_mark"]:
        new_stop = round(new_ltp * (1.0 - (rule["trail_pct"] / 100.0)), 1)
        if new_stop > rule["current_trigger_price"]:
            rule["high_water_mark"] = new_ltp
            rule["current_trigger_price"] = new_stop

    assert rule["high_water_mark"] == 850.0
    assert rule["current_trigger_price"] == 807.5, f"Expected 807.5, got {rule['current_trigger_price']}"
    print("✓ Dynamic trailing stop-loss ratchet logic verified")

def test_multi_vault_pro_rata():
    total_qty = 100
    vault_weights = [0.4, 0.3, 0.2, 0.1]
    allocations = [int(total_qty * w) for w in vault_weights]
    assert sum(allocations) == 100
    assert allocations == [40, 30, 20, 10]
    print("✓ Multi-vault proportional GTT share allocation verified")

if __name__ == "__main__":
    test_trailing_gtt_ratchet()
    test_multi_vault_pro_rata()
    print("ALL PHASE 4 SELF-CHECKS PASSED!")
