"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
  type Firestore,
} from "firebase/firestore";
import {
  IconCheck,
  IconChevronDown,
  IconChevronUp,
  IconCopy,
  IconDownload,
  IconLink,
  IconLoader,
  IconMessageSquare,
  IconRefresh,
  IconSearch,
  IconShieldAlert,
} from "./Icons";
import { INTERVIEWS_COLLECTION, PUBLIC_CONFIG } from "../../lib/clientInterviewConfig";
import { db as defaultFirestore } from "../../lib/firebase";
import {
  LOAN_OFFICERS,
  LOAN_TYPES,
  type ClientInterviewRecord,
  type LoanOfficerOption,
  type LoanTypeOption,
  type Sentiment,
} from "../../lib/clientInterviewTypes";
import styles from "./clientInterviewsAdmin.module.css";

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function serializeTimestamp(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === "object" &&
    "toDate" in value &&
    typeof (value as { toDate: () => Date }).toDate === "function"
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === "string") {
    return value;
  }
  return new Date(0).toISOString();
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime()) || date.getTime() === 0) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function sentimentBadgeClass(sentiment: Sentiment | ""): string {
  switch (sentiment) {
    case "positive":
      return `${styles.badge} ${styles.badgePositive}`;
    case "mixed":
      return `${styles.badge} ${styles.badgeMixed}`;
    case "negative":
      return `${styles.badge} ${styles.badgeNegative}`;
    default:
      return styles.badge;
  }
}

export interface ClientInterviewsPanelProps {
  /**
   * Optional Firestore instance from mortgage-website (e.g. `db` from src/lib/firebase.js)
   * when mounting inside /admin/client-interviews/ wrapped in AdminGuard.
   */
  firestore?: Firestore;
  /**
   * Optional base URL for the personalized client link generator
   * (defaults to "https://insidermortgage.com/review/").
   */
  reviewBaseUrl?: string;
  /**
   * Optional callback when Firestore rejects read access (permission-denied).
   */
  onAccessDenied?: (message: string) => void;
}

