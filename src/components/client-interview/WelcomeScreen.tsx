"use client";

import { useState } from "react";
import { BrandMark, ComplianceFooter } from "./BrandHeader";
import {
  IconArrowRight,
  IconClock,
  IconMessageSquareText,
  IconMic,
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
    <div className={styles.pageShell}>
      <div className={styles.centeredColumn}>
        <div>
          <header className={styles.topBar}>
            <BrandMark />
            <span className={styles.pillBadge}>
              <IconClock className={styles.pillGoldIcon} />
              2–3 min
            </span>
          </header>

          <main className={styles.card}>
            <div>
              <p className={styles.eyebrow}>Post-Closing Check-In</p>
              <h1 className={styles.heading}>
                {trimmedName
                  ? `Thank you for closing with us, ${trimmedName}.`
                  : "Thank you for closing with Insider Mortgage."}
              </h1>
              <p className={styles.leadText}>
                Congratulations on your closing! We&apos;d love to hear how
                everything went—what felt smooth, and anything we can make even
                better for future clients.
              </p>
            </div>

            <div className={styles.infoStrip}>
              <div className={styles.infoStripItem}>
                <IconMessageSquareText className={styles.infoStripIcon} />
                <span>Short conversation, one question at a time</span>
              </div>
              <div className={styles.infoStripItem}>
                <IconMic size={16} className={styles.infoStripIcon} />
                <span>Type or speak your answers on mobile</span>
              </div>
            </div>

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
                      Loan Officer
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
                                ? `${styles.loanTypeBtn} ${styles.loanTypeBtnActive}`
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

              <button type="submit" className={styles.primaryBtn}>
                Start Quick Chat
                <IconArrowRight />
              </button>
            </form>
          </main>
        </div>

        <ComplianceFooter />
      </div>
    </div>
  );
}
