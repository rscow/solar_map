export const COST_ASSUMPTIONS = Object.freeze({
  installationUsdPerWattDc: 2.50,
  maintenanceUsdPerKwDcPerYear: 15,
  analysisPeriodYears: 25,
  inverterReplacementFraction: 0.25,
});

export class CostEstimateError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'CostEstimateError';
    this.code = code;
  }
}

export function estimateCosts(request, solarResult) {
  if (!request?.costs || !solarResult) {
    throw new CostEstimateError(
      'missing-solar-result',
      'A solar result is required to calculate costs.',
    );
  }

  if (
    !Number.isFinite(solarResult.systemCapacityKwDc) ||
    solarResult.systemCapacityKwDc <= 0
  ) {
    throw new CostEstimateError(
      'invalid-solar-result',
      'The solar result must include a positive system size in kW DC.',
    );
  }

  if (
    !Number.isFinite(solarResult.annualAcKwh) ||
    solarResult.annualAcKwh < 0
  ) {
    throw new CostEstimateError(
      'invalid-solar-result',
      'The solar result must include annual AC production in kWh/year.',
    );
  }

  if (Object.hasOwn(request.costs, 'installationCostUsd')) {
    const suppliedInstallationCost = request.costs.installationCostUsd;
    if (
      !Number.isFinite(suppliedInstallationCost) ||
      suppliedInstallationCost < 0
    ) {
      throw new CostEstimateError(
        'invalid-cost-input',
        'Enter a nonnegative installation cost in U.S. dollars.',
      );
    }
  }

  if (Object.hasOwn(request.costs, 'electricityPriceUsdPerKwh')) {
    const suppliedPrice = request.costs.electricityPriceUsdPerKwh;
    if (!Number.isFinite(suppliedPrice) || suppliedPrice < 0) {
      throw new CostEstimateError(
        'invalid-cost-input',
        'Enter a nonnegative electricity price in U.S. dollars per kWh.',
      );
    }
  }

  const installationCostUsd = Object.hasOwn(request.costs, 'installationCostUsd')
    ? request.costs.installationCostUsd
    : (
        solarResult.systemCapacityKwDc *
        1_000 *
        COST_ASSUMPTIONS.installationUsdPerWattDc
      );

  const maintenanceCostUsd =
    COST_ASSUMPTIONS.analysisPeriodYears *
    solarResult.systemCapacityKwDc *
    COST_ASSUMPTIONS.maintenanceUsdPerKwDcPerYear;
  const inverterReplacementCostUsd =
    installationCostUsd * COST_ASSUMPTIONS.inverterReplacementFraction;
  const lifetimeOwnershipCostUsd =
    installationCostUsd +
    maintenanceCostUsd +
    inverterReplacementCostUsd;

  const assumptions = [
    {
      code: 'cost-model',
      message: Object.hasOwn(request.costs, 'installationCostUsd')
        ? 'Planning assumptions: supplied installation cost, $15 US/kW DC/year maintenance, 25-year analysis period, and 25 percent of installation cost for inverter replacement.'
        : 'Planning assumptions: $2.50 US/watt DC installation, $15 US/kW DC/year maintenance, 25-year analysis period, and 25 percent of installation cost for inverter replacement.',
    },
    {
      code: 'lifetime-cost-definition',
      message: 'Lifetime ownership cost equals installation cost plus maintenance over 25 years plus one inverter replacement allowance.',
    },
  ];

  const result = {
    installationCostUsd,
    lifetimeOwnershipCostUsd,
    assumptions,
    warnings: [
      'Costs and savings are planning estimates, not guarantees or installer quotes.',
      'Financing, incentives, taxes, fixed electricity charges, time-of-use pricing, export compensation, and exact electricity-bill savings are excluded.',
    ],
  };

  if (Object.hasOwn(request.costs, 'electricityPriceUsdPerKwh')) {
    result.annualBillSavingsUsdPerYear =
      solarResult.annualAcKwh *
      request.costs.electricityPriceUsdPerKwh;
    result.assumptions.push({
      code: 'gross-annual-savings',
      message: 'Gross annual bill savings equal annual AC production in kWh/year multiplied by the supplied electricity price in U.S. dollars/kWh.',
    });
  }

  return result;
}
