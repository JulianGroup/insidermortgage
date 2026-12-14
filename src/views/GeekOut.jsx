"use client";
import React from 'react';
import Link from 'next/link';

const GEEK_OUT_CATEGORIES = [
  {
    id: 'calculators',
    title: 'Calculators',
    badge: 'INTERACTIVE TOOLS',
    subtitle: 'Interactive mortgage, tax-savings, payoff, and investment calculators built to run real numbers side by side.',
    items: [
      {
        title: 'Blended Rate Calculator',
        href: '/geek-out/weighted-average',
        description:
          'Calculate the blended interest rate across multiple forms of debt and compare total monthly payments.'
      },
      {
        title: 'Investment Analyzer (1–4 Unit Rental Properties)',
        href: '/tools/rental-analyzer',
        description:
          'Evaluate rental properties using key financial metrics including cash flow, Cash-on-Cash Return, and 10-year projected equity. Compare properties side by side to find investments that fit your goals.'
      },
      {
        title: 'Interactive Active Calculator',
        href: '/geek-out/interactive-active-calculator',
        description:
          'Estimate monthly payments, compare Conventional, FHA, VA, Bank Statement, and DSCR scenarios with closing costs and lender credits, or solve for missing mortgage variables.'
      },
      {
        title: 'Payoff Time Calculator',
        href: '/geek-out/payoff-calculator',
        description:
          'Model refinancing or extra principal payments to see how many months and years you can shave off your loan.'
      },
      {
        title: 'First-Time Buyer Tax Savings Calculator',
        href: '/geek-out/first-time-buyer-tax-savings',
        description:
          'Estimate potential federal and California income tax savings from mortgage interest and property tax deductions.'
      },
      {
        title: 'California Prop 19 Tax Transfer Calculator',
        href: '/CAprop-19-calculator',
        description:
          'Calculate your property tax savings under Prop 19 and compare replacement homes side by side. See how homeowners 55+ can transfer their low tax base.'
      }
    ]
  },
  {
    id: 'resources',
    title: 'Resources',
    badge: 'MARKET DATA & LIMITS',
    subtitle: 'Live bond market trackers, historical rate data, and county loan limit reference tools.',
    items: [
      {
        title: 'MBS Rate Watch',
        href: '/geek-out/mbs-rate-watch',
        description:
          'Live Mortgage-Backed Securities (UMBS 30YR 6.0, 6.5, 7.0) and US 10-Year Treasury Note tracker that auto-updates every minute.'
      },
      {
        title: 'U.S. Prime Rate History',
        href: '/geek-out/prime-rate-history',
        description:
          'Current U.S. Prime Rate, FOMC interest rate vote updates, and every Prime Rate change over the last 10 years (newest to oldest).'
      },
      {
        title: 'Yield Curve',
        href: '/geek-out/yield-curve',
        description:
          'Interactive chart tracking the Treasury Yield Curve to understand its impact on mortgage rates.'
      },
      {
        title: '2027 & 2026 County Loan Limits',
        href: '/geek-out/loan-limits',
        description:
          'Look up the new 2027 (and 2026) maximum conforming and high-balance loan limits by state and county for 1–4 unit properties.'
      }
    ]
  }
];

