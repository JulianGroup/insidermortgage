'use client';

import React from 'react';
import type { WeekdayKey } from '../../../lib/homebuyer-types';
import { ALL_WEEKDAYS } from '../../../lib/homebuyer-engine';

interface Props {
  value: WeekdayKey[];
  onChange: (next: WeekdayKey[]) => void;
  compact?: boolean;
}

/**
 * Interactive Mon–Sun day-of-week selector pills for accurate per-day Google Routes traffic.
 * Always keeps at least 1 day selected so commute totals remain meaningful.
 */
export default function WeekdaySelector({ value, onChange, compact }: Props) {
  const selected = new Set<WeekdayKey>(value);

  const toggle = (key: WeekdayKey) => {
    const nextSet = new Set(selected);
    if (nextSet.has(key)) {
      if (nextSet.size <= 1) return; // Require at least 1 day
      nextSet.delete(key);
    } else {
      nextSet.add(key);
    }
    const ordered = ALL_WEEKDAYS.map((w) => w.key).filter((k) => nextSet.has(k));
    onChange(ordered);
  };

  return (
    <div style={{ display: 'inline-flex', gap: compact ? '3px' : '4px', flexWrap: 'wrap' }}>
      {ALL_WEEKDAYS.map((day) => {
        const active = selected.has(day.key);
        return (
          <button
            key={day.key}
            type="button"
            onClick={() => toggle(day.key)}
            aria-pressed={active}
            title={day.label}
            style={{
              minWidth: compact ? '26px' : '30px',
              height: compact ? '28px' : '32px',
              padding: compact ? '0 4px' : '0 6px',
              borderRadius: '7px',
              border: active ? '1.5px solid #0468E9' : '1px solid #cbd5e1',
              background: active ? '#0468E9' : '#ffffff',
              color: active ? '#ffffff' : '#475569',
              fontSize: compact ? '0.7rem' : '0.74rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-grid',
              placeItems: 'center',
            }}
          >
            {day.short}
          </button>
        );
      })}
    </div>
  );
}
