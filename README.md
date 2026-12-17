# 🇰🇷 Kimchi Data Library

**한국 주식시장 팩터 수익률을 보고 내려받는 사이트** — [koreafactors.com](https://koreafactors.com) (준비 중)

Fama-French 5팩터와 모멘텀(MOM)의 월별·일별 수익률, 포트폴리오·5분위 수익률, 성과 요약을
차트와 표로 보여 주고 CSV로 내려받게 합니다. 빌드 도구 없는 정적 사이트이고,
브라우저가 공개 저장소(Cloudflare R2)의 parquet 파일을 직접 읽어 차트를 그립니다.

## 화면

| 페이지 | 내용 |
|---|---|
| 팩터 수익률 (홈) | 조회 조건, 누적·연도별·5분위 차트, 성과 요약 표(수익률·변동성·샤프지수·MDD) |
| 데이터 다운로드 | 파일 목록, 크기, 받기 링크 |
| 방법론 | 팩터 구성과 통계 정의 |
| 업데이트 | 갱신 내역 |
| 문의 | 연락처 |

## 구성

```text
브라우저 ──► Vercel (site/ 정적 파일)
   │
   └──────► Cloudflare R2 (ff/*.parquet · *.csv, CORS 허용)
```

- **사이트**: `site/` 폴더가 배포 대상입니다. Vercel 설정은 Root Directory = `site`, 빌드 명령 없음.
- **데이터**: 저장소에는 넣지 않습니다(`.gitignore`로 `*.parquet` 제외). R2 버킷 `ff/` 경로에 올립니다.
- **갱신**: 원천 DB(kimchi-library)에서 매일 parquet·CSV를 만들어 `scripts/upload_r2.py`로 올립니다.

## 폴더

```text
site/                      정적 사이트 루트 (배포 대상)
  index.html               팩터 수익률
  downloads.html           데이터 다운로드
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
  vendor/                  hyparquet, fzstd, plotly.js-basic (모두 MIT)
  data -> (gitignore)      로컬 개발용 데이터 링크
scripts/
  upload_r2.py             parquet·CSV를 R2에 업로드
```

## 데이터

`config.js`의 `PRODUCTION_DATA_BASE_URL` 아래 `ff/` 폴더를 읽습니다. 파일은 7종이고 각각 parquet·CSV가 있습니다.

| 파일 | 내용 |
|---|---|
| `returns_{monthly,daily}` | 팩터 수익률 (MKT, SMB, HML, RMW, CMA, MOM, RF 등) |
| `portfolio_returns_{monthly,daily}` | 포트폴리오별 수익률 |
| `quintile_returns_{monthly,daily}` | 5분위 포트폴리오 수익률 |
| `stats_monthly` | 월별 성과 통계 |

- 차트는 항상 parquet를 읽습니다.
- 다운로드 화면은 `DOWNLOAD_FORMAT`(현재 `"csv"`) 형식으로 링크합니다. `"parquet"`로 바꾸면 parquet 링크가 됩니다.
- 저장소는 사이트 도메인에서 오는 `GET`·`HEAD` 요청에 CORS를 허용해야 합니다(HEAD는 파일 크기 표시용).

## 로컬 실행

```bash
# 데이터(ff/*.parquet)는 저장소 밖에 두고 링크만 둔다
ln -sfn /Volumes/henry/kimchi-library/tmp/koreafactors_data site/data
cd site && python3 -m http.server 8790 --bind 127.0.0.1
```

`localhost`·`127.0.0.1`·Tailscale(100.x) 주소로 열면 `config.js`가 자동으로 `/data`를 읽습니다.

## 데이터 올리기 (R2)

접속 정보는 저장소 루트의 `.env`에 둡니다. `.env`는 커밋되지 않습니다.

```text
R2_ACCOUNT_ID=...
R2_BUCKET=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
```

```bash
python scripts/upload_r2.py --check                       # 접속·버킷 확인
python scripts/upload_r2.py --data-dir <폴더> --dry-run   # 올릴 목록만 확인
python scripts/upload_r2.py --data-dir <폴더>             # 업로드
```

`<폴더>` 아래에 `ff/` 폴더가 있어야 합니다. `boto3`가 필요하고, 키 값은 어디에도 출력하지 않습니다.

## 성과 요약 표 정의

월별과 일별을 각각 자기 주기의 수익률로 계산합니다. 구간은 최근 1·5·10년, 전체입니다.

**월별**
- 구간: 마지막 관측월부터 12·60·120개월. 관측이 모자라면 `–`.
- 수익률(연율) = (∏(1+r))^(12/n) − 1
- 변동성(연율) = 표본표준편차 × √12

**일별**
- 구간: 마지막 관측일에서 12·60·120개월 전 날짜의 다음 날부터.
- 경과 연수 = (마지막 관측일 − 기준일) ÷ 365.25, 연 기간 수 = 관측 수 ÷ 경과 연수
- 수익률(연율) = (∏(1+r))^(1/경과 연수) − 1
- 변동성(연율) = 표본표준편차 × √(연 기간 수)

**공통**
- 샤프지수 = 수익률(연율) ÷ 변동성(연율). 롱숏 팩터라 무위험수익률은 빼지 않습니다.
- MDD = 1에서 출발한 누적자산의 고점 대비 최대 하락률.

월별과 일별은 구간 시작일이 달라 최근 1년 값이 다를 수 있습니다(예: 일별 최근 1년은 마지막 관측일 기준 12개월 전 다음 날부터).

## 팩터 구성 요약

- 유니버스: 본시장 보통주(스팩·우선주·리츠 제외), 상장폐지 종목 포함.
- Size 분류는 6월 말 시가총액, BM 분모는 **전년 12월 말** 시가총액(Fama-French 표준).
- 재무값은 공시 가용일 다음 날부터 사용하고, 6월 말 리밸런싱은 전년말 재무제표 구조입니다.
- 자세한 내용은 사이트의 방법론 페이지를 봅니다.

## 라이선스와 의존성

사이트 코드와 데이터는 비공개입니다. `site/vendor/`의 hyparquet, fzstd, plotly.js-basic은 각각 MIT 라이선스입니다.
