const assert = require('node:assert/strict');
const { test } = require('node:test');
const pvwattsHandler = require('../api/pvwatts.js');

function createResponse() {
  return {
    headers: {},
    statusCode: null,
    body: null,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function validRequest(overrides = {}) {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: {
      latitudeDeg: 40.1,
      longitudeDeg: -111.9,
      systemCapacityKwDc: 4.8,
      tiltDeg: 35,
      azimuthDeg: 180,
      ...overrides,
    },
  };
}

function withApiKey(t, value) {
  const previous = process.env.PVWATTS_API_KEY;
  if (value === undefined) delete process.env.PVWATTS_API_KEY;
  else process.env.PVWATTS_API_KEY = value;
  t.after(() => {
    if (previous === undefined) delete process.env.PVWATTS_API_KEY;
    else process.env.PVWATTS_API_KEY = previous;
  });
}

function withFetch(t, implementation) {
  const previous = global.fetch;
  global.fetch = implementation;
  t.after(() => {
    global.fetch = previous;
  });
}

test('rejects methods other than POST', async () => {
  const response = createResponse();

  await pvwattsHandler({ method: 'GET', headers: {} }, response);

  assert.equal(response.statusCode, 405);
  assert.equal(response.headers.Allow, 'POST');
  assert.equal(response.body.error, 'method_not_allowed');
});

test('rejects non-JSON requests', async () => {
  const response = createResponse();

  await pvwattsHandler(
    { ...validRequest(), headers: { 'content-type': 'text/plain' } },
    response,
  );

  assert.equal(response.statusCode, 415);
  assert.equal(response.body.error, 'unsupported_media_type');
});

test('rejects invalid and extra input fields before contacting PVWatts', async t => {
  withApiKey(t, 'test-key');
  let fetchCalled = false;
  withFetch(t, async () => {
    fetchCalled = true;
    throw new Error('fetch should not be called');
  });
  const response = createResponse();

  await pvwattsHandler(validRequest({ azimuthDeg: 361, api_key: 'client-key' }), response);

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error, 'invalid_request');
  assert.equal(fetchCalled, false);
});

test('rejects values outside PVWatts input ranges', async t => {
  withApiKey(t, 'test-key');
  withFetch(t, async () => {
    throw new Error('fetch should not be called');
  });

  for (const overrides of [
    { latitudeDeg: -90.1 },
    { longitudeDeg: 180.1 },
    { systemCapacityKwDc: 0.049 },
    { systemCapacityKwDc: 500_001 },
    { tiltDeg: -1 },
    { tiltDeg: 91 },
    { azimuthDeg: -1 },
    { azimuthDeg: 361 },
  ]) {
    const response = createResponse();
    await pvwattsHandler(validRequest(overrides), response);
    assert.equal(response.statusCode, 400);
    assert.equal(response.body.error, 'invalid_request');
  }
});

test('reports missing server API key', async t => {
  withApiKey(t, undefined);
  const response = createResponse();

  await pvwattsHandler(validRequest(), response);

  assert.equal(response.statusCode, 500);
  assert.equal(response.body.error, 'service_not_configured');
});

