import { InputError, parseCoordinates, validateLocation } from './inputs.js';

const HOUSE_NUMBER = /^\d+[a-z]?(?:[-/]\d+[a-z]?)?\s+/i;
const STREET_END = /\b(?:street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|court|ct|circle|cir|way|place|pl|parkway|pkwy|terrace|ter|highway|hwy|trail|trl)\.?(?:\s+(?:n|s|e|w|ne|nw|se|sw))?(?:\s+|,\s*)(.+)$/i;

function searchQueries(query) {
  // Keep the user's city/state/country qualifiers; never substitute a default city.
  const withoutUnit = query.replace(/(?:,?\s+)(?:(?:apt\.?|apartment|suite|ste\.?|unit)\s*#?\s*|#\s*)[\w-]+/gi, '').replace(/\s+/g, ' ').trim();
  const withoutNumber = withoutUnit.replace(HOUSE_NUMBER, '');
  const queries = [query, withoutUnit, withoutNumber];
  if (HOUSE_NUMBER.test(withoutUnit)) {
    const comma = withoutUnit.indexOf(',');
    const locality = comma >= 0 ? withoutUnit.slice(comma + 1).trim() : withoutNumber.match(STREET_END)?.[1];
    if (locality) queries.push(locality);
  }
  return [...new Set(queries)].filter(Boolean);
}

function normalizePlace(place, coordinates) {
  if (!place || typeof place !== 'object' || !place.address) {
    throw new InputError('address-lookup-failed', 'Address lookup returned incomplete data. Please retry.');
  }
  const countryCode = String(place.address.country_code ?? '').toUpperCase();
  const location = validateLocation({ ...parseCoordinates(place.lat, place.lon), countryCode });
  // Reverse lookup labels the point; retain the exact user-selected coordinates.
  return { ...location, ...coordinates, label: String(place.display_name || 'Selected U.S. map point') };
}

export function createLocationProvider(config, { fetchImpl = fetch, minIntervalMs = 1100, timeoutMs = 7000, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), now = () => performance.now() } = {}) {
  const cache = new Map(); // Memory only. Nothing is saved across reloads.
  let tail = Promise.resolve();
  let nextStart = 0;
  function get(endpoint, parameters) {
    const url = new URL(endpoint, config.geocoderBaseUrl);
    url.search = new URLSearchParams({ format: 'jsonv2', addressdetails: '1', 'accept-language': 'en', ...parameters });
    const key = url.href;
    if (cache.has(key)) return Promise.resolve(structuredClone(cache.get(key)));
    const task = tail.then(async () => {
      if (cache.has(key)) return structuredClone(cache.get(key));
      await wait(Math.max(0, nextStart - now()));
      nextStart = now() + minIntervalMs;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(key, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin' });
        if (!response.ok) throw new Error('Provider unavailable');
        const body = await response.json();
        if (body?.error) throw new InputError('address-not-found', 'No location data was found here. Choose another U.S. point or search an address.');
        cache.set(key, body);
        return structuredClone(body);
      } catch (error) {
        if (error instanceof InputError) throw error;
        throw new InputError('address-lookup-failed', 'Address lookup is unavailable. Check your connection and retry; your roof inputs are preserved.');
      } finally { clearTimeout(timer); }
    });
    tail = task.catch(() => {});
    return task;
  }
  return {
    async search(address) {
      const query = address.trim();
      if (!query) throw new InputError('invalid-input', 'Enter a U.S. address or place.', 'address');
      const houseNumber = query.match(HOUSE_NUMBER)?.[0].trim().toLowerCase();
      for (const candidate of searchQueries(query)) {
        const places = await get('search', { q: candidate, countrycodes: 'us', limit: '5' });
        if (!Array.isArray(places)) throw new InputError('address-lookup-failed', 'Address lookup returned unexpected data. Please retry.');
        if (!places.length) continue;
        const matches = places.map(place => ({
          ...normalizePlace(place),
          // A response to the full query may itself be a street or a city.
          matchType: candidate !== query || (houseNumber && String(place.address.house_number ?? '').toLowerCase() !== houseNumber) ? 'close' : 'search',
        }));
        const seen = new Set();
        return matches.filter(place => {
          const key = `${place.latitudeDeg},${place.longitudeDeg}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }).slice(0, 5);
      }
      throw new InputError('address-not-found', 'No close U.S. matches were found. Add a city and state, check the spelling, or choose a point on the map.', 'address');
    },
    async reverse(latitude, longitude) {
      const coordinates = parseCoordinates(latitude, longitude);
      const place = await get('reverse', { lat: String(coordinates.latitudeDeg), lon: String(coordinates.longitudeDeg), zoom: '18' });
      return normalizePlace(place, coordinates);
    },
  };
}
