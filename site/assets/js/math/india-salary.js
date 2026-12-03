/**
 * Deterministic India In-Hand Salary & Income Tax calculator (FY 2026-27 / AY 2027-28).
 * Pure functions only (no DOM dependencies) so unit tests run directly under Node.
 */

const NEW_REGIME_SLABS = [
  { limit: 400000, rate: 0 },
  { limit: 800000, rate: 0.05 },
  { limit: 1200000, rate: 0.1 },
  { limit: 1600000, rate: 0.15 },
  { limit: 2000000, rate: 0.2 },
  { limit: 2400000, rate: 0.25 },
  { limit: Infinity, rate: 0.3 },
];

const OLD_REGIME_SLABS = {
  below60: [
    { limit: 250000, rate: 0 },
    { limit: 500000, rate: 0.05 },
    { limit: 1000000, rate: 0.2 },
    { limit: Infinity, rate: 0.3 },
  ],
  senior: [
    { limit: 300000, rate: 0 },
    { limit: 500000, rate: 0.05 },
    { limit: 1000000, rate: 0.2 },
    { limit: Infinity, rate: 0.3 },
  ],
  superSenior: [
    { limit: 500000, rate: 0 },
    { limit: 1000000, rate: 0.2 },
    { limit: Infinity, rate: 0.3 },
  ],
};

const NEW_SURCHARGE_TIERS = [
  { threshold: 5000000, rate: 0.1 },
  { threshold: 10000000, rate: 0.15 },
  { threshold: 20000000, rate: 0.25 },
];

const OLD_SURCHARGE_TIERS = [
  { threshold: 5000000, rate: 0.1 },
  { threshold: 10000000, rate: 0.15 },
  { threshold: 20000000, rate: 0.25 },
  { threshold: 50000000, rate: 0.37 },
];

export function formatINR(value) {
  const num = Math.round(Number(value) || 0);
  const sign = num < 0 ? "-" : "";
  return `${sign}₹${Math.abs(num).toLocaleString("en-IN")}`;
}

function computeSlabTax(income, slabs) {
  let prev = 0;
  let tax = 0;
  for (const band of slabs) {
    if (income <= prev) break;
    const upper = band.limit === Infinity ? income : Math.min(income, band.limit);
    tax += (upper - prev) * band.rate;
    prev = upper;
  }
  return tax;
}

function computeSurchargeWithRelief(income, baseTax, slabs, tiers) {
  if (income <= 5000000 || baseTax <= 0) {
    return { surcharge: 0, surchargeMarginalRelief: 0 };
  }

  let activeIndex = -1;
  for (let i = 0; i < tiers.length; i += 1) {
    if (income > tiers[i].threshold) activeIndex = i;
  }
  const activeTier = tiers[activeIndex];
  const rawSurcharge = baseTax * activeTier.rate;
  const totalWithRaw = baseTax + rawSurcharge;

  // Marginal relief ensures extra tax + surcharge never exceeds income above the threshold.
  const threshold = activeTier.threshold;
  const prevRate = activeIndex > 0 ? tiers[activeIndex - 1].rate : 0;
  const taxAtThreshold = computeSlabTax(threshold, slabs);
  const totalAtThreshold = taxAtThreshold * (1 + prevRate);
  const maxAllowed = totalAtThreshold + (income - threshold);

  if (totalWithRaw > maxAllowed) {
    const cappedSurcharge = Math.max(0, maxAllowed - baseTax);
    return {
      surcharge: cappedSurcharge,
      surchargeMarginalRelief: totalWithRaw - maxAllowed,
    };
  }
  return { surcharge: rawSurcharge, surchargeMarginalRelief: 0 };
}

