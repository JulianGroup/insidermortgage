'use client';

import React, { useMemo, useState } from 'react';
import {
  decryptSsn,
  encryptSsn,
  formatSsn,
  maskSsn,
  normalizeSsnDigits,
  type UnlockedVault,
} from '../../lib/crmCrypto';
import {
  addReciprocalConnection,
  deleteContact,
  logAuditEvent,
  mergeHouseholds,
  removeReciprocalConnection,
  saveContact,
  saveCustomHobbies,
  saveCustomTags,
  splitMemberToNewHousehold,
} from '../../lib/crmService';
import {
  CONNECTION_TYPE_OPTIONS,
  CONTACT_ROLE_OPTIONS,
  DEFAULT_HOBBIES,
  DEFAULT_TAGS,
  computeAge,
  createEmptyEmployment,
  createEmptyPerson,
  createEmptyProperty,
  makeId,
  type ConnectionRelationshipType,
  type ContactRole,
  type CrmContact,
  type CrmIndexEntry,
  type CrmPerson,
  type CrmProperty,
  type CrmTransaction,
  type EmploymentType,
  type LoanCategory,
  type PropertyOccupancy,
  type PropertyOwnershipStatus,
  type SolarStatus,
} from '../../lib/crmTypes';
import { crmStyles, fmtCurrency, fmtRate } from './crmStyles';

interface ContactDetailViewProps {
  contact: CrmContact;
  allEntries: CrmIndexEntry[];
  customHobbies: string[];
  customTags: string[];
  vault: UnlockedVault | null;
  userEmail: string;
  userName: string;
  isOwner: boolean;
  onOpenVault: () => void;
  onBack: () => void;
  onSaved: (updated: CrmContact, indexEntry: CrmIndexEntry) => void;
  onDeleted: (id: string) => void;
  onNavigateContact: (contactId: string) => void;
  onDirectoryRefresh: () => void;
  onCustomHobbiesChange: (next: string[]) => void;
  onCustomTagsChange: (next: string[]) => void;
}

type DetailTab = 'people' | 'properties' | 'loans' | 'connections' | 'notes';

