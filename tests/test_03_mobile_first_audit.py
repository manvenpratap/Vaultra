"""
test_03_mobile_first_audit.py — Comprehensive Mobile-First Design Audit & Regression Suite.

Covers EVERY concrete screen discovered in frontend/src/App.tsx (~83 routes) across responsive
mobile/touch viewports and Dusk + Daylight themes, evaluated strictly in the precedence order:
  1. [P1] mobile-design              (touch targets >=44px/36px, AABB touch overlaps, thumb zone, offline readiness)
  2. [P2] mobile-native              (meta viewport-fit=cover, 100dvh, tap highlight, >=16px input zoom guard,
                                      touch-action, user-select, overscroll-behavior, safe areas, 0 overflow)
  3. [P3] vercel-react-native-skills (DOM & unwindowed list budget, broken media/SVGs, falsy text leaks)
  4. [P4] ui-skills                  (constraint discipline: zero dead controls/buttons without affordance)
  5. [P5] ui-ux-pro-max              (WCAG AA text contrast, icon button aria/title, img alt, no emoji nav icons)
  6. [P6] high-end-visual-design     (mobile single-col card collapse, no rotated overlays, GPU blur hygiene)

Local reports & failure captures are stored under `tests/screenshots/mobile_audit/`.
"""

from __future__ import annotations

import json
import os
import re
import unittest
import urllib.request
from pathlib import Path
from typing import Any

from tests.helpers import assert_no_critical_errors

ROOT_DIR = Path(__file__).resolve().parent.parent
APP_TSX = ROOT_DIR / "frontend" / "src" / "App.tsx"
INDEX_HTML = ROOT_DIR / "frontend" / "index.html"
TOKENS_CSS = ROOT_DIR / "frontend" / "src" / "tokens.css"
INDEX_CSS = ROOT_DIR / "frontend" / "src" / "index.css"
AUDIT_DIR = ROOT_DIR / "tests" / "screenshots" / "mobile_audit"
BASE_URL = os.environ.get("MULTITRADER_URL", "http://localhost:5173")

IPHONE_UA = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) "
    "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
)

HUB_REPRESENTATIVE_ROUTES = [
    "/",
    "/portfolio/holdings",
    "/mf/factors",
    "/mf/profiles",
    "/portfolio/auctions",
    "/trading",
    "/vaults/risk",
    "/vaults/accounting/schedule112a",
    "/lab/signals",
    "/lab/news",
    "/lab/backtest",
    "/lab/algos",
]


def _lock_theme_prefs(context: Any, theme: str) -> None:
    """Prevent backend SQLite preference hydration from overwriting the test theme mid-run."""
    def _handle(route: Any) -> None:
        if "theme" in route.request.url or "preferences" in route.request.url:
            route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps({"vaultra_theme": theme}),
            )
        else:
            route.continue_()

    context.route("**/api/preferences/**", _handle)


def discover_app_routes() -> list[str]:
    """Parse every non-redirect static concrete <Route> declared inside frontend/src/App.tsx."""
    src = APP_TSX.read_text(encoding="utf-8")
    routes: list[str] = []
    stack: list[str] = []
    in_routes = False

    for raw_line in src.splitlines():
        line = raw_line.strip()
        if "<Routes>" in line:
            in_routes = True
            stack = []
            continue
        if "</Routes>" in line:
            in_routes = False
            stack = []
            continue
        if not in_routes:
            continue
        if line == "</Route>":
            if stack:
                stack.pop()
            continue
        if not line.startswith("<Route"):
            continue

        is_self_closing = line.endswith("/>")
        m = re.search(r'path="([^"]+)"', line)
        seg = m.group(1) if m else ""
        has_redirect = "<Navigate" in line
        is_dynamic = ":" in seg or seg == "*"

        if is_self_closing:
            if not has_redirect and not is_dynamic:
                if "index" in line and not seg:
                    full = "/" + "/".join(s for s in stack if s)
                else:
                    parts = stack + ([seg.strip("/")] if seg.strip("/") else [])
                    full = "/" + "/".join(s for s in parts if s)
                routes.append(full or "/")
        else:
            stack.append(seg.strip("/"))

    return list(dict.fromkeys(routes))


def _is_frontend_up() -> bool:
    try:
        with urllib.request.urlopen(BASE_URL, timeout=1.5) as resp:
            return resp.status < 500
    except Exception:
        return False


def _spa_navigate(page: Any, route: str) -> None:
    """Navigate cleanly via React Router pushState + popstate to keep full-sweep execution fast."""
    page.evaluate(
        """(target) => {
          if (window.location.pathname !== target) {
            window.history.pushState({}, '', target);
            window.dispatchEvent(new PopStateEvent('popstate'));
          }
        }""",
        route,
    )
    page.wait_for_function(
        "(expected) => window.location.pathname === expected && document.querySelectorAll('.loading-state-card').length === 0",
        arg=route,
        timeout=25000,
    )
    # Wait for banner/view animations to settle so opacity-interpolated contrast isn't misread mid-frame
    page.wait_for_timeout(260)


