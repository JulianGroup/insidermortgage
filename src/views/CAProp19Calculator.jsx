"use client";
import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import ScheduleCallForm from '../components/ScheduleCallForm';
import CurrencyInput from '../components/CurrencyInput';
import RelatedInsights from '../components/blog/RelatedInsights';
import Prop19CompareModal from '../components/Prop19CompareModal';
import { lookupCAZipTaxRate } from '../data/caZipTaxRates';

const STORAGE_KEY_ACTIVE = 'insider_mortgage_prop19_active_v1';
const STORAGE_KEY_SAVED_SCENARIOS = 'insider_mortgage_prop19_saved_scenarios_v1';
const STORAGE_KEY_USER_EMAIL = 'insider_mortgage_prop19_user_email_v1';
const FALLBACK_USER_EMAIL_KEY = 'insider_mortgage_wa_user_email_v1';

const COUNTY_BOE19B_LINKS = [
  { name: 'Alameda County', url: 'https://www.capropeforms.org/counties/alameda/form/BOE-19-B/2026' },
  { name: 'Contra Costa County', url: 'https://www.capropeforms.org/counties/contra_costa/form/BOE-19-B/2026' },
  { name: 'Fresno County', url: 'https://www.capropeforms.org/counties/fresno/form/BOE-19-B/2026' },
  { name: 'Los Angeles County', url: 'https://res.cloudinary.com/los-angeles-county-assessor/image/upload/v1624341176/Form/BOE-19-B.pdf' },
  { name: 'Orange County', url: 'https://www.capropeforms.org/counties/orange/form/BOE-19-B/2026' },
  { name: 'Riverside County', url: 'https://www.rivcoacr.org/Proposition19' },
  { name: 'Sacramento County', url: 'https://www.capropeforms.org/counties/sacramento/form/BOE-19-B/2026' },
  { name: 'San Bernardino County', url: 'https://arc.sbcounty.gov/prop19/' },
  { name: 'San Diego County', url: 'https://www.sdarcc.gov/content/dam/arcc/assessor/forms/property-tax-exemption-and-exclusion-forms/19BSeniorExcl.pdf' },
  { name: 'Santa Clara County', url: 'https://www.capropeforms.org/counties/santa_clara/form/BOE-19-B/2026' }
];

