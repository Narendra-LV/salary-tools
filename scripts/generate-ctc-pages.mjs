#!/usr/bin/env node
/**
 * Deterministically generates high-intent CTC-to-in-hand breakdown pages
 * directly from site/assets/js/math/india-salary.js so every rupee figure is
 * 100% verified and mathematically consistent with the live calculator.
 */
import fs from "node:fs";
import path from "node:path";
import { calculateIndiaInHandSalary, formatINR } from "../site/assets/js/math/india-salary.js";

const PACKAGES = [
  { lpa: 8, slug: "8-lpa-in-hand-salary", label: "8 LPA", ctc: 800000 },
  { lpa: 10, slug: "10-lpa-in-hand-salary", label: "10 LPA", ctc: 1000000 },
  { lpa: 12, slug: "12-lpa-in-hand-salary", label: "12 LPA", ctc: 1200000 },
  { lpa: 15, slug: "15-lpa-in-hand-salary", label: "15 LPA", ctc: 1500000 },
  { lpa: 18, slug: "18-lpa-in-hand-salary", label: "18 LPA", ctc: 1800000 },
  { lpa: 20, slug: "20-lpa-in-hand-salary", label: "20 LPA", ctc: 2000000 },
  { lpa: 25, slug: "25-lpa-in-hand-salary", label: "25 LPA", ctc: 2500000 },
  { lpa: 30, slug: "30-lpa-in-hand-salary", label: "30 LPA", ctc: 3000000 },
];

function findOldRegimeBreakevenExtraDeductions(ctc) {
  const base = calculateIndiaInHandSalary({
    annualCtc: ctc,
    basicPercent: 50,
    epfMode: "cap25k",
    includeGratuityInCtc: true,
    statePt: "karnataka",
  });
  if (base.newRegime.totalTax === 0) return null; // Zero tax in New Regime already!
  for (let extra = 25000; extra <= 1500000; extra += 25000) {
    const test = calculateIndiaInHandSalary({
      annualCtc: ctc,
      basicPercent: 50,
      epfMode: "cap25k",
      includeGratuityInCtc: true,
      statePt: "karnataka",
      hraExemptionAnnual: extra,
    });
    if (test.oldRegime.totalTax <= test.newRegime.totalTax) {
      return extra;
    }
  }
  return null;
}

const SITE_DIR = path.resolve("site");

