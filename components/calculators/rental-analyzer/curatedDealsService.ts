import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../../../src/lib/firebase';
import { UnderwriteInputs, UnitInput } from '../../../lib/financial-engine';
import {
  CURATOR_PRESETS,
  CuratedDealStatus,
  CuratorRole,
  FEATURED_DEALS,
  FeaturedAgent,
  FeaturedDeal,
  resolveShortBrokerage,
} from './featuredDeals';
import { extractStreetAddress } from './stateDetector';
import { normalizeListingUrl } from './listingUrl';

export const SAVED_SCENARIOS_STORAGE_KEY = 'im_rental_saved_scenarios_v1';
export const CURATED_DEALS_COLLECTION = 'curatedDeals';

export interface SavedScenarioRecord {
  id: string;
  name: string;
  savedAt: string;
  inputs: UnderwriteInputs;
}

export const DEFAULT_UNITS_TEMPLATE: UnitInput[] = [
  { id: 'unit-1', label: '3 Bed / 2 Bath Main House', monthlyRent: 2600 },
  { id: 'unit-2', label: '1 Bed / 1 Bath Attached', monthlyRent: 2200 },
  { id: 'unit-3', label: 'Unit 3 (2 Bed / 1 Bath)', monthlyRent: 2100 },
  { id: 'unit-4', label: 'Unit 4 (1 Bed / 1 Bath)', monthlyRent: 1950 },
];

export const DEFAULT_UNDERWRITE_INPUTS: UnderwriteInputs = {
  propertyAddress: '535 Tam O Shanter Dr, San Marcos, CA 92069',
  listingUrl: '',
  propertyNotes: '',
  unitCount: 2,
  units: DEFAULT_UNITS_TEMPLATE.slice(0, 2),
  purchasePrice: 880000,
  downPaymentPct: 0.25,
  interestRate: 0.075,
  loanTermYears: 30,
  closingCosts: 0,
  makeReadyCost: 10000,
  makeReadyMonths: 0,
  vacancyRate: 0.03,
  propMgmtRate: 0.05,
  propertyTaxRate: 0.0125,
  insuranceRate: 0.0035,
  monthlyHoa: 0,
  monthlyMaintenance: 200,
  propertyTaxGrowthRate: 0.02,
  insuranceGrowthRate: 0.05,
  annualRentGrowth: 0.03,
  annualAppreciation: 0.04,
  sellingCostPct: 0.05,
  refiEnabled: false,
  refiYear: 3,
  refiNewRate: 0.0625,
  refiReset30: true,
  refiClosingCost: 4000,
  refiCashOut: 0,
  aduEnabled: false,
  aduCount: 1,
  aduCost: 200000,
  aduRentMonthly: 2200,
  aduStartMonth: 0,
  aduConstructionMonths: 6,
  aduMainRentDiscountPct: 0.25,
};

export function slugifyDealId(raw: string): string {
  const base = (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || `deal-${Date.now()}`;
}

export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (v !== undefined) {
          out[k] = stripUndefined(v);
        }
      }
      return out as T;
    }
  }
  return value;
}

export function normalizeUnits(
  unitCountRaw: unknown,
  unitsRaw: unknown
): { unitCount: 1 | 2 | 3 | 4; units: UnitInput[] } {
  const num = Number(unitCountRaw);
  const unitCount: 1 | 2 | 3 | 4 =
    num === 1 || num === 2 || num === 3 || num === 4 ? num : 1;

  const incoming = Array.isArray(unitsRaw) ? unitsRaw : [];
  const units: UnitInput[] = [];
  for (let i = 0; i < unitCount; i++) {
    const item = (incoming[i] || {}) as Partial<UnitInput>;
    units.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id : `unit-${i + 1}`,
      label:
        typeof item.label === 'string' && item.label.trim()
          ? item.label
          : `Unit ${i + 1}`,
      ...(item.subAddress ? { subAddress: String(item.subAddress) } : {}),
      monthlyRent: Number.isFinite(Number(item.monthlyRent))
        ? Math.max(0, Number(item.monthlyRent))
        : 0,
    });
  }
  return { unitCount, units };
}

