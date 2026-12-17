"use client";
import React from 'react';
import Link from 'next/link';
import './Hero.css';

const HeroV6 = () => {
  const specializations = [
    {
      label: 'Self-Employed',
      href: '#self-employed',
      twoLine: false,
      icon: (
        <svg viewBox="0 0 36 32" width="30" height="27" fill="none" stroke="#0A2342" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="13.5" cy="9.5" r="5" />
          <path d="M11 17.5C6.8 18.2 4 21.5 4 26v2h11.5" />
          <circle cx="24.5" cy="22" r="3.2" />
          <path d="M24.5 15.2v2.1M24.5 26.7v2.1M17.7 22h2.1M29.2 22h2.1M19.7 17.2l1.5 1.5M27.8 25.3l1.5 1.5M29.3 17.2l-1.5 1.5M21.2 25.3l-1.5 1.5" strokeWidth="2.4" />
        </svg>
      )
    },
    {
      label: 'Investors',
      href: '#investors',
      twoLine: false,
      icon: (
        <svg viewBox="0 0 38 32" width="32" height="27" fill="none" stroke="#0A2342" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18.5 12V4.5h11v12.5" />
          <rect x="21.5" y="7.5" width="1.6" height="1.6" fill="#0A2342" stroke="none" />
          <rect x="25.5" y="7.5" width="1.6" height="1.6" fill="#0A2342" stroke="none" />
          <rect x="21.5" y="11" width="1.6" height="1.6" fill="#0A2342" stroke="none" />
          <rect x="25.5" y="11" width="1.6" height="1.6" fill="#0A2342" stroke="none" />
          <path d="M5.5 23V14.5L13.5 9l8 5.5V22" />
          <rect x="8.5" y="15.5" width="1.8" height="1.8" fill="#0A2342" stroke="none" />
          <rect x="12.6" y="15.5" width="1.8" height="1.8" fill="#0A2342" stroke="none" />
          <rect x="16.7" y="15.5" width="1.8" height="1.8" fill="#0A2342" stroke="none" />
          <rect x="12.3" y="19.5" width="2.4" height="4.5" fill="#0A2342" stroke="none" />
          <path d="M3 26.5C13 28.5 24 25.5 32.5 17.5" strokeWidth="2.5" />
          <path d="M27.8 16.8l5.2.3-.5 5.2" strokeWidth="2.4" />
        </svg>
      )
    },
    {
      label: 'First Time Buyers',
      href: '#first-time-buyers',
      twoLine: false,
      icon: (
        <svg viewBox="0 0 38 32" width="32" height="27" fill="none" stroke="#0A2342" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3.5 15.5L15 6.5l9.5 7.5" />
          <path d="M6.5 13V6.5h4.2v3.6" />
          <path d="M6.5 17.5V27h5.8v-6.5h5.4V27h5.8v-6.5" />
          <path d="M31 11.5v9M26.5 16h9" strokeWidth="2.6" />
        </svg>
      )
    },
    {
      label: 'Retirees',
      href: '#retirees',
      twoLine: false,
      icon: (
        <svg viewBox="0 0 38 32" width="32" height="27" fill="none" stroke="#0A2342" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12.5 20.5a6.5 6.5 0 0 1 13 0" />
          <path d="M19 5.5v4M11.8 7.8l2 3.4M26.2 7.8l-2 3.4M6.8 13.2l3.3 2.1M31.2 13.2l-3.3 2.1" />
          <path d="M3.5 25c5.5-3 11.5-2.5 16.5 1.5" strokeWidth="2.5" />
          <path d="M16.5 28c4.8-4.5 11.5-5.5 18-3" strokeWidth="2.5" />
        </svg>
      )
    },
    {
      label: 'Accessing Equity',
      key: 'Accessing Equity',
      href: '/refinance/',
      twoLine: false,
      icon: (
        <svg viewBox="0 0 38 32" width="32" height="27" fill="none" stroke="#0A2342" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3.5 15.5L15 6.5l9.5 7.5" />
          <path d="M6.5 13V6.5h4.2v3.6" />
          <path d="M6.5 17.5V27h5.8v-6.5h5.4V27h5.8v-6.5" />
          <path d="M31 9.5v13" strokeWidth="2" />
          <path d="M34 13c0-1.4-1.3-2.3-3-2.3s-3 .9-3 2.2c0 1.4 1.2 1.9 3 2.3 1.8.4 3.1 1 3.1 2.4 0 1.5-1.3 2.4-3.1 2.4s-3.1-.9-3.1-2.3" strokeWidth="2.1" />
        </svg>
      )
    }
  ];

  return (
    <React.Fragment>
      <div className="hero-v6-wrapper">
        {/* Aspect-Ratio Locked Hero Stage */}
        <section className="hero-v6-stage">
          <img
            src="/splash-bg.webp"
            srcSet="/splash-bg-mobile.webp 960w, /splash-bg.webp 1920w"
            sizes="100vw"
            alt="Surfing dog riding the interest rate wave"
            className="hero-v6-bg-img"
            width={1920}
            height={1080}
            fetchPriority="high"
          />

          {/* Top Headline & Subtitle Block */}
          <div className="hero-v6-header">
            <h1 className="hero-v6-title-h1">
              <span className="sr-only">
                San Diego Mortgage Broker &amp; Loan Specialists - Trusted Mortgage Experts
              </span>
              <img
                src="/headline-graphic.webp"
                alt="Trusted Mortgage Experts - San Diego Mortgage Broker"
                className="hero-v6-headline-img"
                width={1297}
                height={134}
                fetchPriority="high"
              />
            </h1>

            <p className="hero-v6-subtitle">
              Recommended by{' '}
              <span className="hero-v6-subtitle-accent">
                Professionals, Friends &amp; Family.
              </span>
            </p>
          </div>

          {/* Right Callout: White script + gold swoosh positioned over the wave */}
          <div className="hero-v6-wave-callout">
            <div className="hero-v6-wave-quote-duo">
              <img
                src="/wave-quote-graphic.webp"
                alt="I'm riding the interest rate wave"
                className="hero-v6-wave-quote-text"
                width={325}
                height={138}
                loading="lazy"
                decoding="async"
              />
              <img
                src="/wave-quote-graphic.webp"
                alt=""
                aria-hidden="true"
                className="hero-v6-wave-quote-swoosh"
                width={325}
                height={138}
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>

          {/* Wavy Divider at the bottom of the 16:9 image */}
          <div className="hero-v6-wave-divider">
            <svg
              viewBox="0 0 1440 110"
              preserveAspectRatio="none"
              className="hero-v6-wave-svg"
            >
              <path
                d="M0,78 C160,12 370,12 560,55 C740,95 860,95 1030,62 C1180,32 1320,82 1440,65 L1440,110 L0,110 Z"
                fill="#041E3A"
              />
              <path
                d="M0,78 C160,12 370,12 560,55 C740,95 860,95 1030,62 C1180,32 1320,82 1440,65"
                fill="none"
                stroke="#F2C230"
                strokeWidth="4.5"
              />
            </svg>
          </div>
        </section>

        {/* Dark Navy Footer Band for Specializations */}
        <section className="hero-v6-specializations-band">
          <div className="hero-v6-spec-inner">
            <h2 className="hero-v6-spec-heading">
              <strong>Team Insider</strong> specializes in loans for:
            </h2>

            <div className="hero-v6-spec-pills">
              {specializations.map((item) => (
                <a
                  key={item.key || item.label}
                  href={item.href}
                  className={`hero-v6-spec-pill ${item.twoLine ? 'hero-v6-spec-pill-twoline' : ''}`}
                >
                  <span className="hero-v6-spec-pill-icon">{item.icon}</span>
                  <span className="hero-v6-spec-pill-label">{item.label}</span>
                  <span className="hero-v6-spec-pill-chevron">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#0A2342" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="9 6 15 12 9 18" />
                    </svg>
                  </span>
                </a>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Bio Section Below Splash Page */}
      <section className="hero" style={{ padding: '4rem 1rem', background: 'var(--primary)', position: 'relative', zIndex: 2 }}>
        <div className="container hero-container animate-fade-in" style={{ padding: 0 }}>
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            marginBottom: '2.5rem',
            fontFamily: "'Montserrat', sans-serif",
            color: '#FFFFFF'
          }}>
            <h2 style={{
              margin: 0,
              fontFamily: "'Montserrat', sans-serif",
              fontWeight: 800,
              fontSize: 'clamp(2.4rem, 5vw, 3.8rem)',
              lineHeight: 1.05,
              letterSpacing: '-0.5px',
              color: '#FFFFFF'
            }}>
              Team Insider
            </h2>

            <svg
              viewBox="0 0 420 26"
              preserveAspectRatio="none"
              style={{
                width: 'clamp(240px, 44vw, 390px)',
                height: 'clamp(14px, 2.2vw, 22px)',
                margin: '0.2rem 0 0.25rem 0',
                display: 'block'
              }}
            >
              <path
                d="M6,20 Q205,2 414,15 Q210,11 18,24 Z"
                fill="#F2C230"
              />
            </svg>

            <p style={{
              margin: 0,
              fontFamily: "'Montserrat', sans-serif",
              fontWeight: 500,
              fontSize: 'clamp(1.25rem, 2.6vw, 2rem)',
              lineHeight: 1.2,
              color: '#FFFFFF'
            }}>
              led by <strong style={{ fontWeight: 700 }}>David &amp; Rakesh</strong>
            </p>
          </div>
          
          <div className="partners-section" style={{ marginTop: '0' }}>
            <div className="partner-card">
              <img src="/david-sider-sm.webp" alt="David Sider" className="partner-bg-image" width={600} height={400} loading="lazy" decoding="async" />
              <div className="partner-info">
                <h3>David Sider</h3>
                <p className="partner-title">Managing Partner / Broker</p>
                <Link href="/bio-david" className="partner-bio-btn">Read Bio &rarr;</Link>
              </div>
            </div>

            <div className="partner-card">
              <img src="/rakesh-jain.webp" alt="Rakesh Jain" className="partner-bg-image" width={332} height={336} loading="lazy" decoding="async" />
              <div className="partner-info">
                <h3>Rakesh Jain</h3>
                <p className="partner-title">Managing Partner / Broker</p>
                <Link href="/bio-rakesh" className="partner-bio-btn">Read Bio &rarr;</Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <style dangerouslySetInnerHTML={{ __html: `
        .hero-v6-wrapper {
          --hero-stage-max-w: min(1480px, max(680px, calc((100vh - 210px) * 16 / 9)));
          width: 100%;
          background-color: #041E3A;
          overflow: hidden;
        }

        @supports (height: 100dvh) {
          .hero-v6-wrapper {
            --hero-stage-max-w: min(1480px, max(680px, calc((100dvh - 210px) * 16 / 9)));
          }
        }

        .hero-v6-stage {
          position: relative;
          width: 100%;
          max-width: var(--hero-stage-max-w);
          margin: 0 auto;
          aspect-ratio: 16 / 9;
          container-type: inline-size;
          overflow: hidden;
          background-color: #041E3A;
        }

        .hero-v6-bg-img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center top;
          display: block;
          z-index: 1;
        }

        .hero-v6-header {
          position: absolute;
          top: 6.5%;
          left: 3.6%;
          width: 76%;
          z-index: 3;
          text-align: left;
        }

        .hero-v6-title-h1 {
          margin: 0;
          padding: 0;
          line-height: 1;
        }

        .hero-v6-headline-img {
          width: 86.5%;
          max-width: 1050px;
          height: auto;
          display: block;
          filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.8)) drop-shadow(0 2px 4px rgba(0, 0, 0, 0.9));
        }

        .hero-v6-subtitle {
          margin: 0.4cqw 0 0 0.25cqw;
          font-family: 'Montserrat', sans-serif;
          font-weight: 700;
          font-size: clamp(0.92rem, 2.15cqw, 2.05rem);
          color: #FFFFFF;
          letter-spacing: -0.3px;
          text-shadow: 0 3px 10px rgba(0, 0, 0, 0.9), 0 1px 4px rgba(0, 0, 0, 0.95);
        }

        .hero-v6-subtitle-accent {
          color: #F2C230;
        }

        .hero-v6-wave-callout {
          position: absolute;
          top: 56.5%;
          left: 75.5%;
          width: 22.5%;
          padding: 0.5cqw 0.8cqw;
          background: radial-gradient(ellipse at center, rgba(4, 24, 50, 0.48) 0%, rgba(4, 24, 50, 0.16) 58%, transparent 78%);
          z-index: 3;
          pointer-events: none;
        }

        .hero-v6-wave-quote-duo {
          position: relative;
          width: 100%;
        }

        .hero-v6-wave-quote-text {
          width: 100%;
          height: auto;
          display: block;
          -webkit-clip-path: polygon(0% 0%, 100% 0%, 100% 73%, 45% 73%, 0% 79%);
          clip-path: polygon(0% 0%, 100% 0%, 100% 73%, 45% 73%, 0% 79%);
          filter: brightness(0) invert(1) drop-shadow(0 2px 5px rgba(4, 20, 45, 0.95)) drop-shadow(0 0 10px rgba(4, 20, 45, 0.78));
        }

        .hero-v6-wave-quote-swoosh {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          display: block;
          -webkit-clip-path: polygon(0% 79%, 45% 73%, 100% 73%, 100% 100%, 0% 100%);
          clip-path: polygon(0% 79%, 45% 73%, 100% 73%, 100% 100%, 0% 100%);
          filter: brightness(0) saturate(100%) invert(82%) sepia(63%) saturate(1200%) hue-rotate(355deg) brightness(102%) contrast(94%) drop-shadow(0 2px 5px rgba(4, 20, 45, 0.95));
        }

        .hero-v6-wave-divider {
          position: absolute;
          bottom: -2px;
          left: 0;
          width: 100%;
          line-height: 0;
          z-index: 2;
          pointer-events: none;
        }

        .hero-v6-wave-svg {
          display: block;
          width: 100%;
          height: clamp(34px, 6.2cqw, 98px);
        }

        .hero-v6-specializations-band {
          background-color: #041E3A;
          padding: 0.2rem 2% 1.25rem 2%;
          position: relative;
          z-index: 3;
        }

        .hero-v6-spec-inner {
          max-width: min(94vw, max(900px, calc(var(--hero-stage-max-w) * 0.96)));
          margin: 0 auto;
        }

        .hero-v6-spec-heading {
          margin: 0 0 0.65rem 0;
          font-family: 'Montserrat', sans-serif;
          font-weight: 500;
          font-size: clamp(1.05rem, 1.45vw, 1.55rem);
          line-height: 1.25;
          color: #F4F7FB;
        }

        .hero-v6-spec-heading strong {
          font-weight: 800;
          color: #FFFFFF;
        }

        .hero-v6-spec-pills {
          display: grid;
          grid-template-columns: 1fr 0.86fr 1.12fr 0.84fr 1.08fr;
          gap: 0.75rem;
          width: 100%;
        }

        .hero-v6-spec-pill {
          display: flex;
          align-items: center;
          justify-content: space-between;
          background-color: #F2C230;
          color: #0A2342;
          padding: 0.5rem 0.75rem;
          border-radius: 12px;
          text-decoration: none;
          font-family: 'Montserrat', sans-serif;
          font-weight: 700;
          font-size: clamp(0.8rem, 0.95vw, 1.02rem);
          box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
          transition: transform 0.2s ease, background-color 0.2s ease;
          gap: 0.4rem;
          min-height: 54px;
        }

        .hero-v6-spec-pill:hover {
          background-color: #D6A414;
          transform: translateY(-2px);
        }

        .hero-v6-spec-pill-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .hero-v6-spec-pill-icon svg {
          width: clamp(22px, 1.7vw, 28px);
          height: auto;
        }

        .hero-v6-spec-pill-label {
          flex: 1;
          text-align: center;
          white-space: nowrap;
          letter-spacing: -0.2px;
        }

        .hero-v6-spec-pill-twoline .hero-v6-spec-pill-label {
          text-align: left;
          line-height: 1.18;
          font-size: clamp(0.74rem, 0.85vw, 0.92rem);
          padding-left: 0.15rem;
        }

        .hero-v6-spec-pill-chevron {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .hero-v6-spec-pill-chevron svg {
          width: clamp(14px, 1.1vw, 18px);
          height: auto;
        }

        @media (max-width: 940px) {
          .hero-v6-spec-pills {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }

        @media (max-width: 768px) {
          .hero-v6-stage {
            max-width: 100%;
            container-type: normal;
            aspect-ratio: auto;
            min-height: 440px;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            padding: 1.75rem 5% 4.5rem 5%;
          }

          .hero-v6-headline-img {
            width: 100%;
          }

          .hero-v6-bg-img {
            object-position: 63% center;
          }

          .hero-v6-header {
            position: relative;
            top: auto;
            left: auto;
            width: 100%;
            text-align: center;
          }

          .hero-v6-subtitle {
            margin: 0.5rem 0 0 0;
            font-size: clamp(1.05rem, 4.2vw, 1.4rem);
          }

          .hero-v6-wave-svg {
            height: clamp(45px, 6.8vw, 98px);
          }

          .hero-v6-wave-callout {
            position: relative;
            top: auto;
            left: auto;
            width: 212px;
            padding: 6px 10px;
            margin: 12rem auto 0 auto;
          }

          .hero-v6-specializations-band {
            padding: 0.25rem 5% 2rem 5%;
          }

          .hero-v6-spec-inner {
            max-width: 100%;
          }

          .hero-v6-spec-heading {
            text-align: center;
            font-size: 1.25rem;
          }

          .hero-v6-spec-pills {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 520px) {
          .hero-v6-spec-pills {
            grid-template-columns: 1fr;
          }
        }
      `}} />
    </React.Fragment>
  );
};

export default HeroV6;
