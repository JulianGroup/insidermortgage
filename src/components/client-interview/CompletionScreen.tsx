"use client";

import { useState } from "react";
import { BrandMark, ComplianceFooter } from "./BrandHeader";
import {
  IconCheck,
  IconCheckCircle,
  IconCopy,
  IconExternalLink,
  IconLoader,
  IconMail,
  IconPhone,
  IconSparkles,
} from "./Icons";
import { isPlaceholderUrl, PUBLIC_CONFIG } from "../../lib/clientInterviewConfig";
import type {
  InterviewCompletionPayload,
  InterviewContext,
} from "../../lib/clientInterviewTypes";
import styles from "./clientInterview.module.css";

interface CompletionScreenProps {
  interviewId: string;
  context: InterviewContext;
  closingReply: string;
  completion: InterviewCompletionPayload;
}

export function CompletionScreen({
  interviewId,
  context,
  closingReply,
  completion,
}: CompletionScreenProps) {
  const hasDraft = Boolean(completion.testimonialDraft.trim());
  const [editedReview, setEditedReview] = useState(completion.testimonialDraft);
  const [consentToPublish, setConsentToPublish] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [saveError, setSaveError] = useState<string | null>(null);

  const persistPreferences = async (
    nextText: string,
    nextConsent: boolean
  ) => {
    setSaveState("saving");
    setSaveError(null);
    try {
      if (!PUBLIC_CONFIG.consentApiUrl) {
        throw new Error(
          "Consent endpoint is not configured. Set NEXT_PUBLIC_CONSENT_API_URL or NEXT_PUBLIC_FIREBASE_PROJECT_ID."
        );
      }

      const response = await fetch(PUBLIC_CONFIG.consentApiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interviewId,
          finalTestimonial: nextText.trim(),
          consentToPublish: nextConsent,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Could not save your preference.");
      }
      setSaveState("saved");
    } catch (err) {
      setSaveState("error");
      setSaveError(
        err instanceof Error ? err.message : "Could not save your preference."
      );
    }
  };

  const handleCopy = async () => {
    if (!editedReview.trim()) return;
    try {
      await navigator.clipboard.writeText(editedReview.trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = editedReview.trim();
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleConsentToggle = (checked: boolean) => {
    setConsentToPublish(checked);
    void persistPreferences(editedReview, checked);
  };

  const googleConfigured = !isPlaceholderUrl(PUBLIC_CONFIG.googleReviewUrl);
  const zillowConfigured = !isPlaceholderUrl(PUBLIC_CONFIG.zillowReviewUrl);

  return (
    <div className={styles.pageShell}>
      <div className={styles.centeredColumn}>
        <div>
          <header className={styles.topBar}>
            <BrandMark />
            <span className={`${styles.pillBadge} ${styles.pillBadgeSuccess}`}>
              <IconCheckCircle />
              Submitted
            </span>
          </header>

          <main className={styles.cardStack}>
            <section className={styles.card}>
              <p className={styles.eyebrow}>Thank You</p>
              <h1 className={styles.heading}>
                {context.clientName
                  ? `We appreciate your time, ${context.clientName}.`
                  : "We appreciate you sharing your experience."}
              </h1>
              <p className={styles.leadText}>
                {closingReply ||
                  `Your feedback has been shared directly with ${context.loanOfficer} and Team Insider.`}
              </p>
            </section>

            {hasDraft ? (
              <section className={styles.card}>
                <div className={styles.draftHeader}>
                  <div>
                    <h2 className={styles.subheading}>
                      Share Your Experience (Optional)
                    </h2>
                    <p className={styles.bodyText}>
                      To save you time, we drafted a quick review in your own
                      words from our chat. Feel free to edit it before copying.
                    </p>
                  </div>
                  <span className={styles.draftBadge}>
                    <IconSparkles />
                    Drafted for you
                  </span>
                </div>

                <div>
                  <label htmlFor="testimonial-draft" className={styles.srOnly}>
                    Editable review draft
                  </label>
                  <textarea
                    id="testimonial-draft"
                    rows={5}
                    value={editedReview}
                    onChange={(e) => {
                      setEditedReview(e.target.value);
                      if (saveState === "saved") setSaveState("idle");
                    }}
                    onBlur={() => {
                      if (
                        consentToPublish ||
                        editedReview.trim() !==
                          completion.testimonialDraft.trim()
                      ) {
                        void persistPreferences(editedReview, consentToPublish);
                      }
                    }}
                    className={`${styles.textarea} ${styles.draftTextarea}`}
                  />
                </div>

                <div className={styles.actionRow}>
                  <button
                    type="button"
                    onClick={handleCopy}
                    disabled={!editedReview.trim()}
                    className={`${styles.primaryBtn} ${styles.copyBtn}`}
                  >
                    {copied ? (
                      <>
                        <IconCheck />
                        Copied Review
                      </>
                    ) : (
                      <>
                        <IconCopy />
                        Copy Review
                      </>
                    )}
                  </button>

                  <a
                    href={PUBLIC_CONFIG.googleReviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={
                      googleConfigured
                        ? "Open Google Review page"
                        : "Configure NEXT_PUBLIC_GOOGLE_REVIEW_URL"
                    }
                    className={styles.secondaryLinkBtn}
                  >
                    Google Review
                    <IconExternalLink />
                  </a>

                  <a
                    href={PUBLIC_CONFIG.zillowReviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={
                      zillowConfigured
                        ? "Open Zillow Review page"
                        : "Configure NEXT_PUBLIC_ZILLOW_REVIEW_URL"
                    }
                    className={styles.secondaryLinkBtn}
                  >
                    Zillow Review
                    <IconExternalLink />
                  </a>
                </div>

                <div className={styles.consentDivider}>
                  <label className={styles.consentLabel}>
                    <input
                      type="checkbox"
                      checked={consentToPublish}
                      onChange={(e) => handleConsentToggle(e.target.checked)}
                      className={styles.consentCheckbox}
                    />
                    <div>
                      <span className={styles.consentTitle}>
                        Okay to feature this quote on InsiderMortgage.com?
                      </span>
                      <p className={styles.consentNote}>
                        Only with your permission. We display first name &amp;
                        last initial unless you specify otherwise.
                      </p>
                    </div>
                  </label>

                  <div className={styles.saveStatusRow}>
                    {saveState === "saving" && (
                      <span className={styles.saveStatusMuted}>
                        <IconLoader className={styles.spin} />
                        Saving preference…
                      </span>
                    )}
                    {saveState === "saved" && (
                      <span className={styles.saveStatusOk}>
                        <IconCheck />
                        Saved to your feedback record.
                      </span>
                    )}
                    {saveState === "error" && (
                      <span className={styles.saveStatusErr}>{saveError}</span>
                    )}
                    {saveState === "idle" &&
                      editedReview.trim() !==
                        completion.testimonialDraft.trim() && (
                        <button
                          type="button"
                          onClick={() =>
                            void persistPreferences(
                              editedReview,
                              consentToPublish
                            )
                          }
                          className={styles.saveLinkBtn}
                        >
                          Save edits
                        </button>
                      )}
                  </div>
                </div>
              </section>
            ) : (
              <section className={styles.card}>
                <h2 className={styles.subheading}>
                  Your Candid Feedback Matters
                </h2>
                <p className={styles.bodyText}>
                  Your notes have been recorded privately for{" "}
                  {context.loanOfficer} and our leadership team so we can
                  address any friction points and improve our process. If
                  you&apos;d like to speak directly, reach out anytime:
                </p>
                <div className={styles.contactRow}>
                  <a
                    href={`mailto:${PUBLIC_CONFIG.contactEmail}`}
                    className={styles.contactChip}
                  >
                    <IconMail />
                    {PUBLIC_CONFIG.contactEmail}
                  </a>
                  <a
                    href={`tel:${PUBLIC_CONFIG.contactPhone.replace(/[^0-9]/g, "")}`}
                    className={styles.contactChip}
                  >
                    <IconPhone />
                    {PUBLIC_CONFIG.contactPhone}
                  </a>
                </div>
              </section>
            )}
          </main>
        </div>

        <ComplianceFooter />
      </div>
    </div>
  );
}
