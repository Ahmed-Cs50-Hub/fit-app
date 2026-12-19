// theme.js — المظهر: تلقائي حسب الوقت / فاتح / ليلي (اختيار جهاز محلي، مش متزامن)
(function () {
  "use strict";
  var KEY = "fitThemeV1";
  function load() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY) || "{}") || {};
      return { mode: ["auto", "light", "dark"].indexOf(v.mode) !== -1 ? v.mode : "auto",
        lightStart: /^\d{2}:\d{2}$/.test(v.lightStart || "") ? v.lightStart : "07:00",
        darkStart: /^\d{2}:\d{2}$/.test(v.darkStart || "") ? v.darkStart : "19:00" };
    } catch (e) { return { mode: "auto", lightStart: "07:00", darkStart: "19:00" }; }
  }
  function save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  function minutes(t) { var p = t.split(":"); return (+p[0]) * 60 + (+p[1]); }
  function effective(v, now) {
    if (v.mode !== "auto") return v.mode;
    var cur = now.getHours() * 60 + now.getMinutes();
    var light = minutes(v.lightStart), dark = minutes(v.darkStart);
    if (light === dark) return "light";
    if (light < dark) return (cur >= light && cur < dark) ? "light" : "dark";
    return (cur >= light || cur < dark) ? "light" : "dark";
  }
  function apply() {
    var v = load(), theme = effective(v, new Date());
    document.documentElement.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#0b100e" : "#f7f8f5");
    document.querySelectorAll(".theme-mode-btn").forEach(function (b) {
      b.classList.toggle("active", b.dataset.themeMode === v.mode);
    });
    var ls = document.getElementById("theme-light-start");
    var ds = document.getElementById("theme-dark-start");
    if (ls && document.activeElement !== ls) ls.value = v.lightStart;
    if (ds && document.activeElement !== ds) ds.value = v.darkStart;
    var times = document.getElementById("theme-times");
    if (times) times.style.display = v.mode === "auto" ? "" : "none";
    return theme;
  }
  function init() {
    document.querySelectorAll(".theme-mode-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        var v = load(); v.mode = b.dataset.themeMode; save(v); apply();
      });
    });
    [["theme-light-start", "lightStart"], ["theme-dark-start", "darkStart"]]
      .forEach(function (pair) {
        var el = document.getElementById(pair[0]);
        if (el) el.addEventListener("change", function () {
          if (!/^\d{2}:\d{2}$/.test(el.value)) return;
          var v = load(); v[pair[1]] = el.value; save(v); apply();
        });
      });
    apply();
    setInterval(apply, 60000);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) apply();
    });
  }
  window.FitTheme = { load: load, effective: effective, apply: apply };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else { init(); }
})();
