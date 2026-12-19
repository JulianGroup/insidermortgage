export const LOAN_OFFICERS = [
  "Rakesh Jain",
  "David Sider",
  "Team Insider",
] as const;

export type LoanOfficerOption = (typeof LOAN_OFFICERS)[number];

export const LOAN_TYPES = [
  "Purchase",
  "Refinance",
  "HELOC / 2nd",
  "Investment Property",
] as const;

export type LoanTypeOption = (typeof LOAN_TYPES)[number] | "";

export type Sentiment = "positive" | "neutral" | "mixed" | "negative";

export type InterviewStatus = "in_progress" | "completed";

export interface TranscriptMessage {
  role: "user" | "assistant";
  text: string;
  timestamp: string;
}

export interface InterviewContext {
  clientName: string;
  loanOfficer: LoanOfficerOption;
  loanType: LoanTypeOption;
}

export interface InterviewCompletionPayload {
  summary: string;
  sentiment: Sentiment;
  highlights: string[];
  improvementAreas: string[];
  testimonialDraft: string;
}

export interface InterviewApiResponse {
  reply: string;
  topicProgress: number;
  isComplete: boolean;
  summary?: string;
  sentiment?: Sentiment;
  highlights?: string[];
  improvementAreas?: string[];
  testimonialDraft?: string;
  persisted?: boolean;
}

export interface ClientInterviewRecord {
  id: string;
  createdAt: string;
  updatedAt?: string;
  clientName: string;
  loanOfficer: string;
  loanType: string;
  transcript: TranscriptMessage[];
  summary: string;
  sentiment: Sentiment | "";
  highlights: string[];
  improvementAreas: string[];
  testimonialDraft: string;
  finalTestimonial: string;
  consentToPublish: boolean;
  status: InterviewStatus;
}
