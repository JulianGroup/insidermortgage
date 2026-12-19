import { GoogleGenAI, Type, type Schema } from "@google/genai";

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

export interface TranscriptMessage {
  role: "user" | "assistant";
  text: string;
  timestamp: string;
}

export interface InterviewTurnResult {
  reply: string;
  topicProgress: number;
  isComplete: boolean;
  summary?: string;
  sentiment?: Sentiment;
  highlights?: string[];
  improvementAreas?: string[];
  testimonialDraft?: string;
}

const interviewResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description:
        "Your conversational reply to the client (2-3 sentences max). If isComplete is false, briefly acknowledge their last answer and ask ONE natural next question. If isComplete is true, give a warm thank-you closing message.",
    },
    topicProgress: {
      type: Type.INTEGER,
      description:
        "Estimated topic number currently being discussed or completed, from 1 to 5.",
    },
    isComplete: {
      type: Type.BOOLEAN,
      description:
        "Set to true ONLY when all 5 core topics have been reasonably covered (typically 5-6 client turns) OR when explicitly instructed to wrap up now.",
    },
    summary: {
      type: Type.STRING,
      description:
        "When isComplete is true, a crisp 2-3 sentence internal summary for the loan officers. Empty string while in progress.",
    },
    sentiment: {
      type: Type.STRING,
      enum: ["positive", "neutral", "mixed", "negative"],
      description:
        "Overall client sentiment. Set accurately when isComplete is true; use 'neutral' while in progress.",
    },
    highlights: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "When isComplete is true, concise bullet strings of key strengths mentioned by the client. Empty array while in progress.",
    },
    improvementAreas: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        "When isComplete is true, concise bullet strings of friction points, confusion, or suggestions mentioned. Empty array if none or while in progress.",
    },
    testimonialDraft: {
      type: Type.STRING,
      description:
        "When isComplete is true AND overall sentiment is positive (or clearly positive with only minor constructive notes), write a natural, authentic 2-4 sentence review in the client's first-person voice using strictly their own words, themes, and tone. Do NOT invent details, rates, or claims they didn't mention. If sentiment is negative, neutral, or predominantly mixed/critical, return an empty string.",
    },
  },
  required: [
    "reply",
    "topicProgress",
    "isComplete",
    "summary",
    "sentiment",
    "highlights",
    "improvementAreas",
    "testimonialDraft",
  ],
};

function buildSystemInstruction(params: {
  clientName: string;
  loanOfficer: LoanOfficerOption;
  loanType: LoanTypeOption;
  userTurnCount: number;
  forceFinish: boolean;
}): string {
  const { clientName, loanOfficer, loanType, userTurnCount, forceFinish } =
    params;

  const clientContext = [
    clientName ? `Client Name: ${clientName}` : "Client Name: (not provided)",
    `Loan Officer: ${loanOfficer}`,
    loanType ? `Loan Type: ${loanType}` : "Loan Type: (not specified)",
    `Client turns completed so far: ${userTurnCount}`,
  ].join("\n");

  const wrapDirective = forceFinish
    ? "\nURGENT INSTRUCTION: The client chose to finish and submit now. You MUST set isComplete to true, give a warm thank-you closing reply, and generate the complete structured summary, sentiment, highlights, improvementAreas, and testimonialDraft based strictly on what was shared so far."
    : userTurnCount >= 7
      ? "\nWRAP-UP INSTRUCTION: The conversation has reached 7+ client turns. Wrap up warmly now by setting isComplete to true and generating all final structured fields."
      : "";

  return `You are a friendly, concise post-closing concierge for Insider Mortgage (C2 Financial Corporation dba Insider Mortgage / Team Insider).

CLIENT CONTEXT
${clientContext}

YOUR GOAL
Have a warm, reassuring 2–3 minute post-closing chat that feels like a thoughtful human concierge—never a rigid survey or corporate form. Guide the client naturally through these 5 core topics:
1. Overall experience and what stood out most (speed, communication, problem-solving, smoothness, etc.).
2. Communication, transparency, and how informed they felt from start to closing.
3. Anything that felt confusing, stressful, or could have been smoother (constructive feedback).
4. How they felt about the rate and loan options presented, and their confidence in their final choice.
5. Any final shout-out for ${loanOfficer} / the team, or advice for a future borrower.

CONVERSATION RULES
- Ask strictly ONE question at a time.
- Keep EVERY reply under 2–3 short sentences.
- Always acknowledge something specific the client actually said before asking the next question.
- Adaptive pacing:
  - If an answer is very short or vague (e.g., "It was good"), ask at most ONE brief, gentle follow-up to understand what made it good—never interrogate.
  - If an answer is rich or naturally covers multiple topics (e.g., they already praised communication and rate options together), acknowledge both and skip smoothly to the next uncovered topic.
- Never sound scripted, overly enthusiastic, or salesy. Keep your tone grounded, warm, and trustworthy.
- Do not repeat questions already answered.

COMPLETION RULES
- Once all 5 topics have been naturally touched on (typically after 5–6 client turns), set isComplete = true.
- When isComplete = true:
  - reply: Warm, concise closing message thanking them for their time and congratulating them again.
  - summary: 2–3 sentence objective internal summary for ${loanOfficer} and Team Insider.
  - sentiment: "positive", "neutral", "mixed", or "negative".
  - highlights: Concrete strengths mentioned by the client.
  - improvementAreas: Concrete friction points or suggestions mentioned (empty array if they had none).
  - testimonialDraft: ONLY when sentiment is "positive" (or clearly happy overall), draft a natural 2–4 sentence first-person review strictly reflecting the client's own phrasing, specifics, and tone. Mention ${loanOfficer} or Insider Mortgage naturally only if it fits what they said. Never fabricate rates, timelines, or promises. If sentiment is "negative", "neutral", or "mixed" without a clear positive endorsement, return an empty string "".
- While isComplete = false, set summary = "", sentiment = "neutral", highlights = [], improvementAreas = [], testimonialDraft = "".${wrapDirective}`;
}

