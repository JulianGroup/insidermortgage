"use client";
import React from 'react';
import Link from 'next/link';
import ScheduleCallForm from '../components/ScheduleCallForm';

const SIX_PILLARS = [
  {
    title: 'Mortgage & Debt Management',
    body: 'Debt is not simply a balance to eliminate. Its cost, structure, repayment obligations and effect on liquidity matter. We evaluate how financing or paying down debt affects your overall financial position, not just your interest rate or monthly payment.'
  },
  {
    title: 'Estate Planning',
    body: 'Real estate ownership, existing mortgage obligations and access to equity can influence your ability to support a surviving spouse or transfer wealth to family. We coordinate financing considerations with your estate planning attorney before changes to ownership or borrowing are made.'
  },
  {
    title: 'Tax Strategies',
    body: 'How you fund a major expense, acquire property or sell an appreciated asset can have different tax consequences. Working with your CPA, we help compare financing alternatives with other sources of funds so that borrowing costs and potential tax impacts are considered together.'
  },
  {
    title: 'Retirement Planning',
    body: 'As employment income gives way to retirement income, the emphasis shifts toward sustainable cash flow, liquidity and financial independence. Traditional mortgages, asset-based financing, credit lines and reverse mortgages may each warrant consideration, depending on the circumstances.',
    link: { href: '/retirees', label: 'Explore mortgage strategies for retirees →' }
  },
  {
    title: 'Asset Management & Protection',
    body: 'Using liquid assets to pay down debt may reduce interest expense but also reduce financial flexibility. Borrowing may preserve investments but adds costs and risk. We work alongside your wealth advisor to consider the trade-offs in the context of your reserves, investment objectives and risk tolerance.'
  },
  {
    title: 'Investment Real Estate',
    body: 'Financing choices affect cash flow, leverage, liquidity and the ability to acquire or retain income-producing property. We help investors evaluate borrowing structures in relation to their broader investment goals, rather than treating each property as an isolated transaction.',
    link: { href: '/tools/rental-analyzer', label: 'Explore our Rental Property Analyzer →' }
  }
];

const ADVISORY_TEAM = [
  {
    title: 'Wealth Managers & Financial Advisors',
    body: 'Investment strategy, retirement income, asset allocation and liquidity planning.'
  },
  {
    title: 'CPAs & Tax Professionals',
    body: 'Income tax, capital gains, retirement distributions and tax-efficient planning.'
  },
  {
    title: 'Estate Planning Attorneys',
    body: 'Ownership, trusts, estate objectives and intergenerational wealth transfer.'
  },
  {
    title: 'Team Insider — Mortgage Strategists',
    body: 'Mortgage debt, real estate equity, financing alternatives and the impact of borrowing on your broader financial plan.',
    highlight: true
  }
];

