import { describe, expect, it } from 'vitest';
import { getCuratorRoleBadge } from './featuredDeals';
import {
  buildScenarioExportPayload,
  decodeScenarioShareLink,
  normalizeDealFromFirestore,
  parseImportedScenarioJson,
  slugifyDealId,
  sortCuratedDeals,
  stripUndefined,
  DEFAULT_UNDERWRITE_INPUTS,
} from './curatedDealsService';

describe('curatedDealsService', () => {
  it('decodes full Rental Analyzer share URLs (?s=...) and raw base64url tokens', () => {
    const sample = {
      propertyAddress: '1234 Ocean Blvd, San Diego, CA 92109',
      unitCount: 2,
      units: [
        { id: 'unit-1', label: 'Main', monthlyRent: 3800 },
        { id: 'unit-2', label: 'ADU', monthlyRent: 2200 },
      ],
      purchasePrice: 1150000,
      downPaymentPct: 0.3,
    };
    const b64url = Buffer.from(JSON.stringify(sample), 'utf-8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const fullUrl = `https://insidermortgage.com/tools/rental-analyzer/?s=${b64url}&deal=test`;
    const decodedFromUrl = decodeScenarioShareLink(fullUrl);
    expect(decodedFromUrl?.propertyAddress).toBe(sample.propertyAddress);
    expect(decodedFromUrl?.purchasePrice).toBe(1150000);
    expect(decodedFromUrl?.downPaymentPct).toBe(0.3);

    // Also supports email-wrapped whitespace and raw token
    const decodedFromRaw = decodeScenarioShareLink(`${b64url.slice(0, 20)} \n ${b64url.slice(20)}`);
    expect(decodedFromRaw?.propertyAddress).toBe(sample.propertyAddress);
    expect(decodeScenarioShareLink('not-valid-base64!!!')).toBeNull();
  });

  it('parses exported scenario JSON files (single scenario, FeaturedDeal, raw inputs, and array)', () => {
    const exported = buildScenarioExportPayload('123 Main St', {
      ...DEFAULT_UNDERWRITE_INPUTS,
      propertyAddress: '123 Main St, Austin, TX 78701',
      purchasePrice: 650000,
    });
    const parsedSingle = parseImportedScenarioJson(exported);
    expect(parsedSingle).toHaveLength(1);
    expect(parsedSingle[0].name).toBe('123 Main St');
    expect(parsedSingle[0].inputs.purchasePrice).toBe(650000);

    // Raw UnderwriteInputs object
    const parsedRaw = parseImportedScenarioJson(
      JSON.stringify({
        propertyAddress: '456 Oak Ave, Phoenix, AZ 85004',
        purchasePrice: 480000,
        unitCount: 1,
        units: [{ id: 'unit-1', label: '3/2 Home', monthlyRent: 2900 }],
      })
    );
    expect(parsedRaw).toHaveLength(1);
    expect(parsedRaw[0].inputs.units[0].monthlyRent).toBe(2900);

    // Multi-scenario array (like localStorage export)
    const parsedArray = parseImportedScenarioJson(
      JSON.stringify([
        { name: 'Deal A', inputs: { propertyAddress: '100 A St', purchasePrice: 400000 } },
        { name: 'Deal B', inputs: { propertyAddress: '200 B St', purchasePrice: 500000 } },
      ])
    );
    expect(parsedArray).toHaveLength(2);
    expect(parsedArray[1].inputs.purchasePrice).toBe(500000);
  });

  it('strips undefined values recursively for Firestore compatibility', () => {
    const cleaned = stripUndefined({
      id: 'deal-1',
      areaLabel: undefined,
      agent: { name: 'Jane', photoUrl: undefined, phone: '858-555-0100' },
      list: [1, undefined, { a: 2, b: undefined }],
    });
    expect(cleaned).toEqual({
      id: 'deal-1',
      agent: { name: 'Jane', phone: '858-555-0100' },
      list: [1, { a: 2 }],
    });
  });

  it('normalizes Firestore documents and sorts by sortOrder asc then updatedAt desc', () => {
    const d1 = normalizeDealFromFirestore('deal-b', {
      status: 'active',
      sortOrder: 2,
      agent: { name: 'Alex PM', curatorRole: 'property-manager', brokerage: 'Coastal PM · Lic #123' },
      inputs: { propertyAddress: '200 Coast Hwy', unitCount: 2, purchasePrice: 900000, units: [] },
    });
    const d2 = normalizeDealFromFirestore('deal-a', {
      status: 'archived',
      sortOrder: 1,
      agent: { name: 'Sam Agent', curatorRole: 'partner-agent' },
      inputs: { propertyAddress: '100 Main St', unitCount: 1, purchasePrice: 600000, units: [] },
    });

    expect(d1.agent.shortBrokerage).toBe('Coastal PM');
    expect(d1.inputs.units).toHaveLength(2);
    expect(d2.status).toBe('archived');

    const sorted = sortCuratedDeals([d1, d2]);
    expect(sorted.map((d) => d.id)).toEqual(['deal-a', 'deal-b']);
  });

  it('returns accurate curator role badges for team, real estate agents, property managers, and custom roles', () => {
    expect(getCuratorRoleBadge({ name: 'David & Rakesh', curatorRole: 'team', phone: '', email: '' })).toBeNull();
    expect(getCuratorRoleBadge({ name: 'Jane', curatorRole: 'partner-agent', phone: '', email: '' })).toBe('Real Estate Agent');
    expect(getCuratorRoleBadge({ name: 'Mark', curatorRole: 'property-manager', phone: '', email: '' })).toBe('Property Manager');
    expect(
      getCuratorRoleBadge({
        name: 'Pat',
        curatorRole: 'other',
        curatorRoleLabel: 'Investor Partner',
        phone: '',
        email: '',
      })
    ).toBe('Investor Partner');
  });

  it('slugifies deal IDs cleanly', () => {
    expect(slugifyDealId('4911 Campanile Dr (SDSU)')).toBe('4911-campanile-dr-sdsu');
  });
});
