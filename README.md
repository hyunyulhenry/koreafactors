# koreafactors

한국 주식시장 팩터 데이터 사이트 **Kimchi Data Library** (koreafactors.com 예정).
빌드 도구 없는 정적 사이트이며, 브라우저가 공개 저장소의 parquet 파일을 직접 읽는다.

## 구조

```text
site/                      정적 사이트 루트 (배포 대상 폴더)
  index.html               팩터 수익률 (홈: 조회 조건, 누적·연도별·5분위 차트, 성과 요약 표)
  downloads.html           데이터 다운로드 (파일 목록·크기·받기 링크)
  methodology.html         방법론
  updates.html             업데이트 내역
  contact.html             문의
  assets/styles.css        공통 스타일 (라이트/다크, 반응형)
  assets/js/config.js      데이터 주소·다운로드 형식 — 여기 한 곳에서만 바꾼다
  assets/js/data.js        parquet 읽기·캐시 (hyparquet + fzstd)
  assets/js/stats.js       성과 통계 계산
  assets/js/factors.js     팩터 수익률 화면
  assets/js/downloads.js   다운로드 화면
  assets/js/theme.js       테마 전환
  vendor/                  hyparquet 1.35.2, fzstd 0.1.1, plotly.js-basic 4.3.1 (MIT)
  data -> (gitignore)      로컬 개발용 parquet 링크
```

## 데이터 주소

`site/assets/js/config.js` 의 `PRODUCTION_DATA_BASE_URL` 아래 `ff/` 폴더를 읽는다.
지금 값(`https://data.koreafactors.com`)은 자리표시자다. 공개 저장소 주소가 정해지면 이 값만 바꾼다.
저장소는 사이트 도메인에서 오는 `GET`·`HEAD` 요청에 CORS 를 허용해야 한다.

- 차트: 항상 parquet 를 읽는다 — `ff/returns_{monthly,daily}.parquet`, `ff/quintile_returns_{monthly,daily}.parquet`.
- 다운로드 화면: `DOWNLOAD_FORMAT`(지금 `"csv"`) 형식의 파일 8개를 링크한다 — `returns_*`, `portfolio_returns_*`,
  `quintile_returns_*`(각 monthly·daily), `stats_monthly`, `metadata`. parquet 만 올리게 되면 `"parquet"` 로 바꾼다.

## 로컬 실행

```bash
# parquet 를 외장 디스크에 두고 링크 (저장소에 parquet 를 넣지 않는다)
ln -sfn /Volumes/henry/kimchi-library/tmp/koreafactors_data site/data   # 그 아래 ff/*.parquet
cd site && python3 -m http.server 8790 --bind 127.0.0.1
```

`localhost`/`127.0.0.1` 에서 열면 `config.js` 가 자동으로 `/data` 를 읽는다.

## 성과 요약 표 정의

선택한 주기와 상관없이 월별 수익률로 계산한다. 최근 1·5·10년 = 마지막 관측월부터 12·60·120개월.

- 수익률(연율) = (∏(1+r))^(12/n) − 1
- 변동성(연율) = 표본표준편차 × √12
- 샤프지수 = 수익률(연율) ÷ 변동성(연율) — 무위험수익률을 빼지 않는다(기존 대시보드 정의)
- MDD = 1 에서 출발한 누적자산의 고점 대비 최대 하락률