/** Compute FY 2026-27 income tax, Section 87A rebate + marginal relief, surcharge, and 4% cess. */
export function calculateIndiaIncomeTax({
  taxableIncome = 0,
  regime = "new",
  ageGroup = "below60",
} = {}) {
  const income = Math.max(0, Math.round(Number(taxableIncome) || 0));
  const isNew = regime !== "old";
  const slabs = isNew ? NEW_REGIME_SLABS : (OLD_REGIME_SLABS[ageGroup] || OLD_REGIME_SLABS.below60);
  const surchargeTiers = isNew ? NEW_SURCHARGE_TIERS : OLD_SURCHARGE_TIERS;

  const basicTax = computeSlabTax(income, slabs);
  let rebate87A = 0;
  let marginalRelief87A = 0;
  let taxAfterRebate = basicTax;

  if (isNew) {
    if (income <= 1200000) {
      rebate87A = Math.min(60000, basicTax);
      taxAfterRebate = Math.max(0, basicTax - rebate87A);
    } else {
      const excessOver12L = income - 1200000;
      if (basicTax > excessOver12L) {
        marginalRelief87A = basicTax - excessOver12L;
        taxAfterRebate = excessOver12L;
      }
    }
  } else if (income <= 500000) {
    rebate87A = Math.min(12500, basicTax);
    taxAfterRebate = Math.max(0, basicTax - rebate87A);
  }

  const { surcharge, surchargeMarginalRelief } = computeSurchargeWithRelief(
    income,
    taxAfterRebate,
    slabs,
    surchargeTiers
  );
  const cess = (taxAfterRebate + surcharge) * 0.04;
  const totalTax = Math.round(taxAfterRebate + surcharge + cess);

  return {
    regime: isNew ? "new" : "old",
    taxableIncome: income,
    basicTax: Math.round(basicTax),
    rebate87A: Math.round(rebate87A),
    marginalRelief87A: Math.round(marginalRelief87A),
    taxAfterRebate: Math.round(taxAfterRebate),
    surcharge: Math.round(surcharge),
    surchargeMarginalRelief: Math.round(surchargeMarginalRelief),
    cess: Math.round(cess),
    totalTax,
    effectiveTaxRate: income > 0 ? Number(((totalTax / income) * 100).toFixed(2)) : 0,
  };
}

/** Calculate annual and monthly Professional Tax from monthly gross salary by state. */
export function calculateProfessionalTax(monthlyGross, state = "karnataka") {
  const gross = Math.max(0, Number(monthlyGross) || 0);
  if (state === "none") return 0;
  if (state === "telangana") {
    if (gross <= 15000) return 0;
    if (gross <= 20000) return 150 * 12;
    return 200 * 12; // 2,400/yr
  }
  if (state === "tamilnadu") {
    const halfYearlyGross = gross * 6;
    if (halfYearlyGross <= 21000) return 0;
    if (halfYearlyGross <= 30000) return 135 * 2;
    if (halfYearlyGross <= 45000) return 315 * 2;
    if (halfYearlyGross <= 60000) return 690 * 2;
    if (halfYearlyGross <= 75000) return 1025 * 2;
    return 1250 * 2; // 2,500/yr
  }
  if (state === "maharashtra") {
    if (gross <= 7500) return 0;
    if (gross <= 10000) return 175 * 12;
    return 2500; // 200 x 11 + 300 in Feb
  }
  // Karnataka default
  if (gross <= 15000) return 0;
  if (gross <= 25000) return 150 * 12;
  return 2500; // 200 x 11 + 300 in Feb
}

function computeEpfAnnual(basicAnnual, epfMode) {
  if (epfMode === "none") return 0;
  if (epfMode === "cap15k") return Math.round(Math.min(basicAnnual * 0.12, 1800 * 12));
  if (epfMode === "cap25k") return Math.round(Math.min(basicAnnual * 0.12, 3000 * 12));
  return Math.round(basicAnnual * 0.12);
}

/**
 * Full India CTC -> In-Hand Salary breakdown comparing FY 2026-27 New vs Old Tax Regimes.
 */
