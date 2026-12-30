'use client';

import React, { useMemo, useState } from 'react';
import {
  normalizeLoanOfficer,
  PUBLIC_CONFIG,
} from '../../lib/clientInterviewConfig';
import {
  LOAN_OFFICERS,
  LOAN_TYPES,
  type LoanOfficerOption,
  type LoanTypeOption,
} from '../../lib/clientInterviewTypes';
import type {
  CrmContact,
  CrmPerson,
  CrmTransaction,
} from '../../lib/crmTypes';
import { crmStyles, fmtCurrency } from './crmStyles';

interface ReviewLinkModalProps {
  contact: CrmContact;
  member: CrmPerson;
  onClose: () => void;
  onLogSentActivity: (details: {
    borrowerFullName: string;
    firstName: string;
    loanOfficer: LoanOfficerOption;
    loanType: LoanTypeOption;
    url: string;
    channel: 'link' | 'sms' | 'email';
  }) => Promise<void>;
}

function findLatestFundedTransaction(contact: CrmContact): CrmTransaction | null {
  const txs = contact.transactions || [];
  const funded = txs.filter((t) => t.status === 'funded');
  if (funded.length === 0) return null;
  return [...funded].sort((a, b) =>
    (b.fundDate || b.applicationDate || '').localeCompare(
      a.fundDate || a.applicationDate || ''
    )
  )[0];
}

function suggestLoanType(
  contact: CrmContact,
  latestTx: CrmTransaction | null
): LoanTypeOption {
  if (!latestTx) return '';
  const combined = `${latestTx.loanCategory || ''} ${latestTx.program || ''} ${latestTx.notes || ''}`.toLowerCase();
  if (
    latestTx.loanCategory === 'HELOC' ||
    latestTx.loanCategory === '2nd TD' ||
    /\b(heloc|2nd|second|equity line)\b/i.test(combined)
  ) {
    return 'HELOC / 2nd';
  }
  const linkedProp = (contact.properties || []).find(
    (p) => p.id === latestTx.propertyId
  );
  if (linkedProp?.occupancy === 'investment' || /\binvest(ment|or)?\b/i.test(combined)) {
    return 'Investment Property';
  }
  if (/\bpurch(ase)?\b/i.test(combined)) {
    return 'Purchase';
  }
  if (/\b(refi|refinance|cash[- ]?out|rate\s*(&|and)\s*term)\b/i.test(combined)) {
    return 'Refinance';
  }
  return '';
}

