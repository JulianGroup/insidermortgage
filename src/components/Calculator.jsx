"use client";
import React, { useState, useEffect, useMemo } from 'react';
import { NumericFormat } from 'react-number-format';
import CalculatorCompareModal from './CalculatorCompareModal';
import CalculatorEmailModal from './CalculatorEmailModal';
import './Calculator.css';

const SAVED_SCENARIOS_KEY = 'im_iac_saved_scenarios_v1';

const PROGRAM_OPTIONS = [
  { value: 'Conventional', prefix: 'Conv' },
  { value: 'FHA', prefix: 'FHA' },
  { value: 'VA', prefix: 'VA' },
  { value: 'Bank Statement', prefix: 'BkStmt' },
  { value: 'DSCR', prefix: 'DSCR' }
];

const PROGRAM_PREFIX_MAP = Object.fromEntries(
  PROGRAM_OPTIONS.map((p) => [p.value, p.prefix])
);

const FHA_UFMIP_PCT = 1.75;
const FHA_LOAN_THRESHOLD = 726200;

/**
 * Official HUD/FHA Annual MIP Table (Mortgagee Letter 2023-05)
 * Returns annual MIP percentage (e.g., 0.55 for 0.55%)
 */
function getFhaAnnualMipPct(baseLoanAmount, ltvPct, loanTermYears) {
  const highBalance = baseLoanAmount > FHA_LOAN_THRESHOLD;
  if (loanTermYears <= 15) {
    if (!highBalance) {
      return ltvPct <= 90 ? 0.15 : 0.40;
    }
    if (ltvPct <= 78) return 0.15;
    if (ltvPct <= 90) return 0.40;
    return 0.65;
  }
  // Term > 15 years
  if (!highBalance) {
    return ltvPct <= 95 ? 0.50 : 0.55;
  }
  return ltvPct <= 95 ? 0.70 : 0.75;
}

/**
 * Standard VA Funding Fee Purchase Table
 */
function getVaFundingFeePct(downPaymentPct, isExempt, firstTimeUse) {
  if (isExempt) return 0;
  if (downPaymentPct >= 10) return 1.25;
  if (downPaymentPct >= 5) return 1.50;
  return firstTimeUse ? 2.15 : 3.30;
}

const formatCurrency = (val) => {
  if (isNaN(val) || val === Infinity || val === -Infinity) return 'N/A';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0
  }).format(val);
};

const formatNumber = (val, decimals = 2) => {
  if (isNaN(val) || val === Infinity || val === -Infinity) return 'N/A';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(val);
};

const formatRateShort = (val) => {
  const num = Number(val || 0);
  if (isNaN(num)) return '0%';
  return `${num.toFixed(3).replace(/\.?0+$/, '')}%`;
};

const formatShortDate = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  } catch {
    return '';
  }
};

const calculatePI = (principal, annualRate, years) => {
  const monthlyRate = (annualRate || 0) / 100 / 12;
  const numberOfPayments = (years || 0) * 12;
  if (monthlyRate === 0) return principal / (numberOfPayments || 1);
  return (
    (principal * monthlyRate * Math.pow(1 + monthlyRate, numberOfPayments)) /
    (Math.pow(1 + monthlyRate, numberOfPayments) - 1)
  );
};

const computeScenarioMetrics = (inp) => {
  const program = inp.program || 'Conventional';
  const homePrice = Number(inp.homePrice) || 0;
  const downPaymentPct = Number(inp.downPaymentPct) || 0;
  const interestRate = Number(inp.interestRate) || 0;
  const loanTerm = Number(inp.loanTerm) || 30;
  const propertyTax = Number(inp.propertyTax) || 0;
  const homeInsurance = Number(inp.homeInsurance) || 0;
  const monthlyHoa = Number(inp.monthlyHoa) || 0;
  const closingCosts = Number(inp.closingCosts) || 0;
  const lenderCredits = Number(inp.lenderCredits) || 0;
  const monthlyRent = Number(inp.monthlyRent) || 0;
  const miRatePct = program === 'VA' ? 0 : Math.max(0, Number(inp.miRatePct) || 0);

  const downPaymentAmount = homePrice * (downPaymentPct / 100);
  const baseLoanAmount = Math.max(0, homePrice - downPaymentAmount);
  const ltvPct = homePrice > 0 ? (baseLoanAmount / homePrice) * 100 : 0;

  // Upfront fee logic (FHA UFMIP 1.75% or VA Funding Fee)
  let upfrontFeePct = 0;
  let upfrontFeeAmount = 0;
  let upfrontFeeFinanced = false;
  let upfrontFeeLabel = '';

  if (program === 'FHA') {
    upfrontFeePct = FHA_UFMIP_PCT;
    upfrontFeeAmount = baseLoanAmount * (FHA_UFMIP_PCT / 100);
    upfrontFeeFinanced = inp.fhaUfmipMode !== 'upfront';
    upfrontFeeLabel = 'FHA Upfront MIP (1.75%)';
  } else if (program === 'VA') {
    const isExempt = Boolean(inp.vaExempt);
    const firstTimeUse = inp.vaFirstTimeUse !== false;
    upfrontFeePct = getVaFundingFeePct(downPaymentPct, isExempt, firstTimeUse);
    upfrontFeeAmount = baseLoanAmount * (upfrontFeePct / 100);
    upfrontFeeFinanced = inp.vaFeeMode !== 'upfront';
    upfrontFeeLabel = isExempt
      ? 'VA Funding Fee (Exempt — 0%)'
      : `VA Funding Fee (${upfrontFeePct}%)`;
  }

  const financedUpfrontFee = upfrontFeeFinanced ? upfrontFeeAmount : 0;
  const paidUpfrontFee = !upfrontFeeFinanced ? upfrontFeeAmount : 0;
  const totalLoanAmount = baseLoanAmount + financedUpfrontFee;

  const principalInterest = calculatePI(totalLoanAmount, interestRate, loanTerm);
  // Monthly MI is based on base loan amount
  const monthlyMI = (baseLoanAmount * (miRatePct / 100)) / 12;
  const monthlyTax = propertyTax / 12;
  const monthlyInsurance = homeInsurance / 12;
  const totalPayment =
    principalInterest + monthlyMI + monthlyTax + monthlyInsurance + monthlyHoa;
  const estimatedCashToClose = Math.max(
    0,
    downPaymentAmount + closingCosts + paidUpfrontFee - lenderCredits
  );
  const dscrRatio = totalPayment > 0 ? monthlyRent / totalPayment : 0;

  return {
    downPaymentAmount,
    baseLoanAmount,
    loanAmount: totalLoanAmount,
    ltvPct,
    miRatePct,
    monthlyMI,
    upfrontFeePct,
    upfrontFeeAmount,
    upfrontFeeFinanced,
    upfrontFeeLabel,
    paidUpfrontFee,
    principalInterest,
    monthlyTax,
    monthlyInsurance,
    totalPayment,
    estimatedCashToClose,
    dscrRatio
  };
};

