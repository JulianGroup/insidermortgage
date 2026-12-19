'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UnderwriteInputs, runUnderwriteModel } from '../../../lib/financial-engine';
import { FeaturedDeal, getCuratorRoleBadge } from './featuredDeals';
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

      const curatorBadge = getCuratorRoleBadge(deal.agent);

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
        curatorBadge,
        shortBrokerage,
      };
    });
  }, [deals, baseInputs]);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = trackRef.current;
    if (!el) return;
    const onResize = () => updateScrollState();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [updateScrollState, dealCards.length]);

  const scrollCarousel = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const firstCard = el.querySelector<HTMLElement>('.ra-featured-card');
    const step = firstCard ? firstCard.offsetWidth + 14 : el.clientWidth * 0.75;
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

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
              Curated by Team Insider, Real Estate Agents &amp; Property Managers
            </div>
          </div>
          <div className="ra-featured-hint">
            Click any property card to load its full underwriting model
          </div>
        </div>

        <div className="ra-featured-carousel">
          <button
            type="button"
            className="ra-carousel-arrow ra-carousel-arrow-left"
            onClick={() => scrollCarousel(-1)}
            disabled={!canScrollLeft}
            aria-label="Scroll curated deals left"
          >
            ‹
          </button>

          <div
            ref={trackRef}
            className="ra-featured-track"
            onScroll={updateScrollState}
          >
          {dealCards.map(
            ({
              deal,
              streetTitle,
              areaSubtitle,
              unitBadge,
              purchasePrice,
              rentFactor,
              capRate,
              curatorBadge,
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
                  {/* Top Row: Property Street / Area + Price + Unit / Loaded Pill */}
                  <div className="ra-featured-card-top">
                    <div style={{ minWidth: 0 }}>
                      <div className="ra-featured-card-title">{streetTitle}</div>
                      <div className="ra-featured-card-area">
                        {areaSubtitle
                          ? `${areaSubtitle} · ${currencyFmt.format(purchasePrice)}`
                          : currencyFmt.format(purchasePrice)}
                      </div>
                    </div>
                    <div className="ra-featured-card-badges">
                      <span className="ra-featured-unit-pill">{unitBadge}</span>
                      {isActive && (
                        <span className="ra-featured-active-pill">✓ Loaded</span>
                      )}
                    </div>
                  </div>

                  {/* Middle Row: Open Rent Factor & Cap Rate + Analyze cue */}
                  <div className="ra-featured-metrics-row">
                    <div className="ra-featured-metrics">
                      <div className="ra-featured-metric">
                        <span className="ra-featured-metric-value">
                          {rentFactor.toFixed(2)}%
                        </span>
                        <span className="ra-featured-metric-label">Rent Factor</span>
                      </div>
                      <div className="ra-featured-metric">
                        <span className="ra-featured-metric-value">
                          {capRate.toFixed(2)}%
                        </span>
                        <span className="ra-featured-metric-label">Cap Rate</span>
                      </div>
                    </div>
                    <span className="ra-featured-load-cue">
                      {isActive ? 'View Results ↓' : 'Analyze →'}
                    </span>
                  </div>

                  {/* Bottom Row: Dedicated Full-Width Curator & Brokerage Attribution */}
                  <div className="ra-featured-curator-row">
                    <div className="ra-featured-curator-left">
                      {renderCuratorAvatar(deal)}
                      <div className="ra-featured-curator-text">
                        <div className="ra-featured-curator-kicker">
                          <span>Curated by</span>
                          {curatorBadge && (
                            <span className="ra-partner-tag">{curatorBadge}</span>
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
                  </div>
                </button>
              );
            }
          )}
          </div>

          <button
            type="button"
            className="ra-carousel-arrow ra-carousel-arrow-right"
            onClick={() => scrollCarousel(1)}
            disabled={!canScrollRight}
            aria-label="Scroll curated deals right"
          >
            ›
          </button>
        </div>
      </div>
    </section>
  );
}
