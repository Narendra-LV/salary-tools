/** Shared browser UI helpers for formatting, persistence, URL sharing, export, and optional GA4 events. */

// Paste your free Google Analytics 4 Measurement ID (e.g. "G-XXXXXXXXXX") to enable site-wide tracking.
export const GA4_MEASUREMENT_ID = "G-PHTP72YZYK";

export function initAnalytics(measurementId = GA4_MEASUREMENT_ID) {
  if (typeof window === "undefined" || !measurementId || window.__ga4Loaded) return;
  const host = window.location.hostname || "";
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]" || navigator.webdriver) return;
  window.__ga4Loaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", measurementId, {
    anonymize_ip: true,
    page_location: `${window.location.origin}${window.location.pathname}`,
    page_referrer: "",
  });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.appendChild(script);
}

const ALLOWED_TELEMETRY_KEYS = new Set(["tool", "action", "unit_system", "rule", "weeks", "rows", "enabled", "preset", "mode"]);

export function trackEvent(eventName, params = {}) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  const safeParams = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (!ALLOWED_TELEMETRY_KEYS.has(k)) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") safeParams[k] = v;
  }
  window.gtag("event", eventName, safeParams);
}

initAnalytics();

export function validateStateBySchema(raw, schema) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (!schema || typeof schema !== "object") return raw;
  const out = {};
  for (const [key, spec] of Object.entries(schema)) {
    if (!Object.prototype.hasOwnProperty.call(raw, key)) continue;
    const val = raw[key];
    if (spec.type === "number") {
      const n = Number(val);
      if (!Number.isFinite(n)) continue;
      if (spec.min !== undefined && n < spec.min) continue;
      if (spec.max !== undefined && n > spec.max) continue;
      out[key] = n;
    } else if (spec.type === "boolean") {
      out[key] = Boolean(val);
    } else if (spec.type === "enum") {
      if (Array.isArray(spec.values) && spec.values.includes(val)) out[key] = val;
    } else if (spec.type === "string") {
      const s = String(val);
      if (spec.pattern && !spec.pattern.test(s)) continue;
      out[key] = s.slice(0, spec.maxLen || 80);
    } else if (spec.type === "custom" && typeof spec.validate === "function") {
      const checked = spec.validate(val);
      if (checked !== undefined) out[key] = checked;
    }
  }
  return out;
}

export function loadState(key, fallback, schema = null) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw || raw.length > 32768) return fallback;
    const parsed = JSON.parse(raw, (k, v) => (k === "__proto__" || k === "constructor" || k === "prototype" ? undefined : v));
    return schema ? (validateStateBySchema(parsed, schema) || fallback) : parsed;
  } catch {
    return fallback;
  }
}

export function saveState(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function encodeStateHash(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return "#s=" + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeStateHash(hashStr = typeof window !== "undefined" ? window.location.hash : "", schema = null) {
  try {
    if (!hashStr || typeof hashStr !== "string" || !hashStr.startsWith("#s=") || hashStr.length > 4096) return null;
    const b64 = hashStr.slice(3).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    if (bytes.length > 8192) return null;
    const parsed = JSON.parse(new TextDecoder().decode(bytes), (k, v) => (k === "__proto__" || k === "constructor" || k === "prototype" ? undefined : v));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return schema ? validateStateBySchema(parsed, schema) : parsed;
  } catch {
    return null;
  }
}

export function downloadFile(filename, content, mimeType = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function copyWithFeedback(btn, text, copiedLabel = "Copied!") {
  const original = btn.textContent;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = copiedLabel;
  } catch {
    btn.textContent = "Copy failed";
  }
  setTimeout(() => {
    btn.textContent = original;
  }, 1600);
}

export function renderStatBoxes(container, items) {
  container.innerHTML = "";
  for (const item of items) {
    const box = document.createElement("div");
    box.className = "stat-box";
    const lbl = document.createElement("div");
    lbl.className = "stat-label";
    lbl.textContent = String(item.label ?? "");
    const val = document.createElement("div");
    val.className = "stat-value";
    val.textContent = String(item.value ?? "");
    box.append(lbl, val);
    if (item.sub) {
      const sub = document.createElement("div");
      sub.className = "stat-sub";
      sub.textContent = String(item.sub);
      box.appendChild(sub);
    }
    container.appendChild(box);
  }
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
