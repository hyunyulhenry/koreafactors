// 다운로드 화면 — 파일 주소는 config.js 의 DATASETS 에서만 가져온다.
import { DATA_BASE_URL, DATASETS } from "./config.js";

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "–";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const base = document.getElementById("data-base");
base.textContent = DATA_BASE_URL.startsWith("http") ? DATA_BASE_URL : `${window.location.origin}${DATA_BASE_URL} (로컬 개발)`;

for (const row of document.querySelectorAll("tr[data-dataset]")) {
  const url = DATASETS[row.dataset.dataset];
  const link = row.querySelector("[data-href]");
  const fileName = url.split("/").pop();
  link.href = url;
  link.setAttribute("download", fileName);
  link.setAttribute("aria-label", `${row.querySelector(".file-name").textContent} 받기`);

  // 크기는 HEAD 로만 확인한다. 실패하면 "–" 로 둔다.
  fetch(url, { method: "HEAD" })
    .then((res) => (res.ok ? Number(res.headers.get("content-length")) : NaN))
    .then((bytes) => {
      row.querySelector(".size").textContent = formatBytes(bytes);
    })
    .catch(() => {});
}
