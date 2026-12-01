#!/usr/bin/env node
/**
 * Safe, zero-spam Community Question Radar for Kencha's India Salary.
 * Watches public RSS feeds for India CTC, in-hand salary, tax regime, and EPF questions.
 */
import fs from "node:fs";

const FEEDS = [
  "https://www.reddit.com/r/IndiaTax/new/.rss",
  "https://www.reddit.com/r/personalfinanceindia/new/.rss",
  "https://www.reddit.com/r/developersIndia/new/.rss",
  "https://www.reddit.com/r/IndiaInvestments/new/.rss",
];

const RULES = [
  { regex: /new (?:tax )?regime|old (?:tax )?regime|87a|tax slabs?|tax[- ]?free|12\.?75 ?l|ctc to in[- ]?hand/i, slug: "/guides/india-fy-2026-27-in-hand-salary-new-vs-old-regime/" },
  { regex: /in[- ]?hand|take[- ]?home|ctc breakdown|monthly salary|epf|pf deduction|gratuity|professional tax|lpa/i, slug: "/" },
];

const CACHE_PATH = "/tmp/salary_tools_radar_seen.json";
const SITE_ORIGIN = (process.env.SALARY_SITE_ORIGIN || "https://salary.kencha.pro").replace(/\/+$/, "");

export function extractRssEntries(xml) {
  const entries = [];
  const blockRe = /<(?:entry|item)>([\s\S]*?)<\/(?:entry|item)>/gi;
  let m;
  while ((m = blockRe.exec(String(xml || ""))) !== null) {
    const block = m[1];
    const title = (block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").replace(/<!\[CDATA\[|\]\]>|<[^>]+>/g, "").trim();
    const linkHref = block.match(/<link[^>]+href="([^"]+)"/i)?.[1] || block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] || "";
    const content = (block.match(/<(?:content|description)[^>]*>([\s\S]*?)<\/(?:content|description)>/i)?.[1] || "").replace(/<[^>]+>/g, " ");
    if (title && linkHref) entries.push({ title, url: linkHref.trim(), text: `${title} ${content}` });
  }
  return entries;
}

export function matchRelevantPosts(entries) {
  const hits = [];
  for (const e of entries) {
    const matched = RULES.find((r) => r.regex.test(e.text));
    if (matched) hits.push({ ...e, suggestedTool: `${SITE_ORIGIN}${matched.slug}` });
  }
  return hits;
}

async function run() {
  const seen = fs.existsSync(CACHE_PATH) ? JSON.parse(fs.readFileSync(CACHE_PATH, "utf8")) : {};
  const newHits = [];

  for (const feedUrl of FEEDS) {
    try {
      const res = await fetch(feedUrl, {
        headers: { "User-Agent": "salary-tools-radar/1.0 (read-only RSS monitor)" },
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) continue;
      const entries = extractRssEntries(await res.text());
      for (const hit of matchRelevantPosts(entries)) {
        if (!seen[hit.url]) {
          seen[hit.url] = new Date().toISOString();
          newHits.push(hit);
        }
      }
    } catch {
      // Ignore transient network errors per feed.
    }
  }

  fs.writeFileSync(CACHE_PATH, JSON.stringify(seen, null, 2));

  if (newHits.length === 0) {
    console.log("[RADAR] No new India salary/tax questions matched.");
    return;
  }

  const lines = newHits.slice(0, 8).map((h) => `- ${h.title}\n  Thread: ${h.url}\n  Suggested reference: ${h.suggestedTool}`);
  const summary = `[salary-tools Question Radar (${newHits.length} matches)]\n${lines.join("\n")}`;
  console.log(summary);

  if (process.env.ALERT_WEBHOOK_URL) {
    await fetch(process.env.ALERT_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: summary,
      signal: AbortSignal.timeout(10000),
    }).catch(() => {});
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((err) => {
    console.error("[ERROR]", err);
    process.exit(1);
  });
}
