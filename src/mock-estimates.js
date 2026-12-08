import { DEFAULTS } from './inputs.js';
import { COST_ASSUMPTIONS } from './costs.js';

const MOCK_ANNUAL_AC_KWH_PER_KW_DC = 1_285.7142857142858;

export function estimateMockSolar(request) {
  const usableAreaAfterReserveSqFt =
    request.building.usableRoofAreaSqFt * (1 - DEFAULTS.roofAreaReserveFraction);
  const panelCount = Math.floor(usableAreaAfterReserveSqFt / request.panel.areaSqFt);
  if (panelCount < 1) {
    const error = new Error('No panel fits in this usable roof area after the roof reserve.');
    error.code = 'roof-under-capacity';
    throw error;
  }

  const systemCapacityKwDc =
    panelCount * request.panel.ratedPowerWattsDc / 1_000;
  const annualAcKwh =
    systemCapacityKwDc * MOCK_ANNUAL_AC_KWH_PER_KW_DC;

  const tiltCandidates = [0, 10, 20, 30, 40, 50, 60].map((tiltDeg, index) => ({
    tiltDeg,
    annualAcKwh: annualAcKwh * (0.78 + 0.035 * index - (index > 4 ? (index - 4) * 0.03 : 0)),
  }));
  tiltCandidates[4].annualAcKwh = annualAcKwh;

  const azimuthCandidates = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(azimuthDeg => ({
    azimuthDeg,
    tiltDeg: 40,
    annualAcKwh: azimuthDeg === 180
      ? annualAcKwh
      : annualAcKwh * (azimuthDeg % 180 === 90 ? 0.94 : 0.86),
  }));

  return {
    usableAreaAfterReserveSqFt,
    panelCount,
    systemCapacityKwDc,
    annualAcKwh,
    dataset: 'nsrdb',
    modelVersion: '8-mock',
    weatherDataSource: 'Deterministic NSRDB TMY fixture',
    solarResourceFile: null,
    configuration: {
      moduleType: 0,
      arrayType: 1,
      systemCapacityKwDc,
      lossesPercent: 14,
      tiltDeg: request.building.roofTiltDeg,
      azimuthDeg: request.building.roofAzimuthDeg,
    },
    warnings: ['Deterministic mock data: no live PVWatts or NSRDB request was made.'],
    assumptions: [
      ...request.assumptions,
      {
        code: 'deterministic-mock',
        message: 'This is deterministic mock solar data, not a live NSRDB or PVWatts estimate.',
      },
      {
        code: 'nsrdb-tmy',
        message: 'Annual AC production is displayed as a TMY-based planning estimate for mock-flow verification only.',
      },
      {
        code: 'pvwatts-standard-roof',
        message: 'The mock models a Standard module, fixed roof-mounted array, and 14-percent total system loss.',
      },
      {
        code: 'qualitative-shading',
        message: `The selected shading level is ${request.building.shading}; no additional shading adjustment is applied.`,
      },
      {
        code: 'physical-suitability-not-assessed',
        message: 'Physical roof, structural, and mounting-hardware suitability are not assessed; confirm the configuration with a qualified installer.',
      },
    ],
    tiltOptimization: {
      recommendedTiltDeg: 40,
      azimuthDeg: 180,
      candidates: tiltCandidates,
    },
    azimuthOptimization: {
      recommendedAzimuthDeg: 180,
      tiltDeg: 40,
      candidates: azimuthCandidates,
    },
  };
}

export function estimateMockCost(request, solarResult) {
  if (!Number.isFinite(solarResult.systemCapacityKwDc) || solarResult.systemCapacityKwDc <= 0) {
    const error = new Error('The supplied solar result did not include a valid system capacity.');
    error.code = 'invalid-solar-result';
    throw error;
  }

  const installationCostUsd =
    solarResult.systemCapacityKwDc *
    1_000 *
    COST_ASSUMPTIONS.installationUsdPerWattDc;
  const maintenanceCostUsd =
    COST_ASSUMPTIONS.analysisPeriodYears *
    solarResult.systemCapacityKwDc *
    COST_ASSUMPTIONS.maintenanceUsdPerKwDcPerYear;
  const inverterReplacementCostUsd =
    installationCostUsd * COST_ASSUMPTIONS.inverterReplacementFraction;
  const lifetimeOwnershipCostUsd =
    installationCostUsd + maintenanceCostUsd + inverterReplacementCostUsd;

  const result = {
    installationCostUsd,
    lifetimeOwnershipCostUsd,
    assumptions: [
      {
        code: 'mock-cost-assumptions',
        message: 'This is a deterministic mock cost estimate, not a quote.',
      },
      {
        code: 'cost-model',
        message: '$2.50 US/watt DC estimated installation cost, $15 US/kW DC/year maintenance, a 25-year analysis period, and inverter replacement at 25 percent of installation cost.',
      },
    ],
    warnings: [
      'Financing, incentives, taxes, fixed electricity charges, time-of-use pricing, export compensation, and exact electricity-bill savings are excluded.',
    ],
  };

  if (request.costs.electricityPriceUsdPerKwh !== undefined) {
    result.annualBillSavingsUsdPerYear =
      solarResult.annualAcKwh * request.costs.electricityPriceUsdPerKwh;
  }

  return result;
}
