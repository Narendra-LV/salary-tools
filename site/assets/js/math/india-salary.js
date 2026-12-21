/**
 * Deterministic India In-Hand Salary & Income Tax calculator (Tax Year / FY 2026-27; Income-tax Act, 2025).
 * Scope: Resident and non-resident ordinary salaried income (excludes capital gains / special-rate income).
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

/** Compute FY 2026-27 / Tax Year 2026-27 income tax, Section 87A rebate (Resident only) + marginal relief, surcharge, and 4% cess. */
export function calculateIndiaIncomeTax({
  taxableIncome = 0,
  regime = "new",
  ageGroup = "below60",
  residentStatus = "resident",
  applySec288Rounding = false,
} = {}) {
  const rawIncome = Math.max(0, Math.round(Number(taxableIncome) || 0));
  const incomeRounded10 = Math.round(rawIncome / 10) * 10;
  const income = applySec288Rounding ? incomeRounded10 : rawIncome;
  const isNew = regime !== "old";
  const isResident = residentStatus !== "nonresident";
  const effectiveAgeGroup = isResident ? ageGroup : "below60";
  const slabs = isNew ? NEW_REGIME_SLABS : (OLD_REGIME_SLABS[effectiveAgeGroup] || OLD_REGIME_SLABS.below60);
  const surchargeTiers = isNew ? NEW_SURCHARGE_TIERS : OLD_SURCHARGE_TIERS;

  const basicTax = computeSlabTax(income, slabs);
  let rebate87A = 0;
  let marginalRelief87A = 0;
  let taxAfterRebate = basicTax;

  // Sec 87A rebate & marginal relief apply strictly to Resident individuals (not Non-Residents).
  if (isResident) {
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
  }

  const { surcharge, surchargeMarginalRelief } = computeSurchargeWithRelief(
    income,
    taxAfterRebate,
    slabs,
    surchargeTiers
  );
  const cess = (taxAfterRebate + surcharge) * 0.04;
  const rawTotal = taxAfterRebate + surcharge + cess;
  const taxAfterRebateRounded = Math.round(taxAfterRebate);
  const surchargeRounded = Math.round(surcharge);
  const exactTotalTax = Math.round(rawTotal);
  // Income-tax Act Sec 288B: ignore paise, then round last rupee digit (<5 down, >=5 up) directly without intermediate ₹1 rounding.
  const taxPayableNearest10 = Math.round(Math.floor(Math.max(0, rawTotal) + 1e-9) / 10) * 10;
  const totalTax = applySec288Rounding ? taxPayableNearest10 : exactTotalTax;
  // Adjust rounded cess by <= ₹1 when needed so displayed components sum identically to exact totalTax.
  const cessRounded = Math.max(0, exactTotalTax - taxAfterRebateRounded - surchargeRounded);

  return {
    regime: isNew ? "new" : "old",
    residentStatus: isResident ? "resident" : "nonresident",
    taxableIncome: income,
    taxableIncomeRounded10: incomeRounded10,
    basicTax: Math.round(basicTax),
    rebate87A: Math.round(rebate87A),
    marginalRelief87A: Math.round(marginalRelief87A),
    taxAfterRebate: taxAfterRebateRounded,
    surcharge: surchargeRounded,
    surchargeMarginalRelief: Math.round(surchargeMarginalRelief),
    cess: cessRounded,
    totalTax,
    exactTotalTax,
    taxPayableNearest10,
    effectiveTaxRate: income > 0 ? Number(((totalTax / income) * 100).toFixed(2)) : 0,
  };
}

/** Calculate annual Professional Tax from monthly fixed gross salary by state / municipality. */
export function calculateProfessionalTax(monthlyGross, state = "karnataka", gender = "male") {
  const gross = Math.max(0, Number(monthlyGross) || 0);
  if (state === "none") return 0;
  if (state === "telangana") {
    if (gross <= 15000) return 0;
    if (gross <= 20000) return 150 * 12;
    return 200 * 12; // ₹2,400/yr
  }
  if (state === "tamilnadu") {
    // Greater Chennai Corporation (GCC) revised half-yearly PT schedule effective 2nd half of FY 2024-25 onward.
    const halfYearlyGross = gross * 6;
    if (halfYearlyGross <= 21000) return 0;
    if (halfYearlyGross <= 30000) return 180 * 2; // ₹360/yr
    if (halfYearlyGross <= 45000) return 425 * 2; // ₹850/yr
    if (halfYearlyGross <= 60000) return 930 * 2; // ₹1,860/yr
    if (halfYearlyGross <= 75000) return 1025 * 2; // ₹2,050/yr
    return 1250 * 2; // ₹2,500/yr
  }
  if (state === "maharashtra") {
    // Maharashtra State Tax on Professions Act: Women earning <= ₹25,000/month are exempt (₹0 PT).
    if (gender === "female" && gross <= 25000) return 0;
    if (gross <= 7500) return 0;
    if (gross <= 10000) return 175 * 12;
    return 2500; // ₹200 x 11 months + ₹300 in February
  }
  // Karnataka default (2023 amendment: ₹0 <= ₹24,999; ₹200 x 11 months + ₹300 in Feb >= ₹25,000)
  if (gross < 25000) return 0;
  return 2500;
}

