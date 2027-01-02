import { describe, expect, it } from 'vitest';
import { extractFirstUrl, parseListingUrl } from './listingUrlParser';

describe('listingUrlParser', () => {
  it('parses standard Zillow homedetails URL', () => {
    const res = parseListingUrl(
      'https://www.zillow.com/homedetails/1683-Bronco-Way-Oceanside-CA-92057/16610984_zpid/'
    );
    expect(res).toMatchObject({
      source: 'Zillow',
      matched: true,
      street: '1683 Bronco Way',
      city: 'Oceanside',
      state: 'CA',
      zip: '92057',
    });
  });

  it('parses Zillow URL with multi-word city and query params', () => {
    const res = parseListingUrl(
      'Check out this home: https://www.zillow.com/homedetails/12230-El-Camino-Real-San-Diego-CA-92130/16812345_zpid/?utm_source=txtshare'
    );
    expect(res).toMatchObject({
      source: 'Zillow',
      matched: true,
      street: '12230 El Camino Real',
      city: 'San Diego',
      state: 'CA',
      zip: '92130',
    });
  });

  it('parses Zillow URL with Spanish street name and no English suffix', () => {
    const res = parseListingUrl(
      'https://www.zillow.com/homedetails/3015-Via-De-Paz-Carlsbad-CA-92010/16655555_zpid/'
    );
    expect(res).toMatchObject({
      source: 'Zillow',
      matched: true,
      street: '3015 Via de Paz',
      city: 'Carlsbad',
      state: 'CA',
      zip: '92010',
    });
  });

  it('parses Zillow URL with unit number', () => {
    const res = parseListingUrl(
      'https://www.zillow.com/homedetails/3015-Via-De-Paz-UNIT-4-Carlsbad-CA-92010/16655555_zpid/'
    );
    expect(res).toMatchObject({
      source: 'Zillow',
      matched: true,
      street: '3015 Via de Paz Unit 4',
      city: 'Carlsbad',
      state: 'CA',
      zip: '92010',
    });
  });

  it('parses Redfin URL including multi-word city and unit', () => {
    const standard = parseListingUrl(
      'https://www.redfin.com/CA/Oceanside/1495-Enchante-Way-92056/home/3564809?utm_source=ios_share'
    );
    expect(standard).toMatchObject({
      source: 'Redfin',
      matched: true,
      street: '1495 Enchante Way',
      city: 'Oceanside',
      state: 'CA',
      zip: '92056',
    });

    const withUnit = parseListingUrl(
      'https://www.redfin.com/CA/San-Diego/3015-Via-De-Paz-92010/unit-12/home/123456'
    );
    expect(withUnit).toMatchObject({
      source: 'Redfin',
      matched: true,
      street: '3015 Via de Paz Unit 12',
      city: 'San Diego',
      state: 'CA',
      zip: '92010',
    });
  });

  it('parses Realtor.com URL', () => {
    const res = parseListingUrl(
      'https://www.realtor.com/realestateandhomes-detail/2958-Cape-Cod-Cir_Carlsbad_CA_92010_M12345-67890'
    );
    expect(res).toMatchObject({
      source: 'Realtor.com',
      matched: true,
      street: '2958 Cape Cod Cir',
      city: 'Carlsbad',
      state: 'CA',
      zip: '92010',
    });
  });

  it('parses Trulia and Homes.com URLs', () => {
    const trulia = parseListingUrl(
      'https://www.trulia.com/home/1683-bronco-way-oceanside-ca-92057-16610984'
    );
    expect(trulia).toMatchObject({
      source: 'Trulia',
      matched: true,
      street: '1683 Bronco Way',
      city: 'Oceanside',
      state: 'CA',
      zip: '92057',
    });

    const homes = parseListingUrl(
      'https://www.homes.com/property/1683-bronco-way-oceanside-ca/abc123def/'
    );
    expect(homes).toMatchObject({
      source: 'Homes.com',
      matched: true,
      street: '1683 Bronco Way',
      city: 'Oceanside',
      state: 'CA',
      zip: '',
    });
  });

  it('handles opaque Paragon CollabCenter links gracefully without crashing', () => {
    const res = parseListingUrl(
      'https://sdmls.paragonrels.com/CollabLink/?id=7a8b9c0d-1234-5678-90ab-cdef12345678'
    );
    expect(res).toMatchObject({
      source: 'Paragon',
      matched: false,
      opaqueIdOnly: true,
    });
  });

  it('extracts URL from mobile share text', () => {
    expect(
      extractFirstUrl('Look at this house! https://www.redfin.com/CA/Oceanside/1495-Enchante-Way-92056/home/3564809.')
    ).toBe('https://www.redfin.com/CA/Oceanside/1495-Enchante-Way-92056/home/3564809');
  });
});
