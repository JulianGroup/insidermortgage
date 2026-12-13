"use client";
import React, { useState, useEffect } from 'react';
import './TrustChips.css';

const GOOGLE_REVIEWS_URL =
  'https://search.google.com/local/reviews?placeid=ChIJveC1LxQH3IARnyqTS4mmz80';
const NMLS_CONSUMER_ACCESS_URL = 'https://www.nmlsconsumeraccess.org/';

// Fires separate analytics events for each linked trust card click
function trackChipClick(chipId, headline, placement) {
  if (typeof window === 'undefined') return;

  const payload = {
    event: 'trust_chip_click',
    chip_id: chipId,
    chip_headline: headline,
    chip_placement: placement,
    timestamp: new Date().toISOString()
  };

  if (Array.isArray(window.dataLayer)) {
    window.dataLayer.push(payload);
  }
  if (typeof window.gtag === 'function') {
    window.gtag('event', 'trust_chip_click', {
      chip_id: chipId,
      chip_headline: headline,
      chip_placement: placement
    });
  }
  window.dispatchEvent(new CustomEvent('insider:trust_chip_click', { detail: payload }));
}

const TrustChips = ({
  placement = 'lead-capture',
  compact = false,
  layout = 'row' // 'row' (4 in a row on desktop, 2x2 on tablet/mobile) or 'grid-2x2'
}) => {
  const [reviewStats, setReviewStats] = useState({
    rating: '5.0',
    count: 61
  });

  useEffect(() => {
    let active = true;
    const urls = ['/google-reviews/data/reviews.json'];
    (async () => {
      for (const url of urls) {
        try {
          const res = await fetch(url, { cache: 'no-cache' });
          if (!res.ok) continue;
          const data = await res.json();
          if (active && data) {
            const r = Number(data.averageRating || 5);
            const c = Number(data.totalReviewCount || (data.reviews && data.reviews.length) || 61);
            setReviewStats({
              rating: r.toFixed(1),
              count: c
            });
          }
          break;
        } catch {
          // Try next fallback URL
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const allCards = [
    {
      id: 'chip_1_google_rating',
      analyticsHeadline: `${reviewStats.rating} on Google`,
      title: `${reviewStats.rating} on Google`,
      body: `${reviewStats.count} client reviews`,
      linkText: 'Read Client Reviews',
      href: GOOGLE_REVIEWS_URL,
      icon: (
        <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none" aria-hidden="true">
          <path
            d="M46 10V16M53 13L49 18M57 21L51 23"
            stroke="#EFB51E"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M13 33C13 21.954 21.73 13 32.5 13C43.27 13 52 21.954 52 33C52 44.046 43.27 53 32.5 53C29.15 53 26.0 52.14 23.25 50.62L14 54L16.85 45.2C14.43 41.78 13 37.56 13 33Z"
            fill="#FFFDF5"
            stroke="#0C1764"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path
            d="M32.5 22.5L35.45 28.48L42.05 29.44L37.27 34.1L38.4 40.68L32.5 37.58L26.6 40.68L27.73 34.1L22.95 29.44L29.55 28.48L32.5 22.5Z"
            fill="#EFB51E"
            stroke="#D09B0F"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </svg>
      )
    },
    {
      id: 'chip_2_referred_by_trust',
      analyticsHeadline: 'Trusted & Recommended',
      title: (
        <>
          Trusted &amp;
          <br />
          Recommended
        </>
      ),
      body: 'By clients, CPAs, financial planners, friends and family',
      icon: (
        <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none" aria-hidden="true">
          <rect
            x="6"
            y="22"
            width="11"
            height="18"
            rx="3"
            transform="rotate(-28 11.5 31)"
            fill="#0C1764"
          />
          <rect
            x="47"
            y="22"
            width="11"
            height="18"
            rx="3"
            transform="rotate(28 52.5 31)"
            fill="#EFB51E"
          />
          <path
            d="M18 26L26 22C29 20.5 33 21 36 23.5L46 31C48 32.6 48.2 35.6 46.5 37.5C44.9 39.3 42.1 39.5 40.2 38L34 33"
            fill="#FFFDF5"
            stroke="#0C1764"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M46 26L38 22C35.2 20.6 31.8 21.1 29.5 23.2L24.5 27.8C23.1 29.1 23.2 31.3 24.7 32.4C26.1 33.4 28.1 33.2 29.3 31.9L32 29.2"
            fill="#FEF3C7"
            stroke="#0C1764"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M19 36L29.5 44.5C31.3 46 34 45.7 35.5 43.9C36.8 42.3 36.6 40 35.2 38.6"
            stroke="#0C1764"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M36 42.5C37.8 43.8 40.3 43.4 41.6 41.6C42.8 40 42.5 37.8 41.1 36.5"
            stroke="#0C1764"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M22.5 39.5L25.5 36.5M26.5 42.5L29.5 39.5"
            stroke="#EFB51E"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      )
    },
    {
      id: 'chip_3_nmls_verified',
      analyticsHeadline: 'Licensed & Accountable',
      title: (
        <>
          Licensed &amp;
          <br />
          Accountable
        </>
      ),
      body: (
        <>
          AZ, CA, FL, UT &amp; WA
          <br />
          C2 Financial NMLS #135622
        </>
      ),
      linkText: 'Verify Licensing',
      linkTitle: 'NMLS IDs: 135622 (C2 Financial), 240594 (Rakesh Jain), 254108 (David Sider — CA)',
      href: NMLS_CONSUMER_ACCESS_URL,
      icon: (
        <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none" aria-hidden="true">
          <path
            d="M32 10L50 17V31.5C50 43.2 42.3 51.8 32 55C21.7 51.8 14 43.2 14 31.5V17L32 10Z"
            fill="#FFFDF5"
            stroke="#0C1764"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path
            d="M23.5 32.5L29.5 38.5L41.5 25.5"
            stroke="#EFB51E"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )
    },
    {
      id: 'chip_4_work_directly',
      analyticsHeadline: 'Personal Service: Start to Finish',
      title: (
        <>
          Personal Service:
          <br />
          Start to Finish
        </>
      ),
      body: 'Work directly with David and Rakesh throughout the loan process',
      icon: (
        <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none" aria-hidden="true">
          <circle cx="22.5" cy="22" r="7" fill="#FEF3C7" stroke="#D09B0F" strokeWidth="3" />
          <path
            d="M10 47C10 39.82 15.6 34 22.5 34C29.4 34 35 39.82 35 47"
            fill="#FEF3C7"
            stroke="#D09B0F"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="42" cy="22" r="7" fill="#EEF2FF" stroke="#0C1764" strokeWidth="3" />
          <path
            d="M29.5 47C29.5 39.82 35.1 34 42 34C48.9 34 54.5 39.82 54.5 47"
            fill="#EEF2FF"
            stroke="#0C1764"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )
    }
  ];

  const visibleCards = compact
    ? allCards.filter(
        (c) => c.id === 'chip_1_google_rating' || c.id === 'chip_4_work_directly'
      )
    : allCards;

  return (
    <div
      className={`tc-chips-grid ${
        layout === 'grid-2x2' ? 'tc-layout-2x2' : 'tc-layout-row'
      } ${compact ? 'tc-layout-compact' : ''}`}
      role="region"
      aria-label="Why trust Insider Mortgage"
    >
      {visibleCards.map((card) => (
        <article key={card.id} className="tc-trust-card">
          <div className="tc-card-icon" aria-hidden="true">
            {card.icon}
          </div>
          <h3 className="tc-card-title">{card.title}</h3>
          <p className="tc-card-body">{card.body}</p>
          {card.href && (
            <a
              href={card.href}
              target="_blank"
              rel="noopener noreferrer"
              title={card.linkTitle}
              className="tc-card-link"
              data-analytics-event={card.id}
              onClick={() => trackChipClick(card.id, card.analyticsHeadline, placement)}
            >
              {card.linkText}{' '}
              <span aria-hidden="true">&#8599;</span>
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </article>
      ))}
    </div>
  );
};

export default TrustChips;
