'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { NumericFormat } from 'react-number-format';
import {
  Plus,
  Save,
  FileText,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  Home,
  MapPin,
  ShieldCheck,
  Trash2,
  ExternalLink,
  Bell,
  ArrowLeft,
  RefreshCw,
  Search,
  UserPlus,
  Users,
  Eye,
  Lock,
  Pencil,
  Mail,
  Link2,
} from 'lucide-react';
import { useAdminAuth } from '../AuthContext';
import { getCountyTaxLookupUrl, lookupParcelNumber } from '../../lib/parcelLookup';
import { parseListingUrl } from '../../lib/listingUrlParser';
import {
  loadContact,
  loadDirectoryIndex,
  saveContact,
} from '../../lib/crmService';
import {
  createEmptyContact,
  type CrmIndexEntry,
} from '../../lib/crmTypes';
import type {
  BankStatementAttachment,
  BuyerFinancials,
  BuyerWorkspace,
  CommuteDestination,
  LoanProgramTerms,
  LoanTermMonths,
  LoanType,
  LoActivityAlert,
  LoPrivateNotesDoc,
  PreApprovalRequest,
  ProgramGuardrails,
  WorkspaceProperty,
} from '../../../lib/homebuyer-types';
import {
  aggregateBorrowerFinancials,
  createDefaultClosingCostSchedule,
  createDefaultGuardrailsA,
  createDefaultGuardrailsB,
  createDefaultProgramA,
  createDefaultProgramB,
  DEFAULT_PREAPPROVAL_CONDITIONS,
  DEFAULT_WORKWEEK_DAYS,
  evaluatePropertyQualification,
  fmtPct3,
  formatDownPaymentLabel,
  formatHouseholdDisplayName,
  getDefaultEstimatedClosingDate,
  resolveDestinationDays,
  suggestPropertyTaxRate,
} from '../../../lib/homebuyer-engine';
import BorrowerFinancialsEditor, {
  createBlankBorrower,
  type SuggestedFamilyMember,
} from './BorrowerFinancialsEditor';
import AddressAutocompleteInput, {
  type ParsedAddressSelection,
} from '../../components/homesearch/AddressAutocompleteInput';
import WeekdaySelector from '../../components/homesearch/WeekdaySelector';
import BuyerIntroEmailModal from './BuyerIntroEmailModal';
import {
  appendRateNoteToCrmContact,
  computePropertyCommutesViaCloud,
  deleteProperty,
  extractHomeSearchFinancialsFromCrm,
  getLoPrivateNotes,
  getWorkspaceFinancials,
  listAllWorkspaces,
  markLoAlertRead,
  normalizeEmail,
  saveLoPrivateNotes,
  saveProperty,
  saveWorkspaceAndFinancials,
  subscribeAllPreApprovalRequests,
  subscribeProperties,
  subscribeUnreadLoAlerts,
  updatePreApprovalRequestStatus,
} from '../../lib/homebuyerService';
const PreApprovalLetterModal = dynamic(() => import('./PreApprovalLetterModal'), { ssr: false });

