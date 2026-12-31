'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NumericFormat } from 'react-number-format';
import {
  decryptSsn,
  encryptSsn,
  formatSsn,
  normalizeSsnDigits,
  type UnlockedVault,
} from '../../lib/crmCrypto';
import {
  addReciprocalConnection,
  assignContactToFamilyGroup,
  deleteContact,
  deleteNoteAttachment,
  formatFileSize,
  logAuditEvent,
  mergeHouseholds,
  openNoteAttachment,
  promoteExtendedFamilyMember,
  removeReciprocalConnection,
  saveContact,
  saveCustomHobbies,
  saveCustomTags,
  splitMemberToNewHousehold,
  subscribeContact,
  uploadNoteAttachment,
} from '../../lib/crmService';
import {
  CRM_INCOME_CATEGORIES,
  CONNECTION_TYPE_OPTIONS,
  CONTACT_ROLE_OPTIONS,
  DEFAULT_HOBBIES,
  DEFAULT_TAGS,
  EXTENDED_FAMILY_RELATIONSHIPS,
  PROPERTY_TYPE_OPTIONS,
  computeAge,
  createEmptyContact,
  createEmptyEmployment,
  createEmptyPerson,
  createEmptyProperty,
  estimateCurrentLoanBalance,
  formatPropertyShortLabel,
  formatTransactionShortLabel,
  getHoaState,
  getNoteDisplayDate,
  makeId,
  sortNotesNewestFirst,
  type ConnectionRelationshipType,
  type ContactRole,
  type CrmContact,
  type CrmExtendedFamilyMember,
  type CrmIncomeCategory,
  type CrmIncomeItem,
  type CrmIndexEntry,
  type CrmNote,
  type CrmNoteAttachment,
  type CrmPerson,
  type CrmProperty,
  type CrmTransaction,
  type EmploymentType,
  type LoanCategory,
  type PropertyOccupancy,
  type PropertyOwnershipStatus,
  type PropertyType,
  type SolarStatus,
} from '../../lib/crmTypes';
import { crmStyles, fmtCurrency, fmtRate } from './crmStyles';
import NotesLogSection from './NotesLogSection';
import FamilyWebModal from './FamilyWebModal';
import ReviewLinkModal from './ReviewLinkModal';
import ContactFinancialsTab, { todayIsoDate } from './ContactFinancialsTab';
import { syncCrmContactFinancialsToHomeSearch } from '../../lib/homebuyerService';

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
  backRequestTick?: number;
  helpCommand?: { seq: number; type: 'tab' | 'viewMode'; value: string } | null;
  onScreenContextChange?: (
    ctx: 'people' | 'financials' | 'properties' | 'loans' | 'connections' | 'notes' | 'vendor'
  ) => void;
  onSaved: (updated: CrmContact, indexEntry: CrmIndexEntry) => void;
  onDeleted: (id: string) => void;
  onNavigateContact: (contactId: string) => void;
  onDirectoryRefresh: () => void;
  onCustomHobbiesChange: (next: string[]) => void;
  onCustomTagsChange: (next: string[]) => void;
}

type DetailTab = 'people' | 'financials' | 'properties' | 'loans' | 'connections' | 'notes';

/**
 * Controlled comma-separated input that preserves trailing commas/spaces while
 * typing so users can freely enter multiple emails or phone numbers.
 */
function CommaListInput({
  values,
  placeholder,
  style,
  onChangeValues,
}: {
  values: string[];
  placeholder?: string;
  style?: React.CSSProperties;
  onChangeValues: (next: string[]) => void;
}) {
  const [text, setText] = useState(() => (values || []).join(', '));
  const focusedRef = useRef(false);
  const joined = (values || []).join(', ');

  useEffect(() => {
    if (!focusedRef.current) {
      setText(joined);
    }
  }, [joined]);

  return (
    <input
      style={style}
      placeholder={placeholder}
      value={text}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        onChangeValues(
          raw
            .split(/[,;]/)
            .map((s) => s.trim())
            .filter(Boolean)
        );
      }}
      onBlur={() => {
        focusedRef.current = false;
        const parsed = text
          .split(/[,;]/)
          .map((s) => s.trim())
          .filter(Boolean);
        setText(parsed.join(', '));
      }}
    />
  );
}

const US_STATE_TO_ABBR: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA',
  colorado: 'CO', connecticut: 'CT', delaware: 'DE', 'district of columbia': 'DC',
  florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL',
  indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA',
  maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV',
  'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY',
  'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK',
  oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT',
  virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
};

interface AddressSuggestion {
  label: string;
  street: string;
  city: string;
  state: string;
  zip: string;
}

/**
 * Lightweight US street address autocomplete powered by OpenStreetMap Photon
 * (free, zero API key). Fails silently to a standard text input if offline.
 */
