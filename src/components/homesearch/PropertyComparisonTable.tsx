'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  FileText,
  ExternalLink,
  ShieldCheck,
  Lock,
  MessageSquare,
  Calendar,
  Info,
  X,
  Pencil,
} from 'lucide-react';
import type {
  BuyerFinancials,
  BuyerWorkspace,
  CostLineItem,
  QualificationResult,
  SafeFitLevel,
  WorkspaceProperty,
} from '../../../lib/homebuyer-types';
import {
  calculateCashToClose,
  calculatePropertyPitia,
  evaluatePropertyQualification,
  fmtPct3,
  formatDownPaymentLabel,
  getEffectiveFinancialTotals,
} from '../../../lib/homebuyer-engine';

interface Props {
  workspace: BuyerWorkspace;
  financials: BuyerFinancials | null; // ALWAYS null for Agents
  properties: WorkspaceProperty[];
  role: 'buyer' | 'agent' | 'lo';
  estimatedClosingDate: string;
  onChangeClosingDate: (isoDate: string) => void;
  onToggleCompare: (prop: WorkspaceProperty) => void;
  onEditProperty?: (prop: WorkspaceProperty) => void;
  onRequestPreApproval: (prop: WorkspaceProperty, programKey: 'A' | 'B') => void;
}

const fmt = (n: number) => `$${Math.round(n || 0).toLocaleString('en-US')}`;

function renderSafeAgentBadge(level?: SafeFitLevel) {
  if (level === 'fits') {
    return (
      <span className="hs-pill hs-pill-green">
        <CheckCircle2 size={12} /> Fits Guidelines
      </span>
    );
  }
  if (level === 'review') {
    return (
      <span className="hs-pill hs-pill-amber">
        <AlertTriangle size={12} /> Check w/ Rakesh
      </span>
    );
  }
  if (level === 'exceeds') {
    return (
      <span className="hs-pill hs-pill-red">
        <XCircle size={12} /> Review w/ Rakesh
      </span>
    );
  }
  return <span className="hs-pill hs-pill-slate">Pending LO Review</span>;
}

function renderBuyerQualCell(q: QualificationResult) {
  const pillClass =
    q.overallLevel === 'fits'
      ? 'hs-pill-green'
      : q.overallLevel === 'review'
      ? 'hs-pill-amber'
      : 'hs-pill-red';
  const Icon =
    q.overallLevel === 'fits'
      ? CheckCircle2
      : q.overallLevel === 'review'
      ? AlertTriangle
      : XCircle;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <span className={`hs-pill ${pillClass}`} style={{ alignSelf: 'flex-start' }}>
        <Icon size={12} />{' '}
        {q.overallLevel === 'fits'
          ? 'Within Est. Guidelines'
          : q.overallLevel === 'review'
          ? 'Caution / Stretch'
          : 'Exceeds Limit'}
      </span>
      <div style={{ fontSize: '0.78rem', color: '#0f172a' }}>
        <strong>DTI:</strong> {fmtPct3(q.backEndDti)}
      </div>
      <div style={{ fontSize: '0.76rem', color: q.passesCashToClose ? '#15803d' : '#b91c1c' }}>
        <strong>Cash:</strong>{' '}
        {q.passesCashToClose
          ? `+${fmt(q.cashSurplusOrShortfall)} left after close`
          : `Short ${fmt(Math.abs(q.cashSurplusOrShortfall))}`}
      </div>
      <div style={{ fontSize: '0.76rem', color: q.passesReserves ? '#15803d' : '#b91c1c' }}>
        <strong>Reserves:</strong>{' '}
        {q.passesReserves
          ? `Meets ${fmt(q.requiredReservesDollars)} req.`
          : `Need ${fmt(q.requiredReservesDollars)} (short ${fmt(Math.abs(q.reservesSurplusOrShortfall))})`}
      </div>
    </div>
  );
}

