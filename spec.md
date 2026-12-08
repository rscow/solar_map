## Solar Map

# Purpose

Provide a web-based screening estimate of rooftop solar electricity generation, system size, panel count, recommended panel tilt and azimuth, and approximate cost for a selected U.S. location.

The app is a planning and screening tool. It does not provide exact production forecasts, engineering designs, permits, installer quotes, or installation recommendations.

# Supported Scope

- The app supports locations in the United States.
- Results are estimates based on typical building, weather, panel, and cost assumptions.
- Existing-roof orientation is reported as a condition. The app does not claim that the roof itself can or should be physically reoriented.

# Users

- Homeowners considering or already operating rooftop solar equipment
- Building owners and property buyers
- Solar installation researchers and enthusiasts

# Screens

The main screen has a map that occupies most of the page.

- A left-side panel contains address or map-point selection, roof inputs, the prefilled electricity-price input, and the estimate button.
- The map shows the selected location.
- The results area presents a breakdown, major assumptions, and an overall uncertainty notice.
- Loading, address-not-found, no-irradiance-data, invalid-input, and map-provider-error states are shown with plain-language messages.
- The layout is responsive for desktop and mobile browsers.
- Roof properties are entered by the user; the app does not automatically detect roof geometry from the map.

# Platform and Structure

- Web application
- Uses a map and address-search provider that supports U.S. locations
- Uses National Solar Radiation Database solar irradiance data
- Stores no personal address history unless the user explicitly enables a future saved-search feature

# Inputs

## Location

- U.S. street address, or
- A latitude and longitude selected on the map
- Address searches expand configured city aliases in the locality portion only; `nsl` means `North Salt Lake`, case-insensitively, including the dotted `N.S.L.` form. Preserve the user's original search text and street name. Additional aliases can be maintained in `config.json`.
- Search with the full address first and remove apartment/unit details as needed. When a city prevents an address match, preserve the house number and street and relax the city within the supplied U.S. state or ZIP code before dropping the house number. Search for streets and then localities only after those address attempts. Keep explicit country qualifiers and never invent a state or city for an unknown abbreviation. Use at most six serialized queries per submitted search and show up to five distinct provider matches; never fabricate alternatives or perform searches while typing.
- Rank suggestions by agreement with both house number and street first, then street, then house number, using city, state, and ZIP agreement to break ties. Normalize common street-type and compass abbreviations for comparison without discarding directions. Keep searching past city-only or street-only hits while address attempts remain. A house-number match on a different street must not outrank a matching street just because its city matches.
- Label unresolved house/street matches and unconfirmed or conflicting city/state/ZIP context as close, approximate matches. Require explicit selection, prompt the user to check/refine the roof location on the map, and disclose an approximate selected location in downstream request assumptions. A matching house number alone is not proof of an exact address.

## Building

- Building type: residential, commercial, warehouse, or other
- Usable roof area in square feet
- Roof tilt in degrees
- Roof azimuth in degrees clockwise from north
- Approximate shading level: none, light, medium, or heavy

The user excludes unusable areas and setbacks from usable roof area.

## System

- Panel model or panel option
- Optional panel rated power in watts DC
- Optional panel area in square feet
- Electricity price in U.S. dollars per kWh, prefilled with the latest complete U.S. residential annual average and editable to match the user's utility rate. Clearing the field omits bill-savings output.

All primary inputs are labeled with units. Unknown building values use documented typical assumptions.

# Panel and System Assumptions

- The default estimate assumes a typical 400-watt DC panel.
- The default estimate assumes a typical panel size of 65.4 inches by 39.4 inches.
- Panel count is the whole number of panels that fit within usable roof area, with a 10-percent roof-area reserve.
- The estimate is area-based and does not guarantee a roof layout.
- System size is panel count multiplied by panel rated power in watts DC, converted to kW DC.

# Calculations

## Annual Energy

- Use PVWatts V8 with the NSRDB typical meteorological year (TMY) dataset for the validated coordinates.
- Show one annual AC production point estimate. Identify it as a TMY-based planning estimate, not an interannual range or a guarantee.
- Do not display a P10/P90 range or describe TMY data as weather-year variability.
- Use the PVWatts default 14-percent total system loss once. This includes its default shading component; the user's qualitative shading selection is disclosed but does not add another production adjustment.
- Use Standard modules (`module_type=0`) and a fixed roof-mounted array (`array_type=1`). Leave other unspecified PVWatts V8 inputs at provider defaults.
- Record the PVWatts version, NSRDB dataset and source, model configuration, and assumptions used for each estimate.

