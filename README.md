# Solar Map

Zach's location and input module for the rooftop solar screening app in `spec.md`.

## Run locally

Serve the repository over HTTP with a static file server. For example, with Python installed:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Open [Solar Map on localhost, port 8000](http://127.0.0.1:8000). ES modules and provider requests require HTTP; opening `index.html` directly is not supported. This Python static server runs only the front end; it does not serve the `/api/pvwatts` estimate function. Use `npx vercel dev` and its local URL to test solar estimates. Internet access is needed for the map library, tiles, and address lookup. If Python is not on PATH, use the full path to your installed Python executable or another static server.

## PVWatts serverless route

Vercel deploys `api/pvwatts.js` as `POST /api/pvwatts`. It accepts coordinates, system capacity in kW DC, panel tilt in degrees, and panel azimuth in degrees. The route calls the fixed PVWatts V8 endpoint with the NSRDB TMY dataset, Standard modules, a fixed roof-mounted array, and the 14-percent total system loss. It reads `PVWATTS_API_KEY` from the server environment. Each estimate models the entered roof configuration plus seven candidate tilt configurations at a fixed azimuth of 180 degrees clockwise from north. The result is a TMY-based point estimate, not a weather-year range.

For local function testing, add `PVWATTS_API_KEY` to the linked Vercel project's Development environment, run `npx vercel pull --environment=development` to refresh Vercel's local project and environment cache, then run `npx vercel dev`. Restart the dev server after changing environment variables. Do not use the Python static server to test the API route; it serves the front end but does not execute Vercel Functions. Each estimate makes 20 PVWatts requests: one entered-roof estimate, seven tilt candidates, then twelve azimuth candidates. There is no application-wide rate limiter yet. Keep Vercel Deployment Protection enabled and do not share a public deployment until a shared rate limiter is configured.

## Current scope

- Address search with explicit result confirmation, close-match suggestions when a full address cannot be found, a clickable map, and keyboard-accessible coordinate entry.
- U.S. country checks, unit-labeled building/roof/panel inputs, and a prefilled, editable electricity price.
- Field-specific validation, a roof-capacity guard, retryable provider errors, and preserved inputs.
- Validated requests for Russell's solar module and Dallin's cost/results module. The request and error contracts are documented in `spec.md`.

The app calculates panel count and system size, requests a PVWatts TMY point estimate for the entered roof configuration, compares seven candidate panel tilts at a fixed south-facing azimuth, then compares twelve candidate panel azimuths at the recommended tilt. It pre-fills an editable electricity price with the EIA 2025 U.S. residential average ($0.1723 US/kWh); installation cost is calculated and shown in results, not entered by the user. Costs and savings remain owned by Dallin's cost/results module. Results explicitly state that physical roof, structural, and mounting-hardware suitability are not assessed. Map or search failure never substitutes a location.

## Integrate

```javascript
document.getElementById('estimate-form').addEventListener('solar-map:request', event => {
  const request = event.detail; // Coordinates and unit-specific inputs; no address.
  // Send to the solar module, then the cost module when available.
});
document.getElementById('estimate-form').addEventListener('solar-map:request-invalidated', () => {
  // Clear downstream results so changed inputs cannot leave stale estimates visible.
});
```

`src/inputs.js` contains pure validation and centralized input defaults. `src/address-search.js` interprets addresses and ranks matches; `src/location.js` adapts the geocoder. `src/map.js` adapts Leaflet. `src/app.js` connects the form and dependencies; `src/main.js` supplies live providers. Tests inject deterministic providers at the same boundary.

## Provider limits and privacy

Provider endpoints can be changed in `config.json` without changing application code. The configured services are [Leaflet](https://leafletjs.com/), OpenStreetMap tiles, and Nominatim. Review the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/) and [tile policy](https://operations.osmfoundation.org/policies/tiles/) before use. This local prototype makes only manual lookups, serializes requests with at least 1.1 seconds between starts, caches responses in page memory, and shows attribution. It does not prefetch tiles or implement autocomplete. Limits apply across all users of an application: use a proxy with application-wide rate limiting and caching or a suitable hosted provider before shared deployment. Avoid sending confidential addresses to public services.

Searches transmit addresses, and map/coordinate selections transmit coordinates, to the provider. Neither is persisted in browser storage or sent to the estimate module. Reverse lookup returns a nearby mapped address; its country code is a screening check, not an exact parcel/border determination. Confirm the selected map marker.

City aliases are configured in `config.json`; `nsl` expands to `North Salt Lake`, including mixed-case and dotted forms, only when used as a city. The text the user typed stays in the field. Searches prioritize the house number and street: try the full address, omit unit details, then relax a problematic city within the supplied state or ZIP code while retaining the house and street. Broader street and locality searches follow only after those attempts, with at most six serialized queries. Ambiguous addresses are easier to interpret when commas separate the street, city, and state; unknown city acronyms are never guessed.

Results are ranked by house-and-street agreement, then street, then house number, with city/state/ZIP agreement breaking ties. Common street and compass abbreviations are normalized, retaining east/west and other directional distinctions. A city-only result does not stop attempts to find the house address. All queries retain the provider's U.S. restriction and use the same cache and rate limiter. Up to five distinct matches are shown. Unresolved house/street or locality context is labeled approximate; select one and refine the marker at your roof. Approximation is disclosed in the estimate request assumptions. Exact addresses remain limited by provider coverage. Provider outages show an error instead of triggering broader searches.

## Validation

Open [the deterministic validation runner on localhost, port 8000](http://127.0.0.1:8000/tests/validation.html). It exercises the Orem and Omaha inputs from the spec, defaults, boundaries, invalid entries, request privacy, address/coordinate selection, stale responses, repeatability, and provider failure/retry. It never contacts live map or geocoding services.

With Python and Chrome or Edge installed, the same suite can run automatically:

```powershell
python tools/validate.py
```

The script starts a temporary loopback server and launches a browser in headless mode. Deterministic solar-module and proxy tests run separately with Node. Live multi-scenario PVWatts validation and cost estimates remain pending. A manual live smoke check should search Orem, Utah and Omaha, Nebraska, confirm each marker, select a U.S. map point, and retry with internet access disabled. Do not treat fixture results as live-provider validation.
