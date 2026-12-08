// Defaults from spec.md, Panel and System Assumptions. No energy or cost model here.
export const DEFAULTS = Object.freeze({
  ratedPowerWattsDc: 400,
  panelAreaSqFt: 65.4 * 39.4 / 144,
  roofAreaReserveFraction: 0.10,
  roofAzimuthDeg: 180,
  electricityPriceUsdPerKwh: 0.1723,
});

export class InputError extends Error {
  constructor(code, message, field = 'location') {
    super(message);
    this.name = 'InputError';
    this.code = code;
    this.field = field;
  }
}

export function parseNumber(value, field, label, { min = -Infinity, max = Infinity, positive = false, fallback, optional = false } = {}) {
  const raw = String(value ?? '').trim();
  if (!raw && fallback !== undefined) return fallback;
  if (!raw && optional) return undefined;
  // Reject partial numbers, hexadecimal, infinity, and thousands separators.
  if (!raw || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) || !Number.isFinite(Number(raw))) {
    throw new InputError('invalid-input', `Enter a valid ${label}.`, field);
  }
  const number = Number(raw);
  if (number < min || number > max || (positive && number <= 0)) {
    const range = positive ? 'greater than zero' : Number.isFinite(max) ? `between ${min} and ${max}` : 'at or above zero';
    throw new InputError('invalid-input', `Enter ${label} ${range}.`, field);
  }
  return number;
}

export function parseCoordinates(latitude, longitude) {
  return {
    latitudeDeg: parseNumber(latitude, 'latitude', 'latitude in degrees', { min: -90, max: 90 }),
    longitudeDeg: parseNumber(longitude, 'longitude', 'longitude in degrees', { min: -180, max: 180 }),
  };
}

export function validateLocation(location) {
  if (!location) throw new InputError('location-required', 'Find and select a U.S. address or choose a U.S. map point.');
  if (location.countryCode !== 'US') throw new InputError('unsupported-location', 'Choose a location in the United States.');
  return { ...parseCoordinates(location.latitudeDeg, location.longitudeDeg), countryCode: 'US' };
}

export function buildEstimateRequest(raw, location) {
  const errors = [];
  const attempt = fn => { try { return fn(); } catch (error) { if (!(error instanceof InputError)) throw error; errors.push({ code: error.code, field: error.field, message: error.message }); } };
  const choice = (field, label, allowed) => attempt(() => {
    if (!allowed.includes(raw[field])) throw new InputError('invalid-input', `Choose ${label}.`, field);
    return raw[field];
  });
  const number = (field, label, options) => attempt(() => parseNumber(raw[field], field, label, options));
  const validatedLocation = attempt(() => validateLocation(location));
  const type = choice('buildingType', 'a building type', ['residential', 'commercial', 'warehouse', 'other']);
  const usableRoofAreaSqFt = number('usableRoofAreaSqFt', 'usable roof area in square feet', { positive: true });
  const roofTiltDeg = number('roofTiltDeg', 'roof tilt in degrees', { min: 0, max: 90 });
  const roofAzimuthDeg = number('roofAzimuthDeg', 'roof azimuth in degrees', { min: 0, max: 360, fallback: DEFAULTS.roofAzimuthDeg });
  const shading = choice('shading', 'a shading level', ['none', 'light', 'medium', 'heavy']);
  const option = choice('panelOption', 'a panel option', ['typical', 'custom']);
  const ratedPowerWattsDc = number('ratedPowerWattsDc', 'panel rating in watts DC', { positive: true, fallback: DEFAULTS.ratedPowerWattsDc });
  const areaSqFt = number('panelAreaSqFt', 'panel area in square feet', { positive: true, fallback: DEFAULTS.panelAreaSqFt });
  const electricityPriceUsdPerKwh = number('electricityPriceUsdPerKwh', 'electricity price in U.S. dollars per kWh', { min: 0, optional: true });
  // Capacity guard only. Panel counts and system sizing belong to the solar module.
  if (usableRoofAreaSqFt > 0 && areaSqFt > 0 && usableRoofAreaSqFt * (1 - DEFAULTS.roofAreaReserveFraction) < areaSqFt) {
    errors.push({ code: 'roof-under-capacity', field: 'usableRoofAreaSqFt', message: 'No panel fits in this usable roof area after the 10 percent reserve. Increase usable area or check the panel area in square feet.' });
  }
  if (errors.length) return { ok: false, errors };
  const assumptions = [];
  if (location.matchType === 'close') assumptions.push({ code: 'approximate-location', message: 'The selected location is a close address match. Its house, street, city, state, or ZIP may differ from the requested roof. Verify the location before interpreting estimates.' });
  if (!String(raw.roofAzimuthDeg ?? '').trim()) assumptions.push({ code: 'south-facing-roof', message: 'Unknown roof azimuth assumed south-facing at 180 degrees clockwise from north.' });
  if (!String(raw.ratedPowerWattsDc ?? '').trim()) assumptions.push({ code: 'typical-panel-power', message: 'Panel rating defaults to 400 watts DC.' });
  if (!String(raw.panelAreaSqFt ?? '').trim()) assumptions.push({ code: 'typical-panel-area', message: 'Panel area uses 65.4 inches × 39.4 inches converted to square feet.' });
  if (electricityPriceUsdPerKwh === DEFAULTS.electricityPriceUsdPerKwh) assumptions.push({
    code: 'default-electricity-price',
    message: 'The prefilled electricity price is $0.1723 US/kWh, based on the U.S. residential average for 2025 (17.23 cents/kWh) reported by EIA. This national average is editable and may differ from your utility rate.',
  });
  const costs = {};
  if (electricityPriceUsdPerKwh !== undefined) costs.electricityPriceUsdPerKwh = electricityPriceUsdPerKwh;
  return { ok: true, request: {
    location: validatedLocation,
    building: { type, usableRoofAreaSqFt, roofTiltDeg, roofAzimuthDeg, shading },
    panel: { option, ratedPowerWattsDc, areaSqFt }, costs, assumptions,
  } };
}
