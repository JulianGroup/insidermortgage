"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BrandMark } from "./BrandHeader";
import {
  IconAlertCircle,
  IconCheckCircle,
  IconMic,
  IconMicOff,
  IconRotateCcw,
  IconSend,
} from "./Icons";
import { useSpeechToText } from "../../hooks/useSpeechToText";
import { MIN_EXCHANGES_FOR_EARLY_FINISH, TOTAL_TOPICS } from "../../lib/clientInterviewConfig";
import type { InterviewContext, TranscriptMessage } from "../../lib/clientInterviewTypes";
import styles from "./clientInterview.module.css";

interface ChatScreenProps {
  context: InterviewContext;
  messages: TranscriptMessage[];
  topicProgress: number;
  isLoading: boolean;
  error: string | null;
  onSendMessage: (text: string) => void;
  onFinishEarly: () => void;
  onRetryLast: () => void;
}

export function ChatScreen({
  context,
  messages,
  topicProgress,
  isLoading,
  error,
  onSendMessage,
  onFinishEarly,
  onRetryLast,
}: ChatScreenProps) {
  const [inputValue, setInputValue] = useState("");
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const userExchangeCount = messages.filter((m) => m.role === "user").length;
  const canFinishEarly =
    userExchangeCount >= MIN_EXCHANGES_FOR_EARLY_FINISH && !isLoading;

  const handleFinalSpeech = useCallback((segment: string) => {
    setInputValue((prev) => {
      const trimmedPrev = prev.trimEnd();
      return trimmedPrev ? `${trimmedPrev} ${segment}` : segment;
    });
  }, []);

  const {
    isSupported: speechSupported,
    isListening,
    interimTranscript,
    error: speechError,
    stopListening,
    toggleListening,
  } = useSpeechToText({ onFinalTranscript: handleFinalSpeech });

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, isLoading, error]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [inputValue, interimTranscript]);

  const combinedText = [inputValue.trim(), interimTranscript.trim()]
    .filter(Boolean)
    .join(" ")
    .trim();

  const handleSend = () => {
    if (!combinedText || isLoading) return;
    if (isListening) {
      stopListening();
    }
    onSendMessage(combinedText);
    setInputValue("");
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  const progressPercent = Math.min(
    100,
    Math.max(12, Math.round((topicProgress / TOTAL_TOPICS) * 100))
  );

  return (
    <div className={styles.pageShell}>
      <div className={styles.chatContainer}>
        {/* Sticky Header with Progress Bar */}
        <header className={styles.chatHeader}>
          <div className={styles.chatHeaderRow}>
            <div className={styles.chatHeaderLeft}>
              <BrandMark compact />
              <span className={styles.chatDivider}>|</span>
              <span className={styles.chatContextText}>
                {context.loanOfficer}
                {context.loanType ? ` · ${context.loanType}` : ""}
              </span>
            </div>

            <div className={styles.chatHeaderRight}>
              <span className={styles.progressLabel}>
                Question ~{Math.min(topicProgress, TOTAL_TOPICS)} of{" "}
                {TOTAL_TOPICS}
              </span>

              {canFinishEarly && (
                <button
                  type="button"
                  onClick={() => {
                    if (isListening) stopListening();
                    onFinishEarly();
                  }}
                  className={styles.finishBtn}
                >
                  <IconCheckCircle className={styles.pillGoldIcon} />
                  Finish &amp; Submit
                </button>
              )}
            </div>
          </div>

          <div
            className={styles.progressTrack}
            role="progressbar"
            aria-valuenow={topicProgress}
            aria-valuemin={1}
            aria-valuemax={TOTAL_TOPICS}
            aria-label="Interview progress"
          >
            <div
              className={styles.progressFill}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </header>

        {/* Scrollable Chat Feed */}
        <main className={styles.chatScrollArea}>
          <div className={styles.messageList}>
            {messages.map((message, index) => {
              const isAssistant = message.role === "assistant";
              return (
                <div
                  key={`${message.timestamp}-${index}`}
                  className={`${styles.messageRow} ${
                    isAssistant
                      ? styles.messageRowAssistant
                      : styles.messageRowUser
                  }`}
                >
                  {isAssistant && (
                    <div className={styles.avatar} aria-hidden="true">
                      IM
                    </div>
                  )}

                  <div
                    className={`${styles.bubble} ${
                      isAssistant ? styles.bubbleAssistant : styles.bubbleUser
                    }`}
                  >
                    <p>{message.text}</p>
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div
                className={`${styles.messageRow} ${styles.messageRowAssistant}`}
                aria-live="polite"
              >
                <div className={styles.avatar} aria-hidden="true">
                  IM
                </div>
                <div
                  className={`${styles.bubble} ${styles.bubbleAssistant} ${styles.typingBubble}`}
                  aria-label="Concierge is typing"
                >
                  <span className={styles.typingDot} />
                  <span className={styles.typingDot} />
                  <span className={styles.typingDot} />
                </div>
              </div>
            )}

            {error && (
              <div role="alert" className={styles.errorBanner}>
                <div className={styles.errorBannerText}>
                  <IconAlertCircle />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={onRetryLast}
                  className={styles.retryBtn}
                >
                  <IconRotateCcw />
                  Retry
                </button>
              </div>
            )}

            <div ref={scrollEndRef} style={{ height: "0.5rem" }} />
          </div>
        </main>

        {/* Bottom Input Bar with Voice-to-Text */}
        <footer className={styles.chatFooter}>
          {isListening && (
            <div className={styles.listeningBanner}>
              <span>
                <span className={styles.listeningDot} />
                Listening… speak naturally, then tap Send.
              </span>
              <button
                type="button"
                onClick={stopListening}
                className={styles.stopListeningBtn}
              >
                Stop
              </button>
            </div>
          )}

          {speechError && !isListening && (
            <p className={styles.speechWarning}>{speechError}</p>
          )}

          <div className={styles.inputDock}>
            {speechSupported && (
              <button
                type="button"
                onClick={toggleListening}
                disabled={isLoading}
                aria-label={
                  isListening ? "Stop voice recording" : "Speak your answer"
                }
                title={
                  isListening ? "Stop voice recording" : "Speak your answer"
                }
                className={
                  isListening
                    ? `${styles.iconActionBtn} ${styles.iconActionBtnActive}`
                    : styles.iconActionBtn
                }
              >
                {isListening ? <IconMicOff /> : <IconMic />}
              </button>
            )}

            <textarea
              ref={textareaRef}
              rows={1}
              value={
                interimTranscript
                  ? `${inputValue}${
                      inputValue && !inputValue.endsWith(" ") ? " " : ""
                    }${interimTranscript}`
                  : inputValue
              }
              onChange={(e) => {
                if (isListening) stopListening();
                setInputValue(e.target.value);
              }}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              placeholder={
                isListening
                  ? "Listening to your answer..."
                  : "Share your thoughts..."
              }
              className={`${styles.textarea} ${styles.chatTextarea}`}
            />

            <button
              type="button"
              onClick={handleSend}
              disabled={!combinedText || isLoading}
              aria-label="Send message"
              className={styles.sendBtn}
            >
              <IconSend />
            </button>
          </div>

          <p className={styles.inputTip}>
            {speechSupported
              ? "Tip: Tap the microphone to dictate your reply on mobile."
              : "Press Enter to send your reply."}
          </p>
        </footer>
      </div>
    </div>
  );
}
