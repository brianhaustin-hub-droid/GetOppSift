import type { CommercialQuotation, FinancialScenario } from '../types/part5Commercial';

function nonNeg(value: number): number {
  if (!Number.isFinite(value) || Number.isNaN(value)) return 0;
  return Math.max(0, value);
}

export interface ComputedFinancialScenario {
  monthlyRevenueUsd: {
    managedPilots: number;
    perTask: number;
    hourlyExpert: number;
    platformFee: number;
    subscriptionRetainer: number;
    assessmentQualification: number;
    customRubricSetup: number;
    enterpriseManaged: number;
    total: number;
  };
  annualRevenueUsd: number;
  monthlyDirectCostsUsd: {
    contributorPayouts: number;
    qaReviewerCost: number;
    arbitrationEscalation: number;
    assessmentGrading: number;
    identityKyc: number;
    paymentProcessing: number;
    storageBandwidth: number;
    apiInfra: number;
    supportOps: number;
    total: number;
  };
  monthlyGrossProfitUsd: number;
  grossMarginPct: number;
  monthlyTotalOpexUsd: number;
  netMonthlyCashFlowUsd: number;
  monthlyBurnRateUsd: number;
  runwayMonthsStartingCash: number | null;
  runwayMonthsWithTargetRaise: number | null;
  modeledMonthlyPilotUnits: number;
  breakEvenPilotsPerMonth: number | null;
  ltvPerCustomerUsd: number;
  contributionAfterCacUsd: number;
  ltvToCacRatio: number | null;
  useOfFundsSumPct: number;
  useOfFundsValid: boolean;
  displayMultiplierFromUsd: number;
}

