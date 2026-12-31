import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  parseStreetForGis,
  formatSanDiegoApn,
  formatLosAngelesApn,
  detectCountyForAddress,
  lookupParcelNumber,
} from './parcelLookup';

describe('parcelLookup helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses street addresses with suffixes, directions, and unit numbers', () => {
    expect(parseStreetForGis('4883 Portsmouth Bay Ct')).toEqual({
      houseNumber: '4883',
      streetCore: 'PORTSMOUTH BAY',
      unit: '',
    });

    expect(parseStreetForGis('1234 N Main St #204')).toEqual({
      houseNumber: '1234',
      streetCore: 'MAIN',
      unit: '204',
    });

    expect(parseStreetForGis('5500 Carmel Mountain Rd Unit 12B')).toEqual({
      houseNumber: '5500',
      streetCore: 'CARMEL MOUNTAIN',
      unit: '12B',
    });
  });

  it('formats San Diego and Los Angeles APNs cleanly with dashes', () => {
    expect(formatSanDiegoApn('1223861400')).toBe('122-386-14-00');
    expect(formatSanDiegoApn('12238614')).toBe('122-386-14');
    expect(formatLosAngelesApn('4293001012')).toBe('4293-001-012');
  });

  it('routes addresses to the correct supported county by ZIP or coordinates', () => {
    expect(detectCountyForAddress({ street: '4883 Portsmouth Bay Ct', state: 'CA', zip: '92057' })).toBe('san_diego_ca');
    expect(detectCountyForAddress({ street: '2060 W Catalpa Ave', state: 'CA', zip: '92801' })).toBe('orange_ca');
    expect(detectCountyForAddress({ street: '123 Ocean Ave', state: 'CA', zip: '90401' })).toBe('los_angeles_ca');
    expect(detectCountyForAddress({ street: '100 E Camelback Rd', state: 'AZ', zip: '85012' })).toBe('maricopa_az');
    expect(detectCountyForAddress({ street: '100 Main St', state: 'FL', zip: '33101' })).toBeNull();
  });

  it('looks up San Diego parcel number and matches condo unit when multiple features return', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          features: [
            { attributes: { APN: '3041230101', SITUS_ADDRESS: 12230, SITUS_STREET: 'EL CAMINO REAL', SITUS_SUITE: '100' } },
            { attributes: { APN: '3041230102', SITUS_ADDRESS: 12230, SITUS_STREET: 'EL CAMINO REAL', SITUS_SUITE: '204' } },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await lookupParcelNumber({
      street: '12230 El Camino Real #204',
      city: 'San Diego',
      state: 'CA',
      zip: '92130',
    });

    expect(res).not.toBeNull();
    expect(res?.parcelNumber).toBe('304-123-01-02');
    expect(res?.county).toBe('San Diego County, CA');
    expect(res?.taxBillUrl).toBe('https://www.sdttc.com/');
  });
});
