## 2026-12-03 14:02
**Prompt:**
> read through AGENTS.md and then follow the instructions starting at ### What to log. record it all in zkedd.md

**Summary of response:** Read the repository instructions, identified the student as zkedd, checked the project spec and pulled the latest repository changes, and appended this prompt entry to the student's prompt log.
**Files changed:** prompt-logs/zkedd.md

## 2026-12-03 14:15
**Prompt:**
> Read spec.md and review the design. Don't write any code. Point out any problems and suggest improvements.

**Summary of response:** Reviewed the Solar Map specification for completeness and feasibility without making code changes, and identified design gaps such as vague scope, unspecified calculation assumptions, missing validation, and unclear internationalization and cost requirements.
**Files changed:** prompt-logs/zkedd.md

## 2026-12-03 14:20
**Prompt:**
> Implement all suggested improvements. This program only needs to give estimates, not exact figures.
> - assume typical dimensions for all solar panels
> - leave validation empty for now

**Summary of response:** Reworked the Solar Map specification into an estimates-focused US scope with typical panel assumptions, defined inputs and outputs, calculation assumptions, cost estimates, interface states, data requirements, nonfunctional requirements, and an intentionally empty validation section. No application code was changed.
**Files changed:** spec.md, prompt-logs/zkedd.md

## 2026-12-03 14:27
**Prompt:**
> how should a validation case be evaluated based on this spec

**Summary of response:** Reviewed the specification and explained that a validation case should be evaluated against explicit inputs, independently calculated expected estimates, output units and ranges, assumption transparency, U.S.-scope and error-state behavior, and clearly documented pass or fail reasons. No code or specification content was changed.
**Files changed:** prompt-logs/zkedd.md

## 2026-12-03 14:37
**Prompt:**
> work through 2 validation cases and add them to the validation section which use the following fields:
>  - average utah residential roof, orem UT, 700 sqft, tilt = 40, azimuth = 90, light shading, 400W DC, $.15/kWH
>   - average warehouse in nebraska, omaha, 3000 sqft, tilt = 2.5, azimuth = 180, light shading, 400W DC, $.15/kWH
> make sure the app does what the spec says: what to test, what should happen, and how we know it worked. Include tests that try to break it.

**Summary of response:** Added two detailed validation cases to the Solar Map specification, covering Orem, Utah and Omaha, Nebraska with inputs, independent panel/system calculations, expected outputs, and pass criteria. Added negative, provider-failure, under-capacity, boundary, and repeatability tests to the validation section.
**Files changed:** spec.md, prompt-logs/zkedd.md

## 2026-12-03 14:40
**Prompt:**
> work through each validation case and report the outputs listed in the outputs section

**Summary of response:** Worked through the Orem and Omaha validation cases and reported panel count, system size, panel orientation, estimated annual production ranges, installation and lifetime cost estimates, annual savings, data source, assumptions, and uncertainty. The live NSRDB/PVWatts endpoint was inaccessible, so unavailable values were clearly identified and non-live screening assumptions were explicitly distinguished.
**Files changed:** prompt-logs/zkedd.md

## 2026-12-03 14:44
**Prompt:**
> put this in the validation section under ###What should happen

**Summary of response:** Added the previously reported panel, system, orientation, production, cost, and savings outputs under the “What should happen” subsections for both validation cases. Updated the Omaha azimuth description to state that 180 degrees clockwise from north is south-facing.
**Files changed:** spec.md, prompt-logs/zkedd.md

## 2026-12-05 20:30 (local time)
**Prompt:**
> read through AGENTS.md and follow its directions
>
> Pull the latest changes from GitHub and summarize what my teammates changed since my last session.

**Summary of response:** Read AGENTS.md and spec.md, pulled and fast-forwarded main to origin/main, and summarized the three incoming commits. No application code changed, so the spec validation cases were not rerun.
**Files changed:** prompt-logs/zkedd.md

## 2026-12-05 20:51 (local time)
**Prompt:**
> Begin building the web app described in spec.md. Only build the section that Zach will work on. Ask about any major uncertainties or concerns that you find. 

**Summary of response:** Implemented Zach's location and input module after confirming the stack and request contract: manual address search, map and coordinate selection, unit-labeled roof/panel/cost inputs, structured validation, input preservation, provider retries, and a validated handoff without addresses. Documented the approved contract and local prototype limits; all 39 deterministic browser tests passed, live Orem and Omaha searches resolved to U.S. locations, and the real Leaflet library initialized with fixture tiles. Solar generation, panel sizing, orientation recommendations, and cost/results modules remain assigned to teammates and are not implemented here.
**Files changed:** .gitignore, README.md, config.json, index.html, styles.css, src/inputs.js, src/location.js, src/map.js, src/app.js, src/main.js, tests/validation.html, tests/validation.js, tools/validate.py, spec.md, prompt-logs/zkedd.md

