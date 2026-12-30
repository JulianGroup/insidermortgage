'use client';

import React, { useMemo, useState } from 'react';
import { Plus, Trash2, UserPlus, Search, Users } from 'lucide-react';
import type {
  AssetSourceType,
  IncomeSourceType,
  LiabilityType,
  WorkspaceBorrower,
} from '../../../lib/homebuyer-types';
import { aggregateBorrowerFinancials } from '../../../lib/homebuyer-engine';
import type { CrmIndexEntry } from '../../lib/crmTypes';

const INCOME_TYPES: IncomeSourceType[] = [
  'Salary',
  'Bonus',
  'Commission',
  'RSU / Stock',
  'Self-Employed',
  'Rental Income',
  'Other',
];

const DEBT_TYPES: LiabilityType[] = [
  'Auto Loan',
  'Credit Card',
  'Student Loan',
  'Personal Loan',
  'Alimony / Child Support',
  'Other Real Estate',
  'Other',
];

const ASSET_TYPES: AssetSourceType[] = [
  'Checking',
  'Savings / HYSA',
  'Brokerage / Investments',
  '401k / Retirement',
  'Gift Funds',
  'Home Sale Proceeds',
  'Other',
];

export interface SuggestedFamilyMember {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  label: string; // e.g. "Wife (CRM Family)" or "Related CRM Contact"
}

interface Props {
  borrowers: WorkspaceBorrower[];
  crmEntries: CrmIndexEntry[];
  suggestedFamily: SuggestedFamilyMember[];
  onChangeBorrowers: (next: WorkspaceBorrower[]) => void;
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.45rem 0.6rem',
  borderRadius: '7px',
  border: '1px solid #cbd5e1',
  fontSize: '0.84rem',
  background: '#fff',
  color: '#0f172a',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.72rem',
  fontWeight: 600,
  color: '#475569',
  marginBottom: '3px',
};