export default function ContactDetailView({
  contact: initialContact,
  allEntries,
  customHobbies,
  customTags,
  vault,
  userEmail,
  userName,
  isOwner,
  onOpenVault,
  onBack,
  onSaved,
  onDeleted,
  onNavigateContact,
  onDirectoryRefresh,
  onCustomHobbiesChange,
  onCustomTagsChange,
}: ContactDetailViewProps) {
  const [draft, setDraft] = useState<CrmContact>(initialContact);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<DetailTab>('people');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // SSN reveal state per member id (stored strictly in component memory, cleared when closing)
  const [revealedSsns, setRevealedSsns] = useState<Record<string, { digits: string; showFull: boolean }>>({});
  const [editingSsnFor, setEditingSsnFor] = useState<string | null>(null);
  const [ssnInput, setSsnInput] = useState('');

  // Hobby / tag quick-add inputs
  const [newHobbyText, setNewHobbyText] = useState('');
  const [newTagText, setNewTagText] = useState('');

  // Loans tab state
  const [showUnfunded, setShowUnfunded] = useState(false);
  const [addingLoan, setAddingLoan] = useState(false);
  const [loanForm, setLoanForm] = useState<Partial<CrmTransaction>>({
    status: 'funded',
    agent: initialContact.primaryAgent || 'Rakesh Jain',
    loanCategory: 'Fixed',
    isActiveLoan: true,
    impounds: false,
  });

  // Connections tab state
  const [connSearch, setConnSearch] = useState('');
  const [connTargetId, setConnTargetId] = useState('');
  const [connType, setConnType] = useState<ConnectionRelationshipType>('referred_by');
  const [connNote, setConnNote] = useState('');
  const [connBusy, setConnBusy] = useState(false);

  // Notes composer
  const [noteText, setNoteText] = useState('');

  // Merge & Split modals
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeSearch, setMergeSearch] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [mergeBusy, setMergeBusy] = useState(false);

  const [showSplitModal, setShowSplitModal] = useState(false);
  const [splitMemberId, setSplitMemberId] = useState('');
  const [splitPropIds, setSplitPropIds] = useState<string[]>([]);
  const [splitBusy, setSplitBusy] = useState(false);

  // Reset draft when switching contact id
  React.useEffect(() => {
    setDraft(initialContact);
    setDirty(false);
    setRevealedSsns({});
    setEditingSsnFor(null);
    setFeedback('');
    setError('');
  }, [initialContact]);

  const updateDraft = (updater: (prev: CrmContact) => CrmContact) => {
    setDraft((prev) => updater(prev));
    setDirty(true);
    setFeedback('');
  };

  const allHobbies = useMemo(
    () => [...new Set([...DEFAULT_HOBBIES, ...customHobbies])].sort(),
    [customHobbies]
  );
  const allTags = useMemo(
    () => [...new Set([...DEFAULT_TAGS, ...customTags])].sort(),
    [customTags]
  );

  const hasNonClientRole = useMemo(
    () => (draft.roles || []).some((r) => r !== 'client'),
    [draft.roles]
  );

  const entryMap = useMemo(() => {
    const m = new Map<string, CrmIndexEntry>();
    for (const e of allEntries) m.set(e.id, e);
    return m;
  }, [allEntries]);

  // Referral rollup calculation
  const referralRollup = useMemo(() => {
    const referred = (draft.connections || []).filter(
      (c) => c.relationshipType === 'referred_client'
    );
    let totalFundedLoans = 0;
    for (const r of referred) {
      const targetEntry = entryMap.get(r.targetContactId);
      if (targetEntry) totalFundedLoans += targetEntry.fundedCount || 0;
    }
    const partnerClients = (draft.connections || []).filter(
      (c) => c.relationshipType === 'client_of_partner'
    );
    let partnerFundedLoans = 0;
    for (const pc of partnerClients) {
      const targetEntry = entryMap.get(pc.targetContactId);
      if (targetEntry) partnerFundedLoans += targetEntry.fundedCount || 0;
    }
    return {
      referredHouseholds: referred.length,
      referredFundedLoans: totalFundedLoans,
      partnerClients: partnerClients.length,
      partnerFundedLoans,
    };
  }, [draft.connections, entryMap]);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const idx = await saveContact(draft, userEmail);
      setDirty(false);
      setFeedback('Saved changes.');
      onSaved(draft, idx);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save contact.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const ok = window.confirm(
      `Permanently delete "${draft.displayName}"? (Tip: Use "Archive" instead to keep historical records safely.)`
    );
    if (!ok) return;
    setSaving(true);
    try {
      await deleteContact(draft.id);
      onDeleted(draft.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete contact.');
      setSaving(false);
    }
  };

  const handleRevealSsn = async (member: CrmPerson) => {
    if (!member.ssnVault) return;
    if (!vault) {
      onOpenVault();
      return;
    }
    try {
      const digits = await decryptSsn(member.ssnVault, vault);
      setRevealedSsns((prev) => ({
        ...prev,
        [member.id]: { digits, showFull: false },
      }));
      await logAuditEvent(
        'ssn_reveal',
        draft.id,
        `Decoded SSN for ${member.firstName} ${member.lastName}`,
        userEmail
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not decrypt SSN.');
    }
  };

  const handleSaveMemberSsn = async (memberId: string) => {
    if (!vault) {
      onOpenVault();
      return;
    }
    const digits = normalizeSsnDigits(ssnInput);
    if (!digits) {
      setError('Enter a valid 9-digit SSN.');
      return;
    }
    try {
      const blob = await encryptSsn(digits, vault);
      updateDraft((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === memberId ? { ...m, ssnVault: blob } : m)),
      }));
      setRevealedSsns((prev) => ({ ...prev, [memberId]: { digits, showFull: false } }));
      setEditingSsnFor(null);
      setSsnInput('');
      setFeedback('SSN encrypted with AES-256-GCM. Click "Save Changes" to persist.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not encrypt SSN.');
    }
  };

  const toggleRole = (role: ContactRole) => {
    updateDraft((prev) => {
      const has = prev.roles.includes(role);
      const next = has ? prev.roles.filter((r) => r !== role) : [...prev.roles, role];
      return { ...prev, roles: next.length ? next : ['client'] };
    });
  };

  const toggleTag = (tag: string) => {
    updateDraft((prev) => ({
      ...prev,
      tags: prev.tags.includes(tag) ? prev.tags.filter((t) => t !== tag) : [...prev.tags, tag],
    }));
  };

  const addCustomTag = async () => {
    const clean = newTagText.trim();
    if (!clean) return;
    if (!allTags.includes(clean)) {
      const next = [...new Set([...customTags, clean])];
      onCustomTagsChange(next);
      saveCustomTags(next).catch(() => {});
    }
    if (!draft.tags.includes(clean)) {
      updateDraft((prev) => ({ ...prev, tags: [...prev.tags, clean] }));
    }
    setNewTagText('');
  };

  const updateMember = (memberId: string, patch: Partial<CrmPerson>) => {
    updateDraft((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === memberId ? { ...m, ...patch } : m)),
    }));
  };

  const toggleMemberHobby = (memberId: string, hobby: string) => {
    updateDraft((prev) => ({
      ...prev,
      members: prev.members.map((m) => {
        if (m.id !== memberId) return m;
        const cur = m.hobbies || [];
        return {
          ...m,
          hobbies: cur.includes(hobby) ? cur.filter((h) => h !== hobby) : [...cur, hobby],
        };
      }),
    }));
  };

  const addCustomHobbyToMember = async (memberId: string) => {
    const clean = newHobbyText.trim();
    if (!clean) return;
    if (!allHobbies.includes(clean)) {
      const next = [...new Set([...customHobbies, clean])];
      onCustomHobbiesChange(next);
      saveCustomHobbies(next).catch(() => {});
    }
    toggleMemberHobby(memberId, clean);
    setNewHobbyText('');
  };

  const updateProperty = (propId: string, patch: Partial<CrmProperty>) => {
    updateDraft((prev) => ({
      ...prev,
      properties: prev.properties.map((p) => (p.id === propId ? { ...p, ...patch } : p)),
    }));
  };

  const handleAddLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenProp = draft.properties.find((p) => p.id === loanForm.propertyId);
    const newTx: CrmTransaction = {
      id: makeId('tx'),
      sourceFilename: loanForm.sourceFilename || 'Manual Entry',
      status: loanForm.status || 'funded',
      agent: loanForm.agent || draft.primaryAgent || 'Rakesh Jain',
      agentRaw: loanForm.agent || draft.primaryAgent || 'Rakesh Jain',
      propertyId: loanForm.propertyId || '',
      propertyAddress:
        loanForm.propertyAddress ||
        (chosenProp
          ? [chosenProp.street, chosenProp.city, chosenProp.state, chosenProp.zip]
              .filter(Boolean)
              .join(', ')
          : ''),
      lender: loanForm.lender || '',
      loanAmount: loanForm.loanAmount ?? null,
      rate: loanForm.rate ?? null,
      program: loanForm.program || '',
      loanCategory: loanForm.loanCategory || 'Fixed',
      piPayment: loanForm.piPayment ?? null,
      appraisedValue: loanForm.appraisedValue ?? null,
      ltv:
        loanForm.ltv ??
        (loanForm.loanAmount && loanForm.appraisedValue
          ? Math.round((loanForm.loanAmount / loanForm.appraisedValue) * 10000) / 100
          : null),
      fundDate: loanForm.fundDate || '',
      applicationDate: loanForm.applicationDate || '',
      impounds: Boolean(loanForm.impounds),
      borrowerNames: draft.displayName,
      isActiveLoan: Boolean(loanForm.isActiveLoan),
      notes: loanForm.notes || '',
    };
    updateDraft((prev) => ({
      ...prev,
      transactions: [newTx, ...(prev.transactions || [])],
    }));
    setAddingLoan(false);
    setLoanForm({
      status: 'funded',
      agent: draft.primaryAgent || 'Rakesh Jain',
      loanCategory: 'Fixed',
      isActiveLoan: true,
      impounds: false,
    });
  };

  const handleAddConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connTargetId) return;
    if (dirty) {
      await handleSave();
    }
    setConnBusy(true);
    setError('');
    try {
      const { source } = await addReciprocalConnection(
        draft.id,
        connTargetId,
        connType,
        connNote,
        userEmail
      );
      setDraft(source);
      setConnTargetId('');
      setConnSearch('');
      setConnNote('');
      setFeedback('Connection added to both profiles.');
      onDirectoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add connection.');
    } finally {
      setConnBusy(false);
    }
  };

  const handleRemoveConnection = async (connId: string, targetId: string) => {
    setConnBusy(true);
    try {
      const updated = await removeReciprocalConnection(draft.id, connId, targetId, userEmail);
      setDraft(updated);
      onDirectoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove connection.');
    } finally {
      setConnBusy(false);
    }
  };

  const handleAddNote = () => {
    const clean = noteText.trim();
    if (!clean) return;
    updateDraft((prev) => ({
      ...prev,
      notes: [
        {
          id: makeId('note'),
          text: clean,
          authorEmail: userEmail,
          authorName: userName || userEmail,
          createdAt: new Date().toISOString(),
        },
        ...(prev.notes || []),
      ],
    }));
    setNoteText('');
  };

  const handleMergeConfirm = async () => {
    if (!mergeTargetId) return;
    const target = entryMap.get(mergeTargetId);
    const ok = window.confirm(
      `Merge "${target?.displayName}" INTO "${draft.displayName}"?\n\nAll members, properties, loans, connections, and notes will be combined into "${draft.displayName}", and "${target?.displayName}" will be removed.`
    );
    if (!ok) return;
    if (dirty) await handleSave();
    setMergeBusy(true);
    try {
      const merged = await mergeHouseholds(draft.id, mergeTargetId, userEmail);
      setDraft(merged);
      setDirty(false);
      setShowMergeModal(false);
      setMergeTargetId('');
      setMergeSearch('');
      setFeedback(`Merged "${target?.displayName}" successfully.`);
      onDirectoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Merge failed.');
    } finally {
      setMergeBusy(false);
    }
  };

  const handleSplitConfirm = async () => {
    if (!splitMemberId) return;
    if (dirty) await handleSave();
    setSplitBusy(true);
    try {
      const { updatedSource, newHousehold } = await splitMemberToNewHousehold(
        draft.id,
        splitMemberId,
        splitPropIds,
        userEmail
      );
      setDraft(updatedSource);
      setDirty(false);
      setShowSplitModal(false);
      setSplitMemberId('');
      setSplitPropIds([]);
      setFeedback(`Split into new household "${newHousehold.displayName}".`);
      onDirectoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Split failed.');
    } finally {
      setSplitBusy(false);
    }
  };

  const connCandidates = useMemo(() => {
    const q = connSearch.trim().toLowerCase();
    if (!q) return allEntries.filter((e) => e.id !== draft.id).slice(0, 15);
    return allEntries
      .filter((e) => {
        if (e.id === draft.id) return false;
        const hay = `${e.displayName} ${e.company} ${e.emails.join(' ')} ${e.roles.join(' ')}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 20);
  }, [allEntries, connSearch, draft.id]);

  const mergeCandidates = useMemo(() => {
    const q = mergeSearch.trim().toLowerCase();
    if (!q) return [];
    return allEntries
      .filter((e) => {
        if (e.id === draft.id) return false;
        const hay = `${e.displayName} ${e.memberNames.join(' ')} ${e.addresses.join(' ')} ${e.emails.join(' ')}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 15);
  }, [allEntries, mergeSearch, draft.id]);

  const fundedLoans = (draft.transactions || []).filter((t) => t.status === 'funded');
  const unfundedLoans = (draft.transactions || []).filter((t) => t.status !== 'funded');
  const visibleLoans = showUnfunded ? draft.transactions || [] : fundedLoans;

  return (
    <div>
      {/* Top Action Bar */}
      <div
        style={{
          ...crmStyles.card,
          marginBottom: '1rem',
          borderTop: '4px solid #060A2D',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ flex: '1 1 320px' }}>
            <button
              type="button"
              onClick={() => {
                if (dirty && !window.confirm('Discard unsaved changes?')) return;
                onBack();
              }}
              style={{ ...crmStyles.btnSecondary, padding: '0.35rem 0.7rem', fontSize: '0.82rem', marginBottom: '0.6rem' }}
            >
              ← Back to Directory
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <input
                style={{
                  ...crmStyles.input,
                  fontSize: '1.35rem',
                  fontWeight: 700,
                  color: '#060A2D',
                  maxWidth: '460px',
                  padding: '0.35rem 0.6rem',
                }}
                value={draft.displayName}
                placeholder="Household / Contact Name"
                onChange={(e) => updateDraft((p) => ({ ...p, displayName: e.target.value }))}
              />
              {draft.status === 'archived' && (
                <span style={{ ...crmStyles.badge, background: '#FEE2E2', color: '#991B1B' }}>
                  Archived
                </span>
              )}
              {draft.trust?.hasTrust && (
                <span style={{ ...crmStyles.badge, background: '#FEF3C7', color: '#92400E' }}>
                  Trust: {draft.trust.trustName || 'Yes'}
                </span>
              )}
              {(draft.reviewFlags || []).map((rf) => (
                <span key={rf} style={{ ...crmStyles.badge, background: '#FFEDD5', color: '#9A3412' }}>
                  Review: {rf}
                </span>
              ))}
            </div>

            {/* Multi-Role selector */}
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: '0.65rem' }}>
              {CONTACT_ROLE_OPTIONS.map((ro) => {
                const active = (draft.roles || []).includes(ro.value);
                return (
                  <button
                    key={ro.value}
                    type="button"
                    onClick={() => toggleRole(ro.value)}
                    style={{
                      padding: '0.22rem 0.6rem',
                      borderRadius: '999px',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: `1px solid ${active ? ro.color : '#CBD5E1'}`,
                      background: active ? ro.color : '#FFFFFF',
                      color: active ? '#FFFFFF' : '#475569',
                    }}
                  >
                    {active ? '✓ ' : '+ '}
                    {ro.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right-hand controls */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                style={dirty ? crmStyles.btnAccent : crmStyles.btnPrimary}
                disabled={saving}
                onClick={handleSave}
              >
                {saving ? 'Saving…' : dirty ? 'Save Changes *' : 'Saved'}
              </button>
              <button
                type="button"
                style={crmStyles.btnSecondary}
                onClick={() => setShowMergeModal(true)}
              >
                Merge Household
              </button>
              {(draft.members || []).length >= 2 && (
                <button
                  type="button"
                  style={crmStyles.btnSecondary}
                  onClick={() => {
                    setSplitMemberId(draft.members[1]?.id || draft.members[0]?.id || '');
                    setSplitPropIds([]);
                    setShowSplitModal(true);
                  }}
                >
                  Split Member
                </button>
              )}
              <button
                type="button"
                style={crmStyles.btnSecondary}
                onClick={() =>
                  updateDraft((p) => ({
                    ...p,
                    status: p.status === 'archived' ? 'active' : 'archived',
                  }))
                }
              >
                {draft.status === 'archived' ? 'Restore Active' : 'Archive'}
              </button>
              {isOwner && (
                <button type="button" style={crmStyles.btnDanger} onClick={handleDelete}>
                  Delete
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', marginTop: '0.25rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: '#64748B', marginRight: '0.35rem' }}>Lead Agent:</span>
                <input
                  style={{ ...crmStyles.input, width: '150px', display: 'inline-block', padding: '0.32rem 0.5rem', fontSize: '0.84rem' }}
                  value={draft.primaryAgent}
                  onChange={(e) => updateDraft((p) => ({ ...p, primaryAgent: e.target.value }))}
                />
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: '#64748B', marginRight: '0.35rem' }}>Status:</span>
                <select
                  style={{ ...crmStyles.select, padding: '0.32rem 0.5rem', fontSize: '0.84rem' }}
                  value={draft.status}
                  onChange={(e) =>
                    updateDraft((p) => ({ ...p, status: e.target.value as CrmContact['status'] }))
                  }
                >
                  <option value="active">Active</option>
                  <option value="prospect">Prospect</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: '#64748B', marginRight: '0.35rem' }}>Follow-Up:</span>
                <input
                  type="date"
                  style={{ ...crmStyles.input, width: '145px', display: 'inline-block', padding: '0.3rem 0.45rem', fontSize: '0.84rem' }}
                  value={draft.nextFollowUpDate || ''}
                  onChange={(e) => updateDraft((p) => ({ ...p, nextFollowUpDate: e.target.value }))}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Tags strip */}
        <div style={{ marginTop: '0.85rem', paddingTop: '0.75rem', borderTop: '1px solid #F1F5F9', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#64748B' }}>Tags:</span>
          {allTags.map((t) => {
            const on = (draft.tags || []).includes(t);
            return (
              <button
                key={t}
                type="button"
                onClick={() => toggleTag(t)}
                style={{
                  padding: '0.18rem 0.55rem',
                  borderRadius: '999px',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: on ? '1px solid #060A2D' : '1px solid #E2E8F0',
                  background: on ? '#EEF2FF' : '#FFFFFF',
                  color: on ? '#1E3A8A' : '#64748B',
                }}
              >
                {on ? '✓ ' : ''}
                {t}
              </button>
            );
          })}
          <input
            style={{ ...crmStyles.input, width: '130px', padding: '0.2rem 0.5rem', fontSize: '0.78rem' }}
            placeholder="+ Custom tag"
            value={newTagText}
            onChange={(e) => setNewTagText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustomTag();
              }
            }}
          />
          <button
            type="button"
            style={{ ...crmStyles.btnSecondary, padding: '0.2rem 0.55rem', fontSize: '0.76rem' }}
            onClick={addCustomTag}
          >
            Add
          </button>
        </div>

        {feedback && (
          <div style={{ marginTop: '0.75rem', padding: '0.55rem 0.85rem', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: '8px', color: '#166534', fontSize: '0.85rem', fontWeight: 600 }}>
            {feedback}
          </div>
        )}
        {error && (
          <div style={{ marginTop: '0.75rem', padding: '0.55rem 0.85rem', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '8px', color: '#B91C1C', fontSize: '0.85rem', fontWeight: 600 }}>
            {error}
          </div>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        {(
          [
            ['people', `People & Household (${draft.members.length})`],
            ['properties', `Properties & Holdings (${draft.properties.length})`],
            ['loans', `Loan & Refi History (${fundedLoans.length} funded${unfundedLoans.length ? ` · ${unfundedLoans.length} unfunded` : ''})`],
            ['connections', `Connections & Referrals (${draft.connections.length})`],
            ['notes', `Notes & Activity (${draft.notes.length})`],
          ] as [DetailTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            style={tab === key ? crmStyles.pillActive : crmStyles.pill}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: PEOPLE, EMPLOYMENT + HR, HOBBIES, SSN, TRUST, VENDOR PROFILE */}
      {tab === 'people' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Vendor / Agent profile card when non-client role selected */}
          {hasNonClientRole && (
            <div style={{ ...crmStyles.card, borderLeft: '4px solid #0369A1' }}>
              <h3 style={{ margin: '0 0 0.75rem', color: '#0369A1' }}>
                Agent / Advisor / Vendor Profile
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label style={crmStyles.label}>Company / Brokerage / Firm</label>
                  <input
                    style={crmStyles.input}
                    value={draft.vendorProfile?.company || ''}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        vendorProfile: { ...p.vendorProfile, company: e.target.value },
                      }))
                    }
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Title / Specialty</label>
                  <input
                    style={crmStyles.input}
                    value={draft.vendorProfile?.specialty || ''}
                    placeholder="e.g. Listing Agent, CPA, Estate Attorney"
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        vendorProfile: { ...p.vendorProfile, specialty: e.target.value },
                      }))
                    }
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>License / DRE / Bar #</label>
                  <input
                    style={crmStyles.input}
                    value={draft.vendorProfile?.licenseNumber || ''}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        vendorProfile: { ...p.vendorProfile, licenseNumber: e.target.value },
                      }))
                    }
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Website</label>
                  <input
                    style={crmStyles.input}
                    value={draft.vendorProfile?.website || ''}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        vendorProfile: { ...p.vendorProfile, website: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
              <div style={{ marginTop: '0.75rem' }}>
                <label style={crmStyles.label}>Office Address / Partner Notes</label>
                <input
                  style={crmStyles.input}
                  value={draft.vendorProfile?.officeAddress || ''}
                  placeholder="Office address or referral notes"
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      vendorProfile: { ...p.vendorProfile, officeAddress: e.target.value },
                    }))
                  }
                />
              </div>
              <div style={{ marginTop: '0.65rem', fontSize: '0.84rem', color: '#334155' }}>
                Linked clients in database: <strong>{referralRollup.partnerClients + referralRollup.referredHouseholds}</strong>{' '}
                · Associated funded loans: <strong>{referralRollup.partnerFundedLoans + referralRollup.referredFundedLoans}</strong>{' '}
                (manage under <em>Connections &amp; Referrals</em>).
              </div>
            </div>
          )}

          {/* Individual Member Cards */}
          {(draft.members || []).map((member, mIdx) => {
            const age = computeAge(member.dob);
            const rev = revealedSsns[member.id];
            return (
              <div key={member.id} style={crmStyles.card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0, color: '#060A2D' }}>
                      {member.firstName || member.lastName
                        ? `${member.firstName} ${member.middleName} ${member.lastName}`.replace(/\s+/g, ' ')
                        : `Member ${mIdx + 1}`}
                    </h3>
                    <span style={crmStyles.badge}>
                      {member.role === 'primary'
                        ? 'Primary'
                        : member.role === 'co_borrower'
                        ? 'Co-Borrower / Spouse'
                        : 'Additional Member'}
                    </span>
                    {age !== null && (
                      <span
                        style={{
                          ...crmStyles.badge,
                          background: age >= 55 ? '#FEF3C7' : '#F1F5F9',
                          color: age >= 55 ? '#92400E' : '#334155',
                        }}
                      >
                        Age {age}
                        {age >= 55 ? ' · 55+ Reverse HELOC Eligible' : ''}
                      </span>
                    )}
                    {member.formerNames?.length > 0 && (
                      <span style={{ fontSize: '0.78rem', color: '#64748B' }}>
                        (fka: {member.formerNames.join(', ')})
                      </span>
                    )}
                  </div>
                  {draft.members.length > 1 && (
                    <button
                      type="button"
                      style={{ ...crmStyles.btnDanger, padding: '0.28rem 0.6rem', fontSize: '0.78rem' }}
                      onClick={() => {
                        if (!window.confirm('Remove this person from the household? (Tip: use Split Member to move them to their own household.)')) return;
                        updateDraft((p) => ({
                          ...p,
                          members: p.members.filter((x) => x.id !== member.id),
                        }));
                      }}
                    >
                      Remove Member
                    </button>
                  )}
                </div>

                {/* Core identity fields */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.75rem' }}>
                  <div>
                    <label style={crmStyles.label}>First Name</label>
                    <input
                      style={crmStyles.input}
                      value={member.firstName}
                      onChange={(e) => updateMember(member.id, { firstName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={crmStyles.label}>Middle Name</label>
                    <input
                      style={crmStyles.input}
                      value={member.middleName}
                      onChange={(e) => updateMember(member.id, { middleName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={crmStyles.label}>Last Name</label>
                    <input
                      style={crmStyles.input}
                      value={member.lastName}
                      onChange={(e) => updateMember(member.id, { lastName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={crmStyles.label}>Date of Birth</label>
                    <input
                      type="date"
                      style={crmStyles.input}
                      value={member.dob || ''}
                      onChange={(e) => updateMember(member.id, { dob: e.target.value })}
                    />
                  </div>
                </div>

                {/* Emails & Phones */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem', marginTop: '0.75rem' }}>
                  <div>
                    <label style={crmStyles.label}>Emails (comma-separated)</label>
                    <input
                      style={crmStyles.input}
                      value={(member.emails || []).join(', ')}
                      placeholder="name@example.com"
                      onChange={(e) =>
                        updateMember(member.id, {
                          emails: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                    {member.emails?.length > 0 && (
                      <div style={{ marginTop: '0.25rem', fontSize: '0.8rem', display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                        {member.emails.map((em) => (
                          <a key={em} href={`mailto:${em}`} style={{ color: '#0369A1' }}>
                            Email {em}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <label style={crmStyles.label}>Cell / Phone Numbers (comma-separated)</label>
                    <input
                      style={crmStyles.input}
                      value={(member.phones || []).join(', ')}
                      placeholder="858-555-1234"
                      onChange={(e) =>
                        updateMember(member.id, {
                          phones: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                    {member.phones?.length > 0 && (
                      <div style={{ marginTop: '0.25rem', fontSize: '0.8rem', display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                        {member.phones.map((ph) => (
                          <a key={ph} href={`tel:${ph}`} style={{ color: '#0369A1' }}>
                            Call {ph}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* AES-256-GCM SSN Vault Row */}
                <div style={{ marginTop: '0.85rem', padding: '0.65rem 0.85rem', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
                  <div style={{ fontSize: '0.86rem' }}>
                    <strong>SSN (AES-256-GCM):</strong>{' '}
                    {member.ssnVault ? (
                      rev ? (
                        <span style={{ fontFamily: 'monospace', fontSize: '0.95rem', fontWeight: 700, color: '#060A2D' }}>
                          {rev.showFull ? formatSsn(rev.digits) : maskSsn(rev.digits)}
                        </span>
                      ) : (
                        <span style={{ color: '#475569' }}>
                          Encrypted (Key: {member.ssnVault.keyId})
                        </span>
                      )
                    ) : (
                      <span style={{ color: '#94A3B8' }}>Not stored</span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    {editingSsnFor === member.id ? (
                      <>
                        <input
                          style={{ ...crmStyles.input, width: '140px', padding: '0.32rem 0.5rem' }}
                          placeholder="123-45-6789"
                          value={ssnInput}
                          onChange={(e) => setSsnInput(e.target.value)}
                        />
                        <button
                          type="button"
                          style={{ ...crmStyles.btnPrimary, padding: '0.35rem 0.65rem', fontSize: '0.8rem' }}
                          onClick={() => handleSaveMemberSsn(member.id)}
                        >
                          Encrypt
                        </button>
                        <button
                          type="button"
                          style={{ ...crmStyles.btnSecondary, padding: '0.35rem 0.65rem', fontSize: '0.8rem' }}
                          onClick={() => {
                            setEditingSsnFor(null);
                            setSsnInput('');
                          }}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        {member.ssnVault && !rev && (
                          <button
                            type="button"
                            style={{ ...crmStyles.btnSecondary, padding: '0.32rem 0.65rem', fontSize: '0.8rem' }}
                            onClick={() => handleRevealSsn(member)}
                          >
                            {vault ? 'Decode SSN' : 'Unlock Vault to Decode'}
                          </button>
                        )}
                        {rev && (
                          <>
                            <button
                              type="button"
                              style={{ ...crmStyles.btnSecondary, padding: '0.32rem 0.65rem', fontSize: '0.8rem' }}
                              onClick={() =>
                                setRevealedSsns((p) => ({
                                  ...p,
                                  [member.id]: { ...rev, showFull: !rev.showFull },
                                }))
                              }
                            >
                              {rev.showFull ? 'Mask' : 'Show Full'}
                            </button>
                            <button
                              type="button"
                              style={{ ...crmStyles.btnSecondary, padding: '0.32rem 0.65rem', fontSize: '0.8rem' }}
                              onClick={() => {
                                navigator.clipboard?.writeText(formatSsn(rev.digits));
                                setFeedback('SSN copied to clipboard.');
                              }}
                            >
                              Copy
                            </button>
                          </>
                        )}
                        {isOwner && (
                          <button
                            type="button"
                            style={{ ...crmStyles.btnSecondary, padding: '0.32rem 0.65rem', fontSize: '0.8rem' }}
                            onClick={() => {
                              if (!vault) {
                                onOpenVault();
                                return;
                              }
                              setEditingSsnFor(member.id);
                              setSsnInput('');
                            }}
                          >
                            {member.ssnVault ? 'Update SSN' : '+ Add SSN'}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Per-Person Multi-Select Hobbies */}
                <div style={{ marginTop: '0.9rem' }}>
                  <label style={crmStyles.label}>Hobbies &amp; Interests (select multiple)</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
                    {allHobbies.map((h) => {
                      const on = (member.hobbies || []).includes(h);
                      return (
                        <button
                          key={h}
                          type="button"
                          onClick={() => toggleMemberHobby(member.id, h)}
                          style={{
                            padding: '0.2rem 0.58rem',
                            borderRadius: '999px',
                            fontSize: '0.76rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            border: on ? '1px solid #0F766E' : '1px solid #CBD5E1',
                            background: on ? '#CCFBF1' : '#FFFFFF',
                            color: on ? '#115E59' : '#475569',
                          }}
                        >
                          {on ? '✓ ' : ''}
                          {h}
                        </button>
                      );
                    })}
                    <input
                      style={{ ...crmStyles.input, width: '145px', padding: '0.22rem 0.5rem', fontSize: '0.78rem' }}
                      placeholder="+ Custom hobby"
                      value={newHobbyText}
                      onChange={(e) => setNewHobbyText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomHobbyToMember(member.id);
                        }
                      }}
                    />
                    <button
                      type="button"
                      style={{ ...crmStyles.btnSecondary, padding: '0.22rem 0.55rem', fontSize: '0.76rem' }}
                      onClick={() => addCustomHobbyToMember(member.id)}
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* Employment History + HR Contact Info */}
                <div style={{ marginTop: '1rem', paddingTop: '0.9rem', borderTop: '1px solid #E2E8F0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                    <h4 style={{ margin: 0, fontSize: '0.95rem', color: '#060A2D' }}>
                      Employment History &amp; HR Verification ({(member.employmentHistory || []).length})
                    </h4>
                    <button
                      type="button"
                      style={{ ...crmStyles.btnSecondary, padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                      onClick={() =>
                        updateMember(member.id, {
                          employmentHistory: [createEmptyEmployment(), ...(member.employmentHistory || [])],
                        })
                      }
                    >
                      + Add Employer
                    </button>
                  </div>

                  {(member.employmentHistory || []).length === 0 ? (
                    <div style={{ fontSize: '0.83rem', color: '#94A3B8' }}>
                      No employment records added yet.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {member.employmentHistory.map((emp) => (
                        <div
                          key={emp.id}
                          style={{
                            border: '1px solid #E2E8F0',
                            borderRadius: '8px',
                            padding: '0.8rem',
                            background: '#F8FAFC',
                          }}
                        >
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '0.6rem' }}>
                            <div>
                              <label style={crmStyles.label}>Employer / Business</label>
                              <input
                                style={crmStyles.input}
                                value={emp.employer}
                                placeholder="e.g. Qualcomm"
                                onChange={(e) =>
                                  updateMember(member.id, {
                                    employmentHistory: member.employmentHistory.map((x) =>
                                      x.id === emp.id ? { ...x, employer: e.target.value } : x
                                    ),
                                  })
                                }
                              />
                            </div>
                            <div>
                              <label style={crmStyles.label}>Title / Role</label>
                              <input
                                style={crmStyles.input}
                                value={emp.title}
                                onChange={(e) =>
                                  updateMember(member.id, {
                                    employmentHistory: member.employmentHistory.map((x) =>
                                      x.id === emp.id ? { ...x, title: e.target.value } : x
                                    ),
                                  })
                                }
                              />
                            </div>
                            <div>
                              <label style={crmStyles.label}>Type</label>
                              <select
                                style={{ ...crmStyles.select, width: '100%' }}
                                value={emp.employmentType}
                                onChange={(e) =>
                                  updateMember(member.id, {
                                    employmentHistory: member.employmentHistory.map((x) =>
                                      x.id === emp.id
                                        ? { ...x, employmentType: e.target.value as EmploymentType }
                                        : x
                                    ),
                                  })
                                }
                              >
                                <option value="W-2">W-2</option>
                                <option value="Self-Employed">Self-Employed</option>
                                <option value="1099">1099</option>
                                <option value="Retired">Retired</option>
                                <option value="Other">Other</option>
                              </select>
                            </div>
                            <div>
                              <label style={crmStyles.label}>Start Date</label>
                              <input
                                type="date"
                                style={crmStyles.input}
                                value={emp.startDate}
                                onChange={(e) =>
                                  updateMember(member.id, {
                                    employmentHistory: member.employmentHistory.map((x) =>
                                      x.id === emp.id ? { ...x, startDate: e.target.value } : x
                                    ),
                                  })
                                }
                              />
                            </div>
                            <div>
                              <label style={crmStyles.label}>End Date (blank = current)</label>
                              <input
                                type="date"
                                style={crmStyles.input}
                                value={emp.endDate}
                                onChange={(e) =>
                                  updateMember(member.id, {
                                    employmentHistory: member.employmentHistory.map((x) =>
                                      x.id === emp.id
                                        ? { ...x, endDate: e.target.value, current: !e.target.value }
                                        : x
                                    ),
                                  })
                                }
                              />
                            </div>
                          </div>

                          {/* HR Contact Info */}
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.6rem', marginTop: '0.6rem' }}>
                            <div>
                              <label style={crmStyles.label}>HR Contact Name / Portal</label>
                              <input
                                style={crmStyles.input}
                                value={emp.hrContactName}
                                placeholder="Name or The Work Number"
                                onChange={(e) =>
                                  updateMember(member.id, {
                                    employmentHistory: member.employmentHistory.map((x) =>
                                      x.id === emp.id ? { ...x, hrContactName: e.target.value } : x
                                    ),
                                  })
                                }
                              />
                            </div>
                            <div>
                              <label style={crmStyles.label}>HR Phone</label>
                              <input
                                style={crmStyles.input}
                                value={emp.hrPhone}
                                onChange={(e) =>
                                  updateMember(member.id, {
                                    employmentHistory: member.employmentHistory.map((x) =>
                                      x.id === emp.id ? { ...x, hrPhone: e.target.value } : x
                                    ),
                                  })
                                }
                              />
                            </div>
                            <div>
                              <label style={crmStyles.label}>HR Email</label>
                              <input
                                style={crmStyles.input}
                                value={emp.hrEmail}
                                onChange={(e) =>
                                  updateMember(member.id, {
                                    employmentHistory: member.employmentHistory.map((x) =>
                                      x.id === emp.id ? { ...x, hrEmail: e.target.value } : x
                                    ),
                                  })
                                }
                              />
                            </div>
                            <div>
                              <label style={crmStyles.label}>HR / Income / RSU Notes</label>
                              <input
                                style={crmStyles.input}
                                value={emp.incomeNotes}
                                placeholder="Employer code, bonus/RSU structure"
                                onChange={(e) =>
                                  updateMember(member.id, {
                                    employmentHistory: member.employmentHistory.map((x) =>
                                      x.id === emp.id ? { ...x, incomeNotes: e.target.value } : x
                                    ),
                                  })
                                }
                              />
                            </div>
                          </div>

                          <div style={{ marginTop: '0.5rem', textAlign: 'right' }}>
                            <button
                              type="button"
                              style={{ ...crmStyles.btnDanger, padding: '0.22rem 0.55rem', fontSize: '0.76rem' }}
                              onClick={() =>
                                updateMember(member.id, {
                                  employmentHistory: member.employmentHistory.filter((x) => x.id !== emp.id),
                                })
                              }
                            >
                              Remove Employer
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          <div>
            <button
              type="button"
              style={crmStyles.btnSecondary}
              onClick={() =>
                updateDraft((p) => ({
                  ...p,
                  members: [...p.members, createEmptyPerson(p.members.length === 1 ? 'co_borrower' : 'other')],
                }))
              }
            >
              + Add Spouse / Co-Borrower / Member
            </button>
          </div>

          {/* Mailing Address & Family Trust */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
            <div style={crmStyles.card}>
              <h3 style={{ margin: '0 0 0.75rem', color: '#060A2D' }}>Mailing / Present Address</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.6rem' }}>
                <div>
                  <label style={crmStyles.label}>Street</label>
                  <input
                    style={crmStyles.input}
                    value={draft.mailingAddress?.street || ''}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        mailingAddress: { ...p.mailingAddress, street: e.target.value },
                      }))
                    }
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '0.6rem' }}>
                  <div>
                    <label style={crmStyles.label}>City</label>
                    <input
                      style={crmStyles.input}
                      value={draft.mailingAddress?.city || ''}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          mailingAddress: { ...p.mailingAddress, city: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label style={crmStyles.label}>State</label>
                    <input
                      style={crmStyles.input}
                      value={draft.mailingAddress?.state || ''}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          mailingAddress: { ...p.mailingAddress, state: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label style={crmStyles.label}>Zip</label>
                    <input
                      style={crmStyles.input}
                      value={draft.mailingAddress?.zip || ''}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          mailingAddress: { ...p.mailingAddress, zip: e.target.value },
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            </div>

            <div style={crmStyles.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h3 style={{ margin: 0, color: '#060A2D' }}>Family Trust</h3>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, fontSize: '0.88rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.trust?.hasTrust)}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        trust: { ...p.trust, hasTrust: e.target.checked },
                      }))
                    }
                  />
                  Has Trust (Y/N)
                </label>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.6rem' }}>
                <div>
                  <label style={crmStyles.label}>Name of Trust</label>
                  <input
                    style={crmStyles.input}
                    placeholder="e.g. The Smith Family Revocable Trust dated 04/12/2018"
                    value={draft.trust?.trustName || ''}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        trust: {
                          ...p.trust,
                          trustName: e.target.value,
                          hasTrust: e.target.value.trim() ? true : p.trust.hasTrust,
                        },
                      }))
                    }
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                  <div>
                    <label style={crmStyles.label}>Trust Date</label>
                    <input
                      type="date"
                      style={crmStyles.input}
                      value={draft.trust?.trustDate || ''}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          trust: { ...p.trust, trustDate: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label style={crmStyles.label}>Trustees</label>
                    <input
                      style={crmStyles.input}
                      value={draft.trust?.trustees || ''}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          trust: { ...p.trust, trustees: e.target.value },
                        }))
                      }
                    />
                  </div>
                </div>
                <div>
                  <label style={crmStyles.label}>Trust Notes</label>
                  <input
                    style={crmStyles.input}
                    value={draft.trust?.notes || ''}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        trust: { ...p.trust, notes: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REAL ESTATE HOLDINGS (SOLAR, INSURANCE, HOA, SOLD & UNFINANCED) */}
      {tab === 'properties' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ fontSize: '0.88rem', color: '#475569' }}>
              Track every property — active holdings, properties you never financed, and past sold properties.
            </div>
            <button
              type="button"
              style={crmStyles.btnPrimary}
              onClick={() =>
                updateDraft((p) => ({
                  ...p,
                  properties: [createEmptyProperty(), ...(p.properties || [])],
                }))
              }
            >
              + Add Property (Owned, Sold, or Never Financed)
            </button>
          </div>

          {(draft.properties || []).length === 0 ? (
            <div style={{ ...crmStyles.card, textAlign: 'center', color: '#64748B', padding: '2rem' }}>
              No properties recorded yet.
            </div>
          ) : (
            draft.properties.map((prop) => {
              const propLoans = (draft.transactions || []).filter(
                (t) => t.propertyId === prop.id && (showUnfunded || t.status === 'funded')
              );
              return (
                <div
                  key={prop.id}
                  style={{
                    ...crmStyles.card,
                    opacity: prop.ownershipStatus === 'sold' ? 0.78 : 1,
                    borderLeft:
                      prop.ownershipStatus === 'sold'
                        ? '4px solid #94A3B8'
                        : prop.ownershipStatus === 'never_financed_owned'
                        ? '4px solid #0F766E'
                        : '4px solid #060A2D',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1.05rem', color: '#060A2D' }}>
                        {prop.street || 'New Property'}{prop.city ? `, ${prop.city}` : ''}
                      </strong>
                      <span
                        style={{
                          ...crmStyles.badge,
                          background:
                            prop.ownershipStatus === 'sold'
                              ? '#E2E8F0'
                              : prop.ownershipStatus === 'never_financed_owned'
                              ? '#CCFBF1'
                              : '#DBEAFE',
                          color:
                            prop.ownershipStatus === 'sold'
                              ? '#475569'
                              : prop.ownershipStatus === 'never_financed_owned'
                              ? '#115E59'
                              : '#1D4ED8',
                        }}
                      >
                        {prop.ownershipStatus === 'owned'
                          ? 'Owned'
                          : prop.ownershipStatus === 'sold'
                          ? 'Sold (History)'
                          : prop.ownershipStatus === 'never_financed_owned'
                          ? 'Owned — Never Financed by Us'
                          : 'Other'}
                      </span>
                      {prop.heldInTrust && (
                        <span style={{ ...crmStyles.badge, background: '#FEF3C7', color: '#92400E' }}>
                          Held in Trust
                        </span>
                      )}
                      {prop.solar?.status && prop.solar.status !== 'none' && (
                        <span style={{ ...crmStyles.badge, background: '#FFEDD5', color: '#9A3412' }}>
                          Solar: {prop.solar.status.replace(/_/g, ' ')}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      style={{ ...crmStyles.btnDanger, padding: '0.25rem 0.6rem', fontSize: '0.78rem' }}
                      onClick={() => {
                        if (!window.confirm('Remove this property card?')) return;
                        updateDraft((p) => ({
                          ...p,
                          properties: p.properties.filter((x) => x.id !== prop.id),
                        }));
                      }}
                    >
                      Remove Property
                    </button>
                  </div>

                  {/* Address + status + value */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: '0.6rem' }}>
                    <div style={{ gridColumn: 'span 2' }}>
                      <label style={crmStyles.label}>Street Address</label>
                      <input
                        style={crmStyles.input}
                        value={prop.street}
                        onChange={(e) => updateProperty(prop.id, { street: e.target.value })}
                      />
                    </div>
                    <div>
                      <label style={crmStyles.label}>City</label>
                      <input
                        style={crmStyles.input}
                        value={prop.city}
                        onChange={(e) => updateProperty(prop.id, { city: e.target.value })}
                      />
                    </div>
                    <div>
                      <label style={crmStyles.label}>State / Zip</label>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <input
                          style={{ ...crmStyles.input, width: '55px' }}
                          value={prop.state}
                          onChange={(e) => updateProperty(prop.id, { state: e.target.value })}
                        />
                        <input
                          style={crmStyles.input}
                          value={prop.zip}
                          onChange={(e) => updateProperty(prop.id, { zip: e.target.value })}
                        />
                      </div>
                    </div>
                    <div>
                      <label style={crmStyles.label}>Ownership Status</label>
                      <select
                        style={{ ...crmStyles.select, width: '100%' }}
                        value={prop.ownershipStatus}
                        onChange={(e) =>
                          updateProperty(prop.id, {
                            ownershipStatus: e.target.value as PropertyOwnershipStatus,
                          })
                        }
                      >
                        <option value="owned">Owned (Active)</option>
                        <option value="never_financed_owned">Owned (Never Financed by Us)</option>
                        <option value="sold">Sold (Historical)</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label style={crmStyles.label}>Occupancy</label>
                      <select
                        style={{ ...crmStyles.select, width: '100%' }}
                        value={prop.occupancy}
                        onChange={(e) =>
                          updateProperty(prop.id, {
                            occupancy: e.target.value as PropertyOccupancy,
                          })
                        }
                      >
                        <option value="primary">Primary Residence</option>
                        <option value="second_home">2nd Home</option>
                        <option value="investment">Investment / Rental</option>
                        <option value="unknown">Unknown</option>
                      </select>
                    </div>
                    <div>
                      <label style={crmStyles.label}>Est. Value ($)</label>
                      <input
                        type="number"
                        style={crmStyles.input}
                        value={prop.estimatedValue ?? ''}
                        onChange={(e) =>
                          updateProperty(prop.id, {
                            estimatedValue: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', paddingTop: '1.1rem' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={Boolean(prop.heldInTrust)}
                          onChange={(e) => updateProperty(prop.id, { heldInTrust: e.target.checked })}
                        />
                        Title Held in Trust
                      </label>
                    </div>
                  </div>

                  {/* Solar, Insurance, HOA 3-column grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '0.75rem', marginTop: '0.9rem' }}>
                    {/* Solar */}
                    <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '8px', padding: '0.75rem' }}>
                      <strong style={{ fontSize: '0.86rem', color: '#92400E', display: 'block', marginBottom: '0.5rem' }}>
                        Solar
                      </strong>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                        <div>
                          <label style={crmStyles.label}>Status</label>
                          <select
                            style={{ ...crmStyles.select, width: '100%', padding: '0.38rem' }}
                            value={prop.solar?.status || 'none'}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                solar: { ...prop.solar, status: e.target.value as SolarStatus },
                              })
                            }
                          >
                            <option value="none">None</option>
                            <option value="owned_paid_off">Owned (Paid Off)</option>
                            <option value="financed">Financed Loan</option>
                            <option value="leased_ppa">Leased / PPA</option>
                          </select>
                        </div>
                        <div>
                          <label style={crmStyles.label}>Provider / Lender</label>
                          <input
                            style={{ ...crmStyles.input, padding: '0.38rem' }}
                            value={prop.solar?.provider || ''}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                solar: { ...prop.solar, provider: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div>
                          <label style={crmStyles.label}>Monthly Pmt ($)</label>
                          <input
                            type="number"
                            style={{ ...crmStyles.input, padding: '0.38rem' }}
                            value={prop.solar?.monthlyPayment ?? ''}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                solar: {
                                  ...prop.solar,
                                  monthlyPayment: e.target.value ? Number(e.target.value) : null,
                                },
                              })
                            }
                          />
                        </div>
                        <div>
                          <label style={crmStyles.label}>Payoff Balance ($)</label>
                          <input
                            type="number"
                            style={{ ...crmStyles.input, padding: '0.38rem' }}
                            value={prop.solar?.payoffBalance ?? ''}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                solar: {
                                  ...prop.solar,
                                  payoffBalance: e.target.value ? Number(e.target.value) : null,
                                },
                              })
                            }
                          />
                        </div>
                      </div>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', marginTop: '0.45rem' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(prop.solar?.ucc1Filing)}
                          onChange={(e) =>
                            updateProperty(prop.id, {
                              solar: { ...prop.solar, ucc1Filing: e.target.checked },
                            })
                          }
                        />
                        UCC-1 Fixture Filing on Title
                      </label>
                      <input
                        style={{ ...crmStyles.input, marginTop: '0.4rem', padding: '0.35rem', fontSize: '0.82rem' }}
                        placeholder="Solar transfer / lease notes"
                        value={prop.solar?.notes || ''}
                        onChange={(e) =>
                          updateProperty(prop.id, {
                            solar: { ...prop.solar, notes: e.target.value },
                          })
                        }
                      />
                    </div>

                    {/* Insurance */}
                    <div style={{ background: '#F5F3FF', border: '1px solid #DDD6FE', borderRadius: '8px', padding: '0.75rem' }}>
                      <strong style={{ fontSize: '0.86rem', color: '#5B21B6', display: 'block', marginBottom: '0.5rem' }}>
                        Homeowners Insurance
                      </strong>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                        <div>
                          <label style={crmStyles.label}>Carrier</label>
                          <input
                            style={{ ...crmStyles.input, padding: '0.38rem' }}
                            value={prop.insurance?.carrier || ''}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                insurance: { ...prop.insurance, carrier: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div>
                          <label style={crmStyles.label}>Agent Name / Phone</label>
                          <input
                            style={{ ...crmStyles.input, padding: '0.38rem' }}
                            value={prop.insurance?.agentName || ''}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                insurance: { ...prop.insurance, agentName: e.target.value },
                              })
                            }
                          />
                        </div>
                        <div>
                          <label style={crmStyles.label}>Annual Premium ($)</label>
                          <input
                            type="number"
                            style={{ ...crmStyles.input, padding: '0.38rem' }}
                            value={prop.insurance?.annualPremium ?? ''}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                insurance: {
                                  ...prop.insurance,
                                  annualPremium: e.target.value ? Number(e.target.value) : null,
                                },
                              })
                            }
                          />
                        </div>
                        <div>
                          <label style={crmStyles.label}>Renewal Date</label>
                          <input
                            type="date"
                            style={{ ...crmStyles.input, padding: '0.35rem' }}
                            value={prop.insurance?.renewalDate || ''}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                insurance: { ...prop.insurance, renewalDate: e.target.value },
                              })
                            }
                          />
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '0.85rem', marginTop: '0.45rem', fontSize: '0.8rem' }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                          <input
                            type="checkbox"
                            checked={Boolean(prop.insurance?.impounded)}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                insurance: { ...prop.insurance, impounded: e.target.checked },
                              })
                            }
                          />
                          Impounded
                        </label>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                          <input
                            type="checkbox"
                            checked={Boolean(prop.insurance?.fairPlan)}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                insurance: { ...prop.insurance, fairPlan: e.target.checked },
                              })
                            }
                          />
                          CA FAIR Plan
                        </label>
                      </div>
                      <input
                        style={{ ...crmStyles.input, marginTop: '0.4rem', padding: '0.35rem', fontSize: '0.82rem' }}
                        placeholder="Policy # / Umbrella / DIC notes"
                        value={prop.insurance?.notes || ''}
                        onChange={(e) =>
                          updateProperty(prop.id, {
                            insurance: { ...prop.insurance, notes: e.target.value },
                          })
                        }
                      />
                    </div>

                    {/* HOA */}
                    <div style={{ background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '8px', padding: '0.75rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                        <strong style={{ fontSize: '0.86rem', color: '#0369A1' }}>HOA</strong>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.8rem' }}>
                          <input
                            type="checkbox"
                            checked={Boolean(prop.hoa?.hasHoa)}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                hoa: { ...prop.hoa, hasHoa: e.target.checked },
                              })
                            }
                          />
                          Has HOA
                        </label>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                        <div>
                          <label style={crmStyles.label}>HOA / Mgmt Co.</label>
                          <input
                            style={{ ...crmStyles.input, padding: '0.38rem' }}
                            value={prop.hoa?.name || ''}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                hoa: { ...prop.hoa, name: e.target.value, hasHoa: e.target.value ? true : prop.hoa.hasHoa },
                              })
                            }
                          />
                        </div>
                        <div>
                          <label style={crmStyles.label}>Monthly Dues ($)</label>
                          <input
                            type="number"
                            style={{ ...crmStyles.input, padding: '0.38rem' }}
                            value={prop.hoa?.monthlyDues ?? ''}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                hoa: {
                                  ...prop.hoa,
                                  monthlyDues: e.target.value ? Number(e.target.value) : null,
                                },
                              })
                            }
                          />
                        </div>
                      </div>
                      <input
                        style={{ ...crmStyles.input, marginTop: '0.45rem', padding: '0.35rem', fontSize: '0.82rem' }}
                        placeholder="HOA contact phone / email / portal"
                        value={prop.hoa?.contactInfo || ''}
                        onChange={(e) =>
                          updateProperty(prop.id, {
                            hoa: { ...prop.hoa, contactInfo: e.target.value },
                          })
                        }
                      />
                      <input
                        style={{ ...crmStyles.input, marginTop: '0.4rem', padding: '0.35rem', fontSize: '0.82rem' }}
                        placeholder="Master policy / litigation / warrantability notes"
                        value={prop.hoa?.notes || ''}
                        onChange={(e) =>
                          updateProperty(prop.id, {
                            hoa: { ...prop.hoa, notes: e.target.value },
                          })
                        }
                      />
                    </div>
                  </div>

                  {/* Linked loans summary under this property */}
                  {propLoans.length > 0 && (
                    <div style={{ marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: '1px solid #E2E8F0', fontSize: '0.82rem', color: '#334155' }}>
                      <strong>Loans on this property ({propLoans.length}):</strong>{' '}
                      {propLoans
                        .slice(0, 4)
                        .map(
                          (l) =>
                            `${l.fundDate || 'Unfunded'} · ${fmtCurrency(l.loanAmount)} @ ${fmtRate(l.rate)} (${l.program || l.loanCategory})${l.isActiveLoan ? ' [Active]' : ''}`
                        )
                        .join('  |  ')}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: LOAN & REFINANCE HISTORY */}
      {tab === 'loans' && (
        <div style={crmStyles.card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, color: '#060A2D' }}>Loan &amp; Refinance History</h3>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.86rem', color: '#475569', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={showUnfunded}
                  onChange={(e) => setShowUnfunded(e.target.checked)}
                />
                Show Unfunded / Cancelled ({unfundedLoans.length})
              </label>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ ...crmStyles.badge, background: '#F1F5F9', color: '#475569' }}>
                Arive MISMO 3.4 Import — Phase 2
              </span>
              <button
                type="button"
                style={crmStyles.btnPrimary}
                onClick={() => setAddingLoan(!addingLoan)}
              >
                {addingLoan ? 'Close Form' : '+ Add Funded / Unfunded Loan'}
              </button>
            </div>
          </div>

          {addingLoan && (
            <form
              onSubmit={handleAddLoan}
              style={{
                background: '#F8FAFC',
                border: '1px solid #CBD5E1',
                borderRadius: '10px',
                padding: '1rem',
                marginBottom: '1rem',
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.65rem' }}>
                <div>
                  <label style={crmStyles.label}>Status</label>
                  <select
                    style={{ ...crmStyles.select, width: '100%' }}
                    value={loanForm.status || 'funded'}
                    onChange={(e) =>
                      setLoanForm({ ...loanForm, status: e.target.value as CrmTransaction['status'] })
                    }
                  >
                    <option value="funded">Funded</option>
                    <option value="unfunded_cancelled">Unfunded / Cancelled</option>
                  </select>
                </div>
                <div>
                  <label style={crmStyles.label}>Fund Date</label>
                  <input
                    type="date"
                    style={crmStyles.input}
                    value={loanForm.fundDate || ''}
                    onChange={(e) => setLoanForm({ ...loanForm, fundDate: e.target.value })}
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Loan Amount ($)</label>
                  <input
                    type="number"
                    style={crmStyles.input}
                    value={loanForm.loanAmount ?? ''}
                    onChange={(e) =>
                      setLoanForm({
                        ...loanForm,
                        loanAmount: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Rate (%)</label>
                  <input
                    type="number"
                    step="0.001"
                    style={crmStyles.input}
                    value={loanForm.rate ?? ''}
                    onChange={(e) =>
                      setLoanForm({
                        ...loanForm,
                        rate: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Category</label>
                  <select
                    style={{ ...crmStyles.select, width: '100%' }}
                    value={loanForm.loanCategory || 'Fixed'}
                    onChange={(e) =>
                      setLoanForm({ ...loanForm, loanCategory: e.target.value as LoanCategory })
                    }
                  >
                    <option value="Fixed">Fixed</option>
                    <option value="ARM">ARM</option>
                    <option value="HELOC">HELOC</option>
                    <option value="2nd TD">2nd TD</option>
                    <option value="FHA">FHA</option>
                    <option value="VA">VA</option>
                    <option value="Reverse">Reverse</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label style={crmStyles.label}>Program</label>
                  <input
                    style={crmStyles.input}
                    placeholder="e.g. 30 Year Fixed Conforming"
                    value={loanForm.program || ''}
                    onChange={(e) => setLoanForm({ ...loanForm, program: e.target.value })}
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Lender</label>
                  <input
                    style={crmStyles.input}
                    placeholder="e.g. UWM, Pennymac"
                    value={loanForm.lender || ''}
                    onChange={(e) => setLoanForm({ ...loanForm, lender: e.target.value })}
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Lead Agent</label>
                  <input
                    style={crmStyles.input}
                    value={loanForm.agent || ''}
                    onChange={(e) => setLoanForm({ ...loanForm, agent: e.target.value })}
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Property</label>
                  <select
                    style={{ ...crmStyles.select, width: '100%' }}
                    value={loanForm.propertyId || ''}
                    onChange={(e) => setLoanForm({ ...loanForm, propertyId: e.target.value })}
                  >
                    <option value="">Select property…</option>
                    {draft.properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.street || p.city}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={crmStyles.label}>Appraised Value ($)</label>
                  <input
                    type="number"
                    style={crmStyles.input}
                    value={loanForm.appraisedValue ?? ''}
                    onChange={(e) =>
                      setLoanForm({
                        ...loanForm,
                        appraisedValue: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </div>
              </div>
              <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(loanForm.isActiveLoan)}
                    onChange={(e) => setLoanForm({ ...loanForm, isActiveLoan: e.target.checked })}
                  />
                  Mark as Active Current Loan (included in Rate Watch)
                </label>
                <button type="submit" style={crmStyles.btnPrimary}>
                  Add Loan to History
                </button>
              </div>
            </form>
          )}

          {visibleLoans.length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748B' }}>
              No funded loans to display.{unfundedLoans.length > 0 ? ' Toggle "Show Unfunded / Cancelled" above to view unfunded rows.' : ''}
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ background: '#060A2D', color: '#FFFFFF', textAlign: 'left' }}>
                    <th style={{ padding: '0.55rem 0.65rem' }}>Fund / App Date</th>
                    <th style={{ padding: '0.55rem 0.65rem' }}>Property</th>
                    <th style={{ padding: '0.55rem 0.65rem' }}>Amount</th>
                    <th style={{ padding: '0.55rem 0.65rem' }}>Rate</th>
                    <th style={{ padding: '0.55rem 0.65rem' }}>Program / Lender</th>
                    <th style={{ padding: '0.55rem 0.65rem' }}>A/V &amp; LTV</th>
                    <th style={{ padding: '0.55rem 0.65rem' }}>Agent</th>
                    <th style={{ padding: '0.55rem 0.65rem' }}>State</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleLoans.map((tx) => {
                    const isUnfunded = tx.status !== 'funded';
                    return (
                      <tr
                        key={tx.id}
                        style={{
                          borderBottom: '1px solid #E2E8F0',
                          opacity: isUnfunded ? 0.58 : 1,
                          background: isUnfunded ? '#F8FAFC' : '#FFFFFF',
                        }}
                      >
                        <td style={{ padding: '0.55rem 0.65rem', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 600 }}>
                            {tx.fundDate || 'Unfunded'}
                          </div>
                          {tx.applicationDate && (
                            <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                              App: {tx.applicationDate}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '0.55rem 0.65rem' }}>
                          <div>{tx.propertyAddress || '—'}</div>
                          {tx.sourceFilename && (
                            <div style={{ fontSize: '0.73rem', color: '#64748B' }}>
                              {tx.sourceFilename}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '0.55rem 0.65rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {fmtCurrency(tx.loanAmount)}
                          {tx.piPayment ? (
                            <div style={{ fontSize: '0.73rem', color: '#64748B', fontWeight: 400 }}>
                              P&amp;I: {fmtCurrency(tx.piPayment)}
                            </div>
                          ) : null}
                        </td>
                        <td style={{ padding: '0.55rem 0.65rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                          {fmtRate(tx.rate)}
                        </td>
                        <td style={{ padding: '0.55rem 0.65rem' }}>
                          <div>{tx.program || tx.loanCategory}</div>
                          <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                            {tx.loanCategory}
                            {tx.lender ? ` · ${tx.lender}` : ''}
                            {tx.impounds ? ' · Impounds' : ''}
                          </div>
                        </td>
                        <td style={{ padding: '0.55rem 0.65rem', whiteSpace: 'nowrap' }}>
                          <div>{fmtCurrency(tx.appraisedValue)}</div>
                          {tx.ltv !== null && (
                            <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                              LTV: {tx.ltv}%
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '0.55rem 0.65rem' }} title={`Raw Point Agent: ${tx.agentRaw}`}>
                          {tx.agent}
                        </td>
                        <td style={{ padding: '0.55rem 0.65rem', whiteSpace: 'nowrap' }}>
                          {isUnfunded ? (
                            <span style={{ ...crmStyles.badge, background: '#E2E8F0', color: '#475569' }}>
                              Unfunded
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((p) => ({
                                  ...p,
                                  transactions: p.transactions.map((x) =>
                                    x.id === tx.id ? { ...x, isActiveLoan: !x.isActiveLoan } : x
                                  ),
                                }))
                              }
                              style={{
                                padding: '0.2rem 0.5rem',
                                borderRadius: '999px',
                                border: 'none',
                                cursor: 'pointer',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                background: tx.isActiveLoan ? '#DCFCE7' : '#F1F5F9',
                                color: tx.isActiveLoan ? '#166534' : '#64748B',
                              }}
                            >
                              {tx.isActiveLoan ? 'Active' : 'Paid Off'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CONNECTIONS & REFERRAL TREE */}
      {tab === 'connections' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Referral Rollup Banner */}
          <div
            style={{
              ...crmStyles.card,
              background: '#F8FAFC',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                Referral &amp; Network Impact
              </div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#060A2D', marginTop: '0.2rem' }}>
                Referred {referralRollup.referredHouseholds} household
                {referralRollup.referredHouseholds === 1 ? '' : 's'} ·{' '}
                {referralRollup.referredFundedLoans} funded loan
                {referralRollup.referredFundedLoans === 1 ? '' : 's'}
                {referralRollup.partnerClients > 0 && (
                  <span style={{ color: '#0369A1', marginLeft: '0.75rem' }}>
                    · Partner on {referralRollup.partnerClients} client
                    {referralRollup.partnerClients === 1 ? '' : 's'} ({referralRollup.partnerFundedLoans} funded)
                  </span>
                )}
              </div>
            </div>
            <div style={{ fontSize: '0.82rem', color: '#475569' }}>
              Connections automatically sync both directions on both profiles.
            </div>
          </div>

          {/* Add Connection Form */}
          <form onSubmit={handleAddConnection} style={crmStyles.card}>
            <h4 style={{ margin: '0 0 0.75rem', color: '#060A2D' }}>+ Connect to Another Client, Family Member, Agent, or CPA</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.65rem' }}>
              <div>
                <label style={crmStyles.label}>1. Search person / household / advisor</label>
                <input
                  style={crmStyles.input}
                  placeholder="Type name, email, or company…"
                  value={connSearch}
                  onChange={(e) => setConnSearch(e.target.value)}
                />
                <select
                  style={{ ...crmStyles.select, width: '100%', marginTop: '0.35rem' }}
                  value={connTargetId}
                  onChange={(e) => setConnTargetId(e.target.value)}
                  required
                >
                  <option value="">Select matching contact ({connCandidates.length})…</option>
                  {connCandidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.displayName} {c.company ? `(${c.company})` : ''} [{c.roles.join(', ')}]
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={crmStyles.label}>2. Relationship Type</label>
                <select
                  style={{ ...crmStyles.select, width: '100%' }}
                  value={connType}
                  onChange={(e) => setConnType(e.target.value as ConnectionRelationshipType)}
                >
                  {CONNECTION_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={crmStyles.label}>3. Note (optional)</label>
                <input
                  style={crmStyles.input}
                  placeholder="e.g. Father referred grown son, CPA since 2019"
                  value={connNote}
                  onChange={(e) => setConnNote(e.target.value)}
                />
              </div>
            </div>
            <div style={{ marginTop: '0.75rem' }}>
              <button type="submit" style={crmStyles.btnPrimary} disabled={connBusy || !connTargetId}>
                {connBusy ? 'Linking…' : 'Link Profiles'}
              </button>
            </div>
          </form>

          {/* Existing Connections List */}
          <div style={crmStyles.card}>
            <h4 style={{ margin: '0 0 0.75rem', color: '#060A2D' }}>
              Linked Connections ({(draft.connections || []).length})
            </h4>
            {(draft.connections || []).length === 0 ? (
              <div style={{ color: '#64748B', fontSize: '0.88rem' }}>
                No connections linked yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {draft.connections.map((conn) => {
                  const target = entryMap.get(conn.targetContactId);
                  const relLabel =
                    CONNECTION_TYPE_OPTIONS.find((o) => o.value === conn.relationshipType)?.label ||
                    conn.relationshipType;
                  return (
                    <div
                      key={conn.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '0.5rem',
                        padding: '0.65rem 0.85rem',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                      }}
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => onNavigateContact(conn.targetContactId)}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            color: '#0369A1',
                            fontWeight: 700,
                            fontSize: '0.95rem',
                            cursor: 'pointer',
                            textDecoration: 'underline',
                          }}
                        >
                          {target?.displayName || conn.targetDisplayName}
                        </button>{' '}
                        <span style={{ ...crmStyles.badge, background: '#EEF2FF', color: '#1E3A8A', marginLeft: '0.35rem' }}>
                          {relLabel}
                        </span>
                        {target && (
                          <span style={{ fontSize: '0.8rem', color: '#64748B', marginLeft: '0.5rem' }}>
                            ({target.fundedCount} funded loans{target.company ? ` · ${target.company}` : ''})
                          </span>
                        )}
                        {conn.note && (
                          <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: '0.2rem' }}>
                            {conn.note}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        style={{ ...crmStyles.btnDanger, padding: '0.25rem 0.6rem', fontSize: '0.78rem' }}
                        disabled={connBusy}
                        onClick={() => handleRemoveConnection(conn.id, conn.targetContactId)}
                      >
                        Unlink
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: TIMESTAMPED NOTES & ACTIVITY */}
      {tab === 'notes' && (
        <div style={crmStyles.card}>
          <h3 style={{ margin: '0 0 0.75rem', color: '#060A2D' }}>Timestamped Notes &amp; Activity</h3>
          <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '1rem', alignItems: 'flex-start' }}>
            <textarea
              style={{ ...crmStyles.input, minHeight: '72px', fontFamily: 'inherit' }}
              placeholder="Add call notes, refinance ideas, HELOC discussion, family updates…"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
            />
            <button type="button" style={crmStyles.btnPrimary} onClick={handleAddNote}>
              Add Note
            </button>
          </div>
          {(draft.notes || []).length === 0 ? (
            <div style={{ color: '#64748B', fontSize: '0.88rem' }}>No notes logged yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {draft.notes.map((n) => (
                <div
                  key={n.id}
                  style={{
                    border: '1px solid #E2E8F0',
                    borderRadius: '8px',
                    padding: '0.75rem 0.9rem',
                    background: '#F8FAFC',
                  }}
                >
                  <div style={{ fontSize: '0.76rem', color: '#64748B', marginBottom: '0.3rem', display: 'flex', justifyContent: 'space-between' }}>
                    <span>
                      <strong>{n.authorName || n.authorEmail}</strong> ·{' '}
                      {new Date(n.createdAt).toLocaleString()}
                    </span>
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', color: '#94A3B8', cursor: 'pointer', fontSize: '0.76rem' }}
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          notes: p.notes.filter((x) => x.id !== n.id),
                        }))
                      }
                    >
                      Delete
                    </button>
                  </div>
                  <div style={{ fontSize: '0.9rem', whiteSpace: 'pre-wrap', color: '#0F172A' }}>
                    {n.text}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MERGE MODAL */}
      {showMergeModal && (
        <div style={crmStyles.modalBackdrop} onClick={() => setShowMergeModal(false)}>
          <div style={crmStyles.modalBox} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, color: '#060A2D' }}>
              Merge Another Household into &ldquo;{draft.displayName}&rdquo;
            </h3>
            <p style={{ fontSize: '0.86rem', color: '#475569' }}>
              Search for a duplicate record or spouse&apos;s separate record to combine all members, properties, loans, and notes into this household.
            </p>
            <input
              style={crmStyles.input}
              placeholder="Search by name, email, or address…"
              value={mergeSearch}
              onChange={(e) => setMergeSearch(e.target.value)}
            />
            <div style={{ marginTop: '0.75rem', maxHeight: '240px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {mergeCandidates.map((c) => (
                <label
                  key={c.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.55rem 0.7rem',
                    border: mergeTargetId === c.id ? '2px solid #060A2D' : '1px solid #E2E8F0',
                    borderRadius: '8px',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="radio"
                    name="mergeTarget"
                    checked={mergeTargetId === c.id}
                    onChange={() => setMergeTargetId(c.id)}
                  />
                  <div>
                    <strong>{c.displayName}</strong>{' '}
                    <span style={{ fontSize: '0.8rem', color: '#64748B' }}>
                      ({c.fundedCount} funded · {c.primaryAgent})
                    </span>
                    {c.addresses[0] && (
                      <div style={{ fontSize: '0.76rem', color: '#64748B' }}>{c.addresses[0]}</div>
                    )}
                  </div>
                </label>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
              <button type="button" style={crmStyles.btnSecondary} onClick={() => setShowMergeModal(false)}>
                Cancel
              </button>
              <button
                type="button"
                style={crmStyles.btnPrimary}
                disabled={mergeBusy || !mergeTargetId}
                onClick={handleMergeConfirm}
              >
                {mergeBusy ? 'Merging…' : 'Merge Households'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SPLIT MODAL */}
      {showSplitModal && (
        <div style={crmStyles.modalBackdrop} onClick={() => setShowSplitModal(false)}>
          <div style={crmStyles.modalBox} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0, color: '#060A2D' }}>Split Member into Separate Household</h3>
            <p style={{ fontSize: '0.86rem', color: '#475569' }}>
              Choose the person to split out (for example, a co-signer, grown child, or divorced spouse) and optionally move any properties belonging to them.
            </p>
            <div style={{ marginBottom: '0.85rem' }}>
              <label style={crmStyles.label}>Member to Split Out</label>
              <select
                style={{ ...crmStyles.select, width: '100%' }}
                value={splitMemberId}
                onChange={(e) => setSplitMemberId(e.target.value)}
              >
                {draft.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.firstName} {m.lastName}
                  </option>
                ))}
              </select>
            </div>
            {draft.properties.length > 0 && (
              <div style={{ marginBottom: '1rem' }}>
                <label style={crmStyles.label}>Optional: Move these properties (and their loans) to the new household</label>
                {draft.properties.map((p) => (
                  <label key={p.id} style={{ display: 'block', fontSize: '0.86rem', marginBottom: '0.3rem' }}>
                    <input
                      type="checkbox"
                      checked={splitPropIds.includes(p.id)}
                      onChange={() =>
                        setSplitPropIds((prev) =>
                          prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                        )
                      }
                    />{' '}
                    {p.street}, {p.city}
                  </label>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" style={crmStyles.btnSecondary} onClick={() => setShowSplitModal(false)}>
                Cancel
              </button>
              <button
                type="button"
                style={crmStyles.btnPrimary}
                disabled={splitBusy || !splitMemberId}
                onClick={handleSplitConfirm}
              >
                {splitBusy ? 'Splitting…' : 'Split into New Household'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