export function mergeWithDefaultInputs(
  partial: Partial<UnderwriteInputs>
): UnderwriteInputs {
  const merged: UnderwriteInputs = {
    ...DEFAULT_UNDERWRITE_INPUTS,
    ...partial,
  };
  const { unitCount, units } = normalizeUnits(
    partial.unitCount ?? merged.unitCount,
    partial.units ?? merged.units
  );
  return {
    ...merged,
    propertyAddress: String(merged.propertyAddress || ''),
    listingUrl: merged.listingUrl ? String(merged.listingUrl) : '',
    propertyNotes: merged.propertyNotes ? String(merged.propertyNotes) : '',
    unitCount,
    units,
    purchasePrice: Number.isFinite(Number(merged.purchasePrice))
      ? Math.max(0, Number(merged.purchasePrice))
      : 0,
  };
}

/**
 * Decodes a Rental Analyzer share link (full URL with ?s=..., query string, or raw base64url token).
 */
export function decodeScenarioShareLink(
  urlOrToken: string
): Partial<UnderwriteInputs> | null {
  const trimmed = (urlOrToken || '').trim();
  if (!trimmed) return null;

  let encoded = trimmed;
  try {
    if (trimmed.includes('://')) {
      const u = new URL(trimmed);
      const sParam = u.searchParams.get('s');
      if (!sParam) return null;
      encoded = sParam;
    } else if (trimmed.includes('s=')) {
      const queryPart = trimmed.includes('?')
        ? trimmed.slice(trimmed.indexOf('?') + 1)
        : trimmed;
      const params = new URLSearchParams(queryPart);
      const sParam = params.get('s');
      if (!sParam) return null;
      encoded = sParam;
    }
  } catch {
    return null;
  }

  try {
    const cleaned = encoded.replace(/\s+/g, '');
    const b64 = cleaned.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const rawStr =
      typeof window !== 'undefined' && typeof window.atob === 'function'
        ? window.atob(padded)
        : Buffer.from(padded, 'base64').toString('binary');
    const decodedJson = rawStr.startsWith('%7B')
      ? decodeURIComponent(rawStr)
      : decodeURIComponent(escape(rawStr));
    const parsed = JSON.parse(decodedJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Partial<UnderwriteInputs>;
  } catch {
    return null;
  }
}

export interface ImportedScenarioCandidate {
  name: string;
  inputs: UnderwriteInputs;
  dealMeta?: {
    areaLabel?: string;
    dealHighlight?: string;
    listingUrl?: string;
    agent?: Partial<FeaturedAgent>;
  };
}

/**
 * Parses an uploaded JSON file exported from the Rental Analyzer or Curated Deals portal.
 * Accepts:
 * 1. A single SavedScenarioRecord (`{ name, inputs, savedAt }`)
 * 2. A single FeaturedDeal (`{ id, agent, inputs, dealHighlight, ... }`)
 * 3. A raw UnderwriteInputs object (`{ propertyAddress, purchasePrice, units, ... }`)
 * 4. An array of any of the above (e.g. a full localStorage export)
 */
export function parseImportedScenarioJson(
  rawJson: string
): ImportedScenarioCandidate[] {
  const parsed = JSON.parse(rawJson);
  const items = Array.isArray(parsed) ? parsed : [parsed];
  const results: ImportedScenarioCandidate[] = [];

  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;

    if (obj.inputs && typeof obj.inputs === 'object') {
      const inputs = mergeWithDefaultInputs(obj.inputs as Partial<UnderwriteInputs>);
      const fallbackName =
        extractStreetAddress(inputs.propertyAddress) || 'Imported Property';
      const name =
        typeof obj.name === 'string' && obj.name.trim()
          ? obj.name.trim()
          : fallbackName;

      const dealMeta: ImportedScenarioCandidate['dealMeta'] = {};
      if (typeof obj.areaLabel === 'string') dealMeta.areaLabel = obj.areaLabel;
      if (typeof obj.dealHighlight === 'string')
        dealMeta.dealHighlight = obj.dealHighlight;
      if (typeof obj.listingUrl === 'string') dealMeta.listingUrl = obj.listingUrl;
      if (obj.agent && typeof obj.agent === 'object') {
        dealMeta.agent = obj.agent as Partial<FeaturedAgent>;
      }

      results.push({
        name,
        inputs,
        ...(Object.keys(dealMeta).length > 0 ? { dealMeta } : {}),
      });
    } else if (
      typeof obj.propertyAddress === 'string' ||
      typeof obj.purchasePrice === 'number' ||
      Array.isArray(obj.units)
    ) {
      const inputs = mergeWithDefaultInputs(obj as Partial<UnderwriteInputs>);
      results.push({
        name: extractStreetAddress(inputs.propertyAddress) || 'Imported Property',
        inputs,
      });
    }
  }

  return results;
}