test('sends only validated parameters upstream and returns a sanitized result', async t => {
  const apiKey = 'server-only-key';
  withApiKey(t, apiKey);
  const requestedUrls = [];
  withFetch(t, async url => {
    const requestedUrl = new URL(url);
    requestedUrls.push(requestedUrl);
    const tiltDeg = Number(requestedUrl.searchParams.get('tilt'));
    const azimuthDeg = Number(requestedUrl.searchParams.get('azimuth'));
    const azimuthDistance = Math.abs(((azimuthDeg - 240 + 540) % 360) - 180);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        version: '8.0.0',
        inputs: {
          api_key: apiKey,
          lat: 40.1,
          lon: -111.9,
          dataset: 'nsrdb',
          system_capacity: 4.8,
          losses: 14,
          module_type: 0,
          array_type: 1,
          tilt: tiltDeg,
          azimuth: Number(requestedUrl.searchParams.get('azimuth')),
        },
        outputs: { ac_annual: 10_000 - Math.abs(tiltDeg - 40) * 100 - azimuthDistance * 10 },
        station_info: {
          weather_data_source: 'NSRDB test source',
          solar_resource_file: 'test-weather-file',
        },
        warnings: [`Test warning ${apiKey}`],
      }),
    };
  });
  const response = createResponse();

  await pvwattsHandler(validRequest(), response);

  assert.equal(requestedUrls.length, 20);
  const requestedUrl = requestedUrls[0];
  assert.equal(requestedUrl.origin, 'https://developer.nlr.gov');
  assert.equal(requestedUrl.pathname, '/api/pvwatts/v8.json');
  assert.equal(requestedUrl.searchParams.get('api_key'), apiKey);
  assert.equal(requestedUrl.searchParams.has('file_id'), false);
  assert.equal(requestedUrl.searchParams.get('lat'), '40.1');
  assert.equal(requestedUrl.searchParams.get('lon'), '-111.9');
  assert.equal(requestedUrl.searchParams.get('dataset'), 'nsrdb');
  assert.equal(requestedUrl.searchParams.get('system_capacity'), '4.8');
  assert.equal(requestedUrl.searchParams.get('losses'), '14');
  assert.equal(requestedUrl.searchParams.get('module_type'), '0');
  assert.equal(requestedUrl.searchParams.get('array_type'), '1');
  assert.ok(requestedUrls.every(url => (
    url.searchParams.get('lat') === '40.1' &&
    url.searchParams.get('lon') === '-111.9' &&
    url.searchParams.get('dataset') === 'nsrdb' &&
    url.searchParams.get('system_capacity') === '4.8' &&
    url.searchParams.get('losses') === '14' &&
    url.searchParams.get('module_type') === '0' &&
    url.searchParams.get('array_type') === '1'
  )));
  assert.deepEqual(
    requestedUrls.slice(1, 8).map(url => Number(url.searchParams.get('tilt'))),
    [0, 10, 20, 30, 40, 50, 60],
  );
  assert.ok(requestedUrls.slice(1, 8).every(url => url.searchParams.get('azimuth') === '180'));
  assert.deepEqual(
    requestedUrls.slice(8).map(url => Number(url.searchParams.get('azimuth'))),
    [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330],
  );
  assert.ok(requestedUrls.slice(8).every(url => url.searchParams.get('tilt') === '40'));
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.annualAcKwh, 8_900);
  assert.deepEqual(response.body.location, { latitudeDeg: 40.1, longitudeDeg: -111.9 });
  assert.equal(response.body.dataset, 'nsrdb');
  assert.equal(response.body.configuration.moduleType, 0);
  assert.equal(response.body.configuration.arrayType, 1);
  assert.equal(response.body.modelVersion, '8.0.0');
  assert.equal(response.body.weatherDataSource, 'NSRDB test source');
  assert.equal(response.body.configuration.pvwattsInputs.module_type, 0);
  assert.equal(response.body.tiltOptimization.recommendedTiltDeg, 40);
  assert.equal(response.body.tiltOptimization.azimuthDeg, 180);
  assert.deepEqual(response.body.tiltOptimization.candidates.map(item => item.tiltDeg), [0, 10, 20, 30, 40, 50, 60]);
  assert.equal(response.body.azimuthOptimization.recommendedAzimuthDeg, 240);
  assert.equal(response.body.azimuthOptimization.tiltDeg, 40);
  assert.deepEqual(
    response.body.azimuthOptimization.candidates.map(item => item.azimuthDeg),
    [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330],
  );
  assert.deepEqual(response.body.warnings, ['Test warning [REDACTED]']);
  assert.equal(JSON.stringify(response.body).includes(apiKey), false);
  assert.equal(response.headers['Cache-Control'], 'no-store');
});

test('normalizes the north azimuth endpoint accepted by the form', async t => {
  withApiKey(t, 'test-key');
  const requestedUrls = [];
  withFetch(t, async url => {
    requestedUrls.push(new URL(url));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        version: '8.0.0',
        outputs: { ac_annual: 7200 },
        station_info: { weather_data_source: 'NSRDB test source' },
      }),
    };
  });
  const response = createResponse();

  await pvwattsHandler(validRequest({ azimuthDeg: 360 }), response);

  assert.equal(response.statusCode, 200);
  assert.ok(requestedUrls.some(url => url.searchParams.get('tilt') === '35' && url.searchParams.get('azimuth') === '0'));
  assert.equal(response.body.configuration.azimuthDeg, 360);
  assert.equal(response.body.configuration.pvwattsAzimuthDeg, 0);
});

test('does not return a tilt recommendation when any candidate fails', async t => {
  withApiKey(t, 'test-key');
  withFetch(t, async url => {
    const requestedUrl = new URL(url);
    if (requestedUrl.searchParams.get('tilt') === '40' && requestedUrl.searchParams.get('azimuth') === '180') {
      return {
        ok: true,
        status: 200,
        json: async () => ({ errors: ['Candidate unavailable'] }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        version: '8.0.0',
        outputs: { ac_annual: 7200 },
        station_info: { weather_data_source: 'NSRDB test source' },
      }),
    };
  });
  const response = createResponse();

  await pvwattsHandler(validRequest(), response);

  assert.equal(response.statusCode, 502);
  assert.equal(response.body.error, 'provider_error');
  assert.deepEqual(response.body.details.scenario, { tiltDeg: 40, azimuthDeg: 180 });
});

test('selects the smallest tilt when candidate production ties', async t => {
  withApiKey(t, 'test-key');
  withFetch(t, async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      version: '8.0.0',
      outputs: { ac_annual: 7200 },
      station_info: { weather_data_source: 'NSRDB test source' },
    }),
  }));
  const response = createResponse();

  await pvwattsHandler(validRequest(), response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.tiltOptimization.recommendedTiltDeg, 0);
  assert.equal(response.body.azimuthOptimization.recommendedAzimuthDeg, 0);
});

