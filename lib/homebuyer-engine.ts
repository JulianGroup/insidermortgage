import { lookupCAZipTaxRate } from '../src/data/caZipTaxRates';
import type {
  BuyerFinancials,
  CashToCloseBreakdown,
  ClosingCostSchedule,
  CommuteDestination,
  CostLineItem,
  DestinationCommuteResult,
  LoanProgramTerms,
  PitiaBreakdown,
  ProgramGuardrails,
  PropertyCommuteSummary,
  QualificationResult,
  SafeFitLevel,
  WeekdayKey,
  WorkspaceBorrower,
  WorkspaceProperty,
} from './homebuyer-types';

export const ALL_WEEKDAYS: Array<{ key: WeekdayKey; short: string; label: string }> = [
  { key: 'mon', short: 'M', label: 'Mon' },
  { key: 'tue', short: 'T', label: 'Tue' },
  { key: 'wed', short: 'W', label: 'Wed' },
  { key: 'thu', short: 'Th', label: 'Thu' },
  { key: 'fri', short: 'F', label: 'Fri' },
  { key: 'sat', short: 'Sa', label: 'Sat' },
  { key: 'sun', short: 'Su', label: 'Sun' },
];

export const DEFAULT_WORKWEEK_DAYS: WeekdayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri'];

export function resolveDestinationDays(
  dest: Pick<CommuteDestination, 'daysOfWeek' | 'workdaysPerWeek'>
): WeekdayKey[] {
  if (Array.isArray(dest.daysOfWeek) && dest.daysOfWeek.length > 0) {
    // Preserve canonical Mon -> Sun order
    const set = new Set(dest.daysOfWeek);
    return ALL_WEEKDAYS.map((w) => w.key).filter((k) => set.has(k));
  }
  const count = Math.min(7, Math.max(1, Math.round(Number(dest.workdaysPerWeek) || 5)));
  return ALL_WEEKDAYS.slice(0, count).map((w) => w.key);
}

export function formatDaysOfWeekShort(days: WeekdayKey[]): string {
  const ordered = resolveDestinationDays({ daysOfWeek: days, workdaysPerWeek: days.length || 5 });
  const keyStr = ordered.join(',');
  if (keyStr === 'mon,tue,wed,thu,fri') return 'Mon–Fri (5d/wk)';
  if (keyStr === 'mon,tue,wed,thu,fri,sat,sun') return 'Daily (7d/wk)';
  if (keyStr === 'sat,sun') return 'Sat–Sun (2d/wk)';
  const labels = ordered.map((k) => ALL_WEEKDAYS.find((w) => w.key === k)?.label || k);
  return `${labels.join(', ')} (${ordered.length}d/wk)`;
}

/** Default itemized California-realistic buyer closing cost schedule */
export function createDefaultClosingCostSchedule(): ClosingCostSchedule {
  return {
    lenderFees: 1295, // Underwriting, processing & admin
    originationPointsPct: 0, // Discount / origination points (% of loan)
    appraisalFee: 650,
    creditReportFee: 150, // Credit report, flood cert & tax service
    titleRatePct: 0.25, // Lender's title policy & endorsements (% of loan)
    escrowRatePct: 0.20, // Buyer's share of escrow (% of purchase price)
    escrowBaseFee: 500, // Base settlement/escrow fee
    recordingAndNotaryFee: 350, // Recording, notary & wire
    hoaCertFee: 450, // HOA cert / transfer / demand (only charged when HOA > $0)
  };
}

/** Standard California property tax impound months by closing month (1–12) */
const CA_TAX_IMPOUND_MONTHS_BY_CLOSE_MONTH: Record<number, number> = {
  1: 4, // Jan close (1st pmt Mar)
  2: 5, // Feb close
  3: 6, // Mar close
  4: 2, // Apr close (2nd installment paid at close)
  5: 3, // May close
  6: 4, // Jun close
  7: 5, // Jul close
  8: 6, // Aug close
  9: 7, // Sep close
  10: 2, // Oct close (1st installment paid at close)
  11: 3, // Nov close
  12: 4, // Dec close
};

export function getDefaultEstimatedClosingDate(daysFromToday = 30): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDateParts(iso?: string): { year: number; month: number; day: number; daysInMonth: number } | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const daysInMonth = new Date(y, m, 0).getDate();
  return { year: y, month: m, day: Math.min(d, daysInMonth), daysInMonth };
}

/** National baseline FHA MIP threshold ($726,200 in HUD Mortgagee Letter 2023-05) */
export const FHA_MIP_BASE_THRESHOLD = 726200;
export const WEEKS_PER_MONTH = 52 / 12; // 4.3333...

export function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function round3(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;
}

/** Format any percentage consistently to 3 decimal places (e.g., 1.150%, 49.012%) */
export function fmtPct3(n: number | undefined | null): string {
  const v = Number(n);
  return `${(Number.isFinite(v) ? v : 0).toFixed(3)}%`;
}

export function roundWhole(n: number): number {
  return Math.round(Number.isFinite(n) ? n : 0);
}

/**
 * Default property tax rate lookup (uses California BOE ZIP lookup when in CA,
 * otherwise sensible state defaults across Insider Mortgage's licensed states).
 */
