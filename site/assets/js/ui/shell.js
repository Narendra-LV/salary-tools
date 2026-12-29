const THEME_KEY = "kencha_theme_v1";

function syncThemeButtons(theme) {
  const isDark = theme === "dark";
  document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
    btn.setAttribute("aria-pressed", isDark ? "true" : "false");
    btn.setAttribute("title", isDark ? "Switch to light mode" : "Switch to dark mode");
    btn.textContent = isDark ? "☀" : "◐";
  });
}

function initCompanionShell() {
  let theme = document.documentElement.getAttribute("data-theme") || "light";
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "dark" || saved === "light") theme = saved;
  } catch {}
  document.documentElement.setAttribute("data-theme", theme);
  syncThemeButtons(theme);

  document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem(THEME_KEY, next); } catch {}
      syncThemeButtons(next);
    });
  });

  const drawer = document.getElementById("mobile-drawer");
  const backdrop = document.getElementById("drawer-backdrop");
  let lastTrigger = null;

  function openDrawer(trigger) {
    lastTrigger = trigger || document.activeElement;
    drawer?.removeAttribute("inert");
    drawer?.classList.add("open");
    drawer?.setAttribute("aria-hidden", "false");
    backdrop?.classList.add("open");
    document.querySelectorAll("[data-sidebar-toggle]").forEach((b) => b.setAttribute("aria-expanded", "true"));
    setTimeout(() => drawer?.querySelector("a, button")?.focus(), 20);
  }

  function closeDrawer() {
    if (!drawer?.classList.contains("open")) return;
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    drawer.setAttribute("inert", "");
    backdrop?.classList.remove("open");
    document.querySelectorAll("[data-sidebar-toggle]").forEach((b) => b.setAttribute("aria-expanded", "false"));
    if (lastTrigger && typeof lastTrigger.focus === "function") lastTrigger.focus();
  }

  document.querySelectorAll("[data-sidebar-toggle]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (drawer?.classList.contains("open")) closeDrawer();
      else openDrawer(btn);
    });
  });
  document.querySelectorAll("[data-drawer-close]").forEach((btn) => btn.addEventListener("click", closeDrawer));
  backdrop?.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeDrawer();
  });

  hydrateSuiteFreshnessChip();
  wireScrollableAccessibility();
  initEmbedWidget();
}

function wireScrollableAccessibility() {
  const apply = () => {
    document.querySelectorAll(".table-wrap, pre").forEach((el) => {
      if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
    });
  };
  apply();
  const mainEl = document.querySelector("main");
  if (mainEl && typeof MutationObserver !== "undefined") {
    const obs = new MutationObserver(apply);
    obs.observe(mainEl, { childList: true, subtree: true });
  }
}

function hydrateSuiteFreshnessChip() {
  const host = document.querySelector(".workspace-head") || document.querySelector(".hero-content");
  if (!host || document.querySelector(".suite-freshness-chip")) return;
  const h = window.location.hostname || "";
  const titleTxt = document.title || "";
  let jsonUrl = "";
  let fallbackText = "";
  let formatMeta = null;

  if (h.includes("salary") || /India Salary|In-Hand Salary|Gratuity|HRA/i.test(titleTxt)) {
    jsonUrl = "/data/tax-rules-meta.json";
    fallbackText = "FY 2026-27 Tax & EPFO Rules Verified: 2026-12-18 (Weekly Check)";
    formatMeta = (d) => {
      const dt = String(d?.lastCheckedUtc || "").slice(0, 10) || "2026-12-18";
      return "FY 2026-27 Tax & EPFO Rules Verified: " + dt + " (Weekly Check)";
    };
  } else if (h.includes("timecard") || /Time Card|Overtime|Work Hours|Pro-Rata|Paycheck|Decimal Hours/i.test(titleTxt)) {
    jsonUrl = "/data/rules-meta.json";
    fallbackText = "FLSA, CA & UK Payroll Rules Verified: 2026-12-02 (Weekly Check)";
    formatMeta = (d) => {
      const watchDates = (d?.ruleWatch || []).map((w) => String(w?.lastChecked || "").slice(0, 10)).filter(Boolean);
      const srcDates = Object.values(d?.sources || {}).map((s) => String(s?.lastCheckedUtc || "").slice(0, 10)).filter(Boolean);
      const vals = [...watchDates, ...srcDates].sort();
      const dt = vals[vals.length - 1] || String(d?.lastReviewed || "").slice(0, 10) || "2026-12-02";
      return "FLSA, CA & UK Payroll Rules Verified: " + dt + " (Weekly Check)";
    };
  } else if (h.includes("freight") || /Freight|NMFC|Diesel Fuel Surcharge|CBM|DIM Weight|Linear Feet|Trucking CPM/i.test(titleTxt)) {
    jsonUrl = "/data/freight-rates.json";
    fallbackText = "EIA Diesel & NMFTA Rules Updated: 2026-12-14 (Weekly Tue)";
    formatMeta = (d) => {
      const dt = d?.diesel?.updatedAt || "2026-12-14";
      return "EIA Diesel & NMFTA Rules Updated: " + dt + " (Weekly Tue)";
    };
  }
  if (!fallbackText) return;

  const chip = document.createElement("div");
  chip.className = "chip soft suite-freshness-chip";
  chip.style.marginTop = "8px";
  chip.textContent = fallbackText;
  host.appendChild(chip);

  if (jsonUrl && typeof fetch === "function") {
    fetch(jsonUrl, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && formatMeta) chip.textContent = formatMeta(data);
      })
      .catch(() => {});
  }
}


