const PVWATTS_URL = 'https://developer.nlr.gov/api/pvwatts/v8.json';
const PROVIDER_TIMEOUT_MS = 8_000;
const DEFAULT_LOSSES_PERCENT = 14;
const MODULE_TYPE_STANDARD = 0;
const ARRAY_TYPE_FIXED_ROOF_MOUNTED = 1;
const TILT_CANDIDATES_DEG = [0, 10, 20, 30, 40, 50, 60];
const TILT_SEARCH_AZIMUTH_DEG = 180;
const AZIMUTH_CANDIDATES_DEG = Array.from({ length: 12 }, (_, index) => index * 30);
const PVWATTS_INPUT_FIELDS = [
  'lat',
  'lon',
  'dataset',
  'system_capacity',
  'losses',
  'tilt',
  'azimuth',
  'module_type',
  'array_type',
  'dc_ac_ratio',
  'inv_eff',
  'gcr',
];

function sendError(response, status, code, message, details) {
  const body = { error: code, message };
  if (details) body.details = details;
  return response.status(status).json(body);
}

function isValidBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;

  const allowedFields = new Set([
    'latitudeDeg',
    'longitudeDeg',
    'systemCapacityKwDc',
    'tiltDeg',
    'azimuthDeg',
  ]);
  if (Object.keys(body).some(field => !allowedFields.has(field))) return false;

  return (
    typeof body.latitudeDeg === 'number' &&
    Number.isFinite(body.latitudeDeg) &&
    body.latitudeDeg >= -90 &&
    body.latitudeDeg <= 90 &&
    typeof body.longitudeDeg === 'number' &&
    Number.isFinite(body.longitudeDeg) &&
    body.longitudeDeg >= -180 &&
    body.longitudeDeg <= 180 &&
    typeof body.systemCapacityKwDc === 'number' &&
    Number.isFinite(body.systemCapacityKwDc) &&
    body.systemCapacityKwDc >= 0.05 &&
    body.systemCapacityKwDc <= 500_000 &&
    typeof body.tiltDeg === 'number' &&
    Number.isFinite(body.tiltDeg) &&
    body.tiltDeg >= 0 &&
    body.tiltDeg <= 90 &&
    typeof body.azimuthDeg === 'number' &&
    Number.isFinite(body.azimuthDeg) &&
    body.azimuthDeg >= 0 &&
    body.azimuthDeg <= 360
  );
}

function providerMessages(errors, apiKey) {
  const messages = Array.isArray(errors) ? errors : typeof errors === 'string' ? [errors] : [];
  return messages
    .map(error => {
      const message = typeof error === 'string' ? error : error?.message;
      return typeof message === 'string'
        ? message.replaceAll(apiKey, '[REDACTED]').slice(0, 300)
        : '';
    })
    .filter(Boolean)
    .slice(0, 10);
}

function providerInputs(inputs) {
  if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)) return {};
  return Object.fromEntries(
    PVWATTS_INPUT_FIELDS
      .filter(field => Object.hasOwn(inputs, field))
      .map(field => [field, inputs[field]]),
  );
}

function providerWarnings(warnings, apiKey) {
  if (!Array.isArray(warnings)) return [];
  return warnings
    .map(warning => {
      const message = typeof warning === 'string' ? warning : warning?.message;
      return typeof message === 'string'
        ? message.replaceAll(apiKey, '[REDACTED]').slice(0, 300)
        : '';
    })
    .filter(Boolean)
    .slice(0, 20);
}

class ProviderRequestError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function requestPvwatts({ latitudeDeg, longitudeDeg, systemCapacityKwDc, tiltDeg, azimuthDeg }, apiKey) {
  const pvwattsAzimuthDeg = azimuthDeg === 360 ? 0 : azimuthDeg;
  const url = new URL(PVWATTS_URL);
  url.search = new URLSearchParams({
    api_key: apiKey,
    lat: String(latitudeDeg),
    lon: String(longitudeDeg),
    dataset: 'nsrdb',
    system_capacity: String(systemCapacityKwDc),
    module_type: String(MODULE_TYPE_STANDARD),
    losses: String(DEFAULT_LOSSES_PERCENT),
    array_type: String(ARRAY_TYPE_FIXED_ROOF_MOUNTED),
    tilt: String(tiltDeg),
    azimuth: String(pvwattsAzimuthDeg),
  });