# Single batched DOM telemetry & compliance evaluator spanning P1 -> P6 in preference order.
MOBILE_SCREEN_AUDIT_JS = r"""
() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const docEl = document.documentElement;
  const body = document.body;
  const htmlStyle = getComputedStyle(docEl);
  const bodyStyle = getComputedStyle(body);

  const isVisible = (el) => {
    if (!el || !el.isConnected) return false;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity || '1') <= 0.02) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  };

  const getBox = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };

  // --- Color parsing supporting rgb(), rgba(), color(srgb ...), and oklab(...) ---
  const parseColor = (raw) => {
    if (!raw || raw === 'none' || raw === 'transparent') return null;
    const mRgb = raw.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+))?\s*\)/i);
    if (mRgb) {
      return [Number(mRgb[1]), Number(mRgb[2]), Number(mRgb[3]), mRgb[4] !== undefined ? Number(mRgb[4]) : 1];
    }
    const mSrgb = raw.match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/i);
    if (mSrgb) {
      return [Number(mSrgb[1]) * 255, Number(mSrgb[2]) * 255, Number(mSrgb[3]) * 255, mSrgb[4] !== undefined ? Number(mSrgb[4]) : 1];
    }
    const mOklab = raw.match(/oklab\(\s*([+-]?[\d.]+%?)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/i);
    if (mOklab) {
      const L = mOklab[1].endsWith('%') ? parseFloat(mOklab[1]) / 100 : Number(mOklab[1]);
      const a = Number(mOklab[2]), b = Number(mOklab[3]);
      const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
      const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
      const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
      const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
      const to255 = (lin) => {
        const clamped = Math.max(0, Math.min(1, lin));
        const enc = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
        return enc * 255;
      };
      const r = to255(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
      const g = to255(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
      const bl = to255(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
      return [r, g, bl, mOklab[4] !== undefined ? Number(mOklab[4]) : 1];
    }
    return null;
  };

  const parseGradientColors = (bgImg) => {
    if (!bgImg || bgImg === 'none' || !bgImg.includes('gradient')) return [];
    const tokens = bgImg.match(/(?:rgba?\([^)]+\)|color\(srgb[^)]+\))/gi) || [];
    return tokens.map(parseColor).filter(Boolean);
  };

  const blend = (fg, bg) => {
    const a = fg[3];
    return [
      fg[0] * a + bg[0] * (1 - a),
      fg[1] * a + bg[1] * (1 - a),
      fg[2] * a + bg[2] * (1 - a),
      1,
    ];
  };
  const srgb = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const lum = (rgb) => 0.2126 * srgb(rgb[0]) + 0.7152 * srgb(rgb[1]) + 0.0722 * srgb(rgb[2]);
  const contrast = (c1, c2) => {
    const l1 = lum(c1), l2 = lum(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const resolveBgCandidates = (el) => {
    const rootBg = parseColor(bodyStyle.backgroundColor) || parseColor(htmlStyle.backgroundColor) || [13, 19, 33, 1];
    const chain = [];
    let gradStops = [];
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const cst = getComputedStyle(cur);
      const stops = parseGradientColors(cst.backgroundImage);
      if (stops.length > 0 && gradStops.length === 0) {
        gradStops = stops;
      }
      const bg = parseColor(cst.backgroundColor);
      if (bg && bg[3] > 0.02) chain.push(bg);
      // Stop walking ancestors once an opaque surface completely paints over any backdrop/gradient behind it
      if (bg && bg[3] >= 0.99) break;
      cur = cur.parentElement;
    }
    let solid = [rootBg[0], rootBg[1], rootBg[2], 1];
    for (let i = chain.length - 1; i >= 0; i--) solid = blend(chain[i], solid);
    if (gradStops.length > 0) {
      return gradStops.map((s) => (s[3] < 0.99 ? blend(s, solid) : s));
    }
    return [solid];
  };

  const out = {
    vw,
    vh,
    scrollWidth: Math.max(docEl.scrollWidth, body.scrollWidth),
    rootOverflowX: docEl.scrollWidth > vw + 2,
    htmlTapHighlight: htmlStyle.webkitTapHighlightColor || htmlStyle.getPropertyValue('-webkit-tap-highlight-color') || '',
    htmlOverscroll: htmlStyle.overscrollBehaviorY || htmlStyle.overscrollBehavior || '',
    bodyUserSelect: bodyStyle.userSelect || htmlStyle.getPropertyValue('-webkit-user-select') || '',
    appShellHeightCssOk: true,
    hasMobileTabBar: false,
    mobileTabBarHeight: 0,
    mobileTabBarSmallItems: [],
    bottomPaddingOk: true,
    headerOccludesHeading: false,
    smallPrimaryTouchTargets: [],
    severeUndersizedTargets: [],
    touchOverlaps: [],
    smallInputsForZoom: [],
    controlsMissingTouchAction: [],
    iconButtonsMissingAria: [],
    brokenImages: [],
    imagesMissingAlt: [],
    collapsedSvgs: [],
    deadButtonsOrLinks: [],
    crushedCards: [],
    rotatedCards: [],
    scrollingBlurContainers: [],
    falsyTextLeaks: [],
    domNodes: document.querySelectorAll('*').length,
    mountedTableRows: document.querySelectorAll('tbody tr, [role="row"]').length,
    contrastFailures: [],
    emojiNavChrome: [],
    textLen: (document.querySelector('main, .main-content, #root')?.innerText || '').trim().length,
  };

  // Verify app-layout height matches dynamic viewport (not overflowing 100vh)
  const appLayout = document.querySelector('.app-layout');
  if (appLayout) {
    const r = appLayout.getBoundingClientRect();
    if (r.height > vh + 4) out.appShellHeightCssOk = false;
  }

  // --- P1: Mobile Tab Bar & Bottom Safe Clearance ---
  const tabBar = document.querySelector('.mobile-tab-bar');
  if (vw <= 768 && tabBar && isVisible(tabBar)) {
    const tbRect = tabBar.getBoundingClientRect();
    out.hasMobileTabBar = true;
    out.mobileTabBarHeight = Math.round(tbRect.height);
    if (tbRect.height < 54 || tbRect.bottom < vh - 4) {
      out.mobileTabBarSmallItems.push(`bar(h=${Math.round(tbRect.height)},bottom=${Math.round(tbRect.bottom)}/${vh})`);
    }
    tabBar.querySelectorAll('a, button').forEach((item) => {
      const ir = item.getBoundingClientRect();
      if (ir.height < 44 || ir.width < 44) {
        out.mobileTabBarSmallItems.push(`${item.textContent?.trim() || 'tab'}:${Math.round(ir.width)}x${Math.round(ir.height)}`);
      }
    });
  }

  // Bottom clearance of primary scroller (.main-content or page shell)
  const mainEl = document.querySelector('.main-content');
  if (vw <= 768 && mainEl && out.hasMobileTabBar) {
    const padBottom = parseFloat(getComputedStyle(mainEl).paddingBottom || '0');
    const pageShell = mainEl.querySelector('main, .page-container, [class*="-shell"], [class*="-page"]');
    const shellPadBottom = pageShell ? parseFloat(getComputedStyle(pageShell).paddingBottom || '0') : 0;
    if (Math.max(padBottom, shellPadBottom) < 58) {
      out.bottomPaddingOk = false;
    }
  }

  // Check if fixed/sticky header occludes the first actual PAGE content heading (exclude header's own breadcrumb h2)
  const header = document.querySelector('.header');
  const pageHeadings = Array.from(document.querySelectorAll('.main-content h1, .main-content h2')).filter(
    (h) => !h.closest('.header, .session-monitor-banner, .sidebar') && isVisible(h)
  );
  const firstHeading = pageHeadings[0];
  if (header && isVisible(header) && firstHeading) {
    const hr = header.getBoundingClientRect();
    const tr = firstHeading.getBoundingClientRect();
    if (tr.top < hr.bottom - 2 && tr.bottom > hr.top + 2 && tr.left < hr.right && tr.right > hr.left) {
      out.headerOccludesHeading = true;
    }
  }

  // --- P1 + P2 + P4 + P5: Interactive Touch Controls Audit ---
  const interactiveSel = 'button, a[href], [role="button"], input:not([type="hidden"]), select, textarea';
  const interactives = Array.from(document.querySelectorAll(interactiveSel)).filter((el) => {
    if (!isVisible(el)) return false;
    const sidebar = el.closest('.sidebar');
    if (sidebar && !sidebar.classList.contains('mobile-open') && vw <= 768) return false;
    return true;
  });

  const touchBoxes = [];
  for (const el of interactives) {
    const st = getComputedStyle(el);
    const box = getBox(el);
    const tag = el.tagName;
    const inpType = (el.getAttribute('type') || 'text').toLowerCase();
    const text = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder') || '').trim().slice(0, 36);
    const cls = (typeof el.className === 'string' ? el.className : '').slice(0, 50);

    // P2: iOS Safari >= 16px input font-size prevents unexpected zoom
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
      if (!['checkbox', 'radio', 'range', 'file', 'submit', 'button'].includes(inpType)) {
        const fs = parseFloat(st.fontSize || '16');
        if (fs < 15.9) {
          out.smallInputsForZoom.push({ tag, type: inpType, fs: Number(fs.toFixed(1)), cls, name: el.getAttribute('placeholder') || el.getAttribute('aria-label') || '' });
        }
      }
      // P5: Form accessibility label, sibling field label, or placeholder
      const fieldWrapper = el.closest('.form-group, .config-field, .config-group, .control-group, .slider-group, .setting-row, .settings-control-row, .field-row, .smart-field, .replay-control-group') || el.parentElement;
      const siblingLabel = fieldWrapper ? fieldWrapper.querySelector(':scope > label, :scope > .field-label, :scope > .config-label, :scope > .setting-label, :scope > .control-label, :scope > span') : null;
      const hasLabel = Boolean(
        el.getAttribute('aria-label') ||
        el.getAttribute('aria-labelledby') ||
        el.getAttribute('placeholder') ||
        el.getAttribute('title') ||
        (el.id && document.querySelector(`label[for="${el.id}"]`)) ||
        el.closest('label') ||
        (siblingLabel && (siblingLabel.textContent || '').trim().length > 1)
      );
      if (!hasLabel && out.iconButtonsMissingAria.length < 10) {
        out.iconButtonsMissingAria.push({ tag, cls, issue: 'input_no_label' });
      }
    }

    // Touch target sizing accounting for explicit wrapper controls (checkbox <label>, .search-box pill, ::after hit-slop)
    const inTable = Boolean(el.closest('table, .table-wrapper'));
    const inChartSvg = Boolean(el.closest('svg'));
    const isHeaderOrNavCTA = Boolean(el.closest('.header, .mobile-tab-bar, .hero-actions, .v-hero-actions, .portfolio-hero-actions'));
    const afterSt = getComputedStyle(el, '::after');
    const hasHitAfter = afterSt.content !== 'none' && afterSt.position === 'absolute';

    let effW = hasHitAfter ? Math.max(box.width, 40) : box.width;
    let effH = hasHitAfter ? Math.max(box.height, 40) : box.height;
    if (tag === 'INPUT' && ['checkbox', 'radio'].includes(inpType) && el.closest('label')) {
      const lr = el.closest('label').getBoundingClientRect();
      effW = Math.max(effW, lr.width);
      effH = Math.max(effH, lr.height);
    } else if (tag === 'INPUT' && el.closest('.search-box')) {
      const sr = el.closest('.search-box').getBoundingClientRect();
      effW = Math.max(effW, sr.width);
      effH = Math.max(effH, sr.height);
    }

    if (isHeaderOrNavCTA && (effW < 36 || effH < 36)) {
      out.smallPrimaryTouchTargets.push({ text, cls, w: Math.round(box.width), h: Math.round(box.height) });
    } else if (!inTable && !inChartSvg && (effW < 24 || effH < 24)) {
      out.severeUndersizedTargets.push({ text, cls, w: Math.round(effW), h: Math.round(effH) });
    }

    // Track in-viewport interactive boxes for Fitts overlap check
    if (!inChartSvg && box.bottom > 0 && box.top < vh && box.right > 0 && box.left < vw && box.width < vw * 0.92) {
      touchBoxes.push({ el, box, text, cls });
    }

    // P2: Fast tap touch-action check on interactive buttons
    if (tag === 'BUTTON' || el.getAttribute('role') === 'button') {
      const ta = st.touchAction || '';
      if (ta && !['manipulation', 'pan-x', 'pan-y', 'none', 'pan-x pan-y'].includes(ta)) {
        if (out.controlsMissingTouchAction.length < 10) {
          out.controlsMissingTouchAction.push({ text, cls, touchAction: ta });
        }
      }
    }

    // P4 + P5: Dead button / icon-only missing accessible label
    const hasSvg = Boolean(el.querySelector('svg'));
    if (tag === 'A' && el.getAttribute('href') === '#') {
      out.deadButtonsOrLinks.push({ tag, text, cls, issue: 'href=#' });
    }
    if ((tag === 'BUTTON' || tag === 'A') && !text) {
      const srText = el.querySelector('.sr-only, .visually-hidden')?.textContent?.trim();
      if (!srText) {
        if (!hasSvg) {
          out.deadButtonsOrLinks.push({ tag, cls, issue: 'empty_control' });
        } else {
          out.iconButtonsMissingAria.push({ tag, cls, issue: 'icon_btn_no_label' });
        }
      }
    }

    // P5: Collapsed rendered SVGs inside visible interactive controls (skip CSS display:none toggle icons)
    if (hasSvg && !inChartSvg) {
      el.querySelectorAll('svg').forEach((svg) => {
        const sst = getComputedStyle(svg);
        if (sst.display === 'none' || sst.visibility === 'hidden' || parseFloat(sst.opacity || '1') <= 0.02) return;
        const sr = svg.getBoundingClientRect();
        if (sr.width <= 1 || sr.height <= 1) {
          out.collapsedSvgs.push({ text, cls, w: sr.width, h: sr.height });
        }
      });
    }
  }

  // P1: Interactive sibling touch overlaps
  for (let i = 0; i < touchBoxes.length; i++) {
    for (let j = i + 1; j < touchBoxes.length; j++) {
      const A = touchBoxes[i], B = touchBoxes[j];
      if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
      const ix = Math.max(0, Math.min(A.box.right, B.box.right) - Math.max(A.box.left, B.box.left));
      const iy = Math.max(0, Math.min(A.box.bottom, B.box.bottom) - Math.max(A.box.top, B.box.top));
      if (ix > 4 && iy > 4) {
        const aFixed = getComputedStyle(A.el.closest('.header, .mobile-tab-bar, .session-monitor-banner') || A.el).position === 'fixed';
        const bFixed = getComputedStyle(B.el.closest('.header, .mobile-tab-bar, .session-monitor-banner') || B.el).position === 'fixed';
        if (aFixed !== bFixed) continue;
        if (out.touchOverlaps.length < 10) {
          out.touchOverlaps.push({ a: A.text || A.cls, b: B.text || B.cls, ix: Math.round(ix), iy: Math.round(iy) });
        }
      }
    }
  }

  // --- P3 + P5: Images & Alt Attributes ---
  document.querySelectorAll('img').forEach((img) => {
    if (!isVisible(img)) return;
    if (!img.complete || img.naturalWidth === 0) {
      out.brokenImages.push({ src: (img.currentSrc || img.src || '').slice(0, 80) });
    }
    if (!img.hasAttribute('alt')) {
      out.imagesMissingAlt.push({ src: (img.currentSrc || img.src || '').slice(0, 80) });
    }
  });

  // --- P3: Falsy Text Leaks (NaN / undefined / [object Object]) ---
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  let tn;
  while ((tn = walker.nextNode())) {
    const p = tn.parentElement;
    if (!p || !isVisible(p) || p.closest('script, style, pre, code')) continue;
    const t = tn.nodeValue?.trim() || '';
    if (!t) continue;
    if (/(?:^|\s)(NaN|undefined|\[object Object\])(?:\s|$)/.test(t)) {
      if (out.falsyTextLeaks.length < 8) {
        out.falsyTextLeaks.push({ text: t.slice(0, 60), cls: (typeof p.className === 'string' ? p.className : '').slice(0, 40) });
      }
    }
  }

  // --- P5: Emoji Check in Nav Chrome ---
  const emojiRe = /[\u{1F300}-\u{1FAFF}]/u;
  document.querySelectorAll('.mobile-tab-bar, .header').forEach((chrome) => {
    chrome.querySelectorAll('a, button').forEach((btn) => {
      const txt = btn.innerText?.trim() || '';
      if (emojiRe.test(txt)) {
        out.emojiNavChrome.push(txt.slice(0, 30));
      }
    });
  });

  // --- P5: WCAG AA Contrast Audit (Sample visible text elements, gradient + sRGB aware) ---
  const textEls = Array.from(document.querySelectorAll('h1,h2,h3,h4,p,span,a,button,td,th,label'));
  let sampled = 0;
  for (const el of textEls) {
    if (sampled >= 160) break;
    if (!isVisible(el)) continue;
    if (el.closest('.sidebar') && !el.closest('.sidebar.mobile-open')) continue;
    const directText = Array.from(el.childNodes)
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent || '')
      .join('')
      .trim();
    if (!directText) continue;
    const st = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.top >= vh || r.bottom <= 0) continue;
    const fg = parseColor(st.color);
    if (!fg || fg[3] === 0) continue;
    const bgs = resolveBgCandidates(el);
    const bestRatio = Math.max(...bgs.map((bg) => contrast(fg[3] < 0.99 ? blend(fg, bg) : fg, bg)));
    const fs = parseFloat(st.fontSize || '14');
    const fw = parseInt(st.fontWeight || '400', 10) || 400;
    const req = (fs >= 18 || (fs >= 14 && fw >= 700)) ? 3.0 : 4.5;
    sampled++;
    if (bestRatio + 0.05 < req && out.contrastFailures.length < 8) {
      out.contrastFailures.push({
        text: directText.slice(0, 32),
        ratio: Number(bestRatio.toFixed(2)),
        req,
        fg: st.color,
        cls: (typeof el.className === 'string' ? el.className : '').slice(0, 40),
      });
    }
  }

  // --- P6: Mobile Grid Collapse, Rotation & Blur Guardrails ---
  if (vw <= 768) {
    const cards = document.querySelectorAll('.bento-card, [class*="-bento-card"], .glass-card, [class*="-panel"]');
    for (const c of cards) {
      if (!isVisible(c)) continue;
      if (c.closest('.sidebar, [class*="-ticker"], [class*="-carousel"], [style*="overflow-x"]')) continue;
      const r = c.getBoundingClientRect();
      const st = getComputedStyle(c);
      if (r.width > 0 && r.width < 170 && r.height > 120) {
        if (out.crushedCards.length < 8) {
          out.crushedCards.push({ cls: (typeof c.className === 'string' ? c.className : '').slice(0, 50), w: Math.round(r.width), h: Math.round(r.height) });
        }
      }
      if (st.transform && st.transform !== 'none' && st.transform.startsWith('matrix(')) {
        const vals = st.transform.slice(7, -1).split(',').map(Number);
        if (vals.length >= 2 && (Math.abs(vals[1]) > 0.015)) {
          out.rotatedCards.push({ cls: (typeof c.className === 'string' ? c.className : '').slice(0, 50), transform: st.transform });
        }
      }
      const bf = st.backdropFilter || st.webkitBackdropFilter || '';
      if (bf && bf !== 'none' && bf.includes('blur') && !['fixed', 'sticky'].includes(st.position)) {
        if (c.scrollHeight > c.clientHeight + 48 && c.clientHeight > 180) {
          out.scrollingBlurContainers.push({ cls: (typeof c.className === 'string' ? c.className : '').slice(0, 50), bf });
        }
      }
    }
  }

  return out;
}
"""


