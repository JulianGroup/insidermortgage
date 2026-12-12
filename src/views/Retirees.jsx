"use client";
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import ReviewCard from '../components/ReviewCard';
import ScheduleCallForm from '../components/ScheduleCallForm';
import RelatedInsights from '../components/blog/RelatedInsights';
import BlogCard from '../components/blog/BlogCard';
import { getPostBySlug } from '../lib/blog';
import './SelfEmployed.css';

const retireeReviews = [
  {
    name: 'larry gk',
    text: "We consider our financial portion of life a 3- legged stool: Wealth advisor, tax accountant and (especially now) mortgage expert. Insider Mortgage is our go-to source for the latter without question I couldn't craft what made sense through Wells Fargo Mortgage. David Sider and his team at Insider Mortgage had creative and compelling alternatives that not only fit the monthly budget but come with other benefits. They thoroughly explained everything got me the loan for our home in beautiful San Diego. The level of attention to details and service is just fantastic. They may use computer and platform based tools but no stage is assumed without personal 1:1 live conversation. The way it should be.... Thanks.",
    initials: 'LG',
    source: 'Google Review',
  },
  {
    name: 'Client',
    text: "From our very first call, my wife and I felt like David at Insider Mortgage truly cared about us. Over the course of two to three months, we quickly realized that David was intelligent, creative, and trustworthy, even though we had never met him in person. Through regular telephone conversations, we grew to trust his organization, planning and the milestones he set, which he accomplished on time. The end result was not only securing our reverse mortgage but also gaining a new friend in David. It is clear David enjoys his work, and that made the process easier for us. He listens carefully and explains things in a way that helps people who may not understand all the details. David often provided information before we even thought to ask, anticipating our needs and even sharing referrals and resources that explained regulatory requirements and timing. He clearly takes pride in his knowledge and experience, and he has a wit that makes the process more enjoyable. Our experience with David and Insider Mortgage was so positive that we’d happily refer future inquiries to him...WELL DONE DAVID!",
    initials: 'C',
    source: 'Google Review',
  },
];

