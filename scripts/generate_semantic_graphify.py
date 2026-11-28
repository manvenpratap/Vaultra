#!/usr/bin/env python3
"""Script to apply human-readable semantic module titles to Graphify communities across REPORT, JSON, and HTML visualizers."""

import json
import re
import os

COMMUNITY_NAMES = {
    0: "Frontend UI Components & Workspace Controls",
    1: "REST API Endpoints & Request Validation Contracts",
    2: "Market Charts, Level-2 Depth & Analytics Components",
    3: "Market Data Engine, Realtime Quotes & yfinance Fetcher",
    4: "Token Manager & Vault Credential Operations",
    5: "Navigation Shell & Main App Views",
    6: "Base Broker Interface & Core Data Models",
    7: "Documentation, Quickstart & Environment Configs",
    8: "WebSocket Tick Proxy & Trailing Stop Engine",
    9: "Zerodha Kite Web Auth & Programmatic Session Client",
    10: "Upstox Broker Client Integration",
    11: "Native TOTP RFC-6238 Generator & Configuration",
    12: "Zerodha Client, Order & Position Models",
    13: "Portfolio Manager & Multi-Broker Orchestrator",
    14: "Parallel Multi-Account Dispatcher",
    15: "Market Hours & Polling Control State Machine",
    16: "Upstox Headless OAuth 2.0 Auth Manager",
    17: "Workstation Main Controller & Order Execution Engine",
    18: "AI Analytical Pipeline & Signal Generation",
    19: "UI Layout & Styling Tokens",
    20: "API Utility & Helper Functions",
    21: "Historical Data Service & NSE Symbol Cleaner",
    22: "System Diagnostics & Error Handling",
    23: "Model Context Protocol (MCP) Read-Only Assistant",
    24: "Order Book & Depth Models",
    25: "Account Margin & Collateral Calculators",
    26: "Risk Engine & Drawdown Circuit Breaker",
    27: "Watchlist Persistence & Auto-Sync Engine",
    28: "Mutual Funds Folio Analytics Engine",
    29: "Trade Audit Trail & Execution Logging",
    30: "Backend Build Automation Script",
    31: "FastAPI Application Setup & Lifespan Hooks",
    32: "Terminal Ticker Tape Streamer"
}

REPORT_PATH = "graphify-out/GRAPH_REPORT.md"
GRAPH_JSON_PATH = "graphify-out/graph.json"
GRAPH_HTML_PATH = "graphify-out/graph.html"

def update_report():
    if not os.path.exists(REPORT_PATH):
        print(f"File {REPORT_PATH} not found.")
        return

    with open(REPORT_PATH, "r", encoding="utf-8") as f:
        content = f.read()

    # Replace headings like '### Community 0 - "Community 0"'
    for cid, cname in COMMUNITY_NAMES.items():
        old_heading = f'### Community {cid} - "Community {cid}"'
        new_heading = f'### Community {cid} - "{cname}"'
        content = content.replace(old_heading, new_heading)

        # Replace navigation list items like '[[_COMMUNITY_Community 0|Community 0]]'
        nav_old = f'[[_COMMUNITY_Community {cid}|Community {cid}]]'
        nav_new = f'[[_COMMUNITY_Community {cid}|{cname} (Community {cid})]]'
        content = content.replace(nav_old, nav_new)

    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        f.write(content)
    print(f"Updated {REPORT_PATH} with semantic community titles.")

def update_graph_json():
    if not os.path.exists(GRAPH_JSON_PATH):
        print(f"File {GRAPH_JSON_PATH} not found.")
        return

    with open(GRAPH_JSON_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    # Attach community_name property to every node
    for node in data.get("nodes", []):
        cid = node.get("community")
        if cid in COMMUNITY_NAMES:
            node["community_name"] = COMMUNITY_NAMES[cid]

    with open(GRAPH_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    print(f"Updated {GRAPH_JSON_PATH} with community_name attributes.")

def update_graph_html():
    if not os.path.exists(GRAPH_HTML_PATH):
        print(f"File {GRAPH_HTML_PATH} not found.")
        return

    with open(GRAPH_HTML_PATH, "r", encoding="utf-8") as f:
        content = f.read()

    # Update RAW_NODES community_name strings and LEGEND labels in graph.html
    for cid, cname in COMMUNITY_NAMES.items():
        # Replace RAW_NODES community_name
        content = content.replace(f'"community_name": "Community {cid}"', f'"community_name": "{cname}"')
        
        # Replace LEGEND labels
        content = content.replace(f'"label": "Community {cid}"', f'"label": "{cname}"')
        content = content.replace(f'label: "Community {cid}"', f'label: "{cname}"')

    with open(GRAPH_HTML_PATH, "w", encoding="utf-8") as f:
        f.write(content)
    print(f"Updated {GRAPH_HTML_PATH} with semantic community titles.")

if __name__ == "__main__":
    update_report()
    update_graph_json()
    update_graph_html()
