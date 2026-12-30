import type { EncryptedSsnBlob } from './crmCrypto';

export type ContactRole =
  | 'client'
  | 'real_estate_agent'
  | 'cpa_tax_preparer'
  | 'insurance_agent'
  | 'estate_attorney'
  | 'financial_advisor'
  | 'title_escrow'
  | 'contractor_solar'
  | 'other_vendor';

export const CONTACT_ROLE_OPTIONS: { value: ContactRole; label: string; color: string }[] = [
  { value: 'client', label: 'Client / Borrower', color: '#0F172A' },
  { value: 'real_estate_agent', label: 'Real Estate Agent', color: '#0369A1' },
  { value: 'cpa_tax_preparer', label: 'CPA / Tax Preparer', color: '#0F766E' },
  { value: 'insurance_agent', label: 'Insurance Agent', color: '#7C3AED' },
  { value: 'estate_attorney', label: 'Estate / Trust Attorney', color: '#B45309' },
  { value: 'financial_advisor', label: 'Financial Advisor', color: '#15803D' },
  { value: 'title_escrow', label: 'Title / Escrow', color: '#475569' },
  { value: 'contractor_solar', label: 'Contractor / Solar', color: '#C2410C' },
  { value: 'other_vendor', label: 'Other Vendor', color: '#64748B' },
];

export type ConnectionRelationshipType =
  | 'referred_by'
  | 'referred_client'
  | 'family_parent_child'
  | 'family_sibling_relative'
  | 'friend_colleague'
  | 'real_estate_agent'
  | 'cpa_tax_preparer'
  | 'insurance_agent'
  | 'estate_attorney'
  | 'financial_advisor'
  | 'title_escrow'
  | 'client_of_partner'
  | 'other';

export const CONNECTION_TYPE_OPTIONS: { value: ConnectionRelationshipType; label: string }[] = [
  { value: 'referred_by', label: 'Referred By' },
  { value: 'referred_client', label: 'Referred Client' },
  { value: 'family_parent_child', label: 'Family — Parent / Child' },
  { value: 'family_sibling_relative', label: 'Family — Sibling / Relative' },
  { value: 'friend_colleague', label: 'Friend / Colleague' },
  { value: 'real_estate_agent', label: 'Real Estate Agent' },
  { value: 'cpa_tax_preparer', label: 'CPA / Tax Preparer' },
  { value: 'insurance_agent', label: 'Insurance Agent' },
  { value: 'estate_attorney', label: 'Estate / Trust Attorney' },
  { value: 'financial_advisor', label: 'Financial Advisor' },
  { value: 'title_escrow', label: 'Title / Escrow Officer' },
  { value: 'client_of_partner', label: 'Client (of Agent / Advisor)' },
  { value: 'other', label: 'Other Connection' },
];

export const INVERSE_CONNECTION_TYPE: Record<ConnectionRelationshipType, ConnectionRelationshipType> = {
  referred_by: 'referred_client',
  referred_client: 'referred_by',
  family_parent_child: 'family_parent_child',
  family_sibling_relative: 'family_sibling_relative',
  friend_colleague: 'friend_colleague',
  real_estate_agent: 'client_of_partner',
  cpa_tax_preparer: 'client_of_partner',
  insurance_agent: 'client_of_partner',
  estate_attorney: 'client_of_partner',
  financial_advisor: 'client_of_partner',
  title_escrow: 'client_of_partner',
  client_of_partner: 'other',
  other: 'other',
};

export const DEFAULT_HOBBIES: string[] = [
  'Golf',
  'Pickleball',
  'Tennis',
  'Surfing',
  'Cycling',
  'Hiking',
  'Skiing / Snowboarding',
  'Boating / Sailing',
  'Travel',
  'Wine & Dining',
  'Cooking',
  'Dogs / Pets',
  'Cars / Motorsports',
  'Music',
  'Gardening',
  'Fitness / Running',
  'Photography',
  'Real Estate Investing',
  'Philanthropy',
];

export const DEFAULT_TAGS: string[] = [
  'WIP',
  'VIP',
  'Past Client',
  'Refi Watch',
  'HELOC Candidate',
  'Reverse 55+',
  'Investor',
  'Referral Partner',
  'Holiday Card List',
  'Needs Review',
];

export type ContactStatus = 'active' | 'archived' | 'prospect';
export type LoanStatus = 'funded' | 'outside_lender' | 'unfunded_cancelled';
export type LoanCategory = 'Fixed' | 'ARM' | 'HELOC' | '2nd TD' | 'FHA' | 'VA' | 'Reverse' | 'Other';
export type PropertyOwnershipStatus = 'owned' | 'sold' | 'never_financed_owned' | 'other';
export type PropertyOccupancy = 'primary' | 'second_home' | 'investment' | 'unknown';
export type PropertyType =
  | ''
  | 'Detached Condo'
  | 'Condo'
  | 'Hi-Rise Condo'
  | 'SFR'
  | 'Attached PUD'
  | 'Detached PUD'
  | '2-Unit'
  | '3-Unit'
  | '4-Unit';

