import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';

const SPOTLIGHT_SELECTOR =
  '.card, .glass-panel, .kpi-card, .mb-hero-card, .desk-card, .metric-card, .bento-card, .account-card, .pattern-card, .spectrum-card, .sieve-card, .tax-card, .brain-note-card';

const TOUCH_AURA_SELECTOR =
  'button, a, .mobile-tab-item, .subpage-tab-pill, .kpi-card, .desk-card, .nav-item, .nav-sub-item';

export function DesignSpellsLayer() {
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [auroraMsg, setAuroraMsg] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{
    text: string;
    x: number;
    y: number;
    placement: 'top' | 'bottom';
    instant: boolean;
  } | null>(null);
  const rafRef = useRef<number | null>(null);
  const auroraTimerRef = useRef<number | null>(null);
  const tooltipOpenTimerRef = useRef<number | null>(null);
  const lastTooltipCloseRef = useRef<number>(0);
  const activeTooltipAnchorRef = useRef<HTMLElement | null>(null);

  const triggerAurora = (message = 'Quant Aurora · All Desks Calibrated') => {
    setAuroraMsg(message);
    if (auroraTimerRef.current) {
      window.clearTimeout(auroraTimerRef.current);
    }
    auroraTimerRef.current = window.setTimeout(() => {
      setAuroraMsg(null);
    }, 2600);
  };

  // 1. Cursor Spotlight (desktop mouse) + Mobile Touch Tap Aura (touch/pen)
  useEffect(() => {
    let pendingEvent: PointerEvent | null = null;

    const flushPointer = () => {
      rafRef.current = null;
      const e = pendingEvent;
      if (!e) return;
      const target = e.target as HTMLElement | null;
      const card = target?.closest(SPOTLIGHT_SELECTOR) as HTMLElement | null;
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--spell-mx', `${Math.round(e.clientX - rect.left)}px`);
      card.style.setProperty('--spell-my', `${Math.round(e.clientY - rect.top)}px`);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pendingEvent = e;
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(flushPointer);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      const target = e.target as HTMLElement | null;
      if (!target?.closest(TOUCH_AURA_SELECTOR)) return;

      const aura = document.createElement('span');
      aura.className = 'spell-touch-aura';
      aura.style.left = `${e.clientX}px`;
      aura.style.top = `${e.clientY}px`;
      document.body.appendChild(aura);
      window.setTimeout(() => aura.remove(), 440);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  // 2. Scroll Progress Hairline & Back-to-Top Pill
  useEffect(() => {
    let scrollRaf: number | null = null;

    const updateScroll = () => {
      scrollRaf = null;
      const main = document.querySelector('.main-content') as HTMLElement | null;
      const scrollTop = main ? main.scrollTop : window.scrollY;
      const scrollHeight = main
        ? main.scrollHeight - main.clientHeight
        : document.documentElement.scrollHeight - window.innerHeight;

      const ratio = scrollHeight > 16 ? Math.min(1, Math.max(0, scrollTop / scrollHeight)) : 0;
      document.documentElement.style.setProperty('--spell-scroll', ratio.toFixed(4));
      document.documentElement.style.setProperty('--spell-scroll-visible', scrollTop > 24 ? '1' : '0');
      setShowScrollTop(scrollTop > 380);
    };

    const onScroll = () => {
      if (scrollRaf === null) {
        scrollRaf = window.requestAnimationFrame(updateScroll);
      }
    };

    const main = document.querySelector('.main-content');
    main?.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    updateScroll();

    return () => {
      main?.removeEventListener('scroll', onScroll);
      window.removeEventListener('scroll', onScroll);
      if (scrollRaf !== null) {
        window.cancelAnimationFrame(scrollRaf);
      }
    };
  }, []);

  // 3. Copy Spark, Header Double-Tap Scroll-to-Top, & Vaultra Aurora Easter Egg
  useEffect(() => {
    let keyBuffer = '';
    let keyTimer: number | null = null;

    const spawnCopySpark = (el: HTMLElement) => {
      const rect = el.getBoundingClientRect();
      const spark = document.createElement('span');
      spark.className = 'spell-copy-spark';
      spark.textContent = 'Copied ✓';
      spark.style.left = `${rect.left + rect.width / 2}px`;
      spark.style.top = `${Math.max(18, rect.top)}px`;
      document.body.appendChild(spark);
      window.setTimeout(() => spark.remove(), 750);
    };

    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const copyBtn = target?.closest(
        '[data-spell-copy], button[aria-label*="copy" i], button[title*="copy" i]',
      ) as HTMLElement | null;
      if (copyBtn) {
        spawnCopySpark(copyBtn);
      }
    };

    const onDblClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('.app-header, header.header') && !target.closest('button, a, input')) {
        const main = document.querySelector('.main-content');
        if (main && main.scrollTop > 0) {
          main.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    };

    const onAuroraEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ message?: string }>).detail;
      triggerAurora(detail?.message || 'Quant Aurora · All Desks Calibrated');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;

      keyBuffer = (keyBuffer + e.key.toLowerCase()).slice(-7);
      if (keyTimer) window.clearTimeout(keyTimer);
      keyTimer = window.setTimeout(() => {
        keyBuffer = '';
      }, 1500);

      if (keyBuffer === 'vaultra') {
        keyBuffer = '';
        triggerAurora('Vaultra Quant Aurora Unlocked · 8 Desks Nominal');
      }
    };

    document.addEventListener('click', onClick, true);
    document.addEventListener('dblclick', onDblClick, { passive: true });
    window.addEventListener('vaultra:aurora', onAuroraEvent);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('dblclick', onDblClick);
      window.removeEventListener('vaultra:aurora', onAuroraEvent);
      window.removeEventListener('keydown', onKeyDown);
      if (keyTimer) window.clearTimeout(keyTimer);
      if (auroraTimerRef.current) window.clearTimeout(auroraTimerRef.current);
    };
  }, []);

  // 4. Global Hover-Delayed & Keyboard-Accessible [data-tooltip] Controller (P06 + Escape/Outside Dismiss)
  useEffect(() => {
    const INITIAL_HOVER_DELAY_MS = 550;
    const SKIP_DELAY_WINDOW_MS = 350;

    const isCssRailTooltip = (el: HTMLElement) =>
      Boolean(
        (el.closest('.sidebar.collapsed') &&
          (el.classList.contains('nav-item') ||
            el.classList.contains('sidebar-theme-cycle-btn') ||
            el.classList.contains('nav-collapse-btn'))) ||
          (el.classList.contains('mini') && el.closest('.sidebar-scope-wrap')),
      );

    const clearPendingOpen = () => {
      if (tooltipOpenTimerRef.current !== null) {
        window.clearTimeout(tooltipOpenTimerRef.current);
        tooltipOpenTimerRef.current = null;
      }
    };

    const showForAnchor = (anchor: HTMLElement, instant: boolean) => {
      const rawText = anchor.getAttribute('data-tooltip')?.trim();
      if (!rawText || !document.contains(anchor)) return;
      const rect = anchor.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const preferTop = rect.top > 72;
      const clampedX = Math.max(12, Math.min(window.innerWidth - 12, rect.left + rect.width / 2));
      const y = preferTop ? rect.top - 8 : rect.bottom + 8;

      activeTooltipAnchorRef.current = anchor;
      setTooltip({
        text: rawText,
        x: clampedX,
        y,
        placement: preferTop ? 'top' : 'bottom',
        instant,
      });
    };

    const dismissTooltip = (markCssDismissed = false) => {
      clearPendingOpen();
      if (activeTooltipAnchorRef.current) {
        lastTooltipCloseRef.current = Date.now();
        if (markCssDismissed) {
          activeTooltipAnchorRef.current.setAttribute('data-tooltip-dismissed', '1');
        }
        activeTooltipAnchorRef.current = null;
      }
      if (markCssDismissed) {
        document.querySelectorAll('[data-tooltip]').forEach((node) => {
          if (node.matches(':hover')) {
            node.setAttribute('data-tooltip-dismissed', '1');
          }
        });
      }
      setTooltip(null);
    };

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('[data-tooltip]') as HTMLElement | null;
      if (!anchor) return;
      anchor.removeAttribute('data-tooltip-dismissed');
      if (isCssRailTooltip(anchor)) {
        activeTooltipAnchorRef.current = anchor;
        return;
      }
      if (activeTooltipAnchorRef.current === anchor) return;

      clearPendingOpen();
      const withinSkipWindow =
        activeTooltipAnchorRef.current !== null ||
        Date.now() - lastTooltipCloseRef.current <= SKIP_DELAY_WINDOW_MS;

      if (withinSkipWindow) {
        showForAnchor(anchor, true);
      } else {
        activeTooltipAnchorRef.current = anchor;
        tooltipOpenTimerRef.current = window.setTimeout(() => {
          tooltipOpenTimerRef.current = null;
          if (anchor.matches(':hover')) {
            showForAnchor(anchor, false);
          }
        }, INITIAL_HOVER_DELAY_MS);
      }
    };

    const onPointerOut = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('[data-tooltip]') as HTMLElement | null;
      if (!anchor) return;
      const related = e.relatedTarget as Node | null;
      if (related && anchor.contains(related)) return;
      anchor.removeAttribute('data-tooltip-dismissed');
      if (activeTooltipAnchorRef.current === anchor) {
        dismissTooltip(false);
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('[data-tooltip]') as HTMLElement | null;
      if (!anchor || isCssRailTooltip(anchor)) return;
      if (!anchor.matches(':focus-visible')) return;
      anchor.removeAttribute('data-tooltip-dismissed');
      clearPendingOpen();
      tooltipOpenTimerRef.current = window.setTimeout(() => {
        tooltipOpenTimerRef.current = null;
        showForAnchor(anchor, false);
      }, 140);
    };

    const onFocusOut = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('[data-tooltip]') as HTMLElement | null;
      if (anchor && activeTooltipAnchorRef.current === anchor) {
        dismissTooltip(false);
      }
    };

    const onKeyDownTooltip = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissTooltip(true);
      }
    };

    const onPointerDownTooltip = () => dismissTooltip(true);
    const onScrollTooltip = () => {
      if (activeTooltipAnchorRef.current || tooltipOpenTimerRef.current !== null) {
        dismissTooltip(false);
      }
    };

    document.addEventListener('pointerover', onPointerOver, { passive: true });
    document.addEventListener('pointerout', onPointerOut, { passive: true });
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('keydown', onKeyDownTooltip);
    document.addEventListener('pointerdown', onPointerDownTooltip, { passive: true });
    window.addEventListener('scroll', onScrollTooltip, { passive: true, capture: true });

    return () => {
      clearPendingOpen();
      document.removeEventListener('pointerover', onPointerOver);
      document.removeEventListener('pointerout', onPointerOut);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('keydown', onKeyDownTooltip);
      document.removeEventListener('pointerdown', onPointerDownTooltip);
      window.removeEventListener('scroll', onScrollTooltip, { capture: true });
    };
  }, []);

  const handleScrollTop = () => {
    const main = document.querySelector('.main-content');
    if (main && main.scrollTop > 0) {
      main.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <>
      <div className="spell-scroll-progress" aria-hidden="true" />
      <button
        type="button"
        className={`spell-scroll-top-pill ${showScrollTop ? 'visible' : ''}`}
        onClick={handleScrollTop}
        aria-label="Scroll back to top"
        title="Back to top"
      >
        <ArrowUp size={13} />
        <span>Top</span>
      </button>
      {auroraMsg && (
        <div className="spell-aurora-toast" role="status" aria-live="polite">
          <span className="spell-aurora-dot" />
          <span>{auroraMsg}</span>
        </div>
      )}
      {tooltip && (
        <div
          className={`spell-global-tooltip is-${tooltip.placement} ${tooltip.instant ? 'is-instant' : ''}`}
          role="tooltip"
          style={{ left: `${tooltip.x}px`, top: `${tooltip.y}px` }}
        >
          {tooltip.text}
        </div>
      )}
    </>
  );
}