const COMMON_QUESTIONS = [
  {
    id: 'q1',
    title: 'Can I Qualify for a Mortgage or HELOC Without Employment Income?',
    preview:
      'Retirement does not mean you can no longer qualify for financing. Even without a paycheck, your retirement income, assets and home equity may provide opportunities to borrow.',
    more: [
      'Whether you want to make home improvements, consolidate debt, refinance into a lower rate or access cash to manage rising insurance, healthcare and living expenses, there are several ways to approach qualification.',
      'Traditional lenders may recognize Social Security, pensions, annuities, rental income, investment income and eligible retirement account distributions. Specialty lenders may also calculate qualifying income from eligible assets or accept newly established retirement distributions under specific guidelines.',
      'If traditional or alternative documentation financing is not available, a reverse mortgage may be worth evaluating. The right solution must be affordable and consistent with your long-term housing plans.',
    ],
  },
  {
    id: 'q2',
    title: 'We Have a Low-Rate First Mortgage — or No Mortgage at All. How Should We Borrow More?',
    preview:
      'Accessing additional equity does not necessarily mean giving up an attractive interest rate on your existing mortgage.',
    more: [
      'We start by comparing the amount you need, your existing mortgage balance and rate, and the expected borrowing period. A blended-rate analysis helps determine whether to retain your first mortgage and add a second or refinance into a new first mortgage. We also compare payments, closing costs and total interest over your expected holding period.',
      'A fixed-rate closed-end second (HELOAN) mortgage provides a lump sum and predictable payments. A variable-rate HELOC provides flexibility to draw funds as needed. Either may be available in first position if your home is paid off.',
      'If income does not qualify, we explore asset-based programs and retirement distributions. If the resulting payment is not sustainable, we evaluate whether a reverse mortgage or moving would be a better long-term solution.',
    ],
    link: { href: '/geek-out/weighted-average', label: 'Explore the Blended Rate Calculator →' },
  },
  {
    id: 'q3',
    title: 'How Can We Help Family Without Putting Our Own Retirement at Risk?',
    preview:
      'Many retirees would rather help their children and grandchildren today, when their generosity can make a meaningful difference, than wait to pass along an inheritance.',
    more: [
      'Helping family purchase a home, providing financial support or distributing part of an inheritance during your lifetime can be rewarding. Options may include gifts, properly documented family loans or co-borrowing, each with different obligations and implications.',
      'Should the funds come from liquid savings, investment accounts, retirement distributions or home equity? Each has different tax, cash flow and liquidity consequences.',
      'We encourage you to coordinate with your CPA and financial advisor any substantial gifts, loans or obligations. The objective is to help your family while preserving your own financial independence and ability to handle unexpected expenses.',
    ],
  },
  {
    id: 'q4',
    title: 'Should We Make Home Improvements or Downsize Into a Single-Story Home?',
    preview:
      'Should you invest in making your existing home suitable for the years ahead, or move into a home that better accommodates your future needs?',
    more: [
      'Remodeling bathrooms, improving accessibility, relocating bedrooms and addressing deferred maintenance can help you remain in the home and neighborhood you love.',
      'Compare the cost of improvements with the full cost of moving: mortgage debt, property taxes, insurance, maintenance, transaction costs and potential capital gains taxes. Consider how much equity and liquidity each option leaves you with.',
      'If financing improvements is required and cashflow won’t work as a result, a reverse mortgage may be a reasonable solution.',
      'Conversely, moving and utilizing the benefits of California Proposition 19 may be the right solution. Prop 19 allows eligible homeowners age 55 and older or qualifying severely disabled homeowners to transfer their existing property tax base to a replacement primary residence. Planning ahead gives you greater control over your housing decisions.',
    ],
    links: [
      { href: '/CAprop-19-calculator', label: 'Explore our California Prop 19 Calculator →' },
      { href: '#reverse', label: 'Explore the Pros and Cons of a Reverse Mortgage →' },
    ],
  },
  {
    id: 'q5',
    title: 'We Want to Move. How Do We BUY BEFORE WE SELL?',
    preview:
      'Avoid moving twice, putting belongings in storage or feeling pressured to sell before finding the right replacement home.',
    more: [
      'We begin by estimating your departing residence’s value, mortgage debt, selling expenses and accessible equity. Financing options may include a HELOC, bridge financing, temporary financing on the new property or financing based on retirement assets.',
      'After your existing home sells, you may be able to pay off temporary financing or apply sale proceeds to the new mortgage and recast its monthly payment, if the lender permits.',
      'We also evaluate the expense of carrying two properties and the impact of a delayed sale or lower-than-expected sales price. The goal is to move once, on your terms, without unnecessary financial risk.',
    ],
  },
  {
    id: 'q6',
    title: 'We Like the Idea of NO MORTGAGE PAYMENT. What Are the Pros and Cons of Paying Off Our Mortgage?',
    preview:
      'Eliminating a mortgage payment can provide peace of mind. But is using a substantial portion of your financial assets to pay off the mortgage the best financial decision?',
    more: [
      'Your existing mortgage rate matters. Paying off high-interest debt may provide meaningful savings, while paying off a low-rate mortgage deserves closer analysis. Compare interest savings with the benefits of preserving liquid assets and the risks of retaining debt.',
      'The difference between the amount you earn on your savings versus the debt on your mortgage is called your "arbitrage." If you can earn more or near the same in safe liquid investments (like money markets, T-bills, and CDs), then keeping your mortgage may be the right financial thing to do.',
      'A large withdrawal from a traditional IRA may increase income taxes and Medicare premiums. Your CPA can also assess whether mortgage interest provides a meaningful tax benefit.',
      'Once liquid assets become home equity, accessing them again may require qualifying for a new loan, potentially at a higher rate. Sometimes paying off the mortgage is right; sometimes retaining it, paying it down partially or restructuring it provides greater financial flexibility.',
    ],
  },
  {
    id: 'q7',
    title: 'Our Family Doesn’t Live Nearby. Does It Make Sense to Purchase a Second Home?',
    preview:
      'Retirement may provide the flexibility to spend more time with family in another city or state without permanently leaving your existing home.',
    more: [
      'A modest second home can allow extended visits while maintaining independence. But where should the funds come from: liquid investments, retirement accounts, existing home equity or a mortgage on the second home?',
      'Evaluate the full cost of owning two properties, including mortgage payments, insurance, taxes, HOA fees, maintenance and travel. Depending on how often you visit, renting may be a better financial alternative.',
      'We compare financing alternatives and their impact on your retirement cash flow and reserves so that spending more time with family does not compromise your long-term financial security.',
    ],
  },
  {
    id: 'q8',
    title: 'We Need More Monthly Income. Should We Build an ADU and Rent It Out — or Rent Out Our Main House?',
    preview:
      'Your existing property may offer an opportunity to generate additional retirement income without selling or leaving your neighborhood.',
    more: [
      'You could remain in the main house and rent the accessory dwelling unit (ADU), or move into a smaller, accessible ADU and rent the main home. An ADU may also accommodate family members.',
      'A full financial analysis should include construction costs, permits, financing, projected rent, vacancy, taxes, insurance, maintenance and the time required to complete the project. Evaluate net income, available equity and your ability to manage rental housing.',
      'With your CPA and financial advisor, we compare building an ADU with downsizing or other alternatives. Financing may include a HELOC, closed-end mortgage or construction loan. If traditional financing is unavailable, a reverse mortgage may be appropriate (subject to occupancy, property and program requirements).',
    ],
    link: { href: '/tools/rental-analyzer', label: 'Explore our Rental & ADU Analyzer →' },
  },
];

