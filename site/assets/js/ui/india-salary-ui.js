import { calculateIndiaInHandSalary, formatINR } from "../math/india-salary.js?v=20261217";
import { renderStatBoxes, copyWithFeedback, encodeStateHash, decodeStateHash, trackEvent } from "./common.js";

const CTC_PRESETS = [
  { label: "₹8 LPA", value: 800000 },
  { label: "₹12 LPA", value: 1200000 },
  { label: "₹12.75 LPA", value: 1275000 },
  { label: "₹15 LPA", value: 1500000 },
  { label: "₹24 LPA", value: 2400000 },
  { label: "₹36 LPA", value: 3600000 },
];

const INDIA_SALARY_SCHEMA = {
  ctc: { type: "number", min: 0, max: 1e9 },
  bonus: { type: "number", min: 0, max: 1e9 },
  basic: { type: "number", min: 0, max: 100 },
  resident: { type: "enum", values: ["resident", "nonresident"] },
  epf: { type: "enum", values: ["uncapped12", "cap25k", "cap15k", "none"] },
  pt: { type: "enum", values: ["karnataka", "maharashtra", "telangana", "tamilnadu", "none"] },
  gender: { type: "enum", values: ["male", "female"] },
  regime: { type: "enum", values: ["new", "old"] },
  empNps: { type: "number", min: 0, max: 1e8 },
  vpf: { type: "number", min: 0, max: 1e7 },
  other: { type: "number", min: 0, max: 1e7 },
  gratuity: { type: "boolean" },
  age: { type: "enum", values: ["below60", "senior", "superSenior"] },
  hra: { type: "number", min: 0, max: 1e8 },
  s80c: { type: "number", min: 0, max: 150000 },
  s80d: { type: "number", min: 0, max: 100000 },
  nps1b: { type: "number", min: 0, max: 50000 },
  sec24: { type: "number", min: 0, max: 200000 },
};

