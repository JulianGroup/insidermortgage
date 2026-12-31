'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { NumericFormat } from 'react-number-format';
import AdminGuard from '../AdminGuard';
import { useAdminAuth } from '../AuthContext';
import { VAULT_AUTO_LOCK_MS, type UnlockedVault } from '../../lib/crmCrypto';
import {
  buildAllEmailsCsv,
  buildSafeContactsCsv,
  bulkSetContactStatus,
  loadAllContacts,
  loadContact,
  loadCrmMeta,
  loadDirectoryIndex,
  loadWebsiteLeads,
  mergeHouseholds,
  saveContact,
  subscribeDirectoryIndex,
} from '../../lib/crmService';
import {
  CONTACT_ROLE_OPTIONS,
  DEFAULT_HOBBIES,
  createEmptyContact,
  isAge55Plus,
  type ContactRole,
  type CrmContact,
  type CrmIndexEntry,
  type CrmMetaDoc,
  type WebsiteLead,
} from '../../lib/crmTypes';
import { crmStyles, fmtRate } from './crmStyles';
import SsnVaultModal from './SsnVaultModal';
import PointImportModal from './PointImportModal';
import ContactDetailView from './ContactDetailView';
import WebsiteLeadsTab from './WebsiteLeadsTab';
import BulkCleanupTab from './BulkCleanupTab';
import FamilyWebModal from './FamilyWebModal';
import CrmHelpDrawer from './CrmHelpDrawer';
import type { HelpActionDef, HelpScreenContext } from './crmHelpKnowledge';

type MainTab = 'directory' | 'leads' | 'cleanup';
type SmartFilter =
  | 'wip'
  | 'active'
  | 'clients'
  | 'partners'
  | 'rate_watch'
  | 'age_55'
  | 'arm_heloc'
  | 'ins_renewal'
  | 'follow_ups'
  | 'needs_review'
  | 'archived';

const PAGE_SIZE = 50;

