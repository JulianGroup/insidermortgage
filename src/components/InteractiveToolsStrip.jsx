"use client";
import React from 'react';
import Link from 'next/link';
import './InteractiveToolsStrip.css';

const InteractiveToolsStrip = () => {
  return (
    <section
      className="tools-strip-section"
      aria-labelledby="interactive-tools-title"
    >
      <div className="tools-strip-container">
        <div className="tools-strip-card">
          <div className="tools-strip-left">
            <div className="tools-strip-kicker">Interactive Tools</div>
            <h2 id="interactive-tools-title" className="tools-strip-h2">
              Insider tools,
              <br />
              right in your browser
            </h2>
            <p className="tools-strip-sub">
              Model debt consolidation, HELOC vs. Fixed 2nd payments, or a 10-year rental property
              cash flow forecast privately.
            </p>
            <Link href="/geek-out" className="tools-strip-all-link">
              See all calculators &rarr;
            </Link>
          </div>

          <div className="tools-strip-grid">
            <Link href="/geek-out/weighted-average" className="tools-strip-tile">
              <span className="tools-strip-tile-title">
                Blended Rate &amp; Consolidation Loan
              </span>
              <span className="tools-strip-tile-desc">
                Calculate your combined rate across existing debts and compare a HELOC 2nd vs.
                Fixed 2nd consolidation.
              </span>
              <span className="tools-strip-tile-go">Open calculator &rarr;</span>
            </Link>

            <Link href="/tools/rental-analyzer" className="tools-strip-tile">
              <span className="tools-strip-tile-title">Rental Property Analyzer</span>
              <span className="tools-strip-tile-desc">
                Underwrite cash flow, DSCR, 10-year IRR, and future rate-and-term or cash-out
                refinance scenarios.
              </span>
              <span className="tools-strip-tile-go">Open analyzer &rarr;</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};

export default InteractiveToolsStrip;
