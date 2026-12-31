/**
 * Free public County GIS Parcel Number (APN) auto-lookup utility.
 * Uses official CORS-enabled County Assessor ArcGIS REST MapServer endpoints ($0/mo, no API key):
 *  - San Diego County, CA (SanGIS / CoSD)
 *  - Orange County, CA (OCGIS)
 *  - Los Angeles County, CA (LA County eGIS)
 *  - Maricopa County, AZ (Maricopa County Assessor)
 */

export type SupportedParcelCounty = 'san_diego_ca' | 'orange_ca' | 'los_angeles_ca' | 'maricopa_az';

export interface ParcelLookupInput {
  street: string;
  city?: string;
  state?: string;
  zip?: string;
  lat?: number;
  lng?: number;
}

export interface ParcelLookupResult {
  parcelNumber: string; // Human-formatted APN (e.g., "122-386-14-00")
  rawApn: string;
  county: string;
  taxBillUrl?: string;
}

export interface ParsedStreetParts {
  houseNumber: string;
  streetCore: string; // Uppercase core street name without pre-direction, suffix, or unit
  unit: string; // Optional suite/unit/apt number
}

const PRE_DIRECTIONS = new Set(['N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW', 'NORTH', 'SOUTH', 'EAST', 'WEST']);
const STREET_SUFFIXES = new Set([
  'ST', 'STREET', 'AVE', 'AVENUE', 'RD', 'ROAD', 'DR', 'DRIVE', 'LN', 'LANE',
  'CT', 'COURT', 'WAY', 'PL', 'PLACE', 'BLVD', 'BOULEVARD', 'PKWY', 'PARKWAY',
  'CIR', 'CIRCLE', 'TRL', 'TRAIL', 'TER', 'TERRACE', 'PT', 'POINT', 'LOOP',
  'CV', 'COVE', 'PASS', 'PATH', 'WALK', 'ROW', 'SQ', 'SQUARE', 'ALY', 'ALLEY',
  'HWY', 'HIGHWAY', 'CAMINO', 'CALLE', 'PASEO', 'VIA', 'VISTA', 'AVENIDA',
]);

/** Escape single quotes for ArcGIS SQL WHERE clauses */
function sqlEscape(val: string): string {
  return val.replace(/'/g, "''").replace(/[;\\]/g, '').trim();
}

/**
 * Parse a US street address into house number, core street name, and optional unit/suite.
 * Examples:
 *  - "4883 Portsmouth Bay Ct" -> { houseNumber: "4883", streetCore: "PORTSMOUTH BAY", unit: "" }
 *  - "1234 N Main St #204" -> { houseNumber: "1234", streetCore: "MAIN", unit: "204" }
 *  - "5500 Carmel Mountain Rd Unit 12B" -> { houseNumber: "5500", streetCore: "CARMEL MOUNTAIN", unit: "12B" }
 */
export function parseStreetForGis(street: string): ParsedStreetParts {
  const cleaned = (street || '').trim();
  if (!cleaned) return { houseNumber: '', streetCore: '', unit: '' };

  // Extract trailing unit/apt/suite/#
  let unit = '';
  let withoutUnit = cleaned;
  const unitMatch = cleaned.match(/(?:\s+(?:unit|apt|apartment|ste|suite|bldg|lot)\s*#?\s*|\s+#\s*)([A-Za-z0-9-]+)\s*$/i);
  if (unitMatch) {
    unit = unitMatch[1].toUpperCase();
    withoutUnit = cleaned.slice(0, unitMatch.index).trim();
  }

  const numMatch = withoutUnit.match(/^(\d+)(?:\s+(.+))?$/);
  if (!numMatch) {
    return { houseNumber: '', streetCore: withoutUnit.toUpperCase(), unit };
  }

  const houseNumber = numMatch[1];
  const rest = (numMatch[2] || '').replace(/[.,]/g, ' ').trim();
  const tokens = rest.split(/\s+/).filter(Boolean).map((t) => t.toUpperCase());

  // Strip leading directional if multiple tokens remain
  if (tokens.length > 1 && PRE_DIRECTIONS.has(tokens[0])) {
    tokens.shift();
  }
  // Strip trailing post-directional
  if (tokens.length > 1 && PRE_DIRECTIONS.has(tokens[tokens.length - 1])) {
    tokens.pop();
  }
  // Strip trailing street suffix (only if it's not a Spanish prefix like VIA/CAMINO at start)
  if (tokens.length > 1 && STREET_SUFFIXES.has(tokens[tokens.length - 1])) {
    tokens.pop();
  }

  return {
    houseNumber,
    streetCore: tokens.join(' '),
    unit,
  };
}

/** Format a 10-digit San Diego APN ("1223861400" -> "122-386-14-00") */
export function formatSanDiegoApn(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6, 8)}-${digits.slice(8, 10)}`;
  }
  if (digits.length === 8) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6, 8)}`;
  }
  return (raw || '').trim();
}

