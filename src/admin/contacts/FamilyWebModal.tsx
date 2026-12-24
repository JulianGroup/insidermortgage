'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  loadFamilyGroupContacts,
  promoteExtendedFamilyMember,
} from '../../lib/crmService';
import {
  computeAge,
  type CrmContact,
  type CrmIndexEntry,
} from '../../lib/crmTypes';
import { crmStyles, fmtCurrency, fmtRate } from './crmStyles';

interface FamilyWebModalProps {
  familyGroup: string;
  allEntries: CrmIndexEntry[];
  currentContact?: CrmContact | null;
  userEmail: string;
  onClose: () => void;
  onOpenContact: (contactId: string) => void;
  onPromoted: (updatedSource: CrmContact, newContact: CrmContact) => void;
}

function formatBirthdate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function FamilyWebModal({
  familyGroup,
  allEntries,
  currentContact,
  userEmail,
  onClose,
  onOpenContact,
  onPromoted,
}: FamilyWebModalProps) {
  const [households, setHouseholds] = useState<CrmContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [promotingKey, setPromotingKey] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    loadFamilyGroupContacts(familyGroup, allEntries)
      .then((loaded) => {
        if (!active) return;
        // Overlay currentContact if it belongs to this family group so unsaved edits are reflected
        const norm = familyGroup.trim().toLowerCase();
        if (
          currentContact &&
          (currentContact.familyGroup || '').trim().toLowerCase() === norm
        ) {
          const exists = loaded.some((c) => c.id === currentContact.id);
          const merged = exists
            ? loaded.map((c) => (c.id === currentContact.id ? currentContact : c))
            : [currentContact, ...loaded];
          setHouseholds(merged);
        } else {
          setHouseholds(loaded);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load family group.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [familyGroup, allEntries, currentContact]);

  const entryMap = useMemo(() => {
    const m = new Map<string, CrmIndexEntry>();
    for (const e of allEntries) m.set(e.id, e);
    return m;
  }, [allEntries]);

  const summary = useMemo(() => {
    let fundedLoans = 0;
    let totalVolume = 0;
    let nonClientCount = 0;
    const sharedAdvisors = new Map<string, { entry: CrmIndexEntry; via: Set<string> }>();

    for (const hh of households) {
      nonClientCount += (hh.extendedFamily || []).length;
      for (const tx of hh.transactions || []) {
        if (tx.status === 'funded') {
          fundedLoans++;
          if (tx.loanAmount) totalVolume += tx.loanAmount;
        }
      }
      for (const conn of hh.connections || []) {
        const target = entryMap.get(conn.targetContactId);
        if (!target) continue;
        const isAdvisor = target.roles.some((r) => r !== 'client');
        if (isAdvisor) {
          if (!sharedAdvisors.has(target.id)) {
            sharedAdvisors.set(target.id, { entry: target, via: new Set() });
          }
          sharedAdvisors.get(target.id)!.via.add(hh.displayName);
        }
      }
    }

    return {
      householdCount: households.length,
      fundedLoans,
      totalVolume,
      nonClientCount,
      sharedAdvisors: [...sharedAdvisors.values()],
    };
  }, [households, entryMap]);

  const handlePromote = async (sourceHh: CrmContact, extId: string, extName: string) => {
    const ok = window.confirm(
      `Create a standalone Client/Prospect record for "${extName}" inside "${familyGroup}" and link them to "${sourceHh.displayName}"?`
    );
    if (!ok) return;
    setPromotingKey(`${sourceHh.id}:${extId}`);
    setError('');
    try {
      const { updatedSource, newContact } = await promoteExtendedFamilyMember(
        sourceHh,
        extId,
        userEmail
      );
      setHouseholds((prev) => [
        ...prev.map((h) => (h.id === updatedSource.id ? updatedSource : h)),
        newContact,
      ]);
      onPromoted(updatedSource, newContact);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to promote family member.');
    } finally {
      setPromotingKey(null);
    }
  };

  return (
    <div style={crmStyles.modalBackdrop} onClick={onClose}>
      <div
        style={{
          ...crmStyles.modalBox,
          maxWidth: '900px',
          padding: '1.5rem',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '1rem',
            borderBottom: '2px solid #060A2D',
            paddingBottom: '0.85rem',
            marginBottom: '1rem',
          }}
        >
          <div>
            <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#0369A1' }}>
              Family Web Overview
            </div>
            <h2 style={{ margin: '0.15rem 0 0', color: '#060A2D', fontSize: '1.45rem' }}>
              {familyGroup}
            </h2>
          </div>
          <button type="button" style={crmStyles.btnSecondary} onClick={onClose}>
            ✕ Close
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.6rem',
            marginBottom: '1.1rem',
          }}
        >
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '9px', padding: '0.65rem 0.85rem' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748B' }}>Client Households</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#060A2D' }}>{summary.householdCount}</div>
          </div>
          <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '9px', padding: '0.65rem 0.85rem' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#166534' }}>Combined Funded Loans</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#15803D' }}>
              {summary.fundedLoans}
              {summary.totalVolume > 0 && (
                <span style={{ fontSize: '0.78rem', fontWeight: 600, marginLeft: '0.35rem', color: '#166534' }}>
                  ({fmtCurrency(summary.totalVolume)})
                </span>
              )}
            </div>
          </div>
          <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '9px', padding: '0.65rem 0.85rem' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#92400E' }}>Non-Client Family</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#B45309' }}>{summary.nonClientCount}</div>
          </div>
          <div style={{ background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '9px', padding: '0.65rem 0.85rem' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#0369A1' }}>Shared Advisors</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0369A1' }}>{summary.sharedAdvisors.length}</div>
          </div>
        </div>

        {error && (
          <div style={{ marginBottom: '0.85rem', padding: '0.55rem 0.8rem', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', color: '#B91C1C', fontSize: '0.84rem', fontWeight: 600 }}>
            {error}
          </div>
        )}

        {loading ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B' }}>
            Loading all records in {familyGroup}…
          </div>
        ) : households.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B' }}>
            No saved households in &ldquo;{familyGroup}&rdquo; yet. Save your changes first to populate the family web.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {households.map((hh) => {
              const funded = (hh.transactions || []).filter((t) => t.status === 'funded');
              const activeRates = funded
                .filter((t) => t.isActiveLoan && typeof t.rate === 'number')
                .map((t) => t.rate as number);
              const maxRate = activeRates.length ? Math.max(...activeRates) : null;
              const isCurrent = currentContact?.id === hh.id;

              return (
                <div
                  key={hh.id}
                  style={{
                    border: isCurrent ? '2px solid #060A2D' : '1px solid #CBD5E1',
                    borderRadius: '10px',
                    padding: '0.9rem 1rem',
                    background: '#FFFFFF',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                      gap: '0.6rem',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '1.05rem', color: '#060A2D' }}>
                          {hh.displayName}
                        </strong>
                        {hh.familyRole && (
                          <span style={{ ...crmStyles.badge, background: '#EEF2FF', color: '#1E3A8A' }}>
                            {hh.familyRole}
                          </span>
                        )}
                        {isCurrent && (
                          <span style={{ ...crmStyles.badge, background: '#DCFCE7', color: '#166534' }}>
                            Currently Viewing
                          </span>
                        )}
                        {hh.status === 'prospect' && (
                          <span style={{ ...crmStyles.badge, background: '#FEF3C7', color: '#92400E' }}>
                            Prospect
                          </span>
                        )}
                      </div>

                      <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: '0.25rem' }}>
                        <strong>{funded.length}</strong> funded loan{funded.length === 1 ? '' : 's'}
                        {maxRate !== null ? ` · Active rate ${fmtRate(maxRate)}` : ''}
                        {' · '}Lead Agent: {hh.primaryAgent}
                        {hh.properties?.length ? ` · ${hh.properties.length} propert${hh.properties.length === 1 ? 'y' : 'ies'}` : ''}
                      </div>

                      {/* Household Members + Ages */}
                      {(hh.members || []).length > 0 && (
                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.45rem' }}>
                          {hh.members.map((m) => {
                            const age = computeAge(m.dob);
                            const name = `${m.firstName} ${m.lastName}`.trim();
                            if (!name) return null;
                            return (
                              <span
                                key={m.id}
                                style={{
                                  fontSize: '0.78rem',
                                  padding: '0.18rem 0.55rem',
                                  borderRadius: '6px',
                                  background: '#F8FAFC',
                                  border: '1px solid #E2E8F0',
                                  color: '#334155',
                                }}
                              >
                                {name}
                                {m.dob ? ` · DOB ${formatBirthdate(m.dob)}` : ''}
                                {age !== null ? ` (Age ${age})` : ''}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {!isCurrent && (
                      <button
                        type="button"
                        style={{ ...crmStyles.btnPrimary, padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                        onClick={() => {
                          onClose();
                          onOpenContact(hh.id);
                        }}
                      >
                        Open Record →
                      </button>
                    )}
                  </div>

                  {/* Nested Non-Client Family Members under this Household */}
                  {(hh.extendedFamily || []).length > 0 && (
                    <div
                      style={{
                        marginTop: '0.75rem',
                        paddingTop: '0.65rem',
                        borderTop: '1px dashed #CBD5E1',
                      }}
                    >
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#92400E', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '0.45rem' }}>
                        Non-Client Family Members ({hh.extendedFamily!.length})
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        {hh.extendedFamily!.map((ef) => {
                          const age = computeAge(ef.dob);
                          const key = `${hh.id}:${ef.id}`;
                          return (
                            <div
                              key={ef.id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: '0.5rem',
                                padding: '0.45rem 0.65rem',
                                background: '#FFFBEB',
                                border: '1px solid #FDE68A',
                                borderRadius: '7px',
                              }}
                            >
                              <div style={{ fontSize: '0.83rem' }}>
                                <strong style={{ color: '#060A2D' }}>{ef.name}</strong>{' '}
                                <span style={{ ...crmStyles.badge, background: '#FEF3C7', color: '#92400E', marginLeft: '0.25rem' }}>
                                  {ef.relationship || 'Relative'}
                                </span>
                                {ef.dob && (
                                  <span style={{ color: '#475569', marginLeft: '0.45rem', fontSize: '0.78rem' }}>
                                    DOB: {formatBirthdate(ef.dob)}
                                    {age !== null ? ` (Age ${age})` : ''}
                                  </span>
                                )}
                                {(ef.phone || ef.email) && (
                                  <span style={{ color: '#475569', marginLeft: '0.45rem', fontSize: '0.78rem' }}>
                                    · {[ef.phone, ef.email].filter(Boolean).join(' · ')}
                                  </span>
                                )}
                                {ef.notes && (
                                  <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '0.15rem' }}>
                                    {ef.notes}
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={promotingKey === key}
                                style={{ ...crmStyles.btnSecondary, padding: '0.22rem 0.55rem', fontSize: '0.75rem' }}
                                onClick={() => handlePromote(hh, ef.id, ef.name)}
                              >
                                {promotingKey === key ? 'Creating…' : 'Promote to Client →'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Shared Family Advisors / Partners */}
            {summary.sharedAdvisors.length > 0 && (
              <div style={{ background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '10px', padding: '0.85rem 1rem' }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#0369A1', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                  Shared Family Advisors &amp; Partners ({summary.sharedAdvisors.length})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {summary.sharedAdvisors.map(({ entry, via }) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenContact(entry.id);
                      }}
                      style={{
                        padding: '0.35rem 0.65rem',
                        borderRadius: '8px',
                        border: '1px solid #7DD3FC',
                        background: '#FFFFFF',
                        color: '#0369A1',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      {entry.displayName}
                      {entry.company ? ` (${entry.company})` : ''}
                      <span style={{ color: '#64748B', fontWeight: 400, marginLeft: '0.35rem' }}>
                        · via {[...via].join(', ')}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
