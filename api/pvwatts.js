const PVWATTS_URL = 'https://developer.nlr.gov/api/pvwatts/v8.json';
const PROVIDER_TIMEOUT_MS = 8_000;
const DEFAULT_LOSSES_PERCENT = 14;
const MODULE_TYPE_STANDARD = 0;
const ARRAY_TYPE_FIXED_ROOF_MOUNTED = 1;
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
      return sendError(response, 504, 'provider_timeout', 'PVWatts did not respond in time.');
    }
    return sendError(response, 502, 'provider_unavailable', 'PVWatts could not be reached.');
  }

  let payload;
  try {
    payload = await upstreamResponse.json();
  } catch {
    return sendError(response, 502, 'invalid_provider_response', 'PVWatts returned invalid JSON.');
  }

  if (!upstreamResponse.ok) {
    return sendError(
      response,
      502,
      'provider_error',
      'PVWatts rejected the request.',
      { providerStatus: upstreamResponse.status },
    );
  }

  const errors = providerMessages(payload?.errors, apiKey);
  if (errors.length > 0) {
    return sendError(
      response,
      502,
      'provider_error',
      'PVWatts could not calculate production for this weather data source.',
      { providerErrors: errors },
    );
  }

  const annualAcKwh = payload?.outputs?.ac_annual;
  if (typeof annualAcKwh !== 'number' || !Number.isFinite(annualAcKwh)) {
    return sendError(
      response,
      502,
      'missing_annual_output',
      'PVWatts did not return annual AC production.',
    );
  }

  if (typeof payload.version !== 'string' || payload.version.length === 0) {
    return sendError(
      response,
      502,
      'missing_model_version',
      'PVWatts did not return its model version.',
    );
  }

  const stationInfo = payload.station_info ?? {};
  if (typeof stationInfo.weather_data_source !== 'string' || stationInfo.weather_data_source.length === 0) {
    return sendError(
      response,
      502,
      'missing_weather_source',
      'PVWatts did not identify the weather data source.',
    );
  }

  return response.status(200).json({
    annualAcKwh,
    location: { latitudeDeg, longitudeDeg },
    dataset: 'nsrdb',
    modelVersion: payload.version,
    weatherDataSource: stationInfo.weather_data_source,
    solarResourceFile: stationInfo.solar_resource_file ?? null,
    configuration: {
      moduleType: MODULE_TYPE_STANDARD,
      arrayType: ARRAY_TYPE_FIXED_ROOF_MOUNTED,
      systemCapacityKwDc,
      lossesPercent: DEFAULT_LOSSES_PERCENT,
      tiltDeg,
      azimuthDeg,
      pvwattsAzimuthDeg,
      pvwattsInputs: providerInputs(payload.inputs),
    },
    warnings: providerWarnings(payload.warnings, apiKey),
  });
};
