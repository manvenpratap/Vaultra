"""Institutional Quant Analytics Engine (Tiers 1-3):
- Tier 1: PSR, DSR, MinTRL, Tail Ratio, Ulcer Index, Fractional Kelly, Risk Parity (HRP)
- Tier 2: Options Dealer Gamma Exposure (GEX), Gamma Flip, OI Walls, Max Pain, Spread EV/PoP
- Tier 3: Composable Exit Policies (Chandelier ATR, Time-Decay, Profit Ladder) & L2 Order-Flow Imbalance (OFI)
"""
from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Sequence
import numpy as np


def _norm_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def _norm_pdf(x: float) -> float:
    return math.exp(-0.5 * x * x) / math.sqrt(2.0 * math.pi)


# ── Tier 1: Backtest Overfitting Guards & Attribution ─────────────────────────

def compute_sharpe_diagnostics(
    daily_returns: Sequence[float] | np.ndarray,
    equity_series: Optional[Sequence[float] | np.ndarray] = None,
    n_trials: int = 1,
    benchmark_sr_annual: float = 0.0,
    risk_free_annual: float = 0.06,
) -> Dict[str, Any]:
    """Compute Probabilistic Sharpe (PSR), Deflated Sharpe (DSR), MinTRL, Tail Ratio, and Ulcer Index."""
    rets = np.asarray(daily_returns, dtype=float)
    rets = rets[np.isfinite(rets)]
    n = len(rets)

    if n < 5:
        return {
            "psr_pct": 0.0,
            "dsr_pct": 0.0,
            "min_trl_days": 0,
            "tail_ratio": 1.0,
            "ulcer_index": 0.0,
            "skewness": 0.0,
            "kurtosis": 3.0,
            "overfit_grade": "INSUFFICIENT_DATA",
        }

    rf_daily = risk_free_annual / 252.0
    excess = rets - rf_daily
    std = float(np.std(excess, ddof=1)) if n > 1 else 0.0
    mean = float(np.mean(excess))
    sr_daily = mean / std if std > 1e-12 else 0.0

    # Sample skewness and Pearson kurtosis
    z = (excess - mean) / std if std > 1e-12 else np.zeros_like(excess)
    skew = float(np.mean(z ** 3))
    kurt = float(np.mean(z ** 4))

    sr_bench_daily = benchmark_sr_annual / math.sqrt(252.0)

    def _psr(target_sr: float) -> float:
        denom_sq = 1.0 - skew * sr_daily + ((kurt - 1.0) / 4.0) * (sr_daily ** 2)
        denom = math.sqrt(max(denom_sq, 1e-9))
        stat = ((sr_daily - target_sr) * math.sqrt(max(n - 1, 1))) / denom
        return _norm_cdf(stat) * 100.0

    psr_pct = _psr(sr_bench_daily)

    # Expected maximum daily SR under multiple testing (Bailey & Lopez de Prado)
    trials = max(1, int(n_trials))
    if trials > 1:
        euler_gamma = 0.5772156649
        z1 = math.sqrt(2.0 * math.log(trials))
        sr_trials_std = max(std, 1e-6) * 0.25
        expected_max_sr = sr_trials_std * (
            (1.0 - euler_gamma) * z1 + euler_gamma * math.sqrt(2.0 * math.log(trials * math.e))
        )
        dsr_pct = _psr(max(sr_bench_daily, expected_max_sr))
    else:
        dsr_pct = psr_pct

    # Minimum Track Record Length (at 95% confidence, z=1.64485)
    sr_diff = sr_daily - sr_bench_daily
    if sr_diff > 1e-6:
        denom_sq = max(1.0 - skew * sr_daily + ((kurt - 1.0) / 4.0) * (sr_daily ** 2), 1e-9)
        min_trl = int(math.ceil(1.0 + denom_sq * ((1.64485 / sr_diff) ** 2)))
    else:
        min_trl = 9999

    p95 = float(np.percentile(rets, 95))
    p5 = float(np.percentile(rets, 5))
    tail_ratio = abs(p95 / p5) if abs(p5) > 1e-9 else (1.0 if abs(p95) < 1e-9 else 5.0)

    ulcer_index = 0.0
    if equity_series is not None and len(equity_series) > 1:
        eq = np.asarray(equity_series, dtype=float)
        peaks = np.maximum.accumulate(eq)
        dd_pct = np.where(peaks > 0, ((eq - peaks) / peaks) * 100.0, 0.0)
        ulcer_index = float(math.sqrt(float(np.mean(dd_pct ** 2))))

    if psr_pct >= 95.0 and dsr_pct >= 70.0:
        grade = "VERIFIED"
    elif psr_pct >= 75.0:
        grade = "CAUTION"
    else:
        grade = "OVERFIT_RISK"

    return {
        "psr_pct": round(psr_pct, 1),
        "dsr_pct": round(dsr_pct, 1),
        "min_trl_days": min(min_trl, 9999),
        "tail_ratio": round(min(tail_ratio, 10.0), 2),
        "ulcer_index": round(ulcer_index, 2),
        "skewness": round(skew, 2),
        "kurtosis": round(kurt, 2),
        "overfit_grade": grade,
    }


