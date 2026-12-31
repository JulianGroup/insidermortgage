import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import * as logger from 'firebase-functions/logger';

initializeApp();
const db = getFirestore();

const googleMapsApiKey = defineSecret('GOOGLE_MAPS_API_KEY');

const OWNER_EMAILS = new Set([
  'rakeshjain100@gmail.com',
  'rjain@insidermtg.com',
  'davidsider@gmail.com',
  'dsider@insidermtg.com',
]);

const FHA_MIP_BASE_THRESHOLD = 726200;
const WEEKS_PER_MONTH = 52 / 12;

type SafeFitLevel = 'fits' | 'review' | 'exceeds' | 'pending';

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function calcSafeFitForProgram(
  property: any,
  program: any,
  guardrails: any,
  financials: any,
  estimatedClosingDate?: string
): SafeFitLevel {
  if (!property || !program || !guardrails || !financials) return 'pending';

  const price = Math.max(0, Number(property.purchasePrice) || 0);
  if (price <= 0) return 'pending';

  let downPayment = 0;
  let dpPct = 0;
  if (program.downPaymentMode === 'fixed_amount') {
    downPayment = Math.min(price, Math.max(0, Number(program.downPaymentAmount) || 0));
    dpPct = price > 0 ? (downPayment / price) * 100 : 0;
  } else {
    dpPct = Math.min(100, Math.max(0, Number(program.downPaymentPercent) || 0));
    downPayment = price * (dpPct / 100);
  }
  const baseLoan = Math.max(0, price - downPayment);

  let upfrontFee = 0;
  if (program.loanType === 'FHA' && program.financeUFMIP !== false) {
    upfrontFee = baseLoan * 0.0175;
  } else if (program.loanType === 'VA' && !program.vaExempt && program.financeVAFundingFee !== false) {
    let ff = 0.0215;
    if ((program.vaUsage || 'First-Time') === 'First-Time') {
      ff = dpPct < 5 ? 0.0215 : dpPct < 10 ? 0.015 : 0.0125;
    } else {
      ff = dpPct < 5 ? 0.033 : dpPct < 10 ? 0.015 : 0.0125;
    }
    upfrontFee = baseLoan * ff;
  }

  const finalLoan = baseLoan + upfrontFee;
  const ltv = (baseLoan / price) * 100;
  const monthlyRate = (Math.max(0, Number(program.noteRate) || 0) / 100) / 12;
  const term = Math.max(1, Number(program.loanTermMonths) || 360);
  const monthlyPI =
    finalLoan <= 0
      ? 0
      : monthlyRate === 0
      ? finalLoan / term
      : (finalLoan * (monthlyRate * Math.pow(1 + monthlyRate, term))) / (Math.pow(1 + monthlyRate, term) - 1);

  const taxRate = Math.max(0, Number(property.propertyTaxRate) || 1.17);
  const monthlyTaxes = (price * (taxRate / 100)) / 12 + Math.max(0, Number(property.melloRoosMonthly) || 0);
  const annualIns = property.annualInsurance > 0 ? Number(property.annualInsurance) : price * 0.0035;
  const monthlyIns = annualIns / 12;

  let monthlyMI = 0;
  if (program.loanType === 'FHA' && baseLoan > 0) {
    const bps =
      term > 180
        ? baseLoan <= FHA_MIP_BASE_THRESHOLD
          ? ltv <= 95
            ? 50
            : 55
          : ltv <= 95
          ? 70
          : 75
        : baseLoan <= FHA_MIP_BASE_THRESHOLD
        ? ltv <= 90
          ? 15
          : 40
        : ltv <= 78
        ? 15
        : ltv <= 90
        ? 40
        : 65;
    monthlyMI = (baseLoan * (bps / 10000)) / 12;
  } else if (program.loanType !== 'VA' && ltv > 80 && baseLoan > 0) {
    const factor =
      program.manualMIFactor !== undefined && program.manualMIFactor >= 0
        ? Number(program.manualMIFactor)
        : ltv > 95
        ? 0.65
        : ltv > 90
        ? 0.5
        : ltv > 85
        ? 0.35
        : 0.25;
    monthlyMI = (baseLoan * (factor / 100)) / 12;
  }

  const hoa = Math.max(0, Number(property.hoaDues) || 0);
  const totalPITIA = monthlyPI + monthlyTaxes + monthlyIns + monthlyMI + hoa;

  // Cash to close (matches itemized ClosingCostSchedule + closing-date pro-rations)
  const sched = program.closingCostSchedule || {
    lenderFees: 1295,
    originationPointsPct: 0,
    appraisalFee: 650,
    creditReportFee: 150,
    titleRatePct: 0.25,
    escrowRatePct: 0.2,
    escrowBaseFee: 500,
    recordingAndNotaryFee: 350,
    hoaCertFee: 450,
  };
  const closingCosts =
    (Number(sched.lenderFees) || 0) +
    finalLoan * ((Number(sched.originationPointsPct) || 0) / 100) +
    (Number(sched.appraisalFee) || 0) +
    (Number(sched.creditReportFee) || 0) +
    (finalLoan > 0 ? Math.max(950, finalLoan * ((Number(sched.titleRatePct) || 0) / 100)) : 0) +
    (price > 0 ? price * ((Number(sched.escrowRatePct) || 0) / 100) + (Number(sched.escrowBaseFee) || 0) : 0) +
    (Number(sched.recordingAndNotaryFee) || 0) +
    (property.isAttachedCondo ? Number(sched.hoaCertFee) || 450 : 0);

  const impoundsIncluded =
    program.loanType === 'FHA' || program.loanType === 'VA'
      ? true
      : program.includeImpounds !== false;
  const taxImpoundMonths = impoundsIncluded ? Number(program.prepaidMonthsTax ?? 4) : 0;
  const insMonths = impoundsIncluded ? Number(program.prepaidMonthsInsurance ?? 14) : 12;

  let proratedTaxes = 0;
  if (estimatedClosingDate && /^\d{4}-\d{2}-\d{2}$/.test(estimatedClosingDate)) {
    const [y, m, d] = estimatedClosingDate.split('-').map(Number);
    const closeUtc = Date.UTC(y, m - 1, d);
    const periodEndUtc = m <= 6 ? Date.UTC(y, 5, 30) : Date.UTC(y, 11, 31);
    const daysToEnd = Math.max(1, Math.round((periodEndUtc - closeUtc) / 86400000) + 1);
    proratedTaxes = ((monthlyTaxes * 12) / 365) * daysToEnd;
  }

  const prepaids =
    monthlyTaxes * taxImpoundMonths +
    proratedTaxes +
    monthlyIns * insMonths +
    ((finalLoan * ((Number(program.noteRate) || 0) / 100)) / 365) * (Number(program.prepaidInterestDays ?? 15)) +
    (hoa > 0 ? hoa * 0.5 : 0);
  const credit =
    property.sellerCreditOverride !== undefined
      ? Number(property.sellerCreditOverride) || 0
      : Number(program.sellerCredit) || 0;
  const totalCashToClose = Math.max(0, downPayment + closingCosts + prepaids - credit);

  // Private borrower totals (Cash to Close uses Amt Avail + Other debts to be paid off;
  // Reserves use unused closing cash + reserve-eligible remaining assets @ 70% on retirement)
  const totals = financials.useDirectTotals && financials.directTotals ? financials.directTotals : financials.totals || {};
  const income = Number(totals.qualifyingMonthlyIncome) || 0;
  const debt = Number(totals.activeMonthlyDebt) || 0;
  const funds = Number(totals.availableFunds) || 0;
  const reserveEligibleRemaining = Math.max(0, Number(totals.reserveEligibleRemainingAssets) || 0);
  const debtsToPayOff = Math.max(0, Number(totals.debtsToBePaidOffAtClosing) || 0);
  const totalCashWithDebts = totalCashToClose + debtsToPayOff;
  if (income <= 0) return 'pending';

  const backEndDti = ((totalPITIA + debt) / income) * 100;
  const warnDti = Number(guardrails.warnDti) || 43;
  const hardMaxDti = Number(guardrails.hardMaxDti) || 50;

  const requiredReserves =
    guardrails.reservesMode === 'fixed_amount'
      ? Math.max(0, Number(guardrails.requiredReservesFixed) || 0)
      : totalPITIA * Math.max(0, Number(guardrails.requiredReservesMonths) || 0);

  const passesCash = funds >= totalCashWithDebts;
  const totalReservesAvailable = Math.max(0, funds - totalCashWithDebts) + reserveEligibleRemaining;
  const passesReserves = totalReservesAvailable >= requiredReserves;

  if (backEndDti > hardMaxDti || !passesCash || !passesReserves) {
    return 'exceeds';
  }
  if (backEndDti > warnDti) {
    return 'review';
  }
  return 'fits';
}