export function suggestPropertyTaxRate(zip?: string, state?: string): { rate: number; sourceLabel: string } {
  const caMatch = lookupCAZipTaxRate(zip || '');
  if (caMatch) {
    return { rate: caMatch.rate, sourceLabel: `${caMatch.county} est.` };
  }
  const st = (state || '').trim().toUpperCase();
  const stateDefaults: Record<string, number> = {
    CA: 1.17,
    AZ: 0.62,
    FL: 0.98,
    UT: 0.58,
    WA: 0.94,
  };
  if (st && stateDefaults[st] !== undefined) {
    return { rate: stateDefaults[st], sourceLabel: `${st} state avg.` };
  }
  return { rate: 1.15, sourceLabel: 'Default est.' };
}

/**
 * Aggregate multi-borrower income, active debts (excluding paidOffToQualify), and assets.
 * Supports both itemized arrays (incomeItems / assetItems) and legacy flat breakdowns.
 */
export function aggregateBorrowerFinancials(borrowers: WorkspaceBorrower[]) {
  let qualifyingMonthlyIncome = 0;
  let activeMonthlyDebt = 0;
  let availableFunds = 0;

  for (const b of borrowers || []) {
    if (Array.isArray(b.incomeItems)) {
      for (const item of b.incomeItems) {
        qualifyingMonthlyIncome += Math.max(0, Number(item.monthlyAmount) || 0);
      }
    } else if (b.income) {
      qualifyingMonthlyIncome +=
        (Number(b.income.baseMonthly) || 0) +
        (Number(b.income.bonusMonthly) || 0) +
        (Number(b.income.commissionMonthly) || 0) +
        (Number(b.income.selfEmployedMonthly) || 0) +
        (Number(b.income.rsuMonthly) || 0);
    }

    if (Array.isArray(b.assetItems)) {
      for (const item of b.assetItems) {
        availableFunds += Math.max(0, Number(item.amount) || 0);
      }
    } else if (b.assets) {
      availableFunds +=
        (Number(b.assets.checking) || 0) +
        (Number(b.assets.savings) || 0) +
        (Number(b.assets.investment) || 0) +
        (Number(b.assets.retirement) || 0) +
        (Number(b.assets.giftFunds) || 0);
    }

    for (const liab of b.liabilities || []) {
      if (!liab.paidOffToQualify) {
        activeMonthlyDebt += Math.max(0, Number(liab.monthlyPayment) || 0);
      }
    }
  }

  return {
    qualifyingMonthlyIncome: round2(qualifyingMonthlyIncome),
    activeMonthlyDebt: round2(activeMonthlyDebt),
    availableFunds: round2(availableFunds),
  };
}

/** Format a clean household display name from 1+ borrowers (e.g., "Jordan & Sarah Kangwijaya") */
export function formatHouseholdDisplayName(borrowers: WorkspaceBorrower[]): string {
  const named = (borrowers || []).filter((b) => (b.firstName || '').trim() || (b.lastName || '').trim());
  if (named.length === 0) return '';
  if (named.length === 1) {
    return `${named[0].firstName || ''} ${named[0].lastName || ''}`.trim();
  }
  const sameLast =
    named.length === 2 &&
    named[0].lastName.trim() &&
    named[0].lastName.trim().toLowerCase() === named[1].lastName.trim().toLowerCase();
  if (sameLast) {
    return `${named[0].firstName.trim()} & ${named[1].firstName.trim()} ${named[0].lastName.trim()}`.trim();
  }
  return named.map((b) => `${b.firstName || ''} ${b.lastName || ''}`.trim()).join(' & ');
}

export function getEffectiveFinancialTotals(financials: BuyerFinancials) {
  if (financials.useDirectTotals && financials.directTotals) {
    return {
      qualifyingMonthlyIncome: Number(financials.directTotals.qualifyingMonthlyIncome) || 0,
      activeMonthlyDebt: Number(financials.directTotals.activeMonthlyDebt) || 0,
      availableFunds: Number(financials.directTotals.availableFunds) || 0,
      reserveEligibleRemainingAssets: Number(financials.directTotals.reserveEligibleRemainingAssets) || 0,
      debtsToBePaidOffAtClosing: Number(financials.directTotals.debtsToBePaidOffAtClosing) || 0,
    };
  }
  if (
    financials.totals &&
    (financials.totals.qualifyingMonthlyIncome > 0 ||
      financials.totals.availableFunds > 0 ||
      (financials.totals.reserveEligibleRemainingAssets || 0) > 0 ||
      (financials.totals.debtsToBePaidOffAtClosing || 0) > 0)
  ) {
    return {
      qualifyingMonthlyIncome: Number(financials.totals.qualifyingMonthlyIncome) || 0,
      activeMonthlyDebt: Number(financials.totals.activeMonthlyDebt) || 0,
      availableFunds: Number(financials.totals.availableFunds) || 0,
      reserveEligibleRemainingAssets: Number(financials.totals.reserveEligibleRemainingAssets) || 0,
      debtsToBePaidOffAtClosing: Number(financials.totals.debtsToBePaidOffAtClosing) || 0,
    };
  }
  const agg = aggregateBorrowerFinancials(financials.borrowers || []);
  const debtsToPayOff = (financials.borrowers || []).reduce(
    (sum, b) =>
      sum +
      (b.liabilities || [])
        .filter((l) => l.paidOffToQualify)
        .reduce((s, l) => s + Math.max(0, Number(l.balance) || 0), 0),
    0
  );
  return {
    ...agg,
    reserveEligibleRemainingAssets: Number(financials.totals?.reserveEligibleRemainingAssets) || 0,
    debtsToBePaidOffAtClosing: round2(debtsToPayOff),
  };
}

