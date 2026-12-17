(function () {
  try {
    var saved = localStorage.getItem("kencha_theme_v1");
    if (saved !== "dark" && saved !== "light") {
      saved = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    document.documentElement.setAttribute("data-theme", saved);
  } catch (e) {}
})();