async function syncPropertyFitStatus(workspaceId: string, propertyId: string, propertyData: any) {
  const [wsSnap, finSnap] = await Promise.all([
    db.collection('buyerWorkspaces').doc(workspaceId).get(),
    db.collection('buyerFinancials').doc(workspaceId).get(),
  ]);

  if (!wsSnap.exists || !finSnap.exists) return;
  const ws = wsSnap.data();
  const fin = finSnap.data();

  const nextA = calcSafeFitForProgram(propertyData, ws?.programA, fin?.programAGuardrails, fin, ws?.estimatedClosingDate);
  const nextB = calcSafeFitForProgram(propertyData, ws?.programB, fin?.programBGuardrails, fin, ws?.estimatedClosingDate);

  const prev = propertyData.safeFitStatus;
  if (prev && prev.programA === nextA && prev.programB === nextB) {
    return; // Prevent trigger loop
  }

  await db
    .collection('buyerWorkspaces')
    .doc(workspaceId)
    .collection('properties')
    .doc(propertyId)
    .set(
      {
        safeFitStatus: {
          programA: nextA,
          programB: nextB,
          evaluatedAt: new Date().toISOString(),
        },
      },
      { merge: true }
    );
}

/**
 * Trigger 1: Whenever a property is added or updated, compute agent-safe fit badges
 * server-side using private buyerFinancials (zero financial leakage to agents).
 */