export default function PropertyComparisonTable({
  workspace,
  financials,
  properties,
  role,
  estimatedClosingDate,
  onChangeClosingDate,
  onToggleCompare,
  onEditProperty,
  onRequestPreApproval,
}: Props) {
  // Single selected program at a time so multi-property comparison stays clean and easy to scan
  const [selectedProgramKey, setSelectedProgramKey] = useState<'A' | 'B'>('A');

  // Clickable itemized breakdown modal (Closing Costs OR Prepaids & Impounds)
  const [detailModal, setDetailModal] = useState<{
    title: string;
    subtitle: string;
    items: CostLineItem[];
    total: number;
    footnote?: string;
  } | null>(null);

  const activeProgram = selectedProgramKey === 'A' ? workspace.programA : workspace.programB;
  const activeGuardrails =
    selectedProgramKey === 'A' ? financials?.programAGuardrails : financials?.programBGuardrails;

  const selected = useMemo(
    () => properties.filter((p) => p.selectedForCompare),
    [properties]
  );

  const computed = useMemo(() => {
    const privateTotals = role !== 'agent' && financials ? getEffectiveFinancialTotals(financials) : null;
    const otherDebtsPayoff = privateTotals ? privateTotals.debtsToBePaidOffAtClosing : 0;

    return selected.map((prop) => {
      const pitia = calculatePropertyPitia(prop, activeProgram);
      const ctc = calculateCashToClose(
        prop,
        activeProgram,
        pitia,
        estimatedClosingDate,
        otherDebtsPayoff
      );
      const qual =
        role !== 'agent' && financials && activeGuardrails
          ? evaluatePropertyQualification(
              selectedProgramKey,
              prop,
              activeProgram,
              activeGuardrails,
              financials,
              estimatedClosingDate
            )
          : null;
      const safeFit =
        selectedProgramKey === 'A' ? prop.safeFitStatus?.programA : prop.safeFitStatus?.programB;

      return { prop, pitia, ctc, qual, safeFit };
    });
  }, [selected, activeProgram, activeGuardrails, financials, role, selectedProgramKey, estimatedClosingDate]);

  const lowestPitia = useMemo(
    () => (computed.length > 1 ? Math.min(...computed.map((c) => c.pitia.totalMonthlyPITIA)) : -1),
    [computed]
  );
  const lowestCtc = useMemo(
    () => (computed.length > 1 ? Math.min(...computed.map((c) => c.ctc.totalCashToClose)) : -1),
    [computed]
  );
  const commuteHoursList = useMemo(
    () =>
      computed
        .map((c) => c.prop.commuteSummary?.totalMonthlyHours)
        .filter((v): v is number => typeof v === 'number' && v > 0),
    [computed]
  );
  const lowestCommuteHrs = commuteHoursList.length > 1 ? Math.min(...commuteHoursList) : -1;
  const highestCommuteHrs = commuteHoursList.length > 1 ? Math.max(...commuteHoursList) : -1;

  const clickableAmountBtn: React.CSSProperties = {
    background: 'none',
    border: 'none',
    padding: 0,
    color: '#0468E9',
    fontWeight: 700,
    textDecoration: 'underline',
    textDecorationStyle: 'dotted',
    textUnderlineOffset: '3px',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '3px',
    fontSize: 'inherit',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      {/* Top Controls Card: Program Switcher + Estimated Closing Date + Property Filter Chips */}
      <div className="hs-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#060A2D' }}>
              Selected Properties Side-by-Side Comparison
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
              Click any underlined <strong>Closing Costs</strong> or <strong>Prepaids &amp; Impounds</strong> amount for the full itemized breakdown.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {/* Estimated Closing Date Picker */}
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '9px',
                padding: '0.32rem 0.6rem',
                fontSize: '0.76rem',
                fontWeight: 600,
                color: '#334155',
              }}
            >
              <Calendar size={14} color="#0468E9" />
              <span>Est. Closing:</span>
              <input
                type="date"
                value={estimatedClosingDate}
                onChange={(e) => onChangeClosingDate(e.target.value)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: '#060A2D',
                  outline: 'none',
                }}
              />
            </label>

            {/* Single Selected Loan Program Toggle */}
            <div style={{ display: 'inline-flex', background: '#f1f5f9', borderRadius: '9px', padding: '3px' }}>
              <button
                type="button"
                onClick={() => setSelectedProgramKey('A')}
                style={{
                  padding: '0.38rem 0.75rem',
                  borderRadius: '7px',
                  border: 'none',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: selectedProgramKey === 'A' ? '#0468E9' : 'transparent',
                  color: selectedProgramKey === 'A' ? '#fff' : '#475569',
                }}
              >
                Program A: {workspace.programA.label}
              </button>
              <button
                type="button"
                onClick={() => setSelectedProgramKey('B')}
                style={{
                  padding: '0.38rem 0.75rem',
                  borderRadius: '7px',
                  border: 'none',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: selectedProgramKey === 'B' ? '#060A2D' : 'transparent',
                  color: selectedProgramKey === 'B' ? '#fff' : '#475569',
                }}
              >
                Program B: {workspace.programB.label}
              </button>
            </div>
          </div>
        </div>

        {/* Toggle chips to include/exclude properties */}
        {properties.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            {properties.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onToggleCompare(p)}
                style={{
                  padding: '0.35rem 0.7rem',
                  borderRadius: '999px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: p.selectedForCompare ? '1.5px solid #0468E9' : '1px solid #cbd5e1',
                  background: p.selectedForCompare ? '#eff6ff' : '#fff',
                  color: p.selectedForCompare ? '#0468E9' : '#64748b',
                }}
              >
                {p.selectedForCompare ? '✓ ' : '+ '}
                {p.address}
              </button>
            ))}
          </div>
        )}
      </div>

      {computed.length === 0 ? (
        <div className="hs-card" style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#64748b' }}>
          Select at least one property above (or add homes in the <strong>Homes</strong> tab) to compare Monthly PITIA, Cash to Close, and Monthly Commute side by side.
        </div>
      ) : (
        <div className="hs-compare-wrap">
          <table className="hs-compare-table">
            <thead>
              <tr>
                <th>
                  <div>Metric</div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 500, color: '#93c5fd', marginTop: '3px' }}>
                    Showing {activeProgram.label}
                  </div>
                </th>
                {computed.map(({ prop }) => (
                  <th key={prop.id} style={{ textAlign: 'left', verticalAlign: 'top' }}>
                    {prop.streetViewImage && (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([prop.address, prop.city, prop.state, prop.zip].filter(Boolean).join(', '))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Open ${prop.address} in Google Maps / Street View`}
                        style={{
                          display: 'block',
                          width: '100%',
                          height: '92px',
                          borderRadius: '8px',
                          overflow: 'hidden',
                          marginBottom: '8px',
                          border: '1px solid rgba(255,255,255,0.18)',
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={prop.streetViewImage}
                          alt={`Street View of ${prop.address}`}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      </a>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#fff' }}>{prop.address}</div>
                      {prop.listingUrl && (
                        <a
                          href={prop.listingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            color: '#93c5fd',
                            fontWeight: 600,
                            fontSize: '0.72rem',
                            whiteSpace: 'nowrap',
                            textDecoration: 'none',
                            flexShrink: 0,
                            paddingTop: '2px',
                          }}
                          title="Open property listing in a new tab"
                        >
                          <ExternalLink size={11} /> Open Listing
                        </a>
                      )}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#cbd5e1', fontWeight: 400, marginTop: '2px' }}>
                      {[prop.city, prop.state, prop.zip].filter(Boolean).join(', ')}
                    </div>
                    {(prop.beds || prop.baths || prop.sqft || prop.isAttachedCondo) && (
                      <div style={{ fontSize: '0.74rem', color: '#e2e8f0', fontWeight: 500, marginTop: '3px' }}>
                        {[
                          prop.beds ? `${prop.beds} bd` : null,
                          prop.baths ? `${prop.baths} ba` : null,
                          prop.sqft ? `${prop.sqft.toLocaleString()} sqft` : null,
                          prop.isAttachedCondo ? 'Attached Condo' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                      <span style={{ color: '#EFB51E', fontWeight: 800, fontSize: '0.95rem' }}>
                        {fmt(prop.purchasePrice)}
                      </span>
                      {onEditProperty && (
                        <button
                          type="button"
                          onClick={() => onEditProperty(prop)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            background: 'rgba(255,255,255,0.14)',
                            border: '1px solid rgba(255,255,255,0.25)',
                            color: '#fff',
                            borderRadius: '999px',
                            padding: '1px 7px',
                            fontSize: '0.66rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                          title="Edit purchase price, HOA, taxes, or seller credit"
                        >
                          <Pencil size={10} /> Edit
                        </button>
                      )}
                      {prop.verifiedByLo && (
                        <span
                          className="hs-pill hs-pill-green"
                          style={{ fontSize: '0.66rem', cursor: 'help' }}
                          title="Property taxes, Mello-Roos, HOA & insurance estimates verified by your Loan Officer"
                        >
                          <ShieldCheck size={11} /> LO Verified
                        </span>
                      )}
                      {prop.addedByRole === 'agent' && (
                        <span className="hs-pill hs-pill-blue" style={{ fontSize: '0.66rem' }}>
                          Agent Pick
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* SECTION: MONTHLY PITIA (Selected Program Only) */}
              <tr className="hs-section-row">
                <td colSpan={computed.length + 1}>
                  Monthly Housing Cost (PITIA) — {activeProgram.label} ({formatDownPaymentLabel(activeProgram)} DP · {fmtPct3(activeProgram.noteRate)}
                  {activeProgram.noteRateUpdatedAt ? ` as of ${activeProgram.noteRateUpdatedAt}` : ''})
                </td>
              </tr>

              <tr>
                <td>
                  <div style={{ fontWeight: 700, color: '#060A2D' }}>Payment Breakdown</div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 400, color: '#64748b' }}>
                    {activeProgram.loanType} · {Math.round(activeProgram.loanTermMonths / 12)}yr fixed
                  </div>
                </td>
                {computed.map(({ prop, pitia }) => (
                  <td key={prop.id}>
                    <div style={{ fontSize: '0.78rem', color: '#475569', display: 'grid', gap: '2px' }}>
                      <div>
                        Loan Amount: <strong>{fmt(pitia.finalLoanAmount)}</strong> ({fmtPct3(pitia.ltv)} LTV)
                      </div>
                      <div>P&amp;I: <strong>{fmt(pitia.monthlyPI)}</strong></div>
                      <div>
                        Taxes{pitia.monthlyMelloRoos > 0 ? ' + CFD' : ''}: <strong>{fmt(pitia.monthlyTotalTaxes)}</strong>{' '}
                        <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          ({fmtPct3(prop.propertyTaxRate)}
                          {prop.melloRoosMonthly > 0 ? ` + ${fmt(prop.melloRoosMonthly)}/mo CFD` : ''})
                        </span>
                      </div>
                      <div>Insurance: <strong>{fmt(pitia.monthlyInsurance)}</strong></div>
                      {pitia.monthlyMI > 0 && (
                        <div>
                          MI ({fmtPct3(pitia.miAnnualFactorPct)}): <strong>{fmt(pitia.monthlyMI)}</strong>
                        </div>
                      )}
                      {pitia.monthlyHOA > 0 && <div>HOA: <strong>{fmt(pitia.monthlyHOA)}</strong></div>}
                    </div>
                  </td>
                ))}
              </tr>
              <tr className="hs-total-row">
                <td>Total Monthly PITIA</td>
                {computed.map(({ prop, pitia }) => (
                  <td key={prop.id} style={{ fontSize: '1.02rem' }}>
                    {fmt(pitia.totalMonthlyPITIA)}/mo
                    {lowestPitia > 0 && Math.abs(pitia.totalMonthlyPITIA - lowestPitia) < 1 && (
                      <span className="hs-best-pill">Lowest</span>
                    )}
                  </td>
                ))}
              </tr>

              {/* SECTION: CASH TO CLOSE (Selected Program Only + Clickable Itemized Modals) */}
              <tr className="hs-section-row">
                <td colSpan={computed.length + 1}>
                  Estimated Cash to Close (Est. Closing {estimatedClosingDate || 'TBD'} ·{' '}
                  {activeProgram.loanType === 'FHA' ||
                  activeProgram.loanType === 'VA' ||
                  activeProgram.includeImpounds !== false
                    ? 'Impounds Included'
                    : 'Impounds Waived'}
                  )
                </td>
              </tr>

              <tr>
                <td>
                  <div style={{ fontWeight: 700, color: '#060A2D' }}>Cash Breakdown</div>
                  <div style={{ fontSize: '0.7rem', fontWeight: 400, color: '#0468E9' }}>
                    Click figures to inspect items
                  </div>
                </td>
                {computed.map(({ prop, ctc }) => (
                  <td key={prop.id} style={{ fontSize: '0.78rem', color: '#475569' }}>
                    <div style={{ display: 'grid', gap: '4px' }}>
                      <div>
                        Down Payment (
                        {activeProgram.downPaymentMode === 'fixed_amount' && prop.purchasePrice > 0
                          ? fmtPct3((ctc.downPayment / prop.purchasePrice) * 100)
                          : fmtPct3(activeProgram.downPaymentPercent)}
                        ): <strong>{fmt(ctc.downPayment)}</strong>
                      </div>
                      <div>
                        Est. Closing Costs:{' '}
                        <button
                          type="button"
                          style={clickableAmountBtn}
                          onClick={() =>
                            setDetailModal({
                              title: `Estimated Closing Costs — ${prop.address}`,
                              subtitle: `${activeProgram.label} · Purchase Price ${fmt(prop.purchasePrice)}`,
                              items: ctc.closingCostLineItems,
                              total: ctc.estimatedClosingCosts,
                              footnote:
                                'Estimates reflect typical buyer-paid fees (lender, appraisal, credit, lender title policy, buyer share of escrow, recording, and HOA certification when applicable). Seller-paid items such as owner title or transfer tax vary by county/contract.',
                            })
                          }
                        >
                          {fmt(ctc.estimatedClosingCosts)} <Info size={12} />
                        </button>
                      </div>
                      <div>
                        Prepaids &amp; Impounds:{' '}
                        <button
                          type="button"
                          style={clickableAmountBtn}
                          onClick={() =>
                            setDetailModal({
                              title: `Prepaids, Impounds & Pro-Rations — ${prop.address}`,
                              subtitle: `Based on Est. Closing Date: ${ctc.closingDateUsed || 'Not set'} (${ctc.prepaidInterestDaysUsed} days prepaid interest)`,
                              items: ctc.prepaidLineItems,
                              total: ctc.totalPrepaidsAndImpounds,
                              footnote:
                                'Change the Estimated Closing Date at the top of the comparison page to recalculate prepaid daily interest, property tax impounds/pro-rations, and HOA pro-rations.',
                            })
                          }
                        >
                          {fmt(ctc.totalPrepaidsAndImpounds)} <Info size={12} />
                        </button>
                      </div>
                      {ctc.otherDebtsToBePaidOff > 0 && role !== 'agent' && (
                        <div style={{ color: '#c2410c' }}>
                          Other debts to be paid off: <strong>{fmt(ctc.otherDebtsToBePaidOff)}</strong>
                        </div>
                      )}
                      {ctc.sellerCredit > 0 && (
                        <div style={{ color: '#15803d' }}>
                          Seller / Lender Credit: <strong>−{fmt(ctc.sellerCredit)}</strong>
                        </div>
                      )}
                    </div>
                  </td>
                ))}
              </tr>
              <tr className="hs-total-row">
                <td>Total Cash to Close</td>
                {computed.map(({ prop, ctc }) => (
                  <td key={prop.id} style={{ fontSize: '1.02rem' }}>
                    {fmt(ctc.totalCashToClose)}
                    {lowestCtc > 0 && Math.abs(ctc.totalCashToClose - lowestCtc) < 1 && (
                      <span className="hs-best-pill">Lowest</span>
                    )}
                  </td>
                ))}
              </tr>

              {/* SECTION: QUALIFICATION FIT (PRIVACY-AWARE) */}
              <tr className="hs-section-row">
                <td colSpan={computed.length + 1}>
                  {role === 'agent'
                    ? `Pre-Approval Fit Status — ${activeProgram.label} (Borrower Financials Hidden)`
                    : `Qualification Check — DTI, Cash & Post-Closing Reserves (${activeProgram.label})`}
                </td>
              </tr>

              <tr>
                <td>
                  Qualification Fit
                  {role === 'agent' && (
                    <div style={{ fontSize: '0.68rem', fontWeight: 400, color: '#64748b', display: 'flex', alignItems: 'center', gap: '3px', marginTop: '2px' }}>
                      <Lock size={10} /> Income/assets private
                    </div>
                  )}
                </td>
                {computed.map(({ prop, qual, safeFit }) => (
                  <td key={prop.id}>
                    {role === 'agent'
                      ? renderSafeAgentBadge(safeFit)
                      : qual
                      ? renderBuyerQualCell(qual)
                      : <span className="hs-pill hs-pill-slate">Pending LO Setup</span>}
                  </td>
                ))}
              </tr>

              {/* SECTION: MONTHLY COMMUTE */}
              <tr className="hs-section-row">
                <td colSpan={computed.length + 1}>Monthly Commute Comparison (Multi-Location) — Time is Money</td>
              </tr>

              <tr>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Clock size={14} color="#0468E9" /> Monthly Commute
                  </div>
                  <div style={{ fontSize: '0.7rem', fontWeight: 400, color: '#64748b', marginTop: '2px' }}>
                    Combined across {workspace.commuteDestinations?.length || 0} locations
                  </div>
                </td>
                {computed.map(({ prop }) => {
                  const cs = prop.commuteSummary;
                  if (!cs || cs.totalMonthlyHours <= 0) {
                    return (
                      <td key={prop.id} style={{ color: '#94a3b8', fontSize: '0.78rem' }}>
                        Not calculated yet — add times in the <strong>Commutes</strong> tab.
                      </td>
                    );
                  }
                  const isBest = lowestCommuteHrs > 0 && Math.abs(cs.totalMonthlyHours - lowestCommuteHrs) < 0.05;
                  const savedVsLongest =
                    highestCommuteHrs > 0 && highestCommuteHrs - cs.totalMonthlyHours > 0.5
                      ? (highestCommuteHrs - cs.totalMonthlyHours).toFixed(1)
                      : null;

                  return (
                    <td key={prop.id}>
                      <div style={{ fontSize: '0.96rem', fontWeight: 800, color: '#060A2D' }}>
                        {cs.totalMonthlyHours.toFixed(1)} hrs/mo
                        {isBest && <span className="hs-best-pill">Shortest</span>}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#475569', marginTop: '2px' }}>
                        {Math.round(cs.totalDailyRoundTripMinutes)} min/day · {Math.round(cs.totalMonthlyMiles).toLocaleString()} mi/mo
                      </div>
                      {savedVsLongest && (
                        <div style={{ fontSize: '0.73rem', color: '#15803d', fontWeight: 600, marginTop: '2px' }}>
                          Saves {savedVsLongest} hrs/mo (~{Math.round(Number(savedVsLongest) * 12)} hrs/yr)
                        </div>
                      )}
                      <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '3px', borderTop: '1px dashed #e2e8f0', paddingTop: '5px' }}>
                        {Object.values(cs.byDestination || {}).map((d) => (
                          <div key={d.destinationId} style={{ fontSize: '0.72rem', color: '#475569' }}>
                            <strong>{d.label}:</strong> {Math.round(d.morningMinutes)}m AM / {Math.round(d.eveningMinutes)}m PM ({d.monthlyHours.toFixed(1)} hrs/mo)
                            {d.recommendedLeaveHomeTime ? ` · Leave ~${d.recommendedLeaveHomeTime}` : ''}
                          </div>
                        ))}
                      </div>
                    </td>
                  );
                })}
              </tr>

              {/* SECTION: PROPERTY NOTES */}
              <tr className="hs-section-row">
                <td colSpan={computed.length + 1}>Property Notes &amp; Tour Impressions</td>
              </tr>

              <tr>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <MessageSquare size={14} color="#0468E9" /> Notes
                  </div>
                </td>
                {computed.map(({ prop }) => (
                  <td key={prop.id}>
                    {(prop.notes || []).length === 0 ? (
                      <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>No notes yet</span>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {prop.notes.map((n) => (
                          <div
                            key={n.id}
                            style={{
                              background: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              borderRadius: '8px',
                              padding: '0.45rem 0.55rem',
                              fontSize: '0.76rem',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '4px', marginBottom: '2px' }}>
                              <strong style={{ color: '#0f172a' }}>{n.authorName}</strong>
                              <span
                                className={`hs-pill ${
                                  n.tag === 'must_have'
                                    ? 'hs-pill-green'
                                    : n.tag === 'deal_breaker'
                                    ? 'hs-pill-red'
                                    : n.tag === 'concern'
                                    ? 'hs-pill-amber'
                                    : 'hs-pill-slate'
                                }`}
                                style={{ fontSize: '0.64rem', padding: '1px 6px' }}
                              >
                                {n.tag.replace('_', ' ')}
                              </span>
                            </div>
                            <div style={{ color: '#334155', lineHeight: 1.35 }}>{n.text}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                ))}
              </tr>

              {/* PRE-APPROVAL LETTER CTA ROW (Option A — LO Controlled) */}
              <tr>
                <td>Pre-Approval Letter</td>
                {computed.map(({ prop }) => (
                  <td key={prop.id}>
                    <button
                      type="button"
                      className="hs-btn-primary"
                      style={{ width: '100%', fontSize: '0.78rem', padding: '0.52rem 0.7rem' }}
                      onClick={() => onRequestPreApproval(prop, selectedProgramKey)}
                    >
                      <FileText size={13} /> Request Letter (Prog {selectedProgramKey})
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* ITEMIZED CLOSING COSTS / PREPAIDS & IMPOUNDS DETAIL MODAL */}
      {detailModal && (
        <div className="hs-modal-backdrop" onClick={() => setDetailModal(null)}>
          <div className="hs-modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '0.85rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.08rem', color: '#060A2D' }}>{detailModal.title}</h3>
                <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#475569' }}>{detailModal.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ border: '1px solid #e2e8f0', borderRadius: '10px', overflow: 'hidden' }}>
              {detailModal.items.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.75rem',
                    padding: '0.65rem 0.85rem',
                    borderBottom: idx < detailModal.items.length - 1 ? '1px solid #eef2f6' : 'none',
                    background: idx % 2 === 0 ? '#fff' : '#f8fafc',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem', color: '#0f172a' }}>{item.label}</div>
                    {item.detail && (
                      <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '1px' }}>{item.detail}</div>
                    )}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#060A2D', whiteSpace: 'nowrap' }}>
                    {fmt(item.amount)}
                  </div>
                </div>
              ))}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.75rem 0.85rem',
                  background: '#060A2D',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '0.95rem',
                }}
              >
                <span>Total Estimated</span>
                <span style={{ color: '#EFB51E' }}>{fmt(detailModal.total)}</span>
              </div>
            </div>

            {detailModal.footnote && (
              <p style={{ margin: '0.8rem 0 0', fontSize: '0.74rem', color: '#64748b', lineHeight: 1.45 }}>
                {detailModal.footnote}
              </p>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.9rem' }}>
              <button type="button" className="hs-btn-dark" onClick={() => setDetailModal(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
