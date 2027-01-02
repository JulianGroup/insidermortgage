/**
 * Zero-scraping client-side listing URL parser for HomeSearch.
 * Extracts street address, city, state, and ZIP directly from Zillow, Redfin,
 * Realtor.com, Trulia, Homes.com, Compass, and Paragon/MLS URLs.
 */

export type ListingSource =
  | 'Zillow'
  | 'Redfin'
  | 'Realtor.com'
  | 'Trulia'
  | 'Homes.com'
  | 'Compass'
  | 'Paragon'
  | 'Listing Link';

export interface ParsedListingUrl {
  /** Normalized clean URL (extracted if user pasted share text containing a URL) */
  url: string;
  source: ListingSource;
  /** True if an address was successfully extracted from the URL */
  matched: boolean;
  /** True for opaque MLS/Paragon links that use an internal ID instead of an address */
  opaqueIdOnly?: boolean;
  street: string;
  city: string;
  state: string;
  zip: string;
}

const US_STATES = new Set([
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY', 'DC',
]);

// Common street suffixes (both abbreviated and full) used to find the boundary between street and city
const STREET_SUFFIXES = new Set([
  'st', 'street', 'ave', 'avenue', 'rd', 'road', 'dr', 'drive', 'ln', 'lane',
  'ct', 'court', 'cir', 'circle', 'pl', 'place', 'way', 'blvd', 'boulevard',
  'pkwy', 'parkway', 'trl', 'trail', 'ter', 'terrace', 'loop', 'pass', 'path',
  'run', 'walk', 'xing', 'crossing', 'cv', 'cove', 'pt', 'point', 'vw', 'view',
  'hts', 'heights', 'sq', 'square', 'plz', 'plaza', 'aly', 'alley', 'hwy',
  'highway', 'fwy', 'freeway', 'expy', 'expressway', 'real', 'row', 'gln', 'glen',
  'knl', 'knoll', 'mdw', 'meadow', 'mdws', 'meadows', 'rdg', 'ridge', 'vis', 'vista',
  'crk', 'creek', 'bch', 'beach', 'bay', 'park', 'pky', 'mall', 'oval', 'spur',
  'pike', 'bend', 'blf', 'bluff', 'brg', 'bridge', 'cyn', 'canyon', 'clb', 'club',
  'cmn', 'common', 'cor', 'corner', 'crs', 'course', 'est', 'estate', 'fld', 'field',
  'gdn', 'garden', 'grv', 'grove', 'hl', 'hill', 'hls', 'hills', 'holw', 'hollow',
  'inlt', 'inlet', 'is', 'island', 'lndg', 'landing', 'lk', 'lake', 'mnr', 'manor',
  'mt', 'mount', 'orch', 'orchard', 'pnes', 'pines', 'pr', 'prairie', 'rst', 'rest',
  'shl', 'shoal', 'shr', 'shore', 'spg', 'spring', 'spgs', 'springs', 'sta', 'station',
  'trce', 'trace', 'vly', 'valley', 'wls', 'wells',
]);

const DIRECTIONALS = new Set(['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw', 'north', 'south', 'east', 'west']);
const UNIT_KEYWORDS = new Set(['unit', 'apt', 'apartment', 'ste', 'suite', 'bldg', 'building', 'lot', 'spc', 'space', 'fl', 'floor', 'ph', 'penthouse']);