function ContactsWorkspace() {
  const { user, profile, isOwner, logout } = useAdminAuth();

  // Enforce Option 1 MFA: Google Sign-In required for Contact Database
  // Verify actual ID token signInProvider to match firestore.rules exactly
  const [isGoogleProvider, setIsGoogleProvider] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    if (!user) {
      setIsGoogleProvider(false);
      return;
    }
    if (typeof user.getIdTokenResult === 'function') {
      user
        .getIdTokenResult()
        .then((res: { signInProvider?: string | null }) => {
          if (active) setIsGoogleProvider(res?.signInProvider === 'google.com');
        })
        .catch(() => {
          if (active) {
            const providers = (user.providerData || []).map((p: { providerId?: string }) => p.providerId);
            setIsGoogleProvider(providers.includes('google.com'));
          }
        });
    } else {
      const providers = (user.providerData || []).map((p: { providerId?: string }) => p.providerId);
      setIsGoogleProvider(providers.includes('google.com'));
    }
    return () => {
      active = false;
    };
  }, [user]);

  const [mainTab, setMainTab] = useState<MainTab>('directory');
  const [entries, setEntries] = useState<CrmIndexEntry[]>([]);
  const [meta, setMeta] = useState<CrmMetaDoc>({ customHobbies: [], customTags: [], totalShards: 10 });
  const [leads, setLeads] = useState<WebsiteLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [error, setError] = useState('');

  // Selected contact detail view
  const [selectedContact, setSelectedContact] = useState<CrmContact | null>(null);
  const [loadingContact, setLoadingContact] = useState(false);

  // Filters (default to WIP — Work in Progress)
  const [smartFilter, setSmartFilter] = useState<SmartFilter>('wip');
  const [search, setSearch] = useState('');
  const [agentFilter, setAgentFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [hobbyFilter, setHobbyFilter] = useState('all');
  const [minRateWatch, setMinRateWatch] = useState<number>(6.25);
  const [includeUnfundedOnly, setIncludeUnfundedOnly] = useState(false);
  const [page, setPage] = useState(1);

  // Multi-select for quick bulk archive / merge
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [exportingEmails, setExportingEmails] = useState(false);
  const [exportStatusMsg, setExportStatusMsg] = useState('');
  const [ownerMenuOpen, setOwnerMenuOpen] = useState(false);
  const ownerMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!ownerMenuOpen) return;
    const onOutside = (ev: MouseEvent) => {
      if (ownerMenuRef.current && !ownerMenuRef.current.contains(ev.target as Node)) {
        setOwnerMenuOpen(false);
      }
    };
    const onEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOwnerMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [ownerMenuOpen]);

  // Modals & SSN Vault (kept strictly in JS memory with idle auto-lock)
  const [vault, setVault] = useState<UnlockedVault | null>(null);
  const [vaultModalOpen, setVaultModalOpen] = useState(false);
  const [vaultModalMode, setVaultModalMode] = useState<'unlock' | 'create'>('unlock');
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [familyWebModalGroup, setFamilyWebModalGroup] = useState<string | null>(null);
  const [backRequestTick, setBackRequestTick] = useState(0);
  const [detailContext, setDetailContext] = useState<
    'people' | 'financials' | 'properties' | 'loans' | 'connections' | 'notes' | 'vendor'
  >('people');
  const [helpCommand, setHelpCommand] = useState<{
    seq: number;
    type: 'tab' | 'viewMode';
    value: string;
  } | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  const defaultOwnerAgent = useMemo(() => {
    const em = (profile?.email || '').toLowerCase();
    if (em.includes('david') || em.includes('dsider')) return 'David Sider';
    return 'Rakesh Jain';
  }, [profile]);

  // Idle auto-lock timer for SSN Vault
  useEffect(() => {
    if (!vault) return;
    const touch = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('click', touch);
    window.addEventListener('keydown', touch);
    const interval = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current > VAULT_AUTO_LOCK_MS) {
        setVault(null);
      }
    }, 30_000);
    return () => {
      window.removeEventListener('click', touch);
      window.removeEventListener('keydown', touch);
      window.clearInterval(interval);
    };
  }, [vault]);

  const fetchAll = useCallback(async () => {
    if (isGoogleProvider !== true) {
      if (isGoogleProvider === false) setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [idx, metaDoc] = await Promise.all([loadDirectoryIndex(), loadCrmMeta()]);
      setEntries(idx);
      setMeta(metaDoc);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load Insider CRM. Ensure Firestore rules are deployed and you signed in with Google.'
      );
    } finally {
      setLoading(false);
    }
  }, [isGoogleProvider]);

  const fetchLeads = useCallback(async () => {
    if (isGoogleProvider !== true) return;
    setLeadsLoading(true);
    try {
      const list = await loadWebsiteLeads();
      setLeads(list);
    } catch {
      // ignore if leads empty
    } finally {
      setLeadsLoading(false);
    }
  }, [isGoogleProvider]);

  useEffect(() => {
    if (isGoogleProvider !== true) {
      if (isGoogleProvider === false) setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    // Real-time Firestore listener on all 10 directory shards so updates from
    // David or staff appear immediately without refreshing the browser.
    const unsubDirectory = subscribeDirectoryIndex(
      (idx) => {
        setEntries(idx);
        setLoading(false);
      },
      (err) => {
        setError(
          err.message ||
            'Could not load Insider CRM. Ensure Firestore rules are deployed and you signed in with Google.'
        );
        setLoading(false);
      }
    );

    loadCrmMeta()
      .then((metaDoc) => setMeta(metaDoc))
      .catch(() => {});
    fetchLeads();

    return () => {
      unsubDirectory();
    };
  }, [isGoogleProvider, fetchLeads]);

  // Support deep-linking from /admin/homebuyer-portal/ via ?contactId=<id>
  const deepLinkHandledRef = useRef(false);
  useEffect(() => {
    if (deepLinkHandledRef.current || isGoogleProvider !== true || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const targetId = params.get('contactId');
    if (targetId) {
      deepLinkHandledRef.current = true;
      openContactById(targetId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGoogleProvider]);

  const openContactById = async (id: string) => {
    setLoadingContact(true);
    setError('');
    try {
      const c = await loadContact(id);
      if (c) {
        setSelectedContact(c);
        setMainTab('directory');
      } else {
        setError('Contact record could not be found.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open contact.');
    } finally {
      setLoadingContact(false);
    }
  };

  const handleCreateNewContact = async () => {
    const blank = createEmptyContact(defaultOwnerAgent, profile.email);
    blank.displayName = 'New Client';
    setSelectedContact(blank);
    setMainTab('directory');
  };

  const handleCreateNewVendor = async () => {
    const blank = createEmptyContact(defaultOwnerAgent, profile.email);
    blank.displayName = 'New Vendor / Partner';
    blank.roles = ['insurance_agent'];
    setSelectedContact(blank);
    setMainTab('directory');
  };

  const currentHelpContext: HelpScreenContext = selectedContact
    ? detailContext
    : mainTab === 'leads'
    ? 'leads'
    : mainTab === 'cleanup'
    ? 'cleanup'
    : 'directory';

  const handleExecuteHelpAction = useCallback(
    (act: HelpActionDef) => {
      const goDirectory = () => {
        if (selectedContact) setSelectedContact(null);
        setMainTab('directory');
      };
      switch (act.id) {
        case 'filter_wip':
          goDirectory();
          setSmartFilter('wip');
          break;
        case 'filter_active':
          goDirectory();
          setSmartFilter('active');
          break;
        case 'filter_clients':
          goDirectory();
          setSmartFilter('clients');
          break;
        case 'filter_partners':
          goDirectory();
          setSmartFilter('partners');
          break;
        case 'filter_rate_watch':
          goDirectory();
          if (typeof act.minRate === 'number' && act.minRate > 0) {
            setMinRateWatch(act.minRate);
          }
          setSmartFilter('rate_watch');
          break;
        case 'filter_age_55':
          goDirectory();
          setSmartFilter('age_55');
          break;
        case 'filter_arm_heloc':
          goDirectory();
          setSmartFilter('arm_heloc');
          break;
        case 'filter_ins_renewal':
          goDirectory();
          setSmartFilter('ins_renewal');
          break;
        case 'filter_follow_ups':
          goDirectory();
          setSmartFilter('follow_ups');
          break;
        case 'filter_needs_review':
          goDirectory();
          setSmartFilter('needs_review');
          break;
        case 'filter_archived':
          goDirectory();
          setSmartFilter('archived');
          break;
        case 'toggle_unfunded_only':
          goDirectory();
          setIncludeUnfundedOnly(true);
          break;
        case 'open_leads_tab':
          if (selectedContact) setSelectedContact(null);
          setMainTab('leads');
          break;
        case 'open_cleanup_tab':
          if (!isOwner) return;
          if (selectedContact) setSelectedContact(null);
          setMainTab('cleanup');
          break;
        case 'open_point_import':
          if (!isOwner) return;
          setImportModalOpen(true);
          break;
        case 'open_ssn_vault':
          setVaultModalMode('unlock');
          setVaultModalOpen(true);
          break;
        case 'export_all_emails':
          if (!isOwner) return;
          handleExportAllEmailsCsv();
          break;
        case 'export_csv':
          if (!isOwner) return;
          handleExportCsv();
          break;
        case 'new_client':
          handleCreateNewContact();
          break;
        case 'new_vendor':
          handleCreateNewVendor();
          break;
        case 'goto_tab_people':
          setHelpCommand((prev) => ({ seq: (prev?.seq || 0) + 1, type: 'tab', value: 'people' }));
          break;
        case 'goto_tab_properties':
          setHelpCommand((prev) => ({ seq: (prev?.seq || 0) + 1, type: 'tab', value: 'properties' }));
          break;
        case 'goto_tab_loans':
          setHelpCommand((prev) => ({ seq: (prev?.seq || 0) + 1, type: 'tab', value: 'loans' }));
          break;
        case 'goto_tab_connections':
          setHelpCommand((prev) => ({ seq: (prev?.seq || 0) + 1, type: 'tab', value: 'connections' }));
          break;
        case 'goto_tab_notes':
          setHelpCommand((prev) => ({ seq: (prev?.seq || 0) + 1, type: 'tab', value: 'notes' }));
          break;
        case 'switch_client_screen':
          setHelpCommand((prev) => ({ seq: (prev?.seq || 0) + 1, type: 'viewMode', value: 'client' }));
          break;
        case 'switch_vendor_screen':
          setHelpCommand((prev) => ({ seq: (prev?.seq || 0) + 1, type: 'viewMode', value: 'vendor' }));
          break;
        case 'go_back_directory':
          setBackRequestTick((t) => t + 1);
          break;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isOwner, selectedContact]
  );

  // Unique agent dropdown list
  const agentOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of entries) {
      const ag = e.primaryAgent || 'Unassigned';
      counts.set(ag, (counts.get(ag) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [entries]);

  const allHobbyOptions = useMemo(
    () => [...new Set([...DEFAULT_HOBBIES, ...(meta.customHobbies || [])])].sort(),
    [meta.customHobbies]
  );

  // Filtered directory list
  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const todayIso = new Date().toISOString().slice(0, 10);
    const in60Days = new Date(Date.now() + 60 * 86400 * 1000).toISOString().slice(0, 10);

    const list = entries.filter((e) => {
      // Smart filter bucket
      if (smartFilter === 'archived') {
        if (e.status !== 'archived') return false;
      } else {
        if (e.status === 'archived') return false;
        // On WIP view: show WIP-tagged contacts when browsing; auto-search all active contacts when typing
        if (smartFilter === 'wip' && !q) {
          if (!(e.tags || []).includes('WIP')) return false;
        }
        if (
          !includeUnfundedOnly &&
          smartFilter === 'active' &&
          e.fundedCount === 0 &&
          !(e.outsideLoanCount && e.outsideLoanCount > 0) &&
          e.unfundedCount > 0 &&
          e.roles.every((r) => r === 'client')
        ) {
          return false;
        }
        if (smartFilter === 'clients' && !e.roles.includes('client')) return false;
        if (smartFilter === 'partners' && !e.roles.some((r) => r !== 'client')) return false;
        if (smartFilter === 'rate_watch' && (e.maxActiveRate === null || e.maxActiveRate < minRateWatch)) {
          return false;
        }
        if (smartFilter === 'age_55' && !(e.dobs || []).some((d) => isAge55Plus(d))) {
          return false;
        }
        if (smartFilter === 'arm_heloc' && !e.hasActiveArmOrHeloc) return false;
        if (
          smartFilter === 'ins_renewal' &&
          (!e.nextInsuranceRenewal || e.nextInsuranceRenewal > in60Days)
        ) {
          return false;
        }
        if (
          smartFilter === 'follow_ups' &&
          (!e.nextFollowUpDate || e.nextFollowUpDate > todayIso)
        ) {
          return false;
        }
        if (smartFilter === 'needs_review' && !(e.reviewFlags && e.reviewFlags.length > 0)) {
          return false;
        }
      }

      if (agentFilter !== 'all' && e.primaryAgent !== agentFilter) return false;
      if (roleFilter !== 'all' && !e.roles.includes(roleFilter as ContactRole)) return false;
      if (hobbyFilter !== 'all' && !(e.hobbies || []).includes(hobbyFilter)) return false;

      if (q) {
        const hay = [
          e.displayName,
          e.company,
          e.primaryAgent,
          e.familyGroup || '',
          e.familyRole || '',
          ...(e.extendedFamilyNames || []),
          ...(e.memberNames || []),
          ...(e.emails || []),
          ...(e.phones || []),
          ...(e.addresses || []),
          ...(e.tags || []),
          ...(e.hobbies || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    // On WIP view: sort most recently updated first (or boost WIP matches to top when searching)
    if (smartFilter === 'wip') {
      return [...list].sort((a, b) => {
        const aWip = (a.tags || []).includes('WIP') ? 0 : 1;
        const bWip = (b.tags || []).includes('WIP') ? 0 : 1;
        if (aWip !== bWip) return aWip - bWip;
        if (!q) {
          return (b.updatedAt || '').localeCompare(a.updatedAt || '');
        }
        return a.displayName.localeCompare(b.displayName);
      });
    }

    return list;
  }, [
    entries,
    smartFilter,
    search,
    agentFilter,
    roleFilter,
    hobbyFilter,
    minRateWatch,
    includeUnfundedOnly,
  ]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
    setSelectedIds([]);
  }, [smartFilter, search, agentFilter, roleFilter, hobbyFilter, minRateWatch, includeUnfundedOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const pagedEntries = useMemo(
    () => filteredEntries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredEntries, page]
  );

  // Summary metrics
  const stats = useMemo(() => {
    let wipCount = 0;
    let activeClients = 0;
    let partners = 0;
    let fundedTotal = 0;
    let age55Count = 0;
    let reviewCount = 0;
    let archivedCount = 0;
    for (const e of entries) {
      if (e.status === 'archived') {
        archivedCount++;
        continue;
      }
      if ((e.tags || []).includes('WIP')) wipCount++;
      if (e.roles.includes('client')) activeClients++;
      if (e.roles.some((r) => r !== 'client')) partners++;
      fundedTotal += e.fundedCount || 0;
      if ((e.dobs || []).some((d) => isAge55Plus(d))) age55Count++;
      if (e.reviewFlags?.length) reviewCount++;
    }
    const newLeads = leads.filter((l) => (l.leadStatus || 'new') === 'new').length;
    return { wipCount, activeClients, partners, fundedTotal, age55Count, reviewCount, archivedCount, newLeads };
  }, [entries, leads]);

  const handleExportCsv = () => {
    const csv = buildSafeContactsCsv(filteredEntries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `insider-mortgage-contacts-${smartFilter}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportAllEmailsCsv = async () => {
    setExportingEmails(true);
    setError('');
    setExportStatusMsg('');
    try {
      const allContacts = await loadAllContacts();
      const result = buildAllEmailsCsv(allContacts);
      const blob = new Blob([result.csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `insider-mortgage-all-emails-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setExportStatusMsg(
        `Exported ${result.rowCount.toLocaleString()} rows from ${result.contactsScanned.toLocaleString()} contacts (${result.noEmailRowCount.toLocaleString()} without email; ${result.sharedEmailCount.toLocaleString()} shared couple/family emails merged).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export email list.');
    } finally {
      setExportingEmails(false);
    }
  };

  const handleBulkSelectedStatus = async (targetStatus: 'archived' | 'active') => {
    if (selectedIds.length === 0) return;
    const ok = window.confirm(
      `${targetStatus === 'archived' ? 'Archive' : 'Restore'} ${selectedIds.length} selected contact(s)?`
    );
    if (!ok) return;
    setBulkBusy(true);
    try {
      await bulkSetContactStatus(selectedIds, targetStatus, profile.email);
      setSelectedIds([]);
      await fetchAll();
    } finally {
      setBulkBusy(false);
    }
  };

  const handleMergeTwoSelected = async () => {
    if (selectedIds.length !== 2) return;
    const [aId, bId] = selectedIds;
    const a = entries.find((e) => e.id === aId);
    const b = entries.find((e) => e.id === bId);
    const ok = window.confirm(
      `Merge "${b?.displayName}" INTO "${a?.displayName}"?`
    );
    if (!ok) return;
    setBulkBusy(true);
    try {
      await mergeHouseholds(aId, bId, profile.email);
      setSelectedIds([]);
      await fetchAll();
      await openContactById(aId);
    } finally {
      setBulkBusy(false);
    }
  };

  // Google Sign-In Gate (Option 1 MFA)
  if (isGoogleProvider === null) {
    return (
      <div style={{ padding: '4rem', textAlign: 'center', color: '#64748B' }}>
        Verifying Google 2FA session…
      </div>
    );
  }
  if (!isGoogleProvider) {
    return (
      <div style={{ ...crmStyles.card, maxWidth: '540px', margin: '4rem auto', textAlign: 'center', padding: '2.25rem' }}>
        <h2 style={{ marginTop: 0, color: '#060A2D' }}>Google 2FA Sign-In Required</h2>
        <p style={{ color: '#475569', lineHeight: 1.6 }}>
          To protect client records, Insider CRM requires signing in with your{' '}
          <strong>Google account</strong> (with Google 2-Step Verification enabled) rather than
          email/password.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', marginTop: '1.25rem' }}>
          <button
            type="button"
            style={crmStyles.btnPrimary}
            onClick={async () => {
              await logout();
              window.location.replace('/admin/login/');
            }}
          >
            Sign Out &amp; Continue with Google
          </button>
          <Link href="/admin/" style={{ ...crmStyles.btnSecondary, textDecoration: 'none' }}>
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={crmStyles.page}>
      {/* Top Bar (ultra-compact 1-line breadcrumb when viewing a contact record) */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: selectedContact ? 'center' : 'flex-start',
          flexWrap: 'wrap',
          gap: '0.75rem',
          marginBottom: selectedContact ? '0.6rem' : '1.1rem',
        }}
      >
        {selectedContact ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap', width: '100%', justifyContent: 'space-between' }}>
            <button
              type="button"
              onClick={() => setBackRequestTick((t) => t + 1)}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                fontSize: '0.86rem',
                fontWeight: 700,
                color: '#0369A1',
                cursor: 'pointer',
              }}
            >
              ← Insider CRM
            </button>
            <div style={{ fontSize: '0.78rem', color: '#64748B', display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
              <span
                title="Real-time Firestore sync active — updates from team members appear automatically without refreshing"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  padding: '0.1rem 0.45rem',
                  borderRadius: '999px',
                  background: '#DCFCE7',
                  color: '#166534',
                  fontWeight: 700,
                  fontSize: '0.7rem',
                }}
              >
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#16A34A' }} />
                Live Sync
              </span>
              <span>Signed in with Google ({profile.email})</span>
            </div>
          </div>
        ) : (
          <div>
            <Link href="/admin/" style={{ fontSize: '0.86rem', color: '#475569', textDecoration: 'none' }}>
              ← Admin Dashboard
            </Link>
            <h1 style={{ margin: '0.2rem 0 0', fontSize: '1.65rem', color: '#060A2D' }}>
              Insider CRM
            </h1>
            <div style={{ fontSize: '0.82rem', color: '#64748B', marginTop: '0.15rem', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span
                title="Real-time Firestore sync active — updates from team members appear automatically without refreshing"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  padding: '0.1rem 0.45rem',
                  borderRadius: '999px',
                  background: '#DCFCE7',
                  color: '#166534',
                  fontWeight: 700,
                  fontSize: '0.7rem',
                }}
              >
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#16A34A' }} />
                Live Sync
              </span>
              <span>
                Signed in with Google ({profile.email})
                {meta.lastPointImportAt && (
                  <> · Last Point import: {new Date(meta.lastPointImportAt).toLocaleDateString()}</>
                )}
              </span>
            </div>
          </div>
        )}

        {!selectedContact && (
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {/* Show compact green Lock button only while SSN Vault is actively unlocked */}
            {vault && (
              <button
                type="button"
                onClick={() => setVault(null)}
                title={`SSN Vault unlocked (${vault.keyId}) — auto-locks after 15 min idle. Click to lock now.`}
                style={{
                  padding: '0.45rem 0.78rem',
                  borderRadius: '8px',
                  border: '1px solid #86EFAC',
                  background: '#DCFCE7',
                  color: '#166534',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                🔓 Vault Unlocked · Lock
              </button>
            )}

            {/* Owner Utilities Dropdown Menu (keeps main toolbar clean & restricts mass exports to Owners) */}
            {isOwner && (
              <div ref={ownerMenuRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={ownerMenuOpen}
                  style={{
                    ...crmStyles.btnSecondary,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    borderColor: ownerMenuOpen ? '#060A2D' : '#CBD5E1',
                  }}
                  onClick={() => setOwnerMenuOpen((o) => !o)}
                >
                  {exportingEmails ? 'Exporting Emails…' : 'Owner Utilities ▾'}
                </button>

                {ownerMenuOpen && (
                  <div
                    role="menu"
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 6px)',
                      right: 0,
                      zIndex: 60,
                      minWidth: '290px',
                      background: '#FFFFFF',
                      border: '1px solid #CBD5E1',
                      borderRadius: '10px',
                      boxShadow: '0 12px 28px rgba(6, 10, 45, 0.16)',
                      padding: '0.35rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.15rem',
                    }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      disabled={exportingEmails}
                      onClick={() => {
                        setOwnerMenuOpen(false);
                        handleExportAllEmailsCsv();
                      }}
                      style={{
                        textAlign: 'left',
                        background: 'transparent',
                        border: 'none',
                        borderRadius: '7px',
                        padding: '0.5rem 0.65rem',
                        cursor: exportingEmails ? 'wait' : 'pointer',
                      }}
                      onMouseEnter={(ev) => (ev.currentTarget.style.background = '#F1F5F9')}
                      onMouseLeave={(ev) => (ev.currentTarget.style.background = 'transparent')}
                    >
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#060A2D' }}>
                        1. Export All Emails (CSV)
                      </div>
                      <div style={{ fontSize: '0.73rem', color: '#64748B', marginTop: '0.1rem' }}>
                        Entire database · 3 columns (Email, First, Last)
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOwnerMenuOpen(false);
                        handleExportCsv();
                      }}
                      style={{
                        textAlign: 'left',
                        background: 'transparent',
                        border: 'none',
                        borderRadius: '7px',
                        padding: '0.5rem 0.65rem',
                        cursor: 'pointer',
                      }}
                      onMouseEnter={(ev) => (ev.currentTarget.style.background = '#F1F5F9')}
                      onMouseLeave={(ev) => (ev.currentTarget.style.background = 'transparent')}
                    >
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#060A2D' }}>
                        2. Export Directory CSV ({filteredEntries.length.toLocaleString()})
                      </div>
                      <div style={{ fontSize: '0.73rem', color: '#64748B', marginTop: '0.1rem' }}>
                        Current filtered view · 16-column Excel sheet (No SSN)
                      </div>
                    </button>

                    <div style={{ height: '1px', background: '#E2E8F0', margin: '0.25rem 0.4rem' }} />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOwnerMenuOpen(false);
                        setImportModalOpen(true);
                      }}
                      style={{
                        textAlign: 'left',
                        background: 'transparent',
                        border: 'none',
                        borderRadius: '7px',
                        padding: '0.5rem 0.65rem',
                        cursor: 'pointer',
                      }}
                      onMouseEnter={(ev) => (ev.currentTarget.style.background = '#F1F5F9')}
                      onMouseLeave={(ev) => (ev.currentTarget.style.background = 'transparent')}
                    >
                      <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155' }}>
                        Import Point (.xlsx)
                      </div>
                      <div style={{ fontSize: '0.73rem', color: '#64748B', marginTop: '0.1rem' }}>
                        Bulk-import historical Calyx Point backup
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOwnerMenuOpen(false);
                        if (vault) {
                          setVault(null);
                        } else {
                          setVaultModalMode('unlock');
                          setVaultModalOpen(true);
                        }
                      }}
                      style={{
                        textAlign: 'left',
                        background: 'transparent',
                        border: 'none',
                        borderRadius: '7px',
                        padding: '0.5rem 0.65rem',
                        cursor: 'pointer',
                      }}
                      onMouseEnter={(ev) => (ev.currentTarget.style.background = '#F1F5F9')}
                      onMouseLeave={(ev) => (ev.currentTarget.style.background = 'transparent')}
                    >
                      <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#334155' }}>
                        {vault ? '🔒 Lock SSN Vault Now' : '🔒 SSN Vault (Unlock / Generate Key)'}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: '#64748B', marginTop: '0.1rem' }}>
                        {vault
                          ? `Unlocked (${vault.keyId}) · Auto-locks after 15 min idle`
                          : 'Unlock session or generate local AES-256-GCM key'}
                      </div>
                    </button>
                  </div>
                )}
              </div>
            )}

            <button type="button" style={crmStyles.btnSecondary} onClick={handleCreateNewVendor}>
              + New Vendor
            </button>

            <button type="button" style={crmStyles.btnPrimary} onClick={handleCreateNewContact}>
              + New Client
            </button>
          </div>
        )}
      </div>

      {/* Export confirmation banner */}
      {!selectedContact && exportStatusMsg && (
        <div
          style={{
            marginBottom: '0.85rem',
            padding: '0.6rem 0.9rem',
            background: '#DCFCE7',
            border: '1px solid #86EFAC',
            borderRadius: '8px',
            color: '#166534',
            fontSize: '0.84rem',
            fontWeight: 600,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <span>{exportStatusMsg}</span>
          <button
            type="button"
            onClick={() => setExportStatusMsg('')}
            style={{
              background: 'none',
              border: 'none',
              color: '#166534',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '0.85rem',
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* KPI Strip */}
      {!selectedContact && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
          {[
            { label: 'Active Households', value: stats.activeClients.toLocaleString(), color: '#060A2D' },
            { label: 'Agents & Vendors', value: stats.partners.toLocaleString(), color: '#0369A1' },
            { label: 'Funded Loans', value: stats.fundedTotal.toLocaleString(), color: '#15803D' },
            { label: 'Age 55+ Households', value: stats.age55Count.toLocaleString(), color: '#B45309' },
            { label: 'New Website Leads', value: stats.newLeads.toLocaleString(), color: '#7C3AED' },
            { label: 'Archived', value: stats.archivedCount.toLocaleString(), color: '#64748B' },
          ].map((k) => (
            <div key={k.label} style={{ ...crmStyles.card, padding: '0.9rem 1rem' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#64748B' }}>{k.label}</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 700, color: k.color, marginTop: '0.15rem' }}>
                {k.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Top Navigation Tabs */}
      {!selectedContact && (
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          <button
            type="button"
            style={mainTab === 'directory' ? crmStyles.pillActive : crmStyles.pill}
            onClick={() => setMainTab('directory')}
          >
            All Contacts &amp; Households ({entries.length.toLocaleString()})
          </button>
          <button
            type="button"
            style={mainTab === 'leads' ? crmStyles.pillActive : crmStyles.pill}
            onClick={() => setMainTab('leads')}
          >
            Website Leads ({leads.length}){stats.newLeads > 0 ? ` · ${stats.newLeads} New` : ''}
          </button>
          {isOwner && (
            <button
              type="button"
              style={mainTab === 'cleanup' ? crmStyles.pillActive : crmStyles.pill}
              onClick={() => setMainTab('cleanup')}
            >
              Bulk Cleanup &amp; Mass Archive by LO
            </button>
          )}
        </div>
      )}

      {error && (
        <div style={{ marginBottom: '1rem', padding: '0.75rem 1rem', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: '10px', color: '#B91C1C', fontSize: '0.88rem' }}>
          {error}
        </div>
      )}

      {/* DETAIL VIEW */}
      {loadingContact ? (
        <div style={{ ...crmStyles.card, padding: '3rem', textAlign: 'center', color: '#64748B' }}>
          Loading household profile…
        </div>
      ) : selectedContact ? (
        <ContactDetailView
          contact={selectedContact}
          allEntries={entries}
          customHobbies={meta.customHobbies || []}
          customTags={meta.customTags || []}
          vault={vault}
          userEmail={profile.email}
          userName={profile.name}
          isOwner={isOwner}
          onOpenVault={() => {
            setVaultModalMode('unlock');
            setVaultModalOpen(true);
          }}
          onBack={() => setSelectedContact(null)}
          backRequestTick={backRequestTick}
          helpCommand={helpCommand}
          onScreenContextChange={setDetailContext}
          onSaved={(updated, idxEntry) => {
            setSelectedContact(updated);
            setEntries((prev) => {
              const exists = prev.some((e) => e.id === idxEntry.id);
              const next = exists
                ? prev.map((e) => (e.id === idxEntry.id ? idxEntry : e))
                : [idxEntry, ...prev];
              return next.sort((a, b) => a.displayName.localeCompare(b.displayName));
            });
          }}
          onDeleted={(id) => {
            setSelectedContact(null);
            setEntries((prev) => prev.filter((e) => e.id !== id));
          }}
          onNavigateContact={(id) => openContactById(id)}
          onDirectoryRefresh={fetchAll}
          onCustomHobbiesChange={(next) => setMeta((m) => ({ ...m, customHobbies: next }))}
          onCustomTagsChange={(next) => setMeta((m) => ({ ...m, customTags: next }))}
        />
      ) : mainTab === 'leads' ? (
        <WebsiteLeadsTab
          leads={leads}
          loading={leadsLoading}
          userEmail={profile.email}
          defaultAgent={defaultOwnerAgent}
          onRefreshLeads={fetchLeads}
          onLeadConverted={(contact) => {
            fetchAll();
            setSelectedContact(contact);
            setMainTab('directory');
          }}
          onOpenContact={openContactById}
        />
      ) : mainTab === 'cleanup' ? (
        <BulkCleanupTab
          entries={entries}
          userEmail={profile.email}
          onChanged={fetchAll}
        />
      ) : (
        /* MAIN DIRECTORY TABLE */
        <div style={crmStyles.card}>
          {/* Smart Filter Pills */}
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.9rem' }}>
            {(
              [
                ['wip', `WIP (${stats.wipCount.toLocaleString()})`],
                ['active', 'All Active'],
                ['clients', 'Clients'],
                ['partners', 'Agents & Vendors'],
                ['rate_watch', `Rate Watch ≥ ${fmtRate(minRateWatch)}`],
                ['age_55', `Age 55+ (${stats.age55Count.toLocaleString()})`],
                ['arm_heloc', 'ARM / HELOC'],
                ['ins_renewal', 'Insurance Renewing ≤ 60d'],
                ['follow_ups', 'Follow-Ups Due'],
                ['needs_review', `Needs Review (${stats.reviewCount.toLocaleString()})`],
                ['archived', `Archived (${stats.archivedCount.toLocaleString()})`],
              ] as [SmartFilter, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                style={smartFilter === k ? crmStyles.pillActive : crmStyles.pill}
                onClick={() => setSmartFilter(k)}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Search & Dropdown Filters */}
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.9rem' }}>
            <input
              style={{ ...crmStyles.input, flex: '1 1 260px' }}
              placeholder="Search name, family group, former name, email, phone, address, company, hobby, tag…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <select
              style={crmStyles.select}
              value={agentFilter}
              onChange={(e) => setAgentFilter(e.target.value)}
            >
              <option value="all">All Agents ({entries.length.toLocaleString()})</option>
              {agentOptions.map(([ag, cnt]) => (
                <option key={ag} value={ag}>
                  {ag} ({cnt.toLocaleString()})
                </option>
              ))}
            </select>

            <select
              style={crmStyles.select}
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="all">All Roles</option>
              {CONTACT_ROLE_OPTIONS.map((ro) => (
                <option key={ro.value} value={ro.value}>
                  {ro.label}
                </option>
              ))}
            </select>

            <select
              style={crmStyles.select}
              value={hobbyFilter}
              onChange={(e) => setHobbyFilter(e.target.value)}
            >
              <option value="all">All Hobbies</option>
              {allHobbyOptions.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>

            {smartFilter === 'rate_watch' && (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.84rem' }}>
                <span>Min Rate:</span>
                <NumericFormat
                  style={{ ...crmStyles.input, width: '92px' }}
                  value={minRateWatch}
                  decimalScale={3}
                  fixedDecimalScale
                  suffix="%"
                  allowNegative={false}
                  onValueChange={(v, src) => {
                    if (src.source !== 'event') return;
                    setMinRateWatch(v.floatValue ?? 0);
                  }}
                />
              </div>
            )}

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', color: '#475569', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includeUnfundedOnly}
                onChange={(e) => setIncludeUnfundedOnly(e.target.checked)}
              />
              Show Unfunded-Only
            </label>
          </div>

          {/* Multi-select action strip */}
          {selectedIds.length > 0 && (
            <div style={{ marginBottom: '0.75rem', padding: '0.6rem 0.85rem', background: '#EEF2FF', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <strong style={{ fontSize: '0.86rem', color: '#1E3A8A' }}>
                {selectedIds.length} selected
              </strong>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {selectedIds.length === 2 && (
                  <button
                    type="button"
                    style={crmStyles.btnPrimary}
                    disabled={bulkBusy}
                    onClick={handleMergeTwoSelected}
                  >
                    Merge These 2 Households
                  </button>
                )}
                {smartFilter === 'archived' ? (
                  <button
                    type="button"
                    style={crmStyles.btnSecondary}
                    disabled={bulkBusy}
                    onClick={() => handleBulkSelectedStatus('active')}
                  >
                    Restore Selected
                  </button>
                ) : (
                  <button
                    type="button"
                    style={crmStyles.btnDanger}
                    disabled={bulkBusy}
                    onClick={() => handleBulkSelectedStatus('archived')}
                  >
                    Archive Selected
                  </button>
                )}
                <button
                  type="button"
                  style={crmStyles.btnSecondary}
                  onClick={() => setSelectedIds([])}
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Empty state / Prompt to import Point backup */}
          {loading ? (
            <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>
              Loading searchable contact directory…
            </div>
          ) : entries.length === 0 ? (
            <div style={{ padding: '3rem 1.5rem', textAlign: 'center' }}>
              <h3 style={{ marginTop: 0, color: '#060A2D' }}>Insider CRM is ready</h3>
              <p style={{ color: '#475569', maxWidth: '520px', margin: '0.5rem auto 1.25rem', lineHeight: 1.6 }}>
                Step 1: Generate your local AES-256-GCM SSN Vault key file.
                <br />
                Step 2: Import your 9,861-row Point Excel backup (SSNs are encrypted locally in your browser before uploading).
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  style={crmStyles.btnAccent}
                  onClick={() => {
                    setVaultModalMode('create');
                    setVaultModalOpen(true);
                  }}
                >
                  1. Generate Local SSN Key File
                </button>
                <button
                  type="button"
                  style={crmStyles.btnPrimary}
                  onClick={() => setImportModalOpen(true)}
                >
                  2. Import Point Backup (.xlsx)
                </button>
              </div>
            </div>
          ) : smartFilter === 'wip' && !search.trim() && filteredEntries.length === 0 ? (
            <div style={{ padding: '2.25rem 1.5rem', textAlign: 'center', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '10px' }}>
              <h3 style={{ margin: '0 0 0.45rem', color: '#92400E', fontSize: '1.05rem' }}>
                Work in Progress (WIP) is clear
              </h3>
              <p style={{ color: '#78350F', maxWidth: '520px', margin: '0 auto 1rem', fontSize: '0.88rem', lineHeight: 1.5 }}>
                Type any name, address, email, or phone in the search box above (it searches all active contacts automatically),
                then toggle the <strong>WIP</strong> tag on any contact to pin them to this default workbench.
              </p>
              <button
                type="button"
                style={crmStyles.btnPrimary}
                onClick={() => setSmartFilter('active')}
              >
                View All Active Contacts
              </button>
            </div>
          ) : (
            <>
              <div style={{ fontSize: '0.82rem', color: '#64748B', marginBottom: '0.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                <span>
                  Showing {pagedEntries.length} of {filteredEntries.length.toLocaleString()} matching households
                  {smartFilter === 'wip' && search.trim() ? (
                    <span style={{ marginLeft: '0.45rem', color: '#92400E', fontWeight: 600 }}>
                      · Searching all active contacts (clear search to return to WIP)
                    </span>
                  ) : smartFilter === 'wip' ? (
                    <span style={{ marginLeft: '0.45rem', color: '#92400E', fontWeight: 600 }}>
                      · Sorted by most recently updated
                    </span>
                  ) : null}
                </span>
                <span>
                  Page {page} of {totalPages}
                </span>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                  <thead>
                    <tr style={{ background: '#060A2D', color: '#FFFFFF', textAlign: 'left' }}>
                      <th style={{ padding: '0.6rem', width: '32px' }}></th>
                      <th style={{ padding: '0.6rem 0.7rem' }}>Household / Contact</th>
                      <th style={{ padding: '0.6rem 0.7rem' }}>Contact Info</th>
                      <th style={{ padding: '0.6rem 0.7rem' }}>Property / City</th>
                      <th style={{ padding: '0.6rem 0.7rem' }}>Loans &amp; Active Rate</th>
                      <th style={{ padding: '0.6rem 0.7rem' }}>Lead Agent</th>
                      <th style={{ padding: '0.6rem 0.7rem' }}>Signals</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedEntries.map((e) => {
                      const checked = selectedIds.includes(e.id);
                      const is55 = (e.dobs || []).some((d) => isAge55Plus(d));
                      const isUnfundedOnly =
                        e.fundedCount === 0 &&
                        !(e.outsideLoanCount && e.outsideLoanCount > 0) &&
                        e.unfundedCount > 0;
                      return (
                        <tr
                          key={e.id}
                          style={{
                            borderBottom: '1px solid #E2E8F0',
                            background: checked ? '#F8FAFC' : '#FFFFFF',
                            opacity: isUnfundedOnly ? 0.65 : 1,
                          }}
                        >
                          <td style={{ padding: '0.6rem' }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedIds((prev) =>
                                  prev.includes(e.id)
                                    ? prev.filter((x) => x !== e.id)
                                    : [...prev, e.id]
                                )
                              }
                            />
                          </td>
                          <td style={{ padding: '0.6rem 0.7rem' }}>
                            <button
                              type="button"
                              onClick={() => openContactById(e.id)}
                              style={{
                                background: 'none',
                                border: 'none',
                                padding: 0,
                                textAlign: 'left',
                                color: '#060A2D',
                                fontWeight: 700,
                                fontSize: '0.92rem',
                                cursor: 'pointer',
                              }}
                            >
                              {e.displayName}
                            </button>
                            <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', marginTop: '0.2rem' }}>
                              {e.roles
                                .filter((r) => r !== 'client')
                                .map((r) => {
                                  const ro = CONTACT_ROLE_OPTIONS.find((x) => x.value === r);
                                  return (
                                    <span
                                      key={r}
                                      style={{
                                        ...crmStyles.badge,
                                        background: '#E0F2FE',
                                        color: '#0369A1',
                                      }}
                                    >
                                      {ro?.label || r}
                                    </span>
                                  );
                                })}
                              {e.company && (
                                <span style={{ fontSize: '0.76rem', color: '#64748B' }}>
                                  {e.company}
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: '0.6rem 0.7rem', fontSize: '0.8rem', color: '#334155' }}>
                            {e.emails[0] && <div>{e.emails[0]}</div>}
                            {e.phones[0] && <div style={{ color: '#475569' }}>{e.phones[0]}</div>}
                            {!e.emails[0] && !e.phones[0] && <span style={{ color: '#94A3B8' }}>—</span>}
                          </td>
                          <td style={{ padding: '0.6rem 0.7rem', fontSize: '0.8rem', color: '#334155' }}>
                            {e.addresses[0] || <span style={{ color: '#94A3B8' }}>—</span>}
                            {e.addresses.length > 1 && (
                              <span style={{ color: '#64748B' }}> (+{e.addresses.length - 1})</span>
                            )}
                          </td>
                          <td style={{ padding: '0.6rem 0.7rem', whiteSpace: 'nowrap' }}>
                            <div style={{ fontWeight: 600 }}>
                              {e.fundedCount} funded
                              {e.outsideLoanCount ? (
                                <span style={{ color: '#0F766E' }}>
                                  {' '}· {e.outsideLoanCount} outside
                                </span>
                              ) : null}
                              {e.maxActiveRate !== null ? ` · ${fmtRate(e.maxActiveRate)}` : ''}
                            </div>
                            <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                              {e.lastFundDate ? `Last: ${e.lastFundDate}` : ''}
                              {e.unfundedCount > 0 ? ` · ${e.unfundedCount} unf.` : ''}
                            </div>
                          </td>
                          <td style={{ padding: '0.6rem 0.7rem', whiteSpace: 'nowrap', fontSize: '0.82rem' }}>
                            {e.primaryAgent}
                          </td>
                          <td style={{ padding: '0.6rem 0.7rem' }}>
                            <div style={{ display: 'flex', gap: '0.28rem', flexWrap: 'wrap' }}>
                              {(e.tags || []).includes('WIP') && (
                                <span
                                  style={{
                                    ...crmStyles.badge,
                                    background: '#FEF3C7',
                                    color: '#92400E',
                                    border: '1px solid #F59E0B',
                                    fontWeight: 700,
                                  }}
                                >
                                  WIP
                                </span>
                              )}
                              {e.familyGroup && (
                                <button
                                  type="button"
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    setFamilyWebModalGroup(e.familyGroup!);
                                  }}
                                  title={`Open full "${e.familyGroup}" Family Web`}
                                  style={{
                                    ...crmStyles.badge,
                                    background: '#E0F2FE',
                                    color: '#0369A1',
                                    border: '1px solid #7DD3FC',
                                    cursor: 'pointer',
                                  }}
                                >
                                  👨‍👩‍👧‍👦 {e.familyGroup}
                                </button>
                              )}
                              {is55 && (
                                <span style={{ ...crmStyles.badge, background: '#FEF3C7', color: '#92400E' }}>
                                  55+
                                </span>
                              )}
                              {e.hasTrust && (
                                <span style={{ ...crmStyles.badge, background: '#EDE9FE', color: '#5B21B6' }}>
                                  Trust
                                </span>
                              )}
                              {e.hasActiveArmOrHeloc && (
                                <span style={{ ...crmStyles.badge, background: '#DBEAFE', color: '#1D4ED8' }}>
                                  ARM/HELOC
                                </span>
                              )}
                              {e.referredCount > 0 && (
                                <span style={{ ...crmStyles.badge, background: '#DCFCE7', color: '#166534' }}>
                                  Ref: {e.referredCount}
                                </span>
                              )}
                              {e.reviewFlags?.length > 0 && (
                                <span style={{ ...crmStyles.badge, background: '#FFEDD5', color: '#9A3412' }}>
                                  Review
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.6rem', marginTop: '1rem' }}>
                  <button
                    type="button"
                    style={crmStyles.btnSecondary}
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    ← Prev
                  </button>
                  <span style={{ fontSize: '0.86rem', color: '#475569' }}>
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    style={crmStyles.btnSecondary}
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next →
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Modals */}
      <SsnVaultModal
        isOpen={vaultModalOpen}
        initialMode={vaultModalMode}
        isOwner={isOwner}
        onClose={() => setVaultModalOpen(false)}
        onUnlocked={(v) => {
          lastActivityRef.current = Date.now();
          setVault(v);
        }}
      />

      <PointImportModal
        isOpen={importModalOpen}
        vault={vault}
        userEmail={profile.email}
        onOpenVault={() => {
          setVaultModalMode(entries.length === 0 ? 'create' : 'unlock');
          setVaultModalOpen(true);
        }}
        onClose={() => setImportModalOpen(false)}
        onImportComplete={fetchAll}
      />

      {familyWebModalGroup && (
        <FamilyWebModal
          familyGroup={familyWebModalGroup}
          allEntries={entries}
          userEmail={profile.email}
          onClose={() => setFamilyWebModalGroup(null)}
          onOpenContact={(id) => openContactById(id)}
          onPromoted={() => {
            fetchAll();
          }}
        />
      )}

      {/* Level 3 Interactive CRM Help Co-Pilot (Role-aware & Zero-PII) */}
      <CrmHelpDrawer
        isOwner={isOwner}
        screenContext={currentHelpContext}
        hasOpenContact={Boolean(selectedContact)}
        onExecuteAction={handleExecuteHelpAction}
      />
    </div>
  );
}

export default function AdminContacts() {
  return (
    <AdminGuard moduleId="contacts">
      <ContactsWorkspace />
    </AdminGuard>
  );
}
