"use client";
import React, { useState, useEffect } from 'react';

const STORAGE_KEY_USER_EMAIL = 'im_wa_user_email';

const fmtCurrency = (val) => {
  if (isNaN(val) || !isFinite(val)) return 'N/A';
  return `$${Math.round(val).toLocaleString('en-US')}`;
};

const CalculatorEmailModal = ({
  isOpen,
  onClose,
  scenarioOptions,
  buildShareUrl
}) => {
  const [selectedIds, setSelectedIds] = useState([]);
  const [userEmail, setUserEmail] = useState('');
  const [otherEmails, setOtherEmails] = useState('');
  const [shareWithTeam, setShareWithTeam] = useState(true);
  const [note, setNote] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setStatus(null);
    setSelectedIds(scenarioOptions.map((o) => o.id));
    if (typeof window !== 'undefined') {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY_USER_EMAIL);
        if (stored) setUserEmail(stored);
      } catch {
        // ignore storage errors
      }
    }
  }, [isOpen, scenarioOptions]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !sending) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, sending, onClose]);

  if (!isOpen) return null;

  const toggleId = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      setStatus({ type: 'error', message: 'Please select at least one scenario to email.' });
      return;
    }

    const trimmedUser = userEmail.trim();
    if (!trimmedUser || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedUser)) {
      setStatus({ type: 'error', message: 'Please enter a valid email address.' });
      return;
    }

    const parsedOthers = otherEmails
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const addr of parsedOthers) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) {
        setStatus({ type: 'error', message: `Invalid recipient email: ${addr}` });
        return;
      }
    }

    const totalRecipients = 1 + parsedOthers.length + (shareWithTeam ? 1 : 0);
    if (totalRecipients > 5) {
      setStatus({ type: 'error', message: 'You can send to up to 5 recipients at a time.' });
      return;
    }

    try {
      window.localStorage.setItem(STORAGE_KEY_USER_EMAIL, trimmedUser);
    } catch {
      // ignore storage errors
    }

    const scenariosPayload = scenarioOptions
      .filter((opt) => selectedIds.includes(opt.id))
      .map((opt) => ({
        name: opt.name,
        program: opt.inputs.program || 'Conventional',
        savedDate: opt.savedAt
          ? new Date(opt.savedAt).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric'
            })
          : new Date().toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric'
            }),
        tabLabel: opt.inputs.activeTab === 'dscr' ? 'DSCR / Investment' : 'Standard Purchase',
        homePrice: opt.inputs.homePrice,
        downPaymentPct: opt.inputs.downPaymentPct,
        downPaymentAmount: opt.metrics.downPaymentAmount,
        baseLoanAmount: opt.metrics.baseLoanAmount ?? opt.metrics.loanAmount,
        loanAmount: opt.metrics.loanAmount,
        interestRate: opt.inputs.interestRate,
        loanTerm: opt.inputs.loanTerm,
        miRatePct: opt.metrics.miRatePct || 0,
        monthlyMI: opt.metrics.monthlyMI || 0,
        upfrontFeeLabel: opt.metrics.upfrontFeeLabel || '',
        upfrontFeeAmount: opt.metrics.upfrontFeeAmount || 0,
        upfrontFeeFinanced: Boolean(opt.metrics.upfrontFeeFinanced),
        principalInterest: opt.metrics.principalInterest,
        monthlyTax: opt.metrics.monthlyTax,
        monthlyInsurance: opt.metrics.monthlyInsurance,
        monthlyHoa: opt.inputs.monthlyHoa || 0,
        totalPayment: opt.metrics.totalPayment,
        closingCosts: opt.inputs.closingCosts || 0,
        lenderCredits: opt.inputs.lenderCredits || 0,
        estimatedCashToClose: opt.metrics.estimatedCashToClose,
        isDscr: opt.inputs.activeTab === 'dscr',
        monthlyRent: opt.inputs.monthlyRent || 0,
        dscrRatio: opt.metrics.dscrRatio || 0,
        shareUrl: buildShareUrl ? buildShareUrl(opt.inputs) : ''
      }));

    setSending(true);
    setStatus(null);

    try {
      const res = await fetch('/send-calculator-scenario.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderEmail: trimmedUser,
          otherEmails: parsedOthers,
          shareWithTeam,
          note: note.trim(),
          scenarios: scenariosPayload,
          website: honeypot
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message || 'Unable to send email right now.');
      }

      const summaryList = [
        trimmedUser,
        ...parsedOthers,
        ...(shareWithTeam ? ['dsrj@insidermtg.com'] : [])
      ].join(', ');

      setStatus({
        type: 'success',
        message: `✓ Scenario report sent to ${summaryList}!`
      });
      setNote('');
    } catch (err) {
      setStatus({
        type: 'error',
        message: err?.message || 'Unable to send email right now. Please try again.'
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="calc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Email Scenarios"
      onClick={(e) => {
        if (e.target === e.currentTarget && !sending) onClose();
      }}
    >
      <div className="calc-modal-panel">
        <div className="calc-modal-header">
          <div>
            <div className="calc-modal-kicker">Share &amp; Save</div>
            <h3 className="calc-modal-title">Email Your Scenarios</h3>
          </div>
          <button
            type="button"
            className="calc-modal-close"
            onClick={onClose}
            disabled={sending}
            aria-label="Close email modal"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="calc-modal-body" noValidate>
          <p style={{ margin: '0 0 1rem', fontSize: '0.88rem', color: '#475569', lineHeight: 1.5 }}>
            Scenarios are stored locally on your device. Email a clean breakdown (with clickable
            re-open links) to yourself, your partner, or directly to Team Insider.
          </p>

          <div className="calc-email-field">
            <label className="calc-email-label">Select Scenario(s) to Include</label>
            <div className="calc-email-scenario-list">
              {scenarioOptions.map((opt) => {
                const checked = selectedIds.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    className={`calc-email-scenario-row ${checked ? 'is-checked' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleId(opt.id)}
                    />
                    <div className="calc-email-scenario-info">
                      <div className="calc-email-scenario-name">
                        {opt.name}
                        <span className="calc-compare-chip-tag">{opt.sourceLabel}</span>
                      </div>
                      <div className="calc-email-scenario-meta">
                        {fmtCurrency(opt.metrics.totalPayment)}/mo &middot; Cash to Close:{' '}
                        {fmtCurrency(opt.metrics.estimatedCashToClose)}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="calc-email-field">
            <label className="calc-email-label" htmlFor="iac-user-email">
              Your Email Address *
            </label>
            <input
              id="iac-user-email"
              type="email"
              required
              className="form-input"
              placeholder="you@example.com"
              value={userEmail}
              onChange={(e) => setUserEmail(e.target.value)}
            />
          </div>

          <div className="calc-email-field">
            <label className="calc-email-label" htmlFor="iac-other-emails">
              Additional Recipients <span style={{ fontWeight: 400, color: '#64748B' }}>(optional, comma-separated)</span>
            </label>
            <input
              id="iac-other-emails"
              type="text"
              className="form-input"
              placeholder="spouse@example.com, agent@example.com"
              value={otherEmails}
              onChange={(e) => setOtherEmails(e.target.value)}
            />
          </div>

          <label className="calc-email-team-toggle">
            <input
              type="checkbox"
              checked={shareWithTeam}
              onChange={(e) => setShareWithTeam(e.target.checked)}
            />
            <span>
              <strong>Also share with Team Insider</strong> (David Sider &amp; Rakesh Jain —{' '}
              <code>dsrj@insidermtg.com</code>)
            </span>
          </label>

          <div className="calc-email-field">
            <label className="calc-email-label" htmlFor="iac-email-note">
              Notes / Questions <span style={{ fontWeight: 400, color: '#64748B' }}>(optional)</span>
            </label>
            <textarea
              id="iac-email-note"
              rows={2}
              className="form-input"
              placeholder="e.g., Comparing 20% down vs. taking a lender credit to reduce cash to close..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {/* Honeypot */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            style={{ position: 'absolute', left: '-9999px', opacity: 0 }}
            aria-hidden="true"
          />

          {status && (
            <div className={`calc-email-status ${status.type === 'success' ? 'is-success' : 'is-error'}`}>
              {status.message}
            </div>
          )}

          <div className="calc-modal-footer" style={{ padding: '1rem 0 0', borderTop: '1px solid #E2E8F0', marginTop: '0.75rem' }}>
            <button type="button" className="calc-btn-ghost" onClick={onClose} disabled={sending}>
              Close
            </button>
            <button type="submit" className="calc-btn-primary" disabled={sending}>
              {sending ? 'Sending...' : '✉️ Send Scenario Email'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CalculatorEmailModal;
