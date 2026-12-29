'use client';

import React from 'react';
import { NumericFormat } from 'react-number-format';
import { UnderwriteInputs, getLoanProgramLabel } from '../../../lib/financial-engine';

const LOAN_PROGRAM_OPTIONS: Array<{
  id: string;
  label: string;
  loanType: 'fixed' | 'arm';
  loanTermYears: number;
  armFixedYears?: 3 | 5 | 7 | 10;
  ioAllowed: boolean;
}> = [
  { id: 'fixed-30', label: '30-Yr Fixed', loanType: 'fixed', loanTermYears: 30, ioAllowed: true },
  { id: 'fixed-20', label: '20-Yr Fixed', loanType: 'fixed', loanTermYears: 20, ioAllowed: false },
  { id: 'fixed-15', label: '15-Yr Fixed', loanType: 'fixed', loanTermYears: 15, ioAllowed: false },
  { id: 'arm-10', label: '10/6 ARM (30-Yr)', loanType: 'arm', loanTermYears: 30, armFixedYears: 10, ioAllowed: true },
  { id: 'arm-7', label: '7/6 ARM (30-Yr)', loanType: 'arm', loanTermYears: 30, armFixedYears: 7, ioAllowed: true },
  { id: 'arm-5', label: '5/6 ARM (30-Yr)', loanType: 'arm', loanTermYears: 30, armFixedYears: 5, ioAllowed: true },
  { id: 'arm-3', label: '3/6 ARM (30-Yr)', loanType: 'arm', loanTermYears: 30, armFixedYears: 3, ioAllowed: true },
];

interface InputControlPanelProps {
  inputs: UnderwriteInputs;
  onChange: (patch: Partial<UnderwriteInputs>) => void;
  isLockedPublic?: boolean;
  onRequestUnlock?: () => void;
  onSaveScenario?: () => void;
  saveFeedback?: boolean;
}

const currencyFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

