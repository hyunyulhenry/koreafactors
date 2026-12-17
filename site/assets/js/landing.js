// 소개 페이지: 최근 공지 3건을 보여 준다.
import { loadNews, renderNews } from "./news.js";

async function init() {
  const section = document.querySelector(".landing-news");
  try {
    const items = await loadNews(3);
    if (!items.length) return;
    renderNews(document.getElementById("news-list"), items);
    section.hidden = false;
  } catch {
    // 공지는 부가 정보라 실패해도 조용히 숨겨 둔다.
  }
}

init();