def compute_kelly_sizing(
    win_rate_pct: float,
    avg_win: float,
    avg_loss: float,
    capital: float,
    fraction: float = 0.5,
    max_cap_pct: float = 25.0,
) -> Dict[str, Any]:
    """Compute full and fractional Kelly allocation percentages and capital amount."""
    w = max(0.0, min(1.0, win_rate_pct / 100.0))
    loss_mag = abs(avg_loss)
    payoff_ratio = (abs(avg_win) / loss_mag) if loss_mag > 1e-9 else 1.0
    full_kelly = max(0.0, (w - ((1.0 - w) / max(payoff_ratio, 0.01))) * 100.0)
    capped_frac = min(max_cap_pct, full_kelly * max(0.1, min(1.0, fraction)))
    return {
        "full_kelly_pct": round(full_kelly, 2),
        "recommended_pct": round(capped_frac, 2),
        "fraction_used": fraction,
        "recommended_capital": round(capital * (capped_frac / 100.0), 2),
        "payoff_ratio": round(payoff_ratio, 2),
    }


def compute_hrp_weights(returns_by_asset: Dict[str, Sequence[float]]) -> Dict[str, float]:
    """Compute correlation-adjusted inverse-volatility risk parity weights."""
    labels = [k for k, v in returns_by_asset.items() if len(v) >= 5]
    if not labels:
        return {}
    if len(labels) == 1:
        return {labels[0]: 1.0}

    min_len = min(len(returns_by_asset[k]) for k in labels)
    mat = np.vstack([np.asarray(returns_by_asset[k][-min_len:], dtype=float) for k in labels])
    vols = np.std(mat, axis=1, ddof=1)
    vols = np.where(vols > 1e-9, vols, 1e-9)
    corr = np.corrcoef(mat)
    corr = np.nan_to_num(corr, nan=0.0)

    # Penalize assets with high average positive correlation to peers
    avg_corr = np.clip((np.sum(corr, axis=1) - 1.0) / max(len(labels) - 1, 1), 0.0, 0.95)
    raw_weights = (1.0 / vols) * (1.0 - 0.5 * avg_corr)
    total = float(np.sum(raw_weights))
    if total <= 0:
        eq = round(1.0 / len(labels), 4)
        return {k: eq for k in labels}
    return {k: round(float(w / total), 4) for k, w in zip(labels, raw_weights)}


# ── Tier 2: Dealer Gamma Exposure (GEX) & Multi-Leg Spread EV ─────────────────

def _bs_gamma(spot: float, strike: float, t_years: float, iv: float, r: float = 0.065) -> float:
    if spot <= 0 or strike <= 0 or t_years <= 1e-6 or iv <= 1e-6:
        return 0.0
    sqrt_t = math.sqrt(t_years)
    d1 = (math.log(spot / strike) + (r + 0.5 * iv * iv) * t_years) / (iv * sqrt_t)
    return _norm_pdf(d1) / (spot * iv * sqrt_t)


