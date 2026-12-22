#!/usr/bin/env node
/**
 * Weekly/periodic statutory rule monitor for India Salary Tools (salary.kencha.pro).
 * - Verifies code constants in india-salary.js remain synchronized with /methodology/index.html.
 * - Fetches official Indian statutory portals (Income Tax India, PIB Finance, EPFO, State PT),
 *   normalizes visible text, hashes via SHA-256, and flags any material page changes in
 *   site/data/tax-rules-meta.json for review.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const META_PATH = path.join(REPO_ROOT, "site/data/tax-rules-meta.json");
const MATH_PATH = path.join(REPO_ROOT, "site/assets/js/math/india-salary.js");
const METHODOLOGY_PATH = path.join(REPO_ROOT, "site/methodology/index.html");

export function hashVisiblePageText(rawHtml) {
  const cleaned = String(rawHtml || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return {
    sha256: crypto.createHash("sha256").update(cleaned).digest("hex"),
    excerpt: cleaned.slice(0, 220),
    length: cleaned.length,
  };
}

export function diffTaxRuleSnapshots(prevMeta, fetchedSnapshots) {
  const changes = [];
  const initialized = [];
  const nextMeta = JSON.parse(JSON.stringify(prevMeta));
  nextMeta.lastCheckedUtc = new Date().toISOString();

  for (const [key, entry] of Object.entries(nextMeta.sources || {})) {
    const snap = fetchedSnapshots[key];
    if (!snap || !snap.ok) continue;
    if (!entry.sha256) {
      entry.sha256 = snap.sha256;
      entry.lastChangedUtc = nextMeta.lastCheckedUtc;
      initialized.push({ key, label: entry.label, url: entry.url });
      continue;
    }
    if (entry.sha256 !== snap.sha256) {
      changes.push({
        key,
        label: entry.label,
        url: entry.url,
        oldHash: entry.sha256,
        newHash: snap.sha256,
      });
      entry.sha256 = snap.sha256;
      entry.lastChangedUtc = nextMeta.lastCheckedUtc;
    }
  }
  return { changes, initialized, nextMeta };
}

/**
 * Verifies that key FY 2026-27 statutory figures documented in /methodology/index.html
 * stay aligned with india-salary.js so formula updates never silently diverge from docs.
 */
export function verifySalaryMethodologySync({
  mathSource = fs.readFileSync(MATH_PATH, "utf8"),
  methodologyHtml = fs.readFileSync(METHODOLOGY_PATH, "utf8"),
} = {}) {
  const checks = [
    {
      id: "new-regime-75k-sd",
      codeOk: /75000/.test(mathSource),
      docOk: /75,000/.test(methodologyHtml),
      description: "New Regime ₹75,000 standard deduction (Section 19)",
    },
    {
      id: "new-regime-60k-rebate",
      codeOk: /1200000/.test(mathSource) && /60000/.test(mathSource),
      docOk: /12,00,000/.test(methodologyHtml) && /60,000/.test(methodologyHtml),
      description: "Resident New Regime ₹60,000 Section 156/87A rebate up to ₹12,00,000 taxable income",
    },
    {
      id: "old-regime-50k-sd-12500-rebate",
      codeOk: /50000/.test(mathSource) && /12500/.test(mathSource),
      docOk: /50,000/.test(methodologyHtml) && /12,500/.test(methodologyHtml),
      description: "Old Regime ₹50,000 standard deduction and ₹12,500 rebate up to ₹5,00,000",
    },
    {
      id: "epf-25k-ceiling",
      codeOk: /25000/.test(mathSource),
      docOk: /S\.O\.\s*5109\(E\)/i.test(methodologyHtml) && /25,000/.test(methodologyHtml),
      description: "EPF ₹25,000 statutory wage ceiling (S.O. 5109(E))",
    },
    {
      id: "chennai-pt-850",
      codeOk: /850/.test(mathSource) && /Chennai/i.test(mathSource),
      docOk: /850/.test(methodologyHtml) && /Chennai/i.test(methodologyHtml),
      description: "Chennai Municipal Corporation PT schedule (₹850 annual benchmark)",
    },
    {
      id: "gratuity-15-26-20l",
      codeOk: /15\s*\/\s*26/.test(mathSource) && /2000000/.test(mathSource),
      docOk: /15\s*\/\s*26|15\s*÷\s*26/.test(methodologyHtml) && /20,00,000/.test(methodologyHtml),
      description: "Payment of Gratuity 15/26 formula & ₹20,00,000 exemption ceiling",
    },
  ];

  const failures = checks.filter((c) => !c.codeOk || !c.docOk);
  return {
    ok: failures.length === 0,
    totalChecks: checks.length,
    checks,
    failures,
  };
}

async function fetchSnapshot(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "user-agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "accept-language": "en-US,en;q=0.9",
      },
    });
    clearTimeout(timer);
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const text = await res.text();
    const { sha256, excerpt, length } = hashVisiblePageText(text);
    return { ok: true, sha256, excerpt, length };
  } catch (err) {
    clearTimeout(timer);
    return { ok: false, error: String(err?.message || err) };
  }
}

async function main() {
  const sync = verifySalaryMethodologySync();
  if (!sync.ok) {
    console.error("Methodology sync failures:", sync.failures);
    process.exitCode = 1;
    return;
  }

  const prevMeta = JSON.parse(fs.readFileSync(META_PATH, "utf8"));
  const fetched = {};
  const fetchErrors = [];
  for (const [key, entry] of Object.entries(prevMeta.sources || {})) {
    const snap = await fetchSnapshot(entry.url);
    fetched[key] = snap;
    if (!snap.ok) fetchErrors.push({ key, label: entry.label, url: entry.url, error: snap.error });
  }

  const { changes, initialized, nextMeta } = diffTaxRuleSnapshots(prevMeta, fetched);
  const report = {
    checkedUtc: nextMeta.lastCheckedUtc,
    methodologySyncOk: sync.ok,
    methodologyChecksPassed: sync.totalChecks,
    changedSources: changes,
    initializedSources: initialized,
    fetchErrors,
  };

  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`Salary methodology sync: OK (${sync.totalChecks}/${sync.totalChecks})`);
    console.log(`Sources initialized: ${initialized.length}, changed: ${changes.length}, fetch issues: ${fetchErrors.length}`);
  }

  if (process.argv.includes("--commit") && (changes.length > 0 || initialized.length > 0)) {
    fs.writeFileSync(META_PATH, JSON.stringify(nextMeta, null, 2) + "\n", "utf8");
    const msg = changes.length
      ? `chore: update India salary statutory monitor snapshot (${changes.map((c) => c.key).join(", ")})`
      : "chore: initialize salary statutory monitor snapshots";
    execSync("git add site/data/tax-rules-meta.json", { cwd: REPO_ROOT, stdio: "inherit" });
    execSync(`git commit -m ${JSON.stringify(msg)}`, { cwd: REPO_ROOT, stdio: "inherit" });
    if (process.argv.includes("--push")) {
      try { execSync("git pull --rebase origin main", { cwd: REPO_ROOT, stdio: "inherit" }); } catch {}
      execSync("git push origin main", { cwd: REPO_ROOT, stdio: "inherit" });
    }
  }
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  await main();
}
