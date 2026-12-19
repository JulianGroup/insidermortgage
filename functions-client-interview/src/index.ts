import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { onRequest } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { z } from "zod";
import {
  LOAN_OFFICERS,
  LOAN_TYPES,
  runGeminiInterviewTurn,
  type TranscriptMessage,
} from "./gemini";

initializeApp();
const db = getFirestore();

const INTERVIEWS_COLLECTION = "client_interviews";

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

async function loadGeminiApiKey(): Promise<string> {
  const envKey = (process.env.GEMINI_API_KEY || "").trim();
  if (envKey) return envKey;

  const snap = await db.collection("settings").doc("ai").get();
  return snap.exists ? String(snap.data()?.geminiApiKey || "").trim() : "";
}

// Lock CORS to Insider Mortgage production origins + local development
const ALLOWED_CORS_ORIGINS: Array<string | RegExp> = [
  "https://insidermortgage.com",
  "https://www.insidermortgage.com",
  /^https:\/\/[a-z0-9-]+\.insidermortgage\.com$/,
  /^http:\/\/localhost:\d+$/,
  /^http:\/\/127\.0\.0\.1:\d+$/,
];

const transcriptItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().trim().min(1).max(4000),
  timestamp: z.string().min(1).max(64),
});

const interviewRequestSchema = z.object({
  interviewId: z
    .string()
    .trim()
    .min(16)
    .max(80)
    .regex(/^[a-zA-Z0-9_-]+$/, "Invalid interviewId format"),
  clientName: z.string().trim().max(120).optional().default(""),
  loanOfficer: z.enum(LOAN_OFFICERS),
  loanType: z.enum([...LOAN_TYPES, ""]).optional().default(""),
  transcript: z.array(transcriptItemSchema).min(1).max(40),
  forceFinish: z.boolean().optional().default(false),
});

const consentRequestSchema = z.object({
  interviewId: z
    .string()
    .trim()
    .min(16)
    .max(80)
    .regex(/^[a-zA-Z0-9_-]+$/, "Invalid interviewId format"),
  finalTestimonial: z.string().trim().max(3000),
  consentToPublish: z.boolean(),
});

/**
 * POST /clientInterview
 * Runs a single conversational turn with Gemini 2.5 Flash and saves the
 * transcript + structured completion fields privately to Firestore.
 */
export const clientInterview = onRequest(
  {
    region: "us-central1",
    cors: ALLOWED_CORS_ORIGINS,
    timeoutSeconds: 60,
    memory: "256MiB",
  },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method not allowed. Use POST." });
      return;
    }

    const parsed = interviewRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid request payload.",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const {
      interviewId,
      clientName,
      loanOfficer,
      loanType,
      transcript,
      forceFinish,
    } = parsed.data;

    try {
      const apiKey = await loadGeminiApiKey();
      if (!apiKey) {
        logger.error("Gemini API key is missing in settings/ai (geminiApiKey) and GEMINI_API_KEY env.");
        res.status(500).json({ error: "Interview service is not configured." });
        return;
      }

      const aiResult = await runGeminiInterviewTurn({
        apiKey,
        model: (process.env.GEMINI_MODEL || "").trim() || DEFAULT_GEMINI_MODEL,
        clientName,
        loanOfficer,
        loanType,
        transcript,
        forceFinish,
      });

      const assistantMessage: TranscriptMessage = {
        role: "assistant",
        text: aiResult.reply,
        timestamp: new Date().toISOString(),
      };
      const fullTranscript: TranscriptMessage[] = [
        ...transcript,
        assistantMessage,
      ];

      const docRef = db.collection(INTERVIEWS_COLLECTION).doc(interviewId);
      const snapshot = await docRef.get();

      const updateFields: Record<string, unknown> = {
        clientName,
        loanOfficer,
        loanType,
        transcript: fullTranscript,
        status: aiResult.isComplete ? "completed" : "in_progress",
        updatedAt: FieldValue.serverTimestamp(),
      };

      if (aiResult.isComplete) {
        updateFields.summary = aiResult.summary ?? "";
        updateFields.sentiment = aiResult.sentiment ?? "neutral";
        updateFields.highlights = aiResult.highlights ?? [];
        updateFields.improvementAreas = aiResult.improvementAreas ?? [];
        updateFields.testimonialDraft = aiResult.testimonialDraft ?? "";
      }

      if (!snapshot.exists) {
        await docRef.set({
          createdAt: FieldValue.serverTimestamp(),
          summary: "",
          sentiment: "",
          highlights: [],
          improvementAreas: [],
          testimonialDraft: "",
          finalTestimonial: "",
          consentToPublish: false,
          ...updateFields,
        });
      } else {
        await docRef.set(updateFields, { merge: true });
      }

      res.status(200).json({
        ...aiResult,
        persisted: true,
      });
    } catch (error) {
      logger.error("clientInterview failed", error);
      res.status(500).json({
        error: "We hit a brief snag connecting to our concierge. Please try again.",
      });
    }
  }
);

/**
 * POST /clientInterviewConsent
 * Updates the client's edited testimonial and publish consent flag on an
 * existing interview document.
 */
export const clientInterviewConsent = onRequest(
  {
    region: "us-central1",
    cors: ALLOWED_CORS_ORIGINS,
    timeoutSeconds: 30,
    memory: "256MiB",
  },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method not allowed. Use POST." });
      return;
    }

    const parsed = consentRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid consent payload.",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const { interviewId, finalTestimonial, consentToPublish } = parsed.data;

    try {
      const docRef = db.collection(INTERVIEWS_COLLECTION).doc(interviewId);
      const snapshot = await docRef.get();

      if (!snapshot.exists) {
        res.status(404).json({ error: "Interview record not found." });
        return;
      }

      await docRef.set(
        {
          finalTestimonial,
          consentToPublish,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      res.status(200).json({ ok: true, persisted: true });
    } catch (error) {
      logger.error("clientInterviewConsent failed", error);
      res.status(500).json({
        error: "Could not save your preferences. Please try again.",
      });
    }
  }
);
