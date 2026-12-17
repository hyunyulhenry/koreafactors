// 화면 모드 — 라이트 / 다크 / 시스템. <head> 에서 동기 실행해 첫 화면 깜빡임을 막는다.
// 저장값이 없으면 "시스템"(운영체제 설정을 따른다)이다.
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

  function resolved() {
    return stored() || (media.matches ? "dark" : "light");
  }

  function apply() {
    var theme = resolved();
    root.setAttribute("data-theme", theme);
    var mode = stored() || "system";
    document.querySelectorAll("[data-theme-set]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(btn.getAttribute("data-theme-set") === mode));
    });
    window.dispatchEvent(new CustomEvent("themechange", { detail: { theme: theme } }));
  }

  root.setAttribute("data-theme", resolved());

  media.addEventListener("change", function () {
    if (!stored()) apply();
  });

  document.addEventListener("DOMContentLoaded", function () {
    apply();
    document.querySelectorAll("[data-theme-set]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var mode = btn.getAttribute("data-theme-set");
        try {
          if (mode === "system") localStorage.removeItem(KEY);
          else localStorage.setItem(KEY, mode);
        } catch (e) {
          /* 저장 불가 환경은 무시 */
        }
        apply();
      });
    });
  });
})();
