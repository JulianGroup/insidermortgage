"use client";
import React, { useState } from 'react';
import Link from 'next/link';
import CurrencyInput from '../components/CurrencyInput';
import ScheduleCallForm from '../components/ScheduleCallForm';
import BlogCard from '../components/blog/BlogCard';
import { getPostBySlug } from '../lib/blog';
import './SelfEmployed.css';
import './AccessingHomeEquity.css';

const ACCOMPLISH_ITEMS = [
  'Home improvements, remodeling or major repairs',
  'Building an Accessory Dwelling Unit (ADU)',
  'Consolidating higher-interest debt',
  'Purchasing investment real estate',
  'Purchasing a second home or vacation property',
  'Helping children or grandchildren purchase a home',
  'Distributing part of an inheritance during your lifetime',
  'Expanding or investing in a business',
  'Education, medical expenses or long-term care',
  'Buying a new home before selling your existing home',
  'Supplementing retirement cash flow',
  'Managing the timing of investment sales or taxable retirement distributions',
  'Increasing cash reserves for future needs or opportunities',
];

const FOUR_METHODS = [
  {
    id: 'heloc',
    title: 'HELOCs',
    description: 'Revolving access • 1st, 2nd or 3rd trust deeds',
    icon: '/icons/home-equity/heloc.svg',
    href: '#heloc',
  },
  {
    id: 'ces',
    title: 'Fixed-Rate Seconds',
    description: 'Closed-End Seconds • predictable payments',
    icon: '/icons/home-equity/ces.svg',
    href: '#ces',
  },
  {
    id: 'cashout',
    title: 'Cash-Out First Mortgages',
    description: 'Compare the cost of restructuring mortgage debt',
    icon: '/icons/home-equity/cashout.svg',
    href: '#cashout',
  },
  {
    id: 'retirement',
    title: 'Retirement Equity Solutions',
    description: 'EquitySelect and reverse mortgages',
    icon: '/icons/home-equity/retirement.svg',
    href: '#retirement',
  },
];

const COMPARISON_ROWS = [
  {
    option: 'HELOC — second TD',
    keepFirst: 'Yes',
    borrowAgain: 'During draw period',
    payments: 'Typically variable',
  },
  {
    option: 'Fixed-rate second',
    keepFirst: 'Yes',
    borrowAgain: 'No',
    payments: 'Fixed P&I',
  },
  {
    option: 'Cash-out first',
    keepFirst: 'No',
    borrowAgain: 'No',
    payments: 'Per loan terms',
  },
  {
    option: 'EquitySelect',
    keepFirst: 'With second TD',
    borrowAgain: 'Subject to draw terms',
    payments: 'Specialized minimum',
  },
  {
    option: 'Reverse second',
    keepFirst: 'Yes',
    borrowAgain: 'Program dependent',
    payments: 'No required monthly P&I on second',
  },
  {
    option: 'Reverse first',
    keepFirst: 'Generally no',
    borrowAgain: 'Program dependent',
    payments: 'No required monthly P&I',
  },
];

