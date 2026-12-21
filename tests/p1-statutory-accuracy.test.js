import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  calculateProfessionalTax,
  calculateIndiaInHandSalary,
  calculateIndiaIncomeTax,
  calculateGratuity,
  calculateHraExemption,
} from "../site/assets/js/math/india-salary.js";

test("P1-08: Chennai GCC Tamil Nadu, Karnataka, Maharashtra, and Telangana PT boundary slabs", () => {
  // Chennai GCC 2nd half FY 2024-25+ half-yearly schedule (audit case: ₹6,000/mo -> ₹36,000 half-yr -> ₹425*2 = ₹850/yr)
  assert.equal(calculateProfessionalTax(3500, "tamilnadu"), 0);       // ₹21,000 half-yr
  assert.equal(calculateProfessionalTax(21001 / 6, "tamilnadu"), 360); // ₹180*2
  assert.equal(calculateProfessionalTax(5000, "tamilnadu"), 360);     // ₹30,000 half-yr -> ₹180*2
  assert.equal(calculateProfessionalTax(6000, "tamilnadu"), 850);     // ₹36,000 half-yr -> ₹425*2
  assert.equal(calculateProfessionalTax(7500, "tamilnadu"), 850);     // ₹45,000 half-yr -> ₹425*2
  assert.equal(calculateProfessionalTax(45001 / 6, "tamilnadu"), 1860); // ₹930*2
  assert.equal(calculateProfessionalTax(10000, "tamilnadu"), 1860);   // ₹60,000 half-yr -> ₹930*2
  assert.equal(calculateProfessionalTax(60001 / 6, "tamilnadu"), 2050); // ₹1,025*2
  assert.equal(calculateProfessionalTax(12500, "tamilnadu"), 2050);   // ₹75,000 half-yr -> ₹1,025*2
  assert.equal(calculateProfessionalTax(75001 / 6, "tamilnadu"), 2500); // ₹1,250*2

  // Maharashtra gender-specific & general bounds
  assert.equal(calculateProfessionalTax(7500, "maharashtra", "male"), 0);
  assert.equal(calculateProfessionalTax(7501, "maharashtra", "male"), 175 * 12);
  assert.equal(calculateProfessionalTax(10000, "maharashtra", "male"), 175 * 12);
  assert.equal(calculateProfessionalTax(10001, "maharashtra", "male"), 2500);
  assert.equal(calculateProfessionalTax(25000, "maharashtra", "female"), 0);
  assert.equal(calculateProfessionalTax(25001, "maharashtra", "female"), 2500);

  // Karnataka (<₹25k ₹0; >=₹25k ₹2,500) & Telangana (<=15k ₹0, 15,001..20k ₹1,800, >20k ₹2,400)
  assert.equal(calculateProfessionalTax(24999, "karnataka"), 0);
  assert.equal(calculateProfessionalTax(25000, "karnataka"), 2500);
  assert.equal(calculateProfessionalTax(15000, "telangana"), 0);
  assert.equal(calculateProfessionalTax(15001, "telangana"), 1800);
  assert.equal(calculateProfessionalTax(20000, "telangana"), 1800);
  assert.equal(calculateProfessionalTax(20001, "telangana"), 2400);
});

