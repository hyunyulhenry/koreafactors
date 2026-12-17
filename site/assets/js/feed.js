// 소개 페이지: 공지를 페이지 단위로 보여 준다(주소의 ?page=2 로 직접 열 수 있다).
// 목록 요소의 data-page-size(한 페이지 개수)를 쓴다.
import { loadNews, renderNews } from "./news.js";

const list = document.getElementById("updates-list");
const pager = document.getElementById("pager");
const PAGE_SIZE = Number(list.dataset.pageSize) || 5;
let items = [];
let page = 1;

function pageCount() {
  return Math.max(1, Math.ceil(items.length / PAGE_SIZE));
}

function button(label, target, { current = false, disabled = false, text } = {}) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text ?? String(target);
  b.setAttribute("aria-label", label);
  if (current) b.setAttribute("aria-current", "page");
  b.disabled = disabled || current;
  b.addEventListener("click", () => go(target));
  return b;
}

function renderPager() {
  const total = pageCount();
  pager.replaceChildren();
  pager.hidden = total <= 1;
  if (total <= 1) return;
  const nav = document.createElement("div");
  nav.className = "pager-buttons";
  nav.append(button("첫 페이지", 1, { text: "«", disabled: page === 1 }));
  nav.append(button("이전 페이지", page - 1, { text: "‹", disabled: page === 1 }));
  for (let n = 1; n <= total; n++) nav.append(button(`${n}페이지`, n, { current: n === page }));
  nav.append(button("다음 페이지", page + 1, { text: "›", disabled: page === total }));
  nav.append(button("마지막 페이지", total, { text: "»", disabled: page === total }));
  const info = document.createElement("p");
  info.className = "pager-info";
  info.textContent = `${page} / ${total} 페이지`;
  pager.append(nav, info);
}

// 페이지를 넘겨도 목록 높이가 변하지 않도록, 모든 페이지를 한 번씩 그려 가장 큰 높이로 맞춘다.
function fixHeight() {
  list.style.minHeight = "";
  let tallest = 0;
  for (let n = 1; n <= pageCount(); n++) {
    renderNews(list, items.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE), { withSummary: true });
    tallest = Math.max(tallest, list.offsetHeight);
  }
  list.style.minHeight = `${tallest}px`;
  renderNews(list, items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), { withSummary: true });
}

function go(target, { push = true } = {}) {
  page = Math.min(Math.max(1, target), pageCount());
  renderNews(list, items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), { withSummary: true });
  renderPager();
  if (push) {
    const url = new URL(location.href);
    if (page === 1) url.searchParams.delete("page");
    else url.searchParams.set("page", String(page));
    history.replaceState(null, "", url);
  }
}

function message(text) {
  list.replaceChildren();
  const li = document.createElement("li");
  const span = document.createElement("span");
  span.textContent = text;
  li.append(span);
  list.append(li);
}

loadNews()
  .then((all) => {
    items = all;
    if (!items.length) return message("아직 공지가 없습니다.");
    page = Number(new URLSearchParams(location.search).get("page")) || 1;
    page = Math.min(Math.max(1, page), pageCount());
    fixHeight();
    go(page, { push: false });
    let timer;
    addEventListener("resize", () => {
      clearTimeout(timer);
      timer = setTimeout(fixHeight, 150);
    });
  })
  .catch(() => message("목록을 불러오지 못했습니다."));