/**
 * Compute financed upfront fee (FHA 1.75% UFMIP or VA Funding Fee).
 */
export function calculateFinancedUpfrontFee(
  purchasePrice: number,
  baseLoanAmount: number,
  program: LoanProgramTerms
): number {
  if (baseLoanAmount <= 0 || purchasePrice <= 0) return 0;

  if (program.loanType === 'FHA' && program.financeUFMIP !== false) {
    return round2(baseLoanAmount * 0.0175);
  }

  if (program.loanType === 'VA' && !program.vaExempt && program.financeVAFundingFee !== false) {
    const downPaymentPercent = ((purchasePrice - baseLoanAmount) / purchasePrice) * 100;
    let fundingFeeFactor = 0;
    if ((program.vaUsage || 'First-Time') === 'First-Time') {
      if (downPaymentPercent < 5) fundingFeeFactor = 0.0215;
      else if (downPaymentPercent < 10) fundingFeeFactor = 0.015;
      else fundingFeeFactor = 0.0125;
    } else {
      if (downPaymentPercent < 5) fundingFeeFactor = 0.033;
      else if (downPaymentPercent < 10) fundingFeeFactor = 0.015;
      else fundingFeeFactor = 0.0125;
    }
    return round2(baseLoanAmount * fundingFeeFactor);
  }

  return 0;
}

/** Format a program's down payment configuration cleanly for UI display */
export function formatDownPaymentLabel(program: LoanProgramTerms): string {
  if (program.downPaymentMode === 'fixed_amount') {
    return `$${roundWhole(Number(program.downPaymentAmount) || 0).toLocaleString('en-US')} fixed`;
  }
  return fmtPct3(program.downPaymentPercent);
}

/**
 * Effective transaction price for PITIA, Cash to Close, and DTI:
 * uses Offer Price when entered (> 0), otherwise falls back to List Price (purchasePrice).
 */
export function getEffectivePurchasePrice(
  property: Pick<WorkspaceProperty, 'purchasePrice' | 'offerPrice'>
): number {
  const offer = Number(property.offerPrice);
  if (Number.isFinite(offer) && offer > 0) return offer;
  return Math.max(0, Number(property.purchasePrice) || 0);
}

/**
 * Compute monthly PITIA breakdown for a property + loan program.
 * Safe for both Buyer, LO, and Agent (uses zero private borrower financial data).
 */