export function computeFinancialScenario(scenario: FinancialScenario): ComputedFinancialScenario {
  const r = scenario.revenue;
  const c = scenario.directCosts;
  const o = scenario.opex;
  const fx = nonNeg(scenario.fxToUsdRate) > 0 ? nonNeg(scenario.fxToUsdRate) : 1;

  const managedPilots = nonNeg(r.managedPilotCountPerMonth) * nonNeg(r.managedPilotAvgPriceUsd);
  const perTask = nonNeg(r.perTaskVolumePerMonth) * nonNeg(r.perTaskAvgPriceUsd);
  const hourlyExpert = nonNeg(r.hourlyExpertHoursPerMonth) * nonNeg(r.hourlyExpertBillRateUsd);
  const platformFee =
    nonNeg(r.platformFeeMonthlyGmvUsd) * (Math.min(100, nonNeg(r.platformFeeTakeRatePct)) / 100);
  const subscriptionRetainer =
    nonNeg(r.subscriptionRetainerAccounts) * nonNeg(r.subscriptionRetainerMonthlyUsd);
  const assessmentQualification =
    nonNeg(r.assessmentQualificationsPerMonth) * nonNeg(r.assessmentFeeUsd);
  const customRubricSetup =
    nonNeg(r.customRubricSetupCountPerMonth) * nonNeg(r.customRubricSetupFeeUsd);
  const enterpriseManaged =
    nonNeg(r.enterpriseManagedAccounts) * nonNeg(r.enterpriseManagedMonthlyUsd);

  const totalRevenue =
    managedPilots +
    perTask +
    hourlyExpert +
    platformFee +
    subscriptionRetainer +
    assessmentQualification +
    customRubricSetup +
    enterpriseManaged;

  const contributorPayouts = totalRevenue * (Math.min(100, nonNeg(c.contributorPayoutPct)) / 100);
  const qaReviewerCost = totalRevenue * (Math.min(100, nonNeg(c.qaReviewerCostPct)) / 100);
  const arbitrationEscalation =
    totalRevenue * (Math.min(100, nonNeg(c.arbitrationEscalationPct)) / 100);
  const assessmentGrading = nonNeg(c.assessmentGradingMonthlyUsd);
  const identityKyc = nonNeg(c.kycVerificationsPerMonth) * nonNeg(c.identityKycUnitUsd);
  const paymentProcessing = totalRevenue * (Math.min(100, nonNeg(c.paymentProcessingFeePct)) / 100);
  const storageBandwidth = nonNeg(c.storageBandwidthMonthlyUsd);
  const apiInfra = nonNeg(c.apiInfraMonthlyUsd);
  const supportOps = nonNeg(c.supportOpsMonthlyUsd);

  const totalDirectCosts =
    contributorPayouts +
    qaReviewerCost +
    arbitrationEscalation +
    assessmentGrading +
    identityKyc +
    paymentProcessing +
    storageBandwidth +
    apiInfra +
    supportOps;

  const monthlyGrossProfitUsd = totalRevenue - totalDirectCosts;
  const grossMarginPct = totalRevenue > 0 ? (monthlyGrossProfitUsd / totalRevenue) * 100 : 0;

  const monthlyTotalOpexUsd =
    nonNeg(o.monthlyEngineeringUsd) +
    nonNeg(o.monthlyProductOpsUsd) +
    nonNeg(o.monthlySalesGtmUsd) +
    nonNeg(o.monthlyLegalComplianceUsd);

  const netMonthlyCashFlowUsd = monthlyGrossProfitUsd - monthlyTotalOpexUsd;
  const monthlyBurnRateUsd = netMonthlyCashFlowUsd < 0 ? Math.abs(netMonthlyCashFlowUsd) : 0;

  const startingCash = nonNeg(o.startingCashUsd);
  const targetRaise = nonNeg(o.targetRaiseUsd);

  const runwayMonthsStartingCash =
    monthlyBurnRateUsd > 0 ? Number((startingCash / monthlyBurnRateUsd).toFixed(1)) : null;
  const runwayMonthsWithTargetRaise =
    monthlyBurnRateUsd > 0
      ? Number(((startingCash + targetRaise) / monthlyBurnRateUsd).toFixed(1))
      : null;

  const avgPilotGrossMarginRatio = grossMarginPct > 0 ? grossMarginPct / 100 : 0;
  const pilotUnitGrossProfit =
    nonNeg(r.managedPilotAvgPriceUsd) * avgPilotGrossMarginRatio;
  const fixedMonthlyOverhead =
    monthlyTotalOpexUsd + assessmentGrading + identityKyc + storageBandwidth + apiInfra + supportOps;

  const breakEvenPilotsPerMonth =
    pilotUnitGrossProfit > 0 ? Math.ceil(fixedMonthlyOverhead / pilotUnitGrossProfit) : null;

  const ltvPerCustomerUsd =
    pilotUnitGrossProfit * Math.max(0, nonNeg(o.expectedRepeatProjects));
  const cac = nonNeg(o.cacUsd);
  const contributionAfterCacUsd = ltvPerCustomerUsd - cac;
  const ltvToCacRatio = cac > 0 ? Number((ltvPerCustomerUsd / cac).toFixed(2)) : null;

  const u = scenario.useOfFunds;
  const useOfFundsSumPct = Number(
    (
      nonNeg(u.engineeringAndInfraPct) +
      nonNeg(u.complianceKycAndLegalPct) +
      nonNeg(u.enterpriseGtmAndPilotsPct) +
      nonNeg(u.qualityOpsAndSupportPct) +
      nonNeg(u.workingCapitalReservePct)
    ).toFixed(1),
  );
  const useOfFundsValid = Math.abs(useOfFundsSumPct - 100) < 0.05;

  return {
    monthlyRevenueUsd: {
      managedPilots,
      perTask,
      hourlyExpert,
      platformFee,
      subscriptionRetainer,
      assessmentQualification,
      customRubricSetup,
      enterpriseManaged,
      total: totalRevenue,
    },
    annualRevenueUsd: totalRevenue * 12,
    monthlyDirectCostsUsd: {
      contributorPayouts,
      qaReviewerCost,
      arbitrationEscalation,
      assessmentGrading,
      identityKyc,
      paymentProcessing,
      storageBandwidth,
      apiInfra,
      supportOps,
      total: totalDirectCosts,
    },
    monthlyGrossProfitUsd,
    grossMarginPct,
    monthlyTotalOpexUsd,
    netMonthlyCashFlowUsd,
    monthlyBurnRateUsd,
    runwayMonthsStartingCash,
    runwayMonthsWithTargetRaise,
    modeledMonthlyPilotUnits: nonNeg(r.managedPilotCountPerMonth),
    breakEvenPilotsPerMonth,
    ltvPerCustomerUsd,
    contributionAfterCacUsd,
    ltvToCacRatio,
    useOfFundsSumPct,
    useOfFundsValid,
    displayMultiplierFromUsd: 1 / fx,
  };
}