def compute_gex_profile(
    option_chain: List[Dict[str, Any]],
    spot_price: float,
    lot_size: int = 75,
    dte_days: float = 5.0,
) -> Dict[str, Any]:
    """Compute Dealer Gamma Exposure (GEX), Gamma Flip, Call/Put Walls, and Max Pain from option chain."""
    if not option_chain or spot_price <= 0:
        return {
            "spot_price": spot_price,
            "net_gex_cr": 0.0,
            "gamma_flip": None,
            "call_wall": None,
            "put_wall": None,
            "max_pain": None,
            "regime": "UNKNOWN",
            "strikes": [],
        }

    t_years = max(dte_days, 0.5) / 365.0
    strikes_out: List[Dict[str, Any]] = []
    call_wall_strike = None
    max_call_oi = -1.0
    put_wall_strike = None
    max_put_oi = -1.0
    total_net_gex = 0.0

    for row in option_chain:
        strike = float(row.get("strike") or row.get("strike_price") or 0.0)
        if strike <= 0:
            continue
        ce_oi = float(row.get("ce_oi") or row.get("call_oi") or 0.0)
        pe_oi = float(row.get("pe_oi") or row.get("put_oi") or 0.0)
        iv = float(row.get("iv") or row.get("ce_iv") or row.get("pe_iv") or 15.0)
        if iv > 1.5:
            iv = iv / 100.0
        gamma = float(row.get("gamma") or _bs_gamma(spot_price, strike, t_years, iv))

        # Dealer assumption: long calls, short puts -> +Call GEX, -Put GEX (in INR Cr per 1% spot move)
        scale = lot_size * (spot_price ** 2) * 0.01 / 1e7
        call_gex = gamma * ce_oi * scale
        put_gex = -gamma * pe_oi * scale
        net_gex = call_gex + put_gex
        total_net_gex += net_gex

        if ce_oi > max_call_oi:
            max_call_oi = ce_oi
            call_wall_strike = strike
        if pe_oi > max_put_oi:
            max_put_oi = pe_oi
            put_wall_strike = strike

        strikes_out.append({
            "strike": strike,
            "ce_oi": int(ce_oi),
            "pe_oi": int(pe_oi),
            "call_gex_cr": round(call_gex, 2),
            "put_gex_cr": round(put_gex, 2),
            "net_gex_cr": round(net_gex, 2),
        })

    strikes_out.sort(key=lambda r: r["strike"])

    # Gamma flip: strike where cumulative/local net_gex crosses zero closest to spot
    gamma_flip = None
    best_dist = float("inf")
    for i in range(1, len(strikes_out)):
        g1 = strikes_out[i - 1]["net_gex_cr"]
        g2 = strikes_out[i]["net_gex_cr"]
        if (g1 <= 0 <= g2) or (g2 <= 0 <= g1):
            s1, s2 = strikes_out[i - 1]["strike"], strikes_out[i]["strike"]
            frac = abs(g1) / (abs(g1) + abs(g2)) if (abs(g1) + abs(g2)) > 1e-9 else 0.5
            cross = s1 + frac * (s2 - s1)
            dist = abs(cross - spot_price)
            if dist < best_dist:
                best_dist = dist
                gamma_flip = round(cross, 2)

    # Max pain: strike minimizing total intrinsic payout to option buyers
    max_pain = None
    min_pain_val = float("inf")
    for cand in strikes_out:
        k = cand["strike"]
        pain = sum(
            max(0.0, k - r["strike"]) * r["ce_oi"] + max(0.0, r["strike"] - k) * r["pe_oi"]
            for r in strikes_out
        )
        if pain < min_pain_val:
            min_pain_val = pain
            max_pain = k

    regime = "POSITIVE_GAMMA_PIN" if total_net_gex >= 0 else "NEGATIVE_GAMMA_VOLATILE"
    return {
        "spot_price": round(spot_price, 2),
        "net_gex_cr": round(total_net_gex, 2),
        "gamma_flip": gamma_flip,
        "call_wall": call_wall_strike,
        "put_wall": put_wall_strike,
        "max_pain": max_pain,
        "regime": regime,
        "strikes": strikes_out,
    }