export function calculatePropertyPitia(
  property: Pick<
    WorkspaceProperty,
    | 'purchasePrice'
    | 'offerPrice'
    | 'hoaDues'
    | 'propertyTaxRate'
    | 'melloRoosMonthly'
    | 'annualInsurance'
    | 'annualFloodInsurance'
    | 'hazardProfile'
  >,
  program: LoanProgramTerms
): PitiaBreakdown {
  const price = getEffectivePurchasePrice(property);
  let downPaymentDollars = 0;
  if (program.downPaymentMode === 'fixed_amount') {
    downPaymentDollars = Math.min(price, Math.max(0, round2(Number(program.downPaymentAmount) || 0)));
  } else {
    const dpPct = Math.min(100, Math.max(0, Number(program.downPaymentPercent) || 0));
    downPaymentDollars = round2(price * (dpPct / 100));
  }
  const baseLoanAmount = Math.max(0, round2(price - downPaymentDollars));

  const financedUpfrontFee = calculateFinancedUpfrontFee(price, baseLoanAmount, program);
  const finalLoanAmount = round2(baseLoanAmount + financedUpfrontFee);
  const ltv = price > 0 ? round3((baseLoanAmount / price) * 100) : 0;

  // Monthly Principal & Interest
  const monthlyRate = (Math.max(0, Number(program.noteRate) || 0) / 100) / 12;
  const numPayments = Math.max(1, Number(program.loanTermMonths) || 360);
  let monthlyPI = 0;
  if (finalLoanAmount > 0) {
    if (monthlyRate === 0) {
      monthlyPI = finalLoanAmount / numPayments;
    } else {
      const pow = Math.pow(1 + monthlyRate, numPayments);
      monthlyPI = (finalLoanAmount * (monthlyRate * pow)) / (pow - 1);
    }
  }

  // Taxes (Base ad valorem + Mello-Roos / CFD / special assessments)
  const taxRatePct = Math.max(0, Number(property.propertyTaxRate) || 1.17);
  const monthlyBaseTaxes = (price * (taxRatePct / 100)) / 12;
  const monthlyMelloRoos = Math.max(0, Number(property.melloRoosMonthly) || 0);
  const monthlyTotalTaxes = monthlyBaseTaxes + monthlyMelloRoos;

  // Homeowners Insurance (annual override, or default 0.35% — auto-bumped for CAL FIRE High / Very High zones)
  const wildfireZone = property.hazardProfile?.wildfireZone;
  let defaultInsRate = 0.0035; // 0.35% standard
  let wildfireInsuranceBumped = false;
  if (wildfireZone === 'Very High') {
    defaultInsRate = 0.0095; // ~2.7x standard (CA FAIR Plan + DIC range)
    wildfireInsuranceBumped = true;
  } else if (wildfireZone === 'High') {
    defaultInsRate = 0.0055; // ~1.6x standard
    wildfireInsuranceBumped = true;
  }

  const hasManualIns = Boolean(property.annualInsurance && property.annualInsurance > 0);
  const annualIns = hasManualIns ? Number(property.annualInsurance) : price * defaultInsRate;
  const monthlyInsurance = annualIns / 12;
  const insuranceRateUsedPct = price > 0 ? round3((annualIns / price) * 100) : round3(defaultInsRate * 100);
  if (hasManualIns) wildfireInsuranceBumped = false;

  // FEMA Flood Insurance (manual override, or auto-added $1,800/yr when FEMA SFHA Zone A/AE/V/VE)
  const hasManualFlood = Boolean(property.annualFloodInsurance && property.annualFloodInsurance > 0);
  const annualFlood = hasManualFlood
    ? Number(property.annualFloodInsurance)
    : property.hazardProfile?.floodInsuranceRequired
    ? Number(property.hazardProfile.estimatedAnnualFloodInsurance) || 1800
    : 0;
  const monthlyFloodInsurance = annualFlood / 12;

  // Mortgage Insurance (MI)
  let monthlyMI = 0;
  let miAnnualFactorPct = 0;

  if (program.loanType === 'FHA' && baseLoanAmount > 0) {
    let fhaBps = 55;
    if (numPayments > 180) {
      if (baseLoanAmount <= FHA_MIP_BASE_THRESHOLD) {
        fhaBps = ltv <= 95 ? 50 : 55;
      } else {
        fhaBps = ltv <= 95 ? 70 : 75;
      }
    } else {
      if (baseLoanAmount <= FHA_MIP_BASE_THRESHOLD) {
        fhaBps = ltv <= 90 ? 15 : 40;
      } else {
        fhaBps = ltv <= 78 ? 15 : ltv <= 90 ? 40 : 65;
      }
    }
    miAnnualFactorPct = fhaBps / 100;
    monthlyMI = (baseLoanAmount * (fhaBps / 10000)) / 12;
  } else if (program.loanType === 'VA') {
    monthlyMI = 0;
    miAnnualFactorPct = 0;
  } else if (ltv > 80 && baseLoanAmount > 0) {
    // Conventional / Non-QM PMI when LTV > 80%
    miAnnualFactorPct =
      program.manualMIFactor !== undefined && program.manualMIFactor >= 0
        ? Number(program.manualMIFactor)
        : ltv > 95
        ? 0.65
        : ltv > 90
        ? 0.50
        : ltv > 85
        ? 0.35
        : 0.25;
    monthlyMI = (baseLoanAmount * (miAnnualFactorPct / 100)) / 12;
  }

  const monthlyHOA = Math.max(0, Number(property.hoaDues) || 0);
  const totalMonthlyPITIA =
    monthlyPI + monthlyTotalTaxes + monthlyInsurance + monthlyFloodInsurance + monthlyMI + monthlyHOA;

  return {
    baseLoanAmount: round2(baseLoanAmount),
    finalLoanAmount: round2(finalLoanAmount),
    financedUpfrontFee: round2(financedUpfrontFee),
    ltv,
    downPaymentDollars: round2(downPaymentDollars),
    monthlyPI: round2(monthlyPI),
    monthlyBaseTaxes: round2(monthlyBaseTaxes),
    monthlyMelloRoos: round2(monthlyMelloRoos),
    monthlyTotalTaxes: round2(monthlyTotalTaxes),
    monthlyInsurance: round2(monthlyInsurance),
    monthlyFloodInsurance: round2(monthlyFloodInsurance),
    wildfireInsuranceBumped,
    insuranceRateUsedPct,
    monthlyMI: round2(monthlyMI),
    miAnnualFactorPct: round3(miAnnualFactorPct),
    monthlyHOA: round2(monthlyHOA),
    totalMonthlyPITIA: round2(totalMonthlyPITIA),
  };
}

/**
 * Compute itemized estimated Cash to Close breakdown for a property + loan program,
 * including closing-date pro-rations for prepaid daily interest, property taxes, and HOA dues.
 * Safe for both Buyer, LO, and Agent.
 */
