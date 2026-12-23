'use client';

import React from 'react';
import { NumericFormat } from 'react-number-format';
import { UnitInput } from '../../../lib/financial-engine';
import { normalizeListingUrl, getListingSourceLabel } from './listingUrl';

interface DynamicUnitScheduleProps {
  propertyAddress: string;
  onAddressChange: (address: string) => void;
  listingUrl?: string;
  onListingUrlChange?: (url: string) => void;
  propertyNotes?: string;
  onPropertyNotesChange?: (notes: string) => void;
  unitCount: 1 | 2 | 3 | 4;
  onUnitCountChange: (count: 1 | 2 | 3 | 4) => void;
  units: UnitInput[];
  onUnitChange: (index: number, updated: Partial<UnitInput>) => void;
  totalMonthlyRent: number;
  isCuratedDeal?: boolean;
  onResetCuratedDeal?: () => void;
  onClearProperty?: () => void;
  onSaveScenario?: () => void;
  saveFeedback?: boolean;
}

const UNIT_OPTIONS: Array<{ count: 1 | 2 | 3 | 4; title: string }> = [
  { count: 1, title: '1 Unit' },
  { count: 2, title: '2 Units' },
  { count: 3, title: '3 Units' },
  { count: 4, title: '4 Units' },
];

const currencyFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

