export type LoanType = 'Conventional' | 'FHA' | 'VA' | 'Non-QM';
export type LoanTermMonths = 360 | 240 | 180 | 120 | 84 | 60;
export type WorkspaceRole = 'lo' | 'buyer' | 'agent';
export type SafeFitLevel = 'fits' | 'review' | 'exceeds' | 'pending';
export type NoteTag = 'note' | 'must_have' | 'concern' | 'deal_breaker';

export interface ClosingCostSchedule {
  lenderFees: number; // Underwriting / Processing / Admin fee (e.g. 1295)
  originationPointsPct: number; // Origination / Discount points (% of loan amount, e.g. 0)
  appraisalFee: number; // e.g. 650
  creditReportFee: number; // Credit report, flood & tax service (e.g. 150)
  titleRatePct: number; // Lender's Title Policy & endorsements (% of loan, e.g. 0.25)
  escrowRatePct: number; // Buyer's share of escrow (% of price, e.g. 0.20)
  escrowBaseFee: number; // Base escrow fee (e.g. 500)
  recordingAndNotaryFee: number; // County recording, notary & wire (e.g. 350)
  hoaCertFee: number; // HOA certification / transfer / demand (applied when hoaDues > 0, e.g. 450)
}

export interface CostLineItem {
  label: string;
  detail?: string;
  amount: number;
}

/**
 * Public/shared loan program parameters (stored on buyerWorkspaces/{id}).
 * Contains ZERO borrower income, assets, liabilities, reserves, or DTI limits.
 */
export interface LoanProgramTerms {
  label: string; // e.g., "Conventional 20% Down" or "FHA 3.5% Down"
  loanType: LoanType;
  loanTermMonths: LoanTermMonths;
  noteRate: number; // Annual % (e.g., 6.375)
  noteRateUpdatedAt?: string; // YYYY-MM-DD auto-stamped whenever LO edits noteRate (visible to LO & Buyer/Agent)
  downPaymentMode?: 'percent' | 'fixed_amount'; // Default 'percent'
  downPaymentPercent: number; // Used when downPaymentMode !== 'fixed_amount' (e.g., 20 or 3.5)
  downPaymentAmount?: number; // Used when downPaymentMode === 'fixed_amount' (e.g., 200000)
  closingCostPercent: number; // Legacy fallback if closingCostSchedule is omitted
  fixedClosingCosts: number; // Legacy fallback if closingCostSchedule is omitted
  closingCostSchedule?: ClosingCostSchedule; // Itemized lender, title, escrow, appraisal, HOA cert
  prepaidMonthsTax: number; // Default fallback impound months if no closing date
  prepaidMonthsInsurance: number; // Total months (12 first yr + reserve cushion, default 14)
  prepaidInterestDays: number; // Fallback interest days if no closing date
  includeImpounds?: boolean; // Escrow impounds for property taxes & homeowners insurance (required on FHA/VA; default true)
  sellerCredit: number; // Default seller/lender credit ($)
  // Conventional / Non-QM MI
  manualMIFactor?: number; // Annual % of base loan amount (e.g., 0.45)
  // FHA specific
  financeUFMIP?: boolean; // 1.75% upfront MIP
  // VA specific
  vaExempt?: boolean;
  vaUsage?: 'First-Time' | 'Subsequent';
  financeVAFundingFee?: boolean;
}

/**
 * Private underwriting guardrails (stored ONLY in buyerFinancials/{id}).
 */
export interface ProgramGuardrails {
  warnDti: number; // Yellow caution starts above this (e.g., 43)
  targetMaxDti: number; // Standard max DTI (e.g., 45)
  hardMaxDti: number; // Absolute program ceiling (e.g., 50 or 56.99 for FHA)
  maxFrontEndDti?: number; // Optional housing-ratio ceiling
  reservesMode: 'months_pitia' | 'fixed_amount';
  requiredReservesMonths: number; // e.g., 2 or 6 months of PITIA
  requiredReservesFixed: number; // Used when reservesMode === 'fixed_amount'
}

export type IncomeSourceType =
  | 'Salary'
  | 'Bonus'
  | 'Commission'
  | 'RSU / Stock'
  | 'Self-Employed'
  | 'Rental Income'
  | 'Other';

export interface IncomeSourceItem {
  id: string;
  type: IncomeSourceType;
  description?: string; // Explanation / employer / notes (especially for Other)
  monthlyAmount: number;
}

