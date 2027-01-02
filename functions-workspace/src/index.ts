import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onDocumentCreated, onDocumentWritten } from 'firebase-functions/v2/firestore';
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

interface DetailedFitEval {
  level: SafeFitLevel;
  pitia: number;
  cashToClose: number;
  backEndDti: number;
  hardMaxDti: number;
  cashShortfall: number; // > 0 means short cash
  reservesShortfall: number; // > 0 means short reserves
}

const ALERT_EMAIL_ENDPOINT = 'https://insidermortgage.com/send-homesearch-alert.php';

function fmtUsd(n: number): string {
  return `$${Math.round(Number.isFinite(n) ? n : 0).toLocaleString('en-US')}`;
}

async function dispatchLoActivityAlert(params: {
  workspaceId: string;
  workspaceName: string;
  crmContactId?: string;
  alertType: 'property_added' | 'exceeds_limit' | 'buyer_returned' | 'preapproval_requested';
  headline: string;
  summary: string;
  talkingPoint?: string;
  actorLabel: string;
  propertyId?: string;
  propertyAddress?: string;
  metrics?: Array<{ label: string; value: string }>;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const portalLink = params.crmContactId
    ? `https://insidermortgage.com/admin/homebuyer-portal/?fromCrmContact=${encodeURIComponent(params.crmContactId)}`
    : 'https://insidermortgage.com/admin/homebuyer-portal/';

  let emailSent = false;
  try {
    const res = await fetch(ALERT_EMAIL_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        alertType: params.alertType,
        workspaceName: params.workspaceName,
        actorLabel: params.actorLabel,
        headline: params.headline,
        summary: params.summary,
        talkingPoint: params.talkingPoint || '',
        portalLink,
        metrics: params.metrics || [],
      }),
    });
    if (res.ok) {
      const json: any = await res.json().catch(() => ({}));
      emailSent = json?.status === 'success';
    } else {
      logger.warn('LO alert email endpoint returned non-OK', { status: res.status });
    }
  } catch (err: any) {
    logger.warn('Failed to POST LO activity alert email', { error: err?.message });
  }

  const alertId = `alert_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const docPayload: Record<string, any> = {
    id: alertId,
    workspaceId: params.workspaceId,
    workspaceName: params.workspaceName,
    alertType: params.alertType,
    headline: params.headline,
    summary: params.summary,
    actorLabel: params.actorLabel,
    emailSent,
    read: false,
    createdAt: nowIso,
  };
  if (params.crmContactId) docPayload.crmContactId = params.crmContactId;
  if (params.talkingPoint) docPayload.talkingPoint = params.talkingPoint;
  if (params.propertyId) docPayload.propertyId = params.propertyId;
  if (params.propertyAddress) docPayload.propertyAddress = params.propertyAddress;

  await db.collection('loActivityAlerts').doc(alertId).set(docPayload);
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function evaluateDetailedFitForProgram(
  property: any,
  program: any,
  guardrails: any,
  financials: any,
  estimatedClosingDate?: string
): DetailedFitEval {
  const pending: DetailedFitEval = {
    level: 'pending',
    pitia: 0,
    cashToClose: 0,
    backEndDti: 0,
    hardMaxDti: Number(guardrails?.hardMaxDti) || 50,
    cashShortfall: 0,
    reservesShortfall: 0,
  };
  if (!property || !program || !guardrails || !financials) return pending;

  const price =
    Number(property.offerPrice) > 0
      ? Number(property.offerPrice)
      : Math.max(0, Number(property.purchasePrice) || 0);
  if (price <= 0) return pending;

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

  const wfZone = property.hazardProfile?.wildfireZone;
  const defaultInsRate = wfZone === 'Very High' ? 0.0095 : wfZone === 'High' ? 0.0055 : 0.0035;
  const annualIns = property.annualInsurance > 0 ? Number(property.annualInsurance) : price * defaultInsRate;
  const monthlyIns = annualIns / 12;

  const annualFlood =
    property.annualFloodInsurance > 0
      ? Number(property.annualFloodInsurance)
      : property.hazardProfile?.floodInsuranceRequired
      ? Number(property.hazardProfile.estimatedAnnualFloodInsurance) || 1800
      : 0;
  const monthlyFloodIns = annualFlood / 12;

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
  const totalPITIA = monthlyPI + monthlyTaxes + monthlyIns + monthlyFloodIns + monthlyMI + hoa;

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
    monthlyFloodIns * insMonths +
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
  if (income <= 0) {
    return {
      ...pending,
      pitia: round2(totalPITIA),
      cashToClose: round2(totalCashWithDebts),
    };
  }

  const backEndDti = ((totalPITIA + debt) / income) * 100;
  const warnDti = Number(guardrails.warnDti) || 43;
  const hardMaxDti = Number(guardrails.hardMaxDti) || 50;

  const requiredReserves =
    guardrails.reservesMode === 'fixed_amount'
      ? Math.max(0, Number(guardrails.requiredReservesFixed) || 0)
      : totalPITIA * Math.max(0, Number(guardrails.requiredReservesMonths) || 0);

  const passesCash = funds >= totalCashWithDebts;
  const cashShortfall = passesCash ? 0 : round2(totalCashWithDebts - funds);
  const totalReservesAvailable = Math.max(0, funds - totalCashWithDebts) + reserveEligibleRemaining;
  const passesReserves = totalReservesAvailable >= requiredReserves;
  const reservesShortfall = passesReserves ? 0 : round2(requiredReserves - totalReservesAvailable);

  const level: SafeFitLevel =
    backEndDti > hardMaxDti || !passesCash || !passesReserves
      ? 'exceeds'
      : backEndDti > warnDti
      ? 'review'
      : 'fits';

  return {
    level,
    pitia: round2(totalPITIA),
    cashToClose: round2(totalCashWithDebts),
    backEndDti: Math.round(backEndDti * 1000) / 1000,
    hardMaxDti,
    cashShortfall,
    reservesShortfall,
  };
}

async function syncPropertyFitStatus(
  workspaceId: string,
  propertyId: string,
  propertyData: any
): Promise<{ ws: any; evalA: DetailedFitEval; evalB: DetailedFitEval } | null> {
  const [wsSnap, finSnap] = await Promise.all([
    db.collection('buyerWorkspaces').doc(workspaceId).get(),
    db.collection('buyerFinancials').doc(workspaceId).get(),
  ]);

  if (!wsSnap.exists || !finSnap.exists) return null;
  const ws = wsSnap.data();
  const fin = finSnap.data();

  const evalA = evaluateDetailedFitForProgram(propertyData, ws?.programA, fin?.programAGuardrails, fin, ws?.estimatedClosingDate);
  const evalB = evaluateDetailedFitForProgram(propertyData, ws?.programB, fin?.programBGuardrails, fin, ws?.estimatedClosingDate);

  const prev = propertyData.safeFitStatus;
  if (!prev || prev.programA !== evalA.level || prev.programB !== evalB.level) {
    await db
      .collection('buyerWorkspaces')
      .doc(workspaceId)
      .collection('properties')
      .doc(propertyId)
      .set(
        {
          safeFitStatus: {
            programA: evalA.level,
            programB: evalB.level,
            evaluatedAt: new Date().toISOString(),
          },
        },
        { merge: true }
      );
  }

  return { ws, evalA, evalB };
}

/**
 * Trigger 1: Whenever a property is added or updated, compute agent-safe fit badges
 * server-side using private buyerFinancials (zero financial leakage to agents),
 * AND send an LO Activity Alert email when a buyer or agent adds a home or lands in "Exceeds Limit".
 */
export const evaluateWorkspaceProperty = onDocumentWritten(
  {
    document: 'buyerWorkspaces/{workspaceId}/properties/{propertyId}',
    region: 'us-central1',
  },
  async (event) => {
    const after = event.data?.after;
    if (!after?.exists) return;
    const before = event.data?.before;
    const afterData = after.data()!;
    const beforeData = before?.exists ? before.data() : null;

    const synced = await syncPropertyFitStatus(event.params.workspaceId, event.params.propertyId, afterData);
    if (!synced) return;

    const { ws, evalA, evalB } = synced;
    const isNewProperty = !before?.exists;
    const effectivePrice =
      Number(afterData.offerPrice) > 0
        ? Number(afterData.offerPrice)
        : Math.max(0, Number(afterData.purchasePrice) || 0);
    const hasOfferPrice = Number(afterData.offerPrice) > 0;
    const offerPriceChanged =
      Boolean(beforeData) &&
      Number(beforeData?.offerPrice || 0) !== Number(afterData.offerPrice || 0) &&
      hasOfferPrice;
    const priceChanged =
      Boolean(beforeData) &&
      Number(beforeData?.purchasePrice || 0) !== Number(afterData.purchasePrice || 0) &&
      Number(afterData.purchasePrice || 0) > 0;
    const actorRole = String(afterData.addedByRole || '').toLowerCase();

    // Never fire LO alerts for properties added by the Loan Officer themselves
    if (actorRole !== 'buyer' && actorRole !== 'agent') return;

    const anyExceeds = evalA.level === 'exceeds' || evalB.level === 'exceeds';
    const prevAnyExceeds =
      beforeData?.safeFitStatus?.programA === 'exceeds' ||
      beforeData?.safeFitStatus?.programB === 'exceeds';

    const shouldAlert =
      (isNewProperty && effectivePrice > 0) ||
      offerPriceChanged ||
      (priceChanged && anyExceeds && !prevAnyExceeds);
    if (!shouldAlert) return;

    const progALabel = ws?.programA?.label || 'Program A';
    const progBLabel = ws?.programB?.label || 'Program B';
    const primaryEval = evalA.level === 'exceeds' ? evalA : evalB.level === 'exceeds' ? evalB : evalA;
    const primaryLabel = evalA.level === 'exceeds' ? progALabel : evalB.level === 'exceeds' ? progBLabel : progALabel;
    const fullAddr = [afterData.address, afterData.city, afterData.state, afterData.zip].filter(Boolean).join(', ');
    const priceDesc = hasOfferPrice
      ? `Offer ${fmtUsd(afterData.offerPrice)} (List ${fmtUsd(afterData.purchasePrice)})`
      : fmtUsd(afterData.purchasePrice);

    const reasons: string[] = [];
    if (primaryEval.cashShortfall > 0) {
      reasons.push(`Short ${fmtUsd(primaryEval.cashShortfall)} cash to close`);
    }
    if (primaryEval.reservesShortfall > 0) {
      reasons.push(`Short ${fmtUsd(primaryEval.reservesShortfall)} post-closing reserves`);
    }
    if (primaryEval.backEndDti > primaryEval.hardMaxDti) {
      reasons.push(`DTI ${primaryEval.backEndDti.toFixed(3)}% exceeds ${primaryEval.hardMaxDti.toFixed(1)}% max`);
    }

    let talkingPoint = offerPriceChanged
      ? `Saw you entered an offer price of ${fmtUsd(afterData.offerPrice)} on ${afterData.address} (List ${fmtUsd(afterData.purchasePrice)}). Want me to run an updated pre-approval letter or check if a seller credit beats a price cut?`
      : `Saw you added ${afterData.address} (${priceDesc}). Want me to verify the exact property taxes, Mello-Roos, and HOA so your numbers are dialed in?`;
    if (anyExceeds && primaryEval.cashShortfall > 0) {
      talkingPoint = `Saw ${afterData.address} (${priceDesc}). On ${primaryLabel}, it's about ${fmtUsd(primaryEval.cashShortfall)} short on estimated cash to close — want to look at a seller credit or lower down payment option?`;
    } else if (anyExceeds && primaryEval.backEndDti > primaryEval.hardMaxDti) {
      talkingPoint = `Saw ${afterData.address} (${priceDesc}). DTI is around ${primaryEval.backEndDti.toFixed(2)}% on ${primaryLabel} — want to explore a rate buydown or debt payoff strategy to bring it inside guidelines?`;
    } else if (anyExceeds && primaryEval.reservesShortfall > 0) {
      talkingPoint = `Saw ${afterData.address} (${priceDesc}). It's about ${fmtUsd(primaryEval.reservesShortfall)} short on required reserves — let's check if we have additional retirement/reserve accounts we can document.`;
    }

    const alertType = anyExceeds ? 'exceeds_limit' : 'property_added';
    const headline = anyExceeds
      ? `${afterData.address} (${priceDesc}) — Exceeds Limit`
      : offerPriceChanged
      ? `Offer Price Set on ${afterData.address}: ${priceDesc}`
      : `Added ${afterData.address} (${priceDesc})`;

    const summary = anyExceeds
      ? `${afterData.addedByName || 'Buyer'} (${actorRole.toUpperCase()}) ${isNewProperty ? 'added' : 'updated price on'} ${fullAddr}. Flagged on ${primaryLabel}: ${reasons.join(' · ')}.`
      : `${afterData.addedByName || 'Buyer'} (${actorRole.toUpperCase()}) added ${fullAddr} to their HomeSearch interest list.`;

    await dispatchLoActivityAlert({
      workspaceId: event.params.workspaceId,
      workspaceName: ws?.displayName || 'HomeSearch Buyer',
      crmContactId: ws?.crmContactId,
      alertType,
      headline,
      summary,
      talkingPoint,
      actorLabel: `${afterData.addedByName || 'Buyer'} (${actorRole.toUpperCase()})`,
      propertyId: event.params.propertyId,
      propertyAddress: fullAddr,
      metrics: [
        { label: 'Property', value: fullAddr },
        { label: 'Purchase Price', value: fmtUsd(afterData.purchasePrice) },
        { label: `${progALabel} PITIA / Cash`, value: `${fmtUsd(evalA.pitia)}/mo · ${fmtUsd(evalA.cashToClose)} (DTI ${evalA.backEndDti.toFixed(2)}%)` },
        { label: `${progBLabel} PITIA / Cash`, value: `${fmtUsd(evalB.pitia)}/mo · ${fmtUsd(evalB.cashToClose)} (DTI ${evalB.backEndDti.toFixed(2)}%)` },
      ],
    });
  }
);

