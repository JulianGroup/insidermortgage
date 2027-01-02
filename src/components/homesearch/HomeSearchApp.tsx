'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { NumericFormat } from 'react-number-format';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Home,
  Columns2,
  MapPin,
  SlidersHorizontal,
  Plus,
  LogOut,
  ShieldCheck,
  Lock,
  ExternalLink,
  MessageSquare,
  FileText,
  Trash2,
  X,
  RefreshCw,
  Eye,
  Pencil,
  Link2,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { ADMIN_EMAIL_WHITELIST } from '../../data/taxonomy';
import { getCountyTaxLookupUrl, lookupParcelNumber } from '../../lib/parcelLookup';
import { parseListingUrl } from '../../lib/listingUrlParser';
import type {
  BuyerFinancials,
  BuyerWorkspace,
  CommuteDestination,
  NoteTag,
  PreApprovalRequest,
  PropertyNote,
  WeekdayKey,
  WorkspaceProperty,
} from '../../../lib/homebuyer-types';
import {
  buildPropertyCommuteSummary,
  DEFAULT_WORKWEEK_DAYS,
  evaluatePropertyQualification,
  fmtPct3,
  formatDaysOfWeekShort,
  formatDownPaymentLabel,
  getDefaultEstimatedClosingDate,
  getEffectiveFinancialTotals,
  resolveDestinationDays,
  suggestPropertyTaxRate,
} from '../../../lib/homebuyer-engine';
import {
  appendPropertyNote,
  computePropertyCommutesViaCloud,
  createPreApprovalRequest,
  deleteProperty,
  fetchWorkspaceVisualsViaCloud,
  listAllWorkspaces,
  listWorkspacesForUser,
  recordBuyerPortalActivityViaCloud,
  saveManualPropertyCommutes,
  saveProperty,
  subscribeFinancials,
  subscribeProperties,
  subscribeWorkspace,
  subscribeWorkspacePreApprovalRequests,
  updateWorkspaceCommuteDestinations,
} from '../../lib/homebuyerService';
import { DEMO_FINANCIALS, DEMO_PROPERTIES, DEMO_REQUESTS, DEMO_WORKSPACE } from './demoData';
import PropertyComparisonTable from './PropertyComparisonTable';
import AddressAutocompleteInput, { type ParsedAddressSelection } from './AddressAutocompleteInput';
import WorkspaceMapCard from './WorkspaceMapCard';
import WeekdaySelector from './WeekdaySelector';
import './HomeSearch.css';

const fmt = (n: number) => `$${Math.round(n || 0).toLocaleString('en-US')}`;

