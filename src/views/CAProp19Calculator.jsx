"use client";
import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import ScheduleCallForm from '../components/ScheduleCallForm';
import CurrencyInput from '../components/CurrencyInput';
import RelatedInsights from '../components/blog/RelatedInsights';
import { lookupCAZipTaxRate } from '../data/caZipTaxRates';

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
                    {timingMultiplier > 1.0 ? 'Expected Sales Price ($)' : 'Original Home Sale Price ($)'}
                  </label>
                  <CurrencyInput
                    value={salePrice}
                    onChange={setSalePrice}
                    placeholder="$0"
                    max={99999999}
                    style={{ width: '100%', maxWidth: '210px', padding: '11px 14px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.95rem', fontVariantNumeric: 'tabular-nums' }}
                  />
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
                      {timingMultiplier > 1.0 ? 'Expected Purchase Price ($)' : 'New Purchase Price ($)'}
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

        {/* Embedded Consultation Form Section */}
        <section id="contact" style={{ marginTop: '5rem', paddingTop: '2rem', borderTop: '1px solid #e2e8f0' }}>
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
            <ScheduleCallForm source="CA Prop 19 Calculator" title="Schedule Your Prop 19 Consultation" />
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
    </main>
  );
}