/** Format a 10-digit Los Angeles AIN/APN ("4293001012" -> "4293-001-012") */
export function formatLosAngelesApn(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7, 10)}`;
  }
  return (raw || '').trim();
}

/** Identify which supported free County GIS server covers this address */
export function detectCountyForAddress(input: ParcelLookupInput): SupportedParcelCounty | null {
  const state = (input.state || '').trim().toUpperCase();
  const zip5 = (input.zip || '').replace(/\D/g, '').slice(0, 5);
  const zipNum = zip5.length === 5 ? Number(zip5) : 0;

  // 1. Exact ZIP prefix routing (fastest & most unambiguous)
  if (zipNum >= 91900 && zipNum <= 92199) return 'san_diego_ca';
  if (zipNum >= 92600 && zipNum <= 92899) return 'orange_ca';
  if ((zipNum >= 90000 && zipNum <= 91899) || (zipNum >= 93500 && zipNum <= 93599)) return 'los_angeles_ca';
  if (zipNum >= 85000 && zipNum <= 85399) return 'maricopa_az';

  // 2. Coordinate bounding-box fallback
  if (typeof input.lat === 'number' && typeof input.lng === 'number') {
    const { lat, lng } = input;
    if (lat >= 32.53 && lat <= 33.51 && lng >= -117.61 && lng <= -116.08) return 'san_diego_ca';
    if (lat >= 33.38 && lat <= 33.95 && lng >= -118.12 && lng <= -117.41) return 'orange_ca';
    if (lat >= 33.7 && lat <= 34.82 && lng >= -118.95 && lng <= -117.65) return 'los_angeles_ca';
    if (lat >= 32.5 && lat <= 34.05 && lng >= -113.34 && lng <= -111.04) return 'maricopa_az';
  }

  // 3. State-only fallback for known cities if ZIP/coords missing
  const city = (input.city || '').trim().toLowerCase();
  if (state === 'CA' && /san diego|oceanside|carlsbad|encinitas|vista|san marcos|escondido|poway|chula vista|la mesa|el cajon|santee|coronado|del mar|solana beach|national city|imperial beach|ramona|fallbrook|alpine|bonita|lakeside|spring valley|la jolla/.test(city)) {
    return 'san_diego_ca';
  }
  if (state === 'AZ' && /phoenix|scottsdale|mesa|chandler|gilbert|tempe|glendale|peoria|surprise|goodyear|avondale|buckeye|fountain hills|paradise valley|cave creek/.test(city)) {
    return 'maricopa_az';
  }

  return null;
}

/** Return an official County Treasurer-Tax Collector lookup link when available */
export function getCountyTaxLookupUrl(parcelNumber?: string, state?: string, zip?: string): { label: string; url: string } | null {
  if (!parcelNumber?.trim()) return null;
  const county = detectCountyForAddress({ street: '', state, zip });
  if (county === 'san_diego_ca') {
    return { label: 'SD Tax Bill', url: 'https://www.sdttc.com/' };
  }
  if (county === 'orange_ca') {
    return { label: 'OC Tax Bill', url: 'https://tax.ocgov.com/tcweb/search_page.asp' };
  }
  if (county === 'los_angeles_ca') {
    return { label: 'LA Tax Bill', url: 'https://vcheck.ttc.lacounty.gov/' };
  }
  if (county === 'maricopa_az') {
    return { label: 'Maricopa Tax', url: 'https://treasurer.maricopa.gov/' };
  }
  return null;
}

interface ArcGisFeature {
  attributes?: Record<string, unknown>;
}

async function queryArcGis(baseUrl: string, params: Record<string, string>, timeoutMs = 6500): Promise<ArcGisFeature[]> {
  const qs = new URLSearchParams({
    ...params,
    returnGeometry: 'false',
    f: 'json',
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/query?${qs.toString()}`, { signal: controller.signal });
    if (!res.ok) return [];
    const json = (await res.json()) as { features?: ArcGisFeature[]; error?: unknown };
    if (json.error || !Array.isArray(json.features)) return [];
    return json.features;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function buildSpatialParams(lat: number, lng: number, distanceMeters = 0): Record<string, string> {
  const base: Record<string, string> = {
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    resultRecordCount: '5',
  };
  if (distanceMeters > 0) {
    base.distance = String(distanceMeters);
    base.units = 'esriSRUnit_Meter';
  }
  return base;
}

