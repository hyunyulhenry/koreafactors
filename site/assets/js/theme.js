// 라이트/다크 테마 — <head> 에서 동기 실행해 첫 화면 깜빡임을 막는다.
(function () {
  var KEY = "kdl-theme";
  var root = document.documentElement;
  var media = window.matchMedia("(prefers-color-scheme: dark)");

  function stored() {
    try {
      var value = localStorage.getItem(KEY);
      return value === "light" || value === "dark" ? value : null;
    } catch (e) {
      return null;
    }
  }

  function apply(theme) {
    root.setAttribute("data-theme", theme);
    var btn = document.querySelector("[data-theme-toggle]");
    if (btn) {
      var dark = theme === "dark";
      btn.setAttribute("aria-pressed", dark ? "true" : "false");
      btn.setAttribute("aria-label", dark ? "라이트 모드로 전환" : "다크 모드로 전환");
      btn.setAttribute("title", dark ? "라이트 모드로 전환" : "다크 모드로 전환");
    }
    window.dispatchEvent(new CustomEvent("themechange", { detail: { theme: theme } }));
  }

  root.setAttribute("data-theme", stored() || (media.matches ? "dark" : "light"));

  media.addEventListener("change", function (event) {
    if (!stored()) apply(event.matches ? "dark" : "light");
  });

  document.addEventListener("DOMContentLoaded", function () {
    apply(root.getAttribute("data-theme"));
    var btn = document.querySelector("[data-theme-toggle]");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(KEY, next);
      } catch (e) {
        /* 저장 불가 환경은 무시 */
      }
      apply(next);
    });
  });
})();