export function ClientInterviewsPanel({
  firestore,
  reviewBaseUrl,
  onAccessDenied,
}: ClientInterviewsPanelProps) {
  const [interviews, setInterviews] = useState<ClientInterviewRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [officerFilter, setOfficerFilter] = useState<string>("all");
  const [sentimentFilter, setSentimentFilter] = useState<string>("all");
  const [consentOnly, setConsentOnly] = useState(false);
  const [includeInProgress, setIncludeInProgress] = useState(false);

  // Expanded rows & copy states
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Personalized Client Link Builder
  const [showLinkBuilder, setShowLinkBuilder] = useState(false);
  const [linkName, setLinkName] = useState("");
  const [linkLo, setLinkLo] = useState<LoanOfficerOption>("Rakesh Jain");
  const [linkType, setLinkType] = useState<LoanTypeOption>("Purchase");

  const fetchInterviews = useCallback(async () => {
    setDataLoading(true);
    setDataError(null);
    setPermissionDenied(false);

    try {
      const db = firestore ?? defaultFirestore;
      const q = query(
        collection(db, INTERVIEWS_COLLECTION),
        orderBy("createdAt", "desc"),
        limit(200)
      );
      const snapshot = await getDocs(q);

      const records: ClientInterviewRecord[] = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          createdAt: serializeTimestamp(data.createdAt),
          updatedAt: data.updatedAt
            ? serializeTimestamp(data.updatedAt)
            : undefined,
          clientName: typeof data.clientName === "string" ? data.clientName : "",
          loanOfficer:
            typeof data.loanOfficer === "string"
              ? data.loanOfficer
              : "Team Insider",
          loanType: typeof data.loanType === "string" ? data.loanType : "",
          transcript: Array.isArray(data.transcript) ? data.transcript : [],
          summary: typeof data.summary === "string" ? data.summary : "",
          sentiment: (data.sentiment || "") as Sentiment | "",
          highlights: Array.isArray(data.highlights) ? data.highlights : [],
          improvementAreas: Array.isArray(data.improvementAreas)
            ? data.improvementAreas
            : [],
          testimonialDraft:
            typeof data.testimonialDraft === "string"
              ? data.testimonialDraft
              : "",
          finalTestimonial:
            typeof data.finalTestimonial === "string"
              ? data.finalTestimonial
              : "",
          consentToPublish: Boolean(data.consentToPublish),
          status: data.status === "completed" ? "completed" : "in_progress",
        };
      });

      setInterviews(records);
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: string }).code)
          : "";

      if (code === "permission-denied") {
        const msg =
          "Firestore denied read access. Confirm your account has 'client-interviews' permission (or owner access) in firestore.rules.";
        setPermissionDenied(true);
        setDataError(msg);
        onAccessDenied?.(msg);
      } else {
        setDataError(
          err instanceof Error ? err.message : "Unable to load interviews."
        );
      }
    } finally {
      setDataLoading(false);
    }
  }, [firestore, onAccessDenied]);

  useEffect(() => {
    void fetchInterviews();
  }, [fetchInterviews]);

  const copyText = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2200);
  };

  const filteredInterviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return interviews.filter((item) => {
      if (!includeInProgress && item.status !== "completed") return false;
      if (officerFilter !== "all" && item.loanOfficer !== officerFilter) {
        return false;
      }
      if (sentimentFilter !== "all" && item.sentiment !== sentimentFilter) {
        return false;
      }
      if (consentOnly && !item.consentToPublish) return false;
      if (q) {
        const haystack = [
          item.clientName,
          item.loanOfficer,
          item.loanType,
          item.summary,
          item.testimonialDraft,
          item.finalTestimonial,
          ...item.highlights,
          ...item.improvementAreas,
          ...item.transcript.map((t) => t.text),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    interviews,
    includeInProgress,
    officerFilter,
    sentimentFilter,
    consentOnly,
    searchQuery,
  ]);

  const stats = useMemo(() => {
    const completed = interviews.filter((i) => i.status === "completed");
    const positiveCount = completed.filter(
      (i) => i.sentiment === "positive"
    ).length;
    const consentCount = completed.filter((i) => i.consentToPublish).length;
    const positivePct =
      completed.length > 0
        ? Math.round((positiveCount / completed.length) * 100)
        : 0;
    return {
      completedCount: completed.length,
      inProgressCount: interviews.length - completed.length,
      positivePct,
      consentCount,
    };
  }, [interviews]);

  const generatedClientLink = useMemo(() => {
    const base =
      reviewBaseUrl ||
      (typeof window !== "undefined" &&
      window.location.hostname === "localhost"
        ? `${window.location.origin}${PUBLIC_CONFIG.reviewPagePath}`
        : `${PUBLIC_CONFIG.websiteUrl.replace(/\/$/, "")}${PUBLIC_CONFIG.reviewPagePath}`);

    const params = new URLSearchParams();
    if (linkName.trim()) params.set("name", linkName.trim());
    if (linkLo) {
      const shortLo =
        linkLo === "Rakesh Jain"
          ? "Rakesh"
          : linkLo === "David Sider"
            ? "David"
            : "Team Insider";
      params.set("lo", shortLo);
    }
    if (linkType) params.set("type", linkType);
    const queryStr = params.toString();
    return queryStr ? `${base}?${queryStr}` : base;
  }, [reviewBaseUrl, linkName, linkLo, linkType]);

  const handleExportCsv = () => {
    const headers = [
      "Date",
      "Client Name",
      "Loan Officer",
      "Loan Type",
      "Status",
      "Sentiment",
      "Publish Consent",
      "Summary",
      "Highlights",
      "Improvement Areas",
      "Testimonial Draft",
      "Final Testimonial",
      "Transcript",
    ];

    const rows = filteredInterviews.map((item) => [
      item.createdAt,
      item.clientName || "Anonymous",
      item.loanOfficer,
      item.loanType,
      item.status,
      item.sentiment,
      item.consentToPublish ? "Yes" : "No",
      item.summary,
      item.highlights.join(" | "),
      item.improvementAreas.join(" | "),
      item.testimonialDraft,
      item.finalTestimonial,
      item.transcript
        .map(
          (m) =>
            `${m.role === "assistant" ? "Concierge" : "Client"}: ${m.text}`
        )
        .join("\n"),
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(","))
      .join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `insider-mortgage-interviews-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={`${styles.admRoot} ${styles.panelStack}`}>
      {/* Toolbar */}
      <div className={styles.toolbar}>
        <div>
          <h2 className={styles.panelTitle}>Client Experience Interviews</h2>
          <p className={styles.panelSub}>
            Completed post-closing reflections sorted newest first.
          </p>
        </div>

        <div className={styles.btnGroup}>
          <button
            type="button"
            onClick={() => setShowLinkBuilder((prev) => !prev)}
            className={
              showLinkBuilder ? `${styles.btn} ${styles.btnPrimary}` : styles.btn
            }
          >
            <IconLink />
            Client Link
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredInterviews.length === 0}
            className={styles.btn}
          >
            <IconDownload />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => void fetchInterviews()}
            disabled={dataLoading}
            className={styles.btn}
          >
            <IconRefresh className={dataLoading ? styles.spin : undefined} />
            Refresh
          </button>
        </div>
      </div>

      {/* Personalized Client Link Generator */}
      {showLinkBuilder && (
        <section className={styles.card}>
          <h3 className={styles.panelTitle} style={{ fontSize: "0.95rem" }}>
            Personalized Post-Closing Link Generator
          </h3>
          <p className={styles.panelSub}>
            Send this link after closing to prefill the welcome screen and skip
            manual entry.
          </p>

          <div className={styles.linkGrid}>
            <input
              type="text"
              value={linkName}
              onChange={(e) => setLinkName(e.target.value)}
              placeholder="Client first name (e.g., Alex)"
              className={styles.input}
            />
            <select
              value={linkLo}
              onChange={(e) => setLinkLo(e.target.value as LoanOfficerOption)}
              className={styles.select}
            >
              {LOAN_OFFICERS.map((lo) => (
                <option key={lo} value={lo}>
                  {lo}
                </option>
              ))}
            </select>
            <select
              value={linkType}
              onChange={(e) => setLinkType(e.target.value as LoanTypeOption)}
              className={styles.select}
            >
              <option value="">Any Loan Type</option>
              {LOAN_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.linkPreviewRow}>
            <code className={styles.codeBox}>{generatedClientLink}</code>
            <button
              type="button"
              onClick={() => void copyText("client-link", generatedClientLink)}
              className={`${styles.btn} ${styles.btnPrimary}`}
            >
              {copiedKey === "client-link" ? (
                <>
                  <IconCheck />
                  Copied Link
                </>
              ) : (
                <>
                  <IconCopy />
                  Copy Link
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {/* Metrics Row */}
      <section className={styles.metricsGrid}>
        <div className={styles.metricCard}>
          <p className={styles.metricLabel}>Completed Interviews</p>
          <p className={styles.metricValue}>{stats.completedCount}</p>
        </div>
        <div className={styles.metricCard}>
          <p className={styles.metricLabel}>Positive Sentiment</p>
          <p className={`${styles.metricValue} ${styles.metricPositive}`}>
            {stats.positivePct}%
          </p>
        </div>
        <div className={styles.metricCard}>
          <p className={styles.metricLabel}>Publish Consent</p>
          <p className={`${styles.metricValue} ${styles.metricGold}`}>
            {stats.consentCount}
          </p>
        </div>
        <div className={styles.metricCard}>
          <p className={styles.metricLabel}>In Progress</p>
          <p className={styles.metricValue}>{stats.inProgressCount}</p>
        </div>
      </section>

      {/* Filter Bar */}
      <section className={styles.filterBar}>
        <div className={styles.searchWrap}>
          <IconSearch className={styles.searchIcon} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search client name, summary, quote, or transcript..."
            className={`${styles.input} ${styles.searchInput}`}
          />
        </div>

        <div className={styles.filterControls}>
          <select
            value={officerFilter}
            onChange={(e) => setOfficerFilter(e.target.value)}
            aria-label="Filter by Loan Officer"
            className={styles.select}
          >
            <option value="all">All Loan Officers</option>
            {LOAN_OFFICERS.map((lo) => (
              <option key={lo} value={lo}>
                {lo}
              </option>
            ))}
          </select>

          <select
            value={sentimentFilter}
            onChange={(e) => setSentimentFilter(e.target.value)}
            aria-label="Filter by Sentiment"
            className={styles.select}
          >
            <option value="all">All Sentiments</option>
            <option value="positive">Positive</option>
            <option value="mixed">Mixed</option>
            <option value="neutral">Neutral</option>
            <option value="negative">Negative</option>
          </select>

          <label className={styles.checkboxChip}>
            <input
              type="checkbox"
              checked={consentOnly}
              onChange={(e) => setConsentOnly(e.target.checked)}
            />
            Consent Only
          </label>

          <label className={styles.checkboxChip}>
            <input
              type="checkbox"
              checked={includeInProgress}
              onChange={(e) => setIncludeInProgress(e.target.checked)}
            />
            Show In-Progress
          </label>
        </div>
      </section>

      {/* Data / Permission Error */}
      {dataError && (
        <div className={styles.alertBox}>
          <IconShieldAlert />
          <span>{dataError}</span>
        </div>
      )}

      {/* Interviews List */}
      {!permissionDenied && (
        <section className={styles.listCard}>
          {dataLoading && interviews.length === 0 ? (
            <div className={styles.emptyState}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.5rem",
                }}
              >
                <IconLoader className={styles.spin} />
                Loading client interviews…
              </span>
            </div>
          ) : filteredInterviews.length === 0 ? (
            <div className={styles.emptyState}>
              <IconMessageSquare />
              <p
                style={{
                  margin: "0.75rem 0 0.25rem",
                  fontWeight: 600,
                  color: "#334155",
                }}
              >
                No matching interviews yet
              </p>
              <p style={{ margin: 0, fontSize: "0.78rem" }}>
                Completed client interviews will appear here automatically
                sorted newest first.
              </p>
            </div>
          ) : (
            <ul className={styles.rowList}>
              {filteredInterviews.map((item) => {
                const isExpanded = expandedId === item.id;
                const displayQuote =
                  item.finalTestimonial || item.testimonialDraft;

                return (
                  <li key={item.id} className={styles.rowItem}>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      aria-expanded={isExpanded}
                      className={styles.rowButton}
                    >
                      <div className={styles.rowLeft}>
                        <div className={styles.rowMeta}>
                          <span className={styles.rowName}>
                            {item.clientName || "Anonymous Client"}
                          </span>
                          <span className={styles.rowDate}>
                            {formatDateTime(item.createdAt)}
                          </span>
                          {item.status === "in_progress" && (
                            <span className={styles.badge}>In Progress</span>
                          )}
                        </div>
                        <p className={styles.rowPreview}>
                          {item.summary ||
                            item.transcript[item.transcript.length - 1]?.text ||
                            "No summary yet."}
                        </p>
                      </div>

                      <div className={styles.badgeRow}>
                        <span className={`${styles.badge} ${styles.badgeNavy}`}>
                          {item.loanOfficer}
                        </span>

                        {item.loanType && (
                          <span className={styles.badge}>{item.loanType}</span>
                        )}

                        {item.sentiment && (
                          <span className={sentimentBadgeClass(item.sentiment)}>
                            {item.sentiment}
                          </span>
                        )}

                        <span
                          className={
                            item.consentToPublish
                              ? `${styles.badge} ${styles.badgeGold}`
                              : styles.badge
                          }
                        >
                          {item.consentToPublish
                            ? "Publish OK"
                            : "Private Only"}
                        </span>

                        {isExpanded ? <IconChevronUp /> : <IconChevronDown />}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className={styles.expandedPanel}>
                        <div className={styles.expandedGrid}>
                          <div className={styles.expandedCol}>
                            {/* AI Internal Summary */}
                            <div className={styles.detailBox}>
                              <div className={styles.detailBoxHeader}>
                                <h3 className={styles.detailLabel}>
                                  AI Internal Summary
                                </h3>
                                {item.summary && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void copyText(
                                        `summary-${item.id}`,
                                        item.summary
                                      )
                                    }
                                    className={styles.btn}
                                  >
                                    {copiedKey === `summary-${item.id}` ? (
                                      <>
                                        <IconCheck />
                                        Copied Summary
                                      </>
                                    ) : (
                                      <>
                                        <IconCopy />
                                        Copy Summary
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                              <p
                                style={{
                                  margin: "0.55rem 0 0",
                                  fontSize: "0.86rem",
                                  lineHeight: 1.6,
                                  color: "#334155",
                                }}
                              >
                                {item.summary || "No summary generated yet."}
                              </p>
                            </div>

                            {/* Highlights & Improvements */}
                            <div className={styles.twoColSmall}>
                              <div className={styles.detailBox}>
                                <h3
                                  className={`${styles.detailLabel} ${styles.detailLabelGreen}`}
                                >
                                  Highlights
                                </h3>
                                {item.highlights.length > 0 ? (
                                  <ul className={styles.bulletList}>
                                    {item.highlights.map((h, i) => (
                                      <li key={i} className={styles.bulletItem}>
                                        <span className={styles.dotGreen} />
                                        <span>{h}</span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p
                                    style={{
                                      margin: "0.5rem 0 0",
                                      fontSize: "0.78rem",
                                      color: "#94a3b8",
                                    }}
                                  >
                                    None recorded.
                                  </p>
                                )}
                              </div>

                              <div className={styles.detailBox}>
                                <h3
                                  className={`${styles.detailLabel} ${styles.detailLabelAmber}`}
                                >
                                  Improvement Areas
                                </h3>
                                {item.improvementAreas.length > 0 ? (
                                  <ul className={styles.bulletList}>
                                    {item.improvementAreas.map((a, i) => (
                                      <li key={i} className={styles.bulletItem}>
                                        <span className={styles.dotAmber} />
                                        <span>{a}</span>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p
                                    style={{
                                      margin: "0.5rem 0 0",
                                      fontSize: "0.78rem",
                                      color: "#94a3b8",
                                    }}
                                  >
                                    No friction points mentioned.
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Testimonial Draft / Final Quote */}
                            <div className={styles.detailBox}>
                              <div className={styles.detailBoxHeader}>
                                <h3 className={styles.detailLabel}>
                                  {item.finalTestimonial
                                    ? "Client-Approved Testimonial"
                                    : "AI Testimonial Draft"}
                                </h3>
                                {displayQuote && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void copyText(
                                        `quote-${item.id}`,
                                        displayQuote
                                      )
                                    }
                                    className={styles.btn}
                                  >
                                    {copiedKey === `quote-${item.id}` ? (
                                      <>
                                        <IconCheck />
                                        Copied
                                      </>
                                    ) : (
                                      <>
                                        <IconCopy />
                                        Copy Quote
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                              {displayQuote ? (
                                <blockquote className={styles.quoteBlock}>
                                  &ldquo;{displayQuote}&rdquo;
                                </blockquote>
                              ) : (
                                <p
                                  style={{
                                    margin: "0.5rem 0 0",
                                    fontSize: "0.78rem",
                                    color: "#94a3b8",
                                  }}
                                >
                                  No public testimonial drafted for this
                                  interview.
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Full Chat Transcript */}
                          <div className={styles.detailBox}>
                            <h3 className={styles.detailLabel}>
                              Full Chat Transcript ({item.transcript.length}{" "}
                              messages)
                            </h3>
                            <div className={styles.transcriptScroll}>
                              {item.transcript.map((msg, idx) => (
                                <div
                                  key={`${msg.timestamp}-${idx}`}
                                  className={`${styles.transcriptMsg} ${
                                    msg.role === "assistant"
                                      ? styles.transcriptMsgAssistant
                                      : styles.transcriptMsgUser
                                  }`}
                                >
                                  <div className={styles.transcriptMsgMeta}>
                                    <span>
                                      {msg.role === "assistant"
                                        ? "Insider Concierge"
                                        : item.clientName || "Client"}
                                    </span>
                                    <span>{formatDateTime(msg.timestamp)}</span>
                                  </div>
                                  <div style={{ whiteSpace: "pre-wrap" }}>
                                    {msg.text}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
