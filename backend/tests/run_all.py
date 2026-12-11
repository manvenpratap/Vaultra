"""
Consolidated MultiTrader Test Suite Runner
Executes all domain test suites and reports aggregate exit status.
"""
import sys
import os
import subprocess

SUITES = [
    ("Kite Advanced Suite (8 Phases)", "backend/tests/test_kite_advanced_suite.py"),
    ("Institutional Backtesting Engine", "backend/tests/test_backtest_institutional_engine.py"),
    ("Hamilton Order Distribution", "backend/tests/test_order_split_hamilton.py"),
    ("Holdings Rebalancing & Drift", "backend/tests/test_holdings_allocation_rebalance.py"),
    ("Investor Profiles & Margins", "backend/tests/test_profile_and_margins.py"),
    ("Zerodha Auto-Reauthentication", "backend/tests/test_zerodha_autoreauth.py"),
    ("Smart Money Concepts & Order Block Engine", "backend/tests/test_smc_engine.py"),
    ("Institutional Options & Flow Suite", "backend/tests/test_options_suite.py"),
    ("Market Mood & Sector Scope Suite", "backend/tests/test_market_mood_sector.py"),
    ("Algo Scheduler Suite", "backend/tests/test_algo_scheduler.py"),
    ("Nifty Regime & Institutional Flow Suite", "backend/tests/test_nifty_regime.py"),
    ("Minervini VCP & Stockbee Momentum Alpha Suite", "backend/tests/test_alpha_screeners.py"),
    ("Family Risk Sentinel & Exposure Coach Suite", "backend/tests/test_risk_sentinel.py"),
    ("Dalal Street Sector Rotation & Market Breadth Suite", "backend/tests/test_sector_rotation_breadth.py"),
    ("Statistical Pairs & Climax Exhaustion Suite", "backend/tests/test_pair_trading_exhaustion.py"),
    ("2026 Dalal Street Trading Costs & Event Calendar", "backend/tests/test_charges_events_2026.py"),
    ("Quant Strategies, Robustness, Timezones & Strategy Brain", "backend/tests/test_quant_features_and_brain.py"),
    ("Market-Lab 4-Pillar Integration Suite", "backend/tests/test_market_lab_integration.py"),
    ("Tier 1-3 Quant Analytics Suite", "backend/tests/test_quant_analytics.py"),
    ("Awesome-Quant Institutional Upgrades Suite", "backend/tests/test_awesome_quant_upgrades.py"),
    ("Algo Guardrails Suite", "backend/tests/test_algo_guardrails.py"),
    ("Index Order Rejection Suite", "backend/tests/test_index_order_rejection.py"),
    ("Markov Regime HMM Suite", "backend/tests/test_markov_regime.py"),
    ("State Persistence Suite", "backend/tests/test_state_persistence.py"),
    ("Upstox Orders Suite", "backend/tests/test_upstox_orders.py"),
    ("Zero Synthetic Data Invariants Suite", "backend/tests/test_zero_synthetic_invariants.py"),
    ("Security Hardening Suite", "backend/tests/test_security_hardening.py"),
]

def main():
    py_exec = sys.executable
    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
    backend_dir = os.path.join(root_dir, "backend")
    sub_env = os.environ.copy()
    sub_env.setdefault("DEV_MODE", "True")
    existing_pp = sub_env.get("PYTHONPATH", "")
    sub_env["PYTHONPATH"] = f"{backend_dir}{os.pathsep}{existing_pp}" if existing_pp else backend_dir

    print("\n=======================================================")
    print("RUNNING MULTITRADER CONSOLIDATED TEST SUITES")
    print("=======================================================\n")

    passed = 0
    failed = 0
    for name, rel_path in SUITES:
        full_path = os.path.join(root_dir, rel_path)
        print(f"Running: {name} ({rel_path})...")
        # Suites with `if __name__ == "__main__":` execute directly; pure pytest suites run via pytest
        text = open(full_path, encoding="utf-8").read()
        if "__main__" in text:
            res = subprocess.run([py_exec, full_path], cwd=root_dir, env=sub_env)
        else:
            res = subprocess.run([py_exec, "-m", "pytest", full_path, "-q"], cwd=root_dir, env=sub_env)
        if res.returncode == 0:
            print(f"  PASS: {name}\n")
            passed += 1
        else:
            print(f"  FAIL: {name} (exit code {res.returncode})\n")
            failed += 1

    print("=======================================================")
    print(f"TEST RUN SUMMARY: {passed} PASSED, {failed} FAILED across {len(SUITES)} suites")
    print("=======================================================\n")
    sys.exit(0 if failed == 0 else 1)

if __name__ == "__main__":
    main()
