import { calculateGratuity, formatINR } from "../math/india-salary.js";
import { renderStatBoxes, copyWithFeedback, encodeStateHash, decodeStateHash, trackEvent } from "./common.js";

const GRATUITY_SCHEMA = {
  basic: { type: "number", min: 0, max: 1e8 },
  years: { type: "number", min: 0, max: 60 },
  months: { type: "number", min: 0, max: 11 },
  covered: { type: "enum", values: ["yes", "no"] },
  d240: { type: "boolean" },
};

export function mountGratuityCalculator(root) {
  if (!root) return;
  const saved = decodeStateHash(undefined, GRATUITY_SCHEMA) || {};

  root.innerHTML = `
    <div class="form-grid">
      <div class="field">
        <label for="grat-basic">Last Drawn Monthly Basic + DA (₹ / month)</label>
        <input id="grat-basic" type="number" min="0" step="2500" value="75000" />
      </div>
      <div class="field">
        <label for="grat-years">Completed Years of Service</label>
        <input id="grat-years" type="number" min="0" max="50" step="1" value="5" />
      </div>
      <div class="field">
        <label for="grat-months">Additional Months (0–11)</label>
        <input id="grat-months" type="number" min="0" max="11" step="1" value="0" />
      </div>
      <div class="field">
        <label for="grat-covered">Employer Coverage Status</label>
        <select id="grat-covered">
          <option value="yes" selected>Gratuity Act Covered (15/26)</option>
          <option value="no">Non-Act Covered (&lt;10 staff: 15/30)</option>
        </select>
      </div>
    </div>

    <div class="inline-controls">
      <label class="checkbox-row" style="margin:0;">
        <input id="grat-240d" type="checkbox" />
        <span>Completed 240+ working days in Year 5 (Sec 2A continuous service, if 4 yrs 8–11 mos)</span>
      </label>
    </div>

    <div id="grat-banner" class="alert-banner" style="margin-top:0.85rem;"></div>
    <div class="summary-grid" id="grat-summary" aria-live="polite"></div>

    <div class="btn-bar no-print">
      <div class="btn-group">
        <button type="button" id="grat-copy" class="secondary">Copy Gratuity Summary</button>
        <button type="button" id="grat-share" class="secondary">Copy Shareable Link</button>
        <a class="btn" href="/">Open Full CTC to In-Hand Calculator →</a>
      </div>
    </div>
  `;

  const elBasic = root.querySelector("#grat-basic");
  const elYears = root.querySelector("#grat-years");
  const elMonths = root.querySelector("#grat-months");
  const elCovered = root.querySelector("#grat-covered");
  const el240d = root.querySelector("#grat-240d");
  const elBanner = root.querySelector("#grat-banner");
  const elSummary = root.querySelector("#grat-summary");

  if (saved.basic !== undefined) elBasic.value = saved.basic;
  if (saved.years !== undefined) elYears.value = saved.years;
  if (saved.months !== undefined) elMonths.value = saved.months;
  if (saved.covered !== undefined) elCovered.value = saved.covered;
  if (saved.d240 !== undefined && el240d) el240d.checked = Boolean(saved.d240);

  let latestText = "";

  function update() {
    const res = calculateGratuity({
      monthlyBasicPlusDa: Number(elBasic.value) || 0,
      yearsOfService: Number(elYears.value) || 0,
      monthsExtra: Number(elMonths.value) || 0,
      coveredByAct: elCovered.value === "yes",
      completed240DaysFifthYear: Boolean(el240d?.checked),
    });

    if (res.eligible) {
      elBanner.innerHTML = `<strong>Eligible for Statutory Gratuity:</strong> Computed for <strong>${res.effectiveYears} effective year(s)</strong> using the <code>${res.coveredByAct ? "15 ÷ 26" : "15 ÷ 30"}</code> formula. Private-sector gratuity up to <strong>₹20,00,000</strong> is tax-exempt under Section 10(10).`;
    } else if (res.eligibilityStatus === "conditional_5th_year") {
      elBanner.innerHTML = `<strong>Conditional 5th-Year Status (4 yrs 8–11 mos):</strong> Not automatically payable unless Sec 2A continuous service (>=240 working days in Year 5) is established. Check the 240-day box if applicable; formula projection below is <strong>${formatINR(res.projectedFormulaAmount)}</strong> (payable ₹0 until vested).`;
    } else {
      elBanner.innerHTML = `<strong>Not Yet Vested (<5 Years):</strong> Statutory gratuity requires 5 years continuous service. Projected formula value is <strong>${formatINR(res.projectedFormulaAmount)}</strong> for <strong>${res.effectiveYears} year(s)</strong> (payable: ₹0).`;
    }

    renderStatBoxes(elSummary, [
      {
        label: res.eligible ? "Total Gratuity Payable" : "Projected Formula Value (Not Payable Yet)",
        value: formatINR(res.eligible ? res.gratuityAmount : res.projectedFormulaAmount),
        sub: res.eligible ? `${res.effectiveYears} effective year(s)` : `Payable: ₹0 until 5-year service / 240-day vesting`,
      },
      { label: "Tax-Exempt Gratuity (Sec 10(10))", value: formatINR(res.taxExemptAmount), sub: "Capped at ₹20,00,000 lifetime (private)" },
      { label: "Taxable Gratuity", value: formatINR(res.taxableGratuity), sub: res.taxableGratuity > 0 ? "Taxed at slab rate" : "100% tax-free" },
    ]);

    latestText = `India Gratuity (${res.eligible ? "Payable" : "Projected Unvested"}): ${formatINR(res.eligible ? res.gratuityAmount : res.projectedFormulaAmount)} (${res.effectiveYears} yrs @ ${formatINR(Number(elBasic.value) || 0)}/mo Basic+DA) | Tax-Exempt: ${formatINR(res.taxExemptAmount)}`;
  }

  [elBasic, elYears, elMonths, elCovered, el240d].forEach((el) => {
    el?.addEventListener("input", update);
    el?.addEventListener("change", update);
  });

  root.querySelector("#grat-copy").addEventListener("click", (e) => {
    trackEvent("copy_summary", { tool: "gratuity_calculator" });
    copyWithFeedback(e.target, latestText);
  });

  root.querySelector("#grat-share").addEventListener("click", (e) => {
    const hash = encodeStateHash({
      basic: elBasic.value,
      years: elYears.value,
      months: elMonths.value,
      covered: elCovered.value,
      d240: Boolean(el240d?.checked),
    });
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, "", hash);
    trackEvent("share_link", { tool: "gratuity_calculator" });
    copyWithFeedback(e.target, url, "Link Copied!");
  });

  update();
}

mountGratuityCalculator(document.querySelector('[data-tool="india-gratuity"]'));