export default function InputControlPanel({
  inputs,
  onChange,
  isLockedPublic = false,
  onRequestUnlock,
  onSaveScenario,
  saveFeedback = false,
}: InputControlPanelProps) {
  const downPaymentDollar = Math.round(inputs.purchasePrice * inputs.downPaymentPct);
  const loanAmountDollar = Math.round(inputs.purchasePrice - downPaymentDollar);
  const [loanOptionsOpen, setLoanOptionsOpen] = React.useState(false);

  const isArm = inputs.loanType === 'arm';
  const currentProgramId = isArm
    ? `arm-${inputs.armFixedYears || 7}`
    : `fixed-${inputs.loanTermYears === 15 || inputs.loanTermYears === 20 ? inputs.loanTermYears : 30}`;
  const currentProgram =
    LOAN_PROGRAM_OPTIONS.find((p) => p.id === currentProgramId) || LOAN_PROGRAM_OPTIONS[0];
  const isIoActive = Boolean(inputs.interestOnly && currentProgram.ioAllowed);
  const isCustomLoanProgram = currentProgramId !== 'fixed-30' || isIoActive;
  const shortProgramLabel = getLoanProgramLabel(inputs);
  const isShortArm = isArm && (inputs.armFixedYears || 7) < 10;
  const armFixedYears = inputs.armFixedYears || 7;
  const remainingYearsAfterArm = Math.max(1, 30 - armFixedYears);
  const effectivePostFixedRate =
    inputs.armPostFixedRate !== undefined ? inputs.armPostFixedRate : inputs.interestRate + 0.01;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Acquisition & Financing Inputs */}
      <div className="ra-card bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              backgroundColor: '#060A2D',
              color: '#EFB51E',
              fontWeight: 700,
              fontSize: '0.85rem',
            }}
          >
            2
          </span>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#060A2D', margin: 0 }}>
            Acquisition &amp; Financing
          </h2>
        </div>

        <div className="ra-three-col" style={{ marginBottom: '1.1rem' }}>
          {/* Purchase Price */}
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '0.35rem',
                whiteSpace: 'nowrap',
              }}
            >
              Purchase Price ($)
            </label>
            <NumericFormat
              thousandSeparator=","
              decimalScale={0}
              allowNegative={false}
              prefix="$"
              className="ra-input"
              style={{ fontWeight: 700, padding: '0.6rem 0.7rem' }}
              value={inputs.purchasePrice === 0 ? '' : inputs.purchasePrice}
              onValueChange={(values) =>
                onChange({ purchasePrice: Math.max(0, Number(values.floatValue) || 0) })
              }
              placeholder="$0"
            />
            <span style={{ display: 'block', fontSize: '0.71rem', color: '#64748B', marginTop: '0.25rem' }}>
              Loan: {currencyFmt.format(loanAmountDollar)}
            </span>
          </div>

          {/* Purchase Closing Costs ($) */}
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '0.35rem',
                whiteSpace: 'nowrap',
              }}
            >
              Closing Costs ($)
            </label>
            <NumericFormat
              thousandSeparator=","
              decimalScale={0}
              allowNegative={false}
              prefix="$"
              className="ra-input"
              style={{ fontWeight: 700, padding: '0.6rem 0.7rem' }}
              value={!inputs.closingCosts ? '' : inputs.closingCosts}
              onValueChange={(values) =>
                onChange({ closingCosts: Math.max(0, Number(values.floatValue) || 0) })
              }
              placeholder="$0"
            />
            <span style={{ display: 'block', fontSize: '0.71rem', color: '#64748B', marginTop: '0.25rem' }}>
              Cash in only (no value lift)
            </span>
          </div>

          {/* Make-Ready / Initial CapEx */}
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '0.35rem',
                whiteSpace: 'nowrap',
              }}
            >
              Make-Ready / Rehab ($)
            </label>
            <NumericFormat
              thousandSeparator=","
              decimalScale={0}
              allowNegative={false}
              prefix="$"
              className="ra-input"
              style={{ fontWeight: 700, padding: '0.6rem 0.7rem' }}
              value={inputs.makeReadyCost === 0 ? '' : inputs.makeReadyCost}
              onValueChange={(values) =>
                onChange({ makeReadyCost: Math.max(0, Number(values.floatValue) || 0) })
              }
              placeholder="$0"
            />
            <span style={{ display: 'block', fontSize: '0.71rem', color: '#64748B', marginTop: '0.25rem' }}>
              Adds 1:1 to property value
            </span>
          </div>
        </div>

        {/* Down Payment % Slider + Exact Dollar Input */}
        <div style={{ marginBottom: '1.1rem' }}>
          <div
            className="ra-slider-header"
            style={{ alignItems: 'center', rowGap: '0.35rem' }}
          >
            <label style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155' }}>
              Down Payment
            </label>
            <div
              className="ra-slider-header-value"
              style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}
            >
              <NumericFormat
                thousandSeparator=","
                decimalScale={0}
                allowNegative={false}
                prefix="$"
                className="ra-input"
                aria-label="Exact Down Payment in Dollars"
                style={{
                  width: '126px',
                  padding: '0.3rem 0.55rem',
                  textAlign: 'right',
                  fontWeight: 700,
                }}
                value={downPaymentDollar}
                onValueChange={(values, sourceInfo) => {
                  if (sourceInfo.source !== 'event') return;
                  const rawDollar = Math.max(0, Math.round(values.floatValue || 0));
                  const clamped =
                    inputs.purchasePrice > 0
                      ? Math.min(inputs.purchasePrice, rawDollar)
                      : rawDollar;
                  const nextPct =
                    inputs.purchasePrice > 0 ? clamped / inputs.purchasePrice : 0;
                  onChange({ downPaymentPct: nextPct });
                }}
                placeholder="$0"
              />
              <span
                style={{
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  color: '#060A2D',
                  minWidth: '42px',
                  textAlign: 'right',
                }}
              >
                ({Number((inputs.downPaymentPct * 100).toFixed(1))}%)
              </span>
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(inputs.downPaymentPct * 100)}
            onChange={(e) => onChange({ downPaymentPct: Number(e.target.value) / 100 })}
          />
          <div
            style={{
              position: 'relative',
              height: '1.15rem',
              fontSize: '0.72rem',
              color: '#94A3B8',
              marginTop: '0.2rem',
            }}
          >
            <span style={{ position: 'absolute', left: 0, whiteSpace: 'nowrap' }}>0%</span>
            <span
              style={{
                position: 'absolute',
                left: 'calc(9px + (100% - 18px) * 0.25)',
                transform: 'translateX(-50%)',
                whiteSpace: 'nowrap',
              }}
            >
              25%
            </span>
            <span
              style={{
                position: 'absolute',
                left: '50%',
                transform: 'translateX(-50%)',
                whiteSpace: 'nowrap',
              }}
            >
              50%
            </span>
            <span
              style={{
                position: 'absolute',
                left: 'calc(9px + (100% - 18px) * 0.75)',
                transform: 'translateX(-50%)',
                whiteSpace: 'nowrap',
              }}
            >
              75%
            </span>
            <span style={{ position: 'absolute', right: 0, whiteSpace: 'nowrap' }}>
              100% (All Cash)
            </span>
          </div>
        </div>

        {/* Interest Rate Slider + Input + Progressive Loan Type Options */}
        <div>
          <div
            className="ra-slider-header"
            style={{ alignItems: 'center', rowGap: '0.35rem' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <label style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155' }}>
                Interest Rate ({shortProgramLabel})
              </label>
              <button
                type="button"
                className="no-print"
                onClick={() => setLoanOptionsOpen((prev) => !prev)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.2rem',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: isCustomLoanProgram ? '#92400E' : '#0468E9',
                  backgroundColor: isCustomLoanProgram ? '#FEF3C7' : '#EFF6FF',
                  border: isCustomLoanProgram ? '1px solid #F59E0B' : '1px solid #BFDBFE',
                  borderRadius: '999px',
                  padding: '0.14rem 0.58rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {loanOptionsOpen
                  ? 'Hide Loan Type ▴'
                  : isCustomLoanProgram
                    ? 'Edit Loan Type ▾'
                    : 'Change Loan Type ▾'}
              </button>
            </div>
            <div
              className="ra-slider-header-value"
              style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <input
                type="number"
                min={4.0}
                max={10.0}
                step={0.125}
                className="ra-input"
                style={{ width: '92px', padding: '0.3rem 0.5rem', textAlign: 'right', fontWeight: 700 }}
                value={Number((inputs.interestRate * 100).toFixed(3))}
                onChange={(e) =>
                  onChange({
                    interestRate: Math.min(0.15, Math.max(0, (Number(e.target.value) || 0) / 100)),
                  })
                }
              />
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#060A2D' }}>%</span>
            </div>
          </div>
          <input
            type="range"
            min={4.0}
            max={10.0}
            step={0.125}
            value={Number((inputs.interestRate * 100).toFixed(3))}
            onChange={(e) => onChange({ interestRate: Number(e.target.value) / 100 })}
          />
          <div
            style={{
              position: 'relative',
              height: '1.15rem',
              fontSize: '0.72rem',
              color: '#94A3B8',
              marginTop: '0.2rem',
            }}
          >
            <span style={{ position: 'absolute', left: 0, whiteSpace: 'nowrap' }}>4.000%</span>
            <span
              style={{
                position: 'absolute',
                left: 'calc(9px + (100% - 18px) * 0.333333)',
                transform: 'translateX(-50%)',
                whiteSpace: 'nowrap',
              }}
            >
              6.000%
            </span>
            <span
              style={{
                position: 'absolute',
                left: 'calc(9px + (100% - 18px) * 0.666667)',
                transform: 'translateX(-50%)',
                whiteSpace: 'nowrap',
              }}
            >
              8.000%
            </span>
            <span style={{ position: 'absolute', right: 0, whiteSpace: 'nowrap' }}>10.000%</span>
          </div>

          {loanOptionsOpen && (
            <div
              className="no-print"
              style={{
                marginTop: '0.75rem',
                padding: '0.75rem 0.85rem',
                backgroundColor: '#F8FAFC',
                border: '1.5px solid #BFDBFE',
                borderLeft: '4px solid #0468E9',
                borderRadius: '11px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  marginBottom: '0.6rem',
                }}
              >
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: '#0468E9',
                  }}
                >
                  Loan Program &amp; Amortization
                </span>
                <button
                  type="button"
                  onClick={() => setLoanOptionsOpen(false)}
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    color: '#475569',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: '999px',
                    padding: '0.12rem 0.55rem',
                    cursor: 'pointer',
                  }}
                >
                  Done
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.6rem',
                  flexWrap: 'wrap',
                }}
              >
                <select
                  aria-label="Loan Program"
                  value={currentProgramId}
                  onChange={(e) => {
                    const next =
                      LOAN_PROGRAM_OPTIONS.find((p) => p.id === e.target.value) ||
                      LOAN_PROGRAM_OPTIONS[0];
                    const patch: Partial<UnderwriteInputs> = {
                      loanType: next.loanType,
                      loanTermYears: next.loanTermYears,
                      armFixedYears: next.armFixedYears,
                      interestOnly: next.ioAllowed ? Boolean(inputs.interestOnly) : false,
                    };
                    if (next.loanType === 'arm' && inputs.armPostFixedRate === undefined) {
                      patch.armPostFixedRate = Number((inputs.interestRate + 0.01).toFixed(5));
                    }
                    onChange(patch);
                  }}
                  style={{
                    flex: '1 1 170px',
                    padding: '0.45rem 0.65rem',
                    border: '1px solid #CBD5E1',
                    borderRadius: '8px',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    color: '#060A2D',
                    backgroundColor: '#FFFFFF',
                  }}
                >
                  {LOAN_PROGRAM_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <label
                  title={
                    currentProgram.ioAllowed
                      ? 'Model interest-only payments during the initial period'
                      : 'Interest-Only is available on 30-Yr Fixed and ARM programs'
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.45rem 0.7rem',
                    borderRadius: '8px',
                    backgroundColor: !currentProgram.ioAllowed
                      ? '#F1F5F9'
                      : isIoActive
                        ? '#EFF6FF'
                        : '#FFFFFF',
                    border: isIoActive ? '1px solid #0468E9' : '1px solid #CBD5E1',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: isIoActive ? '#0468E9' : '#060A2D',
                    opacity: currentProgram.ioAllowed ? 1 : 0.48,
                    cursor: currentProgram.ioAllowed ? 'pointer' : 'not-allowed',
                    userSelect: 'none',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isIoActive}
                    disabled={!currentProgram.ioAllowed}
                    onChange={(e) => onChange({ interestOnly: e.target.checked })}
                    style={{ width: '15px', height: '15px', accentColor: '#0468E9' }}
                  />
                  <span>Interest-Only (I/O)</span>
                </label>
              </div>

              {isShortArm ? (
                <div
                  style={{
                    marginTop: '0.65rem',
                    paddingTop: '0.65rem',
                    borderTop: '1px dashed #CBD5E1',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.6rem',
                      flexWrap: 'wrap',
                    }}
                  >
                    <label
                      htmlFor="ra-arm-post-fixed-rate"
                      style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}
                    >
                      Assumed Post-Fixed Rate (Yr {armFixedYears + 1}–10)
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <input
                        id="ra-arm-post-fixed-rate"
                        type="number"
                        min={3.0}
                        max={14.0}
                        step={0.125}
                        className="ra-input"
                        style={{
                          width: '86px',
                          padding: '0.28rem 0.45rem',
                          textAlign: 'right',
                          fontWeight: 700,
                          fontSize: '0.84rem',
                        }}
                        value={Number((effectivePostFixedRate * 100).toFixed(3))}
                        onChange={(e) =>
                          onChange({
                            armPostFixedRate: Math.min(
                              0.15,
                              Math.max(0, (Number(e.target.value) || 0) / 100)
                            ),
                          })
                        }
                      />
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#060A2D' }}>
                        %
                      </span>
                    </div>
                  </div>
                  <p
                    style={{
                      margin: '0.45rem 0 0',
                      fontSize: '0.72rem',
                      color: '#64748B',
                      lineHeight: 1.45,
                    }}
                  >
                    <strong>Disclosure:</strong> Assumes a 30-yr loan (amortizing over the remaining{' '}
                    {remainingYearsAfterArm} yrs after the {armFixedYears}-yr{' '}
                    {isIoActive ? 'Interest-Only payment' : 'fixed'} period). Typical ARM rate
                    programs adjust every 6 months based on SOFR + margin, subject to caps.
                  </p>
                </div>
              ) : (
                <p
                  style={{
                    margin: '0.5rem 0 0',
                    fontSize: '0.72rem',
                    color: '#64748B',
                    lineHeight: 1.45,
                  }}
                >
                  {isIoActive ? (
                    <>
                      <strong>I/O Note:</strong> Interest-Only for Years 1–10; principal amortizes
                      over the remaining 20 years starting Year 11.
                    </>
                  ) : isArm ? (
                    <>
                      <strong>10/6 ARM:</strong> Fixed for the entire 10-year pro-forma window;
                      typical ARM rate programs adjust every 6 months based on SOFR + margin
                      starting Year 11, subject to caps.
                    </>
                  ) : (
                    'Switch to 15/20-Yr Fixed, a 3/5/7/10-Yr ARM, or Interest-Only to compare financing structures.'
                  )}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Months Until Property Is Ready for Rent (0-24 Months) */}
        <div style={{ marginTop: '1.1rem', paddingTop: '1rem', borderTop: '1px dashed #E2E8F0' }}>
          <div className="ra-slider-header">
            <label style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155' }}>
              Months Until Ready for Rent
            </label>
            <span
              className="ra-slider-header-value"
              style={{ fontSize: '0.86rem', fontWeight: 700, color: '#060A2D' }}
            >
              {(() => {
                const m = inputs.makeReadyMonths ?? 0;
                if (m === 0) return 'Ready Immediately (0 mos)';
                if (m === 12) return '12 Months (1 Year)';
                if (m === 24) return '24 Months (2 Years)';
                return `${m} ${m === 1 ? 'Month' : 'Months'}`;
              })()}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={24}
            step={1}
            value={inputs.makeReadyMonths ?? 0}
            onChange={(e) => onChange({ makeReadyMonths: Number(e.target.value) })}
          />
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '0.35rem',
              fontSize: '0.72rem',
              color: '#94A3B8',
              marginTop: '0.2rem',
            }}
          >
            <span>0 mos (Immediate)</span>
            <span>12 mos (1 Yr)</span>
            <span>24 mos (2 Yrs)</span>
          </div>
        </div>
      </div>

      {/* Operating Expense Assumptions */}
      <div className="ra-card bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              backgroundColor: '#060A2D',
              color: '#EFB51E',
              fontWeight: 700,
              fontSize: '0.85rem',
            }}
          >
            3
          </span>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#060A2D', margin: 0 }}>
            Operating Expense Ratios
          </h2>
        </div>

        {/* TOP HALF: Four User Entry Fields */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: '0.75rem',
            paddingBottom: '1.1rem',
            marginBottom: '1.1rem',
            borderBottom: '1px dashed #E2E8F0',
          }}
        >
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '0.25rem',
              }}
            >
              Property Tax Rate (%)
            </label>
            <input
              type="number"
              min={0.5}
              max={3.0}
              step={0.05}
              className="ra-input"
              value={Number((inputs.propertyTaxRate * 100).toFixed(2))}
              onChange={(e) =>
                onChange({ propertyTaxRate: Math.max(0, (Number(e.target.value) || 0) / 100) })
              }
            />
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '0.25rem',
              }}
            >
              Insurance Rate (%)
            </label>
            <input
              type="number"
              min={0.1}
              max={1.5}
              step={0.05}
              className="ra-input"
              value={Number((inputs.insuranceRate * 100).toFixed(2))}
              onChange={(e) =>
                onChange({ insuranceRate: Math.max(0, (Number(e.target.value) || 0) / 100) })
              }
            />
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '0.25rem',
              }}
            >
              Monthly HOA ($/mo)
            </label>
            <NumericFormat
              thousandSeparator=","
              decimalScale={0}
              allowNegative={false}
              prefix="$"
              className="ra-input"
              value={inputs.monthlyHoa === 0 ? '' : inputs.monthlyHoa}
              onValueChange={(values) =>
                onChange({ monthlyHoa: Math.max(0, Number(values.floatValue) || 0) })
              }
              placeholder="$0"
            />
          </div>

          <div>
            <label
              style={{
                display: 'block',
                fontSize: '0.78rem',
                fontWeight: 600,
                color: '#334155',
                marginBottom: '0.25rem',
              }}
            >
              Maintenance ($/mo)
            </label>
            <NumericFormat
              thousandSeparator=","
              decimalScale={0}
              allowNegative={false}
              prefix="$"
              className="ra-input"
              value={inputs.monthlyMaintenance ?? 200}
              onValueChange={(values) =>
                onChange({ monthlyMaintenance: Math.max(0, Number(values.floatValue) || 0) })
              }
              placeholder="$200"
            />
          </div>
        </div>

        {/* BOTTOM HALF: All Operating Expense Sliders */}
        {/* Vacancy Rate */}
        <div style={{ marginBottom: '1rem' }}>
          <div className="ra-slider-header" style={{ marginBottom: '0.3rem' }}>
            <label style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155' }}>
              Vacancy Rate (%)
            </label>
            <span
              className="ra-slider-header-value"
              style={{ fontSize: '0.88rem', fontWeight: 700, color: '#060A2D' }}
            >
              {(inputs.vacancyRate * 100).toFixed(1)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={10}
            step={0.5}
            value={Number((inputs.vacancyRate * 100).toFixed(1))}
            onChange={(e) => onChange({ vacancyRate: Number(e.target.value) / 100 })}
          />
        </div>

        {/* Property Management Fee */}
        <div style={{ marginBottom: '1.1rem' }}>
          <div className="ra-slider-header" style={{ marginBottom: '0.3rem' }}>
            <label style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155' }}>
              Property Management Fee (% of EGI)
            </label>
            <span
              className="ra-slider-header-value"
              style={{ fontSize: '0.88rem', fontWeight: 700, color: '#060A2D' }}
            >
              {(inputs.propMgmtRate * 100).toFixed(0)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={Math.round(inputs.propMgmtRate * 100)}
            onChange={(e) => onChange({ propMgmtRate: Number(e.target.value) / 100 })}
          />
        </div>

        {/* Annual Tax & Insurance Escalations Sliders */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '0.85rem 0.9rem',
            paddingTop: '0.25rem',
          }}
        >
          <div>
            <div className="ra-slider-header" style={{ marginBottom: '0.25rem' }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>
                Property Tax Escalation (%/yr)
              </label>
              <span
                className="ra-slider-header-value"
                style={{ fontSize: '0.8rem', fontWeight: 700, color: '#060A2D' }}
              >
                {((inputs.propertyTaxGrowthRate ?? 0.02) * 100).toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={5}
              step={0.5}
              value={Number(((inputs.propertyTaxGrowthRate ?? 0.02) * 100).toFixed(1))}
              onChange={(e) => onChange({ propertyTaxGrowthRate: Number(e.target.value) / 100 })}
            />
            <span style={{ fontSize: '0.7rem', color: '#64748B' }}>Default 2.0% (CA Prop 13)</span>
          </div>

          <div>
            <div className="ra-slider-header" style={{ marginBottom: '0.25rem' }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>
                Insurance Escalation (%/yr)
              </label>
              <span
                className="ra-slider-header-value"
                style={{ fontSize: '0.8rem', fontWeight: 700, color: '#060A2D' }}
              >
                {((inputs.insuranceGrowthRate ?? 0.05) * 100).toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={Number(((inputs.insuranceGrowthRate ?? 0.05) * 100).toFixed(1))}
              onChange={(e) => onChange({ insuranceGrowthRate: Number(e.target.value) / 100 })}
            />
            <span style={{ fontSize: '0.7rem', color: '#64748B' }}>Default 5.0% inflation</span>
          </div>
        </div>
      </div>

      {/* Exit Engine & Growth Assumptions */}
      <div
        className="ra-card bg-white rounded-2xl border border-slate-200 p-6 shadow-sm"
        style={{ position: 'relative' }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '28px',
                height: '28px',
                borderRadius: '50%',
                backgroundColor: '#060A2D',
                color: '#EFB51E',
                fontWeight: 700,
                fontSize: '0.85rem',
              }}
            >
              4
            </span>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#060A2D', margin: 0 }}>
              10-Year Growth &amp; Exit Engine
            </h2>
          </div>
          {isLockedPublic && (
            <button
              type="button"
              onClick={onRequestUnlock}
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                padding: '0.3rem 0.7rem',
                borderRadius: '999px',
                backgroundColor: '#FEF3C7',
                color: '#92400E',
                border: '1px solid #FDE68A',
                cursor: 'pointer',
              }}
            >
              🔒 Unlock 10-Yr Model
            </button>
          )}
        </div>

        {/* Annual Rent Growth */}
        <div style={{ marginBottom: '0.95rem' }}>
          <div className="ra-slider-header" style={{ marginBottom: '0.3rem' }}>
            <label style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155' }}>
              Annual Rent Growth (%)
            </label>
            <span
              className="ra-slider-header-value"
              style={{ fontSize: '0.88rem', fontWeight: 700, color: '#060A2D' }}
            >
              {(inputs.annualRentGrowth * 100).toFixed(1)}%/yr
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={8}
            step={0.5}
            value={Number((inputs.annualRentGrowth * 100).toFixed(1))}
            onChange={(e) => onChange({ annualRentGrowth: Number(e.target.value) / 100 })}
          />
        </div>

        {/* Annual Appreciation */}
        <div style={{ marginBottom: '0.95rem' }}>
          <div className="ra-slider-header" style={{ marginBottom: '0.3rem' }}>
            <label style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155' }}>
              Annual Property Appreciation (%)
            </label>
            <span
              className="ra-slider-header-value"
              style={{ fontSize: '0.88rem', fontWeight: 700, color: '#060A2D' }}
            >
              {(inputs.annualAppreciation * 100).toFixed(1)}%/yr
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={10}
            step={0.5}
            value={Number((inputs.annualAppreciation * 100).toFixed(1))}
            onChange={(e) => onChange({ annualAppreciation: Number(e.target.value) / 100 })}
          />
        </div>

        {/* Selling Cost % */}
        <div>
          <div className="ra-slider-header" style={{ marginBottom: '0.3rem' }}>
            <label style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155' }}>
              Selling Cost (%)
            </label>
            <span
              className="ra-slider-header-value"
              style={{ fontSize: '0.88rem', fontWeight: 700, color: '#060A2D' }}
            >
              {(inputs.sellingCostPct * 100).toFixed(1)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={8}
            step={0.5}
            value={Number((inputs.sellingCostPct * 100).toFixed(1))}
            onChange={(e) => onChange({ sellingCostPct: Number(e.target.value) / 100 })}
          />
        </div>

        {/* Valuation & Cost Basis Assumption Disclosure */}
        <div
          style={{
            marginTop: '0.95rem',
            padding: '0.65rem 0.75rem',
            backgroundColor: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: '8px',
            fontSize: '0.74rem',
            color: '#475569',
            lineHeight: 1.45,
          }}
        >
          <strong style={{ color: '#060A2D' }}>Valuation Assumption:</strong> Make-Ready / Rehab Cost
          increases starting property value <strong>1:1</strong> (compounding with annual
          appreciation). Purchase Closing Costs are treated as upfront cash invested only and do not
          increase property value.
        </div>

        {onSaveScenario && (
          <div
            className="no-print"
            style={{
              marginTop: '1rem',
              paddingTop: '0.9rem',
              borderTop: '1px solid #E2E8F0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.65rem',
            }}
          >
            <span style={{ fontSize: '0.78rem', color: '#475569' }}>
              Finished entering your numbers? Save this property to compare side by side.
            </span>
            <button
              type="button"
              onClick={onSaveScenario}
              title="Save this property scenario on your device"
              style={{
                padding: '0.52rem 1.05rem',
                borderRadius: '8px',
                border: saveFeedback ? '1px solid #15803D' : '1px solid #060A2D',
                backgroundColor: saveFeedback ? '#15803D' : '#060A2D',
                color: saveFeedback ? '#FFFFFF' : '#EFB51E',
                fontSize: '0.84rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
              }}
            >
              {saveFeedback ? '✓ Saved on Device!' : '💾 Save Scenario'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
