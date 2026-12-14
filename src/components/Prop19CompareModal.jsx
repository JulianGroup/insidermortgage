"use client";
import React, { useState, useEffect } from 'react';

export function computeProp19Metrics(sc) {
  const originalBase = Math.max(0, parseFloat(sc.netTaxableValue) || 0);
  const origSale = Math.max(0, parseFloat(sc.salePrice) || 0);
  const newPurchase = Math.max(0, parseFloat(sc.purchasePrice) || 0);
  const multiplier = parseFloat(sc.timingMultiplier) || 1.0;
  const ratePercent = parseFloat(sc.taxRate) || 1.15;
  const rate = ratePercent / 100;
  const rateDisplay = Number(ratePercent.toFixed(3)).toString();
  const melloRoos = Math.max(0, parseFloat(sc.melloRoosAnnual) || 0);

  const allowedCap = origSale * multiplier;

  let newAssessedBase = originalBase;
  let buyUpDifference = 0;
  let isBuyUp = false;

  if (newPurchase > allowedCap) {
    isBuyUp = true;
    buyUpDifference = Math.max(0, newPurchase - origSale);
    newAssessedBase = originalBase + buyUpDifference;
  }

  const standardAdValorem = newPurchase * rate;
  const prop19AdValorem = newAssessedBase * rate;
  const standardTax = standardAdValorem + melloRoos;
  const prop19Tax = prop19AdValorem + melloRoos;
  const annualSavings = Math.max(0, standardAdValorem - prop19AdValorem);
  const monthlySavings = annualSavings / 12;

  let cumulativeSavings = 0;
  let stdCompounded = standardAdValorem;
  let p19Compounded = prop19AdValorem;

  for (let yr = 1; yr <= 10; yr++) {
    cumulativeSavings += Math.max(0, stdCompounded - p19Compounded);
    stdCompounded *= 1.02;
    p19Compounded *= 1.02;
  }

  return {
    originalBase,
    origSale,
    newPurchase,
    multiplier,
    rateDisplay,
    melloRoos,
    allowedCap,
    isBuyUp,
    buyUpDifference,
    newAssessedBase,
    standardAdValorem,
    prop19AdValorem,
    standardTax,
    prop19Tax,
    annualSavings,
    monthlySavings,
    cumulativeSavings
  };
}

const fmtCurrency = (val) => {
  if (isNaN(val) || !isFinite(val)) return 'N/A';
  return `$${Math.round(val).toLocaleString('en-US')}`;
};

const Prop19CompareModal = ({
  isOpen,
  onClose,
  availableScenarios,
  onLoadScenario
}) => {
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    const initial = availableScenarios
      .slice(0, Math.min(3, availableScenarios.length))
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
    .map((s) => ({ ...s, metrics: computeProp19Metrics(s.data) }));

  const lowestProp19Tax =
    compared.length >= 2 ? Math.min(...compared.map((s) => s.metrics.prop19Tax)) : null;
  const highestAnnualSavings =
    compared.length >= 2 ? Math.max(...compared.map((s) => s.metrics.annualSavings)) : null;
  const highest10YrSavings =
    compared.length >= 2 ? Math.max(...compared.map((s) => s.metrics.cumulativeSavings)) : null;

  const thStyle = {
    padding: '0.7rem 0.85rem',
    borderBottom: '1px solid #e2e8f0',
    backgroundColor: '#f8fafc',
    textAlign: 'center',
    verticalAlign: 'top',
    minWidth: '160px'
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
      aria-label="Compare Prop 19 Property Scenarios"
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
          maxWidth: '960px',
          maxHeight: '90vh',
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          boxShadow: '0 24px 48px rgba(6, 10, 45, 0.35)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
      >
        {/* Header */}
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
              Side-by-Side Prop 19 Comparison
            </div>
            <h3 style={{ margin: '0.15rem 0 0', color: '#ffffff', fontSize: '1.25rem' }}>
              Compare Replacement Properties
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

        {/* Body */}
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
                Save at least one property scenario to compare side by side.
              </p>
              <p style={{ margin: 0, fontSize: '0.9rem', color: '#475569' }}>
                Enter a replacement property price, ZIP code, or Mello-Roos amount, give it a
                name (e.g., <em>Carlsbad Home</em> vs. <em>Encinitas Condo</em>), and click{' '}
                <strong>Save Scenario</strong> to compare which property works out better.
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
                  Select 2 to 4 properties to compare ({selectedIds.length} selected):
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
                                onLoadScenario(sc.data, sc.name, sc.rawId);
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
                        <td style={tdLabelStyle}>Replacement Purchase Price</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={{ ...tdValStyle, fontWeight: 700 }}>
                            {fmtCurrency(sc.metrics.newPurchase)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>Original Home Sale Price</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {fmtCurrency(sc.metrics.origSale)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>Original Taxable Value</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {fmtCurrency(sc.metrics.originalBase)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>Buy-Up Value Added</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {sc.metrics.isBuyUp
                              ? `+${fmtCurrency(sc.metrics.buyUpDifference)}`
                              : '$0 (Equal or Lesser)'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>New Prop 19 Assessed Base</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={{ ...tdValStyle, fontWeight: 700 }}>
                            {fmtCurrency(sc.metrics.newAssessedBase)}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>ZIP / Effective Tax Rate</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {sc.data.replacementZip ? `${sc.data.replacementZip} · ` : ''}
                            {sc.metrics.rateDisplay}%
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>Annual Mello-Roos / Assessments</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {fmtCurrency(sc.metrics.melloRoos)}/yr
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>Standard Tax (Without Prop 19)</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {fmtCurrency(sc.metrics.standardTax)}/yr
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={{ ...tdLabelStyle, color: '#060a2d', fontWeight: 800 }}>
                          Prop 19 Annual Tax
                        </td>
                        {compared.map((sc) => {
                          const isBest =
                            lowestProp19Tax !== null &&
                            Math.round(sc.metrics.prop19Tax) === Math.round(lowestProp19Tax);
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
                              {fmtCurrency(sc.metrics.prop19Tax)}/yr
                              {isBest && bestBadge('Lowest Tax')}
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>Prop 19 Monthly Tax</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {fmtCurrency(sc.metrics.prop19Tax / 12)}/mo
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={{ ...tdLabelStyle, color: '#060a2d', fontWeight: 800 }}>
                          Year 1 Annual Tax Savings
                        </td>
                        {compared.map((sc) => {
                          const isBest =
                            highestAnnualSavings !== null &&
                            highestAnnualSavings > 0 &&
                            Math.round(sc.metrics.annualSavings) ===
                              Math.round(highestAnnualSavings);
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
                              {fmtCurrency(sc.metrics.annualSavings)}/yr
                              {isBest && bestBadge('Best')}
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td style={tdLabelStyle}>Monthly Tax Savings</td>
                        {compared.map((sc) => (
                          <td key={sc.id} style={tdValStyle}>
                            {fmtCurrency(sc.metrics.monthlySavings)}/mo
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td style={{ ...tdLabelStyle, color: '#060a2d', fontWeight: 800 }}>
                          10-Year Cumulative Savings
                        </td>
                        {compared.map((sc) => {
                          const isBest =
                            highest10YrSavings !== null &&
                            highest10YrSavings > 0 &&
                            Math.round(sc.metrics.cumulativeSavings) ===
                              Math.round(highest10YrSavings);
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
                              {fmtCurrency(sc.metrics.cumulativeSavings)}
                              {isBest && bestBadge('Most Savings')}
                            </td>
                          );
                        })}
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
                  Select at least 2 properties above to view the side-by-side comparison.
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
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

export default Prop19CompareModal;