const PROP19_ELIGIBILITY_FAQ = [
  {
    q: 'Who is eligible for a California Prop 19 property tax base transfer?',
    a: (
      <>
        California homeowners who are <strong>(1) age 55 or older</strong>, <strong>(2) severely disabled</strong>, or{' '}
        <strong>(3) victims of a wildfire or qualifying natural disaster</strong> can transfer their protected Prop 13
        property tax base from their original primary residence to a replacement primary residence anywhere in
        California—even if the replacement home costs more. Both properties must be primary residences (eligible for the
        California Homeowners&apos; Exemption or Disabled Veterans&apos; Exemption).
      </>
    )
  },
  {
    q: 'For a married couple, do both spouses need to be 55 or older?',
    a: (
      <>
        <strong>No.</strong> Only <strong>one spouse</strong> needs to be at least 55 years old on the date the
        original home is sold. That qualifying spouse must be an owner of record (on title directly or through a living
        trust) who occupied the original home as their primary residence and is an owner of record on the replacement
        home. Under Prop 19, the non-claiming spouse is not automatically charged with using a transfer—only the
        claiming spouse uses 1 of their 3 lifetime Prop 19 transfers.
      </>
    )
  },
  {
    q: 'Can I buy my replacement home at age 54 and sell my current home after I turn 55?',
    a: (
      <>
        <strong>Yes.</strong> Under California Revenue &amp; Taxation Code § 69.6, the age requirement is tested
        strictly on the <strong>closing date of the sale of your original primary residence</strong>.
        <ul style={{ margin: '8px 0 0', paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <li>
            <strong>Buy at 54 → Sell original home at 55 (within 2 years):</strong> Qualifies.
          </li>
          <li>
            <strong>Sell original home at 54 → Buy replacement home at 55:</strong> Does <em>not</em> qualify.
          </li>
        </ul>
      </>
    )
  },
  {
    q: 'If I buy my replacement home before selling my current home, is there a deadline to sell?',
    a: (
      <>
        <strong>Yes — 2 years.</strong> You must close the sale of your original primary residence within{' '}
        <strong>2 years</strong> of the purchase (or completed new construction) of your replacement home. If the 2-year
        window passes without the original home selling, you lose eligibility for the Prop 19 transfer and the
        replacement home remains assessed at full market value.
      </>
    )
  },
  {
    q: 'Do I have to sell my current home to use Prop 19, or can I keep it as a rental?',
    a: (
      <>
        <strong>You must sell it.</strong> Prop 19 requires a qualifying sale of your original primary residence.
        Keeping your current home as a rental or second home disqualifies the tax base transfer.
      </>
    )
  },
  {
    q: 'What is the difference if I buy before selling vs. after selling?',
    a: (
      <>
        Buying before selling is allowed, with two key trade-offs:
        <ul style={{ margin: '8px 0 0', paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <li>
            <strong>100% Value Cap:</strong> Buying first uses a <strong>100%</strong> cap (equal to the original
            home&apos;s eventual sale price) with no inflation buffer. Buying <em>after</em> selling gives you a{' '}
            <strong>105%</strong> buffer in Year 1 and <strong>110%</strong> in Year 2 before any buy-up difference is
            added to your transferred base.
          </li>
          <li>
            <strong>Interim Property Taxes:</strong> While you own both homes, you pay property taxes on the replacement
            home at its <strong>full market value</strong>, with <strong>no retroactive refund</strong> for that interim
            period once the original home sells.
          </li>
        </ul>
      </>
    )
  },
  {
    q: 'When do I file the Prop 19 paperwork, and how many times can I use it?',
    a: (
      <>
        Wait until <strong>both escrows have closed</strong>, then file <strong>Form BOE-19-B</strong> with the County
        Assessor where your replacement home is located (within 3 years of purchasing or completing construction of the
        replacement home). Eligible homeowners age 55+ can use Prop 19 <strong>up to 3 times</strong> in their
        lifetime—and any earlier Prop 60/90 transfer made before April 1, 2021 does not count against those 3 transfers.
      </>
    )
  }
];

export default function CAProp19Calculator() {
  const [address, setAddress] = useState('');
  const [netTaxableValue, setNetTaxableValue] = useState('');

  const [salePrice, setSalePrice] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [timingMultiplier, setTimingMultiplier] = useState(1.05);
  const [replacementZip, setReplacementZip] = useState('');
  const [zipLookupResult, setZipLookupResult] = useState(null);
  const [zipNotFound, setZipNotFound] = useState(false);
  const [taxRate, setTaxRate] = useState('1.15');
  const [taxRateManuallyEdited, setTaxRateManuallyEdited] = useState(false);
  const [melloRoosAnnual, setMelloRoosAnnual] = useState('');
  const [selectedCountyUrl, setSelectedCountyUrl] = useState('');

  // Save & Share Scenario state
  const [isHydrated, setIsHydrated] = useState(false);
  const [scenarioName, setScenarioName] = useState('');
  const [savedScenarios, setSavedScenarios] = useState([]);
  const [activeScenarioId, setActiveScenarioId] = useState(null);
  const [saveFeedback, setSaveFeedback] = useState(false);
  const [lastSavedName, setLastSavedName] = useState('');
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
  const [openFaqIndices, setOpenFaqIndices] = useState([]);

  const toggleFaq = (idx) => {
    setOpenFaqIndices((prev) => (prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]));
  };

  const allFaqsOpen = openFaqIndices.length === PROP19_ELIGIBILITY_FAQ.length;
  const toggleAllFaqs = () => {
    setOpenFaqIndices(allFaqsOpen ? [] : PROP19_ELIGIBILITY_FAQ.map((_, idx) => idx));
  };

  const applyScenarioData = (data) => {
    if (!data || typeof data !== 'object') return;
    setAddress(typeof data.address === 'string' ? data.address : '');
    setNetTaxableValue(data.netTaxableValue !== undefined && data.netTaxableValue !== null ? String(data.netTaxableValue) : '');
    setSalePrice(data.salePrice !== undefined && data.salePrice !== null ? String(data.salePrice) : '');
    setPurchasePrice(data.purchasePrice !== undefined && data.purchasePrice !== null ? String(data.purchasePrice) : '');

    const parsedTiming = parseFloat(data.timingMultiplier);
    if (parsedTiming === 1.0 || parsedTiming === 1.05 || parsedTiming === 1.1) {
      setTimingMultiplier(parsedTiming);
    } else {
      setTimingMultiplier(1.05);
    }

    const zip = typeof data.replacementZip === 'string' ? data.replacementZip.replace(/\D/g, '').slice(0, 5) : '';
    setReplacementZip(zip);
    let matchedCountyUrl = '';
    if (zip.length === 5) {
      const match = lookupCAZipTaxRate(zip);
      if (match) {
        setZipLookupResult(match);
        setZipNotFound(false);
        const countyLink = COUNTY_BOE19B_LINKS.find((c) => c.name === match.county);
        if (countyLink) matchedCountyUrl = countyLink.url;
      } else {
        setZipLookupResult(null);
        setZipNotFound(true);
      }
    } else {
      setZipLookupResult(null);
      setZipNotFound(false);
    }

    setTaxRate(data.taxRate !== undefined && data.taxRate !== null && String(data.taxRate) !== '' ? String(data.taxRate) : '1.15');
    setTaxRateManuallyEdited(Boolean(data.taxRateManuallyEdited));
    setMelloRoosAnnual(data.melloRoosAnnual !== undefined && data.melloRoosAnnual !== null ? String(data.melloRoosAnnual) : '');
    setSelectedCountyUrl(typeof data.selectedCountyUrl === 'string' ? data.selectedCountyUrl : matchedCountyUrl);
  };

  // Load saved scenarios, user email, optional shared ?s= URL state, and last entries on mount
  useEffect(() => {
    try {
      const savedEmail =
        window.localStorage.getItem(STORAGE_KEY_USER_EMAIL) ||
        window.localStorage.getItem(FALLBACK_USER_EMAIL_KEY);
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
          if (parsedUrl && typeof parsedUrl === 'object') {
            applyScenarioData(parsedUrl);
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
        const activeRaw = window.localStorage.getItem(STORAGE_KEY_ACTIVE);
        if (activeRaw) {
          const parsedActive = JSON.parse(activeRaw);
          if (parsedActive && typeof parsedActive === 'object') {
            applyScenarioData(parsedActive);
          }
        }
      }
    } catch (err) {
      console.warn('Unable to read Prop 19 state from localStorage:', err);
    } finally {
      setIsHydrated(true);
    }
  }, []);

  // Persist active calculator inputs on this device
  useEffect(() => {
    if (!isHydrated) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY_ACTIVE,
        JSON.stringify({
          address,
          netTaxableValue,
          salePrice,
          purchasePrice,
          timingMultiplier,
          replacementZip,
          taxRate,
          taxRateManuallyEdited,
          melloRoosAnnual,
          selectedCountyUrl
        })
      );
    } catch (err) {
      console.warn('Unable to write Prop 19 state to localStorage:', err);
    }
  }, [
    isHydrated,
    address,
    netTaxableValue,
    salePrice,
    purchasePrice,
    timingMultiplier,
    replacementZip,
    taxRate,
    taxRateManuallyEdited,
    melloRoosAnnual,
    selectedCountyUrl
  ]);

  // Close email modal on Escape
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

  const handleReplacementZipChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 5);
    setReplacementZip(digits);

    if (digits.length === 5) {
      const match = lookupCAZipTaxRate(digits);
      if (match) {
        setZipLookupResult(match);
        setZipNotFound(false);
        setTaxRate(match.rateString);
        setTaxRateManuallyEdited(false);

        const countyLink = COUNTY_BOE19B_LINKS.find((c) => c.name === match.county);
        if (countyLink) {
          setSelectedCountyUrl(countyLink.url);
        }
      } else {
        setZipLookupResult(null);
        setZipNotFound(true);
      }
    } else {
      setZipLookupResult(null);
      setZipNotFound(false);
    }
  };

  // Extract street address from user's entered address (e.g. "123 Main St, San Diego" -> "123 Main St")
  const streetName = useMemo(() => {
    if (!address || !address.trim()) return '';
    return address.trim().split(',')[0].trim();
  }, [address]);

  // Handle Google Assessment search
  const handleGoogleSearch = () => {
    const trimmed = address.trim();
    if (!trimmed) {
      alert('Please enter your California property address first.');
      return;
    }
    const query = `property tax assessment net taxable value ${trimmed}`;
    const url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const currencyFmt = useMemo(
    () =>
      new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0
      }),
    []
  );

  // Calculations
  const calculations = useMemo(() => {
    const originalBase = Math.max(0, parseFloat(netTaxableValue) || 0);

    const origSale = Math.max(0, parseFloat(salePrice) || 0);
    const newPurchase = Math.max(0, parseFloat(purchasePrice) || 0);
    const multiplier = parseFloat(timingMultiplier) || 1.0;
    const ratePercent = parseFloat(taxRate) || 1.15;
    const rate = ratePercent / 100;
    const rateDisplay = Number(ratePercent.toFixed(3)).toString();
    const melloRoos = Math.max(0, parseFloat(melloRoosAnnual) || 0);

    const allowedCap = origSale * multiplier;

    let newAssessedBase = originalBase;
    let buyUpDifference = 0;
    let isBuyUp = false;

    if (newPurchase > allowedCap) {
      isBuyUp = true;
      buyUpDifference = Math.max(0, newPurchase - origSale);
      newAssessedBase = originalBase + buyUpDifference;
    }

    const standardAdValorem = newPurchase * rate;
    const prop19AdValorem = newAssessedBase * rate;
    const standardTax = standardAdValorem + melloRoos;
    const prop19Tax = prop19AdValorem + melloRoos;
    const annualSavings = Math.max(0, standardAdValorem - prop19AdValorem);
    const monthlySavings = annualSavings / 12;

    // 10-Year cumulative with 2% statutory Prop 13 cap (Mello-Roos cancels out of savings)
    let cumulativeSavings = 0;
    let stdCompounded = standardAdValorem;
    let p19Compounded = prop19AdValorem;

    for (let yr = 1; yr <= 10; yr++) {
      cumulativeSavings += Math.max(0, stdCompounded - p19Compounded);
      stdCompounded *= 1.02;
      p19Compounded *= 1.02;
    }

    return {
      originalBase,
      origSale,
      newPurchase,
      rateDisplay,
      melloRoos,
      allowedCap,
      isBuyUp,
      buyUpDifference,
      newAssessedBase,
      standardAdValorem,
      prop19AdValorem,
      standardTax,
      prop19Tax,
      annualSavings,
      monthlySavings,
      cumulativeSavings
    };
  }, [netTaxableValue, salePrice, purchasePrice, timingMultiplier, taxRate, melloRoosAnnual]);

  const getEffectiveScenarioName = () => scenarioName.trim() || streetName || 'California Prop 19 Scenario';

  const availableCompareScenarios = useMemo(() => {
    const currentData = {
      address,
      netTaxableValue,
      salePrice,
      purchasePrice,
      timingMultiplier,
      replacementZip,
      taxRate,
      taxRateManuallyEdited,
      melloRoosAnnual,
      selectedCountyUrl
    };
    const keyOf = (d) =>
      JSON.stringify([
        d.netTaxableValue,
        d.salePrice,
        d.purchasePrice,
        d.timingMultiplier,
        d.replacementZip,
        d.taxRate,
        d.melloRoosAnnual
      ]);

    const currentKey = keyOf(currentData);
    const savedItems = savedScenarios.map((sc) => ({
      id: `saved:${sc.id}`,
      rawId: sc.id,
      name: sc.name || 'Saved Property',
      sourceLabel: sc.savedAt
        ? `Saved ${new Date(sc.savedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
        : 'Saved on Device',
      data: sc
    }));

    const matchesSaved = savedItems.some((item) => keyOf(item.data) === currentKey);
    const items = [];
    if (!matchesSaved) {
      items.push({
        id: 'current',
        rawId: null,
        name: scenarioName.trim() || streetName || 'Current Property',
        sourceLabel: 'Current',
        data: currentData
      });
    }
    items.push(...savedItems);
    return items;
  }, [
    address,
    netTaxableValue,
    salePrice,
    purchasePrice,
    timingMultiplier,
    replacementZip,
    taxRate,
    taxRateManuallyEdited,
    melloRoosAnnual,
    selectedCountyUrl,
    savedScenarios,
    scenarioName,
    streetName
  ]);

  const buildShareUrl = () => {
    if (typeof window === 'undefined') return '';
    try {
      const payload = {
        name: scenarioName.trim(),
        address,
        netTaxableValue,
        salePrice,
        purchasePrice,
        timingMultiplier,
        replacementZip,
        taxRate,
        taxRateManuallyEdited,
        melloRoosAnnual,
        selectedCountyUrl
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

  const handleSaveScenario = (e) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    if (typeof window === 'undefined') return;
    let resolvedName = scenarioName.trim() || streetName;
    if (!resolvedName) {
      let n = 1;
      while (savedScenarios.some((s) => s.name === `Scenario ${n}`)) {
        n += 1;
      }
      resolvedName = `Scenario ${n}`;
    }
    setScenarioName(resolvedName);

    const id = resolvedName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || `scenario-${Date.now()}`;
    const entry = {
      id,
      name: resolvedName,
      savedAt: new Date().toISOString(),
      address,
      netTaxableValue,
      salePrice,
      purchasePrice,
      timingMultiplier,
      replacementZip,
      taxRate,
      taxRateManuallyEdited,
      melloRoosAnnual,
      selectedCountyUrl
    };
    const nextList = [entry, ...savedScenarios.filter((s) => s.id !== id)].slice(0, 15);
    setSavedScenarios(nextList);
    setActiveScenarioId(id);
    setLastSavedName(resolvedName);
    try {
      window.localStorage.setItem(STORAGE_KEY_SAVED_SCENARIOS, JSON.stringify(nextList));
    } catch (err) {
      console.warn('Unable to save Prop 19 scenario to localStorage:', err);
    }
    setSaveFeedback(true);
    setTimeout(() => setSaveFeedback(false), 5000);
  };

  const handleLoadSavedScenario = (sc) => {
    applyScenarioData(sc);
    setScenarioName(sc.name || '');
    setActiveScenarioId(sc.id);
  };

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
        console.warn('Unable to update saved Prop 19 scenarios:', err);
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
      const res = await fetch('/send-prop19-scenario.php', {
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
          scenario: {
            address,
            replacementZip,
            replacementCounty: zipLookupResult?.county || '',
            timingMultiplier
          },
          calculations,
          website: emailHoneypot
        })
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
          ...(shareWithTeam ? ['dsrj@insidermtg.com'] : [])
        ].join(', ')}!`
      });
      setEmailNote('');
    } catch (err) {
      setEmailStatus({
        type: 'error',
        message: err?.message || 'Unable to send email right now. Please try again.'
      });
    } finally {
      setEmailSending(false);
    }
  };

  return (
    <main style={{ minHeight: '100vh', backgroundColor: '#f8fafc', color: '#0f172a', paddingBottom: '5rem' }}>
      {/* Hero Header */}
      <section style={{ padding: '4.5rem 1rem 3rem', backgroundColor: '#060a2d', color: '#ffffff', textAlign: 'center' }}>
        <div style={{ maxWidth: '960px', margin: '0 auto' }}>
          <div style={{
            display: 'inline-block',
            padding: '6px 16px',
            backgroundColor: 'rgba(242, 194, 48, 0.15)',
            border: '1px solid rgba(242, 194, 48, 0.4)',
            color: '#f2c230',
            borderRadius: '999px',
            fontSize: '0.85rem',
            fontWeight: 700,
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            marginBottom: '1rem'
          }}>
            California Proposition 19 Calculator
          </div>
          <h1 style={{ fontSize: 'clamp(2rem, 4vw, 3rem)', fontWeight: 800, lineHeight: 1.2, marginBottom: '1rem', color: '#ffffff' }}>
            Keep Your Prop 13 Tax Base
          </h1>
          <p style={{ fontSize: '1.15rem', color: 'rgba(255, 255, 255, 0.85)', maxWidth: '780px', margin: '0 auto', lineHeight: 1.6, textAlign: 'justify' }}>
            Under Proposition 19, California homeowners 1) age 55 and older, 2) those with qualifying severe disabilities, and 3) victims of wildfires or other qualifying natural disasters can transfer their protected Prop 13 property tax base to a replacement primary residence anywhere in California—even when buying a higher-value home.
          </p>
          <p style={{ fontSize: '0.92rem', color: 'rgba(242, 194, 48, 0.95)', maxWidth: '920px', margin: '0.85rem auto 0', lineHeight: 1.5 }}>
            <strong>Married couples:</strong> One spouse needs to be age 55 or older (and on title) at the time the original home is sold.
          </p>
        </div>
      </section>

      {/* Main Grid Layout */}
      <div style={{ maxWidth: '1120px', margin: '-2rem auto 0', padding: '0 1rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '2rem', alignItems: 'start' }}>
          
          {/* Left Column: Form Inputs */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Step 1: Current Property Assessment */}
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '2rem', boxShadow: '0 10px 25px -5px rgba(15,23,42,0.06)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '0.5rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px', backgroundColor: '#060a2d', color: '#f2c230', borderRadius: '50%', fontWeight: 700, fontSize: '0.9rem' }}>1</span>
                <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: '#060a2d', margin: 0 }}>Current Property Assessment</h2>
              </div>
              <p style={{ fontSize: '0.9rem', color: '#64748b', marginBottom: '1.5rem' }}>
                Under Prop 19, your transferred tax base starts from your current <em>net assessed value</em> on the county tax roll, not current market value.
              </p>

              {/* Address Lookup */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: 600, color: '#1e293b', marginBottom: '6px' }}>
                  Current Home (Departing Residence) Address
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. 123 Main St, San Diego, CA"
                    style={{
                      width: '100%',
                      padding: '11px 14px',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      fontSize: '0.95rem'
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleGoogleSearch}
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      backgroundColor: address.trim() ? '#fefce8' : '#f8fafc',
                      color: address.trim() ? '#060a2d' : '#94a3b8',
                      border: address.trim() ? '1.5px solid #060a2d' : '1px solid #e2e8f0',
                      borderRadius: '8px',
                      fontWeight: address.trim() ? 700 : 600,
                      fontSize: '0.88rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '7px',
                      boxShadow: address.trim() ? '0 2px 8px rgba(242, 194, 48, 0.35)' : 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                    </svg>
                    Look Up Net Taxable Value on Google ↗
                  </button>
                </div>
                <p style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '6px' }}>
                  Once entering address above, click button to open Google public record tax roll card to input below your property&apos;s Net Taxable Value
                </p>
              </div>

              {/* Single Net Taxable Value Input */}
              <div>
                <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: 600, color: '#1e293b', marginBottom: '6px' }}>
                  Current Net Taxable Value ($)
                </label>
                <CurrencyInput
                  value={netTaxableValue}
                  onChange={setNetTaxableValue}
                  placeholder="$0"
                  max={99999999}
                  style={{ width: '100%', maxWidth: '210px', padding: '11px 14px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '1rem', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
                />
                <p style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '6px', marginBottom: 0 }}>
                  Enter your current Net Taxable Value (from above or from your county property tax bill or from county assessor portal). This amount is your protected &quot;base&quot; that transfers under Proposition 19.
                </p>
              </div>
            </div>

            {/* Step 2: Relocation & Purchase Plan */}
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '2rem', boxShadow: '0 10px 25px -5px rgba(15,23,42,0.06)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '0.5rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px', backgroundColor: '#060a2d', color: '#f2c230', borderRadius: '50%', fontWeight: 700, fontSize: '0.9rem' }}>2</span>
                <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: '#060a2d', margin: 0 }}>Relocation & Purchase Plan</h2>
              </div>
              <p style={{ fontSize: '0.9rem', color: '#64748b', marginBottom: '1.5rem' }}>
                Select your purchase timing, then enter your sale price and replacement purchase price to calculate whether you qualify for a 100% transfer or the Prop 19 buy-up formula.
              </p>

              {/* Timing Rule Dropdown (Asked First) */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: 600, color: '#1e293b', marginBottom: '6px' }}>
                  Timing of Replacement Home Purchase
                </label>
                <select
                  value={timingMultiplier}
                  onChange={(e) => setTimingMultiplier(parseFloat(e.target.value))}
                  style={{ width: '100%', padding: '11px 14px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.95rem', backgroundColor: '#ffffff' }}
                >
                  <option value={1.00}>BEFORE selling current home (100% Cap)</option>
                  <option value={1.05}>Within 1 year AFTER selling (105% Cap)</option>
                  <option value={1.10}>1–2 years AFTER selling (110% Cap)</option>
                </select>
                <p style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '6px' }}>
                  California law gives you a 5% inflation buffer in Year 1 and 10% in Year 2 when purchasing after selling.
                </p>
              </div>

              {/* Price Fields & Replacement Tax Rate grouped by Property */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', alignItems: 'start' }}>
                {/* Departing / Current Residence Column */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                  <div>
                    <div
                      title={streetName || 'Departing Residence'}
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        color: '#060a2d',
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                        marginBottom: '3px',
                        minHeight: '1.2em',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {streetName || 'Departing Residence'}
                    </div>
                    <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: 600, color: '#1e293b', marginBottom: '6px' }}>
                      Est. / Actual Sale Price ($)
                    </label>
                    <CurrencyInput
                      value={salePrice}
                      onChange={setSalePrice}
                      placeholder="$0"
                      max={99999999}
                      style={{ width: '100%', maxWidth: '210px', padding: '11px 14px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.95rem', fontVariantNumeric: 'tabular-nums' }}
                    />
                  </div>

                  {timingMultiplier === 1.0 && (
                    <div
                      role="note"
                      aria-label="Buying before selling Proposition 19 rules"
                      style={{
                        backgroundColor: '#fefce8',
                        border: '1px solid #fde68a',
                        borderLeft: '3px solid #d97706',
                        borderRadius: '10px',
                        padding: '12px 14px',
                        fontSize: '0.8rem',
                        color: '#334155',
                        lineHeight: 1.5
                      }}
                    >
                      <div style={{ fontWeight: 700, color: '#060a2d', marginBottom: '6px', fontSize: '0.83rem' }}>
                        Buying Before Selling: Key Prop 19 Rules
                      </div>
                      <ul style={{ margin: 0, paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <li>
                          <strong style={{ color: '#0f172a' }}>2-Year Sale Deadline:</strong> Your current primary residence must sell within <strong>2 years</strong> of buying the replacement home.
                        </li>
                        <li>
                          <strong style={{ color: '#0f172a' }}>Sale Required:</strong> You must sell your departing home to qualify—keeping it as a rental or second home disqualifies the Prop 19 transfer.
                        </li>
                        <li>
                          <strong style={{ color: '#0f172a' }}>Interim Taxes:</strong> Until your current home sells, you pay full market-value taxes on the new home (no retroactive refund). File Form BOE-19-B after both escrows close.
                        </li>
                      </ul>
                    </div>
                  )}
                </div>

                {/* Replacement Residence Column */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                  <div>
                    <div
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        color: '#060a2d',
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                        marginBottom: '3px',
                        minHeight: '1.2em'
                      }}
                    >
                      Replacement Residence
                    </div>
                    <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: 600, color: '#1e293b', marginBottom: '6px' }}>
                      Est. / Actual Purchase Price ($)
                    </label>
                    <CurrencyInput
                      value={purchasePrice}
                      onChange={setPurchasePrice}
                      placeholder="$0"
                      max={99999999}
                      style={{ width: '100%', maxWidth: '210px', padding: '11px 14px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.95rem', fontVariantNumeric: 'tabular-nums' }}
                    />
                  </div>

                  {/* Replacement ZIP Code & Estimated Property Tax Rate */}
                  <div>
                    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                      <div>
                        <label
                          htmlFor="prop19-replacement-zip"
                          style={{ display: 'block', fontSize: '0.88rem', fontWeight: 600, color: '#1e293b', marginBottom: '6px' }}
                        >
                          Replacement ZIP
                        </label>
                        <input
                          id="prop19-replacement-zip"
                          type="text"
                          inputMode="numeric"
                          maxLength={5}
                          value={replacementZip}
                          onChange={handleReplacementZipChange}
                          placeholder="e.g. 92130"
                          aria-label="Replacement Home California ZIP Code"
                          style={{
                            width: '108px',
                            padding: '10px 12px',
                            border: zipNotFound ? '1px solid #d97706' : '1px solid #cbd5e1',
                            borderRadius: '8px',
                            fontSize: '0.95rem',
                            fontWeight: 600,
                            fontVariantNumeric: 'tabular-nums'
                          }}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="prop19-tax-rate"
                          style={{ display: 'block', fontSize: '0.88rem', fontWeight: 600, color: '#1e293b', marginBottom: '6px' }}
                        >
                          Est. Tax Rate
                        </label>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <input
                            id="prop19-tax-rate"
                            type="text"
                            inputMode="decimal"
                            maxLength={5}
                            value={taxRate}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '' || /^\d?(\.\d{0,3})?$/.test(val)) {
                                setTaxRate(val);
                                if (zipLookupResult) {
                                  setTaxRateManuallyEdited(val !== zipLookupResult.rateString);
                                }
                              }
                            }}
                            placeholder="1.150"
                            aria-label="Replacement Home Property Tax Rate (%)"
                            style={{
                              width: '88px',
                              padding: '10px 12px',
                              border: '1px solid #cbd5e1',
                              borderRadius: '8px',
                              fontSize: '0.95rem',
                              fontWeight: 600,
                              fontVariantNumeric: 'tabular-nums'
                            }}
                          />
                          <span style={{ fontSize: '0.95rem', fontWeight: 600, color: '#475569' }}>%</span>
                        </div>
                      </div>
                    </div>

                    {zipLookupResult ? (
                      <p style={{ fontSize: '0.78rem', color: '#475569', marginTop: '6px', marginBottom: 0, lineHeight: 1.45 }}>
                        {taxRateManuallyEdited ? (
                          <>
                            Custom rate entered (ZIP {zipLookupResult.zip} / <strong>{zipLookupResult.county}</strong> estimate is {zipLookupResult.rateString}%).
                          </>
                        ) : (
                          <>
                            Estimated ad valorem rate for <strong>{zipLookupResult.county}</strong> (ZIP {zipLookupResult.zip}). Estimate only—actual rates vary by Tax Rate Area (TRA); edit above if known.
                          </>
                        )}
                      </p>
                    ) : zipNotFound ? (
                      <p style={{ fontSize: '0.78rem', color: '#b45309', marginTop: '6px', marginBottom: 0, lineHeight: 1.45 }}>
                        California ZIP code not found—enter your estimated ad valorem tax rate above.
                      </p>
                    ) : (
                      <p style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '6px', marginBottom: 0, lineHeight: 1.45 }}>
                        Enter a CA ZIP code to estimate the ad valorem rate (1.00% Prop 13 base + local bonds), or edit directly. Estimate only.
                      </p>
                    )}
                  </div>

                  {/* Optional Mello-Roos / Fixed Special Assessments */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: 600, color: '#1e293b', marginBottom: '6px' }}>
                      Est. Annual Mello-Roos / Special Assessments ($/yr){' '}
                      <span style={{ fontWeight: 500, color: '#64748b', fontSize: '0.8rem' }}>(Optional)</span>
                    </label>
                    <CurrencyInput
                      value={melloRoosAnnual}
                      onChange={setMelloRoosAnnual}
                      placeholder="$0"
                      max={999999}
                      style={{ width: '100%', maxWidth: '210px', padding: '11px 14px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.95rem', fontVariantNumeric: 'tabular-nums' }}
                    />
                    <p style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '6px', marginBottom: 0, lineHeight: 1.45 }}>
                      Buyers remain responsible for 100% of any Mello-Roos and fixed special assessments on the replacement home—Prop 19 does not reduce them.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Official Guidance & Form Download */}
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '1.75rem', fontSize: '0.9rem', color: '#475569' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#060a2d', marginBottom: '0.75rem' }}>
                Official California Prop 19 Claim Filing
              </h3>
              <p style={{ marginBottom: '1rem', lineHeight: 1.6 }}>
                To claim your tax transfer, you must file <strong>Form BOE-19-B</strong> (<em>Claim for Transfer of Base Year Value to Replacement Primary Residence for Persons at Least Age 55 Years</em>) with the county assessor where your replacement home is located within 3 years of purchase.
              </p>
              <div>
                <label
                  htmlFor="prop19-county-select"
                  style={{ display: 'block', fontSize: '0.88rem', fontWeight: 600, color: '#1e293b', marginBottom: '6px' }}
                >
                  Replacement Home County (Form BOE-19-B)
                </label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <select
                    id="prop19-county-select"
                    value={selectedCountyUrl}
                    onChange={(e) => setSelectedCountyUrl(e.target.value)}
                    style={{
                      flex: '1 1 210px',
                      padding: '11px 14px',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      fontSize: '0.95rem',
                      backgroundColor: '#ffffff',
                      color: '#0f172a'
                    }}
                  >
                    <option value="">Select a county...</option>
                    {COUNTY_BOE19B_LINKS.map((county) => (
                      <option key={county.name} value={county.url}>
                        {county.name}
                      </option>
                    ))}
                  </select>
                  {selectedCountyUrl ? (
                    <a
                      href={selectedCountyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        whiteSpace: 'nowrap',
                        padding: '10px 16px',
                        backgroundColor: '#060a2d',
                        color: '#ffffff',
                        borderRadius: '8px',
                        fontWeight: 600,
                        fontSize: '0.88rem',
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      Open Form BOE-19-B ↗
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      style={{
                        whiteSpace: 'nowrap',
                        padding: '10px 16px',
                        backgroundColor: '#cbd5e1',
                        color: '#64748b',
                        border: 'none',
                        borderRadius: '8px',
                        fontWeight: 600,
                        fontSize: '0.88rem',
                        cursor: 'not-allowed',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      Open Form BOE-19-B ↗
                    </button>
                  )}
                </div>
                <p style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '8px', marginBottom: 0 }}>
                  Purchasing in another California county? Contact that county assessor’s office directly for their version of Form BOE-19-B.
                </p>
              </div>
            </div>

          </div>

          {/* Right Column: Results Dashboard */}
          <div style={{ position: 'sticky', top: '2rem' }}>
            <div style={{
              backgroundColor: '#ffffff',
              border: '2px solid #060a2d',
              borderRadius: '16px',
              padding: '2rem',
              boxShadow: '0 20px 30px -10px rgba(6,10,45,0.15)'
            }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#060a2d', marginBottom: '1.25rem' }}>
                Your Estimated Tax Savings
              </h3>

              {/* Savings Hero Callout */}
              <div style={{
                textAlign: 'center',
                backgroundColor: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: '12px',
                padding: '1.5rem',
                marginBottom: '1.5rem'
              }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '4px' }}>
                  First-Year Property Tax Savings
                </div>
                <div style={{ fontSize: '2.5rem', fontWeight: 900, color: '#15803d', lineHeight: 1.1 }}>
                  {currencyFmt.format(calculations.annualSavings)} <span style={{ fontSize: '1.1rem', fontWeight: 600 }}>/ yr</span>
                </div>
                <div style={{ fontSize: '0.82rem', color: '#166534', marginTop: '6px' }}>
                  Direct reduction on your annual California tax bill
                </div>
              </div>

              {/* Step-by-Step Calculation Breakdown */}
              <div style={{
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                overflow: 'hidden',
                marginBottom: '1.25rem'
              }}>
                <div style={{
                  backgroundColor: '#f8fafc',
                  padding: '10px 14px',
                  borderBottom: '1px solid #e2e8f0',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: '#060a2d'
                }}>
                  Step-by-Step Calculation
                </div>

                {/* Row 1: Standard Market Reassessment */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 14px',
                  backgroundColor: '#ffffff',
                  borderBottom: '1px solid #f1f5f9'
                }}>
                  <div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>
                      Standard Market Reassessment
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
                      {calculations.melloRoos > 0
                        ? `${currencyFmt.format(calculations.newPurchase)} @ ${calculations.rateDisplay}% (${currencyFmt.format(calculations.standardAdValorem)}) + ${currencyFmt.format(calculations.melloRoos)} Mello-Roos / assessments`
                        : `on Purchase of ${currencyFmt.format(calculations.newPurchase)} @ ${calculations.rateDisplay}%`}
                    </div>
                  </div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                    {currencyFmt.format(calculations.standardTax)} / yr
                  </div>
                </div>

                {/* Row 2: Prop 19 Transferred Tax */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 14px',
                  backgroundColor: '#ffffff'
                }}>
                  <div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>
                      Prop 19 Departing Residence Transferred Tax
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
                      {calculations.isBuyUp
                        ? `Adjusted Base of ${currencyFmt.format(calculations.newAssessedBase)} (${currencyFmt.format(calculations.originalBase)} + ${currencyFmt.format(calculations.buyUpDifference)} buy-up) @ ${calculations.rateDisplay}%`
                        : `Assessed Base of ${currencyFmt.format(calculations.newAssessedBase)} @ ${calculations.rateDisplay}%`}
                      {calculations.melloRoos > 0
                        ? ` (${currencyFmt.format(calculations.prop19AdValorem)}) + ${currencyFmt.format(calculations.melloRoos)} Mello-Roos / assessments`
                        : ''}
                    </div>
                  </div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                    − {currencyFmt.format(calculations.prop19Tax)} / yr
                  </div>
                </div>

                {/* Row 3: First-Year Savings Result */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '13px 14px',
                  backgroundColor: '#fefce8',
                  borderTop: '2px solid #060a2d'
                }}>
                  <div>
                    <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#060a2d' }}>
                      First-Year Savings
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
                      {currencyFmt.format(calculations.standardTax)} − {currencyFmt.format(calculations.prop19Tax)} = {currencyFmt.format(calculations.annualSavings)} / yr
                    </div>
                  </div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#15803d', whiteSpace: 'nowrap' }}>
                    {currencyFmt.format(calculations.annualSavings)} / yr
                  </div>
                </div>

                {/* Prop 19 Tax Rate Acknowledgement */}
                <div style={{
                  padding: '9px 14px',
                  backgroundColor: '#f8fafc',
                  borderTop: '1px solid #e2e8f0',
                  fontSize: '0.76rem',
                  color: '#475569',
                  lineHeight: 1.45
                }}>
                  Under California Proposition 19, you transfer your old home&apos;s assessed value base
                  {calculations.originalBase > 0 ? ` (${currencyFmt.format(calculations.originalBase)})` : ''}, not your old home&apos;s tax rate.
                </div>
              </div>

              {/* Quick Takeaway Commentary */}
              <div style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '12px 14px',
                fontSize: '0.82rem',
                color: '#334155',
                lineHeight: 1.55,
                marginBottom: '1.25rem'
              }}>
                <strong style={{ color: '#060a2d' }}>Quick Takeaway:</strong>{' '}
                {calculations.newPurchase > 0 && calculations.annualSavings > 0 ? (
                  calculations.isBuyUp ? (
                    <>
                      Because your replacement purchase ({currencyFmt.format(calculations.newPurchase)}) exceeds the allowed cap ({currencyFmt.format(calculations.allowedCap)}), Prop 19 adds the {currencyFmt.format(calculations.buyUpDifference)} market difference to your {currencyFmt.format(calculations.originalBase)} base. Even with the buy-up adjustment, your estimated Year 1 property tax bill drops from <strong>{currencyFmt.format(calculations.standardTax)}/yr</strong> ({currencyFmt.format(calculations.standardTax / 12)}/mo) before Prop 19 to <strong>{currencyFmt.format(calculations.prop19Tax)}/yr</strong> ({currencyFmt.format(calculations.prop19Tax / 12)}/mo) after Prop 19—saving you <strong>{currencyFmt.format(calculations.annualSavings)}/yr</strong> ({currencyFmt.format(calculations.monthlySavings)}/mo).
                    </>
                  ) : (
                    <>
                      Your replacement purchase ({currencyFmt.format(calculations.newPurchase)}) qualifies for a 100% transfer of your {currencyFmt.format(calculations.originalBase)} assessed base—lowering your estimated Year 1 property tax bill from <strong>{currencyFmt.format(calculations.standardTax)}/yr</strong> ({currencyFmt.format(calculations.standardTax / 12)}/mo) before Prop 19 to <strong>{currencyFmt.format(calculations.prop19Tax)}/yr</strong> ({currencyFmt.format(calculations.prop19Tax / 12)}/mo) after Prop 19, saving you <strong>{currencyFmt.format(calculations.annualSavings)}/yr</strong> ({currencyFmt.format(calculations.monthlySavings)}/mo).
                    </>
                  )
                ) : calculations.newPurchase > 0 ? (
                  <>
                    At these numbers, your Prop 19 assessed base ({currencyFmt.format(calculations.newAssessedBase)}) is at or above the replacement purchase price ({currencyFmt.format(calculations.newPurchase)}), so standard market reassessment yields the lower estimated Year 1 tax bill at <strong>{currencyFmt.format(calculations.standardTax)}/yr</strong> ({currencyFmt.format(calculations.standardTax / 12)}/mo).
                  </>
                ) : (
                  <>
                    Enter your current Net Taxable Value, departing sale price, and replacement purchase price on the left to see your step-by-step Prop 19 tax transfer savings.
                  </>
                )}
              </div>

              {/* 10-Year Cumulative Savings Box */}
              <div style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '1.25rem',
                textAlign: 'center',
                marginBottom: '1.5rem'
              }}>
                <div style={{ fontSize: '0.8rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.04em' }}>
                  10-Year Cumulative Projected Savings
                </div>
                <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#060a2d', margin: '4px 0' }}>
                  {currencyFmt.format(calculations.cumulativeSavings)}
                </div>
                <p style={{ fontSize: '0.75rem', color: '#64748b', margin: 0 }}>
                  Factoring in the statutory 2% annual Prop 13 maximum assessment cap.
                </p>
              </div>

              <a
                href="#contact"
                style={{
                  display: 'block',
                  width: '100%',
                  textAlign: 'center',
                  backgroundColor: '#060a2d',
                  color: '#ffffff',
                  padding: '14px',
                  borderRadius: '999px',
                  fontWeight: 700,
                  fontSize: '1rem',
                  textDecoration: 'none',
                  boxShadow: '0 4px 12px rgba(6,10,45,0.25)',
                  transition: 'background-color 0.2s'
                }}
              >
                Schedule a Call with Team Insider ↓
              </a>
              <div style={{ textAlign: 'center', marginTop: '10px', fontSize: '0.82rem', color: '#64748b' }}>
                Direct assistance: <strong>(858) 848-5653</strong>
              </div>
            </div>
          </div>

        </div>

        {/* Subtle Save & Share Scenario Bar */}
        <section
          aria-label="Save or share scenario"
          style={{
            marginTop: '2.75rem',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '1.15rem 1.35rem'
          }}
        >
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.65rem' }}>
            Save or Share Scenario
          </div>

          <form
            onSubmit={handleSaveScenario}
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.55rem'
            }}
          >
            <label htmlFor="prop19-scenario-name" style={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0, 0, 0, 0)' }}>
              Scenario Name
            </label>
            <input
              id="prop19-scenario-name"
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Scenario name (e.g., Smith Family – San Diego)"
              style={{
                flex: '1 1 240px',
                minWidth: '200px',
                padding: '0.5rem 0.78rem',
                fontSize: '0.88rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#0f172a'
              }}
            />
            <button
              type="submit"
              title="Save this scenario privately on your device"
              style={{
                padding: '0.5rem 0.95rem',
                fontSize: '0.84rem',
                fontWeight: 700,
                color: '#ffffff',
                backgroundColor: saveFeedback ? '#15803d' : '#334155',
                border: saveFeedback ? '1px solid #15803d' : '1px solid #334155',
                borderRadius: '8px',
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              {saveFeedback ? '✓ Saved' : 'Save Scenario'}
            </button>
            <button
              type="button"
              onClick={() => setIsCompareModalOpen(true)}
              title="Compare 2 to 4 saved properties side by side"
              style={{
                padding: '0.5rem 0.95rem',
                fontSize: '0.84rem',
                fontWeight: 700,
                color: '#ffffff',
                backgroundColor: '#0468e9',
                border: '1px solid #0468e9',
                borderRadius: '8px',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              ⚖️ Compare Properties
              {savedScenarios.length > 0 && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minWidth: '18px',
                    height: '18px',
                    padding: '0 5px',
                    borderRadius: '999px',
                    backgroundColor: 'rgba(255,255,255,0.24)',
                    fontSize: '0.72rem',
                    fontWeight: 800
                  }}
                >
                  {savedScenarios.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleEmailScenario}
              title="Share this scenario via email"
              style={{
                padding: '0.5rem 0.95rem',
                fontSize: '0.84rem',
                fontWeight: 600,
                color: '#060a2d',
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              ✉️ Share by Email
            </button>
            <button
              type="button"
              onClick={handleCopyShareLink}
              title="Copy shareable link to this scenario"
              style={{
                padding: '0.5rem 0.95rem',
                fontSize: '0.84rem',
                fontWeight: 600,
                color: copyFeedback ? '#ffffff' : '#475569',
                backgroundColor: copyFeedback ? '#0468e9' : '#f8fafc',
                border: copyFeedback ? '1px solid #0468e9' : '1px solid #cbd5e1',
                borderRadius: '8px',
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              {copyFeedback ? '✓ Link Copied' : '🔗 Copy Link'}
            </button>
          </form>

          {saveFeedback && (
            <div
              role="status"
              style={{
                marginTop: '0.7rem',
                padding: '0.55rem 0.85rem',
                backgroundColor: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: '8px',
                fontSize: '0.82rem',
                color: '#166534'
              }}
            >
              ✓ Saved <strong>&ldquo;{lastSavedName}&rdquo;</strong> privately on this device.
            </div>
          )}

          {savedScenarios.length > 0 && (
            <div
              style={{
                marginTop: '0.8rem',
                paddingTop: '0.7rem',
                borderTop: '1px solid #f1f5f9',
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.45rem'
              }}
            >
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  color: '#64748b',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  marginRight: '0.2rem'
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
                      padding: '0.26rem 0.65rem',
                      borderRadius: '999px',
                      border: isActive ? '1px solid #060a2d' : '1px solid #cbd5e1',
                      backgroundColor: isActive ? '#060a2d' : '#f8fafc',
                      color: isActive ? '#ffffff' : '#0f172a',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    <span>{sc.name}</span>
                    <span
                      role="button"
                      tabIndex={0}
                      title={`Delete saved scenario "${sc.name}"`}
                      onClick={(e) => handleDeleteSavedScenario(sc.id, e)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleDeleteSavedScenario(sc.id, e);
                        }
                      }}
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        opacity: 0.7,
                        padding: '0 2px'
                      }}
                    >
                      ✕
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <p style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.65rem', marginBottom: 0 }}>
            🔒 Saved scenarios stay privately in your browser on this device. Use <strong>Share by Email</strong> or <strong>Copy Link</strong> to send or back up a scenario.
          </p>
        </section>

        {/* Collapsible Prop 19 Eligibility Q&A */}
        <section
          aria-label="California Proposition 19 Eligibility Q&A"
          style={{
            marginTop: '2.25rem',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '16px',
            padding: '1.75rem',
            boxShadow: '0 10px 25px -5px rgba(15,23,42,0.05)'
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.75rem',
              marginBottom: '1rem'
            }}
          >
            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '2px' }}>
                Eligibility &amp; Timing Rules
              </div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#060a2d', margin: 0 }}>
                California Prop 19 Eligibility Q&amp;A
              </h2>
            </div>
            <button
              type="button"
              onClick={toggleAllFaqs}
              style={{
                padding: '0.4rem 0.85rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#060a2d',
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                cursor: 'pointer'
              }}
            >
              {allFaqsOpen ? 'Collapse All' : 'Expand All'}
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', borderTop: '1px solid #e2e8f0' }}>
            {PROP19_ELIGIBILITY_FAQ.map((item, idx) => {
              const isOpen = openFaqIndices.includes(idx);
              const panelId = `prop19-faq-panel-${idx}`;
              return (
                <div key={item.q} style={{ borderBottom: '1px solid #e2e8f0' }}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleFaq(idx)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '1rem',
                      padding: '1rem 0.25rem',
                      backgroundColor: 'transparent',
                      border: 'none',
                      textAlign: 'left',
                      cursor: 'pointer',
                      color: '#060a2d',
                      fontSize: '0.96rem',
                      fontWeight: 700,
                      lineHeight: 1.4
                    }}
                  >
                    <span>{item.q}</span>
                    <span
                      aria-hidden="true"
                      style={{
                        flexShrink: 0,
                        width: '24px',
                        height: '24px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: '999px',
                        backgroundColor: isOpen ? '#060a2d' : '#f1f5f9',
                        color: isOpen ? '#f2c230' : '#475569',
                        fontSize: '0.85rem',
                        fontWeight: 800,
                        transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.18s ease, background-color 0.18s ease'
                      }}
                    >
                      ▾
                    </span>
                  </button>
                  {isOpen && (
                    <div
                      id={panelId}
                      style={{
                        padding: '0 0.25rem 1.05rem',
                        fontSize: '0.9rem',
                        color: '#334155',
                        lineHeight: 1.65
                      }}
                    >
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <p style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '1rem', marginBottom: 0, lineHeight: 1.5 }}>
            For general informational purposes based on California State Board of Equalization (BOE) guidelines and Revenue &amp; Taxation Code § 69.6. Confirm property-specific eligibility and filing requirements with your County Assessor or a qualified California tax advisor.
          </p>
        </section>

        {/* Embedded Consultation Form Section */}
        <section id="contact" style={{ marginTop: '3.5rem', paddingTop: '2rem', borderTop: '1px solid #e2e8f0' }}>
          <div style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 2.5rem' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, textTransform: 'uppercase', color: '#060a2d', letterSpacing: '0.05em' }}>
              Relocation & Replacement Financing
            </span>
            <h2 style={{ fontSize: '2.25rem', fontWeight: 800, color: '#060a2d', margin: '8px 0 12px' }}>
              Plan Your Move with Confidence
            </h2>
            <p style={{ fontSize: '1.05rem', color: '#64748b', lineHeight: 1.6 }}>
              Need bridge financing, a HELOC on your current property to purchase the replacement first, or a pre-approval letter? 
              Connect with senior mortgage specialists Rakesh Jain and David Sider to walk through your numbers.
            </p>
          </div>

          <div style={{ maxWidth: '640px', margin: '0 auto' }}>
            <ScheduleCallForm source="CA Prop 19 Calculator" />
          </div>
        </section>

      </div>

      <div style={{ marginTop: '4rem' }}>
        <RelatedInsights
          calculatorId="calc-prop19"
          title="Prop 19 & 55+ Relocation Strategy Guides"
          subtitle="Walkthroughs on combining California Prop 19 property tax transfers with retirement financing."
          background="#FFFFFF"
        />
      </div>

      {/* Share by Email Modal */}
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
            padding: '1rem'
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="prop19-email-modal-title"
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '500px',
              border: '2px solid #060a2d',
              boxShadow: '0 25px 50px -12px rgba(6, 10, 45, 0.45)',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                backgroundColor: '#060a2d',
                color: '#ffffff',
                padding: '1rem 1.25rem',
                borderBottom: '3px solid #f2c230',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem'
              }}
            >
              <div>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#f2c230', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  ✉️ Insider Mortgage
                </div>
                <h3 id="prop19-email-modal-title" style={{ margin: '0.15rem 0 0', fontSize: '1.08rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.25 }}>
                  CALIFORNIA PROP 19 CALCULATOR
                </h3>
                <div style={{ fontSize: '0.84rem', fontWeight: 500, color: 'rgba(255, 255, 255, 0.85)', marginTop: '0.1rem' }}>
                  {getEffectiveScenarioName()}
                </div>
              </div>
              <button
                type="button"
                disabled={emailSending}
                onClick={() => setIsEmailModalOpen(false)}
                style={{
                  backgroundColor: 'rgba(255,255,255,0.14)',
                  color: '#ffffff',
                  border: '1px solid rgba(255,255,255,0.28)',
                  borderRadius: '999px',
                  padding: '0.3rem 0.7rem',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer'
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
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#060a2d', marginBottom: '0.3rem' }}>
                  1. Your Email Address <span style={{ color: '#dc2626' }}>*</span>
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
                    border: '1px solid #cbd5e1',
                    fontSize: '0.92rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#060a2d', marginBottom: '0.3rem' }}>
                  2. Share with Others <span style={{ color: '#64748b', fontWeight: 500 }}>(Optional, comma-separated)</span>
                </label>
                <input
                  type="text"
                  value={otherEmails}
                  onChange={(e) => setOtherEmails(e.target.value)}
                  placeholder="client@example.com, realtor@example.com"
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.92rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#060a2d', marginBottom: '0.3rem' }}>
                  3. Prepared For <span style={{ color: '#64748b', fontWeight: 500 }}>(Optional client name shown in email header)</span>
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
                    border: '1px solid #cbd5e1',
                    fontSize: '0.92rem'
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
                  backgroundColor: shareWithTeam ? '#fffbeb' : '#f8fafc',
                  border: shareWithTeam ? '1px solid #f2c230' : '1px solid #e2e8f0',
                  cursor: 'pointer',
                  fontSize: '0.84rem',
                  color: '#0f172a'
                }}
              >
                <input
                  type="checkbox"
                  checked={shareWithTeam}
                  onChange={(e) => setShareWithTeam(e.target.checked)}
                  style={{ marginTop: '2px', width: '17px', height: '17px', accentColor: '#060a2d', cursor: 'pointer' }}
                />
                <span>
                  <strong>Share with David &amp; Rakesh</strong> (<code style={{ fontSize: '0.8rem' }}>dsrj@insidermtg.com</code>)
                  <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>
                    Send a copy to Insider Mortgage for a custom Prop 19 relocation or bridge financing review.
                  </span>
                </span>
              </label>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#060a2d', marginBottom: '0.3rem' }}>
                  Optional Note
                </label>
                <textarea
                  rows={2}
                  value={emailNote}
                  onChange={(e) => setEmailNote(e.target.value)}
                  placeholder="Hi [Name], here's the Prop 19 estimate we discussed. Let me know if you'd like to walk through it."
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.88rem',
                    resize: 'vertical'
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
                    backgroundColor: emailStatus.type === 'success' ? '#f0fdf4' : '#fef2f2',
                    border: emailStatus.type === 'success' ? '1px solid #86efac' : '1px solid #fecaca',
                    color: emailStatus.type === 'success' ? '#166534' : '#b91c1c'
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
                      backgroundColor: '#060a2d',
                      color: '#f2c230',
                      fontSize: '0.85rem',
                      fontWeight: 800,
                      cursor: 'pointer'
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
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#ffffff',
                        color: '#334155',
                        fontSize: '0.85rem',
                        fontWeight: 700,
                        cursor: 'pointer'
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
                        backgroundColor: emailSending ? '#64748b' : '#060a2d',
                        color: '#f2c230',
                        fontSize: '0.85rem',
                        fontWeight: 800,
                        cursor: emailSending ? 'not-allowed' : 'pointer'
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

      <Prop19CompareModal
        isOpen={isCompareModalOpen}
        onClose={() => setIsCompareModalOpen(false)}
        availableScenarios={availableCompareScenarios}
        onLoadScenario={(data, name, rawId) => {
          applyScenarioData(data);
          setScenarioName(name || '');
          setActiveScenarioId(rawId || null);
        }}
      />
    </main>
  );
}
