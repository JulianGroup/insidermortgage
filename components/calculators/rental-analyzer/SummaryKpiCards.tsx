'use client';

import React from 'react';
import {
  UnderwriteInputs,
  UnderwriteSummary,
  computeMortgagePmt,
} from '../../../lib/financial-engine';
import { MathMetricKey } from './MathReceiptModal';
import InitialMonthlyPitiaCard from './InitialMonthlyPitiaCard';
import { FeaturedDeal, getCuratorRoleBadge } from './featuredDeals';
import { normalizeListingUrl, getListingSourceLabel } from './listingUrl';

interface SummaryKpiCardsProps {
  inputs: UnderwriteInputs;
  summary: UnderwriteSummary;
  isLockedPublic?: boolean;
  onRequestUnlock?: () => void;
  onOpenMath?: (metric: MathMetricKey) => void;
  featuredDeal?: FeaturedDeal | null;
}

const currencyFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

export interface CuratedDealBannerProps {
  featuredDeal: FeaturedDeal;
  propertyAddress?: string;
  compact?: boolean;
}

export function CuratedDealBanner({
  featuredDeal,
  propertyAddress,
  compact = false,
}: CuratedDealBannerProps) {
  const roleBadge = getCuratorRoleBadge(featuredDeal.agent);
  return (
    <div
      style={{
        backgroundColor: 'rgba(239, 181, 30, 0.1)',
        border: '1px solid rgba(239, 181, 30, 0.45)',
        borderRadius: '12px',
        padding: compact ? '0.65rem 0.85rem' : '0.85rem 1rem',
        marginBottom: compact ? 0 : '1.15rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.35rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.45rem',
          fontSize: '0.82rem',
          fontWeight: 700,
          color: '#EFB51E',
        }}
      >
        <span>
          ⭐ Curated Deal · Curated by {featuredDeal.agent.name || '(Enter curator name)'}
        </span>
        {roleBadge && (
          <span
            style={{
              fontSize: '0.7rem',
              fontWeight: 800,
              padding: '0.12rem 0.5rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(239, 181, 30, 0.2)',
              border: '1px solid rgba(239, 181, 30, 0.45)',
              color: '#FDE68A',
            }}
          >
            {roleBadge}
          </span>
        )}
      </div>

      {featuredDeal.agent.brokerage && (
        <div style={{ fontSize: '0.8rem', color: '#CBD5E1', fontWeight: 500, lineHeight: 1.35 }}>
          {featuredDeal.agent.brokerage}
        </div>
      )}

      {featuredDeal.dealHighlight && (
        <div style={{ fontSize: '0.82rem', color: '#E2E8F0', lineHeight: 1.45 }}>
          “{featuredDeal.dealHighlight}”
        </div>
      )}

      {(featuredDeal.agent.phone || featuredDeal.agent.email || featuredDeal.listingUrl) && (
        <div
          className="no-print"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.6rem 1.05rem',
            fontSize: '0.8rem',
            marginTop: '0.1rem',
          }}
        >
          {featuredDeal.agent.phone && (
            <a
              href={`tel:${featuredDeal.agent.phone.replace(/[^+\d]/g, '')}`}
              style={{
                color: '#FFFFFF',
                fontWeight: 700,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              <span>📞</span>
              <span>{featuredDeal.agent.phone}</span>
            </a>
          )}

          {featuredDeal.agent.email && (
            <a
              href={`mailto:${featuredDeal.agent.email}?subject=${encodeURIComponent(
                `Inquiry: ${propertyAddress || featuredDeal.buttonLabel}`
              )}`}
              style={{
                color: '#93C5FD',
                fontWeight: 700,
                textDecoration: 'underline',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              <span>✉️</span>
              <span>{featuredDeal.agent.email}</span>
            </a>
          )}

          {featuredDeal.listingUrl && (
            <a
              href={featuredDeal.listingUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                marginLeft: 'auto',
                color: '#EFB51E',
                fontWeight: 800,
                textDecoration: 'none',
                padding: '0.2rem 0.65rem',
                borderRadius: '999px',
                border: '1px solid rgba(239, 181, 30, 0.5)',
                backgroundColor: 'rgba(239, 181, 30, 0.14)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              🔗 View MLS Listing →
            </a>
          )}
        </div>
      )}
    </div>
  );
}

export default function SummaryKpiCards({
  inputs,
  summary,
  isLockedPublic = false,
  onRequestUnlock,
  onOpenMath,
  featuredDeal = null,
}: SummaryKpiCardsProps) {
  const monthlyCashFlow = summary.year1CashFlow / 12;
  const monthlyNoi = summary.year1Noi / 12;
  const monthlyPi = summary.monthlyPmt;
  const monthlyPropertyTax = (inputs.purchasePrice * inputs.propertyTaxRate) / 12;
  const monthlyInsurance = (inputs.purchasePrice * inputs.insuranceRate) / 12;
  const monthlyHoaFee = inputs.monthlyHoa || 0;
  const totalMonthlyPitia =
    monthlyPi + monthlyPropertyTax + monthlyInsurance + monthlyHoaFee;
  // DSCR Loan Convention: Gross Monthly Rent / Total Monthly PITIA
  const dscr =
    totalMonthlyPitia > 0
      ? Math.round((summary.totalMonthlyRent / totalMonthlyPitia) * 100) / 100
      : 0;
  const aduMultiplier = inputs.unitCount > 1 && inputs.aduCount === 2 ? 2 : 1;
  const aduInYear1 = inputs.aduEnabled && (inputs.aduStartMonth ?? 0) < 12;
  const effectiveAduCostYr1 = aduInYear1 ? (inputs.aduCost || 0) * aduMultiplier : 0;
  const effectiveAduRentYr1 = aduInYear1 ? (inputs.aduRentMonthly || 0) * aduMultiplier : 0;
  const basisValue =
    (inputs.purchasePrice || 0) + (inputs.makeReadyCost || 0) + effectiveAduCostYr1;
  const grossMonthlyRentForRentFactor = summary.totalMonthlyRent + effectiveAduRentYr1;
  const rentFactor =
    basisValue > 0 ? (grossMonthlyRentForRentFactor / basisValue) * 100 : 0;
  const capRate = basisValue > 0 ? (summary.year1Noi / basisValue) * 100 : 0;
  const cocPct =
    summary.initialCashInvested > 0
      ? (summary.year1CashFlow / summary.initialCashInvested) * 100
      : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Investment Overview Hero Card (Always Visible) */}
      <div className="ra-card-navy">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '0.75rem',
            marginBottom: '1.25rem',
          }}
        >
          <div>
            <div
              style={{
                display: 'inline-block',
                fontSize: '0.72rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: '#EFB51E',
                backgroundColor: 'rgba(239, 181, 30, 0.14)',
                border: '1px solid rgba(239, 181, 30, 0.35)',
                padding: '0.2rem 0.65rem',
                borderRadius: '999px',
                marginBottom: '0.4rem',
              }}
            >
              Investment Overview
            </div>
            <h3 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#FFFFFF' }}>
              {inputs.propertyAddress || 'Subject Investment Property'}
            </h3>
            {(() => {
              const safeUrl = normalizeListingUrl(inputs.listingUrl);
              if (!safeUrl || (featuredDeal?.listingUrl && safeUrl === normalizeListingUrl(featuredDeal.listingUrl))) {
                return null;
              }
              const source = getListingSourceLabel(safeUrl);
              return (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="no-print"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    marginTop: '0.4rem',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    color: '#EFB51E',
                    textDecoration: 'underline',
                    textUnderlineOffset: '2px',
                  }}
                >
                  {source === 'Listing' ? 'View Property Listing ↗' : `View Listing on ${source} ↗`}
                </a>
              );
            })()}
          </div>
        </div>

        {featuredDeal && (
          <CuratedDealBanner
            featuredDeal={featuredDeal}
            propertyAddress={inputs.propertyAddress}
          />
        )}

        {/* 4 Core KPI Tiles (2x2 Quadrant) */}
        <div className="ra-kpi-grid">
          {/* Top-Left: Rent Factor */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => onOpenMath?.('rent-factor')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenMath?.('rent-factor');
              }
            }}
            title="Tap to see how Rent Factor is calculated"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              borderRadius: '12px',
              padding: '1rem',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: '1.15rem', color: '#FFFFFF', fontWeight: 800, lineHeight: 1.25 }}>
              Rent Factor
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem',
                marginTop: '0.25rem',
              }}
            >
              <div
                style={{
                  fontSize: '1.5rem',
                  fontWeight: 800,
                  color: '#60A5FA',
                  textDecoration: 'underline',
                  textDecorationStyle: 'dotted',
                  textUnderlineOffset: '4px',
                }}
              >
                {rentFactor.toFixed(2)}%
              </div>
              <span
                className="no-print"
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 700,
                  color: '#93C5FD',
                  backgroundColor: 'rgba(96, 165, 250, 0.16)',
                  border: '1px solid rgba(96, 165, 250, 0.35)',
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                }}
              >
                ∑ Math
              </span>
            </div>
            <div style={{ fontSize: '0.78rem', color: '#CBD5E1', marginTop: '0.3rem', lineHeight: 1.4 }}>
              {currencyFmt.format(Math.round(grossMonthlyRentForRentFactor))}/mo ÷{' '}
              {currencyFmt.format(Math.round(basisValue))}
            </div>
          </div>

          {/* Top-Right: Cap Rate */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => onOpenMath?.('cap-rate')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenMath?.('cap-rate');
              }
            }}
            title="Tap to see how Cap Rate is calculated"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              borderRadius: '12px',
              padding: '1rem',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: '1.15rem', color: '#FFFFFF', fontWeight: 800, lineHeight: 1.25 }}>
              Cap Rate
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem',
                marginTop: '0.25rem',
              }}
            >
              <div
                style={{
                  fontSize: '1.5rem',
                  fontWeight: 800,
                  color: '#EFB51E',
                  textDecoration: 'underline',
                  textDecorationStyle: 'dotted',
                  textUnderlineOffset: '4px',
                }}
              >
                {capRate.toFixed(2)}%
              </div>
              <span
                className="no-print"
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 700,
                  color: '#EFB51E',
                  backgroundColor: 'rgba(239, 181, 30, 0.16)',
                  border: '1px solid rgba(239, 181, 30, 0.35)',
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                }}
              >
                ∑ Math
              </span>
            </div>
            <div style={{ fontSize: '0.78rem', color: '#CBD5E1', marginTop: '0.3rem', lineHeight: 1.4 }}>
              {currencyFmt.format(Math.round(summary.year1Noi))} on{' '}
              {currencyFmt.format(Math.round(basisValue))}
            </div>
          </div>

          {/* Bottom-Left: Cash on Cash (COC) */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => onOpenMath?.('cash-flow')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenMath?.('cash-flow');
              }
            }}
            title="Tap to see how Cash-on-Cash Return & Year 1 Cash Flow are calculated"
            style={{
              backgroundColor:
                monthlyCashFlow >= 0
                  ? 'rgba(34, 197, 94, 0.14)'
                  : 'rgba(248, 113, 113, 0.14)',
              border:
                monthlyCashFlow >= 0
                  ? '1px solid rgba(74, 222, 128, 0.38)'
                  : '1px solid rgba(248, 113, 113, 0.38)',
              borderRadius: '12px',
              padding: '1rem',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: '1.15rem', color: '#FFFFFF', fontWeight: 800, lineHeight: 1.25 }}>
              Cash on Cash (COC)
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem',
                marginTop: '0.25rem',
              }}
            >
              <div
                style={{
                  fontSize: '1.5rem',
                  fontWeight: 800,
                  color: cocPct >= 0 ? '#4ADE80' : '#FCA5A5',
                  textDecoration: 'underline',
                  textDecorationStyle: 'dotted',
                  textUnderlineOffset: '4px',
                }}
              >
                {cocPct.toFixed(2)}%
              </div>
              <span
                className="no-print"
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 700,
                  color: '#FFFFFF',
                  backgroundColor: 'rgba(255, 255, 255, 0.15)',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                }}
              >
                ∑ Math
              </span>
            </div>
            <div style={{ fontSize: '0.78rem', color: '#CBD5E1', marginTop: '0.3rem', lineHeight: 1.4 }}>
              {currencyFmt.format(Math.round(summary.year1CashFlow))}/yr on{' '}
              {currencyFmt.format(Math.round(summary.initialCashInvested))}
            </div>
          </div>

          {/* Bottom-Right: 10-Year Projected ROI */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => onOpenMath?.('profit-10')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenMath?.('profit-10');
              }
            }}
            title="Tap to see how 10-Year Projected ROI & Net Equity are calculated"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              borderRadius: '12px',
              padding: '1rem',
              cursor: 'pointer',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.5rem',
              }}
            >
              <span style={{ fontSize: '1.15rem', color: '#FFFFFF', fontWeight: 800, lineHeight: 1.25 }}>
                10-Year ROI
              </span>
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: '#F9A8D4',
                  backgroundColor: 'rgba(236, 72, 153, 0.16)',
                  border: '1px solid rgba(244, 114, 182, 0.42)',
                  padding: '0.16rem 0.55rem',
                  borderRadius: '999px',
                  lineHeight: 1.2,
                  whiteSpace: 'nowrap',
                }}
              >
                PROJECTED
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem',
                marginTop: '0.25rem',
              }}
            >
              <div
                style={{
                  fontSize: '1.5rem',
                  fontWeight: 800,
                  color: summary.tenYear.totalRoiPct >= 0 ? '#A78BFA' : '#FCA5A5',
                  textDecoration: 'underline',
                  textDecorationStyle: 'dotted',
                  textUnderlineOffset: '4px',
                }}
              >
                {summary.tenYear.totalRoiPct.toFixed(2)}%
              </div>
              <span
                className="no-print"
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 700,
                  color: '#C4B5FD',
                  backgroundColor: 'rgba(167, 139, 250, 0.16)',
                  border: '1px solid rgba(167, 139, 250, 0.35)',
                  padding: '0.1rem 0.4rem',
                  borderRadius: '4px',
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                }}
              >
                ∑ Math
              </span>
            </div>
            <div
              style={{
                fontSize: '0.78rem',
                marginTop: '0.3rem',
                lineHeight: 1.4,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.2rem 0.45rem',
              }}
            >
              <span style={{ whiteSpace: 'nowrap' }}>
                <span style={{ color: '#94A3B8' }}>Profit:</span>{' '}
                <span style={{ color: '#E2E8F0', fontWeight: 600 }}>
                  {currencyFmt.format(Math.round(summary.tenYear.totalProfit))}
                </span>
              </span>
              <span aria-hidden="true" style={{ color: '#94A3B8' }}>•</span>
              <span style={{ whiteSpace: 'nowrap' }}>
                <span style={{ color: '#94A3B8' }}>Equity:</span>{' '}
                <span style={{ color: '#E2E8F0', fontWeight: 600 }}>
                  {currencyFmt.format(Math.round(summary.tenYear.netSaleProceeds))}
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Loan Structure / Recast / Interest-Only Payment Period Note (Only when ARM, I/O, or 15/20-Yr Fixed) */}
      {(() => {
        const isArm = inputs.loanType === 'arm';
        const effectiveTermYears = isArm ? 30 : (inputs.loanTermYears || 30);
        const armFixedYears = isArm ? (inputs.armFixedYears || 7) : effectiveTermYears;
        const ioAllowed = isArm || effectiveTermYears >= 30;
        const isIo = Boolean(inputs.interestOnly && ioAllowed);
        const isCustomLoan = isArm || isIo || effectiveTermYears !== 30;
        if (!isCustomLoan || summary.loanAmount <= 0) return null;

        const std30Pi = computeMortgagePmt(summary.loanAmount, inputs.interestRate, 30);
        const monthlyDiffVsStd = summary.monthlyPmt - std30Pi;

        if (isArm && armFixedYears < 10 && summary.postRecastMonthlyPmt !== undefined) {
          const remainingYears = Math.max(1, 30 - armFixedYears);
          const postRate =
            inputs.armPostFixedRate !== undefined
              ? inputs.armPostFixedRate
              : inputs.interestRate + 0.01;
          const delta = summary.postRecastMonthlyPmt - summary.monthlyPmt;
          return (
            <div
              style={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderLeft: '4px solid #EFB51E',
                borderRadius: '12px',
                padding: '0.9rem 1.1rem',
                boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)',
              }}
            >
              <div
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: '#92400E',
                  marginBottom: '0.3rem',
                }}
              >
                Year {armFixedYears + 1}–10 Recast Preview (In 10-Yr Pro-Forma)
              </div>
              <div style={{ fontSize: '0.84rem', color: '#1E293B', lineHeight: 1.5 }}>
                After the{' '}
                <strong style={{ color: '#060A2D' }}>
                  {armFixedYears}-year {isIo ? 'Interest-Only payment period' : 'fixed period'}
                </strong>
                , the remaining balance (
                <strong style={{ color: '#060A2D' }}>
                  {currencyFmt.format(Math.round(summary.recastBalance ?? summary.loanAmount))}
                </strong>
                ) amortizes over{' '}
                <strong style={{ color: '#060A2D' }}>{remainingYears} years</strong> at the assumed{' '}
                <strong style={{ color: '#060A2D' }}>{(postRate * 100).toFixed(3)}%</strong> rate:
                <div style={{ marginTop: '0.35rem', fontSize: '0.88rem' }}>
                  Est. Year {armFixedYears + 1} P&amp;I:{' '}
                  <strong style={{ color: '#060A2D' }}>
                    {currencyFmt.format(Math.round(summary.postRecastMonthlyPmt))}/mo
                  </strong>{' '}
                  <span
                    style={{
                      color: delta >= 0 ? '#B91C1C' : '#15803D',
                      fontWeight: 700,
                    }}
                  >
                    ({delta >= 0 ? '+' : ''}
                    {currencyFmt.format(Math.round(delta))}/mo vs Yr 1)
                  </span>
                </div>
              </div>
            </div>
          );
        }

        if (isIo && summary.postRecastMonthlyPmt !== undefined) {
          const ioYears = isArm ? armFixedYears : 10;
          const postIoYears = Math.max(1, effectiveTermYears - ioYears);
          return (
            <div
              style={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderLeft: '4px solid #EFB51E',
                borderRadius: '12px',
                padding: '0.9rem 1.1rem',
                boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)',
              }}
            >
              <div
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: '#92400E',
                  marginBottom: '0.3rem',
                }}
              >
                Interest-Only Payment Period
              </div>
              <div style={{ fontSize: '0.84rem', color: '#1E293B', lineHeight: 1.5 }}>
                <strong style={{ color: '#060A2D' }}>Years 1–{ioYears}</strong> are Interest-Only (
                <strong style={{ color: '#060A2D' }}>
                  {currencyFmt.format(Math.round(summary.monthlyPmt))}/mo
                </strong>{' '}
                — saving{' '}
                <strong style={{ color: '#15803D' }}>
                  {currencyFmt.format(Math.round(Math.abs(monthlyDiffVsStd)))}/mo
                </strong>{' '}
                vs 30-Yr amortizing). In Year {ioYears + 1}, principal amortization begins over the
                remaining <strong style={{ color: '#060A2D' }}>{postIoYears} years</strong> (
                <strong style={{ color: '#060A2D' }}>
                  {currencyFmt.format(Math.round(summary.postRecastMonthlyPmt))}/mo
                </strong>{' '}
                at {(inputs.interestRate * 100).toFixed(3)}%).
              </div>
            </div>
          );
        }

        if (!isArm && effectiveTermYears < 30) {
          return (
            <div
              style={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderLeft: '4px solid #16A34A',
                borderRadius: '12px',
                padding: '0.9rem 1.1rem',
                boxShadow: '0 4px 12px rgba(15, 23, 42, 0.04)',
              }}
            >
              <div
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: '#166534',
                  marginBottom: '0.3rem',
                }}
              >
                Fully Amortizing Fixed Payment
              </div>
              <div style={{ fontSize: '0.84rem', color: '#1E293B', lineHeight: 1.5 }}>
                P&amp;I stays locked at{' '}
                <strong style={{ color: '#060A2D' }}>
                  {currencyFmt.format(Math.round(summary.monthlyPmt))}/mo
                </strong>{' '}
                for all {effectiveTermYears} years — building equity faster than a 30-Yr Fixed (+
                {currencyFmt.format(Math.round(Math.max(0, monthlyDiffVsStd)))}/mo higher payment).
              </div>
            </div>
          );
        }

        return null;
      })()}

      {/* Monthly Housing Payment Breakdown (Above 5-Yr & 10-Yr Exit Horizon Return Cards) */}
      <InitialMonthlyPitiaCard
        inputs={inputs}
        totalMonthlyRent={summary.totalMonthlyRent}
        onOpenMath={onOpenMath}
      />

      {/* 5-Year & 10-Year Exit Horizon Return Cards */}
      <div style={{ position: 'relative' }}>
        <div className={`ra-horizon-grid ${isLockedPublic ? 'ra-locked-blur' : ''}`}>
          {/* 5-Year Exit Horizon */}
          <div className="ra-card" style={{ border: '2px solid #060A2D' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '0.9rem',
              }}
            >
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                  Medium-Term Exit
                </div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#060A2D' }}>
                  5-Year Horizon Returns
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onOpenMath?.('irr-5')}
                title="Tap to see how 5-Year IRR is calculated"
                style={{
                  backgroundColor: '#060A2D',
                  color: '#EFB51E',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '999px',
                  border: '1px dashed rgba(239, 181, 30, 0.65)',
                  fontWeight: 800,
                  fontSize: '0.92rem',
                  textAlign: 'center',
                  display: 'inline-flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  lineHeight: 1.2,
                  minWidth: '88px',
                  flexShrink: 0,
                  cursor: 'pointer',
                }}
              >
                <span>{summary.fiveYear.irrPct.toFixed(2)}%</span>
                <span style={{ fontSize: '0.7rem', letterSpacing: '0.04em' }}>IRR · ∑</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', fontSize: '0.88rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', borderBottom: '1px dashed #E2E8F0', paddingBottom: '0.45rem' }}>
                <span style={{ color: '#64748B' }}>Projected Year 5 Value:</span>
                <span style={{ fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap', flexShrink: 0 }}>
                  {currencyFmt.format(Math.round(summary.fiveYear.propertyValue))}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', borderBottom: '1px dashed #E2E8F0', paddingBottom: '0.45rem' }}>
                <span style={{ color: '#64748B' }}>Remaining Loan Balance:</span>
                <span style={{ fontWeight: 600, color: '#475569', whiteSpace: 'nowrap', flexShrink: 0 }}>
                  {currencyFmt.format(Math.round(summary.fiveYear.remainingBalance))}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', borderBottom: '1px dashed #E2E8F0', paddingBottom: '0.45rem' }}>
                <span style={{ color: '#64748B' }}>Net Sale Proceeds (after 5% cost):</span>
                <span style={{ fontWeight: 700, color: '#060A2D', whiteSpace: 'nowrap', flexShrink: 0 }}>
                  {currencyFmt.format(Math.round(summary.fiveYear.netSaleProceeds))}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', borderBottom: '1px dashed #E2E8F0', paddingBottom: '0.45rem' }}>
                <span style={{ color: '#64748B' }}>5-Yr Cumulative Cash Flow:</span>
                <span
                  style={{
                    fontWeight: 700,
                    color: summary.fiveYear.cumulativeCashFlow >= 0 ? '#15803D' : '#B91C1C',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {currencyFmt.format(Math.round(summary.fiveYear.cumulativeCashFlow))}
                </span>
              </div>
              <div
                role="button"
                tabIndex={0}
                onClick={() => onOpenMath?.('profit-5')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenMath?.('profit-5');
                  }
                }}
                title="Tap to see how Net 5-Year Profit & ROI are calculated"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                  paddingTop: '0.35rem',
                  cursor: 'pointer',
                }}
              >
                <span style={{ fontWeight: 700, color: '#060A2D' }}>
                  Net 5-Yr Lifetime Profit:{' '}
                  <span
                    className="no-print"
                    style={{
                      display: 'inline-block',
                      whiteSpace: 'nowrap',
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      color: '#0468E9',
                      backgroundColor: '#EFF6FF',
                      border: '1px solid #BFDBFE',
                      padding: '0.08rem 0.35rem',
                      borderRadius: '4px',
                      marginLeft: '0.25rem',
                      verticalAlign: 'middle',
                    }}
                  >
                    ∑ Math
                  </span>
                </span>
                <div style={{ textAlign: 'right' }}>
                  <div
                    style={{
                      fontSize: '1.15rem',
                      fontWeight: 800,
                      color: '#15803D',
                      lineHeight: 1.2,
                      textDecoration: 'underline',
                      textDecorationStyle: 'dotted',
                      textUnderlineOffset: '3px',
                    }}
                  >
                    {currencyFmt.format(Math.round(summary.fiveYear.totalProfit))}
                  </div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#15803D', marginTop: '2px' }}>
                    {summary.fiveYear.totalRoiPct.toFixed(1)}% ROI
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 10-Year Exit Horizon */}
          <div className="ra-card" style={{ border: '2px solid #060A2D' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '0.9rem',
              }}
            >
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#0468E9', textTransform: 'uppercase' }}>
                  Long-Term Wealth Horizon
                </div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#060A2D' }}>
                  10-Year Horizon Returns
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onOpenMath?.('irr-10')}
                title="Tap to see how 10-Year IRR is calculated"
                style={{
                  backgroundColor: '#EFB51E',
                  color: '#060A2D',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '999px',
                  border: '1px dashed #060A2D',
                  fontWeight: 900,
                  fontSize: '0.92rem',
                  textAlign: 'center',
                  display: 'inline-flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  lineHeight: 1.2,
                  minWidth: '88px',
                  flexShrink: 0,
                  cursor: 'pointer',
                }}
              >
                <span>{summary.tenYear.irrPct.toFixed(2)}%</span>
                <span style={{ fontSize: '0.7rem', letterSpacing: '0.04em' }}>IRR · ∑</span>
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', fontSize: '0.88rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', borderBottom: '1px dashed #E2E8F0', paddingBottom: '0.45rem' }}>
                <span style={{ color: '#64748B' }}>Projected Year 10 Value:</span>
                <span style={{ fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap', flexShrink: 0 }}>
                  {currencyFmt.format(Math.round(summary.tenYear.propertyValue))}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', borderBottom: '1px dashed #E2E8F0', paddingBottom: '0.45rem' }}>
                <span style={{ color: '#64748B' }}>Remaining Loan Balance:</span>
                <span style={{ fontWeight: 600, color: '#475569', whiteSpace: 'nowrap', flexShrink: 0 }}>
                  {currencyFmt.format(Math.round(summary.tenYear.remainingBalance))}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', borderBottom: '1px dashed #E2E8F0', paddingBottom: '0.45rem' }}>
                <span style={{ color: '#64748B' }}>Net Sale Proceeds (after 5% cost):</span>
                <span style={{ fontWeight: 700, color: '#060A2D', whiteSpace: 'nowrap', flexShrink: 0 }}>
                  {currencyFmt.format(Math.round(summary.tenYear.netSaleProceeds))}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem', borderBottom: '1px dashed #E2E8F0', paddingBottom: '0.45rem' }}>
                <span style={{ color: '#64748B' }}>10-Yr Cumulative Cash Flow:</span>
                <span
                  style={{
                    fontWeight: 700,
                    color: summary.tenYear.cumulativeCashFlow >= 0 ? '#15803D' : '#B91C1C',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {currencyFmt.format(Math.round(summary.tenYear.cumulativeCashFlow))}
                </span>
              </div>
              <div
                role="button"
                tabIndex={0}
                onClick={() => onOpenMath?.('profit-10')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenMath?.('profit-10');
                  }
                }}
                title="Tap to see how Net 10-Year Profit & ROI are calculated"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                  paddingTop: '0.35rem',
                  cursor: 'pointer',
                }}
              >
                <span style={{ fontWeight: 700, color: '#060A2D' }}>
                  Net 10-Yr Lifetime Profit:{' '}
                  <span
                    className="no-print"
                    style={{
                      display: 'inline-block',
                      whiteSpace: 'nowrap',
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      color: '#0468E9',
                      backgroundColor: '#EFF6FF',
                      border: '1px solid #BFDBFE',
                      padding: '0.08rem 0.35rem',
                      borderRadius: '4px',
                      marginLeft: '0.25rem',
                      verticalAlign: 'middle',
                    }}
                  >
                    ∑ Math
                  </span>
                </span>
                <div style={{ textAlign: 'right' }}>
                  <div
                    style={{
                      fontSize: '1.15rem',
                      fontWeight: 800,
                      color: '#15803D',
                      lineHeight: 1.2,
                      textDecoration: 'underline',
                      textDecorationStyle: 'dotted',
                      textUnderlineOffset: '3px',
                    }}
                  >
                    {currencyFmt.format(Math.round(summary.tenYear.totalProfit))}
                  </div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#15803D', marginTop: '2px' }}>
                    {summary.tenYear.totalRoiPct.toFixed(1)}% ROI
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Public Teaser Lock Overlay on 5-Yr / 10-Yr Return Cards */}
        {isLockedPublic && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(255, 255, 255, 0.72)',
              backdropFilter: 'blur(3px)',
              borderRadius: '16px',
              padding: '1.5rem',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                backgroundColor: '#FFFFFF',
                border: '2px solid #060A2D',
                borderRadius: '16px',
                padding: '1.35rem 1.75rem',
                maxWidth: '460px',
                boxShadow: '0 20px 30px -10px rgba(6, 10, 45, 0.2)',
              }}
            >
              <div
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  color: '#0468E9',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  marginBottom: '0.35rem',
                }}
              >
                5-Year &amp; 10-Year IRR + Equity Projection Ready
              </div>
              <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.15rem', color: '#060A2D' }}>
                Unlock Full 10-Year Pro-Forma, IRR &amp; ADU/Refi Report
              </h3>
              <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: '#475569', lineHeight: 1.5 }}>
                See your exact 5-year and 10-year Internal Rate of Return (IRR), net sale proceeds,
                and interactive ADU &amp; Refinance scenarios.
              </p>
              <button
                type="button"
                onClick={onRequestUnlock}
                style={{
                  backgroundColor: '#EFB51E',
                  color: '#060A2D',
                  fontWeight: 800,
                  fontSize: '0.92rem',
                  padding: '0.7rem 1.4rem',
                  borderRadius: '999px',
                  border: 'none',
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(239, 181, 30, 0.4)',
                }}
              >
                Unlock Full 10-Year Pro-Forma &amp; PDF →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