export type AssetSourceType =
  | 'Checking'
  | 'Savings / HYSA'
  | 'Brokerage / Investments'
  | '401k / Retirement'
  | 'Gift Funds'
  | 'Home Sale Proceeds'
  | 'Other';

export interface AssetSourceItem {
  id: string;
  type: AssetSourceType;
  description?: string; // Institution / account / explanation
  amount: number;
}

export interface IncomeBreakdown {
  baseMonthly: number;
  bonusMonthly: number;
  commissionMonthly: number;
  selfEmployedMonthly: number;
  rsuMonthly?: number;
}

export interface AssetBreakdown {
  checking: number;
  savings: number;
  investment: number;
  retirement: number;
  giftFunds?: number;
}

export type LiabilityType =
  | 'Auto Loan'
  | 'Credit Card'
  | 'Student Loan'
  | 'Personal Loan'
  | 'Alimony / Child Support'
  | 'Other Real Estate'
  | 'Other'
  | 'Misc';

export interface LiabilityItem {
  id: string;
  type: LiabilityType;
  description?: string;
  monthlyPayment: number;
  balance?: number;
  paidOffToQualify: boolean;
}

export interface WorkspaceBorrower {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  incomeItems?: IncomeSourceItem[];
  assetItems?: AssetSourceItem[];
  income?: IncomeBreakdown; // Legacy compatibility
  assets?: AssetBreakdown; // Legacy compatibility
  liabilities: LiabilityItem[];
}

export interface BankStatementAttachment {
  id: string;
  bankName: string;
  accountValue: number;
  periodEndingDate: string;
  fileName: string;
  fileUrl: string;
  storagePath?: string;
}

export interface PreApprovalDefaults {
  includeOrangeFlag: boolean;
  contingencyDays: number;
  closingDays: number;
  includeAssetsSentence: boolean;
  verifiedAssetsAmount: number;
  customConditions: string[];
  expirationDate?: string;
}

/**
 * STRICTLY PRIVATE document: buyerFinancials/{workspaceId}
 * Readable ONLY by Loan Officers and the invited Buyer(s). DENIED to Agents.
 */
/**
 * STRICTLY LO-ONLY private quote/pricing notes: loPrivateNotes/{workspaceId}
 * Readable and writable ONLY by Loan Officers (hidden from BOTH Buyers and Agents).
 */
export interface LoPrivateNotesDoc {
  workspaceId: string;
  programANote: string; // Lender, promotion, lock notes for Program A
  programBNote: string; // Lender, promotion, lock notes for Program B
  generalNote: string; // General LO underwriting / quote notes
  updatedAt: string;
  updatedBy?: string;
}

export interface BuyerFinancials {
  workspaceId: string;
  borrowers: WorkspaceBorrower[];
  totals: {
    qualifyingMonthlyIncome: number;
    activeMonthlyDebt: number;
    availableFunds: number; // Cash available for Down Payment & Closing Costs (sum of Amt Avail)
    reserveEligibleRemainingAssets?: number; // Remaining Appx Balance - Amt Avail (70% for 401k/IRA/ROTH, 100% otherwise)
    debtsToBePaidOffAtClosing?: number; // Sum of balances for liabilities marked Intend to Payoff to Qualify = Y
  };
  /** Optional direct LO overrides when LO enters summary totals directly */
  useDirectTotals?: boolean;
  directTotals?: {
    qualifyingMonthlyIncome: number;
    activeMonthlyDebt: number;
    availableFunds: number;
    reserveEligibleRemainingAssets?: number;
    debtsToBePaidOffAtClosing?: number;
  };
  programAGuardrails: ProgramGuardrails;
  programBGuardrails: ProgramGuardrails;
  preApprovalDefaults: PreApprovalDefaults;
  bankStatements: BankStatementAttachment[];
  lastSyncedFromCrmAt?: string;
  updatedAt: string;
}

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface CommuteDestination {
  id: string;
  label: string; // e.g., "Sarah Work - Sorrento Valley"
  address: string;
  workdaysPerWeek: number; // e.g., 5 (synced with daysOfWeek.length)
  daysOfWeek?: WeekdayKey[]; // Exact days checked (defaults to Mon–Fri when omitted)
  morningTimeMode?: 'arrive_by' | 'leave_at'; // Arrive at location by vs. Leave home at
  targetArrivalTime: string; // "08:30" (used as arrive-by or leave-home time based on morningTimeMode)
  typicalDepartureTime: string; // "17:30" (PM departure from location back home)
}

