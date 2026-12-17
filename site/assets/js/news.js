// GitHub Discussions 에서 동기화된 JSON(news/qna/requests)을 읽어 목록으로 그린다.
export async function loadFeed(src, limit) {
  const response = await fetch(src, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${src} ${response.status}`);
  const items = await response.json();
  return limit ? items.slice(0, limit) : items;
}

export const loadNews = (limit) => loadFeed("news.json", limit);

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

// kind: "news"(날짜+제목+요약) | "post"(제목 + 작성자·날짜·댓글·답변 여부)
export function renderNews(list, items, { withSummary = false, kind = "news" } = {}) {
  list.replaceChildren();
  for (const item of items) {
    const li = document.createElement("li");
    const time = document.createElement("time");
    time.dateTime = item.date;
    time.textContent = item.date;
    const body = document.createElement("span");
    body.append(titleLink(item));
    if (kind === "post") {
      const meta = [item.author, item.comments ? `댓글 ${item.comments}` : "", item.answered ? "답변됨" : ""];
      body.append(note(meta.filter(Boolean).join(" · ")));
    } else if (withSummary && item.summary) {
      body.append(note(item.summary));
    }
    li.append(time, body);
    list.append(li);
  }
}
