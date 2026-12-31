'use client';

import React, { useState } from 'react';
import { pdf } from '@react-pdf/renderer';
import { NumericFormat } from 'react-number-format';
import { Eye, Download, Share2, X, FileText, Upload, Trash2 } from 'lucide-react';
import type {
  BankStatementAttachment,
  BuyerFinancials,
  BuyerWorkspace,
  LoanProgramTerms,
  WorkspaceProperty,
} from '../../../lib/homebuyer-types';
import {
  calculateCashToClose,
  calculatePropertyPitia,
  DEFAULT_PREAPPROVAL_CONDITIONS,
  evaluatePropertyQualification,
  fmtPct3,
  formatDownPaymentLabel,
} from '../../../lib/homebuyer-engine';
import { PreApprovalPDF } from '../../components/workspace/PreApprovalPDF';
import { buildAcrobatSafePdf } from '../../lib/pdfUtils';
import { uploadWorkspaceBankStatement, deleteWorkspaceBankStatement } from '../../lib/homebuyerService';

interface Props {
  workspace: BuyerWorkspace;
  financials: BuyerFinancials;
  property: WorkspaceProperty;
  initialProgramKey?: 'A' | 'B';
  onClose: () => void;
  onIssued?: () => Promise<void> | void;
  onBankStatementsChanged?: (next: BankStatementAttachment[]) => Promise<void> | void;
}

