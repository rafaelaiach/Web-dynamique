// Extension "Reading from API": looks up a UK postcode with the free postcodes.io API
// (https://postcodes.io, no key needed). Used by the listing form (check the postcode and
// fill in the city) and by the property page (area information).
// If the phone is offline or the API does not answer, the app carries on without it.

const API = 'https://api.postcodes.io';
const TIMEOUT_MS = 6000;

async function getJson(url, fetchFn) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetchFn(url, { signal: controller.signal });
    if (res.status === 404) return null; // unknown postcode
    if (!res.ok) throw new Error(`The postcode service answered ${res.status}`);
    return (await res.json()).result;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('The postcode service did not answer. Check the internet connection.');
    if (/Network request failed|Failed to fetch/i.test(e.message)) throw new Error('No internet connection: the postcode could not be checked.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

const first = (v) => (Array.isArray(v) ? v[0] : v) || null;
// The API writes some cities as "Bristol, City of": show "Bristol".
const tidy = (name) => (name ? name.replace(/^(.+), (City|County) of$/, '$1') : name);

/**
 * Returns { found, exact, postcode, district, region, country, latitude, longitude }.
 * exact = the full postcode exists. If it does not, the first half (e.g. "LS1") is tried,
 * so the area can still be shown. found = false when neither exists.
 */
export async function lookupPostcode(postcode, fetchFn = fetch) {
  const clean = (postcode || '').trim().toUpperCase();
  if (!clean) throw new Error('Enter a postcode first');
  const full = await getJson(`${API}/postcodes/${encodeURIComponent(clean)}`, fetchFn);
  if (full) {
    return {
      found: true, exact: true, postcode: full.postcode, district: tidy(full.admin_district),
      region: full.region || full.country, country: full.country, latitude: full.latitude, longitude: full.longitude,
    };
  }
  const outcode = clean.replace(/\s*\d[A-Z]{2}$/, '');
  const area = outcode && outcode !== clean ? await getJson(`${API}/outcodes/${encodeURIComponent(outcode)}`, fetchFn) : null;
  if (area) {
    return {
      found: true, exact: false, postcode: outcode, district: tidy(first(area.admin_district)),
      region: first(area.region) || first(area.country), country: first(area.country), latitude: area.latitude, longitude: area.longitude,
    };
  }
  return { found: false, exact: false, postcode: clean };
}

/** One line for the screen, e.g. "Tower Hamlets, London, England". */
export function describeArea(info) {
  return [...new Set([info.district, info.region, info.country].filter(Boolean))].join(', ');
}