export default function GeekOut() {
  const totalItems = GEEK_OUT_CATEGORIES.reduce((sum, cat) => sum + cat.items.length, 0);

  return (
    <main className="go-toc-page">
      <link
        href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Montserrat:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        rel="stylesheet"
      />

      {/* Header Banner (Matches TOC layout) */}
      <section className="go-toc-hero">
        <div className="go-toc-container">
          <div className="go-toc-eyebrow-row">
            <span className="go-toc-eyebrow">ANALYTICAL TOOLS &amp; DATA</span>
            <span className="go-toc-total-pill">{totalItems} Tools &amp; Resources</span>
          </div>
          <h1>Geek Out</h1>
          <p>
            Deep dive into our interactive calculators and market data resources built specifically
            for data-driven homebuyers, homeowners, and real estate investors.
          </p>

          {/* Quick Jump Links */}
          <div className="go-toc-jump-nav">
            {GEEK_OUT_CATEGORIES.map((cat) => (
              <a key={cat.id} href={`#${cat.id}`} className="go-toc-jump-pill">
                <span>{cat.title}</span>
                <span className="go-toc-jump-count">{cat.items.length}</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Categorized List Format */}
      <section className="go-toc-body">
        <div className="go-toc-container">
          {GEEK_OUT_CATEGORIES.map((cat) => (
            <div key={cat.id} id={cat.id} className="go-toc-category-section">
              <div className="go-toc-category-header">
                <div className="go-toc-category-title-row">
                  <h2>{cat.title}</h2>
                  <span className="go-toc-category-badge">{cat.badge}</span>
                </div>
                <p>{cat.subtitle}</p>
              </div>

              <ul className="go-toc-list">
                {cat.items.map((item) => (
                  <li key={item.href} className="go-toc-list-item">
                    <Link href={item.href} className="go-toc-list-link">
                      <div className="go-toc-item-main">
                        <div className="go-toc-item-title-line">
                          <span className="go-toc-item-title">{item.title}</span>
                        </div>
                        <p className="go-toc-item-desc">{item.description}</p>
                      </div>

                      <div className="go-toc-item-meta">
                        <span className="go-toc-item-arrow">Open &rarr;</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <style
        dangerouslySetInnerHTML={{
          __html: `
        .go-toc-page {
          font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
          background-color: #F8FAFC;
          color: #0F172A;
          min-height: 100vh;
          padding-bottom: 5rem;
        }

        .go-toc-container {
          max-width: 1060px;
          margin: 0 auto;
          padding: 0 4%;
        }

        .go-toc-hero {
          background: linear-gradient(135deg, #061A33 0%, #0D2D56 100%);
          color: #FFFFFF;
          padding: 3.25rem 0 2.5rem 0;
          border-bottom: 4px solid #F2C230;
        }

        .go-toc-eyebrow-row {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          margin-bottom: 0.85rem;
          flex-wrap: wrap;
        }

        .go-toc-eyebrow {
          display: inline-block;
          font-family: 'Montserrat', sans-serif;
          font-size: 0.74rem;
          font-weight: 800;
          letter-spacing: 1.5px;
          color: #F2C230;
          background: rgba(242, 194, 48, 0.14);
          border: 1px solid rgba(242, 194, 48, 0.35);
          padding: 0.3rem 0.8rem;
          border-radius: 999px;
        }

        .go-toc-total-pill {
          font-family: 'Montserrat', sans-serif;
          font-size: 0.76rem;
          font-weight: 700;
          color: #E2E8F0;
          background: rgba(255, 255, 255, 0.1);
          padding: 0.3rem 0.75rem;
          border-radius: 999px;
        }

        .go-toc-hero h1 {
          font-family: 'Fraunces', Georgia, serif;
          font-size: clamp(1.85rem, 3.4vw, 2.75rem);
          margin: 0 0 0.6rem 0;
          color: #FFFFFF;
        }

        .go-toc-hero p {
          font-size: 1.02rem;
          line-height: 1.6;
          color: rgba(241, 245, 249, 0.85);
          max-width: 700px;
          margin: 0 0 1.65rem 0;
        }

        .go-toc-jump-nav {
          display: flex;
          flex-wrap: wrap;
          gap: 0.55rem;
        }

        .go-toc-jump-pill {
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          padding: 0.45rem 0.9rem;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.18);
          color: #F8FAFC;
          font-size: 0.82rem;
          font-weight: 600;
          text-decoration: none;
          transition: background-color 0.2s ease, border-color 0.2s ease;
        }

        .go-toc-jump-pill:hover {
          background: rgba(242, 194, 48, 0.2);
          border-color: #F2C230;
          color: #FFFFFF;
        }

        .go-toc-jump-count {
          background: #F2C230;
          color: #061A33;
          font-family: 'Montserrat', sans-serif;
          font-weight: 800;
          font-size: 0.7rem;
          padding: 0.08rem 0.42rem;
          border-radius: 999px;
        }

        .go-toc-body {
          padding-top: 3rem;
        }

        .go-toc-category-section {
          margin-bottom: 3.25rem;
          scroll-margin-top: 1.5rem;
        }

        .go-toc-category-header {
          margin-bottom: 0.85rem;
          padding-bottom: 0.65rem;
          border-bottom: 2px solid #061A33;
        }

        .go-toc-category-title-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          flex-wrap: wrap;
        }

        .go-toc-category-header h2 {
          font-family: 'Fraunces', Georgia, serif;
          font-size: clamp(1.35rem, 2.2vw, 1.75rem);
          color: #061A33;
          margin: 0;
        }

        .go-toc-category-badge {
          font-family: 'Montserrat', sans-serif;
          font-size: 0.72rem;
          font-weight: 800;
          letter-spacing: 1px;
          color: #061A33;
          background: #F2C230;
          padding: 0.22rem 0.65rem;
          border-radius: 999px;
        }

        .go-toc-category-header p {
          margin: 0.25rem 0 0 0;
          font-size: 0.92rem;
          color: #475569;
        }

        .go-toc-list {
          list-style: none;
          margin: 0;
          padding: 0;
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: 12px;
          overflow: hidden;
        }

        .go-toc-list-item + .go-toc-list-item {
          border-top: 1px solid #E2E8F0;
        }

        .go-toc-list-link {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1.5rem;
          padding: 1rem 1.35rem;
          text-decoration: none;
          color: inherit;
          transition: background-color 0.15s ease;
        }

        .go-toc-list-link:hover {
          background-color: #F8FAFC;
        }

        .go-toc-item-main {
          flex: 1;
          min-width: 0;
        }

        .go-toc-item-title-line {
          display: flex;
          align-items: center;
          gap: 0.6rem;
          flex-wrap: wrap;
          margin-bottom: 0.25rem;
        }

        .go-toc-item-title {
          font-family: 'Montserrat', sans-serif;
          font-size: 1rem;
          font-weight: 700;
          color: #061A33;
          transition: color 0.15s ease;
        }

        .go-toc-list-link:hover .go-toc-item-title {
          color: #B47D00;
          text-decoration: underline;
        }

        .go-toc-item-desc {
          margin: 0;
          font-size: 0.9rem;
          line-height: 1.45;
          color: #475569;
        }

        .go-toc-item-meta {
          display: flex;
          align-items: center;
          gap: 1rem;
          flex-shrink: 0;
        }

        .go-toc-item-arrow {
          font-family: 'Montserrat', sans-serif;
          font-size: 0.82rem;
          font-weight: 700;
          color: #061A33;
          white-space: nowrap;
          transition: transform 0.15s ease, color 0.15s ease;
        }

        .go-toc-list-link:hover .go-toc-item-arrow {
          color: #B47D00;
          transform: translateX(3px);
        }

        @media (max-width: 720px) {
          .go-toc-list-link {
            flex-direction: column;
            align-items: flex-start;
            gap: 0.65rem;
          }

          .go-toc-item-meta {
            width: 100%;
            justify-content: flex-end;
          }
        }
      `
        }}
      />
    </main>
  );
}