const TAX_CHALLENGES = [
  {
    title: 'Managing Highly Appreciated Real Estate in Retirement',
    body: 'Selling a long-held primary residence, second home or investment property can trigger significant taxes. Explore home-sale exclusions, eligible 1031 exchanges, accessing equity without selling and other strategies to evaluate with your CPA.',
  },
  {
    title: 'Will My Surviving Spouse Be Able to Remain in Our Home?',
    body: 'When one spouse passes away, Social Security and pension income may decline while housing expenses remain. Planning ahead can help preserve liquidity and protect the surviving spouse’s ability to stay in the home.',
  },
  {
    title: 'IRA Withdrawals Are Creating a Significant Tax Liability. Are There Alternatives?',
    body: 'Large taxable retirement distributions can increase income taxes and Medicare premiums. Compare accessing real estate equity with additional IRA withdrawals, while accounting for borrowing costs and required minimum distributions.',
  },
  {
    title: 'Transferring Real Estate to Family — Understanding the Tax Consequences',
    body: 'Gifting real estate during your lifetime rather than passing it through your estate can affect tax basis, capital gains, gift reporting and California property tax reassessment. Understand the consequences before changing title.',
  },
];

const EQUITY_REASONS = [
  { href: '#q3', label: 'Help my family purchase a home' },
  { href: '#q3', label: 'Distribute part of my family’s inheritance while I’m alive' },
  { href: '#q4', label: 'Make home improvements' },
  { href: '#tax-planning', label: 'Acquire additional investments' },
  { href: '#q8', label: 'Build an ADU for family, personal use or rental income' },
  { href: '#q2', label: 'Consolidate debt' },
  { href: '#heloc', label: 'Increase cash reserves' },
];