export default function PreApprovalLetterModal({
  workspace,
  financials,
  property,
  initialProgramKey = 'A',
  onClose,
  onIssued,
  onBankStatementsChanged,
}: Props) {
  const [programKey, setProgramKey] = useState<'A' | 'B'>(initialProgramKey);
  const [purchasePrice, setPurchasePrice] = useState<number>(property.purchasePrice);
  const [includeOrangeFlag, setIncludeOrangeFlag] = useState(
    financials.preApprovalDefaults?.includeOrangeFlag ?? false
  );
  const [contingencyDays, setContingencyDays] = useState(
    financials.preApprovalDefaults?.contingencyDays ?? 15
  );
  const [closingDays, setClosingDays] = useState(financials.preApprovalDefaults?.closingDays ?? 25);
  const [includeAssetsSentence, setIncludeAssetsSentence] = useState(
    financials.preApprovalDefaults?.includeAssetsSentence ?? false
  );
  const [verifiedAssets, setVerifiedAssets] = useState(
    financials.preApprovalDefaults?.verifiedAssetsAmount || financials.totals?.availableFunds || 0
  );
  const [expirationDate, setExpirationDate] = useState(
    financials.preApprovalDefaults?.expirationDate || ''
  );
  const [conditionsText, setConditionsText] = useState(
    (financials.preApprovalDefaults?.customConditions?.length
      ? financials.preApprovalDefaults.customConditions
      : DEFAULT_PREAPPROVAL_CONDITIONS
    ).join('\n')
  );
  const [bankStatements, setBankStatements] = useState<BankStatementAttachment[]>(
    financials.bankStatements || []
  );
  const [selectedStatementIds, setSelectedStatementIds] = useState<string[]>(
    (financials.bankStatements || []).map((b) => b.id)
  );
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);

  const activeProgram: LoanProgramTerms = programKey === 'A' ? workspace.programA : workspace.programB;
  const activeGuardrails =
    programKey === 'A' ? financials.programAGuardrails : financials.programBGuardrails;

  const effectiveProperty: WorkspaceProperty = {
    ...property,
    purchasePrice,
  };

  const pitia = calculatePropertyPitia(effectiveProperty, activeProgram);
  const ctc = calculateCashToClose(effectiveProperty, activeProgram, pitia);
  const qual = evaluatePropertyQualification(
    programKey,
    effectiveProperty,
    activeProgram,
    activeGuardrails,
    financials
  );

  const handleUploadStatement = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const added = await uploadWorkspaceBankStatement(workspace.id, file, file.name, 0, '');
      const next = [...bankStatements, added];
      setBankStatements(next);
      setSelectedStatementIds((prev) => [...prev, added.id]);
      if (onBankStatementsChanged) await onBankStatementsChanged(next);
    } catch (err: any) {
      alert(`Failed to upload attachment: ${err?.message || err}`);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleRemoveStatement = async (bs: BankStatementAttachment) => {
    await deleteWorkspaceBankStatement(bs.storagePath);
    const next = bankStatements.filter((item) => item.id !== bs.id);
    setBankStatements(next);
    setSelectedStatementIds((prev) => prev.filter((id) => id !== bs.id));
    if (onBankStatementsChanged) await onBankStatementsChanged(next);
  };

  const generatePdf = async (mode: 'preview' | 'download' | 'share') => {
    let previewTab: Window | null = null;
    if (mode === 'preview') {
      previewTab = window.open('', '_blank');
      if (previewTab) {
        previewTab.document.write(
          '<html><body style="font-family:sans-serif;text-align:center;padding:50px;"><h2>Generating Team Insider Pre-Approval Letter...</h2></body></html>'
        );
      }
    }

    setGenerating(true);
    try {
      const customConditions = conditionsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const blob = await pdf(
        <PreApprovalPDF
          borrowerNames={workspace.displayName}
          property={effectiveProperty}
          program={activeProgram}
          includeOrangeFlag={includeOrangeFlag}
          contingencyDays={contingencyDays}
          closingDays={closingDays}
          customConditions={customConditions}
          includeAssetsSentence={includeAssetsSentence}
          assetsAmount={verifiedAssets}
          expirationDate={expirationDate || undefined}
        />
      ).toBlob();

      const selectedAttachments = selectedStatementIds
        .map((id) => bankStatements.find((b) => b.id === id))
        .filter((bs): bs is BankStatementAttachment => Boolean(bs && bs.fileUrl))
        .map((bs) => ({ fileName: bs.fileName, fileUrl: bs.fileUrl }));

      let finalBlob: Blob;
      try {
        finalBlob = await buildAcrobatSafePdf(blob, selectedAttachments);
      } catch (mergeErr: any) {
        console.error('Attachment merge warning:', mergeErr);
        alert(
          `Could not merge one of the bank statements (${mergeErr?.message || 'error'}). Generating letter without attachments.`
        );
        finalBlob = await buildAcrobatSafePdf(blob, []);
      }

      const safeClient = (workspace.displayName || 'Client').replace(/[^a-zA-Z0-9 _&-]/g, '').trim();
      const fileName = `Pre-Approval Letter - ${safeClient} - $${Math.round(purchasePrice).toLocaleString('en-US')}.pdf`;

      if (mode === 'preview') {
        const url = URL.createObjectURL(finalBlob);
        if (previewTab) previewTab.location.href = url;
        else window.open(url, '_blank');
      } else if (mode === 'share') {
        const file = new File([finalBlob], fileName, { type: 'application/pdf' });
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `Pre-Approval Letter — ${workspace.displayName}`,
            text: `Attached is the Team Insider Pre-Approval Letter for ${workspace.displayName} (${effectiveProperty.address}).`,
            files: [file],
          });
        } else {
          const url = URL.createObjectURL(finalBlob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        if (onIssued) await onIssued();
      } else {
        const url = URL.createObjectURL(finalBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        if (onIssued) await onIssued();
      }
    } catch (err: any) {
      if (previewTab) previewTab.close();
      alert(`Failed to generate Pre-Approval PDF: ${err?.message || err}`);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(6, 10, 45, 0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '720px',
          maxHeight: '92vh',
          overflowY: 'auto',
          padding: '1.5rem',
          boxShadow: '0 24px 60px rgba(6,10,45,0.28)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={22} color="#0468E9" />
            <div>
              <h3 style={{ margin: 0, fontSize: '1.2rem' }}>Team Insider Pre-Approval Letter</h3>
              <p style={{ margin: 0, fontSize: '0.85rem', color: '#475569' }}>
                {workspace.displayName} — {property.address}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#64748b' }}
            aria-label="Close"
          >
            <X size={22} />
          </button>
        </div>

        {/* Program Toggle & Price Override */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
          <button
            type="button"
            onClick={() => setProgramKey('A')}
            style={{
              padding: '0.75rem',
              borderRadius: '10px',
              border: programKey === 'A' ? '2px solid #0468E9' : '1px solid #cbd5e1',
              background: programKey === 'A' ? '#eff6ff' : '#fff',
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0468E9' }}>PROGRAM A</div>
            <div style={{ fontWeight: 600, color: '#0f172a' }}>{workspace.programA.label}</div>
            <div style={{ fontSize: '0.8rem', color: '#475569' }}>
              {formatDownPaymentLabel(workspace.programA)} down · {fmtPct3(workspace.programA.noteRate)}
              {workspace.programA.noteRateUpdatedAt ? ` (${workspace.programA.noteRateUpdatedAt})` : ''}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setProgramKey('B')}
            style={{
              padding: '0.75rem',
              borderRadius: '10px',
              border: programKey === 'B' ? '2px solid #0468E9' : '1px solid #cbd5e1',
              background: programKey === 'B' ? '#eff6ff' : '#fff',
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0468E9' }}>PROGRAM B</div>
            <div style={{ fontWeight: 600, color: '#0f172a' }}>{workspace.programB.label}</div>
            <div style={{ fontSize: '0.8rem', color: '#475569' }}>
              {formatDownPaymentLabel(workspace.programB)} down · {fmtPct3(workspace.programB.noteRate)}
              {workspace.programB.noteRateUpdatedAt ? ` (${workspace.programB.noteRateUpdatedAt})` : ''}
            </div>
          </button>
        </div>

        {/* Live Underwriting Snapshot */}
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '0.9rem 1rem',
            marginBottom: '1rem',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: '0.75rem',
          }}
        >
          <div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>
              Loan Amount ({fmtPct3(pitia.ltv)} LTV)
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
              ${Math.round(pitia.finalLoanAmount).toLocaleString()}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>
              Monthly PITIA
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
              ${Math.round(pitia.totalMonthlyPITIA).toLocaleString()}/mo
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>
              Cash to Close
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
              ${Math.round(ctc.totalCashToClose).toLocaleString()}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>
              Back-End DTI / Fit
            </div>
            <div
              style={{
                fontSize: '1.05rem',
                fontWeight: 700,
                color:
                  qual.overallLevel === 'fits'
                    ? '#15803d'
                    : qual.overallLevel === 'review'
                    ? '#b45309'
                    : '#b91c1c',
              }}
            >
              {fmtPct3(qual.backEndDti)} ({qual.overallLevel.toUpperCase()})
            </div>
          </div>
        </div>

        {/* Letter Controls */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600 }}>
            Offer / Purchase Price ($)
            <NumericFormat
              thousandSeparator=","
              decimalScale={0}
              allowNegative={false}
              isAllowed={({ floatValue }) => floatValue === undefined || floatValue <= 99999999}
              value={purchasePrice || ''}
              onValueChange={(vals) => setPurchasePrice(vals.floatValue || 0)}
              placeholder="950,000"
              style={{
                width: '100%',
                marginTop: '4px',
                padding: '0.55rem 0.7rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
              }}
            />
          </label>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600 }}>
            Valid Through (Optional)
            <input
              type="date"
              value={expirationDate}
              onChange={(e) => setExpirationDate(e.target.value)}
              style={{
                width: '100%',
                marginTop: '4px',
                padding: '0.55rem 0.7rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
              }}
            />
          </label>
        </div>

        {/* Orange Flag */}
        <div
          style={{
            padding: '0.85rem',
            borderRadius: '10px',
            background: '#fff7ed',
            border: '1px solid #fed7aa',
            marginBottom: '0.75rem',
          }}
        >
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, color: '#c2410c', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeOrangeFlag}
              onChange={(e) => setIncludeOrangeFlag(e.target.checked)}
            />
            Add Orange Flag (Fast Contingency / Closing Badge)
          </label>
          {includeOrangeFlag && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginTop: '0.65rem' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                Loan Contingency (Days)
                <input
                  type="number"
                  value={contingencyDays}
                  onChange={(e) => setContingencyDays(Number(e.target.value) || 0)}
                  style={{ width: '100%', marginTop: '4px', padding: '0.45rem', borderRadius: '6px', border: '1px solid #fdba74' }}
                />
              </label>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                Closing (Days)
                <input
                  type="number"
                  value={closingDays}
                  onChange={(e) => setClosingDays(Number(e.target.value) || 0)}
                  style={{ width: '100%', marginTop: '4px', padding: '0.45rem', borderRadius: '6px', border: '1px solid #fdba74' }}
                />
              </label>
            </div>
          )}
        </div>

        {/* Verified Assets Sentence */}
        <div
          style={{
            padding: '0.85rem',
            borderRadius: '10px',
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            marginBottom: '0.75rem',
          }}
        >
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, color: '#15803d', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeAssetsSentence}
              onChange={(e) => setIncludeAssetsSentence(e.target.checked)}
            />
            Include Verified Assets / Reserves Sentence
          </label>
          {includeAssetsSentence && (
            <label style={{ display: 'block', marginTop: '0.6rem', fontSize: '0.82rem', fontWeight: 600 }}>
              Verified Assets / Reserves Amount ($)
              <input
                type="number"
                value={verifiedAssets}
                onChange={(e) => setVerifiedAssets(Number(e.target.value) || 0)}
                style={{ width: '100%', marginTop: '4px', padding: '0.45rem', borderRadius: '6px', border: '1px solid #86efac' }}
              />
            </label>
          )}
        </div>

        {/* Bank Statements Merge */}
        <div
          style={{
            padding: '0.85rem',
            borderRadius: '10px',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            marginBottom: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Merge Proof-of-Funds / Bank Statements (Optional)</span>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#0468E9',
                cursor: 'pointer',
              }}
            >
              <Upload size={14} /> {uploading ? 'Uploading...' : 'Upload PDF/Image'}
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={handleUploadStatement}
                disabled={uploading}
                style={{ display: 'none' }}
              />
            </label>
          </div>
          {bankStatements.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>No statements uploaded for this client yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {bankStatements.map((bs) => (
                <div key={bs.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={selectedStatementIds.includes(bs.id)}
                      onChange={(e) =>
                        setSelectedStatementIds((prev) =>
                          e.target.checked ? [...prev, bs.id] : prev.filter((id) => id !== bs.id)
                        )
                      }
                    />
                    {bs.fileName}
                  </label>
                  <button
                    type="button"
                    onClick={() => handleRemoveStatement(bs)}
                    style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                    title="Delete attachment"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Conditions */}
        <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '1rem' }}>
          Pre-Approval Conditions (one per line)
          <textarea
            rows={5}
            value={conditionsText}
            onChange={(e) => setConditionsText(e.target.value)}
            style={{
              width: '100%',
              marginTop: '4px',
              padding: '0.6rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.82rem',
              lineHeight: 1.45,
            }}
          />
        </label>

        {/* Action Buttons */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', justifyContent: 'flex-end' }}>
          <button
            type="button"
            disabled={generating}
            onClick={() => generatePdf('preview')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '0.65rem 1.1rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#fff',
              color: '#0f172a',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Eye size={16} /> Preview PDF
          </button>
          <button
            type="button"
            disabled={generating}
            onClick={() => generatePdf('download')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '0.65rem 1.1rem',
              borderRadius: '8px',
              border: 'none',
              background: '#060A2D',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Download size={16} /> {generating ? 'Generating...' : 'Download & Mark Issued'}
          </button>
          <button
            type="button"
            disabled={generating}
            onClick={() => generatePdf('share')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '0.65rem 1.1rem',
              borderRadius: '8px',
              border: 'none',
              background: '#0468E9',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Share2 size={16} /> Share PDF
          </button>
        </div>
      </div>
    </div>
  );
}