export interface ComputedQuotationSummary {
  totalEstimatedHours: number;
  grossDeliverySubtotal: number;
  setupFee: number;
  totalQuotedPrice: number;
  contributorDirectCost: number;
  qaOverheadCost: number;
  kycCost: number;
  paymentProcessingCost: number;
  infraAndToolingFlat: number;
  totalEstimatedDirectCost: number;
  estimatedGrossProfit: number;
  estimatedGrossMarginPct: number;
  effectiveUnitPrice: number;
  meetsTargetMarginFloor: boolean;
}

export function computeCommercialQuotation(q: CommercialQuotation): ComputedQuotationSummary {
  const tasks = nonNeg(q.taskVolume);
  const mins = nonNeg(q.estimatedMinutesPerTask);
  const totalEstimatedHours = (tasks * mins) / 60;

  let grossDeliverySubtotal = 0;
  if (q.pricingModel === 'per_task') {
    grossDeliverySubtotal = tasks * nonNeg(q.billableRatePerUnit);
  } else if (q.pricingModel === 'hourly') {
    grossDeliverySubtotal = totalEstimatedHours * nonNeg(q.billableRatePerUnit);
  } else {
    grossDeliverySubtotal = nonNeg(q.billableRatePerUnit);
  }

  const setupFee = nonNeg(q.setupFee);
  const totalQuotedPrice = grossDeliverySubtotal + setupFee;

  const contributorDirectCost = totalEstimatedHours * nonNeg(q.contributorRatePerHour);
  const qaOverheadCost = contributorDirectCost * (Math.min(100, nonNeg(q.qaOverheadPct)) / 100);
  const kycCost = nonNeg(q.kycUnitsCount) * nonNeg(q.kycUnitCost);
  const paymentProcessingCost = totalQuotedPrice * (Math.min(100, nonNeg(q.paymentFeePct)) / 100);
  const infraAndToolingFlat = nonNeg(q.infraAndToolingFlat);

  const totalEstimatedDirectCost =
    contributorDirectCost +
    qaOverheadCost +
    kycCost +
    paymentProcessingCost +
    infraAndToolingFlat;

  const estimatedGrossProfit = totalQuotedPrice - totalEstimatedDirectCost;
  const estimatedGrossMarginPct =
    totalQuotedPrice > 0 ? (estimatedGrossProfit / totalQuotedPrice) * 100 : 0;

  const effectiveUnitPrice = tasks > 0 ? totalQuotedPrice / tasks : totalQuotedPrice;
  const meetsTargetMarginFloor =
    totalQuotedPrice > 0 && estimatedGrossMarginPct >= nonNeg(q.targetGrossMarginFloorPct);

  return {
    totalEstimatedHours,
    grossDeliverySubtotal,
    setupFee,
    totalQuotedPrice,
    contributorDirectCost,
    qaOverheadCost,
    kycCost,
    paymentProcessingCost,
    infraAndToolingFlat,
    totalEstimatedDirectCost,
    estimatedGrossProfit,
    estimatedGrossMarginPct,
    effectiveUnitPrice,
    meetsTargetMarginFloor,
  };
}
