/**
 * Daily Google Reviews Sync & Curation Script for Insider Mortgage
 *
 * Supports:
 * 1. Official Google Business Profile API (OAuth2 Refresh Token) — Fetches ALL reviews + pagination
 * 2. Fallback Google Places API (API Key) — Fetches latest reviews and merges with existing archive
 * 3. Local Curation Re-sort (`node scripts/sync-reviews.mjs --curate-only`) — Applies pinned & hidden rules
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REVIEWS_FILE = path.join(__dirname, '..', 'public', 'google-reviews', 'data', 'reviews.json');
const CURATION_FILE = path.join(__dirname, '..', 'public', 'google-reviews', 'data', 'curation.json');
const ENV_FILE = path.join(__dirname, '..', '.env');

async function loadLocalEnv() {
  try {
    const content = await fs.readFile(ENV_FILE, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim();
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  } catch {
    // Ignore if no .env file exists
  }
}

const STAR_RATING_MAP = {
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  FIVE: 5
};

async function getOAuthAccessToken({ clientId, clientSecret, refreshToken }) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token'
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to refresh Google OAuth token (${response.status}): ${errText}`);
  }

  const data = await response.json();
  return data.access_token;
}

async function fetchFromGoogleBusinessProfile({ accessToken, accountId, locationId }) {
  const cleanAccount = accountId.replace(/^accounts\//, '');
  const cleanLocation = locationId.replace(/^locations\//, '');
  const baseUrl = `https://mybusiness.googleapis.com/v4/accounts/${cleanAccount}/locations/${cleanLocation}/reviews`;

  let allReviews = [];
  let averageRating = 5.0;
  let totalReviewCount = 0;
  let nextPageToken = null;

  do {
    const url = new URL(baseUrl);
    url.searchParams.set('pageSize', '50');
    if (nextPageToken) {
      url.searchParams.set('pageToken', nextPageToken);
    }

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json'
      }
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Google Business Profile API Error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    if (typeof data.averageRating === 'number') {
      averageRating = data.averageRating;
    }
    if (typeof data.totalReviewCount === 'number') {
      totalReviewCount = data.totalReviewCount;
    }

    const pageReviews = (data.reviews || []).map((r) => ({
      id: r.reviewId || r.name?.split('/').pop() || `rev_${Math.random().toString(36).slice(2, 10)}`,
      reviewerName: r.reviewer?.displayName || 'Valued Client',
      reviewerPhotoUrl: r.reviewer?.profilePhotoUrl || '',
      rating: STAR_RATING_MAP[r.starRating] || 5,
      comment: (r.comment || '').trim(),
      createTime: r.createTime || new Date().toISOString(),
      updateTime: r.updateTime || r.createTime || new Date().toISOString(),
      reviewReply: r.reviewReply?.comment || null
    }));

    allReviews.push(...pageReviews);
    nextPageToken = data.nextPageToken || null;
  } while (nextPageToken);

  return {
    averageRating,
    totalReviewCount: totalReviewCount || allReviews.length,
    reviews: allReviews
  };
}

async function fetchFromGooglePlaces({ apiKey, placeId }, existingData) {
  const url = `https://places.googleapis.com/v1/places/${placeId}?fields=displayName,rating,userRatingCount,reviews,googleMapsLinks`;
  const response = await fetch(url, {
    headers: {
      'X-Goog-Api-Key': apiKey,
      Accept: 'application/json'
    }
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google Places API Error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const incomingReviews = (data.reviews || []).map((r) => {
    const authorName = r.authorAttribution?.displayName || 'Valued Client';
    const slug = authorName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    return {
      id: `rev_${slug}`,
      reviewerName: authorName,
      reviewerPhotoUrl: r.authorAttribution?.photoUri || '',
      rating: r.rating || 5,
      comment: (r.text?.text || r.originalText?.text || '').trim(),
      createTime: r.publishTime || new Date().toISOString(),
      updateTime: r.publishTime || new Date().toISOString()
    };
  });

  // Merge incoming reviews with existing archived reviews so none are lost
  const mergedMap = new Map();
  for (const rev of existingData.reviews || []) {
    mergedMap.set(rev.id, rev);
  }
  for (const rev of incomingReviews) {
    const existingMatch = Array.from(mergedMap.values()).find(
      (item) => item.reviewerName.toLowerCase() === rev.reviewerName.toLowerCase()
    );
    if (existingMatch) {
      mergedMap.set(existingMatch.id, { ...existingMatch, ...rev, id: existingMatch.id });
    } else {
      mergedMap.set(rev.id, rev);
    }
  }

  return {
    averageRating: data.rating ?? existingData.averageRating ?? 5.0,
    totalReviewCount: data.userRatingCount ?? existingData.totalReviewCount ?? mergedMap.size,
    writeReviewUrl: data.googleMapsLinks?.writeAReviewUri || existingData.writeReviewUrl,
    reviews: Array.from(mergedMap.values())
  };
}

function applyCurationAndSort(rawReviews, curation) {
  const pinnedList = (curation.pinnedReviews || []).map((s) => s.trim().toLowerCase());
  const hiddenSet = new Set((curation.hiddenReviews || []).map((s) => s.trim().toLowerCase()));
  const minRating = typeof curation.minRating === 'number' ? curation.minRating : 1;

  const filtered = rawReviews.filter((r) => {
    const idKey = (r.id || '').toLowerCase();
    const nameKey = (r.reviewerName || '').toLowerCase();

    if (hiddenSet.has(idKey) || hiddenSet.has(nameKey)) {
      return false;
    }
    const isPinned = pinnedList.includes(idKey) || pinnedList.includes(nameKey);
    if (!isPinned && (r.rating || 5) < minRating) {
      return false;
    }
    if (!isPinned && (!r.comment || r.comment.trim().length === 0)) {
      return false;
    }
    return true;
  });

  const annotated = filtered.map((r) => {
    const idKey = (r.id || '').toLowerCase();
    const nameKey = (r.reviewerName || '').toLowerCase();
    let pinIndex = pinnedList.indexOf(idKey);
    if (pinIndex === -1) {
      pinIndex = pinnedList.indexOf(nameKey);
    }

    const isPinned = pinIndex !== -1;
    return {
      ...r,
      pinned: isPinned,
      pinOrder: isPinned ? pinIndex + 1 : null
    };
  });

  annotated.sort((a, b) => {
    if (a.pinned && b.pinned) {
      return a.pinOrder - b.pinOrder;
    }
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;

    const timeA = new Date(a.createTime || 0).getTime();
    const timeB = new Date(b.createTime || 0).getTime();
    return timeB - timeA;
  });

  return annotated;
}

async function readJsonSafe(filePath, fallback) {
  try {
    const text = await fs.readFile(filePath, 'utf8');
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

function stripTimestamp(obj) {
  const { lastUpdated, ...rest } = obj || {};
  return rest;
}

async function main() {
  await loadLocalEnv();
  const args = process.argv.slice(2);
  const curateOnly = args.includes('--curate-only');

  const existingData = await readJsonSafe(REVIEWS_FILE, {
    businessName: 'Insider Mortgage',
    averageRating: 5.0,
    totalReviewCount: 61,
    writeReviewUrl: '',
    lastUpdated: new Date().toISOString(),
    reviews: []
  });

  const curation = await readJsonSafe(CURATION_FILE, {
    businessName: 'Insider Mortgage',
    showHeading: true,
    heading: 'The Word on the Street',
    writeReviewUrl: existingData.writeReviewUrl || '',
    minRating: 5,
    pinnedReviews: [],
    hiddenReviews: []
  });

  let fetchedResult = null;

  const {
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    GOOGLE_REFRESH_TOKEN,
    GBP_ACCOUNT_ID,
    GBP_LOCATION_ID,
    GOOGLE_PLACES_API_KEY,
    GOOGLE_PLACE_ID
  } = process.env;

  if (!curateOnly && GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && GOOGLE_REFRESH_TOKEN && GBP_ACCOUNT_ID && GBP_LOCATION_ID) {
    console.log('Syncing reviews via Official Google Business Profile API...');
    const accessToken = await getOAuthAccessToken({
      clientId: GOOGLE_CLIENT_ID,
      clientSecret: GOOGLE_CLIENT_SECRET,
      refreshToken: GOOGLE_REFRESH_TOKEN
    });
    fetchedResult = await fetchFromGoogleBusinessProfile({
      accessToken,
      accountId: GBP_ACCOUNT_ID,
      locationId: GBP_LOCATION_ID
    });
    console.log(`Fetched ${fetchedResult.reviews.length} total reviews from Google Business Profile API.`);
  } else if (!curateOnly && GOOGLE_PLACES_API_KEY && GOOGLE_PLACE_ID) {
    console.log('Syncing latest reviews via Google Places API and merging with archive...');
    fetchedResult = await fetchFromGooglePlaces(
      { apiKey: GOOGLE_PLACES_API_KEY, placeId: GOOGLE_PLACE_ID },
      existingData
    );
    console.log(`Synced & merged ${fetchedResult.reviews.length} reviews (totalReviewCount=${fetchedResult.totalReviewCount}, averageRating=${fetchedResult.averageRating}).`);
  } else {
    console.log('Running in local curation/sort mode (no API credentials found)...');
    fetchedResult = {
      averageRating: existingData.averageRating || 5.0,
      totalReviewCount: existingData.totalReviewCount || existingData.reviews.length,
      writeReviewUrl: curation.writeReviewUrl || existingData.writeReviewUrl,
      reviews: existingData.reviews || []
    };
  }

  const curatedReviews = applyCurationAndSort(fetchedResult.reviews, curation);

  const outputPayload = {
    businessName: curation.businessName || existingData.businessName || 'Insider Mortgage',
    ...(existingData.gbpAccountId ? { gbpAccountId: existingData.gbpAccountId } : {}),
    ...(existingData.gbpLocationId ? { gbpLocationId: existingData.gbpLocationId } : {}),
    showHeading: curation.showHeading !== undefined ? Boolean(curation.showHeading) : (existingData.showHeading ?? true),
    heading: curation.heading !== undefined ? String(curation.heading) : (existingData.heading ?? 'The Word on the Street'),
    averageRating: fetchedResult.averageRating,
    totalReviewCount: fetchedResult.totalReviewCount,
    writeReviewUrl: curation.writeReviewUrl || fetchedResult.writeReviewUrl || existingData.writeReviewUrl,
    lastUpdated: existingData.lastUpdated || new Date().toISOString(),
    reviews: curatedReviews
  };

  // Avoid noisy daily commits if nothing actually changed
  const prevComparable = JSON.stringify(stripTimestamp(existingData));
  const nextComparable = JSON.stringify(stripTimestamp(outputPayload));

  if (prevComparable === nextComparable) {
    console.log('No review changes detected — reviews.json is already up to date.');
    return;
  }

  outputPayload.lastUpdated = new Date().toISOString();
  await fs.writeFile(REVIEWS_FILE, JSON.stringify(outputPayload, null, 2) + '\n', 'utf8');

  const pinnedCount = curatedReviews.filter((r) => r.pinned).length;
  console.log(`Updated public/google-reviews/data/reviews.json: ${outputPayload.totalReviewCount} total reviews (${curatedReviews.length} published, ${pinnedCount} pinned).`);
}

main().catch((err) => {
  console.error('Error syncing Google reviews:', err.message);
  process.exit(1);
});