export function calculateCashToClose(
  property: Pick<
    WorkspaceProperty,
    | 'purchasePrice'
    | 'offerPrice'
    | 'hoaDues'
    | 'isAttachedCondo'
    | 'propertyTaxRate'
    | 'melloRoosMonthly'
    | 'annualInsurance'
    | 'annualFloodInsurance'
    | 'hazardProfile'
    | 'sellerCreditOverride'
  > & { state?: string },
  program: LoanProgramTerms,
  precomputedPitia?: PitiaBreakdown,
  estimatedClosingDate?: string,
  otherDebtsToBePaidOff = 0
): CashToCloseBreakdown {
  const pitia = precomputedPitia || calculatePropertyPitia(property, program);
  const price = getEffectivePurchasePrice(property);
  const downPayment = pitia.downPaymentDollars;

  // 1. Itemized Closing Costs (Lender, Points, Appraisal, Credit, Title, Escrow, Recording, HOA Cert)
  const sched: ClosingCostSchedule = program.closingCostSchedule || createDefaultClosingCostSchedule();
  const closingCostLineItems: CostLineItem[] = [];

  const lenderFees = Math.max(0, Number(sched.lenderFees) || 0);
  closingCostLineItems.push({
    label: 'Lender Fees (Underwriting / Processing)',
    detail: 'Origination, underwriting & processing',
    amount: round2(lenderFees),
  });

  const pointsPct = Math.max(0, Number(sched.originationPointsPct) || 0);
  const discountPoints = round2(pitia.finalLoanAmount * (pointsPct / 100));
  closingCostLineItems.push({
    label: 'Origination / Discount Points',
    detail: pointsPct > 0 ? `${fmtPct3(pointsPct)} of $${roundWhole(pitia.finalLoanAmount).toLocaleString()} loan` : '0.000% (No points)',
    amount: discountPoints,
  });

  const appraisalFee = Math.max(0, Number(sched.appraisalFee) || 0);
  closingCostLineItems.push({
    label: 'Appraisal Fee',
    detail: 'Independent property valuation',
    amount: round2(appraisalFee),
  });

  const creditReportFee = Math.max(0, Number(sched.creditReportFee) || 0);
  closingCostLineItems.push({
    label: 'Credit Report, Flood & Tax Service',
    detail: 'Credit pull, flood zone cert & tax monitoring',
    amount: round2(creditReportFee),
  });

  const titleRatePct = Math.max(0, Number(sched.titleRatePct) || 0);
  const titleFee = pitia.finalLoanAmount > 0 ? round2(Math.max(950, pitia.finalLoanAmount * (titleRatePct / 100))) : 0;
  closingCostLineItems.push({
    label: 'Title Insurance & Title Fees',
    detail: `Lender's title policy & endorsements (~${fmtPct3(titleRatePct)} of loan)`,
    amount: titleFee,
  });

  const escrowRatePct = Math.max(0, Number(sched.escrowRatePct) || 0);
  const escrowBase = Math.max(0, Number(sched.escrowBaseFee) || 0);
  const escrowFee = price > 0 ? round2(price * (escrowRatePct / 100) + escrowBase) : 0;
  closingCostLineItems.push({
    label: 'Escrow / Settlement Fees',
    detail: `Buyer's share (~${fmtPct3(escrowRatePct)} of price + $${roundWhole(escrowBase)} base)`,
    amount: escrowFee,
  });

  const recordingFee = Math.max(0, Number(sched.recordingAndNotaryFee) || 0);
  closingCostLineItems.push({
    label: 'Recording, Notary & Wire Fees',
    detail: 'County deed/mortgage recording & mobile notary',
    amount: round2(recordingFee),
  });

  const hasHoa = (Number(property.hoaDues) || 0) > 0;
  const isAttachedCondo = Boolean(property.isAttachedCondo);
  const hoaCertFee = isAttachedCondo ? Math.max(0, Number(sched.hoaCertFee) || 450) : 0;
  closingCostLineItems.push({
    label: 'HOA Certification / Condo Questionnaire',
    detail: isAttachedCondo
      ? 'Attached condo lender HOA certification & questionnaire'
      : 'N/A (Not an attached condo)',
    amount: round2(hoaCertFee),
  });

  const estimatedClosingCosts = round2(closingCostLineItems.reduce((sum, item) => sum + item.amount, 0));

  // 2. Prepaids, Impounds & Closing-Date Pro-Rations
  const dateParts = parseIsoDateParts(estimatedClosingDate);
  const remainingDaysInMonth = dateParts
    ? Math.max(1, dateParts.daysInMonth - dateParts.day + 1)
    : Math.max(1, Number(program.prepaidInterestDays ?? 15));

  const dailyInterest =
    pitia.finalLoanAmount > 0 ? (pitia.finalLoanAmount * ((Number(program.noteRate) || 0) / 100)) / 365 : 0;
  const prepaidInterest = round2(dailyInterest * remainingDaysInMonth);

  // Impounds are required for FHA & VA; optional for Conventional / Non-QM (defaults to true)
  const impoundsIncluded =
    program.loanType === 'FHA' || program.loanType === 'VA'
      ? true
      : program.includeImpounds !== false;

  // Homeowners Insurance: 12 months first year upfront + reserve cushion (when impounded)
  const totalInsMonths = Math.max(12, Number(program.prepaidMonthsInsurance ?? 14));
  const insReserveMonths = impoundsIncluded ? Math.max(0, totalInsMonths - 12) : 0;
  const firstYearInsurance = round2(pitia.monthlyInsurance * 12);
  const insuranceImpoundReserve = round2(pitia.monthlyInsurance * insReserveMonths);
  const prepaidInsurance = round2(firstYearInsurance + insuranceImpoundReserve);

  // Property Tax Impound Reserve (calendar-aware when impounded; $0 when waived)
  const taxImpoundMonths = impoundsIncluded
    ? dateParts
      ? CA_TAX_IMPOUND_MONTHS_BY_CLOSE_MONTH[dateParts.month] ?? Math.max(0, Number(program.prepaidMonthsTax ?? 4))
      : Math.max(0, Number(program.prepaidMonthsTax ?? 4))
    : 0;
  const prepaidTaxes = round2(pitia.monthlyTotalTaxes * taxImpoundMonths);

  // Pro-rated Property Taxes: closing date through June 30th or Dec 31st, whichever comes first
  let proratedTaxes = 0;
  let proratedTaxDetail = '';
  if (dateParts) {
    const closeUtc = Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day);
    const isFirstHalf = dateParts.month <= 6;
    const periodEndUtc = isFirstHalf
      ? Date.UTC(dateParts.year, 5, 30) // June 30
      : Date.UTC(dateParts.year, 11, 31); // December 31
    const periodEndLabel = isFirstHalf ? `${dateParts.year}-06-30` : `${dateParts.year}-12-31`;
    const taxProrationDays = Math.max(1, Math.round((periodEndUtc - closeUtc) / 86400000) + 1);
    const dailyTax = (pitia.monthlyTotalTaxes * 12) / 365;
    proratedTaxes = round2(dailyTax * taxProrationDays);
    proratedTaxDetail = `${taxProrationDays} days × $${dailyTax.toFixed(2)}/day (${estimatedClosingDate} through ${periodEndLabel})`;
  }

  // Pro-rated HOA Dues (remaining days of closing month; plus next month if closing on/after the 15th)
  let proratedHoa = 0;
  let hoaDetail = 'N/A (No HOA)';
  if (hasHoa && dateParts) {
    const partialHoa = (pitia.monthlyHOA / dateParts.daysInMonth) * remainingDaysInMonth;
    const includeNextMonth = dateParts.day >= 15;
    proratedHoa = round2(partialHoa + (includeNextMonth ? pitia.monthlyHOA : 0));
    hoaDetail = includeNextMonth
      ? `${remainingDaysInMonth} days remaining + next month's HOA (closing on/after 15th)`
      : `${remainingDaysInMonth} days remaining in closing month`;
  } else if (hasHoa) {
    proratedHoa = round2(pitia.monthlyHOA * 0.5);
    hoaDetail = 'Est. half-month pro-ration (set closing date for exact days)';
  }

  const prepaidLineItems: CostLineItem[] = [
    {
      label: 'Prepaid Daily Mortgage Interest',
      detail: `${remainingDaysInMonth} days × $${dailyInterest.toFixed(2)}/day${dateParts ? ` (close ${estimatedClosingDate} through month-end)` : ''}`,
      amount: prepaidInterest,
    },
    {
      label: 'First-Year Homeowners Insurance',
      detail: '12 months paid at closing',
      amount: firstYearInsurance,
    },
    {
      label: 'Homeowners Insurance Impound Reserve',
      detail: impoundsIncluded
        ? `${insReserveMonths} mo cushion × $${roundWhole(pitia.monthlyInsurance).toLocaleString()}/mo`
        : 'Impounds waived (paid directly by borrower)',
      amount: insuranceImpoundReserve,
    },
    {
      label: 'Property Tax Impound Reserve',
      detail: impoundsIncluded
        ? `${taxImpoundMonths} mos × $${roundWhole(pitia.monthlyTotalTaxes).toLocaleString()}/mo${dateParts ? ` (based on closing month)` : ''}`
        : 'Impounds waived (paid directly by borrower)',
      amount: prepaidTaxes,
    },
  ];

  if (pitia.monthlyFloodInsurance > 0) {
    const firstYearFlood = round2(pitia.monthlyFloodInsurance * 12);
    const floodImpound = impoundsIncluded ? round2(pitia.monthlyFloodInsurance * insReserveMonths) : 0;
    const floodZoneLabel = property.hazardProfile?.floodZone ? `FEMA Zone ${property.hazardProfile.floodZone}` : 'Flood Zone';
    prepaidLineItems.push({
      label: 'First-Year Flood Insurance',
      detail: `12 months paid at closing (${floodZoneLabel})`,
      amount: firstYearFlood,
    });
    if (floodImpound > 0) {
      prepaidLineItems.push({
        label: 'Flood Insurance Impound Reserve',
        detail: `${insReserveMonths} mo cushion × $${roundWhole(pitia.monthlyFloodInsurance).toLocaleString()}/mo`,
        amount: floodImpound,
      });
    }
  }

  if (proratedTaxes > 0) {
    prepaidLineItems.push({
      label: 'Pro-Rated Property Taxes',
      detail: proratedTaxDetail || 'Closing date through next semi-annual tax cutoff (Jun 30 / Dec 31)',
      amount: proratedTaxes,
    });
  }

  if (hasHoa) {
    prepaidLineItems.push({
      label: 'Pro-Rated HOA Dues',
      detail: hoaDetail,
      amount: proratedHoa,
    });
  }

  const totalPrepaidsAndImpounds = round2(prepaidLineItems.reduce((sum, item) => sum + item.amount, 0));

  const sellerCredit = Math.max(
    0,
    property.sellerCreditOverride !== undefined
      ? Number(property.sellerCreditOverride) || 0
      : Number(program.sellerCredit) || 0
  );

  const debtsPayoff = Math.max(0, round2(Number(otherDebtsToBePaidOff) || 0));

  const totalCashToClose = Math.max(
    0,
    round2(downPayment + estimatedClosingCosts + totalPrepaidsAndImpounds + debtsPayoff - sellerCredit)
  );

  return {
    closingDateUsed: estimatedClosingDate,
    downPayment: round2(downPayment),
    estimatedClosingCosts,
    closingCostLineItems,
    prepaidTaxes,
    proratedTaxes,
    prepaidInsurance,
    prepaidInterest,
    prepaidInterestDaysUsed: remainingDaysInMonth,
    proratedHoa,
    totalPrepaidsAndImpounds,
    prepaidLineItems,
    otherDebtsToBePaidOff: debtsPayoff,
    sellerCredit: round2(sellerCredit),
    totalCashToClose,
  };
}

