import { mountLocationInputs } from './app.js';
import { createLocationProvider } from './location.js';
import { createMap } from './map.js';
import { CostEstimateError, estimateCosts } from './costs.js';
import { estimateSolar, SolarEstimateError } from './solar.js';

try {
  const response = await fetch('./config.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Configuration unavailable');
  const config = await response.json();
  const form = document.getElementById('estimate-form');
  const status = document.getElementById('request-status');
  const result = document.getElementById('solar-result');
  let generation = 0;

  form.addEventListener('solar-map:request-invalidated', () => {
    generation++;
    result.replaceChildren();
    result.hidden = true;
    status.textContent = 'Inputs changed. Select "Estimate this roof" to update the results.';
  });

  function addResultRow(list, label, value, className = '') {
    const row = document.createElement('div');
    row.className = className;
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = label;
    description.textContent = value;
    row.append(term, description);
    list.append(row);
  }

  function renderSolarResult(solarEstimate, costEstimate, request) {
    const list = document.createElement('dl');
    list.className = 'solar-results';
    addResultRow(
      list,
      'Annual AC production',
      `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(solarEstimate.annualAcKwh)} kWh/year`,
      'solar-result-primary',
    );
    addResultRow(list, 'System size', `${solarEstimate.systemCapacityKwDc.toFixed(1)} kW DC`);
    addResultRow(list, 'Panel count', `${solarEstimate.panelCount} panels`);
    addResultRow(
      list,
      'Installation cost',
      `$${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(costEstimate.installationCostUsd)} US`,
    );
    addResultRow(
      list,
      'Lifetime ownership cost',
      `$${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(costEstimate.lifetimeOwnershipCostUsd)} US over 25 years`,
    );
    if (costEstimate.annualBillSavingsUsdPerYear !== undefined) {
      addResultRow(
        list,
        'Annual electricity savings',
        `$${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(costEstimate.annualBillSavingsUsdPerYear)} US/year`,
      );
    }
    addResultRow(list, 'Entered roof tilt', `${request.building.roofTiltDeg} degrees`);
    addResultRow(
      list,
      'Roof azimuth used for production',
      `${request.building.roofAzimuthDeg} degrees clockwise from north`,
    );
    addResultRow(
      list,
      'Recommended panel tilt',
      `${solarEstimate.tiltOptimization.recommendedTiltDeg} degrees`,
    );
    addResultRow(
      list,
      'Recommended panel azimuth',
      `${solarEstimate.azimuthOptimization.recommendedAzimuthDeg} degrees clockwise from north`,
    );
    addResultRow(list, 'Weather source', solarEstimate.weatherDataSource);
    addResultRow(list, 'Model', `PVWatts V${solarEstimate.modelVersion}`);

    const note = document.createElement('p');
    note.className = 'hint solar-result-note';
    note.textContent = 'Annual production is a single NSRDB TMY point estimate, not a guarantee. Costs are planning estimates, not quotes. Panel recommendations are modeled; physical roof, structural, and mounting suitability are not assessed. Confirm any recommended configuration with a qualified installer.';
    const tiltComparison = document.createElement('details');
    const tiltSummary = document.createElement('summary');
    tiltSummary.textContent = 'Tilt comparison (annual AC production)';
    const tiltCandidates = document.createElement('ul');
    for (const candidate of solarEstimate.tiltOptimization.candidates) {
      const item = document.createElement('li');
      item.textContent = `${candidate.tiltDeg} degrees: ${new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(candidate.annualAcKwh)} kWh/year`;
      tiltCandidates.append(item);
    }
    tiltComparison.append(tiltSummary, tiltCandidates);
    const azimuthComparison = document.createElement('details');
    const azimuthSummary = document.createElement('summary');
    azimuthSummary.textContent = 'Azimuth comparison (annual AC production)';
    const azimuthCandidates = document.createElement('ul');
    for (const candidate of solarEstimate.azimuthOptimization.candidates) {
      const item = document.createElement('li');
      item.textContent = `${candidate.azimuthDeg} degrees at ${candidate.tiltDeg} degrees tilt: ${new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(candidate.annualAcKwh)} kWh/year`;
      azimuthCandidates.append(item);
    }
    azimuthComparison.append(azimuthSummary, azimuthCandidates);
    const assumptions = document.createElement('ul');
    assumptions.className = 'solar-assumptions';
    for (const assumption of [...solarEstimate.assumptions, ...costEstimate.assumptions]) {
      const item = document.createElement('li');
      item.textContent = assumption.message;
      assumptions.append(item);
    }
    const assumptionsDetails = document.createElement('details');
    const assumptionsSummary = document.createElement('summary');
    assumptionsSummary.textContent = 'Assumptions and estimate details';
    assumptionsDetails.append(assumptionsSummary, assumptions);
    result.replaceChildren(list, note, tiltComparison, azimuthComparison, assumptionsDetails);

    const allWarnings = [...solarEstimate.warnings, ...costEstimate.warnings];
    if (allWarnings.length > 0) {
      const warnings = document.createElement('ul');
      warnings.className = 'solar-warnings';
      for (const warning of allWarnings) {
        const item = document.createElement('li');
        item.textContent = warning;
        warnings.append(item);
      }
      result.append(warnings);
    }

    result.hidden = false;
    result.focus({ preventScroll: true });
    result.closest('.handoff-card').scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  mountLocationInputs({
    config,
    provider: createLocationProvider(config),
    mapFactory: createMap,
    onRequest: request => {
      const currentGeneration = ++generation;
      result.replaceChildren();
      result.hidden = true;
      status.textContent = 'Calculating the PVWatts estimate…';

      estimateSolar(request)
        .then(solarEstimate => {
          if (currentGeneration !== generation) return;
          const costEstimate = estimateCosts(request, solarEstimate);
          renderSolarResult(solarEstimate, costEstimate, request);
          status.textContent = 'Solar planning estimate ready. Physical roof suitability is not assessed; costs remain planning estimates, not quotes.';
        })
        .catch(error => {
          if (currentGeneration !== generation) return;
          result.replaceChildren();
          result.hidden = true;
          if (error instanceof SolarEstimateError || error instanceof CostEstimateError) {
            status.textContent = `${error.message} Your inputs are preserved; correct them or retry.`;
          } else {
            console.error('Unexpected solar-estimate failure.', error);
            status.textContent = 'An unexpected solar-estimate error occurred. Your inputs are preserved; retry the estimate.';
          }
        });
    },
  });
} catch {
  document.getElementById('location-error').textContent = 'The app configuration could not load. Serve this folder over local HTTP and reload the page.';
  document.getElementById('map-message').textContent = 'The map is unavailable until the app configuration loads.';
  for (const id of ['search-button', 'coordinate-button', 'estimate-button']) document.getElementById(id).disabled = true;
}