export const PROPERTY_TYPE_OPTIONS: Exclude<PropertyType, ''>[] = [
  'Detached Condo',
  'Condo',
  'Hi-Rise Condo',
  'SFR',
  'Attached PUD',
  'Detached PUD',
  '2-Unit',
  '3-Unit',
  '4-Unit',
];
export type SolarStatus = 'none' | 'owned_paid_off' | 'financed' | 'leased_ppa';
export type EmploymentType = 'W-2' | 'Self-Employed' | '1099' | 'Retired' | 'Other';

export interface CrmAddress {
  street: string;
  city: string;
  state: string;
  zip: string;
}

export interface CrmEmployment {
  id: string;
  employer: string;
  title: string;
  employmentType: EmploymentType;
  startDate: string;
  endDate: string;
  current: boolean;
  hrContactName: string;
  hrPhone: string;
  hrEmail: string;
  hrNotes: string;
  incomeNotes: string;
}

export type CrmIncomeCategory =
  | 'Salary'
  | 'Bonus'
  | 'Commission'
  | 'RSU / Stock'
  | 'Self-Employed'
  | 'Rental Income'
  | 'Other';

export const CRM_INCOME_CATEGORIES: CrmIncomeCategory[] = [
  'Salary',
  'Bonus',
  'Commission',
  'RSU / Stock',
  'Self-Employed',
  'Rental Income',
  'Other',
];

export interface CrmIncomeItem {
  id: string;
  category: CrmIncomeCategory;
  explanation: string;
  monthlyAmount: number;
  updatedAt: string; // YYYY-MM-DD auto-updated whenever monthlyAmount changes
}

export type CrmAssetType =
  | 'Checking'
  | 'Savings'
  | 'Investment (Stocks/Bonds)'
  | '401k Company Retirement'
  | 'IRA'
  | 'ROTH IRA'
  | 'Biz Chkg/Svngs (if 100% self-emp owner)'
  | 'Cash from sale or refi or HELOC of property'
  | 'Gift Funds (from Family)'
  | 'Other';

export const CRM_ASSET_TYPES: CrmAssetType[] = [
  'Checking',
  'Savings',
  'Investment (Stocks/Bonds)',
  '401k Company Retirement',
  'IRA',
  'ROTH IRA',
  'Biz Chkg/Svngs (if 100% self-emp owner)',
  'Cash from sale or refi or HELOC of property',
  'Gift Funds (from Family)',
  'Other',
];

export const RETIREMENT_ASSET_TYPES: CrmAssetType[] = [
  '401k Company Retirement',
  'IRA',
  'ROTH IRA',
];

export interface CrmAssetAccount {
  id: string;
  assetType: CrmAssetType;
  whoseAcct: string; // Defaults to 'Joint', or member name
  appxBalance: number;
  acctLast4: string;
  institution: string;
  amtAvailForDownPmt: number; // Blank defaults to 0
  updatedAt: string; // YYYY-MM-DD auto-updated whenever appxBalance or amtAvailForDownPmt changes
  notes?: string;
}

export type CrmLiabilityType =
  | 'Credit Card'
  | 'Auto Loan'
  | 'SOLAR Lease'
  | 'Student Loan'
  | 'Child Support'
  | 'Alimony / Spousal Support'
  | 'Personal Loan'
  | 'Other Debt';

export const CRM_LIABILITY_TYPES: CrmLiabilityType[] = [
  'Credit Card',
  'Auto Loan',
  'SOLAR Lease',
  'Student Loan',
  'Child Support',
  'Alimony / Spousal Support',
  'Personal Loan',
  'Other Debt',
];

export interface CrmLiabilityAccount {
  id: string;
  liabilityType: CrmLiabilityType;
  whoseAcct: string; // Defaults to 'Joint', or member name
  balance: number;
  minimumPayment: number;
  intendToPayoffToQualify: boolean; // false = N, true = Y
  creditorName: string;
  notes: string; // Interest Rate / Notes / Comments
  updatedAt: string; // YYYY-MM-DD auto-updated whenever balance or minimumPayment changes
}

export interface CrmFinancials {
  assets: CrmAssetAccount[];
  liabilities: CrmLiabilityAccount[];
}

export interface CrmPerson {
  id: string;
  role: 'primary' | 'co_borrower' | 'other';
  firstName: string;
  nickname?: string;
  middleName: string;
  lastName: string;
  formerNames: string[];
  dob: string; // YYYY-MM-DD or ''
  emails: string[];
  phones: string[];
  hobbies: string[];
  ssnVault: EncryptedSsnBlob | null;
  employmentHistory: CrmEmployment[];
  incomeSources?: CrmIncomeItem[];
  notes: string;
}

export interface CrmTrustInfo {
  hasTrust: boolean;
  vesting?: string; // Full title vesting (e.g. "Jack and Jill, Husband and Wife as Community Property with Right of Survivorship" or full trust vesting)
  trustName: string;
  trustDate: string;
  trustees: string;
  estateAttorneyContactId: string;
  notes: string;
}

export interface CrmVendorProfile {
  company: string;
  title: string;
  licenseNumber: string;
  specialty: string;
  officeAddress: string;
  website: string;
  notes: string;
}