export interface DestinationCommuteResult {
  destinationId: string;
  label: string;
  morningMinutes: number;
  eveningMinutes: number;
  distanceMiles: number;
  workdaysPerWeek: number;
  daysOfWeek?: WeekdayKey[];
  dailyBreakdown?: Partial<Record<WeekdayKey, { morningMinutes: number; eveningMinutes: number }>>;
  dailyRoundTripMinutes: number;
  monthlyHours: number;
  monthlyMiles: number;
  morningTimeMode?: 'arrive_by' | 'leave_at';
  recommendedLeaveHomeTime?: string; // e.g., "07:58" when morningTimeMode === 'arrive_by'
  source: 'google_routes' | 'manual';
  updatedAt: string;
}

export interface PropertyCommuteSummary {
  byDestination: Record<string, DestinationCommuteResult>;
  totalDailyRoundTripMinutes: number;
  totalMonthlyHours: number;
  totalAnnualHours: number;
  totalMonthlyMiles: number;
  computedAt: string;
}

export interface PropertyNote {
  id: string;
  authorRole: WorkspaceRole;
  authorName: string;
  authorEmail: string;
  text: string;
  tag: NoteTag;
  createdAt: string;
}

export interface SafeFitStatus {
  programA: SafeFitLevel;
  programB: SafeFitLevel;
  evaluatedAt: string;
}

export type WildfireHazardClass = 'Very High' | 'High' | 'Moderate' | 'None' | 'Unknown';

export interface PropertyHazardProfile {
  addressKey: string;
  checkedAt: string;
  lat?: number;
  lng?: number;
  /** CAL FIRE Fire Hazard Severity Zone (California properties) */
  wildfireZone?: WildfireHazardClass;
  wildfireLabel?: string; // e.g., "SRA Very High" or "LRA Very High"
  /** FEMA National Flood Hazard Layer (all US states) */
  floodZone?: string; // e.g., "AE", "A", "VE", "X"
  floodZoneSubtype?: string; // e.g., "FLOODWAY", "AREA OF MINIMAL FLOOD HAZARD"
  floodInsuranceRequired?: boolean; // True for Special Flood Hazard Areas (Zones A, AE, AH, AO, V, VE)
  estimatedAnnualFloodInsurance?: number; // Default $1,800/yr when floodInsuranceRequired is true
}

/**
 * SHARED subcollection document: buyerWorkspaces/{workspaceId}/properties/{propertyId}
 * Readable and creatable by LO, Buyer, and Assigned Agent.
 */