## Panel Configuration

- Recommend a panel tilt in degrees by comparing modeled annual generation at candidate tilt angles.
- Use candidate tilts of 0, 10, 20, 30, 40, 50, and 60 degrees at a fixed azimuth of 180 degrees clockwise from north. Keep location, system capacity, and other PVWatts settings constant across candidates.
- Recommend the candidate with the highest modeled annual AC production; if candidates tie, choose the smallest tilt.
- Keep the annual production estimate for the entered roof tilt and azimuth separate from the candidate comparisons. After choosing the recommended tilt, compare azimuth candidates of 0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, and 330 degrees clockwise from north at that tilt. Recommend the candidate with the highest modeled annual AC production; if candidates tie, choose the smallest azimuth.
- Recommend panel azimuth in degrees clockwise from north based on this candidate comparison. The roof azimuth used for the entered-roof production estimate remains separate from the recommended panel azimuth.
- If roof azimuth is unknown, assume a south-facing roof for a rough estimate.
- Show the entered roof tilt separately. Achieving a different panel tilt may require mounting hardware.
- Physical roof, structural, and mounting-hardware suitability are not assessed. Disclose this limitation and advise the user to confirm the recommended configuration with a qualified installer. If it is known that the roof cannot accept the configuration, report it as unsuitable.

## Cost

- Estimate installation cost as system size in watts DC multiplied by a U.S. typical cost-per-watt DC assumption. Installation cost is a result, not a user input.
- Estimate lifetime ownership cost as installation cost plus maintenance and inverter replacement assumptions over a configured service life.
- When an electricity price is provided, estimate annual electricity-bill savings by multiplying the annual AC production point estimate by that price. Assume each generated kWh offsets one purchased kWh, and show one gross estimate in U.S. dollars per year. Omit this output if no electricity price is provided.
- Treat savings as a gross estimate, not a guaranteed bill reduction; exclude fixed charges, time-of-use pricing, export compensation, financing, incentives, and taxes.
- Show estimated savings separately from installation and lifetime ownership costs; do not subtract savings from the lifetime ownership cost.
- Label all currency values in U.S. dollars.

## Typical Assumptions

