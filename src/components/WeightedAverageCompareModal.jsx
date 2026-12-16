"use client";
import React, { useState, useEffect } from 'react';

function computeWeightedAverageMetrics(sc) {
  const rows = Array.isArray(sc.rows) ? sc.rows : [];
  const loanType = sc.loanType || 'heloc';
  const parsedNewRate = parseFloat(sc.helocRate) || 0;

  let totalBalance = 0;
  let totalPayment = 0;
  let weightedRateSum = 0;

  let helocBalance = 0;
  let payoffCount = 0;
  let activeCount = 0;
  let unchangedPayment = 0;
  let unchangedWeightedRateSum = 0;
  const paidOffDebts = [];
  const keptDebts = [];

  rows.forEach((row, idx) => {
    const balance = parseFloat(row.balance) || 0;
    const payment = parseFloat(row.payment) || 0;
    const rate = parseFloat(row.rate) || 0;
    const isActive = balance > 0 || payment > 0;
    const label = (row.description || '').trim() || `Debt ${idx + 1}`;

    if (isActive) activeCount += 1;
    totalBalance += balance;
    totalPayment += payment;
    weightedRateSum += rate * balance;

    if (row.payoff) {
      if (isActive) {
        payoffCount += 1;
        paidOffDebts.push({ label, balance, payment, rate });
      }
      helocBalance += balance;
    } else {
      if (isActive) {
        keptDebts.push({ label, balance, payment, rate });
      }
      unchangedPayment += payment;
      unchangedWeightedRateSum += rate * balance;
    }
  });

  const weightedAverageRate = totalBalance > 0 ? weightedRateSum / totalBalance : 0;
  const monthlyRate = parsedNewRate / 100 / 12;

  let helocPayment = 0;
  if (helocBalance > 0) {
    if (loanType === 'fixed' || loanType === 'fixed-1st') {
      const n = 360;
      helocPayment =
        monthlyRate > 0
          ? (helocBalance * (monthlyRate * Math.pow(1 + monthlyRate, n))) /
            (Math.pow(1 + monthlyRate, n) - 1)
          : helocBalance / n;
    } else {
      helocPayment = helocBalance * monthlyRate;
    }
  }

  const newTotalPayment = unchangedPayment + helocPayment;
  const monthlySavings = totalPayment - newTotalPayment;
  const annualSavings = monthlySavings * 12;
  const newWeightedAverageRate =
    totalBalance > 0
      ? (unchangedWeightedRateSum + helocBalance * parsedNewRate) / totalBalance
      : 0;

  const loanTypeLabel =
    loanType === 'fixed'
      ? 'Fixed 2nd (30-Yr P&I)'
      : loanType === 'fixed-1st'
      ? 'Fixed 1st (30-Yr P&I)'
      : 'HELOC 2nd (Interest Only)';

  return {
    loanTypeLabel,
    totalBalance,
    totalPayment,
    weightedAverageRate,
    helocBalance,
    payoffCount,
    activeCount,
    paidOffDebts,
    keptDebts,
    parsedNewRate,
    helocPayment,
    unchangedPayment,
    newTotalPayment,
    monthlySavings,
    annualSavings,
    newWeightedAverageRate
  };
}

const fmtCurrency = (val) => {
  if (isNaN(val) || !isFinite(val)) return 'N/A';
  const rounded = Math.round(val);
  return rounded < 0
    ? `-$${Math.abs(rounded).toLocaleString('en-US')}`
    : `$${rounded.toLocaleString('en-US')}`;
};

const fmtRate = (val) => {
  if (isNaN(val) || !isFinite(val)) return 'N/A';
  return `${Number(val).toFixed(3)}%`;
};