for (let i = 0; i < PACKAGES.length; i += 1) {
  const pkg = PACKAGES[i];
  const prev = PACKAGES[i - 1];
  const next = PACKAGES[i + 1];

  const cap25 = calculateIndiaInHandSalary({
    annualCtc: pkg.ctc,
    basicPercent: 50,
    epfMode: "cap25k",
    includeGratuityInCtc: true,
    statePt: "karnataka",
  });
  const uncapped = calculateIndiaInHandSalary({
    annualCtc: pkg.ctc,
    basicPercent: 50,
    epfMode: "uncapped12",
    includeGratuityInCtc: true,
    statePt: "karnataka",
  });
  const cap15 = calculateIndiaInHandSalary({
    annualCtc: pkg.ctc,
    basicPercent: 50,
    epfMode: "cap15k",
    includeGratuityInCtc: true,
    statePt: "karnataka",
  });

  const states = [
    ["Karnataka (Bengaluru)", "karnataka"],
    ["Maharashtra (Mumbai / Pune)", "maharashtra"],
    ["Telangana (Hyderabad)", "telangana"],
    ["Tamil Nadu (Chennai)", "tamilnadu"],
    ["Delhi NCR / UP (No PT)", "none"],
  ].map(([name, key]) => {
    const r = calculateIndiaInHandSalary({
      annualCtc: pkg.ctc,
      basicPercent: 50,
      epfMode: "cap25k",
      includeGratuityInCtc: true,
      statePt: key,
    });
    return { name, pt: r.professionalTaxAnnual, newMo: r.newRegime.monthlyInHand, oldMo: r.oldRegime.monthlyInHand };
  });

  const breakeven = findOldRegimeBreakevenExtraDeductions(pkg.ctc);
  const breakevenText = breakeven === null
    ? `At ${pkg.label} CTC, income tax under the FY 2026–27 New Tax Regime is already ₹0 thanks to the ₹75,000 standard deduction and full Section 87A rebate up to ₹12,00,000 taxable income. The Old Regime cannot beat ₹0 tax.`
    : `At ${pkg.label} CTC (with standard ₹3,000/mo EPF cap), you would need roughly ${formatINR(breakeven)} or more in additional Old Regime deductions (HRA + 80C beyond EPF + 80D + Section 24 home loan interest) for the Old Tax Regime to match or beat the New Tax Regime.`;

  const canonical = `https://salary.kencha.pro/ctc/${pkg.slug}/`;
  const title = `${pkg.label} In-Hand Salary in India (FY 2026-27) - Monthly Take-Home Breakdown`;
  const desc = `Exact ${pkg.label} (${formatINR(pkg.ctc)}) CTC to monthly in-hand salary in India for FY 2026–27: ${formatINR(cap25.newRegime.monthlyInHand)}/mo under New Regime (${formatINR(cap25.newRegime.totalTax)} tax), EPF caps, gratuity, and state PT.`;

  const neighborLinks = [
    prev ? `<a class="btn secondary" href="/ctc/${prev.slug}/">← ${prev.label} In-Hand</a>` : "",
    next ? `<a class="btn secondary" href="/ctc/${next.slug}/">${next.label} In-Hand →</a>` : "",
  ].filter(Boolean).join("\n        ");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com https://analytics.google.com https://stats.g.doubleclick.net; object-src 'none'; base-uri 'self'; form-action 'self';" />
  <title>${title} | India Salary</title>
  <meta name="description" content="${desc.replace(/"/g, "&quot;")}" />
  <link rel="canonical" href="${canonical}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="India Salary | Kencha&#x27;s Lab" />
  <meta property="og:title" content="${title} | India Salary" />
  <meta property="og:description" content="${desc.replace(/"/g, "&quot;")}" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:image" content="https://salary.kencha.pro/og-card.png" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title} | India Salary" />
  <meta name="twitter:description" content="${desc.replace(/"/g, "&quot;")}" />
  <meta name="twitter:image" content="https://salary.kencha.pro/og-card.png" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=2" />
  <script src="/assets/js/theme-init.js"></script>
  <link rel="stylesheet" href="/assets/css/styles.css?v=20261218" />
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "What is the monthly in-hand salary for ${pkg.label} CTC in India in FY 2026-27?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "For a ${pkg.label} (${formatINR(pkg.ctc)}) annual CTC in FY 2026-27 (assuming 50% Basic, statutory ₹3,000/mo EPF cap, 4.81% gratuity in CTC, and Karnataka PT), your monthly in-hand salary is ${formatINR(cap25.newRegime.monthlyInHand)}/month under the New Tax Regime (annual income tax: ${formatINR(cap25.newRegime.totalTax)}). With 12% uncapped EPF, monthly in-hand is ${formatINR(uncapped.newRegime.monthlyInHand)}/month."
        }
      },
      {
        "@type": "Question",
        "name": "How much income tax do I pay on ${pkg.label} salary under New vs Old Regime?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Under the FY 2026-27 New Tax Regime, annual income tax on ${pkg.label} CTC (standard ₹3k PF cap) is ${formatINR(cap25.newRegime.totalTax)} (${cap25.newRegime.effectiveTaxRate}% effective rate on taxable income). Under the Old Regime with zero extra deductions, tax is ${formatINR(cap25.oldRegime.totalTax)}."
        }
      },
      {
        "@type": "Question",
        "name": "Should I choose New or Old Tax Regime for a ${pkg.label} package?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "${breakevenText.replace(/"/g, '\\"')}"
        }
      }
    ]
  }
  </script>
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to main content</a>
  <header class="topbar-sticky">
    <div class="topbar-inner">
      <a class="brand" href="/">
        <span class="brand-mark" aria-hidden="true">₹</span>
        <span>India Salary</span>
      </a>
      <nav class="hdr-nav" aria-label="Primary">
        <a href="/">In-Hand Calculator</a>
        <a href="/hra-calculator/">HRA</a>
        <a href="/gratuity-calculator/">Gratuity</a>
        <a href="/guides/">Guides</a>
        <a href="/methodology/">Methodology</a>
      </nav>
      <div class="topbar-right">
        <span class="chip green privacy-hdr-chip"><span class="chip-dot" aria-hidden="true"></span>100% Local</span>
        <a class="btn secondary hub-link" style="min-height:36px;padding:0 11px;font-size:0.8rem;" href="https://kencha.pro/">Kencha's Lab ↗</a>
        <button class="icon-btn" type="button" data-theme-toggle aria-label="Toggle dark/light theme" aria-pressed="false">◐</button>
        <button class="icon-btn mobile-menu-btn" type="button" data-sidebar-toggle aria-label="Open navigation menu" aria-expanded="false" aria-controls="mobile-drawer">☰</button>
      </div>
    </div>
  </header>
  <div class="drawer-backdrop" id="drawer-backdrop"></div>
  <nav class="mobile-drawer" id="mobile-drawer" aria-label="Mobile navigation" aria-hidden="true" inert>
    <div class="mobile-drawer-head">
      <strong>India Salary</strong>
      <button class="icon-btn" type="button" data-drawer-close aria-label="Close menu">✕</button>
    </div>
    <div class="mobile-drawer-links">
      <a class="mobile-drawer-link" href="/"><span>In-Hand Calculator</span><span>→</span></a>
      <a class="mobile-drawer-link" href="/hra-calculator/"><span>HRA</span><span>→</span></a>
      <a class="mobile-drawer-link" href="/gratuity-calculator/"><span>Gratuity</span><span>→</span></a>
      <a class="mobile-drawer-link" href="/guides/"><span>Guides</span><span>→</span></a>
      <a class="mobile-drawer-link" href="/methodology/"><span>Methodology</span><span>→</span></a>
      <a class="mobile-drawer-link" href="https://kencha.pro/"><span>Kencha's Lab (All Tools)</span><span>↗</span></a>
      <a class="mobile-drawer-link" href="/about/"><span>About</span><span>→</span></a>
    </div>
  </nav>
  <main id="main-content" tabindex="-1">
    <div class="breadcrumb"><a href="/">Salary</a> / ${pkg.label} In-Hand Salary</div>
    <section class="workspace-head">
      <h1>${pkg.label} In-Hand Salary in India (FY 2026-27)</h1>
      <p class="subtitle">For an annual CTC of <strong>${formatINR(pkg.ctc)}</strong> (50% Basic, statutory ₹3,000/mo EPF cap, 4.81% Gratuity inside CTC), your estimated monthly take-home pay under the <strong>New Tax Regime</strong> is <strong>${formatINR(cap25.newRegime.monthlyInHand)}/month</strong> (Annual Tax: <strong>${formatINR(cap25.newRegime.totalTax)}</strong>).</p>
    </section>
    <section class="workspace-stage">
      <div id="india-salary-app" data-tool="india-salary" data-default-ctc="${pkg.ctc}" data-default-epf="cap25k"></div>
    </section>

    <section class="card" style="margin-top:24px;">
      <h2>${pkg.label} Take-Home Summary by EPF Policy &amp; Regime</h2>
      <div class="summary-grid" style="margin-bottom:18px;">
        <div class="stat-box"><div class="stat-label">New Regime Monthly In-Hand</div><div class="stat-value">${formatINR(cap25.newRegime.monthlyInHand)}</div><div class="stat-sub">${formatINR(cap25.newRegime.annualInHand)}/yr (₹3k PF cap)</div></div>
        <div class="stat-box"><div class="stat-label">Annual Income Tax (New)</div><div class="stat-value">${formatINR(cap25.newRegime.totalTax)}</div><div class="stat-sub">${formatINR(cap25.newRegime.totalTax / 12)}/mo · ${cap25.newRegime.effectiveTaxRate}% eff.</div></div>
        <div class="stat-box"><div class="stat-label">Monthly In-Hand (12% Uncapped PF)</div><div class="stat-value">${formatINR(uncapped.newRegime.monthlyInHand)}</div><div class="stat-sub">Saves ${formatINR(uncapped.employeeEpfAnnual * 2)}/yr total EPF</div></div>
        <div class="stat-box"><div class="stat-label">Old Regime (No Extra Ded.)</div><div class="stat-value">${formatINR(cap25.oldRegime.monthlyInHand)}</div><div class="stat-sub">Annual Tax: ${formatINR(cap25.oldRegime.totalTax)}</div></div>
      </div>

      <h2>${pkg.label} Salary Breakdown by EPF Policy (New Tax Regime)</h2>
      <p>Your exact monthly take-home depends heavily on whether your employer caps EPF at the ₹25,000 statutory ceiling (₹3,000/mo), the legacy ₹15,000 ceiling (₹1,800/mo), or deducts 12% of full Basic:</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>EPF Rule</th><th>Annual Gross</th><th>Employee EPF / yr</th><th>New Regime Tax / yr</th><th>Monthly In-Hand</th></tr>
          </thead>
          <tbody>
            <tr><td><strong>Statutory ₹25k Cap (₹3,000/mo)</strong></td><td>${formatINR(cap25.grossSalaryAnnual)}</td><td>${formatINR(cap25.employeeEpfAnnual)}</td><td>${formatINR(cap25.newRegime.totalTax)}</td><td><strong>${formatINR(cap25.newRegime.monthlyInHand)}</strong></td></tr>
            <tr><td><strong>12% of Full Basic (Uncapped)</strong></td><td>${formatINR(uncapped.grossSalaryAnnual)}</td><td>${formatINR(uncapped.employeeEpfAnnual)}</td><td>${formatINR(uncapped.newRegime.totalTax)}</td><td><strong>${formatINR(uncapped.newRegime.monthlyInHand)}</strong></td></tr>
            <tr><td><strong>Legacy ₹15k Cap (₹1,800/mo)</strong></td><td>${formatINR(cap15.grossSalaryAnnual)}</td><td>${formatINR(cap15.employeeEpfAnnual)}</td><td>${formatINR(cap15.newRegime.totalTax)}</td><td><strong>${formatINR(cap15.newRegime.monthlyInHand)}</strong></td></tr>
          </tbody>
        </table>
      </div>

      <h2>New vs. Old Tax Regime Recommendation at ${pkg.label}</h2>
      <p>${breakevenText}</p>
      <p>Have rent receipts or a home loan? Estimate your exact HRA exemption in our <a href="/hra-calculator/">HRA Exemption Calculator</a>.</p>
    </section>

    <section class="card">
      <h2>${pkg.label} Monthly Take-Home by Indian State (Professional Tax)</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>State / Metro</th><th>Annual Professional Tax</th><th>New Regime Monthly In-Hand</th><th>Old Regime Monthly In-Hand (Base)</th></tr>
          </thead>
          <tbody>
            ${states.map((s) => `<tr><td>${s.name}</td><td>${formatINR(s.pt)}</td><td><strong>${formatINR(s.newMo)}</strong></td><td>${formatINR(s.oldMo)}</td></tr>`).join("\n            ")}
          </tbody>
        </table>
      </div>
      <div class="btn-row" style="margin-top:1rem;">
        ${neighborLinks}
        <a class="btn" href="/">Full Salary Calculator →</a>
      </div>
    </section>
  </main>
  <footer><a href="/">In-Hand Calculator</a> · <a href="/hra-calculator/">HRA Calculator</a> · <a href="/gratuity-calculator/">Gratuity</a> · <a href="/guides/">Guides</a> · <a href="/methodology/">Methodology</a> · <a href="/about/">About</a> · <a href="/privacy-policy/">Privacy</a> · <a href="/terms/">Terms</a> · <span>© Kencha's Lab</span><!-- SUITE:START --><div style="margin-top:0.55rem;font-size:0.85em;opacity:0.88;">More from <a href="https://kencha.pro/">Kencha's Lab</a>: <a href="https://salary.kencha.pro/">India Salary &amp; Tax</a> · <a href="https://timecard.kencha.pro/">Timecard &amp; Overtime</a> · <a href="https://freight.kencha.pro/">Freight &amp; CBM</a></div><!-- SUITE:END --></footer>
  <script type="module" src="/assets/js/ui/india-salary-ui.js?v=20261217"></script>
  <script type="module" src="/assets/js/ui/shell.js"></script>
</body>
</html>
`;

  const outDir = path.join(SITE_DIR, "ctc", pkg.slug);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "index.html"), html, "utf8");
  console.log(`Generated /ctc/${pkg.slug}/ (New Regime: ${formatINR(cap25.newRegime.monthlyInHand)}/mo, Tax: ${formatINR(cap25.newRegime.totalTax)})`);
}
