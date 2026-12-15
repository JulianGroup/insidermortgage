"use client";
import React, { useState, useRef } from 'react';
import { submitConsultationLead } from '../lib/submitLead';
import './LeadCapture.css';

// Format digits into (XXX) XXX-XXXX
function formatUsPhoneInput(value) {
  const digits = value.replace(/\D/g, '');
  const normalized = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  const trimmed = normalized.slice(0, 10);
  if (trimmed.length === 0) return '';
  if (trimmed.length < 4) return `(${trimmed}`;
  if (trimmed.length < 7) return `(${trimmed.slice(0, 3)}) ${trimmed.slice(3)}`;
  return `(${trimmed.slice(0, 3)}) ${trimmed.slice(3, 6)}-${trimmed.slice(6, 10)}`;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
}

function isValidUsPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  const normalized = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  return /^[2-9]\d{9}$/.test(normalized);
}

const PREFERRED_DAY_OPTIONS = [
  { short: 'Mon', full: 'Monday' },
  { short: 'Tue', full: 'Tuesday' },
  { short: 'Wed', full: 'Wednesday' },
  { short: 'Thu', full: 'Thursday' },
  { short: 'Fri', full: 'Friday' },
  { short: 'Sat', full: 'Saturday' }
];

const TIME_OPTIONS = [
  '9 AM–12 PM',
  '12 PM–4 PM',
  '4 PM–6 PM'
];

const LOAN_GOAL_OPTIONS = [
  'Purchase a Home',
  'Lower Rate Refi',
  'Cash-Out Refi',
  'HELOC / Fixed 2nd'
];

const ABOUT_YOU_OPTIONS = [
  'First-Time Buyer',
  'Self-Employed',
  'Investor',
  'Retiree'
];

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  referralAndNotes: '',
  bringsYouHere: [],
  otherSelected: false,
  otherReason: '',
  preferredDays: [],
  preferredTimes: [],
  smsConsent: false
};

const EMPTY_ERRORS = { name: '', email: '', phone: '' };

/**
 * Shared "Schedule a Call" consultation form used on every page of the site.
 * Saves the lead to Firestore and emails it to rjain@insidermtg.com and
 * dsider@insidermtg.com via submitConsultationLead(). The page the visitor
 * was on is detected automatically from the URL.
 */