function initEmbedWidget() {
  const mainEl = document.querySelector("main");
  const stage = document.querySelector(".workspace-stage");
  if (!mainEl || !stage) return;

  const cleanUrl = (document.querySelector('link[rel="canonical"]')?.getAttribute("href") || (window.location.origin + window.location.pathname)).split("?")[0];
  const toolTitle = (document.querySelector("h1")?.textContent || document.title || "Kencha's Lab Calculator").trim();

  if (document.documentElement.classList.contains("kencha-embed")) {
    if (document.querySelector(".embed-credit")) return;
    const credit = document.createElement("section");
    credit.className = "embed-credit";
    const span = document.createElement("span");
    span.textContent = "Runs locally in browser · Free tool";
    const link = document.createElement("a");
    link.href = cleanUrl;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Open full view on Kencha's Lab ↗";
    credit.append(span, link);
    mainEl.appendChild(credit);
    return;
  }

  if (document.querySelector(".embed-widget-card")) return;
  const embedSrc = cleanUrl + "?embed=1";
  const safeTitle = toolTitle.replace(/"/g, "&quot;");
  const snippet = '<iframe src="' + embedSrc + '" title="' + safeTitle + '" loading="lazy" style="width:100%;min-height:640px;border:1px solid #d7dfec;border-radius:12px;"></iframe>\n<p style="font-size:12px;">Calculator by <a href="' + cleanUrl + '" target="_blank" rel="noopener">Kencha\'s Lab</a></p>';

  const card = document.createElement("section");
  card.className = "card embed-widget-card no-print";
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "Embed this free calculator on your website or blog";
  const desc = document.createElement("p");
  desc.className = "muted-sm";
  desc.style.margin = "8px 0 0";
  desc.textContent = "Paste this HTML iframe snippet into WordPress, Notion, Ghost, or any webpage. No ads or tracking required.";
  const box = document.createElement("textarea");
  box.className = "embed-code-box";
  box.rows = 3;
  box.readOnly = true;
  box.setAttribute("aria-label", "HTML embed code");
  box.value = snippet;
  const btn = document.createElement("button");
  btn.className = "btn secondary sm";
  btn.type = "button";
  btn.textContent = "Copy Embed Code";
  btn.addEventListener("click", async () => {
    box.select();
    try {
      await navigator.clipboard.writeText(snippet);
      btn.textContent = "Copied!";
      setTimeout(() => { btn.textContent = "Copy Embed Code"; }, 1600);
    } catch {
      document.execCommand("copy");
      btn.textContent = "Copied!";
    }
  });
  details.append(summary, desc, box, btn);
  card.appendChild(details);
  mainEl.appendChild(card);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initCompanionShell, { once: true });
} else {
  initCompanionShell();
}
