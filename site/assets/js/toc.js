// 방법론 목차 — 지금 읽는 절을 aria-current 로 표시한다.
(function () {
  var links = Array.prototype.slice.call(document.querySelectorAll(".toc a[href^='#']"));
  if (!links.length || !("IntersectionObserver" in window)) return;
  var heads = links.map(function (a) {
    return document.getElementById(a.getAttribute("href").slice(1));
  });

  function mark(index) {
    links.forEach(function (a, i) {
      if (i === index) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    });
  }

  // 화면 위쪽 40% 선을 지난 마지막 제목이 현재 절이다.
  function update() {
    var line = window.innerHeight * 0.4;
    var current = 0;
    heads.forEach(function (h, i) {
      if (h && h.getBoundingClientRect().top <= line) current = i;
    });
    // 끝까지 내리면 마지막 절(짧아서 선에 닿지 못한다)
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) current = heads.length - 1;
    mark(current);
  }

  var observer = new IntersectionObserver(update, { rootMargin: "0px 0px -60% 0px", threshold: [0, 1] });
  heads.forEach(function (h) {
    if (h) observer.observe(h);
  });
  update();
})();
