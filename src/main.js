import { mountLocationInputs } from './app.js';
import { createLocationProvider } from './location.js';
import { createMap } from './map.js';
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
    status.textContent = 'Inputs changed. Prepare estimate again to calculate with the updated values.';
  });

  function addResultRow(list, label, value) {
    const row = document.createElement('div');
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = label;
    description.textContent = value;
    row.append(term, description);
    list.append(row);
  }

  function renderSolarResult(solarEstimate) {
    const list = document.createElement('dl');
    list.className = 'solar-results';
    addResultRow(list, 'Panel count', `${solarEstimate.panelCount} panels`);
    addResultRow(list, 'System size', `${solarEstimate.systemCapacityKwDc.toFixed(1)} kW DC`);
    addResultRow(
      list,
      'Recommended panel tilt',
      `${solarEstimate.tiltOptimization.recommendedTiltDeg} degrees`,
    );
    addResultRow(
      list,
      'Azimuth used for tilt search',
      `${solarEstimate.tiltOptimization.azimuthDeg} degrees clockwise from north`,
    );
    addResultRow(
      list,
      'Annual AC production',
      `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(solarEstimate.annualAcKwh)} kWh/year`,
    );
    addResultRow(list, 'Weather source', solarEstimate.weatherDataSource);
    addResultRow(list, 'Model', `PVWatts V${solarEstimate.modelVersion}`);

    const note = document.createElement('p');
    note.className = 'hint solar-result-note';
    note.textContent = 'The production estimate uses the entered roof orientation. The tilt recommendation compares candidates at a south-facing azimuth; mounting hardware may be needed to achieve it. Azimuth optimization and cost estimates are not included yet.';
    const comparison = document.createElement('details');
    const comparisonSummary = document.createElement('summary');
    comparisonSummary.textContent = 'Tilt comparison (annual AC production)';
    const candidates = document.createElement('ul');
    for (const candidate of solarEstimate.tiltOptimization.candidates) {
      const item = document.createElement('li');
      item.textContent = `${candidate.tiltDeg} degrees: ${new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(candidate.annualAcKwh)} kWh/year`;
      candidates.append(item);
    }
    comparison.append(comparisonSummary, candidates);
    const assumptions = document.createElement('ul');
    assumptions.className = 'solar-assumptions';
    for (const assumption of solarEstimate.assumptions) {
      const item = document.createElement('li');
      item.textContent = assumption.message;
      assumptions.append(item);
    }
    result.replaceChildren(list, note, comparison, assumptions);

    if (solarEstimate.warnings.length > 0) {
      const warnings = document.createElement('ul');
      warnings.className = 'solar-warnings';
      for (const warning of solarEstimate.warnings) {
        const item = document.createElement('li');
        item.textContent = warning;
        warnings.append(item);
      }
      result.append(warnings);
    }

    result.hidden = false;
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
          renderSolarResult(solarEstimate);
          status.textContent = 'Solar estimate ready. Azimuth optimization and cost results are not connected yet.';
        })
        .catch(error => {
          if (currentGeneration !== generation) return;
          result.replaceChildren();
          result.hidden = true;
          if (error instanceof SolarEstimateError) {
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
