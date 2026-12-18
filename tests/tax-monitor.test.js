import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { hashVisiblePageText, diffTaxRuleSnapshots, verifySalaryMethodologySync } from "../scripts/check-tax-rules.mjs";

test("Salary statutory monitor keeps india-salary.js synchronized with /methodology/index.html", () => {
  const sync = verifySalaryMethodologySync();
  assert.equal(sync.ok, true, `Methodology sync failures: ${JSON.stringify(sync.failures)}`);
  assert.ok(sync.totalChecks >= 6);
});

test("Salary statutory monitor detects upstream rule changes and initializes blank hashes cleanly", () => {
  const a = hashVisiblePageText("<html><script>ignore()</script><body><p>New Regime 75,000</p></body></html>");
  const b = hashVisiblePageText("<html><body><p>New Regime 80,000</p></body></html>");
  assert.notEqual(a.sha256, b.sha256);

  const meta = JSON.parse(fs.readFileSync(path.resolve("site/data/tax-rules-meta.json"), "utf8"));
  meta.sources.incometax_india.sha256 = "";
  meta.sources.epfo_circulars.sha256 = a.sha256;

  const { changes, initialized } = diffTaxRuleSnapshots(meta, {
    incometax_india: { ok: true, sha256: a.sha256 },
    epfo_circulars: { ok: true, sha256: b.sha256 },
  });
  assert.equal(initialized.length, 1);
  assert.equal(initialized[0].key, "incometax_india");
  assert.equal(changes.length, 1);
  assert.equal(changes[0].key, "epfo_circulars");
});
