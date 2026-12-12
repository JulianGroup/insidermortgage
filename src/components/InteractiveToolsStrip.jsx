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
            <div className="tools-strip-kicker">
              <span className="tools-strip-kicker-dot" aria-hidden="true" />
              Interactive Tools &bull; Free &amp; Private
            </div>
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
              See all calculators <span className="tools-strip-arrow" aria-hidden="true">&rarr;</span>
            </Link>
          </div>

          <div className="tools-strip-grid">
            <Link href="/geek-out/weighted-average" className="tools-strip-tile">
              <div className="tools-strip-tile-head">
                <span className="tools-strip-tile-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="4" y="2" width="16" height="20" rx="2" />
                    <line x1="8" y1="6" x2="16" y2="6" />
                    <line x1="8" y1="11" x2="8.01" y2="11" />
                    <line x1="12" y1="11" x2="12.01" y2="11" />
                    <line x1="16" y1="11" x2="16.01" y2="11" />
                    <line x1="8" y1="15" x2="8.01" y2="15" />
                    <line x1="12" y1="15" x2="12.01" y2="15" />
                    <line x1="16" y1="15" x2="16.01" y2="15" />
                    <line x1="8" y1="19" x2="12" y2="19" />
                  </svg>
                </span>
                <span className="tools-strip-tile-title">
                  Blended Rate &amp; Consolidation Loan
                </span>
              </div>
              <span className="tools-strip-tile-desc">
                Calculate your combined rate across existing debts and compare a HELOC 2nd vs.
                Fixed 2nd consolidation.
              </span>

              <div className="tools-strip-preview" aria-hidden="true">
                <div className="tools-strip-preview-top">
                  <span className="tools-strip-preview-label">Sample Scenario</span>
                  <span className="tools-strip-savings-pill">Save $640/mo</span>
                </div>
                <div className="tools-strip-bars">
                  <div className="tools-strip-bar-row">
                    <div className="tools-strip-bar-meta">
                      <span>Current Blended Rate</span>
                      <strong>7.85%</strong>
                    </div>
                    <div className="tools-strip-bar-track">
                      <div className="tools-strip-bar-fill tools-strip-bar-fill--muted" style={{ width: '78%' }} />
                    </div>
                  </div>
                  <div className="tools-strip-bar-row">
                    <div className="tools-strip-bar-meta">
                      <span>With 2nd-Position Option</span>
                      <strong className="tools-strip-val-blue">6.12%</strong>
                    </div>
                    <div className="tools-strip-bar-track">
                      <div className="tools-strip-bar-fill tools-strip-bar-fill--blue" style={{ width: '58%' }} />
                    </div>
                  </div>
                </div>
              </div>

              <span className="tools-strip-tile-go">
                Open calculator <span className="tools-strip-arrow" aria-hidden="true">&rarr;</span>
              </span>
            </Link>

            <Link href="/tools/rental-analyzer" className="tools-strip-tile">
              <div className="tools-strip-tile-head">
                <span className="tools-strip-tile-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 10.5L12 3l9 7.5" />
                    <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
                    <path d="M9 17v-4" />
                    <path d="M12 17v-6" />
                    <path d="M15 17v-2" />
                  </svg>
                </span>
                <span className="tools-strip-tile-title">Rental Property Analyzer</span>
              </div>
              <span className="tools-strip-tile-desc">
                Underwrite cash flow, DSCR, 10-year IRR, and future rate-and-term or cash-out
                refinance scenarios.
              </span>

              <div className="tools-strip-preview" aria-hidden="true">
                <div className="tools-strip-preview-top">
                  <span className="tools-strip-preview-label">10-Year Forecast</span>
                  <svg width="64" height="20" viewBox="0 0 64 20" fill="none">
                    <polyline
                      points="2,17 15,14.5 29,11 42,8.5 53,5.5 61,2.5"
                      stroke="#0468e9"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle cx="61" cy="2.5" r="2.5" fill="#EFB51E" />
                  </svg>
                </div>
                <div className="tools-strip-metrics-grid">
                  <div className="tools-strip-metric-box">
                    <span className="tools-strip-metric-lbl">Cash Flow</span>
                    <strong className="tools-strip-metric-val tools-strip-val-teal">+$615/mo</strong>
                  </div>
                  <div className="tools-strip-metric-box">
                    <span className="tools-strip-metric-lbl">DSCR</span>
                    <strong className="tools-strip-metric-val">1.28x</strong>
                  </div>
                  <div className="tools-strip-metric-box">
                    <span className="tools-strip-metric-lbl">10-Yr IRR</span>
                    <strong className="tools-strip-metric-val tools-strip-val-blue">13.4%</strong>
                  </div>
                </div>
              </div>

              <span className="tools-strip-tile-go">
                Open analyzer <span className="tools-strip-arrow" aria-hidden="true">&rarr;</span>
              </span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};

export default InteractiveToolsStrip;