const buildDefaultScenarioName = (program, loanAmt, rate, downPct) => {
  const prefix = PROGRAM_PREFIX_MAP[program] || 'Conv';
  const downFormatted = Number(downPct || 0).toFixed(1).replace(/\.0$/, '');
  return `${prefix} ${formatCurrency(loanAmt)} · ${formatRateShort(rate)} · ${downFormatted}% Down`;
};

const buildShareUrlForInputs = (inp) => {
  if (typeof window === 'undefined') return '';
  const pathname = window.location.pathname.endsWith('/')
    ? window.location.pathname
    : `${window.location.pathname}/`;
  const originPath = `${window.location.origin}${pathname}`;
  try {
    const payload = {
      t: inp.activeTab === 'dscr' ? 'dscr' : 'standard',
      pr: inp.program || 'Conventional',
      p: inp.homePrice,
      d: inp.downPaymentPct,
      r: inp.interestRate,
      mi: inp.miRatePct || 0,
      y: inp.loanTerm,
      tx: Math.round(inp.propertyTax),
      ins: Math.round(inp.homeInsurance),
      hoa: inp.monthlyHoa || 0,
      cc: inp.closingCosts || 0,
      lc: inp.lenderCredits || 0,
      ...(inp.program === 'FHA' ? { fhaMode: inp.fhaUfmipMode || 'finance' } : {}),
      ...(inp.program === 'VA'
        ? {
            vaEx: Boolean(inp.vaExempt),
            vaFirst: inp.vaFirstTimeUse !== false,
            vaMode: inp.vaFeeMode || 'finance'
          }
        : {}),
      ...(inp.activeTab === 'dscr' ? { rent: inp.monthlyRent || 0 } : {})
    };
    const utf8 = unescape(encodeURIComponent(JSON.stringify(payload)));
    const b64url = window
      .btoa(utf8)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    return `${originPath}?s=${b64url}`;
  } catch {
    return originPath;
  }
};