export function createBlankBorrower(firstName = '', lastName = '', email = '', phone = ''): WorkspaceBorrower {
  return {
    id: `brw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    firstName,
    lastName,
    email,
    phone,
    incomeItems: [],
    assetItems: [],
    liabilities: [],
  };
}

export default function BorrowerFinancialsEditor({
  borrowers,
  crmEntries,
  suggestedFamily,
  onChangeBorrowers,
}: Props) {
  const [coBorrowerSearch, setCoBorrowerSearch] = useState('');
  const totals = useMemo(() => aggregateBorrowerFinancials(borrowers), [borrowers]);

  const crmMatches = useMemo(() => {
    const q = coBorrowerSearch.trim().toLowerCase();
    if (!q) return [];
    return crmEntries
      .filter((e) => {
        if (e.status === 'archived') return false;
        const hay = `${e.displayName} ${(e.emails || []).join(' ')} ${(e.memberNames || []).join(' ')}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 5);
  }, [crmEntries, coBorrowerSearch]);

  const updateBorrower = (idx: number, patch: Partial<WorkspaceBorrower>) => {
    const next = [...borrowers];
    next[idx] = { ...next[idx], ...patch };
    onChangeBorrowers(next);
  };

  const removeBorrower = (idx: number) => {
    if (borrowers.length <= 1) return;
    onChangeBorrowers(borrowers.filter((_, i) => i !== idx));
  };

  const addManualBorrower = () => {
    onChangeBorrowers([...borrowers, createBlankBorrower()]);
  };

  const addSuggestedBorrower = (fam: SuggestedFamilyMember) => {
    const exists = borrowers.some(
      (b) =>
        `${b.firstName} ${b.lastName}`.trim().toLowerCase() === `${fam.firstName} ${fam.lastName}`.trim().toLowerCase()
    );
    if (exists) return;
    onChangeBorrowers([
      ...borrowers,
      createBlankBorrower(fam.firstName, fam.lastName, fam.email, fam.phone),
    ]);
  };

  const addFromCrmEntry = (entry: CrmIndexEntry) => {
    const parts = (entry.displayName || '').trim().split(/\s+/);
    onChangeBorrowers([
      ...borrowers,
      createBlankBorrower(
        parts[0] || entry.displayName,
        parts.slice(1).join(' '),
        entry.emails?.[0] || '',
        entry.phones?.[0] || ''
      ),
    ]);
    setCoBorrowerSearch('');
  };

  const fmt = (n: number) => `$${Math.round(n || 0).toLocaleString('en-US')}`;

  return (
    <div
      style={{
        background: '#fff',
        border: '1px solid #e2e8f0',
        borderLeft: '4px solid #16a34a',
        borderRadius: '14px',
        padding: '1.25rem',
        boxShadow: '0 2px 10px rgba(6,10,45,0.04)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      }}
    >
      {/* Header & Totals Banner */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div>
          <h3 style={{ fontSize: '1.08rem', margin: 0, color: '#060A2D' }}>
            Private Qualifying Financials by Borrower (LO + Buyer Only)
          </h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
            Itemize each borrower&apos;s income sources, monthly debts, and available funds. Totals update automatically.
          </p>
        </div>
        <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#15803d', background: '#dcfce7', padding: '4px 10px', borderRadius: '999px' }}>
          Strictly Hidden From Agents
        </span>
      </div>

      {/* Auto-Calculated Household Summary */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '0.75rem',
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '10px',
          padding: '0.85rem 1rem',
        }}
      >
        <div>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            Total Qualifying Monthly Income
          </div>
          <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#060A2D' }}>
            {fmt(totals.qualifyingMonthlyIncome)}/mo
          </div>
        </div>
        <div>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            Total Active Monthly Debts
          </div>
          <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#060A2D' }}>
            {fmt(totals.activeMonthlyDebt)}/mo
          </div>
        </div>
        <div>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            Total Available Funds
          </div>
          <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#15803d' }}>
            {fmt(totals.availableFunds)}
          </div>
        </div>
      </div>

      {/* Auto-detected CRM Family / Spouse Suggestions */}
      {suggestedFamily.length > 0 && (
        <div
          style={{
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            borderRadius: '10px',
            padding: '0.65rem 0.85rem',
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#1e3a8a', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Users size={14} /> Found in Insider CRM Family / Connections:
          </span>
          {suggestedFamily.map((fam) => (
            <button
              key={fam.id}
              type="button"
              onClick={() => addSuggestedBorrower(fam)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '0.3rem 0.65rem',
                borderRadius: '999px',
                border: '1px solid #93c5fd',
                background: '#fff',
                color: '#0468E9',
                fontWeight: 700,
                fontSize: '0.76rem',
                cursor: 'pointer',
              }}
            >
              <UserPlus size={12} /> + Add {fam.firstName} {fam.lastName} ({fam.label})
            </button>
          ))}
        </div>
      )}

      {/* Per-Borrower Cards */}
      {borrowers.map((b, bIdx) => {
        const incomeItems = b.incomeItems || [];
        const assetItems = b.assetItems || [];
        const liabilities = b.liabilities || [];
        const bTotals = aggregateBorrowerFinancials([b]);

        return (
          <div
            key={b.id}
            style={{
              border: '1px solid #cbd5e1',
              borderRadius: '12px',
              padding: '1rem',
              background: '#fcfdff',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.9rem',
            }}
          >
            {/* Borrower Identity Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    background: bIdx === 0 ? '#060A2D' : '#0468E9',
                    color: '#fff',
                    padding: '3px 9px',
                    borderRadius: '999px',
                  }}
                >
                  {bIdx === 0 ? 'BORROWER 1 (PRIMARY)' : `CO-BORROWER ${bIdx + 1}`}
                </span>
                <span style={{ fontSize: '0.8rem', color: '#475569', fontWeight: 600 }}>
                  Income: {fmt(bTotals.qualifyingMonthlyIncome)}/mo · Debt: {fmt(bTotals.activeMonthlyDebt)}/mo · Funds:{' '}
                  {fmt(bTotals.availableFunds)}
                </span>
              </div>
              {borrowers.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeBorrower(bIdx)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    color: '#dc2626',
                    borderRadius: '7px',
                    padding: '0.3rem 0.6rem',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Trash2 size={13} /> Remove Borrower
                </button>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.55rem' }}>
              <div>
                <label style={labelStyle}>First Name</label>
                <input
                  style={inputStyle}
                  value={b.firstName}
                  placeholder="First name"
                  onChange={(e) => updateBorrower(bIdx, { firstName: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Last Name</label>
                <input
                  style={inputStyle}
                  value={b.lastName}
                  placeholder="Last name"
                  onChange={(e) => updateBorrower(bIdx, { lastName: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Email (Portal Login)</label>
                <input
                  style={inputStyle}
                  value={b.email}
                  placeholder="borrower@email.com"
                  onChange={(e) => updateBorrower(bIdx, { email: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Phone (Optional)</label>
                <input
                  style={inputStyle}
                  value={b.phone}
                  placeholder="858-555-0100"
                  onChange={(e) => updateBorrower(bIdx, { phone: e.target.value })}
                />
              </div>
            </div>

            {/* 1. INCOME SOURCES */}
            <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '0.7rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                <strong style={{ fontSize: '0.82rem', color: '#060A2D' }}>
                  Income Sources ({fmt(bTotals.qualifyingMonthlyIncome)}/mo)
                </strong>
                <button
                  type="button"
                  onClick={() =>
                    updateBorrower(bIdx, {
                      incomeItems: [
                        ...incomeItems,
                        { id: `inc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`, type: 'Salary', description: '', monthlyAmount: 0 },
                      ],
                    })
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '0.28rem 0.65rem',
                    borderRadius: '7px',
                    border: '1px solid #cbd5e1',
                    background: '#fff',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={13} /> Add Income
                </button>
              </div>
              {incomeItems.length === 0 ? (
                <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>No income sources added yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {incomeItems.map((item, iIdx) => (
                    <div
                      key={item.id}
                      style={{ display: 'grid', gridTemplateColumns: '155px 1fr 135px 32px', gap: '0.45rem', alignItems: 'center' }}
                    >
                      <select
                        style={inputStyle}
                        value={item.type}
                        onChange={(e) => {
                          const next = [...incomeItems];
                          next[iIdx] = { ...item, type: e.target.value as IncomeSourceType };
                          updateBorrower(bIdx, { incomeItems: next });
                        }}
                      >
                        {INCOME_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <input
                        style={inputStyle}
                        value={item.description || ''}
                        placeholder={
                          item.type === 'Other'
                            ? 'Explain income source (required for Other)...'
                            : 'Employer / notes (optional)'
                        }
                        onChange={(e) => {
                          const next = [...incomeItems];
                          next[iIdx] = { ...item, description: e.target.value };
                          updateBorrower(bIdx, { incomeItems: next });
                        }}
                      />
                      <input
                        type="number"
                        min={0}
                        style={inputStyle}
                        value={item.monthlyAmount || ''}
                        placeholder="$ / mo"
                        onChange={(e) => {
                          const next = [...incomeItems];
                          next[iIdx] = { ...item, monthlyAmount: Number(e.target.value) || 0 };
                          updateBorrower(bIdx, { incomeItems: next });
                        }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateBorrower(bIdx, { incomeItems: incomeItems.filter((x) => x.id !== item.id) })
                        }
                        style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                        title="Remove income source"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 2. MONTHLY DEBTS / LIABILITIES */}
            <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '0.7rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                <strong style={{ fontSize: '0.82rem', color: '#060A2D' }}>
                  Monthly Debts ({fmt(bTotals.activeMonthlyDebt)}/mo active)
                </strong>
                <button
                  type="button"
                  onClick={() =>
                    updateBorrower(bIdx, {
                      liabilities: [
                        ...liabilities,
                        {
                          id: `deb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                          type: 'Auto Loan',
                          description: '',
                          monthlyPayment: 0,
                          paidOffToQualify: false,
                        },
                      ],
                    })
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '0.28rem 0.65rem',
                    borderRadius: '7px',
                    border: '1px solid #cbd5e1',
                    background: '#fff',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={13} /> Add Debt
                </button>
              </div>
              {liabilities.length === 0 ? (
                <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>No monthly debts added yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {liabilities.map((liab, lIdx) => (
                    <div
                      key={liab.id}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '155px 1fr 120px 118px 32px',
                        gap: '0.45rem',
                        alignItems: 'center',
                      }}
                    >
                      <select
                        style={inputStyle}
                        value={liab.type}
                        onChange={(e) => {
                          const next = [...liabilities];
                          next[lIdx] = { ...liab, type: e.target.value as LiabilityType };
                          updateBorrower(bIdx, { liabilities: next });
                        }}
                      >
                        {DEBT_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <input
                        style={inputStyle}
                        value={liab.description || ''}
                        placeholder={liab.type === 'Other' ? 'Explain debt...' : 'Creditor / notes (optional)'}
                        onChange={(e) => {
                          const next = [...liabilities];
                          next[lIdx] = { ...liab, description: e.target.value };
                          updateBorrower(bIdx, { liabilities: next });
                        }}
                      />
                      <input
                        type="number"
                        min={0}
                        style={inputStyle}
                        value={liab.monthlyPayment || ''}
                        placeholder="$ / mo"
                        onChange={(e) => {
                          const next = [...liabilities];
                          next[lIdx] = { ...liab, monthlyPayment: Number(e.target.value) || 0 };
                          updateBorrower(bIdx, { liabilities: next });
                        }}
                      />
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', color: '#475569', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={liab.paidOffToQualify}
                          onChange={(e) => {
                            const next = [...liabilities];
                            next[lIdx] = { ...liab, paidOffToQualify: e.target.checked };
                            updateBorrower(bIdx, { liabilities: next });
                          }}
                        />
                        Paid off to qual.
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateBorrower(bIdx, { liabilities: liabilities.filter((x) => x.id !== liab.id) })
                        }
                        style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                        title="Remove debt"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 3. AVAILABLE FUNDS (DOWN PAYMENT, CLOSING COSTS & RESERVES) */}
            <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '0.7rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                <strong style={{ fontSize: '0.82rem', color: '#060A2D' }}>
                  Available Funds — Down Payment, Closing &amp; Reserves ({fmt(bTotals.availableFunds)})
                </strong>
                <button
                  type="button"
                  onClick={() =>
                    updateBorrower(bIdx, {
                      assetItems: [
                        ...assetItems,
                        { id: `ast_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`, type: 'Checking', description: '', amount: 0 },
                      ],
                    })
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '0.28rem 0.65rem',
                    borderRadius: '7px',
                    border: '1px solid #cbd5e1',
                    background: '#fff',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={13} /> Add Funds
                </button>
              </div>
              {assetItems.length === 0 ? (
                <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>No asset / down payment sources added yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {assetItems.map((item, aIdx) => (
                    <div
                      key={item.id}
                      style={{ display: 'grid', gridTemplateColumns: '175px 1fr 135px 32px', gap: '0.45rem', alignItems: 'center' }}
                    >
                      <select
                        style={inputStyle}
                        value={item.type}
                        onChange={(e) => {
                          const next = [...assetItems];
                          next[aIdx] = { ...item, type: e.target.value as AssetSourceType };
                          updateBorrower(bIdx, { assetItems: next });
                        }}
                      >
                        {ASSET_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <input
                        style={inputStyle}
                        value={item.description || ''}
                        placeholder={
                          item.type === 'Other'
                            ? 'Explain source of funds...'
                            : 'Bank / institution / notes (optional)'
                        }
                        onChange={(e) => {
                          const next = [...assetItems];
                          next[aIdx] = { ...item, description: e.target.value };
                          updateBorrower(bIdx, { assetItems: next });
                        }}
                      />
                      <input
                        type="number"
                        min={0}
                        style={inputStyle}
                        value={item.amount || ''}
                        placeholder="Total $"
                        onChange={(e) => {
                          const next = [...assetItems];
                          next[aIdx] = { ...item, amount: Number(e.target.value) || 0 };
                          updateBorrower(bIdx, { assetItems: next });
                        }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateBorrower(bIdx, { assetItems: assetItems.filter((x) => x.id !== item.id) })
                        }
                        style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                        title="Remove asset source"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Add Co-Borrower Bar (Manual OR Pull from Insider CRM) */}
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={addManualBorrower}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '0.5rem 0.95rem',
            borderRadius: '8px',
            border: '1px solid #0468E9',
            background: '#eff6ff',
            color: '#0468E9',
            fontWeight: 700,
            fontSize: '0.82rem',
            cursor: 'pointer',
          }}
        >
          <UserPlus size={15} /> + Add Co-Borrower / Spouse
        </button>

        {crmEntries.length > 0 && (
          <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '340px' }}>
            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: '10px', top: '11px', color: '#64748b' }} />
              <input
                style={{ ...inputStyle, paddingLeft: '28px' }}
                value={coBorrowerSearch}
                onChange={(e) => setCoBorrowerSearch(e.target.value)}
                placeholder="Or pull co-borrower from Insider CRM..."
              />
            </div>
            {crmMatches.length > 0 && (
              <div
                style={{
                  position: 'absolute',
                  bottom: '100%',
                  left: 0,
                  right: 0,
                  zIndex: 25,
                  background: '#fff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  boxShadow: '0 10px 25px rgba(6,10,45,0.14)',
                  marginBottom: '4px',
                  overflow: 'hidden',
                }}
              >
                {crmMatches.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => addFromCrmEntry(entry)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '0.5rem 0.7rem',
                      background: '#fff',
                      border: 'none',
                      borderBottom: '1px solid #f1f5f9',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: '0.82rem', color: '#0f172a' }}>{entry.displayName}</div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{(entry.emails || []).join(', ')}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