export function calculateIndiaInHandSalary(input = {}) {
  const annualCtc = Math.max(0, Number(input.annualCtc) || 0);
  const bonusAnnual = Math.min(annualCtc, Math.max(0, Number(input.bonusAnnual) || 0));
  const fixedCtc = Math.max(0, annualCtc - bonusAnnual);
  const basicPercent = Math.min(100, Math.max(0, Number(input.basicPercent ?? 50) || 0));
  const basicAnnual = Math.round(fixedCtc * (basicPercent / 100));

  const epfMode = input.epfMode || "uncapped12";
  const employerEpfAnnual = computeEpfAnnual(basicAnnual, epfMode);
  const employeeEpfAnnual = employerEpfAnnual;
  const includeGratuityInCtc = input.includeGratuityInCtc !== false;
  const gratuityAnnual = includeGratuityInCtc ? Math.round(basicAnnual * 0.0481) : 0;

  const employerNpsAnnual = Math.max(0, Number(input.employerNpsAnnual) || 0);
  const vpfAnnual = Math.max(0, Number(input.vpfMonthly) || 0) * 12;
  const otherDeductionsAnnual = Math.max(0, Number(input.otherDeductionsMonthly) || 0) * 12;

  // Gross salary excludes employer-side statutory provisions paid inside CTC.
  const grossSalaryAnnual = Math.max(
    0,
    Math.round(annualCtc - employerEpfAnnual - gratuityAnnual - employerNpsAnnual)
  );
  const fixedGrossAnnual = Math.max(0, grossSalaryAnnual - bonusAnnual);
  const professionalTaxAnnual = calculateProfessionalTax(grossSalaryAnnual / 12, input.statePt || "karnataka");

  // New Regime taxable income (Std Ded ₹75,000; Employer NPS exempt up to 14% Basic).
  const newNpsExemptCap = basicAnnual * 0.14;
  const newExcessEmployerNps = Math.max(0, employerNpsAnnual - newNpsExemptCap);
  const newTaxableIncome = Math.max(0, grossSalaryAnnual + newExcessEmployerNps - 75000);
  const newTax = calculateIndiaIncomeTax({
    taxableIncome: newTaxableIncome,
    regime: "new",
    ageGroup: input.ageGroup || "below60",
  });

  // Old Regime taxable income (Std Ded ₹50,000 + PT + HRA + 80C + 80D + 80CCD(1B) + Sec 24; Emp NPS exempt 10% Basic).
  const oldNpsExemptCap = basicAnnual * 0.10;
  const oldExcessEmployerNps = Math.max(0, employerNpsAnnual - oldNpsExemptCap);
  const hraExemption = Math.max(0, Number(input.hraExemptionAnnual) || 0);
  const sec80CUsed = Math.min(150000, employeeEpfAnnual + vpfAnnual + Math.max(0, Number(input.sec80CAnnual) || 0));
  const sec80DUsed = Math.max(0, Number(input.sec80DAnnual) || 0);
  const sec80CCD1BUsed = Math.min(50000, Math.max(0, Number(input.sec80CCD1BAnnual) || 0));
  const sec24Used = Math.min(200000, Math.max(0, Number(input.sec24HomeLoanAnnual) || 0));
  const oldTotalDeductions = 50000 + professionalTaxAnnual + hraExemption + sec80CUsed + sec80DUsed + sec80CCD1BUsed + sec24Used;
  const oldTaxableIncome = Math.max(0, grossSalaryAnnual + oldExcessEmployerNps - oldTotalDeductions);
  const oldTax = calculateIndiaIncomeTax({
    taxableIncome: oldTaxableIncome,
    regime: "old",
    ageGroup: input.ageGroup || "below60",
  });

  function finalizeRegime(taxResult) {
    const annualTakeHome = Math.max(
      0,
      Math.round(grossSalaryAnnual - employeeEpfAnnual - vpfAnnual - professionalTaxAnnual - taxResult.totalTax - otherDeductionsAnnual)
    );
    const monthlyTakeHome = Math.round(annualTakeHome / 12);
    const monthlyFixedTakeHome = bonusAnnual > 0
      ? Math.max(0, Math.round((annualTakeHome - bonusAnnual * (1 - taxResult.effectiveTaxRate / 100)) / 12))
      : monthlyTakeHome;
    return {
      ...taxResult,
      annualInHand: annualTakeHome,
      monthlyInHand: monthlyTakeHome,
      monthlyFixedInHand: monthlyFixedTakeHome,
      totalEmployeeDeductionsAnnual: Math.round(employeeEpfAnnual + vpfAnnual + professionalTaxAnnual + taxResult.totalTax + otherDeductionsAnnual),
    };
  }

  const newRegime = finalizeRegime(newTax);
  const oldRegime = finalizeRegime(oldTax);
  const recommendedRegime = newRegime.totalTax <= oldRegime.totalTax ? "new" : "old";
  const taxSavingsAnnual = Math.abs(newRegime.totalTax - oldRegime.totalTax);

  return {
    annualCtc: Math.round(annualCtc),
    fixedCtc: Math.round(fixedCtc),
    bonusAnnual: Math.round(bonusAnnual),
    basicAnnual,
    grossSalaryAnnual,
    fixedGrossAnnual,
    employerEpfAnnual,
    employeeEpfAnnual,
    gratuityAnnual,
    employerNpsAnnual: Math.round(employerNpsAnnual),
    vpfAnnual: Math.round(vpfAnnual),
    otherDeductionsAnnual: Math.round(otherDeductionsAnnual),
    professionalTaxAnnual,
    oldDeductionsSummary: {
      standardDeduction: 50000,
      professionalTax: professionalTaxAnnual,
      hraExemption: Math.round(hraExemption),
      sec80CUsed: Math.round(sec80CUsed),
      sec80DUsed: Math.round(sec80DUsed),
      sec80CCD1BUsed: Math.round(sec80CCD1BUsed),
      sec24Used: Math.round(sec24Used),
      totalDeductions: Math.round(oldTotalDeductions),
    },
    newDeductionsSummary: {
      standardDeduction: 75000,
      employerNpsExempt: Math.round(Math.min(employerNpsAnnual, newNpsExemptCap)),
    },
    newRegime,
    oldRegime,
    recommendedRegime,
    taxSavingsAnnual,
  };
}