function AddressAutocompleteInput({
  value,
  placeholder,
  style,
  autoFocus,
  onChangeStreet,
  onSelectAddress,
}: {
  value: string;
  placeholder?: string;
  style?: React.CSSProperties;
  autoFocus?: boolean;
  onChangeStreet: (street: string) => void;
  onSelectAddress: (addr: { street: string; city: string; state: string; zip: string }) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = value.trim();
    if (!focused || q.length < 4) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        // Biased toward Southern CA while returning all US addresses
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lang=en&lat=32.7157&lon=-117.1611`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) {
          setSuggestions([]);
          return;
        }
        const data = (await res.json()) as {
          features?: Array<{
            properties?: {
              countrycode?: string;
              housenumber?: string;
              street?: string;
              name?: string;
              city?: string;
              town?: string;
              village?: string;
              locality?: string;
              state?: string;
              postcode?: string;
            };
          }>;
        };

        const seen = new Set<string>();
        const parsed: AddressSuggestion[] = [];
        for (const f of data.features || []) {
          const p = f.properties || {};
          if (p.countrycode && p.countrycode.toUpperCase() !== 'US') continue;
          const streetLine = [p.housenumber, p.street].filter(Boolean).join(' ').trim() || (p.name || '').trim();
          const city = (p.city || p.town || p.village || p.locality || '').trim();
          const rawState = (p.state || '').trim();
          const state =
            rawState.length === 2
              ? rawState.toUpperCase()
              : US_STATE_TO_ABBR[rawState.toLowerCase()] || rawState;
          const zip = (p.postcode || '').split('-')[0].trim();
          if (!streetLine || (!city && !zip)) continue;
          const label = [streetLine, city, [state, zip].filter(Boolean).join(' ')]
            .filter(Boolean)
            .join(', ');
          const dedupeKey = label.toLowerCase();
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);
          parsed.push({ label, street: streetLine, city, state, zip });
          if (parsed.length >= 6) break;
        }
        setSuggestions(parsed);
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value, focused]);

  return (
    <div style={{ position: 'relative' }}>
      <input
        style={style}
        placeholder={placeholder || 'Start typing US street address…'}
        value={value}
        autoFocus={autoFocus}
        autoComplete="off"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChangeStreet(e.target.value)}
      />
      {focused && (suggestions.length > 0 || loading) && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 2px)',
            left: 0,
            right: 0,
            zIndex: 50,
            background: '#FFFFFF',
            border: '1px solid #CBD5E1',
            borderRadius: '8px',
            boxShadow: '0 8px 20px rgba(6, 10, 45, 0.14)',
            overflow: 'hidden',
          }}
        >
          {loading && suggestions.length === 0 ? (
            <div style={{ padding: '0.45rem 0.65rem', fontSize: '0.76rem', color: '#64748B' }}>
              Searching US addresses…
            </div>
          ) : (
            suggestions.map((s) => (
              <button
                key={s.label}
                type="button"
                onMouseDown={(ev) => {
                  ev.preventDefault();
                  onSelectAddress({
                    street: s.street,
                    city: s.city,
                    state: s.state,
                    zip: s.zip,
                  });
                  setSuggestions([]);
                  setFocused(false);
                }}
                style={{
                  display: 'block',
                  width: '100%',
                  textAlign: 'left',
                  padding: '0.42rem 0.65rem',
                  background: '#FFFFFF',
                  border: 'none',
                  borderBottom: '1px solid #F1F5F9',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  color: '#0F172A',
                }}
                onMouseEnter={(ev) => {
                  ev.currentTarget.style.background = '#F0F9FF';
                }}
                onMouseLeave={(ev) => {
                  ev.currentTarget.style.background = '#FFFFFF';
                }}
              >
                <strong style={{ color: '#060A2D' }}>{s.street}</strong>
                <span style={{ color: '#475569' }}>
                  {s.city ? `, ${s.city}` : ''}
                  {s.state ? `, ${s.state}` : ''}
                  {s.zip ? ` ${s.zip}` : ''}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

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
  backRequestTick = 0,
  helpCommand = null,
  onScreenContextChange,
  onSaved,
  onDeleted,
  onNavigateContact,
  onDirectoryRefresh,
  onCustomHobbiesChange,
  onCustomTagsChange,
}: ContactDetailViewProps) {
  const [draft, setDraft] = useState<CrmContact>(initialContact);
  const [dirty, setDirty] = useState(false);
  const [viewMode, setViewMode] = useState<'client' | 'vendor'>(() => {
    const roles = initialContact.roles || [];
    return !roles.includes('client') && roles.some((r) => r !== 'client') ? 'vendor' : 'client';
  });
  const [tab, setTab] = useState<DetailTab>('people');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [remoteConflict, setRemoteConflict] = useState<CrmContact | null>(null);

  // SSN reveal state per member id (stored strictly in component memory, cleared when closing)
  const [revealedSsns, setRevealedSsns] = useState<Record<string, { digits: string; showFull: boolean }>>({});
  const [pendingRevealAll, setPendingRevealAll] = useState(false);
  const [editingSsnFor, setEditingSsnFor] = useState<string | null>(null);
  const [ssnInput, setSsnInput] = useState('');

  // Hobby / tag quick-add inputs & Roles multi-select dropdown
  const [newHobbyText, setNewHobbyText] = useState('');
  const [newTagText, setNewTagText] = useState('');
  const [rolesMenuOpen, setRolesMenuOpen] = useState(false);
  const rolesMenuRef = useRef<HTMLDivElement | null>(null);
  const [reviewLinkMemberId, setReviewLinkMemberId] = useState<string | null>(null);

  useEffect(() => {
    if (!rolesMenuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (rolesMenuRef.current && !rolesMenuRef.current.contains(e.target as Node)) {
        setRolesMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRolesMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [rolesMenuOpen]);

  // Loans & Properties filter state
  const [selectedPropertyFilter, setSelectedPropertyFilter] = useState<string>('all');
  const [editingPropId, setEditingPropId] = useState<string | null>(null);
  const [showUnfunded, setShowUnfunded] = useState(false);
  const [addingLoan, setAddingLoan] = useState(false);
  const [editingLoanId, setEditingLoanId] = useState<string | null>(null);
  const [editLoanForm, setEditLoanForm] = useState<Partial<CrmTransaction>>({});
  // Compact inline Property Note composer state (inside Property Edit drawer)
  const [propNoteDate, setPropNoteDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [propNoteText, setPropNoteText] = useState('');
  const [propNoteFiles, setPropNoteFiles] = useState<File[]>([]);
  const [propNoteBusy, setPropNoteBusy] = useState(false);
  const propNoteFileRef = useRef<HTMLInputElement | null>(null);
  // Compact inline Loan Note composer state (inside Loan Edit drawer)
  const [loanNoteDate, setLoanNoteDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loanNoteText, setLoanNoteText] = useState('');
  const [loanNoteFiles, setLoanNoteFiles] = useState<File[]>([]);
  const [loanNoteBusy, setLoanNoteBusy] = useState(false);
  const loanNoteFileRef = useRef<HTMLInputElement | null>(null);
  const [loanForm, setLoanForm] = useState<Partial<CrmTransaction>>({
    status: 'funded',
    agent: initialContact.primaryAgent || 'Rakesh Jain',
    loanCategory: 'Fixed',
    isActiveLoan: true,
    impounds: false,
  });

  // Insurance Agent Contact Picker / Inline Creator state (keyed by property id)
  const [insPickerPropId, setInsPickerPropId] = useState<string | null>(null);
  const [insSearch, setInsSearch] = useState('');
  const [insCreating, setInsCreating] = useState(false);
  const [insBusy, setInsBusy] = useState(false);
  const [insNewForm, setInsNewForm] = useState({
    firstName: '',
    lastName: '',
    company: '',
    phone: '',
    email: '',
  });

  // Connections tab state
  const [connSearch, setConnSearch] = useState('');
  const [connTargetId, setConnTargetId] = useState('');
  const [connType, setConnType] = useState<ConnectionRelationshipType>('referred_by');
  const [connNote, setConnNote] = useState('');
  const [connBusy, setConnBusy] = useState(false);
  const [connCreating, setConnCreating] = useState(false);
  const [connNewForm, setConnNewForm] = useState<{
    firstName: string;
    lastName: string;
    role: ContactRole;
    company: string;
    phone: string;
    email: string;
  }>({
    firstName: '',
    lastName: '',
    role: 'real_estate_agent',
    company: '',
    phone: '',
    email: '',
  });

  // Merge, Split & Family Web modals
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [mergeSearch, setMergeSearch] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [mergeBusy, setMergeBusy] = useState(false);

  const [showSplitModal, setShowSplitModal] = useState(false);
  const [splitMemberId, setSplitMemberId] = useState('');
  const [splitPropIds, setSplitPropIds] = useState<string[]>([]);
  const [splitBusy, setSplitBusy] = useState(false);

  const [showFamilyModal, setShowFamilyModal] = useState(false);
  const [famAddSearch, setFamAddSearch] = useState('');
  const [famAddTargetId, setFamAddTargetId] = useState('');
  const [famAddRole, setFamAddRole] = useState('');
  const [famAddBusy, setFamAddBusy] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<(() => void) | null>(null);
  const [addingExtFamily, setAddingExtFamily] = useState(false);
  const [editingExtFamilyId, setEditingExtFamilyId] = useState<string | null>(null);
  const [promotingExtId, setPromotingExtId] = useState<string | null>(null);
  const [extFamilyForm, setExtFamilyForm] = useState<Omit<CrmExtendedFamilyMember, 'id'>>({
    name: '',
    relationship: 'Son',
    dob: '',
    phone: '',
    email: '',
    notes: '',
  });

  // Reset draft when switching contact id
  React.useEffect(() => {
    setDraft(initialContact);
    setDirty(false);
    const roles = initialContact.roles || [];
    setViewMode(!roles.includes('client') && roles.some((r) => r !== 'client') ? 'vendor' : 'client');
    setRevealedSsns({});
    setEditingSsnFor(null);
    setEditingLoanId(null);
    setSelectedPropertyFilter('all');
    setInsPickerPropId(null);
    setInsCreating(false);
    setConnCreating(false);
    setShowFamilyModal(false);
    setPendingLeaveAction(null);
    setAddingExtFamily(false);
    setEditingExtFamilyId(null);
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
  const allTags = useMemo(() => {
    const rest = [...new Set([...DEFAULT_TAGS, ...customTags])]
      .filter((t) => t !== 'WIP')
      .sort();
    return ['WIP', ...rest];
  }, [customTags]);

  const hasNonClientRole = useMemo(
    () => (draft.roles || []).some((r) => r !== 'client'),
    [draft.roles]
  );

  const entryMap = useMemo(() => {
    const m = new Map<string, CrmIndexEntry>();
    for (const e of allEntries) m.set(e.id, e);
    return m;
  }, [allEntries]);

  // Unique existing family group names for autocomplete + sibling households in same family
  const existingFamilyGroups = useMemo(() => {
    const set = new Set<string>();
    for (const e of allEntries) {
      if (e.familyGroup?.trim()) set.add(e.familyGroup.trim());
    }
    if (draft.familyGroup?.trim()) set.add(draft.familyGroup.trim());
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [allEntries, draft.familyGroup]);

  const sameFamilyEntries = useMemo(() => {
    const norm = (draft.familyGroup || '').trim().toLowerCase();
    if (!norm) return [];
    return allEntries.filter(
      (e) => e.id !== draft.id && (e.familyGroup || '').trim().toLowerCase() === norm
    );
  }, [allEntries, draft.id, draft.familyGroup]);

  const famAddCandidates = useMemo(() => {
    const norm = (draft.familyGroup || '').trim().toLowerCase();
    const q = famAddSearch.trim().toLowerCase();
    return allEntries
      .filter((e) => {
        if (e.id === draft.id) return false;
        if (norm && (e.familyGroup || '').trim().toLowerCase() === norm) return false;
        if (!q) return true;
        const hay = `${e.displayName} ${e.memberNames.join(' ')} ${e.emails.join(' ')} ${e.addresses.join(' ')}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 20);
  }, [allEntries, draft.id, draft.familyGroup, famAddSearch]);

  const handleAddExistingToFamilyGroup = async () => {
    const fg = (draft.familyGroup || '').trim();
    if (!fg || !famAddTargetId) return;
    setFamAddBusy(true);
    setError('');
    try {
      if (dirty) {
        const idx = await saveContact(draft, userEmail);
        onSaved(draft, idx);
        setDirty(false);
      }
      const updatedTargetIdx = await assignContactToFamilyGroup(
        famAddTargetId,
        fg,
        famAddRole,
        userEmail
      );
      setFamAddTargetId('');
      setFamAddSearch('');
      setFamAddRole('');
      setFeedback(`Added "${updatedTargetIdx.displayName}" to "${fg}".`);
      onDirectoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add client to family group.');
    } finally {
      setFamAddBusy(false);
    }
  };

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

  const applyPendingLoanEdit = (base: CrmContact): CrmContact => {
    if (!editingLoanId) return base;
    const chosenProp = (base.properties || []).find((p) => p.id === editLoanForm.propertyId);
    const resolvedStatus: CrmTransaction['status'] = editLoanForm.status || 'funded';
    const isActiveCapable = resolvedStatus === 'funded' || resolvedStatus === 'outside_lender';
    const resolvedAmount = editLoanForm.loanAmount ?? null;
    const resolvedAv = editLoanForm.appraisedValue ?? null;
    const computedLtv =
      editLoanForm.ltv !== undefined && editLoanForm.ltv !== null
        ? editLoanForm.ltv
        : resolvedAmount && resolvedAv
        ? Math.round((resolvedAmount / resolvedAv) * 10000) / 100
        : null;

    const nextTxs = (base.transactions || []).map((tx) => {
      if (tx.id !== editingLoanId) return tx;
      return {
        ...tx,
        status: resolvedStatus,
        fundDate: isActiveCapable ? editLoanForm.fundDate || '' : '',
        applicationDate: editLoanForm.applicationDate || '',
        loanAmount: resolvedAmount,
        rate: editLoanForm.rate ?? null,
        piPayment: editLoanForm.piPayment ?? null,
        program: editLoanForm.program || '',
        loanCategory: (editLoanForm.loanCategory as LoanCategory) || tx.loanCategory || 'Fixed',
        lender: editLoanForm.lender || '',
        agent:
          (editLoanForm.agent || '').trim() ||
          (resolvedStatus === 'outside_lender'
            ? 'Outside Lender'
            : tx.agent || base.primaryAgent || 'Rakesh Jain'),
        propertyId: editLoanForm.propertyId ?? tx.propertyId,
        propertyAddress:
          chosenProp
            ? [chosenProp.street, chosenProp.city, chosenProp.state, chosenProp.zip]
                .filter(Boolean)
                .join(', ')
            : editLoanForm.propertyAddress ?? tx.propertyAddress,
        appraisedValue: resolvedAv,
        ltv: computedLtv,
        impounds: Boolean(editLoanForm.impounds),
        isActiveLoan: isActiveCapable ? Boolean(editLoanForm.isActiveLoan) : false,
        notes: editLoanForm.notes || '',
      };
    });

    nextTxs.sort((a, b) => {
      const da = a.fundDate || a.applicationDate || '0000-00-00';
      const db = b.fundDate || b.applicationDate || '0000-00-00';
      return db.localeCompare(da);
    });

    const hasFunded = nextTxs.some((t) => t.status === 'funded');
    let nextTags = [...(base.tags || [])];
    if (hasFunded) {
      nextTags = nextTags.filter((t) => t !== 'Unfunded Only');
      if (!nextTags.includes('Past Client')) nextTags.push('Past Client');
    }
    const nextAgents =
      resolvedStatus === 'outside_lender'
        ? base.agents || []
        : [...new Set([...(base.agents || []), editLoanForm.agent || ''].filter(Boolean))];

    return {
      ...base,
      transactions: nextTxs,
      tags: nextTags,
      agents: nextAgents,
    };
  };

  // Real-time live sync for the open contact record (Firestore onSnapshot).
  // Auto-applies remote edits when viewing cleanly; shows a safe conflict banner
  // if you have unsaved edits so nothing you're typing is ever overwritten.
  const dirtyRef = useRef(dirty);
  const savingRef = useRef(saving);
  const editingLoanIdRef = useRef(editingLoanId);
  const draftUpdatedAtRef = useRef(draft.updatedAt || '');
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  useEffect(() => {
    savingRef.current = saving;
  }, [saving]);
  useEffect(() => {
    editingLoanIdRef.current = editingLoanId;
  }, [editingLoanId]);
  useEffect(() => {
    draftUpdatedAtRef.current = draft.updatedAt || '';
  }, [draft.updatedAt]);

  useEffect(() => {
    if (!draft.id) return;
    setRemoteConflict(null);
    let sawFirst = false;

    const unsub = subscribeContact(draft.id, (remote) => {
      if (!remote) return;
      if (!sawFirst) {
        sawFirst = true;
        // On initial attach, only sync if the server already has a newer version than initialContact
        if (
          remote.updatedAt &&
          draftUpdatedAtRef.current &&
          remote.updatedAt <= draftUpdatedAtRef.current
        ) {
          return;
        }
      }
      if (savingRef.current) return;
      if (remote.updatedAt && remote.updatedAt === draftUpdatedAtRef.current) return;

      const isSelfEcho =
        Boolean(remote.updatedBy) &&
        remote.updatedBy.toLowerCase() === (userEmail || '').toLowerCase() &&
        !dirtyRef.current;

      if (!dirtyRef.current && !editingLoanIdRef.current) {
        draftUpdatedAtRef.current = remote.updatedAt || '';
        setDraft(remote);
        setRemoteConflict(null);
        if (!isSelfEcho && remote.updatedBy) {
          setFeedback(`Live update from ${remote.updatedBy} synced just now.`);
        }
      } else {
        setRemoteConflict(remote);
      }
    });

    return () => unsub();
  }, [draft.id, userEmail]);

  const persistContact = async (
    toSave: CrmContact,
    customFeedback?: string,
    closeLoanEdit = false
  ): Promise<boolean> => {
    setSaving(true);
    savingRef.current = true;
    setError('');
    setFeedback('');
    try {
      const idx = await saveContact(toSave, userEmail);
      const savedCopy: CrmContact = {
        ...toSave,
        updatedAt: idx.updatedAt,
        updatedBy: userEmail,
      };
      // Option A Auto-Sync: push updated Income, Assets & Liabilities to any linked HomeSearch workspace
      const syncedCount = await syncCrmContactFinancialsToHomeSearch(savedCopy).catch(() => 0);
      draftUpdatedAtRef.current = idx.updatedAt;
      setDraft(savedCopy);
      setDirty(false);
      setRemoteConflict(null);
      if (closeLoanEdit) {
        setEditingLoanId(null);
        setEditLoanForm({});
      }
      setFeedback(
        customFeedback ||
          (syncedCount > 0
            ? 'Saved changes & synced financials to HomeSearch.'
            : 'Saved changes.')
      );
      onSaved(savedCopy, idx);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save contact.');
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleSave = async (): Promise<boolean> => {
    const hadOpenLoanEdit = Boolean(editingLoanId);
    const toSave = applyPendingLoanEdit(draft);
    return persistContact(toSave, undefined, hadOpenLoanEdit);
  };

  const requestLeave = useCallback(
    (action: () => void) => {
      if (!dirty) {
        action();
        return;
      }
      setPendingLeaveAction(() => action);
    },
    [dirty]
  );

  // Also intercept clicks on the outer top-left "← Contact Database & Client Vault" link
  const lastBackTickRef = useRef(backRequestTick);
  useEffect(() => {
    if (backRequestTick !== lastBackTickRef.current) {
      lastBackTickRef.current = backRequestTick;
      requestLeave(onBack);
    }
  }, [backRequestTick, onBack, requestLeave]);

  // Report current screen context to the Level 3 CRM Help Co-Pilot
  useEffect(() => {
    onScreenContextChange?.(viewMode === 'vendor' ? 'vendor' : tab);
  }, [viewMode, tab, onScreenContextChange]);

  // Execute safe navigation commands from the Level 3 CRM Help Co-Pilot
  const lastHelpSeqRef = useRef(0);
  useEffect(() => {
    if (!helpCommand || helpCommand.seq === lastHelpSeqRef.current) return;
    lastHelpSeqRef.current = helpCommand.seq;
    if (helpCommand.type === 'viewMode') {
      setViewMode(helpCommand.value === 'vendor' ? 'vendor' : 'client');
    } else if (helpCommand.type === 'tab') {
      setViewMode('client');
      setTab(helpCommand.value as DetailTab);
    }
  }, [helpCommand]);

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

  const revealAllHouseholdSsns = useCallback(async (activeVault: UnlockedVault) => {
    const membersWithSsn = (draft.members || []).filter((m) => Boolean(m.ssnVault));
    if (membersWithSsn.length === 0) return;
    try {
      const entries = await Promise.all(
        membersWithSsn.map(async (m) => {
          const digits = await decryptSsn(m.ssnVault!, activeVault);
          return [m.id, { digits, showFull: true }] as const;
        })
      );
      setRevealedSsns((prev) => {
        const next = { ...prev };
        for (const [id, val] of entries) next[id] = val;
        return next;
      });
      const names = membersWithSsn
        .map((m) => `${m.firstName} ${m.lastName}`.trim() || 'Member')
        .join(', ');
      await logAuditEvent(
        'ssn_reveal',
        draft.id,
        `Decoded SSNs for ${names}`,
        userEmail
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not decrypt SSNs. Verify key file matches.');
    }
  }, [draft.id, draft.members, userEmail]);

  // If the user clicked Reveal while locked (or unlocked the vault while viewing a household),
  // automatically reveal all borrowers' SSNs once the vault is unlocked — one unlock reveals all!
  useEffect(() => {
    if (vault && pendingRevealAll) {
      setPendingRevealAll(false);
      revealAllHouseholdSsns(vault);
    }
    if (!vault) {
      setRevealedSsns({});
    }
  }, [vault, pendingRevealAll, revealAllHouseholdSsns]);

  const handleRevealAllSsns = async () => {
    if (!vault) {
      setPendingRevealAll(true);
      onOpenVault();
      return;
    }
    await revealAllHouseholdSsns(vault);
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
      setRevealedSsns((prev) => ({ ...prev, [memberId]: { digits, showFull: true } }));
      setEditingSsnFor(null);
      setSsnInput('');
      setFeedback('SSN encrypted. Click "Save Changes *" to persist.');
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
    const resolvedStatus: CrmTransaction['status'] = loanForm.status || 'funded';
    const isActiveCapable = resolvedStatus === 'funded' || resolvedStatus === 'outside_lender';
    const defaultAgent =
      resolvedStatus === 'outside_lender'
        ? 'Outside Lender'
        : draft.primaryAgent || 'Rakesh Jain';
    const newTx: CrmTransaction = {
      id: makeId('tx'),
      sourceFilename:
        loanForm.sourceFilename ||
        (resolvedStatus === 'outside_lender' ? 'Outside Lender' : 'Manual Entry'),
      status: resolvedStatus,
      agent: (loanForm.agent || '').trim() || defaultAgent,
      agentRaw: (loanForm.agent || '').trim() || defaultAgent,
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
      fundDate: isActiveCapable ? loanForm.fundDate || '' : '',
      applicationDate: loanForm.applicationDate || '',
      impounds: Boolean(loanForm.impounds),
      borrowerNames: draft.displayName,
      isActiveLoan: isActiveCapable ? Boolean(loanForm.isActiveLoan) : false,
      notes: loanForm.notes || '',
    };
    updateDraft((prev) => {
      const nextTxs = [newTx, ...(prev.transactions || [])];
      const hasFunded = nextTxs.some((t) => t.status === 'funded');
      let nextTags = [...(prev.tags || [])];
      if (hasFunded) {
        nextTags = nextTags.filter((t) => t !== 'Unfunded Only');
        if (!nextTags.includes('Past Client')) nextTags.push('Past Client');
      }
      const nextAgents =
        resolvedStatus === 'outside_lender'
          ? prev.agents || []
          : [...new Set([...(prev.agents || []), newTx.agent].filter(Boolean))];
      return {
        ...prev,
        transactions: nextTxs,
        tags: nextTags,
        agents: nextAgents,
      };
    });
    setAddingLoan(false);
    setLoanForm({
      status: 'funded',
      agent: draft.primaryAgent || 'Rakesh Jain',
      loanCategory: 'Fixed',
      isActiveLoan: true,
      impounds: false,
    });
  };

  const startEditLoan = (tx: CrmTransaction, presetFunded = false) => {
    setEditingLoanId(tx.id);
    setLoanNoteDate(new Date().toISOString().slice(0, 10));
    setLoanNoteText('');
    setLoanNoteFiles([]);
    setEditLoanForm({
      ...tx,
      ...(presetFunded
        ? {
            status: 'funded',
            isActiveLoan: true,
          }
        : {}),
    });
  };

  const handleAddPropertyNote = async (prop: CrmProperty) => {
    const clean = propNoteText.trim();
    if (!clean && propNoteFiles.length === 0) {
      setError('Enter a note or attach a file for this property.');
      return;
    }
    setPropNoteBusy(true);
    setError('');
    try {
      const noteId = makeId('note');
      const uploaded: CrmNoteAttachment[] = [];
      for (const file of propNoteFiles) {
        const att = await uploadNoteAttachment(draft.id, noteId, file, userEmail);
        uploaded.push(att);
      }
      const nowIso = new Date().toISOString();
      const newNote: CrmNote = {
        id: noteId,
        text: clean,
        noteDate: propNoteDate || nowIso.slice(0, 10),
        propertyId: prop.id,
        propertyLabel: formatPropertyShortLabel(prop),
        attachments: uploaded,
        authorEmail: userEmail,
        authorName: userName || userEmail,
        createdAt: nowIso,
      };
      const nextNotes = sortNotesNewestFirst([newNote, ...(draft.notes || [])]);
      await handlePersistNotes(
        nextNotes,
        uploaded.length > 0
          ? `Property note saved with ${uploaded.length} attachment${uploaded.length === 1 ? '' : 's'} (also in Notes & Activity).`
          : 'Property note saved (also appears in Notes & Activity).'
      );
      setPropNoteText('');
      setPropNoteFiles([]);
      setPropNoteDate(new Date().toISOString().slice(0, 10));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save property note.');
    } finally {
      setPropNoteBusy(false);
    }
  };

  const handleDeletePropertyNote = async (note: CrmNote) => {
    if (!window.confirm('Delete this property note?')) return;
    setPropNoteBusy(true);
    try {
      const nextNotes = (draft.notes || []).filter((n) => n.id !== note.id);
      await handlePersistNotes(nextNotes, 'Property note deleted.');
      for (const att of note.attachments || []) {
        deleteNoteAttachment(att.storagePath).catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete property note.');
    } finally {
      setPropNoteBusy(false);
    }
  };

  const handleJumpToProperty = (propId: string) => {
    setTab('properties');
    setSelectedPropertyFilter('all');
    setEditingPropId(propId);
    setPropNoteDate(new Date().toISOString().slice(0, 10));
    setPropNoteText('');
    setPropNoteFiles([]);
  };

  const handleAddLoanNote = async (tx: CrmTransaction) => {
    const clean = loanNoteText.trim();
    if (!clean && loanNoteFiles.length === 0) {
      setError('Enter a note or attach a file for this loan.');
      return;
    }
    setLoanNoteBusy(true);
    setError('');
    try {
      const noteId = makeId('note');
      const uploaded: CrmNoteAttachment[] = [];
      for (const file of loanNoteFiles) {
        const att = await uploadNoteAttachment(draft.id, noteId, file, userEmail);
        uploaded.push(att);
      }
      const nowIso = new Date().toISOString();
      const newNote: CrmNote = {
        id: noteId,
        text: clean,
        noteDate: loanNoteDate || nowIso.slice(0, 10),
        transactionId: tx.id,
        transactionLabel: formatTransactionShortLabel(tx),
        attachments: uploaded,
        authorEmail: userEmail,
        authorName: userName || userEmail,
        createdAt: nowIso,
      };
      const nextNotes = sortNotesNewestFirst([newNote, ...(draft.notes || [])]);
      await handlePersistNotes(
        nextNotes,
        uploaded.length > 0
          ? `Loan note saved with ${uploaded.length} attachment${uploaded.length === 1 ? '' : 's'} (also in Notes & Activity Log).`
          : 'Loan note saved (also appears in Notes & Activity Log).'
      );
      setLoanNoteText('');
      setLoanNoteFiles([]);
      setLoanNoteDate(new Date().toISOString().slice(0, 10));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save loan note.');
    } finally {
      setLoanNoteBusy(false);
    }
  };

  const handleDeleteLoanNote = async (note: CrmNote) => {
    if (!window.confirm('Delete this loan note?')) return;
    setLoanNoteBusy(true);
    try {
      const nextNotes = (draft.notes || []).filter((n) => n.id !== note.id);
      await handlePersistNotes(nextNotes, 'Loan note deleted.');
      for (const att of note.attachments || []) {
        deleteNoteAttachment(att.storagePath).catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete loan note.');
    } finally {
      setLoanNoteBusy(false);
    }
  };

  const handleJumpToTransaction = (txId: string) => {
    const target = (draft.transactions || []).find((t) => t.id === txId);
    setTab('loans');
    setSelectedPropertyFilter('all');
    if (target) {
      if (target.status === 'unfunded_cancelled') setShowUnfunded(true);
      startEditLoan(target, false);
    }
  };

  const handleSaveLoanEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLoanId) return;
    const nextContact = applyPendingLoanEdit(draft);
    await persistContact(nextContact, 'Loan changes saved.', true);
  };

  const handleDeleteLoan = async (txId: string) => {
    if (!window.confirm('Delete this loan from history?')) return;
    const nextContact: CrmContact = {
      ...draft,
      transactions: (draft.transactions || []).filter((x) => x.id !== txId),
    };
    await persistContact(nextContact, 'Loan deleted.', editingLoanId === txId);
  };

  // Insurance Agent Contact Picker candidates (prioritize contacts with insurance_agent role)
  const insAgentCandidates = useMemo(() => {
    const q = insSearch.trim().toLowerCase();
    const list = allEntries.filter((e) => {
      if (e.id === draft.id) return false;
      if (!q) return true;
      const hay = `${e.displayName} ${e.company} ${e.memberNames.join(' ')} ${e.emails.join(' ')} ${e.phones.join(' ')} ${e.roles.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
    list.sort((a, b) => {
      const aIns = a.roles.includes('insurance_agent') ? 0 : a.roles.some((r) => r !== 'client') ? 1 : 2;
      const bIns = b.roles.includes('insurance_agent') ? 0 : b.roles.some((r) => r !== 'client') ? 1 : 2;
      if (aIns !== bIns) return aIns - bIns;
      return a.displayName.localeCompare(b.displayName);
    });
    return list.slice(0, 20);
  }, [allEntries, insSearch, draft.id]);

  const openInsPickerForProperty = (prop: CrmProperty, startCreating = false) => {
    setInsPickerPropId(prop.id);
    setInsSearch('');
    setInsCreating(startCreating);
    if (startCreating) {
      const existingName = (prop.insurance?.agentName || '').trim();
      const parts = existingName.split(/\s+/).filter(Boolean);
      setInsNewForm({
        firstName: parts[0] || '',
        lastName: parts.slice(1).join(' '),
        company: prop.insurance?.carrier || '',
        phone: '',
        email: '',
      });
    }
  };

  const handleLinkExistingInsuranceAgent = async (propId: string, target: CrmIndexEntry) => {
    setInsBusy(true);
    setError('');
    try {
      const updatedDraft: CrmContact = {
        ...draft,
        properties: draft.properties.map((p) =>
          p.id === propId
            ? {
                ...p,
                insurance: {
                  ...p.insurance,
                  agentContactId: target.id,
                  agentName: target.displayName,
                },
              }
            : p
        ),
      };
      const savedIdx = await saveContact(updatedDraft, userEmail);
      onSaved(updatedDraft, savedIdx);

      // Ensure reciprocal insurance_agent connection exists on both profiles
      const alreadyLinked = (updatedDraft.connections || []).some(
        (c) => c.targetContactId === target.id && c.relationshipType === 'insurance_agent'
      );
      if (!alreadyLinked) {
        const { source } = await addReciprocalConnection(
          updatedDraft.id,
          target.id,
          'insurance_agent',
          'Homeowners Insurance Agent',
          userEmail
        );
        setDraft(source);
      } else {
        setDraft(updatedDraft);
      }
      setDirty(false);
      setInsPickerPropId(null);
      setInsCreating(false);
      setInsSearch('');
      setFeedback(`Linked insurance agent "${target.displayName}" to this property and Connections.`);
      onDirectoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to link insurance agent.');
    } finally {
      setInsBusy(false);
    }
  };

  const handleCreateAndLinkInsuranceAgent = async (propId: string) => {
    const first = insNewForm.firstName.trim();
    const last = insNewForm.lastName.trim();
    const company = insNewForm.company.trim();
    const fullName = [first, last].filter(Boolean).join(' ') || company;
    if (!fullName) {
      setError('Enter at least a name or agency/company for the new Insurance Agent.');
      return;
    }

    setInsBusy(true);
    setError('');
    try {
      // 1. Create the new Insurance Agent vendor contact in Firestore
      const vendor = createEmptyContact(draft.primaryAgent || 'Rakesh Jain', userEmail);
      vendor.roles = ['insurance_agent'];
      vendor.displayName = fullName;
      vendor.vendorProfile = {
        ...vendor.vendorProfile,
        company,
        specialty: 'Homeowners Insurance Agent',
      };
      vendor.members = [
        {
          ...createEmptyPerson('primary'),
          firstName: first || fullName,
          lastName: last,
          phones: insNewForm.phone.trim() ? [insNewForm.phone.trim()] : [],
          emails: insNewForm.email.trim() ? [insNewForm.email.trim()] : [],
        },
      ];
      await saveContact(vendor, userEmail);

      // 2. Link on this client's property & save
      const updatedDraft: CrmContact = {
        ...draft,
        properties: draft.properties.map((p) =>
          p.id === propId
            ? {
                ...p,
                insurance: {
                  ...p.insurance,
                  agentContactId: vendor.id,
                  agentName: vendor.displayName,
                },
              }
            : p
        ),
      };
      const savedIdx = await saveContact(updatedDraft, userEmail);
      onSaved(updatedDraft, savedIdx);

      // 3. Create reciprocal connection so the agent's Vendor Screen lists this client
      const { source } = await addReciprocalConnection(
        updatedDraft.id,
        vendor.id,
        'insurance_agent',
        'Homeowners Insurance Agent',
        userEmail
      );
      setDraft(source);
      setDirty(false);
      setInsPickerPropId(null);
      setInsCreating(false);
      setInsNewForm({ firstName: '', lastName: '', company: '', phone: '', email: '' });
      setFeedback(`Created & linked Insurance Agent "${vendor.displayName}".`);
      onDirectoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create insurance agent contact.');
    } finally {
      setInsBusy(false);
    }
  };

  const handleUnlinkInsuranceAgent = (propId: string) => {
    updateProperty(propId, {
      insurance: {
        ...(draft.properties.find((p) => p.id === propId)?.insurance || {
          carrier: '',
          agentName: '',
          agentContactId: '',
          policyNumber: '',
          annualPremium: null,
          renewalDate: '',
          impounded: false,
          fairPlan: false,
          umbrellaNotes: '',
          notes: '',
        }),
        agentContactId: '',
        agentName: '',
      },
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

  const inferRoleForNewConnection = (
    rel: ConnectionRelationshipType,
    note: string
  ): ContactRole => {
    if (rel === 'real_estate_agent') return 'real_estate_agent';
    if (rel === 'cpa_tax_preparer') return 'cpa_tax_preparer';
    if (rel === 'insurance_agent') return 'insurance_agent';
    if (rel === 'estate_attorney') return 'estate_attorney';
    if (rel === 'financial_advisor') return 'financial_advisor';
    if (rel === 'title_escrow') return 'title_escrow';
    const n = note.toLowerCase();
    if (n.includes('realtor') || n.includes('real estate') || n.includes('broker')) return 'real_estate_agent';
    if (n.includes('cpa') || n.includes('tax')) return 'cpa_tax_preparer';
    if (n.includes('insurance')) return 'insurance_agent';
    if (n.includes('attorney') || n.includes('lawyer') || n.includes('trust')) return 'estate_attorney';
    if (n.includes('financial') || n.includes('advisor') || n.includes('wealth')) return 'financial_advisor';
    if (n.includes('escrow') || n.includes('title')) return 'title_escrow';
    if (n.includes('solar') || n.includes('contractor')) return 'contractor_solar';
    return 'client';
  };

  const openCreateConnectionForm = () => {
    const parts = connSearch.trim().split(/\s+/).filter(Boolean);
    setConnNewForm({
      firstName: parts[0] || '',
      lastName: parts.slice(1).join(' '),
      role: inferRoleForNewConnection(connType, connNote),
      company: '',
      phone: '',
      email: '',
    });
    setConnCreating(true);
  };

  const handleCreateAndLinkConnection = async () => {
    const first = connNewForm.firstName.trim();
    const last = connNewForm.lastName.trim();
    const company = connNewForm.company.trim();
    const fullName = [first, last].filter(Boolean).join(' ') || company;
    if (!fullName) {
      setError('Enter at least a name or company for the new contact.');
      return;
    }

    if (dirty) {
      await handleSave();
    }
    setConnBusy(true);
    setError('');
    try {
      const created = createEmptyContact(draft.primaryAgent || 'Rakesh Jain', userEmail);
      created.roles = [connNewForm.role];
      created.displayName = fullName;
      created.vendorProfile = {
        ...created.vendorProfile,
        company,
        specialty:
          CONTACT_ROLE_OPTIONS.find((r) => r.value === connNewForm.role)?.label || '',
      };
      created.members = [
        {
          ...createEmptyPerson('primary'),
          firstName: first || fullName,
          lastName: last,
          phones: connNewForm.phone.trim() ? [connNewForm.phone.trim()] : [],
          emails: connNewForm.email.trim() ? [connNewForm.email.trim()] : [],
        },
      ];
      await saveContact(created, userEmail);

      const { source } = await addReciprocalConnection(
        draft.id,
        created.id,
        connType,
        connNote,
        userEmail
      );
      setDraft(source);
      setConnTargetId('');
      setConnSearch('');
      setConnNote('');
      setConnCreating(false);
      setFeedback(`Created "${created.displayName}" and linked both profiles.`);
      onDirectoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create and link contact.');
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

  const handleSaveExtFamilyMember = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = extFamilyForm.name.trim();
    if (!cleanName) {
      setError('Enter a name for the family member.');
      return;
    }
    if (editingExtFamilyId) {
      updateDraft((prev) => ({
        ...prev,
        extendedFamily: (prev.extendedFamily || []).map((m) =>
          m.id === editingExtFamilyId ? { id: m.id, ...extFamilyForm, name: cleanName } : m
        ),
      }));
    } else {
      const nextMember: CrmExtendedFamilyMember = {
        id: makeId('efam'),
        ...extFamilyForm,
        name: cleanName,
      };
      updateDraft((prev) => ({
        ...prev,
        extendedFamily: [...(prev.extendedFamily || []), nextMember],
      }));
    }
    setAddingExtFamily(false);
    setEditingExtFamilyId(null);
    setExtFamilyForm({ name: '', relationship: 'Son', dob: '', phone: '', email: '', notes: '' });
  };

  const handlePromoteExtFamilyMember = async (ef: CrmExtendedFamilyMember) => {
    const ok = window.confirm(
      `Promote "${ef.name}" into their own standalone Client/Prospect record, add them to the same Family Group, and link them to "${draft.displayName}"?`
    );
    if (!ok) return;
    setPromotingExtId(ef.id);
    setError('');
    try {
      if (dirty) {
        const idx = await saveContact(draft, userEmail);
        onSaved(draft, idx);
      }
      const { updatedSource, newContact } = await promoteExtendedFamilyMember(
        draft,
        ef.id,
        userEmail
      );
      setDraft(updatedSource);
      setDirty(false);
      setFeedback(
        `Created standalone record for "${newContact.displayName}" in "${updatedSource.familyGroup}" and linked both profiles.`
      );
      onDirectoryRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to promote family member.');
    } finally {
      setPromotingExtId(null);
    }
  };

  const handlePersistNotes = async (nextNotes: CrmNote[], message: string) => {
    const updatedDraft: CrmContact = {
      ...draft,
      notes: nextNotes,
    };
    const idx = await saveContact(updatedDraft, userEmail);
    setDraft(updatedDraft);
    setDirty(false);
    setFeedback(message);
    onSaved(updatedDraft, idx);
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

  // Ordered properties: owned Primary first, then 2nd Home / Investment, Sold at bottom
  const orderedProperties = useMemo(() => {
    const occRank = (p: CrmProperty) => {
      const isOwned =
        p.ownershipStatus === 'owned' || p.ownershipStatus === 'never_financed_owned';
      if (isOwned && p.occupancy === 'primary') return 0;
      if (isOwned && p.occupancy === 'second_home') return 1;
      return 2;
    };
    const active = (draft.properties || [])
      .filter((p) => p.ownershipStatus !== 'sold')
      .sort((a, b) => occRank(a) - occRank(b));
    const sold = (draft.properties || []).filter((p) => p.ownershipStatus === 'sold');
    return [...active, ...sold];
  }, [draft.properties]);

  const txMatchesProperty = useCallback(
    (tx: CrmTransaction, propId: string) => {
      if (propId === 'all') return true;
      if (propId === '__unassigned__') return !tx.propertyId;
      if (tx.propertyId === propId) return true;
      const prop = (draft.properties || []).find((p) => p.id === propId);
      if (!prop || !prop.street || !tx.propertyAddress) return false;
      return tx.propertyAddress.toLowerCase().includes(prop.street.trim().toLowerCase());
    },
    [draft.properties]
  );

  const propertyFilterOptions = useMemo(() => {
    const txs = draft.transactions || [];
    const opts = orderedProperties.map((p) => {
      const label = [p.street, p.city].filter(Boolean).join(', ') || 'Unnamed Property';
      const count = txs.filter((t) => txMatchesProperty(t, p.id)).length;
      const soldSuffix = p.ownershipStatus === 'sold' ? ' [Sold]' : '';
      return { id: p.id, label: `${label}${soldSuffix}`, count };
    });
    const unassignedCount = txs.filter((t) => !t.propertyId).length;
    if (unassignedCount > 0) {
      opts.push({ id: '__unassigned__', label: 'Other / Unassigned Property', count: unassignedCount });
    }
    return opts;
  }, [orderedProperties, draft.transactions, txMatchesProperty]);

  const fundedLoans = (draft.transactions || []).filter((t) => t.status === 'funded');
  const outsideLoans = (draft.transactions || []).filter((t) => t.status === 'outside_lender');
  const unfundedLoans = (draft.transactions || []).filter((t) => t.status === 'unfunded_cancelled');

  const propertyFilteredLoans = useMemo(
    () => (draft.transactions || []).filter((t) => txMatchesProperty(t, selectedPropertyFilter)),
    [draft.transactions, selectedPropertyFilter, txMatchesProperty]
  );
  const filteredDisplayLoans = propertyFilteredLoans.filter(
    (t) => t.status === 'funded' || t.status === 'outside_lender'
  );
  const filteredUnfundedLoans = propertyFilteredLoans.filter(
    (t) => t.status === 'unfunded_cancelled'
  );
  const visibleLoans = showUnfunded ? propertyFilteredLoans : filteredDisplayLoans;

  return (
    <div>
      {/* Top Action Bar (compact) */}
      <div
        style={{
          ...crmStyles.card,
          padding: '0.85rem 1rem',
          marginBottom: '0.65rem',
          borderTop: '4px solid #060A2D',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.65rem' }}>
          <div style={{ flex: '1 1 360px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.45rem' }}>
              <button
                type="button"
                onClick={() => requestLeave(onBack)}
                style={{ ...crmStyles.btnSecondary, padding: '0.28rem 0.6rem', fontSize: '0.8rem' }}
              >
                ← Back to Directory
              </button>

              {/* Manual Screen Toggle: Client Screen vs. Vendor / Partner Screen */}
              <div
                style={{
                  display: 'inline-flex',
                  background: '#F1F5F9',
                  border: '1px solid #CBD5E1',
                  borderRadius: '999px',
                  padding: '0.14rem',
                }}
              >
                <button
                  type="button"
                  onClick={() => setViewMode('client')}
                  style={{
                    padding: '0.22rem 0.68rem',
                    borderRadius: '999px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    background: viewMode === 'client' ? '#060A2D' : 'transparent',
                    color: viewMode === 'client' ? '#FFFFFF' : '#475569',
                  }}
                >
                  Client Screen
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('vendor')}
                  style={{
                    padding: '0.22rem 0.68rem',
                    borderRadius: '999px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    background: viewMode === 'vendor' ? '#0369A1' : 'transparent',
                    color: viewMode === 'vendor' ? '#FFFFFF' : '#475569',
                  }}
                >
                  Vendor / Partner Screen
                </button>
              </div>

              {viewMode === 'client' && draft.id && (
                <a
                  href={`/admin/homebuyer-portal/?fromCrmContact=${encodeURIComponent(draft.id)}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '0.26rem 0.68rem',
                    borderRadius: '999px',
                    background: '#EFF6FF',
                    border: '1px solid #93C5FD',
                    color: '#0468E9',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    textDecoration: 'none',
                  }}
                  title="Open or create this client's HomeSearch property comparison workspace"
                >
                  🏡 HomeSearch Portal ↗
                </a>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <input
                style={{
                  ...crmStyles.input,
                  fontSize: '1.22rem',
                  fontWeight: 700,
                  color: '#060A2D',
                  width: '310px',
                  maxWidth: '100%',
                  padding: '0.3rem 0.55rem',
                }}
                value={draft.displayName}
                placeholder="Household / Contact Name"
                onChange={(e) => updateDraft((p) => ({ ...p, displayName: e.target.value }))}
              />

              {/* Inline Multi-Role Dropdown right beside Name */}
              <div
                ref={rolesMenuRef}
                style={{ position: 'relative', display: 'inline-block' }}
              >
                <button
                  type="button"
                  onClick={() => setRolesMenuOpen((prev) => !prev)}
                  aria-expanded={rolesMenuOpen}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    flexWrap: 'wrap',
                    padding: '0.28rem 0.55rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    background: '#FFFFFF',
                    color: '#0F172A',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <span style={{ color: '#64748B', fontWeight: 600 }}>Roles:</span>
                  <span style={{ display: 'inline-flex', gap: '0.25rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    {(draft.roles || []).map((roleVal) => {
                      const opt = CONTACT_ROLE_OPTIONS.find((o) => o.value === roleVal);
                      return (
                        <span
                          key={roleVal}
                          style={{
                            padding: '0.1rem 0.45rem',
                            borderRadius: '999px',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            background: opt?.color || '#060A2D',
                            color: '#FFFFFF',
                          }}
                        >
                          {opt?.label || roleVal}
                        </span>
                      );
                    })}
                  </span>
                  <span style={{ color: '#64748B', fontSize: '0.72rem' }}>
                    {rolesMenuOpen ? '▲' : '▾'}
                  </span>
                </button>

                {rolesMenuOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 4px)',
                      left: 0,
                      zIndex: 50,
                      minWidth: '240px',
                      background: '#FFFFFF',
                      border: '1px solid #CBD5E1',
                      borderRadius: '10px',
                      boxShadow: '0 10px 25px rgba(15, 23, 42, 0.14)',
                      padding: '0.45rem',
                    }}
                  >
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748B', padding: '0.2rem 0.45rem 0.35rem', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      Select one or more roles
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                      {CONTACT_ROLE_OPTIONS.map((ro) => {
                        const active = (draft.roles || []).includes(ro.value);
                        return (
                          <label
                            key={ro.value}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.5rem',
                              padding: '0.3rem 0.45rem',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '0.82rem',
                              fontWeight: active ? 600 : 500,
                              background: active ? '#F8FAFC' : 'transparent',
                              color: '#0F172A',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() => toggleRole(ro.value)}
                            />
                            <span
                              style={{
                                width: '8px',
                                height: '8px',
                                borderRadius: '50%',
                                background: ro.color,
                                flexShrink: 0,
                              }}
                            />
                            <span>{ro.label}</span>
                          </label>
                        );
                      })}
                    </div>
                    <div style={{ borderTop: '1px solid #E2E8F0', marginTop: '0.35rem', paddingTop: '0.3rem', textAlign: 'right' }}>
                      <button
                        type="button"
                        style={{ ...crmStyles.btnPrimary, padding: '0.22rem 0.6rem', fontSize: '0.75rem' }}
                        onClick={() => setRolesMenuOpen(false)}
                      >
                        Done
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {draft.status === 'archived' && (
                <span style={{ ...crmStyles.badge, background: '#FEE2E2', color: '#991B1B' }}>
                  Archived
                </span>
              )}
              {draft.trust?.hasTrust && (
                <span
                  title={draft.trust.vesting || draft.trust.trustName || 'Held in Trust'}
                  style={{ ...crmStyles.badge, background: '#FEF3C7', color: '#92400E' }}
                >
                  Trust
                </span>
              )}
              {draft.familyGroup?.trim() && (
                <button
                  type="button"
                  onClick={() => setShowFamilyModal(true)}
                  title="View all client records and non-client family members in this Family Web"
                  style={{
                    ...crmStyles.badge,
                    background: '#E0F2FE',
                    color: '#0369A1',
                    border: '1px solid #7DD3FC',
                    cursor: 'pointer',
                  }}
                >
                  👨‍👩‍👧‍👦 {draft.familyGroup.trim()} →
                </button>
              )}
              {(draft.reviewFlags || []).map((rf) => (
                <span key={rf} style={{ ...crmStyles.badge, background: '#FFEDD5', color: '#9A3412' }}>
                  Review: {rf}
                </span>
              ))}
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

        {/* Tags strip (compact) */}
        <div style={{ marginTop: '0.55rem', paddingTop: '0.5rem', borderTop: '1px solid #F1F5F9', display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#64748B' }}>Tags:</span>
          {allTags.map((t) => {
            const on = (draft.tags || []).includes(t);
            const isWip = t === 'WIP';
            return (
              <button
                key={t}
                type="button"
                title={isWip ? 'Mark as Work in Progress (appears on default WIP view)' : undefined}
                onClick={() => toggleTag(t)}
                style={{
                  padding: '0.18rem 0.55rem',
                  borderRadius: '999px',
                  fontSize: '0.74rem',
                  fontWeight: isWip ? 700 : 600,
                  cursor: 'pointer',
                  border: isWip
                    ? on
                      ? '1px solid #B45309'
                      : '1px solid #F59E0B'
                    : on
                    ? '1px solid #060A2D'
                    : '1px solid #E2E8F0',
                  background: isWip
                    ? on
                      ? '#FEF3C7'
                      : '#FFFBEB'
                    : on
                    ? '#EEF2FF'
                    : '#FFFFFF',
                  color: isWip
                    ? on
                      ? '#92400E'
                      : '#B45309'
                    : on
                    ? '#1E3A8A'
                    : '#64748B',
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

        {remoteConflict && (
          <div
            style={{
              marginTop: '0.75rem',
              padding: '0.6rem 0.85rem',
              background: '#FFFBEB',
              border: '1px solid #F59E0B',
              borderRadius: '8px',
              color: '#92400E',
              fontSize: '0.84rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.5rem',
            }}
          >
            <span>
              <strong>{remoteConflict.updatedBy || 'Another user'}</strong> just saved an update to
              this contact while you have unsaved edits.
            </span>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                style={{ ...crmStyles.btnPrimary, padding: '0.26rem 0.65rem', fontSize: '0.78rem' }}
                onClick={() => {
                  draftUpdatedAtRef.current = remoteConflict.updatedAt || '';
                  setDraft(remoteConflict);
                  setDirty(false);
                  setEditingLoanId(null);
                  setEditLoanForm({});
                  setRemoteConflict(null);
                  setFeedback(
                    `Loaded latest changes from ${remoteConflict.updatedBy || 'team member'}.`
                  );
                }}
              >
                Load Latest
              </button>
              <button
                type="button"
                style={{ ...crmStyles.btnSecondary, padding: '0.26rem 0.6rem', fontSize: '0.78rem' }}
                onClick={() => setRemoteConflict(null)}
              >
                Keep My Edits
              </button>
            </div>
          </div>
        )}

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

      {/* DEDICATED VENDOR / SERVICE PROVIDER SCREEN */}
      {viewMode === 'vendor' && (() => {
        const primaryPerson = draft.members[0] || createEmptyPerson('primary');
        const ensurePrimaryMember = (patch: Partial<CrmPerson>) => {
          updateDraft((prev) => {
            if (prev.members.length === 0) {
              return { ...prev, members: [{ ...createEmptyPerson('primary'), ...patch }] };
            }
            return {
              ...prev,
              members: prev.members.map((m, idx) => (idx === 0 ? { ...m, ...patch } : m)),
            };
          });
        };
        const isClientAlready = (draft.roles || []).includes('client');

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {!hasNonClientRole && (
              <div
                style={{
                  ...crmStyles.card,
                  background: '#EFF6FF',
                  border: '1px solid #BFDBFE',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  padding: '0.8rem 1rem',
                }}
              >
                <div style={{ fontSize: '0.86rem', color: '#1E3A8A' }}>
                  <strong>Vendor / Service Provider Screen:</strong> Select one or more partner roles above (e.g., Insurance Agent, Real Estate Agent, CPA) so this contact appears in your Vendor directory.
                </div>
              </div>
            )}

            {/* 1. Business / Service Provider Profile */}
            <div style={{ ...crmStyles.card, borderLeft: '4px solid #0369A1' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem' }}>
                <div>
                  <h3 style={{ margin: 0, color: '#0369A1' }}>Vendor / Service Provider Profile</h3>
                  <div style={{ fontSize: '0.8rem', color: '#64748B', marginTop: '0.15rem' }}>
                    Stored in the same unified contact database — toggle to Client Screen anytime if this partner becomes a borrower.
                  </div>
                </div>
                {!isClientAlready ? (
                  <button
                    type="button"
                    style={crmStyles.btnAccent}
                    onClick={() => {
                      updateDraft((p) => ({
                        ...p,
                        roles: p.roles.includes('client') ? p.roles : ['client', ...p.roles],
                      }));
                      setViewMode('client');
                    }}
                  >
                    + Also a Client? Switch to Client Screen
                  </button>
                ) : (
                  <button
                    type="button"
                    style={crmStyles.btnSecondary}
                    onClick={() => setViewMode('client')}
                  >
                    View Client Loans &amp; Properties →
                  </button>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label style={crmStyles.label}>Company / Agency / Brokerage</label>
                  <input
                    style={crmStyles.input}
                    placeholder="e.g. Farmers Insurance, Compass, Smith CPA"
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
                    placeholder="e.g. Homeowners & Umbrella Insurance, Listing Agent"
                    value={draft.vendorProfile?.specialty || ''}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        vendorProfile: { ...p.vendorProfile, specialty: e.target.value },
                      }))
                    }
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>License / Insurance / DRE / Bar #</label>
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
                    placeholder="https://…"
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

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem', marginTop: '0.75rem' }}>
                <div>
                  <label style={crmStyles.label}>Office Address</label>
                  <input
                    style={crmStyles.input}
                    placeholder="Street, City, State, Zip"
                    value={draft.vendorProfile?.officeAddress || ''}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        vendorProfile: { ...p.vendorProfile, officeAddress: e.target.value },
                      }))
                    }
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Service &amp; Coverage Notes</label>
                  <input
                    style={crmStyles.input}
                    placeholder="e.g. Writes high-fire-zone CA policies, fast binders, referral notes"
                    value={draft.vendorProfile?.notes || ''}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        vendorProfile: { ...p.vendorProfile, notes: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
            </div>

            {/* 2. Primary Contact Info (synced directly with members[0]) */}
            <div style={crmStyles.card}>
              <h3 style={{ margin: '0 0 0.75rem', color: '#060A2D' }}>Contact Information</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
                <div>
                  <label style={crmStyles.label}>First Name</label>
                  <input
                    style={crmStyles.input}
                    value={primaryPerson.firstName || ''}
                    onChange={(e) => ensurePrimaryMember({ firstName: e.target.value })}
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Last Name</label>
                  <input
                    style={crmStyles.input}
                    value={primaryPerson.lastName || ''}
                    onChange={(e) => ensurePrimaryMember({ lastName: e.target.value })}
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Phone Numbers (comma-separated)</label>
                  <CommaListInput
                    style={crmStyles.input}
                    placeholder="(858) 555-0199, (858) 555-0200"
                    values={primaryPerson.phones || []}
                    onChangeValues={(phones) => ensurePrimaryMember({ phones })}
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Email Addresses (comma-separated)</label>
                  <CommaListInput
                    style={crmStyles.input}
                    placeholder="agent@agency.com, assistant@agency.com"
                    values={primaryPerson.emails || []}
                    onChangeValues={(emails) => ensurePrimaryMember({ emails })}
                  />
                </div>
              </div>
            </div>

            {/* 3. Linked Clients & Referral Rollup */}
            <div style={crmStyles.card}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
                <div>
                  <h3 style={{ margin: 0, color: '#060A2D' }}>
                    Linked Clients &amp; Referrals ({(draft.connections || []).length})
                  </h3>
                  <div style={{ fontSize: '0.84rem', color: '#475569', marginTop: '0.2rem' }}>
                    Partner on <strong>{referralRollup.partnerClients}</strong> client{referralRollup.partnerClients === 1 ? '' : 's'} ({referralRollup.partnerFundedLoans} funded) · Referred <strong>{referralRollup.referredHouseholds}</strong> household{referralRollup.referredHouseholds === 1 ? '' : 's'} ({referralRollup.referredFundedLoans} funded)
                  </div>
                </div>
              </div>

              {(draft.connections || []).length === 0 ? (
                <div style={{ color: '#64748B', fontSize: '0.86rem', marginBottom: '0.85rem' }}>
                  No linked clients yet. Link this vendor from any client&apos;s property Insurance box, or add a connection below.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '1rem' }}>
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
                          padding: '0.6rem 0.8rem',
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
                              fontSize: '0.94rem',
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
                              ({target.fundedCount} funded loans)
                            </span>
                          )}
                          {conn.note && (
                            <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.15rem' }}>
                              {conn.note}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          style={{ ...crmStyles.btnDanger, padding: '0.22rem 0.55rem', fontSize: '0.76rem' }}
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

              {/* Quick Link Client form on Vendor Screen */}
              <form
                onSubmit={handleAddConnection}
                style={{
                  borderTop: '1px solid #E2E8F0',
                  paddingTop: '0.85rem',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '0.6rem',
                  alignItems: 'end',
                }}
              >
                <div>
                  <label style={crmStyles.label}>Link a Client / Contact</label>
                  <input
                    style={crmStyles.input}
                    placeholder="Search client name, email…"
                    value={connSearch}
                    onChange={(e) => setConnSearch(e.target.value)}
                  />
                  <select
                    style={{ ...crmStyles.select, width: '100%', marginTop: '0.35rem' }}
                    value={connTargetId}
                    onChange={(e) => setConnTargetId(e.target.value)}
                    required
                  >
                    <option value="">Select contact…</option>
                    {connCandidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.displayName} {c.company ? `(${c.company})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={crmStyles.label}>Relationship</label>
                  <select
                    style={{ ...crmStyles.select, width: '100%' }}
                    value={connType}
                    onChange={(e) => setConnType(e.target.value as ConnectionRelationshipType)}
                  >
                    {CONNECTION_TYPE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={crmStyles.label}>Note</label>
                  <input
                    style={crmStyles.input}
                    placeholder="Optional note"
                    value={connNote}
                    onChange={(e) => setConnNote(e.target.value)}
                  />
                </div>
                <div>
                  <button type="submit" style={crmStyles.btnPrimary} disabled={connBusy || !connTargetId}>
                    {connBusy ? 'Linking…' : '+ Link Contact'}
                  </button>
                </div>
              </form>
            </div>

            {/* 4. Back-Datable Notes & Attachments right on Vendor Screen */}
            <NotesLogSection
              contactId={draft.id}
              notes={draft.notes || []}
              userEmail={userEmail}
              userName={userName}
              isOwner={isOwner}
              title="Vendor Notes & Activity"
              placeholder="Add notes about turnaround times, referrals, carriers, meetings…"
              onPersistNotes={handlePersistNotes}
            />
          </div>
        );
      })()}

      {/* CLIENT SCREEN: Sub-navigation Tab Bar */}
      {viewMode === 'client' && (
      <>
      <div
        role="tablist"
        style={{
          display: 'flex',
          gap: '0.45rem',
          flexWrap: 'wrap',
          alignItems: 'center',
          background: '#060A2D',
          padding: '0.42rem 0.55rem',
          borderRadius: '10px',
          marginBottom: '0.7rem',
          boxShadow: '0 2px 6px rgba(6, 10, 45, 0.14)',
        }}
      >
        {(
          [
            ['people', `People (${draft.members.length})`],
            [
              'financials',
              `Financials (${(draft.financials?.assets?.length || 0) + (draft.financials?.liabilities?.length || 0)})`,
            ],
            ['connections', `Connections & Referrals (${draft.connections.length})`],
            ['properties', `Properties (${draft.properties.length})`],
            ['loans', `Loan History (${fundedLoans.length} funded${outsideLoans.length ? ` · ${outsideLoans.length} outside` : ''}${unfundedLoans.length ? ` · ${unfundedLoans.length} unfunded` : ''})`],
            ['notes', `Notes & Activity (${draft.notes.length})`],
          ] as [DetailTab, string][]
        ).map(([key, label]) => {
          const isActive = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={isActive}
              style={{
                padding: '0.36rem 0.88rem',
                borderRadius: '999px',
                fontSize: '0.84rem',
                fontWeight: 700,
                cursor: 'pointer',
                border: isActive
                  ? '2px solid #FFFFFF'
                  : '2px solid rgba(255, 255, 255, 0.78)',
                background: isActive ? '#FFFFFF' : '#1A245C',
                color: isActive ? '#060A2D' : '#FFFFFF',
                boxShadow: isActive ? '0 1px 4px rgba(0, 0, 0, 0.28)' : 'none',
                transition: 'background 120ms ease, border-color 120ms ease',
              }}
              onMouseEnter={(ev) => {
                if (!isActive) {
                  ev.currentTarget.style.background = '#26347D';
                  ev.currentTarget.style.borderColor = '#FFFFFF';
                }
              }}
              onMouseLeave={(ev) => {
                if (!isActive) {
                  ev.currentTarget.style.background = '#1A245C';
                  ev.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.78)';
                }
              }}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          );
        })}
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
                        ? `${member.firstName}${member.nickname?.trim() ? ` "${member.nickname.trim()}"` : ''} ${member.middleName} ${member.lastName}`.replace(/\s+/g, ' ').trim()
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      style={{
                        padding: '0.32rem 0.72rem',
                        borderRadius: '8px',
                        border: '1px solid #D97706',
                        background: '#FEF3C7',
                        color: '#78350F',
                        fontWeight: 700,
                        fontSize: '0.78rem',
                        cursor: 'pointer',
                      }}
                      onClick={() => setReviewLinkMemberId(member.id)}
                      title={`Generate a pre-filled post-closing review bot link for ${member.firstName || 'this borrower'}`}
                    >
                      ★ Review Link
                    </button>
                    {draft.members.length > 1 && (
                      <button
                        type="button"
                        style={{ ...crmStyles.btnDanger, padding: '0.28rem 0.6rem', fontSize: '0.78rem' }}
                        onClick={() => {
                          const memberLabel =
                            `${member.firstName} ${member.lastName}`.trim() || `Member ${mIdx + 1}`;
                          if (!window.confirm(`Remove "${memberLabel}" from this household? (Tip: use Split Member to move them to their own household.)`)) return;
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
                </div>

                {/* Core identity fields (width-fitted single row: First, Nickname, Middle, Last, DOB, click-to-edit SSN) */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'flex-end' }}>
                  <div style={{ flex: '1 1 125px', minWidth: '110px' }}>
                    <label style={crmStyles.label}>First Name</label>
                    <input
                      style={crmStyles.input}
                      value={member.firstName}
                      onChange={(e) => updateMember(member.id, { firstName: e.target.value })}
                    />
                  </div>
                  <div style={{ flex: '1 1 105px', minWidth: '90px' }}>
                    <label style={crmStyles.label}>Nickname</label>
                    <input
                      style={crmStyles.input}
                      placeholder="e.g. Tony"
                      value={member.nickname || ''}
                      onChange={(e) => updateMember(member.id, { nickname: e.target.value })}
                    />
                  </div>
                  <div style={{ flex: '0 1 90px', minWidth: '72px' }}>
                    <label style={crmStyles.label}>Middle Name</label>
                    <input
                      style={crmStyles.input}
                      value={member.middleName}
                      onChange={(e) => updateMember(member.id, { middleName: e.target.value })}
                    />
                  </div>
                  <div style={{ flex: '1 1 130px', minWidth: '110px' }}>
                    <label style={crmStyles.label}>Last Name</label>
                    <input
                      style={crmStyles.input}
                      value={member.lastName}
                      onChange={(e) => updateMember(member.id, { lastName: e.target.value })}
                    />
                  </div>
                  <div style={{ width: '142px' }}>
                    <label style={crmStyles.label}>Date of Birth</label>
                    <input
                      type="date"
                      style={{ ...crmStyles.input, padding: '0.45rem 0.5rem' }}
                      value={member.dob || ''}
                      onChange={(e) => updateMember(member.id, { dob: e.target.value })}
                    />
                  </div>
                  <div style={{ flex: '0 1 195px', minWidth: '165px' }}>
                    <label style={crmStyles.label}>SSN</label>
                    {editingSsnFor === member.id ? (
                      <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
                        <input
                          autoFocus
                          style={{ ...crmStyles.input, padding: '0.45rem 0.5rem', fontSize: '0.84rem' }}
                          placeholder="123-45-6789"
                          value={ssnInput}
                          onChange={(e) => setSsnInput(e.target.value)}
                        />
                        <button
                          type="button"
                          style={{ ...crmStyles.btnPrimary, padding: '0.42rem 0.55rem', fontSize: '0.76rem' }}
                          onClick={() => handleSaveMemberSsn(member.id)}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          style={{ ...crmStyles.btnSecondary, padding: '0.42rem 0.45rem', fontSize: '0.76rem' }}
                          onClick={() => {
                            setEditingSsnFor(null);
                            setSsnInput('');
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.35rem',
                          padding: '0.42rem 0.55rem',
                          border: '1px solid #CBD5E1',
                          borderRadius: '8px',
                          background: '#F8FAFC',
                          minHeight: '38px',
                          boxSizing: 'border-box',
                        }}
                      >
                        <button
                          type="button"
                          title={
                            member.ssnVault
                              ? 'Click SSN to edit'
                              : 'Click to add SSN'
                          }
                          onClick={() => {
                            if (!vault) {
                              onOpenVault();
                              return;
                            }
                            setEditingSsnFor(member.id);
                            setSsnInput(rev ? formatSsn(rev.digits) : '');
                          }}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            fontFamily: 'monospace',
                            fontSize: '0.86rem',
                            fontWeight: rev ? 700 : 500,
                            color: member.ssnVault ? (rev ? '#060A2D' : '#64748B') : '#94A3B8',
                            whiteSpace: 'nowrap',
                            textAlign: 'left',
                          }}
                        >
                          {member.ssnVault
                            ? rev
                              ? formatSsn(rev.digits)
                              : '•••-••-••••'
                            : 'Click to add'}
                        </button>
                        <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                          {member.ssnVault && !rev && (
                            <button
                              type="button"
                              title={
                                vault
                                  ? 'Reveal SSNs for all borrowers in this household'
                                  : 'Unlock SSN Vault once to reveal all borrowers'
                              }
                              style={{ ...crmStyles.btnSecondary, padding: '0.18rem 0.45rem', fontSize: '0.73rem' }}
                              onClick={handleRevealAllSsns}
                            >
                              Reveal
                            </button>
                          )}
                          {rev && (
                            <>
                              <button
                                type="button"
                                style={{ ...crmStyles.btnSecondary, padding: '0.18rem 0.4rem', fontSize: '0.72rem' }}
                                onClick={() => {
                                  navigator.clipboard?.writeText(formatSsn(rev.digits));
                                  setFeedback('SSN copied to clipboard.');
                                }}
                              >
                                Copy
                              </button>
                              <button
                                type="button"
                                style={{ ...crmStyles.btnSecondary, padding: '0.18rem 0.4rem', fontSize: '0.72rem' }}
                                onClick={() => setRevealedSsns({})}
                              >
                                Hide
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Emails & Phones */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem', marginTop: '0.75rem' }}>
                  <div>
                    <label style={crmStyles.label}>Emails (comma-separated)</label>
                    <CommaListInput
                      style={crmStyles.input}
                      values={member.emails || []}
                      placeholder="name@example.com, second@example.com"
                      onChangeValues={(emails) => updateMember(member.id, { emails })}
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
                    <CommaListInput
                      style={crmStyles.input}
                      values={member.phones || []}
                      placeholder="858-555-1234, 858-555-5678"
                      onChangeValues={(phones) => updateMember(member.id, { phones })}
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

                {/* Qualifying Income (below Employment History, with auto-updating greyed-out Date Stamp) */}
                <div style={{ marginTop: '1rem', paddingTop: '0.9rem', borderTop: '1px solid #E2E8F0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <h4 style={{ margin: 0, fontSize: '0.95rem', color: '#060A2D' }}>
                      Qualifying Monthly Income ({(member.incomeSources || []).length})
                      {(member.incomeSources || []).length > 0 && (
                        <span style={{ marginLeft: '0.5rem', fontSize: '0.84rem', color: '#15803D', fontWeight: 700 }}>
                          Total: $
                          {Math.round(
                            (member.incomeSources || []).reduce((s, x) => s + (Number(x.monthlyAmount) || 0), 0)
                          ).toLocaleString()}
                          /mo
                        </span>
                      )}
                    </h4>
                    <button
                      type="button"
                      style={{ ...crmStyles.btnSecondary, padding: '0.28rem 0.65rem', fontSize: '0.78rem' }}
                      onClick={() => {
                        const nextIncome: CrmIncomeItem = {
                          id: makeId('inc'),
                          category: 'Salary',
                          explanation: '',
                          monthlyAmount: 0,
                          updatedAt: todayIsoDate(),
                        };
                        updateMember(member.id, {
                          incomeSources: [...(member.incomeSources || []), nextIncome],
                        });
                      }}
                    >
                      + Add Income Source
                    </button>
                  </div>

                  {(member.incomeSources || []).length === 0 ? (
                    <div style={{ fontSize: '0.82rem', color: '#64748B' }}>
                      No qualifying income entered for {member.firstName || 'this borrower'} yet.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {(member.incomeSources || []).map((inc) => (
                        <div
                          key={inc.id}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '165px 1fr 140px 115px 32px',
                            gap: '0.5rem',
                            alignItems: 'center',
                            background: '#F8FAFC',
                            border: '1px solid #E2E8F0',
                            borderRadius: '8px',
                            padding: '0.5rem',
                          }}
                        >
                          <select
                            style={crmStyles.input}
                            value={inc.category}
                            onChange={(e) =>
                              updateMember(member.id, {
                                incomeSources: (member.incomeSources || []).map((x) =>
                                  x.id === inc.id
                                    ? { ...x, category: e.target.value as CrmIncomeCategory }
                                    : x
                                ),
                              })
                            }
                          >
                            {CRM_INCOME_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>

                          <input
                            style={crmStyles.input}
                            value={inc.explanation || ''}
                            placeholder={
                              inc.category === 'Other'
                                ? 'Explain income source...'
                                : 'Employer / calculation notes (optional)'
                            }
                            onChange={(e) =>
                              updateMember(member.id, {
                                incomeSources: (member.incomeSources || []).map((x) =>
                                  x.id === inc.id ? { ...x, explanation: e.target.value } : x
                                ),
                              })
                            }
                          />

                          <input
                            type="number"
                            min={0}
                            style={crmStyles.input}
                            value={inc.monthlyAmount === 0 ? '' : inc.monthlyAmount}
                            placeholder="$ / month"
                            onChange={(e) =>
                              updateMember(member.id, {
                                incomeSources: (member.incomeSources || []).map((x) =>
                                  x.id === inc.id
                                    ? {
                                        ...x,
                                        monthlyAmount: Number(e.target.value) || 0,
                                        updatedAt: todayIsoDate(),
                                      }
                                    : x
                                ),
                              })
                            }
                          />

                          <input
                            type="text"
                            readOnly
                            disabled
                            value={inc.updatedAt || '—'}
                            title="Date stamp auto-updates whenever the monthly amount changes"
                            style={{
                              width: '100%',
                              padding: '0.42rem 0.45rem',
                              borderRadius: '6px',
                              border: '1px solid #E2E8F0',
                              background: '#E2E8F0',
                              color: '#64748B',
                              fontSize: '0.76rem',
                              textAlign: 'center',
                              cursor: 'not-allowed',
                            }}
                          />

                          <button
                            type="button"
                            onClick={() =>
                              updateMember(member.id, {
                                incomeSources: (member.incomeSources || []).filter((x) => x.id !== inc.id),
                              })
                            }
                            style={{ background: 'none', border: 'none', color: '#DC2626', cursor: 'pointer', fontWeight: 700 }}
                            title="Remove income source"
                          >
                            ✕
                          </button>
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
                <h3 style={{ margin: 0, color: '#060A2D' }}>Vesting</h3>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, fontSize: '0.88rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.trust?.hasTrust)}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        trust: {
                          ...p.trust,
                          hasTrust: e.target.checked,
                          trustName: e.target.checked
                            ? p.trust?.vesting ?? p.trust?.trustName ?? ''
                            : '',
                        },
                      }))
                    }
                  />
                  Trust
                </label>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.6rem' }}>
                <div>
                  <label style={crmStyles.label}>
                    {draft.trust?.hasTrust ? 'Full Trust Vesting / Name of Trust' : 'Title Vesting'}
                  </label>
                  <textarea
                    rows={3}
                    style={{ ...crmStyles.input, fontFamily: 'inherit', resize: 'vertical', lineHeight: 1.4 }}
                    placeholder={
                      draft.trust?.hasTrust
                        ? 'e.g. Jack and Jill, Trustees of The Smith Family Revocable Trust dated 04/12/2018'
                        : 'e.g. Jack and Jill, Husband and Wife as Community Property with Right of Survivorship'
                    }
                    value={draft.trust?.vesting ?? draft.trust?.trustName ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateDraft((p) => ({
                        ...p,
                        trust: {
                          ...p.trust,
                          vesting: val,
                          trustName: p.trust?.hasTrust ? val : '',
                        },
                      }));
                    }}
                  />
                </div>
                {draft.trust?.hasTrust && (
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
                )}
                <div>
                  <label style={crmStyles.label}>Vesting Notes</label>
                  <input
                    style={crmStyles.input}
                    placeholder="e.g. Estate attorney, separate vesting on investment properties, etc."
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.84rem', color: '#475569' }}>
                All Solar, Insurance &amp; HOA details visible at a glance — click <strong>Edit</strong> on any property to update.
              </span>
              {orderedProperties.length > 1 && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600, color: '#060A2D' }}>Filter:</label>
                  <select
                    style={{ ...crmStyles.select, padding: '0.28rem 0.55rem', fontSize: '0.82rem', maxWidth: '300px' }}
                    value={selectedPropertyFilter === '__unassigned__' ? 'all' : selectedPropertyFilter}
                    onChange={(e) => setSelectedPropertyFilter(e.target.value)}
                  >
                    <option value="all">All Properties ({orderedProperties.length})</option>
                    {orderedProperties.map((p) => {
                      const label = [p.street, p.city].filter(Boolean).join(', ') || 'Unnamed Property';
                      return (
                        <option key={p.id} value={p.id}>
                          {label}{p.ownershipStatus === 'sold' ? ' [Sold]' : ''}
                        </option>
                      );
                    })}
                  </select>
                  {selectedPropertyFilter !== 'all' && selectedPropertyFilter !== '__unassigned__' && (
                    <button
                      type="button"
                      style={{ ...crmStyles.btnSecondary, padding: '0.24rem 0.5rem', fontSize: '0.76rem' }}
                      onClick={() => setSelectedPropertyFilter('all')}
                    >
                      Show All
                    </button>
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              style={{ ...crmStyles.btnPrimary, padding: '0.4rem 0.85rem', fontSize: '0.82rem' }}
              onClick={() => {
                const fresh = createEmptyProperty();
                setSelectedPropertyFilter('all');
                updateDraft((p) => ({
                  ...p,
                  properties: [fresh, ...(p.properties || [])],
                }));
                setEditingPropId(fresh.id);
              }}
            >
              + Add Property
            </button>
          </div>

          {(draft.properties || []).length === 0 ? (
            <div style={{ ...crmStyles.card, textAlign: 'center', color: '#64748B', padding: '1.5rem' }}>
              No properties recorded yet.
            </div>
          ) : (
            (() => {
              const displayedProps =
                selectedPropertyFilter !== 'all' && selectedPropertyFilter !== '__unassigned__'
                  ? orderedProperties.filter((p) => p.id === selectedPropertyFilter)
                  : orderedProperties;
              const activeCount = displayedProps.filter((p) => p.ownershipStatus !== 'sold').length;
              const compactLabel: React.CSSProperties = {
                display: 'block',
                fontSize: '0.7rem',
                fontWeight: 600,
                color: '#475569',
                marginBottom: '0.18rem',
              };
              const compactInput: React.CSSProperties = {
                ...crmStyles.input,
                padding: '0.28rem 0.45rem',
                fontSize: '0.81rem',
              };
              const compactSelect: React.CSSProperties = {
                ...crmStyles.select,
                width: '100%',
                padding: '0.28rem 0.42rem',
                fontSize: '0.81rem',
              };

              return displayedProps.map((prop, idx) => {
                const isFirstSoldAfterActive =
                  prop.ownershipStatus === 'sold' && idx === activeCount && activeCount > 0;
                const propAllLoans = (draft.transactions || []).filter((t) => txMatchesProperty(t, prop.id));
                const propLoans = propAllLoans.filter(
                  (t) => showUnfunded || t.status !== 'unfunded_cancelled'
                );
                const isEditingProp = editingPropId === prop.id;
                const linkedInsAgent = prop.insurance?.agentContactId
                  ? entryMap.get(prop.insurance.agentContactId)
                  : null;
                const hoaState = getHoaState(prop.hoa);
                const isNoHoa = Boolean(prop.hoa?.noHoa);
                const occLabel =
                  prop.occupancy === 'primary'
                    ? 'Primary'
                    : prop.occupancy === 'second_home'
                    ? '2nd Home'
                    : prop.occupancy === 'investment'
                    ? 'Investment'
                    : '';
                const fullAddrLine = [
                  prop.street || 'New Property',
                  prop.city,
                  [prop.state, prop.zip].filter(Boolean).join(' '),
                ]
                  .filter(Boolean)
                  .join(', ');

                return (
                  <React.Fragment key={prop.id}>
                  {isFirstSoldAfterActive && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.6rem',
                        marginTop: '0.25rem',
                        color: '#64748B',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      <span>Sold Properties (History)</span>
                      <div style={{ flex: 1, height: '1px', background: '#CBD5E1' }} />
                    </div>
                  )}
                  <div
                    style={{
                      ...crmStyles.card,
                      padding: '0.65rem 0.85rem',
                      opacity: prop.ownershipStatus === 'sold' && !isEditingProp ? 0.8 : 1,
                      borderLeft:
                        prop.ownershipStatus === 'sold'
                          ? '4px solid #94A3B8'
                          : prop.ownershipStatus === 'never_financed_owned'
                          ? '4px solid #0F766E'
                          : '4px solid #060A2D',
                    }}
                  >
                  {/* Single Header Row: Address + Badges on Left | View Activity + Edit + Remove on Right */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.4rem',
                      marginBottom: '0.45rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '0.96rem', color: '#060A2D' }}>
                        {fullAddrLine}
                      </strong>
                      <span
                        style={{
                          ...crmStyles.badge,
                          fontSize: '0.7rem',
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
                          ? 'Sold'
                          : prop.ownershipStatus === 'never_financed_owned'
                          ? 'Never Financed by Us'
                          : 'Other'}
                      </span>
                      {occLabel && (
                        <span style={{ ...crmStyles.badge, fontSize: '0.7rem', background: '#F1F5F9', color: '#334155' }}>
                          {occLabel}
                        </span>
                      )}
                      {prop.propertyType && (
                        <span style={{ ...crmStyles.badge, fontSize: '0.7rem', background: '#EEF2FF', color: '#3730A3' }}>
                          {prop.propertyType}
                        </span>
                      )}
                      {prop.estimatedValue !== null && prop.estimatedValue !== undefined && (
                        <span style={{ ...crmStyles.badge, fontSize: '0.7rem', background: '#ECFDF5', color: '#065F46' }}>
                          Est. {fmtCurrency(prop.estimatedValue)}
                        </span>
                      )}
                      {prop.heldInTrust && (
                        <span style={{ ...crmStyles.badge, fontSize: '0.7rem', background: '#FEF3C7', color: '#92400E' }}>
                          Held in Trust
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                      {(() => {
                        const propNoteCount = (draft.notes || []).filter(
                          (n) => n.propertyId === prop.id
                        ).length;
                        if (propNoteCount === 0) return null;
                        return (
                          <button
                            type="button"
                            title={`${propNoteCount} linked property note${propNoteCount === 1 ? '' : 's'} — click to view`}
                            onClick={() => {
                              const next = isEditingProp ? null : prop.id;
                              setEditingPropId(next);
                              if (next) {
                                setPropNoteDate(new Date().toISOString().slice(0, 10));
                                setPropNoteText('');
                                setPropNoteFiles([]);
                              }
                            }}
                            style={{
                              ...crmStyles.badge,
                              background: '#CCFBF1',
                              color: '#0F766E',
                              border: '1px solid #5EEAD4',
                              cursor: 'pointer',
                              fontSize: '0.72rem',
                            }}
                          >
                            📝 {propNoteCount}
                          </button>
                        );
                      })()}
                      {propAllLoans.length > 0 && (
                        <button
                          type="button"
                          style={{ ...crmStyles.btnSecondary, padding: '0.2rem 0.55rem', fontSize: '0.75rem' }}
                          onClick={() => {
                            setSelectedPropertyFilter(prop.id);
                            if (propLoans.length === 0) setShowUnfunded(true);
                            setTab('loans');
                          }}
                        >
                          View Activity ({propAllLoans.length}) →
                        </button>
                      )}
                      <button
                        type="button"
                        style={
                          isEditingProp
                            ? { ...crmStyles.btnPrimary, padding: '0.2rem 0.6rem', fontSize: '0.75rem' }
                            : { ...crmStyles.btnSecondary, padding: '0.2rem 0.6rem', fontSize: '0.75rem' }
                        }
                        onClick={() => {
                          const next = isEditingProp ? null : prop.id;
                          setEditingPropId(next);
                          if (next) {
                            setPropNoteDate(new Date().toISOString().slice(0, 10));
                            setPropNoteText('');
                            setPropNoteFiles([]);
                          }
                        }}
                      >
                        {isEditingProp ? 'Done' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        style={{ ...crmStyles.btnDanger, padding: '0.2rem 0.55rem', fontSize: '0.75rem' }}
                        onClick={() => {
                          const propAddress = prop.street?.trim() || prop.city?.trim() || 'this property';
                          if (!window.confirm(`Remove property "${propAddress}"?`)) return;
                          if (editingPropId === prop.id) setEditingPropId(null);
                          updateDraft((p) => ({
                            ...p,
                            properties: p.properties.filter((x) => x.id !== prop.id),
                          }));
                        }}
                      >
                        Remove Property
                      </button>
                    </div>
                  </div>

                  {/* COMPACT READ-OUT VIEW (Always visible without clicking any button) */}
                  {!isEditingProp && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                        gap: '0.45rem',
                        fontSize: '0.78rem',
                        lineHeight: 1.4,
                      }}
                    >
                      {/* Solar Read-Out */}
                      <div
                        style={{
                          background: '#FFFBEB',
                          border: '1px solid #FDE68A',
                          borderRadius: '7px',
                          padding: '0.4rem 0.6rem',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem' }}>
                          <strong style={{ color: '#92400E', fontSize: '0.76rem' }}>Solar</strong>
                          <span style={{ color: '#78350F', fontWeight: 600, fontSize: '0.74rem' }}>
                            {prop.solar?.status === 'owned_paid_off'
                              ? 'Owned (Paid Off)'
                              : prop.solar?.status === 'financed'
                              ? 'Financed'
                              : prop.solar?.status === 'leased_ppa'
                              ? 'Leased / PPA'
                              : 'None'}
                          </span>
                        </div>
                        {(prop.solar?.provider ||
                          prop.solar?.monthlyPayment != null ||
                          prop.solar?.payoffBalance != null ||
                          prop.solar?.ucc1Filing) && (
                          <div style={{ color: '#334155', marginTop: '0.15rem' }}>
                            {[
                              prop.solar?.provider,
                              prop.solar?.monthlyPayment != null
                                ? `${fmtCurrency(prop.solar.monthlyPayment)}/mo`
                                : '',
                              prop.solar?.payoffBalance != null
                                ? `Payoff ${fmtCurrency(prop.solar.payoffBalance)}`
                                : '',
                              prop.solar?.ucc1Filing ? 'UCC-1' : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                        {prop.solar?.notes && (
                          <div style={{ color: '#64748B', fontSize: '0.74rem', marginTop: '0.12rem' }}>
                            {prop.solar.notes}
                          </div>
                        )}
                      </div>

                      {/* Insurance Read-Out */}
                      <div
                        style={{
                          background: '#F5F3FF',
                          border: '1px solid #DDD6FE',
                          borderRadius: '7px',
                          padding: '0.4rem 0.6rem',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <strong style={{ color: '#5B21B6', fontSize: '0.76rem' }}>Insurance</strong>
                          <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                            {prop.insurance?.impounded && (
                              <span style={{ ...crmStyles.badge, fontSize: '0.66rem', background: '#EDE9FE', color: '#5B21B6' }}>
                                Impounded
                              </span>
                            )}
                            {prop.insurance?.fairPlan && (
                              <span style={{ ...crmStyles.badge, fontSize: '0.66rem', background: '#FEE2E2', color: '#991B1B' }}>
                                FAIR Plan
                              </span>
                            )}
                          </div>
                        </div>
                        {prop.insurance?.carrier ||
                        prop.insurance?.annualPremium != null ||
                        prop.insurance?.renewalDate ||
                        prop.insurance?.agentContactId ||
                        prop.insurance?.agentName ||
                        prop.insurance?.notes ? (
                          <>
                            {(prop.insurance?.carrier ||
                              prop.insurance?.annualPremium != null ||
                              prop.insurance?.renewalDate) && (
                              <div style={{ color: '#334155', marginTop: '0.15rem' }}>
                                {[
                                  prop.insurance?.carrier,
                                  prop.insurance?.annualPremium != null
                                    ? `${fmtCurrency(prop.insurance.annualPremium)}/yr`
                                    : '',
                                  prop.insurance?.renewalDate
                                    ? `Ren: ${prop.insurance.renewalDate}`
                                    : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                            {prop.insurance?.agentContactId ? (
                              <div style={{ marginTop: '0.12rem', fontSize: '0.75rem' }}>
                                <span style={{ color: '#64748B' }}>Agent: </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    requestLeave(() =>
                                      onNavigateContact(prop.insurance.agentContactId)
                                    )
                                  }
                                  style={{
                                    background: 'none',
                                    border: 'none',
                                    padding: 0,
                                    color: '#5B21B6',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    textDecoration: 'underline',
                                    fontSize: '0.75rem',
                                  }}
                                >
                                  {linkedInsAgent?.displayName || prop.insurance.agentName || 'Linked Agent'} →
                                </button>
                                {linkedInsAgent?.phones?.[0] && (
                                  <span style={{ color: '#64748B' }}> · {linkedInsAgent.phones[0]}</span>
                                )}
                              </div>
                            ) : prop.insurance?.agentName ? (
                              <div style={{ color: '#64748B', fontSize: '0.74rem', marginTop: '0.12rem' }}>
                                Agent: {prop.insurance.agentName}
                              </div>
                            ) : null}
                            {prop.insurance?.notes && (
                              <div style={{ color: '#64748B', fontSize: '0.74rem', marginTop: '0.12rem' }}>
                                {prop.insurance.notes}
                              </div>
                            )}
                          </>
                        ) : (
                          <div style={{ color: '#94A3B8', fontSize: '0.74rem', marginTop: '0.12rem' }}>
                            Not entered yet
                          </div>
                        )}
                      </div>

                      {/* HOA Read-Out */}
                      <div
                        style={{
                          background: '#F0F9FF',
                          border: '1px solid #BAE6FD',
                          borderRadius: '7px',
                          padding: '0.4rem 0.6rem',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem' }}>
                          <strong style={{ color: '#0369A1', fontSize: '0.76rem' }}>HOA</strong>
                          <span
                            style={{
                              ...crmStyles.badge,
                              fontSize: '0.67rem',
                              background:
                                hoaState === 'no_hoa'
                                  ? '#DCFCE7'
                                  : hoaState === 'has_hoa'
                                  ? '#DBEAFE'
                                  : '#E2E8F0',
                              color:
                                hoaState === 'no_hoa'
                                  ? '#166534'
                                  : hoaState === 'has_hoa'
                                  ? '#1D4ED8'
                                  : '#475569',
                            }}
                          >
                            {hoaState === 'no_hoa'
                              ? 'Confirmed No HOA'
                              : hoaState === 'has_hoa'
                              ? 'Has HOA'
                              : 'Unknown'}
                          </span>
                        </div>
                        {hoaState === 'has_hoa' && (
                          <>
                            <div style={{ color: '#334155', marginTop: '0.15rem' }}>
                              {[
                                prop.hoa?.name,
                                prop.hoa?.managementCompany
                                  ? `Mgmt: ${prop.hoa.managementCompany}`
                                  : '',
                                prop.hoa?.monthlyDues != null
                                  ? `${fmtCurrency(prop.hoa.monthlyDues)}/mo`
                                  : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                            {prop.hoa?.contactInfo && (
                              <div style={{ color: '#475569', fontSize: '0.74rem', marginTop: '0.12rem' }}>
                                {prop.hoa.contactInfo}
                              </div>
                            )}
                            {prop.hoa?.notes && (
                              <div style={{ color: '#64748B', fontSize: '0.74rem', marginTop: '0.12rem' }}>
                                {prop.hoa.notes}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {!isEditingProp && (() => {
                    const propNotes = sortNotesNewestFirst(
                      (draft.notes || []).filter((n) => n.propertyId === prop.id)
                    );
                    if (propNotes.length === 0) return null;
                    const latest = propNotes[0];
                    return (
                      <div
                        style={{
                          marginTop: '0.4rem',
                          padding: '0.32rem 0.55rem',
                          background: '#F0FDFA',
                          border: '1px solid #99F6E4',
                          borderRadius: '6px',
                          fontSize: '0.76rem',
                          color: '#0F172A',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '0.5rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ flex: 1, minWidth: '200px' }}>
                          <strong style={{ color: '#0F766E', marginRight: '0.35rem' }}>
                            📝 {getNoteDisplayDate(latest)}:
                          </strong>
                          <span>
                            {latest.text ||
                              (latest.attachments?.length
                                ? `📎 ${latest.attachments.map((a) => a.name).join(', ')}`
                                : '')}
                          </span>
                          {propNotes.length > 1 && (
                            <span style={{ color: '#0F766E', fontWeight: 600, marginLeft: '0.4rem' }}>
                              (+{propNotes.length - 1} more)
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPropId(prop.id);
                            setPropNoteDate(new Date().toISOString().slice(0, 10));
                            setPropNoteText('');
                            setPropNoteFiles([]);
                          }}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            color: '#0F766E',
                            fontWeight: 700,
                            fontSize: '0.74rem',
                            cursor: 'pointer',
                            textDecoration: 'underline',
                          }}
                        >
                          View / Add Notes
                        </button>
                      </div>
                    );
                  })()}

                  {/* COMPACT INLINE EDITOR (Opens on Edit or + Add Property) */}
                  {isEditingProp && (
                    <div style={{ paddingTop: '0.35rem', borderTop: '1px solid #E2E8F0' }}>
                      {/* Row 1: Street (with US Address Autofill) + City + State + Zip */}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'flex-end' }}>
                        <div style={{ flex: '1 1 230px', minWidth: '200px' }}>
                          <label style={compactLabel}>Street Address (US autofill)</label>
                          <AddressAutocompleteInput
                            style={compactInput}
                            value={prop.street}
                            autoFocus={!prop.street}
                            onChangeStreet={(street) => updateProperty(prop.id, { street })}
                            onSelectAddress={(addr) =>
                              updateProperty(prop.id, {
                                street: addr.street,
                                city: addr.city || prop.city,
                                state: addr.state || prop.state,
                                zip: addr.zip || prop.zip,
                              })
                            }
                          />
                        </div>
                        <div style={{ flex: '0 1 150px', minWidth: '120px' }}>
                          <label style={compactLabel}>City</label>
                          <input
                            style={compactInput}
                            value={prop.city}
                            onChange={(e) => updateProperty(prop.id, { city: e.target.value })}
                          />
                        </div>
                        <div style={{ width: '50px' }}>
                          <label style={compactLabel}>State</label>
                          <input
                            style={compactInput}
                            maxLength={2}
                            value={prop.state}
                            onChange={(e) => updateProperty(prop.id, { state: e.target.value.toUpperCase() })}
                          />
                        </div>
                        <div style={{ width: '82px' }}>
                          <label style={compactLabel}>Zip</label>
                          <input
                            style={compactInput}
                            maxLength={10}
                            value={prop.zip}
                            onChange={(e) => updateProperty(prop.id, { zip: e.target.value })}
                          />
                        </div>
                      </div>

                      {/* Row 2: Ownership + Occupancy + Est. Value (max 99,999,999) + Held in Trust */}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'flex-end', marginTop: '0.45rem' }}>
                        <div style={{ width: '185px' }}>
                          <label style={compactLabel}>Ownership Status</label>
                          <select
                            style={compactSelect}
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
                        <div style={{ width: '150px' }}>
                          <label style={compactLabel}>Occupancy</label>
                          <select
                            style={compactSelect}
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
                        <div style={{ width: '148px' }}>
                          <label style={compactLabel}>Property Type</label>
                          <select
                            style={compactSelect}
                            value={prop.propertyType || ''}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                propertyType: e.target.value as PropertyType,
                              })
                            }
                          >
                            <option value="">Select type…</option>
                            {PROPERTY_TYPE_OPTIONS.map((pt) => (
                              <option key={pt} value={pt}>
                                {pt}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div style={{ width: '122px' }}>
                          <label style={compactLabel}>Est. Value ($)</label>
                          <NumericFormat
                            style={compactInput}
                            thousandSeparator=","
                            decimalScale={0}
                            allowNegative={false}
                            isAllowed={(v) => (v.floatValue ?? 0) <= 99_999_999}
                            value={prop.estimatedValue ?? ''}
                            onValueChange={(v, src) => {
                              if (src.source !== 'event') return;
                              updateProperty(prop.id, {
                                estimatedValue: v.floatValue !== undefined ? v.floatValue : null,
                              });
                            }}
                          />
                        </div>
                        <div style={{ paddingBottom: '0.28rem', marginLeft: '0.25rem' }}>
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={Boolean(prop.heldInTrust)}
                              onChange={(e) => updateProperty(prop.id, { heldInTrust: e.target.checked })}
                            />
                            Title Held in Trust
                          </label>
                        </div>
                      </div>

                      {/* Solar, Insurance, HOA 3-column compact editor grid */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(275px, 1fr))', gap: '0.55rem', marginTop: '0.6rem' }}>
                        {/* Solar Editor */}
                        <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '8px', padding: '0.55rem 0.65rem' }}>
                          <strong style={{ fontSize: '0.8rem', color: '#92400E', display: 'block', marginBottom: '0.35rem' }}>
                            Solar
                          </strong>
                          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <div style={{ width: '130px' }}>
                              <label style={compactLabel}>Status</label>
                              <select
                                style={compactSelect}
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
                            <div style={{ flex: '1 1 110px' }}>
                              <label style={compactLabel}>Provider / Lender</label>
                              <input
                                style={compactInput}
                                value={prop.solar?.provider || ''}
                                onChange={(e) =>
                                  updateProperty(prop.id, {
                                    solar: { ...prop.solar, provider: e.target.value },
                                  })
                                }
                              />
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'flex-end', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                            <div style={{ width: '88px' }}>
                              <label style={compactLabel}>Mo. Pmt ($)</label>
                              <NumericFormat
                                style={compactInput}
                                thousandSeparator=","
                                decimalScale={2}
                                allowNegative={false}
                                isAllowed={(v) => (v.floatValue ?? 0) <= 9_999}
                                value={prop.solar?.monthlyPayment ?? ''}
                                onValueChange={(v, src) => {
                                  if (src.source !== 'event') return;
                                  updateProperty(prop.id, {
                                    solar: {
                                      ...prop.solar,
                                      monthlyPayment: v.floatValue !== undefined ? v.floatValue : null,
                                    },
                                  });
                                }}
                              />
                            </div>
                            <div style={{ width: '104px' }}>
                              <label style={compactLabel}>Payoff ($)</label>
                              <NumericFormat
                                style={compactInput}
                                thousandSeparator=","
                                decimalScale={0}
                                allowNegative={false}
                                isAllowed={(v) => (v.floatValue ?? 0) <= 999_999}
                                value={prop.solar?.payoffBalance ?? ''}
                                onValueChange={(v, src) => {
                                  if (src.source !== 'event') return;
                                  updateProperty(prop.id, {
                                    solar: {
                                      ...prop.solar,
                                      payoffBalance: v.floatValue !== undefined ? v.floatValue : null,
                                    },
                                  });
                                }}
                              />
                            </div>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.76rem', paddingBottom: '0.26rem' }}>
                              <input
                                type="checkbox"
                                checked={Boolean(prop.solar?.ucc1Filing)}
                                onChange={(e) =>
                                  updateProperty(prop.id, {
                                    solar: { ...prop.solar, ucc1Filing: e.target.checked },
                                  })
                                }
                              />
                              UCC-1 Filing
                            </label>
                          </div>
                          <input
                            style={{ ...compactInput, marginTop: '0.35rem', fontSize: '0.78rem' }}
                            placeholder="Solar transfer / lease notes"
                            value={prop.solar?.notes || ''}
                            onChange={(e) =>
                              updateProperty(prop.id, {
                                solar: { ...prop.solar, notes: e.target.value },
                              })
                            }
                          />
                        </div>

                        {/* Insurance Editor */}
                        {(() => {
                          const isPickerOpen = insPickerPropId === prop.id;
                          const unlinkedNameText =
                            !prop.insurance?.agentContactId && prop.insurance?.agentName?.trim()
                              ? prop.insurance.agentName.trim()
                              : '';

                          return (
                            <div style={{ background: '#F5F3FF', border: '1px solid #DDD6FE', borderRadius: '8px', padding: '0.55rem 0.65rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <strong style={{ fontSize: '0.8rem', color: '#5B21B6' }}>
                                  Homeowners Insurance
                                </strong>
                                <div style={{ display: 'flex', gap: '0.55rem', fontSize: '0.75rem' }}>
                                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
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
                                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                    <input
                                      type="checkbox"
                                      checked={Boolean(prop.insurance?.fairPlan)}
                                      onChange={(e) =>
                                        updateProperty(prop.id, {
                                          insurance: { ...prop.insurance, fairPlan: e.target.checked },
                                        })
                                      }
                                    />
                                    FAIR Plan
                                  </label>
                                </div>
                              </div>

                              {/* Carrier + Annual Premium (max 99,999) + Renewal Date on 1 compact row */}
                              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <div style={{ flex: '1 1 95px' }}>
                                  <label style={compactLabel}>Carrier</label>
                                  <input
                                    style={compactInput}
                                    value={prop.insurance?.carrier || ''}
                                    onChange={(e) =>
                                      updateProperty(prop.id, {
                                        insurance: { ...prop.insurance, carrier: e.target.value },
                                      })
                                    }
                                  />
                                </div>
                                <div style={{ width: '92px' }}>
                                  <label style={compactLabel}>Annual ($)</label>
                                  <NumericFormat
                                    style={compactInput}
                                    thousandSeparator=","
                                    decimalScale={2}
                                    allowNegative={false}
                                    isAllowed={(v) => (v.floatValue ?? 0) <= 99_999}
                                    value={prop.insurance?.annualPremium ?? ''}
                                    onValueChange={(v, src) => {
                                      if (src.source !== 'event') return;
                                      updateProperty(prop.id, {
                                        insurance: {
                                          ...prop.insurance,
                                          annualPremium: v.floatValue !== undefined ? v.floatValue : null,
                                        },
                                      });
                                    }}
                                  />
                                </div>
                                <div style={{ width: '126px' }}>
                                  <label style={compactLabel}>Renewal</label>
                                  <input
                                    type="date"
                                    style={compactInput}
                                    value={prop.insurance?.renewalDate || ''}
                                    onChange={(e) =>
                                      updateProperty(prop.id, {
                                        insurance: { ...prop.insurance, renewalDate: e.target.value },
                                      })
                                    }
                                  />
                                </div>
                              </div>

                              {/* Linked Insurance Agent Contact Section */}
                              <div style={{ marginTop: '0.4rem', paddingTop: '0.35rem', borderTop: '1px solid #DDD6FE' }}>
                                <label style={compactLabel}>Insurance Agent (Linked Contact)</label>

                                {prop.insurance?.agentContactId ? (
                                  <div
                                    style={{
                                      background: '#FFFFFF',
                                      border: '1px solid #C4B5FD',
                                      borderRadius: '6px',
                                      padding: '0.32rem 0.5rem',
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      alignItems: 'center',
                                      gap: '0.4rem',
                                      flexWrap: 'wrap',
                                    }}
                                  >
                                    <div style={{ fontSize: '0.78rem' }}>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          requestLeave(() =>
                                            onNavigateContact(prop.insurance.agentContactId)
                                          )
                                        }
                                        style={{
                                          background: 'none',
                                          border: 'none',
                                          padding: 0,
                                          color: '#5B21B6',
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                          textDecoration: 'underline',
                                          fontSize: '0.8rem',
                                        }}
                                      >
                                        {linkedInsAgent?.displayName || prop.insurance.agentName || 'Linked Agent'} →
                                      </button>
                                      {linkedInsAgent?.company && (
                                        <span style={{ color: '#475569', marginLeft: '0.3rem' }}>
                                          ({linkedInsAgent.company})
                                        </span>
                                      )}
                                      <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
                                        {[linkedInsAgent?.phones?.[0], linkedInsAgent?.emails?.[0]]
                                          .filter(Boolean)
                                          .join(' · ') || 'Open contact to add phone / email'}
                                      </div>
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.25rem' }}>
                                      <button
                                        type="button"
                                        style={{ ...crmStyles.btnSecondary, padding: '0.16rem 0.4rem', fontSize: '0.72rem' }}
                                        onClick={() => openInsPickerForProperty(prop, false)}
                                      >
                                        Change
                                      </button>
                                      <button
                                        type="button"
                                        style={{ ...crmStyles.btnDanger, padding: '0.16rem 0.4rem', fontSize: '0.72rem' }}
                                        onClick={() => handleUnlinkInsuranceAgent(prop.id)}
                                      >
                                        Unlink
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                    {unlinkedNameText && (
                                      <div
                                        style={{
                                          fontSize: '0.75rem',
                                          color: '#5B21B6',
                                          background: '#EDE9FE',
                                          padding: '0.25rem 0.45rem',
                                          borderRadius: '6px',
                                          display: 'flex',
                                          justifyContent: 'space-between',
                                          alignItems: 'center',
                                          gap: '0.35rem',
                                          flexWrap: 'wrap',
                                        }}
                                      >
                                        <span>
                                          Legacy: <strong>{unlinkedNameText}</strong>
                                        </span>
                                        <button
                                          type="button"
                                          style={{ ...crmStyles.btnPrimary, padding: '0.15rem 0.45rem', fontSize: '0.7rem' }}
                                          onClick={() => openInsPickerForProperty(prop, true)}
                                        >
                                          Create Contact
                                        </button>
                                      </div>
                                    )}
                                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                      <button
                                        type="button"
                                        style={{ ...crmStyles.btnSecondary, padding: '0.22rem 0.5rem', fontSize: '0.74rem' }}
                                        onClick={() =>
                                          isPickerOpen && !insCreating
                                            ? setInsPickerPropId(null)
                                            : openInsPickerForProperty(prop, false)
                                        }
                                      >
                                        Link Existing Agent
                                      </button>
                                      <button
                                        type="button"
                                        style={{ ...crmStyles.btnPrimary, padding: '0.22rem 0.5rem', fontSize: '0.74rem' }}
                                        onClick={() =>
                                          isPickerOpen && insCreating
                                            ? setInsPickerPropId(null)
                                            : openInsPickerForProperty(prop, true)
                                        }
                                      >
                                        + New Insurance Agent
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {isPickerOpen && (
                                  <div
                                    style={{
                                      marginTop: '0.4rem',
                                      background: '#FFFFFF',
                                      border: '1px solid #C4B5FD',
                                      borderRadius: '7px',
                                      padding: '0.5rem',
                                    }}
                                  >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                                      <strong style={{ fontSize: '0.76rem', color: '#5B21B6' }}>
                                        {insCreating ? 'Create & Link New Insurance Agent' : 'Search & Link Existing Contact'}
                                      </strong>
                                      <button
                                        type="button"
                                        style={{ background: 'none', border: 'none', color: '#64748B', cursor: 'pointer', fontSize: '0.72rem' }}
                                        onClick={() => {
                                          setInsPickerPropId(null);
                                          setInsCreating(false);
                                        }}
                                      >
                                        Close ✕
                                      </button>
                                    </div>

                                    {!insCreating ? (
                                      <div>
                                        <input
                                          style={{ ...compactInput, fontSize: '0.78rem' }}
                                          placeholder="Search by agent name, agency, email, or phone…"
                                          value={insSearch}
                                          onChange={(e) => setInsSearch(e.target.value)}
                                        />
                                        <div
                                          style={{
                                            maxHeight: '140px',
                                            overflowY: 'auto',
                                            marginTop: '0.35rem',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '0.2rem',
                                          }}
                                        >
                                          {insAgentCandidates.length === 0 ? (
                                            <div style={{ fontSize: '0.75rem', color: '#64748B', padding: '0.3rem 0' }}>
                                              No matching contacts.
                                            </div>
                                          ) : (
                                            insAgentCandidates.map((cand) => (
                                              <button
                                                key={cand.id}
                                                type="button"
                                                disabled={insBusy}
                                                onClick={() => handleLinkExistingInsuranceAgent(prop.id, cand)}
                                                style={{
                                                  textAlign: 'left',
                                                  background: '#F8FAFC',
                                                  border: '1px solid #E2E8F0',
                                                  borderRadius: '5px',
                                                  padding: '0.3rem 0.45rem',
                                                  cursor: 'pointer',
                                                  fontSize: '0.76rem',
                                                }}
                                              >
                                                <div style={{ fontWeight: 700, color: '#060A2D' }}>
                                                  {cand.displayName}
                                                  {cand.company ? ` — ${cand.company}` : ''}
                                                  {cand.roles.includes('insurance_agent') && (
                                                    <span style={{ ...crmStyles.badge, background: '#EDE9FE', color: '#5B21B6', marginLeft: '0.3rem', fontSize: '0.66rem' }}>
                                                      Ins. Agent
                                                    </span>
                                                  )}
                                                </div>
                                                {(cand.phones[0] || cand.emails[0]) && (
                                                  <div style={{ fontSize: '0.7rem', color: '#64748B' }}>
                                                    {[cand.phones[0], cand.emails[0]].filter(Boolean).join(' · ')}
                                                  </div>
                                                )}
                                              </button>
                                            ))
                                          )}
                                        </div>
                                        <button
                                          type="button"
                                          style={{ ...crmStyles.btnPrimary, marginTop: '0.35rem', padding: '0.24rem 0.55rem', fontSize: '0.74rem' }}
                                          onClick={() => {
                                            const parts = insSearch.trim().split(/\s+/).filter(Boolean);
                                            setInsNewForm({
                                              firstName: parts[0] || '',
                                              lastName: parts.slice(1).join(' '),
                                              company: prop.insurance?.carrier || '',
                                              phone: '',
                                              email: '',
                                            });
                                            setInsCreating(true);
                                          }}
                                        >
                                          + Create New Insurance Agent Instead
                                        </button>
                                      </div>
                                    ) : (
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.3rem' }}>
                                          <input
                                            style={{ ...compactInput, fontSize: '0.78rem' }}
                                            placeholder="First Name"
                                            value={insNewForm.firstName}
                                            onChange={(e) => setInsNewForm({ ...insNewForm, firstName: e.target.value })}
                                          />
                                          <input
                                            style={{ ...compactInput, fontSize: '0.78rem' }}
                                            placeholder="Last Name"
                                            value={insNewForm.lastName}
                                            onChange={(e) => setInsNewForm({ ...insNewForm, lastName: e.target.value })}
                                          />
                                        </div>
                                        <input
                                          style={{ ...compactInput, fontSize: '0.78rem' }}
                                          placeholder="Agency / Company (e.g. Farmers, Bamboo)"
                                          value={insNewForm.company}
                                          onChange={(e) => setInsNewForm({ ...insNewForm, company: e.target.value })}
                                        />
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.3rem' }}>
                                          <input
                                            style={{ ...compactInput, fontSize: '0.78rem' }}
                                            placeholder="Phone"
                                            value={insNewForm.phone}
                                            onChange={(e) => setInsNewForm({ ...insNewForm, phone: e.target.value })}
                                          />
                                          <input
                                            style={{ ...compactInput, fontSize: '0.78rem' }}
                                            placeholder="Email"
                                            value={insNewForm.email}
                                            onChange={(e) => setInsNewForm({ ...insNewForm, email: e.target.value })}
                                          />
                                        </div>
                                        <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.15rem' }}>
                                          <button
                                            type="button"
                                            style={{ ...crmStyles.btnPrimary, padding: '0.25rem 0.55rem', fontSize: '0.75rem' }}
                                            disabled={insBusy}
                                            onClick={() => handleCreateAndLinkInsuranceAgent(prop.id)}
                                          >
                                            {insBusy ? 'Saving…' : 'Save & Link Agent'}
                                          </button>
                                          <button
                                            type="button"
                                            style={{ ...crmStyles.btnSecondary, padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                                            onClick={() => setInsCreating(false)}
                                          >
                                            Back to Search
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>

                              <input
                                style={{ ...compactInput, marginTop: '0.35rem', fontSize: '0.78rem' }}
                                placeholder="Policy # / Umbrella / DIC notes"
                                value={prop.insurance?.notes || ''}
                                onChange={(e) =>
                                  updateProperty(prop.id, {
                                    insurance: { ...prop.insurance, notes: e.target.value },
                                  })
                                }
                              />
                            </div>
                          );
                        })()}

                        {/* HOA Editor (Separate HOA Name & Management Co., max Dues 99,999) */}
                        <div style={{ background: '#F0F9FF', border: '1px solid #BAE6FD', borderRadius: '8px', padding: '0.55rem 0.65rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem', gap: '0.35rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <strong style={{ fontSize: '0.8rem', color: '#0369A1' }}>HOA</strong>
                              <span
                                style={{
                                  ...crmStyles.badge,
                                  fontSize: '0.67rem',
                                  background:
                                    hoaState === 'no_hoa'
                                      ? '#DCFCE7'
                                      : hoaState === 'has_hoa'
                                      ? '#DBEAFE'
                                      : '#E2E8F0',
                                  color:
                                    hoaState === 'no_hoa'
                                      ? '#166534'
                                      : hoaState === 'has_hoa'
                                      ? '#1D4ED8'
                                      : '#475569',
                                }}
                              >
                                {hoaState === 'no_hoa'
                                  ? 'Confirmed No HOA'
                                  : hoaState === 'has_hoa'
                                  ? 'Has HOA'
                                  : 'Unknown'}
                              </span>
                            </div>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer', color: '#0F172A' }}>
                              <input
                                type="checkbox"
                                checked={isNoHoa}
                                onChange={(e) =>
                                  updateProperty(prop.id, {
                                    hoa: {
                                      ...prop.hoa,
                                      noHoa: e.target.checked,
                                      hasHoa: e.target.checked ? false : prop.hoa?.hasHoa || false,
                                    },
                                  })
                                }
                              />
                              No HOA
                            </label>
                          </div>

                          <div style={{ opacity: isNoHoa ? 0.45 : 1 }}>
                            <div style={{ display: 'flex', gap: '0.38rem', flexWrap: 'wrap' }}>
                              <div style={{ flex: '1 1 110px' }}>
                                <label style={compactLabel}>HOA Name</label>
                                <input
                                  style={compactInput}
                                  placeholder="e.g. Scripps Ranch HOA"
                                  value={prop.hoa?.name || ''}
                                  onChange={(e) =>
                                    updateProperty(prop.id, {
                                      hoa: {
                                        ...prop.hoa,
                                        name: e.target.value,
                                        noHoa: e.target.value.trim() ? false : prop.hoa?.noHoa,
                                        hasHoa: e.target.value.trim() ? true : prop.hoa?.hasHoa || false,
                                      },
                                    })
                                  }
                                />
                              </div>
                              <div style={{ flex: '1 1 110px' }}>
                                <label style={compactLabel}>Management Co.</label>
                                <input
                                  style={compactInput}
                                  placeholder="e.g. Walters Mgmt"
                                  value={prop.hoa?.managementCompany || ''}
                                  onChange={(e) =>
                                    updateProperty(prop.id, {
                                      hoa: {
                                        ...prop.hoa,
                                        managementCompany: e.target.value,
                                        noHoa: e.target.value.trim() ? false : prop.hoa?.noHoa,
                                        hasHoa: e.target.value.trim() ? true : prop.hoa?.hasHoa || false,
                                      },
                                    })
                                  }
                                />
                              </div>
                              <div style={{ width: '92px' }}>
                                <label style={compactLabel}>Dues/Mo ($)</label>
                                <NumericFormat
                                  style={compactInput}
                                  thousandSeparator=","
                                  decimalScale={2}
                                  allowNegative={false}
                                  isAllowed={(v) => (v.floatValue ?? 0) <= 99_999}
                                  value={prop.hoa?.monthlyDues ?? ''}
                                  onValueChange={(v, src) => {
                                    if (src.source !== 'event') return;
                                    updateProperty(prop.id, {
                                      hoa: {
                                        ...prop.hoa,
                                        monthlyDues: v.floatValue !== undefined ? v.floatValue : null,
                                        noHoa: v.floatValue !== undefined ? false : prop.hoa?.noHoa,
                                        hasHoa: v.floatValue !== undefined ? true : prop.hoa?.hasHoa || false,
                                      },
                                    });
                                  }}
                                />
                              </div>
                            </div>
                            <input
                              style={{ ...compactInput, marginTop: '0.35rem', fontSize: '0.78rem' }}
                              placeholder="HOA contact phone / email / portal"
                              value={prop.hoa?.contactInfo || ''}
                              onChange={(e) =>
                                updateProperty(prop.id, {
                                  hoa: {
                                    ...prop.hoa,
                                    contactInfo: e.target.value,
                                    noHoa: e.target.value.trim() ? false : prop.hoa?.noHoa,
                                    hasHoa: e.target.value.trim() ? true : prop.hoa?.hasHoa || false,
                                  },
                                })
                              }
                            />
                            <input
                              style={{ ...compactInput, marginTop: '0.32rem', fontSize: '0.78rem' }}
                              placeholder="Master policy / litigation / warrantability notes"
                              value={prop.hoa?.notes || ''}
                              onChange={(e) =>
                                updateProperty(prop.id, {
                                  hoa: {
                                    ...prop.hoa,
                                    notes: e.target.value,
                                    noHoa: e.target.value.trim() ? false : prop.hoa?.noHoa,
                                    hasHoa: e.target.value.trim() ? true : prop.hoa?.hasHoa || false,
                                  },
                                })
                              }
                            />
                          </div>
                        </div>
                      </div>

                      {/* Compact Property Notes Strip (synced with main Notes & Activity Log) */}
                      {(() => {
                        const propNotes = sortNotesNewestFirst(
                          (draft.notes || []).filter((n) => n.propertyId === prop.id)
                        );
                        return (
                          <div
                            style={{
                              marginTop: '0.6rem',
                              paddingTop: '0.55rem',
                              borderTop: '1px dashed #94A3B8',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: '0.4rem',
                                marginBottom: '0.4rem',
                              }}
                            >
                              <strong style={{ fontSize: '0.8rem', color: '#060A2D' }}>
                                Property Notes ({propNotes.length})
                              </strong>
                              <span style={{ fontSize: '0.73rem', color: '#475569' }}>
                                Saved automatically to Notes &amp; Activity with a link to this property
                              </span>
                            </div>

                            {propNotes.length > 0 && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem', marginBottom: '0.45rem' }}>
                                {propNotes.map((n) => (
                                  <div
                                    key={n.id}
                                    style={{
                                      background: '#F8FAFC',
                                      border: '1px solid #E2E8F0',
                                      borderRadius: '7px',
                                      padding: '0.36rem 0.6rem',
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      alignItems: 'flex-start',
                                      gap: '0.5rem',
                                    }}
                                  >
                                    <div style={{ fontSize: '0.8rem', color: '#0F172A', flex: 1 }}>
                                      <span
                                        style={{
                                          ...crmStyles.badge,
                                          background: '#CCFBF1',
                                          color: '#0F766E',
                                          fontSize: '0.7rem',
                                          marginRight: '0.4rem',
                                        }}
                                      >
                                        {getNoteDisplayDate(n)}
                                      </span>
                                      <span style={{ whiteSpace: 'pre-wrap' }}>{n.text}</span>
                                      {(n.attachments || []).length > 0 && (
                                        <span style={{ display: 'inline-flex', gap: '0.3rem', flexWrap: 'wrap', marginLeft: '0.45rem' }}>
                                          {n.attachments!.map((att) => (
                                            <button
                                              key={att.id}
                                              type="button"
                                              onClick={() =>
                                                openNoteAttachment(att).catch((e) =>
                                                  setError(e instanceof Error ? e.message : 'Could not open attachment.')
                                                )
                                              }
                                              style={{
                                                background: '#FFFFFF',
                                                border: '1px solid #CBD5E1',
                                                borderRadius: '5px',
                                                padding: '0.08rem 0.4rem',
                                                fontSize: '0.72rem',
                                                color: '#0369A1',
                                                fontWeight: 600,
                                                cursor: 'pointer',
                                              }}
                                            >
                                              📎 {att.name}
                                            </button>
                                          ))}
                                        </span>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      disabled={propNoteBusy}
                                      onClick={() => handleDeletePropertyNote(n)}
                                      style={{
                                        background: 'none',
                                        border: 'none',
                                        color: '#94A3B8',
                                        cursor: 'pointer',
                                        fontSize: '0.72rem',
                                      }}
                                    >
                                      Delete
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Compact 1-row quick composer */}
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                              <input
                                type="date"
                                style={{ ...crmStyles.input, width: '142px', padding: '0.34rem 0.45rem', fontSize: '0.8rem' }}
                                value={propNoteDate}
                                onChange={(e) => setPropNoteDate(e.target.value)}
                              />
                              <input
                                style={{ ...crmStyles.input, flex: '1 1 240px', padding: '0.36rem 0.6rem', fontSize: '0.82rem' }}
                                placeholder="Add note for this property (e.g. rent roll, lease terms, remodel, tax bill, appraisal)…"
                                value={propNoteText}
                                onChange={(e) => setPropNoteText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddPropertyNote(prop);
                                  }
                                }}
                              />
                              <input
                                ref={propNoteFileRef}
                                type="file"
                                multiple
                                style={{ display: 'none' }}
                                onChange={(e) => {
                                  const files = Array.from(e.target.files || []);
                                  if (files.length) setPropNoteFiles((prev) => [...prev, ...files]);
                                  if (propNoteFileRef.current) propNoteFileRef.current.value = '';
                                }}
                              />
                              <button
                                type="button"
                                style={{ ...crmStyles.btnSecondary, padding: '0.34rem 0.55rem', fontSize: '0.78rem' }}
                                onClick={() => propNoteFileRef.current?.click()}
                              >
                                📎 Attach{propNoteFiles.length ? ` (${propNoteFiles.length})` : ''}
                              </button>
                              <button
                                type="button"
                                style={{ ...crmStyles.btnPrimary, padding: '0.34rem 0.7rem', fontSize: '0.78rem' }}
                                disabled={propNoteBusy || (!propNoteText.trim() && propNoteFiles.length === 0)}
                                onClick={() => handleAddPropertyNote(prop)}
                              >
                                {propNoteBusy ? 'Saving…' : '+ Add Property Note'}
                              </button>
                            </div>

                            {propNoteFiles.length > 0 && (
                              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                                {propNoteFiles.map((f, fIdx) => (
                                  <span
                                    key={`${f.name}-${fIdx}`}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.3rem',
                                      padding: '0.12rem 0.45rem',
                                      borderRadius: '999px',
                                      background: '#FFFFFF',
                                      border: '1px solid #CBD5E1',
                                      fontSize: '0.72rem',
                                      color: '#334155',
                                    }}
                                  >
                                    📎 {f.name} ({formatFileSize(f.size)})
                                    <button
                                      type="button"
                                      style={{ background: 'none', border: 'none', color: '#B91C1C', cursor: 'pointer', padding: 0, fontWeight: 700 }}
                                      onClick={() =>
                                        setPropNoteFiles((prev) => prev.filter((_, i) => i !== fIdx))
                                      }
                                    >
                                      ✕
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
                </React.Fragment>
              );
            });
            })()
          )}
        </div>
      )}

      {/* TAB 3: LOAN & REFINANCE HISTORY */}
      {tab === 'loans' && (
        <div style={crmStyles.card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, color: '#060A2D' }}>Loan &amp; Refinance History</h3>

              {propertyFilterOptions.length > 1 && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600, color: '#475569' }}>Property:</label>
                  <select
                    style={{
                      ...crmStyles.select,
                      padding: '0.35rem 0.6rem',
                      fontSize: '0.84rem',
                      maxWidth: '330px',
                      borderColor: selectedPropertyFilter !== 'all' ? '#060A2D' : '#CBD5E1',
                      fontWeight: selectedPropertyFilter !== 'all' ? 600 : 400,
                    }}
                    value={selectedPropertyFilter}
                    onChange={(e) => setSelectedPropertyFilter(e.target.value)}
                  >
                    <option value="all">
                      All Properties ({(draft.transactions || []).length})
                    </option>
                    {propertyFilterOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label} ({opt.count})
                      </option>
                    ))}
                  </select>
                  {selectedPropertyFilter !== 'all' && (
                    <button
                      type="button"
                      style={{ ...crmStyles.btnSecondary, padding: '0.28rem 0.55rem', fontSize: '0.76rem' }}
                      onClick={() => setSelectedPropertyFilter('all')}
                    >
                      All
                    </button>
                  )}
                </div>
              )}

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.86rem', color: '#475569', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={showUnfunded}
                  onChange={(e) => setShowUnfunded(e.target.checked)}
                />
                Show Unfunded / Cancelled ({filteredUnfundedLoans.length})
              </label>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ ...crmStyles.badge, background: '#F1F5F9', color: '#475569' }}>
                Arive MISMO 3.4 Import — Phase 2
              </span>
              <button
                type="button"
                style={crmStyles.btnPrimary}
                onClick={() => {
                  if (!addingLoan && selectedPropertyFilter !== 'all' && selectedPropertyFilter !== '__unassigned__') {
                    setLoanForm((prev) => ({ ...prev, propertyId: selectedPropertyFilter }));
                  }
                  setAddingLoan(!addingLoan);
                }}
              >
                {addingLoan ? 'Close Form' : '+ Add Loan'}
              </button>
            </div>
          </div>

          {addingLoan && (
            <form
              onSubmit={handleAddLoan}
              style={{
                background: loanForm.status === 'outside_lender' ? '#F0FDFA' : '#F8FAFC',
                border:
                  loanForm.status === 'outside_lender'
                    ? '1px solid #99F6E4'
                    : '1px solid #CBD5E1',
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
                    onChange={(e) => {
                      const nextStatus = e.target.value as CrmTransaction['status'];
                      const defaultOwnerAgent = draft.primaryAgent || 'Rakesh Jain';
                      const nextAgent =
                        nextStatus === 'outside_lender'
                          ? !loanForm.agent || loanForm.agent === defaultOwnerAgent
                            ? 'Outside Lender'
                            : loanForm.agent
                          : loanForm.agent === 'Outside Lender'
                          ? defaultOwnerAgent
                          : loanForm.agent || defaultOwnerAgent;
                      setLoanForm({
                        ...loanForm,
                        status: nextStatus,
                        agent: nextAgent,
                        isActiveLoan:
                          nextStatus === 'unfunded_cancelled'
                            ? false
                            : loanForm.isActiveLoan ?? true,
                      });
                    }}
                  >
                    <option value="funded">Funded (Insider Mortgage)</option>
                    <option value="outside_lender">Outside Lender (Held Elsewhere)</option>
                    <option value="unfunded_cancelled">Unfunded / Cancelled</option>
                  </select>
                </div>
                <div>
                  <label style={crmStyles.label}>
                    {loanForm.status === 'outside_lender' ? 'Close / Origination Date' : 'Fund Date'}
                  </label>
                  <input
                    type="date"
                    style={crmStyles.input}
                    value={loanForm.fundDate || ''}
                    onChange={(e) => setLoanForm({ ...loanForm, fundDate: e.target.value })}
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Loan Amount ($)</label>
                  <NumericFormat
                    style={crmStyles.input}
                    thousandSeparator=","
                    decimalScale={0}
                    allowNegative={false}
                    value={loanForm.loanAmount ?? ''}
                    onValueChange={(v, src) => {
                      if (src.source !== 'event') return;
                      setLoanForm({
                        ...loanForm,
                        loanAmount: v.floatValue !== undefined ? v.floatValue : null,
                      });
                    }}
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>Rate (%)</label>
                  <NumericFormat
                    style={crmStyles.input}
                    decimalScale={3}
                    fixedDecimalScale
                    suffix="%"
                    allowNegative={false}
                    value={loanForm.rate ?? ''}
                    onValueChange={(v, src) => {
                      if (src.source !== 'event') return;
                      setLoanForm({
                        ...loanForm,
                        rate: v.floatValue !== undefined ? v.floatValue : null,
                      });
                    }}
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>P&amp;I Payment ($)</label>
                  <NumericFormat
                    style={crmStyles.input}
                    thousandSeparator=","
                    decimalScale={0}
                    allowNegative={false}
                    placeholder="e.g. 4,250"
                    value={loanForm.piPayment ?? ''}
                    onValueChange={(v, src) => {
                      if (src.source !== 'event') return;
                      setLoanForm({
                        ...loanForm,
                        piPayment: v.floatValue !== undefined ? v.floatValue : null,
                      });
                    }}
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
                    placeholder={
                      loanForm.status === 'outside_lender'
                        ? 'e.g. Chase, Rocket, BofA'
                        : 'e.g. UWM, Pennymac'
                    }
                    value={loanForm.lender || ''}
                    onChange={(e) => setLoanForm({ ...loanForm, lender: e.target.value })}
                  />
                </div>
                <div>
                  <label style={crmStyles.label}>
                    {loanForm.status === 'outside_lender' ? 'Originator / Note' : 'Lead Agent'}
                  </label>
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
                  <NumericFormat
                    style={crmStyles.input}
                    thousandSeparator=","
                    decimalScale={0}
                    allowNegative={false}
                    value={loanForm.appraisedValue ?? ''}
                    onValueChange={(v, src) => {
                      if (src.source !== 'event') return;
                      setLoanForm({
                        ...loanForm,
                        appraisedValue: v.floatValue !== undefined ? v.floatValue : null,
                      });
                    }}
                  />
                </div>
              </div>
              <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                  {loanForm.status !== 'unfunded_cancelled' && (
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(loanForm.isActiveLoan)}
                        onChange={(e) => setLoanForm({ ...loanForm, isActiveLoan: e.target.checked })}
                      />
                      Active Current Loan (included in Rate Watch)
                    </label>
                  )}
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(loanForm.impounds)}
                      onChange={(e) => setLoanForm({ ...loanForm, impounds: e.target.checked })}
                    />
                    Impounds
                  </label>
                </div>
                <button type="submit" style={crmStyles.btnPrimary}>
                  Add Loan to History
                </button>
              </div>
            </form>
          )}

          {visibleLoans.length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748B' }}>
              No funded or outside-lender loans to display{selectedPropertyFilter !== 'all' ? ' for this property' : ''}.
              {filteredUnfundedLoans.length > 0 && !showUnfunded && (
                <button
                  type="button"
                  style={{ ...crmStyles.btnSecondary, marginLeft: '0.6rem', padding: '0.28rem 0.65rem', fontSize: '0.8rem' }}
                  onClick={() => setShowUnfunded(true)}
                >
                  Show {filteredUnfundedLoans.length} Unfunded / Cancelled
                </button>
              )}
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
                    <th style={{ padding: '0.55rem 0.65rem' }}>State / Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleLoans.map((tx) => {
                    const isUnfunded = tx.status === 'unfunded_cancelled';
                    const isOutside = tx.status === 'outside_lender';
                    const isEditing = editingLoanId === tx.id;
                    return (
                      <React.Fragment key={tx.id}>
                      <tr
                        style={{
                          borderBottom: isEditing ? 'none' : '1px solid #E2E8F0',
                          opacity: isUnfunded && !isEditing ? 0.68 : 1,
                          background: isEditing
                            ? '#FFFBEB'
                            : isOutside
                            ? '#F0FDFA'
                            : isUnfunded
                            ? '#F8FAFC'
                            : '#FFFFFF',
                        }}
                      >
                        <td style={{ padding: '0.55rem 0.65rem', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 600 }}>
                            {tx.fundDate ||
                              (isOutside
                                ? 'Outside Lender'
                                : isUnfunded
                                ? 'Unfunded'
                                : 'Funded (no date)')}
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
                          <div>{fmtCurrency(tx.loanAmount)}</div>
                          {(() => {
                            const est = estimateCurrentLoanBalance(tx);
                            if (!est) return null;
                            const tip = `Est. current balance: ${fmtCurrency(est.balance)} (${est.paymentsMade} pmt${est.paymentsMade === 1 ? '' : 's'} since ${est.firstPaymentDate} · ${est.scheduleLabel} · assumes no extra principal${est.armResetPassed ? ' · ARM initial fixed period has passed' : ''})`;
                            return (
                              <div
                                title={tip}
                                style={{
                                  fontSize: '0.73rem',
                                  color: est.armResetPassed ? '#B45309' : '#0F766E',
                                  fontWeight: 600,
                                }}
                              >
                                Est. Bal: {fmtCurrency(est.balance)}
                                {est.method === 'interest_only' ? ' (I/O)' : ''}
                                {est.armResetPassed ? ' *' : ''}
                              </div>
                            );
                          })()}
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
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <span>{tx.program || tx.loanCategory}</span>
                            {isOutside && (
                              <span
                                style={{
                                  ...crmStyles.badge,
                                  background: '#CCFBF1',
                                  color: '#0F766E',
                                  fontSize: '0.7rem',
                                }}
                              >
                                Outside Lender
                              </span>
                            )}
                          </div>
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
                              LTV: {fmtRate(tx.ltv)}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '0.55rem 0.65rem' }} title={`Raw Point Agent: ${tx.agentRaw}`}>
                          {tx.agent}
                        </td>
                        <td style={{ padding: '0.55rem 0.65rem', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {isUnfunded ? (
                              <button
                                type="button"
                                onClick={() => startEditLoan(tx, true)}
                                style={{
                                  padding: '0.22rem 0.55rem',
                                  borderRadius: '999px',
                                  border: '1px solid #16A34A',
                                  cursor: 'pointer',
                                  fontSize: '0.74rem',
                                  fontWeight: 700,
                                  background: '#DCFCE7',
                                  color: '#166534',
                                }}
                                title="Switch this loan to Funded and enter its Fund Date"
                              >
                                Mark Funded
                              </button>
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
                                  border: isOutside && tx.isActiveLoan ? '1px solid #5EEAD4' : 'none',
                                  cursor: 'pointer',
                                  fontSize: '0.74rem',
                                  fontWeight: 700,
                                  background: tx.isActiveLoan
                                    ? isOutside
                                      ? '#CCFBF1'
                                      : '#DCFCE7'
                                    : '#F1F5F9',
                                  color: tx.isActiveLoan
                                    ? isOutside
                                      ? '#0F766E'
                                      : '#166534'
                                    : '#64748B',
                                }}
                                title="Click to toggle Active / Paid Off (Active loans feed Rate Watch)"
                              >
                                {isOutside
                                  ? tx.isActiveLoan
                                    ? 'Outside · Active'
                                    : 'Outside · Paid Off'
                                  : tx.isActiveLoan
                                  ? 'Active'
                                  : 'Paid Off'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                isEditing ? setEditingLoanId(null) : startEditLoan(tx, false)
                              }
                              style={{
                                ...crmStyles.btnSecondary,
                                padding: '0.18rem 0.5rem',
                                fontSize: '0.74rem',
                              }}
                            >
                              {isEditing ? 'Close' : 'Edit'}
                            </button>
                            {(() => {
                              const txNoteCount = (draft.notes || []).filter(
                                (n) => n.transactionId === tx.id
                              ).length;
                              if (txNoteCount === 0) return null;
                              return (
                                <button
                                  type="button"
                                  title={`${txNoteCount} linked note${txNoteCount === 1 ? '' : 's'} — click to view`}
                                  onClick={() =>
                                    isEditing ? setEditingLoanId(null) : startEditLoan(tx, false)
                                  }
                                  style={{
                                    ...crmStyles.badge,
                                    background: '#E0F2FE',
                                    color: '#0369A1',
                                    border: '1px solid #7DD3FC',
                                    cursor: 'pointer',
                                    fontSize: '0.72rem',
                                  }}
                                >
                                  📝 {txNoteCount}
                                </button>
                              );
                            })()}
                          </div>
                        </td>
                      </tr>
                      {isEditing && (
                        <tr style={{ borderBottom: '2px solid #F59E0B', background: '#FFFBEB' }}>
                          <td colSpan={8} style={{ padding: '0.85rem' }}>
                            <form onSubmit={handleSaveLoanEdit}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                                  <strong style={{ color: '#92400E', fontSize: '0.88rem' }}>
                                    Edit Loan Transaction {tx.sourceFilename ? `(${tx.sourceFilename})` : ''}
                                  </strong>
                                  {(() => {
                                    const liveEst = estimateCurrentLoanBalance({
                                      status: editLoanForm.status || 'funded',
                                      isActiveLoan: Boolean(editLoanForm.isActiveLoan),
                                      loanCategory:
                                        (editLoanForm.loanCategory as LoanCategory) ||
                                        tx.loanCategory ||
                                        'Fixed',
                                      loanAmount: editLoanForm.loanAmount ?? null,
                                      rate: editLoanForm.rate ?? null,
                                      piPayment: editLoanForm.piPayment ?? null,
                                      fundDate: editLoanForm.fundDate || '',
                                      program: editLoanForm.program || '',
                                    });
                                    if (!liveEst) return null;
                                    return (
                                      <span
                                        title={`${liveEst.paymentsMade} payments since ${liveEst.firstPaymentDate} · ${liveEst.scheduleLabel} · assumes no extra principal`}
                                        style={{
                                          ...crmStyles.badge,
                                          background: liveEst.armResetPassed ? '#FEF3C7' : '#CCFBF1',
                                          color: liveEst.armResetPassed ? '#92400E' : '#0F766E',
                                          fontSize: '0.74rem',
                                        }}
                                      >
                                        Est. Current Bal: {fmtCurrency(liveEst.balance)} ({liveEst.scheduleLabel}
                                        {liveEst.armResetPassed ? ' · ARM reset?' : ''})
                                      </span>
                                    );
                                  })()}
                                </div>
                                <span style={{ fontSize: '0.76rem', color: '#78350F' }}>
                                  Edit loan details below and click &ldquo;Save Changes&rdquo; to save immediately.
                                </span>
                              </div>
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.55rem' }}>
                                <div>
                                  <label style={crmStyles.label}>Status</label>
                                  <select
                                    style={{ ...crmStyles.select, width: '100%' }}
                                    value={editLoanForm.status || 'funded'}
                                    onChange={(e) => {
                                      const nextStatus = e.target.value as CrmTransaction['status'];
                                      setEditLoanForm({
                                        ...editLoanForm,
                                        status: nextStatus,
                                        isActiveLoan:
                                          nextStatus === 'funded' || nextStatus === 'outside_lender'
                                            ? editLoanForm.isActiveLoan ?? true
                                            : false,
                                      });
                                    }}
                                  >
                                    <option value="funded">Funded (Insider Mortgage)</option>
                                    <option value="outside_lender">Outside Lender (Held Elsewhere)</option>
                                    <option value="unfunded_cancelled">Unfunded / Cancelled</option>
                                  </select>
                                </div>
                                <div>
                                  <label style={crmStyles.label}>Fund Date</label>
                                  <input
                                    type="date"
                                    autoFocus
                                    style={{
                                      ...crmStyles.input,
                                      borderColor: editLoanForm.status === 'funded' && !editLoanForm.fundDate ? '#D97706' : '#CBD5E1',
                                    }}
                                    value={editLoanForm.fundDate || ''}
                                    onChange={(e) =>
                                      setEditLoanForm({ ...editLoanForm, fundDate: e.target.value })
                                    }
                                  />
                                </div>
                                <div>
                                  <label style={crmStyles.label}>App Date</label>
                                  <input
                                    type="date"
                                    style={crmStyles.input}
                                    value={editLoanForm.applicationDate || ''}
                                    onChange={(e) =>
                                      setEditLoanForm({ ...editLoanForm, applicationDate: e.target.value })
                                    }
                                  />
                                </div>
                                <div>
                                  <label style={crmStyles.label}>Loan Amount ($)</label>
                                  <NumericFormat
                                    style={crmStyles.input}
                                    thousandSeparator=","
                                    decimalScale={0}
                                    allowNegative={false}
                                    value={editLoanForm.loanAmount ?? ''}
                                    onValueChange={(v, src) => {
                                      if (src.source !== 'event') return;
                                      setEditLoanForm({
                                        ...editLoanForm,
                                        loanAmount: v.floatValue !== undefined ? v.floatValue : null,
                                      });
                                    }}
                                  />
                                </div>
                                <div>
                                  <label style={crmStyles.label}>Rate (%)</label>
                                  <NumericFormat
                                    style={crmStyles.input}
                                    decimalScale={3}
                                    fixedDecimalScale
                                    suffix="%"
                                    allowNegative={false}
                                    value={editLoanForm.rate ?? ''}
                                    onValueChange={(v, src) => {
                                      if (src.source !== 'event') return;
                                      setEditLoanForm({
                                        ...editLoanForm,
                                        rate: v.floatValue !== undefined ? v.floatValue : null,
                                      });
                                    }}
                                  />
                                </div>
                                <div>
                                  <label style={crmStyles.label}>P&amp;I Payment ($)</label>
                                  <NumericFormat
                                    style={crmStyles.input}
                                    thousandSeparator=","
                                    decimalScale={0}
                                    allowNegative={false}
                                    value={editLoanForm.piPayment ?? ''}
                                    onValueChange={(v, src) => {
                                      if (src.source !== 'event') return;
                                      setEditLoanForm({
                                        ...editLoanForm,
                                        piPayment: v.floatValue !== undefined ? v.floatValue : null,
                                      });
                                    }}
                                  />
                                </div>
                                <div>
                                  <label style={crmStyles.label}>Category</label>
                                  <select
                                    style={{ ...crmStyles.select, width: '100%' }}
                                    value={editLoanForm.loanCategory || 'Fixed'}
                                    onChange={(e) =>
                                      setEditLoanForm({
                                        ...editLoanForm,
                                        loanCategory: e.target.value as LoanCategory,
                                      })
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
                                    value={editLoanForm.program || ''}
                                    onChange={(e) =>
                                      setEditLoanForm({ ...editLoanForm, program: e.target.value })
                                    }
                                  />
                                </div>
                                <div>
                                  <label style={crmStyles.label}>Lender</label>
                                  <input
                                    style={crmStyles.input}
                                    value={editLoanForm.lender || ''}
                                    onChange={(e) =>
                                      setEditLoanForm({ ...editLoanForm, lender: e.target.value })
                                    }
                                  />
                                </div>
                                <div>
                                  <label style={crmStyles.label}>Lead Agent</label>
                                  <input
                                    style={crmStyles.input}
                                    value={editLoanForm.agent || ''}
                                    onChange={(e) =>
                                      setEditLoanForm({ ...editLoanForm, agent: e.target.value })
                                    }
                                  />
                                </div>
                                <div>
                                  <label style={crmStyles.label}>Appraised Value ($)</label>
                                  <NumericFormat
                                    style={crmStyles.input}
                                    thousandSeparator=","
                                    decimalScale={0}
                                    allowNegative={false}
                                    value={editLoanForm.appraisedValue ?? ''}
                                    onValueChange={(v, src) => {
                                      if (src.source !== 'event') return;
                                      setEditLoanForm({
                                        ...editLoanForm,
                                        appraisedValue: v.floatValue !== undefined ? v.floatValue : null,
                                      });
                                    }}
                                  />
                                </div>
                                <div>
                                  <label style={crmStyles.label}>Property</label>
                                  <select
                                    style={{ ...crmStyles.select, width: '100%' }}
                                    value={editLoanForm.propertyId || ''}
                                    onChange={(e) =>
                                      setEditLoanForm({ ...editLoanForm, propertyId: e.target.value })
                                    }
                                  >
                                    <option value="">Keep current address</option>
                                    {draft.properties.map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.street || p.city}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>

                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', marginTop: '0.7rem' }}>
                                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.82rem' }}>
                                  {(editLoanForm.status === 'funded' ||
                                    editLoanForm.status === 'outside_lender') && (
                                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600 }}>
                                      <input
                                        type="checkbox"
                                        checked={Boolean(editLoanForm.isActiveLoan)}
                                        onChange={(e) =>
                                          setEditLoanForm({ ...editLoanForm, isActiveLoan: e.target.checked })
                                        }
                                      />
                                      Active Current Loan
                                    </label>
                                  )}
                                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                    <input
                                      type="checkbox"
                                      checked={Boolean(editLoanForm.impounds)}
                                      onChange={(e) =>
                                        setEditLoanForm({ ...editLoanForm, impounds: e.target.checked })
                                      }
                                    />
                                    Impounds
                                  </label>
                                </div>
                                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                                  <button type="submit" style={crmStyles.btnPrimary} disabled={saving}>
                                    {saving ? 'Saving…' : 'Save Changes'}
                                  </button>
                                  <button
                                    type="button"
                                    style={crmStyles.btnSecondary}
                                    disabled={saving}
                                    onClick={() => setEditingLoanId(null)}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    style={crmStyles.btnDanger}
                                    disabled={saving}
                                    onClick={() => handleDeleteLoan(tx.id)}
                                  >
                                    Delete Loan
                                  </button>
                                </div>
                              </div>
                            </form>

                            {/* Compact Loan Notes Strip (synced with main Notes & Activity Log) */}
                            {(() => {
                              const txNotes = sortNotesNewestFirst(
                                (draft.notes || []).filter((n) => n.transactionId === tx.id)
                              );
                              return (
                                <div
                                  style={{
                                    marginTop: '0.75rem',
                                    paddingTop: '0.65rem',
                                    borderTop: '1px dashed #F59E0B',
                                  }}
                                >
                                  <div
                                    style={{
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      alignItems: 'center',
                                      flexWrap: 'wrap',
                                      gap: '0.4rem',
                                      marginBottom: '0.45rem',
                                    }}
                                  >
                                    <strong style={{ fontSize: '0.8rem', color: '#060A2D' }}>
                                      Loan Notes ({txNotes.length})
                                    </strong>
                                    <span style={{ fontSize: '0.73rem', color: '#78350F' }}>
                                      Saved automatically to Notes &amp; Activity Log with a link to this loan
                                    </span>
                                  </div>

                                  {txNotes.length > 0 && (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginBottom: '0.5rem' }}>
                                      {txNotes.map((n) => (
                                        <div
                                          key={n.id}
                                          style={{
                                            background: '#FFFFFF',
                                            border: '1px solid #E2E8F0',
                                            borderRadius: '7px',
                                            padding: '0.4rem 0.65rem',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'flex-start',
                                            gap: '0.5rem',
                                          }}
                                        >
                                          <div style={{ fontSize: '0.81rem', color: '#0F172A', flex: 1 }}>
                                            <span
                                              style={{
                                                ...crmStyles.badge,
                                                background: '#EEF2FF',
                                                color: '#1E3A8A',
                                                fontSize: '0.7rem',
                                                marginRight: '0.4rem',
                                              }}
                                            >
                                              {getNoteDisplayDate(n)}
                                            </span>
                                            <span style={{ whiteSpace: 'pre-wrap' }}>{n.text}</span>
                                            {(n.attachments || []).length > 0 && (
                                              <span style={{ display: 'inline-flex', gap: '0.3rem', flexWrap: 'wrap', marginLeft: '0.45rem' }}>
                                                {n.attachments!.map((att) => (
                                                  <button
                                                    key={att.id}
                                                    type="button"
                                                    onClick={() =>
                                                      openNoteAttachment(att).catch((e) =>
                                                        setError(e instanceof Error ? e.message : 'Could not open attachment.')
                                                      )
                                                    }
                                                    style={{
                                                      background: '#F8FAFC',
                                                      border: '1px solid #CBD5E1',
                                                      borderRadius: '5px',
                                                      padding: '0.08rem 0.4rem',
                                                      fontSize: '0.72rem',
                                                      color: '#0369A1',
                                                      fontWeight: 600,
                                                      cursor: 'pointer',
                                                    }}
                                                  >
                                                    📎 {att.name}
                                                  </button>
                                                ))}
                                              </span>
                                            )}
                                          </div>
                                          <button
                                            type="button"
                                            disabled={loanNoteBusy}
                                            onClick={() => handleDeleteLoanNote(n)}
                                            style={{
                                              background: 'none',
                                              border: 'none',
                                              color: '#94A3B8',
                                              cursor: 'pointer',
                                              fontSize: '0.72rem',
                                            }}
                                          >
                                            Delete
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {/* Compact 1-row quick composer */}
                                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                    <input
                                      type="date"
                                      style={{ ...crmStyles.input, width: '142px', padding: '0.36rem 0.45rem', fontSize: '0.8rem' }}
                                      value={loanNoteDate}
                                      onChange={(e) => setLoanNoteDate(e.target.value)}
                                    />
                                    <input
                                      style={{ ...crmStyles.input, flex: '1 1 240px', padding: '0.38rem 0.6rem', fontSize: '0.82rem' }}
                                      placeholder="Add note for this loan (e.g. lender credit, buydown, prepay terms, lock notes)…"
                                      value={loanNoteText}
                                      onChange={(e) => setLoanNoteText(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleAddLoanNote(tx);
                                        }
                                      }}
                                    />
                                    <input
                                      ref={loanNoteFileRef}
                                      type="file"
                                      multiple
                                      style={{ display: 'none' }}
                                      onChange={(e) => {
                                        const files = Array.from(e.target.files || []);
                                        if (files.length) setLoanNoteFiles((prev) => [...prev, ...files]);
                                        if (loanNoteFileRef.current) loanNoteFileRef.current.value = '';
                                      }}
                                    />
                                    <button
                                      type="button"
                                      style={{ ...crmStyles.btnSecondary, padding: '0.36rem 0.6rem', fontSize: '0.78rem' }}
                                      onClick={() => loanNoteFileRef.current?.click()}
                                    >
                                      📎 Attach{loanNoteFiles.length ? ` (${loanNoteFiles.length})` : ''}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={loanNoteBusy}
                                      style={{ ...crmStyles.btnPrimary, padding: '0.38rem 0.7rem', fontSize: '0.78rem' }}
                                      onClick={() => handleAddLoanNote(tx)}
                                    >
                                      {loanNoteBusy ? 'Saving…' : '+ Add Loan Note'}
                                    </button>
                                  </div>

                                  {loanNoteFiles.length > 0 && (
                                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: '0.4rem' }}>
                                      {loanNoteFiles.map((f, idx) => (
                                        <span
                                          key={`${f.name}-${idx}`}
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.3rem',
                                            padding: '0.14rem 0.45rem',
                                            borderRadius: '999px',
                                            background: '#EEF2FF',
                                            color: '#1E3A8A',
                                            fontSize: '0.72rem',
                                            fontWeight: 600,
                                          }}
                                        >
                                          📎 {f.name} ({formatFileSize(f.size)})
                                          <button
                                            type="button"
                                            style={{ background: 'none', border: 'none', color: '#B91C1C', cursor: 'pointer', padding: 0, fontWeight: 700 }}
                                            onClick={() => setLoanNoteFiles((prev) => prev.filter((_, i) => i !== idx))}
                                          >
                                            ✕
                                          </button>
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </td>
                        </tr>
                      )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FINANCIALS (Box 3 Assets Overview & Box 4 Non-Real-Estate Liabilities) */}
      {tab === 'financials' && (
        <ContactFinancialsTab
          contact={draft}
          onChangeFinancials={(nextFinancials) =>
            updateDraft((prev) => ({ ...prev, financials: nextFinancials }))
          }
        />
      )}

      {/* TAB 4: CONNECTIONS & REFERRAL TREE (2 compact unified cards) */}
      {tab === 'connections' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
          {/* CARD 1: UNIFIED FAMILY WEB + ADD CLIENT TO FAMILY + NON-CLIENT FAMILY */}
          <div style={{ ...crmStyles.card, padding: '0.9rem 1rem', borderLeft: '4px solid #0369A1' }}>
            {/* Row 1: Family Group + Role + View Full Web button (compact natural widths) */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '0.6rem' }}>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.6rem', flexWrap: 'wrap' }}>
                <div>
                  <label style={crmStyles.label}>Family Group</label>
                  <input
                    list="crm-family-groups-list"
                    style={{ ...crmStyles.input, width: '210px', padding: '0.38rem 0.55rem', fontSize: '0.86rem' }}
                    placeholder="e.g. LB Bishop Family"
                    value={draft.familyGroup || ''}
                    onChange={(e) => updateDraft((p) => ({ ...p, familyGroup: e.target.value }))}
                  />
                  <datalist id="crm-family-groups-list">
                    {existingFamilyGroups.map((fg) => (
                      <option key={fg} value={fg} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label style={crmStyles.label}>Role in Family</label>
                  <input
                    style={{ ...crmStyles.input, width: '155px', padding: '0.38rem 0.55rem', fontSize: '0.86rem' }}
                    placeholder="Parents, Son, Daughter"
                    value={draft.familyRole || ''}
                    onChange={(e) => updateDraft((p) => ({ ...p, familyRole: e.target.value }))}
                  />
                </div>
              </div>

              {draft.familyGroup?.trim() && (
                <button
                  type="button"
                  style={{ ...crmStyles.btnPrimary, padding: '0.4rem 0.8rem', fontSize: '0.82rem' }}
                  onClick={() => setShowFamilyModal(true)}
                >
                  👨‍👩‍👧‍👦 View Full &ldquo;{draft.familyGroup.trim()}&rdquo; Web
                </button>
              )}
            </div>

            {/* Row 2: Inline "+ Add Existing Client to Family" (no need to visit each kid's record!) */}
            {draft.familyGroup?.trim() && (
              <div
                style={{
                  marginTop: '0.65rem',
                  paddingTop: '0.6rem',
                  borderTop: '1px solid #E2E8F0',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0369A1' }}>
                  + Add client to &ldquo;{draft.familyGroup.trim()}&rdquo;:
                </span>
                <input
                  style={{ ...crmStyles.input, width: '175px', padding: '0.32rem 0.5rem', fontSize: '0.82rem' }}
                  placeholder="Search client name…"
                  value={famAddSearch}
                  onChange={(e) => setFamAddSearch(e.target.value)}
                />
                <select
                  style={{ ...crmStyles.select, width: '215px', padding: '0.32rem 0.45rem', fontSize: '0.82rem' }}
                  value={famAddTargetId}
                  onChange={(e) => setFamAddTargetId(e.target.value)}
                >
                  <option value="">Select client ({famAddCandidates.length})…</option>
                  {famAddCandidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.displayName} ({c.fundedCount} funded)
                    </option>
                  ))}
                </select>
                <input
                  style={{ ...crmStyles.input, width: '130px', padding: '0.32rem 0.5rem', fontSize: '0.82rem' }}
                  placeholder="Role (e.g. Son)"
                  value={famAddRole}
                  onChange={(e) => setFamAddRole(e.target.value)}
                />
                <button
                  type="button"
                  disabled={famAddBusy || !famAddTargetId}
                  style={{ ...crmStyles.btnPrimary, padding: '0.34rem 0.65rem', fontSize: '0.78rem' }}
                  onClick={handleAddExistingToFamilyGroup}
                >
                  {famAddBusy ? 'Adding…' : 'Add to Family'}
                </button>
              </div>
            )}

            {/* Row 3: Other Client Records already in this Family Group */}
            {sameFamilyEntries.length > 0 && (
              <div style={{ marginTop: '0.55rem', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#475569' }}>
                  Client records in family ({sameFamilyEntries.length}):
                </span>
                {sameFamilyEntries.map((fe) => (
                  <button
                    key={fe.id}
                    type="button"
                    onClick={() => requestLeave(() => onNavigateContact(fe.id))}
                    style={{
                      padding: '0.22rem 0.55rem',
                      borderRadius: '7px',
                      border: '1px solid #BAE6FD',
                      background: '#F0F9FF',
                      color: '#0369A1',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {fe.displayName}
                    {fe.familyRole ? ` (${fe.familyRole})` : ''} · {fe.fundedCount} funded →
                  </button>
                ))}
              </div>
            )}

            {/* Row 4: Non-Client Family Roster tucked neatly inside the same Family card */}
            <div style={{ marginTop: '0.65rem', paddingTop: '0.6rem', borderTop: '1px dashed #CBD5E1' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                <div style={{ fontSize: '0.84rem' }}>
                  <strong style={{ color: '#060A2D' }}>
                    Non-Client Family Members ({(draft.extendedFamily || []).length})
                  </strong>
                  {(draft.extendedFamily || []).length === 0 && !addingExtFamily && (
                    <span style={{ fontSize: '0.78rem', color: '#64748B', marginLeft: '0.45rem' }}>
                      Kids, siblings, or parents not yet clients
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  style={{
                    ...(addingExtFamily ? crmStyles.btnSecondary : crmStyles.btnSecondary),
                    padding: '0.26rem 0.6rem',
                    fontSize: '0.78rem',
                  }}
                  onClick={() => {
                    if (addingExtFamily) {
                      setAddingExtFamily(false);
                      setEditingExtFamilyId(null);
                    } else {
                      setEditingExtFamilyId(null);
                      setExtFamilyForm({
                        name: '',
                        relationship: 'Son',
                        dob: '',
                        phone: '',
                        email: '',
                        notes: '',
                      });
                      setAddingExtFamily(true);
                    }
                  }}
                >
                  {addingExtFamily ? 'Close' : '+ Add Non-Client Member'}
                </button>
              </div>

              {addingExtFamily && (
                <form
                  onSubmit={handleSaveExtFamilyMember}
                  style={{
                    marginTop: '0.55rem',
                    padding: '0.65rem',
                    background: '#FFFBEB',
                    border: '1px solid #FDE68A',
                    borderRadius: '8px',
                  }}
                >
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    <div>
                      <label style={crmStyles.label}>Full Name</label>
                      <input
                        style={{ ...crmStyles.input, width: '165px', padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                        placeholder="e.g. Arjun Patel"
                        value={extFamilyForm.name}
                        onChange={(e) => setExtFamilyForm({ ...extFamilyForm, name: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <label style={crmStyles.label}>Relationship</label>
                      <select
                        style={{ ...crmStyles.select, width: '130px', padding: '0.35rem 0.45rem', fontSize: '0.82rem' }}
                        value={extFamilyForm.relationship}
                        onChange={(e) =>
                          setExtFamilyForm({ ...extFamilyForm, relationship: e.target.value })
                        }
                      >
                        {EXTENDED_FAMILY_RELATIONSHIPS.map((rel) => (
                          <option key={rel} value={rel}>
                            {rel}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={crmStyles.label}>Birthdate</label>
                      <input
                        type="date"
                        style={{ ...crmStyles.input, width: '142px', padding: '0.33rem 0.45rem', fontSize: '0.82rem' }}
                        value={extFamilyForm.dob}
                        onChange={(e) => setExtFamilyForm({ ...extFamilyForm, dob: e.target.value })}
                      />
                    </div>
                    <div>
                      <label style={crmStyles.label}>Phone</label>
                      <input
                        style={{ ...crmStyles.input, width: '130px', padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                        placeholder="858-555-0199"
                        value={extFamilyForm.phone}
                        onChange={(e) => setExtFamilyForm({ ...extFamilyForm, phone: e.target.value })}
                      />
                    </div>
                    <div>
                      <label style={crmStyles.label}>Email</label>
                      <input
                        style={{ ...crmStyles.input, width: '175px', padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                        placeholder="name@example.com"
                        value={extFamilyForm.email}
                        onChange={(e) => setExtFamilyForm({ ...extFamilyForm, email: e.target.value })}
                      />
                    </div>
                    <div style={{ flex: '1 1 200px' }}>
                      <label style={crmStyles.label}>Notes</label>
                      <input
                        style={{ ...crmStyles.input, padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                        placeholder="e.g. Graduating UCSD 2027 — future buyer"
                        value={extFamilyForm.notes}
                        onChange={(e) => setExtFamilyForm({ ...extFamilyForm, notes: e.target.value })}
                      />
                    </div>
                    <button type="submit" style={{ ...crmStyles.btnPrimary, padding: '0.38rem 0.7rem', fontSize: '0.8rem' }}>
                      {editingExtFamilyId ? 'Update' : 'Add'}
                    </button>
                  </div>
                </form>
              )}

              {(draft.extendedFamily || []).length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.5rem' }}>
                  {draft.extendedFamily!.map((ef) => {
                    const age = computeAge(ef.dob);
                    return (
                      <div
                        key={ef.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '0.45rem',
                          padding: '0.42rem 0.65rem',
                          background: '#FFFBEB',
                          border: '1px solid #FDE68A',
                          borderRadius: '7px',
                        }}
                      >
                        <div style={{ fontSize: '0.82rem' }}>
                          <strong style={{ color: '#060A2D' }}>{ef.name}</strong>{' '}
                          <span style={{ ...crmStyles.badge, background: '#FEF3C7', color: '#92400E', marginLeft: '0.2rem' }}>
                            {ef.relationship || 'Relative'}
                          </span>
                          {ef.dob && (
                            <span style={{ color: '#475569', fontSize: '0.78rem', marginLeft: '0.4rem' }}>
                              DOB: {ef.dob}
                              {age !== null ? ` (Age ${age})` : ''}
                            </span>
                          )}
                          {(ef.phone || ef.email) && (
                            <span style={{ color: '#475569', fontSize: '0.78rem', marginLeft: '0.4rem' }}>
                              · {[ef.phone, ef.email].filter(Boolean).join(' · ')}
                            </span>
                          )}
                          {ef.notes && (
                            <span style={{ color: '#64748B', fontSize: '0.78rem', marginLeft: '0.45rem' }}>
                              — {ef.notes}
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            disabled={promotingExtId === ef.id}
                            style={{ ...crmStyles.btnPrimary, padding: '0.2rem 0.5rem', fontSize: '0.74rem' }}
                            onClick={() => handlePromoteExtFamilyMember(ef)}
                          >
                            {promotingExtId === ef.id ? 'Creating…' : 'Promote to Client →'}
                          </button>
                          <button
                            type="button"
                            style={{ ...crmStyles.btnSecondary, padding: '0.2rem 0.45rem', fontSize: '0.74rem' }}
                            onClick={() => {
                              setEditingExtFamilyId(ef.id);
                              setExtFamilyForm({
                                name: ef.name,
                                relationship: ef.relationship || 'Son',
                                dob: ef.dob || '',
                                phone: ef.phone || '',
                                email: ef.email || '',
                                notes: ef.notes || '',
                              });
                              setAddingExtFamily(true);
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            style={{ ...crmStyles.btnDanger, padding: '0.2rem 0.45rem', fontSize: '0.74rem' }}
                            onClick={() => {
                              if (!window.confirm(`Remove "${ef.name}" from Non-Client Family Members?`)) return;
                              updateDraft((p) => ({
                                ...p,
                                extendedFamily: (p.extendedFamily || []).filter((x) => x.id !== ef.id),
                              }));
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* CARD 2: UNIFIED CONNECTIONS, REFERRALS & ADVISORS (merges Rollup + Add + List) */}
          <div style={{ ...crmStyles.card, padding: '0.9rem 1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.6rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <h4 style={{ margin: 0, color: '#060A2D' }}>
                  Connections, Referrals &amp; Advisors ({(draft.connections || []).length})
                </h4>
                <span style={{ ...crmStyles.badge, background: '#F0FDF4', color: '#166534' }}>
                  Referred {referralRollup.referredHouseholds} household{referralRollup.referredHouseholds === 1 ? '' : 's'} · {referralRollup.referredFundedLoans} funded
                </span>
                {referralRollup.partnerClients > 0 && (
                  <span style={{ ...crmStyles.badge, background: '#E0F2FE', color: '#0369A1' }}>
                    Partner on {referralRollup.partnerClients} client{referralRollup.partnerClients === 1 ? '' : 's'} ({referralRollup.partnerFundedLoans} funded)
                  </span>
                )}
              </div>
              <span style={{ fontSize: '0.75rem', color: '#64748B' }}>
                Syncs both directions automatically
              </span>
            </div>

            {/* Compact single-row Connect bar */}
            <form
              onSubmit={handleAddConnection}
              style={{
                display: 'flex',
                gap: '0.45rem',
                flexWrap: 'wrap',
                alignItems: 'flex-end',
                paddingBottom: '0.7rem',
                borderBottom: '1px solid #E2E8F0',
              }}
            >
              <div>
                <label style={crmStyles.label}>Search contact</label>
                <input
                  style={{ ...crmStyles.input, width: '175px', padding: '0.36rem 0.5rem', fontSize: '0.82rem' }}
                  placeholder="Name, email, firm…"
                  value={connSearch}
                  onChange={(e) => setConnSearch(e.target.value)}
                />
              </div>
              <div>
                <label style={crmStyles.label}>Match ({connCandidates.length})</label>
                <select
                  style={{ ...crmStyles.select, width: '215px', padding: '0.36rem 0.45rem', fontSize: '0.82rem' }}
                  value={connTargetId}
                  onChange={(e) => setConnTargetId(e.target.value)}
                  required
                >
                  <option value="">Select contact…</option>
                  {connCandidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.displayName} {c.company ? `(${c.company})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={crmStyles.label}>Relationship</label>
                <select
                  style={{ ...crmStyles.select, width: '175px', padding: '0.36rem 0.45rem', fontSize: '0.82rem' }}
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
              <div style={{ flex: '1 1 160px', maxWidth: '240px' }}>
                <label style={crmStyles.label}>Note (optional)</label>
                <input
                  style={{ ...crmStyles.input, padding: '0.36rem 0.5rem', fontSize: '0.82rem' }}
                  placeholder="e.g. CPA, Realtor, Referral"
                  value={connNote}
                  onChange={(e) => setConnNote(e.target.value)}
                />
              </div>
              <button
                type="submit"
                style={{ ...crmStyles.btnPrimary, padding: '0.38rem 0.7rem', fontSize: '0.8rem' }}
                disabled={connBusy || !connTargetId}
              >
                {connBusy ? 'Linking…' : 'Link'}
              </button>
              <button
                type="button"
                style={{
                  ...(connSearch.trim() && connCandidates.length === 0
                    ? crmStyles.btnAccent
                    : crmStyles.btnSecondary),
                  padding: '0.38rem 0.65rem',
                  fontSize: '0.8rem',
                }}
                disabled={connBusy}
                onClick={() => (connCreating ? setConnCreating(false) : openCreateConnectionForm())}
              >
                {connCreating
                  ? 'Cancel'
                  : connSearch.trim() && connCandidates.length === 0
                  ? `+ Create "${connSearch.trim()}"`
                  : '+ New Contact'}
              </button>
            </form>

            {connCreating && (
              <div
                style={{
                  marginTop: '0.65rem',
                  padding: '0.75rem',
                  background: '#F8FAFC',
                  border: '1px solid #CBD5E1',
                  borderRadius: '8px',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '0.84rem', color: '#060A2D', marginBottom: '0.5rem' }}>
                  Create New Contact &amp; Link as &ldquo;
                  {CONNECTION_TYPE_OPTIONS.find((o) => o.value === connType)?.label || connType}&rdquo;
                </div>
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  <div>
                    <label style={crmStyles.label}>First Name</label>
                    <input
                      style={{ ...crmStyles.input, width: '135px', padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                      value={connNewForm.firstName}
                      onChange={(e) => setConnNewForm({ ...connNewForm, firstName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={crmStyles.label}>Last Name</label>
                    <input
                      style={{ ...crmStyles.input, width: '135px', padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                      value={connNewForm.lastName}
                      onChange={(e) => setConnNewForm({ ...connNewForm, lastName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={crmStyles.label}>Role</label>
                    <select
                      style={{ ...crmStyles.select, width: '165px', padding: '0.35rem 0.45rem', fontSize: '0.82rem' }}
                      value={connNewForm.role}
                      onChange={(e) =>
                        setConnNewForm({ ...connNewForm, role: e.target.value as ContactRole })
                      }
                    >
                      {CONTACT_ROLE_OPTIONS.map((ro) => (
                        <option key={ro.value} value={ro.value}>
                          {ro.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={crmStyles.label}>Company</label>
                    <input
                      style={{ ...crmStyles.input, width: '150px', padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                      placeholder="Compass, CPA…"
                      value={connNewForm.company}
                      onChange={(e) => setConnNewForm({ ...connNewForm, company: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={crmStyles.label}>Phone</label>
                    <input
                      style={{ ...crmStyles.input, width: '125px', padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                      value={connNewForm.phone}
                      onChange={(e) => setConnNewForm({ ...connNewForm, phone: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={crmStyles.label}>Email</label>
                    <input
                      style={{ ...crmStyles.input, width: '175px', padding: '0.35rem 0.5rem', fontSize: '0.82rem' }}
                      value={connNewForm.email}
                      onChange={(e) => setConnNewForm({ ...connNewForm, email: e.target.value })}
                    />
                  </div>
                  <button
                    type="button"
                    style={{ ...crmStyles.btnPrimary, padding: '0.38rem 0.7rem', fontSize: '0.8rem' }}
                    disabled={connBusy}
                    onClick={handleCreateAndLinkConnection}
                  >
                    {connBusy ? 'Saving…' : 'Save & Link'}
                  </button>
                </div>
              </div>
            )}

            {/* Linked Connections List (compact rows) */}
            {(draft.connections || []).length === 0 ? (
              <div style={{ color: '#64748B', fontSize: '0.84rem', marginTop: '0.65rem' }}>
                No connections linked yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.65rem' }}>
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
                        gap: '0.45rem',
                        padding: '0.45rem 0.7rem',
                        border: '1px solid #E2E8F0',
                        borderRadius: '7px',
                      }}
                    >
                      <div style={{ fontSize: '0.86rem' }}>
                        <button
                          type="button"
                          onClick={() => requestLeave(() => onNavigateContact(conn.targetContactId))}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            color: '#0369A1',
                            fontWeight: 700,
                            fontSize: '0.9rem',
                            cursor: 'pointer',
                            textDecoration: 'underline',
                          }}
                        >
                          {target?.displayName || conn.targetDisplayName}
                        </button>{' '}
                        <span style={{ ...crmStyles.badge, background: '#EEF2FF', color: '#1E3A8A', marginLeft: '0.3rem' }}>
                          {relLabel}
                        </span>
                        {target && (
                          <span style={{ fontSize: '0.78rem', color: '#64748B', marginLeft: '0.4rem' }}>
                            ({target.fundedCount} funded{target.company ? ` · ${target.company}` : ''})
                          </span>
                        )}
                        {conn.note && (
                          <span style={{ fontSize: '0.8rem', color: '#475569', marginLeft: '0.45rem' }}>
                            — {conn.note}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        style={{ ...crmStyles.btnDanger, padding: '0.2rem 0.5rem', fontSize: '0.74rem' }}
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

      {/* TAB 5: BACK-DATABLE NOTES, ATTACHMENTS & ACTIVITY */}
      {tab === 'notes' && (
        <NotesLogSection
          contactId={draft.id}
          notes={draft.notes || []}
          transactions={draft.transactions || []}
          properties={draft.properties || []}
          userEmail={userEmail}
          userName={userName}
          isOwner={isOwner}
          title="Notes & Activity Log"
          placeholder="Add call notes, refinance ideas, HELOC discussion, family updates…"
          onJumpToTransaction={handleJumpToTransaction}
          onJumpToProperty={handleJumpToProperty}
          onPersistNotes={handlePersistNotes}
        />
      )}
      </>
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
      {/* FAMILY WEB MODAL */}
      {showFamilyModal && draft.familyGroup?.trim() && (
        <FamilyWebModal
          familyGroup={draft.familyGroup.trim()}
          allEntries={allEntries}
          currentContact={draft}
          userEmail={userEmail}
          onClose={() => setShowFamilyModal(false)}
          onOpenContact={(id) => requestLeave(() => onNavigateContact(id))}
          onPromoted={(updatedSource) => {
            if (updatedSource.id === draft.id) {
              setDraft(updatedSource);
              setDirty(false);
            }
            onDirectoryRefresh();
          }}
        />
      )}

      {/* FLOATING QUICK-SAVE BUTTON (stacked cleanly right above the CRM Help button) */}
      <button
        type="button"
        disabled={saving}
        onClick={handleSave}
        title={dirty ? 'Save all unsaved changes to Firestore' : 'All changes are saved'}
        style={{
          position: 'fixed',
          right: '1.25rem',
          bottom: '4.6rem',
          zIndex: 900,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          padding: '0.6rem 1.05rem',
          borderRadius: '999px',
          border: dirty ? '2px solid #FDE68A' : '2px solid #CBD5E1',
          background: dirty ? '#B45309' : '#FFFFFF',
          color: dirty ? '#FFFFFF' : '#166534',
          fontWeight: 700,
          fontSize: '0.86rem',
          cursor: saving ? 'wait' : 'pointer',
          boxShadow: dirty
            ? '0 10px 26px rgba(180, 83, 9, 0.38)'
            : '0 6px 18px rgba(15, 23, 42, 0.14)',
        }}
      >
        {saving ? 'Saving…' : dirty ? 'Save Changes *' : '✓ Saved'}
      </button>

      {/* PER-BORROWER REVIEW LINK MODAL */}
      {reviewLinkMemberId && (() => {
        const targetMember = (draft.members || []).find((m) => m.id === reviewLinkMemberId);
        if (!targetMember) return null;
        return (
          <ReviewLinkModal
            contact={draft}
            member={targetMember}
            onClose={() => setReviewLinkMemberId(null)}
            onLogSentActivity={async ({
              borrowerFullName,
              loanOfficer,
              loanType,
              url,
              channel,
            }) => {
              const nowIso = new Date().toISOString();
              const actionLabel =
                channel === 'email'
                  ? 'Drafted review invite email'
                  : channel === 'sms'
                  ? 'Copied review invite text/SMS'
                  : 'Copied review bot link';
              const newNote: CrmNote = {
                id: makeId('note'),
                text: `${actionLabel} for ${borrowerFullName} (${loanOfficer} · ${loanType}).`,
                noteDate: nowIso.slice(0, 10),
                externalUrl: url,
                externalLabel: 'Personalized Review Bot Link',
                authorEmail: userEmail,
                authorName: userName || userEmail,
                createdAt: nowIso,
              };
              const nextNotes = sortNotesNewestFirst([newNote, ...(draft.notes || [])]);
              await handlePersistNotes(
                nextNotes,
                `Logged review invite for ${borrowerFullName} in Notes & Activity.`
              );
            }}
          />
        );
      })()}

      {/* UNSAVED CHANGES MODAL (Save & Continue / Discard / Cancel) */}
      {pendingLeaveAction && (
        <div style={crmStyles.modalBackdrop} onClick={() => setPendingLeaveAction(null)}>
          <div
            style={{ ...crmStyles.modalBox, maxWidth: '460px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ marginTop: 0, color: '#060A2D' }}>Unsaved Changes</h3>
            <p style={{ fontSize: '0.9rem', color: '#475569', lineHeight: 1.5, marginBottom: '1.25rem' }}>
              You have unsaved changes on{' '}
              <strong>{draft.displayName || 'this contact'}</strong>. Would you like to save
              before leaving?
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                style={crmStyles.btnSecondary}
                disabled={saving}
                onClick={() => setPendingLeaveAction(null)}
              >
                Stay
              </button>
              <button
                type="button"
                style={crmStyles.btnDanger}
                disabled={saving}
                onClick={() => {
                  const action = pendingLeaveAction;
                  setPendingLeaveAction(null);
                  setDirty(false);
                  action();
                }}
              >
                Discard
              </button>
              <button
                type="button"
                style={crmStyles.btnPrimary}
                disabled={saving}
                onClick={async () => {
                  const action = pendingLeaveAction;
                  const ok = await handleSave();
                  if (ok) {
                    setPendingLeaveAction(null);
                    action();
                  }
                }}
              >
                {saving ? 'Saving…' : 'Save & Continue'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
