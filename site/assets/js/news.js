// 공지(news.json)를 읽어 목록으로 그린다. news.json 은 GitHub Discussions 의 Announcements 에서 자동으로 만들어진다.
export async function loadNews(limit) {
  const response = await fetch("news.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(`news.json ${response.status}`);
  const items = await response.json();
  return limit ? items.slice(0, limit) : items;
}

export function renderNews(list, items, { withSummary = false } = {}) {
  list.replaceChildren();
  for (const item of items) {
    const li = document.createElement("li");
    const time = document.createElement("time");
    time.dateTime = item.date;
    time.textContent = item.date;
    const body = document.createElement("span");
    const link = document.createElement("a");
    link.href = item.url;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = item.title;
    body.append(link);
    if (withSummary && item.summary) {
      const note = document.createElement("small");
      note.textContent = item.summary;
      body.append(note);
    }
    li.append(time, body);
    list.append(li);
  }
}