class TestMobileFirstAudit(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        AUDIT_DIR.mkdir(parents=True, exist_ok=True)
        cls.routes = discover_app_routes()
        assert len(cls.routes) >= 75, f"Expected >=75 App routes, extracted {len(cls.routes)}"

    def test_01_static_mobile_native_platform_baseline(self) -> None:
        """[P2 mobile-native] Verify index.html & global CSS enforce safe-area, dvh, zoom & touch contracts."""
        html = INDEX_HTML.read_text(encoding="utf-8")
        tokens_css = TOKENS_CSS.read_text(encoding="utf-8")
        index_css = INDEX_CSS.read_text(encoding="utf-8")

        self.assertIn("width=device-width", html)
        self.assertIn("viewport-fit=cover", html)
        self.assertIn("interactive-widget=resizes-content", html)
        self.assertNotIn("user-scalable=no", html.lower())
        self.assertNotIn("maximum-scale=1", html.lower())
        self.assertIn('name="theme-color"', html)

        self.assertIn("env(safe-area-inset-top", tokens_css)
        self.assertIn("env(safe-area-inset-bottom", tokens_css)
        self.assertIn("-webkit-tap-highlight-color: transparent", index_css)
        self.assertIn("overscroll-behavior: none", index_css)
        self.assertIn("100dvh", index_css)
        self.assertIn("@media (hover: hover) and (pointer: fine)", index_css)
        self.assertIn("prefers-reduced-motion", tokens_css + index_css)

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_02_all_screens_mobile_first_principles(self) -> None:
        """[P1-P6] Sweep every concrete route in App.tsx on iPhone Portrait (390x844, touch)."""
        from playwright.sync_api import sync_playwright

        findings: dict[str, list[dict[str, Any]]] = {
            "P1_critical_runtime_or_blank": [],
            "P1_mobile_tab_bar_or_severe_targets": [],
            "P1_touch_overlaps": [],
            "P2_horizontal_overflow": [],
            "P2_ios_input_zoom_lt_16px": [],
            "P2_header_or_bottom_occlusion": [],
            "P2_touch_action_or_user_select": [],
            "P3_dom_or_list_budget_or_media_leaks": [],
            "P4_P5_dead_controls_or_missing_aria": [],
            "P5_wcag_contrast": [],
            "P6_crushed_rotated_or_blur_scroll": [],
        }
        per_route_summary: list[dict[str, Any]] = []

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                viewport={"width": 390, "height": 844},
                has_touch=True,
                is_mobile=True,
                device_scale_factor=3,
                user_agent=IPHONE_UA,
            )
            context.add_init_script(
                "localStorage.setItem('vaultra_theme', 'dusk'); "
                "localStorage.setItem('vaultra_sidebar_collapsed', 'false');"
            )
            _lock_theme_prefs(context, "dusk")
            page = context.new_page()
            page._console_errors = []
            page.on("console", lambda m: page._console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page._console_errors.append(f"PAGEERROR: {e}"))

            # Cold load once at '/', then drive React Router cleanly across all 83 screens
            page.goto(f"{BASE_URL}/", wait_until="domcontentloaded", timeout=30000)
            page.locator(".main-content, #root").first.wait_for(state="visible", timeout=15000)

            for route in self.routes:
                page._console_errors.clear()
                _spa_navigate(page, route)
                try:
                    page.wait_for_function("Array.from(document.images).every(i => i.complete)", timeout=3000)
                except Exception:
                    pass
                res = page.evaluate(MOBILE_SCREEN_AUDIT_JS)
                route_errors = list(page._console_errors)

                critical_errs = [
                    e for e in route_errors
                    if any(k in e for k in ("PAGEERROR:", "TypeError", "ReferenceError", "SyntaxError", "Uncaught", "is not a function"))
                ]
                if critical_errs or res["textLen"] < 30:
                    findings["P1_critical_runtime_or_blank"].append({
                        "route": route,
                        "errors": critical_errs,
                        "textLen": res["textLen"],
                    })

                if not res["hasMobileTabBar"] or res["mobileTabBarSmallItems"] or res["severeUndersizedTargets"] or res["smallPrimaryTouchTargets"]:
                    findings["P1_mobile_tab_bar_or_severe_targets"].append({
                        "route": route,
                        "hasMobileTabBar": res["hasMobileTabBar"],
                        "tabIssues": res["mobileTabBarSmallItems"],
                        "primarySmall": res["smallPrimaryTouchTargets"][:5],
                        "severeSmall": res["severeUndersizedTargets"][:5],
                    })

                if res["touchOverlaps"]:
                    findings["P1_touch_overlaps"].append({"route": route, "overlaps": res["touchOverlaps"]})

                if res["rootOverflowX"] or not res["appShellHeightCssOk"]:
                    findings["P2_horizontal_overflow"].append({
                        "route": route,
                        "scrollWidth": res["scrollWidth"],
                        "vw": res["vw"],
                        "appShellOk": res["appShellHeightCssOk"],
                    })

                if res["smallInputsForZoom"]:
                    findings["P2_ios_input_zoom_lt_16px"].append({"route": route, "inputs": res["smallInputsForZoom"]})

                if res["headerOccludesHeading"] or not res["bottomPaddingOk"]:
                    findings["P2_header_or_bottom_occlusion"].append({
                        "route": route,
                        "headerOccludesHeading": res["headerOccludesHeading"],
                        "bottomPaddingOk": res["bottomPaddingOk"],
                    })

                if res["controlsMissingTouchAction"] or res["bodyUserSelect"] == "none":
                    findings["P2_touch_action_or_user_select"].append({
                        "route": route,
                        "bodyUserSelect": res["bodyUserSelect"],
                        "missingTouchAction": res["controlsMissingTouchAction"],
                    })

                if res["domNodes"] > 4500 or res["mountedTableRows"] > 120 or res["brokenImages"] or res["collapsedSvgs"] or res["falsyTextLeaks"]:
                    findings["P3_dom_or_list_budget_or_media_leaks"].append({
                        "route": route,
                        "domNodes": res["domNodes"],
                        "mountedTableRows": res["mountedTableRows"],
                        "brokenImages": res["brokenImages"],
                        "collapsedSvgs": res["collapsedSvgs"][:5],
                        "falsyTextLeaks": res["falsyTextLeaks"],
                    })

                if res["deadButtonsOrLinks"] or res["iconButtonsMissingAria"] or res["imagesMissingAlt"] or res["emojiNavChrome"]:
                    findings["P4_P5_dead_controls_or_missing_aria"].append({
                        "route": route,
                        "dead": res["deadButtonsOrLinks"],
                        "missingAria": res["iconButtonsMissingAria"][:5],
                        "missingAlt": res["imagesMissingAlt"],
                        "emoji": res["emojiNavChrome"],
                    })

                if res["contrastFailures"]:
                    findings["P5_wcag_contrast"].append({"route": route, "failures": res["contrastFailures"]})

                if res["crushedCards"] or res["rotatedCards"] or res["scrollingBlurContainers"]:
                    findings["P6_crushed_rotated_or_blur_scroll"].append({
                        "route": route,
                        "crushed": res["crushedCards"],
                        "rotated": res["rotatedCards"],
                        "blurScroll": res["scrollingBlurContainers"],
                    })

                per_route_summary.append({
                    "route": route,
                    "scrollWidth": res["scrollWidth"],
                    "domNodes": res["domNodes"],
                    "smallInputs": len(res["smallInputsForZoom"]),
                    "severeTouch": len(res["severeUndersizedTargets"]),
                    "primaryTouch": len(res["smallPrimaryTouchTargets"]),
                    "overlaps": len(res["touchOverlaps"]),
                    "missingAria": len(res["iconButtonsMissingAria"]),
                    "contrast": len(res["contrastFailures"]),
                    "crushed": len(res["crushedCards"]),
                })

            context.close()
            browser.close()

        report_path = AUDIT_DIR / "mobile_first_all_83_routes_report.json"
        report_path.write_text(
            json.dumps({"routes_audited": len(self.routes), "findings": findings, "routes": per_route_summary}, indent=2),
            encoding="utf-8",
        )

        hard_failure_keys = (
            "P1_critical_runtime_or_blank",
            "P1_mobile_tab_bar_or_severe_targets",
            "P1_touch_overlaps",
            "P2_horizontal_overflow",
            "P2_ios_input_zoom_lt_16px",
            "P2_header_or_bottom_occlusion",
            "P2_touch_action_or_user_select",
            "P3_dom_or_list_budget_or_media_leaks",
            "P4_P5_dead_controls_or_missing_aria",
            "P5_wcag_contrast",
            "P6_crushed_rotated_or_blur_scroll",
        )
        summary_failures = {k: len(findings[k]) for k in hard_failure_keys if findings[k]}
        self.assertFalse(
            summary_failures,
            f"Mobile-first audit found violations across {len(self.routes)} screens: {summary_failures}\n"
            f"Full report saved at {report_path}\n"
            + "\n".join(f"- {k}: {findings[k][:2]}" for k in summary_failures),
        )

    @unittest.skipUnless(_is_frontend_up(), f"Frontend server at {BASE_URL} is not running")
    def test_03_mobile_drawers_modals_offline_and_responsive_matrix(self) -> None:
        """[P1/P2/P5] Verify Drawer, Guide Modal, Offline state, Landscape (844x390), Narrow (360x800) & Daylight contrast."""
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                has_touch=True,
                is_mobile=True,
                user_agent=IPHONE_UA,
            )
            page = ctx.new_page()
            page._console_errors = []
            page.on("console", lambda m: page._console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page._console_errors.append(f"PAGEERROR: {e}"))

            page.goto(f"{BASE_URL}/mf/factors", wait_until="domcontentloaded", timeout=30000)
            page.locator(".mobile-hamburger-btn").wait_for(state="visible", timeout=10000)

            page.locator(".mobile-hamburger-btn").click()
            drawer = page.locator("aside.sidebar.mobile-open")
            drawer.wait_for(state="visible", timeout=5000)
            close_btn = page.locator(".mobile-sidebar-close-btn")
            cbox = close_btn.bounding_box()
            self.assertGreaterEqual(cbox["width"], 40)
            self.assertGreaterEqual(cbox["height"], 40)
            close_btn.click()
            page.wait_for_timeout(320)
            self.assertEqual(page.locator("aside.sidebar.mobile-open").count(), 0)

            page.locator("button.header-guide-btn").click()
            modal = page.locator(".section-help-container")
            modal.wait_for(state="visible", timeout=5000)
            mbox = modal.bounding_box()
            self.assertLessEqual(mbox["width"], 390)
            self.assertFalse(page.evaluate("document.documentElement.scrollWidth > window.innerWidth + 2"))
            page.keyboard.press("Escape")
            modal.wait_for(state="detached", timeout=3000)

            # Ensure lazy-loaded route bundles (React.lazy Portfolio.tsx) finish before simulating offline
            page.wait_for_function(
                "() => document.querySelectorAll('.loading-state-card').length === 0",
                timeout=25000,
            )
            page.wait_for_load_state("networkidle", timeout=25000)
            ctx.set_offline(True)
            page.evaluate("window.dispatchEvent(new Event('offline'))")
            page.wait_for_timeout(200)
            self.assertGreater(len(page.locator("#root").inner_text().strip()), 20)
            ctx.set_offline(False)
            page.evaluate("window.dispatchEvent(new Event('online'))")
            assert_no_critical_errors(page)
            ctx.close()

            matrix_profiles = [
                ("android_narrow_360", {"width": 360, "height": 800}, "dusk"),
                ("landscape_844", {"width": 844, "height": 390}, "dusk"),
                ("daylight_390", {"width": 390, "height": 844}, "light"),
            ]
            matrix_issues: list[dict[str, Any]] = []
            for label, vp, theme in matrix_profiles:
                m_ctx = browser.new_context(viewport=vp, has_touch=True, is_mobile=True, user_agent=IPHONE_UA)
                m_ctx.add_init_script(f"localStorage.setItem('vaultra_theme', '{theme}');")
                _lock_theme_prefs(m_ctx, theme)
                m_page = m_ctx.new_page()
                m_page.goto(f"{BASE_URL}/", wait_until="domcontentloaded", timeout=30000)
                m_page.locator(".main-content, #root").first.wait_for(state="visible", timeout=12000)
                for route in HUB_REPRESENTATIVE_ROUTES:
                    _spa_navigate(m_page, route)
                    res = m_page.evaluate(MOBILE_SCREEN_AUDIT_JS)
                    if res["rootOverflowX"] or res["contrastFailures"] or res["crushedCards"]:
                        matrix_issues.append({
                            "profile": label,
                            "route": route,
                            "overflowX": res["rootOverflowX"],
                            "scrollWidth": res["scrollWidth"],
                            "contrastFailures": res["contrastFailures"][:3],
                            "crushed": res["crushedCards"][:3],
                        })
                    if route == "/" and m_page.locator(".header-quicktrade-btn").count() > 0:
                        m_page.locator(".header-quicktrade-btn").click()
                        qt = m_page.locator(".quick-trade-drawer").first
                        qt.wait_for(state="visible", timeout=5000)
                        qt_res = m_page.evaluate(MOBILE_SCREEN_AUDIT_JS)
                        if qt_res["contrastFailures"]:
                            matrix_issues.append({
                                "profile": label,
                                "route": "/#QuickTradeDrawer",
                                "overflowX": qt_res["rootOverflowX"],
                                "scrollWidth": qt_res["scrollWidth"],
                                "contrastFailures": qt_res["contrastFailures"][:5],
                                "crushed": [],
                            })
                        close_qt = qt.locator("button[aria-label*='Close'], .qt-close-btn").first
                        if close_qt.count() > 0:
                            close_qt.click()
                        else:
                            m_page.keyboard.press("Escape")
                        qt.wait_for(state="hidden", timeout=4000)
                m_ctx.close()

            browser.close()

        self.assertFalse(matrix_issues, f"Responsive/Theme matrix failures: {matrix_issues[:5]}")


if __name__ == "__main__":
    unittest.main()