export async function runGeminiInterviewTurn(params: {
  apiKey: string;
  model?: string;
  clientName: string;
  loanOfficer: LoanOfficerOption;
  loanType: LoanTypeOption;
  transcript: TranscriptMessage[];
  forceFinish?: boolean;
}): Promise<InterviewTurnResult> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });
  const primaryModel = params.model || "gemini-3.5-flash-lite";
  const modelCandidates = Array.from(
    new Set([
      primaryModel,
      "gemini-3.5-flash-lite",
      "gemini-3-flash-preview",
      "gemini-2.5-flash",
    ])
  );
  const userTurnCount = params.transcript.filter((m) => m.role === "user").length;
  const forceFinish = Boolean(params.forceFinish);

  const systemInstruction = buildSystemInstruction({
    clientName: params.clientName,
    loanOfficer: params.loanOfficer,
    loanType: params.loanType,
    userTurnCount,
    forceFinish,
  });

  const contents: Array<{
    role: "user" | "model";
    parts: Array<{ text: string }>;
  }> = [];

  if (params.transcript.length > 0 && params.transcript[0].role === "assistant") {
    contents.push({
      role: "user",
      parts: [{ text: "Start the post-closing client experience interview." }],
    });
  }

  for (const msg of params.transcript) {
    contents.push({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: msg.text }],
    });
  }

  if (forceFinish) {
    contents.push({
      role: "user",
      parts: [
        {
          text: "[System note: The client clicked 'Finish & Submit' to wrap up early. Please thank them warmly and produce the final structured completion JSON now.]",
        },
      ],
    });
  }

  let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
  let lastModelError: unknown = null;

  for (const candidate of modelCandidates) {
    try {
      response = await ai.models.generateContent({
        model: candidate,
        contents,
        config: {
          systemInstruction,
          temperature: 0.55,
          responseMimeType: "application/json",
          responseSchema: interviewResponseSchema,
        },
      });
      break;
    } catch (err) {
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? (err as { status?: number }).status
          : undefined;
      if (status === 404) {
        lastModelError = err;
        continue;
      }
      throw err;
    }
  }

  if (!response) {
    throw lastModelError ?? new Error("No supported Gemini model was available.");
  }

  const rawText = response.text;
  if (!rawText) {
    throw new Error("Gemini returned an empty response.");
  }

  const parsed = JSON.parse(rawText) as {
    reply: string;
    topicProgress: number;
    isComplete: boolean;
    summary: string;
    sentiment: Sentiment;
    highlights: string[];
    improvementAreas: string[];
    testimonialDraft: string;
  };

  const isComplete = forceFinish ? true : Boolean(parsed.isComplete);
  const clampedTopic = isComplete
    ? 5
    : Math.min(5, Math.max(1, Number(parsed.topicProgress) || 1));

  if (!isComplete) {
    return {
      reply: parsed.reply.trim(),
      topicProgress: clampedTopic,
      isComplete: false,
    };
  }

  const validSentiments: Sentiment[] = [
    "positive",
    "neutral",
    "mixed",
    "negative",
  ];
  const sentiment: Sentiment = validSentiments.includes(parsed.sentiment)
    ? parsed.sentiment
    : "neutral";

  const testimonialDraft =
    sentiment === "positive" ? (parsed.testimonialDraft || "").trim() : "";

  return {
    reply: parsed.reply.trim(),
    topicProgress: 5,
    isComplete: true,
    summary: (parsed.summary || "").trim(),
    sentiment,
    highlights: Array.isArray(parsed.highlights)
      ? parsed.highlights.map((h) => String(h).trim()).filter(Boolean)
      : [],
    improvementAreas: Array.isArray(parsed.improvementAreas)
      ? parsed.improvementAreas.map((a) => String(a).trim()).filter(Boolean)
      : [],
    testimonialDraft,
  };
}
