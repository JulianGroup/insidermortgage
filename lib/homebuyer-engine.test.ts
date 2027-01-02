import { describe, it, expect } from 'vitest';
import {
  aggregateBorrowerFinancials,
  buildPropertyCommuteSummary,
  calculateCashToClose,
  calculatePropertyPitia,
  createDefaultGuardrailsA,
  createDefaultProgramA,
  evaluatePropertyQualification,
  suggestPropertyTaxRate,
} from './homebuyer-engine';
import type { BuyerFinancials, LoanProgramTerms, ProgramGuardrails, WorkspaceProperty } from './homebuyer-types';

const sampleProperty: WorkspaceProperty = {
  id: 'prop-1',
  address: '1234 Carmel Valley Rd',
  city: 'San Diego',
  state: 'CA',
  zip: '92130',
  purchasePrice: 1000000,
  hoaDues: 250,
  propertyTaxRate: 1.17,
  melloRoosMonthly: 200,
  annualInsurance: 2400,
  addedByRole: 'buyer',
  addedByName: 'Jane Smith',
  addedByEmail: 'jane@example.com',
  verifiedByLo: false,
  selectedForCompare: true,
  notes: [],
  createdAt: '2026-12-30T00:00:00Z',
  updatedAt: '2026-12-30T00:00:00Z',
};

const baseFinancials: BuyerFinancials = {
  workspaceId: 'ws-1',
  borrowers: [],
  totals: {
    qualifyingMonthlyIncome: 18000,
    activeMonthlyDebt: 750,
    availableFunds: 250000,
  },
  programAGuardrails: createDefaultGuardrailsA(),
  programBGuardrails: createDefaultGuardrailsA(),
  preApprovalDefaults: {
    includeOrangeFlag: false,
    contingencyDays: 15,
    closingDays: 25,
    includeAssetsSentence: false,
    verifiedAssetsAmount: 250000,
    customConditions: [],
  },
  bankStatements: [],
  updatedAt: '2026-12-30T00:00:00Z',
};

