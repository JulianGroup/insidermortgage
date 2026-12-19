import { PUBLIC_CONFIG } from "../../lib/clientInterviewConfig";
import styles from "./clientInterview.module.css";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={styles.brandWrap}>
      <div
        className={
          compact
            ? `${styles.brandMark} ${styles.brandMarkCompact}`
            : styles.brandMark
        }
        aria-hidden="true"
      >
        IM
      </div>
      <div className={styles.brandText}>
        <div
          className={
            compact
              ? `${styles.brandName} ${styles.brandNameCompact}`
              : styles.brandName
          }
        >
          {PUBLIC_CONFIG.companyName}
        </div>
        {!compact && (
          <div className={styles.brandLegal}>
            C2 Financial Corporation dba Insider Mortgage
          </div>
        )}
      </div>
    </div>
  );
}

export function ComplianceFooter() {
  return (
    <footer className={styles.complianceFooter}>
      <p className={styles.complianceTitle}>{PUBLIC_CONFIG.legalName}</p>
      <p className={styles.complianceMeta}>
        CA DRE #{PUBLIC_CONFIG.c2CaDreLicense} &middot; Licensed in AZ, CA, FL,
        UT &amp; WA &middot; Your responses are kept private unless you choose
        to share a quote.
      </p>
    </footer>
  );
}
