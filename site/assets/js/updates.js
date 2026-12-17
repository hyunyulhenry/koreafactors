// 업데이트 페이지: 전체 공지를 보여 준다.
import { loadNews, renderNews } from "./news.js";

const list = document.getElementById("updates-list");
loadNews()
  .then((items) => {
    if (!items.length) throw new Error("empty");
    renderNews(list, items, { withSummary: true });
  })
  .catch(() => {
    list.innerHTML = "<li><span>공지를 불러오지 못했습니다.</span></li>";
  });
