#!/usr/bin/env node
/**
 * Automated pre-deploy SEO, sitemap, GA4, and internal-link checker for site/.
 */

import fs from "node:fs";
import path from "node:path";

const SITE_DIR = path.resolve("site");
const SITEMAP_PATH = path.join(SITE_DIR, "sitemap.xml");
const ROBOTS_PATH = path.join(SITE_DIR, "robots.txt");

function walkHtml(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkHtml(full));
    else if (entry.name.endsWith(".html")) results.push(full);
  }
  return results.sort();
}

function parseSitemap() {
  if (!fs.existsSync(SITEMAP_PATH)) throw new Error("Missing site/sitemap.xml");
  const xml = fs.readFileSync(SITEMAP_PATH, "utf8");
  const locs = [...xml.matchAll(/<loc>(https?:\/\/[^<]+)<\/loc>/gi)].map((m) => m[1].trim());
  if (locs.length === 0) throw new Error("site/sitemap.xml contains no <loc> URLs");
  const origin = new URL(locs[0]).origin;
  return { origin, locs };
}

function expectedCanonicalForFile(filePath, origin) {
  const relDir = path.relative(SITE_DIR, path.dirname(filePath)).replace(/\\/g, "/");
  return relDir ? `${origin}/${relDir}/` : `${origin}/`;
}

function checkSiteGlobals(origin, sitemapLocs, htmlFiles) {
  const errors = [];

  if (!fs.existsSync(ROBOTS_PATH)) {
    errors.push("Missing site/robots.txt");
  } else {
    const robots = fs.readFileSync(ROBOTS_PATH, "utf8");
    if (!robots.includes(`Sitemap: ${origin}/sitemap.xml`)) {
      errors.push(`site/robots.txt must reference Sitemap: ${origin}/sitemap.xml`);
    }
  }

  const keyFiles = fs.readdirSync(SITE_DIR).filter((name) => /^[a-f0-9]{32}\.txt$/i.test(name));
  if (keyFiles.length !== 1) {
    errors.push(`Expected 1 IndexNow key file (<32-hex>.txt) in site/, found ${keyFiles.length}`);
  } else {
    const stem = path.basename(keyFiles[0], ".txt");
    const content = fs.readFileSync(path.join(SITE_DIR, keyFiles[0]), "utf8").trim();
    if (content !== stem) errors.push(`IndexNow key file ${keyFiles[0]} contents do not match filename`);
  }

  const expectedCanonicals = new Set(htmlFiles.map((f) => expectedCanonicalForFile(f, origin)));
  for (const loc of sitemapLocs) {
    if (!expectedCanonicals.has(loc)) {
      errors.push(`Sitemap URL has no matching HTML page on disk: ${loc}`);
    }
  }
  return errors;
}

function checkPage(filePath, origin, sitemapSet) {
  const rel = path.relative(SITE_DIR, filePath);
  const html = fs.readFileSync(filePath, "utf8");
  const errors = [];

  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  if (!titleMatch || titleMatch[1].trim().length < 10) errors.push("Missing or too-short <title>");

  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/i);
  if (!descMatch || descMatch[1].trim().length < 40) errors.push("Missing or too-short meta description");

  const expectedCanonical = expectedCanonicalForFile(filePath, origin);
  const canonMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i);
  if (!canonMatch) {
    errors.push("Missing canonical <link>");
  } else if (canonMatch[1].trim() !== expectedCanonical) {
    errors.push(`Canonical mismatch: expected ${expectedCanonical}, found ${canonMatch[1].trim()}`);
  }

  if (!sitemapSet.has(expectedCanonical)) {
    errors.push(`Page missing from site/sitemap.xml: ${expectedCanonical}`);
  }

  const h1Matches = html.match(/<h1[\s>]/gi) || [];
  if (h1Matches.length !== 1) errors.push(`Expected exactly 1 <h1>, found ${h1Matches.length}`);

  const hasAnalytics =
    /G-[A-Z0-9]{6,}/i.test(html) ||
    /<script\s+type="module"\s+src="\/assets\/js\/ui\/[^"]+\.js(?:\?[^"]*)?">/i.test(html);
  if (!hasAnalytics) errors.push("Missing GA4 or UI analytics script include");
  if (!/<meta\s+http-equiv="Content-Security-Policy"/i.test(html)) {
    errors.push("Missing Content-Security-Policy meta tag");
  }

  const ldRegex = /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = ldRegex.exec(html)) !== null) {
    try {
      JSON.parse(match[1]);
    } catch (err) {
      errors.push(`Invalid JSON-LD: ${err.message}`);
    }
  }

  const hrefRegex = /(?:href|src)="(\/[^"#?]+)"/gi;
  while ((match = hrefRegex.exec(html)) !== null) {
    const target = match[1];
    let candidate = path.join(SITE_DIR, target);
    if (target.endsWith("/")) candidate = path.join(candidate, "index.html");
    if (!fs.existsSync(candidate)) errors.push(`Broken internal asset/link: ${target}`);
  }

  return { rel, errors };
}

const { origin, locs } = parseSitemap();
const sitemapSet = new Set(locs);
const files = walkHtml(SITE_DIR);
let totalErrors = 0;

const globalErrors = checkSiteGlobals(origin, locs, files);
if (globalErrors.length > 0) {
  console.error("FAIL global SEO checks:");
  for (const e of globalErrors) console.error(`  - ${e}`);
  totalErrors += globalErrors.length;
}

for (const f of files) {
  const { rel, errors } = checkPage(f, origin, sitemapSet);
  if (errors.length > 0) {
    console.error(`FAIL ${rel}:`);
    for (const e of errors) console.error(`  - ${e}`);
    totalErrors += errors.length;
  } else {
    console.log(`PASS ${rel}`);
  }
}

if (totalErrors > 0) process.exit(1);
console.log(`\nSEO check passed across ${files.length} HTML files (${locs.length} sitemap URLs).`);