const Calculator = () => {
  const [activeTab, setActiveTab] = useState('standard');

  // Program & Core Loan State
  const [program, setProgram] = useState('Conventional');
  const [homePrice, setHomePrice] = useState(500000);
  const [downPaymentPct, setDownPaymentPct] = useState(20);
  const [interestRate, setInterestRate] = useState(6.5);
  const [miRatePct, setMiRatePct] = useState(0);
  const [manualMi, setManualMi] = useState(false);
  const [showFhaTable, setShowFhaTable] = useState(false);
  const [loanTerm, setLoanTerm] = useState(30);

  // FHA / VA Specific State
  const [fhaUfmipMode, setFhaUfmipMode] = useState('finance'); // 'finance' | 'upfront'
  const [vaExempt, setVaExempt] = useState(false);
  const [vaFirstTimeUse, setVaFirstTimeUse] = useState(true);
  const [vaFeeMode, setVaFeeMode] = useState('finance'); // 'finance' | 'upfront'

  // Tax, Insurance, HOA, Closing Costs & Lender Credits State
  const [propertyTax, setPropertyTax] = useState(500000 * 0.0125);
  const [homeInsurance, setHomeInsurance] = useState(500000 * 0.0035);
  const [monthlyHoa, setMonthlyHoa] = useState(0);
  const [closingCosts, setClosingCosts] = useState(0);
  const [lenderCredits, setLenderCredits] = useState(0);

  // Flags to know if the user manually overrode tax/insurance defaults
  const [manualTax, setManualTax] = useState(false);
  const [manualIns, setManualIns] = useState(false);

  // Auto-calculate tax/insurance defaults if user hasn't manually overridden them
  useEffect(() => {
    if (!manualTax) setPropertyTax(homePrice * 0.0125);
    if (!manualIns) setHomeInsurance(homePrice * 0.0035);
  }, [homePrice, manualTax, manualIns]);

  // Auto-calculate FHA annual MIP from HUD ML 2023-05 table when FHA is selected (unless manually overridden)
  useEffect(() => {
    if (program === 'FHA' && !manualMi) {
      const baseLoan = Math.max(0, homePrice - homePrice * (downPaymentPct / 100));
      const ltv = homePrice > 0 ? (baseLoan / homePrice) * 100 : 0;
      setMiRatePct(getFhaAnnualMipPct(baseLoan, ltv, loanTerm));
    } else if (program === 'VA') {
      setMiRatePct(0);
    }
  }, [program, homePrice, downPaymentPct, loanTerm, manualMi]);

  // DSCR State
  const [monthlyRent, setMonthlyRent] = useState(3500);

  // Utility (What's Missing) State
  const [solveFor, setSolveFor] = useState('payment');
  const [uPrincipal, setUPrincipal] = useState(300000);
  const [uRate, setURate] = useState(6.5);
  const [uTerm, setUTerm] = useState(360);
  const [uPayment, setUPayment] = useState(1896.2);
  const [copied, setCopied] = useState(false);

  // Saved Scenarios (localStorage), Editable Default Name, Compare & Email Modals
  const [savedScenarios, setSavedScenarios] = useState([]);
  const [scenarioNameInput, setScenarioNameInput] = useState(
    buildDefaultScenarioName('Conventional', 400000, 6.5, 20)
  );
  const [nameDirty, setNameDirty] = useState(false);
  const [activeSavedId, setActiveSavedId] = useState(null);
  const [saveFeedback, setSaveFeedback] = useState(false);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [isEmailOpen, setIsEmailOpen] = useState(false);

  // Load saved scenarios from localStorage + hydrate from ?s=... share link if present
  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const raw = window.localStorage.getItem(SAVED_SCENARIOS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSavedScenarios(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }

    try {
      const params = new URLSearchParams(window.location.search);
      const sParam = params.get('s');
      if (sParam) {
        const cleaned = sParam.replace(/\s+/g, '');
        const b64 = cleaned.replace(/-/g, '+').replace(/_/g, '/');
        const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
        const decoded = JSON.parse(decodeURIComponent(escape(window.atob(padded))));
        if (decoded && typeof decoded === 'object') {
          if (decoded.t === 'dscr' || decoded.t === 'standard') setActiveTab(decoded.t);
          if (decoded.pr && PROGRAM_PREFIX_MAP[decoded.pr]) setProgram(decoded.pr);
          if (typeof decoded.p === 'number') setHomePrice(decoded.p);
          if (typeof decoded.d === 'number') setDownPaymentPct(decoded.d);
          if (typeof decoded.r === 'number') setInterestRate(decoded.r);
          if (typeof decoded.mi === 'number') {
            setManualMi(true);
            setMiRatePct(decoded.mi);
          }
          if (typeof decoded.y === 'number') setLoanTerm(decoded.y);
          if (typeof decoded.tx === 'number') {
            setManualTax(true);
            setPropertyTax(decoded.tx);
          }
          if (typeof decoded.ins === 'number') {
            setManualIns(true);
            setHomeInsurance(decoded.ins);
          }
          if (typeof decoded.hoa === 'number') setMonthlyHoa(decoded.hoa);
          if (typeof decoded.cc === 'number') setClosingCosts(decoded.cc);
          if (typeof decoded.lc === 'number') setLenderCredits(decoded.lc);
          if (decoded.fhaMode === 'upfront' || decoded.fhaMode === 'finance') {
            setFhaUfmipMode(decoded.fhaMode);
          }
          if (typeof decoded.vaEx === 'boolean') setVaExempt(decoded.vaEx);
          if (typeof decoded.vaFirst === 'boolean') setVaFirstTimeUse(decoded.vaFirst);
          if (decoded.vaMode === 'upfront' || decoded.vaMode === 'finance') {
            setVaFeeMode(decoded.vaMode);
          }
          if (typeof decoded.rent === 'number') setMonthlyRent(decoded.rent);
        }
      }
    } catch {
      // ignore invalid share URL param
    }
  }, []);

  const parseInput = (val) => {
    const num = Number(val);
    return isNaN(num) ? 0 : num;
  };

  const handleProgramChange = (nextProgram) => {
    setProgram(nextProgram);
    setActiveSavedId(null);
    setManualMi(false);
    setShowFhaTable(false);
    if (nextProgram === 'DSCR') {
      setActiveTab('dscr');
      setMiRatePct(0);
    } else if (nextProgram === 'VA') {
      setMiRatePct(0);
    } else if (nextProgram === 'FHA') {
      const baseLoan = Math.max(0, homePrice - homePrice * (downPaymentPct / 100));
      const ltv = homePrice > 0 ? (baseLoan / homePrice) * 100 : 0;
      setMiRatePct(getFhaAnnualMipPct(baseLoan, ltv, loanTerm));
    } else {
      setMiRatePct(0);
    }
  };

  // --- Current Scenario Inputs & Metrics ---
  const currentInputs = useMemo(
    () => ({
      activeTab: activeTab === 'dscr' ? 'dscr' : 'standard',
      program,
      homePrice,
      downPaymentPct,
      interestRate,
      miRatePct: program === 'VA' ? 0 : miRatePct || 0,
      loanTerm,
      fhaUfmipMode,
      vaExempt,
      vaFirstTimeUse,
      vaFeeMode,
      propertyTax,
      homeInsurance,
      monthlyHoa: monthlyHoa || 0,
      closingCosts: closingCosts || 0,
      lenderCredits: lenderCredits || 0,
      monthlyRent
    }),
    [
      activeTab,
      program,
      homePrice,
      downPaymentPct,
      interestRate,
      miRatePct,
      loanTerm,
      fhaUfmipMode,
      vaExempt,
      vaFirstTimeUse,
      vaFeeMode,
      propertyTax,
      homeInsurance,
      monthlyHoa,
      closingCosts,
      lenderCredits,
      monthlyRent
    ]
  );

  const currentMetrics = useMemo(() => computeScenarioMetrics(currentInputs), [currentInputs]);

  const {
    downPaymentAmount,
    baseLoanAmount,
    loanAmount,
    ltvPct,
    monthlyMI,
    upfrontFeeAmount,
    upfrontFeeFinanced,
    upfrontFeeLabel,
    paidUpfrontFee,
    principalInterest,
    monthlyTax,
    monthlyInsurance,
    totalPayment,
    estimatedCashToClose,
    dscrRatio
  } = currentMetrics;

  const safeHoa = monthlyHoa || 0;
  const safeClosingCosts = closingCosts || 0;
  const safeLenderCredits = lenderCredits || 0;
  const effectiveTaxRate = homePrice > 0 ? (propertyTax / homePrice) * 100 : 0;

  const defaultScenarioName = useMemo(
    () => buildDefaultScenarioName(program, loanAmount, interestRate, downPaymentPct),
    [program, loanAmount, interestRate, downPaymentPct]
  );

  // Keep editable Scenario Name synced with auto-generated default until user edits it
  useEffect(() => {
    if (!nameDirty) {
      setScenarioNameInput(defaultScenarioName);
    }
  }, [defaultScenarioName, nameDirty]);

  const persistScenarios = (nextList) => {
    setSavedScenarios(nextList);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SAVED_SCENARIOS_KEY, JSON.stringify(nextList));
      } catch {
        // ignore storage quota errors
      }
    }
  };

  const handleSaveScenario = () => {
    const finalName = scenarioNameInput.trim() || defaultScenarioName;
    const nowIso = new Date().toISOString();
    const newEntry = {
      id: `sc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: finalName,
      savedAt: nowIso,
      inputs: { ...currentInputs }
    };
    const nextList = [newEntry, ...savedScenarios].slice(0, 12);
    persistScenarios(nextList);
    setActiveSavedId(newEntry.id);
    setSaveFeedback(true);
    setTimeout(() => setSaveFeedback(false), 2200);
  };

  const handleLoadScenario = (scenarioItem) => {
    const inp = scenarioItem.inputs;
    if (!inp) return;
    setActiveTab(inp.activeTab === 'dscr' ? 'dscr' : 'standard');
    setProgram(inp.program || 'Conventional');
    setHomePrice(inp.homePrice ?? 500000);
    setDownPaymentPct(inp.downPaymentPct ?? 20);
    setInterestRate(inp.interestRate ?? 6.5);
    setManualMi(true);
    setMiRatePct(inp.miRatePct ?? 0);
    setLoanTerm(inp.loanTerm ?? 30);
    setFhaUfmipMode(inp.fhaUfmipMode || 'finance');
    setVaExempt(Boolean(inp.vaExempt));
    setVaFirstTimeUse(inp.vaFirstTimeUse !== false);
    setVaFeeMode(inp.vaFeeMode || 'finance');
    setManualTax(true);
    setPropertyTax(inp.propertyTax ?? 6250);
    setManualIns(true);
    setHomeInsurance(inp.homeInsurance ?? 1750);
    setMonthlyHoa(inp.monthlyHoa ?? 0);
    setClosingCosts(inp.closingCosts ?? 0);
    setLenderCredits(inp.lenderCredits ?? 0);
    if (typeof inp.monthlyRent === 'number') setMonthlyRent(inp.monthlyRent);
    setActiveSavedId(scenarioItem.rawId || scenarioItem.id || null);
    if (scenarioItem.name) {
      setScenarioNameInput(scenarioItem.name);
      setNameDirty(true);
    } else {
      setNameDirty(false);
    }
  };

  const handleDeleteSavedScenario = (e, id) => {
    e.stopPropagation();
    const nextList = savedScenarios.filter((s) => s.id !== id);
    persistScenarios(nextList);
    if (activeSavedId === id) setActiveSavedId(null);
  };

  const comparableScenarios = useMemo(() => {
    const items = [];
    const currentSnap = JSON.stringify(currentInputs);

    const savedItems = savedScenarios.map((sc) => ({
      id: `saved:${sc.id}`,
      rawId: sc.id,
      name: sc.name,
      savedAt: sc.savedAt || null,
      sourceLabel: sc.savedAt ? `Saved ${formatShortDate(sc.savedAt)}` : 'Saved on Device',
      inputs: { program: 'Conventional', miRatePct: 0, ...sc.inputs },
      metrics: computeScenarioMetrics({ program: 'Conventional', miRatePct: 0, ...sc.inputs })
    }));

    const matchesExisting = savedItems.some(
      (item) => JSON.stringify(item.inputs) === currentSnap
    );

    if (!matchesExisting) {
      items.push({
        id: 'current',
        name: scenarioNameInput.trim() || defaultScenarioName,
        savedAt: new Date().toISOString(),
        sourceLabel: 'Current',
        inputs: currentInputs,
        metrics: currentMetrics
      });
    }

    items.push(...savedItems);
    return items;
  }, [currentInputs, currentMetrics, savedScenarios, scenarioNameInput, defaultScenarioName]);

  // --- Calculation Logic: Utility (What's Missing) ---
  let solvedPrincipal = uPrincipal;
  let solvedRate = uRate;
  let solvedTerm = uTerm;
  let solvedPayment = uPayment;

  if (activeTab === 'utility') {
    const safePrincipal = uPrincipal || 0;
    const safeRate = uRate || 0;
    const safeTerm = uTerm || 1;
    const safePayment = uPayment || 0;

    try {
      if (solveFor === 'payment') {
        const i = safeRate / 100 / 12;
        solvedPayment =
          i === 0
            ? safePrincipal / safeTerm
            : (safePrincipal * (i * Math.pow(1 + i, safeTerm))) / (Math.pow(1 + i, safeTerm) - 1);
      } else if (solveFor === 'principal') {
        const i = safeRate / 100 / 12;
        solvedPrincipal =
          i === 0
            ? safePayment * safeTerm
            : (safePayment * (Math.pow(1 + i, safeTerm) - 1)) / (i * Math.pow(1 + i, safeTerm));
      } else if (solveFor === 'term') {
        const i = safeRate / 100 / 12;
        if (i === 0) {
          solvedTerm = safePrincipal / (safePayment || 1);
        } else {
          const val = 1 - (i * safePrincipal) / safePayment;
          solvedTerm = val <= 0 ? NaN : -Math.log(val) / Math.log(1 + i);
        }
      } else if (solveFor === 'rate') {
        let low = 0.0;
        let high = 100.0;
        let guessRate = 0;
        for (let iter = 0; iter < 100; iter++) {
          guessRate = (low + high) / 2;
          const i = guessRate / 100 / 12;
          const pmt =
            (safePrincipal * (i * Math.pow(1 + i, safeTerm))) / (Math.pow(1 + i, safeTerm) - 1);
          if (pmt > safePayment) high = guessRate;
          else low = guessRate;
        }
        solvedRate = guessRate;
      }
    } catch (e) {
      console.error('Calculation Error', e);
    }
  }

  // --- Copy to Clipboard Logic ---
  const handleCopy = async () => {
    let text = `Insider Mortgage\n\n`;

    if (activeTab !== 'utility') {
      text += `Scenario: ${scenarioNameInput.trim() || defaultScenarioName}\n`;
      text += `Date: ${formatShortDate(new Date().toISOString())}\n`;
      text += `Program: ${program}\n`;
      text += `Property Value: ${formatCurrency(homePrice)}\n`;
      text += `Down Payment (${downPaymentPct}%): ${formatCurrency(downPaymentAmount)}\n`;
      if (upfrontFeeFinanced && upfrontFeeAmount > 0) {
        text += `Base Loan Amount: ${formatCurrency(baseLoanAmount)}\n`;
        text += `${upfrontFeeLabel} (Financed): ${formatCurrency(upfrontFeeAmount)}\n`;
        text += `Total Financed Loan Amount: ${formatCurrency(loanAmount)}\n`;
      } else {
        text += `Loan Amount: ${formatCurrency(loanAmount)}\n`;
      }
      text += `Interest Rate: ${interestRate}%\n`;
      text += `Term: ${loanTerm} Years\n\n`;
      text += `--- Monthly Payment Breakdown ---\n`;
      text += `Principal & Interest: ${formatCurrency(principalInterest)}\n`;
      if (monthlyMI > 0) {
        text += `Mortgage Insurance (${formatNumber(currentMetrics.miRatePct, 2)}%): ${formatCurrency(monthlyMI)}\n`;
      }
      text += `Property Taxes: ${formatCurrency(monthlyTax)}\n`;
      text += `Homeowners Insurance: ${formatCurrency(monthlyInsurance)}\n`;
      if (safeHoa > 0) text += `HOA Fees: ${formatCurrency(safeHoa)}\n`;
      text += `Total Monthly Payment: ${formatCurrency(totalPayment)}\n\n`;
      text += `--- Cash to Close Summary ---\n`;
      text += `Down Payment: ${formatCurrency(downPaymentAmount)}\n`;
      text += `Closing Costs: ${formatCurrency(safeClosingCosts)}\n`;
      if (paidUpfrontFee > 0) {
        text += `${upfrontFeeLabel} (Paid Upfront): ${formatCurrency(paidUpfrontFee)}\n`;
      }
      text += `Lender Credits: -${formatCurrency(safeLenderCredits)}\n`;
      text += `Estimated Cash to Close: ${formatCurrency(estimatedCashToClose)}\n`;

      if (activeTab === 'dscr') {
        text += `\n--- Cash Flow Analysis ---\n`;
        text += `Expected Rent: ${formatCurrency(monthlyRent)}\n`;
        text += `DSCR Ratio: ${formatNumber(dscrRatio, 2)}\n`;
      }
    } else {
      text += `--- Utility Calculator Results ---\n`;
      text += `Monthly Payment: ${formatCurrency(solveFor === 'payment' ? solvedPayment : uPayment)}\n`;
      text += `Loan Amount: ${formatCurrency(solveFor === 'principal' ? solvedPrincipal : uPrincipal)}\n`;
      text += `Interest Rate: ${formatNumber(solveFor === 'rate' ? solvedRate : uRate, 3)}%\n`;
      text += `Term (Months): ${formatNumber(solveFor === 'term' ? solvedTerm : uTerm, 0)}\n`;
    }

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text: ', err);
    }
  };

  return (
    <section className="section calculator-section" id="calculator">
      <div className="container">
        <div className="solutions-header">
          <h1>Interactive Active Calculator</h1>
          <p>
            Compare Conventional, FHA, VA, Bank Statement, and DSCR scenarios — including mortgage
            insurance, closing costs, and lender credits — or use the Utility Calculator to solve
            for a missing variable.
          </p>
        </div>

        <div className="calc-tabs">
          <button
            className={`calc-tab ${activeTab === 'standard' ? 'active' : ''}`}
            onClick={() => setActiveTab('standard')}
          >
            Standard Purchase
          </button>
          <button
            className={`calc-tab ${activeTab === 'dscr' ? 'active' : ''}`}
            onClick={() => setActiveTab('dscr')}
          >
            DSCR / Investment
          </button>
          <button
            className={`calc-tab ${activeTab === 'utility' ? 'active' : ''}`}
            onClick={() => setActiveTab('utility')}
          >
            Utility Calculator
          </button>
        </div>

        <div className="calc-grid">
          <div className="calc-form">
            <div className="calc-inputs">
              {/* --- STANDARD & DSCR TAB INPUTS --- */}
              {activeTab !== 'utility' && (
                <>
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label" htmlFor="calc-program-select">
                      Loan Program
                    </label>
                    <select
                      id="calc-program-select"
                      className="form-select"
                      value={program}
                      onChange={(e) => handleProgramChange(e.target.value)}
                    >
                      {PROGRAM_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.value}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Property Value ($)</label>
                    <NumericFormat
                      value={homePrice}
                      onValueChange={(values) => {
                        setHomePrice(values.floatValue || 0);
                        setActiveSavedId(null);
                      }}
                      thousandSeparator={true}
                      className="form-input"
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Down Payment (%)</label>
                    <input
                      type="number"
                      step="0.5"
                      className="form-input"
                      value={downPaymentPct}
                      onChange={(e) => {
                        setDownPaymentPct(parseInput(e.target.value));
                        setActiveSavedId(null);
                      }}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Interest Rate (%)</label>
                    <input
                      type="number"
                      step="0.125"
                      className="form-input"
                      value={interestRate}
                      onChange={(e) => {
                        setInterestRate(parseInput(e.target.value));
                        setActiveSavedId(null);
                      }}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">
                      Mortgage Insurance (%){' '}
                      {program === 'FHA' && (
                        <button
                          type="button"
                          className="calc-inline-link-btn"
                          onClick={() => setShowFhaTable((prev) => !prev)}
                        >
                          {showFhaTable ? 'Hide FHA Table' : 'View FHA Table'}
                        </button>
                      )}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="form-input"
                      value={program === 'VA' ? 0 : miRatePct}
                      disabled={program === 'VA'}
                      onChange={(e) => {
                        setManualMi(true);
                        setMiRatePct(Math.max(0, parseInput(e.target.value)));
                        setActiveSavedId(null);
                      }}
                    />
                    {program === 'FHA' && (
                      <div className="calc-field-hint">
                        Auto-set from HUD/FHA MIP table (LTV {formatNumber(ltvPct, 1)}%,{' '}
                        {loanTerm} yr).{' '}
                        {manualMi && (
                          <button
                            type="button"
                            className="calc-inline-link-btn"
                            onClick={() => setManualMi(false)}
                          >
                            Reset to FHA table
                          </button>
                        )}
                      </div>
                    )}
                    {program === 'VA' && (
                      <div className="calc-field-hint">
                        VA loans have no monthly mortgage insurance (0.00%).
                      </div>
                    )}
                  </div>

                  {/* Expandable FHA Annual MIP Reference Table */}
                  {program === 'FHA' && showFhaTable && (
                    <div className="calc-program-box" style={{ gridColumn: '1 / -1' }}>
                      <div className="calc-program-box-title">
                        HUD / FHA Annual MIP Table (Mortgagee Letter 2023-05)
                      </div>
                      <div className="calc-fha-table-wrap">
                        <table className="calc-fha-table">
                          <thead>
                            <tr>
                              <th>Term</th>
                              <th>Base Loan Amount</th>
                              <th>LTV</th>
                              <th>Annual MIP</th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td>&gt; 15 Years</td>
                              <td>&le; $726,200</td>
                              <td>&le; 95% / &gt; 95%</td>
                              <td>0.50% / 0.55%</td>
                            </tr>
                            <tr>
                              <td>&gt; 15 Years</td>
                              <td>&gt; $726,200</td>
                              <td>&le; 95% / &gt; 95%</td>
                              <td>0.70% / 0.75%</td>
                            </tr>
                            <tr>
                              <td>&le; 15 Years</td>
                              <td>&le; $726,200</td>
                              <td>&le; 90% / &gt; 90%</td>
                              <td>0.15% / 0.40%</td>
                            </tr>
                            <tr>
                              <td>&le; 15 Years</td>
                              <td>&gt; $726,200</td>
                              <td>&le; 78% / 78–90% / &gt; 90%</td>
                              <td>0.15% / 0.40% / 0.65%</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* FHA Upfront MIP (1.75%) Handling */}
                  {program === 'FHA' && (
                    <div className="calc-program-box" style={{ gridColumn: '1 / -1' }}>
                      <div className="calc-program-box-title">
                        FHA Upfront MIP (1.75% = {formatCurrency(upfrontFeeAmount)})
                      </div>
                      <div className="calc-radio-row">
                        <label className="calc-radio-pill">
                          <input
                            type="radio"
                            name="fhaUfmipMode"
                            checked={fhaUfmipMode === 'finance'}
                            onChange={() => {
                              setFhaUfmipMode('finance');
                              setActiveSavedId(null);
                            }}
                          />
                          <span>Finance into Loan Amount (most common)</span>
                        </label>
                        <label className="calc-radio-pill">
                          <input
                            type="radio"
                            name="fhaUfmipMode"
                            checked={fhaUfmipMode === 'upfront'}
                            onChange={() => {
                              setFhaUfmipMode('upfront');
                              setActiveSavedId(null);
                            }}
                          />
                          <span>Pay Upfront at Closing</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* VA Funding Fee Exemption + Explanation */}
                  {program === 'VA' && (
                    <div className="calc-program-box" style={{ gridColumn: '1 / -1' }}>
                      <div className="calc-program-box-title">VA Funding Fee &amp; Exemption</div>
                      <div className="calc-radio-row" style={{ marginBottom: '0.65rem' }}>
                        <label className="calc-radio-pill">
                          <input
                            type="radio"
                            name="vaExempt"
                            checked={!vaExempt}
                            onChange={() => {
                              setVaExempt(false);
                              setActiveSavedId(null);
                            }}
                          />
                          <span>Not Exempt (Standard VA Funding Fee)</span>
                        </label>
                        <label className="calc-radio-pill">
                          <input
                            type="radio"
                            name="vaExempt"
                            checked={vaExempt}
                            onChange={() => {
                              setVaExempt(true);
                              setActiveSavedId(null);
                            }}
                          />
                          <span>Exempt from VA Funding Fee (0%)</span>
                        </label>
                      </div>

                      {!vaExempt && (
                        <div className="calc-va-subcontrols">
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label" style={{ fontSize: '0.82rem' }}>
                              VA Benefit Usage
                            </label>
                            <select
                              className="form-select"
                              value={vaFirstTimeUse ? 'first' : 'subsequent'}
                              onChange={(e) => {
                                setVaFirstTimeUse(e.target.value === 'first');
                                setActiveSavedId(null);
                              }}
                            >
                              <option value="first">First-Time VA Loan Use</option>
                              <option value="subsequent">Subsequent VA Loan Use</option>
                            </select>
                          </div>
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="form-label" style={{ fontSize: '0.82rem' }}>
                              VA Funding Fee ({formatCurrency(upfrontFeeAmount)})
                            </label>
                            <select
                              className="form-select"
                              value={vaFeeMode}
                              onChange={(e) => {
                                setVaFeeMode(e.target.value);
                                setActiveSavedId(null);
                              }}
                            >
                              <option value="finance">Finance into Loan Amount</option>
                              <option value="upfront">Pay Upfront at Closing</option>
                            </select>
                          </div>
                        </div>
                      )}

                      <div className="calc-va-exempt-note">
                        <strong>When is a Veteran Exempt from the VA Funding Fee?</strong>
                        <ul>
                          <li>
                            Receiving VA compensation for a <strong>service-connected disability</strong>{' '}
                            (or eligible to receive it, but receiving retirement or active-duty pay
                            instead).
                          </li>
                          <li>
                            <strong>Surviving spouse</strong> of a veteran who died in service or
                            from a service-connected disability.
                          </li>
                          <li>
                            Active-duty service member who has received the{' '}
                            <strong>Purple Heart</strong> (with documentation provided on or before
                            closing).
                          </li>
                          <li>
                            Has a proposed or memorandum VA disability rating establishing
                            eligibility prior to loan closing.
                          </li>
                        </ul>
                      </div>
                    </div>
                  )}

                  <div className="form-group">
                    <label className="form-label">Loan Term (Years)</label>
                    <select
                      className="form-select"
                      value={loanTerm}
                      onChange={(e) => {
                        setLoanTerm(parseInput(e.target.value));
                        setActiveSavedId(null);
                      }}
                    >
                      <option value={30}>30 Years</option>
                      <option value={20}>20 Years</option>
                      <option value={15}>15 Years</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Annual Property Tax ($)</label>
                    <NumericFormat
                      value={propertyTax}
                      onValueChange={(values) => {
                        setManualTax(true);
                        setPropertyTax(values.floatValue || 0);
                        setActiveSavedId(null);
                      }}
                      thousandSeparator={true}
                      className="form-input"
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Annual Insurance ($)</label>
                    <NumericFormat
                      value={homeInsurance}
                      onValueChange={(values) => {
                        setManualIns(true);
                        setHomeInsurance(values.floatValue || 0);
                        setActiveSavedId(null);
                      }}
                      thousandSeparator={true}
                      className="form-input"
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Monthly HOA Fees ($)</label>
                    <NumericFormat
                      value={monthlyHoa}
                      onValueChange={(values) => {
                        setMonthlyHoa(values.floatValue || 0);
                        setActiveSavedId(null);
                      }}
                      thousandSeparator={true}
                      className="form-input"
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Closing Costs ($)</label>
                    <NumericFormat
                      value={closingCosts}
                      onValueChange={(values) => {
                        setClosingCosts(values.floatValue || 0);
                        setActiveSavedId(null);
                      }}
                      thousandSeparator={true}
                      allowNegative={false}
                      prefix="$"
                      className="form-input"
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Lender Credits ($)</label>
                    <NumericFormat
                      value={lenderCredits}
                      onValueChange={(values) => {
                        setLenderCredits(values.floatValue || 0);
                        setActiveSavedId(null);
                      }}
                      thousandSeparator={true}
                      allowNegative={false}
                      prefix="$"
                      className="form-input"
                    />
                  </div>

                  {activeTab === 'dscr' && (
                    <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                      <label className="form-label">Expected Monthly Gross Rent ($)</label>
                      <NumericFormat
                        value={monthlyRent}
                        onValueChange={(values) => {
                          setMonthlyRent(values.floatValue || 0);
                          setActiveSavedId(null);
                        }}
                        thousandSeparator={true}
                        className="form-input"
                      />
                    </div>
                  )}
                </>
              )}

              {/* --- UTILITY CALCULATOR INPUTS --- */}
              {activeTab === 'utility' && (
                <>
                  <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Solve For</label>
                    <select
                      className="form-select"
                      value={solveFor}
                      onChange={(e) => setSolveFor(e.target.value)}
                    >
                      <option value="payment">Monthly Payment</option>
                      <option value="principal">Loan Amount (Principal)</option>
                      <option value="term">Term (Months)</option>
                      <option value="rate">Interest Rate</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Loan Amount ($)</label>
                    <NumericFormat
                      value={solveFor === 'principal' ? solvedPrincipal : uPrincipal}
                      onValueChange={(values) => setUPrincipal(values.floatValue || 0)}
                      thousandSeparator={true}
                      decimalScale={2}
                      className="form-input"
                      disabled={solveFor === 'principal'}
                      style={
                        solveFor === 'principal'
                          ? {
                              backgroundColor: 'var(--bg-color)',
                              borderColor: 'var(--secondary)',
                              color: 'var(--secondary)',
                              fontWeight: 'bold'
                            }
                          : {}
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Interest Rate (%)</label>
                    <input
                      type="number"
                      step="0.001"
                      className="form-input"
                      value={solveFor === 'rate' ? solvedRate.toFixed(3) : uRate}
                      onChange={(e) => setURate(parseInput(e.target.value))}
                      disabled={solveFor === 'rate'}
                      style={
                        solveFor === 'rate'
                          ? {
                              backgroundColor: 'var(--bg-color)',
                              borderColor: 'var(--secondary)',
                              color: 'var(--secondary)',
                              fontWeight: 'bold'
                            }
                          : {}
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Term (Months)</label>
                    <input
                      type="number"
                      className="form-input"
                      value={
                        solveFor === 'term'
                          ? isNaN(solvedTerm)
                            ? 0
                            : solvedTerm.toFixed(1)
                          : uTerm
                      }
                      onChange={(e) => setUTerm(parseInput(e.target.value))}
                      disabled={solveFor === 'term'}
                      style={
                        solveFor === 'term'
                          ? {
                              backgroundColor: 'var(--bg-color)',
                              borderColor: 'var(--secondary)',
                              color: 'var(--secondary)',
                              fontWeight: 'bold'
                            }
                          : {}
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Monthly Payment ($)</label>
                    <NumericFormat
                      value={solveFor === 'payment' ? solvedPayment : uPayment}
                      onValueChange={(values) => setUPayment(values.floatValue || 0)}
                      thousandSeparator={true}
                      decimalScale={2}
                      className="form-input"
                      disabled={solveFor === 'payment'}
                      style={
                        solveFor === 'payment'
                          ? {
                              backgroundColor: 'var(--bg-color)',
                              borderColor: 'var(--secondary)',
                              color: 'var(--secondary)',
                              fontWeight: 'bold'
                            }
                          : {}
                      }
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="calc-results" style={{ position: 'relative' }}>
            <button
              onClick={handleCopy}
              style={{
                position: 'absolute',
                top: '1.5rem',
                right: '2rem',
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: 'white',
                padding: '0.4rem 0.8rem',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                transition: 'all 0.2s ease'
              }}
              onMouseOver={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.2)')}
              onMouseOut={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
            >
              {copied ? '✅ Copied!' : '📋 Copy Results'}
            </button>

            {activeTab !== 'utility' ? (
              <>
                <div className="calc-results-program-pill">{program}</div>
                <h2
                  style={{
                    color: 'white',
                    fontSize: 'clamp(1.5rem, 3vw, 2rem)',
                    marginBottom: '1.25rem',
                    paddingRight: '100px',
                  }}
                >
                  {activeTab === 'standard' ? 'Payment Breakdown' : 'Cash Flow Analysis'}
                </h2>
                {upfrontFeeFinanced && upfrontFeeAmount > 0 ? (
                  <>
                    <div className="result-item">
                      <span>Base Loan Amount</span>
                      <span>{formatCurrency(baseLoanAmount)}</span>
                    </div>
                    <div className="result-item">
                      <span>{upfrontFeeLabel} (Financed)</span>
                      <span>+{formatCurrency(upfrontFeeAmount)}</span>
                    </div>
                    <div className="result-item">
                      <span style={{ fontWeight: 700 }}>Total Loan Amount</span>
                      <span style={{ fontWeight: 700 }}>{formatCurrency(loanAmount)}</span>
                    </div>
                  </>
                ) : (
                  <div className="result-item">
                    <span>Loan Amount</span>
                    <span>{formatCurrency(loanAmount)}</span>
                  </div>
                )}
                <div className="result-item">
                  <span>Principal &amp; Interest</span>
                  <span>{formatCurrency(principalInterest)}</span>
                </div>
                {monthlyMI > 0 && (
                  <div className="result-item">
                    <span>
                      Mortgage Insurance ({formatNumber(currentMetrics.miRatePct, 2)}%)
                    </span>
                    <span>{formatCurrency(monthlyMI)}</span>
                  </div>
                )}
                <div className="result-item">
                  <span>Property Taxes ({formatNumber(effectiveTaxRate, 2)}%)</span>
                  <span>{formatCurrency(monthlyTax)}</span>
                </div>
                <div className="result-item">
                  <span>Homeowners Insurance</span>
                  <span>{formatCurrency(monthlyInsurance)}</span>
                </div>
                {safeHoa > 0 && (
                  <div className="result-item">
                    <span>HOA Fees</span>
                    <span>{formatCurrency(safeHoa)}</span>
                  </div>
                )}
                <div className="result-item total">
                  <span>Total Monthly Payment</span>
                  <span>{formatCurrency(totalPayment)}</span>
                </div>

                {/* Cash to Close Breakdown */}
                <div className="calc-cash-to-close-block">
                  <div className="calc-cash-to-close-heading">Estimated Cash to Close</div>
                  <div className="result-item result-item--compact">
                    <span>Down Payment ({downPaymentPct}%)</span>
                    <span>{formatCurrency(downPaymentAmount)}</span>
                  </div>
                  <div className="result-item result-item--compact">
                    <span>Closing Costs</span>
                    <span>{formatCurrency(safeClosingCosts)}</span>
                  </div>
                  {paidUpfrontFee > 0 && (
                    <div className="result-item result-item--compact">
                      <span>{upfrontFeeLabel}</span>
                      <span>{formatCurrency(paidUpfrontFee)}</span>
                    </div>
                  )}
                  {safeLenderCredits > 0 && (
                    <div className="result-item result-item--compact">
                      <span>Lender Credits</span>
                      <span style={{ color: '#6EE7B7', fontWeight: 600 }}>
                        -{formatCurrency(safeLenderCredits)}
                      </span>
                    </div>
                  )}
                  <div className="result-item result-item--compact result-item--cash-total">
                    <span>Estimated Cash to Close</span>
                    <span>{formatCurrency(estimatedCashToClose)}</span>
                  </div>
                </div>

                {activeTab === 'dscr' && (
                  <>
                    <div className="result-item" style={{ marginTop: '0.75rem' }}>
                      <span>Expected Rent</span>
                      <span>{formatCurrency(monthlyRent)}</span>
                    </div>
                    <div className={`dscr-alert ${dscrRatio >= 1 ? 'dscr-good' : 'dscr-bad'}`}>
                      DSCR Ratio: {formatNumber(dscrRatio, 2)}
                      {dscrRatio >= 1.2
                        ? ' (Excellent)'
                        : dscrRatio >= 1
                        ? ' (Qualifies)'
                        : ' (Needs Higher Rent or Down Payment)'}
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                <h2
                  style={{
                    color: 'white',
                    fontSize: 'clamp(1.5rem, 3vw, 2rem)',
                    marginBottom: '1.5rem',
                    paddingRight: '100px',
                  }}
                >
                  Utility Solution
                </h2>
                <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
                  Select the variable you want to solve for in the dropdown.
                </p>
                <div
                  className="result-item total"
                  style={{ borderTop: 'none', marginTop: 0, paddingTop: 0 }}
                >
                  <span style={{ fontSize: '1.1rem' }}>
                    {solveFor === 'payment' && 'Calculated Payment'}
                    {solveFor === 'principal' && 'Calculated Loan Amount'}
                    {solveFor === 'rate' && 'Calculated Interest Rate'}
                    {solveFor === 'term' && 'Calculated Term'}
                  </span>
                  <span>
                    {solveFor === 'payment' && formatCurrency(solvedPayment)}
                    {solveFor === 'principal' && formatCurrency(solvedPrincipal)}
                    {solveFor === 'rate' && `${formatNumber(solvedRate, 3)}%`}
                    {solveFor === 'term' &&
                      (isNaN(solvedTerm) ? 'N/A' : `${formatNumber(solvedTerm, 0)} mos`)}
                  </span>
                </div>

                <div
                  style={{
                    marginTop: '1.5rem',
                    borderTop: '1px solid rgba(255,255,255,0.1)',
                    paddingTop: '1rem'
                  }}
                >
                  <div className="result-item">
                    <span>Monthly Payment</span>
                    <span>
                      {formatCurrency(solveFor === 'payment' ? solvedPayment : uPayment)}
                    </span>
                  </div>
                  <div className="result-item">
                    <span>Loan Amount</span>
                    <span>
                      {formatCurrency(solveFor === 'principal' ? solvedPrincipal : uPrincipal)}
                    </span>
                  </div>
                  <div className="result-item">
                    <span>Interest Rate</span>
                    <span>
                      {formatNumber(solveFor === 'rate' ? solvedRate : uRate, 3)}%
                    </span>
                  </div>
                  <div className="result-item">
                    <span>Term (Months)</span>
                    <span>
                      {formatNumber(solveFor === 'term' ? solvedTerm : uTerm, 0)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Save, Compare & Email Scenarios Toolbar (Standard & DSCR tabs) */}
        {activeTab !== 'utility' && (
          <div className="calc-scenarios-bar">
            <div className="calc-scenarios-bar-header">
              <div>
                <div className="calc-scenarios-kicker">Save, Compare &amp; Share</div>
                <p className="calc-scenarios-notice">
                  Scenarios are saved in your browser&apos;s <strong>local storage</strong> on this
                  device along with the <strong>date saved</strong> (since interest rates change
                  daily). You can share or back them up anytime by emailing your scenarios to
                  yourself or directly to Team Insider.
                </p>
              </div>
            </div>

            <div className="calc-scenarios-controls">
              <div className="calc-scenario-name-wrap">
                <div className="calc-scenario-name-label-row">
                  <label className="calc-scenario-name-label" htmlFor="calc-scenario-name-input">
                    Scenario Name (edit or add a street name to the end)
                  </label>
                  {nameDirty && (
                    <button
                      type="button"
                      className="calc-inline-link-btn"
                      onClick={() => {
                        setNameDirty(false);
                        setScenarioNameInput(defaultScenarioName);
                      }}
                    >
                      Reset to default
                    </button>
                  )}
                </div>
                <input
                  id="calc-scenario-name-input"
                  type="text"
                  className="form-input"
                  value={scenarioNameInput}
                  onChange={(e) => {
                    setNameDirty(true);
                    setScenarioNameInput(e.target.value);
                  }}
                />
              </div>

              <div className="calc-scenarios-buttons">
                <button
                  type="button"
                  className="calc-action-btn calc-action-btn--save"
                  onClick={handleSaveScenario}
                >
                  {saveFeedback ? '✓ Saved on Device!' : '💾 Save Scenario'}
                </button>
                <button
                  type="button"
                  className="calc-action-btn calc-action-btn--compare"
                  onClick={() => setIsCompareOpen(true)}
                >
                  ⚖️ Compare Scenarios
                  {savedScenarios.length > 0 && (
                    <span className="calc-count-badge">{savedScenarios.length}</span>
                  )}
                </button>
                <button
                  type="button"
                  className="calc-action-btn calc-action-btn--email"
                  onClick={() => setIsEmailOpen(true)}
                >
                  ✉️ Email Scenarios
                </button>
              </div>
            </div>

            {savedScenarios.length > 0 && (
              <div className="calc-saved-list">
                <div className="calc-saved-list-label">
                  Saved Scenarios on this Device (click to load):
                </div>
                <div className="calc-saved-pills">
                  {savedScenarios.map((sc) => {
                    const isActive = activeSavedId === sc.id;
                    const savedDateLabel = formatShortDate(sc.savedAt);
                    return (
                      <div
                        key={sc.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleLoadScenario(sc)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleLoadScenario(sc);
                          }
                        }}
                        className={`calc-saved-pill ${isActive ? 'is-active' : ''}`}
                      >
                        <span>{sc.name}</span>
                        {savedDateLabel && (
                          <span className="calc-saved-pill-date">{savedDateLabel}</span>
                        )}
                        <button
                          type="button"
                          className="calc-saved-pill-delete"
                          onClick={(e) => handleDeleteSavedScenario(e, sc.id)}
                          aria-label={`Delete saved scenario ${sc.name}`}
                          title="Remove from this device"
                        >
                          &times;
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <CalculatorCompareModal
        isOpen={isCompareOpen}
        onClose={() => setIsCompareOpen(false)}
        availableScenarios={comparableScenarios}
        onLoadScenario={handleLoadScenario}
        onOpenEmail={() => setIsEmailOpen(true)}
      />

      <CalculatorEmailModal
        isOpen={isEmailOpen}
        onClose={() => setIsEmailOpen(false)}
        scenarioOptions={comparableScenarios}
        buildShareUrl={buildShareUrlForInputs}
      />
    </section>
  );
};

export default Calculator;