## 2026-12-05 20:51 (local time)
**Prompt:**
> Begin building the web app described in spec.md. Only build the section that Zach will work on. Ask about any major uncertainties or concerns that you find.
> <send_user_message_question_reply>
> [{"questionItemId":"[\"request_user_input_async\",\"call_4e5ee8f52d494bafae6dcc2b8e5f08ed\",0]","question":"AGENTS.md requires team agreement before choosing a framework or provider. May I use plain HTML/CSS/JavaScript with Leaflet maps, OpenStreetMap tiles, and Nominatim address lookup for this initial student app? Public map/search services require internet access and have usage limits.","answer":"Yes, use that stack for the student prototype"},{"questionItemId":"[\"request_user_input_async\",\"call_4e5ee8f52d494bafae6dcc2b8e5f08ed\",1]","question":"May I define Zach’s handoff as a validated request containing coordinates, building/roof inputs, panel specifications, and optional cost inputs, with units in field names and no street address? The Estimate button would prepare that request and clearly say that the solar and cost modules are not connected yet.","answer":"Yes, implement and document this request contract"}]
> </send_user_message_question_reply>

**Summary of response:** Used the approved plain HTML/CSS/JavaScript, Leaflet, OpenStreetMap, and Nominatim stack and documented the approved request contract in spec.md. Built and validated only Zach's module and recorded provider usage limits for the local student prototype.
**Files changed:** .gitignore, README.md, config.json, index.html, styles.css, src/inputs.js, src/location.js, src/map.js, src/app.js, src/main.js, tests/validation.html, tests/validation.js, tools/validate.py, spec.md, prompt-logs/zkedd.md

## 2026-12-05 21:05 (local time)
**Prompt:**
> Looks great, but the address search bar is having trouble finding exact addresses. Update it so that if it can't find an exact match, it gives a few options that are close matches to the user input 

**Summary of response:** Added bounded address-search fallback queries that remove unit details and house numbers and try the remaining locality, showing up to five distinct provider suggestions with clear approximate-location labels and explicit confirmation. Preserved U.S. restrictions, rate limits, caching, input values, and stale-response protection, and included approximate selections in downstream assumptions without sending addresses. All 48 deterministic browser validation tests passed, including the Orem and Omaha input cases, and a live browser check of the updated provider returned four approximate U.S. suggestions for a fictional address.
**Files changed:** src/location.js, src/app.js, src/inputs.js, styles.css, tests/validation.js, spec.md, README.md, prompt-logs/zkedd.md

## 2026-12-05 21:11 (local time)
**Prompt:**
> update zkedd.md with the previous prompt, and this one, the way that AGENTS.md describes. do this for all future prompts as well

**Summary of response:** Verified that the previous address-search prompt was already logged verbatim with its response summary and changed files, and appended this prompt in the required format. Confirmed that every future prompt will continue to be logged in prompt-logs/zkedd.md according to AGENTS.md.
**Files changed:** prompt-logs/zkedd.md

## 2026-12-05 21:28 (local time)
**Prompt:**
> The multiple suggestion options are good, but it's not working if the address includes an abbreviated city name. For example, "nsl" is an abbreviation for north salt lake, but when I include nsl in an address, it looks like it confuses the system. fix this issue so the matching system prioritizes the address number and street name, and then considers cities and states

**Summary of response:** Added configurable NSL-to-North Salt Lake city expansion, street-aware parsing for comma-separated and Utah-grid addresses, retries that preserve house and street before relaxing city context, and ranking that puts house/street agreement ahead of city/state/ZIP. Kept mismatched or unconfirmed locality results explicitly approximate, preserved the existing user edit in this log, and updated the specification and documentation. All 57 deterministic browser tests passed; a live check confirmed equivalent NSL spellings and cache reuse, while the provider did not confirm the published City Hall address and returned other-city matches labeled approximate.
**Files changed:** src/address-search.js, src/location.js, src/app.js, src/inputs.js, config.json, tests/validation.js, spec.md, README.md, prompt-logs/zkedd.md

## 2026-12-08 11:33 (local time)
**Prompt:**
> read through the validation section in spec.md, and explain exactly the math and process that is done to produce the results to both the orem house and nebraska warehouse. do not write any code

**Summary of response:** Read the current validation cases and solar/cost implementation and explained the panel-area conversion, roof reserve, whole-panel sizing, PVWatts production process, orientation comparisons, installation cost, maintenance, inverter allowance, lifetime ownership cost, and annual savings for Orem and Omaha. Distinguished arithmetic results from provider-dependent annual energy and savings, and identified the Omaha tilt-grid mismatch and the unused annual degradation assumption. No application code was changed.
**Files changed:** prompt-logs/zkedd.md

## 2026-12-08 12:10 (local time)
**Prompt:**
> Explain the annual savings section to me. why does it use AC production, where does it get that value from, and does the savings value mean that solar would cost that amount less than traditional electricity production?

**Summary of response:** Explained that annual savings represent the gross value of avoided utility electricity purchases, calculated from modeled annual AC production multiplied by the electricity price. Traced production from PVWatts and NSRDB weather data through the solar result into the cost module, explained inverter conversion and test fixtures, and distinguished gross bill savings from solar ownership costs, net financial benefit, and electricity generation costs.
**Files changed:** prompt-logs/zkedd.md