def evaluate_option_spread(
    legs: List[Dict[str, Any]],
    spot_price: float,
    iv: float = 0.15,
    dte_days: float = 7.0,
    lot_size: int = 75,
    brokerage_total: float = 45.0,
) -> Dict[str, Any]:
    """Evaluate Probability of Profit (PoP), Expected Value (EV), and Max Profit/Loss for an option spread."""
    if not legs or spot_price <= 0:
        return {"pop_pct": 0.0, "expected_value": 0.0, "max_profit": 0.0, "max_loss": 0.0}

    iv_dec = iv / 100.0 if iv > 1.5 else iv
    t_years = max(dte_days, 0.25) / 365.0
    sigma_t = max(iv_dec * math.sqrt(t_years), 1e-4)
    mu = -0.5 * sigma_t * sigma_t

    # Gauss-Hermite-style uniform Z grid [-4, 4]
    zs = np.linspace(-4.0, 4.0, 401)
    dz = float(zs[1] - zs[0])
    weights = np.array([_norm_pdf(float(z)) * dz for z in zs])
    weights = weights / float(np.sum(weights))
    term_spots = spot_price * np.exp(mu + sigma_t * zs)

    payoffs = np.zeros_like(term_spots)
    for leg in legs:
        opt_type = str(leg.get("option_type") or leg.get("type") or "CE").upper()
        side = str(leg.get("side") or "BUY").upper()
        strike = float(leg.get("strike") or 0.0)
        prem = float(leg.get("premium") or 0.0)
        lots = int(leg.get("lots") or 1)
        mult = lots * lot_size * (1 if side == "BUY" else -1)

        if opt_type in ("CE", "CALL"):
            intrinsic = np.maximum(0.0, term_spots - strike)
        else:
            intrinsic = np.maximum(0.0, strike - term_spots)
        payoffs += mult * (intrinsic - prem)

    net_payoffs = payoffs - brokerage_total
    pop_pct = float(np.sum(weights[net_payoffs > 0])) * 100.0
    expected_value = float(np.sum(weights * net_payoffs))
    return {
        "pop_pct": round(pop_pct, 1),
        "expected_value": round(expected_value, 2),
        "max_profit": round(float(np.max(net_payoffs)), 2),
        "max_loss": round(float(np.min(net_payoffs)), 2),
    }


# ── Tier 3: Composable Exits & Order-Flow Microstructure ──────────────────────

