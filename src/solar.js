import { DEFAULTS } from './inputs.js';

const MIN_PVWATTS_CAPACITY_KW_DC = 0.05;
const MAX_PVWATTS_CAPACITY_KW_DC = 500_000;

export class SolarEstimateError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'SolarEstimateError';
    this.code = code;
  }
}

export function sizeSolarSystem(request) {
  const { usableRoofAreaSqFt } = request.building;
  const { areaSqFt, ratedPowerWattsDc } = request.panel;
  const usableAreaAfterReserveSqFt = usableRoofAreaSqFt * (1 - DEFAULTS.roofAreaReserveFraction);
  const panelCount = Math.floor(usableAreaAfterReserveSqFt / areaSqFt);

  if (panelCount < 1) {
    throw new SolarEstimateError(
      'roof-under-capacity',
      'No panel fits in this usable roof area after the roof reserve.',
    );
  }

  const systemCapacityKwDc = panelCount * ratedPowerWattsDc / 1_000;
  if (
    !Number.isFinite(systemCapacityKwDc) ||
    systemCapacityKwDc < MIN_PVWATTS_CAPACITY_KW_DC ||
    systemCapacityKwDc > MAX_PVWATTS_CAPACITY_KW_DC
  ) {
    throw new SolarEstimateError(
      'system-capacity-out-of-range',
      'The calculated system capacity is outside the PVWatts V8 range.',
    );
  }

  return {
    usableAreaAfterReserveSqFt,
    panelCount,
    systemCapacityKwDc,
  };
}

export async function estimateSolar(request, { fetchImpl = globalThis.fetch } = {}) {
  const system = sizeSolarSystem(request);
  if (typeof fetchImpl !== 'function') {
    throw new SolarEstimateError('service-unavailable', 'The solar estimate service is unavailable.');
  }

  let response;
  try {
    response = await fetchImpl('/api/pvwatts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        latitudeDeg: request.location.latitudeDeg,
        longitudeDeg: request.location.longitudeDeg,
        systemCapacityKwDc: system.systemCapacityKwDc,
        tiltDeg: request.building.roofTiltDeg,
        azimuthDeg: request.building.roofAzimuthDeg,
      }),
    });
  } catch {
    throw new SolarEstimateError(
      'service-unavailable',
      'The solar estimate service could not be reached. Check your connection and retry.',
    );
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new SolarEstimateError(
      'invalid-provider-response',
      'The solar estimate service returned invalid data.',
    );
  }

  if (!response.ok) {
    throw new SolarEstimateError(
      payload?.error ?? 'provider-error',
      payload?.message ?? 'The solar estimate could not be calculated.',
    );
  }

  if (
    typeof payload?.annualAcKwh !== 'number' ||
    !Number.isFinite(payload.annualAcKwh) ||
    typeof payload.modelVersion !== 'string' ||
    payload.modelVersion.length === 0 ||
    typeof payload.weatherDataSource !== 'string' ||
    payload.weatherDataSource.length === 0 ||
    payload.dataset !== 'nsrdb' ||
    !payload.configuration ||
    typeof payload.configuration !== 'object' ||
    !Array.isArray(payload.warnings)
  ) {
    throw new SolarEstimateError(
      'invalid-provider-response',
      'The solar estimate service did not return the required production and source details.',
    );
  }

  return {
    ...system,
    annualAcKwh: payload.annualAcKwh,
    dataset: payload.dataset,
    modelVersion: payload.modelVersion,
    weatherDataSource: payload.weatherDataSource,
    solarResourceFile: payload.solarResourceFile ?? null,
    configuration: payload.configuration,
    warnings: payload.warnings,
    assumptions: [
      ...request.assumptions,
      {
        code: 'nsrdb-tmy',
        message: 'Annual AC production is a point estimate based on NSRDB typical meteorological year data, not an interannual weather range.',
      },
      {
        code: 'pvwatts-standard-roof',
        message: 'PVWatts V8 uses a Standard module, a fixed roof-mounted array, and 14 percent total system losses. The selected shading level is disclosed without adding another shading loss.',
      },
      {
        code: 'qualitative-shading',
        message: `The selected shading level is ${request.building.shading}; no additional shading adjustment is applied.`,
      },
    ],
  };
}
