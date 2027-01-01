'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Mail, X } from 'lucide-react';
import type { BuyerFinancials, BuyerWorkspace, WorkspaceProperty } from '../../../lib/homebuyer-types';

interface Props {
  workspace: BuyerWorkspace;
  financials: BuyerFinancials | null;
  properties: WorkspaceProperty[];
  liveBuyerEmails?: string[]; // Live parsed emails from Buyer Email(s) input (even before Save)
  senderName?: string;
  senderEmail?: string;
  onClose: () => void;
  onLogToCrm?: (summaryText: string) => Promise<void>;
}

function isPlaceholderOrBlankEmail(email?: string): boolean {
  const e = (email || '').trim().toLowerCase();
  if (!e) return true;
  return e === 'borrower@email.com' || e === 'john@email.com' || e === 'example@email.com' || !e.includes('@');
}

function buildIntroEmail(
  workspace: BuyerWorkspace,
  financials: BuyerFinancials | null,
  properties: WorkspaceProperty[],
  liveBuyerEmails?: string[],
  senderEmail?: string
): { to: string; subject: string; body: string } {
  const borrowers = financials?.borrowers || [];

  // Combine workspace emails, live input emails, and valid borrower emails
  const invitedEmails = Array.from(
    new Set(
      [
        ...(liveBuyerEmails || []),
        ...(workspace.buyerEmails || []),
        ...borrowers.map((b) => b.email || ''),
      ]
        .map((e) => e.trim().toLowerCase())
        .filter((e) => !isPlaceholderOrBlankEmail(e))
    )
  );

  // Build borrower first names list (e.g., ["Jordan", "Kristen"])
  const borrowerFirstNames = borrowers
    .map((b) => (b.firstName || '').trim())
    .filter(Boolean);

  // Fallback parse from displayName ("Jordan & Kristen Kangwijaya") if borrowers list is sparse
  const displayFirstNames =
    borrowerFirstNames.length > 0
      ? borrowerFirstNames
      : (workspace.displayName || '')
          .split(/\s*(?:&|\band\b|,)\s*/i)
          .map((part) => part.trim().split(/\s+/)[0])
          .filter(Boolean);

  // Detect any co-borrowers who STILL lack an email address:
  // If invitedEmails already has at least as many real emails as borrowers, everyone has access!
  const missingEmailCoBorrowers =
    invitedEmails.length >= Math.max(1, displayFirstNames.length)
      ? []
      : borrowers
          .slice(1)
          .filter((b) => isPlaceholderOrBlankEmail(b.email))
          .map((b) => (b.firstName || '').trim())
          .filter(Boolean);

  // Greet everyone who has access (e.g., "Hi Jordan & Kristen," when both have emails, or "Hi Jordan," if Kristen is still missing email)
  const greetedNames =
    missingEmailCoBorrowers.length > 0
      ? displayFirstNames.filter(
          (n) => !missingEmailCoBorrowers.some((m) => m.toLowerCase() === n.toLowerCase())
        )
      : displayFirstNames;

  const greetingName =
    greetedNames.length === 0
      ? 'there'
      : greetedNames.length === 1
      ? greetedNames[0]
      : greetedNames.length === 2
      ? `${greetedNames[0]} & ${greetedNames[1]}`
      : `${greetedNames.slice(0, -1).join(', ')} & ${greetedNames[greetedNames.length - 1]}`;

  const multipleInvited = invitedEmails.length > 1;
  const emailDisplay =
    invitedEmails.length > 0 ? invitedEmails.join('  |  ') : 'your email address';

  const portalUrl = 'https://insidermortgage.com/homesearch/';

  const propCount = properties.length;
  const countWord =
    propCount === 1
      ? 'following property is'
      : propCount === 2
      ? 'following two properties are'
      : propCount === 3
      ? 'following three properties are'
      : `following ${propCount} properties are`;

  const propertyLines = properties.map((p) => {
    const loc = [p.address, p.city, [p.state, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const price = p.purchasePrice ? ` — $${Math.round(p.purchasePrice).toLocaleString('en-US')}` : '';
    return `  • ${loc}${price}`;
  });

  const programNames = [workspace.programA?.label, workspace.programB?.label].filter(Boolean);
  const programText =
    programNames.length === 2
      ? `${programNames[0]} and ${programNames[1]}`
      : programNames[0] || 'your loan options';

  const destinations = (workspace.commuteDestinations || []).filter((d) => (d.address || '').trim());
  const commuteDetail =
    destinations.length > 0
      ? destinations.map((d) => `${d.label || 'Work'} (${d.address})`).join('; ')
      : '';

  const isDavid = (senderEmail || '').toLowerCase().includes('david') || (senderEmail || '').toLowerCase().includes('dsider');
  const signature = isDavid
    ? [
        'Best regards,',
        'David Sider',
        'Managing Partner / Broker | C2 Financial dba Insider Mortgage',
        '858-876-5363 | DSider@InsiderMtg.com',
        'NMLS #254108 | CA DRE #01193796 | C2 Financial Corp NMLS #135622',
      ].join('\n')
    : [
        'Best regards,',
        'Rakesh Jain',
        'Licensed Loan Officer | C2 Financial dba Insider Mortgage',
        '858-848-5653 | RJain@InsiderMtg.com',
        'NMLS #240594 | CA DRE #01336748 | AZ 1050797 | FL LO121680 | UT 13917645 | WA MLO-240594 | C2 Financial Corp NMLS #135622',
      ].join('\n');

  const sections: string[] = [
    `Hi ${greetingName},`,
    '',
    `I've set up your personal Insider HomeSearch portal so we can compare homes side by side as you shop.`,
    '',
    `1. HOW TO GET ACCESS`,
    `   • Portal Link: ${portalUrl}`,
    multipleInvited
      ? `   • Invited Emails: ${emailDisplay}`
      : `   • Invited Email: ${emailDisplay}`,
    multipleInvited
      ? `   • First-time login: Each of you can click "First time? Create password", enter your email address listed above, and choose your own password (works great with your browser or phone password manager).`
      : `   • First-time login: Click "First time? Create password", enter ${emailDisplay}, and set a password (works great with your browser or phone password manager).`,
  ];

  if (propCount > 0) {
    sections.push(
      '',
      `2. PROPERTIES READY TO COMPARE`,
      `   The ${countWord} loaded and ready for you to review:`,
      ...propertyLines
    );
  } else {
    sections.push(
      '',
      `2. ADDING PROPERTIES`,
      `   You (or your agent) can add any property you're considering right from the Homes tab.`
    );
  }

  sections.push(
    '',
    `3. WHAT YOU CAN COMPARE SIDE BY SIDE`,
    `   Open the Compare tab to view ${programText} across your shortlisted homes:`,
    `   • Monthly Housing Payment (PITIA) — P&I, property taxes/CFD, insurance, and HOA`,
    `   • Estimated Cash to Close — click any Closing Costs or Prepaids & Impounds figure for the itemized breakdown`,
    `   • Monthly Commute Time ("Time is Money") — combined round-trip hours per month`,
    '',
    `4. CONFIRM YOUR COMMUTE LOCATIONS`,
    commuteDetail
      ? `   Please open the Commutes tab to confirm the work address I entered — ${commuteDetail} — and add any other frequent stops (second workplace, schools, childcare, etc.) as needed.`
      : `   Please open the Commutes tab to confirm your work address and add any other frequent locations (second workplace, schools, childcare, etc.) as needed.`
  );

  if (missingEmailCoBorrowers.length > 0) {
    const names = missingEmailCoBorrowers.join(' & ');
    const pronoun = missingEmailCoBorrowers.length === 1 ? 'she/he' : 'they';
    sections.push(
      '',
      `5. ADDING ${names.toUpperCase()} TO THE PORTAL`,
      `   Please reply with ${names}'s email address so I can add access for ${names} as well${pronoun === 'they' ? '' : ''}.`
    );
  }

  sections.push(
    '',
    `Take a look when you have a few minutes and let me know what questions come up — we can also walk through the numbers together on a quick call.`,
    '',
    signature
  );

  const subject = `Your Insider HomeSearch Portal Is Ready${
    propCount > 0 ? ` (${propCount} ${propCount === 1 ? 'Property' : 'Properties'} to Compare)` : ''
  }`;

  return {
    to: invitedEmails.join(', '),
    subject,
    body: sections.join('\n'),
  };
}

export default function BuyerIntroEmailModal({
  workspace,
  financials,
  properties,
  liveBuyerEmails,
  senderEmail,
  onClose,
  onLogToCrm,
}: Props) {
  const initial = useMemo(
    () => buildIntroEmail(workspace, financials, properties, liveBuyerEmails, senderEmail),
    [workspace, financials, properties, liveBuyerEmails, senderEmail]
  );

  const [to, setTo] = useState(initial.to);
  const [subject, setSubject] = useState(initial.subject);
  const [body, setBody] = useState(initial.body);
  const [copiedBody, setCopiedBody] = useState(false);
  const [copiedSubject, setCopiedSubject] = useState(false);
  const [loggingCrm, setLoggingCrm] = useState(false);
  const [loggedCrm, setLoggedCrm] = useState(false);

  const handleCopyBody = async () => {
    await navigator.clipboard.writeText(body);
    setCopiedBody(true);
    window.setTimeout(() => setCopiedBody(false), 2500);
  };

  const handleCopySubject = async () => {
    await navigator.clipboard.writeText(subject);
    setCopiedSubject(true);
    window.setTimeout(() => setCopiedSubject(false), 2000);
  };

  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const mailtoUrl = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const handleLogInvite = async () => {
    if (!onLogToCrm) return;
    setLoggingCrm(true);
    try {
      await onLogToCrm(
        `[HomeSearch Portal Invite Sent to ${to || workspace.displayName}]\nSubject: ${subject}\nProperties included (${properties.length}): ${properties.map((p) => p.address).join(', ') || 'None yet'}`
      );
      setLoggedCrm(true);
    } finally {
      setLoggingCrm(false);
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        background: 'rgba(6,10,45,0.55)',
        display: 'grid',
        placeItems: 'center',
        padding: '1rem',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '720px',
          maxHeight: '90vh',
          overflowY: 'auto',
          background: '#fff',
          borderRadius: '16px',
          padding: '1.35rem',
          boxShadow: '0 24px 64px rgba(6,10,45,0.28)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#060A2D', display: 'flex', alignItems: 'center', gap: '7px' }}>
              <Mail size={19} color="#0468E9" /> Buyer Intro &amp; Portal Invite
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
              Pre-filled with {workspace.displayName}&apos;s login steps, {properties.length} shortlisted{' '}
              {properties.length === 1 ? 'home' : 'homes'}, and commute check. Edit anything before sending.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.65rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: '3px' }}>
              To
            </label>
            <input
              type="text"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              style={{
                width: '100%',
                padding: '0.5rem 0.7rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.86rem',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569' }}>Subject</label>
              <button
                type="button"
                onClick={handleCopySubject}
                style={{ background: 'none', border: 'none', padding: 0, color: '#0468E9', fontSize: '0.73rem', fontWeight: 600, cursor: 'pointer' }}
              >
                {copiedSubject ? '✓ Copied Subject' : 'Copy Subject'}
              </button>
            </div>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              style={{
                width: '100%',
                padding: '0.5rem 0.7rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.86rem',
                fontWeight: 600,
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: '3px' }}>
              Email Message (Editable)
            </label>
            <textarea
              rows={17}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              style={{
                width: '100%',
                padding: '0.7rem 0.85rem',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                fontSize: '0.84rem',
                lineHeight: 1.5,
                fontFamily: 'inherit',
                color: '#0f172a',
                boxSizing: 'border-box',
                resize: 'vertical',
              }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', paddingTop: '0.25rem' }}>
          <div>
            {onLogToCrm && workspace.crmContactId && (
              <button
                type="button"
                disabled={loggingCrm || loggedCrm}
                onClick={handleLogInvite}
                style={{
                  padding: '0.5rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: loggedCrm ? '#f0fdf4' : '#fff',
                  color: loggedCrm ? '#15803d' : '#334155',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  cursor: loggedCrm ? 'default' : 'pointer',
                }}
              >
                {loggedCrm ? '✓ Logged to CRM Notes' : loggingCrm ? 'Logging...' : '+ Log Invite to CRM Notes'}
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleCopyBody}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '0.55rem 0.95rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#fff',
                color: '#0f172a',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
              }}
            >
              {copiedBody ? <Check size={15} color="#16a34a" /> : <Copy size={15} />}
              {copiedBody ? 'Copied Message!' : 'Copy Email'}
            </button>
            <a
              href={mailtoUrl}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '0.55rem 0.9rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#f8fafc',
                color: '#334155',
                fontWeight: 600,
                fontSize: '0.82rem',
                textDecoration: 'none',
              }}
            >
              Mail App
            </a>
            <a
              href={gmailUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '0.55rem 1.05rem',
                borderRadius: '8px',
                border: 'none',
                background: '#0468E9',
                color: '#fff',
                fontWeight: 700,
                fontSize: '0.82rem',
                textDecoration: 'none',
              }}
            >
              <Mail size={15} /> Open in Gmail <ExternalLink size={12} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
