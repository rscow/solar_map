---
name: solar-map-design
description: Polish the Solar Map web app's visual design and user experience. Use when asked to improve styling, layout, responsive behavior, accessibility, result visibility, or the end-to-end estimate flow.
---

# Solar Map Design

Improve the app's visual polish and usability without making it feel like a generic dashboard or changing what its estimates mean. Make the path from choosing a location to understanding the results clear, and make the most useful outputs easy to find.

## Before changing the interface

- Read `spec.md` and `AGENTS.md`. Inspect the relevant HTML, CSS, and rendering code before proposing or making changes.
- When possible, open the current app in a browser and inspect both a wide and narrow viewport. Base changes on the real interface, not assumptions from source alone.
- Identify the main usability or visual problem first. Make a small, cohesive change that addresses it rather than restyling unrelated parts of the app.
- Preserve existing input, estimate, error, and privacy behavior unless the user explicitly asks to change it. Do not alter calculations, provider contracts, or dependencies as part of a design-only change.

## Design priorities

- Make the primary flow obvious: choose and confirm a U.S. location, enter roof and panel details, prepare the estimate, then review the results.
- Give the estimate a strong, easy-to-scan visual hierarchy. Make annual AC production prominent, and make panel count, system size, installation cost, lifetime ownership cost, and optional annual savings straightforward to locate.
- Keep costs and savings distinct. Keep candidate comparisons and supporting assumptions available without letting them obscure the headline results or important warnings.
- Provide clear feedback for the selected location, the next action, loading, validation errors, provider failures, and completed estimates. Preserve the user's inputs after recoverable errors.
- Make the design specific to a rooftop-solar location estimator. Use visual choices that reinforce place, roof, sunlight, and energy where they help users understand the task. Evolve the app's existing identity intentionally; avoid stock imagery, arbitrary decoration, generic dashboard patterns, excessive cards, and trend effects that reduce clarity.
- Keep the experience coherent on desktop and mobile. On narrow screens, ensure the location, form, primary action, and resulting estimates appear in a sensible reading and interaction order without horizontal scrolling.
- Preserve accessibility: semantic headings and controls, programmatic labels, keyboard access, visible focus, sufficient contrast, and announced status or error updates. Do not use color alone to communicate state.

## Preserve the meaning of estimates

- Follow the units, assumptions, warnings, and scope in `spec.md`. Label user-visible quantities with their units and U.S. dollar context.
- Keep the TMY annual production result clearly identified as a planning estimate, not a guarantee or a weather-year range.
- Keep the distinction between modeled panel recommendations and physical roof suitability clear. The app does not assess roof, structural, or mounting-hardware suitability.
- Keep installation and lifetime costs labeled as planning estimates, and show savings separately. Do not imply that savings are guaranteed or that the app calculates payback.
- Keep assumptions and disclosures readable and close enough to the related result to be useful; do not hide essential limitations behind decorative or difficult-to-find interactions.

## Validate design changes

- Run the applicable validation cases in `spec.md`, the deterministic browser suite with `python3 tools/validate.py`, and relevant Node tests with `node --test tests/*.test.js`.
- Inspect the changed flow in a browser at wide and narrow viewport sizes when browser tools are available. Check the initial, loading, success, and recoverable error states affected by the change.
- Prefer deterministic fixtures for visual and interaction checks. Do not require live map or solar providers for routine design validation.