export default function ReviewLinkModal({
  contact,
  member,
  onClose,
  onLogSentActivity,
}: ReviewLinkModalProps) {
  const latestTx = useMemo(() => findLatestFundedTransaction(contact), [contact]);

  const initialFirstName = (member.nickname?.trim() || member.firstName || '').trim();
  const borrowerFullName =
    `${member.firstName || ''} ${member.lastName || ''}`.trim() ||
    initialFirstName ||
    contact.displayName;
  const borrowerEmail = (member.emails || []).find((e) => e.trim()) || '';
  const borrowerPhone = (member.phones || []).find((p) => p.trim()) || '';

  const [firstName, setFirstName] = useState(initialFirstName);
  const [loanOfficer, setLoanOfficer] = useState<LoanOfficerOption>(() =>
    normalizeLoanOfficer(contact.primaryAgent || latestTx?.agent || '')
  );
  const [loanType, setLoanType] = useState<LoanTypeOption>(() =>
    suggestLoanType(contact, latestTx)
  );
  const [confirmed, setConfirmed] = useState(false);
  const [logToActivity, setLogToActivity] = useState(true);
  const [activityLogged, setActivityLogged] = useState(false);
  const [loggingBusy, setLoggingBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'link' | 'sms' | null>(null);

  const generatedUrl = useMemo(() => {
    const base = `${PUBLIC_CONFIG.websiteUrl.replace(/\/$/, '')}${PUBLIC_CONFIG.reviewPagePath}`;
    const params = new URLSearchParams();
    if (firstName.trim()) params.set('name', firstName.trim());
    const shortLo =
      loanOfficer === 'Rakesh Jain'
        ? 'Rakesh'
        : loanOfficer === 'David Sider'
        ? 'David'
        : 'Team Insider';
    params.set('lo', shortLo);
    if (loanType) params.set('type', loanType);
    return `${base}?${params.toString()}`;
  }, [firstName, loanOfficer, loanType]);

  const smsText = useMemo(() => {
    const greeting = firstName.trim() ? `Hi ${firstName.trim()}!` : 'Hi there!';
    const loName =
      loanOfficer === 'Team Insider' ? 'our team' : loanOfficer.split(' ')[0];
    return `${greeting} Congratulations again on your closing! Would you mind taking 2 minutes to chat with our quick Insider Mortgage feedback bot about your experience with ${loName}? ${generatedUrl}`;
  }, [firstName, loanOfficer, generatedUrl]);

  const mailtoHref = useMemo(() => {
    const subject = 'Quick 2-Minute Check-In — Insider Mortgage';
    const greeting = firstName.trim() ? `Hi ${firstName.trim()},` : 'Hi there,';
    const signOff =
      loanOfficer === 'Team Insider' ? 'Team Insider Mortgage' : `${loanOfficer}\nInsider Mortgage`;
    const body = `${greeting}\n\nCongratulations again on your closing! We'd love to hear how your loan experience went.\n\nWhen you have 2 minutes, click the link below to chat with our quick Insider Mortgage feedback bot (it will ask you just a few easy questions):\n${generatedUrl}\n\nThank you so much,\n${signOff}`;
    return `mailto:${encodeURIComponent(borrowerEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }, [borrowerEmail, firstName, loanOfficer, generatedUrl]);

  const canConfirm = Boolean(loanOfficer && loanType);

  const maybeLogActivity = async (channel: 'link' | 'sms' | 'email') => {
    if (!logToActivity || activityLogged || loggingBusy) return;
    setLoggingBusy(true);
    try {
      await onLogSentActivity({
        borrowerFullName,
        firstName: firstName.trim() || borrowerFullName,
        loanOfficer,
        loanType,
        url: generatedUrl,
        channel,
      });
      setActivityLogged(true);
    } finally {
      setLoggingBusy(false);
    }
  };

  const copyToClipboard = async (key: 'link' | 'sms', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2200);
    await maybeLogActivity(key);
  };

  return (
    <div style={crmStyles.modalBackdrop} onClick={onClose}>
      <div
        style={{ ...crmStyles.modalBox, maxWidth: '540px', padding: '1.5rem' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '0.75rem',
            marginBottom: '1rem',
            paddingBottom: '0.85rem',
            borderBottom: '1px solid #E2E8F0',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: '#B45309',
                marginBottom: '0.2rem',
              }}
            >
              Client Review Link Generator
            </div>
            <h3 style={{ margin: 0, color: '#060A2D', fontSize: '1.15rem' }}>
              Review Link for {borrowerFullName}
            </h3>
            <div style={{ fontSize: '0.8rem', color: '#64748B', marginTop: '0.2rem' }}>
              {borrowerEmail || 'No email on file'}
              {borrowerPhone ? ` · ${borrowerPhone}` : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              ...crmStyles.btnSecondary,
              padding: '0.3rem 0.65rem',
              fontSize: '0.8rem',
            }}
          >
            Close
          </button>
        </div>

        {/* Step 1: Confirm Details */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div>
            <label style={crmStyles.label}>Borrower First Name (shown in greeting)</label>
            <input
              style={crmStyles.input}
              value={firstName}
              placeholder="e.g., Steve"
              onChange={(e) => {
                setFirstName(e.target.value);
                setConfirmed(false);
              }}
            />
          </div>

          <div>
            <label style={crmStyles.label}>
              1. Confirm Lead Agent <span style={{ color: '#B91C1C' }}>*</span>
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem' }}>
              {LOAN_OFFICERS.map((officer) => {
                const active = loanOfficer === officer;
                return (
                  <button
                    key={officer}
                    type="button"
                    onClick={() => {
                      setLoanOfficer(officer);
                      setConfirmed(false);
                    }}
                    style={{
                      padding: '0.55rem 0.6rem',
                      borderRadius: '8px',
                      border: active ? '2px solid #0468E9' : '1px solid #CBD5E1',
                      background: active ? '#EFF6FF' : '#FFFFFF',
                      color: active ? '#060A2D' : '#334155',
                      fontWeight: active ? 700 : 500,
                      fontSize: '0.84rem',
                      cursor: 'pointer',
                    }}
                  >
                    {officer}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label style={crmStyles.label}>
              2. Confirm Type of Mortgage <span style={{ color: '#B91C1C' }}>*</span>
            </label>
            {latestTx && (
              <div
                style={{
                  fontSize: '0.76rem',
                  color: '#475569',
                  background: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  borderRadius: '7px',
                  padding: '0.4rem 0.65rem',
                  marginBottom: '0.45rem',
                }}
              >
                <strong>Latest funded loan:</strong>{' '}
                {[
                  latestTx.loanCategory,
                  latestTx.program,
                  latestTx.loanAmount ? fmtCurrency(latestTx.loanAmount) : '',
                  latestTx.fundDate ? `Funded ${latestTx.fundDate}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.45rem' }}>
              {LOAN_TYPES.map((type) => {
                const active = loanType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setLoanType(type);
                      setConfirmed(false);
                    }}
                    style={{
                      padding: '0.55rem 0.7rem',
                      borderRadius: '8px',
                      border: active ? '2px solid #0468E9' : '1px solid #CBD5E1',
                      background: active ? '#EFF6FF' : '#FFFFFF',
                      color: active ? '#060A2D' : '#334155',
                      fontWeight: active ? 700 : 500,
                      fontSize: '0.85rem',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
            {!loanType && (
              <div style={{ fontSize: '0.76rem', color: '#B45309', marginTop: '0.35rem' }}>
                Select the mortgage type above to confirm and generate the link.
              </div>
            )}
          </div>

          {!confirmed ? (
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => setConfirmed(true)}
              style={{
                ...crmStyles.btnPrimary,
                width: '100%',
                padding: '0.75rem 1rem',
                fontSize: '0.92rem',
                background: canConfirm ? '#EFB51E' : '#E2E8F0',
                color: canConfirm ? '#060A2D' : '#94A3B8',
                fontWeight: 700,
                cursor: canConfirm ? 'pointer' : 'not-allowed',
              }}
            >
              Confirm Lead Agent &amp; Mortgage Type → Generate Link
            </button>
          ) : (
            <div
              style={{
                marginTop: '0.2rem',
                padding: '1rem',
                borderRadius: '10px',
                background: '#F8FAFC',
                border: '1.5px solid #0468E9',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
              >
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#060A2D' }}>
                  ✓ Ready to Send ({firstName.trim() || 'Borrower'} · {loanOfficer} · {loanType})
                </span>
                <a
                  href={generatedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: '0.78rem', fontWeight: 600, color: '#0468E9' }}
                >
                  Preview ↗
                </a>
              </div>

              <code
                style={{
                  display: 'block',
                  padding: '0.55rem 0.7rem',
                  borderRadius: '8px',
                  background: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  fontSize: '0.8rem',
                  color: '#0F172A',
                  wordBreak: 'break-all',
                }}
              >
                {generatedUrl}
              </code>

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  fontSize: '0.8rem',
                  color: '#334155',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={logToActivity}
                  onChange={(e) => setLogToActivity(e.target.checked)}
                />
                <span>
                  Log in Notes &amp; Activity when copied or emailed
                  {activityLogged ? ' (✓ Logged)' : ''}
                </span>
              </label>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => void copyToClipboard('link', generatedUrl)}
                  style={{
                    ...crmStyles.btnPrimary,
                    flex: '1 1 130px',
                    background: '#060A2D',
                  }}
                >
                  {copiedKey === 'link' ? '✓ Copied Link' : 'Copy Link'}
                </button>

                <button
                  type="button"
                  onClick={() => void copyToClipboard('sms', smsText)}
                  style={{
                    ...crmStyles.btnSecondary,
                    flex: '1 1 130px',
                  }}
                >
                  {copiedKey === 'sms' ? '✓ Copied Text' : 'Copy Text / SMS'}
                </button>

                <a
                  href={mailtoHref}
                  onClick={() => {
                    void maybeLogActivity('email');
                  }}
                  style={{
                    ...crmStyles.btnSecondary,
                    flex: '1 1 130px',
                    textAlign: 'center',
                    textDecoration: 'none',
                    borderColor: '#0468E9',
                    color: '#0468E9',
                  }}
                >
                  {borrowerEmail ? 'Draft Email ✉' : 'Draft Email (Blank To)'}
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
