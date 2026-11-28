import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Download,
  CheckCircle2,
  Archive,
  Lock,
  X,
  RefreshCw,
  Plus,
  Key,
  Check
} from 'lucide-react';
import {
  fetchTaxVaultArchives,
  archiveTaxVaultPack,
  verifyTaxVaultPack,
  signOffTaxVaultPack,
  getTaxVaultDownloadUrl,
  TaxVaultArchiveEntry
} from '../../utils/api';
import { formatCurrency } from '../../utils/formatters';
import './TaxAuditVaultDrawer.css';

interface TaxAuditVaultDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentFy?: string;
  accountId?: string;
}

export const TaxAuditVaultDrawer: React.FC<TaxAuditVaultDrawerProps> = ({
  isOpen,
  onClose,
  currentFy = '2024-25',
  accountId = 'ALL'
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [archives, setArchives] = useState<TaxVaultArchiveEntry[]>([]);
  const [archiving, setArchiving] = useState<boolean>(false);
  const [verificationMap, setVerificationMap] = useState<Record<string, { verified: boolean; loading: boolean }>>({});
  const [selectedArchiveForSignOff, setSelectedArchiveForSignOff] = useState<string | null>(null);
  const [signOffNote, setSignOffNote] = useState<string>('');
  const [signOffName, setSignOffName] = useState<string>('Senior Tax Auditor');

  const loadArchives = () => {
    setLoading(true);
    fetchTaxVaultArchives(accountId)
      .then(res => {
        setArchives(res.archives || []);
      })
      .catch(err => {
        console.error('Failed to load tax vault archives:', err);
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    if (isOpen) {
      loadArchives();
    }
  }, [isOpen, accountId]);

  if (!isOpen) return null;

  const handleArchiveCurrent = async () => {
    setArchiving(true);
    try {
      await archiveTaxVaultPack(currentFy, accountId);
      loadArchives();
    } catch (err) {
      console.error('Failed to archive tax pack:', err);
    } finally {
      setArchiving(false);
    }
  };

  const handleVerify = async (archiveId: string) => {
    setVerificationMap(prev => ({ ...prev, [archiveId]: { verified: false, loading: true } }));
    try {
      const res = await verifyTaxVaultPack(archiveId);
      setVerificationMap(prev => ({ ...prev, [archiveId]: { verified: res.verified, loading: false } }));
    } catch (err) {
      setVerificationMap(prev => ({ ...prev, [archiveId]: { verified: false, loading: false } }));
    }
  };

  const handleSignOffSubmit = async (archiveId: string) => {
    if (!signOffNote.trim()) return;
    try {
      await signOffTaxVaultPack(archiveId, signOffNote, signOffName);
      setSelectedArchiveForSignOff(null);
      setSignOffNote('');
      loadArchives();
    } catch (err) {
      console.error('Failed to sign off archive:', err);
    }
  };

  return (
    <div className="tax-vault-overlay">
      <div role="presentation" className="tax-vault-backdrop" onClick={onClose} />
      <div className="tax-vault-drawer">
        {/* Header */}
        <div className="tax-vault-header">
          <div className="tax-vault-header-title">
            <div className="tax-vault-icon-badge">
              <Lock size={18} className="text-emerald-400" />
            </div>
            <div>
              <h3>Tax Audit Vault &amp; Historical Archive</h3>
              <p className="tax-vault-subtitle">
                Immutable, versioned storage of signed ITR audit packs with SHA-256 integrity verification.
              </p>
            </div>
          </div>

          <div className="tax-vault-header-actions">
            <button
              className="tax-vault-btn-archive"
              onClick={handleArchiveCurrent}
              disabled={archiving}
              title="Archive current FY statement to vault"
            >
              {archiving ? (
                <RefreshCw size={14} className="tax-vault-spin" />
              ) : (
                <Plus size={14} />
              )}
              <span>Archive FY {currentFy}</span>
            </button>

            <button className="tax-vault-close-btn" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="tax-vault-content">
          {loading ? (
            <div className="tax-vault-loading">
              <RefreshCw size={24} className="tax-vault-spin text-emerald-400" />
              <span>Accessing local tax vault repository...</span>
            </div>
          ) : archives.length === 0 ? (
            <div className="tax-vault-empty">
              <Archive size={36} className="text-zinc-600" />
              <p>No tax audit packs archived yet.</p>
              <button className="tax-vault-btn-secondary" onClick={handleArchiveCurrent}>
                Archive Current FY {currentFy} Pack
              </button>
            </div>
          ) : (
            <div className="tax-vault-list">
              {archives.map(item => {
                const isVerifying = verificationMap[item.archive_id]?.loading;
                const isVerified = verificationMap[item.archive_id]?.verified;

                return (
                  <div key={item.archive_id} className="tax-vault-card">
                    {/* Card Top */}
                    <div className="tax-vault-card-header">
                      <div className="tax-vault-card-identity">
                        <span className="tax-vault-fy-badge">FY {item.financial_year}</span>
                        <span className="tax-vault-ay-badge">{item.assessment_year}</span>
                        <span className="tax-vault-account-badge">Vault: {item.account_id}</span>
                      </div>

                      <div className="tax-vault-card-actions">
                        <a
                          href={getTaxVaultDownloadUrl(item.archive_id)}
                          download={item.zip_filename}
                          className="tax-vault-action-download"
                          title="Download immutable ZIP filing pack"
                        >
                          <Download size={13} />
                          <span>Download ZIP ({Math.round(item.file_size_bytes / 1024)} KB)</span>
                        </a>
                      </div>
                    </div>

                    {/* Filing Metrics */}
                    <div className="tax-vault-metrics-grid">
                      <div className="tax-vault-metric">
                        <span className="tax-vault-metric-lbl">Gross Gains</span>
                        <span className="tax-vault-metric-val">{formatCurrency(item.total_gross_gains)}</span>
                      </div>
                      <div className="tax-vault-metric">
                        <span className="tax-vault-metric-lbl">Total Tax</span>
                        <span className="tax-vault-metric-val text-emerald-400">{formatCurrency(item.total_tax_payable)}</span>
                      </div>
                      <div className="tax-vault-metric">
                        <span className="tax-vault-metric-lbl">Taxpayers</span>
                        <span className="tax-vault-metric-val">{item.taxpayers_count} PANs</span>
                      </div>
                      <div className="tax-vault-metric">
                        <span className="tax-vault-metric-lbl">AIS Score</span>
                        <span className="tax-vault-metric-val text-blue-400">{item.ais_readiness_score}%</span>
                      </div>
                    </div>

                    {/* Checksum & Integrity Badge */}
                    <div className="tax-vault-hash-row">
                      <div className="tax-vault-hash-info">
                        <Key size={13} className="text-zinc-500" />
                        <span className="tax-vault-hash-label">SHA-256:</span>
                        <code className="tax-vault-hash-code" title={item.sha256_checksum}>
                          {item.sha256_checksum.slice(0, 16)}...{item.sha256_checksum.slice(-8)}
                        </code>
                      </div>

                      <button
                        className={`tax-vault-verify-btn ${isVerified ? 'verified' : ''}`}
                        onClick={() => handleVerify(item.archive_id)}
                        disabled={isVerifying}
                      >
                        {isVerifying ? (
                          <>
                            <RefreshCw size={11} className="tax-vault-spin" />
                            <span>Verifying...</span>
                          </>
                        ) : isVerified ? (
                          <>
                            <CheckCircle2 size={12} className="text-emerald-400" />
                            <span>Verified Tamper-Free</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck size={12} />
                            <span>Verify Hash</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Sign-Off & Audit Trail */}
                    <div className="tax-vault-signoff-row">
                      <div className="tax-vault-signoff-text">
                        <span className="tax-vault-signoff-badge">
                          <Check size={11} /> {item.is_signed_off ? 'Signed Off' : 'Pending Sign-Off'}
                        </span>
                        <span className="tax-vault-signoff-note">
                          "{item.sign_off_note || 'Verified under Section 55(2)(ac)'}" - <em>{item.sign_off_by || 'Auditor'}</em>
                        </span>
                      </div>

                      <button
                        className="tax-vault-signoff-toggle-btn"
                        onClick={() => setSelectedArchiveForSignOff(
                          selectedArchiveForSignOff === item.archive_id ? null : item.archive_id
                        )}
                      >
                        Edit Note
                      </button>
                    </div>

                    {/* Sign-off Edit Form */}
                    {selectedArchiveForSignOff === item.archive_id && (
                      <div className="tax-vault-signoff-form">
                        <input
                          type="text"
                          placeholder="Chartered Accountant Name / Firm..."
                          value={signOffName}
                          onChange={(e) => setSignOffName(e.target.value)}
                          className="tax-vault-input"
                        />
                        <textarea
                          placeholder="Audit verification sign-off note (e.g. Form 16A verified, Section 112A ₹1.25L utilized)..."
                          value={signOffNote}
                          onChange={(e) => setSignOffNote(e.target.value)}
                          className="tax-vault-textarea"
                          rows={2}
                        />
                        <div className="tax-vault-form-actions">
                          <button
                            className="tax-vault-btn-primary"
                            onClick={() => handleSignOffSubmit(item.archive_id)}
                          >
                            Save Audit Sign-Off
                          </button>
                          <button
                            className="tax-vault-btn-ghost"
                            onClick={() => setSelectedArchiveForSignOff(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
