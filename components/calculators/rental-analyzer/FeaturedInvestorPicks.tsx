'use client';

import React, { useMemo } from 'react';
import { UnderwriteInputs, runUnderwriteModel } from '../../../lib/financial-engine';
import { FeaturedDeal } from './featuredDeals';
import { extractStreetAddress } from './stateDetector';

interface FeaturedInvestorPicksProps {
  deals: FeaturedDeal[];
  baseInputs: UnderwriteInputs;
  activePreset: string;
  onSelectDeal: (deal: FeaturedDeal) => void;
}

const currencyFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

function getUnitTypeBadge(unitCount: 1 | 2 | 3 | 4): string {
  if (unitCount === 1) return '1-Unit';
  if (unitCount === 2) return 'Duplex';
  if (unitCount === 3) return 'Triplex';
  return '4-Plex';
}

function getAreaSubtitle(deal: FeaturedDeal): string {
  if (deal.areaLabel) return deal.areaLabel;
  const addr = deal.inputs.propertyAddress || '';
  const commaIdx = addr.indexOf(',');
  if (commaIdx > -1) {
    return addr.slice(commaIdx + 1).trim();
  }
  return '';
}

function getInitials(name: string): string {
  const parts = name
    .replace(/&/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'IM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function renderCuratorAvatar(deal: FeaturedDeal) {
  const { name, photoUrl } = deal.agent;
  const lower = name.toLowerCase();
  const hasDavid = lower.includes('david');
  const hasRakesh = lower.includes('rakesh');

  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        width={30}
        height={30}
        loading="lazy"
        decoding="async"
        className="ra-curator-avatar"
      />
    );
  }

  if (hasDavid && hasRakesh) {
    return (
      <span className="ra-curator-avatar-pair">
        <img
          src="/david-sider-sm.webp"
          alt="David Sider"
          width={28}
          height={28}
          loading="lazy"
          decoding="async"
          className="ra-curator-avatar"
        />
        <img
          src="/rakesh-jain.webp"
          alt="Rakesh Jain"
          width={28}
          height={28}
          loading="lazy"
          decoding="async"
          className="ra-curator-avatar ra-curator-avatar-overlap"
        />
      </span>
    );
  }

  if (hasDavid) {
    return (
      <img
        src="/david-sider-sm.webp"
        alt="David Sider"
        width={30}
        height={30}
        loading="lazy"
        decoding="async"
        className="ra-curator-avatar"
      />
    );
  }

  if (hasRakesh) {
    return (
      <img
        src="/rakesh-jain.webp"
        alt="Rakesh Jain"
        width={30}
        height={30}
        loading="lazy"
        decoding="async"
        className="ra-curator-avatar"
      />
    );
  }

  return (
    <span className="ra-curator-monogram" aria-hidden="true">
      {getInitials(name)}
    </span>
  );
}

