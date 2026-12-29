(function () {
  try {
    var qs = window.location.search || "";
    if (/(?:^|[?&])embed=1(?:&|$)/.test(qs)) {
      document.documentElement.classList.add("kencha-embed");
    }
    var m = qs.match(/(?:^|[?&])theme=(light|dark)(?:&|$)/);
    var saved = m ? m[1] : localStorage.getItem("kencha_theme_v1");
    if (saved !== "dark" && saved !== "light") {
      saved = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    document.documentElement.setAttribute("data-theme", saved);
  } catch (e) {}
})();
