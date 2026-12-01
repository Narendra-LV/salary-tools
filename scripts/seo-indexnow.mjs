#!/usr/bin/env node
/**
 * Automated IndexNow submission script.
 * Reads all URLs from site/sitemap.xml and notifies Bing/Yandex/Naver/Seznam via IndexNow.
 *
 * Flags: --dry-run
 */

import fs from "node:fs";
import path from "node:path";

const SITE_DIR = path.resolve("site");
const SITEMAP_PATH = path.join(SITE_DIR, "sitemap.xml");
const DRY_RUN = process.argv.includes("--dry-run");

function loadIndexNowPayload() {
  const xml = fs.readFileSync(SITEMAP_PATH, "utf8");
  const urlList = [...xml.matchAll(/<loc>(https?:\/\/[^<]+)<\/loc>/gi)].map((m) => m[1].trim());
  if (urlList.length === 0) throw new Error("No URLs found in site/sitemap.xml");

  const parsed = new URL(urlList[0]);
  const keyFiles = fs.readdirSync(SITE_DIR).filter((name) => /^[a-f0-9]{32}\.txt$/i.test(name));
  if (keyFiles.length !== 1) {
    throw new Error(`Expected exactly 1 IndexNow key file in site/, found ${keyFiles.length}`);
  }

  const keyFile = keyFiles[0];
  const key = path.basename(keyFile, ".txt");
  const keyBody = fs.readFileSync(path.join(SITE_DIR, keyFile), "utf8").trim();
  if (keyBody !== key) {
    throw new Error(`Key file ${keyFile} content mismatch`);
  }

  return {
    host: parsed.host,
    key,
    keyLocation: `${parsed.origin}/${keyFile}`,
    urlList,
  };
}

async function main() {
  const payload = loadIndexNowPayload();

  if (DRY_RUN) {
    console.log("[DRY RUN] IndexNow payload:\n", JSON.stringify(payload, null, 2));
    return;
  }

  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });

  if (res.status !== 200 && res.status !== 202) {
    const body = await res.text().catch(() => "");
    throw new Error(`IndexNow returned HTTP ${res.status}: ${body}`);
  }

  console.log(`[IndexNow OK] Submitted ${payload.urlList.length} URLs for ${payload.host} (HTTP ${res.status}).`);
}

main().catch((err) => {
  console.error("[ERROR]", err.message);
  process.exit(1);
});