/**
 * Trigger 3: Instant LO email alert when a Buyer or Agent requests a Pre-Approval Letter.
 */
export const notifyOnPreApprovalRequestCreated = onDocumentCreated(
  {
    document: 'preApprovalRequests/{requestId}',
    region: 'us-central1',
  },
  async (event) => {
    const req = event.data?.data();
    if (!req) return;
    const wsSnap = req.workspaceId
      ? await db.collection('buyerWorkspaces').doc(String(req.workspaceId)).get()
      : null;
    const ws = wsSnap?.exists ? wsSnap.data() : null;

    await dispatchLoActivityAlert({
      workspaceId: String(req.workspaceId || ''),
      workspaceName: String(req.workspaceName || ws?.displayName || 'HomeSearch Buyer'),
      crmContactId: ws?.crmContactId,
      alertType: 'preapproval_requested',
      headline: `Pre-Approval Letter Requested — ${req.propertyAddress || 'Property'}`,
      summary: `${req.requestedByName || 'Buyer'} (${String(req.requestedByRole || 'buyer').toUpperCase()}) requested a Pre-Approval Letter for ${req.propertyAddress} at ${fmtUsd(req.purchasePrice)} (${req.programLabel || 'Program ' + req.programKey}).${req.note ? `\nNote: ${req.note}` : ''}`,
      talkingPoint: `Got your Pre-Approval Letter request for ${req.propertyAddress} at ${fmtUsd(req.purchasePrice)}. I'm reviewing the final numbers now and will get your letter right over!`,
      actorLabel: `${req.requestedByName || 'Buyer'} (${String(req.requestedByRole || 'buyer').toUpperCase()})`,
      propertyId: req.propertyId,
      propertyAddress: req.propertyAddress,
      metrics: [
        { label: 'Property', value: String(req.propertyAddress || '') },
        { label: 'Offer / Purchase Price', value: fmtUsd(req.purchasePrice) },
        { label: 'Loan Program', value: String(req.programLabel || '') },
      ],
    });
  }
);