export function readLocalSavedScenarios(): SavedScenarioRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_SCENARIOS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === 'object' && item.inputs)
      .map((item) => ({
        id: String(item.id || slugifyDealId(item.name || 'scenario')),
        name: String(
          item.name ||
            extractStreetAddress(item.inputs?.propertyAddress || '') ||
            'Saved Scenario'
        ),
        savedAt: String(item.savedAt || ''),
        inputs: mergeWithDefaultInputs(item.inputs),
      }));
  } catch {
    return [];
  }
}

export function buildScenarioExportPayload(
  name: string,
  inputs: UnderwriteInputs,
  deal?: Partial<FeaturedDeal>
): string {
  const payload = stripUndefined({
    schema: 'insider-mortgage-rental-scenario-v1',
    exportedAt: new Date().toISOString(),
    name: name || extractStreetAddress(inputs.propertyAddress) || 'Rental Scenario',
    ...(deal?.areaLabel ? { areaLabel: deal.areaLabel } : {}),
    ...(deal?.dealHighlight ? { dealHighlight: deal.dealHighlight } : {}),
    ...(deal?.listingUrl ? { listingUrl: deal.listingUrl } : {}),
    ...(deal?.agent ? { agent: deal.agent } : {}),
    inputs,
  });
  return JSON.stringify(payload, null, 2);
}