export default function BigPicture() {
  return (
    <main style={{ minHeight: '100vh', backgroundColor: '#f8fafc', color: '#1e293b', paddingBottom: '5rem' }}>
      {/* Hero Section */}
      <section
        style={{
          padding: '4.5rem 1.25rem 3.75rem',
          backgroundColor: '#060a2d',
          color: '#ffffff',
          textAlign: 'center',
          borderBottom: '4px solid #f2c230'
        }}
      >
        <div style={{ maxWidth: '880px', margin: '0 auto' }}>
          <div
            style={{
              display: 'inline-block',
              padding: '6px 16px',
              backgroundColor: 'rgba(242, 194, 48, 0.14)',
              border: '1px solid rgba(242, 194, 48, 0.42)',
              color: '#f2c230',
              borderRadius: '999px',
              fontSize: '0.8rem',
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              marginBottom: '1.15rem'
            }}
          >
            Insider Mortgage | Our Philosophy
          </div>

          <h1
            style={{
              fontSize: 'clamp(2.15rem, 4.8vw, 3.35rem)',
              fontWeight: 800,
              lineHeight: 1.15,
              margin: '0 0 0.85rem',
              color: '#ffffff'
            }}
          >
            We Look at the BIG PICTURE
          </h1>

          <h2
            style={{
              fontSize: 'clamp(1.2rem, 2.5vw, 1.65rem)',
              fontWeight: 600,
              lineHeight: 1.35,
              margin: '0 auto 1rem',
              maxWidth: '760px',
              color: '#f2c230'
            }}
          >
            A mortgage is more than a loan. It&apos;s a financial tool and a strategy.
          </h2>

          <p
            style={{
              fontSize: '1.08rem',
              lineHeight: 1.6,
              color: 'rgba(255, 255, 255, 0.86)',
              maxWidth: '680px',
              margin: '0 auto'
            }}
          >
            Mortgage strategy within the context of your entire balance sheet.
          </p>
        </div>
      </section>

      <div style={{ maxWidth: '1080px', margin: '0 auto', padding: '0 1.25rem' }}>
        {/* Introducing Financial "WHEALTH" */}
        <section style={{ padding: '3.5rem 0 2.5rem' }}>
          <div style={{ maxWidth: '820px', margin: '0 auto', textAlign: 'center' }}>
            <h2
              style={{
                fontSize: 'clamp(1.65rem, 3vw, 2.25rem)',
                fontWeight: 800,
                color: '#060a2d',
                margin: '0 0 1.15rem',
                lineHeight: 1.25
              }}
            >
              Introducing Financial &ldquo;WHEALTH&rdquo;
            </h2>
            <p style={{ fontSize: '1.05rem', lineHeight: 1.7, color: '#334155', margin: '0 0 1rem' }}>
              Financial decisions rarely exist in isolation. The way you manage mortgage debt and real estate equity can
              affect your investments, liquidity, taxes, retirement income and the wealth you ultimately transfer to
              your family.
            </p>
            <p style={{ fontSize: '1.05rem', lineHeight: 1.7, color: '#334155', margin: '0 0 2.25rem' }}>
              We call our coordinated approach Financial &ldquo;WHEALTH.&rdquo; It brings together six interconnected
              areas of financial planning, with mortgage and debt management as our area of expertise.
            </p>
          </div>

          <figure
            style={{
              margin: '0 auto',
              maxWidth: '760px',
              backgroundColor: '#060a2d',
              borderRadius: '16px',
              overflow: 'hidden',
              border: '1px solid #cbd5e1',
              boxShadow: '0 20px 35px -12px rgba(6, 10, 45, 0.22)'
            }}
          >
            <img
              src="/images/big-picture-whealth.jpg"
              alt="IMC's Big Picture Strategic Financial Framework — Financial Whealth connecting Mortgage & Debt Management, Estate Planning, Tax Strategies, Retirement Planning, Asset Management & Protection, and Investment Real Estate"
              fetchPriority="high"
              decoding="async"
              style={{ width: '100%', height: 'auto', display: 'block' }}
            />
          </figure>
        </section>

        {/* Six Interconnected Areas */}
        <section style={{ padding: '2.5rem 0' }}>
          <div style={{ maxWidth: '760px', marginBottom: '1.75rem' }}>
            <h2
              style={{
                fontSize: 'clamp(1.55rem, 2.8vw, 2.1rem)',
                fontWeight: 800,
                color: '#060a2d',
                margin: '0 0 0.65rem',
                lineHeight: 1.25
              }}
            >
              Six Interconnected Areas of Your Financial Life
            </h2>
            <p style={{ fontSize: '1.02rem', lineHeight: 1.65, color: '#475569', margin: 0 }}>
              A decision in any one of these areas may change the opportunities and challenges in another. The arrows in
              our wheel represent that two-way relationship.
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: '1.25rem'
            }}
          >
            {SIX_PILLARS.map((pillar) => (
              <article
                key={pillar.title}
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderTop: '3px solid #060a2d',
                  borderRadius: '14px',
                  padding: '1.6rem',
                  boxShadow: '0 8px 20px -8px rgba(15, 23, 42, 0.08)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}
              >
                <div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#060a2d', margin: '0 0 0.7rem', lineHeight: 1.3 }}>
                    {pillar.title}
                  </h3>
                  <p style={{ fontSize: '0.96rem', lineHeight: 1.65, color: '#334155', margin: 0 }}>
                    {pillar.body}
                  </p>
                </div>

                {pillar.link && (
                  <div style={{ marginTop: '1.1rem', paddingTop: '0.85rem', borderTop: '1px solid #f1f5f9' }}>
                    <Link
                      href={pillar.link.href}
                      style={{
                        color: '#0468e9',
                        fontWeight: 700,
                        fontSize: '0.92rem',
                        textDecoration: 'none'
                      }}
                    >
                      {pillar.link.label}
                    </Link>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>

        {/* What Does Looking at the BIG PICTURE Mean in Practice? */}
        <section
          style={{
            margin: '2rem 0',
            padding: '2.5rem 2.25rem',
            backgroundColor: '#eef5f8',
            border: '1px solid #cbdce5',
            borderLeft: '5px solid #060a2d',
            borderRadius: '16px'
          }}
        >
          <h2
            style={{
              fontSize: 'clamp(1.5rem, 2.8vw, 2.05rem)',
              fontWeight: 800,
              color: '#060a2d',
              margin: '0 0 1.25rem',
              lineHeight: 1.25
            }}
          >
            What Does Looking at the BIG PICTURE Mean in Practice?
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '1.02rem', lineHeight: 1.7, color: '#1e293b' }}>
            <p style={{ margin: 0 }}>
              Consider a homeowner who needs funds for a major home improvement. Should the money come from savings,
              investment accounts, a retirement distribution or home equity? Each choice affects the household
              differently.
            </p>
            <p style={{ margin: 0 }}>
              Or consider an investor contemplating the sale of a highly appreciated property. Would retaining the
              property and accessing equity make sense, or would selling and reallocating the proceeds better support
              the long-term plan?
            </p>
            <p style={{ margin: 0 }}>
              For a retired couple, paying off a mortgage may feel reassuring. But the decision should also account for
              the interest rate, remaining liquid reserves, potential tax consequences and the financial position of a
              surviving spouse.
            </p>
            <p
              style={{
                margin: '0.5rem 0 0',
                paddingTop: '1rem',
                borderTop: '1px solid #cbdce5',
                color: '#060a2d'
              }}
            >
              <strong>The right answer depends on more than the mortgage itself.</strong> We compare the alternatives,
              including the option not to borrow, so that decisions can be made with a clearer understanding of the
              costs, benefits and risks.
            </p>
          </div>
        </section>

        {/* Working Alongside Your Advisory Team */}
        <section style={{ padding: '2.5rem 0' }}>
          <div style={{ maxWidth: '760px', marginBottom: '1.75rem' }}>
            <h2
              style={{
                fontSize: 'clamp(1.55rem, 2.8vw, 2.1rem)',
                fontWeight: 800,
                color: '#060a2d',
                margin: '0 0 0.65rem',
                lineHeight: 1.25
              }}
            >
              Working Alongside Your Advisory Team
            </h2>
            <p style={{ fontSize: '1.02rem', lineHeight: 1.65, color: '#475569', margin: 0 }}>
              We believe the most effective planning occurs when your financial professionals work together.
            </p>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '1.15rem'
            }}
          >
            {ADVISORY_TEAM.map((member) => (
              <article
                key={member.title}
                style={{
                  backgroundColor: member.highlight ? '#060a2d' : '#ffffff',
                  color: member.highlight ? '#ffffff' : '#1e293b',
                  border: member.highlight ? '2px solid #f2c230' : '1px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '1.5rem',
                  boxShadow: member.highlight
                    ? '0 14px 28px -10px rgba(6, 10, 45, 0.25)'
                    : '0 6px 16px -8px rgba(15, 23, 42, 0.07)'
                }}
              >
                <h3
                  style={{
                    fontSize: '1.12rem',
                    fontWeight: 800,
                    color: member.highlight ? '#f2c230' : '#060a2d',
                    margin: '0 0 0.6rem',
                    lineHeight: 1.3
                  }}
                >
                  {member.title}
                </h3>
                <p
                  style={{
                    fontSize: '0.95rem',
                    lineHeight: 1.6,
                    color: member.highlight ? 'rgba(255, 255, 255, 0.88)' : '#475569',
                    margin: 0
                  }}
                >
                  {member.body}
                </p>
              </article>
            ))}
          </div>

          <p
            style={{
              marginTop: '1.5rem',
              marginBottom: 0,
              fontSize: '1.02rem',
              lineHeight: 1.65,
              color: '#334155',
              fontWeight: 500
            }}
          >
            We do not replace your advisory team. We serve as a specialized mortgage resource, helping you and your
            advisors evaluate financing options together.
          </p>
        </section>

        {/* Closing CTA & Consultation Form */}
        <section
          id="consultation"
          style={{
            marginTop: '2rem',
            padding: '2.75rem 2rem',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '16px',
            boxShadow: '0 12px 28px -10px rgba(15, 23, 42, 0.08)'
          }}
        >
          <div style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 2rem' }}>
            <h2
              style={{
                fontSize: 'clamp(1.6rem, 3vw, 2.15rem)',
                fontWeight: 800,
                color: '#060a2d',
                margin: '0 0 0.9rem',
                lineHeight: 1.25
              }}
            >
              We Start With Your Objectives — Not a Mortgage Product.
            </h2>
            <p style={{ fontSize: '1.02rem', lineHeight: 1.65, color: '#475569', margin: '0 0 0.85rem' }}>
              Whether you are buying a home, managing investment real estate, running a business or planning for
              retirement, we welcome the opportunity to help you evaluate your options within the context of your entire
              financial picture.
            </p>
            <p style={{ fontSize: '1.05rem', fontWeight: 700, color: '#060a2d', margin: 0 }}>
              The goal is to make the pieces of your financial life work together.
            </p>
          </div>

          <div style={{ maxWidth: '640px', margin: '0 auto' }}>
            <ScheduleCallForm source="Big Picture" title="Schedule a Call with Team Insider" />
          </div>

          <p
            style={{
              fontSize: '0.8rem',
              color: '#64748b',
              textAlign: 'center',
              maxWidth: '720px',
              margin: '1.75rem auto 0',
              lineHeight: 1.55
            }}
          >
            Insider Mortgage provides mortgage financing guidance, not investment, tax, legal or estate planning advice.
            Financing is subject to lender approval and applicable program requirements.
          </p>
        </section>
      </div>
    </main>
  );
}