/**
 * Callable Function: Records when a real Buyer opens /homesearch/ (updates lastBuyerActiveAt)
 * and sends an LO Activity Alert if the buyer is returning after 7+ days of inactivity.
 */
export const recordBuyerPortalActivity = onCall(
  {
    region: 'us-central1',
    cors: true,
  },
  async (request) => {
    if (!request.auth?.token?.email) {
      throw new HttpsError('unauthenticated', 'Sign-in is required.');
    }
    const callerEmail = String(request.auth.token.email).toLowerCase();
    // Never count Loan Officer preview sessions as buyer activity
    if (OWNER_EMAILS.has(callerEmail)) {
      return { ok: true, skipped: 'owner' };
    }

    const workspaceId = String(request.data?.workspaceId || '').trim();
    if (!workspaceId) {
      throw new HttpsError('invalid-argument', 'workspaceId is required.');
    }

    const wsRef = db.collection('buyerWorkspaces').doc(workspaceId);
    const wsSnap = await wsRef.get();
    if (!wsSnap.exists) return { ok: false };
    const ws = wsSnap.data()!;

    const buyerEmails: string[] = Array.isArray(ws.buyerEmails) ? ws.buyerEmails : [];
    if (!buyerEmails.includes(callerEmail)) {
      return { ok: true, skipped: 'not_buyer' };
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const prevActiveMs = ws.lastBuyerActiveAt ? Date.parse(String(ws.lastBuyerActiveAt)) : 0;
    const prevAlertMs = ws.lastReturnAlertAt ? Date.parse(String(ws.lastReturnAlertAt)) : 0;
    const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;

    const updateFields: Record<string, any> = {
      lastBuyerActiveAt: nowIso,
      lastBuyerActiveEmail: callerEmail,
    };

    if (prevActiveMs > 0 && nowMs - prevActiveMs >= SEVEN_DAYS_MS && nowMs - prevAlertMs >= ONE_DAY_MS) {
      const daysAway = Math.floor((nowMs - prevActiveMs) / (24 * 60 * 60 * 1000));
      updateFields.lastReturnAlertAt = nowIso;
      await wsRef.set(updateFields, { merge: true });

      await dispatchLoActivityAlert({
        workspaceId,
        workspaceName: ws.displayName || 'HomeSearch Buyer',
        crmContactId: ws.crmContactId,
        alertType: 'buyer_returned',
        headline: `Back in HomeSearch after ${daysAway} days`,
        summary: `${ws.displayName || callerEmail} (${callerEmail}) just signed back into Insider HomeSearch after ${daysAway} days away.`,
        talkingPoint: `Hey! Just checking in — rates have moved a bit since we last looked. Seeing any new homes you want me to run updated numbers on?`,
        actorLabel: callerEmail,
        metrics: [
          { label: 'Buyer Email', value: callerEmail },
          { label: 'Days Since Last Visit', value: `${daysAway} days` },
        ],
      });
    } else {
      await wsRef.set(updateFields, { merge: true });
    }

    return { ok: true };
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

const STATE_TIMEZONE_MAP: Record<string, string> = {
  // Primary licensed states
  CA: 'America/Los_Angeles',
  WA: 'America/Los_Angeles',
  AZ: 'America/Phoenix', // Arizona does not observe DST
  UT: 'America/Denver',
  FL: 'America/New_York',
  // All other US states + DC
  AL: 'America/Chicago', AK: 'America/Anchorage', AR: 'America/Chicago', CO: 'America/Denver',
  CT: 'America/New_York', DE: 'America/New_York', DC: 'America/New_York', GA: 'America/New_York',
  HI: 'Pacific/Honolulu', ID: 'America/Boise', IL: 'America/Chicago', IN: 'America/Indiana/Indianapolis',
  IA: 'America/Chicago', KS: 'America/Chicago', KY: 'America/New_York', LA: 'America/Chicago',
  ME: 'America/New_York', MD: 'America/New_York', MA: 'America/New_York', MI: 'America/Detroit',
  MN: 'America/Chicago', MS: 'America/Chicago', MO: 'America/Chicago', MT: 'America/Denver',
  NE: 'America/Chicago', NV: 'America/Los_Angeles', NH: 'America/New_York', NJ: 'America/New_York',
  NM: 'America/Denver', NY: 'America/New_York', NC: 'America/New_York', ND: 'America/Chicago',
  OH: 'America/New_York', OK: 'America/Chicago', OR: 'America/Los_Angeles', PA: 'America/New_York',
  RI: 'America/New_York', SC: 'America/New_York', SD: 'America/Chicago', TN: 'America/Chicago',
  TX: 'America/Chicago', VT: 'America/New_York', VA: 'America/New_York', WV: 'America/New_York',
  WI: 'America/Chicago', WY: 'America/Denver',
};

function getTimeZoneForState(state?: string): string {
  const abbr = String(state || '').trim().toUpperCase();
  return STATE_TIMEZONE_MAP[abbr] || 'America/Los_Angeles';
}

function getTimeZoneOffsetMinutes(date: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = dtf.formatToParts(date);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const asUtc = Date.UTC(map.year, map.month - 1, map.day, map.hour, map.minute, map.second);
  return Math.round((asUtc - date.getTime()) / 60000);
}

const WEEKDAY_UTC_NUM: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};
const CANONICAL_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

/**
 * Compute next occurrence of a specific weekday (mon..sun) at HH:MM in the property's
 * local state timezone (automatically handling Daylight Saving Time & AZ no-DST).
 */
function nextWeekdayIso(dayKey: string, timeHHMM: string, timeZone = 'America/Los_Angeles'): string {
  const targetDay = WEEKDAY_UTC_NUM[dayKey] ?? 3; // default Wed
  const [hStr, mStr] = (timeHHMM || '08:00').split(':');
  const hour = Math.min(23, Math.max(0, Number(hStr) || 8));
  const minute = Math.min(59, Math.max(0, Number(mStr) || 0));

  // Determine today's calendar date in the property's local timezone
  const now = new Date();
  const localNowParts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const pMap: Record<string, number> = {};
  for (const p of localNowParts) {
    if (p.type !== 'literal') pMap[p.type] = Number(p.value);
  }
  const todayLocalDate = new Date(Date.UTC(pMap.year, pMap.month - 1, pMap.day));
  const currentDay = todayLocalDate.getUTCDay();
  const daysUntil = ((targetDay - currentDay + 7) % 7) || 7;
  todayLocalDate.setUTCDate(todayLocalDate.getUTCDate() + daysUntil);

  const y = todayLocalDate.getUTCFullYear();
  const m = todayLocalDate.getUTCMonth();
  const d = todayLocalDate.getUTCDate();

  // Convert local wall-clock (y, m, d, hour, minute) in timeZone to exact UTC timestamp
  const utcGuess = Date.UTC(y, m, d, hour, minute, 0);
  const offset1 = getTimeZoneOffsetMinutes(new Date(utcGuess), timeZone);
  let exactUtc = utcGuess - offset1 * 60000;
  // Second pass handles exact DST transition mornings cleanly
  const offset2 = getTimeZoneOffsetMinutes(new Date(exactUtc), timeZone);
  if (offset2 !== offset1) {
    exactUtc = utcGuess - offset2 * 60000;
  }
  return new Date(exactUtc).toISOString();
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
    const propertyTimeZone = getTimeZoneForState(prop.state);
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
        const eveningClock = dest.typicalDepartureTime || '17:30';

        // Resolve exact checked weekdays (backwards-compatible with legacy workdaysPerWeek)
        let activeDays: string[] = [];
        if (Array.isArray(dest.daysOfWeek) && dest.daysOfWeek.length > 0) {
          const set = new Set(dest.daysOfWeek.map((d: any) => String(d).toLowerCase()));
          activeDays = CANONICAL_DAYS.filter((k) => set.has(k));
        }
        if (activeDays.length === 0) {
          const legacyCount = Math.max(1, Math.min(7, Math.round(Number(dest.workdaysPerWeek) || 5)));
          activeDays = CANONICAL_DAYS.slice(0, legacyCount);
        }

        // Query Google Routes API in parallel for every checked day of the week
        const dayResults = await Promise.all(
          activeDays.map(async (dayKey) => {
            const pmIso = nextWeekdayIso(dayKey, eveningClock, propertyTimeZone);
            let am: { minutes: number; miles: number };
            let leaveHomeTime: string;

            if (morningMode === 'leave_at') {
              am = await queryGoogleRoute(
                apiKey,
                originAddress,
                dest.address,
                nextWeekdayIso(dayKey, morningClock, propertyTimeZone)
              );
              leaveHomeTime = morningClock;
            } else {
              // 2-pass traffic estimate for this exact weekday's morning rush
              const probeLeave = shiftHHMM(morningClock, -30);
              const firstPass = await queryGoogleRoute(
                apiKey,
                originAddress,
                dest.address,
                nextWeekdayIso(dayKey, probeLeave, propertyTimeZone)
              );
              const refinedLeave = shiftHHMM(morningClock, -Math.ceil(firstPass.minutes));
              am = await queryGoogleRoute(
                apiKey,
                originAddress,
                dest.address,
                nextWeekdayIso(dayKey, refinedLeave, propertyTimeZone)
              );
              leaveHomeTime = shiftHHMM(morningClock, -Math.ceil(am.minutes));
            }

            const pm = await queryGoogleRoute(apiKey, dest.address, originAddress, pmIso);
            return {
              dayKey,
              amMinutes: am.minutes,
              pmMinutes: pm.minutes,
              amMiles: am.miles,
              pmMiles: pm.miles,
              leaveHomeTime,
            };
          })
        );

        const dailyBreakdown: Record<string, { morningMinutes: number; eveningMinutes: number }> = {};
        let weeklyAmMinutes = 0;
        let weeklyPmMinutes = 0;
        let weeklyRoundTripMiles = 0;
        let maxAmMinutes = 0;

        for (const r of dayResults) {
          dailyBreakdown[r.dayKey] = {
            morningMinutes: r.amMinutes,
            eveningMinutes: r.pmMinutes,
          };
          weeklyAmMinutes += r.amMinutes;
          weeklyPmMinutes += r.pmMinutes;
          weeklyRoundTripMiles += r.amMiles + r.pmMiles;
          if (r.amMinutes > maxAmMinutes) maxAmMinutes = r.amMinutes;
        }

        const workdays = dayResults.length;
        const avgAmMinutes = round2(weeklyAmMinutes / workdays);
        const avgPmMinutes = round2(weeklyPmMinutes / workdays);
        const dailyRoundTripMinutes = round2((weeklyAmMinutes + weeklyPmMinutes) / workdays);
        const monthlyHours = round2(((weeklyAmMinutes + weeklyPmMinutes) * WEEKS_PER_MONTH) / 60);
        const avgOneWayMiles = round2(weeklyRoundTripMiles / (workdays * 2));
        const monthlyMiles = round2(weeklyRoundTripMiles * WEEKS_PER_MONTH);
        const recommendedLeaveHomeTime =
          morningMode === 'leave_at'
            ? morningClock
            : shiftHHMM(morningClock, -Math.ceil(avgAmMinutes));

        byDestination[dest.id] = {
          destinationId: dest.id,
          label: dest.label || dest.address,
          morningMinutes: avgAmMinutes,
          eveningMinutes: avgPmMinutes,
          distanceMiles: avgOneWayMiles,
          workdaysPerWeek: workdays,
          daysOfWeek: activeDays,
          dailyBreakdown,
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

/** Helper to check if a caller email has access to a HomeSearch workspace */
async function verifyWorkspaceAccess(callerEmail: string, ws: any): Promise<boolean> {
  const isOwner = OWNER_EMAILS.has(callerEmail);
  if (isOwner) return true;
  const staffSnap = await db.collection('staff').doc(callerEmail).get();
  const isStaff =
    staffSnap.exists &&
    staffSnap.data()?.active !== false &&
    Array.isArray(staffSnap.data()?.permissions) &&
    staffSnap.data()?.permissions.includes('homebuyer-portal');
  if (isStaff) return true;
  const buyerEmails: string[] = Array.isArray(ws.buyerEmails) ? ws.buyerEmails : [];
  if (buyerEmails.includes(callerEmail)) return true;
  if (ws.agentEmail && String(ws.agentEmail).toLowerCase() === callerEmail) return true;
  return false;
}

/** Free US Census Geocoder with Photon fallback to resolve rooftop lat/lng for hazard lookups */
async function geocodeAddressFree(fullAddress: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const censusUrl = `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(fullAddress)}&benchmark=Public_AR_Current&format=json`;
    const res = await fetch(censusUrl);
    if (res.ok) {
      const data: any = await res.json().catch(() => ({}));
      const match = data?.result?.addressMatches?.[0]?.coordinates;
      if (match && Number.isFinite(Number(match.y)) && Number.isFinite(Number(match.x))) {
        return { lat: Number(match.y), lng: Number(match.x) };
      }
    }
  } catch {
    // fall through to Photon
  }
  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(fullAddress)}&limit=1&lang=en`;
    const res = await fetch(photonUrl);
    if (res.ok) {
      const data: any = await res.json().catch(() => ({}));
      const coords = data?.features?.[0]?.geometry?.coordinates;
      if (Array.isArray(coords) && Number.isFinite(coords[1]) && Number.isFinite(coords[0])) {
        return { lat: Number(coords[1]), lng: Number(coords[0]) };
      }
    }
  } catch {
    // non-fatal
  }
  return null;
}

/**
 * Free public ArcGIS hazard lookup:
 *  - CAL FIRE FHSZ (fhsz24_5) for California wildfire severity (Very High / High / Moderate / None)
 *  - FEMA NFHL (MapServer/28) for nationwide flood zones (A/AE/V/VE = flood insurance required)
 */
async function lookupPropertyHazards(
  fullAddress: string,
  state: string,
  lat: number,
  lng: number,
  nowIso: string
) {
  const isCalifornia = (state || '').trim().toUpperCase() === 'CA';
  const geomParam = `${lng},${lat}`;

  const femaUrl = `https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28/query?where=1%3D1&geometry=${encodeURIComponent(geomParam)}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=FLD_ZONE,ZONE_SUBTY,SFHA_TF&returnGeometry=false&f=json`;
  const calFireUrl = `https://services1.arcgis.com/jUJYIo9tSA7EHvfZ/arcgis/rest/services/fhsz24_5/FeatureServer/0/query?where=1%3D1&geometry=${encodeURIComponent(geomParam)}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=FHSZ_Description,FHSZ_7Class,SRA22_2&returnGeometry=false&f=json`;

  const [femaRes, fireRes] = await Promise.all([
    fetch(femaUrl).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    isCalifornia
      ? fetch(calFireUrl).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      : Promise.resolve(null),
  ]);

  // Parse FEMA NFHL
  let floodZone: string | undefined;
  let floodZoneSubtype: string | undefined;
  let floodInsuranceRequired = false;
  const femaAttrs = femaRes?.features?.[0]?.attributes;
  if (femaAttrs) {
    floodZone = String(femaAttrs.FLD_ZONE || '').trim() || undefined;
    floodZoneSubtype = String(femaAttrs.ZONE_SUBTY || '').trim() || undefined;
    const sfha = String(femaAttrs.SFHA_TF || '').trim().toUpperCase();
    floodInsuranceRequired =
      sfha === 'T' || Boolean(floodZone && /^(A|AE|AH|AO|AR|A99|V|VE)\b/i.test(floodZone));
  }

  // Parse CAL FIRE FHSZ (CA only)
  let wildfireZone: 'Very High' | 'High' | 'Moderate' | 'None' | 'Unknown' | undefined;
  let wildfireLabel: string | undefined;
  if (isCalifornia) {
    if (fireRes && Array.isArray(fireRes.features)) {
      if (fireRes.features.length > 0) {
        // Pick highest severity if multiple polygons intersect
        const rank = (desc: string) =>
          /very\s*high/i.test(desc) ? 3 : /high/i.test(desc) ? 2 : /moderate/i.test(desc) ? 1 : 0;
        let best = fireRes.features[0].attributes || {};
        for (const f of fireRes.features) {
          const a = f.attributes || {};
          if (rank(String(a.FHSZ_Description || a.FHSZ_7Class || '')) > rank(String(best.FHSZ_Description || best.FHSZ_7Class || ''))) {
            best = a;
          }
        }
        const desc = String(best.FHSZ_Description || '').trim();
        const cls7 = String(best.FHSZ_7Class || '').trim();
        if (/very\s*high/i.test(desc) || /very\s*high/i.test(cls7)) wildfireZone = 'Very High';
        else if (/high/i.test(desc) || /high/i.test(cls7)) wildfireZone = 'High';
        else if (/moderate/i.test(desc) || /moderate/i.test(cls7)) wildfireZone = 'Moderate';
        else wildfireZone = 'None';
        wildfireLabel = cls7 || desc || undefined;
      } else {
        wildfireZone = 'None';
        wildfireLabel = 'Outside Mapped Fire Hazard Zone';
      }
    } else {
      wildfireZone = 'Unknown';
    }
  }

  const profile: Record<string, any> = {
    addressKey: fullAddress,
    checkedAt: nowIso,
    lat,
    lng,
    floodInsuranceRequired,
  };
  if (wildfireZone) profile.wildfireZone = wildfireZone;
  if (wildfireLabel) profile.wildfireLabel = wildfireLabel;
  if (floodZone) profile.floodZone = floodZone;
  if (floodZoneSubtype) profile.floodZoneSubtype = floodZoneSubtype;
  if (floodInsuranceRequired) profile.estimatedAnnualFloodInsurance = 1800;

  return profile;
}

/**
 * Callable Function: Fetches and caches:
 *  1. Google Street View Static thumbnails (480x270 JPEG) for each shortlisted property (fetched once per address).
 *  2. Free CAL FIRE FHSZ (Wildfire) & FEMA NFHL (Flood) hazard profiles (fetched once per address).
 *  3. Google Maps Static overview map (640x320 @2x JPEG) plotting all shortlisted homes (blue 1,2,3)
 *     and commute destinations (gold A,B,C), cached by address fingerprint.
 */
export const fetchWorkspaceVisuals = onCall(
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
    const forceRefresh = Boolean(request.data?.forceRefresh);
    if (!workspaceId) {
      throw new HttpsError('invalid-argument', 'workspaceId is required.');
    }

    const wsRef = db.collection('buyerWorkspaces').doc(workspaceId);
    const [wsSnap, propsSnap] = await Promise.all([
      wsRef.get(),
      wsRef.collection('properties').orderBy('createdAt', 'desc').get(),
    ]);
    if (!wsSnap.exists) {
      throw new HttpsError('not-found', 'Workspace not found.');
    }
    const ws = wsSnap.data()!;
    const allowed = await verifyWorkspaceAccess(callerEmail, ws);
    if (!allowed) {
      throw new HttpsError('permission-denied', 'You do not have access to this HomeSearch workspace.');
    }

    const apiKey = (googleMapsApiKey.value() || '').trim();
    if (!apiKey) {
      throw new HttpsError('failed-precondition', 'GOOGLE_MAPS_API_KEY secret is not configured.');
    }

    const nowIso = new Date().toISOString();
    const warnings: string[] = [];
    let streetViewUpdated = 0;
    let streetViewDenied = false;
    let staticMapDenied = false;
    let mapUpdated = false;

    const props = propsSnap.docs.map((d) => ({ id: d.id, ref: d.ref, data: d.data() }));

    // 1. Fetch Street View thumbnails (with automatic Google Static Map satellite lot fallback when Street View is unavailable)
    for (const item of props) {
      const p = item.data;
      const fullAddress = [p.address, p.city, p.state, p.zip].filter(Boolean).join(', ').trim();
      if (!fullAddress) continue;

      const alreadyCached =
        !forceRefresh &&
        p.streetViewAddressKey === fullAddress &&
        (Boolean(p.streetViewImage) || (p.streetViewStatus === 'unavailable' && Boolean(p.satelliteAttempted)));
      if (alreadyCached) continue;

      try {
        const metaRes = await fetch(
          `https://maps.googleapis.com/maps/api/streetview/metadata?location=${encodeURIComponent(fullAddress)}&source=outdoor&key=${encodeURIComponent(apiKey)}`
        );
        const meta: any = await metaRes.json().catch(() => ({}));

        if (meta.status === 'REQUEST_DENIED') {
          streetViewDenied = true;
          warnings.push('Street View Static API is not enabled on GOOGLE_MAPS_API_KEY yet.');
        }

        let savedStreetView = false;
        if (meta.status === 'OK') {
          const imgRes = await fetch(
            `https://maps.googleapis.com/maps/api/streetview?size=480x270&location=${encodeURIComponent(fullAddress)}&fov=80&pitch=5&source=outdoor&key=${encodeURIComponent(apiKey)}`
          );
          if (imgRes.ok) {
            const buf = Buffer.from(await imgRes.arrayBuffer());
            const dataUrl = `data:image/jpeg;base64,${buf.toString('base64')}`;
            const updatePayload: Record<string, any> = {
              streetViewImage: dataUrl,
              streetViewAddressKey: fullAddress,
              streetViewStatus: 'ok',
              satelliteAttempted: false,
            };
            if (typeof meta.location?.lat === 'number' && typeof meta.location?.lng === 'number') {
              updatePayload.lat = meta.location.lat;
              updatePayload.lng = meta.location.lng;
            }
            await item.ref.set(updatePayload, { merge: true });
            item.data = { ...p, ...updatePayload };
            streetViewUpdated += 1;
            savedStreetView = true;
          } else if (imgRes.status === 403) {
            streetViewDenied = true;
            warnings.push('Street View Static API returned 403 — check API restrictions on your Google Maps key.');
          }
        }

        // Fallback: When outdoor Street View is unavailable (e.g., gated street / new cul-de-sac),
        // fetch a zoomed-in Google Static Map satellite/hybrid aerial thumbnail of the lot!
        if (!savedStreetView) {
          const loc =
            typeof p.lat === 'number' && typeof p.lng === 'number'
              ? `${p.lat},${p.lng}`
              : fullAddress;
          const satUrl = `https://maps.googleapis.com/maps/api/staticmap?center=${encodeURIComponent(loc)}&zoom=19&size=480x270&scale=2&format=jpg&maptype=hybrid&markers=${encodeURIComponent(`color:0x0468E9|${loc}`)}&key=${encodeURIComponent(apiKey)}`;
          const satRes = await fetch(satUrl);
          if (satRes.ok) {
            const buf = Buffer.from(await satRes.arrayBuffer());
            const dataUrl = `data:image/jpeg;base64,${buf.toString('base64')}`;
            const satPayload = {
              streetViewImage: dataUrl,
              streetViewAddressKey: fullAddress,
              streetViewStatus: 'satellite',
              satelliteAttempted: true,
            };
            await item.ref.set(satPayload, { merge: true });
            item.data = { ...p, ...satPayload };
            streetViewUpdated += 1;
          } else {
            if (satRes.status === 403) {
              staticMapDenied = true;
            }
            await item.ref.set(
              {
                streetViewAddressKey: fullAddress,
                streetViewStatus: 'unavailable',
                satelliteAttempted: true,
              },
              { merge: true }
            );
          }
        }
      } catch (err: any) {
        logger.warn('Property thumbnail lookup failed', { address: fullAddress, error: err?.message });
      }
    }

    // 1b. Fetch & cache free CAL FIRE Wildfire + FEMA Flood hazard profiles (once per address)
    let hazardsUpdated = 0;
    for (const item of props) {
      const p = item.data;
      const fullAddress = [p.address, p.city, p.state, p.zip].filter(Boolean).join(', ').trim();
      if (!fullAddress) continue;

      const hazardCached = !forceRefresh && p.hazardProfile?.addressKey === fullAddress;
      if (hazardCached) continue;

      try {
        let lat = typeof p.lat === 'number' ? p.lat : undefined;
        let lng = typeof p.lng === 'number' ? p.lng : undefined;
        if (lat === undefined || lng === undefined) {
          const geo = await geocodeAddressFree(fullAddress);
          if (geo) {
            lat = geo.lat;
            lng = geo.lng;
          }
        }
        if (lat !== undefined && lng !== undefined) {
          const hazardProfile = await lookupPropertyHazards(fullAddress, p.state || '', lat, lng, nowIso);
          const patch: Record<string, any> = { hazardProfile, lat, lng };
          await item.ref.set(patch, { merge: true });
          item.data = { ...p, ...patch };
          hazardsUpdated += 1;
        }
      } catch (err: any) {
        logger.warn('Property hazard lookup failed', { address: fullAddress, error: err?.message });
      }
    }

    // 2. Build & cache Google Static Map with numbered home pins (1,2,3) and commute pins (A,B,C)
    const pins: Array<{
      label: string;
      kind: 'property' | 'commute';
      refId: string;
      title: string;
      subtitle?: string;
      address: string;
    }> = [];

    const markerParams: string[] = [];
    props.slice(0, 9).forEach((item, idx) => {
      const p = item.data;
      const fullAddress = [p.address, p.city, p.state, p.zip].filter(Boolean).join(', ').trim();
      if (!fullAddress) return;
      const label = String(idx + 1);
      pins.push({
        label,
        kind: 'property',
        refId: item.id,
        title: p.address || fullAddress,
        subtitle: p.purchasePrice ? `$${Math.round(Number(p.purchasePrice)).toLocaleString('en-US')}` : undefined,
        address: fullAddress,
      });
      const loc =
        typeof p.lat === 'number' && typeof p.lng === 'number'
          ? `${p.lat},${p.lng}`
          : fullAddress;
      markerParams.push(`markers=${encodeURIComponent(`color:0x0468E9|label:${label}|${loc}`)}`);
    });

    const destinations: any[] = Array.isArray(ws.commuteDestinations) ? ws.commuteDestinations : [];
    const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    destinations.slice(0, 6).forEach((d, idx) => {
      const addr = String(d?.address || '').trim();
      if (!addr) return;
      const label = alpha[idx] || 'W';
      pins.push({
        label,
        kind: 'commute',
        refId: d.id || `dest_${idx}`,
        title: d.label || 'Commute Stop',
        subtitle: d.workdaysPerWeek ? `${d.workdaysPerWeek}d/wk` : undefined,
        address: addr,
      });
      markerParams.push(`markers=${encodeURIComponent(`color:0xD97706|label:${label}|${addr}`)}`);
    });

    const mapHash = pins.map((pin) => `${pin.kind}:${pin.label}:${pin.address}`).join('|');

    if (pins.length > 0 && (forceRefresh || ws.mapPreview?.hash !== mapHash || !ws.mapPreview?.imageDataUrl)) {
      try {
        const singleZoom = pins.length === 1 ? '&zoom=14' : '';
        const mapUrl = `https://maps.googleapis.com/maps/api/staticmap?size=640x320&scale=2&format=jpg&maptype=roadmap${singleZoom}&${markerParams.join('&')}&key=${encodeURIComponent(apiKey)}`;
        const mapRes = await fetch(mapUrl);
        if (mapRes.ok) {
          const buf = Buffer.from(await mapRes.arrayBuffer());
          const imageDataUrl = `data:image/jpeg;base64,${buf.toString('base64')}`;
          await wsRef.set(
            {
              mapPreview: {
                imageDataUrl,
                hash: mapHash,
                pins,
                updatedAt: nowIso,
              },
            },
            { merge: true }
          );
          mapUpdated = true;
        } else {
          const errText = await mapRes.text().catch(() => '');
          if (mapRes.status === 403) {
            staticMapDenied = true;
            warnings.push('Maps Static API is not enabled on GOOGLE_MAPS_API_KEY yet.');
          } else {
            warnings.push(`Maps Static API returned ${mapRes.status}: ${errText.slice(0, 140)}`);
          }
        }
      } catch (err: any) {
        logger.warn('Static Map generation failed', { error: err?.message });
      }
    }

    return {
      ok: true,
      streetViewUpdated,
      mapUpdated,
      streetViewDenied,
      staticMapDenied,
      warnings,
    };
  }
);
