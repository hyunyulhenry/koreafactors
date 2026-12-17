// 방법론·데이터 페이지 목차: 데이터셋(파마-프렌치 / JKP / Open Source Asset Pricing)을 고르고, 지금 읽는 절을 aria-current 로 표시한다.
// 주소의 ?tab=jkp 로 데이터셋을 직접 열 수 있다.
(function () {
  var sets = Array.prototype.slice.call(document.querySelectorAll(".toc-set"));
  if (!sets.length) return;
  var links = [];
  var heads = [];

  function collect(name) {
    var group = document.getElementById("set-" + name).parentNode;
    links = Array.prototype.slice.call(group.querySelectorAll("a[href^='#']"));
    heads = links.map(function (a) {
      return document.getElementById(a.getAttribute("href").slice(1));
    });
  }

  function select(name) {
    sets.forEach(function (btn) {
      var on = btn.dataset.set === name;
      btn.setAttribute("aria-expanded", String(on));
      document.getElementById(btn.getAttribute("aria-controls")).hidden = !on;
    });
    collect(name);
    update();
  }

  function mark(index) {
    links.forEach(function (a, i) {
      if (i === index) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    });
  }

  // 화면 위쪽 40% 선을 지난 마지막 제목이 현재 절이다.
  function update() {
    if (!links.length) return;
    var line = window.innerHeight * 0.4;
    var current = 0;
    heads.forEach(function (h, i) {
      if (h && h.getBoundingClientRect().top <= line) current = i;
    });
    // 끝까지 내리면 마지막 절(짧아서 선에 닿지 못한다)
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) current = heads.length - 1;
    mark(current);
  }

  sets.forEach(function (btn, i) {
    btn.addEventListener("click", function () {
      select(btn.dataset.set);
      var url = new URL(location.href);
      if (i === 0) url.searchParams.delete("tab");
      else url.searchParams.set("tab", btn.dataset.set);
      history.replaceState(null, "", url);
      window.scrollTo(0, 0);
    });
  });

  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);

  var wanted = new URLSearchParams(location.search).get("tab");
  var known = sets.map(function (b) { return b.dataset.set; });
  select(known.indexOf(wanted) > 0 ? wanted : known[0]);
})();
