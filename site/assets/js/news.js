// GitHub Discussions 에서 동기화된 공지(news.json)를 읽어 목록으로 그린다.
export async function loadNews(limit) {
  const response = await fetch("news.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(`news.json ${response.status}`);
  const items = await response.json();
  return limit ? items.slice(0, limit) : items;
}

function titleLink(item) {
  const link = document.createElement("a");
  link.href = item.url;
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = item.title;
  return link;
}

function note(text) {
  const small = document.createElement("small");
  small.textContent = text;
  return small;
}

export function renderNews(list, items, { withSummary = false } = {}) {
  list.replaceChildren();
  for (const item of items) {
    const li = document.createElement("li");
    const time = document.createElement("time");
    time.dateTime = item.date;
    time.textContent = item.date;
    const body = document.createElement("span");
    body.append(titleLink(item));
    if (withSummary && item.summary) {
      body.append(note(item.summary));
    }
    li.append(time, body);
    list.append(li);
  }
}
