'use client';

import React, { useMemo } from 'react';
import {
  UnderwriteInputs,
  UnderwriteSummary,
  runUnderwriteModel,
  computeMortgagePmt,
  getLoanProgramLabel,
} from '../../../lib/financial-engine';
import { detectPropertyState, extractStreetAddress } from './stateDetector';
import { getDealClassification } from './dealClassifier';
import { computeUnderwritingInsights } from './underwritingInsights';
import { normalizeListingUrl } from './listingUrl';
import { FeaturedDeal } from './featuredDeals';

interface RentalAnalyzerPrintReportProps {
  inputs: UnderwriteInputs;
  summary: UnderwriteSummary;
  featuredDeal?: FeaturedDeal | null;
  isCuratedModified?: boolean;
}

const currencyFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

export default function RentalAnalyzerPrintReport({
  inputs,
  summary,
  featuredDeal = null,
  isCuratedModified = false,
}: RentalAnalyzerPrintReportProps) {
  const stateInfo = useMemo(
    () => detectPropertyState(inputs.propertyAddress),
    [inputs.propertyAddress]
  );

  const price = inputs.purchasePrice || 0;
  const downPaymentDollar = Math.round(price * inputs.downPaymentPct);
  const loanAmountDollar = Math.round(price - downPaymentDollar);

  // PITIA computation
  const monthlyPi = computeMortgagePmt(
    loanAmountDollar,
    inputs.interestRate,
    inputs.loanTermYears || 30
  );
  const monthlyPropertyTax = (price * inputs.propertyTaxRate) / 12;
  const monthlyInsurance = (price * inputs.insuranceRate) / 12;
  const monthlyHoaFee = inputs.monthlyHoa || 0;
  const totalMonthlyPitia =
    monthlyPi + monthlyPropertyTax + monthlyInsurance + monthlyHoaFee;

  const monthlyNoi = summary.year1Noi / 12;
  const monthlyCf = summary.year1CashFlow / 12;
  const aduMultiplier = inputs.unitCount > 1 && inputs.aduCount === 2 ? 2 : 1;
  const aduInYear1 = Boolean(inputs.aduEnabled && (inputs.aduStartMonth ?? 0) < 12);
  const effectiveAduCostYr1 = aduInYear1 ? (inputs.aduCost || 0) * aduMultiplier : 0;
  const effectiveAduRentYr1 = aduInYear1 ? (inputs.aduRentMonthly || 0) * aduMultiplier : 0;
  const basisValue = price + (inputs.makeReadyCost || 0) + effectiveAduCostYr1;
  const grossMonthlyRentForRentFactor = summary.totalMonthlyRent + effectiveAduRentYr1;
  const rentFactor =
    basisValue > 0 ? (grossMonthlyRentForRentFactor / basisValue) * 100 : 0;
  const capRate = basisValue > 0 ? (summary.year1Noi / basisValue) * 100 : 0;
  // Standard Residential DSCR Loan Convention: Gross Monthly Rent / Total Monthly PITIA
  // Rounded to 2 decimals so every label/branch matches the displayed figure.
  const dscr =
    totalMonthlyPitia > 0
      ? Math.round((summary.totalMonthlyRent / totalMonthlyPitia) * 100) / 100
      : 0;
  const cashOnCashYr1 =
    summary.initialCashInvested > 0
      ? (summary.year1CashFlow / summary.initialCashInvested) * 100
      : 0;

  // Counterfactual simulation for refinance narrative
  const refiSim = useMemo(() => {
    if (inputs.refiEnabled) return null;
    return runUnderwriteModel({
      ...inputs,
      refiEnabled: true,
      refiYear: inputs.refiYear ?? 3,
      refiNewRate: inputs.refiNewRate ?? 0.0625,
      refiReset30: true,
    });
  }, [inputs]);

  const breakEvenRow = summary.schedule.find((r) => r.netCashFlow >= 0);
  const breakEvenYear = breakEvenRow ? breakEvenRow.year : null;

  const insights = useMemo(
    () => computeUnderwritingInsights(inputs, summary),
    [inputs, summary]
  );

  // Dynamic Deal Classification Tagline
  const { badgeText } = getDealClassification({
    purchasePrice: price,
    totalMonthlyRent: summary.totalMonthlyRent,
    monthlyCf,
    dscr,
    totalMonthlyPitia,
    tenYearIrrPct: summary.tenYear.irrPct,
    breakEvenYear,
  });

  const principalPaydown10Yr = Math.max(
    0,
    summary.loanAmount - summary.tenYear.remainingBalance
  );

  const unitTypeLabel =
    inputs.unitCount === 1 ? '1 Unit' : `${inputs.unitCount} Units`;

  const nowDate = new Date();
  const shortPrintDate = `${String(nowDate.getMonth() + 1).padStart(2, '0')}/${String(
    nowDate.getDate()
  ).padStart(2, '0')}/${String(nowDate.getFullYear()).slice(-2)}`;

  // Heading Line 1 (Property Address/Title) and Line 2 (Area / Market Subtitle)
  const rawAddress = (inputs.propertyAddress || '').trim();
  const commaIdx = rawAddress.indexOf(',');
  const headerAreaSubtitle =
    featuredDeal?.areaLabel?.trim() ||
    (commaIdx > -1 ? rawAddress.slice(commaIdx + 1).trim() : '');
  const headerPropertyTitle =
    headerAreaSubtitle && rawAddress
      ? extractStreetAddress(rawAddress)
      : rawAddress || 'Subject Investment Property';

  const safeListingUrl = normalizeListingUrl(
    inputs.listingUrl || featuredDeal?.listingUrl || ''
  );

  // Dynamic section numbering (reduces by 1 when there are no Curator's Highlights)
  const curatorHighlightsText = featuredDeal?.dealHighlight?.trim() || '';
  const hasCuratorHighlights = Boolean(curatorHighlightsText);
  const propertyNotesText = inputs.propertyNotes?.trim() || '';
  const propertyNotesNum = hasCuratorHighlights ? 8 : 7;
  const assumptionsNum = hasCuratorHighlights ? 9 : 8;
  const proformaNum = hasCuratorHighlights ? 10 : 9;
  const analysisNum = hasCuratorHighlights ? 11 : 10;

  return (
    <div className="ra-print-report" aria-hidden="true">
      {/* ============================================================== */}
      {/* PAGE 1: EXECUTIVE UNDERWRITING OVERVIEW & WEALTH HORIZONS      */}
      {/* ============================================================== */}
      <section className="ra-print-page ra-print-page-1">
        {/* Header Bar */}
        <header className="ra-print-header">
          <div className="ra-print-brand-col">
            <div className="ra-print-main-title">
              <div>RENTAL PROPERTY</div>
              <div>INVESTMENT ANALYSIS</div>
            </div>
            <div className="ra-print-source-meta">
              <div className="ra-print-source-line">
                {featuredDeal
                  ? `Curated Property – ${featuredDeal.agent.name}`
                  : 'User-Generated Property'}
              </div>
              {featuredDeal ? (
                <>
                  {featuredDeal.agent.email && (
                    <div className="ra-print-source-email">
                      {featuredDeal.agent.email}
                    </div>
                  )}
                  {featuredDeal.agent.phone && (
                    <div className="ra-print-source-phone">
                      {featuredDeal.agent.phone}
                    </div>
                  )}
                  {isCuratedModified && (
                    <div className="ra-print-source-modified">
                      Data Modified by User
                    </div>
                  )}
                </>
              ) : (
                <div className="ra-print-source-spacer">&nbsp;</div>
              )}
            </div>
          </div>

          <div className="ra-print-meta-col">
            <div className="ra-print-address">{headerPropertyTitle}</div>
            <div className="ra-print-area-line">
              {headerAreaSubtitle || '\u00A0'}
            </div>
            <div className="ra-print-units-line">{unitTypeLabel}</div>
            {safeListingUrl && (
              <div className="ra-print-listing-line">
                <a
                  href={safeListingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View Property Listing
                </a>
              </div>
            )}
          </div>
        </header>

        {/* 3-Column Top Grid: Rent Schedule | Financing | Monthly Housing Payment */}
        <div className="ra-print-grid-3">
          {/* Col 1: Rent Schedule */}
          <div className="ra-print-panel">
            <div className="ra-print-panel-title">
              <span className="ra-print-num-badge">1</span>
              <span>Unit Rent Schedule</span>
            </div>
            <table className="ra-print-mini-table">
              <tbody>
                {inputs.units.map((unit, idx) => (
                  <tr key={unit.id || idx}>
                    <td className="ra-print-unit-lbl">
                      {unit.label || `Unit ${idx + 1}`}
                    </td>
                    <td className="ra-print-unit-val">
                      {currencyFmt.format(unit.monthlyRent || 0)}/mo
                    </td>
                  </tr>
                ))}
                {inputs.aduEnabled && (
                  <tr className="ra-print-highlight-row">
                    <td className="ra-print-unit-lbl">
                      Detached ADU ({inputs.aduCount === 2 ? '2 Units' : '1 Unit'})
                    </td>
                    <td className="ra-print-unit-val">
                      +{currencyFmt.format((inputs.aduRentMonthly ?? 2200) * (inputs.aduCount === 2 ? 2 : 1))}/mo
                    </td>
                  </tr>
                )}
                <tr className="ra-print-total-row">
                  <td>Total Scheduled Gross Rent</td>
                  <td className="ra-print-total-val">
                    {currencyFmt.format(summary.totalMonthlyRent)}/mo
                  </td>
                </tr>
              </tbody>
            </table>
            <div className="ra-print-panel-foot">
              Annual GSR: {currencyFmt.format(summary.totalMonthlyRent * 12)}/yr
            </div>
          </div>

          {/* Col 2: Acquisition & Loan Terms */}
          <div className="ra-print-panel">
            <div className="ra-print-panel-title">
              <span className="ra-print-num-badge">2</span>
              <span>Acquisition &amp; Financing</span>
            </div>
            <div className="ra-print-kv-list">
              <div className="ra-print-kv">
                <span>Purchase Price</span>
                <strong>{currencyFmt.format(inputs.purchasePrice)}</strong>
              </div>
              <div className="ra-print-kv">
                <span>Down Payment ({Math.round(inputs.downPaymentPct * 100)}%)</span>
                <strong>{currencyFmt.format(downPaymentDollar)}</strong>
              </div>
              <div className="ra-print-kv">
                <span>Loan Amount ({getLoanProgramLabel(inputs)})</span>
                <strong>{currencyFmt.format(loanAmountDollar)}</strong>
              </div>
              <div className="ra-print-kv">
                <span>Interest Rate</span>
                <strong>{(inputs.interestRate * 100).toFixed(3)}%</strong>
              </div>
              <div className="ra-print-kv">
                <span>Purchase Closing Costs</span>
                <strong>{currencyFmt.format(inputs.closingCosts || 0)}</strong>
              </div>
              <div className="ra-print-kv">
                <span>Make-Ready / Rehab Budget</span>
                <strong>{currencyFmt.format(inputs.makeReadyCost)}</strong>
              </div>
              <div className="ra-print-kv ra-print-kv-total">
                <span>Total Cash Invested</span>
                <strong className="ra-print-accent-text">
                  {currencyFmt.format(summary.initialCashInvested)}
                </strong>
              </div>
            </div>
          </div>

          {/* Col 3: Initial Monthly PITIA Breakdown Box */}
          <div className="ra-print-pitia-box">
            <div className="ra-print-pitia-head">
              <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                <div className="ra-print-pitia-title-row">
                  <span className="ra-print-num-badge">3</span>
                  <span className="ra-print-pitia-sub">Monthly Housing Payment Breakdown</span>
                </div>
                <div className="ra-print-pitia-title">Initial Monthly PITIA</div>
              </div>
              <div className="ra-print-pitia-badge">
                {currencyFmt.format(Math.round(totalMonthlyPitia))}
                <span className="ra-print-pitia-mo">/mo</span>
              </div>
            </div>

            {/* Color-Coded Segmented Progress Bar */}
            {totalMonthlyPitia > 0 && (
              <div className="ra-print-pitia-bar">
                <div
                  style={{
                    width: `${(monthlyPi / totalMonthlyPitia) * 100}%`,
                    backgroundColor: '#060A2D',
                  }}
                  title="P&I"
                />
                <div
                  style={{
                    width: `${(monthlyPropertyTax / totalMonthlyPitia) * 100}%`,
                    backgroundColor: '#0468E9',
                  }}
                  title="Taxes"
                />
                <div
                  style={{
                    width: `${(monthlyInsurance / totalMonthlyPitia) * 100}%`,
                    backgroundColor: '#EFB51E',
                  }}
                  title="Insurance"
                />
                {monthlyHoaFee > 0 && (
                  <div
                    style={{
                      width: `${(monthlyHoaFee / totalMonthlyPitia) * 100}%`,
                      backgroundColor: '#10B981',
                    }}
                    title="HOA"
                  />
                )}
              </div>
            )}

            {/* 4 Line Items with Colored Dots */}
            <div className="ra-print-pitia-items">
              <div className="ra-print-pitia-item">
                <span className="ra-print-pitia-item-label">
                  <span className="ra-print-dot dot-navy" />
                  {inputs.interestOnly && (inputs.loanType === 'arm' || (inputs.loanTermYears || 30) >= 30)
                    ? 'Interest-Only (I/O)'
                    : 'Principal & Interest (P&I)'}
                </span>
                <strong>{currencyFmt.format(Math.round(monthlyPi))}/mo</strong>
              </div>

              <div className="ra-print-pitia-item">
                <span className="ra-print-pitia-item-label">
                  <span className="ra-print-dot dot-blue" />
                  Property Taxes ({(inputs.propertyTaxRate * 100).toFixed(2)}%)
                </span>
                <strong>{currencyFmt.format(Math.round(monthlyPropertyTax))}/mo</strong>
              </div>

              <div className="ra-print-pitia-item">
                <span className="ra-print-pitia-item-label">
                  <span className="ra-print-dot dot-gold" />
                  Home Insurance ({(inputs.insuranceRate * 100).toFixed(2)}%)
                </span>
                <strong>{currencyFmt.format(Math.round(monthlyInsurance))}/mo</strong>
              </div>

              <div className="ra-print-pitia-item">
                <span className="ra-print-pitia-item-label">
                  <span className="ra-print-dot dot-green" />
                  HOA / Association Fees
                </span>
                <strong>{currencyFmt.format(monthlyHoaFee)}/mo</strong>
              </div>
            </div>

            <div className="ra-print-pitia-annual">
              <span>Annualized Total PITIA:</span>
              <strong>{currencyFmt.format(Math.round(totalMonthlyPitia * 12))}/yr</strong>
            </div>
          </div>
        </div>

        {/* Financial Snapshot (Clean Executive Card - Light Background & Centered 2x3 Grid) */}
        <div className="ra-print-hero-card light">
          <div className="ra-print-hero-header light">
            <div className="ra-print-hero-badge dark" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <span className="ra-print-num-badge">4</span>
              <span>FINANCIAL SNAPSHOT</span>
            </div>
          </div>

          {/* Centered 2-Column (2x3) Grid Design: Rent Factor | DSCR / NOI | CAP Rate / Cash on Cash | 10yr ROI */}
          <div className="ra-print-hero-kpis two-col centered">
            {/* Row 1, Col 1: Rent Factor */}
            <div className="ra-print-kpi-box light accent-blue">
              <div className="ra-print-kpi-label dark">Rent Factor</div>
              <div className="ra-print-kpi-val navy">{rentFactor.toFixed(2)}%</div>
              <div className="ra-print-kpi-sub dark">
                {currencyFmt.format(Math.round(grossMonthlyRentForRentFactor))}/mo ÷ {currencyFmt.format(Math.round(basisValue))} basis
              </div>
            </div>

            {/* Row 1, Col 2: DSCR */}
            <div className={`ra-print-kpi-box light ${dscr >= 1.0 ? 'accent-green' : 'accent-gold'}`}>
              <div className="ra-print-kpi-label dark">DSCR</div>
              <div className={`ra-print-kpi-val ${dscr >= 1.0 ? 'green' : 'navy'}`}>
                {dscr.toFixed(2)}x
              </div>
              <div className="ra-print-kpi-sub dark">
                {currencyFmt.format(Math.round(summary.totalMonthlyRent))}/mo Rent ÷ {currencyFmt.format(Math.round(totalMonthlyPitia))}/mo PITIA
              </div>
            </div>

            {/* Row 2, Col 1: NOI */}
            <div className="ra-print-kpi-box light accent-green">
              <div className="ra-print-kpi-label dark">NOI</div>
              <div className="ra-print-kpi-val green">{currencyFmt.format(Math.round(summary.year1Noi))}/yr</div>
              <div className="ra-print-kpi-sub dark">
                {currencyFmt.format(Math.round(monthlyNoi))}/mo after all operating expenses (no mortgage)
              </div>
            </div>

            {/* Row 2, Col 2: CAP Rate */}
            <div className="ra-print-kpi-box light accent-navy">
              <div className="ra-print-kpi-label dark">CAP Rate</div>
              <div className="ra-print-kpi-val navy">{capRate.toFixed(2)}%</div>
              <div className="ra-print-kpi-sub dark">
                Year 1 NOI ÷ {currencyFmt.format(Math.round(basisValue))} total cost basis
              </div>
            </div>

            {/* Row 3, Col 1: Cash on Cash */}
            <div className={`ra-print-kpi-box light ${cashOnCashYr1 >= 0 ? 'accent-green' : 'accent-red'}`}>
              <div className="ra-print-kpi-label dark">Cash on Cash</div>
              <div className={`ra-print-kpi-val ${cashOnCashYr1 >= 0 ? 'green' : 'red'}`}>
                {cashOnCashYr1.toFixed(2)}%
              </div>
              <div className="ra-print-kpi-sub dark">
                {monthlyCf >= 0 ? '+' : ''}{currencyFmt.format(Math.round(monthlyCf))}/mo ({summary.year1CashFlow >= 0 ? '+' : ''}{currencyFmt.format(Math.round(summary.year1CashFlow))}/yr) on {currencyFmt.format(summary.initialCashInvested)}
              </div>
            </div>

            {/* Row 3, Col 2: 10yr ROI */}
            <div className={`ra-print-kpi-box light ${summary.tenYear.totalRoiPct >= 0 ? 'accent-blue' : 'accent-red'}`}>
              <div className="ra-print-kpi-label dark">10yr ROI</div>
              <div className={`ra-print-kpi-val ${summary.tenYear.totalRoiPct >= 0 ? 'navy' : 'red'}`}>
                {summary.tenYear.totalRoiPct.toFixed(1)}%
              </div>
              <div className="ra-print-kpi-sub dark">
                Net Profit: {summary.tenYear.totalProfit >= 0 ? '+' : ''}{currencyFmt.format(Math.round(summary.tenYear.totalProfit))} · {summary.tenYear.irrPct.toFixed(2)}% IRR
              </div>
            </div>
          </div>
        </div>

        {/* 5-Year & 10-Year Horizon Returns (Side-by-Side Cards) */}
        <div className="ra-print-horizons-grid">
          {/* 5-Year Horizon */}
          <div className="ra-print-horizon-card">
            <div className="ra-print-horizon-head">
              <div>
                <div className="ra-print-horizon-sub-row">
                  <span className="ra-print-num-badge">5</span>
                  <span className="ra-print-horizon-sub">MEDIUM-TERM EXIT</span>
                </div>
                <div className="ra-print-horizon-title">5-Year Horizon Returns</div>
              </div>
              <div className="ra-print-irr-badge">
                <span className="ra-print-irr-num">{summary.fiveYear.irrPct.toFixed(2)}%</span>
                <span className="ra-print-irr-label">5-YR IRR</span>
              </div>
            </div>
            <div className="ra-print-horizon-body">
              <div className="ra-print-kv">
                <span>Projected Year 5 Property Value</span>
                <strong>{currencyFmt.format(Math.round(summary.fiveYear.propertyValue))}</strong>
              </div>
              <div className="ra-print-kv">
                <span>Remaining Loan Balance</span>
                <strong>{currencyFmt.format(Math.round(summary.fiveYear.remainingBalance))}</strong>
              </div>
              <div className="ra-print-kv">
                <span>Net Sale Proceeds (after 5% costs)</span>
                <strong>{currencyFmt.format(Math.round(summary.fiveYear.netSaleProceeds))}</strong>
              </div>
              <div className="ra-print-kv">
                <span>5-Yr Cumulative Cash Flow</span>
                <strong className={summary.fiveYear.cumulativeCashFlow >= 0 ? 'pos-txt' : 'neg-txt'}>
                  {currencyFmt.format(Math.round(summary.fiveYear.cumulativeCashFlow))}
                </strong>
              </div>
              <div className="ra-print-kv ra-print-kv-highlight">
                <span>Net 5-Yr Lifetime Profit</span>
                <strong className="ra-print-green-txt">
                  {currencyFmt.format(Math.round(summary.fiveYear.totalProfit))}
                  <span className="ra-print-roi-tag"> ({summary.fiveYear.totalRoiPct.toFixed(1)}% ROI)</span>
                </strong>
              </div>
            </div>
          </div>

          {/* 10-Year Horizon */}
          <div className="ra-print-horizon-card">
            <div className="ra-print-horizon-head">
              <div>
                <div className="ra-print-horizon-sub-row">
                  <span className="ra-print-num-badge">6</span>
                  <span className="ra-print-horizon-sub">LONG-TERM EXIT</span>
                </div>
                <div className="ra-print-horizon-title">10-Year Horizon Returns</div>
              </div>
              <div className="ra-print-irr-badge gold">
                <span className="ra-print-irr-num">{summary.tenYear.irrPct.toFixed(2)}%</span>
                <span className="ra-print-irr-label">10-YR IRR</span>
              </div>
            </div>
            <div className="ra-print-horizon-body">
              <div className="ra-print-kv">
                <span>Projected Year 10 Property Value</span>
                <strong>{currencyFmt.format(Math.round(summary.tenYear.propertyValue))}</strong>
              </div>
              <div className="ra-print-kv">
                <span>Remaining Loan Balance (Paydown: {currencyFmt.format(Math.round(principalPaydown10Yr))})</span>
                <strong>{currencyFmt.format(Math.round(summary.tenYear.remainingBalance))}</strong>
              </div>
              <div className="ra-print-kv">
                <span>Net Sale Proceeds (after 5% costs)</span>
                <strong>{currencyFmt.format(Math.round(summary.tenYear.netSaleProceeds))}</strong>
              </div>
              <div className="ra-print-kv">
                <span>10-Yr Cumulative Cash Flow</span>
                <strong className={summary.tenYear.cumulativeCashFlow >= 0 ? 'pos-txt' : 'neg-txt'}>
                  {currencyFmt.format(Math.round(summary.tenYear.cumulativeCashFlow))}
                </strong>
              </div>
              <div className="ra-print-kv ra-print-kv-highlight">
                <span>Net 10-Yr Lifetime Profit</span>
                <strong className="ra-print-green-txt">
                  {currencyFmt.format(Math.round(summary.tenYear.totalProfit))}
                  <span className="ra-print-roi-tag"> ({summary.tenYear.totalRoiPct.toFixed(1)}% ROI)</span>
                </strong>
              </div>
            </div>
          </div>
        </div>

        {/* Notes Row: Curator's Highlights (7) + Property Notes (8), or full-width Property Notes (7) */}
        <div className={`ra-print-notes-grid ${hasCuratorHighlights ? 'two-col' : 'one-col'}`}>
          {hasCuratorHighlights && (
            <div className="ra-print-note-card curator">
              <div className="ra-print-note-head">
                <span className="ra-print-num-badge">7</span>
                <span>CURATOR&apos;S HIGHLIGHTS</span>
              </div>
              <div className="ra-print-note-body">{curatorHighlightsText}</div>
            </div>
          )}

          <div className="ra-print-note-card">
            <div className="ra-print-note-head">
              <span className="ra-print-num-badge">{propertyNotesNum}</span>
              <span>PROPERTY NOTES</span>
            </div>
            <div className="ra-print-note-body">
              {propertyNotesText || 'No additional property notes entered.'}
            </div>
          </div>
        </div>

        {/* Assumptions & What-If Scenario Box */}
        <div className="ra-print-assumptions-box">
          <div className="ra-print-assumptions-head">
            <span className="ra-print-num-badge">{assumptionsNum}</span>
            <span className="ra-print-assumptions-title">ASSUMPTIONS</span>
          </div>
          <div className="ra-print-assumptions-row">
            <span className="ra-print-assumptions-text">
              Rent Growth: <strong>{(inputs.annualRentGrowth * 100).toFixed(1)}%/yr</strong>
            </span>
            <span className="ra-print-dot-sep">·</span>
            <span className="ra-print-assumptions-text">
              Appreciation: <strong>{(inputs.annualAppreciation * 100).toFixed(1)}%/yr</strong>
            </span>
            <span className="ra-print-dot-sep">·</span>
            <span className="ra-print-assumptions-text">
              Tax Escalation: <strong>{((inputs.propertyTaxGrowthRate ?? 0.02) * 100).toFixed(0)}%/yr</strong>
            </span>
            <span className="ra-print-dot-sep">·</span>
            <span className="ra-print-assumptions-text">
              Ins Escalation: <strong>{((inputs.insuranceGrowthRate ?? 0.05) * 100).toFixed(0)}%/yr</strong>
            </span>
            <span className="ra-print-dot-sep">·</span>
            <span className="ra-print-assumptions-text">
              Maintenance: <strong>${inputs.monthlyMaintenance ?? 200}/mo</strong>
            </span>
            <span className="ra-print-dot-sep">·</span>
            <span className="ra-print-assumptions-text">
              Selling Cost: <strong>{(inputs.sellingCostPct * 100).toFixed(1)}%</strong>
            </span>
            <span className="ra-print-dot-sep">·</span>
            <span className="ra-print-assumptions-text">
              Rehab Value Lift: <strong>1:1 to Property Value</strong> (Closing Costs: Cash In Only)
            </span>
          </div>
          {(inputs.refiEnabled || inputs.aduEnabled) && (
            <div className="ra-print-assumptions-row value-add">
              <span className="ra-print-assumptions-title gold">ACTIVE WHAT-IF:</span>
              {inputs.refiEnabled && (
                <span className="ra-print-assumptions-text">
                  Refinance modeled in Year {inputs.refiYear ?? 3} @ {((inputs.refiNewRate ?? 0.0625) * 100).toFixed(2)}%
                </span>
              )}
              {inputs.refiEnabled && inputs.aduEnabled && <span className="ra-print-dot-sep">·</span>}
              {inputs.aduEnabled && (
                <span className="ra-print-assumptions-text">
                  Detached ADU modeled (+{currencyFmt.format(inputs.aduRentMonthly ?? 2200)}/mo)
                </span>
              )}
            </div>
          )}
        </div>

        {/* Page 1 Footer */}
        <footer className="ra-print-page-footer">
          <span>Insider Mortgage · Investment Property Underwriting Report</span>
          <span>Confidential &amp; Proprietary Analysis</span>
          <span>Print Date: {shortPrintDate} &nbsp; Page 1 of 2</span>
        </footer>
      </section>

      {/* ============================================================== */}
      {/* PAGE 2: 10-YEAR PRO-FORMA SCHEDULE & AI UNDERWRITING VERDICT  */}
      {/* ============================================================== */}
      <section className="ra-print-page ra-print-page-2">
        {/* Header Bar */}
        <header className="ra-print-header mini">
          <div className="ra-print-brand-col">
            <div className="ra-print-logo-row">
              <span className="ra-print-brand-name">INSIDER MORTGAGE</span>
              <span className="ra-print-brand-tag">PRO-FORMA SCHEDULE &amp; ADVISOR MEMO</span>
            </div>
          </div>
          <div className="ra-print-meta-col right">
            <div className="ra-print-address-sm">{headerPropertyTitle}</div>
            <div className="ra-print-submeta-sm">Print Date: {shortPrintDate}</div>
          </div>
        </header>

        {/* 10-Year Annual Operating & Equity Pro-Forma Schedule Table */}
        <div className="ra-print-table-section">
          <div className="ra-print-section-title">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span className="ra-print-num-badge">{proformaNum}</span>
              <span>10-Year Annual Operating &amp; Equity Pro-Forma Schedule</span>
            </span>
            <span className="ra-print-section-sub">
              Compounding {(inputs.annualRentGrowth * 100).toFixed(1)}% rent, {(inputs.annualAppreciation * 100).toFixed(1)}% apprec, {((inputs.propertyTaxGrowthRate ?? 0.02) * 100).toFixed(0)}% tax &amp; {((inputs.insuranceGrowthRate ?? 0.05) * 100).toFixed(0)}% ins escalation
            </span>
          </div>

          <table className="ra-print-proforma-table">
            <thead>
              <tr>
                <th>Metric</th>
                {summary.schedule.map((row) => {
                  const isRefiStart =
                    inputs.refiEnabled && row.year === (inputs.refiYear ?? 3) + 1;
                  const isMilestone = row.year === 5 || row.year === 10;
                  return (
                    <th
                      key={row.year}
                      className={isMilestone ? 'ra-th-milestone' : ''}
                    >
                      Yr {row.year}
                      {isRefiStart && <span className="ra-th-refi">Refi</span>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {(() => {
                const cumulativeCashFlowByYear = new Map<number, number>();
                let runningCashFlow = 0;
                for (const r of summary.schedule) {
                  runningCashFlow += r.netCashFlow;
                  cumulativeCashFlowByYear.set(r.year, runningCashFlow);
                }

                type PrintMetricRow =
                  | { type: 'subhead'; key: string; label: string }
                  | {
                      type?: 'metric';
                      key: string;
                      label: string;
                      rowClassName?: string;
                      labelClassName?: string;
                      render: (row: (typeof summary.schedule)[number]) => {
                        text: string;
                        cellClassName?: string;
                      };
                    };

                const metricRows: PrintMetricRow[] = [
                  {
                    key: 'monthlyGrossRent',
                    label: 'Gross Rent (Monthly)',
                    labelClassName: 'ra-td-bold',
                    render: (row) => ({
                      text: currencyFmt.format(Math.round(row.monthlyGrossRent)),
                    }),
                  },
                  {
                    type: 'subhead',
                    key: 'annualSubhead',
                    label: 'Annual',
                  },
                  {
                    key: 'effectiveGrossIncome',
                    label: 'Effective Gross (EGI)',
                    labelClassName: 'ra-td-bold',
                    render: (row) => ({
                      text: currencyFmt.format(Math.round(row.effectiveGrossIncome)),
                    }),
                  },
                  {
                    key: 'operatingExpenses',
                    label: 'Operating Expenses',
                    render: (row) => ({
                      text: `-${currencyFmt.format(Math.round(row.operatingExpenses))}`,
                      cellClassName: 'ra-td-muted',
                    }),
                  },
                  {
                    key: 'noi',
                    label: 'Net Operating Income (NOI)',
                    labelClassName: 'ra-td-bold',
                    render: (row) => ({
                      text: currencyFmt.format(Math.round(row.noi)),
                      cellClassName: 'ra-td-bold',
                    }),
                  },
                  {
                    key: 'annualDebtService',
                    label: 'Debt Service',
                    render: (row) => ({
                      text: `-${currencyFmt.format(Math.round(row.annualDebtService))}`,
                      cellClassName: 'ra-td-muted',
                    }),
                  },
                  {
                    key: 'netCashFlow',
                    label: 'Net Cash Flow',
                    labelClassName: 'ra-td-bold',
                    render: (row) => ({
                      text: currencyFmt.format(Math.round(row.netCashFlow)),
                      cellClassName: `ra-td-bold ${row.netCashFlow >= 0 ? 'ra-td-pos' : 'ra-td-neg'}`,
                    }),
                  },
                  {
                    key: 'monthlyCashFlow',
                    label: 'Net Cash Flow (Monthly)',
                    labelClassName: 'ra-td-bold',
                    render: (row) => ({
                      text: `${currencyFmt.format(Math.round(row.netCashFlow / 12))}/mo`,
                      cellClassName: row.netCashFlow >= 0 ? 'ra-td-pos' : 'ra-td-neg',
                    }),
                  },
                  {
                    key: 'cumulativeCashFlow',
                    label: 'Cumulative Cash Flow',
                    labelClassName: 'ra-td-bold',
                    render: (row) => {
                      if (row.year === 1) {
                        return { text: '—', cellClassName: 'ra-td-muted' };
                      }
                      const cumCf = cumulativeCashFlowByYear.get(row.year) ?? 0;
                      return {
                        text: currencyFmt.format(Math.round(cumCf)),
                        cellClassName: `ra-td-bold ${cumCf >= 0 ? 'ra-td-pos' : 'ra-td-neg'}`,
                      };
                    },
                  },
                  {
                    key: 'propertyValue',
                    label: 'Property Value',
                    rowClassName: 'ra-print-equity-row ra-print-equity-start',
                    labelClassName: 'ra-td-bold',
                    render: (row) => ({
                      text: currencyFmt.format(Math.round(row.propertyValue)),
                    }),
                  },
                  {
                    key: 'remainingBalance',
                    label: 'Loan Balance',
                    rowClassName: 'ra-print-equity-row',
                    render: (row) => ({
                      text: currencyFmt.format(Math.round(row.remainingBalance)),
                      cellClassName: 'ra-td-muted',
                    }),
                  },
                  {
                    key: 'netSaleEquity',
                    label: `Net Equity (After ${(inputs.sellingCostPct * 100).toFixed(0)}% Costs)`,
                    rowClassName: 'ra-print-equity-row ra-print-equity-end',
                    labelClassName: 'ra-td-bold ra-td-blue',
                    render: (row) => {
                      const netSaleEquity =
                        row.propertyValue * (1 - inputs.sellingCostPct) - row.remainingBalance;
                      return {
                        text: currencyFmt.format(Math.round(netSaleEquity)),
                        cellClassName: 'ra-td-bold ra-td-blue',
                      };
                    },
                  },
                ];

                return metricRows.map((metric) => {
                  if (metric.type === 'subhead') {
                    return (
                      <tr key={metric.key} className="ra-print-subhead-row">
                        <td colSpan={summary.schedule.length + 1}>{metric.label}</td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={metric.key} className={metric.rowClassName || ''}>
                      <td className={`ra-td-metric ${metric.labelClassName || ''}`}>
                        {metric.label}
                      </td>
                      {summary.schedule.map((row) => {
                        const isRefiStart =
                          inputs.refiEnabled && row.year === (inputs.refiYear ?? 3) + 1;
                        const isMilestone = row.year === 5 || row.year === 10;
                        const cell = metric.render(row);
                        return (
                          <td
                            key={row.year}
                            className={[
                              isMilestone || isRefiStart ? 'ra-print-highlight-col' : '',
                              cell.cellClassName || '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                          >
                            {cell.text}
                          </td>
                        );
                      })}
                    </tr>
                  );
                });
              })()}
            </tbody>
          </table>
        </div>

        {/* Investment Underwriting Analysis */}
        <div className="ra-print-ai-section">
          <div className="ra-print-ai-header">
            <div className="ra-print-ai-title">
              <span className="ra-print-num-badge dark">{analysisNum}</span>
              <span>Investment Underwriting Analysis</span>
            </div>
            <span className="ra-print-deal-badge">✦ {badgeText}</span>
          </div>
          <div className="ra-print-ai-subtitle">
            Holding cost, break-even levers, and appreciation stress test
          </div>

          <div className="ra-print-ai-grid">
            {/* Memo 1: Verdict */}
            <div className="ra-print-ai-card border-navy">
              <div className="ra-print-ai-card-title">1. Verdict: What It Costs to Hold</div>
              <p className="ra-print-verdict-headline">{insights.verdictHeadline}</p>
              <p>{insights.verdictText}</p>
            </div>

            {/* Memo 2: What It Would Take */}
            <div className="ra-print-ai-card border-blue">
              <div className="ra-print-ai-card-title">2. What It Would Take to Break Even on Day 1</div>
              <div className="ra-print-lever-list">
                {insights.levers.map((l) => (
                  <div key={l.label} className="ra-print-lever-row">
                    <span className="ra-print-lever-label">{l.label}</span>
                    <strong className="ra-print-lever-value">{l.value}</strong>
                    <span className="ra-print-lever-note">{l.note}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Memo 3: Stress Test */}
            <div className="ra-print-ai-card border-green">
              <div className="ra-print-ai-card-title">3. Stress Test: Appreciation Dependence</div>
              <p>
                Gains: appreciation <strong>{currencyFmt.format(Math.round(insights.profitSources.appreciation))}</strong>, paydown{' '}
                <strong>{currencyFmt.format(Math.round(insights.profitSources.principalPaydown))}</strong>, cash flow{' '}
                <strong className={insights.profitSources.cashFlow >= 0 ? 'ra-print-green-txt' : 'ra-print-red-txt'}>
                  {currencyFmt.format(Math.round(insights.profitSources.cashFlow))}
                </strong>
                , less costs <strong>{currencyFmt.format(Math.round(insights.profitSources.frictionCosts))}</strong>.{' '}
                <strong>{insights.profitSources.appreciationSharePct.toFixed(0)}%</strong> from appreciation.
              </p>
              <table className="ra-print-stress-table">
                <thead>
                  <tr>
                    <th>Appreciation</th>
                    <th>10-Yr Profit</th>
                    <th>IRR</th>
                  </tr>
                </thead>
                <tbody>
                  {insights.stress.map((s) => (
                    <tr key={s.label}>
                      <td>{s.label}</td>
                      <td className={s.totalProfit >= 0 ? 'ra-print-green-txt' : 'ra-print-red-txt'}>
                        {currencyFmt.format(Math.round(s.totalProfit))}
                      </td>
                      <td>{s.irrPct === null ? 'n/m' : `${s.irrPct.toFixed(2)}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Memo 4: Strategic Value-Add Levers */}
            <div className="ra-print-ai-card border-gold">
              <div className="ra-print-ai-card-title">4. Strategic Value-Add Opportunities</div>
              <ul className="ra-print-memo-list">
                {inputs.refiEnabled ? (
                  <li>
                    <strong>Active Refinance (Year {inputs.refiYear ?? 3}):</strong> New rate of {((inputs.refiNewRate ?? 0.0625) * 100).toFixed(2)}% lifts Year {(inputs.refiYear ?? 3) + 1} cash flow to {currencyFmt.format(Math.round((summary.schedule[inputs.refiYear ?? 3]?.netCashFlow ?? 0) / 12))}/mo.
                  </li>
                ) : refiSim ? (
                  <li>
                    <strong>Rate-Drop Refinance Upside:</strong> Modeling a Year {inputs.refiYear ?? 3} refi at {((inputs.refiNewRate ?? 0.0625) * 100).toFixed(2)}% would boost 10-Year Profit by <strong className="ra-print-green-txt">+{currencyFmt.format(Math.round(refiSim.tenYear.totalProfit - summary.tenYear.totalProfit))}</strong> and lift 10-Yr IRR to <strong>{refiSim.tenYear.irrPct.toFixed(2)}%</strong>.
                  </li>
                ) : null}
                {inputs.aduEnabled && (
                  <li>
                    <strong>Active ADU Value-Add:</strong> Generating {currencyFmt.format((inputs.aduRentMonthly ?? 2200) * (inputs.unitCount > 1 && inputs.aduCount === 2 ? 2 : 1))}/mo supplemental rent expands Year 10 asset value to {currencyFmt.format(Math.round(summary.tenYear.propertyValue))}.
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>

        {/* Contact Information & Licensing Box */}
        <div className="ra-print-contact-section">
          <div className={`ra-print-officers-grid ${stateInfo.isRakeshOnly ? 'single' : 'dual'}`}>
            {/* If CA or Other: Show David Sider */}
            {!stateInfo.isRakeshOnly && (
              <div className="ra-print-officer-card">
                <div className="ra-print-officer-name">David Sider</div>
                <div className="ra-print-officer-role">Managing Partner &amp; Broker</div>
                <div className="ra-print-officer-licenses">
                  NMLS #254108 · CA DRE #01193796
                </div>
                <div className="ra-print-officer-contact">
                  <span>Phone: <strong>(858) 967-5777</strong></span>
                  <span>·</span>
                  <span>Email: <strong>DSider@InsiderMtg.com</strong></span>
                </div>
              </div>
            )}

            {/* Rakesh Jain (Always Included) */}
            <div className="ra-print-officer-card">
              <div className="ra-print-officer-name">Rakesh Jain</div>
              <div className="ra-print-officer-role">Senior Loan Officer &amp; Partner</div>
              <div className="ra-print-officer-licenses">
                NMLS #240594 · {stateInfo.rakeshLicense}
                {!stateInfo.isRakeshOnly && ' · AZ #1050797 · FL #LO121680 · UT #13917645 · WA #MLO-240594'}
              </div>
              <div className="ra-print-officer-contact">
                <span>Phone: <strong>(858) 848-5653</strong></span>
                <span>·</span>
                <span>Email: <strong>Rjain@insidermtg.com</strong></span>
              </div>
            </div>
          </div>

          {/* Compliance & Regulatory Disclaimer */}
          <div className="ra-print-compliance-note">
            <div className="ra-print-eho-row">
              <span className="ra-print-eho-badge">🏠 EQUAL HOUSING LENDER</span>
              <span>Office: 12230 El Camino Real #100, San Diego, CA 92130 · www.insidermortgage.com</span>
            </div>
            <div className="ra-print-disclaimer-text">
              C2 Financial Corporation (NMLS #135622) is licensed in CA (DRE #01821025 / CFLL #603L442), AZ (#BK-2009362), FL (#MLD2635), UT (UDRE #13748829), and WA (#MB135622). This underwriting scenario analysis is prepared for educational and investment modeling purposes only and does not constitute a commitment to lend. Rates, terms, and guidelines are subject to property appraisal, investor guidelines, and borrower qualification.
            </div>
          </div>
        </div>

        {/* Page 2 Footer */}
        <footer className="ra-print-page-footer">
          <span>Insider Mortgage · Investment Property Underwriting Report</span>
          <span>Confidential &amp; Proprietary Analysis</span>
          <span>Print Date: {shortPrintDate} &nbsp; Page 2 of 2</span>
        </footer>
      </section>
    </div>
  );
}