function AccordionSection({ id, number, title, intro, items }) {
  const [openIds, setOpenIds] = useState([]);

  const allOpen = openIds.length === items.length;

  const toggleItem = (itemId) => {
    setOpenIds((prev) =>
      prev.includes(itemId) ? prev.filter((existing) => existing !== itemId) : [...prev, itemId]
    );
  };

  const toggleAll = () => {
    setOpenIds(allOpen ? [] : items.map((item) => item.id));
  };

  return (
    <section className="ahe-section" id={id}>
      <div className="ahe-product-card">
        <header className="ahe-product-band">
          <div className="ahe-product-band-left">
            <span className="ahe-band-num">{number}</span>
            <h2>{title}</h2>
          </div>
          <button type="button" className="ahe-expand-all-btn" onClick={toggleAll}>
            {allOpen ? 'Collapse All' : 'Expand All'}
          </button>
        </header>

        <div className="ahe-product-body">
          <p className="ahe-product-intro">{intro}</p>

          <div className="ahe-accordion-list">
            {items.map((item) => {
              const isOpen = openIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  className={`ahe-accordion ${isOpen ? 'is-open' : ''} ${
                    item.isStrategy ? 'ahe-accordion--strategy' : ''
                  }`}
                >
                  <button
                    type="button"
                    className="ahe-accordion-trigger"
                    aria-expanded={isOpen}
                    onClick={() => toggleItem(item.id)}
                  >
                    <span className="ahe-accordion-title-group">
                      {item.isStrategy && <span className="ahe-strategy-badge">Insider Strategy</span>}
                      <span>{item.summary}</span>
                    </span>
                    <span className="ahe-accordion-icon" aria-hidden="true">
                      {isOpen ? '−' : '+'}
                    </span>
                  </button>
                  {isOpen && <div className="ahe-accordion-content">{item.content}</div>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function AccessingHomeEquity() {
  const [firstBalance, setFirstBalance] = useState('400000');
  const [firstRate, setFirstRate] = useState('3');
  const [secondAmount, setSecondAmount] = useState('200000');
  const [secondRate, setSecondRate] = useState('8');
  const [refiRate, setRefiRate] = useState('6.5');

  const helocShopPost = getPostBySlug('how-to-shop-for-a-heloc');
  const equitySelectPost = getPostBySlug('equityselect-heloc-for-high-equity-homeowners');

  // Blended rate comparison math
  const a = Number(firstBalance);
  const b = Number(secondAmount);
  const r = Number(firstRate);
  const s = Number(secondRate);
  const t = Number(refiRate);
  const isValidCalc =
    [a, b, r, s, t].every(Number.isFinite) && a >= 0 && b > 0 && r >= 0 && s >= 0 && t >= 0 && a + b > 0;

  let blendedRate = 0;
  let annualDiff = 0;
  let diffFormatted = '$0';
  if (isValidCalc) {
    blendedRate = (a * r + b * s) / (a + b);
    annualDiff = ((a + b) * (blendedRate - t)) / 100;
    diffFormatted = Math.abs(annualDiff).toLocaleString('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    });
  }

  const helocItems = [
    {
      id: 'heloc-td',
      summary: 'First, Second or Even Third Trust Deed HELOCs',
      content: (
        <>
          <h4>First Trust Deed (1st TD)</h4>
          <p>May be appropriate for a free-and-clear property or when paying off a small existing mortgage makes sense.</p>
          <h4>Second Trust Deed (2nd TD)</h4>
          <p>Access additional equity without replacing an attractive existing first mortgage.</p>
          <h4>Third Trust Deed (3rd TD)</h4>
          <p>
            Specialty lenders may permit a line behind two existing mortgages when appropriate. Availability is limited,
            and pricing and qualification may be more restrictive.
          </p>
        </>
      ),
    },
    {
      id: 'heloc-fulldoc',
      summary: 'Qualifying with Traditional Income Documentation — Full Doc',
      content: (
        <p>
          We start with traditional full-documentation underwriting because it generally provides access to competitive
          pricing. Eligible income may include wages, self-employment income documented through tax returns, Social
          Security, pensions, retirement distributions and rental income. We compare available bank, credit union and
          wholesale lending programs.
        </p>
      ),
    },
    {
      id: 'heloc-altdoc',
      summary: 'Qualifying with Alternative Documentation — Alt Doc',
      content: (
        <>
          <h4>Bank Statement Programs</h4>
          <p>
            Eligible personal or business deposits, often over 12 or 24 months, may be used instead of tax returns.
            Lenders may apply an expense factor and exclude ineligible deposits.
          </p>
          <h4>Asset Depletion / Asset Utilization</h4>
          <p>
            Eligible savings, investments or retirement assets may be converted into calculated qualifying income
            without necessarily withdrawing those assets. Formulas, asset eligibility and documentation vary by lender.
          </p>
          <Link href="/self-employed-programs" className="ahe-inline-link">
            Explore alternative documentation programs →
          </Link>
        </>
      ),
    },
    {
      id: 'heloc-compare',
      summary: 'Not All HELOCs Are Created Equal',
      content: (
        <>
          <p>
            Compare the index and margin, teaser rates, floors and caps, draw and repayment periods, interest-only
            versus principal-and-interest payments, initial draw requirements, closing costs, annual fees, early
            termination fees and fixed-rate conversion options. Payments may rise when rates change or the repayment
            period begins.
          </p>
          <Link href="/resource-library/how-to-shop-for-a-heloc" className="ahe-inline-link">
            Read: How to Shop for a HELOC →
          </Link>
        </>
      ),
    },
    {
      id: 'heloc-strategy-costs',
      isStrategy: true,
      summary: 'Minimizing Upfront HELOC Costs',
      content: (
        <>
          <p>
            Some lenders offer reduced fees or better pricing in exchange for a specified initial draw. After satisfying
            any required holding period, borrowers may be able to return unused funds without losing the incentive.
            Paying down a balance is not necessarily the same as closing the line.
          </p>
          <div className="ahe-illustration-box">
            <h4>Illustrative example</h4>
            <dl>
              <dt>Approved credit line</dt>
              <dd>$250,000</dd>
              <dt>Required initial draw</dt>
              <dd>$100,000</dd>
              <dt>Immediate cash needed</dt>
              <dd>$25,000</dd>
              <dt>Unused funds returned</dt>
              <dd>$75,000</dd>
              <dt>Remaining balance</dt>
              <dd>$25,000</dd>
              <dt>Potential available credit</dt>
              <dd>$225,000</dd>
            </dl>
          </div>
          <p>
            Confirm holding periods, minimum balances and fee recapture provisions. Compare any fee savings with the
            additional interest incurred during the holding period. Future draws are subject to line availability.
          </p>
        </>
      ),
    },
    {
      id: 'heloc-strategy-park',
      isStrategy: true,
      summary: 'Where to Temporarily Park Unneeded Cash',
      content: (
        <>
          <p>
            If returning unused proceeds is not practical or allowed, federally insured high-yield savings accounts or
            money market deposit accounts may help offset a portion of borrowing costs while retaining liquidity. These
            differ from money market mutual funds, which are not federally insured deposits.
          </p>
          <div className="ahe-illustration-box">
            <h4>Illustration: $100,000 temporarily held</h4>
            <dl>
              <dt>HELOC interest at 7% (annualized)</dt>
              <dd>$7,000</dd>
              <dt>Savings interest at 4% APY (one year)</dt>
              <dd>$4,000</dd>
              <dt>Illustrative net annual cost before taxes</dt>
              <dd>$3,000</dd>
            </dl>
            <small>Assumes unchanged rates and balances; actual daily interest and compounding differ.</small>
          </div>
          <p>
            This is not an investment-profit strategy. Repaying the HELOC is often cheaper when funds are not needed.
            Consider taxes on interest, deposit insurance limits, withdrawal rules and variable rates.
          </p>
          <p>
            <a
              href="https://www.bankrate.com/banking/savings/best-high-yield-interests-savings-accounts/"
              target="_blank"
              rel="noopener noreferrer"
              className="ahe-inline-link"
            >
              Compare currently published high-yield savings rates ↗
            </a>
            <br />
            <a
              href="https://www.bankrate.com/banking/money-market/rates/"
              target="_blank"
              rel="noopener noreferrer"
              className="ahe-inline-link"
            >
              Compare money market deposit rates ↗
            </a>
          </p>
        </>
      ),
    },
  ];

  const cesItems = [
    {
      id: 'ces-when',
      summary: 'When Might a Fixed-Rate Second Make More Sense?',
      content: (
        <p>
          Consider a CES when the amount needed is known, the funds will be outstanding for a longer period, predictable
          payments matter, or you want to retain a low-rate first mortgage. A HELOC may be more flexible for
          intermittent needs.
        </p>
      ),
    },
    {
      id: 'ces-fulldoc',
      summary: 'Full Doc Qualification',
      content: (
        <p>
          We start with traditional full-documentation underwriting because it generally provides access to competitive
          pricing. Eligible income may include wages, self-employment income documented through tax returns, Social
          Security, pensions, retirement distributions and rental income. We compare available bank, credit union and
          wholesale lending programs.
        </p>
      ),
    },
    {
      id: 'ces-altdoc',
      summary: 'Alternative Documentation Qualification',
      content: (
        <>
          <h4>Bank Statement Programs</h4>
          <p>
            Eligible personal or business deposits, often over 12 or 24 months, may be used instead of tax returns.
            Lenders may apply an expense factor and exclude ineligible deposits.
          </p>
          <h4>Asset Depletion / Asset Utilization</h4>
          <p>
            Eligible savings, investments or retirement assets may be converted into calculated qualifying income
            without necessarily withdrawing those assets. Formulas, asset eligibility and documentation vary by lender.
          </p>
          <p>
            <Link href="/self-employed-programs" className="ahe-inline-link">
              Explore alternative documentation programs →
            </Link>
          </p>
          <p>Availability depends on lender, lien position, equity, credit and property type.</p>
        </>
      ),
    },
    {
      id: 'ces-vs-heloc',
      summary: 'HELOC vs. Fixed-Rate Second',
      content: (
        <>
          <p>
            Compare the expected borrowing period, payment structure, closing costs and projected interest rather than
            the advertised rate alone.
          </p>
          <Link href="/geek-out/weighted-average" className="ahe-inline-link">
            Explore our Blended Rate &amp; Consolidation Loan Calculator →
          </Link>
        </>
      ),
    },
  ];

  const cashoutItems = [
    {
      id: 'cashout-when',
      summary: 'When Does Refinancing the First Mortgage Make Sense?',
      content: (
        <p>
          Compare the existing first mortgage rate and balance, additional funds needed, first- and second-mortgage
          pricing, closing costs, remaining term, expected ownership period and monthly cash flow. A low first-mortgage
          rate alone does not settle the question.
        </p>
      ),
    },
    {
      id: 'cashout-fulldoc',
      summary: 'Full Doc Qualification',
      content: (
        <p>
          We start with traditional full-documentation underwriting because it generally provides access to competitive
          pricing. Eligible income may include wages, self-employment income documented through tax returns, Social
          Security, pensions, retirement distributions and rental income. We compare available bank, credit union and
          wholesale lending programs.
        </p>
      ),
    },
    {
      id: 'cashout-altdoc',
      summary: 'Alternative Documentation Qualification',
      content: (
        <>
          <h4>Bank Statement Programs</h4>
          <p>
            Eligible personal or business deposits, often over 12 or 24 months, may be used instead of tax returns.
            Lenders may apply an expense factor and exclude ineligible deposits.
          </p>
          <h4>Asset Depletion / Asset Utilization</h4>
          <p>
            Eligible savings, investments or retirement assets may be converted into calculated qualifying income
            without necessarily withdrawing those assets. Formulas, asset eligibility and documentation vary by lender.
          </p>
          <p>
            <Link href="/self-employed-programs" className="ahe-inline-link">
              Explore alternative documentation programs →
            </Link>
          </p>
          <p>
            Depending on the program, other options may include 1099 income, profit-and-loss statements or DSCR
            financing for eligible investment properties.
          </p>
        </>
      ),
    },
  ];

  const retirementItems = [
    {
      id: 'ret-equityselect',
      summary: 'EquitySelect — An Alternative HELOC Structure',
      content: (
        <>
          <p>
            Traditional HELOC qualifying payments can limit available credit. EquitySelect uses a specialized qualifying
            and minimum-payment structure and may be available in first or second position. Age and payment-plan
            eligibility vary; it is not necessarily limited to retirees.
          </p>
          <p>
            Monthly payments are required. When payments are below accrued interest, the balance can grow (negative
            amortization). Minimum initial draws and a balloon repayment at maturity may apply. Review non-recourse
            provisions, available draws and actual payment terms with the lender.
          </p>
          <Link
            href="/resource-library/equityselect-heloc-for-high-equity-homeowners"
            className="ahe-inline-link"
          >
            Read: Sitting on an Enormous Amount of Home Equity—But Told Your Income Doesn’t Qualify for a HELOC? →
          </Link>
        </>
      ),
    },
    {
      id: 'ret-reverse-second',
      summary: 'Second Trust Deed Reverse Mortgages',
      content: (
        <p>
          Some proprietary reverse mortgage programs may be available from age 55 in eligible states. They may allow
          homeowners to retain an existing first mortgage while accessing additional equity without required monthly
          principal-and-interest payments on the reverse second. The first mortgage payments must continue. Interest and
          applicable charges accrue and reduce remaining equity.
        </p>
      ),
    },
    {
      id: 'ret-reverse-first',
      summary: 'First Trust Deed Reverse Mortgages',
      content: (
        <>
          <h4>FHA-insured Home Equity Conversion Mortgage (HECM)</h4>
          <p>
            Generally available from age 62. Depending on the plan, funds may be available as a lump sum, line of credit
            or periodic advances. FHA insurance, counseling and financial assessment requirements apply.
          </p>
          <h4>Proprietary Reverse Mortgages</h4>
          <p>
            Private programs may be available from age 55 in certain states and may serve higher-value properties.
            Existing liens generally must be paid or resolved at closing. These programs are not FHA-insured.
          </p>
          <p>
            Homeowners remain responsible for property taxes, insurance, applicable HOA obligations, maintenance and
            occupancy requirements. Loans generally become due when the last eligible borrower sells, dies or
            permanently leaves the home, subject to applicable protections and terms.
          </p>
        </>
      ),
    },
    {
      id: 'ret-last-resort',
      summary: 'Reverse Mortgages Are Not Necessarily a Last Resort',
      content: (
        <>
          <p>
            Real estate equity deserves consideration before liquid assets run dry. Borrowing may help manage cash flow
            and the timing of investment sales or retirement withdrawals, but creates costs and can reduce future equity.
            Consider surviving spouse protections, estate goals and alternatives with qualified advisors.
          </p>
          <Link href="/retirees" className="ahe-inline-link">
            Explore retirement mortgage strategies →
          </Link>
        </>
      ),
    },
  ];

  return (
    <main className="ahe-page" id="equity-top">
      {/* Private Review Draft Strip */}
      <div className="ahe-draft-banner">
        <span>PRIVATE REVIEW DRAFT</span> &middot; Unpublished Preview Page
      </div>

      {/* 1. Hero Section */}
      <section className="ahe-hero">
        <div className="ahe-hero-inner">
          <div className="ahe-hero-icon-wrap" aria-hidden="true">
            <img src="/icons/home-equity/home-equity.svg" alt="" width={48} height={48} />
          </div>
          <p className="ahe-eyebrow">INSIDER MORTGAGE &bull; HOME EQUITY STRATEGIES</p>
          <h1>ACCESSING HOME EQUITY</h1>
          <h2>Your Home Equity Is a Financial Resource. Use It Strategically.</h2>
          <div className="ahe-hero-copy">
            <p>
              This section covers different methods of accessing Home Equity, how to qualify for the various financing
              programs, and strategies for minimizing the cost of borrowing while maintaining financial flexibility.
            </p>
            <p>
              For many homeowners, real estate equity represents one of their largest financial assets. Accessing it can
              be more challenging for self-employed borrowers, retirees and homeowners with complicated financial
              circumstances.
            </p>
          </div>
        </div>
      </section>

      <div className="ahe-container">
        {/* 2. What Are You Trying to Accomplish? */}
        <section className="ahe-section">
          <div className="ahe-card-surface ahe-card-surface--navy-top">
            <h2 className="ahe-section-title">What Are You Trying to Accomplish?</h2>
            <p className="ahe-lead">There are many reasons homeowners want to access the equity in their real estate:</p>
            <ul className="ahe-checks">
              {ACCOMPLISH_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="ahe-callout-note">
              Sometimes the objective isn&apos;t to borrow money today. It&apos;s to establish access to funds should
              the need arise. Having equity does not guarantee that financing will be available later; credit lines may
              also be reduced or frozen.
            </p>
          </div>
        </section>

        {/* 3. INSIDER SOLUTIONS — Four Primary Methods */}
        <section className="ahe-section">
          <div className="ahe-soft-panel">
            <div style={{ textAlign: 'center', maxWidth: '780px', margin: '0 auto' }}>
              <span className="ahe-eyebrow ahe-eyebrow--dark">INSIDER SOLUTIONS</span>
              <h2 className="ahe-section-title" style={{ marginTop: '0.4rem' }}>
                Four Primary Methods of Accessing Home Equity
              </h2>
            </div>

            <div className="ahe-methods-grid">
              {FOUR_METHODS.map((method) => (
                <article key={method.id} className="ahe-method-card">
                  <img src={method.icon} alt="" width={60} height={60} />
                  <h3>{method.title}</h3>
                  <p>{method.description}</p>
                  <a className="ahe-dive-btn" href={method.href}>
                    Dive In ↓
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Product 01: HELOCs */}
        <AccordionSection
          id="heloc"
          number="01"
          title="Home Equity Lines of Credit (HELOCs)"
          intro="A HELOC is a revolving line secured by real estate. During the draw period, you can generally borrow, repay and borrow again, subject to the loan terms. Interest is typically charged on the outstanding balance rather than the entire credit limit. Rates and payments are generally variable."
          items={helocItems}
        />

        {/* 5. Product 02: Fixed-Rate Seconds */}
        <AccordionSection
          id="ces"
          number="02"
          title="Fixed-Rate Second Mortgages (Closed-End Seconds)"
          intro="A Closed-End Second (CES) generally provides a lump sum at closing without replacing your existing first mortgage. Fixed-rate options provide predictable principal-and-interest payments. Repaid funds cannot be drawn again without new financing."
          items={cesItems}
        />

        {/* 6. Product 03: Cash-Out First Mortgages */}
        <AccordionSection
          id="cashout"
          number="03"
          title="Cash-Out First Mortgage Loans"
          intro="A cash-out refinance replaces an existing first mortgage with a larger loan, releasing cash after applicable payoffs and costs. A new first mortgage can also access equity on a free-and-clear property."
          items={cashoutItems}
        />

        {/* 7. INSIDER STRATEGY — Blended Rate vs. Cash-Out Refinance */}
        <section className="ahe-section" id="blended">
          <div className="ahe-strategy-spotlight">
            <span className="ahe-eyebrow ahe-eyebrow--dark">INSIDER STRATEGY</span>
            <h2 className="ahe-section-title" style={{ marginTop: '0.45rem' }}>
              Keep Your First Mortgage or Refinance?
            </h2>
            <p className="ahe-lead">
              The balance of your existing low-rate mortgage relative to the additional funds needed can significantly
              change the analysis.
            </p>

            <div className="ahe-table-wrap">
              <table className="ahe-table">
                <thead>
                  <tr>
                    <th>Illustrative scenario</th>
                    <th>Scenario A</th>
                    <th>Scenario B</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th>Existing first mortgage</th>
                    <td>$600,000</td>
                    <td>$100,000</td>
                  </tr>
                  <tr>
                    <th>Existing rate</th>
                    <td>3%</td>
                    <td>3%</td>
                  </tr>
                  <tr>
                    <th>Additional cash needed</th>
                    <td>$200,000</td>
                    <td>$400,000</td>
                  </tr>
                  <tr>
                    <th>Second mortgage rate</th>
                    <td>8%</td>
                    <td>8%</td>
                  </tr>
                  <tr className="ahe-table-highlight-row">
                    <th>Blended rate</th>
                    <td>4.25%</td>
                    <td>7.00%</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p className="ahe-lead" style={{ marginBottom: '0.5rem' }}>
              At a hypothetical 6.50% cash-out refinance rate, Scenario B deserves a closer look, while Scenario A may
              favor keeping the first mortgage. Compare total costs and terms before deciding.
            </p>

            <form
              className="ahe-calc-card"
              onSubmit={(e) => e.preventDefault()}
              aria-label="Quick blended rate comparison calculator"
            >
              <div className="ahe-calc-grid">
                <div className="ahe-calc-field">
                  <label htmlFor="ahe-first">Existing first mortgage ($)</label>
                  <CurrencyInput
                    id="ahe-first"
                    value={firstBalance}
                    onChange={(val) => setFirstBalance(val)}
                    placeholder="$400,000"
                    className="ahe-calc-input"
                  />
                </div>
                <div className="ahe-calc-field">
                  <label htmlFor="ahe-rate1">Existing rate (%)</label>
                  <input
                    id="ahe-rate1"
                    type="number"
                    min="0"
                    step="0.125"
                    className="ahe-calc-input"
                    value={firstRate}
                    onChange={(e) => setFirstRate(e.target.value)}
                  />
                </div>
                <div className="ahe-calc-field">
                  <label htmlFor="ahe-second">Additional cash ($)</label>
                  <CurrencyInput
                    id="ahe-second"
                    value={secondAmount}
                    onChange={(val) => setSecondAmount(val)}
                    placeholder="$200,000"
                    className="ahe-calc-input"
                  />
                </div>
                <div className="ahe-calc-field">
                  <label htmlFor="ahe-rate2">Second mortgage rate (%)</label>
                  <input
                    id="ahe-rate2"
                    type="number"
                    min="0"
                    step="0.125"
                    className="ahe-calc-input"
                    value={secondRate}
                    onChange={(e) => setSecondRate(e.target.value)}
                  />
                </div>
                <div className="ahe-calc-field">
                  <label htmlFor="ahe-refi">Cash-out refinance rate (%)</label>
                  <input
                    id="ahe-refi"
                    type="number"
                    min="0"
                    step="0.125"
                    className="ahe-calc-input"
                    value={refiRate}
                    onChange={(e) => setRefiRate(e.target.value)}
                  />
                </div>
              </div>

              <div className="ahe-calc-actions">
                <button type="submit" className="ahe-calc-btn">
                  Compare Rates
                </button>
              </div>

              <output className="ahe-calc-output" aria-live="polite" style={{ display: 'block' }}>
                {isValidCalc ? (
                  <>
                    <div className="ahe-calc-metrics">
                      <span>
                        Blended rate: <strong>{blendedRate.toFixed(2)}%</strong>
                      </span>
                      <span>
                        Cash-out rate: <strong>{t.toFixed(2)}%</strong>
                      </span>
                    </div>
                    <p className="ahe-calc-verdict">
                      {Math.abs(annualDiff) < 0.01
                        ? 'Initial annual interest is approximately equal.'
                        : `${
                            annualDiff < 0
                              ? 'Keeping the first and adding a second'
                              : 'The cash-out refinance'
                          } has approximately ${diffFormatted} lower initial annual interest.`}
                    </p>
                  </>
                ) : (
                  <p className="ahe-calc-verdict">
                    Enter valid loan amounts and interest rates above to compare options.
                  </p>
                )}
              </output>
            </form>

            <p className="ahe-footnote">
              Hypothetical rates, not loan offers. Initial balance-weighted interest comparison only; excludes
              amortization, fees, taxes and changes in rates. No information is transmitted.
            </p>
            <Link href="/geek-out/weighted-average" className="ahe-inline-link">
              Explore our full Blended Rate Calculator →
            </Link>
          </div>
        </section>

        {/* 8. Product 04: Retirees & Homeowners Age 55+ */}
        <AccordionSection
          id="retirement"
          number="04"
          title="Specialized Equity Solutions for Retirees & Homeowners Age 55+"
          intro="Retirement changes the way we think about mortgages and debt. Some homeowners have substantial equity but limited traditionally documented income. Others wish to avoid adding required monthly principal-and-interest payments. Specialized products may help, subject to eligibility."
          items={retirementItems}
        />

        {/* 9. Comparing Your Home Equity Options */}
        <section className="ahe-section">
          <div className="ahe-card-surface">
            <h2 className="ahe-section-title">Comparing Your Home Equity Options</h2>
            <div className="ahe-table-wrap">
              <table className="ahe-table">
                <thead>
                  <tr>
                    <th>Financing option</th>
                    <th>Keep existing first?</th>
                    <th>Borrow again?</th>
                    <th>Required payments</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.option}>
                      <th>{row.option}</th>
                      <td>{row.keepFirst}</td>
                      <td>{row.borrowAgain}</td>
                      <td>{row.payments}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ahe-footnote" style={{ marginBottom: 0 }}>
              Subject to underwriting, lender and state availability. Property charges remain payable; existing liens
              must be serviced as required.
            </p>
          </div>
        </section>

        {/* 10. We Look at the BIG PICTURE — matches Retirees page styling */}
        <section id="big-picture-teaser" className="ahe-section ahe-soft-panel">
          <h2 className="ahe-section-title" style={{ marginBottom: '1.5rem' }}>
            We Look at the BIG PICTURE
          </h2>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2rem', alignItems: 'center' }}>
            <div style={{ flex: '0 1 280px', margin: '0 auto', textAlign: 'center' }}>
              <Link
                href="/big-picture"
                aria-label="Explore our Big Picture philosophy"
                style={{
                  display: 'block',
                  borderRadius: '14px',
                  overflow: 'hidden',
                  border: '1px solid #cbd5e1',
                  boxShadow: '0 12px 24px -10px rgba(6, 10, 45, 0.25)',
                }}
              >
                <img
                  src="/images/big-picture-whealth.jpg"
                  alt="Financial WHEALTH — six interconnected areas of financial planning"
                  loading="lazy"
                  decoding="async"
                  style={{ width: '100%', height: 'auto', display: 'block' }}
                />
              </Link>
              <div style={{ marginTop: '0.85rem' }}>
                <Link
                  href="/big-picture"
                  style={{
                    color: '#0468e9',
                    fontWeight: 700,
                    fontSize: '0.9rem',
                    textDecoration: 'underline',
                    textUnderlineOffset: '3px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Explore Our BIG PICTURE Philosophy →
                </Link>
              </div>
            </div>

            <div style={{ flex: '1 1 340px', fontSize: '1.02rem', lineHeight: 1.68, color: '#334155' }}>
              <h3
                style={{
                  fontSize: '1.3rem',
                  fontWeight: 800,
                  color: '#060a2d',
                  margin: '0 0 0.85rem',
                  lineHeight: 1.3,
                }}
              >
                A mortgage is more than a loan. It’s a financial tool and a strategy.
              </h3>
              <p style={{ margin: '0 0 0.9rem' }}>
                Your mortgage, real estate equity, investments, retirement income, tax strategies and estate planning
                are all interconnected. A decision in one area of your financial life can have significant consequences
                in another.
              </p>
              <p style={{ margin: '0 0 0.9rem' }}>
                We work alongside your financial advisor, CPA and estate planning attorney to evaluate mortgage
                strategies within the context of your entire financial picture.
              </p>
              <p style={{ margin: '0 0 1.1rem', color: '#060a2d' }}>
                We call this approach{' '}
                <strong>Financial “WHEALTH” — a multi-functional approach to producing financial abundance.</strong>
              </p>
              <div style={{ marginTop: '1.25rem' }}>
                <a href="#consultation" className="btn btn-primary se-gold-headshot-btn">
                  <span className="se-btn-avatars">
                    <img
                      src="/david-sider-sm.webp"
                      alt="David Sider"
                      width={46}
                      height={46}
                      loading="lazy"
                      decoding="async"
                      className="se-btn-avatar"
                    />
                    <img
                      src="/rakesh-jain.webp"
                      alt="Rakesh Jain"
                      width={46}
                      height={46}
                      loading="lazy"
                      decoding="async"
                      className="se-btn-avatar se-btn-avatar-overlap"
                    />
                  </span>
                  <span style={{ textAlign: 'left', lineHeight: 1.3 }}>
                    Schedule a call with David and Rakesh
                    <br />
                    to explore your options
                  </span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* 11. From Our Resource Library */}
        <section className="ahe-section">
          <div style={{ textAlign: 'center', maxWidth: '760px', margin: '0 auto' }}>
            <span className="ahe-eyebrow ahe-eyebrow--dark">FROM OUR RESOURCE LIBRARY</span>
            <h2 className="ahe-section-title" style={{ marginTop: '0.45rem' }}>
              Home Equity Insights &amp; Strategies
            </h2>
          </div>

          <div className="ahe-resource-grid">
            {helocShopPost ? (
              <BlogCard post={helocShopPost} />
            ) : (
              <article className="ahe-card-surface">
                <h3>How to Shop for a HELOC</h3>
                <p>Understand the true borrowing cost beyond the advertised rate.</p>
                <Link href="/resource-library/how-to-shop-for-a-heloc" className="ahe-inline-link">
                  Read article →
                </Link>
              </article>
            )}

            {equitySelectPost ? (
              <BlogCard post={equitySelectPost} />
            ) : (
              <article className="ahe-card-surface">
                <h3>
                  Sitting on an Enormous Amount of Home Equity—But Told Your Income Doesn’t Qualify for a HELOC?
                </h3>
                <p>Explore a specialized alternative qualifying methodology.</p>
                <Link
                  href="/resource-library/equityselect-heloc-for-high-equity-homeowners"
                  className="ahe-inline-link"
                >
                  Read article →
                </Link>
              </article>
            )}
          </div>
        </section>
      </div>

      {/* 12. Consultation Section — matches Retirees & SelfEmployed pages */}
      <section id="consultation" className="se-contact-section" style={{ scrollMarginTop: '80px' }}>
        <div className="container" style={{ maxWidth: '680px' }}>
          <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
            <div className="se-partner-contact-header">
              <div className="se-partner-card-pill">
                <img
                  src="/david-sider-sm.webp"
                  alt="David Sider"
                  width={48}
                  height={48}
                  loading="lazy"
                  decoding="async"
                  className="se-partner-photo"
                />
                <div className="se-partner-info">
                  <strong>David Sider</strong>
                  <span>Managing Partner</span>
                </div>
              </div>
              <div className="se-partner-card-pill">
                <img
                  src="/rakesh-jain.webp"
                  alt="Rakesh Jain"
                  width={48}
                  height={48}
                  loading="lazy"
                  decoding="async"
                  className="se-partner-photo"
                />
                <div className="se-partner-info">
                  <strong>Rakesh Jain</strong>
                  <span>Senior Loan Officer &amp; Partner</span>
                </div>
              </div>
            </div>

            <h2 style={{ color: 'var(--primary)', marginBottom: '0.85rem' }}>
              Let&apos;s Create Your Home Equity Roadmap
            </h2>
            <p
              style={{
                color: 'var(--text-secondary)',
                fontSize: '1.05rem',
                lineHeight: 1.65,
                maxWidth: '640px',
                margin: '0 auto 0.75rem',
              }}
            >
              Tell us what you hope to accomplish. We&apos;ll compare financing alternatives, costs, benefits and
              trade-offs. Sometimes the best strategy is not to borrow at all.
            </p>
            <p
              style={{
                color: 'var(--text-secondary)',
                fontSize: '0.98rem',
                lineHeight: 1.6,
                maxWidth: '600px',
                margin: '0 auto',
              }}
            >
              Schedule a conversation with David or Rakesh. No obligation. Just a conversation.
            </p>

            <div className="ahe-phone-cta-wrap">
              <a className="ahe-phone-btn" href="tel:+18588485653">
                Call Team Insider: (858) 848-5653
              </a>
            </div>
          </div>

          <ScheduleCallForm source="Accessing Home Equity" />

          <p
            style={{
              marginTop: '2rem',
              fontSize: '0.82rem',
              color: '#64748b',
              textAlign: 'center',
              lineHeight: 1.65,
            }}
          >
            <strong>Educational &amp; Planning Note:</strong> Insider Mortgage provides mortgage financing guidance, not
            tax, legal, estate planning or investment advisory services. Consult your qualified advisors. Financing is
            subject to lender approval, eligibility, property requirements and applicable regulations. Real estate
            secures these loans; failure to meet obligations may result in foreclosure. Examples are hypothetical, not
            offers. Programs, rates and terms may change.
          </p>
        </div>
      </section>
    </main>
  );
}