export default function HomeSearchApp() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'reset'>('login');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authInfo, setAuthInfo] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Interactive demo mode (lets Rakesh/David/visitors preview Buyer vs Agent view immediately)
  const [demoRole, setDemoRole] = useState<'buyer' | 'agent' | null>(null);

  // Workspace state
  const [availableWorkspaces, setAvailableWorkspaces] = useState<
    Array<BuyerWorkspace & { userRole: 'buyer' | 'agent' }>
  >([]);
  const [activeWsId, setActiveWsId] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<BuyerWorkspace | null>(null);
  const [financials, setFinancials] = useState<BuyerFinancials | null>(null);
  const [role, setRole] = useState<'buyer' | 'agent'>('buyer');
  const [properties, setProperties] = useState<WorkspaceProperty[]>([]);
  const [requests, setRequests] = useState<PreApprovalRequest[]>([]);
  const [wsLoading, setWsLoading] = useState(false);

  // Navigation tab
  const [tab, setTab] = useState<'homes' | 'compare' | 'commutes' | 'programs'>('homes');
  const [estimatedClosingDate, setEstimatedClosingDate] = useState<string>(() =>
    getDefaultEstimatedClosingDate(30)
  );

  // Add / Edit Property Modal
  const [showAddProp, setShowAddProp] = useState(false);
  const [editingProp, setEditingProp] = useState<WorkspaceProperty | null>(null);
  const [autoSaveMsg, setAutoSaveMsg] = useState('');
  const [linkParseStatus, setLinkParseStatus] = useState<{ tone: 'success' | 'info'; text: string } | null>(null);
  const [lookingUpParcel, setLookingUpParcel] = useState(false);
  const [commuteAutoSaveMsg, setCommuteAutoSaveMsg] = useState('');
  const [propDraft, setPropDraft] = useState({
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
    sellerCreditOverride: '' as string | number,
    beds: '' as string | number,
    baths: '' as string | number,
    sqft: '' as string | number,
    initialNote: '',
    initialTag: 'note' as NoteTag,
  });

  // Notes drawer per property
  const [expandedNotesId, setExpandedNotesId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [noteTag, setNoteTag] = useState<NoteTag>('note');

  // Pre-Approval Request Modal (Option A — LO Controlled)
  const [reqModal, setReqModal] = useState<{
    property: WorkspaceProperty;
    programKey: 'A' | 'B';
    offerPrice: number;
    note: string;
  } | null>(null);
  const [reqSubmitting, setReqSubmitting] = useState(false);

  // Commute editing state
  const [destDraft, setDestDraft] = useState({
    label: '',
    address: '',
    daysOfWeek: [...DEFAULT_WORKWEEK_DAYS] as WeekdayKey[],
    morningTimeMode: 'arrive_by' as 'arrive_by' | 'leave_at',
    targetArrivalTime: '08:30',
    typicalDepartureTime: '17:30',
  });
  const [editingDestId, setEditingDestId] = useState<string | null>(null);
  const [editDestDraft, setEditDestDraft] = useState({
    label: '',
    address: '',
    daysOfWeek: [...DEFAULT_WORKWEEK_DAYS] as WeekdayKey[],
    morningTimeMode: 'arrive_by' as 'arrive_by' | 'leave_at',
    targetArrivalTime: '08:30',
    typicalDepartureTime: '17:30',
  });
  const [manualCommutePropId, setManualCommutePropId] = useState<string | null>(null);
  const [manualMinutes, setManualMinutes] = useState<
    Record<string, { am: number; pm: number; miles: number }>
  >({});
  const [routingPropId, setRoutingPropId] = useState<string | null>(null);
  const [loadingVisuals, setLoadingVisuals] = useState(false);
  const [visualsWarning, setVisualsWarning] = useState('');
  const lastVisualsFingerprintRef = useRef<string>('');
  const recordedActivityWsRef = useRef<string>('');

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  const isOwnerEmail = Boolean(
    user?.email && ADMIN_EMAIL_WHITELIST.map((e) => e.toLowerCase()).includes(user.email.toLowerCase())
  );

  // Load workspaces for signed-in user
  useEffect(() => {
    if (demoRole) return;
    if (!user?.email) {
      setAvailableWorkspaces([]);
      setWorkspace(null);
      setFinancials(null);
      setProperties([]);
      return;
    }
    setWsLoading(true);
    const loader = isOwnerEmail
      ? listAllWorkspaces().then((all) =>
          all
            .filter((w) => w.status !== 'archived')
            .map((w) => ({ ...w, userRole: 'buyer' as const }))
        )
      : listWorkspacesForUser(user.email);

    loader
      .then((list) => {
        setAvailableWorkspaces(list);
        if (list.length > 0) {
          const urlParams = new URLSearchParams(window.location.search);
          const requestedId = urlParams.get('id');
          const requestedView = urlParams.get('view');
          const initial = list.find((w) => w.id === requestedId) || list[0];
          setActiveWsId(initial.id);
          if (isOwnerEmail && (requestedView === 'agent' || requestedView === 'buyer')) {
            setRole(requestedView);
          } else {
            setRole(initial.userRole);
          }
        } else {
          setActiveWsId(null);
        }
      })
      .finally(() => setWsLoading(false));
  }, [user, demoRole, isOwnerEmail]);

  // Subscribe to active workspace, properties, requests, and (if Buyer) private financials
  useEffect(() => {
    if (demoRole) return;
    if (!activeWsId) return;

    const unsubWs = subscribeWorkspace(activeWsId, (ws) => {
      setWorkspace(ws);
      if (ws?.estimatedClosingDate) setEstimatedClosingDate(ws.estimatedClosingDate);
    });
    const unsubProps = subscribeProperties(activeWsId, (list) => setProperties(list));
    const unsubReqs = subscribeWorkspacePreApprovalRequests(activeWsId, (list) => setRequests(list));

    let unsubFin = () => {};
    if (role === 'buyer') {
      unsubFin = subscribeFinancials(
        activeWsId,
        (fin) => setFinancials(fin),
        () => setFinancials(null)
      );
    } else {
      // Strictly never subscribe or hold borrower financials in Agent role
      setFinancials(null);
    }

    return () => {
      unsubWs();
      unsubProps();
      unsubReqs();
      unsubFin();
    };
  }, [activeWsId, role, demoRole]);

  // Record real buyer portal visit once per session (for LO "Last active" badge & 7+ day return alert)
  useEffect(() => {
    if (demoRole || isOwnerEmail || role !== 'buyer' || !activeWsId) return;
    if (recordedActivityWsRef.current === activeWsId) return;
    recordedActivityWsRef.current = activeWsId;
    recordBuyerPortalActivityViaCloud(activeWsId);
  }, [demoRole, isOwnerEmail, role, activeWsId]);

  // Auto-fetch cached Street View thumbnails & overview Google Map when homes or commutes change
  const triggerVisualsRefresh = async (forceRefresh = false) => {
    if (demoRole || !workspace?.id) return;
    setLoadingVisuals(true);
    try {
      const res = await fetchWorkspaceVisualsViaCloud(workspace.id, forceRefresh);
      if (res?.warnings && res.warnings.length > 0) {
        setVisualsWarning(res.warnings.join(' '));
      } else {
        setVisualsWarning('');
      }
    } catch (err: any) {
      setVisualsWarning(err?.message || 'Could not refresh Google Map & Street View photos.');
    } finally {
      setLoadingVisuals(false);
    }
  };

  useEffect(() => {
    if (demoRole || !workspace?.id) return;
    if (properties.length === 0 && (workspace.commuteDestinations?.length || 0) === 0) return;

    const needsStreetView = properties.some((p) => {
      const full = [p.address, p.city, p.state, p.zip].filter(Boolean).join(', ').trim();
      if (!full) return false;
      return (
        p.streetViewAddressKey !== full ||
        (!p.streetViewImage && !(p.streetViewStatus === 'unavailable' && p.satelliteAttempted)) ||
        p.hazardProfile?.addressKey !== full
      );
    });

    const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const expectedMapParts = [
      ...properties.slice(0, 9).map((p, i) => `property:${i + 1}:${[p.address, p.city, p.state, p.zip].filter(Boolean).join(', ').trim()}`),
      ...(workspace.commuteDestinations || []).slice(0, 6).map((d, i) => `commute:${alpha[i] || 'W'}:${(d.address || '').trim()}`),
    ].join('|');
    const needsMap = expectedMapParts.length > 0 && (workspace.mapPreview?.hash !== expectedMapParts || !workspace.mapPreview?.imageDataUrl);

    if (!needsStreetView && !needsMap) return;
    const fp = `${workspace.id}::${expectedMapParts}::${needsStreetView ? 'sv' : 'ok'}`;
    if (lastVisualsFingerprintRef.current === fp) return;
    lastVisualsFingerprintRef.current = fp;
    triggerVisualsRefresh(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoRole, workspace?.id, workspace?.mapPreview?.hash, workspace?.commuteDestinations, properties]);

  // Enter demo mode
  const startDemo = (chosenRole: 'buyer' | 'agent') => {
    setDemoRole(chosenRole);
    setRole(chosenRole);
    setWorkspace(DEMO_WORKSPACE);
    if (DEMO_WORKSPACE.estimatedClosingDate) {
      setEstimatedClosingDate(DEMO_WORKSPACE.estimatedClosingDate);
    }
    setFinancials(chosenRole === 'buyer' ? DEMO_FINANCIALS : null);
    setProperties(DEMO_PROPERTIES);
    setRequests(DEMO_REQUESTS);
    setTab('compare');
  };

  const exitDemo = () => {
    setDemoRole(null);
    setWorkspace(null);
    setFinancials(null);
    setProperties([]);
    setRequests([]);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthInfo('');
    setAuthBusy(true);
    try {
      const cleanEmail = emailInput.trim().toLowerCase();
      if (authMode === 'login') {
        await signInWithEmailAndPassword(auth, cleanEmail, passwordInput);
      } else if (authMode === 'register') {
        await createUserWithEmailAndPassword(auth, cleanEmail, passwordInput);
      } else {
        await sendPasswordResetEmail(auth, cleanEmail);
        setAuthInfo('Password reset email sent! Check your inbox and return here to sign in.');
        setAuthMode('login');
      }
    } catch (err: any) {
      setAuthError(err?.message?.replace('Firebase: ', '') || 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const currentUserName = demoRole
    ? demoRole === 'buyer'
      ? 'Alex Taylor'
      : 'Taylor Realty Group'
    : role === 'agent'
    ? workspace?.agentName || user?.email || 'Agent'
    : workspace?.displayName || user?.email || 'Buyer';

  const currentUserEmail = demoRole
    ? demoRole === 'buyer'
      ? 'buyer@demo.insidermtg.com'
      : 'agent@demo.insidermtg.com'
    : user?.email || '';

  const openNewPropertyModal = () => {
    setEditingProp(null);
    setAutoSaveMsg('');
    setLinkParseStatus(null);
    setPropDraft({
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
      sellerCreditOverride: '',
      beds: '',
      baths: '',
      sqft: '',
      initialNote: '',
      initialTag: 'note',
    });
    setShowAddProp(true);
  };

  const openEditPropertyModal = (prop: WorkspaceProperty) => {
    setEditingProp(prop);
    setAutoSaveMsg('');
    setLinkParseStatus(null);
    setPropDraft({
      address: prop.address || '',
      city: prop.city || '',
      state: prop.state || '',
      zip: prop.zip || '',
      parcelNumber: prop.parcelNumber || '',
      listingUrl: prop.listingUrl || '',
      purchasePrice: prop.purchasePrice || '',
      offerPrice: prop.offerPrice || '',
      hoaDues: prop.hoaDues ? prop.hoaDues : '',
      isAttachedCondo: Boolean(prop.isAttachedCondo),
      propertyTaxRate: prop.propertyTaxRate || '',
      melloRoosMonthly: prop.melloRoosMonthly ? prop.melloRoosMonthly : '',
      annualInsurance: prop.annualInsurance || '',
      annualFloodInsurance: prop.annualFloodInsurance || '',
      sellerCreditOverride:
        prop.sellerCreditOverride !== undefined ? prop.sellerCreditOverride : '',
      beds: prop.beds || '',
      baths: prop.baths || '',
      sqft: prop.sqft || '',
      initialNote: '',
      initialTag: 'note',
    });
    setShowAddProp(true);
  };

  const handleListingUrlInput = async (rawValue: string) => {
    const parsed = parseListingUrl(rawValue);
    if (!parsed) {
      setPropDraft((prev) => ({ ...prev, listingUrl: rawValue }));
      setLinkParseStatus(null);
      return;
    }

    if (parsed.opaqueIdOnly) {
      setPropDraft((prev) => ({ ...prev, listingUrl: parsed.url }));
      setLinkParseStatus({
        tone: 'info',
        text: 'Paragon link saved! This MLS link uses a private ID instead of an address — start typing the street address below to auto-fill City, State, ZIP & APN.',
      });
      return;
    }

    if (!parsed.matched) {
      setPropDraft((prev) => ({ ...prev, listingUrl: parsed.url }));
      setLinkParseStatus(null);
      return;
    }

    const tax = suggestPropertyTaxRate(parsed.zip, parsed.state || propDraft.state);
    setPropDraft((prev) => ({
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
    setLinkParseStatus({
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
        setPropDraft((prev) => ({ ...prev, parcelNumber: parcelRes.parcelNumber }));
        setLinkParseStatus({
          tone: 'success',
          text: `Auto-filled from ${parsed.source}: ${addrLabel} (Tax ${fmtPct3(tax.rate)} · APN ${parcelRes.parcelNumber})`,
        });
      } else {
        setLinkParseStatus({
          tone: 'success',
          text: `Auto-filled from ${parsed.source}: ${addrLabel} (Tax ${fmtPct3(tax.rate)})`,
        });
      }
    } catch {
      setLinkParseStatus({
        tone: 'success',
        text: `Auto-filled from ${parsed.source}: ${addrLabel} (Tax ${fmtPct3(tax.rate)})`,
      });
    } finally {
      setLookingUpParcel(false);
    }
  };

  const handleManualParcelLookup = async () => {
    if (!propDraft.address.trim()) return;
    setLookingUpParcel(true);
    try {
      const res = await lookupParcelNumber({
        street: propDraft.address,
        city: propDraft.city,
        state: propDraft.state,
        zip: propDraft.zip,
      });
      if (res?.parcelNumber) {
        setPropDraft((prev) => ({ ...prev, parcelNumber: res.parcelNumber }));
        setAutoSaveMsg(`Found APN ${res.parcelNumber} (${res.county})`);
      } else {
        setAutoSaveMsg('Parcel # not found automatically for this address — you can type it manually.');
      }
    } finally {
      setLookingUpParcel(false);
    }
  };

  // Auto-save property immediately when an assisted address suggestion is picked (and auto-lookup APN)
  const handleSelectAssistedPropertyAddress = async (addr: ParsedAddressSelection) => {
    if (!workspace) return;
    const tax = suggestPropertyTaxRate(addr.zip, addr.state || propDraft.state);
    const baseDraft = {
      ...propDraft,
      address: addr.street,
      city: addr.city || propDraft.city,
      state: (addr.state || propDraft.state || 'CA').toUpperCase(),
      zip: addr.zip || propDraft.zip,
      propertyTaxRate: tax.rate,
    };
    setPropDraft(baseDraft);
    setLookingUpParcel(true);
    setAutoSaveMsg('Looking up Parcel Number (APN) & saving...');

    let resolvedApn = baseDraft.parcelNumber.trim();
    try {
      const parcelRes = await lookupParcelNumber({
        street: baseDraft.address,
        city: baseDraft.city,
        state: baseDraft.state,
        zip: baseDraft.zip,
        lat: addr.lat,
        lng: addr.lng,
      });
      if (parcelRes?.parcelNumber) {
        resolvedApn = parcelRes.parcelNumber;
        setPropDraft((prev) => ({ ...prev, parcelNumber: resolvedApn }));
      }
    } catch {
      // Non-fatal — keep manual field editable
    } finally {
      setLookingUpParcel(false);
    }

    const nextDraft = { ...baseDraft, parcelNumber: resolvedApn };
    const now = new Date().toISOString();
    const parsedCreditOverride =
      nextDraft.sellerCreditOverride === '' || nextDraft.sellerCreditOverride === null
        ? undefined
        : Math.max(0, Number(nextDraft.sellerCreditOverride) || 0);

    const record: WorkspaceProperty = editingProp
      ? {
          ...editingProp,
          address: nextDraft.address,
          city: nextDraft.city,
          state: nextDraft.state,
          zip: nextDraft.zip,
          parcelNumber: resolvedApn || undefined,
          propertyTaxRate: nextDraft.propertyTaxRate,
          purchasePrice: Number(nextDraft.purchasePrice) || editingProp.purchasePrice,
          offerPrice: Number(nextDraft.offerPrice) > 0 ? Number(nextDraft.offerPrice) : undefined,
          hoaDues: Number(nextDraft.hoaDues) || 0,
          isAttachedCondo: Boolean(nextDraft.isAttachedCondo),
          melloRoosMonthly: Number(nextDraft.melloRoosMonthly) || 0,
          annualInsurance: Number(nextDraft.annualInsurance) > 0 ? Number(nextDraft.annualInsurance) : undefined,
          annualFloodInsurance: Number(nextDraft.annualFloodInsurance) > 0 ? Number(nextDraft.annualFloodInsurance) : undefined,
          sellerCreditOverride: parsedCreditOverride,
          updatedAt: now,
        }
      : {
          id: `prop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          address: nextDraft.address,
          city: nextDraft.city,
          state: nextDraft.state,
          zip: nextDraft.zip,
          parcelNumber: resolvedApn || undefined,
          listingUrl: nextDraft.listingUrl.trim() || undefined,
          purchasePrice: Number(nextDraft.purchasePrice) || 0,
          offerPrice: Number(nextDraft.offerPrice) > 0 ? Number(nextDraft.offerPrice) : undefined,
          hoaDues: Number(nextDraft.hoaDues) || 0,
          isAttachedCondo: Boolean(nextDraft.isAttachedCondo),
          propertyTaxRate: Number(nextDraft.propertyTaxRate) || tax.rate,
          melloRoosMonthly: Number(nextDraft.melloRoosMonthly) || 0,
          annualInsurance: Number(nextDraft.annualInsurance) > 0 ? Number(nextDraft.annualInsurance) : undefined,
          annualFloodInsurance: Number(nextDraft.annualFloodInsurance) > 0 ? Number(nextDraft.annualFloodInsurance) : undefined,
          sellerCreditOverride: parsedCreditOverride,
          beds: Number(nextDraft.beds) || undefined,
          baths: Number(nextDraft.baths) || undefined,
          sqft: Number(nextDraft.sqft) || undefined,
          addedByRole: role,
          addedByName: currentUserName,
          addedByEmail: currentUserEmail,
          verifiedByLo: false,
          selectedForCompare: true,
          notes: [],
          safeFitStatus: { programA: 'pending', programB: 'pending', evaluatedAt: now },
          createdAt: now,
          updatedAt: now,
        };

    try {
      if (demoRole) {
        const qA = evaluatePropertyQualification('A', record, DEMO_WORKSPACE.programA, DEMO_FINANCIALS.programAGuardrails, DEMO_FINANCIALS, estimatedClosingDate);
        const qB = evaluatePropertyQualification('B', record, DEMO_WORKSPACE.programB, DEMO_FINANCIALS.programBGuardrails, DEMO_FINANCIALS, estimatedClosingDate);
        record.safeFitStatus = { programA: qA.overallLevel, programB: qB.overallLevel, evaluatedAt: now };
        setProperties((prev) =>
          editingProp ? prev.map((p) => (p.id === record.id ? record : p)) : [record, ...prev]
        );
      } else {
        await saveProperty(workspace.id, record);
      }
      // Switch modal into editing that saved record so further edits update it instead of creating a duplicate
      setEditingProp(record);
      setAutoSaveMsg(
        `Auto-saved "${record.address}" (Tax ${fmtPct3(record.propertyTaxRate)}${
          resolvedApn ? ` · APN ${resolvedApn}` : ''
        })`
      );
    } catch (err: any) {
      setAutoSaveMsg(`Could not auto-save: ${err?.message || 'error'}`);
    }
  };

  // Add or Edit Property handler (works for Buyer, Buyer's Agent, and LO!)
  const handleAddProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    if (!propDraft.address.trim() || !propDraft.purchasePrice) return;

    const now = new Date().toISOString();
    const parsedCreditOverride =
      propDraft.sellerCreditOverride === '' || propDraft.sellerCreditOverride === null
        ? undefined
        : Math.max(0, Number(propDraft.sellerCreditOverride) || 0);

    if (editingProp) {
      const updatedProp: WorkspaceProperty = {
        ...editingProp,
        address: propDraft.address.trim(),
        city: propDraft.city.trim(),
        state: propDraft.state.trim().toUpperCase(),
        zip: propDraft.zip.trim(),
        parcelNumber: propDraft.parcelNumber.trim() || undefined,
        listingUrl: propDraft.listingUrl.trim() || undefined,
        purchasePrice: Number(propDraft.purchasePrice) || 0,
        offerPrice: Number(propDraft.offerPrice) > 0 ? Number(propDraft.offerPrice) : undefined,
        hoaDues: Number(propDraft.hoaDues) || 0,
        isAttachedCondo: Boolean(propDraft.isAttachedCondo),
        propertyTaxRate: Number(propDraft.propertyTaxRate) || 1.17,
        melloRoosMonthly: Number(propDraft.melloRoosMonthly) || 0,
        annualInsurance: Number(propDraft.annualInsurance) > 0 ? Number(propDraft.annualInsurance) : undefined,
        annualFloodInsurance: Number(propDraft.annualFloodInsurance) > 0 ? Number(propDraft.annualFloodInsurance) : undefined,
        sellerCreditOverride: parsedCreditOverride,
        beds: Number(propDraft.beds) || undefined,
        baths: Number(propDraft.baths) || undefined,
        sqft: Number(propDraft.sqft) || undefined,
        updatedAt: now,
      };

      if (demoRole) {
        const qA = evaluatePropertyQualification('A', updatedProp, DEMO_WORKSPACE.programA, DEMO_FINANCIALS.programAGuardrails, DEMO_FINANCIALS, estimatedClosingDate);
        const qB = evaluatePropertyQualification('B', updatedProp, DEMO_WORKSPACE.programB, DEMO_FINANCIALS.programBGuardrails, DEMO_FINANCIALS, estimatedClosingDate);
        updatedProp.safeFitStatus = { programA: qA.overallLevel, programB: qB.overallLevel, evaluatedAt: now };
        setProperties((prev) => prev.map((p) => (p.id === updatedProp.id ? updatedProp : p)));
      } else {
        await saveProperty(workspace.id, updatedProp);
      }

      setEditingProp(null);
      setShowAddProp(false);
      return;
    }

    const initialNotes: PropertyNote[] = propDraft.initialNote.trim()
      ? [
          {
            id: `note_${Date.now().toString(36)}`,
            authorRole: role,
            authorName: currentUserName,
            authorEmail: currentUserEmail,
            text: propDraft.initialNote.trim(),
            tag: propDraft.initialTag,
            createdAt: now,
          },
        ]
      : [];

    const newProp: WorkspaceProperty = {
      id: `prop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      address: propDraft.address.trim(),
      city: propDraft.city.trim(),
      state: propDraft.state.trim().toUpperCase(),
      zip: propDraft.zip.trim(),
      parcelNumber: propDraft.parcelNumber.trim() || undefined,
      listingUrl: propDraft.listingUrl.trim() || undefined,
      purchasePrice: Number(propDraft.purchasePrice) || 0,
      offerPrice: Number(propDraft.offerPrice) > 0 ? Number(propDraft.offerPrice) : undefined,
      hoaDues: Number(propDraft.hoaDues) || 0,
      isAttachedCondo: Boolean(propDraft.isAttachedCondo),
      propertyTaxRate: Number(propDraft.propertyTaxRate) || 1.17,
      melloRoosMonthly: Number(propDraft.melloRoosMonthly) || 0,
      annualInsurance: Number(propDraft.annualInsurance) > 0 ? Number(propDraft.annualInsurance) : undefined,
      annualFloodInsurance: Number(propDraft.annualFloodInsurance) > 0 ? Number(propDraft.annualFloodInsurance) : undefined,
      sellerCreditOverride: parsedCreditOverride,
      beds: Number(propDraft.beds) || undefined,
      baths: Number(propDraft.baths) || undefined,
      sqft: Number(propDraft.sqft) || undefined,
      addedByRole: role,
      addedByName: currentUserName,
      addedByEmail: currentUserEmail,
      verifiedByLo: false,
      selectedForCompare: true,
      notes: initialNotes,
      safeFitStatus: { programA: 'pending', programB: 'pending', evaluatedAt: now },
      createdAt: now,
      updatedAt: now,
    };

    if (demoRole) {
      // Compute demo safe fit locally for preview
      const qA = evaluatePropertyQualification('A', newProp, DEMO_WORKSPACE.programA, DEMO_FINANCIALS.programAGuardrails, DEMO_FINANCIALS, estimatedClosingDate);
      const qB = evaluatePropertyQualification('B', newProp, DEMO_WORKSPACE.programB, DEMO_FINANCIALS.programBGuardrails, DEMO_FINANCIALS, estimatedClosingDate);
      newProp.safeFitStatus = { programA: qA.overallLevel, programB: qB.overallLevel, evaluatedAt: now };
      setProperties((prev) => [newProp, ...prev]);
    } else {
      await saveProperty(workspace.id, newProp);
    }

    setShowAddProp(false);
    setEditingProp(null);
  };

  const handleToggleCompare = async (prop: WorkspaceProperty) => {
    if (!workspace) return;
    const updated = { ...prop, selectedForCompare: !prop.selectedForCompare };
    if (demoRole) {
      setProperties((prev) => prev.map((p) => (p.id === prop.id ? updated : p)));
    } else {
      await saveProperty(workspace.id, updated);
    }
  };

  const handleAddNote = async (prop: WorkspaceProperty) => {
    if (!workspace || !noteText.trim()) return;
    const note: PropertyNote = {
      id: `note_${Date.now().toString(36)}`,
      authorRole: role,
      authorName: currentUserName,
      authorEmail: currentUserEmail,
      text: noteText.trim(),
      tag: noteTag,
      createdAt: new Date().toISOString(),
    };
    if (demoRole) {
      setProperties((prev) =>
        prev.map((p) => (p.id === prop.id ? { ...p, notes: [...(p.notes || []), note] } : p))
      );
    } else {
      await appendPropertyNote(workspace.id, prop, note);
    }
    setNoteText('');
    setNoteTag('note');
  };

  const handleDeleteProperty = async (prop: WorkspaceProperty) => {
    if (!workspace) return;
    if (!confirm(`Remove ${prop.address} from your interest list?`)) return;
    if (demoRole) {
      setProperties((prev) => prev.filter((p) => p.id !== prop.id));
    } else {
      await deleteProperty(workspace.id, prop.id);
    }
  };

  const handleSubmitPreApprovalRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !reqModal) return;
    setReqSubmitting(true);
    try {
      const prog = reqModal.programKey === 'A' ? workspace.programA : workspace.programB;
      const newReq: PreApprovalRequest = {
        id: `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        workspaceId: workspace.id,
        workspaceName: workspace.displayName,
        propertyId: reqModal.property.id,
        propertyAddress: reqModal.property.address,
        purchasePrice: Number(reqModal.offerPrice) || reqModal.property.purchasePrice,
        programKey: reqModal.programKey,
        programLabel: prog.label,
        requestedByRole: role,
        requestedByName: currentUserName,
        requestedByEmail: currentUserEmail,
        note: reqModal.note.trim() || undefined,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      if (demoRole) {
        setRequests((prev) => [newReq, ...prev]);
      } else {
        await createPreApprovalRequest(newReq);
      }
      setReqModal(null);
      alert('Request sent to Rakesh / Team Insider! Your Loan Officer will review and issue the Pre-Approval Letter.');
    } catch (err: any) {
      alert(`Failed to submit request: ${err?.message || err}`);
    } finally {
      setReqSubmitting(false);
    }
  };

  const handleAddDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !destDraft.label.trim() || !destDraft.address.trim()) return;
    const days = destDraft.daysOfWeek.length > 0 ? destDraft.daysOfWeek : [...DEFAULT_WORKWEEK_DAYS];
    const nextDest: CommuteDestination = {
      id: `dest_${Date.now().toString(36)}`,
      label: destDraft.label.trim(),
      address: destDraft.address.trim(),
      workdaysPerWeek: days.length,
      daysOfWeek: days,
      morningTimeMode: destDraft.morningTimeMode,
      targetArrivalTime: destDraft.targetArrivalTime || '08:30',
      typicalDepartureTime: destDraft.typicalDepartureTime || '17:30',
    };
    const nextList = [...(workspace.commuteDestinations || []), nextDest];
    if (demoRole) {
      setWorkspace({ ...workspace, commuteDestinations: nextList });
    } else {
      await updateWorkspaceCommuteDestinations(workspace.id, nextList);
    }
    setDestDraft({
      label: '',
      address: '',
      daysOfWeek: [...DEFAULT_WORKWEEK_DAYS],
      morningTimeMode: 'arrive_by',
      targetArrivalTime: '08:30',
      typicalDepartureTime: '17:30',
    });
  };

  const handleRemoveDestination = async (destId: string) => {
    if (!workspace) return;
    const nextList = (workspace.commuteDestinations || []).filter((d) => d.id !== destId);
    if (editingDestId === destId) setEditingDestId(null);
    if (demoRole) {
      setWorkspace({ ...workspace, commuteDestinations: nextList });
    } else {
      await updateWorkspaceCommuteDestinations(workspace.id, nextList);
    }
  };

  const openEditDestination = (dest: CommuteDestination) => {
    setEditingDestId(dest.id);
    setEditDestDraft({
      label: dest.label || '',
      address: dest.address || '',
      daysOfWeek: resolveDestinationDays(dest),
      morningTimeMode: dest.morningTimeMode === 'leave_at' ? 'leave_at' : 'arrive_by',
      targetArrivalTime: dest.targetArrivalTime || '08:30',
      typicalDepartureTime: dest.typicalDepartureTime || '17:30',
    });
  };

  const handleSaveEditDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !editingDestId || !editDestDraft.label.trim() || !editDestDraft.address.trim()) return;
    const days = editDestDraft.daysOfWeek.length > 0 ? editDestDraft.daysOfWeek : [...DEFAULT_WORKWEEK_DAYS];
    const nextList = (workspace.commuteDestinations || []).map((d) =>
      d.id === editingDestId
        ? {
            ...d,
            label: editDestDraft.label.trim(),
            address: editDestDraft.address.trim(),
            workdaysPerWeek: days.length,
            daysOfWeek: days,
            morningTimeMode: editDestDraft.morningTimeMode,
            targetArrivalTime: editDestDraft.targetArrivalTime || '08:30',
            typicalDepartureTime: editDestDraft.typicalDepartureTime || '17:30',
          }
        : d
    );
    if (demoRole) {
      setWorkspace({ ...workspace, commuteDestinations: nextList });
    } else {
      await updateWorkspaceCommuteDestinations(workspace.id, nextList);
    }
    const savedLabel = editDestDraft.label.trim();
    setEditingDestId(null);
    setCommuteAutoSaveMsg(`Updated "${savedLabel}" — click Auto-Calculate Traffic below to refresh drive times.`);
    window.setTimeout(() => setCommuteAutoSaveMsg(''), 6000);
  };

  const handleAutoComputeCommute = async (prop: WorkspaceProperty) => {
    if (!workspace) return;
    if (demoRole) {
      alert('Live Google Maps traffic routing runs automatically for signed-in workspaces once GOOGLE_MAPS_API_KEY is added to Firebase Secrets. In Demo mode, use "Edit Commute Times" below!');
      return;
    }
    setRoutingPropId(prop.id);
    try {
      await computePropertyCommutesViaCloud(workspace.id, prop.id);
    } catch (err: any) {
      alert(err?.message || 'Google Routes API key not configured yet — you can enter manual commute times below.');
    } finally {
      setRoutingPropId(null);
    }
  };

  const openManualCommuteEditor = (prop: WorkspaceProperty) => {
    const initial: Record<string, { am: number; pm: number; miles: number }> = {};
    for (const d of workspace?.commuteDestinations || []) {
      const existing = prop.commuteSummary?.byDestination?.[d.id];
      initial[d.id] = {
        am: existing?.morningMinutes ?? 20,
        pm: existing?.eveningMinutes ?? 25,
        miles: existing?.distanceMiles ?? 10,
      };
    }
    setManualMinutes(initial);
    setManualCommutePropId(prop.id);
  };

  const handleSaveManualCommutes = async (prop: WorkspaceProperty) => {
    if (!workspace) return;
    const entries = (workspace.commuteDestinations || []).map((d) => ({
      destination: d,
      morningMinutes: Number(manualMinutes[d.id]?.am) || 0,
      eveningMinutes: Number(manualMinutes[d.id]?.pm) || 0,
      distanceMiles: Number(manualMinutes[d.id]?.miles) || 0,
      source: 'manual' as const,
    }));
    const summary = buildPropertyCommuteSummary(entries);
    if (demoRole) {
      setProperties((prev) => prev.map((p) => (p.id === prop.id ? { ...p, commuteSummary: summary } : p)));
    } else {
      await saveManualPropertyCommutes(workspace.id, prop.id, summary);
    }
    setManualCommutePropId(null);
  };

  // ---------- AUTH SCREEN ----------
  if (!demoRole && (authLoading || !user)) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: 'linear-gradient(160deg, #060A2D 0%, #0C1764 55%, #0468E9 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.25rem',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '430px',
            background: '#ffffff',
            borderRadius: '18px',
            padding: '1.75rem',
            boxShadow: '0 24px 60px rgba(0,0,0,0.3)',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #0468E9, #EFB51E)',
                color: '#060A2D',
                display: 'grid',
                placeItems: 'center',
                margin: '0 auto 0.7rem',
              }}
            >
              <Home size={24} />
            </div>
            <h1 style={{ fontSize: '1.5rem', margin: 0, color: '#060A2D' }}>Insider HomeSearch</h1>
            <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: '#475569' }}>
              Compare Monthly PITIA, Cash to Close &amp; Monthly Commutes with your Loan Officer and Agent.
            </p>
          </div>

          {authLoading ? (
            <p style={{ textAlign: 'center', color: '#64748b' }}>Checking session...</p>
          ) : (
            <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>
                  Invited Email Address
                </label>
                <input
                  type="email"
                  required
                  className="hs-input"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>

              {authMode !== 'reset' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    className="hs-input"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
              )}

              {authError && (
                <div style={{ background: '#fef2f2', color: '#b91c1c', padding: '0.6rem 0.75rem', borderRadius: '8px', fontSize: '0.8rem' }}>
                  {authError}
                </div>
              )}
              {authInfo && (
                <div style={{ background: '#f0fdf4', color: '#15803d', padding: '0.6rem 0.75rem', borderRadius: '8px', fontSize: '0.8rem' }}>
                  {authInfo}
                </div>
              )}

              <button type="submit" disabled={authBusy} className="hs-btn-primary" style={{ width: '100%', padding: '0.72rem' }}>
                {authBusy
                  ? 'Please wait...'
                  : authMode === 'login'
                  ? 'Sign In'
                  : authMode === 'register'
                  ? 'Create Password & Enter'
                  : 'Send Password Reset Email'}
              </button>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginTop: '0.25rem' }}>
                {authMode === 'login' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('register');
                        setAuthError('');
                      }}
                      style={{ background: 'none', border: 'none', color: '#0468E9', fontWeight: 600, cursor: 'pointer' }}
                    >
                      First time? Create password
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('reset');
                        setAuthError('');
                      }}
                      style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}
                    >
                      Forgot password?
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError('');
                    }}
                    style={{ background: 'none', border: 'none', color: '#0468E9', fontWeight: 600, cursor: 'pointer' }}
                  >
                    Back to Sign In
                  </button>
                )}
              </div>
            </form>
          )}

          {/* Instant Interactive Preview Switcher (Buyer vs Agent View) */}
          <div style={{ marginTop: '1.35rem', paddingTop: '1rem', borderTop: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textAlign: 'center', marginBottom: '0.55rem', textTransform: 'uppercase' }}>
              Preview Interactive Sample
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => startDemo('buyer')}
                className="hs-btn-outline"
                style={{ fontSize: '0.78rem', padding: '0.5rem' }}
              >
                <Eye size={14} /> Buyer View
              </button>
              <button
                type="button"
                onClick={() => startDemo('agent')}
                className="hs-btn-outline"
                style={{ fontSize: '0.78rem', padding: '0.5rem' }}
              >
                <Lock size={14} /> Agent View
              </button>
            </div>
          </div>

          <div style={{ textAlign: 'center', marginTop: '1rem', fontSize: '0.74rem', color: '#94a3b8' }}>
            <Link href="/" style={{ color: '#64748b' }}>
              ← Return to InsiderMortgage.com
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ---------- SIGNED IN BUT NO INVITED WORKSPACE YET ----------
  if (!demoRole && !wsLoading && !workspace) {
    return (
      <div className="hs-shell" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
        <div className="hs-card" style={{ maxWidth: '480px', textAlign: 'center', padding: '2rem' }}>
          <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.3rem' }}>
            {isOwnerEmail ? 'Loan Officer Account Signed In' : 'No Active HomeSearch Workspace Yet'}
          </h2>
          <p style={{ fontSize: '0.9rem', color: '#475569', marginBottom: '1.25rem' }}>
            {isOwnerEmail ? (
              <>
                You&apos;re signed in as <strong>{user?.email}</strong>, and no buyer workspaces have been created yet. Create your first buyer in the LO Admin Desk, or preview the interactive sample below.
              </>
            ) : (
              <>
                Signed in as <strong>{user?.email}</strong>. Ask Rakesh Jain (858-848-5653) to add your email to your buyer or agent workspace.
              </>
            )}
          </p>
          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            {isOwnerEmail && (
              <Link href="/admin/homebuyer-portal/" className="hs-btn-dark">
                Open LO Admin Desk
              </Link>
            )}
            <button type="button" onClick={() => startDemo('buyer')} className="hs-btn-primary">
              Explore Sample Demo
            </button>
            <button type="button" onClick={() => signOut(auth)} className="hs-btn-outline">
              <LogOut size={15} /> Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!workspace) {
    return (
      <div className="hs-shell" style={{ display: 'grid', placeItems: 'center' }}>
        <p style={{ color: '#64748b' }}>Loading your HomeSearch workspace...</p>
      </div>
    );
  }

  const effectiveTotals = role === 'buyer' && financials ? getEffectiveFinancialTotals(financials) : null;
  const selectedCount = properties.filter((p) => p.selectedForCompare).length;

  return (
    <div className="hs-shell">
      {/* Top Sticky App Bar */}
      <header className="hs-topbar">
        <div className="hs-topbar-inner">
          <div className="hs-brand">
            <div className="hs-brand-mark">
              <Home size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', lineHeight: 1.15 }}>
                Insider HomeSearch
              </div>
              <div style={{ fontSize: '0.73rem', color: '#cbd5e1' }}>
                {workspace.displayName}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {/* Workspace Switcher for Agents with multiple clients */}
            {!demoRole && availableWorkspaces.length > 1 && (
              <select
                value={activeWsId || ''}
                onChange={(e) => {
                  const chosen = availableWorkspaces.find((w) => w.id === e.target.value);
                  if (chosen) {
                    setActiveWsId(chosen.id);
                    setRole(chosen.userRole);
                  }
                }}
                style={{
                  background: '#0C1764',
                  color: '#fff',
                  border: '1px solid rgba(255,255,255,0.25)',
                  borderRadius: '8px',
                  padding: '0.35rem 0.6rem',
                  fontSize: '0.78rem',
                }}
              >
                {availableWorkspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.displayName} ({w.userRole})
                  </option>
                ))}
              </select>
            )}

            {/* Demo Role Toggle */}
            {demoRole && (
              <button
                type="button"
                onClick={() => startDemo(demoRole === 'buyer' ? 'agent' : 'buyer')}
                style={{
                  background: '#EFB51E',
                  color: '#060A2D',
                  border: 'none',
                  borderRadius: '999px',
                  padding: '0.32rem 0.7rem',
                  fontSize: '0.73rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Demo: {demoRole === 'buyer' ? 'Buyer' : 'Agent'} (Switch)
              </button>
            )}

            {/* Loan Officer Live Preview Controls (Buyer vs Agent switch + back to LO Desk) */}
            {!demoRole && isOwnerEmail && (
              <>
                <button
                  type="button"
                  onClick={() => setRole(role === 'buyer' ? 'agent' : 'buyer')}
                  style={{
                    background: '#EFB51E',
                    color: '#060A2D',
                    border: 'none',
                    borderRadius: '999px',
                    padding: '0.32rem 0.7rem',
                    fontSize: '0.73rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                  title="Switch between the Homebuyer's view and the Real Estate Agent's privacy-filtered view"
                >
                  LO Preview: {role === 'buyer' ? 'Buyer' : 'Agent'} (Switch)
                </button>
                <Link
                  href="/admin/homebuyer-portal/"
                  style={{
                    background: 'rgba(255,255,255,0.14)',
                    color: '#fff',
                    borderRadius: '8px',
                    padding: '0.34rem 0.65rem',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    textDecoration: 'none',
                  }}
                >
                  ← LO Desk
                </Link>
              </>
            )}

            <span
              className={`hs-pill ${role === 'agent' ? 'hs-pill-amber' : 'hs-pill-blue'}`}
              style={{ fontSize: '0.7rem' }}
            >
              {role === 'agent' ? (
                <>
                  <Lock size={11} /> Agent View
                </>
              ) : (
                'Buyer View'
              )}
            </span>

            <button
              type="button"
              onClick={() => (demoRole ? exitDemo() : signOut(auth))}
              style={{
                background: 'rgba(255,255,255,0.12)',
                border: 'none',
                color: '#fff',
                borderRadius: '8px',
                padding: '0.4rem 0.55rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '0.76rem',
              }}
              title={demoRole ? 'Exit Demo' : 'Sign Out'}
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </header>

      <main className="hs-container">
        {/* Privacy Banner for Agents */}
        {role === 'agent' && (
          <div
            style={{
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: '11px',
              padding: '0.65rem 0.9rem',
              marginBottom: '0.9rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.5rem',
              fontSize: '0.8rem',
              color: '#1e3a8a',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Lock size={15} />
              <span>
                <strong>Agent Collaboration View:</strong> Add homes to the buyer&apos;s interest list and compare Monthly PITIA, Cash to Close &amp; Commutes. Borrower income, assets, liabilities &amp; DTI remain strictly private.
              </span>
            </div>
          </div>
        )}

        {/* Desktop Tab Bar */}
        <div className="hs-desktop-tabs">
          <button type="button" className={`hs-tab-btn ${tab === 'homes' ? 'active' : ''}`} onClick={() => setTab('homes')}>
            <Home size={16} /> Homes ({properties.length})
          </button>
          <button type="button" className={`hs-tab-btn ${tab === 'compare' ? 'active' : ''}`} onClick={() => setTab('compare')}>
            <Columns2 size={16} /> Compare ({selectedCount})
          </button>
          <button type="button" className={`hs-tab-btn ${tab === 'commutes' ? 'active' : ''}`} onClick={() => setTab('commutes')}>
            <MapPin size={16} /> Commutes ({workspace.commuteDestinations?.length || 0})
          </button>
          <button type="button" className={`hs-tab-btn ${tab === 'programs' ? 'active' : ''}`} onClick={() => setTab('programs')}>
            <SlidersHorizontal size={16} /> Loan Programs &amp; Requests
          </button>
        </div>

        {/* ==================== TAB 1: HOMES (INTEREST LIST) ==================== */}
        {tab === 'homes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Property Interest List</h2>
                <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                  Check homes to compare side by side. Both buyers and buyer&apos;s agents can add listings.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {selectedCount > 0 && (
                  <button type="button" className="hs-btn-outline" onClick={() => setTab('compare')}>
                    <Columns2 size={15} /> Compare ({selectedCount})
                  </button>
                )}
                <button type="button" className="hs-btn-primary" onClick={openNewPropertyModal}>
                  <Plus size={16} /> Add Property
                </button>
              </div>
            </div>

            {properties.length === 0 ? (
              <div className="hs-card" style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
                <Home size={32} color="#94a3b8" style={{ marginBottom: '0.5rem' }} />
                <p style={{ margin: '0 0 1rem', color: '#475569' }}>
                  No homes saved yet. Tap <strong>Add Property</strong> to log your first listing!
                </p>
                <button type="button" className="hs-btn-primary" onClick={openNewPropertyModal}>
                  <Plus size={16} /> Add First Property
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {properties.map((prop, idx) => {
                  const notesOpen = expandedNotesId === prop.id;
                  const canDelete = role === 'buyer' || prop.addedByRole === 'agent';
                  const fullAddr = [prop.address, prop.city, prop.state, prop.zip].filter(Boolean).join(', ');
                  const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddr)}`;

                  return (
                    <div
                      key={prop.id}
                      className="hs-card"
                      style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', padding: '0.85rem 1rem' }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '0.85rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        {/* Left: Compare Checkbox + Street View Thumbnail + Address + Purchase Price */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', minWidth: '250px', flex: '1 1 300px' }}>
                          <label
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              fontSize: '0.76rem',
                              fontWeight: 700,
                              color: prop.selectedForCompare ? '#0468E9' : '#64748b',
                              background: prop.selectedForCompare ? '#eff6ff' : '#f8fafc',
                              border: `1px solid ${prop.selectedForCompare ? '#93c5fd' : '#e2e8f0'}`,
                              padding: '5px 10px',
                              borderRadius: '999px',
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={prop.selectedForCompare}
                              onChange={() => handleToggleCompare(prop)}
                            />
                            Compare
                          </label>

                          {/* Street View Curb-Appeal Thumbnail (with matching Map Pin #) */}
                          <a
                            href={mapsLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Open ${fullAddr} in Google Maps / Street View`}
                            style={{
                              position: 'relative',
                              width: '88px',
                              height: '58px',
                              borderRadius: '8px',
                              overflow: 'hidden',
                              border: '1px solid #cbd5e1',
                              background: '#f1f5f9',
                              display: 'grid',
                              placeItems: 'center',
                              flexShrink: 0,
                              textDecoration: 'none',
                            }}
                          >
                            {prop.streetViewImage ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={prop.streetViewImage}
                                alt={`${prop.streetViewStatus === 'satellite' ? 'Satellite view' : 'Street View'} of ${prop.address}`}
                                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                              />
                            ) : (
                              <Home size={20} color="#94a3b8" />
                            )}
                            {prop.streetViewImage && prop.streetViewStatus === 'satellite' && (
                              <span
                                style={{
                                  position: 'absolute',
                                  bottom: '3px',
                                  right: '3px',
                                  background: 'rgba(6,10,45,0.78)',
                                  color: '#fff',
                                  fontSize: '0.56rem',
                                  fontWeight: 700,
                                  padding: '1px 4px',
                                  borderRadius: '4px',
                                  letterSpacing: '0.02em',
                                }}
                              >
                                Aerial
                              </span>
                            )}
                            {idx < 9 && (
                              <span
                                style={{
                                  position: 'absolute',
                                  top: '4px',
                                  left: '4px',
                                  width: '18px',
                                  height: '18px',
                                  borderRadius: '999px',
                                  background: '#0468E9',
                                  color: '#fff',
                                  fontSize: '0.66rem',
                                  fontWeight: 800,
                                  display: 'grid',
                                  placeItems: 'center',
                                  boxShadow: '0 1px 4px rgba(0,0,0,0.35)',
                                }}
                              >
                                {idx + 1}
                              </span>
                            )}
                          </a>

                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: '0.98rem', color: '#060A2D' }}>{prop.address}</strong>
                              {prop.offerPrice && prop.offerPrice > 0 ? (
                                <>
                                  <span style={{ fontWeight: 800, fontSize: '1rem', color: '#0468E9' }}>
                                    Offer {fmt(prop.offerPrice)}
                                  </span>
                                  <span style={{ fontSize: '0.82rem', color: '#94a3b8', textDecoration: 'line-through' }}>
                                    List {fmt(prop.purchasePrice)}
                                  </span>
                                </>
                              ) : (
                                <span style={{ fontWeight: 800, fontSize: '1rem', color: '#0468E9' }}>
                                  {fmt(prop.purchasePrice)}
                                </span>
                              )}
                              {prop.verifiedByLo && (
                                <span
                                  className="hs-pill hs-pill-green"
                                  style={{ fontSize: '0.68rem' }}
                                  title="Property taxes, Mello-Roos, HOA & insurance estimates verified by your Loan Officer"
                                >
                                  <ShieldCheck size={11} /> LO Verified
                                </span>
                              )}
                              {prop.addedByRole === 'agent' && (
                                <span className="hs-pill hs-pill-blue" style={{ fontSize: '0.68rem' }}>
                                  Added by Agent
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '1px' }}>
                              {[prop.city, prop.state, prop.zip].filter(Boolean).join(', ')}
                            </div>
                          </div>
                        </div>

                        {/* Right: Actions (Edit, Notes, Listing, Request Pre-Approval Letter, Delete) */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="hs-btn-outline"
                            style={{ padding: '0.4rem 0.7rem', fontSize: '0.78rem' }}
                            onClick={() => openEditPropertyModal(prop)}
                          >
                            <Pencil size={13} /> Edit
                          </button>
                          <button
                            type="button"
                            className="hs-btn-outline"
                            style={{ padding: '0.4rem 0.7rem', fontSize: '0.78rem' }}
                            onClick={() => setExpandedNotesId(notesOpen ? null : prop.id)}
                          >
                            <MessageSquare size={13} /> Notes ({prop.notes?.length || 0})
                          </button>
                          {prop.listingUrl && (
                            <a
                              href={prop.listingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hs-btn-outline"
                              style={{ padding: '0.4rem 0.7rem', fontSize: '0.78rem' }}
                            >
                              <ExternalLink size={13} /> Listing
                            </a>
                          )}
                          <button
                            type="button"
                            className="hs-btn-dark"
                            style={{ padding: '0.42rem 0.8rem', fontSize: '0.78rem' }}
                            onClick={() =>
                              setReqModal({
                                property: prop,
                                programKey: 'A',
                                offerPrice: prop.offerPrice && prop.offerPrice > 0 ? prop.offerPrice : prop.purchasePrice,
                                note: '',
                              })
                            }
                          >
                            <FileText size={13} /> Request Pre-Approval Letter
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteProperty(prop)}
                              style={{
                                background: '#fef2f2',
                                border: '1px solid #fecaca',
                                borderRadius: '8px',
                                color: '#dc2626',
                                cursor: 'pointer',
                                padding: '0.4rem 0.5rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                              title="Remove property"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Expandable Property Notes Section */}
                      {notesOpen && (
                        <div style={{ background: '#f8fafc', borderRadius: '10px', padding: '0.7rem', border: '1px solid #e2e8f0' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '0.6rem' }}>
                            {(prop.notes || []).length === 0 ? (
                              <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>No notes on this property yet.</div>
                            ) : (
                              prop.notes.map((n) => (
                                <div key={n.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.5rem' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: '2px' }}>
                                    <strong>
                                      {n.authorName} ({n.authorRole})
                                    </strong>
                                    <span className="hs-pill hs-pill-slate" style={{ fontSize: '0.64rem' }}>
                                      {n.tag.replace('_', ' ')}
                                    </span>
                                  </div>
                                  <div style={{ fontSize: '0.8rem', color: '#334155' }}>{n.text}</div>
                                </div>
                              ))
                            )}
                          </div>

                          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <select
                              value={noteTag}
                              onChange={(e) => setNoteTag(e.target.value as NoteTag)}
                              style={{ padding: '0.4rem', borderRadius: '7px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
                            >
                              <option value="note">Note</option>
                              <option value="must_have">Must Have</option>
                              <option value="concern">Concern</option>
                              <option value="deal_breaker">Deal-Breaker</option>
                            </select>
                            <input
                              className="hs-input"
                              style={{ flex: 1, minWidth: '150px', padding: '0.4rem 0.6rem', fontSize: '0.82rem' }}
                              placeholder="Add impression, question, or tour note..."
                              value={noteText}
                              onChange={(e) => setNoteText(e.target.value)}
                            />
                            <button
                              type="button"
                              className="hs-btn-primary"
                              style={{ padding: '0.4rem 0.75rem', fontSize: '0.78rem' }}
                              onClick={() => handleAddNote(prop)}
                            >
                              Add
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Shortlisted Homes & Commutes Google Map */}
            {!demoRole && (
              <WorkspaceMapCard
                workspace={workspace}
                properties={properties}
                loading={loadingVisuals}
                warningText={visualsWarning}
                isLoanOfficer={isOwnerEmail}
                onRefresh={() => triggerVisualsRefresh(true)}
              />
            )}
          </div>
        )}

        {/* ==================== TAB 2: SIDE-BY-SIDE COMPARE ==================== */}
        {tab === 'compare' && (
          <PropertyComparisonTable
            workspace={workspace}
            financials={role === 'buyer' ? financials : null}
            properties={properties}
            role={role}
            estimatedClosingDate={estimatedClosingDate}
            onChangeClosingDate={setEstimatedClosingDate}
            onToggleCompare={handleToggleCompare}
            onEditProperty={openEditPropertyModal}
            onRequestPreApproval={(prop, programKey) =>
              setReqModal({
                property: prop,
                programKey,
                offerPrice: prop.offerPrice && prop.offerPrice > 0 ? prop.offerPrice : prop.purchasePrice,
                note: '',
              })
            }
          />
        )}

        {/* ==================== TAB 3: MULTI-LOCATION COMMUTES ==================== */}
        {tab === 'commutes' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="hs-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.35rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
                  Household Commute Destinations (Multi-Location)
                </h2>
                <span className="hs-pill hs-pill-amber" style={{ fontSize: '0.72rem', fontWeight: 700 }}>
                  Time is Money
                </span>
              </div>
              <p style={{ margin: '0 0 0.9rem', fontSize: '0.82rem', color: '#64748b' }}>
                <strong>Time is Money:</strong> Add workplaces, schools, childcare, or frequent stops once to compare total <strong>Monthly Commute Hours</strong> across every home.
              </p>

              {(workspace.commuteDestinations || []).length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' }}>
                  {workspace.commuteDestinations.map((d) => {
                    const isEditing = editingDestId === d.id;
                    if (isEditing && role === 'buyer') {
                      return (
                        <form
                          key={d.id}
                          onSubmit={handleSaveEditDestination}
                          style={{
                            background: '#eff6ff',
                            border: '1.5px solid #0468E9',
                            borderRadius: '10px',
                            padding: '0.85rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.6rem',
                          }}
                        >
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0468E9' }}>
                            Edit Commute Destination
                          </div>
                          {/* Row 1: Label + Address */}
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                            <div style={{ flex: '1 1 190px', maxWidth: '280px' }}>
                              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, marginBottom: '3px' }}>
                                Label *
                              </label>
                              <input
                                className="hs-input"
                                required
                                value={editDestDraft.label}
                                onChange={(e) => setEditDestDraft({ ...editDestDraft, label: e.target.value })}
                              />
                            </div>
                            <div style={{ flex: '2 1 300px' }}>
                              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, marginBottom: '3px' }}>
                                Address * (Assisted)
                              </label>
                              <AddressAutocompleteInput
                                className="hs-input"
                                required
                                value={editDestDraft.address}
                                onChangeText={(text) => setEditDestDraft({ ...editDestDraft, address: text })}
                                onSelectAddress={(addr) =>
                                  setEditDestDraft((prev) => ({ ...prev, address: addr.fullLabel }))
                                }
                              />
                            </div>
                          </div>

                          {/* Row 2: Days of Week + Times + Actions */}
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'flex-end' }}>
                            <div style={{ flex: '0 0 auto' }}>
                              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, marginBottom: '3px' }}>
                                Days of Week ({editDestDraft.daysOfWeek.length}d/wk)
                              </label>
                              <WeekdaySelector
                                value={editDestDraft.daysOfWeek}
                                onChange={(days) => setEditDestDraft({ ...editDestDraft, daysOfWeek: days })}
                              />
                            </div>
                            <div style={{ flex: '1 1 175px', maxWidth: '215px' }}>
                              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, marginBottom: '3px' }}>
                                Morning Timing
                              </label>
                              <select
                                className="hs-input"
                                value={editDestDraft.morningTimeMode}
                                onChange={(e) =>
                                  setEditDestDraft({
                                    ...editDestDraft,
                                    morningTimeMode: e.target.value as 'arrive_by' | 'leave_at',
                                  })
                                }
                              >
                                <option value="arrive_by">Arrive at location by</option>
                                <option value="leave_at">Leave home at</option>
                              </select>
                            </div>
                            <div style={{ flex: '0 1 140px' }}>
                              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, marginBottom: '3px' }}>
                                {editDestDraft.morningTimeMode === 'leave_at' ? 'Leave Home Time' : 'Target Arrival Time'}
                              </label>
                              <input
                                type="time"
                                className="hs-input"
                                value={editDestDraft.targetArrivalTime}
                                onChange={(e) =>
                                  setEditDestDraft({ ...editDestDraft, targetArrivalTime: e.target.value })
                                }
                              />
                            </div>
                            <div style={{ flex: '0 1 140px' }}>
                              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, marginBottom: '3px' }}>
                                Evening Departure
                              </label>
                              <input
                                type="time"
                                className="hs-input"
                                value={editDestDraft.typicalDepartureTime}
                                onChange={(e) =>
                                  setEditDestDraft({ ...editDestDraft, typicalDepartureTime: e.target.value })
                                }
                              />
                            </div>
                            <div style={{ display: 'flex', gap: '0.45rem', marginLeft: 'auto' }}>
                              <button
                                type="button"
                                className="hs-btn-outline"
                                style={{ height: '38px', padding: '0 0.85rem', fontSize: '0.78rem' }}
                                onClick={() => setEditingDestId(null)}
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="hs-btn-primary"
                                style={{ height: '38px', padding: '0 0.95rem', fontSize: '0.78rem' }}
                              >
                                Save Changes
                              </button>
                            </div>
                          </div>
                        </form>
                      );
                    }

                    return (
                      <div
                        key={d.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          background: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: '10px',
                          padding: '0.65rem 0.85rem',
                          gap: '0.5rem',
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: '0.9rem' }}>{d.label}</strong>
                          <div style={{ fontSize: '0.78rem', color: '#475569' }}>{d.address}</div>
                          <div style={{ fontSize: '0.73rem', color: '#64748b', marginTop: '2px' }}>
                            {formatDaysOfWeekShort(resolveDestinationDays(d))} ·{' '}
                            {d.morningTimeMode === 'leave_at' ? 'Leave home' : 'Arrive by'} {d.targetArrivalTime} / PM leave {d.typicalDepartureTime}
                          </div>
                        </div>
                        {role === 'buyer' && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                            <button
                              type="button"
                              className="hs-btn-outline"
                              onClick={() => openEditDestination(d)}
                              style={{ padding: '0.32rem 0.65rem', fontSize: '0.75rem' }}
                              title="Edit commute address or times"
                            >
                              <Pencil size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveDestination(d.id)}
                              style={{
                                background: '#fef2f2',
                                border: '1px solid #fecaca',
                                borderRadius: '8px',
                                color: '#dc2626',
                                cursor: 'pointer',
                                padding: '0.34rem 0.45rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                              title="Remove destination"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {role === 'buyer' && (
                <form
                  onSubmit={handleAddDestination}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.7rem',
                    paddingTop: '0.9rem',
                    borderTop: '1px solid #e2e8f0',
                  }}
                >
                  {/* Row 1: Destination Label + Assisted Street Address */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                    <div style={{ flex: '1 1 200px', maxWidth: '280px' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '3px' }}>
                        Destination Label *
                      </label>
                      <input
                        className="hs-input"
                        required
                        placeholder="e.g., Partner 1 Work"
                        value={destDraft.label}
                        onChange={(e) => setDestDraft({ ...destDraft, label: e.target.value })}
                      />
                    </div>
                    <div style={{ flex: '2 1 320px' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '3px' }}>
                        Address * (Assisted — auto-saves on pick)
                      </label>
                      <AddressAutocompleteInput
                        className="hs-input"
                        required
                        placeholder="Start typing street address..."
                        value={destDraft.address}
                        onChangeText={(text) => setDestDraft({ ...destDraft, address: text })}
                        onSelectAddress={async (addr) => {
                          if (!workspace) return;
                          const label = destDraft.label.trim() || addr.street;
                          const days = destDraft.daysOfWeek.length > 0 ? destDraft.daysOfWeek : [...DEFAULT_WORKWEEK_DAYS];
                          const nextDest: CommuteDestination = {
                            id: `dest_${Date.now().toString(36)}`,
                            label,
                            address: addr.fullLabel,
                            workdaysPerWeek: days.length,
                            daysOfWeek: days,
                            morningTimeMode: destDraft.morningTimeMode,
                            targetArrivalTime: destDraft.targetArrivalTime || '08:30',
                            typicalDepartureTime: destDraft.typicalDepartureTime || '17:30',
                          };
                          const nextList = [...(workspace.commuteDestinations || []), nextDest];
                          if (demoRole) {
                            setWorkspace({ ...workspace, commuteDestinations: nextList });
                          } else {
                            await updateWorkspaceCommuteDestinations(workspace.id, nextList);
                          }
                          setDestDraft({
                            label: '',
                            address: '',
                            daysOfWeek: [...DEFAULT_WORKWEEK_DAYS],
                            morningTimeMode: 'arrive_by',
                            targetArrivalTime: '08:30',
                            typicalDepartureTime: '17:30',
                          });
                          setCommuteAutoSaveMsg(`Auto-saved destination "${label}"`);
                          window.setTimeout(() => setCommuteAutoSaveMsg(''), 4000);
                        }}
                      />
                      {commuteAutoSaveMsg && (
                        <div style={{ fontSize: '0.73rem', color: '#15803d', fontWeight: 600, marginTop: '3px' }}>
                          ✓ {commuteAutoSaveMsg}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Row 2: Days of Week + Morning Timing + Times + Add Button */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'flex-end' }}>
                    <div style={{ flex: '0 0 auto' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '3px' }}>
                        Days of Week ({destDraft.daysOfWeek.length}d/wk)
                      </label>
                      <WeekdaySelector
                        value={destDraft.daysOfWeek}
                        onChange={(days) => setDestDraft({ ...destDraft, daysOfWeek: days })}
                      />
                    </div>
                    <div style={{ flex: '1 1 175px', maxWidth: '220px' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '3px' }}>
                        Morning Timing
                      </label>
                      <select
                        className="hs-input"
                        value={destDraft.morningTimeMode}
                        onChange={(e) =>
                          setDestDraft({ ...destDraft, morningTimeMode: e.target.value as 'arrive_by' | 'leave_at' })
                        }
                      >
                        <option value="arrive_by">Arrive at location by</option>
                        <option value="leave_at">Leave home at</option>
                      </select>
                    </div>
                    <div style={{ flex: '0 1 140px' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '3px' }}>
                        {destDraft.morningTimeMode === 'leave_at' ? 'Leave Home Time' : 'Target Arrival Time'}
                      </label>
                      <input
                        type="time"
                        className="hs-input"
                        value={destDraft.targetArrivalTime}
                        onChange={(e) => setDestDraft({ ...destDraft, targetArrivalTime: e.target.value })}
                      />
                    </div>
                    <div style={{ flex: '0 1 140px' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '3px' }}>
                        Evening Departure
                      </label>
                      <input
                        type="time"
                        className="hs-input"
                        value={destDraft.typicalDepartureTime}
                        onChange={(e) => setDestDraft({ ...destDraft, typicalDepartureTime: e.target.value })}
                      />
                    </div>
                    <div style={{ flex: '0 0 auto', marginLeft: 'auto' }}>
                      <button
                        type="submit"
                        className="hs-btn-primary"
                        style={{ height: '38px', padding: '0 1.1rem', whiteSpace: 'nowrap' }}
                      >
                        <Plus size={15} /> Add Location
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>

            {/* Shortlisted Homes & Commutes Google Map */}
            {!demoRole && (
              <WorkspaceMapCard
                workspace={workspace}
                properties={properties}
                loading={loadingVisuals}
                warningText={visualsWarning}
                isLoanOfficer={isOwnerEmail}
                onRefresh={() => triggerVisualsRefresh(true)}
              />
            )}

            {/* Per-Property Commute Summary & Refresh */}
            <div className="hs-card">
              <h3 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem' }}>Monthly Commute Totals by Property</h3>
              {properties.length === 0 ? (
                <p style={{ color: '#64748b', fontSize: '0.85rem', margin: 0 }}>Add properties first to compare commutes.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {properties.map((p) => (
                    <div
                      key={p.id}
                      style={{
                        border: '1px solid #e2e8f0',
                        borderRadius: '12px',
                        padding: '0.85rem',
                        background: '#f8fafc',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <div>
                          <strong>{p.address}</strong>
                          <div style={{ fontSize: '0.8rem', color: '#0468E9', fontWeight: 700, marginTop: '2px' }}>
                            {p.commuteSummary && p.commuteSummary.totalMonthlyHours > 0
                              ? `${p.commuteSummary.totalMonthlyHours.toFixed(1)} hrs/mo (${Math.round(p.commuteSummary.totalAnnualHours)} hrs/yr · ${Math.round(p.commuteSummary.totalMonthlyMiles)} mi/mo)`
                              : 'No commute times calculated yet'}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="hs-btn-primary"
                            style={{ padding: '0.42rem 0.75rem', fontSize: '0.78rem' }}
                            disabled={routingPropId === p.id || (workspace.commuteDestinations?.length || 0) === 0}
                            onClick={() => handleAutoComputeCommute(p)}
                          >
                            <RefreshCw size={13} /> {routingPropId === p.id ? 'Calculating...' : 'Auto-Calculate Traffic'}
                          </button>
                          <button
                            type="button"
                            className="hs-btn-outline"
                            style={{ padding: '0.42rem 0.75rem', fontSize: '0.78rem' }}
                            disabled={(workspace.commuteDestinations?.length || 0) === 0}
                            onClick={() => openManualCommuteEditor(p)}
                          >
                            Edit Commute Times
                          </button>
                        </div>
                      </div>

                      {manualCommutePropId === p.id && (
                        <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px dashed #cbd5e1', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                          {(workspace.commuteDestinations || []).map((d) => (
                            <div
                              key={d.id}
                              style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr 1fr', gap: '0.45rem', alignItems: 'center' }}
                            >
                              <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>{d.label}</div>
                              <label style={{ fontSize: '0.7rem', color: '#475569' }}>
                                AM (min)
                                <input
                                  type="number"
                                  className="hs-input"
                                  style={{ padding: '0.35rem' }}
                                  value={manualMinutes[d.id]?.am ?? 0}
                                  onChange={(e) =>
                                    setManualMinutes((prev) => ({
                                      ...prev,
                                      [d.id]: { ...prev[d.id], am: Number(e.target.value) || 0 },
                                    }))
                                  }
                                />
                              </label>
                              <label style={{ fontSize: '0.7rem', color: '#475569' }}>
                                PM (min)
                                <input
                                  type="number"
                                  className="hs-input"
                                  style={{ padding: '0.35rem' }}
                                  value={manualMinutes[d.id]?.pm ?? 0}
                                  onChange={(e) =>
                                    setManualMinutes((prev) => ({
                                      ...prev,
                                      [d.id]: { ...prev[d.id], pm: Number(e.target.value) || 0 },
                                    }))
                                  }
                                />
                              </label>
                              <label style={{ fontSize: '0.7rem', color: '#475569' }}>
                                One-Way Mi
                                <input
                                  type="number"
                                  step="0.5"
                                  className="hs-input"
                                  style={{ padding: '0.35rem' }}
                                  value={manualMinutes[d.id]?.miles ?? 0}
                                  onChange={(e) =>
                                    setManualMinutes((prev) => ({
                                      ...prev,
                                      [d.id]: { ...prev[d.id], miles: Number(e.target.value) || 0 },
                                    }))
                                  }
                                />
                              </label>
                            </div>
                          ))}
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.4rem' }}>
                            <button type="button" className="hs-btn-outline" onClick={() => setManualCommutePropId(null)}>
                              Cancel
                            </button>
                            <button type="button" className="hs-btn-primary" onClick={() => handleSaveManualCommutes(p)}>
                              Save Commutes
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 4: LOAN PROGRAMS & REQUESTS ==================== */}
        {tab === 'programs' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Private Buyer Financial Summary (STRICTLY BUYER ONLY — NEVER RENDERED FOR AGENT) */}
            {role === 'buyer' && financials && effectiveTotals && (
              <div className="hs-card" style={{ borderLeft: '4px solid #16a34a' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.75rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Your Private Pre-Approval Profile</h3>
                  <span className="hs-pill hs-pill-green">
                    <Lock size={11} /> Visible Only to You &amp; Your Loan Officer
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.75rem' }}>
                  <div>
                    <div style={{ fontSize: '0.74rem', color: '#64748b' }}>Qualifying Monthly Income</div>
                    <strong style={{ fontSize: '1.05rem' }}>{fmt(effectiveTotals.qualifyingMonthlyIncome)}/mo</strong>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.74rem', color: '#64748b' }}>Existing Monthly Debts</div>
                    <strong style={{ fontSize: '1.05rem' }}>{fmt(effectiveTotals.activeMonthlyDebt)}/mo</strong>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.74rem', color: '#64748b' }}>Cash Avail for Down Pmt</div>
                    <strong style={{ fontSize: '1.05rem' }}>{fmt(effectiveTotals.availableFunds)}</strong>
                  </div>
                  {effectiveTotals.reserveEligibleRemainingAssets > 0 && (
                    <div>
                      <div style={{ fontSize: '0.74rem', color: '#64748b' }}>Reserve-Eligible Assets</div>
                      <strong style={{ fontSize: '1.05rem' }}>{fmt(effectiveTotals.reserveEligibleRemainingAssets)}</strong>
                    </div>
                  )}
                  {effectiveTotals.debtsToBePaidOffAtClosing > 0 && (
                    <div>
                      <div style={{ fontSize: '0.74rem', color: '#c2410c' }}>Other Debts to Pay Off</div>
                      <strong style={{ fontSize: '1.05rem', color: '#c2410c' }}>{fmt(effectiveTotals.debtsToBePaidOffAtClosing)}</strong>
                    </div>
                  )}
                  <div>
                    <div style={{ fontSize: '0.74rem', color: '#64748b' }}>Required Reserves (Prog A / B)</div>
                    <strong style={{ fontSize: '0.92rem' }}>
                      {financials.programAGuardrails.reservesMode === 'months_pitia'
                        ? `${financials.programAGuardrails.requiredReservesMonths} mo`
                        : fmt(financials.programAGuardrails.requiredReservesFixed)}
                      {' / '}
                      {financials.programBGuardrails.reservesMode === 'months_pitia'
                        ? `${financials.programBGuardrails.requiredReservesMonths} mo`
                        : fmt(financials.programBGuardrails.requiredReservesFixed)}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {/* Program A & B Terms Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.9rem' }}>
              {[
                { key: 'A', prog: workspace.programA, guard: role === 'buyer' ? financials?.programAGuardrails : null, color: '#0468E9' },
                { key: 'B', prog: workspace.programB, guard: role === 'buyer' ? financials?.programBGuardrails : null, color: '#060A2D' },
              ].map(({ key, prog, guard, color }) => (
                <div key={key} className="hs-card" style={{ borderTop: `4px solid ${color}` }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color }}>LOAN PROGRAM {key}</div>
                  <h3 style={{ margin: '2px 0 0.7rem', fontSize: '1.08rem' }}>{prog.label}</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem', fontSize: '0.84rem' }}>
                    <div>Type: <strong>{prog.loanType}</strong></div>
                    <div>Term: <strong>{Math.round(prog.loanTermMonths / 12)} Yr Fixed</strong></div>
                    <div>Down Payment: <strong>{formatDownPaymentLabel(prog)}</strong></div>
                    <div>
                      Est. Note Rate: <strong>{fmtPct3(prog.noteRate)}</strong>
                      {prog.noteRateUpdatedAt && (
                        <span style={{ display: 'block', fontSize: '0.72rem', color: '#64748b', fontWeight: 500 }}>
                          Rate as of {prog.noteRateUpdatedAt}
                        </span>
                      )}
                    </div>
                    <div>Lender Fees: <strong>{fmt(prog.closingCostSchedule?.lenderFees ?? 1295)}</strong></div>
                    <div>Discount Points: <strong>{fmtPct3(prog.closingCostSchedule?.originationPointsPct ?? 0)}</strong></div>
                    <div>
                      Impounds (Tax &amp; Ins):{' '}
                      <strong>
                        {prog.loanType === 'FHA' || prog.loanType === 'VA' || prog.includeImpounds !== false
                          ? 'Included'
                          : 'Waived'}
                      </strong>
                    </div>
                    <div>Seller Credit: <strong>{fmt(prog.sellerCredit)}</strong></div>
                  </div>
                  {guard && (
                    <div style={{ marginTop: '0.7rem', paddingTop: '0.6rem', borderTop: '1px dashed #e2e8f0', fontSize: '0.78rem', color: '#475569' }}>
                      <strong>DTI Guardrails:</strong> Caution &gt;{fmtPct3(guard.warnDti)} · Target ≤{fmtPct3(guard.targetMaxDti)} · Max {fmtPct3(guard.hardMaxDti)}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Option A Pre-Approval Request History */}
            <div className="hs-card">
              <h3 style={{ margin: '0 0 0.7rem', fontSize: '1.05rem' }}>
                Pre-Approval Letter Requests ({requests.length})
              </h3>
              {requests.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748b' }}>
                  No Pre-Approval Letter requests submitted yet. Tap <strong>Request Pre-Approval Letter</strong> on any shortlisted home when ready to make an offer.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  {requests.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '10px',
                        padding: '0.65rem 0.85rem',
                        flexWrap: 'wrap',
                        gap: '0.5rem',
                      }}
                    >
                      <div>
                        <strong>{r.propertyAddress}</strong> — {fmt(r.purchasePrice)} ({r.programLabel})
                        <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                          Requested by {r.requestedByName} on {new Date(r.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                      <span
                        className={`hs-pill ${
                          r.status === 'issued' ? 'hs-pill-green' : r.status === 'pending' ? 'hs-pill-amber' : 'hs-pill-slate'
                        }`}
                      >
                        {r.status === 'pending' ? 'Pending LO Review' : r.status.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Compliance & Licensing Footer */}
        <footer
          style={{
            marginTop: '2rem',
            paddingTop: '1rem',
            borderTop: '1px solid #e2e8f0',
            fontSize: '0.72rem',
            color: '#64748b',
            lineHeight: 1.5,
          }}
        >
          <p style={{ margin: '0 0 0.4rem' }}>
            <strong>Important Estimate Disclosure:</strong> Monthly PITIA, Cash-to-Close figures, qualification indicators, and commute estimates shown in HomeSearch are planning estimates only—not a Loan Estimate, formal credit decision, or commitment to lend. Final terms require full underwriting, property appraisal, title/HOA/tax verification, and rate lock.
          </p>
          <p style={{ margin: '0 0 0.35rem' }}>
            <strong>Rakesh Jain</strong>, Licensed Loan Officer (NMLS #240594 | CA DRE #01336748 | AZ 1050797 | FL LO121680 | UT 13917645 | WA MLO-240594) · 858-848-5653 · RJain@InsiderMtg.com
          </p>
          <p style={{ margin: '0 0 0.35rem' }}>
            <strong>David Sider</strong>, Managing Partner / Broker (NMLS #254108 | CA DRE #01193796) · 858-876-5363 · DSider@InsiderMtg.com
          </p>
          <p style={{ margin: 0 }}>
            <strong>C2 Financial Corporation dba Insider Mortgage</strong> (NMLS #135622 | CA DRE Broker #01821025 | CA DFPI CFLL #603L442 | AZ BK-2009362 | FL MLD2635 | UT 13748829 | WA MB135622) · 12230 El Camino Real #100, San Diego, CA 92130 · Equal Housing Opportunity
          </p>
        </footer>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="hs-bottom-nav" aria-label="HomeSearch navigation">
        <button type="button" className={tab === 'homes' ? 'active' : ''} onClick={() => setTab('homes')}>
          <Home size={19} />
          <span>Homes ({properties.length})</span>
        </button>
        <button type="button" className={tab === 'compare' ? 'active' : ''} onClick={() => setTab('compare')}>
          <Columns2 size={19} />
          <span>Compare ({selectedCount})</span>
        </button>
        <button type="button" className={tab === 'commutes' ? 'active' : ''} onClick={() => setTab('commutes')}>
          <MapPin size={19} />
          <span>Commutes</span>
        </button>
        <button type="button" className={tab === 'programs' ? 'active' : ''} onClick={() => setTab('programs')}>
          <SlidersHorizontal size={19} />
          <span>Programs</span>
        </button>
      </nav>

      {/* ==================== ADD / EDIT PROPERTY MODAL (Buyer, Agent & LO) ==================== */}
      {showAddProp && (
        <div
          className="hs-modal-backdrop"
          onClick={() => {
            setShowAddProp(false);
            setEditingProp(null);
          }}
        >
          <form className="hs-modal-sheet" onClick={(e) => e.stopPropagation()} onSubmit={handleAddProperty}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem' }}>
                {editingProp
                  ? `Edit Property — ${editingProp.address}`
                  : role === 'agent'
                  ? 'Add Property for Buyer'
                  : 'Add Property to Interest List'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddProp(false);
                  setEditingProp(null);
                }}
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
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
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    color: '#0c4a6e',
                    marginBottom: '4px',
                  }}
                >
                  <Link2 size={14} color="#0468E9" />
                  Paste Zillow / Redfin / Realtor / Paragon Link
                  <span style={{ fontWeight: 500, color: '#0369a1' }}>(auto-fills address)</span>
                </label>
                <input
                  className="hs-input"
                  style={{ background: '#ffffff', borderColor: '#93c5fd' }}
                  placeholder="Paste listing URL here (e.g. https://www.zillow.com/homedetails/...)"
                  value={propDraft.listingUrl}
                  onChange={(e) => handleListingUrlInput(e.target.value)}
                />
                {linkParseStatus && (
                  <div
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      marginTop: '5px',
                      color: linkParseStatus.tone === 'success' ? '#15803d' : '#0369a1',
                    }}
                  >
                    {linkParseStatus.tone === 'success' ? '✓ ' : 'ℹ '}
                    {linkParseStatus.text}
                  </div>
                )}
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>List Price ($) *</label>
                <NumericFormat
                  required
                  thousandSeparator=","
                  decimalScale={0}
                  allowNegative={false}
                  isAllowed={({ floatValue }) => floatValue === undefined || floatValue <= 99999999}
                  className="hs-input"
                  style={{ fontWeight: 700, fontSize: '1rem', borderColor: '#0468E9' }}
                  placeholder="MLS asking price"
                  value={propDraft.purchasePrice}
                  onValueChange={(vals) =>
                    setPropDraft({ ...propDraft, purchasePrice: vals.floatValue ?? '' })
                  }
                />
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Offer Price ($ opt.)</label>
                  {Number(propDraft.offerPrice) > 0 && (
                    <button
                      type="button"
                      onClick={() => setPropDraft({ ...propDraft, offerPrice: '' })}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        color: '#0468E9',
                        cursor: 'pointer',
                        textDecoration: 'underline',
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
                  className="hs-input"
                  style={{
                    fontWeight: 700,
                    fontSize: '1rem',
                    borderColor: Number(propDraft.offerPrice) > 0 ? '#15803d' : '#cbd5e1',
                  }}
                  placeholder="Defaults to List Price"
                  value={propDraft.offerPrice}
                  onValueChange={(vals) =>
                    setPropDraft({ ...propDraft, offerPrice: vals.floatValue ?? '' })
                  }
                />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                  Street Address * <span style={{ fontWeight: 500, color: '#0468E9' }}>(Assisted — auto-saves when selected)</span>
                </label>
                <AddressAutocompleteInput
                  className="hs-input"
                  required
                  placeholder="Start typing street address..."
                  value={propDraft.address}
                  onChangeText={(text) => setPropDraft({ ...propDraft, address: text })}
                  onSelectAddress={handleSelectAssistedPropertyAddress}
                />
                {autoSaveMsg && (
                  <div style={{ fontSize: '0.75rem', color: '#15803d', fontWeight: 600, marginTop: '4px' }}>
                    ✓ {autoSaveMsg}
                  </div>
                )}
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>City</label>
                <input
                  className="hs-input"
                  value={propDraft.city}
                  onChange={(e) => setPropDraft({ ...propDraft, city: e.target.value })}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '70px 1fr', gap: '0.45rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>State</label>
                  <input
                    className="hs-input"
                    value={propDraft.state}
                    onChange={(e) => setPropDraft({ ...propDraft, state: e.target.value.toUpperCase() })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>ZIP</label>
                  <input
                    className="hs-input"
                    placeholder=""
                    value={propDraft.zip}
                    onChange={(e) => {
                      const z = e.target.value;
                      const tax = suggestPropertyTaxRate(z, propDraft.state);
                      setPropDraft({
                        ...propDraft,
                        zip: z,
                        propertyTaxRate: z.replace(/\D/g, '').length === 5 ? tax.rate : propDraft.propertyTaxRate,
                      });
                    }}
                  />
                </div>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '2px' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                    Parcel Number (APN){' '}
                    <span style={{ fontWeight: 400, color: '#64748b' }}>(Auto-populates in supported counties)</span>
                  </label>
                  {(() => {
                    const taxLink = getCountyTaxLookupUrl(propDraft.parcelNumber, propDraft.state, propDraft.zip);
                    return taxLink ? (
                      <a
                        href={taxLink.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.75rem', fontWeight: 700, color: '#0468E9', textDecoration: 'underline' }}
                      >
                        <ExternalLink size={11} /> {taxLink.label} ↗
                      </a>
                    ) : null;
                  })()}
                </div>
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  <input
                    className="hs-input"
                    placeholder={lookingUpParcel ? 'Looking up APN...' : 'e.g., 122-386-14-00'}
                    value={propDraft.parcelNumber}
                    onChange={(e) => setPropDraft({ ...propDraft, parcelNumber: e.target.value })}
                  />
                  <button
                    type="button"
                    className="hs-btn-outline"
                    disabled={lookingUpParcel || !propDraft.address.trim()}
                    onClick={handleManualParcelLookup}
                    style={{ padding: '0.4rem 0.75rem', fontSize: '0.78rem', whiteSpace: 'nowrap' }}
                  >
                    {lookingUpParcel ? 'Looking up...' : 'Lookup APN'}
                  </button>
                </div>
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Monthly HOA ($)</label>
                <input
                  type="number"
                  className="hs-input"
                  value={propDraft.hoaDues}
                  onChange={(e) =>
                    setPropDraft({ ...propDraft, hoaDues: e.target.value === '' ? '' : Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: '6px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.82rem', fontWeight: 600, color: '#0f172a', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={propDraft.isAttachedCondo}
                    onChange={(e) => setPropDraft({ ...propDraft, isAttachedCondo: e.target.checked })}
                  />
                  Attached Condo (+$450 HOA cert fee)
                </label>
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Est. Tax Rate (%)</label>
                <input
                  type="number"
                  step="0.001"
                  className="hs-input"
                  value={propDraft.propertyTaxRate}
                  onChange={(e) =>
                    setPropDraft({
                      ...propDraft,
                      propertyTaxRate: e.target.value === '' ? '' : Number(e.target.value) || 0,
                    })
                  }
                />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Mello-Roos / CFD ($/mo)</label>
                <input
                  type="number"
                  className="hs-input"
                  value={propDraft.melloRoosMonthly}
                  onChange={(e) =>
                    setPropDraft({
                      ...propDraft,
                      melloRoosMonthly: e.target.value === '' ? '' : Number(e.target.value) || 0,
                    })
                  }
                />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Seller Credit Override ($ opt.)</label>
                <input
                  type="number"
                  className="hs-input"
                  placeholder="Default from program"
                  value={propDraft.sellerCreditOverride}
                  onChange={(e) =>
                    setPropDraft({
                      ...propDraft,
                      sellerCreditOverride: e.target.value === '' ? '' : Number(e.target.value) || 0,
                    })
                  }
                />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Annual Insurance ($ opt.)</label>
                <input
                  type="number"
                  className="hs-input"
                  placeholder="Auto 0.35% (higher in Fire Zone)"
                  value={propDraft.annualInsurance || ''}
                  onChange={(e) => setPropDraft({ ...propDraft, annualInsurance: Number(e.target.value) || 0 })}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Annual Flood Ins. ($ opt.)</label>
                <input
                  type="number"
                  className="hs-input"
                  placeholder="Auto $1,800 if FEMA A/AE/V"
                  value={propDraft.annualFloodInsurance || ''}
                  onChange={(e) => setPropDraft({ ...propDraft, annualFloodInsurance: Number(e.target.value) || 0 })}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.2fr', gap: '0.4rem' }}>
                <div>
                  <label style={{ fontSize: '0.74rem', fontWeight: 600 }}>Beds</label>
                  <input
                    type="number"
                    className="hs-input"
                    value={propDraft.beds}
                    onChange={(e) =>
                      setPropDraft({ ...propDraft, beds: e.target.value === '' ? '' : Number(e.target.value) || 0 })
                    }
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.74rem', fontWeight: 600 }}>Baths</label>
                  <input
                    type="number"
                    step="0.5"
                    className="hs-input"
                    value={propDraft.baths}
                    onChange={(e) =>
                      setPropDraft({ ...propDraft, baths: e.target.value === '' ? '' : Number(e.target.value) || 0 })
                    }
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.74rem', fontWeight: 600 }}>SqFt</label>
                  <input
                    type="number"
                    className="hs-input"
                    value={propDraft.sqft}
                    onChange={(e) =>
                      setPropDraft({ ...propDraft, sqft: e.target.value === '' ? '' : Number(e.target.value) || 0 })
                    }
                  />
                </div>
              </div>
              {!editingProp && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Initial Property Note (Optional)</label>
                  <textarea
                    rows={2}
                    className="hs-input"
                    placeholder={role === 'agent' ? 'e.g., Touring Saturday at 2 PM — seller motivated' : 'Likes, dislikes, questions...'}
                    value={propDraft.initialNote}
                    onChange={(e) => setPropDraft({ ...propDraft, initialNote: e.target.value })}
                  />
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '1rem' }}>
              <button
                type="button"
                className="hs-btn-outline"
                onClick={() => {
                  setShowAddProp(false);
                  setEditingProp(null);
                }}
              >
                Cancel
              </button>
              <button type="submit" className="hs-btn-primary">
                {editingProp ? 'Save Property Changes' : 'Save to Interest List'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== REQUEST PRE-APPROVAL LETTER MODAL (Option A) ==================== */}
      {reqModal && (
        <div className="hs-modal-backdrop" onClick={() => setReqModal(null)}>
          <form className="hs-modal-sheet" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmitPreApprovalRequest}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.12rem' }}>Request Pre-Approval Letter</h3>
              <button type="button" onClick={() => setReqModal(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <p style={{ margin: '0 0 0.85rem', fontSize: '0.84rem', color: '#475569' }}>
              Property: <strong>{reqModal.property.address}</strong>. Your request goes directly to Rakesh / Team Insider to verify numbers and issue an official Pre-Approval Letter PDF.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem', marginBottom: '0.85rem' }}>
              {(['A', 'B'] as const).map((k) => {
                const prog = k === 'A' ? workspace.programA : workspace.programB;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setReqModal({ ...reqModal, programKey: k })}
                    style={{
                      padding: '0.65rem',
                      borderRadius: '10px',
                      border: reqModal.programKey === k ? '2px solid #0468E9' : '1px solid #cbd5e1',
                      background: reqModal.programKey === k ? '#eff6ff' : '#fff',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0468E9' }}>PROGRAM {k}</div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>{prog.label}</div>
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Target Offer Price ($)</label>
                <NumericFormat
                  required
                  thousandSeparator=","
                  decimalScale={0}
                  allowNegative={false}
                  isAllowed={({ floatValue }) => floatValue === undefined || floatValue <= 99999999}
                  className="hs-input"
                  placeholder="950,000"
                  value={reqModal.offerPrice || ''}
                  onValueChange={(vals) =>
                    setReqModal({ ...reqModal, offerPrice: vals.floatValue || 0 })
                  }
                />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Note for Rakesh (Optional — contingency days, offer deadline, etc.)</label>
                <textarea
                  rows={3}
                  className="hs-input"
                  placeholder="e.g., Submitting offer by 5 PM today, hoping for 14-day loan contingency & 21-day close."
                  value={reqModal.note}
                  onChange={(e) => setReqModal({ ...reqModal, note: e.target.value })}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '1rem' }}>
              <button type="button" className="hs-btn-outline" onClick={() => setReqModal(null)}>
                Cancel
              </button>
              <button type="submit" disabled={reqSubmitting} className="hs-btn-primary">
                <FileText size={15} /> {reqSubmitting ? 'Sending...' : 'Send Request to Loan Officer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
