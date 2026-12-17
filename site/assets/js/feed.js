// 업데이트·질문·데이터 요청 페이지: 목록을 페이지 단위로 보여 준다(주소의 ?page=2 로 직접 열 수 있다).
// 목록 요소의 data-src(JSON), data-kind(news|post), data-empty(빈 목록 문구)를 쓴다.
import { loadFeed, renderNews } from "./news.js";

const PAGE_SIZE = 5;
const list = document.getElementById("updates-list");
const pager = document.getElementById("pager");
const { src, kind = "news", empty = "아직 글이 없습니다." } = list.dataset;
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

function go(target, { push = true } = {}) {
  page = Math.min(Math.max(1, target), pageCount());
  renderNews(list, items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), { withSummary: true, kind });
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

loadFeed(src)
  .then((all) => {
    items = all;
    if (!items.length) return message(empty);
    go(Number(new URLSearchParams(location.search).get("page")) || 1, { push: false });
  })
  .catch(() => message("목록을 불러오지 못했습니다."));
