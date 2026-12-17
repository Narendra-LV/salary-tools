import test from "node:test";
import assert from "node:assert/strict";
import {
  formatINR,
  calculateIndiaIncomeTax,
  calculateProfessionalTax,
  calculateIndiaInHandSalary,
  calculateHraExemption,
  calculateGratuity,
} from "../site/assets/js/math/india-salary.js";

test("FY 2026-27 New Regime gives zero tax up to ₹12,00,000 taxable income and marginal relief near ₹12L", () => {
  const at12L = calculateIndiaIncomeTax({ taxableIncome: 1200000, regime: "new" });
  assert.equal(at12L.basicTax, 60000);
  assert.equal(at12L.rebate87A, 60000);
  assert.equal(at12L.totalTax, 0);

  // At ₹12,10,000 taxable, slab tax = 61,500, capped by marginal relief to 10,000 + 4% cess = 10,400
  const at1210k = calculateIndiaIncomeTax({ taxableIncome: 1210000, regime: "new" });
  assert.equal(at1210k.taxAfterRebate, 10000);
  assert.equal(at1210k.marginalRelief87A, 51500);
  assert.equal(at1210k.cess, 400);
  assert.equal(at1210k.totalTax, 10400);

  assert.equal(formatINR(1275000), "₹12,75,000");
});

test("Salaried CTC ₹12,75,000 pays zero New Regime tax after ₹75,000 standard deduction", () => {
  const res = calculateIndiaInHandSalary({
    annualCtc: 1275000,
    epfMode: "cap15k",
    includeGratuityInCtc: false,
    statePt: "karnataka",
  });
  // Gross = 12,75,000 - 21,600 (employer EPF) = 12,53,400; taxable = 12,53,400 - 75,000 = 11,78,400 <= 12L -> ₹0 tax
  assert.equal(res.newRegime.totalTax, 0);
  assert.equal(res.professionalTaxAnnual, 2500);

  // Even without EPF/gratuity (pure ₹12,75,000 gross salary), taxable = ₹12,00,000 -> ₹0 tax!
  const pureGross = calculateIndiaInHandSalary({
    annualCtc: 1275000,
    epfMode: "none",
    includeGratuityInCtc: false,
    statePt: "none",
  });
  assert.equal(pureGross.newRegime.taxableIncome, 1200000);
  assert.equal(pureGross.newRegime.totalTax, 0);
  assert.equal(pureGross.newRegime.annualInHand, 1275000);
});

test("Old vs New Regime comparison and September 2026 ₹25k EPFO cap compute cleanly", () => {
  const ptKA = calculateProfessionalTax(80000, "karnataka");
  const ptTG = calculateProfessionalTax(80000, "telangana");
  assert.equal(ptKA, 2500);
  assert.equal(ptTG, 2400);

  const highDedOld = calculateIndiaInHandSalary({
    annualCtc: 1800000,
    basicPercent: 50,
    epfMode: "cap25k",
    includeGratuityInCtc: true,
    statePt: "karnataka",
    hraExemptionAnnual: 300000,
    sec80CAnnual: 150000,
    sec80DAnnual: 50000,
    sec80CCD1BAnnual: 50000,
    sec24HomeLoanAnnual: 200000,
  });
  assert.equal(highDedOld.employerEpfAnnual, 36000);
  assert.equal(highDedOld.gratuityAnnual, Math.round(900000 * 0.0481));
  assert.equal(highDedOld.recommendedRegime, "old");
  assert.ok(highDedOld.oldRegime.totalTax < highDedOld.newRegime.totalTax);
});

test("Surcharge above ₹50L applies with marginal relief under New Regime", () => {
  const at51L = calculateIndiaIncomeTax({ taxableIncome: 5100000, regime: "new" });
  const at50L = calculateIndiaIncomeTax({ taxableIncome: 5000000, regime: "new" });
  // Extra tax before cess at 51L vs 50L cannot exceed the ₹1,00,000 extra income
  assert.ok(at51L.taxAfterRebate + at51L.surcharge - at50L.taxAfterRebate <= 100000);
  assert.ok(at51L.surchargeMarginalRelief > 0);
});

test("HRA exemption applies Section 10(13A) minimum of 3 rules for Metro and Non-Metro", () => {
  // Basic 6L, HRA 2.4L, Rent 3L, Non-Metro (40% = 2.4L, rent-10% = 2.4L, actual = 2.4L) -> 2.4L exempt
  const blr = calculateHraExemption({
    basicAnnual: 600000,
    hraReceivedAnnual: 240000,
    annualRentPaid: 300000,
    isMetro: false,
  });
  assert.equal(blr.exemptAnnual, 240000);
  assert.equal(blr.taxableHraAnnual, 0);

  // Basic 10L, HRA 5L, Rent 3.6L, Metro -> rent-10% = 2.6L is limiting rule
  const mum = calculateHraExemption({
    basicAnnual: 1000000,
    hraReceivedAnnual: 500000,
    annualRentPaid: 360000,
    isMetro: true,
  });
  assert.equal(mum.exemptAnnual, 260000);
  assert.equal(mum.taxableHraAnnual, 240000);
});

