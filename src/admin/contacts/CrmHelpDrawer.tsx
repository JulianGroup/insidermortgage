'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { db } from '../../lib/firebase';
import { getStoredApiKey, saveStoredApiKey } from '../blog/aiDraftFormatter';
import {
  HELP_ACTION_CATALOG,
  askCrmHelpWithAI,
  getGuidesForUser,
  getStarterQuestions,
  type HelpActionDef,
  type HelpChatTurn,
  type HelpScreenContext,
} from './crmHelpKnowledge';
import { crmStyles } from './crmStyles';

interface CrmHelpDrawerProps {
  isOwner: boolean;
  screenContext: HelpScreenContext;
  hasOpenContact: boolean;
  onExecuteAction: (action: HelpActionDef) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: HelpActionDef[];
  usedAI?: boolean;
}

const CONTEXT_LABELS: Record<HelpScreenContext, string> = {
  directory: 'Contact Directory',
  leads: 'Website Leads',
  cleanup: 'Bulk Cleanup by LO',
  people: 'People & Household',
  financials: 'Financials (Assets & Liabilities)',
  properties: 'Properties & Holdings',
  loans: 'Loan & Refi History',
  connections: 'Connections & Referrals',
  notes: 'Notes & Activity Log',
  vendor: 'Vendor / Partner Screen',
};