describe('Homebuyer Engine', () => {
  it('looks up San Diego CA ZIP property tax rate accurately', () => {
    const res = suggestPropertyTaxRate('92130', 'CA');
    expect(res.rate).toBeCloseTo(1.18, 2);
    expect(res.sourceLabel).toContain('San Diego');
  });

  it('calculates Conventional 20% down PITIA with Mello-Roos and HOA (no PMI)', () => {
    const program = createDefaultProgramA(); // 20% down, 6.375%, 30yr
    const pitia = calculatePropertyPitia(sampleProperty, program);

    expect(pitia.baseLoanAmount).toBe(800000);
    expect(pitia.finalLoanAmount).toBe(800000);
    expect(pitia.ltv).toBe(80);
    expect(pitia.monthlyMI).toBe(0);
    expect(pitia.monthlyPI).toBeCloseTo(4990.96, 1);
    expect(pitia.monthlyBaseTaxes).toBeCloseTo(975, 1);
    expect(pitia.monthlyMelloRoos).toBe(200);
    expect(pitia.monthlyInsurance).toBe(200);
    expect(pitia.monthlyHOA).toBe(250);
    expect(pitia.totalMonthlyPITIA).toBeCloseTo(6615.96, 1);
  });

  it('supports fixed-dollar down payment mode and computes resulting LTV and MI accurately', () => {
    const fixedProgram: LoanProgramTerms = {
      ...createDefaultProgramA(),
      downPaymentMode: 'fixed_amount',
      downPaymentAmount: 250000,
    };
    const pitia = calculatePropertyPitia(sampleProperty, fixedProgram);
    expect(pitia.downPaymentDollars).toBe(250000);
    expect(pitia.baseLoanAmount).toBe(750000);
    expect(pitia.ltv).toBe(75);
    expect(pitia.monthlyMI).toBe(0);

    // $150,000 fixed down on $1M => 85% LTV => triggers PMI
    const lowFixed = calculatePropertyPitia(sampleProperty, {
      ...fixedProgram,
      downPaymentAmount: 150000,
      manualMIFactor: 0.35,
    });
    expect(lowFixed.downPaymentDollars).toBe(150000);
    expect(lowFixed.ltv).toBe(85);
    expect(lowFixed.monthlyMI).toBeCloseTo((850000 * 0.0035) / 12, 1);
  });

  it('calculates FHA 3.5% down with 1.75% UFMIP financed and high-balance annual MIP', () => {
    const fhaProgram: LoanProgramTerms = {
      ...createDefaultProgramA(),
      label: 'FHA 3.5% Down',
      loanType: 'FHA',
      downPaymentPercent: 3.5,
      noteRate: 6.0,
      financeUFMIP: true,
    };
    const pitia = calculatePropertyPitia(sampleProperty, fhaProgram);
    expect(pitia.baseLoanAmount).toBe(965000);
    expect(pitia.financedUpfrontFee).toBeCloseTo(16887.5, 1);
    expect(pitia.finalLoanAmount).toBeCloseTo(981887.5, 1);
    // Base loan > $726,200 and LTV 96.5% (>95%) => 75 bps annual MIP
    expect(pitia.miAnnualFactorPct).toBe(0.75);
    expect(pitia.monthlyMI).toBeCloseTo((965000 * 0.0075) / 12, 1);
  });

  it('calculates VA Funding Fee for first-time zero-down vs exempt veteran', () => {
    const vaProgram: LoanProgramTerms = {
      ...createDefaultProgramA(),
      loanType: 'VA',
      downPaymentPercent: 0,
      vaUsage: 'First-Time',
      vaExempt: false,
      financeVAFundingFee: true,
    };
    const pitia = calculatePropertyPitia(sampleProperty, vaProgram);
    expect(pitia.financedUpfrontFee).toBe(21500); // 2.15%
    expect(pitia.monthlyMI).toBe(0);

    const exemptPitia = calculatePropertyPitia(sampleProperty, { ...vaProgram, vaExempt: true });
    expect(exemptPitia.financedUpfrontFee).toBe(0);
  });

  it('calculates itemized Cash to Close with attached condo HOA cert, impounds toggle, and closing-date pro-rations', () => {
    const program: LoanProgramTerms = {
      ...createDefaultProgramA(),
      includeImpounds: true,
      sellerCredit: 5000,
    };
    // Detached home WITH HOA dues ($250/mo) but NOT attached condo => $0 HOA cert fee
    const detachedCtc = calculateCashToClose({ ...sampleProperty, isAttachedCondo: false }, program, undefined, '2027-01-20');
    expect(detachedCtc.downPayment).toBe(200000);
    expect(detachedCtc.closingCostLineItems.length).toBeGreaterThanOrEqual(8);
    expect(detachedCtc.closingCostLineItems.find((i) => i.label.includes('HOA'))?.amount).toBe(0);
    expect(detachedCtc.prepaidInterestDaysUsed).toBe(12);
    // Jan 20, 2027 close with impounds => 4 months CA tax impound reserve + 162 days pro-rated taxes (Jan 20 -> Jun 30)
    expect(detachedCtc.prepaidTaxes).toBeCloseTo(1175 * 4, 1);
    expect(detachedCtc.proratedTaxes).toBeCloseTo(((1175 * 12) / 365) * 162, 1);
    // HOA $250/mo, closing on 20th => 12/31 * 250 + 250 next month
    expect(detachedCtc.proratedHoa).toBeCloseTo((250 / 31) * 12 + 250, 1);
    expect(detachedCtc.sellerCredit).toBe(5000);

    // Attached condo => adds $450 HOA certification fee
    const condoCtc = calculateCashToClose({ ...sampleProperty, isAttachedCondo: true }, program, undefined, '2027-01-20');
    expect(condoCtc.closingCostLineItems.find((i) => i.label.includes('HOA'))?.amount).toBe(450);

    // Impounds waived on Conventional => $0 tax impound reserve, insurance drops from 14 mo to 12 mo
    const waivedCtc = calculateCashToClose(
      sampleProperty,
      { ...program, includeImpounds: false },
      undefined,
      '2027-01-20'
    );
    expect(waivedCtc.prepaidTaxes).toBe(0);
    expect(waivedCtc.prepaidInsurance).toBeCloseTo(2400, 1); // 12 months first year only (no 2-mo cushion)
    expect(waivedCtc.totalCashToClose).toBeLessThan(detachedCtc.totalCashToClose);
  });

  it('evaluates DTI tiers (43% / 45% / 50%) and flags reserves shortfall accurately', () => {
    const program = createDefaultProgramA();
    // PITIA ~6616, debt 750 => total 7366 / 18000 = 40.92% (green <= 43%)
    // Cash to close ~225k, availableFunds = 250k => remaining ~25k.
    // With 2 months PITIA reserves (~13.2k), should PASS all 3 checks!
    const passRes = evaluatePropertyQualification('A', sampleProperty, program, createDefaultGuardrailsA(), baseFinancials);
    expect(passRes.dtiStatus).toBe('green');
    expect(passRes.passesCashToClose).toBe(true);
    expect(passRes.passesReserves).toBe(true);
    expect(passRes.overallLevel).toBe('fits');

    // Require 6 months reserves (~39.7k) -> remaining ~25k is SHORT on reserves!
    const strictReserves: ProgramGuardrails = {
      ...createDefaultGuardrailsA(),
      requiredReservesMonths: 6,
    };
    const reserveFail = evaluatePropertyQualification('A', sampleProperty, program, strictReserves, baseFinancials);
    expect(reserveFail.passesCashToClose).toBe(true);
    expect(reserveFail.passesReserves).toBe(false);
    expect(reserveFail.overallLevel).toBe('exceeds');
    expect(reserveFail.summaryReasons.join(' ')).toContain('reserves');

    // Stretch DTI between 45% and 50% (income 15,500 => 7366 / 15500 = 47.5%)
    const stretchFinancials: BuyerFinancials = {
      ...baseFinancials,
      totals: { ...baseFinancials.totals, qualifyingMonthlyIncome: 15500 },
    };
    const stretchRes = evaluatePropertyQualification('A', sampleProperty, program, createDefaultGuardrailsA(), stretchFinancials);
    expect(stretchRes.dtiStatus).toBe('orange');
    expect(stretchRes.overallLevel).toBe('review');

    // Over 50% hard max DTI (income 14,000 => 7366 / 14000 = 52.6%)
    const overFinancials: BuyerFinancials = {
      ...baseFinancials,
      totals: { ...baseFinancials.totals, qualifyingMonthlyIncome: 14000 },
    };
    const overRes = evaluatePropertyQualification('A', sampleProperty, program, createDefaultGuardrailsA(), overFinancials);
    expect(overRes.dtiStatus).toBe('red');
    expect(overRes.overallLevel).toBe('exceeds');
  });

  it('adds Other debts to be paid off to Cash to Close and uses reserveEligibleRemainingAssets for reserves', () => {
    const program = createDefaultProgramA();
    const withDebtPayoffAndReserves: BuyerFinancials = {
      ...baseFinancials,
      totals: {
        qualifyingMonthlyIncome: 18000,
        activeMonthlyDebt: 400,
        availableFunds: 240000, // Amt Avail for Down Pmt / Cash
        reserveEligibleRemainingAssets: 100000, // Remaining balance (70% retirement haircut)
        debtsToBePaidOffAtClosing: 12000, // Debts marked Y (Intend to Payoff to Qualify)
      },
    };
    const strictReserves: ProgramGuardrails = {
      ...createDefaultGuardrailsA(),
      requiredReservesMonths: 6, // ~39.7k needed
    };
    const res = evaluatePropertyQualification(
      'A',
      sampleProperty,
      program,
      strictReserves,
      withDebtPayoffAndReserves,
      '2027-01-20'
    );
    expect(res.cashToClose.otherDebtsToBePaidOff).toBe(12000);
    // Available cash (240k) covers cash-to-close (~217k + 12k debt payoff = ~229k)
    expect(res.passesCashToClose).toBe(true);
    // Remaining unused cash (~11k) + reserveEligibleRemainingAssets (100k) = ~111k >= ~39.7k required reserves
    expect(res.passesReserves).toBe(true);
    expect(res.remainingFundsAfterClosing).toBeGreaterThan(100000);
    expect(res.overallLevel).toBe('fits');
  });

  it('aggregates itemized multi-borrower income, debts (excluding paidOffToQualify), and available funds', () => {
    const agg = aggregateBorrowerFinancials([
      {
        id: 'b1',
        firstName: 'Jordan',
        lastName: 'Kangwijaya',
        email: 'jkangwi@gmail.com',
        phone: '858-555-0100',
        incomeItems: [
          { id: 'i1', type: 'Salary', description: 'Base W-2', monthlyAmount: 10000 },
          { id: 'i2', type: 'RSU / Stock', description: '2-yr avg RSU', monthlyAmount: 2500 },
          { id: 'i3', type: 'Other', description: 'Consulting', monthlyAmount: 500 },
        ],
        assetItems: [
          { id: 'a1', type: 'Checking', description: 'Chase', amount: 45000 },
          { id: 'a2', type: 'Brokerage / Investments', description: 'Fidelity', amount: 120000 },
        ],
        liabilities: [
          { id: 'l1', type: 'Auto Loan', description: 'Tesla', monthlyPayment: 550, paidOffToQualify: false },
          { id: 'l2', type: 'Credit Card', description: 'Amex', monthlyPayment: 300, paidOffToQualify: true },
        ],
      },
      {
        id: 'b2',
        firstName: 'Spouse',
        lastName: 'Kangwijaya',
        email: 'spouse@gmail.com',
        phone: '',
        incomeItems: [{ id: 'i4', type: 'Salary', description: 'W-2', monthlyAmount: 6000 }],
        assetItems: [{ id: 'a3', type: 'Savings / HYSA', description: 'Ally', amount: 55000 }],
        liabilities: [{ id: 'l3', type: 'Student Loan', description: 'Navient', monthlyPayment: 200, paidOffToQualify: false }],
      },
    ]);
    expect(agg.qualifyingMonthlyIncome).toBe(19000);
    expect(agg.activeMonthlyDebt).toBe(750);
    expect(agg.availableFunds).toBe(220000);
  });

  it('aggregates multi-location monthly commute hours and miles accurately', () => {
    const summary = buildPropertyCommuteSummary([
      {
        destination: {
          id: 'd1',
          label: 'Work 1',
          address: 'Sorrento Valley, CA',
          workdaysPerWeek: 5,
          targetArrivalTime: '08:30',
          typicalDepartureTime: '17:30',
        },
        morningMinutes: 25,
        eveningMinutes: 35,
        distanceMiles: 14,
        source: 'google_routes',
      },
      {
        destination: {
          id: 'd2',
          label: 'School',
          address: 'Del Mar, CA',
          workdaysPerWeek: 5,
          targetArrivalTime: '08:00',
          typicalDepartureTime: '15:00',
        },
        morningMinutes: 10,
        eveningMinutes: 10,
        distanceMiles: 4,
        source: 'google_routes',
      },
    ]);

    // 60 min/day * 5 days * 4.3333 / 60 = 21.67 hrs/mo + 20 min/day * 5 * 4.3333 / 60 = 7.22 hrs/mo => 28.89 hrs/mo
    expect(summary.totalDailyRoundTripMinutes).toBe(80);
    expect(summary.totalMonthlyHours).toBeCloseTo(28.89, 1);
    expect(summary.totalMonthlyMiles).toBeCloseTo((14 * 2 + 4 * 2) * 5 * (52 / 12), 1);
  });

  it('prorates prepaid property taxes from closing date to June 30 or Dec 31, whichever comes first', () => {
    const program = createDefaultProgramA();
    const pitia = calculatePropertyPitia(sampleProperty, program);
    const dailyTax = (pitia.monthlyTotalTaxes * 12) / 365;

    // Spring closing: 2027-03-15 -> 2027-06-30 = 108 days
    const springCtc = calculateCashToClose(sampleProperty, program, pitia, '2027-03-15');
    const springLine = springCtc.prepaidLineItems.find((i) => i.label === 'Pro-Rated Property Taxes');
    expect(springLine).toBeDefined();
    expect(springLine?.detail).toContain('108 days');
    expect(springLine?.detail).toContain('2027-06-30');
    expect(springLine?.amount).toBeCloseTo(dailyTax * 108, 1);

    // Fall closing: 2027-09-15 -> 2027-12-31 = 108 days
    const fallCtc = calculateCashToClose(sampleProperty, program, pitia, '2027-09-15');
    const fallLine = fallCtc.prepaidLineItems.find((i) => i.label === 'Pro-Rated Property Taxes');
    expect(fallLine).toBeDefined();
    expect(fallLine?.detail).toContain('108 days');
    expect(fallLine?.detail).toContain('2027-12-31');
    expect(fallLine?.amount).toBeCloseTo(dailyTax * 108, 1);
  });

  it('auto-bumps insurance in CAL FIRE Very High wildfire zone and adds FEMA flood insurance to PITIA & prepaids', () => {
    const program = createDefaultProgramA();
    const basePropNoIns: WorkspaceProperty = { ...sampleProperty, annualInsurance: undefined };
    const basePitia = calculatePropertyPitia(basePropNoIns, program);
    expect(basePitia.monthlyFloodInsurance).toBe(0);
    expect(basePitia.wildfireInsuranceBumped).toBe(false);

    const hazardProperty: WorkspaceProperty = {
      ...basePropNoIns,
      hazardProfile: {
        addressKey: '1234 Carmel Valley Rd, San Diego, CA, 92130',
        checkedAt: '2027-01-02T00:00:00Z',
        wildfireZone: 'Very High',
        wildfireLabel: 'SRA Very High',
        floodZone: 'AE',
        floodZoneSubtype: 'FLOODWAY',
        floodInsuranceRequired: true,
        estimatedAnnualFloodInsurance: 1800,
      },
    };

    const hazardPitia = calculatePropertyPitia(hazardProperty, program);
    // 0.95% of $1,000,000 / 12 = $791.67/mo vs standard 0.35% ($291.67/mo)
    expect(hazardPitia.wildfireInsuranceBumped).toBe(true);
    expect(hazardPitia.monthlyInsurance).toBeCloseTo(791.67, 1);
    expect(hazardPitia.monthlyFloodInsurance).toBe(150);
    expect(hazardPitia.totalMonthlyPITIA).toBeCloseTo(basePitia.totalMonthlyPITIA + 500 + 150, 1);

    // Prepaids include first-year flood insurance ($1,800) + 2-month impound ($300)
    const hazardCtc = calculateCashToClose(hazardProperty, program, hazardPitia, '2027-03-15');
    const floodFirstYr = hazardCtc.prepaidLineItems.find((i) => i.label === 'First-Year Flood Insurance');
    const floodImpound = hazardCtc.prepaidLineItems.find((i) => i.label === 'Flood Insurance Impound Reserve');
    expect(floodFirstYr?.amount).toBe(1800);
    expect(floodImpound?.amount).toBe(300);

    // Manual LO insurance override always wins over wildfire auto-bump
    const overriddenPitia = calculatePropertyPitia({ ...hazardProperty, annualInsurance: 4800 }, program);
    expect(overriddenPitia.wildfireInsuranceBumped).toBe(false);
    expect(overriddenPitia.monthlyInsurance).toBe(400);
  });

  it('uses offerPrice instead of list purchasePrice for PITIA and Cash to Close when offerPrice is set', () => {
    const program = createDefaultProgramA();
    const listPitia = calculatePropertyPitia(sampleProperty, program);
    const listCtc = calculateCashToClose(sampleProperty, program, listPitia, '2027-03-15');

    const withOffer: WorkspaceProperty = { ...sampleProperty, offerPrice: 925000 };
    const offerPitia = calculatePropertyPitia(withOffer, program);
    const offerCtc = calculateCashToClose(withOffer, program, offerPitia, '2027-03-15');

    expect(offerPitia.downPaymentDollars).toBe(185000); // 20% of $925,000
    expect(offerPitia.baseLoanAmount).toBe(740000);
    expect(offerPitia.totalMonthlyPITIA).toBeLessThan(listPitia.totalMonthlyPITIA);
    expect(offerCtc.totalCashToClose).toBeLessThan(listCtc.totalCashToClose);
  });
});