  let upstreamResponse;
  try {
    upstreamResponse = await fetch(url, {
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      redirect: 'error',
    });
  } catch (error) {
    if (error?.name === 'TimeoutError') {
      throw new ProviderRequestError(504, 'provider_timeout', 'PVWatts did not respond in time.');
    }
    throw new ProviderRequestError(502, 'provider_unavailable', 'PVWatts could not be reached.');
  }

  let payload;
  try {
    payload = await upstreamResponse.json();
  } catch {
    throw new ProviderRequestError(502, 'invalid_provider_response', 'PVWatts returned invalid JSON.');
  }

  if (!upstreamResponse.ok) {
    throw new ProviderRequestError(
      502,
      'provider_error',
      'PVWatts rejected the request.',
      { providerStatus: upstreamResponse.status },
    );
  }

  const errors = providerMessages(payload?.errors, apiKey);
  if (errors.length > 0) {
    throw new ProviderRequestError(
      502,
      'provider_error',
      'PVWatts could not calculate production for this weather data source.',
      { providerErrors: errors },
    );
  }

  const annualAcKwh = payload?.outputs?.ac_annual;
  if (typeof annualAcKwh !== 'number' || !Number.isFinite(annualAcKwh)) {
    throw new ProviderRequestError(
      502,
      'missing_annual_output',
      'PVWatts did not return annual AC production.',
    );
  }

  if (typeof payload.version !== 'string' || payload.version.length === 0) {
    throw new ProviderRequestError(
      502,
      'missing_model_version',
      'PVWatts did not return its model version.',
    );
  }

  const stationInfo = payload.station_info ?? {};
  if (typeof stationInfo.weather_data_source !== 'string' || stationInfo.weather_data_source.length === 0) {
    throw new ProviderRequestError(
      502,
      'missing_weather_source',
      'PVWatts did not identify the weather data source.',
    );
  }

  return {
    annualAcKwh,
    modelVersion: payload.version,
    weatherDataSource: stationInfo.weather_data_source,
    solarResourceFile: stationInfo.solar_resource_file ?? null,
    pvwattsInputs: providerInputs(payload.inputs),
    warnings: providerWarnings(payload.warnings, apiKey),
  };
}

async function requestScenarios(baseInputs, scenarios, apiKey) {
  const results = await Promise.allSettled(
    scenarios.map(scenario => requestPvwatts({ ...baseInputs, ...scenario }, apiKey)),
  );
  const failedIndex = results.findIndex(result => result.status === 'rejected');
  if (failedIndex !== -1) {
    return {
      failure: {
        reason: results[failedIndex].reason,
        scenario: scenarios[failedIndex],
      },
    };
  }

  return {
    results: results.map((result, index) => ({
      ...result.value,
      ...scenarios[index],
    })),
  };
}

function sendScenarioFailure(response, failure) {
  const { reason, scenario } = failure;
  if (reason instanceof ProviderRequestError) {
    return sendError(response, reason.status, reason.code, reason.message, {
      ...reason.details,
      scenario,
    });
  }
  console.error('Unexpected failure while collecting PVWatts scenarios.');
  return sendError(response, 502, 'provider_unavailable', 'PVWatts results could not be collected.', {
    scenario,
  });
}

function highestProductionCandidate(candidates, productionKey, tieBreakKey) {
  let recommended = candidates[0];
  for (const candidate of candidates.slice(1)) {
    if (
      candidate[productionKey] > recommended[productionKey] ||
      (
        candidate[productionKey] === recommended[productionKey] &&
        candidate[tieBreakKey] < recommended[tieBreakKey]
      )
    ) {
      recommended = candidate;
    }
  }
  return recommended;
}

