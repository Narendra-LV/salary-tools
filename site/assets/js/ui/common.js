/** Shared browser UI helpers for formatting, persistence, URL sharing, export, and optional GA4 events. */

// Paste your free Google Analytics 4 Measurement ID (e.g. "G-XXXXXXXXXX") to enable site-wide tracking.
export const GA4_MEASUREMENT_ID = "G-PHTP72YZYK";

export function initAnalytics(measurementId = GA4_MEASUREMENT_ID) {
  if (typeof window === "undefined" || !measurementId || window.__ga4Loaded) return;
  window.__ga4Loaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", measurementId, { anonymize_ip: true });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.appendChild(script);
}

export function trackEvent(eventName, params = {}) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag("event", eventName, params);
}

initAnalytics();

export function fmtMoney(value, currency = "$") {
  const num = Number(value) || 0;
  return `${currency}${num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function loadState(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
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

export function decodeStateHash(hashStr = typeof window !== "undefined" ? window.location.hash : "") {
  try {
    if (!hashStr || !hashStr.startsWith("#s=")) return null;
    const b64 = hashStr.slice(3).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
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
  container.innerHTML = items
    .map(
      (item) =>
        `<div class="stat-box"><div class="stat-label">${item.label}</div><div class="stat-value">${item.value}</div>${item.sub ? `<div class="stat-sub">${item.sub}</div>` : ""}</div>`
    )
    .join("");
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
