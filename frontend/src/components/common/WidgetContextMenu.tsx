import { useEffect, useState } from 'react';
import { Copy, Download, Check } from 'lucide-react';
import './WidgetContextMenu.css';

interface MenuState {
  x: number;
  y: number;
  target: HTMLElement;
  fileName: string;
  label: string;
}

async function captureWidgetBlob(node: HTMLElement): Promise<Blob> {
  const { toBlob } = await import('html-to-image');
  const computedBg = getComputedStyle(node).backgroundColor;
  const rootBg = getComputedStyle(document.documentElement).getPropertyValue('--bg-card').trim();
  const backgroundColor =
    computedBg && computedBg !== 'rgba(0, 0, 0, 0)' && computedBg !== 'transparent'
      ? computedBg
      : rootBg || '#0f172a';

  const blob = await toBlob(node, {
    pixelRatio: 2,
    backgroundColor,
    cacheBust: true,
    filter: (el) => !(el instanceof HTMLElement && el.dataset.copyIgnore === 'true'),
  });
  if (!blob) throw new Error('Image generation returned empty blob');
  return blob;
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName.toLowerCase().replace(/[^a-z0-9-_]+/g, '-')}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Document-level right-click context menu for any widget annotated with
 * `data-widget-copy="<slug>"` and optional `data-widget-label="<Title>"`.
 */
export function WidgetContextMenu() {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.('[data-widget-copy]') as HTMLElement | null;
      if (!el) {
        setMenu(null);
        return;
      }
      e.preventDefault();
      const fileName = el.dataset.widgetCopy || 'vaultra-widget';
      const label = el.dataset.widgetLabel || fileName.replace(/[-_]+/g, ' ');
      const clampedX = Math.min(e.clientX, window.innerWidth - 210);
      const clampedY = Math.min(e.clientY, window.innerHeight - 104);
      setMenu({ x: Math.max(8, clampedX), y: Math.max(8, clampedY), target: el, fileName, label });
    };

    const onPointerDown = (e: MouseEvent) => {
      if (e.button === 2) return;
      if ((e.target as HTMLElement | null)?.closest?.('.widget-ctx-menu')) return;
      setMenu(null);
    };
    const close = () => setMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
    };

    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('scroll', close);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('scroll', close);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2200);
  };

  const handleCopy = async () => {
    if (!menu) return;
    const { target, fileName, label } = menu;
    setMenu(null);
    try {
      const blob = await captureWidgetBlob(target);
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          showToast(`Copied ${label} PNG`);
          return;
        } catch {
          // Fall through to download if clipboard permission is blocked
        }
      }
      downloadBlob(blob, fileName);
      showToast(`Saved ${fileName}.png`);
    } catch {
      showToast('Failed to export widget image');
    }
  };

  const handleDownload = async () => {
    if (!menu) return;
    const { target, fileName } = menu;
    setMenu(null);
    try {
      const blob = await captureWidgetBlob(target);
      downloadBlob(blob, fileName);
      showToast(`Saved ${fileName}.png`);
    } catch {
      showToast('Failed to download widget image');
    }
  };

  return (
    <>
      {menu && (
        <div
          className="widget-ctx-menu"
          style={{ left: menu.x, top: menu.y }}
          role="menu"
          aria-label={`Export ${menu.label}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="widget-ctx-header">{menu.label}</div>
          <button type="button" className="widget-ctx-item" role="menuitem" onClick={handleCopy}>
            <Copy size={13} />
            <span>Copy Widget as PNG</span>
          </button>
          <button type="button" className="widget-ctx-item" role="menuitem" onClick={handleDownload}>
            <Download size={13} />
            <span>Download PNG</span>
          </button>
        </div>
      )}
      {toast && (
        <div className="widget-ctx-toast" role="status" aria-live="polite">
          <Check size={13} />
          <span>{toast}</span>
        </div>
      )}
    </>
  );
}
