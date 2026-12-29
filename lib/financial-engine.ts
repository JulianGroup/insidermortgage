export interface UnitInput {
  id: string;              // "unit-1", "unit-2", etc.
  label: string;           // "Unit 1", "Unit 2", "Rear Cottage"
  subAddress?: string;     // optional "Apt A"
  monthlyRent: number;     // e.g. 2600
}

export interface UnderwriteInputs {
  propertyAddress: string;
  listingUrl?: string;
  propertyNotes?: string;
  unitCount: 1 | 2 | 3 | 4;
  units: UnitInput[];
  purchasePrice: number;
  downPaymentPct: number;    // default 0.25
  interestRate: number;      // default 0.075
  loanTermYears: number;     // default 30 (30, 20, or 15 for fixed; always 30 for ARM)
  loanType?: 'fixed' | 'arm'; // default 'fixed'
  armFixedYears?: 3 | 5 | 7 | 10; // only used when loanType === 'arm'
  interestOnly?: boolean;    // default false (eligible on 30-Yr Fixed [10-yr I/O] & ARMs [matches fixed period])
  armPostFixedRate?: number; // assumed post-fixed annual rate for 3/5/7-yr ARMs (default interestRate + 0.01)
  closingCosts?: number;     // default 0 (buyer closing costs: cash out, no property value lift)
  makeReadyCost: number;     // default 10000 (rehab/make-ready: adds 1:1 to starting property value)
  makeReadyMonths?: number;  // 0 to 24 months until property is ready for rent
  vacancyRate: number;       // default 0.03
  propMgmtRate: number;      // default 0.05
  propertyTaxRate: number;   // default 0.0125
  insuranceRate: number;     // default 0.0035
  monthlyHoa: number;        // default 0
  monthlyMaintenance?: number; // default 200 ($/mo budget for repairs/turnover)
  propertyTaxGrowthRate?: number; // default 0.02 (2% annual tax escalation)
  insuranceGrowthRate?: number;   // default 0.05 (5% annual insurance escalation)
  annualRentGrowth: number;  // default 0.03
  annualAppreciation: number;// default 0.04
  sellingCostPct: number;    // default 0.05

  // What-If: Future Refinance
  refiEnabled?: boolean;
  refiYear?: number;         // e.g. Year 3
  refiNewRate?: number;      // e.g. 0.065
  refiReset30?: boolean;     // true = 30-yr reset, false = remaining term
  refiClosingCost?: number;  // upfront refinance closing costs ($)
  refiCashOut?: number;      // optional cash-out equity pulled at refi ($)

  // What-If: ADU Project
  aduEnabled?: boolean;
  aduCount?: 1 | 2;          // 1 or 2 detached ADUs (multi-family CA ADU law)
  aduCost?: number;          // e.g. 200000 (per ADU or total when aduCount=1)
  aduRentMonthly?: number;   // e.g. 2200 (per ADU or total when aduCount=1)
  aduStartMonth?: number;    // 0 (right away) to 60 (end of Year 5)
  aduConstructionMonths?: number; // 0 to 24 months (up to 2 years)
  aduMainRentDiscountPct?: number; // 0.25 (discount) or 1.0 (vacant)
}

export interface YearProForma {
  year: number;
  monthlyGrossRent: number;
  effectiveGrossIncome: number;
  operatingExpenses: number;
  noi: number;
  annualDebtService: number;
  netCashFlow: number;
  propertyValue: number;
  remainingBalance: number;
}

export interface HorizonReturns {
  propertyValue: number;
  sellingCosts: number;
  remainingBalance: number;
  netSaleProceeds: number;
  cumulativeCashFlow: number;
  totalProfit: number;
  totalRoiPct: number;
  irrPct: number;
}

export interface UnderwriteSummary {
  totalMonthlyRent: number;
  initialCashInvested: number;
  loanAmount: number;
  monthlyPmt: number;
  postRefiMonthlyPmt?: number;
  postRecastMonthlyPmt?: number;
  recastYear?: number;
  recastBalance?: number;
  totalInterest10Yr: number;
  year1Noi: number;
  year1CashFlow: number;
  fiveYear: HorizonReturns;
  tenYear: HorizonReturns;
  schedule: YearProForma[];
}