export function mountIndiaSalary(root) {
  if (!root) return;
  const saved = decodeStateHash(undefined, INDIA_SALARY_SCHEMA) || {};
  const defaultCtc = Number(root.dataset.defaultCtc) || 1500000;
  const defaultEpf = root.dataset.defaultEpf || "uncapped12";

  root.innerHTML = `
    <div class="split">
      <div class="panel">
        <h2 style="margin-top:0;">Annual Compensation</h2>
        <div class="inline-controls no-print" style="margin-bottom:0.75rem;">
          <span style="font-size:0.84rem;font-weight:650;color:var(--muted);">Quick CTC:</span>
          <div class="btn-group" id="in-presets">
            ${CTC_PRESETS.map((p) => `<button type="button" class="secondary" style="min-height:34px;padding:4px 10px;font-size:0.8rem;" data-ctc="${p.value}">${p.label}</button>`).join("")}
          </div>
        </div>
        <div class="form-grid" style="grid-template-columns:1fr;">
          <div class="field">
            <label for="in-ctc">Annual CTC (₹ / year)</label>
            <input id="in-ctc" type="number" min="0" step="25000" value="${defaultCtc}" />
          </div>
          <div class="field">
            <label for="in-bonus">Annual Bonus in CTC (₹)</label>
            <input id="in-bonus" type="number" min="0" step="10000" value="0" />
          </div>
          <div class="field">
            <label for="in-basic">Basic Pay (% of Fixed CTC)</label>
            <input id="in-basic" type="number" min="0" max="100" step="1" value="50" />
          </div>
          <div class="field">
            <label for="in-epf">EPF Contribution Rule</label>
            <select id="in-epf">
              <option value="uncapped12">12% of Basic (Uncapped)</option>
              <option value="cap25k">Statutory ₹3,000/mo (₹25k Ceiling — S.O. 5109(E) eff. 17 Sep 2026)</option>
              <option value="cap15k">Legacy ₹1,800/mo (Pre-Sep 2026 ₹15k Ceiling)</option>
              <option value="none">No EPF (₹0)</option>
            </select>
          </div>
          <div class="field">
            <label for="in-pt">State / Municipal Professional Tax</label>
            <select id="in-pt">
              <option value="karnataka">Karnataka (₹2,500/yr; ₹300 Feb)</option>
              <option value="maharashtra">Maharashtra (₹2,500/yr; Female &lt;=₹25k ₹0)</option>
              <option value="telangana">Telangana (₹2,400/yr)</option>
              <option value="tamilnadu">Tamil Nadu / GCC Chennai (Half-Yearly up to ₹2,500/yr)</option>
              <option value="none">No PT (Delhi / UP / etc.)</option>
            </select>
          </div>
          <div class="field">
            <label for="in-resident">Tax Residency Scope (IT Act 2025)</label>
            <select id="in-resident">
              <option value="resident" selected>Resident Ordinary Salary (Eligible for 87A)</option>
              <option value="nonresident">Non-Resident / NRI (No Sec 87A Rebate)</option>
            </select>
          </div>
          <div class="field" id="in-gender-wrap" style="display:none;">
            <label for="in-gender">Employee Gender (MH PT Exemption)</label>
            <select id="in-gender">
              <option value="male">Male / Standard</option>
              <option value="female">Female (MH &lt;=₹25k/mo Exempt)</option>
            </select>
          </div>
          <div class="field">
            <label for="in-regime">Primary View Regime</label>
            <select id="in-regime">
              <option value="new">New Regime (FY 2026–27)</option>
              <option value="old">Old Tax Regime</option>
            </select>
          </div>
          <div class="field">
            <label for="in-emp-nps">Employer NPS Sec 80CCD(2) (₹/yr)</label>
            <input id="in-emp-nps" type="number" min="0" step="5000" value="0" />
          </div>
          <div class="field">
            <label for="in-vpf">Monthly VPF / Extra PF (₹/mo)</label>
            <input id="in-vpf" type="number" min="0" step="500" value="0" />
          </div>
          <div class="field">
            <label for="in-other">Other Monthly Deductions (₹/mo)</label>
            <input id="in-other" type="number" min="0" step="500" value="0" />
          </div>
        </div>

        <div class="inline-controls">
          <label class="checkbox-row" style="margin:0;">
            <input id="in-gratuity" type="checkbox" checked />
            <span>Employer deducts Gratuity (4.81% of Basic) inside CTC</span>
          </label>
        </div>

        <details style="margin:0.5rem 0 0;border:1px solid var(--line);border-radius:10px;padding:0.65rem 0.85rem;background:var(--paper);">
          <summary style="cursor:pointer;font-weight:650;font-size:0.88rem;">Old Regime Deductions (HRA, 80C, 80D, NPS, Home Loan)</summary>
          <div class="form-grid" style="margin-top:0.75rem;grid-template-columns:1fr;">
            <div class="field">
              <label for="in-age">Taxpayer Age Group (Old Regime)</label>
              <select id="in-age">
                <option value="below60">Below 60 Years</option>
                <option value="senior">Senior Citizen (60–79)</option>
                <option value="superSenior">Super Senior (80+)</option>
              </select>
            </div>
            <div class="field">
              <label for="in-hra">HRA Exemption Claimed (₹/yr)</label>
              <input id="in-hra" type="number" min="0" step="10000" value="0" />
            </div>
            <div class="field">
              <label for="in-80c">Extra 80C Investments (₹/yr, ex-EPF)</label>
              <input id="in-80c" type="number" min="0" max="150000" step="10000" value="0" />
            </div>
            <div class="field">
              <label for="in-80d">Sec 80D Health Insurance (₹/yr, max ₹1L)</label>
              <input id="in-80d" type="number" min="0" max="100000" step="5000" value="0" />
            </div>
            <div class="field">
              <label for="in-80ccd1b">Sec 80CCD(1B) Self NPS (₹/yr, max ₹50k)</label>
              <input id="in-80ccd1b" type="number" min="0" max="50000" step="5000" value="0" />
            </div>
            <div class="field">
              <label for="in-sec24">Sec 24 Home Loan Interest (₹/yr, max ₹2L)</label>
              <input id="in-sec24" type="number" min="0" max="200000" step="10000" value="0" />
            </div>
          </div>
        </details>
      </div>

      <div class="panel">
        <div id="in-hero-kpi" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;"></div>
        <div id="in-banner" class="alert-banner" style="display:none;"></div>
        <div class="mix-bar-wrap" id="in-mix"></div>
        <div class="summary-grid" id="in-summary" aria-live="polite"></div>
        <div class="table-wrap" id="in-table-wrap"></div>
        <div class="btn-bar no-print">
          <div class="btn-group">
            <button type="button" id="in-copy" class="secondary">Copy Salary Summary</button>
            <button type="button" id="in-share" class="secondary">Copy Shareable Link</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const ids = [
    "#in-ctc", "#in-bonus", "#in-basic", "#in-epf", "#in-pt", "#in-resident", "#in-gender", "#in-regime",
    "#in-emp-nps", "#in-vpf", "#in-other", "#in-gratuity",
    "#in-age", "#in-hra", "#in-80c", "#in-80d", "#in-80ccd1b", "#in-sec24",
  ];
  const els = Object.fromEntries(ids.map((id) => [id, root.querySelector(id)]));
  const elGenderWrap = root.querySelector("#in-gender-wrap");
  const elHeroKpi = root.querySelector("#in-hero-kpi");
  const elBanner = root.querySelector("#in-banner");
  const elSummary = root.querySelector("#in-summary");
  const elMix = root.querySelector("#in-mix");
  const elTableWrap = root.querySelector("#in-table-wrap");

  const mapSaved = {
    ctc: "#in-ctc", bonus: "#in-bonus", basic: "#in-basic", epf: "#in-epf",
    pt: "#in-pt", resident: "#in-resident", gender: "#in-gender", regime: "#in-regime", empNps: "#in-emp-nps", vpf: "#in-vpf",
    other: "#in-other", age: "#in-age", hra: "#in-hra", s80c: "#in-80c",
    s80d: "#in-80d", nps1b: "#in-80ccd1b", sec24: "#in-sec24",
  };
  els["#in-epf"].value = defaultEpf;
  Object.entries(mapSaved).forEach(([k, sel]) => {
    if (saved[k] !== undefined) els[sel].value = saved[k];
  });
  if (saved.gratuity !== undefined) els["#in-gratuity"].checked = Boolean(saved.gratuity);

  let latestText = "";

  function update() {
    elGenderWrap.style.display = els["#in-pt"].value === "maharashtra" ? "" : "none";
    const selectedRegime = els["#in-regime"].value;
    const res = calculateIndiaInHandSalary({
      annualCtc: Number(els["#in-ctc"].value) || 0,
      bonusAnnual: Number(els["#in-bonus"].value) || 0,
      basicPercent: Number(els["#in-basic"].value) || 0,
      epfMode: els["#in-epf"].value,
      includeGratuityInCtc: els["#in-gratuity"].checked,
      statePt: els["#in-pt"].value,
      residentStatus: els["#in-resident"].value,
      gender: els["#in-gender"].value,
      employerNpsAnnual: Number(els["#in-emp-nps"].value) || 0,
      vpfMonthly: Number(els["#in-vpf"].value) || 0,
      otherDeductionsMonthly: Number(els["#in-other"].value) || 0,
      ageGroup: els["#in-age"].value,
      hraExemptionAnnual: Number(els["#in-hra"].value) || 0,
      sec80CAnnual: Number(els["#in-80c"].value) || 0,
      sec80DAnnual: Number(els["#in-80d"].value) || 0,
      sec80CCD1BAnnual: Number(els["#in-80ccd1b"].value) || 0,
      sec24HomeLoanAnnual: Number(els["#in-sec24"].value) || 0,
    });

    const active = selectedRegime === "old" ? res.oldRegime : res.newRegime;
    const activeLabel = selectedRegime === "old" ? "Old Regime" : "New Regime";
    const recLabel = res.recommendedRegime === "new" ? "New Tax Regime (FY 2026–27)" : "Old Tax Regime";

    if (!res.valid && res.validationErrors.length) {
      elBanner.style.display = "block";
      elBanner.className = "callout warn";
      elBanner.style.background = "";
      elBanner.style.borderColor = "";
      elBanner.style.color = "";
      elBanner.textContent = res.validationErrors.join(" ");
    } else if (res.annualCtc > 0) {
      elBanner.className = "callout";
      elBanner.style.background = "";
      elBanner.style.borderColor = "";
      elBanner.style.color = "";
      elBanner.style.display = "block";
      if (res.taxSavingsAnnual === 0) {
        elBanner.innerHTML = `<strong>Zero Income Tax (Tax Year 2026–27):</strong> Both regimes result in <code>₹0</code> tax (${active.rebate87A > 0 ? "Resident Section 87A rebate applies" : "below taxable limit"}). Ordinary salary scope.`;
      } else if (active.totalTax === 0) {
        const otherLabel = selectedRegime === "old" ? "New Regime" : "Old Regime";
        elBanner.innerHTML = `<strong>Zero Income Tax under ${activeLabel}:</strong> <code>₹0</code> tax, saving <strong>${formatINR(res.taxSavingsAnnual)}/year</strong> (${formatINR(res.taxSavingsAnnual / 12)}/mo more in-hand) compared to ${otherLabel}.`;
      } else {
        elBanner.innerHTML = `<strong>${recLabel} saves ${formatINR(res.taxSavingsAnnual)}/year</strong> (${formatINR(res.taxSavingsAnnual / 12)}/mo more in-hand) compared to ${res.recommendedRegime === "new" ? "Old Regime" : "New Regime"}.`;
      }
    } else {
      elBanner.style.display = "none";
    }

    const monthlySub = res.bonusAnnual > 0
      ? `${formatINR(active.monthlyFixedInHand)}/mo fixed (excl. annual bonus)`
      : `${formatINR(active.annualInHand)}/year net`;

    if (elHeroKpi) {
      elHeroKpi.innerHTML = `
        <div>
          <div class="stat-label">Monthly take-home estimate</div>
          <div class="big">${formatINR(active.monthlyInHand)}</div>
          <div class="stat-sub">FY 2026–27 · ${monthlySub}</div>
        </div>
        <span class="chip green">${activeLabel}</span>`;
    }
    const employerCosts = res.employerEpfAnnual + res.gratuityAnnual + res.employerNpsAnnual;
    const empDeductions = res.employeeEpfAnnual + res.vpfAnnual + res.professionalTaxAnnual + res.otherDeductionsAnnual;
    elSummary.innerHTML = `
      <div style="grid-column:1/-1;border-top:1px solid var(--line);margin-top:6px;">
        <div class="line"><span>Monthly Take-Home (${activeLabel})</span><strong>${formatINR(active.monthlyInHand)}</strong></div>
        <div class="line"><span>Annual Gross Salary</span><strong>${formatINR(res.grossSalaryAnnual)}</strong></div>
        <div class="line"><span>Annual Income Tax + Cess (${active.effectiveTaxRate}% eff.)</span><strong>${formatINR(active.totalTax)}</strong></div>
        <div class="line"><span>Employee Deductions (EPF + VPF + PT)</span><strong>${formatINR(empDeductions)}</strong></div>
        <div class="line"><span>Employer CTC Contributions (EPF + Gratuity)</span><strong>${formatINR(employerCosts)}</strong></div>
      </div>`;

    const ctc = res.annualCtc || 1;
    const netPct = Math.round((active.annualInHand / ctc) * 100);
    const taxPct = Math.round((active.totalTax / ctc) * 100);
    const retPct = Math.max(0, 100 - netPct - taxPct);
    const circ = 2 * Math.PI * 42;
    const netLen = (netPct / 100) * circ;
    const retLen = (retPct / 100) * circ;
    const taxLen = (taxPct / 100) * circ;
    elMix.innerHTML = res.annualCtc > 0
      ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:1.35rem;margin:0.85rem 0 0.75rem;padding:12px 0;border-top:1px solid var(--line);">
           <svg viewBox="0 0 110 110" width="142" height="142" aria-hidden="true">
             <circle cx="55" cy="55" r="42" fill="none" stroke="var(--line)" stroke-width="14"/>
             <circle cx="55" cy="55" r="42" fill="none" stroke="var(--accent)" stroke-width="14" stroke-dasharray="${netLen.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="0" transform="rotate(-90 55 55)"/>
             <circle cx="55" cy="55" r="42" fill="none" stroke="var(--green)" stroke-width="14" stroke-dasharray="${retLen.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-netLen).toFixed(1)}" transform="rotate(-90 55 55)"/>
             <circle cx="55" cy="55" r="42" fill="none" stroke="#f59e0b" stroke-width="14" stroke-dasharray="${taxLen.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-(netLen + retLen)).toFixed(1)}" transform="rotate(-90 55 55)"/>
             <text x="55" y="49" text-anchor="middle" font-size="8" fill="var(--muted)">Monthly CTC</text>
             <text x="55" y="64" text-anchor="middle" font-size="11.5" font-weight="750" fill="var(--ink)">${formatINR(ctc / 12)}</text>
           </svg>
           <div style="flex:1;min-width:210px;">
             <div class="line"><span><span class="mix-dot" style="background:var(--accent)"></span>Take-home (${netPct}%)</span><strong>${formatINR(active.monthlyInHand)}/mo</strong></div>
             <div class="line"><span><span class="mix-dot" style="background:var(--green)"></span>EPF / Gratuity / PT (${retPct}%)</span><strong>${formatINR((retPct / 100) * (ctc / 12))}/mo</strong></div>
             <div class="line"><span><span class="mix-dot" style="background:#f59e0b"></span>Income Tax + Cess (${taxPct}%)</span><strong>${formatINR(active.totalTax / 12)}/mo</strong></div>
           </div>
         </div>`
      : "";

    const rows = [
      ["Annual CTC", formatINR(res.annualCtc), formatINR(res.annualCtc)],
      ["Less: Employer EPF + Gratuity + NPS", `-${formatINR(res.employerEpfAnnual + res.gratuityAnnual + res.employerNpsAnnual)}`, `-${formatINR(res.employerEpfAnnual + res.gratuityAnnual + res.employerNpsAnnual)}`],
      ["Annual Gross Salary", formatINR(res.grossSalaryAnnual), formatINR(res.grossSalaryAnnual)],
      ["Tax Deductions (Std Ded / HRA / 80C / etc.)", formatINR(res.newDeductionsSummary.standardDeduction + res.newDeductionsSummary.employerNpsExempt), formatINR(res.oldDeductionsSummary.totalDeductions)],
      ["Taxable Income", formatINR(res.newRegime.taxableIncome), formatINR(res.oldRegime.taxableIncome)],
      ["Slab Tax (before 87A Rebate / Relief)", formatINR(res.newRegime.basicTax), formatINR(res.oldRegime.basicTax)],
      ["Less: Sec 87A Rebate / Marginal Relief", `-${formatINR(res.newRegime.rebate87A + res.newRegime.marginalRelief87A)}`, `-${formatINR(res.oldRegime.rebate87A)}`],
      ["Surcharge + 4% Health & Edu Cess", formatINR(res.newRegime.surcharge + res.newRegime.cess), formatINR(res.oldRegime.surcharge + res.oldRegime.cess)],
      ["Total Annual Income Tax", formatINR(res.newRegime.totalTax), formatINR(res.oldRegime.totalTax)],
      ["Less: Employee EPF + VPF + PT + Other", `-${formatINR(res.employeeEpfAnnual + res.vpfAnnual + res.professionalTaxAnnual + res.otherDeductionsAnnual)}`, `-${formatINR(res.employeeEpfAnnual + res.vpfAnnual + res.professionalTaxAnnual + res.otherDeductionsAnnual)}`],
      ["Net Annual In-Hand Salary", formatINR(res.newRegime.annualInHand), formatINR(res.oldRegime.annualInHand)],
      ["Net Monthly In-Hand Salary", formatINR(res.newRegime.monthlyInHand), formatINR(res.oldRegime.monthlyInHand)],
    ];

    elTableWrap.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>CTC → In-Hand Component (FY 2026–27)</th>
            <th>New Tax Regime</th>
            <th>Old Tax Regime</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(([k, vNew, vOld], idx) => {
            const bold = idx === rows.length - 1 || idx === rows.length - 2 || idx === 2 ? ' style="font-weight:700;"' : "";
            return `<tr${bold}><td>${k}</td><td>${vNew}</td><td>${vOld}</td></tr>`;
          }).join("")}
        </tbody>
      </table>
    `;

    latestText = `CTC: ${formatINR(res.annualCtc)} | Gross: ${formatINR(res.grossSalaryAnnual)} | New Regime Monthly In-Hand: ${formatINR(res.newRegime.monthlyInHand)} (Tax: ${formatINR(res.newRegime.totalTax)}/yr) | Old Regime Monthly In-Hand: ${formatINR(res.oldRegime.monthlyInHand)} (Tax: ${formatINR(res.oldRegime.totalTax)}/yr)`;
  }

  root.querySelectorAll("#in-presets button").forEach((btn) => {
    btn.addEventListener("click", () => {
      els["#in-ctc"].value = btn.dataset.ctc;
      trackEvent("india_salary_preset", { tool: "india_salary" });
      update();
    });
  });

  Object.values(els).forEach((el) => {
    el.addEventListener("input", update);
    el.addEventListener("change", update);
  });

  root.querySelector("#in-copy").addEventListener("click", (e) => {
    trackEvent("copy_summary", { tool: "india_salary" });
    copyWithFeedback(e.target, latestText);
  });

  root.querySelector("#in-share").addEventListener("click", (e) => {
    const hash = encodeStateHash({
      ctc: els["#in-ctc"].value,
      bonus: els["#in-bonus"].value,
      basic: els["#in-basic"].value,
      epf: els["#in-epf"].value,
      pt: els["#in-pt"].value,
      gender: els["#in-gender"].value,
      regime: els["#in-regime"].value,
      resident: els["#in-resident"].value,
      empNps: els["#in-emp-nps"].value,
      vpf: els["#in-vpf"].value,
      other: els["#in-other"].value,
      gratuity: els["#in-gratuity"].checked,
      age: els["#in-age"].value,
      hra: els["#in-hra"].value,
      s80c: els["#in-80c"].value,
      s80d: els["#in-80d"].value,
      nps1b: els["#in-80ccd1b"].value,
      sec24: els["#in-sec24"].value,
    });
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, "", hash);
    trackEvent("share_link", { tool: "india_salary" });
    copyWithFeedback(e.target, url, "Link Copied!");
  });

  update();
}

mountIndiaSalary(document.querySelector('[data-tool="india-salary"]'));