/**
 * Calculate India HRA Tax Exemption under Section 10(13A) & Rule 2A (Old Tax Regime).
 */
export function calculateHraExemption({
  basicAnnual = 0,
  daAnnual = 0,
  hraReceivedAnnual = 0,
  annualRentPaid = 0,
  isMetro = true,
} = {}) {
  const salaryForHra = Math.max(0, (Number(basicAnnual) || 0) + (Number(daAnnual) || 0));
  const hraReceived = Math.max(0, Number(hraReceivedAnnual) || 0);
  const rentPaid = Math.max(0, Number(annualRentPaid) || 0);
  const pctRate = isMetro ? 0.5 : 0.4;

  const actualHra = Math.round(hraReceived);
  const pctLimit = Math.round(salaryForHra * pctRate);
  const rentMinus10Pct = Math.round(Math.max(0, rentPaid - salaryForHra * 0.1));

  const exemptAnnual = Math.max(0, Math.min(actualHra, pctLimit, rentMinus10Pct));
  const taxableHraAnnual = Math.max(0, actualHra - exemptAnnual);

  let limitingRule = "Actual HRA received";
  if (exemptAnnual === rentMinus10Pct && rentMinus10Pct <= actualHra && rentMinus10Pct <= pctLimit) {
    limitingRule = "Rent paid minus 10% of Basic + DA";
  } else if (exemptAnnual === pctLimit && pctLimit <= actualHra) {
    limitingRule = isMetro ? "50% of Basic + DA (Metro)" : "40% of Basic + DA (Non-Metro)";
  }

  return {
    salaryForHra: Math.round(salaryForHra),
    actualHra,
    pctLimit,
    rentMinus10Pct,
    exemptAnnual,
    exemptMonthly: Math.round(exemptAnnual / 12),
    taxableHraAnnual,
    taxableHraMonthly: Math.round(taxableHraAnnual / 12),
    limitingRule,
  };
}

/**
 * Calculate India Gratuity under the Payment of Gratuity Act, 1972 (and non-covered establishments).
 */
export function calculateGratuity({
  monthlyBasicPlusDa = 0,
  yearsOfService = 5,
  monthsExtra = 0,
  coveredByAct = true,
} = {}) {
  const wages = Math.max(0, Number(monthlyBasicPlusDa) || 0);
  const wholeYears = Math.max(0, Math.floor(Number(yearsOfService) || 0));
  const extraMonths = Math.max(0, Math.min(11, Math.floor(Number(monthsExtra) || 0)));

  // Under the Act, 6+ months in the last year rounds up to the next full year.
  const effectiveYears = coveredByAct ? wholeYears + (extraMonths >= 6 ? 1 : 0) : wholeYears;
  const eligible = wholeYears >= 5 || (coveredByAct && wholeYears === 4 && extraMonths >= 8);
  const multiplier = coveredByAct ? 15 / 26 : 15 / 30;
  const gratuityAmount = Math.round(wages * multiplier * effectiveYears);
  const statutoryExemptCap = 2000000;
  const taxExemptAmount = Math.min(gratuityAmount, statutoryExemptCap);
  const taxableGratuity = Math.max(0, gratuityAmount - taxExemptAmount);

  return {
    eligible,
    effectiveYears,
    coveredByAct,
    gratuityAmount,
    taxExemptAmount,
    taxableGratuity,
    statutoryExemptCap,
  };
}
