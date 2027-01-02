'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { NumericFormat } from 'react-number-format';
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
  RotateCcw,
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
  ALL_WEEKDAYS,
  calculateCashToClose,
  calculatePropertyPitia,
  evaluatePropertyQualification,
  fmtPct3,
  formatDaysOfWeekShort,
  formatDownPaymentLabel,
  getEffectiveFinancialTotals,
  getEffectivePurchasePrice,
  resolveDestinationDays,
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

  // Buyer "What-If" Down Payment overrides per program (persisted locally per workspace; never overwrites LO quote)
  type DpOverride = { mode: 'percent' | 'fixed_amount'; percent: number; amount: number };
  const [dpOverrides, setDpOverrides] = useState<Partial<Record<'A' | 'B', DpOverride>>>({});

  useEffect(() => {
    if (typeof window === 'undefined' || !workspace?.id) return;
    try {
      const raw = window.localStorage.getItem(`hs_dp_override_${workspace.id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          setDpOverrides(parsed);
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    setDpOverrides({});
  }, [workspace?.id]);

  const updateDpOverride = (key: 'A' | 'B', next: DpOverride | null) => {
    setDpOverrides((prev) => {
      const copy = { ...prev };
      if (next) copy[key] = next;
      else delete copy[key];
      if (typeof window !== 'undefined' && workspace?.id) {
        try {
          if (Object.keys(copy).length === 0) {
            window.localStorage.removeItem(`hs_dp_override_${workspace.id}`);
          } else {
            window.localStorage.setItem(`hs_dp_override_${workspace.id}`, JSON.stringify(copy));
          }
        } catch {
          // ignore
        }
      }
      return copy;
    });
  };

  // Clickable itemized breakdown modal (Closing Costs OR Prepaids & Impounds)
  const [detailModal, setDetailModal] = useState<{
    title: string;
    subtitle: string;
    items: CostLineItem[];
    total: number;
    footnote?: string;
  } | null>(null);

  const baseProgram = selectedProgramKey === 'A' ? workspace.programA : workspace.programB;
  const activeDpOverride = dpOverrides[selectedProgramKey];
  const activeProgram = useMemo(() => {
    if (!activeDpOverride) return baseProgram;
    return {
      ...baseProgram,
      downPaymentMode: activeDpOverride.mode,
      downPaymentPercent: activeDpOverride.percent,
      downPaymentAmount: activeDpOverride.amount,
    };
  }, [baseProgram, activeDpOverride]);

  const activeGuardrails =
    selectedProgramKey === 'A' ? financials?.programAGuardrails : financials?.programBGuardrails;

  const currentDpMode: 'percent' | 'fixed_amount' =
    activeProgram.downPaymentMode === 'fixed_amount' ? 'fixed_amount' : 'percent';
  const currentDpPercent = Number(activeProgram.downPaymentPercent) || 0;
  const currentDpAmount = Number(activeProgram.downPaymentAmount) || 0;

  const selected = useMemo(
    () => properties.filter((p) => p.selectedForCompare),
    [properties]
  );

  const handleSwitchDpMode = (nextMode: 'percent' | 'fixed_amount') => {
    const refProp = selected[0] || properties[0];
    const refPrice = refProp ? getEffectivePurchasePrice(refProp) : 0;
    if (nextMode === 'fixed_amount') {
      const seededAmt =
        currentDpAmount > 0
          ? currentDpAmount
          : refPrice > 0
          ? Math.round(refPrice * (currentDpPercent / 100))
          : 0;
      updateDpOverride(selectedProgramKey, {
        mode: 'fixed_amount',
        percent: currentDpPercent,
        amount: seededAmt,
      });
    } else {
      const seededPct =
        currentDpMode === 'fixed_amount' && refPrice > 0 && currentDpAmount > 0
          ? Math.min(100, Math.round((currentDpAmount / refPrice) * 100000) / 1000)
          : currentDpPercent;
      updateDpOverride(selectedProgramKey, {
        mode: 'percent',
        percent: seededPct,
        amount: currentDpAmount,
      });
    }
  };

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

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            {/* Editable Buyer What-If Down Payment (% or Fixed $) */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: activeDpOverride ? '#eff6ff' : '#f8fafc',
                border: `1px solid ${activeDpOverride ? '#93c5fd' : '#cbd5e1'}`,
                borderRadius: '9px',
                padding: '0.26rem 0.55rem',
                fontSize: '0.76rem',
                fontWeight: 600,
                color: '#334155',
              }}
            >
              <span>Down Pmt:</span>
              <div style={{ display: 'inline-flex', background: '#e2e8f0', borderRadius: '6px', padding: '2px' }}>
                <button
                  type="button"
                  onClick={() => handleSwitchDpMode('percent')}
                  style={{
                    padding: '2px 6px',
                    borderRadius: '4px',
                    border: 'none',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: currentDpMode === 'percent' ? '#0468E9' : 'transparent',
                    color: currentDpMode === 'percent' ? '#fff' : '#475569',
                  }}
                >
                  %
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchDpMode('fixed_amount')}
                  style={{
                    padding: '2px 6px',
                    borderRadius: '4px',
                    border: 'none',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: currentDpMode === 'fixed_amount' ? '#0468E9' : 'transparent',
                    color: currentDpMode === 'fixed_amount' ? '#fff' : '#475569',
                  }}
                >
                  $
                </button>
              </div>
              {currentDpMode === 'fixed_amount' ? (
                <NumericFormat
                  thousandSeparator=","
                  decimalScale={0}
                  allowNegative={false}
                  prefix="$"
                  isAllowed={({ floatValue }) => floatValue === undefined || floatValue <= 99999999}
                  value={currentDpAmount || ''}
                  placeholder="$200,000"
                  onValueChange={(vals) =>
                    updateDpOverride(selectedProgramKey, {
                      mode: 'fixed_amount',
                      percent: currentDpPercent,
                      amount: vals.floatValue || 0,
                    })
                  }
                  style={{
                    width: '96px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    background: '#fff',
                    padding: '2px 6px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    color: '#060A2D',
                  }}
                />
              ) : (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={currentDpPercent}
                    onChange={(e) => {
                      const val = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                      updateDpOverride(selectedProgramKey, {
                        mode: 'percent',
                        percent: val,
                        amount: currentDpAmount,
                      });
                    }}
                    style={{
                      width: '62px',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      background: '#fff',
                      padding: '2px 6px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      color: '#060A2D',
                    }}
                  />
                  <span style={{ fontWeight: 700, color: '#475569' }}>%</span>
                </div>
              )}
              {activeDpOverride && (
                <button
                  type="button"
                  onClick={() => updateDpOverride(selectedProgramKey, null)}
                  title={`Reset to Loan Officer quote (${formatDownPaymentLabel(baseProgram)})`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                    background: '#fff',
                    border: '1px solid #93c5fd',
                    color: '#0468E9',
                    borderRadius: '6px',
                    padding: '2px 6px',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <RotateCcw size={11} /> Reset
                </button>
              )}
            </div>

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

        {activeDpOverride && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.5rem',
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: '8px',
              padding: '0.45rem 0.75rem',
              fontSize: '0.76rem',
              color: '#1e40af',
            }}
          >
            <span>
              <strong>What-If Down Payment active:</strong> Testing{' '}
              <strong>{formatDownPaymentLabel(activeProgram)}</strong> (LO Quote:{' '}
              {formatDownPaymentLabel(baseProgram)}). Changing LTV may impact rate or mortgage insurance — confirm with your Loan Officer.
            </span>
            <button
              type="button"
              onClick={() => updateDpOverride(selectedProgramKey, null)}
              style={{
                background: '#fff',
                border: '1px solid #93c5fd',
                color: '#0468E9',
                borderRadius: '6px',
                padding: '3px 8px',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Reset to LO Quote
            </button>
          </div>
        )}
      </div>

      {computed.length === 0 ? (
        <div className="hs-card" style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#64748b' }}>
          Check at least one property on the <strong>Homes</strong> tab to compare Monthly PITIA, Cash to Close, and Monthly Commute side by side.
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
                        title={`Open ${prop.address} in Google Maps`}
                        style={{
                          position: 'relative',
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
                          alt={`${prop.streetViewStatus === 'satellite' ? 'Satellite lot view' : 'Street View'} of ${prop.address}`}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                        {prop.streetViewStatus === 'satellite' && (
                          <span
                            style={{
                              position: 'absolute',
                              bottom: '5px',
                              right: '5px',
                              background: 'rgba(6,10,45,0.8)',
                              color: '#fff',
                              fontSize: '0.62rem',
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: '4px',
                            }}
                          >
                            Aerial Lot View
                          </span>
                        )}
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
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        {prop.offerPrice && prop.offerPrice > 0 ? (
                          <>
                            <span style={{ color: '#EFB51E', fontWeight: 800, fontSize: '0.95rem' }}>
                              Offer {fmt(prop.offerPrice)}
                            </span>
                            <span style={{ color: '#94a3b8', fontSize: '0.72rem', textDecoration: 'line-through', fontWeight: 500 }}>
                              {fmt(prop.purchasePrice)}
                            </span>
                            {prop.purchasePrice > 0 && prop.offerPrice !== prop.purchasePrice && (
                              <span
                                style={{
                                  fontSize: '0.66rem',
                                  fontWeight: 700,
                                  color: prop.offerPrice < prop.purchasePrice ? '#86efac' : '#fde68a',
                                }}
                              >
                                ({prop.offerPrice < prop.purchasePrice ? '−' : '+'}
                                {fmt(Math.abs(prop.offerPrice - prop.purchasePrice))})
                              </span>
                            )}
                          </>
                        ) : (
                          <span style={{ color: '#EFB51E', fontWeight: 800, fontSize: '0.95rem' }}>
                            {fmt(prop.purchasePrice)}
                          </span>
                        )}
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
                            title="Edit list price, offer price, HOA, taxes, or seller credit"
                          >
                            <Pencil size={10} /> Edit
                          </button>
                        )}
                      </div>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginLeft: 'auto' }}>
                        {prop.addedByRole === 'agent' && (
                          <span className="hs-pill hs-pill-blue" style={{ fontSize: '0.66rem' }}>
                            Agent Pick
                          </span>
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
                      </div>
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
                    <div style={{ fontSize: '0.78rem', color: '#475569', display: 'grid', gap: '3px' }}>
                      <div style={{ whiteSpace: 'nowrap' }}>
                        Loan: <strong>{fmt(pitia.finalLoanAmount)}</strong> ({fmtPct3(pitia.ltv)} LTV)
                      </div>
                      <div style={{ whiteSpace: 'nowrap' }}>
                        P&amp;I: <strong>{fmt(pitia.monthlyPI)}</strong>
                      </div>
                      <div style={{ whiteSpace: 'nowrap' }}>
                        Taxes{pitia.monthlyMelloRoos > 0 ? ' + CFD' : ''}: <strong>{fmt(pitia.monthlyTotalTaxes)}</strong>{' '}
                        <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          ({fmtPct3(prop.propertyTaxRate)}
                          {prop.melloRoosMonthly > 0 ? ` + ${fmt(prop.melloRoosMonthly)}/mo` : ''})
                        </span>
                      </div>
                      <div style={{ whiteSpace: 'nowrap' }}>
                        Insurance: <strong>{fmt(pitia.monthlyInsurance)}</strong>
                        {pitia.wildfireInsuranceBumped && (
                          <span
                            title="Auto-adjusted upward because property is in a CAL FIRE High/Very High Fire Hazard Severity Zone (CA FAIR Plan often runs 2–4x standard premiums)."
                            style={{
                              marginLeft: '5px',
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              color: '#b45309',
                              background: '#fef3c7',
                              padding: '1px 5px',
                              borderRadius: '4px',
                              cursor: 'help',
                            }}
                          >
                            {prop.hazardProfile?.wildfireZone === 'Very High' ? 'FAIR Plan est.' : 'High Fire est.'}
                          </span>
                        )}
                      </div>
                      {pitia.monthlyFloodInsurance > 0 && (
                        <div style={{ whiteSpace: 'nowrap' }}>
                          Flood Ins: <strong>{fmt(pitia.monthlyFloodInsurance)}</strong>{' '}
                          <span style={{ fontSize: '0.72rem', color: '#1d4ed8', fontWeight: 600 }}>
                            ({prop.hazardProfile?.floodZone ? `Zone ${prop.hazardProfile.floodZone}` : 'Flood Zone'})
                          </span>
                        </div>
                      )}
                      {pitia.monthlyMI > 0 && (
                        <div style={{ whiteSpace: 'nowrap' }}>
                          MI ({fmtPct3(pitia.miAnnualFactorPct)}): <strong>{fmt(pitia.monthlyMI)}</strong>
                        </div>
                      )}
                      {pitia.monthlyHOA > 0 && (
                        <div style={{ whiteSpace: 'nowrap' }}>
                          HOA: <strong>{fmt(pitia.monthlyHOA)}</strong>
                        </div>
                      )}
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
              <tr>
                <td>
                  <div style={{ fontWeight: 700, color: '#060A2D' }}>Wildfire &amp; Flood</div>
                  <div style={{ fontSize: '0.7rem', fontWeight: 400, color: '#64748b' }}>
                    CAL FIRE &amp; FEMA NFHL
                  </div>
                </td>
                {computed.map(({ prop }) => {
                  const hz = prop.hazardProfile;
                  const wf = hz?.wildfireZone;
                  const floodZone = hz?.floodZone;
                  const floodReq = Boolean(hz?.floodInsuranceRequired);
                  return (
                    <td key={prop.id}>
                      {!hz ? (
                        <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                          Checking hazard zones...
                        </span>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                          {wf && wf !== 'Unknown' && (
                            <span
                              className={`hs-pill ${
                                wf === 'Very High'
                                  ? 'hs-pill-red'
                                  : wf === 'High'
                                  ? 'hs-pill-amber'
                                  : wf === 'Moderate'
                                  ? 'hs-pill-slate'
                                  : 'hs-pill-green'
                              }`}
                              title={
                                wf === 'Very High'
                                  ? `CAL FIRE ${hz.wildfireLabel || 'Very High Fire Hazard Zone'} — often requires CA FAIR Plan coverage (2–4× standard insurance). Insurance estimate auto-adjusted.`
                                  : wf === 'High'
                                  ? `CAL FIRE ${hz.wildfireLabel || 'High Fire Hazard Zone'} — elevated wildfire insurance risk. Insurance estimate auto-adjusted.`
                                  : hz.wildfireLabel || 'CAL FIRE Fire Hazard Severity Zone'
                              }
                            >
                              {wf === 'Very High'
                                ? '🔥 Very High Fire (FAIR Plan risk)'
                                : wf === 'High'
                                ? '🔥 High Fire Hazard Zone'
                                : wf === 'Moderate'
                                ? 'Moderate Fire Zone'
                                : '✓ Standard Fire Zone'}
                            </span>
                          )}
                          {floodZone && (
                            <span
                              className={`hs-pill ${floodReq ? 'hs-pill-blue' : 'hs-pill-green'}`}
                              title={
                                floodReq
                                  ? `FEMA Special Flood Hazard Area (Zone ${floodZone}${hz.floodZoneSubtype ? ` — ${hz.floodZoneSubtype}` : ''}). Flood insurance is typically lender-required; est. added to PITIA.`
                                  : `FEMA Zone ${floodZone}${hz.floodZoneSubtype ? ` — ${hz.floodZoneSubtype}` : ''}. Minimal flood hazard; flood insurance generally not required.`
                              }
                            >
                              {floodReq
                                ? `🌊 FEMA Zone ${floodZone} (Flood Ins. Req.)`
                                : `✓ FEMA Zone ${floodZone} (Minimal Flood)`}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                  );
                })}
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
                        {activeProgram.downPaymentMode === 'fixed_amount' && getEffectivePurchasePrice(prop) > 0
                          ? fmtPct3((ctc.downPayment / getEffectivePurchasePrice(prop)) * 100)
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
                              subtitle: `${activeProgram.label} · ${prop.offerPrice && prop.offerPrice > 0 ? `Offer Price ${fmt(prop.offerPrice)} (List ${fmt(prop.purchasePrice)})` : `List Price ${fmt(prop.purchasePrice)}`}`,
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
                    {prop.offerPrice && prop.offerPrice > 0 && (
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0369a1', marginBottom: '4px' }}>
                        Calc. on Offer {fmt(prop.offerPrice)} (List {fmt(prop.purchasePrice)})
                      </div>
                    )}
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
                        {Object.values(cs.byDestination || {}).map((d) => {
                          // Surface peak evening commute day if it's >= 5 min heavier than average (e.g., Friday PM rush)
                          let peakNote = '';
                          if (d.dailyBreakdown) {
                            const entries = Object.entries(d.dailyBreakdown);
                            let peakDay = '';
                            let peakPm = 0;
                            for (const [k, v] of entries) {
                              if (v && v.eveningMinutes > peakPm) {
                                peakPm = v.eveningMinutes;
                                peakDay = k;
                              }
                            }
                            if (peakDay && peakPm - d.eveningMinutes >= 5) {
                              const dayLabel = ALL_WEEKDAYS.find((w) => w.key === peakDay)?.label || peakDay;
                              peakNote = ` · Peak ${dayLabel} PM ${Math.round(peakPm)}m`;
                            }
                          }
                          const daysText = d.daysOfWeek?.length
                            ? formatDaysOfWeekShort(resolveDestinationDays({ daysOfWeek: d.daysOfWeek, workdaysPerWeek: d.workdaysPerWeek }))
                            : `${d.workdaysPerWeek}d/wk`;
                          return (
                            <div key={d.destinationId} style={{ fontSize: '0.72rem', color: '#475569' }}>
                              <strong>{d.label}</strong> ({daysText}): {Math.round(d.morningMinutes)}m AM / {Math.round(d.eveningMinutes)}m PM ({d.monthlyHours.toFixed(1)} hrs/mo)
                              {peakNote}
                              {d.recommendedLeaveHomeTime ? ` · Leave ~${d.recommendedLeaveHomeTime}` : ''}
                            </div>
                          );
                        })}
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
