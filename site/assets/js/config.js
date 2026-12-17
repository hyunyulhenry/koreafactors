// 데이터 주소 설정 — 사이트가 읽는 모든 parquet 주소는 이 파일 한 곳에서만 정한다.
//
// 운영: DATA_BASE_URL 을 실제 공개 저장소(R2 등) 주소로 바꾼다. 지금 값은 자리표시자다.
// 로컬 개발: localhost / 127.0.0.1 에서 열면 site/data (gitignore 된 링크)를 읽는다.

const PRODUCTION_DATA_BASE_URL = "https://data.koreafactors.com";
const LOCAL_DATA_BASE_URL = "/data";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export const DATA_BASE_URL = LOCAL_HOSTS.has(window.location.hostname)
  ? LOCAL_DATA_BASE_URL
  : PRODUCTION_DATA_BASE_URL;

export const DATASETS = {
  returns_monthly: `${DATA_BASE_URL}/ff/returns_monthly.parquet`,
  returns_daily: `${DATA_BASE_URL}/ff/returns_daily.parquet`,
  portfolio_returns_monthly: `${DATA_BASE_URL}/ff/portfolio_returns_monthly.parquet`,
  portfolio_returns_daily: `${DATA_BASE_URL}/ff/portfolio_returns_daily.parquet`,
  quintile_returns_monthly: `${DATA_BASE_URL}/ff/quintile_returns_monthly.parquet`,
  quintile_returns_daily: `${DATA_BASE_URL}/ff/quintile_returns_daily.parquet`,
  stats_monthly: `${DATA_BASE_URL}/ff/stats_monthly.parquet`,
  metadata: `${DATA_BASE_URL}/ff/metadata.parquet`,
};
