import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULTS } from '../src/inputs.js';
import { estimateSolar, SolarEstimateError, sizeSolarSystem } from '../src/solar.js';

function request(overrides = {}) {
  return {
    location: { latitudeDeg: 40.1, longitudeDeg: -111.9, countryCode: 'US' },
    building: {
      usableRoofAreaSqFt: 700,
      roofTiltDeg: 40,
      roofAzimuthDeg: 90,
      shading: 'light',
    },
    panel: {
      ratedPowerWattsDc: 400,
      areaSqFt: DEFAULTS.panelAreaSqFt,
    },
    assumptions: [],
    ...overrides,
  };
}

function tiltOptimization(recommendedTiltDeg = 40) {
  return {
    recommendedTiltDeg,
    azimuthDeg: 180,
    candidates: [
      { tiltDeg: 0, annualAcKwh: 8_000 },
      { tiltDeg: 10, annualAcKwh: 8_500 },
      { tiltDeg: 20, annualAcKwh: 9_000 },
      { tiltDeg: 30, annualAcKwh: 9_500 },
      { tiltDeg: 40, annualAcKwh: 10_000 },
      { tiltDeg: 50, annualAcKwh: 9_500 },
      { tiltDeg: 60, annualAcKwh: 9_000 },
    ],
  };
}

function azimuthOptimization(recommendedAzimuthDeg = 240, tiltDeg = 40) {
  return {
    recommendedAzimuthDeg,
    tiltDeg,
    candidates: Array.from({ length: 12 }, (_, index) => ({
      azimuthDeg: index * 30,
      tiltDeg,
      annualAcKwh: index === recommendedAzimuthDeg / 30 ? 12_500 : 12_000,
    })),
  };
}

function providerResponse(overrides = {}) {
  return {
    ok: true,
    json: async () => ({
      annualAcKwh: 12_345.6,
      dataset: 'nsrdb',
      modelVersion: '8.0.0',
      weatherDataSource: 'NSRDB PSM V3 GOES tmy-2020 3.2.0',
      solarResourceFile: 'resource.csv',
      configuration: { lossesPercent: 14, moduleType: 0, arrayType: 1 },
      warnings: [],
      tiltOptimization: tiltOptimization(),
      azimuthOptimization: azimuthOptimization(),
      ...overrides,
    }),
  };
}

test('sizes the Orem system using the roof reserve and panel defaults', () => {
  const result = sizeSolarSystem(request());

  assert.equal(result.panelCount, 35);
  assert.equal(result.systemCapacityKwDc, 14);
  assert.equal(result.usableAreaAfterReserveSqFt, 630);
});

test('VC-2 warehouse sizing follows the reserve and default panel area', () => {
  const result = sizeSolarSystem(request({
    building: {
      usableRoofAreaSqFt: 3_000,
      roofTiltDeg: 2.5,
      roofAzimuthDeg: 180,
      shading: 'light',
    },
  }));

  assert.equal(result.panelCount, 150);
  assert.equal(result.systemCapacityKwDc, 60);
  assert.equal(result.usableAreaAfterReserveSqFt, 2_700);
});

test('Panel counts change only when reserve-adjusted area reaches another panel', () => {
  const withRoofArea = usableRoofAreaSqFt => sizeSolarSystem(request({
    building: {
      usableRoofAreaSqFt,
      roofTiltDeg: 2.5,
      roofAzimuthDeg: 180,
      shading: 'light',
    },
  })).panelCount;

  assert.equal(withRoofArea(3_000), 150);
  assert.equal(withRoofArea(3_002), 150);
  assert.equal(withRoofArea(3_003), 151);
});

test('rejects a system that cannot meet the PVWatts minimum capacity', () => {
  assert.throws(
    () => sizeSolarSystem(request({
      building: { usableRoofAreaSqFt: 20 },
      panel: { ratedPowerWattsDc: 40, areaSqFt: 10 },
    })),
    error => error instanceof SolarEstimateError && error.code === 'system-capacity-out-of-range',
  );
});

