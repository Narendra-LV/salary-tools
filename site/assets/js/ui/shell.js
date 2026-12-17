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
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initCompanionShell, { once: true });
} else {
  initCompanionShell();
}