function pickBestUnitMatch(features: ArcGisFeature[], unitField: string, targetUnit: string): ArcGisFeature | undefined {
  if (features.length === 0) return undefined;
  if (!targetUnit) return features[0];
  const norm = targetUnit.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const exact = features.find((f) => {
    const val = String(f.attributes?.[unitField] || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
    return val === norm;
  });
  return exact || features[0];
}

async function lookupSanDiego(input: ParcelLookupInput): Promise<ParcelLookupResult | null> {
  const url = 'https://gis-public.sandiegocounty.gov/arcgis/rest/services/cosd_warehouse/parcels_all_for_public_use/MapServer/0';
  const outFields = 'APN,APN_8,SITUS_ADDRESS,SITUS_STREET,SITUS_SUITE,SITUS_ZIP';
  const parsed = parseStreetForGis(input.street);
  const zip5 = (input.zip || '').replace(/\D/g, '').slice(0, 5);

  // 1. Address attribute query (handles condos/units cleanly!)
  if (parsed.houseNumber && parsed.streetCore) {
    const clauses = [
      `SITUS_ADDRESS=${Number(parsed.houseNumber)}`,
      `SITUS_STREET LIKE '${sqlEscape(parsed.streetCore)}%'`,
    ];
    if (zip5.length === 5) {
      clauses.push(`SITUS_ZIP LIKE '${zip5}%'`);
    }
    const features = await queryArcGis(url, {
      where: clauses.join(' AND '),
      outFields,
      resultRecordCount: '10',
    });
    const best = pickBestUnitMatch(features, 'SITUS_SUITE', parsed.unit);
    const raw = String(best?.attributes?.APN || best?.attributes?.APN_8 || '').trim();
    if (raw) {
      return {
        parcelNumber: formatSanDiegoApn(raw),
        rawApn: raw,
        county: 'San Diego County, CA',
        taxBillUrl: 'https://www.sdttc.com/',
      };
    }
  }

  // 2. Spatial point-in-polygon fallback (and 20m curb buffer fallback)
  if (typeof input.lat === 'number' && typeof input.lng === 'number') {
    for (const dist of [0, 20]) {
      const features = await queryArcGis(url, {
        ...buildSpatialParams(input.lat, input.lng, dist),
        outFields,
      });
      const best = pickBestUnitMatch(features, 'SITUS_SUITE', parsed.unit);
      const raw = String(best?.attributes?.APN || best?.attributes?.APN_8 || '').trim();
      if (raw) {
        return {
          parcelNumber: formatSanDiegoApn(raw),
          rawApn: raw,
          county: 'San Diego County, CA',
          taxBillUrl: 'https://www.sdttc.com/',
        };
      }
    }
  }

  return null;
}

async function lookupOrange(input: ParcelLookupInput): Promise<ParcelLookupResult | null> {
  const url = 'https://www.ocgis.com/arcpub/rest/services/Map_Layers/Parcels/MapServer/0';
  const outFields = 'ASSESSMENT_NO,SITE_ADDRESS';
  const parsed = parseStreetForGis(input.street);

  if (parsed.houseNumber && parsed.streetCore) {
    const features = await queryArcGis(url, {
      where: `SITE_ADDRESS LIKE '${sqlEscape(parsed.houseNumber)}%${sqlEscape(parsed.streetCore)}%'`,
      outFields,
      resultRecordCount: '5',
    });
    const raw = String(features[0]?.attributes?.ASSESSMENT_NO || '').trim();
    if (raw) {
      return {
        parcelNumber: raw,
        rawApn: raw,
        county: 'Orange County, CA',
        taxBillUrl: 'https://tax.ocgov.com/tcweb/search_page.asp',
      };
    }
  }

  if (typeof input.lat === 'number' && typeof input.lng === 'number') {
    for (const dist of [0, 20]) {
      const features = await queryArcGis(url, {
        ...buildSpatialParams(input.lat, input.lng, dist),
        outFields,
      });
      const raw = String(features[0]?.attributes?.ASSESSMENT_NO || '').trim();
      if (raw) {
        return {
          parcelNumber: raw,
          rawApn: raw,
          county: 'Orange County, CA',
          taxBillUrl: 'https://tax.ocgov.com/tcweb/search_page.asp',
        };
      }
    }
  }

  return null;
}

async function lookupLosAngeles(input: ParcelLookupInput): Promise<ParcelLookupResult | null> {
  const url = 'https://public.gis.lacounty.gov/public/rest/services/LACounty_Cache/LACounty_Parcel/MapServer/0';
  const outFields = 'APN,AIN,SitusHouseNo,SitusStreet,SitusUnit,SitusZIP';
  const parsed = parseStreetForGis(input.street);
  const zip5 = (input.zip || '').replace(/\D/g, '').slice(0, 5);

  if (parsed.houseNumber && parsed.streetCore) {
    const clauses = [
      `SitusHouseNo='${sqlEscape(parsed.houseNumber)}'`,
      `SitusStreet LIKE '%${sqlEscape(parsed.streetCore)}%'`,
    ];
    if (zip5.length === 5) {
      clauses.push(`SitusZIP LIKE '${zip5}%'`);
    }
    const features = await queryArcGis(url, {
      where: clauses.join(' AND '),
      outFields,
      resultRecordCount: '10',
    });
    const best = pickBestUnitMatch(features, 'SitusUnit', parsed.unit);
    const raw = String(best?.attributes?.APN || best?.attributes?.AIN || '').trim();
    if (raw) {
      return {
        parcelNumber: raw.includes('-') ? raw : formatLosAngelesApn(raw),
        rawApn: raw,
        county: 'Los Angeles County, CA',
        taxBillUrl: 'https://vcheck.ttc.lacounty.gov/',
      };
    }
  }

  if (typeof input.lat === 'number' && typeof input.lng === 'number') {
    for (const dist of [0, 20]) {
      const features = await queryArcGis(url, {
        ...buildSpatialParams(input.lat, input.lng, dist),
        outFields,
      });
      const best = pickBestUnitMatch(features, 'SitusUnit', parsed.unit);
      const raw = String(best?.attributes?.APN || best?.attributes?.AIN || '').trim();
      if (raw) {
        return {
          parcelNumber: raw.includes('-') ? raw : formatLosAngelesApn(raw),
          rawApn: raw,
          county: 'Los Angeles County, CA',
          taxBillUrl: 'https://vcheck.ttc.lacounty.gov/',
        };
      }
    }
  }

  return null;
}

async function lookupMaricopa(input: ParcelLookupInput): Promise<ParcelLookupResult | null> {
  const url = 'https://gis.mcassessor.maricopa.gov/arcgis/rest/services/MaricopaDynamicQueryService/MapServer/3';
  const outFields = 'APN_DASH,APN,PHYSICAL_STREET_NUM,PHYSICAL_STREET_NAME,PHYSICAL_SUITE';
  const parsed = parseStreetForGis(input.street);

  if (parsed.houseNumber && parsed.streetCore) {
    const features = await queryArcGis(url, {
      where: `PHYSICAL_STREET_NUM='${sqlEscape(parsed.houseNumber)}' AND PHYSICAL_STREET_NAME LIKE '${sqlEscape(parsed.streetCore)}%'`,
      outFields,
      resultRecordCount: '10',
    });
    const best = pickBestUnitMatch(features, 'PHYSICAL_SUITE', parsed.unit);
    const raw = String(best?.attributes?.APN_DASH || best?.attributes?.APN || '').trim();
    if (raw) {
      return {
        parcelNumber: raw,
        rawApn: String(best?.attributes?.APN || raw),
        county: 'Maricopa County, AZ',
        taxBillUrl: 'https://treasurer.maricopa.gov/',
      };
    }
  }

  if (typeof input.lat === 'number' && typeof input.lng === 'number') {
    for (const dist of [0, 20]) {
      const features = await queryArcGis(url, {
        ...buildSpatialParams(input.lat, input.lng, dist),
        outFields,
      });
      const best = pickBestUnitMatch(features, 'PHYSICAL_SUITE', parsed.unit);
      const raw = String(best?.attributes?.APN_DASH || best?.attributes?.APN || '').trim();
      if (raw) {
        return {
          parcelNumber: raw,
          rawApn: String(best?.attributes?.APN || raw),
          county: 'Maricopa County, AZ',
          taxBillUrl: 'https://treasurer.maricopa.gov/',
        };
      }
    }
  }

  return null;
}

/**
 * Look up Assessor Parcel Number (APN) from free public County GIS ArcGIS REST endpoints.
 * Returns null gracefully if the county is unsupported or no match is found.
 */
export async function lookupParcelNumber(input: ParcelLookupInput): Promise<ParcelLookupResult | null> {
  const county = detectCountyForAddress(input);
  if (!county) return null;

  switch (county) {
    case 'san_diego_ca':
      return lookupSanDiego(input);
    case 'orange_ca':
      return lookupOrange(input);
    case 'los_angeles_ca':
      return lookupLosAngeles(input);
    case 'maricopa_az':
      return lookupMaricopa(input);
    default:
      return null;
  }
}
