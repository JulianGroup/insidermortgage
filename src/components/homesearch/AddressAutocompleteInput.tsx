'use client';

import React, { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';

export interface ParsedAddressSelection {
  fullLabel: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  lat?: number;
  lng?: number;
}

const US_STATE_TO_ABBR: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA',
  colorado: 'CO', connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA',
  hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA',
  kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD',
  massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO',
  montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND',
  ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI',
  'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT',
  vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV',
  wisconsin: 'WI', wyoming: 'WY', 'district of columbia': 'DC',
};

interface Props {
  value: string;
  placeholder?: string;
  required?: boolean;
  className?: string;
  style?: React.CSSProperties;
  onChangeText: (text: string) => void;
  onSelectAddress: (addr: ParsedAddressSelection) => void;
}

/**
 * Assisted US street address autocomplete (biased toward Southern California,
 * supports all 50 states, zero client API key exposure).
 */
export default function AddressAutocompleteInput({
  value,
  placeholder = 'Start typing street address...',
  required,
  className,
  style,
  onChangeText,
  onSelectAddress,
}: Props) {
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<ParsedAddressSelection[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = (value || '').trim();
    if (!focused || q.length < 4) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lang=en&lat=32.7157&lon=-117.1611`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) {
          setSuggestions([]);
          return;
        }
        const data = (await res.json()) as {
          features?: Array<{
            geometry?: {
              coordinates?: [number, number]; // [lon, lat]
            };
            properties?: {
              countrycode?: string;
              housenumber?: string;
              street?: string;
              name?: string;
              city?: string;
              town?: string;
              village?: string;
              locality?: string;
              state?: string;
              postcode?: string;
            };
          }>;
        };

        const seen = new Set<string>();
        const parsed: ParsedAddressSelection[] = [];
        for (const f of data.features || []) {
          const p = f.properties || {};
          if (p.countrycode && p.countrycode.toUpperCase() !== 'US') continue;
          const street = [p.housenumber, p.street].filter(Boolean).join(' ').trim() || (p.name || '').trim();
          const city = (p.city || p.town || p.village || p.locality || '').trim();
          const rawState = (p.state || '').trim();
          const state =
            rawState.length === 2
              ? rawState.toUpperCase()
              : US_STATE_TO_ABBR[rawState.toLowerCase()] || rawState;
          const zip = (p.postcode || '').split('-')[0].trim();
          if (!street || (!city && !zip)) continue;
          const fullLabel = [street, city, [state, zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
          const dedupe = fullLabel.toLowerCase();
          if (seen.has(dedupe)) continue;
          seen.add(dedupe);
          const coords = f.geometry?.coordinates;
          const lng = Array.isArray(coords) && Number.isFinite(coords[0]) ? coords[0] : undefined;
          const lat = Array.isArray(coords) && Number.isFinite(coords[1]) ? coords[1] : undefined;
          parsed.push({ fullLabel, street, city, state, zip, lat, lng });
          if (parsed.length >= 6) break;
        }
        setSuggestions(parsed);
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 240);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value, focused]);

  return (
    <div style={{ position: 'relative' }}>
      <input
        type="text"
        required={required}
        className={className}
        style={style}
        placeholder={placeholder}
        value={value}
        autoComplete="off"
        onFocus={() => setFocused(true)}
        onBlur={() => window.setTimeout(() => setFocused(false), 180)}
        onChange={(e) => onChangeText(e.target.value)}
      />

      {focused && (loading || suggestions.length > 0) && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            zIndex: 60,
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: '10px',
            boxShadow: '0 12px 28px rgba(6,10,45,0.16)',
            marginTop: '4px',
            overflow: 'hidden',
          }}
        >
          {loading && suggestions.length === 0 ? (
            <div style={{ padding: '0.55rem 0.75rem', fontSize: '0.78rem', color: '#64748b' }}>
              Searching addresses...
            </div>
          ) : (
            suggestions.map((s) => (
              <button
                key={s.fullLabel}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setFocused(false);
                  setSuggestions([]);
                  onSelectAddress(s);
                }}
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '0.6rem 0.75rem',
                  border: 'none',
                  borderBottom: '1px solid #f1f5f9',
                  background: '#ffffff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                }}
              >
                <MapPin size={14} color="#0468E9" style={{ flexShrink: 0 }} />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.84rem', color: '#0f172a' }}>{s.street}</div>
                  <div style={{ fontSize: '0.73rem', color: '#64748b' }}>
                    {[s.city, s.state, s.zip].filter(Boolean).join(', ')}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
