"use client";
import React, { useState, useMemo, useEffect, useRef } from 'react';
import './SelfEmployed.css';
import CurrencyInput from '../components/CurrencyInput';
import RelatedInsights from '../components/blog/RelatedInsights';
import WeightedAverageCompareModal from '../components/WeightedAverageCompareModal';

const STORAGE_KEY_ROWS = 'insider_mortgage_wa_rows_v1';
const STORAGE_KEY_HELOC = 'insider_mortgage_wa_rate_v2';
const STORAGE_KEY_LOAN_TYPE = 'insider_mortgage_wa_loan_type_v1';
const STORAGE_KEY_SAVED_SCENARIOS = 'insider_mortgage_wa_saved_scenarios_v1';
const STORAGE_KEY_USER_EMAIL = 'insider_mortgage_wa_user_email_v1';

const SAMPLE_ROWS = [
  { id: 1, description: 'First Mortgage', rate: '6.5', payment: '2500', balance: '400000', payoff: false },
  { id: 2, description: 'Auto Loan', rate: '8.2', payment: '650', balance: '35000', payoff: true },
  { id: 3, description: 'Credit Card', rate: '22.9', payment: '400', balance: '12000', payoff: true }
];

const DEFAULT_HELOC_RATE = '7.375';
const DEFAULT_FIXED_RATE = '7.75';
const DEFAULT_FIXED_1ST_RATE = '6.5';
const VALID_LOAN_TYPES = ['heloc', 'fixed', 'fixed-1st'];

