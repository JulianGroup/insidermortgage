import { PUBLIC_CONFIG } from "../../lib/clientInterviewConfig";
import styles from "./clientInterview.module.css";

export function BrandMark({
  compact = false,
  variant = "light",
}: {
  compact?: boolean;
  variant?: "light" | "dark";
}) {
  const src =
    variant === "dark"
      ? "/images/insider-mortgage-logo-white.png"
      : "/C2-IMCv2.webp";

  return (
    <div className={styles.brandWrap}>
      <img
        src={src}
        alt={PUBLIC_CONFIG.companyName}
        className={
          compact
            ? `${styles.brandLogoImg} ${styles.brandLogoImgCompact}`
            : styles.brandLogoImg
        }
        decoding="async"
      />
    </div>
  );
}

export function ComplianceFooter({
  variant = "light",
}: {
  variant?: "light" | "dark";
}) {
  const isDark = variant === "dark";

  return (
    <footer
      className={
        isDark
          ? `${styles.complianceFooter} ${styles.complianceFooterDark}`
          : styles.complianceFooter
      }
    >
      <div className={styles.poweredLockup}>
        <span
          className={
            isDark
              ? `${styles.poweredBrand} ${styles.poweredBrandDark}`
              : styles.poweredBrand
          }
        >
          Insider Mortgage
        </span>
        <div
          className={
            isDark
              ? `${styles.poweredBy} ${styles.poweredByDark}`
              : styles.poweredBy
          }
        >
          <span>powered</span>
          <span>by</span>
        </div>
        <img
          src={isDark ? "/logo-white.svg" : "/logo.svg"}
          alt="C2 Financial Logo"
          className={styles.poweredC2Logo}
          loading="lazy"
          decoding="async"
        />
      </div>
      <p
        className={
          isDark
            ? `${styles.complianceMeta} ${styles.complianceMetaDark}`
            : styles.complianceMeta
        }
      >
        CA DRE #{PUBLIC_CONFIG.c2CaDreLicense} &middot; NMLS #135622 &middot;
        Licensed in AZ, CA, FL, UT &amp; WA &middot; Equal Housing Lender.{" "}
        <br />
        Your responses stay private unless you choose to share a quote.
      </p>
    </footer>
  );
}
