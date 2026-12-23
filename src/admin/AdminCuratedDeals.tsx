'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { NumericFormat } from 'react-number-format';
import AdminGuard from './AdminGuard';
import { useAdminAuth } from './AuthContext';
import {
  UnderwriteInputs,
  UnitInput,
  runUnderwriteModel,
} from '../../lib/financial-engine';
import {
  CURATOR_PRESETS,
  CuratedDealStatus,
  CuratorRole,
  FeaturedAgent,
  FeaturedDeal,
  getCuratorRoleBadge,
  resolveShortBrokerage,
} from '../../components/calculators/rental-analyzer/featuredDeals';
import { FeaturedDealCard } from '../../components/calculators/rental-analyzer/FeaturedInvestorPicks';
import { CuratedDealBanner } from '../../components/calculators/rental-analyzer/SummaryKpiCards';
import '../../components/calculators/rental-analyzer/rental-analyzer.css';
import {
  DEFAULT_UNDERWRITE_INPUTS,
  ImportedScenarioCandidate,
  SavedScenarioRecord,
  buildScenarioExportPayload,
  decodeScenarioShareLink,
  deleteCuratedDeal,
  fetchAllCuratedDeals,
  mergeWithDefaultInputs,
  parseImportedScenarioJson,
  readLocalSavedScenarios,
  reorderCuratedDeals,
  saveCuratedDeal,
  seedDefaultCuratedDeals,
  setCuratedDealStatus,
  slugifyDealId,
  triggerJsonDownload,
} from '../../components/calculators/rental-analyzer/curatedDealsService';
import { extractStreetAddress } from '../../components/calculators/rental-analyzer/stateDetector';

const currencyFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

interface CommaNumberInputProps {
  value: number;
  onChangeValue: (val: number) => void;
  decimalScale?: number;
  allowNegative?: boolean;
  max?: number;
  style?: React.CSSProperties;
  ariaLabel?: string;
}

function CommaNumberInput({
  value,
  onChangeValue,
  decimalScale = 0,
  allowNegative = false,
  max,
  style,
  ariaLabel,
}: CommaNumberInputProps) {
  return (
    <NumericFormat
      thousandSeparator=","
      decimalScale={decimalScale}
      allowNegative={allowNegative}
      value={value}
      aria-label={ariaLabel}
      style={{ ...styles.input, ...style }}
      onValueChange={(values, sourceInfo) => {
        if (sourceInfo.source !== 'event') return;
        let next = values.floatValue ?? 0;
        if (typeof max === 'number' && next > max) next = max;
        onChangeValue(next);
      }}
    />
  );
}

const ROLE_OPTIONS: { value: CuratorRole; label: string; hint: string }[] = [
  { value: 'partner-agent', label: 'Real Estate Agent', hint: 'Partner agent / brokerage' },
  { value: 'property-manager', label: 'Property Manager', hint: 'PM company / leasing partner' },
  { value: 'team', label: 'Team Insider', hint: 'David & Rakesh / Team Insider' },
  { value: 'other', label: 'Other Partner', hint: 'Custom role label' },
];

interface DealFormState {
  id: string;
  isNew: boolean;
  status: CuratedDealStatus;
  sortOrder: number;
  areaLabel: string;
  dealHighlight: string;
  listingUrl: string;
  agent: FeaturedAgent;
  inputs: UnderwriteInputs;
}

function makeBlankForm(nextOrder: number): DealFormState {
  return {
    id: '',
    isNew: true,
    status: 'active',
    sortOrder: nextOrder,
    areaLabel: '',
    dealHighlight: '',
    listingUrl: '',
    agent: {
      name: '',
      brokerage: '',
      shortBrokerage: '',
      curatorRole: 'partner-agent',
      curatorRoleLabel: '',
      photoUrl: '',
      phone: '',
      email: '',
    },
    inputs: {
      ...DEFAULT_UNDERWRITE_INPUTS,
      propertyAddress: '',
      listingUrl: '',
      propertyNotes: '',
      unitCount: 1,
      units: [{ id: 'unit-1', label: 'Unit 1', monthlyRent: 0 }],
      purchasePrice: 0,
      closingCosts: 0,
      makeReadyCost: 0,
      monthlyHoa: 0,
      monthlyMaintenance: 0,
    },
  };
}

function dealToForm(deal: FeaturedDeal): DealFormState {
  const merged = mergeWithDefaultInputs({
    ...deal.inputs,
    listingUrl: deal.listingUrl ?? deal.inputs.listingUrl ?? '',
  });
  return {
    id: deal.id,
    isNew: false,
    status: deal.status === 'archived' ? 'archived' : 'active',
    sortOrder: deal.sortOrder ?? 0,
    areaLabel: deal.areaLabel || '',
    dealHighlight: deal.dealHighlight || '',
    listingUrl: deal.listingUrl || merged.listingUrl || '',
    agent: {
      name: deal.agent.name || '',
      brokerage: deal.agent.brokerage || '',
      shortBrokerage: resolveShortBrokerage(deal.agent),
      curatorRole: deal.agent.curatorRole || 'partner-agent',
      curatorRoleLabel: deal.agent.curatorRoleLabel || '',
      photoUrl: deal.agent.photoUrl || '',
      phone: deal.agent.phone || '',
      email: deal.agent.email || '',
    },
    inputs: merged,
  };
}

function getUnitBadge(count: 1 | 2 | 3 | 4): string {
  return `${count} Unit`;
}

function computeCardMetrics(inputs: UnderwriteInputs) {
  const summary = runUnderwriteModel(inputs);
  const basis = (inputs.purchasePrice || 0) + (inputs.makeReadyCost || 0);
  const rentFactor = basis > 0 ? (summary.totalMonthlyRent / basis) * 100 : 0;
  const capRate = basis > 0 ? (summary.year1Noi / basis) * 100 : 0;
  const cocPct =
    summary.initialCashInvested > 0
      ? (summary.year1CashFlow / summary.initialCashInvested) * 100
      : 0;
  const monthlyTax = ((inputs.purchasePrice || 0) * (inputs.propertyTaxRate || 0)) / 12;
  const monthlyIns = ((inputs.purchasePrice || 0) * (inputs.insuranceRate || 0)) / 12;
  const pitia = summary.monthlyPmt + monthlyTax + monthlyIns + (inputs.monthlyHoa || 0);
  const dscr = pitia > 0 ? summary.totalMonthlyRent / pitia : 0;
  return { summary, rentFactor, capRate, cocPct, dscr };
}

const styles = {
  page: {
    maxWidth: '1120px',
    margin: '0 auto',
    padding: '1rem 1rem 3rem',
  } as React.CSSProperties,
  card: {
    background: '#FFFFFF',
    borderRadius: '14px',
    border: '1px solid #E2E8F0',
    boxShadow: '0 4px 16px rgba(6, 10, 45, 0.06)',
    padding: '1rem 1.25rem',
  } as React.CSSProperties,
  sectionTitle: {
    margin: '0 0 0.2rem',
    fontSize: '1.02rem',
    fontWeight: 800,
    color: '#060A2D',
  } as React.CSSProperties,
  sectionSub: {
    margin: '0 0 0.7rem',
    fontSize: '0.82rem',
    color: '#64748B',
    lineHeight: 1.45,
  } as React.CSSProperties,
  label: {
    display: 'block',
    fontSize: '0.76rem',
    fontWeight: 700,
    color: '#334155',
    marginBottom: '0.22rem',
  } as React.CSSProperties,
  input: {
    width: '100%',
    padding: '0.48rem 0.65rem',
    borderRadius: '8px',
    border: '1px solid #CBD5E1',
    fontSize: '0.88rem',
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    boxSizing: 'border-box',
  } as React.CSSProperties,
  btnPrimary: {
    padding: '0.6rem 1.15rem',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#060A2D',
    color: '#FFFFFF',
    fontWeight: 700,
    fontSize: '0.86rem',
    cursor: 'pointer',
  } as React.CSSProperties,
  btnGold: {
    padding: '0.6rem 1.15rem',
    borderRadius: '8px',
    border: 'none',
    backgroundColor: '#EFB51E',
    color: '#060A2D',
    fontWeight: 800,
    fontSize: '0.86rem',
    cursor: 'pointer',
  } as React.CSSProperties,
  btnOutline: {
    padding: '0.52rem 0.9rem',
    borderRadius: '8px',
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#1E293B',
    fontWeight: 700,
    fontSize: '0.82rem',
    cursor: 'pointer',
  } as React.CSSProperties,
  btnDanger: {
    padding: '0.52rem 0.9rem',
    borderRadius: '8px',
    border: '1px solid #FCA5A5',
    backgroundColor: '#FEF2F2',
    color: '#B91C1C',
    fontWeight: 700,
    fontSize: '0.82rem',
    cursor: 'pointer',
  } as React.CSSProperties,
};

