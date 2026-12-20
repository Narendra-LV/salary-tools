#!/usr/bin/env node
/**
 * Shared full-cycle workflow verifier & Cloudflare D1 Ops reporter.
 * Optionally polls live production URL until newly deployed data/assets are confirmed,
 * then logs SUCCESS / FAILED + verification details into kencha-ops D1 database.
 */
import fs from "node:fs";

function argVal(name, fallback = "") {
  const idx = process.argv.indexOf(name);
  return idx !== -1 && idx + 1 < process.argv.length ? process.argv[idx + 1] : fallback;
}

function readJsonDotPath(obj, dotPath) {
  let cur = obj;
  for (const part of String(dotPath || "").split(".")) {
    if (!part) continue;
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[part];
  }
  return cur;
}

async function verifyLiveUrl({ url, expectDate = "", jsonPath = "", expectMatch = "", waitDeploy = false }) {
  const maxAttempts = waitDeploy ? 6 : 2;
  let lastErr = "Verification did not run";
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (attempt > 1) {
      await new Promise((r) => setTimeout(r, waitDeploy ? 15000 : 3000));
    }
    try {
      const sep = url.includes("?") ? "&" : "?";
      const res = await fetch(`${url}${sep}_verify=${Date.now()}`, {
        headers: { "cache-control": "no-cache", "user-agent": "kencha-full-cycle-verifier/1.0" },
      });
      if (!res.ok) {
        lastErr = `HTTP ${res.status} from ${url}`;
        continue;
      }
      const text = await res.text();
      if (jsonPath) {
        const parsed = JSON.parse(text);
        const val = readJsonDotPath(parsed, jsonPath);
        if (!val) {
          lastErr = `Missing ${jsonPath} in live ${url}`;
          continue;
        }
        if (expectDate && String(val).slice(0, 10) < String(expectDate).slice(0, 10)) {
          lastErr = `Live ${jsonPath}=${val} lags expected ${expectDate} (attempt ${attempt}/${maxAttempts})`;
          continue;
        }
        return { ok: true, detail: `Live ${url} verified (${jsonPath}=${val})` };
      }
      if (expectMatch && !text.includes(expectMatch)) {
        lastErr = `Live ${url} missing expected marker (${expectMatch})`;
        continue;
      }
      return { ok: true, detail: `Live ${url} HTTP ${res.status} verified` };
    } catch (err) {
      lastErr = err?.message || String(err);
    }
  }
  return { ok: false, error: lastErr };
}

async function main() {
  const opsUrl = (process.env.KENCHA_OPS_URL || "").replace(/\/$/, "");
  const opsToken = process.env.KENCHA_OPS_TOKEN || "";
  const jobKey = argVal("--job-key");
  const repo = argVal("--repo") || (process.env.GITHUB_REPOSITORY || "").split("/")[1] || "unknown";
  const workflow = argVal("--workflow") || process.env.GITHUB_WORKFLOW || jobKey;
  let status = argVal("--status", "SUCCESS").toUpperCase();
  const verifyUrl = argVal("--verify-url");
  const expectDateFile = argVal("--expect-date-file");
  const jsonPath = argVal("--expect-json-path");
  const expectMatch = argVal("--expect-match");
  const waitDeploy = process.argv.includes("--wait-deploy");
  const startedAt = argVal("--started-at") || new Date().toISOString();
  const finishedAt = new Date().toISOString();
  let snapshotDate = argVal("--snapshot-date");
  let errorMsg = argVal("--error");
  let liveVerified = false;
  let liveCheckDetail = "";

  if (!snapshotDate && expectDateFile && jsonPath && fs.existsSync(expectDateFile)) {
    try {
      const localObj = JSON.parse(fs.readFileSync(expectDateFile, "utf8"));
      const v = readJsonDotPath(localObj, jsonPath);
      if (v) snapshotDate = String(v).slice(0, 10);
    } catch {}
  }

  if (status === "SUCCESS" && verifyUrl) {
    const check = await verifyLiveUrl({
      url: verifyUrl,
      expectDate: snapshotDate,
      jsonPath,
      expectMatch,
      waitDeploy,
    });
    if (check.ok) {
      liveVerified = true;
      liveCheckDetail = check.detail;
    } else {
      status = "FAILED";
      liveVerified = false;
      errorMsg = check.error;
    }
  }

  if (!opsUrl || !opsToken) {
    console.log("KENCHA_OPS_URL or KENCHA_OPS_TOKEN not configured; skipping remote D1 log.", {
      jobKey,
      status,
      liveVerified,
      liveCheckDetail,
      errorMsg,
    });
    if (status !== "SUCCESS") process.exitCode = 1;
    return;
  }

  const runId = process.env.GITHUB_RUN_ID || "";
  const ghServer = process.env.GITHUB_SERVER_URL || "https://github.com";
  const ghRepo = process.env.GITHUB_REPOSITORY || "";
  const runUrl = runId && ghRepo ? `${ghServer}/${ghRepo}/actions/runs/${runId}` : "";
  const durationMs = Math.max(0, Date.parse(finishedAt) - Date.parse(startedAt) || Number(argVal("--duration-ms", "0")));

  const body = {
    job_key: jobKey,
    repo,
    workflow_name: workflow,
    trigger_source: process.env.GITHUB_EVENT_NAME || "manual",
    run_id: runId || null,
    run_url: runUrl || null,
    status,
    started_at: startedAt,
    finished_at: finishedAt,
    duration_ms: durationMs,
    commit_sha: process.env.GITHUB_SHA || null,
    snapshot_date: snapshotDate || finishedAt.slice(0, 10),
    live_verified: liveVerified,
    live_check_detail: liveCheckDetail || null,
    error_message: errorMsg || null,
    verify_url: verifyUrl || "https://kencha.pro/",
  };

  const res = await fetch(`${opsUrl}/api/runs`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${opsToken}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    console.error(`Failed logging run to kencha-ops D1: HTTP ${res.status} ${await res.text()}`);
    process.exitCode = 1;
    return;
  }
  console.log(`Logged ${jobKey} [${status}, liveVerified=${liveVerified}] to kencha-ops D1.`);
  if (status !== "SUCCESS") {
    console.error(`Full-cycle check FAILED: ${errorMsg}`);
    process.exitCode = 1;
  }
}

await main();
