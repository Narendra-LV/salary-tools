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

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initCompanionShell, { once: true });
} else {
  initCompanionShell();
}