export const evaluateWorkspaceProperty = onDocumentWritten(
  {
    document: 'buyerWorkspaces/{workspaceId}/properties/{propertyId}',
    region: 'us-central1',
  },
  async (event) => {
    const after = event.data?.after;
    if (!after?.exists) return;
    await syncPropertyFitStatus(event.params.workspaceId, event.params.propertyId, after.data());
  }
);

/**
 * Trigger 2: Whenever LO updates private buyerFinancials, refresh safeFitStatus
 * across all shortlisted properties in that workspace.
 */
export const refreshWorkspaceFitOnFinancialsChange = onDocumentWritten(
  {
    document: 'buyerFinancials/{workspaceId}',
    region: 'us-central1',
  },
  async (event) => {
    if (!event.data?.after?.exists) return;
    const workspaceId = event.params.workspaceId;
    const propsSnap = await db.collection('buyerWorkspaces').doc(workspaceId).collection('properties').get();
    await Promise.all(propsSnap.docs.map((d) => syncPropertyFitStatus(workspaceId, d.id, d.data())));
  }
);

/** Helper to shift an HH:MM string by deltaMinutes (e.g., -30) and return "HH:MM" */
function shiftHHMM(timeHHMM: string, deltaMinutes: number): string {
  const [hStr, mStr] = (timeHHMM || '08:00').split(':');
  const total = ((Number(hStr) || 8) * 60 + (Number(mStr) || 0) + Math.round(deltaMinutes) + 1440) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Helper to compute next Wednesday at HH:MM Pacific/local ISO timestamp for traffic-aware routing */
function nextWednesdayIso(timeHHMM: string): string {
  const [hStr, mStr] = (timeHHMM || '08:00').split(':');
  const hour = Math.min(23, Math.max(0, Number(hStr) || 8));
  const minute = Math.min(59, Math.max(0, Number(mStr) || 0));

  const now = new Date();
  const target = new Date(now.getTime());
  const day = target.getUTCDay();
  const daysUntilWed = ((3 - day + 7) % 7) || 7;
  target.setUTCDate(target.getUTCDate() + daysUntilWed);
  // Shift +8h to approximate US Pacific time for consistent traffic estimates
  target.setUTCHours((hour + 8) % 24, minute, 0, 0);
  if (hour + 8 >= 24) {
    target.setUTCDate(target.getUTCDate() + 1);
  }
  return target.toISOString();
}

async function queryGoogleRoute(
  apiKey: string,
  originAddress: string,
  destinationAddress: string,
  departureTimeIso: string
): Promise<{ minutes: number; miles: number }> {
  const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
    },
    body: JSON.stringify({
      origin: { address: originAddress },
      destination: { address: destinationAddress },
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_AWARE',
      departureTime: departureTimeIso,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Google Routes API error (${res.status}): ${body.slice(0, 300)}`);
  }

  const json: any = await res.json();
  const route = json?.routes?.[0];
  if (!route) {
    throw new Error('No driving route returned for address pair.');
  }
  const durationSec = Number(String(route.duration || '0s').replace('s', '')) || 0;
  const distanceMeters = Number(route.distanceMeters) || 0;
  return {
    minutes: round2(durationSec / 60),
    miles: round2(distanceMeters / 1609.344),
  };
}

/**
 * Callable Function: Computes and caches multi-location morning/evening commutes
 * and Monthly Commute Hours for a shortlisted property.
 */
export const computePropertyCommutes = onCall(
  {
    region: 'us-central1',
    cors: true,
    secrets: [googleMapsApiKey],
  },
  async (request) => {
    if (!request.auth?.token?.email) {
      throw new HttpsError('unauthenticated', 'Sign-in is required.');
    }
    const callerEmail = String(request.auth.token.email).toLowerCase();
    const workspaceId = String(request.data?.workspaceId || '').trim();
    const propertyId = String(request.data?.propertyId || '').trim();
    if (!workspaceId || !propertyId) {
      throw new HttpsError('invalid-argument', 'workspaceId and propertyId are required.');
    }

    const wsRef = db.collection('buyerWorkspaces').doc(workspaceId);
    const propRef = wsRef.collection('properties').doc(propertyId);
    const [wsSnap, propSnap] = await Promise.all([wsRef.get(), propRef.get()]);
    if (!wsSnap.exists || !propSnap.exists) {
      throw new HttpsError('not-found', 'Workspace or property not found.');
    }

    const ws = wsSnap.data()!;
    const prop = propSnap.data()!;

    // Verify membership (LO, Buyer, or Agent)
    const isOwner = OWNER_EMAILS.has(callerEmail);
    let isStaff = false;
    if (!isOwner) {
      const staffSnap = await db.collection('staff').doc(callerEmail).get();
      isStaff =
        staffSnap.exists &&
        staffSnap.data()?.active !== false &&
        Array.isArray(staffSnap.data()?.permissions) &&
        staffSnap.data()?.permissions.includes('homebuyer-portal');
    }
    const buyerEmails: string[] = Array.isArray(ws.buyerEmails) ? ws.buyerEmails : [];
    const isMember =
      isOwner ||
      isStaff ||
      buyerEmails.includes(callerEmail) ||
      (ws.agentEmail && String(ws.agentEmail).toLowerCase() === callerEmail);

    if (!isMember) {
      throw new HttpsError('permission-denied', 'You do not have access to this HomeSearch workspace.');
    }

    const apiKey = (googleMapsApiKey.value() || '').trim();
    if (!apiKey) {
      throw new HttpsError(
        'failed-precondition',
        'GOOGLE_MAPS_API_KEY secret is not configured yet. You can enter manual commute times until the key is added.'
      );
    }

    const originAddress = [prop.address, prop.city, prop.state, prop.zip].filter(Boolean).join(', ');
    const destinations: any[] = Array.isArray(ws.commuteDestinations) ? ws.commuteDestinations : [];
    if (destinations.length === 0) {
      throw new HttpsError('failed-precondition', 'Add at least one commute destination first.');
    }

    const byDestination: Record<string, any> = {};
    let totalDailyRoundTripMinutes = 0;
    let totalMonthlyHours = 0;
    let totalMonthlyMiles = 0;
    const nowIso = new Date().toISOString();

    for (const dest of destinations) {
      if (!dest?.address) continue;
      try {
        const morningMode: 'arrive_by' | 'leave_at' =
          dest.morningTimeMode === 'leave_at' ? 'leave_at' : 'arrive_by';
        const morningClock = dest.targetArrivalTime || '08:30';
        const pmIso = nextWednesdayIso(dest.typicalDepartureTime || '17:30');

        let am: { minutes: number; miles: number };
        let recommendedLeaveHomeTime: string | undefined;

        if (morningMode === 'leave_at') {
          // User explicitly specified what time they leave home
          const amIso = nextWednesdayIso(morningClock);
          am = await queryGoogleRoute(apiKey, originAddress, dest.address, amIso);
          recommendedLeaveHomeTime = morningClock;
        } else {
          // User specified target arrival time: 2-pass traffic estimate to find leave-by time
          const probeLeave = shiftHHMM(morningClock, -30);
          const firstPass = await queryGoogleRoute(apiKey, originAddress, dest.address, nextWednesdayIso(probeLeave));
          const refinedLeave = shiftHHMM(morningClock, -Math.ceil(firstPass.minutes));
          am = await queryGoogleRoute(apiKey, originAddress, dest.address, nextWednesdayIso(refinedLeave));
          recommendedLeaveHomeTime = shiftHHMM(morningClock, -Math.ceil(am.minutes));
        }

        const pm = await queryGoogleRoute(apiKey, dest.address, originAddress, pmIso);

        const workdays = Math.max(0, Math.min(7, Number(dest.workdaysPerWeek) || 5));
        const dailyRoundTripMinutes = round2(am.minutes + pm.minutes);
        const monthlyHours = round2((dailyRoundTripMinutes * workdays * WEEKS_PER_MONTH) / 60);
        const avgMiles = round2((am.miles + pm.miles) / 2);
        const monthlyMiles = round2(avgMiles * 2 * workdays * WEEKS_PER_MONTH);

        byDestination[dest.id] = {
          destinationId: dest.id,
          label: dest.label || dest.address,
          morningMinutes: am.minutes,
          eveningMinutes: pm.minutes,
          distanceMiles: avgMiles,
          workdaysPerWeek: workdays,
          dailyRoundTripMinutes,
          monthlyHours,
          monthlyMiles,
          morningTimeMode: morningMode,
          recommendedLeaveHomeTime,
          source: 'google_routes',
          updatedAt: nowIso,
        };

        totalDailyRoundTripMinutes += dailyRoundTripMinutes;
        totalMonthlyHours += monthlyHours;
        totalMonthlyMiles += monthlyMiles;
      } catch (err: any) {
        logger.warn('Commute route lookup failed', { dest: dest.address, error: err?.message });
      }
    }

    const commuteSummary = {
      byDestination,
      totalDailyRoundTripMinutes: round2(totalDailyRoundTripMinutes),
      totalMonthlyHours: round2(totalMonthlyHours),
      totalAnnualHours: round2(totalMonthlyHours * 12),
      totalMonthlyMiles: round2(totalMonthlyMiles),
      computedAt: nowIso,
    };

    await propRef.set({ commuteSummary, updatedAt: nowIso }, { merge: true });
    return { ok: true, commuteSummary };
  }
);