/**
 * Full 3-Way Primary-Residence Qualification Check (LO + Buyer ONLY):
 * 1. Back-End DTI vs LO thresholds (e.g., 43% warn / 45% target / 50% hard max)
 * 2. Cash to Close (including "Other debts to be paid off") vs Cash Available for Down Pmt
 * 3. Post-Closing Reserves: (Unused Closing Cash + Reserve-Eligible Remaining Assets @ 70% retirement)
 *    vs LO-Defined Required Reserves
 */
export function evaluatePropertyQualification(
  programKey: 'A' | 'B',
  property: WorkspaceProperty,
  program: LoanProgramTerms,
  guardrails: ProgramGuardrails,
  financials: BuyerFinancials,
  estimatedClosingDate?: string
): QualificationResult {
  const pitia = calculatePropertyPitia(property, program);
  const {
    qualifyingMonthlyIncome,
    activeMonthlyDebt,
    availableFunds,
    reserveEligibleRemainingAssets,
    debtsToBePaidOffAtClosing,
  } = getEffectiveFinancialTotals(financials);

  const cashToClose = calculateCashToClose(
    property,
    program,
    pitia,
    estimatedClosingDate,
    debtsToBePaidOffAtClosing
  );

  const frontEndDti =
    qualifyingMonthlyIncome > 0 ? round3((pitia.totalMonthlyPITIA / qualifyingMonthlyIncome) * 100) : 999;
  const backEndDti =
    qualifyingMonthlyIncome > 0
      ? round3(((pitia.totalMonthlyPITIA + activeMonthlyDebt) / qualifyingMonthlyIncome) * 100)
      : 999;

  const warnDti = Number(guardrails.warnDti) || 43;
  const targetMaxDti = Number(guardrails.targetMaxDti) || 45;
  const hardMaxDti = Number(guardrails.hardMaxDti) || 50;

  let dtiStatus: 'green' | 'yellow' | 'orange' | 'red' = 'green';
  let dtiMessage = `DTI ${fmtPct3(backEndDti)} (within ${fmtPct3(warnDti)} standard guideline)`;

  if (qualifyingMonthlyIncome <= 0) {
    dtiStatus = 'red';
    dtiMessage = 'Qualifying income not set yet';
  } else if (backEndDti > hardMaxDti) {
    const maxAllowedTotalDebt = qualifyingMonthlyIncome * (hardMaxDti / 100);
    const monthlyOver = roundWhole(pitia.totalMonthlyPITIA + activeMonthlyDebt - maxAllowedTotalDebt);
    dtiStatus = 'red';
    dtiMessage = `DTI ${fmtPct3(backEndDti)} exceeds ${fmtPct3(hardMaxDti)} max (~$${monthlyOver.toLocaleString()}/mo over)`;
  } else if (backEndDti > targetMaxDti) {
    dtiStatus = 'orange';
    dtiMessage = `DTI ${fmtPct3(backEndDti)} (stretch tier ${fmtPct3(targetMaxDti)}–${fmtPct3(hardMaxDti)} — LO review needed)`;
  } else if (backEndDti > warnDti) {
    dtiStatus = 'yellow';
    dtiMessage = `DTI ${fmtPct3(backEndDti)} (between ${fmtPct3(warnDti)}–${fmtPct3(targetMaxDti)} target)`;
  }

  // Cash to Close check (against Amt Avail for Down Pmt / Cash)
  const cashSurplusOrShortfall = round2(availableFunds - cashToClose.totalCashToClose);
  const passesCashToClose = cashSurplusOrShortfall >= 0;

  // Post-closing Reserves check:
  // Unused closing cash + remaining non-down-payment balances (70% on 401k/IRA/ROTH)
  const requiredReservesDollars =
    guardrails.reservesMode === 'fixed_amount'
      ? Math.max(0, Number(guardrails.requiredReservesFixed) || 0)
      : round2(pitia.totalMonthlyPITIA * Math.max(0, Number(guardrails.requiredReservesMonths) || 0));

  const remainingFundsAfterClosing = round2(
    Math.max(0, availableFunds - cashToClose.totalCashToClose) +
      Math.max(0, Number(reserveEligibleRemainingAssets) || 0)
  );
  const reservesSurplusOrShortfall = round2(remainingFundsAfterClosing - requiredReservesDollars);
  const passesReserves = reservesSurplusOrShortfall >= 0;

  const summaryReasons: string[] = [];
  if (dtiStatus === 'red') summaryReasons.push(dtiMessage);
  else if (dtiStatus === 'orange' || dtiStatus === 'yellow') summaryReasons.push(dtiMessage);

  if (!passesCashToClose) {
    summaryReasons.push(
      `Short $${roundWhole(Math.abs(cashSurplusOrShortfall)).toLocaleString()} for estimated cash to close`
    );
  }
  if (passesCashToClose && !passesReserves) {
    summaryReasons.push(
      `Short $${roundWhole(Math.abs(reservesSurplusOrShortfall)).toLocaleString()} for required post-closing reserves ($${roundWhole(requiredReservesDollars).toLocaleString()} needed)`
    );
  }

  let overallLevel: SafeFitLevel = 'fits';
  if (dtiStatus === 'red' || !passesCashToClose || !passesReserves) {
    overallLevel = 'exceeds';
  } else if (dtiStatus === 'orange' || dtiStatus === 'yellow') {
    overallLevel = 'review';
  }

  if (summaryReasons.length === 0) {
    summaryReasons.push('Within estimated DTI, cash-to-close, and reserve guidelines');
  }

  return {
    programKey,
    pitia,
    cashToClose,
    frontEndDti,
    backEndDti,
    dtiStatus,
    dtiMessage,
    cashSurplusOrShortfall,
    passesCashToClose,
    requiredReservesDollars,
    remainingFundsAfterClosing,
    reservesSurplusOrShortfall,
    passesReserves,
    overallLevel,
    summaryReasons,
  };
}

