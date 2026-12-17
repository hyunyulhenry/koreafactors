// 데이터 주소 설정 — 사이트가 읽고 내려주는 모든 파일 주소는 이 파일 한 곳에서만 정한다.
//
// 운영: PRODUCTION_DATA_BASE_URL 은 Cloudflare R2 공개 저장소 주소다(downloads.html 의 예시 코드 주소도 같이 고친다).
// 로컬 개발: localhost / 127.0.0.1 / Tailscale(100.x.x.x) 에서 열면 site/data (gitignore 된 링크)를 읽는다.

const PRODUCTION_DATA_BASE_URL = "https://data.koreafactors.com";
const LOCAL_DATA_BASE_URL = "/data";

// 데이터 다운로드 화면에서 내려줄 형식. 저장소에 parquet 만 올리게 되면 "parquet" 로 바꾼다.
// (차트는 형식과 상관없이 항상 parquet 을 읽는다.)
export const DOWNLOAD_FORMAT = "parquet";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// Tailscale 주소(100.x.x.x)로 외부에서 개발 서버를 열 때도 로컬 데이터를 읽는다.
const isLocalHost = (h) => LOCAL_HOSTS.has(h) || /^100\.\d+\.\d+\.\d+$/.test(h);

export const DATA_BASE_URL = isLocalHost(window.location.hostname)
  ? LOCAL_DATA_BASE_URL
  : PRODUCTION_DATA_BASE_URL;

const FILES = [
  "returns_monthly",
  "returns_daily",
  "portfolio_returns_monthly",
  "portfolio_returns_daily",
  "quintile_returns_monthly",
  "quintile_returns_daily",
  "stats_monthly",
];

const urlsFor = (ext) => Object.fromEntries(FILES.map((name) => [name, `${DATA_BASE_URL}/ff/${name}.${ext}`]));

// 차트가 읽는 parquet
export const DATASETS = urlsFor("parquet");

// 다운로드 화면의 다운로드 링크
export const DOWNLOADS = urlsFor(DOWNLOAD_FORMAT);
