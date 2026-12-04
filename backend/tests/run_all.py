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
]

def main():
    py_exec = sys.executable
    root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
    print("\n=======================================================")
    print("RUNNING MULTITRADER CONSOLIDATED TEST SUITES")
    print("=======================================================\n")

    passed = 0
    failed = 0
    for name, rel_path in SUITES:
        full_path = os.path.join(root_dir, rel_path)
        print(f"Running: {name} ({rel_path})...")
        res = subprocess.run([py_exec, full_path], cwd=root_dir)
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