export default function FeaturedInvestorPicks({
  deals,
  baseInputs,
  activePreset,
  onSelectDeal,
}: FeaturedInvestorPicksProps) {
  const dealCards = useMemo(() => {
    return deals.map((deal) => {
      const merged: UnderwriteInputs = {
        ...baseInputs,
        ...deal.inputs,
        units: deal.inputs.units,
      };
      const summary = runUnderwriteModel(merged);
      const basisValue = merged.purchasePrice + (merged.makeReadyCost || 0);
      const rentFactor =
        basisValue > 0 ? (summary.totalMonthlyRent / basisValue) * 100 : 0;
      const capRate = basisValue > 0 ? (summary.year1Noi / basisValue) * 100 : 0;

      const isPartnerAgent =
        deal.agent.curatorRole === 'partner-agent' ||
        (deal.agent.curatorRole !== 'team' &&
          Boolean(deal.agent.brokerage) &&
          !deal.agent.brokerage!.toLowerCase().includes('insider mortgage'));

      const shortBrokerage =
        deal.agent.shortBrokerage ||
        (deal.agent.brokerage ? deal.agent.brokerage.split('·')[0].trim() : '');

      return {
        deal,
        streetTitle: extractStreetAddress(deal.inputs.propertyAddress),
        areaSubtitle: getAreaSubtitle(deal),
        unitBadge: getUnitTypeBadge(deal.inputs.unitCount),
        purchasePrice: merged.purchasePrice,
        rentFactor,
        capRate,
        isPartnerAgent,
        shortBrokerage,
      };
    });
  }, [deals, baseInputs]);

  if (dealCards.length === 0) return null;

  return (
    <section className="no-print ra-featured-section" aria-label="Featured Investor Picks">
      <div className="ra-container">
        <div className="ra-featured-header">
          <div>
            <div className="ra-featured-eyebrow">
              Featured Investor Picks
            </div>
            <div className="ra-featured-subtitle">
              Curated by Team Insider &amp; Partner Real Estate Agents
            </div>
          </div>
          <div className="ra-featured-hint">
            Click any property card to load its full underwriting model
          </div>
        </div>

        <div className="ra-featured-grid">
          {dealCards.map(
            ({
              deal,
              streetTitle,
              areaSubtitle,
              unitBadge,
              purchasePrice,
              rentFactor,
              capRate,
              isPartnerAgent,
              shortBrokerage,
            }) => {
              const isActive = activePreset === deal.id;
              return (
                <button
                  key={deal.id}
                  type="button"
                  onClick={() => onSelectDeal(deal)}
                  aria-pressed={isActive}
                  className={`ra-featured-card${isActive ? ' is-active' : ''}`}
                >
                  {/* Top Row: Property Street / Area + Unit / Loaded Pill */}
                  <div className="ra-featured-card-top">
                    <div style={{ minWidth: 0 }}>
                      <div className="ra-featured-card-title">{streetTitle}</div>
                      {areaSubtitle && (
                        <div className="ra-featured-card-area">{areaSubtitle}</div>
                      )}
                    </div>
                    <div className="ra-featured-card-badges">
                      <span className="ra-featured-unit-pill">{unitBadge}</span>
                      {isActive && (
                        <span className="ra-featured-active-pill">✓ Loaded</span>
                      )}
                    </div>
                  </div>

                  {/* Middle Row: 3-Column Metrics Strip */}
                  <div className="ra-featured-metrics">
                    <div className="ra-featured-metric">
                      <span className="ra-featured-metric-label">Price</span>
                      <span className="ra-featured-metric-value">
                        {currencyFmt.format(purchasePrice)}
                      </span>
                    </div>
                    <div className="ra-featured-metric">
                      <span className="ra-featured-metric-label">Rent Factor</span>
                      <span className="ra-featured-metric-value">
                        {rentFactor.toFixed(2)}%
                      </span>
                    </div>
                    <div className="ra-featured-metric">
                      <span className="ra-featured-metric-label">Cap Rate</span>
                      <span className="ra-featured-metric-value">
                        {capRate.toFixed(2)}%
                      </span>
                    </div>
                  </div>

                  {/* Bottom Row: Curator Attribution + Action Cue */}
                  <div className="ra-featured-curator-row">
                    <div className="ra-featured-curator-left">
                      {renderCuratorAvatar(deal)}
                      <div className="ra-featured-curator-text">
                        <div className="ra-featured-curator-kicker">
                          <span>Curated by</span>
                          {isPartnerAgent && (
                            <span className="ra-partner-tag">Partner Agent</span>
                          )}
                        </div>
                        <div className="ra-featured-curator-name">
                          {deal.agent.name}
                          {shortBrokerage && (
                            <span className="ra-featured-curator-brokerage">
                              {' '}· {shortBrokerage}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="ra-featured-load-cue">
                      {isActive ? 'Viewing' : 'Analyze →'}
                    </span>
                  </div>
                </button>
              );
            }
          )}
        </div>
      </div>
    </section>
  );
}
