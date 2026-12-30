'use client';

import React, { useMemo } from 'react';
import {
  CRM_ASSET_TYPES,
  CRM_LIABILITY_TYPES,
  RETIREMENT_ASSET_TYPES,
  makeId,
  type CrmAssetAccount,
  type CrmAssetType,
  type CrmContact,
  type CrmFinancials,
  type CrmLiabilityAccount,
  type CrmLiabilityType,
} from '../../lib/crmTypes';
import { crmStyles } from './crmStyles';

export function todayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface CrmFinancialSummary {
  qualifyingMonthlyIncome: number;
  totalAssetsBalance: number;
  availableCashForClosing: number;
  reserveEligibleRemainingAssets: number;
  activeMonthlyDebt: number;
  activeDebtBalance: number;
  debtsToBePaidOffAtClosing: number;
}

/**
 * Computes exact underwriting totals from an Insider CRM contact:
 * - Income: sum of all members' incomeSources[].monthlyAmount
 * - Cash available for Down Payment / Closing: sum of assets[].amtAvailForDownPmt (blank = 0)
 * - Reserve-eligible remaining assets: sum of max(0, appxBalance - amtAvailForDownPmt)
 *   with 70% factor applied to 401k / IRA / ROTH IRA accounts
 * - Active Monthly Debts: sum of liabilities[].minimumPayment where intendToPayoffToQualify === false
 * - Other Debts to Be Paid Off: sum of liabilities[].balance where intendToPayoffToQualify === true
 */
export function summarizeCrmContactFinancials(contact: CrmContact): CrmFinancialSummary {
  let qualifyingMonthlyIncome = 0;
  for (const m of contact.members || []) {
    for (const inc of m.incomeSources || []) {
      qualifyingMonthlyIncome += Math.max(0, Number(inc.monthlyAmount) || 0);
    }
  }

  let totalAssetsBalance = 0;
  let availableCashForClosing = 0;
  let reserveEligibleRemainingAssets = 0;

  for (const ast of contact.financials?.assets || []) {
    const bal = Math.max(0, Number(ast.appxBalance) || 0);
    const avail = Math.max(0, Number(ast.amtAvailForDownPmt) || 0); // Blank defaults to 0
    const diff = Math.max(0, bal - avail);
    const isRetirement = RETIREMENT_ASSET_TYPES.includes(ast.assetType);
    const reserveFactor = isRetirement ? 0.7 : 1.0;

    totalAssetsBalance += bal;
    availableCashForClosing += avail;
    reserveEligibleRemainingAssets += diff * reserveFactor;
  }

  let activeMonthlyDebt = 0;
  let activeDebtBalance = 0;
  let debtsToBePaidOffAtClosing = 0;

  for (const liab of contact.financials?.liabilities || []) {
    const bal = Math.max(0, Number(liab.balance) || 0);
    const minPmt = Math.max(0, Number(liab.minimumPayment) || 0);
    if (liab.intendToPayoffToQualify) {
      debtsToBePaidOffAtClosing += bal;
    } else {
      activeMonthlyDebt += minPmt;
      activeDebtBalance += bal;
    }
  }

  return {
    qualifyingMonthlyIncome: Math.round(qualifyingMonthlyIncome * 100) / 100,
    totalAssetsBalance: Math.round(totalAssetsBalance * 100) / 100,
    availableCashForClosing: Math.round(availableCashForClosing * 100) / 100,
    reserveEligibleRemainingAssets: Math.round(reserveEligibleRemainingAssets * 100) / 100,
    activeMonthlyDebt: Math.round(activeMonthlyDebt * 100) / 100,
    activeDebtBalance: Math.round(activeDebtBalance * 100) / 100,
    debtsToBePaidOffAtClosing: Math.round(debtsToBePaidOffAtClosing * 100) / 100,
  };
}

interface Props {
  contact: CrmContact;
  onChangeFinancials: (next: CrmFinancials) => void;
}

const fmt = (n: number) => `$${Math.round(n || 0).toLocaleString('en-US')}`;

