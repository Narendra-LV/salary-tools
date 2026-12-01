import test from "node:test";
import assert from "node:assert/strict";
import {
  formatINR,
  calculateIndiaIncomeTax,
  calculateProfessionalTax,
  calculateIndiaInHandSalary,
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