function makeNewWorkspaceBundle(): { workspace: BuyerWorkspace; financials: BuyerFinancials } {
  const id = `ws_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const now = new Date().toISOString();
  return {
    workspace: {
      id,
      displayName: '',
      buyerEmails: [],
      agentEmail: '',
      agentName: '',
      assignedLoId: 'rakesh',
      status: 'active',
      estimatedClosingDate: getDefaultEstimatedClosingDate(30),
      programA: createDefaultProgramA(),
      programB: createDefaultProgramB(),
      commuteDestinations: [],
      createdAt: now,
      updatedAt: now,
    },
    financials: {
      workspaceId: id,
      borrowers: [createBlankBorrower()],
      useDirectTotals: false,
      totals: {
        qualifyingMonthlyIncome: 0,
        activeMonthlyDebt: 0,
        availableFunds: 0,
      },
      programAGuardrails: createDefaultGuardrailsA(),
      programBGuardrails: createDefaultGuardrailsB(),
      preApprovalDefaults: {
        includeOrangeFlag: true,
        contingencyDays: 15,
        closingDays: 25,
        includeAssetsSentence: false,
        verifiedAssetsAmount: 0,
        customConditions: DEFAULT_PREAPPROVAL_CONDITIONS,
      },
      bankStatements: [],
      updatedAt: now,
    },
  };
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.5rem 0.65rem',
  borderRadius: '8px',
  border: '1px solid #cbd5e1',
  fontSize: '0.9rem',
  background: '#fff',
  color: '#0f172a',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: '#334155',
  marginBottom: '4px',
};

const cardStyle: React.CSSProperties = {
  background: '#fff',
  border: '1px solid #e2e8f0',
  borderRadius: '14px',
  padding: '1.25rem',
  boxShadow: '0 2px 10px rgba(6,10,45,0.04)',
};

export default function AdminHomebuyerPortal() {
  const { profile } = useAdminAuth();
  const [workspaces, setWorkspaces] = useState<BuyerWorkspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftWs, setDraftWs] = useState<BuyerWorkspace | null>(null);
  const [draftFin, setDraftFin] = useState<BuyerFinancials | null>(null);
  const [loNotes, setLoNotes] = useState<LoPrivateNotesDoc>({
    workspaceId: '',
    programANote: '',
    programBNote: '',
    generalNote: '',
    updatedAt: '',
  });
  const [lastLoggedNotesKey, setLastLoggedNotesKey] = useState('');
  const [loggingNoteKey, setLoggingNoteKey] = useState<'A' | 'B' | null>(null);
  const [buyerEmailsText, setBuyerEmailsText] = useState('');
  const [properties, setProperties] = useState<WorkspaceProperty[]>([]);
  const [requests, setRequests] = useState<PreApprovalRequest[]>([]);
  const [loAlerts, setLoAlerts] = useState<LoActivityAlert[]>([]);
  const [activeTab, setActiveTab] = useState<'access' | 'financials' | 'programs' | 'properties' | 'requests'>('access');
  const [manualFinancialsMode, setManualFinancialsMode] = useState(false);
  const [showCrmAgentPicker, setShowCrmAgentPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [showIntroModal, setShowIntroModal] = useState(false);

  // Add/Verify property form state
  const [showAddProp, setShowAddProp] = useState(false);
  const [editingProp, setEditingProp] = useState<WorkspaceProperty | null>(null);
  const [propAutoSaveMsg, setPropAutoSaveMsg] = useState('');
  const [adminLinkParseStatus, setAdminLinkParseStatus] = useState<{ tone: 'success' | 'info'; text: string } | null>(null);
  const [lookingUpParcel, setLookingUpParcel] = useState(false);
  const [propForm, setPropForm] = useState({
    address: '',
    city: '',
    state: '',
    zip: '',
    parcelNumber: '',
    listingUrl: '',
    purchasePrice: '' as string | number,
    offerPrice: '' as string | number,
    hoaDues: '' as string | number,
    isAttachedCondo: false,
    propertyTaxRate: '' as string | number,
    melloRoosMonthly: '' as string | number,
    annualInsurance: '' as string | number,
    annualFloodInsurance: '' as string | number,
    beds: '' as string | number,
    baths: '' as string | number,
    sqft: '' as string | number,
    verifiedByLo: true,
  });

  // Pre-Approval Modal state
  const [pdfModal, setPdfModal] = useState<{
    property: WorkspaceProperty;
    programKey: 'A' | 'B';
    requestId?: string;
  } | null>(null);

  const [computingCommuteId, setComputingCommuteId] = useState<string | null>(null);

  // Contact Database (CRM) directory index & picker state
  const [crmEntries, setCrmEntries] = useState<CrmIndexEntry[]>([]);
  const [crmBuyerSearch, setCrmBuyerSearch] = useState('');
  const [crmAgentSearch, setCrmAgentSearch] = useState('');
  const [savingToCrm, setSavingToCrm] = useState<'buyer' | 'agent' | null>(null);
  const [suggestedFamily, setSuggestedFamily] = useState<SuggestedFamilyMember[]>([]);
  const [launchedFromCrm, setLaunchedFromCrm] = useState(false);

  useEffect(() => {
    let mounted = true;
    const initialParams =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    if (initialParams?.get('fromCrmContact')) {
      setLaunchedFromCrm(true);
    }
    Promise.all([
      listAllWorkspaces(),
      loadDirectoryIndex().catch(() => [] as CrmIndexEntry[]),
    ])
      .then(async ([list, dir]) => {
        if (!mounted) return;
        setWorkspaces(list);
        setCrmEntries(dir);

        // Check if opened from /admin/contacts/ via ?fromCrmContact=<contactId>
        const params =
          typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const fromCrmId = params?.get('fromCrmContact');

        if (fromCrmId) {
          const existing = list.find((w) => w.crmContactId === fromCrmId);
          if (existing) {
            selectWorkspace(existing);
            return;
          }
          const contact = await loadContact(fromCrmId).catch(() => null);
          if (contact && mounted) {
            const bundle = makeNewWorkspaceBundle();
            const extracted = extractHomeSearchFinancialsFromCrm(contact);
            const importedBorrowers = [...extracted.borrowers];
            const emails: string[] = [...extracted.buyerEmails];

            // Auto-add spouse from extendedFamily; surface other relatives as 1-click chips
            const hints: SuggestedFamilyMember[] = [];
            for (const ext of contact.extendedFamily || []) {
              const extName = (ext.name || '').trim();
              if (!extName) continue;
              const parts = extName.split(/\s+/);
              const first = parts[0] || extName;
              const last = parts.slice(1).join(' ') || importedBorrowers[0]?.lastName || '';
              const extEmail = normalizeEmail(ext.email || '');
              const isSpouse = /wife|husband|spouse|partner/i.test(ext.relationship || '');
              if (isSpouse && !importedBorrowers.some((b) => b.firstName.toLowerCase() === first.toLowerCase())) {
                importedBorrowers.push(createBlankBorrower(first, last, extEmail, ext.phone || ''));
                if (extEmail && !emails.includes(extEmail)) emails.push(extEmail);
              } else {
                hints.push({
                  id: `ext_${ext.id}`,
                  firstName: first,
                  lastName: last,
                  email: extEmail,
                  phone: ext.phone || '',
                  label: ext.relationship || 'CRM Family',
                });
              }
            }

            bundle.workspace.displayName =
              formatHouseholdDisplayName(importedBorrowers) || extracted.displayName || contact.displayName || '';
            bundle.workspace.buyerEmails = emails;
            bundle.workspace.crmContactId = contact.id;
            bundle.financials.borrowers = importedBorrowers;
            bundle.financials.totals = extracted.totals;
            bundle.financials.lastSyncedFromCrmAt = new Date().toISOString();

            // Auto-link connected Real Estate Agent if present in CRM connections
            const agentConn = (contact.connections || []).find(
              (c) => c.relationshipType === 'real_estate_agent' && c.targetContactId
            );
            if (agentConn?.targetContactId) {
              const agentRec = dir.find((e) => e.id === agentConn.targetContactId);
              if (agentRec) {
                bundle.workspace.agentName = agentRec.displayName;
                bundle.workspace.agentEmail = agentRec.emails?.[0] || '';
                bundle.workspace.crmAgentContactId = agentRec.id;
              }
            }

            setSuggestedFamily(hints);
            setSelectedId(bundle.workspace.id);
            setDraftWs(bundle.workspace);
            setDraftFin(bundle.financials);
            setBuyerEmailsText(emails.join(', '));
            setProperties([]);
            setManualFinancialsMode(false);
            setShowCrmAgentPicker(false);
            setActiveTab('access');
            return;
          }
        }

        if (list.length > 0 && !selectedId) {
          selectWorkspace(list[0]);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    const unsubReqs = subscribeAllPreApprovalRequests((list) => {
      if (mounted) setRequests(list);
    });
    const unsubAlerts = subscribeUnreadLoAlerts((list) => {
      if (mounted) setLoAlerts(list);
    });

    return () => {
      mounted = false;
      unsubReqs();
      unsubAlerts();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setProperties([]);
      return;
    }
    const unsub = subscribeProperties(selectedId, setProperties);
    return () => unsub();
  }, [selectedId]);

  const selectWorkspace = async (ws: BuyerWorkspace) => {
    setSelectedId(ws.id);
    setDraftWs(ws);
    setBuyerEmailsText((ws.buyerEmails || []).join(', '));
    setSaveMsg('');
    setManualFinancialsMode(!ws.crmContactId);
    setShowCrmAgentPicker(false);
    const [fin, privNotes] = await Promise.all([
      getWorkspaceFinancials(ws.id),
      getLoPrivateNotes(ws.id).catch(() => null),
    ]);
    setSuggestedFamily([]);
    const resolvedNotes = privNotes || {
      workspaceId: ws.id,
      programANote: '',
      programBNote: '',
      generalNote: '',
      updatedAt: '',
    };
    setLoNotes(resolvedNotes);
    setLastLoggedNotesKey(`${resolvedNotes.programANote.trim()}||${resolvedNotes.programBNote.trim()}`);
    if (fin) {
      // Ensure at least one borrower row exists for the itemized editor
      const normalizedFin: BuyerFinancials = {
        ...fin,
        borrowers:
          Array.isArray(fin.borrowers) && fin.borrowers.length > 0
            ? fin.borrowers
            : [createBlankBorrower(ws.displayName || '', '', ws.buyerEmails?.[0] || '', '')],
      };
      setDraftFin(normalizedFin);
    } else {
      const fresh = makeNewWorkspaceBundle().financials;
      fresh.workspaceId = ws.id;
      setDraftFin(fresh);
    }
  };

  const handleCreateNew = () => {
    const bundle = makeNewWorkspaceBundle();
    setSelectedId(bundle.workspace.id);
    setDraftWs(bundle.workspace);
    setDraftFin(bundle.financials);
    setLoNotes({
      workspaceId: bundle.workspace.id,
      programANote: '',
      programBNote: '',
      generalNote: '',
      updatedAt: '',
    });
    setBuyerEmailsText('');
    setProperties([]);
    setManualFinancialsMode(true);
    setShowCrmAgentPicker(false);
    setActiveTab('access');
    setSaveMsg('');
  };

  const handleSaveWorkspace = async () => {
    if (!draftWs || !draftFin) return;
    if (!draftWs.displayName.trim()) {
      alert('Please enter a Buyer / Household Name.');
      return;
    }
    const emails = buyerEmailsText
      .split(/[,;\n]+/)
      .map(normalizeEmail)
      .filter(Boolean);
    if (emails.length === 0) {
      alert('Please enter at least one buyer email address so the buyer can sign in.');
      return;
    }

    setSaving(true);
    setSaveMsg('');
    try {
      const updatedWs: BuyerWorkspace = {
        ...draftWs,
        buyerEmails: emails,
        agentEmail: normalizeEmail(draftWs.agentEmail || ''),
      };
      // Keep co-borrower email fields synced with any newly entered portal emails
      const syncedBorrowers = (draftFin.borrowers || []).map((b, idx) => {
        const current = normalizeEmail(b.email || '');
        const isPlaceholder = !current || current === 'borrower@email.com';
        if (isPlaceholder && emails[idx]) {
          return { ...b, email: emails[idx] };
        }
        return b;
      });
      const agg = aggregateBorrowerFinancials(syncedBorrowers);
      const debtsToPayOff = syncedBorrowers.reduce(
        (sum, b) =>
          sum +
          (b.liabilities || [])
            .filter((l) => l.paidOffToQualify)
            .reduce((s, l) => s + Math.max(0, Number(l.balance) || 0), 0),
        0
      );
      const updatedFin: BuyerFinancials = {
        ...draftFin,
        borrowers: syncedBorrowers,
        useDirectTotals: false,
        totals: {
          ...agg,
          reserveEligibleRemainingAssets: draftFin.totals?.reserveEligibleRemainingAssets || 0,
          debtsToBePaidOffAtClosing:
            debtsToPayOff > 0 ? debtsToPayOff : draftFin.totals?.debtsToBePaidOffAtClosing || 0,
        },
        preApprovalDefaults: {
          ...draftFin.preApprovalDefaults,
          verifiedAssetsAmount: draftFin.preApprovalDefaults.verifiedAssetsAmount || agg.availableFunds,
        },
      };
      await saveWorkspaceAndFinancials(updatedWs, updatedFin);
      await saveLoPrivateNotes({
        ...loNotes,
        workspaceId: updatedWs.id,
        updatedBy: profile?.email || 'rjain@insidermtg.com',
        updatedAt: new Date().toISOString(),
      });

      // Always log updated private LO rate/lender notes into Insider CRM Notes & Activity
      let crmLogged = false;
      const notesSignature = `${loNotes.programANote.trim()}||${loNotes.programBNote.trim()}`;
      if (
        updatedWs.crmContactId &&
        (loNotes.programANote.trim() || loNotes.programBNote.trim()) &&
        notesSignature !== lastLoggedNotesKey
      ) {
        const lines: string[] = ['[HomeSearch Rate Quote]'];
        if (loNotes.programANote.trim()) {
          lines.push(
            `Program A (${updatedWs.programA.label} — ${fmtPct3(updatedWs.programA.noteRate)} as of ${updatedWs.programA.noteRateUpdatedAt || 'today'}, Down Pmt: ${formatDownPaymentLabel(updatedWs.programA)}): ${loNotes.programANote.trim()}`
          );
        }
        if (loNotes.programBNote.trim()) {
          lines.push(
            `Program B (${updatedWs.programB.label} — ${fmtPct3(updatedWs.programB.noteRate)} as of ${updatedWs.programB.noteRateUpdatedAt || 'today'}, Down Pmt: ${formatDownPaymentLabel(updatedWs.programB)}): ${loNotes.programBNote.trim()}`
          );
        }
        crmLogged = await appendRateNoteToCrmContact(
          updatedWs.crmContactId,
          lines.join('\n'),
          profile?.email || 'rjain@insidermtg.com',
          profile?.name || 'Rakesh Jain'
        ).catch(() => false);
        if (crmLogged) {
          setLastLoggedNotesKey(notesSignature);
        }
      }

      setDraftWs(updatedWs);
      setDraftFin(updatedFin);
      const refreshed = await listAllWorkspaces();
      setWorkspaces(refreshed);
      setSaveMsg(
        crmLogged
          ? 'Saved! Buyer/Agent access is live & rate notes logged to Insider CRM.'
          : 'Saved! Buyer & Agent access is live.'
      );
    } catch (err: any) {
      alert(`Failed to save workspace: ${err?.message || err}`);
    } finally {
      setSaving(false);
    }
  };

  const openAddProperty = () => {
    setEditingProp(null);
    setPropAutoSaveMsg('');
    setAdminLinkParseStatus(null);
    setPropForm({
      address: '',
      city: '',
      state: '',
      zip: '',
      parcelNumber: '',
      listingUrl: '',
      purchasePrice: '',
      offerPrice: '',
      hoaDues: '',
      isAttachedCondo: false,
      propertyTaxRate: '',
      melloRoosMonthly: '',
      annualInsurance: '',
      annualFloodInsurance: '',
      beds: '',
      baths: '',
      sqft: '',
      verifiedByLo: true,
    });
    setShowAddProp(true);
  };

  const openEditProperty = (p: WorkspaceProperty) => {
    setEditingProp(p);
    setPropAutoSaveMsg('');
    setAdminLinkParseStatus(null);
    setPropForm({
      address: p.address,
      city: p.city || '',
      state: p.state || '',
      zip: p.zip || '',
      parcelNumber: p.parcelNumber || '',
      listingUrl: p.listingUrl || '',
      purchasePrice: p.purchasePrice || '',
      offerPrice: p.offerPrice || '',
      hoaDues: p.hoaDues ? p.hoaDues : '',
      isAttachedCondo: Boolean(p.isAttachedCondo),
      propertyTaxRate: p.propertyTaxRate || '',
      melloRoosMonthly: p.melloRoosMonthly ? p.melloRoosMonthly : '',
      annualInsurance: p.annualInsurance || '',
      annualFloodInsurance: p.annualFloodInsurance || '',
      beds: p.beds || '',
      baths: p.baths || '',
      sqft: p.sqft || '',
      verifiedByLo: true,
    });
    setShowAddProp(true);
  };

  const handleAdminListingUrlInput = async (rawValue: string) => {
    const parsed = parseListingUrl(rawValue);
    if (!parsed) {
      setPropForm((prev) => ({ ...prev, listingUrl: rawValue }));
      setAdminLinkParseStatus(null);
      return;
    }

    if (parsed.opaqueIdOnly) {
      setPropForm((prev) => ({ ...prev, listingUrl: parsed.url }));
      setAdminLinkParseStatus({
        tone: 'info',
        text: 'Paragon link saved! This MLS link uses a private ID instead of an address — start typing the street address below to auto-fill City, State, ZIP & APN.',
      });
      return;
    }

    if (!parsed.matched) {
      setPropForm((prev) => ({ ...prev, listingUrl: parsed.url }));
      setAdminLinkParseStatus(null);
      return;
    }

    const tax = suggestPropertyTaxRate(parsed.zip, parsed.state || propForm.state);
    setPropForm((prev) => ({
      ...prev,
      listingUrl: parsed.url,
      address: parsed.street || prev.address,
      city: parsed.city || prev.city,
      state: parsed.state || prev.state,
      zip: parsed.zip || prev.zip,
      propertyTaxRate: parsed.zip || parsed.state ? tax.rate : prev.propertyTaxRate,
    }));

    const addrLabel = [parsed.street, parsed.city, [parsed.state, parsed.zip].filter(Boolean).join(' ')]
      .filter(Boolean)
      .join(', ');
    setAdminLinkParseStatus({
      tone: 'success',
      text: `Auto-filled from ${parsed.source}: ${addrLabel} — looking up Parcel # (APN)...`,
    });

    setLookingUpParcel(true);
    try {
      const parcelRes = await lookupParcelNumber({
        street: parsed.street,
        city: parsed.city,
        state: parsed.state,
        zip: parsed.zip,
      });
      if (parcelRes?.parcelNumber) {
        setPropForm((prev) => ({ ...prev, parcelNumber: parcelRes.parcelNumber }));
        setAdminLinkParseStatus({
          tone: 'success',
          text: `Auto-filled from ${parsed.source}: ${addrLabel} (Tax ${fmtPct3(tax.rate)} · APN ${parcelRes.parcelNumber})`,
        });
      } else {
        setAdminLinkParseStatus({
          tone: 'success',
          text: `Auto-filled from ${parsed.source}: ${addrLabel} (Tax ${fmtPct3(tax.rate)})`,
        });
      }
    } catch {
      setAdminLinkParseStatus({
        tone: 'success',
        text: `Auto-filled from ${parsed.source}: ${addrLabel} (Tax ${fmtPct3(tax.rate)})`,
      });
    } finally {
      setLookingUpParcel(false);
    }
  };

  const handleAdminParcelLookup = async () => {
    if (!propForm.address.trim()) return;
    setLookingUpParcel(true);
    try {
      const res = await lookupParcelNumber({
        street: propForm.address,
        city: propForm.city,
        state: propForm.state,
        zip: propForm.zip,
      });
      if (res?.parcelNumber) {
        setPropForm((prev) => ({ ...prev, parcelNumber: res.parcelNumber }));
        setPropAutoSaveMsg(`Found APN ${res.parcelNumber} (${res.county})`);
      } else {
        setPropAutoSaveMsg('Parcel # not found automatically for this address — you can type it manually.');
      }
    } finally {
      setLookingUpParcel(false);
    }
  };

  const handleSelectAssistedAdminAddress = async (addr: ParsedAddressSelection) => {
    if (!draftWs) return;
    const tax = suggestPropertyTaxRate(addr.zip, addr.state || propForm.state);
    const baseForm = {
      ...propForm,
      address: addr.street,
      city: addr.city || propForm.city,
      state: (addr.state || propForm.state || 'CA').toUpperCase(),
      zip: addr.zip || propForm.zip,
      propertyTaxRate: tax.rate,
    };
    setPropForm(baseForm);
    setLookingUpParcel(true);
    setPropAutoSaveMsg('Looking up Parcel Number (APN) & saving...');

    let resolvedApn = baseForm.parcelNumber.trim();
    try {
      const parcelRes = await lookupParcelNumber({
        street: baseForm.address,
        city: baseForm.city,
        state: baseForm.state,
        zip: baseForm.zip,
        lat: addr.lat,
        lng: addr.lng,
      });
      if (parcelRes?.parcelNumber) {
        resolvedApn = parcelRes.parcelNumber;
        setPropForm((prev) => ({ ...prev, parcelNumber: resolvedApn }));
      }
    } catch {
      // Non-fatal
    } finally {
      setLookingUpParcel(false);
    }

    const nextForm = { ...baseForm, parcelNumber: resolvedApn };
    const now = new Date().toISOString();
    const numericFields = {
      address: nextForm.address,
      city: nextForm.city,
      state: nextForm.state,
      zip: nextForm.zip,
      parcelNumber: resolvedApn || undefined,
      listingUrl: nextForm.listingUrl.trim() || undefined,
      purchasePrice: Number(nextForm.purchasePrice) || 0,
      offerPrice: Number(nextForm.offerPrice) > 0 ? Number(nextForm.offerPrice) : undefined,
      hoaDues: Number(nextForm.hoaDues) || 0,
      isAttachedCondo: Boolean(nextForm.isAttachedCondo),
      propertyTaxRate: Number(nextForm.propertyTaxRate) || tax.rate,
      melloRoosMonthly: Number(nextForm.melloRoosMonthly) || 0,
      annualInsurance: Number(nextForm.annualInsurance) > 0 ? Number(nextForm.annualInsurance) : undefined,
      annualFloodInsurance: Number(nextForm.annualFloodInsurance) > 0 ? Number(nextForm.annualFloodInsurance) : undefined,
      beds: Number(nextForm.beds) || undefined,
      baths: Number(nextForm.baths) || undefined,
      sqft: Number(nextForm.sqft) || undefined,
    };
    const record: WorkspaceProperty = editingProp
      ? {
          ...editingProp,
          ...numericFields,
          verifiedByLo: nextForm.verifiedByLo,
          verifiedAt: nextForm.verifiedByLo ? now : editingProp.verifiedAt,
          updatedAt: now,
        }
      : {
          id: `prop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          ...numericFields,
          addedByRole: 'lo',
          addedByName: profile?.name || 'Rakesh Jain',
          addedByEmail: profile?.email || 'rjain@insidermtg.com',
          verifiedByLo: nextForm.verifiedByLo,
          verifiedAt: nextForm.verifiedByLo ? now : undefined,
          selectedForCompare: true,
          notes: [],
          createdAt: now,
          updatedAt: now,
        };

    try {
      await saveProperty(draftWs.id, record);
      setEditingProp(record);
      setPropAutoSaveMsg(
        `Auto-saved "${record.address}" (Tax ${fmtPct3(record.propertyTaxRate)}${
          resolvedApn ? ` · APN ${resolvedApn}` : ''
        })`
      );
    } catch (err: any) {
      setPropAutoSaveMsg(`Could not auto-save: ${err?.message || 'error'}`);
    }
  };

  const handleSaveProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftWs) return;
    if (!propForm.address.trim() || !Number(propForm.purchasePrice)) {
      alert('Address and Purchase Price are required.');
      return;
    }
    const now = new Date().toISOString();
    const numericFields = {
      address: propForm.address.trim(),
      city: propForm.city.trim(),
      state: propForm.state.trim().toUpperCase(),
      zip: propForm.zip.trim(),
      parcelNumber: propForm.parcelNumber.trim() || undefined,
      listingUrl: propForm.listingUrl.trim() || undefined,
      purchasePrice: Number(propForm.purchasePrice) || 0,
      offerPrice: Number(propForm.offerPrice) > 0 ? Number(propForm.offerPrice) : undefined,
      hoaDues: Number(propForm.hoaDues) || 0,
      isAttachedCondo: Boolean(propForm.isAttachedCondo),
      propertyTaxRate: Number(propForm.propertyTaxRate) || 1.17,
      melloRoosMonthly: Number(propForm.melloRoosMonthly) || 0,
      annualInsurance: Number(propForm.annualInsurance) > 0 ? Number(propForm.annualInsurance) : undefined,
      annualFloodInsurance: Number(propForm.annualFloodInsurance) > 0 ? Number(propForm.annualFloodInsurance) : undefined,
      beds: Number(propForm.beds) || undefined,
      baths: Number(propForm.baths) || undefined,
      sqft: Number(propForm.sqft) || undefined,
    };
    const record: WorkspaceProperty = editingProp
      ? {
          ...editingProp,
          ...numericFields,
          verifiedByLo: propForm.verifiedByLo,
          verifiedAt: propForm.verifiedByLo ? now : editingProp.verifiedAt,
          updatedAt: now,
        }
      : {
          id: `prop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          ...numericFields,
          addedByRole: 'lo',
          addedByName: profile?.name || 'Rakesh Jain',
          addedByEmail: profile?.email || 'rjain@insidermtg.com',
          verifiedByLo: propForm.verifiedByLo,
          verifiedAt: propForm.verifiedByLo ? now : undefined,
          selectedForCompare: true,
          notes: [],
          createdAt: now,
          updatedAt: now,
        };

    await saveProperty(draftWs.id, record);
    setShowAddProp(false);
    setEditingProp(null);
  };

  const handleRefreshCommute = async (prop: WorkspaceProperty) => {
    if (!draftWs) return;
    setComputingCommuteId(prop.id);
    try {
      await computePropertyCommutesViaCloud(draftWs.id, prop.id);
    } catch (err: any) {
      alert(err?.message || 'Commute lookup requires GOOGLE_MAPS_API_KEY configured in Firebase Secrets.');
    } finally {
      setComputingCommuteId(null);
    }
  };

  const handleCopyPortalLink = () => {
    const url = `${window.location.origin}/homesearch/`;
    navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const pendingRequests = useMemo(() => requests.filter((r) => r.status === 'pending'), [requests]);

  const filteredCrmBuyers = useMemo(() => {
    const q = crmBuyerSearch.trim().toLowerCase();
    if (!q) return [];
    return crmEntries
      .filter((e) => {
        if (e.status === 'archived') return false;
        const hay = `${e.displayName} ${(e.emails || []).join(' ')} ${(e.memberNames || []).join(' ')}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 6);
  }, [crmEntries, crmBuyerSearch]);

  const filteredCrmAgents = useMemo(() => {
    const q = crmAgentSearch.trim().toLowerCase();
    if (!q) return [];
    return crmEntries
      .filter((e) => {
        if (e.status === 'archived') return false;
        const hay = `${e.displayName} ${e.company || ''} ${(e.emails || []).join(' ')}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        const aIsRealtor = (a.roles || []).includes('real_estate_agent') ? 0 : 1;
        const bIsRealtor = (b.roles || []).includes('real_estate_agent') ? 0 : 1;
        return aIsRealtor - bIsRealtor;
      })
      .slice(0, 6);
  }, [crmEntries, crmAgentSearch]);

  const handleLinkCrmBuyer = async (entry: CrmIndexEntry) => {
    if (!draftWs || !draftFin) return;
    let emails = (entry.emails || []).map(normalizeEmail).filter(Boolean);
    let nextAgentName = draftWs.agentName || '';
    let nextAgentEmail = draftWs.agentEmail || '';
    let nextAgentId = draftWs.crmAgentContactId;
    let importedBorrowers = [
      createBlankBorrower(
        (entry.displayName || '').split(/\s+/)[0] || entry.displayName,
        (entry.displayName || '').split(/\s+/).slice(1).join(' '),
        emails[0] || '',
        entry.phones?.[0] || ''
      ),
    ];
    let displayName = entry.displayName;
    const familyHints: SuggestedFamilyMember[] = [];

    let extractedTotals = aggregateBorrowerFinancials(importedBorrowers);
    let reserveEligible = 0;
    let debtsPayoff = 0;

    // Pull full CRM contact to import ALL household members + CRM Income/Assets/Liabilities,
    // auto-detect spouse in extendedFamily, surface familyGroup / connections, and auto-link agent
    try {
      const full = await loadContact(entry.id);
      if (full) {
        const extracted = extractHomeSearchFinancialsFromCrm(full);
        importedBorrowers = [...extracted.borrowers];
        extractedTotals = extracted.totals;
        reserveEligible = extracted.totals.reserveEligibleRemainingAssets || 0;
        debtsPayoff = extracted.totals.debtsToBePaidOffAtClosing || 0;
        emails = Array.from(new Set([...emails, ...extracted.buyerEmails]));

        // Check extendedFamily (auto-add spouse/wife/husband/partner; suggest others)
        for (const ext of full.extendedFamily || []) {
          const rel = (ext.relationship || '').trim();
          const relLower = rel.toLowerCase();
          const extName = (ext.name || '').trim();
          if (!extName) continue;
          const parts = extName.split(/\s+/);
          const first = parts[0] || extName;
          const last = parts.slice(1).join(' ') || importedBorrowers[0]?.lastName || '';
          const extEmail = normalizeEmail(ext.email || '');
          const isSpouse = /wife|husband|spouse|partner/.test(relLower);

          const alreadyIn = importedBorrowers.some(
            (b) => b.firstName.trim().toLowerCase() === first.toLowerCase()
          );
          if (isSpouse && !alreadyIn) {
            importedBorrowers.push(createBlankBorrower(first, last, extEmail, ext.phone || ''));
            if (extEmail && !emails.includes(extEmail)) emails.push(extEmail);
          } else if (!alreadyIn) {
            familyHints.push({
              id: `ext_${ext.id}`,
              firstName: first,
              lastName: last,
              email: extEmail,
              phone: ext.phone || '',
              label: rel || 'CRM Family',
            });
          }
        }

        // Check same familyGroup or family connections in CRM directory
        if (full.familyGroup) {
          const fgLower = full.familyGroup.trim().toLowerCase();
          crmEntries
            .filter((e) => e.id !== full.id && (e.familyGroup || '').trim().toLowerCase() === fgLower)
            .forEach((relEntry) => {
              const parts = (relEntry.displayName || '').trim().split(/\s+/);
              familyHints.push({
                id: `fg_${relEntry.id}`,
                firstName: parts[0] || relEntry.displayName,
                lastName: parts.slice(1).join(' '),
                email: normalizeEmail(relEntry.emails?.[0] || ''),
                phone: relEntry.phones?.[0] || '',
                label: relEntry.familyRole || 'CRM Family Group',
              });
            });
        }

        for (const conn of full.connections || []) {
          if (conn.relationshipType === 'real_estate_agent' && conn.targetContactId && !nextAgentEmail) {
            const agentEntry = crmEntries.find((e) => e.id === conn.targetContactId);
            if (agentEntry) {
              nextAgentName = agentEntry.displayName;
              nextAgentEmail = agentEntry.emails?.[0] || '';
              nextAgentId = agentEntry.id;
            }
          } else if (
            conn.targetContactId &&
            ['family_parent_child', 'family_sibling_relative', 'other'].includes(conn.relationshipType)
          ) {
            const relEntry = crmEntries.find((e) => e.id === conn.targetContactId);
            if (relEntry && !familyHints.some((f) => f.id === `fg_${relEntry.id}`)) {
              const parts = (relEntry.displayName || '').trim().split(/\s+/);
              familyHints.push({
                id: `conn_${relEntry.id}`,
                firstName: parts[0] || relEntry.displayName,
                lastName: parts.slice(1).join(' '),
                email: normalizeEmail(relEntry.emails?.[0] || ''),
                phone: relEntry.phones?.[0] || '',
                label: conn.note || 'CRM Connection',
              });
            }
          }
        }

        const formatted = formatHouseholdDisplayName(importedBorrowers);
        if (formatted) displayName = formatted;
      }
    } catch {
      // ignore optional lookup errors
    }

    setSuggestedFamily(familyHints);
    setDraftWs({
      ...draftWs,
      displayName,
      buyerEmails: emails,
      crmContactId: entry.id,
      agentName: nextAgentName,
      agentEmail: nextAgentEmail,
      crmAgentContactId: nextAgentId,
    });
    setDraftFin({
      ...draftFin,
      borrowers: importedBorrowers,
      useDirectTotals: false,
      totals: {
        ...extractedTotals,
        reserveEligibleRemainingAssets: reserveEligible,
        debtsToBePaidOffAtClosing: debtsPayoff,
      },
      lastSyncedFromCrmAt: new Date().toISOString(),
    });
    setBuyerEmailsText(emails.join(', '));
    setCrmBuyerSearch('');
    setManualFinancialsMode(false);
  };

  const handleLinkCrmAgent = (entry: CrmIndexEntry) => {
    if (!draftWs) return;
    setDraftWs({
      ...draftWs,
      agentName: entry.displayName,
      agentEmail: normalizeEmail(entry.emails?.[0] || ''),
      crmAgentContactId: entry.id,
    });
    setCrmAgentSearch('');
    setShowCrmAgentPicker(false);
  };

  const handleSyncFinancialsFromCrm = async () => {
    if (!draftWs?.crmContactId) return;
    const entry = crmEntries.find((e) => e.id === draftWs.crmContactId);
    if (entry) {
      await handleLinkCrmBuyer(entry);
      setSaveMsg('Pulled latest Income, Assets & Liabilities from Insider CRM — click Save Changes to publish.');
    }
  };

  const handleCreateCrmRecord = async (kind: 'buyer' | 'agent') => {
    if (!draftWs) return;
    setSavingToCrm(kind);
    try {
      const loEmail = profile?.email || 'rjain@insidermtg.com';
      const loName = loEmail.includes('david') || loEmail.includes('dsider') ? 'David Sider' : 'Rakesh Jain';
      const blank = createEmptyContact(loName, loEmail);

      if (kind === 'buyer') {
        const name = draftWs.displayName.trim();
        const emails = buyerEmailsText.split(/[,;\n]+/).map(normalizeEmail).filter(Boolean);
        if (!name) {
          alert('Enter a Buyer / Household Name first.');
          return;
        }
        const parts = name.split(/\s+/);
        blank.displayName = name;
        blank.roles = ['client'];
        blank.tags = ['WIP'];
        blank.members[0].firstName = parts[0] || name;
        blank.members[0].lastName = parts.slice(1).join(' ');
        blank.members[0].emails = emails;
        const saved = await saveContact(blank, loEmail);
        setCrmEntries((prev) => [...prev, saved]);
        setDraftWs({ ...draftWs, crmContactId: saved.id });
        setSaveMsg(`Added "${name}" to Insider CRM!`);
      } else {
        const name = (draftWs.agentName || '').trim();
        const email = normalizeEmail(draftWs.agentEmail || '');
        if (!name && !email) {
          alert('Enter an Agent Name or Email first.');
          return;
        }
        const parts = (name || email).split(/\s+/);
        blank.displayName = name || email;
        blank.roles = ['real_estate_agent'];
        blank.tags = ['Referral Partner'];
        blank.members[0].firstName = parts[0] || name;
        blank.members[0].lastName = parts.slice(1).join(' ');
        blank.members[0].emails = email ? [email] : [];
        const saved = await saveContact(blank, loEmail);
        setCrmEntries((prev) => [...prev, saved]);
        setDraftWs({ ...draftWs, crmAgentContactId: saved.id });
        setSaveMsg(`Added agent "${blank.displayName}" to Insider CRM!`);
      }
    } catch (err: any) {
      alert(`Could not save to Insider CRM: ${err?.message || err}`);
    } finally {
      setSavingToCrm(null);
    }
  };

  const handleOpenRequestInPdfModal = async (req: PreApprovalRequest) => {
    const ws = workspaces.find((w) => w.id === req.workspaceId);
    if (!ws) {
      alert('Workspace not found for this request.');
      return;
    }
    await selectWorkspace(ws);
    // Load the specific property if in state, or build fallback
    const matched = properties.find((p) => p.id === req.propertyId);
    const propForModal: WorkspaceProperty = matched || {
      id: req.propertyId,
      address: req.propertyAddress,
      city: '',
      state: 'CA',
      zip: '',
      purchasePrice: req.purchasePrice,
      hoaDues: 0,
      propertyTaxRate: 1.17,
      melloRoosMonthly: 0,
      addedByRole: req.requestedByRole,
      addedByName: req.requestedByName,
      addedByEmail: req.requestedByEmail,
      verifiedByLo: false,
      selectedForCompare: true,
      notes: [],
      createdAt: req.createdAt,
      updatedAt: req.createdAt,
    };
    setPdfModal({ property: propForModal, programKey: req.programKey, requestId: req.id });
  };

  const renderProgramEditor = (
    title: string,
    programKey: 'programA' | 'programB',
    guardrailsKey: 'programAGuardrails' | 'programBGuardrails'
  ) => {
    if (!draftWs || !draftFin) return null;
    const prog = draftWs[programKey];
    const guard = draftFin[guardrailsKey];
    const sched = prog.closingCostSchedule || createDefaultClosingCostSchedule();
    const isProgA = programKey === 'programA';
    const noteField = isProgA ? 'programANote' : 'programBNote';
    const dpMode = prog.downPaymentMode || 'percent';

    const todayLocal = () => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    const setProg = (patch: Partial<LoanProgramTerms>) =>
      setDraftWs({ ...draftWs, [programKey]: { ...prog, ...patch } });
    const setSched = (patch: Partial<typeof sched>) =>
      setProg({ closingCostSchedule: { ...sched, ...patch } });
    const setGuard = (patch: Partial<ProgramGuardrails>) =>
      setDraftFin({ ...draftFin, [guardrailsKey]: { ...guard, ...patch } });

    const handleLogSingleNoteToCrm = async () => {
      if (!draftWs.crmContactId) {
        alert('Link this buyer to Insider CRM first to log quote notes to CRM.');
        return;
      }
      const noteBody = (loNotes[noteField] || '').trim();
      if (!noteBody) {
        alert('Enter a private quote note first.');
        return;
      }
      setLoggingNoteKey(isProgA ? 'A' : 'B');
      try {
        const text = `[HomeSearch Rate Quote — Program ${isProgA ? 'A' : 'B'}: ${prog.label} @ ${fmtPct3(prog.noteRate)} (as of ${prog.noteRateUpdatedAt || todayLocal()}), Down Pmt: ${formatDownPaymentLabel(prog)}]\n${noteBody}`;
        const ok = await appendRateNoteToCrmContact(
          draftWs.crmContactId,
          text,
          profile?.email || 'rjain@insidermtg.com',
          profile?.name || 'Rakesh Jain'
        );
        if (ok) {
          setSaveMsg(`Logged Program ${isProgA ? 'A' : 'B'} rate quote note to Insider CRM!`);
        }
      } finally {
        setLoggingNoteKey(null);
      }
    };

    return (
      <div style={{ ...cardStyle, borderTop: `4px solid ${programKey === 'programA' ? '#0468E9' : '#060A2D'}` }}>
        <h3 style={{ fontSize: '1.05rem', marginBottom: '0.85rem', color: '#060A2D' }}>{title}</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle}>Display Label</label>
            <input
              style={inputStyle}
              value={prog.label}
              onChange={(e) => setProg({ label: e.target.value })}
              placeholder="e.g., Conventional 20% Down"
            />
          </div>
          <div>
            <label style={labelStyle}>Loan Type</label>
            <select
              style={inputStyle}
              value={prog.loanType}
              onChange={(e) => {
                const lt = e.target.value as LoanType;
                setProg({
                  loanType: lt,
                  includeImpounds: lt === 'FHA' || lt === 'VA' ? true : prog.includeImpounds !== false,
                });
              }}
            >
              <option value="Conventional">Conventional</option>
              <option value="FHA">FHA</option>
              <option value="VA">VA</option>
              <option value="Non-QM">Non-QM</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>Term (Months)</label>
            <select
              style={inputStyle}
              value={prog.loanTermMonths}
              onChange={(e) => setProg({ loanTermMonths: Number(e.target.value) as LoanTermMonths })}
            >
              <option value={360}>30-Year Fixed (360)</option>
              <option value={240}>20-Year Fixed (240)</option>
              <option value={180}>15-Year Fixed (180)</option>
            </select>
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <label style={{ ...labelStyle, marginBottom: 0 }}>Down Payment</label>
                <div style={{ display: 'inline-flex', background: '#f1f5f9', borderRadius: '6px', padding: '2px', fontSize: '0.7rem' }}>
                  <button
                    type="button"
                    onClick={() => setProg({ downPaymentMode: 'percent' })}
                    style={{
                      padding: '2px 7px',
                      borderRadius: '4px',
                      border: 'none',
                      cursor: 'pointer',
                      fontWeight: 700,
                      background: dpMode === 'percent' ? '#0468E9' : 'transparent',
                      color: dpMode === 'percent' ? '#fff' : '#475569',
                    }}
                  >
                    %
                  </button>
                  <button
                    type="button"
                    onClick={() => setProg({ downPaymentMode: 'fixed_amount' })}
                    style={{
                      padding: '2px 7px',
                      borderRadius: '4px',
                      border: 'none',
                      cursor: 'pointer',
                      fontWeight: 700,
                      background: dpMode === 'fixed_amount' ? '#0468E9' : 'transparent',
                      color: dpMode === 'fixed_amount' ? '#fff' : '#475569',
                    }}
                  >
                    Fixed $
                  </button>
                </div>
              </div>
              {dpMode === 'fixed_amount' ? (
                <NumericFormat
                  thousandSeparator=","
                  decimalScale={0}
                  allowNegative={false}
                  isAllowed={({ floatValue }) => floatValue === undefined || floatValue <= 99999999}
                  style={inputStyle}
                  placeholder="200,000"
                  value={prog.downPaymentAmount || ''}
                  onValueChange={(vals) => setProg({ downPaymentAmount: vals.floatValue || 0 })}
                />
              ) : (
                <input
                  type="number"
                  step="0.001"
                  style={inputStyle}
                  value={prog.downPaymentPercent}
                  onChange={(e) => setProg({ downPaymentPercent: Number(e.target.value) || 0 })}
                />
              )}
            </div>

            <div>
              <label style={labelStyle}>Note Rate (%) &amp; Rate Date</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 105px', gap: '4px' }}>
                <input
                  type="number"
                  step="0.001"
                  style={inputStyle}
                  value={prog.noteRate}
                  onChange={(e) =>
                    setProg({
                      noteRate: Number(e.target.value) || 0,
                      noteRateUpdatedAt: todayLocal(),
                    })
                  }
                />
                <input
                  type="text"
                  readOnly
                  disabled
                  value={prog.noteRateUpdatedAt || '—'}
                  title="Auto-updates whenever Note Rate changes (visible to LO, Buyer & Agent)"
                  style={{
                    ...inputStyle,
                    background: '#f1f5f9',
                    color: '#64748b',
                    fontSize: '0.74rem',
                    textAlign: 'center',
                    cursor: 'not-allowed',
                    padding: '0.45rem 0.35rem',
                  }}
                />
              </div>
            </div>
          </div>
          <div>
            <label style={labelStyle}>Lender Fees ($)</label>
            <input
              type="number"
              style={inputStyle}
              value={sched.lenderFees}
              onChange={(e) => setSched({ lenderFees: Number(e.target.value) || 0 })}
            />
          </div>
          <div>
            <label style={labelStyle}>Origination / Discount Pts (%)</label>
            <input
              type="number"
              step="0.001"
              style={inputStyle}
              value={sched.originationPointsPct}
              onChange={(e) => setSched({ originationPointsPct: Number(e.target.value) || 0 })}
            />
          </div>
          <div>
            <label style={labelStyle}>Appraisal ($) / Credit ($)</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
              <input
                type="number"
                style={inputStyle}
                value={sched.appraisalFee}
                onChange={(e) => setSched({ appraisalFee: Number(e.target.value) || 0 })}
                title="Appraisal fee"
              />
              <input
                type="number"
                style={inputStyle}
                value={sched.creditReportFee}
                onChange={(e) => setSched({ creditReportFee: Number(e.target.value) || 0 })}
                title="Credit report, flood & tax service"
              />
            </div>
          </div>
          <div>
            <label style={labelStyle}>Title (% loan) / Escrow (% price)</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
              <input
                type="number"
                step="0.001"
                style={inputStyle}
                value={sched.titleRatePct}
                onChange={(e) => setSched({ titleRatePct: Number(e.target.value) || 0 })}
                title="Lender title policy % of loan"
              />
              <input
                type="number"
                step="0.001"
                style={inputStyle}
                value={sched.escrowRatePct}
                onChange={(e) => setSched({ escrowRatePct: Number(e.target.value) || 0 })}
                title="Buyer escrow % of price"
              />
            </div>
          </div>
          <div>
            <label style={labelStyle}>HOA Cert ($) / Recording ($)</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
              <input
                type="number"
                style={inputStyle}
                value={sched.hoaCertFee}
                onChange={(e) => setSched({ hoaCertFee: Number(e.target.value) || 0 })}
                title="HOA cert/demand fee (applied when HOA > 0)"
              />
              <input
                type="number"
                style={inputStyle}
                value={sched.recordingAndNotaryFee}
                onChange={(e) => setSched({ recordingAndNotaryFee: Number(e.target.value) || 0 })}
                title="Recording, notary & wire"
              />
            </div>
          </div>
          <div>
            <label style={labelStyle}>Default Seller Credit ($)</label>
            <input
              type="number"
              style={inputStyle}
              value={prog.sellerCredit}
              onChange={(e) => setProg({ sellerCredit: Number(e.target.value) || 0 })}
            />
          </div>
          {['Conventional', 'Non-QM'].includes(prog.loanType) && (
            <div>
              <label style={labelStyle}>Annual MI Factor (% if &lt;20% dn)</label>
              <input
                type="number"
                step="0.001"
                style={inputStyle}
                value={prog.manualMIFactor ?? 0}
                onChange={(e) => setProg({ manualMIFactor: Number(e.target.value) || 0 })}
              />
            </div>
          )}
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 600, color: '#0f172a', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={
                  prog.loanType === 'FHA' || prog.loanType === 'VA'
                    ? true
                    : prog.includeImpounds !== false
                }
                disabled={prog.loanType === 'FHA' || prog.loanType === 'VA'}
                onChange={(e) => setProg({ includeImpounds: e.target.checked })}
              />
              Include Impounds (Property Taxes &amp; Homeowners Insurance)
              {(prog.loanType === 'FHA' || prog.loanType === 'VA') && (
                <span style={{ fontSize: '0.73rem', color: '#64748b', fontWeight: 500 }}>
                  (Required for {prog.loanType})
                </span>
              )}
            </label>
          </div>
          {prog.loanType === 'FHA' && (
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={prog.financeUFMIP !== false}
                  onChange={(e) => setProg({ financeUFMIP: e.target.checked })}
                />
                Finance 1.75% FHA UFMIP into loan amount
              </label>
            </div>
          )}
          {prog.loanType === 'VA' && (
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={Boolean(prog.vaExempt)}
                  onChange={(e) => setProg({ vaExempt: e.target.checked })}
                />
                VA Funding Fee Exempt
              </label>
              {!prog.vaExempt && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={prog.financeVAFundingFee !== false}
                    onChange={(e) => setProg({ financeVAFundingFee: e.target.checked })}
                  />
                  Finance VA Funding Fee
                </label>
              )}
            </div>
          )}
        </div>

        {/* Private DTI & Reserves Guardrails */}
        <div
          style={{
            marginTop: '1rem',
            paddingTop: '0.9rem',
            borderTop: '1px dashed #cbd5e1',
          }}
        >
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0468E9', textTransform: 'uppercase', marginBottom: '0.6rem' }}>
            Private Qualification Limits (Hidden From Agent)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem', marginBottom: '0.65rem' }}>
            <div>
              <label style={labelStyle}>Caution DTI %</label>
              <input
                type="number"
                step="0.001"
                style={inputStyle}
                value={guard.warnDti}
                onChange={(e) => setGuard({ warnDti: Number(e.target.value) || 43 })}
              />
            </div>
            <div>
              <label style={labelStyle}>Target Max %</label>
              <input
                type="number"
                step="0.001"
                style={inputStyle}
                value={guard.targetMaxDti}
                onChange={(e) => setGuard({ targetMaxDti: Number(e.target.value) || 45 })}
              />
            </div>
            <div>
              <label style={labelStyle}>Hard Max %</label>
              <input
                type="number"
                step="0.001"
                style={inputStyle}
                value={guard.hardMaxDti}
                onChange={(e) => setGuard({ hardMaxDti: Number(e.target.value) || 50 })}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            <div>
              <label style={labelStyle}>Required Post-Closing Reserves</label>
              <select
                style={inputStyle}
                value={guard.reservesMode}
                onChange={(e) =>
                  setGuard({ reservesMode: e.target.value as 'months_pitia' | 'fixed_amount' })
                }
              >
                <option value="months_pitia">Months of PITIA</option>
                <option value="fixed_amount">Fixed Dollar Amount</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>
                {guard.reservesMode === 'months_pitia' ? 'Months Required' : 'Reserves Amount ($)'}
              </label>
              {guard.reservesMode === 'months_pitia' ? (
                <input
                  type="number"
                  step="1"
                  min="0"
                  style={inputStyle}
                  value={guard.requiredReservesMonths}
                  onChange={(e) => setGuard({ requiredReservesMonths: Number(e.target.value) || 0 })}
                />
              ) : (
                <input
                  type="number"
                  step="1000"
                  min="0"
                  style={inputStyle}
                  value={guard.requiredReservesFixed}
                  onChange={(e) => setGuard({ requiredReservesFixed: Number(e.target.value) || 0 })}
                />
              )}
            </div>
          </div>
        </div>

        {/* Strictly LO-Only Private Quote / Lender / Promotion Notes (linked to Insider CRM Notes) */}
        <div
          style={{
            marginTop: '1rem',
            paddingTop: '0.85rem',
            borderTop: '1px dashed #cbd5e1',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#92400e', textTransform: 'uppercase' }}>
              Private LO Quote Notes (Hidden from Buyer &amp; Agent)
            </span>
            {draftWs.crmContactId && (
              <button
                type="button"
                disabled={loggingNoteKey === (isProgA ? 'A' : 'B')}
                onClick={handleLogSingleNoteToCrm}
                style={{
                  background: '#fffbeb',
                  border: '1px solid #fcd34d',
                  color: '#92400e',
                  borderRadius: '6px',
                  padding: '2px 8px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {loggingNoteKey === (isProgA ? 'A' : 'B') ? 'Logging...' : '+ Log to CRM Notes'}
              </button>
            )}
          </div>
          <textarea
            rows={2}
            style={{ ...inputStyle, fontSize: '0.8rem', background: '#fffbeb', borderColor: '#fde68a' }}
            placeholder="Lender name, rate sheet promo, credit tier, points/lock assumptions..."
            value={loNotes[noteField] || ''}
            onChange={(e) =>
              setLoNotes({ ...loNotes, workspaceId: draftWs.id, [noteField]: e.target.value })
            }
          />
        </div>
      </div>
    );
  };

  return (
    <div style={{ maxWidth: '1320px', margin: '0 auto', padding: '1rem 0 3rem' }}>
      {/* Top Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <Link
            href="/admin/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.85rem',
              color: '#475569',
              marginBottom: '4px',
            }}
          >
            <ArrowLeft size={14} /> Back to Admin Portal
          </Link>
          <h1 style={{ fontSize: '1.75rem', margin: 0, color: '#060A2D' }}>
            HomeSearch &amp; Pre-Approval Desk
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.9rem', color: '#475569' }}>
            Configure buyer financials, reserves, two loan programs (A &amp; B), verify homes, and issue Team Insider Pre-Approval PDFs.
          </p>
        </div>

        {!launchedFromCrm && (
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleCreateNew}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '0.6rem 1.1rem',
                borderRadius: '8px',
                border: 'none',
                background: '#060A2D',
                color: '#fff',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '0.85rem',
              }}
            >
              <Plus size={16} /> New Buyer Workspace
            </button>
          </div>
        )}
      </div>

      {/* Unread LO Activity Alerts Feed (New Homes, Exceeds Limit, 7+ Day Return) */}
      {loAlerts.length > 0 && (
        <div
          style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '12px',
            padding: '0.85rem 1.05rem',
            marginBottom: '1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.55rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.88rem', color: '#991b1b' }}>
              <Bell size={16} /> Buyer Activity Alerts ({loAlerts.length})
            </div>
            <button
              type="button"
              onClick={async () => {
                await Promise.all(loAlerts.map((a) => markLoAlertRead(a.id).catch(() => {})));
              }}
              style={{
                background: '#fff',
                border: '1px solid #fca5a5',
                color: '#991b1b',
                borderRadius: '7px',
                padding: '0.28rem 0.65rem',
                fontSize: '0.74rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Mark All Read
            </button>
          </div>
          {loAlerts.slice(0, 4).map((al) => (
            <div
              key={al.id}
              style={{
                background: '#fff',
                border: '1px solid #fee2e2',
                borderRadius: '9px',
                padding: '0.6rem 0.8rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '0.75rem',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ flex: '1 1 280px' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#060A2D' }}>
                  {al.workspaceName} — {al.headline}
                </div>
                <div style={{ fontSize: '0.76rem', color: '#475569', marginTop: '2px' }}>
                  {al.summary}
                </div>
                {al.talkingPoint && (
                  <div style={{ fontSize: '0.74rem', color: '#1d4ed8', marginTop: '3px', fontStyle: 'italic' }}>
                    Tip: &ldquo;{al.talkingPoint}&rdquo;
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => markLoAlertRead(al.id)}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  color: '#475569',
                  borderRadius: '7px',
                  padding: '0.28rem 0.6rem',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Dismiss
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Pending Pre-Approval Requests Banner */}
      {pendingRequests.length > 0 && (
        <div
          style={{
            background: '#fff7ed',
            border: '1px solid #fdba74',
            borderRadius: '12px',
            padding: '0.85rem 1.1rem',
            marginBottom: '1.25rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#9a3412', fontWeight: 600 }}>
            <Bell size={18} />
            <span>
              {pendingRequests.length} pending Pre-Approval Letter{' '}
              {pendingRequests.length === 1 ? 'request' : 'requests'} awaiting LO review
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            style={{
              padding: '0.45rem 0.9rem',
              borderRadius: '8px',
              border: 'none',
              background: '#ea580c',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer',
              fontSize: '0.82rem',
            }}
          >
            Review Requests
          </button>
        </div>
      )}

      {/* Full-Width Single-Column Workspace Layout */}
      <div>
        {loading && !draftWs ? (
          <div style={{ ...cardStyle, textAlign: 'center', padding: '2rem', color: '#64748b' }}>
            Loading buyer workspace...
          </div>
        ) : !draftWs ? (
          <div style={{ ...cardStyle, textAlign: 'center', padding: '2.5rem' }}>
            <p style={{ margin: '0 0 1rem', color: '#475569' }}>
              No buyer workspaces yet. Click <strong>+ New Buyer Workspace</strong> to start, or launch HomeSearch directly from any contact in Insider CRM.
            </p>
            <button
              type="button"
              onClick={handleCreateNew}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '0.6rem 1.1rem',
                borderRadius: '8px',
                border: 'none',
                background: '#0468E9',
                color: '#fff',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: '0.85rem',
              }}
            >
              <Plus size={16} /> New Buyer Workspace
            </button>
          </div>
        ) : null}

        {/* Main Workspace Content */}
        <div>
          {/* Sticky Workspace Action & Save Bar (Always 1 click away — no scrolling to bottom) */}
          {draftWs && draftFin && (
            <div
              style={{
                position: 'sticky',
                top: '0.5rem',
                zIndex: 20,
                background: 'rgba(255,255,255,0.96)',
                backdropFilter: 'blur(8px)',
                border: '1px solid #cbd5e1',
                borderRadius: '12px',
                padding: '0.65rem 1rem',
                marginBottom: '0.9rem',
                boxShadow: '0 4px 14px rgba(6,10,45,0.07)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.65rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                {workspaces.length > 1 ? (
                  <select
                    aria-label="Switch active buyer"
                    value={selectedId || ''}
                    onChange={(e) => {
                      const next = workspaces.find((w) => w.id === e.target.value);
                      if (next) selectWorkspace(next);
                    }}
                    style={{
                      fontSize: '0.95rem',
                      fontWeight: 700,
                      color: '#060A2D',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      padding: '0.35rem 0.65rem',
                      background: '#f8fafc',
                      cursor: 'pointer',
                    }}
                  >
                    {workspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.displayName || 'Unnamed Buyer'}
                      </option>
                    ))}
                    {!workspaces.some((w) => w.id === draftWs.id) && (
                      <option value={draftWs.id}>{draftWs.displayName || 'New Buyer Workspace'} (Unsaved)</option>
                    )}
                  </select>
                ) : (
                  <strong style={{ fontSize: '0.98rem', color: '#060A2D' }}>
                    {draftWs.displayName || 'New Buyer Workspace'}
                  </strong>
                )}
                {draftWs.crmContactId && (
                  <Link
                    href={`/admin/contacts/?contactId=${encodeURIComponent(draftWs.crmContactId)}`}
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      color: '#0468E9',
                      background: '#eff6ff',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      textDecoration: 'none',
                    }}
                  >
                    CRM ↗
                  </Link>
                )}
                {draftWs.lastBuyerActiveAt && (
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      color: '#475569',
                      background: '#f1f5f9',
                      padding: '2px 8px',
                      borderRadius: '999px',
                    }}
                    title={`Last signed in by ${draftWs.lastBuyerActiveEmail || 'buyer'}`}
                  >
                    Last active: {new Date(draftWs.lastBuyerActiveAt).toLocaleDateString()}
                  </span>
                )}
                {saveMsg && (
                  <span style={{ color: '#15803d', fontWeight: 600, fontSize: '0.8rem' }}>
                    ✓ {saveMsg}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <a
                  href={`/homesearch/?id=${encodeURIComponent(draftWs.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '0.48rem 0.85rem',
                    borderRadius: '8px',
                    border: '1px solid #0468E9',
                    background: '#eff6ff',
                    color: '#0468E9',
                    fontWeight: 700,
                    textDecoration: 'none',
                    fontSize: '0.8rem',
                  }}
                  title="Open this buyer's live HomeSearch pages to walk through with them"
                >
                  <Eye size={14} /> Open Buyer View <ExternalLink size={12} />
                </a>
                <button
                  type="button"
                  onClick={() => setShowIntroModal(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '0.48rem 0.85rem',
                    borderRadius: '8px',
                    border: '1px solid #16a34a',
                    background: '#f0fdf4',
                    color: '#15803d',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                  }}
                  title="Generate a personalized intro email with login steps, shortlisted properties & commute prompt"
                >
                  <Mail size={14} /> Buyer Intro Email
                </button>
                <button
                  type="button"
                  onClick={handleCopyPortalLink}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '0.48rem 0.8rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#fff',
                    color: '#0f172a',
                    fontWeight: 600,
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                  }}
                >
                  {copiedLink ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
                  {copiedLink ? 'Copied Link!' : 'Copy Link'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveWorkspace}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '0.5rem 1.05rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#0468E9',
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  <Save size={15} /> {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          )}

          {/* 5 Focused Sub-Navigation Tabs (Option 3) */}
          <div style={{ display: 'flex', gap: '0.45rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
            {[
              { id: 'access', label: '1. Buyer & Access' },
              { id: 'financials', label: '2. Financials' },
              { id: 'programs', label: '3. Programs (A & B)' },
              { id: 'properties', label: `4. Properties (${properties.length})` },
              { id: 'requests', label: `5. Pre-Approval Requests (${pendingRequests.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as any)}
                style={{
                  padding: '0.56rem 0.92rem',
                  borderRadius: '10px',
                  border: activeTab === t.id ? 'none' : '1px solid #cbd5e1',
                  background: activeTab === t.id ? '#060A2D' : '#fff',
                  color: activeTab === t.id ? '#fff' : '#334155',
                  fontWeight: 600,
                  fontSize: '0.83rem',
                  cursor: 'pointer',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* TAB 1: BUYER & ACCESS (CRM Link, Emails, Agent, Closing Date, Commutes) */}
          {activeTab === 'access' && draftWs && draftFin && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              {/* Household & Access Card */}
              <div style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem' }}>
                  <h3 style={{ fontSize: '1.05rem', margin: 0 }}>
                    Household &amp; Portal Access
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                    {draftWs.crmContactId ? (
                      <>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            color: '#15803d',
                            background: '#dcfce7',
                            padding: '3px 10px',
                            borderRadius: '999px',
                          }}
                        >
                          <CheckCircle2 size={13} /> Linked to Insider CRM
                        </span>
                        <Link
                          href={`/admin/contacts/?contactId=${encodeURIComponent(draftWs.crmContactId)}`}
                          style={{ fontSize: '0.76rem', fontWeight: 600, color: '#0468E9' }}
                        >
                          Open Contact ↗
                        </Link>
                      </>
                    ) : (
                      <span style={{ fontSize: '0.74rem', color: '#475569', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Users size={13} color="#0468E9" /> {crmEntries.length.toLocaleString()} CRM contacts searchable
                      </span>
                    )}
                  </div>
                </div>

                {/* CRM Buyer Picker — Only shown when workspace is not yet linked to Insider CRM */}
                {crmEntries.length > 0 && !draftWs.crmContactId && (
                  <div
                    style={{
                      marginBottom: '0.95rem',
                      padding: '0.75rem',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px',
                      position: 'relative',
                    }}
                  >
                    <label style={labelStyle}>
                      <Search size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                      Pull Buyer from Insider CRM ({crmEntries.length.toLocaleString()} contacts)
                    </label>
                    <input
                      style={inputStyle}
                      value={crmBuyerSearch}
                      onChange={(e) => setCrmBuyerSearch(e.target.value)}
                      placeholder="Search client name or email..."
                    />
                    {filteredCrmBuyers.length > 0 && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '100%',
                          left: 0,
                          right: 0,
                          zIndex: 25,
                          background: '#fff',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px',
                          boxShadow: '0 10px 25px rgba(6,10,45,0.12)',
                          marginTop: '3px',
                          overflow: 'hidden',
                        }}
                      >
                        {filteredCrmBuyers.map((entry) => (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => handleLinkCrmBuyer(entry)}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '0.55rem 0.7rem',
                              background: '#fff',
                              border: 'none',
                              borderBottom: '1px solid #f1f5f9',
                              cursor: 'pointer',
                            }}
                          >
                            <div style={{ fontWeight: 600, fontSize: '0.84rem', color: '#0f172a' }}>{entry.displayName}</div>
                            <div style={{ fontSize: '0.73rem', color: '#64748b' }}>
                              {(entry.emails || []).join(', ') || 'No email on file'}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
                  <div>
                    <label style={labelStyle}>Buyer / Household Name *</label>
                    <input
                      style={inputStyle}
                      value={draftWs.displayName}
                      onChange={(e) => setDraftWs({ ...draftWs, displayName: e.target.value })}
                      placeholder="e.g., John & Jane Smith"
                    />
                    {!draftWs.crmContactId && (
                      <div style={{ marginTop: '4px', fontSize: '0.74rem' }}>
                        <button
                          type="button"
                          disabled={savingToCrm === 'buyer'}
                          onClick={() => handleCreateCrmRecord('buyer')}
                          style={{ background: 'none', border: 'none', padding: 0, color: '#0468E9', fontWeight: 600, cursor: 'pointer', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                        >
                          <UserPlus size={12} /> {savingToCrm === 'buyer' ? 'Saving...' : 'Save new buyer to Insider CRM'}
                        </button>
                      </div>
                    )}
                  </div>
                  <div>
                    <label style={labelStyle}>Buyer Email(s) (comma separated) *</label>
                    <input
                      style={inputStyle}
                      value={buyerEmailsText}
                      onChange={(e) => setBuyerEmailsText(e.target.value)}
                      placeholder="john@email.com, jane@email.com"
                    />
                  </div>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <label style={{ ...labelStyle, marginBottom: 0 }}>Buyer&apos;s Agent Name (Optional)</label>
                      {crmEntries.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowCrmAgentPicker((v) => !v)}
                          style={{ background: 'none', border: 'none', padding: 0, fontSize: '0.72rem', fontWeight: 600, color: '#0468E9', cursor: 'pointer' }}
                        >
                          {showCrmAgentPicker ? 'Close CRM Search' : '🔍 Pull Agent from CRM'}
                        </button>
                      )}
                    </div>
                    <input
                      style={inputStyle}
                      value={draftWs.agentName || ''}
                      onChange={(e) => setDraftWs({ ...draftWs, agentName: e.target.value })}
                      placeholder="e.g., Sarah Agent"
                    />
                    <div style={{ marginTop: '4px', fontSize: '0.74rem' }}>
                      {draftWs.crmAgentContactId ? (
                        <Link
                          href={`/admin/contacts/?contactId=${encodeURIComponent(draftWs.crmAgentContactId)}`}
                          style={{ color: '#0468E9', fontWeight: 600 }}
                        >
                          Agent linked in Insider CRM ↗
                        </Link>
                      ) : (draftWs.agentName || draftWs.agentEmail) ? (
                        <button
                          type="button"
                          disabled={savingToCrm === 'agent'}
                          onClick={() => handleCreateCrmRecord('agent')}
                          style={{ background: 'none', border: 'none', padding: 0, color: '#0468E9', fontWeight: 600, cursor: 'pointer', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                        >
                          <UserPlus size={12} /> {savingToCrm === 'agent' ? 'Saving...' : 'Save agent to Insider CRM'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <div>
                    <label style={labelStyle}>Buyer&apos;s Agent Email (Optional)</label>
                    <input
                      style={inputStyle}
                      value={draftWs.agentEmail || ''}
                      onChange={(e) => setDraftWs({ ...draftWs, agentEmail: e.target.value })}
                      placeholder="agent@brokerage.com"
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>Estimated Closing Date (Pro-Rations)</label>
                    <input
                      type="date"
                      style={inputStyle}
                      value={draftWs.estimatedClosingDate || getDefaultEstimatedClosingDate(30)}
                      onChange={(e) => setDraftWs({ ...draftWs, estimatedClosingDate: e.target.value })}
                    />
                  </div>
                </div>

                {/* Expandable CRM Agent Picker (only shown when requested) */}
                {showCrmAgentPicker && crmEntries.length > 0 && (
                  <div
                    style={{
                      marginTop: '0.85rem',
                      padding: '0.75rem',
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: '10px',
                      position: 'relative',
                    }}
                  >
                    <label style={labelStyle}>
                      <Search size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                      Search Real Estate Agent in Insider CRM
                    </label>
                    <input
                      style={inputStyle}
                      value={crmAgentSearch}
                      onChange={(e) => setCrmAgentSearch(e.target.value)}
                      placeholder="Search agent name, brokerage, or email..."
                      autoFocus
                    />
                    {filteredCrmAgents.length > 0 && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '100%',
                          left: 0,
                          right: 0,
                          zIndex: 25,
                          background: '#fff',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px',
                          boxShadow: '0 10px 25px rgba(6,10,45,0.12)',
                          marginTop: '3px',
                          overflow: 'hidden',
                        }}
                      >
                        {filteredCrmAgents.map((entry) => (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => handleLinkCrmAgent(entry)}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '0.55rem 0.7rem',
                              background: '#fff',
                              border: 'none',
                              borderBottom: '1px solid #f1f5f9',
                              cursor: 'pointer',
                            }}
                          >
                            <div style={{ fontWeight: 600, fontSize: '0.84rem', color: '#0f172a' }}>
                              {entry.displayName}{' '}
                              {(entry.roles || []).includes('real_estate_agent') && (
                                <span style={{ fontSize: '0.68rem', color: '#0369a1', fontWeight: 700 }}>• Agent</span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.73rem', color: '#64748b' }}>
                              {[entry.company, entry.emails?.[0]].filter(Boolean).join(' · ') || 'No email on file'}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Commute Destinations Quick Editor */}
              <div style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', margin: 0 }}>Household Commute Destinations</h3>
                    <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                      Buyers can also manage these inside /homesearch/.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next: CommuteDestination = {
                        id: `dest_${Date.now().toString(36)}`,
                        label: `Workplace ${(draftWs.commuteDestinations?.length || 0) + 1}`,
                        address: '',
                        workdaysPerWeek: 5,
                        daysOfWeek: [...DEFAULT_WORKWEEK_DAYS],
                        morningTimeMode: 'arrive_by',
                        targetArrivalTime: '08:30',
                        typicalDepartureTime: '17:30',
                      };
                      setDraftWs({
                        ...draftWs,
                        commuteDestinations: [...(draftWs.commuteDestinations || []), next],
                      });
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '0.45rem 0.8rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#fff',
                      fontWeight: 600,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                    }}
                  >
                    <Plus size={14} /> Add Destination
                  </button>
                </div>

                {(draftWs.commuteDestinations || []).length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748b' }}>
                    No commute destinations added yet.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                    {(draftWs.commuteDestinations || []).map((dest, idx) => (
                      <div
                        key={dest.id}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1.6fr auto 130px 92px 92px 36px',
                          gap: '0.5rem',
                          alignItems: 'end',
                        }}
                      >
                        <div>
                          <label style={labelStyle}>Label</label>
                          <input
                            style={inputStyle}
                            value={dest.label}
                            onChange={(e) => {
                              const arr = [...draftWs.commuteDestinations];
                              arr[idx] = { ...dest, label: e.target.value };
                              setDraftWs({ ...draftWs, commuteDestinations: arr });
                            }}
                          />
                        </div>
                        <div>
                          <label style={labelStyle}>Address (Assisted)</label>
                          <AddressAutocompleteInput
                            style={inputStyle}
                            value={dest.address}
                            placeholder="Start typing street address..."
                            onChangeText={(text) => {
                              const arr = [...draftWs.commuteDestinations];
                              arr[idx] = { ...dest, address: text };
                              setDraftWs({ ...draftWs, commuteDestinations: arr });
                            }}
                            onSelectAddress={async (addr) => {
                              const arr = [...draftWs.commuteDestinations];
                              arr[idx] = { ...dest, address: addr.fullLabel };
                              const nextWs = { ...draftWs, commuteDestinations: arr };
                              setDraftWs(nextWs);
                              if (draftFin && workspaces.some((w) => w.id === draftWs.id)) {
                                await saveWorkspaceAndFinancials(nextWs, draftFin).catch(() => {});
                                setSaveMsg(`Auto-saved commute address for "${dest.label}"`);
                              }
                            }}
                          />
                        </div>
                        <div>
                          <label style={labelStyle}>Days of Week</label>
                          <WeekdaySelector
                            compact
                            value={resolveDestinationDays(dest)}
                            onChange={(days) => {
                              const arr = [...draftWs.commuteDestinations];
                              arr[idx] = { ...dest, daysOfWeek: days, workdaysPerWeek: days.length };
                              setDraftWs({ ...draftWs, commuteDestinations: arr });
                            }}
                          />
                        </div>
                        <div>
                          <label style={labelStyle}>AM Mode</label>
                          <select
                            style={inputStyle}
                            value={dest.morningTimeMode || 'arrive_by'}
                            onChange={(e) => {
                              const arr = [...draftWs.commuteDestinations];
                              arr[idx] = { ...dest, morningTimeMode: e.target.value as 'arrive_by' | 'leave_at' };
                              setDraftWs({ ...draftWs, commuteDestinations: arr });
                            }}
                          >
                            <option value="arrive_by">Arrive by</option>
                            <option value="leave_at">Leave home at</option>
                          </select>
                        </div>
                        <div>
                          <label style={labelStyle}>
                            {dest.morningTimeMode === 'leave_at' ? 'Leave Home' : 'AM Arrive'}
                          </label>
                          <input
                            type="time"
                            style={inputStyle}
                            value={dest.targetArrivalTime}
                            onChange={(e) => {
                              const arr = [...draftWs.commuteDestinations];
                              arr[idx] = { ...dest, targetArrivalTime: e.target.value };
                              setDraftWs({ ...draftWs, commuteDestinations: arr });
                            }}
                          />
                        </div>
                        <div>
                          <label style={labelStyle}>PM Leave</label>
                          <input
                            type="time"
                            style={inputStyle}
                            value={dest.typicalDepartureTime}
                            onChange={(e) => {
                              const arr = [...draftWs.commuteDestinations];
                              arr[idx] = { ...dest, typicalDepartureTime: e.target.value };
                              setDraftWs({ ...draftWs, commuteDestinations: arr });
                            }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftWs({
                              ...draftWs,
                              commuteDestinations: draftWs.commuteDestinations.filter((d) => d.id !== dest.id),
                            })
                          }
                          style={{
                            height: '38px',
                            borderRadius: '8px',
                            border: '1px solid #fecaca',
                            background: '#fef2f2',
                            color: '#dc2626',
                            cursor: 'pointer',
                          }}
                          title="Remove destination"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: FINANCIALS (CRM Summary by default + 1-click Manual Override for non-CRM exceptions) */}
          {activeTab === 'financials' && draftWs && draftFin && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {draftWs.crmContactId && !manualFinancialsMode ? (
                <div style={{ ...cardStyle, borderLeft: '4px solid #16a34a' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <h3 style={{ fontSize: '1.08rem', margin: 0, color: '#060A2D' }}>
                          Private Qualifying Financials (Synced from Insider CRM)
                        </h3>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', fontWeight: 700, color: '#15803d', background: '#dcfce7', padding: '2px 8px', borderRadius: '999px' }}>
                          <Lock size={11} /> Strictly Hidden From Agents
                        </span>
                      </div>
                      <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                        Insider CRM is the single source of truth for this household. Edit income, assets, or liabilities in CRM and changes sync automatically.
                        {draftFin.lastSyncedFromCrmAt ? ` Last synced ${new Date(draftFin.lastSyncedFromCrmAt).toLocaleString()}.` : ''}
                      </p>
                    </div>

                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <Link
                        href={`/admin/contacts/?contactId=${encodeURIComponent(draftWs.crmContactId)}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '0.45rem 0.85rem',
                          borderRadius: '8px',
                          border: 'none',
                          background: '#060A2D',
                          color: '#fff',
                          fontWeight: 600,
                          fontSize: '0.8rem',
                          textDecoration: 'none',
                        }}
                      >
                        Edit in Insider CRM <ExternalLink size={12} />
                      </Link>
                      <button
                        type="button"
                        onClick={handleSyncFinancialsFromCrm}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '0.45rem 0.8rem',
                          borderRadius: '8px',
                          border: '1px solid #16a34a',
                          background: '#f0fdf4',
                          color: '#15803d',
                          fontWeight: 600,
                          fontSize: '0.8rem',
                          cursor: 'pointer',
                        }}
                      >
                        <RefreshCw size={13} /> Sync Now
                      </button>
                      <button
                        type="button"
                        onClick={() => setManualFinancialsMode(true)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '0.45rem 0.8rem',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          background: '#fff',
                          color: '#334155',
                          fontWeight: 600,
                          fontSize: '0.8rem',
                          cursor: 'pointer',
                        }}
                      >
                        <Pencil size={12} /> Manual Override
                      </button>
                    </div>
                  </div>

                  {/* Household Totals KPI Strip */}
                  {(() => {
                    const agg = aggregateBorrowerFinancials(draftFin.borrowers || []);
                    const reserveRemaining = draftFin.totals?.reserveEligibleRemainingAssets || 0;
                    const debtsPayoff = draftFin.totals?.debtsToBePaidOffAtClosing || 0;
                    return (
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))',
                          gap: '0.75rem',
                          padding: '0.9rem',
                          background: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: '10px',
                          marginBottom: '1rem',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                            Qualifying Monthly Income
                          </div>
                          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#060A2D' }}>
                            ${Math.round(agg.qualifyingMonthlyIncome).toLocaleString()}/mo
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                            Active Monthly Debts
                          </div>
                          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#060A2D' }}>
                            ${Math.round(agg.activeMonthlyDebt).toLocaleString()}/mo
                          </div>
                        </div>
                        <div>
                          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                            Cash Avail for Down Pmt
                          </div>
                          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#15803d' }}>
                            ${Math.round(agg.availableFunds).toLocaleString()}
                          </div>
                        </div>
                        {reserveRemaining > 0 && (
                          <div>
                            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                              Reserve-Eligible Assets
                            </div>
                            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0468E9' }}>
                              ${Math.round(reserveRemaining).toLocaleString()}
                            </div>
                          </div>
                        )}
                        {debtsPayoff > 0 && (
                          <div>
                            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#c2410c', textTransform: 'uppercase' }}>
                              Debts Paid Off at Closing
                            </div>
                            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#c2410c' }}>
                              ${Math.round(debtsPayoff).toLocaleString()}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Compact Read-Only Per-Borrower Summary */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.75rem' }}>
                    {(draftFin.borrowers || []).map((b, idx) => {
                      const bIncome = (b.incomeItems || []).reduce((s, i) => s + (Number(i.monthlyAmount) || 0), 0);
                      const bDebt = (b.liabilities || [])
                        .filter((l) => !l.paidOffToQualify)
                        .reduce((s, l) => s + (Number(l.monthlyPayment) || 0), 0);
                      const bFunds = (b.assetItems || []).reduce((s, a) => s + (Number(a.amount) || 0), 0);
                      return (
                        <div
                          key={b.id}
                          style={{
                            border: '1px solid #e2e8f0',
                            borderRadius: '10px',
                            padding: '0.85rem',
                            background: '#fff',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                            <strong style={{ fontSize: '0.92rem', color: '#060A2D' }}>
                              {[b.firstName, b.lastName].filter(Boolean).join(' ') || `Borrower ${idx + 1}`}
                            </strong>
                            <span style={{ fontSize: '0.68rem', fontWeight: 700, background: idx === 0 ? '#060A2D' : '#0468E9', color: '#fff', padding: '2px 7px', borderRadius: '999px' }}>
                              {idx === 0 ? 'PRIMARY' : `CO-BORROWER ${idx + 1}`}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#64748b', marginBottom: '0.55rem' }}>
                            {[b.email, b.phone].filter(Boolean).join(' · ') || 'No contact info'}
                          </div>
                          <div style={{ display: 'grid', gap: '4px', fontSize: '0.8rem', color: '#334155' }}>
                            <div>
                              <strong>Income:</strong> ${Math.round(bIncome).toLocaleString()}/mo{' '}
                              {(b.incomeItems || []).length > 0 && (
                                <span style={{ color: '#64748b', fontSize: '0.74rem' }}>
                                  ({(b.incomeItems || []).map((i) => `${i.type}: $${Math.round(i.monthlyAmount).toLocaleString()}`).join(', ')})
                                </span>
                              )}
                            </div>
                            <div>
                              <strong>Active Debts:</strong> ${Math.round(bDebt).toLocaleString()}/mo{' '}
                              {(b.liabilities || []).length > 0 && (
                                <span style={{ color: '#64748b', fontSize: '0.74rem' }}>
                                  ({(b.liabilities || []).map((l) => `${l.description || l.type}: $${Math.round(l.monthlyPayment).toLocaleString()}${l.paidOffToQualify ? ' [Payoff]' : ''}`).join(', ')})
                                </span>
                              )}
                            </div>
                            <div>
                              <strong>Available Funds:</strong> ${Math.round(bFunds).toLocaleString()}{' '}
                              {(b.assetItems || []).length > 0 && (
                                <span style={{ color: '#64748b', fontSize: '0.74rem' }}>
                                  ({(b.assetItems || []).map((a) => `${a.description || a.type}: $${Math.round(a.amount).toLocaleString()}`).join(', ')})
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <>
                  {draftWs.crmContactId && (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '0.65rem 0.9rem',
                        background: '#fffbeb',
                        border: '1px solid #fcd34d',
                        borderRadius: '10px',
                        fontSize: '0.82rem',
                        color: '#92400e',
                        flexWrap: 'wrap',
                        gap: '0.5rem',
                      }}
                    >
                      <span>
                        <strong>Manual Override Mode:</strong> Editing financials locally in HomeSearch (click <strong>Save Changes</strong> above to apply).
                      </span>
                      <button
                        type="button"
                        onClick={() => setManualFinancialsMode(false)}
                        style={{
                          padding: '0.35rem 0.75rem',
                          borderRadius: '7px',
                          border: '1px solid #d97706',
                          background: '#fff',
                          color: '#92400e',
                          fontWeight: 700,
                          fontSize: '0.76rem',
                          cursor: 'pointer',
                        }}
                      >
                        Return to CRM Summary View
                      </button>
                    </div>
                  )}
                  <BorrowerFinancialsEditor
                    borrowers={draftFin.borrowers || []}
                    crmEntries={crmEntries}
                    suggestedFamily={suggestedFamily}
                    onChangeBorrowers={(nextBorrowers) => {
                      const agg = aggregateBorrowerFinancials(nextBorrowers);
                      setDraftFin({
                        ...draftFin,
                        borrowers: nextBorrowers,
                        useDirectTotals: false,
                        totals: agg,
                      });
                      const formatted = formatHouseholdDisplayName(nextBorrowers);
                      const brwEmails = Array.from(
                        new Set(nextBorrowers.map((b) => normalizeEmail(b.email || '')).filter(Boolean))
                      );
                      if (formatted) {
                        setDraftWs((prev) =>
                          prev
                            ? {
                                ...prev,
                                displayName: formatted,
                                buyerEmails: brwEmails.length > 0 ? brwEmails : prev.buyerEmails,
                              }
                            : prev
                        );
                      }
                      if (brwEmails.length > 0) {
                        setBuyerEmailsText(brwEmails.join(', '));
                      }
                    }}
                  />
                </>
              )}
            </div>
          )}

          {/* TAB 3: LOAN PROGRAMS (A & B) */}
          {activeTab === 'programs' && draftWs && draftFin && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Compact 1-Line Buyer Financial Context Strip */}
              {(() => {
                const agg = aggregateBorrowerFinancials(draftFin.borrowers || []);
                return (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                      padding: '0.7rem 1rem',
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderLeft: '4px solid #16a34a',
                      borderRadius: '10px',
                      fontSize: '0.82rem',
                      color: '#334155',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
                      <span>
                        Income: <strong style={{ color: '#060A2D' }}>${Math.round(agg.qualifyingMonthlyIncome).toLocaleString()}/mo</strong>
                      </span>
                      <span>
                        Debts: <strong style={{ color: '#060A2D' }}>${Math.round(agg.activeMonthlyDebt).toLocaleString()}/mo</strong>
                      </span>
                      <span>
                        Avail Funds: <strong style={{ color: '#15803d' }}>${Math.round(agg.availableFunds).toLocaleString()}</strong>
                      </span>
                      <span>
                        Est. Close: <strong style={{ color: '#060A2D' }}>{draftWs.estimatedClosingDate || 'TBD'}</strong>
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Side-by-Side Loan Programs A & B */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
                {renderProgramEditor('Loan Program A (Primary Option)', 'programA', 'programAGuardrails')}
                {renderProgramEditor('Loan Program B (Side-by-Side Comparison)', 'programB', 'programBGuardrails')}
              </div>
            </div>
          )}

          {/* TAB 4: SHORTLISTED PROPERTIES */}
          {activeTab === 'properties' && draftWs && draftFin && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem' }}>
                    {draftWs.displayName || 'Buyer'} — Shortlisted Properties
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: '0.84rem', color: '#64748b' }}>
                    Verify tax/Mello-Roos/HOA, review Program A vs. B DTI &amp; Reserves, or issue a Pre-Approval Letter directly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddProperty}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '0.55rem 1rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#060A2D',
                    color: '#fff',
                    fontWeight: 600,
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                  }}
                >
                  <Plus size={16} /> Add Property
                </button>
              </div>

              {showAddProp && (
                <form onSubmit={handleSaveProperty} style={{ ...cardStyle, border: '2px solid #0468E9' }}>
                  <h4 style={{ margin: '0 0 0.85rem', fontSize: '1rem' }}>
                    {editingProp ? 'Verify / Edit Property' : 'Add Property to Interest List'}
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.7rem' }}>
                    <div
                      style={{
                        gridColumn: '1 / -1',
                        background: '#f0f7ff',
                        border: '1px solid #bfdbfe',
                        borderRadius: '10px',
                        padding: '0.65rem 0.75rem',
                      }}
                    >
                      <label
                        style={{
                          ...labelStyle,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px',
                          color: '#0c4a6e',
                        }}
                      >
                        <Link2 size={14} color="#0468E9" />
                        Paste Zillow / Redfin / Realtor / Paragon Link
                        <span style={{ fontWeight: 500, color: '#0369a1' }}>(auto-fills address)</span>
                      </label>
                      <input
                        style={{ ...inputStyle, background: '#ffffff', borderColor: '#93c5fd' }}
                        value={propForm.listingUrl}
                        onChange={(e) => handleAdminListingUrlInput(e.target.value)}
                        placeholder="Paste listing URL here (e.g. https://www.zillow.com/homedetails/...)"
                      />
                      {adminLinkParseStatus && (
                        <div
                          style={{
                            fontSize: '0.74rem',
                            fontWeight: 600,
                            marginTop: '4px',
                            color: adminLinkParseStatus.tone === 'success' ? '#15803d' : '#0369a1',
                          }}
                        >
                          {adminLinkParseStatus.tone === 'success' ? '✓ ' : 'ℹ '}
                          {adminLinkParseStatus.text}
                        </div>
                      )}
                    </div>
                    <div style={{ gridColumn: 'span 2' }}>
                      <label style={labelStyle}>
                        Street Address * <span style={{ color: '#0468E9', fontWeight: 500 }}>(Assisted — auto-saves on pick)</span>
                      </label>
                      <AddressAutocompleteInput
                        style={inputStyle}
                        required
                        value={propForm.address}
                        onChangeText={(text) => setPropForm({ ...propForm, address: text })}
                        onSelectAddress={handleSelectAssistedAdminAddress}
                        placeholder="Start typing street address..."
                      />
                      {propAutoSaveMsg && (
                        <div style={{ fontSize: '0.74rem', color: '#15803d', fontWeight: 600, marginTop: '3px' }}>
                          ✓ {propAutoSaveMsg}
                        </div>
                      )}
                    </div>
                    <div>
                      <label style={labelStyle}>City</label>
                      <input
                        style={inputStyle}
                        value={propForm.city}
                        onChange={(e) => setPropForm({ ...propForm, city: e.target.value })}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>State</label>
                      <input
                        style={inputStyle}
                        value={propForm.state}
                        onChange={(e) => setPropForm({ ...propForm, state: e.target.value.toUpperCase() })}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>ZIP (Auto-fills CA Tax)</label>
                      <input
                        style={inputStyle}
                        value={propForm.zip}
                        onChange={(e) => {
                          const z = e.target.value;
                          const tax = suggestPropertyTaxRate(z, propForm.state);
                          setPropForm({ ...propForm, zip: z, propertyTaxRate: tax.rate });
                        }}
                      />
                    </div>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                        <label style={{ ...labelStyle, marginBottom: 0 }}>Parcel Number (APN)</label>
                        {(() => {
                          const taxLink = getCountyTaxLookupUrl(propForm.parcelNumber, propForm.state, propForm.zip);
                          return taxLink ? (
                            <a
                              href={taxLink.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0468E9', textDecoration: 'underline' }}
                            >
                              {taxLink.label} ↗
                            </a>
                          ) : null;
                        })()}
                      </div>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <input
                          style={inputStyle}
                          placeholder={lookingUpParcel ? 'Looking up...' : 'Auto-fills (e.g. 122-386-14-00)'}
                          value={propForm.parcelNumber}
                          onChange={(e) => setPropForm({ ...propForm, parcelNumber: e.target.value })}
                        />
                        <button
                          type="button"
                          disabled={lookingUpParcel || !propForm.address.trim()}
                          onClick={handleAdminParcelLookup}
                          style={{
                            padding: '0 0.65rem',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            background: '#fff',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            color: '#0468E9',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                          title="Look up Parcel Number from free County GIS"
                        >
                          {lookingUpParcel ? '...' : 'Lookup'}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label style={labelStyle}>List Price ($) *</label>
                      <NumericFormat
                        required
                        thousandSeparator=","
                        decimalScale={0}
                        allowNegative={false}
                        isAllowed={({ floatValue }) => floatValue === undefined || floatValue <= 99999999}
                        style={inputStyle}
                        placeholder="MLS asking price"
                        value={propForm.purchasePrice}
                        onValueChange={(vals) =>
                          setPropForm({ ...propForm, purchasePrice: vals.floatValue ?? '' })
                        }
                      />
                    </div>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <label style={labelStyle}>Offer Price ($ opt.)</label>
                        {Number(propForm.offerPrice) > 0 && (
                          <button
                            type="button"
                            onClick={() => setPropForm({ ...propForm, offerPrice: '' })}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              color: '#0468E9',
                              cursor: 'pointer',
                              textDecoration: 'underline',
                              marginBottom: '4px',
                            }}
                          >
                            Reset to List
                          </button>
                        )}
                      </div>
                      <NumericFormat
                        thousandSeparator=","
                        decimalScale={0}
                        allowNegative={false}
                        isAllowed={({ floatValue }) => floatValue === undefined || floatValue <= 99999999}
                        style={{
                          ...inputStyle,
                          borderColor: Number(propForm.offerPrice) > 0 ? '#15803d' : '#cbd5e1',
                        }}
                        placeholder="Defaults to List Price"
                        value={propForm.offerPrice}
                        onValueChange={(vals) =>
                          setPropForm({ ...propForm, offerPrice: vals.floatValue ?? '' })
                        }
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Tax Rate (%)</label>
                      <input
                        type="number"
                        step="0.001"
                        style={inputStyle}
                        value={propForm.propertyTaxRate}
                        onChange={(e) =>
                          setPropForm({
                            ...propForm,
                            propertyTaxRate: e.target.value === '' ? '' : Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Mello-Roos / CFD ($/mo)</label>
                      <input
                        type="number"
                        style={inputStyle}
                        value={propForm.melloRoosMonthly}
                        onChange={(e) =>
                          setPropForm({
                            ...propForm,
                            melloRoosMonthly: e.target.value === '' ? '' : Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>HOA Dues ($/mo)</label>
                      <input
                        type="number"
                        style={inputStyle}
                        value={propForm.hoaDues}
                        onChange={(e) =>
                          setPropForm({
                            ...propForm,
                            hoaDues: e.target.value === '' ? '' : Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: '6px' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 600, color: '#0f172a', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={propForm.isAttachedCondo}
                          onChange={(e) => setPropForm({ ...propForm, isAttachedCondo: e.target.checked })}
                        />
                        Attached Condo (+$450 HOA cert)
                      </label>
                    </div>
                    <div>
                      <label style={labelStyle}>Annual Insurance ($ opt.)</label>
                      <input
                        type="number"
                        style={inputStyle}
                        value={propForm.annualInsurance || ''}
                        placeholder="Auto 0.35% (higher in Fire Zone)"
                        onChange={(e) => setPropForm({ ...propForm, annualInsurance: Number(e.target.value) || 0 })}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Annual Flood Ins. ($ opt.)</label>
                      <input
                        type="number"
                        style={inputStyle}
                        value={propForm.annualFloodInsurance || ''}
                        placeholder="Auto $1,800 if FEMA A/AE/V"
                        onChange={(e) => setPropForm({ ...propForm, annualFloodInsurance: Number(e.target.value) || 0 })}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, fontSize: '0.85rem', color: '#15803d' }}>
                      <input
                        type="checkbox"
                        checked={propForm.verifiedByLo}
                        onChange={(e) => setPropForm({ ...propForm, verifiedByLo: e.target.checked })}
                      />
                      Mark numbers as Verified by Loan Officer
                    </label>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => setShowAddProp(false)}
                        style={{ padding: '0.55rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        style={{ padding: '0.55rem 1.2rem', borderRadius: '8px', border: 'none', background: '#0468E9', color: '#fff', fontWeight: 600, cursor: 'pointer' }}
                      >
                        Save Property
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {properties.length === 0 ? (
                <div style={{ ...cardStyle, textAlign: 'center', padding: '2.5rem' }}>
                  <Home size={32} color="#94a3b8" style={{ marginBottom: '0.5rem' }} />
                  <p style={{ margin: 0, color: '#475569' }}>
                    No properties on this buyer&apos;s interest list yet. Buyers, Agents, or you can add properties anytime.
                  </p>
                </div>
              ) : (
                properties.map((p) => {
                  const qualA = evaluatePropertyQualification('A', p, draftWs.programA, draftFin.programAGuardrails, draftFin);
                  const qualB = evaluatePropertyQualification('B', p, draftWs.programB, draftFin.programBGuardrails, draftFin);

                  const badgeColor = (lvl: string) =>
                    lvl === 'fits'
                      ? { bg: '#dcfce7', text: '#15803d', Icon: CheckCircle2 }
                      : lvl === 'review'
                      ? { bg: '#fef3c7', text: '#b45309', Icon: AlertTriangle }
                      : { bg: '#fee2e2', text: '#b91c1c', Icon: XCircle };

                  const bA = badgeColor(qualA.overallLevel);
                  const bB = badgeColor(qualB.overallLevel);

                  return (
                    <div key={p.id} style={cardStyle}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '1.05rem', color: '#060A2D' }}>{p.address}</strong>
                            {p.offerPrice && p.offerPrice > 0 ? (
                              <>
                                <span style={{ fontWeight: 800, color: '#15803d' }}>
                                  Offer ${Math.round(p.offerPrice).toLocaleString()}
                                </span>
                                <span style={{ fontSize: '0.84rem', color: '#94a3b8', textDecoration: 'line-through' }}>
                                  List ${Math.round(p.purchasePrice).toLocaleString()}
                                </span>
                              </>
                            ) : (
                              <span style={{ fontWeight: 700, color: '#0468E9' }}>
                                ${Math.round(p.purchasePrice).toLocaleString()}
                              </span>
                            )}
                            {p.verifiedByLo && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', fontWeight: 700, color: '#15803d', background: '#dcfce7', padding: '2px 8px', borderRadius: '999px' }}>
                                <ShieldCheck size={12} /> LO Verified
                              </span>
                            )}
                            <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#475569', background: '#f1f5f9', padding: '2px 8px', borderRadius: '999px' }}>
                              Added by {p.addedByRole.toUpperCase()}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '3px' }}>
                            {[p.city, p.state, p.zip].filter(Boolean).join(', ')}
                            {p.parcelNumber && (
                              <>
                                {' · '}
                                <strong style={{ color: '#334155' }}>APN {p.parcelNumber}</strong>
                                {(() => {
                                  const taxLink = getCountyTaxLookupUrl(p.parcelNumber, p.state, p.zip);
                                  return taxLink ? (
                                    <>
                                      {' '}
                                      <a
                                        href={taxLink.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ color: '#0468E9', fontWeight: 600, textDecoration: 'underline' }}
                                      >
                                        ({taxLink.label} ↗)
                                      </a>
                                    </>
                                  ) : null;
                                })()}
                              </>
                            )}
                            {' · '}Tax {fmtPct3(p.propertyTaxRate)}
                            {p.melloRoosMonthly > 0 ? ` + $${p.melloRoosMonthly}/mo Mello-Roos` : ''} · HOA ${p.hoaDues}/mo
                            {p.commuteSummary ? ` · Monthly Commute: ${p.commuteSummary.totalMonthlyHours} hrs/mo` : ''}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                          {p.listingUrl && (
                            <a
                              href={p.listingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '0.4rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}
                            >
                              <ExternalLink size={13} /> Listing
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRefreshCommute(p)}
                            disabled={computingCommuteId === p.id}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '0.4rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                          >
                            <MapPin size={13} /> {computingCommuteId === p.id ? 'Routing...' : 'Commutes'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditProperty(p)}
                            style={{ padding: '0.4rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                          >
                            Verify / Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setPdfModal({ property: p, programKey: 'A' })}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '0.4rem 0.85rem', borderRadius: '8px', border: 'none', background: '#0468E9', color: '#fff', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                          >
                            <FileText size={13} /> Pre-Approval PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Remove ${p.address}?`)) deleteProperty(draftWs.id, p.id);
                            }}
                            style={{ padding: '0.4rem 0.55rem', borderRadius: '8px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', cursor: 'pointer' }}
                            title="Delete property"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {/* Program A vs Program B Summary Grid */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem' }}>
                        {[
                          { label: `Program A: ${draftWs.programA.label}`, q: qualA, b: bA },
                          { label: `Program B: ${draftWs.programB.label}`, q: qualB, b: bB },
                        ].map(({ label, q, b }) => (
                          <div
                            key={label}
                            style={{
                              background: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              borderRadius: '10px',
                              padding: '0.75rem 0.9rem',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                              <strong style={{ fontSize: '0.84rem', color: '#0f172a' }}>{label}</strong>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', fontWeight: 700, background: b.bg, color: b.text, padding: '2px 8px', borderRadius: '999px' }}>
                                <b.Icon size={12} /> {q.overallLevel.toUpperCase()}
                              </span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.4rem', fontSize: '0.8rem' }}>
                              <div>
                                <div style={{ color: '#64748b', fontSize: '0.7rem' }}>PITIA</div>
                                <strong>${Math.round(q.pitia.totalMonthlyPITIA).toLocaleString()}/mo</strong>
                              </div>
                              <div>
                                <div style={{ color: '#64748b', fontSize: '0.7rem' }}>Cash to Close</div>
                                <strong>${Math.round(q.cashToClose.totalCashToClose).toLocaleString()}</strong>
                              </div>
                              <div>
                                <div style={{ color: '#64748b', fontSize: '0.7rem' }}>Back-End DTI</div>
                                <strong>{fmtPct3(q.backEndDti)}</strong>
                              </div>
                            </div>
                            <div style={{ fontSize: '0.75rem', color: b.text, marginTop: '0.45rem' }}>
                              {q.summaryReasons.join(' · ')}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 3: OPTION A PRE-APPROVAL REQUESTS QUEUE */}
          {activeTab === 'requests' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem' }}>Pre-Approval Letter Requests (Option A — LO Controlled)</h3>
              {requests.length === 0 ? (
                <div style={{ ...cardStyle, textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                  No Pre-Approval Letter requests submitted yet.
                </div>
              ) : (
                requests.map((req) => (
                  <div
                    key={req.id}
                    style={{
                      ...cardStyle,
                      borderLeft: `4px solid ${
                        req.status === 'pending' ? '#ea580c' : req.status === 'issued' ? '#16a34a' : '#94a3b8'
                      }`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong>{req.workspaceName}</strong>
                        <span style={{ color: '#0468E9', fontWeight: 700 }}>
                          {req.propertyAddress} (${Math.round(req.purchasePrice).toLocaleString()})
                        </span>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: req.status === 'pending' ? '#ffedd5' : req.status === 'issued' ? '#dcfce7' : '#f1f5f9',
                            color: req.status === 'pending' ? '#c2410c' : req.status === 'issued' ? '#15803d' : '#475569',
                          }}
                        >
                          {req.status.toUpperCase()}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '3px' }}>
                        Program {req.programKey}: {req.programLabel} · Requested by {req.requestedByName} ({req.requestedByRole}) on{' '}
                        {new Date(req.createdAt).toLocaleDateString()}
                      </div>
                      {req.note && (
                        <div style={{ fontSize: '0.82rem', color: '#0f172a', marginTop: '4px', fontStyle: 'italic' }}>
                          &ldquo;{req.note}&rdquo;
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => handleOpenRequestInPdfModal(req)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '0.5rem 0.9rem',
                          borderRadius: '8px',
                          border: 'none',
                          background: '#0468E9',
                          color: '#fff',
                          fontWeight: 600,
                          fontSize: '0.82rem',
                          cursor: 'pointer',
                        }}
                      >
                        <FileText size={14} /> Review &amp; Issue PDF
                      </button>
                      {req.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => updatePreApprovalRequestStatus(req.id, 'declined')}
                          style={{
                            padding: '0.5rem 0.8rem',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            background: '#fff',
                            color: '#64748b',
                            fontWeight: 600,
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                          }}
                        >
                          Decline
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Buyer Intro & Portal Invite Modal */}
      {showIntroModal && draftWs && (
        <BuyerIntroEmailModal
          workspace={draftWs}
          financials={draftFin}
          properties={properties}
          liveBuyerEmails={buyerEmailsText
            .split(/[,;\n]+/)
            .map(normalizeEmail)
            .filter(Boolean)}
          senderName={profile?.name}
          senderEmail={profile?.email}
          onClose={() => setShowIntroModal(false)}
          onLogToCrm={
            draftWs.crmContactId
              ? async (text) => {
                  await appendRateNoteToCrmContact(
                    draftWs.crmContactId!,
                    text,
                    profile?.email || 'rjain@insidermtg.com',
                    profile?.name || 'Rakesh Jain'
                  );
                }
              : undefined
          }
        />
      )}

      {/* Team Insider Pre-Approval PDF Modal */}
      {pdfModal && draftWs && draftFin && (
        <PreApprovalLetterModal
          workspace={draftWs}
          financials={draftFin}
          property={pdfModal.property}
          initialProgramKey={pdfModal.programKey}
          onClose={() => setPdfModal(null)}
          onIssued={async () => {
            if (pdfModal.requestId) {
              await updatePreApprovalRequestStatus(pdfModal.requestId, 'issued');
            }
          }}
          onBankStatementsChanged={async (nextStatements: BankStatementAttachment[]) => {
            const nextFin = { ...draftFin, bankStatements: nextStatements };
            setDraftFin(nextFin);
            await saveWorkspaceAndFinancials(draftWs, nextFin);
          }}
        />
      )}
    </div>
  );
}
