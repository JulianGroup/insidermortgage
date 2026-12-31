'use client';

import React from 'react';
import { ExternalLink, MapPin, RefreshCw } from 'lucide-react';
import type { BuyerWorkspace, WorkspaceProperty } from '../../../lib/homebuyer-types';

interface Props {
  workspace: BuyerWorkspace;
  properties: WorkspaceProperty[];
  loading: boolean;
  warningText?: string;
  isLoanOfficer?: boolean;
  onRefresh: () => void;
}

export default function WorkspaceMapCard({
  workspace,
  properties,
  loading,
  warningText,
  isLoanOfficer,
  onRefresh,
}: Props) {
  const mapPreview = workspace.mapPreview;
  const hasLocations = properties.length > 0 || (workspace.commuteDestinations?.length || 0) > 0;
  if (!hasLocations) return null;

  const pins = mapPreview?.pins || [];

  return (
    <div className="hs-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#060A2D', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <MapPin size={17} color="#0468E9" /> Shortlisted Homes &amp; Commutes Map
          </h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
            <span style={{ color: '#0468E9', fontWeight: 700 }}>Blue pins (1, 2, 3)</span> = shortlisted homes ·{' '}
            <span style={{ color: '#d97706', fontWeight: 700 }}>Gold pins (A, B)</span> = commute stops
          </p>
        </div>

        <button
          type="button"
          className="hs-btn-outline"
          disabled={loading}
          onClick={onRefresh}
          style={{ padding: '0.38rem 0.72rem', fontSize: '0.76rem' }}
        >
          <RefreshCw size={13} /> {loading ? 'Updating Map & Photos...' : 'Refresh Map & Photos'}
        </button>
      </div>

      {warningText && isLoanOfficer && (
        <div
          style={{
            background: '#fffbeb',
            border: '1px solid #fcd34d',
            borderRadius: '9px',
            padding: '0.6rem 0.8rem',
            fontSize: '0.78rem',
            color: '#92400e',
          }}
        >
          <strong>Google Cloud API Key Note (LO Only):</strong> {warningText} Enable{' '}
          <strong>Street View Static API</strong> and <strong>Maps Static API</strong> on your{' '}
          <code>HomeSearch Commute Routes (Server)</code> key in Google Cloud Console, then click{' '}
          <strong>Refresh Map &amp; Photos</strong>.
        </div>
      )}

      {mapPreview?.imageDataUrl ? (
        <div
          style={{
            borderRadius: '12px',
            overflow: 'hidden',
            border: '1px solid #e2e8f0',
            background: '#f1f5f9',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={mapPreview.imageDataUrl}
            alt="Map of shortlisted homes and commute destinations"
            style={{ width: '100%', maxHeight: '380px', objectFit: 'cover', display: 'block' }}
          />
        </div>
      ) : (
        <div
          style={{
            borderRadius: '12px',
            border: '1px dashed #cbd5e1',
            background: '#f8fafc',
            padding: '1.75rem 1rem',
            textAlign: 'center',
            fontSize: '0.82rem',
            color: '#64748b',
          }}
        >
          {loading
            ? 'Loading Google Map & Street View photos...'
            : 'Click "Refresh Map & Photos" above to plot your homes and commute destinations on Google Maps.'}
        </div>
      )}

      {pins.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
          {pins.map((pin) => {
            const isHome = pin.kind === 'property';
            const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pin.address)}`;
            return (
              <a
                key={`${pin.kind}_${pin.refId}`}
                href={gmapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '0.35rem 0.65rem',
                  borderRadius: '999px',
                  border: `1px solid ${isHome ? '#bfdbfe' : '#fde68a'}`,
                  background: isHome ? '#eff6ff' : '#fffbeb',
                  color: '#0f172a',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
                title={`Open ${pin.address} in Google Maps`}
              >
                <span
                  style={{
                    width: '19px',
                    height: '19px',
                    borderRadius: '999px',
                    background: isHome ? '#0468E9' : '#d97706',
                    color: '#fff',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    display: 'inline-grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  {pin.label}
                </span>
                <span>{pin.title}</span>
                {pin.subtitle && (
                  <span style={{ color: '#64748b', fontWeight: 500 }}>· {pin.subtitle}</span>
                )}
                <ExternalLink size={11} color="#64748b" />
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