function computeEpfBreakdown(basicAnnual, epfMode) {
  if (epfMode === "none") return { employeeEpf: 0, employerEpf: 0, employerEps: 0, employerEpfNet: 0 };
  const wageCapMonthly = epfMode === "cap15k" ? 15000 : epfMode === "cap25k" ? 25000 : Infinity;
  const contributoryBasicAnnual = Math.min(basicAnnual, wageCapMonthly * 12);
  const employeeEpf = Math.round(contributoryBasicAnnual * 0.12);
  const employerEpf = employeeEpf;
  // Statutory EPS allocation is 8.33% up to wage ceiling; remaining goes to EPF A/c 1.
  const epsWageAnnual = Math.min(basicAnnual, 25000 * 12, wageCapMonthly * 12);
  const employerEps = Math.round(epsWageAnnual * 0.0833);
  const employerEpfNet = Math.max(0, employerEpf - employerEps);
  return { employeeEpf, employerEpf, employerEps, employerEpfNet };
}

/**
 * Full India CTC -> In-Hand Salary breakdown comparing Tax Year 2026-27 New vs Old Tax Regimes.
 */
export function calculateIndiaInHandSalary(input = {}) {
  const validationErrors = [];
  const annualCtc = Math.max(0, Number(input.annualCtc) || 0);
  const rawBonus = Math.max(0, Number(input.bonusAnnual) || 0);
  if (rawBonus > annualCtc && annualCtc > 0) {
    validationErrors.push(`Annual Bonus (${formatINR(rawBonus)}) cannot exceed Annual CTC (${formatINR(annualCtc)}).`);
  }
  const bonusAnnual = Math.min(annualCtc, rawBonus);
  const fixedCtc = Math.max(0, annualCtc - bonusAnnual);
  const basicPercent = Math.min(
    100,
    Math.max(
      0,
      input.basicPercent === undefined || input.basicPercent === null || input.basicPercent === ""
        ? 50
        : Number(input.basicPercent) || 0
    )
  );
  const basicAnnual = Math.round(fixedCtc * (basicPercent / 100));

  const epfMode = input.epfMode || "uncapped12";
  const epf = computeEpfBreakdown(basicAnnual, epfMode);
  const employerEpfAnnual = epf.employerEpf;
  const employeeEpfAnnual = epf.employeeEpf;
  const includeGratuityInCtc = input.includeGratuityInCtc !== false;
  const gratuityAnnual = includeGratuityInCtc ? Math.round(basicAnnual * 0.0481) : 0;

  const employerNpsInput = Math.max(0, Number(input.employerNpsAnnual) || 0);
  const maxEmployerNpsRoom = Math.max(0, annualCtc - employerEpfAnnual - gratuityAnnual);
  if (employerNpsInput > maxEmployerNpsRoom && annualCtc > 0) {
    validationErrors.push(`Employer NPS (${formatINR(employerNpsInput)}) exceeds remaining CTC (${formatINR(maxEmployerNpsRoom)}) after Employer EPF and Gratuity.`);
  }
  const employerNpsAnnual = Math.min(employerNpsInput, maxEmployerNpsRoom);
  const vpfAnnual = Math.max(0, Number(input.vpfMonthly) || 0) * 12;
  const otherDeductionsAnnual = Math.max(0, Number(input.otherDeductionsMonthly) || 0) * 12;

  // Gross salary excludes employer-side statutory provisions paid inside CTC.
  const grossSalaryAnnual = Math.max(
    0,
    Math.round(annualCtc - employerEpfAnnual - gratuityAnnual - employerNpsAnnual)
  );
  const fixedGrossAnnual = Math.max(0, grossSalaryAnnual - bonusAnnual);
  const specialAllowanceAnnual = fixedGrossAnnual - basicAnnual;
  if (annualCtc > 0 && specialAllowanceAnnual < 0) {
    validationErrors.push(
      `Impossible CTC structure: Basic Pay (${formatINR(basicAnnual)}) exceeds Fixed Gross Salary (${formatINR(fixedGrossAnnual)}) by ${formatINR(Math.abs(specialAllowanceAnnual))} because Employer EPF/Gratuity/NPS are deducted from CTC.`
    );
  }
  // Base monthly PT on fixed recurring salary rather than annualized one-time bonus.
  const professionalTaxAnnual = calculateProfessionalTax(
    fixedGrossAnnual / 12,
    input.statePt || "karnataka",
    input.gender || "male"
  );
  if (annualCtc > 0 && employeeEpfAnnual + vpfAnnual + professionalTaxAnnual + otherDeductionsAnnual > grossSalaryAnnual) {
    validationErrors.push("Total recurring non-tax employee deductions exceed Annual Gross Salary.");
  }

  // Sec 17(2)(vii): aggregate employer PF + NPS above ₹7,50,000 is taxable perquisite in both regimes.
  const sec17RetirementPerquisite = Math.max(0, employerEpfAnnual + employerNpsAnnual - 750000);
  const residentStatus = input.residentStatus === "nonresident" ? "nonresident" : "resident";
  const applySec288Rounding = Boolean(input.applySec288Rounding);

  // New Regime taxable income (Std Ded ₹75,000; Employer NPS exempt up to 14% Basic).
  const newNpsExemptCap = basicAnnual * 0.14;
  const newExcessEmployerNps = Math.max(0, employerNpsAnnual - newNpsExemptCap);
  const newTaxableIncome = Math.max(0, grossSalaryAnnual + sec17RetirementPerquisite + newExcessEmployerNps - 75000);
  const newTax = calculateIndiaIncomeTax({
    taxableIncome: newTaxableIncome,
    regime: "new",
    ageGroup: input.ageGroup || "below60",
    residentStatus,
    applySec288Rounding,
  });

  // Old Regime taxable income (Std Ded ₹50,000 + PT + HRA + 80C + 80D + 80CCD(1B) + Sec 24; Emp NPS exempt 10% Basic).
  const oldNpsExemptCap = basicAnnual * 0.10;
  const oldExcessEmployerNps = Math.max(0, employerNpsAnnual - oldNpsExemptCap);
  const hraExemption = Math.max(0, Number(input.hraExemptionAnnual) || 0);
  const sec80CUsed = Math.min(150000, employeeEpfAnnual + vpfAnnual + Math.max(0, Number(input.sec80CAnnual) || 0));
  const sec80DUsed = Math.min(100000, Math.max(0, Number(input.sec80DAnnual) || 0));
  const sec80CCD1BUsed = Math.min(50000, Math.max(0, Number(input.sec80CCD1BAnnual) || 0));
  const sec24Used = Math.min(200000, Math.max(0, Number(input.sec24HomeLoanAnnual) || 0));
  const oldTotalDeductions = 50000 + professionalTaxAnnual + hraExemption + sec80CUsed + sec80DUsed + sec80CCD1BUsed + sec24Used;
  const oldTaxableIncome = Math.max(0, grossSalaryAnnual + sec17RetirementPerquisite + oldExcessEmployerNps - oldTotalDeductions);
  const oldTax = calculateIndiaIncomeTax({
    taxableIncome: oldTaxableIncome,
    regime: "old",
    ageGroup: input.ageGroup || "below60",
    residentStatus,
    applySec288Rounding,
  });

  function finalizeRegime(taxResult, fixedTaxableIncome) {
    const annualTakeHome = Math.max(
      0,
      Math.round(grossSalaryAnnual - employeeEpfAnnual - vpfAnnual - professionalTaxAnnual - taxResult.totalTax - otherDeductionsAnnual)
    );
    const monthlyTakeHome = Math.round(annualTakeHome / 12);
    let monthlyFixedTakeHome = monthlyTakeHome;
    if (bonusAnnual > 0) {
      const fixedOnlyTax = calculateIndiaIncomeTax({
        taxableIncome: fixedTaxableIncome,
        regime: taxResult.regime,
        ageGroup: input.ageGroup || "below60",
        residentStatus,
        applySec288Rounding,
      }).totalTax;
      const netBonus = Math.max(0, bonusAnnual - Math.max(0, taxResult.totalTax - fixedOnlyTax));
      monthlyFixedTakeHome = Math.max(0, Math.round((annualTakeHome - netBonus) / 12));
    }
    return {
      ...taxResult,
      annualInHand: annualTakeHome,
      monthlyInHand: monthlyTakeHome,
      monthlyFixedInHand: monthlyFixedTakeHome,
      totalEmployeeDeductionsAnnual: Math.round(employeeEpfAnnual + vpfAnnual + professionalTaxAnnual + taxResult.totalTax + otherDeductionsAnnual),
    };
  }

  const newFixedTaxable = Math.max(0, fixedGrossAnnual + sec17RetirementPerquisite + newExcessEmployerNps - 75000);
  const oldFixedTaxable = Math.max(0, fixedGrossAnnual + sec17RetirementPerquisite + oldExcessEmployerNps - oldTotalDeductions);
  const newRegime = finalizeRegime(newTax, newFixedTaxable);
  const oldRegime = finalizeRegime(oldTax, oldFixedTaxable);
  const recommendedRegime = newRegime.totalTax <= oldRegime.totalTax ? "new" : "old";
  const taxSavingsAnnual = Math.abs(newRegime.totalTax - oldRegime.totalTax);
  const ctcReconciliationDelta = Math.round(annualCtc) - (grossSalaryAnnual + employerEpfAnnual + gratuityAnnual + Math.round(employerNpsAnnual));

  return {
    valid: validationErrors.length === 0,
    validationErrors,
    residentStatus,
    annualCtc: Math.round(annualCtc),
    fixedCtc: Math.round(fixedCtc),
    bonusAnnual: Math.round(bonusAnnual),
    basicAnnual,
    specialAllowanceAnnual,
    grossSalaryAnnual,
    fixedGrossAnnual,
    employerEpfAnnual,
    employerEpsAnnual: epf.employerEps,
    employerEpfNetAnnual: epf.employerEpfNet,
    employeeEpfAnnual,
    gratuityAnnual,
    employerNpsAnnual: Math.round(employerNpsAnnual),
    vpfAnnual: Math.round(vpfAnnual),
    otherDeductionsAnnual: Math.round(otherDeductionsAnnual),
    professionalTaxAnnual,
    ctcReconciliationDelta,
    sec17RetirementPerquisite: Math.round(sec17RetirementPerquisite),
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
  completed240DaysFifthYear = false,
  fixedTerm = false,
  priorExemptGratuityUsed = 0,
} = {}) {
  const wages = Math.max(0, Number(monthlyBasicPlusDa) || 0);
  const wholeYears = Math.max(0, Math.floor(Number(yearsOfService) || 0));
  const extraMonths = Math.max(0, Math.min(11, Math.floor(Number(monthsExtra) || 0)));

  // Under Sec 4(2) of the Payment of Gratuity Act, service exceeding 6 months rounds up to the next full year.
  const effectiveYears = coveredByAct ? wholeYears + (extraMonths > 6 ? 1 : 0) : wholeYears;
  const isConditionalFifthYear = coveredByAct && wholeYears === 4 && extraMonths >= 8 && !fixedTerm;
  const eligible =
    wholeYears >= 5 ||
    (fixedTerm && wholeYears >= 1) ||
    (isConditionalFifthYear && Boolean(completed240DaysFifthYear));
  const eligibilityStatus = wholeYears >= 5 || (fixedTerm && wholeYears >= 1)
    ? "statutorily_eligible"
    : isConditionalFifthYear
      ? (completed240DaysFifthYear ? "eligible_sec2a_240_days" : "conditional_5th_year")
      : "not_yet_vested";
  const multiplier = coveredByAct ? 15 / 26 : 15 / 30;
  const projectedFormulaAmount = Math.round(wages * multiplier * effectiveYears);
  const gratuityAmount = eligible ? projectedFormulaAmount : 0;
  const statutoryExemptCap = 2000000;
  const remainingCap = Math.max(0, statutoryExemptCap - Math.max(0, Number(priorExemptGratuityUsed) || 0));
  const taxExemptAmount = eligible ? Math.min(gratuityAmount, remainingCap) : 0;
  const taxableGratuity = eligible ? Math.max(0, gratuityAmount - taxExemptAmount) : 0;

  return {
    eligible,
    eligibilityStatus,
    effectiveYears,
    coveredByAct,
    projectedFormulaAmount,
    gratuityAmount,
    taxExemptAmount,
    taxableGratuity,
    statutoryExemptCap,
    remainingExemptCap: remainingCap,
  };
}
