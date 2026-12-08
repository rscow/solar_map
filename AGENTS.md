- Read spec.md before making any change.
- Pull before starting work, and push after every change that passes validation.
- Units are US customary; label every number shown to the user.
- Rerun the validation cases in spec.md after every change.

## Team Build Stages and Module Integration

Use `spec.md` as the source of truth for product scope, inputs, outputs, defaults, assumptions, and validation. Before adding or changing a module, check its contract against the spec. Do not invent a framework, provider, or calculation assumption without team agreement and a corresponding spec update.

### Build in stages

1. **Agree on contracts:** Define the shared request, result, and error shapes below before parallel implementation. Confirm units, optional fields, defaults, and provider-failure behavior as a team.
2. **Create a thin end-to-end path:** Connect location selection, input capture, an estimate request, and result display using deterministic mock data. This verifies the module boundaries before live providers or calculations are added.
3. **Implement modules in parallel:** Assign one owner to location and inputs, one to solar data and energy estimates, and one to cost estimates and result presentation. Each owner documents the module's inputs, outputs, assumptions, errors, and tests.
4. **Integrate incrementally:** Merge small changes frequently. Keep provider adapters and calculations behind the shared contracts; avoid reaching into another module's internal state or duplicating its calculations.
5. **Validate together:** Run module tests, contract tests with deterministic fixtures, and the applicable validation cases in `spec.md`. Test live provider behavior separately from deterministic calculation tests. Have teammates cross-review modules and rotate integration duties.
6. **Polish the complete flow:** Verify loading and error states, preserved inputs on failure, responsive behavior, accessibility, source attribution, and user-facing assumptions.

### Shared module contracts

- **Location and input flow:** Accept a U.S. address or map point; resolve it to validated coordinates before sending it to the solar estimator. Collect building type, usable roof area, roof tilt, roof azimuth, shading, panel details, and an editable electricity price with a documented default. Do not imply that roof geometry is automatically detected.
- **Estimate request:** Pass normalized coordinates, building and roof inputs, panel specifications, and an optional electricity price. Do not pass installation cost as an input; the cost module calculates it. Do not pass an address to calculation modules when coordinates are sufficient, and do not persist address history.
- **Solar estimator:** Consume the estimate request through the PVWatts V8 provider boundary. Return panel count, system size, one NSRDB TMY annual AC production estimate, recommended panel tilt and azimuth when supported, data source, assumptions, and warnings.
- **Cost estimator:** Consume the solar estimate and optional electricity price. Calculate and return installation cost and lifetime ownership cost, plus—when an electricity price is supplied—one annual bill-savings estimate. Keep savings separate from costs and do not subtract savings from lifetime ownership cost.
- **Result presentation:** Display the returned estimates, units, assumptions, data provenance, uncertainty, and warnings. It must not silently recalculate values or turn missing data into a successful-looking estimate.
- **Errors:** Represent invalid inputs, address lookup failures, map-provider failures, and unavailable irradiance data explicitly. Preserve user-entered values so the user can correct inputs or retry.

### Units and assumptions across modules

- Use the units and definitions in `spec.md` consistently at every module boundary: roof and panel area in square feet, panel rating in watts DC, system size in kW DC, energy in kWh/year, tilt and azimuth in degrees, and prices and costs in labeled U.S. dollars (including U.S. dollars per kWh where applicable).
- Keep unit conversions at a clearly defined boundary; do not silently mix units or apply different meanings to the same field.
- Treat `spec.md` as the single source for defaults and model assumptions. Do not duplicate or independently tune defaults in multiple modules. Return the assumptions used with each estimate so the interface can disclose them.
- Label every user-visible quantity with its unit. Keep estimates, ranges, and assumptions visibly distinct from exact measurements or quotes.

## Prompt Logging (REQUIRED)

This is a graded student project. Every student keeps an individual prompt log
so their work can be assessed separately. You MUST maintain it on every turn.

### Identify the student
1. Run `git config user.name` and `git config user.email` to find out who you
   are working for. If that is empty or ambiguous, ask the user for their
   GitHub username before doing anything else.
2. The student's log file is `prompt-logs/<github-username>.md`. Create the
   file (and folder) if it doesn't exist.

### What to log
For EVERY user prompt, append one entry to that student's log file:

## <YYYY-MM-DD HH:MM> (local time)
**Prompt:**
> <the user's prompt, verbatim, unedited>

**Summary of response:** <1-3 sentences on what you did or answered>
**Files changed:** <list of files created/modified/deleted, or "none">

### Rules
- Log the prompt verbatim. Do not paraphrase, shorten, or "clean up" what the
  user wrote.
- Append only. Never edit, reorder, or delete existing entries.
- Only write to the current student's log file. Never modify another
  student's log.
- Log every prompt, including questions, clarifications, and follow-ups, even
  if you made no code changes.
- Add the log entry in the same turn as the work, so it is included in the
  same commit as the changes it describes.
- If a prompt contains secrets (API keys, passwords, tokens), replace them
  with `[REDACTED]` and note that you did so.
- Do not skip logging because a task is small or you are asked to be quick.
  If the user asks you not to log a prompt, tell them that logging is
  required by the course.