"""
test_algo_scheduler.py - Unit tests for 12-Algo Portfolio Scheduler & Pre-flight Apportionment.
"""
import pytest
from orchestrator.algo_scheduler import AlgoScheduler, apportion_lots


def test_hamilton_apportionment():
    accounts = [
        {"account_id": "acc_1", "user_id": "LV5439", "broker": "zerodha", "label": "Manv", "weight": 0.75},
        {"account_id": "acc_2", "user_id": "EOF450", "broker": "zerodha", "label": "Nitu", "weight": 0.08},
        {"account_id": "acc_3", "user_id": "XP0909", "broker": "zerodha", "label": "DPS", "weight": 0.14},
        {"account_id": "acc_4", "user_id": "RNC766", "broker": "zerodha", "label": "Minu", "weight": 0.03},
    ]

    # Test case 1: 4 lots
    res_4 = apportion_lots(4, accounts)
    total_4 = sum(a["lots"] for a in res_4)
    assert total_4 == 4
    # Manv (75%) gets 3, DPS (14%) gets 1
    assert res_4[0]["lots"] == 3
    assert res_4[2]["lots"] == 1

    # Test case 2: 1 lot
    res_1 = apportion_lots(1, accounts)
    assert sum(a["lots"] for a in res_1) == 1
    assert res_1[0]["lots"] == 1

    # Test case 3: 108 lots
    res_108 = apportion_lots(108, accounts)
    assert sum(a["lots"] for a in res_108) == 108


def test_scheduler_countdown():
    sched = AlgoScheduler()
    cd = sched.compute_countdown_seconds()
    assert "current_time_ist" in cd
    assert "status_text" in cd
    assert cd["entry_time"] == "09:20 IST"
    assert cd["exit_time"] == "15:15 IST"


@pytest.mark.asyncio
async def test_scheduler_lifecycle():
    sched = AlgoScheduler()
    
    # 1. Arm in Paper mode
    accounts = [
        {"account_id": "acc_1", "user_id": "LV5439", "broker": "zerodha", "label": "Manv", "weight": 0.75},
        {"account_id": "acc_2", "user_id": "EOF450", "broker": "zerodha", "label": "Nitu", "weight": 0.25},
    ]
    strats = [
        {"code": "IA-1", "name": "Mon Alpha", "index": "NIFTY", "day": "Monday", "lots": 4},
        {"code": "IA-6", "name": "Mon Hedge", "index": "NIFTY", "day": "Monday", "lots": 2},
    ]
    
    dep = await sched.arm_deployment(
        capital=500000,
        style="Balanced",
        slippage="0%",
        execution_mode="PAPER",
        broker_target="ALL_VAULTS",
        family_allocations=accounts,
        strategy_allocations=strats
    )
    
    assert dep["status"] == "ARMED"
    assert dep["execution_mode"] == "PAPER"
    assert sched.deployment is not None
    
    status = sched.get_status()
    assert status["is_armed"] is True
    assert len(status["telemetry_log"]) >= 1
    
    # 2. Execute trigger
    trig_res = await sched.execute_trigger(force=True)
    assert trig_res["status"] == "EXECUTED"
    assert trig_res["execution_mode"] == "PAPER"
    assert len(trig_res["orders"]) > 0
    for order in trig_res["orders"]:
        assert order["status"] == "FILLED"
        assert order["lots"] > 0
        
    # 3. Disarm
    cancel_res = sched.cancel_deployment()
    assert cancel_res["status"] == "DISARMED"
    assert sched.deployment is None
    sched.stop_background_monitor()
