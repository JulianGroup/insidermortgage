"use client";
import React from 'react';
import HeroV6 from '../components/HeroV6';
import Solutions from '../components/Solutions';
import InteractiveToolsStrip from '../components/InteractiveToolsStrip';
import Testimonials from '../components/Testimonials';
import LeadCapture from '../components/LeadCapture';

const HomeV6 = () => {
  return (
    <main>
      <HeroV6 />
      <Solutions />
      <InteractiveToolsStrip />
      <Testimonials />
      <LeadCapture />
    </main>
  );
};

export default HomeV6;
