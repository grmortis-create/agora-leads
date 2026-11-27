// Google Places API (New) text search. Needs settings.google.places_api_key.
import { fetchJson, sleep } from '../http.js';
import { getSettings } from '../../settings.js';
import { CATEGORY_BY_KEY } from '../../../shared/constants.js';
import { applyWebsite, websiteStatusOf } from './common.js';

const FIELDS = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.location', 'places.nationalPhoneNumber',
  'places.internationalPhoneNumber', 'places.websiteUri', 'places.googleMapsUri', 'places.rating', 'places.userRatingCount',
  'places.primaryTypeDisplayName', 'places.businessStatus', 'places.addressComponents', 'nextPageToken',
].join(',');

export const NO_KEY_MESSAGE =
  'Google Maps search needs a Places API key. Create one at https://console.cloud.google.com/google/maps-apis/credentials ' +
  '(enable "Places API (New)"; Google gives a free monthly credit), then paste it in Settings → Google. ' +
  'Or use the free OpenStreetMap / Social sources.';

async function textSearch(body, key, signal) {
  try {
    return await fetchJson('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      timeout: 20000,
      signal,
      headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
      body: JSON.stringify(body),
    });
  } catch (e) {
    if (e.status === 403 || e.status === 400) throw new Error(`Google Places refused the request: ${e.message}. Check that the key is valid and "Places API (New)" is enabled.`);
    throw e;
  }
}

function component(p, type) {
  return (p.addressComponents || []).find((c) => c.types?.includes(type))?.longText || null;
}

function toCandidate(p, category) {
  const c = {
    key: `google:${p.id}`,
    name: p.displayName?.text,
    category,
    city: component(p, 'locality') || component(p, 'administrative_area_level_3'),
    area: component(p, 'sublocality') || component(p, 'neighborhood'),
    address: [component(p, 'route'), component(p, 'street_number')].filter(Boolean).join(' ') || p.formattedAddress || null,
    postcode: component(p, 'postal_code'),
    lat: p.location?.latitude ?? null,
    lon: p.location?.longitude ?? null,
    phone: p.nationalPhoneNumber || p.internationalPhoneNumber || null,
    email: null, website: null, instagram: null, facebook: null, tiktok: null,
    google_maps_url: p.googleMapsUri || null,
    rating: p.rating ?? null,
    reviews: p.userRatingCount ?? null,
    source: 'google',
    source_ref: p.id,
    url: p.googleMapsUri || null,
    snippet: [p.primaryTypeDisplayName?.text, p.formattedAddress].filter(Boolean).join(' · '),
    extra: {},
  };
  applyWebsite(c, p.websiteUri);
  c.website_status = websiteStatusOf(c);
  return c;
}

// { lat, lon, radius_km, categories, keyword, area } -> Candidate[]
export async function searchGoogle({ lat, lon, radius_km = 3, categories = [], keyword = '', area = '' }, { signal, log, limit = 100 } = {}) {
  const key = getSettings().google?.places_api_key;
  if (!key) throw new Error(NO_KEY_MESSAGE);
  const queries = [];
  for (const k of categories.length ? categories : [null]) {
    const cat = k ? CATEGORY_BY_KEY[k] : null;
    // Every search word of the category ("ενοικιαζόμενα δωμάτια", "ξενοδοχείο", "studios", "rooms to let"): one word gives one page only.
    const words = cat ? [...new Set([...(cat.el || []).slice(0, 3), cat.en].filter(Boolean))] : [''];
    for (const w of words) {
      const word = [keyword, w || k].filter(Boolean).join(' ');
      if (word) queries.push({ q: `${word} ${area || ''}`.trim(), category: k || null });
    }
  }
  if (!queries.length) throw Object.assign(new Error('Pick a category or type a keyword'), { status: 400 });
  const out = [];
  const share = Math.max(10, Math.ceil((limit * 2) / Math.max(1, categories.length)));
  const taken = new Map();
  for (const { q, category } of queries) {
    let pageToken;
    for (let page = 0; page < 3; page++) {
      if (signal?.aborted || out.length >= limit * 2 || (taken.get(category) || 0) >= share) break;
      const body = { textQuery: q, languageCode: 'el', regionCode: 'GR', pageSize: 20 };
      if (lat != null && lon != null) body.locationBias = { circle: { center: { latitude: lat, longitude: lon }, radius: Math.min(50000, Number(radius_km || 3) * 1000) } };
      if (pageToken) body.pageToken = pageToken;
      const data = await textSearch(body, key, signal);
      const places = data.places || [];
      const open = places.filter((p) => p.businessStatus !== 'CLOSED_PERMANENTLY');
      log?.(`Google: "${q}" page ${page + 1}: ${places.length} places (${places.length - open.length} closed skipped)`);
      out.push(...open.map((p) => toCandidate(p, category)));
      taken.set(category, (taken.get(category) || 0) + open.length);
      pageToken = data.nextPageToken;
      if (!pageToken) break;
      await sleep(1200, signal); // the next page token needs a moment to become valid
    }
  }
  return out;
}
