import { buildEstimateRequest, DEFAULTS, InputError, parseCoordinates } from './inputs.js';

const fieldIds = {
  buildingType: 'building-type', usableRoofAreaSqFt: 'roof-area', roofTiltDeg: 'roof-tilt', roofAzimuthDeg: 'roof-azimuth',
  shading: 'shading', panelOption: 'panel-option', ratedPowerWattsDc: 'panel-power', panelAreaSqFt: 'panel-area',
  electricityPriceUsdPerKwh: 'electricity-price',
};

// Dependencies can be replaced with deterministic fixtures in tests.
export function mountLocationInputs({ provider, mapFactory, config, root = document, onRequest = () => {} }) {
  const $ = id => root.getElementById(id);
  const electricityPrice = $('electricity-price');
  if (!electricityPrice.value.trim()) {
    electricityPrice.value = String(DEFAULTS.electricityPriceUsdPerKwh);
  }
  let selected = null;
  let generation = 0;
  let lookupPending = false;
  let map;
  let mapLoading = false;
  function clearErrors() {
    root.querySelectorAll('.field-error').forEach(element => { element.textContent = ''; });
    root.querySelectorAll('[aria-invalid]').forEach(element => element.removeAttribute('aria-invalid'));
  }
  function invalidateRequest() {
    $('request-status').textContent = 'Inputs changed. Select "Estimate this roof" to update the results.';
    $('estimate-form').dispatchEvent(new CustomEvent('solar-map:request-invalidated', { bubbles: true }));
  }
  function clearSelection(message = 'Location changed. Find and select an address or verify your coordinates.') {
    generation++;
    selected = null;
    $('search-results').replaceChildren();
    $('selected-location').textContent = 'Your location will appear here.';
    $('selected-coordinates').textContent = '';
    $('location-status').textContent = message;
    map?.setSelection(null);
    invalidateRequest();
  }
  function showError(error) {
    const field = error.field === 'location' ? null : (fieldIds[error.field] || error.field);
    const message = error instanceof InputError || error.message ? error.message : 'Please check your inputs and retry.';
    const element = field && $(field);
    if (element) {
      element.setAttribute('aria-invalid', 'true');
      $(`${field}-error`).textContent = message;
    } else $('location-error').textContent = message;
  }
  function choose(location) {
    clearErrors();
    selected = location;
    $('search-results').replaceChildren();
    $('selected-location').textContent = location.label;
    $('selected-coordinates').textContent = `${location.latitudeDeg.toFixed(5)} degrees latitude, ${location.longitudeDeg.toFixed(5)} degrees longitude`;
    $('location-status').textContent = location.matchType === 'close'
      ? 'Approximate location selected. The house, street, city, state, or ZIP may differ from your entry. Verify the full address and click your roof on the map to refine it.'
      : 'U.S. location selected. Check the map marker before continuing.';
    $('latitude').value = String(location.latitudeDeg);
    $('longitude').value = String(location.longitudeDeg);
    map?.setSelection(location);
    invalidateRequest();
  }
  async function lookup(work, handle) {
    if (lookupPending) return;
    clearErrors();
    clearSelection('Looking up your location…');
    const version = generation;
    lookupPending = true;
    for (const id of ['search-button', 'coordinate-button', 'estimate-button']) $(id).disabled = true;
    $('search-form').setAttribute('aria-busy', 'true');
    try {
      const result = await work();
      if (version === generation) handle(result);
    } catch (error) {
      if (version === generation) { showError(error); $('location-status').textContent = 'Location is not selected. Correct the entry or retry.'; }
    } finally {
      lookupPending = false;
      for (const id of ['search-button', 'coordinate-button', 'estimate-button']) $(id).disabled = false;
      $('search-form').removeAttribute('aria-busy');
    }
  }
  $('search-form').addEventListener('submit', event => {
    event.preventDefault();
    const address = $('address').value.trim();
    if (!address) { clearSelection(); showError(new InputError('invalid-input', 'Enter a U.S. address or place.', 'address')); $('address').focus(); return; }
    lookup(() => provider.search(address), results => {
      $('location-status').textContent = results.every(result => result.matchType === 'close')
        ? 'The exact address could not be confirmed. Choose a close match below, then check or adjust the map marker.'
        : 'Choose a matching location below. Check that it is your intended place.';
      for (const result of results) {
        const item = root.createElement('li');
        const button = root.createElement('button');
        button.type = 'button';
        if (result.matchType === 'close') {
          const note = root.createElement('span');
          note.className = 'search-result-note';
          note.textContent = result.matchNote || 'Close match · approximate location';
          button.append(note);
        }
        button.append(root.createTextNode(result.label));
        button.addEventListener('click', () => choose(result));
        item.append(button);
        $('search-results').append(item);
      }
      $('search-results').querySelector('button')?.focus();
    });
  });
  function selectPoint(latitude, longitude) {
    lookup(() => provider.reverse(latitude, longitude), choose);
  }
  $('coordinate-form').addEventListener('submit', event => {
    event.preventDefault();
    try {
      const point = parseCoordinates($('latitude').value, $('longitude').value);
      selectPoint(point.latitudeDeg, point.longitudeDeg);
    } catch (error) { clearSelection(); clearErrors(); showError(error); $(error.field)?.focus(); }
  });
  for (const id of ['address', 'latitude', 'longitude']) $(id).addEventListener('input', () => { clearErrors(); clearSelection(); });
  $('estimate-form').addEventListener('input', () => { clearErrors(); invalidateRequest(); });
  $('estimate-form').addEventListener('change', invalidateRequest);
  $('estimate-form').addEventListener('submit', event => {
    event.preventDefault();
    clearErrors();
    invalidateRequest();
    const raw = Object.fromEntries(Object.entries(fieldIds).map(([field, id]) => [field, $(id).value]));
    const outcome = buildEstimateRequest(raw, selected);
    if (!outcome.ok) {
      outcome.errors.forEach(showError);
      $('input-error-summary').textContent = 'Check the highlighted fields and location before continuing.';
      const first = outcome.errors[0].field;
      $(first === 'location' ? 'address' : fieldIds[first])?.focus();
      return;
    }
    $('request-status').textContent = 'Inputs are ready. Preparing a PVWatts/NSRDB planning estimate.';
    if (outcome.request.assumptions.some(item => item.code === 'south-facing-roof')) $('request-status').textContent += ' Unknown roof azimuth is assumed south-facing at 180 degrees clockwise from north.';
    if (outcome.request.assumptions.some(item => item.code === 'approximate-location')) $('request-status').textContent += ' The selected close match is an approximate location; verify the roof location on the map.';
    const request = structuredClone(outcome.request);
    onRequest(structuredClone(request));
    $('estimate-form').dispatchEvent(new CustomEvent('solar-map:request', { detail: request, bubbles: true }));
  });
  async function initializeMap() {
    if (mapLoading) return;
    mapLoading = true;
    $('retry-map').hidden = true;
    $('map-message').textContent = 'Loading the map… You can search for an address in Location instead.';
    map?.destroy();
    map = null;
    const onError = () => {
      $('map-message').textContent = 'The map is unavailable. Search and select an address instead, or enter coordinates; your inputs are preserved.';
      $('retry-map').hidden = false;
    };
    try {
      map = await mapFactory(config, { onPoint: selectPoint, onError, onReady: () => { $('map-message').textContent = 'Choose either: search for an address, enter coordinates, or click the map. No need to use more than one.'; } });
      if (selected) map.setSelection(selected);
    } catch { onError(); }
    finally { mapLoading = false; }
  }
  $('retry-map').addEventListener('click', initializeMap);
  const ready = initializeMap();
  return { ready };
}