test("Gratuity computes 15/26 Act formula with 6-month rounding and ₹20L tax-free cap", () => {
  // Basic 1,00,000/mo, 5 years 7 months -> rounds to 6 years under Act
  const res = calculateGratuity({
    monthlyBasicPlusDa: 100000,
    yearsOfService: 5,
    monthsExtra: 7,
    coveredByAct: true,
  });
  assert.equal(res.eligible, true);
  assert.equal(res.effectiveYears, 6);
  assert.equal(res.gratuityAmount, Math.round((100000 * 15 * 6) / 26));
  assert.equal(res.taxableGratuity, 0);

  // Sec 4(2): "exceeding 6 months" rounds up -> 5y 6m stays 5 effective years
  const exactSixMonths = calculateGratuity({
    monthlyBasicPlusDa: 100000,
    yearsOfService: 5,
    monthsExtra: 6,
    coveredByAct: true,
  });
  assert.equal(exactSixMonths.effectiveYears, 5);
  assert.equal(exactSixMonths.eligible, true);

  // Unvested <5y not covered remains ineligible
  const unvested = calculateGratuity({
    monthlyBasicPlusDa: 50000,
    yearsOfService: 4,
    monthsExtra: 8,
    coveredByAct: false,
  });
  assert.equal(unvested.eligible, false);
  assert.equal(unvested.effectiveYears, 4);
});

test("Karnataka repealed PT slab, Old Regime age slabs, 80D cap, basicPercent=0, and Sec 17(2)(vii)", () => {
  // Karnataka repealed ₹15k-25k ₹150/mo slab; applies ₹2,500 only at ₹25,000+
  assert.equal(calculateProfessionalTax(20000, "karnataka"), 0);
  assert.equal(calculateProfessionalTax(24999, "karnataka"), 0);
  assert.equal(calculateProfessionalTax(25000, "karnataka"), 2500);
  assert.equal(calculateProfessionalTax(10000, "maharashtra"), 2100);
  assert.equal(calculateProfessionalTax(22000, "maharashtra", "female"), 0);
  assert.equal(calculateProfessionalTax(26000, "maharashtra", "female"), 2500);
  assert.equal(calculateProfessionalTax(75000 / 6, "tamilnadu"), 1025 * 2);

  // Age-specific Old Regime exemption limits
  assert.equal(calculateIndiaIncomeTax({ taxableIncome: 300000, regime: "old", ageGroup: "senior" }).basicTax, 0);
  assert.equal(calculateIndiaIncomeTax({ taxableIncome: 500000, regime: "old", ageGroup: "superSenior" }).basicTax, 0);

  // basicPercent=0 stays 0; sec80D capped at 100000; bonus does not trigger fixed monthly PT
  const res = calculateIndiaInHandSalary({
    annualCtc: 390000,
    bonusAnnual: 120000, // fixed gross = 270,000 -> 22,500/mo < 25k KA PT threshold
    basicPercent: 0,
    epfMode: "uncapped12",
    includeGratuityInCtc: true,
    statePt: "karnataka",
    sec80DAnnual: 250000,
  });
  assert.equal(res.basicAnnual, 0);
  assert.equal(res.professionalTaxAnnual, 0);
  assert.equal(res.oldDeductionsSummary.sec80DUsed, 100000);

  // Employer EPF + NPS above ₹7.5L triggers Sec 17(2)(vii) taxable perquisite
  const highNps = calculateIndiaInHandSalary({
    annualCtc: 5000000,
    basicPercent: 50,
    epfMode: "uncapped12", // Basic = 25L -> Emp EPF = 3L
    employerNpsAnnual: 600000, // Total 9L > 7.5L -> 1.5L Sec 17 perquisite
  });
  assert.equal(highNps.sec17RetirementPerquisite, 150000);

  // Breakdown sum invariant: taxAfterRebate + surcharge + cess === totalTax
  for (const inc of [1250000, 1575123, 5123456, 10500000, 21000000]) {
    for (const r of ["new", "old"]) {
      const t = calculateIndiaIncomeTax({ taxableIncome: inc, regime: r });
      assert.equal(t.taxAfterRebate + t.surcharge + t.cess, t.totalTax);
    }
  }
});
