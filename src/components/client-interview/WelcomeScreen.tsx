"use client";

import { useState } from "react";
import { BrandMark, ComplianceFooter } from "./BrandHeader";
import {
  IconArrowRight,
  IconMessageSquareText,
  IconPencil,
} from "./Icons";
import {
  LOAN_OFFICERS,
  LOAN_TYPES,
  type InterviewContext,
  type LoanOfficerOption,
  type LoanTypeOption,
} from "../../lib/clientInterviewTypes";
import styles from "./clientInterview.module.css";

interface WelcomeScreenProps {
  initialContext: InterviewContext;
  hasPrefilledParams: boolean;
  onStart: (context: InterviewContext) => void;
}

function BotIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 8V4H8" />
      <rect width="16" height="12" x="4" y="8" rx="2" />
      <path d="M2 14h2" />
      <path d="M20 14h2" />
      <path d="M15 13v2" />
      <path d="M9 13v2" />
    </svg>
  );
}

export function WelcomeScreen({
  initialContext,
  hasPrefilledParams,
  onStart,
}: WelcomeScreenProps) {
  const [clientName, setClientName] = useState(initialContext.clientName);
  const [loanOfficer, setLoanOfficer] = useState<LoanOfficerOption>(
    initialContext.loanOfficer
  );
  const [loanType, setLoanType] = useState<LoanTypeOption>(
    initialContext.loanType
  );
  const [showDetailsForm, setShowDetailsForm] = useState(!hasPrefilledParams);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onStart({
      clientName: clientName.trim(),
      loanOfficer,
      loanType,
    });
  };

  const trimmedName = clientName.trim();

  return (
    <div className={`${styles.pageShell} ${styles.welcomeDarkShell}`}>
      <header className={styles.welcomeDarkHeader}>
        <BrandMark variant="dark" />
        <span className={styles.welcomeTimePill}>
          <span className={styles.welcomeGoldDot} aria-hidden="true" />
          2–3 min bot chat
        </span>
      </header>

      <main className={styles.welcomeDarkMain}>
        <div className={styles.welcomeLeftCol}>
          <span className={styles.welcomeBotChip}>
            <BotIcon size={15} />
            AI Feedback Assistant
          </span>

          <h1 className={styles.welcomeHeroTitle}>
            {trimmedName
              ? `Congratulations on Your Closing, ${trimmedName}`
              : "Congratulations on Your Closing"}
            <span className={styles.welcomeHeroAccent}>!</span>
          </h1>

          <p className={styles.welcomeHeroSub}>
            We&apos;d love to hear how your loan experience went. You&apos;ll
            chat briefly with our Insider Mortgage bot.
          </p>

          <div className={styles.welcomeBullets}>
            <div className={styles.welcomeBullet}>
              <span className={styles.welcomeBulletIcon}>
                <IconMessageSquareText size={15} />
              </span>
              <span>
                <strong>4–5 easy questions</strong> guided by our feedback bot
              </span>
            </div>
          </div>

          <div className={styles.welcomeBotPreview}>
            <div className={styles.welcomeBotAvatar}>
              <BotIcon size={16} />
            </div>
            <div>
              <div className={styles.welcomeBotMeta}>
                <span className={styles.welcomeOnlineDot} aria-hidden="true" />
                Insider Mortgage Bot
              </div>
              <p className={styles.welcomeBotQuote}>
                &ldquo;Hi{trimmedName ? `, ${trimmedName}` : ""}! I&apos;ll ask
                you a few quick questions about what went smoothly and how we
                can keep getting better. Ready whenever you are!&rdquo;
              </p>
            </div>
          </div>
        </div>

        <section className={styles.welcomeFormCard}>
          <h2 className={styles.welcomeCardTitle}>
            Quick Details Before We Chat
          </h2>
          <p className={styles.welcomeCardSub}>
            Takes 10 seconds so our bot can personalize your check-in.
          </p>

          <form onSubmit={handleSubmit} className={styles.formStack}>
            {!showDetailsForm ? (
              <div className={styles.prefillSummary}>
                <div>
                  <span className={styles.prefillName}>
                    {trimmedName || "Guest"}
                  </span>
                  <span className={styles.prefillDot}>&middot;</span>
                  <span>{loanOfficer}</span>
                  {loanType && (
                    <>
                      <span className={styles.prefillDot}>&middot;</span>
                      <span>{loanType}</span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowDetailsForm(true)}
                  className={styles.editDetailsBtn}
                >
                  <IconPencil />
                  Edit
                </button>
              </div>
            ) : (
              <div className={styles.formStack}>
                <div className={styles.fieldGroup}>
                  <label htmlFor="client-name" className={styles.label}>
                    First Name{" "}
                    <span className={styles.optionalTag}>(optional)</span>
                  </label>
                  <input
                    id="client-name"
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="e.g., Alex"
                    maxLength={100}
                    autoComplete="given-name"
                    className={styles.input}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label htmlFor="loan-officer" className={styles.label}>
                    Who did you work with?
                  </label>
                  <select
                    id="loan-officer"
                    value={loanOfficer}
                    onChange={(e) =>
                      setLoanOfficer(e.target.value as LoanOfficerOption)
                    }
                    className={styles.select}
                  >
                    {LOAN_OFFICERS.map((officer) => (
                      <option key={officer} value={officer}>
                        {officer}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={styles.fieldGroup}>
                  <span className={styles.label}>
                    Loan Type{" "}
                    <span className={styles.optionalTag}>(optional)</span>
                  </span>
                  <div className={styles.loanTypeGrid}>
                    {LOAN_TYPES.map((type) => {
                      const active = loanType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setLoanType(active ? "" : type)}
                          className={
                            active
                              ? `${styles.loanTypeBtn} ${styles.welcomeLoanTypeActive}`
                              : styles.loanTypeBtn
                          }
                        >
                          {type}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <button type="submit" className={styles.welcomeGoldBtn}>
              <BotIcon size={17} />
              <span>Start Chat with Our Bot</span>
              <IconArrowRight />
            </button>
          </form>
        </section>
      </main>

      <ComplianceFooter variant="dark" />
    </div>
  );
}