export default function DynamicUnitSchedule({
  propertyAddress,
  onAddressChange,
  listingUrl = '',
  onListingUrlChange,
  propertyNotes = '',
  onPropertyNotesChange,
  unitCount,
  onUnitCountChange,
  units,
  onUnitChange,
  totalMonthlyRent,
  isCuratedDeal = false,
  onResetCuratedDeal,
  onClearProperty,
  onSaveScenario,
  saveFeedback = false,
}: DynamicUnitScheduleProps) {
  const safeListingUrl = normalizeListingUrl(listingUrl);
  const listingSourceLabel = getListingSourceLabel(listingUrl);
  const [isEditingListingUrl, setIsEditingListingUrl] = React.useState(false);
  const [listingUrlError, setListingUrlError] = React.useState(false);
  const listingInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (isEditingListingUrl) {
      listingInputRef.current?.focus();
    }
  }, [isEditingListingUrl]);

  const handleCloseListingEditor = () => {
    if (listingUrl.trim() !== '' && !safeListingUrl) {
      setListingUrlError(true);
      listingInputRef.current?.focus();
      return;
    }
    setListingUrlError(false);
    setIsEditingListingUrl(false);
  };
  return (
    <div className="ra-card">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.5rem',
          marginBottom: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              backgroundColor: '#060A2D',
              color: '#EFB51E',
              fontWeight: 700,
              fontSize: '0.85rem',
              flexShrink: 0,
            }}
          >
            1
          </span>
          <h2 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#060A2D', margin: 0 }}>
            Property Details &amp; Unit Rents
          </h2>
          {isCuratedDeal && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                fontSize: '0.72rem',
                fontWeight: 800,
                padding: '0.2rem 0.6rem',
                borderRadius: '999px',
                backgroundColor: '#FEF3C7',
                color: '#92400E',
                border: '1px solid #F59E0B',
                letterSpacing: '0.02em',
                whiteSpace: 'nowrap',
              }}
            >
              ★ Curated Deal
            </span>
          )}
        </div>

        <div
          className="no-print"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
            width: '100%',
            marginTop: '0.35rem',
          }}
        >
          {onSaveScenario && (
            <button
              type="button"
              onClick={onSaveScenario}
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                padding: '0.3rem 0.72rem',
                borderRadius: '999px',
                backgroundColor: saveFeedback ? '#15803D' : '#DCFCE7',
                color: saveFeedback ? '#FFFFFF' : '#166534',
                border: saveFeedback ? '1px solid #15803D' : '1px solid #86EFAC',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
              title="Save this property scenario on your device"
            >
              {saveFeedback ? '✓ Saved!' : '💾 Save Scenario'}
            </button>
          )}

          <div
            style={{
              marginLeft: 'auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              flexWrap: 'wrap',
            }}
          >
            {isCuratedDeal && onResetCuratedDeal ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingListingUrl(false);
                    setListingUrlError(false);
                    onResetCuratedDeal();
                  }}
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    padding: '0.3rem 0.72rem',
                    borderRadius: '999px',
                    backgroundColor: '#FEF3C7',
                    color: '#92400E',
                    border: '1px solid #F59E0B',
                    cursor: 'pointer',
                  }}
                  title="Restore all inputs back to this Curated Deal's original numbers"
                >
                  ↺ Reset Inputs
                </button>
                {onClearProperty && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditingListingUrl(false);
                      setListingUrlError(false);
                      onClearProperty();
                    }}
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      padding: '0.3rem 0.72rem',
                      borderRadius: '999px',
                      backgroundColor: '#FEE2E2',
                      color: '#B91C1C',
                      border: '1px solid #FECACA',
                      cursor: 'pointer',
                    }}
                    title="Clear all inputs to start a brand-new blank property"
                  >
                    ✕ Clear Blank
                  </button>
                )}
              </>
            ) : (
              onClearProperty && (
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingListingUrl(false);
                    setListingUrlError(false);
                    onClearProperty();
                  }}
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    padding: '0.3rem 0.72rem',
                    borderRadius: '999px',
                    backgroundColor: '#FEE2E2',
                    color: '#B91C1C',
                    border: '1px solid #FECACA',
                    cursor: 'pointer',
                  }}
                  title="Reset all inputs to a blank scenario"
                >
                  ✕ Reset Inputs
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {saveFeedback && (
        <div
          role="status"
          className="no-print"
          style={{
            marginBottom: '1rem',
            padding: '0.7rem 0.9rem',
            backgroundColor: '#F0FDF4',
            border: '1px solid #86EFAC',
            borderLeft: '4px solid #16A34A',
            borderRadius: '8px',
            fontSize: '0.84rem',
            lineHeight: 1.5,
            color: '#14532D',
          }}
        >
          🔒 <strong>Saved.</strong> Your saved scenarios stay privately in your browser on this device. To share or back up your scenario, use the <strong>Email Scenarios</strong> option.
        </div>
      )}

      {/* Property Address */}
      <div style={{ marginBottom: '0.75rem' }}>
        <label
          htmlFor="ra-property-address"
          style={{
            display: 'block',
            fontSize: '0.84rem',
            fontWeight: 600,
            color: '#334155',
            marginBottom: '0.3rem',
          }}
        >
          Subject Property Address
        </label>
        <input
          id="ra-property-address"
          type="text"
          className="ra-input"
          value={propertyAddress}
          onChange={(e) => onAddressChange(e.target.value)}
          placeholder="Enter property address (e.g. 123 Main St, San Diego, CA)"
        />
      </div>

      {/* Listing Link (Optional — Collapsible) */}
      {onListingUrlChange && (
        <div style={{ marginBottom: '0.75rem' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
              flexWrap: 'wrap',
            }}
          >
            <label
              htmlFor={isEditingListingUrl ? 'ra-listing-url' : undefined}
              style={{
                fontSize: '0.84rem',
                fontWeight: 600,
                color: '#334155',
              }}
            >
              Property Listing Link
              {!safeListingUrl && !isEditingListingUrl && (
                <>
                  {' '}
                  <span style={{ fontWeight: 400, color: '#64748B' }}>(Optional)</span>
                </>
              )}
            </label>

            <div
              className="no-print"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}
            >
              {isEditingListingUrl ? (
                <>
                  {listingUrl.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onListingUrlChange('');
                        setListingUrlError(false);
                        setIsEditingListingUrl(false);
                      }}
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        color: '#B91C1C',
                        backgroundColor: '#FEF2F2',
                        border: '1px solid #FECACA',
                        borderRadius: '999px',
                        padding: '0.16rem 0.58rem',
                        cursor: 'pointer',
                      }}
                    >
                      Remove
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCloseListingEditor}
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      color: '#FFFFFF',
                      backgroundColor: '#060A2D',
                      border: '1px solid #060A2D',
                      borderRadius: '999px',
                      padding: '0.16rem 0.65rem',
                      cursor: 'pointer',
                    }}
                  >
                    Done
                  </button>
                </>
              ) : safeListingUrl ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setListingUrlError(false);
                      setIsEditingListingUrl(true);
                    }}
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      color: '#334155',
                      backgroundColor: '#F1F5F9',
                      border: '1px solid #CBD5E1',
                      borderRadius: '999px',
                      padding: '0.16rem 0.58rem',
                      cursor: 'pointer',
                    }}
                  >
                    Edit
                  </button>
                  <a
                    href={safeListingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      color: '#0468E9',
                      backgroundColor: '#EFF6FF',
                      border: '1px solid #BFDBFE',
                      borderRadius: '999px',
                      padding: '0.16rem 0.6rem',
                      textDecoration: 'none',
                    }}
                  >
                    {listingSourceLabel === 'Listing'
                      ? 'View Listing ↗'
                      : `View on ${listingSourceLabel} ↗`}
                  </a>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setListingUrlError(false);
                    setIsEditingListingUrl(true);
                  }}
                  style={{
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    color: '#0468E9',
                    backgroundColor: '#EFF6FF',
                    border: '1px solid #BFDBFE',
                    borderRadius: '999px',
                    padding: '0.16rem 0.62rem',
                    cursor: 'pointer',
                  }}
                >
                  + Add Link
                </button>
              )}
            </div>
          </div>

          {(isEditingListingUrl || (listingUrl.trim() !== '' && !safeListingUrl)) && (
            <div style={{ marginTop: '0.35rem' }}>
              <input
                ref={listingInputRef}
                id="ra-listing-url"
                type="url"
                className="ra-input"
                value={listingUrl}
                onChange={(e) => {
                  setListingUrlError(false);
                  onListingUrlChange(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCloseListingEditor();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    if (listingUrl.trim() === '' || safeListingUrl) {
                      setListingUrlError(false);
                      setIsEditingListingUrl(false);
                    }
                  }
                }}
                placeholder="Paste Zillow, Redfin, LoopNet, Realtor.com, or agent listing URL"
              />
              {listingUrlError && (
                <div style={{ fontSize: '0.74rem', color: '#B91C1C', marginTop: '0.25rem' }}>
                  Please enter a valid web link (e.g. zillow.com/...) or click Remove.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Property Notes (Optional) */}
      {onPropertyNotesChange && (
        <div style={{ marginBottom: '0.8rem' }}>
          <label
            htmlFor="ra-property-notes"
            style={{
              display: 'block',
              fontSize: '0.84rem',
              fontWeight: 600,
              color: '#334155',
              marginBottom: '0.3rem',
            }}
          >
            Property Notes{' '}
            <span style={{ fontWeight: 400, color: '#64748B' }}>(Optional)</span>
          </label>
          <textarea
            id="ra-property-notes"
            rows={2}
            className="ra-input"
            style={{
              resize: 'vertical',
              minHeight: '54px',
              padding: '0.5rem 0.75rem',
              fontSize: '0.86rem',
              lineHeight: 1.4,
            }}
            value={propertyNotes}
            onChange={(e) => onPropertyNotesChange(e.target.value)}
            placeholder="e.g. Roof 2022, seller credit $10k, ADU potential, needs paint..."
          />
        </div>
      )}

      {/* Inline Property Type + Segmented 1-4 Unit Toggle */}
      <div className="ra-property-type-row">
        <label
          style={{
            fontSize: '0.84rem',
            fontWeight: 600,
            color: '#334155',
            whiteSpace: 'nowrap',
            margin: 0,
          }}
        >
          Property Type
        </label>
        <div className="ra-segment-group" role="radiogroup" aria-label="Property Unit Count">
          {UNIT_OPTIONS.map((opt) => {
            const active = unitCount === opt.count;
            return (
              <button
                key={opt.count}
                type="button"
                role="radio"
                aria-checked={active}
                className={`ra-segment-btn ${active ? 'active' : ''}`}
                onClick={() => onUnitCountChange(opt.count)}
              >
                {opt.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dynamic Unit Rent Schedule Rows */}
      <div
        style={{
          backgroundColor: '#F8FAFC',
          border: '1px solid #E2E8F0',
          borderRadius: '12px',
          padding: '1rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.35rem',
            marginBottom: '0.75rem',
          }}
        >
          <span
            style={{
              fontSize: '0.76rem',
              fontWeight: 700,
              color: '#475569',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            Unit Rent Schedule ({unitCount} {unitCount === 1 ? 'Unit' : 'Units'})
          </span>
          <span style={{ fontSize: '0.74rem', color: '#64748B' }}>
            Values preserved when switching unit count
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {units.slice(0, unitCount).map((unit, idx) => (
            <div
              key={unit.id || `unit-${idx + 1}`}
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1.35fr) minmax(0, 1fr)',
                gap: '0.65rem',
                alignItems: 'end',
                backgroundColor: '#FFFFFF',
                padding: '0.65rem 0.75rem',
                borderRadius: '10px',
                border: '1px solid #E2E8F0',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: '#060A2D',
                    marginBottom: '0.2rem',
                  }}
                >
                  {idx === 0 ? 'Unit 1 (Primary)' : `Unit ${idx + 1}`} Description
                </label>
                <input
                  type="text"
                  className="ra-input"
                  style={{ padding: '0.45rem 0.65rem', fontSize: '0.86rem' }}
                  value={unit.label}
                  onChange={(e) => onUnitChange(idx, { label: e.target.value })}
                  placeholder={idx === 0 ? 'e.g. 3 Bed / 2 Bath Main' : `Unit ${idx + 1} Config`}
                />
              </div>

              <div style={{ minWidth: 0 }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: '#060A2D',
                    marginBottom: '0.2rem',
                  }}
                >
                  Expected Rent ($/mo)
                </label>
                <NumericFormat
                  thousandSeparator=","
                  decimalScale={0}
                  allowNegative={false}
                  prefix="$"
                  className="ra-input"
                  style={{
                    padding: '0.45rem 0.65rem',
                    fontSize: '0.92rem',
                    fontWeight: 700,
                  }}
                  value={unit.monthlyRent === 0 ? '' : unit.monthlyRent}
                  onValueChange={(values) =>
                    onUnitChange(idx, {
                      monthlyRent: Math.max(0, Number(values.floatValue) || 0),
                    })
                  }
                  placeholder="$0"
                />
              </div>
            </div>
          ))}
        </div>

        {/* Total Scheduled Gross Rent Banner */}
        <div
          style={{
            marginTop: '0.9rem',
            paddingTop: '0.75rem',
            borderTop: '1px dashed #CBD5E1',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#060A2D' }}>
              Total Scheduled Gross Rent
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
              Annual Gross Scheduled Rent (GSR): {currencyFmt.format(totalMonthlyRent * 12)}/yr
            </div>
          </div>
          <div
            style={{
              fontSize: '1.25rem',
              fontWeight: 800,
              color: '#060A2D',
              backgroundColor: 'rgba(239, 181, 30, 0.2)',
              border: '1px solid rgba(239, 181, 30, 0.5)',
              padding: '0.35rem 0.85rem',
              borderRadius: '10px',
            }}
          >
            {currencyFmt.format(totalMonthlyRent)}{' '}
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#475569' }}>/mo</span>
          </div>
        </div>
      </div>
    </div>
  );
}