/**
 * Aggregate multi-location daily commute results into Monthly & Annual Commute totals.
 */
export function buildPropertyCommuteSummary(
  entries: Array<{
    destination: CommuteDestination;
    morningMinutes: number;
    eveningMinutes: number;
    distanceMiles: number;
    source: 'google_routes' | 'manual';
  }>
): PropertyCommuteSummary {
  const byDestination: Record<string, DestinationCommuteResult> = {};
  let totalDailyRoundTripMinutes = 0;
  let totalMonthlyHours = 0;
  let totalMonthlyMiles = 0;
  const now = new Date().toISOString();

  for (const item of entries) {
    const workdays = Math.max(0, Math.min(7, Number(item.destination.workdaysPerWeek) || 5));
    const am = Math.max(0, Number(item.morningMinutes) || 0);
    const pm = Math.max(0, Number(item.eveningMinutes) || 0);
    const dist = Math.max(0, Number(item.distanceMiles) || 0);
    const dailyRoundTripMinutes = round2(am + pm);
    const monthlyHours = round2((dailyRoundTripMinutes * workdays * WEEKS_PER_MONTH) / 60);
    const monthlyMiles = round2(dist * 2 * workdays * WEEKS_PER_MONTH);

    byDestination[item.destination.id] = {
      destinationId: item.destination.id,
      label: item.destination.label,
      morningMinutes: round2(am),
      eveningMinutes: round2(pm),
      distanceMiles: round2(dist),
      workdaysPerWeek: workdays,
      dailyRoundTripMinutes,
      monthlyHours,
      monthlyMiles,
      source: item.source,
      updatedAt: now,
    };

    totalDailyRoundTripMinutes += dailyRoundTripMinutes;
    totalMonthlyHours += monthlyHours;
    totalMonthlyMiles += monthlyMiles;
  }

  return {
    byDestination,
    totalDailyRoundTripMinutes: round2(totalDailyRoundTripMinutes),
    totalMonthlyHours: round2(totalMonthlyHours),
    totalAnnualHours: round2(totalMonthlyHours * 12),
    totalMonthlyMiles: round2(totalMonthlyMiles),
    computedAt: now,
  };
}