// Multi-word US cities (especially CA, AZ, FL, UT, WA) to split accurately when a street lacks a standard English suffix (e.g. "Via de Paz")
const MULTI_WORD_CITIES = [
  'rancho santa fe', 'rancho santa margarita', 'rancho cucamonga', 'rancho bernardo',
  'rancho penasquitos', 'san diego', 'chula vista', 'la jolla', 'del mar', 'el cajon',
  'la mesa', 'san marcos', 'solana beach', 'imperial beach', 'national city',
  'san ysidro', 'lemon grove', 'spring valley', 'bonita', 'cardiff by the sea',
  'valley center', 'palm springs', 'palm desert', 'newport beach', 'laguna beach',
  'laguna niguel', 'laguna hills', 'mission viejo', 'aliso viejo', 'lake forest',
  'dana point', 'san clemente', 'san juan capistrano', 'costa mesa', 'santa ana',
  'garden grove', 'huntington beach', 'fountain valley', 'seal beach', 'los alamitos',
  'buena park', 'yorba linda', 'long beach', 'los angeles', 'santa monica',
  'beverly hills', 'west hollywood', 'culver city', 'manhattan beach', 'hermosa beach',
  'redondo beach', 'palos verdes', 'rancho palos verdes', 'santa clarita', 'simi valley',
  'thousand oaks', 'westlake valley', 'westlake village', 'agoura hills', 'woodland hills',
  'sherman oaks', 'studio city', 'north hollywood', 'van nuys', 'santa barbara',
  'san luis obispo', 'san francisco', 'san jose', 'santa clara', 'mountain view',
  'palo alto', 'menlo park', 'redwood city', 'san mateo', 'daly city', 'walnut creek',
  'pleasant hill', 'san ramon', 'el dorado hills', 'elk grove', 'citrus heights',
  'las vegas', 'north las vegas', 'salt lake city', 'west valley city', 'west jordan',
  'south jordan', 'park city', 'st george', 'saint george', 'sun city', 'fountain hills',
  'paradise valley', 'cave creek', 'san tan valley', 'queen creek', 'casa grande',
  'lake havasu city', 'boca raton', 'fort lauderdale', 'west palm beach', 'coral gables',
  'miami beach', 'st petersburg', 'saint petersburg', 'cape coral', 'fort myers',
  'naples', 'winter park', 'delray beach', 'boynton beach', 'pompano beach',
  'federal way', 'mercer island', 'bainbridge island', 'gig harbor', 'university place',
  'bonney lake', 'maple valley', 'new york', 'jersey city', 'fort worth', 'san antonio',
  'el paso', 'round rock', 'cedar park', 'sugar land', 'the woodlands', 'colorado springs',
];

const LOWERCASE_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'of', 'the', 'by', 'and']);

