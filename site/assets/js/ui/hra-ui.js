import { calculateHraExemption, formatINR } from "../math/india-salary.js";
import { renderStatBoxes, copyWithFeedback, encodeStateHash, decodeStateHash, trackEvent } from "./common.js";

const HRA_SCHEMA = {
  basic: { type: "number", min: 0, max: 1e9 },
  da: { type: "number", min: 0, max: 1e9 },
  hra: { type: "number", min: 0, max: 1e9 },
  rent: { type: "number", min: 0, max: 1e8 },
  city: { type: "enum", values: ["metro", "nonmetro"] },
};

export function mountHraCalculator(root) {
  if (!root) return;
  const saved = decodeStateHash(undefined, HRA_SCHEMA) || {};

  root.innerHTML = `
    <div class="form-grid">
      <div class="field">
        <label for="hra-basic">Annual Basic Salary (₹ / year)</label>
        <input id="hra-basic" type="number" min="0" step="10000" value="750000" />
      </div>
      <div class="field">
        <label for="hra-da">Annual Dearness Allowance (₹ / year)</label>
        <input id="hra-da" type="number" min="0" step="5000" value="0" />
      </div>
      <div class="field">
        <label for="hra-received">Annual HRA Received in Payslip (₹ / year)</label>
        <input id="hra-received" type="number" min="0" step="10000" value="300000" />
      </div>
      <div class="field">
        <label for="hra-rent">Monthly House Rent Paid (₹ / month)</label>
        <input id="hra-rent" type="number" min="0" step="1000" value="28000" />
      </div>
      <div class="field">
        <label for="hra-city">City Tier (Income Tax Rule 2A)</label>
        <select id="hra-city">
          <option value="metro">Metro (Delhi, Mumbai, Kolkata, Chennai: 50%)</option>
          <option value="nonmetro" selected>Non-Metro (Bengaluru, Hyderabad, Pune, etc.: 40%)</option>
        </select>
      </div>
    </div>

    <div id="hra-banner" class="alert-banner" style="margin-top:0.85rem;"></div>
    <div class="summary-grid" id="hra-summary" aria-live="polite"></div>
    <div class="table-wrap" id="hra-table-wrap"></div>

    <div class="btn-bar no-print">
      <div class="btn-group">
        <button type="button" id="hra-copy" class="secondary">Copy HRA Summary</button>
        <button type="button" id="hra-share" class="secondary">Copy Shareable Link</button>
        <a class="btn" id="hra-to-salary" href="/">Use in Full Salary Calculator →</a>
      </div>
    </div>
  `;

  const elBasic = root.querySelector("#hra-basic");
  const elDa = root.querySelector("#hra-da");
  const elHra = root.querySelector("#hra-received");
  const elRent = root.querySelector("#hra-rent");
  const elCity = root.querySelector("#hra-city");
  const elBanner = root.querySelector("#hra-banner");
  const elSummary = root.querySelector("#hra-summary");
  const elTableWrap = root.querySelector("#hra-table-wrap");
  const elToSalary = root.querySelector("#hra-to-salary");

  if (saved.basic !== undefined) elBasic.value = saved.basic;
  if (saved.da !== undefined) elDa.value = saved.da;
  if (saved.hra !== undefined) elHra.value = saved.hra;
  if (saved.rent !== undefined) elRent.value = saved.rent;
  if (saved.city !== undefined) elCity.value = saved.city;

  let latestText = "";

  function update() {
    const annualRent = (Number(elRent.value) || 0) * 12;
    const isMetro = elCity.value === "metro";
    const res = calculateHraExemption({
      basicAnnual: Number(elBasic.value) || 0,
      daAnnual: Number(elDa.value) || 0,
      hraReceivedAnnual: Number(elHra.value) || 0,
      annualRentPaid: annualRent,
      isMetro,
    });

    if (elToSalary) {
      elToSalary.href = `/${encodeStateHash({ hra: String(res.exemptAnnual), regime: "old" })}`;
    }

    elBanner.innerHTML = `<strong>Limiting Rule:</strong> ${res.limitingRule} caps your tax-free HRA at <strong>${formatINR(res.exemptAnnual)}/year</strong> (${formatINR(res.exemptMonthly)}/mo) under the Old Tax Regime. <em>Note: HRA exemption is not available under the New Tax Regime.</em>`;

    renderStatBoxes(elSummary, [
      { label: "Tax-Exempt HRA (Annual)", value: formatINR(res.exemptAnnual), sub: `${formatINR(res.exemptMonthly)}/month tax-free` },
      { label: "Taxable HRA (Annual)", value: formatINR(res.taxableHraAnnual), sub: `${formatINR(res.taxableHraMonthly)}/month added to taxable pay` },
      { label: "Annual Rent Paid", value: formatINR(annualRent), sub: annualRent > 100000 ? "Landlord PAN required (> ₹1L/yr)" : "No landlord PAN needed" },
    ]);

    elTableWrap.innerHTML = `
      <table>
        <thead>
          <tr><th>Section 10(13A) Rule 2A Component</th><th>Annual Amount</th><th>Monthly Equivalent</th></tr>
        </thead>
        <tbody>
          <tr><td>1. Actual HRA Received</td><td>${formatINR(res.actualHra)}</td><td>${formatINR(res.actualHra / 12)}</td></tr>
          <tr><td>2. ${isMetro ? "50%" : "40%"} of Basic + DA (${formatINR(res.salaryForHra)})</td><td>${formatINR(res.pctLimit)}</td><td>${formatINR(res.pctLimit / 12)}</td></tr>
          <tr><td>3. Rent Paid (${formatINR(annualRent)}) minus 10% of Basic + DA</td><td>${formatINR(res.rentMinus10Pct)}</td><td>${formatINR(res.rentMinus10Pct / 12)}</td></tr>
          <tr style="font-weight:700;"><td>Exempt HRA (Lowest of 1, 2, and 3)</td><td>${formatINR(res.exemptAnnual)}</td><td>${formatINR(res.exemptMonthly)}</td></tr>
          <tr><td>Taxable Portion of HRA</td><td>${formatINR(res.taxableHraAnnual)}</td><td>${formatINR(res.taxableHraMonthly)}</td></tr>
        </tbody>
      </table>
    `;

    latestText = `India HRA Exemption (Sec 10(13A)): Exempt ${formatINR(res.exemptAnnual)}/yr (${formatINR(res.exemptMonthly)}/mo) | Taxable HRA ${formatINR(res.taxableHraAnnual)}/yr | Limiting rule: ${res.limitingRule}`;
  }

  [elBasic, elDa, elHra, elRent, elCity].forEach((el) => {
    el.addEventListener("input", update);
    el.addEventListener("change", update);
  });

  root.querySelector("#hra-copy").addEventListener("click", (e) => {
    trackEvent("copy_summary", { tool: "hra_calculator" });
    copyWithFeedback(e.target, latestText);
  });

  root.querySelector("#hra-share").addEventListener("click", (e) => {
    const hash = encodeStateHash({
      basic: elBasic.value,
      da: elDa.value,
      hra: elHra.value,
      rent: elRent.value,
      city: elCity.value,
    });
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, "", hash);
    trackEvent("share_link", { tool: "hra_calculator" });
    copyWithFeedback(e.target, url, "Link Copied!");
  });

  update();
}

mountHraCalculator(document.querySelector('[data-tool="india-hra"]'));
