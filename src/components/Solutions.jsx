"use client";
import React from 'react';
import Link from 'next/link';
import { WHO_WE_SERVE_CATEGORIES } from '../data/taxonomy';
import './Solutions.css';

const Solutions = () => {
  const categories = WHO_WE_SERVE_CATEGORIES.filter(
    (cat) => cat.status === 'active' && cat.showOnHomepageWhoWeServe
  );

  return (
    <section
      className="section solutions-section"
      id="solutions"
      aria-labelledby="wws-title"
    >
      <div className="solutions-container">
        <div className="solutions-header">
          <h2 id="wws-title">WHO WE SERVE</h2>
          <p className="solutions-subtitle">
            Different financial circumstances. Different challenges. Thoughtful mortgage solutions.
          </p>
        </div>

        <div className="solutions-grid">
          {categories.map((cat) => (
            <article
              className="solution-card"
              key={cat.id}
              id={cat.anchorId || undefined}
            >
              <img
                src={cat.iconImage}
                alt=""
                width={320}
                height={200}
                loading="lazy"
                decoding="async"
                className="solution-icon-img"
              />
              <h3>{cat.label}</h3>
              <p className="solution-desc">{cat.description}</p>

              <ul className="solution-features">
                {cat.highlights.map((highlight, idx) => (
                  <li key={idx}>{highlight}</li>
                ))}
              </ul>

              <Link
                href={cat.route}
                className="solution-cta"
                aria-label={`Dive In: ${cat.label}`}
              >
                Dive In &rarr;
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Solutions;
