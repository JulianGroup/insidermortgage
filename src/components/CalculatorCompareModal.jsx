"use client";
import React, { useState, useEffect } from 'react';

const fmtCurrency = (val) => {
  if (isNaN(val) || !isFinite(val)) return 'N/A';
  const num = Math.round(val);
  return num < 0
    ? `-$${Math.abs(num).toLocaleString('en-US')}`
    : `$${num.toLocaleString('en-US')}`;
};

const fmtPct = (val, decimals = 3) => {
  if (isNaN(val) || !isFinite(val)) return 'N/A';
  return `${Number(val).toFixed(decimals).replace(/\.?0+$/, '')}%`;
};

const CalculatorCompareModal = ({
  isOpen,
  onClose,
  availableScenarios,
  onLoadScenario,
  onOpenEmail
}) => {
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    // Pre-select up to first 3 scenarios so user immediately sees a comparison when 2+ exist
    const initial = availableScenarios.slice(0, Math.min(3, availableScenarios.length)).map((s) => s.id);
    setSelectedIds(initial);
  }, [isOpen, availableScenarios]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleId = (id) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  };

  const compared = availableScenarios.filter((s) => selectedIds.includes(s.id));
  const lowestPayment =
    compared.length >= 2 ? Math.min(...compared.map((s) => s.metrics.totalPayment)) : null;
  const lowestCash =
    compared.length >= 2 ? Math.min(...compared.map((s) => s.metrics.estimatedCashToClose)) : null;
  const hasAnyDscr = compared.some((s) => s.inputs.activeTab === 'dscr');

  return (
    <div
      className="calc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Compare Saved Scenarios"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="calc-modal-panel calc-modal-panel--wide">
        <div className="calc-modal-header">
          <div>
            <div className="calc-modal-kicker">Side-by-Side Comparison</div>
            <h3 className="calc-modal-title">Compare Mortgage Scenarios</h3>
          </div>
          <button
            type="button"
            className="calc-modal-close"
            onClick={onClose}
            aria-label="Close comparison modal"
          >
            &times;
          </button>
        </div>

        <div className="calc-modal-body">
          {availableScenarios.length < 2 ? (
            <div className="calc-empty-compare">
              <p style={{ margin: '0 0 0.5rem', fontWeight: 700, color: '#060A2D' }}>
                Save at least one scenario to compare side by side.
              </p>
              <p style={{ margin: 0, fontSize: '0.9rem', color: '#475569' }}>
                Adjust the loan amount, interest rate, down payment, closing costs, or lender
                credits, then click <strong>Save Scenario</strong> to build a comparison set.
              </p>
            </div>
          ) : (
            <>
              <div className="calc-compare-picker">
                <div className="calc-compare-picker-label">
                  Select 2 to 4 scenarios to compare ({selectedIds.length} selected):
                </div>
                <div className="calc-compare-chips">
                  {availableScenarios.map((sc) => {
                    const checked = selectedIds.includes(sc.id);
                    const disabled = !checked && selectedIds.length >= 4;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleId(sc.id)}
                        className={`calc-compare-chip ${checked ? 'is-selected' : ''}`}
                      >
                        <span>{checked ? '✓' : '+'}</span>
                        <span>{sc.name}</span>
                        <span className="calc-compare-chip-tag">{sc.sourceLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {compared.length >= 2 ? (
                <div className="calc-compare-table-wrap">
                  <table className="calc-compare-table">
                    <thead>
                      <tr>
                        <th className="calc-compare-metric-col">Metric</th>
                        {compared.map((sc) => (
                          <th key={sc.id}>
                            <div className="calc-compare-col-tag">{sc.sourceLabel}</div>
                            <div className="calc-compare-col-name">{sc.name}</div>
                            <button
                              type="button"
                              className="calc-compare-load-btn"
                              onClick={() => {
                                onLoadScenario(sc);
                                onClose();
                              }}
                            >
                              Load in Calculator
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Loan Program</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={{ fontWeight: 700, color: '#060A2D' }}>
                            {sc.inputs.program || 'Conventional'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td>Property Value</td>
                        {compared.map((sc) => (
                          <td key={sc.id}>{fmtCurrency(sc.inputs.homePrice)}</td>
                        ))}
                      </tr>
                      <tr>
                        <td>Down Payment</td>
                        {compared.map((sc) => (
                          <td key={sc.id}>
                            {fmtCurrency(sc.metrics.downPaymentAmount)} (
                            {fmtPct(sc.inputs.downPaymentPct, 1)})
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td>Loan Amount</td>
                        {compared.map((sc) => (
                          <td key={sc.id}>{fmtCurrency(sc.metrics.loanAmount)}</td>
                        ))}
                      </tr>
                      <tr>
                        <td>Interest Rate / Term</td>
                        {compared.map((sc) => (
                          <td key={sc.id}>
                            {fmtPct(sc.inputs.interestRate, 3)} &middot; {sc.inputs.loanTerm} yrs
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td>Principal &amp; Interest</td>
                        {compared.map((sc) => (
                          <td key={sc.id}>{fmtCurrency(sc.metrics.principalInterest)}/mo</td>
                        ))}
                      </tr>
                      <tr>
                        <td>Mortgage Insurance</td>
                        {compared.map((sc) => (
                          <td key={sc.id}>
                            {sc.metrics.monthlyMI > 0
                              ? `${fmtCurrency(sc.metrics.monthlyMI)}/mo (${Number(sc.metrics.miRatePct || 0).toFixed(2)}%)`
                              : '$0/mo'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td>Monthly Taxes</td>
                        {compared.map((sc) => (
                          <td key={sc.id}>{fmtCurrency(sc.metrics.monthlyTax)}/mo</td>
                        ))}
                      </tr>
                      <tr>
                        <td>Monthly Insurance</td>
                        {compared.map((sc) => (
                          <td key={sc.id}>{fmtCurrency(sc.metrics.monthlyInsurance)}/mo</td>
                        ))}
                      </tr>
                      <tr>
                        <td>Monthly HOA</td>
                        {compared.map((sc) => (
                          <td key={sc.id}>{fmtCurrency(sc.inputs.monthlyHoa || 0)}/mo</td>
                        ))}
                      </tr>
                      <tr className="calc-compare-highlight-row">
                        <td>Total Monthly Payment</td>
                        {compared.map((sc) => {
                          const isBest =
                            lowestPayment !== null &&
                            Math.round(sc.metrics.totalPayment) === Math.round(lowestPayment);
                          return (
                            <td key={sc.id} className={isBest ? 'is-best-cell' : ''}>
                              {fmtCurrency(sc.metrics.totalPayment)}/mo
                              {isBest && <span className="calc-best-badge">Lowest</span>}
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td>Closing Costs</td>
                        {compared.map((sc) => (
                          <td key={sc.id}>{fmtCurrency(sc.inputs.closingCosts || 0)}</td>
                        ))}
                      </tr>
                      <tr>
                        <td>Upfront MIP / VA Fee</td>
                        {compared.map((sc) => (
                          <td key={sc.id}>
                            {sc.metrics.upfrontFeeAmount > 0
                              ? `${fmtCurrency(sc.metrics.upfrontFeeAmount)} (${sc.metrics.upfrontFeeFinanced ? 'Financed' : 'Upfront'})`
                              : sc.inputs.program === 'VA' && sc.inputs.vaExempt
                              ? '$0 (Exempt)'
                              : '$0'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td>Lender Credits</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={{ color: '#059669', fontWeight: 600 }}>
                            {sc.inputs.lenderCredits > 0
                              ? `-${fmtCurrency(sc.inputs.lenderCredits)}`
                              : '$0'}
                          </td>
                        ))}
                      </tr>
                      <tr className="calc-compare-highlight-row">
                        <td>Estimated Cash to Close</td>
                        {compared.map((sc) => {
                          const isBest =
                            lowestCash !== null &&
                            Math.round(sc.metrics.estimatedCashToClose) === Math.round(lowestCash);
                          return (
                            <td key={sc.id} className={isBest ? 'is-best-cell' : ''}>
                              {fmtCurrency(sc.metrics.estimatedCashToClose)}
                              {isBest && <span className="calc-best-badge">Lowest</span>}
                            </td>
                          );
                        })}
                      </tr>
                      {hasAnyDscr && (
                        <>
                          <tr>
                            <td>Expected Monthly Rent</td>
                            {compared.map((sc) => (
                              <td key={sc.id}>
                                {sc.inputs.activeTab === 'dscr'
                                  ? fmtCurrency(sc.inputs.monthlyRent)
                                  : '—'}
                              </td>
                            ))}
                          </tr>
                          <tr>
                            <td>DSCR Ratio</td>
                            {compared.map((sc) => (
                              <td key={sc.id}>
                                {sc.inputs.activeTab === 'dscr'
                                  ? sc.metrics.dscrRatio.toFixed(2)
                                  : '—'}
                              </td>
                            ))}
                          </tr>
                        </>
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="calc-empty-compare">
                  Select at least 2 scenarios above to view the side-by-side comparison.
                </div>
              )}
            </>
          )}
        </div>

        <div className="calc-modal-footer">
          <span className="calc-modal-footnote">
            Saved scenarios are stored in local storage on this device. Email them anytime to share
            with David &amp; Rakesh.
          </span>
          <div style={{ display: 'flex', gap: '0.6rem' }}>
            {onOpenEmail && (
              <button
                type="button"
                className="calc-btn-primary"
                onClick={() => {
                  onClose();
                  onOpenEmail();
                }}
              >
                ✉️ Email Scenarios
              </button>
            )}
            <button type="button" className="calc-btn-ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CalculatorCompareModal;
