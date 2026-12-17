// 소개 페이지: 업데이트 페이지의 최근 항목을 가져와 보여 준다(내용은 updates.html 한 곳에서만 관리).
const COUNT = 3;

async function loadNews() {
  const section = document.querySelector(".landing-news");
  const list = document.getElementById("news-list");
  try {
    const response = await fetch("updates.html");
    if (!response.ok) return;
    const doc = new DOMParser().parseFromString(await response.text(), "text/html");
    const items = [...doc.querySelectorAll(".updates-list li")].slice(0, COUNT);
    if (!items.length) return;
    for (const item of items) {
      const li = document.createElement("li");
      const time = document.createElement("time");
      time.textContent = item.querySelector("time")?.textContent ?? "";
      const text = document.createElement("span");
      text.textContent = item.querySelector("span")?.textContent ?? "";
      li.append(time, text);
      list.append(li);
    }
    section.hidden = false;
  } catch {
    // 업데이트 목록은 부가 정보라 실패해도 조용히 숨겨 둔다.
  }
}

loadNews();
