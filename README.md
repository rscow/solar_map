# IMPORTANT 
OPEN WITH THIS LINK: https://solarmap-ivory.vercel.app/ 
Our app uses an API, so the static server does not function. If you try to open using the link on GitHub, it will not estimate anything and you will get an error. 


# Solar Map

Solar Map is a U.S. rooftop-solar screening app. Choose a location, enter basic roof details, and get an estimate of solar production, system size, panel configuration, and approximate costs and savings.

## Who it's for

Solar Map is for homeowners, property buyers, building owners, and others exploring rooftop solar at an early planning stage. It can help compare a few potential configurations before talking with a qualified solar installer.

## What it estimates

- Panel count and system size from the usable roof area you enter. The calculation uses typical panel dimensions and reserves 10% of that area; it does not create or verify a roof layout.
- Annual AC electricity production using PVWatts V8 and NSRDB typical meteorological year (TMY) data.
- Panel tilt and azimuth recommendations based on modeled production.
- Estimated installation cost, lifetime ownership cost, and gross annual electricity-bill savings.

## Important limitations

- This is a screening estimate, not an engineering design, installer quote, permit document, or guarantee of production or savings.
- Roof area, tilt, azimuth, and shading are user-provided; the app does not detect roof geometry from the map. Confirm that the roof and mounting hardware can accommodate any recommended configuration with a qualified installer.
- Production is a single TMY-based annual estimate, not a range of possible weather years. PVWatts applies its 14% default system loss, including its default shading component; the selected qualitative shading level does not add another loss adjustment.
- Installation cost uses a planning assumption of $2.50 US per watt DC. Lifetime ownership cost includes assumed maintenance and inverter replacement over 25 years; actual costs vary by location and system.
- Electricity price is prefilled at $0.1723 US/kWh, the EIA's 2025 U.S. residential average. It is editable or can be cleared to omit savings. Savings assume each generated kWh offsets one purchased kWh and exclude fixed charges, time-of-use rates, export compensation, incentives, financing, and taxes. Costs and savings are shown separately; the app does not calculate payback.
- Only U.S. locations are supported.

## Run locally

Serve the repository over HTTP for the front end:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open [Solar Map on localhost, port 8000](http://127.0.0.1:8000). Opening `index.html` directly is not supported. The static server does not run the solar estimate API. To test estimates locally, configure `PVWATTS_API_KEY` in the linked Vercel project's Development environment, refresh local settings with `npx vercel pull --environment=development`, then run:

```sh
npx vercel dev
```

Keep the PVWatts key server-side; do not put it in browser code or commit it to source control.

## Providers and privacy

Address searches send the entered address to Nominatim. Map selection and reverse lookup use coordinates with the map/geocoding providers. The app does not store address history or send the address to the solar estimate module; estimates use coordinates.

Each estimate makes 20 requests to PVWatts. There is no application-wide rate limiter, so keep the Vercel deployment protected until shared rate limiting is configured. Follow the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/) and [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/).

## Validate

Run the deterministic browser validation suite at [the validation page on localhost, port 8000](http://127.0.0.1:8000/tests/validation.html), or run it automatically with Python and Chrome or Edge:

```sh
python3 tools/validate.py
```

The browser suite uses fixtures and does not contact live map or geocoding services. Run the server-side Node tests with:

```sh
node --test tests/*.test.js
```

Passing these checks does not replace a live PVWatts test.
