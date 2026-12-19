import {
  LOAN_OFFICERS,
  LOAN_TYPES,
  type LoanOfficerOption,
  type LoanTypeOption,
} from "./clientInterviewTypes";

export const TOTAL_TOPICS = 5;
export const MIN_EXCHANGES_FOR_EARLY_FINISH = 2;
export const INTERVIEWS_COLLECTION = "client_interviews";

function buildDefaultFunctionUrl(functionName: string): string {
  const projectId =
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "imc-website-2026";
  const region = process.env.NEXT_PUBLIC_FIREBASE_FUNCTIONS_REGION || "us-central1";
  if (projectId) {
    return `https://${region}-${projectId}.cloudfunctions.net/${functionName}`;
  }
  return "";
}

export const PUBLIC_CONFIG = {
  companyName: "Insider Mortgage",
  legalName: "C2 Financial Corporation dba Insider Mortgage",
  interviewApiUrl:
    process.env.NEXT_PUBLIC_INTERVIEW_API_URL ||
    buildDefaultFunctionUrl("clientInterview"),
  consentApiUrl:
    process.env.NEXT_PUBLIC_CONSENT_API_URL ||
    buildDefaultFunctionUrl("clientInterviewConsent"),
  googleReviewUrl:
    process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL ||
    "https://search.google.com/local/writereview?placeid=ChIJveC1LxQH3IARnyqTS4mmz80",
  zillowReviewUrl:
    process.env.NEXT_PUBLIC_ZILLOW_REVIEW_URL ||
    "https://www.zillow.com/lender-profile/YOUR_ZILLOW_PROFILE/",
  websiteUrl:
    process.env.NEXT_PUBLIC_WEBSITE_URL || "https://insidermortgage.com",
  reviewPagePath: "/review/",
  contactEmail: "Rjain@insidermtg.com",
  contactPhone: "858-848-5653",
  c2CaDreLicense: "01821025",
} as const;

export function getAllowedAdminEmails(): string[] {
  const raw =
    process.env.NEXT_PUBLIC_ALLOWED_ADMIN_EMAILS ||
    "rjain@insidermtg.com,dsider@insidermtg.com";
  return raw
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function normalizeLoanOfficer(
  value?: string | null
): LoanOfficerOption {
  if (!value) return "Team Insider";
  const cleaned = value.trim().toLowerCase();

  for (const officer of LOAN_OFFICERS) {
    if (officer.toLowerCase() === cleaned) return officer;
  }
  if (cleaned.includes("rakesh") || cleaned.includes("jain")) {
    return "Rakesh Jain";
  }
  if (cleaned.includes("david") || cleaned.includes("sider")) {
    return "David Sider";
  }
  return "Team Insider";
}

export function normalizeLoanType(value?: string | null): LoanTypeOption {
  if (!value) return "";
  const cleaned = value.trim().toLowerCase();

  for (const type of LOAN_TYPES) {
    if (type.toLowerCase() === cleaned) return type;
  }
  if (cleaned.includes("purch")) return "Purchase";
  if (cleaned.includes("refi")) return "Refinance";
  if (
    cleaned.includes("heloc") ||
    cleaned.includes("2nd") ||
    cleaned.includes("second")
  ) {
    return "HELOC / 2nd";
  }
  if (cleaned.includes("invest")) return "Investment Property";
  return "";
}

export function buildOpeningGreeting(
  clientName: string,
  loanOfficer: LoanOfficerOption,
  loanType: LoanTypeOption
): string {
  const greeting = clientName.trim() ? `Hi ${clientName.trim()}!` : "Hi there!";
  const loanPhrase = loanType ? ` your ${loanType.toLowerCase()}` : " your loan";
  const loPhrase =
    loanOfficer === "Team Insider"
      ? "Team Insider"
      : `${loanOfficer} and Team Insider`;

  return `${greeting} Congratulations on closing${loanPhrase} with ${loPhrase}. Looking back on the whole experience, what stood out most to you?`;
}

export function isPlaceholderUrl(url: string): boolean {
  return (
    !url ||
    url.includes("YOUR_GOOGLE_PLACE_ID") ||
    url.includes("YOUR_ZILLOW_PROFILE")
  );
}