export interface CrmSolarInfo {
  status: SolarStatus;
  provider: string;
  monthlyPayment: number | null;
  payoffBalance: number | null;
  ucc1Filing: boolean;
  expirationDate: string;
  notes: string;
}

export interface CrmInsuranceInfo {
  carrier: string;
  agentName: string;
  agentContactId: string;
  policyNumber: string;
  annualPremium: number | null;
  renewalDate: string; // YYYY-MM-DD or ''
  impounded: boolean;
  fairPlan: boolean;
  umbrellaNotes: string;
  notes: string;
}

export interface CrmHoaInfo {
  hasHoa: boolean;
  noHoa?: boolean; // Explicitly confirmed "No HOA" (unchecked + blank fields = Unknown)
  name: string;
  managementCompany: string;
  monthlyDues: number | null;
  contactInfo: string;
  website: string;
  notes: string;
}

export type HoaVerificationState = 'no_hoa' | 'has_hoa' | 'unknown';

export function getHoaState(hoa?: CrmHoaInfo | null): HoaVerificationState {
  if (!hoa) return 'unknown';
  if (hoa.noHoa) return 'no_hoa';
  const hasDetails = Boolean(
    hoa.hasHoa ||
      hoa.name?.trim() ||
      hoa.managementCompany?.trim() ||
      (hoa.monthlyDues !== null && hoa.monthlyDues !== undefined) ||
      hoa.contactInfo?.trim() ||
      hoa.website?.trim() ||
      hoa.notes?.trim()
  );
  return hasDetails ? 'has_hoa' : 'unknown';
}

export interface CrmProperty {
  id: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  normalizedKey: string;
  ownershipStatus: PropertyOwnershipStatus;
  occupancy: PropertyOccupancy;
  propertyType?: PropertyType;
  estimatedValue: number | null;
  lastAppraisedValue: number | null;
  lastAppraisedDate: string;
  heldInTrust: boolean;
  vestingNotes: string;
  solar: CrmSolarInfo;
  insurance: CrmInsuranceInfo;
  hoa: CrmHoaInfo;
  notes: string;
}

export interface CrmTransaction {
  id: string;
  sourceFilename: string;
  status: LoanStatus;
  agent: string; // normalized LO
  agentRaw: string; // original Point string
  propertyId: string;
  propertyAddress: string;
  lender: string;
  loanAmount: number | null;
  rate: number | null;
  program: string;
  loanCategory: LoanCategory;
  piPayment: number | null;
  appraisedValue: number | null;
  ltv: number | null;
  fundDate: string; // YYYY-MM-DD or ''
  applicationDate: string; // YYYY-MM-DD or ''
  impounds: boolean;
  borrowerNames: string;
  isActiveLoan: boolean;
  notes: string;
}

export interface CrmConnection {
  id: string;
  targetContactId: string;
  targetDisplayName: string;
  relationshipType: ConnectionRelationshipType;
  note: string;
  createdAt: string;
}

export interface CrmNoteAttachment {
  id: string;
  name: string;
  storagePath: string; // Private Firebase Storage path (`crm-attachments/{contactId}/{noteId}/...`)
  contentType: string;
  size: number;
  uploadedAt: string;
  uploadedBy: string;
}