test('posts validated location and sizing inputs to the server route', async () => {
  let requestedUrl;
  let requestOptions;
  const result = await estimateSolar(request(), {
    fetchImpl: async (url, options) => {
      requestedUrl = url;
      requestOptions = options;
      return providerResponse();
    },
  });

  assert.equal(requestedUrl, '/api/pvwatts');
  assert.equal(requestOptions.method, 'POST');
  assert.equal(requestOptions.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(requestOptions.body), {
    latitudeDeg: 40.1,
    longitudeDeg: -111.9,
    systemCapacityKwDc: 14,
    tiltDeg: 40,
    azimuthDeg: 90,
  });
  assert.equal(result.annualAcKwh, 12_345.6);
  assert.equal(result.dataset, 'nsrdb');
  assert.equal(result.tiltOptimization.recommendedTiltDeg, 40);
  assert.equal(result.azimuthOptimization.recommendedAzimuthDeg, 240);
  assert.equal(result.assumptions[0].code, 'nsrdb-tmy');
  assert.ok(result.assumptions.some(assumption => assumption.code === 'qualitative-shading'));
  assert.ok(result.assumptions.some(assumption => assumption.code === 'physical-suitability-not-assessed'));
});

test('surfaces provider errors without turning them into a solar result', async () => {
  await assert.rejects(
    estimateSolar(request(), {
      fetchImpl: async () => ({
        ok: false,
        json: async () => ({
          error: 'provider_timeout',
          message: 'PVWatts did not respond in time.',
        }),
      }),
    }),
    error => error instanceof SolarEstimateError && error.code === 'provider_timeout',
  );
});

test('explains when the estimate endpoint returns non-JSON data', async () => {
  await assert.rejects(
    estimateSolar(request(), {
      fetchImpl: async () => ({
        status: 404,
        headers: { get: () => 'text/html; charset=utf-8' },
        json: async () => {
          throw new SyntaxError('Unexpected token <');
        },
      }),
    }),
    error => (
      error instanceof SolarEstimateError &&
      error.code === 'invalid-provider-response' &&
      error.message.includes('HTTP 404') &&
      error.message.includes('text/html') &&
      error.message.includes('npx vercel dev')
    ),
  );
});

test('rejects incomplete successful provider payloads', async () => {
  await assert.rejects(
    estimateSolar(request(), {
      fetchImpl: async () => providerResponse({ weatherDataSource: null }),
    }),
    error => error instanceof SolarEstimateError && error.code === 'invalid-provider-response',
  );
});

test('rejects a provider tilt recommendation that does not match the best candidate', async () => {
  await assert.rejects(
    estimateSolar(request(), {
      fetchImpl: async () => providerResponse({
        tiltOptimization: tiltOptimization(30),
      }),
    }),
    error => error instanceof SolarEstimateError && error.code === 'invalid-provider-response',
  );
});

test('rejects an incomplete or inconsistent provider azimuth recommendation', async () => {
  const incorrectAzimuthOptimization = azimuthOptimization();
  incorrectAzimuthOptimization.recommendedAzimuthDeg = 210;
  await assert.rejects(
    estimateSolar(request(), {
      fetchImpl: async () => providerResponse({
        azimuthOptimization: incorrectAzimuthOptimization,
      }),
    }),
    error => error instanceof SolarEstimateError && error.code === 'invalid-provider-response',
  );
});

test('accepts the smallest azimuth when candidate production ties', async () => {
  const tiedAzimuthOptimization = {
    recommendedAzimuthDeg: 0,
    tiltDeg: 40,
    candidates: Array.from({ length: 12 }, (_, index) => ({
      azimuthDeg: index * 30,
      tiltDeg: 40,
      annualAcKwh: 12_000,
    })),
  };

  const result = await estimateSolar(request(), {
    fetchImpl: async () => providerResponse({
      azimuthOptimization: tiedAzimuthOptimization,
    }),
  });

  assert.equal(result.azimuthOptimization.recommendedAzimuthDeg, 0);
});