export default function WeightedAverage() {
  const [rows, setRows] = useState(SAMPLE_ROWS);
  const [loanType, setLoanType] = useState('heloc'); // 'heloc' | 'fixed' | 'fixed-1st'
  const [helocRate, setHelocRate] = useState(DEFAULT_HELOC_RATE);
  const [isHydrated, setIsHydrated] = useState(false);
  const [scenarioName, setScenarioName] = useState('');
  const [savedScenarios, setSavedScenarios] = useState([]);
  const [activeScenarioId, setActiveScenarioId] = useState(null);
  const [isSavePanelOpen, setIsSavePanelOpen] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(false);
  const [lastSavedName, setLastSavedName] = useState('');
  const scenarioNameInputRef = useRef(null);
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [otherEmails, setOtherEmails] = useState('');
  const [preparedFor, setPreparedFor] = useState('');
  const [shareWithTeam, setShareWithTeam] = useState(false);
  const [emailNote, setEmailNote] = useState('');
  const [emailHoneypot, setEmailHoneypot] = useState('');
  const [emailSending, setEmailSending] = useState(false);
  const [emailStatus, setEmailStatus] = useState(null);

  // Load saved scenarios, user email, optional shared ?s= URL state, and last entries on mount
  useEffect(() => {
    try {
      const savedEmail = window.localStorage.getItem(STORAGE_KEY_USER_EMAIL);
      if (savedEmail) {
        setUserEmail(savedEmail);
      }
      const savedListRaw = window.localStorage.getItem(STORAGE_KEY_SAVED_SCENARIOS);
      if (savedListRaw) {
        const parsedList = JSON.parse(savedListRaw);
        if (Array.isArray(parsedList)) {
          setSavedScenarios(parsedList);
        }
      }

      const params = new URLSearchParams(window.location.search);
      const encoded = params.get('s');
      let loadedFromUrl = false;
      if (encoded) {
        try {
          const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
          const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
          const rawStr = window.atob(padded);
          const decodedJson = decodeURIComponent(escape(rawStr));
          const parsedUrl = JSON.parse(decodedJson);
          if (parsedUrl && Array.isArray(parsedUrl.rows) && parsedUrl.rows.length > 0) {
            setRows(parsedUrl.rows);
            if (VALID_LOAN_TYPES.includes(parsedUrl.loanType)) {
              setLoanType(parsedUrl.loanType);
            }
            if (parsedUrl.helocRate !== undefined) {
              setHelocRate(String(parsedUrl.helocRate));
            }
            if (typeof parsedUrl.name === 'string') {
              setScenarioName(parsedUrl.name);
            }
            loadedFromUrl = true;
          }
        } catch {
          // ignore malformed share URL parameter
        }
      }

      if (!loadedFromUrl) {
        const savedRows = window.localStorage.getItem(STORAGE_KEY_ROWS);
        if (savedRows) {
          const parsed = JSON.parse(savedRows);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setRows(parsed);
          }
        }
        const savedLoanType = window.localStorage.getItem(STORAGE_KEY_LOAN_TYPE);
        if (VALID_LOAN_TYPES.includes(savedLoanType)) {
          setLoanType(savedLoanType);
        }
        const savedHeloc = window.localStorage.getItem(STORAGE_KEY_HELOC);
        if (savedHeloc !== null) {
          setHelocRate(savedHeloc);
        }
      }
    } catch (err) {
      console.warn('Unable to read from localStorage:', err);
    } finally {
      setIsHydrated(true);
    }
  }, []);

  // Save user entries to browser localStorage whenever rows, loanType, or helocRate change
  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY_ROWS, JSON.stringify(rows));
      window.localStorage.setItem(STORAGE_KEY_LOAN_TYPE, loanType);
      window.localStorage.setItem(STORAGE_KEY_HELOC, helocRate);
    } catch (err) {
      console.warn('Unable to write to localStorage:', err);
    }
  }, [rows, loanType, helocRate, isHydrated]);

  const addRow = () => {
    if (rows.length < 10) {
      setRows([...rows, { id: Date.now(), description: '', rate: '', payment: '', balance: '', payoff: false }]);
    }
  };

  const removeRow = (id) => {
    setRows(rows.filter(row => row.id !== id));
  };

  const clearAllRows = () => {
    setRows([
      { id: Date.now(), description: '', rate: '', payment: '', balance: '', payoff: false },
      { id: Date.now() + 1, description: '', rate: '', payment: '', balance: '', payoff: false },
      { id: Date.now() + 2, description: '', rate: '', payment: '', balance: '', payoff: false }
    ]);
  };

  const resetToSample = () => {
    setRows(SAMPLE_ROWS);
    setLoanType('heloc');
    setHelocRate(DEFAULT_HELOC_RATE);
  };

  const handleLoanTypeChange = (nextType) => {
    setLoanType(nextType);
    if (nextType === 'fixed') {
      setHelocRate(DEFAULT_FIXED_RATE);
    } else if (nextType === 'fixed-1st') {
      setHelocRate(DEFAULT_FIXED_1ST_RATE);
    } else {
      setHelocRate(DEFAULT_HELOC_RATE);
    }
  };

  const updateRow = (id, field, value) => {
    if (field !== 'description' && field !== 'payoff' && value !== '') {
      if (!/^\d*\.?\d*$/.test(value)) return;
    }
    setRows(rows.map(row => row.id === id ? { ...row, [field]: value } : row));
  };

  const totals = useMemo(() => {
    let totalBalance = 0;
    let totalPayment = 0;
    let weightedRateSum = 0;

    let helocBalance = 0;
    let payoffPayment = 0;
    let payoffWeightedRateSum = 0;
    let unchangedPayment = 0;
    let unchangedWeightedRateSum = 0;

    rows.forEach(row => {
      const balance = parseFloat(row.balance) || 0;
      const payment = parseFloat(row.payment) || 0;
      const rate = parseFloat(row.rate) || 0;

      totalBalance += balance;
      totalPayment += payment;
      weightedRateSum += (rate * balance);

      if (row.payoff) {
        helocBalance += balance;
        payoffPayment += payment;
        payoffWeightedRateSum += (rate * balance);
      } else {
        unchangedPayment += payment;
        unchangedWeightedRateSum += (rate * balance);
      }
    });

    const weightedAverageRate = totalBalance > 0 ? (weightedRateSum / totalBalance) : 0;
    const payoffWeightedAverageRate = helocBalance > 0 ? (payoffWeightedRateSum / helocBalance) : 0;

    // Consolidation Loan Calculations (HELOC = Interest Only; Fixed 2nd / Fixed 1st = 30-Yr Amort P&I)
    const parsedNewRate = parseFloat(helocRate) || 0;
    const monthlyRate = (parsedNewRate / 100) / 12;
    let helocPayment = 0;
    if (helocBalance > 0) {
      if (loanType === 'fixed' || loanType === 'fixed-1st') {
        const n = 360; // 30-year amortization
        helocPayment =
          monthlyRate > 0
            ? (helocBalance * (monthlyRate * Math.pow(1 + monthlyRate, n))) /
              (Math.pow(1 + monthlyRate, n) - 1)
            : helocBalance / n;
      } else {
        // Interest-Only payments for the HELOC draw period
        helocPayment = helocBalance * monthlyRate;
      }
    }
    
    const newTotalBalance = totalBalance; // Balance shifts but total remains the same
    const newTotalPayment = unchangedPayment + helocPayment;
    const newWeightedRateSum = unchangedWeightedRateSum + (helocBalance * parsedNewRate);
    const newWeightedAverageRate = newTotalBalance > 0 ? (newWeightedRateSum / newTotalBalance) : 0;

    return { 
      totalBalance, totalPayment, weightedAverageRate,
      payoffPayment, payoffWeightedAverageRate,
      helocBalance, helocPayment, newTotalPayment, newTotalBalance, newWeightedAverageRate
    };
  }, [rows, helocRate, loanType]);

  // General Rule: US Dollar format with NO cents
  const formatCurrency = (val) => new Intl.NumberFormat('en-US', { 
    style: 'currency', 
    currency: 'USD',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0
  }).format(val);

  const getEffectiveScenarioName = () => scenarioName.trim() || 'Debt & HELOC Scenario';

  const buildShareUrl = () => {
    if (typeof window === 'undefined') return '';
    try {
      const payload = {
        name: scenarioName.trim(),
        loanType,
        helocRate,
        rows,
      };
      const utf8Bytes = unescape(encodeURIComponent(JSON.stringify(payload)));
      const b64url = window
        .btoa(utf8Bytes)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
      const pathname = window.location.pathname.endsWith('/')
        ? window.location.pathname
        : `${window.location.pathname}/`;
      return `${window.location.origin}${pathname}?s=${b64url}`;
    } catch {
      return window.location.href;
    }
  };

  const handleOpenSavePanel = () => {
    setIsSavePanelOpen((prev) => !prev);
  };

  useEffect(() => {
    if (isSavePanelOpen && scenarioNameInputRef.current) {
      scenarioNameInputRef.current.focus();
      scenarioNameInputRef.current.select();
    }
  }, [isSavePanelOpen]);

  const handleSaveScenario = (e) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    if (typeof window === 'undefined') return;
    let resolvedName = scenarioName.trim();
    if (!resolvedName) {
      let n = 1;
      while (savedScenarios.some((s) => s.name === `Scenario ${n}`)) {
        n += 1;
      }
      resolvedName = `Scenario ${n}`;
      setScenarioName(resolvedName);
    }
    const id = resolvedName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || `scenario-${Date.now()}`;
    const entry = {
      id,
      name: resolvedName,
      savedAt: new Date().toISOString(),
      rows,
      loanType,
      helocRate,
    };
    const nextList = [entry, ...savedScenarios.filter((s) => s.id !== id)].slice(0, 15);
    setSavedScenarios(nextList);
    setActiveScenarioId(id);
    setLastSavedName(resolvedName);
    try {
      window.localStorage.setItem(STORAGE_KEY_SAVED_SCENARIOS, JSON.stringify(nextList));
    } catch (err) {
      console.warn('Unable to save scenario to localStorage:', err);
    }
    setIsSavePanelOpen(false);
    setSaveFeedback(true);
    setTimeout(() => setSaveFeedback(false), 6000);
  };

  const handleLoadSavedScenario = (sc) => {
    if (Array.isArray(sc.rows) && sc.rows.length > 0) {
      setRows(sc.rows);
    }
    if (VALID_LOAN_TYPES.includes(sc.loanType)) {
      setLoanType(sc.loanType);
    } else {
      setLoanType('heloc');
    }
    if (sc.helocRate !== undefined) {
      setHelocRate(String(sc.helocRate));
    }
    setScenarioName(sc.name || '');
    setActiveScenarioId(sc.id || null);
  };

  const availableCompareScenarios = useMemo(() => {
    const normalizeForCompare = (rList, lt, rate) =>
      JSON.stringify({
        lt: VALID_LOAN_TYPES.includes(lt) ? lt : 'heloc',
        r: String(rate ?? ''),
        rows: (rList || []).map((x) => ({
          d: x.description || '',
          b: String(x.balance || ''),
          p: String(x.payment || ''),
          rt: String(x.rate || ''),
          po: !!x.payoff,
        })),
      });

    const currentSig = normalizeForCompare(rows, loanType, helocRate);
    const hasExactSavedMatch = savedScenarios.some(
      (sc) => normalizeForCompare(sc.rows, sc.loanType, sc.helocRate) === currentSig
    );

    const list = [];
    if (!hasExactSavedMatch) {
      list.push({
        id: 'current',
        name: scenarioName.trim() || 'Current Scenario',
        sourceLabel: 'Active Calculator',
        data: {
          id: activeScenarioId,
          name: scenarioName.trim() || 'Current Scenario',
          rows,
          loanType,
          helocRate,
        },
      });
    }

    savedScenarios.forEach((sc) => {
      let savedLabel = 'Saved on Device';
      if (sc.savedAt) {
        const d = new Date(sc.savedAt);
        if (!isNaN(d.getTime())) {
          savedLabel = `Saved ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
        }
      }
      list.push({
        id: `saved:${sc.id}`,
        name: sc.name || 'Saved Scenario',
        sourceLabel: savedLabel,
        data: sc,
      });
    });

    return list;
  }, [rows, loanType, helocRate, scenarioName, activeScenarioId, savedScenarios]);

  const handleDeleteSavedScenario = (id, e) => {
    e.stopPropagation();
    const nextList = savedScenarios.filter((s) => s.id !== id);
    setSavedScenarios(nextList);
    if (activeScenarioId === id) {
      setActiveScenarioId(null);
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY_SAVED_SCENARIOS, JSON.stringify(nextList));
      } catch (err) {
        console.warn('Unable to update saved scenarios:', err);
      }
    }
  };

  const handleCopyShareLink = async () => {
    if (typeof window === 'undefined') return;
    const shareUrl = buildShareUrl();
    try {
      window.history.replaceState({}, '', shareUrl);
      await navigator.clipboard.writeText(shareUrl);
      setCopyFeedback(true);
      setTimeout(() => setCopyFeedback(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleEmailScenario = () => {
    setEmailStatus(null);
    setIsEmailModalOpen(true);
  };

  useEffect(() => {
    if (!isEmailModalOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !emailSending) {
        setIsEmailModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEmailModalOpen, emailSending]);

  const handleSendEmailScenario = async (e) => {
    e.preventDefault();
    const trimmedUser = userEmail.trim();
    if (!trimmedUser || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedUser)) {
      setEmailStatus({ type: 'error', message: 'Please enter a valid email address.' });
      return;
    }

    const parsedOthers = otherEmails
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const addr of parsedOthers) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) {
        setEmailStatus({ type: 'error', message: `Invalid email address: ${addr}` });
        return;
      }
    }

    const totalCount = 1 + parsedOthers.length + (shareWithTeam ? 1 : 0);
    if (totalCount > 5) {
      setEmailStatus({ type: 'error', message: 'You can send to up to 5 recipients at a time.' });
      return;
    }

    const shareUrl = buildShareUrl();
    try {
      window.localStorage.setItem(STORAGE_KEY_USER_EMAIL, trimmedUser);
      window.history.replaceState({}, '', shareUrl);
    } catch {
      // ignore storage/history errors
    }

    setEmailSending(true);
    setEmailStatus(null);
    try {
      const res = await fetch('/send-scenario.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderEmail: trimmedUser,
          otherEmails: parsedOthers,
          preparedFor: preparedFor.trim(),
          shareWithTeam,
          note: emailNote.trim(),
          scenarioName: getEffectiveScenarioName(),
          shareUrl,
          loanType,
          helocRate,
          rows,
          totals,
          website: emailHoneypot,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.status !== 'success') {
        throw new Error(data.message || 'Unable to send email right now.');
      }
      setEmailStatus({
        type: 'success',
        message: `✓ Scenario email sent to ${[
          trimmedUser,
          ...parsedOthers,
          ...(shareWithTeam ? ['dsrj@insidermtg.com'] : []),
        ].join(', ')}!`,
      });
      setEmailNote('');
    } catch (err) {
      setEmailStatus({
        type: 'error',
        message: err?.message || 'Unable to send email right now. Please try again.',
      });
    } finally {
      setEmailSending(false);
    }
  };

  return (
    <main style={{ minHeight: '80vh', backgroundColor: 'var(--bg-color)' }}>
      {/* Compact Header */}
      <section style={{ padding: '2.25rem 1rem 1.75rem', textAlign: 'center', backgroundColor: 'var(--primary)', color: 'white' }}>
        <div className="container" style={{ maxWidth: '820px' }}>
          <h1 style={{ fontSize: '2rem', lineHeight: 1.2, marginBottom: '0.35rem', color: 'white', letterSpacing: '0.02em' }}>
            BLENDED RATE CALCULATOR
          </h1>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 500, lineHeight: 1.3, marginTop: 0, marginBottom: '1rem', color: 'rgba(255, 255, 255, 0.92)', letterSpacing: '0.01em' }}>
            with Consolidation Option
          </h2>
          <div style={{ fontSize: '0.96rem', lineHeight: 1.55, opacity: 0.92, display: 'flex', flexDirection: 'column', gap: '0.65rem', textAlign: 'justify' }}>
            <p style={{ margin: 0 }}>
              Your Blended Rate is the weighted average interest rate across your existing debts, taking into account each debt&apos;s outstanding balance and interest rate.
            </p>
            <p style={{ margin: 0 }}>
              Enter your current loan balances and interest rates below to calculate your Blended Rate and explore a sample Debt Consolidation Second Mortgage that could simplify your payments and potentially reduce your borrowing costs.
            </p>
            <p style={{ margin: 0, fontSize: '0.88rem', opacity: 0.85 }}>
              Actual loan rates, terms, and closing costs will depend on your individual financial circumstances. Schedule a consultation with Team Insider to explore your options and determine whether debt consolidation makes sense for you.
            </p>
          </div>
        </div>
      </section>

      <section className="section" style={{ padding: '1.5rem 1rem 2.5rem' }}>
        <div className="container" style={{ maxWidth: '1120px' }}>
          
          <div style={{ backgroundColor: 'white', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)', overflow: 'hidden' }}>
            {/* Top Action Bar: Save, Email Share, Copy Link, Clear & Reset */}
            <div style={{ padding: '0.85rem 1.5rem', backgroundColor: '#F8FAFC', borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleOpenSavePanel}
                    aria-expanded={isSavePanelOpen}
                    title="Name and save this scenario privately on your device"
                    style={{
                      padding: '0.45rem 0.9rem',
                      fontSize: '0.84rem',
                      fontWeight: 700,
                      color: '#FFFFFF',
                      backgroundColor: saveFeedback ? '#15803D' : isSavePanelOpen ? '#14532D' : '#166534',
                      border: '1px solid #15803D',
                      borderRadius: '6px',
                      cursor: 'pointer',
                    }}
                  >
                    {saveFeedback ? '✓ Saved!' : '💾 Save Scenario'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCompareModalOpen(true)}
                    title="Compare up to 4 saved and current scenarios side by side"
                    style={{
                      padding: '0.45rem 0.9rem',
                      fontSize: '0.84rem',
                      fontWeight: 700,
                      color: '#FFFFFF',
                      backgroundColor: '#0468E9',
                      border: '1px solid #0468E9',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                    }}
                  >
                    <span>⚖️ Compare Scenarios</span>
                    {savedScenarios.length > 0 && (
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          backgroundColor: 'rgba(255,255,255,0.22)',
                          color: '#FFFFFF',
                          padding: '0.05rem 0.4rem',
                          borderRadius: '999px',
                        }}
                      >
                        {savedScenarios.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleEmailScenario}
                    title="Share this exact scenario via email link"
                    style={{
                      padding: '0.45rem 0.9rem',
                      fontSize: '0.84rem',
                      fontWeight: 700,
                      color: 'var(--primary)',
                      backgroundColor: 'white',
                      border: '1px solid #CBD5E1',
                      borderRadius: '6px',
                      cursor: 'pointer',
                    }}
                  >
                    ✉️ Email Scenario
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    title="Copy shareable link to this scenario"
                    style={{
                      padding: '0.45rem 0.9rem',
                      fontSize: '0.84rem',
                      fontWeight: 700,
                      color: copyFeedback ? '#FFFFFF' : 'var(--primary)',
                      backgroundColor: copyFeedback ? '#0468E9' : 'white',
                      border: copyFeedback ? '1px solid #0468E9' : '1px solid #CBD5E1',
                      borderRadius: '6px',
                      cursor: 'pointer',
                    }}
                  >
                    {copyFeedback ? '✓ Link Copied!' : '🔗 Copy Link'}
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={clearAllRows}
                    style={{
                      padding: '0.4rem 0.85rem',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      color: '#DC2626',
                      backgroundColor: '#FEF2F2',
                      border: '1px solid #FECACA',
                      borderRadius: '6px',
                      cursor: 'pointer'
                    }}
                  >
                    Clear All / Start Fresh
                  </button>
                  <button
                    type="button"
                    onClick={resetToSample}
                    style={{
                      padding: '0.4rem 0.85rem',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      color: 'var(--primary)',
                      backgroundColor: 'white',
                      border: '1px solid #CBD5E1',
                      borderRadius: '6px',
                      cursor: 'pointer'
                    }}
                  >
                    Reset to Sample Numbers
                  </button>
                </div>
              </div>

              {isSavePanelOpen && (
                <div
                  style={{
                    marginTop: '0.75rem',
                    padding: '0.9rem 1.05rem',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #BFDBFE',
                    borderLeft: '4px solid var(--secondary, #0468E9)',
                    borderRadius: '8px',
                    boxShadow: '0 2px 8px rgba(15, 23, 42, 0.06)',
                  }}
                >
                  <form
                    onSubmit={handleSaveScenario}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.55rem',
                    }}
                  >
                    <label
                      htmlFor="wa-scenario-name-input"
                      style={{
                        fontSize: '0.86rem',
                        fontWeight: 700,
                        color: 'var(--primary)',
                      }}
                    >
                      Name this scenario to save it on this device:
                    </label>
                    <input
                      id="wa-scenario-name-input"
                      ref={scenarioNameInputRef}
                      type="text"
                      value={scenarioName}
                      onChange={(e) => setScenarioName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setIsSavePanelOpen(false);
                        }
                      }}
                      placeholder="e.g., Pay Off Cards with HELOC"
                      style={{
                        flex: '1 1 220px',
                        maxWidth: '300px',
                        padding: '0.44rem 0.72rem',
                        fontSize: '0.86rem',
                        borderRadius: '6px',
                        border: '1px solid #94A3B8',
                        backgroundColor: '#FFFFFF',
                        color: '#0F172A',
                      }}
                    />
                    <button
                      type="submit"
                      style={{
                        padding: '0.45rem 0.95rem',
                        fontSize: '0.84rem',
                        fontWeight: 700,
                        color: '#FFFFFF',
                        backgroundColor: '#166534',
                        border: '1px solid #15803D',
                        borderRadius: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsSavePanelOpen(false)}
                      style={{
                        padding: '0.45rem 0.75rem',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        color: '#475569',
                        backgroundColor: '#F1F5F9',
                        border: '1px solid #CBD5E1',
                        borderRadius: '6px',
                        cursor: 'pointer',
                      }}
                    >
                      Cancel
                    </button>
                  </form>

                  <div
                    style={{
                      marginTop: '0.75rem',
                      padding: '0.65rem 0.85rem',
                      backgroundColor: '#EFF6FF',
                      border: '1px solid #BFDBFE',
                      borderRadius: '6px',
                      fontSize: '0.86rem',
                      lineHeight: 1.5,
                      color: '#1E3A8A',
                    }}
                  >
                    🔒 <strong>Your entries and saved scenarios stay privately in your browser on this device.</strong>{' '}
                    To share or back up your scenario, use the <strong>Email Scenario</strong> or <strong>Copy Link</strong> feature.
                  </div>
                </div>
              )}

              {saveFeedback && !isSavePanelOpen && (
                <div
                  role="status"
                  style={{
                    marginTop: '0.75rem',
                    padding: '0.75rem 1rem',
                    backgroundColor: '#F0FDF4',
                    border: '1px solid #86EFAC',
                    borderLeft: '4px solid #16A34A',
                    borderRadius: '8px',
                    fontSize: '0.88rem',
                    lineHeight: 1.55,
                    color: '#14532D',
                  }}
                >
                  <div>
                    <strong>✓ Saved &ldquo;{lastSavedName}&rdquo; on this device.</strong>
                  </div>
                  <div style={{ marginTop: '0.2rem' }}>
                    🔒 Your entries and saved scenarios stay privately in your browser on this device. To share or back up your scenario, use the <strong>Email Scenario</strong> or <strong>Copy Link</strong> feature.
                  </div>
                </div>
              )}

              {savedScenarios.length > 0 && (
                <div
                  style={{
                    marginTop: '0.7rem',
                    paddingTop: '0.65rem',
                    borderTop: '1px solid #E2E8F0',
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.45rem',
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      color: 'var(--primary)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      marginRight: '0.2rem',
                    }}
                  >
                    Saved on Device:
                  </span>
                  {savedScenarios.map((sc) => {
                    const isActive = activeScenarioId === sc.id;
                    return (
                      <div
                        key={sc.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleLoadSavedScenario(sc)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleLoadSavedScenario(sc);
                          }
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          padding: '0.28rem 0.65rem',
                          borderRadius: '999px',
                          border: isActive ? '1px solid var(--primary)' : '1px solid #CBD5E1',
                          backgroundColor: isActive ? 'var(--primary)' : '#FFFFFF',
                          color: isActive ? '#FFFFFF' : '#0F172A',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <span>{sc.name}</span>
                        <span
                          role="button"
                          tabIndex={0}
                          title={`Delete saved scenario "${sc.name}"`}
                          onClick={(e) => handleDeleteSavedScenario(sc.id, e)}
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 900,
                            opacity: 0.75,
                            padding: '0 2px',
                          }}
                        >
                          ✕
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {!isSavePanelOpen && !saveFeedback && (
                <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: '0.55rem' }}>
                  🔒 Your entries and saved scenarios stay privately in your browser on this device. To share or back up your scenario, use <strong>Email Scenario</strong> or <strong>Copy Link</strong>.
                </div>
              )}
            </div>

            {/* Compact Debt Input Table */}
            <div style={{ padding: '0.85rem 1.5rem 1rem', overflowX: 'auto' }}>
              <table style={{ width: '100%', minWidth: '800px', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid rgba(0,0,0,0.08)' }}>
                    <th style={{ padding: '0.5rem 0.6rem', textAlign: 'center', color: 'var(--primary)', fontWeight: '600', width: '95px', fontSize: '0.82rem', lineHeight: '1.15' }}>Payoff w/<br/>New Loan</th>
                    <th style={{ padding: '0.5rem 0.6rem', textAlign: 'left', color: 'var(--primary)', fontWeight: '600', fontSize: '0.9rem' }}>Description</th>
                    <th style={{ padding: '0.5rem 0.6rem', textAlign: 'left', color: 'var(--primary)', fontWeight: '600', width: '20%', fontSize: '0.9rem' }}>Balance ($)</th>
                    <th style={{ padding: '0.5rem 0.6rem', textAlign: 'left', color: 'var(--primary)', fontWeight: '600', width: '20%', fontSize: '0.9rem' }}>Payment /mo ($)</th>
                    <th style={{ padding: '0.5rem 0.6rem', textAlign: 'left', color: 'var(--primary)', fontWeight: '600', width: '15%', fontSize: '0.9rem' }}>Rate (%)</th>
                    <th style={{ padding: '0.5rem', width: '42px' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={row.id} style={{ borderBottom: '1px solid rgba(0,0,0,0.05)', backgroundColor: row.payoff ? 'rgba(239, 68, 68, 0.035)' : 'transparent' }}>
                      <td style={{ padding: '0.4rem 0.6rem', textAlign: 'center' }}>
                        <input 
                          type="checkbox" 
                          checked={row.payoff}
                          onChange={(e) => updateRow(row.id, 'payoff', e.target.checked)}
                          style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--accent)', verticalAlign: 'middle' }}
                        />
                      </td>
                      <td style={{ padding: '0.4rem 0.6rem' }}>
                        <input 
                          type="text" 
                          value={row.description} 
                          onChange={(e) => updateRow(row.id, 'description', e.target.value)}
                          placeholder={`Debt ${index + 1}`}
                          style={{ width: '100%', padding: '0.45rem 0.65rem', borderRadius: '4px', border: '1px solid #ddd', fontSize: '0.95rem' }}
                        />
                      </td>
                      <td style={{ padding: '0.4rem 0.6rem' }}>
                        <CurrencyInput 
                          value={row.balance} 
                          onChange={(val) => updateRow(row.id, 'balance', val)}
                          placeholder="0"
                          style={{ width: '100%', padding: '0.45rem 0.65rem', borderRadius: '4px', border: '1px solid #ddd', fontSize: '0.95rem' }}
                        />
                      </td>
                      <td style={{ padding: '0.4rem 0.6rem' }}>
                        <CurrencyInput 
                          value={row.payment} 
                          onChange={(val) => updateRow(row.id, 'payment', val)}
                          placeholder="0"
                          style={{ width: '100%', padding: '0.45rem 0.65rem', borderRadius: '4px', border: '1px solid #ddd', fontSize: '0.95rem' }}
                        />
                      </td>
                      <td style={{ padding: '0.4rem 0.6rem' }}>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input 
                            type="text" 
                            value={row.rate} 
                            onChange={(e) => updateRow(row.id, 'rate', e.target.value)}
                            placeholder="0.00"
                            style={{ width: '100%', padding: '0.45rem 1.7rem 0.45rem 0.65rem', borderRadius: '4px', border: '1px solid #ddd', fontSize: '0.95rem' }}
                          />
                          <span style={{ position: 'absolute', right: '0.65rem', color: '#64748B', fontSize: '0.92rem', fontWeight: 600, pointerEvents: 'none' }}>%</span>
                        </div>
                      </td>
                      <td style={{ padding: '0.4rem', textAlign: 'center' }}>
                        <button 
                          onClick={() => removeRow(row.id)}
                          style={{ background: 'none', border: 'none', color: '#EF4444', cursor: 'pointer', padding: '0.25rem' }}
                          title="Remove Row"
                        >
                          <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{width:'20px', height:'20px'}}>
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {rows.length < 10 && (
                <button 
                  onClick={addRow}
                  style={{ marginTop: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.9rem' }}
                >
                  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{width:'18px', height:'18px'}}>
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Add Another Debt
                </button>
              )}
            </div>

            {/* Results Dashboard: Aligned Vertically with Balance / Payment / Rate */}
            <div style={{ borderTop: '2px solid rgba(0,0,0,0.08)', backgroundColor: '#F8FAFC', padding: '1.15rem 1.5rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>

              {/* Section 1: Debt Being Paid Off */}
              <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: '1rem', alignItems: 'center', padding: '0.75rem 1rem', backgroundColor: 'rgba(239, 68, 68, 0.035)', border: '1px solid rgba(239, 68, 68, 0.16)', borderRadius: '10px' }} className="wa-summary-row">
                <div>
                  <h2 style={{ color: 'var(--primary)', fontSize: '1.05rem', margin: 0, lineHeight: 1.2 }}>Debt Being Paid Off</h2>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '0.78rem' }}>(with the New Consolidation Loan)</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.85rem' }} className="wa-metrics-grid">
                  <div style={{ backgroundColor: 'white', padding: '0.65rem 0.85rem', borderRadius: '8px', borderLeft: '4px solid #6366F1', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>Total Payoff</span>
                    <span style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--primary)' }}>{formatCurrency(totals.helocBalance)}</span>
                  </div>

                  <div style={{ backgroundColor: 'white', padding: '0.65rem 0.85rem', borderRadius: '8px', borderLeft: '4px solid #10B981', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>Current Payments</span>
                    <span style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--primary)' }}>{formatCurrency(totals.payoffPayment)}</span>
                  </div>

                  <div style={{ backgroundColor: 'white', padding: '0.65rem 0.85rem', borderRadius: '8px', borderLeft: '4px solid #F59E0B', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>Blended Rate</span>
                    <span style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--primary)' }}>{totals.payoffWeightedAverageRate.toFixed(3)}%</span>
                  </div>
                </div>
              </div>

              {/* Section 2: NEW DEBT CONSOLIDATION LOAN */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--primary)', letterSpacing: '0.04em', textTransform: 'uppercase', paddingLeft: '0.15rem' }}>
                  NEW DEBT CONSOLIDATION LOAN <span style={{ fontWeight: 600, textTransform: 'none', color: '#475569' }}>(for illustration purposes only):</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: '1rem', alignItems: 'stretch', padding: '0.8rem 1rem', backgroundColor: 'rgba(30, 58, 138, 0.05)', border: '1px solid rgba(30, 58, 138, 0.16)', borderRadius: '10px' }} className="wa-summary-row">
                  {/* Yellow Loan Type Dropdown Box */}
                  <div style={{ backgroundColor: '#FDE047', border: '2px solid #EAB308', borderRadius: '8px', padding: '0.6rem 0.75rem', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
                    <select
                      aria-label="New Debt Consolidation Loan Type"
                      value={loanType}
                      onChange={(e) => handleLoanTypeChange(e.target.value)}
                      style={{
                        width: '100%',
                        backgroundColor: 'transparent',
                        border: 'none',
                        outline: 'none',
                        color: '#060A2D',
                        fontSize: '1.05rem',
                        fontWeight: 800,
                        textAlign: 'center',
                        cursor: 'pointer',
                        padding: '0.2rem 0.25rem',
                      }}
                    >
                      <option value="heloc">HELOC 2nd</option>
                      <option value="fixed">Fixed 2nd</option>
                      <option value="fixed-1st">Fixed 1st</option>
                    </select>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.85rem' }} className="wa-metrics-grid">
                    <div style={{ backgroundColor: 'white', padding: '0.65rem 0.85rem', borderRadius: '8px', borderLeft: '4px solid #6366F1', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.2rem' }}>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>Loan Amount</span>
                      <span style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--primary)' }}>{formatCurrency(totals.helocBalance)}</span>
                    </div>

                    <div style={{ backgroundColor: 'white', padding: '0.65rem 0.85rem', borderRadius: '8px', borderLeft: '4px solid #10B981', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.15rem' }}>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>New Payment /mo ($)</span>
                      <span style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--primary)' }}>{formatCurrency(totals.helocPayment)}</span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748B' }}>
                        {loanType === 'heloc' ? 'Interest Only' : '30-Yr Amort P&I'}
                      </span>
                    </div>

                    <div style={{ backgroundColor: '#FDE047', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '2px solid #EAB308', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.25rem' }}>
                      <label htmlFor="new-consolidation-rate" style={{ color: '#060A2D', fontSize: '0.8rem', fontWeight: 700 }}>
                        New Rate (%)
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <input
                          id="new-consolidation-rate"
                          type="text"
                          value={helocRate}
                          onChange={(e) => {
                            if (e.target.value === '' || /^\d*\.?\d*$/.test(e.target.value)) setHelocRate(e.target.value);
                          }}
                          style={{
                            width: '82px',
                            padding: '0.25rem 0.45rem',
                            borderRadius: '6px',
                            border: '1px solid #CA8A04',
                            fontSize: '1.2rem',
                            fontWeight: 800,
                            textAlign: 'center',
                            color: '#060A2D',
                            backgroundColor: '#FEF9C3',
                          }}
                        />
                        <span style={{ fontSize: '1.05rem', fontWeight: 800, color: '#060A2D' }}>%</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '0.78rem', color: '#DC2626', fontWeight: 500, paddingLeft: '0.25rem', lineHeight: 1.4 }}>
                  {loanType === 'fixed'
                    ? '* Actual Fixed Rate Second rate and payment will be based on your specific variables (FICO, cLTV, Loan Amount). Default rate and payment shown is based on a 60% cLTV and FICO >740 with P&I Payments.'
                    : loanType === 'fixed-1st'
                    ? '* Actual Fixed Rate First Mortgage rate and payment will be based on your specific variables (FICO, LTV, Loan Amount, Occupancy). Default rate and payment shown is for illustration purposes with 30-Yr Amortized P&I Payments.'
                    : '* Actual HELOC rate and payment will be based on your specific variables (FICO, cLTV, Loan Amount). Default rate and payment shown is based on an 80% cLTV and FICO >740 with Interest Only payments during draw period on a loan amount > $250,000.'}
                </div>
              </div>

              {/* Section 3: Current Debt Summary vs. NEW Debt Summary */}
              <div style={{ backgroundColor: 'white', borderRadius: '10px', border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
                {/* Row A: Current Debt Summary */}
                <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: '1rem', alignItems: 'center', padding: '0.85rem 1rem', borderBottom: '1px solid #E2E8F0' }} className="wa-summary-row">
                  <div>
                    <h2 style={{ color: 'var(--primary)', fontSize: '1.05rem', margin: 0, lineHeight: 1.2 }}>Current Debt Summary</h2>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.78rem' }}>(All entered debts combined)</span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.85rem' }} className="wa-metrics-grid">
                    <div style={{ backgroundColor: 'rgba(30, 58, 138, 0.03)', padding: '0.65rem 0.85rem', borderRadius: '8px', borderLeft: '4px solid #6366F1', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>Total Debt</span>
                      <span style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--primary)' }}>{formatCurrency(totals.totalBalance)}</span>
                    </div>

                    <div style={{ backgroundColor: 'rgba(30, 58, 138, 0.03)', padding: '0.65rem 0.85rem', borderRadius: '8px', borderLeft: '4px solid #10B981', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>Current Total Payments</span>
                      <span style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--primary)' }}>{formatCurrency(totals.totalPayment)}</span>
                    </div>

                    <div style={{ backgroundColor: 'rgba(30, 58, 138, 0.03)', padding: '0.65rem 0.85rem', borderRadius: '8px', borderLeft: '4px solid #F59E0B', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>Previous Blended Rate</span>
                      <span style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--primary)' }}>{totals.weightedAverageRate.toFixed(3)}%</span>
                    </div>
                  </div>
                </div>

                {/* Row B: NEW Debt Summary */}
                <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: '1rem', alignItems: 'center', padding: '0.9rem 1rem', backgroundColor: 'rgba(16, 185, 129, 0.04)' }} className="wa-summary-row">
                  <div>
                    <h2 style={{ color: 'var(--primary)', fontSize: '1.05rem', margin: 0, lineHeight: 1.2 }}>NEW Debt Summary</h2>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.78rem' }}>(Remaining debts combined with New Loan)</span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.85rem' }} className="wa-metrics-grid">
                    <div style={{ backgroundColor: 'white', padding: '0.65rem 0.85rem', borderRadius: '8px', borderLeft: '4px solid #6366F1', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>Total Debt</span>
                      <span style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--primary)' }}>{formatCurrency(totals.newTotalBalance)}</span>
                    </div>

                    <div style={{ backgroundColor: 'white', padding: '0.65rem 0.85rem', borderRadius: '8px', borderLeft: '4px solid #10B981', position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>New Total Payments</span>
                      <span style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--primary)' }}>{formatCurrency(totals.newTotalPayment)}</span>
                      {totals.newTotalPayment < totals.totalPayment && (
                        <div style={{ position: 'absolute', top: '-9px', right: '8px', backgroundColor: '#10B981', color: 'white', padding: '2px 7px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 'bold', boxShadow: 'var(--shadow-sm)' }}>
                          Save {formatCurrency(totals.totalPayment - totals.newTotalPayment)}/mo
                        </div>
                      )}
                    </div>

                    <div style={{ backgroundColor: 'white', padding: '0.65rem 0.85rem', borderRadius: '8px', borderLeft: '4px solid #F59E0B', position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>New Blended Rate</span>
                      <span style={{ fontSize: '1.4rem', fontWeight: 'bold', color: 'var(--primary)' }}>{totals.newWeightedAverageRate.toFixed(3)}%</span>
                      {totals.newWeightedAverageRate < totals.weightedAverageRate && (
                        <div style={{ position: 'absolute', top: '-9px', right: '8px', backgroundColor: '#F59E0B', color: 'white', padding: '2px 7px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 'bold', boxShadow: 'var(--shadow-sm)' }}>
                          Drop of {(totals.weightedAverageRate - totals.newWeightedAverageRate).toFixed(2)}%
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

            </div>
          </div>
          
        </div>
      </section>

      <RelatedInsights
        calculatorId="calc-weighted-avg"
        title="How We Use Blended Debt & HELOC Math in Real Scenarios"
        subtitle="Articles and video walkthroughs that pair with the Blended Rate Calculator."
        background="#FFFFFF"
      />

      {isEmailModalOpen && (
        <div
          onClick={() => !emailSending && setIsEmailModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(6, 10, 45, 0.68)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wa-email-modal-title"
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '500px',
              border: '2px solid #060A2D',
              boxShadow: '0 25px 50px -12px rgba(6, 10, 45, 0.45)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                backgroundColor: '#060A2D',
                color: '#FFFFFF',
                padding: '1rem 1.25rem',
                borderBottom: '3px solid #EFB51E',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
              }}
            >
              <div>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#EFB51E', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  ✉️ Insider Mortgage
                </div>
                <h3 id="wa-email-modal-title" style={{ margin: '0.15rem 0 0', fontSize: '1.08rem', fontWeight: 800, color: '#FFFFFF', lineHeight: 1.25 }}>
                  BLENDED RATE CALCULATOR
                </h3>
                <div style={{ fontSize: '0.86rem', fontWeight: 500, color: 'rgba(255, 255, 255, 0.88)', marginTop: '0.1rem' }}>
                  with Consolidation Option
                </div>
              </div>
              <button
                type="button"
                disabled={emailSending}
                onClick={() => setIsEmailModalOpen(false)}
                style={{
                  backgroundColor: 'rgba(255,255,255,0.14)',
                  color: '#FFFFFF',
                  border: '1px solid rgba(255,255,255,0.28)',
                  borderRadius: '999px',
                  padding: '0.3rem 0.7rem',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ✕ Close
              </button>
            </div>

            <form onSubmit={handleSendEmailScenario} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
              {/* Honeypot */}
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={emailHoneypot}
                onChange={(e) => setEmailHoneypot(e.target.value)}
                style={{ position: 'absolute', left: '-9999px', opacity: 0, height: 0, width: 0 }}
                aria-hidden="true"
              />

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#060A2D', marginBottom: '0.3rem' }}>
                  1. Your Email Address <span style={{ color: '#DC2626' }}>*</span>
                </label>
                <input
                  type="email"
                  required
                  value={userEmail}
                  onChange={(e) => setUserEmail(e.target.value)}
                  placeholder="you@example.com"
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.92rem',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#060A2D', marginBottom: '0.3rem' }}>
                  2. Share with Others <span style={{ color: '#64748B', fontWeight: 500 }}>(Optional, comma-separated)</span>
                </label>
                <input
                  type="text"
                  value={otherEmails}
                  onChange={(e) => setOtherEmails(e.target.value)}
                  placeholder="spouse@example.com, advisor@example.com"
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.92rem',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#060A2D', marginBottom: '0.3rem' }}>
                  3. Prepared For <span style={{ color: '#64748B', fontWeight: 500 }}>(Optional client name shown in email header)</span>
                </label>
                <input
                  type="text"
                  value={preparedFor}
                  onChange={(e) => setPreparedFor(e.target.value)}
                  placeholder="e.g., Client Name"
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.92rem',
                  }}
                />
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.55rem',
                  padding: '0.7rem 0.85rem',
                  borderRadius: '10px',
                  backgroundColor: shareWithTeam ? '#FFFBEB' : '#F8FAFC',
                  border: shareWithTeam ? '1px solid #EFB51E' : '1px solid #E2E8F0',
                  cursor: 'pointer',
                  fontSize: '0.84rem',
                  color: '#0F172A',
                }}
              >
                <input
                  type="checkbox"
                  checked={shareWithTeam}
                  onChange={(e) => setShareWithTeam(e.target.checked)}
                  style={{ marginTop: '2px', width: '17px', height: '17px', accentColor: '#060A2D', cursor: 'pointer' }}
                />
                <span>
                  <strong>Share with David &amp; Rakesh</strong> (<code style={{ fontSize: '0.8rem' }}>dsrj@insidermtg.com</code>)
                  <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748B', marginTop: '2px' }}>
                    Send a copy to Insider Mortgage for a custom HELOC review or rate quote.
                  </span>
                </span>
              </label>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#060A2D', marginBottom: '0.3rem' }}>
                  Optional Note
                </label>
                <textarea
                  rows={2}
                  value={emailNote}
                  onChange={(e) => setEmailNote(e.target.value)}
                  placeholder="Hi [Name], here's the blended rate and consolidation estimate we discussed. Let me know if you'd like to walk through it."
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.88rem',
                    resize: 'vertical',
                  }}
                />
              </div>

              {emailStatus && (
                <div
                  style={{
                    padding: '0.65rem 0.85rem',
                    borderRadius: '8px',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    backgroundColor: emailStatus.type === 'success' ? '#F0FDF4' : '#FEF2F2',
                    border: emailStatus.type === 'success' ? '1px solid #86EFAC' : '1px solid #FECACA',
                    color: emailStatus.type === 'success' ? '#166534' : '#B91C1C',
                  }}
                >
                  {emailStatus.message}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.25rem' }}>
                {emailStatus?.type === 'success' ? (
                  <button
                    type="button"
                    onClick={() => setIsEmailModalOpen(false)}
                    style={{
                      padding: '0.5rem 1.25rem',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#060A2D',
                      color: '#EFB51E',
                      fontSize: '0.85rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Close
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={emailSending}
                      onClick={() => setIsEmailModalOpen(false)}
                      style={{
                        padding: '0.5rem 1rem',
                        borderRadius: '8px',
                        border: '1px solid #CBD5E1',
                        backgroundColor: '#FFFFFF',
                        color: '#334155',
                        fontSize: '0.85rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={emailSending}
                      style={{
                        padding: '0.5rem 1.15rem',
                        borderRadius: '8px',
                        border: 'none',
                        backgroundColor: emailSending ? '#64748B' : '#060A2D',
                        color: '#EFB51E',
                        fontSize: '0.85rem',
                        fontWeight: 800,
                        cursor: emailSending ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {emailSending ? 'Sending...' : '✉️ Send Email'}
                    </button>
                  </>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      <WeightedAverageCompareModal
        isOpen={isCompareModalOpen}
        onClose={() => setIsCompareModalOpen(false)}
        availableScenarios={availableCompareScenarios}
        onLoadScenario={handleLoadSavedScenario}
      />

      <style dangerouslySetInnerHTML={{ __html: `
        @media (max-width: 900px) {
          .wa-summary-row {
            grid-template-columns: 1fr !important;
            gap: 0.6rem !important;
          }
        }
        @media (max-width: 640px) {
          .wa-metrics-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}} />
    </main>
  );
}