function CuratedDealsManager() {
  const { profile } = useAdminAuth();
  const [deals, setDeals] = useState<FeaturedDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // List filters
  const [filterTab, setFilterTab] = useState<'active' | 'archived' | 'all'>('active');
  const [searchQuery, setSearchQuery] = useState('');

  // Transfer from local computer panel
  const [transferTab, setTransferTab] = useState<'device' | 'file' | 'link'>('device');
  const [localScenarios, setLocalScenarios] = useState<SavedScenarioRecord[]>([]);
  const [selectedLocalScenarioId, setSelectedLocalScenarioId] = useState('');
  const [shareLinkInput, setShareLinkInput] = useState('');
  const [transferError, setTransferError] = useState('');
  const [fileCandidates, setFileCandidates] = useState<ImportedScenarioCandidate[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Editor state
  const [editingForm, setEditingForm] = useState<DealFormState | null>(null);
  const [importBanner, setImportBanner] = useState('');
  const [saving, setSaving] = useState(false);
  const [showWhatIf, setShowWhatIf] = useState(false);

  const refreshLocalScenarios = useCallback(() => {
    const list = readLocalSavedScenarios();
    setLocalScenarios(list);
    setSelectedLocalScenarioId((prev) =>
      prev && list.some((s) => s.id === prev) ? prev : list[0]?.id || ''
    );
  }, []);

  const loadDeals = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const list = await fetchAllCuratedDeals();
      setDeals(list);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setErrorMsg(
        `Could not load curated deals from Firestore (${message}). Make sure updated firestore.rules are deployed.`
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDeals();
    refreshLocalScenarios();
  }, [loadDeals, refreshLocalScenarios]);

  const activeDeals = useMemo(
    () => deals.filter((d) => d.status !== 'archived'),
    [deals]
  );
  const activeCount = activeDeals.length;
  const archivedCount = useMemo(
    () => deals.filter((d) => d.status === 'archived').length,
    [deals]
  );

  // Previously used external curators (agents / PMs) for 1-click reuse
  const savedExternalCurators = useMemo<FeaturedAgent[]>(() => {
    const seen = new Map<string, FeaturedAgent>();
    for (const d of deals) {
      if (d.agent.curatorRole === 'team') continue;
      const key = `${d.agent.name.toLowerCase()}|${(d.agent.brokerage || '').toLowerCase()}`;
      if (!seen.has(key) && d.agent.name.trim()) {
        seen.set(key, d.agent);
      }
    }
    return Array.from(seen.values());
  }, [deals]);

  const filteredDeals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deals.filter((d) => {
      const isArchived = d.status === 'archived';
      if (filterTab === 'active' && isArchived) return false;
      if (filterTab === 'archived' && !isArchived) return false;
      if (!q) return true;
      const hay = [
        d.inputs.propertyAddress,
        d.areaLabel,
        d.agent.name,
        d.agent.brokerage,
        d.dealHighlight,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [deals, filterTab, searchQuery]);

  const nextSortOrder = useMemo(() => {
    if (activeDeals.length === 0) return 1;
    return activeDeals.length + 1;
  }, [activeDeals]);

  const openImportedScenarioInEditor = (
    inputs: UnderwriteInputs,
    sourceDescription: string,
    dealMeta?: ImportedScenarioCandidate['dealMeta']
  ) => {
    const blank = makeBlankForm(nextSortOrder);
    const mergedInputs = mergeWithDefaultInputs(inputs);
    const nextForm: DealFormState = {
      ...blank,
      areaLabel: dealMeta?.areaLabel || '',
      dealHighlight: dealMeta?.dealHighlight || '',
      listingUrl: dealMeta?.listingUrl || mergedInputs.listingUrl || '',
      agent: dealMeta?.agent?.name
        ? {
            name: dealMeta.agent.name,
            brokerage: dealMeta.agent.brokerage || '',
            shortBrokerage: dealMeta.agent.shortBrokerage || '',
            curatorRole: dealMeta.agent.curatorRole || 'partner-agent',
            curatorRoleLabel: dealMeta.agent.curatorRoleLabel || '',
            photoUrl: dealMeta.agent.photoUrl || '',
            phone: dealMeta.agent.phone || '',
            email: dealMeta.agent.email || '',
          }
        : blank.agent,
      inputs: mergedInputs,
    };
    setEditingForm(nextForm);
    setShowWhatIf(Boolean(mergedInputs.refiEnabled || mergedInputs.aduEnabled));
    setImportBanner(
      `Imported "${extractStreetAddress(mergedInputs.propertyAddress) || 'Scenario'}" from ${sourceDescription}. Define who curated this deal below, then click Save & Publish.`
    );
    setTransferError('');
    setFileCandidates([]);
    setStatusMsg('');
  };

  const handleImportShareLink = () => {
    setTransferError('');
    const decoded = decodeScenarioShareLink(shareLinkInput);
    if (!decoded) {
      setTransferError(
        'Could not decode that link. Paste a Rental Analyzer share URL containing "?s=..." (from Email Scenarios).'
      );
      return;
    }
    const merged = mergeWithDefaultInputs(decoded);
    setShareLinkInput('');
    openImportedScenarioInEditor(merged, 'Share Link');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setTransferError('');
    setFileCandidates([]);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const candidates = parseImportedScenarioJson(text);
      if (candidates.length === 0) {
        setTransferError(
          'No valid rental scenario found in that JSON file. Export a scenario using the ⬇ button on the Rental Analyzer.'
        );
        return;
      }
      if (candidates.length === 1) {
        openImportedScenarioInEditor(
          candidates[0].inputs,
          `file "${file.name}"`,
          candidates[0].dealMeta
        );
      } else {
        setFileCandidates(candidates);
      }
    } catch {
      setTransferError('That file is not valid JSON. Please upload a .json scenario file.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSeedStarters = async () => {
    setBusyId('seed');
    setErrorMsg('');
    try {
      await seedDefaultCuratedDeals(profile.email);
      setStatusMsg('Loaded the 3 starter curated deals into Firestore. You can now edit, reorder, archive, or delete them.');
      await loadDeals();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to seed starter deals.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleArchive = async (deal: FeaturedDeal) => {
    const nextStatus: CuratedDealStatus =
      deal.status === 'archived' ? 'active' : 'archived';
    setBusyId(deal.id);
    setErrorMsg('');
    try {
      await setCuratedDealStatus(deal.id, nextStatus, profile.email);
      setStatusMsg(
        nextStatus === 'archived'
          ? `Archived "${extractStreetAddress(deal.inputs.propertyAddress)}". It is saved in the portal and hidden from the Rental Analyzer.`
          : `Restored "${extractStreetAddress(deal.inputs.propertyAddress)}" to Active — now visible on the Rental Analyzer.`
      );
      await loadDeals();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update deal status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (deal: FeaturedDeal) => {
    const label = extractStreetAddress(deal.inputs.propertyAddress) || deal.id;
    if (
      !window.confirm(
        `Permanently delete "${label}"?\n\nIf you want to keep it saved without showing it on the analyzer, choose Archive instead.`
      )
    ) {
      return;
    }
    setBusyId(deal.id);
    setErrorMsg('');
    try {
      await deleteCuratedDeal(deal.id);
      setStatusMsg(`Deleted "${label}".`);
      await loadDeals();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete deal.');
    } finally {
      setBusyId(null);
    }
  };

  const handleJumpPosition = async (deal: FeaturedDeal, newPosition1Based: number) => {
    const currentIdx = activeDeals.findIndex((d) => d.id === deal.id);
    const targetIdx = Math.max(0, Math.min(activeDeals.length - 1, newPosition1Based - 1));
    if (currentIdx === -1 || currentIdx === targetIdx) return;

    const reordered = [...activeDeals];
    const [moved] = reordered.splice(currentIdx, 1);
    reordered.splice(targetIdx, 0, moved);

    setBusyId(deal.id);
    setErrorMsg('');
    try {
      await reorderCuratedDeals(reordered, profile.email);
      setStatusMsg(
        `Moved "${extractStreetAddress(deal.inputs.propertyAddress) || deal.id}" to position #${targetIdx + 1}.`
      );
      await loadDeals();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not reorder deals.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEditor = async (overrideStatus?: CuratedDealStatus) => {
    if (!editingForm) return;
    setErrorMsg('');

    const address = editingForm.inputs.propertyAddress.trim();
    if (!address) {
      setErrorMsg('Please enter a Property Address before saving.');
      return;
    }
    if (!editingForm.agent.name.trim()) {
      setErrorMsg('Please enter the Curator Name (who this deal is curated from).');
      return;
    }

    const finalStatus = overrideStatus || editingForm.status;
    let dealId = editingForm.id.trim();
    if (!dealId) {
      const baseSlug = slugifyDealId(extractStreetAddress(address) || address);
      const exists = deals.some((d) => d.id === baseSlug);
      dealId = exists ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
    }

    const toSave: FeaturedDeal = {
      id: dealId,
      buttonLabel: `${extractStreetAddress(address)} · ${editingForm.agent.name.trim()}`,
      areaLabel: editingForm.areaLabel.trim() || undefined,
      dealHighlight: editingForm.dealHighlight.trim() || undefined,
      listingUrl: editingForm.listingUrl.trim() || undefined,
      status: finalStatus,
      sortOrder: editingForm.sortOrder,
      agent: {
        name: editingForm.agent.name.trim(),
        brokerage: editingForm.agent.brokerage?.trim() || undefined,
        shortBrokerage: editingForm.agent.shortBrokerage?.trim() || undefined,
        curatorRole: editingForm.agent.curatorRole || 'partner-agent',
        curatorRoleLabel:
          editingForm.agent.curatorRole === 'other'
            ? editingForm.agent.curatorRoleLabel?.trim() || undefined
            : undefined,
        photoUrl: editingForm.agent.photoUrl?.trim() || undefined,
        phone: editingForm.agent.phone.trim(),
        email: editingForm.agent.email.trim(),
      },
      inputs: {
        ...editingForm.inputs,
        propertyAddress: address,
        listingUrl: editingForm.listingUrl.trim(),
      },
    };

    setSaving(true);
    try {
      await saveCuratedDeal(toSave, profile.email);
      setStatusMsg(
        finalStatus === 'active'
          ? `Saved & published "${extractStreetAddress(address)}" — it is now live on the Rental Property Analyzer.`
          : `Saved "${extractStreetAddress(address)}" as Archived (stored in portal, hidden from the analyzer).`
      );
      setEditingForm(null);
      setImportBanner('');
      setFilterTab(finalStatus === 'archived' ? 'archived' : 'active');
      await loadDeals();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save curated deal.');
    } finally {
      setSaving(false);
    }
  };

  // Helpers to update editor form state cleanly
  const patchForm = (patch: Partial<DealFormState>) => {
    setEditingForm((prev) => (prev ? { ...prev, ...patch } : prev));
  };
  const patchAgent = (patch: Partial<FeaturedAgent>) => {
    setEditingForm((prev) =>
      prev ? { ...prev, agent: { ...prev.agent, ...patch } } : prev
    );
  };
  const patchInputs = (patch: Partial<UnderwriteInputs>) => {
    setEditingForm((prev) =>
      prev ? { ...prev, inputs: { ...prev.inputs, ...patch } } : prev
    );
  };
  const handleEditorUnitCountChange = (count: 1 | 2 | 3 | 4) => {
    setEditingForm((prev) => {
      if (!prev) return prev;
      const existing = prev.inputs.units || [];
      const nextUnits: UnitInput[] = [];
      for (let i = 0; i < count; i++) {
        nextUnits.push(
          existing[i] || { id: `unit-${i + 1}`, label: `Unit ${i + 1}`, monthlyRent: 0 }
        );
      }
      return {
        ...prev,
        inputs: {
          ...prev.inputs,
          unitCount: count,
          units: nextUnits,
        },
      };
    });
  };
  const handleEditorUnitChange = (index: number, patch: Partial<UnitInput>) => {
    setEditingForm((prev) => {
      if (!prev) return prev;
      const nextUnits = prev.inputs.units.map((u, i) =>
        i === index ? { ...u, ...patch } : u
      );
      return { ...prev, inputs: { ...prev.inputs, units: nextUnits } };
    });
  };

  // ---------------------------------------------------------------------------
  // EDITOR VIEW
  // ---------------------------------------------------------------------------
  if (editingForm) {
    const previewDeal: FeaturedDeal = {
      id: editingForm.id || 'preview',
      buttonLabel: `${extractStreetAddress(editingForm.inputs.propertyAddress) || 'Untitled Property'} · ${editingForm.agent.name || 'Curator'}`,
      areaLabel: editingForm.areaLabel.trim() || undefined,
      dealHighlight: editingForm.dealHighlight.trim() || undefined,
      listingUrl: editingForm.listingUrl.trim() || undefined,
      status: editingForm.status,
      agent: editingForm.agent,
      inputs: editingForm.inputs,
    };

    return (
      <div style={styles.page}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
            marginBottom: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setEditingForm(null);
                setImportBanner('');
                setErrorMsg('');
              }}
              style={{ ...styles.btnOutline, padding: '0.42rem 0.75rem' }}
            >
              ← Back
            </button>
            <h1 style={{ margin: 0, color: '#060A2D', fontSize: '1.45rem', lineHeight: 1.2 }}>
              {editingForm.isNew ? 'New Curated Deal' : 'Edit Curated Deal'}
            </h1>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveEditor('archived')}
              style={styles.btnOutline}
            >
              {saving ? 'Saving…' : 'Save as Archived'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveEditor('active')}
              style={styles.btnGold}
            >
              {saving ? 'Saving…' : 'Save & Publish to Analyzer'}
            </button>
          </div>
        </div>

        {importBanner && (
          <div
            style={{
              background: '#EFF6FF',
              border: '1px solid #93C5FD',
              color: '#1E3A8A',
              padding: '0.85rem 1rem',
              borderRadius: '10px',
              marginBottom: '1rem',
              fontSize: '0.88rem',
              fontWeight: 600,
            }}
          >
            ✓ {importBanner}
          </div>
        )}

        {errorMsg && (
          <div
            style={{
              background: '#FEF2F2',
              border: '1px solid #FCA5A5',
              color: '#991B1B',
              padding: '0.85rem 1rem',
              borderRadius: '10px',
              marginBottom: '1rem',
              fontSize: '0.88rem',
              fontWeight: 600,
            }}
          >
            {errorMsg}
          </div>
        )}

        {/* Sticky Live Public Card + Navy Deal Banner Preview */}
        <div
          style={{
            position: 'sticky',
            top: '82px',
            zIndex: 40,
            backgroundColor: '#FEF9C3',
            borderRadius: '12px',
            padding: '0.75rem 1.05rem',
            marginBottom: '0.95rem',
            border: '1.5px solid #EAB308',
            boxShadow: '0 6px 20px rgba(161, 98, 7, 0.14)',
            display: 'flex',
            alignItems: 'stretch',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <FeaturedDealCard
            deal={previewDeal}
            baseInputs={DEFAULT_UNDERWRITE_INPUTS}
            previewMode
          />

          <div
            style={{
              flex: '1 1 360px',
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  color: '#0468E9',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                }}
              >
                Live Analyzer Card &amp; Banner Preview
              </span>
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  padding: '0.12rem 0.5rem',
                  borderRadius: '999px',
                  backgroundColor: editingForm.status === 'active' ? '#DCFCE7' : '#E2E8F0',
                  color: editingForm.status === 'active' ? '#166534' : '#475569',
                }}
              >
                {editingForm.status === 'active' ? 'Will Show Publicly' : 'Archived (Hidden)'}
              </span>
            </div>

            <div
              style={{
                background: 'linear-gradient(135deg, #060A2D 0%, #0C1764 100%)',
                borderRadius: '12px',
                padding: '0.75rem 0.9rem',
                color: '#FFFFFF',
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: '0.45rem',
              }}
            >
              <div
                style={{
                  fontSize: '1.05rem',
                  fontWeight: 800,
                  color: '#FFFFFF',
                  lineHeight: 1.2,
                }}
              >
                {editingForm.inputs.propertyAddress || 'Subject Investment Property'}
              </div>
              <CuratedDealBanner
                featuredDeal={previewDeal}
                propertyAddress={editingForm.inputs.propertyAddress}
                compact
              />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {/* SECTION 1: CURATED FROM */}
          <div style={styles.card}>
            <h2 style={styles.sectionTitle}>1. Curated From (Agent, Property Manager, or Team)</h2>
            <p style={styles.sectionSub}>
              Define who brought or curated this deal. Their name, role badge, company, and contact info will appear on the Featured Investor Picks card and inside the deal banner.
            </p>

            {/* Quick-fill presets */}
            <div
              style={{
                marginBottom: '0.9rem',
                padding: '0.65rem 0.85rem',
                borderRadius: '10px',
                backgroundColor: '#EFF6FF',
                border: '1px solid #BFDBFE',
                borderLeft: '4px solid #0468E9',
              }}
            >
              <div
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  color: '#0468E9',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  marginBottom: '0.45rem',
                }}
              >
                Quick-Fill Presets · Click to Auto-Fill Curator
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {Object.entries(CURATOR_PRESETS).map(([key, preset]) => {
                  const isSelected =
                    editingForm.agent.name.trim().toLowerCase() ===
                    preset.name.toLowerCase();
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => patchAgent({ ...preset, curatorRoleLabel: '' })}
                      style={{
                        padding: '0.35rem 0.78rem',
                        borderRadius: '999px',
                        border: '1.5px solid #0468E9',
                        backgroundColor: isSelected ? '#0468E9' : '#FFFFFF',
                        color: isSelected ? '#FFFFFF' : '#0468E9',
                        fontSize: '0.78rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {preset.name} (Team)
                    </button>
                  );
                })}
                {savedExternalCurators.map((c, idx) => {
                  const isSelected =
                    editingForm.agent.name.trim().toLowerCase() ===
                    c.name.trim().toLowerCase();
                  return (
                    <button
                      key={`${c.name}-${idx}`}
                      type="button"
                      onClick={() => patchAgent({ ...c })}
                      style={{
                        padding: '0.35rem 0.78rem',
                        borderRadius: '999px',
                        border: '1.5px solid #0468E9',
                        backgroundColor: isSelected ? '#0468E9' : '#FFFFFF',
                        color: isSelected ? '#FFFFFF' : '#0468E9',
                        fontSize: '0.78rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      {c.name}
                      {getCuratorRoleBadge(c) ? ` (${getCuratorRoleBadge(c)})` : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Role Selector */}
            <div style={{ marginBottom: '1rem' }}>
              <div style={{ ...styles.label, marginBottom: '0.4rem' }}>Curator Type *</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.55rem' }}>
                {ROLE_OPTIONS.map((opt) => {
                  const selected = (editingForm.agent.curatorRole || 'partner-agent') === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => patchAgent({ curatorRole: opt.value })}
                      style={{
                        textAlign: 'left',
                        padding: '0.6rem 0.8rem',
                        borderRadius: '10px',
                        border: selected ? '2px solid #060A2D' : '1px solid #CBD5E1',
                        backgroundColor: selected ? '#EFF6FF' : '#FFFFFF',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#060A2D' }}>
                        {opt.label}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#64748B', marginTop: '0.1rem' }}>
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.9rem' }}>
              <div>
                <label style={styles.label}>Curator Full Name *</label>
                <input
                  style={styles.input}
                  placeholder="e.g., Sarah Johnson"
                  value={editingForm.agent.name}
                  onChange={(e) => patchAgent({ name: e.target.value })}
                />
              </div>

              {editingForm.agent.curatorRole === 'other' && (
                <div>
                  <label style={styles.label}>Custom Role Label</label>
                  <input
                    style={styles.input}
                    placeholder="e.g., Investor Partner, Wholesaler"
                    value={editingForm.agent.curatorRoleLabel || ''}
                    onChange={(e) => patchAgent({ curatorRoleLabel: e.target.value })}
                  />
                </div>
              )}

              <div>
                <label style={styles.label}>Brokerage / Management Company</label>
                <input
                  style={styles.input}
                  placeholder="e.g., Compass · DRE #01999999 or Pacific PM"
                  value={editingForm.agent.brokerage || ''}
                  onChange={(e) => patchAgent({ brokerage: e.target.value })}
                />
              </div>

              <div>
                <label style={styles.label}>Short Company Label (on Card)</label>
                <input
                  style={styles.input}
                  placeholder="Optional (auto-uses text before ·)"
                  value={editingForm.agent.shortBrokerage || ''}
                  onChange={(e) => patchAgent({ shortBrokerage: e.target.value })}
                />
              </div>

              <div>
                <label style={styles.label}>Phone</label>
                <input
                  style={styles.input}
                  placeholder="(858) 555-0199"
                  value={editingForm.agent.phone}
                  onChange={(e) => patchAgent({ phone: e.target.value })}
                />
              </div>

              <div>
                <label style={styles.label}>Email</label>
                <input
                  style={styles.input}
                  type="email"
                  placeholder="agent@brokerage.com"
                  value={editingForm.agent.email}
                  onChange={(e) => patchAgent({ email: e.target.value })}
                />
              </div>

              <div>
                <label style={styles.label}>Photo URL (Optional)</label>
                <input
                  style={styles.input}
                  placeholder="https://... (leave blank for initials)"
                  value={editingForm.agent.photoUrl || ''}
                  onChange={(e) => patchAgent({ photoUrl: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* SECTION 2: COMBINED PROPERTY DETAILS, PRESENTATION & UNIT RENTS */}
          <div style={styles.card}>
            <h2 style={styles.sectionTitle}>2. Property Details, Presentation &amp; Unit Rents</h2>
            <p style={styles.sectionSub}>
              Enter the property address, unit rents, visibility, and investor notes.
            </p>

            {/* Row 1: Property Address (top), Area Subtitle, Number of Units */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '0.75rem',
                marginBottom: '0.75rem',
              }}
            >
              <div style={{ gridColumn: 'span 2' }}>
                <label style={styles.label}>Property Address / Title *</label>
                <input
                  style={styles.input}
                  placeholder="e.g., 4911 Campanile Dr, San Diego, CA 92115"
                  value={editingForm.inputs.propertyAddress}
                  onChange={(e) => patchInputs({ propertyAddress: e.target.value })}
                />
              </div>
              <div>
                <label style={styles.label}>Area / Market Subtitle</label>
                <input
                  style={styles.input}
                  placeholder="e.g., San Diego, CA 92115 (SDSU)"
                  value={editingForm.areaLabel}
                  onChange={(e) => patchForm({ areaLabel: e.target.value })}
                />
              </div>
              <div>
                <label style={styles.label}>Number of Units</label>
                <select
                  style={styles.input}
                  value={editingForm.inputs.unitCount}
                  onChange={(e) =>
                    handleEditorUnitCountChange(Number(e.target.value) as 1 | 2 | 3 | 4)
                  }
                >
                  <option value={1}>1 Unit</option>
                  <option value={2}>2 Unit</option>
                  <option value={3}>3 Unit</option>
                  <option value={4}>4 Unit</option>
                </select>
              </div>
            </div>

            {/* Row 2: Visibility Status, Listing URL, Display Order */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '0.75rem',
                marginBottom: '0.85rem',
              }}
            >
              <div>
                <label style={styles.label}>Visibility Status</label>
                <select
                  style={styles.input}
                  value={editingForm.status}
                  onChange={(e) =>
                    patchForm({ status: e.target.value as CuratedDealStatus })
                  }
                >
                  <option value="active">Active — Show on Rental Analyzer</option>
                  <option value="archived">Archived — Save in Portal, Don&apos;t Show</option>
                </select>
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                <label style={styles.label}>Listing URL (Zillow / Redfin / MLS)</label>
                <input
                  style={styles.input}
                  placeholder="https://www.zillow.com/..."
                  value={editingForm.listingUrl}
                  onChange={(e) => patchForm({ listingUrl: e.target.value })}
                />
              </div>
              <div>
                <label style={styles.label}>Display Order (Lower first)</label>
                <CommaNumberInput
                  value={editingForm.sortOrder}
                  onChangeValue={(v) => patchForm({ sortOrder: Math.round(v) })}
                  ariaLabel="Display Order"
                />
              </div>
            </div>

            {/* Row 3: Compact Unit Rent Schedule (40-char max description, 2 units/row on desktop) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
                gap: '0.5rem 1rem',
                marginBottom: '0.85rem',
                padding: '0.65rem 0.75rem',
                borderRadius: '10px',
                backgroundColor: '#F8FAFC',
                border: '1px solid #E2E8F0',
              }}
            >
              {editingForm.inputs.units.map((u, idx) => (
                <div
                  key={u.id || idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  <label
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      color: '#334155',
                      minWidth: '42px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Unit {idx + 1}
                  </label>
                  <input
                    style={{ ...styles.input, flex: '1 1 180px', maxWidth: '300px', width: 'auto' }}
                    aria-label={`Unit ${idx + 1} Description`}
                    placeholder="e.g., 3br / 2ba (max 40 chars)"
                    maxLength={40}
                    value={u.label}
                    onChange={(e) => handleEditorUnitChange(idx, { label: e.target.value })}
                  />
                  <label
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      color: '#334155',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Monthly Rent ($)
                  </label>
                  <CommaNumberInput
                    value={u.monthlyRent}
                    max={99999}
                    ariaLabel={`Unit ${idx + 1} Monthly Rent`}
                    style={{ width: '92px', textAlign: 'right', flex: '0 0 92px' }}
                    onChangeValue={(v) =>
                      handleEditorUnitChange(idx, { monthlyRent: Math.round(v) })
                    }
                  />
                </div>
              ))}
            </div>

            {/* Row 4: Deal Highlight & Property Notes side-by-side */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: '0.85rem',
              }}
            >
              <div>
                <label style={styles.label}>Deal Highlight / Investor Pitch (Shown in Banner)</label>
                <textarea
                  style={{ ...styles.input, minHeight: '64px', resize: 'vertical' }}
                  placeholder="e.g., Turnkey SDSU student rental generating $6,250/mo gross rent with strong tenant demand."
                  value={editingForm.dealHighlight}
                  onChange={(e) => patchForm({ dealHighlight: e.target.value })}
                />
              </div>
              <div>
                <label style={styles.label}>Property Notes (Optional)</label>
                <textarea
                  style={{ ...styles.input, minHeight: '64px', resize: 'vertical' }}
                  placeholder="Any notes from the scenario..."
                  value={editingForm.inputs.propertyNotes || ''}
                  onChange={(e) => patchInputs({ propertyNotes: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* SECTION 3: FINANCING & OPERATING ASSUMPTIONS */}
          <div style={styles.card}>
            <h2 style={styles.sectionTitle}>3. Financing &amp; Operating Assumptions</h2>
            <p style={styles.sectionSub}>
              Percentages below are entered as standard percentages (e.g. 25 for 25%, 7.5 for 7.5%).
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.75rem' }}>
              <div>
                <label style={styles.label}>Purchase Price ($)</label>
                <CommaNumberInput
                  value={editingForm.inputs.purchasePrice}
                  onChangeValue={(v) => patchInputs({ purchasePrice: Math.round(v) })}
                  ariaLabel="Purchase Price"
                />
              </div>
              <div>
                <label style={styles.label}>Down Payment (%)</label>
                <CommaNumberInput
                  value={Number((editingForm.inputs.downPaymentPct * 100).toFixed(2))}
                  decimalScale={2}
                  onChangeValue={(v) => patchInputs({ downPaymentPct: v / 100 })}
                  ariaLabel="Down Payment Percent"
                />
              </div>
              <div>
                <label style={styles.label}>Interest Rate (%)</label>
                <CommaNumberInput
                  value={Number((editingForm.inputs.interestRate * 100).toFixed(3))}
                  decimalScale={3}
                  onChangeValue={(v) => patchInputs({ interestRate: v / 100 })}
                  ariaLabel="Interest Rate Percent"
                />
              </div>
              <div>
                <label style={styles.label}>Loan Term (Years)</label>
                <CommaNumberInput
                  value={editingForm.inputs.loanTermYears}
                  max={40}
                  onChangeValue={(v) => patchInputs({ loanTermYears: Math.round(v) || 30 })}
                  ariaLabel="Loan Term Years"
                />
              </div>
              <div>
                <label style={styles.label}>Closing Costs ($)</label>
                <CommaNumberInput
                  value={editingForm.inputs.closingCosts ?? 0}
                  onChangeValue={(v) => patchInputs({ closingCosts: Math.round(v) })}
                  ariaLabel="Closing Costs"
                />
              </div>
              <div>
                <label style={styles.label}>Make-Ready / Rehab ($)</label>
                <CommaNumberInput
                  value={editingForm.inputs.makeReadyCost}
                  onChangeValue={(v) => patchInputs({ makeReadyCost: Math.round(v) })}
                  ariaLabel="Make-Ready Cost"
                />
              </div>
              <div>
                <label style={styles.label}>Make-Ready Months</label>
                <CommaNumberInput
                  value={editingForm.inputs.makeReadyMonths ?? 0}
                  max={24}
                  onChangeValue={(v) => patchInputs({ makeReadyMonths: Math.round(v) })}
                  ariaLabel="Make-Ready Months"
                />
              </div>
              <div>
                <label style={styles.label}>Vacancy Rate (%)</label>
                <CommaNumberInput
                  value={Number((editingForm.inputs.vacancyRate * 100).toFixed(2))}
                  decimalScale={2}
                  onChangeValue={(v) => patchInputs({ vacancyRate: v / 100 })}
                  ariaLabel="Vacancy Rate Percent"
                />
              </div>
              <div>
                <label style={styles.label}>Prop. Management (%)</label>
                <CommaNumberInput
                  value={Number((editingForm.inputs.propMgmtRate * 100).toFixed(2))}
                  decimalScale={2}
                  onChangeValue={(v) => patchInputs({ propMgmtRate: v / 100 })}
                  ariaLabel="Property Management Percent"
                />
              </div>
              <div>
                <label style={styles.label}>Property Tax Rate (%)</label>
                <CommaNumberInput
                  value={Number((editingForm.inputs.propertyTaxRate * 100).toFixed(3))}
                  decimalScale={3}
                  onChangeValue={(v) => patchInputs({ propertyTaxRate: v / 100 })}
                  ariaLabel="Property Tax Rate Percent"
                />
              </div>
              <div>
                <label style={styles.label}>Insurance Rate (%)</label>
                <CommaNumberInput
                  value={Number((editingForm.inputs.insuranceRate * 100).toFixed(3))}
                  decimalScale={3}
                  onChangeValue={(v) => patchInputs({ insuranceRate: v / 100 })}
                  ariaLabel="Insurance Rate Percent"
                />
              </div>
              <div>
                <label style={styles.label}>Monthly HOA ($)</label>
                <CommaNumberInput
                  value={editingForm.inputs.monthlyHoa}
                  onChangeValue={(v) => patchInputs({ monthlyHoa: Math.round(v) })}
                  ariaLabel="Monthly HOA"
                />
              </div>
              <div>
                <label style={styles.label}>Monthly Maintenance ($)</label>
                <CommaNumberInput
                  value={editingForm.inputs.monthlyMaintenance ?? 0}
                  onChangeValue={(v) => patchInputs({ monthlyMaintenance: Math.round(v) })}
                  ariaLabel="Monthly Maintenance"
                />
              </div>
              <div>
                <label style={styles.label}>Annual Rent Growth (%)</label>
                <CommaNumberInput
                  value={Number((editingForm.inputs.annualRentGrowth * 100).toFixed(2))}
                  decimalScale={2}
                  onChangeValue={(v) => patchInputs({ annualRentGrowth: v / 100 })}
                  ariaLabel="Annual Rent Growth Percent"
                />
              </div>
              <div>
                <label style={styles.label}>Annual Appreciation (%)</label>
                <CommaNumberInput
                  value={Number((editingForm.inputs.annualAppreciation * 100).toFixed(2))}
                  decimalScale={2}
                  onChangeValue={(v) => patchInputs({ annualAppreciation: v / 100 })}
                  ariaLabel="Annual Appreciation Percent"
                />
              </div>
              <div>
                <label style={styles.label}>Tax Growth (% / yr)</label>
                <CommaNumberInput
                  value={Number(((editingForm.inputs.propertyTaxGrowthRate ?? 0.02) * 100).toFixed(2))}
                  decimalScale={2}
                  onChangeValue={(v) => patchInputs({ propertyTaxGrowthRate: v / 100 })}
                  ariaLabel="Tax Growth Percent"
                />
              </div>
              <div>
                <label style={styles.label}>Ins. Growth (% / yr)</label>
                <CommaNumberInput
                  value={Number(((editingForm.inputs.insuranceGrowthRate ?? 0.05) * 100).toFixed(2))}
                  decimalScale={2}
                  onChangeValue={(v) => patchInputs({ insuranceGrowthRate: v / 100 })}
                  ariaLabel="Insurance Growth Percent"
                />
              </div>
              <div>
                <label style={styles.label}>Selling Costs (%)</label>
                <CommaNumberInput
                  value={Number((editingForm.inputs.sellingCostPct * 100).toFixed(2))}
                  decimalScale={2}
                  onChangeValue={(v) => patchInputs({ sellingCostPct: v / 100 })}
                  ariaLabel="Selling Costs Percent"
                />
              </div>
            </div>
          </div>

          {/* SECTION 4: OPTIONAL WHAT-IF MODULES */}
          <div style={styles.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={styles.sectionTitle}>4. What-If Modules (Refinance &amp; ADU)</h2>
                <p style={{ ...styles.sectionSub, marginBottom: 0 }}>
                  {editingForm.inputs.refiEnabled ? 'Refi Enabled' : 'Refi Off'} ·{' '}
                  {editingForm.inputs.aduEnabled ? 'ADU Enabled' : 'ADU Off'}
                </p>
              </div>
              <button
                type="button"
                style={styles.btnOutline}
                onClick={() => setShowWhatIf((v) => !v)}
              >
                {showWhatIf ? 'Hide What-If Settings' : 'Show What-If Settings'}
              </button>
            </div>

            {showWhatIf && (
              <div style={{ marginTop: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ padding: '0.85rem', borderRadius: '10px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800, color: '#060A2D', marginBottom: '0.75rem' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(editingForm.inputs.refiEnabled)}
                      onChange={(e) => patchInputs({ refiEnabled: e.target.checked })}
                    />
                    Enable Future Refinance
                  </label>
                  {editingForm.inputs.refiEnabled && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
                      <div>
                        <label style={styles.label}>Refi Year</label>
                        <CommaNumberInput
                          value={editingForm.inputs.refiYear ?? 3}
                          max={9}
                          onChangeValue={(v) => patchInputs({ refiYear: Math.round(v) || 3 })}
                          ariaLabel="Refi Year"
                        />
                      </div>
                      <div>
                        <label style={styles.label}>New Rate (%)</label>
                        <CommaNumberInput
                          value={Number(((editingForm.inputs.refiNewRate ?? 0.0625) * 100).toFixed(3))}
                          decimalScale={3}
                          onChangeValue={(v) => patchInputs({ refiNewRate: v / 100 })}
                          ariaLabel="Refi New Rate Percent"
                        />
                      </div>
                      <div>
                        <label style={styles.label}>Refi Closing Costs ($)</label>
                        <CommaNumberInput
                          value={editingForm.inputs.refiClosingCost ?? 4000}
                          onChangeValue={(v) => patchInputs({ refiClosingCost: Math.round(v) })}
                          ariaLabel="Refi Closing Costs"
                        />
                      </div>
                      <div>
                        <label style={styles.label}>Cash-Out ($)</label>
                        <CommaNumberInput
                          value={editingForm.inputs.refiCashOut ?? 0}
                          onChangeValue={(v) => patchInputs({ refiCashOut: Math.round(v) })}
                          ariaLabel="Refi Cash-Out"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ padding: '0.85rem', borderRadius: '10px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800, color: '#060A2D', marginBottom: '0.75rem' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(editingForm.inputs.aduEnabled)}
                      onChange={(e) => patchInputs({ aduEnabled: e.target.checked })}
                    />
                    Enable ADU Project
                  </label>
                  {editingForm.inputs.aduEnabled && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
                      <div>
                        <label style={styles.label}>ADU Count</label>
                        <select
                          style={styles.input}
                          value={editingForm.inputs.aduCount ?? 1}
                          onChange={(e) =>
                            patchInputs({ aduCount: (Number(e.target.value) === 2 ? 2 : 1) })
                          }
                        >
                          <option value={1}>1 ADU</option>
                          <option value={2}>2 ADUs</option>
                        </select>
                      </div>
                      <div>
                        <label style={styles.label}>ADU Build Cost ($)</label>
                        <CommaNumberInput
                          value={editingForm.inputs.aduCost ?? 200000}
                          onChangeValue={(v) => patchInputs({ aduCost: Math.round(v) })}
                          ariaLabel="ADU Build Cost"
                        />
                      </div>
                      <div>
                        <label style={styles.label}>ADU Monthly Rent ($)</label>
                        <CommaNumberInput
                          value={editingForm.inputs.aduRentMonthly ?? 2200}
                          onChangeValue={(v) => patchInputs({ aduRentMonthly: Math.round(v) })}
                          ariaLabel="ADU Monthly Rent"
                        />
                      </div>
                      <div>
                        <label style={styles.label}>Start Month (0–60)</label>
                        <CommaNumberInput
                          value={editingForm.inputs.aduStartMonth ?? 0}
                          max={60}
                          onChangeValue={(v) => patchInputs({ aduStartMonth: Math.round(v) })}
                          ariaLabel="ADU Start Month"
                        />
                      </div>
                      <div>
                        <label style={styles.label}>Build Months</label>
                        <CommaNumberInput
                          value={editingForm.inputs.aduConstructionMonths ?? 6}
                          max={24}
                          onChangeValue={(v) =>
                            patchInputs({ aduConstructionMonths: Math.round(v) })
                          }
                          ariaLabel="ADU Build Months"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Save Bar */}
        <div
          style={{
            marginTop: '1.5rem',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            style={styles.btnOutline}
            onClick={() => {
              setEditingForm(null);
              setImportBanner('');
              setErrorMsg('');
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveEditor('archived')}
            style={styles.btnOutline}
          >
            {saving ? 'Saving…' : 'Save as Archived'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveEditor('active')}
            style={styles.btnGold}
          >
            {saving ? 'Saving…' : 'Save & Publish to Analyzer'}
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            style={{
              background: '#FEF2F2',
              border: '1px solid #FCA5A5',
              color: '#991B1B',
              padding: '0.85rem 1rem',
              borderRadius: '10px',
              marginTop: '0.85rem',
              fontSize: '0.88rem',
              fontWeight: 600,
              textAlign: 'right',
            }}
          >
            {errorMsg}
          </div>
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // MAIN LIST + TRANSFER VIEW
  // ---------------------------------------------------------------------------
  return (
    <div style={styles.page}>
      {/* Top Navigation & Title */}
      <div style={{ marginBottom: '1.35rem' }}>
        <Link
          href="/admin/"
          style={{
            color: '#0468E9',
            fontSize: '0.85rem',
            fontWeight: 700,
            textDecoration: 'none',
          }}
        >
          ← Back to Admin Portal
        </Link>
        <h1 style={{ margin: '0.35rem 0 0.2rem', color: '#060A2D', fontSize: '1.8rem' }}>
          Curated Rental Deals
        </h1>
        <p style={{ margin: '0 0 0.9rem', color: '#475569', fontSize: '0.92rem' }}>
          Manage Featured Investor Picks shown on the Rental Property Analyzer. Active deals appear publicly; archived deals stay saved here without showing.
        </p>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.65rem',
          }}
        >
          <button
            type="button"
            style={styles.btnGold}
            onClick={() => {
              setImportBanner('');
              setErrorMsg('');
              setEditingForm(makeBlankForm(nextSortOrder));
            }}
          >
            + Enter New Deal
          </button>

          <Link
            href="/admin/tools/rental-analyzer/"
            target="_blank"
            rel="noopener noreferrer"
            style={{ ...styles.btnOutline, textDecoration: 'none', display: 'inline-block' }}
          >
            Open Rental Analyzer ↗
          </Link>
        </div>
      </div>

      {/* Feedback banners */}
      {statusMsg && (
        <div
          style={{
            background: '#F0FDF4',
            border: '1px solid #86EFAC',
            color: '#166534',
            padding: '0.8rem 1rem',
            borderRadius: '10px',
            marginBottom: '1rem',
            fontSize: '0.88rem',
            fontWeight: 600,
          }}
        >
          ✓ {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div
          style={{
            background: '#FEF2F2',
            border: '1px solid #FCA5A5',
            color: '#991B1B',
            padding: '0.8rem 1rem',
            borderRadius: '10px',
            marginBottom: '1rem',
            fontSize: '0.88rem',
            fontWeight: 600,
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* TRANSFER FROM LOCAL COMPUTER PANEL */}
      <div
        style={{
          ...styles.card,
          marginBottom: '1.5rem',
          borderTop: '4px solid #0468E9',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
            marginBottom: '0.85rem',
          }}
        >
          <div>
            <h2 style={styles.sectionTitle}>Transfer a Saved Scenario from Your Computer</h2>
            <p style={{ ...styles.sectionSub, marginBottom: 0 }}>
              Bring in a deal you built in the Rental Analyzer, then assign the Real Estate Agent, Property Manager, or Team member who curated it.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {(
              [
                ['device', `Saved on This Browser (${localScenarios.length})`],
                ['file', 'Upload .json File'],
                ['link', 'Paste Share Link (?s=...)'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setTransferTab(key);
                  setTransferError('');
                  if (key === 'device') refreshLocalScenarios();
                }}
                style={{
                  padding: '0.42rem 0.8rem',
                  borderRadius: '999px',
                  border: transferTab === key ? '1px solid #060A2D' : '1px solid #CBD5E1',
                  backgroundColor: transferTab === key ? '#060A2D' : '#F8FAFC',
                  color: transferTab === key ? '#FFFFFF' : '#334155',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {transferError && (
          <div
            style={{
              background: '#FEF2F2',
              border: '1px solid #FCA5A5',
              color: '#991B1B',
              padding: '0.65rem 0.85rem',
              borderRadius: '8px',
              marginBottom: '0.85rem',
              fontSize: '0.83rem',
              fontWeight: 600,
            }}
          >
            {transferError}
          </div>
        )}

        {transferTab === 'device' && (
          <div>
            {localScenarios.length === 0 ? (
              <div style={{ fontSize: '0.85rem', color: '#64748B', padding: '0.5rem 0' }}>
                No saved scenarios found in this browser yet. Build a deal in the{' '}
                <Link href="/admin/tools/rental-analyzer/" style={{ color: '#0468E9', fontWeight: 700 }}>
                  Rental Analyzer
                </Link>{' '}
                and click <strong>Save Scenario</strong>, then click{' '}
                <button
                  type="button"
                  onClick={refreshLocalScenarios}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#0468E9',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: 0,
                    textDecoration: 'underline',
                  }}
                >
                  Refresh
                </button>
                . Or use <strong>Upload .json File</strong> / <strong>Paste Share Link</strong> if it&apos;s saved on another computer.
              </div>
            ) : (
              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  aria-label="Select a saved scenario on this browser"
                  style={{ ...styles.input, flex: '1 1 320px', maxWidth: '520px' }}
                  value={selectedLocalScenarioId}
                  onChange={(e) => setSelectedLocalScenarioId(e.target.value)}
                >
                  {localScenarios.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {extractStreetAddress(sc.inputs.propertyAddress) || sc.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  style={styles.btnPrimary}
                  disabled={!selectedLocalScenarioId}
                  onClick={() => {
                    const picked = localScenarios.find(
                      (s) => s.id === selectedLocalScenarioId
                    );
                    if (picked) {
                      openImportedScenarioInEditor(
                        picked.inputs,
                        'Saved Properties on This Device'
                      );
                    }
                  }}
                >
                  Import &amp; Define Curator →
                </button>
              </div>
            )}
          </div>
        )}

        {transferTab === 'file' && (
          <div>
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: '#475569' }}>
              Upload a <code>.json</code> scenario file exported from your computer (click the <strong>⬇</strong> icon next to any Saved Property in the Rental Analyzer to export one).
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileUpload}
              style={{ fontSize: '0.86rem' }}
            />

            {fileCandidates.length > 1 && (
              <div style={{ marginTop: '0.9rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: '0.5rem', color: '#060A2D' }}>
                  This file contains {fileCandidates.length} scenarios. Choose one to import:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {fileCandidates.map((cand, idx) => (
                    <button
                      key={idx}
                      type="button"
                      style={styles.btnOutline}
                      onClick={() =>
                        openImportedScenarioInEditor(
                          cand.inputs,
                          'uploaded JSON file',
                          cand.dealMeta
                        )
                      }
                    >
                      {cand.name} ({currencyFmt.format(cand.inputs.purchasePrice)}) →
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {transferTab === 'link' && (
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <input
              style={{ ...styles.input, flex: '1 1 360px' }}
              placeholder="Paste https://insidermortgage.com/tools/rental-analyzer/?s=..."
              value={shareLinkInput}
              onChange={(e) => setShareLinkInput(e.target.value)}
            />
            <button
              type="button"
              style={styles.btnPrimary}
              onClick={handleImportShareLink}
            >
              Decode &amp; Import →
            </button>
          </div>
        )}
      </div>

      {/* STARTER SEED BANNER IF FIRESTORE COLLECTION IS EMPTY */}
      {!loading && deals.length === 0 && !errorMsg && (
        <div
          style={{
            ...styles.card,
            marginBottom: '1.5rem',
            backgroundColor: '#FFFBEB',
            border: '1px solid #FDE68A',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ flex: '1 1 360px' }}>
            <div style={{ fontWeight: 800, color: '#92400E', fontSize: '0.95rem' }}>
              No deals saved in Firestore yet
            </div>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: '#78350F', lineHeight: 1.5 }}>
              The Rental Analyzer is currently displaying the 3 built-in starter deals (Campanile Dr, Greenfield Dr, Texas Portfolio 6). Load them into the portal to edit, archive, reorder, or delete them.
            </p>
          </div>
          <button
            type="button"
            disabled={busyId === 'seed'}
            onClick={handleSeedStarters}
            style={styles.btnGold}
          >
            {busyId === 'seed' ? 'Loading…' : 'Load 3 Starter Deals into Portal'}
          </button>
        </div>
      )}

      {/* FILTER BAR & SEARCH */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
          marginBottom: '1rem',
        }}
      >
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          {(
            [
              ['active', `Active (${activeCount})`],
              ['archived', `Archived (${archivedCount})`],
              ['all', `All (${deals.length})`],
            ] as const
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterTab(tab)}
              style={{
                padding: '0.45rem 0.9rem',
                borderRadius: '8px',
                border: filterTab === tab ? '1px solid #060A2D' : '1px solid #CBD5E1',
                backgroundColor: filterTab === tab ? '#060A2D' : '#FFFFFF',
                color: filterTab === tab ? '#FFFFFF' : '#334155',
                fontWeight: 700,
                fontSize: '0.84rem',
                cursor: 'pointer',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <input
          style={{ ...styles.input, maxWidth: '300px' }}
          placeholder="Search address, area, curator..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {/* DEALS LIST */}
      {loading ? (
        <div style={{ ...styles.card, textAlign: 'center', color: '#64748B' }}>
          Loading curated deals…
        </div>
      ) : filteredDeals.length === 0 ? (
        <div style={{ ...styles.card, textAlign: 'center', color: '#64748B', padding: '2.25rem' }}>
          No {filterTab === 'all' ? '' : filterTab} deals match your view.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {filteredDeals.map((deal) => {
            const merged = mergeWithDefaultInputs(deal.inputs);
            const metrics = computeCardMetrics(merged);
            const isArchived = deal.status === 'archived';
            const activePos = isArchived
              ? -1
              : activeDeals.findIndex((d) => d.id === deal.id) + 1;
            const roleBadge = getCuratorRoleBadge(deal.agent);
            const shortCompany = resolveShortBrokerage(deal.agent);
            const isBusy = busyId === deal.id;
            const compactBtn: React.CSSProperties = {
              padding: '0.36rem 0.7rem',
              fontSize: '0.78rem',
            };

            const showOrderGutter = filterTab !== 'archived' && activeDeals.length > 0;

            return (
              <div
                key={deal.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.65rem',
                }}
              >
                {showOrderGutter && (
                  <div
                    style={{
                      flex: '0 0 60px',
                      display: 'flex',
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                  >
                    {!isArchived && activePos > 0 && (
                      <select
                        aria-label={`Position for ${extractStreetAddress(merged.propertyAddress) || deal.id}`}
                        disabled={isBusy}
                        value={activePos}
                        onChange={(e) =>
                          handleJumpPosition(deal, Number(e.target.value))
                        }
                        style={{
                          width: '60px',
                          padding: '0.32rem 0.35rem',
                          borderRadius: '8px',
                          border: '1.5px solid #CBD5E1',
                          backgroundColor: '#FFFFFF',
                          color: '#060A2D',
                          fontSize: '0.82rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          boxShadow: '0 1px 3px rgba(6, 10, 45, 0.06)',
                        }}
                      >
                        {activeDeals.map((_, i) => (
                          <option key={i + 1} value={i + 1}>
                            #{i + 1}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                <div
                  style={{
                    ...styles.card,
                    flex: '1 1 auto',
                    minWidth: 0,
                    padding: '0.8rem 1.05rem',
                    opacity: isArchived ? 0.85 : 1,
                    borderLeft: isArchived ? '4px solid #94A3B8' : '4px solid #16A34A',
                  }}
                >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.75rem 1.1rem',
                  }}
                >
                  <div style={{ flex: '1 1 540px', minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <h3 style={{ margin: 0, color: '#060A2D', fontSize: '1.04rem', lineHeight: 1.25 }}>
                        {extractStreetAddress(merged.propertyAddress) || deal.id}
                      </h3>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          padding: '0.12rem 0.48rem',
                          borderRadius: '999px',
                          backgroundColor: isArchived ? '#F1F5F9' : '#DCFCE7',
                          color: isArchived ? '#475569' : '#166534',
                        }}
                      >
                        {isArchived ? 'Archived' : 'Active'}
                      </span>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '0.12rem 0.48rem',
                          borderRadius: '999px',
                          backgroundColor: '#EFF6FF',
                          color: '#1E40AF',
                        }}
                      >
                        {getUnitBadge(merged.unitCount)}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: '0.25rem' }}>
                      {deal.areaLabel || merged.propertyAddress} ·{' '}
                      <strong>{currencyFmt.format(merged.purchasePrice)}</strong> ·{' '}
                      <strong>{currencyFmt.format(metrics.summary.totalMonthlyRent)}/mo</strong> ·{' '}
                      Rent Factor <strong>{metrics.rentFactor.toFixed(2)}%</strong> · Cap Rate{' '}
                      <strong>{metrics.capRate.toFixed(2)}%</strong>
                    </div>

                    <div
                      style={{
                        marginTop: '0.3rem',
                        fontSize: '0.81rem',
                        color: '#1E293B',
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '0.4rem',
                      }}
                    >
                      <span style={{ color: '#64748B' }}>Curated by:</span>
                      <strong>{deal.agent.name}</strong>
                      {roleBadge && (
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            padding: '0.1rem 0.46rem',
                            borderRadius: '999px',
                            backgroundColor: '#FEF3C7',
                            color: '#92400E',
                          }}
                        >
                          {roleBadge}
                        </span>
                      )}
                      {shortCompany && (
                        <span style={{ color: '#475569' }}>· {shortCompany}</span>
                      )}
                    </div>

                    {deal.dealHighlight && (
                      <p style={{ margin: '0.3rem 0 0', fontSize: '0.8rem', color: '#475569', lineHeight: 1.4 }}>
                        “{deal.dealHighlight}”
                      </p>
                    )}
                  </div>

                  {/* Two-Row Compact Action Buttons */}
                  <div
                    style={{
                      flex: '0 0 auto',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                      gap: '0.38rem',
                    }}
                  >
                    <div style={{ display: 'flex', gap: '0.38rem', alignItems: 'center' }}>
                      <button
                        type="button"
                        style={{ ...styles.btnPrimary, ...compactBtn }}
                        disabled={isBusy}
                        onClick={() => {
                          setImportBanner('');
                          setErrorMsg('');
                          const form = dealToForm(deal);
                          setShowWhatIf(Boolean(form.inputs.refiEnabled || form.inputs.aduEnabled));
                          setEditingForm(form);
                        }}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        style={{ ...styles.btnOutline, ...compactBtn }}
                        disabled={isBusy}
                        onClick={() => handleToggleArchive(deal)}
                      >
                        {isArchived ? 'Restore' : 'Archive'}
                      </button>

                      {!isArchived && (
                        <Link
                          href={`/tools/rental-analyzer/?deal=${encodeURIComponent(deal.id)}`}
                          target="_blank"
                          style={{ ...styles.btnOutline, ...compactBtn, textDecoration: 'none' }}
                        >
                          Preview ↗
                        </Link>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '0.38rem', alignItems: 'center' }}>
                      <button
                        type="button"
                        style={{ ...styles.btnOutline, ...compactBtn }}
                        title="Download this deal as a JSON file"
                        onClick={() => {
                          const payload = buildScenarioExportPayload(
                            extractStreetAddress(merged.propertyAddress),
                            merged,
                            deal
                          );
                          triggerJsonDownload(`${deal.id}.json`, payload);
                        }}
                      >
                        ⬇ JSON
                      </button>

                      <button
                        type="button"
                        style={{ ...styles.btnDanger, ...compactBtn }}
                        disabled={isBusy}
                        onClick={() => handleDelete(deal)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminCuratedDeals() {
  return (
    <AdminGuard moduleId="curated-deals">
      <CuratedDealsManager />
    </AdminGuard>
  );
}
