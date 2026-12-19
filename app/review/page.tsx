import type { Metadata } from "next";
import { Suspense } from "react";
import { InterviewFlow } from "../../src/components/client-interview/InterviewFlow";
import styles from "../../src/components/client-interview/clientInterview.module.css";

export const metadata: Metadata = {
  title: "Share Your Experience | Insider Mortgage",
  description:
    "Quick 2–3 minute post-closing reflection with Insider Mortgage (C2 Financial Corporation dba Insider Mortgage).",
  robots: {
    index: false,
    follow: false,
  },
};

function ReviewLoadingFallback() {
  return (
    <div className={`${styles.pageShell} ${styles.loadingCenter}`}>
      <div className={styles.brandMark}>IM</div>
      <p style={{ margin: 0 }}>Loading your check-in…</p>
    </div>
  );
}

export default function ReviewPage() {
  return (
    <Suspense fallback={<ReviewLoadingFallback />}>
      <InterviewFlow />
    </Suspense>
  );
}
