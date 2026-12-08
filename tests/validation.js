import { buildEstimateRequest, DEFAULTS, InputError, parseCoordinates } from '../src/inputs.js';
import { createLocationProvider } from '../src/location.js';
import { mountLocationInputs } from '../src/app.js';
import { estimateMockSolar } from '../src/mock-estimates.js';
import { estimateCosts } from '../src/costs.js';

let passed = 0;
let failed = 0;
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
function assert(condition, message = 'Assertion failed') { if (!condition) throw new Error(message); }
function equal(actual, expected) { assert(JSON.stringify(actual) === JSON.stringify(expected), `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); }
async function rejects(fn, code) { try { await fn(); } catch (error) { equal(error.code, code); return; } throw new Error(`Expected rejection: ${code}`); }
async function test(name, fn) {
  const item = document.createElement('li');
  try { await fn(); item.className = 'pass'; item.textContent = `PASS: ${name}`; passed++; }
  catch (error) { item.className = 'fail'; item.textContent = `FAIL: ${name}: ${error.stack || error.message}`; failed++; }
  document.getElementById('results').append(item);
}

const orem = { latitudeDeg: 40.2969, longitudeDeg: -111.6946, countryCode: 'US', label: 'Orem, Utah, United States' };
const omaha = { latitudeDeg: 41.2565, longitudeDeg: -95.9345, countryCode: 'US', label: 'Omaha, Nebraska, United States' };
const base = { buildingType: 'residential', usableRoofAreaSqFt: '700', roofTiltDeg: '40', roofAzimuthDeg: '90', shading: 'light', panelOption: 'typical', ratedPowerWattsDc: '400', panelAreaSqFt: '', electricityPriceUsdPerKwh: '0.15' };
const warehouse = { ...base, buildingType: 'warehouse', usableRoofAreaSqFt: '3000', roofTiltDeg: '2.5', roofAzimuthDeg: '180' };
const providerPlace = location => ({ lat: String(location.latitudeDeg), lon: String(location.longitudeDeg), address: { country_code: location.countryCode.toLowerCase() }, display_name: location.label });

for (const [name, raw, location] of [['VC-1 Orem', base, orem], ['VC-2 Omaha', warehouse, omaha]]) {
  await test(`${name}: normalized inputs, privacy, units and repeatability`, () => {
    const result = buildEstimateRequest(raw, location);
    assert(result.ok);
    equal(result, buildEstimateRequest(raw, location));
    equal(result.request.location, { latitudeDeg: location.latitudeDeg, longitudeDeg: location.longitudeDeg, countryCode: 'US' });
    equal(result.request.building, { type: raw.buildingType, usableRoofAreaSqFt: Number(raw.usableRoofAreaSqFt), roofTiltDeg: Number(raw.roofTiltDeg), roofAzimuthDeg: Number(raw.roofAzimuthDeg), shading: 'light' });
    equal(result.request.panel.ratedPowerWattsDc, 400);
    equal(result.request.panel.areaSqFt, 65.4 * 39.4 / 144);
    equal(result.request.costs, { electricityPriceUsdPerKwh: 0.15 });
    equal(Object.keys(result.request), ['location', 'building', 'panel', 'costs', 'assumptions']);
    assert(!JSON.stringify(result.request).includes(location.label), 'Address label leaked into request');
  });
}
await test('VC-1 deterministic mock solar and cost results match the result contract', () => {
  const outcome = buildEstimateRequest(base, orem);
  assert(outcome.ok);
  const solar = estimateMockSolar(outcome.request);
  const cost = estimateCosts(outcome.request, solar);
  equal(solar.panelCount, 35);
  equal(solar.systemCapacityKwDc, 14);
  equal(cost.installationCostUsd, 35_000);
  equal(cost.lifetimeOwnershipCostUsd, 49_000);
  equal(solar.tiltOptimization.recommendedTiltDeg, 40);
  equal(solar.azimuthOptimization.recommendedAzimuthDeg, 180);
  equal(cost.annualBillSavingsUsdPerYear, solar.annualAcKwh * 0.15);
  assert(solar.assumptions.some(item => item.code === 'deterministic-mock'));
  assert(solar.warnings.some(item => item.includes('no live PVWatts')));
  assert(cost.assumptions.some(item => item.code === 'cost-model'));
});
await test('VC-2 cost result reproduces 150,000 US dollar installation and 210,000 US dollar lifetime cost', () => {
  const outcome = buildEstimateRequest(warehouse, omaha);
  assert(outcome.ok);
  const cost = estimateCosts(outcome.request, {
    systemCapacityKwDc: 60,
    annualAcKwh: 90_000,
  });
  equal(cost.installationCostUsd, 150_000);
  equal(cost.lifetimeOwnershipCostUsd, 210_000);
  equal(cost.annualBillSavingsUsdPerYear, 13_500);
});

const invalidCases = [
  ['negative usable area', 'usableRoofAreaSqFt', '-1'], ['nonnumeric roof area', 'usableRoofAreaSqFt', 'abc'],
  ['under-capacity roof', 'usableRoofAreaSqFt', '10'], ['missing roof area', 'usableRoofAreaSqFt', ''],
  ['negative tilt', 'roofTiltDeg', '-1'], ['tilt above limit', 'roofTiltDeg', '91'], ['missing tilt', 'roofTiltDeg', ''],
  ['zero-watt panel', 'ratedPowerWattsDc', '0'], ['negative panel rating', 'ratedPowerWattsDc', '-400'],
  ['negative azimuth', 'roofAzimuthDeg', '-1'], ['azimuth above limit', 'roofAzimuthDeg', '361'],
  ['negative electricity price', 'electricityPriceUsdPerKwh', '-0.15'],
  ['zero panel area', 'panelAreaSqFt', '0'], ['invalid shading', 'shading', 'partial'], ['invalid building', 'buildingType', 'unknown'],
  ['invalid panel option', 'panelOption', 'unknown'], ['infinite roof area', 'usableRoofAreaSqFt', 'Infinity'],
  ['partial number', 'roofTiltDeg', '40abc'], ['hexadecimal', 'roofTiltDeg', '0x20'],
];
for (const [name, field, value] of invalidCases) await test(`Reject ${name} without a request`, () => {
  const raw = { ...base, [field]: value };
  const before = JSON.stringify(raw);
  const result = buildEstimateRequest(raw, orem);
  assert(!result.ok && result.errors.some(error => error.field === field));
  assert(!('request' in result));
  equal(JSON.stringify(raw), before);
});
await test('Missing and outside-U.S. locations cannot produce requests', () => {
  for (const location of [null, { ...orem, countryCode: 'CA' }, { ...orem, latitudeDeg: NaN }]) assert(!buildEstimateRequest(base, location).ok);
});
await test('Defaults disclosed, optional costs omitted, explicit zero costs retained', () => {
  const defaults = buildEstimateRequest({ ...base, roofAzimuthDeg: '', ratedPowerWattsDc: '', electricityPriceUsdPerKwh: '' }, orem);
  assert(defaults.ok);
  equal(defaults.request.building.roofAzimuthDeg, 180);
  equal(defaults.request.assumptions.map(item => item.code), ['south-facing-roof', 'typical-panel-power', 'typical-panel-area']);
  equal(defaults.request.costs, {});
  const defaultPrice = buildEstimateRequest({
    ...base,
    electricityPriceUsdPerKwh: String(DEFAULTS.electricityPriceUsdPerKwh),
  }, orem);
  assert(defaultPrice.ok);
  assert(defaultPrice.request.assumptions.some(item => item.code === 'default-electricity-price'));
  equal(buildEstimateRequest({ ...base, electricityPriceUsdPerKwh: '0' }, orem).request.costs, { electricityPriceUsdPerKwh: 0 });
});
await test('Boundary tilt and azimuth accepted; custom panel overrides preserved', () => {
  for (const roofTiltDeg of ['0', '90']) for (const roofAzimuthDeg of ['0', '360']) assert(buildEstimateRequest({ ...base, roofTiltDeg, roofAzimuthDeg }, orem).ok);
  const request = buildEstimateRequest({ ...base, panelOption: 'custom', ratedPowerWattsDc: '450', panelAreaSqFt: '20' }, orem).request;
  equal(request.panel, { option: 'custom', ratedPowerWattsDc: 450, areaSqFt: 20 });
});
await test('Capacity guard follows reserve and selected panel area at the boundary', () => {
  assert(!buildEstimateRequest({ ...base, usableRoofAreaSqFt: '19.99', panelAreaSqFt: '18' }, orem).ok);
  assert(buildEstimateRequest({ ...base, usableRoofAreaSqFt: '20', panelAreaSqFt: '18' }, orem).ok);
  assert(!buildEstimateRequest({ ...base, usableRoofAreaSqFt: '20', panelAreaSqFt: '18.01' }, orem).ok);
  for (const area of ['21', '700', '3000']) assert(buildEstimateRequest({ ...base, usableRoofAreaSqFt: area, panelAreaSqFt: '18' }, orem).ok);
  equal(DEFAULTS.roofAreaReserveFraction, 0.10);
});
await test('Coordinates reject invalid latitude/longitude and preserve degree boundaries', async () => {
  for (const [lat, lon] of [['', '0'], ['91', '0'], ['-91', '0'], ['0', '181'], ['0', '-181'], ['north', 'west']]) {
    await rejects(() => parseCoordinates(lat, lon), 'invalid-input');
  }
  equal(parseCoordinates('-90', '180'), { latitudeDeg: -90, longitudeDeg: 180 });
});

const config = { geocoderBaseUrl: 'https://fixture.invalid/', cityAliases: { nsl: 'North Salt Lake' } };
await test('Geocoder restricts searches to U.S., caches repeats and serializes rate limits', async () => {
  let clock = 0;
  const starts = [];
  const urls = [];
  const provider = createLocationProvider(config, { now: () => clock, wait: async ms => { clock += ms; }, fetchImpl: async url => { starts.push(clock); urls.push(new URL(url)); return { ok: true, json: async () => [providerPlace(orem)] }; } });
  const [first, second] = await Promise.all([provider.search('Orem, Utah'), provider.search('Orem, Utah')]);
  equal(first, second);
  equal(urls.length, 1);
  await provider.search('Omaha, Nebraska');
  equal(urls.length, 2);
  assert(starts[1] - starts[0] >= 1100);
  equal(urls[0].searchParams.get('countrycodes'), 'us');
  equal(urls[0].searchParams.get('addressdetails'), '1');
});
await test('Reverse lookup checks country while retaining exact map coordinates', async () => {
  const provider = createLocationProvider(config, { minIntervalMs: 0, fetchImpl: async () => ({ ok: true, json: async () => providerPlace(orem) }) });
  const point = await provider.reverse(40.3, -111.7);
  equal(point.latitudeDeg, 40.3);
  equal(point.longitudeDeg, -111.7);
  const foreign = createLocationProvider(config, { minIntervalMs: 0, fetchImpl: async () => ({ ok: true, json: async () => providerPlace({ ...orem, countryCode: 'CA' }) }) });
  await rejects(() => foreign.reverse(49.2, -123), 'unsupported-location');
});
await test('Lookup empty, malformed, HTTP, network and timeout failures have explicit errors', async () => {
  for (const [body, code] of [[[], 'address-not-found'], [{}, 'address-lookup-failed'], [[{}], 'address-lookup-failed'], [{ error: 'Unable to geocode' }, 'address-not-found']]) {
    const provider = createLocationProvider(config, { minIntervalMs: 0, fetchImpl: async () => ({ ok: true, json: async () => body }) });
    await rejects(() => provider.search('Somewhere'), code);
  }
  for (const fetchImpl of [async () => ({ ok: false }), async () => { throw new Error('Offline'); }, (_url, options) => new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('Timeout'))))]) {
    const provider = createLocationProvider(config, { minIntervalMs: 0, timeoutMs: 5, fetchImpl });
    await rejects(() => provider.search('Orem'), 'address-lookup-failed');
  }
});

function scriptedSearch(responses) {
  const queries = [];
  const starts = [];
  let clock = 0;
  const provider = createLocationProvider(config, {
    now: () => clock, wait: async ms => { clock += ms; },
    fetchImpl: async url => {
      queries.push(new URL(url).searchParams.get('q'));
      starts.push(clock);
      equal(new URL(url).searchParams.get('countrycodes'), 'us');
      const body = responses[queries.length - 1];
      assert(body !== undefined, 'Unexpected extra lookup');
      if (body instanceof Error) throw body;
      return { ok: true, json: async () => body };
    },
  });
  return { provider, queries, starts };
}
const mainStreet = { ...providerPlace(orem), display_name: 'Main Street, Orem, Utah, United States', address: { country_code: 'us', road: 'Main Street', city: 'Orem', state: 'Utah' } };
const centerStreet = { ...providerPlace({ ...orem, latitudeDeg: 40.297 }), display_name: 'Main Street near Center Street, Orem, Utah, United States' };

await test('A complete house match uses only the original search', async () => {
  const exact = { ...mainStreet, address: { ...mainStreet.address, house_number: '123' } };
  const f = scriptedSearch([[exact]]);
  const matches = await f.provider.search('123 Main Street, Orem, UT');
  equal(f.queries, ['123 Main Street, Orem, UT']);
  equal(matches[0].matchType, 'search');
});
await test('Missing house address returns distinct street suggestions and caches the entire retry path', async () => {
  const f = scriptedSearch([[], [], [mainStreet, mainStreet, centerStreet], [], []]);
  const matches = await f.provider.search('123 Main Street, Orem, UT');
  equal(f.queries, ['123 Main Street, Orem, UT', '123 Main Street, UT', 'Main Street, Orem, UT', 'Main Street, UT', 'Orem, UT']);
  equal(matches.length, 2);
  assert(matches.every(match => match.matchType === 'close'));
  assert(f.starts[1] - f.starts[0] >= 1100);
  equal(await f.provider.search('123 Main Street, Orem, UT'), matches);
  equal(f.queries.length, 5);
});
await test('Unit and street relaxation preserve locality qualifiers and stay bounded', async () => {
  const f = scriptedSearch([[], [], [], [], [], [providerPlace(orem)]]);
  const matches = await f.provider.search('123 Main Street Apt 4, Orem, UT 84058, USA');
  equal(f.queries, ['123 Main Street Apt 4, Orem, UT 84058, USA', '123 Main Street, Orem, UT 84058, USA', '123 Main Street, UT, 84058, USA', 'Main Street, Orem, UT 84058, USA', 'Main Street, UT, 84058, USA', 'Orem, UT 84058, USA']);
  equal(matches[0].matchType, 'close');
  for (let i = 1; i < f.starts.length; i++) assert(f.starts[i] - f.starts[i - 1] >= 1100);
});
await test('Addresses without commas can fall back to the locality after a street suffix', async () => {
  const f = scriptedSearch([[], [], [], [], [providerPlace(orem)]]);
  const matches = await f.provider.search('123 Main St Orem UT');
  equal(f.queries, ['123 Main St Orem UT', '123 Main St, UT', 'Main St, Orem UT', 'Main St, UT', 'Orem UT']);
  equal(matches[0].matchType, 'close');
});
await test('A misspelled street can fall back to its locality only as an approximate match', async () => {
  const f = scriptedSearch([[], [], [], [], [providerPlace(orem)]]);
  const matches = await f.provider.search('123 Mian St, Orem, UT');
  equal(f.queries, [
    '123 Mian St, Orem, UT',
    '123 Mian St, UT',
    'Mian St, Orem, UT',
    'Mian St, UT',
    'Orem, UT',
  ]);
  equal(matches.length, 1);
  equal(matches[0].matchType, 'close');
  equal(matches[0].label, orem.label);
});
await test('Full-query street or different-house results are marked approximate', async () => {
  for (const place of [mainStreet, { ...mainStreet, address: { ...mainStreet.address, house_number: '125' } }]) {
    const f = scriptedSearch([[place], [], [], [], []]);
    equal((await f.provider.search('123 Main Street, Orem, UT'))[0].matchType, 'close');
    equal(f.queries.length, 5);
  }
});
await test('Fallback empty, foreign, malformed and network errors cannot confirm locations', async () => {
  const empty = scriptedSearch([[], [], [], [], []]);
  await rejects(() => empty.provider.search('123 Main St, Orem, UT'), 'address-not-found');
  equal(empty.queries.length, 5);
  const foreign = scriptedSearch([[], [providerPlace({ ...orem, countryCode: 'CA' })]]);
  await rejects(() => foreign.provider.search('123 Main St, Toronto, Canada'), 'unsupported-location');
  equal(foreign.queries, ['123 Main St, Toronto, Canada', 'Main St, Toronto, Canada']);
  for (const [body, code] of [[{}, 'address-lookup-failed'], [[{}], 'address-lookup-failed'], [new Error('Offline'), 'address-lookup-failed']]) {
    const f = scriptedSearch([[], body]);
    await rejects(() => f.provider.search('123 Main St, Orem, UT'), code);
    equal(f.queries.length, 2);
  }
});
await test('Suggestions are capped and blank searches never call the provider', async () => {
  const places = Array.from({ length: 8 }, (_, index) => ({ ...mainStreet, lat: String(40.29 + index / 1000) }));
  const f = scriptedSearch([[], places, [], [], []]);
  await rejects(() => f.provider.search('   '), 'invalid-input');
  equal(f.queries.length, 0);
  equal((await f.provider.search('123 Main St, Orem, UT')).length, 5);
});

const nslHouse = {
  ...providerPlace({ ...orem, latitudeDeg: 40.84, longitudeDeg: -111.91 }),
  display_name: '123 Main Street, North Salt Lake, Utah, United States',
  address: { country_code: 'us', house_number: '123', road: 'Main Street', city: 'North Salt Lake', state: 'Utah' },
};
await test('NSL city aliases are expanded case-insensitively with and without commas', async () => {
  for (const query of ['123 Main St, nsl, UT', '123 Main St NSL ut', '123 Main St, N.S.L., Utah']) {
    const f = scriptedSearch([[nslHouse]]);
    const matches = await f.provider.search(query);
    equal(f.queries, ['123 Main St, North Salt Lake, UT']);
    equal(matches[0].matchType, 'search');
  }
});
await test('Utah grid streets retain the house number and directions when NSL is expanded', async () => {
  const place = { ...nslHouse, address: { ...nslHouse.address, road: 'East 1100 North' } };
  const f = scriptedSearch([[place]]);
  equal((await f.provider.search('123 E 1100 N nsl UT'))[0].matchType, 'search');
  equal(f.queries, ['123 E 1100 N, North Salt Lake, UT']);
});
await test('Alias expansion does not rewrite street names containing NSL', async () => {
  const place = { ...mainStreet, address: { ...mainStreet.address, house_number: '123', road: 'NSL Drive' } };
  const f = scriptedSearch([[place]]);
  await f.provider.search('123 NSL Drive, Orem, UT');
  equal(f.queries, ['123 NSL Drive, Orem, UT']);
});
await test('Unknown city abbreviations relax city before house number and disclose uncertainty', async () => {
  const f = scriptedSearch([[], [nslHouse]]);
  const matches = await f.provider.search('123 Main St, xyz, UT');
  equal(f.queries, ['123 Main St, xyz, UT', '123 Main St, UT']);
  equal(matches[0].matchType, 'close');
  assert(matches[0].matchNote.includes('city, state, or ZIP is unconfirmed'));
});
await test('A city-only result cannot stop a search before a full street-address retry', async () => {
  const city = { ...providerPlace(orem), address: { country_code: 'us', city: 'North Salt Lake', state: 'Utah' } };
  const f = scriptedSearch([[city], [nslHouse]]);
  const matches = await f.provider.search('123 Main St, NSL, UT');
  equal(f.queries, ['123 Main St, North Salt Lake, UT', '123 Main St, UT']);
  equal(matches[0].label, nslHouse.display_name);
  equal(matches[1].matchType, 'close');
});
await test('House and street agreement outrank city/state, which break address ties', async () => {
  const sameHouseWrongRoad = { ...mainStreet, lat: '40.81', address: { ...nslHouse.address, road: 'Other Street' } };
  const sameRoadWrongHouse = { ...mainStreet, lat: '40.82', address: { ...nslHouse.address, house_number: '125' } };
  const wrongCity = { ...nslHouse, lat: '40.83', address: { ...nslHouse.address, city: 'Orem' } };
  const wrongState = { ...nslHouse, lat: '40.85', address: { ...nslHouse.address, state: 'Arizona' } };
  const f = scriptedSearch([[sameHouseWrongRoad, sameRoadWrongHouse, wrongCity, wrongState, nslHouse]]);
  const matches = await f.provider.search('123 Main St, NSL, UT');
  equal(matches.map(match => match.latitudeDeg), [40.84, 40.85, 40.83, 40.82, 40.81]);
  equal(matches[0].matchType, 'search');
  assert(matches.slice(1).every(match => match.matchType === 'close'));
});
await test('Directions distinguish streets even when house numbers and cities agree', async () => {
  const east = { ...nslHouse, address: { ...nslHouse.address, road: 'East 1100 North' } };
  const west = { ...east, lat: '40.86', address: { ...east.address, road: 'West 1100 North' } };
  const f = scriptedSearch([[west, east]]);
  const matches = await f.provider.search('123 E 1100 N, NSL, UT');
  equal(matches[0].latitudeDeg, 40.84);
  equal(matches[1].matchType, 'close');
});
await test('An address supplied without a city still prioritizes house and street', async () => {
  const f = scriptedSearch([[nslHouse]]);
  equal((await f.provider.search('123 Main St'))[0].matchType, 'search');
  equal(f.queries, ['123 Main St']);
});

const html = (await (await fetch('../index.html')).text()).replace('<script type="module" src="src/main.js"></script>', '').replace('<head>', '<head><base href="/">');
const ids = { buildingType: 'building-type', usableRoofAreaSqFt: 'roof-area', roofTiltDeg: 'roof-tilt', roofAzimuthDeg: 'roof-azimuth', shading: 'shading', panelOption: 'panel-option', ratedPowerWattsDc: 'panel-power', panelAreaSqFt: 'panel-area', electricityPriceUsdPerKwh: 'electricity-price' };
async function fixture(overrides = {}) {
  const frame = document.createElement('iframe');
  frame.title = 'Input module under test';
  const loaded = new Promise(resolve => { frame.onload = resolve; });
  frame.srcdoc = html;
  document.getElementById('fixture').replaceChildren(frame);
  await loaded;
  const root = frame.contentDocument;
  let handlers;
  const requests = [];
  const provider = { search: async () => [orem], reverse: async () => orem, ...overrides.provider };
  const mapFactory = overrides.mapFactory || (async (_config, callbacks) => { handlers = callbacks; callbacks.onReady(); return { setSelection() {}, destroy() {} }; });
  const app = mountLocationInputs({ provider, mapFactory, config, root, onRequest: request => requests.push(request) });
  await app.ready;
  const $ = id => root.getElementById(id);
  const submit = id => $(id).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  const input = (id, value) => { $(id).value = value; $(id).dispatchEvent(new Event('input', { bubbles: true })); };
  const fill = (raw = base) => { for (const [field, id] of Object.entries(ids)) $(id).value = raw[field]; };
  const search = async () => { input('address', 'Orem, Utah'); submit('search-form'); await tick(); };
  const choose = async () => { await search(); $('search-results').querySelector('button').click(); };
  return { root, $, submit, input, fill, search, choose, requests, handlers };
}

await test('Prefills the EIA electricity price and removes installation cost input', async () => {
  const f = await fixture();
  equal(f.$('electricity-price').value, String(DEFAULTS.electricityPriceUsdPerKwh));
  equal(DEFAULTS.electricityPriceUsdPerKwh, 0.1723);
  equal(f.$('installation-cost'), null);
});

for (const [name, raw, location] of [['VC-1 Orem', base, orem], ['VC-2 Omaha', warehouse, omaha]]) await test(`${name}: complete form handoff and repeated submission`, async () => {
  const f = await fixture({ provider: { search: async () => [location] } });
  f.fill(raw);
  await f.search();
  f.submit('estimate-form');
  equal(f.requests.length, 0); // Must confirm a match first.
  f.$('search-results').querySelector('button').click();
  let eventRequest;
  f.$('estimate-form').addEventListener('solar-map:request', event => { eventRequest = event.detail; });
  f.submit('estimate-form');
  equal(f.requests.length, 1);
  equal(eventRequest, f.requests[0]);
  f.submit('estimate-form');
  equal(f.requests[0], f.requests[1]);
  equal(f.$('roof-tilt').value, raw.roofTiltDeg);
  equal(f.$('roof-azimuth').value, raw.roofAzimuthDeg);
  assert(f.$('request-status').textContent.includes('PVWatts/NSRDB'));
});
await test('Every invalid spec input blocks form handoff, identifies the field and preserves entries', async () => {
  const f = await fixture();
  await f.choose();
  for (const [, field, value] of invalidCases) {
    f.fill({ ...base, [field]: value });
    f.submit('estimate-form');
    equal(f.requests.length, 0);
    assert(f.$(ids[field]).getAttribute('aria-invalid') === 'true', `Missing field error: ${field}`);
    assert(f.$(`${ids[field]}-error`).textContent);
    if (!['buildingType', 'shading', 'panelOption'].includes(field)) equal(f.$(ids[field]).value, value);
    if (field !== 'roofTiltDeg') equal(f.$('roof-tilt').value, base.roofTiltDeg);
  }
});
await test('An under-capacity roof shows a no-panel warning and does not hand off an estimate', async () => {
  const f = await fixture();
  await f.choose();
  f.fill({ ...base, usableRoofAreaSqFt: '10' });
  f.submit('estimate-form');
  equal(f.requests.length, 0);
  assert(f.$('roof-area-error').textContent.includes('No panel fits'));
  equal(f.$('roof-area').value, '10');
  assert(f.$('solar-result').hidden);
  equal(f.$('solar-result').textContent, '');
});
await test('Blank address and edited location invalidate handoff and pending lookup responses', async () => {
  let resolveSearch;
  const f = await fixture({ provider: { search: () => new Promise(resolve => { resolveSearch = resolve; }) } });
  f.fill();
  f.submit('search-form');
  assert(f.$('address-error').textContent);
  equal(f.root.activeElement.id, 'address');
  f.input('address', 'Orem');
  f.submit('search-form');
  assert(f.$('search-button').disabled);
  f.input('address', 'Omaha');
  resolveSearch([orem]);
  await tick();
  assert(!f.$('search-button').disabled);
  equal(f.$('search-results').children.length, 0);
  f.submit('estimate-form');
  equal(f.requests.length, 0);
});
await test('Lookup outage preserves inputs, removes old confirmation, and supports retry', async () => {
  let offline = false;
  const f = await fixture({ provider: { search: async () => { if (offline) throw new InputError('address-lookup-failed', 'Address lookup unavailable.'); return [orem]; } } });
  f.fill();
  await f.choose();
  offline = true;
  await f.search();
  assert(f.$('location-error').textContent.includes('lookup unavailable'));
  f.submit('estimate-form');
  equal(f.requests.length, 0);
  equal(f.$('roof-area').value, '700');
  equal(f.$('roof-tilt').value, '40');
  offline = false;
  await f.choose();
  f.submit('estimate-form');
  equal(f.requests.length, 1);
});
await test('Coordinate errors, outside-U.S. map point, and successful keyboard selection', async () => {
  let foreign = true;
  const f = await fixture({ provider: { reverse: async (latitudeDeg, longitudeDeg) => { if (foreign) throw new InputError('unsupported-location', 'Choose a U.S. point.'); return { ...orem, latitudeDeg, longitudeDeg }; } } });
  f.fill();
  f.$('latitude').value = '91'; f.$('longitude').value = '-111';
  f.submit('coordinate-form');
  assert(f.$('latitude-error').textContent);
  f.handlers.onPoint(49.2, -123);
  await tick();
  assert(f.$('location-error').textContent.includes('U.S.'));
  f.submit('estimate-form'); equal(f.requests.length, 0);
  foreign = false;
  f.$('latitude').value = '40.3'; f.$('longitude').value = '-111.7';
  f.submit('coordinate-form'); await tick();
  f.submit('estimate-form');
  equal(f.requests[0].location.latitudeDeg, 40.3);
  equal(f.requests[0].location.longitudeDeg, -111.7);
});
await test('Map load and tile failure show retry and preserve roof fields', async () => {
  let attempts = 0;
  let tileCallbacks;
  const f = await fixture({ mapFactory: async (_config, callbacks) => { attempts++; if (attempts === 1) throw new Error('CDN offline'); tileCallbacks = callbacks; callbacks.onReady(); return { setSelection() {}, destroy() {} }; } });
  f.fill();
  assert(!f.$('retry-map').hidden);
  assert(f.$('map-message').textContent.includes('unavailable'));
  f.$('retry-map').click(); await tick();
  equal(attempts, 2);
  tileCallbacks.onError();
  assert(!f.$('retry-map').hidden);
  equal(f.$('roof-area').value, '700');
  await f.choose();
  f.submit('estimate-form');
  equal(f.requests.length, 1); // Address path remains usable.
});
await test('Untrusted provider labels render as text and form edits emit invalidation', async () => {
  const f = await fixture({ provider: { search: async () => [{ ...orem, label: '<img src=x onerror=alert(1)>' }] } });
  f.fill();
  await f.choose();
  assert(!f.$('selected-location').querySelector('img'));
  assert(f.$('selected-location').textContent.includes('<img'));
  let invalidated = false;
  f.$('estimate-form').addEventListener('solar-map:request-invalidated', () => { invalidated = true; });
  f.input('roof-area', '800');
  assert(invalidated);
  f.submit('estimate-form');
  assert(!JSON.stringify(f.requests).includes('<img'));
});
await test('Mobile and desktop layouts keep the form within the viewport', async () => {
  const f = await fixture();
  for (const width of [390, 1440]) {
    f.root.defaultView.frameElement.style.width = `${width}px`;
    await tick();
    const viewport = f.root.documentElement.clientWidth;
    assert(f.root.documentElement.scrollWidth <= viewport, `Page overflows at ${width} CSS pixels`);
    for (const id of ['address', ...Object.values(ids)]) {
      const bounds = f.$(id).getBoundingClientRect();
      assert(bounds.left >= 0 && bounds.right <= viewport, `Control ${id} overflows at ${width} CSS pixels`);
    }
  }
});
await test('Close-match options require confirmation and disclose approximation without leaking the address', async () => {
  const close = { ...orem, label: 'Main Street, Orem, Utah', matchType: 'close' };
  const f = await fixture({ provider: { search: async () => [close, { ...omaha, matchType: 'close' }] } });
  f.fill();
  await f.search();
  assert(f.$('location-status').textContent.includes('exact address could not be confirmed'));
  equal(f.$('search-results').querySelectorAll('.search-result-note').length, 2);
  f.submit('estimate-form');
  equal(f.requests.length, 0);
  f.$('search-results').querySelector('button').click();
  assert(f.$('location-status').textContent.includes('Approximate'));
  equal(f.$('address').value, 'Orem, Utah');
  f.submit('estimate-form');
  equal(f.requests.length, 1);
  assert(f.requests[0].assumptions.some(item => item.code === 'approximate-location'));
  assert(!JSON.stringify(f.requests[0]).includes(close.label));
  assert(f.$('request-status').textContent.includes('approximate location'));
  f.handlers.onPoint(40.3, -111.7);
  await tick();
  f.submit('estimate-form');
  equal(f.requests.length, 2);
  assert(!f.requests[1].assumptions.some(item => item.code === 'approximate-location'));
});
await test('An address match with unconfirmed locality displays its qualification before selection', async () => {
  const result = { ...orem, matchType: 'close', matchNote: 'House and street match; city, state, or ZIP is unconfirmed.' };
  const f = await fixture({ provider: { search: async () => [result] } });
  await f.search();
  assert(f.$('search-results').textContent.includes(result.matchNote));
  f.$('search-results').querySelector('button').click();
  assert(f.$('location-status').textContent.includes('Verify the full address'));
});
await test('Editing a search while fallback is pending discards its suggestions and permits retry', async () => {
  let resolveFallback;
  const queries = [];
  const provider = createLocationProvider(config, {
    minIntervalMs: 0, wait: async () => {},
    fetchImpl: async url => {
      const query = new URL(url).searchParams.get('q');
      queries.push(query);
      if (queries.length === 1) return { ok: true, json: async () => [] };
      if (queries.length === 2) return new Promise(resolve => { resolveFallback = resolve; });
      return { ok: true, json: async () => [providerPlace(omaha)] };
    },
  });
  const f = await fixture({ provider });
  f.fill();
  f.input('address', '123 Main St, Orem, UT');
  equal(queries.length, 0); // No lookup while typing.
  f.submit('search-form');
  await tick();
  assert(resolveFallback);
  f.input('address', 'Omaha, Nebraska');
  resolveFallback({ ok: true, json: async () => [mainStreet] });
  await tick();
  equal(f.$('search-results').children.length, 0);
  f.submit('estimate-form');
  equal(f.requests.length, 0);
  f.submit('search-form');
  await tick();
  equal(f.$('search-results').children.length, 1);
  assert(f.$('search-results').textContent.includes('Omaha'));
});

document.getElementById('summary').textContent = `${passed} tests passed; ${failed} tests failed. Live provider and downstream estimate checks remain pending.`;
document.body.dataset.status = failed ? 'fail' : 'pass';
