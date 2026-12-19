"use client";

import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { WelcomeScreen } from "./WelcomeScreen";
import { ChatScreen } from "./ChatScreen";
import { CompletionScreen } from "./CompletionScreen";
import {
  buildOpeningGreeting,
  normalizeLoanOfficer,
  normalizeLoanType,
  PUBLIC_CONFIG,
} from "../../lib/clientInterviewConfig";
import type {
  InterviewApiResponse,
  InterviewCompletionPayload,
  InterviewContext,
  TranscriptMessage,
} from "../../lib/clientInterviewTypes";

type Stage = "welcome" | "chat" | "complete";

function generateInterviewId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `int_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export function InterviewFlow() {
  const searchParams = useSearchParams();

  const { initialContext, hasPrefilledParams } = useMemo(() => {
    const rawName =
      searchParams.get("name") ||
      searchParams.get("client") ||
      searchParams.get("firstName") ||
      "";
    const rawLo = searchParams.get("lo") || searchParams.get("officer");
    const rawType = searchParams.get("type") || searchParams.get("loanType");

    const ctx: InterviewContext = {
      clientName: rawName.trim(),
      loanOfficer: normalizeLoanOfficer(rawLo),
      loanType: normalizeLoanType(rawType),
    };

    return {
      initialContext: ctx,
      hasPrefilledParams: Boolean(rawName || rawLo || rawType),
    };
  }, [searchParams]);

  const [stage, setStage] = useState<Stage>("welcome");
  const [interviewId] = useState<string>(() => generateInterviewId());
  const [context, setContext] = useState<InterviewContext>(initialContext);
  const [messages, setMessages] = useState<TranscriptMessage[]>([]);
  const [topicProgress, setTopicProgress] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [closingReply, setClosingReply] = useState("");
  const [completion, setCompletion] =
    useState<InterviewCompletionPayload | null>(null);

  const lastRequestRef = useRef<{
    transcript: TranscriptMessage[];
    forceFinish: boolean;
  } | null>(null);

  const handleStart = (chosenContext: InterviewContext) => {
    setContext(chosenContext);
    const openingText = buildOpeningGreeting(
      chosenContext.clientName,
      chosenContext.loanOfficer,
      chosenContext.loanType
    );
    setMessages([
      {
        role: "assistant",
        text: openingText,
        timestamp: new Date().toISOString(),
      },
    ]);
    setTopicProgress(1);
    setError(null);
    setStage("chat");
  };

  const callInterviewApi = async (
    nextTranscript: TranscriptMessage[],
    forceFinish: boolean
  ) => {
    setIsLoading(true);
    setError(null);
    lastRequestRef.current = { transcript: nextTranscript, forceFinish };

    try {
      if (!PUBLIC_CONFIG.interviewApiUrl) {
        throw new Error(
          "Interview endpoint is not configured. Set NEXT_PUBLIC_INTERVIEW_API_URL or NEXT_PUBLIC_FIREBASE_PROJECT_ID."
        );
      }

      const response = await fetch(PUBLIC_CONFIG.interviewApiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interviewId,
          clientName: context.clientName,
          loanOfficer: context.loanOfficer,
          loanType: context.loanType,
          transcript: nextTranscript,
          forceFinish,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as
        | InterviewApiResponse
        | { error?: string };

      if (!response.ok || !("reply" in data)) {
        const message =
          "error" in data && data.error
            ? data.error
            : "We hit a brief snag connecting to our concierge. Please try again.";
        throw new Error(message);
      }

      const assistantMsg: TranscriptMessage = {
        role: "assistant",
        text: data.reply,
        timestamp: new Date().toISOString(),
      };

      setMessages([...nextTranscript, assistantMsg]);
      setTopicProgress(data.topicProgress);

      if (data.isComplete) {
        setClosingReply(data.reply);
        setCompletion({
          summary: data.summary ?? "",
          sentiment: data.sentiment ?? "neutral",
          highlights: data.highlights ?? [],
          improvementAreas: data.improvementAreas ?? [],
          testimonialDraft: data.testimonialDraft ?? "",
        });
        setStage("complete");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please tap Retry."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = (text: string) => {
    const userMessage: TranscriptMessage = {
      role: "user",
      text,
      timestamp: new Date().toISOString(),
    };
    const nextTranscript = [...messages, userMessage];
    setMessages(nextTranscript);
    void callInterviewApi(nextTranscript, false);
  };

  const handleFinishEarly = () => {
    void callInterviewApi(messages, true);
  };

  const handleRetryLast = () => {
    if (!lastRequestRef.current) return;
    void callInterviewApi(
      lastRequestRef.current.transcript,
      lastRequestRef.current.forceFinish
    );
  };

  if (stage === "welcome") {
    return (
      <WelcomeScreen
        initialContext={initialContext}
        hasPrefilledParams={hasPrefilledParams}
        onStart={handleStart}
      />
    );
  }

  if (stage === "complete" && completion) {
    return (
      <CompletionScreen
        interviewId={interviewId}
        context={context}
        closingReply={closingReply}
        completion={completion}
      />
    );
  }

  return (
    <ChatScreen
      context={context}
      messages={messages}
      topicProgress={topicProgress}
      isLoading={isLoading}
      error={error}
      onSendMessage={handleSendMessage}
      onFinishEarly={handleFinishEarly}
      onRetryLast={handleRetryLast}
    />
  );
}