test("P1-09: Impossible CTC combinations flag valid:false with zero accounting drift", () => {
  const bad = calculateIndiaInHandSalary({
    annualCtc: 1200000,
    basicPercent: 100,
    epfMode: "uncapped12",
    includeGratuityInCtc: true,
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.validationErrors.some((e) => e.includes("Impossible CTC structure")));
  assert.ok(bad.specialAllowanceAnnual < 0);
  assert.equal(bad.ctcReconciliationDelta, 0);

  const valid = calculateIndiaInHandSalary({ annualCtc: 1500000, basicPercent: 50, epfMode: "cap25k" });
  assert.equal(valid.valid, true);
  assert.equal(valid.validationErrors.length, 0);
  assert.equal(valid.ctcReconciliationDelta, 0);
  assert.equal(valid.grossSalaryAnnual + valid.employerEpfAnnual + valid.gratuityAnnual + valid.employerNpsAnnual, valid.annualCtc);
});

test("P1-10 & P1-11: NRI Section 87A exclusion, Sec 288B ₹10 rounding, Gratuity 4y8m conditional vesting, HRA validation", () => {
  // Non-residents cannot claim Section 87A rebate even under ₹12L, and Old Regime senior age slabs apply only to Residents
  const resTax = calculateIndiaIncomeTax({ taxableIncome: 1000000, regime: "new", residentStatus: "resident" });
  const nriTax = calculateIndiaIncomeTax({ taxableIncome: 1000000, regime: "new", residentStatus: "nonresident" });
  assert.equal(resTax.totalTax, 0);
  assert.equal(nriTax.rebate87A, 0);
  assert.ok(nriTax.totalTax > 40000);

  const resSeniorOld = calculateIndiaIncomeTax({ taxableIncome: 700000, regime: "old", ageGroup: "senior", residentStatus: "resident" });
  const nriSeniorOld = calculateIndiaIncomeTax({ taxableIncome: 700000, regime: "old", ageGroup: "senior", residentStatus: "nonresident" });
  assert.equal(resSeniorOld.basicTax, 50000);
  assert.equal(nriSeniorOld.basicTax, 52500);

  // Sec 288B rounds tax payable to nearest multiple of ₹10
  const sec288 = calculateIndiaIncomeTax({ taxableIncome: 1210004, regime: "new", applySec288Rounding: true });
  assert.equal(sec288.taxableIncome % 10, 0);
  assert.equal(sec288.totalTax % 10, 0);

  // Gratuity: 4y7m unvested, 4y8m conditional without 240d flag (payable ₹0!), 4y8m with 240d eligible (5 yrs)
  const g4y7m = calculateGratuity({ monthlyBasicPlusDa: 50000, yearsOfService: 4, monthsExtra: 7, coveredByAct: true });
  assert.equal(g4y7m.eligible, false);
  assert.equal(g4y7m.gratuityAmount, 0);

  const g4y8mUnchecked = calculateGratuity({ monthlyBasicPlusDa: 50000, yearsOfService: 4, monthsExtra: 8, coveredByAct: true });
  assert.equal(g4y8mUnchecked.eligible, false);
  assert.equal(g4y8mUnchecked.eligibilityStatus, "conditional_5th_year");
  assert.equal(g4y8mUnchecked.gratuityAmount, 0);
  assert.ok(g4y8mUnchecked.projectedFormulaAmount > 0);

  const g4y8mChecked = calculateGratuity({ monthlyBasicPlusDa: 50000, yearsOfService: 4, monthsExtra: 8, coveredByAct: true, completed240DaysFifthYear: true });
  assert.equal(g4y8mChecked.eligible, true);
  assert.equal(g4y8mChecked.effectiveYears, 5);
  assert.equal(g4y8mChecked.gratuityAmount, Math.round((50000 * 15 * 5) / 26));

  const zeroHra = calculateHraExemption({ basicAnnual: 600000, hraReceivedAnnual: 200000, annualRentPaid: 0, isMetro: true });
  assert.equal(zeroHra.exemptAnnual, 0);
});

test("Audit P2-5: Conditional UI & share-state isolation (MH gender hidden field, Old deductions vs New regime, Gratuity d240 share)", () => {
  // 1. Gender selection when statePt !== maharashtra must not alter Karnataka/Telangana PT
  const kaMale = calculateIndiaInHandSalary({ annualCtc: 240000, statePt: "karnataka", gender: "male" });
  const kaFemale = calculateIndiaInHandSalary({ annualCtc: 240000, statePt: "karnataka", gender: "female" });
  assert.equal(kaMale.professionalTaxAnnual, kaFemale.professionalTaxAnnual);

  // 2. Old-regime deductions must never leak into New-regime taxable income/tax
  const baseNew = calculateIndiaInHandSalary({ annualCtc: 1800000, hraExemptionAnnual: 0, sec80CAnnual: 0 });
  const withOldDeds = calculateIndiaInHandSalary({ annualCtc: 1800000, hraExemptionAnnual: 300000, sec80CAnnual: 150000, sec80DAnnual: 50000 });
  assert.equal(withOldDeds.newRegime.totalTax, baseNew.newRegime.totalTax);
  assert.ok(withOldDeds.oldRegime.totalTax < baseNew.oldRegime.totalTax);

  // 3. Gratuity share schema & encoder must preserve conditional d240 (4y8m continuous service) checkbox state
  const gratSrc = fs.readFileSync(path.resolve("site/assets/js/ui/gratuity-ui.js"), "utf8");
  assert.match(gratSrc, /d240:\s*\{\s*type:\s*"boolean"\s*\}/, "GRATUITY_SCHEMA must include d240 boolean");
  assert.match(gratSrc, /d240:\s*Boolean\(el240d\?\.checked\)/, "grat-share must serialize d240 checkbox state");
});

test("Audit 3 P2-7: Sec 288B rounding at ₹51,63,300 & ₹4,09,900 avoids intermediate ₹1 rounding drift across 20,016 scenarios", () => {
  // 51,63,300 New Regime exact tax: base 11,28,990 + 10% sur 1,12,899 = 12,41,889; +4% cess = 12,91,564.56 -> Sec 288B = ₹12,91,560
  const s51 = calculateIndiaIncomeTax({ taxableIncome: 5163300, regime: "new", residentStatus: "resident", applySec288Rounding: true });
  assert.equal(s51.totalTax, 1291560);
  // 4,09,900 Non-Resident New Regime: base 495 + 4% cess 19.80 = 514.80 -> Sec 288B = ₹510 (not double-rounded 515 -> 520)
  const s409 = calculateIndiaIncomeTax({ taxableIncome: 409900, regime: "new", residentStatus: "nonresident", applySec288Rounding: true });
  assert.equal(s409.totalTax, 510);
});