export function triggerJsonDownload(filename: string, jsonContent: string): void {
  if (typeof window === 'undefined') return;
  const safeName = filename.endsWith('.json') ? filename : `${filename}.json`;
  const blob = new Blob([jsonContent], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function normalizeCuratorRole(raw: unknown): CuratorRole {
  if (
    raw === 'team' ||
    raw === 'partner-agent' ||
    raw === 'property-manager' ||
    raw === 'other'
  ) {
    return raw;
  }
  return 'partner-agent';
}

export function normalizeDealFromFirestore(
  id: string,
  raw: Record<string, unknown>
): FeaturedDeal {
  const rawAgent = (raw.agent || {}) as Record<string, unknown>;
  const agentName =
    typeof rawAgent.name === 'string' && rawAgent.name.trim()
      ? rawAgent.name.trim()
      : CURATOR_PRESETS['david-and-rakesh'].name;

  const brokerage =
    typeof rawAgent.brokerage === 'string' ? rawAgent.brokerage.trim() : '';
  const curatorRole = normalizeCuratorRole(rawAgent.curatorRole);
  const shortBrokerage = resolveShortBrokerage({
    name: agentName,
    brokerage: brokerage || undefined,
    shortBrokerage:
      typeof rawAgent.shortBrokerage === 'string'
        ? rawAgent.shortBrokerage.trim()
        : undefined,
    curatorRole,
    phone: '',
    email: '',
  });

  const rawInputs = (raw.inputs || {}) as Partial<UnderwriteInputs>;
  const { unitCount, units } = normalizeUnits(rawInputs.unitCount, rawInputs.units);
  const propertyAddress = String(rawInputs.propertyAddress || '');
  const purchasePrice = Number.isFinite(Number(rawInputs.purchasePrice))
    ? Number(rawInputs.purchasePrice)
    : 0;

  const cleanListingUrl = normalizeListingUrl(
    typeof raw.listingUrl === 'string'
      ? raw.listingUrl
      : typeof rawInputs.listingUrl === 'string'
      ? rawInputs.listingUrl
      : ''
  );

  const status: CuratedDealStatus =
    raw.status === 'archived' ? 'archived' : 'active';

  return {
    id,
    buttonLabel:
      typeof raw.buttonLabel === 'string' && raw.buttonLabel.trim()
        ? raw.buttonLabel.trim()
        : `${extractStreetAddress(propertyAddress) || id} · ${agentName}`,
    areaLabel:
      typeof raw.areaLabel === 'string' && raw.areaLabel.trim()
        ? raw.areaLabel.trim()
        : undefined,
    dealHighlight:
      typeof raw.dealHighlight === 'string' && raw.dealHighlight.trim()
        ? raw.dealHighlight.trim()
        : undefined,
    listingUrl: cleanListingUrl || undefined,
    status,
    sortOrder: Number.isFinite(Number(raw.sortOrder))
      ? Number(raw.sortOrder)
      : 999,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
    agent: {
      name: agentName,
      brokerage: brokerage || undefined,
      shortBrokerage: shortBrokerage || undefined,
      curatorRole,
      curatorRoleLabel:
        typeof rawAgent.curatorRoleLabel === 'string' &&
        rawAgent.curatorRoleLabel.trim()
          ? rawAgent.curatorRoleLabel.trim()
          : undefined,
      photoUrl:
        typeof rawAgent.photoUrl === 'string' && rawAgent.photoUrl.trim()
          ? rawAgent.photoUrl.trim()
          : undefined,
      phone: typeof rawAgent.phone === 'string' ? rawAgent.phone.trim() : '',
      email: typeof rawAgent.email === 'string' ? rawAgent.email.trim() : '',
    },
    inputs: {
      ...rawInputs,
      propertyAddress,
      unitCount,
      units,
      purchasePrice,
      ...(cleanListingUrl ? { listingUrl: cleanListingUrl } : {}),
    },
  };
}

export function sortCuratedDeals(deals: FeaturedDeal[]): FeaturedDeal[] {
  return [...deals].sort((a, b) => {
    const orderA = a.sortOrder ?? 999;
    const orderB = b.sortOrder ?? 999;
    if (orderA !== orderB) return orderA - orderB;
    const dateA = a.updatedAt || '';
    const dateB = b.updatedAt || '';
    return dateB.localeCompare(dateA);
  });
}

/**
 * Fetches active curated deals for the public & admin Rental Analyzer.
 * Falls back to static FEATURED_DEALS if Firestore is unreachable or not yet seeded.
 */
export async function fetchActiveCuratedDeals(): Promise<{
  deals: FeaturedDeal[];
  fromFirestore: boolean;
}> {
  try {
    const q = query(
      collection(db, CURATED_DEALS_COLLECTION),
      where('status', '==', 'active')
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      return { deals: FEATURED_DEALS, fromFirestore: false };
    }
    const loaded = snap.docs.map((d) =>
      normalizeDealFromFirestore(d.id, d.data() as Record<string, unknown>)
    );
    return { deals: sortCuratedDeals(loaded), fromFirestore: true };
  } catch {
    return { deals: FEATURED_DEALS, fromFirestore: false };
  }
}

/**
 * Fetches all curated deals (active + archived) for the Admin Portal.
 */
export async function fetchAllCuratedDeals(): Promise<FeaturedDeal[]> {
  const snap = await getDocs(collection(db, CURATED_DEALS_COLLECTION));
  const loaded = snap.docs.map((d) =>
    normalizeDealFromFirestore(d.id, d.data() as Record<string, unknown>)
  );
  return sortCuratedDeals(loaded);
}

/**
 * Creates or updates a curated deal in Firestore.
 */
export async function saveCuratedDeal(
  deal: FeaturedDeal,
  updatedBy: string
): Promise<FeaturedDeal> {
  const nowIso = new Date().toISOString();
  const cleanListingUrl = normalizeListingUrl(
    deal.listingUrl || deal.inputs.listingUrl || ''
  );
  const prepared: FeaturedDeal = {
    ...deal,
    id: deal.id || slugifyDealId(deal.inputs.propertyAddress),
    buttonLabel:
      deal.buttonLabel?.trim() ||
      `${extractStreetAddress(deal.inputs.propertyAddress) || 'Curated Deal'} · ${
        deal.agent.name
      }`,
    listingUrl: cleanListingUrl || undefined,
    status: deal.status === 'archived' ? 'archived' : 'active',
    sortOrder: deal.sortOrder ?? 100,
    updatedAt: nowIso,
    updatedBy,
    agent: {
      ...deal.agent,
      shortBrokerage: resolveShortBrokerage(deal.agent) || undefined,
    },
    inputs: {
      ...deal.inputs,
      listingUrl: cleanListingUrl || '',
    },
  };

  const payload = stripUndefined(prepared);
  await setDoc(doc(db, CURATED_DEALS_COLLECTION, prepared.id), payload, {
    merge: false,
  });
  return prepared;
}

export async function setCuratedDealStatus(
  dealId: string,
  status: CuratedDealStatus,
  updatedBy: string
): Promise<void> {
  await setDoc(
    doc(db, CURATED_DEALS_COLLECTION, dealId),
    {
      status,
      updatedAt: new Date().toISOString(),
      updatedBy,
    },
    { merge: true }
  );
}

export async function deleteCuratedDeal(dealId: string): Promise<void> {
  await deleteDoc(doc(db, CURATED_DEALS_COLLECTION, dealId));
}

export async function seedDefaultCuratedDeals(
  updatedBy: string
): Promise<FeaturedDeal[]> {
  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();
  const seeded: FeaturedDeal[] = FEATURED_DEALS.map((deal, idx) => ({
    ...deal,
    status: 'active',
    sortOrder: idx,
    updatedAt: nowIso,
    updatedBy,
  }));

  for (const deal of seeded) {
    batch.set(
      doc(db, CURATED_DEALS_COLLECTION, deal.id),
      stripUndefined(deal),
      { merge: true }
    );
  }
  await batch.commit();
  return seeded;
}

export async function reorderCuratedDeals(
  orderedDeals: FeaturedDeal[],
  updatedBy: string
): Promise<void> {
  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();
  orderedDeals.forEach((deal, idx) => {
    batch.set(
      doc(db, CURATED_DEALS_COLLECTION, deal.id),
      { sortOrder: idx + 1, updatedAt: nowIso, updatedBy },
      { merge: true }
    );
  });
  await batch.commit();
}

export async function swapCuratedDealOrder(
  dealA: FeaturedDeal,
  dealB: FeaturedDeal,
  updatedBy: string
): Promise<void> {
  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();
  const orderA = dealA.sortOrder ?? 0;
  const orderB = dealB.sortOrder ?? 1;
  const nextA = orderA === orderB ? orderB + 1 : orderB;
  const nextB = orderA === orderB ? orderA : orderA;

  batch.set(
    doc(db, CURATED_DEALS_COLLECTION, dealA.id),
    { sortOrder: nextA, updatedAt: nowIso, updatedBy },
    { merge: true }
  );
  batch.set(
    doc(db, CURATED_DEALS_COLLECTION, dealB.id),
    { sortOrder: nextB, updatedAt: nowIso, updatedBy },
    { merge: true }
  );
  await batch.commit();
}
