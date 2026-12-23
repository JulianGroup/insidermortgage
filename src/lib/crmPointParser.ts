import * as XLSX from 'xlsx';
import {
  encryptSsn,
  isPlaceholderSsn,
  normalizeSsnDigits,
  type UnlockedVault,
} from './crmCrypto';
import {
  buildDisplayName,
  createEmptyHoa,
  createEmptyInsurance,
  createEmptySolar,
  createEmptyTrust,
  createEmptyVendorProfile,
  formatPersonName,
  makeId,
  normalizeAgentName,
  titleCaseName,
  type CrmContact,
  type CrmPerson,
  type CrmProperty,
  type CrmTransaction,
  type LoanCategory,
  type PropertyOccupancy,
} from './crmTypes';

export interface PointRow {
  Filename?: string;
  Agent?: string;
  'Borrower First Name'?: string;
  'Borrower Middle Name'?: string;
  'Borrower Last Name'?: string;
  'Borrower SSN'?: string | number;
  'Borrower DOB'?: string | number;
  'Borrower Email'?: string;
  'Borrower Cell'?: string | number;
  'Present Address'?: string;
  'Present Address City'?: string;
  'Present Address State'?: string;
  'Present Address Zip Code'?: string | number;
  'Co-Borrower First Name'?: string;
  'Co-Borrower Middle Name'?: string;
  'Co-Borrower Last Name'?: string;
  'Co-Borrower SSN'?: string | number;
  'Co-Borrower DOB'?: string | number;
  'Co-Borrower Email'?: string;
  'Co-Borrower Cell'?: string | number;
  'Subject Property Address'?: string;
  'Subject Property City'?: string;
  'Subject Property State'?: string;
  'Subject Property Zip Code'?: string | number;
  Lender?: string;
  'Loan Amount'?: string | number;
  Rate?: string | number;
  Program?: string;
  'P&I Payment'?: string | number;
  'A/V Value'?: string | number;
  LTV?: string | number;
  'Fund Date'?: string | number;
  'Impounds (y/n)'?: string;
  'Application Date'?: string | number;
}

export interface PointImportStats {
  totalRows: number;
  fundedRows: number;
  unfundedRows: number;
  uniquePeople: number;
  totalHouseholds: number;
  singleHouseholds: number;
  coupleHouseholds: number;
  multiMemberClusters: number;
  rowsWithoutSsn: number;
  placeholderSsnRows: number;
  uniqueProperties: number;
  agentCounts: { agent: string; loanCount: number; householdCount: number }[];
  earliestFundDate: string;
  latestFundDate: string;
}

export interface PointParseResult {
  contacts: CrmContact[];
  stats: PointImportStats;
}

function parseNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/[$,%\s,]/g, '').trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function parseExcelDateToIso(val: unknown, isDob = false): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number' && Number.isFinite(val)) {
    // Valid Excel serial range ~1905..2060
    if (val > 1800 && val < 65000) {
      const dt = new Date(Math.round((val - 25569) * 86400 * 1000));
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      if (isDob && (y < 1910 || y > 2015)) return '';
      if (!isDob && (y < 1985 || y > 2035)) return '';
      return `${y}-${m}-${d}`;
    }
    return '';
  }

  const s = String(val).trim();
  if (!s) return '';

  // Already YYYY-MM-DD
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (iso) {
    const y = Number(iso[1]);
    if (isDob && (y < 1910 || y > 2015)) return '';
    if (!isDob && (y < 1985 || y > 2035)) return '';
    return `${y}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }

  // MM/DD/YYYY (with optional timestamp)
  const mdy = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(s);
  if (mdy) {
    const mm = Number(mdy[1]);
    const dd = Number(mdy[2]);
    let yy = Number(mdy[3]);
    if (yy < 100) yy += yy >= 30 ? 1900 : 2000;
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return '';
    if (isDob && (yy < 1910 || yy > 2015)) return '';
    if (!isDob && (yy < 1985 || yy > 2035)) return '';
    return `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  }
  return '';
}