- Standard PVWatts V8 system-loss assumption: 14 percent total, including the model's default shading component
- The selected `none`, `light`, `medium`, or `heavy` shading label is disclosed but is not mapped to an additional loss factor
- Prefill electricity price with $0.1723 US/kWh, based on the U.S. residential average of 17.23 cents/kWh for 2025 reported in the [EIA Electric Power Annual, Table 2.10](https://www.eia.gov/electricity/annual/table.php?t=epa_02_10.html). This national average is editable and may differ from the selected location's actual utility rate.
- Analysis period: 25 years
- Panel degradation: 0.5 percent per year
- U.S.-dollar costs are planning estimates and may not reflect local labor or permit rates

# Outputs

- Usable roof area in square feet
- Estimated panel count
- Estimated system size in kW DC
- Recommended panel tilt in degrees
- Recommended panel azimuth in degrees, when enough data is available
- Estimated annual AC production point estimate in kWh/year
- Estimated installation cost in U.S. dollars
- Estimated lifetime ownership cost in U.S. dollars
- Estimated annual electricity-cost savings in U.S. dollars/year, if an electricity price is available
- The NSRDB data source and period used
- Major assumptions and an explanation that results are estimates rather than quotes

# Data and Availability

- Use PVWatts V8 with the NSRDB TMY dataset and validated latitude/longitude coordinates. Record the model version, exact weather-data source, configuration, and assumptions.
- Use a server-side proxy for PVWatts requests. Keep the required API key out of browser code and source control.
- The Vercel `POST /api/pvwatts` function accepts latitude, longitude, system capacity in kW DC, tilt in degrees, and azimuth in degrees. It calls the fixed PVWatts V8 endpoint with `dataset=nsrdb` and the server-only `PVWATTS_API_KEY`; it must not accept a caller-supplied URL, API key, or other unrecognized fields.
- Apply `module_type=0`, `array_type=1`, and the 14-percent total system loss once. Convert an input azimuth of 360 degrees to 0 degrees for the PVWatts request while retaining the entered value in the displayed inputs. Leave other unspecified PVWatts inputs at V8 defaults and preserve provider-reported inputs, excluding credentials, with the result.
- Return annual AC production in kWh for the entered roof configuration, seven tilt-candidate production values, twelve azimuth-candidate production values at the recommended tilt, recommended tilt and azimuth, dataset, model version, weather source, configuration, and warnings. Tilt candidates use a fixed azimuth of 180 degrees clockwise from north; azimuth candidates use the selected tilt. All candidates use the same location, capacity, and model settings. Represent invalid requests, missing server configuration, timeouts, and provider failures with explicit non-success responses.
- Each estimate makes one entered-roof request, seven tilt-candidate requests, and twelve azimuth-candidate requests to PVWatts in two candidate-search stages. No application-wide rate limiter is configured; keep the serverless deployment access-restricted until a shared rate limiter is in place.
- Reference documentation: [PVWatts V8 API](https://developer.nlr.gov/docs/solar/pvwatts/v8/), [PVWatts system losses](https://pvwatts.nlr.gov/docs/help_system_sysloss.php), and [NLR weather-file uncertainty guidance](https://samrepo.nlr.gov/help/pvuncertainty.html).
- Address lookup, map display, and irradiance data failures should return nonblocking messages and preserve entered values.

# Validation

## VC-1: Average Utah residential roof

### Inputs

- Location: Orem, Utah
- Building type: Residential
- Usable roof area: 700 square feet
- Roof tilt: 40 degrees
- Roof azimuth: 90 degrees clockwise from north
- Shading: Light
- Panel rating: 400 watts DC
- Electricity price: $0.15/kWh

### What to test

1. Enter the address and verify that it resolves to a U.S. location in Orem, Utah.
2. Enter all inputs and run the estimate.
3. Independently calculate the panel count from the default panel area:
   - Default panel area: 65.4 inches x 39.4 inches = 17.894 square feet/panel
   - Area after the 10-percent reserve: 700 square feet x 0.90 = 630 square feet
   - Maximum area-based panel count: floor(630 / 17.894) = 35 panels
4. Independently calculate system size: 35 panels x 400 watts DC / 1,000 = 14.0 kW DC.
5. Run PVWatts V8 for the Orem coordinates using the NSRDB TMY dataset, Standard modules, and a fixed roof-mounted array. Verify that the annual production estimate uses the entered roof tilt and azimuth, that seven tilt candidates from 0 to 60 degrees in 10-degree increments are evaluated at a fixed azimuth of 180 degrees clockwise from north, and that twelve azimuth candidates from 0 to 330 degrees in 30-degree increments are evaluated at the recommended tilt. Verify that each recommendation matches the highest candidate output and that the 14-percent total system loss is applied once per modeled configuration. Disclose the light-shading selection without applying an additional shading factor.
6. Verify that the results show entered roof tilt and azimuth separately from recommended panel tilt and azimuth, and disclose that physical roof suitability is not assessed.
7. Recalculate annual electricity-cost savings from the production estimate and $0.15/kWh only when the savings output is claimed.
8. Recalculate installation cost and lifetime ownership cost from the assumptions shown in the result, and confirm that incentives, financing, taxes, and exact bill savings are excluded.

### What should happen

- The app returns a completed estimate for Orem, Utah.
- The panel count is 35 panels.
- The system size is 14.0 kW DC.
- The usable roof area is 700 square feet.
- The entered roof tilt is 40 degrees.
- The entered azimuth is 90 degrees clockwise from north.
- The recommended panel tilt is approximately 40 degrees.
- The recommended panel azimuth is approximately 180 degrees clockwise from north.
- Annual AC production is shown as one estimate from the NSRDB TMY dataset, with the model version and weather source recorded. It is not presented as an interannual range.
- Installation cost is estimated at $35,000 US.
- Lifetime ownership cost is estimated at $49,000 US over 25 years.
- Annual electricity savings are the production point estimate multiplied by $0.15 US/kWh and are labeled as a gross estimate in U.S. dollars per year.
- The cost estimate uses $2.50 US/watt DC installation cost, $15 US/kW DC/year maintenance cost, and 25 percent of initial installation cost for inverter replacement.
- Recommended panel tilt and azimuth are shown in degrees, or the app clearly explains if the amount of input or irradiance data is insufficient. Physical roof, structural, and mounting-hardware suitability are explicitly not assessed.
- The entered 40-degree roof tilt and 90-degree azimuth remain visible as user inputs.
- Costs are labeled in U.S. dollars, and annual savings are labeled in U.S. dollars/year.
- The result identifies NSRDB, the data period used, major assumptions, and that the result is a planning estimate.
- The values are screening estimates, not guaranteed production or financial results.

### How to know it worked

- Panel count and system size match the independent calculations above.
- The annual production value is reproducible with the recorded coordinates, PVWatts configuration, dataset, and weather source.
- All quantities include units.
- The 25-year lifetime-cost calculation is reproducible from the assumptions shown.
- The app does not describe the estimate as an engineering design or exact installer quote.

## VC-2: Average Nebraska warehouse

### Inputs

- Location: Omaha, Nebraska
- Building type: Warehouse
- Usable roof area: 3,000 square feet
- Roof tilt: 2.5 degrees
- Roof azimuth: 180 degrees clockwise from north
- Shading: Light
- Panel rating: 400 watts DC
- Electricity price: $0.15/kWh

### What to test

1. Enter the address and verify that it resolves to a U.S. location in Omaha, Nebraska.
2. Enter all inputs and run the estimate.
3. Independently calculate the panel count:
   - Default panel area: 65.4 inches x 39.4 inches = 17.894 square feet/panel
   - Area after the 10-percent reserve: 3,000 square feet x 0.90 = 2,700 square feet
   - Maximum area-based panel count: floor(2,700 / 17.894) = 150 panels
4. Independently calculate system size: 150 panels x 400 watts DC / 1,000 = 60.0 kW DC.
5. Run PVWatts V8 for the Omaha coordinates using the NSRDB TMY dataset, Standard modules, and a fixed roof-mounted array. Verify that the annual production estimate uses the entered roof tilt and azimuth, that seven tilt candidates from 0 to 60 degrees in 10-degree increments are evaluated at a fixed azimuth of 180 degrees clockwise from north, and that twelve azimuth candidates from 0 to 330 degrees in 30-degree increments are evaluated at the recommended tilt. Verify that each recommendation matches the highest candidate output and that the 14-percent total system loss is applied once per modeled configuration. Disclose the light-shading selection without applying an additional shading factor.
6. Verify that the warehouse type does not alter the energy calculation unless a documented calculation model is added.
7. Verify that the result distinguishes the nearly flat 2.5-degree roof tilt from mounting equipment that would achieve a recommended tilt.
8. Recalculate annual electricity-cost savings from the annual production estimate and $0.15/kWh if the savings output is included.
9. Recalculate installation cost and lifetime ownership cost from the assumptions displayed by the app.

### What should happen

- The app returns a completed estimate for Omaha, Nebraska.
- The panel count is 150 panels.
- The system size is 60.0 kW DC.
- The usable roof area is 3,000 square feet.
- The entered roof tilt is 2.5 degrees.
- The entered azimuth is 180 degrees clockwise from north, which is south-facing.
- The recommended panel tilt is approximately 35-40 degrees.
- The recommended panel azimuth is approximately 180 degrees clockwise from north.
- Annual AC production is shown as one estimate from the NSRDB TMY dataset, with the model version and weather source recorded. It is not presented as an interannual range.
- Installation cost is estimated at $150,000 US.
- Lifetime ownership cost is estimated at $210,000 US over 25 years.
- Annual electricity savings are the production point estimate multiplied by $0.15 US/kWh and are labeled as a gross estimate in U.S. dollars per year.
- The cost estimate uses $2.50 US/watt DC installation cost, $15 US/kW DC/year maintenance cost, and 25 percent of initial installation cost for inverter replacement.
- The entered 2.5-degree roof tilt and 180-degree azimuth remain visible.
- Recommended panel tilt is shown only after the app evaluates candidate tilt angles, or the app clearly states that no reliable recommendation is available.
- Costs are labeled in U.S. dollars and are identifiable as installation or lifetime ownership estimates.
- The result identifies NSRDB, the data period, assumptions, and uncertainty.
- The values are screening estimates, not guaranteed production or financial results.

### How to know it worked

- Panel count and system size match the independent calculations above.
- The annual production value is reproducible with the recorded coordinates, PVWatts configuration, dataset, and weather source.
- The 150-panel layout is identified as area-based rather than guaranteed.
- All quantities include units.
- Warehouse type affects only documented display or cost categorization and does not silently change the energy model.
- The app does not present exact installation or lifetime costs.

## Negative and Breakage Tests

### Close address matches

**What to test:** Mock a full address with no matches followed by several street matches. Repeat with apartment details, a misspelled street that only resolves at locality level, a street/city returned for the original house address, duplicate results, no matches at any level, and a provider outage. Search addresses containing `nsl`, `NSL`, and `N.S.L.` with and without commas, including Utah grid streets. Test unknown city abbreviations with a supplied state, conflicting city/state results, matching house numbers on different streets, and matching street names with different compass directions. Edit the search while a fallback is pending and submit a new search after it finishes.

**What should happen:** Expand city aliases only in the city portion of an address. Keep the house number and street when relaxing an unrecognized city within the supplied state or ZIP code, before falling back to street-only queries. Rank house/street agreement ahead of city/state agreement. Return up to five distinct U.S. provider matches, clearly label approximate locations, and accept none until the user selects an option. Preserve roof inputs and the entered query. If a close match is used, show the approximation in the selection status and the request assumptions, without including the address in the estimate request. Map refinement replaces that approximation. Empty searches and provider failures retain clear error states; failed provider requests do not trigger progressively broader searches.

**How to know it worked:** Requests remain serialized and spaced by at least 1.1 seconds, repeated searches use the page-memory cache, empty/malformed/foreign results never become confirmed locations, and responses to an edited query never replace the current location. The Orem and Omaha input validation cases continue to pass. Exact addresses and typo corrections remain limited by provider coverage.

### Missing and invalid required inputs

**What to test:** Run each of these variations independently: blank address, address outside the United States, negative roof area, roof area of 10 square feet, roof tilt below 0 degrees, roof tilt above 90 degrees, negative or 0-watt panel rating, negative azimuth, azimuth above 360 degrees, negative electricity price, and nonnumeric input.

**What should happen:** The app does not calculate or display a successful estimate. It shows a clear field-specific or location-specific validation message and preserves the other entered values.

**How to know it worked:** No panel count, system size, annual energy, or cost estimate is returned for an invalid submission. The test can be passed only if focus or error text identifies the failed field and the app remains usable.

### Unfillable or under-capacity roof

**What to test:** Enter 10 square feet of usable roof area with a 400-watt DC panel.

**What should happen:** The app reports that no standard panel fits and does not fabricate a panel count or system size.

**How to know it worked:** The result is a clear capacity warning, with panel count 0 panels or an equally explicit no-installation result, and no annual-cost estimate presented as applicable.

### Provider and data failures

**What to test:** Disconnect or mock a failure for address lookup, map-provider loading, and NSRDB retrieval.

**What should happen:** The app shows a plain-language provider or data-unavailable state, preserves entered inputs, and does not substitute false irradiance or cost data.

**How to know it worked:** Each failure state is visible, no estimate is presented as complete, and the user can retry or correct the input.

### PVWatts proxy

**What to test:** Send valid and invalid JSON requests to `POST /api/pvwatts` with the provider mocked. Verify the entered-roof estimate and all seven tilt candidates use the same coordinates, system capacity, and model settings, with tilt candidates at a fixed azimuth of 180 degrees clockwise from north. Verify the twelve azimuth candidates use the selected tilt and same model settings. Also test a missing `PVWATTS_API_KEY`, an upstream timeout or error, a failed candidate, and a response without annual production or model-version metadata.

**What should happen:** The route accepts only the documented fields and valid PVWatts ranges, calls only the fixed PVWatts V8 endpoint, applies the NSRDB dataset and 14-percent system loss to each modeled configuration, and returns the entered-roof estimate plus a recommendation from the highest-producing candidate, or an explicit error if any required configuration fails.

**How to know it worked:** No API key appears in the browser response or returned configuration; every successful result contains annual AC production, all seven candidate tilts, all twelve candidate azimuths and outputs, the recommended tilt and azimuth, the NSRDB dataset and weather source, the model version, and the configuration used.

### NSRDB TMY data unavailable

**What to test:** Mock the PVWatts response when NSRDB TMY data is unavailable for a valid location.

**What should happen:** The app displays an explicit data-unavailable message and does not fabricate an annual production estimate or range.

**How to know it worked:** No production or savings value is displayed as successful, the provider failure is clear, and entered inputs remain available for retry.

### Boundary and repeatability tests

**What to test:** Submit each valid case twice without changing inputs. Then vary only usable roof area to determine that panel count does not increase unexpectedly after available area is exhausted.

**What should happen:** The result is repeatable under the same data source and assumptions. Panel count changes only with the 10-percent reserve and default panel area rules.

**How to know it worked:** Repeated results match under the same provider data, and panel-count or system-size differences follow the independent area calculation.

# Out of Scope

- Locations outside the United States
- Automatic roof detection or roof-layout guarantees
- Engineering, permitting, or electrical-system design
- Exact installation labor quotations
- Roof modification design
- Financial guarantees
- Financing, incentives, tax treatment, and exact electricity-bill savings

# Nonfunctional Requirements

- Results should be produced in under 10 seconds for a typical connected request, excluding prolonged provider outages.
- The interface must have keyboard-accessible inputs and controls.
- The interface must work on common desktop and mobile browsers.
- Input and provider errors must be shown without clearing all user inputs.
- No unverified irradiance, cost, or orientation value should be presented as exact.

# Team Workflow

## Initial Location and Input Implementation

Zach approved the initial stack and request contract on December 5, 2026. The app uses plain HTML, CSS, and JavaScript modules, Leaflet (version 1.9.4), OpenStreetMap tiles, and Nominatim for manual address searches and reverse lookup. Provider URLs are configured in `config.json`. This is a local, single-user student prototype; public deployment requires a provider plan or a proxy enforcing application-wide usage limits. Public Nominatim requests are serialized, spaced by at least 1.1 seconds, and cached only in page memory; address autocomplete and persistent address history are not implemented. Searches and map selections send the entered address or coordinates to the configured provider. Attribution is displayed on the map.

In the initial location/input stage, preparing an estimate only validated inputs and emitted a request. The current app also connects the solar and cost modules described in the Result contract; deterministic checks and live-provider verification are tracked separately.

### Request contract

`buildEstimateRequest(rawInputs, confirmedLocation)` in `src/inputs.js` returns either `{ ok: true, request }` or `{ ok: false, errors }`. Each error contains `code`, `field`, and `message`. Codes currently include `invalid-input`, `location-required`, `unsupported-location`, and `roof-under-capacity`; the location provider also uses `address-not-found` and `address-lookup-failed`. Map-provider failures are displayed separately and preserve inputs.

The `request` contains these fields:

| Field | Type and meaning |
| --- | --- |
| `location.latitudeDeg`, `location.longitudeDeg` | Finite WGS84 coordinates in degrees; longitude spans -180 degrees to 180 degrees, latitude spans -90 degrees to 90 degrees. |
| `location.countryCode` | `US`, checked against the location provider's country code. Reverse lookup retains the selected coordinates rather than snapping them to a nearby address. |
| `building.type` | `residential`, `commercial`, `warehouse`, or `other`. |
| `building.usableRoofAreaSqFt` | Positive usable area in square feet, before the specified 10 percent reserve. |
| `building.roofTiltDeg` | Entered roof tilt from 0 degrees to 90 degrees. |
| `building.roofAzimuthDeg` | Roof azimuth from 0 degrees to 360 degrees clockwise from north; blank assumes 180 degrees, recorded in assumptions. Both north endpoints are accepted. |
| `building.shading` | `none`, `light`, `medium`, or `heavy`; disclose the user's selection, but do not apply a separate shading loss factor. |
| `panel.option` | `typical` or `custom`, a descriptive selection. Numerical overrides apply to either option. |
| `panel.ratedPowerWattsDc` | Positive rating in watts DC; blank uses 400 watts DC. |
| `panel.areaSqFt` | Positive panel area in square feet; blank uses the unrounded conversion of 65.4 inches × 39.4 inches to square feet (approximately 17.894 square feet). |
| `costs.electricityPriceUsdPerKwh` | Optional nonnegative price in U.S. dollars per kWh. The form prefills the EIA 2025 U.S. residential average of $0.1723 US/kWh; the user may edit or clear it. A blank value is omitted; zero is retained. |
| `assumptions` | Array of `{ code, message }` entries disclosing applied input defaults. |

Defaults and the roof reserve are centralized in `DEFAULTS` in `src/inputs.js`, following this spec. Building type, roof area, tilt, and shading must be entered because no typical values for them are defined. A roof unable to hold even one panel after the reserve is rejected by an input capacity guard; panel count and system-size calculations remain the solar module's responsibility.

The form emits the bubbling `solar-map:request` event with `event.detail` set to the validated request. It also emits `solar-map:request-invalidated` whenever inputs or location change or a new submission begins, allowing downstream results to be cleared. Integrators can instead inject an `onRequest(request)` callback into `mountLocationInputs`. No address, provider label, or address history is included in the request. Returned assumptions must accompany downstream results.

Nominatim reverse lookup identifies a nearby mapped object, rather than performing an exact boundary or parcel test. Country checks are suitable for this screening prototype and cannot certify a boundary location. Exact country polygons can replace this provider check if the team later needs stricter border behavior.

## Result contract

The location and input module returns the validated request as `{ ok: true, request }` or as `{ ok: false, errors }`. Downstream solar and cost modules consume that `request`; they must not require or receive the original address.

### Solar success result

`estimateSolar(request, options)` returns the following object directly. It does not return an address or wrap the result in `ok: true`.

| Field | Type and unit |
| --- | --- |
| `usableAreaAfterReserveSqFt` | Finite number in square feet after the 10-percent roof-area reserve |
| `panelCount` | Nonnegative whole panel count |
| `systemCapacityKwDc` | Finite number in kW DC from panel count multiplied by `panel.ratedPowerWattsDc` and divided by 1,000 |
| `annualAcKwh` | Finite number in kWh/year for the entered roof tilt and azimuth |
| `dataset` | String; `nsrdb` |
| `modelVersion` | PVWatts V8 model-version string |
| `weatherDataSource` | NSRDB weather-source string |
| `solarResourceFile` | Weather-resource file string, or `null` |
| `configuration` | Provider configuration object for the entered roof model |
| `warnings` | Array of provider warning strings |
| `assumptions` | Array of `{ code, message }` assumption objects |
| `tiltOptimization` | `{ recommendedTiltDeg, azimuthDeg, candidates }`; `candidates` contains exactly `{ tiltDeg, annualAcKwh }` entries for 0, 10, 20, 30, 40, 50, and 60 degrees |
| `azimuthOptimization` | `{ recommendedAzimuthDeg, tiltDeg, candidates }`; `candidates` contains exactly `{ azimuthDeg, tiltDeg, annualAcKwh }` entries for 0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, and 330 degrees |

Candidate `annualAcKwh` values are finite numbers in kWh/year. `tiltDeg` and `azimuthDeg` are degrees; azimuth is clockwise from north. All assumptions and warnings must accompany successful presentation of the result.

### Solar error result

Solar modules return failures as a `SolarEstimateError` with string `code`, human-readable `message`, and no success-shaped result. The request contract and provider boundary use these codes:

- `invalid-input`: A downstream module received values that do not satisfy the validated request contract.
- `invalid_request`: The PVWatts proxy rejected a malformed or out-of-range request.
- `roof-under-capacity`: No standard panel fits after the 10-percent reserve.
- `system-capacity-out-of-range`: The calculated system capacity is outside PVWatts V8 limits.
- `service-unavailable`: The browser cannot reach the PVWatts proxy or a required local service.
- `invalid-provider-response`: The proxy or provider response omits or misstates required solar result fields.
- `provider_timeout`: The PVWatts provider did not respond before the timeout.
- `provider_unavailable`: PVWatts could not be reached or a required provider response could not be collected.
- `provider_error`: PVWatts returned an upstream provider error.
- `missing_annual_output`: PVWatts omitted annual AC production.
- `missing_model_version`: PVWatts omitted model-version metadata.
- `missing_weather_source`: PVWatts omitted weather-source metadata.
- `inconsistent_provider_source`: Candidate configurations reported inconsistent source metadata.
- `service_not_configured`: The server lacks the required PVWatts API key or service configuration.
- `unsupported_media_type`: The proxy did not receive JSON.
- `method_not_allowed`: The proxy was called with an unsupported HTTP method.

The browser must display the provider or data-unavailable state and preserve the existing request inputs. It must not expose a server API key or present partial provider candidates as a completed estimate.

### Cost success result

The cost module receives the original validated request and the complete solar success result. It returns the following object directly. It does not duplicate or recalculate panel count or solar production.

| Field | Type and unit |
| --- | --- |
| `installationCostUsd` | Finite number in U.S. dollars |
| `lifetimeOwnershipCostUsd` | Finite number in U.S. dollars over the displayed analysis period |
| `annualBillSavingsUsdPerYear` | Finite number in U.S. dollars per year; required only when `request.costs.electricityPriceUsdPerKwh` is present |
| `assumptions` | Array of `{ code, message }` objects documenting cost and lifetime assumptions |
| `warnings` | Array of cost limitation strings |

Installation cost is calculated as system capacity in kW DC multiplied by 1,000 watts/kW and by the configured $2.50 US/watt DC planning rate; it is not supplied in the request. Lifetime ownership cost is installation cost plus 25 years of maintenance at $15 US/kW DC/year plus 25 percent of initial installation cost for inverter replacement. A supplied electricity price produces gross annual bill savings as `annualAcKwh × electricityPriceUsdPerKwh`; it is omitted for a missing or blank price. Costs and savings remain separate fields.

### Cost error result

The cost module throws a `CostEstimateError` with string `code`, human-readable `message`, and no success-shaped result. Use these codes:

- `invalid-cost-input`: The electricity price is negative, nonnumeric, or otherwise outside the request contract.
- `missing-solar-result`: A required solar success field or annual AC production value was not supplied.
- `invalid-solar-result`: The supplied solar result conflicts with the request or required units.
- `cost-assumptions-not-configured`: A required numeric cost assumption or analysis-period value is unavailable.

Cost and savings values must use U.S. dollars and the units above. Invalid electricity-price input must produce a field-specific request validation error before provider or cost calculation work.

## Team Ownership

- **Location and inputs:** Own map/address selection, coordinate resolution, roof and building inputs, and input validation. Zach will work on this section.
- **Solar data and estimates:** Own the NSRDB integration, panel sizing, annual energy estimates, and panel tilt/azimuth recommendations. Russell will work on this section.
- **Costs and results:** Own installation and lifetime cost estimates, optional bill-savings estimates, and presentation of results, assumptions, and uncertainty. Dallin will work on this section. 
- Each owner documents their module's inputs, outputs, assumptions, error states, and tests. Team members cross-review changes, and integration duties rotate.

## Shared Data Flow and Contracts

The application flow is: location and inputs → solar estimate → cost estimate → results. Agree on shared request, result, and error contracts before implementing modules in parallel.

- Resolve an address or map selection to validated coordinates before sending it to the solar estimator. Pass roof, building, panel, and optional electricity-price inputs with explicit units; installation cost is calculated by the cost module.
- The solar estimate returns panel count, system size, one annual AC production estimate from NSRDB TMY, recommended tilt and azimuth when supported, PVWatts version, weather source, assumptions, and warnings.
- The cost estimate consumes the solar result and optional electricity price. It calculates installation cost, lifetime ownership cost, and—when a price is provided—one annual bill-savings estimate. Keep savings separate from costs.
- Represent invalid input, address lookup, map-provider, and irradiance-data failures explicitly. Preserve user inputs and do not return a success-shaped estimate when required data is unavailable.
- Use the units and defaults in this specification at module boundaries. Do not duplicate or silently alter assumptions across modules; return the assumptions used with each estimate.

## Stages

1. **Agree on contracts:** Confirm module inputs and outputs, units, defaults, assumptions, and failure behavior as a team.
2. **Build a thin end-to-end flow:** Connect location selection through result display using deterministic mock data before adding live providers or full calculations.
3. **Implement in parallel:** Develop the three owned areas against the shared contracts; keep provider integrations behind module boundaries.
4. **Integrate incrementally:** Merge small changes frequently and use cross-module reviews to catch contract mismatches early.
5. **Validate together:** Run module and contract tests, then the applicable validation cases in this specification. Use deterministic fixtures for repeatable calculation tests and test live-provider behavior separately.
6. **Polish the complete flow:** Verify error states, preservation of entered values, accessibility, responsive behavior, source attribution, and clear presentation of assumptions and uncertainty.