export function computeMortgagePmt(principal: number, annualRate: number, termYears: number): number {
  if (principal <= 0 || termYears <= 0) return 0;
  if (annualRate === 0) return principal / (termYears * 12);
  const r = annualRate / 12;
  const n = termYears * 12;
  return principal * (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
}

export function getLoanProgramLabel(
  inputs: Pick<UnderwriteInputs, 'loanType' | 'loanTermYears' | 'armFixedYears' | 'interestOnly'>,
  options?: { includeArmTerm?: boolean }
): string {
  const isArm = inputs.loanType === 'arm';
  const term = isArm ? 30 : (inputs.loanTermYears || 30);
  const ioAllowed = isArm || term >= 30;
  const isIo = Boolean(inputs.interestOnly && ioAllowed);
  const base = isArm
    ? `${inputs.armFixedYears || 7}/6 ARM${options?.includeArmTerm ? ' (30-Yr)' : ''}`
    : `${term}-Yr Fixed`;
  return isIo ? `${base} · I/O` : base;
}

export function calculateIRR(cashFlows: number[], guess = 0.07): number {
  const maxIterations = 1000;
  const tolerance = 1e-7;
  let rate = guess;

  for (let i = 0; i < maxIterations; i++) {
    let npv = 0;
    let dNpv = 0;
    for (let t = 0; t < cashFlows.length; t++) {
      const denom = Math.pow(1 + rate, t);
      npv += cashFlows[t] / denom;
      dNpv -= (t * cashFlows[t]) / Math.pow(1 + rate, t + 1);
    }
    const newRate = rate - npv / dNpv;
    if (Math.abs(newRate - rate) < tolerance) return newRate * 100;
    rate = newRate;
  }
  return rate * 100;
}

export function runUnderwriteModel(inputs: UnderwriteInputs): UnderwriteSummary {
  const totalBaseMonthlyRent = inputs.units.reduce(
    (sum, unit) => sum + (Number(unit.monthlyRent) || 0),
    0
  );

  const aduMultiplier = inputs.unitCount > 1 && inputs.aduCount === 2 ? 2 : 1;
  const effectiveAduCost = inputs.aduEnabled ? (inputs.aduCost || 0) * aduMultiplier : 0;
  const effectiveAduMonthlyRent = inputs.aduEnabled ? (inputs.aduRentMonthly || 0) * aduMultiplier : 0;
  const aduStartMonth = inputs.aduEnabled
    ? Math.max(0, Math.min(60, inputs.aduStartMonth ?? 0))
    : 0;
  const aduConstrMonths = inputs.aduEnabled
    ? Math.max(0, Math.min(24, inputs.aduConstructionMonths ?? 6))
    : 0;
  const aduStartYear = Math.floor(aduStartMonth / 12) + 1; // 1..6 (6 = end of Year 5)
  const aduCompleteMonth = aduStartMonth + aduConstrMonths;

  const downPayment = inputs.purchasePrice * inputs.downPaymentPct;
  const initialLoan = inputs.purchasePrice - downPayment;
  const closingCosts = Math.max(0, inputs.closingCosts || 0);
  const makeReadyCost = Math.max(0, inputs.makeReadyCost || 0);
  let totalCashInvested = downPayment + closingCosts + makeReadyCost;

  if (inputs.aduEnabled && effectiveAduCost && aduStartYear === 1) {
    totalCashInvested += effectiveAduCost;
  }

  const isArm = inputs.loanType === 'arm';
  const effectiveTermYears = isArm ? 30 : (inputs.loanTermYears || 30);
  const armFixedYears = isArm ? (inputs.armFixedYears || 7) : effectiveTermYears;
  const ioAllowed = isArm || effectiveTermYears >= 30;
  const isInterestOnly = Boolean(inputs.interestOnly && ioAllowed);
  const ioYears = isInterestOnly ? (isArm ? armFixedYears : 10) : 0;
  const armPostFixedRate = isArm
    ? (inputs.armPostFixedRate !== undefined ? inputs.armPostFixedRate : inputs.interestRate + 0.01)
    : inputs.interestRate;

  let currentLoanBalance = initialLoan;
  const initialMonthlyPmt = isInterestOnly
    ? initialLoan * (inputs.interestRate / 12)
    : computeMortgagePmt(initialLoan, inputs.interestRate, effectiveTermYears);
  let currentPmt = initialMonthlyPmt;
  let currentMonthlyRate = inputs.interestRate / 12;
  let hasRefinanced = false;
  let postRecastMonthlyPmt: number | undefined;
  let recastYear: number | undefined;
  let recastBalance: number | undefined;

  const baseAssetValue =
    inputs.purchasePrice +
    makeReadyCost +
    (inputs.aduEnabled && aduStartYear === 1 ? effectiveAduCost : 0);
  let currentAssetVal = baseAssetValue;
  let currentMonthlyBaseRent = totalBaseMonthlyRent;

  const taxGrowth = inputs.propertyTaxGrowthRate ?? 0.02;
  const insuranceGrowth = inputs.insuranceGrowthRate ?? 0.05;
  const baseTaxes = inputs.purchasePrice * inputs.propertyTaxRate;
  const baseInsurance = inputs.purchasePrice * inputs.insuranceRate;
  const aduBaseTaxes = effectiveAduCost * inputs.propertyTaxRate;
  const aduBaseInsurance = effectiveAduCost * inputs.insuranceRate;
  const baseMaintenance = (inputs.monthlyMaintenance ?? 0) * 12;

  const schedule: YearProForma[] = [];
  const cashFlowStream: number[] = [-totalCashInvested];
  const rentDelayMonths = Math.max(0, Math.min(24, inputs.makeReadyMonths ?? 0));
  const refiEffectiveYear = (inputs.refiYear || 3) + 1;
  const refiClosingCost =
    inputs.refiEnabled && inputs.refiNewRate ? Math.max(0, inputs.refiClosingCost ?? 0) : 0;
  const refiCashOut =
    inputs.refiEnabled && inputs.refiNewRate ? Math.max(0, inputs.refiCashOut ?? 0) : 0;
  let postRefiMonthlyPmt: number | undefined;
  let totalInterest10Yr = 0;

  for (let yr = 1; yr <= 10; yr++) {
    currentAssetVal = currentAssetVal * (1 + inputs.annualAppreciation);
    if (inputs.aduEnabled && effectiveAduCost && aduStartYear > 1 && yr === aduStartYear) {
      currentAssetVal += effectiveAduCost;
    }

    // Refinance evaluation at refiYear
    let yrRefiClosingCost = 0;
    let yrRefiCashOut = 0;
    if (inputs.refiEnabled && yr === refiEffectiveYear && inputs.refiNewRate) {
      const termMonths = inputs.refiReset30
        ? 360
        : Math.max(12, effectiveTermYears * 12 - ((inputs.refiYear || 3) * 12));
      currentLoanBalance += refiCashOut;
      currentMonthlyRate = inputs.refiNewRate / 12;
      currentPmt =
        currentLoanBalance > 0
          ? currentMonthlyRate > 0
            ? currentLoanBalance *
              ((currentMonthlyRate * Math.pow(1 + currentMonthlyRate, termMonths)) /
                (Math.pow(1 + currentMonthlyRate, termMonths) - 1))
            : currentLoanBalance / termMonths
          : 0;
      postRefiMonthlyPmt = currentPmt;
      yrRefiClosingCost = refiClosingCost;
      yrRefiCashOut = refiCashOut;
      hasRefinanced = true;
    } else if (!hasRefinanced && isArm && armFixedYears < 10 && yr === armFixedYears + 1) {
      // ARM post-fixed period reset (also ends ARM I/O period if enabled)
      const remainingYears = Math.max(1, 30 - armFixedYears);
      recastYear = yr;
      recastBalance = currentLoanBalance;
      currentMonthlyRate = armPostFixedRate / 12;
      currentPmt = computeMortgagePmt(currentLoanBalance, armPostFixedRate, remainingYears);
      postRecastMonthlyPmt = currentPmt;
    }

    if (yr > 1) {
      currentMonthlyBaseRent = currentMonthlyBaseRent * (1 + inputs.annualRentGrowth);
    }

    const yearStartMonth = (yr - 1) * 12;
    const yearEndMonth = yr * 12;
    const baseReadyStart = Math.max(yearStartMonth, rentDelayMonths);
    const baseActiveMonths = Math.max(0, yearEndMonth - baseReadyStart);

    let annualGrossRent = 0;
    if (inputs.aduEnabled) {
      const overlapStart = Math.max(baseReadyStart, aduStartMonth);
      const overlapEnd = Math.min(yearEndMonth, aduCompleteMonth);
      const constrMonthsInYear = Math.max(0, overlapEnd - overlapStart);
      const aduActiveMonthsInYear = Math.max(
        0,
        yearEndMonth - Math.max(yearStartMonth, aduCompleteMonth)
      );
      const discount = inputs.aduMainRentDiscountPct ?? 0.25;
      const baseRentYr =
        currentMonthlyBaseRent * (1 - discount) * constrMonthsInYear +
        currentMonthlyBaseRent * (baseActiveMonths - constrMonthsInYear);
      const aduCompoundedRent =
        effectiveAduMonthlyRent * Math.pow(1 + inputs.annualRentGrowth, yr - 1);
      const aduRentYr = aduCompoundedRent * aduActiveMonthsInYear;
      annualGrossRent = baseRentYr + aduRentYr;
    } else {
      annualGrossRent = currentMonthlyBaseRent * baseActiveMonths;
    }

    const egi = annualGrossRent * (1 - inputs.vacancyRate);
    const includeAduTaxIns = inputs.aduEnabled && effectiveAduCost > 0 && yr >= aduStartYear;
    const taxes =
      baseTaxes * Math.pow(1 + taxGrowth, yr - 1) +
      (includeAduTaxIns ? aduBaseTaxes * Math.pow(1 + taxGrowth, yr - aduStartYear) : 0);
    const insurance =
      baseInsurance * Math.pow(1 + insuranceGrowth, yr - 1) +
      (includeAduTaxIns ? aduBaseInsurance * Math.pow(1 + insuranceGrowth, yr - aduStartYear) : 0);
    const maintenance = baseMaintenance * Math.pow(1 + inputs.annualRentGrowth, yr - 1);
    const mgmt = egi * inputs.propMgmtRate;
    const hoa = inputs.monthlyHoa * 12;
    const opex = taxes + insurance + mgmt + hoa + maintenance;
    const noi = egi - opex;

    const inIoThisYear = isInterestOnly && !hasRefinanced && yr <= ioYears;
    for (let m = 0; m < 12; m++) {
      const intPmt = currentLoanBalance * currentMonthlyRate;
      totalInterest10Yr += intPmt;
      if (!inIoThisYear) {
        const prPmt = Math.min(currentLoanBalance, Math.max(0, currentPmt - intPmt));
        currentLoanBalance -= prPmt;
      }
    }

    const annualDebtService = currentPmt * 12;
    const netCashFlow = noi - annualDebtService;

    schedule.push({
      year: yr,
      monthlyGrossRent: annualGrossRent / 12,
      effectiveGrossIncome: egi,
      operatingExpenses: opex,
      noi,
      annualDebtService,
      netCashFlow,
      propertyValue: currentAssetVal,
      remainingBalance: currentLoanBalance,
    });

    const deferredAduOutlay =
      inputs.aduEnabled && effectiveAduCost && aduStartYear > 1 && yr === aduStartYear
        ? effectiveAduCost
        : 0;
    cashFlowStream.push(netCashFlow - deferredAduOutlay - yrRefiClosingCost + yrRefiCashOut);
  }

  const deferredAduOutlay5 =
    inputs.aduEnabled && effectiveAduCost && aduStartYear > 1 && aduStartYear <= 5
      ? effectiveAduCost
      : 0;
  const deferredAduOutlay10 =
    inputs.aduEnabled && effectiveAduCost && aduStartYear > 1 && aduStartYear <= 10
      ? effectiveAduCost
      : 0;
  const refiCost5 = refiEffectiveYear <= 5 ? refiClosingCost : 0;
  const refiCost10 = refiEffectiveYear <= 10 ? refiClosingCost : 0;
  const refiCashOut5 = refiEffectiveYear <= 5 ? refiCashOut : 0;
  const refiCashOut10 = refiEffectiveYear <= 10 ? refiCashOut : 0;
  const totalInvested5 = totalCashInvested + deferredAduOutlay5;
  const totalInvested10 = totalCashInvested + deferredAduOutlay10;

  // 5-Year Horizon
  const val5 = schedule[4].propertyValue;
  const sellCost5 = val5 * inputs.sellingCostPct;
  const netProc5 = val5 - sellCost5 - schedule[4].remainingBalance;
  const cumCf5 = schedule.slice(0, 5).reduce((acc, row) => acc + row.netCashFlow, 0);
  const profit5 = netProc5 + cumCf5 - totalInvested5 - refiCost5 + refiCashOut5;
  const irrFlows5 = [...cashFlowStream.slice(0, 5), cashFlowStream[5] + netProc5];
  const irr5 = calculateIRR(irrFlows5);

  // 10-Year Horizon
  const val10 = schedule[9].propertyValue;
  const sellCost10 = val10 * inputs.sellingCostPct;
  const netProc10 = val10 - sellCost10 - schedule[9].remainingBalance;
  const cumCf10 = schedule.reduce((acc, row) => acc + row.netCashFlow, 0);
  const profit10 = netProc10 + cumCf10 - totalInvested10 - refiCost10 + refiCashOut10;
  const irrFlows10 = [...cashFlowStream.slice(0, 10), cashFlowStream[10] + netProc10];
  const irr10 = calculateIRR(irrFlows10);

  // For 30-Yr Fixed I/O or 10/6 ARM I/O, compute the Year 11 recast preview for display
  if (!hasRefinanced && isInterestOnly && ioYears >= 10 && postRecastMonthlyPmt === undefined) {
    const remainingYears = Math.max(1, effectiveTermYears - ioYears);
    const rateForPostIo = isArm ? armPostFixedRate : inputs.interestRate;
    recastYear = ioYears + 1;
    recastBalance = currentLoanBalance;
    postRecastMonthlyPmt = computeMortgagePmt(currentLoanBalance, rateForPostIo, remainingYears);
  }

  return {
    totalMonthlyRent: totalBaseMonthlyRent,
    initialCashInvested: totalCashInvested,
    loanAmount: initialLoan,
    monthlyPmt: initialMonthlyPmt,
    postRefiMonthlyPmt,
    postRecastMonthlyPmt,
    recastYear,
    recastBalance,
    totalInterest10Yr,
    year1Noi: schedule[0].noi,
    year1CashFlow: schedule[0].netCashFlow,
    fiveYear: {
      propertyValue: val5,
      sellingCosts: sellCost5,
      remainingBalance: schedule[4].remainingBalance,
      netSaleProceeds: netProc5,
      cumulativeCashFlow: cumCf5,
      totalProfit: profit5,
      totalRoiPct: (profit5 / totalInvested5) * 100,
      irrPct: irr5,
    },
    tenYear: {
      propertyValue: val10,
      sellingCosts: sellCost10,
      remainingBalance: schedule[9].remainingBalance,
      netSaleProceeds: netProc10,
      cumulativeCashFlow: cumCf10,
      totalProfit: profit10,
      totalRoiPct: (profit10 / totalInvested10) * 100,
      irrPct: irr10,
    },
    schedule,
  };
}
