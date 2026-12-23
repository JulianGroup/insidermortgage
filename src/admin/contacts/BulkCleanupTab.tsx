'use client';

import React, { useMemo, useState } from 'react';
import { bulkSetContactStatus } from '../../lib/crmService';
import type { CrmIndexEntry } from '../../lib/crmTypes';
import { crmStyles } from './crmStyles';

interface BulkCleanupTabProps {
  entries: CrmIndexEntry[];
  userEmail: string;
  onChanged: () => void;
}

export default function BulkCleanupTab({
  entries,
  userEmail,
  onChanged,
}: BulkCleanupTabProps) {
  const [busyAgent, setBusyAgent] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [msg, setMsg] = useState('');

  const agentSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        agent: string;
        activeIds: string[];
        archivedIds: string[];
        fundedLoans: number;
        unfundedLoans: number;
      }
    >();

    for (const e of entries) {
      const ag = e.primaryAgent || 'Unassigned';
      let item = map.get(ag);
      if (!item) {
        item = { agent: ag, activeIds: [], archivedIds: [], fundedLoans: 0, unfundedLoans: 0 };
        map.set(ag, item);
      }
      if (e.status === 'archived') item.archivedIds.push(e.id);
      else item.activeIds.push(e.id);
      item.fundedLoans += e.fundedCount || 0;
      item.unfundedLoans += e.unfundedCount || 0;
    }

    return [...map.values()].sort(
      (a, b) =>
        b.activeIds.length + b.archivedIds.length - (a.activeIds.length + a.archivedIds.length)
    );
  }, [entries]);

  const runBulk = async (
    agent: string,
    ids: string[],
    targetStatus: 'active' | 'archived'
  ) => {
    if (ids.length === 0) return;
    const actionLabel = targetStatus === 'archived' ? 'ARCHIVE' : 'RESTORE (UNARCHIVE)';
    const ok = window.confirm(
      `${actionLabel} ${ids.length.toLocaleString()} households under "${agent}"?\n\nArchived records stay safely in Firestore and can be restored anytime.`
    );
    if (!ok) return;

    setBusyAgent(agent);
    setProgress(0);
    setMsg('');
    try {
      await bulkSetContactStatus(ids, targetStatus, userEmail, setProgress);
      setMsg(
        `${targetStatus === 'archived' ? 'Archived' : 'Restored'} ${ids.length.toLocaleString()} households for ${agent}.`
      );
      onChanged();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Bulk update failed.');
    } finally {
      setBusyAgent(null);
    }
  };

  return (
    <div style={crmStyles.card}>
      <h3 style={{ margin: '0 0 0.35rem', color: '#060A2D' }}>
        Bulk Cleanup &amp; Mass Archive by Loan Officer
      </h3>
      <p style={{ margin: '0 0 1rem', fontSize: '0.86rem', color: '#475569', lineHeight: 1.5 }}>
        Every historical Point file has been normalized by Lead Loan Officer (with all{' '}
        <code>/DS</code> and <code>/DRN</code> LOA files assigned to <strong>David Sider</strong>).
        Use this table to cleanly archive older loan officers&apos; books out of your daily active list
        without deleting any historical data.
      </p>

      {busyAgent && (
        <div style={{ marginBottom: '1rem', background: '#F8FAFC', padding: '0.75rem', borderRadius: '8px', border: '1px solid #CBD5E1' }}>
          Updating <strong>{busyAgent}</strong>… {progress}%
        </div>
      )}

      {msg && (
        <div style={{ marginBottom: '1rem', background: '#F0FDF4', border: '1px solid #BBF7D0', color: '#166534', padding: '0.7rem 0.9rem', borderRadius: '8px', fontSize: '0.86rem', fontWeight: 600 }}>
          {msg}
        </div>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
          <thead>
            <tr style={{ background: '#060A2D', color: '#FFFFFF', textAlign: 'left' }}>
              <th style={{ padding: '0.65rem 0.75rem' }}>Lead Loan Officer</th>
              <th style={{ padding: '0.65rem 0.75rem' }}>Active Households</th>
              <th style={{ padding: '0.65rem 0.75rem' }}>Archived</th>
              <th style={{ padding: '0.65rem 0.75rem' }}>Funded Loans</th>
              <th style={{ padding: '0.65rem 0.75rem' }}>Unfunded</th>
              <th style={{ padding: '0.65rem 0.75rem', textAlign: 'right' }}>Bulk Actions</th>
            </tr>
          </thead>
          <tbody>
            {agentSummary.map((row) => {
              const isCoreOwner = row.agent === 'Rakesh Jain' || row.agent === 'David Sider';
              return (
                <tr key={row.agent} style={{ borderBottom: '1px solid #E2E8F0' }}>
                  <td style={{ padding: '0.65rem 0.75rem', fontWeight: 600 }}>
                    {row.agent}{' '}
                    {isCoreOwner && (
                      <span style={{ ...crmStyles.badge, background: '#DBEAFE', color: '#1D4ED8', marginLeft: '0.35rem' }}>
                        Owner
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '0.65rem 0.75rem' }}>{row.activeIds.length.toLocaleString()}</td>
                  <td style={{ padding: '0.65rem 0.75rem', color: '#64748B' }}>{row.archivedIds.length.toLocaleString()}</td>
                  <td style={{ padding: '0.65rem 0.75rem' }}>{row.fundedLoans.toLocaleString()}</td>
                  <td style={{ padding: '0.65rem 0.75rem', color: '#64748B' }}>{row.unfundedLoans.toLocaleString()}</td>
                  <td style={{ padding: '0.65rem 0.75rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {row.activeIds.length > 0 && (
                      <button
                        type="button"
                        style={isCoreOwner ? crmStyles.btnSecondary : crmStyles.btnDanger}
                        disabled={Boolean(busyAgent)}
                        onClick={() => runBulk(row.agent, row.activeIds, 'archived')}
                      >
                        Archive Active ({row.activeIds.length})
                      </button>
                    )}{' '}
                    {row.archivedIds.length > 0 && (
                      <button
                        type="button"
                        style={crmStyles.btnSecondary}
                        disabled={Boolean(busyAgent)}
                        onClick={() => runBulk(row.agent, row.archivedIds, 'active')}
                      >
                        Restore ({row.archivedIds.length})
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
