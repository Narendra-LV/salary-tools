import { calculateGratuity, formatINR } from "../math/india-salary.js";
import { renderStatBoxes, copyWithFeedback, encodeStateHash, decodeStateHash, trackEvent } from "./common.js";

export function mountGratuityCalculator(root) {
  if (!root) return;
  const saved = decodeStateHash() || {};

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
          <option value="yes" selected>Covered under Payment of Gratuity Act (10+ staff: 15/26)</option>
          <option value="no">Not Covered under Act (&lt;10 staff: 15/30)</option>
        </select>
      </div>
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
  const elBanner = root.querySelector("#grat-banner");
  const elSummary = root.querySelector("#grat-summary");

  if (saved.basic !== undefined) elBasic.value = saved.basic;
  if (saved.years !== undefined) elYears.value = saved.years;
  if (saved.months !== undefined) elMonths.value = saved.months;
  if (saved.covered !== undefined) elCovered.value = saved.covered;

  let latestText = "";

  function update() {
    const res = calculateGratuity({
      monthlyBasicPlusDa: Number(elBasic.value) || 0,
      yearsOfService: Number(elYears.value) || 0,
      monthsExtra: Number(elMonths.value) || 0,
      coveredByAct: elCovered.value === "yes",
    });

    if (res.eligible) {
      elBanner.innerHTML = `<strong>Eligible for Statutory Gratuity:</strong> Computed for <strong>${res.effectiveYears} effective year(s)</strong> using the <code>${res.coveredByAct ? "15 ÷ 26" : "15 ÷ 30"}</code> formula. Private-sector gratuity up to <strong>₹20,00,000</strong> is tax-exempt under Section 10(10).`;
    } else {
      elBanner.innerHTML = `<strong>Below 5-Year Eligibility Threshold:</strong> Statutory gratuity generally requires 5 years of continuous service (or 4 years &amp; 240 days under judicial interpretation of Sec 2A). The figure below shows the accrued formula value for <strong>${res.effectiveYears} year(s)</strong>.`;
    }

    renderStatBoxes(elSummary, [
      {
        label: res.eligible ? "Total Gratuity Payable" : "Accrued Formula Value (Unvested <5 yrs)",
        value: formatINR(res.gratuityAmount),
        sub: res.eligible ? `${res.effectiveYears} effective year(s)` : `${res.effectiveYears} effective year(s) - vests after 5 yrs`,
      },
      { label: "Tax-Exempt Gratuity (Sec 10(10))", value: formatINR(res.taxExemptAmount), sub: "Capped at ₹20,00,000 lifetime (private)" },
      { label: "Taxable Gratuity", value: formatINR(res.taxableGratuity), sub: res.taxableGratuity > 0 ? "Taxed at slab rate" : "100% tax-free" },
    ]);

    latestText = `India Gratuity Estimate: ${formatINR(res.gratuityAmount)} (${res.effectiveYears} yrs @ ${formatINR(Number(elBasic.value) || 0)}/mo Basic+DA) | Tax-Exempt: ${formatINR(res.taxExemptAmount)} | Taxable: ${formatINR(res.taxableGratuity)}`;
  }

  [elBasic, elYears, elMonths, elCovered].forEach((el) => {
    el.addEventListener("input", update);
    el.addEventListener("change", update);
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
    });
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, "", hash);
    trackEvent("share_link", { tool: "gratuity_calculator" });
    copyWithFeedback(e.target, url, "Link Copied!");
  });

  update();
}

mountGratuityCalculator(document.querySelector('[data-tool="india-gratuity"]'));