const WeightedAverageCompareModal = ({
  isOpen,
  onClose,
  availableScenarios,
  onLoadScenario
}) => {
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    const initial = availableScenarios
      .slice(0, Math.min(4, availableScenarios.length))
      .map((s) => s.id);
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

  const compared = availableScenarios
    .filter((s) => selectedIds.includes(s.id))
    .map((s) => ({ ...s, metrics: computeWeightedAverageMetrics(s.data) }));

  const lowestNewPayment =
    compared.length >= 2 ? Math.min(...compared.map((s) => s.metrics.newTotalPayment)) : null;
  const highestMonthlySavings =
    compared.length >= 2 ? Math.max(...compared.map((s) => s.metrics.monthlySavings)) : null;
  const lowestNewBlendedRate =
    compared.length >= 2 ? Math.min(...compared.map((s) => s.metrics.newWeightedAverageRate)) : null;

  const thStyle = {
    padding: '0.7rem 0.85rem',
    borderBottom: '1px solid #e2e8f0',
    backgroundColor: '#f8fafc',
    textAlign: 'center',
    verticalAlign: 'top',
    minWidth: '155px'
  };

  const tdLabelStyle = {
    padding: '0.62rem 0.85rem',
    borderBottom: '1px solid #e2e8f0',
    backgroundColor: '#f8fafc',
    fontWeight: 600,
    color: '#334155',
    textAlign: 'left',
    whiteSpace: 'nowrap'
  };

  const tdValStyle = {
    padding: '0.62rem 0.85rem',
    borderBottom: '1px solid #e2e8f0',
    textAlign: 'right',
    color: '#0f172a'
  };

  const bestBadge = (label) => (
    <span
      style={{
        display: 'inline-block',
        marginLeft: '6px',
        padding: '0.1rem 0.42rem',
        borderRadius: '999px',
        backgroundColor: '#10b981',
        color: '#ffffff',
        fontSize: '0.68rem',
        fontWeight: 800,
        verticalAlign: 'middle'
      }}
    >
      {label}
    </span>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Compare Blended Rate Scenarios"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        backgroundColor: 'rgba(6, 10, 45, 0.62)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem'
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '980px',
          maxHeight: '90vh',
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          boxShadow: '0 24px 48px rgba(6, 10, 45, 0.35)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            backgroundColor: '#060a2d',
            color: '#ffffff',
            padding: '1.15rem 1.4rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem'
          }}
        >
          <div>
            <div
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.07em',
                color: '#efb51e'
              }}
            >
              Side-by-Side Comparison
            </div>
            <h3 style={{ margin: '0.15rem 0 0', color: '#ffffff', fontSize: '1.25rem' }}>
              Compare Consolidation Scenarios (Up to 4)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison modal"
            style={{
              background: 'rgba(255, 255, 255, 0.14)',
              border: 'none',
              color: '#ffffff',
              width: '34px',
              height: '34px',
              borderRadius: '999px',
              fontSize: '1.4rem',
              lineHeight: 1,
              cursor: 'pointer'
            }}
          >
            &times;
          </button>
        </div>

        <div style={{ padding: '1.25rem 1.4rem', overflowY: 'auto' }}>
          {availableScenarios.length < 2 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '2rem 1rem',
                backgroundColor: '#f8fafc',
                borderRadius: '12px',
                border: '1px dashed #cbd5e1'
              }}
            >
              <p style={{ margin: '0 0 0.5rem', fontWeight: 700, color: '#060a2d' }}>
                Save at least one scenario to compare side by side.
              </p>
              <p style={{ margin: 0, fontSize: '0.9rem', color: '#475569' }}>
                Try comparing a <strong>HELOC 2nd</strong> vs. <strong>Fixed 2nd</strong> vs.{' '}
                <strong>Fixed 1st</strong> — click <strong>Save Scenario</strong> for each option,
                then compare up to 4 side by side here.
              </p>
            </div>
          ) : (
            <>
              <div style={{ marginBottom: '1.1rem' }}>
                <div
                  style={{
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: '#334155',
                    marginBottom: '0.5rem'
                  }}
                >
                  Select 2 to 4 scenarios to compare ({selectedIds.length} selected):
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {availableScenarios.map((sc) => {
                    const checked = selectedIds.includes(sc.id);
                    const disabled = !checked && selectedIds.length >= 4;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleId(sc.id)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          padding: '0.42rem 0.75rem',
                          borderRadius: '999px',
                          border: checked ? '1px solid #060a2d' : '1px solid #cbd5e1',
                          backgroundColor: checked ? '#060a2d' : '#ffffff',
                          color: checked ? '#ffffff' : '#0f172a',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          cursor: disabled ? 'not-allowed' : 'pointer',
                          opacity: disabled ? 0.45 : 1
                        }}
                      >
                        <span>{checked ? '✓' : '+'}</span>
                        <span>{sc.name}</span>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            padding: '0.1rem 0.4rem',
                            borderRadius: '999px',
                            backgroundColor: checked
                              ? 'rgba(239, 181, 30, 0.24)'
                              : 'rgba(239, 181, 30, 0.2)',
                            color: checked ? '#efb51e' : '#92400e'
                          }}
                        >
                          {sc.sourceLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {compared.length >= 2 ? (
                <div
                  style={{
                    overflowX: 'auto',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px'
                  }}
                >
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: '0.88rem'
                    }}
                  >
                    <thead>
                      <tr>
                        <th style={{ ...thStyle, textAlign: 'left' }}>Metric</th>
                        {compared.map((sc) => (
                          <th key={sc.id} style={thStyle}>
                            <div
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                letterSpacing: '0.05em',
                                color: '#0468e9'
                              }}
                            >
                              {sc.sourceLabel}
                            </div>
                            <div
                              style={{
                                fontWeight: 800,
                                color: '#060a2d',
                                fontSize: '0.92rem',
                                margin: '0.15rem 0 0.45rem'
                              }}
                            >
                              {sc.name}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onLoadScenario(sc.data);
                                onClose();
                              }}
                              style={{
                                padding: '0.28rem 0.6rem',
                                borderRadius: '6px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#ffffff',
                                color: '#060a2d',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                cursor: 'pointer'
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
                        <td style={tdLabelStyle}>New Loan Type</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={{ ...tdValStyle, fontWeight: 700, color: '#060a2d' }}>
                            {sc.metrics.loanTypeLabel}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>Total Debt Balance</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {fmtCurrency(sc.metrics.totalBalance)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>New Loan Amount (Paid Off)</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={{ ...tdValStyle, fontWeight: 700 }}>
                            {fmtCurrency(sc.metrics.helocBalance)} ({sc.metrics.payoffCount}/
                            {sc.metrics.activeCount} debts)
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>New Loan Rate</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {fmtRate(sc.metrics.parsedNewRate)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>New Loan Payment /mo</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {fmtCurrency(sc.metrics.helocPayment)}/mo
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>Unchanged Debt Payments /mo</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {fmtCurrency(sc.metrics.unchangedPayment)}/mo
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>Previous Total Payments /mo</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {fmtCurrency(sc.metrics.totalPayment)}/mo
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={{ ...tdLabelStyle, color: '#060a2d', fontWeight: 800 }}>
                          New Total Payments /mo
                        </td>
                        {compared.map((sc) => {
                          const isBest =
                            lowestNewPayment !== null &&
                            Math.round(sc.metrics.newTotalPayment) === Math.round(lowestNewPayment);
                          return (
                            <td
                              key={sc.id}
                              style={{
                                ...tdValStyle,
                                fontWeight: 800,
                                backgroundColor: isBest ? '#ecfdf5' : '#f8fafc',
                                color: isBest ? '#065f46' : '#060a2d'
                              }}
                            >
                              {fmtCurrency(sc.metrics.newTotalPayment)}/mo
                              {isBest && bestBadge('Lowest')}
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td style={{ ...tdLabelStyle, color: '#060a2d', fontWeight: 800 }}>
                          Monthly Cash Flow Savings
                        </td>
                        {compared.map((sc) => {
                          const isBest =
                            highestMonthlySavings !== null &&
                            highestMonthlySavings > 0 &&
                            Math.round(sc.metrics.monthlySavings) ===
                              Math.round(highestMonthlySavings);
                          return (
                            <td
                              key={sc.id}
                              style={{
                                ...tdValStyle,
                                fontWeight: 800,
                                backgroundColor: isBest ? '#ecfdf5' : '#f8fafc',
                                color:
                                  sc.metrics.monthlySavings >= 0
                                    ? '#065f46'
                                    : '#b91c1c'
                              }}
                            >
                              {fmtCurrency(sc.metrics.monthlySavings)}/mo
                              {isBest && bestBadge('Best')}
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>Annual Cash Flow Savings</td>
                        {compared.map((sc) => (
                          <td
                            key={sc.id}
                            style={{
                              ...tdValStyle,
                              fontWeight: 700,
                              color: sc.metrics.annualSavings >= 0 ? '#15803d' : '#b91c1c'
                            }}
                          >
                            {fmtCurrency(sc.metrics.annualSavings)}/yr
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>Previous Blended Rate</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {fmtRate(sc.metrics.weightedAverageRate)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={{ ...tdLabelStyle, color: '#060a2d', fontWeight: 800 }}>
                          New Blended Rate
                        </td>
                        {compared.map((sc) => {
                          const isBest =
                            lowestNewBlendedRate !== null &&
                            Math.abs(sc.metrics.newWeightedAverageRate - lowestNewBlendedRate) <
                              0.0005;
                          return (
                            <td
                              key={sc.id}
                              style={{
                                ...tdValStyle,
                                fontWeight: 800,
                                backgroundColor: isBest ? '#ecfdf5' : '#f8fafc',
                                color: isBest ? '#065f46' : '#060a2d'
                              }}
                            >
                              {fmtRate(sc.metrics.newWeightedAverageRate)}
                              {isBest && bestBadge('Lowest Rate')}
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td
                          style={{
                            ...tdLabelStyle,
                            verticalAlign: 'top',
                            borderTop: '2px solid #cbd5e1',
                            color: '#166534'
                          }}
                        >
                          Debts Being Paid Off
                        </td>
                        {compared.map((sc) => (
                          <td
                            key={sc.id}
                            style={{
                              ...tdValStyle,
                              textAlign: 'left',
                              verticalAlign: 'top',
                              borderTop: '2px solid #cbd5e1',
                              backgroundColor: '#f0fdf4'
                            }}
                          >
                            {sc.metrics.paidOffDebts.length > 0 ? (
                              <ul
                                style={{
                                  listStyle: 'none',
                                  margin: 0,
                                  padding: 0,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '0.35rem'
                                }}
                              >
                                {sc.metrics.paidOffDebts.map((debt, idx) => (
                                  <li
                                    key={idx}
                                    style={{
                                      fontSize: '0.8rem',
                                      lineHeight: 1.35,
                                      color: '#14532d'
                                    }}
                                  >
                                    <span style={{ fontWeight: 700 }}>✓ {debt.label}</span>
                                    <div style={{ fontSize: '0.74rem', color: '#166534', paddingLeft: '0.9rem' }}>
                                      {fmtCurrency(debt.balance)}
                                      {debt.rate > 0 ? ` @ ${Number(debt.rate).toFixed(3).replace(/\.?0+$/, '')}%` : ''}
                                      {debt.payment > 0 ? ` (${fmtCurrency(debt.payment)}/mo)` : ''}
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <span style={{ fontSize: '0.8rem', color: '#64748b', fontStyle: 'italic' }}>
                                None
                              </span>
                            )}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td
                          style={{
                            ...tdLabelStyle,
                            verticalAlign: 'top',
                            color: '#475569'
                          }}
                        >
                          Debts Not Paid Off (Kept)
                        </td>
                        {compared.map((sc) => (
                          <td
                            key={sc.id}
                            style={{
                              ...tdValStyle,
                              textAlign: 'left',
                              verticalAlign: 'top',
                              backgroundColor: '#ffffff'
                            }}
                          >
                            {sc.metrics.keptDebts.length > 0 ? (
                              <ul
                                style={{
                                  listStyle: 'none',
                                  margin: 0,
                                  padding: 0,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '0.35rem'
                                }}
                              >
                                {sc.metrics.keptDebts.map((debt, idx) => (
                                  <li
                                    key={idx}
                                    style={{
                                      fontSize: '0.8rem',
                                      lineHeight: 1.35,
                                      color: '#334155'
                                    }}
                                  >
                                    <span style={{ fontWeight: 700 }}>• {debt.label}</span>
                                    <div style={{ fontSize: '0.74rem', color: '#64748b', paddingLeft: '0.75rem' }}>
                                      {fmtCurrency(debt.balance)}
                                      {debt.rate > 0 ? ` @ ${Number(debt.rate).toFixed(3).replace(/\.?0+$/, '')}%` : ''}
                                      {debt.payment > 0 ? ` (${fmtCurrency(debt.payment)}/mo)` : ''}
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <span style={{ fontSize: '0.8rem', color: '#64748b', fontStyle: 'italic' }}>
                                None (All paid off)
                              </span>
                            )}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '1.5rem 1rem',
                    backgroundColor: '#f8fafc',
                    borderRadius: '10px',
                    color: '#475569',
                    fontSize: '0.9rem'
                  }}
                >
                  Select at least 2 scenarios above to view the side-by-side comparison.
                </div>
              )}
            </>
          )}
        </div>

        <div
          style={{
            padding: '0.9rem 1.4rem',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem'
          }}
        >
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
            Scenarios are saved privately in your browser&apos;s local storage on this device.
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{
              backgroundColor: '#f1f5f9',
              color: '#0f172a',
              border: '1px solid #cbd5e1',
              padding: '0.55rem 1rem',
              borderRadius: '8px',
              fontWeight: 600,
              fontSize: '0.86rem',
              cursor: 'pointer'
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default WeightedAverageCompareModal;