function cleanEmailAndPhone(
  rawEmail: unknown,
  rawPhone: unknown
): { email: string; phone: string } {
  let email = '';
  let phone = '';

  const processToken = (raw: unknown) => {
    const s = String(raw ?? '').trim().replace(/^'+|'+$/g, '');
    if (!s) return;
    if (s.includes('@') && !s.includes(' ')) {
      if (!email) email = s.toLowerCase();
      return;
    }
    const emailMatch = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(s);
    if (emailMatch && !email) {
      email = emailMatch[0].toLowerCase();
    }
    const digits = s.replace(/\D/g, '');
    if (digits.length === 10 && !phone) {
      phone = `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
    } else if (digits.length === 11 && digits.startsWith('1') && !phone) {
      phone = `${digits.slice(1, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`;
    }
  };

  processToken(rawEmail);
  processToken(rawPhone);
  return { email, phone };
}

function normalizeStreetKey(street: string, zip: string): string {
  const s = String(street || '')
    .toUpperCase()
    .replace(/\./g, '')
    .replace(/\bSTREET\b/g, 'ST')
    .replace(/\bAVENUE\b/g, 'AVE')
    .replace(/\bDRIVE\b/g, 'DR')
    .replace(/\bROAD\b/g, 'RD')
    .replace(/\bCOURT\b/g, 'CT')
    .replace(/\bLANE\b/g, 'LN')
    .replace(/\bPLACE\b/g, 'PL')
    .replace(/\bCIRCLE\b/g, 'CIR')
    .replace(/\bBOULEVARD\b/g, 'BLVD')
    .replace(/\bPARKWAY\b/g, 'PKWY')
    .replace(/\bWAY\b/g, 'WY')
    .replace(/\bTERRACE\b/g, 'TER')
    .replace(/\bAPT\b|\bUNIT\b|\bSTE\b|\bSUITE\b/g, '#')
    .replace(/[^A-Z0-9#]+/g, ' ')
    .trim();
  const z = String(zip || '').replace(/\D/g, '').slice(0, 5);
  return s ? `${s}|${z}` : '';
}

function classifyLoanCategory(program: string, filename: string): LoanCategory {
  const txt = `${program} ${filename}`.toUpperCase();
  if (txt.includes('REVERSE') || txt.includes('HECM')) return 'Reverse';
  if (txt.includes('HELOC') || txt.includes('P+') || txt.includes('P-') || txt.includes('PRIME')) {
    return 'HELOC';
  }
  if (
    txt.includes('2ND TD') ||
    txt.includes('3RD TD') ||
    txt.includes('HELOAN') ||
    txt.includes('DUE IN 15 2ND') ||
    txt.includes('DUE IN 10 2ND')
  ) {
    return '2nd TD';
  }
  if (txt.includes('VA ') || txt.includes('IRRL') || txt.includes('IRRRL')) return 'VA';
  if (txt.includes('FHA')) return 'FHA';
  if (
    txt.includes('ARM') ||
    txt.includes('MTA') ||
    txt.includes('LIBOR') ||
    txt.includes('COFI') ||
    txt.includes('NEG-AM') ||
    txt.includes('NEG AM') ||
    txt.includes('5/1') ||
    txt.includes('7/1') ||
    txt.includes('10/1') ||
    txt.includes('3/1') ||
    txt.includes('5/6')
  ) {
    return 'ARM';
  }
  if (
    txt.includes('FIX') ||
    txt.includes('BALLOON') ||
    txt.includes('30 YR') ||
    txt.includes('15 YR') ||
    txt.includes('20 YR') ||
    txt.includes('10 YR') ||
    txt.includes('CONF') ||
    txt.includes('JUMBO')
  ) {
    return 'Fixed';
  }
  return 'Other';
}

function inferOccupancy(
  filename: string,
  subjectKey: string,
  presentKey: string
): PropertyOccupancy {
  const fn = String(filename || '').toUpperCase();
  if (/\bNOO\b|RENTAL|INVEST/i.test(fn)) return 'investment';
  if (/2ND\s*HOME|2ND\s*HM|SECOND\s*HOME|VACATION|\(2ND\)|-\s*2ND\s*\(/i.test(fn)) {
    return 'second_home';
  }
  if (subjectKey && presentKey && subjectKey === presentKey) return 'primary';
  return 'unknown';
}

function extractLenderHint(lenderCell: string, program: string, filename: string): string {
  const direct = String(lenderCell || '').trim();
  if (direct) return direct;
  const txt = `${program} ${filename}`;
  const hints: [RegExp, string][] = [
    [/\bChase\b/i, 'Chase'],
    [/\bWells\b|\bWFB\b/i, 'Wells Fargo'],
    [/\bNatl City\b|\bNational City\b|\bNCM\b/i, 'National City'],
    [/\bWAMU\b/i, 'Washington Mutual'],
    [/\bCiti\b/i, 'Citi'],
    [/\bQuicken\b/i, 'Quicken Loans'],
    [/\bUSB\b|\bUS\s*Bank\b/i, 'US Bank'],
    [/\bCountrywide\b|\bCWBC\b/i, 'Countrywide'],
    [/\bDowney\b/i, 'Downey Savings'],
    [/\bIndy\s*Mac\b/i, 'IndyMac'],
    [/\bGreenpoint\b|\bGrnPt\b/i, 'GreenPoint'],
    [/\bAmtrust\b|\bOhio\b/i, 'AmTrust / Ohio Savings'],
    [/\bSierra Pacific\b/i, 'Sierra Pacific'],
    [/\bFremont\b/i, 'Fremont'],
    [/\bWescom\b/i, 'Wescom'],
  ];
  for (const [re, name] of hints) {
    if (re.test(txt)) return name;
  }
  return '';
}

function computeCleanLtv(
  rawLtv: unknown,
  loanAmount: number | null,
  appraisedValue: number | null
): number | null {
  const num = parseNumber(rawLtv);
  if (num !== null && num > 0) {
    if (num <= 1.5) return Math.round(num * 10000) / 100;
    if (num <= 150) return Math.round(num * 100) / 100;
  }
  if (loanAmount && appraisedValue && appraisedValue > 0) {
    const calc = (loanAmount / appraisedValue) * 100;
    if (calc > 0 && calc <= 200) return Math.round(calc * 100) / 100;
  }
  return null;
}

interface InternalPersonAccum {
  rawSsn: string;
  firstName: string;
  middleName: string;
  lastName: string;
  formerNames: Set<string>;
  dob: string;
  emails: Set<string>;
  phones: Set<string>;
  latestDate: string;
  primaryHits: number;
  coHits: number;
}

interface InternalCluster {
  clusterKey: string;
  ssnKeys: Set<string>;
  peopleByKey: Map<string, InternalPersonAccum>;
  rows: PointRow[];
  reviewFlags: Set<string>;
}

/**
 * Parse a Point Excel backup (`ArrayBuffer` or `Uint8Array`) into grouped
 * Household records, encrypting SSNs with the unlocked AES-256-GCM vault
 * if provided (pass `null` for a fast dry-run preview without encrypting).
 */
export async function parsePointWorkbook(
  data: ArrayBuffer | Uint8Array,
  vault: UnlockedVault | null,
  options?: {
    updatedBy?: string;
    onProgress?: (phase: string, pct: number) => void;
  }
): Promise<PointParseResult> {
  const onProgress = options?.onProgress || (() => {});
  const updatedBy = options?.updatedBy || 'point-import';
  onProgress('Reading Excel workbook…', 5);

  const wb = XLSX.read(data, { type: 'array', cellDates: false });
  const sheetName = wb.SheetNames.includes('Data') ? 'Data' : wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json<PointRow>(wb.Sheets[sheetName], {
    defval: '',
    raw: true,
  });

  onProgress(`Grouping ${rows.length.toLocaleString()} transactions by SSN…`, 15);

  // Union-Find on valid non-placeholder 9-digit SSNs
  const ufParent = new Map<string, string>();
  const find = (x: string): string => {
    if (!ufParent.has(x)) ufParent.set(x, x);
    let cur = x;
    while (ufParent.get(cur) !== cur) {
      const p = ufParent.get(cur)!;
      ufParent.set(cur, ufParent.get(p)!);
      cur = p;
    }
    return cur;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) ufParent.set(ra, rb);
  };

  let rowsWithoutSsn = 0;
  let placeholderSsnRows = 0;

  const rowMeta = rows.map((r) => {
    const rawB = normalizeSsnDigits(r['Borrower SSN']);
    const rawC = normalizeSsnDigits(r['Co-Borrower SSN']);
    const bPlaceholder = rawB ? isPlaceholderSsn(rawB) : false;
    const cPlaceholder = rawC ? isPlaceholderSsn(rawC) : false;
    const bSsn = rawB && !bPlaceholder ? rawB : '';
    const cSsn = rawC && !cPlaceholder ? rawC : '';
    if (!bSsn) {
      rowsWithoutSsn++;
      if (bPlaceholder) placeholderSsnRows++;
    }
    if (bSsn) find(bSsn);
    if (cSsn) find(cSsn);
    if (bSsn && cSsn) union(bSsn, cSsn);
    return { r, bSsn, cSsn, bPlaceholder };
  });

  // Create clusters keyed by Union-Find root
  const clusters = new Map<string, InternalCluster>();
  const nameDobToCluster = new Map<string, Set<string>>();
  const nameEmailToCluster = new Map<string, Set<string>>();
  const nameAddrToCluster = new Map<string, Set<string>>();

  const addFallbackKey = (map: Map<string, Set<string>>, key: string, clusterKey: string) => {
    if (!key) return;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key)!.add(clusterKey);
  };

  const getOrCreateCluster = (clusterKey: string): InternalCluster => {
    let cl = clusters.get(clusterKey);
    if (!cl) {
      cl = {
        clusterKey,
        ssnKeys: new Set(),
        peopleByKey: new Map(),
        rows: [],
        reviewFlags: new Set(),
      };
      clusters.set(clusterKey, cl);
    }
    return cl;
  };

  // Pass 1: Place all rows with at least one valid SSN
  const orphanRows: typeof rowMeta = [];
  for (const item of rowMeta) {
    const anchorSsn = item.bSsn || item.cSsn;
    if (!anchorSsn) {
      orphanRows.push(item);
      continue;
    }
    const root = find(anchorSsn);
    const cl = getOrCreateCluster(`ssn_${root}`);
    if (item.bSsn) cl.ssnKeys.add(item.bSsn);
    if (item.cSsn) cl.ssnKeys.add(item.cSsn);
    cl.rows.push(item.r);

    // Index fallback keys for matching orphan rows
    const fn = titleCaseName(item.r['Borrower First Name'] || '').toLowerCase();
    const ln = titleCaseName(item.r['Borrower Last Name'] || '').toLowerCase();
    const dob = parseExcelDateToIso(item.r['Borrower DOB'], true);
    const { email } = cleanEmailAndPhone(item.r['Borrower Email'], item.r['Borrower Cell']);
    const subjKey = normalizeStreetKey(
      String(item.r['Subject Property Address'] || ''),
      String(item.r['Subject Property Zip Code'] || '')
    );
    if (fn && ln && dob) addFallbackKey(nameDobToCluster, `${ln}|${fn}|${dob}`, cl.clusterKey);
    if (fn && ln && email) addFallbackKey(nameEmailToCluster, `${ln}|${fn}|${email}`, cl.clusterKey);
    if (ln && subjKey) addFallbackKey(nameAddrToCluster, `${ln}|${subjKey}`, cl.clusterKey);
  }

  // Pass 2: Match rows without valid SSN into an unambiguous existing cluster or create fallback cluster
  for (const item of orphanRows) {
    const fn = titleCaseName(item.r['Borrower First Name'] || '').toLowerCase();
    const ln = titleCaseName(item.r['Borrower Last Name'] || '').toLowerCase();
    const dob = parseExcelDateToIso(item.r['Borrower DOB'], true);
    const { email } = cleanEmailAndPhone(item.r['Borrower Email'], item.r['Borrower Cell']);
    const subjKey = normalizeStreetKey(
      String(item.r['Subject Property Address'] || ''),
      String(item.r['Subject Property Zip Code'] || '')
    );

    const pickUnique = (map: Map<string, Set<string>>, key: string): string | null => {
      if (!key) return null;
      const s = map.get(key);
      return s && s.size === 1 ? [...s][0] : null;
    };

    const matchedKey =
      pickUnique(nameDobToCluster, fn && ln && dob ? `${ln}|${fn}|${dob}` : '') ||
      pickUnique(nameEmailToCluster, fn && ln && email ? `${ln}|${fn}|${email}` : '') ||
      pickUnique(nameAddrToCluster, ln && subjKey ? `${ln}|${subjKey}` : '');

    if (matchedKey) {
      const cl = clusters.get(matchedKey)!;
      cl.rows.push(item.r);
    } else {
      const fallbackId =
        ln && fn
          ? `nossn_${ln}_${fn}_${dob || subjKey || item.r.Filename || Math.random().toString(36).slice(2, 7)}`
          : `nossn_${String(item.r.Filename || 'row').replace(/[^a-zA-Z0-9]/g, '_').slice(0, 32)}_${Math.random().toString(36).slice(2, 6)}`;
      const cl = getOrCreateCluster(fallbackId);
      cl.rows.push(item.r);
      cl.reviewFlags.add(item.bPlaceholder ? 'Placeholder SSN in Point' : 'No SSN in Point');
    }
  }

  onProgress(`Building ${clusters.size.toLocaleString()} household records…`, 35);

  const nowIso = new Date().toISOString();
  const contacts: CrmContact[] = [];

  let fundedRows = 0;
  let unfundedRows = 0;
  let singleHouseholds = 0;
  let coupleHouseholds = 0;
  let multiMemberClusters = 0;
  let uniquePropertiesTotal = 0;
  let uniquePeopleTotal = 0;
  let earliestFundDate = '';
  let latestFundDate = '';
  const agentLoanCounts = new Map<string, number>();
  const agentHouseholdCounts = new Map<string, number>();

  const clusterList = [...clusters.values()];

  for (let ci = 0; ci < clusterList.length; ci++) {
    const cl = clusterList[ci];
    if (ci % 250 === 0) {
      const pct = 35 + Math.round((ci / Math.max(clusterList.length, 1)) * 55);
      onProgress(
        vault
          ? `Encrypting SSNs & assembling households (${ci.toLocaleString()} / ${clusterList.length.toLocaleString()})…`
          : `Assembling households (${ci.toLocaleString()} / ${clusterList.length.toLocaleString()})…`,
        pct
      );
    }

    if (cl.ssnKeys.size >= 3) {
      cl.reviewFlags.add('3+ SSNs in cluster');
      multiMemberClusters++;
    } else if (cl.ssnKeys.size === 2) {
      coupleHouseholds++;
    } else {
      singleHouseholds++;
    }

    // Sort cluster rows chronologically (oldest -> newest so newer info wins for current mailing/names)
    const datedRows = cl.rows
      .map((r) => {
        const fundDate = parseExcelDateToIso(r['Fund Date'], false);
        const appDate = parseExcelDateToIso(r['Application Date'], false);
        const sortDate = fundDate || appDate || '1900-01-01';
        return { r, fundDate, appDate, sortDate };
      })
      .sort((a, b) => a.sortDate.localeCompare(b.sortDate));

    const upsertPerson = (
      ssn: string,
      rawFirst: string,
      rawMiddle: string,
      rawLast: string,
      rawDob: unknown,
      rawEmail: unknown,
      rawPhone: unknown,
      sortDate: string,
      isPrimary: boolean
    ) => {
      const firstName = titleCaseName(rawFirst);
      const middleName = titleCaseName(rawMiddle);
      const lastName = titleCaseName(rawLast);
      if (!ssn && !firstName && !lastName) return;

      const personKey = ssn || `name_${lastName.toLowerCase()}_${firstName.toLowerCase()}`;
      const dob = parseExcelDateToIso(rawDob, true);
      const { email, phone } = cleanEmailAndPhone(rawEmail, rawPhone);

      let p = cl.peopleByKey.get(personKey);
      if (!p) {
        p = {
          rawSsn: ssn,
          firstName,
          middleName,
          lastName,
          formerNames: new Set(),
          dob,
          emails: new Set(),
          phones: new Set(),
          latestDate: sortDate,
          primaryHits: isPrimary ? 1 : 0,
          coHits: isPrimary ? 0 : 1,
        };
        cl.peopleByKey.set(personKey, p);
      } else {
        if (isPrimary) p.primaryHits++;
        else p.coHits++;

        const prevFull = formatPersonName(p);
        const newFull = [firstName, middleName, lastName].filter(Boolean).join(' ').trim();
        if (
          prevFull &&
          newFull &&
          p.lastName &&
          lastName &&
          p.lastName.toLowerCase() !== lastName.toLowerCase()
        ) {
          // Capture maiden / married name change
          p.formerNames.add(prevFull);
        }

        if (sortDate >= p.latestDate) {
          if (firstName) p.firstName = firstName;
          if (middleName) p.middleName = middleName;
          if (lastName) p.lastName = lastName;
          p.latestDate = sortDate;
        } else {
          if (!p.firstName && firstName) p.firstName = firstName;
          if (!p.middleName && middleName) p.middleName = middleName;
          if (!p.lastName && lastName) p.lastName = lastName;
        }
        if (dob && !p.dob) p.dob = dob;
      }

      if (email) p.emails.add(email);
      if (phone) p.phones.add(phone);
    };

    const propertiesByKey = new Map<string, CrmProperty>();
    const transactions: CrmTransaction[] = [];
    const agentsSet = new Set<string>();
    let latestMailing = { street: '', city: '', state: '', zip: '' };
    let latestFundedAgent = '';
    let latestAnyAgent = '';

    for (const { r, fundDate, appDate, sortDate } of datedRows) {
      const bRaw = normalizeSsnDigits(r['Borrower SSN']);
      const cRaw = normalizeSsnDigits(r['Co-Borrower SSN']);
      const bSsn = bRaw && !isPlaceholderSsn(bRaw) ? bRaw : '';
      const cSsn = cRaw && !isPlaceholderSsn(cRaw) ? cRaw : '';

      upsertPerson(
        bSsn,
        String(r['Borrower First Name'] || ''),
        String(r['Borrower Middle Name'] || ''),
        String(r['Borrower Last Name'] || ''),
        r['Borrower DOB'],
        r['Borrower Email'],
        r['Borrower Cell'],
        sortDate,
        true
      );
      if (cSsn || r['Co-Borrower First Name'] || r['Co-Borrower Last Name']) {
        upsertPerson(
          cSsn,
          String(r['Co-Borrower First Name'] || ''),
          String(r['Co-Borrower Middle Name'] || ''),
          String(r['Co-Borrower Last Name'] || ''),
          r['Co-Borrower DOB'],
          r['Co-Borrower Email'],
          r['Co-Borrower Cell'],
          sortDate,
          false
        );
      }

      const presStreet = titleCaseName(String(r['Present Address'] || ''));
      const presCity = titleCaseName(String(r['Present Address City'] || ''));
      const presState = String(r['Present Address State'] || '').trim().toUpperCase();
      const presZip = String(r['Present Address Zip Code'] || '').trim();
      if (presStreet) {
        latestMailing = { street: presStreet, city: presCity, state: presState, zip: presZip };
      }

      const subjStreet = titleCaseName(String(r['Subject Property Address'] || ''));
      const subjCity = titleCaseName(String(r['Subject Property City'] || ''));
      const subjState = String(r['Subject Property State'] || '').trim().toUpperCase();
      const subjZip = String(r['Subject Property Zip Code'] || '').trim();
      const subjKey = normalizeStreetKey(subjStreet, subjZip);
      const presKey = normalizeStreetKey(presStreet, presZip);

      const loanAmount = parseNumber(r['Loan Amount']);
      const rate = parseNumber(r['Rate']);
      const piPayment = parseNumber(r['P&I Payment']);
      const appraisedValue = parseNumber(r['A/V Value']);
      const ltv = computeCleanLtv(r['LTV'], loanAmount, appraisedValue);
      const filename = String(r['Filename'] || '').trim();
      const program = String(r['Program'] || '').trim();
      const agentRaw = String(r['Agent'] || '').trim();
      const agent = normalizeAgentName(agentRaw);
      const isFunded = Boolean(fundDate);
      const impounds = String(r['Impounds (y/n)'] || '').trim().toUpperCase() === 'X' ||
        String(r['Impounds (y/n)'] || '').trim().toUpperCase() === 'Y';

      if (isFunded) {
        fundedRows++;
        if (!earliestFundDate || fundDate < earliestFundDate) earliestFundDate = fundDate;
        if (!latestFundDate || fundDate > latestFundDate) latestFundDate = fundDate;
        latestFundedAgent = agent;
      } else {
        unfundedRows++;
      }
      latestAnyAgent = agent;
      agentsSet.add(agent);
      agentLoanCounts.set(agent, (agentLoanCounts.get(agent) || 0) + 1);

      let propertyId = '';
      if (subjKey) {
        let prop = propertiesByKey.get(subjKey);
        const occ = inferOccupancy(filename, subjKey, presKey);
        if (!prop) {
          prop = {
            id: makeId('prop'),
            street: subjStreet,
            city: subjCity,
            state: subjState || 'CA',
            zip: subjZip,
            normalizedKey: subjKey,
            ownershipStatus: 'owned',
            occupancy: occ,
            estimatedValue: appraisedValue,
            lastAppraisedValue: appraisedValue,
            lastAppraisedDate: fundDate || appDate,
            heldInTrust: false,
            vestingNotes: '',
            solar: createEmptySolar(),
            insurance: createEmptyInsurance(),
            hoa: createEmptyHoa(),
            notes: '',
          };
          propertiesByKey.set(subjKey, prop);
        } else {
          if (appraisedValue) {
            prop.lastAppraisedValue = appraisedValue;
            prop.estimatedValue = appraisedValue;
            prop.lastAppraisedDate = fundDate || appDate || prop.lastAppraisedDate;
          }
          if (occ !== 'unknown') prop.occupancy = occ;
        }
        propertyId = prop.id;
      }

      const bName = [
        titleCaseName(String(r['Borrower First Name'] || '')),
        titleCaseName(String(r['Borrower Last Name'] || '')),
      ]
        .filter(Boolean)
        .join(' ');
      const cName = [
        titleCaseName(String(r['Co-Borrower First Name'] || '')),
        titleCaseName(String(r['Co-Borrower Last Name'] || '')),
      ]
        .filter(Boolean)
        .join(' ');
      const borrowerNames = [bName, cName].filter(Boolean).join(' & ');

      transactions.push({
        id: makeId('tx'),
        sourceFilename: filename,
        status: isFunded ? 'funded' : 'unfunded_cancelled',
        agent,
        agentRaw,
        propertyId,
        propertyAddress: [subjStreet, subjCity, subjState, subjZip].filter(Boolean).join(', '),
        lender: extractLenderHint(String(r['Lender'] || ''), program, filename),
        loanAmount,
        rate,
        program,
        loanCategory: classifyLoanCategory(program, filename),
        piPayment,
        appraisedValue,
        ltv,
        fundDate,
        applicationDate: appDate,
        impounds,
        borrowerNames,
        isActiveLoan: false,
        notes: '',
      });
    }

    // Mark active loans heuristically per property:
    // Latest funded 1st lien per property + any funded HELOC/2nd TD on or after that date
    const txByProp = new Map<string, CrmTransaction[]>();
    for (const tx of transactions) {
      if (tx.status !== 'funded') continue;
      const key = tx.propertyId || 'none';
      if (!txByProp.has(key)) txByProp.set(key, []);
      txByProp.get(key)!.push(tx);
    }
    for (const list of txByProp.values()) {
      const firstLiens = list.filter(
        (t) => t.loanCategory !== 'HELOC' && t.loanCategory !== '2nd TD'
      );
      const secondLiens = list.filter(
        (t) => t.loanCategory === 'HELOC' || t.loanCategory === '2nd TD'
      );
      let latestFirstDate = '';
      if (firstLiens.length > 0) {
        const latestFirst = firstLiens[firstLiens.length - 1];
        latestFirst.isActiveLoan = true;
        latestFirstDate = latestFirst.fundDate;
      }
      if (secondLiens.length > 0) {
        const latestSecond = secondLiens[secondLiens.length - 1];
        if (!latestFirstDate || latestSecond.fundDate >= latestFirstDate) {
          latestSecond.isActiveLoan = true;
        }
      }
    }

    // Sort transactions newest-first for display
    transactions.sort((a, b) => {
      const da = a.fundDate || a.applicationDate || '0000-00-00';
      const db = b.fundDate || b.applicationDate || '0000-00-00';
      return db.localeCompare(da);
    });

    // Build members sorted by primaryHits desc
    const sortedPeople = [...cl.peopleByKey.values()].sort(
      (a, b) => b.primaryHits - a.primaryHits
    );
    const members: CrmPerson[] = [];
    const hmacsForId: string[] = [];

    for (let pi = 0; pi < sortedPeople.length; pi++) {
      const sp = sortedPeople[pi];
      let ssnVault = null;
      if (sp.rawSsn && vault) {
        ssnVault = await encryptSsn(sp.rawSsn, vault);
        hmacsForId.push(ssnVault.hmac);
      }
      // Remove current full name from formerNames if accidentally included
      const currentFull = formatPersonName(sp).toLowerCase();
      const formerNames = [...sp.formerNames].filter(
        (n) => n.toLowerCase() !== currentFull
      );

      members.push({
        id: makeId('per'),
        role: pi === 0 ? 'primary' : pi === 1 ? 'co_borrower' : 'other',
        firstName: sp.firstName,
        middleName: sp.middleName,
        lastName: sp.lastName,
        formerNames,
        dob: sp.dob,
        emails: [...sp.emails],
        phones: [...sp.phones],
        hobbies: [],
        ssnVault,
        employmentHistory: [],
        notes: '',
      });
    }

    uniquePeopleTotal += members.length;
    const properties = [...propertiesByKey.values()];
    uniquePropertiesTotal += properties.length;

    const primaryAgent = latestFundedAgent || latestAnyAgent || 'Unassigned';
    agentHouseholdCounts.set(primaryAgent, (agentHouseholdCounts.get(primaryAgent) || 0) + 1);

    // Deterministic ID when vault is unlocked (so re-imports update instead of duplicating!)
    let contactId: string;
    if (hmacsForId.length > 0) {
      hmacsForId.sort();
      contactId = `pt_${hmacsForId[0].slice(0, 20)}`;
    } else {
      const slug = cl.clusterKey.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 28);
      contactId = `pt_${slug}_${ci}`;
    }

    const displayName = buildDisplayName(members);

    contacts.push({
      id: contactId,
      displayName,
      roles: ['client'],
      status: 'active',
      primaryAgent,
      agents: [...agentsSet],
      mailingAddress: latestMailing,
      trust: createEmptyTrust(),
      vendorProfile: createEmptyVendorProfile(),
      members,
      properties,
      transactions,
      connections: [],
      notes: [],
      tags: fundedRows > 0 ? ['Past Client'] : [],
      reviewFlags: [...cl.reviewFlags],
      nextFollowUpDate: '',
      createdAt: nowIso,
      updatedAt: nowIso,
      updatedBy,
    });
  }

  // Fix tag for contacts that only had unfunded rows
  for (const c of contacts) {
    const hasFunded = c.transactions.some((t) => t.status === 'funded');
    c.tags = hasFunded ? ['Past Client'] : ['Unfunded Only'];
  }

  const allAgents = new Set([...agentLoanCounts.keys(), ...agentHouseholdCounts.keys()]);
  const agentCounts = [...allAgents]
    .map((agent) => ({
      agent,
      loanCount: agentLoanCounts.get(agent) || 0,
      householdCount: agentHouseholdCounts.get(agent) || 0,
    }))
    .sort((a, b) => b.householdCount - a.householdCount || b.loanCount - a.loanCount);

  onProgress('Done parsing workbook!', 100);

  return {
    contacts,
    stats: {
      totalRows: rows.length,
      fundedRows,
      unfundedRows,
      uniquePeople: uniquePeopleTotal,
      totalHouseholds: contacts.length,
      singleHouseholds,
      coupleHouseholds,
      multiMemberClusters,
      rowsWithoutSsn,
      placeholderSsnRows,
      uniqueProperties: uniquePropertiesTotal,
      agentCounts,
      earliestFundDate,
      latestFundDate,
    },
  };
}