export interface CrmNote {
  id: string;
  text: string;
  noteDate?: string; // Editable YYYY-MM-DD (back-dating allowed; defaults to createdAt date)
  transactionId?: string; // Optional link to a specific CrmTransaction
  transactionLabel?: string; // Human-readable summary of linked transaction
  propertyId?: string; // Optional link to a specific CrmProperty
  propertyLabel?: string; // Human-readable address label of linked property
  attachments?: CrmNoteAttachment[];
  externalUrl?: string; // Optional Dropbox / Google Drive / web link
  externalLabel?: string;
  authorEmail: string;
  authorName: string;
  createdAt: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface EstimatedLoanBalance {
  balance: number;
  paymentsMade: number;
  firstPaymentDate: string; // YYYY-MM-01
  method: 'from_pi' | 'interest_only' | 'assumed_term';
  scheduleLabel: string; // e.g. '30-yr schedule', 'I/O', '15-yr est.'
  armResetPassed: boolean;
}

/**
 * Estimate the current remaining principal balance on an active amortizing or
 * interest-only loan using standard mortgage first-payment timing (1st of month + 2).
 *
 * Priority:
 *  1. If `piPayment` is present: uses the actual P&I payment directly (solves any
 *     amortization term AND auto-detects Interest-Only when P&I <= Loan * Rate / 12).
 *  2. If `piPayment` is missing: checks `program` for Interest-Only or explicit term
 *     (10/15/20/25/30/40 yr for non-ARMs), otherwise defaults to a 30-year schedule.
 *  3. Returns null for inactive, unfunded, HELOC, Reverse, or incomplete rows.
 */
export function estimateCurrentLoanBalance(
  tx: Pick<
    CrmTransaction,
    'status' | 'isActiveLoan' | 'loanCategory' | 'loanAmount' | 'rate' | 'piPayment' | 'fundDate' | 'program'
  >,
  refDate: Date = new Date()
): EstimatedLoanBalance | null {
  if (!tx.isActiveLoan) return null;
  if (tx.status !== 'funded' && tx.status !== 'outside_lender') return null;
  if (tx.loanCategory === 'HELOC' || tx.loanCategory === 'Reverse') return null;

  const P = tx.loanAmount;
  const annualRate = tx.rate;
  if (typeof P !== 'number' || !Number.isFinite(P) || P <= 0) return null;
  if (typeof annualRate !== 'number' || !Number.isFinite(annualRate) || annualRate < 0) return null;

  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((tx.fundDate || '').trim());
  if (!m) return null;
  const fundYear = Number(m[1]);
  const fundMonth = Number(m[2]); // 1..12
  if (fundYear < 1970 || fundMonth < 1 || fundMonth > 12) return null;

  // Standard mortgage convention: 1st payment is the 1st of (fundMonth + 2)
  const firstPayTotalMonths = fundYear * 12 + (fundMonth - 1) + 2;
  const firstPayYear = Math.floor(firstPayTotalMonths / 12);
  const firstPayMonth = (firstPayTotalMonths % 12) + 1;
  const firstPaymentDate = `${firstPayYear}-${String(firstPayMonth).padStart(2, '0')}-01`;

  const refTotalMonths = refDate.getFullYear() * 12 + refDate.getMonth();
  const paymentsMade = Math.max(0, refTotalMonths - firstPayTotalMonths + 1);

  const r = annualRate / 100 / 12;
  const prog = (tx.program || '').trim();
  const isArm = tx.loanCategory === 'ARM' || /\barm\b/i.test(prog);

  // Detect if an ARM has passed its initial fixed period (e.g. 5yr ARM, 7/6 ARM, 10/1 ARM)
  let armResetPassed = false;
  if (isArm) {
    const armMatch = /\b(3|5|7|10)\s*(?:\/\s*\d+|(?:-|\s)?(?:yr|year))/i.exec(prog);
    if (armMatch) {
      const fixedMonths = Number(armMatch[1]) * 12;
      if (paymentsMade > fixedMonths) armResetPassed = true;
    }
  }

  const ioPayment = P * r;
  const hasPi = typeof tx.piPayment === 'number' && Number.isFinite(tx.piPayment) && tx.piPayment > 0;

  if (hasPi) {
    const pmt = tx.piPayment as number;
    // Interest-only check: P&I at or below monthly interest (within $2 rounding tolerance)
    if (r > 0 && pmt <= ioPayment + 2) {
      return {
        balance: Math.round(P),
        paymentsMade,
        firstPaymentDate,
        method: 'interest_only',
        scheduleLabel: 'I/O',
        armResetPassed,
      };
    }

    let rawBalance: number;
    if (paymentsMade === 0) {
      rawBalance = P;
    } else if (r === 0) {
      rawBalance = P - pmt * paymentsMade;
    } else {
      const growth = Math.pow(1 + r, paymentsMade);
      rawBalance = P * growth - pmt * ((growth - 1) / r);
    }

    // Infer approximate schedule term for tooltip readability
    let scheduleLabel = 'from P&I';
    if (r > 0 && pmt > ioPayment) {
      const ratio = 1 - (P * r) / pmt;
      if (ratio > 0) {
        const impliedYears = -Math.log(ratio) / Math.log(1 + r) / 12;
        const standardTerms = [10, 15, 20, 25, 30, 40];
        const closest = standardTerms.find((t) => Math.abs(impliedYears - t) <= 1.25);
        if (closest) scheduleLabel = `${closest}-yr schedule`;
      }
    }

    return {
      balance: Math.max(0, Math.min(Math.round(P), Math.round(rawBalance))),
      paymentsMade,
      firstPaymentDate,
      method: 'from_pi',
      scheduleLabel,
      armResetPassed,
    };
  }

  // Fallback when P&I Payment is blank: check Program text for I/O or explicit term
  if (/\b(i\/o|interest[\s-]*only)\b/i.test(prog)) {
    return {
      balance: Math.round(P),
      paymentsMade,
      firstPaymentDate,
      method: 'interest_only',
      scheduleLabel: 'I/O (program)',
      armResetPassed,
    };
  }

  let termYears = 30;
  if (!isArm) {
    const termMatch = /\b(10|15|20|25|30|40)\s*(?:-|\s)?(?:yr|year)/i.exec(prog);
    if (termMatch) termYears = Number(termMatch[1]);
  }
  const N = termYears * 12;

  let rawBalance: number;
  if (paymentsMade === 0) {
    rawBalance = P;
  } else if (paymentsMade >= N) {
    rawBalance = 0;
  } else if (r === 0) {
    rawBalance = P * (1 - paymentsMade / N);
  } else {
    const gN = Math.pow(1 + r, N);
    const gK = Math.pow(1 + r, paymentsMade);
    rawBalance = P * ((gN - gK) / (gN - 1));
  }

  return {
    balance: Math.max(0, Math.min(Math.round(P), Math.round(rawBalance))),
    paymentsMade,
    firstPaymentDate,
    method: 'assumed_term',
    scheduleLabel: `${termYears}-yr est.`,
    armResetPassed,
  };
}

export function formatPropertyShortLabel(
  prop: Pick<CrmProperty, 'street' | 'city' | 'state'>
): string {
  return [prop.street, prop.city].filter(Boolean).join(', ') || prop.state || 'Property';
}

export function formatTransactionShortLabel(tx: CrmTransaction): string {
  const datePart =
    tx.fundDate ||
    (tx.status === 'outside_lender'
      ? 'Outside Lender'
      : tx.applicationDate
      ? `App ${tx.applicationDate}`
      : 'Unfunded');
  const street = (tx.propertyAddress || '').split(',')[0].trim();
  const amt =
    tx.loanAmount !== null && tx.loanAmount !== undefined && !Number.isNaN(tx.loanAmount)
      ? `$${Math.round(tx.loanAmount).toLocaleString('en-US')}`
      : '';
  const rate =
    tx.rate !== null && tx.rate !== undefined && !Number.isNaN(tx.rate)
      ? `${Number(tx.rate).toFixed(3)}%`
      : '';
  const amtRate = amt && rate ? `${amt} @ ${rate}` : amt || rate;
  const outsideTag = tx.status === 'outside_lender' && tx.fundDate ? '[Outside]' : '';
  return [outsideTag, datePart, street, amtRate, tx.lender].filter(Boolean).join(' · ');
}

export function getNoteDisplayDate(note: CrmNote): string {
  if (note.noteDate && /^\d{4}-\d{2}-\d{2}$/.test(note.noteDate)) {
    return note.noteDate;
  }
  if (note.createdAt) {
    return note.createdAt.slice(0, 10);
  }
  return '';
}

export function sortNotesNewestFirst(notes: CrmNote[]): CrmNote[] {
  return [...notes].sort((a, b) => {
    const da = getNoteDisplayDate(a) || '0000-00-00';
    const db = getNoteDisplayDate(b) || '0000-00-00';
    if (da !== db) return db.localeCompare(da);
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

export const EXTENDED_FAMILY_RELATIONSHIPS: string[] = [
  'Son',
  'Daughter',
  'Parent',
  'Sibling',
  'In-Law',
  'Grandchild',
  'Aunt / Uncle',
  'Cousin',
  'Other Relative',
];

export interface CrmExtendedFamilyMember {
  id: string;
  name: string;
  relationship: string; // e.g. 'Son', 'Daughter', 'Parent', 'Sibling'
  dob: string; // YYYY-MM-DD birthdate or ''
  phone: string;
  email: string;
  notes: string;
}

export interface CrmContact {
  id: string;
  displayName: string;
  roles: ContactRole[];
  status: ContactStatus;
  primaryAgent: string;
  agents: string[];
  familyGroup?: string; // Shared family web name, e.g. "Patel Family"
  familyRole?: string; // Optional role in the family, e.g. "Parents", "Son", "Daughter"
  extendedFamily?: CrmExtendedFamilyMember[]; // Non-client family members (kids, siblings, parents)
  mailingAddress: CrmAddress;
  trust: CrmTrustInfo;
  vendorProfile: CrmVendorProfile;
  members: CrmPerson[];
  financials?: CrmFinancials;
  properties: CrmProperty[];
  transactions: CrmTransaction[];
  connections: CrmConnection[];
  notes: CrmNote[];
  tags: string[];
  reviewFlags: string[];
  nextFollowUpDate: string; // YYYY-MM-DD or ''
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

/**
 * Lightweight searchable summary stored in `crmIndex/shard_0..9` so the entire
 * 3,000+ household directory loads in ~10 Firestore reads (< 200ms).
 */
export interface CrmIndexEntry {
  id: string;
  displayName: string;
  roles: ContactRole[];
  status: ContactStatus;
  primaryAgent: string;
  agents: string[];
  familyGroup?: string;
  familyRole?: string;
  extendedFamilyNames?: string[];
  company: string;
  memberNames: string[];
  emails: string[];
  phones: string[];
  addresses: string[];
  dobs: string[];
  hobbies: string[];
  tags: string[];
  reviewFlags: string[];
  hasTrust: boolean;
  fundedCount: number;
  outsideLoanCount?: number;
  unfundedCount: number;
  lastFundDate: string;
  maxActiveRate: number | null;
  hasActiveArmOrHeloc: boolean;
  nextInsuranceRenewal: string;
  nextFollowUpDate: string;
  referredCount: number;
  connectionCount: number;
  hasAnySsn: boolean;
  updatedAt: string;
}

export interface WebsiteLead {
  id: string;
  name: string;
  email: string;
  phone: string;
  category: string;
  source: string;
  pageName: string;
  pathname: string;
  preferredDay?: string;
  preferredTime?: string;
  smsConsent?: boolean;
  notes?: string;
  message?: string;
  referralAndNotes?: string;
  propertyAddress?: string;
  loanAmount?: string;
  interestRate?: string;
  submittedAtIso?: string;
  leadStatus?: 'new' | 'contacted' | 'converted' | 'archived';
  convertedContactId?: string;
  [key: string]: unknown;
}

export interface CrmMetaDoc {
  customHobbies: string[];
  customTags: string[];
  lastPointImportAt?: string;
  lastPointImportRows?: number;
  lastPointImportHouseholds?: number;
  totalShards: number;
}

export const INDEX_SHARD_COUNT = 10;

export function getShardId(contactId: string): string {
  let hash = 0;
  for (let i = 0; i < contactId.length; i++) {
    hash = (hash * 31 + contactId.charCodeAt(i)) >>> 0;
  }
  return `shard_${hash % INDEX_SHARD_COUNT}`;
}

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createEmptySolar(): CrmSolarInfo {
  return {
    status: 'none',
    provider: '',
    monthlyPayment: null,
    payoffBalance: null,
    ucc1Filing: false,
    expirationDate: '',
    notes: '',
  };
}

export function createEmptyInsurance(): CrmInsuranceInfo {
  return {
    carrier: '',
    agentName: '',
    agentContactId: '',
    policyNumber: '',
    annualPremium: null,
    renewalDate: '',
    impounded: false,
    fairPlan: false,
    umbrellaNotes: '',
    notes: '',
  };
}

export function createEmptyHoa(): CrmHoaInfo {
  return {
    hasHoa: false,
    noHoa: false,
    name: '',
    managementCompany: '',
    monthlyDues: null,
    contactInfo: '',
    website: '',
    notes: '',
  };
}

export function createEmptyTrust(): CrmTrustInfo {
  return {
    hasTrust: false,
    vesting: '',
    trustName: '',
    trustDate: '',
    trustees: '',
    estateAttorneyContactId: '',
    notes: '',
  };
}

export function createEmptyVendorProfile(): CrmVendorProfile {
  return {
    company: '',
    title: '',
    licenseNumber: '',
    specialty: '',
    officeAddress: '',
    website: '',
    notes: '',
  };
}

export function createEmptyPerson(role: 'primary' | 'co_borrower' | 'other' = 'primary'): CrmPerson {
  return {
    id: makeId('per'),
    role,
    firstName: '',
    nickname: '',
    middleName: '',
    lastName: '',
    formerNames: [],
    dob: '',
    emails: [],
    phones: [],
    hobbies: [],
    ssnVault: null,
    employmentHistory: [],
    notes: '',
  };
}

export function createEmptyEmployment(): CrmEmployment {
  return {
    id: makeId('emp'),
    employer: '',
    title: '',
    employmentType: 'W-2',
    startDate: '',
    endDate: '',
    current: true,
    hrContactName: '',
    hrPhone: '',
    hrEmail: '',
    hrNotes: '',
    incomeNotes: '',
  };
}

export function createEmptyProperty(): CrmProperty {
  return {
    id: makeId('prop'),
    street: '',
    city: '',
    state: 'CA',
    zip: '',
    normalizedKey: '',
    ownershipStatus: 'owned',
    occupancy: 'primary',
    propertyType: '',
    estimatedValue: null,
    lastAppraisedValue: null,
    lastAppraisedDate: '',
    heldInTrust: false,
    vestingNotes: '',
    solar: createEmptySolar(),
    insurance: createEmptyInsurance(),
    hoa: createEmptyHoa(),
    notes: '',
  };
}

export function createEmptyContact(agent = 'Rakesh Jain', updatedBy = ''): CrmContact {
  const now = new Date().toISOString();
  return {
    id: makeId('hh'),
    displayName: '',
    roles: ['client'],
    status: 'active',
    primaryAgent: agent,
    agents: agent ? [agent] : [],
    mailingAddress: { street: '', city: '', state: 'CA', zip: '' },
    trust: createEmptyTrust(),
    vendorProfile: createEmptyVendorProfile(),
    members: [createEmptyPerson('primary')],
    properties: [],
    transactions: [],
    connections: [],
    notes: [],
    tags: [],
    reviewFlags: [],
    nextFollowUpDate: '',
    createdAt: now,
    updatedAt: now,
    updatedBy,
  };
}

/**
 * Normalize historical Point Agent strings to clean Lead Loan Officer names.
 * Per Rakesh's rule:
 * - Any `/DS`, `\DS`, `/DRN`, or `DS/MD` combo (e.g. `RAKESH JAIN/DS`, `MIKE DALE/DS`,
 *   `CW/DS`, `MD/DRN`, `RJ/DS`, `RK/DS`, `RK/DRN`, `YF/DS`) had David Sider as
 *   Lead Loan Officer and the first person as Loan Officer Assistant -> David Sider.
 */
export function normalizeAgentName(raw: string | null | undefined): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return 'Unassigned';

  const upper = trimmed.toUpperCase().replace(/\s+/g, ' ');

  // Slash / backslash combinations where David Sider was Lead LO
  if (
    /[\\/]\s*DS\b/.test(upper) ||
    /[\\/]\s*DRN\b/.test(upper) ||
    upper === 'DS/MD' ||
    upper.startsWith('DS/')
  ) {
    return 'David Sider';
  }

  // Slash combinations where Rakesh Jain was Lead LO
  if (
    /[\\/]\s*RJ\b/.test(upper) ||
    upper.startsWith('RAKESH JAIN/') ||
    upper.startsWith('RAKESH KUMAR JAIN/')
  ) {
    return 'Rakesh Jain';
  }

  // Other specific slash pairs
  if (upper === 'JIM RICE/MD') return 'Mike Dale';
  if (upper === 'MIKE DALE/CW') return 'Chris Wood';
  if (upper === 'MIKE DALE/JR') return 'Jim Rice';

  // Direct David Sider variants
  if (
    upper === 'DAVID SIDER' ||
    upper === 'DAVID S SIDER' ||
    upper === 'DAVID S. SIDER' ||
    upper === 'DAVID STERLING SIDER' ||
    upper === 'DAVID'
  ) {
    return 'David Sider';
  }

  // Direct Rakesh Jain variants
  if (
    upper === 'RAKESH JAIN' ||
    upper === 'RAKESH K JAIN' ||
    upper === 'RAKESH KUMAR JAIN' ||
    upper === 'RAKESH'
  ) {
    return 'Rakesh Jain';
  }

  // Direct Mike Dale variants
  if (
    upper === 'MIKE DALE' ||
    upper === 'MICHAEL DAVID DALE' ||
    upper === 'MICHAEL DALE'
  ) {
    return 'Mike Dale';
  }

  // Yale Fowler variants
  if (
    upper === 'YALE FOWLER' ||
    upper === 'YALE R FOWLER' ||
    upper === 'YALE RICHARD FOWLER'
  ) {
    return 'Yale Fowler';
  }

  // Ron Kaufmann variants
  if (upper === 'RON KAUFMANN' || upper === 'RON KAUFMAN') return 'Ron Kaufmann';

  // Chris Wood
  if (upper === 'CHRIS WOOD') return 'Chris Wood';

  // Rick Guinto
  if (upper === 'RICK GUINTO' || upper === 'RICK') return 'Rick Guinto';

  // Luisa Derbez
  if (upper === 'LUISA DERBEZ' || upper === 'LUISA DEBREZ') return 'Luisa Derbez';

  // Brant Benun
  if (upper === 'BRANT BENUN') return 'Brant Benun';

  // Monica Sutton
  if (upper === 'MONICA SUTTON') return 'Monica Sutton';

  // Carol Brannon
  if (upper === 'CAROL BRANNON' || upper === 'CAROL BANNON') return 'Carol Brannon';

  // Mike Byrd
  if (upper === 'MIKE BYRD') return 'Mike Byrd';

  // Sam Baugh
  if (upper === 'SAM BAUGH' || upper === 'SAMUEL BAUGH') return 'Sam Baugh';

  // Mark Handley
  if (upper === 'MARK HANDLEY') return 'Mark Handley';

  // Jim Rice
  if (upper === 'JIM RICE' || upper === 'RICE, JIM') return 'Jim Rice';

  // Avi / Abe Cohen
  if (upper === 'AVI COHEN' || upper === 'ABE COHEN' || upper === 'AVE COHEN') return 'Avi Cohen';

  // Mark Allen
  if (upper === 'MARK ALLEN' || upper === 'MARL ALLEN') return 'Mark Allen';

  // Harry Dennis
  if (upper === 'HARRY DENNIS') return 'Harry Dennis';

  // Jeff Holloway
  if (upper === 'JEFF HOLLOWAY' || upper === 'JEFF H.') return 'Jeff Holloway';

  // Title-case fallback
  return trimmed
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function titleCaseName(s: string): string {
  const clean = String(s || '').trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  // Preserve mixed-case names like McHugh or O'Rourke if already mixed case
  const isAllUpper = clean === clean.toUpperCase();
  const isAllLower = clean === clean.toLowerCase();
  if (!isAllUpper && !isAllLower) return clean;
  return clean
    .toLowerCase()
    .replace(/(^|[\s'-])([a-z])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`);
}

export function computeAge(dob: string, refDate = new Date()): number | null {
  if (!dob) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dob.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (year < 1900 || year > refDate.getFullYear()) return null;
  let age = refDate.getFullYear() - year;
  const monthDiff = refDate.getMonth() - month;
  if (monthDiff < 0 || (monthDiff === 0 && refDate.getDate() < day)) {
    age--;
  }
  return age >= 0 && age <= 125 ? age : null;
}

export function isAge55Plus(dob: string, refDate = new Date()): boolean {
  const age = computeAge(dob, refDate);
  return age !== null && age >= 55;
}

export function formatPersonName(p: Pick<CrmPerson, 'firstName' | 'middleName' | 'lastName'>): string {
  return [p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ').trim();
}

export function buildDisplayName(members: CrmPerson[], vendorCompany?: string): string {
  const valid = members.filter((m) => m.firstName || m.lastName);
  if (valid.length === 0) return vendorCompany || 'Unnamed Contact';
  if (valid.length === 1) {
    return `${valid[0].firstName} ${valid[0].lastName}`.trim();
  }
  const p1 = valid[0];
  const p2 = valid[1];
  const sameLast =
    p1.lastName &&
    p2.lastName &&
    p1.lastName.toLowerCase() === p2.lastName.toLowerCase();
  if (valid.length === 2) {
    return sameLast
      ? `${p1.firstName} & ${p2.firstName} ${p1.lastName}`.trim()
      : `${p1.firstName} ${p1.lastName} & ${p2.firstName} ${p2.lastName}`.trim();
  }
  const base = sameLast
    ? `${p1.firstName} & ${p2.firstName} ${p1.lastName}`.trim()
    : `${p1.firstName} ${p1.lastName} & ${p2.firstName} ${p2.lastName}`.trim();
  return `${base} (+${valid.length - 2})`;
}

export function buildIndexEntry(c: CrmContact): CrmIndexEntry {
  const memberNames: string[] = [];
  const emailSet = new Set<string>();
  const phoneSet = new Set<string>();
  const dobSet = new Set<string>();
  const hobbySet = new Set<string>();
  let hasAnySsn = false;

  for (const m of c.members || []) {
    const full = formatPersonName(m);
    if (full) memberNames.push(full);
    if (m.nickname?.trim()) {
      const nick = m.nickname.trim();
      memberNames.push(m.lastName ? `${nick} ${m.lastName}`.trim() : nick);
    }
    for (const fn of m.formerNames || []) {
      if (fn) memberNames.push(fn);
    }
    for (const e of m.emails || []) {
      if (e) emailSet.add(e.toLowerCase());
    }
    for (const ph of m.phones || []) {
      if (ph) phoneSet.add(ph);
    }
    if (m.dob) dobSet.add(m.dob);
    for (const h of m.hobbies || []) {
      if (h) hobbySet.add(h);
    }
    if (m.ssnVault?.ct) hasAnySsn = true;
  }

  const addrSet = new Set<string>();
  if (c.mailingAddress?.street) {
    addrSet.add(
      [c.mailingAddress.street, c.mailingAddress.city, c.mailingAddress.state, c.mailingAddress.zip]
        .filter(Boolean)
        .join(', ')
    );
  }
  let nextInsuranceRenewal = '';
  for (const prop of c.properties || []) {
    const line = [prop.street, prop.city, prop.state, prop.zip].filter(Boolean).join(', ');
    if (line) addrSet.add(line);
    const ren = prop.insurance?.renewalDate;
    if (ren && (!nextInsuranceRenewal || ren < nextInsuranceRenewal)) {
      nextInsuranceRenewal = ren;
    }
  }

  let fundedCount = 0;
  let outsideLoanCount = 0;
  let unfundedCount = 0;
  let lastFundDate = '';
  let maxActiveRate: number | null = null;
  let hasActiveArmOrHeloc = false;

  for (const tx of c.transactions || []) {
    if (tx.status === 'funded' || tx.status === 'outside_lender') {
      if (tx.status === 'funded') {
        fundedCount++;
        if (tx.fundDate && tx.fundDate > lastFundDate) lastFundDate = tx.fundDate;
      } else {
        outsideLoanCount++;
      }
      if (tx.isActiveLoan) {
        if (typeof tx.rate === 'number' && !Number.isNaN(tx.rate)) {
          if (maxActiveRate === null || tx.rate > maxActiveRate) maxActiveRate = tx.rate;
        }
        if (tx.loanCategory === 'ARM' || tx.loanCategory === 'HELOC') {
          hasActiveArmOrHeloc = true;
        }
      }
    } else {
      unfundedCount++;
    }
  }

  const referredCount = (c.connections || []).filter(
    (conn) => conn.relationshipType === 'referred_client'
  ).length;

  return {
    id: c.id,
    displayName: c.displayName || buildDisplayName(c.members, c.vendorProfile?.company),
    roles: c.roles?.length ? c.roles : ['client'],
    status: c.status || 'active',
    primaryAgent: c.primaryAgent || 'Unassigned',
    agents: c.agents || [],
    ...(c.familyGroup?.trim() ? { familyGroup: c.familyGroup.trim() } : {}),
    ...(c.familyRole?.trim() ? { familyRole: c.familyRole.trim() } : {}),
    ...(c.extendedFamily?.length
      ? { extendedFamilyNames: c.extendedFamily.map((ef) => ef.name).filter(Boolean) }
      : {}),
    company: c.vendorProfile?.company || '',
    memberNames,
    emails: [...emailSet],
    phones: [...phoneSet],
    addresses: [...addrSet],
    dobs: [...dobSet],
    hobbies: [...hobbySet],
    tags: c.tags || [],
    reviewFlags: c.reviewFlags || [],
    hasTrust: Boolean(c.trust?.hasTrust),
    fundedCount,
    ...(outsideLoanCount > 0 ? { outsideLoanCount } : {}),
    unfundedCount,
    lastFundDate,
    maxActiveRate,
    hasActiveArmOrHeloc,
    nextInsuranceRenewal,
    nextFollowUpDate: c.nextFollowUpDate || '',
    referredCount,
    connectionCount: (c.connections || []).length,
    hasAnySsn,
    updatedAt: c.updatedAt || new Date().toISOString(),
  };
}