const cellInput: React.CSSProperties = {
  width: '100%',
  padding: '0.38rem 0.5rem',
  borderRadius: '6px',
  border: '1px solid #CBD5E1',
  fontSize: '0.82rem',
  background: '#FFFFFF',
  color: '#0F172A',
};

const dateStampInput: React.CSSProperties = {
  width: '100%',
  padding: '0.38rem 0.45rem',
  borderRadius: '6px',
  border: '1px solid #E2E8F0',
  fontSize: '0.76rem',
  background: '#F1F5F9',
  color: '#64748B',
  cursor: 'not-allowed',
  textAlign: 'center',
};

export default function ContactFinancialsTab({ contact, onChangeFinancials }: Props) {
  const assets = contact.financials?.assets || [];
  const liabilities = contact.financials?.liabilities || [];
  const summary = useMemo(() => summarizeCrmContactFinancials(contact), [contact]);

  // "Whose Acct" dropdown options: Joint (default) + every member from People tab + Other
  const ownerOptions = useMemo(() => {
    const names = (contact.members || [])
      .map((m) => (m.firstName || '').trim() || `${m.firstName || ''} ${m.lastName || ''}`.trim())
      .filter(Boolean);
    const unique = Array.from(new Set(['Joint', ...names, 'Other']));
    return unique;
  }, [contact.members]);

  const setAssets = (nextAssets: CrmAssetAccount[]) => {
    onChangeFinancials({ assets: nextAssets, liabilities });
  };

  const setLiabilities = (nextLiabilities: CrmLiabilityAccount[]) => {
    onChangeFinancials({ assets, liabilities: nextLiabilities });
  };

  const addAsset = () => {
    const next: CrmAssetAccount = {
      id: makeId('ast'),
      assetType: 'Checking',
      whoseAcct: 'Joint',
      appxBalance: 0,
      acctLast4: '',
      institution: '',
      amtAvailForDownPmt: 0,
      updatedAt: todayIsoDate(),
    };
    setAssets([...assets, next]);
  };

  const updateAsset = (id: string, patch: Partial<CrmAssetAccount>, stampDate = false) => {
    setAssets(
      assets.map((a) =>
        a.id === id
          ? {
              ...a,
              ...patch,
              updatedAt: stampDate ? todayIsoDate() : a.updatedAt,
            }
          : a
      )
    );
  };

  const addLiability = () => {
    const next: CrmLiabilityAccount = {
      id: makeId('liab'),
      liabilityType: 'Credit Card',
      whoseAcct: 'Joint',
      balance: 0,
      minimumPayment: 0,
      intendToPayoffToQualify: false,
      creditorName: '',
      notes: '',
      updatedAt: todayIsoDate(),
    };
    setLiabilities([...liabilities, next]);
  };

  const updateLiability = (id: string, patch: Partial<CrmLiabilityAccount>, stampDate = false) => {
    setLiabilities(
      liabilities.map((l) =>
        l.id === id
          ? {
              ...l,
              ...patch,
              updatedAt: stampDate ? todayIsoDate() : l.updatedAt,
            }
          : l
      )
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* Household Financial Rollup Strip */}
      <div
        style={{
          ...crmStyles.card,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
          gap: '0.75rem',
          background: '#F8FAFC',
          borderLeft: '4px solid #0468E9',
        }}
      >
        <div>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
            Qualifying Income (from People)
          </div>
          <div style={{ fontSize: '1.12rem', fontWeight: 800, color: '#060A2D' }}>
            {fmt(summary.qualifyingMonthlyIncome)}/mo
          </div>
        </div>
        <div>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
            Cash Avail for Down Pmt
          </div>
          <div style={{ fontSize: '1.12rem', fontWeight: 800, color: '#15803D' }}>
            {fmt(summary.availableCashForClosing)}
          </div>
        </div>
        <div>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
            Reserve-Eligible Remaining
          </div>
          <div style={{ fontSize: '1.12rem', fontWeight: 800, color: '#0468E9' }}>
            {fmt(summary.reserveEligibleRemainingAssets)}
          </div>
          <div style={{ fontSize: '0.67rem', color: '#64748B' }}>70% on 401k / IRA / ROTH</div>
        </div>
        <div>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
            Active Monthly Debts
          </div>
          <div style={{ fontSize: '1.12rem', fontWeight: 800, color: '#060A2D' }}>
            {fmt(summary.activeMonthlyDebt)}/mo
          </div>
        </div>
        <div>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
            Other Debts to Pay Off (Y)
          </div>
          <div style={{ fontSize: '1.12rem', fontWeight: 800, color: summary.debtsToBePaidOffAtClosing > 0 ? '#C2410C' : '#64748B' }}>
            {fmt(summary.debtsToBePaidOffAtClosing)}
          </div>
          <div style={{ fontSize: '0.67rem', color: '#64748B' }}>Added to HomeSearch Cash to Close</div>
        </div>
      </div>

      {/* ==================== BOX 3: ASSETS OVERVIEW ==================== */}
      <div style={{ ...crmStyles.card, padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            background: '#060A2D',
            color: '#FFFFFF',
            padding: '0.75rem 1rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <div>
            <strong style={{ fontSize: '0.98rem' }}>Box 3: Assets Overview — Detail of Asset Accounts</strong>
            <div style={{ fontSize: '0.74rem', color: '#CBD5E1' }}>
              Cash to Close uses &ldquo;Amt Avail for Down Pmt / Cash&rdquo; (blank = $0). Difference counts toward Reserves (70% on 401k/IRA/ROTH).
            </div>
          </div>
          <button
            type="button"
            onClick={addAsset}
            style={{
              padding: '0.4rem 0.85rem',
              borderRadius: '8px',
              border: 'none',
              background: '#EFB51E',
              color: '#060A2D',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            + Add Asset Account
          </button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', minWidth: '880px' }}>
            <thead>
              <tr style={{ background: '#F1F5F9', color: '#334155', textAlign: 'left', borderBottom: '2px solid #CBD5E1' }}>
                <th style={{ padding: '0.55rem 0.65rem', width: '23%' }}>Asset Type</th>
                <th style={{ padding: '0.55rem 0.5rem', width: '11%' }}>Whose Acct</th>
                <th style={{ padding: '0.55rem 0.5rem', width: '13%' }}>Appx Balance ($)</th>
                <th style={{ padding: '0.55rem 0.5rem', width: '9%' }}>Last 4#</th>
                <th style={{ padding: '0.55rem 0.5rem', width: '14%' }}>Institution</th>
                <th style={{ padding: '0.55rem 0.5rem', width: '15%' }}>Amt Avail for Down Pmt / Cash ($)</th>
                <th style={{ padding: '0.55rem 0.5rem', width: '11%' }}>Updated</th>
                <th style={{ padding: '0.55rem 0.4rem', width: '4%' }} />
              </tr>
            </thead>
            <tbody>
              {assets.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '1.5rem', textAlign: 'center', color: '#64748B' }}>
                    No asset accounts entered yet. Click <strong>+ Add Asset Account</strong> to begin.
                  </td>
                </tr>
              ) : (
                assets.map((row) => (
                  <tr key={row.id} style={{ borderBottom: '1px solid #E2E8F0' }}>
                    <td style={{ padding: '0.45rem 0.55rem' }}>
                      <select
                        style={cellInput}
                        value={row.assetType}
                        onChange={(e) => updateAsset(row.id, { assetType: e.target.value as CrmAssetType })}
                      >
                        {CRM_ASSET_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <select
                        style={cellInput}
                        value={row.whoseAcct || 'Joint'}
                        onChange={(e) => updateAsset(row.id, { whoseAcct: e.target.value })}
                      >
                        {ownerOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <input
                        type="number"
                        min={0}
                        style={cellInput}
                        value={row.appxBalance === 0 ? '' : row.appxBalance}
                        placeholder="0"
                        onChange={(e) =>
                          updateAsset(row.id, { appxBalance: Number(e.target.value) || 0 }, true)
                        }
                      />
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <input
                        style={cellInput}
                        maxLength={8}
                        value={row.acctLast4 || ''}
                        placeholder="1234"
                        onChange={(e) => updateAsset(row.id, { acctLast4: e.target.value })}
                      />
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <input
                        style={cellInput}
                        value={row.institution || ''}
                        placeholder="Vanguard, Chase..."
                        onChange={(e) => updateAsset(row.id, { institution: e.target.value })}
                      />
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <input
                        type="number"
                        min={0}
                        style={cellInput}
                        value={row.amtAvailForDownPmt === 0 ? '' : row.amtAvailForDownPmt}
                        placeholder="0"
                        onChange={(e) =>
                          updateAsset(row.id, { amtAvailForDownPmt: Number(e.target.value) || 0 }, true)
                        }
                      />
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <input
                        type="text"
                        readOnly
                        disabled
                        style={dateStampInput}
                        value={row.updatedAt || '—'}
                        title="Auto-updates whenever Balance or Amt Avail changes"
                      />
                    </td>
                    <td style={{ padding: '0.45rem 0.35rem', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => setAssets(assets.filter((x) => x.id !== row.id))}
                        style={{ background: 'none', border: 'none', color: '#DC2626', cursor: 'pointer', fontWeight: 700 }}
                        title="Remove asset row"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr style={{ background: '#F8FAFC', borderTop: '2px solid #060A2D', fontWeight: 800, color: '#060A2D' }}>
                <td colSpan={2} style={{ padding: '0.65rem 0.65rem' }}>
                  Total Assets ({assets.length})
                </td>
                <td style={{ padding: '0.65rem 0.5rem', fontSize: '0.92rem' }}>{fmt(summary.totalAssetsBalance)}</td>
                <td colSpan={2} style={{ padding: '0.65rem 0.5rem', fontSize: '0.76rem', fontWeight: 600, color: '#475569' }}>
                  Reserve-Eligible Diff (70% ret.): <strong>{fmt(summary.reserveEligibleRemainingAssets)}</strong>
                </td>
                <td style={{ padding: '0.65rem 0.5rem', fontSize: '0.92rem', color: '#15803D' }}>
                  {fmt(summary.availableCashForClosing)}
                </td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* ==================== BOX 4: LIABILITIES (EXPENSES) ==================== */}
      <div style={{ ...crmStyles.card, padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            background: '#060A2D',
            color: '#FFFFFF',
            padding: '0.75rem 1rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <div>
            <strong style={{ fontSize: '0.98rem' }}>Box 4: Liabilities (Expenses) — Non-Real Estate</strong>
            <div style={{ fontSize: '0.74rem', color: '#CBD5E1' }}>
              Items marked &ldquo;Y&rdquo; (Payoff to Qualify) are excluded from Monthly DTI and added to HomeSearch Cash to Close as &ldquo;Other debts to be paid off.&rdquo;
            </div>
          </div>
          <button
            type="button"
            onClick={addLiability}
            style={{
              padding: '0.4rem 0.85rem',
              borderRadius: '8px',
              border: 'none',
              background: '#EFB51E',
              color: '#060A2D',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            + Add Liability
          </button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', minWidth: '920px' }}>
            <thead>
              <tr style={{ background: '#F1F5F9', color: '#334155', textAlign: 'left', borderBottom: '2px solid #CBD5E1' }}>
                <th style={{ padding: '0.55rem 0.65rem', width: '16%' }}>Liability Type</th>
                <th style={{ padding: '0.55rem 0.45rem', width: '11%' }}>Whose Acct</th>
                <th style={{ padding: '0.55rem 0.45rem', width: '11%' }}>Balance ($)</th>
                <th style={{ padding: '0.55rem 0.45rem', width: '11%' }}>Min Pmt/mo ($)</th>
                <th style={{ padding: '0.55rem 0.45rem', width: '10%' }}>Payoff to Qualify?</th>
                <th style={{ padding: '0.55rem 0.45rem', width: '13%' }}>Creditor Name</th>
                <th style={{ padding: '0.55rem 0.45rem', width: '14%' }}>Rate / Notes</th>
                <th style={{ padding: '0.55rem 0.45rem', width: '10%' }}>Updated</th>
                <th style={{ padding: '0.55rem 0.35rem', width: '4%' }} />
              </tr>
            </thead>
            <tbody>
              {liabilities.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: '1.5rem', textAlign: 'center', color: '#64748B' }}>
                    No non-real-estate liabilities entered yet. Click <strong>+ Add Liability</strong> to begin.
                  </td>
                </tr>
              ) : (
                liabilities.map((row) => (
                  <tr
                    key={row.id}
                    style={{
                      borderBottom: '1px solid #E2E8F0',
                      background: row.intendToPayoffToQualify ? '#FFF7ED' : '#FFFFFF',
                    }}
                  >
                    <td style={{ padding: '0.45rem 0.55rem' }}>
                      <select
                        style={cellInput}
                        value={row.liabilityType}
                        onChange={(e) =>
                          updateLiability(row.id, { liabilityType: e.target.value as CrmLiabilityType })
                        }
                      >
                        {CRM_LIABILITY_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <select
                        style={cellInput}
                        value={row.whoseAcct || 'Joint'}
                        onChange={(e) => updateLiability(row.id, { whoseAcct: e.target.value })}
                      >
                        {ownerOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <input
                        type="number"
                        min={0}
                        style={cellInput}
                        value={row.balance === 0 ? '' : row.balance}
                        placeholder="0"
                        onChange={(e) =>
                          updateLiability(row.id, { balance: Number(e.target.value) || 0 }, true)
                        }
                      />
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <input
                        type="number"
                        min={0}
                        style={cellInput}
                        value={row.minimumPayment === 0 ? '' : row.minimumPayment}
                        placeholder="0"
                        onChange={(e) =>
                          updateLiability(row.id, { minimumPayment: Number(e.target.value) || 0 }, true)
                        }
                      />
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <select
                        style={{
                          ...cellInput,
                          fontWeight: 700,
                          color: row.intendToPayoffToQualify ? '#C2410C' : '#0F172A',
                        }}
                        value={row.intendToPayoffToQualify ? 'Y' : 'N'}
                        onChange={(e) =>
                          updateLiability(row.id, { intendToPayoffToQualify: e.target.value === 'Y' }, true)
                        }
                      >
                        <option value="N">N</option>
                        <option value="Y">Y (Pay off)</option>
                      </select>
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <input
                        style={cellInput}
                        value={row.creditorName || ''}
                        placeholder="Chase, Toyota..."
                        onChange={(e) => updateLiability(row.id, { creditorName: e.target.value })}
                      />
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <input
                        style={cellInput}
                        value={row.notes || ''}
                        placeholder="APR, lease term, notes"
                        onChange={(e) => updateLiability(row.id, { notes: e.target.value })}
                      />
                    </td>
                    <td style={{ padding: '0.45rem 0.4rem' }}>
                      <input
                        type="text"
                        readOnly
                        disabled
                        style={dateStampInput}
                        value={row.updatedAt || '—'}
                        title="Auto-updates whenever Balance or Min Payment changes"
                      />
                    </td>
                    <td style={{ padding: '0.45rem 0.3rem', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => setLiabilities(liabilities.filter((x) => x.id !== row.id))}
                        style={{ background: 'none', border: 'none', color: '#DC2626', cursor: 'pointer', fontWeight: 700 }}
                        title="Remove liability row"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr style={{ background: '#F8FAFC', borderTop: '2px solid #060A2D', fontWeight: 800, color: '#060A2D' }}>
                <td colSpan={2} style={{ padding: '0.65rem 0.65rem' }}>
                  Total Expenses (not paid off)
                </td>
                <td style={{ padding: '0.65rem 0.45rem', fontSize: '0.92rem' }}>{fmt(summary.activeDebtBalance)}</td>
                <td style={{ padding: '0.65rem 0.45rem', fontSize: '0.92rem' }}>{fmt(summary.activeMonthlyDebt)}/mo</td>
                <td colSpan={5} style={{ padding: '0.65rem 0.45rem', fontSize: '0.8rem', fontWeight: 700, color: '#C2410C' }}>
                  {summary.debtsToBePaidOffAtClosing > 0
                    ? `Other debts to be paid off at closing (marked Y): ${fmt(summary.debtsToBePaidOffAtClosing)}`
                    : 'No debts marked for payoff at closing'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