module.exports = async function pvwattsHandler(request, response) {
  response.setHeader('Cache-Control', 'no-store');

  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return sendError(response, 405, 'method_not_allowed', 'Use POST for PVWatts requests.');
  }

  const contentType = request.headers?.['content-type'] ?? '';
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
    return sendError(response, 415, 'unsupported_media_type', 'Send the request as JSON.');
  }

  if (!isValidBody(request.body)) {
    return sendError(
      response,
      400,
      'invalid_request',
      'Provide valid coordinates, systemCapacityKwDc, tiltDeg, and azimuthDeg.',
    );
  }

  const apiKey = process.env.PVWATTS_API_KEY?.trim();
  if (!apiKey) {
    return sendError(
      response,
      500,
      'service_not_configured',
      'PVWatts is not configured on the server.',
    );
  }

  const { latitudeDeg, longitudeDeg, systemCapacityKwDc, tiltDeg, azimuthDeg } = request.body;
  const baseInputs = { latitudeDeg, longitudeDeg, systemCapacityKwDc };
  const enteredAndTiltScenarios = [
    { tiltDeg, azimuthDeg },
    ...TILT_CANDIDATES_DEG.map(candidateTiltDeg => ({
      tiltDeg: candidateTiltDeg,
      azimuthDeg: TILT_SEARCH_AZIMUTH_DEG,
    })),
  ];
  const enteredAndTilt = await requestScenarios(baseInputs, enteredAndTiltScenarios, apiKey);
  if (enteredAndTilt.failure) return sendScenarioFailure(response, enteredAndTilt.failure);

  const [roofResult, ...tiltResults] = enteredAndTilt.results;
  const recommendedTilt = highestProductionCandidate(tiltResults, 'annualAcKwh', 'tiltDeg');
  const azimuthScenarios = AZIMUTH_CANDIDATES_DEG.map(candidateAzimuthDeg => ({
    tiltDeg: recommendedTilt.tiltDeg,
    azimuthDeg: candidateAzimuthDeg,
  }));
  const azimuthRun = await requestScenarios(baseInputs, azimuthScenarios, apiKey);
  if (azimuthRun.failure) return sendScenarioFailure(response, azimuthRun.failure);

  const azimuthResults = azimuthRun.results;
  const inconsistentResult = [
    ...tiltResults,
    ...azimuthResults,
  ].find(result => (
    result.modelVersion !== roofResult.modelVersion ||
    result.weatherDataSource !== roofResult.weatherDataSource ||
    result.solarResourceFile !== roofResult.solarResourceFile
  ));
  if (inconsistentResult) {
    return sendError(
      response,
      502,
      'inconsistent_provider_source',
      'PVWatts returned inconsistent source metadata across candidate configurations.',
      {
        scenario: {
          tiltDeg: inconsistentResult.tiltDeg,
          azimuthDeg: inconsistentResult.azimuthDeg,
        },
      },
    );
  }

  const recommendedAzimuth = highestProductionCandidate(
    azimuthResults,
    'annualAcKwh',
    'azimuthDeg',
  );

  return response.status(200).json({
    annualAcKwh: roofResult.annualAcKwh,
    location: { latitudeDeg, longitudeDeg },
    dataset: 'nsrdb',
    modelVersion: roofResult.modelVersion,
    weatherDataSource: roofResult.weatherDataSource,
    solarResourceFile: roofResult.solarResourceFile,
    configuration: {
      moduleType: MODULE_TYPE_STANDARD,
      arrayType: ARRAY_TYPE_FIXED_ROOF_MOUNTED,
      systemCapacityKwDc,
      lossesPercent: DEFAULT_LOSSES_PERCENT,
      tiltDeg,
      azimuthDeg,
      pvwattsAzimuthDeg: azimuthDeg === 360 ? 0 : azimuthDeg,
      pvwattsInputs: roofResult.pvwattsInputs,
    },
    tiltOptimization: {
      recommendedTiltDeg: recommendedTilt.tiltDeg,
      azimuthDeg: TILT_SEARCH_AZIMUTH_DEG,
      candidates: tiltResults.map((result, index) => ({
        tiltDeg: TILT_CANDIDATES_DEG[index],
        annualAcKwh: result.annualAcKwh,
      })),
    },
    azimuthOptimization: {
      recommendedAzimuthDeg: recommendedAzimuth.azimuthDeg,
      tiltDeg: recommendedTilt.tiltDeg,
      candidates: azimuthResults.map(result => ({
        azimuthDeg: result.azimuthDeg,
        tiltDeg: result.tiltDeg,
        annualAcKwh: result.annualAcKwh,
      })),
    },
    warnings: [...new Set([
      ...enteredAndTilt.results,
      ...azimuthResults,
    ].flatMap(result => result.warnings))],
  });
};