def evaluate_composable_exits(
    side: str,
    entry_price: float,
    current_price: float,
    high_water_mark: float,
    low_water_mark: float,
    bars_held: int,
    atr14: float,
    qty: int,
    atr_mult: float = 2.5,
    max_bars_stale: int = 10,
    profit_r1_mult: float = 1.5,
    profit_r2_mult: float = 3.0,
) -> Dict[str, Any]:
    """Evaluate Chandelier ATR stop, time-decay stale exit, and partial profit ladder."""
    is_long = side.upper() == "BUY"
    risk_unit = max(atr14 * atr_mult, entry_price * 0.01)
    r_multiple = ((current_price - entry_price) if is_long else (entry_price - current_price)) / risk_unit

    chandelier_stop = (
        round(high_water_mark - atr_mult * atr14, 2)
        if is_long
        else round(low_water_mark + atr_mult * atr14, 2)
    )

    triggered_policies: List[str] = []
    exit_qty = 0

    if (is_long and current_price <= chandelier_stop) or (not is_long and current_price >= chandelier_stop):
        triggered_policies.append("ATR_CHANDELIER_STOP")
        exit_qty = qty
    elif bars_held >= max_bars_stale and r_multiple < 0.25:
        triggered_policies.append("TIME_DECAY_STALE_EXIT")
        exit_qty = qty
    elif r_multiple >= profit_r2_mult:
        triggered_policies.append("PROFIT_LADDER_R2")
        exit_qty = qty
    elif r_multiple >= profit_r1_mult and qty >= 2:
        triggered_policies.append("PROFIT_LADDER_R1_PARTIAL")
        exit_qty = max(1, qty // 2)

    return {
        "action": "EXIT" if exit_qty > 0 else "HOLD",
        "exit_qty": exit_qty,
        "chandelier_stop": chandelier_stop,
        "r_multiple": round(r_multiple, 2),
        "triggered_policies": triggered_policies,
    }


def compute_orderflow_imbalance(
    bids: List[Dict[str, Any]],
    asks: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Compute Order-Flow Imbalance (OFI), Book Pressure Ratio, and Microprice from L2 depth."""
    bid_qty = sum(float(b.get("quantity") or b.get("qty") or 0) for b in bids[:5])
    ask_qty = sum(float(a.get("quantity") or a.get("qty") or 0) for a in asks[:5])
    total = bid_qty + ask_qty

    ofi = (bid_qty - ask_qty) / total if total > 0 else 0.0
    pressure_ratio = (bid_qty / ask_qty) if ask_qty > 0 else (2.0 if bid_qty > 0 else 1.0)

    best_bid = float(bids[0].get("price") or 0) if bids else 0.0
    best_ask = float(asks[0].get("price") or 0) if asks else 0.0
    b1_qty = float(bids[0].get("quantity") or bids[0].get("qty") or 0) if bids else 0.0
    a1_qty = float(asks[0].get("quantity") or asks[0].get("qty") or 0) if asks else 0.0
    microprice = (
        ((best_bid * a1_qty + best_ask * b1_qty) / (b1_qty + a1_qty))
        if (b1_qty + a1_qty) > 0 and best_bid > 0 and best_ask > 0
        else ((best_bid + best_ask) / 2.0 if best_bid > 0 and best_ask > 0 else 0.0)
    )

    bias = "BULLISH_IMBALANCE" if ofi >= 0.2 else ("BEARISH_IMBALANCE" if ofi <= -0.2 else "BALANCED")
    return {
        "ofi": round(ofi, 3),
        "bid_qty_top5": int(bid_qty),
        "ask_qty_top5": int(ask_qty),
        "pressure_ratio": round(pressure_ratio, 2),
        "microprice": round(microprice, 2),
        "bias": bias,
    }


def bs_option_metrics(
    spot: float,
    strike: float,
    t_years: float,
    iv_pct: float,
    option_type: str,
    r: float = 0.065,
) -> Dict[str, float]:
    """Compute Black-Scholes fair price and Greeks (Delta, Gamma, daily Theta, 1% Vega)."""
    opt = option_type.upper()
    if opt == "FUT":
        return {"price": spot, "delta": 1.0, "gamma": 0.0, "theta": 0.0, "vega": 0.0}

    if spot <= 0 or strike <= 0:
        return {"price": 0.0, "delta": 0.0, "gamma": 0.0, "theta": 0.0, "vega": 0.0}

    intrinsic = max(0.0, spot - strike) if opt == "CE" else max(0.0, strike - spot)
    sigma = max(0.01, (iv_pct if iv_pct > 0 else 15.0) / 100.0)
    if t_years <= 1e-6:
        delta = (1.0 if spot > strike else 0.0) if opt == "CE" else (-1.0 if spot < strike else 0.0)
        return {"price": round(intrinsic, 2), "delta": delta, "gamma": 0.0, "theta": 0.0, "vega": 0.0}

    sqrt_t = math.sqrt(t_years)
    d1 = (math.log(spot / strike) + (r + 0.5 * sigma * sigma) * t_years) / (sigma * sqrt_t)
    d2 = d1 - sigma * sqrt_t
    disc = math.exp(-r * t_years)
    pdf_d1 = _norm_pdf(d1)

    if opt == "CE":
        price = spot * _norm_cdf(d1) - strike * disc * _norm_cdf(d2)
        delta = _norm_cdf(d1)
        theta_annual = -(spot * pdf_d1 * sigma) / (2.0 * sqrt_t) - r * strike * disc * _norm_cdf(d2)
    else:
        price = strike * disc * _norm_cdf(-d2) - spot * _norm_cdf(-d1)
        delta = _norm_cdf(d1) - 1.0
        theta_annual = -(spot * pdf_d1 * sigma) / (2.0 * sqrt_t) + r * strike * disc * _norm_cdf(-d2)

    gamma = pdf_d1 / (spot * sigma * sqrt_t)
    vega_1pct = (spot * pdf_d1 * sqrt_t) / 100.0
    theta_daily = theta_annual / 365.0

    return {
        "price": round(max(0.0, price), 2),
        "delta": round(delta, 4),
        "gamma": round(gamma, 6),
        "theta": round(theta_daily, 2),
        "vega": round(vega_1pct, 2),
    }


def analyze_derivatives_strategy(
    spot_price: float,
    lot_size: int,
    dte_days: float,
    legs: Sequence[Dict[str, Any]],
    target_dte_days: float | None = None,
    iv_shift_pct: float = 0.0,
    target_spot: float | None = None,
) -> Dict[str, Any]:
    """Compute expiry & T+N payoff curves, breakevens, POP, 1SD/2SD bands, and portfolio Greeks."""
    active_legs = [leg for leg in legs if leg.get("active", True) and int(leg.get("lots") or 0) > 0]
    if spot_price <= 0 or not active_legs:
        return {
            "status": "empty",
            "payoff_curve": [],
            "pnl_matrix": [],
            "summary": {
                "net_credit_debit": 0.0,
                "max_profit": 0.0,
                "max_loss": 0.0,
                "risk_reward": "—",
                "breakevens": [],
                "pop_pct": 0.0,
                "sd1_range": [0.0, 0.0],
                "sd2_range": [0.0, 0.0],
            },
            "greeks": {"delta": 0.0, "gamma": 0.0, "theta": 0.0, "vega": 0.0},
            "target_summary": {"spot": spot_price, "expiry_pnl": 0.0, "target_pnl": 0.0, "delta": 0.0, "gamma": 0.0, "theta": 0.0, "vega": 0.0},
        }

    eff_lot = max(1, int(lot_size or 1))
    dte_now = max(0.05, float(dte_days))
    dte_tgt = dte_now if target_dte_days is None else max(0.0, min(dte_now, float(target_dte_days)))
    t_now = dte_now / 365.0
    t_tgt = dte_tgt / 365.0
    tgt_spot = float(target_spot) if (target_spot and target_spot > 0) else spot_price

    # Weighted / average IV for SD bands & POP
    ivs = [float(leg.get("iv") or 0.0) for leg in active_legs if float(leg.get("iv") or 0.0) > 0]
    base_iv = max(5.0, (sum(ivs) / len(ivs) if ivs else 15.0) + float(iv_shift_pct))
    sigma_t = (base_iv / 100.0) * math.sqrt(t_now)
    sd1_move = spot_price * sigma_t
    sd1_range = [round(spot_price - sd1_move, 2), round(spot_price + sd1_move, 2)]
    sd2_range = [round(max(0.0, spot_price - 2.0 * sd1_move), 2), round(spot_price + 2.0 * sd1_move, 2)]

    def _eval_at_spot(s: float, eval_t: float) -> Dict[str, float]:
        exp_pnl = 0.0
        tgt_pnl = 0.0
        net_delta = 0.0
        net_gamma = 0.0
        net_theta = 0.0
        net_vega = 0.0
        for leg in active_legs:
            side = str(leg.get("side") or "BUY").upper()
            sign = 1.0 if side == "BUY" else -1.0
            opt = str(leg.get("option_type") or "CE").upper()
            strike = float(leg.get("strike") or spot_price)
            lots = max(1, int(leg.get("lots") or 1))
            qty = lots * eff_lot
            entry = float(leg.get("entry_price") or 0.0)
            leg_iv = max(1.0, (float(leg.get("iv") or 0.0) or base_iv) + float(iv_shift_pct))

            if opt == "FUT":
                intrinsic = s
            elif opt == "CE":
                intrinsic = max(0.0, s - strike)
            else:
                intrinsic = max(0.0, strike - s)

            exp_pnl += sign * (intrinsic - entry) * qty
            m_tgt = bs_option_metrics(s, strike, eval_t, leg_iv, opt)
            tgt_pnl += sign * (m_tgt["price"] - entry) * qty
            net_delta += sign * m_tgt["delta"] * qty
            net_gamma += sign * m_tgt["gamma"] * qty
            net_theta += sign * m_tgt["theta"] * qty
            net_vega += sign * m_tgt["vega"] * qty

        return {
            "expiry_pnl": round(exp_pnl, 2),
            "target_pnl": round(tgt_pnl, 2),
            "delta": round(net_delta, 2),
            "gamma": round(net_gamma, 4),
            "theta": round(net_theta, 2),
            "vega": round(net_vega, 2),
        }

    # Build adaptive grid centered around strikes & 2SD range (avoiding overly narrow tents)
    span_half = max(spot_price * 0.045, 2.2 * sd1_move)
    min_s = spot_price - span_half
    max_s = spot_price + span_half
    strikes = [float(leg.get("strike") or spot_price) for leg in active_legs if str(leg.get("option_type") or "").upper() != "FUT"]
    if strikes:
        strike_pad = max(spot_price * 0.02, (max(strikes) - min(strikes)) * 0.45)
        min_s = min(min_s, min(strikes) - strike_pad)
        max_s = max(max_s, max(strikes) + strike_pad)
    min_s = max(1.0, min_s)

    steps = 120
    grid = {round(min_s + (max_s - min_s) * i / steps, 2) for i in range(steps + 1)}
    grid.add(round(spot_price, 2))
    for st in strikes:
        if st > 0:
            grid.add(round(st, 2))
    sorted_spots = sorted(grid)

    payoff_curve = []
    for s in sorted_spots:
        ev = _eval_at_spot(s, t_tgt)
        payoff_curve.append({
            "spot": s,
            "pct_move": round(((s - spot_price) / spot_price) * 100.0, 2),
            "expiry_pnl": ev["expiry_pnl"],
            "target_pnl": ev["target_pnl"],
            "net_delta": ev["delta"],
        })

    # Net credit (+) / debit (-)
    net_cash = 0.0
    for leg in active_legs:
        sign = 1.0 if str(leg.get("side") or "BUY").upper() == "SELL" else -1.0
        qty = max(1, int(leg.get("lots") or 1)) * eff_lot
        if str(leg.get("option_type") or "CE").upper() != "FUT":
            net_cash += sign * float(leg.get("entry_price") or 0.0) * qty

    # Breakevens (zero crossings on expiry_pnl)
    breakevens: List[Dict[str, float]] = []
    for i in range(len(payoff_curve) - 1):
        p1, p2 = payoff_curve[i], payoff_curve[i + 1]
        y1, y2 = p1["expiry_pnl"], p2["expiry_pnl"]
        if (y1 < 0 <= y2) or (y1 > 0 >= y2):
            frac = abs(y1) / max(1e-9, abs(y1 - y2))
            be = round(p1["spot"] + frac * (p2["spot"] - p1["spot"]), 2)
            breakevens.append({
                "spot": be,
                "pct_from_spot": round(((be - spot_price) / spot_price) * 100.0, 2),
            })

    # Unlimited tail check at very far bounds (0.01*spot and 3.0*spot)
    far_low = _eval_at_spot(max(1.0, spot_price * 0.1), 0.0)["expiry_pnl"]
    far_high = _eval_at_spot(spot_price * 2.5, 0.0)["expiry_pnl"]
    left_slope = _eval_at_spot(min_s, 0.0)["expiry_pnl"] - far_low  # positive if P&L grows as spot drops
    right_slope = far_high - _eval_at_spot(max_s, 0.0)["expiry_pnl"]

    exp_vals = [pt["expiry_pnl"] for pt in payoff_curve]
    max_profit_num = max(exp_vals)
    min_loss_num = min(exp_vals)

    unlimited_profit = right_slope > 100.0 or left_slope < -100.0
    unlimited_loss = right_slope < -100.0 or left_slope > 100.0

    max_profit: Any = "Unlimited" if unlimited_profit else round(max_profit_num, 2)
    max_loss: Any = "Unlimited" if unlimited_loss else round(min_loss_num, 2)

    if isinstance(max_profit, (int, float)) and isinstance(max_loss, (int, float)) and max_loss < 0:
        rr = f"1 : {round(abs(max_profit / max_loss), 2)}" if max_profit > 0 else "0"
    else:
        rr = "Unlimited" if max_profit == "Unlimited" and isinstance(max_loss, (int, float)) else "—"

    # Log-normal Probability of Profit (POP) over profitable intervals
    pop = 0.0
    sigma_ann = base_iv / 100.0
    if sigma_t > 1e-6:
        r_rate = 0.065
        for i in range(len(payoff_curve) - 1):
            s1, s2 = payoff_curve[i]["spot"], payoff_curve[i + 1]["spot"]
            mid_pnl = 0.5 * (payoff_curve[i]["expiry_pnl"] + payoff_curve[i + 1]["expiry_pnl"])
            if mid_pnl > 0 and s1 > 0 and s2 > s1:
                d2_1 = (math.log(s1 / spot_price) - (r_rate - 0.5 * sigma_ann * sigma_ann) * t_now) / sigma_t
                d2_2 = (math.log(s2 / spot_price) - (r_rate - 0.5 * sigma_ann * sigma_ann) * t_now) / sigma_t
                pop += max(0.0, _norm_cdf(d2_2) - _norm_cdf(d2_1))
        # Add tail probability if profitable beyond boundaries
        if payoff_curve[-1]["expiry_pnl"] > 0:
            d2_hi = (math.log(payoff_curve[-1]["spot"] / spot_price) - (r_rate - 0.5 * sigma_ann * sigma_ann) * t_now) / sigma_t
            pop += max(0.0, 1.0 - _norm_cdf(d2_hi))
        if payoff_curve[0]["expiry_pnl"] > 0 and payoff_curve[0]["spot"] > 0:
            d2_lo = (math.log(payoff_curve[0]["spot"] / spot_price) - (r_rate - 0.5 * sigma_ann * sigma_ann) * t_now) / sigma_t
            pop += max(0.0, _norm_cdf(d2_lo))

    now_eval = _eval_at_spot(spot_price, t_now)
    tgt_eval = _eval_at_spot(tgt_spot, t_tgt)

    pnl_matrix = []
    for pct in [-10, -5, -3, -1, 0, 1, 3, 5, 10]:
        s_pt = round(spot_price * (1.0 + pct / 100.0), 2)
        ev = _eval_at_spot(s_pt, t_tgt)
        pnl_matrix.append({
            "pct": pct,
            "spot": s_pt,
            "expiry_pnl": ev["expiry_pnl"],
            "target_pnl": ev["target_pnl"],
        })

    return {
        "status": "success",
        "payoff_curve": payoff_curve,
        "pnl_matrix": pnl_matrix,
        "summary": {
            "net_credit_debit": round(net_cash, 2),
            "max_profit": max_profit,
            "max_loss": max_loss,
            "risk_reward": rr,
            "breakevens": breakevens,
            "pop_pct": round(min(99.9, max(0.0, pop * 100.0)), 1),
            "sd1_range": sd1_range,
            "sd2_range": sd2_range,
        },
        "greeks": {
            "delta": now_eval["delta"],
            "gamma": now_eval["gamma"],
            "theta": now_eval["theta"],
            "vega": now_eval["vega"],
        },
        "target_summary": {
            "spot": tgt_spot,
            "expiry_pnl": tgt_eval["expiry_pnl"],
            "target_pnl": tgt_eval["target_pnl"],
            "delta": tgt_eval["delta"],
            "gamma": tgt_eval["gamma"],
            "theta": tgt_eval["theta"],
            "vega": tgt_eval["vega"],
        },
    }