export default function Retirees() {
  const [openQuestionIds, setOpenQuestionIds] = useState([]);
  const equitySelectPost = getPostBySlug('equityselect-heloc-for-high-equity-homeowners');

  const toggleQuestion = (id) => {
    setOpenQuestionIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const openAndScrollToQuestion = (id) => {
    setOpenQuestionIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  useEffect(() => {
    const revealHash = () => {
      const id = window.location.hash.replace(/^#/, '');
      if (COMMON_QUESTIONS.some((q) => q.id === id)) {
        setOpenQuestionIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      }
    };
    window.addEventListener('hashchange', revealHash);
    revealHash();
    return () => window.removeEventListener('hashchange', revealHash);
  }, []);

  return (
    <main style={{ minHeight: '100vh', backgroundColor: '#f8fafc', color: '#1e293b' }}>
      {/* 1. Hero Section */}
      <section
        style={{
          padding: '4.25rem 1.25rem 3.75rem',
          backgroundColor: 'var(--primary-light, #0C1764)',
          color: '#ffffff',
          textAlign: 'center',
          borderBottom: '4px solid var(--accent, #EFB51E)',
        }}
      >
        <div style={{ maxWidth: '900px', margin: '0 auto' }}>
          <h1
            style={{
              fontSize: 'clamp(2.1rem, 4.6vw, 3.2rem)',
              fontWeight: 800,
              lineHeight: 1.18,
              margin: '0 0 1rem',
              color: '#ffffff',
            }}
          >
            RETIREES:
            <br />
            Home Equity and Finance Strategies
          </h1>
          <h2
            style={{
              fontSize: 'clamp(1.15rem, 2.3vw, 1.55rem)',
              fontWeight: 600,
              lineHeight: 1.4,
              margin: '0 auto 1.25rem',
              maxWidth: '780px',
              color: 'var(--accent, #EFB51E)',
            }}
          >
            Protect Your Lifestyle. Preserve Your Wealth.
            <br />
            Maintain Your Financial Independence.
          </h2>
          <p
            style={{
              fontSize: '1.06rem',
              lineHeight: 1.7,
              color: 'rgba(255, 255, 255, 0.88)',
              maxWidth: '780px',
              margin: '0 auto',
              textAlign: 'justify',
            }}
          >
            We focus on the BIG PICTURE of debt management and tax savings. Whether or not you are currently retired, or
            one day will be, it’s essential to develop a strategy for managing mortgage debt, preserving wealth,
            maintaining liquidity and minimizing unnecessary taxes. We work closely with retirees, their financial
            advisors, CPAs and estate planning attorneys to put the many pieces of the jigsaw puzzle together to build
            the appropriate financial retirement plan.
          </p>
        </div>
      </section>

      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '0 1.25rem' }}>
        {/* 2. Intro Framing */}
        <section style={{ padding: '3.25rem 0 2.25rem' }}>
          <div
            style={{
              maxWidth: '880px',
              margin: '0 auto',
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              borderTop: '4px solid #060a2d',
              borderRadius: '16px',
              padding: 'clamp(1.75rem, 4vw, 2.5rem)',
              boxShadow: '0 10px 25px -8px rgba(15, 23, 42, 0.07)',
            }}
          >
            <h2
              style={{
                fontSize: 'clamp(1.55rem, 2.8vw, 2.05rem)',
                fontWeight: 800,
                color: '#060a2d',
                margin: '0 0 1.15rem',
                lineHeight: 1.25,
              }}
            >
              Retirement Changes the Way We Think About Mortgages and Debt
            </h2>
            <div style={{ fontSize: '1.03rem', lineHeight: 1.72, color: '#334155', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
              <p style={{ margin: 0 }}>
                During our working years, financial decisions often focus on earning income, accumulating assets and
                paying down debt. Retirement changes that equation.
              </p>
              <p style={{ margin: 0 }}>
                The focus shifts to preserving wealth, generating sustainable income, maintaining liquidity and
                minimizing unnecessary taxes.
              </p>
              <p style={{ margin: 0 }}>
                Real estate equity is often overlooked as part of a retirement plan and considered only as a last resort
                when liquid assets begin to run out. Yet many retirees have substantial home equity and discover that
                accessing it becomes more difficult after their employment income stops.
              </p>
              <h3
                style={{
                  fontSize: '1.25rem',
                  fontWeight: 800,
                  color: '#060a2d',
                  margin: '0.4rem 0 0',
                  paddingTop: '1rem',
                  borderTop: '1px solid #e2e8f0',
                  lineHeight: 1.35,
                }}
              >
                Being debt-free and being financially secure are not necessarily the same thing.
              </h3>
              <p style={{ margin: 0 }}>
                The objective is to manage your assets, equity and debt in a way that best supports your retirement,
                rather than simply eliminating debt.
              </p>
            </div>
          </div>
        </section>

        {/* 3. Big Picture Teaser */}
        <section
          id="big-picture-teaser"
          style={{
            margin: '1rem 0 2.5rem',
            padding: 'clamp(1.75rem, 4vw, 2.5rem)',
            backgroundColor: '#eef5f8',
            border: '1px solid #cbdce5',
            borderRadius: '16px',
          }}
        >
          <h2
            style={{
              fontSize: 'clamp(1.55rem, 2.8vw, 2.05rem)',
              fontWeight: 800,
              color: '#060a2d',
              margin: '0 0 1.5rem',
              lineHeight: 1.25,
            }}
          >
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
              <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#060a2d', margin: '0 0 0.85rem', lineHeight: 1.3 }}>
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
                <a
                  href="#consultation"
                  className="btn btn-primary se-gold-headshot-btn"
                >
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

        {/* 4. Common Questions for Retirees */}
        <section id="common-questions" style={{ padding: '2rem 0' }}>
          <div style={{ maxWidth: '780px', marginBottom: '1.75rem' }}>
            <h2
              style={{
                fontSize: 'clamp(1.55rem, 2.8vw, 2.1rem)',
                fontWeight: 800,
                color: '#060a2d',
                margin: '0 0 0.55rem',
                lineHeight: 1.25,
              }}
            >
              Common Questions for Retirees
            </h2>
            <p style={{ fontSize: '1.03rem', lineHeight: 1.65, color: '#475569', margin: 0 }}>
              Explore the real-life financial and housing decisions we help retirees navigate.
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
              gap: '1.25rem',
              alignItems: 'start',
            }}
          >
            {COMMON_QUESTIONS.map((q) => {
              const isOpen = openQuestionIds.includes(q.id);
              return (
                <article
                  key={q.id}
                  id={q.id}
                  style={{
                    scrollMarginTop: '96px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderLeft: '4px solid #0468e9',
                    borderRadius: '14px',
                    padding: '1.5rem',
                    boxShadow: '0 8px 20px -10px rgba(15, 23, 42, 0.08)',
                  }}
                >
                  <h3 style={{ fontSize: '1.12rem', fontWeight: 800, color: '#060a2d', margin: '0 0 0.7rem', lineHeight: 1.35 }}>
                    {q.title}
                  </h3>
                  <p style={{ fontSize: '0.96rem', lineHeight: 1.65, color: '#334155', margin: '0 0 0.9rem' }}>
                    {q.preview}
                  </p>

                  {isOpen && (
                    <div
                      style={{
                        borderTop: '1px solid #f1f5f9',
                        paddingTop: '0.9rem',
                        marginBottom: '0.9rem',
                        fontSize: '0.94rem',
                        lineHeight: 1.65,
                        color: '#334155',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.75rem',
                      }}
                    >
                      {q.more.map((para, idx) => (
                        <p key={idx} style={{ margin: 0 }}>
                          {para}
                        </p>
                      ))}
                      {(q.links || (q.link ? [q.link] : [])).map((item) => (
                        <div key={item.href}>
                          {item.href.startsWith('#') ? (
                            <a
                              href={item.href}
                              style={{
                                color: '#0468e9',
                                fontWeight: 700,
                                textDecoration: 'underline',
                                textUnderlineOffset: '3px',
                              }}
                            >
                              {item.label}
                            </a>
                          ) : (
                            <Link
                              href={item.href}
                              style={{
                                color: '#0468e9',
                                fontWeight: 700,
                                textDecoration: 'underline',
                                textUnderlineOffset: '3px',
                              }}
                            >
                              {item.label}
                            </Link>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleQuestion(q.id)}
                    aria-expanded={isOpen}
                    style={{
                      backgroundColor: 'transparent',
                      border: 'none',
                      padding: 0,
                      color: '#0468e9',
                      fontWeight: 700,
                      fontSize: '0.9rem',
                      cursor: 'pointer',
                    }}
                  >
                    {isOpen ? 'Show Less ▲' : 'Read More ▼'}
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        {/* 5. Common Tax and Financial Planning Challenges */}
        <section
          id="tax-planning"
          style={{
            scrollMarginTop: '96px',
            margin: '2rem 0',
            padding: 'clamp(1.75rem, 4vw, 2.5rem)',
            backgroundColor: '#eef5f8',
            border: '1px solid #cbdce5',
            borderRadius: '16px',
          }}
        >
          <div style={{ maxWidth: '820px', marginBottom: '1.5rem' }}>
            <h2
              style={{
                fontSize: 'clamp(1.5rem, 2.8vw, 2.05rem)',
                fontWeight: 800,
                color: '#060a2d',
                margin: '0 0 0.65rem',
                lineHeight: 1.25,
              }}
            >
              Common Tax and Financial Planning Challenges With Real Estate
            </h2>
            <p style={{ fontSize: '1rem', lineHeight: 1.65, color: '#334155', margin: 0 }}>
              Real estate can represent a significant portion of your net worth. Coordinating your mortgage strategy
              with your CPA, financial advisor and estate planning attorney can help you evaluate opportunities to
              preserve wealth and maintain financial flexibility.
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: '1.15rem',
            }}
          >
            {TAX_CHALLENGES.map((item) => (
              <article
                key={item.title}
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #cbdce5',
                  borderRadius: '12px',
                  padding: '1.4rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: '#060a2d', margin: '0 0 0.6rem', lineHeight: 1.35 }}>
                    {item.title}
                  </h3>
                  <p style={{ fontSize: '0.94rem', lineHeight: 1.6, color: '#475569', margin: '0 0 0.9rem' }}>
                    {item.body}
                  </p>
                </div>
                <div>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '0.2rem 0.65rem',
                      borderRadius: '999px',
                      backgroundColor: 'rgba(242, 194, 48, 0.18)',
                      border: '1px solid rgba(242, 194, 48, 0.5)',
                      color: '#92400e',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}
                  >
                    Article coming soon
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* 6. Common Reasons Retirees Access Home Equity */}
        <section style={{ padding: '2rem 0' }}>
          <div
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: 'clamp(1.75rem, 4vw, 2.5rem)',
              boxShadow: '0 8px 20px -10px rgba(15, 23, 42, 0.07)',
            }}
          >
            <h2
              style={{
                fontSize: 'clamp(1.5rem, 2.8vw, 2.05rem)',
                fontWeight: 800,
                color: '#060a2d',
                margin: '0 0 0.45rem',
                lineHeight: 1.25,
              }}
            >
              Common Reasons Retirees Want to Access Their Home Equity
            </h2>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0468e9', margin: '0 0 0.85rem' }}>
              You’ve built your equity. What would you like to accomplish with it?
            </h3>
            <p style={{ fontSize: '1rem', lineHeight: 1.65, color: '#334155', margin: '0 0 1.25rem' }}>
              Accessing equity is not necessarily a sign of financial hardship. It may be a way to accomplish important
              goals without unnecessarily liquidating other assets.
            </p>

            <ul
              style={{
                margin: '0 0 1.25rem',
                paddingLeft: '1.25rem',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: '0.65rem 1.5rem',
              }}
            >
              {EQUITY_REASONS.map((reason) => (
                <li key={reason.label} style={{ fontSize: '0.98rem', lineHeight: 1.5 }}>
                  <a
                    href={reason.href}
                    onClick={() => {
                      const targetId = reason.href.replace(/^#/, '');
                      if (COMMON_QUESTIONS.some((q) => q.id === targetId)) {
                        openAndScrollToQuestion(targetId);
                      }
                    }}
                    style={{
                      color: '#0468e9',
                      fontWeight: 600,
                      textDecoration: 'underline',
                      textUnderlineOffset: '3px',
                    }}
                  >
                    {reason.label}
                  </a>
                </li>
              ))}
            </ul>

            <p style={{ fontSize: '0.98rem', lineHeight: 1.65, color: '#060a2d', fontWeight: 600, margin: 0 }}>
              Consider your options before a financial need arises. Having substantial equity does not guarantee that
              you will be able to borrow against it later.
            </p>
          </div>
        </section>

        {/* 7. INSIDER SOLUTIONS — Your Financing Toolkit */}
        <section
          id="solutions"
          style={{
            margin: '1.5rem 0 2.5rem',
            padding: 'clamp(1.75rem, 4vw, 2.5rem)',
            backgroundColor: '#eef5f8',
            border: '1px solid #cbdce5',
            borderRadius: '16px',
          }}
        >
          <div style={{ textAlign: 'center', maxWidth: '820px', margin: '0 auto 2rem' }}>
            <h2 style={{ color: 'var(--primary)', marginBottom: '0.75rem' }}>
              INSIDER SOLUTIONS
            </h2>
            <h3
              style={{
                fontSize: 'clamp(1.35rem, 2.5vw, 1.75rem)',
                fontWeight: 800,
                color: '#060a2d',
                margin: '0 0 0.45rem',
                lineHeight: 1.25,
              }}
            >
              Your Financing Toolkit for Retirement
            </h3>
            <p style={{ fontSize: '1.1rem', fontWeight: 700, color: '#334155', margin: '0 0 0.75rem' }}>
              Retirement Financing Is NOT One-Size-Fits-All
            </p>
            <p style={{ fontSize: '1rem', lineHeight: 1.65, color: '#334155', margin: '0 auto', maxWidth: '780px' }}>
              As independent mortgage brokers, we compare traditional and specialty financing programs to identify
              options that align with your income, assets, equity, existing debt and retirement goals.
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '0.9rem',
              marginBottom: '2rem',
            }}
          >
            {[
              { href: '#heloc', label: '1. Home Equity Lines of Credit' },
              { href: '#closed-end', label: '2. Closed-End Mortgages' },
              { href: '#reverse', label: '3. Reverse Mortgages' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #cbdce5',
                  borderTop: '3px solid #060a2d',
                  borderRadius: '10px',
                  padding: '1rem 1.15rem',
                  color: '#060a2d',
                  fontWeight: 700,
                  fontSize: '0.96rem',
                  textDecoration: 'none',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span>{item.label}</span>
                <span style={{ color: '#0468e9' }}>↓</span>
              </a>
            ))}
          </div>

          {/* Solution 1: HELOC */}
          <div id="heloc" style={{ scrollMarginTop: '96px', paddingTop: '1.5rem', borderTop: '1px solid #cbdce5', marginBottom: '1.75rem' }}>
            <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#060a2d', margin: '0 0 0.75rem' }}>
              1. Accessing Equity With a Home Equity Line of Credit (HELOC)
            </h3>
            <p style={{ fontSize: '0.98rem', lineHeight: 1.68, color: '#334155', margin: '0 0 1rem' }}>
              A HELOC provides flexible access to funds as needed during the draw period. It may be structured in first
              position on a paid-off property or second position behind an existing mortgage. Rates and payments are
              generally variable.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem', fontSize: '0.96rem', lineHeight: 1.65, color: '#334155' }}>
              <div>
                <h4 style={{ fontSize: '1.04rem', fontWeight: 700, color: '#060a2d', margin: '0 0 0.35rem' }}>
                  Traditional &amp; Credit Union HELOCs
                </h4>
                <p style={{ margin: '0 0 0.5rem' }}>
                  For borrowers with sufficient qualifying income, banks and credit unions may offer competitive rates
                  and relatively low closing costs. Qualifying income may include Social Security, pensions, annuities,
                  rental income and eligible retirement distributions.
                </p>
                <Link
                  href="/resource-library/how-to-shop-for-a-heloc"
                  style={{ color: '#0468e9', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '3px' }}
                >
                  Read: How to Shop for a HELOC →
                </Link>
              </div>
              <div>
                <h4 style={{ fontSize: '1.04rem', fontWeight: 700, color: '#060a2d', margin: '0 0 0.35rem' }}>
                  Alternative Documentation HELOCs — Asset-Based &amp; Retirement Income
                </h4>
                <p style={{ margin: 0 }}>
                  Some lenders convert eligible financial assets into calculated monthly qualifying income through asset
                  depletion. This does not necessarily require actually withdrawing those assets. Other programs may
                  accept documented recurring retirement distributions, including newly established distributions when
                  guidelines permit. Eligibility, asset adjustments and income continuance requirements vary. Coordinate
                  any new distribution plan with your CPA or financial advisor.
                </p>
              </div>
              <div>
                <h4 style={{ fontSize: '1.04rem', fontWeight: 700, color: '#060a2d', margin: '0 0 0.35rem' }}>
                  Streamlined HELOCs — Funding in as Little as Five Days
                </h4>
                <p style={{ margin: 0 }}>
                  Some programs use automated valuations, online verification and electronic documentation to expedite
                  financing. Eligible transactions may fund in as little as five days, subject to underwriting,
                  documentation, property eligibility and applicable waiting periods.
                </p>
              </div>
              <div>
                <h4 style={{ fontSize: '1.04rem', fontWeight: 700, color: '#060a2d', margin: '0 0 0.35rem' }}>
                  EquitySelect — Larger Credit Lines With Lower Required Payments
                </h4>
                <p style={{ margin: 0 }}>
                  Traditional HELOC qualifying payments can limit borrowing power even for homeowners with substantial
                  equity. EquitySelect offers an alternative approach that may provide larger lines and lower required
                  payments in first or second position, subject to program guidelines. Lower payments do not necessarily
                  mean lower borrowing costs; understand how interest accrues, whether balances can increase and when
                  repayment is required.
                </p>
                {equitySelectPost && (
                  <div style={{ marginTop: '0.9rem' }}>
                    <BlogCard post={equitySelectPost} compact />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Solution 2: Closed-End */}
          <div id="closed-end" style={{ scrollMarginTop: '96px', paddingTop: '1.5rem', borderTop: '1px solid #cbdce5', marginBottom: '1.75rem' }}>
            <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#060a2d', margin: '0 0 0.75rem' }}>
              2. Accessing Equity With a Closed-End First or Second Mortgage
            </h3>
            <p style={{ fontSize: '0.98rem', lineHeight: 1.68, color: '#334155', margin: '0 0 1rem' }}>
              A closed-end mortgage provides a specified lump sum at closing. Fixed-rate options can provide predictable
              principal and interest payments, making them attractive when the amount needed is known upfront.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem', fontSize: '0.96rem', lineHeight: 1.65, color: '#334155' }}>
              <div>
                <h4 style={{ fontSize: '1.04rem', fontWeight: 700, color: '#060a2d', margin: '0 0 0.35rem' }}>
                  First Mortgage or Fixed-Rate Second Mortgage?
                </h4>
                <p style={{ margin: '0 0 0.5rem' }}>
                  A new first mortgage may make sense when your home is paid off or refinancing the entire balance
                  produces a better outcome. A closed-end second mortgage can preserve your existing low-rate first
                  mortgage. We compare blended rates, payments, closing costs and projected interest rather than looking
                  at the second mortgage rate in isolation.
                </p>
                <Link
                  href="/geek-out/weighted-average"
                  style={{ color: '#0468e9', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '3px' }}
                >
                  Explore our Blended Rate Calculator →
                </Link>
              </div>
              <div>
                <h4 style={{ fontSize: '1.04rem', fontWeight: 700, color: '#060a2d', margin: '0 0 0.35rem' }}>
                  Traditional Retirement Income Qualifying
                </h4>
                <p style={{ margin: 0 }}>
                  Conventional, jumbo and specialty programs may recognize Social Security, pensions, annuities,
                  retirement account distributions, investment income and rental income. Employment income is not
                  necessarily required.
                </p>
              </div>
              <div>
                <h4 style={{ fontSize: '1.04rem', fontWeight: 700, color: '#060a2d', margin: '0 0 0.35rem' }}>
                  Alternative Documentation &amp; Asset-Based Qualifying
                </h4>
                <p style={{ margin: 0 }}>
                  When regular income does not reflect your financial strength, specialty lenders may calculate
                  qualifying income from eligible assets or accept qualifying retirement distributions. Asset depletion
                  formulas, documentation and eligibility vary by lender. We evaluate these alternatives alongside
                  traditional financing.
                </p>
              </div>
            </div>
          </div>

          {/* Solution 3: Reverse Mortgages */}
          <div id="reverse" style={{ scrollMarginTop: '96px', paddingTop: '1.5rem', borderTop: '1px solid #cbdce5' }}>
            <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#060a2d', margin: '0 0 0.75rem' }}>
              3. Reverse Mortgages — An Often-Overlooked Retirement Planning Tool
            </h3>
            <p style={{ fontSize: '0.98rem', lineHeight: 1.68, color: '#334155', margin: '0 0 1rem' }}>
              Reverse Mortgages are never our default pitch, but for the right borrower situation they can be a powerful
              loan option and financial planning tool. Reverse mortgages may help manage debt, preserve liquid assets,
              improve cash flow, and even be a valuable tax planning tool. These special mortgages generally do not
              require monthly principal and interest payments. Unpaid interest and applicable charges accumulate,
              increasing the loan balance and reducing remaining equity. Homeowners retain ownership and remain
              responsible for property taxes, insurance, maintenance and occupancy requirements. Homeowners can sell
              their home whenever they want and all net proceeds from the sale go to the borrower. If the borrower/owner
              dies, the estate inherits the property.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem', fontSize: '0.96rem', lineHeight: 1.65, color: '#334155' }}>
              <div>
                <h4 style={{ fontSize: '1.04rem', fontWeight: 700, color: '#060a2d', margin: '0 0 0.35rem' }}>
                  Modern 55+ &amp; 62+ Equity-Based Solutions (Reverse Options)
                </h4>
                <p style={{ margin: 0 }}>
                  Modern reverse programs—including 55+ second-position reverse HELOCs that leave a low-rate first
                  mortgage intact, 55+ “proprietary reverse mortgages”, traditional 62+ Proprietary and HECM reverse
                  mortgages, and HECM-for-Purchase options—ALL are heavily regulated, non-recourse, and very different
                  from outdated stereotypes. It is important to understand the Pros and Cons of reverse mortgages.
                </p>
              </div>
              <div>
                <h4 style={{ fontSize: '1.04rem', fontWeight: 700, color: '#060a2d', margin: '0 0 0.35rem' }}>
                  Traditional FHA-Insured HECM
                </h4>
                <p style={{ margin: 0 }}>
                  Generally available to eligible homeowners age 62 and older, a Home Equity Conversion Mortgage may be
                  used to pay off existing mortgage debt, establish a line of credit, receive periodic disbursements or
                  purchase a replacement primary residence. The unused portion of an eligible HECM credit line may grow
                  according to loan terms. FHA mortgage insurance, financial assessment, lending limits and independent
                  counseling requirements apply.
                </p>
              </div>
              <div>
                <h4 style={{ fontSize: '1.04rem', fontWeight: 700, color: '#060a2d', margin: '0 0 0.35rem' }}>
                  Proprietary &amp; Jumbo Reverse Mortgages — First Position
                </h4>
                <p style={{ margin: 0 }}>
                  Private reverse mortgage programs may offer higher loan amounts, different property eligibility and
                  minimum ages as low as 55 in certain states. These programs are not FHA-insured, and their costs,
                  borrower protections and surviving spouse provisions vary.
                </p>
              </div>
              <div>
                <h4 style={{ fontSize: '1.04rem', fontWeight: 700, color: '#060a2d', margin: '0 0 0.35rem' }}>
                  Proprietary Second-Position Reverse Mortgages
                </h4>
                <p style={{ margin: 0 }}>
                  Eligible homeowners may be able to retain their existing low-rate first mortgage and access additional
                  equity through a reverse mortgage in second position, without adding a required monthly principal and
                  interest payment on the reverse loan. Required payments on the existing first mortgage must continue.
                </p>
              </div>
              <div>
                <h4 style={{ fontSize: '1.04rem', fontWeight: 700, color: '#060a2d', margin: '0 0 0.35rem' }}>
                  Is a Reverse Mortgage Right for You?
                </h4>
                <p style={{ margin: 0 }}>
                  We evaluate age, available equity, financing costs, housing plans, surviving spouse protections and
                  the impact on your estate. A traditional mortgage, HELOC or move may be a better alternative. Reverse
                  loans typically become due when the last eligible borrower dies, sells or permanently leaves the home,
                  subject to applicable protections and loan terms.
                </p>
              </div>

              <div
                style={{
                  marginTop: '0.6rem',
                  backgroundColor: '#ffffff',
                  border: '1px solid #cbdce5',
                  borderLeft: '4px solid #f2c230',
                  borderRadius: '12px',
                  padding: '1.35rem 1.5rem',
                }}
              >
                <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#92400e', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.3rem' }}>
                  Deep Dive • Comprehensive Guide Coming Soon
                </div>
                <h4 style={{ fontSize: '1.12rem', fontWeight: 800, color: '#060a2d', margin: '0 0 0.4rem' }}>
                  Understanding Modern Reverse Mortgages
                </h4>
                <p style={{ margin: 0, fontSize: '0.94rem', color: '#475569' }}>
                  Learn the pros, cons and financial planning strategies of traditional HECMs, proprietary jumbo reverse
                  mortgages and second-position reverse mortgages.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 8. Success Stories Section */}
      <section className="section bg-color" style={{ paddingTop: '1.5rem', paddingBottom: '3.5rem' }}>
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <h2 style={{ color: 'var(--primary)', marginBottom: '0.5rem' }}>Success Stories</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '1.05rem', margin: 0 }}>
              Real clients who partnered with David &amp; Rakesh to structure smart retirement financing.
            </p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '2rem' }}>
            {retireeReviews.map((review, idx) => (
              <ReviewCard key={idx} review={review} />
            ))}
          </div>
        </div>
      </section>

      {/* 9. Related Insights */}
      <RelatedInsights
        categoryId="cat-retirees"
        excludeSlug="equityselect-heloc-for-high-equity-homeowners"
        title="Retirement & 55+ Mortgage Insights"
        subtitle="Articles and scenario breakdowns on equity strategies, Prop 19, and asset-depletion qualifying by David and Rakesh."
        background="#FFFFFF"
      />

      {/* 10. Consultation Section */}
      <section id="consultation" className="se-contact-section" style={{ scrollMarginTop: '80px' }}>
        <div className="container" style={{ maxWidth: '680px' }}>
          <div style={{ textAlign: 'center', marginBottom: '2.25rem' }}>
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
              Let’s Map Out Your Retirement Housing Options Together
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '1.05rem', lineHeight: 1.65, maxWidth: '620px', margin: '0 auto 0.75rem' }}>
              Tell us what you hope to accomplish. We’ll walk through the options and side-by-side numbers you can share
              with your spouse, family, CPA or financial advisor.
            </p>
            <p style={{ color: '#060a2d', fontSize: '1rem', fontWeight: 700, margin: '0 auto 0.85rem' }}>
              No obligation. No hard pitch. Just an informed conversation about your options.
            </p>
            <p style={{ marginTop: '0.5rem', fontSize: '0.98rem', color: 'var(--primary)', fontWeight: 600 }}>
              Call Team Insider:{' '}
              <a href="tel:+18588485653" style={{ color: 'var(--secondary, #0468E9)', textDecoration: 'underline' }}>
                (858) 848-5653
              </a>
            </p>
          </div>

          <ScheduleCallForm source="Mortgages for Retirees" />

          <p
            style={{
              marginTop: '2rem',
              fontSize: '0.82rem',
              color: '#64748b',
              textAlign: 'center',
              lineHeight: 1.6,
            }}
          >
            Educational &amp; Planning Note: Insider Mortgage provides mortgage financing guidance, not tax, legal,
            estate planning or investment advisory services. Consult your qualified advisors before making significant
            financial decisions. Financing is subject to lender approval, program eligibility, property requirements and
            applicable regulations. Real estate secures these loans; failure to meet loan obligations may result in
            foreclosure.
          </p>
        </div>
      </section>
    </main>
  );
}
