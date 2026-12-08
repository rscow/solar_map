import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COST_ASSUMPTIONS, estimateCosts } from '../src/costs.js';

function request(costs = {}) {
  return {
    costs,
  };
}

function solarResult(systemCapacityKwDc, annualAcKwh = 0) {
  return {
    systemCapacityKwDc,
    annualAcKwh,
  };
}

test('VC-1 reproduces the 35,000 US dollar installation and 49,000 US dollar lifetime costs', () => {
  const result = estimateCosts(
    request({ electricityPriceUsdPerKwh: 0.15 }),
    solarResult(14, 18_000),
  );

  assert.equal(result.installationCostUsd, 35_000);
  assert.equal(result.lifetimeOwnershipCostUsd, 49_000);
  assert.equal(result.annualBillSavingsUsdPerYear, 2_700);
});

test('VC-2 reproduces the 150,000 US dollar installation and 210,000 US dollar lifetime costs', () => {
  const result = estimateCosts(
    request({ electricityPriceUsdPerKwh: 0.15 }),
    solarResult(60, 90_000),
  );

  assert.equal(result.installationCostUsd, 150_000);
  assert.equal(result.lifetimeOwnershipCostUsd, 210_000);
  assert.equal(result.annualBillSavingsUsdPerYear, 13_500);
});

test('uses the default installation estimate and omits savings without a price', () => {
  const result = estimateCosts(
    request(),
    solarResult(14, 18_000),
  );

  assert.equal(result.installationCostUsd, 35_000);
  assert.equal(
    result.lifetimeOwnershipCostUsd,
    35_000 + (25 * 14 * COST_ASSUMPTIONS.maintenanceUsdPerKwDcPerYear) + (35_000 * 0.25),
  );
  assert.equal(Object.hasOwn(result, 'annualBillSavingsUsdPerYear'), false);
});

test('retains a zero electricity price while calculating installation cost', () => {
  const result = estimateCosts(
    request({ electricityPriceUsdPerKwh: 0 }),
    solarResult(14, 18_000),
  );

  assert.equal(result.installationCostUsd, 35_000);
  assert.equal(result.lifetimeOwnershipCostUsd, 49_000);
  assert.equal(result.annualBillSavingsUsdPerYear, 0);
});
