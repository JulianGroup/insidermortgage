/**
 * Validates and normalizes a user-entered property listing URL
 * (Zillow, Redfin, LoopNet, Realtor.com, MLS, or agent site).
 * Only http:// and https:// URLs are permitted.
 */
export function normalizeListingUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    // Reject explicit non-http schemes like javascript:, data:, mailto:, etc.
    if (/^[a-z][a-z0-9+.-]*:/i.test(candidate)) return null;
    // Require at least one dot for bare domains like zillow.com/...
    if (!candidate.includes('.')) return null;
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }

    // Strip bulky email-digest & ad tracking query params so shared URLs stay compact
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (
      (host === 'zillow.com' || host.endsWith('.zillow.com')) &&
      parsed.pathname.includes('/homedetails/')
    ) {
      parsed.search = '';
      parsed.hash = '';
    } else {
      const trackingParams = [
        'rtoken',
        'sse',
        'srp',
        'fbclid',
        'gclid',
        'mc_cid',
        'mc_eid',
        'igsh',
        'igshid'
      ];
      for (const key of Array.from(parsed.searchParams.keys())) {
        const lower = key.toLowerCase();
        if (lower.startsWith('utm_') || trackingParams.includes(lower)) {
          parsed.searchParams.delete(key);
        }
      }
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Returns a concise display name for common real estate listing sites.
 */
export function getListingSourceLabel(raw?: string | null): string {
  const normalized = normalizeListingUrl(raw);
  if (!normalized) return 'Listing';

  try {
    const host = new URL(normalized).hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'zillow.com' || host.endsWith('.zillow.com')) return 'Zillow';
    if (host === 'redfin.com' || host.endsWith('.redfin.com')) return 'Redfin';
    if (host === 'loopnet.com' || host.endsWith('.loopnet.com')) return 'LoopNet';
    if (host === 'realtor.com' || host.endsWith('.realtor.com')) return 'Realtor.com';
    if (host === 'trulia.com' || host.endsWith('.trulia.com')) return 'Trulia';
    if (host === 'homes.com' || host.endsWith('.homes.com')) return 'Homes.com';
    if (host === 'crexi.com' || host.endsWith('.crexi.com')) return 'Crexi';
    return 'Listing';
  } catch {
    return 'Listing';
  }
}
