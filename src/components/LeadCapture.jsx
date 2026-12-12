"use client";
import React from 'react';
import TrustChips from './TrustChips';
import ScheduleCallForm from './ScheduleCallForm';
import './LeadCapture.css';

const LeadCapture = () => {
  return (
    <section className="lead-capture-section" id="contact">
      <div className="container lead-capture-container">
        <div className="lead-content">
          <h2>Let&apos;s Create Your Roadmap</h2>
          <p>
            Every financial journey is different. Let&apos;s start with a conversation about where you are today, where
            you want to go, and how the right mortgage strategy can help you get there.
          </p>
          <TrustChips placement="lead-capture" layout="row" />
        </div>

        <ScheduleCallForm
          source="LeadCapture"
          title="Let's Connect"
          scheduleHeading="Schedule a Conversation with David or Rakesh"
          scheduleSubtext="Let us know when it's convenient for you."
          theme="navy"
        />
      </div>
    </section>
  );
};

export default LeadCapture;