const ScheduleCallForm = ({
  source = 'Schedule a Call Form',
  title = "Let's Connect",
  scheduleHeading = "Schedule a Conversation with David\u00A0or\u00A0Rakesh",
  scheduleSubtext = '',
  theme = 'navy'
}) => {
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState(EMPTY_ERRORS);
  const [showContactSection, setShowContactSection] = useState(false);
  const [status, setStatus] = useState(null); // 'submitting', 'success', 'error'

  const isNavy = theme === 'navy';
  const isAsap = formData.preferredDays.length === 1 && formData.preferredDays[0] === 'ASAP';
  const isAnyDay = formData.preferredDays.length === 0;
  const isAnyTime = !isAsap && formData.preferredTimes.length === 0;

  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const phoneRef = useRef(null);

  const handleToggleReason = (reason) => {
    setFormData((prev) => {
      const exists = prev.bringsYouHere.includes(reason);
      return {
        ...prev,
        bringsYouHere: exists
          ? prev.bringsYouHere.filter((r) => r !== reason)
          : [...prev.bringsYouHere, reason]
      };
    });
  };

  const handleToggleOther = () => {
    setFormData((prev) => ({
      ...prev,
      otherSelected: !prev.otherSelected,
      otherReason: prev.otherSelected ? '' : prev.otherReason
    }));
  };

  const handleSelectAnyDay = () => {
    setFormData((prev) => ({
      ...prev,
      preferredDays: [],
      preferredTimes: prev.preferredTimes.filter((t) => t !== 'ASAP')
    }));
  };

  const handleSelectAsap = () => {
    setFormData((prev) => ({
      ...prev,
      preferredDays: ['ASAP'],
      preferredTimes: ['ASAP']
    }));
    setShowContactSection(true);
    setTimeout(() => {
      nameRef.current?.focus();
    }, 100);
  };

  const handleDayToggle = (fullDay) => {
    setFormData((prev) => {
      const cleanedDays = prev.preferredDays.filter((d) => d !== 'ASAP');
      const cleanedTimes = prev.preferredTimes.filter((t) => t !== 'ASAP');
      const exists = cleanedDays.includes(fullDay);
      const nextDays = exists
        ? cleanedDays.filter((d) => d !== fullDay)
        : [...cleanedDays, fullDay];
      nextDays.sort(
        (a, b) =>
          PREFERRED_DAY_OPTIONS.findIndex((d) => d.full === a) -
          PREFERRED_DAY_OPTIONS.findIndex((d) => d.full === b)
      );
      if (nextDays.length === PREFERRED_DAY_OPTIONS.length) {
        return { ...prev, preferredDays: [], preferredTimes: cleanedTimes };
      }
      return { ...prev, preferredDays: nextDays, preferredTimes: cleanedTimes };
    });
  };

  const handleSelectAnyTime = () => {
    setFormData((prev) => ({ ...prev, preferredTimes: [] }));
  };

  const handleTimeToggle = (time) => {
    setFormData((prev) => {
      const exists = prev.preferredTimes.includes(time);
      const nextTimes = exists
        ? prev.preferredTimes.filter((t) => t !== time)
        : [...prev.preferredTimes, time];
      nextTimes.sort((a, b) => TIME_OPTIONS.indexOf(a) - TIME_OPTIONS.indexOf(b));
      if (nextTimes.length === TIME_OPTIONS.length) {
        return { ...prev, preferredTimes: [] };
      }
      return { ...prev, preferredTimes: nextTimes };
    });
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    const nextValue =
      type === 'checkbox'
        ? checked
        : name === 'phone'
        ? formatUsPhoneInput(value)
        : value;

    setFormData((prev) => ({ ...prev, [name]: nextValue }));

    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validateContactFields = () => {
    const errors = { ...EMPTY_ERRORS };

    if (!formData.name.trim()) {
      errors.name = 'Please enter your full name.';
    }

    if (!formData.email.trim()) {
      errors.email = 'Please enter your email address.';
    } else if (!isValidEmail(formData.email)) {
      errors.email = 'Please enter a valid email address (e.g., you@example.com).';
    }

    if (!formData.phone.trim()) {
      errors.phone = 'Please enter a 10-digit US phone number.';
    } else if (!isValidUsPhone(formData.phone)) {
      errors.phone = 'Please enter a valid 10-digit US phone number, e.g., (555) 123-4567.';
    }

    setFieldErrors(errors);

    if (errors.name) {
      nameRef.current?.focus();
      return false;
    }
    if (errors.email) {
      emailRef.current?.focus();
      return false;
    }
    if (errors.phone) {
      phoneRef.current?.focus();
      return false;
    }

    return true;
  };

  const handleOpenContactDetails = () => {
    setShowContactSection(true);
    setTimeout(() => {
      nameRef.current?.focus();
    }, 100);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateContactFields()) {
      return;
    }

    setStatus('submitting');

    try {
      const selectedReasons = [...formData.bringsYouHere];
      if (formData.otherSelected) {
        const trimmedOther = formData.otherReason.trim();
        selectedReasons.push(trimmedOther ? `Other: ${trimmedOther}` : 'Other');
      }
      const combinedCategory = selectedReasons.join(', ');

      const payload = {
        ...formData,
        category: combinedCategory,
        preferredDays: isAsap
          ? ['ASAP']
          : formData.preferredDays.length > 0
          ? formData.preferredDays
          : ['Any Day'],
        preferredTime: isAsap
          ? 'ASAP'
          : formData.preferredTimes.length > 0
          ? formData.preferredTimes.join(', ')
          : "I'm flexible"
      };
      await submitConsultationLead(payload, source);

      setStatus('success');
      setFormData(EMPTY_FORM);
      setFieldErrors(EMPTY_ERRORS);
      setShowContactSection(false);
    } catch (error) {
      console.error('Submission Error:', error);
      setStatus('error');
    }
  };

  return (
    <div className={`consult-mockup-card ${isNavy ? 'consult-mockup-card--navy' : ''}`}>
      {isNavy ? (
        <div className="consult-navy-header">
          <div className="consult-navy-kicker">
            <span className="consult-navy-rule" aria-hidden="true" />
            <span>{title}</span>
            <span className="consult-navy-rule" aria-hidden="true" />
          </div>
          <h3 className="consult-navy-heading">{scheduleHeading}</h3>
          {scheduleSubtext && <p className="consult-navy-subtext">{scheduleSubtext}</p>}
        </div>
      ) : (
        <>
          <h3 className="consult-card-title">{title}</h3>
          <h4 className="consult-schedule-heading">{scheduleHeading}</h4>
          {scheduleSubtext && <p className="consult-schedule-subtext">{scheduleSubtext}</p>}
        </>
      )}

      <form onSubmit={handleSubmit} className="consult-mockup-form" noValidate>
        {/* STEP 1: PREFERRED DAY & TIME PILLS */}
        <div className="consult-pill-group">
          <div className="consult-pill-group-header">
            <span className="consult-radio-group-title">Preferred day(s)</span>
            <span className="consult-pill-hint">&middot; Select one or more</span>
          </div>
          <div className="consult-pills-wrap" role="group" aria-label="Preferred days">
            <button
              type="button"
              onClick={handleSelectAnyDay}
              aria-pressed={isAnyDay}
              className={`consult-choice-pill ${isAnyDay ? 'is-selected' : ''}`}
            >
              {isAnyDay ? '✓ ' : ''}Any Day
            </button>
            <button
              type="button"
              onClick={handleSelectAsap}
              aria-pressed={isAsap}
              className={`consult-choice-pill ${isAsap ? 'is-selected' : ''}`}
            >
              {isAsap ? '✓ ' : ''}ASAP
            </button>
            {PREFERRED_DAY_OPTIONS.map((day) => {
              const selected = !isAnyDay && !isAsap && formData.preferredDays.includes(day.full);
              return (
                <button
                  key={day.full}
                  type="button"
                  onClick={() => handleDayToggle(day.full)}
                  aria-pressed={selected}
                  aria-label={day.full}
                  className={`consult-choice-pill ${selected ? 'is-selected' : ''}`}
                >
                  {selected ? '✓ ' : ''}
                  {day.short}
                </button>
              );
            })}
          </div>
        </div>

        {!isAsap && (
          <>
            <div className="consult-pill-divider" aria-hidden="true" />

            <div className="consult-pill-group">
              <div className="consult-pill-group-header">
                <span className="consult-radio-group-title">Preferred time (Pacific Time)</span>
                <span className="consult-pill-hint">&middot; Select one or more</span>
              </div>
              <div className="consult-pills-wrap" role="group" aria-label="Preferred times">
                <button
                  type="button"
                  onClick={handleSelectAnyTime}
                  aria-pressed={isAnyTime}
                  className={`consult-choice-pill ${isAnyTime ? 'is-selected' : ''}`}
                >
                  {isAnyTime ? '✓ ' : ''}I&apos;m flexible
                </button>
                {TIME_OPTIONS.map((time) => {
                  const selected = !isAnyTime && formData.preferredTimes.includes(time);
                  return (
                    <button
                      key={time}
                      type="button"
                      onClick={() => handleTimeToggle(time)}
                      aria-pressed={selected}
                      className={`consult-choice-pill ${selected ? 'is-selected' : ''}`}
                    >
                      {selected ? '✓ ' : ''}
                      {time}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={isNavy ? 'consult-cta-wrap' : ''}>
              <button
                type="button"
                className={isNavy ? 'consult-gold-pill-btn' : 'consult-dark-pill-btn'}
                onClick={handleOpenContactDetails}
              >
                Schedule Call
              </button>
            </div>
          </>
        )}

        {/* STEP 2: CONTACT DETAILS (OPENS WHEN SCHEDULE TIME IS PRESSED) */}
        {showContactSection && (
          <div className="consult-schedule-drawer">
            <p className="consult-card-subtitle" style={{ margin: '0 0 0.25rem 0' }}>
              Tell us a little about yourself, and we&apos;ll help you take the next step.
            </p>

            <div className="consult-field-group">
              <label className="consult-label">Full Name</label>
              <input
                ref={nameRef}
                type="text"
                name="name"
                className={`consult-pill-input ${fieldErrors.name ? 'consult-input-error' : ''}`}
                required
                value={formData.name}
                onChange={handleChange}
                placeholder="Your full name"
              />
              {fieldErrors.name && <span className="consult-error-text">{fieldErrors.name}</span>}
            </div>

            <div className="consult-field-group">
              <label className="consult-label">Email Address</label>
              <input
                ref={emailRef}
                type="email"
                name="email"
                className={`consult-pill-input ${fieldErrors.email ? 'consult-input-error' : ''}`}
                required
                value={formData.email}
                onChange={handleChange}
                placeholder="you@example.com"
              />
              {fieldErrors.email && <span className="consult-error-text">{fieldErrors.email}</span>}
            </div>

            <div className="consult-field-group">
              <label className="consult-label">Phone Number</label>
              <input
                ref={phoneRef}
                type="tel"
                name="phone"
                className={`consult-pill-input ${fieldErrors.phone ? 'consult-input-error' : ''}`}
                required
                value={formData.phone}
                onChange={handleChange}
                placeholder="(555) 123-4567"
              />
              {fieldErrors.phone ? (
                <span className="consult-error-text">{fieldErrors.phone}</span>
              ) : (
                <span className="consult-helper-text">
                  We&apos;ll use this to follow up on your consultation request.
                </span>
              )}
            </div>

            <div className="consult-brings-section">
              <div className="consult-pill-group-header" style={{ marginBottom: '0.5rem' }}>
                <span className="consult-label" style={{ margin: 0 }}>
                  What brings you here?
                </span>
                <span className="consult-pill-hint">&middot; Select one or more</span>
              </div>

              <div className="consult-brings-subgroups">
                <div>
                  <div className="consult-sub-micro-label">Loan Goal</div>
                  <div className="consult-pills-wrap" role="group" aria-label="Loan Goal">
                    {LOAN_GOAL_OPTIONS.map((opt) => {
                      const selected = formData.bringsYouHere.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handleToggleReason(opt)}
                          aria-pressed={selected}
                          className={`consult-choice-pill ${selected ? 'is-selected' : ''}`}
                        >
                          {selected ? '✓ ' : ''}
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="consult-sub-micro-label">About You</div>
                  <div className="consult-pills-wrap" role="group" aria-label="About You">
                    {ABOUT_YOU_OPTIONS.map((opt) => {
                      const selected = formData.bringsYouHere.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handleToggleReason(opt)}
                          aria-pressed={selected}
                          className={`consult-choice-pill ${selected ? 'is-selected' : ''}`}
                        >
                          {selected ? '✓ ' : ''}
                          {opt}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={handleToggleOther}
                      aria-pressed={formData.otherSelected}
                      className={`consult-choice-pill ${formData.otherSelected ? 'is-selected' : ''}`}
                    >
                      {formData.otherSelected ? '✓ ' : ''}Other
                    </button>
                  </div>
                </div>

                {formData.otherSelected && (
                  <input
                    type="text"
                    name="otherReason"
                    className="consult-pill-input"
                    value={formData.otherReason}
                    onChange={handleChange}
                    placeholder="Tell us what brings you here..."
                  />
                )}
              </div>
            </div>

            <div className="consult-field-group">
              <label className="consult-label">
                Who referred you, and anything you&apos;d like us to know?
              </label>
              <textarea
                name="referralAndNotes"
                rows={2}
                className="consult-pill-textarea"
                value={formData.referralAndNotes}
                onChange={handleChange}
                placeholder="e.g., Referred by my CPA / looking to buy in the next 3 months..."
              />
            </div>

            <div className="consult-sms-consent">
              <label className="consult-sms-label">
                <input
                  type="checkbox"
                  name="smsConsent"
                  checked={formData.smsConsent}
                  onChange={handleChange}
                />
                <strong>Yes, you may text me.</strong>
              </label>
              <p className="consult-sms-disclaimer">
                I agree to receive text messages from Insider Mortgage about my consultation
                request and scheduling. Consent is not a condition of purchasing services.
                Message frequency varies. Message and data rates may apply. Reply STOP to opt
                out.
              </p>
            </div>

            <button
              type="submit"
              className={`${isNavy ? 'consult-gold-pill-btn' : 'consult-dark-pill-btn'} consult-final-submit`}
              disabled={status === 'submitting'}
            >
              {status === 'submitting' ? 'Sending...' : isAsap ? 'Request an ASAP Call' : 'Request a Call'}
            </button>
          </div>
        )}

        {status === 'success' && (
          <div className="form-status status-success">
            Thank you! Your consultation request has been received. We will be in touch shortly.
          </div>
        )}
        {status === 'error' && (
          <div className="form-status status-error">
            There was an error sending your request. Please try again later.
          </div>
        )}
      </form>
    </div>
  );
};

export default ScheduleCallForm;