export interface WorkspaceProperty {
  id: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  parcelNumber?: string; // Assessor Parcel Number (APN), auto-populated from free County GIS when available
  listingUrl?: string;
  purchasePrice: number; // MLS List Price
  offerPrice?: number; // Optional buyer Offer Price (when set, PITIA, Cash to Close & DTI calculate from offerPrice)
  hoaDues: number; // Monthly HOA + Master HOA
  isAttachedCondo?: boolean; // If true, adds $450 HOA certification / condo questionnaire fee to closing costs
  propertyTaxRate: number; // Annual % (e.g., 1.17)
  melloRoosMonthly: number; // Monthly Mello-Roos / CFD / special assessments
  annualInsurance?: number; // Optional override; defaults to 0.35% (or 0.55% High / 0.95% Very High Wildfire)
  annualFloodInsurance?: number; // Optional override; auto-estimates $1,800/yr when in FEMA Zone A/AE/V/VE
  hazardProfile?: PropertyHazardProfile;
  sellerCreditOverride?: number; // Property-specific seller credit override
  beds?: number;
  baths?: number;
  sqft?: number;
  addedByRole: WorkspaceRole;
  addedByName: string;
  addedByEmail: string;
  verifiedByLo: boolean;
  verifiedAt?: string;
  selectedForCompare: boolean;
  notes: PropertyNote[];
  commuteSummary?: PropertyCommuteSummary;
  safeFitStatus?: SafeFitStatus;
  lat?: number;
  lng?: number;
  streetViewImage?: string; // Cached Google Street View or Static Map satellite JPEG data URL
  streetViewAddressKey?: string; // Address string used to generate cached Street View / satellite thumbnail
  streetViewStatus?: 'ok' | 'satellite' | 'unavailable';
  satelliteAttempted?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMapPin {
  label: string; // "1", "2", "3" for homes; "A", "B" for commute destinations
  kind: 'property' | 'commute';
  refId: string;
  title: string;
  subtitle?: string;
  address: string;
}

export interface WorkspaceMapPreview {
  imageDataUrl: string; // Cached retina Google Maps Static JPEG data URL
  hash: string; // Address fingerprint so map only regenerates when homes or commutes change
  pins: WorkspaceMapPin[];
  updatedAt: string;
}

/**
 * SHARED root document: buyerWorkspaces/{workspaceId}
 * Readable by LO, Buyer(s), and Assigned Agent.
 */
export interface BuyerWorkspace {
  id: string;
  displayName: string; // e.g., "John & Jane Smith"
  buyerEmails: string[]; // Lowercased emails
  agentEmail?: string; // Lowercased email
  agentName?: string;
  crmContactId?: string; // Optional link to Contact Database (crmContacts/{id})
  crmAgentContactId?: string; // Optional link to Agent record in Contact Database
  assignedLoId: 'rakesh' | 'david';
  status: 'active' | 'archived';
  estimatedClosingDate?: string; // YYYY-MM-DD used for prepaid interest, tax & HOA pro-rations
  programA: LoanProgramTerms;
  programB: LoanProgramTerms;
  commuteDestinations: CommuteDestination[];
  mapPreview?: WorkspaceMapPreview;
  lastBuyerActiveAt?: string;
  lastBuyerActiveEmail?: string;
  createdAt: string;
  updatedAt: string;
}

export type LoActivityAlertType =
  | 'property_added'
  | 'exceeds_limit'
  | 'buyer_returned'
  | 'preapproval_requested';

export interface LoActivityAlert {
  id: string;
  workspaceId: string;
  workspaceName: string;
  crmContactId?: string;
  alertType: LoActivityAlertType;
  headline: string;
  summary: string;
  talkingPoint?: string;
  actorLabel: string;
  propertyId?: string;
  propertyAddress?: string;
  emailSent?: boolean;
  read: boolean;
  createdAt: string;
}

export interface PreApprovalRequest {
  id: string;
  workspaceId: string;
  workspaceName: string;
  propertyId: string;
  propertyAddress: string;
  purchasePrice: number;
  programKey: 'A' | 'B';
  programLabel: string;
  requestedByRole: WorkspaceRole;
  requestedByName: string;
  requestedByEmail: string;
  note?: string;
  status: 'pending' | 'issued' | 'declined';
  createdAt: string;
  resolvedAt?: string;
}

/** Calculated output structures */
export interface PitiaBreakdown {
  baseLoanAmount: number;
  finalLoanAmount: number;
  financedUpfrontFee: number;
  ltv: number;
  downPaymentDollars: number;
  monthlyPI: number;
  monthlyBaseTaxes: number;
  monthlyMelloRoos: number;
  monthlyTotalTaxes: number;
  monthlyInsurance: number;
  monthlyFloodInsurance: number;
  wildfireInsuranceBumped?: boolean;
  insuranceRateUsedPct?: number;
  monthlyMI: number;
  miAnnualFactorPct: number;
  monthlyHOA: number;
  totalMonthlyPITIA: number;
}

export interface CashToCloseBreakdown {
  closingDateUsed?: string;
  downPayment: number;
  estimatedClosingCosts: number;
  closingCostLineItems: CostLineItem[];
  prepaidTaxes: number;
  proratedTaxes: number;
  prepaidInsurance: number;
  prepaidInterest: number;
  prepaidInterestDaysUsed: number;
  proratedHoa: number;
  totalPrepaidsAndImpounds: number;
  prepaidLineItems: CostLineItem[];
  otherDebtsToBePaidOff: number; // Liabilities marked "Intend to Payoff to Qualify? = Y" (Buyer & LO only; hidden from Agent)
  sellerCredit: number;
  totalCashToClose: number;
}

export interface QualificationResult {
  programKey: 'A' | 'B';
  pitia: PitiaBreakdown;
  cashToClose: CashToCloseBreakdown;
  frontEndDti: number;
  backEndDti: number;
  dtiStatus: 'green' | 'yellow' | 'orange' | 'red';
  dtiMessage: string;
  cashSurplusOrShortfall: number; // positive = surplus, negative = shortfall
  passesCashToClose: boolean;
  requiredReservesDollars: number;
  remainingFundsAfterClosing: number;
  reservesSurplusOrShortfall: number;
  passesReserves: boolean;
  overallLevel: SafeFitLevel; // 'fits' | 'review' | 'exceeds'
  summaryReasons: string[];
}
