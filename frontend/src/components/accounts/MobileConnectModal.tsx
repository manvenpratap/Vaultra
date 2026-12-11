import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { 
  Smartphone, X, Copy, Check, ExternalLink, Wifi, 
  Share2, PlusSquare, ShieldCheck 
} from 'lucide-react';
import QRCode from 'qrcode';
import { apiFetch } from '../../utils/api';
import './MobileConnectModal.css';

interface MobileConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileConnectModal({ isOpen, onClose }: MobileConnectModalProps) {
  const [lanIp, setLanIp] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const h = window.location.hostname;
      if (h && h !== 'localhost' && h !== '127.0.0.1') return h;
    }
    return '';
  });
  const [port] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.location.port) {
      return Number(window.location.port);
    }
    return 5173;
  });
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [serverOnline, setServerOnline] = useState<boolean>(false);
  const [pairToken, setPairToken] = useState<string>('');

  // Fetch dynamic server info (always fresh, never cached)
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    apiFetch<any>(`/server-info?_t=${Date.now()}`, { cache: 'no-store' }, null)
      .then(res => {
        if (!active) return;
        if (res && res.lan_ip) {
          setLanIp(res.lan_ip);
          setPairToken(typeof res.pair_token === 'string' ? res.pair_token : '');
          setServerOnline(true);
        } else {
          setPairToken('');
          setServerOnline(false);
        }
      })
      .catch(() => {
        if (active) {
          setPairToken('');
          setServerOnline(false);
        }
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const mobileUrl = lanIp
    ? `http://${lanIp}:${port}${pairToken ? `?pair_token=${encodeURIComponent(pairToken)}` : ''}`
    : '';

  // Generate QR code SVG when mobileUrl changes
  useEffect(() => {
    if (!isOpen || !mobileUrl) return;
    QRCode.toString(mobileUrl, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0a0e17',
        light: '#ffffff',
      },
    })
      .then(svg => setQrSvg(svg))
      .catch(err => console.error('Failed to generate QR code', err));
  }, [mobileUrl, isOpen]);

  // Keyboard navigation & body scroll lock
  useEffect(() => {
    if (!isOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = orig;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(mobileUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const modal = (
    <div className="mobile-qr-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div role="presentation" className="mobile-qr-container anim-slide-up" onClick={e => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="mobile-qr-header">
          <div className="mobile-qr-header-left">
            <span className="mobile-qr-badge mono">
              <Smartphone size={12} /> MOBILE &amp; SAFARI LAUNCHER
            </span>
            <h2 className="mobile-qr-title">Open on iPhone Safari</h2>
          </div>
          <button
            type="button"
            className="mobile-qr-close-btn"
            onClick={onClose}
            aria-label="Close modal"
            title="Close (Esc)"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="mobile-qr-body">
          <div className="mobile-qr-visual-card">
            {/* Scannable QR Code */}
            <div className="mobile-qr-frame">
              {qrSvg ? (
                <div 
                  className="mobile-qr-svg-wrap" 
                  dangerouslySetInnerHTML={{ __html: qrSvg.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+=(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '') }} 
                />
              ) : (
                <div className="mobile-qr-loading mono">GENERATING QR CODE…</div>
              )}
            </div>

            <div className="mobile-qr-lan-tag">
              <span className={`lan-dot ${serverOnline ? 'online' : ''}`} />
              <Wifi size={12} />
              <span>Wi-Fi LAN Active · {lanIp}</span>
            </div>
          </div>

          {/* Direct Address & Copy Strip */}
          <div className="mobile-qr-url-box">
            <div className="mobile-qr-url-text mono">{mobileUrl}</div>
            <div className="mobile-qr-url-actions">
              <button
                type="button"
                className="mobile-qr-action-btn"
                onClick={handleCopy}
                title="Copy URL"
              >
                {copied ? (
                  <>
                    <Check size={13} className="text-emerald" />
                    <span className="text-emerald">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy size={13} />
                    <span>Copy</span>
                  </>
                )}
              </button>
              <a
                href={mobileUrl}
                target="_blank"
                rel="noreferrer"
                className="mobile-qr-action-btn"
                title="Open in new browser tab"
              >
                <ExternalLink size={13} />
                <span>Test Link</span>
              </a>
            </div>
          </div>

          {/* 3-Step iPhone Instructions */}
          <div className="mobile-qr-steps-card">
            <div className="mobile-qr-steps-header">
              <Wifi size={13} className="text-cyan" />
              <span>QUICK IPHONE SETUP (30 SECONDS)</span>
            </div>

            <div className="mobile-qr-steps-grid">
              <div className="mobile-qr-step-item">
                <div className="step-number">1</div>
                <div className="step-content">
                  <strong>Open iPhone Camera</strong>
                  <p>Make sure your iPhone is connected to the same Wi-Fi. Point camera at the QR code.</p>
                </div>
              </div>

              <div className="mobile-qr-step-item">
                <div className="step-number">2</div>
                <div className="step-content">
                  <strong>Tap the Safari Link</strong>
                  <p>Tap the yellow Safari link banner that appears to open Vaultra in Safari.</p>
                </div>
              </div>

              <div className="mobile-qr-step-item">
                <div className="step-number">3</div>
                <div className="step-content">
                  <strong>Add to Home Screen</strong>
                  <p>
                    Tap <Share2 size={12} className="inline-icon" /> <strong>Share</strong>, scroll down and tap <PlusSquare size={12} className="inline-icon" /> <strong>Add to Home Screen</strong>.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Native PWA Feature Badges */}
          <div className="mobile-qr-features-row">
            <span className="mobile-feature-chip">
              <ShieldCheck size={12} /> Full-Screen Standalone
            </span>
            <span className="mobile-feature-chip">
              <Wifi size={12} /> Real-Time Live WebSockets
            </span>
            <span className="mobile-feature-chip">
              <Smartphone size={12} /> Notch &amp; Dynamic Island Safe
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
