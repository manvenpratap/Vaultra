import { useState, RefObject } from 'react';
import { toBlob } from 'html-to-image';
import { Camera, Check } from 'lucide-react';
import './CopyWidgetImageButton.css';

interface CopyWidgetImageButtonProps {
  targetRef: RefObject<HTMLElement | null>;
  fileName?: string;
  className?: string;
}

/**
 * Captures the referenced widget card as a 2x PNG via html-to-image,
 * copies it to the system clipboard (or falls back to PNG download).
 */
export function CopyWidgetImageButton({
  targetRef,
  fileName = 'vaultra-widget',
  className = '',
}: CopyWidgetImageButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copying' | 'copied' | 'saved' | 'error'>('idle');

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const node = targetRef.current;
    if (!node || status === 'copying') return;

    setStatus('copying');
    try {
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

      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          setStatus('copied');
          setTimeout(() => setStatus('idle'), 1800);
          return;
        } catch {
          // Fall through to PNG download if clipboard write is blocked
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileName.toLowerCase().replace(/[^a-z0-9-_]+/g, '-')}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatus('saved');
      setTimeout(() => setStatus('idle'), 1800);
    } catch {
      setStatus('error');
      setTimeout(() => setStatus('idle'), 1800);
    }
  };

  return (
    <button
      type="button"
      data-copy-ignore="true"
      data-tooltip="Copy widget as PNG image"
      aria-label="Copy widget as image"
      title={status === 'copied' ? 'Copied PNG!' : status === 'saved' ? 'Downloaded PNG!' : 'Copy widget as image'}
      className={`copy-widget-img-btn ${status} ${className}`}
      onClick={handleCopy}
      disabled={status === 'copying'}
    >
      {status === 'copied' || status === 'saved' ? <Check size={12} /> : <Camera size={12} />}
      {status === 'copied' && <span>Copied</span>}
      {status === 'saved' && <span>Saved</span>}
    </button>
  );
}