test('does not return an azimuth recommendation when any candidate fails', async t => {
  withApiKey(t, 'test-key');
  withFetch(t, async url => {
    const requestedUrl = new URL(url);
    if (requestedUrl.searchParams.get('azimuth') === '240') {
      return {
        ok: true,
        status: 200,
        json: async () => ({ errors: ['Candidate unavailable'] }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        version: '8.0.0',
        outputs: { ac_annual: 7200 },
        station_info: { weather_data_source: 'NSRDB test source' },
      }),
    };
  });
  const response = createResponse();

  await pvwattsHandler(validRequest(), response);

  assert.equal(response.statusCode, 502);
  assert.equal(response.body.error, 'provider_error');
  assert.deepEqual(response.body.details.scenario, { tiltDeg: 0, azimuthDeg: 240 });
});

test('rejects candidates with inconsistent weather provenance', async t => {
  withApiKey(t, 'test-key');
  withFetch(t, async url => {
    const requestedUrl = new URL(url);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        version: '8.0.0',
        outputs: { ac_annual: 7200 },
        station_info: {
          weather_data_source: requestedUrl.searchParams.get('azimuth') === '240'
            ? 'Different NSRDB source'
            : 'NSRDB test source',
        },
      }),
    };
  });
  const response = createResponse();

  await pvwattsHandler(validRequest(), response);

  assert.equal(response.statusCode, 502);
  assert.equal(response.body.error, 'inconsistent_provider_source');
  assert.deepEqual(response.body.details.scenario, { tiltDeg: 0, azimuthDeg: 240 });
});

test('returns provider failures explicitly', async t => {
  withApiKey(t, 'test-key');
  withFetch(t, async () => ({
    ok: true,
    status: 200,
    json: async () => ({ errors: ['TMY resource unavailable'] }),
  }));
  const response = createResponse();

  await pvwattsHandler(validRequest(), response);

  assert.equal(response.statusCode, 502);
  assert.equal(response.body.error, 'provider_error');
  assert.deepEqual(response.body.details.providerErrors, ['TMY resource unavailable']);
});

test('reports an unsuccessful provider HTTP response', async t => {
  withApiKey(t, 'test-key');
  withFetch(t, async () => ({
    ok: false,
    status: 429,
    json: async () => ({ errors: ['Rate limit exceeded'] }),
  }));
  const response = createResponse();

  await pvwattsHandler(validRequest(), response);

  assert.equal(response.statusCode, 502);
  assert.equal(response.body.error, 'provider_error');
  assert.equal(response.body.details.providerStatus, 429);
});

test('does not report success when annual AC output is missing', async t => {
  withApiKey(t, 'test-key');
  withFetch(t, async () => ({
    ok: true,
    status: 200,
    json: async () => ({ outputs: {} }),
  }));
  const response = createResponse();

  await pvwattsHandler(validRequest(), response);

  assert.equal(response.statusCode, 502);
  assert.equal(response.body.error, 'missing_annual_output');
});

test('does not report success when model provenance is missing', async t => {
  withApiKey(t, 'test-key');
  withFetch(t, async () => ({
    ok: true,
    status: 200,
    json: async () => ({ outputs: { ac_annual: 7200 } }),
  }));
  const response = createResponse();

  await pvwattsHandler(validRequest(), response);

  assert.equal(response.statusCode, 502);
  assert.equal(response.body.error, 'missing_model_version');
});

test('does not report success when weather source metadata is missing', async t => {
  withApiKey(t, 'test-key');
  withFetch(t, async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      version: '8.0.0',
      outputs: { ac_annual: 7200 },
    }),
  }));
  const response = createResponse();

  await pvwattsHandler(validRequest(), response);

  assert.equal(response.statusCode, 502);
  assert.equal(response.body.error, 'missing_weather_source');
});

test('reports provider timeouts explicitly', async t => {
  withApiKey(t, 'test-key');
  withFetch(t, async () => {
    const error = new Error('request timed out');
    error.name = 'TimeoutError';
    throw error;
  });
  const response = createResponse();

  await pvwattsHandler(validRequest(), response);

  assert.equal(response.statusCode, 504);
  assert.equal(response.body.error, 'provider_timeout');
});

test('reports invalid JSON from PVWatts explicitly', async t => {
  withApiKey(t, 'test-key');
  withFetch(t, async () => ({
    ok: true,
    status: 200,
    json: async () => {
      throw new SyntaxError('invalid JSON');
    },
  }));
  const response = createResponse();

  await pvwattsHandler(validRequest(), response);

  assert.equal(response.statusCode, 502);
  assert.equal(response.body.error, 'invalid_provider_response');
});