/** Sensible default templates for LO creating a new buyer workspace */
export function createDefaultProgramA(): LoanProgramTerms {
  const today = new Date().toISOString().slice(0, 10);
  return {
    label: 'Conventional 20% Down',
    loanType: 'Conventional',
    loanTermMonths: 360,
    noteRate: 6.375,
    noteRateUpdatedAt: today,
    downPaymentMode: 'percent',
    downPaymentPercent: 20,
    downPaymentAmount: 200000,
    closingCostPercent: 0.75,
    fixedClosingCosts: 2500,
    closingCostSchedule: createDefaultClosingCostSchedule(),
    prepaidMonthsTax: 4,
    prepaidMonthsInsurance: 14,
    prepaidInterestDays: 15,
    includeImpounds: true,
    sellerCredit: 0,
    manualMIFactor: 0,
  };
}

export function createDefaultProgramB(): LoanProgramTerms {
  const today = new Date().toISOString().slice(0, 10);
  return {
    label: 'Conventional 10% Down',
    loanType: 'Conventional',
    loanTermMonths: 360,
    noteRate: 6.375,
    noteRateUpdatedAt: today,
    downPaymentMode: 'percent',
    downPaymentPercent: 10,
    downPaymentAmount: 100000,
    closingCostPercent: 0.75,
    fixedClosingCosts: 2500,
    closingCostSchedule: createDefaultClosingCostSchedule(),
    prepaidMonthsTax: 4,
    prepaidMonthsInsurance: 14,
    prepaidInterestDays: 15,
    includeImpounds: true,
    sellerCredit: 0,
    manualMIFactor: 0.35,
  };
}

export function createDefaultGuardrailsA(): ProgramGuardrails {
  return {
    warnDti: 43,
    targetMaxDti: 45,
    hardMaxDti: 50,
    reservesMode: 'months_pitia',
    requiredReservesMonths: 2,
    requiredReservesFixed: 0,
  };
}

export function createDefaultGuardrailsB(): ProgramGuardrails {
  return {
    warnDti: 43,
    targetMaxDti: 45,
    hardMaxDti: 50,
    reservesMode: 'months_pitia',
    requiredReservesMonths: 2,
    requiredReservesFixed: 0,
  };
}

export const DEFAULT_PREAPPROVAL_CONDITIONS = [
  'Fully executed purchase, and counter offers, if any',
  'Satisfactory appraisal report to support sales price',
  'Escrow instructions and final vesting',
  'Preliminary title report',
  'Estimated Settlement statement reflecting all closing costs',
  'Lock-in interest rate and finalize loan amount',
];
