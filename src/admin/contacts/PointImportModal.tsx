'use client';

import React, { useState } from 'react';
import type { UnlockedVault } from '../../lib/crmCrypto';
import {
  parsePointWorkbook,
  type PointImportStats,
} from '../../lib/crmPointParser';
import { bulkImportContacts } from '../../lib/crmService';
import { crmStyles } from './crmStyles';

interface PointImportModalProps {
  isOpen: boolean;
  vault: UnlockedVault | null;
  userEmail: string;
  onOpenVault: () => void;
  onClose: () => void;
  onImportComplete: () => void;
}

export default function PointImportModal({
  isOpen,
  vault,
  userEmail,
  onOpenVault,
  onClose,
  onImportComplete,
}: PointImportModalProps) {
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [fileName, setFileName] = useState('');
  const [previewStats, setPreviewStats] = useState<PointImportStats | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [pct, setPct] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  if (!isOpen) return null;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setDone(false);
    setPreviewStats(null);
    setBusy(true);
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      setFileBuffer(buf);
      // Fast dry-run parse (without encrypting yet) to show exact stats
      const res = await parsePointWorkbook(buf, null, {
        updatedBy: userEmail,
        onProgress: (m, p) => {
          setStatusMsg(m);
          setPct(p);
        },
      });
      setPreviewStats(res.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse Excel workbook.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpload = async () => {
    if (!fileBuffer) return;
    if (!vault) {
      setError('Unlock your local SSN Vault key file first so SSNs are encrypted with AES-256-GCM before upload.');
      return;
    }
    setBusy(true);
    setError('');
    setDone(false);
    try {
      const parsed = await parsePointWorkbook(fileBuffer, vault, {
        updatedBy: userEmail,
        onProgress: (m, p) => {
          setStatusMsg(m);
          setPct(Math.round(p * 0.45));
        },
      });
      await bulkImportContacts(
        parsed.contacts,
        {
          totalRows: parsed.stats.totalRows,
          totalHouseholds: parsed.stats.totalHouseholds,
        },
        userEmail,
        (m, p) => {
          setStatusMsg(m);
          setPct(45 + Math.round(p * 0.55));
        }
      );
      setDone(true);
      onImportComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={crmStyles.modalBackdrop} onClick={busy ? undefined : onClose}>
      <div
        style={{ ...crmStyles.modalBox, maxWidth: '720px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem', color: '#060A2D' }}>
            Import Point Database Backup (.xlsx)
          </h2>
          <button type="button" style={crmStyles.btnSecondary} disabled={busy} onClick={onClose}>
            Close
          </button>
        </div>

        <p style={{ marginTop: 0, fontSize: '0.88rem', color: '#475569', lineHeight: 1.55 }}>
          Select <code>Point - 2026 Entire Database backup.xlsx</code>. Grouping, agent normalization
          (assigning all <code>/DS</code> and <code>/DRN</code> LOA files to <strong>David Sider</strong>),
          and <strong>AES-256-GCM SSN encryption</strong> all happen locally in your browser before
          uploading to Firestore.
        </p>

        {!vault ? (
          <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '10px', padding: '0.85rem 1rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '0.86rem', color: '#92400E' }}>
              <strong>SSN Vault is locked.</strong> Generate or unlock your local key file first so SSNs are encrypted during import.
            </div>
            <button type="button" style={crmStyles.btnAccent} onClick={onOpenVault}>
              Unlock / Create Vault Key
            </button>
          </div>
        ) : (
          <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '10px', padding: '0.65rem 1rem', marginBottom: '1rem', fontSize: '0.84rem', color: '#166534' }}>
            Vault unlocked with key <strong>{vault.keyId}</strong> — SSNs will be encrypted with AES-256-GCM before upload.
          </div>
        )}

        <div style={{ marginBottom: '1rem' }}>
          <label style={crmStyles.label}>Select Point Excel Backup (.xlsx)</label>
          <input
            type="file"
            accept=".xlsx,.xls"
            disabled={busy}
            onChange={handleFileSelect}
            style={{ fontSize: '0.9rem' }}
          />
          {fileName && (
            <div style={{ marginTop: '0.35rem', fontSize: '0.82rem', color: '#475569' }}>
              File: <strong>{fileName}</strong>
            </div>
          )}
        </div>

        {busy && (
          <div style={{ marginBottom: '1rem' }}>
            <div style={{ fontSize: '0.84rem', color: '#334155', marginBottom: '0.35rem' }}>
              {statusMsg} ({pct}%)
            </div>
            <div style={{ height: '8px', background: '#E2E8F0', borderRadius: '999px', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${pct}%`,
                  height: '100%',
                  background: '#060A2D',
                  transition: 'width 0.2s ease',
                }}
              />
            </div>
          </div>
        )}

        {previewStats && (
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '10px', padding: '1rem', marginBottom: '1rem' }}>
            <h4 style={{ margin: '0 0 0.75rem', color: '#060A2D' }}>Dry-Run Preview Summary</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem', marginBottom: '0.9rem' }}>
              <div>
                <div style={{ fontSize: '0.74rem', color: '#64748B' }}>Total Rows</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{previewStats.totalRows.toLocaleString()}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.74rem', color: '#64748B' }}>Households Grouped</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0369A1' }}>{previewStats.totalHouseholds.toLocaleString()}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.74rem', color: '#64748B' }}>Funded / Unfunded</div>
                <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                  {previewStats.fundedRows.toLocaleString()} / {previewStats.unfundedRows.toLocaleString()}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.74rem', color: '#64748B' }}>Unique Properties</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{previewStats.uniqueProperties.toLocaleString()}</div>
              </div>
            </div>

            <div style={{ fontSize: '0.82rem', color: '#475569', marginBottom: '0.65rem' }}>
              Single: <strong>{previewStats.singleHouseholds}</strong> · Couples:{' '}
              <strong>{previewStats.coupleHouseholds}</strong> · 3+ SSN clusters flagged for review:{' '}
              <strong>{previewStats.multiMemberClusters}</strong> · Rows without SSN:{' '}
              <strong>{previewStats.rowsWithoutSsn}</strong> · Fund dates:{' '}
              <strong>{previewStats.earliestFundDate}</strong> to <strong>{previewStats.latestFundDate}</strong>
            </div>

            <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              Top Normalized Lead Loan Officers:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {previewStats.agentCounts.slice(0, 12).map((a) => (
                <span key={a.agent} style={crmStyles.badge}>
                  {a.agent}: {a.householdCount} hh ({a.loanCount} loans)
                </span>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div style={{ color: '#B91C1C', background: '#FEF2F2', padding: '0.65rem 0.85rem', borderRadius: '8px', marginBottom: '1rem', fontSize: '0.86rem' }}>
            {error}
          </div>
        )}

        {done && (
          <div style={{ color: '#166534', background: '#F0FDF4', border: '1px solid #BBF7D0', padding: '0.75rem', borderRadius: '8px', marginBottom: '1rem', fontSize: '0.88rem', fontWeight: 600 }}>
            Successfully encrypted and imported all {previewStats?.totalHouseholds.toLocaleString()} households into Firestore!
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
          <button type="button" style={crmStyles.btnSecondary} disabled={busy} onClick={onClose}>
            {done ? 'Close & View Contacts' : 'Cancel'}
          </button>
          {previewStats && !done && (
            <button
              type="button"
              style={crmStyles.btnPrimary}
              disabled={busy || !vault}
              onClick={handleUpload}
            >
              {busy ? 'Encrypting & Uploading…' : `Encrypt & Import ${previewStats.totalHouseholds.toLocaleString()} Households`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