function titleCase(text: string): string {
  const words = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words
    .map((w, idx) => {
      const lower = w.toLowerCase();
      // Keep uppercase abbreviations like NW, NE, SW, SE or unit numbers like 2B
      if (/^(ne|nw|se|sw)$/i.test(w)) return w.toUpperCase();
      if (/^\d+[a-z]{1,2}$/i.test(w)) return w.toUpperCase();
      if (idx > 0 && LOWERCASE_WORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function detectSource(hostname: string): ListingSource {
  const h = hostname.toLowerCase();
  if (h.includes('zillow.com')) return 'Zillow';
  if (h.includes('redfin.com')) return 'Redfin';
  if (h.includes('realtor.com')) return 'Realtor.com';
  if (h.includes('trulia.com')) return 'Trulia';
  if (h.includes('homes.com')) return 'Homes.com';
  if (h.includes('compass.com')) return 'Compass';
  if (h.includes('paragonrels.com') || h.includes('paragon') || h.includes('crmls') || h.includes('sdmls')) {
    return 'Paragon';
  }
  return 'Listing Link';
}

/**
 * Splits a combined hyphenated "street-and-city" slug (e.g. "1683-Bronco-Way-Oceanside"
 * or "3015-Via-De-Paz-Carlsbad" or "12230-El-Camino-Real-San-Diego") into { street, city }.
 */
function splitStreetAndCityTokens(tokens: string[]): { street: string; city: string } {
  if (tokens.length <= 1) {
    return { street: titleCase(tokens.join(' ')), city: '' };
  }

  // 1. Check known multi-word cities at the tail of the tokens first (longest match wins)
  const lowerTokens = tokens.map((t) => t.toLowerCase());
  const joinedLower = lowerTokens.join(' ');
  let bestCityLen = 0;
  for (const city of MULTI_WORD_CITIES) {
    const cityWords = city.split(' ');
    if (cityWords.length < 2 || cityWords.length >= tokens.length) continue;
    if (joinedLower.endsWith(` ${city}`)) {
      if (cityWords.length > bestCityLen) bestCityLen = cityWords.length;
    }
  }
  if (bestCityLen > 0) {
    const streetTokens = tokens.slice(0, tokens.length - bestCityLen);
    const cityTokens = tokens.slice(tokens.length - bestCityLen);
    return {
      street: titleCase(streetTokens.join(' ')),
      city: titleCase(cityTokens.join(' ')),
    };
  }

  // 2. Look for the last street suffix (e.g. Way, Cir, St, Dr, Ave, Rd, Blvd, Ct, Pl, Real...)
  //    followed optionally by a directional (N/S/E/W) and/or a unit (Unit 4, Apt 2B, #4)
  let splitIdx = -1;
  for (let i = 1; i < tokens.length - 1; i++) {
    if (STREET_SUFFIXES.has(lowerTokens[i])) {
      let endIdx = i + 1;
      // Consume trailing directional (e.g. "Main St NW")
      if (endIdx < tokens.length - 1 && DIRECTIONALS.has(lowerTokens[endIdx])) {
        endIdx += 1;
      }
      // Consume trailing unit keyword + identifier (e.g. "Unit 4", "Apt 2B", "Ste 100")
      if (endIdx < tokens.length - 1 && UNIT_KEYWORDS.has(lowerTokens[endIdx])) {
        endIdx += 1;
        if (endIdx < tokens.length - 1 && /^[a-z0-9#]+$/i.test(tokens[endIdx])) {
          endIdx += 1;
        }
      } else if (endIdx < tokens.length - 1 && /^#?[0-9]+[a-z]?$/i.test(tokens[endIdx])) {
        // Bare unit number after street suffix (e.g. "123-Main-St-204-Oceanside")
        endIdx += 1;
      }
      if (endIdx < tokens.length) {
        splitIdx = endIdx;
      }
    }
  }

  // 3. Also check explicit UNIT/APT keyword even without a standard English street suffix (e.g. "3015-Via-De-Paz-Unit-4-Carlsbad")
  if (splitIdx === -1) {
    for (let i = 1; i < tokens.length - 2; i++) {
      if (UNIT_KEYWORDS.has(lowerTokens[i])) {
        const endIdx = i + 2;
        if (endIdx < tokens.length) {
          splitIdx = endIdx;
        }
      }
    }
  }

  if (splitIdx > 0 && splitIdx < tokens.length) {
    return {
      street: titleCase(tokens.slice(0, splitIdx).join(' ')),
      city: titleCase(tokens.slice(splitIdx).join(' ')),
    };
  }

  // 4. Fallback: assume last token is the single-word city (e.g. "3015-Via-De-Paz-Carlsbad")
  return {
    street: titleCase(tokens.slice(0, -1).join(' ')),
    city: titleCase(tokens[tokens.length - 1]),
  };
}

/**
 * Parses a standard hyphenated slug ending in `-ST-ZIP` or `-ST`
 * e.g. "1683-Bronco-Way-Oceanside-CA-92057" or "1683-bronco-way-oceanside-ca"
 */
function parseHyphenAddressSlug(slug: string): { street: string; city: string; state: string; zip: string } | null {
  const cleaned = decodeURIComponent(slug).replace(/^\/+|\/+$/g, '').trim();
  if (!cleaned) return null;

  // Strip trailing numeric listing ID if present (e.g. Trulia "...-ca-92057-16610984")
  const tokens = cleaned.split(/[-+]+/).filter(Boolean);
  if (tokens.length < 3) return null;

  // Find state + optional 5-digit zip near the end
  let stateIdx = -1;
  let zip = '';

  for (let i = tokens.length - 1; i >= 2; i--) {
    const t = tokens[i].toUpperCase();
    if (US_STATES.has(t)) {
      const next = tokens[i + 1] || '';
      if (/^\d{5}$/.test(next)) {
        stateIdx = i;
        zip = next;
        break;
      }
      if (i === tokens.length - 1) {
        stateIdx = i;
        break;
      }
    }
  }

  if (stateIdx < 2) return null;
  const state = tokens[stateIdx].toUpperCase();
  const beforeState = tokens.slice(0, stateIdx);
  // Must start with a street number (e.g. "1683")
  if (!/^\d+[a-z]?$/i.test(beforeState[0])) return null;

  const { street, city } = splitStreetAndCityTokens(beforeState);
  if (!street) return null;

  return { street, city, state, zip };
}

/**
 * Extracts the first HTTP(S) URL from raw input (handles mobile share messages like
 * "Check out this home on Zillow: https://www.zillow.com/homedetails/...").
 */
export function extractFirstUrl(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const match = trimmed.match(/https?:\/\/[^\s"'<>]+/i);
  if (!match) return null;
  // Trim trailing punctuation often attached in SMS/email shares
  return match[0].replace(/[.,;!?)]+$/, '');
}

/**
 * Parses a pasted Zillow, Redfin, Realtor.com, Trulia, Homes.com, Compass, or Paragon URL
 * and returns extracted address components without any network requests or scraping.
 */
export function parseListingUrl(rawInput: string): ParsedListingUrl | null {
  const extracted = extractFirstUrl(rawInput);
  if (!extracted) return null;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(extracted);
  } catch {
    return null;
  }

  const host = parsedUrl.hostname.toLowerCase();
  const source = detectSource(host);
  const pathSegments = parsedUrl.pathname.split('/').filter(Boolean);

  // 1. Redfin: /CA/Oceanside/1495-Enchante-Way-92056/home/3564809
  //    or with unit: /CA/Carlsbad/3015-Via-De-Paz-92010/unit-12/home/123456
  if (host.includes('redfin.com') && pathSegments.length >= 3) {
    const st = pathSegments[0].toUpperCase();
    if (US_STATES.has(st)) {
      const city = titleCase(decodeURIComponent(pathSegments[1]).replace(/-/g, ' '));
      const streetZipSlug = decodeURIComponent(pathSegments[2]);
      const zipMatch = streetZipSlug.match(/^(.*?)-(\d{5})$/);
      let street = zipMatch
        ? titleCase(zipMatch[1].replace(/-/g, ' '))
        : titleCase(streetZipSlug.replace(/-/g, ' '));
      const zip = zipMatch ? zipMatch[2] : '';

      // Check for /unit-12/ segment
      const unitSeg = pathSegments[3] || '';
      if (/^unit-/i.test(unitSeg)) {
        const unitLabel = titleCase(decodeURIComponent(unitSeg).replace(/-/g, ' '));
        street = `${street} ${unitLabel}`;
      }

      if (street && /^\d/.test(street)) {
        return { url: extracted, source: 'Redfin', matched: true, street, city, state: st, zip };
      }
    }
  }

  // 2. Realtor.com: /realestateandhomes-detail/1683-Bronco-Way_Oceanside_CA_92057_M12345-67890
  if (host.includes('realtor.com')) {
    const detailIdx = pathSegments.findIndex((s) => s.toLowerCase() === 'realestateandhomes-detail');
    const slug = detailIdx >= 0 ? pathSegments[detailIdx + 1] : '';
    if (slug) {
      const parts = decodeURIComponent(slug).split('_');
      if (parts.length >= 4) {
        const street = titleCase(parts[0].replace(/-/g, ' '));
        const city = titleCase(parts[1].replace(/-/g, ' '));
        const state = parts[2].toUpperCase();
        const zip = /^\d{5}$/.test(parts[3]) ? parts[3] : '';
        if (street && US_STATES.has(state)) {
          return { url: extracted, source: 'Realtor.com', matched: true, street, city, state, zip };
        }
      }
    }
  }

  // 3. Zillow: /homedetails/1683-Bronco-Way-Oceanside-CA-92057/16610984_zpid/
  //    or /b/1683-Bronco-Way-Oceanside-CA-...
  if (host.includes('zillow.com')) {
    const hdIdx = pathSegments.findIndex((s) => s.toLowerCase() === 'homedetails' || s.toLowerCase() === 'b');
    const slug = hdIdx >= 0 ? pathSegments[hdIdx + 1] : '';
    if (slug) {
      const parsed = parseHyphenAddressSlug(slug);
      if (parsed) {
        return { url: extracted, source: 'Zillow', matched: true, ...parsed };
      }
    }
  }

  // 4. Trulia: /home/1683-bronco-way-oceanside-ca-92057-16610984
  //    or /p/ca/oceanside/1683-bronco-way-oceanside-ca-92057--16610984
  if (host.includes('trulia.com')) {
    for (const seg of pathSegments) {
      const cleaned = seg.split('--')[0];
      const parsed = parseHyphenAddressSlug(cleaned);
      if (parsed) {
        return { url: extracted, source: 'Trulia', matched: true, ...parsed };
      }
    }
  }

  // 5. Homes.com / Compass / Generic slug in path or hash (also catches Paragon links with address slugs)
  const hashSegments = (parsedUrl.hash || '').replace(/^#\/?/, '').split('/').filter(Boolean);
  for (const seg of [...pathSegments, ...hashSegments]) {
    const parsed = parseHyphenAddressSlug(seg);
    if (parsed) {
      return { url: extracted, source, matched: true, ...parsed };
    }
  }

  // 6. Query parameters (some MLS / Paragon / custom share links put ?address=...&city=...&state=...&zip=...)
  const qp = parsedUrl.searchParams;
  const qAddr = (qp.get('address') || qp.get('street') || qp.get('addr') || '').trim();
  if (qAddr) {
    const qCity = (qp.get('city') || '').trim();
    const qState = (qp.get('state') || qp.get('st') || '').trim().toUpperCase();
    const qZip = (qp.get('zip') || qp.get('zipcode') || qp.get('postal') || '').trim();
    return {
      url: extracted,
      source,
      matched: true,
      street: titleCase(qAddr),
      city: titleCase(qCity),
      state: US_STATES.has(qState) ? qState : '',
      zip: /^\d{5}/.test(qZip) ? qZip.slice(0, 5) : '',
    };
  }

  // 7. Recognized Paragon / MLS opaque link (GUID / CollabLink ID without address in URL)
  if (source === 'Paragon') {
    return {
      url: extracted,
      source: 'Paragon',
      matched: false,
      opaqueIdOnly: true,
      street: '',
      city: '',
      state: '',
      zip: '',
    };
  }

  return {
    url: extracted,
    source,
    matched: false,
    street: '',
    city: '',
    state: '',
    zip: '',
  };
}
