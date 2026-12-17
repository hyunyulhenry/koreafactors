// 방법론 페이지: 데이터셋 탭(파마-프렌치 / JKP / Open Asset Pricing). 주소의 ?tab=jkp 로 직접 열 수 있다.
(function () {
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".method-tabs [role='tab']"));
  if (!tabs.length) return;

  function select(name, focus) {
    tabs.forEach(function (tab) {
      var on = tab.dataset.tab === name;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")).hidden = !on;
      if (on && focus) tab.focus();
    });
  }

  function names() {
    return tabs.map(function (tab) {
      return tab.dataset.tab;
    });
  }

  tabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () {
      select(tab.dataset.tab);
      var url = new URL(location.href);
      if (i === 0) url.searchParams.delete("tab");
      else url.searchParams.set("tab", tab.dataset.tab);
      history.replaceState(null, "", url);
    });
    tab.addEventListener("keydown", function (event) {
      var step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      select(names()[(i + step + tabs.length) % tabs.length], true);
    });
  });

  var wanted = new URLSearchParams(location.search).get("tab");
  if (wanted && names().indexOf(wanted) > 0) select(wanted);
})();