export default function CrmHelpDrawer({
  isOwner,
  screenContext,
  hasOpenContact,
  onExecuteAction,
}: CrmHelpDrawerProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'chat' | 'guides'>('chat');
  const [apiKey, setApiKey] = useState('');
  const [keyLoaded, setKeyLoaded] = useState(false);
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [keySavedMsg, setKeySavedMsg] = useState('');

  // Chat state
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [actionToast, setActionToast] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Guides tab state
  const [guideSearch, setGuideSearch] = useState('');
  const [expandedGuideId, setExpandedGuideId] = useState<string | null>(null);

  // Load shared team Gemini key once when drawer opens
  useEffect(() => {
    if (!open || keyLoaded) return;
    getStoredApiKey(db)
      .then((k) => {
        setApiKey(k || '');
        setKeyInput(k || '');
      })
      .finally(() => setKeyLoaded(true));
  }, [open, keyLoaded]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, asking]);

  const allGuides = useMemo(() => getGuidesForUser(isOwner), [isOwner]);

  const filteredGuides = useMemo(() => {
    const q = guideSearch.trim().toLowerCase();
    const list = allGuides.filter((g) => {
      if (!q) return true;
      const hay = `${g.title} ${g.category} ${g.summary} ${g.keywords.join(' ')} ${g.steps.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
    // Sort screen-relevant guides first when not searching
    if (!q) {
      return [...list].sort((a, b) => {
        const aMatch = a.contexts.includes(screenContext) ? 0 : 1;
        const bMatch = b.contexts.includes(screenContext) ? 0 : 1;
        return aMatch - bMatch;
      });
    }
    return list;
  }, [allGuides, guideSearch, screenContext]);

  const starterQuestions = useMemo(
    () => getStarterQuestions(screenContext, isOwner),
    [screenContext, isOwner]
  );

  const handleSaveKey = async () => {
    const clean = keyInput.trim();
    await saveStoredApiKey(db, clean, isOwner);
    setApiKey(clean);
    setKeySavedMsg(clean ? 'Gemini key saved for team.' : 'Key cleared.');
    setShowKeyConfig(false);
    window.setTimeout(() => setKeySavedMsg(''), 3000);
  };

  const handleSendQuestion = async (rawQ?: string) => {
    const text = (rawQ ?? question).trim();
    if (!text || asking) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
    };
    const nextHistory: HelpChatTurn[] = messages.map((m) => ({
      role: m.role,
      text: m.text,
    }));
    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setAsking(true);

    try {
      const res = await askCrmHelpWithAI({
        apiKey,
        question: text,
        history: nextHistory,
        isOwner,
        screenContext,
        hasOpenContact,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          actions: res.actions,
          usedAI: res.usedAI,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? `Sorry, I ran into an error: ${err.message}`
              : 'Sorry, something went wrong.',
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const triggerShortcut = (act: HelpActionDef) => {
    onExecuteAction(act);
    setActionToast(`Done: ${act.label}`);
    window.setTimeout(() => setActionToast(''), 2500);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open CRM Help Co-Pilot"
        style={{
          position: 'fixed',
          right: '1.25rem',
          bottom: '1.25rem',
          zIndex: 900,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.45rem',
          padding: '0.65rem 1.05rem',
          borderRadius: '999px',
          border: '2px solid #EFB51E',
          background: '#060A2D',
          color: '#FFFFFF',
          fontWeight: 700,
          fontSize: '0.86rem',
          cursor: 'pointer',
          boxShadow: '0 10px 26px rgba(6, 10, 45, 0.35)',
        }}
      >
        <span
          style={{
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            background: '#EFB51E',
            color: '#060A2D',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 800,
            fontSize: '0.8rem',
          }}
        >
          ?
        </span>
        CRM Help
      </button>
    );
  }

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        right: 0,
        bottom: 0,
        width: 'min(430px, 100vw)',
        background: '#FFFFFF',
        borderLeft: '2px solid #060A2D',
        boxShadow: '-12px 0 32px rgba(15, 23, 42, 0.22)',
        zIndex: 950,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Header */}
      <div
        style={{
          background: '#060A2D',
          color: '#FFFFFF',
          padding: '0.85rem 1rem',
          borderBottom: '3px solid #EFB51E',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
          <div>
            <div style={{ fontSize: '1rem', fontWeight: 700 }}>CRM Help Co-Pilot</div>
            <div style={{ fontSize: '0.73rem', color: '#CBD5E1', marginTop: '0.1rem' }}>
              Screen: {CONTEXT_LABELS[screenContext]}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
            {isOwner && (
              <button
                type="button"
                title="Configure Gemini AI Key (shared with Blog Studio)"
                onClick={() => setShowKeyConfig((v) => !v)}
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  color: '#FFFFFF',
                  border: '1px solid rgba(255,255,255,0.28)',
                  borderRadius: '6px',
                  padding: '0.25rem 0.5rem',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                ⚙️ AI Key
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              style={{
                background: 'rgba(255,255,255,0.14)',
                color: '#FFFFFF',
                border: '1px solid rgba(255,255,255,0.28)',
                borderRadius: '6px',
                padding: '0.25rem 0.55rem',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Role & Privacy Status Pills */}
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: '0.55rem' }}>
          <span
            style={{
              padding: '0.14rem 0.5rem',
              borderRadius: '999px',
              fontSize: '0.7rem',
              fontWeight: 700,
              background: isOwner ? '#EFB51E' : '#38BDF8',
              color: '#060A2D',
            }}
          >
            {isOwner ? 'Owner Access' : 'Staff Access'}
          </span>
          <span
            style={{
              padding: '0.14rem 0.5rem',
              borderRadius: '999px',
              fontSize: '0.7rem',
              fontWeight: 600,
              background: 'rgba(255,255,255,0.15)',
              color: '#E2E8F0',
            }}
          >
            🔒 Zero Client Data Sent to AI
          </span>
          <span
            style={{
              padding: '0.14rem 0.5rem',
              borderRadius: '999px',
              fontSize: '0.7rem',
              fontWeight: 600,
              background: apiKey ? 'rgba(34,197,94,0.25)' : 'rgba(148,163,184,0.25)',
              color: apiKey ? '#BBF7D0' : '#E2E8F0',
            }}
          >
            {apiKey ? 'Gemini AI Ready' : 'Offline Guide Mode'}
          </span>
        </div>

        {/* Owner AI Key Setup Box */}
        {isOwner && showKeyConfig && (
          <div
            style={{
              marginTop: '0.6rem',
              padding: '0.6rem',
              background: 'rgba(255,255,255,0.1)',
              borderRadius: '8px',
            }}
          >
            <div style={{ fontSize: '0.74rem', color: '#E2E8F0', marginBottom: '0.35rem' }}>
              Shares the same Gemini API key as Blog Studio (`settings/ai`):
            </div>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <input
                type="password"
                style={{ ...crmStyles.input, padding: '0.32rem 0.5rem', fontSize: '0.78rem' }}
                placeholder="Paste Google AI Studio key…"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
              />
              <button
                type="button"
                style={{ ...crmStyles.btnAccent, padding: '0.32rem 0.65rem', fontSize: '0.76rem' }}
                onClick={handleSaveKey}
              >
                Save
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Mode Switcher Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid #E2E8F0', background: '#F8FAFC' }}>
        <button
          type="button"
          onClick={() => setMode('chat')}
          style={{
            flex: 1,
            padding: '0.6rem',
            border: 'none',
            borderBottom: mode === 'chat' ? '2px solid #060A2D' : '2px solid transparent',
            background: mode === 'chat' ? '#FFFFFF' : 'transparent',
            color: mode === 'chat' ? '#060A2D' : '#64748B',
            fontWeight: 700,
            fontSize: '0.84rem',
            cursor: 'pointer',
          }}
        >
          Ask AI Co-Pilot
        </button>
        <button
          type="button"
          onClick={() => setMode('guides')}
          style={{
            flex: 1,
            padding: '0.6rem',
            border: 'none',
            borderBottom: mode === 'guides' ? '2px solid #060A2D' : '2px solid transparent',
            background: mode === 'guides' ? '#FFFFFF' : 'transparent',
            color: mode === 'guides' ? '#060A2D' : '#64748B',
            fontWeight: 700,
            fontSize: '0.84rem',
            cursor: 'pointer',
          }}
        >
          Quick Guides ({allGuides.length})
        </button>
      </div>

      {keySavedMsg && (
        <div style={{ padding: '0.45rem 0.85rem', background: '#F0FDF4', color: '#166534', fontSize: '0.78rem', fontWeight: 600 }}>
          {keySavedMsg}
        </div>
      )}
      {actionToast && (
        <div style={{ padding: '0.45rem 0.85rem', background: '#E0F2FE', color: '#0369A1', fontSize: '0.78rem', fontWeight: 700 }}>
          ⚡ {actionToast}
        </div>
      )}

      {/* CHAT MODE */}
      {mode === 'chat' ? (
        <>
          <div style={{ flex: 1, overflowY: 'auto', padding: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            {messages.length === 0 ? (
              <div>
                <div style={{ fontSize: '0.84rem', color: '#334155', lineHeight: 1.5, marginBottom: '0.75rem' }}>
                  Ask anything about using Insider CRM — I know every tab, filter, and workflow{isOwner ? ' (Owner mode)' : ' (Staff mode)'} and can jump you straight to the right screen.
                </div>
                <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                  Suggested for {CONTEXT_LABELS[screenContext]}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  {starterQuestions.map((sq) => (
                    <button
                      key={sq}
                      type="button"
                      onClick={() => handleSendQuestion(sq)}
                      style={{
                        textAlign: 'left',
                        padding: '0.5rem 0.7rem',
                        borderRadius: '8px',
                        border: '1px solid #CBD5E1',
                        background: '#F8FAFC',
                        color: '#060A2D',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {sq}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  style={{
                    alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                    maxWidth: '92%',
                    padding: '0.6rem 0.8rem',
                    borderRadius: '10px',
                    background: m.role === 'user' ? '#060A2D' : '#F8FAFC',
                    color: m.role === 'user' ? '#FFFFFF' : '#0F172A',
                    border: m.role === 'user' ? 'none' : '1px solid #E2E8F0',
                    fontSize: '0.84rem',
                    lineHeight: 1.5,
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  <div>{m.text}</div>
                  {m.actions && m.actions.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.6rem', paddingTop: '0.5rem', borderTop: '1px solid #E2E8F0' }}>
                      {m.actions.map((act) => (
                        <button
                          key={`${m.id}_${act.id}`}
                          type="button"
                          onClick={() => triggerShortcut(act)}
                          style={{
                            padding: '0.28rem 0.6rem',
                            borderRadius: '7px',
                            border: '1px solid #0369A1',
                            background: '#E0F2FE',
                            color: '#0369A1',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          ⚡ {act.label} →
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
            {asking && (
              <div style={{ fontSize: '0.82rem', color: '#64748B', fontStyle: 'italic' }}>
                Thinking…
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendQuestion();
            }}
            style={{
              padding: '0.7rem',
              borderTop: '1px solid #E2E8F0',
              background: '#F8FAFC',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem',
            }}
          >
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <input
                style={{ ...crmStyles.input, flex: 1, padding: '0.45rem 0.65rem', fontSize: '0.84rem' }}
                placeholder="Ask how to do something in the CRM…"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={asking}
              />
              <button
                type="submit"
                style={{ ...crmStyles.btnPrimary, padding: '0.45rem 0.85rem', fontSize: '0.82rem' }}
                disabled={asking || !question.trim()}
              >
                Ask
              </button>
            </div>
            {messages.length > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.7rem', color: '#64748B' }}>
                  Never paste client SSNs into help chat.
                </span>
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  style={{ background: 'none', border: 'none', color: '#64748B', fontSize: '0.74rem', cursor: 'pointer', textDecoration: 'underline' }}
                >
                  Clear chat
                </button>
              </div>
            )}
          </form>
        </>
      ) : (
        /* QUICK GUIDES MODE (Level 1 — Instant, $0) */
        <div style={{ flex: 1, overflowY: 'auto', padding: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <input
            style={{ ...crmStyles.input, padding: '0.45rem 0.65rem', fontSize: '0.84rem' }}
            placeholder="Search guides (e.g. family, unfunded, HOA, insurance, SSN)…"
            value={guideSearch}
            onChange={(e) => setGuideSearch(e.target.value)}
          />

          {filteredGuides.map((g) => {
            const isExpanded = expandedGuideId === g.id;
            const isRelevant = !guideSearch.trim() && g.contexts.includes(screenContext);
            const guideActions = g.actions
              .map((id) => HELP_ACTION_CATALOG[id])
              .filter(
                (a) =>
                  Boolean(a) &&
                  (isOwner || !a.ownerOnly) &&
                  (!a.requiresContactOpen || hasOpenContact)
              );

            return (
              <div
                key={g.id}
                style={{
                  border: isRelevant ? '1px solid #7DD3FC' : '1px solid #E2E8F0',
                  borderRadius: '9px',
                  background: isRelevant ? '#F0F9FF' : '#FFFFFF',
                  overflow: 'hidden',
                }}
              >
                <button
                  type="button"
                  onClick={() => setExpandedGuideId(isExpanded ? null : g.id)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    background: 'none',
                    border: 'none',
                    padding: '0.65rem 0.8rem',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '0.5rem',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap', marginBottom: '0.15rem' }}>
                      <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#0369A1', textTransform: 'uppercase' }}>
                        {g.category}
                      </span>
                      {g.ownerOnly && (
                        <span style={{ ...crmStyles.badge, background: '#FEF3C7', color: '#92400E', fontSize: '0.66rem' }}>
                          Owner Only
                        </span>
                      )}
                      {isRelevant && (
                        <span style={{ ...crmStyles.badge, background: '#DCFCE7', color: '#166534', fontSize: '0.66rem' }}>
                          This Screen
                        </span>
                      )}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem', color: '#060A2D' }}>
                      {g.title}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '0.15rem' }}>
                      {g.summary}
                    </div>
                  </div>
                  <span style={{ color: '#64748B', fontSize: '0.8rem' }}>
                    {isExpanded ? '▲' : '▾'}
                  </span>
                </button>

                {isExpanded && (
                  <div style={{ padding: '0 0.85rem 0.75rem', borderTop: '1px solid #E2E8F0', background: '#FFFFFF' }}>
                    <ol style={{ margin: '0.6rem 0 0', paddingLeft: '1.15rem', fontSize: '0.81rem', color: '#1E293B', lineHeight: 1.55 }}>
                      {g.steps.map((st, idx) => (
                        <li key={idx} style={{ marginBottom: '0.3rem' }}>
                          {st}
                        </li>
                      ))}
                    </ol>
                    {guideActions.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.6rem' }}>
                        {guideActions.map((act) => (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => triggerShortcut(act)}
                            style={{
                              padding: '0.26rem 0.55rem',
                              borderRadius: '7px',
                              border: '1px solid #0369A1',
                              background: '#E0F2FE',
                              color: '#0369A1',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            ⚡ {act.label} →
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
