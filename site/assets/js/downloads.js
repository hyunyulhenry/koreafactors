// 다운로드 화면 — 파일 주소와 형식은 config.js 의 DOWNLOADS·DOWNLOAD_FORMAT 에서만 가져온다.
import { DOWNLOAD_FORMAT, DOWNLOADS } from "./config.js";

const formatLabel = DOWNLOAD_FORMAT === "csv" ? "CSV(UTF-8)" : DOWNLOAD_FORMAT;
document.querySelectorAll("[data-format-label]").forEach((el) => (el.textContent = formatLabel));

for (const row of document.querySelectorAll("tr[data-dataset]")) {
  const url = DOWNLOADS[row.dataset.dataset];
  const fileName = url.split("/").pop();
  const nameEl = row.querySelector("[data-file-name]");
  nameEl.textContent = `ff/${fileName}`;
  const link = row.querySelector("[data-href]");
  link.href = url;
  link.setAttribute("download", fileName);
  link.setAttribute("aria-label", `ff/${fileName} 받기`);
}
